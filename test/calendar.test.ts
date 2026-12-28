import {hostedCalendar} from "../src/calendar-store.ts";
import {Sales} from "../src/sales.ts";
import type {Meeting} from "../src/sales-analysis.ts";
import {createMeetBotServer} from "../src/server.ts";

import assert from "node:assert/strict";
import { createServer } from "node:http";
import { once } from "node:events";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { createCalendarHandler } from "../src/calendar.ts";

test("calendar consent, pagination, Meet links, restart, refresh, bad state and sync failures", async t => {
  const directory = mkdtempSync(join(tmpdir(), "alpha-calendar-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  let challenge = "";
  let clock=Date.now();
  let rejectSync = false;
  let pageCount = 0;
  let refreshCount = 0;
  let range: string | null = null;
  const http: typeof fetch = async (input, init) => {
    const url = new URL(String(input));
    if (url.hostname === "oauth2.googleapis.com") {
      const body = new URLSearchParams(String(init?.body));
      if (body.get("grant_type") === "refresh_token") {
        refreshCount++;
        assert.equal(body.get("refresh_token"), "test-refresh");
        return Response.json({access_token: "token"});
      }
      assert.equal(body.get("grant_type"), "authorization_code");
      assert.equal(createHash("sha256").update(body.get("code_verifier")!).digest("base64url"), challenge);
      return Response.json({access_token: "token", refresh_token: "test-refresh"});
    }
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer token");
    pageCount++;
    range = url.searchParams.get("timeMin");
    if (rejectSync) return Response.json({}, { status: 403 });
    if (!url.searchParams.has("pageToken")) return Response.json({items: [{ id: "a", summary: "Discovery", start: {dateTime: "2026-12-18T12:00:00Z"}, hangoutLink: "https://meet.google.com/abc-defg-hij" }], nextPageToken: "second"});
    return Response.json({items: [{id:"b",start:{date:"2026-12-20"}, hangoutLink:"https://meet.google.com.example.org/other"}]});
  };
  const options = { directory, http, now:()=>clock, clientId: "test", secret: "test-secret" };
  let handler = createCalendarHandler(options);
  const server = createServer((req,res) => void handler(req,res));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  const addr = server.address();
  assert(addr && typeof addr === "object");
  const base = "http://127.0.0.1:" + addr.port + "/api/calendar";
  assert.equal((await (await fetch(base)).json()).connected, false);
  assert.equal((await fetch(base,{headers:{Origin:"https://example.org"}})).status,403);
  const consent = await fetch(base+"/connect", {redirect:"manual"});
  const google = new URL(consent.headers.get("location")!);
  challenge = google.searchParams.get("code_challenge")!;
  assert.equal(google.searchParams.get("scope"),"https://www.googleapis.com/auth/calendar.events.readonly");
  assert.equal((await fetch(base+"/callback?state=wrong&code=bad")).status,400);
  const finish = base+"/callback?code=good&state="+google.searchParams.get("state");
  assert.equal((await fetch(finish,{redirect:"manual"})).headers.get("location"),"/#calendar");
  assert.equal((await fetch(finish)).status,400);
  assert.equal(statSync(join(directory,"calendar-connection.json")).mode & 0o777,0o600);
  const contents = await (await fetch(base)).json();
  assert.equal(contents.events.length,2);
  assert.equal(contents.events[0].meetUrl,"https://meet.google.com/abc-defg-hij");
  assert.equal(contents.events[1].meetUrl,null);
  await fetch(base);
  assert.equal(pageCount,2);
  const from = "2025-08-31T18:30:00.000Z", until = "2025-09-30T18:30:00.000Z";
  const historic = base+"?"+new URLSearchParams({from,until});
  await fetch(historic);
  assert.equal(range,from);
  await fetch(historic);
  assert.equal(pageCount,4);
  assert.equal((await fetch(base+"?from=invalid&until=invalid")).status,400);
  assert.equal((await fetch(base+"?from=2025-01-01&until=2025-12-01")).status,400);
  handler = createCalendarHandler(options);
  rejectSync = true;
  assert.deepEqual((await (await fetch(base)).json()).events,contents.events);
  assert.equal(refreshCount,0);
  clock+=61000;
  const stale=await (await fetch(base)).json();
  assert.match(stale.message,/could not sync/);
  assert.equal(stale.stale,true);
  assert.deepEqual(stale.events,contents.events);
  assert.equal(refreshCount,1);
  rejectSync = false;
  assert.equal((await (await fetch(base)).json()).connected,true);
});

test("encrypted cloud state survives cold callbacks, sync replaces complete windows, disconnect clears access",async t=>{
  let blob="";
  const storage=()=>hostedCalendar("fictional-test-key",{
    async readState<T>(){return blob?{data:JSON.parse(blob) as T,etag:"v"}:undefined;},
    async changeState<T,R>(_name:string,initial:()=>T,edit:(value:T)=>R|Promise<R>){
      const value=blob?JSON.parse(blob):initial();
      const result=await edit(value);
      blob=JSON.stringify(value);
      return result;
    }
  });
  let clock=Date.parse("2026-12-23T13:00Z"),version=0,pages=0,unauthorized=true;
  const first={id:"one",iCalUID:"series",summary:"Fictional client",start:{dateTime:"2026-12-24T12:00:00Z"},
    end:{dateTime:"2026-12-24T13:00:00Z"},conferenceData:{entryPoints:[{entryPointType:"video",uri:"https://meet.google.com/xxx-yyyy-zzz"}]}};
  const http:typeof fetch=async(input,init)=>{
    const url=new URL(String(input));
    if(url.hostname==="oauth2.googleapis.com")return Response.json({access_token:"private-access",refresh_token:"private-refresh"});
    assert.equal(url.pathname,"/calendar/v3/calendars/primary/events");
    assert.equal(init?.method??"GET","GET");
    assert.equal(url.searchParams.get("singleEvents"),"true");
    if(unauthorized){unauthorized=false;return Response.json({},{status:401});}
    pages++;
    if(version===1)return Response.json({items:[{...first,summary:"Moved",start:{dateTime:"2026-12-24T12:15:00Z"}},{id:"two",status:"cancelled"}]});
    if(version===2)return Response.json({items:[]});
    if(!url.searchParams.has("pageToken"))return Response.json({items:[first],nextPageToken:"more"});
    if(version===3)return Response.json({items:[],nextPageToken:"more"});
    return Response.json({items:[first,{...first,id:"two",start:{dateTime:"2026-12-25T10:00:00Z"},end:{dateTime:"2026-12-25T11:00:00Z"}}]});
  };
  const server=createServer((req,res)=>void createCalendarHandler({clientId:"",secret:"",allowSetup:true,storage:storage(),http,now:()=>clock})(req,res));
  server.listen(0,"127.0.0.1");await once(server,"listening");t.after(()=>server.close());
  const address=server.address();assert(address && typeof address==="object");
  const origin="http://127.0.0.1:"+address.port;
  const get=(path="",cookie="one")=>fetch(origin+"/api/calendar"+path,{redirect:"manual",headers:{cookie:"meet_session="+cookie}});
  assert.equal((await (await get()).json()).setupRedirect,origin+"/api/calendar/callback");
  const configure=(source:string,clientId="example-client.apps.googleusercontent.com")=>fetch(origin+"/api/calendar/configure",
    {method:"POST",headers:{origin:source,"Content-Type":"application/json"},body:JSON.stringify({clientId,secret:"private-oauth-secret"})});
  assert.equal((await configure("https://example.org")).status,403);
  assert.equal((await configure(origin,"wrong")).status,400);
  assert.deepEqual(await (await configure(origin)).json(),{connectUrl:"/api/calendar/connect"});
  assert.doesNotMatch(blob,/private-oauth-secret|example-client/);
  const redirect=new URL((await get("/connect")).headers.get("location")!);
  assert.equal(redirect.searchParams.get("access_type"),"offline");
  const callback="/callback?code=test&state="+redirect.searchParams.get("state");
  assert.equal((await get(callback,"wrong")).status,400);
  assert.equal((await get(callback)).status,303);
  assert.equal((await get(callback)).status,400);
  assert.equal((await configure(origin)).status,409);
  const initial=await (await get()).json();
  assert.equal(initial.events.length,2);
  assert.notEqual(initial.events[0].key,initial.events[1].key);
  assert.equal(initial.events[0].meetUrl,"https://meet.google.com/xxx-yyyy-zzz");
  assert.doesNotMatch(blob,/Fictional|private-refresh|verifier/);
  assert.doesNotMatch(JSON.stringify(initial),/private-access|private-refresh/);
  await get();assert.equal(pages,2);
  version=3;clock+=120000;
  const stale=await (await get()).json();
  assert.equal(stale.stale,true);
  assert.deepEqual(stale.events,initial.events);
  version=1;
  const before=process.env.CRON_SECRET;
  process.env.CRON_SECRET="test-calendar-job";
  try{
    const job=await fetch(origin+"/api/calendar/sync",{headers:{Authorization:"Bearer test-calendar-job"}});
    assert.equal(job.status,200);
    assert.deepEqual(await job.json(),{syncedAt:clock,count:1});
  }finally{
    if(before===undefined)delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET=before;
  }
  const moved=await (await get()).json();
  assert.equal(moved.events.length,1);
  assert.equal(moved.events[0].key,initial.events[0].key);
  assert.equal(moved.events[0].title,"Moved");
  version=2;
  assert.deepEqual((await (await get("?refresh=1")).json()).events,[]);
  assert.equal((await fetch(origin+"/api/calendar/disconnect",{method:"POST",headers:{origin}})).status,200);
  assert.equal((await (await get()).json()).connected,false);
  assert.equal((await storage().read()).refresh,undefined);
  assert.equal((await storage().read()).app,undefined);
});

test("only a scheduled caller can run a background refresh and it gets no event data",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"calendar-job-"));
  const previous={CRON_SECRET:process.env.CRON_SECRET,MEET_BOT_DATA_DIR:process.env.MEET_BOT_DATA_DIR,
    GOOGLE_CALENDAR_CLIENT_ID:process.env.GOOGLE_CALENDAR_CLIENT_ID};
  process.env.CRON_SECRET="fixture-cron";process.env.MEET_BOT_DATA_DIR=dir;
  delete process.env.GOOGLE_CALENDAR_CLIENT_ID;
  const server=createMeetBotServer();
  server.listen(0,"127.0.0.1");await once(server,"listening");
  t.after(()=>{server.close();
    for(const [key,value] of Object.entries(previous)){
      if(value===undefined)delete process.env[key];
      else process.env[key]=value;
    }
    rmSync(dir,{recursive:true,force:true});});
  const address=server.address();assert(address && typeof address==="object");
  const job="http://127.0.0.1:"+address.port+"/api/calendar/sync";
  assert.equal((await fetch(job)).status,401);
  assert.equal((await fetch(job,{headers:{Authorization:"Bearer wrong"}})).status,401);
  const response=await fetch(job,{headers:{Authorization:"Bearer fixture-cron"}});
  assert.deepEqual(await response.json(),{skipped:true});
});

