import { appendFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

const logDir = path.resolve("logs");
const logFile = path.join(logDir, "call-transcript.jsonl");

export interface TranscriptTurn {
  speaker: "caller" | "assistant";
  text: string;
  language: string;
  at: string;
}

export interface CallTranscriptRecord {
  id: string;
  callSid: string | null;
  streamSid: string | null;
  createdAt: string;
  turns: TranscriptTurn[];
}

// Written once per call on close, regardless of whether it ended in a
// booking — appointment-intake.jsonl only captures calls that book, which
// misses most language-mismatch failures worth auditing.
export async function appendCallTranscriptLog(
  callSid: string | null,
  streamSid: string | null,
  turns: TranscriptTurn[],
): Promise<CallTranscriptRecord> {
  await mkdir(logDir, { recursive: true });

  const record: CallTranscriptRecord = {
    id: randomUUID(),
    callSid,
    streamSid,
    createdAt: new Date().toISOString(),
    turns,
  };

  await appendFile(logFile, `${JSON.stringify(record)}\n`, "utf8");
  return record;
}
