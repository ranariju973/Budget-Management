import { createHash } from 'node:crypto';

export default function offlineShell() {
  return {
    name: 'finkart-offline-shell',
    apply: 'build',
    generateBundle: { order: 'post', handler(_, bundle) {
      // The embedded Android build already carries its assets inside the APK.
      if (!bundle['index.html']) return;
      const files = Object.entries(bundle)
        .filter(([name, output]) => !name.endsWith('.map') &&
          (output.type === 'asset' || output.isEntry || name.includes('QuickAdd') || name.includes('motionFeatures')))
        .map(([name]) => '/' + name);
      const cacheName = 'finkart-shell-' + createHash('sha256').update(files.join('|')).digest('hex').slice(0, 12);
      const worker = `
importScripts('/sw.js');
const cacheName = ${JSON.stringify(cacheName)};
const appShell = ${JSON.stringify([...files, '/favicon.svg', '/logo.svg', '/logo-192.png', '/logo-512.png', '/manifest.webmanifest'])};
self.addEventListener('install', event => event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(appShell))));
self.addEventListener('activate', event => event.waitUntil((async () => {
  const names = await caches.keys();
  await Promise.all(names.filter(name => name.startsWith('finkart-shell-') && name !== cacheName).map(name => caches.delete(name)));
  await self.clients.claim();
})()));
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate' && !url.pathname.endsWith('.apk')) {
    event.respondWith(fetch(request).catch(() => caches.open(cacheName).then(cache => cache.match('/index.html', { ignoreVary: true }))));
    return;
  }
  if (!url.pathname.startsWith('/assets/') && !appShell.includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    // A crossorigin module request may carry a different Origin header from
    // precache. These static assets are identical and private API URLs are skipped.
    const cached = await cache.match(url.pathname + url.search, { ignoreVary: true });
    if (cached) return cached;
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone()).catch(() => {});
    return response;
  })());
});
`;
      this.emitFile({ type: 'asset', fileName: 'service-worker.js', source: worker });
    } },
  };
}
