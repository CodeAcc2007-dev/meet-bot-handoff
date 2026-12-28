function enqueueSales(path, body, {id, owner, tabId}) {
  return chrome.runtime.sendMessage({type:"meet-bot:queue", path, body, session:{id, owner, tabId}}).then(result => {
    if (!result?.ok) throw new Error("The transcript could not be saved to this device.");
  });
}
const extensionWorker = chrome.runtime.getURL("background.js");
const idleState = { phase: "idle", interim: "", turn: "", message: "" };
let capture;

function update(session, fields) {
  session.state = { ...session.state, ...fields };
  void chrome.runtime.sendMessage({
    type: "meet-bot:audio-state",
    tabId: session.tabId,
    state: session.state
  }).catch(() => {});
}

async function stop(tabId, error) {
  if (capture?.tabId !== tabId) return;
  const session = capture;
  if (session.stopping) return;
  session.stopping = true;
  clearTimeout(session.drainTimeout);
  clearTimeout(session.connectTimeout);
  clearTimeout(session.finishTimeout);
  clearTimeout(session.renewTimer);
  clearTimeout(session.audioCheck);
  session.mic?.getTracks().forEach(track => track.stop());
  session.stream?.getTracks().forEach(track => track.stop());
  if (session.audio?.state !== "closed") void session.audio?.close().catch(() => {});
  if (session.socket?.readyState < WebSocket.CLOSING) session.socket.close();
  // A final packet can be followed immediately by finished. Wait for its
  // local storage acknowledgement before queuing /end and reporting success.
  await session.writes;
  error = session.writeError || session.drainError || error;
  if (session.started) {
    try { await enqueueSales("/" + session.id + "/end", {debrief:true}, session); }
    catch { error = "Ending the local meeting record failed. Check available device storage."; }
  }
  capture = undefined;
  update(session, { ...idleState, health:"", gptStatus:"", action: null, suggestion: null, meetingId: session.started ? session.id : null, syncError: session.state.syncError || "", ...(error ? { phase: "error", message: error } : {}) });
}

