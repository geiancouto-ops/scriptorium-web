/* Library UI: explicitly reversible deletion, per-session server checks. */
'use strict';
(()=>{
 const E=id=>document.getElementById(id),dialog=E('projects-dialog'),activeList=E('project-list'),trashList=E('archived-project-list');
 let archived=[],view='active',op=false,epoch=0;
 const msg=(s='',bad=false)=>{E('project-library-status').textContent=s;E('project-library-status').classList.toggle('error',bad)};
 const setView=v=>{view=v;dialog.dataset.libraryView=v;activeList.hidden=v!=='active';trashList.hidden=v!=='trash';if(v==='trash'&&E('draft-section'))E('draft-section').hidden=true;if(v==='active')window.ScriptoriumAutosave?.refreshList?.();E('active-projects-tab').setAttribute('aria-pressed',String(v==='active'));E('archived-projects-tab').setAttribute('aria-pressed',String(v==='trash'));};
 function state(on){op=on;setBusy(on);for(const b of [...trashList.querySelectorAll('button'),E('active-projects-tab'),E('archived-projects-tab')])b.disabled=on}
 function fmt(iso){if(!iso)return '';try{return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(iso))}catch(_){return ''}}
 function info(item,canOpen){
  const title=element('div',undefined,'project-card-title');
  title.className='project-card-title';title.append(element('strong',item.title),element('small',[MODELS[item.kind]?.[0]||item.kind,fmt(item.updatedAt)].filter(Boolean).join(' · ')));if(canOpen&&window.ScriptoriumAutosave?.pendingForProject(item.id))title.append(element('small','Alterações pendentes neste navegador','project-local-status'));return title;
 }
 function render(){
  activeList.replaceChildren();
  if(!savedList.length)activeList.append(element('p','Nenhum projeto salvo.','empty'));
  for(const item of savedList){
   const row=element('article',undefined,'project-library-row'+(item.id===projectId?' active':'')),actions=element('div',undefined,'project-card-actions');
   const access=button('Abrir',()=>open(item),`Abrir projeto ${item.title}`),duplicate=button('Duplicar',()=>copy(item),`Duplicar projeto ${item.title}`),remove=button('Excluir',()=>archive(item),`Excluir projeto ${item.title}`);
   access.className='open-project';remove.className='delete-project';access.disabled=duplicate.disabled=remove.disabled=op||busy;actions.append(access,duplicate,remove);row.append(info(item,true),actions);activeList.append(row);
  }
  E('active-projects-tab').textContent='Projetos ('+savedList.length+')';
 }
 function renderArchived(){
  trashList.replaceChildren();if(!archived.length)trashList.append(element('p','A lixeira está vazia.','empty'));
  for(const item of archived){const row=element('article',undefined,'project-library-row'),actions=element('div',undefined,'project-card-actions'),restore=button('Restaurar',()=>restoreProject(item),`Restaurar projeto ${item.title}`);restore.className='restore-project';restore.disabled=op||busy;actions.append(restore);row.append(info(item,false),actions);trashList.append(row)}
 }
 async function loadArchive(){
  const stamp=epoch;const r=await rpc('listArchivedProjects');if(stamp!==epoch)return;archived=r.projects||[];renderArchived();
 }
 function clearActive(){
  p=null;projectId=null;version=0;dirty=false;pendingSave=null;requestId=null;selected=-1;editNo++;previewRequest++;dayToken++;
  E('editor').hidden=true;E('preview-pane').hidden=true;E('preview').replaceChildren();
 }
 async function open(item){
  if(op||busy||!allowLeave())return;
  if(await window.ScriptoriumAutosave?.resumeProject(item.id))return;
  if(op||busy)return;
  const stamp=epoch;state(true);msg('Abrindo projeto…');
  try{const r=await rpc('loadProject',item.id);if(stamp!==epoch)return;openProject(normalize(r.project),r.id,r.version,false);msg('')}
  catch(e){msg(e.message,true);status(e.message,true)}
  finally{if(stamp===epoch)state(false)}
 }
 async function copy(item){
  if(op||busy||!allowLeave())return;
  const stamp=epoch;state(true);msg('Preparando uma cópia independente…');
  try{const r=await rpc('loadProject',item.id);if(stamp!==epoch)return;const data=normalize(r.project);data.title=data.title.slice(0,142)+' (cópia)';data.reviewed=false;if(data.kind!=='poesia')data.readingsApproved=false;openProject(data,null,0,true);markDirty(false);status('Cópia criada. O projeto original permanece intacto.');msg('')}
  catch(e){msg(e.message,true);status(e.message,true)}
  finally{if(stamp===epoch)state(false)}
 }
 async function reconcile(){
  const r=await rpc('listProjects');savedList=r.projects||[];render();if(view==='trash')await loadArchive();
 }
 async function archive(item){
  if(op||busy)return;
  if(projectId===item.id&&(dirty||pendingSave)){msg('Salve as alterações deste projeto antes de excluí-lo.',true);return}
  // A locally recovered but not yet synced draft of another project may
  // be newer than the saved item; never silently discard that content.
  try{if(await window.ScriptoriumAutosave?.hasDraft?.(item.id)){msg('Este projeto tem um rascunho local pendente. Recupere e salve antes de excluí-lo.',true);return}}catch(_){msg('Não foi possível verificar os rascunhos locais. Tente novamente antes de excluir.',true);return}
  if(op||busy||projectId===item.id&&(dirty||pendingSave))return;
  if(!confirm('Mover “'+item.title+'” para a lixeira? Você poderá restaurá-lo depois.'))return;
  const stamp=epoch;state(true);msg('Movendo para a lixeira…');
  try{await rpc('archiveProject',item.id,item.version);if(stamp!==epoch)return;savedList=savedList.filter(x=>x.id!==item.id);if(projectId===item.id){if(window.ScriptoriumAutosave){await window.ScriptoriumAutosave.clearProject(item.id,{discard:false});await window.ScriptoriumAutosave.closeWorkspace()}else clearActive()}render();msg('Projeto movido para a lixeira.');status('Projeto movido para a lixeira.')}
  catch(e){msg(e.message,true);try{await reconcile()}catch(_){}}
  finally{if(stamp===epoch)state(false)}
 }
 async function restoreProject(item){
  if(op||busy)return;
  const stamp=epoch;state(true);msg('Restaurando projeto…');
  try{await rpc('restoreProject',item.id,item.version);if(stamp!==epoch)return;await reconcile();msg('Projeto restaurado. Acesse a aba Projetos.');status('Projeto restaurado.')}
  catch(e){msg(e.message,true);try{await reconcile()}catch(_){}}
  finally{if(stamp===epoch)state(false)}
 }
 E('active-projects-tab').onclick=()=>{if(!busy&&!op){setView('active');render();msg('')}};
 E('archived-projects-tab').onclick=async()=>{if(busy||op)return;setView('trash');state(true);msg('Carregando lixeira…');const stamp=epoch;try{await loadArchive();msg('')}catch(e){msg(e.message,true)}finally{if(stamp===epoch)state(false)}};
 const header=document.querySelector('header.app-header');new MutationObserver(()=>{if(header.hidden){epoch++;archived=[];trashList.replaceChildren();activeList.replaceChildren();setView('active');op=false;msg('')}}).observe(header,{attributes:true,attributeFilter:['hidden']});
 dialog.addEventListener('close',()=>{if(!op){setView('active');msg('')}});
 window.ScriptoriumProjects=Object.freeze({render});
})();
