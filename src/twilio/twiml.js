import { config, requireEnv } from "../config.js";

function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function createVoiceResponse({ caller = "browser-client" } = {}) {
  requireEnv({
    PUBLIC_BASE_URL: config.publicBaseUrl,
  });

  const wsUrl = config.publicBaseUrl.replace(/^http/i, "ws").replace(/\/$/, "") + "/media-stream";

  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <Stream url="${escapeXml(wsUrl)}">
      <Parameter name="caller" value="${escapeXml(caller)}" />
    </Stream>
  </Connect>
</Response>`;
}
