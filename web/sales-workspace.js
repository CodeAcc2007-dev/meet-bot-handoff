import {showcase} from "/showcase.js";
import {recap,pointAnchor,speakerLabel} from "/dialogue.js";
import {openPresentation} from "/slides.js";
let closePresentation;
import { building, recordTools, calendarSetup, scheduleMeeting, scheduledRow, drawProjects, drawProject, attachProject, closeEditor } from "/portfolio.js";
const el = id => document.getElementById(id);
const dateFormat = new Intl.DateTimeFormat(undefined, {month: "long", day: "numeric", year: "numeric"});
const timeFormat = new Intl.DateTimeFormat(undefined, {hour: "numeric", minute: "2-digit"});
let route, recordId, requestVersion = 0, editingId, poll, lastRender;
let revealCoachTurn;
let workspace = {meetings: [], projects: [], knowledge: []};

export async function api(path, method = "GET", body) {
  const response = await fetch(path, {method, headers: {...globalThis.meetBotDemoHeaders,...(body ? {"Content-Type": "application/json"} : {})}, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout((path.endsWith("/debrief") || path.endsWith("/live-suggestion") || path.endsWith("/coach") || path.endsWith("/compose") || path.endsWith("/approve")) ? 85000 : 12000)});
  if (response.status === 401 && document.body.dataset.auth === "signed-in") location.reload();
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error || "The workspace could not complete this request.");
    error.status = response.status; throw error;
  }
  return result;
}

function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function link(label, href, className = "text-button") {
  const anchor = node("a", label, className);
  anchor.href = href;
  return anchor;
}
function external(label, url, className) {
  const anchor = link(label, "#", className);
  try {
    const target = new URL(url, location.origin);
    if (!["https:", "http:"].includes(target.protocol)) throw Error();
    anchor.href = target.href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  } catch { return node("span", label); }
}
function button(label, fn, className = "text-button") {
  const element = node("button", label, className);
  element.type = "button";
  element.addEventListener("click", fn);
  return element;
}
function empty(title, description) {
  const section = node("div", null, "empty-state");
  section.append(node("h2", title), node("p", description));
  return section;
}
function group(title, content) {
  const section = node("section", null, "record-section");
  section.append(node("h2", title), content);
  return section;
}
function stamp(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? dateFormat.format(date) + " · " + timeFormat.format(date) : "";
}
function phase(project) {
  return {queued: "In queue", building: "Building preview", ready: "Ready to try", failed: "Build failed"}[project.status] || project.status;
}

export function routeWorkspace(view, id) {
  closeEditor();
  requestVersion++;
  closePresentation?.();closePresentation=undefined;
  if(view==="project") {
    el("portfolio-name").textContent="Project";
    el("project-actions").replaceChildren();
    el("portfolio-detail").textContent="Loading…";
  }
  revealCoachTurn = view === "record" ? location.hash.split("/")[2] : undefined;
  if (view === "record") {
    el("record-slides").hidden = true;
    el("pdf-record").hidden = true;
    el("record-title").textContent = "Meeting record";
    el("record-meta").textContent = "Loading…";
    el("record-body").replaceChildren();
  }
  route = view;
  recordId = id;
  lastRender = undefined;
  clearTimeout(poll);
  if(view==="slides"){closePresentation=openPresentation(id,api);return;}
  refresh();
}
function calendarPoll(){
  if(document.hidden || el("project-dialog").open || document.querySelector("#calendar:not([hidden]) .event-linker[open]")){
    poll=setTimeout(calendarPoll,15000);
  }else void refresh();
}
async function refresh(forceSync=false) {
  clearTimeout(poll);
  const version = ++requestVersion;
  el("workspace-error").textContent = "";
  try {
    if (route === "demo") {
      el("client-preview").replaceChildren();
      el("client-title").textContent = "Demo preview";
      const preview = await api("/api/sales/projects/"+encodeURIComponent(recordId)+"/preview");
      if (version !== requestVersion) return;
      el("client-title").textContent = preview.title;
      const form = demo({id:recordId,preview}).querySelector("[data-demo-body]");
      form.querySelector(".demo-name")?.remove();
      el("client-preview").append(form);
      return;
    }
    if (route === "calendar") {
      if (!el("calendar-feed").childElementCount) el("calendar-feed").textContent = "Loading schedule…";
      const next = new Date(month.getFullYear(),month.getMonth()+1,1);
      const interval = new URLSearchParams(calendarMode==="Upcoming"?{upcoming:"1"}:{from:month.toISOString(),until:next.toISOString()});
      if(forceSync===true)interval.set("refresh","1");
      const [calendar,sales] = await Promise.all([api("/api/calendar?"+interval).catch(() => ({connected:false,stale:true,events:[],message:"Google Calendar is unavailable. Try syncing again."})),api("/api/sales")]);
      if (version === requestVersion) {
        workspace = sales; renderCalendar(calendar);
        if(calendar.connected || calendar.stale)poll=setTimeout(calendarPoll,120000);
      }
      return;
    }
    if (!["record","meetings","projects","project","knowledge","studio"].includes(route)) return;
    const data = await api("/api/sales");
    if (version !== requestVersion) return;
    workspace = data;
    if (route === "meetings") showMeetings();
    if (route === "record") {
      const record = data.meetings.find(meeting => meeting.id === recordId);
      const snapshot = JSON.stringify([record, data.portfolio, data.projects.filter(p => p.meetingId === recordId)]);
      const writing = Boolean(el("record-body").querySelector(".coach-review[open]")) || [...el("record-body").querySelectorAll("textarea")].some(input =>
        input === document.activeElement || input.value !== input.defaultValue);
      if (snapshot !== lastRender && !writing && !el("project-dialog").open) { showRecord(); lastRender = snapshot; }
      if (record && (!record.endedAt || (record.debrief?.state==="pending" && Date.now()-record.debrief.started<300000) || building(record) || writing || data.projects.some(p=>p.meetingId===recordId && ["queued","building"].includes(p.status)))) poll = setTimeout(refresh, 3000);
    }
    if (route === "projects") drawProjects(workspace,api,refresh);
    if (route === "project") {
      const linked=data.portfolio.find(p=>p.id===recordId)?.calendarKeys?.length;
      if(linked){
        data.upcoming=await api("/api/calendar?upcoming=1").catch(()=>({events:[],message:"Upcoming meetings are unavailable."}));
        if(version!==requestVersion)return;
        poll=setTimeout(calendarPoll,120000);
      }
      if(!el("project-dialog").open)drawProject(workspace,recordId,api,refresh);
      if(data.meetings.some(m=>m.projectId===recordId && (building(m)||!m.endedAt))){clearTimeout(poll);poll=setTimeout(refresh,4000);}
    }
    if (route === "knowledge") showKnowledge();

  } catch (error) {
    if (version !== requestVersion) return;
    el("workspace-error").replaceChildren(error.message + " ", button("Retry", refresh));
    if (route === "calendar") poll=setTimeout(calendarPoll,120000);
  }
}
window.addEventListener("focus", () => {
  if (!document.querySelector("#calendar:not([hidden]) .event-linker[open]") && !el("project-dialog").open && ["meetings","projects","project","calendar","record"].includes(route) && !document.activeElement.closest(".demo-form")) refresh();
});

