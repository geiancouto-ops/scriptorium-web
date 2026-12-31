'use strict';
(()=>{
 const $=id=>document.getElementById(id),B=window.ScriptoriumProtectedBackup,A=window.ScriptoriumAutosave;
 let busy=false;
 const status=(s,bad=false)=>{$('draft-backup-status').textContent=s;$('draft-backup-status').classList.toggle('sc-backup-error',bad)};
 const state=on=>{busy=on;$('draft-backup-export').disabled=$('draft-backup-import').disabled=on};
 $('draft-backup-export').onclick=async()=>{
  if(busy)return;state(true);
  try{
   const principal=A.backupPrincipal(),drafts=await A.exportDrafts(),pass=await B.ask('Exportar rascunhos protegidos',{confirm:true});if(pass===null)return;
   status('Protegendo o arquivo…');
   const session=await B.createSession(pass);const envelope=await B.seal('booklet-drafts',principal,{records:drafts.records},session);
   if(A.backupPrincipal()!==principal)throw Error('A sessão mudou.');
   B.download(envelope,'Scriptorium_rascunhos_protegidos_'+new Date().toISOString().slice(0,10)+'.json');
   status(drafts.records.length+' rascunho(s) exportado(s).'+(drafts.partial?' Outros registros locais podem estar indisponíveis.':' Guarde o arquivo e a frase separadamente.'));
  }catch(e){status(e.message,true)}finally{state(false)}
 };
 $('draft-backup-import').onclick=()=>{if(!busy)$('draft-backup-file').click()};
 $('draft-backup-file').onchange=async()=>{
  const file=$('draft-backup-file').files[0];$('draft-backup-file').value='';if(!file||busy)return;state(true);
  try{
   const principal=A.backupPrincipal(),envelope=await B.readFile(file);B.inspect(envelope,'booklet-drafts',principal);
   const pass=await B.ask('Recuperar rascunhos protegidos');if(pass===null)return;
   status('Validando o backup…');const {payload}=await B.unlock(envelope,'booklet-drafts',principal,pass);
   if(A.backupPrincipal()!==principal)throw Error('A sessão mudou.');
   if(!confirm('Importar os rascunhos para este navegador? Nenhum arquivo será enviado ao Drive ou sobrescrito.'))return;
   const r=await A.importDrafts(payload.records);
   status(r.inserted+' rascunho(s) importado(s), '+r.skipped+' já existente(s). Escolha um para recuperar.');
  }catch(e){status(e.message,true)}finally{state(false)}
 };
 const header=document.querySelector('header.app-header');new MutationObserver(()=>{if(header.hidden){$('draft-backup-file').value='';status('')}}).observe(header,{attributes:true,attributeFilter:['hidden']});
})();
