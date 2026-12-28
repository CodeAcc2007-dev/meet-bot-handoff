// Adapted from xevrion's Waveform Player (21st.dev demo 52925).
// Copyright (c) 2026 Yash Bavadiya. See licenses/xevrion-waveform.txt.

export function waveformPlayer({ base, ink, playhead, range, ghost, preview, track, elapsed, format }) {
  function draw(time) {
    const duration = Number(range.max);
    const p = duration ? Math.min(Math.max(time / duration, 0), 1) : 0;
    const clip = `inset(0 ${(1 - p) * 100}% 0 0)`;
    ink.style.clipPath = clip;
    playhead.style.left = `${p * 100}%`;
    range.value = time;
    range.setAttribute("aria-valuetext", `${format(time)} of ${format(duration)}`);
    elapsed.textContent = format(time);
  }

  function load(samples, duration) {
    range.max = duration;
    const count = 112;
    const stride = Math.ceil(samples.length / count);
    const peaks = [];
    for (let start = 0; start < samples.length; start += stride) {
      const end = Math.min(start + stride, samples.length);
      let sum = 0;
      for (let i = start; i < end; i++) sum += samples[i] * samples[i];
      peaks.push(Math.sqrt(sum / (end - start)));
    }
    const normalization = Math.max(...peaks, 0.01);
    const path = peaks.map((peak, index) => {
      const height = Math.max(1, 34 * Math.sqrt(peak / normalization));
      const x = 336 * index / count + 1;
      return `M${x.toFixed(2)} ${(18 - height / 2).toFixed(2)}h1.35v${height.toFixed(2)}h-1.35Z`;
    }).join("");
    base.setAttribute("d", path);
    ink.setAttribute("d", path);
    draw(Number(range.value));
  }

  function hidePreview() {
    track.dataset.hover = "false";
  }

  track.addEventListener("pointermove", event => {
    if (range.disabled || event.pointerType === "touch") return;
    const { left, width } = track.getBoundingClientRect();
    const fraction = Math.min(1, Math.max(0, (event.clientX - left) / width));
    ghost.style.left = preview.style.left = `${fraction * 100}%`;
    preview.textContent = format(fraction * Number(range.max));
    track.dataset.hover = "true";
  });
  track.addEventListener("pointerleave", hidePreview);

  return { draw, load, hidePreview };
}
