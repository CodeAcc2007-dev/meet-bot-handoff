import assert from "node:assert/strict";
import { once } from "node:events";
import { request } from "node:http";
import { after, before, test } from "node:test";
import { createMeetBotServer } from "../src/server.ts";

import { Sales } from "../src/sales.ts";

const server = createMeetBotServer(undefined, new Sales(":memory:",undefined,()=>true,undefined,false,async ({turns,facts})=>({
  text:"Which part of the process is slowing you down?",
  sourceIndex:turns[0].text.includes("employees")?-1:facts.findIndex(f=>f.title.includes("Shapotools") || f.title.includes("Workflow") || /workflow automation/i.test(f.text))
})));
let origin: string;

before(async () => {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  origin = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
});

function post(body: string, contentType = "application/json") {
  return fetch(`${origin}/api/suggestions`, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
}

test("serves the playable sample call for both extensions", async () => {
  const response = await fetch(`${origin}/fixture`);
  assert.equal(response.status, 200);
  assert.match(await response.text(), /Play sample call/);
  assert.match(response.headers.get("content-security-policy") || "", /media-src 'self'/);
  const script = await fetch(origin + "/fixture-call.js");
  assert.equal(script.status, 200);
  assert.match(await (await fetch(origin + "/mock-call.txt")).text(), /purchase approvals/i);
});

test("serves the call studio and exposes readiness without the API key", async () => {
  const page = await fetch(origin);
  assert.equal(page.status, 200);
  assert.match(await page.text(), /Run rehearsal/);
  const status = await fetch(`${origin}/api/status`);
  const state = await status.json();
  assert.deepEqual(Object.keys(state).sort(), ["extensionFolder", "extensionVersion", "transcriptionConfigured"]);
});

test("sample audio supports browser playback and byte-range seeking", async () => {
  const partial = await fetch(`${origin}/mock-call.wav`, { headers: { Range: "bytes=0-15" } });
  assert.equal(partial.status, 206);
  assert.match(partial.headers.get("content-range") ?? "", /^bytes 0-15\/\d+$/);
  assert.equal((await partial.arrayBuffer()).byteLength, 16);

  const full = await fetch(`${origin}/mock-call.wav`);
  assert.equal(full.status, 200);
  const total = Number(full.headers.get("content-length"));
  assert.equal((await full.arrayBuffer()).byteLength, total);

  const unsatisfiable = await fetch(`${origin}/mock-call.wav`, { headers: { Range: `bytes=${total}-` } });
  assert.equal(unsatisfiable.status, 416);
});

test("returns a sourced answer through the HTTP contract", async () => {
  const response = await post(JSON.stringify({ approved:true, question: "Does your agency offer workflow automation?" }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.kind, "answer");
  assert.equal(result.evidence[0].id, "alphacode-applied-ai");
  assert.equal(result.evidence[0].url, "https://www.alphacodeai.com/");
  assert.equal(result.evidence[0].version, 1);
  assert.equal(result.text, "Which part of the process is slowing you down?");
});

test("returns a follow-up for missing information", async () => {
  const response = await post(JSON.stringify({ approved:true, question: "How many employees do you have?" }));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.kind, "follow_up");
  assert.deepEqual(result.evidence, []);
});

test("rejects invalid JSON and unusable question values", async () => {
  for (const body of ["{", '{"question":42}', '{"question":"   "}', JSON.stringify({ approved:true, question: "x".repeat(501) })]) {
    const response = await post(body);
    assert.equal(response.status, 400);
    assert.equal(typeof (await response.json()).error, "string");
  }
});

test("rejects oversized bodies and still serves the next request", async () => {
  const oversized = await post(JSON.stringify({ approved:true, question: "x".repeat(4100) }));
  assert.equal(oversized.status, 413);
  await oversized.json();
  const response = await post(JSON.stringify({ approved:true, question: "Have you built an approval workflow?" }));
  assert.equal(response.status, 200);
  const result=await response.json();
  assert.equal(result.kind, "answer");
  assert.equal(result.evidence[0].id,"alphacode-shapotools");
});

test("rejects unsupported methods and media types", async () => {
  const method = await fetch(`${origin}/api/suggestions`);
  assert.equal(method.status, 405);
  assert.equal(method.headers.get("allow"), "POST");
  await method.json();
  const mediaType = await post("question=sample", "text/plain");
  assert.equal(mediaType.status, 415);
  await mediaType.json();
});

test("rejects requests addressed to a non-loopback host", async () => {
  const status = await new Promise<number | undefined>((resolve, reject) => {
    const connection = request(origin, { headers: { Host: "example.test" } }, (response) => {
      response.resume();
      response.on("end", () => resolve(response.statusCode));
    });
    connection.on("error", reject);
    connection.end();
  });
  assert.equal(status, 403);
});

test("a live lookup stores the answer separately from speech, excluding the private question",async()=>{
  const url=origin+"/api/sales/meetings";
  const saved=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({id:"search-demo",title:"Search test",liveGPT:true})});
  assert.ok(saved.ok);
  const question="Have you built a workflow for employees?";
  const answer=await (await post(JSON.stringify({approved:true,question,meetingId:"search-demo"}))).json();
  assert.match(answer.id,/^lookup:/);
  const record=await (await fetch(url+"/search-demo")).json();
  assert.equal(record.turns.length,0);
  assert.equal(record.suggestions[0].text,answer.text);
  assert.equal(record.suggestions[0].kind,"lookup");
  assert.ok(!JSON.stringify(record).includes(question));
});
