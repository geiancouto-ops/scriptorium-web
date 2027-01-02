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
  let texts=new Map(),prefaces=new Map(),communionRite=null,initialGreetings=new Map(),finalBlessings=new Map(),dismissals=new Map();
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
   const validated=validatePrefaces(data.prefaces),rite=validateCommunionRite(data.communionRite);const greetings=validateInitialGreetings(data.initialGreetings),blessings=validateFinalRows(data.finalBlessings,true),departures=validateFinalRows(data.dismissals,false);finalBlessings=blessings;dismissals=departures;texts=next;prefaces=validated;communionRite=rite;initialGreetings=greetings;return texts.size;
  }
  function list(){return Array.from(refs.values(),r=>({...r,textAvailable:texts.has(r.id)}))}
  function get(id){const r=refs.get(id);if(!r)throw Error('Oração inexistente.');return {...r,textAvailable:texts.has(id),...(texts.get(id)||{})}}
  function block(id,kind){const r=get(id);if(!r.textAvailable)throw Error('Importe o texto autorizado antes de inserir.');return {kind:'dialogue',slot:'missal:'+r.id,title:r.title,text:kind==='primeira'&&r.firstCommunionText?r.firstCommunionText:r.text,source:'Missal CNBB 2023 · '+r.source,state:'pending'};}
  return Object.freeze({list,get,block,importFile,prefaces:()=>Array.from(prefaces.values()),preface:id=>prefaces.get(id)||null,communionRite:()=>communionRite,initialGreetings:()=>Array.from(initialGreetings.entries()),finalBlessings:()=>Array.from(finalBlessings.entries()),dismissals:()=>Array.from(dismissals.entries()),clear:()=>{texts.clear();prefaces.clear();communionRite=null;initialGreetings.clear();finalBlessings.clear();dismissals.clear()}});
 }
 // Use only a selected, authorized, existing repository entry; never generate song text.
function songMatchesSanctus(song){
 const slot=String(song?.slot||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 return /^(santo|sanctus)(?:\s*\(\s*(santo|sanctus)\s*\))?$/.test(slot)&&song.published!==false&&song.authorized!==false;
}
function sanctusAnchor(block){
 if(!block||block.kind!=='dialogue'||!/^missal:[a-z0-9-]+$/.test(block.slot||'')||typeof block.text!=='string')return null;
 const groups=block.text.split(/(\r?\n\s*\r?\n)/);const matches=[];
 for(let i=0;i<groups.length;i+=2){
  if(/^\s*\[ASSEMBLEIA\]\s+Santo\s*[,;.!…]?\s+Santo\s*[,;.!…]?\s+Santo\b/iu.test(groups[i]))matches.push(i);
 }
 if(matches.length!==1)return null;
 const i=matches[0],before=groups.slice(0,i).join('').trimEnd(),after=groups.slice(i+1).join('').trimStart();
 if(!before||!after)return null;
 return {before,after};
}
function sanctusSong(song,id){
 if(!songMatchesSanctus(song)||typeof song.text!=='string'||!song.text.trim()||song.text.length>30000||typeof song.title!=='string'||!song.title.trim()||typeof song.source!=='string'||!song.source.trim())throw Error('Escolha um canto do Santo disponível e autorizado no repertório.');
 return {kind:'song',slot:'missal-santo:'+id,title:song.title,author:song.author||'',text:song.text,source:song.source,state:'pending',...(song.refrain?{refrain:song.refrain}:{})};
}
function splitSanctus(block,song){
 const anchor=sanctusAnchor(block);if(!anchor)throw Error('Não foi possível identificar somente uma aclamação do Santo na oração. O texto original foi preservado.');
 const id=block.slot.slice(7),middle=sanctusSong(song,id);
 return [{...block,slot:block.slot+':antes-santo',text:anchor.before,state:'pending'},middle,{...block,slot:block.slot+':depois-santo',title:'',option:'',author:'',ref:'',text:anchor.after,state:'pending'}];
}
function changeSanctus(blocks,section,song){
 if(!Array.isArray(blocks)||!Number.isInteger(section)||blocks[section]?.kind!=='section')throw Error('Abra uma Liturgia Eucarística.');
 let end=section+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;
 const segment=blocks.slice(section+1,end),existing=segment.map((b,i)=>({b,i:section+1+i})).filter(x=>x.b.kind==='song'&&/^missal-santo:[a-z0-9-]+$/.test(x.b.slot||''));
 if(segment.some(b=>b.kind==='song'&&!/^missal-santo:/.test(b.slot||'')&&songMatchesSanctus({slot:b.slot||b.option})))throw Error('Já existe um canto do Santo nesta seção. Remova a duplicação antes de continuar.');
 if(existing.length>1)throw Error('Mais de um canto do Santo encontrado. Confira a estrutura.');
 const next=blocks.slice();let at;
 if(existing.length===1){
  const x=existing[0];at=x.i;const id=x.b.slot.slice(13);
  if(!id||blocks[at-1]?.slot!=='missal:'+id+':antes-santo'||blocks[at+1]?.slot!=='missal:'+id+':depois-santo')throw Error('O canto está fora da sequência original. Confira a estrutura antes de trocar.');
  next[at]=sanctusSong(song,id);
 }else{
  const original=segment.map((b,i)=>({b,i:section+1+i})).filter(x=>x.b.kind==='dialogue'&&/^missal:[a-z0-9-]+$/.test(x.b.slot||''));
  if(original.length!==1)throw Error('Insira uma única oração eucarística do catálogo primeiro.');
  const x=original[0];at=x.i+1;next.splice(x.i,1,...splitSanctus(x.b,song));
 }
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:at};
}

