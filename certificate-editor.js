'use strict';
const C=CertificateCore,$=id=>document.getElementById(id);
const uid=()=>crypto.randomUUID?.()||String(Date.now())+Math.random();
const demo=(title)=>'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 210"><rect width="148" height="210" fill="#fffdf7"/><rect x="5" y="5" width="138" height="200" rx="1" fill="none" stroke="#ad894f" stroke-width=".5"/><rect x="8" y="8" width="132" height="194" fill="none" stroke="#ad894f" stroke-width=".2"/><path d="M74 21v19m-9-12h18" stroke="#ad894f" stroke-width="1.4"/><g fill="#642b35" text-anchor="middle" font-family="Georgia,serif"><text x="74" y="52" font-size="5" letter-spacing="1">CERTIFICADO</text><text x="74" y="63" font-size="7" font-weight="bold">'+title+'</text><text x="74" y="77" font-size="4">Certificamos que</text><text x="74" y="105" font-size="3.7">participou da celebração sacramental em</text><text x="74" y="195" font-size="3">MODELO FICTÍCIO · NÃO VÁLIDO</text></g><path d="M49 157h50M14 180h55m10 0h55" stroke="#ad894f" stroke-width=".35"/></svg>';
const makeField=(key,x,y,w,h)=>({id:uid(),key,x,y,w,h});
let state={title:'Primeira Eucaristia',width:148,height:210,date:new Date().toISOString().slice(0,10),parish:'',art:'',signers:[],priest:'',groups:[],fields:[]};
let selection=state.fields[0]?.id;const customFontRecords=new Map(),loadedFaces=new Map();const certificateFonts=new Map([['Georgia','Georgia'],['Raleway','Raleway'],['Arial','Arial'],['Lora','Lora']]);
const fontFamily=f=>certificateFonts.has(f.font)?f.font:'Georgia';
const keys={student:'Nome do catequizando',date:'Data',group:'Turma',parish:'Nome da paróquia','priest-name':'Nome do celebrante','priest-role':'Função do celebrante','priest-signature':'Assinatura do celebrante'};
for(let i=1;i<=6;i++){keys['catechist-'+i+'-name']='Nome do catequista '+i;/* catequista não assina neste modelo */}
function el(tag,text){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;return e}
function input(label,val,type,change){const l=el('label',label),i=el('input');i.type=type;i.value=val||'';i.addEventListener('input',()=>change(i.value));l.append(i);return l}
function button(text,fn){const b=el('button',text);b.type='button';b.onclick=fn;return b}
function opts(select,items,selected){const same=select.options.length===items.length&&items.every(([v,t],i)=>select.options[i].value===v&&select.options[i].textContent===t);if(!same)select.replaceChildren(...items.map(([v,t])=>{let o=el('option',t);o.value=v;return o}));if(select.value!==selected)select.value=selected}
const measure=document.createElement('canvas').getContext('2d');
function fontSize(text,w,h,f){let n=Math.max(4,h*(f.scale||.65));measure.font=(f.weight==='bold'?'700 ':'400 ')+n+'px '+fontFamily(f);const width=measure.measureText(text||'').width;return Math.max(3,Math.min(n,width?w*.96/width*n:n))}

