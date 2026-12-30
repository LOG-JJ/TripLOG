'use strict';
// The runner that decides whether a deployment may go on: a failure must not
// hide other results, and nothing but a complete set of passes is a pass.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { runAll, fingerprint, workers, isMachineTrouble } = require('../scripts/helpers/regression-runner');
const { jobsOf } = require('./run-regressions');
const base = path.join(artifactDirectory('regression-runner'), String(process.pid));
const count = file => { try { return fs.readFileSync(file, 'utf8').length; } catch (_) { return 0; } };

(async () => {
  fs.mkdirSync(base, { recursive: true });
  try {
    const mark = name => path.join(base, `${name}.count`), script = (name, body) => ({ name: `fixture-${name}`, args: ['-e', `require('fs').appendFileSync(${JSON.stringify(mark(name))},'x');${body}`] });
    const directory = path.join(base, 'run'), quiet = { directory, name: 'sample', limit: 2, say: () => {} };
    const broken = path.join(base, 'broken'); fs.writeFileSync(broken, '');
    const jobs = [script('one', ''), script('bad', `if(require('fs').existsSync(${JSON.stringify(broken)})){console.error('AssertionError: 3 !== 4');process.exit(1)}`), script('two', ''), script('three', '')];

    // A failure in the middle: everything else still runs, the whole is not a pass.
    const first = await runAll(jobs, { ...quiet, attempt: 'a', print: 'same' });
    assert.equal(first.passed, false); assert.deepEqual(Object.values(first.jobs).map(row => row.status), ['passed', 'failed', 'passed', 'passed']);
    assert.deepEqual(['one', 'bad', 'two', 'three'].map(name => count(mark(name))), [1, 1, 1, 1], 'a wrong value is not tried again');
    const stored = JSON.parse(fs.readFileSync(path.join(directory, 'sample.json'), 'utf8')); assert.equal(stored.passed, false); assert(stored.finishedAt);
    assert(fs.readFileSync(path.resolve(__dirname, '..', stored.jobs['fixture-bad'].attempts[0].log), 'utf8').includes('3 !== 4'), 'the reason is kept');

    // Going on with the same attempt and input runs only what did not pass.
    fs.rmSync(broken);
    const second = await runAll(jobs, { ...quiet, attempt: 'a', print: 'same' });
    assert.equal(second.passed, true); assert.deepEqual(['one', 'bad', 'two', 'three'].map(name => count(mark(name))), [1, 2, 1, 1]);
    assert.deepEqual(second.jobs['fixture-bad'].attempts.map(row => row.passed), [false, true], 'the first failure stays on record');
    // Other input, another attempt, no attempt and a damaged record start over.
    for (const [index, more] of [{ attempt: 'a', print: 'other' }, { attempt: 'b', print: 'other' }, {}, { attempt: 'b', print: 'other' }].entries()) {
      if (index === 3) fs.writeFileSync(path.join(directory, 'sample.json'), '{"format":1,"jobs":');
      assert.equal((await runAll(jobs, { ...quiet, ...more })).passed, true); assert.equal(count(mark('one')), 2 + index);
    }

    // A browser that did not start gets one more try, and only one.
    const ready = path.join(base, 'ready'), once = await runAll([script('launch', `if(!require('fs').existsSync(${JSON.stringify(ready)})){require('fs').writeFileSync(${JSON.stringify(ready)},'');console.error('browserType.launch: Failed to launch');process.exit(1)}`)], quiet);
    assert.equal(once.passed, true); assert.deepEqual(once.jobs['fixture-launch'].attempts.map(row => row.passed), [false, true]);
    assert.equal((await runAll([script('never', `console.error('connect ECONNREFUSED');process.exit(1)`)], quiet)).passed, false); assert.equal(count(mark('never')), 2);
    assert(!isMachineTrouble('TimeoutError: locator.click: Timeout 30000ms exceeded')); assert(!isMachineTrouble('AssertionError [ERR_ASSERTION]: browserType.launch'));

    // Stopped half way: unfinished checks are never taken for passes.
    const stop = new AbortController(), long = runAll([script('long', 'setTimeout(()=>{},20000)'), script('later', '')], { ...quiet, limit: 1, attempt: 'c', print: 'p', signal: stop.signal });
    const until = Date.now() + 5000; while (!count(mark('long')) && !count(mark('later')) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
    while (!count(mark('long')) && Date.now() < until) await new Promise(resolve => setTimeout(resolve, 20));
    stop.abort(); const stopped = await long; assert.equal(stopped.passed, false); assert.equal(stopped.jobs['fixture-long'].status, 'stopped');

    // The fingerprint follows new files and the settings of a run.
    const now = fingerprint({ a: 1 }); assert.equal(now, fingerprint({ a: 1 })); assert.notEqual(now, fingerprint({ a: 2 }));
    assert.equal(workers('3'), 3); assert(workers() >= 1 && workers() <= 6);
    // Every registered check is really there, and is run once.
    for (const kind of ['unit', 'browser']) { const all = jobsOf(kind); assert.equal(new Set(all.map(job => job.name)).size, all.length); for (const job of all) assert(fs.existsSync(job.args.at(-1)), job.name); }
    assert.equal(jobsOf('browser').filter(job => job.env?.TRIPLOG_SCENE_REVIEW_SHARD).length, 6);
    console.log('PASS regression runner: continue after failure, resume, one environment retry, stop, records and fingerprint.');
  } finally { fs.rmSync(base, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); }
})().catch(error => { console.error(error); process.exitCode = 1; });
