import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Level, Story } from './core/story';
import { demoClass } from './data/demoClass';
import { BUILT_IN } from './data/stories';
import { readFirebaseEnv } from './engine/config';
import { createDemoEngine, type DemoKnobs } from './engine/demoEngine';
import { deviceSpeechStatus, installDeviceSpeech, speechSupported, type DeviceSpeech, type SpeechMode } from './engine/speech';
import { findMiscues, type Miscue } from './core/record';
import { isSightWord } from './core/sightWords';
import { pageTokens } from './core/text';
import { addProgress, updateProgress, deleteStory, load, loadProgress, loadReaders, loadStories, newProfile, parseNames, save, saveReaders, saveStory, type Profile, type ReadRecord } from './engine/store';
import { DEFAULT_SETTINGS, type DeviceStatus, type Engine, type Ran, type Settings } from './engine/types';
import { HowItWorks, type LogEntry } from './ui/Chrome';
import { Maker } from './ui/Maker';
import { Avatar, Shelf, WhoReading } from './ui/Home';
import { Reader } from './ui/Reader';
import { Teacher } from './ui/Teacher';
import { CloseButton } from './ui/Modal';

type Screen = { name: 'who' } | { name: 'shelf' } | { name: 'read'; story: Story } | { name: 'make' } | { name: 'teacher'; tab?: 'class' | 'settings' };

const READER_KEY = 'wren.reader.v1';
const SPEECH_KEY = 'wren.speech.v1';
const AI_KEY = 'wren.aidetails.v1';

function initialReaders(): Profile[] {
  const list = loadReaders();
  const current = load<string>(READER_KEY, '');
  // Readers from before profiles existed become profiles.
  if (current && !list.some((p) => p.name === current)) {
    const next = [...list, newProfile(current, 1, list)];
    saveReaders(next);
    return next;
  }
  return list;
}

