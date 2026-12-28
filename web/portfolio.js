// Lucide 1.92.0 · web/licenses/lucide.txt
const shapes = {
  chat:'<path d="M21 11a9 9 0 0 1-9 9 10 10 0 0 1-4-.9L3 21l1.5-5A9 9 0 1 1 21 11Z"/><path d="M8 11h.1m3.9 0h.1m3.9 0h.1"/>',
  video:'<rect x="2" y="5" width="14" height="14" rx="3"/><path d="m16 10 6-4v12l-6-4Z"/>',
  "pin": "<path d=\"M12 17v5\" /> <path d=\"M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z\" />",
  "calendar-days": "<path d=\"M8 2v3\" /> <path d=\"M16 2v3\" /> <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" /> <path d=\"M3 9h18\" /> <path d=\"M8 13h.01\" /> <path d=\"M12 13h.01\" /> <path d=\"M16 13h.01\" /> <path d=\"M8 17h.01\" /> <path d=\"M12 17h.01\" /> <path d=\"M16 17h.01\" />",
  "plus": "<path d=\"M5 12h14\" /> <path d=\"M12 5v14\" />",
  "pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" /> <path d=\"m15 5 4 4\" />",
  "external-link": "<path d=\"M15 3h6v6\" /> <path d=\"M10 14 21 3\" /> <path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\" />",
  "lock-keyhole": "<circle cx=\"12\" cy=\"16\" r=\"1\" /> <rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\" /> <path d=\"M7 10V7a5 5 0 0 1 10 0v3\" />",
  "x": "<path d=\"M18 6 6 18\" /> <path d=\"m6 6 12 12\" />",
  "chevron-right": "<path d=\"m9 18 6-6-6-6\" />",
  "git-branch": "<path d=\"M15 6a9 9 0 0 0-9 9V3\" /> <circle cx=\"18\" cy=\"6\" r=\"3\" /> <circle cx=\"6\" cy=\"18\" r=\"3\" />",
  "globe": "<circle cx=\"12\" cy=\"12\" r=\"10\" /> <path d=\"M12 2a14.5 14.5 0 0 0 0 20 14.5 14.5 0 0 0 0-20\" /> <path d=\"M2 12h20\" />",
  "link-2": "<path d=\"M9 17H7A5 5 0 0 1 7 7h2\" /> <path d=\"M15 7h2a5 5 0 1 1 0 10h-2\" /> <line x1=\"8\" x2=\"16\" y1=\"12\" y2=\"12\" />",
  "audio-lines": "<path d=\"M2 10v3\" /> <path d=\"M6 6v11\" /> <path d=\"M10 3v18\" /> <path d=\"M14 8v7\" /> <path d=\"M18 5v13\" /> <path d=\"M22 10v3\" />"
};
const el=id=>document.getElementById(id);
const dialog=el("project-dialog");
const date=iso=>new Date(iso).toLocaleDateString(undefined,{day:"numeric",month:"short",year:"numeric"});
const base="/api/sales/portfolio";
const projectUrl=id=>"#project/"+encodeURIComponent(id);
const meetingUrl=m=>"#record/"+encodeURIComponent(m.id);
function node(tag,cls="",text=""){
  const n=document.createElement(tag);n.className=cls;n.textContent=text;return n;
}
function icon(key){
  const n=node("span","p-icon");n.setAttribute("aria-hidden","true");
  n.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+shapes[key]+'</svg>';
  return n;
}
function action(label,fn,cls="text-button",glyph){
  const n=node("button",cls,label);n.type="button";n.onclick=fn;
  if(glyph)n.prepend(icon(glyph));return n;
}
function anchor(href,label,cls="text-button"){
  const a=node("a",cls,label);a.href=href;return a;
}
function field(form,label,value="",limit=100,rows=0){
  const wrap=node("label","p-field",label);
  const input=node(rows?"textarea":"input");input.value=value;input.maxLength=limit;
  if(rows)input.rows=rows;
  wrap.append(input);form.append(wrap);return input;
}
function select(form,title,items,selected){
  const wrap=node("label","p-field",title), control=node("select");
  control.setAttribute("aria-label",title);
  for(const [key,label] of items)control.add(new Option(label,key,false,key===selected));
  wrap.append(control);form.append(wrap);return control;
}
export function closeEditor(){
  dialog.close();dialog.replaceChildren();
}
dialog.addEventListener("cancel",()=>dialog.replaceChildren());
function editor(title){
  const form=node("form","p-form");
  const header=node("header"),heading=node("h2","",title);heading.id="project-dialog-title";
  const close=action("",closeEditor,"p-icon-btn","x");close.setAttribute("aria-label","Close");
  header.append(heading,close);form.append(header);
  dialog.replaceChildren(form);if(!dialog.open)dialog.showModal();
  return form;
}
function submit(form,label,run){
  const error=node("p","feedback"),footer=node("footer"),save=node("button","button primary",label);
  error.setAttribute("role","alert");footer.append(action("Cancel",closeEditor,"button outline"),save);form.append(error,footer);
  form.onsubmit=async event=>{
    event.preventDefault();save.disabled=true;error.textContent="";
    try{await run();}catch(e){error.textContent=e.message;}finally{save.disabled=false;}
  };
}
const themes={
  ridge:["#71a4e0","#fbe3ca","#97a9ca","#567ab0","#31558c","#142e55"],
  coast:["#70c6cf","#fce8c0","#91c3bd","#4c959a","#256476","#103c56"],
  violet:["#948ccf","#feddd3","#c9a2c7","#927bb1","#695094","#34265a"],
  dune:["#edab7c","#fff0c6","#e9ad7a","#c97a56","#994636","#4b252a"],
  forest:["#8bb6ae","#faf3ca","#97b79a","#598f77","#2b6357","#123a36"]
};
let artId=0;
function artwork(theme){
  const c=themes[theme]||themes.ridge,seed=Object.keys(themes).indexOf(theme)+1;
  const name="land-"+ ++artId;
  const n=node("div","landscape");n.setAttribute("aria-hidden","true");
  const layers=c.slice(2).map((color,i)=>{
    let path="M0,230";
    for(let x=0;x<=600;x+=2){
      const y=102+i*32+25*Math.sin(x/94+seed*2+i*1.6)+11*Math.cos(x/44+i*1.9)+
        (i<2 ? 7*Math.sin(x/14+i)+3*Math.sin(x/4+seed)+2*Math.cos(x*.9) : 3*Math.cos(x/21+seed));
      path+="L"+x+","+Math.round(y);
    }
    return '<path fill="'+color+'" d="'+path+'V230Z"/>';
  });
  n.innerHTML='<svg viewBox="0 0 600 230" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="'+name+'" x2="0" y2="1"><stop stop-color="'+c[0]+'"/><stop offset=".64" stop-color="'+c[1]+'"/></linearGradient></defs><path fill="url(#'+name+')" d="M0 0H600V230H0Z"/><circle cx="'+(seed%2?393:178)+'" cy="74" r="31" fill="#fff8df"/>'+layers.join("")+'</svg>';
  return n;
}
function edit(project,api,refresh){
  const form=editor(project?"Edit project":"New project"), pair=node("div","p-pair");
  form.append(pair);
  const name=field(pair,"Project name",project?.name),company=field(pair,"Company",project?.company);
  name.required=true;name.focus();
  const cover=node("fieldset","p-covers");cover.append(node("legend","","Cover"));
  const options=Object.keys(themes),chosen=project?.cover||options[Math.floor(Math.random()*options.length)];
  for(const option of options){
    const label=node("label"),radio=node("input");radio.type="radio";radio.name="cover";radio.value=option;
    radio.checked=chosen===option;radio.setAttribute("aria-label",option);label.title=option;
    label.append(radio,artwork(option));cover.append(label);
  }
  form.append(cover);
  const stages=["Discovery","Planning","In development","Testing","Live","On hold","Completed"];
  const stage=select(form,"Stage",[["auto","Follow meeting decisions"],...stages.map(v=>[v,v])],project?.stage||"auto");
  const summary=field(form,"Project summary",project?.summary,2000,3);

  const repos=field(form,"GitHub repositories · one URL per line",project?.repos.join("\n"),10000,2);
  repos.placeholder="https://github.com/owner/repository";
  const deployments=field(form,"Deployments · one URL per line",project?.deployments.join("\n"),10000,2);
  deployments.placeholder="https://…";
  const links=input=>input.value.split("\n").map(line=>line.trim()).filter(Boolean);
  submit(form,project?"Save changes":"Create project",async()=>{
    const result=await api(base+(project?"/"+project.id:""),"POST",{
      version:project?.version,name:name.value,company:company.value,summary:summary.value,stage:stage.value,
      cover:form.elements.cover.value,repos:links(repos),deployments:links(deployments)
    });
    if(!form.isConnected){await refresh();return;}
    closeEditor();if(location.hash===projectUrl(result.id))await refresh();else location.hash=projectUrl(result.id);
  });
}
function pin(project,api,refresh){
  const b=action("",async()=>{
    b.disabled=true;
    try{await api(base+"/"+project.id+"/pin","POST",{pinned:!project.pinned});await refresh();}
    catch(e){el("workspace-error").textContent=e.message;}finally{b.disabled=false;}
  },"p-icon-btn pin","pin");
  b.title=(project.pinned?"Unpin ":"Pin ")+project.name;b.setAttribute("aria-label",b.title);
  b.setAttribute("aria-pressed",String(project.pinned));return b;
}
const appointments="/api/sales/appointments";
const pad=n=>String(n).padStart(2,"0");
const localDay=d=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join("-");
const localTime=d=>pad(d.getHours())+":"+pad(d.getMinutes());
const localWhen=d=>d.toLocaleString(undefined,{weekday:"short",day:"numeric",month:"short",hour:"numeric",minute:"2-digit"});

