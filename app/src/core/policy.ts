/**
 * Where each job runs, and why. This table is the product's hybrid design:
 * the UI renders it ("How Wren works"), the engines follow it, and the
 * tests pin it so a refactor can't quietly send a child's words to the cloud.
 */

export type Job = 'follow' | 'wordHelp' | 'question' | 'checkAnswer' | 'analyseErrors' | 'writeStory' | 'drawPicture' | 'narrate';

/** Firebase AI Logic inference modes we use, plus non-AI paths. */
export type Route =
  | 'PREFER_ON_DEVICE'
  | 'ONLY_ON_DEVICE'
  | 'PREFER_IN_CLOUD'
  | 'ONLY_IN_CLOUD'
  | 'SPEECH_ON_DEVICE'
  | 'RULES_ON_DEVICE';

export interface JobPolicy {
  job: Job;
  label: string;
  /** what data the job touches */
  data: string;
  /** contains the child's own voice or words */
  childData: boolean;
  route: Route;
  /** what happens when the preferred place is not available */
  fallback: string;
  why: string;
}

export const POLICY: Record<Job, JobPolicy> = {
  follow: {
    job: 'follow',
    label: 'Follow the reading',
    data: "the child's voice",
    childData: true,
    route: 'SPEECH_ON_DEVICE',
    fallback: "The browser's speech service only if a parent or school allows it; otherwise the practice reader",
    why: 'Has to keep up with a child in under a second, many times a minute, and a voice is personal.',
  },
  wordHelp: {
    job: 'wordHelp',
    label: 'Explain a word',
    data: 'one word from the book',
    childData: false,
    route: 'PREFER_ON_DEVICE',
    fallback: 'Gemini in the cloud when this device has no Gemini Nano; the book glossary when offline',
    why: 'A child taps many words. On the device each answer is instant, free and works with no internet.',
  },
  question: {
    job: 'question',
    label: 'Ask about the page',
    data: 'the page text',
    childData: false,
    route: 'PREFER_ON_DEVICE',
    fallback: 'Built-in stories come with questions; Gemini in the cloud if there is no Nano',
    why: 'One question per page, every page: small, frequent, and fine for a small model.',
  },
  checkAnswer: {
    job: 'checkAnswer',
    label: "Check the child's answer",
    data: "the child's spoken answer",
    childData: true,
    route: 'ONLY_ON_DEVICE',
    fallback: 'A keyword check in code on the device. Never the cloud.',
    why: "Children's words never leave the device.",
  },
  analyseErrors: {
    job: 'analyseErrors',
    label: 'Analyse reading errors',
    data: 'what the child said instead of a printed word',
    childData: true,
    route: 'ONLY_ON_DEVICE',
    fallback: 'The "looks similar" check runs in code; meaning and grammar are left blank. Never the cloud.',
    why: "Teachers judge each mistake by meaning, grammar and look. These are the child's own words, so Nano does it on the device.",
  },
  writeStory: {
    job: 'writeStory',
    label: 'Write a new story',
    data: 'level, place, theme (the name is replaced by {{HERO}})',
    childData: false,
    route: 'PREFER_IN_CLOUD',
    fallback: 'Gemini Nano writes a shorter story when there is no internet',
    why: 'A good levelled story is a big, occasional job: worth the cloud. Offline, the small model still delivers.',
  },
  drawPicture: {
    job: 'drawPicture',
    label: 'Draw the pictures',
    data: 'a scene description with no names',
    childData: false,
    route: 'ONLY_IN_CLOUD',
    fallback: 'Built-in drawings made from the same scene description',
    why: 'Gemini Nano cannot draw. Pictures are optional, so offline the book still works.',
  },
  narrate: {
    job: 'narrate',
    label: 'Read the page aloud',
    data: 'the printed page of a book (never a book with a child\'s name in it)',
    childData: false,
    route: 'ONLY_IN_CLOUD',
    fallback: "Saved audio plays offline; otherwise the device's own voice",
    why: 'A natural voice is a cloud job (Gemini text-to-speech). Each page is saved on the device after the first time.',
  },
};

export const JOBS: Job[] = ['follow', 'wordHelp', 'question', 'checkAnswer', 'analyseErrors', 'writeStory', 'drawPicture', 'narrate'];

/** True if this route is allowed to send data off the device at all. */
export function mayUseCloud(job: Job): boolean {
  const r = POLICY[job].route;
  return r === 'PREFER_ON_DEVICE' || r === 'PREFER_IN_CLOUD' || r === 'ONLY_IN_CLOUD';
}

export function routeLabel(r: Route): string {
  switch (r) {
    case 'PREFER_ON_DEVICE':
      return 'On device first';
    case 'ONLY_ON_DEVICE':
      return 'On device only';
    case 'PREFER_IN_CLOUD':
      return 'Cloud first';
    case 'ONLY_IN_CLOUD':
      return 'Cloud only';
    case 'SPEECH_ON_DEVICE':
      return 'On-device speech';
    case 'RULES_ON_DEVICE':
      return 'Code on device';
  }
}
