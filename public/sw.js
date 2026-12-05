const CACHE_PREFIX='vivu-assets-';
const CACHE_VERSION='v4';
const CACHE_NAME=`${CACHE_PREFIX}${CACHE_VERSION}`;
const DOCUMENTS=new Set(['/', '/index.html']);

self.addEventListener('install',event=>{
  event.waitUntil(self.skipWaiting());
});

self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const names=await caches.keys();
    await Promise.all(names
      .filter(name=>name.startsWith(CACHE_PREFIX)&&name!==CACHE_NAME)
      .map(name=>caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch',event=>{
  const request=event.request,url=new URL(request.url);
  if(request.method!=='GET'||url.origin!==self.location.origin)return;
  if(request.mode==='navigate'||DOCUMENTS.has(url.pathname)){
    event.respondWith(networkFirst(request));
    return;
  }
  if(/\.(?:glb|gltf|png|jpe?g|webp|avif|mp3|m4a|aac|flac|ogg|wav|webm|json|js|css|svg|woff2?)$/i.test(url.pathname)){
    event.respondWith(cacheFirst(request));
  }
});

async function networkFirst(request){
  const cache=await caches.open(CACHE_NAME);
  try{
    const response=await fetch(request);
    if(response.status===200)await cache.put(request,response.clone());
    return response;
  }catch(error){
    const cached=await cache.match(request);
    if(cached)return cached;
    throw error;
  }
}

async function cacheFirst(request){
  const cache=await caches.open(CACHE_NAME),cached=await cache.match(request);
  if(cached)return cached;
  const response=await fetch(request);
  if(response.status===200)await cache.put(request,response.clone());
  return response;
}