export function scheduleMeeting(workspace,api,refresh,{event,project,date,onSave}={}){
  const form=editor(event?"Edit scheduled meeting":"Schedule meeting");
  const id=event?.id??"manual-"+crypto.randomUUID();
  const now=new Date(),begin=event?new Date(event.start):new Date(date||now);
  if(!event){
    if(localDay(begin)===localDay(now))begin.setHours(now.getHours(),Math.floor(now.getMinutes()/15)*15+15,0,0);
    else begin.setHours(10,0,0,0);
  }
  const title=field(form,"Meeting title",event?.title,140);
  title.required=true;title.placeholder="Discovery call";
  const day=field(form,"Date",localDay(begin));day.type="date";day.required=true;
  const times=node("div","p-pair");form.append(times);
  const start=field(times,"Start time",localTime(begin)),end=field(times,"End time","");
  start.type=end.type="time";start.required=end.required=true;
  const overnight=node("input");overnight.type="checkbox";
  const next=node("label","next-day");next.append(overnight,"Ends the next day");form.append(next);
  function endAt(finish){
    end.value=localTime(finish);
    overnight.checked=localDay(finish)!==day.value;
  }
  endAt(event?new Date(event.end):new Date(+begin+1800000));
  let changed=!!event;
  end.oninput=overnight.onchange=()=>{changed=true;};
  start.oninput=()=>{
    if(!changed && day.value && start.value)endAt(new Date(Date.parse(day.value+"T"+start.value)+1800000));
  };
  const url=field(form,"Google Meet link (optional)",event?.meetUrl,1024);
  url.type="url";url.placeholder="https://meet.google.com/abc-defg-hij";
  const choice=select(form,"Project",[["","No project"],...workspace.portfolio.map(p=>[p.id,p.name])],event?.projectId||project?.id||"");
  form.append(node("p","row-meta","Times shown in "+Intl.DateTimeFormat().resolvedOptions().timeZone+". Saved in Meet Bot only. No invitations will be sent."));
  if(event && workspace.meetings.some(m=>m.calendarEventId===id))
    form.append(node("p","row-meta","Changing the project here leaves recorded calls in their current project."));
  submit(form,event?"Save changes":"Save meeting",async()=>{
    const from=new Date(day.value+"T"+start.value),to=new Date(day.value+"T"+end.value);
    if(overnight.checked)to.setDate(to.getDate()+1);
    if(!Number.isFinite(+from)||!Number.isFinite(+to)||localTime(from)!==start.value||localTime(to)!==end.value)
      throw Error("Choose valid local times.");
    if(to<=from || +to- +from>86400000)throw Error("Choose an end time after the start, within 24 hours.");
    const saved=await api(appointments+(event?"/"+id:""),"POST",{
      id,version:event?.version,title:title.value,start:from.toISOString(),end:to.toISOString(),
      projectId:choice.value||null,meetUrl:url.value.trim()
    });
    if(!form.isConnected)return;
    closeEditor();onSave?.(new Date(saved.start));await refresh();
  });
  if(event)form.querySelector("footer").prepend(action("Remove meeting",()=>{
    const confirm=editor("Remove scheduled meeting?");
    confirm.append(node("p","",event.title+" will be removed from the schedule. Saved calls and transcripts will stay in Meetings."));
    submit(confirm,"Remove from schedule",async()=>{
      await api(appointments+"/"+id+"/delete","POST",{version:event.version,confirm:id});
      closeEditor();await refresh();
    });
  },"text-button p-delete"));
  title.focus();
}

export function scheduledRow(event,workspace,api,refresh,showProject=false){
  const row=node("div","p-call booked-call"),copy=node("div");
  const project=workspace.portfolio.find(p=>p.id===event.projectId);
  const allDay=event.start.length===10;
  const start=new Date(allDay?event.start+"T00:00:00":event.start),end=new Date(event.end);
  copy.append(node("h3","",event.title),node("p","row-meta",allDay?date(start)+" · All day":localWhen(start)+" – "+
    (localDay(start)===localDay(end)?end.toLocaleTimeString(undefined,{hour:"numeric",minute:"2-digit"}):localWhen(end))));
  if(showProject && project)copy.append(anchor(projectUrl(project.id),project.name,"p-ref"));
  row.append(copy);
  if(event.meetUrl){
    const join=anchor(event.meetUrl,"Join Meet ↗");join.target="_blank";join.rel="noopener noreferrer";row.append(join);
  }
  if(event.manual)row.append(action("Edit",()=>scheduleMeeting(workspace,api,refresh,{event})));
  return row;
}

