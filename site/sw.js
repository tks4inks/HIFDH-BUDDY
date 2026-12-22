// App files: network first, so a new deploy shows at once. Page photos and fonts: cache first.
const C='safha-4';
self.addEventListener('install',()=>self.skipWaiting());
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==C).map(x=>caches.delete(x)))).then(()=>clients.claim())));
self.addEventListener('fetch',e=>{
  const u=new URL(e.request.url);
  if(e.request.method!=='GET'||u.origin!==location.origin||/^\/(api|\.netlify)\//.test(u.pathname))return;
  const save=async r=>{if(r.ok)(await caches.open(C)).put(e.request,r.clone());return r};
  if(/\/(pages|fonts)\//.test(u.pathname))e.respondWith(caches.match(e.request).then(h=>h||fetch(e.request).then(save)));
  else e.respondWith(fetch(e.request).then(save).catch(()=>caches.match(e.request).then(h=>h||caches.match('./'))));
});
