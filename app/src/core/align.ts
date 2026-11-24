/**
 * Follows a child reading a page aloud.
 *
 * Input: the page's words and everything the speech recogniser has heard so
 * far (final + interim). Output: a status per word and where the reader is.
 * It is recomputed from scratch on every recogniser update (pages are short),
 * so interim guesses that the recogniser later revises never get "stuck".
 *
 * Rules:
 *  - Reading moves forward. A heard word is matched against the next few
 *    page words (the look-ahead), so a skipped word is noticed but does not
 *    derail tracking.
 *  - Words jumped over are "skipped"; the page can still finish.
 *  - Repeated attempts at the same word ("con... con... conductor") are normal.
 *    If the child makes several unmatched attempts while sitting on a word, that
 *    word is marked "tricky" even if they get it in the end.
 *  - Re-reading earlier words is ignored (never moves the reader backwards).
 */
import { soundsLike, wordMatches, type PageToken, type Strictness } from './text';

/**
 * unclear: the microphone heard something that sounds like the word ("bob"
 * for "bulb") and the reader carried on. Counted as read; a grown-up can check.
 */
export type WordState = 'pending' | 'read' | 'tricky' | 'skipped' | 'unclear';

export interface Alignment {
  states: WordState[];
  /** index of the next word to read (== tokens.length when done) */
  cursor: number;
  done: boolean;
  /** heard words that matched nothing */
  extras: number;
  /** per word: what the child said instead of (or before) it, for error analysis */
  said: string[][];
}

export interface AlignOptions {
  strictness?: Strictness;
  /** how many words ahead a heard word may match */
  lookAhead?: number;
  /** unmatched attempts on one word before it counts as tricky */
  trickyAfter?: number;
  /** mark sound-alikes "unclear" instead of missed (default on) */
  soundAlike?: boolean;
}

