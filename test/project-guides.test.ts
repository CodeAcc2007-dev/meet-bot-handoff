import test from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import {initialKnowledge} from "../src/sales-analysis.ts";
import {liveContext,toAdvice} from "../src/live-suggestions.ts";
import {studioReferences} from "../src/slides.ts";
import {reviewedGuide} from "../src/case-studies.ts";

const context=(text:string)=>liveContext([{text,id:"1",start:0,speaker:"Customer"}],initialKnowledge);
test("reviewed call notes, architecture and editable slides cover only the selected projects",()=>{
  const examples=[
    ["OKNO","case-okno","Forza","SQLite"],
    ["Opro Maldives","case-opro","shortlist","JSON"],
    ["Orpo RFQ","case-opro-rfq","freight and duties","PostgreSQL"],
    ["Proofit","case-proofit","PDF","blob storage"],
    ["Oh My Dog","case-ohh-my-dog","fictional","PostgreSQL"],
    ["Vivid Design Studio","case-vivid","living room","Three.js"]
  ];
  const refs=studioReferences(initialKnowledge).filter(r=>r.guide);
  assert.deepEqual(refs.map(r=>r.id).sort(),examples.map(x=>x[1]).sort());
  for(const [name,id,front,back] of examples){
    const {input,sources}=context("How did you implement "+name+"?");
    assert.equal(sources[0]?.id,id,name);
    const guide=reviewedGuide(sources[0])!;
    const fact=input.facts[0];
    assert.equal(fact.demo,["case-vivid","case-ohh-my-dog"].includes(id));
    assert.ok(fact.text.length<=430 && fact.text.includes(front) && fact.text.includes(back),fact.text);
    assert.doesNotMatch(fact.text,/github|cyberpaapi|OpenAI|Codex|Claude/i);
    const details=toAdvice("1",sources,{text:"Mention the customer example",sourceIndex:0}).details!;
    assert.ok(details.includes(guide.backend) && !details.includes(guide.visual));
    assert.ok(guide.slide.title.length<=55 && guide.slide.body.length<=190);
    if(fact.demo)assert.match(guide.slide.body,/demo/i);
  }
  assert.equal(context("How does OPRO check freight?").sources[0]?.id,"case-opro-rfq");
  for(const phrase of ["How much profit did we make?","Vivid colours","Oh my goodness","Show OKNO and Proofit"]){
    assert.equal(context(phrase).sources.length,0,phrase);
  }
});

test("upgrade, workspace and overlay respect edited and withdrawn project sources",t=>{
  const fresh=Sales.fromSnapshot();t.after(()=>fresh.close());
  const old=fresh.snapshot();
  old.migrations=old.migrations.filter(m=>m.id!=="project-demos-v1");
  old.knowledge=old.knowledge.filter(k=>!["case-vivid","case-ohh-my-dog","case-okno"].includes(k.id));
  const store=Sales.fromSnapshot(old);t.after(()=>store.close());
  const base="/api/sales",path=base+"/meetings/test/studio";
  store.dispatch("POST",base+"/meetings",{id:"test",title:"Private call"});
  const read=(url:string)=>(store.dispatch("GET",url) as {references:ReturnType<typeof studioReferences>}).references;
  assert.deepEqual(read(path),read(base+"/studio"));
  assert.equal(read(path).filter(r=>r.guide?.demo).length,2);
  assert.ok(!read(path).some(r=>r.id==="case-okno"));
  const draft=read(path).find(r=>r.id==="case-vivid")!;
  store.dispatch("POST",base+"/knowledge",{id:draft.id,title:"Updated",body:"Only the approved revision."});
  assert.ok(!read(path).some(r=>r.id===draft.id));
  assert.throws(()=>store.dispatch("POST",path,{action:"custom",requestId:crypto.randomUUID(),
    reference:draft.id,signature:draft.signature,...draft.guide!.slide}),/changed/);
  store.dispatch("DELETE",base+"/knowledge/case-ohh-my-dog");
  const next=Sales.fromSnapshot(store.snapshot());t.after(()=>next.close());
  assert.doesNotMatch(JSON.stringify(next.dispatch("GET",base+"/studio")),/Three\.js|fictional listings/);
});