// Select only alternatives present verbatim in the authorized imported prayer.
// Fail closed if structure is not recognized; never invent a missing text.
function firstCommunionFormula(block,temporal,acclamation,kind='primeira'){
 if(!block||block.kind!=='dialogue'||!/^missal:oe-(i|ii|iii|v)(?::depois-santo)?$/.test(block.slot||''))throw Error('Oração não reconhecida para selecionar fórmulas.');
 const id=block.slot.match(/^missal:(oe-[iv]+)/)[1];let a=block.text.split(/\r?\n\s*\r?\n/);
 function unique(test,name){const found=a.map((g,i)=>test(g)?i:-1).filter(i=>i>=0);if(found.length!==1)throw Error('Não foi possível conferir '+name+' neste texto. Nada foi alterado.');return found[0]}
 const rub=g=>/^\[RUBRICA\]/.test(g||''),pres=g=>/^\[PRESIDENTE\]/.test(g||''),assembly=g=>/^\[ASSEMBLEIA\]/.test(g||'');
 const first=g=>rub(g)&&/Na Missa com Primeira Comunhão Eucarística/i.test(g);
 // For other models select only the ritual intercession explicitly present in the full source.
 if(kind!=='primeira'&&id!=='oe-v'){
  const ritual=['batismo','crisma','matrimonio'].includes(kind)?kind:null;
  const ritualRx={batismo:/Na Missa com Batismo/i,crisma:/Na Missa com Crisma/i,matrimonio:/Na Missa com Matrimônio/i};
  if(id==='oe-i'){
   const general=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+CP Aceitai, ó Pai, com bondade,/i.test(g),'a oblação geral');
   const finish=unique(g=>rub(g)&&/Estendendo as mãos sobre as oferendas, diz:/i.test(g),'o final das oblações próprias');
   const variantsStart=general+3;
   if(!rub(a[general+1])||!pres(a[general+2])||!rub(a[variantsStart])||finish<=variantsStart)throw Error('Oblações específicas não reconhecidas.');
   let chosen=general;
   if(ritual){const q=a.slice(variantsStart,finish).findIndex(g=>rub(g)&&ritualRx[ritual].test(g));if(q<0)throw Error('Fórmula sacramental ausente no arquivo.');chosen=variantsStart+q+1;}
   else if(temporal==='easter'){if(!/Vigília Pascal/i.test(a[variantsStart]))throw Error('Fórmula pascal ausente.');chosen=variantsStart+1;}
   if(!pres(a[chosen])||!rub(a[chosen+1])||!pres(a[chosen+2]))throw Error('Oblação selecionada incompleta.');
   const selected=a.slice(chosen,chosen+3);if(chosen!==general)selected[0]=selected[0].replace(/^\[PRESIDENTE\]\s*/,'[PRESIDENTE] CP ');
   a.splice(general,finish-general,...selected);
  }else if(id==='oe-ii'){
   const start=unique(g=>rub(g)&&/_{3,}\s*Na Missa com Batismo/i.test(g),'o início das intercessões ritualizadas');
   const end=unique(g=>rub(g)&&/^\[RUBRICA\]\s+_{3,}\s*$/.test(g)&&a.indexOf(g)>start,'o final das intercessões ritualizadas');
   if(end<=start||!pres(a[end+1]))throw Error('Intercessões específicas não reconhecidas.');
   let selected=[];if(ritual){const i=a.slice(start,end).findIndex(g=>rub(g)&&ritualRx[ritual].test(g));if(i<0)throw Error('Fórmula sacramental ausente no arquivo.');const j=start+i;if(!pres(a[j+1])||!rub(a[j+2])||!pres(a[j+3])&&!assembly(a[j+3]))throw Error('Intercessão específica incompleta.');selected=a.slice(j+1,j+4);}
   a.splice(start,end-start+1,'[RUBRICA] ______________________________',...selected);
  }else if(id==='oe-iii'){
   const base=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+\*Atendei propício/i.test(g),'a intercessão geral');
   const start=base+3;if(!rub(a[base+1])||!assembly(a[base+2])||!rub(a[start])||!/^\[RUBRICA\]\s+_{3,}\s*$/.test(a[start]))throw Error('Intercessão geral não reconhecida.');
   const end=a.findIndex((g,i)=>i>start&&rub(g)&&/^\[RUBRICA\]\s+_{3,}\s*$/.test(g));if(end<0||!pres(a[end+1]))throw Error('Final das intercessões específicas não reconhecido.');
   let selected=a.slice(base,base+3);selected[0]=selected[0].replace(/^\[PRESIDENTE\]\s+\*/,'[PRESIDENTE] ');
   if(ritual){const q=a.slice(start,end).findIndex(g=>rub(g)&&ritualRx[ritual].test(g));if(q<0)throw Error('Fórmula sacramental ausente no arquivo.');const j=start+q;if(!pres(a[j+1])||!rub(a[j+2])||(!pres(a[j+3])&&!assembly(a[j+3])))throw Error('Intercessão específica incompleta.');selected=a.slice(j+1,j+4);}
   a.splice(base,end-base+1,...selected);
   const funeral=a.findIndex(g=>rub(g)&&/Nas Missas pelos fiéis defuntos/i.test(g));if(funeral>=0){if(!rub(a[funeral-1])||!assembly(a[funeral-2]))throw Error('Final alternativo não reconhecido.');a.splice(funeral-1);}
  }
 }
 const labels=[
 ['sunday',/Domingos/i],['christmas',/Natal do Senhor.*Oitava/i],['epiphany',/Epifania do Senhor/i],
 ['holy-thursday',/Quinta-feira Santa/i],['easter',/Vigília Pascal.*Domingo da Páscoa/i],
 ['ascension',/Ascensão do Senhor/i],['pentecost',/Pentecostes/i]
 ];
 if(id==='oe-i'||id==='oe-ii'){
  if(!['ordinary',...labels.map(x=>x[0])].includes(temporal))throw Error('Escolha a fórmula própria da data, ou confirme que não há fórmula própria.');
  const marker=unique(g=>rub(g)&&(id==='oe-i'?/COMUNICANTES PRÓPRIOS/i.test(g):/Domingos \(exceto quando houver outro texto próprio/i.test(g)),'as fórmulas da data');
  const end=unique(g=>rub(g)&&(id==='oe-i'?/_{3,}\s*O sacerdote, com os braços abertos, continua:/i.test(g):/^\[RUBRICA\]\s+_{3,}\s*$/.test(g)&&a.indexOf(g)>marker),'o final das fórmulas da data');
  if(end<=marker||!pres(a[marker+1]))throw Error('Fórmulas da data não reconhecidas.');
  const choices=new Map();for(let i=marker;i<end;i+=2){
   if(!rub(a[i])||!pres(a[i+1]))throw Error('Alternativa litúrgica não reconhecida.');
   const key=labels.find(([,r])=>r.test(a[i]))?.[0];if(!key||choices.has(key))throw Error('Alternativa da data ambígua.');
   choices.set(key,a[i+1]);
  }
  const mandatory=labels.filter(([k])=>id==='oe-ii'||k!=='holy-thursday').map(([k])=>k);
  if(choices.size!==mandatory.length||mandatory.some(k=>!choices.has(k)))throw Error('A lista de fórmulas do documento difere da versão revisada.');
  if(temporal!=='ordinary'&&!choices.has(temporal))throw Error('A fórmula própria solicitada não está neste arquivo. Confira o Missal.');
  if(id==='oe-i'){
   const base=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+2C Em comunhão com toda a Igreja/i.test(g),'o comunicante geral');
   if(base>=marker||(a[base].match(/\*/g)||[]).length!==1)throw Error('Comunicante geral não reconhecido.');
   if(temporal!=='ordinary'){
    const choice=choices.get(temporal);if(!/\*\s*$/.test(choice))throw Error('Comunicante próprio incompleto.');
    a[base]=choice.replace(/^\[PRESIDENTE\]\s*/,'[PRESIDENTE] 2C ').replace(/\s*\*\s*$/,'')+'\n'+a[base].split('*')[1].trimStart();
   }else a[base]=a[base].replace(/\*\s*/,'');
   a.splice(marker,end-marker+1,a[end].replace(/^\[RUBRICA\]\s+_{3,}\s*/,'[RUBRICA] '));
   const bat=a.findIndex(g=>rub(g)&&/Na Missa com Batismo/i.test(g));
   if(bat>=0){if(!pres(a[bat+1])||!rub(a[bat+2])||!pres(a[bat+3])||!rub(a[bat+4])||!/Infra actionem/i.test(a[bat+4]))throw Error('Alternativa de Batismo não reconhecida.');if(kind==='batismo'){const prev=bat-5;if(prev<0||!pres(a[prev])||!rub(a[prev+1])||!pres(a[prev+2])||!rub(a[prev+3])||!assembly(a[prev+4]))throw Error('Memento do Batismo não reconhecido.');a.splice(prev,9,...a.slice(bat+1,bat+4),a[prev+3],a[prev+4]);}else a.splice(bat,4);}
  }else{
   const base=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+1C Lembrai-vos, ó Pai,/i.test(g)&&g.includes(';*'),'a intercessão geral');
   if(base>=marker)throw Error('Intercessão geral fora da sequência.');
   const suffix=a[base].split(';*');if(suffix.length!==2)throw Error('Intercessão geral ambígua.');
   if(temporal!=='ordinary'){
    const choice=choices.get(temporal);if(!/;\s*$/.test(choice))throw Error('Intercessão própria incompleta.');
    a[base]=choice.replace(/^\[PRESIDENTE\]\s*/,'[PRESIDENTE] 1C ')+'\n'+suffix[1].trimStart();
   }else a[base]=suffix[0]+';'+suffix[1];
   a.splice(marker,end-marker+1);
  }
 }
 if(id!=='oe-v'){
  if(kind==='primeira'){const f=unique(first,'a fórmula de Primeira Comunhão');if(!pres(a[f+1]))throw Error('Fórmula de Primeira Comunhão incompleta.');a.splice(f,1);}
  const start=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+Mistério da fé!\s*$/i.test(g),'a aclamação');
  if(!['1','2','3'].includes(String(acclamation)))throw Error('Escolha uma única aclamação após a consagração.');
  if(!rub(a[start+1])||!assembly(a[start+2])||!rub(a[start+3])||!/^\[RUBRICA\]\s+Ou:/i.test(a[start+3])||!pres(a[start+4])||!rub(a[start+5])||!assembly(a[start+6])||!rub(a[start+7])||!/^\[RUBRICA\]\s+Ou:/i.test(a[start+7])||!pres(a[start+8])||!rub(a[start+9])||!assembly(a[start+10]))throw Error('As três aclamações não foram reconhecidas. O texto foi preservado.');
  const choice=[start,start+4,start+8][Number(acclamation)-1];a.splice(start,11,...a.slice(choice,choice+3));
 }
 return {...block,text:a.join('\n\n'),state:'pending'};
}

// Classify the selected celebration (metadata only), never the reading text.
function temporalFromCelebration(date,celebration){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!celebration||typeof celebration.title!=='string')return null;
 const instant=new Date(date+'T00:00:00Z');if(!Number.isFinite(+instant)||instant.toISOString().slice(0,10)!==date)return null;
 const n=celebration.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim();
 if(!n)return null;
 // Distinguish a feast from weekdays preceding/following it.
 const relative=/\b(?:apos|depois|antes|seguinte|pos)\b/.test(n);
 const y=instant.getUTCFullYear(),month=instant.getUTCMonth()+1,day=instant.getUTCDate();
 if(!relative&&/(?:^|[·:–-]\s*|\bsolenidade\s+d[aeo]\s+)epifania\s+do\s+senhor\b/.test(n))return 'epiphany';
 if(!relative&&/(?:^|[·:–-]\s*|\bsolenidade\s+d[aeo]\s+)ascensao\s+do\s+senhor\b/.test(n))return 'ascension';
 if(!relative&&/(?:^|[·:–-]\s*|\bdomingo\s+de\s+|\bsolenidade\s+d[aeo]\s+)pentecostes\b/.test(n))return 'pentecost';
 if(/ceia do senhor|missa vespertina da ceia/.test(n))return 'holy-thursday';
 if(/quinta.feira santa|missa crismal|s[áa]bado santo/.test(n)&&!/vigilia pascal/.test(n))return null;
 if(/vigilia pascal/.test(n))return 'easter';
 // Gregorian computus: Easter Sunday through the Second Sunday of Easter.
 const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),em=Math.floor((h+l-7*m+114)/31),ed=(h+l-7*m+114)%31+1;
 const easter=Date.UTC(y,em-1,ed),delta=(+instant-easter)/86400000;
 if(delta>=0&&delta<=7)return 'easter';
 if((month===12&&day>=25)||(month===1&&day===1)||(!relative&&/natal do senhor|vigilia do natal/.test(n)))return 'christmas';
 // A title like weekday of Christmas or after Epiphany is not the solemnity itself.
 if(instant.getUTCDay()===0)return 'sunday';
 return 'ordinary';
}

 // The catalogue transports only text supplied by the authorized administrator.
function validatePrefaces(items=[]){
 if(!Array.isArray(items)||items.length>120)throw Error('Catálogo de prefácios inválido.');
 const next=new Map();
 for(const x of items){
  if(!x||Object.keys(x).some(k=>!['id','title','text','source','context'].includes(k))||!/^pref-[a-z0-9-]{1,55}$/.test(x.id)||next.has(x.id)||!clean(x.title,160)||!clean(x.text,2500)||!clean(x.source,320)||!clean(x.context,120)||/\[(?:RUBRICA|ASSEMBLEIA|PRESIDENTE)\]|[<>]/u.test(x.text))throw Error('Prefácio inválido ou repetido.');
  next.set(x.id,Object.freeze({...x}));
 }
 return next;
}
function applyPreface(block,choice,original){
 if(!block||block.kind!=='dialogue'||!/^missal:oe-(i|ii|iii)(?::antes-santo)?$/.test(block.slot||''))throw Error('Esta oração não permite trocar o prefácio.');
 const id=block.slot.match(/^missal:(oe-[iv]+)/)[1],groups=block.text.split(/\r?\n\s*\r?\n/);
 const starts=groups.map((g,i)=>/^\[PRESIDENTE\]\s+(?:V\.\s*)?O Senhor esteja convosco\.?$/iu.test(g.trim())?i:-1).filter(i=>i>=0);
 if(starts.length!==1)throw Error('Não foi possível identificar o diálogo do prefácio. O texto original foi preservado.');
 const start=starts[0],dialogue=groups.slice(start,start+6),roles=['PRESIDENTE','ASSEMBLEIA','PRESIDENTE','ASSEMBLEIA','PRESIDENTE','ASSEMBLEIA'];
 if(dialogue.length!==6||dialogue.some((g,i)=>!g.startsWith('['+roles[i]+']')))throw Error('Diálogo do prefácio incompleto.');
 const split=block.slot.endsWith(':antes-santo'),anchors=groups.map((g,i)=>/^\[ASSEMBLEIA\]\s+Santo\s*[,;.!…]?\s+Santo\s*[,;.!…]?\s+Santo\b/iu.test(g)?i:-1).filter(i=>i>=0);
 if((split&&anchors.length)||(!split&&anchors.length!==1)||(!split&&anchors[0]<start+6))throw Error('Não foi possível identificar um único Santo.');
 const end=split?groups.length:anchors[0];
 // Never overwrite arbitrary blocks or raw content, only the recognized preface region.
 if(groups.slice(start+6,end).some(g=>!/^\[(?:PRESIDENTE|RUBRICA)\]\s+/u.test(g)))throw Error('Há conteúdo diferente no espaço do prefácio. Confira manualmente.');
 let replacement;
 if(choice==='own'){
  if(id!=='oe-ii'||!original)throw Error('Prefácio próprio não disponível nesta oração.');
  const src=original.text.split(/\r?\n\s*\r?\n/),a=src.findIndex(g=>/^\[PRESIDENTE\]\s+(?:V\.\s*)?O Senhor esteja convosco\.?$/iu.test(g.trim())),z=src.findIndex(g=>/^\[ASSEMBLEIA\]\s+Santo\s*[,;.!…]?\s+Santo\s*[,;.!…]?\s+Santo\b/iu.test(g));
  if(a<0||z<=a+6||src.slice(a+6,z).some(g=>!/^\[(?:PRESIDENTE|RUBRICA)\]\s+/u.test(g)))throw Error('Prefácio próprio não reconhecido.');
  replacement=src.slice(a+6,z);
 }else{if(!choice||typeof choice.text!=='string')throw Error('Escolha um prefácio disponível e confirme a celebração.');replacement=['[PRESIDENTE] '+choice.text.trim()];}
 return {...block,text:[...groups.slice(0,start+6),...replacement,...groups.slice(end)].join('\n\n'),state:'pending'};
}

