// Only the final agent message can supply the demo. Never follow a model URL or execute a build command.
// The private block is never passed to the preview, even when its JSON is malformed.
export function extractPackage(answer,architecture=false){
  const match=/^\x60{3}json\s*([\s\S]*?)\s*\x60{3}\s*(\x60{3}html\s[\s\S]*?\x60{3})$/i.exec(answer.trim());
  if(!match)return {html:extractDemo(answer,architecture)};
  const html=extractDemo(match[2],architecture);
  if(match[1].length<=4096){
    try{return {html,presenter:JSON.parse(match[1])};}catch{ /* Use the approved brief. */ }
  }
  return {html};
}

export function extractDemo(answer,architecture=false){
  const text=answer.trim();
  const html=(/^\x60{3}html\s*([\s\S]*?)\s*\x60{3}$/i.exec(text)?.[1]??text).replaceAll("\r\n","\n");
  if(Buffer.byteLength(html)>64000)throw Error("Invalid offline demo");
  // SVG use can reference a symbol in this document, with positioning and style
  // attributes in any order. Ignore only the first local reference during checks.
  // All other attributes and the source used by the browser stay intact.
  const inspected=html.replace(/<use\s[^<>]*>/gi,tag=>
    tag.replace(/\s(?:xlink:)?href\s*=\s*(["'])#[^"'<>\s]+\1(?=[\s/>])/i," "));
  // "const action = …" names a JS variable. Only markup can declare a
  // submission target. Also check the rendered DOM for dynamic attributes.
  const submissionTarget=/<[a-z][^<>]*\s(?:form)?action\s*=/i.test(inspected);
  if(submissionTarget || !/^<!doctype html>\s*<html\b/i.test(html) ||
    !/<\/html>$/i.test(html) || html.match(/<\/html>/gi)?.length!==1 ||
    !/<button\b[^>]*\bdata-demo-action\b/i.test(html) || !/<script\b/i.test(html) ||
    /<(iframe|object|embed|form|base|link)\b|http-equiv|(?:\s|xlink:)href\s*=|\b(?:fetch|open|sendBeacon|WebSocket|XMLHttpRequest)\s*\(|\b(?:location\s*[.=]|localStorage|sessionStorage|document\.cookie)|\bsk-[\w-]{12,}/i.test(inspected))
    throw Error("Invalid offline demo");
  if(architecture && (!/<button\b[^>]*\bdata-demo-architecture\b/i.test(html) || !/\bdata-demo-flow\b/i.test(html)))
    throw Error("Missing proposed architecture");
  return html;
}

export async function testDemo(chromium,html,url,architecture=false){
  const target=url||"https://demo.invalid/";
  const browser=await chromium.launch({channel:"chromium",chromiumSandbox:true,timeout:15000});
  try{
    for(const width of [390,1280]){
      const page=await browser.newPage({viewport:{width,height:850},serviceWorkers:"block"});
      page.setDefaultTimeout(7000);
      let unexpected=false, loaded=false;
      page.on("pageerror",()=>{unexpected=true;});
      await page.route("**/*",route=>{
        if(loaded || route.request().url()!==target || !route.request().isNavigationRequest()){
          unexpected=true;
          return route.abort();
        }
        loaded=true;
        if(url)return route.continue();
        return route.fulfill({contentType:"text/html",body:'<!doctype html><style>body{margin:0}iframe{width:100%;height:100vh;border:0}</style><iframe sandbox="allow-scripts"></iframe>'});
      });
      const response=await page.goto(target,{timeout:15000});
      if(response?.status()!==200 || page.url()!==target)throw Error("Preview unavailable");
      const frame=page.locator("iframe");
      if(await frame.getAttribute("sandbox")!=="allow-scripts")throw Error("Invalid sandbox");
      if(!url)await frame.evaluate((el,source)=>{el.srcdoc=source;},html);
      if(await frame.getAttribute("srcdoc")!==html)throw Error("Wrong preview");
      const body=frame.contentFrame().locator("body");
      const button=body.locator("button[data-demo-action]").first();
      await button.waitFor();
      const before=await body.innerText();
      // Inspect actual rendered SVG references, including those filled by JS templates.
      const fits=()=>body.evaluate(el=>{
        const doc=el.ownerDocument;
        if(doc.querySelector("form,[action],[formaction]"))throw Error("Invalid submission target");
        for(const use of doc.querySelectorAll("svg use")){
          const refs=[use.getAttribute("href"),use.getAttribute("xlink:href")].filter(value=>value!==null);
          if(refs.length!==1 || !/^#[a-z_][\w.:-]*$/i.test(refs[0]) || !doc.getElementById(refs[0].slice(1)))
            throw Error("Invalid local SVG reference");
        }
        return doc.documentElement.scrollWidth<=doc.documentElement.clientWidth+1;
      });
      if(!before.trim() || !await fits())throw Error("Invalid layout");
      await button.click();
      for(let n=0;n<20 && await body.innerText()===before;n++)await page.waitForTimeout(100);
      const after=await body.innerText();
      if(!after.trim() || before===after || !await fits() || unexpected || page.url()!==target)throw Error("Interaction failed");
      if(architecture){
        const toggle=body.locator("button[data-demo-architecture]");
        const flow=body.locator("[data-demo-flow]");
        if(await flow.isVisible() || !await toggle.isVisible())throw Error("Customer view unavailable");
        // Confirm may be replaced by a receipt and Undo. Verify the visible
        // post-action state survives the round trip, not the original button.
        const customerText=async()=>{
          const label=(await toggle.innerText()).trim();
          return (await body.innerText()).replace(label,"").replace(/\s+/g," ").trim();
        };
        const confirmed=await customerText();
        await toggle.click();
        await flow.waitFor({state:"visible"});
        const explanation=await flow.innerText();
        if(!/proposed architecture/i.test(explanation) || explanation.trim().length<50 || !await fits())
          throw Error("Incomplete architecture view");
        await toggle.click();
        await flow.waitFor({state:"hidden"});
        if(!confirmed || !await toggle.isVisible() || await customerText()!==confirmed ||
           unexpected || !await fits())throw Error("Cannot return to customer view");
      }
      await page.close();
    }
  }finally{await browser.close();}
}

export async function report(delivery,phase,fields={}){
  for(let attempt=0;attempt<4;attempt++){
    if(attempt)await new Promise(resolve=>setTimeout(resolve,600*2**attempt));
    try{
      const res=await fetch(delivery.origin+"/delivery-events/"+delivery.id,{
        method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),
        headers:{Authorization:"Bearer "+delivery.key,"Content-Type":"application/json"},
        body:JSON.stringify({phase,...fields})
      });
      if(res.status===429 || res.status===408 || res.status>=500)throw Error("Unavailable");
      if(!res.ok)break;
      const job=await res.json();
      if(job.phase!==phase)break;
      return job;
    }catch{ /* Retrying a status event never resubmits the build. */ }
  }
  throw Error("Delivery not confirmed");
}
