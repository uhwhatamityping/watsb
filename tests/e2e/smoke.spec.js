'use strict';
const { test, expect } = require('@playwright/test');

function collectErrors(page) {
  const errors = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  page.on('pageerror', (err) => errors.push(err.message));
  return errors;
}

async function bootToTitle(page) {
  await page.goto('/index.html');
  await page.waitForFunction(() => !!window.__game);
  const state = await page.evaluate(() => window.__game.getState().state);
  if (state === 'intro') await page.evaluate(() => window.__game.skipIntro());
  await expect(page.locator('#titleOv')).toHaveClass(/show/);
}

test('title boots, starts Adventure, and moves', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await expect(page.locator('#wrTitleRow')).toBeVisible();

  await page.locator('#tPlay').click();
  await expect(page.locator('#playOv')).toHaveClass(/show/);
  await page.locator('#playBtn').click();

  await page.waitForFunction(() => {
    const g = window.__game;
    if (!g) return false;
    const s = g.sample();
    return s && s.state && s.state !== 'title' && s.state !== 'boot';
  });

  const before = await page.evaluate(() => window.__game.sample());
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(600);
  await page.keyboard.up('ArrowRight');
  const after = await page.evaluate(() => window.__game.sample());

  expect(after.time).toBeGreaterThan(before.time);
  expect(after.x).toBeGreaterThan(before.x);
  expect(errors).toEqual([]);
});

test('player profile button opens the profile editor directly', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await expect(page.locator('#tPProf')).toBeVisible();
  await page.locator('#tPProf').click();
  await expect(page.locator('#wrProfileOv')).toHaveClass(/show/);
  await page.locator('#wrProfileOv').getByRole('button', { name: 'Edit profile' }).click();
  await expect(page.locator('#wrProfileOv').locator('textarea')).toBeVisible();
  await page.locator('#wrProfileOv').getByRole('button', { name: 'Cancel' }).click();
  await expect(page.locator('#wrProfileOv')).toHaveClass(/show/);
  await page.locator('#wrProfileOv').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#wrProfileOv')).not.toHaveClass(/show/);

  expect(errors).toEqual([]);
});

test('title feature overlays open and close', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.locator('#wrStatsOv')).toHaveClass(/show/);
  await page.locator('#wrStatsOv').getByRole('button', { name: 'Close' }).click();
  await expect(page.locator('#wrStatsOv')).not.toHaveClass(/show/);

  await page.getByRole('button', { name: 'Achievements', exact: true }).click();
  await expect(page.locator('#wrAchOv')).toHaveClass(/show/);
  await page.locator('#wrAchOv').getByRole('button', { name: 'Close' }).click();

  expect(errors).toEqual([]);
});

test('fast dialog types out and any input finishes the line before advancing', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: false }));
  await expect(page.locator('#dlg')).toHaveClass(/show/);
  await expect.poll(() => page.evaluate(() => {
    const s = window.__game.getState();
    return s.dialogTyping && s.dialogShown > 0 && s.dialogShown < s.dialogTotal;
  })).toBe(true);
  const first = await page.evaluate(() => {
    const s = window.__game.getState();
    return { line: s.dialog, shown: s.dialogShown, total: s.dialogTotal, full: s.dialogFull, text: document.getElementById('dText').textContent };
  });
  expect(first.full.length).toBeGreaterThan(20);
  expect(first.text.length).toBeLessThan(first.full.length);

  // A hold finishes the typing animation once and does not auto-advance through lines.
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialogTyping)).toBe(false);
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowRight');
  const held = await page.evaluate(() => {
    const s = window.__game.getState();
    return { line: s.dialog, text: document.getElementById('dText').textContent, full: s.dialogFull };
  });
  expect(held.line).toBe(first.line);
  expect(held.text).toBe(held.full);

  // Pressing again advances to the next line.
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialog)).toBe(first.line + 1);

  // Pointer press finishes the next line, then a second press advances it.
  await page.waitForTimeout(380);
  await page.mouse.click(220, 120);
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialogTyping)).toBe(false);
  expect(await page.evaluate(() => window.__game.getState().dialog)).toBe(first.line + 1);
  await page.waitForTimeout(380);
  await page.mouse.click(220, 120);
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialog)).toBe(first.line + 2);

  // Any touch control button works the same way.
  await page.waitForTimeout(380);
  await page.evaluate(() => {
    const e = new Event('touchstart', { bubbles: true, cancelable: true });
    e.changedTouches = [];
    document.getElementById('bL').dispatchEvent(e);
  });
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialogTyping)).toBe(false);
  expect(await page.evaluate(() => window.__game.getState().dialog)).toBe(first.line + 2);
  await page.waitForTimeout(380);
  await page.evaluate(() => {
    const e = new Event('touchstart', { bubbles: true, cancelable: true });
    e.changedTouches = [];
    document.getElementById('bR').dispatchEvent(e);
  });
  await expect.poll(() => page.evaluate(() => window.__game.getState().dialog)).toBe(first.line + 3);
  expect(errors).toEqual([]);
});

