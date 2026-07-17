# Clinic Voice MVP

Telephone-first prototype using Twilio Voice JS SDK, Twilio Media Streams, and the OpenAI Realtime API.

## Flow

Browser softphone -> Twilio Voice -> Twilio `<Connect><Stream>` -> this backend WebSocket -> OpenAI Realtime -> JSONL appointment log.

## Setup

1. Copy `.env.example` to `.env`.
2. Fill in OpenAI and Twilio values.
3. Install dependencies:

```bash
pnpm install
```

4. Start the app:

```bash
pnpm dev
```

5. Expose the server with ngrok or Cloudflare Tunnel and set `PUBLIC_BASE_URL` to that HTTPS URL.
6. In Twilio, set the TwiML App voice request URL to:

```text
https://your-tunnel.example.com/twilio/voice
```

7. Open `http://localhost:3000`, connect the softphone, and start a call.

Structured appointment captures are appended to `logs/appointment-intake.jsonl`.
