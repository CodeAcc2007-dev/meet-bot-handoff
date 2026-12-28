// Saved meetings can also be opened from the toolbar after the call.
// Query parameters identify an existing record. They never supply executable text.
const field = id => document.getElementById(id);
const input=field("prompt"), approve=field("start"), copy=field("copy"), statusLine=field("status");
const params=new URLSearchParams(location.search);
const meeting=params.get("meeting"), selected=params.get("action");
let owner, original, id, actionId, planThrough,revisionOf;
const plan=field("plan"),scope=field("scope");
const {phases,stages}=meetBotBrief;
field("contract").textContent=meetBotBrief.contract;
field("notice").textContent=meetBotBrief.instruction;
let origin,instant;
const mode=field("site-mode"),query=field("site-query"),research=field("research"),rehearse=field("rehearse");
function clearPreview(){
  instant=undefined;
  rehearse.hidden=true;
}
mode.onchange=()=>{
  query.hidden=field("site-label").hidden=!mode.value;
  field("site-label").textContent=mode.value==="new"?"Site category, e.g. interior design portfolio":"Public domain, e.g. studio.com";
  query.value="";
  query.oninput();
};
// Enter in the public search field must never submit the Cloud approval form.
query.onkeydown=event=>{
  if(event.key==="Enter"){event.preventDefault();plan.focus();}
};
query.oninput=()=>{
  clearPreview();
  research.textContent="Select Plan with GPT to use these settings. The brief below has not changed.";
};
rehearse.onclick=async()=>{
  if(!instant || rehearse.disabled)return;
  rehearse.disabled=true;
  try{
    const current=await loadBrief();
    if(!instant || current.through!==planThrough || current.actionId!==actionId || current.brief!==original){
      clearPreview();
      throw Error("Refresh the plan before opening a rehearsal.");
    }
    await openRehearsal(instant);
  }catch(error){scope.textContent=error.message;}
  finally{rehearse.disabled=false;}
};
async function loadBrief(){
  const account=await requireAccount();
  if(owner && owner!==accountKey(account))throw Error("Workspace changed. Open the meeting again.");
  owner=accountKey(account);origin=account.origin;
  if(!meeting || !/^[\w.:-]{1,128}$/.test(meeting))throw Error("Open a meeting record to review a prompt.");
  const m=await requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meeting));
  if(m.id!==meeting)throw Error("Check the meeting record.");
  const action=selected?m.actions.find(a=>a.id===selected):m.actions.findLast(a=>a.status!=="withdrawn");
  if(action?.status==="withdrawn" || (selected && !action))throw Error("This proposal is no longer active.");
  field("context").textContent=m.title;
  return {through:m.turns.findLast(t=>!t.control)?.id,saved:m.deliveries?.findLast(j=>j.actionId===(action?.id||"")),actionId:action?.id||"",brief:action?.approvedBrief||action?.brief||""};
}
async function show(result){
  const prior=result.phase!=="idle";
  approve.disabled=prior;input.readOnly=prior;
  if(prior){
    // The saved brief can differ from an edited prompt already submitted.
    input.closest("form").hidden=true;
  }
  statusLine.textContent=phases[result.phase];
  if(result.thread){
    field("thread").hidden=false;field("thread").textContent="Thread "+result.thread;
  }
  const stage=field("stage");
  stage.hidden=!meetBotBrief.active(result.phase);
  stage.max=stages.length;stage.value=stages.indexOf(result.phase)+1;
  const url=meetBotBrief.preview(result,origin);
  const guide=url && result.presenter;
  field("presenter").hidden=!guide;
  if(guide){
    field("presenter-context").textContent=guide.fromBrief?"From the approved brief · Check these steps first · Sample data only":"Sample data only · No live actions";
    field("say").textContent=guide.say;
    field("steps").replaceChildren(...guide.steps.map(text=>{
      const li=document.createElement("li");li.textContent=text;return li;
    }));
    field("ask").textContent=guide.ask;
  }
  const revise=field("revise");
  revise.hidden=!url || !result.id;
  if(url){
    field("preview").href=url;field("preview").hidden=false;
    revise.onclick=async event=>{
      if(!event.isTrusted || revise.disabled)return;
      revise.disabled=true;
      try{
        const current=await loadBrief();
        if(current.saved?.id!==result.id || current.saved.phase!=="ready")throw Error("Check the latest version first.");
        revisionOf=result.id;
        id=await cloudJobId(owner,meeting,"revision:"+revisionOf);
        input.value=result.brief || (original?meetBotBrief.draft({brief:original}):"");
        planThrough=current.through;
        revise.hidden=true;field("presenter").hidden=true;
        input.closest("form").hidden=false;
        approve.disabled=plan.disabled=input.readOnly=false;
        approve.textContent="Approve revision";
        statusLine.textContent="Edit the scope or refresh the plan. The existing link stays available.";
        input.focus();
      }catch(error){statusLine.textContent=error.message;}
      finally{revise.disabled=false;}
    };
  }else field("preview").hidden=true;
  if(!stage.hidden){
    if(Date.now()-result.updated>60*60*1000){stage.hidden=true;statusLine.textContent=phases.uncertain;return;}
    setTimeout(async()=>{
      try{
        const record=await requestWorkspace(await requireAccount(),"/api/sales/meetings/"+encodeURIComponent(meeting));
        const delivery=record.deliveries?.findLast(j=>j.actionId===actionId);
        await show(delivery || await codexRequest(id));
      }catch{stage.hidden=true;statusLine.textContent=phases.uncertain;}
    },3500);
  }
}
plan.onclick=async event=>{
  if(!event.isTrusted || plan.disabled)return;
  if(input.value && input.dataset.edited && !confirm("Replace your changes with a new plan based on this call?"))return;
  if(mode.value && !query.value.trim()){query.focus();scope.textContent="Enter a domain or category, or choose Conversation only.";return;}
  clearPreview();
  research.replaceChildren();
  const site=mode.value?{mode:mode.value,query:query.value.trim()}:undefined;
  mode.disabled=query.disabled=approve.disabled=plan.disabled=copy.disabled=input.readOnly=true;
  scope.textContent="Reading the conversation…";
  try{
    const account=await requireAccount();
    if(accountKey(account)!==owner)throw Error("Workspace changed. Reopen this review.");
    const result=await requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meeting)+"/mvp-plan",{actionId,revisionOf,approved:true,site});
    if(result.research){
      const link=document.createElement("a");
      link.href=result.research.source;
      link.target="_blank";link.rel="noopener noreferrer";link.textContent="Check source ↗";
      research.append(result.research.notes+" ",link);
    }else if(site)research.textContent="No verified source available. The plan uses the call and any site category you entered.";
    if(result.question){scope.textContent=result.question;input.value="";planThrough=undefined;return;}
    if(!result.through || meetBotBrief.issue(result.brief,4800))throw Error("Check the scope manually before sending.");
    input.value=result.brief;planThrough=result.through;
    instant=result.instant;
    rehearse.hidden=!instant;
    delete input.dataset.edited;
    scope.textContent="Based on "+result.turns+" turns"+(result.reference?" · "+result.reference:"");
    plan.textContent="Refresh plan";
  }catch(error){scope.textContent=error.message;}
  finally{mode.disabled=query.disabled=approve.disabled=plan.disabled=copy.disabled=input.readOnly=false;}
};
input.oninput=()=>{clearPreview();input.dataset.edited="1";};
document.querySelector("form").onsubmit=async event=>{
  event.preventDefault();
  if(!event.isTrusted || event.submitter!==approve || approve.disabled)return;
  if(!input.value.trim() || input.value.length>5000){
    statusLine.textContent="Enter a build prompt of up to 5,000 characters.";
    input.focus();
    return;
  }
  const issue=meetBotBrief.issue(input.value.trim(),5000);
  if(issue){statusLine.textContent=issue;return;}
  clearPreview();
  approve.disabled=plan.disabled=true;input.readOnly=true;
  statusLine.textContent="Checking the meeting for changes…";
  try{
    const latest=await loadBrief();
    if(revisionOf && (latest.saved?.id!==revisionOf || latest.saved?.phase!=="ready" || latest.saved.brief===input.value))
      throw Error("Change the most recent brief before approving a new version.");
    if(planThrough && planThrough!==latest.through)throw Error("New conversation. Refresh the plan before approving.");
    if(actionId!==latest.actionId || original!==latest.brief)throw Error("The proposal changed. Reopen this review to check the new wording.");
    await show(await codexRequest(id,input.value,async()=>{
      const rechecked=await loadBrief();
      if(actionId!==rechecked.actionId || original!==rechecked.brief)throw Error("The proposal changed. Reopen the meeting.");
    },{account:await requireAccount(),meeting,actionId,original,revisionOf,planThrough}));
  }catch(e){statusLine.textContent=e.message;input.readOnly=false;approve.disabled=plan.disabled=false;}
};
copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(meetBotBrief.prompt(input.value));copy.textContent="Copied";}
  catch{input.select();statusLine.textContent="Press Ctrl+C to copy the selected prompt.";}
};
async function init(){
  const draft=await loadBrief();
  original=draft.brief;actionId=draft.actionId;
  id=await cloudJobId(owner,meeting,actionId);
  input.value=original ? meetBotBrief.draft({brief:original}) : "";
  input.placeholder="Describe the demo and what should work. Use fictional data.";
  input.disabled=copy.disabled=false;
  if(!original)input.focus();
  plan.disabled=!!draft.saved;
  await show(draft.saved || await codexRequest(id));
}
init().catch(e=>{statusLine.textContent=e.message;});