test('breadcrumb trail renders during play and persists its settings toggle', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.locator('#tSet').click();
  await expect(page.locator('#setOv')).toHaveClass(/show/);
  await page.waitForTimeout(380);
  await expect(page.locator('#setCrumb')).toContainText('Breadcrumb trail: on');
  await page.locator('#setCrumb').click();
  await expect(page.locator('#setCrumb')).toContainText('Breadcrumb trail: off');
  expect(await page.evaluate(() => window.__game.getState().breadcrumbsOn)).toBe(false);
  expect(await page.evaluate(() => window.WrenStore.get('save', null).opts.breadcrumbs)).toBe(false);
  await page.locator('#setBack').click();

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(450);
  await page.keyboard.up('ArrowRight');
  expect(await page.evaluate(() => window.__game.getState().crumbs)).toBe(0);

  await page.evaluate(() => window.__game.exitToTitle());
  await page.locator('#tSet').click();
  await page.waitForTimeout(380);
  await page.locator('#setCrumb').click();
  await expect(page.locator('#setCrumb')).toContainText('Breadcrumb trail: on');
  expect(await page.evaluate(() => window.WrenStore.get('save', null).opts.breadcrumbs)).toBe(true);
  await page.locator('#setBack').click();

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.keyboard.down('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__game.getState().crumbs)).toBeGreaterThan(0);
  await page.keyboard.up('ArrowRight');
  await expect.poll(() => page.evaluate(() => window.__game.getState().crumbs), { timeout: 9000 }).toBe(0);
  expect(errors).toEqual([]);
});

test('mystery dye mixes owned cloak and lantern looks and persists', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.locator('#tSkin').click();
  await expect(page.locator('#shopOv')).toHaveClass(/show/);
  await expect(page.locator('#shMystery')).toBeVisible();
  await expect(page.locator('#shMystery')).toHaveText('Mystery dye');

  await page.evaluate(() => {
    window.__game.wear('cloak', 'cloak_ember');
    window.__game.wear('lantern', 'lantern_jade');
  });
  await page.waitForTimeout(380);
  await page.locator('#shMystery').click();
  await expect.poll(() => page.evaluate(() => {
    const look = window.__game.getState().look;
    return [look.cloak, look.lantern];
  })).toEqual(['', '']);
  const saved = await page.evaluate(() => window.WrenStore.get('save', null).profiles[0].look);
  expect(saved.cloak).toBe('');
  expect(saved.lantern).toBe('');

  await page.waitForTimeout(380);
  await page.locator('#shMystery').click();
  await expect.poll(() => page.evaluate(() => {
    const look = window.__game.getState().look;
    return [look.cloak, look.lantern];
  })).toEqual(['cloak_ember', 'lantern_jade']);
  expect(errors).toEqual([]);
});

test('pause shows a tiny frozen snapshot of the current level', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  await page.keyboard.down('ArrowRight');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowRight');

  await page.evaluate(() => window.__game.pause(true));
  await expect(page.locator('#pauseOv')).toBeVisible();
  const snap = async () => page.evaluate(() => {
    const p = document.getElementById('pausePrev');
    const d = p.getContext('2d').getImageData(0, 0, p.width, p.height).data;
    let ink = 0, sum = 0;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] > 0) { ink++; sum = (sum + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7) % 2147483647; }
    }
    const r = p.getBoundingClientRect();
    return { w: p.width, h: p.height, ink, sum, cssW: r.width, cssH: r.height };
  });
  const first = await snap();
  expect(first.w).toBeGreaterThan(0);
  expect(first.ink).toBeGreaterThan(first.w * first.h * 0.5);
  expect(first.sum).toBeGreaterThan(0);
  expect(first.cssH).toBeLessThanOrEqual(140);

  await page.waitForTimeout(400);
  const second = await snap();
  expect(second.sum).toBe(first.sum);
  expect(await page.evaluate(() => window.__game.getState().paused)).toBe(true);

  await page.evaluate(() => window.__game.pause(false));
  await expect(page.locator('#pauseOv')).not.toBeVisible();
  expect(errors).toEqual([]);
});