// Never insert uploaded SVG as HTML or execute it. Disallow external refs,
// active content, XML entities and styles that could load a remote resource.
async function readSVG(file){return (await CertificateSVG.read(file)).svg}
let fullArtwork=null;
function applyArt(){if(!fullArtwork)return;if($('two-up-art').checked){const half=CertificateSVG.cropHalf(fullArtwork.svg);state.art=half.svg;state.width=half.width;state.height=half.height;$('print-layout').value='pair'}else{state.art=fullArtwork.svg;const g=fullArtwork.geometry;if(g?.width&&g?.height){state.width=Math.round(g.width*100)/100;state.height=Math.round(g.height*100)/100}$('print-layout').value='single'}$('width').value=state.width;$('height').value=state.height;refresh()}
function fileInput(label,fn){const l=el('label',label),i=el('input');i.type='file';i.accept='.svg,image/svg+xml';i.onchange=async()=>{try{if(!i.files.length)return;if(i.files[0].size>1200000)throw Error('Use uma assinatura SVG de até 1,2 MB.');const svg=await readSVG(i.files[0]);if(svg.length>1200000)throw Error('A assinatura excede 1,2 MB.');fn(svg);window.CertificateWorkspace?.changed?.();refresh()}catch(e){$('status').textContent=e.message;i.value=''}};l.append(i);return l}
function signerRole(s){return s.role==='celebrant'?'celebrant':s.role==='catechist'?'catechist':s.id===state.priest?'celebrant':'catechist'}
function syncSignerLabels(s){for(const n of $('groups').querySelectorAll('[data-signer-label]'))if(n.dataset.signerLabel===s.id)n.textContent=s.name}
function signersUI(){
 const celebrants=$('signers'),catechists=$('catechists'),roleWrap=$('priest-role-wrap'),host=$('priest-role-host');
 host.append(roleWrap);celebrants.replaceChildren();catechists.replaceChildren();
 const priests=state.signers.filter(s=>signerRole(s)==='celebrant');
 $('priest-selector').hidden=priests.length<2;
 const currentPriest=priests.length===1?priests[0]:priests.find(s=>s.id===state.priest);
 for(const s of state.signers){
  const isPriest=signerRole(s)==='celebrant';if(isPriest&&s!==currentPriest)continue;const card=el('div');card.className='entry';card.dataset.signerId=s.id;
  card.append(input(isPriest?'Nome do celebrante':'Nome do catequista',s.name,'text',v=>{s.name=v;options();syncSignerLabels(s);refreshSoon()}));
  if(isPriest){
   card.append(roleWrap);
   if(priests.length===1){const label=el('label','Incluir celebrante neste certificado'),check=el('input');label.className='cert-include-priest';check.type='checkbox';check.id='include-priest';check.checked=state.priest===s.id;check.onchange=()=>{state.priest=check.checked?s.id:'';options();refresh()};label.prepend(check);card.append(label)}
   card.append(fileInput(s.svg?'Trocar assinatura SVG':'Assinatura SVG do celebrante',v=>s.svg=v));if(s.svg)card.append(button('Remover assinatura',()=>{s.svg='';signersUI();refresh();window.CertificateWorkspace?.changed?.()}));}
  if(!isPriest&&s.svg)card.append(el('p','Assinatura antiga de catequista: não será aceita em uma nova versão.'),button('Remover assinatura antiga',()=>{if(confirm('Remover esta assinatura do próximo salvamento? O histórico no Drive permanece intacto.')){s.svg='';signersUI();refresh();window.CertificateWorkspace?.changed?.()}}));
  if(!isPriest&&state.priest===s.id)card.append(button('Desmarcar como celebrante',()=>{state.priest='';renderAll();window.CertificateWorkspace?.changed?.()}));
  card.append(button(isPriest?'Excluir celebrante':'Excluir catequista',()=>{
   if(state.priest===s.id)state.priest='';for(const g of state.groups)g.catechists=g.catechists.filter(id=>id!==s.id);state.signers=state.signers.filter(x=>x!==s);renderAll()
  }));(isPriest?celebrants:catechists).append(card)
 }
 if(!celebrants.children.length)celebrants.append(el('p',priests.length?'Selecione o celebrante a utilizar.':'Nenhum celebrante cadastrado.'));
 if(!catechists.children.length)catechists.append(el('p','Nenhum catequista cadastrado.'));
}
function addSigner(role,groupId=null){
 const s={id:uid(),name:role==='celebrant'?'Novo celebrante':'Novo catequista',role,svg:''};state.signers.push(s);
 if(role==='celebrant')state.priest=s.id;
 if(groupId){const g=state.groups.find(g=>g.id===groupId);if(g&&g.catechists.length<6)g.catechists.push(s.id)}
 renderAll();if(groupId&&role==='catechist')window.CertificateMobile?.showSection('cert-section-catechists');const card=[...document.querySelectorAll('[data-signer-id]')].find(n=>n.dataset.signerId===s.id);const field=card?.querySelector('input[type=text]');field?.focus();field?.select()
}

