import {callContext,prospectEditor} from "/portfolio.js";
import {createStudio,frameFor} from "/studio.js";
import {recordMotion} from "/motion.js";
import {showSlide} from "/present.js";
const el=id=>document.getElementById(id);
function node(tag,text="",classes=""){
  const item=document.createElement(tag);
  item.className=classes;item.textContent=text;return item;
}
function button(text,action,classes="text-button",disabled=false){
  const b=node("button",text,classes);
  b.type="button";b.onclick=action;b.disabled=disabled;return b;
}
function actions(...items){
  const group=node("div","","deck-actions");group.append(...items);return group;
}
const info=text=>node("p",text,"deck-info");

function setupPitch(id,api,root,signal){
  const path="/api/sales/meetings/"+id;
  async function refresh(){
    if(signal.aborted)return;
    try{
      const {people,meeting}=await api(path+"/pitch-context");
      if(signal.aborted)return;
      const project=people.find(p=>p.id===meeting.projectId);
      const picker=node("select");picker.setAttribute("aria-label","Contact or project");
      picker.add(new Option("No background · General pitch",""));
      for(const person of people)picker.add(new Option([person.person,person.name].filter(Boolean).join(" · "),person.id));
      picker.value=project?.id??"";
      const msg=node("span","","deck-message");msg.role="alert";
      const save=button("Link meeting",async()=>{
        save.disabled=true;
        try{
          await api(path+"/project","POST",{previous:meeting.projectId??null,projectId:picker.value||null});
          await refresh();
        }catch(e){msg.textContent=e.message;save.disabled=false;}
      },"button outline");
      save.hidden=true;
      const links=actions();
      if(project){
        links.append(button(project.hasProspect?"Contact details":"Add contact",()=>prospectEditor(project,api,refresh)));
        if(project.hasProspect&&meeting.liveGPT&&!meeting.endedAt&&!meeting.source)
          links.append(button(meeting.prospectGrant?"Context on · Review":"Choose context for GPT",()=>callContext(project,meeting,api,refresh)));
      }
      else links.append(button("New contact",()=>prospectEditor({id:"",company:""},api,refresh,path)));
      picker.onchange=()=>{
        save.hidden=picker.value===(project?.id??"");links.hidden=!save.hidden;
        save.textContent=project?picker.value?"Move meeting":"Unlink meeting":"Link meeting";
      };
      root.replaceChildren(node("strong",meeting.title),picker,save,links,msg);
    }catch(e){if(!signal.aborted)root.textContent=e.message;}
  }
  refresh();
}

