import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";

const extensionFile = (name: string) => readFileSync(new URL("../extension/" + name, import.meta.url), "utf8");

test("the extension recovers lost write acknowledgements under the original account in call order", async () => {
  const account = {origin:"https://sales.example",username:"alphacode",token:"test-token"};
  let current = account;
  let offline = true;
  type Write = { owner: string; path: string; body: {id?:string}; };
  let storage: {outbox: Write[]} = {outbox:[]};
  const accepted = new Set<string>();
  const attempts: string[] = [];
  function worker() {
    const context = createContext({
      savedAccount: async () => current, accountKey: (a: typeof account) => JSON.stringify([a.origin,a.username]),
      crypto, clearTimeout: () => {}, setTimeout: () => {}, publishSync: async () => {},
      api: {storage: {local:{
        get: async () => structuredClone(storage), set: async (data:typeof storage) => {Object.assign(storage, structuredClone(data));}
      }}},
      requestWorkspace: async (a:typeof account, path:string, body:Write["body"]) => {
        assert.equal(a.origin,account.origin);
        const key = path + "/" + (body.id || "");
        attempts.push(key);
        accepted.add(key); // The server committed, but the response could get lost.
        if (offline) throw Error("Connection reset");
        return {suggestions:[],actions:[]};
      }
    });
    runInContext(extensionFile("outbox.js"), context);
    return context;
  }
  let runtime = worker();
  const session = {id:"meeting",owner:JSON.stringify([account.origin,account.username]),tabId:8};
  const queue = runInContext("queueWrite",runtime);
  await Promise.all([queue(session,"",{id:"meeting"}),queue(session,"/meeting/turns",{id:"turn"})]);
  await runInContext("drainOutbox()",runtime);
  assert.equal(storage.outbox.length,2);
  const initialAttempts = attempts.length;
  offline = false;
  current = {...account,origin:"https://other.example"};
  runtime = worker(); // Browser or service-worker restart, retaining only browser storage.
  await runInContext("finishInterruptedCalls()",runtime);
  assert.equal(storage.outbox.length,3);
  assert.equal(attempts.length,initialAttempts);
  current = account;
  await runInContext("drainOutbox()",runtime);
  assert.equal(storage.outbox.length,0);
  assert.deepEqual([...accepted],["/api/sales/meetings/meeting","/api/sales/meetings/meeting/turns/turn","/api/sales/meetings/meeting/end/"]);
  assert.ok(attempts.length > accepted.size);
});

test("caption revisions, DOM redraws and a final partial turn are sent exactly once", async () => {
  let now = 0;
  let command: (msg:{type:string,id?:string}, sender: {id:string}, reply:(v:unknown)=>void) => void;
  let tick = () => {};
  const row = {innerText:"Client\nSpeech before we started 50000 निजी चर्चा",children:[]};
  const region = {children:[row],get firstElementChild() {return this.children[0];}};
  const turns: {text:string;turnId:string}[] = [];
  const context = createContext({
    document: {querySelector:() => region}, MutationObserver: class {observe() {} disconnect() {}},
    performance:{now:() => now}, crypto,
    setInterval:(callback:()=>void) => {tick=callback;},clearInterval:() => {},
    browser:{runtime:{id:"test",onMessage:{addListener:(listener:typeof command) => {command=listener;}},
      sendMessage:async (message:{text?:string;turnId:string}) => {if (message.text) turns.push({text:message.text,turnId:message.turnId});return {ok:true};}}}
  });
  runInContext(extensionFile("captions.js"),context);
  const dispatch = (msg:{type:string,id?:string}) => new Promise(resolve => command(msg,{id:"test"},resolve));
  await dispatch({type:"meet-bot:captions-start",id:"meet"});
  row.innerText="Client\nSpeech before we started 50,000 निजी चर्चाएँ। केवल अब";
  region.children=[{...row}];
  tick();
  region.children = [];
  tick();
  const first = {innerText:"Morgan\nWe need",children:[]};
  region.children = [first];
  tick();
  first.innerText = "Morgan\nWe need an inbox";
  tick();
  now += 1800;
  tick();
  region.children = [{innerText:"Morgan\nWe need an inbox",children:[]}];
  tick();
  region.children[0].innerText += " for our sales team";
  tick();
  const block="A".repeat(8000);
  region.children.push({innerText:"Client\n"+block+" delivery",children:[]});
  await dispatch({type:"meet-bot:captions-stop"});
  assert.deepEqual(turns.map(turn => turn.text),["केवल अब","We need an inbox","for our sales team",block,"delivery"]);
  assert.equal(new Set(turns.map(turn => turn.turnId)).size,5);
});

