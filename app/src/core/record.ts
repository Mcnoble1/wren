/**
 * Running records: the measures a teacher takes when a child reads aloud.
 *
 * Accuracy bands follow common running-record practice:
 *   95%+    easy (independent level)
 *   90–94%  just right (instructional level: best for teaching)
 *   <90%    too hard (frustration level)
 * WCPM is words read correctly per minute of reading.
 */
import type { WordState } from './align';
import type { Level } from './story';

export type Band = 'easy' | 'right' | 'hard';

export const BAND_TEXT: Record<Band, { label: string; formal: string; advice: string }> = {
  easy: { label: 'Easy', formal: 'Independent (95%+)', advice: 'Good for reading alone. Ready for a harder book soon.' },
  right: { label: 'Just right', formal: 'Instructional (90–94%)', advice: 'The best level for teaching.' },
  hard: { label: 'Too hard', formal: 'Frustration (under 90%)', advice: 'Read together, or try an easier book.' },
};

export function band(accuracy: number): Band {
  return accuracy >= 0.95 ? 'easy' : accuracy >= 0.9 ? 'right' : 'hard';
}

export interface PageRecord {
  text: string;
  states: WordState[];
  /** seconds from the first word heard to the end of the page; 0 if not timed */
  seconds: number;
  /** a grown-up skipped this page: not counted */
  skipped?: boolean;
  /** per word: what the child said instead of it (or before it), space-separated */
  said?: string[];
  /** everything the speech recogniser heard on this page, as it heard it */
  heard?: string;
  /** unclear words a grown-up checked and marked as real mistakes */
  marked?: number[];
}

/** Is word i a mistake? Missed words are; unclear ones only when a grown-up marked them. */
export function isError(p: PageRecord, i: number): boolean {
  const s = p.states[i];
  return s === 'skipped' || s === 'pending' || (s === 'unclear' && !!p.marked?.includes(i));
}

export interface AnswerRecord {
  q: string;
  answer: string;
  ok: boolean;
  tries: number;
}

export interface Measures {
  words: number;
  correct: number;
  errors: number;
  struggled: number;
  /** words the microphone wasn't sure about (counted as correct) */
  unclear: number;
  accuracy: number;
  seconds: number;
  wcpm: number | null;
}

/** Struggled and unclear words count as correct; skipped words are errors. */
export function measure(pages: PageRecord[]): Measures {
  let words = 0;
  let correct = 0;
  let struggled = 0;
  let unclear = 0;
  let seconds = 0;
  let timedCorrect = 0;
  for (const p of pages) {
    if (p.skipped) continue;
    const c = p.states.filter((_, i) => !isError(p, i)).length;
    unclear += p.states.filter((s, i) => s === 'unclear' && !isError(p, i)).length;
    words += p.states.length;
    correct += c;
    struggled += p.states.filter((s) => s === 'tricky').length;
    if (p.seconds > 0) {
      seconds += p.seconds;
      timedCorrect += c;
    }
  }
  return {
    words,
    correct,
    errors: words - correct,
    struggled,
    unclear,
    accuracy: words ? correct / words : 0,
    seconds: Math.round(seconds),
    wcpm: seconds >= 5 ? Math.round((timedCorrect / seconds) * 60) : null,
  };
}

export interface Suggestion {
  level: Level;
  move: 'up' | 'down' | 'stay';
  why: string;
}

/**
 * Suggest a reading level from the latest readings at the child's level:
 * two easy readings with good understanding → up; a too-hard reading → down.
 */
export function suggestLevel(level: Level, recent: { level?: Level; accuracy: number; questionsRight: number; questions: number }[]): Suggestion {
  const atLevel = recent.filter((r) => (r.level ?? level) === level).slice(0, 2);
  if (atLevel.length === 0) return { level, move: 'stay', why: 'No readings at this level yet.' };
  const understood = (r: (typeof atLevel)[number]) => (r.questions ? r.questionsRight / r.questions : 1) >= 0.75;
  if (band(atLevel[0].accuracy) === 'hard' && level > 1) return { level: (level - 1) as Level, move: 'down', why: 'The last book was too hard. Try an easier level for a while.' };
  if (atLevel.length === 2 && atLevel.every((r) => band(r.accuracy) === 'easy' && understood(r)) && level < 4)
    return { level: (level + 1) as Level, move: 'up', why: 'Two easy books in a row, with good understanding.' };
  return { level, move: 'stay', why: band(atLevel[0].accuracy) === 'hard' ? 'Keep reading together at this level.' : 'Reading well at this level.' };
}

