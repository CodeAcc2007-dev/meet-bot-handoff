import assert from "node:assert/strict";
import {test} from "node:test";
import {Sales,requestLiveSuggestion} from "../src/sales.ts";
import {initialKnowledge,type Knowledge,type Turn} from "../src/sales-analysis.ts";
import {liveContext} from "../src/live-suggestions.ts";

const root="/api/sales";
const sample={name:"Private reference",company:"Hidden buyer",summary:"Internal discussion",cover:"ridge",
  stage:"auto",repos:["https://github.com/example/repo"],deployments:[]};
const task="Deliver finance review for Private buyer";
const notes={title:"Sensitive",date:"2026-12-15",summary:"Private scope",details:"Call Debbie at 5551234567",
  decisions:["Match receipts"],tasks:[task,"Review exceptions"],revision:0};
const salesCopy={title:"Invoice reconciliation",body:"We matched invoices against receipts and flagged discrepancies for review."};
const question="Do you reconcile invoices against receipts?";
const turn=(text:string,start=1,speaker="A"):Turn=>({id:String(start),text,start,speaker,side:"client"});
function fixture(){
  const db=Sales.fromSnapshot();
  const {id}=db.dispatch("POST",root+"/portfolio",sample) as {id:string};
  const path=root+"/portfolio/"+id;
  db.dispatch("POST",path+"/history",{...notes,id:"chat"});
  const project=()=> (db.dispatch("GET",root) as {portfolio:{status:string,progress:{
    next:{text:string},done:number,decision:{meetingId:string}}}[]}).portfolio[0];
  const record=root+"/meetings/chat";
  const approve=(extra:Record<string,unknown>={})=>db.dispatch("POST",path+"/evidence",
    {meetingId:"chat",approved:true,projectVersion:1,revision:2,previous:null,version:0,...salesCopy,...extra},"rep") as Knowledge;
  const complete=()=>db.dispatch("POST",record+"/task",{task,done:true,revision:1});
  return {db,id,path,record,project,approve,complete};
}
function check(db:Sales){
  return (db.dispatch("POST",root+"/knowledge/match",{question}) as {match:Knowledge|null}).match;
}

test("completed work requires review and only the approved copy reaches a later sales call",async t=>{
  const {db,project,approve,complete}=fixture();t.after(()=>db.close());
  assert.equal(project().status,"Planning");
  assert.equal(project().progress.decision.meetingId,"chat");
  assert.equal(project().progress.next.text,task);
  assert.throws(()=>approve({revision:1}),/completed task/);
  complete();
  assert.equal(project().progress.done,1);
  assert.equal(project().progress.next.text,"Review exceptions");
  assert.equal(check(db),null);
  assert.throws(()=>approve({revision:1}),/changed/);
  assert.throws(()=>approve({approved:false}),/Approve/);
  for(const body of ["Contact rep@example.org","Password is private","Reach 5551234567","https://example.org/private"])
    assert.throws(()=>approve({body}),/Remove/);
  assert.throws(()=>approve({url:"https://example.org/?token=x"}),/HTTPS/);
  const fact=approve({url:"https://example.org/proof"});
  assert.equal(fact.evidence?.approvedBy,"rep");
  assert.throws(()=>approve(),/changed/);
  assert.throws(()=>db.dispatch("POST",root+"/knowledge",{...fact,title:"Bypass"}),/Review/);
  const restored=Sales.fromSnapshot(db.snapshot());t.after(()=>restored.close());
  assert.equal(check(restored)?.id,fact.id);
  restored.dispatch("POST",root+"/meetings",{id:"other",title:"New",liveGPT:true,groupCall:true});
  const line=turn(question);
  const fast=restored.relayContext("other",[line]);
  assert.ok("input" in fast);
  assert.deepEqual(fast.input.facts,[{title:salesCopy.title,text:salesCopy.body,demo:false}]);
  assert.doesNotMatch(JSON.stringify(fast.input),/Private|Debbie|Hidden|example.org|approvedBy|github/);
  restored.dispatch("POST",root+"/meetings/other/turns",{...line});
  const reply=await requestLiveSuggestion(async fn=>fn(restored),"other",line.id,async input=>{
    assert.deepEqual(input.facts,fast.input.facts);
    return {text:"Which exceptions are worth flagging?",sourceIndex:0};
  });
  assert.ok("suggestion" in reply);
  assert.equal(reply.suggestion?.source?.url,fact.url);
  assert.equal(reply.suggestion?.sourceText,salesCopy.body);
  restored.dispatch("DELETE",root+"/knowledge/"+encodeURIComponent(fact.id));
  assert.equal(check(restored),null);
});

