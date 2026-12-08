"use client";

import { useEffect, useRef, useState } from "react";
import type { Call, Device } from "@twilio/voice-sdk";
import { Button, Select } from "@/components/ui";
import { formatPhone } from "@/lib/phone";

interface Phone {
  id: string;
  phone_e164: string;
  priority: number;
  status: string;
}

/** 📞 browser dialer: calls from the agent's Sendblue number via Twilio Voice. */
export function Dialer({ contactId, phones, onCallEnded }: { contactId: string; phones: Phone[]; onCallEnded?: () => void }) {
  const callable = phones.filter((p) => p.status !== "opted_out" && p.status !== "invalid");
  const [to, setTo] = useState(callable[0]?.phone_e164 ?? "");
  const [state, setState] = useState<"idle" | "connecting" | "ringing" | "open" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const deviceRef = useRef<Device | null>(null);
  const callRef = useRef<Call | null>(null);

  useEffect(() => {
    if (state !== "open") return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [state]);

  useEffect(() => () => deviceRef.current?.destroy(), []);

  async function call() {
    setError(null);
    setState("connecting");
    try {
      if (!deviceRef.current) {
        const res = await fetch("/api/twilio/token");
        const json = await res.json();
        if (!res.ok) throw new Error(json.error ?? "Calling isn't set up");
        const { Device } = await import("@twilio/voice-sdk");
        deviceRef.current = new Device(json.token, { logLevel: "error" });
      }
      const c = await deviceRef.current.connect({ params: { To: to, contactId } });
      callRef.current = c;
      setSeconds(0);
      c.on("ringing", () => setState("ringing"));
      c.on("accept", () => setState("open"));
      c.on("disconnect", () => {
        setState("idle");
        callRef.current = null;
        onCallEnded?.();
      });
      c.on("error", (e: { message?: string }) => {
        setError(e.message ?? "Call error");
        setState("error");
      });
    } catch (e) {
      setError((e as Error).message);
      setState("error");
    }
  }

  function hangUp() {
    callRef.current?.disconnect();
  }

  if (callable.length === 0) return <span className="text-xs text-muted">No callable numbers</span>;
  const live = state === "connecting" || state === "ringing" || state === "open";

  return (
    <div className="flex items-center gap-2">
      <Select value={to} onChange={(e) => setTo(e.target.value)} disabled={live} className="w-auto py-1 text-xs">
        {callable.map((p) => (
          <option key={p.id} value={p.phone_e164}>
            Phone {p.priority}: {formatPhone(p.phone_e164)}
          </option>
        ))}
      </Select>
      {live ? (
        <>
          <span className="text-xs font-medium text-brand">
            {state === "open" ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}` : `${state}…`}
          </span>
          <Button size="sm" variant="ghost" onClick={() => { callRef.current?.mute(!muted); setMuted(!muted); }}>
            {muted ? "Unmute" : "Mute"}
          </Button>
          <Button size="sm" variant="danger" onClick={hangUp}>
            Hang up
          </Button>
        </>
      ) : (
        <Button size="sm" variant="accent" onClick={call} title="Call from your texting number">
          📞 Call
        </Button>
      )}
      {error ? <span className="max-w-[220px] truncate text-xs text-red-700" title={error}>{error}</span> : null}
    </div>
  );
}
