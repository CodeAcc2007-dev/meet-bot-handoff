import {meetingControl, asking, goAhead, matchingText, negative, pain, pause, request, tentative, withdrawalTarget} from "./conversation.ts";
import {createHash} from "node:crypto";
import {InputError} from "./http.ts";
import type {Portfolio} from "./portfolio.ts";
import type {Meeting,Turn} from "./sales-analysis.ts";

export interface Review {
  known:string[]; selected:string[]; done:string[]; by:string; at:string;
}
type Kind="requirement"|"decision"|"removed"|"task"|"question"|"note";
interface Item {
  id:string; meetingId:string; kind:Kind; text:string;
  turnId?:string; written:boolean; done:boolean;
}

const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,24);
const normalize=(s:string)=>s.toLowerCase().replace(/[’‘]/g,"'").replace(/[^\p{L}\d]+/gu," ").trim();
const excluded=/\b(?:drop(?:ped)?|remove[ds]?|cancel(?:le?d|ed)?|skip(?:ped)?|exclude[ds]?|postpone[ds]?|defer(?:red)?|scrap(?:ped)?|reject(?:ed)?)\b|\b(?:leave out|out of scope|no longer|do not include|don't (?:need|want|include|build)|no need for|not (?:included|required|needed))\b/i;
const intent=/\b(?:we (?:need|want|require)|must (?:include|create|support|allow|generate|send|show|track|handle|have|provide|automate)|please (?:add|build|include)|should (?:have|include|support)|requirement)\b/i;
const decided=/\b(?:agreed (?:on|to|that)|decided (?:on|to|that)|confirmed|approved|finali[sz]ed|decision|deadline is|launch (?:date is|is|on|by|moved to))\b/i;
const followUp=/^(?:next steps?|to do|action item|(?:i|we)(?:'ll| will) (?:send|share|check|confirm|review|follow up|prepare|schedule)|(?:[\p{L}]+ ){1,3}(?:to|will) (?:send|share|review|confirm|prepare|schedule|follow up)|(?:please )?(?:send|share|schedule|follow up|prepare))\b/iu;
function classify(text:string,turn?:Turn):Kind|undefined {
  const normalized=matchingText(text);
  if(meetingControl(text) || pause.test(normalized) || goAhead.test(normalized))return;
  if(/\?|\b(?:maybe|might|perhaps|considering|tentative|unsure)\b/i.test(text))
    return /\b(?:who|when|how much|which|deadline|sign off|approve|launch)\b/i.test(text) || asking.test(normalized)?"question":undefined;
  if(turn?.side==="unknown" || turn?.overlap)return;
  const agency=turn?.side==="agency" || (turn && /^(?:rep|salesperson|you|alphacode ai)$/i.test(turn.speaker));
  if(tentative.test(normalized))return agency?undefined:"note";
  if(withdrawalTarget(normalized))return agency?"note":"removed";
  if(negative.test(normalized))return agency?undefined:"note";
  if(excluded.test(text))return agency?"note":"removed";
  if(/\b(?:never|not|don't|haven't|hasn't|won't|can't|no)\b/i.test(text))return;
  if(followUp.test(text))return "task";
  if(agency)return;
  if(asking.test(normalized))return "question";
  if(decided.test(text))return turn && /^(?:call audio|meet participants?|speaker)$/i.test(turn.speaker)?"note":"decision";
  if(intent.test(text) || request.test(normalized))return "requirement";
  if(pain.test(normalized))return "note";
}

function collect(m:Meeting):Item[] {
  const entries=new Map<string,Item>();
  function add(kind:Kind,text:string,turn?:Turn,written=false){
    text=text.trim();
    const key=normalize(text);
    if(!key || entries.has(key))return;
    const id=digest([m.id,kind,text,turn?.id,turn?.speaker,turn?.side,written]);
    entries.set(key,{id,meetingId:m.id,kind,text,turnId:turn?.id,written,
      done:written && kind==="task" && Boolean(m.notes?.completed.includes(text))});
  }
  for(const s of m.notes?.tasks??[])add("task",s,undefined,true);
  for(const s of m.notes?.decisions??[])add(excluded.test(s)?"removed":"decision",s,undefined,true);
  for(const s of m.notes?.requirements??[])add(excluded.test(s)?"removed":"requirement",s,undefined,true);
  const turns=new Map(m.turns.map(t=>[t.id,t]));
  const handled=new Set<string>();
  for(const agreement of [...(m.agreements??[])].reverse()){
    const {turnId,scopeTurnId,withdrawnTurnId}=agreement;
    handled.add(turnId);handled.add(scopeTurnId);
    if(withdrawnTurnId)handled.add(withdrawnTurnId);
    if(turns.get(turnId)?.overlap || turns.get(scopeTurnId)?.overlap)continue;
    add(withdrawnTurnId || excluded.test(agreement.scope)?"removed":"decision",agreement.scope,turns.get(withdrawnTurnId??turnId));
  }
  for(const a of m.actions){
    if(handled.has(a.turnId))continue;
    const original=turns.get(a.turnId);
    if(original?.overlap || original?.side==="unknown" || original?.side==="agency")continue;
    handled.add(a.turnId);
    if(a.withdrawnTurnId)handled.add(a.withdrawnTurnId);
    const text=a.brief.split("\n\n")[0];
    add(a.status==="withdrawn" || excluded.test(text)?"removed":"requirement",text,turns.get(a.withdrawnTurnId??a.turnId));
  }
  function scan(text:string,turn?:Turn){
    const parts=text.replace(/[’‘]/g,"'").split(/\n+|(?<=[.!?])\s+/);
    for(const [i,part] of parts.entries()){
      if(part.length>500 || part.trim().length<5)continue;
      const kind=classify(part.trim(),turn);
      // Keep an immediate noun-phrase clarification alongside a short request.
      const detail=parts[i+1];
      if(kind==="requirement" && part.length<80 && detail && detail.length<220 &&
        /^(?:a|an|the) (?:proper|full|complete|end.to.end)\b/i.test(detail) && !classify(detail,turn)){
        add(kind,part+" "+detail,turn);
      }else if(kind)add(kind,part,turn);
    }
  }
  if(m.notes?.details)scan(m.notes.details);
  for(const t of m.turns)if(!handled.has(t.id))scan(t.text,t);
  if(m.source==="whatsapp" || m.source==="recording"){
    for(const s of m.summary)scan(s);
    if(!entries.size && m.summary[0])add("note",m.summary[0]);
  }
  if(!entries.size){
    const topic=m.turns.find(t=>!meetingControl(t.text) && t.text.length>=18 && !t.overlap && t.side!=="unknown" && t.side!=="agency");
    if(topic)add("note",topic.text.slice(0,500),topic);
  }
  return [...entries.values()];
}

const stop=new Set("the for from with that this those and are was into must should have need want will please build include add use drop remove cancel skip exclude leave out scope not don longer agreed decided confirmed approved launch deadline date friday monday tuesday wednesday thursday saturday sunday hai hain chahiye hume mujhe humein humko chhodo nahi bana karo".split(" "));
function signals(item:Item){
  const s=normalize(item.text);
  const words=new Set(s.split(" ").filter(w=>w.length>2 && !stop.has(w)));
  const when=s.match(/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b|\b\d{1,2} (?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*/)?.[0];
  const cadence=s.match(/\b(?:daily|weekly|monthly|quarterly|yearly)\b/)?.[0];
  const amount=/\b(?:budget|cost|price|fee)\b/.test(s)?item.text.match(/\d[\d,.]*/)?.[0].replace(/[,\.]+$/,""):undefined;
  const milestone=/\b(?:launch|go live|deadline|release)\b/.test(s);
  return {item,words,when,cadence,amount,milestone};
}
function conflict(a:ReturnType<typeof signals>,b:ReturnType<typeof signals>){
  const shared=[...a.words].some(word=>b.words.has(word));
  if((a.item.kind==="removed")!==(b.item.kind==="removed"))return shared || (a.milestone && b.milestone);
  if(a.item.kind==="removed")return false;
  if(a.amount && b.amount && a.amount!==b.amount)return true;
  if(a.when && b.when && a.when!==b.when && (shared || a.milestone && b.milestone))return true;
  return Boolean(shared && a.cadence && b.cadence && a.cadence!==b.cadence);
}

export function projectDraft(p:Portfolio,meetings:Meeting[]){
  const records=meetings.filter(m=>m.projectId===p.id && m.endedAt && m.source!=="rehearsal" && !m.title.endsWith("· rehearsal"))
    .sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt) || a.id.localeCompare(b.id));
  const items=records.flatMap(collect);
  const known=new Set(p.review?.known),selected=new Set(p.review?.selected),done=new Set(p.review?.done);
  for(const item of items)if(!item.written && item.kind==="task")item.done=done.has(item.id);
  const ids=new Set(items.map(item=>item.id));
  const missing=[...selected].filter(id=>!ids.has(id)).length;
  const fresh=items.filter(item=>!known.has(item.id));
  const scope=items.filter(i=>i.kind!=="task" && i.kind!=="note" && i.kind!=="question").map(signals);
  const conflicts:[string,string][]=[];
  for(let i=0;i<scope.length;i++)for(let j=i+1;j<scope.length;j++){
    if(conflict(scope[i],scope[j]))conflicts.push([scope[j].item.id,scope[i].item.id]);
  }
  const revision=digest([p.version,items,records.map(m=>[m.id,m.notes?.revision,m.createdAt])]);
  return {revision,items,conflicts,missing,fresh:fresh.length,
    current:items.filter(i=>selected.has(i.id)),
    suggested:items.filter(i=>selected.has(i.id) || (!known.has(i.id) && i.kind!=="note")).map(i=>i.id)};
}

export function reviewSelection(p:Portfolio,meetings:Meeting[],body:Record<string,unknown>){
  const draft=projectDraft(p,meetings);
  if(draft.revision!==body.revision)throw new InputError(409,"The project or its sources changed. Refresh and review the new draft.");
  const ids=body.selected;
  if(!Array.isArray(ids) || ids.some(id=>typeof id!=="string"))throw new InputError(400,"Choose the items to keep.");
  const accepted=new Set(ids);
  const items=draft.items.filter(i=>accepted.has(i.id));
  if(items.length!==ids.length)throw new InputError(400,"Choose each item from this project only once.");
  if(draft.conflicts.some(([a,b])=>accepted.has(a) && accepted.has(b)))
    throw new InputError(409,"Resolve conflicting statements before approving.");
  return {draft,items};
}
