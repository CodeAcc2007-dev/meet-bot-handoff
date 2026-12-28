// These signals constrain retrieval and proposal handling. GPT writes the spoken line.
// Never substitute this matching form for the original transcript or an approved brief.
// Audio and caption providers can return either script in the same sentence.
// Map only complete cue words. The source transcript and GPT input keep the original.
const hindiCues=new Map(Object.entries({
  "नहीं":"nahi","नही":"nahi","मत":"mat","चाहिए":"chahiye","चाहिये":"chahiye",
  "क्या":"kya","कैसे":"kaise","कितना":"kitna","कितने":"kitne","कौन":"kaun","कब":"kab",
  "शायद":"shayad","अगर":"agar","हमें":"humein","पहले":"pehle","बाद":"baad","में":"mein",
  "एक":"ek","ऐसा":"aisa","मिनट":"minute","सेकंड":"second","रुकिए":"rukiye","रुको":"ruko","हां":"haan",
  "बना":"bana","दो":"do","तुलना":"compare","सप्लायर":"supplier","कोटेशन":"quotation",
  "आरएफक्यू":"rfq","ऐप":"app","डिलीवरी":"delivery","सिस्टम":"system","खर्चा":"kharcha",
  "हाँ":"haan","जी":"ji","ठीक":"theek","है":"hai","अच्छा":"achha","बिल्कुल":"bilkul",
  "समझ":"samajh","गया":"gaya","गई":"gayi","गए":"gaye","हटा":"hata","बनाओ":"banao",
  "बनाया":"banaya","आपने":"aapne","इसमें":"ismein","लेता":"leta","फैसला":"faisla",
  "ओकनो":"okno","ओक्नो":"okno","एनएचबी":"nhb","शापोटूल्स":"shapotools","ओप्रो":"opro",
  "वेबसाइट":"website","पोर्टल":"portal","का":"ka","की":"ki","काम":"kaam","करता":"karta",
  "यह":"yeh","ये":"yeh"
}));
export function matchingText(text:string) {
  return text.toLowerCase().replace(/(?<![\p{L}\p{M}])(?:आर[ .-]+एफ[ .-]+क्यू|एन[ .-]+एच[ .-]+बी|शापो\s+टूल्स)(?![\p{L}\p{M}])/gu,
      phrase=>phrase.replace(/[ .-]+/g,""))
    .replace(/[\p{L}\p{M}]+/gu,w=>hindiCues.get(w)??w)
    .replace(/।/g,".").replace(/[’‘]/g,"'").replace(/\s+/g," ").trim()
    .replace(/\b(?:nhi|nahin|nai)\b/g,"nahi")
    .replace(/\b(?:chahie|chaiye|chahiyeh)\b/g,"chahiye")
    .replace(/\b(?:choro|chhoro|chodo)\b/g,"chhodo")
    .replace(/\bpahle\b/g,"pehle")
    .replace(/\b(?:jawab|javaab|jawaab)\b/g,"reply")
    .replace(/\b(?:milana|milaana|milate|milaate|tulna)\b/g,"compare");
}

// A pause after the lead-in alone is not a request to build anything.
export function unfinishedLeadIn(normalized:string) {
  return /^(?:(?:we|i) (?:need|want)(?: an?)?|(?:humein )?ek aisa(?: system| app| tool)?(?: chahiye)?)[,.! ]*$/.test(normalized);
}

