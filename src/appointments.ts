import {InputError} from "./http.ts";

export type Appointment={
  id:string; version:number; title:string; start:string; end:string; meetUrl:string; projectId:string|null;
};

// Appointments can exist without a transcription or a Google Calendar event.
export function appointment(id:string,body:Record<string,unknown>,previous?:Appointment):Appointment {
  const {start,end,title,meetUrl,projectId}=body;
  if(typeof title!=="string" || !title.trim() || title.trim().length>140 || /[\u0000-\u001f]/.test(title))
    throw new InputError(400,"Enter a meeting title of up to 140 characters.");
  function instant(t:unknown):t is string {
    return typeof t==="string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(t) &&
      Number.isFinite(Date.parse(t)) && new Date(t).toISOString()===t;
  }
  if(!instant(start)||!instant(end)||end<=start||Date.parse(end)-Date.parse(start)>86400000)
    throw new InputError(400,"Choose an end time after the start, within 24 hours.");
  if(projectId!==null && typeof projectId!=="string")throw new InputError(400,"Choose a project or leave it unassigned.");
  let link="";
  if(meetUrl!==undefined && meetUrl!==""){
    if(typeof meetUrl!=="string" || meetUrl.length>1024 ||
       !/^https:\/\/meet\.google\.com\/[a-z]{3}-[a-z]{4}-[a-z]{3}\/?(?:\?[^\s#]*)?$/i.test(meetUrl.trim()))
      throw new InputError(400,"Paste a Google Meet link such as https://meet.google.com/abc-defg-hij.");
    link=new URL(meetUrl.trim()).href;
  }
  return {id,version:(previous?.version??0)+1,title:title.trim(),start,end,meetUrl:link,projectId};
}
