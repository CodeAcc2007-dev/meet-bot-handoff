// Native DOM adaptation of 21st.dev's Slat Shutter Hero (46728) and
// Process Timeline (28381). See docs/22-deal-previews.md for provenance.
function node(tag,cls="",text=""){
  const el=document.createElement(tag);
  el.className=cls;
  el.textContent=text;
  return el;
}
function button(text,cls,click){
  const el=node("button",cls,text);
  el.type="button";
  el.onclick=click;
  return el;
}
function go(target){
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});
}
function art(theme,second=false){
  const scene=node("div","sc-art "+(second?"sc-second":"sc-first"));
  scene.setAttribute("aria-hidden","true");
  if(theme!=="architecture"){
    // A layered contour print. Keep all artwork local in the client view.
    const svg=document.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 960 820");
    for(let i=0;i<64;i++){
      const path=document.createElementNS(svg.namespaceURI,"ellipse");
      const tilt=theme==="bold"?i*2.4:theme==="technical"?i*.4:i*1.6;
      for(const [key,value] of Object.entries({cx:480+i*2,cy:405,rx:380-i*3,ry:210-i*2,transform:"rotate("+tilt+" 480 405)"}))
        path.setAttribute(key,String(value));
      svg.append(path);
    }
    scene.append(svg);
  }
  return scene;
}
function hero(spec,visit,explore){
  const d=spec.showcase,hero=node("div","sc-hero"),cover=art(d.theme),reveal=art(d.theme,true);
  const bar=node("div","sc-nav"),brand=node("strong","sc-brand",spec.title);
  const browse=button("Explore","sc-link",explore);
  bar.append(brand,browse,button(d.action+" ↗","sc-outline",visit));
  const content=node("div","sc-copy"),title=node("h1","",d.headline);
  content.append(title,node("p","",spec.description),button(d.action+" ↗","sc-action",visit));
  hero.append(reveal,cover,bar,content);
  // The source's centre-out stagger and alternating vertical travel, driven
  // by a deliberate change of view so scrolling never traps a phone user.
  let second=false;
  const change=button("Next view →","sc-change",async()=>{
    if(change.disabled)return;
    second=!second;
    change.textContent=second?"← First view":"Next view →";
    const from=second?cover:reveal,to=second?reveal:cover;
    to.hidden=false;
    from.hidden=true;
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
    const shutter=node("div","sc-shutter");
    hero.prepend(shutter);
    change.disabled=true;
    const animations=[];
    for(let i=0;i<8;i++){
      const slat=node("div","sc-slat"),picture=from.cloneNode(true);
      picture.hidden=false;
      picture.style.left=(-i*100)+"%";
      slat.append(picture);
      shutter.append(slat);
      animations.push(slat.animate([{transform:"none"},{transform:"translateY("+(i%2?104:-104)+"%) scaleX(.82)"}],
        {delay:Math.abs(i-3.5)*58,duration:680,easing:"cubic-bezier(.42,0,0,1)",fill:"forwards"}).finished);
    }
    await Promise.allSettled(animations);
    shutter.remove();
    change.disabled=false;
  });
  reveal.hidden=true;
  hero.append(change);
  return hero;
}

export function showcase(spec){
  const d=spec.showcase,site=spec.kind==="website";
  const root=node("div","showcase sc-"+d.theme+(site?" sc-site":" sc-automation"));
  const section=node("section","sc-section"),heading=node("h2","",site?d.action:"Sample records");
  heading.tabIndex=-1;
  const choices=node("div","sc-choices"),desk=node("div","sc-desk"),selected=node("h3");
  const detail=node("p","sc-detail"),fields=node("dl","sc-fields"),timeline=node("ol","sc-timeline");
  const outcome=node("p","sc-outcome");
  outcome.setAttribute("role","status");
  const results=new Map(),history=node("div","sc-history");
  let index=0,completed=0,timer;
  const reset=button("Reset","sc-link",()=>{
    results.delete(index);
    select(index);
  });
  const run=button(site?"Try with sample data":d.action,"sc-action",()=>{
    if(run.disabled)return;
    run.disabled=true;
    advance();
  });
  function advance(){
    completed++;
    draw();
    if(completed<spec.steps.length)timer=setTimeout(advance,matchMedia("(prefers-reduced-motion: reduce)").matches?0:540);
  }
  function draw(){
    const record=d.cases[index];
    timeline.replaceChildren();
    spec.steps.forEach((step,i)=>{
      const done=i<completed;
      const li=node("li",done?"sc-done":"");
      li.append(node("span","sc-marker",done?"✓":String(i+1)),node("strong","",step));
      if(done)li.append(node("p","",record.events[i]));
      timeline.append(li);
    });
    const finished=completed===spec.steps.length;
    if(!site){
      if(finished)results.set(index,record.events.at(-1));
      history.replaceChildren();
      if(results.size){
        history.append(node("strong","","Run results"));
        for(const [id,event] of results){
          const entry=node("div");
          entry.append(node("strong","",d.cases[id].name),node("p","",event));
          history.append(entry);
        }
      }
    }
    outcome.textContent=finished?record.name+" · "+record.events.at(-1):completed?"Running sample…":"";
    run.textContent=finished?"Sample complete":completed?"Running…":site?"Try with sample data":d.action;
    reset.hidden=!completed;
    timeline.hidden=site&&!completed;
  }
  function select(i){
    clearTimeout(timer);
    index=i;completed=results.has(i)?spec.steps.length:0;
    const record=d.cases[i];
    [...choices.children].forEach((item,j)=>item.setAttribute("aria-pressed",String(i===j)));
    selected.textContent=record.name;
    detail.textContent=record.detail;
    fields.replaceChildren();
    spec.fields.forEach((field,j)=>fields.append(node("dt","",field),node("dd","",record.values[j])));
    run.disabled=completed>0;
    draw();
  }
  d.cases.forEach((item,i)=>{
    const choice=button(item.name,"sc-option",()=>select(i));
    choice.append(node("span","","↗"));
    choices.append(choice);
  });
  const controls=node("div","sc-controls");
  controls.append(run,reset);
  desk.append(selected,detail,fields,controls,node("p","sc-note","Simulation only. Nothing is sent or saved."),timeline,outcome);
  const intro=node("div","sc-intro");
  if(site){
    const collection=node("section","sc-collection");
    const label=node("h2","",d.theme==="architecture"?"Selected work":"Explore "+spec.title);
    label.tabIndex=-1;
    const grid=node("div","sc-grid");
    d.cases.forEach((item,i)=>{
      const entry=button("","sc-entry",()=>{select(i);go(heading);});
      const visual=node("div","sc-visual");
      visual.append(art(d.theme,i%2===1));
      entry.append(visual,node("strong","",item.name+" ↘"),node("span","",item.detail));
      grid.append(entry);
    });
    collection.append(label,grid);
    root.append(hero(spec,()=>go(heading),()=>go(label)),collection);
    intro.append(node("p","sc-kicker",spec.title));
  }else{
    const mast=node("div","sc-mast");
    mast.append(art("technical"),node("strong","sc-brand",spec.title),node("h1","",d.headline),node("p","",spec.description));
    root.append(mast);
  }
  intro.append(heading,choices,history);
  section.append(intro,desk);
  root.append(section);
  if(site){
    const footer=node("div","sc-footer");
    const home=root.querySelector("h1");
    home.tabIndex=-1;
    footer.append(node("strong","sc-brand",spec.title),button("Back to top ↑","sc-link",()=>{home.focus({preventScroll:true});root.scrollIntoView();}));
    root.append(footer);
  }
  select(0);
  return root;
}
