import { useMemo, useState, type ReactNode } from 'react';
import { LEVELS, type Level, type Story } from '../core/story';
import type { Profile, ReadRecord } from '../engine/store';
import { SceneArt } from './Scene';
import { Dialog } from './Modal';

const AVATAR = ['#e4572e', '#3d5a98', '#2e9e6a', '#c9821b', '#8a4fbf', '#d0467a', '#1f8a9e', '#6b7a1f'];

export function Avatar({ p, size = 56 }: { p: Pick<Profile, 'name' | 'color'>; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.46, background: AVATAR[p.color % AVATAR.length] }} aria-hidden="true">
      {p.name.slice(0, 1).toUpperCase()}
    </span>
  );
}

export function LevelPicker({ value, onChange }: { value: Level; onChange: (l: Level) => void }) {
  return (
    <div className="chips" role="radiogroup" aria-label="Reading level">
      {([1, 2, 3, 4] as Level[]).map((l) => (
        <button key={l} type="button" role="radio" aria-checked={value === l} className={`pick ${value === l ? 'on' : ''}`} onClick={() => onChange(l)}>
          Level {l} <small>{LEVELS[l].name}</small>
        </button>
      ))}
    </div>
  );
}

/** Add one child (home) or a whole class list (school). */
export function AddReaders({ onAdd, compact }: { onAdd: (names: string, level: Level) => void; compact?: boolean }) {
  const [names, setNames] = useState('');
  const [level, setLevel] = useState<Level>(1);
  return (
    <form
      className="add-readers"
      onSubmit={(e) => {
        e.preventDefault();
        if (!names.trim()) return;
        onAdd(names, level);
        setNames('');
      }}
    >
      <label className="field">
        <span>{compact ? 'First names' : "Children's first names"}</span>
        <textarea data-autofocus={compact || undefined} rows={compact ? 3 : 4} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'One name per line, or paste your class list\nAda\nTolu\nMusa'} />
        <small>First names only. Saved on this device, nowhere else.</small>
      </label>
      <div className="field">
        <span>Starting level</span>
        <LevelPicker value={level} onChange={setLevel} />
      </div>
      <button className="btn btn-primary" disabled={!names.trim()}>
        Add {names.split(/[\n,;]+/).filter((n) => n.trim()).length > 1 ? 'readers' : 'reader'}
      </button>
    </form>
  );
}

export function WhoReading(props: { readers: Profile[]; records: ReadRecord[]; onPick: (p: Profile) => void; onAdd: (names: string, level: Level) => void; onTry: () => void; onDemo: () => void }) {
  const [adding, setAdding] = useState(false);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const r of props.records) m.set(r.reader, (m.get(r.reader) ?? 0) + 1);
    return m;
  }, [props.records]);

  if (props.readers.length === 0) return <Landing onAdd={props.onAdd} onTry={props.onTry} onDemo={props.onDemo} />;

  return (
    <section className="who">
      <h2>Who's reading?</h2>
      <div className="who-grid">
        {props.readers.map((p) => (
          <button key={p.id} className="who-card" onClick={() => props.onPick(p)}>
            <Avatar p={p} size={72} />
            <b>{p.name}</b>
            <small>
              Level {p.level} · {counts.get(p.name) ?? 0} {counts.get(p.name) === 1 ? 'book' : 'books'}
            </small>
          </button>
        ))}
        <button className="who-card add" onClick={() => setAdding(true)} aria-haspopup="dialog">
          <span className="plus">+</span>
          <b>Add a reader</b>
        </button>
      </div>
      {adding && (
        <Dialog title="Add readers" onClose={() => setAdding(false)}>
          <AddReaders
            compact
            onAdd={(n, l) => {
              props.onAdd(n, l);
              setAdding(false);
            }}
          />
        </Dialog>
      )}
    </section>
  );
}

/** The next book: unread at the child's level, else the one with the fewest stars. */
export function nextBook(stories: Story[], profile: Profile, records: ReadRecord[]): Story | undefined {
  const mine = records.filter((r) => r.reader === profile.name);
  const best = new Map<string, number>();
  for (const r of mine) best.set(r.storyId, Math.max(best.get(r.storyId) ?? 0, r.stars));
  const atLevel = stories.filter((s) => s.level === profile.level);
  return atLevel.find((s) => !best.has(s.id)) ?? [...atLevel].sort((a, b) => (best.get(a.id) ?? 0) - (best.get(b.id) ?? 0))[0] ?? stories[0];
}