function showMeetings() {
  el("schedule-call").onclick=()=>scheduleMeeting(workspace,api,refresh);
  const target = el("meeting-list");
  target.replaceChildren();
  const planned=(workspace.appointments||[]).filter(e=>Date.parse(e.end)>Date.now());
  if(planned.length){
    const head=node("div",null,"ledger-head");
    head.append(node("h2","Upcoming meetings"),link("Calendar →","#calendar"));target.append(head);
    for(const event of planned)target.append(scheduledRow({...event,manual:true},workspace,api,refresh,true));
  }
  const chats=workspace.meetings.filter(m=>m.source==="whatsapp" && !m.projectId);
  if(chats.length){
    target.append(node("h2","Unlinked WhatsApp conversations","ledger-head"));
    for(const m of chats)target.append(link(m.title+" · "+stamp(m.createdAt),"#record/"+encodeURIComponent(m.id),"p-call"));
  }
  const header = node("div", null, "ledger-head"); header.append(node("h2", "Call history"), button("Refresh", refresh));
  target.append(header);
  const calls=workspace.meetings.filter(m=>m.source!=="whatsapp");
  if (!calls.length) {
    target.append(empty("No saved meetings", "Call records will appear here when you start transcription."));
    return;
  }
  for (const meeting of [...calls].sort((a,b) => new Date(b.createdAt) - new Date(a.createdAt))) {
    if(!meeting.endedAt && !meeting.source)
      target.append(link("Present · "+meeting.title+" →","#slides/"+encodeURIComponent(meeting.id),"pitch-live"));
    const row = link("", "#record/" + encodeURIComponent(meeting.id), "ledger-row meeting-row");
    const label = node("div"); label.append(node("h3", meeting.title), node("p", stamp(meeting.createdAt)));
    const facts = node("span", meeting.turns.length + " turns · " + meeting.suggestions.length + " suggestions", "row-meta");
    row.append(label, facts, node("span", meeting.endedAt ? "Ended" : "Open", "status-word"), node("span","→","row-arrow"));
    target.append(row);
  }
}

