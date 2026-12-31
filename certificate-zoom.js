'use strict';
(()=>{
 const el=id=>document.getElementById(id),canvas=el('cert-canvas'),paper=el('paper'),range=el('cert-zoom-range'),value=el('cert-zoom-value');
 let mode=window.matchMedia('(max-width:760px)').matches?'fit':'manual',zoom=100;
 const fit=()=>Math.max(5,Math.min(250,Math.floor(Math.min((canvas.clientWidth-20)/(state.width*96/25.4),(canvas.clientHeight-20)/(state.height*96/25.4))*100)));
 function currentAnchor(){const r=paper.getBoundingClientRect(),c=canvas.getBoundingClientRect();return {x:r.width?Math.max(0,Math.min(1,(c.left+c.width/2-r.left)/r.width)):.5,y:r.height?Math.max(0,Math.min(1,(c.top+c.height/2-r.top)/r.height)):.5}}
 function setPosition(a){const r=paper.getBoundingClientRect(),c=canvas.getBoundingClientRect();canvas.scrollLeft+=r.left+r.width*a.x-(c.left+c.width/2);canvas.scrollTop+=r.top+r.height*a.y-(c.top+c.height/2)}
 function update(anchor=null){if(!state||!Number.isFinite(state.width)||state.width<=0||!Number.isFinite(state.height)||state.height<=0)return;
  if(mode==='fit')zoom=fit();const width=state.width*96/25.4*zoom/100,css=Math.max(8,width).toFixed(2)+'px';if(paper.style.width!==css)paper.style.width=css;
  range.value=String(Math.max(25,zoom));value.value=String(zoom)+'%'+(mode==='fit'?' · Ajustado':'');value.textContent=value.value;el('cert-zoom-minus').disabled=zoom<=25;el('cert-zoom-plus').disabled=zoom>=250;
  if(anchor)requestAnimationFrame(()=>setPosition(anchor));else if(mode==='fit'){canvas.scrollTop=0;canvas.scrollLeft=0}
 }
 function change(n){const a=currentAnchor();mode='manual';zoom=Math.max(25,Math.min(250,Math.round(n)));update(a)}
 el('cert-zoom-minus').onclick=()=>change(zoom-25);el('cert-zoom-plus').onclick=()=>change(zoom+25);range.oninput=()=>change(Number(range.value));el('cert-zoom-fit').onclick=()=>{mode='fit';update()};
 el('cert-zoom-real').onclick=()=>{mode='manual';zoom=100;update({x:.5,y:.25})};
 const obs=new ResizeObserver(()=>{if(mode==='fit')update()});obs.observe(canvas);
 window.CertificateZoom=Object.freeze({update});
 update();
})();