// Render only the date-relevant option in a legacy full-text prayer; the stored source stays intact.
function hasTemporalAlternatives(block){return block?.kind==='dialogue'&&/^missal:oe-(i|ii)(?::depois-santo)?$/.test(block.slot||'')&&typeof block.text==='string'&&/\[RUBRICA\][^\n]*(?:COMUNICANTES PRÓPRIOS|Domingos \(exceto quando houver outro texto próprio|Epifania do Senhor|Natal do Senhor.*Oitava|Quinta-feira Santa|Ascensão do Senhor|Pentecostes|Vigília Pascal.*Domingo da Páscoa)/iu.test(block.text);}
function temporalPreviewBlock(block,temporal){
 if(!hasTemporalAlternatives(block))return block;
 const id=block.slot.match(/^missal:(oe-[iv]+)/)[1];let a=block.text.split(/\r?\n\s*\r?\n/);
 function unique(test,name){const found=a.map((g,i)=>test(g)?i:-1).filter(i=>i>=0);if(found.length!==1)throw Error('Não foi possível conferir '+name+' neste texto. O original foi preservado.');return found[0];}
 const rub=g=>/^\[RUBRICA\]/.test(g||''),pres=g=>/^\[PRESIDENTE\]/.test(g||'');
 const labels=[
 ['sunday',/Domingos/i],['christmas',/Natal do Senhor.*Oitava/i],['epiphany',/Epifania do Senhor/i],
 ['holy-thursday',/Quinta-feira Santa/i],['easter',/Vigília Pascal.*Domingo da Páscoa/i],
 ['ascension',/Ascensão do Senhor/i],['pentecost',/Pentecostes/i]
 ];
 if(id==='oe-i'||id==='oe-ii'){
  if(!['ordinary',...labels.map(x=>x[0])].includes(temporal))throw Error('Escolha a fórmula própria da data, ou confirme que não há fórmula própria.');
  const marker=unique(g=>rub(g)&&(id==='oe-i'?/COMUNICANTES PRÓPRIOS/i.test(g):/Domingos \(exceto quando houver outro texto próprio/i.test(g)),'as fórmulas da data');
  const end=id==='oe-i'?unique(g=>rub(g)&&/_{3,}\s*O sacerdote, com os braços abertos, continua:/i.test(g),'o final das fórmulas da data'):a.findIndex((g,i)=>i>marker&&rub(g)&&/^\[RUBRICA\]\s+_{3,}(?:\s*$|\s*Na Missa com Batismo)/i.test(g));
  if(end<=marker||!pres(a[marker+1]))throw Error('Fórmulas da data não reconhecidas.');
  const choices=new Map();for(let i=marker;i<end;i+=2){
   if(!rub(a[i])||!pres(a[i+1]))throw Error('Alternativa litúrgica não reconhecida.');
   const key=labels.find(([,r])=>r.test(a[i]))?.[0];if(!key||choices.has(key))throw Error('Alternativa da data ambígua.');
   choices.set(key,a[i+1]);
  }
  const mandatory=labels.filter(([k])=>id==='oe-ii'||k!=='holy-thursday').map(([k])=>k);
  if(choices.size!==mandatory.length||mandatory.some(k=>!choices.has(k)))throw Error('A lista de fórmulas do documento difere da versão revisada.');
  if(temporal!=='ordinary'&&!choices.has(temporal))throw Error('A fórmula própria solicitada não está neste arquivo. Confira o Missal.');
  if(id==='oe-i'){
   const base=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+2C Em comunhão com toda a Igreja/i.test(g),'o comunicante geral');
   if(base>=marker||(a[base].match(/\*/g)||[]).length!==1)throw Error('Comunicante geral não reconhecido.');
   if(temporal!=='ordinary'){
    const choice=choices.get(temporal);if(!/\*\s*$/.test(choice))throw Error('Comunicante próprio incompleto.');
    a[base]=choice.replace(/^\[PRESIDENTE\]\s*/,'[PRESIDENTE] 2C ').replace(/\s*\*\s*$/,'')+'\n'+a[base].split('*')[1].trimStart();
   }else a[base]=a[base].replace(/\*\s*/,'');
   a.splice(marker,end-marker+1,a[end].replace(/^\[RUBRICA\]\s+_{3,}\s*/,'[RUBRICA] '));
  }else{
   const base=unique(g=>pres(g)&&/^\[PRESIDENTE\]\s+1C Lembrai-vos, ó Pai,/i.test(g)&&g.includes(';*'),'a intercessão geral');
   if(base>=marker)throw Error('Intercessão geral fora da sequência.');
   const suffix=a[base].split(';*');if(suffix.length!==2)throw Error('Intercessão geral ambígua.');
   if(temporal!=='ordinary'){
    const choice=choices.get(temporal);if(!/;\s*$/.test(choice))throw Error('Intercessão própria incompleta.');
    a[base]=choice.replace(/^\[PRESIDENTE\]\s*/,'[PRESIDENTE] 1C ')+'\n'+suffix[1].trimStart();
   }else a[base]=suffix[0]+';'+suffix[1];
   a.splice(marker,end-marker+(/^\[RUBRICA\]\s+_{3,}\s*$/.test(a[end])?1:0));
  }
 }
 return {...block,text:a.join('\n\n')};
}

 // Only the versioned, privately imported ritual may supply spoken text.
const RITE_KEYS=['source','intro','lord','embolism','doxology','peacePrayer','amen','peaceGreeting','peaceResponse','peaceInvitation','lamb','invitation','response'];
function validateCommunionRite(r){
 if(r===undefined)return null;
 if(!r||typeof r!=='object'||Array.isArray(r)||Object.keys(r).length!==RITE_KEYS.length||Object.keys(r).some(k=>!RITE_KEYS.includes(k))||RITE_KEYS.some(k=>!clean(r[k],k==='source'?320:1800)||/[<>\[\]\r\n]/u.test(r[k])))throw Error('Rito da Comunhão inválido. Nenhum texto foi importado.');
 return Object.freeze({...r});
}
const riteNorm=v=>String(v||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const riteSlot='missal:communion:';
function communionSection(blocks){
 const found=blocks.map((b,i)=>b.kind==='section'&&/^rito (?:da|de) comunhao$/.test(riteNorm(b.title))?i:-1).filter(i=>i>=0);
 if(found.length!==1)return -1;return found[0];
}
const riteKinds={lord:['pai nosso'],lamb:['cordeiro','cordeiro de deus','agnus dei'],communion:['comunhao','canto de comunhao'],thanksgiving:['pos comunhao','acao de gracas','canto de acao de gracas']};
function riteSongMatches(song,key){return !!song&&riteKinds[key]?.includes(riteNorm(song.slot||song.option))&&song.published!==false&&song.authorized!==false}
const communionSongSlot=riteSlot+'communion';
function isCommunionSong(b){return b?.kind==='song'&&(b.slot===communionSongSlot||typeof b.slot==='string'&&b.slot.startsWith(communionSongSlot+':'))}
function savedCommunionSongs(blocks){
 const at=communionSection(blocks);if(at<0)return [];
 let end=at+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;
 return blocks.slice(at+1,end).filter(isCommunionSong);
}
function communionSongIdentity(song){return [riteNorm(song?.title),riteNorm(song?.author)].join('|')}
function communionSongId(song){const id=song?.id||String(song?.slot||'').split(':').at(3);return /^[0-9a-f-]{36}$/i.test(id||'')?id:''}
function riteSong(song,key,r){
 if(!riteSongMatches(song,key)||!clean(song.title,160)||!clean(song.text,30000)||!clean(song.source,500))throw Error('Escolha um canto autorizado do momento litúrgico correto.');
 if((key==='lord'||key==='lamb')&&riteNorm(song.text.replace(/^\s*\d+[.\-)]\s*/gm,''))!==riteNorm(r[key]))throw Error('O texto do canto deve corresponder integralmente à oração litúrgica. Use o texto padrão ou confira o repertório.');
 const label={lord:'Pai-Nosso',lamb:'Cordeiro de Deus',communion:'Comunhão',thanksgiving:'Pós-comunhão'}[key];
 return {kind:'song',slot:riteSlot+key+(key==='communion'&&communionSongId(song)?':'+communionSongId(song):''),title:song.title,author:song.author||'',option:label,text:song.text,source:song.source,state:'pending',...(song.refrain?{refrain:song.refrain}:{})};
}
function communionFormulary(raw,date,selected){
 if(!raw||raw.data!==date.split('-').reverse().join('/')||!Array.isArray(raw.celebracoes)||!raw.celebracoes.length||raw.celebracoes.length>12)throw Error('A fonte não confirmou a data da celebração.');
 const matches=selected?raw.celebracoes.filter(c=>c.id===selected.id&&c.liturgia===selected.title):raw.celebracoes.length===1?raw.celebracoes:[];
 if(matches.length!==1)throw Error('Selecione a celebração correta na aba Liturgia antes de consultar as orações.');
 const c=matches[0],source='API Liturgia Diária V3 (independente) · '+c.liturgia+' · '+date+' · conferir CNBB';
 const prayer=c.oracoes?.comunhao,antiphon=c.antifonas?.comunhao;
 if(!clean(c.liturgia,250)||!clean(prayer,2500)||/[<>\[\]]/.test(prayer)||!clean(antiphon,1600)||/[<>\[\]]/.test(antiphon))throw Error('A fonte não retornou as orações próprias completas; confira no Missal.');
 return {date,source,prayer:prayer.trim(),antiphon:antiphon.trim()};
}
function composeCommunion(blocks,rite,opts={}){
 const r=validateCommunionRite(rite);if(!r)throw Error('Conecte a biblioteca comum com o Rito da Comunhão.');
 const at=communionSection(blocks);if(at<0)throw Error('O projeto precisa ter uma única seção Rito da Comunhão.');
 const date=opts.date;if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw Error('Informe a data da celebração.');
 let end=at+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;
 const old=blocks.slice(at+1,end),managed=b=>typeof b.slot==='string'&&b.slot.startsWith(riteSlot);
 if(old.some(b=>!managed(b)&&b.text.trim()))throw Error('Já há conteúdo manual nesta seção. Preserve-o ou mova-o antes de inserir o rito automático.');
 if(old.some(managed)&&!opts.replace)throw Error('O rito já foi inserido. Confirme a atualização para substituir somente os blocos deste rito.');
 const source='Rito da Comunhão · '+r.source,body=(key,rows,title='')=>({kind:'dialogue',slot:riteSlot+key,title,text:rows.map(([role,value])=>'['+role+'] '+value).join('\n\n'),source,state:'pending'});
 const P='PRESIDENTE',A='ASSEMBLEIA',s=opts.songs||{}, next=[];
 next.push(body('intro',[[P,r.intro]],'Rito da Comunhão'));
 next.push(s.lord?riteSong(s.lord,'lord',r):body('lord',[[A,r.lord]]));
 next.push(body('peace',[[P,r.embolism],[A,r.doxology],[P,r.peacePrayer],[A,r.amen],[P,r.peaceGreeting],[A,r.peaceResponse],...(opts.peace?[[P,r.peaceInvitation]]:[])]));
 next.push(s.lamb?riteSong(s.lamb,'lamb',r):body('lamb',[[A,r.lamb]]));
 next.push(body('invitation',[[P,r.invitation],[A,r.response]]));
 const retained=key=>old.find(b=>b.slot===riteSlot+key&&b.sourceDate===date&&b.text.trim());
 const form=opts.formulary;
 if(form&&(form.date!==date||!clean(form.prayer,2500)||!clean(form.antiphon,1600)||!clean(form.source,500)||/[<>\[\]]/.test(form.prayer+form.antiphon)))throw Error('Formulário próprio inválido.');
 const antiphon=form?{kind:'text',slot:riteSlot+'communion-antiphon',title:'Antífona de Comunhão',text:form.antiphon,source:form.source,state:'pending',sourceDate:date}:null;
 const proper=form?{...body('post',[[P,form.prayer.replace(/^Oremos[.:]\s*/iu,'').replace(/\s*Amém[.!]?$/iu,'')],[A,r.amen]],'Oração depois da Comunhão'),source:form.source,sourceDate:date}:null;
 if(proper)proper.text='[PRESIDENTE] Oremos.\n\n'+proper.text;
 const selectedSongs=Array.isArray(s.communion)?s.communion:s.communion?[s.communion]:[];
 if(selectedSongs.length>20)throw Error('Selecione até 20 cantos de Comunhão.');
 const seenTitles=new Set(),seenIds=new Set();
 for(const song of selectedSongs){
  const existing=song?.existing, b=existing?(old.includes(existing)&&isCommunionSong(existing)?existing:null):riteSong(song,'communion',r);
  if(!b||!b.text.trim()||!b.source?.trim())throw Error('Canto salvo inválido. Confira a seleção.');
  const id=communionSongId(b)||communionSongId(song),key=communionSongIdentity(b);
  if(seenTitles.has(key)||id&&seenIds.has(id))throw Error('O mesmo canto não pode ser inserido duas vezes.');
  seenTitles.add(key);if(id)seenIds.add(id);next.push(b);
 }
 if(!selectedSongs.length)next.push(antiphon||retained('communion-antiphon')||{kind:'text',slot:riteSlot+'communion-antiphon',title:'Antífona de Comunhão (se não houver canto)',text:'',source:'Formulário litúrgico da celebração · '+date,state:'pending',sourceDate:date});
 if(s.thanksgiving)next.push(riteSong(s.thanksgiving,'thanksgiving',r));
 const post=retained('post');
 next.push(proper||post||{kind:'dialogue',slot:riteSlot+'post',title:'Oração depois da Comunhão',text:'',source:'Formulário litúrgico da celebração · '+date,state:'pending',sourceDate:date});
 const result=blocks.slice();result.splice(at+1,end-at-1,...next);
 if(result.length>300||JSON.stringify(result).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:result,selected:at+1};
}

// An explicit per-booklet choice, persisted as an ordinary rubric in the
// project schema. Source prayer texts are retained; only the printed view changes.
const omissionSlot='liturgy:eucharistic-prayer:omit-booklet';
const omissionNote='A Oração Eucarística é proclamada pelo presidente da celebração.';
const omissionMarker=b=>b?.kind==='rubric'&&b.slot===omissionSlot;
const eucharisticSections=blocks=>blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='liturgia eucaristica'?i:-1).filter(i=>i>=0);
const sectionEnd=(blocks,i)=>{let end=i+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;return end};
function bookletOmissionActive(project){return project?.kind!=='poesia'&&Array.isArray(project?.blocks)&&project.blocks.some(omissionMarker)}
function bookletOmissionAvailable(project){return project?.kind!=='poesia'&&Array.isArray(project?.blocks)&&(bookletOmissionActive(project)||eucharisticSections(project.blocks).length===1)}
function omittedEucharisticText(b){
 if(!b||!['dialogue','text','rubric'].includes(b.kind)||omissionMarker(b))return false;
 if(/^missal:(?:oe|reconciliacao|circunstancias|criancas)-[iv]+(?::(?:antes-santo|depois-santo))?$/.test(b.slot||''))return true;
 if(b.slot)return false;
 return /^(?:oracao eucaristica(?:\s+(?:[ivxlcdm]+|[1-9]\d*|da reconciliacao|para diversas circunstancias|para criancas)(?:\b.*)?)?|prefacio(?:\s+(?:da oracao eucaristica|proprio)(?:\b.*)?)?|continuacao da oracao eucaristica(?:\b.*)?)$/.test(riteNorm(b.title));
}
function setBookletOmission(project,on){
 const blocks=project.blocks.filter(b=>!omissionMarker(b));
 if(!on)return {...project,blocks};
 if(project.kind==='poesia')throw Error('A opção é destinada aos livretos litúrgicos.');
 const l=eucharisticSections(blocks);
 if(l.length!==1)throw Error('Confira o título da seção Liturgia Eucarística.');
 if(blocks.length>=300)throw Error('Limite de 300 blocos. Remova um bloco opcional antes de continuar.');
 blocks.splice(sectionEnd(blocks,l[0]),0,{kind:'rubric',title:'',text:omissionNote,slot:omissionSlot,state:'ready'});
 return {...project,blocks};
}
function bookletOmissionProjection(project){
 if(!bookletOmissionActive(project))return {project,errors:[],warnings:[]};
 const source=project.blocks,l=eucharisticSections(source),errors=[];
 if(l.length!==1)errors.push('Confira o título da seção Liturgia Eucarística.');
 const communion=source.map((b,i)=>b.kind==='section'&&/^rito (?:da|de) comunhao$/.test(riteNorm(b.title))?i:-1).filter(i=>i>=0);
 if(communion.length>1||l.length===1&&communion.length===1&&l[0]>=communion[0])errors.push('Rito da Comunhão deve vir depois da Liturgia Eucarística.');
 const santos=source.map((b,i)=>({b,i})).filter(({b})=>b.kind==='song'&&(/^missal-santo:/.test(b.slot||'')||/^(?:santo|sanctus)$/.test(riteNorm(b.option||b.title))));
 if(santos.length>1)errors.push('Há mais de um Santo no livreto. Confira qual canto deve permanecer.');
 if(l.length===1&&santos.some(({i})=>i<=l[0]||i>=sectionEnd(source,l[0])))errors.push('O Santo deve estar na seção Liturgia Eucarística.');
 if(errors.length)return {project,errors,warnings:[]};
 const blocks=source.filter(b=>!omissionMarker(b)&&!omittedEucharisticText(b)).map(b=>{
  if(b.kind==='song'&&/^missal-santo:/.test(b.slot||'')){
   const x={...b,option:b.option||'Santo'};delete x.slot;return x;
  }
  return b;
 });
 // Keep the marker only in the saved project. Omit an empty section heading
 // if no offertory, Santo or other printable text remains.
 const li=eucharisticSections(blocks)[0];
 if(li!==undefined&&sectionEnd(blocks,li)===li+1)blocks.splice(li,1);
 return {project:{...project,blocks},errors:[],warnings:['Oração Eucarística omitida intencionalmente do livreto; o celebrante a proclamará.']};
}
// A single transactional replacement of the identified prayer, not of the
// Eucharistic Liturgy: preserve offerings, unrelated texts and all other rites.
const managedPrayer=b=>/^missal:(?:oe|reconciliacao|circunstancias|criancas)-[iv]+(?::(?:antes-santo|depois-santo))?$/.test(b?.slot||'');
const managedSanto=b=>b?.kind==='song'&&/^missal-santo:(?:oe|reconciliacao|circunstancias|criancas)-[iv]+$/.test(b.slot||'');
const standaloneSanto=b=>b?.kind==='song'&&songMatchesSanctus({slot:b.slot||b.option||b.title});
function prayerReplacementInfo(project){
 const blocks=project?.blocks||[],sections=eucharisticSections(blocks);
 if(project?.kind==='poesia'||sections.length!==1)return {section:-1,indices:[],santos:[],ids:[]};
 const section=sections[0],end=sectionEnd(blocks,section),indices=[],santos=[],ids=new Set(),manual=[];
 for(const [i,b] of blocks.entries()){
  const inside=i>section&&i<end,auto=managedPrayer(b)||managedSanto(b),manualPrayer=inside&&!auto&&omittedEucharisticText(b),standalone=inside&&!auto&&standaloneSanto(b);
  if(auto||manualPrayer||standalone){
   indices.push(i);if(manualPrayer||standalone)manual.push(i);
   if(managedSanto(b)||standalone)santos.push(b);
   const id=/^(?:missal:|missal-santo:)((?:oe|reconciliacao|circunstancias|criancas)-[iv]+)/.exec(b.slot||'')?.[1];if(id)ids.add(id);
  }
 }
 return {section,indices,santos,ids:[...ids],manual,omitted:bookletOmissionActive(project)};
}
function existingSanctusSong(project){
 const songs=prayerReplacementInfo(project).santos;
 if(songs.length!==1||!songs[0].text?.trim()||!songs[0].source?.trim())return null;
 const x=songs[0];return {slot:'Santo',title:x.title,author:x.author||'',text:x.text,source:x.source,...(x.refrain?{refrain:x.refrain}:{})};
}
function replaceEucharisticPrayer(project,block,song){
 const info=prayerReplacementInfo(project);
 if(info.section<0)throw Error('Confira o título da seção Liturgia Eucarística.');
 if(!block||block.kind!=='dialogue'||!/^missal:(?:oe|reconciliacao|circunstancias|criancas)-[iv]+$/.test(block.slot||'')||!block.text?.trim()||!block.source?.trim())throw Error('Selecione a oração integral e autorizada da biblioteca.');
 const newBlocks=song?splitSanctus(block,song):[{...block,state:'pending'}];
 const removed=new Set(info.indices),next=project.blocks.filter((b,i)=>!removed.has(i)&&!omissionMarker(b));
 const liturgy=eucharisticSections(next)[0],at=sectionEnd(next,liturgy);
 next.splice(at,0,...newBlocks);
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 const check=eucharisticSequence(next);
 if(check.errors.length||check.changed)throw Error(check.errors.join(' ')||'Confira a sequência da Liturgia Eucarística e do Rito da Comunhão.');
 return {blocks:next,selected:at,replaced:info.indices.length};
}
function eucharisticSequence(blocks){
 const fail=s=>({blocks,changed:false,errors:[s]}),ok=(next=blocks)=>({blocks:next,changed:next!==blocks,errors:[]});
 const type=b=>{const q=/^missal:((?:oe|reconciliacao|circunstancias|criancas)-[iv]+)(?::(antes-santo|depois-santo))?$/.exec(b?.slot||'');if(q&&b.kind==='dialogue')return {id:q[1],part:q[2]||'whole'};const s=/^missal-santo:((?:oe|reconciliacao|circunstancias|criancas)-[iv]+)$/.exec(b?.slot||'');return s&&b.kind==='song'?{id:s[1],part:'santo'}:null};
 const prayers=blocks.map((b,i)=>({b,i,t:type(b)})).filter(x=>x.t);
 const rites=blocks.map((b,i)=>({b,i})).filter(x=>typeof x.b.slot==='string'&&x.b.slot.startsWith('missal:communion:'));
 if(!prayers.length&&!rites.length)return ok();
 const l=blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='liturgia eucaristica'?i:-1).filter(i=>i>=0);
 const c=blocks.map((b,i)=>b.kind==='section'&&/^rito (?:da|de) comunhao$/.test(riteNorm(b.title))?i:-1).filter(i=>i>=0);
 if(prayers.length&&l.length!==1||c.length>1||rites.length&&c.length!==1)return fail('Confira os títulos das seções Liturgia Eucarística e Rito da Comunhão.');
 if(l.length===1&&c.length===1&&l[0]>=c[0])return fail('Rito da Comunhão deve vir depois da Liturgia Eucarística.');
 const endOf=i=>{let j=i+1;while(j<blocks.length&&blocks[j].kind!=='section')j++;return j};
 if(rites.length&&rites.some(x=>x.i<=c[0]||x.i>=endOf(c[0])))return fail('Há partes do Rito da Comunhão fora da seção correspondente.');
 if(!prayers.length)return ok();
 const inside=x=>x.i>l[0]&&x.i<endOf(l[0]);
 if(prayers.length===1&&prayers[0].t.part==='whole'&&inside(prayers[0])&&prayers[0].b.text?.trim())return ok();
 const ids=new Set(prayers.map(x=>x.t.id)),before=prayers.find(x=>x.t.part==='antes-santo'),song=prayers.find(x=>x.t.part==='santo'),after=prayers.find(x=>x.t.part==='depois-santo');
 if(prayers.length!==3||ids.size!==1||!before||!song||!after||prayers.some(x=>!x.b.text?.trim()))return fail('Oração Eucarística incompleta ou duplicada. Confira e reinsira a oração inteira da biblioteca antes de imprimir.');
 if(!inside(before)||!inside(song)||song.i!==before.i+1)return fail('Prefácio e Santo estão fora da sequência. Confira a Liturgia Eucarística.');
 if(after.i===song.i+1)return ok();
 // The one unambiguous repair: move the existing continuation, not its text.
 const next=blocks.slice();next.splice(after.i,1);next.splice(next.indexOf(song.b)+1,0,after.b);
 return ok(next);
}

