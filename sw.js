// Ascensión 4.1: actualización de interfaz del entrenador (2026-12-23).
const SHELL='ascension-shell-v41',PRIVATE='ascension-private-v41';
const ASSETS=['index.html','style.css','data.js','app.js','v3.js','mobile.js','merge.js','sync.js','private-library.js','books.json','knowledge_seed.json','viewer.html','manifest.json','icon-192.png','icon-512.png'];
const base=self.registration.scope;
const key=path=>new URL(path,base).href;
const textType=path=>path.endsWith('.html')?'text/html':path.endsWith('.js')?'application/javascript':path.endsWith('.css')?'text/css':path.endsWith('.json')?'application/json':null;
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(SHELL);
 await Promise.all(ASSETS.map(async path=>{
  const r=await fetch(key(path),{cache:'reload',redirect:'error'});
  if(!r.ok||r.redirected)throw Error('Archivo no disponible: '+path);
  const bytes=await r.arrayBuffer(),type=textType(path);
  if(type){new TextDecoder('utf-8',{fatal:true}).decode(bytes);await c.put(key(path),new Response(bytes,{headers:{'Content-Type':type+'; charset=utf-8'}}))}
  else await c.put(key(path),new Response(bytes,{headers:{'Content-Type':'image/png'}}))
 }));
 await self.skipWaiting();
})()));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!u.href.startsWith(base))return;
 const path=u.pathname.slice(new URL(base).pathname.length);
 if(path.startsWith('pages/')){e.respondWith((async()=>await (await caches.open(PRIVATE)).match(key(path))||new Response('Importa la biblioteca privada',{status:404}))());return}
 const asset=(path===''||path==='index.html')?'index.html':path==='viewer.html'?'viewer.html':ASSETS.includes(path)?path:null;
 if(asset)e.respondWith((async()=>await (await caches.open(SHELL)).match(key(asset))||fetch(e.request))());
});
