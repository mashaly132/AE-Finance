/* AE Finance PWA: offline app shell ONLY — NEVER cache API/auth/financial data.
   During a live unlocked session, accounting records are managed separately
   by the existing per-user IndexedDB layer and synchronized when online.
   Generated placeholders are substituted at build time. */
const CACHE_NAME='ae-finance-shell-__CACHE_VERSION__';
const CACHE_PREFIX='ae-finance-shell-';
const PRECACHE=__PRECACHE_LIST__;
const SAFE_STATIC=/^\/(?:assets\/[a-zA-Z0-9_.\-]+\.(?:js|css|png|svg|webp|woff2?)|icons\/(?:icon-192|icon-512|icon-maskable-512|favicon-64|apple-touch-icon)\.png|office-logo\.png|manifest\.webmanifest)$/;

self.addEventListener('install', event=>{
  event.waitUntil((async()=>{
    const cache=await caches.open(CACHE_NAME);
    // A failed preload never causes sensitive data to be cached.
    await cache.addAll(PRECACHE.map(path=>new Request(path,{cache:'reload'})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names.filter(name=>name.startsWith(CACHE_PREFIX)&&name!==CACHE_NAME)
      .map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET'||request.headers.has('Authorization'))return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      try{
        const response=await fetch(request);
        if(response.ok&&(response.headers.get('Content-Type')||'').includes('text/html')){
          const cache=await caches.open(CACHE_NAME);
          await cache.put('/index.html',response.clone());
        }
        return response;
      }catch{
        const cache=await caches.open(CACHE_NAME);
        return await cache.match('/index.html')||
          new Response('AE-Finance: لا يوجد اتصال بالإنترنت.',{
            status:503,headers:{'Content-Type':'text/plain; charset=utf-8'}
          });
      }
    })());
    return;
  }
  if(!SAFE_STATIC.test(url.pathname))return;
  event.respondWith((async()=>{
    const cached=await caches.match(request);
    if(cached)return cached;
    const response=await fetch(request);
    if(response.ok&&response.type==='basic'){
      const cache=await caches.open(CACHE_NAME);
      await cache.put(request,response.clone());
    }
    return response;
  })());
});
