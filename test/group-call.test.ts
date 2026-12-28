import {editProject} from "../src/portfolio.ts";
import {projectDraft} from "../src/project-update.ts";
import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import {liveContext} from "../src/live-suggestions.ts";
import type {Meeting,Side} from "../src/sales-analysis.ts";

const path="/api/sales/meetings";
function start(groupCall=true){
  const db=Sales.fromSnapshot();
  db.dispatch("POST",path,{id:"g",title:"Group discovery",liveGPT:true,groupCall});
  let n=0;
  const say=(speaker:string,side:Side|undefined,text:string,start=n*3,overlap=false)=>{
    const body={id:"t"+ ++n,speaker,side,text,start,overlap};
    const post=()=>db.dispatch("POST",path+"/g/turns",body) as Meeting;
    const result=post();
    assert.deepEqual(post(),result);
    return result;
  };
  const end=()=>db.dispatch("POST",path+"/g/end") as Meeting;
  return {db,say,end};
}

for(const agency of [2,3])for(const clients of [2,3]){
  test("group conversation with "+agency+" agency reps and "+clients+" clients",t=>{
    const {db,say,end}=start();t.after(()=>db.close());
    say("You","agency","Shall we build a candidate portal?");
    say("Maya","agency","Yes.");
    if(agency===3)say("Ravi","agency","We need a dashboard to track suppliers.");
    say("Uma","client","Can we test it first?");
    say("Lin","client","I handle sourcing.");
    if(clients===3)say("Noah","client","What's included?");
    const check=say("Maya","agency","Mic check");
    assert.deepEqual(check.agreements,[]);
    assert.deepEqual(check.actions,[]);
    assert.equal(check.suggestions[0].text,"Ready");
    const turns=liveContext(check.turns.slice(0,-1),[]).input.turns;
    assert.equal(turns.length,agency+clients);
    assert.equal(new Set(turns.map(t=>t.speaker)).size,agency+clients);
    assert.equal(turns.filter(t=>t.speaker.startsWith("client ")).length,clients);
    assert.doesNotMatch(JSON.stringify(turns),/Maya|Ravi|Uma|Lin|Noah/);
    say("Maya","agency","Could we build a supplier dashboard?");
    say("Uma","client","Yes, go ahead.");
    say("Lin","client","Drop that.");
    say("Guest","unknown","We agreed to launch the portal on Friday.");
    const m=end();
    assert.equal(m.turns.length,agency+clients+5);
    assert.deepEqual(m.agreements?.map(a=>[a.scope,a.withdrawnTurnId]),[["build a supplier dashboard.",undefined]]);
    assert.deepEqual(m.actions.map(a=>a.status),["proposed"]);
    assert.ok(m.summary.includes("Confirmed by Uma: build a supplier dashboard."));
    assert.equal(m.deliveries,undefined);
  });
}

test("unassigned, same-side, simultaneous and stale replies never create buyer approval",t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  say("Maya","agency","Shall we build a chatbot?",1);
  say("Lin","client","Yes.",1);
  say("Maya","agency","Could we build a portal?",2);
  say("Uma","client","Agreed.",40);
  say("Uma","client","Shall we build a website?",42);
  say("Lin","client","Yes.",44);
  say("You","agency","Could we build a dashboard?",45);
  say("Guest",undefined,"Yes.",46);
  say("Maya","agency","We built a website for another customer.",47);
  say("Lin","client","Yes.",48);
  say("Maya","agency","Could we build a portal?",49);
  say("Lin","client","Yes.",50,true);
  say("Meet participant","client","We need a portal.",51);
  assert.throws(()=>say("Guest","invalid" as Side,"Yes."),/speaker side/);
  const m=end();
  assert.equal(m.turns.at(-1)?.side,"unknown");
  assert.equal(m.agreements?.length,0);
  assert.equal(m.actions.length,0);
});

