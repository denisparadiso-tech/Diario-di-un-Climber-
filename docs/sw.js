const release = '10';
const name = 'climber-static-v'+release;
const scope = self.registration.scope;
const appPath = new URL(scope).pathname;
const versioned = ['style.css','core.js','health.js','explore.js','account-config.js','account.js','training-analysis.js','timers.js','routines.js','app.js'].map(file=>file+'?v='+release);
const paths = ['./','./index.html','./manifest.webmanifest','./icon-192.png','./icon-512.png',
  './media/boulder.webp','./api/v1/','./api/v1/catalogo.json',...versioned];
const assets = new Set(paths.map(path=>new URL(path,scope).href));
self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(name);
  await cache.addAll([...assets].map(url=>new Request(url,{cache:'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async()=>{
  const keys=await caches.keys();
  await Promise.all(keys.filter(key=>key.startsWith('climber-static-') && key!==name).map(key=>caches.delete(key)));
  await self.clients.claim();
})()));
async function appNavigation(request) {
  try {
    const response=await fetch(request,{cache:'no-cache'});
    if (response.ok || response.status<500) return response;
  } catch {}
  return await (await caches.open(name)).match(new URL('./',scope).href) ?? Response.error();
}
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method!=='GET') return;
  const url = new URL(request.url);
  url.hash='';
  if (url.origin===self.location.origin && request.mode==='navigate' && [appPath,appPath+'index.html'].includes(url.pathname)) {
    event.respondWith(appNavigation(request));
  } else if (assets.has(url.href)) {
    event.respondWith(caches.open(name).then(cache=>cache.match(url.href)).then(hit=>hit || fetch(request)));
  }
});
