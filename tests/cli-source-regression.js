'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { root, deploymentFiles } = require('../scripts/app-assets');
function walk(directory) { return fs.readdirSync(path.join(root, directory), { withFileTypes: true }).flatMap(entry => entry.isDirectory() ? walk(`${directory}/${entry.name}`) : [`${directory}/${entry.name}`]); }
const files = [...walk('cli'), ...walk('bin')].filter(file => file.endsWith('.js'));
for (const file of files) new vm.Script(fs.readFileSync(path.join(root, file), 'utf8'), { filename: file });
assert(!deploymentFiles().some(file => /^(cli|bin)\//.test(file)), 'Node CLI must not enter the app cache');
const packageJson = require('../package.json');
assert.equal(packageJson.bin.triplog, 'bin/triplog.js');
assert(packageJson.scripts['test:cli']);
assert.equal(packageJson.scripts.terminal, 'node bin/triplog.js ui');
// Everything a named npm script runs is also part of the full run.
const registered = new Set([...require('./unit-suites').map(([file]) => path.posix.normalize(`tests/${file}`)), ...require('./browser-suites').map(file => `tests/${file}`)]);
const apart = new Set(['tests/terminal-visual-regression.js', 'tests/run-edge-regressions.js', 'tests/run-regressions.js']);
for (const [name, command] of Object.entries(packageJson.scripts)) for (const [file] of command.matchAll(/(?:tests\/[\w-]+|scripts\/security-check)\.js/g)) assert(registered.has(file) || apart.has(file), `${name}: ${file} is missing from the full run`);
for (const file of fs.readdirSync(__dirname)) if (/-regression\.js$/.test(file)) assert(registered.has(`tests/${file}`) || apart.has(`tests/${file}`), `${file} is not registered in unit-suites.js or browser-suites.js`);
console.log(`PASS CLI source: ${files.length} modules parse; CLI excluded from app distribution.`);
