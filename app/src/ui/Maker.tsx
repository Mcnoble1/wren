import { useState } from 'react';
import { picturePrompt } from '../core/prompts';
import { LEVELS, maskRequest, sanitizeStory, StoryError, type Level, type Place, type Story, type StoryRequest } from '../core/story';
import type { Engine, Ran, Settings, Where } from '../engine/types';
import { WhereBadge } from './Chrome';
import { SceneArt } from './Scene';

const PLACES: { id: Place; label: string; props: Story['pages'][number]['scene']['props'] }[] = [
  { id: 'market', label: 'Market', props: ['stall', 'sun'] },
  { id: 'school', label: 'School', props: ['book', 'tree'] },
  { id: 'home', label: 'Home', props: ['house', 'pot'] },
  { id: 'road', label: 'Bus stop', props: ['bus', 'sun'] },
  { id: 'farm', label: 'Farm', props: ['hen', 'tree'] },
  { id: 'beach', label: 'Beach', props: ['palm', 'boat'] },
  { id: 'compound', label: 'Compound', props: ['house', 'ball'] },
  { id: 'city', label: 'City', props: ['bus', 'house'] },
];

const THEMES = ['kindness', 'sharing', 'being brave', 'saying sorry', 'helping at home', 'counting', 'making a friend', 'trying again'];

type Stage = { label: string; where?: Where; ms?: number; state: 'wait' | 'doing' | 'done' | 'skip' };

