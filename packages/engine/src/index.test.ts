import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION, isSupportedGame } from './index.js';

describe('engine scaffold', () => {
  it('exposes a version for standings snapshots', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });

  it('recognises supported games', () => {
    expect(isSupportedGame('tft')).toBe(true);
    expect(isSupportedGame('lol')).toBe(true);
    expect(isSupportedGame('valorant')).toBe(false);
  });
});
