import {test} from "node:test";
import assert from "node:assert/strict";
import {liveContext,liveOutcome,toAdvice} from "../src/live-suggestions.ts";
import {initialKnowledge, type Meeting} from "../src/sales-analysis.ts";
import {conversation} from "../src/mvp-planner.ts";
import {projectDraft} from "../src/project-update.ts";
import {Sales} from "../src/sales.ts";
import type {Portfolio} from "../src/portfolio.ts";

const turn=(text:string,i=0)=>({text,id:String(i),start:i*3,speaker:"Meet participants"});
test("RFQ buyer workflow stays separate from engineering tender replies and resort sourcing",()=>{
  for(const [name,id] of [["RFQ app","case-opro-rfq"],["Tell me about RFQ","case-opro-rfq"],["How does the RFQ app compare landed cost?","case-opro-rfq"],["OPRO RFQ","case-opro-rfq"],["RFQ","case-opro-rfq"],
    ["OKNO","case-okno"],["Shapo Tools","case-shapotools"],["Opro","case-opro"]]){
    const {input,sources}=liveContext([turn(name)],initialKnowledge,true);
    assert.equal(sources[0]?.id,id,name);
    assert.equal(input.projectQuestion,true);
  }
  assert.equal(liveContext([turn("What would an RFQ app cost?")],initialKnowledge).sources.length,0);
  const q=turn("How did you implement the RFQ app?");
  const {input,sources}=liveContext([q],initialKnowledge);
  assert.match(input.facts[0].text,/freight and duties/);
  const result={text:"Mention the supplier comparison",sourceIndex:0};
  const advice=toAdvice("1",sources,result);
  assert.match(advice.details!.join(" "),/split the order/);
  assert.doesNotMatch(advice.details!.join(" "),/AI|GPT|Shapo|Maldives/);
  assert.equal(toAdvice("1",[{...sources[0],body:"Edited."}],result).details,undefined);
  assert.equal(liveContext([q],initialKnowledge.filter(k=>k.id!=="case-opro-rfq")).sources.length,0);
  assert.equal(liveContext([turn("Shapotools RFQ app")],initialKnowledge).sources.length,0);
});

test("upgrading adds only RFQ and honors later deletion",()=>{
  const db=Sales.fromSnapshot();
  const snapshot=db.snapshot();
  db.close();
  snapshot.migrations=snapshot.migrations.filter(m=>m.id!=="opro-rfq-v1");
  snapshot.knowledge=snapshot.knowledge.filter(k=>!["case-opro-rfq","case-opro"].includes(k.id));
  const upgrade=Sales.fromSnapshot(snapshot);
  const known=upgrade.snapshot().knowledge.map(k=>k.id);
  assert.ok(known.includes("case-opro-rfq") && !known.includes("case-opro"));
  upgrade.dispatch("DELETE","/api/sales/knowledge/case-opro-rfq");
  const reopened=Sales.fromSnapshot(upgrade.snapshot());
  assert.ok(!reopened.snapshot().knowledge.some(k=>k.id==="case-opro-rfq"));
  upgrade.close();reopened.close();
});

test("meeting commands remain in the transcript but cannot become tasks, model inputs or cues",async()=>{
  const turns=["Share share this tab instead","Keep this plan approved.","Open preview link.",
    "It must create a funnel.","Please share this week's sales figures."].map(turn);
  const m:Meeting={id:"m",title:"Example",projectId:"p",turns,actions:[],summary:[],suggestions:[],createdAt:"2026-01-01",endedAt:"2026-01-02"};
  const {items}=projectDraft({id:"p"} as Portfolio,[m]);
  assert.deepEqual(items.map(i=>i.kind),["requirement","task"]);
  assert.equal(items[0].turnId,"3");
  assert.match(conversation(m).batches.flat().join(" "),/^4 mixed .*funnel/);
  assert.equal(m.turns.length,5);
  for(const t of turns.slice(0,3)){
    const {input,sources}=liveContext([t],initialKnowledge);
    assert.deepEqual(await liveOutcome(t.id,input,sources,async()=>assert.fail("unnecessary GPT request")),{skipped:true});
  }
});

