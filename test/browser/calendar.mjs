// Fictional Google events, real workspace routes and calendar controls.
import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium} from "playwright";
import {Sales} from "../../src/sales.ts";
import {createMeetBotServer} from "../../src/server.ts";

const store=Sales.fromSnapshot();
const project=(name)=>store.dispatch("POST","/api/sales/portfolio",{
  name,company:"",summary:"",cover:"ridge",stage:"auto",repos:[],deployments:[]
}).id;
const a=project("Northwind"),b=project("Bayline");
const server=createMeetBotServer(undefined,store);
server.listen(0,"127.0.0.1");await once(server,"listening");
const browser=await chromium.launch({channel:"chromium"});
const page=await browser.newPage({viewport:{width:1280,height:820},timezoneId:"Asia/Kolkata"});
page.setDefaultTimeout(6000);
const errors=[];page.on("pageerror",e=>errors.push(e.message));
const origin="http://127.0.0.1:"+server.address().port;
const now=Date.parse("2026-12-29T12:30:00+05:30");
await page.clock.install({time:now});
const event={id:"future",key:"q".repeat(43),title:"Supplier discovery",start:"2027-01-03T04:30:00Z",
  end:"2027-01-03T05:30:00Z",meetUrl:"https://meet.google.com/aaa-bbbb-ccc"};
let events=[event],reads=0,setup=true,stale=false;
await page.route("**/api/calendar?*",route=>{
  const url=new URL(route.request().url());
  if(setup)return route.fulfill({json:{connected:false,events:[],message:"Connect an agency calendar to show upcoming meetings.",setupRedirect:origin+"/api/calendar/callback"}});
  if(url.searchParams.has("upcoming"))reads++;
  return route.fulfill({json:{events,connected:true,stale,message:stale?"Showing the last saved schedule.":undefined,syncedAt:now,calendarUrl:"https://calendar.google.com/"}});
});
const click=(name,where=page)=>where.getByRole("button",{name,exact:true}).click();
const row=page.locator(".schedule-row").filter({hasText:"Supplier discovery"});
const choose=async(name,id)=>{
  await row.getByText(name,{exact:true}).click();
  await row.getByRole("combobox").selectOption(id);
  await click("Save link",row);
};
async function shot(name){
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  if(process.env.STUDIO_SCREENSHOT_DIR)await page.screenshot({path:process.env.STUDIO_SCREENSHOT_DIR+"/"+name+".png"});
}
try{
  await page.goto(origin+"/#calendar");
  await click("Set up Google Calendar");
  const dialog=page.getByRole("dialog");
  assert.equal(await dialog.getByLabel("Redirect URI").inputValue(),origin+"/api/calendar/callback");
  assert.equal(await dialog.getByLabel("Client secret").getAttribute("type"),"password");
  await shot("calendar-setup");
  await click("Cancel",dialog);
  setup=false;
  await click("Upcoming");
  await row.waitFor();
  assert.match(await row.locator(".schedule-date").innerText(),/10:00/);
  assert.equal(await row.getByText("Join Meet ↗").getAttribute("href"),event.meetUrl);
  await choose("Link to project",a);
  await row.getByRole("link",{name:"Northwind"}).waitFor();
  assert.equal(await row.getByText("Meeting record",{exact:true}).count(),0);
  events=[{...event,title:"Supplier discovery · moved",start:"2027-01-04T05:30:00Z",end:"2027-01-04T06:00:00Z"}];
  const initial=reads;
  await page.clock.fastForward(121000);
  await row.getByText("Supplier discovery · moved").waitFor();
  assert.ok(reads>initial);
  await shot("calendar-upcoming");
  stale=true;
  await click("Sync now");
  await page.getByText("Showing the last saved schedule.").waitFor();
  stale=false;
  await click("Sync now");
  await page.getByText("Showing the last saved schedule.").waitFor({state:"detached"});
  await row.getByRole("link",{name:"Northwind"}).click();
  await page.getByRole("heading",{name:"Upcoming meetings"}).waitFor();
  await page.locator("#portfolio-detail").getByText("Supplier discovery · moved").waitFor();
  await shot("calendar-project");
  await page.reload();
  await page.locator("#portfolio-detail").getByText("Supplier discovery · moved").waitFor();
  await page.getByRole("link",{name:"Calendar",exact:true}).first().click();
  await click("Upcoming");
  await page.setViewportSize({width:375,height:812});
  await choose("Change project",b);
  await row.getByRole("link",{name:"Bayline"}).waitFor();
  await shot("calendar-mobile");
  await choose("Change project","");
  await row.getByText("Link to project",{exact:true}).waitFor();
  events=[];
  await click("Sync now");
  await page.getByText("No upcoming meetings in the next 30 days.").waitFor();
  assert.deepEqual(errors,[]);
  console.log("PASS rolling Calendar, auto refresh across months, project link, reload, move, unlink, cancellation and mobile");
}finally{await browser.close();server.close();store.close();}
