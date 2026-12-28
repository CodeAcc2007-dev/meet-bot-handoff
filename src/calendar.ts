import type { IncomingMessage, ServerResponse } from "node:http";
import {createHash,randomBytes,timingSafeEqual} from "node:crypto";
import {homedir} from "node:os";
import {join} from "node:path";
import {readJson,InputError} from "./http.ts";
import {cloud} from "./cloud.ts";
import {localCalendar,hostedCalendar,type Appointment,type CalendarClient,type CalendarStore,type Schedule} from "./calendar-store.ts";

const calendarUrl="https://calendar.google.com/calendar/u/0/r/agenda";
const tokenUrl="https://oauth2.googleapis.com/token";
const scope="https://www.googleapis.com/auth/calendar.events.readonly";
const base="/api/calendar";
const callback=base+"/callback";
export const cronPath=base+"/sync";
const day=86400000;
const hash=(value:string)=>createHash("sha256").update(value).digest("base64url");
const random=()=>randomBytes(32).toString("base64url");

export function calendarCronAuthorized(header:string|undefined,secret=process.env.CRON_SECRET){
  if(!secret || !header)return false;
  return timingSafeEqual(Buffer.from(hash(header)),Buffer.from(hash("Bearer "+secret)));
}

type GoogleEvent={
  id?:string; iCalUID?:string; summary?:string; status?:string;
  start?:{dateTime?:string;date?:string}; end?:{dateTime?:string;date?:string};
  hangoutLink?:string;
  conferenceData?:{entryPoints?:{entryPointType?:string;uri?:string}[]};
};
function appointment(row:GoogleEvent):Appointment|undefined {
  if(row.status==="cancelled")return;
  const start=row.start?.dateTime||row.start?.date;
  const end=row.end?.dateTime||row.end?.date||start;
  if(typeof row.id!=="string" || !row.id || typeof start!=="string" || typeof end!=="string" ||
    !Number.isFinite(Date.parse(start)) || !Number.isFinite(Date.parse(end)))return;
  const link=row.hangoutLink||row.conferenceData?.entryPoints?.find(e=>e.entryPointType==="video")?.uri;
  // Use occurrence identity. A recurring series often shares one Meet URL.
  const key=hash(JSON.stringify([row.iCalUID??"",row.id]));
  return {id:row.id,key,title:typeof row.summary==="string" && row.summary.trim()?row.summary:"Busy",start,end,
    meetUrl:typeof link==="string" && /^https:\/\/meet\.google\.com\/[a-zA-Z0-9-]+$/.test(link)?link:null};
}

