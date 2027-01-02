'use strict';
(()=>{
 const $=id=>document.getElementById(id),workspace=$('workspace'),tabs=$('editor-tablist'),panelScroll=$('editor-tab-panels'),switcher=$('studio-mobile-switch'),header=document.querySelector('header.app-header');
 const saveProxy=$('studio-mobile-save'),normalSave=$('save');
 const mobile=matchMedia('(max-width:1000px)');let selected='celebracao',editScroll=0;
 const all=()=>[...tabs.querySelectorAll('[role=tab]')];
 function switchTop(){return Math.max(0,switcher.getBoundingClientRect().top+window.scrollY)}
 function mode(value,{jump=true,refresh=true}={}){
  const previous=workspace.dataset.studioMode;
  if(previous===value&&!jump)return;
  if(value==='preview'&&previous!=='preview')editScroll=window.scrollY;
  let anchor=switchTop();workspace.dataset.studioMode=value;
  $('studio-view-edit').setAttribute('aria-pressed',String(value==='edit'));$('studio-view-preview').setAttribute('aria-pressed',String(value==='preview'));
  if(jump&&mobile.matches)window.scrollTo({top:value==='edit'?Math.max(anchor,editScroll):anchor,behavior:'auto'});
  if(value==='preview'||!mobile.matches)requestAnimationFrame(()=>{if(refresh&&value==='preview'&&!$('preview-pane').hidden)preview(false);else fitPreview()});
 }
 function show(key,{focus=false,jump=true}={}){
  const item=$('tab-'+key);if(!item||item.hidden)return false;
  selected=key;for(const t of all()){const on=t===item;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;$(t.getAttribute('aria-controls')).hidden=!on}
  if(workspace.dataset.studioMode!=='edit'){editScroll=0;mode('edit',{jump:false})}
  panelScroll.scrollTop=0;
  if(jump&&mobile.matches){editScroll=switchTop();window.scrollTo({top:editScroll,behavior:'auto'})}
  if(focus)item.focus({preventScroll:true});return true
 }
 function reset(kind){$('tab-liturgia').hidden=kind==='poesia';mode('edit',{jump:false});editScroll=0;show('celebracao',{jump:false});panelScroll.scrollTop=0}
 tabs.addEventListener('click',e=>{const item=e.target.closest('[role=tab]');if(item)show(item.id.slice(4))});
 tabs.addEventListener('keydown',e=>{const item=e.target.closest('[role=tab]');if(!item)return;const ready=all().filter(x=>!x.hidden);let i=ready.indexOf(item);if(e.key==='ArrowRight')i=(i+1)%ready.length;else if(e.key==='ArrowLeft')i=(i+ready.length-1)%ready.length;else if(e.key==='Home')i=0;else if(e.key==='End')i=ready.length-1;else return;e.preventDefault();show(ready[i].id.slice(4),{focus:true})});
 $('studio-view-edit').onclick=()=>mode('edit');$('studio-view-preview').onclick=()=>mode('preview');
 function syncSave(){if(!saveProxy)return;saveProxy.disabled=normalSave.disabled||normalSave.hidden;const label=saveProxy.querySelector('.save-button-label');if(label)label.textContent=normalSave.dataset.saveCopy==='true'?'Salvar cópia':'Salvar'}
 if(saveProxy){saveProxy.onclick=()=>{if(!normalSave.disabled&&!normalSave.hidden)normalSave.click()};new MutationObserver(syncSave).observe(normalSave,{attributes:true,attributeFilter:['disabled','hidden','data-save-copy']});new IntersectionObserver(entries=>{const visible=entries[0]?.isIntersecting!==false;saveProxy.hidden=visible;switcher.dataset.showSave=String(!visible);syncSave()},{threshold:0.05}).observe(header)}
 mobile.addEventListener('change',()=>{if(!mobile.matches){mode('edit',{jump:false,refresh:false});requestAnimationFrame(()=>{if(!$('editor').hidden)preview(false);else fitPreview()})}});
 new ResizeObserver(()=>{workspace.style.setProperty('--studio-header-height',header.getBoundingClientRect().height+'px');workspace.style.setProperty('--mobile-switch-height',switcher.getBoundingClientRect().height+'px')}).observe(header);
 new ResizeObserver(()=>workspace.style.setProperty('--mobile-switch-height',switcher.getBoundingClientRect().height+'px')).observe(switcher);
 window.ScriptoriumEditorTabs=Object.freeze({show,reset,mode,shouldRenderPreview:()=>!mobile.matches||workspace.dataset.studioMode==='preview'});
})();