export default function App() {
  const env = useMemo(() => readFirebaseEnv(), []);
  const [knobs, setKnobs] = useState<DemoKnobs>({ nano: true, online: true });
  const knobsRef = useRef(knobs);
  knobsRef.current = knobs;

  const [engine, setEngine] = useState<Engine | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [device, setDevice] = useState<DeviceStatus>('unavailable');
  const [progress, setProgress] = useState<number | null>(null);
  const [netOnline, setNetOnline] = useState(typeof navigator === 'undefined' ? true : navigator.onLine);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [deviceSpeech, setDeviceSpeech] = useState<DeviceSpeech>('unavailable');
  const [speechMode, setSpeechMode] = useState<SpeechMode>(() => load<SpeechMode>(SPEECH_KEY, 'simulated'));
  const [readers, setReaders] = useState<Profile[]>(initialReaders);
  const [aiDetails, setAiDetails] = useState<boolean>(() => load(AI_KEY, false));
  const [mine, setMine] = useState<Story[]>([]);
  const [reader, setReader] = useState<string>(() => load(READER_KEY, ''));
  const profile = readers.find((p) => p.name === reader);
  const [screen, setScreen] = useState<Screen>(() => (profile ? { name: 'shelf' } : { name: 'who' }));
  const [records, setRecords] = useState<ReadRecord[]>(() => loadProgress());
  const [log, setLog] = useState<LogEntry[]>([]);
  const [showHow, setShowHow] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const logId = useRef(0);

  const demo = !env;
  const online = demo ? knobs.online && netOnline : netOnline;

  // Engine: real Firebase AI Logic if configured, otherwise the demo.
  useEffect(() => {
    let cancelled = false;
    if (!env) {
      setEngine(createDemoEngine(() => knobsRef.current));
      return;
    }
    import('./engine/firebaseEngine')
      .then(({ createFirebaseEngine }) => createFirebaseEngine(env))
      .then((e) => !cancelled && setEngine(e))
      .catch((e) => {
        console.error(e);
        if (!cancelled) {
          setEngineError(`Firebase could not start (${e instanceof Error ? e.message : String(e)}). Running the demo instead.`);
          setEngine(createDemoEngine(() => knobsRef.current));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [env]);

  // Wake Gemini Nano once at start, so the first word a child taps doesn't wait for the model to load.
  const warmed = useRef(false);
  useEffect(() => {
    if (!engine || device !== 'available' || warmed.current || engine.kind !== 'firebase') return;
    warmed.current = true;
    void engine.explainWord('sun', 'The sun is hot.', 1).catch(() => undefined);
  }, [engine, device]);

  useEffect(() => {
    if (!engine) return;
    void engine.deviceStatus().then(setDevice);
    void engine.settings().then(setSettings);
  }, [engine, knobs]);

  useEffect(() => {
    const on = () => setNetOnline(true);
    const off = () => setNetOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  // On-device speech: use it whenever it's ready.
  useEffect(() => {
    void deviceSpeechStatus().then((s) => {
      setDeviceSpeech(s);
      if (s === 'available' && load<SpeechMode | null>(SPEECH_KEY, null) === null) setSpeechMode('device');
    });
  }, []);

  useEffect(() => {
    void loadStories().then(setMine);
  }, []);

  const onRan = useCallback((r: Ran<unknown>) => {
    logId.current += 1;
    const id = logId.current;
    setLog((l) => [{ id, job: r.job, where: r.where, ms: r.ms, at: Date.now(), sent: r.sent }, ...l].slice(0, 200));
  }, []);

  const getNano = async () => {
    if (!engine) return;
    setProgress(0);
    try {
      await engine.prepareDevice((p) => setProgress(p));
    } catch (e) {
      setToast(`Gemini Nano could not be downloaded: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      setProgress(null);
      setDevice(await engine.deviceStatus());
    }
  };

  const installSpeech = async () => {
    setDeviceSpeech('downloading');
    const ok = await installDeviceSpeech();
    const s = await deviceSpeechStatus();
    setDeviceSpeech(s);
    if (ok && s === 'available') chooseSpeech('device');
    else setToast("On-device listening couldn't be set up in this browser. A grown-up can change this in Setup & privacy.");
  };

  const chooseSpeech = (m: SpeechMode) => {
    setSpeechMode(m);
    save(SPEECH_KEY, m);
  };

  const chooseReader = (name: string) => {
    setReader(name);
    save(READER_KEY, name);
  };

  const updateReaders = (list: Profile[]) => {
    setReaders(list);
    saveReaders(list);
  };

  const addReaders = (names: string[], level: Level) => {
    if (names.length === 0) return;
    let list = readers;
    for (const n of names) list = [...list, newProfile(n, level, list)];
    updateReaders(list);
    if (names.length === 1) {
      chooseReader(names[0]);
      setScreen({ name: 'shelf' });
    }
  };

  // After a reading: Gemini Nano judges each substitution (meaning, grammar), on the device only.
  const analyseErrors = async (at: number, miscues: Miscue[]) => {
    if (!engine) return;
    const out = [...miscues];
    let changed = false;
    for (let i = 0, n = 0; i < out.length && n < 12; i++) {
      const m = out[i];
      if (m.type !== 'substitution') continue;
      // One- or two-letter fragments are usually the microphone, not the child: not analysed.
      if (m.said.length < 3 && !isSightWord(m.said)) continue;
      n += 1;
      try {
        const r = await engine.analyseMiscue(m.sentence, m.word, m.said);
        onRan(r);
        if (!r.data) break;
        out[i] = { ...m, ...r.data };
        changed = true;
      } catch (e) {
        console.info('[wren] error analysis failed', e);
        break;
      }
    }
    if (changed) {
      updateProgress(at, { miscues: out });
      setRecords(loadProgress());
    }
  };

  // A ready-made class so judges and first-time visitors see the teacher's view straight away.
  const loadDemo = () => {
    const d = demoClass();
    const have = new Set(readers.map((p) => p.name));
    updateReaders([...readers, ...d.readers.filter((p) => !have.has(p.name))]);
    save('wren.progress.v1', [...d.records, ...loadProgress()].slice(0, 300));
    setRecords(loadProgress());
    setScreen({ name: 'teacher' });
  };

  const home = () => setScreen(profile ? { name: 'shelf' } : { name: 'who' });

  const stories = useMemo(() => [...mine, ...BUILT_IN], [mine]);

  const setupNeeded = !demo && (device === 'downloadable' || device === 'downloading' || progress !== null);

  return (
    <div className="app">
      <header className="top">
        <button className="logo" onClick={home} aria-label="Wren home">
          <Logo />
          <span>Wren</span>
        </button>
        {profile && screen.name !== 'teacher' && screen.name !== 'who' && (
          <button className="reader-chip" onClick={() => setScreen({ name: 'who' })} title="Switch reader">
            <Avatar p={profile} size={30} />
            <span>{profile.name}</span>
          </button>
        )}
        <div className="top-gap" />
        {demo && (
          <span className="chip chip-demo" title="No Firebase project is configured, so Gemini is simulated. Everything else is real.">
            Demo mode
          </span>
        )}
        {setupNeeded && (
          <button className="chip chip-warn" onClick={() => setScreen({ name: 'teacher', tab: 'settings' })}>
            {progress !== null ? `Getting Wren ready… ${Math.round(progress * 100)}%` : 'Finish setup'}
          </button>
        )}
        {!online && <span className="chip chip-warn">Offline</span>}
        <nav className="top-actions">
          <button className="btn btn-ghost" onClick={() => setScreen({ name: 'teacher' })}>
            <span className="lbl-long">Teachers &amp; parents</span>
            <span className="lbl-short">Grown-ups</span>
          </button>
        </nav>
      </header>

      {engineError && <div className="banner warn">{engineError}</div>}
      {speechMode === 'simulated' && screen.name === 'read' && (
        <div className="banner">
          <b>Practice mode:</b> Wren reads the page by itself.{' '}
          {deviceSpeech === 'available' ? (
            <button className="link" onClick={() => chooseSpeech('device')}>
              Use the microphone
            </button>
          ) : deviceSpeech === 'downloadable' ? (
            <button className="link" onClick={() => void installSpeech()}>
              Set up the microphone
            </button>
          ) : deviceSpeech === 'downloading' ? (
            <span>Setting up the microphone…</span>
          ) : (
            <button className="link" onClick={() => setScreen({ name: 'teacher', tab: 'settings' })}>
              Choose how to listen
            </button>
          )}
        </div>
      )}

      <main>
        {!engine ? (
          <p className="muted center">Getting ready…</p>
        ) : screen.name === 'read' ? (
          <Reader
            key={screen.story.id}
            story={screen.story}
            engine={engine}
            speechMode={speechMode}
            strictness={settings.strictness}
            reader={reader}
            onRan={onRan}
            onDone={(r) => {
              const miscues = r.pages ? findMiscues(r.pages, pageTokens) : [];
              addProgress({ ...r, miscues });
              setRecords(loadProgress());
              void analyseErrors(r.at, miscues);
              onRan({ job: 'follow', where: speechMode === 'cloud' ? 'in_cloud' : 'code_on_device', ms: 0, data: null });
            }}
            onExit={home}
            onSpeechError={(m) => setToast(m)}
            prefetch={device === 'available'}
            aiDetails={aiDetails}
          />
        ) : screen.name === 'make' ? (
          <Maker
            engine={engine}
            settings={settings}
            online={online}
            nano={device === 'available'}
            defaultName={reader}
            onRan={onRan}
            onCreated={(s) => {
              void saveStory(s);
              setMine((m) => [s, ...m]);
              setScreen({ name: 'read', story: s });
            }}
            onExit={home}
          />
        ) : screen.name === 'teacher' ? (
          <Teacher
            key={screen.tab ?? 'class'}
            initialTab={screen.tab}
            engine={engine}
            online={online}
            onRan={onRan}
            onStory={(s) => {
              void saveStory(s);
              setMine((m) => [s, ...m]);
            }}
            readers={readers}
            records={records}
            onReaders={updateReaders}
            onUpdateRecord={(at, patch) => {
              updateProgress(at, patch);
              setRecords(loadProgress());
            }}
            onAddReaders={addReaders}
            onRead={(p) => {
              chooseReader(p.name);
              setScreen({ name: 'shelf' });
            }}
            aiDetails={aiDetails}
            onAiDetails={(on) => {
              setAiDetails(on);
              save(AI_KEY, on);
            }}
            onShowAI={() => setShowHow(true)}
            device={device}
            progress={progress}
            onGetNano={() => void getNano()}
            speechMode={speechMode}
            deviceSpeech={deviceSpeech}
            speechSupported={speechSupported()}
            onSpeechMode={chooseSpeech}
            onInstallSpeech={() => void installSpeech()}
            demo={demo}
            knobs={knobs}
            onKnobs={setKnobs}
            onClear={() => {
              save('wren.progress.v1', []);
              setRecords([]);
            }}
            onExit={home}
            onDemo={loadDemo}
          />
        ) : screen.name === 'who' || !profile ? (
          <WhoReading
            readers={readers}
            records={records}
            onPick={(p) => {
              chooseReader(p.name);
              setScreen({ name: 'shelf' });
            }}
            onAdd={(names, level) => addReaders(parseNames(names, readers), level)}
            onTry={() => addReaders(parseNames('Guest', readers).length ? ['Guest'] : [], 1)}
            onDemo={loadDemo}
          />
        ) : (
          <Shelf
            stories={stories}
            profile={profile}
            records={records}
            onOpen={(story) => setScreen({ name: 'read', story })}
            onMake={() => setScreen({ name: 'make' })}
            onSwitch={() => setScreen({ name: 'who' })}
            onDelete={(s) => {
              void deleteStory(s.id);
              setMine((m) => m.filter((x) => x.id !== s.id));
            }}
          />
        )}
      </main>

      {showHow && <HowItWorks log={log} onClose={() => setShowHow(false)} />}
      {toast && (
        <div className="toast" role="alert">
          <span>{toast}</span>
          <CloseButton className="on-dark" onClick={() => setToast(null)} />
        </div>
      )}
      <ToastTimer toast={toast} clear={() => setToast(null)} />
    </div>
  );
}

function ToastTimer({ toast, clear }: { toast: string | null; clear: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clear, 5000);
    return () => clearTimeout(t);
  }, [toast, clear]);
  return null;
}

function Logo() {
  return (
    <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
      <path d="M7 24 Q4 12 12 9 L10 16Z" fill="#7a4a2a" />
      <ellipse cx="21" cy="24" rx="13" ry="10" fill="#a0673a" />
      <circle cx="29" cy="16" r="7" fill="#a0673a" />
      <path d="M35 16 l5 1.5 -5 1.5Z" fill="#f2a93b" />
      <circle cx="30.5" cy="14.5" r="1.4" fill="#1f2a44" />
      <path d="M14 24 Q21 31 29 24" stroke="#f1e3c6" strokeWidth="2" fill="none" strokeLinecap="round" />
      <path d="M18 34 l-1 4 M24 34 l1 4" stroke="#1f2a44" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
