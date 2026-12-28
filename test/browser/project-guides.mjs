// Run with the local pitch package on an unused 4174. No provider credentials.
import assert from "node:assert/strict";
import {once} from "node:events";
import {createServer} from "node:http";
import {resolve} from "node:path";
import {chromium} from "playwright";
import {Sales} from "../../src/sales.ts";
import {createMeetBotServer} from "../../src/server.ts";

process.env.MEET_BOT_LOCAL_TEST="1";
const origin="http://127.0.0.1:4174";
const store=Sales.fromSnapshot();
const app=createMeetBotServer(undefined,store,origin);
const briefs=[],lookups=[];
const server=createServer(async(req,res)=>{
  if(req.url==="/api/suggestions"){
    let raw="";for await(const chunk of req)raw+=chunk;
    lookups.push(JSON.parse(raw));
    res.writeHead(200,{"Content-Type":"application/json"});
    return res.end(JSON.stringify({kind:"follow_up",text:"Confirm the repository spelling.",evidence:[]}));
  }
  if(req.url!=="/api/studio/generate")return app.emit("request",req,res);
  let raw="";
  for await(const chunk of req)raw+=chunk;
  briefs.push(JSON.parse(raw));
  res.writeHead(200,{"Content-Type":"application/json"});
  res.end(JSON.stringify({title:"Example",body:"Preview.",note:"Private question.",
    film:{seconds:10,art:"group 0:230,10:970 360 0 1 1 1\nbg #091226\ncircle 0 0 45 #86CEFF\nend"}}));
}).listen(4174,"127.0.0.1");
await once(server,"listening");
const ext=resolve("dist/pitch-extensions/chromium");
let browser;
try{
  browser=await chromium.launchPersistentContext("",{channel:"chromium",args:[
    "--enable-unsafe-extension-debugging","--disable-extensions-except="+ext,"--load-extension="+ext
  ]});
  browser.setDefaultTimeout(6000);
  const page=browser.pages()[0];
  const errors=[];
  browser.on("weberror",e=>errors.push(e.error().message));
  const button=(name,scope=page)=>scope.getByRole("button",{name,exact:true});
  await page.goto(origin+"/#presentation");
  await button("Create slide").click();
  const drawer=page.locator("#pitch-studio");
  const ask=drawer.getByLabel("What should we show?");
  const source=drawer.getByLabel("Approved example");
  for(const [prompt,id] of [
    ["Opro","case-opro"],["Explain Orpo RFQ","case-opro-rfq"],["OKNO","case-okno"],
    ["Oh my dog","case-ohh-my-dog"],["Vivid Design Studio","case-vivid"],["Proofit","case-proofit"],
    ["Profit margin",""],["Vivid colours",""],["OPRO and OKNO",""],["Without Proofit",""]
  ]){
    await ask.fill(prompt);
    assert.equal(await source.inputValue(),id,prompt);
  }
  await ask.fill("Show OKNO");
  await drawer.getByText("Review project details to send").click();
  assert.match(await drawer.innerText(),/Forza/);
  assert.match(await drawer.innerText(),/SQLite/);
  await button("Use prepared slide",drawer).click();
  assert.match(await drawer.getByLabel("Slide text").inputValue(),/Forza/);
  await button("Preview",drawer).click();
  await drawer.getByText(/^Insert after/).click();
  await page.locator(".deck-side li").nth(12).waitFor();
  assert.equal(briefs.length,0);
  assert.equal(store.dispatch("GET","/api/sales").meetings.length,0);
  console.log("PASS standalone matching, local slide, no model request or meeting created");

  const meet="https://meet.google.com/tst-live-mvp";
  await page.route(meet,r=>r.fulfill({contentType:"text/html",body:"<title>Mock meeting</title><main>Meeting</main>"}));
  await page.goto(meet);
  await page.locator("#meet-bot-root").waitFor({state:"attached"});
  const worker=browser.serviceWorkers()[0]||await browser.waitForEvent("serviceworker");
  const cdp=await browser.browser().newBrowserCDPSession();
  const target=(await cdp.send("Target.getTargets",{filter:[{type:"tab"},{exclude:true}]})).targetInfos.find(t=>t.url===meet);
  await cdp.send("Extensions.triggerAction",{id:new URL(worker.url()).hostname,targetId:target.targetId});
  const ax=await browser.newCDPSession(page);
  async function find(name){
    let nodes;
    for(let i=0;i<45;i++){
      nodes=(await ax.send("Accessibility.getFullAXTree")).nodes;
      const item=nodes.find(n=>n.name?.value?.trim()===name);
      if(item)return item;
      await page.waitForTimeout(120);
    }
    throw Error("Missing "+name+" in "+JSON.stringify(nodes.map(n=>n.name?.value).filter(Boolean)));
  }
  async function click(name){
    const backendNodeId=(await find(name)).backendDOMNodeId;
    await ax.send("DOM.scrollIntoViewIfNeeded",{backendNodeId});
    await page.waitForTimeout(160);
    const {model}=await ax.send("DOM.getBoxModel",{backendNodeId});
    await page.mouse.click((model.border[0]+model.border[4])/2,(model.border[1]+model.border[5])/2);
  }
  await click("Look up named GitHub projects");
  await click("Use Meet captions");
  await click("Start transcription");
  await find("Slide");
  await worker.evaluate(async meet=>{
    const tab=(await chrome.tabs.query({})).find(t=>t.url===meet);
    const current=await status(tab.id);
    for(const [turnId,turn] of [["a","The client is confidential"],["b","How does Cellbird work?"]]){
      await chrome.tabs.sendMessage(tab.id,{type:"meet-bot:transcription-state",state:{...current,turn,turnId}});
    }
  },meet);
  await find("Confirm the repository spelling.");
  const meetingId=store.dispatch("GET","/api/sales").meetings[0].id;
  assert.deepEqual(lookups,[{question:"Cellbird",mode:"github",approved:true,meetingId}]);
  console.log("PASS spoken lookup sends only the public project name");
  for(const [action,query,mode] of [["GitHub","expressjs/express","github"],["Web search","Express JS","web"]]){
    await click("More controls");
    await click("Ask a different question");
    await find(action);
    await page.keyboard.press("Control+a");
    await page.keyboard.insertText(query);
    await click(action);
    await find("Confirm the repository spelling.");
    assert.deepEqual(lookups.at(-1),{question:query,mode,approved:true,meetingId});
  }
  console.log("PASS manual GitHub and Web search choices in the installed overlay");
  await click("Slide");
  await find("Write locally");
  await page.keyboard.insertText("Show Proofit");
  await click("Use prepared slide");
  await click("Preview");
  await click("Add to end of deck");
  await find("Slide added · Page 13");
  await click("Explainer");
  await find("Generate animation");
  await page.keyboard.insertText("Show how Oh My Dog tracks an adoption");
  await click("Generate animation");
  await click("Add to end of deck");
  await find("Explainer added · Page 14");
  assert.equal(briefs.length,1);
  assert.match(briefs[0].facts,/fictional listings/);
  assert.match(briefs[0].facts,/PostgreSQL/);
  assert.match(briefs[0].facts,/Illustration idea/);
  assert.doesNotMatch(briefs[0].facts,/Proofit|OKNO|OPRO/);
  const slides=store.dispatch("GET","/api/sales").meetings[0].deck.slides;
  assert.match(slides[12].body,/inspector/);
  assert.equal(slides[13].reference.id,"case-ohh-my-dog");
  assert.doesNotMatch(JSON.stringify(slides),/PostgreSQL|Illustration idea/);
  assert.deepEqual(errors,[]);
  console.log("PASS packaged mock Meet, prepared Proofit slide, isolated Ohh My Dog animation brief and simulated video append");
}finally{
  await browser?.close();
  server.close();
  store.close();
}
