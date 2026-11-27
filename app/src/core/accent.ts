/**
 * The accent of the read-aloud voice. Chosen per device: by default from the
 * device's region (en-NG reads like a Nigerian teacher, en-GB like a British
 * one), and a teacher or parent can change it in Grown-ups → This device.
 */
export const ACCENTS = {
  neutral: 'Neutral',
  NG: 'Nigerian',
  GH: 'Ghanaian',
  KE: 'Kenyan',
  ZA: 'South African',
  IN: 'Indian',
  GB: 'British',
  US: 'American',
  AU: 'Australian',
} as const;
export type Accent = keyof typeof ACCENTS;
export type AccentChoice = Accent | 'auto';

const KEY = 'wren.accent.v1';

/** The accent for the device's region, or neutral when there's no matching one. */
export function accentFor(langs: readonly string[]): Accent {
  for (const l of langs) {
    const region = /^en-([A-Z]{2})$/i.exec(l)?.[1]?.toUpperCase();
    if (region && region in ACCENTS) return region as Accent;
  }
  return 'neutral';
}

export function accentChoice(): AccentChoice {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'auto' || (v && v in ACCENTS)) return v as AccentChoice;
  } catch {
    /* private mode */
  }
  return 'auto';
}

export function setAccentChoice(a: AccentChoice): void {
  try {
    localStorage.setItem(KEY, a);
  } catch {
    /* private mode */
  }
}

export function currentAccent(): Accent {
  const c = accentChoice();
  if (c !== 'auto') return c;
  return accentFor(typeof navigator === 'undefined' ? [] : (navigator.languages ?? [navigator.language]));
}

/** The line of the voice instructions about accent. */
export function accentLine(a: Accent): string {
  return a === 'neutral' ? 'Speak in clear, neutral English.' : `Speak in a ${ACCENTS[a]} English accent.`;
}

/** A stable file name for one line in one accent (same in the browser and the recording script). */
export function voiceId(accent: Accent, text: string): string {
  const s = `${accent}|${text}`;
  let a = 0x811c9dc5;
  let b = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x5bd1e995) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}