export function Shelf(props: { stories: Story[]; profile: Profile; records: ReadRecord[]; onOpen: (s: Story) => void; onMake: () => void; onDelete: (s: Story) => void; onSwitch: () => void }) {
  const { profile } = props;
  const [level, setLevel] = useState<Level | 0>(0);
  const best = useMemo(() => {
    const m = new Map<string, 1 | 2 | 3>();
    for (const r of props.records) if (r.reader === profile.name) m.set(r.storyId, Math.max(m.get(r.storyId) ?? 0, r.stars) as 1 | 2 | 3);
    return m;
  }, [props.records, profile.name]);
  const next = nextBook(props.stories, profile, props.records);
  const shown = props.stories.filter((s) => (level ? s.level === level : true) && s.id !== next?.id);

  return (
    <section className="shelf">
      <div className="hello">
        <Avatar p={profile} size={64} />
        <div>
          <h2>Hi, {profile.name}!</h2>
          <span className="level-tag">
            Reading at Level {profile.level} · {LEVELS[profile.level].name}
          </span>
        </div>
        <button className="link not-me" onClick={props.onSwitch}>
          Not {profile.name}?
        </button>
      </div>

      {next && (
        <button className="next-book" onClick={() => props.onOpen(next)}>
          <div className="cover">{next.pages[0].image ? <img src={next.pages[0].image} alt="" /> : <SceneArt scene={next.pages[0].scene} />}</div>
          <div className="next-copy">
            <span className="eyebrow">{best.has(next.id) ? 'Read it again' : 'Your next book'}</span>
            <b>{next.title}</b>
            <small>
              Level {next.level} · {next.pages.length} pages
            </small>
            <span className="btn btn-primary big">Start reading</span>
          </div>
        </button>
      )}

      <div className="shelf-head">
        <h3>All books</h3>
        <div className="chips" role="group" aria-label="Filter by level">
          <button className={`pick ${level === 0 ? 'on' : ''}`} onClick={() => setLevel(0)}>
            All
          </button>
          {([1, 2, 3, 4] as Level[]).map((l) => (
            <button key={l} className={`pick ${level === l ? 'on' : ''}`} onClick={() => setLevel(l)}>
              Level {l}
            </button>
          ))}
        </div>
      </div>
      <div className="books">
        <button className="book make" onClick={props.onMake}>
          <span className="plus">+</span>
          <b>Make a book about me</b>
          <small>Your name, your town, your friends</small>
        </button>
        {shown.map((s) => (
          <div key={s.id} className="book-wrap">
            <button className="book" onClick={() => props.onOpen(s)}>
              <div className="cover">{s.pages[0].image ? <img src={s.pages[0].image} alt="" /> : <SceneArt scene={s.pages[0].scene} />}</div>
              <b>{s.title}</b>
              <small>
                Level {s.level} · {s.pages.length} pages{s.origin !== 'built_in' ? ' · new' : ''}
              </small>
              <span className="book-foot">{best.get(s.id) && <span className="mini-stars">{'★'.repeat(best.get(s.id) ?? 0)}</span>}</span>
            </button>
            {s.origin !== 'built_in' && (
              <button className="del" onClick={() => props.onDelete(s)} aria-label={`Delete ${s.title}`}>
                ×
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const MOCK_WORDS = 'Tolu and Mama wait at the bus stop. The road is very busy this morning.'.split(' ');
const MOCK_STATE = (i: number) => (i < 6 ? 'read' : i === 6 ? 'miss' : i === 7 ? 'read' : i === 8 ? 'now' : '');

function ProductShot() {
  return (
    <div className="shot" aria-hidden="true">
      <div className="shot-window">
        <div className="shot-bar">
          <i />
          <i />
          <i />
          <span>Tolu and the Danfo · page 1 of 5</span>
        </div>
        <div className="shot-page">
          <div className="shot-art">
            <SceneArt scene={{ place: 'road', time: 'day', props: ['bus', 'sun'], kids: 1 }} />
          </div>
          <p className="shot-text">
            {MOCK_WORDS.map((w, i) => (
              <span key={i}>
                <span className={`sw sw-${MOCK_STATE(i)}`}>
                  {MOCK_STATE(i) === 'miss' && <em>bag</em>}
                  {w}
                </span>{' '}
              </span>
            ))}
          </p>
        </div>
      </div>
      <div className="shot-card shot-record">
        <div className="shot-who">
          <Avatar p={{ name: 'Tolu', color: 2 }} size={26} />
          <b>Tolu</b>
          <small>Level 2</small>
        </div>
        <div className="shot-acc">
          <b>94%</b>
          <span className="band band-right">Just right</span>
        </div>
        <dl>
          <div>
            <dt>Words / min</dt>
            <dd>52</dd>
          </div>
          <div>
            <dt>Understood</dt>
            <dd>4 of 5</dd>
          </div>
          <div>
            <dt>Said</dt>
            <dd>
              “bag” for <s>bus</s>
            </dd>
          </div>
        </dl>
      </div>
      <div className="shot-card shot-help">
        <b>busy</b>
        <span>full of people and cars</span>
        <small>Gemini Nano · on this device · 180 ms</small>
      </div>
    </div>
  );
}

const STEPS = [
  { n: '1', h: 'A child reads aloud', p: 'Pick a name, pick a book, read. Any hard word is one tap away.' },
  { n: '2', h: 'Wren follows every word', p: 'It catches skips, swaps, sounding out and self-corrections.' },
  { n: '3', h: 'You get the record', p: 'Accuracy, speed, understanding, and what to teach next.' },
];

const FEATURES = [
  { h: 'Running records', p: 'Every mistake, on the page. Print it, or export the class.', icon: 'record' },
  { h: 'Error analysis', p: 'Meaning, structure and visual cues, summed up in one line.', icon: 'msv' },
  { h: 'Books, read aloud', p: "New stories from the class's tricky words, read in a warm Gemini voice.", icon: 'book' },
  { h: 'Private by design', p: "Children's voices and answers stay on the device. No accounts.", icon: 'lock' },
] as const;

const DEVICES = [
  { h: 'Laptop with Chrome', p: 'Gemini Nano runs on the device: instant, free, offline.', tag: 'On device' },
  { h: 'Tablet or phone', p: 'Gemini in the cloud helps with words and books. Answers are still checked on the device.', tag: 'Hybrid' },
  { h: 'No internet', p: 'Reading, records and answer checks keep going.', tag: 'Offline' },
];

function FeatureIcon({ icon }: { icon: (typeof FEATURES)[number]['icon'] }) {
  const paths: Record<string, ReactNode> = {
    record: (
      <>
        <rect x="5" y="3" width="14" height="18" rx="2" />
        <path d="M8.5 8h7M8.5 12h7M8.5 16h4" />
      </>
    ),
    msv: (
      <>
        <path d="M4 12l4 4 8-9" />
        <path d="M14 17h6" />
      </>
    ),
    book: (
      <>
        <path d="M3 5.5C6 4 9 4 12 6c3-2 6-2 9-.5V19c-3-1.5-6-1.5-9 .5-3-2-6-2-9-.5Z" />
        <path d="M12 6v13.5" />
      </>
    ),
    lock: (
      <>
        <rect x="5" y="10.5" width="14" height="10" rx="2" />
        <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
      </>
    ),
  };
  return (
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {paths[icon]}
    </svg>
  );
}

function Landing(props: { onAdd: (names: string, level: Level) => void; onTry: () => void; onDemo: () => void }) {
  const toSetup = () => document.getElementById('setup')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-copy">
          <p className="kicker">Running records for primary classrooms</p>
          <h1>Hear every child read.</h1>
          <p className="hero-sub">
            Children read aloud. Wren listens, helps with hard words, and writes the running record for you.
          </p>
          <div className="hero-ctas">
            <button className="btn btn-primary big" onClick={props.onDemo}>
              See a demo class
            </button>
            <button className="btn btn-ghost big" onClick={toSetup}>
              Set up my class
            </button>
          </div>
          <p className="hero-note">
            Free · no sign-up · laptop, tablet or phone ·{' '}
            <button className="link" onClick={props.onTry}>
              or just read a book
            </button>
          </p>
        </div>
        <ProductShot />
      </section>

      <section className="proof">
        <div>
          <b>94%</b>
          <span>of answers judged right, on the device</span>
        </div>
        <div>
          <b>0</b>
          <span>children's words sent to the cloud</span>
        </div>
        <div>
          <b>Offline</b>
          <span>keeps working without internet</span>
        </div>
      </section>

      <section className="steps">
        <h2>Three steps, one sitting</h2>
        <ol>
          {STEPS.map((s) => (
            <li key={s.n}>
              <span className="step-n">{s.n}</span>
              <h3>{s.h}</h3>
              <p>{s.p}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="features">
        {FEATURES.map((f) => (
          <div key={f.h} className="feature">
            <span className="feature-icon">
              <FeatureIcon icon={f.icon} />
            </span>
            <h3>{f.h}</h3>
            <p>{f.p}</p>
          </div>
        ))}
      </section>

      <section className="devices">
        <h2>Works on what your school already has</h2>
        <div className="device-grid">
          {DEVICES.map((d) => (
            <div key={d.h} className="device">
              <span className="tag">{d.tag}</span>
              <h3>{d.h}</h3>
              <p>{d.p}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="setup" id="setup">
        <div className="setup-copy">
          <h2>Add your class</h2>
          <p>Paste a class list or type first names. Saved on this device only.</p>
          <p className="muted">
            Just looking?{' '}
            <button className="link" onClick={props.onDemo}>
              Open the demo class
            </button>
          </p>
        </div>
        <div className="card">
          <AddReaders onAdd={props.onAdd} />
        </div>
      </section>

      <footer className="landing-foot">
        <span>Wren · built on Firebase AI Logic with Gemini Nano and Gemini</span>
        <a href="https://github.com/Mcnoble1/wren" target="_blank" rel="noreferrer">
          Source on GitHub
        </a>
      </footer>
    </div>
  );
}
