if (typeof importScripts === "function") importScripts("workspace.js", "outbox.js", "build-brief.js");

const offscreenUrl = api.runtime.getURL("offscreen.html");
const companionUrl = api.runtime.getURL("companion.html");
const optionsUrl = api.runtime.getURL("options.html");
const idleState = {phase: "idle", turn: "", interim: "", message: ""};
let starting;
let captionChanges = Promise.resolve();

function changeCaptions(change) {
  const current = captionChanges.then(change);
  captionChanges = current.catch(() => {});
  return current;
}
async function captionSession() {
  return (await api.storage.session.get("captions")).captions;
}
async function hasOffscreen() {
  if (browserMode !== "audio") return false;
  return (await api.runtime.getContexts({contextTypes:["OFFSCREEN_DOCUMENT"], documentUrls:[offscreenUrl]})).length > 0;
}
function audio(type, tabId, fields = {}) {
  return api.runtime.sendMessage({target:"meet-bot:audio", type, tabId, ...fields});
}
function fixture(url, account) {
  return account?.origin === url.origin && url.pathname === "/fixture";
}
function supported(value, account) {
  try {
    const url = new URL(value);
    return url.origin === "https://meet.google.com" || fixture(url, account);
  } catch { return false; }
}
function relay(tabId, state) {
  const label = {connecting:"…", live:"ON", error:"!"}[state.phase] || "";
  void api.action.setBadgeText({tabId,text:label}).catch(() => {});
  void api.tabs.sendMessage(tabId, {type:"meet-bot:transcription-state",state}).catch(() => {});
  // Extension documents receive runtime messages, while inline overlays receive tab messages.
  const key = "companion-for-tab-" + tabId;
  void api.storage.session.get(key).then(stored => {
    if (stored[key] !== undefined) return api.runtime.sendMessage({type:"meet-bot:transcription-state",tabId,state});
  }).catch(() => {});
}
async function publishSync(item, fields) {
  if (browserMode === "audio" && (await captionSession())?.id!==item.meetingId) {
    if (await hasOffscreen()) await audio("saved", item.tabId, {meetingId:item.meetingId, fields}).catch(() => {});
  } else {
    await changeCaptions(async () => {
      const session = await captionSession();
      if (session?.id !== item.meetingId) return;
      // Saving and GPT can finish after someone else has started speaking.
      if(item.body.id!==session.state.latest && !fields.syncError){
        const historyCue=fields.historyCue || fields.suggestion;
        if(historyCue?.kind==="gpt")relay(session.tabId,{...session.state,historyCue});
        return;
      }
      if(fields.gptStatus!==undefined)clearTimeout(captionTimeout);
      Object.assign(session.state, fields);
      await api.storage.session.set({captions:session});
      relay(session.tabId, session.state);
    });
  }
}
async function openReview(account,meeting,action) {
  if(!account?.token && !account?.localTest)return api.runtime.openOptionsPage();
  if(!/^[\w.:-]{1,128}$/.test(meeting) || (action && !/^[\w.:-]{1,128}$/.test(action)))throw Error("Open a saved meeting first.");
  const params=new URLSearchParams({meeting});
  if(action)params.set("action",action);
  await api.windows.create({type:"popup",width:540,height:690,url:api.runtime.getURL("cloud.html")+"?"+params});
}
async function openPanel(tab) {
  const account = await connectForTesting();
  if (tab.url && account?.origin) {
    const current=new URL(tab.url);
    const record=current.hash.match(/^#record\/([^/]+)/);
    if(current.origin===account.origin && record)return openReview(account,decodeURIComponent(record[1]));
  }
  if (!Number.isInteger(tab.id) || !supported(tab.url, account)) return api.runtime.openOptionsPage();
  await api.scripting.executeScript({target:{tabId:tab.id}, files:["island-style.js","build-brief.js","content.js"]});
  await api.tabs.sendMessage(tab.id, {type:"meet-bot:toolbar"});
}
async function openCompanion(tab, setup) {
  const url = companionUrl + "?call=" + tab.id;
  const existing = (await api.tabs.query({})).find(t => t.url === url);
  if (existing) return api.windows.update(existing.windowId, {focused:true});
  const popup = await api.windows.create({url,type:"popup",width:430,height:setup ? 700 : 345});
  await api.storage.session.set({["companion-" + popup.id]:tab.id, ["companion-for-tab-" + tab.id]:popup.id});
}
// Optional fast path for group captions. Save turns through the durable outbox
// regardless of transport. Only fall back to HTTP before assigning a relay ID.
let channel;
let captionTimeout;
function expectCaption(session,id){
  clearTimeout(captionTimeout);
  captionTimeout=setTimeout(()=>{
    void publishSync({meetingId:session.id,tabId:session.tabId,body:{id}},
      {gptStatus:"GPT reply unconfirmed. Check the transcript."});
  },20000);
}
function closeChannel(id){
  const current=channel;
  if(current?.id!==id)return;
  channel=undefined;
  clearInterval(current.ping);
  clearTimeout(current.renew);
  const socket=current.socket;
  if(socket?.readyState===WebSocket.OPEN)socket.send(JSON.stringify({type:"finish"}));
  else socket?.close();
}
async function openChannel(session,account){
  if(!session.roster || channel || (!account?.token && !account?.localTest) || accountKey(account)!==session.owner)return;
  const current=channel={id:session.id};
  try{
    const {ticket,captionRelay}=await requestWorkspace(account,"/api/auth/ws-ticket",{});
    if(channel!==current || !ticket || !captionRelay)return;
    const url=new URL("/api/transcription",account.origin);
    url.protocol=account.origin.startsWith("https:")?"wss:":"ws:";
    url.search=new URLSearchParams({ticket,mode:"captions",live:session.id});
    const socket=current.socket=new WebSocket(url);
    const send=packet=>socket.send(JSON.stringify(packet));
    socket.onmessage=({data})=>{
      let event;
      try{event=JSON.parse(data);}catch{return;}
      if(event?.type==="ready" && /^relay:[a-f0-9-]{36}:$/.test(event.prefix)){
        current.prefix=event.prefix;
        current.ping=setInterval(()=>{if(socket.readyState===WebSocket.OPEN)send({type:"ping"});},20000);
        current.renew=setTimeout(()=>{
          if(channel!==current)return;
          closeChannel(session.id);
          void openChannel(session,account);
        },240000);
      }
      if(event?.type==="cue" && event.turnId?.startsWith(current.prefix)){
        const fields=event.saveError?{gptStatus:event.saveError}:
          {suggestion:event.suggestion || null,gptStatus:event.warning || ""};
        void publishSync({meetingId:session.id,tabId:session.tabId,body:{id:event.turnId}},fields);
      }
    };
    socket.onclose=()=>{
      clearInterval(current.ping);clearTimeout(current.renew);
      if(channel===current)channel=undefined;
    };
  }catch{if(channel===current)channel=undefined;}
}
function liveChannel(session){
  if(!session.roster || channel?.id!==session.id || !channel.prefix || channel.socket.readyState!==WebSocket.OPEN)return;
  return channel;
}

function captionName(value){
  return value.normalize("NFC").trim().replace(/\s+/g," ").toLowerCase();
}
function callRoster(group){
  const roster=[["you","agency"]];
  for(const side of ["agency","client"]){
    if(typeof group?.[side]!=="string" || group[side].length>600)throw Error("Check the group names.");
    for(const name of group[side].split(",").map(captionName).filter(Boolean)){
      if(name==="you" && side==="agency")continue;
      if(name.length>65 || ["meet participant","speaker"].includes(name) || roster.some(([n])=>n===name))
        throw Error("Use unique Meet names. Leave shared or uncertain names out.");
      roster.push([name,side]);
    }
  }
  if(!roster.some(([,side])=>side==="client"))throw Error("Enter at least one client’s Meet name.");
  return roster;
}
async function startCall(tabId, includeMic, group, useCaptions, headphones) {
  if (starting) throw new Error("A call is already starting.");
  const attempt = {tabId, cancelled:false};
  starting = attempt;
  try {
    const account = await requireAccount();
    const tab = await api.tabs.get(tabId);
    if (!supported(tab.url, account)) throw new Error("Open Google Meet before starting a call.");
    const session = {id:crypto.randomUUID(), owner:accountKey(account), tabId,
      title:fixture(new URL(tab.url), account) ? "Purchase approvals · sample call" : ("Sales call · " + new URL(tab.url).pathname.slice(1)).slice(0,140)};
    if (await captionSession()) throw new Error("Stop the current caption session before starting another.");
    if (browserMode === "captions" || useCaptions || group || account.demo) {
      if(await hasOffscreen() && (await audio("active",tabId))?.running)throw Error("Stop the current audio session first.");
      if(group)session.roster=callRoster(group);
      session.state = {...idleState, phase:"live", captions:true, groupCall:Boolean(group), meetingId:session.id, health:"Turn on captions in Meet. Waiting for the first words…"};
      await api.scripting.executeScript({target:{tabId},files:["captions.js"]});
      if (attempt.cancelled) throw new Error("The call tab changed.");
      await api.storage.session.set({captions:session});
      try {
        await queueWrite(session,"",{id:session.id,title:session.title,liveGPT:true,demoConsent:!!account.demo,groupCall:Boolean(group)});
        if(group && !account.demo)void openChannel(session,account);
        const response = await api.tabs.sendMessage(tabId,{type:"meet-bot:captions-start",id:session.id,group:Boolean(group)});
        if (!response?.started) throw new Error("Could not start the captions reader. Reload the call tab.");
      } catch(error) {
        await finishCaptions(tabId);
        throw error;
      }
      const current = await status(tabId);
      relay(tabId,current);
      return current;
    }
    if (!await hasOffscreen()) {
      await api.offscreen.createDocument({url:"offscreen.html",reasons:["USER_MEDIA"],
        justification:"Stream the selected call tab and preserve its audio playback."});
    }
    const active = await audio("active", tabId);
    if (active?.running) throw new Error("Stop the current audio session before starting another.");
    const {ticket} = await requestWorkspace(account,"/api/auth/ws-ticket",{});
    if (!ticket) throw new Error("The workspace did not authorize transcription.");
    const streamId = await api.tabCapture.getMediaStreamId({targetTabId:tabId});
    if (attempt.cancelled) throw new Error("The call tab changed.");
    const url = new URL("/api/transcription", account.origin);
    url.protocol = url.protocol === "https:" ? "wss:" : "ws:";
    url.searchParams.set("ticket", ticket);
    const result=await audio("start", tabId, {session,streamId,includeMic,language:"hi",headphones,relayUrl:url.href});
    if(result?.needMicPermission) await api.windows.create({type:"popup",width:475,height:470,url:api.runtime.getURL("microphone.html")});
    return result;
  } finally { starting = undefined; }
}
async function finishCaptions(tabId) {
  return changeCaptions(async () => {
    const session = await captionSession();
    if (session?.tabId !== tabId) return;
    closeChannel(session.id);
    clearTimeout(captionTimeout);
    await queueWrite(session,"/" + session.id + "/end",{debrief:true});
    await api.storage.session.remove("captions");
    relay(tabId,{...idleState,meetingId:session.id});
  });
}
async function stopCall(tabId, graceful) {
  if (starting?.tabId === tabId) starting.cancelled = true;
  if (browserMode === "audio" && !(await captionSession())) {
    if (await hasOffscreen()) return audio(graceful ? "finish" : "stop",tabId);
    return;
  }
  if ((await captionSession())?.tabId !== tabId) return;
  if (graceful) {
    const reply = await api.tabs.sendMessage(tabId,{type:"meet-bot:captions-stop"});
    if (!reply?.stopped) throw new Error(reply?.error || "Could not save the last caption. Try stopping again.");
  }
  return finishCaptions(tabId);
}
async function status(tabId) {
  const session = await captionSession();
  if (!session && browserMode === "audio") return await hasOffscreen() ? audio("status",tabId) : idleState;
  return session?.tabId === tabId ? session.state : idleState;
}
async function captionTurn(message, tabId) {
  return changeCaptions(async () => {
    const session = await captionSession();
    if (session?.tabId !== tabId || session.id !== message.id) throw new Error("The caption session has ended.");
    if(message.speaking===true){
      if(!channel)void openChannel(session,await savedAccount());
      liveChannel(session)?.socket.send(JSON.stringify({type:"speaking"}));
      return {ok:true};
    }
    if (message.health !== undefined) {
      if (typeof message.health !== "string") return;
      session.state.health = message.health.slice(0,200);
    } else {
      const text = message.text?.trim();
      if (!text || text.length > 8000 || !/^[0-9a-f-]{36}$/.test(message.turnId) ||
        !Number.isFinite(message.start) || message.start < 0) throw new Error("Invalid caption.");
      const speaker=String(message.speaker || "Meet participant").slice(0,100);
      const side=session.roster && (message.ambiguous ? "unknown" :
        session.roster.find(([name])=>name===captionName(speaker))?.[1] || "unknown");
      const stream=liveChannel(session);
      const id=(stream?.prefix||"")+message.turnId;
      if(session.state.latest===id)return {ok:true};
      const turn={id,text,start:message.start,speaker,side,ambiguous:message.ambiguous===true,overlap:message.overlap===true};
      await queueWrite(session,"/" + session.id + "/turns",turn);
      const label=side && ({agency:"Our team",client:"Client",unknown:"Unassigned"})[side];
      Object.assign(session.state,{turn:text,latest:id,speaker:label?speaker+" · "+label:speaker,
        interim:"",suggestion:null,gptStatus:"",health:side==="unknown"?"Unassigned speaker. Check the caption name.":""});
      if(stream){
        try{
          if(stream.socket.readyState!==WebSocket.OPEN)throw Error();
          stream.socket.send(JSON.stringify({type:"caption",...turn}));
          expectCaption(session,id);
        }catch{session.state.gptStatus="Caption queued. GPT delivery unconfirmed.";}
      }
    }
    await api.storage.session.set({captions:session});
    relay(tabId,session.state);
    return {ok:true};
  });
}
async function liveBuild(message,tabId,account) {
  const {meetingId,actionId,operation,brief,original}=message;
  const live=await status(tabId);
  if((!account?.token && !account?.localTest) || live?.phase!=="live" || live.meetingId!==meetingId || typeof actionId!=="string")
    throw Error("This call has ended. Check the saved record.");
  const {revisionOf}=message;
  if(revisionOf!==undefined && !/^[a-f0-9]{48}$/.test(revisionOf))throw Error("Check the previous version.");
  const job=await cloudJobId(accountKey(account),meetingId,revisionOf?"revision:"+revisionOf:actionId);
  if(operation==="rehearse"){
    if(live.savedTurn!==message.through || live.syncError)throw Error("Refresh the plan before previewing.");
    await openRehearsal(message.spec);
    return {ok:true};
  }
  if(operation==="plan"){
    if(message.approved!==true)throw Error("Approve conversation planning first.");
    const {outbox=[]}=await api.storage.local.get("outbox");
    if(outbox.some(item=>item.meetingId===meetingId))throw Error("Wait for transcript sync before planning.");
    return requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meetingId)+"/mvp-plan",{actionId,revisionOf,approved:true});
  }
  if(operation==="status"){
    const record=await requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meetingId));
    return record.deliveries?.findLast(j=>j.actionId===actionId) || {phase:"idle"};
  }
  if(operation!=="approve" || message.approved!==true || typeof brief!=="string" || meetBotBrief.issue(brief,message.planThrough ? 4800 : 450))
    throw Error("Check the brief before approving.");
  const check=async()=>{
    const current=await status(tabId);
    const {outbox=[]}=await api.storage.local.get("outbox");
    if(current?.phase!=="live" || current.meetingId!==meetingId || (current.action?.id??"")!==actionId ||
      (current.action?.brief??"")!==original || current.syncError || outbox.some(item=>item.meetingId===meetingId) ||
      (await savedAccount())?.token!==account.token) throw Error("Call changed or still syncing. Check the latest brief.");
    const record=await requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meetingId));
    const proposal=record.actions.findLast(item=>item.status==="proposed");
    if(revisionOf){
      const last=record.deliveries?.findLast(j=>j.actionId===actionId);
      if(last?.id!==revisionOf || last.phase!=="ready" || last.brief===brief)
        throw Error("Update the most recent brief before approving the next version.");
    }
    if(message.planThrough!==undefined && record.turns.findLast(t=>!t.control)?.id!==message.planThrough)
      throw Error("The conversation changed. Refresh the plan before approval.");
    if(record.id!==meetingId || record.endedAt || (proposal?.id??"")!==actionId || (proposal?.brief??"")!==original)
      throw Error("Proposal changed or withdrawn. Check the meeting record.");
  };
  await check();
  return codexRequest(job,brief,check,{account,meeting:meetingId,actionId,original,revisionOf,planThrough:message.planThrough});
}

