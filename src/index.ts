import express from "express";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { WebSocketServer } from "ws";
import { config } from "./config.js";
import { createTwilioVoiceToken } from "./twilio/token.js";
import { createVoiceResponse } from "./twilio/twiml.js";
import { attachMediaStreamServer } from "./openai/realtimeBridge.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
app.use(express.static(path.join(__dirname, "..", "dist")));

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/twilio/token", (_req, res) => {
  try {
    console.log("[twilio:http] token requested");
    res.json(createTwilioVoiceToken());
  } catch (error) {
    console.error("[twilio:http] token failed:", (error as Error).message);
    res.status(500).json({ error: (error as Error).message });
  }
});

app.all("/twilio/voice", (req, res) => {
  try {
    const caller = req.body?.From || req.query?.From || "browser-client";
    console.log("[twilio:http] voice webhook", {
      method: req.method,
      caller,
      callSid: req.body?.CallSid,
      accountSid: req.body?.AccountSid,
    });
    res.type("text/xml").send(createVoiceResponse({ caller }));
  } catch (error) {
    console.error("[twilio:http] voice webhook failed:", (error as Error).message);
    res.status(500).type("text/plain").send((error as Error).message);
  }
});

app.get("*", (_req, res) => {
  res.sendFile(path.join(__dirname, "..", "dist", "index.html"));
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: "/media-stream" });
attachMediaStreamServer(wss);

server.listen(config.port, () => {
  console.log(`Clinic voice MVP running at http://localhost:${config.port}`);
  console.log(`OpenAI bridge: ${config.openai.enabled ? "enabled" : "disabled"}`);
  if (!config.publicBaseUrl) {
    console.log("Set PUBLIC_BASE_URL to your HTTPS tunnel URL before placing Twilio calls.");
  }
});
