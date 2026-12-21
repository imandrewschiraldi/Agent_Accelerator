"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import { Mic, Send, X, Volume2, VolumeX, Ear, EarOff } from "lucide-react";
import * as atlasVoice from "@/lib/atlasVoice";

type Source = { uri: string; title: string };
type CrmRecord = { label: string; href: string };
type ChatTurn = {
  role: "user" | "model";
  text: string;
  sources?: Source[];
  records?: CrmRecord[];
  // True while this message's text is still arriving from the stream —
  // drives the UI (and, in hands-free mode, which sentences have already
  // been spoken vs. still-incoming) but never sticks around once "done"
  // lands, so a message from an earlier, already-finished turn is never
  // mistaken for one still in flight.
  streaming?: boolean;
};

// A "sentence" for incremental hands-free speech is text up through a
// terminator (. ! ?) followed by actual whitespace — the trailing-whitespace
// requirement is what tells a mid-number decimal point ("$3.5 million")
// apart from a real sentence end, since more text immediately follows it
// with no space. Falls short for an abbreviation ("Dr. Smith") the same way
// any punctuation-only sentence splitter would — an acceptable rough edge
// for an extra pause in speech, not a correctness bug.
const SENTENCE_BOUNDARY = /^(.*?[.!?])\s+([\s\S]*)$/;

// Minimal ambient typing for the Web Speech API's SpeechRecognition — not
// reliably present across TS's DOM lib versions, and the webkit-prefixed
// constructor (the only one Chrome/Edge actually expose) isn't typed at
// all. Only the handful of members "talk to type" below actually uses.
type SpeechRecognitionResultLike = { 0: { transcript: string } };
type SpeechRecognitionEventLike = {
  results: ArrayLike<SpeechRecognitionResultLike>;
};
interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
type SpeechRecognitionWindow = typeof window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

/**
 * Ask A.T.L.A.S. — a global assistant panel. Previously had its own fixed
 * floating trigger pill in the header, separate from the sidebar's
 * plain-text search box; both have since been merged into one "Ask AI
 * Anything" bar in the sidebar (see Sidebar.tsx's SidebarSearch), so this
 * component no longer renders its own trigger pill — it's opened
 * imperatively via the ref handle below, either from SidebarSearch's
 * "Ask AI" row or from the global Cmd/Ctrl+A shortcut this still owns.
 *
 * Not a platform search; this asks Gemini as an open conversation, with a
 * follow-up reusing the thread above it instead of starting over. Scope is
 * broad (not just insurance/underwriting — general work topics too, live-
 * searched), with one narrow exception: a specific person's carrier
 * eligibility routes to the agency's own underwriting guide instead.
 * Server-side key and the actual system prompt live in the API route, not
 * here — including which function-calling tools Gemini can reach for
 * (CRM search, underwriting cross-reference, live web lookup).
 *
 * The thread is intentionally NOT kept once you step away from it — closing
 * it (clicking outside, or the clear button) wipes the conversation, so
 * reopening the panel always starts a fresh search instead of resurfacing a
 * stale answer from an unrelated question asked earlier.
 *
 * The open panel is also resizable from its bottom-right corner (plain CSS
 * `resize`, not custom drag logic) — `min-width`/`min-height` are pinned to
 * its own default `w-96`/`max-h-[480px]` size, so it can only be dragged
 * bigger, never smaller than what you'd see without touching it.
 */
const CHAT_PANEL_MIN_WIDTH = 384; // matches the default w-96
const CHAT_PANEL_MIN_HEIGHT = 480; // matches the default max-h-[480px]
// How long dictation can go quiet before it's treated as "done talking" and
// auto-sent — reset on every new word, not just a one-shot timer from when
// listening started.
const SILENCE_AUTO_SEND_MS = 4000;
// Follow-up textarea grows with content (so typed text always wraps onto a
// new line instead of scrolling sideways out of view) up to this height,
// then scrolls internally rather than eating the whole panel.
const FOLLOWUP_MAX_HEIGHT = 160;

