import {once} from "node:events";
import assert from "node:assert/strict";
import {test} from "node:test";
import {WorkspaceConflictError} from "../src/cloud.ts";
import {relayAdvice} from "../src/relay-advice.ts";
import {singleUseHold} from "../src/openai-budget.ts";
import {Sales,SalesError} from "../src/sales.ts";
import type {Meeting} from "../src/sales-analysis.ts";

const base="/api/sales/meetings";
const session={meetingId:"m",offset:20,speaker:"Call audio",authorized:async()=>true};

test("a reserved request is single use and unknown usage cannot refund it",async()=>{
  const settled:unknown[]=[];
  const make=()=>singleUseHold(async usage=>{settled.push(usage);});
  const unused=make();
  assert.throws(()=>unused.take("x".repeat(32001)));
  await unused.close();
  await unused.close();
  assert.throws(()=>unused.take("{}"));
  const lost=make();
  lost.take("{}");
  assert.throws(()=>lost.take("{}"));
  await lost.close();
  const paid=make();
  paid.take("{}")({input_tokens:120,output_tokens:30});
  await paid.close();
  assert.deepEqual(settled,[null,undefined,{input_tokens:120,output_tokens:30}]);
});

test("relay displays validated advice before save, preserves queued context and never rebills through HTTP",async t=>{
  const db=Sales.fromSnapshot();
  t.after(()=>db.close());
  db.dispatch("POST",base,{id:"m",title:"Test",liveGPT:true});
  const events:unknown[]=[];
  const billed:unknown[]=[];
  const inputs:string[][]=[];
  let holds=0;
  let commit!:()=>void;
  const saved=new Promise<void>(resolve=>{commit=resolve;});
  const stream=relayAdvice(session,event=>events.push(event),{
    connect:()=>undefined, reserve:async()=>{holds++;return singleUseHold(async usage=>{billed.push(usage);});},
    generate:async(input,hold)=>{
      inputs.push(input.turns.map(t=>t.text));
      hold!.take("{}")({input_tokens:12,output_tokens:4});
      return {text:"Which step takes longest?",sourceIndex:-1};
    },
    context:async(id,turns)=>db.relayContext(id,turns),
    save:async(id,turn,result)=>{await saved;return db.finishLive(id,turn.id,result,turn.text);}
  });
  stream.speaking();stream.speaking();
  await Promise.resolve();
  assert.equal(holds,1);
  assert.equal(inputs.length,0);
  const lines=["Mic check","Supplier quotes","Which part?"];
  const ids=lines.map((text,i)=>stream.final(text,i));
  await new Promise(r=>setImmediate(r));
  assert.deepEqual(inputs,[lines.slice(0,2),lines]);
  assert.equal(events.length,3);
  assert.equal(billed.filter(x=>x===null).length,1);
  for(const [i,id] of ids.entries()){
    assert.match(id!,/^relay:/);
    const body={text:lines[i],id,speaker:session.speaker,start:session.offset+i};
    db.dispatch("POST",base+"/m/turns",body);
    db.dispatch("POST",base+"/m/turns",body);
    assert.ok(db.claimLive("m",id).cached);
  }
  assert.throws(()=>db.finishLive("m",ids[1]!,{warning:"wrong"},"Different"));
  commit();
  await stream.finish();
  const call=db.dispatch("GET",base+"/m") as Meeting;
  assert.deepEqual(call.suggestions.map(s=>s.kind),["check","gpt","gpt"]);
  assert.equal(call.turns.length,3);
  assert.equal(stream.final("after close",50),undefined);
  assert.ok(db.claimLive("m",ids[2]).cached?.suggestion);
});

