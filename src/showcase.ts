// Only data crosses from the model into the instant preview. Never render model HTML.
type Example = {name:string; detail:string; values:string[]; events:string[]};
type Design = {theme:"architecture"|"editorial"|"technical"|"bold"; headline:string; action:string; cases:Example[]};
export interface Preview {
  kind?: "workflow" | "website" | "board" | "automation";
  title:string; description:string; fields:string[]; steps:string[]; showcase?:Design;
}
const str={type:"string"},list={type:"array",items:str};
function object(properties:Record<string,object>){
  return {type:"object",additionalProperties:false,required:Object.keys(properties),properties};
}
const themes=["architecture","editorial","technical","bold"];
const design=object({
  theme:{type:"string",enum:themes},headline:str,action:str,
  cases:{type:"array",items:object({name:str,detail:str,values:list,events:list})}
});
const props={title:str,description:str,fields:list,steps:list};
export const previewSchema=object({...props,kind:{type:"string",enum:["workflow","board","website","automation"]},
  showcase:{anyOf:[design,{type:"null"}]}});
export const instantSchema={anyOf:[object({...props,kind:{type:"string",enum:["website","automation"]},showcase:design}),{type:"null"}]};
export const previewRules=[
  "For website or automation generate a showcase with a short fictional title, specific one-sentence description, headline under 54 characters, concise action label and two distinct cases. No real names, contacts, credentials, URLs, testimonials or invented statistics.",
  "Use architecture only for buildings or interior design, editorial for calm service brands, bold for expressive brands, technical for B2B.",
  "Website: cases are two offerings or projects to explore. Each name is a short label, detail explains its benefit or material in one sentence. Action leads to the requested conversion. Automation: cases are contrasting incoming records, ideally a normal and an exception path. Detail explains the trigger. Respect human decisions and stop at manual handoff.",
  "Fields are 1-4 short input labels. Each case has exactly one fictional value per field in order. Steps are 1-4 shared stage labels from input to outcome. Each case has exactly one concrete past-tense event per step in order showing its particular outcome. Use only requested actions. Keep events under 80 characters. Never imply live connections. No markup."
].join(" ");
const valid=(s:unknown,max:number):s is string=>typeof s==="string" && !!s.trim() && s.length<=max;
const safe=(s:unknown,max:number)=>valid(s,max) && !/[<>@\u0000-\u001f]|https?:|\bsk-[\w-]{8,}|(?:\d[ ().-]*){9,}|\b(?:password|api key|secret token)\b/i.test(s);
export function readPreview(value:unknown,instant=false):Preview{
  const p=value as Preview;
  const bad=()=>{throw Error("The generated preview did not fit the supported form. Review the brief and retry.");};
  if(!p?.kind || !["workflow","board","website","automation"].includes(p.kind) ||
    !valid(p.title,140)||!valid(p.description,800)||
    ![p.fields,p.steps].every(a=>Array.isArray(a)&&a.length>=1&&a.length<=6&&a.every(s=>valid(s,140))))return bad();
  const result:Preview={kind:p.kind,title:p.title,description:p.description,fields:p.fields,steps:p.steps};
  if(p.kind!=="website" && p.kind!=="automation"){
    if(instant || p.showcase)return bad();
    return result;
  }
  const d=p.showcase;
  if(!safe(p.title,90)||!safe(p.description,350)||![...p.fields,...p.steps].every(s=>safe(s,90))||
    !d||!themes.includes(d.theme)||!safe(d.headline,100)||!safe(d.action,52)||
    !Array.isArray(d.cases)||d.cases.length<1||d.cases.length>6)return bad();
  const cases=d.cases.map(item=>{
    if(!safe(item?.name,90)||!safe(item.detail,300)||
       !Array.isArray(item.values)||item.values.length!==p.fields.length||!item.values.every(s=>safe(s,140))||
       !Array.isArray(item.events)||item.events.length!==p.steps.length||!item.events.every(s=>safe(s,180)))return bad();
    return {name:item.name,detail:item.detail,values:item.values,events:item.events};
  });
  return {...result,showcase:{theme:d.theme,headline:d.headline,action:d.action,cases}};
}
