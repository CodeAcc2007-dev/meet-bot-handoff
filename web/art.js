import {drawWorkflow} from "./workflow.js";
// Compile drawing data once. Generated strings are never scripts, markup or URLs.
import {easing} from "./easing.js";

function track(spec,linear=false){
  const points=spec.split(",").map(item=>item.split(":").map(Number));
  if(points.length>48 || points.some(p=>p.some(x=>!Number.isFinite(x)||Math.abs(x)>50000)))throw Error("Invalid keyframe");
  if(points.length===1 && points[0].length===1)return ()=>points[0][0];
  if(points.some(p=>p.length!==2))throw Error("Invalid timing");
  return t=>{
    const i=points.findIndex(p=>p[0]>=t);
    if(i===-1)return points.at(-1)[1];
    if(!i)return points[0][1];
    const [a,x]=points[i-1],[b,y]=points[i];
    const u=Math.min(256,Math.max(0,256*(t-a)/(b-a))),j=Math.floor(u);
    const weight=linear ? u/256 : easing[j][0]+(easing[Math.min(256,j+1)][0]-easing[j][0])*(u-j);
    return x+(y-x)*weight;
  };
}
function ink(color){
  if(color==="none")return "transparent";
  if(!/^#(?:[a-f0-9]{3,4}|[a-f0-9]{6}|[a-f0-9]{8})$/i.test(color))throw Error("Invalid color");
  return color;
}
const drawings=new WeakMap();
function compile(film){
  const commands=[];
  let depth=0,repeatStart=0,copies=1;
  for(const line of film.art.split("\n")){
    if(!line.trim())continue;
    const [op,...args]=line.trim().replace(/,\s+(?=[\d.]+:)/g,",").split(/\s+/);
    const num=()=>track(args.shift()),color=()=>ink(args.shift());
    if(op==="bg"){
      const a=color(),b=args.length?color():a;
      commands.push(c=>{
        // The background belongs to the viewport, even when the enclosing
        // artwork has a moving origin or uses centered coordinates.
        c.save();c.setTransform(1.5,0,0,1.5,0,0);c.globalAlpha=1;
        const g=c.createLinearGradient(0,0,0,720);g.addColorStop(0,a);g.addColorStop(1,b);
        c.fillStyle=g;c.fillRect(0,0,1280,720);c.restore();
      });
    }else if(op==="group"){
      if(++depth>12)throw Error("Animation is too complex.");
      if(depth===1)copies=Math.min(24,Math.max(1,parseInt(args[5],10)||1));
      const [x,y,r,s,a]=["0","0","0","1","1"].map((d,i)=>track(args[i]??d,i===2));
      commands.push((c,t)=>{
        c.save();c.translate(x(t),y(t));c.rotate(r(t)*Math.PI/180);
        const k=Math.max(-20,Math.min(20,s(t)));c.scale(k,k);c.globalAlpha*=Math.max(0,Math.min(1,a(t)));
      });
      if(depth===1)repeatStart=commands.length;
    }else if(op==="end"){
      if(--depth<0)throw Error("Unexpected group ending");
      if(depth===0 && copies>1){
        const shapes=commands.splice(repeatStart),n=copies;
        commands.push((c,t)=>{
          for(let i=0;i<n;i++){
            for(const draw of shapes)draw(c,t);
            c.rotate(2*Math.PI/n);
          }
        });
      }
      commands.push(c=>c.restore());
    }else if(op==="path"){
      const fill=color(),stroke=color(),width=num(),d=args.join(" ");
      if(!/^[Mm][MmZzLlHhVvCcSsQqTtAa0-9.eE,+ -]+$/.test(d))throw Error("Invalid vector path");
      const path=new Path2D(d);
      commands.push((c,t)=>{
        if(fill!=="transparent"){c.fillStyle=fill;c.fill(path);}
        if(stroke!=="transparent" && width(t)>0){c.lineWidth=Math.min(200,width(t));c.strokeStyle=stroke;c.stroke(path);}
      });
    }else if(op==="text"){
      const x=num(),y=num(),size=num(),fill=color(),label=args.join(" ");
      commands.push((c,t)=>{
        c.fillStyle=fill;c.font="600 "+Math.max(1,Math.min(180,size(t)))+"px Arial";
        c.fillText(label,x(t),y(t),1160);
      });
    }else if(["rect","circle","ellipse"].includes(op)){
      const x=num(),y=num(),w=num(),h=op==="circle"?w:num(),r=op==="rect"?num():null,fill=color();
      commands.push((c,t)=>{
        c.beginPath();c.fillStyle=fill;
        if(r)c.roundRect(x(t),y(t),w(t),h(t),Math.abs(r(t)));
        else c.ellipse(x(t),y(t),Math.abs(w(t)),Math.abs(h(t)),0,0,Math.PI*2);
        c.fill();
      });
    }else throw Error("Unknown drawing command");
  }
  if(depth!==0)throw Error("Unclosed group");
  drawings.set(film,commands);return commands;
}
export function drawFilm(c,film,time){
  if(film.scenes)return drawWorkflow(c,film,time);
  const commands=drawings.get(film)??compile(film);
  const t=Math.round(time*60)/60;
  c.save();c.textAlign="center";c.textBaseline="middle";c.lineCap=c.lineJoin="round";
  c.fillStyle="#091226";c.fillRect(0,0,1280,720);
  for(const draw of commands)draw(c,t);
  const vignette=c.createRadialGradient(625,295,240,640,355,780);
  vignette.addColorStop(0,"#09112600");vignette.addColorStop(1,"#030b2030");
  c.fillStyle=vignette;c.fillRect(0,0,1280,720);
  c.restore();
}
