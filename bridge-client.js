/* Browser transport for the private Apps Script backend. */
'use strict';
(()=>{
 const endpoint=window.SCRIPTORIUM_BACKEND_URL;
 const protocol='SCRIPTORIUM_RPC_V1';
 const methods=new Set(['getBootstrap','listProjects','saveProject','loadProject','getDailyReadings']);
 const channel=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
 const pending=new Map();
 let iframe=null,peer=null,peerOrigin=null,ready=null;
 function trustedGoogleOrigin(origin){
   try{const u=new URL(origin);return u.protocol==='https:'&&u.origin===origin&&(u.hostname==='script.google.com'||/^[a-z0-9-]+-script\.googleusercontent\.com$/.test(u.hostname)||u.hostname==='script.googleusercontent.com');}catch(_){return false;}
 }
 function inFrame(source){
   try{let w=source;for(let i=0;w&&i<5;i++){if(w===iframe?.contentWindow)return true;if(w===window||w.parent===w)return false;w=w.parent;}}catch(_){}return false;
 }
 const listener=e=>{
   if(!trustedGoogleOrigin(e.origin)||!inFrame(e.source))return;
   const m=e.data;if(!m||m.protocol!==protocol||m.channel!==channel)return;
   if(m.type==='READY'&&!peer){peer=e.source;peerOrigin=e.origin;ready?.resolve();return;}
   if(e.source!==peer||e.origin!==peerOrigin||m.type!=='RESULT')return;
   const op=pending.get(m.id);if(!op)return;pending.delete(m.id);clearTimeout(op.timer);
   if(m.result?.ok)op.resolve(m.result);
   else op.reject(Object.assign(new Error(m.result?.error?.message||'Falha no servidor.'),{code:m.result?.error?.code}));
 };
 window.addEventListener('message',listener);
 function connect(){
  if(ready)return ready.promise;
  let resolve,reject;const promise=new Promise((yes,no)=>{resolve=yes;reject=no});
  const timer=setTimeout(()=>reject(new Error('Não foi possível conectar ao Drive. Autorize o aplicativo Google e recarregue esta página.')),15000);
  ready={promise,resolve:()=>{clearTimeout(timer);resolve()}};
  try{
   const u=new URL(endpoint);if(u.protocol!=='https:'||u.hostname!=='script.google.com'||!/^\/macros\/s\/[A-Za-z0-9_-]+\/exec$/.test(u.pathname)||u.search||u.hash)throw Error('Endereço de conexão inválido.');
   u.searchParams.set('bridge','1');u.searchParams.set('origin',location.origin);u.searchParams.set('channel',channel);
   iframe=document.createElement('iframe');iframe.title='Conexão privada com o Drive';iframe.hidden=true;iframe.referrerPolicy='no-referrer';iframe.src=u.href;document.body.append(iframe);
  }catch(e){clearTimeout(timer);reject(e)}
  return promise;
 }
 window.ScriptoriumRPC=async(method,...args)=>{
  if(!methods.has(method))throw new Error('Operação não autorizada.');
  await connect();
  if(!peer||!peerOrigin)throw Error('Conexão privada indisponível.');
  const id=crypto.randomUUID();
  return new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>{pending.delete(id);reject(new Error('Tempo de resposta excedido. Tente novamente.'));},45000);
   pending.set(id,{resolve,reject,timer});
   try{peer.postMessage({protocol,channel,type:'CALL',id,method,args},peerOrigin)}
   catch(e){clearTimeout(timer);pending.delete(id);reject(e)}
  });
 };
})();