test("a delayed GPT response never replaces the latest call suggestion",async()=>{
  const owner=JSON.stringify(["https://agency.example","fixture"]);
  const session={owner,id:"meeting",tabId:1};
  const storage:{outbox:unknown[]}={outbox:[]};
  const visible:string[]=[];
  const replies=new Map<string,(result:unknown)=>void>();
  const context=createContext({
    crypto,clearTimeout,setTimeout,accountKey:()=>owner,savedAccount:async()=>({token:"fixture"}),
    api:{storage:{local:{get:async()=>structuredClone(storage),set:async(data:object)=>Object.assign(storage,data)}}},
    publishSync:async(_:unknown,fields:{suggestion?:{text:string}})=>{if(fields.suggestion)visible.push(fields.suggestion.text);},
    requestWorkspace:async(_:unknown,path:string,body:{turnId:string})=>path.endsWith("/live-suggestion")
      ?new Promise(resolve=>replies.set(body.turnId,resolve)):{liveGPT:true,suggestions:[],actions:[]}
  });
  runInContext(extensionFile("outbox.js"),context);
  const queue=runInContext("queueWrite",context);
  for(const id of ["early","late"]){
    await queue(session,"/meeting/turns",{id});
    await runInContext("drainOutbox()",context);
  }
  for(const id of ["late","early"]){
    replies.get(id)!({suggestion:{text:id}});
    await new Promise(r=>setImmediate(r));
  }
  assert.deepEqual(visible,["late"]);
});

test("a speech relay cue beats persistence and an older reply cannot replace it",async()=>{
  const writes: {body:{id:string}}[]=[];
  const context=createContext({
    chrome:{runtime:{
      getURL:()=>"",onMessage:{addListener:()=>{}},
      sendMessage:async(message:{type:string,body:{id:string}})=>{
        if(message.type==="meet-bot:queue")writes.push(message);
        return {ok:true};
      }
    }},
    URL,crypto,setTimeout:()=>1,clearTimeout:()=>{},
    WebSocket:class {readyState=1;static OPEN=1;}
  });
  runInContext(extensionFile("offscreen.js"),context);
  const session=runInContext(`capture={relayUrl:"wss://example.org",id:"call",state:{phase:"live"}};
    openRelay(capture,{port:{}});capture`,context);
  const receive=(packet:object)=>session.socket.onmessage({data:JSON.stringify(packet)});
  for(const turnId of ["relay:first","relay:second"])
    await receive({type:"turn",turnId,text:turnId,start:1});
  assert.deepEqual(writes.map(w=>w.body.id),["relay:first","relay:second"]);
  for(const turnId of ["relay:second","relay:first"])
    await receive({type:"cue",turnId,suggestion:{text:turnId}});
  assert.equal(session.state.suggestion.text,"relay:second");
  await receive({type:"cue",turnId:"relay:second",saveError:"Check meeting"});
  assert.equal(session.state.gptStatus,"Check meeting");
  assert.equal(session.state.suggestion.text,"relay:second");
});

