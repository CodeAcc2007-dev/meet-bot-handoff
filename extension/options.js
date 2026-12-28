const api=globalThis.browser || globalThis.chrome;
const message=document.getElementById("status");
const workspace=new URL(document.getElementById("website").href);
if(workspace.origin==="http://127.0.0.1:4174"){
  document.title="Meet Bot · Local test";
  document.querySelector("h1").textContent="Ready for a test call";
  message.textContent="Keep the local workspace running.";
}else if(workspace.hostname==="workspace.example.invalid"){
  document.getElementById("connected").hidden=true;
  document.querySelector("h1").textContent="Choose a workspace";
  message.textContent="This package has no workspace address. Use the local build or download the extension from Setup in your workspace.";
}else api.runtime.sendMessage({type:"meet-bot:account"}).then(account=>{
  if(account?.demo)message.textContent="Demo workspace · Enable captions in Meet before starting.";
}).catch(()=>{message.textContent="Reopen the workspace to reconnect.";});
