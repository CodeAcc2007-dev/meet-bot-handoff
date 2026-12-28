import {approvedRepository,githubAnswer,publicName,webAnswer,type SearchMode} from "./project-search.ts";
import {InputError} from "./http.ts";
import {meetingControl} from "./conversation.ts";
import {planMvp,type PlannerModel} from "./mvp-planner.ts";
import {appointment,type Appointment} from "./appointments.ts";
import {changeDeck,masterView,slideView,studioReferences} from "./slides.ts";
import {background,reviewable,setSharing,stopSharing,updateProspect} from "./prospect.ts";
import {withPresenter} from "./presenter.ts";
import {advance,authenticate,startDelivery,resumeDelivery,type PrivateDelivery} from "./delivery.ts";
import {projectDraft,reviewSelection} from "./project-update.ts";
import { caseKnowledge, reviewedGuide, namedCases } from "./case-studies.ts";
import { editProject, publicProject, saveVault, type Portfolio } from "./portfolio.ts";
import { createHash, randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { analyze, voiceCheck, type Turn, initialKnowledge, retrieve, summarize } from "./sales-analysis.ts";
import type { Advice, Knowledge, Meeting, ProjectNotes } from "./sales-analysis.ts";
import { suggest } from "./suggestions.ts";
import type { Suggestion } from "./suggestions.ts";
import { openAIKey } from "./connection.ts";
import {liveContext, suggestionError, toAdvice, liveOutcome, type LiveOutcome} from "./live-suggestions.ts";
import { buildPreview, draftSummary, generateCoach, generateLiveSuggestion } from "./sales-openai.ts";
import type { Preview } from "./sales-openai.ts";

export interface Project {
  id: string; meetingId: string; actionId: string; brief: string; status: "queued" | "building" | "failed" | "ready";
  createdAt: string; preview?: Preview; error?: string;
}
const tables = ["meetings", "knowledge", "projects", "coach_requests", "portfolio", "migrations", "deliveries", "appointments"] as const;
type Table = typeof tables[number];
export type Snapshot = Record<Table, {id:string;data:string}[]>;
interface CoachRequest { meetingId?:string; id: string; hash: string; status: "sent" | "ready" | "failed" }
export class SalesError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}
function field(raw: unknown, name: string, max: number) {
  if (typeof raw !== "string" || !raw.trim() || raw.trim().length > max) throw new SalesError(400, `Enter ${name} (1–${max} characters).`);
  return raw.trim();
}
function identifier(input: unknown) {
  if (typeof input !== "string" || !/^[\w.:-]{1,128}$/.test(input)) throw new SalesError(400, "Supply a valid identifier.");
  return input;
}
function projectNotes(body:Record<string,unknown>, previous?:ProjectNotes):ProjectNotes {
  if ((previous?.revision ?? 0)!==body.revision) throw new SalesError(409,"These notes changed. Open the record again.");
  function list(key:string) {
    const rows=body[key] ?? [];
    if (!Array.isArray(rows) || rows.length>40) throw new SalesError(400,"Use up to 40 lines per section.");
    return [...new Set(rows.map(value=>field(value,key,500)))];
  }
  const tasks=list("tasks");
  return {participants:body.participants?field(body.participants,"participants",250):"",
    details:body.details?field(body.details,"discussion notes",7000):"",
    requirements:list("requirements"),decisions:list("decisions"),tasks,
    completed:previous?.completed.filter(task=>tasks.includes(task)) ?? [],revision:(previous?.revision ?? 0)+1};
}
function databasePath() {
  const dir = process.env.MEET_BOT_DATA_DIR || join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "meet-bot");
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  return join(dir, "sales.sqlite");
}
export class Sales {
  private db: DatabaseSync;
  private generate: (brief: string) => Promise<Preview>;
  readonly generateLive: typeof generateLiveSuggestion;
  private generateCue: typeof generateCoach;
  private configured: () => boolean;
  private draining = false;
  private manual = false;
  snapshot(): Snapshot {
    const snapshot = {} as Snapshot;
    for (const table of tables) snapshot[table] = this.db.prepare("SELECT id,data FROM "+table+" ORDER BY rowid").all() as Snapshot[Table];
    return snapshot;
  }
  close() { this.db.close(); }
  private demo=false;
  static fromSnapshot(snapshot?: Snapshot,demo=false) {
    const store = new Sales(":memory:", undefined, demo?()=>false:undefined, undefined, true);
    store.demo=demo;
    if (snapshot) for (const table of tables) {
      store.db.exec("DELETE FROM "+table);
      const insert = store.db.prepare("INSERT INTO "+table+"(id,data) VALUES(?,?)");
      for (const row of snapshot[table] ?? []) insert.run(row.id,row.data);
    }
    store.seedCases();
    return store;
  }
  private seedCases() {
    // Only seed new cases on upgrade. Do not recreate a deleted or edited example.
    const batches = {
      "published-cases-v1":["case-opro","case-proofit","case-shapotools"],
      "master-tours-v1":["case-okno","case-nhb"],
      "opro-rfq-v1":["case-opro-rfq"],
      "project-demos-v1":["case-vivid","case-ohh-my-dog"]
    };
    for(const [id,ids] of Object.entries(batches)){
      if(this.find("migrations",id))continue;
      for(const fact of caseKnowledge){
        if(ids.includes(fact.id) && !this.find("knowledge",fact.id))this.put("knowledge",fact);
      }
      this.put("migrations",{id});
    }
  }
  constructor(path = databasePath(), generate = buildPreview, configured = () => Boolean(openAIKey()), generateCue = generateCoach, manual = false, generateLive = generateLiveSuggestion) {
    this.generateLive=generateLive;
    this.manual = manual;
    this.generateCue = generateCue;
    this.db = new DatabaseSync(path);
    this.generate = generate;
    this.configured = configured;
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;");
    const fresh = !this.db.prepare("SELECT 1 FROM sqlite_master WHERE name='knowledge'").get();
    this.transaction(() => {
      for (const table of tables) this.db.exec(`CREATE TABLE IF NOT EXISTS ${table}(id TEXT PRIMARY KEY, data TEXT NOT NULL)`);
      if (fresh) for (const entry of initialKnowledge) this.put("knowledge", entry);
      this.seedCases();
      for (const project of this.all<Project>("projects")) {
        if (project.status === "building") this.put("projects", { ...project, status: "failed", error: "The server restarted during generation. Review and retry." });
      }
    });
    this.wake();
  }
  private all<T>(table: Table): T[] {
    return this.db.prepare(`SELECT data FROM ${table} ORDER BY rowid DESC`).all().map(r => JSON.parse(String(r.data)));
  }
  private find<T>(table: Table, id: string): T | undefined {
    const row = this.db.prepare(`SELECT data FROM ${table} WHERE id=?`).get(id);
    return row && JSON.parse(String(row.data));
  }
  private put<T extends {id: string}>(table: Table, value: T) {
    this.db.prepare(`INSERT INTO ${table}(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data`).run(value.id, JSON.stringify(value));
    return value;
  }
  private transaction<T>(operation: () => T) {
    this.db.exec("BEGIN IMMEDIATE");
    try { const result = operation(); this.db.exec("COMMIT"); return result; }
    catch (error) { this.db.exec("ROLLBACK"); throw error; }
  }
  private meeting(id: string) {
    const meeting = this.find<Meeting>("meetings", id);
    if (!meeting) throw new SalesError(404, "Meeting not found.");
    return meeting;
  }
  private wake() {
    if (this.manual || this.draining) return;
    this.draining = true;
    setImmediate(() => this.drain().catch(() => console.error("Meet Bot could not write its build queue.")).finally(() => { this.draining = false; }));
  }
  private async drain() {
    while (true) {
      const project = this.all<Project>("projects").reverse().find(p => p.status === "queued");
      if (!project) return;
      project.status = "building";
      this.put("projects", project);
      try {
        if (!this.configured()) throw Error("Configure the OpenAI key and retry.");
        project.preview = await this.generate(project.brief);
        project.status = "ready";
      } catch (error) {
        project.status = "failed";
        project.error = error instanceof Error ? error.message : "The build failed. Review the brief and retry.";
      }
      this.put("projects", project);
    }
  }
  saveProject(project:Project) { return this.put("projects",project); }
  private meetingProjects(meetingId: string): Project[] {
    return this.db.prepare("SELECT data FROM projects WHERE json_extract(data, '$.meetingId')=? ORDER BY rowid DESC")
      .all(meetingId).map(row => JSON.parse(String(row.data)));
  }
  private activeKnowledge() {
    return this.all<Knowledge>("knowledge").filter(k=>!k.evidence?.needsReview);
  }
  private pauseEvidence(meetingId:string) {
    const entry=this.activeKnowledge().find(k=>k.evidence?.meetingId===meetingId);
    if(!entry?.evidence)return;
    entry.evidence.needsReview=true;
    entry.version=(entry.version??1)+1;
    this.put("knowledge",entry);
  }
  private retireEvidence(meetingId:string) {
    this.db.prepare("DELETE FROM knowledge WHERE json_extract(data,'$.evidence.meetingId')=?").run(meetingId);
  }
  private approveEvidence(project:Portfolio,body:Record<string,unknown>,user:string) {
    const meeting=this.meeting(identifier(body.meetingId));
    if(meeting.projectId!==project.id || !meeting.endedAt || meeting.source==="rehearsal" || meeting.title.endsWith("· rehearsal"))
      throw new SalesError(409,"Choose a finished conversation in this project.");
    if(!meeting.notes || (!meeting.notes.completed.length &&
      (!["Completed","Live"].includes(project.stage) || !meeting.notes.details)))
      throw new SalesError(409,"Record a completed task or add delivery notes to a live or completed project.");
    if(body.approved!==true)throw new SalesError(400,"Approve the exact text for reuse on sales calls.");
    const existing=this.all<Knowledge>("knowledge").find(k=>k.evidence?.meetingId===meeting.id);
    if(body.revision!==meeting.notes.revision || body.projectVersion!==project.version ||
      body.previous!==(existing?.id??null) || body.version!==(existing?.version??0))
      throw new SalesError(409,"The project, notes or approved example changed. Refresh and review again.");
    const title=field(body.title,"a sales title",80), content=field(body.body,"an approved example",430);
    if(/\S+@\S+|\b(?:sk-|bearer\s|password\b|api[ _-]?key|https?:\/\/)|(?:\+?\d[ ().-]*){9,}/i.test(title+" "+content))
      throw new SalesError(400,"Remove contact details, credentials and links from the sales copy.");
    let url="";
    if(body.url){
      try {
        const parsed=new URL(field(body.url,"a public link",1024));
        if(parsed.protocol!=="https:" || parsed.search || parsed.hash || parsed.username || parsed.password)throw Error();
        url=parsed.href;
      }catch{throw new SalesError(400,"Use a public HTTPS link without credentials, parameters or fragments.");}
    }
    if(existing && !existing.evidence?.needsReview && existing.title===title && existing.body===content && existing.url===url)return existing;
    return this.put<Knowledge>("knowledge",{id:existing?.id??"review:"+randomUUID(),version:(existing?.version??0)+1,
      title,body:content,url,evidence:{projectId:project.id,meetingId:meeting.id,approvedBy:user,approvedAt:new Date().toISOString()}});
  }
  private sources(meetingId: string): Knowledge[] {
    const demos: Knowledge[] = [];
    for (const project of this.meetingProjects(meetingId)) {
      if (project.status !== "ready" || !project.preview) continue;
      const { title, description } = project.preview;
      demos.push({ kind: "demo", id: "demo:" + project.id, title, body: title + ": " + description, url: "/#demo/" + project.id });
    }
    return [...this.activeKnowledge(), ...demos];
  }
  claimDebrief(id:string,approved:unknown,bySpeaker:unknown=false){
    return this.transaction(()=>{
      const m=this.meeting(id);
      if(approved!==true || !m.liveGPT || m.source || !m.endedAt || !m.turns.length)
        throw new SalesError(409,"Finish a live call with a saved transcript first.");
      const old=m.debrief;
      if(old?.state==="ready" && (bySpeaker!==true || old.points.some(p=>p.section==="exchange")))return;
      if(old?.state==="pending" && Date.now()-old.started<300000)return;
      const previous=old?.state==="ready"?old.points:old?.state==="pending"?old.previous:undefined;
      const claim=randomUUID();
      m.debrief={state:"pending",started:Date.now(),id:claim,previous};
      this.put("meetings",m);
      return {claim,meeting:m};
    });
  }
  finishDebrief(id:string,claim:string,result:import("./debrief.ts").Debrief){
    return this.transaction(()=>{
      const m=this.meeting(id);
      if(m.debrief?.state!=="pending" || m.debrief.id!==claim)return;
      if(m.debrief.previous && (result.state!=="ready" || !result.points.some(p=>p.section==="exchange"))){
        m.debrief={state:"ready",points:m.debrief.previous};
        this.put("meetings",m);
        return;
      }
      m.debrief=result;
      if(result.state==="ready"){
        const summary=result.points.filter(p=>p.section==="overview").map(p=>p.text);
        if(summary.length)m.summary=summary;
      }
      this.put("meetings",m);
    });
  }
  planDemo(id:string,body:Record<string,unknown>,model?:PlannerModel){
    return planMvp(this.meeting(id),body,()=>this.activeKnowledge(),model);
  }
  private suggestionContext(meeting:Meeting,turns:Meeting["turns"]){
    const context=liveContext(turns,this.sources(meeting.id),false,meeting.suggestions);
    if(meeting.projectId && meeting.prospectGrant){
      const approved=background(meeting,this.find<Portfolio>("portfolio",meeting.projectId));
      if(approved)context.input.background=approved;
    }
    return context;
  }
  // Reconstruct pending speech in an isolated read snapshot. The outbox can
  // still be writing the previous turn. Never mutate the durable store here.
  relayContext(meetingId:string, recent:Turn[]) {
    const meeting=this.meeting(meetingId);
    if (!meeting.liveGPT || meeting.endedAt) throw new SalesError(409,"No active GPT meeting.");
    const last=recent.at(-1)!;
    if(last.side && !meeting.groupCall)throw new SalesError(409,"Group mode is off.");
    for (const turn of recent) {
      const stored=meeting.turns.find(t=>t.id===turn.id);
      if (!stored) meeting.turns.push(turn);
      else if (stored.text!==turn.text || (turn.side && (stored.side!==turn.side || stored.speaker!==turn.speaker))) throw new SalesError(409,"Transcript mismatch.");
    }
    const index=meeting.turns.findIndex(t=>t.id===last.id);
    const turns=meeting.turns.slice(0,index+1);
    const check=voiceCheck(last,turns.at(-2));
    return check ? {check} : this.suggestionContext(meeting,turns);
  }