function showRecord() {
  const meeting = workspace.meetings.find(m => m.id === recordId);
  el("record-title").textContent = meeting?.title || "Meeting unavailable";
  el("record-meta").textContent = meeting ? stamp(meeting.createdAt) + " · " + (meeting.endedAt ? "Ended" : "Open") : "Return to Meetings to choose a saved call.";
  const target = el("record-body"); target.replaceChildren();
  el("record-slides").hidden = !meeting || meeting.source==="whatsapp";
  if(meeting)el("record-slides").href="#slides/"+encodeURIComponent(meeting.id);
  el("pdf-record").hidden = !meeting;
  if (!meeting) return;
  el("pdf-record").href = "/api/sales/meetings/" + encodeURIComponent(meeting.id) + "/report.pdf";
  attachProject(target,workspace,meeting,api,refresh);
  recordTools(target,meeting,api,refresh);
  if(meeting.source==="whatsapp"){
    el("pdf-record").hidden=true;
    el("record-meta").textContent=stamp(meeting.createdAt);
    return;
  }
  const {rows,story,excerpts,points:notesByTopic}=recap(meeting);
  function citation(label,anchor){
    const jump=button(label,()=>{
      const row=el(anchor);
      if(row){row.scrollIntoView({block:"center"});row.focus({preventScroll:true});}
    },"text-button note-source");
    jump.title="Find this in the transcript";
    return jump;
  }
  const list=node("ul",null,story.length?"call-story":"summary-list");
  for(const row of story){
    const [name,role]=row.label.split(" · ");
    const line=node("li");
    line.append(citation(name,row.anchor),role?node("small"," ("+role+")"):""," "+row.text);
    if(row.overlap)line.append(node("small","Overlapping speech","overlap"));
    list.append(line);
  }
  if(!story.length)for(const text of meeting.summary)list.append(node("li",text));
  target.append(group(story.length && excerpts?"Conversation excerpts":"Call summary",list.childElementCount?list:
    node("p",meeting.endedAt && meeting.turns.length?"Speech was saved. No sales topics or decisions were identified.":meeting.endedAt?"No speech was saved for this meeting. Check microphone access or Meet captions before the next call.":"A summary appears when the call ends.")));
  if(meeting.endedAt && meeting.turns.length && meeting.liveGPT && !meeting.source){
    const report=meeting.debrief;
    if(notesByTopic.length){
      const labels={discussion:"What we discussed",requirements:"What the client needs",decisions:"Decisions",
        completion:"What done looks like",deferred:"Deferred or removed",followUp:"Next steps and open questions"};
      for(const [key,label] of Object.entries(labels)){
        const points=node("ul",null,"summary-list");
        for(const p of notesByTopic.filter(point=>point.section===key)){
          const li=node("li",p.text);
          const turn=meeting.turns[p.turn-1];
          if(turn)li.append(" ",citation(speakerLabel(turn),pointAnchor(p)));
          points.append(li);
        }
        if(points.childElementCount)target.append(group(label,points));
      }
    }
    if(report?.state==="pending" && Date.now()-report.started<300000){
      target.append(node("p","Preparing meeting notes…","feedback"));
    }else if(workspace.openaiConfigured && excerpts){
      const upgrade=report?.state==="ready";
      const message=node("p",report && !upgrade?"Detailed notes are incomplete. Your transcript is saved.":"Uses the saved transcript with OpenAI.","feedback");
      const create=button(upgrade?"Summarize by speaker":report?"Retry detailed notes":"Generate detailed notes",async()=>{
        create.disabled=true;
        message.textContent="Preparing notes…";
        try{await api("/api/sales/meetings/"+encodeURIComponent(meeting.id)+"/debrief","POST",{approved:true,bySpeaker:true});await refresh();}
        catch(error){message.textContent=error.message;create.disabled=false;}
      });
      target.append(create,message);
    }
  }
  const notes = node("div");
  for (const s of meeting.suggestions) notes.append(suggestion(s));
  if (!notes.childElementCount) notes.append(node("p","No suggestions recorded."));
  if (meeting.turns.length && workspace.openaiConfigured) notes.append(coachReview(meeting));
  if (meeting.source!=="recording" || meeting.suggestions.length) target.append(group("Sales suggestions", notes));
  const actions = node("div");
  for (const action of meeting.actions) actions.append(actionForm(meeting, action));
  if (actions.childElementCount) target.append(group("Build briefs", actions));
  const demos = node("div");
  for (const project of workspace.projects.filter(project => project.meetingId === meeting.id)) {
    const entry = node("article",null,"saved-demo");
    entry.append(node("h3",project.preview?.title || "Demo brief"),node("p",project.brief));
    if (project.status === "ready" && project.preview) {
      const open = link("Open client preview ↗","#demo/"+encodeURIComponent(project.id));
      open.target="_blank";open.rel="noopener noreferrer";entry.append(open);
    } else {
      entry.append(node("p",project.error || phase(project),"feedback"));
      if(project.status==="failed") {
        const retry=button("Retry approved brief",async()=>{
          retry.disabled=true;
          try {
            await api("/api/sales/meetings/"+encodeURIComponent(meeting.id)+"/actions/"+encodeURIComponent(project.actionId)+"/approve","POST",{brief:project.brief,approved:true,retry:true});
            await refresh();
          } catch(error) {retry.disabled=false;entry.append(node("p",error.message,"feedback"));}
        });
        entry.append(retry);
      }
    }
    demos.append(entry);
  }
  if (demos.childElementCount) target.append(group("Demos from this call",demos));
  const lines = node("ol", null, "transcript-lines");
  for (const turn of rows) {
    const row = node("li"), content = node("div");
    row.id=turn.anchor;
    row.tabIndex=-1;
    content.append(node("h3",turn.label),node("p", turn.text));
    if(turn.overlap)content.append(node("small","Overlapping speech. Check the wording."));
    if(turn.gptError)content.append(node("small",turn.gptError));
    if(turn.gpt==="pending")content.append(node("small","GPT response pending or interrupted."));
    row.append(content);
    lines.append(row);
  }
  target.append(group(meeting.source==="recording" ? "Recording notes" : "Full transcript", lines.childElementCount ? lines : node("p","No finalized speech recorded.")));
}