function deleteProject(p,api){
  const form=editor("Delete “"+p.name+"”?");
  form.append(node("p","","This permanently removes the project, its links, prospect, saved logins, progress and approved sales examples for everyone."),
    node("p","row-meta","Meetings, transcripts, WhatsApp conversations and scheduled calls will be unlinked and kept in Meetings or Calendar."));
  submit(form,"Delete project",async()=>{
    await api(base+"/"+p.id+"/delete","POST",{confirm:p.id,version:p.version,prospectRevision:p.prospectRevision??0,vaultRevision:p.vaultRevision});
    closeEditor();location.hash="#projects";
  });
  form.querySelector("footer .primary").classList.add("confirm-delete");
  form.querySelector("footer .outline").focus();
}

function assign(meeting,workspace,api,refresh,project){
  const form=editor(meeting?.source==="whatsapp"?"Move conversation":meeting?.projectId?"Move meeting":"Link meeting");
  const choices=workspace.meetings.filter(m=>m.source!=="whatsapp" && m.projectId!==project?.id);
  const upcoming=(workspace.appointments||[]).filter(e=>e.projectId!==project?.id && Date.parse(e.end)>Date.now());
  const scheduled=()=>upcoming.find(e=>"schedule/"+e.id===selector.value);
  const selector=meeting ? select(form,"Project",[...(meeting.source==="whatsapp"?[]:[["","No project"]]),...workspace.portfolio.map(p=>[p.id,p.name])],meeting.projectId||"")
    : select(form,"Meeting",[
      ...upcoming.map(e=>["schedule/"+e.id,"Upcoming · "+e.title+" · "+localWhen(new Date(e.start))]),
      ...choices.map(m=>[m.id,"Record · "+m.title+" · "+date(m.createdAt)])]);
  if(!meeting && !choices.length && !upcoming.length){
    form.append(node("p","row-meta","There are no other upcoming meetings or saved calls to link."),
      action("Schedule meeting",()=>scheduleMeeting(workspace,api,refresh,{project})));
    return;
  }
  const feedback=node("p","row-meta");form.append(feedback);
  function explain(){
    const event=scheduled();
    const current=meeting||event||choices.find(m=>m.id===selector.value);
    const prior=workspace.portfolio.find(p=>p.id===current?.projectId);
    if(event){
      feedback.textContent=prior?"Move the scheduled meeting from "+prior.name+" to "+project.name+"? Saved records stay where they are.":"The meeting will appear under Upcoming meetings.";
      return;
    }
    feedback.textContent=prior?"Currently linked to "+prior.name+". Saving moves the meeting and its demos.":"This meeting has no project yet.";
  }
  explain();selector.onchange=explain;
  submit(form,"Save link",async()=>{
    const event=scheduled();
    if(event){
      await api(appointments+"/"+event.id,"POST",{...event,projectId:project.id});
      if(form.isConnected){closeEditor();await refresh();}
      return;
    }
    const m=meeting||choices.find(item=>item.id===selector.value);
    await api("/api/sales/meetings/"+encodeURIComponent(m.id)+"/project","POST",{projectId:project?.id||selector.value||null,previous:m.projectId||null});
    if(form.isConnected){closeEditor();await refresh();}
  });
}
export async function prospectEditor(project,api,refresh,newMeetingPath){
  const form=editor("Prospect details"),path=base+"/"+encodeURIComponent(project.id)+"/prospect";
  const hint=node("p","row-meta","Loading prospect…");form.append(hint);
  let saved;
  try{saved=newMeetingPath?{revision:0}:await api(path);}catch(e){hint.textContent=e.message;return;}
  if(!form.isConnected)return;
  const contact=saved.contact||{};
  hint.textContent="Visible to this agency. The name, phone and email fields stay out of GPT suggestions.";
  form.autocomplete="off";
  const fields=node("div","p-contact-fields");form.append(fields);
  const projectName=newMeetingPath?field(form,"New project name","",100):null;
  const name=field(fields,"Full name",contact.name);
  const company=field(fields,"Company",contact.company??project.company);
  const email=field(fields,"Email",contact.email,254);email.type="email";
  const phone=field(fields,"Phone",contact.phone,32);phone.type="tel";
  const role=field(form,"Role",contact.role);
  const goal=field(form,"What matters to this buyer?",contact.goal,320);
  goal.placeholder="For example, cut the time spent comparing supplier rates";
  form.append(node("p","row-meta","On a linked live call, choose which business details to use. Saving changes turns sharing off for all calls on this project."));
  async function write(body){
    if(newMeetingPath)await api(newMeetingPath+"/new-project","POST",{name:projectName.value,company:body.company,prospect:body});
    else await api(path,"POST",{...body,revision:saved.revision});
    if(form.isConnected){closeEditor();await refresh();}
  }
  submit(form,newMeetingPath?"Create project and link meeting":"Save prospect",()=>write({name:name.value,company:company.value,email:email.value,
    phone:phone.value,role:role.value,goal:goal.value}));
  if(saved.contact){
    const remove=action("Remove",async()=>{
      if(!confirm("Remove this prospect and stop sharing context on linked calls? Saved suggestions will stay in the meeting history."))return;
      remove.disabled=true;
      try{await write({remove:true});}catch(e){form.querySelector(".feedback").textContent=e.message;remove.disabled=false;}
    },"text-button p-delete");
    form.querySelector("footer").prepend(remove);
  }
  name.focus({preventScroll:true});
}

export async function callContext(project,meeting,api,refresh){
  const form=editor("Context for this call");
  const hint=node("p","row-meta","Loading business details…");form.append(hint);
  let data;
  try{data=await api(base+"/"+encodeURIComponent(project.id)+"/background");}
  catch(e){hint.textContent=e.message;return;}
  if(!form.isConnected)return;
  hint.textContent="Only checked details will go to GPT with upcoming live turns on "+meeting.title+". Everyone on the agency account can see the saved suggestions.";
  const choices=[];
  for(const [key,title] of [["company","Company"],["role","Role"],["goal","Buyer priority"]]){
    if(!data.available[key])continue;
    const row=node("label","p-context-choice"),check=node("input"),copy=node("span");
    check.type="checkbox";check.value=key;check.checked=meeting.prospectGrant?.fields.includes(key)??false;
    copy.append(node("small","row-meta",title),node("span","",data.available[key]));
    row.append(check,copy);form.append(row);choices.push(check);
  }
  if(!choices.length){
    hint.textContent="Add a company, role or buyer priority without contact details, links or passwords to use it on this call.";
    form.append(action("Edit prospect",()=>prospectEditor(project,api,refresh)));
    return;
  }
  form.append(node("p","row-meta","Contact fields stay in the agency workspace. Sharing ends with this call. Stopping leaves earlier suggestions intact."));
  const selected=()=>choices.filter(c=>c.checked).map(c=>c.value);
  submit(form,"Use for this call",async()=>{
    const fields=selected();
    await api("/api/sales/meetings/"+encodeURIComponent(meeting.id)+"/background","POST",{
      projectId:project.id,revision:data.revision,version:meeting.sharingVersion??0,fields,approved:fields.length>0
    });
    if(form.isConnected){closeEditor();await refresh();}
  });
  const save=form.querySelector("footer .primary");
  function update(){
    const sharing=selected().length>0;
    save.disabled=!sharing && !meeting.prospectGrant;
    save.textContent=sharing || !meeting.prospectGrant?"Use for this call":"Stop sharing";
  }
  form.onchange=update;
  if(meeting.prospectGrant)form.querySelector("footer").prepend(action("Clear selection",()=>{
    for(const c of choices)c.checked=false;
    update();
  }));
  update();
}

