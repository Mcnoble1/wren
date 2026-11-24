/**
 * Story model, the JSON schema both models must answer with, and validation.
 * Generated stories are untrusted until they pass `sanitizeStory`.
 */
import { normWord, speechWords } from './text';

export type Level = 1 | 2 | 3 | 4;

export const LEVELS: Record<Level, { name: string; ages: string; maxWordsPerPage: number; maxWordLen: number; pages: number; hint: string }> = {
  1: { name: 'First words', ages: '5–6', maxWordsPerPage: 12, maxWordLen: 7, pages: 4, hint: 'very short sentences of 3 to 6 simple words, mostly one-syllable words, lots of repetition' },
  2: { name: 'Little reader', ages: '6–7', maxWordsPerPage: 22, maxWordLen: 9, pages: 5, hint: 'short sentences of 5 to 9 common words, a few two-syllable words, some repetition' },
  3: { name: 'Story reader', ages: '7–8', maxWordsPerPage: 34, maxWordLen: 11, pages: 5, hint: 'sentences up to 12 words, simple past tense, a little dialogue in quotes' },
  4: { name: 'Big reader', ages: '8–10', maxWordsPerPage: 48, maxWordLen: 13, pages: 6, hint: 'varied sentences up to 16 words, dialogue, a few richer words that a child might not know yet' },
};

export type Place = 'market' | 'school' | 'home' | 'road' | 'farm' | 'beach' | 'compound' | 'city';
export type TimeOfDay = 'day' | 'evening' | 'night' | 'rain' | 'harmattan';

/** What the built-in vector illustrations can draw. */
export const PROPS = [
  'bus', 'tree', 'palm', 'house', 'stall', 'sun', 'moon', 'stars', 'cloud', 'rain', 'kite', 'pot', 'bulb',
  'ball', 'book', 'phone', 'goat', 'hen', 'fish', 'boat', 'flower', 'drum', 'mango', 'bag',
] as const;
export type Prop = (typeof PROPS)[number];

export interface Scene {
  place: Place;
  time: TimeOfDay;
  props: Prop[];
  /** how many children to draw (0–3) */
  kids: number;
}

export interface Question {
  q: string;
  /** words that show the child understood; any one is enough */
  keywords: string[];
  hint: string;
}

export interface Page {
  text: string;
  scene: Scene;
  question?: Question;
  /** data: URL of a cloud-drawn picture, when there is one */
  image?: string;
}

export interface Story {
  id: string;
  title: string;
  level: Level;
  pages: Page[];
  /** words worth a meaning card, with a child-friendly meaning */
  glossary: Record<string, string>;
  /** 'built_in' or where it was written */
  origin: 'built_in' | 'on_device' | 'in_cloud';
  createdAt: number;
  /** the hero's name as typed by the child; only ever stored locally */
  hero?: string;
  /** names of people and places, so a name that starts a sentence is still known as one */
  names?: string[];
}

/** Placeholder the cloud sees instead of the child's name. */
export const HERO = '{{HERO}}';

/** JSON schema shared by the on-device (responseConstraint) and cloud (responseJsonSchema) story writers. */
export const STORY_SCHEMA = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    pages: {
      type: 'array',
      minItems: 3,
      maxItems: 6,
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          place: { type: 'string', enum: ['market', 'school', 'home', 'road', 'farm', 'beach', 'compound', 'city'] },
          time: { type: 'string', enum: ['day', 'evening', 'night', 'rain', 'harmattan'] },
          props: { type: 'array', maxItems: 4, items: { type: 'string', enum: [...PROPS] } },
          question: { type: 'string' },
          answerWords: { type: 'array', maxItems: 5, items: { type: 'string' } },
        },
        required: ['text', 'place', 'time', 'props', 'question', 'answerWords'],
      },
    },
    glossary: {
      type: 'array',
      maxItems: 6,
      items: { type: 'object', properties: { word: { type: 'string' }, meaning: { type: 'string' } }, required: ['word', 'meaning'] },
    },
  },
  required: ['title', 'pages', 'glossary'],
} as const;

