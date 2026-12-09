import { describe, expect, it } from 'vitest';
import { EngineError } from './errors.js';
import { lobbySizes, splitIntoLobbies } from './lobbies.js';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `s${i + 1}`);

describe('lobbySizes', () => {
  it('uses the fewest lobbies, as even as possible', () => {
    expect(lobbySizes(64)).toEqual([8, 8, 8, 8, 8, 8, 8, 8]);
    expect(lobbySizes(20)).toEqual([7, 7, 6]);
    expect(lobbySizes(9)).toEqual([5, 4]);
    expect(lobbySizes(8)).toEqual([8]);
    expect(lobbySizes(3)).toEqual([3]);
  });

  it('rejects empty fields and bad lobby sizes', () => {
    expect(() => lobbySizes(0)).toThrow(EngineError);
    expect(() => lobbySizes(10, 1)).toThrow(EngineError);
  });
});

describe('splitIntoLobbies', () => {
  it('snakes seeds across lobbies', () => {
    const lobbies = splitIntoLobbies(ids(16), { method: 'snake' });
    expect(lobbies.map((l) => l.entrants)).toEqual([
      ['s1', 's4', 's5', 's8', 's9', 's12', 's13', 's16'],
      ['s2', 's3', 's6', 's7', 's10', 's11', 's14', 's15'],
    ]);
  });

  it('respects uneven lobby sizes and seats everyone once', () => {
    const lobbies = splitIntoLobbies(ids(20), { method: 'snake' });
    expect(lobbies.map((l) => l.entrants.length)).toEqual([7, 7, 6]);
    expect(new Set(lobbies.flatMap((l) => l.entrants)).size).toBe(20);
  });

  it('shuffles reproducibly from a seed', () => {
    const a = splitIntoLobbies(ids(24), { method: 'random', seed: 42 });
    const b = splitIntoLobbies(ids(24), { method: 'random', seed: 42 });
    const c = splitIntoLobbies(ids(24), { method: 'random', seed: 43 });
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect(new Set(a.flatMap((l) => l.entrants)).size).toBe(24);
  });

  it('requires a seed for random assignment and unique entrants', () => {
    expect(() => splitIntoLobbies(ids(8), { method: 'random' })).toThrow(EngineError);
    expect(() => splitIntoLobbies(['a', 'a'], { method: 'snake' })).toThrow(EngineError);
  });
});
