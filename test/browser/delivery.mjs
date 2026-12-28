import {chromium} from "playwright";
import {once} from "node:events";
import assert from "node:assert/strict";
import {createMeetBotServer} from "../../src/server.ts";
import {Sales} from "../../src/sales.ts";
import {extractDemo,extractPackage,report,testDemo} from "../../connector/delivery.mjs";
import {readFileSync} from "node:fs";

const source=process.argv[2]? readFileSync(process.argv[2],"utf8"):
  '<!doctype html><html><body><button data-demo-action onclick="this.textContent=1">Shortlist &amp; compare</button><script></script></body></html>';
const html=extractDemo(source);
assert.deepEqual(extractPackage(source),{html});
assert.deepEqual(extractPackage("```json\n{broken\n```\n```html\n"+html+"\n```"),{html});
assert.throws(()=>extractPackage("```json\n{}\n```\n```html\n"+html+html+"\n```"));
const example=icon=>'<!doctype html><html><body><button data-demo-action><svg>'+icon+'</svg></button><script></script></body></html>';
for(const icon of ['<use href="#mark"/>',"<use href='#icon-1'></use>",
  '<use href="#${id}"/>','<use href="#arch" x="35"/>','<use x="-55" href="#window" y="3"/>','<use xlink:href="#mark"/>']){
  assert.equal(extractDemo(example(icon)),example(icon));
}
for(const unsafe of ['<a href="#mark">Go</a>', '<use href="https://example.org/icons.svg#mark"/>',
  '<use href="//example.org/icon"/>','<use xlink:href="/icons.svg#mark"/>','<use href="javascript:void(0)"/>','<use href="#mark" href="/other"/>',
  '<use href="#mark" xlink:href="/outside"/>','<use href="#mark" href="#two"/>',
  '<use href="#mark"/><a href="/next">Go</a>']){
  assert.throws(()=>extractDemo(example(unsafe)),/Invalid offline demo/);
}
const architectural=readFileSync(new URL("../../fixtures/repair-demo.html",import.meta.url),"utf8").trim();
assert.throws(()=>extractDemo(example(""),true),/Missing proposed architecture/);
await testDemo(chromium,extractDemo(architectural,true),undefined,true);
const receipt=`<!doctype html><html><body>
<main><button data-demo-action onclick="this.parentElement.textContent='12 reserved. Receipt ready.'">Confirm</button></main>
<button data-demo-architecture onclick="const diagram=document.querySelector('section');diagram.hidden=!diagram.hidden">How it works</button>
<section data-demo-flow hidden>Proposed architecture · Buyer confirms shipment → stock is reserved → simulated receipt</section>
<script></script></body></html>`;
await testDemo(chromium,extractDemo(receipt,true),undefined,true);
const brokenReturn=receipt.replace("!diagram.hidden","!diagram.hidden;if(diagram.hidden)document.querySelector('main').hidden=true");
await assert.rejects(testDemo(chromium,brokenReturn,undefined,true),/Cannot return to customer view/);
await assert.rejects(testDemo(chromium,architectural.replace("Proposed architecture","Diagram"),undefined,true),/Incomplete architecture view/);
const actionVariable=example("").replace("<script>",'<script>const action = document.querySelector("button");');
assert.equal(extractDemo(actionVariable),actionVariable);
for(const attr of ['action="/post"','formaction = "/post"']){
  assert.throws(()=>extractDemo(example("").replace("data-demo-action","data-demo-action "+attr)),/Invalid offline demo/);
}
assert.throws(()=>extractDemo("Download the files at example.org"));
assert.throws(()=>extractDemo(html.replace("</html>","<iframe></iframe></html>")));
assert.throws(()=>extractDemo(html+html));
await assert.rejects(testDemo(chromium,'<!doctype html><html><button data-demo-action>Does nothing</button></html>'),/Interaction failed/);
const dynamicIcon=example('<use href="#missing"/>').replace("<button data-demo-action>",'<button data-demo-action onclick="this.textContent=1">Shortlist');
await assert.rejects(testDemo(chromium,dynamicIcon),/Invalid local SVG reference/);
const store=new Sales(":memory:",undefined,undefined,undefined,true);
const app=createMeetBotServer(undefined,store);
app.listen(0,"127.0.0.1");
await once(app,"listening");
const origin="http://127.0.0.1:"+app.address().port;
try{
  const create=await fetch(origin+"/api/sales/meetings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title:"Fictional example"})});
  const {id}=await create.json();
  const {id:projectId}=store.dispatch("POST","/api/sales/portfolio",{name:"Fictional suppliers",company:"",summary:"",stage:"auto",cover:"ridge",repos:[],deployments:[]});
  store.dispatch("POST","/api/sales/meetings/"+id+"/project",{projectId,previous:null});
  const path=origin+"/api/sales/meetings/"+id+"/deliveries";
  const claim=await fetch(path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({approved:true,publicPreview:true,actionId:""})});
  const {job,key}=await claim.json();
  const config={origin,id:job.id,key};
  await assert.rejects(report({...config,key:"0".repeat(48)},"submitted"));
  for(const phase of ["submitted","running","retrieving","testing"])await report(config,phase);
  const viewers=await chromium.launch({channel:"chromium",chromiumSandbox:true});
  try{
    const record=await viewers.newPage({viewport:{width:390,height:850}});
    const project=await viewers.newPage();
    await Promise.all([record.goto(origin+"/#record/"+id),project.goto(origin+"/#project/"+projectId)]);
    for(const page of [record,project])await page.getByText("Checking demo file").waitFor({timeout:7500});
    store.dispatch("POST","/api/sales/meetings/"+id+"/end");
    await testDemo(chromium,html);
    await report(config,"publishing");
    const result=await report(config,"verifying",{html});
    const url=origin+result.path;
    await testDemo(chromium,html,url);
    const notes={say:"See which offers made the cut.",steps:["Choose an offer.","Click Shortlist.","Check the total."],ask:"Who reviews these offers?"};
    const packaged=extractPackage("```json\n"+JSON.stringify(notes)+"\n```\n```html\n"+html+"\n```");
    assert.equal(packaged.html,html);
    await report(config,"ready",{presenter:packaged.presenter});
    assert.ok(!(await (await fetch(url)).text()).includes(notes.say));
    for(const page of [record,project]){
      await page.locator('a[href="'+result.path+'"]').waitFor({timeout:12000});
      await page.getByText("How to present · Private",{exact:true}).click();
      await page.getByText(notes.steps[1],{exact:true}).waitFor();
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    }
    await project.getByText("Prototype ready",{exact:true}).first().waitFor({timeout:5000});
    record.once("dialog",dialog=>dialog.accept());
    await record.getByRole("button",{name:"Remove link"}).click();
    await record.getByText("Preview removed").waitFor({timeout:5000});
    assert.equal(await record.getByText(notes.steps[1]).count(),0);
    assert.equal((await fetch(url)).status,404);
    console.log("PASS signed events, desktop and phone interaction, post-call sync across project and record, sandboxed URL, revocation");
  }finally{await viewers.close();}
}finally{app.close();store.close();}
