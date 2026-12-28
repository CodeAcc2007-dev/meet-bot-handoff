// Read-only acceptance check. Use the hosted site, without starting a local server.
import assert from "node:assert/strict";
import {chromium} from "playwright";

const base="https://alphacode-meetbot.vercel.app";
const browser=await chromium.launch({channel:"chromium"});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(25000);
  await page.goto(base);
  await page.getByRole("link",{name:"Presentation",exact:true}).click();
  const order=page.locator(".deck-side li button");
  await order.first().waitFor();
  assert.equal(await order.count(),12,"The sidebar must open the twelve-page master");
  assert.equal(await page.locator("#signin-form,input[type=password]").count(),0);
  for(let n=1;n<=10;n++){
    await order.nth(n-1+(n>7?1:0)+(n>8?1:0)).click();
    await page.waitForFunction(number=>{
      const img=document.querySelector(".master-page");
      return img?.src.endsWith("/slide"+number+".png") && img.naturalWidth>0;
    },n);
  }
  console.log("PASS sidebar and all ten slide images");
  await order.nth(6).click();
  const [client]=await Promise.all([page.context().waitForEvent("page"),page.getByRole("button",{name:"Present ↗"}).click()]);
  for(const n of [7,8]){
    if(n===8)await page.getByRole("button",{name:"Show next →"}).click();
    await client.locator('.master-page[src$="slide'+n+'.png"]').waitFor();
    await page.getByRole("button",{name:"Show next →"}).click();
    await client.waitForFunction(number=>{
      const video=document.querySelector("video");
      return video && new URL(video.src).pathname.endsWith("/film"+number+".mp4") && !video.paused && video.currentTime>0.5 && video.videoWidth>0;
    },n);
    console.log("PASS audience playback",n,await client.locator("video").evaluate(v=>[v.videoWidth,v.videoHeight]));
  }
  await client.close();
  await page.reload();
  await order.first().waitFor();
  assert.equal(await order.count(),12);
  console.log("PASS twelve slides after reload");
}finally{await browser.close();}
