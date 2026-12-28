import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,writeFileSync,rmSync,mkdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {localChats} from "../src/local-chats.ts";
import type {Meeting} from "../src/sales-analysis.ts";
import {artwork,studioRequest,diagramFlow} from "../src/studio.ts";
import {filmPrompt,readFilm} from "../connector/film.mjs";
import {slideFrame} from "../src/slides.ts";

test("a local recap links only its verified preview and exact thread",t=>{
  const root=mkdtempSync(join(tmpdir(),"meetbot-recap-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const path="/p/"+"1".repeat(48),thread="01234567-1234-1234-1234-123456789abc";
  const owner=JSON.stringify(["http://127.0.0.1:4174","alphacode"]);
  const key=createHash("sha256").update(JSON.stringify([owner,"call","revision:old"])).digest("hex");
  mkdirSync(join(root,key));
  const m={id:"call",deliveries:[{actionId:"",revisionOf:"old",phase:"ready",path}]} as unknown as Meeting;
  for(const candidate of [{path:"/wrong",thread},{path,thread:"javascript:alert(1)"},{path,thread}]){
    writeFileSync(join(root,key,"status.json"),JSON.stringify({phase:"ready",...candidate}));
    localChats(m,root);
    assert.equal(Reflect.get(m.deliveries![0],"thread"),candidate.path===path && candidate.thread===thread?thread:undefined);
  }
  localChats({id:"empty"} as Meeting,root);
});

test("historical decks retain read compatibility",()=>{
  const scene={visual:"qualify",heading:"Sales checks",emphasis:"the request",caption:"A rep reviews the draft.",label:"Team size",value:"15 seats",other:"discard"};
  for(const seconds of [15,30,40]){
    const n=seconds/5,scenes=Array(n).fill(scene);
    const saved=artwork({seconds,scenes});
    assert.ok(saved.scenes && saved.scenes.length===n && !("other" in saved.scenes[0]));
    assert.throws(()=>artwork({seconds,scenes:scenes.slice(1)}));
    for(const bad of [{visual:"alien"},{value:"<script>"},{caption:"a".repeat(100)}])
      assert.throws(()=>artwork({seconds,scenes:[{...scene,...bad},...scenes.slice(1)]}));
  }
});
test("all new prompts request complete original code, only movie references survive projection",()=>{
  for(const request of ["15 second sales workflow","Show lunar tides","Explain a gearbox without text"]){
    const prompt=filmPrompt(request);
    assert.match(prompt,/function draw/);
    assert.ok(prompt.includes(request));
    assert.doesNotMatch(prompt,/visual chooses|scenes:|qualify|intake/);
  }
  const meta={title:"A gear pair",body:"Turns in opposite directions.",note:"Which ratio?",seconds:15};
  const source="function draw(ctx,t,duration){ctx.rotate(t);}";
  const fence="`".repeat(3);
  const reply=fence+"json\n"+JSON.stringify(meta)+"\n"+fence+"\n"+fence+"js\n"+source+"\n"+fence;
  assert.equal(readFilm(reply).code,source);
  assert.throws(()=>readFilm(JSON.stringify({...meta,steps:["Enter","Review","Book"]})));
  assert.throws(()=>readFilm(reply.replace(source,"alert(1)")));
  const video="/films/"+"d".repeat(48)+".mp4";
  assert.deepEqual(artwork({seconds:15,video,code:source}),{seconds:15,video});
  for(const bad of ["https://example.org/film","/films/../private","blob:hello",video+"?bad"])
    assert.throws(()=>artwork({seconds:15,video:bad}));
});
test("hosted visitors and unapproved local requests cannot use the account",async()=>{
  await assert.rejects(studioRequest({kind:"motion",approved:true,request:"Sales workflow"},true,false),/local Meet Bot/);
  await assert.rejects(studioRequest({kind:"motion",request:"Sales workflow"},false,true),/Review/);
  await assert.rejects(studioRequest({ticket:"missing"},false,true),/expired/);
});
test("architecture slides project all stages and omit presenter notes",()=>{
  const flow=diagramFlow(["Capture","Recommend","Review","Book"].map(name=>({name,detail:"Next action"})));
  const frame=slideFrame({id:"demo",layout:"detail",title:"Buyer journey",body:"Review the quote.",note:"Private notes",flow});
  assert.equal(frame.background,"F6F8FB");
  for(const step of flow)assert.ok(frame.blocks.some(block=>block.text===step.name));
  assert.ok(!JSON.stringify(frame).includes("Private notes"));
  assert.throws(()=>diagramFlow(flow.slice(1)));
});
