import { useMemo, useState } from 'react';
import { LEVELS, type Level, type Story } from '../core/story';
import type { Profile, ReadRecord } from '../engine/store';
import { SceneArt } from './Scene';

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
        <span>{compact ? 'Add readers' : "Children's first names"}</span>
        <textarea rows={compact ? 2 : 4} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'One name per line, or paste your class list\nAda\nTolu\nMusa'} />
        <small>First names only. They are saved on this computer, nowhere else.</small>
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

  if (props.readers.length === 0)
    return (
      <section className="welcome">
        <div className="welcome-copy">
          <h2>A reading partner for every child</h2>
          <p>
            Children read a book out loud. Wren follows along word by word, helps with hard words and asks about the story. You get a reading record for each
            child: accuracy, words per minute, understanding and the words to practise next.
          </p>
          <ul className="ticks">
            <li>Works on a shared classroom laptop or at home</li>
            <li>Children's voices and answers stay on this computer</li>
            <li>Works without internet once it is set up</li>
          </ul>
        </div>
        <div className="card">
          <h3>Who will read with Wren?</h3>
          <AddReaders onAdd={props.onAdd} />
          <div className="row-btns">
            <button className="btn btn-ghost" onClick={props.onDemo}>
              See a demo class
            </button>
            <button className="link" onClick={props.onTry}>
              Just try it first
            </button>
          </div>
        </div>
      </section>
    );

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
        <button className="who-card add" onClick={() => setAdding((a) => !a)} aria-expanded={adding}>
          <span className="plus">+</span>
          <b>Add a reader</b>
        </button>
      </div>
      {adding && (
        <div className="card narrow">
          <AddReaders
            compact
            onAdd={(n, l) => {
              props.onAdd(n, l);
              setAdding(false);
            }}
          />
        </div>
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
