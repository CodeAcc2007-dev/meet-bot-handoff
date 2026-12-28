import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import JSZip from "jszip";
import {Sales} from "../src/sales.ts";
import {createMeetBotServer} from "../src/server.ts";
import {slideFrame,slideView} from "../src/slides.ts";
import {masterSlides} from "../src/pitch.ts";
import type {Knowledge,Meeting} from "../src/sales-analysis.ts";

function setup(){
  const store=Sales.fromSnapshot(),path="/api/sales/meetings/example";
  store.dispatch("POST","/api/sales/meetings",{title:"Private meeting title",id:"example"});
  const read=()=>store.dispatch("GET",path+"/slides") as ReturnType<typeof slideView>;
  const change=(action:string,values={})=>store.dispatch("POST",path+"/slides",{version:read().version,action,...values}) as ReturnType<typeof slideView>;
  const approve=()=>change("approve",{fingerprint:read().fingerprint});
  let count=0;
  const say=(text:string)=>store.dispatch("POST",path+"/turns",{text,id:"t"+(++count),speaker:"Customer",start:count});
  return {store,path,read,change,approve,say};
}
test("meeting slide approval, topical suggestions, withdrawal, no duplicate, stale edits and source removal",t=>{
  const {store,read,change,say}=setup();t.after(()=>store.close());
  const draft=read();
  say("We compare supplier quotes.");
  assert.deepEqual(read().slides,draft.slides);
  assert.throws(()=>change("approve",{fingerprint:"stale"}),/changed/);
  assert.equal(read().suggestion,undefined);
  const example=change("approve",{fingerprint:draft.fingerprint}).suggestion!;
  assert.equal(example.title,"Opro Maldives");
  const pick={id:example.id,signature:example.signature,after:"start"};
  say("Okay.");
  assert.equal(read().suggestion?.id,example.id);
  say("Please skip supplier quotes.");
  assert.throws(()=>change("use",pick),/changed/);
  say("Can we compare supplier quotes?");
  const deck=change("use",pick);
  assert.equal(deck.slides[1].title,"Opro Maldives");
  say("Compare some other supplier offers.");
  assert.equal(read().suggestion,undefined);
  assert.throws(()=>change("add",pick),/changed/);
  assert.throws(()=>change("later",{id:"start",version:1}),/changed/);
  const restored=Sales.fromSnapshot(store.snapshot());t.after(()=>restored.close());
  assert.equal((restored.dispatch("GET","/api/sales/meetings/example/slides") as typeof deck).slides.length,4);
  store.dispatch("DELETE","/api/sales/knowledge/case-opro");
  assert.equal(read().slides[1].invalid,true);
  assert.equal(change("remove",{id:example.id}).slides.length,3);
});
test("skip persists, custom copy is bounded, order can change without losing IDs",t=>{
  const {store,read,approve,change,say}=setup();t.after(()=>store.close());
  approve();say("We write property inspection reports");
  const example=read().suggestion!;
  assert.equal(example.title,"Proofit");
  change("skip",{id:example.id,signature:example.signature});
  say("Can you draft inspection reports?");
  assert.equal(read().suggestion,undefined);
  assert.throws(()=>change("custom",{title:"Long",body:"a".repeat(191),after:"start"}),/shorter/);
  const custom=change("custom",{title:"Pilot",body:"One trial.",after:"start"}).slides[1];
  assert.equal(change("earlier",{id:custom.id}).slides[0].title,"Pilot");
  assert.equal(change("edit",{id:custom.id,title:"Trial",body:"A sample report."}).slides[0].title,"Trial");
});
test("a reviewed project example can be suggested, a draft or an ambiguous speaker cannot",()=>{
  const k:Knowledge={id:"review:a",title:"Warehouse scheduling",url:"",body:"Warehouse scheduling for incoming truck deliveries.",
    evidence:{meetingId:"previous",projectId:"warehouse",approvedAt:"2026-12-01",approvedBy:"reviewer"}};
  const meeting={turns:[{id:"t",text:"Warehouse scheduling for incoming truck deliveries",speaker:"client",start:0}],suggestions:[],
    deck:{version:1,skipped:[],slides:[]}} as unknown as Meeting;
  assert.equal(slideView(meeting,[k]).suggestion?.title,k.title);
  assert.equal(slideView(meeting,[{...k,evidence:undefined}]).suggestion,undefined);
  assert.equal(slideView(meeting,[{...k,evidence:{...k.evidence!,needsReview:true}}]).suggestion,undefined);
  meeting.turns[0].side="unknown";
  assert.equal(slideView(meeting,[k]).suggestion,undefined);
});
test("editable PowerPoint excludes private copy, unaccepted sources and withdrawn evidence",async t=>{
  const {store,path,read,approve,change,say}=setup();
  const server=createMeetBotServer(undefined,store).listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>{server.close();store.close();});
  const address=server.address();assert(address && typeof address==="object");
  const url="http://127.0.0.1:"+address.port+path+"/slides.pptx";
  const download=(version=read().version)=>fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version})});
  const sample=await fetch(url.replace("/meetings/example",""),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({version:0})});
  const rehearsal=await JSZip.loadAsync(await sample.arrayBuffer());
  assert.match(await rehearsal.file("ppt/slides/slide3.xml")!.async("string"),/<a:tbl>/);
  assert.equal((await download()).status,409);
  say("SecretCustomerXYZ wants to compare supplier offers.");
  const example=approve().suggestion!;
  change("custom",{title:"Delivery",body:"Test with a small order.",note:"REP_ONLY_ABC",after:"workflow"});
  const xml=async()=>{
    const res=await download();
    assert.equal(res.status,200);assert.match(res.headers.get("content-type")!,/presentationml/);
    const zip=await JSZip.loadAsync(await res.arrayBuffer());
    return (await Promise.all(zip.file(/\.xml$/).map(part=>part.async("string")))).join("");
  };
  const first=await xml();
  assert.doesNotMatch(first,/<a:tbl>|Supplier A|Supplier B/);assert.match(first,/<a:t>Delivery<\/a:t>/);
  assert.doesNotMatch(first,/REP_ONLY_ABC|SecretCustomerXYZ|Private meeting title|Opro Maldives|last real example|Proofit/);
  change("use",{id:example.id,signature:example.signature,after:"start"});
  assert.equal((await download(2)).status,409);
  assert.match(await xml(),/Opro Maldives/);
  store.dispatch("DELETE","/api/sales/knowledge/case-opro");
  assert.equal((await download()).status,409);
});