export function createCalendarHandler({
  clientId=process.env.GOOGLE_CALENDAR_CLIENT_ID?.trim(),
  secret=process.env.GOOGLE_CALENDAR_CLIENT_SECRET?.trim(),
  publicOrigin="",
  directory=process.env.MEET_BOT_DATA_DIR||join(process.env.XDG_DATA_HOME||join(homedir(),".local","share"),"meet-bot"),
  http=fetch,
  storage=undefined as CalendarStore|undefined,
  allowSetup=cloud && publicOrigin.startsWith("https://"),
  now=Date.now,
}={}) {
  const key=process.env.CALENDAR_ENCRYPTION_KEY?.trim();
  const store=storage??(cloud ? key && key.length>=32 ? hostedCalendar(key) : undefined : localCalendar(directory));
  const configured=clientId && (!cloud || secret)?{clientId,secret}:undefined;
  const setup=allowSetup && Boolean(store) && !clientId && !secret;
  let access:{value:string;expires:number;connection:string}|undefined;
  const pending=new Map<string,Promise<Schedule>>();
  const cache=new Map<string,Schedule>();
  async function exchange(app:CalendarClient,params:Record<string,string>,connection:string){
    const body=new URLSearchParams({client_id:app.clientId,...params});
    if(app.secret)body.set("client_secret",app.secret);
    const response=await http(tokenUrl,{method:"POST",body,redirect:"error",signal:AbortSignal.timeout(12000)});
    const data=await response.json();
    if(!response.ok || typeof data.access_token!=="string" || !data.access_token)throw Error("Google authorization failed");
    const token={value:data.access_token,expires:now()+(Number(data.expires_in)||3600)*1000-30000,connection};
    const refresh=typeof data.refresh_token==="string"?data.refresh_token:undefined;
    return {token,refresh};
  }

  async function fetchEvents(app:CalendarClient,refresh:string,connection:string,start:number,end:number){
    const url=new URL("https://www.googleapis.com/calendar/v3/calendars/primary/events");
    url.search=new URLSearchParams({timeMin:new Date(start).toISOString(),timeMax:new Date(end).toISOString(),
      singleEvents:"true",showDeleted:"false",orderBy:"startTime",maxResults:"250",
      fields:"nextPageToken,items(id,iCalUID,status,summary,start,end,hangoutLink,conferenceData/entryPoints)"}).toString();
    const results=new Map<string,Appointment>(),pages=new Set<string>();
    let retried=false;
    while(true){
      if(!access || access.connection!==connection || access.expires<=now()){
        const result=await exchange(app,{grant_type:"refresh_token",refresh_token:refresh},connection);
        if(result.refresh && result.refresh!==refresh){
          await store!.change(s=>{
            if((s.connection??"local")!==connection || s.refresh!==refresh)throw Error("Connection changed");
            s.refresh=result.refresh;
          });
          refresh=result.refresh;
        }
        access=result.token;
      }
      const response=await http(url,{headers:{Authorization:"Bearer "+access.value},redirect:"error",signal:AbortSignal.timeout(12000)});
      if(response.status===401 && !retried){access=undefined;retried=true;continue;}
      if(!response.ok)throw Error("Calendar unavailable");
      const page=await response.json();
      if(!Array.isArray(page.items))throw Error("Unexpected calendar response");
      for(const row of page.items){
        const item=appointment(row);
        if(item)results.set(item.id,item);
      }
      const next=page.nextPageToken;
      if(!next)break;
      if(typeof next!=="string" || pages.has(next) || pages.size>=99)throw Error("Invalid pagination");
      pages.add(next);url.searchParams.set("pageToken",next);
    }
    return [...results.values()];
  }

  async function synchronize(app:CalendarClient,refresh:string,connection:string,start:number,end:number,rolling:boolean){
    const syncedAt=now();
    const schedule={events:await fetchEvents(app,refresh,connection,start,end),syncedAt};
    if(!rolling)return schedule;
    // Publish the full window only after all pages succeed, including an empty window.
    return store!.change(state=>{
      if(!state.refresh || (state.connection??"local")!==connection)throw Error("Connection changed");
      if(state.upcoming && state.upcoming.syncedAt>syncedAt)return state.upcoming;
      state.upcoming=schedule;
      return schedule;
    });
  }

  return async function handleCalendar(req:IncomingMessage,res:ServerResponse){
    const origin=publicOrigin||"http://127.0.0.1:"+req.socket.localPort;
    const url=new URL(req.url!,origin);
    const cron=url.pathname===cronPath;
    res.setHeader("Cache-Control","no-store");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Content-Type-Options","nosniff");
    const reply=(status:number,body:unknown)=>{res.writeHead(status,{"Content-Type":"application/json"});res.end(JSON.stringify(body));};
    const redirect=(location:string)=>{res.writeHead(303,{Location:location});res.end();};
    if(cron && !calendarCronAuthorized(req.headers.authorization))return reply(401,{error:"Unauthorized"});
    if(url.pathname!==callback && (req.headers["sec-fetch-site"]==="cross-site" || (req.headers.origin && req.headers.origin!==origin)))
      return reply(403,{error:"Open Calendar in the sales workspace."});
    const redirect_uri=origin+callback;
    const settings:{connectUrl:string|null;calendarUrl:string;setupRedirect?:string}={connectUrl:null,calendarUrl};
    const browser=hash(/(?:^|;\s*)meet_session=([^;]+)/.exec(req.headers.cookie||"")?.[1]??"local");
    let saved:Schedule|undefined;
    try {
      if(url.pathname===base+"/configure" && req.method==="POST"){
        if(!store || !setup || req.headers.origin!==origin)return reply(403,{error:"Use the agency website to configure Google Calendar."});
        const data=await readJson(req,2048) as Record<string,unknown>;
        if(typeof data?.clientId!=="string" || !/^[a-zA-Z0-9_-]{5,200}\.apps\.googleusercontent\.com$/.test(data.clientId) ||
          typeof data.secret!=="string" || !/^[a-zA-Z0-9_-]{8,256}$/.test(data.secret))
          return reply(400,{error:"Check the Google web client ID and client secret."});
        const app={clientId:data.clientId,secret:data.secret};
        await store.change(s=>{
          if(s.refresh)throw new InputError(409,"Disconnect the current calendar before replacing its Google client.");
          s.app=app;delete s.pending;delete s.authorizing;
        });
        return reply(200,{connectUrl:base+"/connect"});
      }
      if(url.pathname===base+"/disconnect" && req.method==="POST" && req.headers.origin===origin && store){
        await store.change(s=>{delete s.upcoming;delete s.refresh;delete s.pending;delete s.connection;delete s.authorizing;delete s.app;});
        access=undefined;cache.clear();
        return reply(200,{disconnected:true});
      }
      if(req.method!=="GET")return reply(405,{error:"Use GET."});
      const state=store && (configured || setup)?await store.read():undefined;
      const app=configured??(setup?state?.app:undefined);
      if(app && store)settings.connectUrl=base+"/connect";
      if(setup && !state?.refresh)settings.setupRedirect=redirect_uri;
      if(url.pathname===base || cron){
        const from=cron?null:url.searchParams.get("from"),until=cron?null:url.searchParams.get("until");
        const rolling=from===null && until===null;
        const start=rolling?now():Date.parse(from??"");
        const end=rolling?start+30*day:Date.parse(until??"");
        if(!Number.isFinite(end-start) || end<=start || end-start>32*day)return reply(400,{error:"Request a calendar range of up to 32 days."});
        if(!app || !state?.refresh)return reply(200,cron?{skipped:true}:{...settings,events:[],connected:false,
          message:settings.connectUrl?"Connect the agency’s Google Calendar to sync upcoming meetings.":setup?"Connect an agency calendar to show upcoming meetings.":"Google Calendar needs server setup. You can still open saved calls here."});
        const connection=state.connection??"local";
        const id=connection+"/"+(rolling?"upcoming":start+"/"+end);
        saved=rolling?state.upcoming:cache.get(id);
        if(!saved || saved.syncedAt+60000<=now() || cron || url.searchParams.get("refresh")==="1"){
          const request=pending.get(id)??synchronize(app,state.refresh,connection,start,end,rolling).finally(()=>pending.delete(id));
          pending.set(id,request);
          const result=await request;
          if(!rolling){
            cache.set(id,result);
            if(cache.size>8)cache.delete(cache.keys().next().value!);
          }
          saved=result;
        }
        return reply(200,cron?{syncedAt:saved.syncedAt,count:saved.events.length}:{...settings,...saved,connected:true});
      }
      if(!app || !store)return reply(503,{error:"Configure the server’s Google Calendar credentials first."});
      if(url.pathname===base+"/connect"){
        const state=random(),verifier=random(),expires=now()+600000;
        await store.change(s=>{
          const attempts=s.pending??={};
          for(const [id,item] of Object.entries(attempts))if(item.expires<=now())delete attempts[id];
          if(Object.keys(attempts).length>=20)throw Error("Too many attempts");
          attempts[state]={verifier,expires,browser};
        });
        const params=new URLSearchParams({client_id:app.clientId,redirect_uri,response_type:"code",scope,state,
          code_challenge:hash(verifier),code_challenge_method:"S256",access_type:"offline",prompt:"consent"});
        return redirect("https://accounts.google.com/o/oauth2/v2/auth?"+params);
      }
      if(url.pathname===callback){
        const state=url.searchParams.get("state")||"";
        const attempt=/^[\w-]{43}$/.test(state)?await store.change(s=>{
          const item=s.pending?.[state];
          if(!item || item.browser!==browser || item.expires<=now())return;
          delete s.pending![state];
          s.authorizing=state;
          return item;
        }):undefined;
        if(!attempt)return reply(400,{error:"Calendar connection expired. Start again from Calendar."});
        const code=url.searchParams.get("code");
        if(!code)return redirect("/#calendar");
        const connection=random();
        const {token,refresh}=await exchange(app,{code,grant_type:"authorization_code",redirect_uri,code_verifier:attempt.verifier},connection);
        if(!refresh)throw Error("Offline consent required");
        await store.change(s=>{
          if(s.authorizing!==state)throw Error("Connection cancelled");
          s.refresh=refresh;s.connection=connection;
          delete s.pending;delete s.authorizing;delete s.upcoming;
        });
        access=token;cache.clear();
        return redirect("/#calendar");
      }
      return reply(404,{error:"Unknown calendar endpoint."});
    }catch(error){
      if(error instanceof InputError)return reply(error.status,{error:error.message});
      if(cron)return reply(502,{error:"Calendar sync failed."});
      return reply(url.pathname===base?200:502,{...settings,connected:Boolean(saved),events:saved?.events??[],
        syncedAt:saved?.syncedAt,stale:true,message:"Google Calendar could not sync. "+(saved?"Showing the last saved schedule. ":"")+"Try again or reconnect Google Calendar."});
    }
  };
}
