// A queued write belongs to one website and username. The queue holds no access tokens.
let outboxUpdate = Promise.resolve();
let drainInFlight;
let retrySoon;
function changeOutbox(edit) {
  const task = outboxUpdate.then(async () => {
    const {outbox = [], unfinishedCalls = []} = await api.storage.local.get(["outbox", "unfinishedCalls"]);
    await api.storage.local.set(edit(outbox, unfinishedCalls));
  });
  outboxUpdate = task.catch(() => {});
  return task;
}
async function queueWrite(session, path, body) {
  const entry = {key: crypto.randomUUID(), owner: session.owner, meetingId: session.id, tabId: session.tabId, path, body};
  await changeOutbox((items, unfinishedCalls) => {
    const active = unfinishedCalls.filter(call => call.id !== session.id || call.owner !== session.owner);
    if (!path) active.push({id: session.id, owner: session.owner, tabId: session.tabId});
    const updatesCalls = !path || path === "/" + session.id + "/end";
    return {outbox: [...items, entry], unfinishedCalls: updatesCalls ? active : unfinishedCalls};
  });
  void drainOutbox();
}
async function finishInterruptedCalls() {
  // A browser restart closes capture and every call tab. End these meetings after their already queued turns.
  await changeOutbox((items, calls) => ({unfinishedCalls: [], outbox: items.concat(calls.map(call => ({
    key: crypto.randomUUID(), owner: call.owner, tabId: call.tabId, meetingId: call.id, path: "/" + call.id + "/end", body: {}
  })))}));
  return drainOutbox();
}
// Inference is independent of transcript persistence. Old replies stay in the record.
const activeCue = new Map();
async function requestLiveCue(account,item) {
  let fields;
  try {
    const result=await requestWorkspace(account,"/api/sales/meetings/"+item.meetingId+"/live-suggestion",{turnId:item.body.id});
    fields=result.suggestion ? {suggestion:result.suggestion,gptStatus:""} :
      {suggestion:null,gptStatus:result.skipped ? "" : result.warning || "No GPT suggestion returned."};
  }catch(error){
    fields={gptStatus:"Transcript saved. GPT unavailable. "+error.message};
  }
  const current=await savedAccount();
  if(activeCue.get(item.meetingId)!==item.key){
    if(current?.token===account.token && fields.suggestion?.kind==="gpt")
      await publishSync(item,{historyCue:fields.suggestion});
    return;
  }
  activeCue.delete(item.meetingId);
  if(current?.token===account.token)await publishSync(item,fields);
}

function drainOutbox() {
  if (drainInFlight) return drainInFlight;
  drainInFlight = (async () => {
    const account = await savedAccount();
    if (!account?.token && !account?.localTest) return;
    // A rejected write blocks later writes for that meeting only.
    const blocked = new Set();
    for (;;) {
      await outboxUpdate;
      const {outbox = []} = await api.storage.local.get("outbox");
      const item = outbox.find(entry => entry.owner === accountKey(account) && !blocked.has(entry.meetingId));
      if (!item || (await savedAccount())?.token !== account.token) return;
      try {
        const meeting = await requestWorkspace(account, "/api/sales/meetings" + item.path, item.body);
        await changeOutbox(items => ({outbox: items.filter(entry => entry.key !== item.key)}));
        // A failed summary must never delay or retry a saved call.
        if(item.path.endsWith("/end") && item.body?.debrief && meeting.liveGPT && meeting.turns?.length){
          void requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meeting.id)+"/debrief",{approved:true})
            .catch(()=>{}); // Pending/failed state and retry belong to the meeting record.
        }
        const isTurn=item.path.endsWith("/turns");
        const savedTurn=isTurn && Array.isArray(meeting.turns) ? meeting.turns.findLast(t=>!t.control)?.id : item.body?.id;
        if (isTurn && item.body.id?.startsWith("relay:")) {
          // Speech relay owns this reply. A late save must not hide a newer cue.
          activeCue.delete(item.meetingId);
          await publishSync(item,{syncError:"",savedTurn,action:meeting.actions?.findLast(a=>a.status==="proposed") || null});
          continue;
        }
        const cue=isTurn && meeting.suggestions?.findLast(s=>s.turnId===item.body.id && ["gpt","check"].includes(s.kind));
        const run=isTurn && meeting.liveGPT && !cue && !meeting.endedAt;
        activeCue.delete(item.meetingId);
        await publishSync(item, {suggestion:cue || null, syncError:"",...(isTurn?{savedTurn}:{}),
          gptStatus:isTurn && !meeting.liveGPT ? (account.demo?"Demo · Captions saved":"Update the workspace to enable live GPT.") : "",
          action:meeting.actions?.findLast(action=>action.status==="proposed") || null});
        if(run){
          activeCue.set(item.meetingId,item.key);
          void requestLiveCue(account,item).catch(()=>{ /* A closed tab has no overlay. */ });
        }
      } catch (error) {
        blocked.add(item.meetingId);
        await publishSync(item, {syncError: "Saving paused. Final words are queued for this workspace. " + error.message}).catch(()=>{});
        clearTimeout(retrySoon);
        retrySoon = setTimeout(drainOutbox, 5000);
      }
    }
  })().finally(() => { drainInFlight = undefined; });
  return drainInFlight;
}
