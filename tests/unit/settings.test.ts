import { describe, it, expect, beforeEach } from 'vitest';
import { loadScores, saveScore, type ScoreEntry } from '../../src/core/Settings';

function makeStorage(): { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void } {
  const store = new Map<string, string>();
  return {
    getItem: (k) => (store.has(k) ? store.get(k)! : null),
    setItem: (k, v) => void store.set(k, v),
  };
}

const entry = (wave: number, kills: number): ScoreEntry => ({
  wave, kills, headshots: 0, points: 0, duration: 0, date: '2024-01-01',
});

describe('score persistence', () => {
  beforeEach(() => {
    (globalThis as unknown as { localStorage: unknown }).localStorage = makeStorage();
  });

  it('starts empty', () => {
    expect(loadScores()).toEqual([]);
  });

  it('saves and reloads a score', () => {
    saveScore(entry(5, 40));
    const scores = loadScores();
    expect(scores).toHaveLength(1);
    expect(scores[0].wave).toBe(5);
  });

  it('sorts by wave desc then kills desc', () => {
    saveScore(entry(3, 99));
    saveScore(entry(7, 10));
    saveScore(entry(3, 50));
    const scores = loadScores();
    expect(scores[0].wave).toBe(7);
    expect(scores[1].wave).toBe(3);
    expect(scores[1].kills).toBeGreaterThan(scores[2].kills);
  });

  it('trims to 10 entries', () => {
    for (let i = 0; i < 15; i++) saveScore(entry(i, i));
    expect(loadScores()).toHaveLength(10);
  });
});
it('keeps valid scores when other rows are damaged',()=>{
  const score=entry(3,9);
  localStorage.setItem('deadsector.scores.v1',JSON.stringify([null,{...score,wave:'<b>'},score]));
  expect(loadScores()).toEqual([score]);
});
