import {meetingControl, asking, goAhead, matchingText, negative, pause, request, tentative, unfinishedLeadIn, withdrawalTarget} from "./conversation.ts";
import { caseKnowledge, caseStudies, matchCase, salesTerms } from "./case-studies.ts";
import { projects, workflowAutomation } from "./catalog.ts";
import { suggest } from "./suggestions.ts";

export interface ProjectEvidence {
  projectId:string; meetingId:string; approvedBy:string; approvedAt:string; needsReview?:boolean;
}
export interface Knowledge { evidence?:ProjectEvidence; kind?: "demo"; version?: number; id: string; title: string; body: string; url: string }
export type Side = "agency" | "client" | "unknown";
export interface Phrase { offset:number; start:number; end:number }
export interface Turn { phrases?:Phrase[]; control?:true; side?:Side; overlap?:boolean; id: string; text: string; speaker: string; start: number; gpt?: "pending"|"ready"|"failed"|"skipped"; gptError?:string }
export interface Advice { details?:string[]; createdAt?:number; id: string; turnId: string; text: string; kind?: "coach" | "check" | "gpt" | "lookup"; nextQuestion?: string; approvedBrief?: string; sourceText?: string; source?: Pick<Knowledge, "id" | "title" | "url" | "kind"> }
export interface Action { withdrawnTurnId?:string; id: string; turnId: string; brief: string; approvedBrief?: string; scopeTurnId?: string; status: "proposed" | "approved" | "withdrawn" }
export interface Agreement { turnId: string; scopeTurnId: string; scope: string; withdrawnTurnId?: string }
export interface ProjectNotes {
  participants:string; details:string; requirements:string[]; decisions:string[]; tasks:string[]; completed:string[]; revision:number;
}
export function speakerLabel(turn:Turn) {
  return turn.side ? turn.speaker+" · "+({agency:"Our team",client:"Client",unknown:"Unassigned"})[turn.side] : turn.speaker;
}
export interface Meeting {
  debrief?:import("./debrief.ts").Debrief;
  deck?:import("./slides.ts").Deck;
  prospectGrant?:import("./prospect.ts").Grant; sharingVersion?:number;
  groupCall?:boolean;
  deliveries?:import("./delivery.ts").Delivery[];
  liveGPT?:boolean; projectId?:string; source?: "recording" | "whatsapp" | "rehearsal"; channel?: "whatsapp"; notes?:ProjectNotes;
  id: string; title: string; calendarEventId?: string | null; createdAt: string; endedAt: string | null;
  turns: Turn[]; suggestions: Advice[]; actions: Action[]; agreements?: Agreement[]; summary: string[];
}

export const initialKnowledge: Knowledge[] = [workflowAutomation, ...projects.map(p => p.evidence)]
  .map(({ id, title, excerpt, url }) => ({ id, title, body: excerpt, url })).concat(caseKnowledge);