/* ---------------- error (miscue) analysis ---------------- */

export interface Miscue {
  page: number;
  index: number;
  word: string;
  /** what the child said instead ('' when the word was left out) */
  said: string;
  sentence: string;
  type: 'substitution' | 'omission';
  /** looks like the printed word (code) */
  visual: boolean;
  /** still makes sense (Gemini Nano) */
  meaning?: boolean;
  /** still grammatical (Gemini Nano) */
  structure?: boolean;
  note?: string;
}

/** Does the child's word look like the printed one? (shared start, and similar length or ending) */
export function looksLike(said: string, word: string): boolean {
  const a = said.toLowerCase();
  const b = word.toLowerCase();
  if (!a || !b || a === b) return false;
  const sameStart = a[0] === b[0];
  const sameEnd = a.slice(-2) === b.slice(-2);
  return (sameStart && (sameEnd || Math.abs(a.length - b.length) <= 2)) || (sameEnd && a.length > 3 && b.length > 3);
}

/** The words a child got wrong, with what they said and the sentence around them. */
export function findMiscues(pages: PageRecord[], tokensOf: (text: string) => { norm: string; display: string }[]): Miscue[] {
  const out: Miscue[] = [];
  pages.forEach((p, pi) => {
    if (p.skipped) return;
    const toks = tokensOf(p.text);
    // sentence of each token
    const sentences: string[] = [];
    let cur: string[] = [];
    const sentOf: number[] = [];
    toks.forEach((t) => {
      cur.push(t.display);
      sentOf.push(sentences.length);
      if (/[.!?]["”’)]?$/.test(t.display)) {
        sentences.push(cur.join(' '));
        cur = [];
      }
    });
    if (cur.length) sentences.push(cur.join(' '));
    toks.forEach((t, i) => {
      if (!isError(p, i)) return;
      const heard = (p.said?.[i] ?? '').trim();
      // the last thing said is the child's real attempt; earlier pieces are sounding out
      const attempt = heard.split(/\s+/).filter(Boolean).pop() ?? '';
      out.push({
        page: pi,
        index: i,
        word: t.norm,
        said: attempt,
        sentence: sentences[sentOf[i]] ?? p.text,
        type: attempt ? 'substitution' : 'omission',
        visual: attempt ? looksLike(attempt, t.norm) : false,
      });
    });
  });
  return out;
}

export interface CueSummary {
  substitutions: number;
  omissions: number;
  meaning: number;
  structure: number;
  visual: number;
  /** substitutions Nano looked at */
  analysed: number;
  advice: string;
}

export function cueSummary(miscues: Miscue[]): CueSummary {
  const subs = miscues.filter((m) => m.type === 'substitution');
  const analysed = subs.filter((m) => m.meaning !== undefined);
  const s: CueSummary = {
    substitutions: subs.length,
    omissions: miscues.length - subs.length,
    meaning: analysed.filter((m) => m.meaning).length,
    structure: analysed.filter((m) => m.structure).length,
    visual: subs.filter((m) => m.visual).length,
    analysed: analysed.length,
    advice: '',
  };
  const vRate = subs.length ? s.visual / subs.length : 0;
  const mRate = analysed.length ? s.meaning / analysed.length : NaN;
  if (subs.length === 0 && s.omissions === 0) s.advice = 'No errors to analyse.';
  else if (s.omissions >= Math.max(3, subs.length * 2)) s.advice = 'Mostly leaves words out. Ask them to point under each word as they read.';
  else if (subs.length < 3) s.advice = 'Too few substitutions to see a pattern yet.';
  else if (Number.isNaN(mRate)) s.advice = vRate >= 0.6 ? 'Uses the look of words (first letters) a lot. Meaning was not analysed on this computer.' : 'Meaning was not analysed on this computer.';
  else if (vRate >= 0.6 && mRate < 0.4) s.advice = 'Relies on the look of words more than meaning. Prompt: "Does that make sense?"';
  else if (mRate >= 0.6 && vRate < 0.4) s.advice = 'Reads for meaning but guesses words. Prompt: "Does it look right? Check the letters."';
  else if (mRate >= 0.6 && vRate >= 0.6) s.advice = 'Uses meaning and letters together. Work on checking the whole word.';
  else s.advice = 'Errors often lose the meaning and don’t look like the word. Read together and talk about the story first.';
  return s;
}
