// GitHub Pages projects on the same host share CacheStorage. Preserve the
// original unqualified cache name for existing installs at the origin root.
const BASE=new URL(self.registration.scope).pathname;
const SUFFIX=BASE==='/'?'':'@'+BASE;
const CACHE='qingji-shell-v1.5.1-r1'+SUFFIX;
const ASSETS=['','index.html','style.css','app.js','updates.js','csv.js','csv-view.js','core.js','tags.js','reports.js','report-view.js','db.js','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png'].map(file=>BASE+file);
// Schema 4 is migrated only when the new page opens, with an atomic snapshot.
// Old schema 3 validators reject writes after that migration, preserving aliases.
// Activate only after the entire shell is cached; never reload an open draft.
// Reassess this policy before a future incompatible module/schema change.
self.addEventListener('install',event=>{event.waitUntil((async()=>{
  const cache=await caches.open(CACHE);
  // Refresh the entire release even when the host's HTTP cache still has old modules.
  await cache.addAll(ASSETS.map(path=>new Request(new URL(path,self.registration.scope),{cache:'reload'})));
  await self.skipWaiting();
})());});
self.addEventListener('activate',event=>{event.waitUntil((async()=>{
  for(const key of await caches.keys()){
    const match=key.match(/^qingji-shell-v\d+\.\d+\.\d+(?:-r\d+)?(.*)$/);
    if(match&&match[1]===SUFFIX&&key!==CACHE)await caches.delete(key);
  }
  await self.clients.claim();
})());});
self.addEventListener('fetch',event=>{
  const url=new URL(event.request.url);
  if(event.request.method!=='GET'||url.origin!==self.location.origin||!url.pathname.startsWith(BASE))return;
  const fromThisVersion=async key=>{const cache=await caches.open(CACHE);return await cache.match(key)||fetch(event.request);};
  if(event.request.mode==='navigate'&&[BASE,BASE+'index.html',BASE+'settings'].includes(url.pathname)){
    event.respondWith(fromThisVersion(BASE+'index.html'));return;
  }
  if(ASSETS.includes(url.pathname))event.respondWith(fromThisVersion(url.pathname));
});
