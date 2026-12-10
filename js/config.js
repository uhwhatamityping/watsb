/* Runtime configuration for the optional online services.
 *
 * Leave spacetimeUri empty to run fully offline (the default in this repo).
 * Point it at a SpacetimeDB instance to enable shared leaderboards and replay
 * sharing. See docs/SPACETIMEDB.md.
 *
 * You can override at runtime with:
 *   ?spacetime=https://your-host&module=wren_silent_bells
 */
window.WREN_CONFIG = (function () {
  const q = new URLSearchParams(location.search);
  const base = {
    spacetimeUri: '',
    module: 'wren_silent_bells',
    token: '',
    requestTimeoutMs: 3500
  };
  return {
    spacetimeUri: q.get('spacetime') || base.spacetimeUri,
    module: q.get('module') || base.module,
    token: q.get('token') || base.token,
    requestTimeoutMs: base.requestTimeoutMs
  };
})();
