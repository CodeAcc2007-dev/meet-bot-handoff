import { readFileSync } from "node:fs";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import {recap,speakerLabel} from "../web/dialogue.js";
import { type Meeting } from "./sales-analysis.ts";
import type { Project } from "./sales.ts";

import {headings} from "./debrief.ts";

export async function hostedReport(meeting:Meeting, projects:Project[], origin:string) {
  const doc = await PDFDocument.create();
  doc.setTitle(meeting.title);
  doc.registerFontkit(fontkit);
  // Static instance of the bundled Plex font. Fontkit cannot safely subset WOFF2 composite glyphs.
  const font = await doc.embedFont(readFileSync(new URL("../web/fonts/ibm-plex-sans-report.ttf",import.meta.url)),{subset:true});
  const ink = rgb(0.08,0.11,0.15), blue = rgb(0.14,0.31,0.64);
  function sheet() {
    const page = doc.addPage([595,842]);
    page.drawText("AlphaCode AI    /    Meeting record",{font,size:10,x:48,y:797,color:blue});
    page.drawText(String(doc.getPageCount()),{font,size:10,x:530,y:797,color:blue});
    page.drawLine({start:{x:48,y:786},end:{x:547,y:786},thickness:0.5,color:blue});
    return page;
  }
  let page = sheet(), y = 750;
  function write(value:string, size=11) {
    const heading = size > 11;
    if (heading) y -= 12;
    const line = (text:string)=>{
      if (y < (heading ? 88 : 50)) { page = sheet(); y = 750; }
      page.drawText(text,{font,x:48,y,size,color:heading?blue:ink});
      y -= size*1.45;
    };
    let row = "";
    const fits = (s:string)=>font.widthOfTextAtSize(s,size) <= 497;
    for (let word of value.replaceAll("₹","INR ").split(/\s+/)) {
      if (row && !fits(row+" "+word)) { line(row); row=""; }
      if (!fits(word)) {
        let piece = "";
        for (const letter of word) {
          if (!fits(piece+letter)) { line(piece); piece=""; }
          piece += letter;
        }
        word = piece;
      }
      row += (row ? " " : "") + word;
    }
    if (row) line(row);
    y -= 5;
  }
  write(meeting.title,21);
  write(new Date(meeting.createdAt).toUTCString()+"   /   "+(meeting.endedAt ? "Completed" : "In progress"));
  write(origin+"/#record/"+encodeURIComponent(meeting.id));
  const {rows,story,excerpts,points}=recap(meeting);
  write(story.length && excerpts?"Conversation excerpts":"Summary",15);
  if(story.length){
    for(const row of story)write(row.label+"  —  "+row.text+(row.overlap?"  (Overlapping speech)":""));
  }else{
    if (!meeting.summary.length) write(meeting.endedAt ? "No summary points recorded." : "This call is still open.");
    meeting.summary.forEach(note=>write(note));
  }
  for(const [key,label] of Object.entries(headings)){
    if(key==="overview")continue;
    const items=points.filter(p=>p.section===key);
    if(!items.length)continue;
    write(label,15);
    for(const p of items)write("• "+p.text+"   ("+speakerLabel(meeting.turns[p.turn-1])+")");
  }
  const notes=meeting.notes;
  if(notes){
    if(notes.participants)write(notes.participants);
    if(notes.details){write("Discussion",15);write(notes.details);}
    for(const [title,items] of [["Requirements",notes.requirements],["Agreed decisions",notes.decisions],["To do",notes.tasks]] as const){
      if(items.length)write(title,15);
      for(const item of items)write((items===notes.tasks && notes.completed.includes(item)?"Done · ":"")+item);
    }
  }
  if (meeting.agreements?.length) {
    write("Decisions",15);
    meeting.agreements.forEach(a=>write((a.withdrawnTurnId?"Withdrawn":"Agreed")+" · "+a.scope));
  }
  if (meeting.actions.length) write("Build briefs",15);
  for (const a of meeting.actions) {
    write(a.status+" · "+a.brief);
    if (a.approvedBrief) write("Approved for OpenAI · "+a.approvedBrief);
  }
  for(const job of meeting.deliveries??[]){
    if(job.phase!=="ready" || !job.path || !/^\/p\/[a-f0-9]{48}$/.test(job.path))continue;
    write("Meeting MVP",15);
    if(job.brief)write(job.brief);
    write(origin+job.path);
  }
  if (projects.length) write("Projects",15);
  for (const project of projects) {
    write((project.preview?.title ?? "Demo")+" · "+project.status);
    write(project.brief);
    if (project.preview) {
      write(project.preview.description);
      write(project.preview.steps.join(" / "));
      write(origin+"/#demo/"+project.id);
    }
  }
  if (meeting.suggestions.length) write("Suggestions",15);
  for (const s of meeting.suggestions) {
    write(s.text);
    for (const detail of s.details??[]) write("• "+detail);
    if (s.approvedBrief) write("Approved input · "+s.approvedBrief);
    if (s.source) write(s.source.title+"   "+s.source.url);
    if (s.sourceText) write(s.sourceText);
  }
  write(meeting.source==="recording" ? "Recording notes" : "Transcript",15);
  for(const row of rows)write(Math.floor(row.start/60)+":"+String(Math.floor(row.start%60)).padStart(2,"0")+"   "+row.label+(row.overlap?" (Overlapping speech)":"")+"    "+row.text);
  return Buffer.from(await doc.save());
}
