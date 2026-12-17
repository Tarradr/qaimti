var CACHE='qaimti-v2';
var ASSETS=['./','./index.html','./styles.css','./app.js','./manifest.webmanifest','./icon-180.png','./icon-192.png','./icon-512.png'];
self.addEventListener('install',function(e){
  e.waitUntil(caches.open(CACHE).then(function(c){return c.addAll(ASSETS);}).then(function(){return self.skipWaiting();}));
});
self.addEventListener('activate',function(e){
  e.waitUntil(caches.keys().then(function(ks){
    return Promise.all(ks.filter(function(k){return k!==CACHE;}).map(function(k){return caches.delete(k);}));
  }).then(function(){return self.clients.claim();}));
});
self.addEventListener('fetch',function(e){
  var req=e.request;
  if(req.method!=='GET')return;
  if(new URL(req.url).origin!==location.origin)return;
  e.respondWith(fetch(req).then(function(r){
    var cp=r.clone();
    caches.open(CACHE).then(function(c){c.put(req,cp);});
    return r;
  }).catch(function(){
    return caches.match(req).then(function(hit){return hit||caches.match('./index.html');});
  }));
});
