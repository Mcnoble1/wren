/**
 * Text helpers shared by the aligner, the answer checker and the reader UI.
 * Everything here is pure and runs on the device.
 */

/** A word as shown on the page, plus the form we compare speech against. */
export interface PageToken {
  /** index among the page's words */
  i: number;
  /** what is printed, punctuation included ("Tolu,") */
  display: string;
  /** lower-case letters/digits only ("tolu") */
  norm: string;
  /** printed with a capital letter mid-sentence: a name, so matching is gentler */
  proper: boolean;
}

const SMALL = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

/** 0–999 as words; anything else is returned as digits. */
export function numberToWords(n: number): string {
  if (!Number.isInteger(n) || n < 0 || n > 999) return String(n);
  if (n < 20) return SMALL[n];
  if (n < 100) return TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + SMALL[n % 10] : '');
  const rest = n % 100;
  return SMALL[Math.floor(n / 100)] + ' hundred' + (rest ? ' and ' + numberToWords(rest) : '');
}

/** Lower-case, strip accents and punctuation. "Ọ̀kadà!" -> "okada" */
export function normWord(w: string): string {
  return w
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Split free speech (or an answer) into normalised words.
 * Digits are spelled out so "3" from the recogniser matches "three" in the book.
 */
export function speechWords(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/[\s\-–—/]+/)) {
    const w = normWord(raw);
    if (!w) continue;
    if (/^\d+$/.test(w)) out.push(...numberToWords(Number(w)).split(' '));
    else out.push(w);
  }
  return out;
}

