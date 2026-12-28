// Deterministic stand-in at the model boundary. No keys or provider calls.
export async function fixtureGPT({turns,facts}){
  const text=turns.at(-1).text;
  if(text.includes("payroll app"))return {text:"Ask which payroll adjustment takes the most time to verify",sourceIndex:-1};
  if(text.includes("shortlist vendors"))return {text:"Ask which delivery conditions a vendor must meet to qualify",sourceIndex:-1};
  if(text==="Drop that.")return {text:"Check which remaining feature takes priority after the change",sourceIndex:-1};
  if(text.includes("inspection reports"))return {text:"Mention how Proofit let inspectors check findings before sharing a draft report",sourceIndex:facts.findIndex(f=>/Proofit/i.test(f.title))};
  if(text.includes("supplier offers"))return {text:"Mention how Opro Maldives compared supplier offers against resort needs and left the final choice to the team",sourceIndex:facts.findIndex(f=>/Opro/i.test(f.title))};
  return {text:"Ask which manual step takes the team the longest",sourceIndex:-1};
}
