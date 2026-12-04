const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/lib/appUpdates.ts'), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
const exportsObject = {};
vm.runInNewContext(code, { exports: exportsObject, URL, fetch, AbortSignal });
const { parseRelease, UpdateChecker, UPDATE_CHECK_INTERVAL } = exportsObject;
const id = 'com.budget.app.expo';
const release = { packageName: id, versionCode: 4, versionName: '1.0.3', apkUrl: `https://bffxvyxlvfwoimnvautg.supabase.co/storage/v1/object/public/android-previews/${'a'.repeat(64)}/FinKart-Preview.apk?download=FinKart-Preview.apk` };

test('a published newer build is detected and version names are retained', async () => {
  const checker = new UpdateChecker(3, id, async () => release);
  const found = await checker.check();
  assert.equal(found.versionName, '1.0.3');
  assert.equal(found.versionCode, 4);
});
test('equal and older builds never prompt, even with a higher version name', async () => {
  for (const versionCode of [2, 3]) assert.equal(await new UpdateChecker(3, id, async () => ({ ...release, versionCode, versionName: '99.0.0' })).check(), null);
});
test('untrusted links, wrong apps and malformed versions are rejected', () => {
  for (const change of [{ packageName: 'other.app' }, { versionCode: '4' }, { versionCode: 1.5 }, { versionCode: -1 }, { versionName: '<script>' }, { apkUrl: 'http://example.com/app.apk' }, { apkUrl: release.apkUrl.replace('bffxvyxlvfwoimnvautg.supabase.co','attacker.example') }, { apkUrl: release.apkUrl.replace('/android-previews/', '/private-files/') }]) assert.equal(parseRelease({ ...release, ...change }, id), null);
});
test('concurrent foreground checks share one request and then respect the cooldown', async () => {
  let calls = 0, resolve;
  const checker = new UpdateChecker(3, id, () => { calls++; return new Promise(r => { resolve = r; }); });
  const first = checker.check(), second = checker.check();
  assert.strictEqual(first, second);
  await Promise.resolve();
  resolve(release);
  await first;
  assert.equal(await checker.check(), null);
  assert.equal(calls, 1);
});
test('Later suppresses the same release this session but permits a newer release', async () => {
  let now = 0, current = release;
  const checker = new UpdateChecker(3, id, async () => current, () => now);
  checker.dismiss(await checker.check());
  now += UPDATE_CHECK_INTERVAL;
  assert.equal(await checker.check(), null);
  current = { ...release, versionCode: 5, versionName: '1.0.4' };
  now += UPDATE_CHECK_INTERVAL;
  assert.equal((await checker.check()).versionCode, 5);
});
test('network and missing-release failures stay quiet and recover later', async () => {
  let now = 0, fail = true;
  const checker = new UpdateChecker(3, id, async () => { if (fail) throw new Error('Offline'); return release; }, () => now);
  assert.equal(await checker.check(), null);
  fail = false; now += UPDATE_CHECK_INTERVAL;
  assert.equal((await checker.check()).versionName, '1.0.3');
});
test('unknown native build numbers do not request updates', async () => {
  let calls = 0;
  for (const build of [NaN, 0, -1]) assert.equal(await new UpdateChecker(build, id, async () => { calls++; return release; }).check(), null);
  assert.equal(calls, 0);
});

test('clock corrections do not suppress update checks indefinitely', async () => {
  let now = 100000;
  const checker = new UpdateChecker(3, id, async () => release, () => now);
  await checker.check();
  now = 0;
  assert.equal((await checker.check()).versionCode, 4);
});