test('title coin counter shows total collected coins and ignores spending', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await expect(page.locator('#tCoinLbl')).toBeVisible();
  await expect(page.locator('#tCoinTxt')).toHaveText('Coins collected: 0');

  await page.evaluate(() => {
    window.WrenShards.creditLevel({ mode: 'story', level: 0, shards: 20 });
    window.WrenShards.buy('boots_red');
  });
  await expect(page.locator('#tCoinTxt')).toHaveText('Coins collected: 20');
  expect(await page.evaluate(() => window.__game.getState().coinsCollected)).toBe(20);
  expect(await page.evaluate(() => window.__game.getState().shardBalance)).toBe(5);

  await page.evaluate(() => window.__game.lang('es'));
  await expect(page.locator('#tCoinTxt')).toHaveText('Monedas recogidas: 20');
  await page.evaluate(() => window.__game.lang('en'));
  await page.evaluate(() => window.__game.exitToTitle());
  await expect(page.locator('#tCoinTxt')).toHaveText('Coins collected: 20');
  expect(errors).toEqual([]);
});

test('boss fight draws a health bar above the boss and shrinks it with damage', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => window.__game.startMode(14, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  await page.evaluate(() => window.__game.warp(142, 4));
  await page.waitForFunction(() => window.__game.getState().state === 'story');
  await page.evaluate(() => window.__game.advance(true));
  await page.waitForFunction(() => {
    const b = window.__game.getState().boss;
    return b && b.active && b.bar;
  });
  await page.waitForTimeout(900);

  const sampleBar = () => page.evaluate(() => {
    const s = window.__game.getState(), bar = s.boss.bar, view = s.view;
    const cv = document.getElementById('c'), g = cv.getContext('2d');
    const px = (x, y) => Array.from(g.getImageData(Math.round(x / view[0] * cv.width), Math.round(y / view[1] * cv.height), 1, 1).data).slice(0, 3);
    return { maxHp: s.boss.maxHp, hp: s.boss.hp, bar, left: px(bar.x + 8, bar.y + 5), right: px(bar.x + bar.w - 6, bar.y + 5) };
  });
  const full = await sampleBar();
  expect(full.maxHp).toBe(3);
  expect(full.bar.max).toBe(3);
  expect(full.bar.hp).toBe(3);
  expect(full.bar.w).toBe(64);
  expect(full.bar.h).toBe(8);
  expect(full.left).toEqual([201, 182, 255]);
  expect(full.right).toEqual([201, 182, 255]);

  await page.evaluate(() => { window.__game.sim.lv().boss.hp = 1; });
  await page.waitForFunction(() => {
    const b = window.__game.getState().boss;
    return b && b.bar && b.bar.hp === 1;
  });
  const low = await sampleBar();
  expect(low.left).toEqual([255, 138, 138]);
  expect(low.right).toEqual([74, 58, 90]);
  expect(errors).toEqual([]);
});

test('coin rain falls and bounces when a level is cleared', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  expect(await page.evaluate(() => window.__game.getState().coinRain.active)).toBe(false);

  await page.evaluate(() => window.__game.clear());
  await expect.poll(() => page.evaluate(() => window.__game.getState().coinRain.active)).toBe(true);
  expect(await page.evaluate(() => window.__game.getState().coinRain.count)).toBe(52);
  await expect(page.locator('#coinRain')).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__game.getState().coinRain.bounces), { timeout: 5000 }).toBeGreaterThan(0);

  const seen = await page.evaluate(() => {
    const cv = document.getElementById('coinRain'), g = cv.getContext('2d'), d = g.getImageData(0, 0, cv.width, cv.height).data;
    let gold = 0;
    for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 24 && d[i] > 150 && d[i + 1] > 90) gold++;
    return { w: cv.width, h: cv.height, gold, state: window.__game.getState().coinRain };
  });
  expect(seen.w).toBeGreaterThan(0);
  expect(seen.gold).toBeGreaterThan(40);
  expect(seen.state.bounces).toBeGreaterThan(0);

  await page.evaluate(() => window.__game.startMode(1, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  expect(await page.evaluate(() => window.__game.getState().coinRain.active)).toBe(false);
  await expect(page.locator('#coinRain')).toBeHidden();
  expect(errors).toEqual([]);
});