export function openPresentation(id,api){
  // The sidebar always opens the master. Only a meeting link may select a saved deck.
  const sample=!id,standalone=sample && location.hash==="#presentation";
  const controller=new AbortController();
  const {signal}=controller;
  const context=el("pitch-context");context.replaceChildren();
  const drawer=el("pitch-studio");drawer.hidden=true;drawer.replaceChildren();
  if(id && !/^[\w.:-]{1,128}$/.test(id.replace(/%3a/gi,":"))){
    el("slides-content").textContent="Choose a meeting record to start.";el("slides-tools").replaceChildren();return;
  }
  const path=standalone?"/api/sales/presentation":"/api/sales/"+(id?"meetings/"+decodeURIComponent(id)+"/":"")+"slides";
  const tools=el("slides-tools"),root=el("slides-content"),error=el("slides-error"),dialog=el("project-dialog");
  const back=el("slides-back");
  back.href=sample?"#meetings":"#record/"+id;
  back.textContent=sample?"← Meetings":"← Meeting record";
  el("slides").querySelector("h1").textContent=standalone?"AlphaCodeAI master deck":sample?"Deck rehearsal":"Presentation";
  root.textContent="Loading slides…";tools.replaceChildren();error.textContent="";
  let view,selected,channel,shown,timer,opening,closed=false,busy=false,request=0;
  let canvas,lastRead,baseDeck;
  // A local movie is a presentation attachment. Only its blob URL reaches
  // the audience tab, and only when that slide is explicitly presented.
  const clips=[];
  const tabSlides=deck=>{
    if(!clips.length)return deck;
    const slides=(deck.master||deck.slides).slice();
    for(const clip of clips){
      const pos=slides.findIndex(s=>s.id===clip.after);
      slides.splice(pos<0?slides.length:pos+1,0,clip);
    }
    return {...deck,slides};
  };
  function addMovie(){
    const file=node("input");
    file.type="file";file.accept="video/mp4,video/webm";
    file.onchange=async()=>{
      const movie=file.files?.[0];
      if(!movie || closed)return;
      const probe=document.createElement("video");
      if(!["video/mp4","video/webm"].includes(movie.type) || !probe.canPlayType(movie.type)){
        error.textContent="Choose an MP4 or WebM that plays in this browser.";return;
      }
      const url=URL.createObjectURL(movie);
      try{
        await new Promise((resolve,reject)=>{
          const timer=setTimeout(reject,10000);
          probe.onloadeddata=()=>{clearTimeout(timer);probe.videoWidth?resolve():reject();};
          probe.onerror=()=>{clearTimeout(timer);reject();};
          probe.muted=true;probe.src=url;
        });
        if(closed){URL.revokeObjectURL(url);return;}
        const slide={id:crypto.randomUUID(),after:selected,title:movie.name.replace(/\.[^.]+$/,"").slice(0,64)||"Video",
          note:"Local video · muted for presenting. Only in this tab, excluded from PowerPoint.",
          body:"Video from this computer",frame:{clip:url,background:"090e17"}};
        clips.push(slide);selected=slide.id;error.textContent="";apply(baseDeck);
      }catch{
        URL.revokeObjectURL(url);error.textContent="This file did not play. Try an H.264 MP4 or WebM.";
      }finally{probe.removeAttribute("src");probe.load();}
    };
    file.click();
  }
  function removeMovie(current){
    clips.splice(clips.indexOf(current),1);
    for(const item of clips)if(item.after===current.id)item.after=current.after;
    URL.revokeObjectURL(current.frame.clip);selected=current.after;apply(baseDeck);
  }
  const localKey="pitch-extras-v1:"+document.body.dataset.auth;
  const extras=()=>JSON.parse(sessionStorage.getItem(localKey)||"[]");
  let studioRefs=[];
  async function openStudio(kind){
    if(standalone){
      try{
        const {references}=await api("/api/sales/studio");
        if(closed)return;
        view.references=studioRefs=references;
      }catch{
        if(closed)return;
        view.references=studioRefs=[];
        error.textContent="Project examples are unavailable. You can still write your own slide.";
      }
    }
    studio.open(selected,kind);
  }
  function withExtras(master){
    const slides=master.slides.slice();
    for(const s of extras()){
      const pos=slides.findIndex(x=>x.id===s.after);
      slides.splice(pos<0?slides.length:pos+1,0,{...s,frame:frameFor(s,!!s.film)});
    }
    return {...master,slides,references:studioRefs};
  }
  const studio=sample&&!standalone?null:createStudio(drawer,()=>view,async(action,values)=>{
    if(busy)throw Error("Finish the current change first.");
    while(clips.some(c=>c.id===values.after))values.after=clips.find(c=>c.id===values.after).after;
    busy=true;request++;clearTimeout(timer);
    try{
      if(standalone){
        const item={...values,id:crypto.randomUUID()};
        const master=await api(path);
        if(closed)return;
        sessionStorage.setItem(localKey,JSON.stringify([...extras(),item]));
        selected=item.id;apply(withExtras(master));return;
      }
      const updated=await api(path,"POST",{action,version:view.version,...values});
      if(closed)return;
      const pos=updated.slides.findIndex(s=>s.id===values.after);
      selected=updated.slides[pos+1].id;
      apply(updated);
    }finally{busy=false;schedule();}
  },signal);
  document.addEventListener("pitch-studio-update",()=>{if(view && !canvas?.querySelector("video:not([hidden])"))render();},{signal});
  if(!sample)setupPitch(decodeURIComponent(id),api,context,signal);
  const index=()=>view.slides.findIndex(s=>s.id===selected);
  function stop(){
    clearTimeout(opening);
    channel?.postMessage({end:true});channel?.close();channel=shown=undefined;
  }
  function apply(latest){
    lastRead=JSON.stringify(latest);
    baseDeck=latest;
    view=tabSlides(latest.master?{...latest,slides:latest.master}:latest);
    if(index()<0)selected=view.slides[0].id;
    render();
  }
  function schedule(){
    clearTimeout(timer);
    if(!closed && !sample && (!view || !view.ended || channel))
      timer=setTimeout(()=>{if(dialog.open || busy || document.hidden)schedule();else read();},3000);
  }
  async function read(){
    const ticket=++request;
    try{
      const latest=standalone?withExtras(await api(path)):await api(path);
      if(closed || ticket!==request)return;
      if(error.dataset.network){error.textContent="";delete error.dataset.network;}
      if(JSON.stringify(latest)!==lastRead){
        const same=view && latest.version===view.version && JSON.stringify({...latest,liveCue:null})===JSON.stringify({...JSON.parse(lastRead),liveCue:null});
        if(same){view.liveCue=latest.liveCue;lastRead=JSON.stringify(latest);updateCue();}
        else apply(latest);
      }
    }catch(e){
      if(closed || ticket!==request)return;
      error.dataset.network="1";error.textContent=e.message+" Waiting for a fresh copy.";
      if(e.status===404 || e.status===401){stop();canvas?.player?.stop();root.replaceChildren();tools.replaceChildren();context.replaceChildren();drawer.hidden=true;lastRead=undefined;view=null;if(standalone)error.textContent=e.message;}
    }finally{if(ticket===request)schedule();}
  }
  async function run(action){
    if(closed || busy)return;
    busy=true;request++;clearTimeout(timer);error.textContent="";delete error.dataset.network;
    try{await action();}
    catch(e){
      if(closed)return;
      if(dialog.open)dialog.querySelector(".feedback").textContent=e.message;
      else error.textContent=e.message;
      if(e.status===409 && !dialog.open)await read();
    }finally{busy=false;schedule();}
  }
  function change(action,values={}){
    return run(async()=>{
      const updated=await api(path,"POST",{action,version:view.version,after:selected,...values});
      if(closed)return;
      if(dialog.open)dialog.close();
      apply(updated);
    });
  }
  function dialogForm(title){
    const form=node("form","","p-form deck-form");
    const header=node("header"),heading=node("h2",title);
    heading.id="project-dialog-title";
    header.append(heading,button("Cancel",()=>dialog.close()));
    const warning=node("p","","feedback");warning.role="alert";
    form.append(header,warning);
    dialog.replaceChildren(form);if(!dialog.open)dialog.showModal();
    return form;
  }
  function updateCue(){
    const cue=el("pitch-cue");
    if(el("speaker-detail"))el("speaker-detail").hidden=!view.liveCue;
    if(cue)cue.textContent=view.liveCue||view.slides[index()].note;
  }
  function edit(slide){
    const form=dialogForm(slide?"Edit slide":"New slide");
    const data={};
    for(const [name,label,max] of [["title","Title",55],["body","Slide text",190],["note","Private talking point",145]]){
      const field=node("label",label,"p-field"),input=node(name==="title"?"input":"textarea");
      input.value=slide?.[name]??"";input.maxLength=max;input.required=name!=="note";
      field.append(input);form.append(field);data[name]=input;
    }
    if(slide?.comparison)form.append(info("Editing replaces the sample comparison table with a text slide."));
    const save=node("button",slide?"Save changes":"Add next","button primary");
    const footer=node("footer");footer.append(save);form.append(footer);
    form.onsubmit=event=>{
      event.preventDefault();
      change(slide?"edit":"custom",{id:slide?.id,title:data.title.value,body:data.body.value,note:data.note.value});
    };
    data.title.focus();
  }
  function add(){
    const form=dialogForm("Add after this slide");
    form.append(button("Write a new slide",()=>edit(),"text-button deck-choice"));
    for(const s of view.available){
      const pick=button(s.title,()=>change("add",{id:s.id,signature:s.signature}),"text-button deck-choice");
      pick.append(node("small",s.body));form.append(pick);
    }
  }
  // The client tab only receives the frame the rep explicitly chose. Refreshing
  // the private view, editing and accepting a suggestion never publish a slide.
  function publish(slide,open=false){
    if(busy||closed)return;
    const key=open?crypto.randomUUID():null;
    let ready=false;
    if(open){
      channel=new BroadcastChannel("deck-"+key);
      opening=setTimeout(()=>{
        stop();render();error.textContent="The client tab didn’t open. Allow pop-ups and try again.";
      },12000);
      channel.onmessage=({data})=>{
        if(data.ready){
          ready=true;clearTimeout(opening);
          if(shown)channel?.postMessage({frame:shown.frame});
        }
        if(data.status && el("client-status"))el("client-status").textContent=data.status;
        if(data.closed){stop();if(!closed)render();}
      };
      const link=node("a");link.target="_blank";link.rel="noopener noreferrer";link.href="/present#"+key;link.click();
    }
    run(async()=>{
      let latest;
      try{latest=standalone?baseDeck:view.master?await api(path,"POST",{action:"master",fingerprint:view.fingerprint,version:0}):await api(path);}
      catch(e){if(open)stop();throw e;}
      if(closed)return;
      const valid=tabSlides(latest).slides.find(s=>s.id===slide.id && !s.invalid);
      if(!valid || JSON.stringify(valid.frame)!==JSON.stringify(slide.frame)){
        if(open)stop();apply(latest);throw Error("This slide changed. Review the updated preview first.");
      }
      selected=valid.id;shown=channel?valid:undefined;
      if(!open || ready)channel?.postMessage({frame:valid.frame});
      apply(latest);
    });
  }
  function download(){
    run(async()=>{
      const response=await fetch(path+".pptx",{method:"POST",headers:{"Content-Type":"application/json",...globalThis.meetBotDemoHeaders},body:JSON.stringify({version:view.version})});
      if(!response.ok)throw Error((await response.json()).error);
      if(closed)return;
      const link=node("a");
      link.href=URL.createObjectURL(await response.blob());
      link.download="AlphaCode.pptx";link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  }
  function render(){
    const i=index(),current=view.slides[i],next=view.slides[i+1],enabled=sample || !!view.version;
    const layout=node("div","","deck-layout"),stage=node("div"),side=node("aside","","deck-side");
    const resume=canvas?.querySelector("video:not([hidden])");
    const keep=resume && canvas.dataset.id===current.id && !resume.ended;
    const time=keep?resume.currentTime:0,playing=keep&&!resume.paused;
    canvas?.player?.stop();canvas=node("div");canvas.dataset.id=current.id;
    const steps=node("div","","deck-step");
    layout.append(stage,side);root.replaceChildren(layout);
    stage.append(canvas,steps);
    const previewState=info("");
    showSlide(canvas,current.frame,status=>{previewState.textContent=status;});
    if(canvas.player){
      const control=(target,action)=>()=>target==="private"?canvas.player[action]():channel?.postMessage({control:action});
      const video=canvas.querySelector("video");
      const play=button(video?"Play video":"Play animation",control("private","play"),"button primary");
      const pause=button("Pause preview",control("private","pause"));
      if(video){
        for(const event of ["playing","ended","pause","error"])video.addEventListener(event,()=>{
          play.textContent=video.ended?"Replay video":video.paused?"Play video":"Playing";
          play.disabled=!video.paused;
        });
        video.controls=true;
        if(keep){video.currentTime=time;if(playing)canvas.player.play();}
        else if(current.frame.masterFilm && !channel)canvas.player.play();
      }
      stage.append(actions(play,pause,previewState));
      if(current.steps || current.film)stage.append(button("Save video",async event=>{
        const b=event.currentTarget;b.disabled=true;previewState.textContent="Preparing video…";
        try{await recordMotion(current.frame,signal,t=>previewState.textContent=t);previewState.textContent="Video ready.";}
        catch(e){previewState.textContent=e.message;}finally{b.disabled=false;}
      }));
    }
    const advance=to=>{
      if(channel)publish(view.slides[to]);
      else {selected=view.slides[to].id;render();}
    };
    steps.append(info("Slide "+(i+1)+" of "+view.slides.length),
      actions(button("← Previous",()=>advance(i-1),"button outline",!i),
        button(channel?"Show next →":"Next →",()=>advance(i+1),"button primary",!next || !!(channel && next.invalid))));
    const cue=node("p",view.liveCue||current.note,"deck-note");cue.id="pitch-cue";
    stage.append(info("Private · Live coaching"),cue);
    const detail=info(current.note);detail.id="speaker-detail";detail.hidden=!view.liveCue;stage.append(detail);
    if(current.invalid)stage.append(node("p","Source changed. Remove this slide before exporting.","deck-message"));
    tools.replaceChildren();
    const agency=document.body.dataset.auth!=="demo";
    const canAttach=location.origin==="http://127.0.0.1:4174" && (standalone || !sample);
    if(canAttach)tools.append(button("Add video",addMovie,"button outline"));
    if(view.master){
      tools.append(button("Start pitch ↗",()=>publish(current,true),"button primary"));
      for(const [label,kind] of [["Create slide","custom"],["Animate","motion"]]){
        tools.append(button(label,async()=>{
          await change("master",{fingerprint:view.fingerprint});
          if(!closed && view.version)studio.open(selected,kind);
        },"button outline"));
      }
      const master=node("a","Download compact deck","text-button");master.href="/api/pitch/master.pptx";master.download="";
      if(agency)tools.append(master);
    }
    if(enabled){
      if(studio){
        if(studio.ready)tools.append(button(studio.state==="waiting"?"Generating…":"Draft ready",()=>studio.open(selected),"button outline"));
        else tools.append(button("Create slide",()=>openStudio("custom"),"button outline"),button("Animate",()=>openStudio("motion"),"button outline"));
      }
      if(standalone){
        const master=node("a","Download PowerPoint","text-button");master.href="/api/pitch/master.pptx";master.download="";
        if(agency)tools.append(master);
      }else if(agency || !view.slides.some(s=>s.master))tools.append(button("Download PowerPoint",download,"text-button",view.slides.some(s=>s.invalid)));
      if(channel){
        tools.append(button("End presentation",()=>{stop();render();schedule();},"button outline"));
        if(JSON.stringify(shown.frame)!==JSON.stringify(current.frame))
          tools.append(button("Show selected",()=>publish(current),"button primary",current.invalid));
        if(shown && (shown.frame.clip || shown.steps || shown.film || shown.frame.masterFilm)){
          const status=info("");status.id="client-status";
          const send=control=>()=>channel?.postMessage({control});
          stage.append(actions(info("Client playback"),button("Pause",send("pause")),button("Play",send("play")),button("Replay",send("replay")),status));
        }
        stage.append(info("Client tab · "+shown.title+" · Share only the AlphaCode AI presentation tab."));
      }else tools.append(button(standalone?"Present ↗":"Open client tab ↗",()=>publish(current,true),standalone?"button primary":"button outline",current.invalid));
    }
    side.append(node("h2",sample&&!standalone?"Sample deck":"Slide order"));
    const order=node("ol");
    view.slides.forEach((s,n)=>{
      const li=node("li"),pick=button("",()=>{selected=s.id;render();},"");
      pick.append(node("span",String(n+1)),document.createTextNode(s.title+(s.invalid?" (outdated)":"")));
      if(s.frame?.clip)pick.append(node("small","▶ Video","film-badge"));
      else if(s.frame.masterFilm || s.film || s.steps){
        pick.append(node("small","▶ "+("0:"+String(s.frame.masterFilm?.seconds??s.film?.seconds??15).padStart(2,"0")),"film-badge"));
      }
      pick.setAttribute("aria-current",String(i===n));li.append(pick);order.append(li);
    });
    side.append(order);
    if(!sample && view.version && view.slides.every(s=>!s.master))
      side.append(button("Add full master with both films",()=>change("include-master")));
    const films=view.slides.filter(s=>s.frame.masterFilm);
    if(films.length){
      const videos=actions(...films.map(s=>button("▶ "+s.title,()=>{
        selected=s.id;render();if(channel)canvas.player.play();
      })));
      videos.classList.add("film-shortcuts");stage.prepend(videos);
    }
    if(clips.length)side.append(info("Videos added here stay in this tab until you leave the deck. PowerPoint keeps its original videos."));
    if(current.frame.clip){
      side.append(button("Remove video",()=>removeMovie(current),"text-button",shown?.id===current.id));
    }else if(standalone){
      side.append(info("Additions stay in this tab. Open a meeting deck to save them with the call."));
      if(!current.master)side.append(button("Remove from deck",async()=>{
        const master=await api(path);
        if(closed)return;
        sessionStorage.setItem(localKey,JSON.stringify(extras().filter(s=>s.id!==current.id).map(s=>s.after===current.id?{...s,after:current.after}:s)));
        selected=current.after;apply(withExtras(master));
      }));
    }
    else if(sample)side.append(info("Fictional quotes for practice. Open a meeting record to create its own deck."));
    else if(view.master){
      side.append(info("Share only the presentation tab. You can also prepare the deck before opening it."),button("Prepare privately",()=>change("master",{fingerprint:view.fingerprint})));
    }else if(!enabled){
      const confirm=node("div","","deck-confirm");
      confirm.append(info("Review the starting slides. Once you approve, Meet Bot can suggest relevant examples privately."),
        button("Use this design",()=>change("approve",{fingerprint:view.fingerprint}),"button primary"));
      side.append(confirm);
    }else{
      const controls=actions(button("Add slide",add));
      if(!current.source && !current.master && !current.steps && !current.film)controls.append(button("Edit",()=>edit(current)));
      if(i>0)controls.append(button("Earlier",()=>change("earlier",{id:selected})));
      if(next)controls.append(button("Later",()=>change("later",{id:selected})));
      if(view.slides.length>1)controls.append(button("Remove",()=>{
        if(confirm("Remove this slide from the deck?"))change("remove",{id:selected});
      }));
      side.append(controls);
    }
    const jump=view.slides.find(s=>s.id===view.recommended && s.id!==selected);
    if(jump)side.prepend(button("Preview relevant work · "+jump.title,()=>{selected=jump.id;render();}));
    const suggestion=view.suggestion;
    if(suggestion || next){
      const box=node("div","","deck-next");
      const s=suggestion??next;
      box.append(info(suggestion?"Suggested example":"Up next"),node("strong",s.title),node("p",s.body));
      if(suggestion){
        const choice={id:s.id,signature:s.signature};
        box.append(actions(button("Use next",()=>change("use",choice),"button outline"),button("Skip",()=>change("skip",choice))));
      }
      side.append(box);
    }
  }
  function resume(){
    if(!document.hidden && !sample && !busy && !dialog.open)read();
  }
  document.addEventListener("meet-bot:deck-changed",()=>{
    if(!sample && !busy && !dialog.open)read();
  },{signal});
  document.addEventListener("visibilitychange",resume);
  function leave(){for(const clip of clips)URL.revokeObjectURL(clip.frame.clip);controller.abort();canvas?.player?.stop();document.removeEventListener("visibilitychange",resume);closed=true;clearTimeout(timer);stop();window.removeEventListener("pagehide",leave);}
  window.addEventListener("pagehide",leave);
  read();
  return leave;
}
