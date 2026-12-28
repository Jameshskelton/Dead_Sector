import { afterEach, expect, it, vi } from 'vitest';
import { Game } from '../../src/Game';
import { Signal } from '../../src/render/Signal';
import { Transmission } from '../../src/systems/Transmission';

vi.mock('three', async importOriginal => ({
  ...await importOriginal<typeof import('three')>(),
  WebGLRenderer: class {
    shadowMap = {};
    info = { autoReset: false, reset() {}, render: { calls: 0, triangles: 0 } };
    setPixelRatio() {}
    setSize() {}
    dispose() {}
  },
}));
vi.mock('../../src/systems/Audio', () => ({ AudioSystem: class {
  init() {}
  stop() {}
  pause() {}
  play() {}
  setMusicIntensity() {}
  setVolumes() {}
  setRadioVolume() {}
  setReducedDynamicRange() {}
  setAcousticResolver() {}
  follow() {}
}}));

class ElementStub extends EventTarget {
  children: ElementStub[] = [];
  classList = { add: vi.fn(), remove: vi.fn(), toggle: vi.fn() };
  style = { setProperty: vi.fn() };
  textContent = '';
  onclick?: () => void;
  getContext() { return new Proxy({}, { get: () => () => ({}) }); }
  appendChild(el: ElementStub) { this.children.push(el); }
  replaceChildren() { this.children = []; }
  querySelector() { return this.children[0]; }
  click() { this.onclick?.(); }
  focus() {}
  remove() {}
  requestPointerLock() {}
}

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it('keeps render Signal and Transmission as distinct fields and resizes the render buffer', () => {
  vi.useFakeTimers();
  vi.stubGlobal('localStorage', { getItem: () => null, setItem: vi.fn() });
  const nodes = new Map<string, ElementStub>();
  const element = (id: string) => {
    if (!nodes.has(id)) nodes.set(id, new ElementStub());
    return nodes.get(id)!;
  };
  vi.stubGlobal('document', Object.assign(new EventTarget(), {
    getElementById: element, querySelector: element, body: new ElementStub(), createElement: () => new ElementStub(),
  }));
  vi.stubGlobal('window', Object.assign(new EventTarget(), { innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 }));
  vi.stubGlobal('requestAnimationFrame', () => 0);
  vi.stubGlobal('cancelAnimationFrame', () => {});

  // Regression: duplicate `signal` fields made the Transmission initializer
  // overwrite the render Signal, so Game construction threw
  // "this.signal.resize is not a function".
  const game = new Game(new ElementStub() as unknown as HTMLCanvasElement, { onPhaseChange: vi.fn(), onGameOver: vi.fn() });
  expect(game['signal']).toBeInstanceOf(Signal);
  expect(typeof game['signal'].resize).toBe('function');
  expect(game['transmission']).toBeInstanceOf(Transmission);
  expect(game['transmission']).not.toBe(game['signal']);

  game['signal'].resize(1920, 1080, 'high');
  expect(game['signal'].buffer.width).toBeGreaterThan(0);
  expect(game['signal'].buffer.height).toBeGreaterThan(0);
  expect(game['signal'].buffer.width / game['signal'].buffer.height).toBeCloseTo(1920 / 1080, 2);

  game.start('endless', 42);
  expect(game.phase).toBe('playing');
  game.dispose();
});