function suggestion(s) {
  const block = node("div", null, "suggestion");
  if(s.kind === "check") block.append(node("small","Voice check"));
  if(s.kind === "gpt") block.append(node("small","GPT suggestion"));
  if(s.kind === "lookup") block.append(node("small","Lookup during the call"));
  if(s.kind === "coach") block.append(node("small","OpenAI coaching"));
  block.append(node("p", s.text));
  if(s.details?.length){
    const more=node("details"),list=node("ul");
    for(const point of s.details)list.append(node("li",point));
    more.append(node("summary","View more"),list);
    block.append(more);
  }
  if (s.nextQuestion) block.append(node("p", s.nextQuestion));
  if (s.source) block.append(s.source.url ? external(s.source.title + " ↗", s.source.url) : node("small", s.source.title));
  return block;
}
function coachReview(meeting) {
  const review = node("details",null,"coach-review");
  review.append(node("summary","Review coaching input"));
  const requestedTurn = revealCoachTurn;
  const specific = meeting.turns.find(t=>t.id===requestedTurn);
  const turn = specific || meeting.turns.at(-1);
  if (requestedTurn && !specific) {
    review.open = true;
    review.append(node("p","This transcript turn is unavailable. Reopen the meeting to review its latest turn."));
    return review;
  }
  if (specific) {
    revealCoachTurn = undefined; review.open = true;
    requestAnimationFrame(()=>{if(review.isConnected)review.scrollIntoView({block:"center"});});
  }
  const form = node("form",null,"coach-form");
  const label = node("label","Text to send to OpenAI");
  const brief = node("textarea"); brief.maxLength=4000; brief.required=true; brief.rows=3;
  brief.id = "coach-input-" + crypto.randomUUID(); label.htmlFor=brief.id;
  brief.defaultValue=turn.text.slice(0,4000); form.append(label,brief);
  const fact = meeting.suggestions.findLast(s=>s.turnId===turn.id && s.source && s.sourceText);
  const include = node("input"); include.type="checkbox";
  if (fact) {
    const source = node("label",null,"coach-source");
    source.append(include,document.createTextNode(" Include source · "+fact.source.title));
    form.append(source,node("blockquote",fact.sourceText));
  }
  let requestId = crypto.randomUUID();
  let lastPayload;
  const submit = node("button","Approve coaching request","button outline");
  const feedback = node("p",null,"feedback");feedback.setAttribute("role","status");
  form.onsubmit=async event=>{
    event.preventDefault();
    const input=brief.value.trim(); if(!input)return;
    const payload={approved:true,brief:input,turnId:turn.id};
    if(fact && include.checked) Object.assign(payload,{sourceId:fact.source.id,sourceText:fact.sourceText});
    const signature=JSON.stringify(payload);
    if(lastPayload!==signature)requestId=crypto.randomUUID();
    lastPayload=signature;
    submit.disabled=brief.disabled=include.disabled=true;feedback.textContent="Waiting for a talking point…";
    try {
      const result = await api("/api/sales/meetings/"+encodeURIComponent(meeting.id)+"/coach","POST",{...payload,requestId});
      if (route === "record") {review.open=false;brief.value=brief.defaultValue;await refresh();}
      else {form.replaceChildren(suggestion(result));}
    } catch(error) {
      if(error.status===502) requestId=crypto.randomUUID();
      feedback.textContent=error.message;
    } finally {submit.disabled=brief.disabled=include.disabled=false;}
  };
  form.append(submit,feedback);review.append(form);return review;
}
function actionForm(meeting, action) {
  const item = node("div", null, "build-brief");
  item.dataset.action = action.id;
  if (action.status === "withdrawn") {
    item.append(node("h3","Brief withdrawn"), node("p",action.brief));
    return item;
  }
  if (action.status === "approved") {
    item.dataset.approved = "true";
    item.append(node("h3", "Approved brief"), node("p", action.approvedBrief ?? action.brief));
    return item;
  }
  if (!workspace.openaiConfigured && document.body.dataset.auth !== "legacy") {
    item.append(node("h3", "Proposed demo brief"), node("p", action.brief));
    return item;
  }
  item.append(node("h3", "Build a demo?"), node("p", "Open Meet Bot from the toolbar to plan from this call, research a website or rehearse a demo. The API preview below uses only the brief you approve."));
  const label = node("label", "Brief for OpenAI"), input = node("textarea");
  input.defaultValue = action.brief;
  input.rows = 3; input.maxLength = 4000;
  label.append(input);
  const feedback = node("p", "", "feedback"); feedback.setAttribute("role","status");
  const approve = button("Approve API preview", async () => {
    if (!input.value.trim()) { feedback.textContent = "Enter a brief first."; input.focus(); return; }
    approve.disabled = true; feedback.textContent = "Submitting approved brief…";
    try {
      const built = await api("/api/sales/meetings/" + encodeURIComponent(meeting.id) + "/actions/" + encodeURIComponent(action.id) + "/approve","POST",{approved:true,brief:input.value.trim()});
      const sentBrief = input.value.trim();
      item.replaceChildren(node("h3","Brief approved"), node("p",sentBrief), link("Open meeting record →","#record/"+encodeURIComponent(meeting.id)));
      item.dataset.approved = "true";
      if(built.status==="ready") item.append(link("Open client preview ↗","#demo/"+encodeURIComponent(built.id)));
      if(route==="record") { lastRender=undefined; void refresh(); }
    } catch (error) { approve.disabled = false; feedback.textContent = error.message; }
  },"button primary");
  item.append(label, approve, feedback);
  if (!workspace.openaiConfigured) item.append(link("Connect OpenAI in setup →","#setup"));
  return item;
}
export function paintGuidance(meeting) {
  const latest = meeting.suggestions.findLast(s=>s.turnId===meeting.turns.at(-1)?.id);
  const target=el("live-suggestion");
  if(!target.querySelector("details[open]")){
    const remaining=(latest?.createdAt??0)+16000-Date.now();
    const cue=latest && (latest.kind!=="gpt" || remaining>0)?suggestion(latest):null;
    const quiet=()=>target.replaceChildren(node("p","Listening…","empty-inline"));
    if(!cue)quiet();
    else if(target.dataset.cue!==latest.id || !target.querySelector(".suggestion")){
      target.dataset.cue=latest.id;
      target.replaceChildren(cue);
      if(latest.kind==="gpt")setTimeout(()=>{
        if(cue.isConnected && !cue.querySelector("details[open]"))quiet();
      },remaining);
    }
  }
  const liveCoach = el("live-coach");
  if (meeting.turns.length && workspace.openaiConfigured && !liveCoach.querySelector("details[open]")) liveCoach.replaceChildren(coachReview(meeting));
  const container = el("live-actions");
  for (const action of meeting.actions) {
    const previous = [...container.children].find(child => child.dataset.action === action.id);
    if (!previous) container.append(actionForm(meeting, action));
    else if (action.status === "withdrawn" || (action.status === "approved" && !previous.dataset.approved)) previous.replaceWith(actionForm(meeting, action));
  }
}