export function attachProject(target,workspace,meeting,api,refresh){
  const p=workspace.portfolio.find(p=>p.id===meeting.projectId);
  const line=node("div","p-link-line");
  line.append(p?anchor(projectUrl(p.id),p.name):node("span","row-meta","No project"),
    action(p?(meeting.source==="whatsapp"?"Move conversation":"Move meeting"):"Link to project",()=>assign(meeting,workspace,api,refresh), "text-button","link-2"));
  if(p && meeting.liveGPT && !meeting.endedAt && !meeting.source){
    if(p.hasProspect)line.append(action(meeting.prospectGrant?"Call context on · Review":"Review call context",
      ()=>callContext(p,meeting,api,refresh)));
    else line.append(action("Add prospect",()=>prospectEditor(p,api,refresh)));
  }
  target.append(line);
  el("record").querySelector(".back").href=p?projectUrl(p.id):"#meetings";
  el("record").querySelector(".back").textContent="← "+(p?.name||"Meetings");
}
function meetingRow(m,sub){
  const row=anchor(meetingUrl(m),"","p-call"),copy=node("div");
  copy.append(node("h3","",m.title),node("p","row-meta",sub||"No project"));
  row.append(copy,node("time","",date(m.createdAt)),icon("chevron-right"));return row;
}
// Adapted from 21st.dev/@ravikatiyar162/components/project-card.
export function drawProjects(workspace,api,refresh){
  const list=el("project-list"),cards=node("div","p-grid");
  el("create-project").onclick=()=>edit(null,api,refresh);
  list.replaceChildren(cards);
  for(const p of workspace.portfolio){
    const card=node("article","p-card"),a=anchor(projectUrl(p.id),"","p-card-link"),info=node("div","p-caption");
    const brand=node("div","p-brand");brand.append(node("span","",p.company||"Internal project"),node("h2","",p.name));
    info.append(brand,node("span","p-stage",p.status));
    const meta=node("footer");meta.append(icon("calendar-days"),node("span","",p.latest?date(p.latest):"No meetings yet"));
    if(p.draft?.fresh || p.draft?.missing)meta.append(node("span","p-update-ready","Update ready"));
    else if(p.meetingCount)meta.append(node("span","",p.meetingCount+(p.meetingCount===1?" meeting":" meetings")));
    a.append(artwork(p.cover),info,meta);card.append(a,pin(p,api,refresh));cards.append(card);
  }
  if(!workspace.portfolio.length)list.append(node("p","row-meta","Create a project to group meetings, links and progress updates."));
  const recentMeetings=workspace.meetings.filter(m=>m.source!=="whatsapp");
  if(recentMeetings.length){
    const recent=node("section","p-recent"),head=node("header");
    head.append(node("h2","","Recent meetings"),anchor("#meetings","All meetings →"));recent.append(head);
    for(const m of recentMeetings.slice(0,5))recent.append(meetingRow(m,workspace.portfolio.find(p=>p.id===m.projectId)?.name));
    list.append(recent);
  }
}
function resource(heading,urls,glyph){
  const area=node("section","p-resource");area.append(node("h3","",heading));
  if(!urls.length)area.append(node("p","row-meta","None linked"));
  for(const url of urls){
    const u=new URL(url);
    const a=anchor(url,"","p-url");
    a.target="_blank";a.rel="noopener noreferrer";
    a.append(icon(glyph),node("span","",u.hostname==="github.com"?u.pathname.slice(1):u.host+(u.pathname==="/"?"":u.pathname)),icon("external-link"));
    area.append(a);
  }
  return area;
}
function sourceName(m){
  if(m.source==="whatsapp")return "WhatsApp chat";
  if(m.channel==="whatsapp")return "WhatsApp voice note";
  if(m.source==="recording")return "Recording";
  if(m.source==="rehearsal" || m.title.endsWith("· rehearsal"))return "Rehearsal";
  return "Google Meet";
}
function sourceMarker(m){
  const label=sourceName(m);
  const mark=node("span","p-source",label);
  mark.dataset.source=label.startsWith("WhatsApp")?"chat":"call";
  mark.prepend(icon(mark.dataset.source==="chat"?"chat":m.source==="recording"?"audio-lines":"video"));
  return mark;
}
const recordPath=m=>"/api/sales/meetings/"+encodeURIComponent(m.id);
function fileNew(m,api){
  const form=editor("Create project from meeting");
  const name=field(form,"Project name"),company=field(form,"Company"),summary=field(form,"Project summary",m.summary.join("\n").slice(0,2000),2000,4);
  name.required=true;name.focus();
  submit(form,"Create and link",async()=>{
    const result=await api(recordPath(m)+"/new-project","POST",{name:name.value,company:company.value,summary:summary.value});
    closeEditor();location.hash=projectUrl(result.id);
  });
}
function notesEditor(p,m,api,refresh){
  const chat=!m||m.source==="whatsapp", notes=m?.notes;
  const form=editor(!m?"Add WhatsApp conversation":chat?"Edit WhatsApp conversation":"Project notes");
  const title=chat?field(form,"Conversation title",m?.title,140):null;
  const now=new Date();
  const when=!m?field(form,"When you spoke",new Date(+now-now.getTimezoneOffset()*60000).toISOString().slice(0,16)):null;
  if(when){when.type="datetime-local";when.required=true;}
  const people=field(form,"Participants",notes?.participants,250);
  const recording=m?.source==="recording";
  const summary=chat||recording?field(form,"Short summary",m?.summary.join(" "),1200,2):null;
  const recordingNotes=recording?m.turns.map(turn=>field(form,turn.speaker,turn.text,8000,2)):null;
  if(chat)title.required=summary.required=true;
  const details=field(form,"Discussion",notes?.details,7000,5);
  details.placeholder="Group the main points in your own words. Include the reasoning behind changes.";
  details.required=chat;
  form.append(node("p","row-meta","Use one item per line below. Each item links back to this conversation."));
  const section=(label,key)=>field(form,label,notes?.[key]?.join("\n"),5000,2);
  const requirements=section("Requirements","requirements"),decisions=section("Agreed decisions","decisions"),tasks=section("To do","tasks");
  const lines=input=>input.value.split("\n").map(s=>s.trim()).filter(Boolean);
  const id=m?.id||crypto.randomUUID();
  submit(form,m?"Save notes":"Add conversation",async()=>{
    const path=m?recordPath(m)+"/notes":base+"/"+p.id+"/history";
    await api(path,"POST",{id,revision:notes?.revision||0,title:title?.value,date:when?new Date(when.value).toISOString():undefined,
      participants:people.value,summary:summary?.value,recordingNotes:recordingNotes?.map(input=>input.value),details:details.value,requirements:lines(requirements),decisions:lines(decisions),tasks:lines(tasks)});
    closeEditor();await refresh();
  });
}
function removeRecord(m,api){
  const chat=m.source==="whatsapp";
  const form=editor(chat?"Delete conversation?":"Delete meeting?");
  form.append(node("p","row-meta",m.title+" · "+date(m.createdAt)),
    node("p","",chat?"The conversation and its project notes will be removed for everyone. This cannot be undone.":
    "This removes the record, transcript, notes and saved demos for everyone. The project, calendar event and Codex chats stay intact. This cannot be undone."));
  submit(form,chat?"Delete conversation":"Delete meeting",async()=>{
    await api(recordPath(m)+"/delete","POST",{confirm:m.id});
    closeEditor();location.hash=m.projectId?projectUrl(m.projectId):"#meetings";
  });
  form.querySelector("footer button:last-child").classList.add("p-danger");
}
const buildStages=["starting","submitted","running","retrieving","testing","publishing","verifying"];
const buildLabels=["Starting Codex Cloud","Cloud chat created","Building in Codex Cloud","Retrieving demo","Checking demo file",globalThis.location?.origin==="http://127.0.0.1:4174"?"Preparing local preview":"Publishing on Vercel","Testing preview at phone and desktop widths"];
export function building(m){
  return m.deliveries?.some(j=>buildStages.includes(j.phase) && Date.now()-j.updated<3600000);
}
function addDeliveries(target,m,api,refresh){
  if(m.deliveries?.some(job=>job.phase==="ready"))target.append(node("h2","","Meeting MVP"));
  for(const job of [...(m.deliveries||[])].reverse()){
    const row=node("div","p-tools");
    const index=buildStages.indexOf(job.phase);
    const ready=job.phase==="ready" && /^\/p\/[a-f0-9]{48}$/.test(job.path);
    if(ready){
      const link=anchor(job.path,"Open preview ↗");
      link.target="_blank";link.rel="noopener noreferrer";
      const copy=action("Copy link",async()=>{
        try{await navigator.clipboard.writeText(link.href);copy.textContent="Copied";}
        catch{copy.textContent="Copy from preview";}
      });
      row.append(node("strong","",job.version?"Preview ready · Version "+job.version:"Preview ready"),link,copy);
      if(/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(job.thread)){
        const chat=anchor("codex://threads/"+job.thread,"Open Codex Cloud chat ↗");
        chat.title="Open this build in the Codex desktop app · "+job.thread;
        row.append(chat);
      }
      if(job.brief){
        const details=node("details","");
        details.append(node("summary","","Approved brief"),node("p","plan-text",job.brief));
        row.append(details);
      }
    }else if(index>=0 && Date.now()-job.updated<3600000){
      const bar=node("progress");
      bar.max=buildStages.length+1;bar.value=index+1;
      bar.setAttribute("aria-label","Build stage");
      row.append(node("span","",buildLabels[index]),bar);
    }else{
      const reason={output:"Codex did not return a complete offline demo.",test:"The demo failed its browser check.",
        verify:"The public link failed verification.",publish:"Could not publish the demo.",account:"Check the paired ChatGPT account."};
      row.append(node("span","row-meta",job.phase==="revoked"?"Preview removed":reason[job.reason]||"Build unconfirmed. Check recent Codex chats."));
    }
    if(api && job.phase!=="revoked")row.append(action(ready?"Remove link":"Discard preview",async()=>{
      if(!confirm("Remove this preview for everyone? The Codex chat will remain."))return;
      try{await api(recordPath(m)+"/deliveries/"+job.id+"/revoke","POST",{confirm:job.id});await refresh();}
      catch(e){el("workspace-error").textContent=e.message;}
    },"text-button p-delete"));
    target.append(row);
    if(ready && job.presenter){
      const {say,steps,ask,fromBrief}=job.presenter;
      const notes=node("details","presenter-notes");
      const list=node("ol");
      list.append(...steps.map(step=>node("li","",step)));
      notes.append(node("summary","","How to present · Private"),
        node("small","",fromBrief?"From the approved brief · Check these steps first · Sample data only":"Sample data only · No live actions"),
        node("p","","“"+say+"”"),list,node("strong","","Ask the client"),node("p","","“"+ask+"”"));
      target.append(notes);
    }
  }
}
export function recordTools(target,m,api,refresh){
  const chat=m.source==="whatsapp",notes=m.notes;
  const row=node("div","p-tools");
  row.append(sourceMarker(m));
  if(!m.projectId)row.append(action("New project",()=>fileNew(m,api),"text-button","plus"));
  row.append(action(chat?"Edit conversation":"Project notes",()=>notesEditor(null,m,api,refresh),"text-button","pencil"));
  if(m.endedAt)row.append(action(chat?"Delete conversation":"Delete meeting",()=>removeRecord(m,api),"text-button p-delete"));
  else row.append(action("End meeting",async()=>{
    if(!confirm("End this meeting? Stop any running capture first."))return;
    try{await api(recordPath(m)+"/end","POST",{});await refresh();}catch(e){el("workspace-error").textContent=e.message;}
  }));
  target.append(row);
  addDeliveries(target,m,api,refresh);
  if(!notes)return;
  const content=node("section","p-notes");
  if(notes.participants)content.append(node("p","row-meta",notes.participants));
  if(chat)content.append(node("h2","","Summary"),node("p","",m.summary[0]));
  if(notes.details)content.append(node("h2","","Discussion"),node("p","",notes.details));
  for(const [label,key] of [["Requirements","requirements"],["Agreed decisions","decisions"],["To do","tasks"]]){
    if(!notes[key]?.length)continue;
    const list=node("ul");
    for(const line of notes[key])list.append(node("li","",key==="tasks"&&notes.completed.includes(line)?"Done · "+line:line));
    content.append(node("h2","",label),list);
  }
  target.append(content);
}
function overview(target,calls,api,refresh){
  const area=node("section","p-overview");
  for(const [key,label] of [["requirements","Requirements"],["decisions","Agreed decisions"],["tasks","To do"]]){
    const list=node("ul"),seen=new Set();
    for(const m of calls){
      const lines=[...(m.notes?.[key]||[])];
      if(key==="requirements")for(const a of m.actions)if(a.status!=="withdrawn")lines.push((a.approvedBrief||a.brief).split("\n\n")[0]);
      if(key==="decisions")for(const a of m.agreements||[])if(!a.withdrawnTurnId)lines.push(a.scope);
      for(const text of lines){
        const signature=key==="tasks"?m.id+text:text.toLowerCase();
        if(seen.has(signature))continue;
        seen.add(signature);
        const li=node("li");
        if(key==="tasks"){
          const item=node("label"),check=node("input");check.type="checkbox";check.checked=m.notes.completed.includes(text);
          item.append(check,node("span","",text));li.append(item);
          check.onchange=async()=>{
            if(!check.checked && m.hasExample && !confirm("Reopening this task pauses use of the example on future calls. Continue?")){
              check.checked=true;return;
            }
            check.disabled=true;
            try{await api(recordPath(m)+"/task","POST",{task:text,done:check.checked,revision:m.notes.revision});await refresh();}
            catch(e){check.checked=!check.checked;check.disabled=false;el("workspace-error").textContent=e.message;}
          };
        }else li.append(node("span","",text));
        const ref=anchor(meetingUrl(m),sourceName(m)+" ↗","p-ref");
        ref.title=m.title;ref.setAttribute("aria-label","Source · "+m.title);
        li.append(ref);list.append(li);
      }
    }
    area.append(node("h2","",label),list.childElementCount?list:node("p","row-meta",key==="decisions"?"No decisions confirmed yet.":key==="tasks"?"Add tasks in a conversation’s project notes.":"No requirements recorded yet."));
  }
  target.append(area);
}
const itemLabels={decision:"Decisions",requirement:"Requirements",removed:"Out of scope",task:"Next steps",question:"Open questions",note:"Discussion"};
function summaryFrom(items){
  const lines=[];
  for(const [kind,label] of Object.entries(itemLabels)){
    const values=[...new Set(items.filter(i=>i.kind===kind && !i.done).map(i=>i.text))];
    if(values.length)lines.push(label+" — "+values.join(" · "));
  }
  return lines.join("\n");
}
function reviewProject(p,calls,configured,api,refresh){
  const {draft}=p;
  const form=editor("Review project update");
  form.classList.add("p-review");
  const selected=new Set(draft.suggested);
  const seen=new Set(p.review?.known);
  const rows=new Map();
  const records=new Map(calls.map(m=>[m.id,m]));
  form.append(node("p","row-meta","Keep the statements that describe the project today. Unchecked lines stay in the original records."));
  if(draft.missing)form.append(node("p","p-warning","Previously accepted evidence changed or was removed. Check the current description before saving."));
  if(p.summary){
    form.append(node("h3","","Current description"),node("p","p-prior",p.summary));
  }
  const problem=node("p","p-warning");problem.setAttribute("role","status");form.append(problem);
  const pending=draft.items.filter(i=>!seen.has(i.id));
  const accepted=new Set(draft.current.map(i=>i.id));
  const archived=draft.items.filter(i=>seen.has(i.id) && !accepted.has(i.id));
  for(const [label,items] of [["Previously accepted",draft.current],["New evidence",pending],["Previously left out",archived]]){
    if(!items.length)continue;
    const section=node(label==="Previously left out"?"details":"section","p-statements");
    section.append(node(section.tagName==="DETAILS"?"summary":"h3","",label));
    for(const item of items){
      const m=records.get(item.meetingId);
      const turn=m.turns.find(t=>t.id===item.turnId);
      const row=node("div","p-statement");
      const check=node("input");check.type="checkbox";check.checked=selected.has(item.id);
      const line=node("label");line.append(check,node("span","",item.text));
      const ref=anchor(meetingUrl(m),sourceName(m)+" · "+date(m.createdAt)+" ↗","p-ref");
      ref.target="_blank";ref.rel="noopener";ref.title=m.title;
      const meta=node("div","p-citation");
      meta.append(node("span","",item.done?"Complete":itemLabels[item.kind]),ref);
      if(turn)meta.append(node("span","",turn.speaker+" · "+Math.floor(turn.start/60)+":"+String(Math.floor(turn.start%60)).padStart(2,"0")));
      row.append(meta,line);section.append(row);rows.set(item.id,row);
      check.onchange=()=>{
        if(custom && !confirm("Changing the selection will rebuild your draft from the checked lines. Continue?")){
          check.checked=!check.checked;return;
        }
        if(check.checked)selected.add(item.id);else selected.delete(item.id);
        custom=false;render();
      };
    }
    form.append(section);
  }
  const description=field(form,"Proposed description","",2000,6);
  const tools=node("div","p-rewrite");
  let custom=false,busy=false;
  const keep=action("Keep current description",()=>{description.value=p.summary;custom=true;validate();});
  const reset=action("Rebuild from selection",()=>{custom=false;render();});
  if(p.summary)tools.append(keep);
  tools.append(reset);
  const hint=node("p","row-meta");
  form.append(tools,hint);
  const path=base+"/"+p.id;
  const payload=()=>({revision:draft.revision,selected:[...selected],approved:true});
  const compose=action("Send selected lines to GPT",async()=>{
    if(custom && !confirm("Replace the draft with a rewrite of the selected lines?"))return;
    busy=true;validate();
    compose.textContent="Writing…";
    error.textContent="";
    try{
      const result=await api(path+"/compose","POST",payload());
      if(!form.isConnected)return;
      description.value=result.summary;custom=true;
    }catch(e){error.textContent=e.message;}
    finally{busy=false;compose.textContent="Send selected lines to GPT";validate();}
  });
  if(configured){
    tools.append(compose);
    form.append(node("p","row-meta","Optional. GPT receives only checked lines, their categories and task status. Check for private information first."));
  }
  submit(form,"Approve update",async()=>{
    if(busy || !problem.hidden || description.value.length>2000)return;
    if(p.summary && !description.value.trim() && !confirm("Clear the project description?"))return;
    await api(path+"/review","POST",{...payload(),summary:description.value});
    if(form.isConnected){closeEditor();await refresh();}
  });
  const error=form.querySelector("[role=alert]"),save=form.querySelector("button.primary");
  function validate(){
    const blocked=!problem.hidden;
    const tooLong=description.value.length>2000;
    hint.textContent=tooLong?"Shorten the description to 2,000 characters or fewer.":"Only approval changes the project. Original conversations stay intact.";
    description.disabled=keep.disabled=reset.disabled=busy;
    for(const check of form.querySelectorAll('input[type="checkbox"]'))check.disabled=busy;
    compose.disabled=busy || blocked || !selected.size;
    save.disabled=busy || blocked || tooLong || (!selected.size && !p.review);
  }
  function render(){
    const pairs=draft.conflicts.filter(([a,b])=>selected.has(a) && selected.has(b));
    const flagged=new Set(pairs.flat());
    for(const [id,row] of rows)row.classList.toggle("p-conflict",flagged.has(id));
    problem.hidden=!pairs.length;
    problem.textContent=pairs.length?"These statements may conflict. Uncheck the outdated version, or leave both out until confirmed.":"";
    error.textContent="";
    description.value=pairs.length?"":summaryFrom(draft.items.filter(i=>selected.has(i.id)));
    description.readOnly=Boolean(pairs.length);
    if(pairs.length)description.placeholder="Resolve the highlighted lines to see the draft.";
    else description.placeholder="Write a short project description.";
    validate();
  }
  description.oninput=()=>{custom=true;validate();};
  render();
  if(p.review && !draft.missing && !draft.fresh){description.value=p.summary;validate();}
}

