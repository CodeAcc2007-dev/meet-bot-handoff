import {caseStudies,reviewedCase,reviewedGuide,salesTerms} from "./case-studies.ts";
import {meetingControl, commercial, followUp, matchingText, negative, newTopic, pause, unfinishedLeadIn} from "./conversation.ts";
import type {Advice, Knowledge, Turn} from "./sales-analysis.ts";
import {initialKnowledge, retrieve} from "./sales-analysis.ts";
import type {LivePrompt, LiveResult} from "./sales-openai.ts";

// Bound the prompt before charging. Never serialize complete meetings, projects or vaults.
function excerpt(value:string, length:number) {
  return value.replace(/\S+@\S+|\bsk-[\w-]{10,}|\bBearer\s+\S+|https?:\/\/\S+|(?:\+?\d[ ().-]*){9,}/gi,"[removed]")
    .replace(/\s+/g," ").trim().slice(0,length);
}

// Keep the sales copy separate from the internal record used to approve it.
// A match must be supported by the exact excerpt the model will see.
const generic = new Set((
  "all and any are can did does for from had has how into made more most one other our out per some than the then their " +
  "these they those through via was who will you help helped really possible have done before what when where which could " +
  "would need want build built about your with project projects work example examples similar system software workflow " +
  "solution client clients team teams that this there please like using use used worked make hai hain mein kya aap hum hume humko karna karte chahiye pehle aisa kuch banaya tha bhi"
).split(" "));
const equivalent = new Map([
  ["vendors","supplier"],["vendor","supplier"],["suppliers","supplier"],
  ["resumes","resume"],["candidates","candidate"],["applicants","candidate"],
  ["applicant","candidate"],["cvs","resume"],["invoices","invoice"],
  ["receipts","receipt"],["enquiries","inquiry"],["inquiries","inquiry"],
  ["enquiry","inquiry"],["leads","lead"],["routing","route"],["routed","route"],
  ["reminders","reminder"],["appointments","appointment"],["quotes","quote"],
  ["reconciliation","reconcile"],["reconciled","reconcile"],["reconciling","reconcile"]
]);
function keywords(text:string) {
  const words=text.toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").match(/[\p{L}\d]{3,}/gu)??[];
  return new Set(words.filter(w=>!generic.has(w)).map(w=>equivalent.get(w)??w));
}

