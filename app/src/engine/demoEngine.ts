/**
 * Demo engine: used automatically when no Firebase config is present.
 * Simulates Gemini Nano and the cloud with realistic latency and the same
 * contracts, and obeys the same routing policy, so judges can explore every
 * path (Nano on/off, online/offline) with no setup.
 */
import { checkByKeywords } from '../core/answer';
import { HERO, LEVELS, type Place, type Question, type StoryRequest } from '../core/story';
import { normWord } from '../core/text';
import { DEFAULT_SETTINGS, type DeviceStatus, type Engine, type WordHelp } from './types';

export interface DemoKnobs {
  nano: boolean;
  online: boolean;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const jitter = (base: number) => base + Math.round(Math.random() * base * 0.5);

const WORDS: Record<string, WordHelp> = {
  busy: { meaning: 'full of people and cars moving about', example: 'The market is busy on Saturday.' },
  shouts: { meaning: 'says something very loudly', example: 'Mama shouts, "Come and eat!"' },
  enter: { meaning: 'go inside', example: 'Enter the class quietly.' },
  counts: { meaning: 'says numbers in order, one, two, three', example: 'Bisi counts her sweets.' },
  smiles: { meaning: 'makes a happy face', example: 'Baby smiles at Papa.' },
  strong: { meaning: 'has a lot of power', example: 'The wind is strong today.' },
  wisdom: { meaning: 'knowing what is good and right to do', example: 'Grandpa shares his wisdom with us.' },
  humming: { meaning: 'making a low, steady sound', example: 'The fan is humming in the room.' },
  enormous: { meaning: 'very, very big', example: 'The elephant is enormous.' },
  narrow: { meaning: 'thin, not wide', example: 'The path to the farm is narrow.' },
  gently: { meaning: 'in a soft and kind way', example: 'Hold the baby chick gently.' },
  beautiful: { meaning: 'very nice to look at', example: 'Her gele is beautiful.' },
  lowered: { meaning: 'moved something down slowly', example: 'He lowered the bucket into the well.' },
};

const STOP = new Set(['the', 'and', 'a', 'an', 'to', 'of', 'in', 'is', 'it', 'was', 'he', 'she', 'his', 'her', 'with', 'on', 'at', 'for', 'they', 'said']);

const SETTINGS_BY_PLACE: Record<Place, { where: string; props: string[]; thing: string; fix: string }> = {
  market: { where: 'the busy market', props: ['stall', 'sun'], thing: 'a basket of tomatoes fell over', fix: 'picked up every tomato' },
  school: { where: 'school', props: ['book', 'bag'], thing: 'a new pupil sat alone', fix: 'shared a seat and a pencil' },
  home: { where: 'home', props: ['house', 'pot'], thing: 'the soup pot was too heavy for Mama', fix: 'carried it together' },
  road: { where: 'the bus stop', props: ['bus', 'sun'], thing: 'a little boy lost his slipper', fix: 'found it under the bench' },
  farm: { where: "Grandpa's farm", props: ['tree', 'hen'], thing: 'the hens ran out of the pen', fix: 'counted them all back in' },
  beach: { where: 'the beach', props: ['palm', 'boat'], thing: 'the sandcastle was washed away', fix: 'built a bigger one' },
  compound: { where: 'the compound', props: ['house', 'tree'], thing: 'the ball went over the wall', fix: 'asked the neighbour nicely' },
  city: { where: 'the city', props: ['bus', 'house'], thing: 'the light went off in the shop', fix: 'lit a lantern for everyone' },
};

/** A believable story from templates, in the same JSON shape the models return. */
export function templateStory(req: StoryRequest, pages: number): unknown {
  const s = SETTINGS_BY_PLACE[req.place];
  const h = req.hero;
  const f = req.friend || 'a friend';
  const all = [
    { text: `${h} went to ${s.where} with ${f}.`, q: `Where did ${h} go?`, a: s.where.split(' ').slice(-1) },
    { text: `The sun was hot and everyone was busy.`, q: 'Was the sun hot or cold?', a: ['hot'] },
    { text: `Then ${s.thing}. Oh dear!`, q: 'What happened?', a: s.thing.split(' ').filter((w) => w.length > 3).slice(0, 3) },
    { text: `${h} and ${f} ${s.fix}.`, q: `What did ${h} and ${f} do?`, a: s.fix.split(' ').filter((w) => w.length > 3).slice(0, 3) },
    { text: `"Thank you!" everyone said. ${h} felt warm inside. That is ${req.theme || 'kindness'}.`, q: `How did ${h} feel?`, a: ['warm', 'happy'] },
    { text: `On the way home, ${h} smiled all the way.`, q: `What did ${h} do on the way home?`, a: ['smiled', 'smile'] },
  ];
  const picked = pages >= all.length ? all : [all[0], ...all.slice(2, 1 + pages - 1), all[4]].slice(0, pages);
  return {
    title: `${h} and ${f.replace(/^(a|an|the) /i, 'the ')}`,
    pages: picked.map((p, k) => ({
      text: p.text,
      place: req.place,
      time: k === picked.length - 1 ? 'evening' : 'day',
      props: s.props,
      question: p.q,
      answerWords: p.a,
    })),
    glossary: [{ word: 'busy', meaning: WORDS.busy.meaning }],
  };
}

export function createDemoEngine(knobs: () => DemoKnobs): Engine {
  const device = (): DeviceStatus => (knobs().nano ? 'available' : 'unavailable');
  const noRoute = () => new Error('No Gemini Nano on this computer and no internet.');

  return {
    kind: 'demo',
    async deviceStatus() {
      return device();
    },
    async prepareDevice(onProgress) {
      for (let p = 0; p <= 1; p += 0.25) {
        onProgress(p);
        await sleep(200);
      }
    },

    async explainWord(word, sentence, level) {
      void level;
      const { nano, online } = knobs();
      if (!nano && !online) throw noRoute();
      const ms = jitter(nano ? 450 : 1300);
      await sleep(ms);
      const w = normWord(word);
      const data = WORDS[w] ?? { meaning: `a word that tells you more about the story`, example: sentence };
      return { job: 'wordHelp', where: nano ? 'on_device' : 'in_cloud', ms, data, sent: nano ? undefined : `"${word}" in "${sentence}"` };
    },

    async makeQuestion(page) {
      const { nano, online } = knobs();
      if (!nano && !online) throw noRoute();
      const ms = jitter(nano ? 700 : 1500);
      await sleep(ms);
      const words = page.split(/\s+/).map(normWord).filter((w) => w.length > 3 && !STOP.has(w));
      const key = words[words.length - 1] ?? 'page';
      const q: Question = { q: `Can you find the word "${key}" on this page?`, keywords: [key], hint: 'Look near the end.' };
      return { job: 'question', where: nano ? 'on_device' : 'in_cloud', ms, data: q };
    },

    async checkAnswer(page, q, answer) {
      const nano = knobs().nano;
      const ms = nano ? jitter(500) : 1;
      await sleep(ms);
      const r = checkByKeywords(answer, q.keywords, q.hint, page, q.q);
      return { job: 'checkAnswer', where: nano ? 'on_device' : 'code_on_device', ms, data: r };
    },

    async analyseMiscue(_sentence, word, said) {
      const nano = knobs().nano;
      if (!nano) return { job: 'analyseErrors', where: 'code_on_device', ms: 0, data: null };
      const ms = jitter(400);
      await sleep(ms);
      // Simulated: a same-length word is treated as "fits the sentence".
      const fits = Math.abs(word.length - said.length) <= 1;
      return { job: 'analyseErrors', where: 'on_device', ms, data: { meaning: fits, structure: fits } };
    },

    async writeStory(req, short) {
      const { nano, online } = knobs();
      if (!online && !nano) throw noRoute();
      const inCloud = online; // PREFER_IN_CLOUD
      const ms = jitter(inCloud ? 3500 : 6000);
      await sleep(ms);
      const pages = inCloud && !short ? LEVELS[req.level].pages : 3;
      return {
        job: 'writeStory',
        where: inCloud ? 'in_cloud' : 'on_device',
        ms,
        data: templateStory(req, pages),
        sent: inCloud ? `level ${req.level}, ${req.place}, "${req.theme}", friend "${req.friend}", hero ${HERO}` : undefined,
      };
    },

    async drawPicture() {
      // The demo has no image model; the built-in drawings are used.
      return { job: 'drawPicture', where: 'built_in', ms: 0, data: null };
    },

    async settings() {
      return { ...DEFAULT_SETTINGS, imagesEnabled: false };
    },
  };
}
