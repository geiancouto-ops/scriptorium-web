/* Scriptorium: local PDF export, preserving the measured logical page boxes.
   Raster at 300 dpi, lossless PNG, no project data sent to a PDF service. */
(function(){
'use strict';
const point=mm=>mm*72/25.4,cssPx=mm=>mm*96/25.4,DPI=300;
// Load the pinned libraries only after the user requests a PDF.
const libraries=[{"file":"html-to-image-1.11.13.js?v=0742-94f31e068f0a","integrity":"sha256-lPMeBo8KJOnJ+DSnk/T9qYMfGnKiG6dLJCewj7YzmHA=","global":"htmlToImage"},{"file":"pdf-lib-1.17.1.js?v=0742-0f9a5cad0794","integrity":"sha256-D5pcrQeUHwgmWGyU4InYm5GMRuXBfPLVo8b2ZuO8aU8=","global":"PDFLib"}];
let loading=null;
function ensureLibraries(){
 if(window.htmlToImage&&window.PDFLib)return Promise.resolve();
 if(loading)return loading;
 loading=Promise.all(libraries.map(({file,integrity,global})=>window[global]?Promise.resolve():new Promise((resolve,reject)=>{
  const script=document.createElement('script');script.src=file;script.integrity=integrity;script.async=true;
  script.onload=()=>{if(window[global])resolve();else{script.remove();reject(Error('Gerador de PDF incompatível.'))}};
  script.onerror=()=>{script.remove();reject(Error('Não foi possível carregar o gerador de PDF. Confira a conexão.'))};
  document.head.append(script);
 }))).catch(error=>{loading=null;throw error});
 return loading;
}

const filename=(title,fold)=>((String(title||'Scriptorium').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]/g,' ').replace(/\s+/g,' ').trim().replace(/[. ]+$/,'').slice(0,120))||'Scriptorium')+' - '+(fold?'dobra':'páginas')+'.pdf';
const validFont=f=>f&&typeof f.data==='string'&&/^data:font\/(ttf|otf);base64,[A-Za-z0-9+/=]+$/.test(f.data);
function fontCss(sheet,project){
 const rules=[];
 for(const styleSheet of document.styleSheets){
  if(!styleSheet.href||!new URL(styleSheet.href).pathname.endsWith('/editorial-print.css'))continue;
  for(const rule of styleSheet.cssRules)if(rule.type===CSSRule.FONT_FACE_RULE)rules.push(rule.cssText);
 }
 for(const [key,property] of [['fontTitle','--se-title-font'],['fontBody','--se-body-font']]){
  const font=project[key],family=sheet.style.getPropertyValue(property).trim();
  if(validFont(font)&&/^ScriptoriumCustom\d+$/.test(family))rules.push('@font-face{font-family:'+family+';src:url('+font.data+');font-style:normal;font-weight:400}');
 }
 return rules.join('\n');
}
async function capture(sheet,project,width,height){
 const host=document.createElement('div');host.className='se-output';host.setAttribute('aria-hidden','true');Object.assign(host.style,{position:'absolute',left:'-20000px',top:'0',width:cssPx(width)+'px',height:cssPx(height)+'px',maxWidth:'none',overflow:'visible',padding:'0',margin:'0',background:'white',pointerEvents:'none'});
 const clone=sheet.cloneNode(true);Object.assign(clone.style,{width:cssPx(width)+'px',height:cssPx(height)+'px',margin:'0',zoom:'1',boxShadow:'none'});host.append(clone);document.body.append(host);
 let canvas;
 try{
  await document.fonts.ready;
  await Promise.all(Array.from(clone.querySelectorAll('img'),img=>img.decode()));
  // The rasterizer embeds local artwork and the fonts read from the existing
  // editorial stylesheet, including the user's uploaded custom fonts.
  canvas=await window.htmlToImage.toCanvas(clone,{width:cssPx(width),height:cssPx(height),canvasWidth:cssPx(width),canvasHeight:cssPx(height),pixelRatio:DPI/96,backgroundColor:'#ffffff',fontEmbedCSS:fontCss(sheet,project),style:{margin:'0',boxShadow:'none',zoom:'1'},cacheBust:false,skipAutoScale:true});
  if(canvas.width<Math.floor(width*DPI/25.4)-1||canvas.height<Math.floor(height*DPI/25.4)-1)throw Error('A página não pôde ser gerada na resolução de impressão.');
  // A missing foreignObject or canvas implementation must not silently create
  // a white file. A real page always contains the running header and footer.
  const c=canvas.getContext('2d',{willReadFrequently:true});const w=canvas.width,h=canvas.height;
  let ink=0;const pixels=c.getImageData(0,0,w,h).data;
  for(let k=0;k<pixels.length;k+=40)if(pixels[k+3]>128&&Math.min(pixels[k],pixels[k+1],pixels[k+2])<190)ink++;
  if(ink<10)throw Error('A captura ficou em branco. Atualize a prévia e tente novamente.');
  const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('Não foi possível converter a página.')),'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
 }finally{if(canvas){canvas.width=1;canvas.height=1}host.remove()}
}
async function build(output,project,fold,onProgress=()=>{},stillCurrent=()=>true){
 await ensureLibraries();
 if(!output?.isConnected)throw Error('Atualize a prévia antes de baixar o PDF.');
 const paper=project.format==='a5'?[148,210]:[210,297],physical=fold?(project.format==='a5'?[297,210]:[420,297]):paper;
 if(fold&&project.format==='a4')throw Error('A dobra não está disponível para A4.');
 const sides=fold?Array.from(output.querySelectorAll(':scope > .se-side')).map(s=>Array.from(s.children)):Array.from(output.querySelectorAll(':scope > .se-sheet')).map(s=>[s]);
 if(!sides.length||sides.some(s=>s.length!==(fold?2:1)))throw Error('A composição não está pronta.');
 const total=sides.flat().filter(s=>s.classList.contains('se-sheet')).length;
 if(total<1||total>500)throw Error('Quantidade de páginas inválida.');
 const doc=await PDFLib.PDFDocument.create();doc.setTitle(String(project.title||'Scriptorium'));doc.setCreator('Scriptorium');doc.setProducer('Scriptorium');
 let done=0;
 for(const side of sides){
  if(!stillCurrent())throw Error('O projeto foi alterado durante a geração. Tente novamente.');
  const page=doc.addPage(physical.map(point));
  for(const [index,sheet] of side.entries()){
   if(sheet.classList.contains('se-blank'))continue;
   if(!sheet.classList.contains('se-sheet'))throw Error('Página inválida na composição.');
   onProgress(done+1,total);
   // Yield a frame so progress is visible on mobile.
   await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
   const data=await capture(sheet,project,paper[0],paper[1]);
   const image=await doc.embedPng(data);
   const x=fold?physical[0]/2*index+(physical[0]/2-paper[0])/2:0;
   page.drawImage(image,{x:point(x),y:0,width:point(paper[0]),height:point(paper[1])});
   // Encode immediately so the large per-page pixel arrays can be released.
   await image.embed();done++;
  }
 }
 if(!stillCurrent())throw Error('O projeto foi alterado durante a geração. Tente novamente.');
 const bytes=await doc.save();
 return new Blob([bytes],{type:'application/pdf'});
}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
}
window.ScriptoriumPDF=Object.freeze({build,download,filename});
})();
