# How accurate is Wren?

Run `npm run bench` in `app/` to reproduce the tracker and rules numbers. The Gemini Nano and cloud rows come from the in-app check: **Teachers & parents → Setup & privacy → How accurate is Wren?**

## 1. Following a child's reading

Each page of the built-in books was read many times by a simulated reader with planted mistakes (skipped words, wrong words, sounding out, self-corrections, re-reading, "um"), and then passed through realistic speech-recogniser errors (homophones, digits, dropped endings, misheard names, split words, and an accent the recogniser wasn't trained on: "this" for "the", "part" for "pot", "bob" for "bulb"). Wren only sees what the recogniser produced. Its word-by-word marks are scored against the known truth.

| Reader | Words | Words marked right | Mistakes caught | Marked mistakes that were real | Correct words marked wrong | Sounded-out words flagged | Page accuracy error | Easy/just right/too hard band matches | Pages followed to the end | Words marked unclear | Real mistakes marked unclear |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Fluent reader, clear audio | 16,680 | 100.0% | — | — | 0.0% | — | 0.0 pts | 100.0% | 100.0% | 0.0% | — |
| Fluent reader, recogniser errors | 16,680 | 99.6% | — | 0.0% | 0.4% | — | 0.5 pts | 97.0% | 100.0% | 0.0% | — |
| Developing reader | 16,680 | 97.9% | 85.9% | 89.3% | 1.0% | 89.8% | 1.7 pts | 88.3% | 99.9% | 0.4% | 5.0% |
| Fluent reader, recogniser drops words | 16,680 | 91.7% | — | 0.0% | 8.3% | — | 8.3 pts | 32.2% | 90.9% | 0.0% | — |
| Struggling reader | 16,680 | 95.4% | 83.3% | 89.6% | 2.1% | 79.8% | 3.5 pts | 88.9% | 99.2% | 0.8% | 4.6% |
| Fluent reader, accent the recogniser mishears | 16,680 | 99.4% | — | 0.0% | 0.6% | — | 0.6 pts | 95.8% | 99.1% | 1.4% | — |

Without the sound-alike check (every word the microphone heard as something else counts as a mistake):

| Reader | Words marked right | Mistakes caught | Correct words marked wrong | Easy/just right/too hard band matches |
|---|---|---|---|---|
| Fluent reader, clear audio | 100.0% | — | 0.0% | 100.0% |
| Fluent reader, recogniser errors | 99.6% | — | 0.4% | 97.0% |
| Developing reader | 98.3% | 90.9% | 1.0% | 91.9% |
| Fluent reader, recogniser drops words | 91.7% | — | 8.3% | 32.2% |
| Struggling reader | 96.2% | 87.9% | 2.1% | 92.1% |
| Fluent reader, accent the recogniser mishears | 98.0% | — | 2.0% | 79.5% |

29 pages × 40 simulated readings per reader type. Seeded, so the numbers are reproducible with `npm run bench`.

What changed because of this benchmark:
- Sounded-out words ("kic… kick") were flagged as struggled only 37% of the time; a fix in the aligner raised that to 90% for developing readers.
- In a real test the recogniser heard "A goat is at school everyday" as "Are Is at the school Everyday" and the tracker got stuck. It now recovers once two heard words in a row agree with the page further ahead, and the "recogniser drops words" row was added to measure it. When the recogniser misses a word the child really read, Wren counts it as missed (8% dropped words → 8% lower accuracy), so a quiet room or a headset matters; Wren never invents words it didn't hear.
- Real readings showed the on-device recogniser struggles with some words and names. Wren now gives the recogniser the page's words as hints (Chrome's contextual biasing): an adult reading *Light Is Back!* correctly went from 75% to 89% accuracy. Names said as something else ("Nne" heard as "nepa") count as read, since recognisers rarely spell names; that costs about half a point of mistakes caught in the benchmark above.

