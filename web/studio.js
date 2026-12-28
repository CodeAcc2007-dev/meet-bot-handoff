import {brandFrame,flowFrame} from "./brand.js";
import {showSlide} from "./present.js";
import {recordMotion,lengthOf} from "./motion.js";

function el(tag,text="",className=""){
  const e=document.createElement(tag);e.textContent=text;e.className=className;return e;
}
function button(text,action,style="text-button"){
  const b=el("button",text,style);b.type="button";b.onclick=action;return b;
}
function row(...items){const div=el("div","","deck-actions");div.append(...items);return div;}

// Never pick a source from a partial word such as "oh", "vivid" or "profit".
export function suggestedReference(request,refs){
  if(/\b(?:without|exclude|skip|instead of|don't|not)\b/i.test(request))return;
  const opro=/\b(?:opro|orpo)\b/i.test(request);
  const rfq=(opro && /\b(?:split awards?|quote approvals?|freight|duties)\b/i.test(request)) || /\b(?:rfq|r f q|request for quotation|(?:opro|orpo) procurement)\b/i.test(request);
  const names={
    "case-opro":!rfq && opro,
    "case-opro-rfq":rfq && !/\b(?:pump|tender|shapo ?tools)\b/i.test(request),
    "case-proofit":/\bproof ?it\b|\bprofit (?:inspection|property inspection|reporting app)\b/i.test(request),
    "case-vivid":/\bvivid designs?(?: studio)?\b/i.test(request),
    "case-ohh-my-dog":/\boh+[\s-]*my[\s-]*dog\b/i.test(request),
    "case-okno":/\b(?:okno|okuno|oakno|oknown|ok no modhomes)\b/i.test(request),
    "case-nhb":/\bn[ .-]?h[ .-]?[bp]\b/i.test(request),
    "case-shapotools":/\bshapo ?tools\b/i.test(request)
  };
  const matches=Object.keys(names).filter(id=>names[id]);
  if(matches.length)return matches.length===1?refs.find(r=>r.id===matches[0]):undefined;
  const custom=refs.filter(r=>!Object.hasOwn(names,r.id) && r.title.length>=4 && request.toLowerCase().includes(r.title.toLowerCase()));
  if(custom.length===1)return custom[0];
}

function contextLines(ref,kind){
  if(!ref?.guide)return [];
  const {customer,operation,backend,visual}=ref.guide;
  return [["Customer view",customer],["Team workflow",operation],["Behind the scenes",backend],
    ...(kind==="motion"?[["Illustration idea",visual]]:[])];
}

export function creativeBrief(kind,request,ref){
  const facts=ref && [ref.title,ref.body,...contextLines(ref,kind).map(([label,text])=>label+" — "+text)].join("\n");
  return {approved:true,kind,request:request.trim(),facts};
}
export function frameFor(draft,animated){
  if(!animated)return draft.flow?flowFrame(draft.title,draft.body,draft.flow):brandFrame(draft.title,draft.body,draft.reference);
  return {background:"F6F8FB",film:draft.film,steps:animated&&!draft.film?draft.steps:undefined,blocks:[
    {text:"AlphaCodeAI",x:54,y:45,w:500,h:30,pt:18,ink:"003DFF",bold:true},
    {text:draft.title,x:52,y:106,w:852,h:155,pt:draft.title.length>33?46:56,ink:"091226",serif:true},
    {text:draft.body,x:55,y:293,w:825,h:185,pt:draft.body.length>145?23:26,ink:"091226"}
  ]};
}
function validate(draft){
  const check=(s,max)=>typeof s==="string"&&!!s.trim()&&s.length<=max&&!/\S{32}|[\x00-\x1f]/.test(s);
  if(!draft||!check(draft.title,55)||!check(draft.body,190)||!check(draft.note,145)||
    (!draft.film && draft.steps && (!Array.isArray(draft.steps)||draft.steps.length!==3||!draft.steps.every(s=>check(s,64)))))
    throw Error("Check the headline, text and speaker note.");
}

function hostedFilm(payload,signal){
  if(document.documentElement.dataset.meetBotStudio!=="2")
    throw Error("Open this workspace in a browser with the current Meet Bot extension and desktop connector.");
  const ticket=payload.ticket??crypto.randomUUID();
  return new Promise((resolve,reject)=>{
    const finish=(result)=>{
      clearTimeout(timer);document.removeEventListener("meet-bot:film-result",receive);
      signal.removeEventListener("abort",cancel);
      if(!result || result.error)reject(Error(result?.error||"The connector did not return a result."));
      else resolve(result);
    };
    const cancel=()=>finish({error:"Presentation closed."});
    function receive(event){
      let value;
      try{value=JSON.parse(event.detail);}catch{return;}
      if(value?.ticket===ticket)finish(value.result);
    }
    const timer=setTimeout(()=>finish({error:"No response from the extension. Check Codex before retrying."}),45000);
    signal.addEventListener("abort",cancel,{once:true});
    document.addEventListener("meet-bot:film-result",receive);
    document.dispatchEvent(new CustomEvent("meet-bot:film",{detail:JSON.stringify({ticket,brief:payload.ticket?undefined:payload})}));
  });
}

export function createStudio(root,getView,insert,signal,bridge){
  let clip;
  function releaseClip(){if(clip)URL.revokeObjectURL(clip);clip=undefined;}
  let kind="custom",reference,submitted=false,anchor,preview,mode="brief";
  const ask=el("textarea");ask.placeholder="Show how Opro compared supplier offers";ask.maxLength=600;ask.rows=3;
  ask.setAttribute("aria-label","What should we show?");
  const source=el("select");source.setAttribute("aria-label","Approved example");
  const message=el("p","","deck-message");message.role="status";
  const facts=el("div","","studio-facts");
  const write=button("Write locally",local);
  const content=el("div","","studio-content");
  const heading=el("h2","Create for this call");
  const close=()=>{root.hidden=true;preview?.player?.pause();bridge?.close();if(!bridge)document.dispatchEvent(new Event("pitch-studio-update"));};
  root.replaceChildren(row(heading,button("Close",close)),content,message);
  function options(){
    source.replaceChildren(new Option("No source · Proposed example",""));
    for(const ref of getView().references)source.add(new Option(ref.title,ref.id));
    source.value=reference?.id??"";
  }
  function select(){
    reference=getView().references.find(r=>r.id===source.value);
    facts.textContent=reference?.body??"Use a fictional example or describe a proposal. No meeting transcript is included.";
    write.textContent=reference?.guide?"Use prepared slide":"Write locally";
    if(reference?.guide){
      const more=el("details");
      more.append(el("summary","Review project details to send"));
      for(const [label,text] of contextLines(reference,kind)){
        const line=el("p");line.append(el("strong",label+" · "),text);more.append(line);
      }
      facts.append(more);
    }
  }
  let manualSource=false;
  source.onchange=()=>{manualSource=true;select();};
  ask.oninput=()=>{
    if(!manualSource){
      source.value=suggestedReference(ask.value,getView().references)?.id??"";select();
    }
  };
  function brief(){
    releaseClip();
    mode="brief";message.textContent="";options();select();ask.placeholder=kind==="motion"?"Show a cutaway of a ball bearing rotating around a fixed shaft":"Show how Opro compared supplier offers";
    const choice=(label,name)=>{
      const b=button(label,()=>{kind=name;brief();},"studio-tab");
      b.setAttribute("aria-pressed",String(kind===name));return b;
    };
    const create=button(kind==="motion"?"Generate animation":"Generate slide",generate,"button primary");
    if(kind==="motion")create.id="generate-film";
    content.replaceChildren(row(choice("Slide","custom"),choice("Animation","motion")),
      el("label","What should we show?"),ask,el("label","Approved example"),source,facts,
      el("p",kind==="motion"?"Codex Cloud will receive this request and selected example. Preview here before adding to the deck.":"Generate with OpenAI using this request and the selected example. Only you see the preview.","studio-facts"),
      row(create,
          ...(kind==="motion"?[]:[write])));
  }
  function local(){
    const slide=reference?.guide?.slide;
    const title=slide?.title||reference?.title||(ask.value.trim().length<=55?ask.value.trim():"");
    edit({title,body:slide?.body??reference?.body??"",note:reference?.note||"Which part would you change?"});
  }
  async function generate(event){
    if(submitted || !event.isTrusted)return;
    if(!ask.value.trim()){ask.focus();message.textContent="Describe what you want to show.";return;}
    if(reference&&!getView().references.some(r=>r.id===reference.id&&r.signature===reference.signature)){
      brief();message.textContent="That example changed. Check it before generating.";return;
    }
    const data=creativeBrief(kind,ask.value,reference);
    submitted=true;mode="waiting";message.textContent="";
    content.replaceChildren(el("h3",kind==="motion"?"Creating your film in Codex Cloud…":"Writing your slide…"),
      el("p","Keep presenting. The audience stays on the current slide."),button("Later",close));
    try{
      let draft;
      if(reference){
        const latest=bridge?await bridge.refresh():await fetch("/api/sales/studio",{signal,headers:globalThis.meetBotDemoHeaders}).then(r=>r.json());
        if(!latest.references?.some(r=>r.id===reference.id && r.signature===reference.signature))
          throw Error("The example is unavailable or changed. Reopen the studio and check the source.");
      }
      async function send(payload){
        if(bridge)return bridge.generate(payload);
        if(kind==="motion" && location.protocol==="https:")return hostedFilm(payload,signal);
        const response=await fetch("/api/studio/generate",{method:"POST",signal,headers:{"Content-Type":"application/json",...globalThis.meetBotDemoHeaders},body:JSON.stringify(payload)});
        const result=await response.json();
        if(!response.ok)throw Error(result.error||"Could not create the preview.");
        return result;
      }
      draft=await send(kind==="motion"?{...data,background:true}:data);
      while(draft.ticket && !signal.aborted){
        if(draft.publishing)content.querySelector("h3").textContent="Saving your video…";
        if(draft.rendering)content.querySelector("h3").textContent="Rendering the new animation…";
        await new Promise(resolve=>setTimeout(resolve,2000));
        if(signal.aborted)return;
        draft=await send({ticket:draft.ticket});
      }
      if(signal.aborted)return;
      validate(draft);
      if(kind==="motion"&&!draft.film)throw Error("No animation returned.");
      if(draft.film){
        if(draft.film.video && bridge){
          content.querySelector("h3").textContent="Loading your video…";
          const file=await bridge.movie(draft.film.video);
          if(signal.aborted)return;
          releaseClip();clip=URL.createObjectURL(file);
        }
        previewDraft(draft);
        if(root.hidden)preview.player.pause();
      }else edit(draft);
    }catch(e){
      if(signal.aborted)return;
      brief();message.textContent=e.message+" You can edit and retry.";
    }finally{
      submitted=false;
      if(!signal.aborted){
        if(bridge)bridge.update();else document.dispatchEvent(new Event("pitch-studio-update"));
      }
    }
  }
  function edit(draft){
    mode="editing";message.textContent="";preview?.player?.stop();
    if(draft.body.length>190 || draft.title.length>55)message.textContent="Shorten the headline to 55 characters and slide text to 190 before previewing.";
    const fields={},form=el("form");
    const field=(key,label,max,value)=>{
      const group=el("label",label),control=el(max>100?"textarea":"input");
      control.value=value;control.required=true;control.maxLength=max;
      group.append(control);fields[key]=control;form.append(group);
    };
    field("title","Headline",55,draft.title);field("body","Slide text",190,draft.body);
    if(kind==="motion" && !draft.film)draft.steps.forEach((s,i)=>field("step"+i,"Step "+(i+1),64,s));
    draft.flow?.forEach((step,i)=>{
      field("name"+i,"Stage "+(i+1),26,step.name);
      field("detail"+i,"Outcome",63,step.detail);
    });
    field("note","Private talking point",145,draft.note);
    const show=el("button","Preview","button primary");show.type="submit";form.append(row(show,button("Change brief",brief)));
    content.replaceChildren(form);
    form.onsubmit=e=>{
      e.preventDefault();
      const read=k=>fields[k].value.trim().replace(/\s+/g," ");
      const d={title:read("title"),body:read("body"),note:read("note"),film:draft.film,steps:draft.steps?.map((_,i)=>read("step"+i)),flow:draft.flow?.map((_,i)=>({name:read("name"+i),detail:read("detail"+i)}))};
      try{validate(d);previewDraft(d);}catch(error){message.textContent=error.message;}
    };
  }
  function previewDraft(d){
    mode="preview";message.textContent="";
    const frame=frameFor({...d,reference:reference?.id},kind==="motion");preview=el("div");
    if(clip)frame.clip=clip;
    const requestId=crypto.randomUUID();
    const save=button("Insert after current",async event=>{
      if(!event.isTrusted || save.disabled)return;
      save.disabled=true;
      try{
        await insert(kind,{after:anchor,title:d.title,body:d.body,note:d.note,flow:d.flow,film:d.film,steps:d.steps,
          reference:reference?.id,signature:reference?.signature},requestId);
        if(signal.aborted)return;

        mode="";ask.value="";reference=null;preview?.player?.stop();preview=null;releaseClip();content.replaceChildren();close();
      }catch(e){message.textContent=e.message;}
      finally{save.disabled=false;}
    },"button primary");
    content.replaceChildren(preview,el("p",d.note,"studio-facts"),row(save,button("Edit",()=>{preview.player?.stop();edit(d);}),button("Later",close)));
    showSlide(preview,frame,status=>{if(status.includes("failed")||status.includes("unavailable"))message.textContent=status;},bridge?.art);
    if(frame.steps || frame.film){
      preview.player.play();
      const download=button("Save video",async()=>{
        download.disabled=true;message.textContent="Rendering "+lengthOf(frame)+" seconds of animation…";
        try{await recordMotion(frame,signal,t=>message.textContent=t);message.textContent="Video ready.";}
        catch(e){message.textContent=e.message;}
        finally{download.disabled=false;}
      });
      content.append(row(button("Replay",()=>preview.player.replay()),download,button("Change prompt",()=>{preview.player.stop();brief();})));
    }
    if(bridge){save.textContent="Add to end of deck";return;}
    const slot=getView().slides.find(s=>s.id===anchor);
    save.textContent=slot?"Insert after “"+slot.title+"”":"Original slide removed";
    save.disabled=!slot;
  }
  signal.addEventListener("abort",()=>{
    preview?.player?.stop();releaseClip();root.hidden=true;root.replaceChildren();
  });
  return {
    pause(){preview?.player?.pause();},
    get state(){return mode;},
    get kind(){return kind;},
    open(id,initialKind){
      root.hidden=false;if(mode==="preview")preview?.player?.play();
      if(!mode){source.value="";kind="custom";manualSource=false;}
      if(initialKind && (!mode || mode==="brief"))kind=initialKind;
      if(!mode || mode==="brief"){anchor=id;brief();ask.focus();}
    },
    get ready(){return root.hidden && ["waiting","editing","preview"].includes(mode);}
  };
}
