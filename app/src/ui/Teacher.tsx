import { useMemo, useState } from 'react';
import { ACCENTS, accentChoice, accentFor, setAccentChoice, type AccentChoice } from '../core/accent';
import { BAND_TEXT, band, cueSummary, findMiscues, isError, measure, suggestLevel, type Band, type Miscue, type PageRecord } from '../core/record';
import { stars } from '../core/align';
import { LEVELS, maskRequest, sanitizeStory, StoryError, type Level, type Story } from '../core/story';
import { BUILT_IN } from '../data/stories';
import { namesIn, pageTokens } from '../core/text';
import type { DemoKnobs } from '../engine/demoEngine';
import { biasingSupported, say, type DeviceSpeech, type SpeechMode } from '../engine/speech';
import { parseNames, recordsToCsv, trickyWords, type Profile, type ReadRecord } from '../engine/store';
import type { DeviceStatus, Engine, Ran, Where } from '../engine/types';
import { WhereBadge } from './Chrome';
import { BenchCard } from './Bench';
import { SpeakerIcon } from './Chrome';
import { AddReaders, Avatar } from './Home';
import { useConfirm } from './Modal';

type Tab = 'class' | 'words' | 'readers' | 'settings';
type View = { tab: Tab; reader?: string; record?: number };

const pct = (n: number) => `${Math.round(n * 100)}%`;
const day = (t: number) => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short' });

export function BandChip({ b }: { b: Band }) {
  return (
    <span className={`band band-${b}`} title={BAND_TEXT[b].formal}>
      {BAND_TEXT[b].label}
    </span>
  );
}

export interface TeacherProps {
  initialTab?: 'class' | 'settings';
  engine: Engine;
  online: boolean;
  onRan: (r: Ran<unknown>) => void;
  onStory: (s: Story) => void;
  readers: Profile[];
  records: ReadRecord[];
  onReaders: (list: Profile[]) => void;
  /** a grown-up changed a saved reading (marked an unclear word as a mistake) */
  onUpdateRecord: (at: number, patch: Partial<ReadRecord>) => void;
  onAddReaders: (names: string[], level: Level) => void;
  onRead: (p: Profile) => void;
  aiDetails: boolean;
  onAiDetails: (on: boolean) => void;
  onShowAI: () => void;
  device: DeviceStatus;
  progress: number | null;
  onGetNano: () => void;
  speechMode: SpeechMode;
  deviceSpeech: DeviceSpeech;
  speechSupported: boolean;
  onSpeechMode: (m: SpeechMode) => void;
  onInstallSpeech: () => void;
  demo: boolean;
  knobs: DemoKnobs;
  onKnobs: (k: DemoKnobs) => void;
  onClear: () => void;
  onExit: () => void;
  onDemo: () => void;
}

export function Teacher(props: TeacherProps) {
  const [view, setView] = useState<View>({ tab: props.initialTab ?? 'class' });
  const record = view.record !== undefined ? props.records.find((r) => r.at === view.record) : undefined;
  const reader = view.reader ? props.readers.find((p) => p.name === view.reader) : undefined;

  return (
    <section className="teacher">
      <header className="t-head">
        <button className="icon-btn back" onClick={props.onExit} aria-label="Back to reading">
          ←
        </button>
        <h2>Teachers &amp; parents</h2>
        <nav className="tabs" role="tablist">
          {(
            [
              ['class', 'Class'],
              ['words', 'Practice words'],
              ['readers', 'Readers'],
              ['settings', 'Setup & privacy'],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button key={t} role="tab" aria-selected={view.tab === t && !view.reader} className={`tab ${view.tab === t && !view.reader && view.record === undefined ? 'on' : ''}`} onClick={() => setView({ tab: t })}>
              {label}
            </button>
          ))}
        </nav>
      </header>

      {record ? (
        <RunningRecord r={record} onChange={(patch) => props.onUpdateRecord(record.at, patch)} onBack={() => setView({ tab: 'class', reader: record.reader })} />
      ) : reader ? (
        <ReaderDetail
          p={reader}
          records={props.records.filter((r) => r.reader === reader.name)}
          onLevel={(level) => props.onReaders(props.readers.map((x) => (x.id === reader.id ? { ...x, level } : x)))}
          onOpen={(at) => setView({ tab: 'class', reader: reader.name, record: at })}
          onRead={() => props.onRead(reader)}
          onBack={() => setView({ tab: 'class' })}
        />
      ) : view.tab === 'class' ? (
        <ClassView {...props} onOpenReader={(name) => setView({ tab: 'class', reader: name })} onAdd={() => setView({ tab: 'readers' })} />
      ) : view.tab === 'words' ? (
        <WordsView {...props} />
      ) : view.tab === 'readers' ? (
        <ReadersView {...props} />
      ) : (
        <SettingsView {...props} />
      )}
    </section>
  );
}

