import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import { WebSocket, WebSocketServer } from "ws";
import { createMeetBotServer } from "../src/server.ts";
import { speechEndpoint,type ConnectSpeech } from "../src/transcription.ts";

const extensionOrigin = "chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

async function listen(connectSpeech: ConnectSpeech) {
  const server = createMeetBotServer(connectSpeech);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address === "object");
  return { server, url: `ws://127.0.0.1:${address.port}/api/transcription` };
}

const waitOptions = () => ({ signal: AbortSignal.timeout(2_000) });

function pipeMessages(socket: WebSocket) {
  const queue: unknown[] = [];
  socket.on("message", (data) => queue.push(JSON.parse(data.toString())));
  return async () => {
    if (!queue.length) await once(socket, "message", waitOptions());
    return queue.shift();
  };
}

test("forwards PCM, assembles provider results and ends the upstream session when the tab stops", async () => {
  const fake = new WebSocketServer({ host: "127.0.0.1", port: 0 });
  await once(fake, "listening", waitOptions());
  const address = fake.address();
  assert(address && typeof address === "object");
  const { server, url } = await listen(() => new WebSocket(`ws://127.0.0.1:${address.port}`));
  const incoming = once(fake, "connection", waitOptions());
  const browser = new WebSocket(url, { origin: extensionOrigin });
  const nextEvent = pipeMessages(browser);
  try {
    const [provider] = await incoming as [WebSocket];
    assert.deepEqual(await nextEvent(), { type: "ready" });

    const audio = Buffer.from([1, 2, 3, 4]);
    const input = once(provider, "message", waitOptions());
    browser.send(audio);
    const [bytes, binary] = await input;
    assert.equal(binary, true);
    assert.deepEqual(bytes, audio);

    const frame = Buffer.alloc(3200);
    // Both runs contain eight seconds of samples. Only the second is audible.
    for (let i = 0; i < 80; i++) browser.send(frame);
    frame.fill(0x30);
    for (let i = 0; i < 80; i++) browser.send(frame);
    assert.deepEqual(await nextEvent(), { type: "health", text: "Audio is coming in, but transcription is delayed." });

    const result = (text: string, extra: object = {}) =>
      provider.send(JSON.stringify({ type: "Results", channel: { alternatives: [{ transcript: text }] }, ...extra }));
    result("Have you built");
    assert.deepEqual(await nextEvent(), { type: "health", text: "" });
    assert.deepEqual(await nextEvent(), { type: "interim", text: "Have you built" });

    result("Have you built", { is_final: true, start: 0, duration: 1 });
    result("an approval workflow?", { is_final: true, speech_final: true, start: 1, duration: 1.5 });
    assert.deepEqual(await nextEvent(), { type: "turn", text: "Have you built an approval workflow?", start: 0 });

    result("an approval workflow?", { is_final: true, speech_final: true, start: 1, duration: 1.5 });
    provider.send(JSON.stringify({ type: "Results", is_final: true, start: 2.5, duration: 2, channel: {
      alternatives: [{ transcript: "How many employees?", words: [{ start: 2.9, end: 4 }] }],
    } }));
    provider.send(JSON.stringify({ type: "UtteranceEnd", last_word_end: 4 }));
    assert.deepEqual(await nextEvent(), { type: "turn", text: "How many employees?", start: 2.9 });

    const stopped = once(provider, "close", waitOptions());
    const finalize = once(provider, "message", waitOptions());
    browser.send(JSON.stringify({ type: "finish" }));
    const [message] = await finalize;
    assert.equal(JSON.parse(message.toString()).type, "Finalize");
    result("One last thing.", { is_final: true, from_finalize: true, start: 5, duration: 1 });
    assert.deepEqual(await nextEvent(), { type: "turn", text: "One last thing.", start: 5 });
    assert.deepEqual(await nextEvent(), { type: "finished" });
    await stopped;
  } finally {
    browser.terminate();
    for (const peer of fake.clients) peer.terminate();
    fake.close();
    server.close();
  }
});

test("reports a missing API key without a provider connection", async () => {
  const { server, url } = await listen(() => undefined);
  const browser = new WebSocket(url, { origin: extensionOrigin });
  try {
    const event = await pipeMessages(browser)();
    assert.match(JSON.stringify(event), /DEEPGRAM_API_KEY/);
  } finally {
    browser.terminate();
    server.close();
  }
});

test("an ordinary web page cannot open the audio relay", async () => {
  const { server, url } = await listen(() => {
    assert.fail("This origin must not reach the provider");
  });
  const browser = new WebSocket(url, { origin: "https://example.test" });
  try {
    const [response] = await once(browser, "unexpected-response", waitOptions()).then(([, response]) => [response]);
    assert.equal(response.statusCode, 403);
    response.resume();
  } finally {
    browser.on("error", () => {});
    browser.terminate();
    server.close();
  }
});

