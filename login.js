/* In-memory application session. Tokens never enter URLs, storage, HTML, or logs. */
'use strict';
(()=>{
 let token=null,challenge=null,email='',waitUntil=0,interval=null,busy=false,enter,canLeave,clearDraft;const cooldowns=new Map();let rateNotice=false;
 const el=id=>document.getElementById(id);
 let connectionPhase='connecting',operationPhase='';
 function presentation(){const p=el('otp-panel'),c=el('otp-connection'),label=el('otp-connection-text');if(!p||!c||!label)return;const phase=operationPhase||connectionPhase;p.dataset.phase=phase;c.dataset.phase=phase;label.textContent=({connecting:'Preparando conexão segura…',ready:'Conexão segura disponível',error:'Conexão indisponível. Tente novamente.',sending:'Solicitando código de acesso…',verifying:'Verificando código…',opening:'Abrindo seu estúdio…'})[phase]||'';el('otp-form').setAttribute('aria-busy',String(busy));}
 window.addEventListener('scriptorium:connection',e=>{if(['connecting','ready','error'].includes(e.detail)){connectionPhase=e.detail;presentation()}});
 const msg=(s,error=false)=>{el('otp-status').textContent=s;el('otp-status').classList.toggle('otp-error',error)};
 const raw=(action,args)=>window.ScriptoriumRPC('scriptoriumRpc',action,args);
 // A única marca animada encaixa na marca final; nenhuma mudança na sessão.
 let splashShown=false,splashTimer=null,splashEnd=null;
 function showSplash(){
  if(splashShown)return;splashShown=true;
  const node=el('otp-splash'),card=document.querySelector('.otp-card');
  if(!node||!card||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const graphic=node.querySelector('.otp-splash-logo svg'),target=card.querySelector('.otp-brand svg'),code=el('otp-svg-code'),label=el('otp-splash-message'),skip=el('otp-splash-skip');
  if(!graphic||!target||!code||!label||!skip)return;
  graphic.querySelectorAll('path').forEach((p,i)=>p.style.setProperty('--intro-order',String(i)));
  const lines=code.dataset.source||'';let finished=false,docking=false,offset=0;
  function finish(focus=false){if(finished)return;finished=true;clearInterval(splashTimer);clearTimeout(splashEnd);window.removeEventListener('resize',onResize);card.classList.remove('otp-brand-docking');card.inert=false;node.hidden=true;node.setAttribute('aria-hidden','true');skip.disabled=true;if(focus&&!el('otp-email').disabled)el('otp-email').focus()}
  function onResize(){if(docking)finish(false)}
  function dock(){
   if(finished||docking)return;docking=true;clearInterval(splashTimer);code.textContent=lines;code.parentElement.scrollTop=code.parentElement.scrollHeight;
   const from=graphic.getBoundingClientRect(),to=target.getBoundingClientRect();
   if(!from.width||!to.width||!from.height||!to.height)return finish();
   const dx=to.left-from.left,dy=to.top-from.top,scale=to.width/from.width;
   graphic.style.transformOrigin='0 0';graphic.style.setProperty('--dock-transform','translate('+dx+'px, '+dy+'px) scale('+scale+')');node.dataset.dock='moving';
   window.addEventListener('resize',onResize,{passive:true});
   requestAnimationFrame(()=>{if(finished)return;node.classList.add('docking');label.textContent='Abrindo o login…';});
   splashEnd=setTimeout(()=>finish(false),1280);
  }
  node.hidden=false;node.removeAttribute('aria-hidden');card.inert=true;card.classList.add('otp-brand-docking');code.textContent='';skip.onclick=()=>finish(true);
  const total=lines.length,started=performance.now();
  const update=()=>{if(finished)return;const elapsed=performance.now()-started;offset=Math.min(total,Math.floor(total*elapsed/2800));code.textContent=lines.slice(0,offset);code.parentElement.scrollTop=code.parentElement.scrollHeight;if(offset===total){clearInterval(splashTimer);label.textContent='Marca revelada.'}};
  splashTimer=setInterval(update,36);update();splashEnd=setTimeout(dock,3120);
 }

 function viewLogin(){window.ScriptoriumAdmin?.lock();window.ScriptoriumSongs?.lock();
  document.querySelector('header.app-header').hidden=true;el('otp-panel').hidden=false;el('workspace').hidden=true;el('logout').hidden=true;el('save').hidden=true;el('download').hidden=true;
  el('save-status').textContent='Acesso privado';showSplash();
 }
 function viewApp(){
  document.querySelector('header.app-header').hidden=false;el('otp-panel').hidden=true;el('workspace').hidden=false;el('logout').hidden=false;el('save').hidden=false;el('download').hidden=false;
 }
 const emailKey=v=>String(v||'').trim().toLowerCase();
 const remaining=()=>Math.max(0,Math.ceil(((cooldowns.get(emailKey(challenge?email:el('otp-email').value))||0)-Date.now())/1000));
 const duration=s=>s>=3600?Math.floor(s/3600)+'h '+String(Math.floor(s%3600/60)).padStart(2,'0')+'m '+String(s%60).padStart(2,'0')+'s':s>=60?Math.floor(s/60)+'m '+String(s%60).padStart(2,'0')+'s':s+'s';
 function setCooldown(value,seconds){if(!Number.isInteger(seconds)||seconds<1||seconds>86400)return;const k=emailKey(value);cooldowns.set(k,Math.max(cooldowns.get(k)||0,Date.now()+seconds*1000));}
 function tick(){
  const rem=remaining(),resend=el('otp-resend'),submit=el('otp-submit');
  resend.disabled=busy||rem>0;resend.textContent=rem>0?'Reenviar em '+duration(rem):'Reenviar código';
  submit.disabled=busy||(!challenge&&rem>0);
  submit.textContent=challenge?'Entrar':rem>0?'Aguarde '+duration(rem):'Enviar código';
  if(!rem&&rateNotice&&!busy){rateNotice=false;msg('Você já pode solicitar um novo código.');}
 }
 function state(on){busy=on;if(!on)operationPhase="";presentation();el('otp-submit').disabled=on;el('otp-email').disabled=on||!!challenge;el('otp-code').disabled=on;el('otp-change').disabled=on;tick()}
 async function request(){
  if(busy||remaining()>0)return;
  const value=challenge?email:el('otp-email').value.trim();
  if(!value||!el('otp-email').checkValidity()){el('otp-email').reportValidity();return;}
  operationPhase='sending';state(true);msg('Enviando código…');
  try{
   const r=await raw('requestCode',[value]);email=value;challenge=r.challenge;waitUntil=Date.now()+r.resendIn*1000;setCooldown(value,r.resendIn);rateNotice=false;
   el('otp-code-group').hidden=false;el('otp-code').required=true;el('otp-submit').textContent='Entrar';el('otp-actions').hidden=false;
   msg('Código enviado ao e-mail informado. Confira também a caixa de spam.');el('otp-code').value='';el('otp-code').focus();
  }catch(e){if(e.code==='RATE_LIMIT'&&Number.isInteger(e.retryAfter)&&e.retryAfter>0){setCooldown(value,e.retryAfter);rateNotice=true;msg('Limite de segurança atingido. Aguarde o tempo indicado no botão.',true)}else msg(e.code==='FORBIDDEN'?'E-mail não autorizado.':e.message,true)}finally{state(false)}
 }
 async function verify(){
  if(busy)return;
  const value=el('otp-code').value.trim();if(!/^\d{8}$/.test(value)){msg('Informe os oito números do código.',true);return}
  operationPhase='verifying';state(true);msg('Validando código…');
  try{
   const result=await raw('verifyCode',[email,challenge,value]);token=result.token;el('otp-code').value='';challenge=null;el('otp-code').required=false;
   operationPhase='opening';presentation();msg('Código validado. Carregando seu estúdio…');await enter();viewApp();msg('');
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
 const actions=new Set(['getBootstrap','listProjects','saveProject','loadProject','getDailyReadings','aiStatus','aiDraft','adminListUsers','adminCreateUser','adminSetActive','adminRenameUser','songList','songGet','songSave','songImport','missalLibraryGet','missalLibrarySave','frameList','frameGet','frameSave','archiveProject','restoreProject','listArchivedProjects','certificateList','certificateArchived','certificateLoad','certificateSave','certificateArchive','certificateRestore']);
 window.ScriptoriumLogin=Object.freeze({
  start(onEnter,onCanLeave,onClear){enter=onEnter;canLeave=onCanLeave;clearDraft=onClear;viewLogin();presentation();el('otp-email').addEventListener('input',()=>{rateNotice=false;msg('');tick()});el('otp-form').addEventListener('submit',e=>{e.preventDefault();challenge?verify():request()});el('otp-resend').onclick=request;el('otp-change').onclick=()=>{if(!busy){resetCode();msg('');el('otp-email').focus()}};el('logout').onclick=logout;interval=setInterval(tick,1000);tick();},
  async rpc(action,...args){if(!actions.has(action)||!token)throw Object.assign(new Error('Entre para continuar.'),{code:'AUTH_REQUIRED'});try{return await raw(action,[token,...args])}catch(e){if(e.code==='AUTH_REQUIRED')expire();throw e}}
 });
})();
