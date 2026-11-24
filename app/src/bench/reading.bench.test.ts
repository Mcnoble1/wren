import { mkdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { BUILT_IN } from '../data/stories';
import { runReadingBench } from './readingBench';

const pct = (x: number) => (Number.isNaN(x) ? '—' : `${(x * 100).toFixed(1)}%`);

it('reading tracker benchmark', () => {
  const runs = 40;
  const res = runReadingBench(BUILT_IN, runs);
  const rows = res.map(
    ({ profile, scores: s }) =>
      `| ${profile.name} | ${s.words.toLocaleString()} | ${pct(s.wordAgreement)} | ${pct(s.errorRecall)} | ${pct(s.errorPrecision)} | ${pct(s.falseErrorRate)} | ${pct(s.struggleRecall)} | ${s.accuracyMae.toFixed(1)} pts | ${pct(s.bandAgreement)} | ${pct(s.finished)} | ${pct(s.unclearRate)} | ${pct(s.errorsHidden)} |`,
  );
  const md = `| Reader | Words | Words marked right | Mistakes caught | Marked mistakes that were real | Correct words marked wrong | Sounded-out words flagged | Page accuracy error | Easy/just right/too hard band matches | Pages followed to the end | Words marked unclear | Real mistakes marked unclear |
|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join('\n')}

Without the sound-alike check (every word the microphone heard as something else counts as a mistake):

| Reader | Words marked right | Mistakes caught | Correct words marked wrong | Easy/just right/too hard band matches |
|---|---|---|---|---|
${runReadingBench(BUILT_IN, runs, 7, { soundAlike: false })
  .map(({ profile, scores: s }) => `| ${profile.name} | ${pct(s.wordAgreement)} | ${pct(s.errorRecall)} | ${pct(s.falseErrorRate)} | ${pct(s.bandAgreement)} |`)
  .join('\n')}

${BUILT_IN.reduce((n, s) => n + s.pages.length, 0)} pages × ${runs} simulated readings per reader type. Seeded, so the numbers are reproducible with \`npm run bench\`.
`;
  mkdirSync('../eval', { recursive: true });
  writeFileSync('../eval/reading-tracker.md', md);
});