// Restore exactly a missing/empty continuation from the selected authorized
// prayer while retaining the existing preface, Santo, and unrelated blocks.
function restoreMissingSanctusContinuation(blocks,block){
 const id=/^missal:((?:oe|reconciliacao|circunstancias|criancas)-[iv]+)$/.exec(block?.slot||'')?.[1];
 if(!id)return null;
 const managed=blocks.filter(b=>/^missal:(?:oe|reconciliacao|circunstancias|criancas)-[iv]+(?::(?:antes-santo|depois-santo))?$/.test(b.slot||'')||/^missal-santo:/.test(b.slot||''));
 const before=managed.filter(b=>b.slot==='missal:'+id+':antes-santo'&&b.kind==='dialogue'&&b.text?.trim());
 const songs=managed.filter(b=>b.slot==='missal-santo:'+id&&b.kind==='song'&&b.text?.trim());
 const after=managed.filter(b=>b.slot==='missal:'+id+':depois-santo'&&b.kind==='dialogue');
 if(before.length!==1||songs.length!==1||after.length>1||after.some(b=>b.text?.trim())||managed.length!==2+after.length)return null;
 const anchor=sanctusAnchor(block);if(!anchor)return null;
 const next=blocks.filter(b=>!after.includes(b)),at=next.indexOf(songs[0])+1;
 if(next[at-2]!==before[0])return null;
 const recovered={...block,slot:block.slot+':depois-santo',title:'',option:'',author:'',ref:'',text:anchor.after,state:'pending'};
 next.splice(at,0,recovered);
 const check=eucharisticSequence(next);if(check.errors.length||check.changed||next.length>300||JSON.stringify(next).length>750000)return null;
 return {blocks:next,selected:at};
}

