// Minimal typed slice of the OpenAI Realtime API — only the events this
// project actually sends/receives, not the full protocol.

export interface RealtimeSessionUpdateEvent {
  type: "session.update";
  session: {
    type: "realtime";
    output_modalities: ["audio"];
    instructions: string;
    audio: {
      input: {
        format: { type: "audio/pcmu" };
        turn_detection: { type: "semantic_vad" };
        transcription?: {
          model: string;
          language?: string;
        };
      };
      output: {
        format: { type: "audio/pcmu" };
        voice: string;
      };
    };
    tools: unknown[];
  };
}

export interface RealtimeInputAudioBufferAppendEvent {
  type: "input_audio_buffer.append";
  audio: string;
}

export interface RealtimeFunctionCallOutputEvent {
  type: "conversation.item.create";
  item: {
    type: "function_call_output";
    call_id: string;
    output: string;
  };
}

export interface RealtimeResponseCreateEvent {
  type: "response.create";
}

export type RealtimeClientEvent =
  | RealtimeSessionUpdateEvent
  | RealtimeInputAudioBufferAppendEvent
  | RealtimeFunctionCallOutputEvent
  | RealtimeResponseCreateEvent;

export interface RealtimeErrorEvent {
  type: "error";
  error?: unknown;
}

export interface RealtimeSpeechStartedEvent {
  type: "input_audio_buffer.speech_started";
}

export interface RealtimeAudioDeltaEvent {
  type: "response.output_audio.delta" | "response.audio.delta";
  delta: string;
}

export interface RealtimeFunctionCallItem {
  type: "function_call";
  name: string;
  call_id: string;
  arguments?: string;
}

export interface RealtimeOutputItemDoneEvent {
  type: "response.output_item.done";
  item: RealtimeFunctionCallItem | { type: string; [key: string]: unknown };
}

export interface RealtimeInputTranscriptionCompletedEvent {
  type: "conversation.item.input_audio_transcription.completed";
  transcript: string;
}

export interface RealtimeOutputAudioTranscriptDoneEvent {
  type: "response.output_audio_transcript.done" | "response.audio_transcript.done";
  transcript: string;
}

export type RealtimeServerEvent =
  | RealtimeErrorEvent
  | RealtimeSpeechStartedEvent
  | RealtimeAudioDeltaEvent
  | RealtimeOutputItemDoneEvent
  | RealtimeInputTranscriptionCompletedEvent
  | RealtimeOutputAudioTranscriptDoneEvent;
