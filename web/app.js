if (document.body.dataset.auth === "legacy") await import("/connection.js");
import { approveRequest, createRequest, findThreshold } from "/approval.js";
import { api, routeWorkspace, paintGuidance } from "/sales-workspace.js";
import { waveformPlayer } from "/waveform.js";

const byId = id => document.getElementById(id);
const speechHealth = byId("speech-health");
const callState = byId("call-state");
const runButton = byId("run-call");
const turns = byId("turns");
const draft = byId("draft");
const scriptButton = byId("play-script");
const audio = byId("sample-audio");
const seek = byId("seek");
const listen = byId("listen");
const script = byId("script-turns");
const speakers = [...script.children].map(row => ({
  start: Number(row.dataset.start),
  name: row.querySelector("h3").textContent,
}));

const sleep = time => new Promise(resolve => setTimeout(resolve, time));

let activeCall;
let sample,sampleReady;
let finalized = [];
let configuration;
let request;

function clock(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return Math.floor(whole / 60) + ":" + String(whole % 60).padStart(2, "0");
}

const waveform = waveformPlayer({
  base: byId("wave-base"), ink: byId("wave-ink"), playhead: byId("playhead"),
  range: seek, ghost: byId("ghost"), preview: byId("time-preview"), track: byId("scrubber"),
  elapsed: byId("elapsed"), format: clock,
});

const sidebar = byId("sidebar");
const sidebarButton = byId("toggle-sidebar");
const openNav = byId("mobile-bar").querySelector("button");
const mobile = matchMedia("(max-width: 767px)");
const main = document.querySelector("main");
function updateNavigation(open = false) {
  const small = !mobile.matches && localStorage.getItem("meet-sidebar") === "small";
  document.body.dataset.rail = small ? "small" : "full";
  document.body.classList.toggle("nav-open", open);
  main.inert = open;
  byId("mobile-bar").inert = open;
  byId("curtain").hidden = !open;
  openNav.setAttribute("aria-expanded", String(open));
  const label = mobile.matches ? "Close navigation" : small ? "Expand sidebar" : "Collapse sidebar";
  sidebarButton.setAttribute("aria-label",label);
  sidebarButton.title = label;
  if (open) sidebarButton.focus();
}
function toggleNavigation() {
  if (mobile.matches) {
    const open = !document.body.classList.contains("nav-open");
    updateNavigation(open);
    if (!open) openNav.focus();
  } else {
    localStorage.setItem("meet-sidebar",document.body.dataset.rail === "small" ? "full" : "small");
    updateNavigation();
  }
}
sidebarButton.onclick = openNav.onclick = byId("curtain").onclick = toggleNavigation;
sidebar.addEventListener("click",event => {
  if (mobile.matches && event.target.closest("a")) updateNavigation();
});
mobile.addEventListener("change", () => updateNavigation());
document.addEventListener("keydown", event => {
  if (document.body.classList.contains("client-mode")) return;
  const shortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "b" &&
    !event.target.closest("input,textarea,[contenteditable]");
  if (shortcut || (event.key === "Escape" && document.body.classList.contains("nav-open"))) {
    event.preventDefault();
    toggleNavigation();
  }
});
updateNavigation();

async function showConnection() {
  const section = byId("openai-connection");
  section.className = "setup-block";
  const heading = document.createElement("h2");
  heading.textContent = "OpenAI";
  const detail = document.createElement("p");
  section.replaceChildren(heading,detail);
  try {
    const result = await api("/api/connection/openai");
    detail.textContent = result.configured
      ? result.model.replace(/^gpt-([\d.]+)-/, "GPT-$1 ") + " · $" + result.accountedUsd.toFixed(5) + " counted toward the $" + result.limitUsd + " test cap. Live suggestions use OpenAI on every finalized sales turn."
      : "Add OPENAI_API_KEY to the server environment and restart to enable GPT suggestions.";
  } catch (error) { detail.textContent = error.message; }
}

