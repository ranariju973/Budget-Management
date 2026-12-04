// Publish the verified APK, then update the website's stable download redirect.
// Run from any directory: node backend/scripts/publish-android-preview.js [apk-path]
const fs = require('node:fs/promises');
const path = require('node:path');
const { createHash } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const { readSignedApk, assertReleaseOrder, readPublishedRelease, publishReleaseManifest } = require('../utils/androidRelease');
require('dotenv').config({ path: path.join(__dirname, '../.env'), quiet: true });

const root = path.resolve(__dirname, '../..');
const bucket = 'android-previews';
const contentType = 'application/vnd.android.package-archive';
const previewLimit = 45 * 1024 * 1024;
const chunkSize = 6 * 1024 * 1024;
const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function uploadPreview(objectPath, bytes) {
  const endpoint = new URL('/storage/v1/upload/resumable', process.env.SUPABASE_URL);
  endpoint.hostname = endpoint.hostname.replace(/^([a-z0-9]+)\.supabase\.co$/, '$1.storage.supabase.co');
  const key = process.env.SUPABASE_SERVICE_KEY;
  const headers = { Authorization: `Bearer ${key}`, apikey: key, 'Tus-Resumable': '1.0.0' };
  const metadata = { bucketName: bucket, objectName: objectPath, contentType, cacheControl: '31536000' };
  const created = await fetch(endpoint, {
    method: 'POST',
    headers: {
      ...headers,
      'Upload-Length': String(bytes.length),
      'Upload-Metadata': Object.entries(metadata)
        .map(([name, value]) => `${name} ${Buffer.from(value).toString('base64')}`).join(','),
    },
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
  });
  if (created.status === 409) return; // The public hash is verified below.
  if (!created.ok || !created.headers.has('location')) {
    throw new Error(`Could not start the APK upload: HTTP ${created.status}.`);
  }
  const destination = new URL(created.headers.get('location'), endpoint);
  if (destination.origin !== endpoint.origin) throw new Error('Unexpected APK upload location.');
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.subarray(offset, offset + chunkSize);
    const uploaded = await fetch(destination, {
      method: 'PATCH',
      headers: { ...headers, 'Content-Type': 'application/offset+octet-stream', 'Upload-Offset': String(offset) },
      body: chunk,
      redirect: 'error',
      signal: AbortSignal.timeout(60000),
    });
    if (uploaded.status === 409) return;
    if (!uploaded.ok || uploaded.headers.get('upload-offset') !== String(offset + chunk.length)) {
      throw new Error(`APK upload failed at byte ${offset}: HTTP ${uploaded.status}.`);
    }
  }
}

async function main() {
  const apkPath = path.resolve(process.argv[2] || path.join(root, 'artifacts/FinKart-Preview.apk'));
  const bytes = await fs.readFile(apkPath);
  if (!apkPath.endsWith('.apk') || bytes.readUInt32LE(0) !== 0x04034b50) {
    throw new Error('Expected a signed Android APK archive.');
  }
  if (bytes.length > previewLimit) throw new Error('Preview exceeds the 45 MiB APK limit.');
  const sha256 = digest(bytes);
  const apkInfo = await readSignedApk(apkPath);
  const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const previous = await readPublishedRelease(client);
  assertReleaseOrder(previous, { ...apkInfo, sha256 });
  const existing = await client.storage.getBucket(bucket);
  if (existing.error) {
    if (String(existing.error.statusCode) !== '404') throw existing.error;
    const created = await client.storage.createBucket(bucket, {
      public: true, allowedMimeTypes: [contentType], fileSizeLimit: previewLimit,
    });
    if (created.error) throw created.error;
  } else if (!existing.data.public) {
    throw new Error('The existing preview bucket is private; refusing to change its visibility.');
  } else if (existing.data.file_size_limit != null && bytes.length > existing.data.file_size_limit) {
    const updated = await client.storage.updateBucket(bucket, {
      public: existing.data.public,
      allowedMimeTypes: existing.data.allowed_mime_types ?? undefined,
      fileSizeLimit: previewLimit,
    });
    if (updated.error) throw updated.error;
  }
  const objectPath = `${sha256}/FinKart-Preview.apk`;
  await uploadPreview(objectPath, bytes);
  const { data } = client.storage.from(bucket).getPublicUrl(objectPath, {
    download: 'FinKart-Preview.apk',
  });
  const response = await fetch(data.publicUrl, { signal: AbortSignal.timeout(120000) });
  if (!response.ok) throw new Error(`Public APK verification failed: HTTP ${response.status}`);
  if (digest(Buffer.from(await response.arrayBuffer())) !== sha256) {
    throw new Error('Downloaded APK does not match the signed local artifact.');
  }
  const manifestUrl = await publishReleaseManifest(client, {
    ...apkInfo, apkUrl: data.publicUrl, sha256, bytes: bytes.length, publishedAt: new Date().toISOString(),
  });
  const configPath = path.join(root, 'frontend/vercel.json');
  const config = JSON.parse(await fs.readFile(configPath, 'utf8'));
  config.redirects = [
    ...(config.redirects || []).filter((item) => item.source !== '/FinKart-Preview.apk'),
    { source: '/FinKart-Preview.apk', destination: data.publicUrl, permanent: false },
  ];
  await fs.writeFile(configPath, `${JSON.stringify(config, null, 2)}\n`);
  console.log(JSON.stringify({ url: data.publicUrl, manifestUrl, version: apkInfo.versionName, versionCode: apkInfo.versionCode, sha256, bytes: bytes.length }, null, 2));
  console.log('Verified the APK and published its update metadata. Apps can detect this release immediately. Deploy the website to activate the download redirect.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
