import {createHash, randomBytes} from "node:crypto";
import type {ServerResponse} from "node:http";
import type {Meeting} from "./sales-analysis.ts";
import {readPresenter,type Presenter} from "./presenter.ts";
import {InputError} from "./http.ts";

const stages=["starting","submitted","running","retrieving","testing","publishing","verifying","ready"] as const;
export type Phase=typeof stages[number] | "failed" | "uncertain" | "revoked";
export type Delivery={presenter?:Presenter;reconnecting?:boolean;brief?:string;revisionOf?:string;version?:number;id:string;actionId:string;phase:Phase;updated:number;path?:string;reason?:string};
export type PrivateDelivery={id:string;meetingId:string;digest:string;expires:number;token?:string;html?:string};
const secret=()=>randomBytes(24).toString("hex");
const digest=(key:string)=>createHash("sha256").update(key).digest("hex");

export function checkRevision(meeting:Meeting,actionId:string,revisionOf:unknown){
  const latest=meeting.deliveries?.findLast(job=>job.actionId===actionId);
  if(!latest && revisionOf===undefined)return;
  if(!latest || revisionOf!==latest.id || latest.phase!=="ready")
    throw new InputError(409,"Already submitted or changed. Check the latest preview.");
  return latest;
}

export function startDelivery(meeting:Meeting,body:Record<string,unknown>){
  if(body.approved!==true || body.publicPreview!==true || typeof body.actionId!=="string")
    throw new InputError(403,"Approve the build and shareable preview first.");
  if(body.planThrough!==undefined && body.planThrough!==meeting.turns.findLast(t=>!t.control)?.id)
    throw new InputError(409,"The conversation changed. Refresh the plan before approval.");
  const action=meeting.actions.find(a=>a.id===body.actionId);
  if(body.actionId && (!action || action.status==="withdrawn" || (action.approvedBrief??action.brief)!==body.original))
    throw new InputError(409,"Check the current brief before approving.");
  const jobs=meeting.deliveries??=[];
  const prior=checkRevision(meeting,body.actionId,body.revisionOf);
  if(body.brief!==undefined && (typeof body.brief!=="string" || !body.brief.trim() || body.brief.length>5000))
    throw new InputError(400,"Check the approved brief.");
  if(prior && (!body.brief || body.brief===prior.brief))throw new InputError(409,"Change the brief before building a new version.");
  const id=secret(), key=secret();
  const job:Delivery={id,actionId:body.actionId,phase:"starting",updated:Date.now(),
    version:prior?(prior.version??1)+1:1,...(prior?{revisionOf:prior.id}:{}),
    ...(typeof body.brief==="string"?{brief:body.brief}:{})};
  jobs.push(job);
  return {job,key,record:{id,meetingId:meeting.id,digest:digest(key),expires:Date.now()+3600000}};
}

// An operator has retrieved the final answer from the original thread.
// Rotate the callback capability. Only one recovery can claim an interrupted job.
export function resumeDelivery(meeting:Meeting,record:PrivateDelivery|undefined,id:unknown){
  const job=meeting.deliveries?.find(j=>j.id===id);
  if(!job || !record || record.id!==id || record.meetingId!==meeting.id ||
     job.phase!=="uncertain" || job.reason!=="cloud" ||
     meeting.deliveries?.findLast(j=>j.actionId===job.actionId)!==job ||
     meeting.actions.some(a=>a.id===job.actionId && a.status==="withdrawn"))
    throw new InputError(409,"Only an interrupted cloud result can be recovered.");
  const key=secret();
  record.digest=digest(key);record.expires=Date.now()+3600000;
  job.phase="retrieving";job.updated=Date.now();delete job.reason;
  return {job,key,record};
}

export function authenticate(record:PrivateDelivery|undefined,key:string):asserts record is PrivateDelivery{
  if(!record || !/^[a-f0-9]{48}$/.test(key) || digest(key)!==record.digest || Date.now()>record.expires)
    throw new InputError(403,"Expired or invalid delivery.");
}

export function advance(meeting:Meeting,record:PrivateDelivery,body:Record<string,unknown>){
  const job=meeting.deliveries?.find(j=>j.id===record.id);
  if(!job || job.phase==="revoked") throw new InputError(410,"Delivery removed.");
  const phase=body.phase as Phase;
  if(job.phase!==phase){
    if(["failed","ready","uncertain"].includes(job.phase))throw new InputError(409,"Delivery closed.");
    if(phase==="failed" || phase==="uncertain"){
      job.reason=["output","test","publish","verify","account"].includes(String(body.reason))?String(body.reason):"cloud";
      delete record.html; delete record.token;
    }else{
      const index=stages.indexOf(job.phase as typeof stages[number]);
      if(!phase || stages[index+1]!==phase)throw new InputError(409,"Invalid delivery transition.");
      if(job.actionId && meeting.actions.find(a=>a.id===job.actionId)?.status==="withdrawn")
        throw new InputError(409,"The proposal was withdrawn.");
      if(phase==="verifying"){
        const html=body.html;
        if(typeof html!=="string" || Buffer.byteLength(html)>64000 || !/^<!doctype html>/i.test(html)
          || !/<\/html>$/i.test(html) || !html.includes("data-demo-action"))
          throw new InputError(400,"Missing or invalid demo.");
        record.html=html;
        record.token=secret();
      }
      if(phase==="ready"){
        if(!record.token || !record.html)throw new InputError(409,"No preview uploaded.");
        job.path="/p/"+record.token;
        const presenter=readPresenter(body.presenter);
        if(presenter)job.presenter=presenter;
      }
    }
    delete job.reconnecting;
    job.phase=phase;
    job.updated=Date.now();
  }
  if(phase==="running" && body.reconnecting===true){job.reconnecting=true;job.updated=Date.now();}
  return {phase:job.phase,...(record.token?{path:"/p/"+record.token}:{})};
}

// Treat generated code as untrusted. The frame gets a unique opaque origin,
// no workspace storage, form submissions, popups or access to its parent.
export function serveDemo(res:ServerResponse, html:string){
  const escaped=html.replaceAll("&","&amp;").replaceAll('"',"&quot;").replaceAll("<","&lt;").replaceAll(">","&gt;");
  res.writeHead(200,{
    "Content-Type":"text/html; charset=utf-8","Cache-Control":"private, no-store","X-Robots-Tag":"noindex, nofollow, noarchive",
    "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
    "Content-Security-Policy":"default-src 'none'; frame-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; form-action 'none'; base-uri 'none'; frame-ancestors 'none'",
    "Permissions-Policy":"camera=(), microphone=(), geolocation=(), payment=()"
  });
  res.end('<!doctype html><html lang="en"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Interactive preview</title><style>html,body,iframe{display:block;width:100%;height:100%;margin:0;border:0}</style><iframe sandbox="allow-scripts" referrerpolicy="no-referrer" title="Demo" srcdoc="'+escaped+'"></iframe></html>');
}
