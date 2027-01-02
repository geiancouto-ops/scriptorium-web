/* Static, owner-approved transport; public login, no credentials stored here. */
'use strict';
(()=>{
 const endpoint=window.SCRIPTORIUM_BACKEND_URL,expectedOrigin=window.SCRIPTORIUM_GAS_ORIGIN;
 const protocol='SCRIPTORIUM_RPC_V1';
 if(self!==top||!/^https:\/\/[a-z0-9-]+-script\.googleusercontent\.com$/.test(expectedOrigin||''))return;
 const channel=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const pending=new Map();let frame=null,peer=null,ready=null,failed=false;
 function inFrame(source){
  let found=false;
  const visit=(w,depth)=>{if(!w||found||depth>5)return;if(w===source){found=true;return;}try{for(let i=0;i<w.length&&i<20;i++)visit(w.frames[i],depth+1)}catch(_){}};
  if(frame)visit(frame.contentWindow,0);return found;
 }
 window.addEventListener('message',e=>{
  if(e.origin!==expectedOrigin||!e.source||!e.data||typeof e.data!=='object')return;
  const m=e.data;if(m.protocol!==protocol||m.channel!==channel)return;
  if(m.type==='READY'&&!peer&&!failed&&inFrame(e.source)){
   peer=e.source;announce("ready");peer.postMessage({protocol,channel,type:'ACK'},expectedOrigin);ready?.resolve();return;
  }
  if(e.source!==peer||m.type!=='RESULT')return;
  const op=pending.get(m.id);if(!op)return;pending.delete(m.id);clearTimeout(op.timer);
  if(m.result?.ok)op.resolve(m.result);
  else op.reject(Object.assign(new Error(m.result?.error?.message||'Falha no servidor.'),{code:m.result?.error?.code,retryAfter:m.result?.error?.code==='RATE_LIMIT'&&Number.isInteger(m.result.error.retryAfter)&&m.result.error.retryAfter>0&&m.result.error.retryAfter<=86400?m.result.error.retryAfter:undefined}));
 });
 const announce=phase=>window.dispatchEvent(new CustomEvent('scriptorium:connection',{detail:phase}));
 function connect(){
  if(peer)return Promise.resolve();
  if(ready&&!failed)return ready.promise;
  if(frame){frame.remove();frame=null;}
  failed=false;announce("connecting");
  let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});
  const timer=setTimeout(()=>{failed=true;announce("error");reject(new Error('Não foi possível conectar ao Scriptorium. Tente novamente.'))},25000);
  ready={promise,resolve:()=>{clearTimeout(timer);resolve()}};
  try{
   const u=new URL(endpoint);if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)||u.search||u.hash)throw Error('Endereço de conexão inválido.');
   u.searchParams.set('bridge','1');u.searchParams.set('origin',location.origin);u.searchParams.set('channel',channel);
   frame=document.createElement('iframe');frame.title='Conexão segura com Scriptorium';frame.style.cssText='position:fixed;width:1px;height:1px;border:0;bottom:0;left:0;opacity:0;pointer-events:none';frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;frame.referrerPolicy='strict-origin-when-cross-origin';if('credentialless' in frame)frame.credentialless=true;frame.src=u.href;document.body.append(frame);
  }catch(e){clearTimeout(timer);failed=true;announce("error");reject(e)}
  return promise;
 }
 window.ScriptoriumRPC=async(method,...args)=>{
  if(method!=='scriptoriumRpc')throw Error('Operação não autorizada.');
  await connect();if(!peer)throw Error('Conexão indisponível.');
  const id=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
   // AI uses a bounded longer wait; ordinary RPC deadlines remain unchanged.
   const ai=args[0]==='aiDraft';
   const timer=setTimeout(()=>{pending.delete(id);reject(ai?Object.assign(new Error('O Gemini atingiu o limite de espera. A tentativa pode ter sido contabilizada; tente novamente mais tarde.'),{code:'AI_WAIT_TIMEOUT'}):new Error('Tempo de resposta excedido. Tente novamente.'));},ai?390000:90000);
   pending.set(id,{resolve,reject,timer});
   try{peer.postMessage({protocol,channel,type:'CALL',id,method,args},expectedOrigin)}
   catch(e){clearTimeout(timer);pending.delete(id);reject(e)}
  });
 };
 document.addEventListener('DOMContentLoaded',()=>{connect().catch(()=>{})},{once:true});
})();
