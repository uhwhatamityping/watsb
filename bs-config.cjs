'use strict';
/* BrowserSync configuration for `npm run dev`.
 *
 * The shipped game is still a plain static site. This only adds a file watcher
 * and a browser reload; `npm start` remains the dependency-free server.
 */
module.exports = {
  server: {
    baseDir: __dirname,
    index: 'index.html'
  },
  port: Number(process.env.PORT || 8080),
  open: false,
  notify: false,
  ui: false,
  ghostMode: false,
  logLevel: 'info',
  files: ['index.html', 'css/**/*.css', 'js/**/*.js', 'data/**/*.json'],
  ignore: ['node_modules', 'server/spacetimedb/target', 'dist', '**/*.log'],
  reloadDelay: 80
};
