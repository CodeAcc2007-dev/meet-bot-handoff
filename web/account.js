// The launcher can silently restore the agency workspace. Every other browser
// gets a separate demo, never an anonymous session in the agency archive.
const status=document.getElementById("account-status");
const retry=document.getElementById("account-retry");
retry.onclick=()=>location.reload();

function demo(){
  const root=document.documentElement;
  let key=root.dataset.meetBotDemo || localStorage.getItem("meet-bot-demo");
  delete root.dataset.meetBotDemo;
  if(!/^[a-f0-9]{64}$/.test(key))key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
  localStorage.setItem("meet-bot-demo",key);
  globalThis.meetBotDemoHeaders={"X-Meet-Bot-Demo":key};
  document.body.dataset.auth="demo";
  document.getElementById("workspace-access-help").textContent="This browser has its own demo workspace. Create slides and animations directly from Presentation.";
  const badge=document.createElement("a");
  badge.href="#setup";badge.textContent="Demo workspace";badge.className="demo-workspace-label";
  document.querySelector(".sidebar-bottom").prepend(badge);
}

async function openWorkspace(){
  const read=()=>fetch("/api/auth/session",{cache:"no-store"});
  let response=await read();
  const root=document.documentElement;
  if(response.status===401 && root.dataset.meetBotAccess==="available" && !localStorage.getItem("meet-bot-signed-out")){
    await new Promise(resolve=>{
      const timer=setTimeout(resolve,18000);
      document.addEventListener("meet-bot:resumed",()=>{clearTimeout(timer);resolve();},{once:true});
      document.dispatchEvent(new Event("meet-bot:resume"));
    });
    if(root.dataset.meetBotAccess==="resumed")response=await read();
  }
  if(response.status===401)demo();
  else{
    if(!response.ok)throw Error();
    const session=await response.json();
    if(!session.hosted && !session.local)throw Error();
    if(session.localTest)document.getElementById("workspace-access-help").textContent="Keep the local workspace running during the call.";
    document.body.dataset.auth=session.hosted || session.localTest?"signed-in":"legacy";
  }
  await import("/app.js");
}
try{await openWorkspace();}
catch{
  document.body.dataset.auth="checking";
  status.textContent="The workspace is unavailable. Check the connection and try again.";
  retry.hidden=false;
}
