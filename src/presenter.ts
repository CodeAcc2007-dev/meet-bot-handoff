import type {Meeting} from "./sales-analysis.ts";

export type Presenter = {say:string;steps:string[];ask:string;fromBrief?:boolean};

function line(text:unknown):text is string{
  return typeof text==="string" && !!text.trim() && text.length<=220 &&
    !/[<>\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]|https?:|www\.|\S+@\S+\.\S+|\bsk-[\w-]{12,}/i.test(text);
}

// Only keep plain speech and actions. A missing guide must not block a tested preview.
export function readPresenter(input:unknown):Presenter|undefined{
  if(!input || typeof input!=="object")return;
  const {say,steps,ask}=input as Partial<Presenter>;
  if(!line(say) || !line(ask) || !Array.isArray(steps) || steps.length!==3 || !steps.every(line))return;
  return {say:say.trim(),steps:steps.map(s=>s.trim()),ask:ask.trim()};
}

// Older builds and HTML-only recoveries have no build-specific notes. Derive a
// rehearsal from the approved version on private reads, never from a later turn.
export function withPresenter(meeting:Meeting){
  for(const job of meeting.deliveries??[]){
    if(job.phase!=="ready" || job.presenter)continue;
    const brief=job.brief??"";
    const site=/^Website MVP\b/i.test(brief);
    const [scope,summary]=brief.split("\n\n",2);
    const checks=brief.split("\n\nAcceptance checks\n")[1]?.split("\n\n")[0];
    const walk=brief.split("\n\nWalkthrough\n")[1]?.split("\n\n")[0];
    const steps=(checks||walk||"").split(/(?<=[.!?])\s+|\n/).filter(line).slice(0,4);
    const goal=/^(Website|Automation) MVP$/.test(scope)?summary:scope;
    job.presenter={
      fromBrief:true,
      say:site?"Let’s see how a first-time visitor goes from finding you to taking the next step.":
        "Let’s follow one example together and see where your team needs to step in.",
      steps:[
        ...(line(goal)?["Start with the goal — "+goal]:[]),
        ...(steps.length?steps:[
          site?"Show what a visitor sees first, then try the main button.":"Start with a sample item and point out what changes when you run it.",
          site?"Show what the visitor sees next and how your team would follow up.":"Show the result and explain who takes it from here."
        ])
      ],
      ask:site?"Is this the first action you’d want visitors to take?":"Which step would you want your team to review before it goes ahead?"
    };
  }
  return meeting;
}
