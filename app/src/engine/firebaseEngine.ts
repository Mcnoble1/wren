/**
 * Real engine: Firebase AI Logic hybrid inference (Web SDK, `firebase/ai`).
 *
 * One model per job, each with the inference mode from core/policy.ts:
 *   wordModel      PREFER_ON_DEVICE   explain a word         (cloud if no Nano)
 *   questionModel  PREFER_ON_DEVICE   question for a page    (cloud if no Nano)
 *   answerModel    ONLY_ON_DEVICE     check a child's answer (code if no Nano; never cloud)
 *   storyModel     PREFER_IN_CLOUD    write a story          (Nano if the cloud call fails)
 *   imageModel     cloud image model  draw a page           (skipped offline / if disabled)
 * Where each answer really came from is read from `response.inferenceSource`.
 */
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  InferenceSource,
  ResponseModality,
  type GenerativeModel,
  type OnDeviceParams,
} from 'firebase/ai';
import { fetchAndActivate, getBoolean, getNumber, getRemoteConfig, getString } from 'firebase/remote-config';
import { ANSWER_SCHEMA, checkByKeywords, FEEDBACK_SCHEMA, judgeAnswer, tidyFeedback, tidyText } from '../core/answer';
import { answerPrompt, feedbackPrompt, MISCUE_SCHEMA, miscuePrompt, QUESTION_SCHEMA, narrationPrompt, questionPrompt, storyPrompt, WORD_SCHEMA, wordPrompt } from '../core/prompts';
import { STORY_SCHEMA, type Question } from '../core/story';
import { speechWords, type Strictness } from '../core/text';
import type { FirebaseEnv } from './config';
import { DEFAULT_SETTINGS, type DeviceStatus, type Engine, type Settings, type Where } from './types';

declare global {
  // Chrome built-in AI (Prompt API) global
  // eslint-disable-next-line no-var
  var LanguageModel: { availability(opts?: unknown): Promise<string> } | undefined;
  // eslint-disable-next-line no-var
  var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined;
}

const LANG = {
  expectedInputs: [{ type: 'text' as const, languages: ['en'] }],
  expectedOutputs: [{ type: 'text' as const, languages: ['en'] }],
};
const onDevice = (schema: object, temperature = 0.4): OnDeviceParams => ({
  createOptions: { ...LANG, temperature, topK: 3 } as OnDeviceParams['createOptions'],
  promptOptions: { responseConstraint: schema as Record<string, unknown> },
});

function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  return JSON.parse(t);
}

