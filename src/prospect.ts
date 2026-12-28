import {InputError} from "./http.ts";
import type {Portfolio} from "./portfolio.ts";
import type {Meeting} from "./sales-analysis.ts";

const limits={name:100,phone:32,email:254,company:100,role:100,goal:320};
export type Prospect=Record<keyof typeof limits,string>;
const allowed=["company","role","goal"] as const;
type Field=typeof allowed[number];
export type Background=Partial<Pick<Prospect,Field>>;
export type Grant={projectId:string;revision:number;fields:Field[]};

function checkRevision(project:Portfolio,body:Record<string,unknown>) {
  if(body.revision!==(project.prospectRevision??0))
    throw new InputError(409,"Prospect details changed. Reopen them before saving.");
}

export function updateProspect(project:Portfolio,body:Record<string,unknown>) {
  checkRevision(project,body);
  if(body.remove===true){
    delete project.prospect;
  }else{
    const read=(key:keyof Prospect)=>{
      const value=body[key];
      if(typeof value!=="string" || value.trim().length>limits[key] || /[\u0000-\u001f\u007f]/.test(value))
        throw new InputError(400,"Check the prospect "+key+".");
      return value.trim();
    };
    const contact:Prospect={name:read("name"),phone:read("phone"),email:read("email"),
      company:read("company"),role:read("role"),goal:read("goal")};
    if(!Object.values(contact).some(Boolean))throw new InputError(400,"Add at least one prospect detail.");
    if(contact.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact.email))throw new InputError(400,"Check the email address.");
    if(contact.phone && (!/^\+?[\d ().-]+$/.test(contact.phone) || !/^\d{7,15}$/.test(contact.phone.replace(/\D/g,""))))
      throw new InputError(400,"Check the phone number, including its country code.");
    project.prospect=contact;
  }
  project.prospectRevision=(project.prospectRevision??0)+1;
}

// Build a fresh allowlist projection. Never spread the profile into a live prompt.
export function reviewable(contact?:Prospect):Background {
  const result:Background={};
  if(!contact)return result;
  for(const field of allowed){
    const text=contact[field];
    if(!text || /@|https?:|www\.|\b(?:password|api[ _-]?key|bearer|sk-)|(?:\+?\d[ ().-]*){7,}/i.test(text))continue;
    if(contact.name && text.toLowerCase().includes(contact.name.toLowerCase()))continue;
    result[field]=text;
  }
  return result;
}

export function stopSharing(meeting:Meeting) {
  delete meeting.prospectGrant;
  meeting.sharingVersion=(meeting.sharingVersion??0)+1;
}

export function setSharing(meeting:Meeting,project:Portfolio,body:Record<string,unknown>){
  if(!meeting.liveGPT || meeting.endedAt || meeting.source)throw new InputError(409,"Choose an active GPT call.");
  if(body.projectId!==meeting.projectId || body.version!==(meeting.sharingVersion??0))
    throw new InputError(409,"This meeting changed. Reopen the record.");
  checkRevision(project,body);
  const fields=body.fields;
  const available=reviewable(project.prospect);
  if(!Array.isArray(fields) || fields.length>allowed.length || new Set(fields).size!==fields.length ||
    fields.some(key=>!allowed.includes(key) || !Object.hasOwn(available,key)))
    throw new InputError(400,"Choose only the available business details.");
  if(fields.length && body.approved!==true)throw new InputError(400,"Approve the selected details for this call.");
  stopSharing(meeting);
  if(fields.length)meeting.prospectGrant={projectId:project.id,revision:project.prospectRevision!,fields};
}

export function background(meeting:Meeting,project?:Portfolio):Background|undefined {
  const grant=meeting.prospectGrant;
  if(!grant || !project || !meeting.liveGPT || meeting.endedAt || meeting.source ||
    grant.projectId!==project.id || meeting.projectId!==project.id || grant.revision!==project.prospectRevision)return;
  const available=reviewable(project.prospect);
  const result:Background={};
  for(const key of allowed)if(grant.fields.includes(key) && available[key])result[key]=available[key];
  return Object.keys(result).length?result:undefined;
}