for(const change of ["notes","move","reopen","delete"]){
  test("stop reusing evidence after "+change,t=>{
    const {db,complete,record,approve}=fixture();t.after(()=>db.close());
    complete();approve();assert.ok(check(db));
    if(change==="notes")db.dispatch("POST",record+"/notes",{...notes,details:"Correction",revision:2});
    if(change==="move"){
      const next=db.dispatch("POST",root+"/portfolio",{...sample,name:"Other"}) as {id:string};
      db.dispatch("POST",record+"/project",{projectId:next.id,previous:check(db)!.evidence!.projectId});
    }
    if(change==="reopen")db.dispatch("POST",record+"/task",{task,done:false,revision:2});
    if(change==="delete")db.dispatch("POST",record+"/delete",{confirm:"chat"});
    assert.equal(check(db),null);
    const saved=(db.dispatch("GET",root) as {knowledge:Knowledge[]}).knowledge.find(k=>k.evidence);
    if(change==="notes" || change==="reopen"){
      assert.equal(saved?.evidence?.needsReview,true);
      assert.equal(saved.body,salesCopy.body);
      assert.deepEqual(db.suggest(question).evidence,[]);
      if(change==="notes"){
        approve({revision:3,previous:saved.id,version:saved.version});
        assert.equal(check(db)?.body,salesCopy.body);
      }
    }else assert.equal(saved,undefined);
  });
}

test("manual status takes precedence and completed delivery notes require reapproval after rollback",t=>{
  const {db,path,project,approve}=fixture();t.after(()=>db.close());
  db.dispatch("POST",path,{...sample,stage:"Live",version:1});
  assert.equal(project().status,"Live");
  approve({projectVersion:2,revision:1});
  assert.ok(check(db));
  db.dispatch("POST",path,{...sample,stage:"On hold",version:2});
  assert.equal(check(db),null);
  assert.equal(project().status,"On hold");
});

test("pick one specific case, abstain on ties, unsupported topics, commercial requests and stale follow-ups",()=>{
  const library=[...initialKnowledge,...Array.from({length:20},(_,i)=>({title:"Other "+i,body:"We built a system for you",id:"f"+i,url:""})),
    {...salesCopy,id:"proof",url:""}];
  const pick=(...turns:Turn[])=>liveContext(turns,library).sources[0]?.id;
  for(const [text,id] of [
    ["Actually, forget suppliers. Our inspectors need to turn property visits into inspection reports. Do you have a relevant example?","case-proofit"],
    [question,"proof"],["Can you compare vendor bids?","case-opro"],["Site inspection reports","case-proofit"],
    ["How do you respond to tenders?","case-shapotools"],["Does your agency offer workflow automation?","alphacode-applied-ai"]
  ])assert.equal(pick(turn(text)),id);
  for(const text of ["Can you guarantee Friday?","How much for supplier selection?","Do you build lunar rovers?",
    "Hold on","Skip invoice reconciliation","What have you done for a client?","Opro and Proofit"])
    assert.equal(pick(turn(text)),undefined,text);
  const follow=turn("Have you done this before?",8);
  assert.equal(pick(turn(question),follow),"proof");
  assert.equal(pick(turn(question),{...follow,start:80}),undefined);
  assert.equal(pick(turn(question),{...follow,overlap:true}),undefined);
  assert.equal(pick(turn(question),{...follow,speaker:"B"}),undefined);
  assert.equal(pick(turn(question),{...follow,side:"unknown"}),undefined);
  assert.deepEqual(liveContext([turn("Please pause")],library).input.facts,[]);
  library.push({...salesCopy,id:"tie",url:""});
  assert.equal(pick(turn(question)),undefined);
});