test("a meeting control does not invalidate a plan, a changed request still does",async()=>{
  const {startDelivery}=await import("../src/delivery.ts");
  const db=new Sales(":memory:");
  const root="/api/sales/meetings";
  db.dispatch("POST",root,{id:"plans",title:"Synthetic"});
  const submit=(text:string,id:string)=>db.dispatch("POST",root+"/plans/turns",{text,id,control:true}) as Meeting;
  const approval={actionId:"",publicPreview:true,approved:true,planThrough:"one"};
  submit("It must create a funnel.","one");
  const after=submit("Keep this plan approved.","two");
  assert.ok(after.turns[1].control);
  assert.equal(after.turns[0].control,undefined);
  assert.ok(startDelivery(after,approval).job.id);
  const revised=submit("Add a review step.","three");
  assert.throws(()=>startDelivery(revised,approval),/conversation changed/);
  db.close();
});

test("debrief separates mixed demo labels and questions from direct instructions",async()=>{
  const {scopeEvidence}=await import("../src/debrief.ts");
  for(const text of ["Full name, email address, company, generate report.","What should happen next.","Pricing inquiry."])
    assert.equal(scopeEvidence(turn(text)),false);
  assert.equal(scopeEvidence(turn("Route purchases above 50000 to finance.")),true);
  assert.equal(scopeEvidence(turn("It must create a funnel.")),true);
  assert.equal(scopeEvidence({...turn("It must create a funnel."),speaker:"You"}),false);
});

test("discovery cues move on after a repository request or funnel question",async()=>{
  const cue=async(text:string,reply:string,priorSuggestions:string[])=>liveOutcome("here",{
    turns:[{speaker:"mixed",text}],facts:[],priorSuggestions
  },[],async()=>({text:reply,sourceIndex:-1}));
  const link="Ask for the exact GitHub repository link before comparing its features";
  assert.ok("suggestion" in await cue("It's on GitHub, maybe called Sellbird",link,[]));
  assert.ok("skipped" in await cue("That GitHub repository we discussed",link,[link]));
  assert.ok("skipped" in await cue("The sales funnel needs qualification",link,[]));
  const lead="Clarify which handoff matters first, lead capture or qualification";
  assert.ok("skipped" in await cue("We mostly get inbound sales","Ask which inbound stage matters most, capture or routing",[lead]));
  assert.ok("suggestion" in await cue("We want data from outside","Ask which signal should change the recommendation",[lead]));
});

test("reading sample values after opening a demo is different from a new client request",async()=>{
  for(const [speaker,text,show] of [
    ["mixed","including 58 trial guided guided onboarding.",false],
    ["mixed","Can the trial include guided onboarding?",true],
    ["client 2","Trial for 58 users.",true]
  ] as const){
    let called=false;
    await liveOutcome("current",{turns:[{speaker:"mixed",text:"Review flow, confirm flow."},{speaker,text}],facts:[]},[],async()=>{
      called=true;
      return {text:"Ask who will guide the first onboarding",sourceIndex:-1};
    });
    assert.equal(called,show);
  }
});

test("a new external source merits a cue once, with the speaker and refusals respected",async()=>{
  const {newExternalInput}=await import("../src/sales-openai.ts");
  const ask=(text:string,speaker="mixed",priorSuggestions:string[]=[])=>newExternalInput({turns:[{speaker,text}],facts:[],priorSuggestions});
  const text="that can use external suggestion data sources, recommendation,";
  assert.equal(ask(text),true);
  assert.equal(ask(text,"agency 1"),false);
  assert.equal(ask(text,"client 2",["Ask which external signal should guide the decision"]),false);
  assert.equal(ask("We should not use outside data."),false);
});
