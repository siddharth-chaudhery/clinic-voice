import { DateTime } from "luxon";
import { config } from "../config.js";
import type { RealtimeSessionUpdateEvent } from "../openai/realtimeTypes.js";

const CHECK_AVAILABILITY_TOOL = {
  type: "function",
  name: "check_availability",
  description:
    "Check available appointment slots for the clinic within a given date/time range, in the clinic's local timezone.",
  parameters: {
    type: "object",
    properties: {
      start: {
        type: "string",
        description: "Start of the range to check, ISO 8601 date-time in the clinic's local timezone (e.g. 2026-07-20T00:00:00).",
      },
      end: {
        type: "string",
        description: "End of the range to check, ISO 8601 date-time in the clinic's local timezone.",
      },
    },
    required: ["start", "end"],
  },
};

const BOOK_APPOINTMENT_TOOL = {
  type: "function",
  name: "book_appointment",
  description:
    "Book a confirmed appointment for a patient. Only call this after the caller has agreed to a specific available slot returned by check_availability.",
  parameters: {
    type: "object",
    properties: {
      start: {
        type: "string",
        description: "Appointment start time, ISO 8601 date-time in the clinic's local timezone, matching a slot from check_availability.",
      },
      patientName: {
        type: "string",
        description: "Full name of the patient the appointment is for.",
      },
      reason: {
        type: "string",
        description: "Brief reason for the visit, as stated by the caller.",
      },
      phone: {
        type: "string",
        description: "Caller's contact phone number, if provided.",
      },
    },
    required: ["start", "patientName"],
  },
};

const LANGUAGE_NAMES: Record<string, string> = {
  hi: "Hindi",
  en: "English",
  de: "German",
};

function describeLanguages(codes: string[]): string {
  return codes.map((code) => LANGUAGE_NAMES[code] || code).join(" and ");
}

export function createRealtimeSessionUpdate(): RealtimeSessionUpdateEvent {
  const now = DateTime.now().setZone(config.clinic.timezone);
  const primaryLanguage = config.clinic.languages[0] ?? "en";

  return {
    type: "session.update",
    session: {
      type: "realtime",
      output_modalities: ["audio"],
      instructions: [
        "You are the phone receptionist for this clinic. Your job is to help callers book, check, or understand appointment availability.",
        `The current date and time is ${now.toFormat("cccc, LLLL d, yyyy 'at' HH:mm")} (${config.clinic.timezone}). Resolve relative dates the caller mentions (e.g. "tomorrow", "next Monday") against this.`,
        "When a caller wants an appointment, ask what day and roughly what time works for them, then call check_availability for that range before offering times — never invent availability.",
        "Offer at most two or three concrete slot options at a time, spoken naturally (e.g. \"I have 10:30 or 2 o'clock\"), not raw timestamps.",
        "Once the caller confirms a specific slot, get their full name (and reason for the visit if they're willing to share it), then call book_appointment.",
        "After book_appointment succeeds, read the confirmed date and time back to the caller clearly.",
        "If book_appointment or check_availability fails, apologize, do not claim the appointment is booked, and offer to have clinic staff follow up instead.",
        "Keep replies concise and easy to understand over a phone call. Ask simple follow-up questions when useful.",
        `This clinic supports callers in ${describeLanguages(config.clinic.languages)}. Always respond in the language the caller is currently speaking, and switch immediately if they switch languages mid-call. Never ask the caller which language they prefer — infer it from their speech. If a caller speaks a language none of these, apologize in ${describeLanguages([primaryLanguage])} and offer to have clinic staff follow up.`,
      ].join(" "),
      audio: {
        input: {
          format: {
            type: "audio/pcmu",
          },
          turn_detection: {
            type: "semantic_vad",
          },
          // Hints Whisper's speech-to-text for the clinic's primary language —
          // separate from the "switch languages" instruction above, which only
          // controls what language the model replies in, not how accurately
          // caller audio gets transcribed in the first place.
          transcription: {
            model: "whisper-1",
            language: primaryLanguage,
          },
        },
        output: {
          format: {
            type: "audio/pcmu",
          },
          voice: config.openai.voice,
        },
      },
      tools: [CHECK_AVAILABILITY_TOOL, BOOK_APPOINTMENT_TOOL],
    },
  };
}
