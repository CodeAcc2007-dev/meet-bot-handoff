const grant=document.querySelector("#grant"), statusText=document.querySelector("#status");
grant.onclick=async()=>{
  grant.disabled=true;
  try{
    const stream=await navigator.mediaDevices.getUserMedia({audio:true});
    stream.getTracks().forEach(t=>t.stop());
    statusText.textContent="Microphone allowed. Return to Meet and start transcription.";
    grant.hidden=true;
    setTimeout(()=>window.close(),1700);
  }catch{
    statusText.textContent="Check the browser’s microphone permissions for Meet Bot and your system input device. You can also turn off Include my microphone for a remote-only call.";
    grant.disabled=false;
  }
};
