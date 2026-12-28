// Coordinates in PowerPoint points on the approved 960 × 540 canvas.
// Only existing, reviewed artwork may be selected. Prompt text never selects a URL.
const layouts={
  "case-opro":["Opro Maldives","image.jpeg",17361],
  "case-opro-rfq":["OPRO Procurement","image.jpeg",17361],
  "case-proofit":["Proofit","image3.jpeg",10833],
  "case-shapotools":["Shapotools","image2.jpeg",17361],
  "case-okno":["OKNO Modhomes","image5.jpeg",0],
  "case-nhb":["NHB Ball & Roller","image6.jpeg",18674],
  "case-ohh-my-dog":["Ohh My Dog · Demo","adoption.jpeg",10833],
  "case-vivid":["Vivid Design Studio · Demo","vivid.jpeg",20625]
};
export const brandAssets=[...new Set(["image2.png","image4.png",...Object.values(layouts).map(row=>row[1])])];

function width(text,italic=false){
  return [...text].reduce((n,c)=>n+(
    /[ ilI!.,:;’'|]/.test(c)?.28:/[frt()]/.test(c)?.4:/[W@%Mmw]/.test(c)?.91:
    /[A-Z]/.test(c)?.71:c.charCodeAt(0)>1023?1:italic?.51:.59),0);
}
function heading(title){
  const words=title.split(" ");
  if(words.length===1)return [title,""];
  let best=Infinity,pivot=1;
  for(let i=1;i<words.length;i++){
    const first=words.slice(0,i).join(" "),last=words.slice(i).join(" ");
    const score=Math.max(width(first),width(last,true)*1.1)+(/^(a|an|the|to|in|from|for|with|on) /i.test(last)?-.65:0);
    if(score<best){best=score;pivot=i;}
  }
  return [words.slice(0,pivot).join(" "),words.slice(pivot).join(" ")];
}
function fit(text,w,h,size,italic=false){
  for(let pt=size;pt>=13;pt-=.5){
    let lines=1,used=0;
    for(const word of text.split(" ")){
      const len=width(word,italic)*pt;
      if(len>w){lines=Infinity;break;}
      if(used && used+len>w){lines++;used=0;}
      used+=len+.28*pt;
    }
    if(lines*pt*1.19<=h)return pt;
  }
  return 13;
}
export function brandFrame(title,body,source){
  const [label,file,crop]=Object.hasOwn(layouts,source)?layouts[source]:["AlphaCodeAI","image4.png",0];
  const hero=file==="image4.png",wide=file==="image5.jpeg",left=file==="image2.jpeg"||file==="vivid.jpeg";
  const dark=left||wide||hero;
  const accent=dark?"8FCCFF":"164BFA",ink=hero?"F7FAFF":dark?"FFFFFF":"0C1425";
  const x=left?476.25:wide?48:hero?55.5:51.75,w=wide?345:hero?486:451.5;
  const image={file,x:left||wide||hero?0:537,y:0,w:wide||hero?960:423,h:wide?300:540,
    crop:[crop,wide?12000:0,crop,wide?32444:0]};
  if(hero)image.logo={file:"image2.png",x:42,y:19.5,w:57,h:57,crop:[0,0,0,0]};
  // A selected project name belongs in the eyebrow only.
  const parts=title.split(" · ");
  const clean=parts.length===2 && label.toLowerCase().startsWith(parts[0].toLowerCase())?parts[1]:title;
  const [top,bottom]=heading(clean);
  const blocks=[];
  function line(text,x,y,w,h,pt,color=ink,serif=false,bold=false){
    if(text)blocks.push({text,x,y,w,h,pt:fit(text,w,h,pt,serif),ink:color,serif,bold,font:serif?"Times New Roman":"DM Sans"});
  }
  if(hero)line(label,90.75,30.75,255,34.5,21,ink,false,true);
  else line(label,x,wide?319.5:33,w,36,wide?24:23.25,accent,false,true);
  const y=wide?366:hero?155.25:88.5;
  const main=wide?45.75:hero?57.75:51;
  const emphasis=hero?68.25:57;
  const scale=Math.min(1,w/Math.max(width(top)*main,width(bottom,true)*emphasis));
  const size=Math.max(24,Math.floor(main*scale));
  const gap=wide?48.75:hero?63:Math.min(52.5,size*1.08);
  const firstHeight=width(top)*size>w?68:gap+6;
  const secondY=y+Math.max(gap,firstHeight-6);
  line(top,x,y,w,firstHeight,size);
  line(bottom,x,secondY,w,hero?89:wide?78:80,Math.max(25,Math.floor(emphasis*scale)),accent,true);
  const paragraphs=body.split(/(?<=[.!?])\s+/);
  if(hero){
    line(body,60,329,438.75,119,22.5);
    line("alphacodeai.com",60,456,408.75,46.5,21.75,accent,false,true);
  }else if(wide)line(body,416.25,321.75,521.25,186,21.75);
  else if(paragraphs.length>1 && paragraphs[0].length<=100 && body.length<=205){
    line(paragraphs.shift(),x,236.25,w,90,22.5);
    line(paragraphs.join(" "),x,334.5,w,166,21.75);
  }else line(body,x,236.25,w,265,22.5);
  return {background:dark && !hero?"091226":"F7F9FC",image,blocks};
}

// The same native text blocks are projected in the overlay, presenter and PPTX.
export function flowFrame(title,body,flow){
  const blocks=[];
  const add=(text,x,y,w,h,pt,ink="091226",serif=false,bold=false)=>{
    blocks.push({text,x,y,w,h,pt:fit(text,w,h,pt,serif),ink,serif,bold,font:serif?"Times New Roman":"DM Sans"});
  };
  const [top,bottom]=heading(title);
  add("AlphaCodeAI",52,40,300,32,22,"164BFA",false,true);
  add(top,50,119,387,65,51);
  add(bottom,50,181,403,88,58,"164BFA",true);
  add(body,52,304,372,202,22);
  flow.forEach(({name,detail},i)=>{
    const y=49+i*119;
    if(i)add("↓",500,y-43,50,34,29,"164BFA");
    add(name,500,y,409,36,25,"091226",false,true);
    add(detail,500,y+36,399,47,18,"324562");
  });
  return {background:"F6F8FB",blocks};
}