function approvedOverview(target,p,calls,api,refresh){
  const area=node("section","p-overview");
  for(const [kind,label] of Object.entries(itemLabels)){
    const items=p.draft.current.filter(i=>i.kind===kind);
    if(!items.length)continue;
    const list=node("ul");
    for(const item of items){
      const m=calls.find(m=>m.id===item.meetingId);
      const li=node("li");
      if(kind==="task"){
        const task=node("label"),check=node("input");check.type="checkbox";check.checked=item.done;
        task.append(check,node("span","",item.text));li.append(task);
        check.onchange=async()=>{
          if(item.written && !check.checked && m.hasExample && !confirm("Reopening this task pauses use of the sales example. Continue?")){
            check.checked=true;return;
          }
          check.disabled=true;
          try{
            if(item.written)await api(recordPath(m)+"/task","POST",{task:item.text,done:check.checked,revision:m.notes.revision});
            else await api(base+"/"+p.id+"/review-task","POST",{id:item.id,revision:p.draft.revision,done:check.checked});
            await refresh();
          }catch(e){check.checked=!check.checked;check.disabled=false;el("workspace-error").textContent=e.message;}
        };
      }else li.append(node("span","",item.text));
      li.append(anchor(meetingUrl(m),sourceName(m)+" · "+date(m.createdAt)+" ↗","p-ref"));list.append(li);
    }
    area.append(node("h2","",label),list);
  }
  target.append(area);
}

