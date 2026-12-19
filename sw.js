const prefix='receipt-scanner-shell-', version=prefix+'3'
const assets=['./review.js','./merge.js','./ocr.js','./ort.wasm.min.js','./opencv.js','./ort-wasm-simd.wasm','./ort-wasm.wasm','./rec.onnx','./det.onnx','./keys.json','./','./index.html','./app.js','./style.css','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png']
self.addEventListener('install',e=>e.waitUntil(caches.open(version).then(c=>c.addAll(assets))))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
  for(const key of await caches.keys())if(key.startsWith(prefix)&&key!==version)await caches.delete(key)
  await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
  if(e.request.method==='GET'&&e.request.url.startsWith(self.registration.scope)){
    e.respondWith(caches.open(version).then(async c=>await c.match(e.request,{ignoreSearch:true})||fetch(e.request)))
  }
})


