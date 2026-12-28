import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import type {publicProject} from "../src/portfolio.ts";

const root="/api/sales", calls=root+"/meetings";
const sample={name:"Dispatch",company:"Private company",summary:"Original scope",cover:"coast",stage:"auto",repos:[],deployments:[]};
const initial={id:"first",date:"2026-12-10",title:"Kickoff",summary:"First release",revision:0,details:"Internal only",
  decisions:["Launch on Friday."],requirements:["Include SMS alerts."]};
const change={...initial,id:"second",date:"2026-12-14",title:"Change",details:"Drop SMS alerts. Priya will send the designs. Who signs off?",
  decisions:["Launch on Monday."],requirements:[]};
function setup(){
  const db=Sales.fromSnapshot();
  const {id}=db.dispatch("POST",root+"/portfolio",sample) as {id:string};
  const path=root+"/portfolio/"+id;
  const read=(from=db)=>(from.dispatch("GET",root) as {portfolio:ReturnType<typeof publicProject>[]}).portfolio.find(p=>p.id===id)!;
  const add=(body:Record<string,unknown>)=>db.dispatch("POST",path+"/history",body);
  const payload=()=>{const {draft}=read();return {selected:draft.suggested,revision:draft.revision,approved:true,summary:"Reviewed text"};};
  const approve=(body=payload())=>db.dispatch("POST",path+"/review",body,"rep");
  return {db,path,id,read,add,approve,payload};
}

test("draft highlights changed dates, rejected scope and open work without replacing approved history",t=>{
  const {db,path,read,add,approve,payload}=setup();t.after(()=>db.close());
  add(initial);
  assert.equal(read().summary,sample.summary);
  approve();
  add(change);
  const {draft,summary,progress}=read();
  assert.equal(draft.conflicts.length,2);
  assert.equal(summary,"Reviewed text");
  assert.equal(progress.decision?.text,"Launch on Friday.");
  assert.equal(draft.current.length,2);
  assert.equal(draft.fresh,4);
  assert.equal(draft.items.find(i=>i.kind==="question")?.text,"Who signs off?");
  assert.throws(()=>approve(),/conflicting/);
  const picks=draft.items.filter(i=>i.meetingId==="second").map(i=>i.id);
  const body={...payload(),selected:picks,summary:"Launch Monday. SMS is out."};
  approve(body);
  assert.throws(()=>approve(body),/changed/);
  assert.equal(read().draft.fresh,0);
  assert.equal(read().review?.by,"rep");
  assert.equal(read().progress.decision?.text,"Launch on Monday.");
  assert.equal(read().progress.next?.text,"Priya will send the designs.");
  const task=read().draft.current.find(i=>i.kind==="task")!;
  const done={id:task.id,revision:read().draft.revision,done:true};
  db.dispatch("POST",path+"/review-task",done);
  assert.equal(read().progress.done,1);
  assert.equal(read().progress.next,null);
  assert.throws(()=>db.dispatch("POST",path+"/review-task",done),/changed/);
  const copy=Sales.fromSnapshot(db.snapshot());t.after(()=>copy.close());
  assert.deepEqual(read(copy),read());
  db.dispatch("POST",calls+"/second/delete",{confirm:"second"});
  assert.equal(read().draft.missing,4);
  assert.equal(read().draft.current.length,0);
  assert.equal(read().summary,body.summary);
  assert.equal(read().progress.total,0);
});

test("stale edits, foreign, duplicate and conflicting selections cannot authorize a change or GPT request",async t=>{
  const {db,id,read,add,approve,payload}=setup();t.after(()=>db.close());
  add(initial);
  const old=payload();
  assert.throws(()=>approve({...old,approved:false}),/Approve/);
  for(const selected of [["foreign"],[old.selected[0],old.selected[0]]])assert.throws(()=>approve({...old,selected}),/Choose/);
  db.dispatch("POST",calls+"/first/notes",{...initial,revision:1,details:"Changed"});
  assert.throws(()=>approve(old),/changed/);
  let requests=0;
  const generate=async()=>{requests++;return "Summary";};
  await assert.rejects(db.compose(id,{...payload(),approved:false},generate),/Approve/);
  await assert.rejects(db.compose(id,old,generate),/changed/);
  add(change);
  await assert.rejects(db.compose(id,payload(),generate),/conflicting/);
  assert.equal(requests,0);
  const picked=read().draft.items.find(i=>i.text==="Launch on Monday.")!;
  const result=await db.compose(id,{...payload(),selected:[picked.id],injected:"Secret"},async lines=>{
    assert.deepEqual(lines,[{kind:"decision",text:"Launch on Monday.",done:false}]);
    return "Launch Monday.";
  });
  assert.equal(result.summary,"Launch Monday.");
  assert.equal(read().summary,sample.summary);
  add({...initial,id:"private",decisions:["Email rep@example.org."],requirements:[]});
  const secret=read().draft.items.find(i=>i.meetingId==="private")!;
  await assert.rejects(db.compose(id,{...payload(),selected:[secret.id]},generate),/contacts/);
  assert.equal(requests,0);
});

test("only ended linked calls contribute, preserving speaker restrictions and the withdrawal timestamp",t=>{
  const {db,id,read}=setup();t.after(()=>db.close());
  for(const key of ["live","fake","real","other"]){
    const path=calls+"/"+key;
    db.dispatch("POST",calls,{id:key,title:key,source:key==="fake"?"rehearsal":undefined,liveGPT:true,groupCall:true});
    if(key!=="other")db.dispatch("POST",path+"/project",{previous:null,projectId:id});
    const speak=(index:number,side:string,text:string)=>db.dispatch("POST",path+"/turns",
      {id:"t"+index,text,side,speaker:side,start:index*2});
    speak(1,"agency","We agreed to build an app.");
    speak(2,"unknown","We need a dashboard.");
    speak(3,"client","We need a supplier portal.");
    speak(4,"client","Drop that.");
    speak(5,"agency","I'll send a prototype.");
    if(key!=="live")db.dispatch("POST",path+"/end");
  }
  const {items}=read().draft;
  assert.deepEqual(items.map(i=>[i.meetingId,i.kind,i.turnId]),[["real","removed","t4"],["real","task","t5"]]);
});

test("written task completion survives review and moving its source removes the task",t=>{
  const {db,read,id,approve,add}=setup();t.after(()=>db.close());
  add({...initial,tasks:["Call the team"]});
  approve();
  db.dispatch("POST",calls+"/first/task",{task:"Call the team",revision:1,done:true});
  assert.equal(read().progress.done,1);
  assert.equal(read().draft.fresh,0);
  const other=db.dispatch("POST",root+"/portfolio",sample) as {id:string};
  db.dispatch("POST",calls+"/first/project",{previous:id,projectId:other.id});
  assert.equal(read().progress.total,0);
  assert.equal(read().draft.missing,3);
});