function groupsUI(){const list=$('groups');list.replaceChildren();for(const g of state.groups){
 const card=el('div');card.className='entry';card.append(input('Nome da turma',g.name,'text',v=>{g.name=v;options();refreshSoon()}));
 const l=el('div');l.className='catechists-list';l.append(el('strong','Catequistas da turma (até 6)'));for(const signer of state.signers.filter(s=>signerRole(s)==='catechist'||g.catechists.includes(s.id))){const label=el('label'),input=el('input'),name=el('span',signer.name);name.dataset.signerLabel=signer.id;label.append(name);input.type='checkbox';input.checked=g.catechists.includes(signer.id);input.onchange=()=>{if(input.checked){if(g.catechists.length>=6){input.checked=false;$('status').textContent='Selecione até seis catequistas.';return}g.catechists.push(signer.id)}else g.catechists=g.catechists.filter(id=>id!==signer.id);refresh()};label.prepend(input);l.append(label)}card.append(l,button('+ Catequista nesta turma',()=>addSigner('catechist',g.id)));
 const l2=el('label','Catequizandos (um nome por linha)'),t=el('textarea');t.rows=4;t.value=g.students.join('\n');t.oninput=()=>{g.students=t.value.split('\n').map(v=>v.trim()).filter(Boolean);refreshSoon()};l2.append(t);card.append(l2,button('Excluir turma',()=>{state.groups=state.groups.filter(x=>x!==g);renderAll()}));list.append(card)
}}
function options(){opts($('priest'),[['','Sem celebrante'],...state.signers.filter(s=>signerRole(s)==='celebrant').map(s=>[s.id,s.name])],state.priest);const prior=$('filter').value;opts($('filter'),[['','Todas as turmas'],...state.groups.map(g=>[g.id,g.name])],state.groups.some(g=>g.id===prior)?prior:'')}
function fieldUI(){const f=state.fields.find(f=>f.id===selection),container=$('fieldControls');container.replaceChildren();if(!f)return;container.append(el('p',keys[f.key]));const row=el('div');row.className='field-row';for(const [k,title] of [['x','X %'],['y','Y %'],['w','Largura %'],['h','Altura %']]){const i=input(title,Math.round(f[k]*1000)/10,'number',v=>{if(v==='')return;f[k]=Number(v)/100;Object.assign(f,C.position(f));refresh(false)});i.querySelector('input').step='.1';row.append(i)}row.append(button('Remover',()=>{state.fields=state.fields.filter(x=>x!==f);selection=state.fields[0]?.id;fieldUI();refresh()}));container.append(row);const textStyle=el('div');textStyle.className='field-row';if(!f.key.endsWith('-signature')){const fonts=el('label','Fonte'),select=el('select');opts(select,[...certificateFonts],f.font||'Georgia');select.onchange=()=>{f.font=select.value;refresh(false)};fonts.append(select);const color=input('Cor',f.color||'#642b35','color',v=>{f.color=v;refresh(false)}),scale=input('Tamanho (%)',Math.round((f.scale||.65)*100),'number',v=>{f.scale=Math.max(.1,Math.min(1,Number(v)/100));refresh(false)});const bold=button(f.weight==='bold'?'Negrito ✓':'Negrito',()=>{f.weight=f.weight==='bold'?'normal':'bold';fieldUI();refresh(false)});const alignment=el('label','Alinhamento'),as=el('select');opts(as,[['left','Esquerda'],['center','Centro'],['right','Direita']],f.align||'center');as.onchange=()=>{f.align=as.value;refresh(false)};alignment.append(as);const caps=button(f.case==='upper'?'CAIXA ALTA ✓':'Caixa alta',()=>{f.case=f.case==='upper'?'normal':'upper';fieldUI();refresh(false)});textStyle.append(fonts,color,scale,alignment,bold,caps);container.append(textStyle)}}
// Large certificate artwork is decoded once. Keep persistent image/field nodes
// and update text/geometry rather than rebuilding the SVG for each keystroke.
const svgURLs=new Map(),imageSources=new WeakMap();
function imageURL(svg){let url=svgURLs.get(svg);if(!url){url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));svgURLs.set(svg,url)}return url}
function setSVGImage(img,svg){if(imageSources.get(img)!==svg){img.src=imageURL(svg);imageSources.set(img,svg)}}
function pruneCertificateImages(){const used=new Set([...document.images].map(im=>im.src));for(const [svg,url] of svgURLs)if(!used.has(url)){URL.revokeObjectURL(url);svgURLs.delete(svg)}}
function disposeCertificateImages(){for(const url of svgURLs.values())URL.revokeObjectURL(url);svgURLs.clear()}
window.addEventListener('pagehide',disposeCertificateImages);
window.addEventListener('afterprint',()=>{const area=$('printArea');if(area)area.replaceChildren();pruneCertificateImages()});
function display(paper,row,edit){
 const ratio=state.width+'/'+state.height;if(paper.style.aspectRatio!==ratio)paper.style.aspectRatio=ratio;
 if(edit)paper.style.setProperty('--paper-fit',(state.width/state.height*48)+'vh');
 let art=paper.querySelector(':scope > .cert-art');
 if(!art){art=el('img');art.className='cert-art';art.alt='';paper.prepend(art)}
 setSVGImage(art,state.art||(window.CertificateProduction?'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 148 210"><rect width="148" height="210" fill="#fffdf7"/></svg>':demo(state.title)));
 const existing=new Map([...paper.querySelectorAll(':scope > .cert-field')].map(b=>[b.dataset.fieldId,b]));
 const width=edit?(paper.clientWidth||480):state.width*96/25.4,height=width*state.height/state.width;
 // Real names share the smallest size that fits any populated catechist slot.
 // Placeholder labels never constrain the actual names; unassigned fields stay out of print.
 let catechistSize=Infinity;
 for(const f of state.fields){
  const val=row?.values[f.key];
  if(!/^catechist-[1-6]-name$/.test(f.key)||!val)continue;
  const text=f.case==='upper'?val.toLocaleUpperCase('pt-BR'):val;
  catechistSize=Math.min(catechistSize,fontSize(text,width*f.w,height*f.h,f));
 }
 for(const f of state.fields){
  if(/^catechist-[1-6]-signature$/.test(f.key))continue;
  const val=row?.values[f.key]||'',signature=f.key.endsWith('-signature');
  if(!edit&&!val)continue;
  let b=existing.get(f.id);existing.delete(f.id);
  if(!b){
   b=el('div');b.dataset.fieldId=f.id;paper.append(b);
   if(edit){
    b.tabIndex=0;b.setAttribute('role','button');
    b.addEventListener('focus',()=>{if(selection!==b.dataset.fieldId){selection=b.dataset.fieldId;fieldUI()}for(const x of paper.querySelectorAll('.editing'))x.classList.toggle('selected',x===b)});
    b.addEventListener('pointerdown',e=>{
     if(e.button!==0)return;const f=state.fields.find(x=>x.id===b.dataset.fieldId);if(!f)return;selection=f.id;fieldUI();for(const x of paper.querySelectorAll('.editing'))x.classList.toggle('selected',x===b);
     b.setPointerCapture(e.pointerId);const rect=paper.getBoundingClientRect(),x=f.x,y=f.y,sx=e.clientX,sy=e.clientY;
     b.onpointermove=m=>{Object.assign(f,C.position({...f,x:x+(m.clientX-sx)/rect.width,y:y+(m.clientY-sy)/rect.height}));b.style.left=f.x*100+'%';b.style.top=f.y*100+'%'};
     b.onpointerup=()=>{b.onpointermove=null;fieldUI();refresh(false)};b.onpointercancel=b.onpointerup
    })
   }
  }
  const cls='cert-field'+(edit?' editing':'')+(edit&&f.id===selection?' selected':'');if(b.className!==cls)b.className=cls;
  if(edit)b.setAttribute('aria-label',keys[f.key]);b.style.left=f.x*100+'%';b.style.top=f.y*100+'%';b.style.width=f.w*100+'%';b.style.height=f.h*100+'%';
  if(signature&&val){let im=b.querySelector('img');if(!im){im=el('img');im.alt='';im.style.objectPosition='center bottom';b.replaceChildren(im)}setSVGImage(im,val)}
  else {const text=val?(f.case==='upper'?val.toLocaleUpperCase('pt-BR'):val):keys[f.key];if(b.querySelector('img')||b.textContent!==text)b.textContent=text}
  b.style.justifyContent=f.align==='left'?'flex-start':f.align==='right'?'flex-end':'center';b.style.textAlign=f.align==='left'?'left':f.align==='right'?'right':'center';b.style.fontFamily=fontFamily(f);b.style.fontWeight=f.weight==='bold'?'700':'400';b.style.color=/^#[0-9a-f]{6}$/i.test(f.color||'')?f.color:'#642b35';
  b.style.fontSize=(/^catechist-[1-6]-name$/.test(f.key)&&val&&Number.isFinite(catechistSize)?catechistSize:fontSize(b.textContent,width*f.w,height*f.h,f))+'px'
 }
 for(const b of existing.values())b.remove();
 if(edit)pruneCertificateImages()
}

