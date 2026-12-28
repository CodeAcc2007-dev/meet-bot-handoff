const audio = document.querySelector("#audio");
const play = document.querySelector("#play");
const feedback = document.querySelector("#feedback");
const region = document.querySelector("#captions");
const startTimes = [0, 3.52, 10.36];
const transcript = fetch("/mock-call.txt").then(async response => {
  if (!response.ok) throw Error("Could not load the sample dialogue.");
  return (await response.text()).trim().split(/\r?\n/).map(line => {
    const divider = line.indexOf(": ");
    return {speaker:line.slice(0,divider), words:line.slice(divider+2)};
  });
});
transcript.catch(error => {feedback.textContent = error.message; play.disabled = true;});
let lines, shown = -1;
function caption() {
  if (!lines) return;
  const index = startTimes.findLastIndex(seconds => seconds <= audio.currentTime);
  if (index === shown || !lines[index]) return;
  shown = index;
  const row = document.createElement("div"), name = document.createElement("strong"), words = document.createElement("div");
  name.textContent = lines[index].speaker;
  words.textContent = lines[index].words;
  row.append(name, words);
  region.replaceChildren(row);
}
play.onclick = async () => {
  if (!audio.paused) {audio.pause(); return;}
  try {
    lines = await transcript;
    region.setAttribute("role","region");
    region.setAttribute("aria-label","Captions");
    if (audio.ended) {audio.currentTime = 0; shown = -1;}
    await audio.play();
    caption();
    feedback.textContent = "";
  } catch { feedback.textContent = "The sample could not play. Try again."; }
};
audio.onplay = () => {play.textContent = "Pause sample";};
audio.onpause = () => {play.textContent = "Resume sample";};
audio.ontimeupdate = caption;
audio.onended = () => {play.textContent = "Replay sample"; feedback.textContent = "Sample finished. Stop transcription in the overlay to finish your meeting record.";};
