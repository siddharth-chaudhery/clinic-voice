import WebSocket, { WebSocketServer, type RawData } from "ws";
import { config, requireEnv } from "../config.js";
import { createRealtimeSessionUpdate } from "../conversation/sessionConfig.js";
import { appendAppointmentLog } from "../logging/appointmentLog.js";
import { appendCallTranscriptLog, type TranscriptTurn } from "../logging/callTranscriptLog.js";
import { detectSpokenLanguage, hasDevanagariScript } from "../conversation/detectLanguage.js";
import { createSchedulingProvider, type SchedulingProvider } from "../scheduling/provider.js";
import { OutsideWorkingHoursError } from "../scheduling/workingHours.js";
import type { ClinicProfile } from "../clinic/profile.js";
import type { TwilioMediaStreamEvent, TwilioOutboundEvent } from "../twilio/mediaStreamTypes.js";
import type {
  RealtimeClientEvent,
  RealtimeFunctionCallItem,
  RealtimeServerEvent,
} from "./realtimeTypes.js";

const OPEN = WebSocket.OPEN;

let schedulingProviderPromise: Promise<SchedulingProvider> | null = null;

function getSchedulingProvider(): Promise<SchedulingProvider> {
  if (!schedulingProviderPromise) {
    schedulingProviderPromise = createSchedulingProvider(config.clinic).catch((error) => {
      schedulingProviderPromise = null;
      throw error;
    });
  }
  return schedulingProviderPromise;
}

interface BridgeState {
  streamSid: string | null;
  callSid: string | null;
  openaiWs: WebSocket | null;
  openaiReady: boolean;
  mediaFramesReceived: number;
  pendingAudio: RealtimeClientEvent[];
  transcript: TranscriptTurn[];
  lastCallerLanguage: string | null;
}

export function attachMediaStreamServer(wss: WebSocketServer): void {
  wss.on("connection", (twilioWs: WebSocket) => {
    const state: BridgeState = {
      streamSid: null,
      callSid: null,
      openaiWs: null,
      openaiReady: false,
      mediaFramesReceived: 0,
      pendingAudio: [],
      transcript: [],
      lastCallerLanguage: null,
    };

    console.log("[twilio:ws] connected to /media-stream");

    if (config.openai.enabled) {
      connectOpenAI(state, twilioWs);
    } else {
      console.log("[openai] disabled; Twilio audio will be logged but not forwarded");
    }

    twilioWs.on("message", (raw: RawData) => {
      handleTwilioMessage(state, twilioWs, raw.toString()).catch((error) => {
        console.error("Twilio message handling failed:", error);
      });
    });

    twilioWs.on("close", () => {
      console.log("[twilio:ws] closed", {
        streamSid: state.streamSid,
        callSid: state.callSid,
        mediaFramesReceived: state.mediaFramesReceived,
      });
      closeSocket(state.openaiWs);
      flushCallTranscriptLog(state);
    });

    twilioWs.on("error", (error: Error) => {
      console.error("Twilio WebSocket error:", error);
      closeSocket(state.openaiWs);
    });
  });
}

function connectOpenAI(state: BridgeState, twilioWs: WebSocket): void {
  requireEnv({ OPENAI_API_KEY: config.openai.apiKey });

  const url = `wss://api.openai.com/v1/realtime?model=${encodeURIComponent(config.openai.model)}`;
  const openaiWs = new WebSocket(url, {
    headers: {
      Authorization: `Bearer ${config.openai.apiKey}`,
      "OpenAI-Safety-Identifier": "clinic-voice-local-mvp",
    },
  });

  state.openaiWs = openaiWs;

  openaiWs.on("open", () => {
    state.openaiReady = true;
    openaiWs.send(JSON.stringify(createRealtimeSessionUpdate()));
    // Trigger the model to speak first so the mandatory AI-disclosure greeting
    // (see sessionConfig.ts) happens before the caller says anything, not
    // only after their first turn triggers a response via turn detection.
    openaiWs.send(JSON.stringify({ type: "response.create" }));
    flushPendingAudio(state);
  });

  openaiWs.on("message", (raw: RawData) => {
    handleOpenAIMessage(state, twilioWs, raw.toString()).catch((error) => {
      console.error("OpenAI message handling failed:", error);
    });
  });

  openaiWs.on("close", () => {
    state.openaiReady = false;
    closeSocket(twilioWs);
  });

  openaiWs.on("error", (error: Error) => {
    console.error("OpenAI WebSocket error:", error);
    state.openaiReady = false;
    closeSocket(twilioWs);
  });
}