/** Split a page into display tokens. Hyphenated words stay one token on the page. */
export function pageTokens(text: string, names?: ReadonlySet<string>): PageToken[] {
  const parts = text.split(/\s+/).filter(Boolean);
  const tokens: PageToken[] = [];
  let sentenceStart = true;
  for (const display of parts) {
    const norm = normWord(display);
    if (!norm) continue;
    const firstLetter = display.replace(/^[^A-Za-zÀ-ÿ]+/, '').charAt(0);
    const capital = firstLetter !== '' && firstLetter === firstLetter.toUpperCase() && firstLetter !== firstLetter.toLowerCase();
    // A name at the start of a sentence looks like any other first word, so stories list their names.
    tokens.push({ i: tokens.length, display, norm, proper: (capital && !sentenceStart && norm !== 'i') || (capital && !!names?.has(norm)) });
    sentenceStart = /[.!?]["”’)]?$/.test(display);
  }
  return tokens;
}

/** Levenshtein distance, early exit above `max`. */
export function editDistance(a: string, b: string, max = 3): number {
  if (a === b) return 0;
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let best = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < best) best = v;
    }
    if (best > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Very small "sounds like" key: enough for recogniser near-misses (their/there, Tolu/tool). */
export function soundKey(w: string): string {
  return w
    .replace(/(au|ou)gh/g, '$1f')
    .replace(/(?!^)gh/g, '')
    .replace(/ph/g, 'f')
    .replace(/ck|q/g, 'k')
    .replace(/c(?=[eiy])/g, 's')
    .replace(/c/g, 'k')
    .replace(/x/g, 'ks')
    .replace(/z/g, 's')
    .replace(/(.)\1+/g, '$1')
    .replace(/(?!^)[aeiouyhw]/g, '');
}

const SAME_SOUND: string[][] = [
  ['to', 'two', 'too'],
  ['there', 'their', 'theyre'],
  ['for', 'four'],
  ['one', 'won'],
  ['eight', 'ate'],
  ['see', 'sea'],
  ['son', 'sun'],
  ['by', 'buy', 'bye'],
  ['no', 'know'],
  ['new', 'knew'],
  ['right', 'write'],
  ['hear', 'here'],
  ['eye', 'i'],
  ['tail', 'tale'],
  ['blue', 'blew'],
  ['made', 'maid'],
  ['red', 'read'],
  ['red', 'read'],
  ['meet', 'meat'],
  ['mum', 'mom', 'mam'],
  ['okay', 'ok'],
];
const SOUND_GROUP = new Map<string, number>();
SAME_SOUND.forEach((g, k) => g.forEach((w) => SOUND_GROUP.set(w, k)));

export type Strictness = 'gentle' | 'normal' | 'strict';

/**
 * Did the child say this word? Gentle by design: the recogniser mishears
 * children and Nigerian names far more often than children misread.
 */
export function wordMatches(heard: string, expected: PageToken | string, strictness: Strictness = 'normal'): boolean {
  const exp = typeof expected === 'string' ? expected : expected.norm;
  const proper = typeof expected === 'string' ? false : expected.proper;
  if (!heard || !exp) return false;
  if (heard === exp) return true;
  const g = SOUND_GROUP.get(heard);
  if (g !== undefined && g === SOUND_GROUP.get(exp)) return true;
  // British and American spellings ("neighbours" / "neighbor", "colour" / "color").
  const us = (w: string) => w.replace(/our(s?)$/, 'or$1').replace(/ise(s|d)?$/, 'ize$1').replace(/tre(s?)$/, 'ter$1');
  if (us(heard) === us(exp)) return true;
  if (strictness === 'strict') return false;
  if (us(heard) + 's' === us(exp) || us(exp) + 's' === us(heard)) return true;
  // plurals / simple endings the recogniser drops or adds
  if (heard + 's' === exp || exp + 's' === heard || heard + 'es' === exp || exp + 'es' === heard) return true;
  const len = Math.max(heard.length, exp.length);
  const d = editDistance(heard, exp, 3);
  if (len >= 4 && d <= 1) return true;
  if (strictness === 'gentle' && len >= 7 && d <= 2) return true;
  if (len >= 4 && soundKey(heard) === soundKey(exp) && heard[0] === exp[0]) return true;
  // Names (Tolu, Chidi, Ngozi) are often heard as something else entirely.
  if (proper && heard[0] === exp[0] && Math.abs(heard.length - exp.length) <= 2) return true;
  return false;
}

/**
 * Short words a recogniser swaps for a reader whose accent it wasn't trained
 * on: "the" said as "di" comes out as "this".
 */
const ACCENT_SWAPS: Record<string, string[]> = {
  the: ['this', 'that', 'de', 'da', 'di'],
  a: ['uh', 'ah'],
  an: ['and'],
  of: ['off'],
  is: ['his'],
};

/**
 * Not the word, but it sounds like it: "bob" for "bulb", "part" for "pot",
 * "human" for "humming". Usually the microphone, sometimes the child, so Wren
 * marks these "unclear" for a grown-up to check instead of counting an error.
 */
export function soundsLike(heard: string, exp: string): boolean {
  if (!heard || !exp || heard === exp) return false;
  if (ACCENT_SWAPS[exp]?.includes(heard)) return true;
  if (heard[0] !== exp[0] || Math.max(heard.length, exp.length) < 3) return false;
  const a = accentKey(heard);
  const b = accentKey(exp);
  // Same consonants, or one consonant apart with the same final sound ("bob"/"bulb", "part"/"pot").
  return a === b || (a.slice(-1) === b.slice(-1) && editDistance(a, b, 1) <= 1 && Math.max(heard.length, exp.length) >= 4);
}

/** soundKey, plus the sounds accents (and recognisers) blur: -ing/-in, b/p, d/t, g/k, v/f, z/s. */
function accentKey(w: string): string {
  return soundKey(w.replace(/ing$/, 'in').replace(/ed$/, 'd'))
    .replace(/b/g, 'p')
    .replace(/d/g, 't')
    .replace(/g/g, 'k')
    .replace(/v/g, 'f');
}

/** Names in a story: written capitalised mid-sentence, listed by the story, or the hero. */
export function namesIn(story: { pages: { text: string }[]; names?: string[]; hero?: string }, extra: string[] = []): Set<string> {
  const out = new Set([...(story.names ?? []), ...extra, ...(story.hero ? [story.hero] : [])].map((n) => normWord(n)).filter(Boolean));
  for (const p of story.pages) for (const t of pageTokens(p.text)) if (t.proper) out.add(t.norm);
  return out;
}

/**
 * Recognisers sometimes repeat the last words over and over during a pause
 * ("tired tired tired…"). A child re-reads a phrase once or twice, never forty
 * times: keep at most `keep` back-to-back copies of any 1–4 word run.
 */
export function collapseRepeats(words: string[], keep = 2): string[] {
  const out: string[] = [];
  let i = 0;
  next: while (i < words.length) {
    for (let n = 1; n <= 4; n++) {
      if (out.length < n * keep || i + n > words.length) continue;
      const tail = out.slice(out.length - n).join(' ');
      let repeated = true;
      for (let k = 1; k < keep; k++) {
        if (out.slice(out.length - n * (k + 1), out.length - n * k).join(' ') !== tail) {
          repeated = false;
          break;
        }
      }
      if (repeated && words.slice(i, i + n).join(' ') === tail) {
        i += n;
        continue next;
      }
    }
    out.push(words[i]);
    i += 1;
  }
  return out;
}
