(() => {
  if (globalThis.meetBotPanel?.isConnected) return;
  const api = globalThis.browser || globalThis.chrome;
  const companion = location.href.startsWith(api.runtime.getURL("companion.html") + "?");
  const callId = companion ? Number(new URL(location.href).searchParams.get("call")) : null;
  const send = (type, fields = {}) => api.runtime.sendMessage({type: "meet-bot:" + type, ...fields});

  function el(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    node.append(...children);
    return node;
  }

  const paths = {
    // Lucide 0.577.0, flattened to match the panel's single-path icons.
    captions: "M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2ZM7 15h4M15 15h2M7 11h2M13 11h4",
    group: "M18 21a8 8 0 0 0-16 0M15 8a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM22 20c0-3.37-2-6.5-4-8a5 5 0 0 0-.45-8.3",
    mic: "M12 19v3M19 10v2a7 7 0 0 1-14 0v-2M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0Z",
    headphones: "M3 14h3a2 2 0 0 1 2 2v3a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a9 9 0 0 1 18 0v7a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3",
    plan: "M13 5h8M13 12h8M13 19h8m-18-2 2 2 4-4M3 7l2 2 4-4",
    search: "m21 21-4.34-4.34M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z",
    audio: "M2 10v3M6 6v11M10 3v18M14 8v7M18 5v13M22 10v3",
    slide: "M3 4h18v14H3zM8 21h8M12 18v3M7 9h10M7 13h6",
    motion: "M4 3h16a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM10 8l6 4-6 4z",
    up: "m5 14 7-7 7 7", forward: "M5 12h14m-6-6 6 6-6 6", back: "M19 12H5m6 6-6-6 6-6",
    external: "M7 17 17 7M7 7h10v10", dots: "M5 12h.1m6.9 0h.1m6.9 0h.1",
    transcript: "M4 7h16M4 12h16M4 17h10", ask: "M4 5h16v12H9l-5 4z",
    account: "M15.5 8a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 20a7 7 0 0 1 14 0",
    close: "m6 6 12 12M18 6 6 18", pin: "M4 5h16v14H4zM11 11h6v5h-6z"
  };
  function icon(name) {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(ns, "path");
    for (const [key, value] of Object.entries({d: paths[name], fill: "none", stroke: "currentColor",
      "stroke-width": name === "dots" ? 3.5 : 1.75, "stroke-linecap": "round", "stroke-linejoin": "round"})) path.setAttribute(key, value);
    svg.append(path);
    return svg;
  }

  function button(label, className, handler, glyph) {
    const node = el("button", {type: "button", class: className, "aria-label": label, title: label});
    if (glyph) node.append(icon(glyph));
    if (!className.includes("icon")) node.append(label);
    node.addEventListener("click", event => {
      if (event.isTrusted) void Promise.resolve(handler()).catch(() => feedback("error", "Connection interrupted. Reopen the extension to try again."));
    });
    return node;
  }

  const host = el("div", {id: "meet-bot-root", hidden: ""});
  // It is a shared tab. Use a closed root on Meet to keep page scripts away from the controls.
  const root = host.attachShadow({mode: location.origin === "https://meet.google.com" ? "closed" : "open"});
  // A constructed sheet also works when the host page disallows inline <style> elements.
  const sheet = new CSSStyleSheet();
  sheet.replaceSync(globalThis.meetBotIslandStyle);
  root.adoptedStyleSheets = [sheet];
  const move = el("button", {type: "button", class: "move", "aria-label": "Move panel", title: "Drag, or use the arrow keys to move"});
  const wave = el("span", {class: "wave", "aria-hidden": "true"});
  for (let bar = 0; bar < 5; bar++) wave.append(el("i"));
  move.append(wave);
  const name = el("h2", {class: "name"}, "Meet Bot");
  const elapsed = el("span", {class: "elapsed", hidden: ""});
  const stop = button("Stop transcription", "icon stop", () => changeCapture("stop"));
  const more = button("More controls", "icon", () => go(view === "menu" ? "home" : "menu"), "dots");
  const collapse = button("Collapse", "icon collapse", () => setCompact(!compact), "up");
  collapse.setAttribute("aria-controls", "panel-body");
  more.setAttribute("aria-controls", "panel-body");
  const header = el("header", {}, move, name, elapsed, el("span", {class: "spacer"}), stop, more, collapse);

  // 21st.dev / cnippet-switch (18706). Keep native inputs and full-row labels.
  function setting(input, glyph, title, description) {
    const id = "hint-" + glyph;
    input.setAttribute("aria-describedby", id);
    return el("label", {class: "setting"}, icon(glyph),
      el("span", {}, title, el("small", {id}, description)), input);
  }
  const headline = el("h3", {class: "label"});
  const note = el("p", {class: "detail"});
  const start = button("Start transcription", "primary", () => changeCapture("start"), "audio");
  const connect = button("Open workspace", "primary", () => send("open-account"));
  const mic = el("input", {type: "checkbox", "aria-label": "Include my microphone, even when muted in Meet"});
  mic.checked = true;
  const headphones=el("input",{type:"checkbox"});
  const headphoneLabel=setting(headphones,"headphones","Headphones only","Turn off microphone filters.");
  mic.addEventListener("change",()=>{if(!mic.checked)headphones.checked=false;render();});
  const captionMode=el("input",{type:"checkbox","aria-label":"Use Meet captions"});
  const captionLabel=setting(captionMode,"captions","Use Meet captions","Skip the speech API fee.");
  captionMode.addEventListener("change",()=>{feedback("","");render();});
  const micLabel = setting(mic,"mic","Include my microphone","Captures your voice even when muted in Meet.");
  const groupMode=el("input",{type:"checkbox","aria-label":"Group call"});
  const groupLabel=setting(groupMode,"group","Group call","Identify speakers using Meet captions.");
  const team=el("input",{"aria-label":"Our team",placeholder:"Teammates besides you",maxlength:"600",autocomplete:"off"});
  const clients=el("input",{"aria-label":"Clients",placeholder:"Client names",maxlength:"600",autocomplete:"off"});
  const roster=el("div",{class:"roster",hidden:""},
    el("label",{},"Our team",team),el("label",{},"Clients",clients),
    el("p",{},"Use exact caption names, separated by commas. “You” is on our team. Leave duplicate names out."));
  roster.addEventListener("input",()=>feedback("",""));
  groupMode.addEventListener("change",()=>{feedback("","");render();});
  const autoPlan=el("input",{type:"checkbox","aria-label":"Plan MVP automatically"});
  const autoLabel=setting(autoPlan,"plan","Plan MVPs automatically","GPT uses the full transcript of this call.");
  const githubOptIn=el("input",{type:"checkbox","aria-label":"Look up named GitHub projects"});
  const githubLabel=setting(githubOptIn,"search","Look up GitHub projects","Send only the project name to public search.");
  const consent = el("p", {class: "privacy", id:"consent"});
  start.setAttribute("aria-describedby", consent.id);
  const filing=el("a",{class:"text",target:"_blank",rel:"noopener noreferrer"},"File in a new or existing project ",icon("external"));
  const captureOptions=el("div",{class:"settings",role:"group","aria-label":"Transcription settings"},
    captionLabel,groupLabel,roster,micLabel,headphoneLabel);
  const assistance=el("div",{class:"settings",role:"group","aria-label":"Optional assistance"},autoLabel,githubLabel);
  const setup = el("section", {class:"setup"}, headline, filing, note, captureOptions, assistance,
    el("div", {class:"actions"},consent,start,connect));

  const resultTitle = el("h3", {class: "kicker"});
  const resultText = el("p", {class: "cue"});
  const evidence = el("ul", {class: "source", id: "evidence", "aria-label": "Evidence"});
  const nextAsk = el("p", {class:"next"});
  const points=el("ul",{id:"cue-points",hidden:""});
  const togglePoints=button("View more","text cue-toggle",()=>{
    if(job?.presenting)job.folded=!job.folded;
    else expanded=!expanded;
    render();
  },"up");
  togglePoints.setAttribute("aria-controls",points.id);
  const older=button("Previous suggestion","icon",()=>browse(-1),"back");
  const newer=button("Next suggestion","icon",()=>browse(1),"forward");
  const latest=button("Latest suggestion","text",()=>browse(Infinity));
  const position=el("span",{class:"cue-position"});
  const navigation=el("div",{class:"cue-nav",role:"group","aria-label":"Suggestion history"},latest,older,position,newer);
  const returnToCall=button("Back to suggestions","text",()=>{
    job.presenting=false;
    render();
  });
  const result = el("section", {id: "result", hidden: "", "aria-live": "polite"},
    el("div",{class:"cue-heading"},resultTitle,navigation), resultText, nextAsk, togglePoints, points, evidence, returnToCall);
  const startAfterQuestion = button("Back to call setup", "text", () => {manualCue=undefined;render();});
  const pitchLink=el("a",{class:"text",target:"_blank",rel:"noopener noreferrer"},"Open pitch & studio ",icon("external"));
  const studioPane=el("div",{class:"view live-studio",hidden:""});
  const studioNote=el("p",{class:"studio-note",role:"status"});
  const newSlide=button("Slide","text",()=>showStudio("custom"),"slide");
  const explainer=button("Explainer","text",()=>showStudio("motion"),"motion");
  const resumeStudio=button("Resume draft","text",()=>showStudio());
  const studioTools=el("div",{class:"studio-tools"},newSlide,explainer,resumeStudio,pitchLink);
  const home = el("div", {class: "view"}, setup, result, studioTools, studioNote, startAfterQuestion);

  let editor,studioCall;
  function updateStudioTools(){
    const mode=editor?.state;
    const pending=!!mode && mode!=="brief";
    newSlide.hidden=explainer.hidden=pending;
    resumeStudio.hidden=!pending;
    if(pending){
      const label=mode==="waiting"?"Creating…":mode==="error"?"Check draft":editor.kind==="motion"?"Resume explainer":"Resume slide";
      resumeStudio.textContent=label;
      resumeStudio.setAttribute("aria-label",label);
    }
  }
  async function showStudio(kind){
    if(state.phase!=="live" || !state.meetingId)return;
    go("studio");
    if(editor){editor.open(undefined,kind);return;}
    studioCall?.controller.abort();
    const controller=new AbortController(),meetingId=state.meetingId;
    const {signal}=controller;
    studioCall={controller,meetingId};
    const request=async(operation,fields={})=>{
      const reply=await send("creative",{operation,meetingId,...fields});
      if(!reply || reply.error)throw Error(reply?.error || "Could not reach the meeting deck.");
      return reply;
    };
    studioPane.replaceChildren(back("Back"),el("p",{},"Opening the meeting deck…"));
    studioNote.textContent="";
    try{
      const context=await request("context");
      if(signal.aborted || view!=="studio")return;
      editor=globalThis.meetBotStudio(studioPane,()=>context,async(action,values,requestId)=>{
        const {page}=await request("append",{slide:{...values,action,requestId}});
        if(!signal.aborted)studioNote.textContent=(action==="motion"?"Explainer":"Slide")+" added · Page "+page;
      },signal,{
        art:async file=>(await request("art",{file})).data,
        refresh:async()=>Object.assign(context,await request("context")),
        generate:brief=>request("generate",{brief}),
        async movie(path){
          // Meet never requests a private workspace URL directly. Only verified
          // MP4 bytes are turned into a short-lived local video for the overlay.
          const chunks=[];
          let offset=0,total;
          do{
            if(signal.aborted)throw Error("Call ended.");
            const part=await request("movie",{path,offset});
            const bytes=Uint8Array.from(atob(part.base64),ch=>ch.charCodeAt(0));
            if(!bytes.length || !Number.isInteger(part.total) || part.total>64000000 ||
               total && total!==part.total)throw Error("Incomplete film.");
            total=part.total;chunks.push(bytes);offset+=bytes.length;
          }while(offset<total);
          if(offset!==total)throw Error("Incomplete film.");
          return new Blob(chunks,{type:"video/mp4"});
        },
        close:()=>go("home"),
        update:()=>{
          updateStudioTools();
          if(view!=="studio")studioNote.textContent=["editing","preview"].includes(editor.state)?"Draft ready to review.":"Check your draft.";
        }
      });
      editor.open(undefined,kind);
    }catch(error){
      if(!signal.aborted && view==="studio")studioPane.replaceChildren(back("Back"),el("p",{},error.message));
    }
  }

  const recordLink = el("a", {target: "_blank", rel: "noopener noreferrer"}, icon("external"), "Open meeting record");
  const accountButton = button("Workspace settings", "", () => send("open-account"), "account");
  const workspace = button("Open sales workspace", "", () => send("workspace"), "external");
  const askButton = button("Ask a different question", "", () => go("ask"), "ask");
  const transcriptButton = button("Latest transcript", "", () => go("transcript"), "transcript");
  const detach = button("Open separate window", "", async () => {
    const reply = await send("detach", {setup: !running()});
    if (!reply || reply.error) { feedback("error", reply?.error || "Could not open the separate window."); return; }
    host.hidden = true;
    go("home");
  }, "pin");
  const pin = button("Pin above call", "", async () => {
    const float = await window.documentPictureInPicture.requestWindow({width: 428, height: 220});
    float.document.documentElement.style.background = "#e0e3ec";
    float.document.body.append(host);
    const adopted = new float.CSSStyleSheet();
    adopted.replaceSync(globalThis.meetBotIslandStyle);
    root.adoptedStyleSheets = [adopted];
    pin.hidden = true;
    go("home");
    float.addEventListener("pagehide", () => { document.body.append(host); root.adoptedStyleSheets = [sheet]; pin.hidden = false; }, {once: true});
  }, "pin");
  const close = button("Close panel", "", () => {
    if (companion) window.close();
    else { host.hidden = true; go("home"); }
  }, "close");
  const sharing = el("p", {class: "privacy"}, companion ? "Share the Meet tab to keep this separate window out of the presentation." : "Sharing this tab or your entire screen can show the overlay.");
  function planNow(){
    if(state.phase!=="live" || job)return;
    if(!proposal)syncProposal(true);
    if(!proposal)return;
    proposal.manual=true;proposal.later=false;go("home");
    if(!proposal.edit)void requestPlan();
  }
  const planFromMenu=button("Plan MVP with GPT","",planNow,"plan");
  const quickPlan=button("Plan MVP","text",planNow,"plan");
  quickPlan.title="Send the saved conversation to GPT for a plan. Review before building.";
  studioTools.insertBefore(quickPlan,pitchLink);
  const planNotice=el("p",{class:"privacy"},"Planning shares this call’s transcript with OpenAI. Prior examples require a client request.");
  const menu = el("div", {class: "view menu"}, transcriptButton, askButton, planFromMenu, planNotice, recordLink, workspace, detach, pin, accountButton, close, sharing);
  const back = label => button(label, "text", () => go("home"), "back");
  const finalTurn = el("p", {id: "final-turn"});
  const interimTurn = el("p", {id: "interim-turn"});
  const transcript = el("section", {class: "view"}, back("Back"), el("h3", {class: "label"}, "Latest transcript"),
    el("div", {class: "transcript", "aria-live": "polite"}, finalTurn, interimTurn));
  const question = el("textarea", {id: "question", rows: "2", maxlength: "500", placeholder: "What would you like to ask?"});
  const askSubmit = el("button", {type: "submit", class: "primary"}, "Ask GPT");
  const githubSubmit=el("button",{type:"submit",value:"github",class:"text"},"GitHub");
  const webSubmit=el("button",{type:"submit",value:"web",class:"text"},"Web search");
  const ask = el("form", {class: "view"}, back("Back"), el("label", {class: "label", for: "question"}, "Ask about our work or look up a public project"),
    question,el("p",{class:"privacy"},"Ask GPT uses agency facts. For public search, enter a product name or GitHub owner/repo. No transcript is sent."),
    el("div", {class: "actions"}, askSubmit,githubSubmit,webSubmit));
  const brief = el("p", {class:"brief",id:"proposed-brief",dir:"auto"});
  const draft = el("textarea", {id:"draft",rows:"3","aria-label":"What Codex will build",placeholder:"Describe the demo with fictional examples."});
  const instruction = el("div",{class:"privacy"},meetBotBrief.instruction,
    el("details",{},el("summary",{},"Build instructions"),meetBotBrief.contract));
  const planButton=button("Plan with GPT","text",requestPlan);
  const planningNote=el("span",{},"Uses this call’s transcript");
  const rehearse=button("Open rehearsal","text",async()=>{
    if(!proposal?.instant || rehearse.hidden)return;
    try{
      const response=await send("cloud",{operation:"rehearse",meetingId:proposal.meetingId,
        actionId:proposal.actionId,through:proposal.through,spec:proposal.instant});
      if(response?.error)issue.textContent=response.error;
    }catch{issue.textContent="Reopen the meeting to try the preview.";}
  });
  const planRow=el("div",{class:"plan-row"},planButton,planningNote,rehearse);
  const promptText=el("p",{class:"plan-text"});
  const promptSummary=el("summary",{},"Full brief for Codex");
  const promptView=el("details",{class:"privacy"},promptSummary,promptText);
  const keepScope=button("Keep this plan","text",()=>{
    if(proposal?.through && state.savedTurn){
      proposal.through=state.savedTurn;
      proposal.error="";
      renderProposal();
    }
  });
  const issue = el("p",{class:"issue",role:"status"});
  const approve = button("Approve","primary",approveBuild);
  const change = button("Change","text",()=>{
    if(!proposal || proposal.pending)return;
    proposal.edit=true;proposal.planFailed=false;
    proposal.question="";
    proposal.error="";
    draft.rows=proposal.through?8:3;
    render();draft.focus();
  });
  const later = button("Later","text",()=>{
    if(!proposal || proposal.pending)return;
    proposal.later=true;
    resume.textContent="Resume build";
    render();resume.focus();
  });
  const resume = button("Resume build","text",()=>{
    if(!proposal)return;
    proposal.later=false;
    render();
    if(proposal.edit)draft.focus();
  });
  const build = el("section",{class:"build","aria-label":"Codex Cloud"},
    el("h3",{class:"kicker"},"Send to Codex Cloud"), brief, draft, promptView, planRow, instruction, issue, keepScope,
    el("div",{class:"actions"},approve,change,later));
  const progress = el("div",{class:"progress",role:"status"});
  home.append(build,resume,progress);
  const {phases,stages}=meetBotBrief;
  let proposal,job,poll;
  draft.addEventListener("input",()=>{
    if(!proposal || !proposal.edit || proposal.pending)return;
    proposal.instant=undefined;
    proposal.text=draft.value;
    proposal.error="";
    renderProposal();
  });
  function resetBuild(){
    clearTimeout(poll);
    job=proposal=undefined;
    delete progress.dataset.state;
    draft.value=brief.textContent=progress.textContent="";
  }
  async function requestPlan(){
    const current=proposal;
    if(!current || current.pending || current.edit || current.queued || current.planning)return;
    current.instant=undefined;
    current.planning=true;current.planFailed=false;current.error="";renderProposal();
    try{
      const result=await send("cloud",{operation:"plan",approved:true,revisionOf:current.revisionOf,meetingId:current.meetingId,actionId:current.actionId});
      if(proposal!==current)return;
      if(result?.error)throw Error(result.error);
      if(result?.question){
        current.through=undefined;
        current.text=draft.value="";
        current.summary="";
        current.question=result.question;
        return;
      }
      if(!result?.through || !result.summary || typeof result.brief!=="string" || meetBotBrief.issue(result.brief,4800))
        throw Error("Check the generated brief before continuing. Retry or use Change.");
      current.question="";
      current.through=result.through;
      current.instant=result.instant;
      current.summary=result.summary;
      current.text=draft.value=promptText.textContent=result.brief;
      promptSummary.textContent="Customer view, architecture and brief · "+result.turns+" turns"+(result.reference?" · "+result.reference:"");
      promptView.open=false;
    }catch(error){
      current.error=error.message || "Planning failed. Retry or use Change.";
      current.planFailed=true;
    }
    finally{current.planning=false;if(proposal===current)renderProposal();}
  }
  function syncProposal(manual=false){
    const action=state.action || ((manual || proposal?.actionId==="")?{id:"",brief:"",status:"proposed"}:null);
    if(proposal?.revisionOf && proposal.actionId===(state.action?.id??"") && proposal.original===(state.action?.brief??""))return;
    if(job && meetBotBrief.active(job.phase))return;
    if(!action || action.status!=="proposed" || action.id===job?.actionId){
      proposal=undefined;
      return;
    }
    if(action.id===proposal?.actionId && action.brief===proposal.original){if(manual)proposal.manual=true;return;}
    const text=meetBotBrief.draft(action);
    const changed=proposal?.edit || proposal?.pending;
    proposal={manual,meetingId:state.meetingId,actionId:action.id,original:action.brief,text,
      edit:false,later:Boolean(changed),pending:false,error:changed?"The request changed. Check this new brief.":""};
    resume.textContent=changed?"Check updated brief":"Resume build";
    promptView.open=false;promptText.textContent="";
    draft.value=text;
    brief.textContent=text;
    const pending=proposal;
    const automatic=autoPlan.checked && !manual && !changed && !job;
    if(automatic)pending.queued=true;
    if(!job)void send("cloud",{operation:"status",meetingId:state.meetingId,actionId:action.id}).then(saved=>{
      if(proposal!==pending || pending.pending || pending.edit)return;
      pending.queued=false;
      if(!saved?.phase || saved.phase==="idle"){
        if(automatic && !pending.later)void requestPlan();
        else renderProposal();
        return;
      }
      job={meetingId:state.meetingId,actionId:action.id,started:saved.updated};
      proposal=undefined;
      trackBuild(job,saved);render();
    }).catch(()=>{
      if(proposal===pending){pending.queued=false;renderProposal();}
    });
  }
  function revise(){
    if(!job?.id || job.phase!=="ready" || job.actionId!==(state.action?.id??""))return;
    job.presenting=false;
    const text=job.brief || state.action?.brief || "";
    proposal={meetingId:job.meetingId,actionId:job.actionId,original:state.action?.brief??"",
      revisionOf:job.id,text,through:state.savedTurn,edit:false,later:false,pending:false,
      summary:"Edit the approved scope or refresh from this call. A new build creates a separate link. The previous demo stays available."};
    draft.value=promptText.textContent=text;
    promptSummary.textContent="Previous brief · version "+(job.version||1);
    promptView.open=false;
    render();
  }
  const reviseButton=button("Revise MVP","text",revise);
  const presentButton=button("Presenter notes","text",()=>{
    job.presenting=true;job.folded=false;
    render();
    result.scrollIntoView({block:"nearest"});
  });
  function renderProposal(){
    presentButton.hidden=!job?.guide || job.presenting;
    const show=Boolean(account.signedIn && state.phase==="live" && proposal && (!account.demo || proposal.manual));
    build.hidden=!show || proposal.later;
    resume.hidden=!show || !proposal.later;
    progress.hidden=!job || !account.signedIn;
    reviseButton.hidden=!!proposal || job?.actionId!==(state.action?.id??"");
    if(job && !progress.hidden && progress.dataset.state!==job.message+(job.path||"")){
      progress.dataset.state=job.message+(job.path||"");
      progress.replaceChildren(el("span",{},job.message));
      if(meetBotBrief.active(job.phase)){
        progress.append(el("progress",{max:stages.length,value:stages.indexOf(job.phase)+1,"aria-label":"Build stage"}));
      }
      const url=meetBotBrief.preview(job,account.origin);
      if(url){
        const copy=button("Copy link","text",async()=>{
          try{await navigator.clipboard.writeText(url);copy.textContent="Copied";}
          catch{copy.textContent="Copy from preview";}
        });
        progress.append(el("a",{href:url,target:"_blank",rel:"noopener noreferrer"},"Open preview ↗"),copy,presentButton,reviseButton);
      }
    }
    if(!show)return;
    const stale=Boolean(proposal.through && state.savedTurn && state.savedTurn!==proposal.through);
    const busy=proposal.pending||proposal.planning||proposal.queued;
    rehearse.hidden=!proposal.instant || !!busy || stale || !!state.syncError;
    planningNote.hidden=!rehearse.hidden;
    planRow.hidden=Boolean(proposal.edit);
    planButton.disabled=Boolean(busy);
    const label=proposal.planning?"Planning…":proposal.through?"Refresh plan":"Plan with GPT";
    planButton.textContent=label;planButton.setAttribute("aria-label",label);
    planningNote.textContent=proposal.planning?"Reading this conversation":proposal.through?"Based on this call":"Uses this call’s transcript";
    promptView.hidden=!proposal.through || proposal.edit || !!proposal.question;
    keepScope.hidden=!stale || !!proposal.question || !!busy;
    brief.textContent=proposal.question || proposal.summary || proposal.text;
    draft.hidden=!proposal.edit;
    brief.hidden=proposal.edit;
    change.hidden=proposal.edit;
    change.disabled=draft.readOnly=Boolean(busy);
    later.disabled=proposal.pending;
    const warning=proposal.question?"":meetBotBrief.issue(proposal.text,proposal.through?4800:450);
    const unchanged=proposal.revisionOf && proposal.text===job?.brief;
    approve.disabled=Boolean(unchanged || warning || busy || proposal.planFailed || proposal.question || stale || state.syncError);
    approve.textContent=proposal.pending?"Checking…":proposal.revisionOf?"Approve revision":"Approve";
    instruction.hidden=!!account.demo;
    build.querySelector("h3").textContent=account.demo?"MVP plan":"Send to Codex Cloud";
    if(account.demo)approve.textContent="Copy prompt";
    approve.setAttribute("aria-label",approve.textContent);
    issue.textContent=proposal.error || (busy?"":proposal.question?"Clarify before building.":stale?"New conversation since this plan. Refresh or keep this scope.":warning);
  }
  function trackBuild(current,response){
    if(job!==current)return;
    const previousPhase=current.phase;
    const wasReady=previousPhase==="ready";
    if(response?.id){
      current.id=response.id;current.brief=response.brief;current.version=response.version;current.revisionOf=response.revisionOf;
    }
    // A missed read is not a state transition. Keep a confirmed preview
    // available while the next request catches up.
    if(response?.phase && response.phase!=="idle"){
      current.phase=response.phase;
      current.path=response.path;
      current.message=response.reconnecting?"Retrieving the result from the same Codex chat…":phases[current.phase];
    }else if(!wasReady){
      current.message="Reconnecting to build status…";
    }
    const guide=response?.presenter;
    const showGuide=guide && meetBotBrief.preview(current,account.origin) && current.guide?.id!=="guide:"+current.id;
    if(showGuide){
      current.guide={id:"guide:"+current.id,kind:"presenter",text:guide.say,
        nextQuestion:guide.fromBrief?"From the approved brief · Check these steps first":"Sample data only · No live actions",
        details:[...guide.steps,"Ask — "+guide.ask]};
      current.presenting=!expanded && !manualCue && view==="home";
      current.folded=false;
    }else if(current.phase!=="ready"){
      current.guide=undefined;current.presenting=false;
    }
    if(showGuide || previousPhase!==current.phase && ["ready","failed","uncertain","revoked"].includes(current.phase)){
      compact=false;
      render();
    }
    renderProposal();
    if(current.phase && !meetBotBrief.active(current.phase) && current.phase!=="ready")return;
    if(Date.now()-current.started>60*60*1000){
      if(current.phase!=="ready"){current.phase="uncertain";current.message=phases.uncertain;renderProposal();}
      return;
    }
    poll=setTimeout(async()=>{
      let update;
      try { update=await send("cloud",{operation:"status",meetingId:current.meetingId,actionId:current.actionId}); }
      catch { /* Reopen the saved record to recover the job status. */ }
      trackBuild(current,update);
    },current.phase==="ready"?15000:4000);
  }
  async function approveBuild(){
    const current=proposal;
    if(!current || current.later || current.pending || approve.disabled || build.hidden || compact || view!=="home")return;
    if(account.demo){
      try{await navigator.clipboard.writeText(meetBotBrief.prompt(current.text));issue.textContent="Copied. Paste in Codex to build.";}
      catch{current.edit=true;render();draft.focus();draft.select();}
      return;
    }
    current.pending=true;current.error="";renderProposal();
    try {
      const response=await send("cloud",{operation:"approve",approved:true,meetingId:current.meetingId,
        actionId:current.actionId,original:current.original,brief:current.text,revisionOf:current.revisionOf,planThrough:current.through});
      if(response?.error){current.error=response.error;return;}
      if(state.meetingId!==current.meetingId || !running())return;
      if(proposal===current)proposal=undefined;
      clearTimeout(poll);delete progress.dataset.state;
      job={meetingId:current.meetingId,actionId:current.actionId,started:Date.now()};
      trackBuild(job,response);
    }catch{current.error="Could not confirm submission. Check your cloud chats.";}
    finally{current.pending=false;render();}
  }
  const status = el("p", {class: "status", role: "status"});
  const body = el("div", {id: "panel-body", class: "body"}, home, menu, transcript, ask, studioPane, status);
  const panel = el("section", {class: "island", role: "region", "aria-label": "Meet Bot"}, header,
    el("div", {class:"drawer"}, body));
  root.append(panel);
  document.body.append(host);
  globalThis.meetBotPanel = host;

  const idle = {phase: "idle", turn: "", interim: ""};
  let state = idle, account = {}, view = "home", compact = false, pending = false, revision = 0;
  let manualCue, recordId, startTime, ticker, hasNewCue = false;
  let notice = {kind: "", text: ""};
  const running = () => ["connecting", "live", "finishing"].includes(state.phase);
  function feedback(kind, text) {
    notice = {kind, text};
    renderStatus();
  }
  function renderStatus() {
    const issue = state.syncError || (state.phase === "error" && state.message) || "";
    status.dataset.state = issue ? "error" : notice.kind;
    status.textContent = issue || notice.text || state.health || state.gptStatus || "";
  }
  function tick() {
    const seconds = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    if(checkCue && Date.now()>=checkUntil){checkCue=undefined;render();}
    elapsed.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  }
  function setCompact(value) {
    compact = value;
    if (!compact) hasNewCue = false;
    render();
  }
  function go(next) {
    if(view==="studio" && next!=="studio")editor?.pause();
    view = next;
    compact = false;
    hasNewCue = false;
    notice = {kind: "", text: ""};
    render();
    if(view==="transcript"){
      const box=finalTurn.parentElement;
      box.scrollTop=box.scrollHeight;
    }
    if (view === "ask") question.focus();
    else if (view === "menu") (transcriptButton.hidden ? accountButton : transcriptButton).focus();
    else if (view === "home" && !host.hidden) more.focus();
  }
  // Keep the selected object stable, including when an earlier reply finishes late.
  const recentTurns=[], cues=[], seen=new Set(), speakers=new Map();
  let selected,displayedCue,expanded=false,previousTurn,historyMeeting,checkCue,checkUntil=0;
  function resetHistory(){
    cues.length=0;seen.clear();speakers.clear();
    selected=checkCue=historyMeeting=manualCue=undefined;
    expanded=hasNewCue=false;
  }
  function remember(cue,speaker,select=false,restore=false){
    if(!cue?.text || !cue.id || seen.has(cue.id))return;
    seen.add(cue.id);
    if(cue.kind==="check"){
      if(!expanded && !selected){checkCue=cue;checkUntil=Date.now()+5000;}
      return;
    }
    checkCue=undefined;
    const source=speakers.get(cue.turnId);
    const item={cue,speaker:source?.name || speaker,order:source?.order??speakers.size};
    // A later completion for an earlier turn belongs before newer questions.
    const at=restore?-1:cues.findIndex(other=>other.order>item.order);
    if(at<0)cues.push(item);
    else cues.splice(at,0,item);
    if(!selected || select){selected=item;expanded=false;}
    if(!restore && compact && at<0)hasNewCue=true;
  }
  function browse(delta){
    const item=delta===Infinity?cues.at(-1):cues[cues.indexOf(selected)+delta];
    if(!item)return;
    selected=item;expanded=false;hasNewCue=false;
    render();
    navigation.focus({preventScroll:true});
  }
  navigation.tabIndex=-1;
  result.addEventListener("click",event=>{
    if(!event.target.closest("button,a") && !navigation.hidden)navigation.focus({preventScroll:true});
  });
  async function restoreHistory(meetingId){
    try{
      const reply=await send("history",{meetingId});
      if(historyMeeting!==meetingId || !reply?.items?.length)return;
      const live=cues.slice(),current=selected;
      cues.length=0;seen.clear();
      for(const {cue,speaker} of reply.items)remember(cue,speaker,false,true);
      for(const item of live)remember(item.cue,item.speaker,false,true);
      selected=cues.find(item=>item.cue.id===current?.cue.id) || cues.at(-1);
      render();
    }catch{ /* New replies still arrive directly over the live connection. */ }
  }
  function lookupResult(cue,select){
    if(select && job)job.presenting=false;
    if(running())remember({...cue,id:cue.id || "lookup:"+crypto.randomUUID()},undefined,select);
    else manualCue=cue;
  }
  function setSuggestion(value, label, sources = []) {
    resultTitle.textContent = label;
    resultText.textContent = value;
    evidence.replaceChildren(...sources.map(source => {
      let link;
      try { link = new URL(source.url); } catch { /* Plain-text reference. */ }
      return el("li", {}, link?.protocol === "https:"
        ? el("a", {href: link.href, target: "_blank", rel: "noopener noreferrer"}, source.title)
        : source.title);
    }));
  }
  let lookupId=0,lastLookup="",lastLookupAt=0;
  async function spokenLookup(text){
    if(!githubOptIn.checked || view==="ask" || account.demo || state.phase!=="live" || state.verify || companion)return;
    const match=/^(?:please )?(?:how does |what is |search github for |look up |explain |(?:we use |we use a |they use |the )(?:tool |app |project |library )(?:called |named )?)([a-z][a-z0-9_-]{2,40}(?:\/[a-z0-9_-]{1,50})?)(?: work| on github)?[.?! ]*$/i.exec(text.trim());
    if(!match || /^(?:this|that|him|her|you|they|one|everything|something|anything|payment|pricing|delivery|automation|search|software|login|the|our|data|approval)$/i.test(match[1]))return;
    const name=match[1],meeting=state.meetingId;
    if(Date.now()-lastLookupAt<10000 || lastLookup===name.toLowerCase())return;
    lastLookup=name.toLowerCase();lastLookupAt=Date.now();
    try{
      const reply=await send("suggest",{mode:"github",question:name,meetingId:meeting});
      if(state.meetingId!==meeting || state.phase!=="live" || !reply?.result)return;
      lookupResult(reply.result,false);render();
    }catch{ /* The regular caption and suggestion paths stay live. */ }
  }
  function receiveState(next) {
    if (!next?.phase) return;
    const previous = state;
    state = next;
    if (state.meetingId) recordId = state.meetingId;
    if (state.phase === "connecting" || (state.phase==="live" && (!previous.meetingId || state.meetingId !== previous.meetingId))) {
      lookupId++;lastLookup="";lastLookupAt=0;recentTurns.length=0;previousTurn=undefined;resetHistory();
      resetBuild(); view = "home"; notice = {kind: "", text: ""};
    }
    if(state.phase==="live" && state.meetingId && historyMeeting!==state.meetingId){
      historyMeeting=state.meetingId;
      void restoreHistory(historyMeeting);
    }
    const turnKey=state.turnId || state.latest || [state.speaker,state.turn].join(":");
    if(state.turn && turnKey!==previousTurn){
      previousTurn=turnKey;
      if(!speakers.has(turnKey))speakers.set(turnKey,{name:state.speaker,order:speakers.size+1});
      if(view!=="ask")lookupId++;
      void spokenLookup(state.turn);
      const check=state.verify ? " · Confirm “"+state.verify+"”" : "";
      recentTurns.push((state.speaker ? state.speaker+" — " : "")+state.turn+check);
      if(recentTurns.length>6)recentTurns.shift();
    }
    if(running()){
      remember(state.suggestion,state.speaker);
      remember(state.historyCue);
    }
    if (state.phase === "live" && !startTime) {
      startTime = Date.now(); tick(); ticker = setInterval(tick, 1000);
    }
    if (!running()) {
      resetHistory();
      if(previous.phase==="live" || previous.phase==="finishing"){
        lookupId++;githubOptIn.checked=false;
        view="home";compact=false;manualCue=undefined;team.value=clients.value="";groupMode.checked=false;autoPlan.checked=false;
      }
      clearInterval(ticker); startTime = undefined;
      resetBuild();
    } else if (state.phase === "live") syncProposal();
    render();
  }
  function render() {
    const checking=account.signedIn===undefined;
    const signed = account.signedIn === true, captions = account.mode === "captions" || state.captions || groupMode.checked || captionMode.checked;
    const active = running(), live = state.phase === "live";
    if(studioCall && (!live || studioCall.meetingId!==state.meetingId)){
      studioCall.controller.abort();
      studioCall=editor=undefined;
      studioNote.textContent="";
      if(view==="studio")view="home";
    }
    host.dataset.compact = String(compact);
    host.dataset.expanded = String(!compact);
    panel.dataset.phase = state.phase;
    body.inert = compact;
    collapse.setAttribute("aria-expanded", String(!compact));
    collapse.setAttribute("aria-label", compact ? "Expand" : "Collapse");
    collapse.title = compact ? "Expand" : "Collapse";
    more.setAttribute("aria-expanded", String(view === "menu" && !compact));
    name.textContent = compact && live && checkCue ? checkCue.text : compact && hasNewCue ? "New reply" : ({live: captions ? "Captions" : "Listening", connecting: "Connecting", finishing: "Saving"})[state.phase] || "Meet Bot";
    elapsed.hidden = !live;
    move.title=live && !captions ? (state.includeMic?"Tab and microphone active":"Tab audio only") : "Drag to move";
    name.title=move.title;
    stop.hidden = !active;
    stop.disabled = pending || state.phase === "finishing";
    for (const [key, node] of Object.entries({home, menu, transcript, ask, studio:studioPane})) node.hidden = view !== key;
    const presenting=signed && job?.presenting;
    returnToCall.hidden=!presenting;
    const cue = signed && (presenting?job.guide:manualCue || checkCue || selected?.cue);
    const index=cues.indexOf(selected);
    navigation.hidden=cues.length<2 || cue!==selected?.cue;
    older.disabled=index<=0;
    newer.disabled=index>=cues.length-1;
    position.textContent=(index+1)+" / "+cues.length;
    latest.hidden=newer.disabled;
    latest.textContent="Latest +"+(cues.length-index-1);
    const open=presenting?!job.folded:!!expanded;
    points.hidden=!open;
    togglePoints.hidden=!cue?.details?.length;
    togglePoints.setAttribute("aria-expanded",String(open));
    const label=open?"View less":"View more";
    togglePoints.lastChild.textContent=label;
    togglePoints.setAttribute("aria-label",label);
    togglePoints.title=label;
    renderProposal();
    setup.hidden = Boolean(cue) || !build.hidden || !progress.hidden || !resume.hidden;
    result.hidden = !cue || (!build.hidden && proposal.edit);
    const cueKey = cue ? JSON.stringify([cue.id, cue.kind, cue.text, cue.source, cue.evidence, cue.nextQuestion,cue.details]) : "";
    if (cue && cueKey !== displayedCue) {
      points.replaceChildren(...(cue.details||[]).map(text=>el("li",{},text)));
      nextAsk.textContent=cue.nextQuestion || "";
      result.dataset.kind = cue.kind || "cue";
      if(presenting)setSuggestion(cue.text,"How to present · Private");
      else if (cue === manualCue || cue.id?.startsWith("lookup:")) setSuggestion(cue.text, cue.evidence?.[0]?.id?.startsWith("public:")?"Public reference":{answer: "Suggested answer", similar_project: "Similar project", follow_up: "Follow-up"}[cue.kind], cue.evidence || []);
      else setSuggestion(cue.text, cue.kind==="check" ? "Voice check passed" : cue.kind==="gpt" ? "GPT suggestion" : cue.nextQuestion ? "Related work" : cue.source ? "From agency knowledge" : "Try saying", cue.source ? [cue.source] : []);
    }
    if(cue && cue===selected?.cue && state.groupCall && selected.speaker)
      resultTitle.textContent="GPT suggestion · "+selected.speaker;
    if(cue?.temporary)resultTitle.textContent="Lookup · Only saved in this tab";
    displayedCue = cueKey;
    const phaseTitle = {connecting:"Connecting to transcription…", finishing:"Saving call…",
      live:state.turn || state.interim ? "Waiting for a suggestion" : captions ? "Check Meet captions" : "Check your audio"};
    headline.textContent = checking ? "Opening workspace…" : !signed ? "Workspace unavailable"
      : phaseTitle[state.phase] || (recordId ? "Call finished" : "Call setup");
    note.textContent = checking || active && !live ? "" : !signed ? "Reopen Meet Bot to reconnect." : active
      ? (state.turn || state.interim ? "" : captions ? "Enable Meet captions, then say “Mic check”." : state.includeMic ? "Tab and microphone on. Say “Mic check” and look for Ready." : "Tab audio only. Ask someone to say “Mic check”.")
       : captions ? "Turn on CC in Meet. Captions are saved as shown. GPT usage still applies." : "English + Hinglish · Deepgram transcribes tab audio and any enabled microphone.";
    start.hidden = !signed || active;
    start.disabled = pending;
    startAfterQuestion.hidden = !cue || active || !signed;
    startAfterQuestion.disabled = pending;
    connect.hidden = checking || signed;
    accountButton.hidden = checking || !!account.localTest;
    planFromMenu.hidden=planNotice.hidden=!live || Boolean(job);
    planFromMenu.disabled=!!proposal?.pending || !!proposal?.planning;
    quickPlan.hidden=planFromMenu.hidden || Boolean(account.demo?proposal?.manual:proposal);
    quickPlan.disabled=!state.savedTurn || !!state.syncError;
    groupLabel.hidden=!signed || active;autoLabel.hidden=groupLabel.hidden || account.demo;
    autoPlan.disabled=groupMode.disabled=team.disabled=clients.disabled=pending;
    roster.hidden=groupLabel.hidden || !groupMode.checked;
    githubLabel.hidden=!signed || active || account.demo;
    captureOptions.hidden=groupLabel.hidden;
    assistance.hidden=autoLabel.hidden && githubLabel.hidden;
    githubOptIn.disabled=pending;
    captionLabel.hidden = !signed || active || groupMode.checked || account.mode==="captions";
    micLabel.hidden = !signed || active || captions;
    headphoneLabel.hidden=micLabel.hidden || !mic.checked;
    mic.disabled=captionMode.disabled=headphones.disabled=pending;
    consent.hidden = active || !signed;
    consent.textContent = (account.demo
      ? "Get everyone’s permission to save the conversation and send captions to OpenAI for suggestions and notes. "
      : "Get everyone’s permission first. OpenAI receives recent lines and agency facts for suggestions, then the transcript for notes. ")+sharing.textContent;
    transcriptButton.hidden = !signed;
    askButton.hidden = !signed || account.demo;
    workspace.hidden = !signed;
    recordLink.hidden = !signed || !recordId || !account.origin;
    studioTools.hidden=pitchLink.hidden=recordLink.hidden || !live;
    updateStudioTools();
    if(!pitchLink.hidden)pitchLink.href=new URL("/#slides/"+encodeURIComponent(recordId),account.origin).href;
    filing.hidden=recordLink.hidden || active;
    if (!recordLink.hidden) {
      filing.href = recordLink.href = new URL("/#record/" + encodeURIComponent(recordId), account.origin).href;
    }
    detach.hidden = companion || !signed;
    pin.hidden = !companion || !window.documentPictureInPicture || Boolean(window.documentPictureInPicture?.window);
    const history=recentTurns.join("\n") || (state.interim ? "" : "No words captured yet.");
    if(finalTurn.textContent!==history){
      finalTurn.textContent=history;
      const box=finalTurn.parentElement;
      box.scrollTop=box.scrollHeight;
    }
    interimTurn.textContent = state.interim || "";
    renderStatus();
  }
  async function refreshAccount() {
    try {
      const next = await send("account");
      if (!next || typeof next.signedIn !== "boolean") throw new Error();
      if (!next.signedIn || account.origin && (next.origin !== account.origin || next.username !== account.username)) {
        team.value=clients.value="";groupMode.checked=false;
        manualCue = undefined; recordId = undefined; resetBuild(); question.value = ""; brief.textContent = ""; view = "home";
        receiveState(idle);
      }
      account = next;
      render();
    } catch { feedback("error", "Could not read your account. Reopen the extension to reconnect."); }
  }

  async function changeCapture(action) {
    if (pending) return;
    pending = true; feedback("", ""); render(); const before = revision;
    const includeMic=action==="start" && !micLabel.hidden && mic.checked;
    try {
      if (action === "start" && companion && !micLabel.hidden && mic.checked) {
        const stream = await navigator.mediaDevices.getUserMedia({audio: true});
        for (const track of stream.getTracks()) track.stop();
      }
      const group=action==="start" && groupMode.checked ? {agency:team.value,client:clients.value} : undefined;
      const reply = await send("transcription", {action, includeMic, group, headphones:includeMic && headphones.checked, useCaptions:captionMode.checked});
      if (reply?.error) feedback("error", reply.error);
      else if (reply?.phase && before === revision) receiveState(reply);
    } catch { feedback("error", "Could not change capture. Check browser permissions and reopen the extension."); }
    finally { pending = false; render(); }
  }
  ask.addEventListener("submit", async event => {
    event.preventDefault();
    if (!event.isTrusted || askSubmit.disabled) return;
    const prompt = question.value.trim();
    if (!prompt) { feedback("error", "Enter a question of 500 characters or fewer."); return; }
    const mode=event.submitter?.value || "agency";
    const id=++lookupId, meeting=state.meetingId;
    askSubmit.disabled=githubSubmit.disabled=webSubmit.disabled=true;
    feedback("",mode==="agency"?"Checking the knowledge library…":"Checking public sources…");
    try {
      const reply = await send("suggest", {question:prompt,mode,meetingId:state.phase==="live"?state.meetingId:undefined});
      feedback("","");
      if(id!==lookupId || view!=="ask"){
        if(meeting && meeting===state.meetingId && state.phase==="live" && reply?.result){
          lookupResult(reply.result,false);
          render();
        }
        return;
      }
      if (!reply?.result) throw new Error(reply?.error || "The workspace did not answer. Try again.");
      expanded=false;lookupResult(reply.result,true);go("home");
    } catch (error) { feedback("error", error.message); }
    finally { askSubmit.disabled=githubSubmit.disabled=webSubmit.disabled=false; }
  });
  let drag;
  function place(left, top) {
    const rect = host.getBoundingClientRect(), viewport = host.ownerDocument.defaultView;
    host.style.transform = "none";
    host.style.left = Math.max(6, Math.min(left, viewport.innerWidth - rect.width - 6)) + "px";
    host.style.top = Math.max(6, Math.min(top, viewport.innerHeight - rect.height - 6)) + "px";
  }
  move.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    const rect = host.getBoundingClientRect();
    drag = {id: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top};
    move.setPointerCapture(event.pointerId);
  });
  move.addEventListener("pointermove", event => {
    if (event.pointerId === drag?.id) place(event.clientX - drag.dx, event.clientY - drag.dy);
  });
  move.addEventListener("lostpointercapture", () => { drag = undefined; });
  move.addEventListener("keydown", event => {
    const offset = {ArrowUp: [0,-16], ArrowDown: [0,16], ArrowLeft: [-16,0], ArrowRight: [16,0]}[event.key];
    if (!offset) return;
    event.preventDefault();
    const rect = host.getBoundingClientRect(); place(rect.left + offset[0], rect.top + offset[1]);
  });
  root.addEventListener("keydown", event => {
    event.stopPropagation();
    if(!event.defaultPrevented && !event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
       !compact && !result.hidden && !navigation.hidden && view==="home" &&
       !event.target.closest("input,textarea,select,[contenteditable]") && ["ArrowLeft","ArrowRight"].includes(event.key)){
      event.preventDefault();
      browse(event.key==="ArrowLeft"?-1:1);
    }
    if (event.key === "Escape") { event.preventDefault(); if (view === "home") setCompact(true); else go("home"); collapse.focus(); }
  });
  function keepInViewport() {
    if (host.hidden || !host.style.left) return;
    const rect = host.getBoundingClientRect(); place(rect.left, rect.top);
  }
  new ResizeObserver(keepInViewport).observe(host);
  window.addEventListener("resize", keepInViewport);
  api.runtime.onMessage.addListener((message, sender) => {
    if (sender.id !== api.runtime.id || companion && message.tabId !== undefined && message.tabId !== callId) return;
    if (message.type === "meet-bot:toolbar") {
      host.hidden = !host.hidden;
      if (!host.hidden) { void refreshAccount(); keepInViewport(); }
    } else if (message.type === "meet-bot:transcription-state") {
      revision++; receiveState(message.state);
    } else if (message.type === "meet-bot:account-changed") void refreshAccount();
  });
  if(!companion && location.origin==="https://meet.google.com"){
    // Same-page Meet exits keep the tab and audio stream alive. Ignore chat and caption text.
    let ending=false;
    setInterval(()=>{
      if(state.phase!=="live" || ending || pending)return;
      const headings=document.querySelectorAll("h1,h2,[role=heading],[role=alert],main [role=status]");
      const left=[...headings].some(n=>n.getClientRects().length &&
        /^(?:you(?:['’]ve| have)? left the meeting|(?:the |this )?(?:call|meeting) (?:has )?ended(?: for everyone)?|you were removed from the meeting)[.!]?$/i.test(n.textContent.trim()));
      // Meet sometimes renders the exit screen as plain divs with a Rejoin button.
      if(!left){
        const rejoin=[...document.querySelectorAll("button,[role=button]")].some(n=>
          n.getClientRects().length && /^rejoin$/i.test(n.textContent.trim()));
        if(!rejoin || !/you(?:['’]ve| have)? left the meeting|meeting (?:has )?ended/i.test(document.body.innerText))return;
      }
      ending=true;
      void changeCapture("stop").finally(()=>{ending=false;});
    },1000);
  }
  host.hidden = !companion;
  if (companion) move.hidden = true;
  render();
  void refreshAccount();
  void send("transcription", {action: "status"}).then(reply => { if (revision === 0) receiveState(reply); }).catch(() => {});
})();
