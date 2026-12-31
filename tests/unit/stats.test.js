import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';

const root = process.cwd();
const store = new Map();

function loadClassicScript(relativePath) {
  const source = readFileSync(resolve(root, relativePath), 'utf8');
  window.eval(source);
}

function tileValue(label) {
  const tiles = Array.from(document.querySelectorAll('#wrStatsOv .wrTile'));
  const tile = tiles.find((t) => t.querySelector('span').textContent === label);
  return tile ? tile.querySelector('b').textContent : null;
}

beforeAll(() => {
  loadClassicScript('js/features/bridge.js');
  window.WrenStore = {
    sget(key, fallback) {
      if (!store.has(key)) return fallback;
      return JSON.parse(store.get(key));
    },
    sset(key, value) {
      store.set(key, JSON.stringify(value));
    }
  };
  window.__game = {
    progress: () => ({
      unlocked: 0,
      cleared: new Array(15).fill(false),
      notes: new Array(15).fill(0),
      best: 0,
      trials: {},
      levels: 15,
      slot: 0
    }),
    sample: () => null
  };
  window.requestAnimationFrame = () => 0;
  loadClassicScript('js/features/stats.js');
});

beforeEach(() => {
  store.clear();
  window.WrenStats.reset();
});

describe('lifetime death counter', () => {
  it('increments on death events, persists, and emits updates', () => {
    const seen = [];
    const off = window.Wren.on('stats:changed', () => seen.push(window.WrenStats.collect().deaths));

    window.Wren.emit('death', { level: 0 });
    window.Wren.emit('death', { level: 2 });
    off();

    expect(window.WrenStats.collect().deaths).toBe(2);
    expect(seen).toEqual([1, 2]);
    expect(JSON.parse(store.get('stats')).deaths).toBe(2);
  });

  it('shows the total on the stats screen and updates it live', () => {
    window.Wren.emit('death', {});
    window.Wren.emit('death', {});
    window.Wren.emit('death', {});

    window.WrenStats.open();
    const ov = document.getElementById('wrStatsOv');
    expect(ov.classList.contains('show')).toBe(true);
    expect(tileValue('Total deaths')).toBe('3');
    expect(ov.querySelector('.wrStatsHero .wrHelp').textContent).toContain('3 total deaths');

    window.Wren.emit('death', {});
    expect(tileValue('Total deaths')).toBe('4');
    expect(ov.querySelector('.wrStatsHero .wrHelp').textContent).toContain('4 total deaths');
  });

  it('resets the lifetime total with the rest of statistics', () => {
    window.Wren.emit('death', {});
    window.WrenStats.reset();
    expect(window.WrenStats.collect().deaths).toBe(0);
  });
});
