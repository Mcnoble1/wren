import { describe, expect, it } from 'vitest';
import { band, measure, suggestLevel } from './record';

describe('running record', () => {
  it('bands accuracy like a teacher would', () => {
    expect(band(0.97)).toBe('easy');
    expect(band(0.92)).toBe('right');
    expect(band(0.8)).toBe('hard');
  });
  it('counts struggled words as correct, skipped as errors, and ignores skipped pages', () => {
    const m = measure([
      { text: 'a b c d', states: ['read', 'tricky', 'skipped', 'read'], seconds: 6 },
      { text: 'e f', states: ['pending', 'pending'], seconds: 0, skipped: true },
    ]);
    expect(m).toMatchObject({ words: 4, correct: 3, errors: 1, struggled: 1, accuracy: 0.75, wcpm: 30 });
  });
  it('does not report words per minute without enough timing', () => {
    expect(measure([{ text: 'a', states: ['read'], seconds: 0 }]).wcpm).toBeNull();
  });
  it('suggests moving up after two easy books with good understanding', () => {
    const easy = { level: 2 as const, accuracy: 0.98, questionsRight: 4, questions: 5 };
    expect(suggestLevel(2, [easy, easy]).move).toBe('up');
    expect(suggestLevel(2, [easy]).move).toBe('stay');
    expect(suggestLevel(2, [{ ...easy, questionsRight: 1 }, easy]).move).toBe('stay');
    expect(suggestLevel(2, [{ ...easy, accuracy: 0.8 }]).move).toBe('down');
  });
});

import { cueSummary, findMiscues, looksLike } from './record';
import { align } from './align';
import { pageTokens } from './text';

describe('error analysis', () => {
  it('keeps what the child said in place of a word', () => {
    const text = 'The horse ran home.';
    const a = align(pageTokens(text), ['the', 'pony', 'ran', 'home']);
    const m = findMiscues([{ text, states: a.states, seconds: 3, said: a.said.map((w) => w.join(' ')) }], pageTokens);
    expect(m).toHaveLength(1);
    expect(m[0]).toMatchObject({ word: 'horse', said: 'pony', type: 'substitution', visual: false, sentence: 'The horse ran home.' });
  });
  it('marks left-out words as omissions', () => {
    const text = 'Ada has a big red ball.';
    const a = align(pageTokens(text), ['ada', 'has', 'a', 'red', 'ball']);
    const m = findMiscues([{ text, states: a.states, seconds: 3, said: a.said.map((w) => w.join(' ')) }], pageTokens);
    expect(m.map((x) => [x.word, x.type])).toEqual([['big', 'omission']]);
  });
  it('judges the look of words in code', () => {
    expect(looksLike('house', 'horse')).toBe(true);
    expect(looksLike('dog', 'puppy')).toBe(false);
  });
  it('turns patterns into advice a teacher can use', () => {
    const sub = (visual: boolean, meaning: boolean) => ({ page: 0, index: 0, word: 'w', said: 's', sentence: '', type: 'substitution' as const, visual, meaning, structure: meaning });
    expect(cueSummary([sub(true, false), sub(true, false), sub(true, false)]).advice).toMatch(/make sense/);
    expect(cueSummary([sub(false, true), sub(false, true), sub(false, true)]).advice).toMatch(/look right/);
  });
});