function relevant(text:string, library:Knowledge[]) {
  const normalized=matchingText(text);
  if(pause.test(normalized) || commercial.test(salesTerms(normalized)))return;
  text=newTopic(normalized)??normalized;
  if(!text || negative.test(text) || pause.test(text) ||
    /\b(?:not|never|without|no need|exclude|skip|drop|remove|forget|don't|hold on|pause)\b/.test(text))return;
  const custom=library.filter(k=>!k.kind && !initialKnowledge.some(seed=>seed.id===k.id));
  const query=keywords(text);
  const phrase=" "+text.toLowerCase().replace(/[^\p{L}\d]+/gu," ")+" ";
  const ranked=custom.map(k=>{
    const title=excerpt(k.title,80);
    const terms=keywords(title+" "+excerpt(k.body,430));
    const hits=[...query].filter(word=>terms.has(word));
    const named=keywords(title).size>0 && title.length>=4 &&
      phrase.includes(" "+title.toLowerCase().replace(/[^\p{L}\d]+/gu," ").trim()+" ");
    return {k,named,score:hits.length};
  }).sort((a,b)=>Number(b.named)-Number(a.named) || b.score-a.score);
  const [best,next]=ranked;
  if(best?.named || best?.score>=2){
    if(best.named===next?.named && best.score===next.score)return;
    if(best.named || best.score>=3)return best.k;
  }
  const curated=retrieve(text,library.filter(k=>k.kind || initialKnowledge.some(seed=>seed.id===k.id)));
  return curated ?? (best?.score>=2?best.k:undefined);
}

const acknowledgment=/^(?:(?:ok(?:ay)?|got it|i see|understood|right|ji|haan|bilkul|achha|acha|theek hai|samajh (?:gaya|gayi|gaye))(?: |$))+$/;

// A reference gets the same boundary in retrieval and in the GPT prompt.
// Otherwise GPT can still pick up a stale subject even with no source attached.
function activeTurns(turns:Turn[]) {
  const recent=turns.slice(-6);
  const current=recent.at(-1);
  if(!current)return recent;
  const boundary=recent.findLastIndex(t=>newTopic(matchingText(t.text))!==undefined);
  const window=recent.slice(Math.max(0,boundary));
  if(!followUp(matchingText(current.text)))return window;
  let start=window.length-1;
  for(let i=start-1;i>=0;i--){
    const t=window[i];
    if(current.start-t.start>45 || window[i+1].start<t.start || t.overlap || current.overlap ||
      current.side==="unknown" || t.side==="unknown" ||
      (current.side==="client" && t.side==="client" && t.speaker!==current.speaker))break;
    const text=matchingText(t.text);
    if(pause.test(text) || commercial.test(salesTerms(text)))break;
    if(acknowledgment.test(clean(text)) || followUp(text))continue;
    start=i;
    break;
  }
  return window.slice(start);
}

function selectEvidence(turns:Turn[],library:Knowledge[]) {
  const current=turns.at(-1);
  if(!current)return;
  if(!followUp(matchingText(current.text)))return relevant(current.text,library);
  if(turns.length>1)return relevant(turns[0].text,library);
}

export function liveContext(turns:Turn[], knowledge:Knowledge[], manual=false, history:Advice[]=[]) {
  const recent = activeTurns(turns);
  const match = selectEvidence(recent,knowledge);
  const sources = match ? [match] : [];
  // Keep stable, anonymous references even when the six-turn window moves.
  const participants=new Map<string,number>();
  for(const turn of turns)if(turn.side && !participants.has(turn.speaker))participants.set(turn.speaker,participants.size+1);
  const input:LivePrompt = {
    turns: recent.map((turn,i)=>({
      speaker:turn.side ? turn.side+" "+participants.get(turn.speaker) :
        /^(?:you|rep|salesperson|alphacode ai)$/i.test(turn.speaker) ? "salesperson" :
        /^(?:speaker|call audio|meet participants)$/i.test(turn.speaker) ? "mixed" : "participant",
      text:excerpt(turn.text, i===recent.length-1 ? 1100 : 360)
    })),
    facts:sources.map(k=>({title:excerpt(k.title,80),text:excerpt(k.body,430),demo:k.kind==="demo"}))
  };
  const previous=new Set(recent.slice(0,-1).map(turn=>turn.id));
  const cues=history.filter(s=>s.kind==="gpt" && previous.has(s.turnId)).slice(-3);
  if(cues.length)input.priorSuggestions=cues.map(s=>excerpt(s.text,180));
  const last=recent.at(-1);
  const current=last?.text??"";
  if(last && recent.slice(-3,-1).some(t=>last.start>=t.start && last.start-t.start<=12 &&
    t.speaker===last.speaker && clean(t.text)===clean(current)))input.duplicate=true;
  const study=caseStudies.find(c=>c.id===match?.id && c.name.test(matchingText(current)));
  if(study && (manual || /^(?:how|what|where|which|who|why|did|can|could|would|tell|explain|show|walk)\b|\b(?:how did you|how was|kaise|kya)\b|\?$/i.test(matchingText(current)))){
    input.projectQuestion=true;
  }
  const guide=match && reviewedGuide(match);
  if(guide){
    const technical=/\b(?:backend|architecture|stack|database|server|storage|built|implement\w*|under the hood)\b/i.test(current);
    const lines=technical?[guide.backend,guide.customer,guide.operation]:[guide.customer,guide.operation,guide.backend];
    // Only include complete statements, including their qualifications.
    let text="";
    for(const line of lines)if(text.length+line.length+1<=430)text=(text+" "+line).trim();
    input.facts[0].text=excerpt(text,430);
    input.facts[0].demo=!!guide.demo;
  }
  return {input,sources};
}

export type LiveOutcome={suggestion:Advice}|{skipped:true}|{warning:string};

// The audio relay and saved-caption path must agree about silence. Voice checks
// and explicit Ask requests have their own path and never pass through this gate.
const filler=/^(?:(?:ok(?:ay)?|yes|yeah|yep|nope|right|sure|cool|great|perfect|got it|i see|understood|sounds good|makes sense|thanks?(?: a lot)?|thank you|hello|hi|hey|everyone|good (?:morning|evening|afternoon)|bye|um+|uh+|h+m+|mm+|mhm|uh huh|ji|haan|ach+ha|acha|theek hai|bilkul|samajh gaya)(?: |$))+$/;
const logistics=/^(?:can (?:you|everyone) (?:hear me|see (?:me|my screen|the (?:screen|slides?)))|(?:i|we) can (?:hear|see) you|you(?:'re| are) (?:on mute|muted)|let me share my screen|how are you(?: doing)?|one sec|silence|background noise|music)$/;
function clean(text:string){
  return matchingText(text).replace(/[^\p{L}\p{M}\p{N}']+/gu," ").trim();
}
export async function liveOutcome(turnId:string,input:LivePrompt,sources:Knowledge[],generate:()=>Promise<LiveResult>):Promise<LiveOutcome>{
  const current=input.turns.at(-1);
  const text=clean(current?.text??"");
  // Fast endpointing can split an unfinished lead-in. Keep it in the recent
  // context for the continuation without asking GPT to answer that fragment.
  if(unfinishedLeadIn(matchingText(current?.text??"")))return {skipped:true};
  if(!current || !text || meetingControl(current.text) || pause.test(matchingText(current.text)) || acknowledgment.test(text) || filler.test(text) || logistics.test(text) || input.duplicate)return {skipped:true};
  if(!input.manual && !input.projectQuestion && /^(?:latest suggestions?|transcript(?: transcript)?|review flow confirm flow|open preview|share this tab)$/.test(text))return {skipped:true};
  // After a presenter opens a demo, short fragments of field names and
  // example numbers are weak evidence. Do not turn them into sales questions.
  const readingForm=current.speaker==="mixed" && text.split(" ").length<=8 &&
    input.turns.slice(0,-1).some(t=>/\b(?:open preview|generate funnel|review flow|confirm flow|share this tab)\b/i.test(t.text)) &&
    !/\?|\b(?:why|what|which|when|where|can|could|should|would|must|want|needs?|add|change|please|kaise|kya)\b/i.test(current.text);
  if(readingForm && !input.manual && !input.projectQuestion)return {skipped:true};
  const reply=await generate();
  if(!reply.text)return {skipped:true};
  // A prior uncertain name used to redirect several unrelated follow-ups back
  // to GitHub. Never spend a second cue on an unchanged request for a link.
  const asksForLink=(s:string)=>/\b(?:repo(?:sitory)?|github|project name)\b/i.test(s) &&
    /\b(?:link|spell(?:ing)?|url|exact name)\b/i.test(s);
  if(asksForLink(reply.text) && (!/\b(?:github|repo(?:sitory)?|project name|spelling|link)\b/i.test(text) ||
    input.priorSuggestions?.some(asksForLink) && !/\b(?:another|other|different|second)\b/i.test(text)))return {skipped:true};
  const handoff=(s:string)=>/\b(?:handoff|stage)\b/i.test(s) && /\b(?:qualif\w+|capture|routing)\b/i.test(s);
  if(!input.manual && handoff(reply.text) && input.priorSuggestions?.some(handoff) && !/\b(?:change|instead|another|different|except)\b/i.test(text))return {skipped:true};
  const triggerQuestion=(s:string)=>/\b(?:trigger|start|initiate|kick off)\b/i.test(s) && /\b(?:automation|funnel|handoff|stage)\b/i.test(s);
  if(!input.manual && triggerQuestion(reply.text) && input.priorSuggestions?.some(triggerQuestion) &&
     !/\b(?:different|instead|changed|change|another|second)\b/i.test(text))return {skipped:true};
  if(!input.manual && !input.projectQuestion && clean(reply.text).split(" ").length>=8 && input.priorSuggestions?.some(old=>clean(old)===clean(reply.text)))return {skipped:true};
  return {suggestion:{...toAdvice(turnId,sources,reply),createdAt:Date.now()}};
}

export function toAdvice(turnId:string, sources:Knowledge[], result:LiveResult):Advice {
  const source=sources[result.sourceIndex];
  const advice:Advice={id:"gpt:"+turnId,turnId,kind:"gpt",text:result.text};
  if(result.details?.length)advice.details=result.details;
  if(source){
    const {id,title,url,kind}=source;
    // Use the precise reviewed copy for project walkthroughs. Edits and
    // removals must never bring back details from the old case.
    const study=reviewedCase(source);
    if(study){
      const guide=reviewedGuide(source);
      const points=study.points?.slice() ?? (guide?[guide.customer,guide.operation,guide.backend]:study.body.split(/(?<=[.!?]) +/));
      if(guide && study.points)points.push(guide.backend);
      if(id==="case-shapotools"){
        points.splice(0,points.length,"Extract each pump requirement from the tender.",
          "Link the draft response back to its source in the tender.",
          "Engineers check drawings and buyers confirm suppliers before sales sends the quote.");
      }
      advice.details=[...points,study.next];
    }
    advice.source={id,title,url,kind};
    advice.sourceText=source.body;
  }
  return advice;
}

export function suggestionError(error:unknown) {
  const message=error instanceof Error ? error.message : "";
  if(message.includes("$10"))return "GPT paused at the $10 budget limit.";
  if(/key|401/.test(message))return "Check the OpenAI key in the server settings.";
  if(message.includes("429"))return "OpenAI is rate limiting suggestions. Check usage and billing.";
  return "GPT could not suggest a reply for this turn.";
}