// Texto integral fornecido diretamente por Geian; revisão do celebrante continua necessária.
const baptismPromisesText=[
'PR.: Para viver na liberdade dos filhos de Deus vocês renunciam ao pecado?',
'Catequizandos: RENUNCIO!',
'PR.: Para viver como irmãos, vocês renunciam a tudo o que causa desunião?',
'Catequizandos: RENUNCIO!',
'PR.: Para seguir Jesus Cristo, vocês renunciam ao demônio, autor e princípio do pecado, e a todas as suas obras e seduções?',
'Catequizandos: RENUNCIO!',
'PR.: Vocês creem em Deus Pai todo-poderoso, criador do céu e da terra?',
'Todos: CREIO!',
'PR.: Vocês creem em Jesus Cristo, seu único Filho, nosso Senhor, que foi concebido pelo poder do Espírito Santo, nasceu da Virgem Maria, padeceu e foi sepultado, ressuscitou dos mortos e subiu aos céus?',
'Todos: CREIO!',
'PR.: Vocês creem no Espírito Santo, na santa Igreja Católica, na comunhão dos santos, na remissão dos pecados, na ressurreição dos mortos e na vida eterna?',
'Todos: CREIO!',
'PR.: Esta é a nossa fé, que da Igreja recebemos e sinceramente professamos, razão de nossa alegria em Cristo, Nosso Senhor.',
'Todos: Demos Graças a Deus.'
].join('\n\n');
function ensureBaptismPromises(project){
 const no={project,changed:false};if(project?.kind!=='primeira'||!Array.isArray(project.blocks))return no;
 const sections=project.blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='renovacao das promessas batismais'?i:-1).filter(i=>i>=0);
 if(sections.length!==1)return no;
 const at=sections[0];let end=at+1;while(end<project.blocks.length&&project.blocks[end].kind!=='section')end++;
 const segment=project.blocks.slice(at+1,end);
 if(segment.some(b=>b.slot==='liturgy:baptism-promises'||(['dialogue','text','rubric'].includes(b.kind)&&b.text?.trim())))return no;
 const empty=segment.findIndex(b=>['text','dialogue'].includes(b.kind)&&!b.text?.trim()&&riteNorm(b.title)==='renovacao das promessas batismais');
 if(empty<0&&project.blocks.length>=300)return no;
 const blocks=project.blocks.slice(),block={kind:'dialogue',title:'Renovação das promessas batismais',slot:'liturgy:baptism-promises',text:baptismPromisesText,source:'Texto fornecido pelo administrador · conferir com o celebrante',state:'pending'};
 blocks.splice(empty<0?at+1:at+1+empty,empty<0?0:1,block);
 if(JSON.stringify(blocks).length>750000)return no;
 return {project:{...project,blocks,reviewed:false},changed:true};
}

