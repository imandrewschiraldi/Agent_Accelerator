"use client";

// Hands-free "Hey Atlas" voice mode — a module-level singleton (not React
// state) on purpose: AppShell/TopBarActions remounts fresh on every
// cross-section navigation ((portal)/admin/agent are three separate
// layout.tsx files), but Next.js's app router never does a full page
// reload between them, so this module itself stays alive the whole time.
// A SpeechRecognition session living in plain component state would be
// torn down and restarted on every single navigation; one living here
// just keeps running, and each freshly-mounted AtlasAssistant re-attaches
// to it via subscribe()/getSnapshot() (see components/portal/
// TopBarActions.tsx's useSyncExternalStore call).

export type VoiceStatus =
  | "unsupported"
  | "off"
  | "standby"
  | "capturing"
  | "speaking";

type SpeechRecognitionResultLike = {
  isFinal: boolean;
  0: { transcript: string };
};
type SpeechRecognitionEventLike = {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
};
interface SpeechRecognitionLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}
type SpeechRecognitionWindow = typeof window & {
  SpeechRecognition?: new () => SpeechRecognitionLike;
  webkitSpeechRecognition?: new () => SpeechRecognitionLike;
};

const WAKE_PATTERN = /\b(hey|hi|ok(?:ay)?)\s+atlas\b[,.]?\s*/i;
// Once real command speech has started, how long a pause before auto-
// submitting. Right after the wake word fires with nothing said yet, a much
// longer grace period applies instead (see armSilenceTimer) — the chime cue
// plus a beat to take a breath and actually start the question is normal,
// and the old single short timeout fired during exactly that beat, kicking
// back to standby before the user had said anything.
const SILENCE_AUTO_SEND_MS = 2200;
const WAKE_GRACE_MS = 4500;
// Once a conversation is open (the wake word has fired at least once),
// how long a total stretch of user silence is tolerated before the wake
// word is required again — lets a multi-question conversation happen off
// one "Hey Atlas" instead of needing it before every single question.
const CONVERSATION_TIMEOUT_MS = 30000;
const STORAGE_KEY = "atlas-hands-free-enabled";

let status: VoiceStatus = "off";
let muted = false;
let recognition: SpeechRecognitionLike | null = null;
let shouldBeListening = false; // the user's own on/off toggle
// True from the moment the wake word fires until either 30s of silence
// passes or hands-free is turned off entirely — while true, handleResult
// treats any speech as the next turn directly, skipping the wake-word check.
let conversationActive = false;
let lastResultIndex = 0;
// Text captured since the wake word fired: `capturedFinal` is every fully-
// recognized segment so far (continuous mode starts a new result index per
// pause, so a command spanning more than one pause needs these
// concatenated, not just the latest segment on its own); `captureBuffer`
// is what's actually submitted — capturedFinal plus whatever's still
// interim in the segment currently being spoken.
let capturedFinal = "";
let captureBuffer = "";
let silenceTimer: ReturnType<typeof setTimeout> | null = null;
let conversationTimer: ReturnType<typeof setTimeout> | null = null;

