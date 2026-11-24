/**
 * On-device storage. Stories (with pictures) go to IndexedDB so the shelf
 * works offline; small things go to localStorage. Nothing here is synced.
 */
import type { AnswerRecord, Miscue, PageRecord } from '../core/record';
import type { Level, Story } from '../core/story';

const DB = 'wren';
const STORE = 'stories';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' });
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = fn(db.transaction(STORE, mode).objectStore(STORE));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function loadStories(): Promise<Story[]> {
  try {
    const all = await tx<Story[]>('readonly', (s) => s.getAll() as IDBRequest<Story[]>);
    return all.sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export async function saveStory(story: Story): Promise<void> {
  try {
    await tx('readwrite', (s) => s.put(story));
  } catch (e) {
    console.warn('[wren] could not save story', e);
  }
}

export async function deleteStory(id: string): Promise<void> {
  try {
    await tx('readwrite', (s) => s.delete(id));
  } catch {
    /* ignore */
  }
}

export function load<T>(key: string, fallback: T): T {
  try {
    const v = localStorage.getItem(key);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function save(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: fine */
  }
}

/* ---------------- progress (for the grown-ups' page) ---------------- */

export interface ReadRecord {
  storyId: string;
  title: string;
  reader: string;
  at: number;
  accuracy: number;
  stars: 1 | 2 | 3;
  questionsRight: number;
  questions: number;
  tricky: string[];
  // running-record detail (added later; older records may not have it)
  level?: Level;
  words?: number;
  correct?: number;
  wcpm?: number | null;
  seconds?: number;
  pages?: PageRecord[];
  answers?: AnswerRecord[];
  /** how the reading was heard: 'simulated' readings are demos, not real data */
  heardBy?: 'device' | 'cloud' | 'simulated';
  /** errors with what the child said; meaning/structure filled in by Gemini Nano on the device */
  miscues?: Miscue[];
}

const PROGRESS = 'wren.progress.v1';

export function loadProgress(): ReadRecord[] {
  return load<ReadRecord[]>(PROGRESS, []);
}

export function addProgress(r: ReadRecord): void {
  save(PROGRESS, [r, ...loadProgress()].slice(0, 300));
}

export function updateProgress(at: number, patch: Partial<ReadRecord>): void {
  save(
    PROGRESS,
    loadProgress().map((r) => (r.at === at ? { ...r, ...patch } : r)),
  );
}

/** Tricky words across all readings, most frequent first. */
export function trickyWords(records: ReadRecord[], reader?: string): { word: string; count: number }[] {
  const m = new Map<string, number>();
  for (const r of records) if (!reader || r.reader === reader) for (const w of r.tricky) m.set(w, (m.get(w) ?? 0) + 1);
  return [...m.entries()].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word));
}

/* ---------------- readers (a class list or a family) ---------------- */

export interface Profile {
  id: string;
  name: string;
  level: Level;
  /** avatar colour index */
  color: number;
  added: number;
}

const READERS = 'wren.readers.v1';

export function loadReaders(): Profile[] {
  return load<Profile[]>(READERS, []);
}

export function saveReaders(list: Profile[]): void {
  save(READERS, list);
}

export function newProfile(name: string, level: Level, existing: Profile[]): Profile {
  return { id: `r${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, level, color: existing.length % 8, added: Date.now() };
}

/** "Ada, Tolu\nMusa" -> ["Ada", "Tolu", "Musa"], tidy and without duplicates */
export function parseNames(text: string, existing: Profile[]): string[] {
  const have = new Set(existing.map((p) => p.name.toLowerCase()));
  const out: string[] = [];
  for (const raw of text.split(/[\n,;]+/)) {
    const n = raw.replace(/^\s*\d+[.)]\s*/, '').replace(/\s+/g, ' ').trim().slice(0, 24);
    if (n && !have.has(n.toLowerCase())) {
      have.add(n.toLowerCase());
      out.push(n);
    }
  }
  return out;
}

export function recordsToCsv(records: ReadRecord[]): string {
  const head = ['date', 'reader', 'story', 'level', 'words', 'accuracy_pct', 'wcpm', 'questions_right', 'questions', 'practise_words', 'heard_by'];
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = records.map((r) =>
    [new Date(r.at).toISOString().slice(0, 16).replace('T', ' '), r.reader, r.title, r.level ?? '', r.words ?? '', Math.round(r.accuracy * 100), r.wcpm ?? '', r.questionsRight, r.questions, r.tricky.join(' '), r.heardBy ?? ''].map(esc).join(','),
  );
  return [head.join(','), ...rows].join('\n');
}
