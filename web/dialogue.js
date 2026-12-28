// Names and roles come only from capture or the call roster, never from generated text.
export function speakerLabel({speaker,side}) {
  if (side === "unknown") return /^you$/i.test(speaker) ? "Unassigned speaker" : speaker+" · Unassigned";
  if (side !== "client" && /^(you|salesperson|rep)$/i.test(speaker)) return "You · Salesperson";
  if (side) return speaker+" · "+(side==="client" ? "Client" : "Our team");
  if (speaker==="Meet participants") return "Other side · Meet audio";
  if (!speaker || /^(call audio|speaker|meet participant)$/i.test(speaker)) return "Unassigned speaker";
  return speaker;
}

// Preserve original turn references even when a longer speech final arrives after a reply.
export function dialogue(meeting) {
  const pieces=[];
  meeting.turns.forEach((source,index)=>{
    const ranges=source.phrases || [{offset:0,start:source.start}];
    ranges.forEach(({offset,start,end},i)=>{
      pieces.push({...source,start,end,offset,turn:index+1,
        text:source.text.slice(offset,ranges[i+1]?.offset).trimEnd()});
    });
  });
  pieces.sort((a,b)=>a.start-b.start);
  const rows=[];
  const active=new Map();
  for (const piece of pieces) {
    for(const [speaker,prior] of active) {
      if(prior.end<=piece.start)active.delete(speaker);
      else if(speaker!==piece.speaker)piece.overlap=prior.overlap=true;
    }
    const last=rows.at(-1);
    if(last?.turn===piece.turn) {
      last.text=meeting.turns[piece.turn-1].text.slice(last.offset,piece.offset+piece.text.length);
      last.end=piece.end;
      if(piece.overlap)last.overlap=true;
    } else {
      piece.anchor="turn-"+piece.turn+(piece.offset?"-"+piece.offset:"");
      piece.label=speakerLabel(piece);
      rows.push(piece);
    }
    if(piece.end!==undefined)active.set(piece.speaker,rows.at(-1));
  }
  return rows;
}

export function recap(meeting) {
  const rows=dialogue(meeting);
  const notes=meeting.debrief;
  const points=notes?.state==="ready"?notes.points:notes?.previous || [];
  const byAnchor=new Map(points.filter(p=>p.section==="exchange").map(p=>[pointAnchor(p),p.text]));
  let story=rows.filter(row=>byAnchor.has(row.anchor)).map(row=>({...row,text:byAnchor.get(row.anchor)}));
  const excerpts=!story.length;
  if(excerpts && meeting.endedAt && !meeting.source){
    const checks=new Set(meeting.suggestions.filter(s=>s.kind==="check").map(s=>s.turnId));
    story=rows.filter(row=>!row.control && !checks.has(row.id) &&
      !/^(?:hi|hello|ok(?:ay)?|thanks?|hmm|yeah|uh)[.?! ]*$/i.test(row.text) &&
      !/https?:|@|\b(?:password|secret|token|api[ _-]?key)\b|sk-|(?:\d[ ().-]*){9}/i.test(row.text))
      .slice(0,12).map(row=>({...row,text:"“"+(row.text.length>220 ? row.text.slice(0,217).trimEnd()+"…" : row.text)+"”"}));
  }
  return {rows,story,excerpts,points};
}
export function pointAnchor(point){
  return "turn-"+point.turn+(point.offset?"-"+point.offset:"");
}
