import dotenv from "dotenv";
import { loadClinicProfile } from "./clinic/profile.js";

dotenv.config();

export const config = {
  port: Number(process.env.PORT || 3000),
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "",
  clinic: loadClinicProfile(),
  openai: {
    apiKey: process.env.OPENAI_API_KEY || "",
    enabled: process.env.OPENAI_ENABLED !== "false",
    model: process.env.OPENAI_REALTIME_MODEL || "gpt-realtime-2.1",
    voice: process.env.OPENAI_REALTIME_VOICE || "marin",
  },
  twilio: {
    accountSid: process.env.TWILIO_ACCOUNT_SID || "",
    apiKeySid: process.env.TWILIO_API_KEY_SID || "",
    apiKeySecret: process.env.TWILIO_API_KEY_SECRET || "",
    twimlAppSid: process.env.TWILIO_TWIML_APP_SID || "",
    clientIdentity: process.env.TWILIO_CLIENT_IDENTITY || "clinic-browser-agent",
  },
  googleCalendar: {
    calendarId: process.env.GOOGLE_CALENDAR_ID || "",
    serviceAccountKey: process.env.GOOGLE_SERVICE_ACCOUNT_KEY || "",
  },
};

export function requireEnv(values: Record<string, string | undefined>): void {
  const missing = Object.entries(values)
    .filter(([, value]) => !value)
    .map(([name]) => name);

  if (missing.length > 0) {
    throw new Error(`Missing required environment values: ${missing.join(", ")}`);
  }
}