  async askGPT(question:string,mode:SearchMode="agency"):Promise<Suggestion> {
    const known=approvedRepository(question);
    if(known)question="How does "+known+" work, including its backend?";
    const {input,sources}=liveContext([{id:"ask",speaker:"Speaker",text:question,start:0}],this.activeKnowledge(),true);
    try {
      if(mode!=="agency"){
        if(!namedCases(question).length){
          const name=publicName(question,mode);
          return mode==="github"?await githubAnswer(name):await webAnswer(name);
        }
        if(!sources.length)return {kind:"follow_up",text:"Check the approved project entry before answering.",evidence:[]};
      }
      const reply=await this.generateLive({...input,manual:true});
      const {text,sourceIndex}=reply;
      const {details}=toAdvice("ask",sources,reply);
      const source=sources[sourceIndex];
      if(!source)return {kind:"follow_up",text,...(details && {details}),evidence:[]};
      const {id,title,url,version=1,body:excerpt}=source;
      return {kind:"answer",text,...(details && {details}),evidence:[{id,title,url,version,excerpt}]};
    }catch(error){
      if(error instanceof InputError)throw error;
      if(mode!=="agency" && !(error instanceof Error && /budget|key/i.test(error.message)))
        throw new SalesError(503,"Public search is unavailable. Check the spelling or try again.");
      throw new SalesError(502,suggestionError(error));
    }
  }

