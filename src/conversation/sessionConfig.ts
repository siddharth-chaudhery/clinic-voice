import { config } from "../config.js";
import type { RealtimeSessionUpdateEvent } from "../openai/realtimeTypes.js";

export function createRealtimeSessionUpdate(): RealtimeSessionUpdateEvent {
  return {
    type: "session.update",
    session: {
      type: "realtime",
      output_modalities: ["audio"],
      instructions: [
        "You are a friendly, natural voice assistant.",
        "Have a normal conversation with the caller.",
        "Keep replies concise and easy to understand over a phone call.",
        "Ask simple follow-up questions when useful.",
        "Do not mention appointments, clinics, tools, logs, or backend systems unless the caller asks about them.",
      ].join(" "),
      audio: {
        input: {
          format: {
            type: "audio/pcmu",
          },
          turn_detection: {
            type: "semantic_vad",
          },
        },
        output: {
          format: {
            type: "audio/pcmu",
          },
          voice: config.openai.voice,
        },
      },
      tools: [],
    },
  };
}
