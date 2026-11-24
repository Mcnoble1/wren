# Wren

**A reading partner for every child, and a running record for every teacher.**

A child reads a book out loud. Wren follows along word by word, helps with hard words and asks about the story. The teacher gets what a reading specialist would write down while listening: accuracy, words correct per minute, which words were missed and what was said instead, whether the child understood, and whether to move them up a level.

In many classrooms one teacher has 40 or more children and can listen to each one read for a few minutes a term. Wren runs on one shared laptop, mostly offline, and keeps children's voices and answers on that laptop.

Built for **#BuildHybridAI 2026** with **Firebase AI Logic** hybrid inference (Web, Chrome).

**Try it: https://wren-b54d0.web.app** (desktop Chrome). Click **See a demo class** to explore six readers with a week of readings, or **Just try it first** to read a book yourself.

## What a teacher gets

- **Class view:** every child's latest reading, banded *easy / just right / too hard* (95%+, 90–94%, under 90%), with a one-click "Move to Level N" when two easy readings in a row show they're ready.
- **Running record** for each reading: the page with missed words struck through, struggled words highlighted, and an optional view of exactly what the microphone heard. Printable.
- **Error analysis:** for each word read wrongly, does what the child said still make sense, still fit the sentence, and look like the printed word (meaning, structure, visual)? Gemini Nano judges meaning and structure on the laptop. The table ends with one line of advice ("Reads for meaning but guesses words. Prompt: does it look right?").
- **Practice words** across the class, and a **practice book**: Gemini writes a new story that uses those words, with no names or voices sent.
- **CSV export** of every reading.

Children see none of this: just books, a bird that listens, and stars.

## Why hybrid

Following a child's reading is many small, quick, private jobs, so they stay on the device. Writing a new book is a big, occasional job with no child data in it, so it goes to the cloud.

| Job | Where it runs | Why |
|---|---|---|
| Follow the reading | Chrome's on-device speech recognition, with the page's words as hints, plus Wren's aligner (code) | Many times a second; a child's voice is personal |
| Explain a word | Gemini Nano (`PREFER_ON_DEVICE`); cloud only when there's no Nano | Instant and free, and works offline |
| Ask about the page | Gemini Nano (`PREFER_ON_DEVICE`) | Small and frequent |
| Check the child's answer | Rules in code first; Gemini Nano (`ONLY_ON_DEVICE`) only when the rules are unsure | **A child's own words never leave the laptop** |
| Error analysis | Gemini Nano (`ONLY_ON_DEVICE`) | Contains what the child said |
| Write a new book | Gemini in the cloud (`PREFER_IN_CLOUD`); offline, Nano writes a shorter one | Quality. The child's name is sent as `{{HERO}}` and put back on the laptop |
| Draw the pictures | Cloud image model; built-in drawings as the fallback | Nano can't draw |

The table lives in [`app/src/core/policy.ts`](app/src/core/policy.ts) and is pinned by tests. Wren reads `inferenceSource` from every response, and **Setup & privacy** keeps a tally of what ran where this session, including "children's words sent to the cloud: 0".

Firebase: **AI Logic** (hybrid inference), **App Check** (reCAPTCHA Enterprise), **Remote Config** (model names, matching strictness, image switch, page limits), **Hosting**.

## How accurate is it?

Full method and numbers: [`eval/RESULTS.md`](eval/RESULTS.md). In short:

- **Checking answers** (102 hand-labelled answers): Wren's rules-then-Nano mix judges 94% correctly and accepts **0%** of wrong answers. Nano alone accepts 11% of wrong answers. Cloud Gemini judges 100% correctly, but would mean sending children's words to the cloud, so Wren doesn't use it.
- **Following the reading** (simulated readers with planted mistakes plus realistic recogniser errors): 83–86% of real mistakes caught at about 89% precision, and 90% of sounded-out words flagged.
- **Accents:** an adult reading correctly scored 87% because the recogniser misheard "the" as "this", "bulb" as "bob", and Nigerian names. With sound-alike words marked *unclear* for the teacher to check, the same reading scores 96%.
- **What didn't work:** we tried letting Gemini Nano listen to the audio. Shown the printed sentence, it said the reader said "bulb" when they had said "bob". So no model overrules a mistake; the teacher decides unclear words.

The in-app check (**Setup & privacy → How accurate is Wren?**) re-runs the answer benchmark against your own Gemini Nano and cloud model.

## Run it

```bash
cd app
npm install
npm run dev      # http://localhost:5173 (demo mode: Gemini simulated; speech, aligner and UI are real)
npm test         # aligner, answer rules, records, story sanitising, privacy policy
npm run bench    # reading-tracker and answer-rules benchmarks → eval/
```

For live Gemini, copy `app/.env.example` to `app/.env.local` and fill in your Firebase web app config and reCAPTCHA Enterprise site key. For local development set `VITE_APPCHECK_DEBUG=true` and register the debug token printed in the console.

**Gemini Nano:** desktop Chrome with the Prompt API available (`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`). Without Nano, Wren still works: answers are checked by rules and word help comes from the cloud.

**On-device listening:** Chrome's on-device speech pack. Click **Install** in the top bar. Without a microphone, choose **Pretend reader**.

## Project layout

```
app/src/core/      aligner, text matching, running records, answer rules, prompts, hybrid policy (no browser APIs, fully tested)
app/src/engine/    Firebase AI Logic engine, demo engine, speech, local storage
app/src/ui/        reader, bookshelf, teacher dashboard, accuracy check
app/src/bench/     benchmarks (simulated readers, labelled answers)
app/src/data/      built-in books, demo class
eval/              benchmark results
```

## Privacy

- Children's names, answers and reading records (no audio is ever saved) are stored only in the browser on that laptop (`localStorage`). There is no account and no server database.
- Speech is recognised on the device unless a grown-up chooses cloud listening.
- The cloud sees only story requests (with the hero's name replaced by `{{HERO}}`) and practice-word lists.

## License

Apache-2.0
