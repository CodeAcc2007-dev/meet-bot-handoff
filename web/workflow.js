// Reanimate curves and Motion Canvas-style parallel transitions. All layout
// derives from elapsed time, including on seek and when the presenter sleeps.
import {easing} from "./easing.js";
const clamp=x=>Math.min(1,Math.max(0,x));
function ease(x,k=0){
  const n=clamp(x)*256,i=Math.floor(n);
  return easing[i][k]+(easing[Math.min(i+1,256)][k]-easing[i][k])*(n-i);
}
const blue="#164aff",ink="#09152f",ice="#92d8ff",mint="#51edc7",paper="#f5f9ff";
function scope(c,x,y,draw){
  c.save();c.translate(x,y);draw();c.restore();
}
function text(c,s,x,y,size,w,color,style="500",face='"DM Sans", Arial, sans-serif'){
  c.fillStyle=color;
  do{c.font=style+" "+size--+"px "+face;}while(c.measureText(s).width>w && size>21);
  c.fillText(s,x,y,w);
}
function caption(c,s){
  const rows=[""];
  c.font='400 30px "DM Sans", Arial, sans-serif';
  for(const word of s.replace(/^demo:\s*/i,"").split(/\s+/)){
    const line=(rows.at(-1)+" "+word).trim();
    if(rows.at(-1) && c.measureText(line).width>535)rows.push(word);
    else rows[rows.length-1]=line;
  }
  rows.forEach((line,i)=>text(c,line,82,435+i*40,30,535,"#d3dff2","400"));
}
function box(c,x,y,w,h,r,color){
  c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();
}
function arc(c,x,y,r,color,width=0,end=1){
  c.beginPath();c.arc(x,y,r,-Math.PI/2,2*Math.PI*end-Math.PI/2);
  if(width){c.strokeStyle=color;c.lineWidth=width;c.stroke();}
  else{c.fillStyle=color;c.fill();}
}
function path(c,d,fill,stroke,width=2){
  const p=new Path2D(d);
  if(fill){c.fillStyle=fill;c.fill(p);}
  if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke(p);}
}
function tick(c,x,y,q,r=40){
  if(q<=0)return;
  scope(c,x,y,()=>{
    const k=(q+.1*Math.sin(Math.PI*q))*r/40;
    c.scale(k,k);arc(c,0,0,40,mint);arc(c,0,0,47,"#53f6cd60",2);
    path(c,"M-18 1 L-5 14 L20 -13",null,ink,7);
  });
}
function sheet(c,t){
  // Slip the document out of the stack, then write the form fields.
  for(let i=2;i>0;i--)scope(c,0,0,()=>{
    c.rotate(-i*(.08+.06*(1-ease(t))));
    box(c,-145,-173,290,332,18,i===1?"#8ac8ff":"#336aff");
  });
  box(c,-145,-173,290,332,18,paper);
  arc(c,-92,-120,21,blue);
  path(c,"M-99 -119 H-85 M-92 -126 V-112",null,paper,4);
  for(let i=0;i<4;i++){
    const arrive=ease((t-.3-i*.14)/.64,2);
    box(c,-108,-61+i*38,[181,211,141,192][i]*arrive,12,6,i===0?"#243f80":"#bdd2fa");
  }
}
function object(c,s,t){
  const q=(start,length=.8)=>ease((t-start)/length);
  const enter=ease(t/.95,2);
  c.textAlign="center";
  scope(c,0,10*(1-enter)+4*Math.sin(1.7*t),()=>{
    const k=.84+.16*enter;c.scale(k,k);
    switch(s.visual){
      case "intake":
      case "qualify":{
        c.rotate((s.visual==="intake"?.055:-.05)*(1-q(1.1)));
        sheet(c,t);
        if(s.visual==="intake"){
          const rise=q(.55,1.2);
          scope(c,0,110+38*(1-rise),()=>{
            path(c,"M-181 -95 L0 1 L181 -95 V91 H-181Z","#85bffd");
            path(c,"M-181 91 L-5 -31 Q0 -34 5 -31 L181 91Z","#4181ff");
            path(c,"M-181 -95 L0 1 L181 -95",null,"#d8f4ff",3);
          });
          tick(c,143,-124,q(1.9,.55));
        }else{
          const scan=q(.5,1.8),x=-55+105*scan,y=-64+110*scan;
          scope(c,x,y,()=>{
            path(c,"M46 46 L104 104",null,blue,25);
            arc(c,0,0,69,"#c5edffb0");arc(c,0,0,72,"#1e5bfd",11);
            arc(c,0,0,61,"white",3,.25);
            tick(c,0,0,q(2.1,.5),45);
          });
        }
        break;
      }
      case "route":
      case "compare":
      case "merge":{
        // Travelling signals touch the sampler before the result appears.
        const split=s.visual==="route";
        for(let i=0;i<3;i++){
          const y=(i-1)*128,phase=(t-.3-i*.18)/1.65;
          const u=split?1-ease(phase):ease(phase),v=u*u*(3-2*u);
          const d="M-179 "+y+" C-15 "+y+" -60 0 85 0";
          path(c,d,null,"#669bda",3);
          arc(c,-179,y,39,"#264986");arc(c,-179,y,38,ice,2);
          for(let j=0;j<3;j++){
            const h=[18,32,25][(i+j)%3]*(.35+.65*q(.1+i*.15+j*.04,.5));
            box(c,-195+j*13,-h/2+y,7,h,3,paper);
          }
          const x=-179*(1-u)**3-45*u*(1-u)**2-180*(1-u)*u*u+85*u**3;
          arc(c,x,y*(1-v),8,mint);
        }
        const beat=q(1.9,.7);
        arc(c,102,0,96+10*beat,"#64adff60",2);
        arc(c,102,0,81,blue);arc(c,102,0,81,mint,5,beat);
        path(c,"M102 -46 Q106 -4 145 0 Q106 5 102 46 Q97 5 59 0 Q98 -5 102 -46",paper);
        break;
      }
      case "review":{
        sheet(c,t);
        const hit=q(1.85,.32),push=Math.sin(Math.PI*hit);
        scope(c,0,93,()=>{
          c.scale(1-push*.09,1-push*.09);
          box(c,-116,-33,232,66,33,hit>.5?mint:blue);
          text(c,hit>.5?"Approved":"Approve",0,1,28,182,hit>.5?ink:paper,"700");
        });
        const move=q(.6,1.3)-q(2.45,.9)*.45;
        scope(c,215-150*move,172-66*move,()=>{
          c.rotate(-.2);path(c,"M0 0 L6 63 L20 47 L32 73 L46 65 L32 40 L56 37 Z",ink,paper,4);
        });
        tick(c,132,-123,q(2,.52));
        break;
      }
      case "send":{
        const fly=q(.5,1.85),land=q(2.08,.64);
        c.setLineDash([6,12]);path(c,"M-210 70 Q-36 -245 149 -53",null,"#9cdaffba",3);c.setLineDash([]);
        const x=-210+348*fly+11*fly*fly,y=70-630*fly+507*fly*fly;
        scope(c,x,y,()=>{
          c.rotate(-.42+1.42*fly);c.scale(1-land,1-land);
          path(c,"M-71 -19 L64 -43 L-25 10 Z",paper);
          path(c,"M-25 10 L64 -43 L-21 44 Z","#4f87ef");
          path(c,"M-14 15 L64 -43 L19 55 Z",ice);
        });
        scope(c,38,56,()=>{
          const size=.64+.36*land;c.scale(size,size);
          box(c,-152,-101,304,202,20,paper);
          path(c,"M-146 -88 L-15 8 Q0 19 15 8 L146 -88",null,"#4d83ed",7);
          tick(c,126,-81,land);
        });break;
      }
      case "book":{
        box(c,-175,-165,350,315,26,paper);box(c,-175,-165,350,79,[26,26,0,0],blue);
        for(const x of [-101,101])box(c,x-8,-187,16,52,8,ice);
        for(let i=0;i<20;i++){
          const x=-122+(i%5)*61,y=-44+Math.floor(i/5)*50;
          const arrive=q(.55+i*.04,.42);
          arc(c,x,y,13*arrive,"#aec6f3");
        }
        tick(c,61,56,q(1.76,.65),51);break;
      }
      case "complete":
        for(let i=0;i<24;i++)scope(c,0,0,()=>{
          c.rotate(i*Math.PI/12);box(c,-3,-180,6,42*q(i*.04),3,ice);
        });
        tick(c,0,0,q(.45),112);break;
    }
  });
  const rise=ease((t-.58)/.8,2);
  scope(c,0,20*(1-rise),()=>{
    c.globalAlpha*=rise;
    text(c,s.label,0,254,24,438,"#a6c8f1");
    text(c,s.value,0,300,39,440,paper,"600");
  });
}