const today = new Date();
let month = new Date(today.getFullYear(), today.getMonth(), 1);
let calendarMode = "Month", selectedDay = null;
const monthFormat = new Intl.DateTimeFormat(undefined,{month:"long",year:"numeric"});
function eventDate(value) {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(value) ? value+"T00:00:00" : value);
}
function changeMonth(value) {
  month = new Date(value.getFullYear(),value.getMonth(),1); selectedDay = null; refresh();
}
function projectSelector(event,project,refresh){
  const details=node("details",null,"event-linker");
  details.append(node("summary",project?"Change project":"Link to project"));
  const form=node("form",null,"record-link-form"),label=node("label","Project"),select=node("select");
  select.required=!project;
  select.append(new Option(project?"Unlink project":"Choose a project",""));
  for(const p of workspace.portfolio)select.append(new Option(p.name,p.id,false,p.id===project?.id));
  label.append(select);
  const save=node("button","Save link","button outline"),error=node("p",null,"feedback");
  error.setAttribute("role","alert");
  form.append(label,save,error);details.append(form);
  form.onsubmit=async e=>{
    e.preventDefault();save.disabled=true;
    try{
      await api("/api/sales/calendar/project","POST",{key:event.key,projectId:select.value||null,previous:project?.id||null});
      await refresh();
    }catch(e){error.textContent=e.message;}
    finally{save.disabled=false;}
  };
  return details;
}

