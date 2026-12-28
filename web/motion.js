// Reanimate.Ease curves are evaluated against elapsed time, never frame count.
// The only variable inputs are reviewed strings. No generated scripts run here.
import {easing} from "./easing.js";
import {Muxer,ArrayBufferTarget} from "./mp4.js";
import {drawFilm} from "./art.js";
export const lengthOf=frame=>frame.film?.seconds??15;
function phase(t,start,length,curve=0){
  const u=Math.min(256,Math.max(0,256*(t-start)/length)),i=Math.floor(u);
  return easing[i][curve]+(easing[Math.min(i+1,256)][curve]-easing[i][curve])*(u-i);
}
function label(c,text,x,y,width,height,size,face="Arial"){
  for(;size>=15;size--){
    c.font=size+"px "+face;
    const rows=[""];
    for(const word of text.split(" ")){
      const last=rows.at(-1),line=last?last+" "+word:word;
      if(last && c.measureText(line).width>width)rows.push(word);
      else rows[rows.length-1]=line;
    }
    if(rows.length*size*1.14>height || rows.some(s=>c.measureText(s).width>width))continue;
    rows.forEach((line,i)=>c.fillText(line,x,y+size*1.14*i));break;
  }
}
function paint(canvas,frame,t){
  const c=canvas.getContext("2d",{alpha:false});
  c.setTransform(1.5,0,0,1.5,0,0);
  if(frame.film)return drawFilm(c,frame.film,t);
  c.fillStyle="#091226";c.fillRect(0,0,1280,720);
  c.textBaseline="top";
  c.fillStyle="#86ceff";c.font="bold 25px Arial";c.fillText("AlphaCodeAI",72,55);
  c.fillStyle="white";c.save();c.translate(72,119+25*(1-phase(t,0,1,2)));
  c.transform(1,0,-.15,1,0,0);label(c,frame.blocks[1].text,15,0,1080,153,67,"Georgia, serif");c.restore();
  const xs=[78,467,856],y=321;
  function dot(x,r){c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();}
  c.lineWidth=2;
  for(let j=0;j<3;j++){
    const at=.6+j*4,k=phase(t,at,.97,2),m=phase(t,at+2.65,1.38,1);
    const x=xs[j];
    if(j<2){
      c.fillStyle="#314057";c.fillRect(x,y-1,389,2);
      c.fillStyle="#87ceff";c.fillRect(x,y-1,389*m,2);dot(x+389*m,6);
    }
    c.fillStyle="#314057";dot(x,9);
    c.fillStyle="#87ceff";dot(x,10*k);
    c.save();c.globalAlpha=.27*Math.sin(k*Math.PI);dot(x,12+44*k);c.restore();
    c.save();c.globalAlpha=k;c.fillStyle="white";
    label(c,frame.steps[j],x-6,365+34*(1-k),330,152,34);c.restore();
  }
  const end=phase(t,10.9,1.15,2);
  c.globalAlpha=end;c.fillStyle="#87ceff";
  label(c,frame.blocks[2].text,72,553+(1-end)*26,1125,138,31);c.globalAlpha=1;
}
export function motionCanvas(frame){
  const c=document.createElement("canvas");c.width=1920;c.height=1080;
  c.setAttribute("aria-label",frame.film?frame.blocks[1].text:frame.steps.join(". "));paint(c,frame,frame.film?0:lengthOf(frame));return c;
}
export function playMotion(canvas,frame,onEnd=()=>{}){
  let id,elapsed=0,started=0;
  const pause=()=>{if(id){elapsed+=(performance.now()-started)/1000;cancelAnimationFrame(id);id=0;}};
  function draw(now){
    if(!canvas.isConnected){pause();return;}
    const t=elapsed+(now-started)/1000;
    paint(canvas,frame,t);
    if(t<lengthOf(frame))id=requestAnimationFrame(draw);
    else {id=0;elapsed=0;onEnd();}
  }
  const play=()=>{if(!id){started=performance.now();draw(started);}};
  return {play,pause,replay(){pause();elapsed=0;play();},stop:pause};
}
// Render the timeline at 60 fps independently of the browser's display cadence.
// A busy GPU may extend export time, but cannot silently skip frames.
async function encodeFilm(canvas,frame,signal,progress){
  if(!globalThis.VideoEncoder || !globalThis.VideoFrame)return false;
  const width=canvas.width,height=canvas.height;
  const config={codec:"avc1.42002a",width,height,bitrate:10000000,framerate:60,
    latencyMode:"realtime",avc:{format:"avc"}};
  if(!(await VideoEncoder.isConfigSupported(config)).supported)return false;
  const target=new ArrayBufferTarget();
  const muxer=new Muxer({target,video:{codec:"avc",width,height,frameRate:60},fastStart:"in-memory"});
  let failure,count=0;
  const encoder=new VideoEncoder({
    output(chunk,metadata){muxer.addVideoChunk(chunk,metadata);count++;},
    error(e){failure=e;}
  });
  const total=Math.round(lengthOf(frame)*60);
  try{
    encoder.configure(config);
    for(let i=0;i<total;i++){
      signal.throwIfAborted();
      if(failure)throw failure;
      if(encoder.encodeQueueSize>=6)await encoder.flush();
      paint(canvas,frame,i/60);
      const timestamp=Math.round(i*1e6/60);
      const sample=new VideoFrame(canvas,{timestamp,duration:Math.round((i+1)*1e6/60)-timestamp});
      try{encoder.encode(sample,{keyFrame:i%120===0});}finally{sample.close();}
      if(i%30===0)progress("Rendering "+Math.round(100*i/total)+"%");
    }
    await encoder.flush();
    if(failure || count!==total)throw Error("The encoder dropped frames. Try another browser.");
    muxer.finalize();
  }finally{if(encoder.state!=="closed")encoder.close();}
  const a=document.createElement("a");
  a.download="AlphaCode-explainer.mp4";
  a.href=URL.createObjectURL(new Blob([target.buffer],{type:"video/mp4"}));
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  return true;
}
export async function recordMotion(frame,signal,progress=()=>{}){
  if(frame.film?.video){
    if(!/^\/films\/[a-f0-9]{48}\.mp4$/.test(frame.film.video))throw Error("Invalid film address");
    const a=document.createElement("a");
    a.href=frame.clip?.startsWith("blob:"+location.origin+"/")?frame.clip:frame.film.video;
    a.download="AlphaCode-explainer.mp4";a.click();return;
  }
  const canvas=motionCanvas(frame);
  if(await encodeFilm(canvas,frame,signal,progress))return;
  progress("Real-time export. Keep this tab visible.");
  const mimeType=["video/mp4;codecs=avc1.42E02A","video/webm;codecs=vp9","video/webm"].find(m=>MediaRecorder.isTypeSupported(m));
  if(!mimeType || !canvas.captureStream)throw Error("This browser can play but cannot export an explainer.");
  const stream=canvas.captureStream(60),chunks=[];
  let timer;
  try{
    const recorder=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:9000000});
    await new Promise((resolve,reject)=>{
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onerror=()=>reject(Error("Video encoding failed. Try another browser."));
      recorder.onstop=resolve;
      signal.onabort=()=>{if(recorder.state!=="inactive")recorder.stop();};
      paint(canvas,frame,0);recorder.start();
      const start=performance.now();
      function tick(){
        const t=(performance.now()-start)/1000;
        if(signal.aborted)return;
        if(document.hidden){reject(Error("Keep the presenter tab visible during video export."));recorder.stop();return;}
        paint(canvas,frame,t);
        if(t>=lengthOf(frame))recorder.stop();else timer=requestAnimationFrame(tick);
      }
      tick();
    });
    if(signal.aborted)return;
    if(!chunks.length)throw Error("No video frames were encoded.");
    const a=document.createElement("a");
    a.download="AlphaCode-explainer."+(mimeType.includes("mp4")?"mp4":"webm");
    a.href=URL.createObjectURL(new Blob(chunks,{type:mimeType}));a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }finally{cancelAnimationFrame(timer);stream.getTracks().forEach(track=>track.stop());}
}