function openRelay(session, encoder, opening = []) {
  const offset = (session.bytesSent || 0) / (32000*session.channels);
  let rotating = false;
  let ready = false;
  function send(packet) {
    socket.send(packet);
    session.bytesSent = (session.bytesSent || 0) + packet.byteLength;
  }
  const relay = new URL(session.relayUrl);
  relay.searchParams.set("live",session.id);
  relay.searchParams.set("offset",String(offset));
  relay.searchParams.set("mic",session.mic ? "1" : "0");
  relay.searchParams.set("channels",String(session.channels));
  relay.searchParams.set("language",session.language);
  const socket = new WebSocket(relay.href);
  session.socket = socket;
  session.encoder = encoder;
  session.writes ??= Promise.resolve();
  function finishRelay() {
    if (session.finishSent || !session.finishPending || !ready || rotating || !session.drained) return;
    if (socket.readyState !== WebSocket.OPEN) return;
    session.finishSent = true;
    socket.send(JSON.stringify({type:"finish"}));
  }
  session.finishRelay = finishRelay;
  session.connectTimeout = setTimeout(() => stop(session.tabId, "Transcription took too long to connect. Try again."), 10_000);

  // Hold the opening audio in memory while the authenticated relay connects.
  // Bound the buffer to 16 seconds of PCM across rollover and reconnect.

  encoder.port.onmessage = ({ data }) => {
    if (capture !== session || session.stopping || session.drained) return;
    if (data === "flushed") {
      clearTimeout(session.drainTimeout);
      session.drained = true;
      finishRelay();
      return;
    }
    if(!session.heard && new Int16Array(data).some(sample=>Math.abs(sample)>450)){
      session.heard=true;
      if(session.state.health?.startsWith("No audio"))update(session,{health:""});
    }
    if (!ready || rotating) {
      if (opening.length < 160) opening.push(data);
      else stop(session.tabId, "Transcription took too long to connect. Try again.");
      return;
    }
    if ((!session.finishPending && session.state.phase !== "live") || socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount > 512_000*session.channels) {
      stop(session.tabId, "The audio connection could not keep up. Start transcription again.");
      return;
    }
    send(data);
  };

  socket.onmessage = async ({ data }) => {
    if (capture !== session || session.stopping || session.socket !== socket) return;
    let packet;
    try {
      packet = JSON.parse(data);
    } catch (error) {
      return;
    }
    if (packet?.type === "ready") {
      clearTimeout(session.connectTimeout);
      try { if (!session.started) await enqueueSales("", { id: session.id, title: session.title, liveGPT:true }, session); }
      catch { stop(session.tabId, "Local storage is unavailable. Free space before starting a call."); return; }
      session.started = true;
      if (capture !== session || session.stopping) { await enqueueSales("/" + session.id + "/end", {debrief:true}, session); return; }
      if (socket.readyState !== WebSocket.OPEN) return;
      ready = true;
      for (const packet of opening) send(packet);
      opening.length = 0;
      if (session.finishPending) {
        finishRelay();
        return;
      }
      session.rotating = false;
      update(session, { phase: "live", health:"", meetingId: session.id, includeMic: Boolean(session.mic) });
      // Finish this segment ahead of the hosted function timeout. Keep the
      // encoder running while we collect the final words and exchange tickets.
      if(!session.audioCheck)session.audioCheck=setTimeout(()=>{
        if(capture===session && !session.heard && !session.state.turn)
          update(session,{health:session.mic?"No audio detected yet. Check your system microphone.":"No audio from this tab. Enable your microphone to include yourself."});
      },10000);
      // The loopback process has no serverless lifetime. Keep the same
      // socket through planning, presentation and long periods of silence.
      if (relay.origin !== "ws://127.0.0.1:4174") session.renewTimer = setTimeout(() => {
        if (capture !== session || session.state.phase !== "live" || socket.readyState !== WebSocket.OPEN) return;
        rotating = session.rotating = true;
        update(session,{health:"Renewing transcription…"});
        socket.send(JSON.stringify({type:"finish"}));
        session.connectTimeout = setTimeout(() => stop(session.tabId,"Could not renew transcription. Please restart."),15000);
      }, 250_000);
    } else if (packet?.type === "finished") {
      if (!rotating) return stop(session.tabId);
      socket.onclose = socket.onerror = null;
      socket.close();
      try {
        const reply = await chrome.runtime.sendMessage({type:"meet-bot:renew",owner:session.owner});
        if (capture !== session || session.stopping) return;
        if (!reply?.ticket) throw Error("Ticket unavailable");
        const url = new URL(session.relayUrl);
        url.searchParams.set("ticket",reply.ticket);
        session.relayUrl = url.href;
        clearTimeout(session.connectTimeout);
        openRelay(session,encoder,opening);
      } catch (error) {
        if (capture === session) stop(session.tabId,"Could not renew transcription. Check the workspace connection and start again.");
      }
    } else if (packet?.type === "cue" && packet.turnId === session.latestRelay) {
      if (packet.saveError) update(session,{gptStatus:packet.saveError});
      else update(session,{suggestion:packet.suggestion || null,gptStatus:packet.warning || ""});
    } else if (packet?.type === "cue" && packet.suggestion?.kind==="gpt") {
      update(session,{historyCue:packet.suggestion});
    } else if (packet?.type === "health" && typeof packet.text === "string") {
      update(session, { health: packet.text });
    } else if (packet?.type === "error" && typeof packet.text === "string") {
      stop(session.tabId, packet.text);
    } else if ((session.state.phase === "live" || session.state.phase === "finishing") && typeof packet?.text === "string") {
      if (packet.type === "turn") {
        try {
          session.latestRelay=packet.turnId;
          if (packet.turnId) update(session,{suggestion:null,gptStatus:""});
          const speaker=packet.speaker || (session.mic ? "Call audio" : "Meet participants");
          const turnId=packet.turnId || crypto.randomUUID();
          session.writes = session.writes.then(() => enqueueSales("/" + session.id + "/turns", {
            id: turnId, text: packet.text, start: offset + (packet.start ?? 0), speaker,
            phrases: packet.phrases?.map(p=>({...p,start:offset+p.start,end:offset+p.end}))
          }, session)).catch(() => {
            session.writeError = "Device storage is full or unavailable. Check the transcript for missing words.";
          });
          await session.writes;
          if (capture !== session || session.stopping) return;
          if (session.writeError) return stop(session.tabId,session.writeError);
          update(session, { turnId, speaker, turn: packet.text, verify:packet.verify, interim: "" });
        } catch (error) {
          if (capture === session) stop(session.tabId, "Device storage is full or unavailable. Transcription stopped before additional speech was captured.");
        }
      }
      if (packet.type === "interim") update(session, { interim: packet.text });
    }
  };
  socket.onerror = () => {
    if (capture === session) stop(session.tabId, "Could not reach the workspace transcription service. Check the connection and try again.");
  };
  socket.onclose = () => {
    if (capture === session) stop(session.tabId, "Transcription disconnected. Start it again to resume.");
  };
}

