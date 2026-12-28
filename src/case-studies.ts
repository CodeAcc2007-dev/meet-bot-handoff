import {caseGuide} from "./case-guides.ts";

// Small, reviewed sales examples. Match the problem, not generic words like "site" or "project".
export const caseStudies = [
  {
    id: "case-opro", title: "Opro Maldives · Supplier selection",
    url: "https://www.alphacodeai.com/case-studies/opro-project-control/",
    body: "For Opro Maldives, we compared supplier offers against each resort’s needs. The team reviewed the shortlist and chose the supplier.",
    name: /\b(?:opro|orpo)\b/i,
    subject: /\b(?:suppliers?|vendors?|procurement|sourcing)\b/i,
    task: /\b(?:compar\w*|quot\w*|offers?|bids?|rank\w*|shortlist\w*|select\w*|choos\w*|evaluat\w*|proposals?)\b/i,
    next: "When two suppliers look close, what tips the decision?",
  },
  {
    id:"case-opro-rfq", title:"OPRO · RFQ procurement",
    url:"https://github.com/cyberpaapi/rfq-app",
    body:"Buyers compare supplier quotes item by item, including freight and duties. They can award the whole order or split it across suppliers, then check deliveries against the order.",
    name:/\b(?:r[ .-]?f[ .-]?q|request for quotation)\s+(?:app(?:lication)?|platform|software|workflow|system|project|tool)\b|\b(?:opro|orpo)\s+(?:procurement suite|rfq)\b|^(?:(?:tell me about|explain|how did you (?:build|do|implement)) (?:the |your )?)?r[ .-]?f[ .-]?q[.?! ]*$/i,
    subject:/\b(?:rfqs?|request for quotation)\b/i,
    task:/\b(?:landed|awards?|awarding|freight|duties|deliveries|split|(?:supplier|vendor) (?:quotes?|quotations?))\b/i,
    points:[
      "Collect quotes against the same list of items. Flag missing or zero prices as unquoted.",
      "Multiply each quantity by its rate. Add freight and duties to compare complete offers.",
      "Resolve unclear terms with suppliers before approval.",
      "Choose one complete offer or split the order across suppliers to cover every item with a qualified quote.",
      "Compare expected and received items, then rate the supplier after receipt."
    ],
    next:"Do you usually choose one supplier or split the order by item?"
  },
  {
    id: "case-proofit", title: "Proofit · Inspection reports",
    url: "https://www.alphacodeai.com/case-studies/proofit-property-inspection/",
    body: "For Proofit, we turned inspection findings into a report draft. The inspector could check each finding before sharing it.",
    name: /\bproof\s?it\b|\bprofit (?:inspection|property inspection|reporting app)\b/i,
    subject: /\b(?:inspect(?:ions?|ors?|ing|ed)|property visits?|site visits?)\b/i,
    task: /\b(?:reports?|reporting|draft\w*|findings?|write[ -]?ups?|writing|notes?|documentation)\b/i,
    next: "Which part of the report takes the longest to write?",
  },
  {
    id: "case-shapotools", title: "Shapotools · Tender responses",
    url: "https://www.alphacodeai.com/case-studies/shapotools-offer-workflow/",
    body: "For Shapotools, we pulled requirements from tenders and drafted replies linked to the source document. Engineers checked the technical details.",
    name: /\bshapo\s?tools\b/i,
    subject: /\b(?:rfqs?|r\s+f\s+q|tenders?|requests? for quotation)\b/i,
    task: /\b(?:responses?|respond\w*|repl\w*|pump\w*|requirements?|specifications?|draft\w*|documents?|read\w*|extract\w*|automat\w*)\b/i,
    next: "What does your team have to check before a quote goes out?",
  },
  // Approved AlphaCode master, slides 7 and 9. No unverified stack or performance claims.
  {
    id:"case-okno", title:"OKNO Modhomes · Website",
    url:"https://www.alphacodeai.com/",
    body:"Floor plans alone made the homes hard to compare. We showed models like Forza in their surroundings. Buyers could open each design and ask which model would fit their site.",
    name:/\b(?:okno|okuno|oakno|oknown|ok no modhomes)\b/i,
    subject:/\b(?:modular homes?|prefab homes?)\b/i,
    task:/\b(?:explore|models?|floor plans?|compare|viewer)\b/i,
    next:"Which details help a buyer choose a model before a site visit?"
  },
  {
    id:"case-vivid", title:"Vivid Design Studio · Room demo",
    url:"https://github.com/cyberpaapi/Vividdesigns-demo",
    body:"In the Vivid Design Studio demo, visitors rotate a living room and explore prepared lighting and material examples.",
    name:/\bvivid designs?(?: studio)?\b/i,
    subject:/\b(?:interior design|living room|room viewer)\b/i,
    task:/\b(?:3d|rotate|interactive|materials|finishes)\b/i,
    next:"Which design decision would you want visitors to try in the room?"
  },
  {
    id:"case-ohh-my-dog", title:"Ohh My Dog · Adoption demo",
    url:"https://github.com/cyberpaapi/boop-dog-shop",
    body:"In the Ohh My Dog demo, adopters choose a dog and track their application. Staff review requests and update the status. The listings are fictional.",
    name:/\boh+[\s-]*my[\s-]*dog\b/i,
    subject:/\b(?:dogs?|pupp(?:y|ies)|pets?)\b/i,
    task:/\b(?:adopt(?:ion|ing|ions)?|fostering)\b/i,
    next:"What does your team need to check before arranging a meeting with an adopter?"
  },
  {
    id:"case-nhb", title:"NHB Ball & Roller · Product search",
    url:"https://www.alphacodeai.com/",
    body:"Buyers searched by grade, size or application. We linked steel ball specifications to uses like wheel bearings. Buyers could compare specifications and ask which part fit their machine.",
    name:/\bn[ .-]?h[ .-]?[bp]\b/i,
    subject:/\b(?:steel balls?|ball bearings?)\b/i,
    task:/\b(?:grades?|specifications?|compare|find|search|applications?)\b/i,
    next:"Do buyers start with a part number or the machine they need it for?"
  },
];

