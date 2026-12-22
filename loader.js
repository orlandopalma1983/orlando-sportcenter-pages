'use strict';
const status=document.querySelector('#load-status');
const password=document.querySelector('#dashboard-password');
const remember=document.querySelector('#remember-access');
const unlock=document.querySelector('#unlock');
const lock=document.querySelector('#lock');
const inputPanel=document.querySelector('#login-controls');
const openPanel=document.querySelector('#open-panel');
const maxEnvelopeBytes=48*1024*1024;
const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
let envelope=null;
const listKeys=['cupones','apuestas_largo_plazo','fantasy','alineaciones_propuestas','rivales_probables','waivers_propuestos','posiciones','cronologia','fantasy_cortes'];
const objectKeys=['meta','resumen','ultimo_cierre','estadisticas_doctor','resumen_largo_plazo','revision_semanal_fantasy','hipica','finanzas'];
function validate(value){
  if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Formato no válido');
  for(const key of listKeys)if(!Array.isArray(value[key]))throw Error('Sección ausente');
  for(const key of objectKeys)if(!value[key]||typeof value[key]!=='object'||Array.isArray(value[key]))throw Error('Sección ausente');
  if(typeof value.meta.generado_label!=='string')throw Error('Corte ausente');
}
function escapePayload(value,depth=0){
  if(depth>40)throw Error('Datos demasiado anidados');
  if(typeof value==='string')return value.replace(/[&<>"'`]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','`':'&#96;'}[c]));
  if(Array.isArray(value))return value.map(v=>escapePayload(v,depth+1));
  if(value&&typeof value==='object'){
    const out=Object.create(null);
    for(const [key,item]of Object.entries(value)){
      if(['__proto__','constructor','prototype'].includes(key))throw Error('Clave no válida');
      out[key]=escapePayload(item,depth+1);
    }
    return out;
  }
  return value;
}
// Owner requested remembered access; persist only a non-extractable CryptoKey.
async function savedAccess(mode,value){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('sportcenter-access-v1',1);
    request.onupgradeneeded=()=>request.result.createObjectStore('access');
    request.onerror=()=>reject(Error('No se pudo acceder al almacenamiento del navegador'));
    request.onblocked=()=>reject(Error('El almacenamiento del navegador está bloqueado'));
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction('access',mode==='get'?'readonly':'readwrite');
      const store=tx.objectStore('access');
      const op=mode==='get'?store.get('current'):mode==='put'?store.put(value,'current'):store.clear();
      let result;op.onsuccess=()=>{result=op.result};
      tx.oncomplete=()=>{db.close();resolve(result)};
      tx.onabort=()=>{db.close();reject(Error('No se pudo completar la operación de acceso'))};
    };
  });
}
function askForPersistentStorage(){
  // Storage persistence is optional. IndexedDB still works when the browser declines.
  try{void navigator.storage?.persist?.().catch(()=>{})}catch{}
}
async function derive(secret){
  const material=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(envelope.salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['decrypt']);
}
function decryptPublication(key,publication=envelope){
  return crypto.subtle.decrypt({name:'AES-GCM',iv:bytes(publication.iv),additionalData:new TextEncoder().encode('SportCenter sealed snapshot v1'),tagLength:128},key,bytes(publication.ciphertext));
}
class PublicationSizeError extends Error {}
async function fetchEnvelope(path){
  const response=await fetch(path+'?t='+Date.now(),{cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'});
  if(!response.ok)throw Error('Publicación no disponible');
  const text=await response.text();
  if(text.length>maxEnvelopeBytes)throw new PublicationSizeError('La publicación supera el tamaño que admite el visor.');
  const data=JSON.parse(text);
  if(data.version!==1||data.kdf!=='PBKDF2-SHA256'||data.iterations!==600000||bytes(data.salt).length!==32||bytes(data.iv).length!==12)throw Error('Formato no válido');
  return data;
}
function configureHistory(manifest,key){
  if(!manifest)return;
  const anchor=document.querySelector('#fantasy-live-cuts').closest('.fantasy-cut-wrap');
  const panel=document.createElement('details');
  panel.className='fantasy-cut-wrap';
  panel.innerHTML='<summary>Ver historial Fantasy</summary>';
  const groups=new Map();
  for(const item of manifest.archivos.filter(x=>x.visible)){
    if(!groups.has(item.label))groups.set(item.label,[]);
    groups.get(item.label).push(item);
  }
  for(const [label,parts] of groups){
    const details=document.createElement('details');
    const title=document.createElement('summary');
    title.textContent=label;
    const content=document.createElement('div');
    details.append(title,content);
    panel.append(details);
    let loaded=false,loading=false;
    details.addEventListener('toggle',async()=>{
      if(!details.open||loaded||loading)return;
      loading=true;
      content.textContent='Cargando historial…';
      try{
        const fields={};
        for(const part of parts){
          if(!/^historial\/[a-z0-9-]+\.json$/.test(part.path))throw Error('Ruta no válida');
          const sealed=await fetchEnvelope(part.path);
          if(sealed.salt!==envelope.salt)throw Error('Acceso del archivo distinto');
          const data=JSON.parse(new TextDecoder().decode(await decryptPublication(key,sealed)));
          if(data.release!==manifest.release||data.id!==part.id)throw Error('Archivo de otro corte');
          for(const [name,kind,entry] of data.entries){
            if(!['fantasy_cortes','eventos_revisados_archivo'].includes(name)&&!/^posiciones_semana\d+_archivo$/.test(name))continue;
            if(kind!=='list')continue;
            (fields[name]??=[]).push(entry[1]);
          }
        }
        window.renderSportCenterHistory(content,escapePayload(fields));
        loaded=true;
      }catch(error){
        content.textContent=error instanceof PublicationSizeError?'Este archivo histórico supera el tamaño del visor.':'No se pudo abrir este historial. Cierra y vuelve a abrir para reintentar.';
      }finally{loading=false}
    });
  }
  if(groups.size)anchor.after(panel);
}
function focusLinkedSection(){
  const params=new URLSearchParams(location.search);
  const event=params.get('evento');
  const cut=params.get('corte');
  const section=document.getElementById(location.hash.slice(1));
  const archived=document.getElementById('ficha-archivada');
  if(section?.closest('main')&&(!['cronologia','fantasy'].includes(section.id)||
    (section.id==='cronologia'&&!archived.hidden))){
    section.scrollIntoView({block:'start'});
    return;
  }
  if(event||cut){
    const nfl=/^NFL-\d{4}-W\d{1,2}-\d+$/.test(event||'') &&
      /^(PREVIA|FIN_Q[1-4]|FINAL)$/.test(cut||'');
    const futbol=/^(?:ITA|ESP|ARG|CHI|EPL)-\d{4}-\d{2}-\d{2}-[A-Z]{3}-[A-Z]{3}$/.test(event||'') &&
      /^(?:FINAL|DESCANSO|MINUTO_(?:[1-9]\d?|1[01]\d|120))$/.test(cut||'');
    if(!nfl&&!futbol)return;
    const matches=[...document.querySelectorAll('[data-event-id][data-game-cut]')].filter(
      node=>node.dataset.eventId===event&&node.dataset.gameCut===cut
    );
    const card=matches.find(node=>section?.contains(node))||matches[0];
    if(!card){
      const notice=document.createElement('p');
      notice.className='notice';
      notice.textContent='Este corte específico no está en la vista actual. Puedes abrir el historial Fantasy.';
      document.querySelector('main').prepend(notice);
      notice.scrollIntoView({block:'start'});
      return;
    }
    for(let details=card.closest('details');details;details=details.parentElement.closest('details')){
      details.open=true;
    }
    const spoiler=card.closest('.spoiler.locked');
    if(spoiler)spoiler.querySelector('.reveal')?.click();
    document.getElementById('corte-del-enlace')?.removeAttribute('id');
    card.id='corte-del-enlace';
    card.scrollIntoView({block:'start'});
    return;
  }
  if(!location.hash)return;
  if(section?.closest('main'))section.scrollIntoView({block:'start'});
}
window.addEventListener('hashchange',()=>{
  if(!document.querySelector('main').hidden)requestAnimationFrame(focusLinkedSection);
});
function show(plain,key){
  const data=JSON.parse(new TextDecoder().decode(plain));validate(data);
  const {historial_cifrado:history,...snapshot}=data;
  const request = new URLSearchParams(location.search);
  const eventId = request.get('evento');
  const cutId = request.get('corte');
  for (const entry of snapshot.cronologia || []) {
    if (Array.isArray(entry.largo_plazo) && entry.largo_plazo.length === 0) delete entry.largo_plazo;
    if (entry.id !== eventId || !cutId || !Object.hasOwn(entry.cortes_futbol_guardados || {}, cutId)) continue;
    const savedCut = entry.cortes_futbol_guardados[cutId];
    entry.corte = savedCut.corte;
    entry.apuestas = savedCut.apuestas;
    for (const matchCoupon of entry.apuestas) {
      const currentCoupon = snapshot.cupones.find(coupon => coupon.codigo === matchCoupon.codigo);
      if (!currentCoupon) continue;
      for (const leg of currentCoupon.piernas) {
        const savedLeg = matchCoupon.piernas.find(candidate => candidate.id === leg.id);
        if (savedLeg) leg.corte = savedLeg.corte;
      }
    }
  }
  window.renderSportCenter(escapePayload(snapshot));
  const archived = document.getElementById('ficha-archivada');
  const archivedContent = document.getElementById('contenido-ficha-archivada');
  archived.hidden = true;
  archivedContent.replaceChildren();
  if (eventId && cutId && Object.hasOwn(snapshot.futbol_cerrados_vista || {}, eventId)) {
    const closed = snapshot.futbol_cerrados_vista[eventId];
    const saved = cutId === 'FINAL' ? closed : Object.hasOwn(closed.cortes_futbol_guardados || {}, cutId) ? closed.cortes_futbol_guardados[cutId] : null;
    if (saved) {
      const card = {...closed, corte:saved.corte, apuestas:saved.apuestas,
        cortes_futbol_guardados:closed.cortes_futbol_guardados || {},
        fantasy_propios:closed.fantasy_propios || [], fantasy_rivales:closed.fantasy_rivales || []};
      window.renderSportCenterHistory(archivedContent,escapePayload({eventos_revisados_archivo:[card]}));
      archived.hidden = false;
      if (!location.hash || location.hash === '#cronologia') {
        window.history.replaceState(window.history.state,'','#ficha-archivada');
      }
    }
  }
  if (location.hash === '#cronologia' && eventId && cutId === 'FINAL') {
    const closedNfl = (snapshot.fantasy_cortes || []).find(
      entry => entry.deporte === 'NFL' && entry.id === eventId && entry.corte_fantasy?.corte === 'FINAL'
    );
    if (closedNfl && !(snapshot.cronologia || []).some(entry => entry.id === eventId)) {
      window.renderSportCenterLinkedNfl(escapePayload(closedNfl));
    }
  }
  configureHistory(history,key);
  document.querySelector('main').hidden=false;document.querySelector('nav.tabs').hidden=false;
  document.querySelector('#data-cut').textContent='Actualizado · '+data.meta.generado_label;
  document.querySelector('.live-dot').hidden=true;
  inputPanel.hidden=true;openPanel.hidden=true;lock.hidden=true;password.value='';
  status.textContent='Dashboard actualizado. Las próximas publicaciones aparecerán al abrir este enlace.';
  requestAnimationFrame(focusLinkedSection);
}
function renderFailure(){
  openPanel.hidden=false;
  inputPanel.hidden=false;
  status.textContent='El acceso se validó, pero el dashboard no pudo mostrar la publicación. Pulsa Actualizar o avisa a soporte.';
}
unlock.addEventListener('click',async()=>{
  if(!envelope)return;
  unlock.disabled=true;
  status.textContent='Abriendo tu dashboard…';
  const entered=password.value;
  password.value='';
  try{
    const key=await derive(entered);
    let plain;
    try{plain=await decryptPublication(key)}
    catch(error){
      if(error.name!=='OperationError')throw error;
      status.textContent='La contraseña no desbloqueó esta publicación. Comprueba la clave vigente.';
      return;
    }
    try{show(plain,key)}
    catch{renderFailure();return}
    if(remember.checked){
      try{
        await savedAccess('put',{salt:envelope.salt,key});
        askForPersistentStorage();
        status.textContent='Acceso recordado en este navegador. Usa el mismo navegador al volver.';
      }catch{
        openPanel.hidden=false;
        status.textContent='Dashboard abierto. Este navegador bloqueó el guardado. Usa tu navegador habitual con una pestaña normal para recordar el acceso.';
      }
    }
  }catch{status.textContent='El navegador no pudo verificar el acceso. Pulsa Actualizar o avisa a soporte.'}
  finally{unlock.disabled=false}
});
password.addEventListener('keydown',e=>{if(e.key==='Enter')unlock.click()});
lock.addEventListener('click',async()=>{
  try{await savedAccess('clear');location.reload()}
  catch{status.textContent='No se pudo borrar el acceso recordado. Borra los datos de este sitio en tu navegador.'}
});
document.querySelector('#refresh-dashboard').addEventListener('click',()=>location.reload());
(async()=>{
  try{
    if(!crypto.subtle)throw Error('Se necesita HTTPS');
    envelope=await fetchEnvelope('sealed.json');
    unlock.disabled=false;
    let hint='Introduce tu contraseña una vez y deja marcado «Recordar acceso».';
    let saved;
    try{saved=await savedAccess('get')}
    catch{hint='El almacenamiento está bloqueado. Abre el enlace en tu navegador habitual para recordar el acceso.'}
    if(saved){
      if(saved.salt===envelope.salt){
        try{
          const plain=await decryptPublication(saved.key);
          try{show(plain,saved.key)}catch{renderFailure()}
          return;
        }catch{hint='El acceso guardado no pudo abrir esta publicación. Introduce tu contraseña vigente.'}
      }else{
        hint='El acceso guardado corresponde a una clave anterior. Introduce tu contraseña vigente.';
      }
    }
    openPanel.hidden=false;inputPanel.hidden=false;status.textContent=hint;
  }catch(error){
    openPanel.hidden=false;
    inputPanel.hidden=true;
    status.textContent=error instanceof PublicationSizeError?error.message:'No se pudo cargar la última publicación. Pulsa Actualizar para reintentar.';
  }
})();