test('death counter tracks total deaths on stats and profile screens', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  await page.evaluate(() => {
    for (let i = 0; i < 8 && window.__game.getState().state === 'play'; i++) {
      window.__game.sim.pl.inv = 0;
      window.__game.hurt();
    }
  });
  await expect.poll(() => page.evaluate(() => window.WrenStats.collect().deaths)).toBe(1);

  await page.evaluate(() => window.__game.exitToTitle());
  await page.getByRole('button', { name: 'Stats', exact: true }).click();
  await expect(page.locator('#wrStatsOv')).toHaveClass(/show/);
  const stats = await page.evaluate(() => {
    const root = document.getElementById('wrStatsOv');
    const tile = Array.from(root.querySelectorAll('.wrTile')).find((t) => t.querySelector('span').textContent === 'Total deaths');
    return {
      value: tile ? tile.querySelector('b').textContent : null,
      hero: root.querySelector('.wrStatsHero .wrHelp').textContent
    };
  });
  expect(stats.value).toBe('1');
  expect(stats.hero).toContain('1 total deaths');
  await page.locator('#wrStatsOv').getByRole('button', { name: 'Close' }).click();

  await page.locator('#tPProf').click();
  await expect(page.locator('#wrProfileOv')).toHaveClass(/show/);
  const profileDeaths = await page.evaluate(() => {
    const tile = Array.from(document.querySelectorAll('#wrProfileOv .wrTile')).find((t) => t.querySelector('span').textContent === 'Deaths');
    return tile ? tile.querySelector('b').textContent : null;
  });
  expect(profileDeaths).toBe('1');
  expect(errors).toEqual([]);
});

test('lantern echo follows the last rung bell and survives reload', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  const blank = await page.evaluate(() => {
    const s = window.__game.getState();
    return { bell: s.lastBell, color: s.lastBellColor, echo: s.lanternEcho };
  });
  expect(blank).toEqual({ bell: '', color: '', echo: '' });

  await page.evaluate(() => window.__game.startMode(0, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  await page.evaluate(() => window.__game.clear());
  await page.waitForFunction(() => window.__game.getState().state === 'ring');
  const first = await page.evaluate(() => {
    const s = window.__game.getState();
    const save = window.WrenStore.get('save', null);
    return { bell: s.lastBell, color: s.lastBellColor, echo: s.lanternEcho, saved: save && save.profiles[0] ? save.profiles[0].bell : null };
  });
  expect(first).toEqual({ bell: 'b0', color: '#ffd65a', echo: '#ffd65a', saved: 'b0' });

  await page.evaluate(() => window.__game.startMode(1, 'story', { skipIntro: true }));
  await page.waitForFunction(() => window.__game.getState().state === 'play');
  await page.evaluate(() => window.__game.clear());
  await page.waitForFunction(() => window.__game.getState().state === 'ring');
  const second = await page.evaluate(() => {
    const s = window.__game.getState();
    return { bell: s.lastBell, color: s.lastBellColor, echo: s.lanternEcho };
  });
  expect(second).toEqual({ bell: 'b1', color: '#b8f06a', echo: '#b8f06a' });

  await page.evaluate(() => window.__game.exitToTitle());
  await page.waitForTimeout(350);
  await page.evaluate(async () => {
    if (window.WrenSaveSync) await window.WrenSaveSync.syncNow();
  });
  await page.reload();
  await page.waitForFunction(() => !!window.__game);
  if (await page.evaluate(() => window.__game.getState().state) === 'intro') {
    await page.evaluate(() => window.__game.skipIntro());
  }
  await expect(page.locator('#titleOv')).toHaveClass(/show/);
  const restored = await page.evaluate(() => {
    const s = window.__game.getState();
    return { bell: s.lastBell, echo: s.lanternEcho };
  });
  expect(restored).toEqual({ bell: 'b1', echo: '#b8f06a' });
  expect(errors).toEqual([]);
});

test('feature overlays trap focus, close on Escape, and restore opener focus', async ({ page }) => {
  const errors = collectErrors(page);
  await bootToTitle(page);

  const opener = page.getByRole('button', { name: 'Replays', exact: true });
  await opener.click();
  const ov = page.locator('#wrReplayOv');
  await expect(ov).toHaveClass(/show/);
  await expect(ov).toHaveAttribute('role', 'dialog');
  await expect(ov).toHaveAttribute('aria-modal', 'true');
  await expect(ov).toHaveAttribute('aria-labelledby', 'wrReplayOvTitle');
  await expect(page.locator('#wrReplayOvTitle')).toHaveText('Replay Theater');
  await expect.poll(() => page.evaluate(() => document.getElementById('wrReplayOv').contains(document.activeElement))).toBe(true);

  await page.locator('#wrReplayOv .wrClose').focus();
  await page.keyboard.press('Shift+Tab');
  expect(await page.evaluate(() => {
    const root = document.getElementById('wrReplayOv');
    const items = window.Wren.focusables(root);
    return document.activeElement === items[items.length - 1];
  })).toBe(true);

  await page.keyboard.press('Escape');
  await expect(ov).not.toHaveClass(/show/);
  await expect(opener).toBeFocused();
  expect(errors).toEqual([]);
});
