'use strict';
window.CertificateSVG=(()=>{
 const NS='http://www.w3.org/2000/svg',XLINK='http://www.w3.org/1999/xlink',LIMIT=7800000;
 const localRef=/^#[A-Za-z0-9_.:-]+$/;
 function parse(s){
  // Corel's fixed SVG 1.1 declaration contains no entities. Strip precisely
  // this declaration before parsing; reject every other DTD/entity/PI.
  s=s.replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+["']-\/\/W3C\/\/DTD SVG 1\.1\/\/EN["']\s+["']http:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd["']\s*>/i,'');
  if(/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(s))throw Error('SVG contém DTD, entidades ou folha externa não permitida.');
  const doc=new DOMParser().parseFromString(s,'image/svg+xml'),root=doc.documentElement;
  if(root.localName!=='svg'||root.namespaceURI!==NS||doc.querySelector('parsererror'))throw Error('SVG inválido.');
  return root;
 }
 function lengthMm(v){let m=String(v||'').trim().match(/^(\d+(?:\.\d+)?)(mm|cm|in|pt|px)?$/i);if(!m)return null;return Number(m[1])*({mm:1,cm:10,in:25.4,pt:25.4/72,px:25.4/96}[m[2]?.toLowerCase()||'px'])}
 function geometry(root){let width=lengthMm(root.getAttribute('width')),height=lengthMm(root.getAttribute('height')),box=root.getAttribute('viewBox')?.trim().split(/[\s,]+/).map(Number);
  if(!box&&width&&height)box=[0,0,width*96/25.4,height*96/25.4];if(!box||box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)return null;
  return {width,height,box}
 }
 function checkCss(v){if(/@import|javascript:|expression\s*\(|\\|\/\*/i.test(v))throw Error('SVG contém recurso externo ou estilo incompatível.');for(const m of v.matchAll(/url\s*\(([^)]*)\)/gi)){const ref=m[1].trim().replace(/^['"]|['"]$/g,'');if(!localRef.test(ref))throw Error('SVG contém referência externa.')}}
 async function embed(file){
  if(file.size>LIMIT)throw Error('Imagem vinculada muito grande.');const bytes=new Uint8Array(await file.arrayBuffer()),png=bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v),jpeg=bytes.length>3&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  if(!png&&!jpeg)throw Error('Imagem vinculada precisa ser PNG ou JPEG.');
  if(png){const view=new DataView(bytes.buffer),w=view.getUint32(16),h=view.getUint32(20);if(!w||!h||w*h>50000000)throw Error('Dimensões da imagem vinculada excedem o limite.')}
  const parts=[];for(let i=0;i<bytes.length;i+=8192)parts.push(String.fromCharCode(...bytes.subarray(i,i+8192)));return 'data:image/'+(png?'png':'jpeg')+';base64,'+btoa(parts.join(''))
 }
 async function read(file,companions=[]){
  if(!file||file.size>LIMIT||file.size+companions.reduce((a,f)=>a+f.size,0)>LIMIT)throw Error('Arte e imagens devem totalizar até 7,8 MB.');
  const root=parse(await file.text()),map=new Map();for(const f of companions){const name=f.name.toLowerCase();if(map.has(name))throw Error('Há imagens com nomes repetidos.');map.set(name,f)}
  const missing=new Set();
  for(const node of [root,...root.querySelectorAll('*')]){
   if(node.namespaceURI!==NS||/^(script|foreignObject|animate|animateTransform|animateMotion|set|a|iframe|audio|video|object|embed)$/i.test(node.localName))throw Error('SVG contém elementos ativos. Exporte como arte estática.');
   for(const a of [...node.attributes]){
    const n=a.localName.toLowerCase(),v=a.value.trim();if(n.startsWith('on')||n==='base')throw Error('SVG contém referências externas ou ativas.');
    if(n==='href'||n==='src'){
     if(localRef.test(v))continue;
     if(node.localName==='image'&&/^data:image\/(png|jpeg);base64,[a-z0-9+/=\s]+$/i.test(v)){node.setAttributeNS(a.namespaceURI,a.name,v.replace(/\s/g,''));continue}
     if(node.localName==='image'&&/^(?:[A-Za-z0-9_. -]+[\\/])*[A-Za-z0-9_. -]+\.(png|jpe?g)$/i.test(v)&&!v.split(/[\\/]/).some(x=>x==='..'||x==='.'||!x)){
       const name=v.split(/[\\/]/).at(-1),f=map.get(name.toLowerCase());if(!f){missing.add(name);continue}node.setAttributeNS(a.namespaceURI,a.name,await embed(f));continue
     }
     throw Error('SVG contém referências externas ou ativas.');
    }
    if(n==='style'||/url\s*\(/i.test(v))checkCss(v);
   }
   if(node.localName==='style')checkCss(node.textContent);
  }
  if(missing.size)throw Error('Imagens vinculadas ausentes: '+[...missing].join(', ')+'. Selecione o SVG junto com os arquivos de imagem.');
  const svg=new XMLSerializer().serializeToString(root);if(new TextEncoder().encode(svg).length>LIMIT)throw Error('Arte incorporada excede o limite de 7,8 MB.');
  return {svg,geometry:geometry(root)}
 }
 function cropHalf(svg){const root=parse(svg),g=geometry(root);if(!g||!g.width||!g.height||Math.abs(g.width-297)>2||Math.abs(g.height-210)>2)throw Error('A divisão em duas partes exige arte A4 paisagem (297 × 210 mm).');root.setAttribute('width',(g.width/2)+'mm');root.setAttribute('height',g.height+'mm');root.setAttribute('viewBox',[g.box[0],g.box[1],g.box[2]/2,g.box[3]].join(' '));root.setAttribute('overflow','hidden');return {svg:new XMLSerializer().serializeToString(root),width:g.width/2,height:g.height}}
 return {read,cropHalf};
})();