export function Maker(props: {
  engine: Engine;
  settings: Settings;
  online: boolean;
  nano: boolean;
  defaultName: string;
  onRan: (r: Ran<unknown>) => void;
  onCreated: (s: Story) => void;
  onExit: () => void;
}) {
  const { engine, online, nano } = props;
  const [req, setReq] = useState<StoryRequest>({ hero: props.defaultName, place: 'market', friend: 'a little goat', theme: 'kindness', level: 2 });
  const [stages, setStages] = useState<Stage[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const masked = maskRequest(req);
  const canWrite = online || nano;

  const set = (i: number, s: Partial<Stage>) => setStages((prev) => (prev ? prev.map((x, k) => (k === i ? { ...x, ...s } : x)) : prev));

  const create = async () => {
    setError(null);
    setBusy(true);
    const wantPictures = online && props.settings.imagesEnabled;
    setStages([
      { label: `Hiding the name: the cloud sees ${masked.hero}`, state: 'done', where: 'code_on_device' },
      { label: online ? 'Writing the story' : 'Writing a short story (no internet)', state: 'doing' },
      { label: 'Putting the name back', state: 'wait' },
      { label: wantPictures ? 'Drawing the pictures' : 'Using the built-in drawings', state: 'wait' },
    ]);
    try {
      const r = await engine.writeStory(masked, !online);
      props.onRan(r);
      set(1, { state: 'done', where: r.where, ms: r.ms, label: r.where === 'on_device' ? 'Written by Gemini Nano on this computer' : 'Written by Gemini in the cloud' });
      const story = sanitizeStory(r.data, req, r.where === 'on_device' ? 'on_device' : 'in_cloud', `s-${Date.now().toString(36)}`);
      set(2, { state: 'done', where: 'code_on_device' });

      if (wantPictures) {
        set(3, { state: 'doing' });
        const rawPages = (r.data as { pages?: { text?: string }[] }).pages ?? [];
        let drawn = 0;
        let lastWhere: Where = 'built_in';
        let total = 0;
        for (let i = 0; i < story.pages.length; i++) {
          const p = story.pages[i];
          try {
            const pic = await engine.drawPicture(picturePrompt(rawPages[i]?.text ?? p.text.split(req.hero).join('a child'), p.scene.place, p.scene.time));
            props.onRan(pic);
            total += pic.ms;
            if (pic.data) {
              p.image = pic.data;
              drawn += 1;
              lastWhere = pic.where;
            }
          } catch (e) {
            console.info('[wren] picture failed, using the built-in drawing', e);
            break;
          }
          set(3, { label: `Drawing the pictures (${drawn} of ${story.pages.length})` });
        }
        set(3, drawn ? { state: 'done', where: lastWhere, ms: total, label: `Drew ${drawn} pictures` } : { state: 'skip', label: 'Pictures not available: using the built-in drawings' });
      } else {
        set(3, { state: 'skip' });
      }
      props.onCreated(story);
    } catch (e) {
      setStages((prev) => prev?.map((s) => (s.state === 'doing' ? { ...s, state: 'skip' } : s)) ?? null);
      setError(e instanceof StoryError ? e.message : `Could not write a story right now. ${e instanceof Error ? e.message : ''}`.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="maker">
      <header className="reader-head">
        <button className="icon-btn back" onClick={props.onExit} aria-label="Back to the shelf">
          ←
        </button>
        <div className="reader-title">
          <h2>Make a new story</h2>
          <span className="level-tag">About you, where you live, at your level</span>
        </div>
      </header>

      <div className="maker-grid">
        <div className="maker-form">
          <label className="field">
            <span>Who is the hero?</span>
            <input value={req.hero} maxLength={24} onChange={(e) => setReq({ ...req, hero: e.target.value })} placeholder="Your name" />
            <small className="private">This name stays on this computer. The cloud only ever sees {masked.hero}.</small>
          </label>

          <div className="field">
            <span>Where does it happen?</span>
            <div className="places">
              {PLACES.map((p) => (
                <button key={p.id} className={`place ${req.place === p.id ? 'on' : ''}`} onClick={() => setReq({ ...req, place: p.id })} aria-pressed={req.place === p.id}>
                  <SceneArt scene={{ place: p.id, time: 'day', props: p.props, kids: 0 }} />
                  <span>{p.label}</span>
                </button>
              ))}
            </div>
          </div>

          <label className="field">
            <span>Who else is in it?</span>
            <input value={req.friend} maxLength={40} onChange={(e) => setReq({ ...req, friend: e.target.value })} placeholder="a goat, Grandma, a best friend" />
            <small>Use words like “Grandma” or “a goat”, not real names.</small>
          </label>

          <div className="field">
            <span>What is it about?</span>
            <div className="chips">
              {THEMES.map((t) => (
                <button key={t} className={`pick ${req.theme === t ? 'on' : ''}`} onClick={() => setReq({ ...req, theme: t })} aria-pressed={req.theme === t}>
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <span>Reading level</span>
            <div className="chips">
              {([1, 2, 3, 4] as Level[]).map((l) => (
                <button key={l} className={`pick ${req.level === l ? 'on' : ''}`} onClick={() => setReq({ ...req, level: l })} aria-pressed={req.level === l}>
                  {l} · {LEVELS[l].name} <small>({LEVELS[l].ages})</small>
                </button>
              ))}
            </div>
          </div>

          <button className="btn btn-primary big" disabled={busy || !canWrite || !req.hero.trim()} onClick={() => void create()}>
            {busy ? 'Making your story…' : 'Make my story'}
          </button>
          {!canWrite && <p className="warn">No internet and no Gemini Nano on this computer, so a new story can't be written right now. The books on the shelf still work.</p>}
          {!online && nano && <p className="muted">No internet: Gemini Nano will write a shorter story on this computer.</p>}
        </div>

        <aside className="packet">
          <h3>What leaves this computer</h3>
          <pre>{JSON.stringify({ level: masked.level, place: masked.place, friend: masked.friend, theme: masked.theme, hero: masked.hero }, null, 2)}</pre>
          <p className="muted">
            {online ? 'Gemini in the cloud writes the story about ' : 'Nothing: offline, Gemini Nano writes it here about '}
            <code>{masked.hero}</code>. Wren puts <b>{req.hero || 'the name'}</b> back in on this computer.
          </p>
          {stages && (
            <ol className="stages">
              {stages.map((s, i) => (
                <li key={i} className={`stage ${s.state}`}>
                  <span className="tick">{s.state === 'done' ? '✓' : s.state === 'doing' ? '…' : s.state === 'skip' ? '–' : '○'}</span>
                  <span>{s.label}</span>
                  {s.where && s.state === 'done' && <WhereBadge where={s.where} ms={s.ms} />}
                </li>
              ))}
            </ol>
          )}
          {error && <p className="warn">{error}</p>}
        </aside>
      </div>
    </section>
  );
}
