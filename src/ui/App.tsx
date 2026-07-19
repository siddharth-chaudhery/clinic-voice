import { useMemo, useRef, useState } from "react";
import { Device, type Call } from "@twilio/voice-sdk";

const callStates = {
  disconnected: "Disconnected",
  token: "Fetching Twilio token",
  registering: "Registering softphone",
  ready: "Ready",
  calling: "Calling clinic assistant",
  active: "In call",
  ended: "Call ended",
  error: "Error",
} as const;

type CallState = keyof typeof callStates;

export function App() {
  const [callState, setCallState] = useState<CallState>("disconnected");
  const [identity, setIdentity] = useState("");
  const [events, setEvents] = useState<string[]>([]);
  const deviceRef = useRef<Device | null>(null);
  const activeCallRef = useRef<Call | null>(null);

  const canConnect = callState === "disconnected" || callState === "ended" || callState === "error";
  const canCall = callState === "ready";
  const canHangUp = callState === "calling" || callState === "active";

  const primaryStatus = useMemo(() => {
    if (callState === "ready" && identity) {
      return `Ready as ${identity}`;
    }

    return callStates[callState];
  }, [callState, identity]);

  async function connectDevice() {
    try {
      updateStatus("token");
      const response = await fetch("/twilio/token");
      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Token request failed");
      }

      updateStatus("registering");
      const device = new Device(data.token, { logLevel: 1 });
      deviceRef.current = device;
      setIdentity(data.identity);

      device.on("registered", () => updateStatus("ready"));
      device.on("error", (error: Error) => {
        addEvent(`Device error: ${error.message}`);
        updateStatus("error");
      });

      await device.register();
    } catch (error) {
      addEvent((error as Error).message);
      updateStatus("error");
    }
  }

  async function startCall() {
    if (!deviceRef.current) return;

    try {
      updateStatus("calling");
      const call = await deviceRef.current.connect({
        params: { To: "clinic-assistant" },
      });

      activeCallRef.current = call;

      call.on("accept", () => updateStatus("active"));
      call.on("disconnect", () => {
        activeCallRef.current = null;
        updateStatus("ended");
      });
      call.on("error", (error: Error) => {
        addEvent(`Call error: ${error.message}`);
        updateStatus("error");
      });
    } catch (error) {
      addEvent((error as Error).message);
      updateStatus("error");
    }
  }

  function hangUp() {
    activeCallRef.current?.disconnect();
  }

  function updateStatus(nextState: CallState) {
    setCallState(nextState);
    addEvent(callStates[nextState] || nextState);
  }

  function addEvent(message: string) {
    const timestamp = new Date().toLocaleTimeString();
    setEvents((currentEvents) => [`[${timestamp}] ${message}`, ...currentEvents].slice(0, 40));
  }

  return (
    <main className="app-shell">
      <section className="softphone" aria-label="Clinic voice softphone">
        <header className="softphone__header">
          <p className="eyebrow">Clinic Voice MVP</p>
          <h1>Appointment Intake Softphone</h1>
          <p className={`status status--${callState}`}>{primaryStatus}</p>
        </header>

        <div className="call-card">
          <div className="call-meter" aria-hidden="true">
            <span />
            <span />
            <span />
            <span />
          </div>

          <div className="controls">
            <button type="button" onClick={connectDevice} disabled={!canConnect}>
              Connect
            </button>
            <button type="button" onClick={startCall} disabled={!canCall}>
              Start Call
            </button>
            <button type="button" className="danger" onClick={hangUp} disabled={!canHangUp}>
              Hang Up
            </button>
          </div>
        </div>

        <section className="event-log" aria-label="Call events">
          {events.length === 0 ? <p>No events yet.</p> : events.map((event) => <p key={event}>{event}</p>)}
        </section>
      </section>
    </main>
  );
}