- **Accents.** An adult reading *Light Is Back!* correctly scored 87% with Chrome's on-device recogniser and 82% with Chrome's cloud recogniser. Almost every "error" was the microphone: "the" heard as "this" four times, names heard as "chitty" or "any", "bulb" as "bob", "pot" as "part". Wren now marks a word **unclear** when the recogniser heard something that sounds like it and the reader carried on. Unclear words count as read, and the teacher sees each one (with what was heard) and can tap it to count it as a mistake. The same two real readings now score 96% and 95%. In the benchmark, the accented reader's band goes from 79.5% right to 95.8% right. The cost: about 5% of a struggling reader's real mistakes now show as unclear rather than as errors (mistakes caught: 88% → 83%), which is why the teacher has the final say. We tightened the rule twice to bring that from 20% down to 5%.
- Names that start a sentence ("Chidi sat…") weren't recognised as names. Each book now lists its names.

### We tried letting Gemini Nano listen (and decided not to)

Chrome's Prompt API can give Gemini Nano audio. We recorded a reader saying "every **bob** on the street" and asked Nano two things:

| Question | Nano's answer | Right? |
|---|---|---|
| Write down exactly the words you hear | "Just as the pots broke in this way, every bob on this…" | Heard "bob", but cut off early and also heard "this" for "the" |
| The printed sentence is "…every bulb on the street…". Did the reader say "bulb"? | `{"bulb": true}` | **No.** Shown the page, it agreed with the page |

A judge that agrees with the printed words would hide exactly the mistakes a teacher needs to see, and its transcript was no more reliable than the recogniser's (it also stopped at a pause). So no model overrules a mistake in Wren: code marks the words, and a person decides the unclear ones. (Also, Firebase AI Logic's on-device path accepts images but not audio yet, so this would have needed a separate API.)

## 2. Checking a child's answers

102 hand-labelled answers to the built-in books' questions (made-up answers, not children's data): exact answers, paraphrases ("a toy that flies" for *kite*), misheard words, wrong words taken from the page, wrong colours and numbers, fillers and echoes of the question.

| Method | Judged correctly | Wrong answers accepted | Right answers rejected | Needed a model call | Median time | Where the child's words go |
|---|---|---|---|---|---|---|
| Rules in code only | 86% | 0% | 25% | 0% | <1 ms | stay on the device |
| Gemini Nano alone | 88% | 11% | 13% | 100% | 1.2 s | stay on the device |
| Gemini in the cloud alone | 100% | 0% | 0% | 100% | 1.3 s | **sent to the cloud** |
| **Wren: rules first, Nano when unsure** | **94%** | **0%** | 11% | 28% | **<1 ms** (1.2 s when Nano is asked) | **stay on the device** |

Measured in Chrome with Gemini Nano on an Apple M1 MacBook Pro, Nov 2026. 0 failed calls in every row (cloud calls that hit the free-tier rate limit were retried).

By kind of answer (judged correctly):

| Kind | Rules only | Nano alone | Cloud alone | Wren |
|---|---|---|---|---|
| exact (30) | 100% | 97% | 100% | 100% |
| paraphrase, e.g. "a toy that flies" for *kite* (18) | 22% | 78% | 100% | 67% |
| wrong word from the page (20) | 100% | 85% | 100% | 100% |
| wrong colour or number (6) | 100% | 100% | 100% | 100% |
| wrong (17) | 100% | 100% | 100% | 100% |
| misheard, e.g. "yelow", "5" (5) | 100% | 60% | 100% | 100% |
| filler or echo of the question (4) | 100% | 50% | 100% | 100% |

**Why this design:** the cloud model is the most accurate judge, but these are a child's own words, so Wren never sends them. On the device, rules alone never tell a child a wrong answer is right, but reject a quarter of right answers said in the child's own words. Gemini Nano alone understands paraphrases but is too generous: it said "right" to 11% of wrong answers, often another word from the same page. Wren lets the rules decide whenever they can and asks Nano only about answers in the child's own words: **94% judged correctly, no wrong answer accepted, 7 out of 10 answers judged instantly, and nothing leaves the device.** The remaining gap to the cloud is paraphrases, where Wren errs on the side of "try again".
