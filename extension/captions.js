// Group calls and Firefox sessions use visible Meet captions. Read only the caption region while a call is active.
(() => {
  if (globalThis.meetBotCaptionReader) return;
  globalThis.meetBotCaptionReader = true;
  const api = globalThis.browser || globalThis.chrome;
  let active;
  const regionSelector = '[role="region"][aria-label="Captions" i]';

  function readRows(region) {
    if (!region) return [];
    let parent = region;
    // Meet sometimes wraps the entire list in a single additional container.
    while (parent.children.length === 1 && parent.firstElementChild.children.length &&
      parent.firstElementChild.firstElementChild?.children.length > 1 &&
      !parent.firstElementChild.querySelector(":scope > img")) parent = parent.firstElementChild;
    return [...parent.children].flatMap(row => {
      const lines = row.innerText.split(/\n+/).map(line => line.trim()).filter(Boolean);
      if (!lines.length) return [];
      const hasName = lines.length > 1 && lines[0].length <= 65 && !/[.!?]$/.test(lines[0]);
      return [{row,speaker:hasName ? lines.shift() : "Meet participant",text:lines.join(" ")}];
    });
  }
  function send(session, fields) {
    return api.runtime.sendMessage({type:"meet-bot:caption",id:session.id,...fields}).then(reply => {
      if (!reply?.ok) throw new Error(reply?.error || "The workspace did not save the caption.");
    });
  }
  // Meet revises punctuation, case and whitespace as a row grows. Compare
  // complete words, including Hindi vowel signs, but return the original suffix.
  function continuation(before, after, baseline = false) {
    if (!before) return after;
    if (before === after) return "";
    const tokens = line => line.matchAll(/\p{N}+(?:,\p{N}+)+|[\p{L}\p{M}\p{N}]+/gu);
    const normalize = word => word.toLowerCase().replaceAll(",","");
    const current = tokens(after);
    let end = 0;
    for (const token of tokens(before)) {
      const next = current.next().value;
      if (!next) return;
      const word=normalize(token[0]), revised=normalize(next[0]);
      // The last pre-start word can still be forming as consent is given.
      if (word !== revised && !(baseline && revised.startsWith(word) &&
        !/[\p{L}\p{N}]/u.test(before.slice(token.index+token[0].length)))) return;
      end = next.index + next[0].length;
    }
    return after.slice(end).replace(/^[\s.,!?;:।॥]+/u,"");
  }
  function flush(session, item) {
    if (item.sent === item.text) return;
    // One Meet row often grows after a pause. Only send its new words on the next pause.
    const suffix = continuation(item.sent,item.text,item.baseline);
    // Never fall back to an entire revised row that includes pre-start text.
    let words = suffix ?? (item.baseline ? "" : item.text);
    while (words) {
      let end = Math.min(words.length,8000);
      if (end < words.length) {
        const space = words.lastIndexOf(" ",end);
        if (space > 0) end = space;
        else if (/[\ud800-\udbff]/.test(words[end-1])) end--;
      }
      session.pending.push({turnId:crypto.randomUUID(),speaker:item.speaker,ambiguous:item.ambiguous,overlap:item.overlap,text:words.slice(0,end),start:item.start});
      words = words.slice(end).trimStart();
    }
    item.sent = item.text;
  }
  function deliver(session) {
    if (session.delivery) return session.delivery;
    session.delivery = (async () => {
      while (session.pending.length) {
        await send(session,session.pending[0]);
        session.pending.shift();
      }
    })().finally(() => {session.delivery = undefined;});
    return session.delivery;
  }
  function snapshot(session, baseline = false, finishing = false) {
    if (session.stopped) return;
    const region = document.querySelector(regionSelector);
    if (region !== session.region) {
      session.observer.disconnect();
      session.region = region;
      if (region) session.observer.observe(region,{childList:true,subtree:true,characterData:true});
    }
    const now = performance.now();
    const visible = readRows(region);
    const present = new Set(visible.map(entry => entry.row));
    // Queue removed and recycled rows with live ones before ordering them by first sight.
    const closed=[];
    const names=visible.map(entry=>entry.speaker.normalize("NFC").toLowerCase().replace(/\s+/g," "));
    const ambiguous=new Set(names.filter((name,i)=>names.indexOf(name)!==i));
    for (const [index,{row,speaker,text}] of visible.entries()) {
      let item = session.rows.get(row);
      if (!item) {
        // React can replace a row without changing its words. Carry its position in the transcript across the redraw.
        const replaced = [...session.rows].find(([old, last]) => !present.has(old) && last.speaker === speaker &&
          (continuation(last.text,text,last.baseline) !== undefined || last.baseline));
        if (replaced) {
          session.rows.delete(replaced[0]);
          item = replaced[1];
          session.rows.set(row,item);
        }
      }
      if (!item || item.speaker !== speaker) {
        if (item) closed.push(item);
        item = {speaker,text,baseline,sent:baseline ? text : "",start:(now-session.began)/1000,changed:now};
        session.rows.set(row,item);
      } else if (text !== item.text) {
        // A completed sentence can resume in the same DOM row after a reply.
        // Preserve unfinished phrases and punctuation revisions as a single caption.
        if (item.sent !== item.text && /[.!?।]$/.test(item.text) && continuation(item.text,text) &&
            [...session.rows.values(),...session.closed,...closed].some(other=>
              other.speaker!==speaker && other.changed>item.changed && other.changed<now)) {
          closed.push({...item});
          item.sent=item.text;
        }
        if (item.sent === item.text) {
          item.start = (now - session.began) / 1000;
          item.overlap=false;
        }
        item.text = text;
        item.changed = now;
      }
      if(ambiguous.has(names[index]))item.ambiguous=true;
    }
    for (const [row,item] of session.rows) {
      if (present.has(row)) continue;
      closed.push(item);
      session.rows.delete(row);
    }
    // A short interruption can settle before a longer, earlier caption.
    // Hold it until the earlier row settles or leaves the screen.
    session.closed.push(...closed);
    const ordered=[...session.closed,...session.rows.values()].sort((a,b)=>a.start-b.start);
    if(session.group && !session.warming && ordered.some(item=>item.sent!==item.text)){
      session.warming=true;
      void send(session,{speaking:true}).catch(()=>{});
    }
    let priorChange=-1;
    for(const item of ordered){
      if(item.sent===item.text)continue;
      if(priorChange>=item.start)item.overlap=true;
      priorChange=Math.max(priorChange,(item.changed-session.began)/1000);
    }
    for(const item of ordered){
      if(item.sent===item.text)continue;
      if(!finishing && !session.closed.includes(item) && now-item.changed<=1100)break;
      flush(session,item);
    }
    session.warming=ordered.some(item=>item.sent!==item.text);
    session.closed=session.closed.filter(item=>item.sent!==item.text);
    if (session.pending.length) void deliver(session).catch(() => {
      void send(session,{health:"Caption saving is paused. Keep the call tab open while Meet Bot retries."}).catch(() => {});
    });
    const note = region ? "" : "Turn on captions in Meet. Waiting for the Captions panel…";
    if (note !== session.note) {
      session.note = note;
      void send(session,{health:note}).catch(() => {});
    }
  }
  api.runtime.onMessage.addListener((message,sender,respond) => {
    if (sender.id !== api.runtime.id) return false;
    if (message.type === "meet-bot:captions-start") {
      if (active) {respond({started:false});return false;}
      const session = {id:message.id,group:message.group,began:performance.now(),rows:new Map(),pending:[],closed:[],region:null,
        observer:new MutationObserver(() => snapshot(session))};
      active = session;
      snapshot(session,true);
      session.timer = setInterval(() => snapshot(session),550);
      respond({started:true});
    }
    if (message.type === "meet-bot:captions-stop" && active) {
      const session = active;
      snapshot(session,false,true);
      // Freeze the consent boundary even if queued writes need a retry.
      session.stopped = true;
      clearInterval(session.timer);
      session.observer.disconnect();
      deliver(session).then(() => {
        active = undefined;
        respond({stopped:true});
      },error => respond({error:error.message}));
      return true;
    }
    return false;
  });
})();
