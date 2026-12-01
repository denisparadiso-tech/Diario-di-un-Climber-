const name = 'climber-static-v2';
const paths = ['./','./index.html','./style.css','./core.js','./app.js','./manifest.webmanifest','./icon-192.png','./icon-512.png'];
self.addEventListener('install', event => event.waitUntil(caches.open(name).then(cache => cache.addAll(paths.map(path => new Request(new URL(path,self.registration.scope),{cache:'reload'}))))));
self.addEventListener('activate', event => event.waitUntil(caches.keys().then(keys => Promise.all(keys
  .filter(key => key.startsWith('climber-static-') && key !== name).map(key => caches.delete(key))))));
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  url.hash = '';
  const asset = paths.find(path => new URL(path,self.registration.scope).href === url.href);
  if (!asset) return;
  event.respondWith(caches.open(name).then(cache => cache.match(asset)).then(hit => hit || fetch(request)));
});
