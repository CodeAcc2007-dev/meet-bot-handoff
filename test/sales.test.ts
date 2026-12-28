import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import type { TestContext } from "node:test";
import { setOpenAIKey } from "../src/connection.ts";
import { Sales } from "../src/sales.ts";
import type { Meeting } from "../src/sales-analysis.ts";
import { createMeetBotServer } from "../src/server.ts";

function isolateProviderSettings(t: TestContext) {
  const prior = process.env.MEET_BOT_DATA_DIR;
  const dir = mkdtempSync(join(tmpdir(), "sales-test-connection-"));
  process.env.MEET_BOT_DATA_DIR = dir;
  t.after(() => {
    if (prior === undefined) delete process.env.MEET_BOT_DATA_DIR;
    else process.env.MEET_BOT_DATA_DIR = prior;
    rmSync(dir, {recursive:true, force:true});
  });
  setOpenAIKey("test-fixture-key");
}

const base = "/api/sales";
const meetings = base + "/meetings";
const turnPath = meetings + "/m1/turns";
const submit = (sales: Sales, id: string, text: string, speaker = "Client") =>
  sales.dispatch("POST", turnPath, { id, text, speaker, start: 0 }) as Meeting;
const snapshot = (sales: Sales) => sales.dispatch("GET", base) as {
  projects: { status: string; brief: string; id: string; preview?: {title: string} }[];
  knowledge: { id: string }[]; meetings: Meeting[];
};

