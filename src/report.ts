import {recap,speakerLabel} from "../web/dialogue.js";
import {headings} from "./debrief.ts";
import { cloud } from "./cloud.ts";
import type { Meeting } from "./sales-analysis.ts";
import type { Project } from "./sales.ts";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { SalesError, type Sales } from "./sales.ts";

const script = fileURLToPath(new URL("./meeting-report.py", import.meta.url));
let active = 0;

export async function exportReport(sales: Sales, meetingPath: string, origin: string) {
  const meeting = sales.dispatch("GET", meetingPath);
  const projects = sales.dispatch("GET", meetingPath + "/projects");
  if (active >= 2) throw new SalesError(429, "Two reports are being exported. Try again in a moment.");
  active++;
  if (cloud) {
    try { return await (await import("./hosted-report.ts")).hostedReport(meeting as Meeting,projects as Project[],origin); }
    finally { active--; }
  }
  try {
    return await new Promise<Buffer>((resolve, reject) => {
      const child = spawn("python3", [script], { stdio: ["pipe", "pipe", "ignore"], timeout: 60000 });
      const chunks: Buffer[] = [];
      const failed = () => reject(new SalesError(503, "PDF export failed. Check the local WeasyPrint installation and retry."));
      child.once("error", failed);
      child.stdout.on("data", chunk => chunks.push(chunk));
      child.stdin.on("error", failed);
      child.once("close", code => code === 0 ? resolve(Buffer.concat(chunks)) : failed());
      const call=meeting as Meeting;
      child.stdin.end(JSON.stringify({meeting,projects,origin,headings,labels:call.turns.map(speakerLabel),...recap(call)}));
    });
  } finally { active--; }
}
