import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { judgeAnswer } from '../core/answer';
import { cases, run, toMarkdown } from './answerBench';

it('answer benchmark (rules only; Nano and cloud run in the browser)', async () => {
  const s = await run('rules', null);
  const unsure = cases().filter((c) => judgeAnswer(c.item.answer, c.q.keywords, c.page, c.q.q) === 'unsure');
  const wrongRules = cases().filter((c) => (judgeAnswer(c.item.answer, c.q.keywords, c.page, c.q.q) === 'right') !== c.item.ok && judgeAnswer(c.item.answer, c.q.keywords, c.page, c.q.q) !== 'unsure');
  mkdirSync('../eval', { recursive: true });
  writeFileSync(
    '../eval/answers-rules.md',
    toMarkdown([{ strategy: 'rules', s }]) +
      `\nSent to Gemini Nano in Wren (rules unsure): ${unsure.length}\n${unsure.map((c) => `- ${c.q.q} → "${c.item.answer}" (label ${c.item.ok})`).join('\n')}\n\nRules got wrong (not unsure):\n${wrongRules.map((c) => `- ${c.q.q} → "${c.item.answer}" (label ${c.item.ok})`).join('\n')}\n`,
  );
});
