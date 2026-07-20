import { appendFile, mkdir } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import path from "node:path";

const logDir = path.resolve("logs");
const logFile = path.join(logDir, "appointment-intake.jsonl");

export interface AppointmentIntakeInput {
  callSid: string | null;
  streamSid: string | null;
  intake: unknown;
}

export interface AppointmentIntakeRecord extends AppointmentIntakeInput {
  id: string;
  createdAt: string;
}

export async function appendAppointmentLog({
  callSid,
  streamSid,
  intake,
}: AppointmentIntakeInput): Promise<AppointmentIntakeRecord> {
  await mkdir(logDir, { recursive: true });

  const record: AppointmentIntakeRecord = {
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    callSid,
    streamSid,
    intake,
  };

  await appendFile(logFile, `${JSON.stringify(record)}\n`, "utf8");
  return record;
}
