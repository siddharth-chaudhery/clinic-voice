import twilio from "twilio";
import { config, requireEnv } from "../config.js";

const { AccessToken } = twilio.jwt;
const { VoiceGrant } = AccessToken;

export interface TwilioVoiceToken {
  identity: string;
  token: string;
}

export function createTwilioVoiceToken(identity: string = config.twilio.clientIdentity): TwilioVoiceToken {
  requireEnv({
    TWILIO_ACCOUNT_SID: config.twilio.accountSid,
    TWILIO_API_KEY_SID: config.twilio.apiKeySid,
    TWILIO_API_KEY_SECRET: config.twilio.apiKeySecret,
    TWILIO_TWIML_APP_SID: config.twilio.twimlAppSid,
  });

  const token = new AccessToken(
    config.twilio.accountSid,
    config.twilio.apiKeySid,
    config.twilio.apiKeySecret,
    { identity, ttl: 3600 },
  );

  token.addGrant(
    new VoiceGrant({
      outgoingApplicationSid: config.twilio.twimlAppSid,
      incomingAllow: false,
    }),
  );

  return {
    identity,
    token: token.toJwt(),
  };
}