function showView(moveFocus = false) {
  const [requested, id] = location.hash.slice(1).split("/");
  const route = requested==="presentation" ? "slides" : document.getElementById(requested)?.hasAttribute("data-view") ? requested : "projects";
  document.body.classList.toggle("client-mode", route === "demo");
  if (route === "studio")void loadSample();
  if (route === "setup" && document.body.dataset.auth === "signed-in") void showConnection();
  if (document.body.classList.contains("nav-open")) updateNavigation();
  routeWorkspace(route, id);
  for (const view of document.querySelectorAll("[data-view]")) view.hidden = view.id !== route;
  for (const link of sidebar.querySelectorAll("nav a,.sidebar-bottom a")) {
    if (link.hash === "#" + ({project:"projects", record: "meetings", slides:requested==="presentation"?"presentation":"meetings", workflow: "projects"}[route] || route)) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  delete document.body.dataset.routing;
  if (moveFocus) {
    window.scrollTo(0, 0);
    byId(route).querySelector("h1").focus({ preventScroll: true });
  }
}
showView();
window.addEventListener("hashchange", () => showView(true));

function loadSample(){return sampleReady??= (async () => {
  const response = await fetch("/mock-call.wav");
  if (!response.ok) throw new Error("Could not load the sample conversation.");
  const offline = new OfflineAudioContext(1, 16000, 16000);
  sample = await offline.decodeAudioData(await response.arrayBuffer());
  waveform.load(sample.getChannelData(0), sample.duration);
  byId("duration").textContent = clock(sample.duration);
})().catch(error => {
  byId("call-message").textContent = error.message || "Could not load the sample conversation.";
  runButton.disabled = scriptButton.disabled = true;
});
}

function playbackIcon() {
  const playing = !audio.paused && !audio.ended;
  listen.setAttribute("aria-label", playing ? "Pause sample audio" : "Play sample audio");
  listen.querySelector("path").setAttribute("d", playing ? "M6 4h3v12H6zm5 0h3v12h-3z" : "M6 4l10 6-10 6z");
}
for (const event of ["play", "pause", "ended"]) audio.addEventListener(event, playbackIcon);
audio.addEventListener("timeupdate", () => {
  if (!activeCall) waveform.draw(audio.currentTime);
});
listen.addEventListener("click", () => {
  if (!audio.paused) audio.pause();
  else void audio.play().catch(() => setCallState("error", "Audio unavailable", "Could not play the sample audio."));
});
seek.addEventListener("input", () => {
  if (activeCall || !Number.isFinite(audio.duration)) return;
  const time = seek.valueAsNumber;
  audio.currentTime = time;
  waveform.draw(time);
});

function setCallState(state, label, message = "") {
  callState.textContent = label;
  callState.dataset.state = state;
  byId("call-message").textContent = message;
}

// Serialize transcript writes while the audio continues playing. Each turn has a
// stable ID so retrying a lost response cannot duplicate the meeting record.
let latestRun;
function queueWrite(run, url, body, onSaved) {
  run.pending.push({url, body, onSaved});
  void flush(run);
}
async function flush(run) {
  if (run.saving) return;
  run.saving = true;
  try {
    while (run.pending.length) {
      const {url, body, onSaved} = run.pending[0];
      const meeting = await api(url, "POST", body);
      run.pending.shift();
      if (latestRun === run) {
        paintGuidance(meeting);
        byId("save-status").textContent = "";
        if (url.endsWith("/turns") && meeting.liveGPT && !meeting.suggestions.some(s=>s.turnId===body.id)) {
          run.latestTurn=body.id;
          void updateGuidance(run,meeting,body.id);
        } else run.latestTurn=undefined;
        onSaved?.();
      }
    }
  } catch (error) {
    if (latestRun === run) {
      const retry = document.createElement("button");
      retry.className = "text-button";
      retry.textContent = "Retry saving";
      retry.onclick = () => flush(run);
      byId("save-status").replaceChildren("Call record pending. " + error.message + " ", retry);
    }
  } finally {
    run.saving = false;
  }
}
async function updateGuidance(run,meeting,turnId) {
  const target=byId("live-suggestion");
  target.textContent="Thinking…";
  try{
    const result=await api(run.route+"/live-suggestion","POST",{turnId});
    if(latestRun!==run || run.latestTurn!==turnId)return;
    if(!result.suggestion){target.textContent=result.warning;return;}
    meeting.suggestions.push(result.suggestion);
    paintGuidance(meeting);
  }catch(error){
    if(latestRun===run && run.latestTurn===turnId)target.textContent="Transcript saved. "+error.message;
  }
}
function appendTurn(run, text, elapsed) {
  finalized.push(text);
  const item = document.createElement("li");
  const label = document.createElement("time");
  label.textContent = clock(elapsed);
  const content = document.createElement("div");
  const speaker = document.createElement("h3");
  speaker.textContent = speakers.findLast(person => elapsed + 0.18 >= person.start)?.name ?? "Speaker";
  const body = document.createElement("p");
  body.textContent = text;
  content.append(speaker, body);
  item.append(label, content);
  turns.append(item);
  byId("transcript-empty").hidden = true;
  draft.textContent = "";
  queueWrite(run, run.route + "/turns", {id: crypto.randomUUID(), text, speaker: speaker.textContent, start: elapsed});
}

function finishCall(run, state, label, message) {
  if (activeCall !== run) return;
  activeCall = undefined;
  clearTimeout(run.connectTimeout);
  clearTimeout(run.finishTimeout);
  if (run.source) run.source.stop();
  run.timers?.forEach(clearTimeout);
  if (run.scripted) audio.pause();
  if (run.route) queueWrite(run, run.route + "/end", {}, () => {
    byId("saved-record").href = "#record/" + run.id;
    byId("saved-record").hidden = false;
  });
  if (run.context.state !== "closed") void run.context.close().catch(() => {});
  if (run.socket?.readyState < WebSocket.CLOSING) run.socket.close();
  listen.disabled = false;
  seek.disabled = false;
  if (Number.isFinite(audio.duration)) audio.currentTime = seek.valueAsNumber;
  runButton.disabled = scriptButton.disabled = false;
  scriptButton.textContent = "Run rehearsal";
  runButton.querySelector("span").textContent = "Test live transcription";
  runButton.querySelector("svg path").setAttribute("d", "M5 3.25v9.5L13 8 5 3.25Z");
  draft.textContent = "";
  byId("transcript-empty").hidden = true;
  if (!finalized.length) script.hidden = false;
  setCallState(state, label, message);
}

async function streamSample(run) {
  const source = run.context.createBufferSource();
  run.source = source;
  source.buffer = sample;
  source.connect(run.context.destination);
  source.start();
  run.started = performance.now();
  const samples = sample.getChannelData(0);
  for (let offset = 0; offset < samples.length; offset += 1600) {
    if (activeCall !== run || run.finishing) return;
    if (run.socket.bufferedAmount > 32_000) throw new Error("The sample stream could not keep up. Run it again.");
    const length = Math.min(1600, samples.length - offset);
    const packet = new DataView(new ArrayBuffer(length * 2));
    for (let i = 0; i < length; i++) {
      const value = Math.max(-1, Math.min(1, samples[offset + i]));
      packet.setInt16(i * 2, value < 0 ? value * 32768 : value * 32767, true);
    }
    run.socket.send(packet.buffer);
    waveform.draw((offset + length) / 16000);
    await sleep(Math.max(0, run.started + (offset + length) / 16 - performance.now()));
  }
  requestFinish(run, false);
}

function requestFinish(run, stopped) {
  if (activeCall !== run || run.finishing) return;
  if (run.scripted || run.socket?.readyState !== WebSocket.OPEN || !run.source) {
    finishCall(run, "idle", "Stopped", "");
    return;
  }
  run.finishing = true;
  run.stopped = stopped;
  if (stopped) run.source.stop();
  setCallState("live","Finishing transcript");
  run.socket.send(JSON.stringify({type:"finish"}));
  run.finishTimeout = setTimeout(() => finishCall(run,"error","Finalization timed out","The last words may be missing."),5000);
}

async function startCall(scripted) {
  if (activeCall) {
    requestFinish(activeCall,true);
    return;
  }
  if (latestRun?.pending.length) {
    byId("call-message").textContent = "Finish saving the previous rehearsal before starting another.";
    void flush(latestRun);
    return;
  }
  const run = { context: new AudioContext({ sampleRate: 16000 }), pending: [], id: crypto.randomUUID(), scripted, timers: [] };
  latestRun = run;
  byId("saved-record").hidden = true;
  byId("live-actions").replaceChildren();
  byId("live-coach").replaceChildren();
  byId("live-suggestion").textContent = "Listening for the first question…";
  activeCall = run;
  finalized = [];
  audio.pause();
  listen.disabled = true;
  seek.disabled = true;
  waveform.hidePreview();
  waveform.draw(0);
  script.hidden = true;
  turns.replaceChildren();
  draft.textContent = "";
  byId("transcript-empty").hidden = false;

  byId("elapsed").textContent = "0:00";
  scriptButton.disabled = !scripted;
  runButton.disabled = scripted;
  if (scripted) scriptButton.textContent = "Stop rehearsal";
  else runButton.querySelector("span").textContent = "Stop transcription";
  runButton.querySelector("svg path").setAttribute("d", "M4 4h8v8H4z");
  setCallState("connecting", "Connecting");
  try {
    await Promise.all([run.context.resume(), loadSample()]);
    if (activeCall !== run) return;
    if (!sample) throw new Error("Could not load the sample conversation.");
    await api("/api/sales/meetings", "POST", {id: run.id, source:"rehearsal", liveGPT:true, title: "Purchase approvals · rehearsal"});
    run.route = "/api/sales/meetings/" + run.id;
    if (activeCall !== run) {
      queueWrite(run, run.route + "/end", {});
      return;
    }
    if (scripted) {
      setCallState("live", "Scripted rehearsal");
      const source = run.context.createBufferSource();
      source.buffer = sample;
      source.connect(run.context.destination);
      run.source = source;
      run.started = performance.now();
      source.start();
      for (const row of script.children) {
        const stamp = Number(row.dataset.start);
        run.timers.push(setTimeout(() => appendTurn(run, row.querySelector("p").textContent, stamp), stamp * 1000));
      }
      const tick = () => {
        if (activeCall !== run) return;
        waveform.draw(Math.min(sample.duration, (performance.now() - run.started) / 1000));
        requestAnimationFrame(tick);
      };
      tick();
      source.onended = () => finishCall(run, "complete", "Complete", "");
      return;
    }
    const url = new URL("/api/transcription", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    if (document.body.dataset.auth === "signed-in") {
      const {ticket} = await api("/api/auth/ws-ticket", "POST", {});
      if (activeCall !== run) return;
      url.searchParams.set("ticket", ticket);
    }
    run.socket = new WebSocket(url);
    run.connectTimeout = setTimeout(() => finishCall(run, "error", "Connection timed out", "Try the sample again."), 10_000);
    run.socket.onmessage = ({ data }) => {
      if (activeCall !== run) return;
      let event;
      try { event = JSON.parse(data); } catch { return; }
      if (event.type === "ready" && !run.source) {
        clearTimeout(run.connectTimeout);
        setCallState("live", "Transcribing");
        void streamSample(run).catch(error => finishCall(run, "error", "Stream error", error.message));
      } else if (event.type === "finished") {
        if (finalized.length || run.stopped) finishCall(run, run.stopped ? "idle" : "complete", run.stopped ? "Stopped" : "Complete", "");
        else finishCall(run,"error","No transcript","Deepgram returned no finalized speech. Run the sample again.");
      } else if (event.type === "health") {
        byId("call-message").textContent = event.text || "";
      } else if (event.type === "error") {
        finishCall(run, "error", "Unavailable", event.text);
      } else if (event.type === "interim") {
        byId("transcript-empty").hidden = true;
        draft.textContent = event.text;
      } else if (event.type === "turn") {
        appendTurn(run, event.text, Number.isFinite(event.start) ? event.start : (performance.now() - run.started) / 1000);
      }
    };
    run.socket.onerror = () => finishCall(run, "error", "Could not connect", "Stop transcription in any open Meet tab, then retry the sample.");
    run.socket.onclose = () => finishCall(run, "error", "Disconnected", "Run the sample again to reconnect.");
  } catch (error) {
    finishCall(run, "error", "Unavailable", error.message);
  }
}
runButton.addEventListener("click", () => startCall(false));
scriptButton.addEventListener("click", () => startCall(true));

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 });