test("overlapping mic and tab segments, boundaries and finish acknowledgements are independent",async t=>{
  const {createServer}=await import("node:http");
  const {attachTranscription}=await import("../src/transcription.ts");
  const params=speechEndpoint(2,"hi").searchParams;
  assert.equal(params.get("language"),"hi");
  assert.equal(params.get("multichannel"),"true");
  assert.ok(params.getAll("keyterm").includes("RFQ"));
  assert.equal(speechEndpoint().searchParams.get("channels"),"1");
  const fake=new WebSocketServer({host:"127.0.0.1",port:0});
  await once(fake,"listening",waitOptions());
  const addr=fake.address();
  assert(addr && typeof addr==="object");
  const server=createServer();
  attachTranscription(server,(channels,language)=>{
    assert.equal(channels,2);
    assert.equal(language,"hi");
    return new WebSocket("ws://127.0.0.1:"+addr.port);
  },async()=>({channels:2,language:"hi"}));
  server.listen(0,"127.0.0.1");
  await once(server,"listening",waitOptions());
  const local=server.address();
  assert(local && typeof local==="object");
  const incoming=once(fake,"connection",waitOptions());
  const client=new WebSocket("ws://127.0.0.1:"+local.port);
  t.after(()=>{client.terminate();server.close();fake.close();});
  const next=pipeMessages(client);
  const [provider]=await incoming as [WebSocket];
  assert.deepEqual(await next(),{type:"ready"});
  const input=once(provider,"message",waitOptions());
  client.send(Buffer.alloc(6400));
  assert.equal((await input)[0].length,6400);
  const send=(index:number,text:string,start=0,final=false)=>provider.send(JSON.stringify({
    type:"Results",channel_index:[index,2],channel:{alternatives:[{transcript:text}]},
    start,duration:1,is_final:true,from_finalize:final
  }));
  send(0,"Quote");
  send(1,"Let me check");
  send(2,"Invalid");
  provider.send(JSON.stringify({type:"UtteranceEnd",channel:[1,2],last_word_end:1}));
  assert.deepEqual(await next(),{type:"turn",speaker:"You",text:"Let me check",start:0,phrases:[{offset:0,start:0,end:1}]});
  provider.send(JSON.stringify({type:"Results",channel_index:[1,2],is_final:true,speech_final:true,
    start:1,duration:2,channel:{alternatives:[{transcript:"Okay. Which days?",words:[
      {start:1,end:1.4},{start:2,end:2.3},{start:2.3,end:2.8}]}]}}));
  assert.deepEqual(await next(),{type:"turn",speaker:"You",text:"Okay. Which days?",start:1,
    phrases:[{offset:0,start:1,end:1.4},{offset:6,start:2,end:2.8}]});
  const finish=once(provider,"message",waitOptions());
  client.send('{"type":"finish"}');
  await finish;
  send(1,"Yes",3,true);
  send(0,"including freight",1,true);
  assert.deepEqual(await next(),{type:"turn",speaker:"Meet participants",text:"Quote including freight",start:0,phrases:[{offset:0,start:0,end:1},{offset:6,start:1,end:2}]});
  assert.deepEqual(await next(),{type:"turn",speaker:"You",text:"Yes",start:3,phrases:[{offset:0,start:3,end:4}]});
  assert.deepEqual(await next(),{type:"finished"});
});

test("one fast bilingual profile with vocabulary hints for both tab-only and simultaneous speech",()=>{
  for(const channels of [1,2] as const){
    const params=speechEndpoint(channels).searchParams;
    assert.deepEqual(params.getAll("language"),["hi"]);
    assert.equal(params.get("model"),"nova-3");
    assert.equal(params.get("endpointing"),"200");
    assert.equal(params.get("multichannel"),channels===2?"true":null);
    assert.ok(params.getAll("keyterm").includes("कोटेशन"));
    assert.ok(params.getAll("keyterm").includes("RFQ"));
  }
  assert.equal(speechEndpoint(1,"en").searchParams.get("language"),"en");
});

test("a dropped speech connection preserves long finalized text and flags uncertain words without rewriting them",async t=>{
  const fake=new WebSocketServer({host:"127.0.0.1",port:0});
  await once(fake,"listening",waitOptions());
  const address=fake.address();
  assert(address && typeof address==="object");
  const {server,url}=await listen(()=>new WebSocket("ws://127.0.0.1:"+address.port));
  const incoming=once(fake,"connection",waitOptions());
  const browser=new WebSocket(url,{origin:extensionOrigin});
  const next=pipeMessages(browser);
  t.after(()=>{browser.terminate();server.close();fake.close();});
  const [provider]=await incoming as [WebSocket];
  assert.deepEqual(await next(),{type:"ready"});
  const head="x".repeat(8000);
  const tail="इसमें delivery का खर्चा भी शामिल होना चाहिए";
  provider.send(JSON.stringify({type:"Results",is_final:true,start:0,duration:4,channel:{
    alternatives:[{transcript:head+" "+tail,words:[{word:"delivery",confidence:0.65}]}]
  }}));
  provider.close();
  assert.deepEqual(await next(),{type:"turn",text:head,start:0});
  assert.deepEqual(await next(),{type:"turn",text:tail,start:0,verify:"delivery"});
  assert.match(JSON.stringify(await next()),/connection ended/);
});
