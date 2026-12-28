import {motionCanvas,playMotion} from "./motion.js";
const assetRoot=location.hostname.endsWith(".vercel.app")?"/pitch/v1/":"/api/pitch/";
const nearby=new Map();
function warmNext(n){
  if(n>=10 || nearby.has(n+1))return;
  const next=new Image();
  next.decoding="async";
  next.src=assetRoot+"slide"+(n+1)+".png";
  nearby.set(n+1,next);
  next.decode().catch(()=>nearby.delete(n+1));
  if(nearby.size>3)nearby.delete(nearby.keys().next().value);
}
// Shared rendering, with no workspace bootstrap, meeting request or private data.
export function showSlide(target,frame,update=()=>{},loadArt){
  target.player?.stop();target.player=null;
  const canvas=document.createElement("div");
  canvas.className="slide-canvas";
  canvas.style.backgroundColor="#"+frame.background;
  const clip=frame.clip?.startsWith("blob:"+location.origin+"/")?frame.clip:null;
  const movie=/^\/films\/[a-f0-9]{48}\.mp4$/.test(frame.film?.video)?frame.film.video:null;
  if(frame.master || clip || movie){
    if(!frame.masterFilm && !clip && !movie){
      const img=document.createElement("img");
      img.className="master-page";img.alt=frame.blocks[1].text;
      img.src=assetRoot+"slide"+frame.master+".png";
      img.onerror=()=>update("Slide unavailable. Check the workspace connection.");
      img.addEventListener("load",()=>warmNext(frame.master),{once:true});
      canvas.append(img);
    }else{
      const video=document.createElement("video");
      video.muted=true;video.playsInline=true;video.preload="auto";
      video.src=clip || movie || assetRoot+"film"+frame.masterFilm.asset+".mp4?v=2";
      const finish=()=>update("ended");
      const play=()=>{if(video.ended)video.currentTime=0;video.play().catch(e=>{if(e.name!=="AbortError")update("Playback failed. Reload or check your browser’s media settings.");});};
      video.onwaiting=()=>update("Buffering…");
      video.onplaying=()=>update("playing");
      video.onpause=()=>{if(!video.ended)update("paused");};
      video.onended=finish;video.onerror=()=>update("Video unavailable. Reload or move to the next slide.");
      target.player={play,pause:()=>video.pause(),replay:()=>{video.currentTime=0;play();},
        stop:()=>{video.onpause=video.onwaiting=video.onplaying=video.onerror=video.onended=null;video.pause();video.removeAttribute("src");video.load();}};
      canvas.append(video);
    }
    target.replaceChildren(canvas);return;
  }
  if(frame.steps || frame.film){
    let visual;
    try{visual=motionCanvas(frame);}
    catch{
      if(!target.isConnected || target.closest("#pitch-studio,.studio-content"))throw Error("Could not render the artwork. Try a simpler description.");
      showSlide(target,{...frame,film:undefined,steps:undefined});
      update("Animation unavailable. Showing the slide text.");
      return;
    }
    canvas.append(visual);target.replaceChildren(canvas);
    const motion=playMotion(visual,frame,()=>update("ended"));
    target.player={play(){motion.play();update("playing");},pause(){motion.pause();update("paused");},
      replay(){motion.replay();update("playing");},stop:motion.stop};
    return;
  }
  for(const art of [frame.image,frame.image?.logo]){
    if(!art)continue;
    if(art.logo)canvas.style.backgroundColor="#091226";
    const img=document.createElement("img");
    img.alt="";img.className="brand-art";
    const [l,t,r,b]=art.crop;
    const width=art.w/(1-(l+r)/100000),height=art.h/(1-(t+b)/100000);
    Object.assign(img.style,{position:"absolute",maxWidth:"none",objectFit:"fill",
      left:(art.x-width*l/100000)/9.6+"%",top:(art.y-height*t/100000)/5.4+"%",
      width:width/9.6+"%",height:height/5.4+"%",
      clipPath:"inset("+[t,r,b,l].map(v=>v/1000+"%").join(" ")+")"});
    const unavailable=()=>{img.remove();update("Master artwork is unavailable. Check the local pitch installation.");};
    img.onerror=unavailable;
    canvas.append(img);
    if(loadArt)loadArt(art.file).then(data=>{img.src=data;}).catch(unavailable);
    else img.src=assetRoot+art.file;
  }
  if(frame.photo){
    const image=document.createElement("img");
    image.src="/island.jpg";image.alt="Maldives";
    canvas.append(image);
  }
  // Keep the two typefaces together as one accessible heading.
  const heading=frame.image?document.createElement("h1"):null;
  if(heading){
    heading.style.display="contents";
    canvas.append(heading);
  }
  for(const [index,block] of frame.blocks.entries()){
    const credit=frame.photo && block.pt===11;
    const copy=document.createElement(credit?"a":"div");
    if(credit){copy.href="https://creativecommons.org/licenses/by-sa/4.0/";copy.target="_blank";copy.rel="noopener noreferrer";}
    copy.textContent=block.text;
    if(block.serif)copy.className="slide-title";
    Object.assign(copy.style,{left:block.x/9.6+"%",top:block.y/5.4+"%",width:block.w/9.6+"%",
      height:block.h/5.4+"%",fontSize:block.pt/9.6+"cqw",color:"#"+block.ink,
      fontWeight:block.bold?"bold":"normal"});
    if(block.font)Object.assign(copy.style,{fontFamily:'"'+block.font+'",'+(block.serif?"serif":"sans-serif"),
      fontStyle:block.serif?"italic":"normal",fontWeight:block.bold?"600":"400",lineHeight:"1.13",textWrap:"wrap"});
    if(heading && (index===1 || block.serif)){
      if(index!==1)heading.append(" ");
      heading.append(copy);
    }else canvas.append(copy);
  }
  if(frame.table){
    const table=document.createElement("table");
    for(const [i,row] of frame.table.entries()){
      const tr=table.insertRow();
      for(const text of row){
        const cell=document.createElement(i?"td":"th");
        cell.textContent=text;tr.append(cell);
      }
    }
    canvas.append(table);
  }
  target.replaceChildren(canvas);
  // Measure after insertion so edits and fallback fonts fit the same frame.
  if(canvas.clientWidth){
    for(const copy of canvas.querySelectorAll("div,a")){
      const pt=parseFloat(copy.style.fontSize);
      for(let j=1;j<=12 && copy.scrollHeight>copy.clientHeight+1;j++)copy.style.fontSize=pt*(1-j*.04)+"cqw";
    }
  }
}

const screen=document.getElementById("screen");
if(location.pathname==="/present" && screen && /^#[a-f0-9-]{36}$/.test(location.hash)){
  const channel=new BroadcastChannel("deck-"+location.hash.slice(1));
  channel.onmessage=({data})=>{
    if(data.frame){
      showSlide(screen,data.frame,status=>channel.postMessage({status}));
      if(screen.player)screen.player.play();
      channel.postMessage({displayed:true});
    }
    if(["play","pause","replay"].includes(data.control))screen.player?.[data.control]();
    if(data.end){screen.player?.stop();screen.player=null;screen.textContent="AlphaCode AI";}
  };
  channel.postMessage({ready:true});
  window.addEventListener("pagehide",()=>{screen.player?.stop();channel.postMessage({closed:true});channel.close();},{once:true});
}
