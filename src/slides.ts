import {flowFrame,brandFrame,type BrandImage,type Block} from "../web/brand.js";
import {artwork,diagramFlow} from "./studio.ts";
import {masterSlides,masterFilm,installed} from "./pitch.ts";
import {createHash,randomUUID} from "node:crypto";
import {reviewedCase,reviewedGuide} from "./case-studies.ts";
import {liveContext} from "./live-suggestions.ts";
import {InputError} from "./http.ts";
import type {Meeting,Knowledge} from "./sales-analysis.ts";

export type Slide={
  flow?:ReturnType<typeof diagramFlow>;
  reference?:{id:string;signature:string};master?:number; steps?:string[];film?:ReturnType<typeof artwork>;
  id:string; title:string; body:string; note:string;
  layout:"cover"|"example"|"detail"|"close";
  comparison?:boolean; source?:string; signature?:string;
};
export type Deck={version:number;slides:Slide[];skipped:string[]};

const topics={
  "case-opro":[
    "Which supplier fits the order?","The lowest quote arrives late. Is the saving worth the wait?",
    "A shortlist for the buyer","If the order is due Friday, only one quote meets the deadline. Would the buyer pay more for it?",
    "One order to try","Could we try two past quotes and see whether the shortlist matches your buyer’s decision?"
  ],
  default:[
    "A first prototype","Which part of the work takes your team the most time?",
    "One task to test","We could use a sample request to show how the work moves between people and where someone needs to make a decision.",
    "A useful first test","Which example could we try together, and who would judge the result?"
  ]
};

function base(topic:keyof typeof topics):Slide[]{
  const [title,body,workflow,proposal,next,question]=topics[topic];
  return [
    {id:"start",layout:"cover",title,body,note:topic==="case-opro"?"Ask about the last time a lower quote missed the delivery date.":"Ask for the last real example and what made it difficult."},
    {id:"workflow",comparison:topic==="case-opro",layout:"detail",title:workflow,body:proposal,note:topic==="case-opro"?"Ask who can approve the extra ₹4,000 to keep the Friday delivery.":"Find out who needs to review the result before it goes out."},
    {id:"next",layout:"close",title:next,body:question,note:"Agree on a sample with sensitive details removed and who will review it."}
  ];
}

function example(k:Knowledge):Slide|undefined {
  const study=reviewedCase(k);
  if(!study && (!k.evidence || k.evidence.needsReview))return;
  // Long evidence belongs in the source. Never cut a qualification to fit a slide.
  if(k.title.length>65 || k.body.length>245 || /\S{32}/u.test(k.title+" "+k.body))return;
  const signature=createHash("sha256").update(JSON.stringify([k.id,k.title,k.body,k.url,k.version])).digest("hex");
  return {id:k.id,source:k.id,signature,layout:"example",
    title:study?study.title.split(" · ")[0]:k.title,body:k.body,
    note:study?.next??"Ask which part of this example matches their situation."};
}
// Keep production notes in the private editor, never in a saved slide or audience frame.
export function studioReferences(library:Knowledge[]){
  return library.flatMap(k=>{
    const slide=example(k);
    if(!slide)return [];
    const {id,body,note,signature}=slide;
    return [{id,title:k.title,body,note,signature,guide:reviewedGuide(k)}];
  });
}
function currentSource(meeting:Meeting,library:Knowledge[]){
  // Allow a brief acknowledgement without losing the example between polls.
  const turns=meeting.turns.slice(-6);
  const last=turns.at(-1);
  while(turns.length>1 && /^(?:ok(?:ay)?|thanks?|yes|right|got it|haan|ji)[.! ]*$/i.test(turns.at(-1)!.text.trim())){
    const tail=turns.pop()!;
    if(tail.overlap || tail.side==="unknown" || last!.start-turns.at(-1)!.start>30)return;
  }
  const turn=turns.at(-1);
  if(!turn || turn.overlap || turn.side==="unknown" || turn.side==="agency")return;
  const match=liveContext(turns,library).sources[0];
  if(!match)return;
  const cue=meeting.suggestions.find(s=>s.turnId===turn.id && s.kind==="gpt");
  if(cue && (cue.source?.id!==match.id || cue.sourceText!==match.body))return;
  return match.id;
}
// This projection never reads from an agency or demo archive.
export function masterView(){
  if(!installed())throw new InputError(404,"Install the compact master in this workspace to open the presentation.");
  return {version:1,ended:true,slides:masterSlides().map(s=>({...s,frame:slideFrame(s),invalid:false}))};
}