function reviewExample(p,m,entry,api,refresh){
  const form=editor("Review sales example");
  form.append(node("p","row-meta",sourceName(m)+" · "+date(m.createdAt)+" · Private notes"));
  const evidence=node("div","p-proof");
  if(m.notes.details)evidence.append(node("p","",m.notes.details));
  for(const task of m.notes.completed)evidence.append(node("p","","Completed · "+task));
  form.append(evidence,node("p","row-meta","Write what the team delivered. Only the title and description below can go to GPT. Leave out client names, contacts and private links."));
  const title=field(form,"Sales title",entry?.title,80);
  title.required=true;title.placeholder="Invoice reconciliation";
  const body=field(form,"What can we say on a call?",entry?.body,430,4);
  body.required=true;body.placeholder="We matched incoming invoices to receipts and flagged differences for a reviewer.";
  const url=field(form,"Public case study link (optional)",entry?.url,1024);
  url.type="url";url.placeholder="https://";
  form.append(node("p","row-meta","Approval lets the whole agency reuse this example. Editing the source notes or reopening a task pauses reuse. Moving the record removes the example."));
  submit(form,"Approve for sales",async()=>{
    await api(base+"/"+p.id+"/evidence","POST",{meetingId:m.id,projectVersion:p.version,revision:m.notes.revision,
      previous:entry?.id??null,version:entry?.version??0,approved:true,title:title.value,body:body.value,url:url.value});
    if(form.isConnected){closeEditor();await refresh();}
  });
}

