/* whimcade high-score board kit */
/* whimcade-net-kit v3 — the whimcade:net room protocol, done once.
 *
 * Paste this file VERBATIM into an inline <script> ahead of the game code (the
 * bundle must stay one self-contained file: never load it by URL at play time).
 * Contract: docs/concept/net-relay.md. The player page holds the socket; this
 * kit only speaks postMessage to it, so standalone opens simply stay solo.
 *
 * Host-authoritative in one call:
 *
 *   const NET = WhimcadeNet.start({
 *     maxPeers: 4, hz: 15,
 *     snapshot:   () => compactState(),              // host: what to broadcast
 *     applyInput: (peer, input) => inputs[peer] = input,   // host: a peer's input
 *     input:      () => localInput(),                // client: what to send the host
 *     onRoster:   (peers, self, host, info) => seat(peers, info.names), // peers replace bots
 *     onClosed:   (reason) => backToSolo(),          // room ended: solo with bots ("moved": see below)
 *   });
 *   // game loop:   if (WhimcadeNet.simulating()) simulate(dt);
 *   // client draw: const { prev, cur, alpha } = WhimcadeNet.snapshots(); draw(lerpState(prev, cur, alpha));
 *
 * NET.online / NET.isHost / NET.self / NET.host / NET.peers are live fields;
 * NET.names maps each peer id to the player's display name (label seats with it).
 *
 * maxPeers is the room size: the arcade opens rooms with exactly that many seats.
 * A game with several ways to play online declares them, and the host picks one
 * when opening a room; each mode brings its own seat count:
 *
 *   modes: [{ key: "duel", label: "1v1", minPeers: 2, maxPeers: 2 },
 *           { key: "teams", label: "2v2", minPeers: 4, maxPeers: 4 }],
 *
 * NET.mode (also info.mode in onRoster) is the chosen key once in a room, or null
 * when the game declares no modes; start the match in that mode.
 * WhimcadeNet.send(event, to?) delivers a small custom event to peers (onMessage
 * receives it); WhimcadeNet.leave() leaves the room from inside the game.
 *
 * Send budget: each player gets about 30 frames a second, inputs and send()
 * events together (an arcade setting; the host gets more for its snapshots).
 * Over it, over the size cap, or to a peer who just left, the arcade drops that
 * frame and the kit calls onDropped({ code, detail }), code "rate_limited" |
 * "too_large" | "unknown_peer"; NET.dropped counts them since joining. Carry a must-arrive
 * event (a hit, a pickup) on the next input or snapshot instead of firing one
 * send() per event, and keep it there until the host's snapshot confirms it.
 *
 * Host migration (a room that outlives its host): declare `hostMigration: true`
 * and the arcade hands the host role to the oldest connected player when the
 * host leaves or drops for long. The kit then calls `onHost(lastSnapshot)` on
 * the new host BEFORE its first broadcast: rebuild the simulation from that
 * snapshot (the latest world the old host sent), then simulate as usual. A
 * former host that comes back is a client again. Without it, the room closes
 * when the host leaves, as before.
 *   hostMigration: true,
 *   onHost: (snapshot) => { if (snapshot) restoreWorld(snapshot); },
 *
 * Ranked play: when an online match ends, EVERY player's game (host and clients
 * alike) calls WhimcadeNet.reportResult(["p2", "p1"]) with the peer ids best
 * first, or reportResult(ids, { draw: true }) for a draw. The arcade rates the
 * match only when all players' games report the same result.
 *
 * Several matches in one room (a world of 16 running two 4v4s, or a 4v4 and
 * four duels): NET.maxPeers is the room's real seat count (a world's declared
 * size, clamped by the arcade), so plan matches against it. The host returns
 * one snapshot per match instead of one for everyone, each sent only to that
 * match's players, and every match is ranked on its own with a match id:
 *   matchSnapshots: () => matches.map((m) => ({ to: m.players, s: m.compact() })),
 *   WhimcadeNet.reportResult(["p3", "p5"], { match: "duel-7" });
 * WhimcadeNet.send(event, ["p2", "p4"]) reaches a list of peers in one frame.
 *
 * In-game lobby (v2): the game may offer online play from its own menus, laid
 * out however it likes. The page still holds the network and its own room
 * panel; these only ask it (all no-ops when standalone):
 *
 *   WhimcadeNet.lobby((view) => drawMenu(view)); // live; lobby(null) stops it
 *   // view: { online, rooms: [{ code, host, names, players, maxPeers, mode, modeLabel }],
 *   //         publicRooms, quickPlay, needed, ranked, inRoom, room, busy, status, error, world, worldStatus }
 *   WhimcadeNet.quickPlay({ mode: "duel" });     // join or open a public room
 *   WhimcadeNet.createRoom({ public: false, mode: "duel" }); // the page shows the invite link
 *   WhimcadeNet.joinRoom("ABCDEF");              // a code from view.rooms or typed
 *   WhimcadeNet.startMatch();                    // host: ask everyone in the room to start
 *   WhimcadeNet.joinWorld();                     // a world game: go to the shared world
 *   onStart: (info) => beginMatch(),             // in start(): the room is going in now
 *   WhimcadeNet.ratings((board) => drawRanked(board)); // { ranked, entries, yourRating, yourRank }
 *
 * Once seated, view.roomInfo is the room itself (null otherwise), so the game can
 * draw its own room screen and manage the room from it:
 *   { code, world, self, host, hostName, isHost, players: [{ id, name, host, you }],
 *     maxPeers, modeLabel, public, invite (link), canStart, started, canInvite,
 *     start: null | { state: "OPEN"|"COMPLETE"|"EXPIRED"|"CANCELLED", ready, total, secondsLeft },
 *     notice: null | { ok, message } }          // the answer to the last ask below
 *   WhimcadeNet.copyInvite();                    // share sheet or clipboard (call it from a click)
 *   WhimcadeNet.invite("@ada");                  // invite a player by name (signed-in; canInvite)
 *   WhimcadeNet.leave();                         // back to the lobby
 * Show "Start" only while roomInfo.canStart; start.secondsLeft counts the host's ready check.
 *
 * A world game (world:{...}) that also declares `modes` gets both: the world is
 * the shared hub (joinWorld(), view.worldStatus { state, players, maxPlayers }),
 * and quickPlay/createRoom/joinRoom open ordinary rooms of those modes for
 * matches. A world without `modes` sends every quick play and create to the world.
 * A mode marked `world: true` (the public free-for-all) IS the world: quickPlay or
 * createRoom in it joins the world, and it never opens a room (decision 0512).
 *
 * Asked while seated, quickPlay/createRoom/joinRoom/joinWorld MOVE the seat (world
 * to arena, match to world, room to room): no leave() first. onClosed("moved")
 * fires, then onRoster for the new room, so on "moved" keep your "joining…" state
 * instead of going back to the title. Asking for the room you are in, or while
 * still connecting, only sets roomInfo.notice.
 *
 * onStart fires on EVERY player's copy (host and clients) when the host starts the
 * room, from the page's ▶ Start game or from startMatch(): leave the title screen
 * then. info = { ready: [peer ids that are in], check }. A host whose game starts
 * matches from its own menu may ignore it.
 *
 * NET.lobby and NET.ratings hold the latest of each. Show Ranked only while
 * view.ranked is true; joining still arrives through onRoster as usual.
 *
 * The kit's own room screen (decision 0499): a game that never calls lobby() gets
 * a small "Online" button in a corner of its frame, and the kit draws the lobby and
 * the room behind it (quick play, rooms, join by code, players, invite, Start,
 * Leave). It opens by itself when a room is joined, closes when the room starts, and
 * hides while the game holds the pointer lock.
 * Calling lobby() (the game draws its own) removes it; so does
 *   roomScreen: false,                           // in start(): no kit room screen
 *   roomScreen: { corner: "bl" },                // or move it: "tl" | "tr" (default) | "bl" | "br"
 */
