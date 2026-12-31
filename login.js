/* In-memory application session. Tokens never enter URLs, storage, HTML, or logs. */
'use strict';
(()=>{
 let token=null,challenge=null,email='',waitUntil=0,interval=null,busy=false,enter,canLeave,clearDraft;
 const el=id=>document.getElementById(id);
 const msg=(s,error=false)=>{el('otp-status').textContent=s;el('otp-status').classList.toggle('otp-error',error)};
 const raw=(action,args)=>window.ScriptoriumRPC('scriptoriumRpc',action,args);
 function viewLogin(){window.ScriptoriumAdmin?.lock();window.ScriptoriumSongs?.lock();
  document.querySelector('header.app-header').hidden=true;el('otp-panel').hidden=false;el('workspace').hidden=true;el('logout').hidden=true;el('save').hidden=true;el('download').hidden=true;
  el('save-status').textContent='Acesso privado';
 }
 function viewApp(){
  document.querySelector('header.app-header').hidden=false;el('otp-panel').hidden=true;el('workspace').hidden=false;el('logout').hidden=false;el('save').hidden=false;el('download').hidden=false;
 }
 function tick(){
  const rem=Math.max(0,Math.ceil((waitUntil-Date.now())/1000));const b=el('otp-resend');b.disabled=busy||rem>0;b.textContent=rem>0?'Reenviar em '+rem+'s':'Reenviar código';
 }
 function state(on){busy=on;el('otp-submit').disabled=on;el('otp-email').disabled=on||!!challenge;el('otp-code').disabled=on;el('otp-change').disabled=on;tick()}
 async function request(){
  if(busy)return;
  const value=challenge?email:el('otp-email').value.trim();
  if(!value||!el('otp-email').checkValidity()){el('otp-email').reportValidity();return;}
  state(true);msg('Enviando código…');
  try{
   const r=await raw('requestCode',[value]);email=value;challenge=r.challenge;waitUntil=Date.now()+r.resendIn*1000;
   el('otp-code-group').hidden=false;el('otp-code').required=true;el('otp-submit').textContent='Entrar';el('otp-actions').hidden=false;
   msg('Código enviado ao e-mail informado. Confira também a caixa de spam.');el('otp-code').value='';el('otp-code').focus();
  }catch(e){msg(e.code==='FORBIDDEN'?'E-mail não autorizado.':e.message,true)}finally{state(false)}
 }
 async function verify(){
  if(busy)return;
  const value=el('otp-code').value.trim();if(!/^\d{8}$/.test(value)){msg('Informe os oito números do código.',true);return}
  state(true);msg('Validando código…');
  try{
   const result=await raw('verifyCode',[email,challenge,value]);token=result.token;el('otp-code').value='';challenge=null;el('otp-code').required=false;
   await enter();viewApp();msg('');
  }catch(e){if(token){token=null;await clearDraft();resetCode();viewLogin()}msg(e.message,true)}finally{state(false)}
 }
 function resetCode(){
  challenge=null;email='';el('otp-email').disabled=false;el('otp-code').value='';el('otp-code').required=false;el('otp-code-group').hidden=true;el('otp-actions').hidden=true;el('otp-submit').textContent='Enviar código';
 }
 function expire(){
  token=null;clearDraft();resetCode();viewLogin();msg('Sua sessão expirou. Entre novamente para continuar.',true);
 }
 async function logout(){
  if(busy||!canLeave())return;
  state(true);try{if(token)await raw('logout',[token]);await clearDraft();token=null;location.reload();}
  catch(e){if(e.code==='AUTH_REQUIRED'){await clearDraft();token=null;location.reload();return}msg(e.message,true);el('save-status').textContent='Não foi possível sair. Tente novamente.'}finally{state(false)}
 }
 const actions=new Set(['getBootstrap','listProjects','saveProject','loadProject','getDailyReadings','adminListUsers','adminCreateUser','adminSetActive','adminRenameUser','songList','songGet','songSave','songImport','archiveProject','restoreProject','listArchivedProjects']);
 window.ScriptoriumLogin=Object.freeze({
  start(onEnter,onCanLeave,onClear){enter=onEnter;canLeave=onCanLeave;clearDraft=onClear;viewLogin();el('otp-form').addEventListener('submit',e=>{e.preventDefault();challenge?verify():request()});el('otp-resend').onclick=request;el('otp-change').onclick=()=>{if(!busy){resetCode();msg('');el('otp-email').focus()}};el('logout').onclick=logout;interval=setInterval(tick,1000);tick();},
  async rpc(action,...args){if(!actions.has(action)||!token)throw Object.assign(new Error('Entre para continuar.'),{code:'AUTH_REQUIRED'});try{return await raw(action,[token,...args])}catch(e){if(e.code==='AUTH_REQUIRED')expire();throw e}}
 });
})();