// Suppress standalone controls downstream. Keep the raw turn for review.
// Anchor both ends so product requests about sharing or previews still count.
export function meetingControl(text:string){
  const line=matchingText(text).replace(/[^a-z0-9'\p{L}]+/gu," ").trim();
  return /^(?:(?:ok(?:ay)?|please|now) )*(?:(?:share )+(?:(?:this|the|my) )?(?:tab|screen|window)(?: instead)?|(?:open|click|show) (?:the )?(?:preview link|preview|presenter view)|keep (?:this|the) (?:plan approved|scope)|(?:start|stop) (?:the )?(?:transcription|screen sharing|presenting)|(?:we'll|let's) end(?: the (?:meet|call|meeting))?)$/.test(line);
}

// The overlay is English even when the customer speaks Hindi. Reject obvious
// untranslated text rather than showing it or spending a second generation.
export function englishDetail(text:string) {
  return !/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text) &&
    !/\b(?:aap|aapne|aapko|aapka|hume|humein|humko|mujhe|hai|hain|hoon|kya|kaise|kaun|kitna|kitne|aisa|isme|ismein|haan|nahi|nhi|chahiye|chhodo|rukiye|pehle|rehne do|theek hai|kharcha|banayein|sakte|karo|lagta|padta|kaunsa|karenge|mein|karna|karein|karne|wala|chahte)\b/i.test(text);
}

export const pause=/^(?:(?:please|ji|bas) [, ]*)?(?:hold on|give (?:me|us) a (?:moment|minute|second)|one (?:moment|second)|wait a (?:minute|moment|second)|ek (?:minute|min|second|sec|pal)|(?:zara |thoda )?(?:ruko|rukiye|ruk jao|ruk jaiye|rukna))\b/i;
export const commercial=/\b(?:guarantee|deadline|how much|pricing|budget|cost|price|timeline|kharcha|keemat|kitn[ae] (?:paisa|paise|lagega|lagenge|loge|din)|kab tak|kitne mein)\b/i;
export const negative=/\b(?:nahi|mat|chhodo|rehne do|baad (?:mein|me)|hata do)\b/;
export const tentative=/\b(?:shayad|agar|kaash|kash|hota toh?|hoti toh?|soch rahe|ho sakta|dekhte hain|what if|if we|it would be nice|could use|would help|wish we)\b/;
export const pain=/\b(?:haath se|manually|manual|padta hai|padti hai|lagta hai|lagti hai|lag jaata hai|lag jata hai|dikkat|takleef|takes? (?:us |me )?(?:hours|all day)|spend\w* .{0,45}(?:hours?|days?|evenings?)|retyping|copy[ -]?past\w*|keep missing)\b/;
export const goAhead=/^(?:haan|theek hai)[, ]+(?:bana do|kar do|shuru karo|go ahead)[.! ]*$/;
export const request=/\b(?:chahiye|bana do|bana dijiye|bana dena|add kar do|automate kar do)\b/;
export const asking=/\b(?:kya|kaise|kaun|kab|kitn[aei]|sakte hain|sakte ho|chahiye tha)\b/;

// An explicit reset ends the earlier subject even if the replacement has no match.
export function newTopic(text:string) {
  const correction=/\b(?:forget|skip|drop|ignore|not)\b[^.!?;]*?(?:[.!?;]|,?\s+(?:i meant|we meant|instead we need)\s+)\s*(.+)/.exec(text);
  if(correction)return correction[1];
  const rejected=/\bnahi(?: chahiye| karna| karne)?\b(?:[,.!;:—-]+ *| (?=(?:ab|hume|humko|bas|sirf)\b)|$)(.*)/.exec(text);
  if(rejected)return rejected[1];
  const change=/\b(?:chhodo|rehne do|never mind|different topic|switching gears|change of topic|moving on to|let's move on to|i meant|mera matlab|dusri baat|doosri baat)\b(?:[,.!;: —-]+|$)(.*)/.exec(text);
  return change?.[1];
}

export function withdrawalTarget(text:string) {
  if(/\?|\b(?:kya|shayad|agar|kaise|kyun|lekin|but)\b/.test(text))return;
  const target=/^([^.,!;]{1,120}?) (?:chhodo|rehne do|nahi chahiye|mat banao|hata do)[.! ]*$/.exec(text)?.[1];
  if(!target)return;
  if(/^(?:isko|ise|usko|usse|yeh?|woh?)$/.test(target))return "that";
  return target.replace(/^(?:humein|hume|humko|mujhe|abhi) /,"").replace(/ ko$/,"");
}

const references=[
  /^(?:have you |have we )?(?:done |built |seen )?(?:this|that|it|anything similar)(?: before)?$/,
  /^(?:any examples?|how did (?:that|it) work|tell me more|who (?:decides|chooses|reviews|approves))$/,
  /^(?:kya )?(?:aapne |aap ne )?(?:pehle )?(?:aisa|waisa|yeh?|is tarah ka)(?: kuch)?(?: pehle)?(?: bhi)? (?:banaya|kiya|dekha)(?: hai| tha)?$/,
  /^(?:isme|ismein|usme|usmein) (?:final )?(?:decision |faisla )?kaun (?:leta|karta|karega|decide karta|approve karta)(?: hai)?$/,
  /^(?:(?:yeh?|woh?) kaise (?:kaam )?(?:karta|hua|kiya)(?: hai| tha)?|koi example)$/
];
export function followUp(text:string) {
  const phrase=text.replace(/[?!. ]+$/,"");
  return references.some(pattern=>pattern.test(phrase));
}
