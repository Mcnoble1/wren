import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isStockFeedback, stockFeedback, type AnswerCheck } from '../core/answer';
import { align, stars } from '../core/align';
import { measure, type AnswerRecord, type PageRecord } from '../core/record';
import { LEVELS, type Question, type Story } from '../core/story';
import { isSightWord, sightHelp } from '../core/sightWords';
import { collapseRepeats, namesIn, normWord, pageTokens, speechWords, type PageToken, type Strictness } from '../core/text';
import { createListener, createSimulatedReader, say, stopSaying as stopVoice, type Listener, type SpeechMode } from '../engine/speech';
import { pageAudio, playPage, primeAudio, stopAudio } from '../engine/narrate';

let voiceTurn = 0;
const stopSaying = () => {
  voiceTurn++;
  stopVoice();
  stopAudio();
};
import type { ReadRecord } from '../engine/store';
import type { Engine, Ran, WordHelp, Where } from '../engine/types';
import { MicIcon, SpeakerIcon, WhereBadge } from './Chrome';
import { SceneArt } from './Scene';
import { CloseButton, useEscape, useOutside } from './Modal';

/** Reject if `p` takes longer than `ms`, so a slow model never leaves a child stuck. */
function within<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, no) => setTimeout(() => no(new Error('timeout')), ms))]);
}

type Phase = 'reading' | 'praise' | 'question' | 'finished';

interface Popover {
  i: number;
  word: string;
  loading: boolean;
  help?: WordHelp;
  where?: Where;
  ms?: number;
  error?: string;
}

interface QState {
  q: Question | null;
  where?: Where;
  ms?: number;
  loading: boolean;
  answer: string;
  listening: boolean;
  checking: boolean;
  check?: AnswerCheck;
  checkWhere?: Where;
  checkMs?: number;
  typed: boolean;
}

/** Word explanations already made (or being made), shared across pages and stories. */
const wordCache = new Map<string, Promise<Ran<WordHelp>>>();

