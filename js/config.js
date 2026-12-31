/* Runtime configuration for SpacetimeDB (the game is online-only).
 *
 * The shipped build connects to Maincloud (`watsb`) and boots after the
 * server-backed state hydrates. Leave spacetimeUri empty only for a local
 * server-module test build. See docs/SPACETIMEDB.md.
 *
 * You can override at runtime with:
 *   ?spacetime=https://your-host&module=watsb
 */
window.WREN_CONFIG = (function () {
  const q = new URLSearchParams(location.search);
  const base = {
    spacetimeUri: 'https://maincloud.spacetimedb.com',
    module: 'watsb',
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
