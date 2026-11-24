import { describe, expect, it } from 'vitest';
import { checkByKeywords, judgeAnswer, tidyFeedback } from './answer';
import { isSightWord } from './sightWords';
import { JOBS, POLICY, mayUseCloud } from './policy';
import { storyPrompt } from './prompts';
import { HERO, maskRequest, sanitizeStory, StoryError, type StoryRequest } from './story';

const req: StoryRequest = { hero: 'Amara', place: 'market', friend: 'a goat', theme: 'sharing', level: 2 };

const raw = {
  title: `${HERO} and the Goat`,
  pages: [
    { text: `${HERO} went to the market with Mama.`, place: 'market', time: 'day', props: ['stall', 'sun', 'spaceship'], question: 'Where did they go', answerWords: ['market'] },
    { text: 'A small goat ate a <b>mango</b>. See https://x.y', place: 'market', time: 'day', props: ['goat', 'mango'], question: 'What did the goat eat?', answerWords: ['mango'] },
    { text: `${HERO} gave the goat some water.`, place: 'mars', time: 'noon', props: [], question: 'What did {{hero}} give?', answerWords: ['water'] },
  ],
  glossary: [{ word: 'market', meaning: 'a place where people buy and sell' }, { word: 'rocket', meaning: 'not in story' }],
};

describe('sanitizeStory', () => {
  it('puts the name back on the device and cleans output', () => {
    const s = sanitizeStory(raw, req, 'in_cloud', 'x');
    expect(s.title).toBe('Amara and the Goat');
    expect(s.pages[0].text).toBe('Amara went to the market with Mama.');
    expect(s.pages[1].text).toBe('A small goat ate a mango. See');
    expect(s.pages[0].scene.props).toEqual(['stall', 'sun']);
    expect(s.pages[2].scene.place).toBe('market');
    expect(s.pages[2].scene.time).toBe('day');
    expect(s.pages[2].question?.q).toBe('What did Amara give?');
    expect(s.pages[0].question?.q).toBe('Where did they go?');
    expect(Object.keys(s.glossary)).toEqual(['market']);
  });
  it('rejects too-short and unsuitable stories', () => {
    expect(() => sanitizeStory({ ...raw, pages: raw.pages.slice(0, 2) }, req, 'in_cloud', 'x')).toThrow(StoryError);
    const bad = { ...raw, pages: [...raw.pages, { ...raw.pages[0], text: 'The man had a gun.' }] };
    expect(() => sanitizeStory(bad, req, 'in_cloud', 'x')).toThrow(StoryError);
    expect(() => sanitizeStory(null, req, 'in_cloud', 'x')).toThrow(StoryError);
  });
});

describe('privacy', () => {
  it('never puts the child name in a cloud prompt', () => {
    const p = storyPrompt(maskRequest(req), false);
    expect(p).not.toContain('Amara');
    expect(p).toContain(HERO);
  });
  it("never lets the child's words go to the cloud", () => {
    for (const j of JOBS) if (POLICY[j].childData) expect(mayUseCloud(j)).toBe(false);
    expect(POLICY.checkAnswer.route).toBe('ONLY_ON_DEVICE');
  });
});

describe('keyword answer check', () => {
  it('is generous', () => {
    expect(checkByKeywords('the goat ate a mangoes', ['mango']).ok).toBe(true);
    expect(checkByKeywords('to the market', ['market']).ok).toBe(true);
    expect(checkByKeywords('I dont know', ['market'], 'Look at the first page.')).toEqual({ ok: false, feedback: 'Nice try! Look at the first page.' });
  });
});

describe('model text tidy-up', () => {
  it('strips markdown and fixes spacing', () => {
    expect(tidyFeedback("You're right,Ada *does* kick the ball!", true)).toBe("You're right, Ada does kick the ball!");
  });
  it('knows sight words', () => {
    expect(isSightWord('It')).toBe(true);
    expect(isSightWord('kicks')).toBe(false);
  });
});

describe('answer judging (rules first, Nano only when unsure)', () => {
  const p1 = 'Tolu and Mama wait at the bus stop. The road is very busy this morning.';
  const q1 = 'Where do Tolu and Mama wait?';
  it('accepts the expected word', () => {
    expect(judgeAnswer('at the bus stop', ['bus', 'stop'], p1, q1)).toBe('right');
  });
  it('rejects another word from the page', () => {
    expect(judgeAnswer('morning', ['bus', 'stop'], p1, q1)).toBe('wrong');
    expect(judgeAnswer('on the busy road', ['bus', 'stop'], p1, q1)).toBe('wrong');
  });
  it('rejects empty or filler answers and echoes of the question', () => {
    expect(judgeAnswer('um I dont know', ['bus'], p1, q1)).toBe('wrong');
    expect(judgeAnswer('Tolu and Mama wait', ['bus'], p1, q1)).toBe('wrong');
  });
  it('rejects a different colour or number', () => {
    const p2 = 'A yellow danfo stops.';
    expect(judgeAnswer('blue', ['yellow'], p2, 'What colour is the danfo?')).toBe('wrong');
    expect(judgeAnswer('three coins', ['five', '5'], 'She counts five coins.', 'How many coins?')).toBe('wrong');
    expect(judgeAnswer('5', ['five'], 'She counts five coins.', 'How many coins?')).toBe('right');
  });
  it('sends answers in the child’s own words to Gemini Nano', () => {
    expect(judgeAnswer('a toy that flies', ['kite'], 'Musa makes a kite with paper.', 'What does Musa make?')).toBe('unsure');
  });
  it('never lets kind words contradict the verdict', () => {
    expect(tidyFeedback('You are right to notice the important word!', false, 'It is the colour of the sun.')).toBe('Nice try! It is the colour of the sun.');
  });
});
