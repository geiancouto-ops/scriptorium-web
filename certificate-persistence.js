'use strict';
(()=>{
 if(!window.CertificateProduction)return;
 const $=id=>document.getElementById(id);
 const status=(s,bad=false)=>{$('cert-sync').textContent=s;$('cert-sync').classList.toggle('cert-error',bad);if(window.CertificatePageLayout)try{parent.ScriptoriumCertificates.updateStatus(window,s,bad,saving||busy)}catch(_){}};
 let id=null,version=0,dirty=false,busy=false,saving=false,pending=null,pendingRevision=-1,editRevision=0,linkedProject=null,epoch=0,saveBlocked=null,vault=null,recoveredHold=false;
 const rpc=(action,...args)=>parent.ScriptoriumCertificates.request(window,action,...args);
 const projectKind=()=>state.title==='Crisma'?'certificado_crisma':'certificado_eucaristia';
 const blank=()=>({title:'Primeira Eucaristia',width:148,height:210,date:new Date().toISOString().slice(0,10),parish:'',priestRole:'Presidente',art:'',signers:[],priest:'',groups:[],fields:[makeField('student',.5,.38,.85,.06),makeField('date',.5,.5,.7,.04),makeField('priest-signature',.5,.7,.33,.07),makeField('priest-name',.5,.77,.7,.045),makeField('priest-role',.5,.805,.7,.022),makeField('catechist-1-name',.5,.86,.7,.045)]});
 const askLeave=()=>{if(busy||saving){status('Aguarde a operação de salvamento. Você ainda pode editar o certificado.');return false}if(!dirty&&!pending)return true;const protectedLeave=vault?.canLeave();if(protectedLeave!==null&&protectedLeave!==undefined)return protectedLeave;return confirm('Há alterações de certificados ainda não salvas. Descartá-las?')};
 const mark=()=>{if(!busy){editRevision++;dirty=true;status(saving?'Salvando… Novas alterações pendentes.':'Alterações não salvas.');vault?.schedule()}};
 function lock(on){busy=on; $('cert-work').inert=on;$('cert-library').inert=on;$('cert-controls').inert=on;for(const b of document.querySelectorAll('#cert-controls button'))b.disabled=on;if(window.CertificatePageLayout)try{parent.ScriptoriumCertificates.updateStatus(window,$('cert-sync').textContent,$('cert-sync').classList.contains('cert-error'),busy||saving)}catch(_){} };
 function clearFonts(){for(const f of loadedFaces.values())document.fonts.delete(f);loadedFaces.clear();customFontRecords.clear();for(const k of [...certificateFonts.keys()])if(k.startsWith('SCFont'))certificateFonts.delete(k)}
 async function fontLoad(f){if(!/^SCFont(?:[4-9]|1[01])$/.test(f.id)||typeof f.name!=='string'||!/^data:font\/(?:ttf|otf);base64,[A-Za-z0-9+/=]+$/.test(f.data))throw Error('Fonte do modelo inválida.');const raw=atob(f.data.split(',')[1]),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));if(bytes.length<12||bytes.length>1200000)throw Error('Fonte do modelo inválida.');const face=new FontFace(f.id,bytes);await face.load();document.fonts.add(face);loadedFaces.set(f.id,face);certificateFonts.set(f.id,f.name.replace(/\.(ttf|otf)$/i,''));customFontRecords.set(f.id,f)}
 function syncInputs(){for(const k of ['width','height','date'])$(k).value=state[k];$('type').value=state.title;$('cert-parish').value=state.parish;$('priest-role').value=state.priestRole||'';$('art').value='';$('cert-font').value='';$('cert-font-status').textContent=customFontRecords.size?customFontRecords.size+' fonte(s) personalizada(s)':'Use uma fonte instalada ou envie a fonte de sua arte.';selection=state.fields[0]?.id;renderAll()}
 function reset(prefill={}){vault?.detach();epoch++;clearFonts();state=blank();linkedProject=prefill.id||null;if(prefill.kind==='crisma')state.title='Crisma';if(prefill.date)state.date=prefill.date;if(prefill.parish)state.parish=prefill.parish;if(prefill.celebrant){state.signers=[{id:uid(),name:prefill.celebrant,role:'celebrant',svg:''}];state.priest=state.signers[0].id}fullArtwork=null;$('two-up-art').checked=false;$('print-layout').value='single';$('cert-name').value=(prefill.title?'Certificados · '+prefill.title:'Novo modelo de certificado').slice(0,150);id=null;version=0;pending=null;pendingRevision=-1;editRevision=0;saveBlocked=null;recoveredHold=false;dirty=false;syncInputs();status('Novo modelo. Importe a arte e salve no Drive.')}
 function data(forBackup=false){const c=C.snapshot(state);if(!forBackup){if(c.signers.some(s=>s.role==='catechist'&&s.svg))throw Error('Remova explicitamente a assinatura antiga do catequista antes de salvar. O histórico não será alterado.');if(c.priest&&c.signers.find(s=>s.id===c.priest)?.role==='catechist')throw Error('Um catequista não pode ser selecionado como celebrante. Desmarque essa seleção.');if(c.groups.some(g=>g.catechists.some(id=>c.signers.find(s=>s.id===id)?.role==='celebrant')))throw Error('Retire o celebrante da seleção de catequistas da turma antes de salvar.')}c.art=fullArtwork?.svg||c.art;c.twoUpArt=$('two-up-art').checked;c.printLayout=$('print-layout').value;c.fonts=[...customFontRecords.values()];c.linkedProject=linkedProject;const title=$('cert-name').value.trim();if(!forBackup&&(!title||title.length>150))throw Error('Informe um nome de modelo com até 150 caracteres.');const payload={schema:2,kind:projectKind(),title,certificate:c};if(new TextEncoder().encode(JSON.stringify(payload)).length>8500000)throw Error('Modelo acima de 8,5 MB. Reduza o tamanho das imagens ou fontes.');return payload}
 async function restore(record,copy=false,imported=false){const p=record.project;if(p?.schema!==2||!['certificado_eucaristia','certificado_crisma'].includes(p.kind))throw Error('Modelo inválido.');const c=p.certificate,next=C.snapshot(c),asset=c.art?await CertificateSVG.read(new File([c.art],'arte.svg')):null;
  for(const s of next.signers){if(!s.role)s.role=s.id===next.priest?'celebrant':'catechist';if(s.svg)s.svg=(await CertificateSVG.read(new File([s.svg],'assinatura.svg'))).svg}
  vault?.detach();clearFonts();for(const f of c.fonts||[])await fontLoad(f);state=next;for(const k of ['twoUpArt','printLayout','fonts','linkedProject'])delete state[k];fullArtwork=asset;if(asset&&c.twoUpArt)state.art=CertificateSVG.cropHalf(asset.svg).svg;else state.art=asset?.svg||'';linkedProject=c.linkedProject||null;$('two-up-art').checked=!!c.twoUpArt;$('print-layout').value=c.printLayout||'single';$('cert-name').value=copy&&!imported?(p.title.slice(0,141)+' (cópia)'):p.title;id=copy?null:record.id;version=copy?0:record.version;pending=null;pendingRevision=-1;editRevision=copy?1:0;saveBlocked=null;recoveredHold=false;dirty=copy;syncInputs();status(copy?'Cópia independente. Salve para guardar.':'Modelo carregado do Drive.')}
 async function list(){if(window.CertificatePageLayout){try{parent.ScriptoriumCertificates.refreshLibrary(window)}catch(_){}return}try{let [a,t]=await Promise.all([rpc('certificateList'),rpc('certificateArchived')]);const target=$('cert-list'),trash=$('cert-trash');target.replaceChildren();trash.replaceChildren();
 for(const [rows,list,arch] of [[a.projects,target,false],[t.projects,trash,true]]){if(!rows.length)list.append(el('p',arch?'Lixeira vazia.':'Nenhum certificado salvo.'));for(const x of rows){const row=el('div');row.className='cert-library-row';row.append(el('strong',x.title),el('small',x.kind==='certificado_crisma'?'Crisma':'Primeira Eucaristia'));
  if(arch)row.append(button('Restaurar',()=>transition(x,true)));else row.append(button('Abrir',()=>open(x)),button('Duplicar',()=>open(x,true)),button('Lixeira',()=>transition(x,false)));list.append(row)}}}
 catch(e){status(e.message,true)}}
 async function open(x,copy=false,pendingLoad=null){if(!askLeave())return;lock(true);status('Carregando modelo do Drive…');try{const record=await (pendingLoad||rpc('certificateLoad',x.id));status('Preparando arte e fontes…');await restore(record,copy)}catch(e){status(e.message,true)}finally{lock(false)}}
 async function transition(x,restoreFlag){if(busy||!restoreFlag&&!confirm('Mover este modelo para a lixeira?'))return;if(id===x.id&&(dirty||pending)){status('Salve as alterações antes de mover para a lixeira.',true);return}lock(true);try{await rpc(restoreFlag?'certificateRestore':'certificateArchive',x.id,x.version);if(!restoreFlag&&id===x.id)reset();await list();status(restoreFlag?'Restaurado.':'Modelo movido para a lixeira.')}catch(e){status(e.message,true)}finally{lock(false)}}
 // An RPC receipt is the only confirmation of a Drive write. A rejected
 // validation/conflict is definitive; transport/storage failures may have
 // committed, so keep every byte and the same request ID for reconciliation.
 const DEFINITIVE_SAVE_ERRORS=new Set(['INVALID_INPUT','LIMIT','CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND']);
 const REVISION_SAVE_ERRORS=new Set(['CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND']);
 function saveBlockedForAuto(){return !!saveBlocked&&(REVISION_SAVE_ERRORS.has(saveBlocked.code)||saveBlocked.revision===editRevision)}
 function saveBlockedForManual(){return !!saveBlocked&&REVISION_SAVE_ERRORS.has(saveBlocked.code)}
 function reportSaveError(e){
  const code=e?.code;
  dirty=true;
  if(DEFINITIVE_SAVE_ERRORS.has(code)){
   const rejectedRevision=pendingRevision;pending=null;pendingRevision=-1;saveBlocked={code,revision:rejectedRevision<0?editRevision:rejectedRevision};
   status(REVISION_SAVE_ERRORS.has(code)?'O modelo do Drive mudou ou não está disponível. Alterações preservadas; salve uma cópia independente.':e.message+' Corrija os dados e tente novamente. As alterações permanecem abertas.',true);
  }else{
   // AUTH_REQUIRED, STORAGE, BUSY, transport failures and unknown responses
   // are not proof that a previously sent request failed to commit.
   status((e?.message||'A gravação não foi confirmada.')+' Alterações preservadas; repita Salvar para confirmar a mesma operação.',true);
  }
 }
 function acceptSave(r,attempt){
  if(!r||typeof r.id!=='string'||!r.id||!Number.isInteger(r.version)||r.version<1||attempt.id&&attempt.id!==r.id||r.version<=attempt.baseVersion)throw Error('O Drive não confirmou a revisão gravada.');
  id=r.id;version=r.version;pending=null;pendingRevision=-1;saveBlocked=null;
 }
 async function save(asCopy=false,automatic=false){
  if(busy||saving)return false;
  if(automatic&&(saveBlockedForAuto()||typeof recoveredHold!=='undefined'&&recoveredHold))return false;
  if(asCopy&&pending){status('Há uma gravação sem confirmação. Primeiro clique Salvar para reconciliar a operação anterior; depois faça a cópia.',true);return false}
  if(!asCopy&&saveBlockedForManual()){status('A revisão do Drive mudou. Use Salvar como cópia para preservar suas alterações sem sobrescrever o original.',true);return false}
  if(navigator.onLine===false){status('Sem conexão. Alterações mantidas neste editor; salve quando a conexão voltar.',true);return false}
  if(id&&!dirty&&!pending&&!asCopy){if(!automatic)status('Modelo já salvo no Drive · versão '+version);return true}
  if(!automatic&&typeof recoveredHold!=='undefined')recoveredHold=false;
  const currentEpoch=epoch;
  saving=true;status('Salvando… Você pode continuar editando.');
  try{
   if(asCopy){
    // Validate first; a rejected copy must not alter the current identity.
    let copy;try{copy=data()}catch(e){dirty=true;saveBlocked={code:'INVALID_INPUT',revision:editRevision};status(e.message+' As alterações não foram salvas.',true);return false}copy.title=copy.title.slice(0,141)+' (cópia)';
    id=null;version=0;saveBlocked=null;$('cert-name').value=copy.title;editRevision++;dirty=true;
    pending={id,baseVersion:version,requestId:crypto.randomUUID(),project:copy};pendingRevision=editRevision;
   }
   // Reconcile a pre-existing uncertain operation before taking new data.
   // This also works if the latest edits are currently invalid.
   let reconciledRevision=null;
   if(pending){
    const attempt=pending,attemptRevision=pendingRevision;
    if(typeof vault!=='undefined'&&vault)await vault.flush();
    if(epoch!==currentEpoch)return false;
    const r=await rpc('certificateSave',attempt);
    if(epoch!==currentEpoch)return false;
    acceptSave(r,attempt);reconciledRevision=attemptRevision;
    dirty=editRevision!==attemptRevision;
   }
   if(reconciledRevision===null||dirty){
    // If the previous receipt resolved an earlier snapshot, the new request
    // intentionally uses the newly confirmed revision, never the stale base.
    let fresh,revision=editRevision;
    try{fresh=data()}catch(e){dirty=true;saveBlocked={code:'INVALID_INPUT',revision};status(e.message+' As alterações não foram salvas.',true);return false}
    const attempt={id,baseVersion:version,requestId:crypto.randomUUID(),project:fresh};
    pending=attempt;pendingRevision=revision;
    if(typeof vault!=='undefined'&&vault)await vault.flush();
    if(epoch!==currentEpoch)return false;
    const r=await rpc('certificateSave',attempt);
    if(epoch!==currentEpoch)return false;
    acceptSave(r,attempt);dirty=editRevision!==revision;
   }
   status('Modelo salvo no Drive · versão '+version+(dirty?' · Alterações recentes pendentes.':''));
   try{await list()}catch(_){/* library refresh cannot invalidate a receipt */}
   return true;
  }catch(e){if(epoch===currentEpoch)reportSaveError(e);return false}
  finally{
   if(epoch===currentEpoch){if(typeof vault!=='undefined'&&vault){if(dirty||pending)await vault.flush();else await vault.confirmed()}saving=false;status($('cert-sync').textContent,$('cert-sync').classList.contains('cert-error'))}
  }
 }

 $('cert-save').onclick=()=>save();$('cert-copy').onclick=()=>{if(confirm('Salvar como novo modelo independente?'))save(true)};
 $('cert-new').onclick=()=>{if(askLeave()){reset(parent.ScriptoriumCertificates.context(window));list()}};
 $('cert-import').onchange=async()=>{const file=$('cert-import').files[0];if(!file||!askLeave())return;lock(true);try{if(file.size>8500000)throw Error('Modelo acima do limite de 8,5 MB.');const project=JSON.parse(await file.text());await restore({project},true,true)}catch(e){status(e.message,true)}finally{lock(false);$('cert-import').value=''}};
 $('cert-name').oninput=mark;
 $('cert-work').addEventListener('input',e=>{if(!e.target.closest('#cert-zoom-controls')&&!['filter','sample','field'].includes(e.target.id))mark()});$('cert-work').addEventListener('change',e=>{if(!e.target.closest('#cert-zoom-controls')&&!['filter','sample','field'].includes(e.target.id))mark()});$('cert-work').addEventListener('click',e=>{if(e.target.closest('button')&&!e.target.closest('#cert-zoom-controls,#cert-section-nav')&&e.target.id!=='print')mark()});$('paper').addEventListener('pointerup',mark);
 window.CertificateWorkspace=Object.freeze({canClose:askLeave,save:()=>save(),modelId:()=>id,isDirty:()=>dirty||!!pending||busy||saving,changed:mark,dispose(){vault?.dispose();epoch++;disposeCertificateImages();clearFonts();state=blank();fullArtwork=null;pending=null;id=null;version=0;saveBlocked=null;recoveredHold=false;dirty=false;}});
 setInterval(()=>{if((id||pending)&&(dirty||pending)&&!busy&&!saving&&!recoveredHold&&!saveBlockedForAuto()&&navigator.onLine)save(false,true)},60000);

 function protectedSnapshot(){
  return {schema:1,project:data(true),id,version,dirty,editRevision,pending:pending?JSON.parse(JSON.stringify(pending)):null,pendingRevision,saveBlocked:saveBlocked?{...saveBlocked}:null};
 }
 async function restoreProtected(record){
  if(!record||record.schema!==1||!record.project||record.project.schema!==2||!['certificado_eucaristia','certificado_crisma'].includes(record.project.kind)||!(record.id===null||typeof record.id==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(record.id))||!Number.isInteger(record.version)||record.version<0||!Number.isInteger(record.editRevision)||record.editRevision<0||typeof record.dirty!=='boolean')throw Error('Modelo protegido inválido.');
  if(record.pending){
   const op=record.pending;if(op.id!==record.id||op.baseVersion!==record.version||typeof op.requestId!=='string'||!/^[0-9a-f-]{36}$/i.test(op.requestId)||op.project?.schema!==2||!['certificado_eucaristia','certificado_crisma'].includes(op.project.kind)||!Number.isInteger(record.pendingRevision)||record.pendingRevision<0||record.pendingRevision>record.editRevision)throw Error('Operação de gravação inválida.');
  }
  if(!askLeave())return false;
  lock(true);
  try{
   await restore({id:record.id,version:record.version,project:record.project});
   dirty=record.dirty||!!record.pending;editRevision=record.editRevision;recoveredHold=true;
   pending=record.pending||null;pendingRevision=pending?record.pendingRevision:-1;
   saveBlocked=record.saveBlocked&&DEFINITIVE_SAVE_ERRORS.has(record.saveBlocked.code)&&Number.isInteger(record.saveBlocked.revision)?record.saveBlocked:null;
   status(dirty?'Rascunho protegido recuperado; ainda não confirmado no Drive.':'Modelo recuperado do backup.');
   return true;
  }finally{lock(false)}
 }
 vault=window.CertificateDraftVault.create({
  principal:()=>parent.ScriptoriumCertificates.draftPrincipal(window),
  snapshot:protectedSnapshot,
  stamp:()=>JSON.stringify([editRevision,id,version,pending?.requestId||null,saveBlocked?.code||null,dirty]),
  dirty:()=>dirty||!!pending,
  restore:restoreProtected
 });
 vault.refreshList();

 try{const ctx=parent.ScriptoriumCertificates.context(window);reset(ctx);if(window.CertificatePageLayout&&ctx.openId){open({id:ctx.openId},!!ctx.copy,ctx.pendingLoad)}else if(window.CertificatePageLayout&&ctx.importProject){lock(true);restore({project:ctx.importProject},true,true).catch(e=>status(e.message,true)).finally(()=>lock(false))}else list()}catch(e){status('Abra Certificados pelo Scriptorium autenticado.',true);$('cert-work').inert=true;$('cert-controls').inert=true;}
})();
