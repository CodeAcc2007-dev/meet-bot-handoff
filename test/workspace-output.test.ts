import { test } from "node:test";
import { strict as assert } from "node:assert";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { createMeetBotServer } from "../src/server.ts";
import { Sales } from "../src/sales.ts";

test("downloadable multi-page report contains the entire selected record", async t => {
  const store = new Sales(":memory:");
  store.dispatch("POST", "/api/sales/meetings", {id:"report",title:"Finance discovery"});
  store.dispatch("POST", "/api/sales/meetings", {id:"other",title:"Private neighbouring client"});
  const route="/api/sales/meetings/report";
  for (let i=0;i<55;i++) {
    store.dispatch("POST", route+"/turns", {id:String(i),text:i===54 ? "Last detail is ₹50,000 for the reviewer." : "We review each incoming request with the finance team.",speaker:"Prospect",start:i*8});
  }
  store.dispatch("POST",route+"/end");
  const server=createMeetBotServer(undefined,store).listen(0,"127.0.0.1");
  t.after(()=>server.close());
  await once(server,"listening");
  const address=server.address(); assert(address && typeof address === "object");
  const origin="http://127.0.0.1:"+address.port;
  const response=await fetch(origin+route+"/report.pdf");
  assert.equal(response.status,200);
  assert.equal(response.headers.get("Content-Type"),"application/pdf");
  assert.match(response.headers.get("Content-Disposition")!,/attachment/);
  const folder=mkdtempSync(join(tmpdir(),"meet-report-test-"));
  t.after(()=>rmSync(folder,{recursive:true,force:true}));
  const file=join(folder,"report.pdf");
  writeFileSync(file,Buffer.from(await response.arrayBuffer()));
  const body=execFileSync("pdftotext",["-layout",file,"-"],{encoding:"utf8"});
  assert.match(body,/Finance discovery/);
  assert.match(body,/7:12\s+Prospect/);
  assert.match(body,/Last detail is ₹50,000/);
  assert.doesNotMatch(body,/neighbouring client/);
  assert.match(execFileSync("pdfinfo",[file],{encoding:"utf8"}),/Pages:\s+[2-9]\d*/);
  assert.equal((await fetch(origin+route+"/report.pdf",{headers:{Origin:"https://unrelated.example"}})).status,403);
  assert.equal((await fetch(origin+"/api/sales/meetings/absent/report.pdf")).status,404);
});

test("OpenAI connection is local, redacted and remains disconnected after restart", async t => {
  const folder=mkdtempSync(join(tmpdir(),"meet-connector-test-"));
  const oldDirectory=process.env.MEET_BOT_DATA_DIR;
  process.env.MEET_BOT_DATA_DIR=folder;
  t.after(()=>{if(oldDirectory) process.env.MEET_BOT_DATA_DIR=oldDirectory; else delete process.env.MEET_BOT_DATA_DIR; rmSync(folder,{recursive:true,force:true});});
  const server=createMeetBotServer(undefined,new Sales(":memory:")).listen(0,"127.0.0.1");
  t.after(()=>server.close()); await once(server,"listening");
  const a=server.address(); assert(a && typeof a === "object");
  const origin="http://127.0.0.1:"+a.port, url=origin+"/api/connection/openai";
  const key="sk-fake-for-a-local-test";
  const body=JSON.stringify({key});
  assert.equal((await fetch(url,{method:"POST",headers:{origin:"https://invalid.example","Content-Type":"application/json"},body})).status,403);
  const saved=await fetch(url,{method:"POST",headers:{origin,"Content-Type":"application/json"},body});
  assert.deepEqual(await saved.json(),{configured:true});
  const file=join(folder,"openai-connection.json");
  assert.equal(statSync(file).mode & 0o777,0o600);
  assert.deepEqual(await (await fetch(url)).json(),{configured:true});
  assert.deepEqual(await (await fetch(url,{method:"DELETE",headers:{origin}})).json(),{configured:false});
  assert.equal(JSON.parse(readFileSync(file,"utf8")).key,null);
});
