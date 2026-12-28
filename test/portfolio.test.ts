import {test} from "node:test";
import assert from "node:assert/strict";
import {Sales} from "../src/sales.ts";
import {WorkspaceAccount} from "../src/account.ts";
import type {IncomingMessage} from "node:http";

const base="/api/sales", path=base+"/portfolio";
const sample={name:"Review desk",company:"Sample",summary:"A review workflow",cover:"ridge",stage:"auto",repos:[],deployments:[]};
test("projects sort by meeting date with account-specific pins and survive archive restores",()=>{
  const db=Sales.fromSnapshot();
  const a=db.dispatch("POST",path,sample) as {id:string};
  const b=db.dispatch("POST",path,{...sample,name:"Studio"}) as {id:string};
  const list=(actor:string)=>(db.dispatch("GET",base,{},actor) as {portfolio:{id:string,status:string}[]}).portfolio;
  db.dispatch("POST",base+"/meetings",{id:"test",title:"Kickoff"});
  const link=base+"/meetings/test/project";
  db.dispatch("POST",link,{projectId:a.id,previous:null});
  db.dispatch("POST",base+"/meetings/test/turns",{text:"We need a purchase approval workflow.",id:"t"});
  assert.equal(list("one")[0].id,a.id);
  assert.equal(list("one")[0].status,"Planning");
  db.dispatch("POST",path+"/"+b.id+"/pin",{pinned:true},"one");
  assert.equal(list("one")[0].id,b.id);
  assert.equal(list("two")[0].id,a.id);
  assert.throws(()=>db.dispatch("POST",link,{previous:null,projectId:b.id}),/moved/);
  db.dispatch("POST",link,{previous:a.id,projectId:b.id});
  assert.equal(list("two")[0].id,b.id);
  const copy=Sales.fromSnapshot(db.snapshot());
  assert.deepEqual(copy.dispatch("GET",base,{},"one"),db.dispatch("GET",base,{},"one"));
  db.close();copy.close();
});
test("projects reject invalid links, stale edits and plaintext secrets",()=>{
  const db=Sales.fromSnapshot();
  for(const link of ["javascript:foo","https://git.example.com/owner/repo","https://a:b@github.com/owner/repo"])
    assert.throws(()=>db.dispatch("POST",path,{...sample,repos:[link]}));
  const {id}=db.dispatch("POST",path,sample) as {id:string};
  const target=path+"/"+id;
  db.dispatch("POST",target,{...sample,version:1,note:"Test update"});
  assert.throws(()=>db.dispatch("POST",target,{...sample,version:1}),/changed/);
  assert.throws(()=>db.dispatch("POST",target+"/vault",{revision:0,password:"not encrypted"}));
  const vault={revision:0,salt:Buffer.alloc(16).toString("base64"),iv:Buffer.alloc(12).toString("base64"),ciphertext:Buffer.alloc(90).toString("base64")};
  db.dispatch("POST",target+"/vault",vault);
  assert.throws(()=>db.dispatch("POST",target+"/vault",vault),/changed/);
  assert.ok(!JSON.stringify(db.dispatch("GET",base)).includes(vault.ciphertext));
  assert.deepEqual(db.dispatch("GET",target+"/vault"),{...vault,revision:1});
  db.close();
});
test("additional agency members keep their authenticated identity",async t=>{
  const prior=process.env.MEET_BOT_MEMBERS;
  t.after(()=>{if(prior===undefined)delete process.env.MEET_BOT_MEMBERS;else process.env.MEET_BOT_MEMBERS=prior;});
  process.env.MEET_BOT_MEMBERS=JSON.stringify({rep:"member-testing-pass"});
  const account=new WorkspaceAccount();
  const login=await account.login("rep","member-testing-pass","web","x");
  assert.equal(login.status,200);
  const req={headers:{cookie:account.cookie(login.token,true)}} as IncomingMessage;
  assert.equal((await account.session(req))?.session.username,"rep");
});