export async function createFirebaseEngine(env: FirebaseEnv): Promise<Engine> {
  const app = initializeApp({
    apiKey: env.apiKey,
    authDomain: env.authDomain,
    projectId: env.projectId,
    storageBucket: env.storageBucket,
    messagingSenderId: env.messagingSenderId,
    appId: env.appId,
  });

  // App Check is required by Firebase AI Logic.
  if (env.appCheckDebug) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true;
  if (env.recaptchaSiteKey) {
    initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(env.recaptchaSiteKey), isTokenAutoRefreshEnabled: true });
  } else {
    console.warn('[wren] No VITE_RECAPTCHA_ENTERPRISE_SITE_KEY: App Check is not initialised, so AI Logic calls will be rejected if enforcement is on.');
  }

  // Remote Config: tune the product without a redeploy.
  const rc = getRemoteConfig(app);
  rc.settings.minimumFetchIntervalMillis = 30 * 60 * 1000;
  rc.defaultConfig = {
    match_strictness: DEFAULT_SETTINGS.strictness,
    images_enabled: DEFAULT_SETTINGS.imagesEnabled,
    cloud_model: env.cloudModel ?? DEFAULT_SETTINGS.cloudModel,
    image_model: env.imageModel ?? DEFAULT_SETTINGS.imageModel,
    max_pages: DEFAULT_SETTINGS.maxPages,
    read_aloud: DEFAULT_SETTINGS.readAloud,
    tts_model: DEFAULT_SETTINGS.ttsModel,
    tts_voice: DEFAULT_SETTINGS.ttsVoice,
  };
  const rcReady = fetchAndActivate(rc).catch((e) => {
    console.info('[wren] Remote Config fetch failed, using defaults', e);
    return false;
  });
  await Promise.race([rcReady, new Promise((r) => setTimeout(r, 1500))]);

  const settings = (): Settings => {
    const s = getString(rc, 'match_strictness');
    return {
      strictness: (['gentle', 'normal', 'strict'].includes(s) ? s : 'normal') as Strictness,
      imagesEnabled: getBoolean(rc, 'images_enabled'),
      cloudModel: getString(rc, 'cloud_model') || DEFAULT_SETTINGS.cloudModel,
      imageModel: getString(rc, 'image_model') || DEFAULT_SETTINGS.imageModel,
      maxPages: getNumber(rc, 'max_pages') || DEFAULT_SETTINGS.maxPages,
      readAloud: getBoolean(rc, 'read_aloud'),
      ttsModel: getString(rc, 'tts_model') || DEFAULT_SETTINGS.ttsModel,
      ttsVoice: getString(rc, 'tts_voice') || DEFAULT_SETTINGS.ttsVoice,
    };
  };
  const cfg = settings();
  const ai = getAI(app, { backend: new GoogleAIBackend() });

  const cloudJson = (schema: object, temperature: number) => ({
    model: cfg.cloudModel,
    generationConfig: { temperature, responseMimeType: 'application/json', responseJsonSchema: schema as Record<string, unknown> },
  });

  const wordModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: onDevice(WORD_SCHEMA, 0.3),
    inCloudParams: cloudJson(WORD_SCHEMA, 0.3),
  });
  const cloudWordModel = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: cloudJson(WORD_SCHEMA, 0.3) });
  const questionModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_ON_DEVICE,
    onDeviceParams: onDevice(QUESTION_SCHEMA, 0.3),
    inCloudParams: cloudJson(QUESTION_SCHEMA, 0.3),
  });
  const answerModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: onDevice(ANSWER_SCHEMA, 0.2),
  });
  const feedbackModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: onDevice(FEEDBACK_SCHEMA, 0.5),
  });
  const miscueModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: onDevice(MISCUE_SCHEMA, 0.2),
  });
  // Benchmark only (made-up answers): the same strict judge prompt, in the cloud.
  const cloudJudgeModel = getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_IN_CLOUD,
    inCloudParams: cloudJson(ANSWER_SCHEMA, 0.2),
  });
  const storyModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_IN_CLOUD,
    onDeviceParams: onDevice(STORY_SCHEMA, 0.8),
    inCloudParams: cloudJson(STORY_SCHEMA, 0.9),
  });
  const imageModel = getGenerativeModel(ai, {
    model: cfg.imageModel,
    generationConfig: { responseModalities: [ResponseModality.TEXT, ResponseModality.IMAGE] },
  });

  const ttsModel = getGenerativeModel(ai, {
    model: cfg.ttsModel,
    generationConfig: {
      responseModalities: [ResponseModality.AUDIO],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: cfg.ttsVoice } } },
    },
  });

  async function runJson(model: GenerativeModel, prompt: string): Promise<{ data: unknown; where: Where; ms: number }> {
    const t0 = performance.now();
    const res = (await model.generateContent(prompt)).response;
    return {
      data: parseJson(res.text()),
      where: res.inferenceSource === InferenceSource.ON_DEVICE ? 'on_device' : 'in_cloud',
      ms: Math.round(performance.now() - t0),
    };
  }

  async function deviceStatus(): Promise<DeviceStatus> {
    if (typeof globalThis.LanguageModel === 'undefined') return 'unavailable';
    try {
      const a = await globalThis.LanguageModel.availability(LANG);
      return a === 'available' || a === 'downloadable' || a === 'downloading' ? a : 'unavailable';
    } catch {
      return 'unavailable';
    }
  }

  return {
    kind: 'firebase',
    deviceStatus,
    async prepareDevice(onProgress) {
      await answerModel.initializeDeviceModel(onProgress);
    },

    async explainWord(word, sentence, level) {
      const prompt = wordPrompt(word, sentence, level);
      let r: Awaited<ReturnType<typeof runJson>>;
      try {
        r = await runJson(wordModel, prompt);
      } catch (first) {
        // Nano sometimes fails one call (busy, or broken JSON): try once more,
        // then the cloud. A word from a book is not private, so that's allowed.
        try {
          r = await runJson(wordModel, prompt);
        } catch {
          if (!navigator.onLine) throw first;
          r = await runJson(cloudWordModel, prompt);
        }
      }
      const d = r.data as { meaning?: unknown; example?: unknown };
      return {
        job: 'wordHelp',
        where: r.where,
        ms: r.ms,
        sent: r.where === 'in_cloud' ? `"${word}" in "${sentence}"` : undefined,
        data: { meaning: tidyText(String(d.meaning ?? '')).slice(0, 160), example: tidyText(String(d.example ?? '')).slice(0, 160) },
      };
    },

    async makeQuestion(page, level) {
      const r = await runJson(questionModel, questionPrompt(page, level));
      const d = r.data as { question?: unknown; answerWords?: unknown; hint?: unknown };
      const keywords = (Array.isArray(d.answerWords) ? d.answerWords : []).flatMap((w) => speechWords(String(w))).slice(0, 6);
      const q = String(d.question ?? '').trim();
      if (!q || keywords.length === 0) throw new Error('No usable question');
      const out: Question = { q: q.endsWith('?') ? q : q + '?', keywords, hint: String(d.hint ?? '').slice(0, 100) };
      return { job: 'question', where: r.where, ms: r.ms, data: out, sent: r.where === 'in_cloud' ? 'the page text' : undefined };
    },

    async checkAnswer(page, q, answer) {
      // Rules decide when they can; Gemini Nano judges only answers in the child's own words
      // and writes the kind sentence. ONLY_ON_DEVICE: the SDK never falls back to the cloud.
      const verdict = judgeAnswer(answer, q.keywords, page, q.q);
      if ((await deviceStatus()) === 'available') {
        try {
          if (verdict === 'unsure') {
            const r = await runJson(answerModel, answerPrompt(page, q.q, q.keywords, answer, q.hint));
            const d = r.data as { ok?: unknown; feedback?: unknown };
            const ok = d.ok === true;
            return { job: 'checkAnswer', where: 'on_device', ms: r.ms, data: { ok, feedback: tidyFeedback(d.feedback, ok, q.hint) } };
          }
          const ok = verdict === 'right';
          const r = await runJson(feedbackModel, feedbackPrompt(q.q, answer, ok, q.hint));
          const d = r.data as { feedback?: unknown };
          return { job: 'checkAnswer', where: 'on_device', ms: r.ms, data: { ok, feedback: tidyFeedback(d.feedback, ok, q.hint) } };
        } catch (e) {
          console.info('[wren] on-device answer check failed, using the rules only', e);
        }
      }
      return { job: 'checkAnswer', where: 'code_on_device', ms: 0, data: checkByKeywords(answer, q.keywords, q.hint, page, q.q) };
    },

    async analyseMiscue(sentence, word, said) {
      // The child's own words: ONLY_ON_DEVICE, never the cloud.
      if ((await deviceStatus()) !== 'available') return { job: 'analyseErrors', where: 'code_on_device', ms: 0, data: null };
      const r = await runJson(miscueModel, miscuePrompt(sentence, word, said));
      const d = r.data as { meaning?: unknown; structure?: unknown };
      return { job: 'analyseErrors', where: 'on_device', ms: r.ms, data: { meaning: d.meaning === true, structure: d.structure === true } };
    },

    async writeStory(req, short) {
      const r = await runJson(storyModel, storyPrompt(req, short));
      return { job: 'writeStory', where: r.where, ms: r.ms, data: r.data, sent: r.where === 'in_cloud' ? `level ${req.level}, ${req.place}, "${req.theme}", friend "${req.friend}", hero ${req.hero}${req.practice?.length ? `, practice words: ${req.practice.join(' ')}` : ''}` : undefined };
    },

    async drawPicture(prompt) {
      const t0 = performance.now();
      if (!settings().imagesEnabled || !navigator.onLine) return { job: 'drawPicture', where: 'built_in', ms: 0, data: null };
      const res = (await imageModel.generateContent(prompt)).response;
      const part = res.inlineDataParts()?.[0]?.inlineData;
      return {
        job: 'drawPicture',
        where: part ? 'in_cloud' : 'built_in',
        ms: Math.round(performance.now() - t0),
        data: part ? `data:${part.mimeType};base64,${part.data}` : null,
        sent: 'a scene description (no names)',
      };
    },

    async narrate(text, accent) {
      if (!settings().readAloud) return { job: 'narrate', where: 'built_in', ms: 0, data: null };
      const t0 = performance.now();
      const res = (await ttsModel.generateContent(narrationPrompt(text, accent))).response;
      const part = res.inlineDataParts()?.[0]?.inlineData;
      return {
        job: 'narrate',
        where: part ? 'in_cloud' : 'built_in',
        ms: Math.round(performance.now() - t0),
        data: part ? { audio: part.data, mime: part.mimeType } : null,
        sent: 'the page text',
      };
    },

    async judgeForBench(page, q, answer, where) {
      const r = await runJson(where === 'device' ? answerModel : cloudJudgeModel, answerPrompt(page, q.q, q.keywords, answer, q.hint));
      return (r.data as { ok?: unknown }).ok === true;
    },

    async settings() {
      await rcReady;
      return settings();
    },
  };
}