window.WhimcadeNet = (() => {
  const TYPE = "whimcade:net";
  const net = { lobby: null, ratings: null, online: false, isHost: false, self: null, host: null, peers: [], names: {}, maxPeers: 0, mode: null, authority: null, headless: false, dropped: 0 };
  let cfg = null, ready = false, hostTimer = null, inputTimer = null, worldTimer = null;
  let snapPrev = null, snapCur = null, tPrev = 0, tCur = 0;
  // The world checkpoint the page delivered (undefined = none delivered yet;
  // null = the world is brand new), waiting for this copy to host.
  let pendingWorld;
  let lobbyCb = null, ratingsCb = null;

  const post = (msg) => {
    try { window.parent.postMessage(Object.assign({ type: TYPE }, msg), "*"); } catch (err) { /* standalone */ }
  };
  const call = (name, ...args) => {
    if (!cfg || typeof cfg[name] !== "function") return undefined;
    try { return cfg[name](...args); } catch (err) { return undefined; } // a callback bug must never kill the room
  };
  const stopTimers = () => { clearInterval(hostTimer); clearInterval(inputTimer); clearInterval(worldTimer); hostTimer = inputTimer = worldTimer = null; };
  const worldCfg = () => (cfg && cfg.world && typeof cfg.world === "object" ? cfg.world : null);
  const worldCall = (name, ...args) => {
    const w = worldCfg();
    if (!w || typeof w[name] !== "function") return undefined;
    try { return w[name](...args); } catch (err) { return undefined; }
  };
  // Post the world checkpoint for the page to store (host only).
  const checkpoint = () => {
    if (!net.online || !net.isHost || !worldCfg()) return false;
    const data = worldCall("snapshot");
    if (data === undefined) return false;
    post({ op: "world", data });
    return true;
  };
  const takeWorld = () => { const w = pendingWorld; pendingWorld = undefined; return w; };
  // The host role moved (a leave notice naming a new host, or a `host` op):
  // a newly promoted host adopts the latest snapshot it saw (and the stored
  // checkpoint, if the page delivered one) before it starts simulating and
  // broadcasting; a demoted host simply becomes a client.
  const setHost = (host) => {
    if (typeof host === "string" && host) net.host = host;
    const wasHost = net.isHost; net.isHost = net.self === net.host;
    if (wasHost === net.isHost) return false;
    if (net.isHost) {
      const world = takeWorld();
      if (cfg.onHost || !worldCfg()) call("onHost", snapCur, world === undefined ? null : world);
      else if (world !== undefined) worldCall("restore", world);
    }
    startTimers();
    return true;
  };
  const feed = (fn, value) => { if (fn) { try { fn(value); } catch (err) { /* a menu bug must never kill the room */ } } };
  const modeOf = (o) => (o && typeof o.mode === "string" ? o.mode : null);
  const dropPeer = (id) => { net.peers = net.peers.filter((p) => p !== id); delete net.names[id]; };
  // Only well-formed modes reach the page: a slug key, a short label, seat bounds.
  const cleanModes = (modes) => (Array.isArray(modes) ? modes : []).filter((m) =>
    m && typeof m.key === "string" && /^[a-z0-9][a-z0-9_-]{0,31}$/.test(m.key) && typeof m.label === "string" && m.label.trim()
  ).slice(0, 8).map((m) => Object.assign({ key: m.key, label: m.label.trim().slice(0, 40),
    minPeers: Number.isInteger(m.minPeers) ? m.minPeers : cfg.minPeers, maxPeers: Number.isInteger(m.maxPeers) ? m.maxPeers : cfg.maxPeers },
    m.world === true ? { world: true } : {}));
  // A send target: one peer id, or a list of them (one frame for all), never yourself.
  const targets = (to) => {
    if (typeof to === "string") return to && to !== net.self ? to : null;
    if (!Array.isArray(to)) return null;
    const ids = to.filter((p, i) => typeof p === "string" && p && p !== net.self && to.indexOf(p) === i);
    return ids.length ? ids : null;
  };
  const period = (hz) => Math.max(34, Math.round(1000 / (hz || 15)));

  const startTimers = () => {
    stopTimers();
    if (net.isHost) {
      // Broadcast on a timer from the moment we are joined — never wait for input.
      hostTimer = setInterval(() => {
        const per = call("matchSnapshots");
        if (Array.isArray(per)) {
          // Several matches in one room: each match's players get their own snapshot, one frame each.
          per.forEach((m) => { const to = m && targets(m.to); if (to && m.s !== undefined && m.s !== null) post({ op: "send", to, data: { k: "s", s: m.s } }); });
          return;
        }
        const s = call("snapshot");
        if (s !== undefined && s !== null) post({ op: "send", to: null, data: { k: "s", s } });
      }, period(cfg.hz));
    } else {
      inputTimer = setInterval(() => {
        const i = call("input");
        if (i !== undefined && i !== null) post({ op: "send", to: net.host, data: { k: "i", i } });
      }, period(cfg.inputHz || cfg.hz));
    }
    const w = worldCfg();
    if (net.isHost && w) {
      const every = Math.max(5000, Number(w.intervalMs) || 15000);
      worldTimer = setInterval(checkpoint, every);
    }
  };

  const goOffline = (reason) => {
    const was = net.online;
    stopTimers();
    net.online = false; net.isHost = false; net.self = null; net.host = null; net.peers = []; net.names = {}; net.maxPeers = 0; net.mode = null; net.authority = null; net.headless = false;
    snapPrev = snapCur = null; tPrev = tCur = 0; pendingWorld = undefined;
    if (was) call("onClosed", reason);
    if (was) screen.left();
  };

  const onMsg = (d) => {
    if (!net.online) return;
    const m = d.data;
    if (!m || typeof m !== "object") return;
    if (m.k === "i") { if (net.isHost && d.from !== net.self) call("applyInput", d.from, m.i); }
    else if (m.k === "s") { if (!net.isHost && d.from === net.host) { snapPrev = snapCur; tPrev = tCur; snapCur = m.s; tCur = performance.now(); call("onSnapshot", m.s); } }
    else if (m.k === "e") call("onMessage", d.from, m.e);
  };

  window.addEventListener("message", (event) => {
    const d = event.data;
    if (!cfg || !d || typeof d !== "object" || d.type !== TYPE) return;
    if (d.op === "lobby") {
      if (!d.view || typeof d.view !== "object") return;
      net.lobby = d.view; feed(lobbyCb, d.view); screen.render();
    } else if (d.op === "ratings") {
      if (!d.board || typeof d.board !== "object") return;
      net.ratings = d.board; feed(ratingsCb, d.board);
    } else if (d.op === "world") {
      // The stored checkpoint, delivered by the page before this copy hosts
      // (or while it is hosting: apply at once).
      pendingWorld = d.data === undefined ? null : d.data;
      if (net.online && net.isHost) worldCall("restore", takeWorld());
    } else if (d.op === "checkpoint") {
      checkpoint();
    } else if (d.op === "joined") {
      net.online = true; net.self = d.self; net.host = d.host;
      net.authority = typeof d.authority === "string" ? d.authority : null;
      net.headless = d.headless === true;
      net.peers = (Array.isArray(d.peers) ? d.peers.slice() : [d.self]).filter((p) => p !== net.authority);
      net.names = d.names && typeof d.names === "object" ? Object.assign({}, d.names) : {};
      if (net.authority) delete net.names[net.authority];
      net.maxPeers = d.maxPeers || 0; net.isHost = d.self === d.host;
      net.mode = typeof d.mode === "string" ? d.mode : null;
      net.dropped = 0;
      snapPrev = snapCur = null;
      if (net.isHost && worldCfg()) { const world = takeWorld(); if (world !== undefined) worldCall("restore", world); }
      startTimers();
      call("onRoster", net.peers.slice(), net.self, net.host, { event: "joined", names: Object.assign({}, net.names), mode: net.mode, headless: net.headless });
      screen.joined();
    } else if (d.op === "peer") {
      if (!net.online) return;
      if (d.event === "join") {
        if (d.authority === true) { net.authority = d.peer; dropPeer(d.peer); }
        else { if (!net.peers.includes(d.peer)) net.peers.push(d.peer); if (typeof d.name === "string") net.names[d.peer] = d.name; }
      } else { dropPeer(d.peer); if (net.authority === d.peer) net.authority = null; }
      setHost(d.host);
      call("onRoster", net.peers.slice(), net.self, net.host, { event: d.event, peer: d.peer, name: d.name, names: Object.assign({}, net.names), mode: net.mode });
    } else if (d.op === "host") {
      if (!net.online) return;
      if (typeof d.authority === "string" && d.authority) { net.authority = d.authority; dropPeer(d.authority); }
      if (!setHost(d.host)) return;
      call("onRoster", net.peers.slice(), net.self, net.host, { event: "host", previous: d.previous, names: Object.assign({}, net.names), mode: net.mode });
    } else if (d.op === "msg") {
      onMsg(d);
    } else if (d.op === "batch") {
      // Several players' frames in one message (decision 0557), in order.
      if (Array.isArray(d.msgs)) for (const m of d.msgs) if (m && typeof m === "object") onMsg(m);
    } else if (d.op === "start") {
      if (!net.online) return;
      screen.show(false);
      call("onStart", { ready: Array.isArray(d.ready) ? d.ready.slice() : net.peers.slice(), check: d.check === undefined ? null : d.check });
    } else if (d.op === "dropped") {
      // The relay dropped one of this copy's sends (rate, size or a gone peer).
      if (!net.online) return;
      net.dropped += 1;
      call("onDropped", { code: String(d.code || ""), detail: String(d.detail || "") });
    } else if (d.op === "closed") {
      goOffline(String(d.reason || "closed"));
    }
  });

  // ---- the kit's own room screen (decision 0499) -------------------------
  // Drawn in a shadow root so the game's CSS never reaches it, from the same
  // lobby view a game's own menu would get. Names stay text (textContent).
  const screen = (() => {
    const CSS = ":host{all:initial;position:fixed;z-index:2147483000;font:13px/1.35 system-ui,-apple-system,Segoe UI,sans-serif;color:#f1efff}"
      + ".pill{all:unset;cursor:pointer;padding:5px 10px;border-radius:999px;background:rgba(18,14,40,.72);border:1px solid rgba(160,140,255,.55);font-weight:600;white-space:nowrap;opacity:.8}"
      + ".pill:hover,.pill:focus-visible{opacity:1}@media (max-width:520px){.pill .t{display:none}}.panel{margin-top:6px;width:min(260px,calc(100vw - 16px));max-height:calc(100vh - 56px);overflow:auto;"
      + "background:rgba(18,14,40,.94);border:1px solid rgba(160,140,255,.55);border-radius:12px;padding:10px 12px;box-shadow:0 8px 28px rgba(0,0,0,.5)}"
      + ":host(.b) .panel{margin:0 0 6px}.head{display:flex;justify-content:space-between;align-items:center;font-weight:700;margin-bottom:6px}"
      + ".x{all:unset;cursor:pointer;padding:0 4px;font-size:16px;opacity:.8}.line{color:#c9c3f2;margin:4px 0}.bad{color:#ff9d9d}.ok{color:#9ef0b0}"
      + "button.b{all:unset;cursor:pointer;display:inline-block;padding:5px 10px;margin:3px 4px 3px 0;border-radius:8px;background:#6c5ce7;color:#fff;font-weight:600}"
      + "button.b.alt{background:rgba(255,255,255,.14)}button.b:disabled{opacity:.45;cursor:default}"
      + "ul{list-style:none;margin:4px 0;padding:0}li{display:flex;justify-content:space-between;gap:6px;align-items:center;padding:4px 6px;margin:3px 0;border-radius:6px;background:rgba(255,255,255,.07)}"
      + ".tag{font-size:11px;color:#ffd166}.row{display:flex;gap:4px;align-items:center;margin:4px 0}"
      + "input[type=checkbox]{flex:0;margin:0 4px 0 0;accent-color:#6c5ce7}input:not([type=checkbox]),select{font:inherit;color:#f1efff;background:rgba(0,0,0,.35);border:1px solid rgba(160,140,255,.55);border-radius:6px;padding:4px 6px;min-width:0;flex:1}";
    const ui = { armed: false, el: null, root: null, pill: null, panel: null, open: false, off: false, sub: false, mode: null, pub: true, code: "", who: "", fold: null };
    const make = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
    const btn = (text, fn, alt, disabled) => { const b = make("button", alt ? "b alt" : "b", text); b.type = "button"; b.disabled = !!disabled; b.onclick = fn; return b; };
    const wanted = () => !ui.off && !lobbyCb && cfg && cfg.roomScreen !== false && window.parent !== window && !net.headless;
    // The kit's own subscription: while the screen is open or a seat is held.
    const subscribe = () => {
      const on = !!ui.el && (ui.open || net.online);
      if (on !== ui.sub && !lobbyCb) { ui.sub = on; post({ op: "lobby", on }); }
    };
    const mount = () => {
      if (ui.el || !wanted() || !document.body) return;
      const corner = cfg.roomScreen && /^(tl|tr|bl|br)$/.test(cfg.roomScreen.corner) ? cfg.roomScreen.corner : "tr";
      ui.el = make("div");
      ui.el.style.cssText = (corner[0] === "t" ? "top:8px;" : "bottom:8px;") + (corner[1] === "l" ? "left:8px;" : "right:8px;")
        + "display:flex;flex-direction:" + (corner[0] === "t" ? "column" : "column-reverse") + ";align-items:" + (corner[1] === "l" ? "flex-start" : "flex-end");
      if (corner[0] === "b") ui.el.className = "b";
      // Keys and taps on the screen are not the game's.
      ["keydown", "keyup", "keypress", "pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend", "click", "wheel", "contextmenu"]
        .forEach((t) => ui.el.addEventListener(t, (e) => e.stopPropagation()));
      ui.root = ui.el.attachShadow({ mode: "open" });
      const style = make("style"); style.textContent = CSS;
      ui.pill = btn("", () => show(!ui.open)); ui.pill.className = "pill";
      ui.panel = make("div", "panel"); ui.panel.hidden = true;
      ui.root.append(style, ui.pill, ui.panel);
      document.body.appendChild(ui.el);
      // Mouse-look play (pointer lock) owns the whole frame: step out of its way.
      document.addEventListener("pointerlockchange", () => { if (ui.el) ui.el.style.visibility = document.pointerLockElement ? "hidden" : ""; });
      render();
    };
    const unmount = () => { if (!ui.el) return; ui.el.remove(); ui.el = null; ui.open = false; };
    const show = (open) => {
      if (!ui.el) return;
      ui.open = open; ui.panel.hidden = !open;
      clearTimeout(ui.fold); ui.fold = null;
      subscribe(); render();
    };
    function render() {
      if (!ui.el) return;
      const v = net.lobby, r = v && v.roomInfo;
      // A narrow frame shows the icon and the count only (.t hides).
      const label = r ? [r.world ? "\u{1F30D}" : "\u{1F465}", (r.world ? "World" : r.code) + " \u00B7 ", r.players.length + (r.maxPeers ? "/" + r.maxPeers : "")]
        : ["\u{1F465}", net.online ? "In a room" : "Online", ""];
      ui.pill.replaceChildren(label[0] + " ", make("span", "t", label[1]), label[2]);
      ui.pill.setAttribute("aria-label", "Play online: " + label.join(" ").trim());
      ui.pill.setAttribute("aria-expanded", String(ui.open));
      if (!ui.open) return;
      const p = ui.panel;
      // Views arrive every second during a countdown: keep a half-typed field focused.
      const typing = ui.root.activeElement && ui.root.activeElement.dataset ? ui.root.activeElement.dataset.k : null;
      p.replaceChildren();
      const head = make("div", "head"); head.append(make("span", "", r ? (r.world ? "The world" : r.isHost ? "Your room " + r.code : (r.hostName || "Host") + "'s room") : "Play online"), btn("\u00D7", () => show(false), true));
      head.lastChild.className = "x"; head.lastChild.setAttribute("aria-label", "Close");
      p.append(head);
      if (!v) { p.append(make("div", "line", "Connecting\u2026")); return; }
      if (r) {
        const s = r.start;
        p.append(make("div", "line", r.started ? "Game on!" : s && s.state === "OPEN" ? "Starting: " + s.ready + " of " + s.total + " ready \u00B7 " + s.secondsLeft + "s"
          : r.isHost ? (r.players.length > 1 ? "Press Start when everyone's here" : "Invite friends, then press Start") : "Waiting for " + (r.hostName || "the host") + " to start"));
        const ul = make("ul");
        r.players.forEach((pl) => { const li = make("li"); li.append(make("span", "", pl.name), make("span", "tag", [pl.host ? "host" : "", pl.you ? "you" : ""].filter(Boolean).join(" \u00B7 "))); ul.append(li); });
        p.append(ul);
        const row = make("div");
        if (r.canStart) row.append(btn("\u25B6 Start", () => api.startMatch()));
        if (r.invite) row.append(btn("Copy invite", () => api.copyInvite(), true));
        row.append(btn("Leave", () => api.leave(), true));
        p.append(row);
        if (r.canInvite) {
          const f = make("div", "row"), i = make("input"); i.dataset.k = "who"; i.placeholder = "@name"; i.maxLength = 41; i.value = ui.who; i.oninput = () => { ui.who = i.value; };
          f.append(i, btn("Invite", () => { if (ui.who.trim()) api.invite(ui.who); ui.who = ""; }, true)); p.append(f);
        }
        if (r.notice) p.append(make("div", "line " + (r.notice.ok ? "ok" : "bad"), r.notice.message));
        refocus(typing);
        return;
      }
      if (v.error) p.append(make("div", "line bad", v.error)); else if (v.status) p.append(make("div", "line", v.status));
      const busy = !!v.busy;
      if (v.world) p.append(btn("\u{1F30D} Join the world", () => api.joinWorld(), false, busy));
      // A world's own mode (world: true) is the Join the world button, never a room.
      const modes = cleanModes(cfg.modes).filter((m) => !(v.world && m.world));
      if (modes.length > 1) {
        const sel = make("select"); sel.setAttribute("aria-label", "Mode");
        modes.forEach((m) => { const o = make("option", "", m.label); o.value = m.key; o.selected = m.key === ui.mode; sel.append(o); });
        if (!ui.mode) ui.mode = modes[0].key;
        sel.onchange = () => { ui.mode = sel.value; }; p.append(sel);
      }
      const mode = modes.length ? { mode: ui.mode || modes[0].key } : {};
      const row = make("div");
      if (v.quickPlay) row.append(btn("\u26A1 Quick play", () => api.quickPlay(mode), false, busy));
      row.append(btn("Create room", () => api.createRoom(Object.assign({ public: !!(v.publicRooms && ui.pub) }, mode)), !!v.quickPlay, busy));
      p.append(row);
      if (v.publicRooms) {
        const l = make("label", "row"), c = make("input"); c.type = "checkbox"; c.checked = ui.pub; c.style.flex = "0"; c.onchange = () => { ui.pub = c.checked; };
        l.append(c, make("span", "", "Anyone here can join")); p.append(l);
      }
      if (v.rooms && v.rooms.length) {
        const ul = make("ul");
        v.rooms.forEach((room) => { const li = make("li"); li.append(make("span", "", (room.host || room.code) + " \u00B7 " + room.players + "/" + room.maxPeers + (room.modeLabel ? " \u00B7 " + room.modeLabel : "")), btn("Join", () => api.joinRoom(room.code), true, busy)); ul.append(li); });
        p.append(ul);
      }
      const f = make("div", "row"), i = make("input"); i.dataset.k = "code"; i.placeholder = "Room code"; i.maxLength = 12; i.value = ui.code; i.oninput = () => { ui.code = i.value; };
      f.append(i, btn("Join", () => { if (ui.code.trim()) api.joinRoom(ui.code); }, true, busy)); p.append(f);
      refocus(typing);
    }
    function refocus(key) {
      const i = key && ui.panel.querySelector("input[data-k='" + key + "']");
      if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); }
    }
    return {
      render,
      show,
      // After start(): appear unless the game's own menu subscribes first.
      arm() { if (ui.armed || cfg.roomScreen === false) return; ui.armed = true; setTimeout(() => { if (document.body) mount(); else document.addEventListener("DOMContentLoaded", mount); }, 1500); },
      // A seat landed (an invite, quick play, a create): show the room. A
      // guest's card folds back to the pill after a few seconds.
      joined() {
        if (!ui.el) mount();
        if (!ui.el) return;
        if (net.headless) { unmount(); return; }
        show(true);
        if (!net.isHost) ui.fold = setTimeout(() => show(false), 8000);
      },
      left() { if (ui.el) { show(false); subscribe(); } },
      // The game draws its own lobby: the kit's screen steps aside for good.
      off() { ui.off = true; ui.sub = false; unmount(); },
    };
  })();

  const api = {
    net,
    start(options) {
      cfg = Object.assign({ minPeers: 2, maxPeers: 4, hz: 15 }, options || {});
      if (!ready) {
        ready = true;
        const modes = cleanModes(cfg.modes);
        const world = !!worldCfg();
        if (world) cfg.hostMigration = true; // a world must outlive any one tab
        post(Object.assign({ op: "ready", minPeers: cfg.minPeers, maxPeers: cfg.maxPeers, batch: true },
          modes.length ? { modes } : {}, cfg.hostMigration === true ? { hostMigration: true } : {}, world ? { world: true } : {}));
      }
      screen.arm();
      return net;
    },
    // True when this instance runs the simulation: solo, or the host of a room.
    simulating() { return !net.online || net.isHost; },
    // Client rendering: the two latest host snapshots and how far past `cur`
    // we are (0..1.25), so movement can be interpolated / lightly extrapolated.
    snapshots() {
      const span = tCur - tPrev;
      const alpha = span > 0 ? Math.min(1.25, (performance.now() - tCur) / span) : 1;
      return { prev: snapPrev, cur: snapCur, alpha };
    },
    lerp(a, b, t) { return a + (b - a) * t; },
    send(e, to) {
      if (!net.online) return;
      const dest = to === undefined || to === null ? null : targets(to);
      if (to !== undefined && to !== null && dest === null) return;
      post({ op: "send", to: dest, data: { k: "e", e } });
    },
    // Post a world checkpoint now (host of a world only). Returns whether one went out.
    checkpoint,
    leave() { if (net.online) post({ op: "leave" }); goOffline("left"); },
    // The in-game lobby (v2): each asks the page, which answers through
    // lobby/ratings and, once seated, through onRoster.
    lobby(on) { screen.off(); lobbyCb = typeof on === "function" ? on : null; post({ op: "lobby", on: on !== null && on !== false }); return net.lobby; },
    ratings(on) { ratingsCb = typeof on === "function" ? on : null; post({ op: "ratings", on: on !== null && on !== false }); return net.ratings; },
    quickPlay(o) { post({ op: "quick", mode: modeOf(o) }); },
    createRoom(o) { post(Object.assign({ op: "create", mode: modeOf(o) }, o && typeof o.public === "boolean" ? { public: o.public } : {})); },
    joinRoom(code) { if (typeof code === "string" && code.trim()) post({ op: "join", code: code.trim().toUpperCase() }); },
    startMatch() { if (net.online && net.isHost) post({ op: "start" }); },
    // A world game with rooms: go to the shared world (decision 0492).
    joinWorld() { post({ op: "world-join" }); },
    // Room management from the game's menus (decision 0498): the page answers in view.roomInfo.notice.
    copyInvite() { if (net.online) post({ op: "copy-invite" }); },
    invite(handle) { if (net.online && typeof handle === "string" && handle.trim()) post({ op: "invite", handle: handle.trim() }); },
    reportResult(ranking, options) {
      if (!net.online || !Array.isArray(ranking) || !ranking.includes(net.self)) return;
      try {
        const match = options && typeof options.match === "string" && options.match ? { match: options.match } : {};
        window.parent.postMessage(Object.assign({ type: "whimcade:result", ranking: ranking.slice(), draw: !!(options && options.draw) }, match), "*");
      } catch (err) { /* standalone */ }
    },
  };
  return api;
})();

