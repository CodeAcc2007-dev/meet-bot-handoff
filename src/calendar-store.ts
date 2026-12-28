import {createCipheriv,createDecipheriv,createHash,randomBytes} from "node:crypto";
import {mkdirSync,readFileSync,renameSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {changeState,readState} from "./cloud.ts";

export type Appointment={id:string;key:string;title:string;start:string;end:string;meetUrl:string|null};
export type Schedule={events:Appointment[];syncedAt:number};
export type CalendarClient={clientId:string;secret?:string};
export type CalendarState={
  app?:CalendarClient;
  pending?:Record<string,{verifier:string;expires:number;browser:string}>;
  refresh?:string;
  connection?:string;
  authorizing?:string;
  upcoming?:Schedule;
};
export interface CalendarStore {
  read():Promise<CalendarState>;
  change<T>(edit:(state:CalendarState)=>T):Promise<T>;
}

export function localCalendar(directory:string):CalendarStore {
  const file=join(directory,"calendar-connection.json");
  function load():CalendarState {
    try{return JSON.parse(readFileSync(file,"utf8"));}
    catch(e){if((e as NodeJS.ErrnoException).code==="ENOENT")return {};throw e;}
  }
  return {
    async read(){return load();},
    async change(edit){
      const state=load();
      const result=edit(state);
      mkdirSync(directory,{recursive:true,mode:0o700});
      const tmp=file+"."+randomBytes(8).toString("hex");
      writeFileSync(tmp,JSON.stringify(state),{mode:0o600,flag:"wx"});
      renameSync(tmp,file);
      return result;
    }
  };
}

// Keep OAuth data out of the sales archive. No network calls in retried edits.
type Envelope={sealed?:string};
export function hostedCalendar(secret:string,backend={readState,changeState}):CalendarStore {
  const name="calendar.json";
  const key=createHash("sha256").update("meet-bot/calendar/v1\0").update(secret).digest();
  function load(data?:Envelope):CalendarState {
    if(!data?.sealed)return {};
    const bytes=Buffer.from(data.sealed,"base64");
    const cipher=createDecipheriv("aes-256-gcm",key,bytes.subarray(0,12));
    cipher.setAuthTag(bytes.subarray(12,28));
    return JSON.parse(Buffer.concat([cipher.update(bytes.subarray(28)),cipher.final()]).toString());
  }
  return {
    async read(){return load((await backend.readState<Envelope>(name))?.data);},
    change(edit){
      return backend.changeState(name,():Envelope=>({}),envelope=>{
        const state=load(envelope);
        const result=edit(state);
        const iv=randomBytes(12);
        const cipher=createCipheriv("aes-256-gcm",key,iv);
        const bytes=Buffer.concat([cipher.update(JSON.stringify(state)),cipher.final()]);
        envelope.sealed=Buffer.concat([iv,cipher.getAuthTag(),bytes]).toString("base64");
        return result;
      });
    }
  };
}
