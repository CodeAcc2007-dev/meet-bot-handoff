// Only runs on the agency website. Never pass credentials through page events or URLs.
(() => {
  const api=globalThis.browser || globalThis.chrome;
  const root=document.documentElement;
  if(!root || window!==window.top || location.origin!=="https://workspace.example.invalid")return;
  api.runtime.onMessage.addListener(message=>{
    if(message.type==="meet-bot:deck-changed")document.dispatchEvent(new Event("meet-bot:deck-changed"));
  });
  root.dataset.meetBotAccess="available";
  document.addEventListener("meet-bot:resume",async()=>{
    let ok=false,paired=false;
    try {
      const session=await api.runtime.sendMessage({type:"meet-bot:web-session"});
      paired=!!session?.paired;
      if(/^[a-f0-9]{64}$/.test(session?.demo))root.dataset.meetBotDemo=session.demo;
      if(session?.token){
        const response=await fetch(location.origin+"/api/auth/restore",{
          method:"POST",headers:{"Content-Type":"application/json"},redirect:"error",credentials:"same-origin",
          body:JSON.stringify({token:session.token})});
        ok=response.ok;
      }
    }finally{
      root.dataset.meetBotAccess=ok?"resumed":paired?"retry":"unavailable";
      document.dispatchEvent(new Event("meet-bot:resumed"));
    }
  },{once:true});
})();

// A page event alone never authorizes a subscription task. Require a trusted
// Generate click and confirmation in the extension's isolated content script.
(() => {
  if(window!==window.top || location.origin!=="https://workspace.example.invalid" || location.protocol!=="https:")return;
  const api=globalThis.browser||globalThis.chrome;
  document.documentElement.dataset.meetBotStudio="2";
  let clickUntil=0;
  document.addEventListener("click",event=>{
    if(event.isTrusted && event.target.id==="generate-film")clickUntil=Date.now()+15000;
  },true);
  document.addEventListener("meet-bot:film",async event=>{
    if(typeof event.detail!=="string" || event.detail.length>10000)return;
    let data;
    try{data=JSON.parse(event.detail);}catch{return;}
    const {ticket,brief}=data??{};
    const reply=result=>document.dispatchEvent(new CustomEvent("meet-bot:film-result",{detail:JSON.stringify({ticket,result})}));
    if(brief!==undefined){
      if(Date.now()>clickUntil || brief?.kind!=="motion" || brief.approved!==true || typeof brief.request!=="string" ||
         brief.request.length>600 || typeof (brief.facts??"")!=="string" || brief.facts?.length>1500)return reply({error:"Click Generate animation to approve this request."});
      clickUntil=0;
      if(!confirm("Send this animation brief to your Codex Cloud account?\n\n"+brief.request+(brief.facts?"\n\n"+brief.facts:"")))return reply({error:"Request cancelled."});
    }
    try{reply(await api.runtime.sendMessage({type:"meet-bot:studio",ticket,brief}));}
    catch{reply({error:"Cannot reach the desktop launcher. Check your Codex chats."});}
  });
})();
