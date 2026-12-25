import { expect, it } from 'vitest';
import { Operation, endings } from '../../src/systems/Operation';
import { DIFFICULTIES, hpScale, speedScale, filterClassic } from '../../src/systems/Modifiers';
import { rankScore } from '../../src/systems/Stats';

it('five distinct endings with Recognition gated on all three tapes', () => {
  expect(Object.keys(endings)).toHaveLength(5);
  const op = new Operation();
  op.zeroDead = true;
  op.choice = 'silence';
  op.tapes = [1, 2];
  expect(op.ending(true)).toBe('carrier'); // incomplete countertone → Transmission
  op.tapes = [1, 2, 3];
  expect(op.ending(true)).toBe('silence'); // Recognition
  op.choice = 'ashes';
  expect(op.ending(true)).toBe('ashes'); // Sacrifice
  op.choice = 'carrier';
  expect(op.ending(true)).toBe('carrier'); // Transmission
  op.zeroDead = false;
  expect(op.ending(true)).toBe('retreat'); // Evacuation
  expect(op.ending(false)).toBe('lost'); // Containment
});

it('difficulty presets scale HP/speed monotonically', () => {
  expect(hpScale('story', 10, false)).toBeLessThan(hpScale('normal', 10, false));
  expect(hpScale('hard', 10, false)).toBeGreaterThan(hpScale('normal', 10, false));
  expect(hpScale('nightmare', 10, false)).toBeGreaterThan(hpScale('hard', 10, false));
  expect(speedScale('nightmare', 10, false, false)).toBeGreaterThan(speedScale('normal', 10, false, false));
  expect(DIFFICULTIES.nightmare.ammoBonus).toBeLessThan(DIFFICULTIES.story.ammoBonus);
});

it('Classic Horror filter converts every spawn to a shambler', () => {
  expect(filterClassic(['boss', 'runner', 'shambler', 'spitter'])).toEqual(['shambler', 'shambler', 'shambler', 'shambler']);
});

it('ranking spans D to S', () => {
  expect(rankScore({ kills: 0, headshots: 0, duration: 9999, tapes: 0 })).toBe('D');
  expect(rankScore({ kills: 300, headshots: 150, duration: 3600, tapes: 3 })).toBe('S');
  expect(rankScore({ kills: 100, headshots: 10, duration: 5400, tapes: 1 })).toBe('C');
});
