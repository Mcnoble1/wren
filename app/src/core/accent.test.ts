import { describe, expect, it } from 'vitest';
import { accentFor, accentLine } from './accent';
import { narrationPrompt } from './prompts';

describe('read-aloud accent', () => {
  it('follows the device region, else neutral', () => {
    expect(accentFor(['en-NG'])).toBe('NG');
    expect(accentFor(['fr-FR', 'en-gb'])).toBe('GB');
    expect(accentFor(['en'])).toBe('neutral');
    expect(accentFor(['en-SG'])).toBe('neutral');
  });
  it('is neutral in the prompt unless chosen', () => {
    expect(narrationPrompt('Hi.')).toContain('neutral English');
    expect(narrationPrompt('Hi.')).not.toMatch(/Nigeria/);
    expect(accentLine('KE')).toBe('Speak in a Kenyan English accent.');
  });
});