// Derives the "Context: John Smith" badge (and the matching line folded
// into the prompt server-side) from the current URL alone — no page-level
// context provider needed. Covers the one case that's both common and
// cheap to resolve from a URL: a lead's own detail page, via the same
// GET-by-id route My Leads/Vault detail pages already use (which already
// authorizes a vault lead the viewer has access to, not just their own).
function useAtlasContext() {
  const pathname = usePathname();
  const [label, setLabel] = useState<string | null>(null);
  const [line, setLine] = useState<string | null>(null);

  useEffect(() => {
    const match = pathname.match(/^\/agent\/(?:leads|vault)\/([^/?]+)/);
    if (!match) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setLabel(null);
      setLine(null);
      return;
    }
    let cancelled = false;
    fetch(`/api/agent/leads/${match[1]}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.lead) return;
        const name = `${data.lead.firstName} ${data.lead.lastName}`.trim();
        setLabel(name);
        setLine(
          `The agent asking is currently viewing this lead's detail page: ${name} (lead id ${match[1]}).`,
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  return { pathname, label, line };
}

// "Good morning"/"Good afternoon" + first name, read in the viewer's own
// profile time zone (not the server's) — noon is the cutoff, per spec.
// Falls back to the browser's local zone when no profile time zone is set
// yet, same fallback CalendarWidget's own shiftToZone already uses.
function buildWakeGreeting(firstName: string, timeZone?: string | null): string {
  let hour = new Date().getHours();
  try {
    hour = Number(
      new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        hourCycle: "h23",
        timeZone: timeZone || undefined,
      }).format(new Date()),
    );
  } catch {
    // Unrecognized time zone string — already defaulted to local above.
  }
  const partOfDay = hour < 12 ? "Good morning" : "Good afternoon";
  return firstName ? `${partOfDay}, ${firstName}.` : `${partOfDay}.`;
}

export type AtlasAssistantHandle = {
  /** Opens the panel without asking anything — used by Cmd/Ctrl+A. */
  open: () => void;
  /** Opens the panel and immediately asks it the given question — used by
   *  SidebarSearch's "Ask AI" row once a query doesn't match a page/record,
   *  or the person picks it explicitly over one that does. */
  ask: (question: string) => void;
  /** Opens the panel and starts microphone dictation right away — used by
   *  SidebarSearch's own mic button, so talking to Atlas doesn't require
   *  opening the panel and clicking its mic button as a separate step.
   *  A no-op (callers should hide the button instead) if dictation isn't
   *  supported or is already listening. */
  startDictation: () => void;
};

export const AtlasAssistant = forwardRef<
  AtlasAssistantHandle,
  { firstName: string; timeZone?: string | null }
