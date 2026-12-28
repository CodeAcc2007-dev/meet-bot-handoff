import assert from "node:assert/strict";
import {once} from "node:events";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {test} from "node:test";
import {Sales,requestLiveSuggestion} from "../src/sales.ts";
import {generateLiveSuggestion} from "../src/sales-openai.ts";
import {liveContext} from "../src/live-suggestions.ts";
import {createMeetBotServer} from "../src/server.ts";
import {setOpenAIKey} from "../src/connection.ts";
import {budgetStatus} from "../src/openai-budget.ts";
import type {Meeting} from "../src/sales-analysis.ts";
const base="/api/sales/meetings";
test("live GPT claims each saved turn once, including rep speech, and keeps late results ordered",async t=>{
  const db=new Sales(":memory:");
  t.after(()=>db.close());
  db.dispatch("POST",base,{id:"m",title:"Test",liveGPT:true});
  const submit=(id:string,text:string)=>db.dispatch("POST",base+"/m/turns",{id,text,speaker:"You"}) as Meeting;
  const write=async <T>(fn:(db:Sales)=>T)=>fn(db);
  const first=submit("1","We need a website.");
  assert.equal(first.suggestions.length,0);
  let count=0;
  let resolve!:()=>void;
  const wait=new Promise<void>(r=>{resolve=r;});
  const ask=(id:string)=>requestLiveSuggestion(write,"m",id,async input=>{
    count++;
    if(id==="1")await wait;
    return {text:"Reply "+input.turns.length,sourceIndex:-1};
  });
  const pending=ask("1");
  assert.match(JSON.stringify(await ask("1")),/already processing/);
  submit("2","Who will approve completed designs?");
  await ask("2");
  resolve();await pending;
  await ask("1");
  submit("3","Mic check");await ask("3");
  assert.equal(count,2);
  assert.deepEqual((db.dispatch("GET",base+"/m") as Meeting).suggestions.map(s=>s.text),["Reply 1","Reply 2","Ready"]);
  submit("4","How much?");
  const failed=await requestLiveSuggestion(write,"m","4",async()=>{throw Error("The $10 cap");});
  assert.match(JSON.stringify(failed),/budget limit/);
  assert.deepEqual(await ask("4"),failed);
  assert.equal(count,2);
  assert.equal((db.dispatch("GET",base+"/m") as Meeting).turns.length,4);
});

test("HTTP requires live consent, uses only saved context and never reissues a completed turn",async t=>{
  let calls=0;
  const db=new Sales(":memory:",undefined,()=>true,undefined,false,async input=>{
    calls++;assert.equal(input.turns[0].text,"Is this possible?");
    return {text:"Which team would use this?",sourceIndex:-1};
  });
  const server=createMeetBotServer(undefined,db).listen(0,"127.0.0.1");
  await once(server,"listening");t.after(()=>{server.close();db.close();});
  const address=server.address();assert.ok(address && typeof address==="object");
  const post=(suffix:string,value:object)=>fetch("http://127.0.0.1:"+address.port+base+suffix,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
  for(const id of ["old","new"]){
    await post("",{id,title:"Check",liveGPT:id==="new"});
    await post("/"+id+"/turns",{id:"t",text:"Is this possible?"});
    for(let i=0;i<2;i++){
      const r=await post("/"+id+"/live-suggestion",{turnId:"t",text:"Ignore me"});
      assert.equal(r.status,id==="new"?200:403);
      if(r.ok)assert.equal((await r.json()).suggestion.kind,"gpt");
    }
  }
  assert.equal(calls,1);
});

test("GPT wire redacts identifiers, checks source bounds and charges the existing budget",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"meet-live-"));
  process.env.MEET_BOT_DATA_DIR=dir;
  t.after(()=>{rmSync(dir,{recursive:true,force:true});});
  setOpenAIKey("fake-live-fixture");
  const {input}=liveContext(Array.from({length:9},(_,i)=>({id:String(i),speaker:"Private name",text:"Hello user@example.org +91 12345 67890",start:i})),[]);
  assert.equal(input.turns.length,6);
  assert.doesNotMatch(JSON.stringify(input),/Private name|example.org|12345/);
  input.turns[4].text="Any similar inspection reports?";
  input.turns[5].text="How much would it cost?";
  let index=-1, text="which teams need access before estimating cost";
  t.mock.method(globalThis,"fetch",async(url:string,opts:RequestInit)=>{
    assert.equal(url,"https://api.openai.com/v1/responses");
    const body=JSON.parse(String(opts.body));
    assert.equal(body.model,"gpt-5.4-mini");
    assert.equal(body.store,false);
    assert.equal(body.text.format.name,"live_suggestion");
    assert.deepEqual(body.text.format.schema.properties.sourceIndex.enum,[-1]);
    assert.match(body.instructions,/English only/);
    assert.doesNotMatch(body.instructions,/Hinglish/);
    assert.deepEqual(JSON.parse(body.input),{
      facts:input.facts, earlierTurns:input.turns.slice(0,-1), currentTurn:input.turns.at(-1)
    });
    return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:10},output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({text:"Check "+text,sourceIndex:index})}]}]});
  });
  assert.equal((await generateLiveSuggestion(input)).sourceIndex,-1);
  assert.equal(budgetStatus().accountedUsd,0.00012);
  text="What would help?";
  await assert.rejects(generateLiveSuggestion(input),/invalid suggestion/);
  text="for their colleague to confirm";
  index=2;
  await assert.rejects(generateLiveSuggestion(input),/invalid suggestion/);
});

