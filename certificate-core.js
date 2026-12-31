'use strict';
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.CertificateCore=api})(typeof globalThis==='object'?globalThis:this,()=>{
 const MAX_CATECHISTS=6,MAX_STUDENTS=500;
 const clone=v=>JSON.parse(JSON.stringify(v));
 const clamp=(v,min,max)=>Math.max(min,Math.min(max,v));
 function position(f){if(![f.x,f.y,f.w,f.h].every(Number.isFinite))throw Error('Posição inválida.');const w=clamp(f.w,.02,1),h=clamp(f.h,.02,1);return {...f,w,h,x:clamp(f.x,w/2,1-w/2),y:clamp(f.y,h/2,1-h/2)}}
 function dateText(value){
   if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Data da celebração inválida.');
   const d=new Date(value+'T00:00:00Z');if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value||d.getUTCFullYear()<1900||d.getUTCFullYear()>2100)throw Error('Data da celebração inválida.');
   return new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(d)
 }
 function name(v,label){if(typeof v!=='string'||!v.trim()||v.trim().length>160||/[\u0000-\u001f\u007f]/.test(v))throw Error(label+' inválido.');return v.trim()}
 function index(items,label){if(!Array.isArray(items))throw Error(label+' inválido.');const m=new Map();for(const row of items){if(typeof row.id!=='string'||!row.id||m.has(row.id))throw Error(label+' duplicado ou inválido.');m.set(row.id,row)}return m}
 function validate(p){
  if(!p||![p.width,p.height].every(v=>Number.isFinite(v)&&v>=20&&v<=1200))throw Error('Tamanho do certificado inválido.');
  if(p.parish!==undefined&&(typeof p.parish!=='string'||p.parish.length>160||/[\u0000-\u001f\u007f]/.test(p.parish)))throw Error('Paróquia inválida.');
  if(p.priestRole!==undefined&&(typeof p.priestRole!=='string'||p.priestRole.length>100||/[\u0000-\u001f\u007f]/.test(p.priestRole)))throw Error('Função do celebrante inválida.');
  const date=dateText(p.date),signers=index(p.signers,'Signatário'),groups=index(p.groups,'Turma');
  for(const s of signers.values()){name(s.name,'Nome do signatário');if(typeof s.svg!=='string')throw Error('Assinatura inválida.')}
  if(p.priest&&!signers.has(p.priest))throw Error('Pároco inválido.');
  let n=0;
  for(const g of groups.values()){
    name(g.name,'Nome da turma');if(!Array.isArray(g.students)||!Array.isArray(g.catechists)||g.catechists.length>MAX_CATECHISTS||new Set(g.catechists).size!==g.catechists.length||g.catechists.some(id=>!signers.has(id)))throw Error('Seleção de catequista inválida.');
    for(const s of g.students)name(s,'Nome do catequizando');n+=g.students.length;
  }
  if(n>MAX_STUDENTS)throw Error('Limite de 500 catequizandos por lote.');
  if(!Array.isArray(p.fields)||p.fields.length>32)throw Error('Campos inválidos.');
  index(p.fields,'Campo');
  for(const f of p.fields){if(!/^(student|date|group|parish|priest-(name|signature|role)|catechist-[1-6]-(name|signature))$/.test(f.key))throw Error('Campo inválido.');position(f)}
  return {date,signers,groups}
 }
 function merge(p,groupId=''){
  const {date,signers,groups}=validate(p);if(groupId&&!groups.has(groupId))throw Error('Turma não encontrada.');
  const rows=[];
  for(const group of groups.values()){
    if(groupId&&groupId!==group.id)continue;
    for(const student of group.students){
      const values={student:student.trim(),date,group:group.name.trim(),parish:typeof p.parish==='string'?p.parish.trim():'','priest-name':signers.get(p.priest)?.name||'','priest-role':p.priestRole||'','priest-signature':signers.get(p.priest)?.svg||''};
      for(let i=1;i<=MAX_CATECHISTS;i++){const s=signers.get(group.catechists[i-1]);values['catechist-'+i+'-name']=s?.name||'';values['catechist-'+i+'-signature']=s?.svg||''}
      rows.push({groupId:group.id,student:student.trim(),values})
    }
  }
  return rows
 }
 function snapshot(p){validate(p);const q=clone(p);q.fields=q.fields.map(position);return q}
 return {position,dateText,merge,snapshot,MAX_CATECHISTS,MAX_STUDENTS}
});
