'use strict';
(()=>{
 const e=id=>document.getElementById(id),dialog=e('certificates-dialog'),frame=e('certificates-frame'),pane=e('certificates-workspace'),workspace=e('workspace'),head=document.querySelector('header.app-header');
 const methods=new Set(['certificateList','certificateArchived','certificateLoad','certificateSave','certificateArchive','certificateRestore']);
 let launch=null,view='active',busy=false,epoch=0;
 function active(caller){if(head.hidden||pane.hidden||caller!==frame.contentWindow||!frame.hasAttribute('src'))throw Error('Acesso privado indisponível.')}
 function current(){try{return frame.contentWindow.CertificateWorkspace}catch(_){return null}}
 function status(s='',bad=false){e('cert-library-status').textContent=s;e('cert-library-status').classList.toggle('error',bad)}
 const title=(item)=>{const div=element('div',undefined,'project-card-title');div.append(element('strong',item.title),element('small',(item.kind==='certificado_crisma'?'Crisma':'Primeira Eucaristia')+' · '+format(item.updatedAt)));return div};
 function format(iso){try{return new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short'}).format(new Date(iso))}catch(_){return ''}}
 function leaveAllowed(){return pane.hidden||!current()||current().canClose()}
 function closeEditor(force=false){if(pane.hidden)return true;if(!force&&!leaveAllowed())return false;try{current()?.dispose()}catch(_){}pane.hidden=true;delete document.body.dataset.certificateMode;frame.removeAttribute('src');e('certificate-main-status').textContent='';e('certificate-main-save').hidden=true;e('certificate-main-status').hidden=true;workspace.hidden=head.hidden;launch=null;return true}
 function prefill(){return p&&['primeira','crisma'].includes(p.kind)?{id:projectId,kind:p.kind,title:p.title,date:p.date,parish:p.parish,celebrant:p.celebrant}:{}}
 function start(mode={}){if(head.hidden||busy||!leaveAllowed())return;closeEditor(true);launch={...prefill(),...mode};if(mode.openId){const pendingLoad=rpc('certificateLoad',mode.openId);pendingLoad.catch(()=>{});launch.pendingLoad=pendingLoad}document.body.dataset.certificateMode='on';workspace.hidden=true;pane.hidden=false;e('certificate-main-status').textContent='Carregando…';e('certificate-main-save').hidden=false;e('certificate-main-status').hidden=false;e('certificate-main-save').disabled=true;frame.src='certificates.html?v=079';if(dialog.open)dialog.close();window.scrollTo({top:0,behavior:'instant'})}
 const setView=v=>{view=v;e('cert-active-tab').setAttribute('aria-pressed',String(v==='active'));e('cert-trash-tab').setAttribute('aria-pressed',String(v==='trash'));e('cert-project-list').hidden=v!=='active';e('cert-archived-list').hidden=v!=='trash'};
 function lock(on){busy=on;for(const b of dialog.querySelectorAll('button'))if(b.id!=='certificates-close')b.disabled=on}
 function render(items,archived){const target=e(archived?'cert-archived-list':'cert-project-list');target.replaceChildren();if(!items.length)target.append(element('p',archived?'A lixeira está vazia.':'Nenhum certificado salvo.','empty'));
  for(const item of items){const row=element('article',undefined,'project-library-row'),actions=element('div',undefined,'project-card-actions');if(archived){const restore=button('Restaurar',()=>transition(item,true),'Restaurar '+item.title);restore.className='restore-project';actions.append(restore)}else{const open=button('Abrir',()=>start({openId:item.id}),'Abrir '+item.title),copy=button('Duplicar',()=>start({openId:item.id,copy:true}),'Duplicar '+item.title),del=button('Excluir',()=>transition(item,false),'Excluir '+item.title);open.className='open-project';del.className='delete-project';actions.append(open,copy,del)}row.append(title(item),actions);target.append(row)}
  if(!archived)e('cert-active-tab').textContent='Certificados ('+items.length+')';
 }
 async function refresh(){if(head.hidden||!dialog.open||busy)return;const seq=++epoch;lock(true);status('Carregando certificados…');try{const result=await rpc(view==='trash'?'certificateArchived':'certificateList');if(seq!==epoch||!dialog.open)return;render(result.projects||[],view==='trash');status('')}catch(x){if(seq===epoch)status(x.message,true)}finally{if(seq===epoch)lock(false)}}
 async function transition(item,restore){if(busy)return;const w=current();if(!restore&&w?.modelId()===item.id&&w.isDirty()){status('Salve as alterações do certificado antes de excluí-lo.',true);return}if(!restore&&!confirm('Mover “'+item.title+'” para a lixeira? Você poderá restaurá-lo.'))return;const seq=++epoch;lock(true);try{await rpc(restore?'certificateRestore':'certificateArchive',item.id,item.version);if(seq!==epoch)return;if(!restore&&w?.modelId()===item.id)closeEditor(true);lock(false);await refresh()}catch(x){if(seq===epoch)status(x.message,true)}finally{if(seq===epoch)lock(false)}}
 function openLibrary(){if(head.hidden||dialog.open)return;setView('active');dialog.showModal();refresh()}
 window.ScriptoriumCertificates=Object.freeze({
  context(caller){active(caller);const mode=launch||prefill();launch=null;return mode},draftPrincipal(caller){active(caller);return window.ScriptoriumAutosave.backupPrincipal()},
  request(caller,method,...args){active(caller);if(!methods.has(method))throw Error('Operação não permitida.');return rpc(method,...args)},
  refreshLibrary(caller){active(caller);if(dialog.open)refresh()},
  updateStatus(caller,s,bad,saving=false){active(caller);e('certificate-main-status').textContent=String(s).slice(0,180);e('certificate-main-status').style.color=bad?'#a3291c':'';e('certificate-main-save').disabled=!!saving},
  openLibrary(caller){active(caller);openLibrary()}
 });
 e('nav-certificates').onclick=openLibrary;e('certificates-close').onclick=()=>dialog.close();e('cert-new-model').onclick=()=>start();e('cert-active-tab').onclick=()=>{if(!busy){setView('active');refresh()}};e('cert-trash-tab').onclick=()=>{if(!busy){setView('trash');refresh()}};
 e('cert-import-button').onclick=()=>e('cert-import-file').click();e('cert-import-file').onchange=async()=>{try{const f=e('cert-import-file').files[0];if(!f)return;if(f.size>8500000)throw Error('O modelo excede 8,5 MB.');const project=JSON.parse(await f.text());if(project?.schema!==2||!['certificado_eucaristia','certificado_crisma'].includes(project.kind))throw Error('Modelo de certificado inválido.');start({importProject:project})}catch(x){status(x.message,true)}finally{e('cert-import-file').value=''}};
 e('certificate-main-save').onclick=()=>current()?.save();
 // Returning to the existing booklet workspace leaves its unsaved changes untouched.
 for(const id of ['nav-editor','nav-projects','logout'])e(id).addEventListener('click',ev=>{if(!pane.hidden&&!closeEditor()){ev.preventDefault();ev.stopImmediatePropagation()}},true);
 dialog.addEventListener('close',()=>{epoch++;busy=false;lock(false);status('')});
 window.addEventListener('beforeunload',ev=>{if(!pane.hidden&&current()?.isDirty()){ev.preventDefault();ev.returnValue=''}});
 new MutationObserver(()=>{if(head.hidden){if(dialog.open)dialog.close();closeEditor(true)}}).observe(head,{attributes:true,attributeFilter:['hidden']});
 new ResizeObserver(()=>{pane.style.setProperty('--cert-header-height',head.getBoundingClientRect().height+'px')}).observe(head);
})();
