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
      b.setAttribute('aria-haspopup', 'dialog');
      b.addEventListener('click', () => open(f.id));
      row.appendChild(b);
    }
    return row;
  }

  function openPlayerProfile() {
    if (window.WrenRankings && typeof window.WrenRankings.openOwnProfile === 'function') window.WrenRankings.openOwnProfile();
    else Wren.toast('Player profiles are not available yet.', 2);
  }

  function bindTitleButtons() {
    const btn = document.getElementById('tPProf');
    if (!btn || btn.dataset.bound === '1') return;
    btn.dataset.bound = '1';
    btn.addEventListener('click', openPlayerProfile);
  }

  function installTitle() {
    const title = document.getElementById('titleOv');
    if (!title) return false;
    bindTitleButtons();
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
      b.setAttribute('aria-haspopup', 'dialog');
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

  function saveText(s) {
    if (!s) return 'Unavailable';
    if (!s.configured) return 'Server required';
    if (s.state === 'syncing') return 'Syncing… v' + s.version;
    if (s.state === 'synced') return 'Synced · v' + s.version;
    if (s.state === 'conflict') return 'Merging changes…';
    if (s.state === 'error') return 'Sync error';
    if (s.state === 'offline') return 'Offline · reconnect to sync';
    if (s.dirty || s.state === 'queued') return 'Pending write · v' + s.version;
    return 'Ready · v' + s.version;
  }

  function netLine(net) {
    if (!net) return 'Feature layer not loaded.';
    const acc = net.account;
    if (net.mode === 'remote') return 'Online · ' + (acc && acc.state === 'online' ? 'signed in as ' + acc.name : 'connected to SpacetimeDB');
    if (net.mode === 'offline') return 'Offline · reconnect to play online';
    return 'SpacetimeDB is unavailable.';
  }

  function accountBox(net) {
    const acc = net && net.account;
    const box = Wren.el('div', 'wrAccount');
    if (!acc) {
      box.appendChild(Wren.el('p', 'wrHelp', 'The account layer did not load.'));
      return box;
    }

    const head = Wren.el('div', 'wrAccountHead');
    const title = Wren.el('div', null);
    title.innerHTML = '<div class="wrEyebrow">KEEPER ACCOUNT</div><b>' + Wren.esc(acc.name) + '</b>';
    head.appendChild(title);
    const badges = Wren.el('div', 'wrRow');
    const stateText = !acc.configured ? 'SERVER REQUIRED' : acc.state === 'online' ? 'LINKED' : acc.state === 'linking' ? 'LINKING…' : acc.state === 'offline' ? 'OFFLINE' : acc.state === 'error' ? 'CHECK TOKEN' : 'GUEST';
    const pill = Wren.el('span', 'wrNetPill ' + (acc.state === 'online' ? 'ok' : acc.state === 'offline' || acc.state === 'error' ? 'warn' : ''));
    pill.textContent = '● ' + stateText;
    badges.appendChild(pill);
    head.appendChild(badges);
    box.appendChild(head);

    if (!acc.configured) {
      box.appendChild(Wren.el('p', 'wrHelp', 'SpacetimeDB is required. Check docs/SPACETIMEDB.md and reload the game.'));
      return box;
    }

    const meta = Wren.el('p', 'wrMeta');
    meta.textContent = (acc.identity ? 'Identity ' + acc.shortIdentity : 'No identity yet') +
      ' · keeper ' + acc.playerId + (acc.adopted ? ' (recovered)' : '');
    box.appendChild(meta);

    if (acc.error) box.appendChild(Wren.el('p', 'wrMeta wrNote', acc.error));

    if (acc.state === 'linking') {
      box.appendChild(Wren.el('p', 'wrHelp', 'Creating a SpacetimeDB identity and linking this save…'));
      return box;
    }

    if (acc.state === 'online') {
      const row = Wren.el('div', 'wrRow');
      const rename = Wren.el('button', 'wrBtn', 'Rename keeper');
      rename.type = 'button';
      rename.addEventListener('click', () => {
        const input = Wren.el('input', 'wrInput');
        input.type = 'text'; input.maxLength = 24; input.value = acc.name;
        input.setAttribute('aria-label', 'Keeper name');
        const save = Wren.el('button', 'wrBtn wrPrimary', 'Save name');
        save.type = 'button';
        box.replaceChildren(input, save);
        const apply = async () => {
          save.disabled = true;
          const r = await window.WrenNet.signIn({ name: input.value, manual: true });
          save.disabled = false;
          Wren.toast(r.ok ? 'Keeper name updated.' : (r.error || 'Could not update the name.'), 3);
          renderStatus();
        };
        save.addEventListener('click', apply);
        input.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
        input.focus();
      });
      const out = Wren.el('button', 'wrBtn wrDanger', 'Sign out');
      out.type = 'button';
      out.addEventListener('click', () => {
        if (out.dataset.armed !== '1') { out.dataset.armed = '1'; out.textContent = 'Tap again to sign out'; return; }
        window.WrenNet.signOut();
        Wren.toast('Signed out. Sign in again to play online.', 2.5);
        renderStatus();
      });
      row.append(rename, out);
      box.appendChild(row);
      box.appendChild(Wren.el('p', 'wrHelp', 'Your identity token is stored on this device. Clearing site data signs you out; signing in again recreates your keeper identity.'));
      return box;
    }

    const row = Wren.el('div', 'wrRow');
    const input = Wren.el('input', 'wrInput');
    input.type = 'text'; input.maxLength = 24; input.value = acc.name || Wren.playerName();
    input.setAttribute('aria-label', 'Keeper name');
    const go = Wren.el('button', 'wrBtn wrPrimary', acc.state === 'signed-out' ? 'Sign in / link save' : 'Retry sign-in');
    go.type = 'button';
    const submit = async () => {
      go.disabled = true;
      const r = await window.WrenNet.signIn({ name: input.value, manual: true });
      go.disabled = false;
      if (r.ok) Wren.toast('Linked as ' + (window.WrenNet.account().name) + '.', 2.5);
      else Wren.toast(r.error || 'Could not link this keeper.', 3.5);
      renderStatus();
    };
    go.addEventListener('click', submit);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
    row.append(input, go);
    box.appendChild(row);
    box.appendChild(Wren.el('p', 'wrHelp', 'A guest identity is created automatically. Signing in links this save profile to it. The game is online-only: if the connection drops, reconnect and retry.'));
    return box;
  }

  function renderStatus() {
    if (!statusBody) return;
    const net = window.WrenNet ? window.WrenNet.status() : null;
    const g = Wren.game();
    const online = g ? g.online() : { online: false, peers: 0, host: false };
    const sharedFriends = window.WrenNet ? window.WrenNet.friends() : [];
    const roomFriends = g && g.friends ? g.friends() : [];
    const saveSync = window.WrenSaveSync ? window.WrenSaveSync.status() : null;
    const known = new Map();
    for (const f of sharedFriends) known.set(String(f.id), f);
    for (const f of roomFriends) if (f && !known.has(String(f.id))) known.set(String(f.id), f);
    const friends = Array.from(known.values());
    statusBody.innerHTML = '';
    const pill = Wren.el('div', 'wrRow');
    pill.innerHTML = '<span class="wrNetPill ' + (net && net.mode === 'remote' ? 'ok' : net && net.mode === 'offline' ? 'warn' : '') + '">' +
      (net && net.mode === 'remote' ? '● ONLINE' : net && net.mode === 'offline' ? '● OFFLINE' : '● NOT CONFIGURED') + '</span>';
    statusBody.appendChild(pill);
    statusBody.appendChild(Wren.el('p', 'wrHelp', netLine(net)));
    statusBody.appendChild(accountBox(net));

    const grid = Wren.el('div', 'wrTiles');
    const tiles = [
      ['Shared board', net && net.configured ? 'Configured' : 'Not configured'],
      ['Server', net && net.mode === 'remote' ? 'Reachable' : 'Unreachable'],
      ['Online room', online.online ? (online.host ? 'Hosting · ' + online.peers + ' peers' : 'Joined · ' + online.peers + ' peers') : 'Not in a room'],
      ['Friends known', friends.length],
      ['Shared friends', sharedFriends.length],
      ['Player save', saveText(saveSync)]
    ];
    for (const [k, v] of tiles) {
      const t = Wren.el('div', 'wrTile');
      t.innerHTML = '<span>' + Wren.esc(k) + '</span><b>' + Wren.esc(String(v)) + '</b>';
      grid.appendChild(t);
    }
    statusBody.appendChild(grid);

    if (net && net.error) statusBody.appendChild(Wren.el('p', 'wrMeta wrNote', 'Last error: ' + net.error));
    if (saveSync && saveSync.error) statusBody.appendChild(Wren.el('p', 'wrMeta wrNote', 'Save sync: ' + saveSync.error));

    if (net && net.configured) {
      statusBody.appendChild(Wren.el('h3', 'wrSub', 'Shared friends · SpacetimeDB'));
      const list = Wren.el('div', 'wrRecent');
      for (const f of sharedFriends) {
        const row = Wren.el('div', 'wrRecentRow');
        row.innerHTML = '<span>' + Wren.esc(f.name) + '</span><small>' + Wren.esc(f.id) + '</small>';
        const remove = Wren.el('button', 'wrBtn wrDanger', 'Remove');
        remove.type = 'button';
        remove.addEventListener('click', async () => {
          if (remove.dataset.armed !== '1') { remove.dataset.armed = '1'; remove.textContent = 'Confirm'; return; }
          remove.disabled = true;
          const res = await window.WrenNet.unlinkFriend(f.id);
          remove.disabled = false;
          Wren.toast(res.ok ? 'Friend removed.' : (res.error || 'Could not remove friend. Reconnect and try again.'), 2.5);
          renderStatus();
        });
        row.appendChild(remove);
        list.appendChild(row);
      }
      if (!sharedFriends.length) list.appendChild(Wren.el('div', 'wrEmpty', 'No shared friends yet. Add a keeper id here or in Rankings → Friends.'));
      statusBody.appendChild(list);
      const addRow = Wren.el('div', 'wrRow');
      const input = Wren.el('input', 'wrInput');
      input.type = 'text'; input.maxLength = 64; input.placeholder = 'Keeper id';
      input.setAttribute('aria-label', 'Friend keeper id');
      const add = Wren.el('button', 'wrBtn wrPrimary', 'Add friend');
      add.type = 'button';
      add.addEventListener('click', async () => {
        add.disabled = true;
        const res = await window.WrenNet.linkFriend(input.value.trim());
        add.disabled = false;
        if (res.ok) input.value = '';
        Wren.toast(res.ok ? 'Friend linked on SpacetimeDB.' : (res.error || 'Could not add friend. Reconnect and try again.'), 2.5);
        renderStatus();
      });
      addRow.append(input, add);
      statusBody.appendChild(addRow);
    }

    const onlineOnly = roomFriends.filter((f) => !sharedFriends.some((s) => String(s.id) === String(f.id)));
    if (onlineOnly.length) {
      statusBody.appendChild(Wren.el('h3', 'wrSub', 'Friends from online rooms'));
      const list = Wren.el('div', 'wrRecent');
      for (const f of onlineOnly) {
        const row = Wren.el('div', 'wrRecentRow');
        row.innerHTML = '<span>' + Wren.esc(f.name) + '</span><small>' + Wren.esc(f.id) + '</small>';
        list.appendChild(row);
      }
      statusBody.appendChild(list);
    }

    statusBody.appendChild(Wren.el('p', 'wrHelp',
      'This build is online-only: the shared board, friends, replays and saves live on SpacetimeDB. If the connection drops, reconnect and retry — see docs/SPACETIMEDB.md.'));

    const row = Wren.el('div', 'wrRow');
    if (net && net.configured) {
      const syncSave = Wren.el('button', 'wrBtn', 'Sync save now');
      syncSave.type = 'button';
      syncSave.disabled = !!(saveSync && saveSync.syncing);
      syncSave.addEventListener('click', async () => {
        syncSave.disabled = true;
        const r = window.WrenSaveSync ? await window.WrenSaveSync.syncNow() : { ok: false };
        syncSave.disabled = false;
        const st = window.WrenSaveSync ? window.WrenSaveSync.status() : null;
        Wren.toast(r && r.ok ? 'Player save synced · v' + (st ? st.version : '') : (st && st.error ? st.error : 'Save sync will retry when online.'), 2.8);
        renderStatus();
      });
      row.appendChild(syncSave);
      const retry = Wren.el('button', 'wrBtn wrPrimary', 'Reconnect and retry');
      retry.type = 'button';
      retry.addEventListener('click', async () => {
        retry.disabled = true;
        const r = await window.WrenNet.flush();
        retry.disabled = false;
        Wren.toast(r.sent ? r.sent + ' synced.' : r.error ? r.error : 'Reconnect and try again.', 2.5);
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

  function openStatus() {
    renderStatus();
    statusOv.open();
    if (window.WrenNet && window.WrenNet.configured) {
      window.WrenNet.refreshFriends().then(renderStatus).catch(() => {});
    }
  }

  // ---- global behaviour ----------------------------------------------------
  statusOv.onClose(() => statusOv.close());
  statusBody = statusOv.body;

  // Escape closes the top-most feature overlay through its close() API so
  // focus returns to the opener and close listeners run consistently.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    const shown = Array.from(document.querySelectorAll('.wrOv.show'));
    if (!shown.length) return;
    e.stopPropagation();
    e.preventDefault();
    const top = shown[shown.length - 1];
    const api = Wren._overlays && Wren._overlays[top.id];
    if (api && typeof api.close === 'function') api.close();
    else {
      top.classList.remove('show');
      if (!document.querySelector('.wrOv.show')) document.body.classList.remove('wrModal');
      Wren.emit('overlayclose', { id: top.id });
    }
  }, true);

  Wren.on('netstatus', () => { if (statusOv.root.classList.contains('show')) renderStatus(); });
  Wren.on('account', () => { if (statusOv.root.classList.contains('show')) renderStatus(); });
  Wren.on('save:status', () => { if (statusOv.root.classList.contains('show')) renderStatus(); });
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
