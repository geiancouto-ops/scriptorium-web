'use strict';
(()=>{
 const $=id=>document.getElementById(id),work=$('cert-work'),nav=$('cert-section-nav'),switcher=$('cert-mobile-switch');
 const query=matchMedia('(max-width:1000px)');let active='art',editScroll=0;
 function anchor(){return Math.max(0,switcher.getBoundingClientRect().top+window.scrollY)}
 function updateTabs(){for(const p of work.querySelectorAll('[data-cert-panel]'))p.dataset.active=String(p.dataset.certPanel===active);for(const b of nav.querySelectorAll('[data-section]')){if(query.matches)b.setAttribute('aria-pressed',String(b.dataset.section==='cert-section-'+active));else b.removeAttribute('aria-pressed')}}
 function mode(next,{jump=true}={}){
  const prev=work.dataset.certMode;
  if(next==='preview'&&prev!=='preview')editScroll=window.scrollY;
  work.dataset.certMode=next;$('cert-view-edit').setAttribute('aria-pressed',String(next==='edit'));$('cert-view-preview').setAttribute('aria-pressed',String(next==='preview'));
  if(query.matches&&jump)window.scrollTo({top:next==='edit'?Math.max(anchor(),editScroll):anchor(),behavior:'auto'});
  if(next==='preview'||!query.matches)requestAnimationFrame(()=>{window.CertificateZoom?.update();refresh(false)})
 }
 function showSection(id){if(!query.matches)return false;const key=id.replace(/^cert-section-/,'');if(!work.querySelector('[data-cert-panel="'+key+'"]'))return false;active=key;updateTabs();window.scrollTo({top:anchor(),behavior:'auto'});return true}
 $('cert-view-edit').onclick=()=>mode('edit');$('cert-view-preview').onclick=()=>mode('preview');
 $('cert-edit-selected-field').onclick=()=>{mode('edit',{jump:false});showSection('cert-section-fields')};
 query.addEventListener('change',()=>{updateTabs();if(!query.matches)mode('edit',{jump:false});else if(work.dataset.certMode==='preview')refresh(false)});
 new ResizeObserver(()=>document.documentElement.style.setProperty('--cert-switch-height',switcher.getBoundingClientRect().height+'px')).observe(switcher);
 window.CertificateMobile=Object.freeze({showSection,mode,shouldRenderPreview:()=>!query.matches||work.dataset.certMode==='preview'});
 updateTabs();
})();
