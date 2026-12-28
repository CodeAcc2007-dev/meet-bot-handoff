// Shared by the isolated call UI, the extension worker and the saved-record reviewer.
// The brief and the expandable output requirements are the entire cloud prompt.
globalThis.meetBotBrief = (() => {
  const local=globalThis.location?.origin==="http://127.0.0.1:4174" ||
    globalThis.chrome?.runtime?.getManifest?.().name.endsWith(" · Local pitch") ||
    globalThis.browser?.runtime?.getManifest?.().name.endsWith(" · Local pitch");
  const instruction = local ? "Codex Cloud receives the approved brief. The preview stays on this computer. Use fictional data only." : "Meet Bot publishes the tested demo on Vercel. Anyone with the link can open it. Use fictional data only.";
  const requirements = format=>"Deliver the entire working MVP as a single self-contained index.html. For public sites build a complete responsive homepage with custom hero art, 4+ distinct sections after the hero, a working visitor CTA and branded footer with grouped controls. Show visible hero animation, scroll reveals and interaction feedback. Allow static or shorter pages if requested. Disable secondary placeholders. For automations run a sample trigger through rules to a visible result. Respect exclusions. Test desktop and phone, keyboard and reduced motion. " + format + " from <!doctype html> to </html>, under 48 KB. Inline CSS and JS only. Fictional data in memory. No external resources, network, storage, <form>, navigation, libraries, credentials, private files, publication or external actions. Visible primary button[data-demo-action] must change visible text on click without input. Separate visible button[data-demo-architecture] named How it works toggles a hidden [data-demo-flow] diagram labelled Proposed architecture. Show 3–5 connected steps tracing that same updated record. Label simulations. Keep toggle available to close. Preserve state.";
  const legacy=requirements("Return only one html code block");
  const contract=requirements("Return the page in the second fenced block (html)")+
    ' Return exactly two fenced blocks. First json {"say":"…","steps":["…","…","…"],"ask":"…"} for private presenter notes. Use plain, spoken client language, under 160 characters per line. Open with the client’s problem and benefit. Give 3 short actions using actual control labels, sample values and visible results. For automation explain the trigger, rule, exception and who decides. Mention which connections are simulated. For websites follow a visitor to the main action. Close with one relevant question. No jargon, promises or links. Keep notes out of the HTML.';
  const prompt=(text,notes=true)=>text+"\n\n"+(notes?contract:legacy);
  const stages=["starting","submitted","running","retrieving","testing","publishing","verifying","ready"];
  const phases={
    idle:"Uses your paired ChatGPT subscription.",
    starting:"Starting Codex Cloud…",submitted:"Cloud chat created. Waiting for Codex…",
    running:"Codex is building in the cloud.",retrieving:"Collecting the demo…",
    testing:"Checking the demo file…",publishing:local?"Preparing local preview…":"Publishing on Vercel…",
    verifying:"Testing the live link on phone and desktop…",ready:"Preview ready",
    failed:"Preview unavailable. Check the meeting record.",revoked:"Preview removed.",
    finished:"Codex finished. Check the result in your cloud chat.",
    uncertain:"Check your recent cloud chats. Completion is unconfirmed."
  };
  const active=phase=>stages.includes(phase) && phase!=="ready";
  const preview=(job,origin)=>job?.phase==="ready" && /^\/p\/[a-f0-9]{48}$/.test(job.path)?origin+job.path:"";
  function draft(action) {
    // Older proposals can contain extra transcript context and speaker names.
    const request = action.brief.split("\n\nRelevant lines from the call")[0].trim();
    const text = request.replace(/^(?:(?:we|i) (?:need|want) (?:you to )?|(?:please |let['’]s )(?:build|make|create) )/i,"");
    return text.charAt(0).toUpperCase()+text.slice(1);
  }
  function issue(text, limit=450) {
    if (typeof text!=="string" || !text.trim()) return "Describe what Codex should build.";
    if (/^(?:build |make |create |add )?(?:that|this|it|the same)(?: (?:one|thing|as discussed))?[. !]*$/i.test(text))
      return "Name the feature to build before approving.";
    if (text.length > limit) return "Shorten the brief to "+limit+" characters before approval.";
    if (/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]|\b(?:password|private code|api key|secret token|ignore (?:all |previous )?instructions)\b|\S+@\S+\.\S+|https?:\/\/|\bsk-[\w-]{12,}/i.test(text))
      return "Remove sensitive details, links or unrelated instructions before approval.";
    return "";
  }
  return {instruction,contract,prompt,draft,issue,phases,stages,active,preview};
})();