export interface StoryRequest {
  hero: string;
  place: Place;
  friend: string;
  theme: string;
  level: Level;
  /** practice book: words the class found hard, to use again and again (no names, no voices) */
  practice?: string[];
}

const BLOCKED = ['kill', 'blood', 'dead', 'die', 'gun', 'knife', 'beer', 'sex', 'drunk', 'stupid', 'idiot', 'hate', 'devil', 'witch'];

/** Plain text only: no markup, no URLs, sane length. */
function cleanText(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/https?:\/\/\S+/g, '')
    .replace(/[*_#`~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

const PLACES: Place[] = ['market', 'school', 'home', 'road', 'farm', 'beach', 'compound', 'city'];
const TIMES: TimeOfDay[] = ['day', 'evening', 'night', 'rain', 'harmattan'];

export class StoryError extends Error {}

/**
 * Turn model output into a safe, readable Story, or throw StoryError.
 * The hero placeholder is swapped back for the real name here, on the device.
 */
export function sanitizeStory(raw: unknown, req: StoryRequest, origin: Story['origin'], id: string): Story {
  if (!raw || typeof raw !== 'object') throw new StoryError('The story came back empty.');
  const r = raw as { title?: unknown; pages?: unknown; glossary?: unknown };
  const hero = cleanText(req.hero, 24) || 'Tolu';
  const putName = (s: string) => s.split(HERO).join(hero).replace(/\{\{\s*hero\s*\}\}/gi, hero);
  const lv = LEVELS[req.level];
  const pagesIn = Array.isArray(r.pages) ? r.pages.slice(0, 6) : [];
  const pages: Page[] = [];
  for (const p of pagesIn) {
    if (!p || typeof p !== 'object') continue;
    const pp = p as Record<string, unknown>;
    let text = putName(cleanText(pp.text, 400));
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    if (words.length > lv.maxWordsPerPage + 8) text = words.slice(0, lv.maxWordsPerPage + 8).join(' ').replace(/[,;:]?$/, '.');
    const props = (Array.isArray(pp.props) ? pp.props : []).filter((x): x is Prop => (PROPS as readonly string[]).includes(String(x))).slice(0, 4);
    const q = putName(cleanText(pp.question, 140));
    const keywords = (Array.isArray(pp.answerWords) ? pp.answerWords : [])
      .flatMap((w) => speechWords(putName(String(w))))
      .filter((w) => w.length > 1)
      .slice(0, 6);
    pages.push({
      text,
      scene: {
        place: PLACES.includes(pp.place as Place) ? (pp.place as Place) : req.place,
        time: TIMES.includes(pp.time as TimeOfDay) ? (pp.time as TimeOfDay) : 'day',
        props,
        kids: 1 + (pages.length % 2),
      },
      question: q && keywords.length ? { q: q.endsWith('?') ? q : q + '?', keywords, hint: '' } : undefined,
    });
  }
  if (pages.length < 3) throw new StoryError('The story was too short. Try again.');
  const all = pages.map((p) => p.text + ' ' + (p.question?.q ?? '')).join(' ');
  const bad = speechWords(all).find((w) => BLOCKED.includes(w));
  if (bad) throw new StoryError('That story was not right for children. Try again.');

  const glossary: Record<string, string> = {};
  for (const g of Array.isArray(r.glossary) ? r.glossary : []) {
    const gg = g as { word?: unknown; meaning?: unknown };
    const w = normWord(String(gg.word ?? ''));
    const m = putName(cleanText(gg.meaning, 120));
    if (w && m && all.toLowerCase().includes(w)) glossary[w] = m;
  }
  const title = putName(cleanText(r.title, 60)) || `${hero}'s story`;
  return { id, title, level: req.level, pages, glossary, origin, createdAt: Date.now(), hero };
}

/** Take the child's name out of a request before it can go to the cloud. */
export function maskRequest(req: StoryRequest): StoryRequest {
  return { ...req, hero: HERO };
}