test("relay turns save via outbox without a second suggestion request or clearing a fast reply",async()=>{
  const storage:{outbox:unknown[]}={outbox:[]};
  const calls:string[]=[];
  const shown:object[]=[];
  const context=createContext({
    crypto,clearTimeout,setTimeout,accountKey:()=>"owner",savedAccount:async()=>({token:"fixture"}),
    api:{storage:{local:{get:async()=>structuredClone(storage),set:async(data:object)=>Object.assign(storage,data)}}},
    publishSync:async(_:unknown,fields:object)=>shown.push(fields),
    requestWorkspace:async(_:unknown,path:string)=>{
      calls.push(path);
      return {liveGPT:true,suggestions:[],actions:[{status:"proposed",id:"demo"}]};
    }
  });
  runInContext(extensionFile("outbox.js"),context);
  await runInContext('queueWrite({id:"m",owner:"owner",tabId:1},"/m/turns",{id:"relay:t"})',context);
  await runInContext("drainOutbox()",context);
  assert.deepEqual(calls,["/api/sales/meetings/m/turns"]);
  assert.deepEqual(JSON.parse(JSON.stringify(shown)),[{syncError:"",savedTurn:"relay:t",action:{status:"proposed",id:"demo"}}]);
});

test("an interrupted caption stays before a faster reply and duplicate display names remain ambiguous",async()=>{
  let now=0;
  let tick=()=>{};
  let listener:(msg:{type:string,id?:string},sender:{id:string},respond:(v:unknown)=>void)=>void;
  const region={children:[] as {innerText:string;children:unknown[]}[],get firstElementChild(){return this.children[0];}};
  const turns:{text:string;speaker:string;ambiguous?:boolean;overlap?:boolean}[]=[];
  const context=createContext({
    document:{querySelector:()=>region},MutationObserver:class {observe(){} disconnect(){}},
    performance:{now:()=>now},crypto,setInterval:(fn:()=>void)=>{tick=fn;},clearInterval:()=>{},
    browser:{runtime:{id:"test",onMessage:{addListener:(fn:typeof listener)=>{listener=fn;}},
      sendMessage:async (message:typeof turns[number])=>{if(message.text)turns.push(message);return {ok:true};}}}
  });
  runInContext(extensionFile("captions.js"),context);
  const dispatch=(type:string)=>new Promise(resolve=>listener({type,id:"g"},{id:"test"},resolve));
  await dispatch("meet-bot:captions-start");
  const row=(innerText:string)=>({innerText,children:[]});
  const first=row("Maya\nCould we build");
  region.children=[first];tick();
  now=400;region.children.push(row("Lin\nYes."));tick();
  now=1200;first.innerText+=" a portal?";tick();
  now=1800;region.children=[first];tick();
  assert.equal(turns.length,0);
  now=2600;region.children=[row("Alex\nHello"),row("alex\nHey")];tick();
  await dispatch("meet-bot:captions-stop");
  assert.deepEqual(turns.map(t=>t.text),["Could we build a portal?","Yes.","Hello","Hey"]);
  assert.equal(turns[1].overlap,true);
  assert.ok(turns.slice(2).every(t=>t.ambiguous));
  region.children=[];
  await dispatch("meet-bot:captions-start");
  const rep=row("You\nWe can start with email.");
  now=3000;region.children=[rep];tick();
  now=3300;region.children.push(row("Lin\nOnly on weekends."));tick();
  now=3800;rep.innerText+=" Which days exactly?";tick();
  await dispatch("meet-bot:captions-stop");
  assert.deepEqual(turns.slice(4).map(t=>[t.speaker,t.text]),[
    ["You","We can start with email."],["Lin","Only on weekends."],["You","Which days exactly?"]]);
});

test("paired access renews only a rejected session for the same owner and respects logout",async()=>{
  const origin="https://agency.example",username="rep";
  const old={origin,username,token:"o".repeat(43)};
  const token="n".repeat(43);
  for(const mode of ["expired","signedOut","other-owner","logout","unconfirmed"]){
    let account={...old},sessions=0,requests=0;
    const context=createContext({
      AbortSignal,URL,
      chrome:{tabs:{query:async()=>[]},storage:{local:{
        get:async()=>({account:{...account},signedOut:mode==="signedOut"}),
        set:async(entry:{account:typeof old})=>{account=entry.account;}
      }},runtime:{sendNativeMessage:async()=>{
        sessions++;
        return {token,username:mode==="other-owner"?"another":username,paired:true};
      }}},
      fetch:async (_url:string,opts:RequestInit)=>{
        requests++;
        const allowed=new Headers(opts.headers).get("authorization")==="Bearer "+token;
        return Response.json({ok:allowed},{status:allowed?200:mode==="unconfirmed"?503:401});
      }
    });
    runInContext(extensionFile("workspace.js").replaceAll("https://workspace.example.invalid",origin),context);
    const send=runInContext("requestWorkspace",context);
    const request=send({...old},mode==="logout"?"/api/auth/logout":"/api/sales/meetings",{title:"Demo"});
    if(mode==="expired"){
      assert.equal((await request).ok,true);
      assert.equal(account.token,token);
      assert.equal(requests,2);
    }else{
      await assert.rejects(request);
      assert.equal(requests,1);
      assert.notEqual(account.token,token);
    }
    assert.equal(sessions,["expired","other-owner"].includes(mode)?1:0);
  }
});