function renderCalendar(calendar) {
  const upcoming=calendarMode==="Upcoming";
  const chooseDate=start=>{
    month=new Date(start.getFullYear(),start.getMonth(),1);selectedDay=start.getDate();calendarMode="Month";
  };
  function schedule(){
    const now=new Date();
    const currentMonth=now.getMonth()===month.getMonth() && now.getFullYear()===month.getFullYear();
    const date=selectedDay?new Date(month.getFullYear(),month.getMonth(),selectedDay):
      (upcoming || currentMonth ? now : month);
    scheduleMeeting(workspace,api,refresh,{onSave:chooseDate,date});
  }
  el("schedule-day").onclick=schedule;
  const target = el("calendar-feed"); target.replaceChildren();
  if (calendar.calendarUrl) el("google-calendar").href = calendar.calendarUrl;
  const toolbar = node("div",null,"month-toolbar");
  const heading = node("div",null,"month-controls");
  const prev = button("‹",()=>changeMonth(new Date(month.getFullYear(),month.getMonth()-1,1)),"month-arrow");
  prev.setAttribute("aria-label","Previous month");
  const next = button("›",()=>changeMonth(new Date(month.getFullYear(),month.getMonth()+1,1)),"month-arrow");
  next.setAttribute("aria-label","Next month");
  heading.append(node("h2",monthFormat.format(month)),prev,next,button("Today",()=>{const now=new Date();month=new Date(now.getFullYear(),now.getMonth(),1);selectedDay=now.getDate();refresh();}));
  const controls = node("div",null,"view-switch");
  if(upcoming)heading.replaceChildren(node("h2","Next 30 days"));
  for (const mode of ["Month","List","Upcoming"]) {
    const tab = button(mode,()=>{calendarMode=mode;selectedDay=null;if(upcoming!==(mode==="Upcoming"))refresh();else renderCalendar(calendar);},"mode-button");
    tab.setAttribute("aria-pressed",String(calendarMode===mode));controls.append(tab);
  }
  toolbar.append(heading,controls);target.append(toolbar);
  const info=node("div",null,"calendar-connection");
  info.append(node("span",calendar.message || (calendar.syncedAt?"Synced "+stamp(calendar.syncedAt):"Google Calendar")));
  if(calendar.connectUrl && (!calendar.connected || calendar.stale))info.append(link(calendar.stale?"Reconnect":"Connect Google Calendar",calendar.connectUrl));
  if(calendar.setupRedirect)info.append(button(calendar.connectUrl?"Edit setup":"Set up Google Calendar",()=>calendarSetup(calendar.setupRedirect,api)));
  if(calendar.connected || calendar.stale)info.append(button("Sync now",()=>refresh(true)));
  if(calendar.connected || (calendar.stale && calendar.connectUrl))info.append(button("Disconnect",async()=>{
    if(!confirm("Disconnect Google Calendar and remove its saved credentials? Meeting records and project links will stay."))return;
    try{await api("/api/calendar/disconnect","POST",{});await refresh();}
    catch(e){el("workspace-error").textContent=e.message;}
  }));
  if(calendar.connected || calendar.stale || calendar.setupRedirect || calendar.connectUrl)target.append(info);
  const entries = [];
  for (const event of [...(calendar.events||[]),...(workspace.appointments||[]).map(e=>({...e,manual:true}))]) {
    const start=eventDate(event.start), end=eventDate(event.end || event.start);
    if (!Number.isFinite(+start) || !Number.isFinite(+end)) continue;
    entries.push({title:event.title,start,end,allDay:event.start.length===10,event,records:workspace.meetings.filter(m=>m.calendarEventId===event.id)});
  }
  const linked = new Set(entries.flatMap(entry=>entry.records.map(m=>m.id)));
  for (const record of upcoming?[]:workspace.meetings) {
    if (record.source==="whatsapp" || linked.has(record.id)) continue;
    const start = new Date(record.createdAt);
    entries.push({title:record.title,start,end:start,record});
  }
  entries.sort((a,b)=>a.start-b.start);
  const nextMonth = new Date(month.getFullYear(),month.getMonth()+1,1);
  const visible = upcoming ? entries.filter(entry=>entry.end>Date.now() && +entry.start<Date.now()+30*86400000) : entries.filter(entry=>entry.start<nextMonth && (entry.start>=month || entry.end>month));
  const dayStarts = Array.from({length:new Date(+nextMonth-1).getDate()},(_,i)=>new Date(month.getFullYear(),month.getMonth(),i+1));
  function onDay(entry,date) {
    const nextDate = new Date(date.getFullYear(),date.getMonth(),date.getDate()+1);
    return entry.start<nextDate && (entry.start>=date || entry.end>date);
  }
  if (calendarMode === "Month") {
    const grid = node("div",null,"month-grid");
    for (const day of ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]) grid.append(node("span",day,"weekday"));
    for(let i=0;i<(month.getDay()+6)%7;i++) grid.append(node("div",null,"day-blank"));
    for(const date of dayStarts) {
      const items = visible.filter(entry=>onDay(entry,date));
      const cell = button("",()=>{selectedDay=date.getDate();renderCalendar(calendar);el("day-agenda").focus({preventScroll:true});el("day-agenda").scrollIntoView({block:"nearest"});},"day-cell");
      cell.setAttribute("aria-label",dateFormat.format(date)+", "+items.length+(items.length===1?" entry":" entries"));
      cell.setAttribute("aria-pressed",String(selectedDay===date.getDate()));
      if (date.toDateString() === new Date().toDateString()) cell.setAttribute("aria-current","date");
      cell.append(node("span",date.getDate(),"day-number"));
      for (const item of items.slice(0,2)) cell.append(node("span", item.title, item.record || item.records?.length ? "cell-record" : "cell-event"));
      if(items.length>2) cell.append(node("small","+"+(items.length-2)));
      grid.append(cell);
    }
    const remaining = (7 - ((grid.childElementCount-7) % 7)) % 7;
    for (let i=0;i<remaining;i++) grid.append(node("div",null,"day-blank"));
    target.append(grid);
  }
  const agenda = node("section",null,"calendar-agenda");
  const day = selectedDay && dayStarts[selectedDay-1];
  const title = node("h3", upcoming?"Upcoming meetings":day ? dateFormat.format(day) : "This month");
  title.id="day-agenda";title.tabIndex=-1;
  const header=node("div",null,"agenda-heading");header.append(title);
  if(day)header.append(button("Add meeting",schedule));
  agenda.append(header);
  const list = day ? visible.filter(entry=>onDay(entry,day)) : visible;
  if (!list.length) agenda.append(node("p",upcoming?"No upcoming meetings in the next 30 days.":"No saved calls or scheduled events for this "+(day?"day.":"month."),"calendar-empty"));
  for (const entry of list) {
    const row=node("article",null,"schedule-row"), timing=node("div",null,"schedule-date");
    timing.append(node("strong",entry.start.toLocaleDateString(undefined,{day:"numeric",month:"short"})),node("small",entry.allDay?"All day":timeFormat.format(entry.start)));
    if(entry.event?.manual)timing.append(node("small","to "+timeFormat.format(entry.end)));
    const content=node("div",null,"schedule-content");
    const direct = entry.record || (entry.records?.length === 1 ? entry.records[0] : undefined);
    content.append(direct ? link(entry.title,"#record/"+encodeURIComponent(direct.id),"schedule-title") : node("h4",entry.title));
    content.append(node("small",entry.record?"Meeting record":entry.records.length?"Scheduled · meeting recorded":"Scheduled"));
    const actions=node("div",null,"schedule-actions");
    for (const record of entry.records || (entry.record?[entry.record]:[])) {
      const title = entry.records?.length > 1 ? record.title+" · "+stamp(record.createdAt)+" →" : "Open record →";
      actions.append(link(title,"#record/"+encodeURIComponent(record.id)));
    }
    if (entry.event?.meetUrl) actions.append(external("Join Meet ↗",entry.event.meetUrl));
    if (entry.event) {
      const project=workspace.portfolio.find(p=>entry.event.manual?p.id===entry.event.projectId:p.calendarKeys?.includes(entry.event.key));
      if(entry.event.manual)actions.append(button("Edit meeting",()=>scheduleMeeting(workspace,api,refresh,{event:entry.event,onSave:chooseDate})));
      if(project)content.append(link(project.name,"#project/"+encodeURIComponent(project.id)));
      if(entry.event.key)actions.append(projectSelector(entry.event,project,refresh));
      const details = node("details",null,"event-linker");details.append(node("summary",entry.records.length?"Manage records":"Link a record"));
      const form = node("form",null,"record-link-form"), label=node("label","Meeting record"),select=node("select");
      select.required=true;select.append(new Option("Choose a saved meeting",""));
      for (const m of workspace.meetings.filter(m=>m.source!=="whatsapp" && !m.calendarEventId)) select.append(new Option(m.title+" · "+stamp(m.createdAt),m.id));
      label.append(select);
      const save = node("button","Link record","button outline"), feedback=node("p",null,"feedback");
      async function associate(id,eventId) {
        try {await api("/api/sales/meetings/"+encodeURIComponent(id)+"/calendar","POST",{eventId,...(entry.event.manual?{version:entry.event.version}:{}),...(entry.event.key?{key:entry.event.key,projectId:project?.id??null}:{})});await refresh();}
        catch(error){feedback.textContent=error.message;}
      }
      form.onsubmit = async e=>{e.preventDefault();save.disabled=true;await associate(select.value,entry.event.id);save.disabled=false;};
      if(select.options.length>1) {if(project)form.append(node("p","Unfiled records will join "+project.name+"."));form.append(label,save);details.append(form);}
      else if (!entry.records.length) details.append(node("p","No unlinked meeting records yet."));
      for (const record of entry.records) details.append(button("Unlink "+record.title,()=>associate(record.id,null)));
      details.append(feedback); actions.append(details);
    }
    row.append(timing,content,actions);agenda.append(row);
  }
  target.append(agenda);

}