const listeners = new Set<() => void>();
function notify() {
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function getStatus() {
  return status;
}
export function getMuted() {
  return muted;
}
export function getConversationActive() {
  return conversationActive;
}

// Set by whichever AtlasAssistant instance is currently mounted — called
// once the wake word fires (to open the panel) and once more per
// auto-submitted command (to actually ask it). A fresh mount overwrites
// these, so only the live component ever receives them.
let onWake: (() => void) | null = null;
let onCommand: ((text: string) => void) | null = null;
export function setHandlers(handlers: {
  onWake: () => void;
  onCommand: (text: string) => void;
}) {
  onWake = handlers.onWake;
  onCommand = handlers.onCommand;
}

// Lets something other than the wake word itself open the panel — e.g. the
// Overview page's clickable A.T.L.A.S. HUD widget — by reusing the exact
// same handler the real wake word already calls, rather than wiring up a
// second, separate "open the panel" channel. Mirrors the real wake-word
// branch of handleResult (minus the transcript parsing, since there's no
// speech yet) so a manual trigger leaves Atlas in exactly the same
// state — actively capturing, conversation open — as actually saying
// "Hey Atlas" would.
export function triggerWakeManually() {
  playChime();
  status = "capturing";
  conversationActive = true;
  capturedFinal = "";
  captureBuffer = "";
  onWake?.();
  armSilenceTimer();
  armConversationTimer();
  notify();
}

function clearSilenceTimer() {
  if (silenceTimer) {
    clearTimeout(silenceTimer);
    silenceTimer = null;
  }
}

function armSilenceTimer() {
  clearSilenceTimer();
  // Atlas is mid-reply (e.g. speaking a wake greeting right as this fires)
  // — nothing to wait on from the user yet, and speak()'s own onend is
  // what resumes listening once it's actually done talking.
  if (status === "speaking") return;
  const delay = captureBuffer.trim() ? SILENCE_AUTO_SEND_MS : WAKE_GRACE_MS;
  silenceTimer = setTimeout(() => {
    const text = captureBuffer.trim();
    capturedFinal = "";
    captureBuffer = "";
    if (text) onCommand?.(text);
    status = shouldBeListening ? "standby" : "off";
    notify();
  }, delay);
}

function clearConversationTimer() {
  if (conversationTimer) {
    clearTimeout(conversationTimer);
    conversationTimer = null;
  }
}

// (Re)starts the 30-second "has the user gone quiet" clock — called on
// every bit of recognized speech, on wake, and once more each time Atlas
// finishes speaking (so time spent listening to Atlas's own reply never
// counts against the user's 30 seconds).
function armConversationTimer() {
  clearConversationTimer();
  conversationTimer = setTimeout(() => {
    conversationActive = false;
    if (status !== "speaking") {
      status = shouldBeListening ? "standby" : "off";
      notify();
    }
  }, CONVERSATION_TIMEOUT_MS);
}

function isSupported() {
  if (typeof window === "undefined") return false;
  const w = window as SpeechRecognitionWindow;
  return !!(w.SpeechRecognition || w.webkitSpeechRecognition);
}

// A short two-tone confirmation chime via the Web Audio API — no audio
// asset needed, and it's inaudible-adjacent enough not to be startling
// when "Hey Atlas" fires mid-conversation.
function playChime() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    [660, 880].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + i * 0.12);
      gain.gain.exponentialRampToValueAtTime(0.15, now + i * 0.12 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.12 + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.12);
      osc.stop(now + i * 0.12 + 0.2);
    });
    setTimeout(() => ctx.close(), 500);
  } catch {
    // Web Audio unavailable or blocked — the wake still works, just silently.
  }
}

function handleResult(e: SpeechRecognitionEventLike) {
  for (let i = e.resultIndex; i < e.results.length; i++) {
    if (i < lastResultIndex) continue;
    const transcript = e.results[i][0].transcript;
    const isFinal = e.results[i].isFinal;

    if (status === "standby" && conversationActive) {
      // A conversation is already open (the wake word fired at some point
      // in the last 30 seconds of actual silence) — treat this speech as
      // the next turn directly, no wake word needed.
      status = "capturing";
      capturedFinal = "";
      captureBuffer = transcript;
      if (isFinal) capturedFinal = transcript;
      armSilenceTimer();
      armConversationTimer();
      notify();
    } else if (status === "standby") {
      const match = WAKE_PATTERN.exec(transcript);
      if (match) {
        playChime();
        status = "capturing";
        conversationActive = true;
        capturedFinal = "";
        const sameBreath = transcript.slice(match.index + match[0].length);
        captureBuffer = sameBreath;
        if (isFinal) capturedFinal = sameBreath;
        onWake?.();
        armSilenceTimer();
        armConversationTimer();
        notify();
      }
    } else if (status === "capturing") {
      // `transcript` is only this one segment's own text — continuous mode
      // starts a fresh result index per pause, so a command spanning more
      // than one pause needs every finalized segment concatenated, not
      // just whichever segment most recently updated.
      captureBuffer = `${capturedFinal} ${transcript}`.trim();
      if (isFinal) capturedFinal = captureBuffer;
      armSilenceTimer();
      armConversationTimer();
    }

    if (isFinal) lastResultIndex = i + 1;
  }
}

