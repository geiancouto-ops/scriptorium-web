/* Optional encrypted local recovery for certificates. Only opaque envelopes
 * and non-sensitive timestamps are put into IndexedDB. */
'use strict';
window.CertificateDraftVault=Object.freeze({create(hooks){
 const B=window.ScriptoriumProtectedBackup,$=id=>document.getElementById(id),DB='scriptorium-cert-protected-v1';
 let vault=null,timer=null,dbReady=null,uiBusy=false,disposed=false;
 function status(s,bad=false){const n=$('cert-protected-status');n.textContent=s;n.classList.toggle('sc-backup-error',bad)}
 function db(){if(!dbReady)dbReady=new Promise((resolve,reject)=>{const req=indexedDB.open(DB,1);req.onupgradeneeded=()=>req.result.createObjectStore('vaults',{keyPath:'key'}).createIndex('principal','principal');req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbReady=null};resolve(req.result)};req.onerror=()=>reject(req.error);req.onblocked=()=>reject(Error('Armazenamento bloqueado'))}).catch(e=>{dbReady=null;throw e});return dbReady}
 async function tx(mode,run){const d=await db();return new Promise((resolve,reject)=>{let result;const t=d.transaction('vaults',mode);t.oncomplete=()=>resolve(result);t.onerror=t.onabort=()=>reject(t.error||Error('Falha no armazenamento'));try{run(t.objectStore('vaults'),v=>result=v)}catch(e){t.abort();reject(e)}})}
 const list=principal=>tx('readonly',(s,done)=>{const r=s.index('principal').getAll(principal);r.onsuccess=()=>done(r.result.filter(x=>x.principal===principal).sort((a,b)=>b.updatedAt-a.updatedAt))});
 const get=key=>tx('readonly',(s,done)=>{const r=s.get(key);r.onsuccess=()=>done(r.result)});
 const put=row=>tx('readwrite',s=>s.put(row)),remove=key=>tx('readwrite',s=>s.delete(key));
 async function acquire(key){
  if(!navigator.locks?.request)throw Error('Este navegador não oferece bloqueio seguro entre abas. Use o backup em arquivo.');
  let notify,release;const ready=new Promise(ok=>notify=ok),hold=new Promise(ok=>release=ok);
  navigator.locks.request('scriptorium-cert:'+key,{ifAvailable:true},async l=>{notify(!!l);if(l)await hold}).catch(()=>notify(false));
  if(!await ready)throw Error('Rascunho aberto em outra aba. Feche a outra aba e tente novamente.');
  return release;
 }
 function queued(c,fn){const work=c.chain.catch(()=>{}).then(fn);c.chain=work;return work}
 function context(key,principal,session,release){return {key,principal,session,release,chain:Promise.resolve(),stamp:null,failed:false}}
 function controls(on){uiBusy=on;for(const id of ['cert-protect-enable','cert-protect-recover','cert-protect-export','cert-protect-import','cert-protect-delete'])$(id).disabled=on}
 function enableLabel(){$('cert-protect-enable').textContent=vault?'Pausar proteção local':'Ativar proteção local'}
 async function refreshList(){
  if(disposed)return;
  try{const principal=hooks.principal(),rows=await list(principal);if(disposed||hooks.principal()!==principal)return;
   const selected=$('cert-protect-list').value,opts=rows.map((r,i)=>new Option('Rascunho protegido '+(i+1)+' · '+new Date(r.updatedAt).toLocaleString('pt-BR'),r.key));
   $('cert-protect-list').replaceChildren(new Option('Selecione um rascunho local',''),...opts);if(rows.some(r=>r.key===selected))$('cert-protect-list').value=selected
  }catch(_){/* storage may be unavailable; file backups still work */}
 }
 async function flush(){
  const c=vault;if(!c||!hooks.dirty())return true;
  clearTimeout(timer);timer=null;const stamp=hooks.stamp();
  if(c.stamp===stamp)return true;
  let payload;
  try{payload=hooks.snapshot()}catch(e){c.failed=true;status('Alterações ainda não protegidas: '+e.message,true);return false}
  return queued(c,async()=>{
   try{const envelope=await B.seal('certificate-draft',c.principal,payload,c.session);await put({key:c.key,principal:c.principal,updatedAt:Date.now(),envelope});c.stamp=stamp;c.failed=false;
    if(!disposed&&vault===c){status('Rascunho criptografado neste navegador.');refreshList()}return true
   }catch(e){c.failed=true;if(!disposed&&vault===c)status('Não foi possível proteger localmente. Exporte um backup ou salve no Drive.',true);return false}
  });
 }
 function schedule(){if(vault){status('Protegendo alterações recentes…');clearTimeout(timer);timer=setTimeout(()=>{timer=null;flush()},250)}}
 function detach(){const c=vault;if(!c)return;const pending=flush();vault=null;clearTimeout(timer);timer=null;enableLabel();pending.finally(()=>c.chain.catch(()=>{}).then(()=>c.release()));}
 function canLeave(){if(!vault)return null;if(vault.stamp===hooks.stamp())return true;if(vault.failed)return null;flush();status('Protegendo rascunho. Tente sair novamente em instantes…');return false}
 async function confirmed(){
  const c=vault;if(!c)return;if(hooks.dirty()){await flush();return}
  clearTimeout(timer);timer=null;
  try{await queued(c,()=>remove(c.key));c.stamp=null;if(vault===c&&hooks.dirty())await flush();else if(vault===c)status('Alterações confirmadas no Drive; cópia local removida.');refreshList()}
  catch(_){status('Modelo salvo no Drive; cópia protegida antiga pode permanecer.',true)}
 }
 async function toggle(){
  if(uiBusy)return;controls(true);
  try{
   if(vault){await flush();if(vault.failed&&!confirm('A última alteração não foi protegida. Pausar mesmo assim?'))return;detach();status('Proteção pausada. Os rascunhos criptografados existentes foram mantidos.');return}
   const principal=hooks.principal(),pass=await B.ask('Ativar recuperação local protegida',{confirm:true});if(pass===null)return;
   const session=await B.createSession(pass);if(disposed||hooks.principal()!==principal)throw Error('A sessão mudou.');
   const key=principal+':'+crypto.randomUUID(),release=await acquire(key);
   if(disposed||hooks.principal()!==principal){release();throw Error('A sessão mudou.')}
   vault=context(key,principal,session,release);enableLabel();status('Proteção ativa enquanto este editor estiver aberto.');await flush()
  }catch(e){status(e.message,true)}finally{controls(false)}
 }
 async function exportFile(){
  if(uiBusy)return;controls(true);
  try{const principal=hooks.principal(),payload=hooks.snapshot(),pass=await B.ask('Exportar certificado protegido',{confirm:true});if(pass===null)return;
   const session=await B.createSession(pass),envelope=await B.seal('certificate-draft',principal,payload,session);
   if(disposed||hooks.principal()!==principal)throw Error('A sessão mudou.');
   B.download(envelope,'Scriptorium_certificado_protegido_'+new Date().toISOString().slice(0,10)+'.json');status('Backup protegido exportado. Guarde a frase separadamente.')
  }catch(e){status(e.message,true)}finally{controls(false)}
 }
 async function recover(envelope,key){
  if(uiBusy)return;controls(true);let release=null;
  try{
   const principal=hooks.principal();B.inspect(envelope,'certificate-draft',principal);
   if(key===vault?.key){status('Este rascunho já está aberto.');return}
   const pass=await B.ask('Recuperar certificado protegido');if(pass===null)return;
   const unlocked=await B.unlock(envelope,'certificate-draft',principal,pass);
   if(disposed||hooks.principal()!==principal)throw Error('A sessão mudou.');
   if(!confirm('Abrir este rascunho protegido? Nenhum arquivo será enviado ao Drive automaticamente.'))return;
   const newKey=key||principal+':'+crypto.randomUUID();release=await acquire(newKey);
   if(!await hooks.restore(unlocked.payload)){release();release=null;return}
   if(disposed||hooks.principal()!==principal)throw Error('A sessão mudou.');
   vault=context(newKey,principal,unlocked.session,release);release=null;enableLabel();await flush();status('Rascunho recuperado. Confira as alterações antes de salvar no Drive.');refreshList()
  }catch(e){status(e.message,true)}finally{release?.();controls(false)}
 }
 async function recoverLocal(){try{const key=$('cert-protect-list').value;if(!key)throw Error('Selecione um rascunho local.');const row=await get(key);if(!row||row.principal!==hooks.principal())throw Error('Rascunho não encontrado.');await recover(row.envelope,key)}catch(e){status(e.message,true)}}
 async function deleteLocal(){
  if(uiBusy)return;const key=$('cert-protect-list').value;if(!key||key===vault?.key){status('Pause a proteção antes de excluir o rascunho aberto.',true);return}
  if(!confirm('Excluir esta cópia criptografada deste navegador? O Drive não será alterado.'))return;
  controls(true);let release;
  try{const row=await get(key);if(!row||row.principal!==hooks.principal())throw Error('Rascunho não encontrado.');release=await acquire(key);await remove(key);await refreshList();status('Cópia local excluída.')}catch(e){status(e.message,true)}finally{release?.();controls(false)}
 }
 $('cert-protect-enable').onclick=toggle;$('cert-protect-export').onclick=exportFile;$('cert-protect-recover').onclick=recoverLocal;$('cert-protect-delete').onclick=deleteLocal;
 $('cert-protect-import').onclick=()=>{if(!uiBusy)$('cert-protect-file').click()};$('cert-protect-file').onchange=async()=>{const file=$('cert-protect-file').files[0];$('cert-protect-file').value='';if(!file)return;try{await recover(await B.readFile(file),null)}catch(e){status(e.message,true)}};
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
 window.addEventListener('pagehide',()=>flush());
 return Object.freeze({schedule,flush,detach,canLeave,confirmed,refreshList,dispose(){detach();disposed=true}});
}});