const GREETING_CATALOG=Object.freeze([
 {id:'a',label:'A · Graça de Cristo, amor do Pai e comunhão do Espírito',ref:'2Cor 13,13'},
 {id:'b',label:'B · Graça e paz do Pai e de Jesus Cristo',ref:'1Cor 1,3'},
 {id:'c',label:'C · Amor de Deus e constância de Cristo',ref:'2Ts 3,5'},
 {id:'d',label:'D · Deus da esperança',ref:'Rm 15,13'},
 {id:'e',label:'E · Paz e fé aos irmãos',ref:'Ef 6,23'},
 {id:'f',label:'F · Eleição e santificação pelo Espírito',ref:'1Pd 1,1-2'},
 {id:'g',label:'G · Graça e paz do Deus eterno',ref:'Ap 1,8'},
 {id:'h',label:'H · Saudação breve',ref:''},
 {id:'bishop',label:'Saudação própria do bispo',ref:''}
].map(Object.freeze));
const GREETING_IDS=new Set(GREETING_CATALOG.map(x=>x.id));
function validateInitialGreetings(value){
 const rows=value===undefined?[]:value;if(!Array.isArray(rows)||rows.length>GREETING_CATALOG.length)throw Error('Catálogo de saudações inválido.');
 const result=new Map();
 for(const row of rows){if(!row||Object.keys(row).some(k=>!['id','text','source'].includes(k))||!GREETING_IDS.has(row.id)||result.has(row.id)||!clean(row.text,600)||!clean(row.source,320)||/[<>\[\]\r\n]/u.test(row.text)||/[<>\[\]\r\n]/u.test(row.source))throw Error('Texto de saudação inválido ou repetido: confira a fórmula.');result.set(row.id,Object.freeze({id:row.id,text:row.text.trim(),source:row.source.trim()}))}
 return result;
}
function initialGreetingSection(blocks){const starts=blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='ritos iniciais'?i:-1).filter(i=>i>=0);if(starts.length!==1)throw Error('Crie uma única seção Ritos Iniciais antes de inserir.');let start=starts[0],end=start+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;return {start,end};}
function insertInitialGreeting(blocks,selected){
 const entry=validateInitialGreetings([selected]).get(selected.id);if(!entry)throw Error('Escolha uma fórmula válida.');
 const {start,end}=initialGreetingSection(blocks),prefix='liturgy:initial-greeting:';
 const managed=blocks.map((b,i)=>b.slot?.startsWith(prefix)?i:-1).filter(i=>i>=0);
 if(managed.length>1||managed.some(i=>i<=start||i>=end))throw Error('Existe uma saudação fora do lugar correto. Confira os blocos.');
 const segment=blocks.slice(start+1,end);
 if(segment.some(b=>!b.slot?.startsWith(prefix)&&['dialogue','text'].includes(b.kind)&&(/\bem nome do pai\b/iu.test(b.text)||(/saudacao inicial|saudacao/.test(riteNorm(b.title))&&b.text?.trim()))))throw Error('Já existe uma saudação manual nesta seção. Confira e remova somente o bloco antigo se desejar substituí-lo.');
 const line=entry.text;
 const response=entry.id==='h'?'Ele está no meio de nós.':'Bendito seja Deus que nos reuniu no amor de Cristo.';
 const block={kind:'dialogue',title:'',slot:prefix+entry.id,text:['PR.: Em nome do Pai † e do Filho e do Espírito Santo.','AS.: Amém!','PR.: '+line,'AS.: '+response].join('\n'),state:'pending',source:('Saudação inicial · '+entry.source).slice(0,500)};
 const keep=segment.filter(b=>!b.slot?.startsWith(prefix)&&!(b.kind==='text'&&!b.text?.trim()&&riteNorm(b.title)==='ritos iniciais'));
 const isEntrance=b=>b.kind==='song'&&/^(?:entrada|abertura|canto de entrada|canto de abertura)$/.test(riteNorm(b.option||''));
 const before=keep.reduce((last,b,i)=>(isEntrance(b)||b.slot===INITIAL_COMMENT_SLOT)?i+1:last,0);
 const next=[...blocks.slice(0,start+1),...keep.slice(0,before),block,...keep.slice(before),...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1+before};
}

function collectFormulary(row,date,selected){
 if(!selected||!clean(selected.id,250)||!clean(selected.title,250)||!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!row||row.id!==selected.id||row.title!==selected.title)throw Error('A coleta não corresponde à celebração selecionada.');
 let text=row.collect;
 if(!clean(text,2500)||/[<>\[\]]/u.test(text)||/^(?:não há|não se (?:diz|faz|reza)|omite-se|sem oração)/iu.test(text.trim()))throw Error('A fonte não retornou uma coleta válida para este formulário; confira no Missal.');
 text=text.replace(/\r?\n/g,' ').replace(/\s+/g,' ').trim().replace(/^Oremos[.!:]\s*/iu,'').replace(/\s+Amém[.!]?$/iu,'').trim();
 if(!text)throw Error('A fonte não retornou a coleta completa.');
 return {date,id:selected.id,text,source:'API Liturgia Diária V3 (independente) · '+date+' · '+selected.id+' · conferir CNBB'};
}
function insertCollect(blocks,form){
 const {start,end}=initialGreetingSection(blocks),slot='liturgy:collect';
 const found=blocks.map((b,i)=>b.slot===slot?i:-1).filter(i=>i>=0);
 if(found.length>1||found.some(i=>i<=start||i>=end))throw Error('Há coleta automática fora do lugar correto. Confira os blocos.');
 const segment=blocks.slice(start+1,end);
 if(segment.some(b=>b.slot!==slot&&['text','dialogue'].includes(b.kind)&&b.text?.trim()&&(/^(?:oracao (?:da coleta|do dia)|coleta)$/.test(riteNorm(b.title))||/^\s*(?:PR\.?\s*:\s*)?Oremos[.!:]\s*\S/iu.test(b.text))))throw Error('Já existe uma oração da coleta manual. Confira antes de substituir.');
 const keep=segment.filter(b=>b.slot!==slot&&!(b.kind==='text'&&!b.text?.trim()&&/^(?:oracao (?:da coleta|do dia)|coleta)$/.test(riteNorm(b.title))));
 const block={kind:'dialogue',title:'Oração da Coleta',slot,text:'PR.: Oremos. '+form.text+'\nAS.: Amém.',source:form.source,state:'pending',fromDaily:true,sourceDate:form.date};
 const next=[...blocks.slice(0,start+1),...keep,block,...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+keep.length+1};
}
function collectMatches(block,project){return block.slot!=='liturgy:collect'||block.sourceDate===project.date&&project.liturgyDate===project.date&&!!project.celebration?.id&&block.source==='API Liturgia Diária V3 (independente) · '+project.date+' · '+project.celebration.id+' · conferir CNBB';}
function mergeGreetingsLibrary(current,patch){
 if(!current||current.edition!==EDITION||current.language!==LANGUAGE||current.schema!==1||!Array.isArray(current.items)||!patch||patch.schema!==1||patch.edition!==EDITION||patch.language!==LANGUAGE||Object.keys(patch).some(k=>!['schema','edition','language','initialGreetings'].includes(k)))throw Error('Arquivo de saudações ou biblioteca inválido.');
 const map=validateInitialGreetings(current.initialGreetings);const rows=validateInitialGreetings(patch.initialGreetings);if(!rows.size)throw Error('Nenhuma saudação para importar.');for(const [k,v] of rows)map.set(k,v);
 return {...current,initialGreetings:Array.from(map.values())};
}

function ensurePenitentialConclusion(project){
 const no={project,changed:false};if(!project||project.kind==='poesia'||!Array.isArray(project.blocks))return no;
 let section;try{section=initialGreetingSection(project.blocks)}catch{return no}
 const {start,end}=section,segment=project.blocks.slice(start+1,end),slot='liturgy:penitential-conclusion';
 const known=segment.some(b=>b.slot===slot||(['dialogue','text','rubric'].includes(b.kind)&&/deus todo.poderoso\s*,?\s*tenha compaix[aã]o de n[oó]s/iu.test(b.text)));
 if(known)return no;
 const songs=segment.map((b,i)=>b.kind==='song'&&/^(?:ato penitencial|canto penitencial|perdao|hino do perdao|canto do perdao)$/.test(riteNorm(b.option||''))&&b.text?.trim()?i:-1).filter(i=>i>=0);
 if(songs.length!==1||project.blocks.length>=300)return no;
 // An aspersion is an alternate initial rite, not the penitential act.
 if(segment.some(b=>/aspersao/.test(riteNorm(b.title))&&b.kind!=='song'&&b.text?.trim()))return no;
 const block={kind:'dialogue',title:'',slot,text:'PR.: Deus todo-poderoso tenha compaixão de nós, perdoe os nossos pecados e nos conduza à vida eterna.\nAS.: Amém!',source:'Texto fornecido por Geian Couto · conferência celebrante',state:'pending'};
 const blocks=project.blocks.slice();blocks.splice(start+2+songs[0],0,block);
 if(JSON.stringify(blocks).length>750000)return no;
 return {project:{...project,blocks,reviewed:false},changed:true};
}

// Original editorial commentary, not a Missal formula. Explicit insertion only.
const INITIAL_COMMENT_SLOT='liturgy:commentary:initial';
function insertInitialCommentary(blocks,value){
 if(!Array.isArray(blocks))throw Error('Projeto inválido.');
 if(typeof value!=='string'||value.length>1800)throw Error('Use um comentário de até 1800 caracteres.');
 const text=value.trim().replace(/^COM\s*\.?\s*:\s*/iu,'').replace(/\s+/gu,' ').trim();
 if(!text||/[<>]/u.test(text))throw Error('Insira um comentário em texto simples.');
 const {start,end}=initialGreetingSection(blocks);
 const managed=blocks.map((b,i)=>b.slot===INITIAL_COMMENT_SLOT?i:-1).filter(i=>i>=0);
 if(managed.length>1||managed.some(i=>i<=start||i>=end))throw Error('Há comentários fora da seção inicial. Confira os blocos.');
 const rest=blocks.slice(start+1,end).filter(b=>b.slot!==INITIAL_COMMENT_SLOT);
 if(rest.some(b=>['dialogue','text'].includes(b.kind)&&b.text?.trim()&&(/^(?:comentario inicial|comentario de entrada)$/.test(riteNorm(b.title))||/^\s*COM\s*\.?\s*:/iu.test(b.text))))throw Error('Já existe um comentário inicial manual. Edite o bloco existente.');
 const block={kind:'text',title:'',slot:INITIAL_COMMENT_SLOT,text,state:'pending',source:'Comentário editorial (não é texto do Missal)'};
 const kept=rest.filter(b=>!(b.kind==='text'&&!b.text?.trim()&&riteNorm(b.title)==='ritos iniciais'));
 const next=[...blocks.slice(0,start+1),block,...kept,...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1};
}

