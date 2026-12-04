const manifestUrl = 'https://bffxvyxlvfwoimnvautg.supabase.co/storage/v1/object/public/android-updates/latest.json';
const headers = { 'Cache-Control': 'no-store, max-age=0', 'X-Content-Type-Options': 'nosniff' };

// Resolve each download from the same verified release feed used by the APK.
// Keep the APK itself on Storage rather than proxying its bytes through Vercel.
export default {
  async fetch(request) {
    if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: 'GET, HEAD' } });
    try {
      const response = await fetch(`${manifestUrl}?check=${Date.now()}`, {
        headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
        redirect: 'error', signal: AbortSignal.timeout(10000),
      });
      if (!response.ok) throw new Error('Release feed unavailable');
      const release = await response.json();
      if (release.packageName !== 'com.budget.app.expo' || !Number.isSafeInteger(release.versionCode) || release.versionCode < 1 || typeof release.apkUrl !== 'string') throw new Error('Invalid release');
      const apk = new URL(release.apkUrl);
      if (apk.protocol !== 'https:' || apk.host !== 'bffxvyxlvfwoimnvautg.supabase.co' || apk.username || apk.password || apk.hash || !/^\/storage\/v1\/object\/public\/android-previews\/[a-f0-9]{64}\/FinKart-Preview\.apk$/.test(apk.pathname)) throw new Error('Invalid APK URL');
      return new Response(null, { status: 307, headers: { ...headers, Location: apk.href } });
    } catch {
      return new Response(request.method === 'HEAD' ? null : 'The app download is temporarily unavailable. Please try again.', { status: 503, headers: { ...headers, 'Content-Type': 'text/plain; charset=utf-8', 'Retry-After': '30' } });
    }
  },
};
