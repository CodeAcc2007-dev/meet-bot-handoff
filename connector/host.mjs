#!/usr/bin/node
// Linux native messaging host. The browser starts a process for each request.
// No web listener, shell, project directory, or API credentials are needed.
import {fingerprint} from "./account.mjs";
import {spawn,spawnSync} from "node:child_process";
import {existsSync,mkdirSync,readFileSync,writeFileSync,renameSync,readSync} from "node:fs";
import {join,dirname} from "node:path";
import {homedir} from "node:os";
import {fileURLToPath} from "node:url";
import {createInterface} from "node:readline";

process.umask(0o077);
const here=fileURLToPath(import.meta.url);
const cli=join("/usr/lib/chatgpt/resources","codex");
const home=homedir();
const env={HOME:home,USER:process.env.USER||"",LANG:"C.UTF-8",PATH:"/usr/bin:/bin"};
const root=join(dirname(here),"jobs");
const valid=id=>typeof id==="string" && /^[a-f0-9]{64}$/.test(id);
const statusPath=id=>join(root,id,"status.json");
function store(id,value){
  const file=statusPath(id);
  writeFileSync(file+".tmp",JSON.stringify({...value,updated:Date.now()}));
  renameSync(file+".tmp",file);
}
function status(id){
  try{return JSON.parse(readFileSync(statusPath(id),"utf8"));}
  catch(e){if(e.code==="ENOENT")return {phase:"idle"};throw e;}
}
async function check(){
  const opts={env,cwd:root,timeout:8000,encoding:"utf8"};
  const help=spawnSync(cli,["exec","--help"],opts);
  if(help.status!==0 || !help.stdout.includes("--cloud"))throw Error("Update the ChatGPT desktop app to use Codex Cloud.");
  const login=spawnSync(cli,["login","status"],opts);
  if(login.status!==0 || !/Logged in using ChatGPT/i.test(login.stdout+login.stderr))
    throw Error("Sign in to Codex with ChatGPT on this device. API keys are not supported for this action.");
  const pair=JSON.parse(readFileSync(join(dirname(here),"pairing.json"),"utf8"));
  if(!pair.salt || await fingerprint(cli,env,root,pair.salt)!==pair.digest)
    throw Error("Sign in to the original ChatGPT account paired with Meet Bot.");
}
function config(){
  try{return JSON.parse(readFileSync(join(dirname(here),"delivery.json"),"utf8"));}
  catch{return {};}
}
// Only the initial invocation may create a thread. Reconnect with the recorded
// UUID, never --last, and never replay an approved brief to create another task.
const recoverPrompt="The delivery connection was interrupted. Repeat the completed answer unchanged in its original fenced blocks, including the private JSON block if present. Do not use tools, start another build, access files or deploy. If no complete result exists, reply INCOMPLETE.";
const formatPrompt="The final response could not be packaged. In this same thread, return the complete approved single-file demo as one html code block, no prose. Keep the original scope. Ensure the visible primary button has data-demo-action and changes visible text when clicked, with no extra inputs. Inline CSS and JS only. No forms, network, navigation, persistent storage or external resources. Under 48 KB. No tools, publication or external actions.";
async function cloudTurn(id,prompt,prior,notify,timeout,model){
  const args=["exec",...(prior?["resume"]:[]),"--cloud",...(model?["--model",model]:[]),"--json","--skip-git-repo-check","--ignore-user-config",...(prior?[prior]:[]),"-"];
  const proc=spawn(cli,args,{env,cwd:join(root,id),stdio:["pipe","pipe","ignore"],timeout});
  const exit=new Promise(resolve=>{
    proc.on("error",()=>resolve(-1));proc.on("close",code=>resolve(code??-1));
  });
  proc.stdin.on("error",()=>{});proc.stdin.end(prompt);
  let completed=false,failed=false,thread,answer="";
  try{
    for await(const line of createInterface({input:proc.stdout})){
      let event;
      try{event=JSON.parse(line);}catch{continue;}
      if(event.type==="thread.started"){
        if(!/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(event.thread_id) ||
           (prior && event.thread_id!==prior) || (thread && event.thread_id!==thread))throw Error("Unexpected thread");
        if(!thread){thread=event.thread_id;await notify(thread,"submitted");}
      }
      if(!thread)continue;
      if(event.type==="turn.started")await notify(thread,"running");
      if(event.type==="item.completed" && event.item?.type==="agent_message")answer=event.item.text;
      if(event.type==="turn.completed")completed=true;
      if(event.type==="turn.failed")failed=true;
    }
  }finally{if(proc.exitCode===null && !proc.stdout.readableEnded)proc.kill();}
  const code=await exit;
  // The transport can exit after the turn has already committed.
  return {confirmed:Boolean(thread && completed && !failed),answer,code};
}
const loopback="http://127.0.0.1:4174";
async function run(id){
  const {prompt,delivery,film}=JSON.parse(readFileSync(0,"utf8"));
  const tools=delivery && await import("./delivery.mjs");
  let thread,reason="account",phase="starting",resumes=0;
  async function step(next,fields={}){
    const event=delivery?await tools.report(delivery,next,fields):{phase:next};
    phase=next;
    store(id,{phase,thread,resumes,...(phase==="ready"?{path:event.path}:{})});
    return event;
  }
  async function notify(uuid,next){
    thread=uuid;
    if(phase==="starting")await step("submitted");
    if(phase==="submitted" && next==="running")await step("running");
  }
  try{
    await check();
    reason="cloud";
    if(film){
      const {filmModel,filmPrompt,readFilm,publishFilm}=await import("./film.mjs");
      const turn=await cloudTurn(id,filmPrompt(film.request,film.facts),null,notify,11*60*1000,filmModel);
      if(!turn.confirmed)throw Error("Unconfirmed");
      reason="output";
      const source=readFilm(turn.answer);
      writeFileSync(join(root,id,"animation.js"),source.code,{mode:0o600,flag:"wx"});
      await step("rendering");reason="render";
      const settings=JSON.parse(readFileSync(join(dirname(here),"film-settings.json"),"utf8"));
      const {chromium}=await import(config().playwright);
      const draft=await publishFilm(source,film,settings,chromium,async()=>{
        await step("publishing");reason="publish";
      });
      return store(id,{thread,phase:"finished",draft});
    }
    let turn=await cloudTurn(id,prompt,null,notify,delivery?18*60*1000:45*60*1000);
    if(delivery && thread){
      // A lost stream supplies no proof that the remote task failed. Ask for
      // its existing answer, bounded by the delivery capability lifetime.
      while(!turn.confirmed && resumes<2){
        await new Promise(resolve=>setTimeout(resolve,resumes?15000:2500));
        await check();
        if(phase==="submitted")await step("running");
        resumes++;
        await step("running",{reconnecting:true});
        turn=await cloudTurn(id,recoverPrompt,thread,notify,6*60*1000);
        if(turn.confirmed && turn.answer?.trim()==="INCOMPLETE")turn.confirmed=false;
      }
    }
    if(!turn.confirmed)throw Error("Unconfirmed");
    const {answer}=turn;
    if(!delivery)return await step("finished");
    if(phase==="submitted")await step("running");
    reason="output";
    await step("retrieving");
    let html,presenter;
    const architecture=prompt.includes("button[data-demo-architecture]");
    try{({html,presenter}=tools.extractPackage(answer,architecture));}
    catch{
      // A completed response may contain prose, an attachment, or a broken
      // output contract. Request only a packaging correction in that thread.
      await check();resumes++;
      const retry=architecture?formatPrompt+" Include a separate button[data-demo-architecture] toggling a hidden [data-demo-flow] with a Proposed architecture diagram tracing the sample record.":formatPrompt;
      const packaging=prompt.includes("private presenter notes")?" Precede the html block with the requested private json block (say, steps, ask).":"";
      const fixed=await cloudTurn(id,retry+packaging,thread,notify,7*60*1000);
      if(!fixed.confirmed)throw Error("No corrected result");
      ({html,presenter}=tools.extractPackage(fixed.answer,architecture));
    }
    await step("testing");
    const {chromium}=await import(config().playwright);
    reason="publish";
    await step("publishing");
    const {path}=await step("verifying",{html});
    if(!/^\/p\/[a-f0-9]{48}$/.test(path))throw Error("Invalid address");
    reason="verify";
    // Only run the generated code in the sandbox of the hosted preview.
    await tools.testDemo(chromium,html,delivery.origin+path,architecture);
    await step("ready",{presenter});
  }catch{
    const terminal=reason==="cloud"?"uncertain":"failed";
    if(delivery)await tools.report(delivery,terminal,{reason}).catch(()=>{});
    store(id,{phase:terminal,reason,thread,resumes,lastStage:phase});
  }
}
function readBytes(size){
  const buf=Buffer.alloc(size);
  for(let pos=0;pos<size;){
    const n=readSync(0,buf,pos,size-pos,null);
    if(!n)throw Error("Incomplete message.");
    pos+=n;
  }
  return buf;
}
function respond(payload){
  const data=Buffer.from(JSON.stringify(payload)),header=Buffer.alloc(4);
  header.writeUInt32LE(data.length);
  process.stdout.write(Buffer.concat([header,data]));
}
async function receive(){
  mkdirSync(root,{recursive:true,mode:0o700});
  const length=readBytes(4).readUInt32LE();
  if(!length||length>40000)throw Error("Invalid message.");
  const {type,id,prompt,approved,origin,delivery,creative,film}=JSON.parse(readBytes(length).toString("utf8"));
  if(type==="test-web" || type==="test-extension"){
    const file=join(dirname(here),"workspace.json");
    if(existsSync(file)){
      const settings=JSON.parse(readFileSync(file,"utf8"));
      if(!origin || settings.origin!==origin || config().origin!==origin)return {};
      try{
        const {workspaceSession}=await import("./workspace.mjs");
        return await workspaceSession(settings,type==="test-web"?"web":"extension");
      }catch{return {paired:true,unavailable:true};}
    }
    const sessions=JSON.parse(readFileSync(join(dirname(here),"test-sessions.json"),"utf8"));
    if(!Number.isFinite(sessions.expires) || sessions.expires<=Date.now() || !origin || sessions.origin!==origin)return {};
    return {token:type==="test-web"?sessions.web:sessions.extension,username:sessions.username};
  }
  if(!valid(id))throw Error("Invalid request.");
  if(type==="status"){
    const saved=status(id);
    if(saved.phase==="idle")await check();
    return {...saved,paired:true,studioVersion:2,presenterNotes:true,deliveryOrigin:config().origin,localDeliveryOrigin:loopback};
  }
  if(type!=="start" || approved!==true || creative!==undefined)throw Error("Review this request with the latest extension.");
  if(film!==undefined){
    if(!film || delivery!==undefined || prompt!==undefined || !film.origin || film.origin!==config().origin ||
       !film.origin.startsWith("https://") || typeof film.request!=="string" || !film.request.trim() || film.request.length>600 ||
       typeof film.facts!=="string" || film.facts.length>1500 || typeof film.token!=="string" || !film.token || film.token.length>6000 ||
       !/^films\/[a-f0-9]{48}\.mp4$/.test(film.pathname))throw Error("Review the film and upload destination.");
  }else if(typeof prompt!=="string" || !prompt.trim() || prompt.length>6800 || prompt.includes("\0"))
    throw Error("Review the complete prompt before starting Codex.");
  if(delivery!==undefined && (!delivery || (delivery.origin!==loopback && (!config().origin || delivery.origin!==config().origin)) ||
    ![delivery.id,delivery.key].every(s=>typeof s==="string" && /^[a-f0-9]{48}$/.test(s))))
    throw Error("Review the preview destination and update your launcher.");
  await check();
  // Atomic claim even across browsers. An ambiguous send must never auto-retry.
  try{mkdirSync(join(root,id));}catch(error){
    if(error.code!=="EEXIST")throw error;
    const prior=status(id);
    return {...(prior.phase==="idle"?{phase:"starting"}:prior),duplicate:true};
  }
  store(id,{phase:"starting"});
  const worker=spawn(process.execPath,[here,"--submit",id],{env,detached:true,cwd:root,stdio:["pipe","ignore","ignore"]});
  worker.on("error",()=>store(id,{phase:"uncertain"}));
  worker.stdin.on("error",()=>{});
  worker.stdin.end(JSON.stringify({prompt,delivery,film}));
  worker.unref();
  return {phase:"starting",updated:Date.now()};
}
if(process.argv[2]==="--submit" && valid(process.argv[3])){
  const id=process.argv[3];
  try{await run(id);}catch{store(id,{phase:"uncertain",thread:status(id).thread});}
}else{
  try{respond(await receive());}
  catch(error){respond({error:/^(Update |Sign in |Review )/.test(error.message)?error.message:"Could not read the Codex request."});}
}