const cleanWord = (t: PageToken) => t.display.replace(/^[^A-Za-zÀ-ÿ0-9]+|[^A-Za-zÀ-ÿ0-9']+$/g, '');
const sentenceFor = (text: string, word: string) =>
  text.split(/(?<=[.!?])\s+/).find((s) => s.toLowerCase().includes(word.toLowerCase())) ?? text;

const EMPTY_Q: QState = { q: null, loading: false, answer: '', listening: false, checking: false, typed: false };

export function Reader(props: {
  story: Story;
  engine: Engine;
  speechMode: SpeechMode;
  strictness: Strictness;
  reader: string;
  onRan: (r: Ran<unknown>) => void;
  onDone: (r: ReadRecord) => void;
  onExit: () => void;
  onSpeechError: (msg: string) => void;
  /** show where each AI job ran (for grown-ups and demos) */
  aiDetails?: boolean;
  /** explain the page's harder words in the background (only when Gemini Nano is ready, so nothing goes to the cloud) */
  prefetch?: boolean;
}) {
  const { story, engine, speechMode, strictness, reader, onRan } = props;
  const [pageIdx, setPageIdx] = useState(0);
  const [heard, setHeard] = useState('');
  const [listening, setListening] = useState(false);
  const [phase, setPhase] = useState<Phase>('reading');
  const [pop, setPop] = useState<Popover | null>(null);
  const popRef = useRef<HTMLSpanElement>(null);
  const closePop = useCallback(() => setPop(null), []);
  useEscape(closePop, pop !== null);
  useOutside(popRef, closePop, pop !== null);
  const [tapped, setTapped] = useState<string[]>([]);
  const [pages, setPages] = useState<PageRecord[]>([]);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [qs, setQs] = useState<QState>(EMPTY_Q);
  const pageStart = useRef<number | null>(null);
  const ai = props.aiDetails ?? false;
  const [karaoke, setKaraoke] = useState<number | null>(null);
  const listener = useRef<Listener | null>(null);
  const answerListener = useRef<Listener | null>(null);

  const page = story.pages[pageIdx];
  // A book with a child's name in it is never sent to the cloud voice.
  const cloudVoice = !story.hero;

  /** Say a line in the book's voice: Gemini's when allowed and ready, else the device's. */
  const speak = (text: string, fromTap = false) => {
    stopSaying();
    if (!cloudVoice) return say(text);
    if (fromTap) primeAudio();
    const turn = voiceTurn;
    void within(pageAudio(engine, text, onRan), 6000)
      .catch(() => null)
      .then((blob) => {
        if (turn !== voiceTurn) return; // something else started talking meanwhile
        if (blob) playPage(blob, text, () => undefined, () => undefined, () => say(text));
        else say(text);
      });
  };

  // Get this page's voice (and its question's) ready as soon as the page opens, so "Hear it" starts at once.
  useEffect(() => {
    if (!cloudVoice) return;
    // Only recorded or saved audio here: live Gemini calls wait for a tap.
    void pageAudio(engine, page.text, onRan, { live: false }).then(() => {
      if (page.question) void pageAudio(engine, page.question.q, onRan, { live: false });
    });
  }, [cloudVoice, engine, page, onRan]);
  const storyNames = useMemo(() => namesIn(story, [reader]), [story, reader]);
  const tokens = useMemo(() => pageTokens(page.text, storyNames), [page.text, storyNames]);
  const heardWords = useMemo(() => collapseRepeats(speechWords(heard)), [heard]);
  const alignment = useMemo(() => align(tokens, heardWords, { strictness }), [tokens, heardWords, strictness]);
  const last = pageIdx === story.pages.length - 1;

  // character offset of each token, for read-aloud highlighting
  const offsets = useMemo(() => {
    const out: number[] = [];
    const re = /\S+/g;
    let m: RegExpExecArray | null;
    while ((m = re.exec(page.text))) if (normWord(m[0])) out.push(m.index);
    return out;
  }, [page.text]);

  const stopListening = useCallback(() => {
    listener.current?.stop();
    listener.current = null;
    setListening(false);
  }, []);

  useEffect(() => () => {
    listener.current?.stop();
    answerListener.current?.stop();
    stopSaying();
  }, []);

  const startListening = () => {
    stopSaying();
    setKaraoke(null);
    setPop(null);
    if (listener.current) return;
    const ev = {
      onText: (t: string) => setHeard(t),
      onState: (on: boolean) => setListening(on),
      onError: (m: string) => {
        setListening(false);
        listener.current = null;
        props.onSpeechError(m);
      },
    };
    // The page's words (and its two-word phrases) bias the recogniser towards what the child should be reading.
    const words = tokens.map((t) => t.display.replace(/^[^A-Za-zÀ-ÿ0-9']+|[^A-Za-zÀ-ÿ0-9']+$/g, '')).filter(Boolean);
    const phrases = [...new Set(words.map((w) => w.toLowerCase()))];
    const l = speechMode === 'simulated' ? createSimulatedReader(() => page.text, ev) : createListener(speechMode, ev, { phrases });
    listener.current = l;
    l.start();
  };

  // The clock for words-per-minute starts at the first word heard on the page.
  useEffect(() => {
    if (phase === 'reading' && heardWords.length > 0 && pageStart.current === null) pageStart.current = performance.now();
  }, [heardWords.length, phase]);

  const savePage = useCallback(
    (rec: PageRecord) =>
      setPages((prev) => {
        const next = [...prev];
        next[pageIdx] = rec;
        return next;
      }),
    [pageIdx],
  );

  // Page finished?
  useEffect(() => {
    if (phase !== 'reading' || !alignment.done) return;
    stopListening();
    const seconds = pageStart.current === null ? 0 : (performance.now() - pageStart.current) / 1000;
    savePage({ text: page.text, states: alignment.states, seconds, said: alignment.said.map((w) => w.join(' ')), heard: heardWords.join(' ') });
    setPhase('praise');
  }, [alignment, phase, page.text, savePage, stopListening, heard]);

  // The recogniser sometimes misses the last word: let the child finish the page.
  const nearEnd = heardWords.length > 0 && !alignment.done && alignment.cursor >= tokens.length - 2;
  const finishPage = () => {
    stopListening();
    const seconds = pageStart.current === null ? 0 : (performance.now() - pageStart.current) / 1000;
    savePage({ text: page.text, states: alignment.states.map((s) => (s === 'pending' ? 'skipped' : s)), seconds, said: alignment.said.map((w) => w.join(' ')), heard: heardWords.join(' ') });
    setPhase('praise');
  };

  const skipPage = () => {
    stopListening();
    stopSaying();
    savePage({ text: page.text, states: alignment.states.map(() => 'pending'), seconds: 0, skipped: true });
    setPhase('question');
  };

  // A moment of praise, then the question.
  useEffect(() => {
    if (phase !== 'praise') return;
    const t = setTimeout(() => setPhase('question'), 1100);
    return () => clearTimeout(t);
  }, [phase]);

  // Load the question for this page.
  useEffect(() => {
    if (phase !== 'question' || qs.q || qs.loading) return;
    if (page.question) {
      setQs({ ...EMPTY_Q, q: page.question, where: 'built_in' });
      speak(page.question.q);
      return;
    }
    setQs({ ...EMPTY_Q, loading: true });
    within(engine.makeQuestion(page.text, story.level), 12000)
      .then((r) => {
        onRan(r);
        setQs({ ...EMPTY_Q, q: r.data, where: r.where, ms: r.ms });
        speak(r.data.q);
      })
      .catch(() => setQs({ ...EMPTY_Q }));
  }, [phase, qs.q, qs.loading, page, engine, story.level, onRan]);

  const explain = useCallback(
    (word: string, norm: string): Promise<Ran<WordHelp>> => {
      const sentence = sentenceFor(page.text, word);
      const key = `${story.level}|${norm}|${sentence}`;
      let p = wordCache.get(key);
      if (!p) {
        p = engine.explainWord(word, sentence, story.level).then((r) => {
          onRan(r);
          return r;
        });
        p.catch(() => wordCache.delete(key));
        wordCache.set(key, p);
      }
      return p;
    },
    [engine, page.text, story.level, onRan],
  );

  // While the child reads, Gemini Nano quietly explains the page's harder words,
  // one at a time, so a tap shows the answer straight away.
  useEffect(() => {
    if (!props.prefetch || phase !== 'reading') return;
    let stop = false;
    const todo = tokens.filter((t) => !t.proper && !story.glossary[t.norm] && !isSightWord(t.norm) && t.norm.length >= 3);
    const seen = new Set<string>();
    const run = async () => {
      for (const t of todo) {
        if (stop) return;
        if (seen.has(t.norm)) continue;
        seen.add(t.norm);
        await explain(cleanWord(t), t.norm).catch(() => undefined);
      }
    };
    const timer = setTimeout(() => void run(), 800);
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [props.prefetch, phase, tokens, story.glossary, explain]);

  const tapWord = async (i: number) => {
    const t = tokens[i];
    const word = cleanWord(t);
    say(word, { rate: 0.7 });
    setTapped((p) => (p.includes(t.norm) ? p : [...p, t.norm]));
    if (t.proper) {
      setPop({ i, word, loading: false, help: { meaning: 'This is a name.', example: '' }, where: 'built_in' });
      return;
    }
    const g = story.glossary[t.norm];
    if (g || isSightWord(t.norm)) {
      setPop({ i, word, loading: false, help: g ? { meaning: g, example: '' } : sightHelp(word), where: 'built_in' });
      onRan({ job: 'wordHelp', where: 'built_in', ms: 0, data: null });
      return;
    }
    setPop({ i, word, loading: true });
    try {
      const r = await within(explain(word, t.norm), 12000);
      setPop((p) => (p && p.i === i ? { ...p, loading: false, help: r.data, where: r.where, ms: r.ms } : p));
    } catch {
      setPop((p) => (p && p.i === i ? { ...p, loading: false, error: 'I can say it, but I cannot explain it right now. Ask a grown-up!' } : p));
    }
  };

  const [voiceLoading, setVoiceLoading] = useState(false);
  const [hearing, setHearing] = useState(false);
  const highlight = useCallback(
    (c: number) => {
      let k = 0;
      while (k + 1 < offsets.length && offsets[k + 1] <= c) k++;
      setKaraoke(k);
    },
    [offsets],
  );
  useEffect(() => {
    setHearing(false);
    return () => stopAudio();
  }, [pageIdx]);
  const hearPage = async () => {
    stopListening();
    setPop(null);
    if (hearing) {
      stopSaying();
      setHearing(false);
      setKaraoke(null);
      return;
    }
    const done = () => {
      setHearing(false);
      setKaraoke(null);
    };
    stopSaying();
    setHearing(true);
    let blob: Blob | null = null;
    const deviceVoice = () => say(page.text, { rate: 0.8, onWord: highlight, onEnd: done });
    if (cloudVoice) {
      primeAudio();
      setVoiceLoading(true);
      blob = await within(pageAudio(engine, page.text, onRan), 15000).catch(() => null);
      setVoiceLoading(false);
    }
    if (blob) {
      playPage(blob, page.text, highlight, done, deviceVoice);
      // Listening to the book: get the next page's voice ready too.
      const next = story.pages[pageIdx + 1];
      if (next) void pageAudio(engine, next.text, onRan, { live: false });
    } else {
      deviceVoice();
    }
  };

  const tries = answers[pageIdx]?.tries ?? 0;
  const submitAnswer = async (answer: string) => {
    if (!qs.q || !answer.trim()) return;
    const q = qs.q;
    setQs((s) => ({ ...s, answer, checking: true, listening: false }));
    let r: Ran<AnswerCheck>;
    try {
      r = await within(engine.checkAnswer(page.text, q, answer), 15000);
    } catch {
      setQs((s) => ({ ...s, checking: false, check: { ok: false, feedback: "I couldn't check that one. Try again, or go on to the next page." } }));
      return;
    }
    onRan(r);
    setAnswers((prev) => {
      const next = [...prev];
      next[pageIdx] = { q: q.q, answer: answer.trim(), ok: r.data.ok, tries: (prev[pageIdx]?.tries ?? 0) + 1 };
      return next;
    });
    setQs((s) => ({ ...s, checking: false, check: r.data, checkWhere: r.where, checkMs: r.ms }));
    // Spoken in the book's voice: Wren's own line. If Gemini Nano wrote something about the child's
    // answer, it is shown on screen, but the voice says the matching fixed line, so the child's words never leave the device.
    speak(isStockFeedback(r.data.feedback, q.hint) ? r.data.feedback : stockFeedback(r.data.ok, q.hint, answer));
  };

  const listenAnswer = () => {
    if (!qs.q) return;
    stopSaying();
    answerListener.current?.stop();
    let latest = '';
    let sent = false;
    const send = (t: string) => {
      if (sent || !t.trim()) return;
      sent = true;
      void submitAnswer(t);
    };
    if (speechMode === 'simulated') {
      setQs((s) => ({ ...s, listening: true, answer: '' }));
      const reply = `the ${qs.q.keywords[0]}`;
      setTimeout(() => setQs((s) => ({ ...s, answer: reply })), 700);
      setTimeout(() => void submitAnswer(reply), 1500);
      return;
    }
    const l = createListener(
      speechMode,
      {
        onText: (t, final) => {
          latest = t;
          setQs((s) => ({ ...s, answer: t }));
          if (final) {
            l.stop();
            send(t);
          }
        },
        onState: (on) => {
          setQs((s) => ({ ...s, listening: on }));
          // The recogniser sometimes ends without a "final" result: use what we heard.
          if (!on) send(latest);
        },
        onError: (m) => {
          setQs((s) => ({ ...s, listening: false, typed: true }));
          props.onSpeechError(m);
        },
      },
      { continuous: false },
    );
    answerListener.current = l;
    l.start();
  };

  const nextPage = () => {
    stopSaying();
    answerListener.current?.stop();
    if (last) {
      finish();
      return;
    }
    setPageIdx((p) => p + 1);
    setHeard('');
    setPop(null);
    setQs(EMPTY_Q);
    pageStart.current = null;
    setPhase('reading');
  };

  const summary = () => {
    const done = pages.filter(Boolean);
    const m = measure(done);
    const given = answers.filter(Boolean);
    const right = given.filter((x) => x.ok).length;
    const trickyWords = done.flatMap((p) => {
      const toks = pageTokens(p.text);
      return p.skipped ? [] : toks.filter((_, i) => p.states[i] === 'tricky' || p.states[i] === 'skipped').map((t) => t.norm);
    });
    // Names (Ada, Oshodi) are not words to practise.
    const tricky = [...new Set([...trickyWords, ...tapped])].filter((w) => !storyNames.has(w)).slice(0, 12);
    return { m, right, asked: given.length, tricky, st: stars(m.accuracy, right, given.length), given, done };
  };

  const finish = () => {
    const { m, right, asked, tricky, st, given, done } = summary();
    props.onDone({
      storyId: story.id,
      title: story.title,
      reader,
      at: Date.now(),
      accuracy: m.accuracy,
      stars: st,
      questionsRight: right,
      questions: asked,
      tricky,
      level: story.level,
      words: m.words,
      correct: m.correct,
      wcpm: m.wcpm,
      seconds: m.seconds,
      pages: done,
      answers: given,
      heardBy: speechMode,
    });
    setPhase('finished');
  };

  if (phase === 'finished') {
    const { m, right, asked, tricky, st } = summary();
    return (
      <section className="finish">
        <div className="stars" aria-label={`${st} stars`}>
          {[1, 2, 3].map((n) => (
            <Star key={n} on={n <= st} delay={n * 180} />
          ))}
        </div>
        <h2>{st === 3 ? 'Superstar reading!' : st === 2 ? 'Great reading!' : 'Good try! Read it again soon.'}</h2>
        <p className="finish-stats">
          You read <b>{m.correct}</b> words in <b>{story.title}</b>
          {asked > 0 && (
            <>
              {' '}
              and answered <b>{right}</b> of <b>{asked}</b> questions
            </>
          )}
          .
        </p>
        {tricky.length > 0 && (
          <div className="tricky">
            <h3>Words to practise</h3>
            <div className="tricky-list">
              {tricky.map((w) => (
                <button key={w} className="tricky-word" onClick={() => say(w, { rate: 0.65 })}>
                  <SpeakerIcon size={14} /> {w}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className="finish-actions">
          <button
            className="btn btn-ghost"
            onClick={() => {
              setPageIdx(0);
              setHeard('');
              setPages([]);
              setAnswers([]);
              setTapped([]);
              setQs(EMPTY_Q);
              pageStart.current = null;
              setPhase('reading');
            }}
          >
            Read it again
          </button>
          <button className="btn btn-primary" onClick={props.onExit}>
            Pick another story
          </button>
        </div>
      </section>
    );
  }

  const revealed = qs.check && !qs.check.ok && tries >= 2 && qs.q ? new Set(qs.q.keywords.flatMap((k) => speechWords(k))) : null;

  return (
    <section className="reader">
      <header className="reader-head">
        <button className="icon-btn back" onClick={props.onExit} aria-label="Back to the shelf">
          ←
        </button>
        <div className="reader-title">
          <h2>{story.title}</h2>
          <span className="level-tag">
            Level {story.level} · {LEVELS[story.level].name}
          </span>
        </div>
        <div className="dots" aria-label={`Page ${pageIdx + 1} of ${story.pages.length}`}>
          {story.pages.map((_, i) => (
            <span key={i} className={i < pageIdx ? 'done' : i === pageIdx ? 'now' : ''} />
          ))}
        </div>
      </header>

      <div className="page">
        <div className="art">{page.image ? <img src={page.image} alt="" /> : <SceneArt scene={page.scene} />}</div>

        <div className="text-wrap">
          <p className={`page-text lvl-${story.level}`} lang="en">
            {tokens.map((t, i) => {
              const st = alignment.states[i];
              const cls = ['w', `w-${st}`, i === alignment.cursor && listening ? 'w-now' : '', karaoke === i ? 'w-say' : '', pop?.i === i ? 'w-pop' : '', revealed?.has(t.norm) ? 'w-answer' : ''].join(' ');
              return (
                <span key={i} className="w-slot">
                  <button className={cls} onClick={() => void tapWord(i)} aria-label={`${t.display}${st === 'read' ? ', read' : ''}`}>
                    {t.display}
                  </button>
                  {pop?.i === i && (
                    <span className="pop" role="dialog" aria-label={`About the word ${pop.word}`} ref={popRef}>
                      <span className="pop-word">
                        <button className="icon-btn small" onClick={() => say(pop.word, { rate: 0.65 })} aria-label={`Say ${pop.word}`}>
                          <SpeakerIcon size={14} />
                        </button>
                        {pop.word}
                        <CloseButton className="pop-close" onClick={closePop} />
                      </span>
                      {pop.loading && (
                        <span className="pop-loading" aria-label="Looking it up">
                          <i />
                          <i />
                          <i />
                        </span>
                      )}
                      {pop.help && (
                        <>
                          <span className="pop-meaning">{pop.help.meaning}</span>
                          {pop.help.example && <span className="pop-example">“{pop.help.example}”</span>}
                        </>
                      )}
                      {pop.error && <span className="pop-meaning">{pop.error}</span>}
                      {ai && pop.where && <WhereBadge where={pop.where} ms={pop.ms} />}
                    </span>
                  )}{' '}
                </span>
              );
            })}
          </p>
        </div>
      </div>

      {phase === 'reading' && (
        <div className="controls">
          <button className={`btn btn-ghost hear ${hearing ? 'on' : ''}`} onClick={() => void hearPage()} aria-pressed={hearing}>
            <SpeakerIcon /> {voiceLoading ? 'Getting ready…' : hearing ? 'Stop' : 'Hear it'}
          </button>
          <button className={`mic ${listening ? 'on' : ''}`} onClick={listening ? stopListening : startListening} aria-pressed={listening} aria-label={listening ? 'Stop listening' : 'Start reading aloud'}>
            <MicIcon />
            <span>{listening ? 'Listening…' : heard ? 'Keep reading' : 'Start reading'}</span>
          </button>
          {nearEnd ? (
            <button className="btn btn-primary" onClick={finishPage}>
              I finished this page
            </button>
          ) : (
            <button className="btn btn-ghost" onClick={skipPage} title="For grown-ups: skip this page (it won't count in the reading record)">
              Skip page
            </button>
          )}
        </div>
      )}
      {phase === 'reading' && listening && heard && (
        <p className="heard" aria-live="polite">
          I heard: “{heard.split(' ').slice(-8).join(' ')}”
        </p>
      )}

      {phase === 'praise' && (
        <div className="praise" role="status">
          <span className="burst">★</span> {pages[pageIdx] && measure([pages[pageIdx]]).accuracy >= 0.95 ? 'Brilliant reading!' : 'Well done!'}
        </div>
      )}

      {phase === 'question' && (
        <div className="question">
          {!qs.check && (
            <button className="q-skip" onClick={nextPage}>
              {last ? 'Skip and finish' : 'Skip question'} →
            </button>
          )}
          {qs.loading && (
            <p className="muted q-loading">
              Getting a question ready <span className="pop-loading"><i /><i /><i /></span>
            </p>
          )}
          {!qs.loading && !qs.q && (
            <div className="q-row">
              <p>Ready for the next page?</p>
              <button className="btn btn-primary" onClick={nextPage}>
                {last ? 'Finish' : 'Next page →'}
              </button>
            </div>
          )}
          {qs.q && (
            <>
              <div className="q-head">
                <button className="icon-btn" onClick={() => speak(qs.q!.q, true)} aria-label="Hear the question">
                  <SpeakerIcon />
                </button>
                <p className="q">{qs.q.q}</p>
                {ai && qs.where && <WhereBadge where={qs.where} ms={qs.ms} />}
              </div>
              {!qs.check && (
                <div className="answer">
                  <button className={`mic small ${qs.listening ? 'on' : ''}`} onClick={listenAnswer} disabled={qs.checking} aria-label="Say your answer">
                    <MicIcon size={22} />
                    <span>{qs.listening ? 'Listening…' : 'Say it'}</span>
                  </button>
                  <form
                    className="typed"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submitAnswer(qs.answer);
                    }}
                  >
                    <input value={qs.answer} onChange={(e) => setQs((s) => ({ ...s, answer: e.target.value }))} placeholder="…or type it" aria-label="Your answer" />
                    <button className="btn btn-ghost" disabled={!qs.answer.trim() || qs.checking}>
                      {qs.checking ? 'Checking…' : 'Check'}
                    </button>
                  </form>
                </div>
              )}
              {qs.check && (
                <div className={`verdict ${qs.check.ok ? 'ok' : 'try'}`}>
                  <p>
                    <b>{qs.check.feedback}</b>
                  </p>
                  {ai && qs.checkWhere && (
                    <span className="private-note">
                      <WhereBadge where={qs.checkWhere} ms={qs.checkMs} /> Your answer stayed on this device.
                    </span>
                  )}
                  {!qs.check.ok && tries >= 2 && (
                    <p className="reveal">
                      The answer is <b>{qs.q.keywords[0]}</b>. Can you find it on the page?
                    </p>
                  )}
                  <div className="q-row">
                    {!qs.check.ok && tries < 2 && (
                      <button className="btn btn-primary" onClick={() => setQs((s) => ({ ...s, check: undefined, answer: '' }))}>
                        Try again
                      </button>
                    )}
                    <button className={`btn ${!qs.check.ok && tries < 2 ? 'btn-ghost' : 'btn-primary'}`} onClick={nextPage}>
                      {last ? 'Finish' : 'Next page →'}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}

function Star({ on, delay }: { on: boolean; delay: number }) {
  return (
    <svg className={`star ${on ? 'on' : ''}`} style={{ animationDelay: `${delay}ms` }} width="64" height="64" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M12 2 l2.9 6.2 6.8 .8 -5 4.7 1.3 6.7 L12 17.1 6 20.4 7.3 13.7 2.3 9 9.1 8.2Z" />
    </svg>
  );
}
