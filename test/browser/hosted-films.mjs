// Production extension and real Studio UI, without a deployment or user data.
// Simulate only native messaging, the private upload grant and video transport.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
const ext=resolve("dist/extensions/chromium");
const origin=new URL(JSON.parse(readFileSync(ext+"/manifest.json")).host_permissions[0]).origin;
const ctx=await chromium.launchPersistentContext("",{channel:"chromium",
  args:["--disable-extensions-except="+ext,"--load-extension="+ext]});
try{
  const worker=ctx.serviceWorkers()[0]??await ctx.waitForEvent("serviceworker");
  await worker.evaluate(async origin=>{
    await chrome.storage.local.set({account:{origin,token:"a".repeat(43),username:"test",paired:true}});
    self.starts=0;self.grants=0;
    const pathname="films/"+"c".repeat(48)+".mp4";
    self.fetch=async(url,options)=>{
      if(url!==origin+"/api/studio/film-upload" || !options.headers.Authorization)throw Error("Unexpected request");
      self.grants++;
      return Response.json({pathname,token:"mock-one-object-grant"});
    };
    chrome.runtime.sendNativeMessage=async(name,payload)=>{
      if(name!=="com.alphacode.meetbot_cloud")throw Error("Unexpected host");
      if(payload.type==="start"){
        if(!payload.approved || payload.film.token!=="mock-one-object-grant" || payload.film.request!=="A lunar eclipse" || payload.film.origin!==origin)throw Error("Wrong approval");
        self.starts++;self.task=payload.id;return {phase:"starting"};
      }
      if(payload.type!=="status")throw Error("Unexpected message");
      const finished=self.task===payload.id;
      return {phase:finished?"finished":"idle",studioVersion:2,deliveryOrigin:origin,
        draft:finished?{title:"Lunar eclipse",body:"The moon enters the shadow.",note:"Which orbit?",film:{seconds:15,video:"/"+pathname}}:undefined};
    };
  },origin);
  const page=ctx.pages()[0];
  const errors=[];page.on("pageerror",e=>errors.push(e.message));
  await page.route("**/*",r=>{
    const url=new URL(r.request().url()),path=url.pathname;
    if(url.origin!==origin)return r.abort();
    if(path==="/")return r.fulfill({contentType:"text/html",body:'<main></main>'});
    if(path.startsWith("/films/"))return r.fulfill({status:404});
    if(!/^\/[a-z]+[0-9]*\.js$/.test(path))return r.abort();
    return r.fulfill({path:path==="/mp4.js"?"node_modules/mp4-muxer/build/mp4-muxer.mjs":"web"+path,contentType:"text/javascript"});
  });
  page.setDefaultTimeout(10000);
  await page.goto(origin+"/#slides/test");
  await page.waitForFunction(()=>document.documentElement.dataset.meetBotStudio==="2");
  await page.evaluate(async()=>{
    const {createStudio}=await import("/studio.js");
    const controller=new AbortController();
    const studio=createStudio(document.querySelector("main"),()=>({references:[],slides:[{id:"1",title:"Start"}]}),
      (action,values)=>{window.saved={action,values}},controller.signal);
    studio.open("1","motion");
  });
  await page.getByLabel("What should we show?").fill("A lunar eclipse");
  page.once("dialog",d=>d.dismiss());
  await page.locator("#generate-film").click();
  await page.getByText(/Request cancelled/).waitFor();
  assert.equal(await worker.evaluate(()=>self.starts),0);
  page.once("dialog",d=>d.accept());
  await page.locator("#generate-film").click();
  await page.getByRole("button",{name:/^Insert after/}).click();
  assert.equal(await page.evaluate(()=>window.saved.values.film.video),"/films/"+"c".repeat(48)+".mp4");
  assert.deepEqual(await worker.evaluate(()=>[self.starts,self.grants]),[1,1]);
  const check=await worker.evaluate(async()=>{
    const account=await savedAccount();
    const meetingId="test-meeting",req={meetingId,operation:"generate"};
    const original=status;
    self.status=async()=>({phase:"live",meetingId});
    try{
      const draft=await liveStudio({...req,brief:{kind:"motion",approved:true,request:"A lunar eclipse"}},1,account);
      if(!draft.ticket)throw Error("Missing task");
      const result=await liveStudio({...req,brief:{ticket:draft.ticket}},1,account);
      const retry=await liveStudio({...req,brief:{ticket:draft.ticket}},1,account);
      return [result.film.video,retry.film.video,self.starts,self.grants];
    }finally{self.status=original;}
  });
  const video="/films/"+"c".repeat(48)+".mp4";
  assert.deepEqual(check,[video,video,2,2]);
  console.log("PASS hosted live overlay dispatch and duplicate polls");
  assert.deepEqual(errors,[]);
  console.log("PASS HTTPS web to packaged extension, cancellation and one confirmed task, poll, save");
}finally{await ctx.close();}
