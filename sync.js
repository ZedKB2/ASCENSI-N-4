/* Private, opt-in synchronization. No third-party scripts, service keys, or passwords stored. */
(()=>{
 'use strict';
 const M=window.AscensionMerge, SKEY='ascension-cloud-session-v41', BKEY='ascension-cloud-base-v41', CKEY='ascension-cloud-binding-v41';
 const read=k=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}};
 let session=read(SKEY), base=read(BKEY), binding=read(CKEY), busy=false, dirtyForm=false, pending=null, timer=null, last='Guardado local · sincronización no configurada', blocked=false;
 const set=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
 const snapshot=()=>{let x=M.clone(db);for(const n of profileNames){x.profiles[n].selectedDay=1;x.profiles[n].planOverrides=x.profiles[n].planOverrides||{}}return x};
 const baseline=()=>{let x=blank();for(const n of profileNames)x.profiles[n].planOverrides={};return x};
 const identity=s=>s&&s.url+'|'+s.user.id;
 function status(s){last=s;let badge=$('syncBadge'),node=$('syncStatus');if(badge)badge.textContent=s;if(node)node.textContent=s;let b=$('syncNow');if(b)b.disabled=busy||!session||blocked;}
 function isDirty(){return !base||!M.equal(snapshot(),base.snapshot)}
 function schedule(ms=1500){clearTimeout(timer);if(!session||blocked)return;timer=setTimeout(()=>sync(),ms)}
 const originalPersist=persist;
 persist=function(){let ok=originalPersist();if(ok){dirtyForm=false;if(session){status(navigator.onLine?'Cambios locales guardados · sincronización pendiente':'Sin conexión · cambios guardados');schedule()}}return ok};
 // Progress navigation is local; unsaved input is never replaced by a background refresh.
 const originalRender=render;
 render=function(){dirtyForm=false;originalRender();if(tab==='settings'){hook('cloudLogin',login);hook('cloudLogout',logout);hook('syncNow',()=>sync(true));hook('cloudResolve',resolveConflicts);hook('cloudConflictBackup',exportConflicts)}status(last)};
 $('view').addEventListener('input',e=>{if(!e.target.closest('#cloudPanel')&&e.target.matches('input,textarea,select')&&!['file','button'].includes(e.target.type)&&!['libSearch','libSource','cloudKey'].includes(e.target.id))dirtyForm=true});
 $('view').addEventListener('change',e=>{if(!e.target.closest('#cloudPanel')&&e.target.matches('select,input[type=checkbox]'))dirtyForm=true});
 window.addEventListener('storage',e=>{if(e.key===KEY||e.key===SKEY||e.key===BKEY){blocked=true;status('Otra pestaña modificó los datos. Cierra esta pestaña y vuelve a abrir la app.') }});
 const earlierSettings=renderSettings;
 renderSettings=()=>earlierSettings()+ panel();
 function panel(){
  let logged=!!session, cfg=session||binding||{};
  let fields=logged?'<p>Cuenta: <strong>'+esc(session.user.email||'sesión iniciada')+'</strong></p><div class="row"><button class="primary" id="syncNow">Sincronizar ahora</button><button class="secondary" id="cloudLogout">Cerrar sesión</button></div>':
  '<div class="formgrid">'+field('cloudUrl','URL de tu proyecto Supabase',cfg.url||'','url','placeholder="https://…supabase.co" autocomplete="off"')+field('cloudPublic','Clave pública (publishable o anon)',cfg.key||'','text','autocomplete="off"')+field('cloudEmail','Correo de tu cuenta',cfg.email||'','email','autocomplete="username"')+field('cloudPassword','Contraseña','', 'password','autocomplete="current-password"')+'</div><label class="check"><input type="checkbox" id="cloudConsent"><span>Acepto guardar en mi proyecto privado el progreso de ambos perfiles, incluidos registros, notas, hábitos y evaluaciones. La biblioteca y las claves de IA quedan en el dispositivo.</span></label><button class="primary" id="cloudLogin">Conectar mi cuenta</button>';
  let conflict=pending?'<div class="warning"><b>Hay '+pending.conflicts.length+' diferencias en registros editados en ambos dispositivos.</b><p>No se ha sobrescrito ninguna de las dos versiones. Elige qué valor conservar en cada conflicto; el resto de los cambios se combina.</p><div class="row"><button class="secondary" id="cloudConflictBackup">Exportar ambas versiones</button></div>'+pending.conflicts.map((c,i)=>'<div class="task"><strong>'+esc(c.path.join(' / '))+'</strong><div class="formgrid"><div><small>En este dispositivo</small><pre class="syncValue">'+esc(valueText(c.local))+'</pre></div><div><small>En la nube</small><pre class="syncValue">'+esc(valueText(c.remote))+'</pre></div></div><label class="field">Conservar<select id="cloudChoice'+i+'"><option value="">Selecciona</option><option value="local">Este dispositivo</option><option value="remote">Nube</option></select></label></div>').join('')+'<button class="primary" id="cloudResolve">Aplicar resolución</button></div>':'';
  return '<section class="panel" id="cloudPanel"><div class="panel-head"><div><h2>Sincronización PC + iPhone</h2><p>Tu cuenta privada de Supabase · gratis dentro de los límites del plan Free.</p></div>'+tags('V4.1','green')+'</div><div id="syncStatus" class="notice" role="status">'+esc(last)+'</div><div class="spacer"></div>'+fields+conflict+'<p class="muted">No se necesita el PC encendido. Al recuperar internet, sincroniza con la aplicación abierta. Si no hay conexión, los datos se guardan localmente. No compartas credenciales. La biblioteca se importa por separado en cada dispositivo.</p></section>'
 }
 function valueText(v){return v===undefined?'Sin registro':typeof v==='string'?v:JSON.stringify(v,null,2)}
 function configFromForm(){
  let u=new URL($('cloudUrl').value.trim());if(u.protocol!=='https:'||!/^[-a-z0-9]+\.supabase\.co$/.test(u.hostname)||u.port||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Introduce la URL HTTPS original del proyecto Supabase (.supabase.co).');
  let key=$('cloudPublic').value.trim();
  let valid=key.startsWith('sb_publishable_');if(!valid&&key.split('.').length===3){try{valid=JSON.parse(atob(key.split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).role==='anon'}catch{}}
  if(!valid)throw Error('Usa exclusivamente una clave publishable o anon. Nunca uses secret ni service_role.');
  return {url:u.origin,key};
 }
 async function request(cfg,path,{method='GET',body,auth=true,prefer}={}){
  const headers={'apikey':cfg.key,'Accept':'application/json'};
  if(auth&&cfg.access_token)headers.Authorization='Bearer '+cfg.access_token;
  if(body!==undefined)headers['Content-Type']='application/json';
  if(prefer)headers.Prefer=prefer;
  let ac=new AbortController(),t=setTimeout(()=>ac.abort(),20000);
  try{let r=await netFetch(cfg.url+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:ac.signal,cache:'no-store',redirect:'error'});
   let text=await r.text(),j;try{j=text?JSON.parse(text):null}catch{j=null}if(!r.ok){let err=Error(j?.msg||j?.message||j?.error_description||'Servicio no disponible ('+r.status+')');err.code=r.status;throw err}return j
  }finally{clearTimeout(t)}
 }
 function storeSession(cfg,j){
  if(!j?.access_token||!j?.refresh_token||!j?.user?.id)throw Error('No se recibió una sesión válida.');
  let next={url:cfg.url,key:cfg.key,user:{id:j.user.id,email:j.user.email||cfg.user?.email},access_token:j.access_token,refresh_token:j.refresh_token,expires:Date.now()+1000*(j.expires_in||3600)};
  if(binding&&binding.id!==identity(next))throw Error('Este dispositivo está vinculado a una cuenta diferente. Usa la cuenta original; tus datos no se enviaron.');
  const bind={id:identity(next),url:next.url,key:next.key,email:next.user.email};set(CKEY,bind);set(SKEY,next);binding=bind;session=next;
 }
 async function login(){
  if(busy||blocked)return;if(!navigator.onLine)return status('Necesitas internet para iniciar sesión por primera vez.');
  let password=$('cloudPassword');try{
   if(!$('cloudConsent').checked)throw Error('Marca la autorización de sincronización.');
   const cfg=configFromForm(),email=$('cloudEmail').value.trim(),pw=password.value;
   if(!email||!pw)throw Error('Introduce correo y contraseña.');
   busy=true;status('Conectando cuenta…');$('cloudLogin').disabled=true;
   const j=await request(cfg,'/auth/v1/token?grant_type=password',{method:'POST',auth:false,body:{email,password:pw}});
   storeSession(cfg,j);password.value='';status('Cuenta conectada · comprobando tus registros');render();
  }catch(e){status('No se conectó: '+e.message);if($('cloudLogin'))$('cloudLogin').disabled=false}
  finally{busy=false}
  if(session)return sync(true);
 }
 async function refresh(){
  if(session.expires>Date.now()+60000)return;
  try{let old=session,j=await request(old,'/auth/v1/token?grant_type=refresh_token',{method:'POST',auth:false,body:{refresh_token:old.refresh_token}});storeSession(old,j)}
  catch(e){if(e.code===400||e.code===401){session=null;localStorage.removeItem(SKEY);if(!dirtyForm)render();throw Error('La sesión caducó; vuelve a entrar desde Ajustes. Se conservaron los datos locales.')}throw e}
 }
 function logout(){
  if(busy)return toast('Espera a que termine la sincronización.');
  if(isDirty()&&!confirm('Hay datos posiblemente pendientes de sincronizar. Se conservarán en este dispositivo. ¿Cerrar sesión?'))return;
  session=null;pending=null;localStorage.removeItem(SKEY);status('Sesión cerrada · datos locales conservados');render();
 }
 const table='/rest/v1/ascension_progress';
 const filter=()=>'?user_id=eq.'+encodeURIComponent(session.user.id);
 function preserveNavigation(x){for(const n of profileNames)x.profiles[n].selectedDay=db.profiles[n].selectedDay;return x}
 function saveBase(row){let next={identity:identity(session),revision:row.revision,snapshot:M.clone(row.snapshot)};set(BKEY,next);base=next}
 function applyLocal(value){if(M.equal(snapshot(),value))return;let old=db;db=preserveNavigation(parseBackup(M.clone(value)));if(!originalPersist()){db=old;throw Error('Almacenamiento local lleno. Exporta un respaldo antes de continuar.')}day=p().selectedDay;render()}
 async function sync(manual=false,choices=null){
  if(!session||busy||blocked)return;
  if(!navigator.onLine){status('Sin conexión · progreso guardado localmente');return}
  if(dirtyForm){status('Guarda el formulario actual para sincronizar.');return}
  if(pending&&!choices&&!manual){status('Conflictos pendientes · abre Ajustes');return}
  busy=true;status('Sincronizando…');
  try{
   await refresh();
   if(base&&base.identity!==identity(session))throw Error('La copia local pertenece a otra cuenta.');
   for(let attempt=0;attempt<4;attempt++){
    let versions=await request(session,table+filter()+'&select=revision');
    if(!Array.isArray(versions))throw Error('Respuesta inesperada. Revisa la configuración de Supabase.');
    let v=versions[0]?.revision;
    if(dirtyForm||blocked)throw Error('Guarda el formulario o vuelve a abrir la aplicación.');
    if(v!==undefined&&base?.revision===v&&!isDirty()){pending=null;status('Sincronizado · '+new Date().toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}));return}
    let row=v!==undefined?(await request(session,table+filter()+'&select=revision,snapshot'))[0]:null;
    if(dirtyForm||blocked)throw Error('Hay cambios sin guardar; vuelve a intentar.');
    let local=snapshot(),remote=row?.snapshot,common=base?.snapshot||baseline();
    if(row){remote=parseBackup(M.clone(remote));for(let n of profileNames){remote.profiles[n].selectedDay=1;remote.profiles[n].planOverrides ||= {}}row.snapshot=remote}
    if(!row&&base)throw Error('No se encontró tu copia en la nube. No se reemplazará automáticamente. Conserva el respaldo y revisa tu proyecto.');
    let result=row?M.merge(common,local,remote,choices&&pending&&pending.revision===row.revision&&M.equal(pending.local,local)?choices:{}):{value:local,conflicts:[]};
    choices=null;
    if(result.conflicts.length){pending={revision:row.revision,local,remote,conflicts:result.conflicts};status('Conflictos pendientes · abre Ajustes');if(tab==='settings')render();return}
    pending=null;
    applyLocal(result.value); // synchronously persisted before any network write
    if(row&&M.equal(result.value,remote)){saveBase(row);status('Sincronizado · '+new Date().toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}));if(tab==='settings'&&!dirtyForm&&$('cloudResolve'))render();return}
    if(row)saveBase(row); // common ancestor for retry, never assumes a failed write succeeded
    let revision=row?Number(row.revision)+1:1;
    let sent={user_id:session.user.id,revision,snapshot:result.value,updated_at:new Date().toISOString()};
    let written;try{written=await request(session,table+(row?filter()+'&revision=eq.'+row.revision:''),{method:row?'PATCH':'POST',body:row?{revision,snapshot:sent.snapshot,updated_at:sent.updated_at}:sent,prefer:'return=representation'})}
    catch(e){if(e.code===409)continue;throw e}
    if(!Array.isArray(written)||written.length!==1)continue;
    saveBase({revision,snapshot:result.value});
    if(isDirty()){status('Sincronizado parcialmente · cambios nuevos pendientes');schedule();return}
    status('Sincronizado · '+new Date().toLocaleTimeString('es-CO',{hour:'2-digit',minute:'2-digit'}));if(tab==='settings'&&!dirtyForm&&$('cloudResolve'))render();return;
   }
   throw Error('Los dos dispositivos cambiaron a la vez. Vuelve a intentar; tus datos se conservan.');
  }catch(e){status('Guardado local · '+(e.name==='AbortError'?'tiempo de conexión agotado':e.message))}
  finally{busy=false;status(last)}
 }
 function exportConflicts(){if(!pending)return;let a=document.createElement('a'),url=URL.createObjectURL(new Blob([JSON.stringify({local:pending.local,nube:pending.remote},null,2)],{type:'application/json'}));a.href=url;a.download='Ascension-conflicto-respaldo.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 function resolveConflicts(){if(!pending)return;let choices={};for(let i=0;i<pending.conflicts.length;i++){let c=$('cloudChoice'+i).value;if(!c)return toast('Selecciona una opción en cada diferencia.');choices[pending.conflicts[i].key]=c}return sync(true,choices)}
 window.addEventListener('online',()=>schedule(300));window.addEventListener('offline',()=>status('Sin conexión · progreso guardado localmente'));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')schedule(300)});
 setInterval(()=>{if(document.visibilityState==='visible'&&!dirtyForm&&!pending)schedule(0)},120000);
 render();if(session)schedule(300);
})();
