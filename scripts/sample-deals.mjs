// Package the two public fictional fixtures only. Never accepts meeting data.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {readPreview} from "../src/showcase.ts";
import samples from "../fixtures/deal-previews.json" with {type:"json"};
const web=new URL("../web/",import.meta.url);
const read=name=>readFileSync(new URL(name,web),"utf8");
const data=(name,type)=>"data:"+type+";base64,"+readFileSync(new URL(name,web)).toString("base64");
const out=new URL("../output/deal-demos/",import.meta.url);
mkdirSync(out,{recursive:true});
const code=read("showcase.js").replace("export function showcase","function showcase");
for(const [kind,value] of Object.entries(samples)){
  const spec=readPreview(value,true);
  const css=read("showcase.css").replace("fonts/dm-sans.woff2",data("fonts/dm-sans.woff2","font/woff2"))
    .replace(/url\((\w+\.webp)\)/g,(_,name)=>kind==="website"?"url("+data(name,"image/webp")+")":"none");
  const html=`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${spec.title} · Sample</title>
<style>/* ${read("licenses/dm-sans.txt")} */\n${css}</style>
<main></main>
<script>${code}
document.querySelector("main").append(showcase(${JSON.stringify(spec).replaceAll("<","\\u003c")}));
</script></html>`;
  writeFileSync(new URL(kind+".html",out),html);
}
