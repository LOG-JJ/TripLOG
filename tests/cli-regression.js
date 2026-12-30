'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { artifactDirectory } = require('../scripts/helpers/artifact-output');
const { startCliFixture } = require('./helpers/cli-fixture');
const { CloudAdapter } = require('../cli/adapters/cloud');
const { Journal } = require('../cli/lib/operation-journal');
const Domain = require('../src/app/domain/commands');
const { atomicWrite, hash, withLock } = require('../cli/lib/files');
const { deployPlan, deployRun, deployStatus, awaitLive } = require('../cli/commands/dev');
const root = path.resolve(__dirname, '..');
const out = artifactDirectory('cli');
let fixture, assertions = 0;
async function cli(args, { code = 0, actor, stdin, json = true } = {}) {
  const result = await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(root, 'bin/triplog.js'), ...args, ...(json ? ['--json'] : [])], { cwd: root, windowsHide: true, env: { ...process.env, TRIPLOG_CLI_HOME: path.join(out, 'home'), TRIPLOG_URL: fixture.origin, TRIPLOG_PUBLISHABLE_KEY: 'sb_publishable_cli_fixture', TRIPLOG_ACCESS_TOKEN: actor || fixture.actors[0] }, stdio: ['pipe', 'pipe', 'pipe'] });
    const stdout = [], stderr = []; child.stdout.on('data', bytes => stdout.push(bytes)); child.stderr.on('data', bytes => stderr.push(bytes)); child.once('error', reject);
    const timeout = setTimeout(() => { child.kill(); reject(new Error(`CLI timeout: ${args.join(' ')}`)); }, 60000);
    child.once('close', status => { clearTimeout(timeout); resolve({ status, stdout: Buffer.concat(stdout).toString(), stderr: Buffer.concat(stderr).toString() }); }); child.stdin.end(stdin);
  });
  assert.equal(result.status, code, `${args.join(' ')}\n${result.stdout}\n${result.stderr}`); assertions++;
  if (!json) return result.stdout;
  const parsed = JSON.parse(result.stdout); assert.equal(parsed.ok, code === 0, result.stdout); assertions++;
  return code === 0 ? parsed.data : parsed.error;
}
async function main() {
  fixture = await startCliFixture();
  try {
    // A trip in a file and a trip on the server share nothing: check them together.
    const parts = await Promise.allSettled([fileStore(), cloudStore(), commands()]);
    for (const part of parts) if (part.status === 'rejected') throw part.reason;
    await fs.writeFile(path.join(out, 'result.json'), JSON.stringify({ passed: true, subprocessAssertions: assertions, cases: ['file roundtrip', 'atomic linked expense', 'real SQL conflicts', 'lost response retry', 'permission boundary', 'notes and comments', 'attachment transfer', 'backup restore', 'deployment scoping', 'Windows protected session'], at: new Date().toISOString() }, null, 2));
    console.log(`PASS CLI: ${assertions} process assertions plus SQL, file, permission, retry, backup and deployment regressions.`);
  } finally { await fixture.close(); }
}
async function fileStore() {
  const store = path.join(out, '한글 공백 여행.json');
  await fs.rm(store, { force: true });
  await cli(['--help']); await cli(['trip', 'lits'], { code: 2 }); await cli(['--unknown'], { code: 2 });
  await cli(['auth', 'logout', '--dry-run'], { code: 2 });
  await cli(['auth', 'logout'], { code: 2 });
  await cli(['trip', 'create', '--text', 'unsupported'], { code: 2 });
  await cli(['backup', 'export', '--dry-run'], { code: 2 });
  await cli(['trip', 'create', '--store', store, '--name', '순천 CLI 여행', '--start', '2026-11-07', '--end', '2026-11-09']);
  const trips = await cli(['trip', 'list', '--store', store]); assert.equal(trips.length, 1);
  const trip = trips[0].id, fileArgs = ['--store', store, '--trip', trip, '--in-place'];
  const before = await fs.readFile(store);
  await cli(['expense', 'add', ...fileArgs, '--date', '2026-11-07', '--category', '식비', '--description', '미리보기', '--amount', '1000', '--dry-run']);
  assert.equal(hash(await fs.readFile(store)), hash(before), 'dry-run must not write');
  await cli(['expense', 'add', '--store', store, '--trip', trip, '--date', '2026-11-07', '--category', '식비', '--description', '미저장', '--amount', '1000'], { code: 2 });
  await cli(['expense', 'add', ...fileArgs, '--file', '-'], { stdin: JSON.stringify({ date: '2026-11-07', category: '식비', description: '점심', amount: 18000 }) });
  await cli(['expense', 'add', ...fileArgs, '--date', '2026-02-30', '--category', '식비', '--description', '잘못된 날짜', '--amount', '1'], { code: 2 });
  await cli(['expense', 'add', ...fileArgs, '--date', '2026-11-07', '--category', '식비', '--description', '잘못된 금액', '--amount', '-1'], { code: 2 });
  await cli(['expense', 'add', ...fileArgs, '--data', '{"__proto__":{}}'], { code: 2 });
  await cli(['itinerary', 'add', ...fileArgs, '--date', '2026-11-07', '--time', '10:00', '--place', '국가정원', '--theme-subtype', 'garden', '--cost', '5000', '--duration', '20', '--sync-expense', 'true']);
  const plans = await cli(['itinerary', 'list', '--store', store, '--trip', trip]); const item = plans[0];
  assert.equal(item.themeSubtype, 'garden');
  await cli(['itinerary', 'update', ...fileArgs, '--id', item.id, '--theme-subtype', 'cafe'], { code: 2 });
  assert.equal((await cli(['expense', 'summary', '--store', store, '--trip', trip])).total, 23000);
  await cli(['itinerary', 'update', ...fileArgs, '--id', item.id, '--cost', '6500']);
  assert.equal((await cli(['itinerary', 'show', '--store', store, '--trip', trip, '--id', item.id])).themeSubtype, 'garden');
  await cli(['itinerary', 'update', ...fileArgs, '--id', item.id, '--theme', 'food']);
  assert.equal((await cli(['itinerary', 'show', '--store', store, '--trip', trip, '--id', item.id])).themeSubtype, undefined);
  await cli(['itinerary', 'update', ...fileArgs, '--id', item.id, '--theme', 'sightseeing', '--theme-subtype', 'garden']);
  assert.equal((await cli(['expense', 'summary', '--store', store, '--trip', trip])).total, 24500);
  await cli(['itinerary', 'add', ...fileArgs, '--date', '2026-11-07', '--time', '12:00', '--place', '습지']);
  const second = (await cli(['itinerary', 'list', '--store', store, '--trip', trip]))[1];
  await cli(['itinerary', 'move', ...fileArgs, '--id', second.id, '--target', item.id]);
  assert.equal((await cli(['itinerary', 'list', '--store', store, '--trip', trip]))[0].id, second.id);
  await cli(['itinerary', 'complete', ...fileArgs, '--id', item.id]);
  await cli(['companion', 'add', ...fileArgs, '--name', '친구']);
  const person = (await cli(['companion', 'list', '--store', store, '--trip', trip]))[0];
  await cli(['expense', 'add', ...fileArgs, '--date', '2026-11-07', '--description', '간식', '--category', '식비', '--amount', '1000', '--payer', `companion:${person.id}`]);
  await cli(['companion', 'remove', ...fileArgs, '--id', person.id], { code: 2 });
  await cli(['reservation', 'add', ...fileArgs, '--type', 'stay', '--title', '정원 호텔', '--date', '2026-11-07', '--end-date', '2026-11-09', '--reference', 'ABC']);
  const stays = (await cli(['itinerary', 'list', '--store', store, '--trip', trip])).filter(row => row.theme === 'lodging'); assert.equal(stays.length, 2);
  await cli(['itinerary', 'update', ...fileArgs, '--id', stays[0].id, '--time', '22:30', '--end-time', '07:00']);
  const savedStay = (await cli(['itinerary', 'list', '--store', store, '--trip', trip])).find(row => row.id === stays[0].id);
  assert.deepEqual([savedStay.time, savedStay.endTime], ['22:30', '07:00'], 'Shared lodging start/end fields persist through CLI reads');
  await cli(['itinerary', 'update', ...fileArgs, '--id', stays[0].id, '--data', '{"time":""}'], { code: 2 });
  await cli(['itinerary', 'update', ...fileArgs, '--id', stays[0].id, '--end-time', '23:00']);
  await cli(['packing', 'add', ...fileArgs, '--name', '우산']); const packing = (await cli(['packing', 'list', '--store', store, '--trip', trip]))[0];
  await cli(['packing', 'check', ...fileArgs, '--id', packing.id]);
  await cli(['note', 'set', ...fileArgs, '--text', '첫 공동 메모']); await cli(['note', 'append', ...fileArgs, '--text', '\n두 번째 줄']);
  assert.equal((await cli(['note', 'show', '--store', store, '--trip', trip])).text, '첫 공동 메모\n두 번째 줄');
  await cli(['comment', 'add', ...fileArgs, '--text', '일정 확인', '--target', item.id]); assert.equal((await cli(['comment', 'list', '--store', store, '--trip', trip])).length, 1);
  const bill = await cli(['settlement', 'preview', '--store', store, '--trip', trip]); assert.equal(bill.calculation.total, 25500); assert.equal(bill.calculation.members.reduce((sum, member) => sum + member.balance, 0), 0);
  await cli(['settlement', 'finalize', ...fileArgs]);
  await cli(['report', 'export', '--store', store, '--trip', trip, '--format', 'csv', '--out', path.join(out, 'expenses.csv'), '--overwrite']);
  await cli(['report', 'export', '--store', store, '--trip', trip, '--format', 'ics', '--out', path.join(out, 'calendar.ics'), '--overwrite']);
  await cli(['report', 'export', '--store', store, '--trip', trip, '--format', 'html', '--out', path.join(out, 'report.html'), '--overwrite']);
  const exported = path.join(out, 'backup.json'); await cli(['backup', 'export', '--store', store, '--out', exported, '--overwrite']);
  const copyStore = path.join(out, 'restored.json'); await fs.rm(copyStore, { force: true });
  await cli(['backup', 'import', '--store', copyStore, '--file', exported]);
  const copyTrip = (await cli(['trip', 'list', '--store', copyStore]))[0].id; assert.notEqual(copyTrip, trip);
  assert.equal((await cli(['note', 'show', '--store', copyStore, '--trip', copyTrip])).text, '첫 공동 메모\n두 번째 줄');
  await cli(['trip', 'archive', ...fileArgs]); assert.equal((await cli(['trip', 'list', '--store', store])).length, 0);
  await cli(['trip', 'restore', ...fileArgs]);
  await cli(['packing', 'update', ...fileArgs, '--id', packing.id, '--name', '큰 우산']);
  const history = await cli(['history', 'list', '--store', store, '--trip', trip]); await cli(['history', 'restore', ...fileArgs, '--id', history.at(-1).id]);
  assert.equal((await cli(['packing', 'show', '--store', store, '--trip', trip, '--id', packing.id])).name, '우산');
  await assert.rejects(atomicWrite(store, 'x', { overwrite: true, expectedHash: 'stale' }), error => error.code === 'CONFLICT');
  const staleLock = path.join(out, 'abandoned.lock');
  const deadPid = await new Promise((resolve, reject) => { const child = spawn(process.execPath, ['-e', 'process.exit(0)'], { windowsHide: true }); const pid = child.pid; child.once('error', reject); child.once('exit', () => resolve(pid)); });
  await fs.writeFile(staleLock, JSON.stringify({ pid: deadPid, token: 'abandoned', createdAt: 0 }));
  assert.equal(await withLock(staleLock, () => 'recovered'), 'recovered');
  await withLock(staleLock, async () => assert.rejects(withLock(staleLock, () => assert.fail('active lock was stolen')), error => error.code === 'CONFLICT'));
}
async function cloudStore() {
  const created = await cli(['trip', 'create', '--name', '서버 CLI 여행', '--start', '2026-11-07', '--end', '2026-11-09']);
  const serverId = created.tripId;
  await cli(['auth', 'status']); await cli(['trip', 'show', '--trip', created.appTripId]);
  await cli(['itinerary', 'add', '--trip', serverId, '--date', '2026-11-07', '--time', '10:00', '--place', '국가정원', '--theme-subtype', 'garden', '--cost', '4000', '--sync-expense', 'true']);
  const remoteItem = (await cli(['itinerary', 'list', '--trip', serverId]))[0];
  assert.equal(remoteItem.themeSubtype, 'garden', 'Cloud fixture retains the selected subtype');
  await cli(['itinerary', 'update', '--trip', serverId, '--id', remoteItem.id, '--cost', '6000']);
  assert.equal((await cli(['expense', 'summary', '--trip', serverId])).total, 6000);
  const writeCount = fixture.requests.filter(row => row.action === 'apply').length;
  await cli(['expense', 'add', '--trip', serverId, '--date', '2026-11-07', '--category', '식비', '--description', '미리보기', '--amount', '1000', '--dry-run']);
  assert.equal(fixture.requests.filter(row => row.action === 'apply').length, writeCount);
  fixture.dropNextApply();
  const uncertain = await cli(['expense', 'add', '--trip', serverId, '--date', '2026-11-07', '--category', '식비', '--description', '응답 유실', '--amount', '1000'], { code: 6 });
  assert.equal(uncertain.code, 'REQUEST_UNCERTAIN');
  await cli(['operation', 'retry', '--id', uncertain.details.journalId]); await cli(['operation', 'retry', '--id', uncertain.details.journalId]);
  assert.equal((await cli(['expense', 'list', '--trip', serverId])).length, 2, 'retries must not duplicate an expense');
  const config = { url: fixture.origin, publishableKey: 'sb_publishable_fixture', profile: 'default' }, identity = { token: fixture.actors[0], user: { id: fixture.actors[0] } };
  const adapter = new CloudAdapter(config, identity, { journal: new Journal(config, identity, path.join(out, 'direct')) });
  const stale = await adapter.read(serverId);
  await adapter.apply(stale, Domain.mutate(stale.snapshot, 'itinerary', 'update', { id: remoteItem.id, data: { place: '새 장소' } }));
  await assert.rejects(adapter.apply(stale, Domain.mutate(stale.snapshot, 'itinerary', 'update', { id: remoteItem.id, data: { place: '겹친 장소' } })), error => error.code === 'CONFLICT');
  await cli(['note', 'append', '--trip', serverId, '--text', '서버 공동 메모']); assert.equal((await cli(['note', 'show', '--trip', serverId])).text, '서버 공동 메모');
  await cli(['comment', 'add', '--trip', serverId, '--target', remoteItem.id, '--text', '서버 댓글']);
  assert.equal((await cli(['comment', 'list', '--trip', serverId])).length, 1);
  const ticket = path.join(out, 'ticket.pdf'); await fs.writeFile(ticket, '%PDF-1.4\nfixture attachment\n%%EOF');
  await cli(['attachment', 'upload', '--trip', serverId, '--id', remoteItem.id, '--file', ticket]);
  const downloaded = path.join(out, 'download.pdf'); await cli(['attachment', 'download', '--trip', serverId, '--id', remoteItem.id, '--out', downloaded, '--overwrite']);
  assert.equal(hash(await fs.readFile(ticket)), hash(await fs.readFile(downloaded)));
  await cli(['settlement', 'preview', '--trip', serverId]); await cli(['settlement', 'finalize', '--trip', serverId]);
  const invite = await cli(['invite', 'create', '--trip', serverId, '--role', 'viewer']);
  await cli(['invite', 'resolve', '--token', invite.token], { actor: fixture.actors[2] });
  await cli(['invite', 'accept', '--token', invite.token], { actor: fixture.actors[2] });
  await cli(['expense', 'add', '--trip', serverId, '--date', '2026-11-07', '--category', '식비', '--description', '권한 없음', '--amount', '1'], { code: 4, actor: fixture.actors[2] });
  await cli(['member', 'list', '--trip', serverId]); await cli(['member', 'set', '--trip', serverId, '--user', fixture.actors[2], '--role', 'editor']);
  await cli(['trip', 'privacy', '--trip', serverId, '--data', '{"shareExpenses":false}']);
  await cli(['expense', 'add', '--trip', serverId, '--date', '2026-11-07', '--category', '식비', '--description', '비공개', '--amount', '1'], { code: 4 });
  await cli(['trip', 'privacy', '--trip', serverId, '--data', '{"shareExpenses":true}']);
  const cloudBackup = path.join(out, 'cloud-backup.json'); await cli(['backup', 'export', '--trip', serverId, '--out', cloudBackup, '--overwrite']);
  const restored = await cli(['backup', 'import', '--file', cloudBackup]); assert.equal(restored.trips[0].restoration, 'complete');
  assert.equal((await cli(['note', 'show', '--trip', restored.trips[0].tripId])).text, '서버 공동 메모');
  await cli(['trip', 'archive', '--trip', serverId]); await cli(['trip', 'restore', '--trip', serverId]);
  await cli(['itinerary', 'remove', '--trip', serverId, '--id', remoteItem.id]);
  assert.equal((await cli(['expense', 'summary', '--trip', serverId])).total, 1000, 'linked expense removed atomically');
  await cli(['packing', 'add', '--trip', serverId, '--name', '복원할 준비물']);
  const changes = await cli(['history', 'list', '--trip', serverId]);
  await cli(['history', 'restore', '--trip', serverId, '--sequence', String(changes.history[0].sequence)]);
  assert.equal((await cli(['packing', 'list', '--trip', serverId])).length, 0);
  await cli(['member', 'profile', '--trip', serverId, '--name', '새 표시 이름'], { actor: fixture.actors[2] });
  await cli(['trip', 'transfer', '--trip', serverId, '--user', fixture.actors[2]]);
  await cli(['trip', 'leave', '--trip', serverId]);
  await cli(['trip', 'show', '--trip', serverId], { code: 3 });
  assert.equal((await cli(['trip', 'show', '--trip', serverId], { actor: fixture.actors[2] })).role, 'owner');
}
async function commands() {
  const testHelp = await cli(['dev', 'test', '--help'], { json: false });
  const listedSuites = testHelp.match(/dev test --suite (\S+)/)?.[1].split('|');
  const expectedScripts = ['test', ...Object.keys(require('../package.json').scripts).filter(name => name.startsWith('test:') && name !== 'test:all')];
  assert.deepEqual(listedSuites, expectedScripts.map(name => name === 'test' ? 'all' : name.slice('test:'.length)));
  for (const suite of ['all', 'sync', 'terminal', 'terminal:visual', 'allocation', 'tools']) {
    const plan = await cli(['dev', 'test', '--suite', suite, '--dry-run']);
    assert.deepEqual(plan.command, ['npm', 'run', suite === 'all' ? 'test' : `test:${suite}`]);
  }
  const unknownSuite = await cli(['dev', 'test', '--suite', 'unknown', '--dry-run'], { code: 2 });
  assert.equal(unknownSuite.code, 'USAGE');
  await cli(['dev', 'build', '--dry-run']);
  await testDeploy();
  if (process.platform === 'win32') { const { protectedData } = require('../cli/lib/session-store'); const secret = Buffer.from('test-session-do-not-log'); assert((await protectedData(await protectedData(secret), true)).equals(secret)); }
}
async function testDeploy() {
  const calls = [], responses = { 'branch --show-current': 'main\n', 'remote get-url origin': 'https://github.com/LOG-JJ/TripLOG.git\n', 'rev-parse HEAD': 'fixture-head\n', 'status --porcelain=v1 -z --untracked-files=all': ' M cli/index.js\0 M unrelated.js\0?? artifacts/design/20260101-x/a.png\0', 'diff --cached --name-only -z': '' };
  const runner = async (_command, args) => { calls.push(args.join(' ')); return { code: 0, stdout: responses[args.join(' ')] || '', stderr: '' }; };
  const plan = await deployPlan({ files: ['cli/index.js'] }, runner); assert(plan.blockers.length); assert.deepEqual(plan.unselected, ['unrelated.js']); assert.equal(plan.uncommittedArtifacts, 1, 'new mockups do not hold a deployment back');
  await assert.rejects(deployRun({ files: ['cli/index.js'], message: 'test' }, { runner, npmRunner: async () => assert.fail('tests must not start for blocked plan') }), error => error.code === 'CONFLICT');
  assert(!calls.some(call => /^(add|commit|push)/.test(call)));
  const successfulCalls = [], npmCalls = []; let built = false, committed = false, staged = [];
  const successfulRunner = async (_command, args) => {
    successfulCalls.push(args);
    const key = args.join(' ');
    if (key === 'branch --show-current') return { stdout: 'main\n' };
    if (key === 'remote get-url origin') return { stdout: 'https://github.com/LOG-JJ/TripLOG.git\n' };
    if (key === 'rev-parse HEAD') return { stdout: committed ? 'new-commit\n' : 'original-commit\n' };
    if (key === 'status --porcelain=v1 -z --untracked-files=all') return { stdout: ' M cli/index.js\0' + (built ? ' M Travel.html\0 M sw.js\0' : '') };
    if (key === 'diff --cached --name-only -z') return { stdout: staged.join('\0') + (staged.length ? '\0' : '') };
    if (key === 'rev-list --left-right --count HEAD...origin/main') return { stdout: '0\t0\n' };
    if (args[0] === 'add') staged = args.slice(2);
    if (args[0] === 'commit') committed = true;
    return { stdout: '', code: 0 };
  };
  const deployed = await deployRun({ files: ['cli/index.js'], message: 'CLI integration' }, {
    runner: successfulRunner,
    npmRunner: async (args, more) => { npmCalls.push(args); if (args[1] === 'build') built = true; else assert.match(more.env.TRIPLOG_TEST_ATTEMPT, /^[0-9a-f]{16}$/); }, say: () => {},
    status: async () => ({ automaticDeployment: 'unverified', liveBuild: null }),
  });
  assert.deepEqual(npmCalls, [['test'], ['run', 'test:browser'], ['run', 'build']]);
  assert.deepEqual(staged.sort(), ['Travel.html', 'cli/index.js', 'sw.js'].sort());
  assert.deepEqual(successfulCalls.find(args => args[0] === 'push'), ['push', 'origin', 'HEAD:main']);
  assert.equal(deployed.gitPush, 'completed'); assert.equal(deployed.automaticDeployment, 'unverified');
  assert.deepEqual(Object.keys(deployed.seconds), ['test', 'test:browser', 'build', 'push', 'untilPush', 'live']);
  // A failing group lets the next one finish, and nothing is built or pushed.
  const tried = []; built = committed = false; staged = []; successfulCalls.length = 0;
  await assert.rejects(deployRun({ files: ['cli/index.js'], message: 'CLI integration' }, { runner: successfulRunner, say: () => {}, status: () => assert.fail('nothing was pushed'), npmRunner: async args => { tried.push(args.at(-1)); if (args[0] === 'test') throw Object.assign(new Error('failed'), { code: 'COMMAND_FAILED', details: { exitCode: 1 } }); } }), error => error.code === 'COMMAND_FAILED' && error.details.failed.join() === 'test');
  assert.deepEqual(tried, ['test', 'test:browser']); assert(!successfulCalls.some(args => ['add', 'commit', 'push'].includes(args[0])));
  // Old and new answers alternate at first; without a match it stays unverified.
  const answers = ['unverified', 'unverified', 'verified']; assert.equal((await awaitLive({ check: async () => ({ automaticDeployment: answers.shift() }), every: 1, limit: 5000 })).automaticDeployment, 'verified'); assert.equal(answers.length, 0);
  assert.equal((await awaitLive({ check: async () => ({ automaticDeployment: 'unverified' }), every: 1, limit: 20 })).automaticDeployment, 'unverified');
  const status = await deployStatus({ runner: async () => ({ stdout: '<meta name="triplog-build" content="abc"/>' }), fetcher: async url => ({ ok: true, text: async () => String(url).includes('sw.js') ? 'build abc' : '<meta name="triplog-build" content="other"/>' }) });
  assert.equal(status.automaticDeployment, 'unverified');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