const demoDrafts = new Map();
function demo(project) {
  const spec = project.preview, panel = node("details", null, "demo-preview");
  panel.append(node("summary","Try " + spec.title));
  if (spec.showcase && ["website","automation"].includes(spec.kind)) {
    const surface=showcase(spec);
    surface.dataset.demoBody="";
    panel.append(surface);
    return panel;
  }
  if (spec.kind === "website" || spec.kind === "board") {
    const surface = spec.kind === "board" ? boardDemo(project) : websiteDemo(project);
    surface.dataset.demoBody = "";
    panel.append(surface);
    return panel;
  }
  const form = node("form",null,"demo-form"); form.dataset.demoBody = "";
  form.append(node("h3",spec.title,"demo-name"),node("p",spec.description));
  const values = demoDrafts.get(project.id) || {fields: [], step: -1}; demoDrafts.set(project.id,values);
  const inputs = spec.fields.map((name,i) => {
    const label = node("label",name), input = node("input"); input.required = true;
    input.value = values.fields[i] || ""; input.maxLength = 200;
    input.oninput = () => { values.fields[i] = input.value; };
    label.append(input); form.append(label); return input;
  });
  const status = node("p", "", "demo-stage"); status.setAttribute("role","status");
  const step = node("button", "Start preview", "button primary");
  const reset = button("Reset preview", () => {values.step=-1; values.fields=[]; inputs.forEach(input=>input.value=""); render();});
  function render() {
    const finished = values.step >= spec.steps.length;
    inputs.forEach(input=>input.disabled=values.step>=0);
    status.textContent = finished ? "Preview complete." : values.step >= 0 ? spec.steps[values.step] : "";
    step.textContent = values.step < 0 ? "Start preview" : values.step === spec.steps.length-1 ? "Finish preview" : "Continue";
    step.hidden = finished; reset.hidden = values.step < 0;
  }
  form.onsubmit = event => {event.preventDefault(); values.step++; render();};
  form.append(status, step, reset); panel.append(form); render(); return panel;
}

function websiteDemo(project) {
  const spec = project.preview, site = node("div", null, "website-demo");
  site.append(node("h3",spec.title,"demo-name"), node("p",spec.description,"site-intro"));
  const state = demoDrafts.get(project.id) || {topic:spec.steps[0],values:{},sent:false};
  demoDrafts.set(project.id,state);
  const topics = node("div",null,"site-topics");
  const form = node("form",null,"demo-form");
  const choice = node("h3");
  function choose(topic) {
    state.sent=false; state.topic=topic;
    choice.textContent = "Enquire about " + topic;
    for (const action of topics.querySelectorAll("button")) action.setAttribute("aria-pressed", String(action.textContent === topic));
  }
  for (const title of spec.steps) topics.append(button(title,()=>choose(title),"topic-choice"));
  form.append(choice);
  spec.fields.forEach((name,i)=>{
    const label = node("label",name), input = node("input");
    input.required=true; input.maxLength=200; input.value=state.values[i] || "";
    input.oninput=()=>{state.values[i]=input.value;};
    label.append(input); form.append(label);
  });
  const send = node("button","Preview enquiry","button primary");
  const result = node("p",null,"demo-stage"); result.setAttribute("role","status");
  function receipt() {result.textContent = state.sent ? "Sample enquiry received for " + state.topic + "." : "";}
  form.onsubmit = e=>{e.preventDefault();state.sent=true;receipt();};
  form.append(send,result);
  site.append(topics,form);
  const sent = state.sent; choose(state.topic); state.sent=sent; receipt();
  topics.addEventListener("click",receipt);
  return site;
}
function boardDemo(project) {
  const spec = project.preview, board = node("div",null,"board-demo");
  const state = demoDrafts.get(project.id) || {items:[],values:{}};
  demoDrafts.set(project.id,state);
  board.append(node("h3",spec.title,"demo-name"),node("p",spec.description));
  const form = node("form",null,"demo-form");
  const inputs = spec.fields.map((name,i)=>{
    const label=node("label",name), input=node("input");
    input.required=true;input.maxLength=200;input.value=state.values[i] || "";
    input.oninput=()=>{state.values[i]=input.value;};
    label.append(input);form.append(label); return input;
  });
  form.append(node("button","Add sample item","button primary"));board.append(form);
  const columns = node("div",null,"stage-board");
  function draw() {
    columns.replaceChildren();
    for (let i=0;i<spec.steps.length;i++) {
      const stage=node("section",null,"board-column");stage.append(node("h4",spec.steps[i]));
      const items=state.items.filter(item=>item.stage===i);
      if (!items.length) stage.append(node("p","No items","row-meta"));
      for (const item of items) {
        const row=node("article");row.append(node("strong",item.values[0]));
        item.values.slice(1).forEach((value,j)=>row.append(node("p",spec.fields[j+1]+" · "+value)));
        if (i+1<spec.steps.length) row.append(button("Move to " + spec.steps[i+1],()=>{item.stage++;draw();}));
        stage.append(row);
      }
      columns.append(stage);
    }
  }
  form.onsubmit = e=>{e.preventDefault();state.items.push({values:inputs.map(i=>i.value),stage:0});state.values={};form.reset();inputs.forEach(i=>i.value="");draw();};
  board.append(columns);draw();return board;
}

