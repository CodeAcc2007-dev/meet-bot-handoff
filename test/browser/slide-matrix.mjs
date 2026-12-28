// Compare the actual shared canvas to the compact master. No provider or sales records.
import JSZip from "jszip";
import assert from "node:assert/strict";
import {once} from "node:events";
import {chromium} from "playwright";
import {mkdir,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {createMeetBotServer} from "../../src/server.ts";
import {Sales} from "../../src/sales.ts";
import {studioReferences,slideFrame} from "../../src/slides.ts";
import {initialKnowledge} from "../../src/sales-analysis.ts";
import {pitchExport} from "../../src/pitch-export.ts";
import {masterSlides} from "../../src/pitch.ts";
const out=process.env.MATRIX_DIR;
if(out)await mkdir(out,{recursive:true});
const db=Sales.fromSnapshot(),server=createMeetBotServer(undefined,db).listen(0,"127.0.0.1");
await once(server,"listening");
let browser;
try{
 browser=await chromium.launch({channel:"chromium"});
 const page=await browser.newPage({viewport:{width:960,height:540}});
 await page.goto("http://127.0.0.1:"+server.address().port+"/present");
 const refs=studioReferences(initialKnowledge).filter(r=>r.guide);
 const cases=[...refs.map(r=>({...r.guide.slide,id:r.id})),
   {id:"generic",title:"What happens after check-in?",body:"The guest scans a booking code. Reception can see which rooms are ready and which ones need attention."},
   {id:"long",title:"Review a warehouse shipment before dispatch to the depot",body:"A warehouse lead can open the oldest shipment, compare each parcel with the manifest and flag missing items. The team sees what changed and can check the remaining parcels before dispatch."}];
 const frames=[];
 for(const item of cases){
   const frame=slideFrame({...item,layout:"detail",reference:{id:item.id,signature:""},note:"INTERNAL_SPEAKER_NOTE"});
   frames.push(frame);
   const result=await page.evaluate(async ({item,frame})=>{
     const {showSlide}=await import("/present.js");
     const {frameFor}=await import("/studio.js");
     const root=document.getElementById("screen");
     showSlide(root,frame);
     await document.querySelector(".brand-art").decode();
     await document.fonts.ready;
     const text=[...root.querySelectorAll(".slide-canvas div")];
     const faults=[];
     for(const [i,box] of text.entries()){
       const rect=box.getBoundingClientRect();
       if(box.scrollHeight>rect.height+2 || box.scrollWidth>rect.width+2)faults.push([box.textContent,box.scrollHeight,rect.height]);
     }
     return {faults,match:JSON.stringify(frameFor({...item,reference:item.id},false).blocks)===JSON.stringify(frame.blocks)};
   },{item,frame});
   assert.ok(result.match);
   assert.deepEqual(result.faults,[],item.id+" overflows "+JSON.stringify(result.faults));
   if(out)await page.screenshot({animations:"disabled",path:join(out,item.id+".png")});
 }
 const deck=await pitchExport([...masterSlides().map(slideFrame),...frames]);
 const zip=await JSZip.loadAsync(deck);
 const slides=zip.file(/^ppt\/slides\/slide\d+\.xml$/);
 const values=(xml,pattern)=>new Set(Array.from(xml.matchAll(pattern),m=>m[1]));
 const masters={"case-opro":3,"case-opro-rfq":3,"case-proofit":5,"case-ohh-my-dog":5,"case-vivid":4,"case-okno":7};
 for(const [index,item] of cases.entries()){
   const ref=masters[item.id]??10;
   const original=await zip.file("ppt/slides/slide"+ref+".xml").async("string");
   const extra=await slides[masterSlides().length+index].async("string");
   for(const pattern of [/typeface="([^"]+)"/g,/srgbClr val="([^"]+)"/g])
     assert.deepEqual(values(extra,pattern),values(original,pattern),item.id+" design differs from master "+ref);
   assert.match(extra,/<a:srcRect /);
   assert.ok(!extra.includes("INTERNAL_SPEAKER_NOTE"));
 }
 if(out)await writeFile(join(out,"inspection.pptx"),deck);
 console.log("PASS",frames.length,"master-style slides, presenter/preview parity, artwork and text bounds");
}finally{await browser?.close();server.close();db.close();}
