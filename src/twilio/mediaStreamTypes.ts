// Minimal typed slice of Twilio Media Streams — only the events this
// project actually receives/sends over the /media-stream WebSocket.

export interface TwilioStartEvent {
  event: "start";
  streamSid?: string;
  start?: {
    streamSid?: string;
    callSid?: string;
    accountSid?: string;
    tracks?: string[];
    customParameters?: Record<string, string>;
    mediaFormat?: unknown;
  };
}

export interface TwilioMediaEvent {
  event: "media";
  media?: {
    payload: string;
    track?: string;
    chunk?: string;
    timestamp?: string;
  };
}

export interface TwilioStopEvent {
  event: "stop";
}

export type TwilioMediaStreamEvent = TwilioStartEvent | TwilioMediaEvent | TwilioStopEvent;

export interface TwilioClearEvent {
  event: "clear";
  streamSid: string | null;
}

export interface TwilioOutboundMediaEvent {
  event: "media";
  streamSid: string | null;
  media: {
    payload: string;
  };
}

export type TwilioOutboundEvent = TwilioClearEvent | TwilioOutboundMediaEvent;