function startRecognitionSession() {
  const w = window as SpeechRecognitionWindow;
  const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
  if (!Ctor) {
    status = "unsupported";
    notify();
    return;
  }
  const r = new Ctor();
  r.continuous = true;
  r.interimResults = true;
  r.lang = "en-US";
  lastResultIndex = 0;
  r.onresult = handleResult;
  // The browser silently ends a continuous session after a while
  // regardless of `continuous` — auto-restart is what actually makes this
  // "continuous" in practice, as long as the user hasn't turned hands-free
  // off and we're not mid-reply (speak() stops recognition on purpose
  // while talking, and restarts it itself when done).
  r.onend = () => {
    if (shouldBeListening && status !== "speaking") {
      startRecognitionSession();
    }
  };
  r.onerror = () => {
    // Treat like a natural end — onend fires right after in every browser
    // tested, which is what actually drives the restart-or-stop decision.
  };
  recognition = r;
  try {
    r.start();
  } catch {
    // start() throws if a session is somehow already running — harmless,
    // the existing one keeps going.
  }
}

function persistEnabled(enabled: boolean) {
  try {
    window.localStorage.setItem(STORAGE_KEY, enabled ? "1" : "0");
  } catch {
    // Private browsing / storage disabled — hands-free just won't
    // auto-resume on the next load, nothing else is affected.
  }
}

export function enableHandsFree() {
  if (!isSupported()) {
    status = "unsupported";
    notify();
    return;
  }
  shouldBeListening = true;
  status = "standby";
  notify();
  startRecognitionSession();
  persistEnabled(true);
}

export function disableHandsFree() {
  shouldBeListening = false;
  conversationActive = false;
  clearSilenceTimer();
  clearConversationTimer();
  recognition?.stop();
  recognition = null;
  window.speechSynthesis?.cancel();
  status = "off";
  notify();
  persistEnabled(false);
}

// Called once from the first AtlasAssistant that mounts on a fresh page
// load — resumes hands-free automatically if the user had it on last time,
// so it stays "always on" across reloads/new tabs instead of needing a
// fresh click every time. Guarded so it only actually runs once per page
// load even though every mount across (portal)/admin/agent layouts calls it.
let autoStartAttempted = false;
export function resumeHandsFreeIfPreviouslyEnabled() {
  if (autoStartAttempted || typeof window === "undefined") return;
  autoStartAttempted = true;
  try {
    if (window.localStorage.getItem(STORAGE_KEY) === "1") {
      enableHandsFree();
    }
  } catch {
    // Storage unavailable — just stays off until manually enabled.
  }
}

export function toggleMute() {
  muted = !muted;
  if (muted) window.speechSynthesis?.cancel();
  notify();
}