test("link a future appointment without a record, move it safely, and file a real call separately",t=>{
  const store=Sales.fromSnapshot();t.after(()=>store.close());
  const post=(path:string,data:Record<string,unknown>)=>store.dispatch("POST","/api/sales/"+path,data);
  const project=(name:string)=>(post("portfolio",{name,company:"",summary:"",cover:"ridge",stage:"auto",repos:[],deployments:[]}) as {id:string}).id;
  const a=project("A"),b=project("B"),key="a".repeat(43);
  const assign=(projectId:string|null,previous:string|null)=>post("calendar/project",{key,projectId,previous});
  assert.throws(()=>assign("missing",null),/not found/);
  assign(a,null);assign(a,null);
  const saved=Sales.fromSnapshot(store.snapshot());t.after(()=>saved.close());
  const workspace=saved.dispatch("GET","/api/sales") as {portfolio:{id:string;calendarKeys?:string[];meetingCount:number}[]};
  assert.deepEqual(workspace.portfolio.find(p=>p.id===a)?.calendarKeys,[key]);
  assert.equal(workspace.portfolio.find(p=>p.id===a)?.meetingCount,0);
  assign(b,a);
  assert.throws(()=>assign(null,a),/moved/);
  post("meetings",{id:"call",title:"Client"});
  const link=(projectId:string)=>post("meetings/call/calendar",{eventId:"event",key,projectId}) as Meeting;
  assert.throws(()=>link(a),/schedule changed/);
  assert.equal(link(b).projectId,b);
  assign(null,b);
  assert.equal((store.dispatch("GET","/api/sales/meetings/call") as Meeting).projectId,b);
  assign(a,null);
  assert.throws(()=>link(a),/another project/);
});