/* Scriptorium: consistent, local SVG action icons. Keep text, accessible names and handlers intact. */
(()=>{
 'use strict';
 const icons={
  save:'M5 3h12l4 4v14H3V3h2 M7 3v7h10V3 M7 21v-7h10v7',
  exit:'M10 4H4v16h6 M10 12h11 M17 8l4 4-4 4',
  send:'M3 4l18 8-18 8 4-8-4-8 M7 12h14',
  refresh:'M20 8a8 8 0 1 0 .3 8 M20 3v5h-5',
  search:'M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15 M16 16l5 5',
  list:'M8 6h13 M8 12h13 M8 18h13 M3 6h1 M3 12h1 M3 18h1',
  import:'M12 3v12 M8 11l4 4 4-4 M4 15v6h16v-6',
  export:'M12 16V3 M8 7l4-4 4 4 M4 15v6h16v-6',
  plus:'M12 5v14 M5 12h14',
  spark:'M12 2l2.4 7.6L22 12l-7.6 2.4L12 22l-2.4-7.6L2 12l7.6-2.4L12 2 M19 2v4 M17 4h4',
  book:'M12 5c-3-2-6-2-9-1v15c3-1 6-1 9 1 3-2 6-2 9-1V4c-3-1-6-1-9 1v15',
  check:'M4 12l5 5L20 6',
  copy:'M8 8h12v13H8z M16 3H3v13',
  edit:'M4 16l-1 5 5-1L21 7l-4-4L4 16 M14 6l4 4',
  up:'M12 20V4 M6 10l6-6 6 6',
  down:'M12 4v16 M6 14l6 6 6-6',
  close:'M6 6l12 12 M18 6L6 18',
  trash:'M4 7h16 M9 7V4h6v3 M6 7l1 14h10l1-14 M10 10v7 M14 10v7',
  fold:'M6 15l6-6 6 6',
  folder:'M3 5h7l2 3h9v12H3z',
  back:'M20 12H4 M10 6l-6 6 6 6',
  restore:'M3 11a9 9 0 1 1 3 7 M3 4v7h7 M12 7v5l4 3',
  person:'M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8 M4 21v-3c0-4 16-4 16 0v3',
  music:'M9 18V4l12-2v14 M9 6l12-2 M9 18a3 3 0 1 1-6 0 3 3 0 0 1 6 0 M21 16a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  pause:'M9 5H5v14h4z M19 5h-4v14h4z'
 };
 const byId={save:'save','certificate-main-save':'save',logout:'exit','otp-submit':'send','otp-change':'edit','otp-resend':'refresh','otp-splash-skip':'back','empty-projects':'folder','lookup-day':'search','insert-refs':'list','insert-texts':'import','insert-collect':'import','add-block':'plus','editorial-ai-generate':'spark','editorial-ai-use':'book','editorial-ai-copy':'copy','initial-comment-insert':'check','greeting-insert':'check','missal-connect':'refresh','missal-library-import':'import','missal-formula-apply':'check','missal-preface-apply':'edit','missal-santo-refresh':'refresh','missal-santo-apply':'check','missal-order-repair':'check','missal-insert':'book','communion-connect':'refresh','communion-song-add':'plus','communion-refresh':'refresh','communion-connect-bottom':'refresh','communion-insert':'book','final-rite-insert':'book','songs-close':'back','songs-refresh':'refresh','songs-new':'plus','songs-import':'import','song-save':'save','song-insert':'book','certificates-close':'close','cert-new-model':'plus','cert-import-button':'import','projects-close':'close',new:'plus','draft-backup-export':'export','draft-backup-import':'import','download':'export','open-json':'import','admin-close':'back','admin-submit':'person','admin-cancel-edit':'close','admin-refresh':'refresh','cancel-new':'close','confirm-new':'plus'};
 const labels={'Editar':'edit','Recolher':'fold','↑':'up','↓':'down','×':'close','Remover':'trash','Abrir':'folder','Duplicar':'copy','Excluir':'trash','Restaurar':'restore','Recuperar':'restore','Recuperar local':'restore','Abrir como cópia':'copy','Excluir rascunho':'trash','Editar nome':'edit','Desativar':'pause','Reativar':'check','Salvar':'save','Cancelar':'close'};
 const glyphs={'↑':'up','↓':'down','×':'close'};
 const ns='http://www.w3.org/2000/svg';
 function svg(name){const el=document.createElementNS(ns,'svg');el.setAttribute('viewBox','0 0 24 24');el.setAttribute('width','18');el.setAttribute('height','18');el.setAttribute('fill','none');el.setAttribute('stroke','currentColor');el.setAttribute('stroke-width','1.7');el.setAttribute('stroke-linecap','round');el.setAttribute('stroke-linejoin','round');el.setAttribute('aria-hidden','true');el.setAttribute('focusable','false');el.classList.add('sc-action-icon');const p=document.createElementNS(ns,'path');p.setAttribute('d',icons[name]);el.append(p);return el}
 function enhance(btn){
  if(btn.querySelector('svg:not(.sc-action-icon)')||btn.classList.contains('song-row-button')||btn.classList.contains('studio-nav-btn'))return;
  const label=btn.textContent.trim(),key=btn.closest('.block-tools')&&label==='×'?'trash':byId[btn.id]||labels[label];
  if(!key)return;
  const current=btn.querySelector(':scope > .sc-action-icon');if(current&&btn.dataset.scIcon===key)return;
  if(current)current.remove();
  btn.classList.add('sc-action');btn.dataset.scIcon=key;
  if(glyphs[label]&&!btn.querySelector('.sc-action-glyph')){const glyph=document.createElement('span');glyph.className='sc-action-glyph';glyph.setAttribute('aria-hidden','true');glyph.textContent=label;btn.replaceChildren(glyph);if(!btn.hasAttribute('aria-label'))btn.setAttribute('aria-label',btn.title||({up:'Subir',down:'Descer',close:'Fechar'}[key]));}
  if(label.startsWith('+ ')&&!btn.querySelector('.sc-action-plus')){const n=Array.from(btn.childNodes).find(n=>n.nodeType===3&&n.textContent.trim().startsWith('+ '));if(n){const mark=document.createElement('span');mark.className='sc-action-plus';mark.setAttribute('aria-hidden','true');mark.textContent='+ ';n.textContent=n.textContent.replace(/^\s*\+\s*/,'');btn.insertBefore(mark,n);if(!btn.hasAttribute('aria-label'))btn.setAttribute('aria-label',label);}}
  btn.prepend(svg(key));
 }
 function scan(root){if(root.nodeType!==1)return;if(root.matches('button'))enhance(root);else if(root.closest('button'))enhance(root.closest('button'));else root.querySelectorAll('button').forEach(enhance)}
 scan(document.body);
 new MutationObserver(records=>{for(const r of records){if(r.target.nodeType===1&&r.target.closest('button'))enhance(r.target.closest('button'));for(const n of r.addedNodes)scan(n)}}).observe(document.body,{childList:true,subtree:true});
})();