export function drawWorkflow(c,film,time){
  const count=film.scenes.length,len=film.seconds/count;
  const i=Math.min(count-1,Math.floor(Math.max(0,time)/len)),s=film.scenes[i];
  const t=(time-i*len)*5/len;
  c.save();c.lineCap=c.lineJoin="round";c.textBaseline="middle";c.textAlign="left";
  c.fillStyle="#091226";c.fillRect(0,0,1280,720);
  const glow=c.createRadialGradient(956,305,10,950,310,530);
  glow.addColorStop(0,"#2959b6");glow.addColorStop(.5,"#142f67");glow.addColorStop(1,"#091226");
  c.fillStyle=glow;c.fillRect(0,0,1280,720);
  scope(c,953,301,()=>{
    c.rotate(.035*time);
    for(let j=0;j<3;j++){
      const r=225+40*j;
      arc(c,0,0,r,"#98d3ff22",1.4);
      arc(c,r*Math.cos(j*1.5),r*Math.sin(j*1.5),3,"#acdfff91");
    }
  });
  text(c,"AlphaCodeAI",82,79,27,255,ice,"600");
  text(c,"Workflow demo",82,637,22,260,"#a8c7eb");
  const out=i===count-1?0:ease((t-4.52)/.48),enter=i===0?1:ease(t/.42);
  scope(c,0,(1-enter)*24-out*26,()=>{
    c.globalAlpha=enter*(1-out);
    text(c,s.heading,80,231,73,554,paper,"500");
    text(c,s.emphasis,80,314,83,554,ice,"italic",'Georgia, "Times New Roman", serif');
    scope(c,0,18*(1-ease(t/.78,2)),()=>caption(c,s.caption));
    scope(c,953,301,()=>object(c,s,t));
  });
  const w=1116/count;
  for(let j=0;j<count;j++){
    const x=82+j*w;
    box(c,x,675,w-9,4,2,"#374d72");
    const p=clamp(time/len-j);
    if(p)box(c,x,675,(w-9)*p,4,2,ice);
  }
  c.restore();
}