async function start(message) {
  const {tabId, streamId, includeMic, relayUrl} = message;
  if (capture) return { error: "Transcription is already active in a tab." };
  const session = { ...message.session, channels:includeMic?2:1, language:message.language, relayUrl, state: idleState };
  capture = session;
  update(session, { phase: "connecting", includeMic });

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
      video: false
    });
    if (capture !== session) {
      stream.getTracks().forEach(track => track.stop());
      return;
    }
    session.stream = stream;
    stream.getAudioTracks()[0].addEventListener("ended", () => {
      if (capture === session) finishCapture(tabId);
    }, { once: true });

    const audio = new AudioContext({ sampleRate: 16000 });
    session.audio = audio;
    const source = audio.createMediaStreamSource(stream);
    source.connect(audio.destination);
    await audio.resume();
    await audio.audioWorklet.addModule(chrome.runtime.getURL("pcm-worklet.js"));
    if (capture !== session) return;

    const encoder = new AudioWorkletNode(audio, "meet-bot-pcm", {
      numberOfInputs: session.channels,
      processorOptions: {channels:session.channels},
      channelCount: 1,
      channelCountMode: "explicit",
      numberOfOutputs: 0
    });
    source.connect(encoder);
    if (includeMic) {
      let mic;
      // Only bypass echo control when the user explicitly chooses headphones.
      const constraints=message.headphones===true
        ? {echoCancellation:false,noiseSuppression:false,autoGainControl:false}
        : {echoCancellation:true,noiseSuppression:true};
      try { mic = await navigator.mediaDevices.getUserMedia({audio:constraints}); }
      catch(error){
        if(capture!==session)return;
        const permission=error.name==="NotAllowedError" || error.name==="PermissionDeniedError";
        const reason=permission?"Allow the Meet Bot microphone in the permission window, then start again.":"Could not open the microphone. Check your input device or uncheck Include my microphone.";
        await stop(tabId,reason);
        return {error:reason,needMicPermission:permission};
      }
      if (capture !== session) { mic.getTracks().forEach(track => track.stop()); return; }
      session.mic = mic;
      mic.getAudioTracks()[0].addEventListener("ended", () => {
        if (capture === session) stop(tabId, "The salesperson’s microphone disconnected. Start again to resume.");
      }, { once: true });
      // Input 1 stays separate from the tab and never goes to the speakers.
      audio.createMediaStreamSource(mic).connect(encoder,0,1);
    }
    openRelay(session, encoder);
  } catch (error) {
    if (capture === session) stop(tabId, "Could not open tab audio (" + error.name + "). Reopen Meet Bot from the toolbar and try again.");
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "meet-bot:audio" || sender.id !== chrome.runtime.id || sender.url !== extensionWorker) return false;
  if (message.type === "start") {
    void start(message).then(result => sendResponse(result || {}));
    return true;
  }
  if (message.type === "saved" && capture?.id === message.meetingId) update(capture, message.fields);
  if (message.type === "active") sendResponse({running: Boolean(capture)});
  if (message.type === "finish") finishCapture(message.tabId);
  if (message.type === "stop") { stop(message.tabId).then(() => sendResponse({})); return true; }
  if (["finish","saved"].includes(message.type)) sendResponse({});
  if (message.type === "status") sendResponse(capture?.tabId === message.tabId ? capture.state : idleState);
  return false;
});


function finishCapture(tabId) {
  if (capture?.tabId === tabId) {
    const session = capture;
    if (session.stopping || session.finishPending) return;
    if (session.socket && (session.rotating || session.socket.readyState <= WebSocket.OPEN)) {
      session.finishPending = true;
      clearTimeout(session.renewTimer);
      update(session, {phase:"finishing", health:""});
      session.mic?.getTracks().forEach(track => track.stop());
      session.stream?.getTracks().forEach(track => track.stop());
      // Worklet messages are ordered. Drain the last partial 100 ms block
      // before finalizing, including while the relay is still connecting.
      session.drainTimeout = setTimeout(() => {
        if (capture !== session || session.stopping || session.drained) return;
        session.drainError = "Audio capture stopped responding. Check the last words in the transcript.";
        session.drained = true;
        session.finishRelay();
      },500);
      session.encoder.port.postMessage("flush");
      session.finishTimeout = setTimeout(() => stop(session.tabId,"Timed out saving final words. Check the meeting record."),session.rotating ? 18000 : 16000);
    } else if (session.state.phase !== "finishing") stop(tabId);
  }
}
