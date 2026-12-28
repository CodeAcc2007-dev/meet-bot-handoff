import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales,requestLiveSuggestion} from "../src/sales.ts";
import type {Meeting,Turn} from "../src/sales-analysis.ts";
import {generateLiveSuggestion} from "../src/sales-openai.ts";
import {setOpenAIKey} from "../src/connection.ts";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";

const contact={name:"Rita Test",phone:"+91 55555 12345",email:"rita@example.org",
  company:"Fictional Fleet",role:"Purchasing director",goal:"Cut time spent comparing bids"};
const turn:Turn={id:"one",speaker:"Uma",side:"client",text:"What should the team focus on?",start:1};
const root="/api/sales",meet=root+"/meetings",call=meet+"/live";
function setup(){
  const db=Sales.fromSnapshot();
  const post=(path:string,body:Record<string,unknown>)=>db.dispatch("POST",path,body);
  const {id}=post(root+"/portfolio",{name:"Trial",company:"",summary:"",cover:"ridge",repos:[],deployments:[],stage:"auto"}) as {id:string};
  const project=root+"/portfolio/"+id;
  post(project+"/prospect",{...contact,revision:0});
  for(const key of ["live","other"]){
    post(meet,{id:key,title:key,groupCall:true,liveGPT:true});
    post(meet+"/"+key+"/project",{projectId:id,previous:null});
  }
  const allow={fields:["role","goal"],version:0,projectId:id,revision:1,approved:true};
  return {db,id,project,post,allow};
}
function relay(db:Sales,id="live"){
  const context=db.relayContext(id,[turn]);
  assert.ok("input" in context);
  return context.input;
}

test("only individually approved business fields reach either live path, including after reload",async t=>{
  const {db,project,post,allow}=setup();t.after(()=>db.close());
  assert.doesNotMatch(JSON.stringify(db.dispatch("GET",root)),/Rita|55555|example.org|Purchasing director|Fictional Fleet|comparing bids/);
  assert.deepEqual(db.dispatch("GET",project+"/prospect"),{revision:1,contact});
  assert.equal(relay(db).background,undefined);
  post(call+"/background",allow);
  const restored=Sales.fromSnapshot(db.snapshot());t.after(()=>restored.close());
  const expected={goal:contact.goal,role:contact.role};
  assert.deepEqual(relay(restored).background,expected);
  assert.equal(relay(restored,"other").background,undefined);
  restored.dispatch("POST",call+"/turns",{...turn});
  const dir=mkdtempSync(join(tmpdir(),"prospect-"));t.after(()=>rmSync(dir,{recursive:true,force:true}));
  process.env.MEET_BOT_DATA_DIR=dir;
  setOpenAIKey("fake-fixture");
  let received;
  t.mock.method(globalThis,"fetch",async(_url:string,opts:RequestInit)=>{
    received=JSON.parse(JSON.parse(String(opts.body)).input);
    return Response.json({status:"completed",usage:{input_tokens:150,output_tokens:15},
      output:[{type:"message",content:[{type:"output_text",text:JSON.stringify({text:"Ask which comparisons take the team longest",sourceIndex:-1})}]}]});
  });
  const response=await requestLiveSuggestion(async fn=>fn(restored),"live",turn.id,generateLiveSuggestion);
  assert.ok("suggestion" in response);
  assert.deepEqual(received,{background:expected,facts:[],earlierTurns:[],currentTurn:{speaker:"client 1",text:turn.text}});
  assert.doesNotMatch(JSON.stringify(response),/Rita|55555|example.org|Purchasing director|Fictional Fleet/);
});

test("private fields, unapproved and stale selections fail closed",t=>{
  const {db,post,project,allow}=setup();t.after(()=>db.close());
  for(const changes of [{approved:false},{fields:["phone"]},{fields:["name"]},{fields:["email"]},
    {fields:["goal","goal"]},{fields:["__proto__"]},{revision:2},{projectId:"other"},{version:1}])
    assert.throws(()=>post(call+"/background",{...allow,...changes}));
  assert.equal(relay(db).background,undefined);
  for(const change of [{phone:"test"},{email:"bad"},{goal:"x".repeat(321)},{role:"x\ny"}])
    assert.throws(()=>post(project+"/prospect",{...contact,revision:1,...change}));
  post(project+"/prospect",{...contact,revision:1,goal:contact.phone,company:contact.email,role:contact.name});
  assert.deepEqual(db.dispatch("GET",project+"/background"),{available:{},revision:2});
  assert.throws(()=>post(call+"/background",{...allow,revision:2}));
});

for(const reason of ["edit","remove","stop","move","end"]){
  test("sharing stops after "+reason+" and a stale tab cannot re-enable it",t=>{
    const {db,post,project,allow,id}=setup();t.after(()=>db.close());
    post(call+"/background",allow);
    if(reason==="edit")post(project+"/prospect",{...contact,goal:"A different priority",revision:1});
    if(reason==="remove"){
      post(project+"/prospect",{remove:true,revision:1});
      assert.deepEqual(db.dispatch("GET",project+"/prospect"),{revision:2,contact:null});
      assert.doesNotMatch(JSON.stringify(db.snapshot()),/rita@example.org/);
      post(project+"/prospect",{...contact,revision:2});
    }
    if(reason==="move"){
      post(call+"/project",{previous:id,projectId:null});
      post(call+"/project",{previous:null,projectId:id});
    }
    if(reason==="stop")post(call+"/background",{...allow,version:1,fields:[],approved:false});
    if(reason==="end")post(call+"/end",{});
    assert.equal((db.dispatch("GET",call) as Meeting).prospectGrant,undefined);
    if(reason!=="end")assert.equal(relay(db).background,undefined);
    assert.throws(()=>post(call+"/background",allow));
    assert.throws(()=>post(project+"/prospect",{remove:true,revision:0}));
  });
}