function openEditor(entry) {
  editingId = entry?.id;
  const form = el("knowledge-form");
  form.reset(); el("knowledge-message").textContent = "";
  el("knowledge-form-title").textContent = entry ? "Edit information" : "Add information";
  for (const key of ["title","body","url"]) form.elements[key].value = entry?.[key] || "";
  form.hidden = false; form.elements.title.focus();
}
el("add-knowledge").onclick = () => openEditor();
el("cancel-knowledge").onclick = () => {el("knowledge-form").hidden=true; el("add-knowledge").focus();};
el("knowledge-form").onsubmit = async event => {
  event.preventDefault();
  const form = event.currentTarget, save = form.querySelector("button");
  save.disabled = true;
  try {
    const payload = Object.fromEntries(new FormData(form));
    if (editingId) payload.id = editingId;
    await api("/api/sales/knowledge","POST",payload);
    form.hidden = true; await refresh(); el("add-knowledge").focus();
  } catch (error) { el("knowledge-message").textContent = error.message; }
  finally { save.disabled = false; }
};
let matchNumber=0;
function resetMatch(){
  matchNumber++;
  el("knowledge-match").replaceChildren();
}
el("knowledge-question").oninput=resetMatch;
el("knowledge-check").onsubmit=async event=>{
  event.preventDefault();
  const request=++matchNumber,output=el("knowledge-match");
  output.textContent="Checking…";
  try{
    const {match}=await api("/api/sales/knowledge/match","POST",{question:el("knowledge-question").value});
    if(request!==matchNumber)return;
    if(!match){output.textContent="No clear match. Meet Bot will leave project evidence out of this suggestion.";return;}
    output.replaceChildren(node("strong",match.title),node("span",match.body));
    if(match.evidence)output.append(link("Review source record ↗","#record/"+encodeURIComponent(match.evidence.meetingId)));
    if(match.url)output.append(external("Public source ↗",match.url));
  }catch(error){if(request===matchNumber)output.textContent=error.message;}
};
function showKnowledge() {
  resetMatch();
  const target = el("knowledge-list"); target.replaceChildren();
  const head = node("div",null,"ledger-head"); head.append(node("h2","Reference library"),node("span", workspace.knowledge.length+" entries","row-meta")); target.append(head);
  if (!workspace.knowledge.length) target.append(empty("Start with a service or project.", "Add a fact the sales team can use, and a source link if you have one."));
  for (const entry of workspace.knowledge) {
    const row = node("article",null,"knowledge-row"), content = node("div");
    content.append(node("h3",entry.title),node("p",entry.body));
    if(entry.guide){
      const details=node("details");
      details.append(node("summary","Customer experience, backend and presentation"));
      const {customer,operation,backend,visual}=entry.guide;
      for(const [label,text] of [["Customer view",customer],["Team workflow",operation],["Behind the scenes",backend],["Illustration idea",visual]]){
        const line=node("p");line.append(node("strong",label+" · "),text);details.append(line);
      }
      content.append(details);
    }
    if(entry.evidence){
      const project=workspace.portfolio.find(p=>p.id===entry.evidence.projectId);
      if(entry.evidence.needsReview)content.append(node("strong","Paused · Review the source before using this example again."));
      content.append(node("p","Last approved by "+entry.evidence.approvedBy+" · "+dateFormat.format(new Date(entry.evidence.approvedAt)),"row-meta"),
        link("Source record · "+(project?.name||"Project"),"#record/"+encodeURIComponent(entry.evidence.meetingId)));
    }
    if (entry.url) content.append(external("Source ↗",entry.url));
    const actions = node("div", null, "actions"); const edit = button("Edit",()=>openEditor(entry));
    const remove = button("Remove", async () => {
      if (!confirm("Remove “" + entry.title + "” from the agency knowledge library?")) return;
      remove.disabled=true;
      try {await api("/api/sales/knowledge/"+encodeURIComponent(entry.id),"DELETE"); await refresh();}
      catch (error) {remove.disabled=false; content.append(node("p",error.message,"feedback"));}
    });
    actions.append(entry.evidence?link("Review in project","#project/"+encodeURIComponent(entry.evidence.projectId)):edit,remove); row.append(content, actions); target.append(row);
  }
}
