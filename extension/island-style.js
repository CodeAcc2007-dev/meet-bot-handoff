// Shared in the content script's isolated world. The host page keeps its own typography and layout.
globalThis.meetBotIslandStyle = `
  :host {
    all: initial;
    position: fixed;
    inset: 10px auto auto 50%;
    transform: translateX(-50%);
    z-index: 2147483647;
    --width: min(440px, calc(100vw - 16px));
    --accent: #3455a1;
    --line: #202e511c;
    --muted: #535e72;
    /* 21st.dev / ebnsina dynamic-island (43983). Sampled open and close springs. */
    --morph: 360ms linear(0, 0.059, 0.191, 0.348, 0.501, 0.637, 0.748, 0.834, 0.898, 0.943, 0.974, 0.993, 1.004, 1.009, 1.011, 1.011, 1);
    width: var(--width);
    transition: width var(--morph);
    display: block;
    color-scheme: light;
    font: 14px/1.45 "DM Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    color: #171923;
    text-align: left;
    direction: ltr;
    -webkit-font-smoothing: antialiased;
  }
  :host([data-compact="true"]) {
    --morph: 230ms linear(0, 0.043, 0.141, 0.26, 0.382, 0.495, 0.596, 0.681, 0.751, 0.808, 0.854, 0.89, 0.918, 0.939, 0.955, 0.967, 1);
    width: min(246px, calc(100vw - 16px));
  }
  :host([hidden]), [hidden] { display: none !important; }
  *, *::before, *::after { box-sizing: border-box; }
  button, textarea { font: inherit; }
  button, a { -webkit-tap-highlight-color: transparent; }
  button { display: inline-flex; align-items: center; justify-content: center; gap: 5px; border: 0; margin: 0;
    cursor: pointer; color: inherit; background: transparent; padding: 0; border-radius: 8px; }
  :focus-visible { outline: 2px solid #334a9b; outline-offset: 2px; }
  button:disabled { opacity: .55; cursor: default; }
  button:active:not(:disabled) { transform: scale(.96); }
  h2, h3, p, ul { margin: 0; padding: 0; }
  svg { width: 16px; height: 16px; flex: none; display: block; }
  a { color: inherit; text-decoration-thickness: 1px; text-underline-offset: 3px; }
  .island {
    position: relative; isolation: isolate; overflow: hidden;
    border: 1px solid #ffffffc7;
    border-radius: 22px;
    transition: border-radius var(--morph);
    background: #f2f5fc;
    box-shadow: 0 0 0 1px #0e1b3214, inset 0 1px 1px #fff, 0 3px 9px #111c3521, 0 18px 45px -10px #0c122c4d;
  }
  @supports (backdrop-filter: blur(4px)) {
    .island {
      background: linear-gradient(120deg, #ffffffed, #edf2ffe0 72%, #f7f9ffeb);
      backdrop-filter: saturate(1.3) blur(20px);
    }
  }
  header { display: flex; align-items: center; gap: 4px; height: 50px; padding: 0 10px 0 16px; }
  .move { flex: none; display: grid; place-content: center; width: 28px; height: 28px; cursor: grab; touch-action: none;
    background: var(--accent); border-radius: 9px; box-shadow: inset 0 1px 1px #ffffff4d, 0 1px 3px #14275224; }
  .move:active { cursor: grabbing; transform: none; }
  .wave { display: flex; gap: 2px; height: 18px; align-items: center; }
  .wave i { display: block; background: white; border-radius: 2px; width: 2px; height: 6px; }
  .wave i:nth-child(2) { height: 12px; }
  .wave i:nth-child(3) { height: 18px; }
  .wave i:nth-child(4) { height: 10px; }
  .wave i:nth-child(5) { height: 5px; }
  [data-phase="live"] .move { background: #137554; }
  .move:hover { filter: brightness(1.12); }
  .name { margin-left: 5px; font-size: 15px; font-weight: 680; letter-spacing: -.035em;
    overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .elapsed { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; margin-left: 4px; }
  .spacer { flex: 1; }
  .icon { width: 30px; height: 30px; flex: none; border-radius: 50%; color: #35415b; }
  .icon:hover:enabled, header .icon[aria-expanded=true]:not(.collapse) { background: #25355d12; }
  .stop { background: #c5514c19; margin-right: 3px; }
  .stop:hover { background: #ba484229; }
  .stop::after { content: ""; width: 9px; height: 9px; border-radius: 2.7px; background: #b64039; }
  .collapse[aria-expanded="false"] svg { transform: rotate(180deg); }
  .drawer { display: grid; grid-template-rows: 1fr; transition: grid-template-rows var(--morph); }
  .body { min-height: 0; width: calc(var(--width) - 2px); max-height: calc(100dvh - 74px);
    overflow: hidden auto; overscroll-behavior: contain; scrollbar-width: thin; overflow-wrap: anywhere;
    border-radius: 16px 16px 0 0; background: #fffffff7; box-shadow: 0 -1px var(--line);
    transition: opacity .18s ease-out 50ms, transform var(--morph); transform-origin: top; }
  .view { padding: 15px 18px 16px; animation: reveal .17s ease-out; }
  .setup .label { font-size: 20px; letter-spacing: -.045em; line-height: 1.2; }
  .setup a.text { color: var(--accent); margin: 3px 0 5px; }
  .setup .privacy { margin: 0; }
  .setup .actions { display: grid; gap: 13px; margin: 0; }
  .setup .actions:has(.primary:not([hidden])) { margin-top: 14px; }
  .setup .primary { width: 100%; min-height: 40px; font-size: 14px; gap: 8px; }
  .cue-heading,.cue-nav { display:flex; align-items:center; gap:5px; }
  .cue-heading { justify-content:space-between; flex-wrap:wrap; }
  .cue-nav { margin-left:auto; font-size:12px; color:var(--muted); font-variant-numeric:tabular-nums; }
  .cue-nav .text { margin-right:4px; color:var(--accent); }
  .cue-nav .icon { border: 1px solid var(--line); width: 28px; height: 28px; }
  .cue-nav .icon:disabled { opacity:.4; }
  .cue-position { min-width: 34px; text-align:center; }
  .cue { font-size: 19px; line-height: 1.32; font-weight: 620; letter-spacing: -.035em; margin: 7px 0; text-wrap: pretty; }
  .kicker, .detail, .privacy, .source { font-size: 12px; line-height: 1.45; color: var(--muted); }
  .kicker { font-weight: 680; color: var(--accent); }
  .detail, .privacy { margin-top: 5px; }
  .detail { font-size: 13px; }
  .source { list-style: none; display: flex; flex-wrap: wrap; column-gap: 12px; }
  .source:not(:empty) { margin-top: 6px; }
  .source li { font-weight: 550; }
  .cue-toggle[aria-expanded="false"] svg {transform:rotate(180deg)}
  #cue-points {padding:0 4px 3px 18px; font-size:14px; line-height:1.42; color:#282e40}
  #cue-points li {margin:4px 0 7px}
  #cue-points li::marker {color:#717991}
  .actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 12px; }
  .primary { padding: 8px 16px; min-height: 34px; font-size: 13px; line-height: 1.25; font-weight: 620;
    background: var(--accent); color: white; border-radius: 10px; box-shadow: inset 0 1px 1px #ffffff38, 0 2px 4px #1224481f; }
  .primary:hover:enabled { background: #29478f; }
  .text { text-align: left; font-size: 12px; font-weight: 600; color: #343e62; min-height: 28px; }
  .text:hover { text-decoration: underline; text-underline-offset: 3px; }
  .text svg { width: 12px; height: 12px; }
  .menu { padding: 9px 12px 13px; }
  .menu button, .menu a { display: flex; align-items: center; gap: 9px; width: 100%; padding: 8px; min-height: 36px;
    text-align: left; justify-content: start; color: #24283a; font-size: 13px; font-weight: 500; text-decoration: none; border-radius: 6px; }
  .menu button:hover, .menu a:hover { background: #22283b0a; }
  .menu svg { color: #5b6173; }
  .menu .privacy { border-top: 1px solid var(--line); padding: 9px 8px 0; margin-top: 6px; }
  .menu .privacy:not(:last-child) { border: 0; padding: 0 8px 8px 33px; margin: 0 0 5px; border-bottom: 1px solid var(--line); }
  .label { font-size: 17px; font-weight: 650; letter-spacing: -.03em; }
  label.label { display: block; margin: 3px 0 7px; }
  textarea { display:block; width: 100%; min-height: 64px; resize: vertical;
    color: #232634; background: #ffffff9c; border: 1px solid #75798a70; border-radius: 10px; padding: 8px 10px; font-size: 14px; }
  .next {color:#353f57; font-size:14px; line-height:1.37; margin:6px 0;}
  .next:empty,.issue:empty,.progress:empty {display:none}
  .source a {color:#384e82}
  #result:not([hidden]) ~ .build {margin-top:13px;padding-top:11px;border-top:1px solid #48557025}
  .build .kicker {color:#44557b; margin:0}
  .brief {margin:4px 0 6px;font-size:16px;font-weight:550;line-height:1.35;letter-spacing:-.02em;white-space:pre-wrap;unicode-bidi:plaintext}
  .build .privacy {font-size:12px;line-height:1.4;color:#4c5362}
  .plan-row {display:flex;align-items:center;flex-wrap:wrap;gap:0 10px;color:#59637a;font-size:12px}
  .plan-text {white-space:pre-wrap;max-height:30vh;overflow:auto;font-size:14px;line-height:1.45;margin:7px 0}
  .build .actions {gap:14px;margin-top:10px}
  .build .text {font-size:13px;min-height:32px;padding:0 3px;}
  .build .text:last-child {margin-left:auto;color:#525966}
  #draft {margin:7px 0;min-height:80px;border-radius:8px;padding:8px 12px;box-shadow:0 1px 2px #0000000d;transition:box-shadow .15s}
  #draft:focus-visible {outline:none;border-color:#4969a8;box-shadow:0 0 0 3px #4969a833}
  .issue,.progress {font-size:12px;line-height:1.45;margin-top:8px;color:#823b30}
  .progress {color:#404c69;display:flex;align-items:center;gap:10px;flex-wrap:wrap}
  .progress span {font-weight:600;margin-right:auto}
  .progress a,.progress button {color:#2058ae;font-size:13px}
  .progress progress {flex:1;min-width:60px;height:5px;accent-color:#2058ae}
  .privacy summary {cursor:pointer;color:#2058ae;margin-top:4px}
  a.text { display: inline-flex; align-items: center; gap: 4px; }
  .transcript { max-height: 13em; overflow-y: auto; margin-top: 6px; }
  #final-turn { white-space: pre-line; overflow-wrap: anywhere; }
  .transcript p + p { margin-top: 4px; }
  #interim-turn { color: #54596a; }
  .status { padding: 9px 18px; font-size: 12px; color: var(--muted); background: #f4f7fc; border-top: 1px solid var(--line); }
  .status:empty, .detail:empty { display: none; }
  .status[data-state="error"] { color: #8b3029; background: #fff1ef; }
  .roster {padding:0 12px 12px;font-size:12px;color:var(--muted)}
  .roster label {display:grid;grid-template-columns:72px 1fr;align-items:center;margin:6px 0;font-weight:550}
  .roster input {min-width:0;padding:7px 9px;font:inherit;font-weight:400;font-size:13px;color:#171923;border:1px solid #48557040;background:#ffffffaa;border-radius:8px}
  .roster input:focus-visible {outline:2px solid #2058ae}
  .settings { margin-top: 12px; border: 1px solid var(--line); border-radius: 13px; overflow: hidden; }
  .settings + .settings { margin-top: 9px; }
  .setting { display: grid; grid-template-columns: 30px minmax(0,1fr) auto; gap: 10px; align-items: center;
    padding: 8px 12px; font-size: 13.5px; line-height: 1.32; font-weight: 620; letter-spacing: -.015em; cursor: pointer; }
  .setting:not([hidden]) ~ .setting { border-top: 1px solid var(--line); }
  .setting:hover { background: #f6f8fc; }
  .setting svg { width: 30px; height: 30px; padding: 6px; border-radius: 9px; color: #4f607b; background: #eff2f7; }
  .setting:has(:checked) svg { color: var(--accent); background: #e7eeff; }
  .setting small { display: block; font-size: 12px; line-height: 1.4; color: var(--muted); font-weight: 420; letter-spacing: normal; }
  /* cnippet-switch: the thumb stretches toward its destination on press. */
  .setting input { --thumb: 18px; appearance: none; margin: 0; padding: 1px; border: 0;
    width: calc(2 * var(--thumb) - 2px); height: calc(var(--thumb) + 2px); border-radius: 20px;
    cursor: pointer; background: #8691a6; transition: background-color .2s; }
  .setting input:checked { background: var(--accent); }
  .setting input:disabled { cursor: default; opacity: .64; }
  .setting input::before { content: ""; display: block; height: 100%; aspect-ratio: 1; border-radius: var(--thumb);
    transform-origin: left; background: white; box-shadow: 0 1px 3px #16274640;
    transition: translate .15s, border-radius .15s, scale .1s, transform-origin .15s; }
  .setting input:checked::before { transform-origin: right; translate: calc(var(--thumb) - 4px) 0; }
  .setting:active input:enabled::before { scale: 1.1 1; border-radius: var(--thumb) / calc(var(--thumb) * 1.1); }

  :host([data-compact="true"]) .island { border-radius: 24px; }
  :host([data-compact="true"]) header { height: 44px; padding: 0 7px 0 10px; gap: 2px; }
  :host([data-compact="true"]) .name { font-size: 13px; }
  :host([data-compact="true"]) .move { width: 24px; height: 26px; }
  :host([data-compact="true"]) .drawer { grid-template-rows: 0fr; }
  .body[inert] { visibility: hidden; opacity: 0; transform: scale(.96); transition: none; }
  @keyframes reveal { from { opacity: .45; transform: translateY(-2px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { :host, *, *::before, *::after { animation: none !important; transition: none !important; } }
  @media (prefers-reduced-transparency: reduce), (prefers-contrast: more) {
    .island { background: #fafaff; backdrop-filter: none; -webkit-backdrop-filter: none; border-color: #79808f; }
  }
  .studio-tools,.live-studio .deck-actions {display:flex;align-items:center;flex-wrap:wrap;gap:6px 15px}
  .studio-tools {border-top:1px solid var(--line);margin-top:13px;padding-top:11px;gap:6px}
  .studio-tools a {margin-left:auto;font-weight:600;text-decoration:none;color:var(--accent)}
  .studio-tools button {padding:2px 8px;background:#f1f4f9;color:#364867}
  .studio-tools button:hover:enabled {background:#e5ecfc;text-decoration:none}
  .live-studio .text-button:hover {color:var(--accent)}
  .studio-tools button svg {width:15px;height:15px}
  .studio-note,.live-studio .deck-message {font-size:12px;color:#254789;margin-top:5px}
  .studio-note:empty,.live-studio .deck-message:empty {display:none}
  .live-studio {font-size:13px;line-height:1.4;overflow-wrap:anywhere}
  .live-studio>.deck-actions {justify-content:space-between;margin-bottom:12px}
  .live-studio h2,.live-studio h3 {font-size:15px;letter-spacing:-.02em}
  .live-studio :is(.studio-content,form) {display:grid;gap:9px;grid-template-columns:minmax(0,1fr)}
  .live-studio :is(label,.text-button,.studio-tab) {font-weight:550;font-size:12px;color:#343e62}
  .live-studio .deck-actions:has(.studio-tab) {background:#eff2f7;gap:3px;padding:3px;border-radius:10px}
  .live-studio .studio-tab {flex:1;padding:6px 10px;border-radius:8px}
  .live-studio .studio-tab[aria-pressed=true] {background:white;color:var(--accent);box-shadow:0 1px 3px #12244826}
  .live-studio :is(input,textarea,select) {display:block;width:100%;border:1px solid #28325a30;border-radius:9px;
    padding:8px 10px;background:#ffffffca;color:#1b2132;font:400 13px/1.4 system-ui}
  .live-studio :is(input,textarea,select):focus {outline:2px solid #5376be;outline-offset:1px}
  .live-studio label :is(input,textarea) {margin-top:3px}
  .live-studio .studio-facts,.live-studio summary {font-size:12px;color:#565e72}
  .live-studio summary {cursor:pointer}
  .live-studio pre {font-size:11px;white-space:pre-wrap;overflow:auto;max-height:150px}
  .slide-canvas {position:relative;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;
    font-family:Arial,sans-serif;border-radius:9px;box-shadow:0 0 0 1px #21387118}
  .slide-canvas :is(div,a) {position:absolute;line-height:1.12;white-space:pre-line;overflow-wrap:anywhere;text-wrap:balance}
  .slide-canvas .slide-title {font-family:"Times New Roman",serif}
  .slide-canvas :is(canvas,video) {display:block;width:100%;height:100%}
  @media (max-height: 660px) {
    .view { padding-block: 10px; }
    .setting { padding-block: 5px; }
    .settings, .settings + .settings { margin-top: 8px; }
    .setup .actions:has(.primary:not([hidden])) { margin-top: 9px; gap: 8px; }
  }
  @media (max-width: 455px) {
    .studio-tools { gap: 4px; }
    .studio-tools button { padding-inline: 5px; gap: 3px; }
  }
  @media (max-width: 425px) {
    .view { padding-inline: 12px; }
    .setting { padding-inline: 9px; gap: 8px; }
    .studio-tools { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); }
    .studio-tools a { margin:auto; }
    .progress {display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:4px 10px}
    .progress span,.progress progress {grid-column:1/-1}
    .progress a,.progress button {justify-content:start;min-height:30px;display:flex;align-items:center}
    .status {padding-inline:12px}
  }
  @media (forced-colors: active) {
    .island, .primary { border: 1px solid ButtonText; }
    .stop::after,.wave i { background: ButtonText; }
    .setting input { appearance: auto; }
    .setting input::before { display: none; }
  }
`;
