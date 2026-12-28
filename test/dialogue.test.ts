import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import type {Meeting,Turn} from "../src/sales-analysis.ts";
import {makeDebrief, type Point} from "../src/debrief.ts";
import {dialogue,recap,speakerLabel} from "../web/dialogue.js";
import {liveContext} from "../src/live-suggestions.ts";
import {hostedReport} from "../src/hosted-report.ts";

const path="/api/sales/meetings";
function start(){
  const db=Sales.fromSnapshot();
  db.dispatch("POST",path,{id:"d",title:"Test",liveGPT:true});
  const say=(turn:Turn)=>db.dispatch("POST",path+"/d/turns",{...turn}) as Meeting;
  const end=()=>db.dispatch("POST",path+"/d/end") as Meeting;
  return {db,say,end};
}

test("overlapping speech, late final, resumption and original source references survive summary and PDF",async t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  say({speaker:"You",text:"Mic check",start:0,id:"check"});
  say({speaker:"Meet participants",text:"No, only refunds.",id:"reply",start:2,phrases:[{offset:0,start:2,end:3}]});
  const text="We could automate returns. Who would approve them?";
  const offset=text.indexOf("Who");
  say({speaker:"You",text,id:"rep",start:1,phrases:[{offset:0,start:1,end:2.2},{offset,start:4,end:5}]});
  const meeting=end();
  const original=structuredClone(meeting.turns);
  assert.deepEqual(dialogue(meeting).map(r=>[r.anchor,r.label,!!r.overlap]),[
    ["turn-1","You · Salesperson",false],["turn-3","You · Salesperson",true],
    ["turn-2","Other side · Meet audio",true],["turn-3-"+offset,"You · Salesperson",false]]);
  const points=await makeDebrief(meeting,async input=>{
    assert.doesNotMatch(input,/Mic check|Meet participants|Salesperson/i);
    return {exchanges:[
      {turn:2,quote:"We could automate",text:"proposed automation."},
      {turn:3,quote:"Who would approve",text:"asked who could approve refunds."},
      {turn:1,quote:"We could automate",text:"proposed automating returns."},
      {turn:2,quote:"No, only refunds",text:"clarified that only refunds were in scope."}
    ],points:[{turn:2,section:"decisions",text:"Only refunds."}]};
  });
  assert.equal(points.at(-1)?.section,"discussion");
  meeting.debrief={state:"ready",points};
  const {story}=recap(meeting);
  assert.deepEqual(story.map(s=>s.text),["proposed automating returns.","clarified that only refunds were in scope.","asked who could approve refunds."]);
  assert.deepEqual(story.map(s=>s.turn),[3,2,3]);
  assert.deepEqual(meeting.turns,original);
  assert.equal((await hostedReport(meeting,[],"https://example.test")).subarray(0,4).toString(),"%PDF");
});

test("ambiguous names, mixed speech and malformed timing cannot create a salesperson or new quote",t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  say({id:"one",speaker:"Call audio",text:"We need refunds.",start:2,phrases:[{offset:0,start:2,end:4},{offset:3,start:1,end:5}]});
  const meeting=end();
  assert.equal(meeting.turns[0].phrases,undefined);
  assert.equal(recap(meeting).story[0].label,"Unassigned speaker");
  const turn=meeting.turns[0];
  assert.equal(speakerLabel({...turn,speaker:"You",side:"unknown"}),"Unassigned speaker");
  assert.equal(speakerLabel({...turn,speaker:"Lin",side:"client"}),"Lin · Client");
  assert.equal(speakerLabel({...turn,speaker:"Maya",side:"agency"}),"Maya · Our team");
  assert.equal(speakerLabel({...turn,speaker:"You",side:"agency"}),"You · Salesperson");
});

test("upgrading an older summary is explicit, recoverable and idempotent",t=>{
  const {db,say,end}=start();t.after(()=>db.close());
  say({id:"one",speaker:"You",text:"Will the team review returns?",start:0});end();
  const points:Point[]=[{turn:1,text:"The team discussed returns.",section:"overview"}];
  db.finishDebrief("d",db.claimDebrief("d",true)!.claim,{state:"ready",points});
  assert.equal(db.claimDebrief("d",true),undefined);
  const retry=db.claimDebrief("d",true,true)!;
  assert.equal(db.claimDebrief("d",true,true),undefined);
  db.finishDebrief("d",retry.claim,{state:"failed"});
  assert.deepEqual((db.dispatch("GET",path+"/d") as Meeting).debrief,{state:"ready",points});
  db.finishDebrief("d",db.claimDebrief("d",true,true)!.claim,{state:"ready",points:[...points,{turn:1,section:"exchange",text:"asked about returns."}]});
  assert.equal(db.claimDebrief("d",true,true),undefined);
});

test("suggestions are context only, kept separate from speech and dropped after a topic change",()=>{
  const turns=["We need returns.","Only refunds over 100 require review."].map((text,i)=>({text,id:String(i),start:i,speaker:"Client"}));
  const history=[{kind:"gpt" as const,text:"Ask about review thresholds.",turnId:"0",id:"gpt:0"}];
  const {input}=liveContext(turns,[],false,history);
  assert.deepEqual(input.priorSuggestions,[history[0].text]);
  assert.deepEqual(input.turns.map(t=>t.text),turns.map(t=>t.text));
  assert.equal(liveContext(turns.slice(1),[],false,history).input.priorSuggestions,undefined);
});
