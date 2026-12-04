import { test } from 'node:test';
import assert from 'node:assert/strict';
import handler from '../api/android-download.js';
const release = { packageName: 'com.budget.app.expo', versionCode: 3, versionName: '1.0.2', apkUrl: `https://bffxvyxlvfwoimnvautg.supabase.co/storage/v1/object/public/android-previews/${'a'.repeat(64)}/FinKart-Preview.apk?download=FinKart-Preview.apk` };

test('website downloads follow a newer published APK without redeploying', async () => {
  const previous = global.fetch;
  let current = release;
  global.fetch = async url => { assert.match(url, /android-updates\/latest.json\?check=/); return Response.json(current); };
  try {
    const first = await handler.fetch(new Request('https://finkert.vercel.app/FinKart-Preview.apk'));
    assert.equal(first.status, 307);
    assert.equal(first.headers.get('Location'), release.apkUrl);
    assert.match(first.headers.get('Cache-Control'), /no-store/);
    current = { ...release, versionCode: 4, apkUrl: release.apkUrl.replace('a'.repeat(64), 'b'.repeat(64)) };
    const next = await handler.fetch(new Request('https://finkert.vercel.app/FinKart-Preview.apk', { method: 'HEAD' }));
    assert.equal(next.headers.get('Location'), current.apkUrl);
    assert.equal(await next.text(), '');
  } finally { global.fetch = previous; }
});
test('invalid metadata never redirects to another app or an untrusted host', async () => {
  const previous = global.fetch;
  try {
    for (const change of [{ packageName: 'other.app' }, { versionCode: '3' }, { apkUrl: 'https://attacker.example/app.apk' }, { apkUrl: release.apkUrl.replace('https:', 'http:') }]) {
      global.fetch = async () => Response.json({ ...release, ...change });
      const result = await handler.fetch(new Request('https://finkert.vercel.app/FinKart-Preview.apk'));
      assert.equal(result.status, 503);
      assert.equal(result.headers.get('Location'), null);
    }
  } finally { global.fetch = previous; }
});
test('a feed outage returns a retryable error instead of an old APK', async () => {
  const previous = global.fetch;
  global.fetch = async () => { throw new Error('Offline'); };
  try { assert.equal((await handler.fetch(new Request('https://finkert.vercel.app/FinKart-Preview.apk'))).status, 503); }
  finally { global.fetch = previous; }
});
test('download route rejects mutation requests without fetching', async () => {
  const previous = global.fetch;
  global.fetch = async () => { throw new Error('Should not be called'); };
  try { assert.equal((await handler.fetch(new Request('https://finkert.vercel.app/FinKart-Preview.apk', { method: 'POST' }))).status, 405); }
  finally { global.fetch = previous; }
});
