import {brandAssets} from "../web/brand.js";
import {createReadStream,existsSync,statSync} from "node:fs";
import {pipeline} from "node:stream/promises";
import type {IncomingMessage,ServerResponse} from "node:http";
import {json} from "./http.ts";

export const pitchRoot=new URL("../dist/pitch/",import.meta.url);
export function installed(){
  return ["master.pptx","film7.mp4","film8.mp4",...Array.from({length:10},(_,i)=>"slide"+(i+1)+".png")]
    .every(file=>existsSync(new URL(file,pitchRoot)));
}

// Keep the approved pages independent of a prospect, the transcript and model availability.
// master identifies the PPTX part, not the display position. Keep saved page IDs stable.
const pages=[
  [1,"AlphaCodeAI","Software with intelligence built in.","Ask what brought them to the call."],
  [2,"What we build","AI tools and custom software for teams in India and abroad.","Which task takes the most time each week?"],
  [3,"Opro Maldives","Resort buyers compare supplier offers against their requirements.","Ask what would rule out a lower quote."],
  [4,"Shapotools","Engineers prepare a pump quotation from tender requirements.","Which checks need an engineer’s sign-off?"],
  [5,"Proofit","Inspectors review a draft report after a property visit.","Where do observations usually get lost?"],
  [6,"Walk Thru My Plan","People walk through a full-scale floor plan before construction.","Which decisions would benefit from seeing the space first?"],
  [7,"OKNO Modhomes","Buyers explore modular homes in their surroundings.","Ask what buyers want to see before booking a visit."],
  [11,"OKNO website tour","Explore the site and the Forza model.","Pause on Forza if the buyer asks about the model viewer."],
  [8,"NHB Ball & Roller","Buyers find steel balls by application, grade or size.","Ask how buyers describe the part they need."],
  [12,"NHB website tour","See how buyers find the right steel ball.","Which product details matter most to your buyers?"],
  [9,"How we work","Choose a task, test a prototype and launch it with the team.","Agree on a realistic first test."],
  [10,"Next steps","Which task takes too much time?","Confirm the owner, a safe example and the follow-up date."]
] as const;
export function masterSlides(){
  return pages.map(([master,title,body,note])=>({id:"master-"+master,master,title,body,note,layout:"detail" as const}));
}

export function masterFilm(master?:number){
  if(master===11)return {asset:7,seconds:36};
  if(master===12)return {asset:8,seconds:19};
}

// Only fixed release assets are eligible for presentation access.
export function pitchAsset(path:string){
  const art=brandAssets.find(name=>path==="/api/pitch/"+name);
  if(art)return art;
  return /^\/api\/pitch\/(slide(?:[1-9]|10)\.png|film[78]\.mp4|master\.pptx)$/.exec(path)?.[1];
}

export async function servePitch(req:IncomingMessage,res:ServerResponse,path:string){
  const name=pitchAsset(path);
  if(!name || !["GET","HEAD"].includes(req.method??""))return json(res,404,{error:"Unknown presentation asset."});
  const file=new URL(name,pitchRoot);
  if(!existsSync(file))return json(res,404,{error:"The compact deck is missing on this workspace."});
  const size=statSync(file).size,range=req.headers.range;
  const parts=range?.match(/^bytes=(\d*)-(\d*)$/);
  const start=parts?.[1]?Number(parts[1]):parts?.[2]?Math.max(0,size-Number(parts[2])):0;
  const end=parts?.[1]&&parts[2]?Math.min(size-1,Number(parts[2])):size-1;
  if(range && (!parts || (!parts[1]&&!parts[2]) || !Number.isSafeInteger(start) || start>end)){
    res.writeHead(416,{"Content-Range":"bytes */"+size});res.end();return;
  }
  res.writeHead(range?206:200,{
    "Content-Type":name.endsWith(".jpeg")?"image/jpeg":name.endsWith(".png")?"image/png":name.endsWith(".mp4")?"video/mp4":"application/vnd.openxmlformats-officedocument.presentationml.presentation",
    "Content-Length":end-start+1,"Accept-Ranges":"bytes","Cache-Control":name.endsWith(".pptx")?"private, no-store":"public, max-age=86400",
    "Cross-Origin-Resource-Policy":"same-origin","X-Content-Type-Options":"nosniff",
    ...(range?{"Content-Range":"bytes "+start+"-"+end+"/"+size}:{}),
    ...(name.endsWith(".pptx")?{"Content-Disposition":'attachment; filename="AlphaCodeAI Master - Compact.pptx"'}:{})
  });
  if(req.method==="HEAD"){res.end();return;}
  await pipeline(createReadStream(file,{start,end}),res).catch(()=>res.destroy());
}
