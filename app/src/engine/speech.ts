import { currentAccent } from '../core/accent';
/**
 * Listening and speaking.
 *
 * Listening uses the Web Speech API with `processLocally = true`, which keeps
 * the audio on the device (Chrome on desktop; experimental). If on-device
 * recognition isn't available, the app asks before using Chrome's cloud speech.
 * A simulated reader is used in demo mode or when there is no microphone.
 *
 * Speaking uses speechSynthesis, preferring voices that run on the device.
 */

export type SpeechMode = 'device' | 'cloud' | 'simulated';
export type DeviceSpeech = 'available' | 'downloadable' | 'downloading' | 'unavailable';

interface SRAlternative {
  transcript: string;
}
interface SRResult {
  isFinal: boolean;
  0: SRAlternative;
}
interface SREvent {
  resultIndex: number;
  results: ArrayLike<SRResult>;
}
interface SRInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  processLocally?: boolean;
  /** contextual biasing (Chrome, experimental): words we expect to hear */
  phrases?: unknown[];
  onresult: ((e: SREvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
interface SRStatic {
  new (): SRInstance;
  available?: (o: { langs: string[]; processLocally: boolean }) => Promise<string>;
  install?: (o: { langs: string[]; processLocally: boolean }) => Promise<boolean>;
}

const LANGS = ['en-US'];

function SR(): SRStatic | null {
  const w = window as unknown as { SpeechRecognition?: SRStatic; webkitSpeechRecognition?: SRStatic };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export function speechSupported(): boolean {
  return SR() !== null;
}

/** Is on-device speech recognition ready on this computer? */
export async function deviceSpeechStatus(): Promise<DeviceSpeech> {
  const S = SR();
  if (!S?.available) return 'unavailable';
  try {
    const a = await S.available({ langs: LANGS, processLocally: true });
    return a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

/** Download the on-device speech pack. Call from a user gesture. */
export async function installDeviceSpeech(): Promise<boolean> {
  const S = SR();
  if (!S?.install) return false;
  try {
    return await S.install({ langs: LANGS, processLocally: true });
  } catch {
    return false;
  }
}

export interface Listener {
  start(): void;
  stop(): void;
  readonly active: boolean;
}

export interface ListenerEvents {
  /** everything heard since start(), interim words included */
  onText(text: string, final: boolean): void;
  onState?(listening: boolean): void;
  onError?(message: string): void;
}

/**
 * Continuous listening that survives Chrome's habit of ending a session after
 * a pause: it restarts until stop() is called and keeps the earlier text.
 */
/** Is contextual biasing (SpeechRecognition.phrases) available in this browser? */
export function biasingSupported(): boolean {
  return typeof (window as unknown as { SpeechRecognitionPhrase?: unknown }).SpeechRecognitionPhrase === 'function';
}

export function createListener(mode: Exclude<SpeechMode, 'simulated'>, ev: ListenerEvents, opts: { continuous?: boolean; phrases?: string[] } = {}): Listener {
  const S = SR();
  let rec: SRInstance | null = null;
  let wanted = false;
  let committed = '';
  let active = false;
  const continuous = opts.continuous ?? true;
  // Word hints only work with on-device recognition; drop them if the browser refuses.
  let usePhrases = mode === 'device' && !!opts.phrases?.length;
  let restartWithoutHints = false;

  const begin = () => {
    if (!S) {
      ev.onError?.('This browser cannot listen. Try Chrome on a computer.');
      return;
    }
    const r = new S();
    r.lang = LANGS[0];
    r.continuous = continuous;
    r.interimResults = true;
    r.maxAlternatives = 1;
    if (mode === 'device') r.processLocally = true;
    // Tell the recogniser which words are on the page, so it hears them more reliably.
    if (usePhrases && opts.phrases && biasingSupported()) {
      try {
        const P = (window as unknown as { SpeechRecognitionPhrase: new (p: string, boost?: number) => unknown }).SpeechRecognitionPhrase;
        r.phrases = opts.phrases.slice(0, 100).map((p) => new P(p, 2));
      } catch (e) {
        console.info('[wren] contextual biasing not available', e);
      }
    }
    let session = '';
    r.onresult = (e) => {
      let fin = '';
      let interim = '';
      for (let i = 0; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) fin += ' ' + res[0].transcript;
        else interim += ' ' + res[0].transcript;
      }
      session = fin;
      const anyFinal = e.results[e.results.length - 1]?.isFinal ?? false;
      ev.onText((committed + ' ' + fin + ' ' + interim).trim(), anyFinal && !interim);
    };
    r.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (e.error === 'phrases-not-supported' && usePhrases) {
        // Keep listening without word hints.
        usePhrases = false;
        restartWithoutHints = true;
        return;
      }
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        wanted = false;
        ev.onError?.('Please allow the microphone so Wren can listen.');
      } else if (e.error === 'language-not-supported' || e.error === 'network') {
        wanted = false;
        ev.onError?.(mode === 'device' ? 'On-device listening is not ready on this computer.' : 'Listening needs the internet on this computer.');
      } else {
        ev.onError?.(`Listening stopped (${e.error}).`);
      }
    };
    r.onend = () => {
      // Save what this session heard exactly once (restarts after a pause must not repeat it).
      committed = (committed + ' ' + session).trim();
      session = '';
      if (wanted && restartWithoutHints) {
        restartWithoutHints = false;
        begin();
        return;
      }
      if (wanted && continuous) {
        try {
          r.start();
          return;
        } catch {
          /* fall through */
        }
      }
      active = false;
      rec = null;
      ev.onState?.(false);
    };
    rec = r;
    try {
      r.start();
      active = true;
      ev.onState?.(true);
    } catch (e) {
      ev.onError?.(`Could not start listening: ${String(e)}`);
    }
  };

  return {
    start() {
      if (wanted) return;
      wanted = true;
      committed = '';
      begin();
    },
    stop() {
      wanted = false;
      rec?.stop();
    },
    get active() {
      return active;
    },
  };
}

/**
 * A pretend reader for the demo: reads `text` at a child's pace, sounding out
 * the hardest word on the way (so the "tricky word" path shows up too).
 */
export function createSimulatedReader(text: () => string, ev: ListenerEvents, opts: { wpm?: number; stumble?: boolean } = {}): Listener {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let active = false;
  const msPerWord = 60000 / (opts.wpm ?? 75);

  return {
    start() {
      if (active) return;
      const words = text().split(/\s+/).filter(Boolean);
      const clean = words.map((w) => w.replace(/[^A-Za-z0-9']/g, ''));
      const longest = opts.stumble === false ? -1 : clean.reduce((b, w, i) => (w.length > (clean[b]?.length ?? 0) && w.length >= 7 ? i : b), -1);
      const script: string[] = [];
      clean.forEach((w, i) => {
        if (!w) return;
        if (i === longest) script.push(w.slice(0, 3).toLowerCase(), w.slice(0, 3).toLowerCase());
        script.push(w.toLowerCase());
      });
      let k = 0;
      active = true;
      ev.onState?.(true);
      const step = () => {
        k += 1;
        ev.onText(script.slice(0, k).join(' '), k >= script.length);
        if (k >= script.length) {
          active = false;
          ev.onState?.(false);
          return;
        }
        timer = setTimeout(step, msPerWord * (0.7 + Math.random() * 0.6));
      };
      timer = setTimeout(step, 500);
    },
    stop() {
      if (timer) clearTimeout(timer);
      timer = null;
      if (active) {
        active = false;
        ev.onState?.(false);
      }
    },
    get active() {
      return active;
    },
  };
}

/* ---------------- speaking ---------------- */

let chosen: SpeechSynthesisVoice | null = null;

let chosenFor = '';
/** The device voice closest to the chosen read-aloud accent (en-NG, en-GB…), preferring voices on the device. */
function pickVoice(): SpeechSynthesisVoice | null {
  if (typeof speechSynthesis === 'undefined') return null;
  const accent = currentAccent();
  if (chosen && chosenFor === accent) return chosen;
  const want = accent === 'neutral' ? '' : `en-${accent}`;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.startsWith('en'));
  const score = (v: SpeechSynthesisVoice) =>
    (want && v.lang.replace('_', '-').toUpperCase() === want.toUpperCase() ? 20 : 0) +
    (v.localService ? 10 : 0) +
    (v.lang === 'en-GB' || v.lang === 'en-US' ? 2 : 0) +
    (/female|samantha|karen|moira|tessa|serena/i.test(v.name) ? 2 : 0);
  chosen = voices.sort((a, b) => score(b) - score(a))[0] ?? null;
  chosenFor = accent;
  return chosen;
}
if (typeof speechSynthesis !== 'undefined') speechSynthesis.onvoiceschanged = () => {
  chosen = null;
  pickVoice();
};

/** Say something. `onWord` reports the character index of each word as it is spoken. */
export function say(text: string, opts: { rate?: number; onWord?: (charIndex: number) => void; onEnd?: () => void } = {}): void {
  if (typeof speechSynthesis === 'undefined') {
    opts.onEnd?.();
    return;
  }
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB';
  u.rate = opts.rate ?? 0.85;
  u.pitch = 1.05;
  u.onboundary = (e) => {
    if (e.name === 'word') opts.onWord?.(e.charIndex);
  };
  u.onend = () => opts.onEnd?.();
  u.onerror = () => opts.onEnd?.();
  speechSynthesis.speak(u);
}

export function stopSaying(): void {
  if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
}
