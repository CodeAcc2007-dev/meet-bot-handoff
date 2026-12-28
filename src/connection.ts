import { readFileSync, writeFileSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { join } from "node:path";

export function directory() {
  return process.env.MEET_BOT_DATA_DIR || join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "meet-bot");
}

export function openAIKey(): string | undefined {
  if (process.env.MEET_BOT_PUBLIC_ORIGIN) return process.env.OPENAI_API_KEY?.trim() || undefined;
  try {
    const config = JSON.parse(readFileSync(join(directory(), "openai-connection.json"), "utf8"));
    return typeof config.key === "string" && config.key.trim() ? config.key.trim() : undefined;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return process.env.OPENAI_API_KEY?.trim() || undefined;
    return undefined;
  }
}

export function setOpenAIKey(key: string | null) {
  const dir = directory();
  mkdirSync(dir, { mode: 0o700, recursive: true });
  const path = join(dir, "openai-connection.json");
  const temp = path + "." + randomUUID();
  try {
    writeFileSync(temp, JSON.stringify({key}), { mode: 0o600, flag: "wx" });
    renameSync(temp, path);
  } finally { rmSync(temp, { force: true }); }
}
