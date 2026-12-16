/* Offline support: keeps a copy of the app on the phone so it opens without internet. */
const CACHE = 'hammoud-5b0ca5c232-b';
const FILES = ["./", "assets/app-180.png", "assets/app-192.png", "assets/app-512.png", "assets/hammoud-logo-horizontal-white.svg", "assets/hammoud-logo-horizontal.svg", "assets/hammoud-logo-white.svg", "assets/hammoud-logo.svg", "assets/hammoud-mark.svg", "assets/icon.png", "index.html", "js/app.js", "js/brand.js", "js/config.js", "js/db.js", "js/i18n.js", "js/lib/html2canvas.min.js", "js/lib/jspdf.umd.min.js", "js/lib/sql-asm.js", "js/lib/xlsx.full.min.js", "js/pages/cash.js", "js/pages/catalog.js", "js/arabic-names.js", "js/pages/dashboard.js", "js/pages/forecast.js", "js/pages/guide.js", "js/pages/importer.js", "js/pages/inventory.js", "js/pages/partners.js", "js/pages/pos.js", "js/pages/purchases.js", "js/pages/reports.js", "js/pages/sales.js", "js/pages/settings.js", "js/seed-products.js", "js/seed.js", "js/services.js", "js/sync.js", "js/ui.js", "js/web.js", "js/whatsapp.js", "js/xlsximg.js", "manifest.json", "styles.css"];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return; // Google Drive and sign-in always go to the internet
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
