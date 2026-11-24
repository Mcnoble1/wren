import { describe, expect, it } from 'vitest';
import { align, scorePage, stars } from './align';
import { collapseRepeats, numberToWords, pageTokens, soundsLike, speechWords, wordMatches } from './text';

const page = 'Tolu runs to the bus stop. The danfo is yellow!';
const toks = pageTokens(page);
const run = (heard: string, o = {}) => align(toks, speechWords(heard), o);

describe('text', () => {
  it('tokenises and marks names mid-sentence', () => {
    expect(toks.map((t) => t.norm)).toEqual(['tolu', 'runs', 'to', 'the', 'bus', 'stop', 'the', 'danfo', 'is', 'yellow']);
    const t = pageTokens('Then Ngozi saw Tolu.');
    expect(t.map((x) => x.proper)).toEqual([false, true, false, true]);
  });
  it('spells numbers', () => {
    expect(numberToWords(3)).toBe('three');
    expect(numberToWords(42)).toBe('forty two');
    expect(numberToWords(105)).toBe('one hundred and five');
    expect(speechWords('I have 3 kites')).toEqual(['i', 'have', 'three', 'kites']);
  });
  it('strips accents', () => {
    expect(speechWords('Ọ̀kadà!')).toEqual(['okada']);
  });
  it('matches gently', () => {
    expect(wordMatches('two', 'to')).toBe(true);
    expect(wordMatches('there', 'their')).toBe(true);
    expect(wordMatches('kites', 'kite')).toBe(true);
    expect(wordMatches('yelow', 'yellow')).toBe(true);
    expect(wordMatches('cat', 'cut')).toBe(false); // short words must be exact
    expect(wordMatches('dog', 'bus')).toBe(false);
    expect(wordMatches('yelow', 'yellow', 'strict')).toBe(false);
  });
  it('is gentle with names', () => {
    const [, ngozi] = pageTokens('Then Ngozi');
    expect(wordMatches('nozy', ngozi)).toBe(true);
    expect(wordMatches('bozy', ngozi)).toBe(false);
  });
});

describe('align', () => {
  it('follows a clean read', () => {
    const a = run('tolu runs to the bus stop the danfo is yellow');
    expect(a.done).toBe(true);
    expect(a.states.every((s) => s === 'read')).toBe(true);
  });
  it('tracks partial progress', () => {
    const a = run('tolu runs to the');
    expect(a.cursor).toBe(4);
    expect(a.states.slice(0, 4).every((s) => s === 'read')).toBe(true);
    expect(a.states[4]).toBe('pending');
    expect(a.done).toBe(false);
  });
  it('marks a skipped word and keeps going', () => {
    const a = run('tolu to the bus stop the danfo is yellow');
    expect(a.states[1]).toBe('skipped');
    expect(a.done).toBe(true);
  });
  it('marks a struggle as tricky', () => {
    const a = run('tolu runs to the bus stop the dan dan fo danfo is yellow');
    expect(a.states[7]).toBe('tricky');
    expect(a.done).toBe(true);
  });
  it('shows a word as tricky while the child is still stuck on it', () => {
    const a = run('tolu runs to the bus stop the dan da');
    expect(a.cursor).toBe(7);
    expect(a.states[7]).toBe('tricky');
  });
  it('ignores re-reading', () => {
    const a = run('tolu runs tolu runs to the bus stop the danfo is yellow');
    expect(a.done).toBe(true);
    expect(a.extras).toBe(0);
  });
  it('does not jump ahead on a short word', () => {
    // "is" appears later; hearing a stray "is" must not skip four words
    const a = run('tolu runs is');
    expect(a.cursor).toBe(2);
  });
  it('joins split words from the recogniser', () => {
    const t = pageTokens('A butterfly landed.');
    const a = align(t, speechWords('a butter fly landed'));
    expect(a.done).toBe(true);
    expect(a.states).toEqual(['read', 'read', 'read']);
  });
  it('accepts digits for number words', () => {
    const t = pageTokens('She has three kites.');
    expect(align(t, speechWords('she has 3 kites')).done).toBe(true);
  });
  it('scores', () => {
    const s = scorePage(run('tolu to the bus stop the dan dan fo danfo is yellow'));
    expect(s).toMatchObject({ words: 10, read: 8, tricky: 1, skipped: 1 });
    expect(s.accuracy).toBeCloseTo(0.85);
  });
  it('gives kind stars', () => {
    expect(stars(0.95, 3, 3)).toBe(3);
    expect(stars(0.75, 1, 3)).toBe(2);
    expect(stars(0.3, 0, 3)).toBe(1);
  });
});