function projectProgress(p,calls){
  const block=node("section","p-resource");
  const {done,total,next,decision}=p.progress;
  block.append(node("h3","","Progress"));
  if(total)block.append(node("p","row-meta",done+" of "+total+" tasks complete"));
  for(const [label,item] of [["Next task",next],["Latest decision",decision]]){
    if(!item)continue;
    const m=calls.find(m=>m.id===item.meetingId);
    if(!m)continue;
    block.append(node("p","p-highlight",label),node("p","",item.text),
      anchor(meetingUrl(m),sourceName(m)+" · "+date(m.createdAt)+" ↗","p-ref"));
  }
  return block;
}

export function drawProject(workspace,id,api,refresh){
  const p=workspace.portfolio.find(item=>item.id===id),target=el("portfolio-detail");
  target.replaceChildren();el("portfolio-name").textContent=p?.name||"Project unavailable";
  if(!p)return;
  el("project-actions").replaceChildren(pin(p,api,refresh),
    action("Schedule meeting",()=>scheduleMeeting(workspace,api,refresh,{project:p}),"button primary"),
    action("Edit project",()=>edit(p,api,refresh),"button outline","pencil"),
    action("Delete project",()=>deleteProject(p,api),"text-button p-delete"));
  const layout=node("div","p-layout"),history=node("div","p-history"),aside=node("aside","p-aside");
  const meta=node("div","p-meta");
  if(p.company)meta.append(node("span","",p.company));
  meta.append(node("span","p-stage",p.status));
  const examples=new Map(workspace.knowledge.filter(k=>k.evidence?.projectId===id).map(k=>[k.evidence.meetingId,k]));
  const calls=workspace.meetings.filter(m=>m.projectId===id).map(m=>({...m,hasExample:examples.has(m.id) && !examples.get(m.id).evidence.needsReview}));
  const intro=node("div","p-intro");
  intro.append(meta,node("p","p-description",p.summary||(!p.review && calls[0]?.summary[0])||"Add a summary in Edit project."));
  if(p.draft?.items.length || p.review){
    const line=node("div","p-update");
    const pending=p.draft.fresh || p.draft.missing;
    const status=p.draft.missing?"Source changed · check the description":p.draft.fresh?
      p.draft.fresh+(p.draft.fresh===1?" new statement":" new statements"):
      "Reviewed by "+p.review.by+" · "+date(p.review.at);
    line.append(node("span","row-meta",status),action(pending?"Review update":"Review scope",()=>reviewProject(p,calls,workspace.openaiConfigured,api,refresh)));
    intro.append(line);
  }
  if(p.review)approvedOverview(intro,p,calls,api,refresh);
  else overview(intro,calls,api,refresh);
  const events=[...(workspace.appointments||[]).filter(e=>e.projectId===p.id).map(e=>({...e,manual:true})),
    ...(workspace.upcoming?.events||[]).filter(e=>p.calendarKeys?.includes(e.key))]
    .filter(e=>Date.parse(e.end.length===10?e.end+"T00:00:00":e.end)>Date.now())
    .sort((a,b)=>Date.parse(a.start)-Date.parse(b.start));
  if(events.length || workspace.upcoming?.message){
    const next=node("header");
    next.append(node("h2","","Upcoming meetings"),anchor("#calendar","Calendar"));
    history.append(next);
    if(workspace.upcoming?.message)history.append(node("p","row-meta",workspace.upcoming.message));
    for(const item of events)history.append(scheduledRow(item,workspace,api,refresh));
  }
  const heading=node("header");
  heading.append(node("h2","","Project history"),action("Add WhatsApp",()=>notesEditor(p,null,api,refresh),"text-button","chat"),
    action("Link meeting",()=>assign(null,workspace,api,refresh,p),"text-button","link-2"));history.append(heading);
  if(!calls.length)history.append(node("p","row-meta","Link a meeting or add a WhatsApp conversation."));
  for(const m of calls){
    const event=anchor(meetingUrl(m),"","p-event");
    const byline=node("div","p-byline");
    byline.append(sourceMarker(m),node("time","",new Date(m.createdAt).toLocaleString(undefined,{day:"numeric",month:"short",year:"numeric",hour:"numeric",minute:"2-digit"})));
    const heading=node("span","p-event-title",m.title);
    heading.append(icon("chevron-right"));
    event.append(byline,heading,node("p","",m.summary[0]||m.notes?.details||(m.endedAt?"No summary recorded.":"Meeting in progress")));
    const entry=node("article","p-entry");
    entry.append(event);
    if(m.endedAt && sourceName(m)!=="Rehearsal" && (m.notes?.completed.length || (["Live","Completed"].includes(p.stage) && m.notes?.details))){
      const example=examples.get(m.id);
      const row=node("div","p-example");
      if(example)row.append(anchor("#knowledge",example.evidence.needsReview?"Needs review":"Approved for sales","p-ref"));
      row.append(action(example?"Review example":"Use as sales example",()=>reviewExample(p,m,example,api,refresh)));
      entry.append(row);
    }
    addDeliveries(entry,m);
    for(const demo of workspace.projects.filter(d=>d.meetingId===m.id && d.status==="ready")){
      const link=anchor("#demo/"+encodeURIComponent(demo.id),"Open client preview ↗");
      link.target="_blank";link.rel="noopener";entry.append(link);
    }
    history.append(entry);
  }
  const prospect=node("section","p-resource");
  prospect.append(node("h3","","Prospect"),action(p.hasProspect?"View prospect":"Add prospect",()=>prospectEditor(p,api,refresh)));
  aside.append(artwork(p.cover),prospect);
  if(p.progress?.total || p.progress?.decision)aside.append(projectProgress(p,calls));
  aside.append(resource("GitHub repositories",p.repos,"git-branch"),resource("Deployments",p.deployments,"globe"));
  const access=node("section","p-resource");access.append(node("h3","","Access"),action(p.hasVault?"Unlock logins":"Add login",()=>openVault(p,api,refresh),"text-button","lock-keyhole"));
  if(p.id==="meet-bot" && el("account-name")?.textContent){
    access.insertBefore(node("p","row-meta","Workspace login · "+el("account-name").textContent),access.lastChild);
  }
  aside.append(access);layout.append(intro,history,aside);target.append(layout);
}

