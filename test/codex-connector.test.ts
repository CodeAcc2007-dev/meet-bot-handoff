import {test, type TestContext} from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {createHmac} from "node:crypto";
import {execFileSync} from "node:child_process";
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {setTimeout as delay} from "node:timers/promises";

const id="a".repeat(64);
const thread="11111111-2222-3333-4444-555555555555";
const prompt="Build a demo — fictional data only\n--model is text, not a flag.";
const approved={type:"start",id,prompt,approved:true};

function fixture(t:TestContext, mode="normal"){
  const root=mkdtempSync(join(tmpdir(),"meet-bot-launcher-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const cli=join(root,"fake.mjs"), file=join(root,"host.mjs"), log=join(root,"calls");
  const source=readFileSync(new URL("../connector/host.mjs",import.meta.url),"utf8");
  const stubbed=source.replace('join("/usr/lib/chatgpt/resources","codex")', JSON.stringify(cli));
  assert.notEqual(stubbed,source);
  writeFileSync(file,stubbed);
  writeFileSync(join(root,"film.mjs"),readFileSync(new URL("../connector/film.mjs",import.meta.url)));
  writeFileSync(join(root,"account.mjs"),readFileSync(new URL("../connector/account.mjs",import.meta.url)));
  const digest=createHmac("sha256","salt").update(JSON.stringify(["paired@example.invalid",null])).digest("hex");
  writeFileSync(join(root,"pairing.json"),JSON.stringify({salt:"salt",digest}));
  writeFileSync(cli,`#!${process.execPath}
    import {appendFileSync,readFileSync} from "node:fs";
    const args=process.argv.slice(2);
    if(args.join(" ")==="login status")console.error("Logged in using ${mode==="api"?"an API key":"ChatGPT"}");
    else if(args.join(" ")==="exec --help")console.log("--cloud");
    else if(args[0]==="app-server"){
      console.log(JSON.stringify({id:1,result:{}}));
      console.log(JSON.stringify({id:2,result:{account:{type:"chatgpt",email:"${mode==="switched"?"other":"paired"}@example.invalid"}}}));
    }
    else {
      appendFileSync(${JSON.stringify(log)},JSON.stringify({args,prompt:readFileSync(0,"utf8"),
        key:process.env.OPENAI_API_KEY,base:process.env.OPENAI_BASE_URL})+"\\n");
      console.log(JSON.stringify({type:"thread.started",thread_id:"${thread}"}));
      console.log(JSON.stringify({type:"turn.started"}));
      if("${mode}"==="creative"){
        const draft={title:"Review a request",body:"Check the brief.",note:"Who approves?",steps:["Receive","Compare","Decide"],extra:"discard"};
        console.log(JSON.stringify({type:"item.completed",item:{type:"agent_message",text:JSON.stringify(draft)}}));
      }
      if(["normal","creative"].includes("${mode}"))console.log(JSON.stringify({type:"turn.completed"}));
    }
  `,{mode:0o700});
  function enableDelivery(origin:string){
    writeFileSync(join(root,"delivery.json"),JSON.stringify({origin}));
    writeFileSync(join(root,"delivery.mjs"),readFileSync(new URL("../connector/delivery.mjs",import.meta.url)));
  }
  function send(body:unknown){
    const data=Buffer.from(JSON.stringify(body)), header=Buffer.alloc(4);
    header.writeUInt32LE(data.length);
    const result=execFileSync(process.execPath,[file],{input:Buffer.concat([header,data]),timeout:5000,
      env:{...process.env,HOME:root,OPENAI_API_KEY:"never-forward",OPENAI_BASE_URL:"https://example.invalid"}});
    assert.equal(result.readUInt32LE(),result.length-4);
    return JSON.parse(result.subarray(4).toString());
  }
  async function finish(){
    for(let i=0;i<40;i++){
      await delay(75);
      const result=send({type:"status",id});
      if(["finished","uncertain","failed"].includes(result.phase))return result;
    }
    assert.fail("Missing final cloud status");
  }
  return {send,finish,enableDelivery,calls:()=>readFileSync(log,"utf8").trim().split("\n").map(line=>JSON.parse(line))};
}

test("cloud launch requires approval, a valid job ID and ChatGPT login",t=>{
  const {send}=fixture(t,"api");
  assert.match(send({...approved,approved:false}).error,/Review/);
  assert.ok(send({...approved,id:"../bad"}).error);
  assert.match(send({...approved,prompt:" "}).error,/Review/);
  assert.match(send(approved).error,/Sign in/);
});

test("one approved brief goes on stdin in cloud mode without API credentials",async t=>{
  const {send,finish,calls}=fixture(t);
  assert.equal(send({type:"status",id}).phase,"idle");
  assert.equal(send(approved).phase,"starting");
  assert.equal(send(approved).duplicate,true);
  const result=await finish();
  assert.equal(result.phase,"finished");
  assert.equal(result.thread,thread);
  assert.deepEqual(calls(),[{args:["exec","--cloud","--json","--skip-git-repo-check","--ignore-user-config","-"],prompt}]);
});

test("a missing completion event retains the cloud thread and prevents automatic retries",async t=>{
  const {send,finish,calls}=fixture(t,"interrupted");
  assert.equal(send(approved).phase,"starting");
  const result=await finish();
  assert.equal(result.phase,"uncertain");
  assert.equal(send(approved).thread,thread);
  assert.equal(calls().length,1);
});

test("a different ChatGPT login cannot submit a build",t=>{
  const {send}=fixture(t,"switched");
  assert.match(send(approved).error,/original ChatGPT/);
});

test("delivery pins its destination, retries status and requests one repair in the original thread",async t=>{
  const {send,finish,enableDelivery,calls}=fixture(t);
  const phases:string[]=[];
  const key="c".repeat(48),job="b".repeat(48);
  const server=createServer(async (req,res)=>{
    assert.equal(req.url,"/delivery-events/"+job);
    assert.equal(req.headers.authorization,"Bearer "+key);
    let input="";
    for await(const chunk of req)input+=chunk;
    const {phase}=JSON.parse(input);
    phases.push(phase);
    if(phases.length===1)res.statusCode=503;
    res.end(JSON.stringify({phase}));
  });
  t.after(()=>{server.close();});
  server.listen(0,"127.0.0.1");await once(server,"listening");
  const address=server.address();
  assert.ok(address && typeof address==="object");
  const origin="http://127.0.0.1:"+address.port;
  enableDelivery(origin);
  const delivery={id:job,key,origin};
  assert.ok(send({...approved,delivery:{...delivery,origin:"https://wrong.invalid"}}).error);
  assert.equal(send({...approved,delivery}).phase,"starting");
  const status=await finish();
  assert.equal(status.phase,"failed");
  assert.equal(status.reason,"output");
  assert.equal(status.path,undefined);
  assert.ok(!JSON.stringify(status).includes(key));
  assert.deepEqual(phases,["submitted","submitted","running","retrieving","failed"]);
  const attempts=calls();
  assert.equal(attempts.length,2);
  assert.equal(attempts[0].prompt,prompt);
  assert.deepEqual(attempts[1].args.slice(0,2),["exec","resume"]);
  assert.equal(attempts[1].args.at(-2),thread);
  assert.match(attempts[1].prompt,/same thread/);
  assert.ok(!attempts[1].prompt.includes(prompt));
});

test("local previews use only the pinned loopback port",t=>{
  const {send,calls}=fixture(t);
  assert.equal(send({type:"status",id}).localDeliveryOrigin,"http://127.0.0.1:4174");
  for(const origin of ["http://127.0.0.1:4175","http://localhost:4174","http://127.0.0.1:4174/extra"]){
    const delivery={origin,id:"f".repeat(48),key:"d".repeat(48)};
    assert.match(send({...approved,delivery}).error,/destination/);
  }
  assert.throws(calls,/ENOENT/);
});

test("native film jobs reject presets, require approved origin and pass no grant to Codex",async t=>{
  const {send,finish,calls,enableDelivery}=fixture(t,"creative");
  const origin="https://agency.example";
  enableDelivery(origin);
  const film={origin,token:"private-grant",pathname:"films/"+"a".repeat(48)+".mp4",request:"Explain orbital motion",facts:""};
  const request={type:"start",id,film,approved:true};
  assert.equal(send({type:"status",id}).studioVersion,2);
  assert.match(send({...approved,creative:true}).error,/Review/);
  assert.match(send({...request,approved:false}).error,/Review/);
  assert.match(send({...request,film:{...film,origin:"https://other.example"}}).error,/Review/);
  assert.match(send({...request,delivery:{}}).error,/Review/);
  assert.equal(send(request).phase,"starting");
  const result=await finish();
  assert.equal(result.phase,"failed"); // legacy three-step JSON must never render
  assert.equal(result.reason,"output");
  assert.equal(send(request).duplicate,true);
  assert.equal(calls().length,1);
  assert.ok(calls()[0].args.includes("gpt-6.3-astra"));
  assert.match(calls()[0].prompt,/Explain orbital motion/);
  assert.doesNotMatch(calls()[0].prompt,/private-grant/);
});