const stopWords = new Set("about after again around before being build built could doing going have like make need please should some that their them there these they this want what when where which with would your".split(" "));
function terms(text: string) {
  return new Set((text.toLowerCase().match(/[\p{L}\d]{4,}/gu) || []).filter(t => !stopWords.has(t)));
}
export function retrieve(text: string, knowledge: Knowledge[]) {
  if (uncertain.test(text) || /\b(?:without|exclude|excluding|skip|no need for|leave out)\b/i.test(text)) return;
  // An adjacent case study cannot establish a price, delivery commitment, or other commercial term.
  const commercial = /\b(price|pricing|cost|budget|deadline|timeline|guarantee)\b/i;
  const pricing = commercial.test(salesTerms(text));
  if (pricing) {
    knowledge = knowledge.filter(k => commercial.test(k.title) && !initialKnowledge.some(seed => seed.id === k.id));
  }
  const study = matchCase(text);
  if (!study && caseStudies.filter(item=>item.name.test(text)).length>1) return;
  if (study && !pricing) {
    // Use the current workspace copy. Deletions and edits take precedence over seed copy.
    return knowledge.find(k => k.id === study.id);
  }
  // General overlaps like "project requirements" do not prove a case-study match.
  knowledge = knowledge.filter(k => !caseStudies.some(c => c.id === k.id && c.body === k.body));
  const delivered = /\b(?:delivered|deployed|previous client|other clients|client work|past project|case stud(?:y|ies))\b/i.test(text);
  const demoRequest = !delivered && /\b(?:demo|prototype|preview|show me|walk me through)\b/i.test(text);
  if (demoRequest && /^(?:can|could|may) (?:we|i) (?:see|try|open) (?:the |a |our )?(?:demo|prototype|preview)[?!. ]*$/i.test(text.trim())) {
    const ready = knowledge.filter(k => k.kind === "demo");
    if (ready.length === 1) return ready[0];
  }
  knowledge = knowledge.filter(entry => entry.kind !== "demo" || demoRequest);
  const query = terms(text);
  const ranked = knowledge.map(entry => {
    const words = terms(entry.body + " " + entry.title);
    return { entry, score: [...query].filter(term => words.has(term)).length };
  }).sort((a, b) => b.score - a.score);
  if (ranked[0]?.score >= 2 && ranked[0].score > (ranked[1]?.score ?? 0)) return ranked[0].entry;
  const id = suggest(text).evidence[0]?.id;
  // Curated aliases apply only while the original supporting fact still exists.
  return knowledge.find(k => k.id === id && initialKnowledge.some(orig => orig.id === id && orig.body === k.body && orig.title === k.title));
}

