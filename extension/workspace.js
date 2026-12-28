// Only extension-owned pages can obtain a token. Content scripts receive the public account fields.
const api = globalThis.browser || globalThis.chrome;
const agency="https://workspace.example.invalid";
async function deviceSession(type){
  if(agency.endsWith(".invalid"))return;
  try{
    const result=await api.runtime.sendNativeMessage("com.alphacode.meetbot_cloud",{type,origin:agency});
    if(result?.paired && result.unavailable)return result;
    if(/^[\w-]{43}$/.test(result?.token) && typeof result.username==="string")return result;
  }catch{ /* No launcher on this computer. */ }
}

let connecting;
async function connectForTesting(expired){
  const existing=await savedAccount();
  const disconnected=(await api.storage.local.get("signedOut")).signedOut;
  if(existing?.localTest || (existing?.origin && existing.origin!==agency) ||
     (existing?.token && existing.token!==expired) || (expired && disconnected))return existing;
  if(connecting)return connecting;
  connecting=(async()=>{
    const session=disconnected?undefined:await deviceSession("test-extension");
    if(!session?.token && !expired && !existing?.token && !agency.endsWith(".invalid")){
      // A demo never inherits the queue or credentials of a previous account.
      const token=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
      const demo={origin:agency,username:"demo-"+token.slice(0,12),demo:true,token};
      if((await savedAccount())?.token)return savedAccount();
      await api.storage.local.set({account:demo});
      return demo;
    }
    if(!session?.token || (existing?.username && existing.username!==session.username))return existing;
    const account={origin:agency,username:session.username,token:session.token,paired:!!session.paired};
    // Legacy launchers return a cached ticket. Check it before claiming access.
    if(!session.paired){
      const current=await requestWorkspace(account,"/api/auth/session",undefined,false).catch(()=>null);
      if(current?.username!==session.username)return existing;
    }
    const latest=await savedAccount();
    if(latest?.token!==existing?.token || latest?.origin!==existing?.origin || latest?.username!==existing?.username ||
       (await api.storage.local.get("signedOut")).signedOut)return latest;
    await api.storage.local.set({account});
    return account;
  })();
  try{return await connecting;}finally{connecting=undefined;}
}

const browserMode = api.tabCapture && api.offscreen ? "audio" : "captions";
// The private build ignores stored accounts, including a previous hosted login.
const localPitch="https://workspace.example.invalid"==="http://127.0.0.1:4174";
async function savedAccount() {
  if(localPitch)return {origin:"http://127.0.0.1:4174",username:"alphacode",localTest:true};
  const {account} = await api.storage.local.get("account");
  return account;
}
function publicAccount(account) {
  return {demo:!!account?.demo, paired:!!account?.paired, signedIn: Boolean(account?.token || account?.localTest), localTest:!!account?.localTest, username: account?.username || "", origin: account?.origin || "", mode: account?.demo?"captions":browserMode};
}
async function requireAccount() {
  const account = await savedAccount();
  if (!account?.token && !account?.localTest) throw new Error("Reopen Meet Bot to connect the workspace.");
  return account;
}
function accountKey(account) {
  return JSON.stringify([account.origin, account.username]);
}
async function requestWorkspace(account, path, body, renew=true) {
  const response = await fetch(account.origin + path, {
    method: body === undefined ? "GET" : "POST", credentials: "omit", cache: "no-store", redirect: "error",
    headers: {...(body === undefined ? {} : {"Content-Type": "application/json"}),
      ...(localPitch && account.localTest ? {"X-Meet-Bot-Local":"extension"} : {}),
      ...(account.demo ? {"X-Meet-Bot-Demo":account.token} : account.token ? {Authorization: "Bearer " + account.token} : {})},
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(path==="/api/suggestions" && body?.mode==="web"?26000:path==="/api/studio/generate" || path.endsWith("/mvp-plan") || path.endsWith("/debrief") ? 240000 : path.endsWith("/live-suggestion") || path==="/api/suggestions" ? 24000 : 18000)
  });
  const data = await response.json().catch(() => null);
  if (response.status === 401 && account.token) {
    // The server rejected the session before dispatch. Retry only this 401,
    // once, with the same workspace owner. Never retry ambiguous submissions.
    if(renew && path!=="/api/auth/logout" && account.origin===agency && !localPitch){
      const fresh=await connectForTesting(account.token);
      if(fresh?.token && fresh.token!==account.token && accountKey(fresh)===accountKey(account)){
        Object.assign(account,fresh);
        return requestWorkspace(account,path,body,false);
      }
    }
    const current = await savedAccount();
    if (current?.token === account.token) {
      await api.storage.local.set({account: {...account, token: ""}});
      void notifyAccounts();
    }
    throw new Error("Reopen Meet Bot to resume syncing.");
  }
  if (!response.ok || !data) throw new Error(data?.error || "The workspace could not complete this request.");
  return data;
}
async function notifyAccounts() {
  const account = await savedAccount();
  for (const tab of await api.tabs.query({})) {
    if (tab.id != null && supported(tab.url, account)) void api.tabs.sendMessage(tab.id, {type: "meet-bot:account-changed"}).catch(() => {});
  }
}

async function cloudJobId(owner,meeting,action) {
  const raw=new TextEncoder().encode(JSON.stringify([owner,meeting,action]));
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",raw)),n=>n.toString(16).padStart(2,"0")).join("");
}

async function codexRequest(id,prompt,revalidate,info) {
  const send = async payload => {
    let result;
    try { result=await api.runtime.sendNativeMessage("com.alphacode.meetbot_cloud",payload); }
    catch {
      throw Error(payload.type==="start" ? "Submission unconfirmed. Check your cloud chats before retrying."
        : "Codex launcher unavailable. Check the Linux launcher and your ChatGPT login.");
    }
    if(result?.error)throw Error(result.error);
    if(!Object.hasOwn(meetBotBrief.phases,result?.phase))
      throw Error("Unknown build status. Check Codex Cloud.");
    return result;
  };
  const result=await send({type:"status",id});
  if (!result.paired) throw Error("Update the Meet Bot launcher to verify your ChatGPT account.");
  if (prompt===undefined || result.phase!=="idle") return result;
  const {account,meeting,actionId,original}=info;
  if((localPitch && account.localTest ? result.localDeliveryOrigin : result.deliveryOrigin)!==account.origin)throw Error("Update the Codex launcher for this workspace before publishing.");
  await revalidate();
  const {job,key}=await requestWorkspace(account,"/api/sales/meetings/"+encodeURIComponent(meeting)+"/deliveries",
    {actionId,original,brief:prompt,revisionOf:info.revisionOf,planThrough:info.planThrough,approved:true,publicPreview:true});
  return send({type:"start",id,prompt:meetBotBrief.prompt(prompt,result.presenterNotes===true),approved:true,delivery:{origin:account.origin,id:job.id,key}});
}

// Hand off only the fictional specification. A single-use key keeps both
// meeting data and sample content out of the tab URL and browser history.
async function openRehearsal(spec){
  if(!spec?.showcase || !["website","automation"].includes(spec.kind))throw Error("Refresh this plan first.");
  const key="rehearsal-"+crypto.randomUUID();
  await api.storage.session.set({[key]:spec});
  try{await api.tabs.create({url:api.runtime.getURL("rehearsal.html")+"#"+key});}
  catch(error){await api.storage.session.remove(key);throw error;}
}
