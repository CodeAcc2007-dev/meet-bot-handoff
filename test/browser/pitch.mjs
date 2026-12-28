// Exercise the real website with an isolated sales database and fictional details.
import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium} from "playwright";
import {Sales} from "../../src/sales.ts";
import {createMeetBotServer} from "../../src/server.ts";

const db=Sales.fromSnapshot();
const {id}=db.dispatch("POST","/api/sales/portfolio",{name:"Supply review",company:"Sample Resorts",
  repos:[],deployments:[],summary:"",stage:"auto",cover:"coast"});
db.dispatch("POST","/api/sales/meetings",{id:"sample",title:"Supplier review",liveGPT:true});
const server=createMeetBotServer(undefined,db);
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.PITCH_BROWSER||"/usr/bin/google-chrome"});
const page=await browser.newPage({viewport:{width:1260,height:850}});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
page.setDefaultTimeout(6000);
const button=name=>page.getByRole("button",{name,exact:true});
const click=name=>button(name).click();
import JSZip from "jszip";
import {readFile} from "node:fs/promises";
const clientCalls=[];
page.context().on("request",r=>{if(r.url().includes("/api/sales/")&&r.frame()!==page.mainFrame())clientCalls.push(r.url());});
const drawer=page.locator("#pitch-studio");
const shot=async name=>{
  if(process.env.STUDIO_SCREENSHOT_DIR)await page.screenshot({path:process.env.STUDIO_SCREENSHOT_DIR+"/"+name+".png"});
};
try{
  await page.goto(origin+"/#slides/sample");
  await page.locator(".master-page").evaluate(img=>img.decode());
  assert.equal(await page.locator(".deck-side li").count(),12);
  await shot("pitch");
  await page.getByLabel("Contact or project").selectOption(id);
  await click("Link meeting");await click("Add contact");
  await page.getByLabel("Full name").fill("Rita Example");
  await page.getByLabel("Role",{exact:true}).fill("Procurement lead");
  await click("Save prospect");
  await button("Choose context for GPT").waitFor();
  const opened=page.context().waitForEvent("page");
  await click("Start pitch ↗");
  const audience=await opened;audience.setDefaultTimeout(8000);
  await audience.locator(".master-page").evaluate(img=>img.decode());
  await page.bringToFront();
  await page.locator(".deck-side li button").filter({hasText:"OKNO website tour"}).click();
  assert.equal(await audience.locator("video").count(),0);
  await click("Show selected");
  const playing=async n=>{
    await audience.bringToFront();
    await audience.waitForFunction(n=>{
      const v=document.querySelector("video");return v && new URL(v.src).pathname.endsWith("film"+n+".mp4")&&!v.hidden&&v.currentTime>.2&&v.videoWidth===1920;
    },n);
    await page.bringToFront();await click("Pause");
    await audience.waitForFunction(()=>document.querySelector("video").paused);
  };
  await playing(7);await click("Show next →");
  await audience.locator('.master-page[src$="slide8.png"]').waitFor();
  await click("Show next →");await playing(8);
  // Keep this test offline while exercising insertion and export of a generated draft.
  await page.route("**/api/studio/generate",route=>route.fulfill({json:{
    title:"Supplier comparison",body:"Compare supplier offers.",note:"Private customer question",
    film:{seconds:15,art:"group 0:230,15:990 360 0 1 1 1\nbg #091226\ncircle 0 0 45 #86CEFF\nend"}
  }}));
  await click("Animate");
  await drawer.getByLabel("What should we show?").fill("Show Orpo in fifteen seconds");
  assert.equal(await drawer.getByLabel("Approved example").inputValue(),"case-opro");
  await shot("prompt");
  await click("Generate animation");
  await drawer.locator("canvas").waitFor();await shot("draft");
  await drawer.getByText(/^Insert after/).click();
  await button("Show selected").waitFor();
  assert.equal(await audience.locator("canvas").count(),0);
  await click("Show selected");await audience.locator("canvas").waitFor();
  if(process.env.PITCH_RECORD){
    const download=page.waitForEvent("download",{timeout:25000});await click("Save video");
    const file=await download;await file.saveAs(process.env.PITCH_RECORD+"/"+file.suggestedFilename());
  }
  await click("Create slide");
  await drawer.getByLabel("What should we show?").fill("Map the intake process");
  await click("Write locally");await drawer.getByLabel("Slide text").fill("Start with a single request and confirm who reviews it.");
  await drawer.getByRole("button",{name:"Preview",exact:true}).click();
  await drawer.getByText(/^Insert after/).click();await button("Show selected").waitFor();
  await click("Show selected");await audience.getByText("Map the intake process").waitFor();
  assert.doesNotMatch(await audience.locator("body").innerText(),/Private|Rita|Procurement/);
  assert.deepEqual(clientCalls,[]);
  const download=page.waitForEvent("download",{timeout:16000});await click("Download PowerPoint");
  const ppt=await JSZip.loadAsync(await readFile(await (await download).path()));
  assert.equal(ppt.file(/^ppt\/slides\/slide\d+\.xml$/).length,14);
  assert.equal(ppt.file(/^ppt\/notesSlides\/.+xml$/).length,0);
  // Slide IDs in a customized deck follow presentation order, not the XML filenames.
  const rels=await ppt.file("ppt/_rels/presentation.xml.rels").async("string");
  for(const [index,film] of [[6,null],[7,7],[8,null],[9,8]]){
    const target=rels.match(new RegExp('Id="pitch'+index+'"[^>]*Target="([^"]+)"'))[1];
    const xml=await ppt.file("ppt/"+target).async("string");
    assert.equal(xml.includes("<a:videoFile"),!!film);
    if(!film)continue;
    assert.ok(ppt.file("ppt/media/film"+film+".mp4"));
    assert.ok(xml.includes('cmd="playFrom(0.0)"'));
    const slideLinks=await ppt.file("ppt/"+target.replace("slides/","slides/_rels/")+".rels").async("string");
    assert.ok(slideLinks.includes("film"+film+".mp4"));
  }
  await click("End presentation");
  await page.reload();await button("Create slide").waitFor();
  assert.equal(await page.locator(".deck-side li").count(),14);
  await page.setViewportSize({width:390,height:820});await click("Create slide");await shot("phone");
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.deepEqual(errors,[]);
  console.log("Pitch, linking, video control, private draft, export, persistence and phone width passed");
}catch(e){console.log(errors, (await page.locator("body").innerText()).slice(-650));await shot("error");throw e;}
finally{await browser.close();server.close();}