// The passphrase is only used in this tab. Neither it nor the plaintext goes to the API.
const bytes=new TextEncoder();
const pack=data=>btoa(String.fromCharCode(...new Uint8Array(data)));
const unpack=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function openVault(p,api,refresh){
  const form=editor("Project logins");
  const url=base+"/"+p.id+"/vault";
  form.append(node("p","row-meta",p.hasVault?"Use this project’s passphrase.":"Create a separate passphrase for this project. Keep a copy in your password manager. There’s no reset if it’s lost."));
  const pass=field(form,"Project passphrase","",256);pass.type="password";pass.required=true;pass.minLength=12;pass.autocomplete="off";pass.focus();
  pass.placeholder="At least 12 characters";
  const confirm=p.hasVault?null:field(form,"Confirm passphrase","",256);
  if(confirm){confirm.type="password";confirm.autocomplete="off";confirm.required=true;}
  submit(form,p.hasVault?"Unlock":"Continue",async()=>{
    if(confirm && pass.value!==confirm.value)throw Error("Passphrases don’t match.");
    const data=await api(url);
    if(!form.isConnected)return;
    if(Boolean(data.revision)!==p.hasVault)throw Error("Access details changed. Refresh the project.");
    const salt=p.hasVault?unpack(data.salt):crypto.getRandomValues(new Uint8Array(16));
    const material=await crypto.subtle.importKey("raw",bytes.encode(pass.value),"PBKDF2",false,["deriveKey"]);
    const key=await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,
      {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    const params={name:"AES-GCM",additionalData:bytes.encode(p.id)};
    let logins=[];
    if(p.hasVault)try{
      const raw=await crypto.subtle.decrypt({...params,iv:unpack(data.iv)},key,unpack(data.ciphertext));
      logins=JSON.parse(new TextDecoder().decode(raw));
    }catch{throw Error("Could not unlock. Check the project passphrase.");}
    if(!form.isConnected)return;
    pass.value="";if(confirm)confirm.value="";
    const editForm=editor("Project logins");
    const entries=node("div");editForm.append(entries);
    function add(entry={}){
      const row=node("section","p-login");
      const label=field(row,"Service",entry.label);label.required=true;
      field(row,"Username",entry.user,240);
      const password=field(row,"Password",entry.password,512);password.type="password";password.autocomplete="off";
      const reveal=action("Show password",()=>{
        password.type=password.type==="password"?"text":"password";
        reveal.textContent=password.type==="password"?"Show password":"Hide password";
      });
      row.append(reveal,action("Remove",()=>row.remove()));entries.append(row);
    }
    logins.forEach(add);if(!logins.length)add();
    editForm.append(action("Add another login",()=>add(),"text-button","plus"));
    submit(editForm,"Save logins",async()=>{
      const values=Array.from(entries.children,row=>{
        const [label,user,password]=Array.from(row.querySelectorAll("input"),input=>input.value);
        return {label,user,password};
      });
      const iv=crypto.getRandomValues(new Uint8Array(12));
      const ciphertext=await crypto.subtle.encrypt({...params,iv},key,bytes.encode(JSON.stringify(values)));
      if(!editForm.isConnected)return;
      await api(url,"POST",{salt:pack(salt),iv:pack(iv),ciphertext:pack(ciphertext),revision:data.revision});
      if(editForm.isConnected){closeEditor();await refresh();}
    });
  });
}

// The credential fields are write-only. Keep them out of workspace snapshots.
export function calendarSetup(redirect,api){
  const form=editor("Set up Google Calendar");
  form.autocomplete="off";
  const guide=node("p","row-meta","In Google Cloud, enable the Calendar API and create a Web application OAuth client. Register the address below as an authorized redirect URI.");
  const consoleLink=anchor("https://console.cloud.google.com/auth/clients","Open Google Cloud ↗");
  consoleLink.target="_blank";consoleLink.rel="noopener noreferrer";
  form.append(guide,consoleLink);
  const callback=field(form,"Redirect URI",redirect,512);
  callback.readOnly=true;callback.onclick=()=>callback.select();
  const clientId=field(form,"Client ID","",240);
  const secret=field(form,"Client secret","",256);
  secret.type="password";secret.autocomplete="new-password";secret.required=clientId.required=true;
  form.append(node("p","row-meta","Choose the agency account on the next screen. Its primary calendar will be shared read-only with everyone in this workspace. The server encrypts the credentials."));
  submit(form,"Continue to Google",async()=>{
    const result=await api("/api/calendar/configure","POST",{clientId:clientId.value.trim(),secret:secret.value.trim()});
    secret.value="";
    if(form.isConnected && result.connectUrl==="/api/calendar/connect")location.assign(result.connectUrl);
  });
}
