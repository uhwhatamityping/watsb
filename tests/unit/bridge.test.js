import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';

const root = process.cwd();

function loadClassicScript(relativePath) {
  const source = readFileSync(resolve(root, relativePath), 'utf8');
  window.eval(source);
}

beforeAll(() => {
  loadClassicScript('js/features/bridge.js');
});

describe('bridge helpers under jsdom', () => {
  it('exposes the current version', () => {
    expect(window.Wren.VERSION).toBe('0.18.0');
  });

  it('normalizes server identities', () => {
    const hex = 'c200' + 'ab'.repeat(30);
    expect(window.Wren.normalizeIdentity('0x' + hex.toUpperCase())).toBe(hex);
    expect(window.Wren.validIdentity('0x' + hex)).toBe(true);
    expect(window.Wren.shortIdentity('0x' + hex)).toBe('c200ab…abab');
  });

  it('mirrors the server ranking formula with caps', () => {
    const stats = {
      levelsCleared: 15,
      notesFound: 45,
      shardsFound: 100,
      bestScore: 100000,
      taLevels: 15,
      fullGameBest: 120,
      replays: 12,
      achievements: 32
    };
    expect(window.Wren.rankScoreFrom(stats)).toBe(window.Wren.scoreFor(stats, null));
    expect(window.Wren.rankScoreFrom({ replays: 99 })).toBe(360);
  });

  it('round-trips a replay share code', () => {
    const blob = {
      v: 1,
      id: 'rep-test',
      mode: 'story',
      level: 2,
      frames: [[0, 10, 20, 0, 0, 0]]
    };
    expect(window.Wren.decodeReplay(window.Wren.encodeReplay(blob))).toEqual(blob);
  });

  it('overlays are labelled dialogs that trap focus and restore it on close', async () => {
    const trigger = document.createElement('button');
    trigger.textContent = 'Open';
    document.body.appendChild(trigger);
    trigger.focus();
    const ov = window.Wren.makeOverlay('wrFocusTestOv', 'Focus Test');
    expect(ov.root.getAttribute('role')).toBe('dialog');
    expect(ov.root.getAttribute('aria-modal')).toBe('true');
    expect(ov.root.getAttribute('aria-labelledby')).toBe('wrFocusTestOvTitle');
    expect(ov.titleEl.id).toBe('wrFocusTestOvTitle');
    const first = document.createElement('button');
    first.textContent = 'First';
    const last = document.createElement('button');
    last.textContent = 'Last';
    ov.body.append(first, last);
    ov.open();
    await new Promise((r) => setTimeout(r, 40));
    expect(document.activeElement).toBe(ov.root.querySelector('.wrClose'));

    last.focus();
    const forward = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    ov.root.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(ov.root.querySelector('.wrClose'));

    const backward = new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true });
    ov.root.dispatchEvent(backward);
    expect(backward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(last);

    ov.close();
    expect(ov.root.classList.contains('show')).toBe(false);
    expect(document.activeElement).toBe(trigger);
    ov.root.remove();
    trigger.remove();
  });

  it('setTitle keeps the dialog accessible name in sync', () => {
    const ov = window.Wren.makeOverlay('wrTitleSyncOv', 'One');
    ov.setTitle('Two');
    expect(ov.titleEl.textContent).toBe('Two');
    expect(ov.root.getAttribute('aria-label')).toBe('Two');
    expect(ov.root.getAttribute('aria-labelledby')).toBe('wrTitleSyncOvTitle');
  });
});
