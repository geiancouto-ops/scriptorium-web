'use strict';
(function(root){
 const EDITION='CNBB-2023-3',LANGUAGE='pt-BR',MAX=500000;
 const clean=(v,max)=>typeof v==='string'&&v.trim()&&v.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(v);
 function create(catalog){
  if(!catalog||catalog.schema!==1||catalog.edition!==EDITION||catalog.language!==LANGUAGE||!Array.isArray(catalog.items)||catalog.items.length!==14)throw Error('Catálogo do Missal inválido.');
  const refs=new Map();
  for(const x of catalog.items){
   if(!x||!clean(x.id,40)||!clean(x.title,160)||!clean(x.category,70)||refs.has(x.id)||x.textAvailable!==false)throw Error('Entrada de catálogo inválida.');
   let reference=null;if(x.reference!==undefined){const u=new URL(x.reference);if(u.protocol!=='https:'||u.hostname!=='hojeediadeliturgia.wordpress.com'||u.username||u.password)throw Error('Referência inválida.');reference=u.href;}refs.set(x.id,Object.freeze({id:x.id,title:x.title,category:x.category,reference}));
  }
  let texts=new Map();
  function importFile(raw,authorized){
   if(authorized!==true)throw Error('Confirme a autorização de uso do arquivo.');
   if(typeof raw!=='string'||raw.length>MAX)throw Error('Arquivo de orações excede o limite.');
   let data;try{data=JSON.parse(raw)}catch{throw Error('Arquivo JSON inválido.')}
   if(!data||data.schema!==1||data.edition!==EDITION||data.language!==LANGUAGE||!Array.isArray(data.items)||data.items.length>14||!data.items.length)throw Error('Use um arquivo da tradução brasileira da 3ª edição (2023).');
   const next=new Map();
   for(const x of data.items){
    if(!x||!refs.has(x.id)||next.has(x.id)||!clean(x.text,30000)||!clean(x.source,320))throw Error('Entrada inválida, ausente ou repetida. Nenhum texto importado.');
    if(x.firstCommunionText!==undefined&&!clean(x.firstCommunionText,30000))throw Error('Variante de Primeira Comunhão inválida.');
    next.set(x.id,Object.freeze({text:x.text,source:x.source,...(x.firstCommunionText?{firstCommunionText:x.firstCommunionText}:{})}));
   }
   texts=next;return texts.size;
  }
  function list(){return Array.from(refs.values(),r=>({...r,textAvailable:texts.has(r.id)}))}
  function get(id){const r=refs.get(id);if(!r)throw Error('Oração inexistente.');return {...r,textAvailable:texts.has(id),...(texts.get(id)||{})}}
  function block(id,kind){const r=get(id);if(!r.textAvailable)throw Error('Importe o texto autorizado antes de inserir.');return {kind:'dialogue',slot:'missal:'+r.id,title:r.title,text:kind==='primeira'&&r.firstCommunionText?r.firstCommunionText:r.text,source:'Missal CNBB 2023 · '+r.source,state:'pending'};}
  return Object.freeze({list,get,block,importFile,clear:()=>{texts.clear()}});
 }
 const api={create,EDITION,LANGUAGE,MAX};if(typeof module==='object'&&module.exports)module.exports=api;else root.ScriptoriumMissalCore=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