test("a blocked call cannot stall later meetings or let its own end overtake a turn",async()=>{
  const entries=[["old","/old/turns"],["old","/old/end"],["new",""],["new","/new/turns"],["new","/new/end"]];
  const storage={outbox:entries.map(([meetingId,path],key)=>({meetingId,path,key,owner:"local",body:{id:"x"}}))};
  const calls:string[]=[];
  const context=createContext({
    clearTimeout(){},setTimeout(){},savedAccount:async()=>({localTest:true}),accountKey:()=>"local",
    api:{storage:{local:{get:async()=>structuredClone(storage),set:async(data:object)=>Object.assign(storage,data)}}},
    publishSync:async()=>{},requestWorkspace:async(_:unknown,path:string)=>{
      calls.push(path);
      if(path.includes("/old/"))throw Error("Meeting ended");
      return {};
    }
  });
  runInContext(extensionFile("outbox.js"),context);
  await runInContext("drainOutbox()",context);
  assert.deepEqual(calls,["/old/turns","","/new/turns","/new/end"].map(path=>"/api/sales/meetings"+path));
  assert.deepEqual([...storage.outbox].map(e=>e.path),["/old/turns","/old/end"]);
});

test("stop during connection sends buffered and partial audio before finish, then waits for write errors",async()=>{
  const events:string[]=[];
  let release!:(value:{ok:boolean})=>void;
  const save=new Promise<{ok:boolean}>(resolve=>{release=resolve;});
  const context=createContext({
    crypto,URL,clearTimeout(){},setTimeout(){},chrome:{runtime:{getURL:()=>"",onMessage:{addListener(){}},
      async sendMessage(m:{type:string,path:string,state:{phase:string}}){
        if(m.type==="meet-bot:queue"){
          events.push(m.path);
          if(m.path==="/m/turns")return save;
        }
        return {ok:true};
      }}},
    WebSocket:class{
      readyState=1;static OPEN=1;static CLOSING=2;
      send(data:string|ArrayBuffer){events.push(typeof data==="string"?JSON.parse(data).type:String(data.byteLength));}
      close(){this.readyState=3;}
    }
  });
  runInContext(extensionFile("offscreen.js"),context);
  const session=runInContext(`capture={tabId:2,id:"m",channels:2,state:{phase:"connecting"},relayUrl:"ws://127.0.0.1:4174"};
    const port={postMessage(msg){if(msg==="flush"){this.onmessage({data:new ArrayBuffer(160)});this.onmessage({data:"flushed"});}}};
    openRelay(capture,{port});
    port.onmessage({data:new ArrayBuffer(6400)});
    finishCapture(2);finishCapture(2);capture`,context);
  const receive=(packet:object)=>session.socket.onmessage({data:JSON.stringify(packet)});
  await receive({type:"ready"});
  assert.deepEqual(events,["","6400","160","finish"]);
  const turn=receive({type:"turn",turnId:"relay:x",text:"delivery का खर्चा",speaker:"You"});
  const finished=receive({type:"finished"});
  await new Promise(r=>setImmediate(r));
  assert.equal(events.at(-1),"/m/turns");
  release({ok:false});
  await Promise.all([finished,turn]);
  assert.equal(events.at(-1),"/m/end");
  assert.equal(session.state.phase,"error");
  assert.match(session.state.message,/storage/);
});