function insertWordCommentary(blocks,value){
 if(!Array.isArray(blocks)||typeof value!=='string'||value.length>1800)throw Error('Comentário inválido.');
 const text=value.trim().replace(/^COM\s*\.?\s*:\s*/iu,'').replace(/\s+/gu,' ').trim();if(!text||/[<>]/u.test(text))throw Error('Use texto simples.');
 const slot='liturgy:commentary:word',starts=blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='liturgia da palavra'?i:-1).filter(i=>i>=0);if(starts.length!==1)throw Error('Crie uma única seção Liturgia da Palavra.');
 const start=starts[0];let end=start+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;
 const managed=blocks.map((b,i)=>b.slot===slot?i:-1).filter(i=>i>=0);
 if(managed.length>1||managed.some(i=>i<=start||i>=end))throw Error('Há monições fora da Liturgia da Palavra. Confira os blocos.');
 const segment=blocks.slice(start+1,end).filter(b=>b.slot!==slot);
 if(segment.some(b=>['text','dialogue'].includes(b.kind)&&b.text?.trim()&&(/monicao|comentario/.test(riteNorm(b.title))||/^\s*COM\s*\.?\s*:/iu.test(b.text))))throw Error('Já existe monição manual. Edite o texto existente.');
 const next=[...blocks.slice(0,start+1),{kind:'text',title:'',slot,text,source:'Monição editorial · revisar (não é texto do Missal)',state:'pending'},...segment,...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1};
}
function insertIntercessions(blocks,value){
 if(!Array.isArray(blocks)||typeof value!=='string'||value.length>1800||/[<>]/u.test(value))throw Error('Use preces em texto simples.');
 const lines=value.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(lines.length<8||lines.length>10||!/^PR\.: \S/iu.test(lines[0])||!/^AS\.: \S/iu.test(lines[1])||!/^PR\.: \S/iu.test(lines.at(-2))||!/^AS\.: Am[ée]m[.!]?$/iu.test(lines.at(-1))||lines.slice(2,-2).some((v,i)=>!v.startsWith(String(i+1)+'. ')||!/, nós vos pedimos\.$/iu.test(v)))throw Error('Mantenha o convite PR., a resposta AS., as preces numeradas e a conclusão com Amém.');
 const slot='liturgy:intercessions',re=/^(?:preces dos fieis|oracao dos fieis|oracao universal|preces e liturgia eucaristica)$/;
 const starts=blocks.map((b,i)=>b.kind==='section'&&re.test(riteNorm(b.title))?i:-1).filter(i=>i>=0);
 if(starts.length!==1)throw Error('Crie uma seção exclusiva para as Preces dos Fiéis antes da Liturgia Eucarística.');
 const start=starts[0];let end=start+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;
 const managed=blocks.map((b,i)=>b.slot===slot?i:-1).filter(i=>i>=0);if(managed.length>1||managed.some(i=>i<=start||i>=end))throw Error('Há preces fora da seção correta.');
 const segment=blocks.slice(start+1,end).filter(b=>b.slot!==slot);
 if(segment.some(b=>['text','dialogue'].includes(b.kind)&&b.text?.trim()))throw Error('A seção já tem um texto manual. Não foi substituído.');
 const rest=segment.filter(b=>!(b.kind==='text'&&!b.text?.trim()&&re.test(riteNorm(b.title))));
 const next=[...blocks.slice(0,start+1),{kind:'dialogue',title:'',slot,text:lines.join('\n'),state:'pending',source:'Oração dos fiéis · proposta de redação pastoral (revisar com celebrante)'},...rest,...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1};
}

