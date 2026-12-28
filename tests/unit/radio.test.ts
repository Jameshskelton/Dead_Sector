import { describe, it, expect } from 'vitest';
import { PortableRadio, FREQUENCIES, TUNE_MIN, TUNE_MAX, TUNE_STEP } from '../../src/systems/Radio';

const ctx = (over: Partial<Parameters<PortableRadio['update']>[1]> = {}): Parameters<PortableRadio['update']>[1] => ({
  location: 'outpost', power: true, exposure: 0, anomalyActive: false,
  deadSurvivors: [], draw: () => 0.5,
  onTransmission: () => {}, ...over,
});

describe('PortableRadio', () => {
  it('has at least 12 frequencies', () => {
    expect(FREQUENCIES.length).toBeGreaterThanOrEqual(12);
    const ids = [...FREQUENCIES.map(f => f.id)];
    expect(ids).toEqual(expect.arrayContaining(['command', 'evacuation', 'hospital', 'maintenance', 'security', 'civilian', 'numbers', 'research', 'weather', 'distress', 'anomalous', 'hidden']));
  });

  it('tuning clamps to the dial range and steps by TUNE_STEP', () => {
    const r = new PortableRadio();
    r.tuned = TUNE_MIN;
    expect(r.tune(-1)).toBe(TUNE_MIN);
    expect(r.tune(TUNE_STEP * 2)).toBeCloseTo(TUNE_MIN + TUNE_STEP * 2, 5);
    r.tuned = TUNE_MAX;
    expect(r.tune(1)).toBe(TUNE_MAX);
  });

  it('stations lock only within tuning tolerance', () => {
    const r = new PortableRadio();
    r.tuned = 88.1;
    expect(r.station()?.id).toBe('command');
    r.tuned = 88.5;
    expect(r.station()).toBeUndefined();
  });

  it('exposure gates hidden frequencies', () => {
    const r = new PortableRadio();
    const hidden = FREQUENCIES.find(f => f.id === 'hidden')!;
    expect(r.signal(hidden, ctx({ exposure: 30 }))).toBe(0);
    expect(r.signal(hidden, ctx({ exposure: 50 }))).toBeGreaterThan(0);
    expect(r.signal(FREQUENCIES.find(f => f.id === 'anomalous')!, ctx({ exposure: 10 }))).toBe(0);
  });

  it('power loss nearly silences power-dependent stations', () => {
    const r = new PortableRadio();
    const command = FREQUENCIES.find(f => f.id === 'command')!;
    expect(r.signal(command, ctx({ power: false }))).toBeLessThan(0.2);
    expect(r.signal(command, ctx({ power: true }))).toBe(1);
  });

  it('anomaly activity degrades reception', () => {
    const r = new PortableRadio();
    const calm = r.signal(FREQUENCIES[0], ctx());
    const haunted = r.signal(FREQUENCIES[0], ctx({ anomalyActive: true }));
    expect(haunted).toBeLessThan(calm);
  });

  it('battery drains and a dead battery will not power on', () => {
    const r = new PortableRadio();
    r.battery = 0.1;
    r.setOn(true);
    r.update(1200, ctx());
    expect(r.battery).toBe(0);
    expect(r.on).toBe(false);
    expect(r.setOn(true)).toBe(false);
  });

  it('speaker toggle is a real state and presets persist', () => {
    const store = new Map<string, string>();
    const radioStore = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) };
    const r = new PortableRadio(radioStore as any);
    expect(r.toggleSpeaker()).toBe(true);
    r.tuned = 94.7;
    expect(r.savePreset()).toBe(true);
    expect(r.presets).toContain(94.7);
    const restored = new PortableRadio(radioStore as any);
    expect(restored.presets).toContain(94.7);
  });

  it('transmissions are captioned through onTransmission and documented', () => {
    const heard: string[] = [];
    const r = new PortableRadio();
    r.setOn(true); r.tuned = 88.1;
    r.update(1, ctx({ onTransmission: (_s, t) => heard.push(t) }));
    expect(heard.length).toBeGreaterThan(0);
    expect(r.discovered.map(d => d.id)).toContain('command');
  });

  it('dead survivors transmit on distress at high exposure', () => {
    const heard: string[] = [];
    const r = new PortableRadio();
    r.setOn(true); r.tuned = 121.1;
    r.update(1, ctx({ exposure: 40, draw: () => 0.1, deadSurvivors: ['SURVIVOR W3 / M4A1'], previousDeath: { x: 12, z: -7 }, onTransmission: (s, t) => heard.push(s + ': ' + t) }));
    expect(heard.some(h => h.startsWith('echo:') && h.includes('SURVIVOR W3') && h.includes('grid 12, -7'))).toBe(true);
  });

  it('high exposure reverses transmissions sometimes', () => {
    const heard: string[] = [];
    const r = new PortableRadio();
    r.setOn(true); r.tuned = 88.1;
    r.update(1, ctx({ exposure: 80, draw: () => 0.1, onTransmission: (_s, t) => heard.push(t) }));
    expect(heard.length).toBeGreaterThan(0);
    // draw 0.1 < 0.3 triggers reversal
    expect(heard[0]).toContain('static');
  });
});
