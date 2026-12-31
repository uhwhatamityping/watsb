'use strict';
/* ESLint flat config.
 *
 * The shipped game is classic-script JavaScript with a small set of explicit
 * globals, so the important guardrails here are:
 *   - every file parses and uses only known globals;
 *   - level/world data never uses unseeded randomness or wall-clock time;
 *   - feature code never introduces a binary asset reference.
 *
 * Formatting is intentionally separate (Prettier, config files only for now):
 * the legacy game code is compact and a whitespace-only rewrite would bury real
 * changes. See docs/TOOLING.md.
 */
const js = require('@eslint/js');
const globals = require('globals');

const wrenGlobals = {
  Wren: 'readonly',
  WrenStore: 'readonly',
  WrenNet: 'readonly',
  WrenReplay: 'readonly',
  WrenTimeAttack: 'readonly',
  WrenAchievements: 'readonly',
  WrenStats: 'readonly',
  WrenRankings: 'readonly',
  WrenUI: 'readonly',
  WREN_DATA: 'readonly',
  WREN_CONFIG: 'readonly',
  __game: 'readonly',
  WhimcadePlatform: 'readonly',
  WhimcadeMusic: 'readonly',
  WhimcadeNet: 'readonly',
  ASSETS: 'readonly',
  ASSET_IDS: 'readonly'
};

module.exports = [
  {
    ignores: [
      'node_modules/**',
      'dist/**',
      'server/spacetimedb/target/**',
      'server/spacetimedb/node_modules/**',
      'server/spacetimedb/dist/**',
      'coverage/**',
      'test-results/**',
      'playwright-report/**'
    ]
  },
  js.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'off' },
    files: ['**/*.js', '**/*.cjs', '**/*.mjs'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: Object.assign({}, globals.browser, globals.node, wrenGlobals)
    },
    rules: {
      'no-unused-vars': 'off',
      'no-useless-assignment': 'off',
      'no-sparse-arrays': 'off',
      'no-dupe-keys': 'off',
      'no-empty': 'off',
      'no-constant-condition': 'off',
      'no-prototype-builtins': 'off',
      'no-useless-escape': 'off'
    }
  },
  {
    files: ['tools/**/*.js', 'tests/**/*.js', '*.js', '*.cjs'],
    rules: {
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none', varsIgnorePattern: '^_' }]
    }
  },
  {
    files: ['tests/**/*.js'],
    rules: { 'no-redeclare': 'off' }
  },
  {
    files: ['**/*.mjs', 'tests/unit/**/*.js'],
    languageOptions: { sourceType: 'module' }
  },
  {
    files: ['js/data/**/*.js'],
    languageOptions: { globals: { clamp: 'readonly' } },
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'Math',
          property: 'random',
          message: 'Level and world data must be deterministic; use a seeded RNG.'
        },
        {
          object: 'Date',
          property: 'now',
          message: 'Level and world data must not depend on wall-clock time.'
        }
      ]
    }
  },
  {
    files: ['js/game.js'],
    languageOptions: { globals: { genBuild: 'readonly' } }
  },
  {
    files: ['js/features/**/*.js', 'js/*.js'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: 'Literal[value=/\\.(png|jpe?g|webp|gif|svg|woff2?|ttf|otf)$/]',
          message: 'Art and audio are generated in code; do not reference binary assets.'
        }
      ]
    }
  }
];
