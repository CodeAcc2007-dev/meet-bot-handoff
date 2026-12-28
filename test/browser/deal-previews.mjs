import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium,firefox} from "playwright";
import {createMeetBotServer} from "../../src/server.ts";
import {Sales} from "../../src/sales.ts";
import {readPreview} from "../../src/showcase.ts";
import samples from "../../fixtures/deal-previews.json" with {type:"json"};

const store=new Sales(":memory:",undefined,undefined,undefined,true);
const app=createMeetBotServer(undefined,store);
app.listen(0,"127.0.0.1");
await once(app,"listening");
const base="http://127.0.0.1:"+app.address().port;
try{
  for(const engine of [chromium,firefox]){
    const browser=await engine.launch();
    try{
      for(const width of [390,1366]){
        const reduced=width===390;
        const page=await browser.newPage({viewport:{width,height:850},reducedMotion:reduced?"reduce":"no-preference"});
        const errors=[];
        page.on("pageerror",error=>errors.push(error.message));
        page.setDefaultTimeout(6000);
        const fits=async()=>assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        for(const spec of [samples.website,samples.automation,{...samples.website,showcase:{...samples.website.showcase,theme:"bold"}}]){
          const id=spec.showcase.theme;
          await page.route("**/api/sales/projects/"+id+"/preview",route=>route.fulfill({json:readPreview(spec)}));
          await page.goto(base+"/#demo/"+id);
          await page.locator(".sc-"+id+" h1").waitFor();
          await page.evaluate(()=>document.fonts.ready);
          await page.evaluate(()=>scrollTo(0,0));
          await fits();
          if(process.env.DEAL_SHOTS && engine===chromium)
            await page.screenshot({path:process.env.DEAL_SHOTS+"/"+id+width+".png",fullPage:true});
          if(spec.kind==="website"){
            await page.getByText("Next view →").click();
            if(!reduced)assert.equal(await page.locator(".sc-slat").count(),8);
            await page.locator(".sc-shutter").waitFor({state:"detached"});
            assert.ok(await page.locator(".sc-hero .sc-second").isVisible());
            await page.locator(".sc-entry").last().click();
            assert.equal(await page.locator(".sc-desk h3").innerText(),spec.showcase.cases[1].name);
            await page.locator(".sc-option").first().click();
            await page.locator(".sc-copy button").click();
            assert.ok(await page.locator(".sc-intro h2").evaluate(el=>el===document.activeElement));
          }
          const run=page.locator(".sc-desk .sc-action");
          await run.click();
          await page.locator(".sc-done").first().waitFor();
          await page.locator(".sc-option").last().click();
          assert.equal(await page.locator(".sc-done").count(),0);
          await run.click();
          await page.getByText("Sample complete").waitFor();
          assert.equal(await page.locator(".sc-done").count(),3);
          assert.ok((await page.locator(".sc-outcome").innerText()).includes(spec.showcase.cases[1].events.at(-1)));
          if(spec.kind==="automation"){
            await page.locator(".sc-option").first().click();
            if(await run.isEnabled())await run.click();
            await page.getByText("Sample complete").waitFor();
            assert.equal(await page.locator(".sc-history>div").count(),2);
            if(process.env.DEAL_SHOTS && engine===chromium)
              await page.screenshot({path:process.env.DEAL_SHOTS+"/completed"+width+".png",fullPage:true});
          }
          await fits();
          await page.getByRole("button",{name:"Reset",exact:true}).click();
          assert.equal(await page.locator(".sc-done").count(),0);
        }
        assert.deepEqual(errors,[]);
        console.log("PASS",engine.name(),width,"hero, reduced motion setting, selected record, handoff and reset");
      }
    }finally{await browser.close();}
  }
}finally{app.close();store.close();}
