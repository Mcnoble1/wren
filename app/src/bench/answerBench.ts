/**
 * Answer-checking benchmark: the same labelled answers judged four ways.
 *   rules         code only (what runs when there is no Gemini Nano)
 *   nano          Gemini Nano judges every answer (on the device)
 *   cloud         Gemini in the cloud judges every answer (made-up answers only)
 *   wren          what ships: rules decide when they can, Nano only when unsure
 */
import { judgeAnswer } from '../core/answer';
import type { Question } from '../core/story';
import { BUILT_IN } from '../data/stories';
import { ANSWER_SET, type AnswerItem } from './answerSet';

export type Strategy = 'rules' | 'nano' | 'cloud' | 'wren';

export const STRATEGY_TEXT: Record<Strategy, string> = {
  rules: 'Rules in code only',
  nano: 'Gemini Nano alone (on device)',
  cloud: 'Gemini in the cloud alone',
  wren: "Wren's hybrid: rules first, Nano when unsure",
};

export interface Case {
  item: AnswerItem;
  page: string;
  q: Question;
}

export function cases(): Case[] {
  return ANSWER_SET.map((item) => {
    const story = BUILT_IN.find((s) => s.id === item.story);
    const p = story?.pages[item.page];
    if (!p?.question) throw new Error(`No question for ${item.story} page ${item.page}`);
    return { item, page: p.text, q: p.question };
  });
}

export interface Outcome {
  ok: boolean;
  ms: number;
  /** the model was asked (false when rules decided) */
  asked: boolean;
  /** the call failed (counted as "not right", reported separately) */
  error?: string;
}

export interface BenchScores {
  n: number;
  accuracy: number;
  /** wrong answers marked right: the worst mistake for a learner */
  falseAccept: number;
  /** right answers marked wrong */
  falseReject: number;
  /** share of answers that needed a model call */
  modelShare: number;
  /** median time per answer */
  medianMs: number;
  /** median time of the answers that needed a model call */
  modelMedianMs: number;
  /** calls that failed, and the first error message */
  errors: number;
  firstError?: string;
  byKind: Record<string, { n: number; correct: number }>;
}

export function scoreOutcomes(cs: Case[], outs: Outcome[]): BenchScores {
  let correct = 0;
  let fa = 0;
  let wrongN = 0;
  let fr = 0;
  let rightN = 0;
  let asked = 0;
  const byKind: BenchScores['byKind'] = {};
  cs.forEach((c, i) => {
    const o = outs[i];
    const good = o.ok === c.item.ok;
    if (good) correct += 1;
    if (c.item.ok) {
      rightN += 1;
      if (!o.ok) fr += 1;
    } else {
      wrongN += 1;
      if (o.ok) fa += 1;
    }
    if (o.asked) asked += 1;
    const k = (byKind[c.item.kind] ??= { n: 0, correct: 0 });
    k.n += 1;
    if (good) k.correct += 1;
  });
  const ms = outs.map((o) => o.ms).sort((a, b) => a - b);
  const mms = outs.filter((o) => o.asked).map((o) => o.ms).sort((a, b) => a - b);
  const errs = outs.filter((o) => o.error);
  return {
    n: cs.length,
    accuracy: correct / cs.length,
    falseAccept: wrongN ? fa / wrongN : 0,
    falseReject: rightN ? fr / rightN : 0,
    modelShare: asked / cs.length,
    medianMs: ms[Math.floor(ms.length / 2)] ?? 0,
    modelMedianMs: mms[Math.floor(mms.length / 2)] ?? 0,
    errors: errs.length,
    firstError: errs[0]?.error,
    byKind,
  };
}

/** Rules only: "unsure" counts as not right (the child is asked to try again). */
export function rulesOutcome(c: Case): Outcome {
  return { ok: judgeAnswer(c.item.answer, c.q.keywords, c.page, c.q.q) === 'right', ms: 0, asked: false };
}

/** A model judge: given a case, returns ok. */
export type Judge = (c: Case) => Promise<boolean>;

async function ask(judge: Judge, c: Case): Promise<Outcome> {
  // Rate limits (free tier) are waited out and retried; time spent waiting is not counted.
  for (let attempt = 0; ; attempt++) {
    const t0 = performance.now();
    try {
      const ok = await judge(c);
      return { ok, ms: performance.now() - t0, asked: true };
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (attempt < 4 && /429|quota|exhausted|rate/i.test(msg)) {
        await new Promise((r) => setTimeout(r, 8000 * (attempt + 1)));
        continue;
      }
      return { ok: false, ms: performance.now() - t0, asked: true, error: msg };
    }
  }
}

export async function run(strategy: Strategy, judge: Judge | null, onProgress?: (done: number, total: number) => void): Promise<BenchScores> {
  const cs = cases();
  const outs: Outcome[] = [];
  for (let i = 0; i < cs.length; i++) {
    const c = cs[i];
    if (strategy === 'rules' || !judge) outs.push(rulesOutcome(c));
    else if (strategy === 'wren') {
      const v = judgeAnswer(c.item.answer, c.q.keywords, c.page, c.q.q);
      outs.push(v !== 'unsure' ? { ok: v === 'right', ms: 0, asked: false } : await ask(judge, c));
    } else outs.push(await ask(judge, c));
    onProgress?.(i + 1, cs.length);
  }
  return scoreOutcomes(cs, outs);
}

const pct = (x: number) => `${(x * 100).toFixed(0)}%`;
const secs = (ms: number) => (ms < 1 ? '<1 ms' : `${(ms / 1000).toFixed(1)} s`);

export function toMarkdown(rows: { strategy: Strategy; s: BenchScores }[]): string {
  const kinds = [...new Set(rows.flatMap((r) => Object.keys(r.s.byKind)))];
  return `| Method | Answers | Judged correctly | Wrong answers accepted | Right answers rejected | Needed a model call | Median time | Median model call | Failed calls |
|---|---|---|---|---|---|---|---|---|
${rows.map(({ strategy, s }) => `| ${STRATEGY_TEXT[strategy]} | ${s.n} | ${pct(s.accuracy)} | ${pct(s.falseAccept)} | ${pct(s.falseReject)} | ${pct(s.modelShare)} | ${secs(s.medianMs)} | ${s.modelShare ? secs(s.modelMedianMs) : '—'} | ${s.errors}${s.firstError ? ` (${s.firstError.slice(0, 80)})` : ''} |`).join('\n')}

By kind of answer (judged correctly):

| Kind | ${rows.map((r) => STRATEGY_TEXT[r.strategy]).join(' | ')} |
|---|${rows.map(() => '---').join('|')}|
${kinds.map((k) => `| ${k} (${rows[0].s.byKind[k]?.n ?? 0}) | ${rows.map((r) => (r.s.byKind[k] ? pct(r.s.byKind[k].correct / r.s.byKind[k].n) : '—')).join(' | ')} |`).join('\n')}
`;
}