const siteTerm=/\b(?:website|web site|home ?page|landing page|online (?:store|shop)|storefront)\b/i;
const dealRequest=/\b(?:(?:please|let's|let us) (?:redesign|design|revamp)|(?:we|i) (?:need|want) automations?|the (?:home ?page|landing page|storefront) (?:should|must))\b/i;
const decision = /\b(?:we agreed|we(?:'ll| will) go (?:with|ahead)|let(?:'s| us) (?:build|make|start|create|add|include|use|automate)|(?:we|i) (?:need|want)(?: you)? (?:to |a |an |the |something )|(?:send|route|forward) .{1,100} (?:for|to) |please (?:build|make|create|add|automate)|the (?:website|app|system|workflow|automation) (?:should|must))\b/i;
const uncertain = /\b(?:not|never|maybe|perhaps|might|instead of|don't|do not|haven't|haven’t)\b/i;
const question = /\?|^(?:what|when|how|who|which|can|could|do|does|have|is|are)\b/i;
const salesPrompts = [
  [/\b(?:too expensive|too costly|over (?:our )?budget|can.t afford)\b/i, "Which part would have to work first for a smaller pilot to be worthwhile?"],
  [/\b(?:already (?:use|have|pay for)|existing (?:system|tool|platform))\b/i, "What works well in your current setup, and where does your team still step in?"],
  [/\b(?:data privacy|sensitive data|confidential data|security requirements?)\b/i, "Which information needs to stay inside your systems, and who can see it?"],
  [/\b(?:next steps?|where do we go from here|what happens next)\b/i, "Who should review the demo, and when would you like to go through it?"],

] as const;
const cues = [
  ...salesPrompts,
  [/\b(?:cost|budget|price|pricing)\b/i, "Which part should we price first, and what budget do you have in mind?"],
  [/\b(?:deadline|launch|timeline)\b/i, "What date are you working toward, and what needs to be ready by then?"],
  [/\b(?:résumés?|resumes?|applicants?|applications?|candidates?)\b/i, "What should the reviewer see first, and which decisions should stay with your team?"],
  [/\b(?:emails?|inbox|messages?)\b/i, "Which messages take the most time, and who should check a draft before it goes out?"],
  [/\b(?:approval|approve|finance)\b/i, "Who needs to sign off, and what should happen when a request needs another review?"],
  [/\b(?:site inspections?|inspectors?|inspection reports?|site visits?)\b/i, "How do your site notes turn into a finished report today?"],
  [/\b(?:suppliers?|vendors?|procurement)\b/i, "What matters most when you compare suppliers?"],
  [/\b(?:website|web site|home ?page|landing page|online (?:store|shop)|storefront|site (?:visitors?|traffic|design))\b/i, "What is the first thing you want a visitor to do on the site?"],
  [/\b(?:agents?|automations?|workflow)\b/i, "Could you walk me through one real example from start to finish?"],
] as const;

function reviewedBrief(turn: Turn, history: Turn[]) {
  const requirement = turn.text;
  if(turn.overlap)return requirement.slice(0,4000);
  if (!/\b(?:this|that|those|them|these|it|same|as discussed)\b/i.test(requirement)) return requirement.slice(0, 4000);
  const context = history.filter(t => t.text.length >= 15 && !uncertain.test(t.text)).slice(-2);
  if (!context.length) return requirement.slice(0, 4000);
  return [requirement, "", "Relevant lines from the call", ...context.map(t => `${t.speaker}: ${t.text.slice(0, 360)}`)].join("\n").slice(0, 4000);
}

// Never use the generic retrieval cutoff for cancellations. It drops both
// "RFQ" and "app" and can make unrelated short project names indistinguishable.
function scopeTerms(value:string) {
  const words=matchingText(value).match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  return new Set(words.filter(word=>!stopWords.has(word) && !/^(?:a|an|the|of|for|to|we|i|our|is|it|ek|ka|ki|ke|ko|hai|chahiye)$/.test(word)));
}
function withdrawnItem<T>(target: string, entries: T[], scope: (entry: T) => string) {
  if (/^(?:that|this|it)(?: (?:idea|part|feature))?[.! ]*$/i.test(target)) return entries.at(-1);
  const named = scopeTerms(target);
  const matches = entries.map(entry => ({
    entry, score: [...scopeTerms(scope(entry))].filter(word => named.has(word)).length,
  })).sort((a, b) => b.score - a.score);
  return matches[0]?.score === named.size && matches[0].score > (matches[1]?.score ?? 0) ? matches[0].entry : undefined;
}

export function voiceCheck(turn:Turn, prior?:Turn): Advice | undefined {
  const text = turn.text.replace(/[’‘]/g, "'");
  // Run before speaker filtering. A rep testing the microphone must get a response too.
  const normalized = matchingText(text).replace(/[^\p{L}\p{M}\p{N}' ]/gu," ").replace(/ +/g," ").trim();
  if (negative.test(normalized)) return;
  const check = normalized.match(/\b(?:say|show|display|write|type|reply(?: with)?) (?:the word )?(hi|high|hello|ready)\b/);
  const splitCheck=prior && prior.speaker===turn.speaker && turn.start>=prior.start && turn.start-prior.start<=15 &&
    /\b(?:listening to me|hear me|you(?:'re| are) ready|mic check)\b/i.test(prior.text) &&
    !negative.test(matchingText(prior.text)) && !/\b(?:don't|never|not|stop)\b/i.test(prior.text) && /^(?:please )?(?:say|show|display|write|reply)\b/.test(normalized);
  const micTest = /^(?:(?:hey )?meet ?bot )?(?:mic check|microphone check|sound check|can you hear me|are you listening)(?: please)?$/.test(normalized);
  if ((micTest || (check && (splitCheck || /\b(?:listen\w*|hear|hearing|ready|meet ?bot|on (?:the )?top|on screen|mic check)\b/.test(normalized)))) &&
    !/\b(?:do not|don't|never|stop|not|shouldn't)\b/.test(normalized)) {
    const response = check?.[1]==="hello" ? "Hello" : check && check[1]!=="ready" ? "Hi" : "Ready";
    return {id:turn.id,turnId:turn.id,kind:"check",text:response};
  }
}

export function analyze(meeting: Meeting, turn: Turn, knowledge: Knowledge[]) {
  const text = turn.text.replace(/[’‘]/g, "'");
  const check=voiceCheck(turn,meeting.turns.at(-2));
  if(check) { meeting.suggestions.push(check); return; }
  if(meetingControl(text) || (!meeting.groupCall && turn.speaker==="You"))return;
  // Group roles are explicit. A colleague saying "yes" must never speak for a buyer.
  // Keep every speaker in the transcript and GPT context, including unassigned guests.
  if(meeting.groupCall && turn.side!=="client")return;
  // Concurrent captions can contain a complete request. Never infer a reply across them.
  const normalized=matchingText(text);
  if(pause.test(normalized) || tentative.test(normalized) || unfinishedLeadIn(normalized))return;
  const withdrawal = text.match(/\b(?:skip|drop|remove|forget|leave out|don't (?:build|include|add))\s+(.+)/i);
  const namedTarget=withdrawalTarget(normalized);
  const target=namedTarget ?? (withdrawal && !text.includes("?") && !uncertain.test(text.slice(0, withdrawal.index)) ? withdrawal[1] : undefined);
  if (target && !turn.overlap) {
    const agreements = (meeting.agreements ?? []).filter(a => !a.withdrawnTurnId);
    const pending = meeting.actions.filter(a => a.status === "proposed");
    const scopes = new Map<string, string>();
    for (const action of pending) scopes.set(action.scopeTurnId ?? action.turnId, action.brief);
    for (const agreement of agreements) scopes.set(agreement.scopeTurnId, agreement.scope);
    const candidates = meeting.turns.filter(t => scopes.has(t.id));
    const last = withdrawnItem(target, candidates, t => scopes.get(t.id)!);
    if(meeting.groupCall && last){
      const owner=agreements.find(a=>a.scopeTurnId===last.id)?.turnId ??
        pending.find(a=>(a.scopeTurnId??a.turnId)===last.id)?.turnId;
      if(meeting.turns.find(t=>t.id===owner)?.speaker!==turn.speaker)return;
    }
    const agreement = last && agreements.find(a => a.scopeTurnId === last.id);
    const action = last && pending.find(a => (a.scopeTurnId ?? a.turnId) === last.id);
    if (agreement) agreement.withdrawnTurnId = turn.id;
    if (action) {action.status = "withdrawn";action.withdrawnTurnId=turn.id;}
    if (agreement || action) return;
  }
  const rep = !meeting.groupCall && /^(?:rep|salesperson|alphacode ai|you)$/i.test(turn.speaker);
  const social = /^(?:(?:hey|hi|hello)(?: everyone| there)?|(?:hey[, ]+)?how (?:are you|is it going|are we doing)(?: (?:today|everyone))?|thanks(?: very much| for joining)?)[!.,? ]*$/i.test(text);
  const excluded = /\b(?:without|no need for|not interested in|don.t (?:need|want|mention|suggest|discuss|bring up)|exclude|excluding)\b/i.test(text);
  if (social || excluded || negative.test(normalized) || namedTarget) return;
  const buildable = /\b(?:build|make|design|create|add|route|send|automate|review|track|collect|notify|show|approve|site|app|system|platform|portal|inbox|board|queue|form|tool|assistant|workflow|automations?|dashboard|prototype|demo|integration)\b/i;
  const reference = /\b(?:like|similar to|same as)\b/i.test(text) && matchCase(text);
  const isBuildable=(value:string)=>buildable.test(value)||siteTerm.test(value);
  const committed = (decision.test(text) || request.test(normalized) ||
    (dealRequest.test(text) && (siteTerm.test(text) || /\bautomations?\b/i.test(text)))) && !asking.test(normalized) && (isBuildable(normalized) || reference) && !text.includes("?") && !uncertain.test(text);
  const previous = meeting.turns.at(-2);
  const explicitGoAhead=meeting.groupCall && goAhead.test(normalized);
  const previousText=matchingText(previous?.text??"");
  const accepts = explicitGoAhead || /^(?:yes|agreed|we agreed|exactly|that's right|let's do that)[,.! ]*(?:that works|please|go ahead|let's do (?:it|that))?[.! ]*$/i.test(text);
  const specificProposal = /\b(?:build|make|route|send|automate|website|workflow|prototype|demo|launch|deliver|budget|price|by (?:monday|tuesday|wednesday|thursday|friday|next)|start with)\b/i;
  const mixed=meeting.liveGPT && /^(?:call audio|meet participants?|speaker)$/i.test(turn.speaker);
  const proposal=/^(?:(?:can|shall|should|could) we |let's |how about |we (?:propose|suggest|could|can) )/i;
  const clearExchange=!meeting.groupCall || (!turn.overlap && !previous?.overlap && previous?.side==="agency" &&
    (proposal.test(previousText) || /^(?:kya )?hum .+ (?:banayein|banaye|bana dein|bana de|shuru karein)[? .]*$/.test(previousText))
    && turn.start>previous.start && turn.start-previous.start<=20);
  const acceptedPrevious = !mixed && clearExchange && accepts && previous && !uncertain.test(previous.text) &&
    !negative.test(previousText) && !tentative.test(previousText) &&
    (!explicitGoAhead || (isBuildable(previousText) && /\b(?:build|make|create|add|automate|banayein|banaye|bana dein|bana de|shuru karein)\b/.test(previousText))) &&
    !/^(?:what|when|who|where|why|which|how (?!about))\b/i.test(previous.text) && (explicitGoAhead || specificProposal.test(previous.text) || siteTerm.test(previousText));
  const jointStatement = /^(?:yes[, ]+)?we(?: have|'ve)? agreed (?:on|to|that) (.+)/i.exec(text);
  // A known speaker cannot confirm their own proposal on the other party's behalf.
  const sameKnownSpeaker = previous && previous.speaker === turn.speaker &&
    !/^(?:call audio|meet participants|speaker)$/i.test(turn.speaker);
  const confirmed = !mixed && !turn.overlap && jointStatement && !uncertain.test(text) && !text.includes("?") ? turn
    : acceptedPrevious && !sameKnownSpeaker ? previous : undefined;
  if (confirmed) {
    const agreements = meeting.agreements ??= [];
    const evidence = confirmed === turn ? jointStatement![1] : confirmed.text;
    const scope = evidence.replace(/^(?:(?:could|can|shall|should) we |let(?:'s| us) )/i, "").replace(/\?$/, ".");

    if (!agreements.some(a => !a.withdrawnTurnId && (a.scopeTurnId === confirmed.id || a.scope.toLowerCase() === scope.toLowerCase()))) {
      agreements.push({ turnId: turn.id, scopeTurnId: confirmed.id, scope });
    }
  }
  if (rep) return;
  const requirement = committed ? turn : acceptedPrevious && !sameKnownSpeaker && isBuildable(previousText) ? previous : undefined;
  const brief = requirement ? reviewedBrief(requirement, meeting.turns.slice(0, committed ? -1 : -2)) : undefined;
  if (brief && !meeting.actions.some(a => a.status !== "withdrawn" && ((a.scopeTurnId ?? a.turnId) === requirement!.id || a.brief.toLowerCase() === brief.toLowerCase()))) {
    meeting.actions.push({ id: turn.id, turnId: turn.id, scopeTurnId: requirement!.id, brief, status: "proposed" });
  }
  // Older offline samples retain their original deterministic evaluation baseline.
  if (meeting.liveGPT) return;
  const verify = /\b(?:how many (?:employees|clients|people|staff)|number of (?:employees|clients)|certifications?|certified|headcount|revenue|headquarters|guarantee(?:d)?|how much (?:did|does) .+ (?:save|earn))\b/i.test(text);
  const relatedQuestion = /\b(?:anything similar|something similar|similar work|done (?:this|that|it) before|how did (?:it|that) work|who (?:decides|chooses|reviews|approves)|tell me more|any examples?)\b/i.test(text);
  const follow = previous && turn.start - previous.start <= 45 && turn.start >= previous.start &&
    relatedQuestion && !uncertain.test(previous.text) && !/\b(?:skip|exclude|without|drop|remove|forget|ignore)\b/i.test(previous.text);
  const context = follow && !matchCase(text) && matchCase(previous.text) ? previous.text+" "+text : text;
  const objection = salesPrompts.some(([pattern])=>pattern.test(text));
  const source = verify || objection ? undefined : retrieve(context, knowledge);
  const study = caseStudies.find(item => item.id === source?.id && item.body === source.body && item.url === source.url);
  const related = source ? { id: source.id, title: source.title, url: source.url, kind: source.kind } : undefined;
  const prompt = cues.find(([pattern]) => pattern.test(text))?.[1];
  const scopePrompt = brief && /\b(?:finance|second approval)\b/i.test(brief)
    ? "If finance sends a request back, who should get it and what should they see?"
    : undefined;
  const originalProject = source && initialKnowledge.some(k => k.id === source.id && k.body === source.body);
  const example = source?.kind === "demo" ? `There’s a working demo for this call. Would you like to try ${source.title}?` : originalProject && source.id === "alphacode-shapotools"
    ? "We helped a team turn a pricing spreadsheet into a tool that checks the rules and prepares each offer. Could you show me how your approval works today?"
    : source?.body;
  const unknownFact = verify || /\b(?:how many|number of|employees|clients (?:are|do you have))\b/i.test(text)
    ? "I’ll check that with the team and follow up with a verified answer." : undefined;
  const noMatch = /\b(?:have (?:you|we) (?:ever |already )?(?:built|automated|worked|done|compared|delivered)|case studies|anything similar)\b/i.test(text);
  const fallback = noMatch ? "I’ll check our project history before promising a match. Which part matters most?"
    : question.test(text) ? "What would a good result look like for your team?" : undefined;
  const advice = example ?? unknownFact ?? (objection ? prompt : scopePrompt ?? prompt) ?? fallback;
  if (advice && (advice !== meeting.suggestions.at(-1)?.text || (study && relatedQuestion))) {
    meeting.suggestions.push({ id: turn.id, turnId: turn.id, text: advice, ...(study && {nextQuestion:study.next}), source: related, sourceText: source?.body });
  }
}

export function summarize(meeting: Meeting) {
  const items: string[] = [];
  const actionTurns = new Set([...meeting.actions, ...meeting.suggestions.filter(s=>s.kind==="check")].map(a => a.turnId));
  const agreements = meeting.agreements ?? [];
  for (const agreement of agreements) {
    actionTurns.add(agreement.turnId);
    actionTurns.add(agreement.scopeTurnId);
    if (agreement.withdrawnTurnId) actionTurns.add(agreement.withdrawnTurnId);
  }
  const topics = new Map<string, Turn>();
  for (const turn of meeting.turns) {
    if (meetingControl(turn.text) || actionTurns.has(turn.id) || turn.text.length < 15) continue;
    const cue = cues.find(([pattern]) => pattern.test(turn.text));
    const material = question.test(turn.text) || /\b(?:must|currently|today|manual|hours?|days?|problem|challenge|goal|users?|team|follow up|next steps?|skip|drop|remove)\b/i.test(turn.text);
    if (!cue && !material) continue;
    const topic = cue?.[1] ?? [...terms(turn.text)].slice(0, 3).join(" ");
    topics.delete(topic);
    topics.set(topic, turn);
  }
  for (const turn of [...topics.values()].slice(-6)) items.push(`${speakerLabel(turn)}: ${turn.text}`);
  for (const agreement of agreements) {
    const owner=meeting.groupCall && meeting.turns.find(t=>t.id===agreement.turnId);
    const label=agreement.withdrawnTurnId ? "Removed from scope" : owner ? "Confirmed by "+owner.speaker : "Agreed on the call";
    items.push(`${label}: ${agreement.scope}`);
  }
  for (const action of meeting.actions) {
    const agreement = agreements.find(a => a.scopeTurnId === (action.scopeTurnId ?? action.turnId));
    if (agreement && (action.status !== "approved" || agreement.scope === (action.approvedBrief ?? action.brief))) continue;
    const label = { approved: "Approved build brief", proposed: "Proposed requirement", withdrawn: "Removed from scope" }[action.status];
    const owner=meeting.groupCall && meeting.turns.find(t=>t.id===action.turnId);
    const brief=action.approvedBrief ?? action.brief;
    items.push(owner ? `${label} (${owner.speaker}): ${brief.split("\n\n")[0]}` : `${label}: ${brief}`);
  }
  return items;
}
