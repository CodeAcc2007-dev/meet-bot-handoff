let capture = null;

async function release({ stream, audio }) {
  stream?.getTracks().forEach((track) => track.stop());
  if (audio && audio.state !== "closed") await audio.close();
}

async function stop(tabId) {
  if (capture?.tabId !== tabId) return;
  const session = capture;
  capture = null;
  await release(session);
}

async function start({ tabId, streamId }) {
  if (capture) throw new Error("An audio probe is already running.");
  const session = { tabId };
  capture = session;

  try {
    session.stream = await navigator.mediaDevices.getUserMedia({
      audio: { mandatory: { chromeMediaSource: "tab", chromeMediaSourceId: streamId } },
      video: false,
    });
    if (capture !== session) throw new Error("The test tab ended before audio was ready.");

    session.audio = new AudioContext();
    session.analyser = session.audio.createAnalyser();
    session.analyser.fftSize = 4096;
    session.samples = new Float32Array(session.analyser.fftSize);
    const source = session.audio.createMediaStreamSource(session.stream);
    source.connect(session.analyser);
    session.analyser.connect(session.audio.destination);
    session.stream.getAudioTracks()[0].addEventListener("ended", () => {
      stop(tabId).catch(console.error);
    }, { once: true });
    await session.audio.resume();
    if (capture !== session) throw new Error("The test tab ended before playback was ready.");
  } catch (error) {
    if (capture === session) capture = null;
    await release(session);
    throw error;
  }
}

function sample() {
  if (!capture?.analyser) return { active: false };
  const { tabId, stream, audio, analyser, samples } = capture;
  analyser.getFloatTimeDomainData(samples);
  let squaredSum = 0;
  let crossings = 0;
  for (let i = 0; i < samples.length; i++) {
    squaredSum += samples[i] ** 2;
    if (i > 0 && samples[i - 1] < 0 && samples[i] >= 0) crossings += 1;
  }
  return {
    active: true,
    tabId,
    trackState: stream.getAudioTracks()[0].readyState,
    playbackState: audio.state,
    sampleRate: audio.sampleRate,
    rms: Math.sqrt(squaredSum / samples.length),
    frequencyHz: crossings * audio.sampleRate / samples.length,
  };
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.target !== "audio-probe" || sender.id !== chrome.runtime.id) return false;
  if (message.type === "sample") {
    sendResponse(sample());
    return false;
  }
  const operation = message.type === "start" ? start(message)
    : message.type === "stop" ? stop(message.tabId) : null;
  if (!operation) return false;
  operation.then(() => sendResponse({ ok: true }), (error) => sendResponse({ error: error.message }));
  return true;
});
