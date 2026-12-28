import {pitchRoot} from "./pitch.ts";
import {existsSync} from "node:fs";
import {pitchExport} from "./pitch-export.ts";
import PowerPoint from "./pptx.cjs";
import {readFileSync} from "node:fs";
import type {projected} from "./slides.ts";

export async function powerpoint(frames:ReturnType<typeof projected>){
  if(frames.some(frame=>frame.master))return pitchExport(frames);
  const ppt=new PowerPoint();
  ppt.layout="LAYOUT_WIDE";
  ppt.author="AlphaCode AI";
  ppt.title=frames[0].blocks[1].text;
  for(const frame of frames){
    const slide=ppt.addSlide();
    slide.background={color:frame.background};
    for(const art of [frame.image,frame.image?.logo]){
      if(!art || !existsSync(new URL(art.file,pitchRoot)))continue;
      const data="image/"+(art.file.endsWith(".png")?"png":"jpeg")+";base64,"+readFileSync(new URL(art.file,pitchRoot)).toString("base64");
      const [l,t,r,b]=art.crop;
      const w=art.w/72/(1-(l+r)/100000),h=art.h/72/(1-(t+b)/100000);
      slide.addImage({data,x:art.x/72,y:art.y/72,w,h,sizing:{type:"crop",x:l*w/100000,y:t*h/100000,w:art.w/72,h:art.h/72}});
    }
    for(const b of frame.blocks){
      if(frame.steps&&b===frame.blocks[2])continue;
      slide.addText(b.text,{x:b.x/72,y:b.y/72,w:b.w/72,h:b.h/72,fontFace:b.font??(b.serif?"Times New Roman":"Arial"),fontSize:b.pt,
        ...(frame.photo && b.pt===11?{hyperlink:{url:"https://creativecommons.org/licenses/by-sa/4.0/"}}:{}),bold:b.bold,italic:b.serif,color:b.ink,margin:0,paraSpaceAfter:0,paraSpaceBefore:0,valign:"top",fit:"shrink"});
    }
    if(frame.steps){
      slide.addText(frame.steps.join("   →   "),{x:.75,y:3.75,w:11.7,h:1.75,fontFace:"Arial",fontSize:22,color:"003DFF",fit:"shrink"});
      slide.addText(frame.blocks[2].text,{x:.75,y:5.6,w:11.7,h:1.5,fontFace:"Arial",fontSize:18,color:"091226",fit:"shrink"});
    }
    if(frame.table){
      slide.addTable(frame.table.map((row,i)=>row.map(text=>({text,options:{bold:!i,color:i?"0F2343":"215D87"}}))),
        {x:59/72,y:191/72,w:840/72,h:156/72,colW:[4,3,840/72-7],rowH:52/72,margin:0,fontSize:21,
        border:[{type:"none"},{type:"none"},{type:"solid",pt:1,color:"B5C7D3"},{type:"none"}],fontFace:"Arial",autoPage:false});
    }
    if(frame.photo){
      const data="image/jpeg;base64,"+readFileSync(new URL("../web/island.jpg",import.meta.url)).toString("base64");
      slide.addImage({data,x:0,y:0,w:960/72,h:478.5/72,sizing:{type:"cover",w:960/72,h:265/72},altText:"Maldives. Dr. Ondřej Havelka, CC BY-SA 4.0. Cropped.",hyperlink:{url:"https://commons.wikimedia.org/wiki/File:Aerial_shot_of_a_small_island_on_a_coral_reef_in_the_Maldives.jpg"}});
    }
  }
  return Buffer.from(await ppt.write({outputType:"nodebuffer",compression:true}) as Uint8Array);
}
