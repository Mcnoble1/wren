import { describe, expect, it } from 'vitest';
import { pcmToWav } from './narrate';
import { POLICY } from '../core/policy';

describe('read-aloud audio', () => {
  it('wraps Gemini PCM in a playable WAV header at the right rate', async () => {
    const pcm = btoa(String.fromCharCode(1, 0, 2, 0, 3, 0));
    const wav = pcmToWav(pcm, 'audio/L16;codec=pcm;rate=24000');
    const v = new DataView(await wav.arrayBuffer());
    const tag = (o: number) => String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3));
    expect(wav.type).toBe('audio/wav');
    expect(wav.size).toBe(44 + 6);
    expect([tag(0), tag(8), tag(12), tag(36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect(v.getUint32(24, true)).toBe(24000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(v.getUint32(40, true)).toBe(6);
  });

  it('is a cloud job with no child data', () => {
    expect(POLICY.narrate.route).toBe('ONLY_IN_CLOUD');
    expect(POLICY.narrate.childData).toBe(false);
  });
});
