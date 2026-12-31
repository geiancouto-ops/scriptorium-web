'use strict';
(()=>{
 const el=id=>document.getElementById(id),library=el('projects-dialog');
 const entries=[['nav-editor',null],['nav-projects','projects-dialog'],['nav-certificates','certificates-dialog'],['songs-entry','songs-dialog'],['admin-users','admin-dialog']];
 function sync(){
  const active=entries.find(([,d])=>d&&el(d).open)?.[0]||(document.body.dataset.certificateMode==='on'?'nav-certificates':'nav-editor');
  for(const [id] of entries){const n=el(id),selected=id===active;n.classList.toggle('current',selected);if(selected)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')}
  const menu=document.querySelector('.studio-nav'),item=el(active);
  // One continuous curve: horizontal tangents at the bottom edge and
  // at the crown, matching the slope at each shoulder. Scale horizontally
  // near the outside tabs so the original rounded outer corners survive.
  const w=menu.clientWidth,h=menu.clientHeight,c=item.offsetLeft+item.offsetWidth/2;
  if(w&&h&&item.offsetWidth){
   const r=Math.min(13,h/2),a=Math.min(39,c-r-1,w-c-r-1),k=Math.max(0,a)/39;
   const x=n=>(c+n*k).toFixed(2),depth=Math.min(28,h*.48);
   const y=n=>(h-n*depth/28).toFixed(2);
   // The curve is open to the background: no circle or disc is painted.
   const d=`M ${r} 0 H ${w-r} Q ${w} 0 ${w} ${r} V ${h-r} Q ${w} ${h} ${w-r} ${h} H ${x(39)} C ${x(30)} ${h} ${x(27)} ${y(3)} ${x(25)} ${y(9)} C ${x(21)} ${y(21)} ${x(14)} ${y(28)} ${x(0)} ${y(28)} C ${x(-14)} ${y(28)} ${x(-21)} ${y(21)} ${x(-25)} ${y(9)} C ${x(-27)} ${y(3)} ${x(-30)} ${h} ${x(-39)} ${h} H ${r} Q 0 ${h} 0 ${h-r} V ${r} Q 0 0 ${r} 0 Z`;
   menu.style.setProperty('--nav-outline',`path("${d}")`);
  }
 }
 el('nav-projects').onclick=()=>{if(!library.open)library.showModal()};
 el('empty-projects').onclick=()=>el('nav-projects').click();
 el('projects-close').onclick=()=>library.close();
 el('nav-editor').onclick=()=>{if(library.open)library.close();if(!el('editor').hidden)el('editor').scrollIntoView({block:'start',behavior:'auto'})};
 const watch=new MutationObserver(sync);for(const [,id] of entries)if(id)watch.observe(el(id),{attributes:true,attributeFilter:['open']});
 // Closing a session must never leave the library dialog visible.
 const header=document.querySelector('header.app-header');
 new MutationObserver(()=>{if(header.hidden&&library.open)library.close();sync()}).observe(header,{attributes:true,attributeFilter:['hidden']});
 watch.observe(document.body,{attributes:true,attributeFilter:['data-certificate-mode']});const resize=new ResizeObserver(sync);resize.observe(document.querySelector('.studio-nav'));
 const visibility=new MutationObserver(sync);for(const [id] of entries)visibility.observe(el(id),{attributes:true,attributeFilter:['hidden']});
 sync();
})();