describe('recovering when the recogniser drops words', () => {
  it('catches up with the reader instead of getting stuck', () => {
    // Real case: "A goat is at school everyday." heard as "Are Is at the school Everyday"
    const a = align(pageTokens('A goat is at school everyday.'), ['are', 'is', 'at', 'the', 'school', 'everyday']);
    expect(a.done).toBe(true);
    expect(a.states.slice(2)).toEqual(['read', 'read', 'read', 'read']);
  });
});

describe('real readings', () => {
  it('accepts British and American spellings', () => {
    expect(wordMatches('neighbor', 'neighbours')).toBe(true);
    expect(wordMatches('color', 'colour')).toBe(true);
  });
  it('counts a name said differently as read', () => {
    const a = align(pageTokens('"Tell me a story, Nne," he said.'), ['tell', 'me', 'a', 'story', 'nepa', 'he', 'said']);
    expect(a.done).toBe(true);
    expect(a.states.every((s) => s === 'read')).toBe(true);
  });
});

describe('recogniser repeats during pauses', () => {
  it('collapses runaway repeats but keeps a real re-read', () => {
    const w = 'a generator a generator a generator a generator was humming like a tired tired tired tired bee'.split(' ');
    expect(collapseRepeats(w).join(' ')).toBe('a generator a generator was humming like a tired tired bee');
    expect(collapseRepeats('the big the big red ball'.split(' ')).join(' ')).toBe('the big the big red ball');
  });
  it('tracks the page through the repeats', () => {
    const heard = collapseRepeats(speechWords('the whole street was dark somewhere a generator generator generator generator generator was humming like a tired tired tired tired tired bee'));
    const a = align(pageTokens('The whole street was dark. Somewhere, a generator was humming like a tired bee.'), heard);
    expect(a.done).toBe(true);
    expect(a.states.filter((s) => s !== 'read')).toEqual([]);
  });
});

describe('accent the recogniser mishears (real readings of "Light Is Back!")', () => {
  const NAMES = new Set(['chidi', 'nne', 'nepa']);
  const page = (text: string, heard: string) => align(pageTokens(text, NAMES), collapseRepeats(speechWords(heard)));
  const count = (a: ReturnType<typeof align>, s: string) => a.states.filter((x) => x === s).length;

  it('knows names that start a sentence', () => {
    expect(pageTokens('Chidi sat with his grandmother.', NAMES)[0].proper).toBe(true);
    expect(pageTokens('Chidi sat with his grandmother.')[0].proper).toBe(false);
  });
  it('marks sound-alikes unclear, not missed', () => {
    for (const [h, e] of [['bob', 'bulb'], ['part', 'pot'], ['human', 'humming'], ['be', 'bee'], ['left', 'laughed'], ['nipples', 'neighbours'], ['this', 'the']])
      expect(soundsLike(h, e), `${h} for ${e}`).toBe(true);
    for (const [h, e] of [['off', 'whole'], ['ostrich', 'whole'], ['cat', 'dog'], ['big', 'red']]) expect(soundsLike(h, e), `${h} for ${e}`).toBe(false);
  });
  it('on-device reading: names and "this" for "the" no longer count as errors', () => {
    const a = page('Chidi sat with his grandmother beside a small lantern. "Tell me a story, Nne," he said.', 'chitty sats with his grandmother beside a small lantern tell me a story and then he said');
    expect(a.done).toBe(true);
    expect(count(a, 'skipped')).toBe(0);
    const b = page('Just as the pot broke in the story, every bulb on the street came on at once.', 'just as the pot broke in this story every bulb on this street came on at once');
    expect(count(b, 'skipped')).toBe(0);
    expect(count(b, 'unclear')).toBe(2);
  });
  it('cloud reading: the last word heard as a sound-alike finishes the page', () => {
    const a = page('The whole street was dark. Somewhere, a generator was humming like a tired bee.', 'the ostrich was dark somewhere a generator was human like a tired be');
    expect(a.done).toBe(true);
    expect(a.states.slice(-1)).toEqual(['unclear']);
    expect(count(a, 'skipped')).toBe(2); // "whole street" heard as "ostrich": still a mistake
    const c = page('"Up NEPA!" shouted all the neighbours. Chidi laughed. "Nne, finish the story first!"', 'up napa shouted audi neighbors chidi left and any finish this story first');
    expect(a.done && c.done).toBe(true);
    expect(c.states.filter((s) => s === 'skipped').length).toBeLessThanOrEqual(2); // "all the" → "audi"
  });
});