async function handleTwilioMessage(state: BridgeState, twilioWs: WebSocket, raw: string): Promise<void> {
  const message: TwilioMediaStreamEvent = JSON.parse(raw);

  if (message.event === "start") {
    state.streamSid = message.start?.streamSid || message.streamSid || null;
    state.callSid = message.start?.callSid || null;
    console.log("[twilio:ws] media stream started", {
      streamSid: state.streamSid,
      callSid: state.callSid,
      accountSid: message.start?.accountSid,
      tracks: message.start?.tracks,
      customParameters: message.start?.customParameters,
      mediaFormat: message.start?.mediaFormat,
    });
    return;
  }

  if (message.event === "media" && message.media?.payload) {
    state.mediaFramesReceived += 1;
    if (state.mediaFramesReceived === 1 || state.mediaFramesReceived % 50 === 0) {
      console.log("[twilio:ws] media frame received", {
        streamSid: state.streamSid,
        frames: state.mediaFramesReceived,
        track: message.media.track,
        chunk: message.media.chunk,
        timestamp: message.media.timestamp,
        payloadBytesBase64: message.media.payload.length,
      });
    }

    if (!config.openai.enabled) {
      return;
    }

    sendOpenAIOrQueue(state, {
      type: "input_audio_buffer.append",
      audio: message.media.payload,
    });
    return;
  }

  if (message.event === "stop") {
    console.log("[twilio:ws] media stream stopped", {
      streamSid: state.streamSid,
      callSid: state.callSid,
      mediaFramesReceived: state.mediaFramesReceived,
    });
    closeSocket(state.openaiWs);
    closeSocket(twilioWs);
  }
}

async function handleOpenAIMessage(state: BridgeState, twilioWs: WebSocket, raw: string): Promise<void> {
  const message: RealtimeServerEvent = JSON.parse(raw);

  if (message.type === "error") {
    console.error("OpenAI Realtime error:", JSON.stringify("error" in message ? message.error : message));
    return;
  }

  if (message.type === "input_audio_buffer.speech_started" && state.streamSid) {
    sendTwilio(twilioWs, {
      event: "clear",
      streamSid: state.streamSid,
    });
    return;
  }

  if (
    (message.type === "response.output_audio.delta" || message.type === "response.audio.delta") &&
    "delta" in message &&
    message.delta
  ) {
    sendTwilio(twilioWs, {
      event: "media",
      streamSid: state.streamSid,
      media: {
        payload: message.delta,
      },
    });
    return;
  }

  if (message.type === "response.output_item.done" && "item" in message && message.item?.type === "function_call") {
    await handleFunctionCall(state, message.item as RealtimeFunctionCallItem);
    return;
  }

  if (message.type === "conversation.item.input_audio_transcription.completed" && message.transcript) {
    recordTranscriptTurn(state, "caller", message.transcript);
    return;
  }

  if (
    (message.type === "response.output_audio_transcript.done" || message.type === "response.audio_transcript.done") &&
    message.transcript
  ) {
    recordTranscriptTurn(state, "assistant", message.transcript);
  }
}

// TODO(language-detection): matchesCaller was removed — Devanagari-only
// checks flagged romanized Hindi replies as mismatches; see project memory
// "language-detection-todo" before re-adding it.
function recordTranscriptTurn(state: BridgeState, speaker: TranscriptTurn["speaker"], text: string): void {
  if (speaker === "caller") {
    const language = detectSpokenLanguage(text, config.clinic.languages);
    state.lastCallerLanguage = language;
    state.transcript.push({ speaker, text, language, at: new Date().toISOString() });
    return;
  }

  const expectedLanguage = state.lastCallerLanguage ?? config.clinic.languages[0] ?? "en";
  const language = hasDevanagariScript(text) ? "hi" : expectedLanguage;

  state.transcript.push({ speaker, text, language, at: new Date().toISOString() });
}