test("spoken requests leave the starter and saved slides alone, and draft routes stay disabled",t=>{
  const {store,path,read,approve,change,say}=setup();t.after(()=>store.close());
  const start=read();
  for(const request of ["We need inspection reports.","Explain the tender workflow.","Make a video about Opro."]){
    say(request);
    assert.deepEqual(read().slides,start.slides);
    assert.equal(read().fingerprint,start.fingerprint);
  }
  approve();
  const saved=change("custom",{title:"Rep choice",body:"A reviewed slide.",after:"start"});
  say("Make a slide and animate the process.");
  assert.deepEqual(read().slides,saved.slides);
  assert.equal(read().version,saved.version);
  assert.throws(()=>store.dispatch("POST",path+"/slides/draft",{mode:"gpt",approved:true}),/Route not found/);
  assert.throws(()=>change("applyPlan"),/Unknown slide action/);
});

test("an explainer must be reviewed against current evidence and projects only public copy",t=>{
  const {store,read,change,approve}=setup();t.after(()=>store.close());
  const view=approve(),ref=view.references.find(o=>o.id==="case-opro")!;
  const data={after:view.slides[0].id,title:"Compare offers",body:"Compare by delivery date.",note:"Private cue",
    steps:["Receive","Compare","Decide"],reference:ref.id,signature:ref.signature};
  assert.throws(()=>change("motion",{...data,steps:["one"]}),/three moments/);
  assert.throws(()=>change("motion",{...data,signature:"old"}),/changed/);
  assert.equal(read().version,view.version);
  const result=change("motion",data);
  assert.deepEqual(result.slides[1].frame.steps,data.steps);
  assert.doesNotMatch(JSON.stringify(result.slides[1].frame),/Private cue|case-opro/);
  assert.equal(result.slides[1].reference?.id,ref.id);
});

test("pitch setup can link a new prospect without sharing any fields",t=>{
  const {store,path}=setup();t.after(()=>store.close());
  const context=()=>store.dispatch("GET",path+"/pitch-context") as {people:{person:string}[],meeting:Meeting};
  const prospect={name:"Test Name",phone:"",email:"private@example.org",company:"Example",role:"Buyer",goal:"Review orders"};
  assert.throws(()=>store.dispatch("POST",path+"/new-project",{name:"Test project",prospect:{...prospect,email:"bad"}}),/email/);
  assert.equal(context().meeting.projectId,undefined);
  store.dispatch("POST",path+"/new-project",{name:"Test project",company:"Example",prospect});
  const current=context();
  assert.ok(current.people.some(p=>p.person===prospect.name));
  assert.ok(current.meeting.projectId);
  assert.equal(current.meeting.prospectGrant,undefined);
  assert.doesNotMatch(JSON.stringify(current),/private@example|Review orders/);
});

test("overlay appends to the latest meeting deck, validates references and tolerates a repeated save",t=>{
  const {store,path,read,approve}=setup();t.after(()=>store.close());
  const endpoint=path+"/studio";
  const {references}=store.dispatch("GET",endpoint) as {references:{id:string;signature:string}[]};
  assert.equal(read().version,0);
  const source=references.find(r=>r.id==="case-opro")!;
  const slide={requestId:crypto.randomUUID(),title:"Compare offers",action:"custom",body:"Choose a supplier.",
    reference:source.id,signature:source.signature};
  const append=(body:Record<string,unknown>)=>store.dispatch("POST",endpoint,body);
  assert.throws(()=>append({...slide,action:"remove"}),/request/);
  assert.throws(()=>append({...slide,signature:"stale"}),/changed/);
  assert.equal(read().version,0);
  const initial=approve().slides;
  const saved=append({...slide,after:initial[0].id});
  assert.deepEqual(saved,{page:initial.length+1});
  const explainer={...slide,requestId:crypto.randomUUID(),action:"motion",steps:["Receive","Compare","Decide"]};
  assert.throws(()=>append({...explainer,steps:["One"]}),/three/);
  assert.deepEqual(append(explainer),{page:initial.length+2});
  assert.deepEqual(append(slide),saved);
  const result=read().slides;
  assert.deepEqual(result.map(s=>s.id),[...initial.map(s=>s.id),slide.requestId,explainer.requestId]);
  assert.deepEqual(result.at(-1)?.frame.steps,explainer.steps);
  store.dispatch("POST",path+"/end");
  assert.throws(()=>append({...slide,requestId:crypto.randomUUID()}),/ended/);
});

test("project overviews and website tours have separate, stable master entries",()=>{
  const slides=masterSlides();
  assert.equal(new Set(slides.map(s=>s.id)).size,12);
  assert.deepEqual(slides.slice(6).map(s=>[s.title,slideFrame(s).masterFilm?.asset]),[
    ["OKNO Modhomes",undefined],["OKNO website tour",7],
    ["NHB Ball & Roller",undefined],["NHB website tour",8],
    ["How we work",undefined],["Next steps",undefined]
  ]);
});
