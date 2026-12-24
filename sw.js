/* Service worker — cache aplikasi agar dibuka instan (aset ber-hash cache-first, halaman stale-while-revalidate). */
const VERSION = 'bid-61044e59f8';
const SHELL = ['./', 'index.html', 'config.js', 'styles.bc0b96860c.css', 'app.0a61bedf78.js', 'vendor/lucide-0.469.0.min.js', 'vendor/chart-4.4.7.umd.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith('bid-') && k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // API Google & font tidak dicegat
  const immutable = /\/(app|styles)\.[0-9a-f]{10}\.(js|css)$/.test(url.pathname) || url.pathname.indexOf('/vendor/') !== -1;
  if (immutable) {
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res && res.ok) { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(req, copy)); }
      return res;
    })));
    return;
  }
  if (url.pathname.endsWith('/sw.js')) return;
  // halaman & config: tampilkan dari cache seketika, perbarui di belakang layar, beri tahu bila berubah
  e.respondWith(caches.open(VERSION).then((cache) => cache.match(req).then((hit) => {
    const net = fetch(req).then(async (res) => {
      if (res && res.ok) {
        const copy = res.clone();
        if (hit) {
          const [a, b] = await Promise.all([hit.clone().text(), res.clone().text()]);
          if (a !== b) self.clients.matchAll().then((cs) => cs.forEach((c) => c.postMessage({ type: 'UPDATE_READY' })));
        }
        cache.put(req, copy);
      }
      return res;
    }).catch(() => hit || cache.match('index.html'));
    return hit || net;
  })));
});
