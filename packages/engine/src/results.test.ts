import { describe, expect, it } from 'vitest';
import { checkLobbyResult, effectivePlacements } from './results.js';

const lobby = { index: 0, entrants: ['a', 'b', 'c'] };

describe('checkLobbyResult', () => {
  it('accepts gaps left by filler players', () => {
    const result = {
      lobbyIndex: 0,
      placements: [
        { entrantId: 'a', placement: 2 },
        { entrantId: 'b', placement: 5 },
        { entrantId: 'c', placement: 8 },
      ],
    };
    expect(checkLobbyResult(lobby, result)).toEqual([]);
  });

  it('reports every problem', () => {
    const result = {
      lobbyIndex: 1,
      placements: [
        { entrantId: 'a', placement: 1 },
        { entrantId: 'a', placement: 2 },
        { entrantId: 'x', placement: 1 },
        { entrantId: 'b', placement: 9 },
      ],
    };
    const problems = checkLobbyResult(lobby, result);
    expect(problems).toEqual([
      'Result is for lobby 2, expected lobby 1.',
      'a has more than one placement.',
      'x is not in this lobby.',
      'Placement 1 is used more than once.',
      'b has placement 9; it must be 1 to 8.',
      'c has no placement.',
    ]);
  });
});

describe('effectivePlacements', () => {
  it('skips fillers and puts no-shows last', () => {
    const result = {
      lobbyIndex: 0,
      placements: [
        { entrantId: 'c', placement: 7 },
        { entrantId: 'a', placement: 2 },
        { entrantId: 'd', noShow: true },
        { entrantId: 'b', placement: 4 },
      ],
    };
    expect(effectivePlacements(result)).toEqual([
      { entrantId: 'a', placement: 1, noShow: false },
      { entrantId: 'b', placement: 2, noShow: false },
      { entrantId: 'c', placement: 3, noShow: false },
      { entrantId: 'd', placement: 4, noShow: true },
    ]);
  });

  it('rejects a no-show that also has a placement, or an entry with neither', () => {
    const result = {
      lobbyIndex: 0,
      placements: [
        { entrantId: 'a', placement: 1, noShow: true },
        { entrantId: 'b' },
        { entrantId: 'c', placement: 3 },
      ],
    };
    expect(checkLobbyResult(lobby, result)).toEqual([
      'a is a no-show and cannot also have a placement.',
      'b needs a placement or must be marked as a no-show.',
    ]);
  });
});
