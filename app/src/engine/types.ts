import type { Accent } from '../core/accent';
import type { AnswerCheck } from '../core/answer';
import type { Job } from '../core/policy';
import type { Level, Question, StoryRequest } from '../core/story';
import type { Strictness } from '../core/text';

/** Where a piece of work actually happened. AI paths come straight from `response.inferenceSource`. */
export type Where = 'on_device' | 'in_cloud' | 'code_on_device' | 'built_in';

export interface Ran<T> {
  job: Job;
  data: T;
  where: Where;
  ms: number;
  /** what was sent to the cloud, if anything (shown in the log) */
  sent?: string;
}

export type DeviceStatus = 'available' | 'downloadable' | 'downloading' | 'unavailable';

export interface WordHelp {
  meaning: string;
  example: string;
}

export interface Settings {
  strictness: Strictness;
  imagesEnabled: boolean;
  cloudModel: string;
  imageModel: string;
  maxPages: number;
  /** Gemini text-to-speech for "Hear it" */
  readAloud: boolean;
  ttsModel: string;
  ttsVoice: string;
}

export const DEFAULT_SETTINGS: Settings = {
  strictness: 'normal',
  imagesEnabled: true,
  cloudModel: 'gemini-3.5-flash-lite',
  imageModel: 'gemini-2.5-flash-image',
  maxPages: 6,
  readAloud: true,
  ttsModel: 'gemini-3.1-flash-tts-preview',
  ttsVoice: 'Sulafat',
};

export interface Engine {
  kind: 'firebase' | 'demo';
  /** Chrome's built-in Gemini Nano (Prompt API). */
  deviceStatus(): Promise<DeviceStatus>;
  /** Must be called from a user gesture. Downloads Gemini Nano if needed. */
  prepareDevice(onProgress: (p: number) => void): Promise<void>;
  /** PREFER_ON_DEVICE */
  explainWord(word: string, sentence: string, level: Level): Promise<Ran<WordHelp>>;
  /** PREFER_ON_DEVICE */
  makeQuestion(page: string, level: Level): Promise<Ran<Question>>;
  /** ONLY_ON_DEVICE, else code on the device. Never the cloud. */
  checkAnswer(page: string, q: Question, answer: string): Promise<Ran<AnswerCheck>>;
  /** ONLY_ON_DEVICE: is a child's substitution still meaningful / grammatical? null when Nano isn't ready. */
  analyseMiscue(sentence: string, word: string, said: string): Promise<Ran<{ meaning: boolean; structure: boolean } | null>>;
  /** PREFER_IN_CLOUD with an on-device fallback. `req.hero` must already be masked. */
  writeStory(req: StoryRequest, short: boolean): Promise<Ran<unknown>>;
  /** ONLY_IN_CLOUD. Resolves to null when pictures are off or unavailable. */
  drawPicture(prompt: string): Promise<Ran<string | null>>;
  /** ONLY_IN_CLOUD Gemini text-to-speech. Book text only. Resolves with null data when read-aloud is off. */
  narrate?(text: string, accent?: Accent): Promise<Ran<{ audio: string; mime: string } | null>>;
  settings(): Promise<Settings>;
  /**
   * Benchmark only: ask one model to judge an answer with the strict prompt.
   * Used on made-up answers (src/bench), never on a child's answer.
   */
  judgeForBench?(page: string, q: Question, answer: string, where: 'device' | 'cloud'): Promise<boolean>;
}
