const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { execFileSync } = require('node:child_process');

const updateBucket = 'android-updates';
const updateFile = 'latest.json';
function parseApkInfo(badging, certificates) {
  const match = badging.match(/package: name='([^']+)' versionCode='(\d+)' versionName='([^']+)'/);
  const signer = certificates.match(/certificate SHA-256 digest: ([a-f0-9]{64})/i);
  if (!match || !signer || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(match[3])) throw new Error('Could not read signed APK version information.');
  return { packageName: match[1], versionCode: Number(match[2]), versionName: match[3], signingCertificateSha256: signer[1].toLowerCase() };
}
async function readSignedApk(apkPath) {
  const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT || path.join(os.homedir(), process.platform === 'darwin' ? 'Library/Android/sdk' : 'Android/Sdk');
  let versions;
  try { versions = (await fs.readdir(path.join(sdk, 'build-tools'))).sort((a,b) => b.localeCompare(a, undefined, { numeric: true })); }
  catch { throw new Error('Set ANDROID_HOME to the Android SDK before publishing an APK.'); }
  const tools = path.join(sdk, 'build-tools', versions[0]);
  const badging = execFileSync(path.join(tools, 'aapt2'), ['dump', 'badging', apkPath], { encoding: 'utf8' });
  const certs = execFileSync(path.join(tools, 'apksigner'), ['verify', '--print-certs', apkPath], { encoding: 'utf8' });
  const info = parseApkInfo(badging, certs);
  if (info.packageName !== 'com.budget.app.expo' || !Number.isSafeInteger(info.versionCode) || info.versionCode <= 0) throw new Error('Expected a signed FinKart Preview APK.');
  return info;
}
function assertReleaseOrder(previous, next) {
  if (!previous) return;
  if (previous.packageName !== next.packageName || previous.signingCertificateSha256 !== next.signingCertificateSha256) throw new Error('The release package or signing certificate does not match the published app.');
  if (next.versionCode < previous.versionCode || (next.versionCode === previous.versionCode && next.sha256 !== previous.sha256)) throw new Error('Increase android.versionCode before publishing a different APK.');
}
async function readPublishedRelease(client) {
  const { data } = client.storage.from(updateBucket).getPublicUrl(updateFile);
  const response = await fetch(data.publicUrl + '?check=' + Date.now(), { signal: AbortSignal.timeout(15000) });
  if (response.status === 400 || response.status === 404) return null;
  if (!response.ok) throw new Error(`Could not read published release: HTTP ${response.status}.`);
  return response.json();
}
async function publishReleaseManifest(client, release) {
  const existing = await client.storage.getBucket(updateBucket);
  if (existing.error) {
    if (String(existing.error.statusCode) !== '404') throw existing.error;
    const created = await client.storage.createBucket(updateBucket, { public: true, allowedMimeTypes: ['application/json'], fileSizeLimit: 16384 });
    if (created.error) throw created.error;
  } else if (!existing.data.public) throw new Error('The update metadata bucket must be public; refusing to change its visibility.');
  const body = JSON.stringify(release, null, 2) + '\n';
  const uploaded = await client.storage.from(updateBucket).upload(updateFile, Buffer.from(body), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  if (uploaded.error) throw uploaded.error;
  const { data } = client.storage.from(updateBucket).getPublicUrl(updateFile);
  const verified = await readPublishedRelease(client);
  if (JSON.stringify(verified) !== JSON.stringify(release)) throw new Error('The public update metadata did not match the verified APK.');
  return data.publicUrl;
}
module.exports = { parseApkInfo, readSignedApk, assertReleaseOrder, readPublishedRelease, publishReleaseManifest };