byId("load-brief").addEventListener("click", () => {
  const extracted = findThreshold(finalized.join(" "));
  byId("threshold").value = extracted ?? 50000;
  byId("brief-message").textContent = extracted
    ? "Threshold taken from the finalized transcript. Review it before building."
    : "Sample brief loaded. Review the threshold before building.";
  byId("threshold").focus();
});

function showRequest() {
  byId("new-request").hidden = Boolean(request);
  byId("request-status").hidden = !request;
  byId("reset-demo").hidden = !request;
  if (!request) return;
  byId("request-stage").textContent = {
    manager: "Manager review",
    finance: "Finance review",
    approved: "Approved"
  }[request.stage];
  byId("request-detail").textContent = rupees.format(request.amount) + " purchase request";
  byId("approve").hidden = request.stage === "approved";
  byId("approve").textContent = request.stage === "finance" ? "Finance approves" : "Manager approves";
}

byId("brief").addEventListener("submit", event => {
  event.preventDefault();
  const name = byId("workflow-name").value.trim();
  const threshold = byId("threshold").valueAsNumber;
  if (!name || !Number.isSafeInteger(threshold) || threshold < 1 || threshold > 1_000_000_000) {
    byId("brief-message").textContent = "Enter a workflow name and a valid whole-rupee threshold.";
    return;
  }
  configuration = { name, threshold };
  request = undefined;
  byId("preview").hidden = false;
  byId("preview-name").textContent = name;
  byId("preview-rule").textContent = "Manager review first. Finance also reviews requests above " + rupees.format(threshold) + ".";
  byId("brief-message").textContent = "";
  showRequest();
  byId("request-amount").focus();
});

