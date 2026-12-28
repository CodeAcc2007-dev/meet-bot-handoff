"""Render one locally stored meeting to an A4 PDF. JSON input and PDF output use pipes."""
from html import escape
import json
import sys
import re
from datetime import datetime
from urllib.parse import quote, urlparse
from weasyprint import HTML

def text(value):
    return escape(str(value or "")).replace("\n", "<br>")

def link(label, url):
    return f'<a href="{escape(url, quote=True)}">{text(label)}</a>' if urlparse(url).scheme in ("http", "https") else text(label)

def time_label(iso):
    return datetime.fromisoformat(iso.replace("Z", "+00:00")).astimezone().strftime("%d %b %Y · %H:%M %Z")

def section(label, content, empty):
    return f'<h2>{text(label)}</h2>' + (''.join(content) or f'<p class="muted">{text(empty)}</p>')

def report(payload):
    m = payload["meeting"]
    base = payload["origin"]
    turns = {turn["id"]:turn for turn in m["turns"]}
    labels=dict(zip(turns,payload["labels"]))
    def speech(row, original=False):
        overlap=" · Overlapping speech" if row.get("overlap") else ""
        if original:
            start=int(row["start"])
            return f'<h3>{start//60}:{start%60:02} &nbsp; {text(row["label"])}{overlap}</h3><p>{text(row["text"])}</p>'
        name,_,role=row["label"].partition(" · ")
        role=f' ({text(role)})' if role else ""
        return f'<p class="exchange"><b>{text(name)}</b>{role} {text(row["text"])}<i>{overlap}</i></p>'
    def evidence(turn_id):
        turn = turns.get(turn_id)
        return f' · {text(labels[turn_id])}' if turn else ""
    record = base + "/#record/" + quote(m["id"], safe="")
    parts = [f'<header>AlphaCode AI <span>Meeting record</span></header><h1>{text(m["title"])}</h1>',
             f'<p class="meta">{time_label(m["createdAt"])} &nbsp;·&nbsp; {len(turns)} speaker turns</p>',
             f'<p>{link("Open meeting in your workspace",record)}</p>']
    if m["endedAt"]:
        parts.append(f'<p class="meta">Ended {time_label(m["endedAt"])}</p>')
    if payload["story"]:
        parts.append(section("Conversation excerpts" if payload["excerpts"] else "Call summary",map(speech,payload["story"]),""))
    else:
        parts.append(section("Summary", (f'<p>{text(note)}</p>' for note in m["summary"]), "The call is still open." if not m["endedAt"] else "No summary points were recorded."))
    for key,heading in payload["headings"].items():
        items=[p for p in payload["points"] if p["section"]==key]
        if key!="overview" and items:
            parts.append(section(heading,(f'<p>{text(p["text"])} <b>{text(payload["labels"][p["turn"]-1])}</b></p>' for p in items),""))
    parts.append(section("Agreements", (f'<h3>{"Withdrawn" if a.get("withdrawnTurnId") else "Agreed on the call"}{evidence(a["turnId"])}</h3><p>{text(a["scope"])}</p>' for a in m.get("agreements", [])), "No explicit agreements recorded."))
    parts.append(section("Build briefs", (f'<h3>{text(a["status"].capitalize())}{evidence(a["turnId"])}</h3><p>{text(a["brief"])}</p>' + (f'<p><b>Approved for OpenAI</b><br>{text(a["approvedBrief"])}</p>' if a.get("approvedBrief") else "") for a in m["actions"]), "No build briefs recorded."))
    builds = []
    for job in reversed(m.get("deliveries", [])):
        if job["phase"] != "ready" or not re.fullmatch(r"/p/[a-f0-9]{48}",job.get("path","")):
            continue
        url = base + job["path"]
        builds.append(f'<h3>{link("Open MVP preview",url)}</h3><p>{text(job.get("brief"))}</p>')
    if builds:
        builds.append(f'<p>{link("Open meeting and Codex chats",base+"/#record/"+quote(m["id"],safe=""))}</p>')
        parts.append(section("Meeting MVP",builds,""))
    for_projects = []
    for p in payload["projects"]:
        preview = p.get("preview") or {}
        entry = f'<h3>{text(preview.get("title","Demo project"))} · {text(p["status"])}</h3><p>{text(p["brief"])}</p>'
        if preview:
            entry += f'<p>{text(preview.get("description"))}</p>'
            entry += f'<p><b>Fields</b> &nbsp; {text(", ".join(preview["fields"]))}<br><b>Steps</b> &nbsp; {text(" → ".join(preview["steps"]))}</p>'
            entry += f'<p>{link("Open project preview",base+"/#demo/"+quote(p["id"],safe=""))}</p>'
        if p.get("error"):
            entry += f'<p>{text(p["error"])}</p>'
        for_projects.append(entry)
    parts.append(section("Projects",for_projects,"No projects queued for this meeting."))
    suggestions = []
    for cue in m["suggestions"]:
        s = cue.get("source")
        source_url = s.get("url", "") if s else ""
        if source_url.startswith("/#demo/"):
            source_url = base + source_url
        src = link(s["title"], source_url) if s else ""
        title="Lookup during the call" if cue.get("kind")=="lookup" else "Suggested reply"+evidence(cue["turnId"])
        suggestions.append(f'<h3>{title}</h3><p>{text(cue["text"])}</p>' + (f'<p class="muted">Source · {src}</p>' if src else ""))
        for detail in cue.get("details",[]):
            suggestions.append(f'<p>• {text(detail)}</p>')
        if cue.get("kind") == "coach" and cue.get("approvedBrief"):
            suggestions.append(f'<p><b>Approved coaching input</b><br>{text(cue["approvedBrief"])}</p>')
        if cue.get("sourceText"):
            suggestions.append(f'<p class="muted">Evidence · {text(cue["sourceText"])}</p>')
    parts.append(section("Suggestions", suggestions, "No suggestions recorded."))
    parts.append(section("Full transcript",(speech(row,True) for row in payload["rows"]),"No finalized turns recorded."))
    css = """
    @page {size:A4; margin:19mm 22mm 21mm; @bottom-left {content:"AlphaCode AI   /   Internal"; font:9pt sans-serif; color:#555;} @bottom-right {content:counter(page) " / " counter(pages); font:9pt sans-serif;color:#555;}}
    body{font:11pt/1.5 'DejaVu Sans',sans-serif;color:#202425;overflow-wrap:anywhere;}
    header{font-size:10pt;font-weight:bold;padding-bottom:3mm;border-bottom:.5pt solid #68726d;}
    header span{float:right;color:#52645c;font-weight:normal;}
    h1{font-size:24pt;line-height:1.1;margin:9mm 0 3mm;}
    h2{font-size:16pt;margin:8mm 0 2mm;padding-top:2mm;border-top:.6pt solid #c0c7c3;break-after:avoid;}
    h3{font-size:10pt;margin:4mm 0 1mm;color:#40584c;break-after:avoid;}
    .exchange{margin:0 0 3mm;break-inside:avoid} .exchange b{color:#315847}
    p{margin:1mm 0 2mm;orphans:2;widows:2;} .meta,.muted{color:#535e58;font-size:10pt;} a{color:#315948;}
    """
    return HTML(string=f'<html lang="en"><meta charset="utf-8"><title>{text(m["title"])}</title><style>{css}</style>' + "".join(parts) + "</html>").write_pdf()

if __name__ == "__main__":
    sys.stdout.buffer.write(report(json.load(sys.stdin)))
