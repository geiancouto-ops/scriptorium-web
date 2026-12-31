/* Repertório comum — only authenticated calls, no network lyrics retrieval. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id),rpc=(a,...args)=>window.ScriptoriumLogin.rpc(a,...args);
 let admin=false,active=false,epoch=0,busy=false,items=[],current=null,callbacks=null,modified=false,loadedAt=0,listVersion=0;
 const CACHE_MS=30000;
 const fields=['title','author','slot','text','refrain','source'];
 const normal=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const node=(tag,t,c)=>{let e=document.createElement(tag);if(t!==undefined)e.textContent=t;if(c)e.className=c;return e};
 function msg(t,bad=false){$('songs-status').textContent=t;$('songs-status').classList.toggle('songs-error',bad)}
 function controls(on){busy=on;for(const id of ['songs-refresh','songs-new','songs-import','song-save','song-insert','songs-search'])$(id).disabled=on;for(const e of $('songs-list').querySelectorAll('button'))e.disabled=on;for(const f of fields)$('song-'+f).disabled=on;$('song-position').disabled=on;$('song-authorized').disabled=on;$('song-published').disabled=on||!$('song-authorized').checked;}
 function discard(){return !modified||confirm('Descartar as alterações não salvas deste canto?')}
 function clearForm(){current=null;modified=false;$('songs-detail').hidden=true;$('song-insert-panel').hidden=true;for(const f of fields)$('song-'+f).value='';$('song-authorized').checked=$('song-published').checked=false;}
 function render(){
  const q=normal($('songs-search').value);const shown=items.filter(x=>!q||normal([x.title,x.author,x.slot].join(' ')).includes(q));
  $('songs-count').textContent=shown.length+' canto(s)'+(admin?' · '+items.filter(r=>r.published).length+' disponível(is)':'');
  const l=$('songs-list');l.replaceChildren();
  if(!shown.length){l.append(node('p',admin?'Nenhum canto encontrado. Cadastre ou importe um repertório.':'Nenhum canto disponível.','muted'));return;}
  for(const r of shown){const b=node('button',undefined,'song-row-button'+(current?.id===r.id?' active':''));b.type='button';b.disabled=busy;const t=node('span');t.append(node('strong',r.title),node('small',[r.author||'Autoria não informada',r.slot].filter(Boolean).join(' · ')));b.append(t);if(admin)b.append(node('span',r.published?'Disponível':'Rascunho','song-badge'+(r.published?' live':'')));b.onclick=()=>openSong(r.id);l.append(b)}
 }
 function show(song={}){
  current=song.id?song:null;modified=false;$('songs-detail').hidden=false;$('song-detail-title').textContent=song.id?(admin?'Editar canto':'Letra do canto'):'Novo canto';
  for(const k of fields){const e=$('song-'+k);e.value=song[k]||'';e.readOnly=!admin}
  $('song-admin-fields').hidden=!admin;$('song-authorized').checked=!!song.authorized;$('song-published').checked=!!song.published;
  $('song-published').disabled=!$('song-authorized').checked;
  const points=song.id&&song.text&&(!admin||song.published)&&document.body.dataset.certificateMode!=='on'?callbacks?.positions?.()||[]:[];
  const pos=$('song-position');pos.replaceChildren();
  for(const pt of points){const o=node('option',pt.label);o.value=String(pt.index);o.selected=!!pt.selected;pos.append(o)}
  $('song-insert-panel').hidden=!points.length;render();
 }
 async function refresh(){const stamp=epoch,version=++listVersion;let r=await rpc('songList','');if(stamp!==epoch||version!==listVersion||!active)return false;items=r.songs||[];loadedAt=Date.now();render();return true;}
 function updateMeta(song){
  const row={id:song.id,version:song.version,title:song.title,author:song.author,slot:song.slot,published:song.published,authorized:song.authorized};
  items=items.filter(r=>r.id!==row.id).concat(row).sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'));render();
 }
 async function backgroundRefresh(manual=false){
  const stamp=epoch,note='Atualizando repertório…';msg(note);
  try{const applied=await refresh();if(applied&&stamp===epoch&&!busy&&$('songs-status').textContent===note)msg(manual?'Repertório atualizado.':'')}
  catch(e){if(stamp===epoch&&!busy&&$('songs-status').textContent===note)msg(e.message,true)}
 }
 async function open(){
  if(!active||busy||window.StudioPages.isOpen('songs'))return;window.StudioPages.open('songs');epoch++;const stamp=epoch;clearForm();$('songs-search').value='';$('songs-admin-tools').hidden=!admin;
  if(loadedAt){render();msg('');if(Date.now()-loadedAt>=CACHE_MS)await backgroundRefresh();return;}
  controls(true);msg('Carregando repertório…');try{await refresh();if(stamp===epoch)msg('')}catch(e){if(stamp===epoch)msg(e.message,true)}finally{if(stamp===epoch)controls(false)}
 }
 async function openSong(id){if(!active||busy||!discard())return;const stamp=epoch;controls(true);msg('Abrindo canto…');try{const r=await rpc('songGet',id);if(stamp!==epoch)return;show(r.song);msg('')}catch(e){if(stamp===epoch)msg(e.message,true)}finally{if(stamp===epoch)controls(false)}}
 async function save(e){e.preventDefault();if(!admin||!active||busy)return;const stamp=epoch,p={};for(const f of fields)p[f]=$('song-'+f).value;p.authorized=$('song-authorized').checked;p.published=$('song-published').checked;if(current){p.id=current.id;p.baseVersion=current.version}
  if(p.published&&(!p.authorized||!p.source.trim()||!p.text.trim()))return msg('Informe a fonte, a letra e confirme a autorização.',true);
  const normalize=s=>s.replace(/\s+/g,' ').trim();
  if(p.refrain.trim()&&!normalize(p.text).includes(normalize(p.refrain))){
   const lines=new Set(p.text.split(/\r?\n/).map(normalize).filter(Boolean));
   if(p.refrain.split(/\r?\n/).map(normalize).filter(Boolean).some(line=>!lines.has(line)))return msg('Copie cada refrão ou resposta exatamente como aparece na letra, uma linha por trecho.',true);
  }
  listVersion++;controls(true);msg('Salvando canto…');try{let r=await rpc('songSave',p);if(stamp!==epoch)return;updateMeta(r.song);show(r.song);msg('Canto salvo'+(r.song.published?' e disponível no repertório.':' como rascunho.'))}catch(e){if(stamp===epoch)msg(e.message,true)}finally{if(stamp===epoch)controls(false)}
 }
 async function importFile(e){
  const file=e.target.files?.[0];e.target.value='';if(!file||!admin||!active||busy||!discard())return;
  if(file.size>3000000)return msg('Use um arquivo JSON de até 3 MB.',true);
  let rows;try{const raw=JSON.parse(await file.text());const a=Array.isArray(raw)?raw:raw.songs;if(!Array.isArray(a)||!a.length||a.length>100)throw Error();rows=a.map(r=>{if(!r||typeof r!=='object'||typeof r.title!=='string'||typeof r.text!=='string')throw Error();let item={};for(const k of fields)item[k]=typeof r[k]==='string'?r[k]:'';item.published=false;item.authorized=false;return item})}catch(_){return msg('JSON inválido. Use uma lista de até 100 cantos com título e letra.',true)}
  if(!confirm('Importar '+rows.length+' canto(s) como rascunho? Nenhum será disponibilizado automaticamente.'))return;
  const stamp=epoch;listVersion++;controls(true);msg('Importando repertório…');try{const r=await rpc('songImport',rows);if(stamp!==epoch)return;clearForm();await refresh();if(stamp!==epoch)return;msg(r.inserted+' canto(s) importado(s); '+r.skipped+' duplicado(s) ignorado(s). Revise antes de disponibilizar.')}catch(e){if(stamp===epoch)msg(e.message,true)}finally{if(stamp===epoch)controls(false)}
 }
 function insert(){if(!active||busy||!current||modified||!callbacks)return;try{if(!callbacks.insert(current,Number($('song-position').value)))return msg('Abra um projeto e tente novamente.',true);modified=false;window.StudioPages.close('songs');clearForm()}catch(e){msg(e.message,true)}}
 function lock(){active=false;admin=false;epoch++;listVersion++;items=[];loadedAt=0;callbacks=null;modified=false;clearForm();window.StudioPages?.close('songs',{force:true});$('songs-entry').hidden=true;controls(false)}
 $('songs-entry').onclick=open;$('songs-close').onclick=()=>window.StudioPages.close('songs');
 $('songs-search').oninput=render;$('songs-refresh').onclick=async()=>{if(busy||!active||!discard())return;clearForm();await backgroundRefresh(true)};
 $('songs-new').onclick=()=>{if(admin&&!busy&&discard()){show();msg('');$('song-title').focus()}};
 $('songs-import').onclick=()=>{if(admin&&!busy)$('songs-file').click()};$('songs-file').onchange=importFile;$('song-form').onsubmit=save;$('song-insert').onclick=insert;
 for(const k of fields)$('song-'+k).addEventListener('input',()=>{if(admin){modified=true;$('song-insert-panel').hidden=true;if(current?.published||$('song-authorized').checked||$('song-published').checked){$('song-authorized').checked=false;$('song-published').checked=false;$('song-published').disabled=true;}}});
 $('song-authorized').onchange=()=>{modified=true;$('song-insert-panel').hidden=true;$('song-published').disabled=!$('song-authorized').checked;if(!$('song-authorized').checked)$('song-published').checked=false};
 $('song-published').onchange=()=>{modified=true;$('song-insert-panel').hidden=true};
 window.ScriptoriumSongs=Object.freeze({setup(user,actions){lock();active=true;admin=user?.role==='admin';callbacks=actions;$('songs-entry').hidden=false;},lock,canLeave:()=>{if(busy){msg('Aguarde a operação em andamento.');return false}return discard()},onLeave:()=>{epoch++;clearForm();msg('')},isDirty:()=>modified});
})();