test("only the client who asked for a feature can withdraw it in group mode",t=>{
  const {db,say}=start();t.after(()=>db.close());
  say("Lin","client","We need a supplier portal.");
  for(const [name,side] of [["Maya","agency"],["Uma","client"],["Guest","unknown"]] as const){
    assert.equal(say(name,side,"Drop that.").actions[0].status,"proposed");
  }
  assert.equal(say("Lin","client","Drop that.").actions[0].status,"withdrawn");
});

test("mixed live audio cannot establish a cross-party agreement",t=>{
  const {db,say,end}=start(false);t.after(()=>db.close());
  say("Call audio",undefined,"Shall we build a portal?");
  say("Call audio",undefined,"Yes.");
  assert.deepEqual(end().agreements,[]);
});

test("Hinglish discovery and tentative scope stay separate from approved work",t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  const friction="Har vendor ka rate Excel mein haath se milana padta hai.";
  const possible="Agar ek dashboard hota toh time bachta.";
  for(const line of [friction,possible,"Hume portal nahi chahiye.","Kya hume dashboard chahiye","Maybe we need an app."])
    assert.equal(say("Lin","client",line).actions.length,0);
  say("You","agency","Hum ek dashboard banayein?");
  assert.equal(say("Lin","client","Haan.").agreements?.length,0);
  const request="Hume vendor dashboard chahiye.";
  const m=say("Lin","client",request);
  assert.deepEqual(m.actions.map(a=>[a.brief,a.status]),[[request,"proposed"]]);
  const call=end();
  assert.equal(call.deliveries,undefined);
  const project=editProject({name:"Discovery",company:"",summary:"",cover:"ridge",stage:"auto",repos:[],deployments:[]});
  const draft=projectDraft(project,[{...call,projectId:project.id}]);
  for(const text of [friction,possible]){
    const note=draft.items.find(i=>i.text===text);
    assert.equal(note?.kind,"note");
    assert.ok(!draft.suggested.includes(note!.id));
  }
  assert.equal(draft.items.find(i=>i.text===request)?.kind,"requirement");
  assert.ok(!draft.items.some(i=>i.kind==="decision"));
});

test("an explicit Hinglish go-ahead needs a clear agency proposal and remains pending rep approval",t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  say("Maya","agency","Hum vendor portal banayein?",1,true);
  say("Lin","client","Haan, bana do.",4);
  say("Maya","agency","Hum dashboard banayein?",6);
  say("Lin","client","Haan, bana do.",32);
  say("Maya","agency","Hum payroll app banayein?",34);
  say("Lin","client","Haan, bana do.",36,true);
  say("Maya","agency","Hum vendor dashboard banayein?",38);
  const m=say("Lin","client","Haan, bana do.",39);
  assert.equal(m.actions.length,1);
  assert.equal(m.agreements?.length,1);
  assert.equal(m.actions[0].status,"proposed");
  assert.equal(say("Lin","client","Vendor portal hata do.").actions[0].status,"proposed");
  assert.equal(say("Uma","client","Dashboard rehne do.").actions[0].status,"proposed");
  assert.equal(say("Lin","client","Dashboard rehne do.").actions[0].status,"withdrawn");
  const call=end();
  assert.equal(call.agreements?.[0].withdrawnTurnId,call.turns.at(-1)?.id);
  assert.equal(call.deliveries,undefined);
});

test("simultaneous captions allow a self-contained request without inferring any acceptance",t=>{
  const {db,say}=start();t.after(()=>db.close());
  say("Maya","agency","Hum dashboard banayein?",1);
  say("Lin","client","Haan, bana do.",2,true);
  const m=say("Uma","client","Hume supplier dashboard chahiye.",3,true);
  assert.deepEqual(m.actions.map(a=>a.brief),["Hume supplier dashboard chahiye."]);
  assert.deepEqual(m.agreements,[]);
  assert.equal(m.deliveries,undefined);
});