function flushCallTranscriptLog(state: BridgeState): void {
  if (state.transcript.length === 0) {
    return;
  }

  appendCallTranscriptLog(state.callSid, state.streamSid, state.transcript).catch((error) => {
    console.error("Failed to write call transcript log:", error);
  });
}

async function handleFunctionCall(state: BridgeState, item: RealtimeFunctionCallItem): Promise<void> {
  let output: unknown;

  try {
    switch (item.name) {
      case "check_availability":
        output = await handleCheckAvailability(item);
        break;
      case "book_appointment":
        output = await handleBookAppointment(state, item);
        break;
      default:
        console.warn(`[bridge] Unknown function call: ${item.name}`);
        return;
    }
  } catch (error) {
    console.error(`[bridge] Function call "${item.name}" failed:`, error);
    if (error instanceof OutsideWorkingHoursError) {
      output = { error: "outside_working_hours", message: error.message, workingHours: error.workingHours };
    } else {
      output = { error: (error as Error).message };
    }
  }

  sendOpenAIOrQueue(state, {
    type: "conversation.item.create",
    item: {
      type: "function_call_output",
      call_id: item.call_id,
      output: JSON.stringify(output),
    },
  });

  sendOpenAIOrQueue(state, {
    type: "response.create",
  });
}

function parseFunctionArguments(raw: string | undefined): Record<string, unknown> {
  try {
    return JSON.parse(raw || "{}");
  } catch (error) {
    throw new Error(`Invalid function call arguments: ${(error as Error).message}`);
  }
}

async function handleCheckAvailability(
  item: RealtimeFunctionCallItem,
): Promise<{ slots: unknown; workingHours: ClinicProfile["workingHours"] }> {
  const args = parseFunctionArguments(item.arguments);
  const start = args.start;
  const end = args.end;

  if (typeof start !== "string" || typeof end !== "string") {
    throw new Error("check_availability requires both start and end");
  }

  const provider = await getSchedulingProvider();
  const slots = await provider.getAvailability({ start, end });
  // Always include working hours, even when slots is non-empty — an empty
  // result on its own doesn't tell the model whether the range was outside
  // operating hours or just fully booked, and it needs that to explain the
  // result to the caller instead of blindly retrying other times.
  return { slots, workingHours: config.clinic.workingHours };
}

async function handleBookAppointment(state: BridgeState, item: RealtimeFunctionCallItem): Promise<{ booked: true; booking: unknown }> {
  const args = parseFunctionArguments(item.arguments);
  const start = args.start;
  const patientName = args.patientName;
  const reason = typeof args.reason === "string" ? args.reason : undefined;
  const phone = typeof args.phone === "string" ? args.phone : undefined;

  if (typeof start !== "string" || typeof patientName !== "string") {
    throw new Error("book_appointment requires both start and patientName");
  }

  const provider = await getSchedulingProvider();
  const booking = await provider.createBooking({ start, patientName, reason, phone });

  await appendAppointmentLog({
    callSid: state.callSid,
    streamSid: state.streamSid,
    intake: { booking, reason, phone },
  });

  return { booked: true, booking };
}

function sendOpenAIOrQueue(state: BridgeState, event: RealtimeClientEvent): void {
  if (state.openaiReady && state.openaiWs?.readyState === OPEN) {
    state.openaiWs.send(JSON.stringify(event));
    return;
  }

  state.pendingAudio.push(event);
}

function flushPendingAudio(state: BridgeState): void {
  while (state.pendingAudio.length > 0 && state.openaiWs?.readyState === OPEN) {
    const event = state.pendingAudio.shift();
    if (event) {
      state.openaiWs.send(JSON.stringify(event));
    }
  }
}

function sendTwilio(twilioWs: WebSocket, event: TwilioOutboundEvent): void {
  if (twilioWs.readyState === OPEN) {
    twilioWs.send(JSON.stringify(event));
  }
}

function closeSocket(socket: WebSocket | null): void {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    socket.close();
  }
}