function ClassView(props: TeacherProps & { onOpenReader: (name: string) => void; onAdd: () => void }) {
  const { readers, records } = props;
  const week = Date.now() - 7 * 864e5;
  const thisWeek = records.filter((r) => r.at >= week);
  const rows = readers.map((p) => {
    const mine = records.filter((r) => r.reader === p.name);
    const last = mine[0];
    const wcpms = mine.map((r) => r.wcpm).filter((w): w is number => typeof w === 'number');
    const q = mine.reduce((a, r) => ({ right: a.right + r.questionsRight, asked: a.asked + r.questions }), { right: 0, asked: 0 });
    return { p, mine, last, wcpm: wcpms[0] ?? null, understanding: q.asked ? q.right / q.asked : null, suggestion: suggestLevel(p.level, mine) };
  });
  const needHelp = rows.filter((r) => r.last && band(r.last.accuracy) === 'hard');
  const ready = rows.filter((r) => r.suggestion.move === 'up');
  const demoData = records.some((r) => r.heardBy === 'simulated');

  if (readers.length === 0)
    return (
      <div className="card">
        <h3>No readers yet</h3>
        <p className="muted">Add your class list or your children to start keeping reading records.</p>
        <button className="btn btn-primary" onClick={props.onAdd}>
          Add readers
        </button>
      </div>
    );

  return (
    <div className="t-body">
      <div className="kpis">
        <div className="kpi">
          <b>{thisWeek.length}</b>
          <span>books read this week</span>
        </div>
        <div className="kpi">
          <b>{new Set(thisWeek.map((r) => r.reader)).size}</b>
          <span>of {readers.length} children read this week</span>
        </div>
        <div className={`kpi ${needHelp.length ? 'warn' : ''}`}>
          <b>{needHelp.length}</b>
          <span>finding their book too hard</span>
        </div>
        <div className={`kpi ${ready.length ? 'good' : ''}`}>
          <b>{ready.length}</b>
          <span>ready to move up a level</span>
        </div>
      </div>
      {demoData && <p className="note">Some readings were made with the practice reader (no microphone). They are marked “demo”.</p>}

      <div className="card wide table-card">
        <table className="records class-table">
          <thead>
            <tr>
              <th>Reader</th>
              <th>Level</th>
              <th>Books</th>
              <th>Last book</th>
              <th>Accuracy</th>
              <th title="Words read correctly per minute">Words / min</th>
              <th>Understanding</th>
              <th>Next step</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, mine, last, wcpm, understanding, suggestion }) => (
              <tr key={p.id} className="clickable" onClick={() => props.onOpenReader(p.name)}>
                <td>
                  <span className="who-cell">
                    <Avatar p={p} size={30} /> <b>{p.name}</b>
                  </span>
                </td>
                <td>{p.level}</td>
                <td>{mine.length}</td>
                <td>{last ? `${last.title} · ${day(last.at)}` : <span className="muted">Not yet</span>}</td>
                <td>
                  {last ? (
                    <>
                      {pct(last.accuracy)} <BandChip b={band(last.accuracy)} />
                    </>
                  ) : (
                    '—'
                  )}
                </td>
                <td>{wcpm ?? '—'}</td>
                <td>{understanding === null ? '—' : pct(understanding)}</td>
                <td onClick={(e) => e.stopPropagation()}>
                  {suggestion.move !== 'stay' ? (
                    <button className={`btn small ${suggestion.move === 'up' ? 'btn-primary' : 'btn-ghost'}`} title={suggestion.why} onClick={() => props.onReaders(props.readers.map((x) => (x.id === p.id ? { ...x, level: suggestion.level } : x)))}>
                      Move to Level {suggestion.level}
                    </button>
                  ) : (
                    <span className="muted small">{last ? suggestion.why : 'Read a first book'}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="muted small">
        Accuracy bands: <BandChip b="easy" /> 95%+ <BandChip b="right" /> 90–94%, the best level for teaching <BandChip b="hard" /> under 90%. Click a child to see every reading.
      </p>
    </div>
  );
}

function ReaderDetail(props: { p: Profile; records: ReadRecord[]; onLevel: (l: Level) => void; onOpen: (at: number) => void; onRead: () => void; onBack: () => void }) {
  const { p, records } = props;
  const s = suggestLevel(p.level, records);
  const words = trickyWords(records).slice(0, 12);
  return (
    <div className="t-body">
      <div className="hello">
        <button className="icon-btn back" onClick={props.onBack} aria-label="Back to class">
          ←
        </button>
        <Avatar p={p} size={56} />
        <div>
          <h2>{p.name}</h2>
          <span className="level-tag">
            Level {p.level} · {LEVELS[p.level].name} · {records.length} {records.length === 1 ? 'book' : 'books'} read
          </span>
        </div>
        <button className="btn btn-primary" onClick={props.onRead}>
          Read with {p.name}
        </button>
      </div>

      <div className="gu-grid">
        <div className="card">
          <h3>Reading level</h3>
          <div className="chips">
            {([1, 2, 3, 4] as Level[]).map((l) => (
              <button key={l} className={`pick ${p.level === l ? 'on' : ''}`} onClick={() => props.onLevel(l)}>
                Level {l}
              </button>
            ))}
          </div>
          <p className={s.move === 'up' ? 'good-text' : s.move === 'down' ? 'warn-text' : 'muted'}>
            {s.move === 'stay' ? s.why : `Suggestion: Level ${s.level}. ${s.why}`}
          </p>
        </div>
        <div className="card">
          <h3>Words to practise</h3>
          {words.length === 0 ? (
            <p className="muted">None yet.</p>
          ) : (
            <div className="tricky-list">
              {words.map((w) => (
                <button key={w.word} className="tricky-word" onClick={() => say(w.word, { rate: 0.65 })}>
                  <SpeakerIcon size={14} /> {w.word}
                  {w.count > 1 && <sup>×{w.count}</sup>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="card wide table-card">
        <h3>Reading records</h3>
        {records.length === 0 ? (
          <p className="muted">No readings yet.</p>
        ) : (
          <table className="records">
            <thead>
              <tr>
                <th>Date</th>
                <th>Book</th>
                <th>Accuracy</th>
                <th>Words / min</th>
                <th>Questions</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {records.map((r) => (
                <tr key={r.at} className="clickable" onClick={() => props.onOpen(r.at)}>
                  <td>{day(r.at)}</td>
                  <td>
                    {r.title} <span className="muted small">L{r.level ?? '?'}</span> {r.heardBy === 'simulated' && <span className="tag">demo</span>}
                  </td>
                  <td>
                    {pct(r.accuracy)} <BandChip b={band(r.accuracy)} />
                  </td>
                  <td>{r.wcpm ?? '—'}</td>
                  <td>{r.questions ? `${r.questionsRight} / ${r.questions}` : '—'}</td>
                  <td className="link-cell">Open record →</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

/** A saved reading after a grown-up marks (or unmarks) an unclear word as a mistake. */
function remark(r: ReadRecord, page: number, index: number): Partial<ReadRecord> {
  const pages: PageRecord[] = (r.pages ?? []).map((p, i) => {
    if (i !== page) return p;
    const marked = p.marked?.includes(index) ? p.marked.filter((k) => k !== index) : [...(p.marked ?? []), index];
    return { ...p, marked };
  });
  const m = measure(pages);
  // Keep Gemini Nano's judgements for the mistakes that were already there.
  const old = new Map((r.miscues ?? []).map((x) => [`${x.page}:${x.index}`, x] as [string, Miscue]));
  const miscues = findMiscues(pages, pageTokens).map((x) => old.get(`${x.page}:${x.index}`) ?? x);
  return { pages, miscues, accuracy: m.accuracy, correct: m.correct, wcpm: m.wcpm, stars: stars(m.accuracy, r.questionsRight, r.questions) };
}

export function RunningRecord({ r, onBack, onChange }: { r: ReadRecord; onBack: () => void; onChange?: (patch: Partial<ReadRecord>) => void }) {
  const [showHeard, setShowHeard] = useState(false);
  const hasHeard = (r.pages ?? []).some((p) => p.heard);
  const b = band(r.accuracy);
  const errors = (r.words ?? 0) - (r.correct ?? 0);
  const struggled = (r.pages ?? []).reduce((n, p) => n + (p.skipped ? 0 : p.states.filter((s) => s === 'tricky').length), 0);
  const unclear = (r.pages ?? []).reduce((n, p) => n + (p.skipped ? 0 : p.states.filter((s, i) => s === 'unclear' && !isError(p, i)).length), 0);
  const names = useMemo(() => {
    const s = BUILT_IN.find((x) => x.id === r.storyId);
    return s ? namesIn(s) : undefined;
  }, [r.storyId]);
  return (
    <div className="t-body record">
      <div className="hello no-print">
        <button className="icon-btn back" onClick={onBack} aria-label="Back">
          ←
        </button>
        <div>
          <h2>Running record</h2>
          <span className="level-tag">
            {r.reader} · {r.title} · Level {r.level ?? '?'} · {new Date(r.at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}
          </span>
        </div>
        <button className="btn btn-ghost" onClick={() => window.print()}>
          Print
        </button>
      </div>
      <div className="print-only print-head">
        <h2>Running record: {r.reader}</h2>
        <p>
          {r.title} (Level {r.level ?? '?'}) · {new Date(r.at).toLocaleString()}
        </p>
      </div>
      {r.heardBy === 'simulated' && <p className="note">This reading was made with the practice reader, not a real child. It is demo data.</p>}

      <div className="kpis">
        <div className={`kpi band-kpi-${b}`}>
          <b>{pct(r.accuracy)}</b>
          <span>
            accuracy · <BandChip b={b} />
          </span>
        </div>
        <div className="kpi">
          <b>{r.wcpm ?? '—'}</b>
          <span>words correct per minute{r.seconds ? ` (${Math.round(r.seconds)} s reading)` : ''}</span>
        </div>
        <div className="kpi">
          <b>{errors}</b>
          <span>
            errors · {struggled} struggled{unclear ? ` · ${unclear} unclear` : ''}
          </span>
        </div>
        <div className="kpi">
          <b>{r.questions ? `${r.questionsRight}/${r.questions}` : '—'}</b>
          <span>questions understood</span>
        </div>
      </div>
      <p className="muted small">{BAND_TEXT[b].advice}</p>

      <div className="card wide">
        <h3>What {r.reader} read</h3>
        <p className="legend">
          <span className="rr-read">read</span> <span className="rr-tricky">struggled, then read</span> <span className="rr-skipped">missed</span> <span className="rr-unclear">unclear</span>{' '}
          <span className="rr-off">page skipped by a grown-up</span>
        </p>
        {unclear > 0 && (
          <p className="muted small no-print">
            Unclear: the microphone heard a word that sounds like the printed one (“bob” for “bulb”), so it counts as read. If you heard a real mistake, tap the word to
            count it.
          </p>
        )}
        {hasHeard && (
          <label className="switch no-print">
            <input type="checkbox" checked={showHeard} onChange={(e) => setShowHeard(e.target.checked)} /> Show what the microphone heard (to tell reading mistakes from listening mistakes)
          </label>
        )}
        {r.pages?.length ? (
          r.pages.map((p, i) => (
            <div key={i}>
              <p className={`rr-page ${p.skipped ? 'rr-off' : ''}`}>
                <span className="rr-num">{i + 1}</span>
                {pageTokens(p.text, names).map((t, k) => {
                  const st = p.states[k];
                  if (!p.skipped && st === 'unclear') {
                    const marked = isError(p, k);
                    const heardAs = p.said?.[k]?.split(' ').filter(Boolean).pop();
                    return (
                      <span key={k}>
                        <button
                          type="button"
                          className={marked ? 'rr-skipped rr-btn' : 'rr-unclear rr-btn'}
                          disabled={!onChange}
                          title={`${heardAs ? `Heard as “${heardAs}”. ` : ''}${marked ? 'Counted as a mistake. Tap to count it as read.' : 'Counted as read. Tap if it was a mistake.'}`}
                          onClick={() => onChange?.(remark(r, i, k))}
                        >
                          {t.display}
                        </button>{' '}
                      </span>
                    );
                  }
                  return (
                    <span key={k} className={p.skipped ? '' : `rr-${st === 'pending' ? 'skipped' : st}`}>
                      {t.display}{' '}
                    </span>
                  );
                })}
              </p>
              {showHeard && p.heard && <p className="rr-heard">Heard: “{p.heard}”</p>}
            </div>
          ))
        ) : (
          <p className="muted">This reading was saved before word-by-word records were kept.</p>
        )}
      </div>

      <ErrorAnalysis r={r} />

      {r.answers && r.answers.length > 0 && (
        <div className="card wide">
          <h3>Questions</h3>
          <ol className="answers">
            {r.answers.map((a, i) => (
              <li key={i}>
                <span>{a.q}</span>
                <span className={a.ok ? 'good-text' : 'warn-text'}>
                  {a.ok ? '✓' : '✗'} “{a.answer}”{a.tries > 1 ? ` (try ${a.tries})` : ''}
                </span>
              </li>
            ))}
          </ol>
        </div>
      )}

      {r.tricky.length > 0 && (
        <div className="card wide">
          <h3>Practise next</h3>
          <p className="practise-line">{r.tricky.join(' · ')}</p>
        </div>
      )}
    </div>
  );
}

function WordsView(props: TeacherProps) {
  const { readers, records } = props;
  const week = Date.now() - 7 * 864e5;
  const [range, setRange] = useState<'week' | 'all'>('week');
  const shown = range === 'week' ? records.filter((r) => r.at >= week) : records;
  const words = trickyWords(shown).slice(0, 30);
  const max = words[0]?.count ?? 1;
  const per = useMemo(() => readers.map((p) => ({ p, words: trickyWords(shown, p.name).slice(0, 6) })).filter((x) => x.words.length), [readers, shown]);
  return (
    <div className="t-body">
      <div className="hello no-print">
        <div>
          <h2>Practice words</h2>
          <span className="level-tag">Words children struggled with, missed or tapped for help. Use them for tomorrow's phonics lesson.</span>
        </div>
        <div className="chips">
          <button className={`pick ${range === 'week' ? 'on' : ''}`} onClick={() => setRange('week')}>
            This week
          </button>
          <button className={`pick ${range === 'all' ? 'on' : ''}`} onClick={() => setRange('all')}>
            All time
          </button>
          <button className="btn btn-ghost" onClick={() => window.print()}>
            Print
          </button>
        </div>
      </div>
      <div className="card wide">
        <h3>Whole class</h3>
        {words.length === 0 ? (
          <p className="muted">No words yet.</p>
        ) : (
          <div className="cloud">
            {words.map((t) => (
              <button key={t.word} style={{ fontSize: `${1 + (t.count / max) * 0.9}rem` }} onClick={() => say(t.word, { rate: 0.65 })} title={`${t.count} times`}>
                {t.word}
                <sup>{t.count}</sup>
              </button>
            ))}
          </div>
        )}
      </div>
      <PracticeBook {...props} words={words.map((w) => w.word)} />
      {per.length > 0 && (
        <div className="card wide table-card">
          <h3>By child</h3>
          <table className="records">
            <tbody>
              {per.map(({ p, words: w }) => (
                <tr key={p.id}>
                  <td>
                    <span className="who-cell">
                      <Avatar p={p} size={26} /> <b>{p.name}</b>
                    </span>
                  </td>
                  <td>{w.map((x) => x.word).join(' · ')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function ReadersView(props: TeacherProps) {
  const [dialog, ask] = useConfirm();
  return (
    <div className="t-body">
      {dialog}
      <div className="gu-grid">
        <div className="card">
          <h3>Add readers</h3>
          <AddReaders compact onAdd={(names, level) => props.onAddReaders(parseNames(names, props.readers), level)} />
          <p className="muted small">
            Just looking?{' '}
            <button className="link" onClick={props.onDemo}>
              Add a demo class
            </button>{' '}
            (six made-up readers with a week of readings, marked “demo”).
          </p>
        </div>
        <div className="card">
          <h3>Your readers ({props.readers.length})</h3>
          {props.readers.length === 0 ? (
            <p className="muted">No readers yet.</p>
          ) : (
            <ul className="reader-list">
              {props.readers.map((p) => (
                <li key={p.id}>
                  <Avatar p={p} size={30} />
                  <b>{p.name}</b>
                  <select value={p.level} onChange={(e) => props.onReaders(props.readers.map((x) => (x.id === p.id ? { ...x, level: Number(e.target.value) as Level } : x)))} aria-label={`${p.name}'s level`}>
                    {([1, 2, 3, 4] as Level[]).map((l) => (
                      <option key={l} value={l}>
                        Level {l}
                      </option>
                    ))}
                  </select>
                  <button
                    className="del-btn"
                    onClick={async () => {
                      if (await ask({ title: `Remove ${p.name}?`, body: 'Their reading records stay until you clear the reading history.', confirm: 'Remove', danger: true }))
                        props.onReaders(props.readers.filter((x) => x.id !== p.id));
                    }}
                    aria-label={`Remove ${p.name}`}
                  >
                    Remove
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}

function SettingsView(props: TeacherProps) {
  const [dialog, ask] = useConfirm();
  const exportCsv = () => {
    const blob = new Blob([recordsToCsv(props.records)], { type: 'text/csv' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `wren-reading-records-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const nanoText =
    props.device === 'available'
      ? 'Ready on this device'
      : props.progress !== null
        ? `Downloading… ${Math.round(props.progress * 100)}%`
        : props.device === 'unavailable'
          ? HANDHELD
            ? 'Chrome on a laptop or desktop only, for now. Here, word help asks Gemini in the cloud (just the tapped word) and answers are checked by rules on this device.'
            : 'Not in this browser. Word help asks Gemini in the cloud (just the tapped word); answers are checked by rules here.'
          : 'Not downloaded yet';
  return (
    <div className="t-body">
      {dialog}
      <div className="gu-grid">
        <div className="card">
          <h3>This device</h3>
          <div className="setup-row">
            <span className={`dot ${props.device === 'available' ? 'on' : props.device === 'unavailable' ? 'na' : 'off'}`} />
            <div>
              <b>Gemini Nano (on-device model)</b>
              <small>{nanoText}</small>
            </div>
            {(props.device === 'downloadable' || props.device === 'downloading') && props.progress === null && (
              <button className="btn btn-primary small" onClick={props.onGetNano}>
                Download
              </button>
            )}
          </div>
          <div className="setup-row">
            <span className={`dot ${props.speechMode === 'device' ? 'on' : props.speechMode === 'cloud' || props.deviceSpeech === 'unavailable' ? 'na' : 'off'}`} />
            <div>
              <b>Microphone</b>
              <small>
                {props.speechMode === 'device' ? 'Listening on this device' : props.deviceSpeech === 'downloadable' ? 'Needs a one-time download' : props.speechMode === 'cloud' ? "Using the browser's speech service" : 'Practice reader (no microphone)'}
                {biasingSupported() && props.speechMode === 'device' ? ' · knows the words on the page' : ''}
              </small>
            </div>
            {props.deviceSpeech === 'downloadable' && (
              <button className="btn btn-primary small" onClick={props.onInstallSpeech}>
                Set up
              </button>
            )}
          </div>
          <div className="radio">
            <label>
              <input type="radio" checked={props.speechMode === 'device'} disabled={props.deviceSpeech !== 'available'} onChange={() => props.onSpeechMode('device')} />
              On this device{' '}
              <small>{props.deviceSpeech === 'unavailable' ? (HANDHELD ? '(Chrome on a laptop only, for now)' : '(not in this browser yet)') : '(voices never leave it)'}</small>
            </label>
            <label>
              <input type="radio" checked={props.speechMode === 'cloud'} disabled={!props.speechSupported} onChange={() => props.onSpeechMode('cloud')} />
              Browser speech service <small>(audio goes to Google or Apple; ask a parent or the school first)</small>
            </label>
            <label>
              <input type="radio" checked={props.speechMode === 'simulated'} onChange={() => props.onSpeechMode('simulated')} />
              Practice reader <small>(no microphone: Wren reads by itself)</small>
            </label>
          </div>
          {HANDHELD && props.speechMode === 'simulated' && props.speechSupported && (
            <p className="hint">To hear a child read on this phone or tablet, choose <b>Browser speech service</b>.</p>
          )}
          <AccentPicker />
        </div>

        <div className="card">
          <h3>Privacy &amp; AI</h3>
          <ul className="plain">
            <li>
              {props.speechMode === 'cloud'
                ? "Voices go to the browser's speech service to become words. Wren saves no audio."
                : 'Voices are heard on this device. Wren saves no audio.'}
            </li>
            <li>Answers and reading mistakes are checked here, never in the cloud.</li>
            <li>The cloud only writes and reads books aloud. A child's name is never sent.</li>
            <li>Names and records stay in this browser. No accounts.</li>
          </ul>
          <div className="row-btns">
            <button className="btn btn-ghost" onClick={props.onShowAI}>
              See how Wren uses AI
            </button>
          </div>
          <label className="switch">
            <input type="checkbox" checked={props.aiDetails} onChange={(e) => props.onAiDetails(e.target.checked)} /> Show where each AI answer came from
          </label>
        </div>

        <div className="card">
          <h3>Records</h3>
          <p className="muted">Every reading, as a spreadsheet.</p>
          <div className="row-btns">
            <button className="btn btn-ghost" onClick={exportCsv} disabled={props.records.length === 0}>
              Download CSV
            </button>
            <button
              className="btn btn-ghost"
              onClick={async () => {
                if (await ask({ title: 'Clear reading history?', body: 'This deletes every reading saved on this device. Download the CSV first if you need it.', confirm: 'Delete records', danger: true })) props.onClear();
              }}
            >
              Clear reading history
            </button>
          </div>
        </div>

        <BenchCard engine={props.engine} device={props.device} />

        {props.demo && (
          <div className="card">
            <h3>Demo controls</h3>
            <p className="muted">Gemini is simulated here. Flip these to see every route.</p>
            <label className="switch">
              <input type="checkbox" checked={props.knobs.nano} onChange={(e) => props.onKnobs({ ...props.knobs, nano: e.target.checked })} /> Gemini Nano on this device
            </label>
            <label className="switch">
              <input type="checkbox" checked={props.knobs.online} onChange={(e) => props.onKnobs({ ...props.knobs, online: e.target.checked })} /> Internet
            </label>
          </div>
        )}
      </div>
    </div>
  );
}

function ErrorAnalysis({ r }: { r: ReadRecord }) {
  const miscues = r.miscues ?? (r.pages ? findMiscues(r.pages, pageTokens) : []);
  if (miscues.length === 0) return null;
  const sum = cueSummary(miscues);
  const tick = (v: boolean | undefined) => (v === undefined ? <span className="muted">–</span> : v ? <span className="good-text">✓</span> : <span className="muted">✗</span>);
  return (
    <div className="card wide table-card">
      <h3>Error analysis</h3>
      <p className="cue-advice">{sum.advice}</p>
      <p className="muted small">
        <b>M</b>eaning: still makes sense? <b>S</b>tructure: still fits the sentence? <b>V</b>isual: looks like the printed word? M and S by Gemini Nano on this device, V in code.
        {sum.substitutions > 0 && ` Substitutions: ${sum.substitutions} · M ${sum.meaning}/${sum.analysed} · S ${sum.structure}/${sum.analysed} · V ${sum.visual}/${sum.substitutions}.`}
        {sum.omissions > 0 && ` Words left out: ${sum.omissions}.`}
      </p>
      <table className="records">
        <thead>
          <tr>
            <th>Printed</th>
            <th>Said</th>
            <th title="Meaning">M</th>
            <th title="Structure">S</th>
            <th title="Visual">V</th>
          </tr>
        </thead>
        <tbody>
          {miscues.map((m, i) => (
            <tr key={i}>
              <td>
                <b>{m.word}</b>
              </td>
              <td>{m.type === 'omission' ? <span className="muted">left out</span> : `“${m.said}”`}</td>
              <td>{m.type === 'omission' ? '' : tick(m.meaning)}</td>
              <td>{m.type === 'omission' ? '' : tick(m.structure)}</td>
              <td>{m.type === 'omission' ? '' : tick(m.visual)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const NAMES = new Set(BUILT_IN.flatMap((s) => s.pages.flatMap((p) => pageTokens(p.text).filter((t) => t.proper).map((t) => t.norm))));

/**
 * The device→cloud→device loop: the class's tricky words (no names, no voices)
 * go to Gemini in the cloud, which writes a practice book that children then
 * read with everything else on the device. Offline, Gemini Nano writes a short one.
 */
function PracticeBook(props: TeacherProps & { words: string[] }) {
  const readerNames = new Set(props.readers.map((p) => p.name.toLowerCase()));
  const [own, setOwn] = useState('');
  const typed = own
    .toLowerCase()
    .split(/[\s,;]+/)
    .map((w) => w.replace(/[^a-z'-]/g, ''))
    .filter(Boolean);
  const words = [...new Set([...typed, ...props.words.filter((w) => w.length >= 3 && !NAMES.has(w) && !readerNames.has(w))])].slice(0, 8);
  const [level, setLevel] = useState<Level>(() => (Math.round(props.readers.reduce((n, p) => n + p.level, 0) / Math.max(1, props.readers.length)) || 1) as Level);
  const [state, setState] = useState<{ busy: boolean; done?: { title: string; where: Where; ms: number }; error?: string }>({ busy: false });
  const canWrite = props.online || props.device === 'available';

  const make = async () => {
    if (words.length === 0) return;
    setState({ busy: true });
    const req = { hero: 'Ada', place: 'school' as const, friend: 'a clever goat', theme: 'trying again', level, practice: words };
    try {
      const r = await props.engine.writeStory(maskRequest(req), !props.online);
      props.onRan(r);
      const story = sanitizeStory(r.data, req, r.where === 'on_device' ? 'on_device' : 'in_cloud', `p-${Date.now().toString(36)}`);
      story.title = story.title.startsWith('Practice') ? story.title : `Practice: ${story.title}`;
      props.onStory(story);
      setState({ busy: false, done: { title: story.title, where: r.where, ms: r.ms } });
    } catch (e) {
      setState({ busy: false, error: e instanceof StoryError ? e.message : 'Could not write the book right now.' });
    }
  };

  return (
    <div className="card wide practice-book">
      <h3>Make a practice book from these words</h3>
      <label className="field">
        <span>Add your own words (optional)</span>
        <input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="e.g. this week's phonics words: ship, shop, fish" maxLength={120} />
      </label>
      {words.length === 0 ? (
        <p className="muted">No tricky words yet this week. Type some words above, or come back after the children have read.</p>
      ) : (
      <p className="muted">
        Wren writes a new Level {level} book that uses <b>{words.join(', ')}</b> again and again, and puts it on every child's shelf. Only these words and the level are sent to
        Gemini in the cloud: no names and no voices. {props.online ? '' : 'Offline, Gemini Nano writes a shorter book on this device.'}
      </p>
      )}
      <div className="row-btns">
        <div className="chips">
          {([1, 2, 3, 4] as Level[]).map((l) => (
            <button key={l} className={`pick ${level === l ? 'on' : ''}`} onClick={() => setLevel(l)}>
              Level {l}
            </button>
          ))}
        </div>
        <button className="btn btn-primary" onClick={() => void make()} disabled={state.busy || !canWrite || words.length === 0}>
          {state.busy ? 'Writing…' : 'Make the book'}
        </button>
      </div>
      {state.done && (
        <p className="good-text">
          “{state.done.title}” is on the shelf. <WhereBadge where={state.done.where} ms={state.done.ms} />
        </p>
      )}
      {state.error && <p className="warn-text">{state.error}</p>}
    </div>
  );
}

/** A phone or tablet (including iPads, which say they're Macs). */
const HANDHELD = typeof navigator !== 'undefined' && (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));

/** The accent of the read-aloud voice, for this device. */
function AccentPicker() {
  const [choice, setChoice] = useState<AccentChoice>(accentChoice);
  const auto = ACCENTS[accentFor(navigator.languages ?? [navigator.language])];
  return (
    <label className="accent-pick">
      <b>Read-aloud accent</b>
      <select
        value={choice}
        onChange={(e) => {
          const v = e.target.value as AccentChoice;
          setAccentChoice(v);
          setChoice(v);
        }}
      >
        <option value="auto">Match this device ({auto})</option>
        {Object.entries(ACCENTS).map(([k, name]) => (
          <option key={k} value={k}>
            {name}
          </option>
        ))}
      </select>
    </label>
  );
}