export function slideView(meeting:Meeting|undefined,library:Knowledge[]){
  if(meeting?.source==="whatsapp")throw new InputError(400,"Choose a call for the presentation.");
  const options=library.map(example).filter((s):s is Slide=>!!s);
  // The call may suggest a reviewed example privately. Speech never selects
  // or revises the meeting deck. Fictional quotes belong to rehearsal only.
  const match=meeting?.deck?currentSource(meeting,library):undefined;
  const starter=base(meeting?"default":"case-opro");
  const demo=options.find(s=>s.id==="case-opro");
  if(!meeting && demo)starter.splice(1,0,demo);
  const deck=meeting?.deck??{version:0,slides:starter,skipped:[]};
  const branded=deck.slides.some(s=>s.master || s.steps || s.film);
  function displayFrame(s:Slide){
    if(!branded || !s.source)return slideFrame(s);
    const source=library.find(k=>k.id===s.source);
    const guide=source && example(source)?.signature===s.signature?reviewedGuide(source):undefined;
    return slideFrame({...s,layout:"detail",title:guide?.slide.title??s.title});
  }
  const slides=deck.slides.map(s=>({
    ...s,frame:displayFrame(s),invalid:(!!s.source && !options.some(o=>o.id===s.source && o.signature===s.signature)) ||
      (!!s.reference && !options.some(o=>o.id===s.reference!.id && o.signature===s.reference!.signature))
  }));
  const matchingPage=(id:string)=>id==="case-opro"?3:id==="case-shapotools"?4:id==="case-proofit"?5:id==="case-okno"?7:id==="case-nhb"?8:0;
  const available=options.filter(o=>!slides.some(s=>s.source===o.id || s.master===matchingPage(o.id)));
  const recommended=match && !deck.skipped.includes(match) && options.some(o=>o.id===match)?
    slides.find(s=>s.master===matchingPage(match)):undefined;
  const suggestion=deck.version && !deck.skipped.includes(match??"")?available.find(o=>o.id===match):undefined;
  const master=meeting && !meeting.deck && installed()?masterSlides().map(s=>({...s,frame:slideFrame(s),invalid:false})):undefined;
  const fingerprint=createHash("sha256").update(JSON.stringify(starter)).digest("hex");
  const last=meeting?.suggestions.at(-1);
  const liveCue=last && !meeting?.endedAt && last.turnId===meeting?.turns.at(-1)?.id &&
    (last.kind!=="gpt" || (last.createdAt && Date.now()-last.createdAt<16000)) ? last.text : undefined;
  return {master,recommended:recommended?.id,references:meeting?.deck?studioReferences(library):[],liveCue,version:deck.version,slides,available,suggestion,fingerprint,ended:!!meeting?.endedAt};
}

function line(value:unknown,limit:number){
  if(typeof value!=="string" || !value.trim() || value.length>limit || /\S{32}|[\x00-\x08\x0b-\x1f]/u.test(value))
    throw new InputError(400,"Use shorter text and split long words.");
  return value.trim().replace(/\s+/g," ");
}
export function changeDeck(meeting:Meeting,library:Knowledge[],body:Record<string,unknown>):Deck{
  const view=slideView(meeting,library);
  const stale=()=>new InputError(409,"The deck or example changed. Check the latest preview and try again.");
  if(body.version!==view.version)throw stale();
  if(!meeting.deck){
    if(body.action==="master" && view.master && body.fingerprint===view.fingerprint)return {version:1,slides:masterSlides(),skipped:[]};
    if(body.action!=="approve" || body.fingerprint!==view.fingerprint)throw stale();
    return {version:1,slides:base("default"),skipped:[]};
  }
  const deck=structuredClone(meeting.deck);
  const slides=deck.slides;
  const pos=slides.findIndex(s=>s.id===body.id);
  const at=slides.findIndex(s=>s.id===body.after);
  switch(body.action){
    case "include-master":{
      if(!installed() || slides.some(s=>s.master))throw stale();
      slides.unshift(...masterSlides());
      break;
    }
    case "skip":
    case "use":
    case "add":{
      const selected=body.action==="add"?view.available.find(o=>o.id===body.id):view.suggestion;
      if(!selected || selected.id!==body.id || selected.signature!==body.signature)throw stale();
      if(body.action==="skip")deck.skipped.push(selected.id);
      else{
        if(at<0)throw stale();
        slides.splice(at+1,0,selected);
      }
      break;
    }
    case "motion":
    case "custom":
    case "edit":{
      const copy={title:line(body.title,55),body:line(body.body,190),note:line(body.note||"Ask what they would change.",145)};
      if(body.action==="edit"){
        if(pos<0 || slides[pos].source || slides[pos].master)throw stale();
        Object.assign(slides[pos],copy,{comparison:false});
      }else{
        if(at<0)throw stale();
        const reference=body.reference===undefined?undefined:view.references.find(o=>o.id===body.reference && o.signature===body.signature);
        if(body.reference!==undefined&&!reference)throw stale();
        let steps:string[]|undefined;
        const film=body.action==="motion" && body.film ? artwork(body.film) : undefined;
        if(body.action==="motion" && !film){
          if(!Array.isArray(body.steps)||body.steps.length!==3)throw new InputError(400,"An explainer requires three moments.");
          steps=body.steps.map(step=>line(step,64));
        }
        slides.splice(at+1,0,{...copy,...(body.action==="custom" && body.flow!==undefined?{flow:diagramFlow(body.flow)}:{}),id:randomUUID(),layout:"detail",...(reference?{reference:{id:reference.id,signature:reference.signature!}}:{}),...(film?{film}:{}),...(steps?{steps}:{})});
      }
      break;
    }
    case "remove":
      if(pos<0 || slides.length<=1)throw stale();
      if(slides[pos].source && !deck.skipped.includes(slides[pos].id))deck.skipped.push(slides[pos].id);
      slides.splice(pos,1);break;
    case "earlier":
    case "later":{
      const to=pos+(body.action==="earlier"?-1:1);
      if(pos<0 || to<0 || to>=slides.length)throw stale();
      [slides[pos],slides[to]]=[slides[to],slides[pos]];break;
    }
    default:throw new InputError(400,"Unknown slide action.");
  }
  if(slides.length>18)throw new InputError(400,"Keep the presentation to 18 slides or fewer.");
  deck.version++;
  return deck;
}

