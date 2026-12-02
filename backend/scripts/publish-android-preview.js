// Publish the verified APK, then update the website's stable download redirect.
// Run from any directory: node backend/scripts/publish-android-preview.js [apk-path]
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const root = path.resolve(__dirname, '../..');
const bucket = 'android-previews';
const contentType = 'application/vnd.android.package-archive';
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function main() {
  const apkPath = path.resolve(process.argv[2] || path.join(root, 'artifacts/FinKart-Preview.apk'));
  const bytes = await fs.readFile(apkPath);
  if (!apkPath.endsWith('.apk') || bytes.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('Expected a signed Android APK archive.');
  }
  if (bytes.length > 40 * 1024 * 1024) throw new Error('Preview exceeds the 40 MB bucket limit.');
  const sha256 = digest(bytes);
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const existing = await client.storage.getBucket(bucket);
  if (existing.error) {
    if (String(existing.error.statusCode) !== '404') throw existing.error;
    const created = await client.storage.createBucket(bucket, {
      public: true, allowedMimeTypes: [contentType], fileSizeLimit: 40 * 1024 * 1024,
    });
    if (created.error) throw created.error;
  } else if (!existing.data.public) {
    throw new Error('The existing preview bucket is private; refusing to change its visibility.');
  }
  const objectPath = `${sha256}/FinKart-Preview.apk`;
  const uploaded = await client.storage.from(bucket).upload(objectPath, bytes, {
    contentType, cacheControl: '31536000', upsert: false,
  });
  if (uploaded.error && String(uploaded.error.statusCode) !== '409') throw uploaded.error;
  const { data } = client.storage.from(bucket).getPublicUrl(objectPath, {
    download: 'FinKart-Preview.apk',
  });
  const response = await fetch(data.publicUrl, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`Public APK verification failed: HTTP ${response.status}`);
  if (digest(Buffer.from(await response.arrayBuffer())) !== sha256) {
    throw new Error('Downloaded APK does not match the signed local artifact.');
  }
  const configPath = path.join(root, 'frontend/vercel.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.redirects = [
    ...(config.redirects || []).filter((item) => item.source !== '/FinKart-Preview.apk'),
    { source: '/FinKart-Preview.apk', destination: data.publicUrl, permanent: false },
  ];
  await fs.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  console.log(JSON.stringify({ url: data.publicUrl, sha256, bytes: bytes.length }, null, 2));
  console.log('Verified download and updated frontend/vercel.json. Deploy the website to activate the redirect.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