>(function AtlasAssistant({ firstName, timeZone }, ref) {
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState<ChatTurn[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  // What to show in place of a bare "Thinking…" while a tool call is in
  // flight (e.g. "Checking your calendar…") — reset to null the moment the
  // first bit of actual answer text starts streaming in, since at that
  // point the growing message itself is the progress indicator.
  const [statusText, setStatusText] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const threadEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  // What was already typed when dictation started — spoken words are
  // appended after it rather than overwriting it.
  const listenBaseRef = useRef("");
  const silenceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const atlasContext = useAtlasContext();
  const voiceStatus = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getStatus,
    () => "off" as atlasVoice.VoiceStatus,
  );
  const voiceMuted = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getMuted,
    () => false,
  );
  const conversationActive = useSyncExternalStore(
    atlasVoice.subscribe,
    atlasVoice.getConversationActive,
    () => false,
  );
  const handsFreeOn = voiceStatus !== "off" && voiceStatus !== "unsupported";

  function clearSilenceTimer() {
    if (silenceTimerRef.current) {
      clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  }

  function reset() {
    recognitionRef.current?.stop();
    clearSilenceTimer();
    setOpen(false);
    setMessages([]);
    setError(null);
    setQuestion("");
  }

  function openPanel() {
    setOpen(true);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  // The actual "Hey Atlas"/widget-click wake handler — not Cmd/Ctrl+A,
  // which just opens the panel to type into. Opens the panel and speaks a
  // time-of-day greeting; speak() itself resumes listening once it's done
  // (see atlasVoice.ts), so no explicit "start listening" call is needed
  // here — saying nothing else after the greeting just falls through to
  // the normal wake-grace/conversation-timeout handling already in place.
  function greetAndWake() {
    openPanel();
    atlasVoice.speak(buildWakeGreeting(firstName, timeZone), () => {});
  }

  // Global Cmd/Ctrl+A opens this panel from anywhere in the app. Unlike a
  // plain letter shortcut, Ctrl/Cmd+A is also the universal "select all"
  // chord, so this only fires when focus isn't inside something editable —
  // selecting all the text in a form field (policy submission, chat,
  // anywhere else in the app) keeps working exactly as every browser
  // expects.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "a") return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditable =
        tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable;
      if (isEditable) return;
      e.preventDefault();
      openPanel();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  // Shared by the form's Enter/Send submit and dictation's own auto-send —
  // takes the text explicitly rather than reading `question` state, since
  // the auto-send path calls this from inside a setTimeout where state
  // read via closure could theoretically be stale.
  async function submitQuestion(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    const history = messages;
    setMessages((m) => [...m, { role: "user", text: trimmed }]);
    setQuestion("");
    setLoading(true);
    setStatusText(null);
    setError(null);
    setOpen(true);

    // Hands-free speech is chunked sentence-by-sentence as the answer
    // streams in (see atlasVoice.startStreamSpeech) rather than waiting for
    // the whole thing — `speechBuffer` holds whatever's been received but
    // not yet handed off as a complete sentence.
    const speakAsItArrives = handsFreeOn;
    let speechBuffer = "";
    let startedAnswer = false;

    function flushSentences(final: boolean) {
      while (true) {
        const match = speechBuffer.match(SENTENCE_BOUNDARY);
        if (!match) break;
        atlasVoice.pushStreamSentence(match[1]);
        speechBuffer = match[2];
      }
      if (final && speechBuffer.trim()) {
        atlasVoice.pushStreamSentence(speechBuffer);
        speechBuffer = "";
      }
    }

    try {
      const res = await fetch("/api/portal/ask-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: trimmed,
          history,
          context: { pathname: atlasContext.pathname, line: atlasContext.line },
        }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "Something went wrong.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let gotError: string | null = null;

      readLoop: while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let boundary: number;
        while ((boundary = buffer.indexOf("\n\n")) !== -1) {
          const rawEvent = buffer.slice(0, boundary);
          buffer = buffer.slice(boundary + 2);
          const jsonText = rawEvent
            .split("\n")
            .filter((line) => line.startsWith("data:"))
            .map((line) => line.slice(5).trim())
            .join("");
          if (!jsonText) continue;
          let event: { type: string; text?: string; error?: string; sources?: Source[]; records?: CrmRecord[] };
          try {
            event = JSON.parse(jsonText);
          } catch {
            continue;
          }

          if (event.type === "status") {
            setStatusText(event.text ?? null);
          } else if (event.type === "delta" && typeof event.text === "string") {
            setStatusText(null);
            if (!startedAnswer) {
              startedAnswer = true;
              setMessages((m) => [...m, { role: "model", text: "", streaming: true }]);
              if (speakAsItArrives) atlasVoice.startStreamSpeech();
            }
            const delta = event.text;
            setMessages((m) => {
              const next = [...m];
              const last = next[next.length - 1];
              next[next.length - 1] = { ...last, text: last.text + delta };
              return next;
            });
            if (speakAsItArrives) {
              speechBuffer += delta;
              flushSentences(false);
            }
          } else if (event.type === "done") {
            if (startedAnswer) {
              setMessages((m) => {
                const next = [...m];
                const last = next[next.length - 1];
                next[next.length - 1] = { ...last, sources: event.sources, records: event.records, streaming: false };
                return next;
              });
            }
            if (speakAsItArrives) {
              flushSentences(true);
              atlasVoice.endStreamSpeech();
            }
          } else if (event.type === "error") {
            gotError = event.error ?? "Something went wrong.";
            break readLoop;
          }
        }
      }

      if (gotError) setError(gotError);
    } catch {
      setError("Couldn't reach A.T.L.A.S.");
    } finally {
      setLoading(false);
      setStatusText(null);
    }
  }


  // Re-pointed at the latest closures after every render (no dependency
  // array — openPanel/submitQuestion read refs, which aren't safe to
  // invoke during render itself, so this has to run as an effect even
  // though it's just a module-level variable assignment underneath).
  useEffect(() => {
    atlasVoice.setHandlers({
      onWake: greetAndWake,
      onCommand: (text) => void submitQuestion(text),
    });
  });

  // Resumes hands-free automatically if it was on last time, so it stays
  // "always on" across page reloads/new tabs instead of needing a fresh
  // click every time — a no-op after the first mount on a given page load
  // (see resumeHandsFreeIfPreviouslyEnabled's own guard).
  useEffect(() => {
    atlasVoice.resumeHandsFreeIfPreviouslyEnabled();
  }, []);

  // Feature-detected client-side only — not every browser (Firefox desktop,
  // notably) implements SpeechRecognition at all, so the mic button simply
  // doesn't render there instead of showing something that does nothing.
  useEffect(() => {
    const w = window as SpeechRecognitionWindow;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSpeechSupported(!!(w.SpeechRecognition || w.webkitSpeechRecognition));
    return () => {
      recognitionRef.current?.stop();
      clearSilenceTimer();
    };
  }, []);

  function toggleListening() {
    if (listening) {
      recognitionRef.current?.stop();
      return;
    }
    startListening();
  }

  // The actual "start talking" path — shared by the in-panel mic button
  // (toggleListening above) and the handle's startDictation, which lets
  // SidebarSearch's own mic button jump straight into dictation without
  // the panel needing to be open first.
  function startListening() {
    const w = window as SpeechRecognitionWindow;
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.lang = "en-US";
    listenBaseRef.current = question;

    // Restarted on every result, not just armed once — 4 straight seconds
    // without any new speech (not 4 seconds total) is what counts as "done
    // talking". Takes the text explicitly so it sends exactly what was
    // heard as of the last word, not whatever `question` reads as by the
    // time the timeout actually fires.
    function armSilenceTimer(textSoFar: string) {
      clearSilenceTimer();
      silenceTimerRef.current = setTimeout(() => {
        recognitionRef.current?.stop();
        if (textSoFar.trim()) void submitQuestion(textSoFar);
      }, SILENCE_AUTO_SEND_MS);
    }

    recognition.onresult = (e) => {
      let transcript = "";
      for (let i = 0; i < e.results.length; i++)
        transcript += e.results[i][0].transcript;
      const base = listenBaseRef.current;
      const combined = (base ? `${base} ${transcript}` : transcript).trim();
      setQuestion(combined);
      armSilenceTimer(combined);
    };
    // Covers both an explicit stop() and the browser's own silence timeout
    // ending it on its own — either way the mic button needs to stop
    // showing "listening", and any pending auto-send timer needs to stop
    // with it (ask() already submits on its own, and a stale timer firing
    // afterward would just no-op against an already-cleared question).
    recognition.onend = () => {
      setListening(false);
      clearSilenceTimer();
    };
    recognition.onerror = () => {
      setListening(false);
      clearSilenceTimer();
    };
    recognitionRef.current = recognition;
    recognition.start();
    openPanel();
    setListening(true);
    // Armed immediately too, in case nothing is ever said at all — covers
    // both "clicked mic and stayed silent" and the gap before the first
    // word lands.
    armSilenceTimer(listenBaseRef.current);
  }

  useImperativeHandle(ref, () => ({
    open: openPanel,
    ask: (text: string) => {
      openPanel();
      void submitQuestion(text);
    },
    startDictation: () => {
      if (!listening) startListening();
    },
  }));

  // Clicking outside just collapses the panel — it does NOT clear the
  // conversation. An accidental click-off used to wipe the whole thread;
  // now the thread survives, and asking again (or Cmd/Ctrl+A) reopens it
  // exactly where it was left off. Clearing is explicit: the X at the top
  // of the open panel.
  useEffect(() => {
    if (!open) return;
    function onClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, [open]);

  // Keeps the newest message in view as the thread grows, same as any chat
  // window — otherwise a long carrier-by-carrier answer scrolls the reply
  // out of sight above the fold.
  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ block: "end" });
  }, [messages, loading]);

  // Grows the input to fit what's typed (up to a cap, then it scrolls
  // internally) — a plain single-line input scrolls text sideways out of
  // view once it's wider than the box; wrapping onto new lines instead
  // means everything typed stays visible.
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, FOLLOWUP_MAX_HEIGHT)}px`;
  }, [question]);

  // Takes any SyntheticEvent (a real form submit, or a keydown for
  // Enter-to-send) rather than specifically FormEvent, since both need the
  // same preventDefault/stop-dictation/submit sequence.
  async function ask(e?: React.SyntheticEvent) {
    e?.preventDefault();
    recognitionRef.current?.stop();
    clearSilenceTimer();
    await submitQuestion(question);
  }

  const hasThread = messages.length > 0;
  const voiceStatusLabel: Record<atlasVoice.VoiceStatus, string | null> = {
    unsupported: null,
    off: null,
    // Once a conversation is open, a follow-up doesn't need the wake word
    // again until 30s of silence passes — say so, instead of implying
    // "Hey Atlas" is still required on every question.
    standby: conversationActive ? "Listening for your next question…" : "Standby: say “Hey Atlas”",
    capturing: "Listening…",
    speaking: "Speaking…",
  };

  return (
    <div ref={containerRef} data-tour="ask-gemini-box" className="relative flex items-center gap-1.5">
      {/* Hands-Free Mode: continuous background listening for "Hey Atlas"
          across every page, and a separate Mute toggle for spoken replies
          — two independent switches, same as the spec calls for (you can
          want hands-free listening without spoken replies, or vice versa). */}
      <button
        type="button"
        onClick={() =>
          handsFreeOn ? atlasVoice.disableHandsFree() : atlasVoice.enableHandsFree()
        }
        aria-label={handsFreeOn ? "Turn off Hands-Free Mode" : "Turn on Hands-Free Mode"}
        title={
          voiceStatus === "unsupported"
            ? "Hands-Free Mode isn't supported in this browser"
            : handsFreeOn
              ? "Turn off Hands-Free Mode"
              : "Turn on Hands-Free Mode"
        }
        disabled={voiceStatus === "unsupported"}
        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border transition-colors disabled:opacity-30 ${
          handsFreeOn
            ? "border-copper-dim-gradient metal-copper-text"
            : "border-border text-muted hover:text-foreground"
        }`}
      >
        {handsFreeOn ? (
          <Ear className={`h-3.5 w-3.5 ${voiceStatus === "capturing" ? "animate-pulse" : ""}`} />
        ) : (
          <EarOff className="h-3.5 w-3.5" />
        )}
      </button>
      {handsFreeOn && (
        <button
          type="button"
          onClick={() => atlasVoice.toggleMute()}
          aria-label={voiceMuted ? "Unmute spoken replies" : "Mute spoken replies"}
          title={voiceMuted ? "Unmute spoken replies" : "Mute spoken replies"}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-border text-muted transition-colors hover:text-foreground"
        >
          {voiceMuted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
        </button>
      )}
      {voiceStatusLabel[voiceStatus] && (
        <span className="hidden text-[10px] text-muted sm:inline">
          {voiceStatusLabel[voiceStatus]}
        </span>
      )}

      {open && (
        <div
          className="resize absolute top-full left-0 z-20 mt-2 flex w-96 flex-col overflow-hidden rounded-[10px] border border-border bg-surface shadow-lg"
          style={{
            minWidth: CHAT_PANEL_MIN_WIDTH,
            minHeight: CHAT_PANEL_MIN_HEIGHT,
            maxWidth: "min(900px, 90vw)",
            maxHeight: "80vh",
          }}
        >
          {/* Explicit clear, separate from closing the panel — click-outside
              only hides this panel now, it doesn't wipe the thread. This is
              the one deliberate way to clear it all at once. */}
          <div className="flex shrink-0 items-center justify-between border-b border-border px-3 py-1.5">
            <div className="flex items-center gap-2 overflow-hidden">
              <span className="font-condensed shrink-0 text-[10px] font-bold tracking-[0.1em] text-muted uppercase">
                A.T.L.A.S.
              </span>
              {atlasContext.label && (
                <span className="metal-copper-text truncate text-[10px] font-bold">
                  Context: {atlasContext.label}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={reset}
              aria-label="Clear conversation"
              className="shrink-0 text-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto p-3 text-sm">
            {!hasThread && !loading && !error && (
              <p className="text-muted">
                Ask about a lead, a carrier&apos;s underwriting rules, or
                anything else — press ⌘A to come back here from any page.
              </p>
            )}
            {messages.map((m, i) => (
              <div key={i} className={i > 0 ? "mt-3" : ""}>
                <p
                  className={`mb-1 font-condensed text-[10px] font-bold tracking-[0.1em] uppercase ${
                    m.role === "user" ? "text-muted" : "metal-copper-text"
                  }`}
                >
                  {m.role === "user" ? "You" : "A.T.L.A.S."}
                </p>
                <p className="whitespace-pre-wrap text-foreground">
                  {m.text}
                  {m.streaming && <span className="animate-pulse">▍</span>}
                </p>
                {m.records && m.records.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {m.records.map((r) => (
                      <Link
                        key={r.href + r.label}
                        href={r.href}
                        className="metal-copper-text rounded-full border border-border px-2.5 py-1 text-xs font-bold transition-colors hover:border-copper-dim-gradient"
                      >
                        {r.label} →
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {loading && !messages[messages.length - 1]?.streaming && (
              <p className={`text-muted ${hasThread ? "mt-3" : ""}`}>
                {statusText ?? "Thinking…"}
              </p>
            )}
            {error && (
              <p className={`text-red-light ${hasThread ? "mt-3" : ""}`}>
                {error}
              </p>
            )}
            <div ref={threadEndRef} />
          </div>
          {/* The input, fixed at the bottom of the conversation — a growing
              textarea (not a single-line input) so typed text wraps onto a
              new line and stays visible instead of scrolling sideways out
              of view once it's wider than the box; Enter sends, Shift+Enter
              inserts an actual newline. */}
          <form onSubmit={ask} className="shrink-0 border-t border-border p-2">
            <div className="relative">
              <textarea
                ref={inputRef}
                rows={1}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void ask(e);
                  }
                }}
                placeholder={hasThread ? "Ask a follow-up..." : "Ask A.T.L.A.S..."}
                autoFocus
                disabled={loading}
                style={{ maxHeight: FOLLOWUP_MAX_HEIGHT }}
                className={`w-full resize-none overflow-y-auto rounded-lg border border-border bg-input-bg py-2 pl-3 text-sm text-foreground placeholder:text-muted focus:border-copper-dim-gradient focus:outline-none disabled:opacity-60 ${speechSupported ? "pr-16" : "pr-9"}`}
              />
              <div className="absolute right-1.5 bottom-1.5 flex items-center gap-0.5">
                {speechSupported && (
                  <button
                    type="button"
                    onClick={toggleListening}
                    aria-label={
                      listening ? "Stop dictation" : "Dictate with your microphone"
                    }
                    title={
                      listening ? "Stop dictation" : "Dictate with your microphone"
                    }
                    className={`flex h-6 w-6 items-center justify-center rounded-full transition-colors ${
                      listening
                        ? "bg-red-light/15 text-red-light"
                        : "text-muted hover:bg-surface2 hover:text-foreground"
                    }`}
                  >
                    <Mic className={`h-4 w-4 ${listening ? "animate-pulse" : ""}`} />
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!question.trim() || loading}
                  aria-label="Send"
                  title="Send"
                  className="flex h-6 w-6 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface2 hover:text-foreground disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-muted"
                >
                  <Send className="h-4 w-4" />
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
});