  // Keep manual answers with the call. A private search is never a transcript turn.
  saveLookup(meetingId:string,result:Suggestion){
    return this.transaction(()=>{
      const meeting=this.meeting(meetingId);
      if(!meeting.liveGPT || meeting.source || meeting.endedAt)return;
      const evidence=result.evidence[0];
      const advice:Advice={id:"lookup:"+randomUUID(),turnId:meeting.turns.at(-1)?.id??"",
        kind:"lookup",text:result.text,details:result.details,createdAt:Date.now()};
      if(evidence)advice.source={id:evidence.id,title:evidence.title,url:evidence.url};
      meeting.suggestions.push(advice);
      this.put("meetings",meeting);
      return advice.id;
    });
  }

  claimLive(meetingId:string, rawId:unknown) {
    const turnId=identifier(rawId);
    return this.transaction(()=>{
      const meeting=this.meeting(meetingId);
      if(meeting.liveGPT!==true)throw new SalesError(403,"Start a call with GPT suggestions enabled.");
      const index=meeting.turns.findIndex(t=>t.id===turnId);
      if(index<0)throw new SalesError(404,"Unknown transcript turn.");
      const turn=meeting.turns[index];
      const existing=meeting.suggestions.find(s=>s.turnId===turnId && (s.kind==="gpt" || s.kind==="check"));
      if(existing)return {cached:{suggestion:existing}};
      if(turn.gpt==="skipped")return {cached:{skipped:true as const}};
      if(turn.gpt)return {cached:{warning:turn.gptError || "GPT is already processing this turn."}};
      if(meeting.endedAt)throw new SalesError(409,"This meeting has ended.");
      turn.gpt="pending";
      this.put("meetings",meeting);
      return {context:this.suggestionContext(meeting,meeting.turns.slice(0,index+1)),turnId,meetingId};
    });
  }

  finishLive(meetingId:string,turnId:string,result:LiveOutcome,expectedText?:string){
    return this.transaction(()=>{
      const meeting=this.meeting(meetingId);
      const turn=meeting.turns.find(t=>t.id===turnId);
      if (!turn && expectedText!==undefined) throw new SalesError(404,"Transcript not saved yet.");
      if (expectedText!==undefined && turn?.text!==expectedText) throw new SalesError(409,"Transcript mismatch.");
      if(turn?.gpt!=="pending")throw new SalesError(409,"This turn is no longer pending.");
      if("suggestion" in result){
        turn.gpt="ready";
        meeting.suggestions.push(result.suggestion);
        const order=new Map(meeting.turns.map((t,i)=>[t.id,i]));
        meeting.suggestions.sort((a,b)=>(order.get(a.turnId)??0)-(order.get(b.turnId)??0));
      }else if("skipped" in result){
        turn.gpt="skipped";
      }else{
        turn.gpt="failed";
        turn.gptError=result.warning;
      }
      this.put("meetings",meeting);
      return result;
    });
  }

