// Service Worker der Web-App: hält die Seite und die Symbole im Gerät, damit Zenithora ohne Netz startet.
// Netz zuerst (neue Fassung sofort), sonst die Kopie. Nur für den eigenen Pfad (/zenithora/), Supabase und
// Kartenbilder gehen am Service Worker vorbei.
const KISTE = 'zenithora-v1';
const DATEIEN = ['./', './index.html', './manifest.json', './symbole/symbol-192.png', './symbole/symbol-512.png'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(KISTE).then((c) => c.addAll(DATEIEN)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n !== KISTE).map((n) => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;
  e.respondWith(fetch(e.request).then((antwort) => {
    if (antwort.ok) { const kopie = antwort.clone(); caches.open(KISTE).then((c) => c.put(e.request, kopie)); }
    return antwort;
  }).catch(() => caches.match(e.request).then((r) => r || caches.match('./index.html'))));
});
