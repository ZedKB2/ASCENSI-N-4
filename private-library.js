(()=>{
 'use strict';
 const CACHE='ascension-private-v41';
 const previousSettings=renderSettings,previousRender=render;
 const key=p=>new URL(p,document.baseURI).href;
 const readyText=async()=>{
  if(!window.caches)return 'Abre la aplicación por HTTPS para usar almacenamiento sin conexión.';
  try{let cache=await caches.open(CACHE),books=await (await netFetch('books.json')).json(),count=0,total=0;for(let [b,v] of Object.entries(books))for(let n=1;n<=v.pages;n++){total++;if(await cache.match(key('pages/'+b+'/'+n+'.webp')))count++}
   return count===total&&await cache.match(key('knowledge-private.json'))?'Biblioteca completa: '+count+' páginas disponibles sin internet.':count+' / '+total+' páginas importadas. Selecciona el archivo privado.';
  }catch(e){return 'No se pudo verificar la biblioteca. '+e.message}
 };
 renderSettings=()=>previousSettings()+'<section class="panel"><h2>Biblioteca privada de Ascensión</h2><p>Importa una vez <strong>Biblioteca_privada.ascension</strong>, incluido en el ZIP. Conserva tus 302 láminas y los 406 fragmentos originales para búsquedas locales. Este archivo no se sube a GitHub ni a Supabase.</p><label class="field">Seleccionar archivo privado<input id="privateBookFile" type="file" accept=".ascension,.gz,.json,application/gzip,application/json"></label><div class="notice" id="privateBookStatus" aria-live="polite">Verificando biblioteca…</div><p class="muted">Los documentos adicionales de Conocimiento permanecen en el dispositivo donde los importaste. Para usarlos en otro dispositivo, importa una copia allí.</p></section>';
 render=()=>{previousRender();if(tab==='settings'){hook('privateBookFile',importPrivate,'change');const status=$('privateBookStatus');readyText().then(t=>{if(status.isConnected)status.textContent=t})}};
 async function importPrivate(e){
  const input=e.target,file=input.files[0],status=$('privateBookStatus');if(!file)return;
  input.disabled=true;status.textContent='Leyendo archivo privado…';
  try{
   if(!window.caches)throw Error('No se dispone de almacenamiento offline en esta dirección.');
   if(file.size>100*1024*1024)throw Error('Archivo demasiado grande.');
   let sig=new Uint8Array(await file.slice(0,2).arrayBuffer()),text;
   if(sig[0]===31&&sig[1]===139){if(!window.DecompressionStream)throw Error('El navegador no admite este formato. Actualiza Safari o usa el archivo descomprimido JSON.');text=await new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).text()}else text=await file.text();
   let pack=JSON.parse(text);text=null;
   if(pack.format!=='ascension-private-library-v1'||!pack.pages||!Array.isArray(pack.seed)||pack.seed.length!==406)throw Error('Archivo de biblioteca incompatible.');
   const books=await (await netFetch('books.json')).json(),urls=[];for(let [b,v] of Object.entries(books))for(let n=1;n<=v.pages;n++)urls.push('pages/'+b+'/'+n+'.webp');
   if(urls.some(path=>typeof pack.pages[path]!=='string'))throw Error('El archivo no contiene todas las páginas.');
   let cache=await caches.open(CACHE),done=0;
   for(const path of urls){
    let b=atob(pack.pages[path]),bytes=Uint8Array.from(b,c=>c.charCodeAt(0));
    if(bytes.length<16||b.slice(0,4)!=='RIFF'||b.slice(8,12)!=='WEBP')throw Error('Lámina inválida: '+path);
    await cache.put(key(path),new Response(bytes,{headers:{'Content-Type':'image/webp'}}));delete pack.pages[path];done++;
    if(done%5===0||done===urls.length)status.textContent=done+' / '+urls.length+' páginas guardadas';
   }
   if(pack.seed.some(s=>typeof s.name!=='string'||typeof s.text!=='string'))throw Error('Índice de búsqueda incompatible.');
   await cache.put(key('knowledge-private.json'),new Response(JSON.stringify(pack.seed),{headers:{'Content-Type':'application/json; charset=utf-8'}}));seedPromise=null;
   if(navigator.storage?.persist)try{await navigator.storage.persist()}catch{};
   // Only use original personal defaults when the local profile does not have measurements.
   if(pack.defaults){let a=db.profiles.Miguel,t=pack.defaults,changed=false;if((a.height===''||a.height==null)&&Number.isFinite(t.height)){a.height=t.height;changed=true}if((a.weight===''||a.weight==null)&&Number.isFinite(t.weight)){a.weight=t.weight;changed=true}if(changed)persist()}
   status.textContent='Biblioteca completa: '+done+' páginas y '+pack.seed.length+' fragmentos guardados. Puedes consultarlos en modo avión.';
   toast('Biblioteca importada correctamente.');
  }catch(err){status.textContent='No se completó la importación: '+err.message+' · Reintenta con el archivo original.'}finally{input.disabled=false;input.value=''}
 }
 render();
})();
