/* Player-save sync with SpacetimeDB.
 *
 * The game writes its v2 save envelope to the server-backed store first
 * (`storage.js`), then this module mirrors that envelope to the shared
 * `player_save` row, merging campaign progress instead of overwriting it when
 * another device has played. It never blocks gameplay: when the connection
 * drops, edits stay in the hydrated cache and upload after reconnect.
 *
 * Envelope merge rules live in `Wren.mergeSaves` (bridge.js). Server version
 * numbers protect the row from stale writes; on a conflict we pull again,
 * merge, apply (only while safely on the title/intro screens) and retry. */
(function () {
  'use strict';
  const Wren = window.Wren;
  const Store = window.WrenStore;
  if (!Wren || !Store) return;

  const SYNC_KEY = 'save:sync';
  const SAVE_CAP = 1000000;
  const PUSH_DELAY = 1200;
  const RETRY_DELAY = 2000;

  function net() { return window.WrenNet || null; }
  function configured() { return !!(net() && net().configured); }
  function readSync() {
    const m = Store.get(SYNC_KEY, null);
    return m && typeof m === 'object' ? m : {};
  }
  function writeSync(patch) {
    const next = Object.assign({}, readSync(), patch || {});
    next.playerId = next.playerId || Wren.playerId();
    Store.set(SYNC_KEY, next);
    return next;
  }
  function localMeta() {
    const m = Store.get('save:meta', null);
    return m && typeof m === 'object' ? m : {};
  }
  function localUpdatedAt() { return Number(localMeta().updatedAt) || 0; }
  function stateName() {
    try { const g = Wren.game(); return g && g.getState ? g.getState().state : ''; }
    catch (e) { return ''; }
  }
  function safeToApply() {
    const s = stateName();
    return !s || s === 'boot' || s === 'intro' || s === 'title' || s === 'playmenu';
  }

  let knownPlayerId = Wren.playerId();
  let version = 0;
  let dirty = false;
  let lastSyncAt = 0;
  let lastError = '';
  let phase = configured() ? 'idle' : 'offline';
  let pulled = false;
  let timer = null;
  let running = null;
  let lastPushedJson = '';

  function loadStored() {
    const m = readSync();
    if (m.playerId === knownPlayerId) {
      version = Math.max(0, Math.floor(Number(m.version) || 0));
      dirty = !!m.dirty;
      lastSyncAt = Number(m.lastSyncAt) || 0;
    } else {
      version = 0;
      dirty = !!Store.get('save', null);
      lastSyncAt = 0;
    }
    if (!configured()) phase = 'offline';
    else if (!Store.online()) phase = 'offline';
    else phase = dirty ? 'syncing' : 'idle';
  }

  function status() {
    return {
      configured: configured(),
      state: phase,
      dirty: !!dirty,
      syncing: !!running,
      version,
      updatedAt: localUpdatedAt(),
      lastSyncAt,
      error: lastError,
      playerId: Wren.playerId(),
      safe: safeToApply()
    };
  }
  function emitStatus() {
    const s = status();
    try { Wren.emit('save:status', s); } catch (e) { /* no listeners */ }
    return s;
  }
  function checkPlayerChange() {
    const id = Wren.playerId();
    if (id === knownPlayerId) return false;
    knownPlayerId = id;
    pulled = false;
    lastPushedJson = '';
    const m = readSync();
    if (m.playerId === id) {
      version = Math.max(0, Math.floor(Number(m.version) || 0));
      dirty = !!m.dirty;
      lastSyncAt = Number(m.lastSyncAt) || 0;
    } else {
      version = 0;
      dirty = !!Store.get('save', null);
      lastSyncAt = 0;
    }
    writeSync({ playerId: id, version, dirty, lastSyncAt });
    return true;
  }

  function applyMerged(merged) {
    if (!merged) return false;
    try {
      const g = Wren.game();
      if (!g || typeof g.applySave !== 'function') return false;
      g.applySave(merged);
      Wren.emit('save:applied', { source: 'spacetime', version });
      return true;
    } catch (e) {
      lastError = 'Could not apply the shared save: ' + String((e && e.message) || e);
      return false;
    }
  }

  function pullAndMerge() {
    return (async () => {
      const w = net();
      if (!w) return { ok: false, local: true };
      const r = await w.loadPlayerSave();
      if (!r.ok) {
        phase = 'offline'; lastError = r.error || lastError;
        writeSync({ playerId: knownPlayerId, version, dirty, lastSyncAt });
        emitStatus();
        return { ok: false, offline: true, error: lastError, deferred: true };
      }
      const remote = r.save || null;
      const local = Store.get('save', null);
      if (!remote) {
        version = 0;
        dirty = !!local;
        writeSync({ playerId: knownPlayerId, version, dirty, updatedAt: localUpdatedAt(), lastSyncAt });
        return { ok: true, version: 0, remote: null, merged: local, needsUpload: dirty, applied: false };
      }

      const localTs = localUpdatedAt();
      const remoteTs = Number(r.clientTs) || Number(r.updatedAt) || 0;
      const preferRemote = remoteTs >= localTs;
      const merged = Wren.mergeSaves(local, remote, preferRemote);
      if (!merged) {
        lastError = 'Could not merge the local and shared save.';
        phase = 'error';
        emitStatus();
        return { ok: false, error: lastError };
      }
      const localJson = local ? JSON.stringify(local) : '';
      const remoteJson = JSON.stringify(remote);
      const mergedJson = JSON.stringify(merged);
      const changedLocal = mergedJson !== localJson;
      const changedRemote = mergedJson !== remoteJson;
      if (changedLocal && !safeToApply()) {
        return { ok: false, deferred: true, offline: false };
      }

      const now = Date.now();
      if (changedLocal) {
        Store.set('save', merged);
        Store.set('save:meta', { updatedAt: now });
        applyMerged(merged);
      }
      version = Math.max(0, Math.floor(Number(r.version) || 0));
      dirty = changedRemote;
      lastError = '';
      if (!dirty) lastSyncAt = now;
      writeSync({ playerId: knownPlayerId, version, dirty, updatedAt: changedLocal ? now : localTs, lastSyncAt });
      return { ok: true, version, remote, merged, needsUpload: dirty, applied: changedLocal };
    })();
  }

  function pushLocal(attempt) {
    return (async () => {
      const w = net();
      const local = Store.get('save', null);
      if (!w) { phase = 'offline'; return { ok: false, offline: true }; }
      if (!local) {
        dirty = false;
        phase = 'synced';
        lastError = '';
        lastSyncAt = Date.now();
        writeSync({ playerId: knownPlayerId, version, dirty, lastSyncAt });
        return { ok: true, skipped: true };
      }
      let json;
      try { json = JSON.stringify(local); } catch (e) { json = ''; }
      if (!json || json.length > SAVE_CAP) {
        phase = 'error';
        lastError = 'Save is too large to sync (limit 1 MB).';
        writeSync({ playerId: knownPlayerId, version, dirty, lastSyncAt });
        emitStatus();
        return { ok: false, tooLarge: true, error: lastError };
      }
      if (json === lastPushedJson && !dirty) {
        phase = 'synced';
        return { ok: true, skipped: true, version };
      }
      phase = 'syncing';
      emitStatus();
      const res = await w.submitPlayerSave(local, version);
      if (res.ok) {
        version = res.version != null ? Math.max(version + 1, Number(res.version) || 0) : version + 1;
        dirty = false;
        lastError = '';
        lastSyncAt = Date.now();
        lastPushedJson = json;
        phase = 'synced';
        writeSync({ playerId: knownPlayerId, version, dirty: false, updatedAt: localUpdatedAt(), lastSyncAt });
        emitStatus();
        return { ok: true, version };
      }
      if (res.conflict) {
        // The row moved on another device. Merge before trying again.
        pulled = false;
        phase = 'conflict';
        lastError = res.error || 'Save changed on another device; merging…';
        writeSync({ playerId: knownPlayerId, version, dirty: true, lastSyncAt });
        emitStatus();
        return { ok: false, conflict: true, error: lastError };
      }
      dirty = true;
      phase = 'offline';
      lastError = res.error || lastError;
      writeSync({ playerId: knownPlayerId, version, dirty: true, lastSyncAt });
      emitStatus();
      return res;
    })();
  }

  async function runSync() {
    if (!configured()) {
      phase = 'offline';
      return { ok: false, offline: true, status: status() };
    }
    if (checkPlayerChange()) pulled = false;
    const w = net();
    if (w.mode() !== 'remote') {
      if (Store.online()) {
        const s = await w.ensureSession();
        if (!s.ok && w.mode() !== 'remote') {
          phase = 'offline';
          lastError = s.error || lastError;
          emitStatus();
          return { ok: false, offline: true, deferred: true, error: lastError };
        }
      }
      if (w.mode() !== 'remote') {
        phase = 'offline';
        if (w.status) lastError = w.status().error || lastError;
        emitStatus();
        return { ok: false, offline: true, deferred: true, error: lastError };
      }
    }

    let pulledNow = pulled;
    if (!pulledNow) {
      if (!safeToApply()) {
        phase = dirty ? 'queued' : 'offline';
        emitStatus();
        return { ok: false, deferred: true, reason: 'playing', status: status() };
      }
      const pr = await pullAndMerge();
      if (!pr.ok) {
        if (pr.deferred) { schedule(RETRY_DELAY); return { ok: false, deferred: true, status: status() }; }
        return pr;
      }
      pulled = true;
      pulledNow = true;
    }

    if (dirty) {
      let res = await pushLocal(1);
      if (res && res.conflict) {
        if (!safeToApply()) { schedule(RETRY_DELAY); return { ok: false, deferred: true, conflict: true, status: status() }; }
        pulled = false;
        const again = await pullAndMerge();
        if (!again.ok) { schedule(RETRY_DELAY); return again; }
        pulled = true;
        if (dirty) res = await pushLocal(2);
        else { phase = 'synced'; lastError = ''; emitStatus(); res = { ok: true, version }; }
        if (res && res.conflict) {
          phase = 'conflict';
          lastError = res.error || 'Save changed on another device; will retry.';
          schedule(RETRY_DELAY);
          emitStatus();
          return res;
        }
      }
      if (res && !res.ok) {
        schedule(RETRY_DELAY);
        return res;
      }
      return res || { ok: true };
    }

    if (phase !== 'synced') { phase = 'synced'; lastError = ''; emitStatus(); }
    return { ok: true, version, status: status() };
  }

  function schedule(ms) {
    if (!configured()) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; sync(); }, Math.max(0, Number(ms) || 0));
    try { if (timer && typeof timer.unref === 'function') timer.unref(); } catch (e) { /* browser timer */ }
  }

  function sync() {
    if (running) return running;
    running = (async () => {
      try { return await runSync(); }
      catch (e) {
        phase = 'error';
        lastError = String((e && e.message) || e);
        emitStatus();
        schedule(RETRY_DELAY);
        return { ok: false, error: lastError };
      } finally { running = null; }
    })();
    return running;
  }

  function onLocalSave(detail) {
    if (!configured()) return;
    if (checkPlayerChange()) pulled = false;
    const ts = Number(detail && detail.updatedAt) || Date.now();
    dirty = true;
    lastError = '';
    writeSync({ playerId: knownPlayerId, version, dirty: true, updatedAt: ts, lastSyncAt });
    emitStatus();
    schedule(PUSH_DELAY);
  }

  Wren.on('save', onLocalSave);

  Wren.on('account', () => {
    if (!configured()) return;
    const w = net();
    const acc = w && w.account ? w.account() : null;
    if (checkPlayerChange()) pulled = false;
    if (acc && acc.state === 'online') {
      phase = dirty ? 'queued' : 'idle';
      schedule(50);
    } else if (acc && acc.state === 'signed-out') {
      pulled = false;
      phase = 'offline';
      emitStatus();
    }
  });

  Wren.on('connectivity', (d) => {
    if (!configured()) return;
    if (d && d.online) { pulled = false; schedule(250); }
    else { phase = 'offline'; emitStatus(); }
  });
  window.addEventListener('offline', () => {
    if (!configured()) return;
    phase = 'offline';
    emitStatus();
  });
  window.addEventListener('online', () => {
    if (!configured()) return;
    pulled = false;
    schedule(250);
  });
  window.addEventListener('focus', () => {
    if (configured() && (dirty || !pulled)) schedule(500);
  });

  loadStored();
  Store.online = Store.online || (() => { try { return navigator.onLine !== false; } catch (e) { return true; } });

  window.WrenSaveSync = {
    status,
    syncNow() { if (timer) { clearTimeout(timer); timer = null; } return sync(); },
    flush() { return sync(); },
    schedule,
    merge: (local, remote, preferRemote) => Wren.mergeSaves(local, remote, preferRemote)
  };

  if (configured()) schedule(1800);
  else emitStatus();
})();
