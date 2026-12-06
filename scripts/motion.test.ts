import assert from 'node:assert/strict';
import { test } from 'node:test';
import { coverDisplacement, pointerTilt, scrollProgress } from '../src/motion/math.ts';
import { mountPortfolioMotion } from '../src/motion/controller.ts';

test('scroll progress handles short pages and browser overscroll', () => {
  assert.equal(scrollProgress(0, 700, 900), 0);
  assert.equal(scrollProgress(100, 900, 900), 0);
  assert.equal(scrollProgress(-50, 3000, 1000), 0);
  assert.equal(scrollProgress(1000, 3000, 1000), .5);
  assert.equal(scrollProgress(2100, 3000, 1000), 1);
});

test('cover motion reverses around viewport center and never uncovers the image edge', () => {
  for (const height of [80, 160, 300, 640]) {
    assert.equal(coverDisplacement(450 - height / 2, height, 900), 0);
    const below = coverDisplacement(900, height, 900);
    const above = coverDisplacement(-height, height, 900);
    assert.ok(below < 0 && above > 0);
    assert.equal(above, -below);
    assert.ok(Math.abs(above) < height * .0375);
    assert.ok(Math.abs(above) <= 10);
  }
  assert.equal(coverDisplacement(0, 0, 900), 0);
  assert.equal(coverDisplacement(0, 300, 0), 0);
});

test('pointer motion is neutral at center and clamped after leaving a card', () => {
  assert.deepEqual(pointerTilt(200, 100, 400, 200), { x: 0, y: 0, lightX: 50, lightY: 50 });
  assert.deepEqual(pointerTilt(-200, 600, 400, 200), { x: -2, y: -2, lightX: 0, lightY: 100 });
  assert.deepEqual(pointerTilt(500, -10, 400, 200), { x: 2, y: 2, lightX: 100, lightY: 0 });
  assert.deepEqual(pointerTilt(10, 10, 0, 0), { x: 0, y: 0, lightX: 50, lightY: 50 });
});

test('changing reduced motion at runtime removes observers, events and queued frames', () => {
  const saved = new Map<string, PropertyDescriptor | undefined>();
  const mediaListeners = new Set<() => void>();
  const eventListeners = new Set<unknown>();
  const frames = new Map<number, FrameRequestCallback>();
  const styles = new Map<string, string>();
  let frameId = 0, activeObservers = 0;
  const media = {
    matches: true,
    addEventListener: (_: string, callback: () => void) => mediaListeners.add(callback),
    removeEventListener: (_: string, callback: () => void) => mediaListeners.delete(callback),
  };
  const events = () => ({
    addEventListener: (_: string, callback: unknown) => eventListeners.add(callback),
    removeEventListener: (_: string, callback: unknown) => eventListeners.delete(callback),
  });
  class Observer {
    active = true;
    constructor() { activeObservers++; }
    observe() {}
    unobserve() {}
    disconnect() { if (this.active) { activeObservers--; this.active = false; } }
  }
  const scope = {
    dataset: {} as Record<string, string>,
    style: { setProperty: (name: string, value: string) => styles.set(name, value), removeProperty: (name: string) => styles.delete(name) },
    querySelector: () => null,
    querySelectorAll: () => [],
    ...events(),
  };
  const replacements = {
    window: { ...events(), matchMedia: (query: string) => query.includes('prefers-reduced-motion') ? media : { ...media, matches: false }, IntersectionObserver: Observer, ResizeObserver: Observer, innerHeight: 900, innerWidth: 390, scrollY: 0 },
    document: { ...events(), visibilityState: 'visible', documentElement: { scrollHeight: 3000 } },
    IntersectionObserver: Observer,
    ResizeObserver: Observer,
    requestAnimationFrame: (callback: FrameRequestCallback) => { const id = ++frameId; frames.set(id, callback); return id; },
    cancelAnimationFrame: (id: number) => frames.delete(id),
  };
  try {
    for (const [key, value] of Object.entries(replacements)) {
      saved.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
      Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
    }
    const stop = mountPortfolioMotion(scope as unknown as HTMLElement);
    assert.equal(scope.dataset.motion, 'reduced');
    assert.equal(activeObservers, 0);
    assert.equal(frames.size, 0);
    media.matches = false;
    mediaListeners.forEach(callback => callback());
    assert.equal(scope.dataset.motion, 'full');
    assert.equal(activeObservers, 3);
    assert.equal(frames.size, 1);
    const [id, callback] = [...frames][0];
    frames.delete(id); callback(0);
    assert.equal(frames.size, 0, 'no perpetual animation loop while the page is idle');
    assert.equal(styles.get('--scroll-progress'), '0.0000');
    media.matches = true;
    mediaListeners.forEach(callback => callback());
    assert.equal(scope.dataset.motion, 'reduced');
    assert.equal(activeObservers, 0);
    assert.equal(eventListeners.size, 0);
    assert.equal(styles.size, 0);
    media.matches = false;
    mediaListeners.forEach(callback => callback());
    stop();
    assert.equal(activeObservers, 0);
    assert.equal(eventListeners.size, 0);
    assert.equal(mediaListeners.size, 0);
    assert.equal(frames.size, 0);
    assert.deepEqual(scope.dataset, {});
  } finally {
    for (const [key, descriptor] of saved) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