test("relay stops at consent, account and ledger boundaries, including interrupted audio",async t=>{
  const db=Sales.fromSnapshot();
  t.after(()=>db.close());
  db.dispatch("POST",base,{id:"m",title:"No consent"});
  assert.throws(()=>db.relayContext("m",[{id:"t",start:0,text:"Hi",speaker:"You"}]));
  db.dispatch("POST",base,{id:"ok",title:"Test",liveGPT:true});
  let sent=0,returned=0;
  for(const mode of ["expired","budget","interim"]){
    const events:unknown[]=[];
    const stream=relayAdvice({...session,meetingId:"ok",authorized:async()=>mode!=="expired"},event=>events.push(event),{
      connect:()=>undefined, reserve:async()=>{
        if(mode==="budget")throw Error("Remaining $10 budget");
        return singleUseHold(async usage=>{assert.equal(usage,null);returned++;});
      },
      context:async(id,turns)=>db.relayContext(id,turns),
      generate:async()=>{sent++;throw Error("Should not run");},
      save:async(_id,_turn,result)=>result
    });
    stream.speaking();
    if(mode!=="interim")stream.final("What would it cost?",0);
    await stream.finish();
    assert.equal(events.length,mode==="interim"?0:1);
    if(mode==="budget")assert.match(JSON.stringify(events),/budget limit/);
  }
  assert.equal(sent,0);assert.equal(returned,2);
});

test("warm channel ignores partial text and never resubmits after an ambiguous close",async t=>{
  const {WebSocket,WebSocketServer}=await import("ws");
  const {responseChannel}=await import("../src/response-socket.ts");
  const server=new WebSocketServer({host:"127.0.0.1",port:0});
  t.after(()=>{for (const ws of server.clients)ws.terminate();server.close();});
  await once(server,"listening");
  const addr=server.address();
  assert.ok(typeof addr==="object" && addr);
  for(const complete of [true,false]){
    const connected=once(server,"connection");
    const client=new WebSocket("ws://127.0.0.1:"+addr.port);
    const channel=responseChannel(client);
    assert.equal(channel.send("{}"),undefined);
    await once(client,"open");
    const [peer]=await connected;
    const sent=once(peer,"message");
    const result=channel.send('{"store":false}');
    assert.ok(result);
    const [msg]=await sent;
    assert.deepEqual(JSON.parse(msg.toString()),{type:"response.create",store:false});
    peer.send(JSON.stringify({type:"response.output_text.delta",delta:"unverified"}));
    if(complete){
      peer.send(JSON.stringify({type:"response.completed",response:{status:"completed"}}));
      assert.deepEqual(await result,{status:"completed"});
    } else {
      peer.close();
      await assert.rejects(result,/closed/);
    }
    assert.throws(()=>channel.send("{}"),/already submitted/);
    channel.close();
  }
});

test("group relay warms without speech, preserves roles, rejects replay and bills once per finalized caption",async t=>{
  const {WebSocket,WebSocketServer}=await import("ws");
  const {bindCaptions}=await import("../src/transcription.ts");
  const db=Sales.fromSnapshot();
  const server=new WebSocketServer({host:"127.0.0.1",port:0});
  t.after(()=>{db.close();for(const socket of server.clients)socket.terminate();server.close();});
  await once(server,"listening");
  const address=server.address();
  assert.ok(address && typeof address==="object");
  db.dispatch("POST",base,{id:"m",title:"Six speakers",liveGPT:true,groupCall:true});
  const inputs:string[][]=[];
  let holds=0;
  server.on("connection",peer=>bindCaptions(peer,session,(identity,send)=>relayAdvice(identity,send,{
    connect:()=>undefined,
    reserve:async()=>{holds++;return singleUseHold(async()=>{});},
    context:async(id,recent)=>db.relayContext(id,recent),
    generate:async(input,hold)=>{
      inputs.push(input.turns.map(t=>t.speaker));
      hold!.take("{}")({input_tokens:15,output_tokens:6});
      return {text:"What matters most?",sourceIndex:-1};
    },
    save:async(id,turn,result)=>db.finishLive(id,turn.id,result,turn.text)
  })));
  const socket=new WebSocket("ws://127.0.0.1:"+address.port);
  const receive=async()=>JSON.parse(String((await once(socket,"message",{signal:AbortSignal.timeout(3000)}))[0]));
  const {prefix}=await receive();
  socket.send('{"type":"speaking"}');
  socket.send('{"type":"ping"}');
  assert.equal((await receive()).type,"pong");
  assert.equal(holds,1);
  assert.equal(inputs.length,0);
  for(const [i,speaker] of ["Maya","Ravi","Una","Lin","Jo","Cam"].entries()){
    const turn={id:prefix+crypto.randomUUID(),text:"Review option "+i,start:i,speaker,side:i<3?"agency":"client"};
    db.dispatch("POST",base+"/m/turns",turn);
    const packet=JSON.stringify({type:"caption",...turn});
    socket.send(packet);
    socket.send(packet);
    const cue=await receive();
    assert.equal(cue.turnId,turn.id);
    assert.equal(cue.suggestion.text,"What matters most?");
    assert.ok("cached" in db.claimLive("m",turn.id));
  }
  assert.deepEqual(inputs.at(-1),["agency 1","agency 2","agency 3","client 4","client 5","client 6"]);
  assert.equal(inputs.length,6);
  assert.equal(holds,6);
  const closed=once(socket,"close");
  socket.send(JSON.stringify({type:"caption",id:"relay:wrong",speaker:"Lin",start:1,side:"client",text:"Untrusted"}));
  assert.equal((await closed)[0],1008);
  assert.equal(holds,6);
});

