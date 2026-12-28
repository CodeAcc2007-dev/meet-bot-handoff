import samples from "../../fixtures/deal-previews.json" with {type:"json"};
import {fixtureGPT} from "./live-fixture.mjs";
// Exercise the actual Chromium package against an isolated HTTPS agency workspace.
// Google Meet is represented by a fixture tab; speech is simulated and Codex is stubbed unless explicitly requested.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {cp,mkdtemp, readFile, rm, mkdir, writeFile} from "node:fs/promises";
import {createServer} from "node:https";
import {createServer as localServer} from "node:http";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {chromium} from "playwright";
import {WebSocket, WebSocketServer} from "ws";
import {createMeetBotServer} from "../../src/server.ts";
import {Sales} from "../../src/sales.ts";
process.env.MEET_BOT_PASSWORD = "fixture-only-pass-937";

const build = fileURLToPath(new URL("../../dist/extensions/chromium", import.meta.url));
const temp = await mkdtemp(join(tmpdir(), "meet-bot-chromium-"));
const key = join(temp, "key.pem"), cert = join(temp, "cert.pem");
const question = "Have you compared supplier offers for a construction project?";
let browser, https, speech;
try {
  execFileSync("openssl", ["req","-x509","-nodes","-newkey","rsa:2048","-days","1",
    "-subj","/CN=meet-agency.test","-addext","subjectAltName=DNS:meet-agency.test","-keyout",key,"-out",cert], {stdio:"ignore"});
  speech = new WebSocketServer({port:0,host:"127.0.0.1"});
  await once(speech,"listening");
  const realSpeech=process.argv.includes("--live-speech");
  const voiceFile=join(temp,"voice.wav");
  if(realSpeech){
    const raw=join(temp,"spoken.wav");
    execFileSync("espeak-ng",["-s","137","-v","en-us","-w",raw,"If you are listening to me and you are ready, say hi on the top of the box."]);
    execFileSync("ffmpeg",["-loglevel","error","-i",raw,"-af","adelay=1300,apad=pad_dur=2","-ar","48000","-ac","1",voiceFile]);
  }
  let receivedAudio = false;
  speech.on("connection", peer => peer.on("message", (bytes, binary) => {
    if (binary && !receivedAudio) {
      for (let i=0;i+1<bytes.length;i+=2) if (Math.abs(bytes.readInt16LE(i))>200) receivedAudio = true;
      if (receivedAudio) peer.send(JSON.stringify({type:"Results",channel_index:[1,2],is_final:true,speech_final:true,start:0,duration:1,
        channel:{alternatives:[{transcript:"If you can hear me, say hi on top."}]}}));
    }
    if (!binary && JSON.parse(bytes).type === "Finalize") peer.send(JSON.stringify({type:"Results",channel_index:[0,2],from_finalize:true}));
  }));
  const local=process.argv.includes("--local-pitch");
  if(local)process.env.MEET_BOT_LOCAL_TEST="1";
  https = local?localServer():createServer({cert:await readFile(cert), key:await readFile(key)});
  https.listen(local?4174:0,"127.0.0.1"); await once(https,"listening");
  const origin = (local?"http://127.0.0.1:":"https://meet-agency.test:") + https.address().port;
  const studio=local||process.argv.includes("--pitch");
  const extension=studio?join(temp,"pitch"):build;
  if(local){
    execFileSync("unzip",["-q",join(build,"../../pitch-extensions/meet-bot-chromium.zip"),"-d",extension]);
  }else if(studio){
    await cp(build,extension,{recursive:true});
    const configured=(await readFile(join(build,"workspace.js"),"utf8")).match(/const agency="([^"]+)"/)[1];
    for(const file of ["manifest.json","workspace.js","background.js","options.html","test-access.js"]){
      const text=await readFile(join(build,file),"utf8");
      await writeFile(join(extension,file),text.replaceAll(configured,file==="manifest.json"?"https://meet-agency.test":origin));
    }
  }
  const store=new Sales(":memory:",undefined,()=>true,undefined,false,fixtureGPT);
  const planned=[];
  const fixturePlanner=async input=>{
    const data=JSON.parse(input);
    if(data.lines[0].includes("architecture homepage")){
      return {kind:"website",instant:samples.website,summary:"Visitors can plan a consultation.",question:"",
        journey:"Choose a project and a call window.",design:"Use a residential photograph and a serif headline.",
        checks:"Confirm the selected window.",features:[{kind:"core",turn:1,detail:"Request a consultation."}]};
    }
    planned.push(data);
    const turn=Number(data.lines.findLast(line=>line.includes("shortlist vendors")).split(" ")[0]);
    return {...(data.lines.some(line=>line.includes("automate the shortlist"))?{kind:"automation",instant:samples.automation}:{}),summary:"Compare vendor offers and shortlist finalists.",question:"",
      journey:"Select a vendor and see the shortlist update.",design:"Readable table with a visible total.",
      checks:"Add a vendor, verify count one, remove the vendor and verify count zero.",
      features:[{kind:"core",turn,detail:"Shortlist a vendor and undo selection."}]};
  };
  const app = createMeetBotServer(realSpeech?undefined:() => new WebSocket("ws://127.0.0.1:" + speech.address().port), store, origin, fixturePlanner);
  const drafts=[];
  https.on("request",async (req,res)=>{
    if(!local || req.url!=="/api/studio/generate")return app.emit("request",req,res);
    let data="";
    for await(const part of req)data+=part;
    const brief=JSON.parse(data);
    res.setHeader("Content-Type","application/json");
    if(!brief.ticket){
      drafts.push(brief);
      return res.end(JSON.stringify({ticket:"fixture-animation"}));
    }
    assert.equal(brief.ticket,"fixture-animation");
    res.end(JSON.stringify({title:"Review",body:"Compare an offer.",note:"Who approves?",
      film:{seconds:10,art:"group 0:230,10:970 360 0 1 1 1\nbg #091226\ncircle 0 0 45 #86CEFF\nend"}}));
  });
  https.on("upgrade",(req,socket,head)=>app.emit("upgrade",req,socket,head));

  if(process.argv.includes("--live-codex"))throw Error("Run live delivery from the paired HTTPS workspace. See docs/04-codex-connector.md.");
  const hostFile="com.alphacode.meetbot_cloud.json";
  const hosts=join(temp,"profile/NativeMessagingHosts"),log=join(temp,"calls");
  await mkdir(hosts,{recursive:true});
  {
    const fake=join(temp,"test-host.mjs");
    await writeFile(fake,`#!${process.execPath}
      import {readSync,appendFileSync,existsSync,readFileSync} from "node:fs";
      const log=${JSON.stringify(log)},head=Buffer.alloc(4);
      readSync(0,head);
      const data=Buffer.alloc(head.readUInt32LE());
      readSync(0,data);
      const request=JSON.parse(data.toString());
      if(request.type==="start")appendFileSync(log,JSON.stringify(request)+"\\n");
      const result=Buffer.from(JSON.stringify({phase:request.type==="start"?"starting":existsSync(log)&&readFileSync(log,"utf8").includes(request.id)?"finished":"idle",paired:true,presenterNotes:true,studioVersion:2,deliveryOrigin:${JSON.stringify(origin)}}));
      head.writeUInt32LE(result.length);
      process.stdout.write(Buffer.concat([head,result]));
    `,{mode:0o700});
    await writeFile(join(hosts,hostFile),JSON.stringify({name:hostFile.slice(0,-5),description:"Test only",type:"stdio",path:fake,
      allowed_origins:["chrome-extension://jfclonjplcedophcoggmliplolcnbaml/"]}));
  }
  browser = await chromium.launchPersistentContext(join(temp,"profile"), {channel:"chromium",ignoreHTTPSErrors:true,
    ignoreDefaultArgs:["--mute-audio"],args:["--use-fake-device-for-media-stream",...(realSpeech?["--use-file-for-fake-audio-capture="+voiceFile+"%noloop"]:[]),"--enable-unsafe-extension-debugging","--no-proxy-server",
      "--host-resolver-rules=MAP meet-agency.test 127.0.0.1","--ignore-certificate-errors",
      "--disable-extensions-except="+extension,"--load-extension="+extension]});
  browser.setDefaultTimeout(9000);
  const worker = browser.serviceWorkers()[0] || await browser.waitForEvent("serviceworker");
  const id = new URL(worker.url()).hostname;
  const page = browser.pages()[0];
  // Pre-grant the agency host in this isolated profile. Headless mode cannot click Chrome's permission bubble.
  await page.goto("chrome://extensions");
  if(!studio)await page.evaluate(id => chrome.developerPrivate.addHostPermission(id, "https://meet-agency.test/*"), id);
  if(!local){
    // Supply the isolated test account through the existing workspace API.
    await page.goto(origin+"/fixture");
    const account=await page.evaluate(async origin=>{
      const auth={username:"alphacode",password:"fixture-only-pass-937"};
      const connect=data=>fetch("/api/auth/login",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
      if(!(await connect(auth)).ok)throw Error("Fixture web session unavailable");
      const {username,token}=await (await connect({...auth,client:"extension"})).json();
      return {origin,username,token};
    },origin);
    assert.ok(account.token);
    await worker.evaluate(account=>chrome.storage.local.set({account}),account);
  }
  await page.goto("chrome-extension://"+id+"/options.html");
  assert.equal(await page.locator("input,form").count(),0);
  if(!studio && !realSpeech){
    const route="/api/sales/meetings";
    const call=store.dispatch("POST",route,{title:"Private discovery"});
    store.dispatch("POST",route+"/"+call.id+"/turns",{id:"t1",start:0,speaker:"Client",text:"We need an architecture homepage to request consultations."});
    store.dispatch("POST",route+"/"+call.id+"/end");
    const review=await browser.newPage();
    await review.goto("chrome-extension://"+id+"/cloud.html?meeting="+call.id);
    await review.locator("#start").waitFor();
    await review.locator("#site summary").click();
    await review.locator("#site-mode").selectOption("existing");
    await review.locator("#site-query").fill("studio.design");
    await review.locator("#site-query").press("Enter");
    assert.ok(await review.locator("#plan").evaluate(el=>el===document.activeElement));
    await review.locator("#site-mode").selectOption("");
    await review.locator("#plan").click();
    await review.locator("#rehearse").waitFor();
    assert.match(await review.locator("#prompt").inputValue(),/^Website MVP/);
    const [preview]=await Promise.all([browser.waitForEvent("page"),review.locator("#rehearse").click()]);
    await preview.getByRole("heading",{name:samples.website.showcase.headline}).waitFor();
    assert.doesNotMatch(await preview.locator("body").innerText(),/Private discovery|Codex/);
    assert.equal((await preview.evaluate(()=>chrome.storage.session.get(null).then(v=>Object.keys(v).filter(k=>k.startsWith("rehearsal-"))))).length,0);
    await preview.close();
    await review.locator("#prompt").fill("Alternate website");
    assert.ok(await review.locator("#rehearse").isHidden());
    assert.equal(store.dispatch("GET",route+"/"+call.id).deliveries,undefined);
    await review.close();
    console.log("PASS saved website call → rehearsal tab, one-time handoff, no delivery, invalidation on edit");
  }
  const site = await browser.newPage();
  await site.goto(origin+"/#setup");
  if(local){
    await site.waitForFunction(()=>document.body.dataset.auth==="signed-in");
    assert.equal(await site.locator("#signin-form:visible,#signed-in-account:visible").count(),0);
    assert.doesNotMatch(await site.locator("body").innerText(),/sign in|sign out|username|password/i);
    assert.equal((await browser.cookies(origin)).length,0);
    assert.equal(await site.evaluate(async()=> (await fetch("/api/auth/login",{method:"POST"})).status),404);
  }
  assert.equal(await site.locator("#signin-form,#signout").count(),0);
  await site.getByRole("heading",{name:"Browser overlay"}).waitFor();
  assert.equal(await site.evaluate(async () => {
    const response = await fetch("/downloads/meet-bot-chromium.zip");
    const zip = new Uint8Array(await response.arrayBuffer());
    return String.fromCharCode(...zip.subarray(0,2));
  }),"PK");
  const cdp = await browser.browser().newBrowserCDPSession();
  await cdp.send("Browser.grantPermissions",{origin:"chrome-extension://"+id,permissions:["audioCapture"]});
  async function clickToolbar() {
    await page.bringToFront();
    const {targetInfos} = await cdp.send("Target.getTargets",{filter:[{type:"tab"},{exclude:true}]});
    const target = targetInfos.find(t=>t.url===page.url());
    assert.ok(target);
    await cdp.send("Extensions.triggerAction",{id,targetId:target.targetId});
  }
  const mockMeet = "https://meet.google.com/abc-defg-hjk";
  await page.route(mockMeet, route => route.fulfill({contentType:"text/html",body:`<title>Mock Meet call</title>
    <style>body{background:#242832;color:white;font:20px system-ui;margin:0}
    main{display:flex;gap:12px;padding:30vh 2vw 0}section{background:#464e5e;border-radius:18px;height:50vh;flex:1;display:grid;place-items:center}
    button{position:fixed;bottom:20px;left:50%}</style>
    <main><section>Client</section><section>AlphaCode AI</section></main>
    <button onclick="const a=new AudioContext(),o=a.createOscillator(),g=a.createGain();g.gain.value=.05;o.connect(g).connect(a.destination);o.start();o.stop(a.currentTime+.8)">Play sample call</button>`}));
  await page.goto(mockMeet);
  const panel = page.locator("#meet-bot-root");
  await clickToolbar();
  await panel.waitFor();
  assert.ok(await panel.evaluate(el=>el.shadowRoot === null));
  await clickToolbar();
  await panel.waitFor({state:"hidden"});
  await clickToolbar();
  await panel.waitFor();
  // Chromium's accessibility tree can drive trusted input inside the real closed shadow root.
  const session=await browser.newCDPSession(page);
  await session.send("DOM.enable");
  const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function find(label,timeout=12000){
    let tree;
    for (const end=Date.now()+timeout;Date.now()<end;){
      tree=(await session.send("Accessibility.getFullAXTree")).nodes;
      const match=tree.find(n=>n.name?.value===label || (label instanceof RegExp && label.test(n.name?.value)));
      if(match)return match;
      await sleep(120);
    }
    throw Error("Missing "+label+" in "+JSON.stringify(tree.filter(n=>n.name?.value).map(n=>n.name.value)));
  }
  async function click(label){
    const node=await find(label);
    const {model}=await session.send("DOM.getBoxModel",{backendNodeId:node.backendDOMNodeId});
    await page.mouse.click((model.border[0]+model.border[4])/2,(model.border[1]+model.border[5])/2);
  }
  async function latestCue(label){
    // Replies accumulate without interrupting the currently selected cue.
    for(let n=0;n<70;n++){
      const tree=(await session.send("Accessibility.getFullAXTree")).nodes;
      if(tree.some(t=>label.test(t.name?.value)))return;
      if(tree.some(t=>t.name?.value==="Latest suggestion"))await click("Latest suggestion");
      await sleep(140);
    }
    await find(label);
  }
  async function capture(name){
    if(process.env.MEETBOT_SCREENSHOTS)await panel.screenshot({path:join(process.env.MEETBOT_SCREENSHOTS,name+".png")});
  }
  await click("Collapse");
  await click("Expand");
  await click("Start transcription");
  await find("Listening");
  await find("Voice check passed",19000);
  await find("Hi");
  await capture("ready");
  console.log("PASS microphone check before the tab played any sound",realSpeech?"Deepgram synthetic file":"fake provider");
  if(studio){
    const opening=browser.waitForEvent("page");
    await click(/Open pitch & studio/);
    const rep=await opening;
    await rep.locator(".master-page").waitFor();
    const press=name=>rep.getByRole("button",{name,exact:true}).click();
    const openClient=browser.waitForEvent("page");
    await press("Start pitch ↗");
    const client=await openClient;
    await client.locator(".master-page").waitFor();
    const first=await client.locator(".master-page").getAttribute("src");
    assert.equal(await rep.locator(".deck-side li").count(),12);
    await press("Create slide");
    const studioPane=rep.locator("#pitch-studio");
    await studioPane.getByLabel("What should we show?").fill("Show Opro");
    await press("Use prepared slide");
    assert.match(await studioPane.getByLabel("Slide text").inputValue(),/shortlist/i);
    assert.equal(drafts.length,0);
    await studioPane.getByRole("button",{name:"Close",exact:true}).click();
    await page.bringToFront();
    await capture("live-tools");
    await click("Slide");
    await find("Write locally");await page.keyboard.insertText("Show Opro");
    await click("Use prepared slide");await click("Preview");
    await find("Add to end of deck");await capture("live-preview");
    await click("Add to end of deck");await find("Slide added · Page 13");
    await rep.locator(".deck-side li").nth(12).waitFor();
    assert.equal(await client.locator(".master-page").getAttribute("src"),first);
    // Hosted film grants, cancellation and the native bridge have a separate
    // isolated test in hosted-films.mjs. The local kit polls its own server.
    if(local){
      await click("Explainer");await find("Generate animation");
      await page.keyboard.insertText("Illustrate a buyer review");
      await capture("live-studio");
      await click("Generate animation");await click("Later");
      await find("Draft ready to review.",18000);
      await click("Resume explainer");await find("Replay");await capture("live-motion");
      await click("Add to end of deck");await find("Explainer added · Page 14");
      const last=rep.locator(".deck-side li").nth(13);
      await last.waitFor();
      assert.equal(await client.locator(".master-page").getAttribute("src"),first);
      assert.match(await rep.locator('.deck-side [aria-current=true]').innerText(),/AlphaCodeAI/);
      assert.equal(drafts.length,1);
      assert.match(drafts[0].request,/Illustrate a buyer review/);
      assert.doesNotMatch(JSON.stringify(drafts),/hear me|say hi|fixture-only-pass/i);
      await last.locator("button").click();
      await press("Show selected");
      await client.locator("canvas").waitFor();
      assert.doesNotMatch(await client.locator("body").innerText(),/Who approves|Illustrate a buyer review/);
    }
    await client.close();await rep.close();await page.bringToFront();
    await find("Listening");await click("Stop transcription");await find("Call finished");
    console.log("PASS isolated Meet pitch, prepared slide, audience isolation and continued capture");
  }else if(realSpeech){
    await click("Stop transcription");
    await find("Call finished");
    console.log("PASS speech check ended");
  }else{
  await page.getByRole("button",{name:"Play sample call"}).click();
  [...speech.clients][0].send(JSON.stringify({type:"Results",channel_index:[0,2],is_final:true,speech_final:true,start:2,duration:1,
    channel:{alternatives:[{transcript:question}]}}));
  const cue=(await find(/Mention how Opro Maldives/)).name.value;
  await find(/final choice to the team/);
  await find("GPT suggestion");
  assert.ok(receivedAudio);
  await capture("sales");
  const say=(transcript,start)=>[...speech.clients][0].send(JSON.stringify({type:"Results",channel_index:[0,2],is_final:true,speech_final:true,start,duration:1,
    channel:{alternatives:[{transcript}]}}));
  say("We need a dashboard to compare supplier quotes.",4);
  await find("Approve");
  await find("A dashboard to compare supplier quotes.");
  await capture("proposal");
  await click("Later");
  await click("Resume build");
  await click("Change");
  await find("What Codex will build");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("email jane@example.org");
  await find(/Remove sensitive details/);
  assert.ok((await find("Approve")).properties.some(p=>p.name==="disabled"&&p.value.value===true));
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("A test draft that will be withdrawn.");
  say("Drop that.",7);
  await latestCue(/Check which remaining feature/);
  assert.equal((await session.send("Accessibility.getFullAXTree")).nodes.some(n=>n.name?.value==="Approve"),false);
  say("We need a dashboard to shortlist vendors.",11);
  await click("Plan with GPT");
  await find("Compare vendor offers and shortlist finalists.");
  assert.equal(planned.length,1);
  assert.ok(planned[0].lines.some(l=>l.includes("Drop that.")));
  assert.equal(planned[0].reference,undefined);
  await capture("planned");
  await click("Change");
  const originalPlan=(await find("What Codex will build")).value?.value;
  assert.match(originalPlan,/Acceptance checks/);
  assert.ok(originalPlan.length>450);
  const edited=originalPlan+" Include three sample vendors.";
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(edited);
  await click("Later");
  await click("Resume build");
  assert.equal((await find("What Codex will build")).value?.value,edited);
  await capture("change");
  assert.equal(browser.pages().length,2);
  await click("Approve");
  await find(/Starting Codex Cloud|Codex is building/);
  say("Have you automated inspection reports before?",15);
  await latestCue(/Mention how Proofit/);
  {
    await find(/Starting Codex Cloud/,15000);
    const {delivery}=JSON.parse((await readFile(log,"utf8")).trim());
    assert.equal(delivery.origin,origin);
    for(const phase of ["submitted","running","retrieving","testing","publishing","verifying","ready"])
      store.deliveryEvent(delivery.id,delivery.key,{phase,html:"<!doctype html><html><button data-demo-action>Shortlist</button></html>",
        presenter:{say:"Compare the offers side by side.",steps:["Pick a supplier.","Click Shortlist.","Point out the updated count."],ask:"Who chooses the final supplier?"}});
  }
  await find(/Preview ready/,15000);
  await find("Open preview ↗");
  await find("How to present · Private");
  await find("Click Shortlist.");
  await find(/Who chooses the final supplier/);
  await capture("complete");
  await click("Back to suggestions");
  await find(/Mention how Proofit/);
  await click("Presenter notes");
  await find("Compare the offers side by side.");
  {
    const sent=(await readFile(log,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
    assert.equal(sent.length,1);
    assert.equal(sent[0].approved,true);
    assert.ok(sent[0].prompt.startsWith(edited+"\n\nDeliver the entire working MVP"));
    assert.ok(sent[0].prompt.includes("data-demo-action"));
    assert.ok(sent[0].prompt.includes("private presenter notes"));
    assert.ok(!sent[0].prompt.includes(sent[0].delivery.key));
  }
  assert.equal(browser.pages().length,2);
  console.log("PASS closed Meet overlay, related case, edit, later, withdrawal, approved text, continuing coaching and completion","fake native host");
  await page.evaluate(()=>{const h=document.createElement("h1");h.textContent="You’ve left the meeting";document.body.append(h);});
  await find("Call finished");
  await find("File in a new or existing project");
  console.log("PASS automatic Meet end");
  await click("More controls");
  const [recordPage]=await Promise.all([browser.waitForEvent("page"),click("Open meeting record")]);
  await recordPage.waitForURL(origin+"/#record/*");
  const record=recordPage.url();
  await recordPage.close();
  assert.equal(new URL(record).origin,origin);
  await site.goto(record);
  await site.locator("#record-body").getByText(question,{exact:true}).first().waitFor();
  await site.locator("#record-body").getByText(cue,{exact:true}).first().waitFor();
  await site.getByText("How to present · Private",{exact:true}).click();
  await site.getByText("Click Shortlist.",{exact:true}).waitFor();
  const guidePage=await browser.newPage();
  await guidePage.goto("chrome-extension://"+id+"/cloud.html?meeting="+record.split("#record/")[1]);
  await guidePage.locator("#presenter summary").click();
  await guidePage.getByText("Click Shortlist.",{exact:true}).waitFor();
  assert.match(await guidePage.locator("#presenter-context").innerText(),/Sample data only/);
  await guidePage.close();
  // Reuse this browser after audio capture. A caption run must not start the microphone or another speech connection.
  await page.reload();
  await clickToolbar();
  await panel.waitFor();
  await click("Plan MVP automatically");
  await click("Group call");
  await click("Our team");
  await page.keyboard.insertText("Maya, Ravi");
  await click("Clients");
  await page.keyboard.insertText("Maya, Uma");
  await click("Start transcription");
  await find(/Use unique Meet names/);
  await click("Clients");
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText("Uma, Lin, Noah");
  await capture("group-setup");
  await click("Start transcription");
  await find("Captions");
  await find(/Turn on captions in Meet/);
  await page.evaluate(()=>{
    const r=document.createElement("div");
    r.setAttribute("role","region");r.setAttribute("aria-label","Captions");r.id="cc";document.body.append(r);
  });
  const showRows=rows=>page.evaluate(rows=>{
    document.querySelector("#cc").replaceChildren(...rows.map(([name,text])=>{
      const row=document.createElement("div");
      const title=document.createElement("strong"),line=document.createElement("div");
      title.textContent=name;line.textContent=text;row.append(title,line);return row;
    }));
  },rows);
  const first=[["You","Shall we build a candidate portal?"],["Maya","Yes."],["Ravi","We need a payroll app."]];
  await showRows(first);
  await sleep(200);
  await showRows(first); // DOM redraw
  await latestCue(/GPT suggestion · Ravi · Our team/);
  const group=()=>store.dispatch("GET","/api/sales").meetings.find(m=>m.groupCall);
  assert.equal(group().turns.length,3);
  assert.deepEqual(group().actions,[]);
  assert.deepEqual(group().agreements,[]);
  await showRows([["Uma","Can we see an example?"],["Lin","I manage purchasing."],["Noah","We need a dashboard to shortlist vendors. Please automate the shortlist based on delivery dates."]]);
  await find("Approve");
  await latestCue(/GPT suggestion · Noah · Client/);
  await find("Compare vendor offers and shortlist finalists.");
  assert.equal(planned.length,2);
  assert.equal(planned[1].lines.length,6);
  await capture("group-live");
  const [run]=await Promise.all([browser.waitForEvent("page"),click("Open rehearsal")]);
  await run.getByText("Run automation").click();
  await run.getByText("Sample complete").waitFor();
  await run.close();
  await page.bringToFront();
  console.log("PASS live automation rehearsal from an approved planning request");
  await showRows([["Guest","Drop that."]]);
  await find(/Unassigned speaker/);
  await find("Keep this plan");
  assert.ok((await find("Approve")).properties.some(p=>p.name==="disabled"&&p.value.value===true));
  await click("Refresh plan");
  await find(/architecture and brief · 7 turns/);
  assert.equal(planned.length,3);
  await click("Stop transcription");
  await find("Call finished");
  for(let n=0;n<50 && !group().endedAt;n++)await sleep(120);
  const saved=group();
  assert.ok(saved.endedAt);
  assert.deepEqual(saved.turns.map(t=>[t.speaker,t.side]),[["You","agency"],["Maya","agency"],["Ravi","agency"],["Uma","client"],["Lin","client"],["Noah","client"],["Guest","unknown"]]);
  assert.deepEqual(saved.actions.map(a=>a.status),["proposed"]);
  assert.equal(saved.deliveries,undefined);
  assert.equal((await readFile(log,"utf8")).trim().split("\n").length,1);
  await site.goto(origin+"/#record/"+saved.id);
  await site.getByText("Noah · Client",{exact:true}).first().waitFor();
  await site.getByText("Ravi · Our team",{exact:true}).first().waitFor();
  await site.getByText("Guest · Unassigned",{exact:true}).first().waitFor();
  console.log("PASS Chromium three teammates, three clients, duplicate guard, guest, redraw, suggestions and saved sides");
  await site.goto(origin+"/#setup");
  await site.evaluate(()=>fetch("/api/auth/logout",{method:"POST"}));
  assert.equal(await site.evaluate(async () => (await fetch("/api/sales")).status),401);
  console.log("PASS Chromium "+browser.browser().version()+" packaged extension, automatic access, browser action, tab audio over WSS, cue and website meeting record");
  }
} finally {
  await browser?.close();
  https?.closeAllConnections(); https?.close();
  for (const client of speech?.clients || []) client.terminate();
  speech?.close();
  await rm(temp,{recursive:true,force:true});
}
