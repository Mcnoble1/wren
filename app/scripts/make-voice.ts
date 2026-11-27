/**
 * Record the Gemini voice for every built-in book, in every accent, into public/voice.
 *
 *   echo 'GEMINI_API_KEY=...' > .env.voice.local      (gitignored; never commit it)
 *   npx tsx scripts/make-voice.ts [NG GB ...]
 *
 * Resumable: lines already recorded are skipped. Uses the same model, voice and
 * instructions as the live app, so a recorded line sounds like a live one.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { ACCENTS, voiceId, type Accent } from '../src/core/accent';
import { stockLines } from '../src/core/answer';
import { narrationPrompt } from '../src/core/prompts';
import { DEFAULT_SETTINGS } from '../src/engine/types';
import { BUILT_IN } from '../src/data/stories';

const env = readFileSync(new URL('../.env.voice.local', import.meta.url), 'utf8');
const KEY = /GEMINI_API_KEY=(\S+)/.exec(env)?.[1];
if (!KEY) throw new Error('Put GEMINI_API_KEY=... in app/.env.voice.local');

const OUT = new URL('../public/voice/', import.meta.url).pathname;
const accents = (process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(ACCENTS)) as Accent[];

const lines = new Set<string>();
const hints: string[] = [];
for (const s of BUILT_IN) {
  if (s.hero) continue;
  for (const p of s.pages) {
    lines.add(p.text);
    if (p.question) {
      lines.add(p.question.q);
      if (p.question.hint) hints.push(p.question.hint);
    }
  }
}
for (const l of stockLines(hints)) lines.add(l);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function tts(text: string, accent: Accent): Promise<{ pcm: Buffer; rate: number }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${DEFAULT_SETTINGS.ttsModel}:generateContent`;
  const body = {
    contents: [{ role: 'user', parts: [{ text: narrationPrompt(text, accent) }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: DEFAULT_SETTINGS.ttsVoice } } },
    },
  };
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY! }, body: JSON.stringify(body) });
    if (r.ok) {
      const j = (await r.json()) as { candidates?: { content?: { parts?: { inlineData?: { data: string; mimeType: string } }[] } }[] };
      const d = j.candidates?.[0]?.content?.parts?.find((p) => p.inlineData)?.inlineData;
      if (!d) throw new Error('no audio in the response');
      return { pcm: Buffer.from(d.data, 'base64'), rate: Number(/rate=(\d+)/.exec(d.mimeType)?.[1] ?? 24000) };
    }
    const msg = (await r.text()).slice(0, 300);
    if (attempt >= 6 || (r.status !== 429 && r.status < 500)) throw new Error(`${r.status} ${msg}`);
    const wait = Math.min(60000, 4000 * 2 ** attempt);
    console.log(`  ${r.status}, retrying in ${wait / 1000}s`);
    await sleep(wait);
  }
}

const jobs: { accent: Accent; text: string; file: string }[] = [];
for (const a of accents) {
  mkdirSync(OUT + a, { recursive: true });
  for (const text of lines) {
    const file = `${OUT}${a}/${voiceId(a, text)}.mp3`;
    if (!existsSync(file)) jobs.push({ accent: a, text, file });
  }
}
console.log(`${lines.size} lines × ${accents.length} accents; ${jobs.length} to record`);

let done = 0;
let failed = 0;
async function worker() {
  for (let j = jobs.shift(); j; j = jobs.shift()) {
    try {
      const { pcm, rate } = await tts(j.text, j.accent);
      const raw = `${j.file}.pcm`;
      writeFileSync(raw, pcm);
      execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-f', 's16le', '-ar', String(rate), '-ac', '1', '-i', raw, '-b:a', '48k', j.file]);
      rmSync(raw);
      done++;
      if (done % 10 === 0) console.log(`  ${done} recorded`);
    } catch (e) {
      failed++;
      console.error(`  failed [${j.accent}] ${j.text.slice(0, 40)}: ${String(e).slice(0, 200)}`);
    }
  }
}
await Promise.all([worker(), worker(), worker()]);

// The list the app checks before fetching a recording.
const ids = readdirSync(OUT, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .flatMap((d) => readdirSync(OUT + d.name).filter((f) => f.endsWith('.mp3')).map((f) => f.replace('.mp3', '')));
writeFileSync(OUT + 'index.json', JSON.stringify({ ids }));
console.log(`done: ${done} recorded, ${failed} failed, ${ids.length} in public/voice`);