async function studioRequest(message,sender) {
  const account=await requireAccount();
  const url=new URL(sender.url);
  const call=url.hash==="#presentation"?"presentation":url.hash.match(/^#slides\/([\w.:%-]+)$/)?.[1];
  if(sender.frameId!==0 || url.origin!==agency || account.origin!==agency || !call || localPitch)
    throw Error("Open the presentation on the linked workspace.");
  return cloudFilm(account,decodeURIComponent(call),message.ticket,message.brief);
}

// The desktop launcher submits exactly one approved job. A poll cannot start a
// task. The short-lived video grant travels only between trusted components.
async function cloudFilm(account,meetingId,ticket,brief){
  if(account.demo || account.origin!==agency)throw Error("Open the agency workspace with the connected extension on your Codex device.");
  if(typeof ticket!=="string" || !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(ticket))throw Error("Invalid animation ticket.");
  const id=await cloudJobId(accountKey(account),meetingId,"film-"+ticket);
  const send=async payload=>{
    let result;
    try{result=await api.runtime.sendNativeMessage("com.alphacode.meetbot_cloud",payload);}
    catch{throw Error("Codex launcher unavailable. Check your desktop app and recent chats before retrying.");}
    if(result.error)throw Error(result.error);
    return result;
  };
  let result=await send({type:"status",id});
  if(result.studioVersion!==2 || result.deliveryOrigin!==agency)throw Error("Update the Codex launcher for this workspace.");
  if(result.phase==="idle"){
    if(brief?.kind!=="motion" || brief.approved!==true || typeof brief.request!=="string" ||
        !brief.request.trim() || brief.request.length>600 || typeof (brief.facts??"")!=="string" || brief.facts?.length>1500)
      throw Error("Review the animation brief first.");
    const {pathname,token}=await requestWorkspace(account,"/api/studio/film-upload",{});
    result=await send({type:"start",id,approved:true,film:{
      request:brief.request,facts:brief.facts??"",origin:agency,pathname,token
    }});
  }
  if(result.phase==="finished" && /^\/films\/[a-f0-9]{48}\.mp4$/.test(result.draft?.film?.video))return result.draft;
  if(!["starting","submitted","running","rendering","publishing"].includes(result.phase))
    throw Error(({render:"The custom animation could not be rendered.",publish:"Video upload failed. Check private storage.",output:"Codex did not return complete animation code."})[result.reason]??"Cloud generation unconfirmed. Check Codex before retrying.");
  return {ticket,rendering:result.phase==="rendering",publishing:result.phase==="publishing"};
}

async function liveStudio(message,tabId,account){
  const {meetingId,operation}=message;
  const live=await status(tabId);
  if(!account || live?.phase!=="live" || !meetingId || live.meetingId!==meetingId)
    throw Error("This call ended. Open the saved presentation to edit it.");
  const path="/api/sales/meetings/"+encodeURIComponent(meetingId)+"/studio";
  if(operation==="art"){
    if(typeof message.file!=="string" || !/^(?:image[2356]?\.jpeg|image[24]\.png|vivid\.jpeg|adoption\.jpeg)$/.test(message.file))throw Error("Unknown artwork.");
    const response=await fetch(account.origin+"/api/pitch/"+message.file,{redirect:"error",credentials:"omit"});
    if(!response.ok)throw Error("Artwork unavailable.");
    const bytes=new Uint8Array(await response.arrayBuffer());
    let binary="";
    for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
    return {data:"data:image/"+(message.file.endsWith("png")?"png":"jpeg")+";base64,"+btoa(binary)};
  }
  if(operation==="movie"){
    const {path:movie,offset}=message;
    if(typeof movie!=="string" || !/^\/films\/[a-f0-9]{48}\.mp4$/.test(movie) ||
        !Number.isSafeInteger(offset) || offset<0 || offset>=64000000)throw Error("Check the film address.");
    const r=await fetch(account.origin+movie,{redirect:"error",credentials:"omit",headers:{Range:"bytes="+offset+"-"+(offset+1048575)}});
    const range=/^bytes (\d+)-(\d+)\/(\d+)$/.exec(r.headers.get("content-range"));
    if(r.status!==206 || !range || Number(range[1])!==offset || Number(range[2])>=offset+1048576 ||
      !r.headers.get("content-type")?.startsWith("video/mp4"))throw Error("Cannot load the film preview.");
    const bytes=new Uint8Array(await r.arrayBuffer());
    let binary="";
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return {base64:btoa(binary),total:Number(range[3])};
  }
  if(operation==="context")return requestWorkspace(account,path);
  if(operation==="generate"){
    const brief=message.brief;
    if(!localPitch && (brief?.kind==="motion" || brief?.ticket))
      return brief.ticket?cloudFilm(account,meetingId,brief.ticket):cloudFilm(account,meetingId,crypto.randomUUID(),brief);
    return requestWorkspace(account,"/api/studio/generate",brief);
  }
  if(operation!=="append")throw Error("Unknown studio request.");
  const result=await requestWorkspace(account,path,message.slide);
  // A sleeping presenter may miss the notification. Its regular refresh
  // and visibility handler still recover from the persisted meeting deck.
  void api.tabs.query({url:new URL(account.origin).origin+"/*"}).then(tabs=>{
    for(const tab of tabs){
      if(tab.url===account.origin+"/#slides/"+encodeURIComponent(meetingId))
        void api.tabs.sendMessage(tab.id,{type:"meet-bot:deck-changed"}).catch(()=>{});
    }
  }).catch(()=>{});
  return result;
}

async function handle(message, sender) {
  if (sender.id !== api.runtime.id) return;
  if (message.type==="meet-bot:studio")return studioRequest(message,sender);
  if (message.type==="meet-bot:web-session" && sender.frameId===0 && sender.url && new URL(sender.url).origin===agency){
    const session=await deviceSession("test-web");
    if(session?.token || session?.unavailable)return session;
    const account=await connectForTesting();
    return account?.demo?{demo:account.token}:{};
  }
  if(sender.url===optionsUrl && message.type==="meet-bot:account")return publicAccount(await connectForTesting());
  if (sender.url === offscreenUrl && browserMode === "audio") {
    if (message.type === "meet-bot:renew") {
      const account = await requireAccount();
      if (accountKey(account) !== message.owner) throw Error("Workspace changed.");
      return requestWorkspace(account,"/api/auth/ws-ticket",{});
    }
    if (message.type === "meet-bot:audio-state") return relay(message.tabId,message.state);
    if (message.type === "meet-bot:queue") {
      await queueWrite(message.session,message.path,message.body);
      return {ok:true};
    }
    return;
  }
  if (sender.frameId !== 0 || !Number.isInteger(sender.tab?.id)) return;
  const companion = sender.url?.split("?")[0] === companionUrl;
  const account = await savedAccount();
  if (!companion && !supported(sender.url,account)) return;
  const tabId = companion ? Number(new URL(sender.url).searchParams.get("call")) : sender.tab.id;
  if (message.type === "meet-bot:account") return publicAccount(account);
  if (message.type === "meet-bot:cloud" || message.type==="meet-bot:creative") {
    // Only the real Meet tab or its registered extension companion may launch a build.
    if(companion){
      const key="companion-"+sender.tab.windowId;
      if((await api.storage.session.get(key))[key]!==tabId)throw Error("Reopen the companion from your call.");
    }else if(new URL(sender.url).origin!=="https://meet.google.com"){
      throw Error("Use the separate Meet Bot window to approve builds on sample calls.");
    }
    if(message.type==="meet-bot:creative")return liveStudio(message,tabId,account);
    return liveBuild(message,tabId,account);
  }
  if(message.type==="meet-bot:history"){
    if(companion && (await api.storage.session.get("companion-"+sender.tab.windowId))["companion-"+sender.tab.windowId]!==tabId)return;
    const live=await status(tabId);
    if(!live?.meetingId || live.phase!=="live" || live.meetingId!==message.meetingId)return;
    const record=await requestWorkspace(await requireAccount(),"/api/sales/meetings/"+encodeURIComponent(live.meetingId));
    const names=new Map(record.turns.map(t=>[t.id,t.speaker]));
    return {items:record.suggestions.filter(s=>s.kind==="gpt" || s.kind==="lookup").map(cue=>({
      cue:cue.kind==="lookup"?{...cue,kind:cue.source?"answer":"follow_up",evidence:cue.source?[cue.source]:[]}:cue,
      speaker:cue.kind==="gpt"?names.get(cue.turnId):undefined
    }))};
  }
  if (message.type === "meet-bot:open-account") { await api.runtime.openOptionsPage(); return {}; }
  if (message.type === "meet-bot:workspace") { await api.tabs.create({url:(await requireAccount()).origin}); return {}; }
  if (message.type === "meet-bot:detach" && !companion) { await openCompanion(sender.tab, message.setup === true); return {}; }
  if (message.type === "meet-bot:caption" && !companion) return captionTurn(message,tabId);
  if (message.type === "meet-bot:transcription") {
    if (message.action === "status") return status(tabId);
    if (message.action === "start") return startCall(tabId,message.includeMic === true,message.group,message.useCaptions===true,message.headphones===true);
    if (message.action === "stop") { await stopCall(tabId,true); return {}; }
  }
  if (message.type === "meet-bot:suggest") {
    if (typeof message.question !== "string" || !message.question.trim() || message.question.length > 500) throw new Error("Enter a question of 500 characters or fewer.");
    const live=message.meetingId && await status(tabId);
    const meetingId=live?.phase==="live" && live.meetingId===message.meetingId?live.meetingId:undefined;
    const result = await requestWorkspace(await requireAccount(),"/api/suggestions",{question:message.question,approved:true,mode:message.mode??"agency",meetingId});
    if (!Array.isArray(result.evidence) || typeof result.text !== "string") throw new Error("The workspace returned an unreadable suggestion.");
    return {result};
  }

}
api.runtime.onMessage.addListener((message,sender,reply) => {
  if (message?.target === "meet-bot:audio" || !message?.type?.startsWith("meet-bot:") ||
    ["meet-bot:transcription-state","meet-bot:account-changed"].includes(message.type)) return false;
  handle(message,sender).then(value => reply(value ?? {}), error => reply({error:error.message || "The workspace is unavailable."}));
  return true;
});
api.runtime.onStartup.addListener(() => { void finishInterruptedCalls(); });
api.action.onClicked.addListener(tab => { void openPanel(tab).catch(() => api.runtime.openOptionsPage()); });
api.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status==="loading" || (change.url && (!supported(change.url,null) || /^https:\/\/meet\.google\.com\/(?:[?#]|$)/.test(change.url))))
    void stopCall(tabId,browserMode==="audio").catch(()=>finishCaptions(tabId));
});
api.tabs.onRemoved.addListener(tabId => {void stopCall(tabId,browserMode==="audio").catch(() => finishCaptions(tabId));});
api.windows.onRemoved.addListener(async windowId => {
  const key = "companion-" + windowId;
  const tabId = (await api.storage.session.get(key))[key];
  if (!Number.isInteger(tabId)) return;
  await api.storage.session.remove([key,"companion-for-tab-" + tabId]);
  await stopCall(tabId,true).catch(() => stopCall(tabId,false));
});
api.alarms.onAlarm.addListener(alarm => {if (alarm.name === "sync-meetings") void drainOutbox();});
void api.alarms.create("sync-meetings",{periodInMinutes:1});
void api.storage.local.setAccessLevel?.({accessLevel:"TRUSTED_CONTEXTS"});
void drainOutbox();
