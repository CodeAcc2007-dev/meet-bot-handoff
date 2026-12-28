import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import type {Delivery} from "../src/delivery.ts";
import type {Meeting} from "../src/sales-analysis.ts";

const html='<!doctype html><html><button data-demo-action>Shortlist</button></html>';
const path="/api/sales/meetings/test";
function fixture(){
  const store=new Sales(":memory:",undefined,undefined,undefined,true);
  store.dispatch("POST","/api/sales/meetings",{id:"test",title:"Sample call"});
  const post=(route:string,body={})=>store.dispatch("POST",path+route,body);
  const m=post("/turns",{id:"a",text:"We need a dashboard to shortlist vendors."}) as Meeting;
  const approval={actionId:"a",approved:true,publicPreview:true,original:m.actions[0].brief};
  function claim(){
    const {job,key}=post("/deliveries",approval) as {job:Delivery;key:string};
    const step=(phase:string,fields={})=>store.deliveryEvent(job.id,key,{phase,...fields});
    return {job,key,step};
  }
  return {store,post,approval,claim};
}

test("Codex publication requires current approval and limits each proposal to one submission",t=>{
  const {store,post,approval,claim}=fixture();t.after(()=>store.close());
  for(const patch of [{approved:false},{publicPreview:false},{original:"wrong"},{actionId:"missing"}])
    assert.throws(()=>post("/deliveries",{...approval,...patch}));
  const {job,key,step}=claim();
  assert.throws(claim);
  assert.throws(()=>store.deliveryEvent(job.id,"a".repeat(48),{phase:"submitted"}));
  assert.throws(()=>step("ready"));
  assert.throws(()=>step("verifying",{html}));
  assert.equal(step("submitted").phase,"submitted");
  assert.equal(step("submitted").phase,"submitted");
  assert.ok(!JSON.stringify(store.dispatch("GET",path)).includes(key));
  assert.ok(!JSON.stringify(store.snapshot()).includes(key));
});

test("a job survives meeting end and snapshot reload, reveals only verified links and revokes permanently",t=>{
  const {store,post,claim}=fixture();t.after(()=>store.close());
  const {job,key,step}=claim();
  step("submitted");step("running");
  post("/end");
  step("retrieving");step("testing");step("publishing");
  assert.throws(()=>step("verifying",{html:"bad"}));
  const link=step("verifying",{html}).path!;
  assert.equal(step("verifying",{html}).path,link);
  assert.ok(!JSON.stringify(store.dispatch("GET","/api/sales")).includes(link));
  const copy=Sales.fromSnapshot(store.snapshot());t.after(()=>copy.close());
  const ready=()=>copy.deliveryEvent(job.id,key,{phase:"ready"});
  assert.equal(ready().path,link);
  const meeting=copy.dispatch("GET",path) as Meeting;
  assert.equal(meeting.deliveries![0].path,link);
  assert.equal(copy.demoHtml(link.slice(3)),html);
  const route=path+"/deliveries/"+job.id+"/revoke";
  assert.throws(()=>copy.dispatch("POST",route,{confirm:"wrong"}));
  copy.dispatch("POST",route,{confirm:job.id});
  assert.equal(copy.demoHtml(link.slice(3)),undefined);
  assert.throws(ready);
});

test("failed verification and meeting deletion both remove the candidate URL",t=>{
  const {store,claim,post}=fixture();t.after(()=>store.close());
  const {step}=claim();
  for(const phase of ["submitted","running","retrieving","testing","publishing"])step(phase);
  const token=step("verifying",{html}).path!.slice(3);
  assert.equal(store.demoHtml(token),html);
  step("failed",{reason:"verify"});
  assert.throws(()=>step("ready"));
  assert.equal(store.demoHtml(token),undefined);
  post("/end");post("/delete",{confirm:"test"});
  assert.equal(store.snapshot().deliveries.length,0);
});

test("a withdrawn proposal immediately removes its link and stops late updates",t=>{
  const {store,claim,post}=fixture();t.after(()=>store.close());
  const {step}=claim();
  for(const phase of ["submitted","running","retrieving","testing","publishing"])step(phase);
  const token=step("verifying",{html}).path!.slice(3);
  step("ready");
  const after=post("/turns",{id:"b",text:"Drop that."}) as Meeting;
  assert.equal(after.deliveries![0].phase,"revoked");
  assert.equal(after.deliveries![0].path,undefined);
  assert.equal(store.demoHtml(token),undefined);
  assert.throws(()=>step("ready"));
});

test("only a verified version receives private notes, duplicate callbacks preserve them",t=>{
  const {store,claim}=fixture();t.after(()=>store.close());
  const {step}=claim();
  const presenter={say:"Choose a supplier together.",steps:["Pick one offer.","Click Shortlist.","Check the count."],ask:"Who approves?"};
  const current=()=> (store.dispatch("GET",path) as Meeting).deliveries![0];
  for(const phase of ["submitted","running","retrieving","testing","publishing","verifying"])step(phase,{html,presenter});
  assert.equal(current().presenter,undefined);
  step("ready",{presenter:{...presenter,ignored:"extra"}});
  step("ready",{presenter:{...presenter,say:"Changed!"}});
  assert.deepEqual(current().presenter,presenter);
  const copy=Sales.fromSnapshot(store.snapshot());t.after(()=>copy.close());
  assert.deepEqual((copy.dispatch("GET",path) as Meeting).deliveries![0].presenter,presenter);
  assert.equal(copy.demoHtml(current().path!.slice(3)),html);
});

test("unusable notes fall back to the approved version without leaking markup",t=>{
  const {store,post,approval}=fixture();t.after(()=>store.close());
  const brief="Website MVP\n\nSample\n\nAcceptance checks\nChoose a room. Check the price. Confirm your dates.\n\nOther instructions";
  const {job,key}=post("/deliveries",{...approval,brief}) as {job:Delivery;key:string};
  for(const phase of ["submitted","running","retrieving","testing","publishing","verifying","ready"])
    store.deliveryEvent(job.id,key,{phase,html,presenter:{say:"<script>bad</script>",steps:["a","b","c"],ask:"Why?"}});
  const guide=(store.dispatch("GET",path) as Meeting).deliveries![0].presenter!;
  assert.ok(guide.fromBrief);
  assert.deepEqual(guide.steps,["Start with the goal — Sample","Choose a room.","Check the price.","Confirm your dates."]);
  assert.match(guide.say,/visitor/);
  assert.doesNotMatch(JSON.stringify(guide),/script|Other instructions/);
});
