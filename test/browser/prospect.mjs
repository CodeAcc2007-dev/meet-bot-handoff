// Exercise the real website with an isolated sales database and fictional details.
import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium} from "playwright";
import {Sales} from "../../src/sales.ts";
import {createMeetBotServer} from "../../src/server.ts";

const db=Sales.fromSnapshot();
const call="/api/sales/meetings/sample";
const {id}=db.dispatch("POST","/api/sales/portfolio",{name:"Supply review",company:"Sample Resorts",
  repos:[],deployments:[],summary:"",stage:"auto",cover:"coast"});
db.dispatch("POST","/api/sales/meetings",{id:"sample",title:"Supplier review",liveGPT:true});
const server=createMeetBotServer(undefined,db);
server.listen(0,"127.0.0.1");
await once(server,"listening");
const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({channel:"chromium"});
const page=await browser.newPage({viewport:{width:1260,height:850}});
const errors=[];
page.on("pageerror",error=>errors.push(error.message));
page.setDefaultTimeout(6000);
const button=name=>page.getByRole("button",{name,exact:true});
const click=name=>button(name).click();
const dialog=page.locator("#project-dialog");
const field=label=>dialog.getByLabel(label,{exact:true});
const snap=async name=>{
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
  if(process.env.STUDIO_SCREENSHOT_DIR)
    await page.screenshot({path:process.env.STUDIO_SCREENSHOT_DIR+"/"+name+".png"});
};
try {
  await page.goto(origin+"/#project/"+id);
  await click("Add prospect");
  await field("Full name").fill("Rita Example");
  assert.equal(await field("Company").inputValue(),"Sample Resorts");
  await field("Email").fill("rita@example.org");
  await field("Phone").fill("+1 202 555 0142");
  await field("Role").fill("Purchasing lead");
  await field("What matters to this buyer?").fill("Compare quotes across three properties");
  await snap("prospect");
  await click("Save prospect");
  await button("View prospect").waitFor();
  await page.reload();
  await click("View prospect");
  assert.equal(await field("Full name").inputValue(),"Rita Example");
  await click("Cancel");
  await page.goto(origin+"/#record/sample");
  await click("Link to project");
  await dialog.getByRole("combobox").selectOption(id);
  await click("Save link");
  await click("Review call context");
  const role=dialog.getByRole("checkbox",{name:/Role/});
  await role.waitFor();
  assert.equal(await dialog.getByRole("checkbox",{checked:true}).count(),0);
  assert.equal(await button("Use for this call").isDisabled(),true);
  assert.doesNotMatch(await dialog.innerText(),/Rita|rita@|0142/);
  await role.check();
  await dialog.getByRole("checkbox",{name:/Buyer priority/}).check();
  await snap("context");
  await page.setViewportSize({width:375,height:812});
  await snap("context-mobile");
  await click("Use for this call");
  await button("Call context on · Review").waitFor();
  assert.deepEqual(db.dispatch("GET",call).prospectGrant.fields,["role","goal"]);
  await page.reload();
  await click("Call context on · Review");
  await click("Clear selection");
  await click("Stop sharing");
  await button("Review call context").waitFor();
  assert.equal(db.dispatch("GET",call).prospectGrant,undefined);
  await page.goto(origin+"/#project/"+id);
  await click("View prospect");
  await field("Role").waitFor();
  await snap("prospect-mobile");
  page.once("dialog",d=>d.accept());
  await click("Remove");
  await button("Add prospect").waitFor();
  assert.equal(db.dispatch("GET","/api/sales/portfolio/"+id+"/prospect").contact,null);
  assert.deepEqual(errors,[]);
  console.log("PASS prospect editing, link, selective GPT context, mobile, revoke, removal");
}finally{
  await browser.close();
  server.close();db.close();
}