byId("new-request").addEventListener("submit", event => {
  event.preventDefault();
  if (!configuration) return;
  request = createRequest(byId("request-amount").valueAsNumber);
  showRequest();
  byId("approve").focus();
});
byId("approve").addEventListener("click", () => {
  if (!request || !configuration) return;
  request = approveRequest(request, configuration.threshold);
  showRequest();
  if (request.stage === "approved") byId("reset-demo").focus();
});
byId("reset-demo").addEventListener("click", () => {
  request = undefined;
  showRequest();
  byId("request-amount").focus();
});

async function checkSetup() {
  if(document.body.dataset.auth==="demo"){speechHealth.textContent="Demo calls use Google Meet captions.";return;}
  const response = await fetch("/api/status");
  if (!response.ok) throw new Error("Status unavailable");
  const configuration = await response.json();
  speechHealth.lastChild.nodeValue = configuration.transcriptionConfigured ? " Deepgram configured" : " Deepgram key missing";
  speechHealth.dataset.state = configuration.transcriptionConfigured ? "ready" : "error";
}
void checkSetup().catch(() => {
  speechHealth.textContent = "Transcription service status unavailable.";
});
byId("workspace-address").textContent = location.origin;
byId("copy-address").addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(location.origin);
    byId("setup-message").textContent = "Workspace address copied.";
  } catch {
    byId("setup-message").textContent = "Select and copy the workspace address above.";
  }
});
window.addEventListener("pagehide", () => {
  if (activeCall) finishCall(activeCall, "idle", "Stopped", "");
});