let refreshJob=0;function refreshSoon(){if(!refreshJob)refreshJob=requestAnimationFrame(()=>{refreshJob=0;refresh(false)})}
function refresh(rebuild=false){if(refreshJob){cancelAnimationFrame(refreshJob);refreshJob=0}window.CertificateZoom?.update();try{let rows=C.merge(state,$('filter').value),prior=$('sample').value;opts($('sample'),rows.map((r,i)=>[String(i),r.student+' · '+r.values.group]),prior!==''&&rows[Number(prior)]?prior:'0');if(!window.CertificateMobile||window.CertificateMobile.shouldRenderPreview())display($('paper'),rows[Number($('sample').value)]||null,true);$('status').textContent=rows.length+' certificado(s) no lote';$('print').disabled=!rows.length||!!window.CertificateProduction&&!state.art;if(rebuild)fieldUI()}catch(e){$('status').textContent=e.message;$('print').disabled=true}}
function renderAll(){signersUI();groupsUI();options();fieldUI();refresh()}
$('type').onchange=()=>{state.title=$('type').value;refresh()};for(const k of ['width','height'])$(k).oninput=()=>{state[k]=Number($(k).value);refresh()};$('cert-parish').oninput=()=>{state.parish=$('cert-parish').value;refreshSoon()};$('date').onchange=()=>{state.date=$('date').value;refresh()};$('priest-role').oninput=()=>{state.priestRole=$('priest-role').value;refreshSoon()};$('priest').onchange=()=>{state.priest=$('priest').value;signersUI();refresh()};$('filter').onchange=()=>refresh();$('sample').onchange=()=>refresh();
$('art').onchange=async()=>{try{const files=[...$('art').files],svg=files.filter(f=>/\.svg$/i.test(f.name));if(svg.length!==1)throw Error('Selecione exatamente um SVG e suas imagens vinculadas.');const next=await CertificateSVG.read(svg[0],files.filter(f=>f!==svg[0]));fullArtwork=next;$('two-up-art').checked=false;applyArt();window.CertificateWorkspace?.changed?.()}catch(e){$('status').textContent=e.message}};
$('cert-font').onchange=async()=>{try{const file=$('cert-font').files[0];if(!file||file.size>1200000||certificateFonts.size>=12)throw Error('Use TTF/OTF de até 1,2 MB; até 8 fontes personalizadas.');const bytes=await file.arrayBuffer(),a=new Uint8Array(bytes);if(a.length<12||!(a[0]===0&&a[1]===1&&a[2]===0&&a[3]===0)&&String.fromCharCode(...a.slice(0,4))!=='OTTO')throw Error('Arquivo de fonte inválido.');const family='SCFont'+certificateFonts.size,face=new FontFace(family,bytes);await face.load();document.fonts.add(face);loadedFaces.set(family,face);certificateFonts.set(family,file.name.replace(/\.(ttf|otf)$/i,''));const parts=[];for(let i=0;i<a.length;i+=8192)parts.push(String.fromCharCode(...a.subarray(i,i+8192)));customFontRecords.set(family,{id:family,name:file.name,data:'data:font/'+(String.fromCharCode(...a.slice(0,4))==='OTTO'?'otf':'ttf')+';base64,'+btoa(parts.join(''))});const f=state.fields.find(x=>x.id===selection);if(f&&!f.key.endsWith('-signature'))f.font=family;$('cert-font-status').textContent='Fonte adicionada: '+certificateFonts.get(family);window.CertificateWorkspace?.changed?.();refresh(true)}catch(e){$('cert-font-status').textContent=e.message;$('cert-font').value=''}};
$('two-up-art').onchange=()=>{try{applyArt()}catch(e){$('two-up-art').checked=false;$('status').textContent=e.message}};
$('cert-section-nav').addEventListener('click',e=>{const b=e.target.closest('[data-section]');if(b){if(window.CertificateMobile?.showSection(b.dataset.section))return;const target=$(b.dataset.section),scroller=$('cert-settings-scroll');if(target&&matchMedia('(min-width:761px)').matches){scroller.scrollTo({top:scroller.scrollTop+target.getBoundingClientRect().top-scroller.getBoundingClientRect().top-10,behavior:'auto'})}else target?.scrollIntoView({block:'start',behavior:'auto'})}});$('addCelebrant').onclick=()=>addSigner('celebrant');$('addCatechist').onclick=()=>addSigner('catechist');$('addGroup').onclick=()=>{state.groups.push({id:uid(),name:'Nova turma',catechists:[],students:[]});renderAll()};opts($('field'),Object.entries(keys),'student');$('addField').onclick=()=>{let f=makeField($('field').value,.5,.5,.5,.065);state.fields.push(f);selection=f.id;refresh(true)};
$('print').onclick=async()=>{try{await document.fonts.ready;if(window.CertificateProduction&&!state.art)throw Error('Importe a arte antes de emitir.');const snapshot=C.snapshot(state),rows=C.merge(snapshot,$('filter').value),area=$('printArea'),pair=$('print-layout').value==='pair';if(pair&&(Math.abs(snapshot.width*2-297)>1||Math.abs(snapshot.height-210)>1))throw Error('Dois por folha exigem cada certificado de 148,5 × 210 mm.');area.replaceChildren();pruneCertificateImages();const css=el('style','@page{size:'+(pair?'297mm 210mm':snapshot.width+'mm '+snapshot.height+'mm')+';margin:0}');area.append(css);let sheet;for(const [i,row] of rows.entries()){if(pair&&i%2===0){sheet=el('div');sheet.className='print-sheet';area.append(sheet)}const page=el('div');page.className='print-page';page.style.width=snapshot.width+'mm';page.style.height=snapshot.height+'mm';(pair?sheet:area).append(page);display(page,row,false);}await document.fonts.ready;await Promise.all([...area.querySelectorAll('img')].map(i=>i.decode()));window.print();}catch(e){$('status').textContent=e.message}};
renderAll();document.fonts.ready.then(()=>refresh(false));let lastWidth=0;new ResizeObserver(()=>{const w=$('paper').clientWidth;if(w===lastWidth)return;lastWidth=w;try{const rows=C.merge(state,$('filter').value);display($('paper'),rows[Number($('sample').value)]||null,true)}catch{}}).observe($('paper'));
