'use strict';
(()=>{
 const $=id=>document.getElementById(id),work=$('cert-work'),nav=$('cert-section-nav'),switcher=$('cert-mobile-switch');
 const query=matchMedia('(max-width:1000px)');let active='art',editScroll=0;
 function anchor(){return Math.max(0,switcher.getBoundingClientRect().top+window.scrollY)}
 function updateTabs(){for(const p of work.querySelectorAll('[data-cert-panel]')){const on=p.dataset.certPanel===active;p.hidden=!on;p.dataset.active=String(on)}for(const b of nav.querySelectorAll('[data-section]')){const on=b.dataset.section==='cert-section-'+active;b.setAttribute('aria-selected',String(on));b.tabIndex=on?0:-1}}
 function mode(next,{jump=true}={}){
  const prev=work.dataset.certMode;
  if(next==='preview'&&prev!=='preview')editScroll=window.scrollY;
  work.dataset.certMode=next;$('cert-view-edit').setAttribute('aria-pressed',String(next==='edit'));$('cert-view-preview').setAttribute('aria-pressed',String(next==='preview'));
  if(query.matches&&jump)window.scrollTo({top:next==='edit'?Math.max(anchor(),editScroll):anchor(),behavior:'auto'});
  if(next==='preview'||!query.matches)requestAnimationFrame(()=>{window.CertificateZoom?.update();refresh(false)})
 }
 function showSection(id,{focus=false,jump=true}={}){const key=id.replace(/^cert-section-/,'');const tab=$('cert-tab-'+key);if(!tab)return false;const changed=active!==key;active=key;updateTabs();if(changed)$('cert-settings-scroll').scrollTop=0;if(query.matches&&jump){editScroll=anchor();window.scrollTo({top:editScroll,behavior:'auto'})}if(focus)tab.focus({preventScroll:true});return true}
 nav.addEventListener('keydown',e=>{const item=e.target.closest('[role=tab]');if(!item)return;const tabs=[...nav.querySelectorAll('[role=tab]')];let i=tabs.indexOf(item);if(e.key==='ArrowRight')i=(i+1)%tabs.length;else if(e.key==='ArrowLeft')i=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')i=0;else if(e.key==='End')i=tabs.length-1;else return;e.preventDefault();showSection(tabs[i].dataset.section,{focus:true})});
 $('cert-view-edit').onclick=()=>mode('edit');$('cert-view-preview').onclick=()=>mode('preview');
 $('cert-edit-selected-field').onclick=()=>{mode('edit',{jump:false});showSection('cert-section-fields')};
 query.addEventListener('change',()=>{updateTabs();if(!query.matches)mode('edit',{jump:false});else if(work.dataset.certMode==='preview')refresh(false)});
 new ResizeObserver(()=>document.documentElement.style.setProperty('--cert-switch-height',switcher.getBoundingClientRect().height+'px')).observe(switcher);
 window.CertificateMobile=Object.freeze({showSection,mode,shouldRenderPreview:()=>!query.matches||work.dataset.certMode==='preview'});
 updateTabs();
})();