const SPEAK_STRIP_PATTERNS: [RegExp, string][] = [
  [/https?:\/\/\S+/g, ""], // URLs aren't speakable
  [/[*_`#]/g, ""], // markdown emphasis/heading characters
  [/^\s*[-•]\s+/gm, ""], // bullet markers, read as a plain pause instead
  [/\n{2,}/g, ". "],
  [/\n/g, ", "],
];

/** Plain text answers are already short/conversational by design (see the
 *  ask-ai route's own system prompt) — this just strips the handful of
 *  things that read fine on screen but sound wrong out loud (URLs,
 *  markdown punctuation, line breaks) rather than asking Gemini for an
 *  entirely separate spoken-vs-written response. */
export function toSpeakableText(answer: string): string {
  return SPEAK_STRIP_PATTERNS.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    answer,
  ).trim();
}

// The browser's absolute-default voice (often an old low-quality local
// engine, e.g. "Microsoft David" on Windows or eSpeak on Linux) is what
// reads as the "robot voice" — browsers ship much better voices too, they
// just aren't picked unless asked for by name/property. getVoices() is
// also notoriously empty until the async 'voiceschanged' event fires on
// first load, so the pick is cached and re-attempted on that event rather
// than looked up fresh (and wrongly empty) on every speak() call.
//
// Which named voices exist at all is entirely up to the browser/OS (Edge's
// "Online (Natural)" voices don't exist in Chrome; macOS's "Daniel" isn't
// installed unless downloaded; "Google UK English Male" depends on Chrome
// having network access to Google's voice service) — a fixed priority list
// of exact names silently falls through to whatever's left on a machine
// that has none of them. Scoring every available voice by name/quality
// hints instead means SOME crisp male-leaning voice gets picked on any
// machine that has one, under any name. This is a stock OS/browser voice
// picked for character, not a clone of the (copyrighted) MCU JARVIS voice
// itself, which this deliberately doesn't attempt.
let resolvedVoice: SpeechSynthesisVoice | null = null;
let voiceListenerAttached = false;

const MALE_NAME_HINTS = [
  /\bryan\b/i, /\bthomas\b/i, /\bguy\b/i, /\bdavis\b/i, /\bdaniel\b/i,
  /\baaron\b/i, /\boliver\b/i, /\bdavid\b/i, /\bmark\b/i, /\balex\b/i,
  /\beric\b/i, /\bgordon\b/i, /\bjames\b/i, /\barthur\b/i, /\bfred\b/i,
];
const FEMALE_NAME_HINTS = [
  /\bzira\b/i, /\bsamantha\b/i, /\bvictoria\b/i, /\bkaren\b/i, /\bmoira\b/i,
  /\btessa\b/i, /\bsusan\b/i, /\ballison\b/i, /\bava\b/i, /\bserena\b/i,
  /\bfiona\b/i, /\bkate\b/i, /\bzoe\b/i, /\bamy\b/i, /\bemma\b/i,
];

function scoreVoice(v: SpeechSynthesisVoice): number {
  let score = 0;
  if (/\bmale\b/i.test(v.name) && !/female/i.test(v.name)) score += 40;
  if (/female/i.test(v.name)) score -= 60;
  if (MALE_NAME_HINTS.some((re) => re.test(v.name))) score += 50;
  if (FEMALE_NAME_HINTS.some((re) => re.test(v.name))) score -= 50;
  // "Online (Natural)"/"Neural" network voices are a different, far
  // higher-fidelity engine than the old local OS defaults — a bigger
  // factor in sounding crisp/non-robotic than which name got picked.
  if (/online \(natural\)|neural|natural/i.test(v.name)) score += 25;
  if (!v.localService) score += 10;
  if (v.lang === "en-GB") score += 8; // clipped/formal delivery, closest to the reference character
  else if (v.lang.startsWith("en")) score += 5;
  return score;
}

function pickBestVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  // "Google US English" is the fixed default whenever the browser actually
  // has it (Chrome, most platforms) — confirmed to sound right. The scoring
  // heuristic below only kicks in as a fallback on a browser that doesn't
  // expose it at all (Firefox, Safari, Edge-without-network-voices).
  const googleUSEnglish = voices.find((v) => /^Google US English$/i.test(v.name));
  if (googleUSEnglish) return googleUSEnglish;
  const english = voices.filter((v) => v.lang.startsWith("en"));
  const pool = english.length ? english : voices;
  return pool.reduce((best, v) => (scoreVoice(v) > scoreVoice(best) ? v : best), pool[0]);
}

function resolveVoice() {
  resolvedVoice = pickBestVoice(window.speechSynthesis.getVoices());
  notify();
}

function ensureVoiceResolved() {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  if (!voiceListenerAttached) {
    voiceListenerAttached = true;
    window.speechSynthesis.onvoiceschanged = resolveVoice;
  }
  if (!resolvedVoice) resolveVoice();
}

if (typeof window !== "undefined") {
  // Kick off voice loading as soon as this module runs client-side, so a
  // voice is already resolved by the time the first reply needs speaking
  // rather than falling back to the default on that first call.
  ensureVoiceResolved();
}

// Incremental speech for a streamed answer — queues one sentence at a time
// as the text arrives from the server instead of waiting for the whole
// answer before saying anything (see speak() below, which is the older
// "I already have the complete text" entry point, still used for the wake
// greeting). The browser's own speechSynthesis queue plays utterances back
// to back in the order they were queued, so calling pushStreamSentence
// repeatedly as sentences complete produces continuous speech with no extra
// wiring needed for ordering.
let streamActive = false;
let streamPendingCount = 0;
let streamEnded = false;

function finalizeStreamIfDone() {
  if (!streamEnded || streamPendingCount > 0) return;
  streamActive = false;
  status = shouldBeListening ? "standby" : "off";
  notify();
  if (shouldBeListening) {
    startRecognitionSession();
    if (conversationActive) armConversationTimer();
  }
}

/** Call once, right as the first delta of a streamed answer arrives (hands-
 *  free only — a no-op when muted, same as speak()). */
export function startStreamSpeech() {
  if (muted || typeof window === "undefined" || typeof window.speechSynthesis === "undefined") return;
  ensureVoiceResolved();
  streamActive = true;
  streamPendingCount = 0;
  streamEnded = false;
  status = "speaking";
  recognition?.stop();
  clearConversationTimer();
  notify();
}

/** Queues one more sentence/chunk of the answer as it finishes streaming
 *  in. Safe to call even when startStreamSpeech was skipped (muted) —
 *  streamActive stays false and this just no-ops. */
export function pushStreamSentence(text: string) {
  if (!streamActive || !text.trim() || typeof window.speechSynthesis === "undefined") return;
  const utterance = new SpeechSynthesisUtterance(toSpeakableText(text));
  if (resolvedVoice) utterance.voice = resolvedVoice;
  utterance.rate = 0.97;
  utterance.pitch = 0.92;
  streamPendingCount++;
  const onSettled = () => {
    streamPendingCount--;
    finalizeStreamIfDone();
  };
  utterance.onend = onSettled;
  utterance.onerror = onSettled;
  window.speechSynthesis.speak(utterance);
}

/** Call once the server has sent its "done" event — resumes listening once
 *  whatever's still queued finishes playing, same as speak()'s onend does
 *  for a single utterance. */
export function endStreamSpeech() {
  if (!streamActive) return;
  streamEnded = true;
  finalizeStreamIfDone();
}

export function speak(text: string, onDone: () => void) {
  if (muted || !text.trim() || typeof window.speechSynthesis === "undefined") {
    onDone();
    return;
  }
  ensureVoiceResolved();
  status = "speaking";
  notify();
  // Stop listening while talking so hands-free mode doesn't hear (and
  // potentially react to) its own voice. Also pause the 30s conversation
  // clock for the same reason it stops listening — time spent on Atlas's
  // own reply isn't user silence and shouldn't count against their window
  // to respond; it's restarted fresh in onend/onerror below instead.
  recognition?.stop();
  clearConversationTimer();
  const utterance = new SpeechSynthesisUtterance(toSpeakableText(text));
  if (resolvedVoice) utterance.voice = resolvedVoice;
  // Slightly slower and a touch lower than default — a calmer, more
  // deliberate delivery reads closer to a composed assistant than the
  // previous quicker/flatter default pacing.
  utterance.rate = 0.97;
  utterance.pitch = 0.92;
  utterance.onend = () => {
    status = shouldBeListening ? "standby" : "off";
    notify();
    if (shouldBeListening) {
      startRecognitionSession();
      if (conversationActive) armConversationTimer();
    }
    onDone();
  };
  utterance.onerror = () => {
    status = shouldBeListening ? "standby" : "off";
    notify();
    if (shouldBeListening) {
      startRecognitionSession();
      if (conversationActive) armConversationTimer();
    }
    onDone();
  };
  window.speechSynthesis.speak(utterance);
}
