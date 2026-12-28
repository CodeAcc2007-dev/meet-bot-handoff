import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import type {Appointment} from "../src/appointments.ts";
import type {Meeting} from "../src/sales-analysis.ts";

const base="/api/sales",manual=base+"/appointments";
const slot={id:"manual-11111111-2222-3333-4444-555555555555",title:"Client review",projectId:null,
  start:"2027-01-01T09:00:00.000Z",end:"2027-01-01T09:30:00.000Z",meetUrl:"https://meet.google.com/abc-defg-hij"};
const read=(db:Sales)=>db.dispatch("GET",base) as {appointments:Appointment[],meetings:Meeting[],portfolio:unknown[]};
function project(db:Sales){
  const {id}=db.dispatch("POST",base+"/portfolio",{name:"Pilot",company:"Client",summary:"",cover:"ridge",stage:"Discovery",repos:[],deployments:[]}) as {id:string};
  return id;
}

test("manual meetings persist independently of calls, validate times and Meet URLs, and reject stale edits",t=>{
  const db=Sales.fromSnapshot();t.after(()=>db.close());
  for(const change of [{title:"  "},{start:slot.end},{start:"2027-02-31T09:00:00.000Z"},{projectId:"missing"},
    {meetUrl:"https://meet.google.com.example.org/abc-defg-hij"},{meetUrl:"javascript:alert(1)"},{meetUrl:"https://meet.google.com@untrusted.example/abc-defg-hij"}])
    assert.throws(()=>db.dispatch("POST",manual,{...slot,...change}));
  const created=db.dispatch("POST",manual,slot);
  assert.deepEqual(db.dispatch("POST",manual,slot),created);
  assert.equal(read(db).meetings.length,0);
  const copy=Sales.fromSnapshot(db.snapshot());t.after(()=>copy.close());
  assert.deepEqual(read(copy).appointments,[created]);
  const path=manual+"/"+slot.id;
  copy.dispatch("POST",path,{...slot,version:1,title:"Moved",meetUrl:""});
  assert.throws(()=>copy.dispatch("POST",path,{...slot,version:1}),/changed/);
  assert.throws(()=>copy.dispatch("POST",path+"/delete",{version:1,confirm:slot.id}),/changed/);
  assert.equal(read(copy).appointments[0].title,"Moved");
});

test("confirmed project removal detaches scheduled calls, saved meetings and chats without erasing records",t=>{
  const db=Sales.fromSnapshot();t.after(()=>db.close());
  const id=project(db),path=base+"/portfolio/"+id,record=base+"/meetings/call";
  db.dispatch("POST",manual,{...slot,projectId:id});
  db.dispatch("POST",base+"/meetings",{id:"call",title:"Client call"});
  db.dispatch("POST",record+"/calendar",{version:1,eventId:slot.id});
  db.dispatch("POST",record+"/turns",{id:"t1",text:"Can we compare suppliers?",speaker:"Client"});
  db.dispatch("POST",path+"/history",{id:"chat",revision:0,date:"2026-12-18",title:"Follow up",summary:"Client follow-up",details:"Confirm requirements."});
  assert.ok(read(db).meetings.every(m=>m.projectId===id));
  const request={confirm:id,version:1,vaultRevision:0,prospectRevision:0};
  assert.throws(()=>db.dispatch("POST",path+"/delete",{...request,confirm:"wrong"}),/Confirm/);
  assert.throws(()=>db.dispatch("POST",path+"/delete",{...request,version:0}),/changed/);
  assert.equal(read(db).portfolio.length,1);
  db.dispatch("POST",path+"/delete",request);
  const restored=Sales.fromSnapshot(db.snapshot());t.after(()=>restored.close());
  const view=read(restored);
  assert.equal(view.portfolio.length,0);
  assert.equal(view.appointments[0].projectId,null);
  assert.ok(view.meetings.every(m=>!m.projectId && !m.prospectGrant));
  assert.equal(view.meetings.find(m=>m.id==="chat")?.notes?.details,"Confirm requirements.");
  assert.equal(view.meetings.find(m=>m.id==="call")?.turns.length,1);
  restored.dispatch("POST",manual+"/"+slot.id+"/delete",{version:2,confirm:slot.id});
  assert.equal(read(restored).appointments.length,0);
  assert.equal(read(restored).meetings.length,2);
  assert.ok(read(restored).meetings.every(m=>!m.calendarEventId));
});
