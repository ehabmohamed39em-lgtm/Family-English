// Audio without any service: the device's own English voice (speech synthesis) and optional
// record-and-replay. No speech recognition, no pronunciation scoring, nothing uploaded.
//
// Voice choice: an English voice that runs ON THE DEVICE (localService) is preferred because it
// also works offline. A voice that needs the internet is used only while online.
// If neither exists, callers show text/transcripts instead of audio buttons.
import { prefs } from './prefs.js';

export const ttsSupported = () => 'speechSynthesis' in self && 'SpeechSynthesisUtterance' in self;

let voicesPromise = null;

/** All English voices this browser offers (may take a moment to load). */
export function loadVoices() {
  if (!ttsSupported()) return Promise.resolve([]);
  if (voicesPromise) return voicesPromise;
  voicesPromise = new Promise((resolve) => {
    const get = () => speechSynthesis.getVoices().filter((v) => /^en([-_]|$)/i.test(v.lang));
    const now = get();
    if (now.length) { resolve(now); return; }
    let done = false;
    const finish = () => { if (!done) { done = true; resolve(get()); } };
    speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
    setTimeout(finish, 2000);
  }).then((list) => {
    if (!list.length) voicesPromise = null; // try again next time (some browsers load late)
    return list;
  });
  return voicesPromise;
}

const rank = (v) => (v.localService ? 0 : 10) + (/en[-_]GB/i.test(v.lang) ? 0 : /en[-_]US/i.test(v.lang) ? 1 : 2) - (v.default ? 0.5 : 0);

/** The voice to use right now, or null when no usable English voice exists. */
export async function pickVoice() {
  const voices = await loadVoices();
  const usable = voices.filter((v) => v.localService || navigator.onLine);
  if (!usable.length) return null;
  const saved = usable.find((v) => v.voiceURI === prefs.voiceURI);
  return saved || [...usable].sort((a, b) => rank(a) - rank(b))[0];
}

/** Speak English text. Resolves true when finished, false if no voice could be used. */
export async function speak(text, { rate, pitch } = {}) {
  const voice = await pickVoice();
  if (!voice) return false;
  speechSynthesis.cancel();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice;
    u.lang = voice.lang;
    u.rate = rate ?? prefs.voiceRate;
    u.pitch = pitch ?? 1;
    let settled = false;
    const end = (ok) => { if (!settled) { settled = true; resolve(ok); } };
    u.onend = () => end(true);
    u.onerror = () => end(false);
    speechSynthesis.speak(u);
    setTimeout(() => end(true), 4000 + text.length * 120); // safety net if 'end' never fires
  });
}

export function stopSpeaking() {
  if (ttsSupported()) speechSynthesis.cancel();
}

// ---------- Record and replay (kept in memory only, never saved or uploaded) ----------

const liveUrls = new Set();

export const recordingSupported = () =>
  !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && 'MediaRecorder' in self;

/**
 * Start recording from the microphone. Resolves to { stop() → Promise<blobUrl> }.
 * Rejects with err.code = 'unsupported' | 'denied' | 'nomic' | 'error'.
 */
export async function startRecording(maxMs = 15000) {
  if (!recordingSupported()) throw Object.assign(new Error('unsupported'), { code: 'unsupported' });
  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    const code = e && (e.name === 'NotAllowedError' || e.name === 'SecurityError') ? 'denied'
      : e && (e.name === 'NotFoundError' || e.name === 'OverconstrainedError') ? 'nomic' : 'error';
    throw Object.assign(new Error(code), { code });
  }
  const rec = new MediaRecorder(stream);
  const chunks = [];
  rec.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
  let stopped = null;
  const stop = () => {
    if (stopped) return stopped;
    stopped = new Promise((resolve) => {
      rec.onstop = () => {
        stream.getTracks().forEach((tr) => tr.stop());
        const url = URL.createObjectURL(new Blob(chunks, { type: rec.mimeType || 'audio/webm' }));
        liveUrls.add(url);
        resolve(url);
      };
      if (rec.state !== 'inactive') rec.stop(); else rec.onstop();
    });
    return stopped;
  };
  rec.start();
  setTimeout(stop, maxMs);
  return { stop };
}

/** Forget every recording (called whenever the screen changes). */
export function releaseRecordings() {
  for (const url of liveUrls) URL.revokeObjectURL(url);
  liveUrls.clear();
}
