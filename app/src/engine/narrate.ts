/**
 * Read-aloud with Gemini text-to-speech (Firebase AI Logic, cloud only).
 *
 * Only book text is ever sent, never anything a child said, and never a book
 * with a child's name in it (those are read by the device's own voice).
 * Each page's audio is saved on the device, so a page heard once replays
 * offline and costs nothing the second time.
 */
import { currentAccent, voiceId } from '../core/accent';
import type { Engine, Ran } from './types';

const DB = 'wren-audio';
const STORE = 'pages';

function idb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function getSaved(key: string): Promise<Blob | null> {
  const db = await idb();
  if (!db) return null;
  return new Promise((resolve) => {
    const req = db.transaction(STORE).objectStore(STORE).get(key);
    req.onsuccess = () => resolve(req.result instanceof Blob ? req.result : null);
    req.onerror = () => resolve(null);
  });
}

async function save(key: string, blob: Blob): Promise<void> {
  const db = await idb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(blob, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

/** Gemini TTS returns raw 16-bit PCM; wrap it in a WAV header so any browser can play it. */
export function pcmToWav(base64: string, mime: string): Blob {
  const rate = Number(/rate=(\d+)/.exec(mime)?.[1] ?? 24000);
  const bin = atob(base64);
  const pcm = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) pcm[i] = bin.charCodeAt(i);
  const head = new DataView(new ArrayBuffer(44));
  const str = (o: number, s: string) => [...s].forEach((ch, i) => head.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  head.setUint32(4, 36 + pcm.length, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  head.setUint32(16, 16, true);
  head.setUint16(20, 1, true); // PCM
  head.setUint16(22, 1, true); // mono
  head.setUint32(24, rate, true);
  head.setUint32(28, rate * 2, true);
  head.setUint16(32, 2, true);
  head.setUint16(34, 16, true);
  str(36, 'data');
  head.setUint32(40, pcm.length, true);
  return new Blob([head.buffer, pcm], { type: 'audio/wav' });
}

// Bump when the voice or the reading instructions change, so old saved audio isn't reused.
const VOICE_VERSION = 'v3';
const pending = new Map<string, Promise<Blob | null>>();

// The built-in books come with their voice already recorded (public/voice, made by
// scripts/make-voice.ts), so they cost no quota and start at once.
let recorded: Promise<Set<string>> | null = null;
function recordedIds(): Promise<Set<string>> {
  recorded ??= fetch('/voice/index.json')
    .then((r) => r.json())
    .then((j: { ids?: string[] }) => new Set(j.ids ?? []))
    .catch(() => new Set<string>());
  return recorded;
}

// After a quota error, stop asking the cloud for the rest of the visit.
let liveBlocked = false;

/**
 * Audio for one line: saved copy, then the recorded copy, then (if `live`) Gemini TTS.
 * Resolves to null when there's no Gemini voice (offline, demo, out of quota, or
 * the call failed), and the caller uses the device's voice instead.
 */
export function pageAudio(engine: Engine, text: string, onRan: (r: Ran<unknown>) => void, opts: { live?: boolean } = {}): Promise<Blob | null> {
  const live = opts.live ?? true;
  const accent = currentAccent();
  const key = `${VOICE_VERSION}|${accent}|${text}`;
  const pkey = `${key}|${live}`;
  const known = pending.get(pkey);
  if (known) return known;
  const p = (async () => {
    const saved = await getSaved(key);
    if (saved) return saved;
    const id = voiceId(accent, text);
    if ((await recordedIds()).has(id)) {
      try {
        const r = await fetch(`/voice/${accent}/${id}.mp3`);
        if (r.ok) {
          const blob = await r.blob();
          void save(key, blob);
          return blob;
        }
      } catch {
        /* offline: fall through */
      }
    }
    if (!live || liveBlocked || !engine.narrate || !navigator.onLine) return null;
    try {
      const r = await engine.narrate(text, accent);
      if (!r.data) return null;
      onRan({ ...r, data: null });
      const blob = pcmToWav(r.data.audio, r.data.mime);
      void save(key, blob);
      return blob;
    } catch (e) {
      if (/429|quota/i.test(String(e))) liveBlocked = true;
      console.info('[wren] read-aloud voice unavailable, using the device voice', e);
      return null;
    }
  })();
  pending.set(pkey, p);
  void p.then((b) => {
    if (!b) pending.delete(pkey);
  });
  return p;
}

// One shared player, unlocked during the tap, so Safari on iPad and iPhone
// still lets it play after waiting for the network.
let player: HTMLAudioElement | null = null;
const SILENCE = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=';

/** Call synchronously inside the click handler, before any await. */
export function primeAudio(): void {
  if (typeof Audio === 'undefined') return;
  player ??= new Audio();
  if (!player.src || player.paused) {
    player.src = SILENCE;
    void player.play().catch(() => undefined);
  }
}

let current: { url: string; raf: number } | null = null;

export function stopAudio(): void {
  if (!current) return;
  player?.pause();
  cancelAnimationFrame(current.raf);
  URL.revokeObjectURL(current.url);
  current = null;
}

/**
 * Play the page and report roughly which word is being said. Gemini TTS gives
 * no word timings, so time is shared out by word length plus pauses at punctuation.
 * Calls `onFail` if the browser refuses to play, so the caller can use the device voice.
 */
export function playPage(blob: Blob, text: string, onWord: (charIndex: number) => void, onEnd: () => void, onFail: () => void): void {
  stopAudio();
  const words: { at: number; weight: number }[] = [];
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) words.push({ at: m.index, weight: m[0].length + 2 + (/[.!?]["”']?$/.test(m[0]) ? 6 : /[,;:]$/.test(m[0]) ? 3 : 0) });
  const total = words.reduce((n, w) => n + w.weight, 0) || 1;
  const url = URL.createObjectURL(blob);
  player ??= new Audio();
  const audio = player;
  audio.src = url;
  const me = { url, raf: 0 };
  current = me;
  let lastWord = -1;
  const tick = () => {
    if (current !== me) return;
    const d = audio.duration;
    if (d && Number.isFinite(d)) {
      // Gemini leaves a little silence at each end.
      const f = Math.min(1, Math.max(0, (audio.currentTime - 0.15) / Math.max(0.5, d - 0.4)));
      let acc = 0;
      let k = 0;
      while (k < words.length - 1 && acc + words[k].weight < f * total) acc += words[k++].weight;
      if (k !== lastWord) {
        lastWord = k;
        onWord(words[k].at);
      }
    }
    me.raf = requestAnimationFrame(tick);
  };
  const finish = () => {
    if (current !== me) return;
    stopAudio();
    onEnd();
  };
  audio.onended = finish;
  audio.onerror = finish;
  audio.play().then(
    () => (me.raf = requestAnimationFrame(tick)),
    () => {
      if (current !== me) return;
      stopAudio();
      onFail();
    },
  );
}
