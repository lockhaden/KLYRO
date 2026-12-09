import { describe, expect, it } from 'vitest';
import { addPlacement, emptyStats } from './stats.js';
import { compareByTiebreaker } from './tiebreakers.js';

const stats = (...placements: number[]) => {
  const s = emptyStats();
  for (const p of placements) addPlacement(s, p);
  return s;
};

describe('tiebreakers', () => {
  it('counts top fours and first places', () => {
    expect(compareByTiebreaker('top_fours', stats(4, 4), stats(5, 3), 8)).toBeLessThan(0);
    expect(compareByTiebreaker('first_places', stats(1, 8), stats(2, 7), 8)).toBeLessThan(0);
  });

  it('counts back placement by placement', () => {
    expect(compareByTiebreaker('placement_countback', stats(2, 7), stats(3, 6), 8)).toBeLessThan(0);
    expect(compareByTiebreaker('placement_countback', stats(2, 7), stats(7, 2), 8)).toBe(0);
  });

  it('compares the most recent game, then works backwards', () => {
    expect(compareByTiebreaker('recent_games', stats(7, 2), stats(2, 7), 8)).toBeLessThan(0);
    expect(compareByTiebreaker('recent_games', stats(3, 6, 4), stats(5, 2, 4), 8)).toBeGreaterThan(
      0,
    );
    expect(compareByTiebreaker('recent_games', stats(3, 4), stats(3, 4), 8)).toBe(0);
  });
});
