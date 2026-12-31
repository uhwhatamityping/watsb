'use strict';
/* Validate the data-contract fixtures with Ajv.
 *
 * The shipped game does not depend on Ajv. This command is a development guard
 * against the save/replay/stats/queue formats and the backend drifting apart.
 *
 *   node tools/schema-check.js
 */
const fs = require('fs');
const path = require('path');
const Ajv = require('ajv');

const root = path.resolve(__dirname, '..');
const schemaDir = path.join(root, 'schemas');
const fixtureDir = path.join(root, 'tests', 'fixtures');

const ajv = new Ajv({ allErrors: true, strict: false });

const cases = [
  { schema: 'save.v2.json', fixture: 'save.v2.json' },
  { schema: 'stats.v1.json', fixture: 'stats.v1.json' },
  { schema: 'replay.v1.json', fixture: 'replay.v1.json' },
  { schema: 'net-queue.v1.json', fixture: 'net-queue.v1.json' },
  { schema: 'save.v2.json', fixture: 'bad-save.v2.json', expectValid: false },
  { schema: 'net-queue.v1.json', fixture: 'bad-net-queue.v1.json', expectValid: false }
];

function readJson(dir, name) {
  return JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));
}

function describe(errors) {
  return (errors || [])
    .slice(0, 4)
    .map((e) => (e.instancePath || '/') + ' ' + e.message)
    .join('; ');
}

let failures = 0;
let passed = 0;
const validators = new Map();

function validatorFor(name) {
  if (!validators.has(name)) {
    validators.set(name, ajv.compile(readJson(schemaDir, name)));
  }
  return validators.get(name);
}

for (const item of cases) {
  const fixture = readJson(fixtureDir, item.fixture);
  const validate = validatorFor(item.schema);
  const actual = validate(fixture);
  const expected = item.expectValid !== false;

  if (actual === expected) {
    passed++;
    console.log(
      '  ✓ ' + item.fixture + (expected ? ' matches ' : ' is rejected by ') + item.schema
    );
  } else {
    failures++;
    console.error(
      '  ✗ ' +
        item.fixture +
        ' should be ' +
        (expected ? 'valid' : 'invalid') +
        ' for ' +
        item.schema +
        (actual ? '' : ' — ' + describe(validate.errors))
    );
  }
}

const schemaCount = fs.readdirSync(schemaDir).filter((name) => name.endsWith('.json')).length;
console.log(
  '\n' + schemaCount + ' schemas · ' + passed + ' fixture checks passed · ' + failures + ' failed'
);

if (failures) process.exit(1);
