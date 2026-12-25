import { expect, it } from 'vitest';
import { Radio, CHAPTER_LINES } from '../../src/systems/Radio';
import { HORROR_EVENTS, HorrorDirector, eligibleEvents } from '../../src/systems/HorrorEvents';

it('radio queues by priority and never overlaps transmissions', () => {
  const r = new Radio();
  r.say('echo', 'low', 1);
  r.say('command', 'urgent', 3);
  r.update(0.1);
  expect(r.active?.text).toBe('urgent');
  expect(r.history).toHaveLength(1);
  r.update(1); // still playing
  expect(r.active?.text).toBe('urgent');
  r.update(10);
  expect(r.active?.text).toBe('low');
  r.reset();
  expect(r.active).toBeUndefined();
});

it('radio flags interference when a speaker repeats another speaker\'s line', () => {
  const r = new Radio();
  r.say('command', 'We hear you.', 1);
  r.update(0.1);
  r.update(10);
  r.say('echo', 'We hear you.', 1);
  r.update(0.1);
  expect(r.active?.interference).toBe(true);
});

it('chapter lines exist for all eight chapters', () => {
  for (let c = 0; c < 8; c++) expect(CHAPTER_LINES[c]).toBeDefined();
});

it('at least 15 horror events exist and respect chapter/cooldown/once/safe-room rules', () => {
  expect(HORROR_EVENTS.length).toBeGreaterThanOrEqual(15);
  const ids = new Set(HORROR_EVENTS.map(e => e.id));
  expect(ids.size).toBe(HORROR_EVENTS.length);
  const last = new Map<string, number>([['phone', 100]]);
  const fired = new Set(['body-vanishes']);
  const ok = eligibleEvents(HORROR_EVENTS, { chapter: 1, inSafeRoom: false }, last, 100, fired);
  expect(ok.some(e => e.id === 'phone')).toBe(false); // cooldown
  expect(ok.some(e => e.id === 'body-vanishes')).toBe(false); // once
  expect(ok.some(e => e.id === 'elevator')).toBe(false); // chapterMin 4
  expect(eligibleEvents(HORROR_EVENTS, { chapter: 7, inSafeRoom: true }, new Map(), 0, new Set()).length).toBe(0);
});

it('HorrorDirector fires uncommonly and respects cooldowns', () => {
  const d = new HorrorDirector();
  let fired = 0;
  for (let i = 0; i < 200; i++) if (d.tryFire({ chapter: 7, inSafeRoom: false }, () => 0.05)) fired++;
  expect(fired).toBeGreaterThan(0);
  expect(fired).toBeLessThan(100); // probability-gated, not spam
});
