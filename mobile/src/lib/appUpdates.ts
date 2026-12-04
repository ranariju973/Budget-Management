export const UPDATE_MANIFEST_URL = 'https://bffxvyxlvfwoimnvautg.supabase.co/storage/v1/object/public/android-updates/latest.json';
export const UPDATE_CHECK_INTERVAL = 15 * 60 * 1000;
const DOWNLOAD_HOST = 'bffxvyxlvfwoimnvautg.supabase.co';

export type AppRelease = {
  packageName: string;
  versionName: string;
  versionCode: number;
  apkUrl: string;
};

export function parseRelease(value: unknown, packageName: string): AppRelease | null {
  if (!value || typeof value !== 'object') return null;
  const r = value as Record<string, unknown>;
  if (r.packageName !== packageName || typeof r.versionName !== 'string' ||
      !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(r.versionName) || r.versionName.length > 64 ||
      !Number.isSafeInteger(r.versionCode) || Number(r.versionCode) <= 0 || Number(r.versionCode) > 2147483647 ||
      typeof r.apkUrl !== 'string') return null;
  try {
    const url = new URL(r.apkUrl);
    if (url.protocol !== 'https:' || url.host !== DOWNLOAD_HOST || url.username || url.password || url.hash ||
        !/^\/storage\/v1\/object\/public\/android-previews\/[a-f0-9]{64}\/FinKart-Preview\.apk$/.test(url.pathname)) return null;
  } catch { return null; }
  return { packageName, versionName: r.versionName, versionCode: Number(r.versionCode), apkUrl: r.apkUrl };
}

// Inject the network reader and clock so failures, throttling and version order
// can be checked without contacting production or running a native app.
export class UpdateChecker {
  private lastAttempt: number | null = null;
  private pending: Promise<AppRelease | null> | null = null;
  private dismissed = new Set<number>();
  constructor(private installedBuild: number, private packageName: string,
    private readManifest: () => Promise<unknown>, private now = Date.now) {}

  dismiss(release: AppRelease) { this.dismissed.add(release.versionCode); }

  check(): Promise<AppRelease | null> {
    if (!Number.isSafeInteger(this.installedBuild) || this.installedBuild <= 0) return Promise.resolve(null);
    if (this.pending) return this.pending;
    const elapsed = this.lastAttempt === null ? null : this.now() - this.lastAttempt;
    if (elapsed !== null && elapsed >= 0 && elapsed < UPDATE_CHECK_INTERVAL) return Promise.resolve(null);
    this.lastAttempt = this.now();
    this.pending = Promise.resolve().then(this.readManifest).then(raw => {
      const release = parseRelease(raw, this.packageName);
      return release && release.versionCode > this.installedBuild && !this.dismissed.has(release.versionCode) ? release : null;
    }).catch(() => null).finally(() => { this.pending = null; });
    return this.pending;
  }
}

export async function readPublishedRelease(): Promise<unknown> {
  const response = await fetch(`${UPDATE_MANIFEST_URL}?check=${Date.now()}`, {
    headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error('Update check unavailable');
  return response.json();
}