export function align(tokens: PageToken[], heard: string[], opts: AlignOptions = {}): Alignment {
  const strictness = opts.strictness ?? 'normal';
  const lookAhead = opts.lookAhead ?? 3;
  const trickyAfter = opts.trickyAfter ?? 2;
  const alike = (heardWord: string, k: number) => opts.soundAlike !== false && soundsLike(heardWord, tokens[k].norm);
  const states: WordState[] = tokens.map(() => 'pending');
  let cursor = 0;
  let misses = 0; // unmatched attempts while sitting on `cursor`
  let extras = 0;
  const said: string[][] = tokens.map(() => []);
  let pend: string[] = []; // unmatched words heard while sitting on `cursor`
  const settle = (at: number) => {
    if (pend.length) said[at] = pend;
    pend = [];
  };

  for (let h = 0; h < heard.length && cursor < tokens.length; h++) {
    const w = heard[h];
    // Sounding out: a piece of the current word ("kic" for "kick") with the
    // whole word coming soon after is an attempt, not the word itself.
    const cur = tokens[cursor].norm;
    if (w !== cur && w.length >= 2 && w.length < cur.length && cur.startsWith(w) && heard.slice(h + 1, h + 4).some((x) => x === cur || wordMatches(x, tokens[cursor], 'strict'))) {
      misses += 1;
      pend.push(w);
      continue;
    }
    // The next heard word also matches the word after j: two words in a row agree.
    const confirmed = (j: number) => h + 1 < heard.length && j + 1 < tokens.length && wordMatches(heard[h + 1], tokens[j + 1], strictness);
    let hit = -1;
    for (let j = cursor; j < Math.min(tokens.length, cursor + 1 + lookAhead); j++) {
      if (wordMatches(w, tokens[j], strictness)) {
        hit = j;
        break;
      }
    }
    // Recovery: the recogniser sometimes drops words, leaving the reader far
    // ahead of the cursor. Once tracking is clearly lost (two unmatched words),
    // jump further when two heard words in a row agree with two page words in
    // a row (or the heard word is the page's last word).
    if (hit === -1 && misses >= 2 && w.length >= 3) {
      for (let j = cursor + 1 + lookAhead; j < tokens.length; j++) {
        if (wordMatches(w, tokens[j], strictness) && (confirmed(j) || (j === tokens.length - 1 && w.length > 2))) {
          hit = j;
          break;
        }
      }
    }
    // A two-word phrase heard as one ("cannot" for "can not", "ice cream" for "icecream").
    if (hit === -1 && cursor + 1 < tokens.length && w === tokens[cursor].norm + tokens[cursor + 1].norm) {
      settle(cursor);
      states[cursor] = misses >= trickyAfter ? 'tricky' : 'read';
      states[cursor + 1] = 'read';
      cursor += 2;
      misses = 0;
      continue;
    }
    if (hit === -1 && h + 1 < heard.length && wordMatches(w + heard[h + 1], tokens[cursor], strictness)) {
      // Sounding a word out in pieces counts as one attempt on it.
      settle(cursor);
      states[cursor] = misses + 1 >= trickyAfter ? 'tricky' : 'read';
      cursor += 1;
      misses = 0;
      h += 1;
      continue;
    }
    if (hit === -1) {
      // Re-reading something already read is fine; anything else is an attempt.
      const behind = tokens.slice(Math.max(0, cursor - 3), cursor).some((t) => wordMatches(w, t, strictness));
      if (!behind) {
        misses += 1;
        extras += 1;
        pend.push(w);
      }
      continue;
    }
    // A long jump on the strength of one short word is usually a recogniser
    // guess, so short function words may skip at most one word.
    if (hit > cursor + 1 && tokens[hit].norm.length <= 2 && !confirmed(hit)) {
      misses += 1;
      extras += 1;
      pend.push(w);
      continue;
    }
    // Words passed over while something was said in their place. A name said as
    // anything (recognisers rarely spell "Nne" or "Oshodi") counts as read; a word
    // that sounds like what was heard is "unclear"; the rest were missed.
    let p = 0;
    for (let k = cursor; k < hit; k++) {
      const q = pend.findIndex((x, i) => i >= p && alike(x, k));
      if (q >= 0) {
        states[k] = 'unclear';
        p = q + 1;
      } else if (tokens[k].proper && p < pend.length) {
        states[k] = 'read';
        p += 1;
      } else states[k] = 'skipped';
    }
    settle(cursor);
    states[hit] = hit === cursor && misses >= trickyAfter ? 'tricky' : 'read';
    cursor = hit + 1;
    misses = 0;
  }

  // The last word heard as something like it ("be" for "bee"): the page is finished.
  if (cursor === tokens.length - 1 && pend.length && alike(pend[pend.length - 1], cursor)) {
    settle(cursor);
    states[cursor] = 'unclear';
    cursor += 1;
  }
  if (cursor < tokens.length && misses >= trickyAfter) states[cursor] = 'tricky';
  if (cursor < tokens.length) settle(cursor);
  return { states, cursor, done: cursor >= tokens.length, extras, said };
}

export interface PageScore {
  words: number;
  read: number;
  tricky: number;
  skipped: number;
  /** 0–1, tricky words count half */
  accuracy: number;
}

export function scorePage(a: Alignment): PageScore {
  const words = a.states.length;
  const read = a.states.filter((s) => s === 'read' || s === 'unclear').length;
  const tricky = a.states.filter((s) => s === 'tricky').length;
  const skipped = a.states.filter((s) => s === 'skipped' || s === 'pending').length;
  return { words, read, tricky, skipped, accuracy: words ? (read + tricky * 0.5) / words : 1 };
}

/** 1–3 stars for a whole story. Kind thresholds: this is for 6-year-olds. */
export function stars(accuracy: number, questionsRight: number, questions: number): 1 | 2 | 3 {
  const q = questions ? questionsRight / questions : 1;
  const s = accuracy * 0.75 + q * 0.25;
  return s >= 0.85 ? 3 : s >= 0.6 ? 2 : 1;
}