  async coach(meetingId: string, body: Record<string, unknown>): Promise<Advice> {
    const claim = this.claimCoach(meetingId,body);
    if ("advice" in claim) return claim.advice!;
    try { return this.finishCoach(claim,await this.generateCue(claim.brief,claim.sourceText)); }
    catch (error) {
      this.failCoach(claim);
      throw new SalesError(502, error instanceof Error ? error.message : "OpenAI coaching failed.");
    }
  }
  claimCoach(meetingId: string, body: Record<string, unknown>) {
    if (body.approved !== true) throw new SalesError(400, "Review and approve the exact coaching input.");
    const meeting = this.meeting(meetingId);
    const turnId = identifier(body.turnId);
    if (!meeting.turns.some(t => t.id === turnId)) throw new SalesError(404, "Transcript turn not found.");
    const brief = field(body.brief, "a coaching brief", 4000);
    const id = identifier(body.requestId);
    const sourceId = body.sourceId === undefined ? undefined : identifier(body.sourceId);
    const sourceText = body.sourceText === undefined ? undefined : field(body.sourceText, "source text", 4000);
    if (Boolean(sourceId) !== Boolean(sourceText)) throw new SalesError(400, "Review the exact source text with the brief.");
    const hash = createHash("sha256").update(JSON.stringify([meetingId, turnId, brief, sourceId, sourceText])).digest("hex");
    const prior = this.find<CoachRequest>("coach_requests", id);
    if (prior) {
      if (prior.hash !== hash) throw new SalesError(409, "This request identifier already belongs to another approval.");
      const advice = meeting.suggestions.find(s => s.id === "coach:" + id);
      if (advice) return {advice};
      throw new SalesError(409, prior.status === "failed" ? "This attempt failed. Review again to start a new request." : "This request was already submitted. Check the meeting record before approving another attempt.");
    }
    const source = sourceId ? this.sources(meetingId).find(s => s.id === sourceId) : undefined;
    if (sourceId && (!source || source.body !== sourceText)) throw new SalesError(409, "This source changed. Refresh and review the current text.");
    if (!this.configured()) throw new SalesError(503, "Configure OpenAI in Connections before requesting coaching.");
    this.put<CoachRequest>("coach_requests", { id, hash, meetingId, status: "sent" });
    return { id, hash, meetingId, turnId, brief, source, sourceText };
  }
  failCoach({id,hash}: {id:string;hash:string}) {
    const prior=this.find<CoachRequest>("coach_requests",id);
    if(prior?.hash===hash)this.put<CoachRequest>("coach_requests", { ...prior, status: "failed" });
  }
  finishCoach(claim: Extract<ReturnType<Sales["claimCoach"]>,{id:string}>, text:string) {
    const { id, hash, meetingId, turnId, brief, source, sourceText } = claim;
    return this.transaction(() => {
      const latest = this.meeting(meetingId);
      const advice: Advice = { id: "coach:" + id, kind: "coach", turnId, text, approvedBrief: brief,
        ...(source ? {source: {id:source.id, title:source.title, url:source.url, ...(source.kind && {kind:source.kind})}, sourceText} : {}) };
      latest.suggestions.push(advice);
      this.put("meetings", latest);
      this.put<CoachRequest>("coach_requests", { id, hash, meetingId, status: "ready" });
      return advice;
    });
  }
  suggest(question: string): Suggestion {
    const entries = this.activeKnowledge();
    const legacy = suggest(question);
    const fact = retrieve(question, entries);
    if (!fact) return {
      kind: "follow_up", text: "I couldn’t verify that from AlphaCode AI’s public information. I’ll check and follow up.", evidence: [],
    };
    const original = legacy.evidence[0];
    if (original?.id === fact.id && original.excerpt === fact.body && original.title === fact.title && original.url === fact.url) return legacy;
    return {
      kind: "answer", text: fact.body,
      evidence: [{ id: fact.id, title: fact.title, excerpt: fact.body, url: fact.url, version: fact.version ?? 1 }],
    };
  }
  private revokeDelivery(job:import("./delivery.ts").Delivery){
    this.db.prepare("DELETE FROM deliveries WHERE id=?").run(job.id);
    delete job.path;
    delete job.presenter;
    job.phase="revoked";
    job.updated=Date.now();
  }
  deliveryEvent(id:string,key:string,body:Record<string,unknown>){
    return this.transaction(()=>{
      const record=this.find<PrivateDelivery>("deliveries",id);
      authenticate(record,key);
      const meeting=this.meeting(record.meetingId);
      const result=advance(meeting,record,body);
      this.put("deliveries",record);
      this.put("meetings",meeting);
      return result;
    });
  }
  demoHtml(token:string) {
    const record=this.all<PrivateDelivery>("deliveries").find(r=>r.token===token);
    if(!record?.html)return;
    const meeting=this.meeting(record.meetingId);
    const job=meeting.deliveries?.find(j=>j.id===record.id);
    if(!job || (job.phase!=="ready" && !(job.phase==="verifying" && record.expires>Date.now())))return;
    if(job.actionId && meeting.actions.find(a=>a.id===job.actionId)?.status==="withdrawn")return;
    return record.html;
  }
  async compose(id:string,body:Record<string,unknown>,generate=draftSummary){
    if(body.approved!==true)throw new SalesError(403,"Approve the selected lines before sending them to GPT.");
    const project=this.find<Portfolio>("portfolio",identifier(id));
    if(!project)throw new SalesError(404,"Project not found.");
    const {items}=reviewSelection(project,this.all<Meeting>("meetings"),body);
    const lines=items.map(({kind,text,done})=>({kind,text,done}));
    if(!lines.length || Buffer.byteLength(JSON.stringify(lines))>18000)
      throw new SalesError(400,"Select a smaller set of relevant lines for GPT.");
    if(lines.some(line=>/https?:\/\/|\S+@\S+|\b(?:password|api[ _-]?key|bearer\s|sk-)|(?:\+?\d[ ().-]*){9,}/i.test(line.text)))
      throw new SalesError(400,"Deselect lines containing contacts, links or credentials before using GPT.");
    try{return {summary:await generate(lines)};}
    catch(error){throw new SalesError(502,error instanceof Error && error.message.includes("$10")?
      "The $10 GPT limit was reached. Edit the draft locally.":"GPT could not rewrite this update. Your draft is still available.");}
  }
  dispatch(method: string, path: string, body: Record<string, unknown> = {}, user = "alphacode"): object {
    const parts = path.slice("/api/sales".length).split("/").filter(Boolean);
    const [resource, recordId, command, actionId, operation] = parts;
    if (!resource && method === "GET") {
      const meetings=this.all<Meeting>("meetings").sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
      const projects=this.all<Project>("projects");
      const portfolio=this.all<Portfolio>("portfolio").map(p=>publicProject(p,user,meetings,projects))
        .sort((a,b)=>Number(b.pinned)-Number(a.pinned) || (b.latest||"").localeCompare(a.latest||"") || b.createdAt.localeCompare(a.createdAt));
      return { meetings:meetings.map(withPresenter), appointments:this.all<Appointment>("appointments").sort((a,b)=>a.start.localeCompare(b.start)), knowledge:this.all<Knowledge>("knowledge").map(k=>({...k,guide:reviewedGuide(k)})), projects, portfolio, openaiConfigured:this.configured() };
    }
    if(resource==="studio" && method==="GET" && parts.length===1)return {references:studioReferences(this.activeKnowledge())};
    if(resource==="presentation" && method==="GET" && parts.length===1)return masterView();
    if(resource==="appointments" && method==="POST" && parts.length<=3)return this.transaction(()=>{
      const id=identifier(recordId??body.id);
      if(!/^manual-[a-f0-9-]{36}$/.test(id))throw new SalesError(400,"Invalid meeting identifier.");
      const previous=this.find<Appointment>("appointments",id);
      if(recordId && !previous)throw new SalesError(404,"This scheduled meeting was removed.");
      if(recordId && previous?.version!==body.version)throw new SalesError(409,"The schedule changed. Refresh and try again.");
      if(command==="delete"){
        if(body.confirm!==id)throw new SalesError(400,"Confirm removal of the scheduled meeting.");
        for(const m of this.all<Meeting>("meetings"))if(m.calendarEventId===id){
          m.calendarEventId=null;
          this.put("meetings",m);
        }
        this.db.prepare("DELETE FROM appointments WHERE id=?").run(id);
        return {removed:true};
      }
      if(command)throw new SalesError(404,"Unknown appointment action.");
      const next=appointment(id,body,recordId?previous:undefined);
      if(!recordId && previous){
        if(JSON.stringify(next)===JSON.stringify(previous))return previous;
        throw new SalesError(409,"This meeting was already scheduled. Refresh and check the calendar.");
      }
      if(next.projectId!==null && !this.find("portfolio",next.projectId))throw new SalesError(404,"Choose an existing project.");
      return this.put("appointments",next);
    });
    // The appointment exists before there is a recording. Keep its assignment
    // independent of the synced schedule and never manufacture a meeting record.
    if(resource==="calendar" && recordId==="project" && parts.length===2 && method==="POST")return this.transaction(()=>{
      const key=body.key;
      if(typeof key!=="string" || !/^[\w-]{43}$/.test(key))throw new SalesError(400,"Choose a synced calendar event.");
      const projects=this.all<Portfolio>("portfolio");
      const prior=projects.find(p=>p.calendarKeys?.includes(key));
      const next=body.projectId===null?undefined:projects.find(p=>p.id===body.projectId);
      if(!next && body.projectId!==null)throw new SalesError(404,"Project not found.");
      if(next?.id===prior?.id)return {linked:Boolean(next)};
      if((prior?.id??null)!==body.previous)throw new SalesError(409,"The appointment was moved. Refresh the calendar before changing it.");
      if(prior){
        prior.calendarKeys=prior.calendarKeys!.filter(item=>item!==key);
        this.put("portfolio",prior);
      }
      if(next){
        (next.calendarKeys??=[]).push(key);
        this.put("portfolio",next);
      }
      return {linked:Boolean(next)};
    });
    if (resource === "portfolio") return this.transaction(()=>{
      const project=recordId ? this.find<Portfolio>("portfolio",identifier(recordId)) : undefined;
      if(recordId && !project) throw new SalesError(404,"Project not found.");
      if(project && parts.length===3 && method==="GET"){
        const revision=project.prospectRevision??0;
        if(command==="prospect")return {revision,contact:project.prospect??null};
        if(command==="background")return {revision,available:reviewable(project.prospect)};
      }
      if(project && command==="vault" && parts.length===3 && method==="GET") return project.vault ?? {revision:0};
      if(method!=="POST") throw new SalesError(405,"Use POST.");
      if(!command && parts.length<=2){
        const updated=editProject(body,project);
        if(project && ["Completed","Live"].includes(project.stage) && !["Completed","Live"].includes(updated.stage)){
          for(const m of this.all<Meeting>("meetings"))if(m.projectId===project.id && !m.notes?.completed.length)this.pauseEvidence(m.id);
        }
        this.put("portfolio",updated);
        return {id:updated.id};
      }
      if(!project || parts.length!==3) throw new SalesError(404,"Project action not found.");
      if(command==="delete"){
        if(body.confirm!==project.id)throw new SalesError(400,"Confirm which project to delete.");
        if(body.version!==project.version || body.prospectRevision!==(project.prospectRevision??0) ||
           body.vaultRevision!==(project.vault?.revision??0))throw new SalesError(409,"This project changed. Reopen it before deleting.");
        for(const m of this.all<Meeting>("meetings"))if(m.projectId===project.id){
          stopSharing(m);
          delete m.projectId;
          this.put("meetings",m);
        }
        for(const event of this.all<Appointment>("appointments"))if(event.projectId===project.id)
          this.put("appointments",{...event,projectId:null,version:event.version+1});
        this.db.prepare("DELETE FROM knowledge WHERE json_extract(data,'$.evidence.projectId')=?").run(project.id);
        this.db.prepare("DELETE FROM portfolio WHERE id=?").run(project.id);
        return {removed:true};
      }
      if(command==="prospect"){
        updateProspect(project,body);
        for(const m of this.all<Meeting>("meetings"))if(m.projectId===project.id && m.prospectGrant){
          stopSharing(m);
          this.put("meetings",m);
        }
        this.put("portfolio",project);
        return {revision:project.prospectRevision};
      }
      if(command==="review"){
        const {draft,items}=reviewSelection(project,this.all<Meeting>("meetings"),body);
        if(body.approved!==true || typeof body.summary!=="string" || body.summary.trim().length>2000)
          throw new SalesError(400,"Approve the updated summary with up to 2,000 characters.");
        if(!items.length && !project.review)throw new SalesError(400,"Choose at least one item for the first update.");
        project.review={known:draft.items.map(i=>i.id),selected:items.map(i=>i.id),
          done:items.filter(i=>i.done && !i.written).map(i=>i.id),by:user,at:new Date().toISOString()};
        project.summary=body.summary.trim();
        project.version++;
        this.put("portfolio",project);
        return {id:project.id,version:project.version};
      }
      if(command==="review-task"){
        const draft=projectDraft(project,this.all<Meeting>("meetings"));
        const task=draft.current.find(i=>i.id===body.id && !i.written && i.kind==="task");
        if(!project.review || !task || draft.revision!==body.revision || typeof body.done!=="boolean")
          throw new SalesError(409,"The task changed. Refresh the project.");
        project.review.done=project.review.done.filter(id=>id!==task.id);
        if(body.done)project.review.done.push(task.id);
        project.version++;
        this.put("portfolio",project);
        return {saved:true};
      }
      if(command==="evidence")return this.approveEvidence(project,body,user);
      if(command==="history"){
        const id=identifier(body.id);
        if(this.find("meetings",id))throw new SalesError(409,"This history entry already exists. Refresh the project.");
        const day=new Date(field(body.date,"a date",40));
        if(!Number.isFinite(+day))throw new SalesError(400,"Check the conversation date.");
        const notes=projectNotes(body);
        if(!notes.details)throw new SalesError(400,"Add the discussion details.");
        return this.put<Meeting>("meetings",{id,projectId:project.id,source:"whatsapp",title:field(body.title,"a title",140),
          createdAt:day.toISOString(),endedAt:day.toISOString(),notes,summary:[field(body.summary,"a summary",1200)],
          turns:[],suggestions:[],actions:[],agreements:[]});
      }
      if(command==="pin" && typeof body.pinned==="boolean") {
        project.pins=project.pins.filter(u=>u!==user);
        if(body.pinned) project.pins.push(user);
      } else if(command==="vault") saveVault(project,body);
      else throw new SalesError(400,"Invalid project action.");
      this.put("portfolio",project);
      return {id:project.id};
    });
    if (resource === "projects" && parts.length === 3 && command === "preview" && method === "GET") {
      const project = this.find<Project>("projects", recordId);
      if (project?.status !== "ready" || !project.preview) throw new SalesError(404, "A ready prototype was not found.");
      return project.preview;
    }
    if (method==="POST" && path==="/api/sales/knowledge/match"){
      const text=field(body.question,"a sample question",500);
      const {input,sources}=liveContext([{id:"preview",text,speaker:"Client",start:0}],this.activeKnowledge());
      const excerpt=input.facts[0];
      return {match:excerpt?{...sources[0],title:excerpt.title,body:excerpt.text}:null};
    }
    if (resource === "knowledge" && parts.length === 1 && method === "POST") {
      const id = body.id === undefined ? randomUUID() : identifier(body.id);
      if (id.startsWith("review:"))throw new SalesError(409,"Review this example in its project.");
      if (id.startsWith("demo:")) throw new SalesError(400, "This identifier is reserved for a prototype.");
      const title = field(body.title, "a title", 140);
      const content = field(body.body, "a fact", 4000);
      let url = "";
      if (body.url) {
        try { const parsed = new URL(field(body.url, "a source URL", 2048)); if (!["http:", "https:"].includes(parsed.protocol)) throw Error(); url = parsed.href; }
        catch { throw new SalesError(400, "Enter a valid http or https source URL."); }
      }
      const existing = this.find<Knowledge>("knowledge", id);
      if (existing && title === existing.title && content === existing.body && url === existing.url) return existing;
      return this.put("knowledge", { id, title, body: content, url, version: existing ? (existing.version ?? 1) + 1 : 1 });
    }
    if (resource === "knowledge" && parts.length === 2 && method === "DELETE") {
      this.db.prepare("DELETE FROM knowledge WHERE id=?").run(identifier(recordId.replace(/%3a/gi,":"))); return { removed: true };
    }
    if(resource==="slides" && parts.length===1 && method==="GET")return slideView(undefined,this.activeKnowledge());
    if (resource !== "meetings") throw new SalesError(404, "Route not found.");
    if (!recordId && method === "POST") {
      const id = body.id === undefined ? randomUUID() : identifier(body.id);
      return this.find<Meeting>("meetings", id) ?? this.put<Meeting>("meetings", {
        id, liveGPT:body.liveGPT===true && (!this.demo || body.demoConsent===true), ...(body.groupCall===true?{groupCall:true}:{}), ...(body.source==="rehearsal" ? {source:"rehearsal" as const} : {}), title: field(body.title, "a meeting title", 140), createdAt: new Date().toISOString(), endedAt: null,
        turns: [], suggestions: [], actions: [], agreements: [], summary: [],
      });
    }
    if (!recordId) throw new SalesError(404, "Route not found.");
    if(method==="GET" && command==="pitch-context" && parts.length===3){
      const m=this.meeting(recordId);
      const people=this.all<Portfolio>("portfolio").map(p=>({
        id:p.id,name:p.name,company:p.company,person:p.prospect?.name??"",hasProspect:!!p.prospect
      }));
      return {people,meeting:{id:m.id,title:m.title,projectId:m.projectId,liveGPT:m.liveGPT,source:m.source,
        endedAt:m.endedAt,sharingVersion:m.sharingVersion,prospectGrant:m.prospectGrant}};
    }
    if(command==="studio" && parts.length===3 && (method==="GET" || method==="POST")){
      // Read the latest tail inside the same transaction as the append. A retry
      // uses its original slide ID, even when another presenter has since added one.
      return this.transaction(()=>{
        const meeting=this.meeting(recordId),library=this.activeKnowledge();
        if(meeting.endedAt)throw new SalesError(409,"This call ended. Open the saved presentation to edit it.");
        if(!meeting.deck){
          const {master,fingerprint}=slideView(meeting,library);
          meeting.deck=changeDeck(meeting,library,{action:master?"master":"approve",version:0,fingerprint});
        }
        if(method==="GET"){
          return {references:studioReferences(library)};
        }
        const {requestId,action}=body;
        if(typeof requestId!=="string" || !/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(requestId) ||
           (action!=="custom" && action!=="motion"))throw new SalesError(400,"Check the slide request.");
        const existing=meeting.deck.slides.findIndex(s=>s.id===requestId);
        if(existing!==-1)return {page:existing+1};
        meeting.deck=changeDeck(meeting,library,{...body,version:meeting.deck.version,after:meeting.deck.slides.at(-1)!.id});
        meeting.deck.slides.at(-1)!.id=requestId;
        this.put("meetings",meeting);
        return {page:meeting.deck.slides.length};
      });
    }
    if(command==="slides" && parts.length===3){
      if(this.demo){
        const meeting=this.meeting(recordId);
        if(!meeting.deck){
          const library=this.activeKnowledge();
          const {master,fingerprint}=slideView(meeting,library);
          meeting.deck=changeDeck(meeting,library,{action:master?"master":"approve",version:0,fingerprint});
          if(method==="POST")this.put("meetings",meeting);
          else return slideView(meeting,library);
        }
      }
      if(method==="GET")return slideView(this.meeting(recordId),this.activeKnowledge());
      if(method==="POST")return this.transaction(()=>{
        const meeting=this.meeting(recordId),library=this.activeKnowledge();
        meeting.deck=changeDeck(meeting,library,body);
        this.put("meetings",meeting);
        return slideView(meeting,library);
      });
    }
    if (method === "GET" && parts.length === 2) return withPresenter(this.meeting(recordId));
    if (method === "GET" && parts.length === 3 && command === "projects") {
      this.meeting(recordId);
      return this.meetingProjects(recordId);
    }
    if (method !== "POST") throw new SalesError(405, "Use POST.");
    return this.transaction(() => {
      const meeting = this.meeting(recordId);
      if(command==="background" && parts.length===3){
        const project=meeting.projectId && this.find<Portfolio>("portfolio",meeting.projectId);
        if(!project)throw new SalesError(409,"Link this call to a project first.");
        setSharing(meeting,project,body);
        this.put("meetings",meeting);
        return {version:meeting.sharingVersion};
      }
      if(command==="deliveries" && parts.length===3){
        const {record,job,key}=typeof body.recover==="string" && body.approved===true && body.publicPreview===true
          ? resumeDelivery(meeting,this.find<PrivateDelivery>("deliveries",body.recover),body.recover)
          : startDelivery(meeting,body);
        this.put("deliveries",record);
        this.put("meetings",meeting);
        return {job,key};
      }
      if(command==="deliveries" && parts.length===5 && operation==="revoke"){
        const job=meeting.deliveries?.find(j=>j.id===actionId);
        if(!job || body.confirm!==job.id)throw new SalesError(400,"Confirm which preview to remove.");
        this.revokeDelivery(job);
        this.put("meetings",meeting);
        return {removed:true};
      }
      if(command==="delete" && parts.length===3){
        if(body.confirm!==meeting.id || !meeting.endedAt)throw new SalesError(409,"End the meeting before confirming deletion.");
        const demos=this.meetingProjects(recordId);
        if(demos.some(d=>d.status==="queued" || d.status==="building"))throw new SalesError(409,"Wait for the preview to finish before deleting this meeting.");
        for(const job of meeting.deliveries??[])this.db.prepare("DELETE FROM deliveries WHERE id=?").run(job.id);
        for(const d of demos)this.db.prepare("DELETE FROM projects WHERE id=?").run(d.id);
        for(const s of meeting.suggestions)if(s.kind==="coach")this.db.prepare("DELETE FROM coach_requests WHERE id=?").run(s.id.slice(6));
        this.db.prepare("DELETE FROM coach_requests WHERE json_extract(data,'$.meetingId')=?").run(recordId);
        this.retireEvidence(recordId);
        this.db.prepare("DELETE FROM meetings WHERE id=?").run(recordId);
        return {deleted:true};
      }
      if(command==="notes" && parts.length===3){
        meeting.notes=projectNotes(body,meeting.notes);
        this.pauseEvidence(recordId);
        // Imported recordings contain editable, timestamped notes. Live transcripts stay intact.
        if(meeting.source==="recording"){
          if(body.channel==="whatsapp")meeting.channel="whatsapp";
          if(body.summary!==undefined)meeting.summary=[field(body.summary,"a summary",1200)];
          const rows=body.recordingNotes;
          if(rows!==undefined){
            if(!Array.isArray(rows)||rows.length!==meeting.turns.length)throw new SalesError(409,"Reopen these recording notes.");
            for(const [i,turn] of meeting.turns.entries())turn.text=field(rows[i],"a recording note",8000);
          }
        }
        if(meeting.source==="whatsapp"){
          meeting.title=field(body.title,"a conversation title",140);
          meeting.summary=[field(body.summary,"a summary",1200)];
          if(!meeting.notes.details)throw new SalesError(400,"Add the discussion details.");
        }
        return this.put("meetings",meeting);
      }
      if(command==="task" && parts.length===3){
        const notes=meeting.notes;
        const task=field(body.task,"a task",500);
        if(!notes || body.revision!==notes.revision || !notes.tasks.includes(task) || typeof body.done!=="boolean")
          throw new SalesError(409,"The task list changed. Refresh the project.");
        notes.completed=notes.completed.filter(item=>item!==task);
        if(body.done)notes.completed.push(task);
        if(!body.done)this.pauseEvidence(recordId);
        notes.revision++;
        this.put("meetings",meeting);
        return {saved:true};
      }
      if(command==="new-project" && parts.length===3){
        if(meeting.projectId)throw new SalesError(409,"This meeting is already filed. Refresh the record.");
        const project=editProject({name:body.name,company:body.company??"",cover:"ridge",summary:body.summary??"",stage:"auto",repos:[],deployments:[]});
        if(body.prospect!==undefined)updateProspect(project,{...body.prospect,revision:0});
        meeting.projectId=project.id;
        this.put("portfolio",project);
        this.put("meetings",meeting);
        return {id:project.id};
      }
      if (command === "project" && parts.length===3) {
        if(meeting.source==="whatsapp" && !body.projectId)throw new SalesError(400,"Choose a destination project for the chat.");
        if ((meeting.projectId ?? null)!==body.previous && (meeting.projectId ?? null)!==body.projectId)
          throw new SalesError(409,"This meeting was moved. Refresh and try again.");
        if(meeting.projectId && meeting.projectId!==body.projectId){
          this.retireEvidence(recordId);
          stopSharing(meeting);
        }
        if (body.projectId===null) delete meeting.projectId;
        else {
          const projectId=identifier(body.projectId);
          if (!this.find("portfolio",projectId)) throw new SalesError(404,"Project not found.");
          meeting.projectId=projectId;
        }
        this.put("meetings",meeting);
        return {linked:true};
      }
      if (command === "calendar" && parts.length === 3) {
        if(typeof body.eventId==="string" && body.eventId.startsWith("manual-")){
          const event=this.find<Appointment>("appointments",body.eventId);
          if(!event || event.version!==body.version)throw new SalesError(409,"The schedule changed. Refresh Calendar.");
          if(meeting.calendarEventId && meeting.calendarEventId!==event.id)
            throw new SalesError(409,"This record is already linked. Refresh Calendar.");
          if(event.projectId && meeting.projectId && meeting.projectId!==event.projectId)
            throw new SalesError(409,"This record belongs to another project. Move it in Meetings first.");
          if(event.projectId)meeting.projectId=event.projectId;
        }else if(body.key!==undefined && body.eventId!==null){
          const project=this.all<Portfolio>("portfolio").find(p=>p.calendarKeys?.includes(String(body.key)));
          if((project?.id??null)!==body.projectId)throw new SalesError(409,"The schedule changed. Refresh Calendar.");
          if(project && meeting.projectId && meeting.projectId!==project.id)
            throw new SalesError(409,"This record belongs to another project. Move it in Meetings first.");
          if(project)meeting.projectId=project.id;
        }
        meeting.calendarEventId = body.eventId === null ? null : field(body.eventId, "a calendar event identifier", 1024);
        return this.put("meetings", meeting);
      }
      if (command === "end" && parts.length === 3) {
        if(meeting.endedAt)return meeting;
        if(meeting.prospectGrant)stopSharing(meeting);
        meeting.endedAt ??= new Date().toISOString();
        meeting.summary = summarize(meeting);
        return this.put("meetings", meeting);
      }
      if (command === "turns" && parts.length === 3) {
        const id = identifier(body.id);
        if (meeting.turns.some(t => t.id === id)) return meeting;
        if (meeting.endedAt) throw new SalesError(409, "This meeting has ended.");
        const text = field(body.text, "transcript text", 8000);
        const speaker = body.speaker === undefined ? "Speaker" : field(body.speaker, "a speaker", 100);
        const start = body.start ?? 0;
        if (typeof start !== "number" || !Number.isFinite(start) || start < 0) throw new SalesError(400, "Supply a valid start time.");
        const turn:Turn = { id, speaker, text, start };
        // Never trust a client flag to suppress a new requirement during approval.
        if(meetingControl(text))turn.control=true;
        if(body.overlap===true)turn.overlap=true;
        if(body.ambiguous===true)turn.side="unknown";
        const spans=body.phrases;
        if(!meeting.groupCall && Array.isArray(spans) && spans.length && spans.length<=128 &&
          spans.every((s,i)=>s && Number.isInteger(s.offset) && s.offset<text.length &&
            (i===0?s.offset===0 && s.start===start:s.offset>spans[i-1].offset && /\s/.test(text[s.offset-1]) && s.start>=spans[i-1].end) &&
            /\S/.test(text[s.offset]) && Number.isFinite(s.start) && Number.isFinite(s.end) && s.end>s.start))
          turn.phrases=spans.map(({offset,start,end})=>({offset,start,end}));
        if(meeting.groupCall){
          if(body.side!==undefined && !["agency","client","unknown"].includes(body.side as string))
            throw new SalesError(400,"Invalid speaker side.");
          turn.side=body.side==="agency" || body.side==="client" ? body.side : "unknown";
          if(body.ambiguous===true || speaker==="Meet participant" || speaker==="Speaker")turn.side="unknown";
        }
        meeting.turns.push(turn);
        analyze(meeting, turn, this.sources(recordId));
        for(const job of meeting.deliveries??[]){
          if(job.phase!=="revoked" && meeting.actions.some(a=>a.id===job.actionId && a.status==="withdrawn"))
            this.revokeDelivery(job);
        }
        // Only the authenticated speech relay can spend its single-use hold.
        // Replaying an outbox entry or /live-suggestion must never bill again.
        if (meeting.liveGPT && id.startsWith("relay:") && !meeting.suggestions.some(s=>s.turnId===id))
          meeting.turns.at(-1)!.gpt="pending";
        return this.put("meetings", meeting);
      }
      if (command === "actions" && operation === "approve" && parts.length === 5) {
        const action = meeting.actions.find(a => a.id === actionId);
        if (!action) throw new SalesError(404, "Build proposal not found.");
        if (action.status === "withdrawn") throw new SalesError(409, "The client withdrew this requirement.");
        if (body.approved !== true) throw new SalesError(400, "Approve the exact brief before sending.");
        const brief = field(body.brief, "an approved brief", 4000);
        const prior = this.all<Project>("projects").find(p => p.meetingId === meeting.id && p.actionId === actionId);
        if (prior && (body.retry !== true || prior.status !== "failed")) {
          if (brief !== prior.brief) throw new SalesError(409, "This proposal already has an approved brief.");
          return prior;
        }
        if (!this.configured()) throw new SalesError(503, "Set OPENAI_API_KEY on the local server and restart it to build this preview.");
        const project: Project = { id: prior?.id ?? randomUUID(), actionId, meetingId: meeting.id, brief, createdAt: prior?.createdAt ?? new Date().toISOString(), status: "queued" };
        action.status = "approved";
        action.approvedBrief = brief;
        if (meeting.endedAt) meeting.summary = summarize(meeting);
        this.put("meetings", meeting);
        this.put("projects", project);
        this.wake();
        return project;
      }
      throw new SalesError(404, "Route not found.");
    });
  }
}

// A storage retry must never repeat a paid provider request. Commit the claim first.
export async function requestLiveSuggestion(
  write:<T>(fn:(store:Sales)=>T)=>Promise<T>,meetingId:string,turnId:unknown,
  generate:typeof generateLiveSuggestion=generateLiveSuggestion
){
  const claim=await write(store=>store.claimLive(meetingId,turnId));
  if(!claim.context)return claim.cached;
  const {input,sources}=claim.context;
  let result:LiveOutcome;
  try{result=await liveOutcome(claim.turnId,input,sources,()=>generate(input));}
  catch(error){result={warning:suggestionError(error)};}
  return write(store=>store.finishLive(meetingId,claim.turnId,result));
}
