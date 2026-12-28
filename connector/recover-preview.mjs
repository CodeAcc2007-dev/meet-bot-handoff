// Explicit operator recovery. Never submit a second build or accept a job from a different account.
import {readFile} from "node:fs/promises";
import {join,resolve} from "node:path";
import {homedir} from "node:os";
import {createHash} from "node:crypto";
import {workspaceSession} from "./workspace.mjs";
import {extractPackage,report,testDemo} from "./delivery.mjs";
import {chromium} from "../test/browser/node_modules/playwright/index.mjs";

const [meeting,reply,confirm]=process.argv.slice(2);
if(!/^[\w.:-]{1,128}$/.test(meeting)||!reply||confirm!=="--publish-approved")
  throw Error("Pass a meeting id, the recovered Codex JSONL and --publish-approved.");
const origin="https://alphacode-meetbot.vercel.app";
const {username,token}=await workspaceSession({origin,envFile:resolve(".env")},"web");
const route=origin+"/api/sales/meetings/"+encodeURIComponent(meeting);
const headers={cookie:"meet_session="+token,origin,"Content-Type":"application/json"};
const response=await fetch(route,{headers,redirect:"error"});
if(!response.ok)throw Error("Meeting unavailable.");
const {deliveries}=await response.json();
const events=(await readFile(reply,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
const thread=events[0]?.thread_id;
if(!thread || events[0].type!=="thread.started" || events.at(-1)?.type!=="turn.completed" ||
   events.some(e=>e.type==="error"||e.type==="turn.failed"||(e.thread_id&&e.thread_id!==thread)))throw Error("Incomplete cloud result.");
const {html,presenter}=extractPackage(events.findLast(e=>e.type==="item.completed"&&e.item?.type==="agent_message")?.item?.text||"");
const owner=JSON.stringify([origin,username]);
let recover;
for(const job of deliveries??[]){
  if(job.phase!=="uncertain"||job.reason!=="cloud")continue;
  const input=[owner,meeting,job.revisionOf?"revision:"+job.revisionOf:job.actionId];
  const id=createHash("sha256").update(JSON.stringify(input)).digest("hex");
  const status=await readFile(join(homedir(),".local/share/meet-bot-codex/jobs",id,"status.json"),"utf8").catch(()=>"null");
  if(JSON.parse(status)?.thread===thread)recover=job.id;
}
if(!recover)throw Error("No matching interrupted job on this device.");
const claim=await fetch(route+"/deliveries",{headers,method:"POST",redirect:"error",
  body:JSON.stringify({recover,approved:true,publicPreview:true})});
if(!claim.ok)throw Error("Unable to claim interrupted build. Check the meeting.");
const {job,key}=await claim.json();
const delivery={id:job.id,origin,key};
await report(delivery,"testing");
await report(delivery,"publishing");
const {path}=await report(delivery,"verifying",{html});
try{await testDemo(chromium,html,origin+path);}
catch(error){await report(delivery,"failed",{reason:"verify"});throw error;}
await report(delivery,"ready",{presenter});
console.log(origin+path);
