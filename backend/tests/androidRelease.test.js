const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseApkInfo, assertReleaseOrder, publishReleaseManifest } = require('../utils/androidRelease');
const signer = 'a'.repeat(64);
const release = { packageName: 'com.budget.app.expo', versionCode: 3, versionName: '1.0.2', signingCertificateSha256: signer, sha256: 'b'.repeat(64) };

test('publisher reads the version and signer from the signed APK output', () => {
  assert.deepEqual(parseApkInfo("package: name='com.budget.app.expo' versionCode='3' versionName='1.0.2'", `V2 Signer: certificate SHA-256 digest: ${signer}`), { packageName: release.packageName, versionCode: 3, versionName: '1.0.2', signingCertificateSha256: signer });
  assert.throws(() => parseApkInfo('not an APK', 'unsigned'));
});
test('release publisher rejects downgrade, changed signing keys and reused build codes', () => {
  assert.doesNotThrow(() => assertReleaseOrder(release, release));
  assert.doesNotThrow(() => assertReleaseOrder(release, { ...release, versionCode: 4, sha256: 'c'.repeat(64) }));
  for (const change of [{ versionCode: 2 }, { signingCertificateSha256: 'c'.repeat(64) }, { packageName: 'other.app' }, { sha256: 'c'.repeat(64) }]) assert.throws(() => assertReleaseOrder(release, { ...release, ...change }));
});
test('release metadata is public read-only JSON, cacheable for zero seconds, and verified after upload', async () => {
  const original = global.fetch;
  let uploaded, options, bucketConfig;
  const client = { storage: {
    getBucket: async () => ({ error: { statusCode: '404' } }),
    createBucket: async (name, config) => { assert.equal(name, 'android-updates'); bucketConfig = config; return {}; },
    from: name => { assert.equal(name, 'android-updates'); return {
      upload: async (file, bytes, opts) => { assert.equal(file, 'latest.json'); uploaded = bytes.toString(); options = opts; return {}; },
      getPublicUrl: () => ({ data: { publicUrl: 'https://release.example/latest.json' } }),
    }; },
  } };
  global.fetch = async () => new Response(uploaded, { status: 200 });
  try {
    assert.equal(await publishReleaseManifest(client, release), 'https://release.example/latest.json');
    assert.equal(options.cacheControl, '0');
    assert.equal(options.contentType, 'application/json');
    assert.deepEqual(bucketConfig.allowedMimeTypes, ['application/json']);
    assert.equal(bucketConfig.public, true);
    assert.equal(bucketConfig.fileSizeLimit, 16384);
  } finally { global.fetch = original; }
});
test('publisher refuses to make an existing private bucket public', async () => {
  await assert.rejects(publishReleaseManifest({ storage: { getBucket: async () => ({ data: { public: false } }) } }, release), /refusing/);
});
