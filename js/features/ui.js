/* v0.18.0 menus and overlays: title entries, pause entries, a connection
 * panel and shared modal behaviour. Everything here is additive; if a feature
 * module failed to load its entry is simply skipped. */
(function () {
  'use strict';
  const Wren = window.Wren;
  if (!Wren) return;

  const FEATURES = [
    { id: 'replay', icon: '🎞', name: 'Replays', hot: false, has: () => !!window.WrenReplay },
    { id: 'timeattack', icon: '⏱', name: 'Time Attack', hot: true, has: () => !!window.WrenTimeAttack },
    { id: 'stats', icon: '📊', name: 'Stats', hot: false, has: () => !!window.WrenStats },
    { id: 'achievements', icon: '🏆', name: 'Achievements', hot: false, has: () => !!window.WrenAchievements },
    { id: 'rankings', icon: '🌐', name: 'Rankings', hot: false, has: () => !!window.WrenRankings }
  ];

  function open(id) {
    if (id === 'status') { openStatus(); return; }
    const f = FEATURES.find((x) => x.id === id);
    if (!f || !f.has()) { Wren.toast('That feature is not available yet.', 2); return; }
    if (id === 'replay') window.WrenReplay.open();
    else if (id === 'timeattack') window.WrenTimeAttack.open();
    else if (id === 'stats') window.WrenStats.open();
    else if (id === 'achievements') window.WrenAchievements.open();
    else if (id === 'rankings') window.WrenRankings.open();
  }

  // ---- title entries -------------------------------------------------------
  function buildRow() {
    const row = Wren.el('div', 'wrEntryRow');
    row.id = 'wrTitleRow';
    for (const f of FEATURES) {
      if (!f.has()) continue;
      const b = Wren.el('button', 'wrEntry' + (f.hot ? ' wrHot' : ''), f.icon + ' ' + f.name);
      b.type = 'button';
      b.setAttribute('aria-label', f.name);
      b.addEventListener('click', () => open(f.id));
      row.appendChild(b);
    }
    return row;
  }

  function installTitle() {
    const title = document.getElementById('titleOv');
    if (!title) return false;
    if (document.getElementById('wrTitleRow')) { refreshTitle(); return true; }
    const row = buildRow();
    const anchor = document.getElementById('tHtmlMsg') || document.getElementById('tHtml');
    if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(row, anchor.nextSibling);
    else title.appendChild(row);
    refreshTitle();
    return true;
  }

  function refreshTitle() {
    const title = document.getElementById('titleOv');
    if (!title) return;
    const row = document.getElementById('wrTitleRow');
    if (!row) return;
    // Re-evaluate availability (modules load in order) without rebuilding.
    const available = FEATURES.filter((f) => f.has()).length;
    row.hidden = available < 2;
    row.querySelectorAll('button').forEach((b, i) => {
      const f = FEATURES.filter((x) => x.has())[i];
      if (!f) { b.hidden = true; return; }
      b.hidden = false;
      b.textContent = f.icon + ' ' + f.name;
    });
  }

  // ---- pause entries -------------------------------------------------------
  function installPause() {
    const pause = document.getElementById('pauseOv');
    if (!pause || document.getElementById('wrPauseRow')) return !!pause;
    const panel = pause.querySelector('.panel') || pause;
    const row = Wren.el('div', 'wrEntryRow');
    row.id = 'wrPauseRow';
    const defs = [
      { id: 'replay', icon: '🎞', name: 'Replay Theater', has: () => !!window.WrenReplay },
      { id: 'timeattack', icon: '⏱', name: 'Time Attack', has: () => !!window.WrenTimeAttack },
      { id: 'stats', icon: '📊', name: 'Statistics', has: () => !!window.WrenStats },
      { id: 'rankings', icon: '🌐', name: 'Rankings', has: () => !!window.WrenRankings }
    ];
    for (const f of defs) {
      if (!f.has()) continue;
      const b = Wren.el('button', 'wrEntry', f.icon + ' ' + f.name);
      b.type = 'button';
      b.addEventListener('click', () => open(f.id));
      row.appendChild(b);
    }
    if (row.children.length) {
      const scroll = panel.querySelector('.scroll');
      if (scroll && scroll.parentNode) scroll.parentNode.insertBefore(row, scroll);
      else panel.appendChild(row);
    }
    return true;
  }

  // ---- connection / status panel -----------------------------------------
  const statusOv = Wren.makeOverlay('wrStatusOv', 'Connection');
  let statusBody = null;

  function netLine(net) {
    if (!net) return 'Feature layer not loaded.';
    if (net.mode === 'remote') return 'Online · connected to SpacetimeDB';
    if (net.mode === 'offline') return 'Offline · ' + net.queued + ' queued for later';
    return 'Local only · this device and your online-room friends';
  }

  function renderStatus() {
    if (!statusBody) return;
    const net = window.WrenNet ? window.WrenNet.status() : null;
    const g = Wren.game();
    const online = g ? g.online() : { online: false, peers: 0, host: false };
    const friends = g && g.friends ? g.friends() : [];
    statusBody.innerHTML = '';
    const pill = Wren.el('div', 'wrRow');
    pill.innerHTML = '<span class="wrNetPill ' + (net && net.mode === 'remote' ? 'ok' : net && net.mode === 'offline' ? 'warn' : '') + '">' +
      (net && net.mode === 'remote' ? '● ONLINE' : net && net.mode === 'offline' ? '● OFFLINE' : '● LOCAL') + '</span>';
    statusBody.appendChild(pill);
    statusBody.appendChild(Wren.el('p', 'wrHelp', netLine(net)));

    const grid = Wren.el('div', 'wrTiles');
    const tiles = [
      ['Shared board', net && net.configured ? 'Configured' : 'Not configured'],
      ['Writes waiting', net ? net.queued : 0],
      ['Online room', online.online ? (online.host ? 'Hosting · ' + online.peers + ' peers' : 'Joined · ' + online.peers + ' peers') : 'Not in a room'],
      ['Friends known', friends.length]
    ];
    for (const [k, v] of tiles) {
      const t = Wren.el('div', 'wrTile');
      t.innerHTML = '<span>' + Wren.esc(k) + '</span><b>' + Wren.esc(String(v)) + '</b>';
      grid.appendChild(t);
    }
    statusBody.appendChild(grid);

    if (net && net.error) statusBody.appendChild(Wren.el('p', 'wrMeta wrNote', 'Last error: ' + net.error));

    if (friends.length) {
      statusBody.appendChild(Wren.el('h3', 'wrSub', 'Friends from online rooms'));
      const list = Wren.el('div', 'wrRecent');
      for (const f of friends) {
        const row = Wren.el('div', 'wrRecentRow');
        row.innerHTML = '<span>' + Wren.esc(f.name) + '</span><small>' + Wren.esc(f.id) + '</small>';
        list.appendChild(row);
      }
      statusBody.appendChild(list);
    }

    statusBody.appendChild(Wren.el('p', 'wrHelp',
      'This build is offline-first: every feature works on this device. To share boards and replays, point the game at a SpacetimeDB instance — see docs/SPACETIMEDB.md.'));

    const row = Wren.el('div', 'wrRow');
    if (net && net.configured) {
      const retry = Wren.el('button', 'wrBtn wrPrimary', 'Retry queued writes');
      retry.type = 'button';
      retry.addEventListener('click', async () => {
        retry.disabled = true;
        const r = await window.WrenNet.flush();
        retry.disabled = false;
        Wren.toast(r.sent ? r.sent + ' sent.' : 'Nothing could be sent yet.', 2);
        renderStatus();
      });
      row.appendChild(retry);
    }
    const close = Wren.el('button', 'wrBtn', 'Close');
    close.type = 'button';
    close.addEventListener('click', () => statusOv.close());
    row.appendChild(close);
    statusBody.appendChild(row);
  }

  function openStatus() { renderStatus(); statusOv.open(); }

  // ---- global behaviour ----------------------------------------------------
  statusOv.onClose(() => statusOv.close());
  statusBody = statusOv.body;

  // Escape closes the top-most feature overlay before the game sees the key.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    const shown = document.querySelectorAll('.wrOv.show');
    if (!shown.length) return;
    e.stopPropagation();
    e.preventDefault();
    shown[shown.length - 1].classList.remove('show');
    if (!document.querySelector('.wrOv.show')) document.body.classList.remove('wrModal');
    Wren.emit('overlayclose', { id: shown[shown.length - 1].id });
  }, true);

  Wren.on('netstatus', () => { if (statusOv.root.classList.contains('show')) renderStatus(); });
  Wren.on('connectivity', (d) => {
    if (window.WrenNet && d && d.online) window.WrenNet.flush().catch(() => {});
    if (statusOv.root.classList.contains('show')) renderStatus();
  });

  window.WrenUI = {
    open, openStatus, refreshTitle,
    features: () => FEATURES.filter((f) => f.has()).map((f) => f.id)
  };

  // Feature scripts run in a fixed order; retry briefly so the row always
  // reflects whichever modules actually loaded.
  let tries = 0;
  (function boot() {
    const okTitle = installTitle();
    installPause();
    tries++;
    if ((!okTitle || !document.getElementById('wrPauseRow')) && tries < 40) setTimeout(boot, 100);
    else refreshTitle();
  })();
})();
