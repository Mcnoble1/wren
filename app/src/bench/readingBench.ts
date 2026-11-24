/**
 * Reading-tracker benchmark.
 *
 * We simulate a child reading every page of the built-in books, with planted
 * reading mistakes whose truth we know, then add the kinds of mistakes a
 * speech recogniser makes. The tracker sees only the recogniser's words; we
 * score its word-by-word marks against the truth.
 *
 * Child behaviours (truth):
 *   correct        reads the word                         -> correct
 *   skip           leaves the word out                    -> error
 *   substitute     says another real word                 -> error
 *   soundOut       "con... con... conductor"              -> correct, struggled
 *   selfCorrect    says a wrong word, then the right one  -> correct
 *   reread         goes back over the last two words      -> (no change)
 *   filler         "um"                                   -> (no change)
 * Recogniser mistakes on correctly read words (should still count as correct):
 *   homophone (to/two), digits for number words, dropped plural "s",
 *   names heard as something close, words split in two.
 */
import { align, type AlignOptions, type WordState } from '../core/align';
import { pageTokens, speechWords, type PageToken } from '../core/text';
import type { Story } from '../core/story';

export interface NoiseProfile {
  name: string;
  skip: number;
  substitute: number;
  soundOut: number;
  selfCorrect: number;
  reread: number;
  filler: number;
  /** recogniser mistakes on correctly read words */
  asr: number;
  /** the recogniser misses a correctly read word altogether */
  drop?: number;
  /** the recogniser turns a correctly read word into a sound-alike (accent it wasn't trained on) */
  accent?: number;
}

export const PROFILES: NoiseProfile[] = [
  { name: 'Fluent reader, clear audio', skip: 0, substitute: 0, soundOut: 0, selfCorrect: 0, reread: 0, filler: 0, asr: 0 },
  { name: 'Fluent reader, recogniser errors', skip: 0, substitute: 0, soundOut: 0, selfCorrect: 0, reread: 0.02, filler: 0.02, asr: 0.12 },
  { name: 'Developing reader', skip: 0.04, substitute: 0.05, soundOut: 0.06, selfCorrect: 0.03, reread: 0.04, filler: 0.04, asr: 0.06 },
  { name: 'Fluent reader, recogniser drops words', skip: 0, substitute: 0, soundOut: 0, selfCorrect: 0, reread: 0, filler: 0.02, asr: 0.08, drop: 0.08 },
  { name: 'Struggling reader', skip: 0.08, substitute: 0.1, soundOut: 0.12, selfCorrect: 0.05, reread: 0.06, filler: 0.08, asr: 0.1 },
  { name: 'Fluent reader, accent the recogniser mishears', skip: 0, substitute: 0, soundOut: 0, selfCorrect: 0, reread: 0.02, filler: 0.02, asr: 0.04, accent: 0.1 },
];

/** Small seeded random generator, so every run gives the same numbers. */
export function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const HOMOPHONES: Record<string, string> = { to: 'two', two: 'to', too: 'to', sun: 'son', see: 'sea', there: 'their', for: 'four', one: 'won', no: 'know', by: 'buy', red: 'read', made: 'maid', blue: 'blew', eye: 'i', new: 'knew', tail: 'tale' };
const DIGITS: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10' };
const EXTRA = 'bag big bad bed bus but cat cup cut dog dig day did fan fat fish fit gap get got hat hot hit hen pen pan pin ran run red rod sat sit sun set ten tin top tap wet win bell ball bill boat bath book cook look took leaf lean load road read rain ran mango mother money monkey water winter window market marker morning moving silver sister little lettle'.split(' ');

export interface Truth {
  ok: boolean;
  struggled: boolean;
}

export interface Reading {
  tokens: PageToken[];
  truth: Truth[];
  heard: string[];
}

function substituteFor(word: string, pool: string[], r: () => number): string {
  const same = pool.filter((w) => w !== word && w[0] === word[0] && Math.abs(w.length - word.length) <= 2 && !w.startsWith(word) && !word.startsWith(w));
  const list = same.length ? same : pool.filter((w) => w !== word);
  return list[Math.floor(r() * list.length)];
}

function asrNoise(t: PageToken, r: () => number): string[] {
  const w = t.norm;
  if (HOMOPHONES[w]) return [HOMOPHONES[w]];
  if (DIGITS[w]) return [DIGITS[w]];
  if (t.proper && w.length >= 4) return [w.slice(0, -1) + (w.endsWith('a') ? 'er' : 'a')]; // Tolu -> Tola, Musa -> Muser
  if (w.length >= 5 && w.endsWith('s')) return [w.slice(0, -1)];
  if (w.length >= 7) return [w.slice(0, Math.ceil(w.length / 2)), w.slice(Math.ceil(w.length / 2))];
  return r() < 0.5 ? [w + 's'] : [w];
}

/** What a recogniser hears when the accent is unfamiliar: "this" for "the", "part" for "pot", "bob" for "bulb". */
function accentNoise(t: PageToken, r: () => number): string {
  const w = t.norm;
  if (w === 'the') return 'this';
  if (t.proper) return w[0] + 'itty'.slice(0, Math.max(2, w.length - 1));
  const x = r();
  const v = w.search(/[aeiou]/);
  if (x < 0.4 && v > 0) return w.slice(0, v) + ('aeiou'.replace(w[v], '')[Math.floor(r() * 4)]) + w.slice(v + 1);
  if (x < 0.7 && /[^aeiou][^aeiou]$/.test(w) && w.length >= 4) return w.slice(0, -2) + w.slice(-1);
  if (v > 0 && v < w.length - 1) return w.slice(0, v + 1) + 'r' + w.slice(v + 1);
  return w;
}