// Final rites: catalog metadata is public; authorized formulas remain in the shared private library.
const FINAL_CONTEXTS=Object.freeze({general:'Geral',advent:'Advento',christmas:'Natal',epiphany:'Epifania',lent:'Quaresma',easter:'Páscoa',ascension:'Ascensão',pentecost:'Pentecostes',ordinary:'Tempo Comum',marian:'Nossa Senhora',saints:'Santos',proper:'Celebração própria'});
const FINAL_TYPES=Object.freeze({simple:'Bênção simples',solemn:'Bênção solene',people:'Oração sobre o povo',bishop:'Bênção episcopal'});
const BLESSING_CATALOG=Object.freeze([
 {id:'blessing-simple',type:'simple',context:'general',title:'Bênção simples'},
 ...Object.entries(FINAL_CONTEXTS).filter(([k])=>k!=='general').map(([context,title])=>({id:'blessing-solemn-'+context,type:'solemn',context,title:'Bênção solene · '+title})),
 {id:'blessing-people-proper',type:'people',context:'proper',title:'Oração sobre o povo · própria do dia'},
 {id:'blessing-people-lent',type:'people',context:'lent',title:'Oração sobre o povo · Quaresma'},
 {id:'blessing-people-general',type:'people',context:'general',title:'Oração sobre o povo · outra prevista'},
 ...['Consolo e esperança','Fé professada','Proteção e bens','Conversão sincera','Vontade divina','Perdão e paz','Fidelidade','Serviço e proteção','Alegria na redenção','Misericórdia e louvor','Proteção familiar','Purificação','Progresso espiritual','Auxílio e justiça','Amparo na fraqueza','Mandamentos','Graça na vida','Doutrina celeste','Santidade','Salvação','Conversão e gratidão','Misericórdia na fragilidade','Proteção divina','Perseverança','Sabedoria','Alegria cristã','Comunhão dos santos','Intercessão dos santos'].map((title,i)=>({id:'blessing-people-ref-'+String(i+1).padStart(2,'0'),type:'people',context:i<26?'ordinary':'saints',title:'Oração sobre o povo '+String(i+1).padStart(2,'0')+' · '+title+' (ref. 2019)'})),

 {id:'blessing-bishop',type:'bishop',context:'general',title:'Bênção própria do bispo'}
].map(Object.freeze));
const DISMISSAL_CATALOG=Object.freeze([
 {id:'dismissal-accompany',title:'Despedida · o Senhor acompanhe',context:'general'},
 {id:'dismissal-evangelize',title:'Despedida · anunciar o Evangelho',context:'general'},
 {id:'dismissal-glorify',title:'Despedida · glorificar o Senhor',context:'general'},
 {id:'dismissal-in-name',title:'Despedida · em nome do Senhor',context:'general'},
 {id:'dismissal-joy',title:'Despedida · alegria do Senhor',context:'general'},

 {id:'dismissal-brief',title:'Despedida breve',context:'general'},
 {id:'dismissal-easter',title:'Despedida pascal com aleluias (quando prevista)',context:'easter'},
 {id:'dismissal-proper',title:'Outra despedida própria prevista no Missal',context:'proper'}
].map(Object.freeze));
const FINAL_SOURCE='Modelo enviado por Geian Couto · conferir Missal Romano CNBB 2023';
const FINAL_DEFAULTS=Object.freeze({
 blessing:Object.freeze({...BLESSING_CATALOG[0],text:'PR.: O Senhor esteja convosco.\nAS.: Ele está no meio de nós.\nPR.: Abençoe-vos Deus todo-poderoso, Pai e Filho † e Espírito Santo.\nAS.: Amém!',source:FINAL_SOURCE}),
 dismissal:Object.freeze({...DISMISSAL_CATALOG[0],text:'PR.: Ide em paz e que o Senhor vos acompanhe.\nAS.: Graças a Deus',source:FINAL_SOURCE})
});
function finalDialogue(text,isBlessing){
 if(!clean(text,isBlessing?2400:600)||/[<>\[\]\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(text))throw Error('Insira somente as falas autorizadas, sem rubricas.');
 const lines=text.trim().split(/\r?\n/).map((l,i)=>l.trim().replace(i===0?/^\d+\.\s*(?=CP\s*[:.])/iu:/$^/,'')).filter(Boolean);
 const invite=/^(?:PR\.?\s*:|CP\.?\s*:|(?:PR\.?\s+ou\s+)?DIÁCONO\s*:)\s*Inclinai-vos para receber a bênção[.!]?$/iu;
 const allowedInvite=l=>isBlessing&&invite.test(l);
 if(lines.length<2||lines.length>(isBlessing?20:2)||lines.some(l=>!allowedInvite(l)&&!/^\s*(?:PR\.?\s*:|CP\.?\s*:|AS\.?\s*:)\s*\S/iu.test(l))||! /^(?:PR|CP)\.?\s*:/iu.test(lines[0])||!/^AS\.?\s*:/iu.test(lines.at(-1)))throw Error('Use PR.: e AS.: em cada fala; inclua a resposta final.');
 if(!lines.some(l=>/^AS\.?\s*:/iu.test(l)))throw Error('A resposta da assembleia está ausente.');
 if(isBlessing&&lines.some(l=>/^(?:PR|CP)\.?\s*:\s*(?:.*\b)?ide em paz\b/iu.test(l)))throw Error('Coloque a despedida somente no campo próprio.');
 return lines.map(l=>allowedInvite(l)?'PR. ou DIÁCONO: '+l.slice(l.indexOf(':')+1).trim():l.replace(/^(PR|CP|AS)\.?\s*:\s*/iu,(_,r)=>(r.toUpperCase()==='CP'?'PR':r.toUpperCase())+'.: ')).join('\n');
}
function validateFinalRows(value,isBlessing){
 const list=value===undefined?[]:value;if(!Array.isArray(list)||list.length>(isBlessing?70:20))throw Error('Catálogo dos Ritos Finais inválido.');
 const map=new Map(),allowed=isBlessing?['id','title','type','context','text','source']:['id','title','context','text','source'],idPattern=isBlessing?/^blessing-[a-z0-9-]{1,55}$/:/^dismissal-[a-z0-9-]{1,55}$/;
 for(const x of list){
  if(!x||Object.keys(x).some(k=>!allowed.includes(k))||!idPattern.test(x.id||'')||map.has(x.id)||!clean(x.title,160)||!clean(x.source,320)||/[<>\r\n]/u.test(x.title)||/[<>\r\n]/u.test(x.source)||!Object.hasOwn(FINAL_CONTEXTS,x.context)||isBlessing&&!Object.hasOwn(FINAL_TYPES,x.type))throw Error('Fórmula dos Ritos Finais inválida ou duplicada.');
  const builtin=(isBlessing?BLESSING_CATALOG:DISMISSAL_CATALOG).find(z=>z.id===x.id);
  if(builtin&&(x.context!==builtin.context||isBlessing&&x.type!==builtin.type))throw Error('A classificação da fórmula não corresponde ao catálogo.');
  map.set(x.id,Object.freeze({...x,text:finalDialogue(x.text,isBlessing)}));
 }
 return map;
}
function finalRiteContext(project){
 if(!project||!project.date||project.date!==project.liturgyDate||!project.celebration?.id)return null;
 const n=riteNorm(project.celebration.title),relative=/\b(?:apos|depois|antes|seguinte)\b/.test(n);
 if(!relative&&/\bepifania do senhor\b/.test(n))return 'epiphany';
 if(!relative&&/\bascensao do senhor\b/.test(n))return 'ascension';
 if(!relative&&/\bpentecostes\b/.test(n))return 'pentecost';
 if(/\b(?:ceia do senhor|paixao do senhor|sexta feira santa|sabado santo|missa crismal)\b/.test(n)&&!/vigilia pascal/.test(n))return 'proper';
 if(/\b(?:advento)\b/.test(n))return 'advent';
 if(/\b(?:tempo do natal|natal do senhor|oitava do natal|sagrada familia)\b/.test(n))return 'christmas';
 if(/\b(?:quaresma|cinzas)\b/.test(n))return 'lent';
 if(/\b(?:pascoa|pascal|vigilia pascal)\b/.test(n))return 'easter';
 if(/\b(?:nossa senhora|virgem maria|mae de deus|imaculada|assuncao)\b/.test(n))return 'marian';
 if(/\btempo comum\b/.test(n))return 'ordinary';
 return null;
}
function finalSection(blocks){
 const starts=blocks.map((b,i)=>b.kind==='section'&&riteNorm(b.title)==='ritos finais'?i:-1).filter(i=>i>=0);
 if(starts.length!==1)throw Error('Crie uma única seção Ritos Finais antes de inserir.');
 const start=starts[0];let end=start+1;while(end<blocks.length&&blocks[end].kind!=='section')end++;return {start,end};
}
const BLESSING_SLOT='liturgy:final-blessing:',DISMISSAL_SLOT='liturgy:final-dismissal:';
const finalManaged=b=>typeof b.slot==='string'&&(b.slot.startsWith(BLESSING_SLOT)||b.slot.startsWith(DISMISSAL_SLOT));
const manualFinal=b=>['text','dialogue'].includes(b.kind)&&b.text?.trim()&&(/^(?:bencao(?: final| solene| simples)?|despedida|oracao sobre o povo)$/.test(riteNorm(b.title))||/\b(?:abencoe.vos deus|ide em paz|ide e anunciai)\b/i.test(riteNorm(b.text)));
function insertFinalRite(project,blessing,dismissal){
 if(!project||project.kind==='poesia'||!Array.isArray(project.blocks))throw Error('Abra uma celebração litúrgica.');
 const b=validateFinalRows([blessing],true).get(blessing.id),d=validateFinalRows([dismissal],false).get(dismissal.id),blocks=project.blocks;
 const {start,end}=finalSection(blocks),indices=blocks.map((z,i)=>finalManaged(z)?i:-1).filter(i=>i>=0);
 if(indices.some(i=>i<=start||i>=end)||indices.filter(i=>blocks[i].slot.startsWith(BLESSING_SLOT)).length>1||indices.filter(i=>blocks[i].slot.startsWith(DISMISSAL_SLOT)).length>1)throw Error('Há Ritos Finais automáticos duplicados ou fora da seção. Confira os blocos.');
 const segment=blocks.slice(start+1,end);
 if(segment.some(z=>!finalManaged(z)&&manualFinal(z)))throw Error('Já existe um rito final manual. Confira antes de substituir.');
 const keep=segment.filter(z=>!finalManaged(z)&&!(z.kind==='text'&&!z.text?.trim()&&/^(?:ritos finais|bencao final|despedida)$/.test(riteNorm(z.title))));
 const before=keep.findIndex(z=>z.kind==='song'),at=before<0?keep.length:before;
 const noticeDate=(x)=>x.context!=='general'&&project.date?{sourceDate:project.date}:{};
 const source=(x)=>{const suffix=x.context!=='general'&&project.date===project.liturgyDate&&project.celebration?.id?' · formulário '+project.celebration.id:'';return (x.source||FINAL_SOURCE).slice(0,Math.max(0,500-suffix.length))+suffix;};
 const blessingBlock={kind:'dialogue',title:'Bênção Final',slot:BLESSING_SLOT+b.id,text:b.text,state:'pending',source:source(b),...noticeDate(b)};
 const dismissalBlock={kind:'dialogue',title:'',slot:DISMISSAL_SLOT+d.id,text:d.text,state:'pending',source:source(d),...noticeDate(d)};
 const next=[...blocks.slice(0,start+1),...keep.slice(0,at),blessingBlock,dismissalBlock,...keep.slice(at),...blocks.slice(end)];
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1+at};
}
function finalRiteMatches(block,project){
 if(!finalManaged(block)||!block.sourceDate)return true;
 if(block.sourceDate!==project.date)return false;
 const location=String(block.source||'').lastIndexOf(' · formulário ');
 return location<0||project.liturgyDate===project.date&&block.source.slice(location+' · formulário '.length)===project.celebration?.id;
}
function mergeFinalLibrary(current,patch){
 if(!current||current.schema!==1||current.edition!==EDITION||current.language!==LANGUAGE||!Array.isArray(current.items)||!patch||patch.schema!==1||patch.edition!==EDITION||patch.language!==LANGUAGE||Object.keys(patch).some(k=>!['schema','edition','language','finalBlessings','dismissals'].includes(k)))throw Error('Arquivo de bênçãos e despedidas inválido.');
 const out={...current};let count=0;
 for(const [key,isBlessing] of [['finalBlessings',true],['dismissals',false]]){
  const old=validateFinalRows(current[key],isBlessing),rows=validateFinalRows(patch[key],isBlessing);
  for(const [id,row] of rows)old.set(id,row);
  count+=rows.size;if(rows.size)out[key]=Array.from(old.values());
 }
 if(!count)throw Error('Nenhuma fórmula para importar.');
 return out;
}

function insertCatechesis(blocks,value,kind){
 if(!Array.isArray(blocks)||kind==='poesia'||typeof value!=='string'||value.length>4000||/[<>\u0000-\u0008\u000b\u000c\u000e-\u001f]/u.test(value))throw Error('Use texto simples para a catequese.');
 const pairs=value.trim().split(/\r?\n\s*\r?\n/).map(s=>s.split(/\r?\n/).map(x=>x.trim()).filter(Boolean));
 if(!pairs.length||pairs.length>8||pairs.some(x=>x.length!==2||!x[0].endsWith('?')||x[0].length>120||!x[1]||x[1].length>340))throw Error('Mantenha uma pergunta por linha, a resposta logo abaixo e uma linha em branco entre os pares (até 8).');
 const title=kind==='primeira'?'Catequese eucarística':'Catequese',slot='liturgy:catechesis',isHeading=b=>b.kind==='section'&&/^catequese(?: eucaristica)?$/.test(riteNorm(b.title));
 const starts=blocks.map((b,i)=>isHeading(b)?i:-1).filter(i=>i>=0),managed=blocks.filter(b=>b.slot===slot);
 if(starts.length>1||managed.length>1||(!starts.length&&managed.length))throw Error('Confira as seções de catequese duplicadas.');
 let start=starts[0],next;
 if(start===undefined){start=blocks.length;next=[...blocks,{kind:'section',title,text:'',state:'ready'}];}
 else {
  const rest=blocks.slice(start+1);
  if(rest.some(b=>b.kind==='section'||!['text'].includes(b.kind))||blocks.slice(0,start).some(b=>b.slot===slot))throw Error('A seção de catequese deve permanecer no final do livreto.');
  if(rest.some(b=>b.slot!==slot&&b.text?.trim()))throw Error('Já existe catequese manual. Edite o texto existente; ele não foi substituído.');
  if(rest.some(b=>b.slot!==slot&&b.title?.trim()&&!/^catequese(?: eucaristica)?$/.test(riteNorm(b.title))))throw Error('A seção contém outros blocos manuais. Confira antes de substituir.');
  next=blocks.slice(0,start+1);
 }
 next.push({kind:'text',title:'',slot,text:pairs.map(x=>x.join('\n')).join('\n\n'),source:'Catequese · proposta editorial original (revisar com catequista; não é transcrição do Catecismo)',state:'pending'});
 if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
 return {blocks:next,selected:start+1};
}

 const api={insertCatechesis,FINAL_CONTEXTS,FINAL_TYPES,BLESSING_CATALOG,DISMISSAL_CATALOG,FINAL_DEFAULTS,validateFinalRows,finalRiteContext,insertFinalRite,finalRiteMatches,mergeFinalLibrary,insertIntercessions,insertWordCommentary,insertInitialCommentary,GREETING_CATALOG,validateInitialGreetings,insertInitialGreeting,collectFormulary,insertCollect,collectMatches,mergeGreetingsLibrary,ensurePenitentialConclusion,ensureBaptismPromises,bookletOmissionActive,bookletOmissionAvailable,setBookletOmission,bookletOmissionProjection,omittedEucharisticText,prayerReplacementInfo,existingSanctusSong,replaceEucharisticPrayer,eucharisticSequence,restoreMissingSanctusContinuation,create,EDITION,LANGUAGE,MAX,validateCommunionRite,communionSection,riteSongMatches,communionFormulary,composeCommunion,savedCommunionSongs,communionSongIdentity,communionSongId,applyPreface,hasTemporalAlternatives,temporalPreviewBlock,songMatchesSanctus,sanctusAnchor,splitSanctus,changeSanctus,firstCommunionFormula,temporalFromCelebration};if(typeof module==='object'&&module.exports)module.exports=api;else root.ScriptoriumMissalCore=Object.freeze(api);
})(typeof window!=='undefined'?window:globalThis);
