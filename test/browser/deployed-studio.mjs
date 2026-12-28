// One real, billable generation on the deployment. Never run as a unit test.
import assert from "node:assert/strict";
import {chromium} from "playwright";

if(process.env.MEET_BOT_TEST_STUDIO!=="1")throw Error("Set MEET_BOT_TEST_STUDIO=1 to authorize one hosted generation.");
const browser=await chromium.launch({channel:"chromium"});
try{
  const page=await browser.newPage();
  const click=(name,root=page)=>root.getByRole("button",{name,exact:true}).click();
  await page.goto("https://alphacode-meetbot.vercel.app/#presentation");
  const order=page.locator(".deck-side li button");
  await order.nth(11).waitFor();
  assert.equal(await order.count(),12);
  const [audience]=await Promise.all([page.context().waitForEvent("page"),click("Present ↗")]);
  await audience.locator('.master-page[src$="slide1.png"]').waitFor();
  await page.bringToFront();
  await order.last().click();
  await click("Animate");
  const editor=page.locator("#pitch-studio");
  await editor.getByRole("textbox",{name:"What should we show?"}).fill("Six second vector animation of a red sailboat on a lake, moving across the water as the moon rises above the mountains. No words.");
  const start=Date.now();
  await click("Generate animation",editor);
  await editor.locator("canvas,.deck-message:not(:empty)").first().waitFor({timeout:175000});
  assert.equal(await editor.locator(".deck-message").textContent(),"");
  console.log("Draft ready in",Date.now()-start,"ms");
  await editor.getByText(/^Insert after/).click();
  await order.nth(12).waitFor();
  assert.equal(await audience.locator('.master-page[src$="slide1.png"]').count(),1);
  await click("Show selected");
  const frame=()=>audience.locator("canvas").evaluate(canvas=>canvas.toDataURL());
  const initial=await frame();
  await audience.waitForTimeout(2200);
  assert.ok(initial!==await frame(),"Public canvas should animate");
  await audience.close();
  await page.reload();
  await order.nth(12).click();
  await click("Remove from deck");
  await order.nth(12).waitFor({state:"detached"});
  assert.equal(await order.count(),12);
  console.log("PASS no-login animation, private insertion, client playback and removal");
}finally{await browser.close();}