test("final speech drives local cues, retained source, approval, one build, and the saved record", async () => {
  const dir = mkdtempSync(join(tmpdir(), "sales-meeting-"));
  const file = join(dir, "sales.sqlite");
  const calls: string[] = [];
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const sales = new Sales(file, async brief => {
    calls.push(brief); await gate;
    return { title: "Applicant review", description: "Walk through a review.", steps: ["Review"], fields: ["Name"] };
  }, () => true);
  try {
    sales.dispatch("POST", meetings, { id: "m1", title: "Discovery" });
    let m = submit(sales, "1", "Have you built software for purchase approvals?");
    assert.equal(m.suggestions[0].source?.id, "alphacode-shapotools");
    assert.equal(m.actions.length, 0);
    submit(sales, "2", "We need a workflow to review resumes. The private code is ALPHA-17.");
    m = submit(sales, "2", "We need a workflow to review resumes. The private code is ALPHA-17.");
    assert.equal(m.actions.length, 1);
    assert.equal(m.turns.length, 2);
    assert.equal(calls.length, 0);
    const approve = meetings + "/m1/actions/2/approve";
    assert.throws(() => sales.dispatch("POST", approve, { brief: "Recruiting preview" }), /Approve the exact/);
    const payload = { approved: true, brief: "Review a fictional candidate" };
    const job = sales.dispatch("POST", approve, payload);
    assert.deepEqual(sales.dispatch("POST", approve, payload), job);
    await new Promise(resolve => setImmediate(resolve));
    assert.deepEqual(calls, [payload.brief]);
    assert.equal(snapshot(sales).projects[0].status, "building");
    submit(sales, "3", "What budget should we allow?");
    finish();
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(snapshot(sales).projects[0].preview?.title, "Applicant review");
    sales.dispatch("POST", meetings + "/m1/end");
    assert.throws(() => submit(sales, "4", "Can this be shared?"), /ended/);
    const saved = snapshot(new Sales(file));
    assert.equal(saved.meetings[0].turns.length, 3);
    assert.deepEqual(saved.meetings[0].summary.filter(s => s.startsWith("Approved build")), ["Approved build brief: Review a fictional candidate"]);
    assert.equal(saved.projects.length, 1);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("knowledge updates change future suggestions and deletion survives a restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "sales-knowledge-"));
  const file = join(dir, "sales.sqlite");
  try {
    const sales = new Sales(file);
    sales.dispatch("POST", meetings, { id: "m1", title: "Service questions" });
    const knowledge = base + "/knowledge";
    sales.dispatch("POST", knowledge, { id: "vip", title: "Priority support", body: "Priority support covers weekend phone calls." });
    let m = submit(sales, "1", "Can I get priority support?");
    assert.equal(m.suggestions.at(-1)?.source?.id, "vip");
    sales.dispatch("POST", knowledge, { id: "vip", title: "Priority support", body: "Priority support includes a dedicated contact." });
    m = submit(sales, "2", "Can I get priority support?");
    assert.match(m.suggestions.at(-1)!.text, /dedicated contact/);
    for (const id of ["vip", "alphacode-shapotools"]) sales.dispatch("DELETE", knowledge + "/" + id);
    const restarted = new Sales(file);
    m = submit(restarted, "3", "Have you built software for purchase approvals?");
    assert.equal(m.suggestions.at(-1)?.source, undefined);
    assert.equal(m.suggestions[0].source?.id, "vip");
    assert.equal(restarted.suggest("Have you built software for purchase approvals?").kind, "follow_up");
    assert.equal(snapshot(restarted).knowledge.some(k => k.id === "vip"), false);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("missing key and unconfirmed or negated requirements do not send data", () => {
  const sales = new Sales(":memory:", async () => { throw Error("unexpected provider call"); }, () => false);
  sales.dispatch("POST", meetings, { id: "m1", title: "Demo" });
  submit(sales, "1", "Maybe we need a new website");
  submit(sales, "2", "We do not want to build a new website");
  const m = submit(sales, "3", "Let's build a new website");
  assert.deepEqual(m.actions.map(a => a.turnId), ["3"]);
  assert.throws(() => sales.dispatch("POST", meetings + "/m1/actions/3/approve", { approved: true, brief: "Website" }), /OPENAI_API_KEY/);
  assert.deepEqual(snapshot(sales).projects, []);
});

test("loopback sales routes block foreign websites and require JSON before mutation", async () => {
  const server = createMeetBotServer(undefined, new Sales(":memory:"));
  server.listen(0, "127.0.0.1"); await once(server, "listening");
  const address = server.address(); assert(address && typeof address === "object");
  const origin = "http://127.0.0.1:" + address.port;
  try {
    const foreign = await fetch(origin + meetings, { method: "POST", headers: { Origin: "https://example.org", "Content-Type": "application/json" }, body: '{"title":"Bad"}' });
    assert.equal(foreign.status, 403);
    const form = await fetch(origin + meetings, { method: "POST", body: "title=Bad" });
    assert.equal(form.status, 415);
    const response = await fetch(origin + meetings, { method: "POST", headers: { "Content-Type": "application/json" }, body: '{"title":"Client discovery"}' });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).title, "Client discovery");
  } finally { await new Promise<void>(resolve => server.close(() => resolve())); }
});

test("Responses API serializes only the reviewed input and accepts a bounded declarative preview", async t => {
  isolateProviderSettings(t);
  const { buildPreview } = await import("../src/sales-openai.ts");
  const preview = { kind: "board", title: "Review", description: "Review candidate.", fields: ["Name"], steps: ["Review"] };
  let invalid = false;
  t.mock.method(globalThis, "fetch", async (url: string, options: RequestInit) => {
    assert.equal(url, "https://api.openai.com/v1/responses");
    const request = JSON.parse(String(options.body));
    assert.equal(request.store, false);
    assert.equal(request.input, "Fictional candidate review");
    assert.deepEqual(Object.keys(request).sort(), ["input", "instructions", "max_output_tokens", "model", "reasoning", "service_tier", "store", "text"]);
    assert.equal(request.text.format.strict, true);
    assert.equal(request.model, "gpt-5.4-mini");
    assert.equal(request.max_output_tokens, 640);
    assert.equal(request.reasoning.effort, "none");
    assert.equal(request.service_tier, "default");
    const result = invalid ? { ...preview, fields: [] } : preview;
    return Response.json({status: "completed", output: [{ type: "message", content: [{type: "output_text", text: JSON.stringify(result)}] }]});
  });
  assert.deepEqual(await buildPreview("Fictional candidate review"), preview);
  invalid = true;
  await assert.rejects(buildPreview("Fictional candidate review"), /did not fit/);
});

test("a failed provider request stays visible and only an explicit retry generates again", async () => {
  let attempts = 0;
  const preview = { title: "Inbox", description: "Triage", fields: ["Message"], steps: ["Review"] };
  const sales = new Sales(":memory:", async () => {
    if (++attempts === 1) throw Error("Service unavailable.");
    return preview;
  }, () => true);
  sales.dispatch("POST", meetings, { id: "m1", title: "Demo" });
  submit(sales, "1", "Let's build an inbox");
  const approve = meetings + "/m1/actions/1/approve";
  const payload = { approved: true, brief: "Demo inbox" };
  sales.dispatch("POST", approve, payload);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(snapshot(sales).projects[0].status, "failed");
  sales.dispatch("POST", approve, payload);
  const previewPath = base + "/projects/" + snapshot(sales).projects[0].id + "/preview";
  assert.throws(() => sales.dispatch("GET", previewPath), /not found/);
  sales.dispatch("POST", approve, { ...payload, retry: true });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(attempts, 2);
  assert.deepEqual(sales.dispatch("GET", previewPath), preview);
});

test("recap includes late topics and a withdrawal revokes the earlier build proposal", () => {
  const sales = new Sales(":memory:");
  sales.dispatch("POST", meetings, { id: "m1", title: "Discovery" });
  submit(sales, "1", "Hi everyone, glad to be here.");
  submit(sales, "2", "Let's build a candidate portal.");
  submit(sales, "3", "Let's add a separate inbox.");
  submit(sales, "4", "What's the cost for the guided product configuration and rule checks?");
  submit(sales, "5", "Actually, let's drop the candidate portal.");
  submit(sales, "6", "Our launch deadline is September.");
  const m = sales.dispatch("POST", meetings + "/m1/end") as Meeting;
  assert.equal(m.suggestions.find(s => s.turnId === "4")?.source, undefined);
  assert.equal(m.actions.find(a => a.turnId === "2")?.status, "withdrawn");
  assert.equal(m.actions.find(a => a.turnId === "3")?.status, "proposed");
  assert.throws(() => sales.dispatch("POST", meetings + "/m1/actions/2/approve", { approved: true, brief: "Build portal" }), /withdrew/);
  assert.ok(m.summary.some(s => s.includes("September")));
  assert.ok(m.summary.some(s => s.startsWith("Removed from scope")));
  assert.ok(!m.summary.some(s => s.includes("glad to be here")));
});

test("ambiguous agreement proposes a visible brief with context and a finance instruction asks about exceptions", () => {
  const sales = new Sales(":memory:");
  sales.dispatch("POST", meetings, { id: "m1", title: "Discovery" });
  submit(sales, "1", "Invoices over fifty thousand are the ones our team reviews.");
  submit(sales, "2", "Could we route those to finance for review?", "AlphaCode AI");
  let m = submit(sales, "3", "Yes, go ahead.");
  assert.match(m.actions[0].brief, /route those to finance/);
  assert.match(m.actions[0].brief, /Invoices over fifty thousand/);
  m = submit(sales, "4", "Send requests above 50,000 rupees to finance for a second approval.");
  assert.match(m.suggestions.at(-1)!.text, /finance sends a request back/i);
});

test("commercial agreement cites the acceptance, preserves the original scope and stays separate from OpenAI approval", () => {
  const sales = new Sales(":memory:", async () => ({ title: "Demo", description: "Demo", fields: ["Name"], steps: ["Review"] }), () => true);
  sales.dispatch("POST", meetings, { id: "m1", title: "Discovery" });
  submit(sales, "1", "Let's build a candidate portal.", "AlphaCode AI");
  let m = submit(sales, "2", "Yes, go ahead.", "AlphaCode AI");
  assert.equal(m.agreements?.length, 0);
  submit(sales, "3", "Could we build a candidate portal?", "AlphaCode AI");
  m = submit(sales, "4", "Agreed, let’s do that.", "Prospect");
  assert.deepEqual(m.agreements, [{turnId:"4", scopeTurnId:"3", scope:"build a candidate portal."}]);
  const action = m.actions.at(-1)!;
  assert.equal(action.status, "proposed");
  sales.dispatch("POST", meetings + "/m1/actions/" + action.id + "/approve", {approved:true, brief:"Use fictional data to demo hiring."});
  m = sales.dispatch("POST", meetings + "/m1/end") as Meeting;
  assert.equal(m.actions.at(-1)?.brief, "Could we build a candidate portal?");
  assert.equal(m.actions.at(-1)?.approvedBrief, "Use fictional data to demo hiring.");
  assert.deepEqual(m.summary.filter(s => s.startsWith("Agreed on the call")), ["Agreed on the call: build a candidate portal."]);
  assert.ok(m.summary.includes("Approved build brief: Use fictional data to demo hiring."));
});

test("an explicit agreed scope is recorded without OpenAI permission and a later withdrawal supersedes it", () => {
  const sales = new Sales(":memory:");
  sales.dispatch("POST", meetings, { id: "m1", title: "Discovery" });
  submit(sales, "1", "We agreed to launch the portal on Friday.");
  submit(sales, "2", "Let's build an inbox.", "AlphaCode AI");
  submit(sales, "3", "Actually skip the inbox.", "Prospect");
  let m = sales.dispatch("GET", meetings + "/m1") as Meeting;
  assert.deepEqual(m.agreements, [{turnId:"1", scopeTurnId:"1", scope:"launch the portal on Friday."}]);
  submit(sales, "4", "Let's drop the portal launch.", "Prospect");
  m = sales.dispatch("POST", meetings + "/m1/end") as Meeting;
  assert.equal(m.agreements?.[0]?.withdrawnTurnId, "4");
  assert.ok(!m.summary.some(s => s.startsWith("Agreed on the call")));
  assert.equal(m.summary.filter(s => s.includes("portal")).length, 1);
  assert.equal(snapshot(sales).projects.length, 0);
});

test("coach requires exact, current, approved content and persists one question without losing later turns", async () => {
  const requests: unknown[][] = [];
  let finish!: () => void;
  const gate = new Promise<void>(resolve => { finish = resolve; });
  const sales = new Sales(":memory:", undefined, () => true, async (brief, source) => {
    requests.push([brief, source]); await gate; return "Which teams need weekend coverage?";
  });
  sales.dispatch("POST", meetings, {id:"m1", title:"Sensitive internal name"});
  submit(sales, "1", "Private salary discussion before we cover support.");
  const evidence = {id:"hours", title:"Support", body:"We answer support calls on weekends."};
  sales.dispatch("POST", base + "/knowledge", evidence);
  const fields = {turnId:"1",requestId:"reviewed",brief:"Ask about support availability.",sourceId:evidence.id,sourceText:evidence.body};
  await assert.rejects(sales.coach("m1", fields), /approve/);
  await assert.rejects(sales.coach("m1", {...fields,approved:true,sourceText:"Old hours"}), /source changed/);
  assert.equal(requests.length, 0);
  const pending = sales.coach("m1", {...fields, approved:true});
  await assert.rejects(sales.coach("m1", {...fields, approved:true}), /already submitted/);
  assert.deepEqual(requests, [[fields.brief,evidence.body]]);
  submit(sales, "2", "Another detail we never approved for sending.");
  finish();
  const advice = await pending;
  assert.equal(advice.kind, "coach");
  assert.equal(advice.source?.id, "hours");
  assert.equal(advice.sourceText, evidence.body);
  assert.deepEqual(await sales.coach("m1", {...fields, approved:true}), advice);
  await assert.rejects(sales.coach("m1", {...fields,brief:"Changed input",approved:true}), /another approval/);
  sales.dispatch("DELETE", base + "/knowledge/hours");
  await assert.rejects(sales.coach("m1", {...fields,requestId:"retry",approved:true}), /source changed/);
  const m = snapshot(sales).meetings[0];
  assert.equal(m.turns.length, 2);
  assert.equal(m.suggestions.filter(s => s.kind === "coach").length, 1);
  assert.equal(requests.length, 1);
});

test("scoped prototype evidence, calendar association and projects for one meeting", async () => {
  const sales = new Sales(":memory:", async () => ({kind:"board", title:"Candidate intake", description:"Review fictional applicants.", fields:["Name"], steps:["Review"]}), () => true);
  sales.dispatch("POST", meetings, {id:"m1", title:"Discovery"});
  sales.dispatch("POST", meetings + "/m1/calendar", {eventId:"calendar-event"});
  const m = submit(sales, "0", "Let's build a candidate intake board.");
  assert.equal(m.calendarEventId,"calendar-event");
  const project = sales.dispatch("POST", meetings + "/m1/actions/0/approve",{brief:"Build candidate intake board", approved:true}) as {id:string};
  await new Promise(resolve => setImmediate(resolve));
  assert.equal((sales.dispatch("GET", meetings + "/m1/projects") as object[]).length,1);
  const cue = submit(sales, "1", "Can I see a candidate intake demo?").suggestions.at(-1);
  assert.equal(cue?.source?.id,"demo:" + project.id);
  assert.match(cue!.text,/demo for this call/);
  assert.equal(cue?.sourceText,"Candidate intake: Review fictional applicants.");
  sales.dispatch("POST", meetings,{id:"m2",title:"Another client"});
  const m2 = sales.dispatch("POST", meetings + "/m2/turns",{id:"1", text:"Can I see a candidate intake demo?"}) as Meeting;
  assert.equal(m2.suggestions[0].source,undefined);
  assert.equal((sales.dispatch("GET", meetings + "/m2/projects") as object[]).length,0);
  const unlinked = sales.dispatch("POST", meetings + "/m1/calendar",{eventId:null}) as Meeting;
  assert.equal(unlinked.calendarEventId,null);
});

test("coach wire contains only approved fields and rejects unusable model output", async t => {
  isolateProviderSettings(t);
  const {generateCoach} = await import("../src/sales-openai.ts");
  let invalid = false;
  t.mock.method(globalThis, "fetch", async (_url: string, options: RequestInit) => {
    const data = JSON.parse(String(options.body));
    assert.equal(data.store, false);
    assert.equal(data.model, "gpt-5.4-mini");
    assert.equal(data.max_output_tokens, 128);
    assert.equal(data.reasoning.effort, "none");
    assert.deepEqual(JSON.parse(data.input), {brief:"Review weekend coverage",sourceText:"Support is available Saturday."});
    return Response.json({ status:"completed", output:[{type:"message",content:[{type:"output_text",
      text:JSON.stringify({text:invalid ? "We guarantee results." : "Ask about exceptions to weekend coverage"})}]}] });
  });
  assert.equal(await generateCoach("Review weekend coverage","Support is available Saturday."),"Ask about exceptions to weekend coverage");
  invalid = true;
  await assert.rejects(generateCoach("Review weekend coverage","Support is available Saturday."), /usable English pointer/);
});

test("reviewed coach works through the HTTP meeting route", async t => {
  const sales = new Sales(":memory:", undefined, () => true, async () => "Who will use the approval form?");
  sales.dispatch("POST",meetings,{id:"m1",title:"Approval call"});
  submit(sales,"1","Let's build an approval form.");
  const server = createMeetBotServer(undefined,sales);
  server.listen(0,"127.0.0.1"); await once(server,"listening");
  t.after(() => new Promise<void>(resolve => server.close(()=>resolve())));
  const address=server.address(); assert(address && typeof address==="object");
  const origin="http://127.0.0.1:"+address.port;
  const response=await fetch(origin+meetings+"/m1/coach",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({approved:true,requestId:"http1",turnId:"1",brief:"Ask about approvals"})});
  assert.equal(response.status,200);
  assert.equal((await response.json()).kind,"coach");
  const saved=await (await fetch(origin+meetings+"/m1")).json();
  assert.equal(saved.suggestions.at(-1).text,"Who will use the approval form?");
});

test("mini pricing rounds up fractional microdollars and leaves earlier charges intact", async t => {
  isolateProviderSettings(t);
  const {reserveRequest, budgetStatus} = await import("../src/openai-budget.ts");
  const settle = reserveRequest("first");
  settle({input_tokens: 101, output_tokens: 1});
  assert.equal(budgetStatus().accountedUsd, 81 / 1e6);
  reserveRequest("second")({input_tokens: 100, output_tokens: 10});
  assert.equal(budgetStatus().accountedUsd, 201 / 1e6);
});

test("concurrent coaching and preview holds survive missing responses and stop before $10", async t => {
  isolateProviderSettings(t);
  const {reserveRequest, budgetStatus} = await import("../src/openai-budget.ts");
  const payload = "a".repeat(30000);
  const settle = reserveRequest(payload);
  const first = budgetStatus().accountedUsd;
  const holds = Math.floor(10 / first);
  for (let i=1; i<holds; i++) reserveRequest(payload);
  assert.throws(() => reserveRequest(payload), /remaining/);
  assert.ok(budgetStatus().accountedUsd <= 10);
  settle({input_tokens:120, output_tokens:20});
  reserveRequest(payload);
  assert.throws(() => reserveRequest(payload), /remaining/);
  assert.throws(() => reserveRequest("界".repeat(12000)), /Shorten/);
});

test("published examples follow short questions and respect edited or deleted evidence after snapshot reload", () => {
  const sales = new Sales(":memory:");
  sales.dispatch("POST", meetings, {id:"m1",title:"Vendor review"});
  const first=submit(sales,"1","Our team compares vendor quotes.");
  assert.equal(first.suggestions[0]?.source?.id,"case-opro");
  assert.match(first.suggestions[0].nextQuestion!, /two suppliers/);
  const follow=submit(sales,"2","Have you done anything similar?");
  assert.equal(follow.suggestions.at(-1)?.source?.id,"case-opro");
  const changed=submit(sales,"3","Have you automated inspection reports before?");
  assert.equal(changed.suggestions.at(-1)?.source?.id,"case-proofit");
  sales.dispatch("POST",base+"/knowledge",{id:"case-proofit",title:"Proofit",body:"Check with our inspection lead before presenting."});
  sales.dispatch("DELETE",base+"/knowledge/case-opro");
  const loaded=Sales.fromSnapshot(sales.snapshot());
  assert.equal(loaded.suggest("Do you compare supplier quotes?").kind,"follow_up");
  const edited=submit(loaded,"4","Have you automated inspection reports before?");
  assert.equal(edited.suggestions.at(-1)?.text,"Check with our inspection lead before presenting.");
  assert.equal(edited.suggestions.at(-1)?.nextQuestion,undefined);
  assert.equal(edited.suggestions[0].source?.id,"case-opro");
  sales.close();loaded.close();
});

test("older cloud archives receive current case studies once without replacing custom knowledge", () => {
  const fresh=new Sales(":memory:");
  fresh.dispatch("POST",base+"/knowledge",{id:"case-proofit",title:"Approved example",body:"Edited by the agency."});
  const old=fresh.snapshot();
  old.knowledge=old.knowledge.filter(k=>k.id!=="case-opro");
  old.migrations=[];
  const updated=Sales.fromSnapshot(old);
  assert.equal(updated.suggest("What did Opro need?").evidence[0]?.id,"case-opro");
  assert.equal(updated.suggest("What did Proofit need?").text,"Edited by the agency.");
  fresh.close();updated.close();
});

test("a voice check answers either speaker without creating project work",()=>{
  const sales=new Sales(":memory:");
  try {
    sales.dispatch("POST",meetings,{id:"m1",title:"Sound check"});
    assert.equal(submit(sales,"1","If you are listening to me and you are ready, say hi on the top of the box.","You").suggestions[0].text,"Hi");
    assert.equal(submit(sales,"2","Mic check").suggestions.at(-1)?.text,"Ready");
    submit(sales,"3","If you can hear me.","You");
    assert.equal(submit(sales,"4","Say hello.","You").suggestions.at(-1)?.text,"Hello");
    const final=submit(sales,"5","Don't say hi if you can hear me.");
    assert.equal(final.suggestions.filter(s=>s.kind==="check").length,3);
    assert.equal(final.actions.length,0);
    const ended=sales.dispatch("POST",meetings+"/m1/end") as Meeting;
    assert.equal(ended.turns.length,5);
    assert.ok(!ended.summary.some(s=>s.includes("top of the box")));
  } finally { sales.close(); }
});

test("deletion requires a finished meeting and matching confirmation",()=>{
  const sales=new Sales(":memory:");
  try{
    sales.dispatch("POST",meetings,{id:"m1",title:"Trial call"});
    const remove=(confirm:string)=>sales.dispatch("POST",meetings+"/m1/delete",{confirm});
    assert.throws(()=>remove("m1"),/End the meeting/);
    sales.dispatch("POST",meetings+"/m1/end");
    assert.throws(()=>remove("other"),/End the meeting/);
    remove("m1");
    assert.equal(snapshot(sales).meetings.length,0);
  } finally {sales.close();}
});

test("one cited web lookup reserves context and accounts for its tool charge",async t=>{
  isolateProviderSettings(t);
  const {reserveRequest,budgetStatus}=await import("../src/openai-budget.ts");
  const settle=reserveRequest("search",390,true);
  assert.ok(budgetStatus().accountedUsd>=0.106);
  settle({input_tokens:100,output_tokens:10});
  assert.equal(budgetStatus().accountedUsd,10120/1e6);
});

test("homepage lookup sends only a public query, verifies the citation and keeps provider data separate",async t=>{
  isolateProviderSettings(t);
  const {researchSite}=await import("../src/project-search.ts");
  const {buildPreview}=await import("../src/sales-openai.ts");
  const {readFileSync}=await import("node:fs");
  const examples=JSON.parse(readFileSync(new URL("../fixtures/deal-previews.json",import.meta.url),"utf8"));
  let source="https://www.nila.design/homes?utm_source=demo";
  t.mock.method(globalThis,"fetch",async(_url:string,options:RequestInit)=>{
    const request=JSON.parse(String(options.body));
    if(request.tools){
      assert.equal(request.max_tool_calls,1);
      assert.equal(request.tool_choice,"required");
      assert.equal(request.input,"nila.design");
      assert.deepEqual(request.tools[0].filters.allowed_domains,["nila.design"]);
      return Response.json({status:"completed",usage:{input_tokens:250,output_tokens:60},output:[
        {type:"web_search_call",status:"completed"},
        {type:"message",content:[{type:"output_text",text:"Courtyard homes.\nConsultation request.",
          annotations:[{type:"url_citation",url:source}]}]}]});
    }
    assert.equal(request.text.format.name,"workflow_preview");
    assert.equal(request.text.format.strict,true);
    const spec=examples[request.input];
    return Response.json({status:"completed",usage:{input_tokens:300,output_tokens:100},output:[
      {type:"message",content:[{type:"output_text",text:JSON.stringify(spec)}]}]});
  });
  const query={mode:"existing" as const,query:"nila.design"};
  assert.deepEqual(await researchSite(query),{source:"https://www.nila.design/homes",notes:"Courtyard homes. Consultation request."});
  source="https://nila.design.unrelated.com/";
  assert.equal(await researchSite(query),undefined);
  for(const kind of ["website","automation"])assert.deepEqual(await buildPreview(kind),examples[kind]);
});

test("homepage and automation wording proposes a demo without submitting it",()=>{
  for(const text of ["We need a homepage.","We need a landing page.","Please redesign our homepage.","We want an online store.","We need automations for our quotes."]){
    const sales=new Sales(":memory:",async()=>{throw Error("unexpected provider call");},()=>false,undefined,true);
    try{
      sales.dispatch("POST",meetings,{id:"m1",title:"Demo"});
      submit(sales,"1","Maybe we need a new home page.");
      submit(sales,"2","We don't have an existing site.");
      submit(sales,"3","Please redesign our homepage?","Rep");
      const meeting=submit(sales,"4",text);
      assert.deepEqual(meeting.actions.map(a=>a.turnId),["4"],text);
      assert.equal(meeting.deliveries,undefined);
    }finally{sales.close();}
  }
});