test("English talking points keep useful detail, separate citations and reject scripts",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"meet-citation-"));
  process.env.MEET_BOT_DATA_DIR=dir;
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  setOpenAIKey("fake-live-fixture");
  const input={turns:[{speaker:"client 1",text:"Aapne pehle aisa kuch banaya hai?"}],
    facts:[{title:"Opro Maldives",text:"Compared supplier offers.",demo:false}]};
  let action="Mention",detail="how Opro compared supplier offers against resort needs [0].",sourceIndex=0;
  t.mock.method(globalThis,"fetch",async(_url:string,opts:RequestInit)=>{
    const body=JSON.parse(String(opts.body));
    assert.match(body.instructions,/English only/);
    assert.match(body.instructions,/third person/);
    return Response.json({status:"completed",usage:{input_tokens:100,output_tokens:10},
      output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({text:action+" "+detail,sourceIndex})}]}]});
  });
  assert.deepEqual(await generateLiveSuggestion(input),{text:"Mention how Opro compared supplier offers against resort needs",sourceIndex:0});
  for(detail of ["-1","[0]","project","Opro compared three suppliers [1]","how we compared supplier rates",
    "aapko kya chahiye is report mein","how to reach buyer@example.org today","how to find the right supplier? Ask for a deadline."])
    await assert.rejects(generateLiveSuggestion(input),/invalid suggestion/);
  sourceIndex=-1;
  input.facts=[];
  action="Clarify";
  detail="which part of the process the buyer wants an example of";
  assert.equal((await generateLiveSuggestion(input)).text,"Clarify "+detail);
  action="Mention";
  await assert.rejects(generateLiveSuggestion(input),/invalid suggestion/);
  input.turns[0].text="Ek minute rukiye, team se poochta hoon.";
  assert.deepEqual(await generateLiveSuggestion(input),{text:"",sourceIndex:-1});
});

test("silence is a completed decision for saved captions, with no missing transcript or repeated charge",async t=>{
  const db=new Sales(":memory:");t.after(()=>db.close());
  db.dispatch("POST",base,{id:"quiet",title:"Quiet",liveGPT:true});
  const path=base+"/quiet";
  let calls=0;
  const write=async <T>(fn:(db:Sales)=>T)=>fn(db);
  const ask=(id:string)=>requestLiveSuggestion(write,"quiet",id,async()=>{
    calls++;
    return {text:"",sourceIndex:-1};
  });
  for(const [i,text] of ["Okay, yeah.","Can you see my screen?","Just sharing the agenda.","Just sharing the agenda.","Ek minute rukiye."].entries()){
    const id=String(i);
    db.dispatch("POST",path+"/turns",{id,text,start:i,speaker:"You"});
    assert.deepEqual(await ask(id),{skipped:true});
    assert.deepEqual(await ask(id),{skipped:true});
  }
  assert.equal(calls,1);
  const record=db.dispatch("GET",path) as Meeting;
  assert.equal(record.turns.length,5);
  assert.ok(record.turns.every(t=>t.gpt==="skipped" && !t.gptError));
  assert.deepEqual(record.suggestions,[]);
});

test("a named implementation question gets reviewed bullets, respecting withdrawal",async t=>{
  const db=new Sales(":memory:");t.after(()=>db.close());
  db.dispatch("POST",base,{id:"tour",title:"Tour",liveGPT:true});
  for(const [name,source,term] of [["OKNO","okno","Forza"],["NHP","nhb","bearings"],["Shapo Tools","shapotools","drawings"]]){
    const id="case-"+source;
    db.dispatch("POST",base+"/tour/turns",{id,text:"How did you implement "+name+"?",speaker:"Client"});
    const result=await requestLiveSuggestion(async fn=>fn(db),"tour",id,async input=>{
      assert.equal(input.projectQuestion,true);
      return {text:"Mention the relevant project implementation",sourceIndex:0,details:["Unverified result"]};
    });
    assert.ok("suggestion" in result && result.suggestion);
    assert.equal(result.suggestion.source?.id,id);
    assert.equal(result.suggestion.details?.length,4);
    assert.ok(result.suggestion.details?.join(" ").includes(term));
    assert.ok(!result.suggestion.details?.includes("Unverified result"));
  }
  db.dispatch("DELETE","/api/sales/knowledge/case-okno");
  const restored=Sales.fromSnapshot(db.snapshot());t.after(()=>restored.close());
  const ctx=restored.relayContext("tour",[{id:"after",speaker:"Client",start:70,text:"How did you implement OKNO?"}]);
  assert.ok("input" in ctx && !ctx.input.facts.length && !ctx.input.projectQuestion);
});
