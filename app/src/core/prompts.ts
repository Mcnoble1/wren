import { accentLine, type Accent } from './accent';
/**
 * Prompts. Kept short because Gemini Nano has a small context and answers
 * faster with less to read. Every prompt asks for JSON that matches a schema.
 */
import { HERO, LEVELS, PROPS, type Level, type StoryRequest } from './story';

export const WORD_SCHEMA = {
  type: 'object',
  properties: {
    meaning: { type: 'string' },
    example: { type: 'string' },
  },
  required: ['meaning', 'example'],
} as const;

export const QUESTION_SCHEMA = {
  type: 'object',
  properties: {
    question: { type: 'string' },
    answerWords: { type: 'array', maxItems: 5, items: { type: 'string' } },
    hint: { type: 'string' },
  },
  required: ['question', 'answerWords', 'hint'],
} as const;

export function wordPrompt(word: string, sentence: string, level: Level): string {
  return `You help a ${LEVELS[level].ages} year old child in Nigeria read a story.
Explain the word "${word}" as it is used in this sentence: "${sentence}"
Rules: meaning says what the word means in at most 12 simple words a young child knows, like a picture dictionary. Do not retell the story and do not add praise. example is one short new sentence using the word, set in everyday life. Plain text, no markdown.
Answer as JSON: {"meaning": "...", "example": "..."}`;
}

export function questionPrompt(page: string, level: Level): string {
  return `You help a ${LEVELS[level].ages} year old child check they understood a story page.
Page: "${page}"
Write ONE short question (at most 10 words) whose answer is written on the page. Then list 1 to 4 answerWords: single words from the page, any of which shows the child understood. hint is a short clue (at most 10 words) that does not give the answer away.
Answer as JSON.`;
}

/** Gemini Nano decides only when the child used their own words. Strict on purpose. */
export function answerPrompt(page: string, question: string, keywords: string[], answer: string, hint: string): string {
  return `A young child read this story page: "${page}"
Question: "${question}"
Expected answer: ${keywords.map((k) => `"${k}"`).join(' or ')}
The child said: "${answer}"
ok is true ONLY if the child's answer means the same thing as the expected answer: the same thing in other words, or a close synonym. A different thing, a guess, or something from another part of the page is NOT ok. Speech-to-text can misspell words, so ignore spelling.
Examples: expected "yellow", child "blue" -> false. Expected "kite", child "a toy that flies" -> true. Expected "bus stop", child "where buses wait" -> true. Expected "five", child "many" -> false.
feedback: ONE short warm sentence (at most 12 words) to say to the child. If ok is false, do not say they are right and do not give the answer; give a gentle clue like: ${hint || 'look at the page again'}.
Plain text, no markdown. Answer as JSON.`;
}

/** The verdict is already decided by rules; Gemini Nano only writes the kind words. */
export function feedbackPrompt(question: string, answer: string, ok: boolean, hint: string): string {
  return `A young child answered a question about a story they are reading.
Question: "${question}"
The child said: "${answer}"
The answer is ${ok ? 'CORRECT' : 'NOT correct'}.
Write feedback: ONE short warm sentence (at most 12 words) to say to the child. ${
    ok ? 'Praise them simply.' : `Do NOT say they are right and do NOT give the answer. Encourage them to look again, with a gentle clue like: ${hint || 'look at the page again'}.`
  }
Plain text, no markdown. Answer as JSON.`;
}

export const MISCUE_SCHEMA = {
  type: 'object',
  properties: {
    meaning: { type: 'boolean' },
    structure: { type: 'boolean' },
  },
  required: ['meaning', 'structure'],
} as const;

/** Running-record miscue analysis for one substitution. On device only. */
export function miscuePrompt(sentence: string, word: string, said: string): string {
  return `A young child reading aloud said "${said}" instead of the printed word "${word}" in this sentence: "${sentence}"
This is running-record miscue analysis for a teacher.
Be strict, like an experienced reading teacher.
meaning: true ONLY if the sentence still means nearly the same with "${said}" in place of "${word}" (e.g. "house" for "home", "dad" for "father"). An unrelated word is false even if the sentence is grammatical.
structure: true if "${said}" is the same kind of word and still sounds grammatically right in that place (e.g. a naming word for a naming word).
Examples: "home" printed, "house" said: meaning true, structure true. "small lantern", "green lantern": meaning false (a different idea), structure true. "was dark", "was stuck": meaning false, structure true. "the street", "the ran": meaning false, structure false.
Plain text, no markdown. Answer as JSON.`;
}

export function storyPrompt(req: StoryRequest, short: boolean): string {
  const lv = LEVELS[req.level];
  const pages = short ? 3 : lv.pages;
  return `Write an original, warm picture-book story for a ${lv.ages} year old child in Nigeria who is learning to read.
Hero: ${req.hero === HERO ? `a child written exactly as ${HERO} (keep ${HERO} as it is; it will be replaced by the child's name)` : req.hero}.
Friend or animal in the story: ${req.friend || 'a friend'}. Place: ${req.place}. Theme: ${req.theme || 'kindness'}.
Reading level: ${lv.hint}. Exactly ${pages} pages, at most ${lv.maxWordsPerPage} words per page.${
    req.practice?.length ? `\nThis is a practice book. Use each of these words at least twice, spread across the pages, spelled exactly like this: ${req.practice.join(', ')}. Make the story make sense with them, and put them in the questions' answerWords when they fit.` : ''
  }
Use everyday Nigerian life (food, transport, weather, family, school) naturally, in standard English the child can sound out. No scary, sad or violent events. A happy, satisfying ending.
For each page give: text; place and time for the picture; up to 3 props from this list only: ${PROPS.join(', ')}; one short question whose answer is on that page; answerWords (1 to 4 words from the page that show the child understood).
glossary: up to 5 harder words from the story, each with a meaning of at most 10 simple words.
Answer as JSON.`;
}

export function picturePrompt(text: string, place: string, time: string): string {
  return `Children's picture-book illustration, warm flat shapes, soft paper texture, bright friendly colours, Nigerian setting (${place}, ${time}). Scene: ${text.replace(/\{\{HERO\}\}/g, 'a child')} No text or letters in the picture. Friendly, simple, uncluttered, wide format.`;
}

/** Gemini text-to-speech: the style goes in the prompt, the words are the book's. */
export function narrationPrompt(text: string, accent: Accent = 'neutral'): string {
  return `${accentLine(accent)} Read like a kind primary school teacher reading to a class of six-year-olds: slowly, clearly and warmly, with a short pause at each full stop. Say only these words:\n\n${text}`;
}
