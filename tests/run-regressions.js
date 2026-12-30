'use strict';
// node tests/run-regressions.js unit|browser [--only text,text] [--shard 1/4] [--jobs n]
// Results, times and logs: artifacts/tmp/<run>/regression/.
const path = require('node:path');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { runAll, fingerprint, workers } = require('../scripts/helpers/regression-runner');
const { createServer } = require('../scripts/serve-test');
const { launchBrowser, startServer, stopServer } = require('./helpers/browser-fixture');
const SHARDS = 6, CITIES = 'trip-scene-art-browser-regression.js';

function jobsOf(kind) {
  const job = (file, options = [], more = {}) => ({ name: path.basename(file, '.js'), args: [...options, path.join(__dirname, file)], ...more });
  if (kind === 'unit') return require('./unit-suites').map(([file, ...options]) => job(file, options));
  // Every city at every width, dealt out to a few browsers.
  return require('./browser-suites').flatMap(file => file === CITIES && !process.env.TRIPLOG_SCENE_REVIEW_IDS
    ? Array.from({ length: SHARDS }, (_, i) => { const row = job(file, [], { weight: 60000, env: { TRIPLOG_SCENE_REVIEW_SHARD: `${i + 1}/${SHARDS}` } }); return { ...row, name: `${row.name}-${i + 1}` }; }) : [job(file)]);
}
async function main() {
  const [kind, ...rest] = process.argv.slice(2), option = name => { const at = rest.indexOf(name); return at < 0 ? '' : rest[at + 1] || ''; };
  if (!['unit', 'browser'].includes(kind)) throw new Error('unit 또는 browser를 지정해 주세요.');
  const only = option('--only').split(',').map(text => text.trim()).filter(Boolean), all = jobsOf(kind), [part, parts] = (option('--shard') || '1/1').split('/').map(Number);
  if (!(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts)) throw new Error('--shard는 1/4처럼 지정해 주세요.');
  const jobs = all.filter((job, index) => index % parts === part - 1 && (!only.length || only.some(text => job.name.includes(text)))), partial = jobs.length < all.length;
  if (!jobs.length) throw new Error(`해당하는 검사가 없습니다: ${only.join(', ')}`);
  const stop = new AbortController(); for (const name of ['SIGINT', 'SIGTERM']) process.once(name, () => stop.abort());
  const attempt = process.env.TRIPLOG_TEST_ATTEMPT || '', shared = { directory: artifactDirectory('regression'), limit: workers(option('--jobs') || process.env.TRIPLOG_TEST_JOBS), signal: stop.signal };
  let server = null, env = {}, version = '';
  try {
    if (kind === 'browser') {
      // Every check gets the address of this one server, also when run alone.
      const own = await startServer(() => createServer({ pagesRedirects: true, remember: true })); server = own.server; env = { TRIPLOG_TEST_URL: own.origin };
      if (attempt) { const browser = await launchBrowser(); version = browser.version(); await browser.close(); }
    }
    const options = Object.fromEntries(Object.entries(process.env).filter(([key]) => /^(?:TRIPLOG_(?!TEST_|ARTIFACT_)|PLAYWRIGHT_)/.test(key)).map(([key, value]) => [key, require('node:crypto').createHash('sha256').update(value).digest('hex')]).sort());
    // A partial run is kept apart, so it can never stand in for the whole.
    const result = await runAll(jobs, { ...shared, env, name: partial ? `${kind}-part` : kind, attempt: partial ? '' : attempt, print: attempt ? fingerprint({ version, options }) : '' });
    if (!result.passed) process.exitCode = 1;
  } finally { if (server) { server.closeAllConnections(); await stopServer(server); } }
}
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1; });
module.exports = { jobsOf };
