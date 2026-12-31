/* Portable password-protected drafts. Passphrase and derived key never leave
 * this JS realm, and are never stored in browser storage or sent to RPC. */
'use strict';
(function(root,factory){const api=factory(root);if(typeof module==='object'&&module.exports)module.exports=api;else root.ScriptoriumProtectedBackup=api})(globalThis,root=>{
 const ITERATIONS=600000,MAX_BYTES=64*1024*1024,encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
 const kinds=new Set(['booklet-drafts','certificate-draft']);
 const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s)};
 const bytes=(str,max)=>{if(typeof str!=='string'||str.length>Math.ceil(max/3)*4||!(/^[A-Za-z0-9+/]*={0,2}$/u.test(str))||str.length%4)throw Error('Backup protegido inválido.');return Uint8Array.from(atob(str),c=>c.charCodeAt(0))};
 const validPrincipal=s=>typeof s==='string'&&/^[0-9a-f]{64}$/u.test(s);
 const validate=(kind,principal)=>{if(!kinds.has(kind)||!validPrincipal(principal))throw Error('Conta ou tipo de backup inválido.')};
 const passwordCheck=p=>{if(typeof p!=='string'||p.length<14||p.length>1024)throw Error('Use uma frase de recuperação com pelo menos 14 caracteres. Prefira várias palavras aleatórias.')};
 async function derive(passphrase,salt){
  passwordCheck(passphrase);if(!(salt instanceof Uint8Array)||salt.length!==16)throw Error('Backup protegido inválido.');
  const secret=encoder.encode(passphrase);
  try{
   const material=await root.crypto.subtle.importKey('raw',secret,'PBKDF2',false,['deriveKey']);
   return await root.crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:ITERATIONS},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }finally{secret.fill(0)}
 }
 async function createSession(passphrase){const salt=root.crypto.getRandomValues(new Uint8Array(16));return {salt,key:await derive(passphrase,salt)}}
 const auth=(kind,principal)=>encoder.encode('Scriptorium protected backup|1|'+kind+'|'+principal+'|PBKDF2-SHA256|'+ITERATIONS);
 async function seal(kind,principal,payload,session){
  validate(kind,principal);const clear=encoder.encode(JSON.stringify(payload));
  if(clear.length>MAX_BYTES)throw Error('Backup muito grande. Exporte os projetos em grupos menores.');
  const iv=root.crypto.getRandomValues(new Uint8Array(12));
  try{
   const encrypted=await root.crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:auth(kind,principal),tagLength:128},session.key,clear);
   return {format:'scriptorium-protected-backup',version:1,kind,principal,kdf:'PBKDF2-SHA256',iterations:ITERATIONS,salt:b64(session.salt),iv:b64(iv),ciphertext:b64(new Uint8Array(encrypted))};
  }finally{clear.fill(0)}
 }
 function inspect(envelope,kind,principal){
  validate(kind,principal);
  if(!envelope||envelope.format!=='scriptorium-protected-backup'||envelope.version!==1||envelope.kind!==kind||envelope.principal!==principal||envelope.kdf!=='PBKDF2-SHA256'||envelope.iterations!==ITERATIONS)throw Error('Backup incompatível com esta conta ou categoria.');
  const salt=bytes(envelope.salt,16),iv=bytes(envelope.iv,12),ciphertext=bytes(envelope.ciphertext,MAX_BYTES+16);
  if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw Error('Backup protegido inválido.');
  return {salt,iv,ciphertext}
 }
 async function unlock(envelope,kind,principal,passphrase){
  const {salt,iv,ciphertext}=inspect(envelope,kind,principal);const key=await derive(passphrase,salt);let clear;
  try{clear=new Uint8Array(await root.crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:auth(kind,principal),tagLength:128},key,ciphertext))}
  catch(_){throw Error('Frase incorreta ou backup alterado.')}
  try{return {payload:JSON.parse(decoder.decode(clear)),session:{salt,key}}}finally{clear.fill(0)}
 }
 async function readFile(file){
  if(!file||file.size>Math.ceil((MAX_BYTES+16)/3)*4+2048)throw Error('Arquivo de backup muito grande.');
  try{return JSON.parse(await file.text())}catch(_){throw Error('Arquivo de backup inválido.')}
 }
 function download(envelope,filename){
  const url=URL.createObjectURL(new Blob([JSON.stringify(envelope)],{type:'application/json'})),a=document.createElement('a');
  a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 function ask(title,{confirm=false}={}){
  return new Promise(resolve=>{
   const modal=document.createElement('dialog'),form=document.createElement('form'),head=document.createElement('h3'),note=document.createElement('p'),label=document.createElement('label'),input=document.createElement('input'),repeatLabel=document.createElement('label'),repeat=document.createElement('input'),error=document.createElement('p'),actions=document.createElement('div'),cancel=document.createElement('button'),ok=document.createElement('button');
   modal.className='sc-protected-dialog';head.textContent=title;note.textContent='A frase não é enviada ao servidor. Guarde-a separadamente: sem ela, o backup não pode ser recuperado.';
   label.textContent='Frase de recuperação (mínimo 14 caracteres)';input.type='password';input.required=true;input.minLength=14;input.maxLength=1024;input.autocomplete='off';label.append(input);
   repeatLabel.textContent='Repita a frase';repeat.type='password';repeat.required=confirm;repeat.autocomplete='off';repeat.maxLength=1024;repeatLabel.append(repeat);repeatLabel.hidden=!confirm;
   error.setAttribute('role','alert');error.className='error';cancel.type='button';cancel.textContent='Cancelar';ok.type='submit';ok.textContent='Continuar';ok.className='primary';actions.className='sc-protected-actions';actions.append(cancel,ok);
   form.append(head,note,label,repeatLabel,error,actions);modal.append(form);document.body.append(modal);
   let done=false;function finish(v){if(done)return;done=true;input.value=repeat.value='';modal.close();modal.remove();resolve(v)}
   cancel.onclick=()=>finish(null);modal.addEventListener('cancel',e=>{e.preventDefault();finish(null)});
   form.addEventListener('submit',e=>{e.preventDefault();try{passwordCheck(input.value);if(confirm&&input.value!==repeat.value)throw Error('As frases não coincidem.');finish(input.value)}catch(x){error.textContent=x.message}});
   modal.showModal();input.focus();
  })
 }
 return Object.freeze({ITERATIONS,createSession,seal,unlock,readFile,download,ask,inspect});
});
