/* User administration UI; server rechecks administrator on each request. */
'use strict';
(()=>{
 const $=id=>document.getElementById(id);let active=false,busy=false,epoch=0,editing=null,users=[],dirty=false;
 function make(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
 function message(s,bad=false){$('admin-status').textContent=s;$('admin-status').classList.toggle('admin-error',bad);}
 function state(on){busy=on;$('admin-submit').disabled=on;$('admin-name').disabled=on;$('admin-email').disabled=on||!!editing;$('admin-refresh').disabled=on;$('admin-cancel-edit').disabled=on;for(const b of $('admin-list').querySelectorAll('button'))b.disabled=on;}
 function resetForm(){dirty=false;editing=null;$('admin-name').value='';$('admin-email').value='';$('admin-email').disabled=false;$('admin-form-title').textContent='Cadastrar usuário';$('admin-submit').textContent='Cadastrar';$('admin-cancel-edit').hidden=true;}
 function render(){
  const list=$('admin-list');list.replaceChildren();
  for(const user of users){
   const row=make('article',undefined,'admin-row'),info=make('div',undefined,'admin-person'),name=make('strong',user.name),mail=make('span',user.email,'admin-email'),status=make('span',user.active?'Ativo':'Inativo','admin-badge '+(user.active?'active':'inactive'));
   info.append(name,mail);const meta=make('div',undefined,'admin-meta');meta.append(make('span',user.role==='admin'?'Administrador':'Usuário','admin-role'),status);
   row.append(info,meta);if(user.role!=='admin'){
    const actions=make('div',undefined,'admin-actions'),edit=make('button','Editar nome'),toggle=make('button',user.active?'Desativar':'Reativar');edit.type=toggle.type='button';edit.onclick=()=>{if(busy||!active)return;dirty=false;editing=user.id;$('admin-name').value=user.name;$('admin-email').value=user.email;$('admin-email').disabled=true;$('admin-form-title').textContent='Editar nome';$('admin-submit').textContent='Salvar nome';$('admin-cancel-edit').hidden=false;$('admin-name').focus()};toggle.className=user.active?'admin-danger':'admin-reactivate';toggle.onclick=()=>changeStatus(user);actions.append(edit,toggle);row.append(actions);
   }else{row.append(make('span','Conta protegida','admin-protected'));}
   list.append(row);
  }
  $('admin-count').textContent=users.length+' conta(s) · '+users.filter(x=>x.active).length+' ativa(s)';
 }
 async function refresh(){
  const stamp=epoch;if(!active)return;
  const result=await window.ScriptoriumLogin.rpc('adminListUsers');
  if(stamp!==epoch||!active)return;users=result.users;render();
 }
 async function open(){
  if(busy||!active||window.StudioPages.isOpen('admin'))return;window.StudioPages.open('admin');epoch++;const stamp=epoch;resetForm();message('Carregando usuários…');state(true);
  try{await refresh();if(stamp===epoch)message('')}catch(e){if(stamp===epoch)message(e.message,true)}finally{if(stamp===epoch)state(false)}
 }
 async function save(e){
  e.preventDefault();if(busy||!active)return;const stamp=epoch;state(true);message(editing?'Salvando nome…':'Cadastrando usuário…');
  try{
   const name=$('admin-name').value.trim(),email=$('admin-email').value.trim();
   const edit=!!editing,result=edit?await window.ScriptoriumLogin.rpc('adminRenameUser',editing,name):await window.ScriptoriumLogin.rpc('adminCreateUser',{name,email});
   if(stamp!==epoch||!active)return;
   if(result.user){users=users.filter(u=>u.id!==result.user.id).concat(result.user).sort((a,b)=>a.role==='admin'?-1:b.role==='admin'?1:a.name.localeCompare(b.name)||a.email.localeCompare(b.email));render()}else await refresh();
   resetForm();
   if(edit)message('Nome atualizado.');
   else if(result.welcomeEmail==='sent')message('Usuário cadastrado. E-mail de boas-vindas enviado.');
   else message('Usuário cadastrado e acesso habilitado. Não foi possível confirmar o envio das boas-vindas; ele já pode solicitar o código.',true);
  }catch(e){if(stamp===epoch)message(e.message,true)}finally{if(stamp===epoch)state(false)}
 }
 async function changeStatus(user){
  if(busy||!active)return;
  if(user.active&&!window.confirm('Desativar '+user.name+'? O acesso será bloqueado e os projetos serão preservados.'))return;
  const stamp=epoch;state(true);message('Atualizando acesso…');
  try{await window.ScriptoriumLogin.rpc('adminSetActive',user.id,!user.active);if(stamp!==epoch||!active)return;await refresh();if(editing===user.id)resetForm();message(user.active?'Acesso desativado. Os arquivos foram preservados.':'Acesso reativado.')}
  catch(e){if(stamp===epoch)message(e.message,true)}finally{if(stamp===epoch)state(false)}
 }
 function clear(){epoch++;resetForm();message('');users=[];$('admin-list').replaceChildren()}
 function close(){if(!busy)window.StudioPages?.close('admin')}
 window.ScriptoriumAdmin=Object.freeze({
  setup(user){active=user?.role==='admin';$('admin-users').hidden=!active;if(!active){window.StudioPages?.close('admin',{force:true});clear()}},
  lock(){active=false;busy=false;epoch++;window.StudioPages?.close('admin',{force:true});if($('admin-users'))$('admin-users').hidden=true;if($('admin-list'))$('admin-list').replaceChildren();users=[];dirty=false;},canLeave:()=>{if(busy){message('Aguarde a operação em andamento.');return false}return !dirty||confirm('Descartar o cadastro ou alteração de nome não salvo?')},onLeave:clear,isDirty:()=>dirty
 });
 document.addEventListener('DOMContentLoaded',()=>{
  $('admin-users').onclick=open;$('admin-close').onclick=close;$('admin-form').onsubmit=save;$('admin-cancel-edit').onclick=()=>{resetForm();message('')};
  $('admin-refresh').onclick=async()=>{if(busy||!active)return;const stamp=epoch;state(true);try{await refresh();message('Lista atualizada.')}catch(e){message(e.message,true)}finally{if(stamp===epoch)state(false)}};
  for(const id of ['admin-name','admin-email'])$(id).addEventListener('input',()=>{dirty=true});
 },{once:true});
})();
