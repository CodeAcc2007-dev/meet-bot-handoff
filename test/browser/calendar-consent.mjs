// Signed-in browser, real workspace callback, fictional Google consent and events.
// Never follow the provider redirect over the network or use a developer's calendar.
import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "node:http";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
import {Sales} from "../../src/sales.ts";
import {createMeetBotServer} from "../../src/server.ts";

const dir=mkdtempSync(join(tmpdir(),"calendar-consent-"));
const store=Sales.fromSnapshot();
const username="calendar-test",password="fictional-calendar-test";
Object.assign(process.env,{MEET_BOT_DATA_DIR:dir,MEET_BOT_USERNAME:username,MEET_BOT_PASSWORD:password,
  GOOGLE_CALENDAR_CLIENT_ID:"fictional.apps.googleusercontent.com",GOOGLE_CALENDAR_CLIENT_SECRET:"fictional-client"});
const server=createServer();
server.listen(0,"127.0.0.1");await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
const start=Date.now()+86400000;
let callbackSite,reads=0;
const realFetch=globalThis.fetch;
globalThis.fetch=async(input,init)=>{
  const url=new URL(input);
  if(url.href==="https://oauth2.googleapis.com/token"){
    const body=new URLSearchParams(init.body);
    assert.equal(body.get("code"),"fictional");
    assert.equal(body.get("redirect_uri"),origin+"/api/calendar/callback");
    return Response.json({access_token:"sample-access",refresh_token:"sample-refresh"});
  }
  assert.equal(url.href.split("?")[0],"https://www.googleapis.com/calendar/v3/calendars/primary/events");
  assert.equal(init.headers.Authorization,"Bearer sample-access");
  reads++;
  return Response.json({items:[{id:"planning",summary:"Fictional planning session",
    start:{dateTime:new Date(start).toISOString()},end:{dateTime:new Date(start+3600000).toISOString()}}]});
};
const app=createMeetBotServer(undefined,store,origin);
globalThis.fetch=realFetch;
server.on("request",(req,res)=>{
  if(req.url.startsWith("/api/calendar/callback"))callbackSite=req.headers["sec-fetch-site"];
  app.emit("request",req,res);
});
const browser=await chromium.launch({channel:"chromium"});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(7500);
  const login=await page.request.post(origin+"/api/auth/login",{data:{username,password}});
  assert.equal(login.status(),200);
  await page.goto(origin+"/#calendar");
  const connect=await page.getByRole("link",{name:"Connect Google Calendar"}).getAttribute("href");
  const consent=await page.request.get(origin+connect,{maxRedirects:0});
  assert.equal(consent.status(),303);
  const url=new URL(consent.headers().location);
  assert.equal(url.origin,"https://accounts.google.com");
  assert.equal(url.searchParams.get("redirect_uri"),origin+"/api/calendar/callback");
  const state=url.searchParams.get("state");
  assert.match(state,/^[\w-]{43}$/);
  await page.route("https://accounts.google.com/**",route=>route.fulfill({contentType:"text/html",
    body:'<a href="'+origin+'/api/calendar/callback?code=fictional&amp;state='+state+'">Allow</a>'}));
  await page.goto(url.href);
  await page.getByRole("link",{name:"Allow"}).click();
  await page.waitForURL(origin+"/#calendar");
  assert.equal(callbackSite,"cross-site");
  await page.getByRole("button",{name:"Upcoming",exact:true}).click();
  await page.getByRole("heading",{name:"Next 30 days"}).waitFor();
  await page.getByText("Fictional planning session",{exact:true}).waitFor();
  assert.ok(reads>=2);
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"Disconnect",exact:true}).click();
  await page.getByRole("link",{name:"Connect Google Calendar"}).waitFor();
  console.log("PASS signed-in cross-site Calendar callback, simulated Google events and disconnect");
}finally{
  await browser.close();server.close();store.close();rmSync(dir,{recursive:true,force:true});
}
