import WebSocket from "ws";
import { config, requireEnv } from "../config.js";
import { createRealtimeSessionUpdate } from "../conversation/sessionConfig.js";
import { appendAppointmentLog } from "../logging/appointmentLog.js";

const OPEN = WebSocket.OPEN;

export function attachMediaStreamServer(wss) {
  wss.on("connection", (twilioWs) => {
    const state = {
      streamSid: null,
      callSid: null,
      openaiWs: null,
      openaiReady: false,
      mediaFramesReceived: 0,
      pendingAudio: [],
    };

    console.log("[twilio:ws] connected to /media-stream");

    if (config.openai.enabled) {
      connectOpenAI(state, twilioWs);
    } else {
      console.log("[openai] disabled; Twilio audio will be logged but not forwarded");
    }

    twilioWs.on("message", (raw) => {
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
    });

    twilioWs.on("error", (error) => {
      console.error("Twilio WebSocket error:", error);
      closeSocket(state.openaiWs);
    });
  });
}

function connectOpenAI(state, twilioWs) {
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
    flushPendingAudio(state);
  });

  openaiWs.on("message", (raw) => {
    handleOpenAIMessage(state, twilioWs, raw.toString()).catch((error) => {
      console.error("OpenAI message handling failed:", error);
    });
  });

  openaiWs.on("close", () => {
    state.openaiReady = false;
    closeSocket(twilioWs);
  });

  openaiWs.on("error", (error) => {
    console.error("OpenAI WebSocket error:", error);
    state.openaiReady = false;
    closeSocket(twilioWs);
  });
}

async function handleTwilioMessage(state, twilioWs, raw) {
  const message = JSON.parse(raw);

  if (message.event === "start") {
    state.streamSid = message.start?.streamSid || message.streamSid;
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

    const event = {
      type: "input_audio_buffer.append",
      audio: message.media.payload,
    };
    sendOpenAIOrQueue(state, event);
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

async function handleOpenAIMessage(state, twilioWs, raw) {
  const message = JSON.parse(raw);

  if (message.type === "error") {
    console.error("OpenAI Realtime error:", JSON.stringify(message.error || message));
    return;
  }

  if (message.type === "input_audio_buffer.speech_started" && state.streamSid) {
    sendTwilio(twilioWs, {
      event: "clear",
      streamSid: state.streamSid,
    });
    return;
  }

  if ((message.type === "response.output_audio.delta" || message.type === "response.audio.delta") && message.delta) {
    sendTwilio(twilioWs, {
      event: "media",
      streamSid: state.streamSid,
      media: {
        payload: message.delta,
      },
    });
    return;
  }

  if (message.type === "response.output_item.done" && message.item?.type === "function_call") {
    await handleFunctionCall(state, message.item);
  }
}

async function handleFunctionCall(state, item) {
  if (item.name !== "log_appointment_intake") {
    return;
  }

  let intake;
  try {
    intake = JSON.parse(item.arguments || "{}");
  } catch (error) {
    intake = { parseError: error.message, rawArguments: item.arguments || "" };
  }

  const record = await appendAppointmentLog({
    callSid: state.callSid,
    streamSid: state.streamSid,
    intake,
  });

  sendOpenAIOrQueue(state, {
    type: "conversation.item.create",
    item: {
      type: "function_call_output",
      call_id: item.call_id,
      output: JSON.stringify({
        logged: true,
        id: record.id,
        message: "Appointment intake request logged for clinic staff review.",
      }),
    },
  });

  sendOpenAIOrQueue(state, {
    type: "response.create",
  });
}

function sendOpenAIOrQueue(state, event) {
  if (state.openaiReady && state.openaiWs?.readyState === OPEN) {
    state.openaiWs.send(JSON.stringify(event));
    return;
  }

  state.pendingAudio.push(event);
}

function flushPendingAudio(state) {
  while (state.pendingAudio.length > 0 && state.openaiWs?.readyState === OPEN) {
    state.openaiWs.send(JSON.stringify(state.pendingAudio.shift()));
  }
}

function sendTwilio(twilioWs, event) {
  if (twilioWs.readyState === OPEN) {
    twilioWs.send(JSON.stringify(event));
  }
}

function closeSocket(socket) {
  if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
    socket.close();
  }
}