// A 16:9 slide in points. Only this projection can cross into the shared tab or PowerPoint.
export function slideFrame(s:Slide){
  const cover=s.layout==="cover",close=s.layout==="close",photo=s.source==="case-opro" && s.layout==="example";
  const color=cover?"F6FAFF":"0F2343";
  const accent=cover?"86DDCE":"215D87";
  const tag=cover?"AlphaCode AI":close?"Next step":s.layout==="example"?"Relevant work":"Proposed workflow";
  const size=s.title.length>38?38:s.title.length>28?48:56;
  const block=(text:string,x:number,y:number,w:number,h:number,pt:number,ink:string,bold=false,serif=false)=>
    ({text,x,y,w,h,pt,ink,bold,serif});
  let blocks:Block[]=[
    block(tag,58,42,440,31,17,accent,true),
    block(s.title,56,cover?112:118,cover && s.title==="Which supplier fits the order?"?585:842,170,cover && s.title.length<=30?73:size,color,false,true),
    block(s.body,59,cover?344:302,cover?765:810,cover?176:211,s.body.length>145?22:close?30:26,color)
  ];
  if(photo)blocks.splice(0,3,
    block(tag,52,303,350,30,16,accent,true),
    block(s.title,50,344,380,92,47,color,false,true),
    block(s.body,451,304,455,173,22,color),
    block("Maldives photograph · Dr. Ondřej Havelka · crop · CC BY-SA 4.0",52,500,850,23,11,accent));
  const table=s.comparison?[
    ["Sample quote","Total","Delivery"],
    ["Supplier A","₹48,000","Monday, 14 June"],
    ["Supplier B","₹52,000","Friday, 11 June"]
  ]:undefined;
  if(table){
    blocks[0].text="Illustrative comparison";
    blocks[1]=block(s.title,55,93,845,86,54,color,false,true);
    blocks[2]=block(s.body,59,389,840,120,24,color);
  }
  if(s.layout==="detail"&&!table){
    blocks.splice(0,blocks.length,
      block("AlphaCodeAI",54,45,500,30,18,"003DFF",true),
      block(s.title,52,106,852,155,s.title.length>33?46:56,"091226",false,true),
      block(s.body,55,293,825,185,s.body.length>145?23:26,"091226"));
  }
  let image:BrandImage|undefined;
  let background=cover?"10233F":close?"B9EEDE":"F6F8FB";
  if(!s.master && !table && !s.steps && !s.film && s.layout==="detail"){
    ({blocks,background,image}=s.flow?flowFrame(s.title,s.body,s.flow):brandFrame(s.title,s.body,s.reference?.id??s.source));
  }
  return {master:s.master,masterFilm:masterFilm(s.master),steps:s.steps,film:s.film,background,blocks,photo,table,image};
}
export function projected(view:ReturnType<typeof slideView>,version:unknown,sample=false){
  if((!sample && !view.version) || view.version!==version || view.slides.some(s=>s.invalid))
    throw new InputError(409,"Review the latest slides and remove outdated examples before exporting.");
  return view.slides.map(s=>s.frame);
}
