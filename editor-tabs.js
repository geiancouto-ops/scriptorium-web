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
