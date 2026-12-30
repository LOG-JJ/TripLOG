'use strict';
// Runs many independent checks side by side and writes down how each one went.
// A failure never hides the rest, and only a full set of passes is a pass.
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '../..'), FORMAT = 1;
// Trouble with the machine, not with the app: worth exactly one more try.
const MACHINE = /browserType\.launch|Failed to launch|Target (?:page, context or browser|closed)|Browser has been closed|browser has disconnected|ECONNREFUSED|EADDRINUSE|ERR_CONNECTION_REFUSED|ERR_INSUFFICIENT_RESOURCES|ENOBUFS/;
const isMachineTrouble = text => MACHINE.test(text) && !/AssertionError|ERR_ASSERTION/.test(text);

function workers(wanted) {
  const asked = Number(wanted); if (Number.isInteger(asked) && asked > 0) return Math.min(asked, 16);
  // A browser with its pages takes about a gigabyte.
  return Math.max(1, Math.min(6, Math.max(2, Math.floor(os.availableParallelism() / 3)), Math.floor(os.freemem() / 2 ** 30) || 1));
}
function saveJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const next = `${file}.${process.pid}.tmp`; fs.writeFileSync(next, JSON.stringify(value, null, 2));
  // Windows refuses a rename while a scanner holds the old file for a moment.
  for (let left = 5; ; left--) try { fs.renameSync(next, file); return; } catch (error) { if (!left) throw error; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 40); }
}
const readJson = file => { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { return null; } };
/* Everything a check can read: the code, its fixtures and tools, deleted and
   new files included, plus the machine it runs on. Artifacts do not count. */
function fingerprint(extra = {}) {
  const list = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 2 ** 27, windowsHide: true }).split('\0').filter(Boolean);
  const files = [...new Set([...list(['ls-files', '-z']), ...list(['ls-files', '-z', '--others', '--exclude-standard'])])].filter(file => !file.startsWith('artifacts/')).sort();
  const sum = crypto.createHash('sha256');
  for (const file of files) { sum.update(`\0${file}\0`); try { sum.update(crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest()); } catch (_) { sum.update('gone'); } }
  sum.update(JSON.stringify([FORMAT, process.version, process.platform, os.release(), extra]));
  return sum.digest('hex');
}

function start(job, { env, onChild = () => {} }) {
  return new Promise(resolve => {
    const chunks = [], began = Date.now(), child = spawn(process.execPath, job.args, { cwd: root, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, ...env, ...job.env } });
    const finish = code => resolve({ code, ms: Date.now() - began, startedAt: new Date(began).toISOString(), output: Buffer.concat(chunks).toString('utf8') });
    onChild(child); for (const stream of [child.stdout, child.stderr]) stream.on('data', chunk => chunks.push(chunk));
    child.once('error', error => { chunks.push(Buffer.from(String(error))); finish(-1); }); child.once('close', code => finish(code ?? -1));
  });
}
/* jobs: { name, args, env, weight }. `attempt` names one deployment attempt:
   only within it, and only for the same input, does an earlier pass count. */
async function runAll(jobs, { name, directory, limit = workers(), attempt = '', print = '', env = {}, say = text => process.stderr.write(`${text}\n`), signal } = {}) {
  const file = path.join(directory, `${name}.json`), times = path.join(root, 'artifacts/tmp/test-times.json'), before = readJson(file), known = readJson(times) || {};
  const reuse = attempt && before?.format === FORMAT && before.attempt === attempt && before.fingerprint === print ? before.jobs || {} : {};
  const record = { format: FORMAT, name, attempt, fingerprint: print, startedAt: new Date().toISOString(), finishedAt: null, limit, jobs: {} }, began = Date.now(), children = new Set();
  const save = () => saveJson(file, record), line = text => say(`[${name}] ${text}`), seconds = ms => `${(ms / 1000).toFixed(1)}s`;
  for (const job of jobs) record.jobs[job.name] = reuse[job.name]?.status === 'passed' ? { ...reuse[job.name], reused: true } : { status: 'waiting', attempts: reuse[job.name]?.attempts || [] };
  // The longest first, so that none of them is left to run alone at the end.
  const queue = jobs.filter(job => !record.jobs[job.name].reused).sort((a, b) => (known[b.name] ?? b.weight ?? 0) - (known[a.name] ?? a.weight ?? 0)), again = [];
  const total = queue.length; let done = 0;
  save(); line(`${total}개 검사, 동시에 ${limit}개${jobs.length - total ? `, 이전 통과 ${jobs.length - total}개 유지` : ''}`);
  const stop = () => { for (const child of children) child.kill(); };
  signal?.addEventListener('abort', stop, { once: true });
  async function one(job) {
    const row = record.jobs[job.name]; row.status = 'running'; save();
    const got = await start(job, { env, onChild: child => { children.add(child); child.once('close', () => children.delete(child)); } });
    const passed = got.code === 0, turn = row.attempts.length + 1, log = path.join(directory, 'logs', `${name}-${job.name}-${turn}.log`);
    fs.mkdirSync(path.dirname(log), { recursive: true }); fs.writeFileSync(log, got.output);
    row.attempts.push({ startedAt: got.startedAt, ms: got.ms, code: got.code, passed, log: path.relative(root, log).replaceAll('\\', '/') }); row.ms = got.ms;
    if (signal?.aborted) { row.status = 'stopped'; save(); return; }
    if (!passed && !job.retried && isMachineTrouble(got.output)) { job.retried = true; row.status = 'waiting'; again.push(job); save(); line(`다시 예정 ${job.name}: 실행 환경 오류`); return; }
    done++; row.status = passed ? 'passed' : 'failed'; if (passed) known[job.name] = got.ms; save();
    line(`${passed ? '통과' : '실패'} ${done}/${total} ${job.name} ${seconds(got.ms)}`);
    if (!passed) say(got.output.trimEnd().split('\n').slice(-40).join('\n'));
  }
  async function drain(list, width) { await Promise.all(Array.from({ length: Math.min(width, list.length) }, async () => { while (list.length && !signal?.aborted) await one(list.shift()); })); }
  // What the machine spoiled gets its second try alone.
  await drain(queue, limit); await drain(again, 1);
  signal?.removeEventListener('abort', stop);
  record.finishedAt = new Date().toISOString(); record.ms = Date.now() - began;
  const rows = Object.entries(record.jobs), left = rows.filter(([, row]) => row.status !== 'passed').map(([job]) => job);
  record.passed = !left.length && rows.length === jobs.length; save(); saveJson(times, known);
  line(`${record.passed ? '모두 통과' : `통과하지 못함: ${left.join(', ')}`} (${seconds(record.ms)}, 따로 돌리면 ${seconds(rows.reduce((sum, [, row]) => sum + (row.reused ? 0 : row.ms || 0), 0))})`);
  return record;
}
module.exports = { runAll, fingerprint, workers, isMachineTrouble, saveJson };