test("six interrupted replies tolerate a late transcript and keep billing and saves separate",async()=>{
  let ledger=0,archive=0,requests=0,settlements=0,collisions=0;
  const tick=()=>new Promise<void>(resolve=>setImmediate(resolve));
  const saves=new Set<string>(),events:unknown[]=[];
  let missing=6, conflicts=2;
  const relay=relayAdvice(session,e=>events.push(e),{
    connect:()=>undefined,
    reserve:async()=>{
      if(++ledger>1)collisions++;
      await tick();
      ledger--;
      return singleUseHold(async()=>{
        if(++ledger>1)collisions++;
        await tick();
        ledger--;settlements++;
      });
    },
    context:async(_id,turns)=>({input:{turns,facts:[]},sources:[]}),
    generate:async(_input,hold)=>{
      requests++;
      hold!.take("{}")({input_tokens:10,output_tokens:3});
      return {text:"Who should review it?",sourceIndex:-1};
    },
    save:async(_id,turn,result)=>{
      if(++archive>1)collisions++;
      await tick();
      archive--;
      if(turn.text==="line 0" && conflicts-- > 0)throw new WorkspaceConflictError("Concurrent update");
      if(turn.text==="last" && missing-- > 0)throw new SalesError(404,"Transcript not saved yet.");
      saves.add(turn.id);
      return result;
    }
  });
  for(let i=0;i<6;i++)relay.final(i===5?"last":"line "+i,i);
  await relay.finish();
  assert.equal(collisions,0);
  assert.equal(events.length,6);
  assert.equal(requests,6);
  assert.equal(settlements,6);
  assert.equal(saves.size,6);
});

test("a quiet relay turn releases the hold and cannot be billed on HTTP retry",async t=>{
  const db=new Sales(":memory:");t.after(()=>db.close());
  db.dispatch("POST",base,{id:"m",title:"Quiet",liveGPT:true});
  const events:unknown[]=[],charges:unknown[]=[];
  let generations=0;
  const stream=relayAdvice(session,e=>events.push(e),{
    connect:()=>undefined,
    reserve:async()=>singleUseHold(async usage=>{charges.push(usage);}),
    context:async(id,turns)=>db.relayContext(id,turns),
    generate:async()=>{generations++;throw Error("No model needed");},
    save:async(id,turn,result)=>db.finishLive(id,turn.id,result,turn.text)
  });
  const text="Okay, thank you.";
  const id=stream.final(text,1)!;
  db.dispatch("POST",base+"/m/turns",{id,text,speaker:session.speaker,start:21});
  await stream.finish();
  assert.equal(generations,0);
  assert.deepEqual(events,[{type:"cue",turnId:id,skipped:true}]);
  assert.deepEqual(charges,[null]);
  assert.deepEqual(db.claimLive("m",id).cached,{skipped:true});
});
