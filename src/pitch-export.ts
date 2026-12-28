import JSZip from "jszip";
import {readFile} from "node:fs/promises";
import {pitchRoot,masterSlides} from "./pitch.ts";
import type {projected} from "./slides.ts";

type Frame=ReturnType<typeof projected>[number];
const office="http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const rel="http://schemas.openxmlformats.org/package/2006/relationships";
const ppt="http://schemas.openxmlformats.org/presentationml/2006/main";
const escape=(text:string)=>text.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");

// Only authored copy enters these text runs. The static three-beat layout doubles
// as a readable handout in viewers that do not support PowerPoint animations.
function insert(frame:Frame){
  const blocks=frame.blocks.slice();
  if(frame.steps){
    blocks[1]={...blocks[1],pt:39,y:91,h:118};
    blocks[2]={...blocks[2],pt:18,y:392,h:107};
    frame.steps.forEach((text,i)=>blocks.push({text,x:54+289*i,y:228,w:264,h:156,pt:23,ink:"003DFF",bold:false,serif:false}));
  }
  const picture=[frame.image,frame.image?.logo].map((art,index)=>art?`<p:pic><p:nvPicPr><p:cNvPr id="${99+index}" name="Master artwork"/><p:cNvPicPr/><p:nvPr/></p:nvPicPr>
    <p:blipFill><a:blip xmlns:r="${office}" r:embed="rImage${index}"/><a:srcRect l="${art.crop[0]}" t="${art.crop[1]}" r="${art.crop[2]}" b="${art.crop[3]}"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>
    <p:spPr><a:xfrm><a:off x="${art.x*12700}" y="${art.y*12700}"/><a:ext cx="${art.w*12700}" cy="${art.h*12700}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>`:"").join("");
  const text=blocks.map((b,i)=>`<p:sp><p:nvSpPr><p:cNvPr id="${2+i}" name="Copy ${1+i}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="${b.x*12700}" y="${b.y*12700}"/><a:ext cx="${b.w*12700}" cy="${b.h*12700}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/></p:spPr>
    <p:txBody><a:bodyPr lIns="0" rIns="0" bIns="0" tIns="0"><a:normAutofit/></a:bodyPr><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="${b.pt*100}" b="${+b.bold}" i="${+b.serif}"><a:solidFill><a:srgbClr val="${b.ink}"/></a:solidFill><a:latin typeface="${b.font??(b.serif?"Times New Roman":"Arial")}"/></a:rPr><a:t>${escape(b.text)}</a:t></a:r></a:p></p:txBody></p:sp>`).join("");
  return `<p:sld xmlns:p="${ppt}" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><p:cSld>
    <p:bg><p:bgPr><a:solidFill><a:srgbClr val="${frame.background}"/></a:solidFill><a:effectLst/></p:bgPr></p:bg>
    <p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr/>${picture}${text}</p:spTree></p:cSld></p:sld>`;
}

// The input template is hash-pinned by prepare-pitch, never supplied by a client.
// Preserve the original editable masters and their embedded video timing.
export async function pitchExport(frames:Frame[]){
  const zip=await JSZip.loadAsync(await readFile(new URL("master.pptx",pitchRoot)));
  const read=(name:string)=>zip.file(name)!.async("string");
  const root="ppt/presentation.xml",relations="ppt/_rels/presentation.xml.rels",types="[Content_Types].xml";
  let links=(await read(relations)).replace(/<Relationship [^>]*Type="[^"]+\/slide"[^>]*\/>/g,"");
  let mime=(await read(types)).replace(/<Override [^>]*PartName="\/ppt\/(?:slides|notesSlides)\/[^"]+"[^>]*\/>/g,"");
  const keep=new Set(frames.map(f=>f.master));
  const images=new Set<string>();
  for(const f of frames)for(const art of [f.image,f.image?.logo])if(art)images.add(art.file);
  for(const name of images){
    if(!zip.file("ppt/media/"+name))zip.file("ppt/media/"+name,await readFile(new URL(name,pitchRoot)));
  }
  const masters=masterSlides();
  for(const {master:n} of masters){
    const name="ppt/slides/_rels/slide"+n+".xml.rels";
    zip.remove("ppt/notesSlides/notesSlide"+n+".xml");
    zip.remove("ppt/notesSlides/_rels/notesSlide"+n+".xml.rels");
    if(!keep.has(n)){zip.remove(name);zip.remove("ppt/slides/slide"+n+".xml");continue;}
    const list=(await read(name)).replace(/<Relationship [^>]*Type="[^"]+\/notesSlide"[^>]*\/>/g,"");
    for(const match of list.matchAll(/Target="(?:\.\.\/|\/ppt\/)media\/([^"]+)"/g))images.add(match[1]);
    zip.file(name,list);
  }
  for(const file of zip.file(/^ppt\/media\//))if(!images.has(file.name.split("/").pop()!))zip.remove(file.name);
  const ids=frames.map((frame,i)=>{
    const n=frame.master??masters.length+1+i;
    if(!frame.master){
      const image=[frame.image,frame.image?.logo].map((art,index)=>art?`<Relationship Type="${office}/image" Target="../media/${art.file}" Id="rImage${index}"/>`:"").join("");
      zip.file("ppt/slides/slide"+n+".xml",insert(frame));
      zip.file("ppt/slides/_rels/slide"+n+".xml.rels",`<Relationships xmlns="${rel}"><Relationship Type="${office}/slideLayout" Target="../slideLayouts/slideLayout6.xml" Id="rLayout"/>${image}</Relationships>`);
    }
    links=links.replace("</Relationships>",`<Relationship Id="pitch${i}" Type="${office}/slide" Target="slides/slide${n}.xml"/></Relationships>`);
    mime=mime.replace("</Types>",`<Override PartName="/ppt/slides/slide${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/></Types>`);
    return `<p:sldId id="${256+i}" xmlns:r="${office}" r:id="pitch${i}"/>`;
  });
  zip.file(root,(await read(root)).replace(/<p:sldIdLst>.*?<\/p:sldIdLst>/s,"<p:sldIdLst>"+ids.join("")+"</p:sldIdLst>"));
  const props="docProps/app.xml";
  zip.file(props,(await read(props)).replace(/<ap:Slides>\d+/, "<ap:Slides>"+frames.length).replace(/<ap:Notes>\d+/, "<ap:Notes>0"));
  zip.file(relations,links);zip.file(types,mime);
  return zip.generateAsync({type:"nodebuffer",compression:"DEFLATE",compressionOptions:{level:1}});
}
