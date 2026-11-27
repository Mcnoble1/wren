/**
 * Checking a child's answer to a page question.
 *
 * Rules in code decide whenever they can, because they are predictable and a
 * teacher can trust them. Gemini Nano is only asked when the child used their
 * own words (e.g. "a toy that flies" for "kite"), and it writes the kind
 * sentence the child hears. Nothing here ever goes to the cloud.
 */
import { isSightWord } from './sightWords';
import { editDistance, speechWords, wordMatches } from './text';

export interface AnswerCheck {
  ok: boolean;
  /** one short, kind sentence for the child */
  feedback: string;
}

export const ANSWER_SCHEMA = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    feedback: { type: 'string' },
  },
  required: ['ok', 'feedback'],
} as const;

export const FEEDBACK_SCHEMA = {
  type: 'object',
  properties: { feedback: { type: 'string' } },
  required: ['feedback'],
} as const;

/** right / wrong: decided by rules. unsure: the child used other words, so ask Gemini Nano. */
export type Verdict = 'right' | 'wrong' | 'unsure';

const COLOURS = new Set(['red', 'blue', 'green', 'yellow', 'black', 'white', 'brown', 'orange', 'pink', 'purple', 'grey', 'gray', 'silver', 'gold']);
const NUMBERS = new Set(['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'twenty', 'hundred', 'many', 'lots']);
const FILLER = new Set(['um', 'umm', 'uh', 'er', 'erm', 'hmm', 'think', 'know', 'dont', "don't", 'maybe', 'like', 'yeah', 'okay', 'ok', 'sure', 'answer']);

/** Answers are matched more strictly than reading: "busy" is not "bus". */
function answerMatches(said: string, key: string): boolean {
  if (wordMatches(said, key, 'strict')) return true;
  if (said + 's' === key || key + 's' === said || said + 'es' === key || key + 'es' === said) return true;
  return Math.min(said.length, key.length) >= 5 && editDistance(said, key, 2) <= 1;
}

export function judgeAnswer(answer: string, keywords: string[], page: string, question: string): Verdict {
  const said = speechWords(answer);
  const keys = keywords.flatMap((k) => speechWords(k));
  if (said.some((w) => keys.some((k) => answerMatches(w, k)))) return 'right';

  const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '');
  const asked = new Set(speechWords(question).map(stem));
  const content = said.filter((w) => !isSightWord(w) && !FILLER.has(w) && !asked.has(stem(w)));
  if (content.length === 0) return 'wrong';

  // A different colour or number from the one expected is simply wrong.
  if (keys.some((k) => COLOURS.has(k)) && content.some((w) => COLOURS.has(w))) return 'wrong';
  if (keys.some((k) => NUMBERS.has(k)) && content.some((w) => NUMBERS.has(w))) return 'wrong';

  // Every word is from elsewhere on the page: the child picked the wrong part.
  const onPage = new Set(speechWords(page));
  if (content.every((w) => onPage.has(w))) return 'wrong';

  return 'unsure';
}

const PRAISE = ['Yes! Well done.', 'That is right!', 'Great reading!', 'You got it!'];

/** True for Wren's own fixed lines (no words from the child), which may use the cloud voice. */
export function isStockFeedback(fb: string, hint = ''): boolean {
  return PRAISE.includes(fb) || fb === 'Nice try! Look at the page again.' || (!!hint && fb === `Nice try! ${hint}`);
}

/** Wren's own spoken line for a verdict (no words from the child, so the Gemini voice may say it). */
export function stockFeedback(ok: boolean, hint = '', answer = ''): string {
  if (ok) return PRAISE[speechWords(answer).length % PRAISE.length];
  return hint ? `Nice try! ${hint}` : 'Nice try! Look at the page again.';
}

/** Every stock line, for recording the voice ahead of time. */
export function stockLines(hints: string[]): string[] {
  return [...PRAISE, 'Nice try! Look at the page again.', ...hints.map((h) => `Nice try! ${h}`)];
}

/** The answer check when Gemini Nano isn't available (rules only; "unsure" counts as not yet). */
export function checkByKeywords(answer: string, keywords: string[], hint = '', page = '', question = ''): AnswerCheck {
  const ok = judgeAnswer(answer, keywords, page, question) === 'right';
  return { ok, feedback: stockFeedback(ok, hint, answer) };
}

/** Strip markdown the small model sometimes adds and fix spacing after punctuation. */
export function tidyText(s: string): string {
  return s
    .replace(/[*_`#~]+/g, '')
    .replace(/([,.!?;:])(?=[A-Za-z])/g, '$1 ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

const SAYS_RIGHT = /\b(right|correct|yes|well done|exactly|you got it|good job|great job|spot on)\b/i;
const SAYS_WRONG = /\b(not quite|not right|wrong|incorrect|try again|almost)\b/i;

/** Keep model feedback short and kind, and never let it contradict the verdict. */
export function tidyFeedback(fb: unknown, ok: boolean, hint = ''): string {
  const s = typeof fb === 'string' ? tidyText(fb) : '';
  const fallback = ok ? 'Yes! Well done.' : hint ? `Nice try! ${hint}` : 'Nice try! Look at the page again.';
  if (!s || s.length > 140) return fallback;
  if (!ok && SAYS_RIGHT.test(s) && !/not (quite )?right/i.test(s)) return fallback;
  if (ok && SAYS_WRONG.test(s)) return fallback;
  return s;
}