// A quote calculation is a workflow question. Keep the commercial guard for
// the agency's own prices, deadlines and commitments.
export function salesTerms(text:string){
  return /\b(?:rfq|r f q)\b/i.test(text)
    ? text.replace(/\b(?:landed (?:cost|price)|supplier price|unit price|(?:freight|delivery|shipping) (?:cost|ka kharcha))\b/gi,"quote total")
    : text;
}

export function namedCases(text:string){
  const named=caseStudies.filter(item=>item.name.test(text));
  if(named.some(c=>c.id==="case-opro") && /\b(?:rfqs?|split awards?|quote approvals?|freight|duties)\b/i.test(text))
    return caseStudies.filter(c=>c.id==="case-opro-rfq" || (c.id!=="case-opro" && named.includes(c)));
  // The procurement app identifies itself as OPRO. The resort story is a separate source.
  return named.some(c=>c.id==="case-opro-rfq") ? named.filter(c=>c.id!=="case-opro") : named;
}

export function matchCase(text:string) {
  const named=namedCases(text);
  const matches=named.length?named:caseStudies.filter(item=>item.subject.test(text) && item.task.test(text));
  if (!named.length && matches.length===2 && matches.some(c=>c.id==="case-opro"))
    return matches.find(c=>c.id==="case-opro-rfq");
  return matches.length === 1 ? matches[0] : undefined;
}

export const caseKnowledge = caseStudies.map(({id,title,body,url})=>({id,title,body,url}));

// An edited workspace entry is its own source. Never reattach the seed's claims by ID alone.
export function reviewedCase(entry: typeof caseKnowledge[number]) {
  return caseStudies.find(c=>c.id===entry.id && c.title===entry.title && c.body===entry.body && c.url===entry.url);
}

export function reviewedGuide(entry: typeof caseKnowledge[number]) {
  return reviewedCase(entry) && caseGuide(entry.id);
}
