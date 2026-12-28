import { randomUUID } from "node:crypto";
import { InputError } from "./http.ts";
import {projectDraft,type Review} from "./project-update.ts";
import type { Meeting } from "./sales-analysis.ts";

export interface Portfolio {
  calendarKeys?:string[];
  id:string; name:string; company:string; cover:string; summary:string; stage:string;
  repos:string[]; deployments:string[]; createdAt:string; version:number;
  review?:Review;
  prospect?:import("./prospect.ts").Prospect; prospectRevision?:number;
  pins:string[]; updates:{date:string; text:string}[];
  vault?:{salt:string; iv:string; ciphertext:string; revision:number};
}
const invalid = (message:string):never=>{throw new InputError(400,message)};
function clean(raw:unknown, limit:number) {
  if(typeof raw !== "string" || raw.trim().length > limit) return invalid("Check the project fields and their lengths.");
  return raw.trim();
}
function links(raw:unknown, github:boolean) {
  if(!Array.isArray(raw) || raw.length>10) return invalid("Add up to ten links per section.");
  return [...new Set(raw.map(value=>{
    const s = clean(value,1024);
    let url:URL;
    try {url=new URL(s);} catch {return invalid("Enter a full HTTPS link.");}
    if(url.protocol!=="https:" || url.username || url.password || url.search)
      return invalid("Use HTTPS links without passwords or query parameters.");
    if(github && (url.hostname!=="github.com" || !/^\/[\w.-]+\/[\w.-]+\/?$/.test(url.pathname)))
      return invalid("Use a GitHub repository URL such as https://github.com/owner/repo.");
    return url.href;
  }))];
}
export function editProject(body:Record<string,unknown>, previous?:Portfolio):Portfolio {
  if(previous && previous.version!==body.version) throw new InputError(409,"This project changed. Reopen it before editing.");
  const name=clean(body.name,100), company=clean(body.company,100), summary=clean(body.summary,2000);
  const stage=clean(body.stage,40),cover=clean(body.cover,25);
  if(!name || !["auto","Discovery","Planning","In development","Testing","Live","On hold","Completed"].includes(stage)
    || !["ridge","coast","violet","dune","forest"].includes(cover)) return invalid("Choose a project name, stage and cover.");
  const updates=previous?.updates.slice() ?? [];
  const note=clean(body.note ?? "",1200);
  if(note) updates.unshift({date:new Date().toISOString(),text:note});
  return {...previous,id:previous?.id ?? randomUUID(),createdAt:previous?.createdAt ?? new Date().toISOString(),
    version:(previous?.version ?? 0)+1,name,company,summary,cover,stage,pins:previous?.pins ?? [],updates,
    repos:links(body.repos,true),deployments:links(body.deployments,false)};
}
export function publicProject(project:Portfolio, user:string, meetings:Meeting[], demos:{meetingId:string;status:string}[]) {
  const {pins,vault,prospect,...visible}=project;
  const calls=meetings.filter(m=>m.projectId===project.id).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
  const latest=calls[0];
  const records=calls.filter(m=>m.source!=="rehearsal" && !m.title.endsWith("· rehearsal"));
  const hasPreview=records.some(m=>m.deliveries?.some(job=>job.phase==="ready")) || demos.some(d=>d.status==="ready" && records.some(m=>m.id===d.meetingId));
  const draft=projectDraft(project,records);
  const tasks=project.review ? draft.current.filter(i=>i.kind==="task") : records.flatMap(m=>(m.notes?.tasks??[]).map(text=>({
    text,meetingId:m.id,done:m.notes!.completed.includes(text)
  })));
  const decisions=project.review ? draft.current.filter(i=>i.kind==="decision") : records.flatMap(m=>[...(m.notes?.decisions??[]),
    ...(m.agreements??[]).filter(a=>!a.withdrawnTurnId).reverse().map(a=>a.scope)]
    .map(text=>({text,meetingId:m.id})));
  const progress={total:tasks.length,done:tasks.filter(t=>t.done).length,
    next:tasks.find(t=>!t.done)??null,decision:decisions[0]??null};
  const planned=decisions.length>0 || (project.review ? draft.current.some(i=>i.kind==="requirement") : records.some(m=>m.notes?.requirements.length || m.actions.some(a=>a.status==="proposed")));
  const status=project.stage!=="auto" ? project.stage : hasPreview ? "Prototype ready" :
    records.some(m=>m.actions.some(a=>a.status==="approved") ||
      m.deliveries?.some(j=>!["failed","uncertain","revoked"].includes(j.phase) && Date.now()-j.updated<3600000)) ? "In development" :
    planned ? "Planning" : "Discovery";
  return {...visible,vaultRevision:vault?.revision??0,hasProspect:Boolean(prospect),draft,status,progress,pinned:pins.includes(user),hasVault:Boolean(vault),
    latest:latest?.createdAt ?? null,meetingCount:calls.filter(m=>m.source!=="whatsapp").length};
}
export function saveVault(project:Portfolio,body:Record<string,unknown>) {
  if(body.revision!==(project.vault?.revision ?? 0)) throw new InputError(409,"Access details changed. Reopen the vault.");
  function encoded(raw:unknown,min:number,max:number) {
    if(typeof raw!=="string" || !/^[A-Za-z0-9+/]+=*$/.test(raw)) return invalid("Invalid encrypted data.");
    const bytes=Buffer.from(raw,"base64");
    if(bytes.length<min || bytes.length>max || bytes.toString("base64")!==raw) return invalid("Invalid encrypted data.");
    return raw;
  }
  project.vault={salt:encoded(body.salt,16,16),iv:encoded(body.iv,12,12),ciphertext:encoded(body.ciphertext,17,18000),
    revision:(project.vault?.revision ?? 0)+1};
}