export function simulate(text: string, p: NoiseProfile, r: () => number, pool: string[]): Reading {
  const tokens = pageTokens(text);
  const truth: Truth[] = [];
  const heard: string[] = [];
  tokens.forEach((t, i) => {
    if (r() < p.filler) heard.push('um');
    if (i >= 2 && r() < p.reread) heard.push(tokens[i - 2].norm, tokens[i - 1].norm);
    const x = r();
    let acc = 0;
    if (x < (acc += p.skip)) {
      truth.push({ ok: false, struggled: false });
      return;
    }
    if (x < (acc += p.substitute)) {
      truth.push({ ok: false, struggled: false });
      heard.push(substituteFor(t.norm, pool, r));
      return;
    }
    if (x < (acc += p.soundOut) && t.norm.length >= 4) {
      const frag = t.norm.slice(0, Math.min(3, t.norm.length - 1));
      heard.push(frag, frag);
      truth.push({ ok: true, struggled: true });
    } else if (x < (acc += p.selfCorrect)) {
      heard.push(substituteFor(t.norm, pool, r));
      truth.push({ ok: true, struggled: false });
    } else {
      truth.push({ ok: true, struggled: false });
    }
    if (p.drop && r() < p.drop) return; // read correctly, but the recogniser didn't hear it
    if (p.accent && truth[truth.length - 1].ok && r() < p.accent) {
      heard.push(accentNoise(t, r));
      return;
    }
    heard.push(...(r() < p.asr ? asrNoise(t, r) : [t.norm]));
  });
  // The app turns recogniser text into words the same way ("3" -> "three").
  return { tokens, truth, heard: speechWords(heard.join(' ')) };
}

export interface Scores {
  pages: number;
  words: number;
  /** word marked correctly as right/wrong */
  wordAgreement: number;
  /** of the words the child really got wrong, how many Wren caught */
  errorRecall: number;
  /** of the words Wren marked wrong, how many really were */
  errorPrecision: number;
  /** of correct words, how many Wren wrongly marked wrong */
  falseErrorRate: number;
  /** of sounded-out words, how many Wren marked as struggled */
  struggleRecall: number;
  /** mean absolute difference between Wren's page accuracy and the true one, in points */
  accuracyMae: number;
  /** pages whose easy / just right / too hard band matches the truth */
  bandAgreement: number;
  /** pages where Wren followed the reader to the last word (the page can move on by itself) */
  finished: number;
  /** words marked "unclear" (counted as read, for a grown-up to check) */
  unclearRate: number;
  /** of the words the child really got wrong, how many were marked "unclear" and so not counted */
  errorsHidden: number;
}

const band = (a: number) => (a >= 0.95 ? 0 : a >= 0.9 ? 1 : 2);

export function score(readings: Reading[], opts: AlignOptions = {}): Scores {
  let words = 0;
  let agree = 0;
  let trueErr = 0;
  let caught = 0;
  let marked = 0;
  let markedRight = 0;
  let trueOk = 0;
  let falseErr = 0;
  let struggled = 0;
  let struggleCaught = 0;
  let maeSum = 0;
  let bandOk = 0;
  let finished = 0;
  let unclear = 0;
  let hidden = 0;
  for (const rd of readings) {
    const a = align(rd.tokens, rd.heard, opts);
    const states: WordState[] = a.states;
    // A page "finishes" when the child reached its end: the last word was really read.
    if (a.done || !rd.truth[rd.truth.length - 1]?.ok) finished += 1;
    let tc = 0;
    let pc = 0;
    rd.truth.forEach((t, i) => {
      const predOk = states[i] === 'read' || states[i] === 'tricky' || states[i] === 'unclear';
      words += 1;
      if (states[i] === 'unclear') {
        unclear += 1;
        if (!t.ok) hidden += 1;
      }
      if (predOk === t.ok) agree += 1;
      if (!t.ok) {
        trueErr += 1;
        if (!predOk) caught += 1;
      } else {
        trueOk += 1;
        if (!predOk) falseErr += 1;
      }
      if (!predOk) {
        marked += 1;
        if (!t.ok) markedRight += 1;
      }
      if (t.struggled) {
        struggled += 1;
        if (states[i] === 'tricky') struggleCaught += 1;
      }
      if (t.ok) tc += 1;
      if (predOk) pc += 1;
    });
    const n = rd.truth.length || 1;
    maeSum += Math.abs(tc / n - pc / n) * 100;
    if (band(tc / n) === band(pc / n)) bandOk += 1;
  }
  const div = (a: number, b: number) => (b ? a / b : NaN);
  return {
    pages: readings.length,
    words,
    wordAgreement: div(agree, words),
    errorRecall: div(caught, trueErr),
    errorPrecision: div(markedRight, marked),
    falseErrorRate: div(falseErr, trueOk),
    struggleRecall: div(struggleCaught, struggled),
    accuracyMae: div(maeSum, readings.length),
    bandAgreement: div(bandOk, readings.length),
    finished: div(finished, readings.length),
    unclearRate: div(unclear, words),
    errorsHidden: div(hidden, trueErr),
  };
}

export function runReadingBench(stories: Story[], runsPerPage = 40, seed = 7, opts: AlignOptions = {}): { profile: NoiseProfile; scores: Scores }[] {
  const texts = stories.flatMap((s) => s.pages.map((p) => p.text));
  const pool = [...new Set([...texts.flatMap((t) => pageTokens(t).map((x) => x.norm)), ...EXTRA])].filter((w) => w.length >= 2);
  return PROFILES.map((profile, k) => {
    const r = rng(seed + k * 1000);
    const readings: Reading[] = [];
    for (const t of texts) for (let i = 0; i < runsPerPage; i++) readings.push(simulate(t, profile, r, pool));
    return { profile, scores: score(readings, opts) };
  });
}
