
(function(){
'use strict';
const themes={azul:['#28427a','#a5b3cb'],vinho:['#702b3c','#c6a1a9'],verde:['#365a48','#a8b9aa'],dourado:['#786132','#cfbe96']};
const crossGlyph=/^[✠†✝✟☩✚✞✛✜]$/u;
function appendCrossText(e,value){const parts=String(value).split(/([✠†✝✟☩✚✞✛✜])/u);for(const part of parts){if(!part)continue;if(crossGlyph.test(part)){const mark=document.createElement('span');mark.className='se-liturgical-cross';mark.textContent=part;e.appendChild(mark)}else e.appendChild(document.createTextNode(part))}}
const node=(tag,cls,txt)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)appendCrossText(e,txt);return e};
const txt=(v)=>typeof v==='string'?v.trim():'';
const safeImg=(url)=>typeof url==='string'&&url.length<=8000000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(url);
const image=(url,cls,alt)=>{if(!safeImg(url))return null;let e=node('img',cls);e.src=url;e.alt=alt||'';return e};
const formatDate=(d)=>/^\d{4}-\d\d-\d\d$/.test(d||'')?d.split('-').reverse().join('/'):txt(d);
// Formatting is a view concern only. Detect verse labels in readings before
// pagination; preserve the original characters and reuse offsets after a split.
function verseReference(ref){
 const m=txt(ref).match(/\b\d+\s*[,:]\s*(\d+[ab]?(?:\s*[-–]\s*\d+[ab]?)?(?:\s*\.\s*\d+[ab]?(?:\s*[-–]\s*\d+[ab]?)?)*)\s*$/u);
 if(!m)return new Set();
 const values=new Set();
 for(const part of m[1].split('.')){
  const a=part.match(/^\s*(\d+)[ab]?(?:\s*[-–]\s*(\d+)[ab]?)?\s*$/u);if(!a)continue;
  const first=+a[1],last=+(a[2]||a[1]);if(first<1||last>176||last<first)continue;
  for(let v=first;v<=last;v++)values.add(v);
 }
 return values;
}
function verseMarks(text,ref){
 const expected=verseReference(ref),candidates=[];
 // Match a number at a word boundary, immediately before a word or a space.
 // A suffix a/b is a verse subdivision only before space or uppercase text.
 for(const m of text.matchAll(/(?<![\p{L}\p{N}])([1-9]\d{0,2})([ab](?=[ \t\u00a0]|\p{Lu}))?(?=([ \t\u00a0]*)(\p{L}))/gu)){
  const n=+m[1],start=m.index,end=start+m[0].length;if(n>176)continue;
  const before=text.slice(0,start),after=text.slice(end),word=after.trimStart().match(/^\p{L}+/u)?.[0]||'';
  if(!word)continue;
  // Ignore numerical expressions (dates, ranges, chapter references), known
  // measures, months, ordinals and common abbreviations for biblical books.
  if((/\d\s*[,/–-]\s*$/u.test(before)||/\d[.:]$/u.test(before))||/[$€£]\s*$/u.test(before))continue;
  if(/^(?:janeiro|fevereiro|março|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro|km|kg|cm|mm|mg|ml|kwh|h|min|s|m|l)$/iu.test(word))continue;
  if(/^(?:Jo|Cor|Sm|Rs|Pd|Tm|Ts|Cr|Mc|Lc|Mt|Pe|Re|João)\s+\d+\s*[,.:]/u.test(after.trimStart()))continue;
  const spaced=m[3].length>0,lineStart=/(?:^|\n)[ \t\u00a0]*$/u.test(before),sentence=/[.!?;:»”][ \t\u00a0]*$/u.test(before);
  const upper=/^\p{Lu}/u.test(word);
  if(spaced&&!lineStart&&!sentence)continue;
  if(spaced&&!upper&&!lineStart)continue;
  candidates.push({start,end,n,spaced,upper,lineStart,expected:expected.has(n)});
 }
 const result=[];
 for(let i=0;i<candidates.length;i++){
  const v=candidates[i],prev=candidates[i-1],next=candidates[i+1];
  const sequence=!!(prev&&v.n>prev.n&&v.n-prev.n<=5||next&&next.n>v.n&&next.n-v.n<=5);
  // A compact uppercase marker is distinctive; separated labels are more
  // ambiguous and need reference/sequence evidence. Lowercase separated text
  // is accepted only at line start with both kinds of corroboration.
  const confident=v.spaced?(v.upper?(v.expected||sequence):(v.lineStart&&v.expected&&sequence)):(v.upper||v.expected||sequence);
  if(confident){
   const firstWord=text.slice(v.end).match(/^[ \t\u00a0]*[^\s]{1,80}/u);
   result.push({start:v.start,end:v.end,keepUntil:v.end+(firstWord?firstWord[0].length:0)});
  }
 }
 return result;
}
function refrainMarks(text,b){
 const ranges=[],explicit=txt(b.refrain);
 // Mark only exact existing text, never insert a separate refrain field.
 if(explicit){
  let at=0;
  while((at=text.indexOf(explicit,at))>=0){
   const end=at+explicit.length;
   if((at===0||/\s/u.test(text[at-1]))&&(end===text.length||/\s/u.test(text[end])))ranges.push({start:at,end});
   at=end;
  }
 }
 // For songs, each separately supplied line also marks every occurrence
 // of that complete lyric line. Keep the legacy exact multiline match above.
 if(b.kind==='song'&&explicit){
  const normalize=line=>line.trim().replace(/\s+/gu,' ');
  const selected=new Set(explicit.split(/\r?\n/u).map(normalize).filter(Boolean));
  for(const m of text.matchAll(/[^\r\n]+/gu)){
   if(selected.has(normalize(m[0])))ranges.push({start:m.index,end:m.index+m[0].length});
  }
 }
 // Explicit liturgical response/refrain indicators. A lone label carries
 // the following line (or short stanza separated by a blank line).
 const lines=text.matchAll(/[^\r\n]+/gu);
 for(const m of lines){
  const line=m[0],start=m.index,end=start+line.length;
  const marker=/^\s*(?:refr[aã]o(?:\s*[:.\-–]|(?=\s*$))|R\s*[:.]|℟\s*[:.]?)\s*/iu.exec(line);
  const repeatedAlleluia=/^\s*(?:aleluia[!,.;\s-]*){2,}\s*$/iu.test(line);
  if(marker||repeatedAlleluia){
   let stop=end;
   if(marker){
    const tail=text.slice(end);
    // A labeled refrain stanza ends at the next blank line; when that
    // division is absent, avoid accidentally bolding unmarked verses.
    const stanza=tail.match(/^\r?\n(?![ \t]*\r?\n)((?:(?!\r?\n[ \t]*\r?\n)[\s\S])+?)(?=\r?\n[ \t]*\r?\n)/u);
    if(stanza&&stanza[1].trim())stop=end+stanza[0].length;
    else if(!line.slice(marker[0].length).trim()){
     const following=tail.match(/^\r?\n[ \t]*(?:[^\r\n]+)?/u);
     if(following)stop=end+following[0].length;
    }
   }
   ranges.push({start,end:stop});
  }
 }
 ranges.sort((a,b)=>a.start-b.start);
 const merged=[];for(const r of ranges){const last=merged[merged.length-1];if(last&&r.start<=last.end)last.end=Math.max(last.end,r.end);else merged.push({...r})}
 return merged;
}
// The liturgical formulas are editorial additions, never stored in the
// reading. Prefer explicit reading roles and recognized biblical references.
function readingRole(b){
 const fold=v=>txt(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const title=fold(b.title),ref=fold(b.ref).replace(/^[(\[]\s*/,'');
 if(/\b(?:salmo|aclamacao|aleluia|canto|hino|poema|rubrica)\b/u.test(title))return null;
 const gospels={mt:'Mateus',mateus:'Mateus',mc:'Marcos',marcos:'Marcos',lc:'Lucas',lucas:'Lucas',jo:'João',joao:'João'};
 const job=/^[\s([]*Jó\.?\s*\d/iu.test(txt(b.ref));
 const g=job?null:ref.match(/^(mt|mateus|mc|marcos|lc|lucas|jo|joao)\.?\s*\d/u);
 const other=/^(?:[123]\s*)?(?:gn|genesis|ex|exodo|lv|levitico|nm|numeros|dt|deuteronomio|js|josue|jz|juizes|rt|rute|sm|samuel|rs|reis|cr|cronicas|esd|esdras|ne|neemias|tb|tobias|jd|judite|est|ester|mc|macabeus|jo|job|pr|proverbios|ecl|eclesiastes|ct|cantico|sb|sabedoria|eclo|siracida|is|isaias|jr|jeremias|lm|lamentacoes|br|baruc|ez|ezequiel|dn|daniel|os|oseias|jl|joel|am|amos|ab|abdias|jn|jonas|mq|miqueias|na|naum|hab|habacuc|sf|sofonias|ag|ageu|zc|zacarias|ml|malaquias|at|atos|rm|romanos|cor|corintios|gl|galatas|ef|efesios|fl|filipenses|cl|colossenses|ts|tessalonicenses|tm|timoteo|tt|tito|fm|filemon|hb|hebreus|tg|tiago|pd|pe|pedro|jd|judas|ap|apocalipse)\.?\s*\d/u.test(ref);
 const gospelTitle=/\bevangelho\b/u.test(title);
 const ordinal=/^(?:primeira|segunda|terceira|quarta|quinta|sexta|setima|oitava|nona|[1-9]\s*[ªaºo.]?)\s*leitura\b/u.test(title);
 const generic=/^leitura(?:\s|$)/u.test(title);
 if(gospelTitle&&other&&!g)return null; // conflicting reference: do not guess
 if(ordinal&&g)return null;
 if(g&&(gospelTitle||generic||!title))return {kind:'gospel',author:gospels[g[1]]};
 if(gospelTitle){
  const a=fold(b.author).replace(/^(?:sao|santo|evangelista)\s+/,'');const name=gospels[a];
  return {kind:'gospel',author:name||''};
 }
 if(ordinal||generic&&other)return {kind:'reading'};
 return null;
}
function terminalPhrase(value,pattern){
 const match=pattern.exec(value);if(!match)return null;
 const before=value.slice(0,match.index);
 // A formula/response is a separate line or follows a closed sentence, not
 // the matching words inside an ordinary sentence of the scriptural text.
 if(before&&!/[\r\n][ \t]*$/u.test(before)&&!/[.!?][ \t]+$/u.test(before)&&!/(?:Palavra do Senhor|Palavra da Salva[çc][aã]o)[ \t]+$/iu.test(before))return null;
 return {start:match.index,end:match.index+match[0].length};
}
const responsePattern=/(?<![\p{L}\p{N}])(?:[—–-]\s*)?(?:R\s*[.:]{1,2}\s*|℟\s*[:.]?\s*)?(?:Gra[çc]as\s+a\s+Deus|Gl[óo]ria\s+a\s+v[óo]s\s*,?\s*Senhor)[.!?]?\s*$/iu;
const formulaPattern=/(?<![\p{L}\p{N}])(?:[—–-]\s*)?Palavra\s+(?:do\s+Senhor|da\s+Salva[çc][aã]o)[.!?]?\s*$/iu;
const proclamationHead=/^(?:[—–✠†✝✟☩✚✞✛✜+\-]\s*)?Proclama[çc][aã]o\s+do\s+(?:santo\s+)?Evangelho(?:\s+de\s+Jesus\s+Cristo)?(?:\s*[✠†✝✟☩✚✞✛✜+])*\s+segundo\s+(?:[✠†✝✟☩✚✞✛✜+]\s*)*/iu;
function proclamationCross(value){
 const match=proclamationHead.exec(value);if(!match)return value;
 const h=match[0],mark=h.match(/[✠†✝✟☩✚✞✛✜]/u)?.[0]||'✠';
 const head=h.replace(/^[✠†✝✟☩✚✞✛✜+]\s*/u,'').replace(/\s*[✠†✝✟☩✚✞✛✜+]\s*/gu,' ').replace(/\s+segundo\s*$/iu,'').trimEnd();
 return head+(/\bJesus\s+Cristo$/iu.test(head)?'':' de Jesus Cristo')+' '+mark+' segundo '+value.slice(h.length);
}

// Common Brazilian Catholic reference abbreviations. No biblical text is synthesized.
function readingProclamation(ref){
 const raw=txt(ref).trim().replace(/^[(\[]\s*/,'');
 if(/^Jó\.?\s*\d/iu.test(raw))return 'Leitura do Livro de Jó.';
 const folded=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const m=folded.match(/^(?:(1|2|3)\s*|(iii|ii|i)\s+)?([a-z][a-z.\s]*?)\.?\s*(?=\d)/u);if(!m)return '';
 const number=m[1]||({i:'1',ii:'2',iii:'3'}[m[2]])||'',key=m[3].replace(/[.\s]/g,'');
 const ord={'1':'Primeira','2':'Segunda','3':'Terceira'},ordM={'1':'Primeiro','2':'Segundo'};
 const books={gn:'do Gênesis',gen:'do Gênesis',genesis:'do Gênesis',ex:'do Êxodo',exodo:'do Êxodo',lv:'do Levítico',levitico:'do Levítico',nm:'dos Números',numeros:'dos Números',dt:'do Deuteronômio',deuteronomio:'do Deuteronômio',js:'de Josué',jos:'de Josué',josue:'de Josué',jz:'dos Juízes',juizes:'dos Juízes',rt:'de Rute',rute:'de Rute',esd:'de Esdras',esdras:'de Esdras',ne:'de Neemias',neemias:'de Neemias',tb:'de Tobias',tobias:'de Tobias',jt:'de Judite',judite:'de Judite',est:'de Ester',ester:'de Ester',job:'de Jó',pr:'dos Provérbios',prov:'dos Provérbios',proverbios:'dos Provérbios',ecl:'do Eclesiastes',ec:'do Eclesiastes',qo:'do Eclesiastes',coelet:'do Eclesiastes',eclesiastes:'do Eclesiastes',ct:'do Cântico dos Cânticos',cantico:'do Cântico dos Cânticos',canticodoscanticos:'do Cântico dos Cânticos',sb:'da Sabedoria',sab:'da Sabedoria',sabedoria:'da Sabedoria',eclo:'do Eclesiástico',sir:'do Eclesiástico',siracida:'do Eclesiástico',bensira:'do Eclesiástico',eclesiastico:'do Eclesiástico',lm:'das Lamentações',lamentacoes:'das Lamentações',br:'de Baruc',baruc:'de Baruc',ap:'do Apocalipse de São João',apocalipse:'do Apocalipse de São João'};
 const prophets={is:'Isaías',isaias:'Isaías',jr:'Jeremias',jeremias:'Jeremias',ez:'Ezequiel',ezequiel:'Ezequiel',dn:'Daniel',daniel:'Daniel',os:'Oseias',oseias:'Oseias',jl:'Joel',joel:'Joel',am:'Amós',amos:'Amós',ab:'Abdias',abdias:'Abdias',jn:'Jonas',jonas:'Jonas',mq:'Miqueias',miqueias:'Miqueias',na:'Naum',naum:'Naum',hab:'Habacuc',hc:'Habacuc',habacuc:'Habacuc',sf:'Sofonias',sofonias:'Sofonias',ag:'Ageu',ageu:'Ageu',zc:'Zacarias',zacarias:'Zacarias',ml:'Malaquias',malaquias:'Malaquias'};
 const numberedBooks={sm:'de Samuel',samuel:'de Samuel',rs:'dos Reis',reis:'dos Reis',cr:'das Crônicas',cronicas:'das Crônicas',mc:'dos Macabeus',mac:'dos Macabeus',macabeus:'dos Macabeus'};
 const paul={rm:'aos Romanos',romanos:'aos Romanos',cor:'aos Coríntios',corintios:'aos Coríntios',gl:'aos Gálatas',galatas:'aos Gálatas',ef:'aos Efésios',efesios:'aos Efésios',fl:'aos Filipenses',fp:'aos Filipenses',filipenses:'aos Filipenses',cl:'aos Colossenses',colossenses:'aos Colossenses',ts:'aos Tessalonicenses',tessalonicenses:'aos Tessalonicenses',tm:'a Timóteo',timoteo:'a Timóteo',tt:'a Tito',tito:'a Tito',fm:'a Filêmon',flm:'a Filêmon',filemon:'a Filêmon'};
 const catholic={pd:'São Pedro',pe:'São Pedro',pedro:'São Pedro',jo:'São João',joao:'São João'};
 if(number){if(ordM[number]&&numberedBooks[key])return 'Leitura do '+ordM[number]+' Livro '+numberedBooks[key]+'.';if(ordM[number]&&/^(cor|corintios|ts|tessalonicenses|tm|timoteo)$/.test(key))return 'Leitura da '+ord[number]+' Carta de São Paulo '+paul[key]+'.';if(catholic[key]&&ord[number]&&(number!=='3'||key==='jo'||key==='joao'))return 'Leitura da '+ord[number]+' Carta de '+catholic[key]+'.';return '';}
 if(books[key])return 'Leitura do Livro '+books[key]+'.';if(prophets[key])return 'Leitura do Livro do Profeta '+prophets[key]+'.';
 if(/^(at|atos|atosdosapostolos)$/.test(key))return 'Leitura dos Atos dos Apóstolos.';
 if(paul[key]&&!/^(cor|corintios|ts|tessalonicenses|tm|timoteo)$/.test(key))return 'Leitura da Carta de São Paulo '+paul[key]+'.';
 if(/^(hb|hebreus)$/.test(key))return 'Leitura da Carta aos Hebreus.';if(/^(tg|tiago)$/.test(key))return 'Leitura da Carta de São Tiago.';if(/^(jd|judas)$/.test(key))return 'Leitura da Carta de São Judas.';return '';
}
const readingOpening=/^\s*(?:(?:L|Leitor)\s*[:.]\s*)?Leitura\s+(?:d[aeo]s?)\b/iu;

function formattedReading(value,b){
 const role=readingRole(b);if(!role)return {value,responses:[]};
 const gospel=role.kind==='gospel',formula=gospel?'Palavra da Salvação.':'Palavra do Senhor.',response=gospel?'Glória a Vós, Senhor.':'Graças a Deus.';
 if(gospel&&role.author){
  if(proclamationHead.test(value))value=proclamationCross(value);
  else if(!proclamationHead.test(txt(b.title))&&!/^\s*(?:[—–✠†✝✟+-]\s*)?Proclama[çc][aã]o\s+do\s+(?:santo\s+)?Evangelho\b/iu.test(value)){
   value='Proclamação do Evangelho de Jesus Cristo ✠ segundo '+role.author+'.\n\n'+value;
  }
 }
 if(!gospel&&!readingOpening.test(value)&&!readingOpening.test(txt(b.title))){const opening=readingProclamation(b.ref);if(opening)value=opening+'\n\n'+value;}
 let r=terminalPhrase(value,responsePattern);
 let f=terminalPhrase(r?value.slice(0,r.start).trimEnd():value,formulaPattern);
 // Keep source formulas even if they conflict with the inferred type. Never
 // insert a second, contradictory formula or invent a missing evangelist.
 if(!f){
  if(r)value=value.slice(0,r.start)+formula+'\n'+value.slice(r.start);
  else value+='\n\n'+formula;
 }
 if(!r){
  const actual=f?value.slice(f.start,f.end):formula;
  value+='\n'+(/Palavra\s+da\s+Salva/iu.test(actual)?'Glória a Vós, Senhor.':'Graças a Deus.');
 }
 r=terminalPhrase(value,responsePattern);
 f=terminalPhrase(r?value.slice(0,r.start).trimEnd():value,formulaPattern);
 if(f&&r){
  const stripLead=s=>s.trim().replace(/^[—–-]\s*/u,'').replace(/^(?:R\s*[.:]{1,2}\s*|℟\s*[:.]?\s*)/iu,'');
  const heading='— '+stripLead(value.slice(f.start,f.end)),answer='— '+stripLead(value.slice(r.start,r.end)),body=value.slice(0,f.start).trimEnd();
  value=[body,heading+'\n'+answer].filter(Boolean).join('\n');r=terminalPhrase(value,responsePattern);f=terminalPhrase(r?value.slice(0,r.start).trimEnd():value,formulaPattern);
 }
 return {value,responses:r?[r]:[],tail:f&&r?{start:f.start,end:r.end}:null};
}
function pieces(project){
 const result=[];let number=0,previousSection='',baptismSection=false;
 const normalizedHeading=value=>txt(value).normalize('NFC').replace(/\s+/gu,' ').toLocaleLowerCase('pt-BR');
 const add=(type,text,keep=false,prefix='',num=0,verses=[],refrains=[],protectedRanges=[],italics=[])=>{if(txt(text)||prefix)result.push({type,text:txt(text),keep,prefix,num,verses,refrains,protectedRanges,italics})};
 const addPresidential=(spoken,start)=>{const clean=txt(spoken),prior=result.at(-1);if(!clean)return;if(result.length>start&&prior?.type==='body'&&prior.prefix==='PR.: '&&(/[,;]$/u.test(prior.text)||!/[.!?:;…]$/u.test(prior.text)&&/^\p{Ll}/u.test(clean))){prior.text+=' '+clean;return}add('body',clean,false,'PR.: ')};
 for(const b of project.blocks||[]){
  if(!b||typeof b!=='object')continue;
  if(b.kind==='section'){add('section',b.title,true);previousSection=normalizedHeading(b.title);baptismSection=/renovação das promessas batismais/i.test(previousSection);continue}
  const isGreeting=project.kind!=='poesia'&&b.kind==='dialogue'&&typeof b.slot==='string'&&b.slot.startsWith('liturgy:initial-greeting:');
  const isPostCommunion=project.kind!=='poesia'&&['dialogue','text'].includes(b.kind)&&(b.slot==='missal:communion:post'||/^oração (?:(?:depois|após) da |pós[ -])comunhão$/iu.test(normalizedHeading(b.title)));
  const headingTitle=txt(b.title)||(isGreeting?'Saudação Inicial':'');
  const groupStart=result.length;
  if(project.kind!=='poesia'&&b.kind==='text'&&['liturgy:commentary:initial','liturgy:commentary:word'].includes(b.slot)){if(txt(b.text))add('body',txt(b.text).replace(/^COM[.]?\s*:\s*/iu,''),false,'COM.: ');else add('pending','[Texto a inserir e conferir]');previousSection='';continue;}
  const duplicate=Boolean(previousSection&&normalizedHeading(headingTitle)===previousSection&&!b.option);
  previousSection='';
  if(b.kind==='song'&&project.kind!=='poesia'){
   const moment=txt(b.option)||(/^missal-santo:/.test(b.slot||'')?'Santo':'');
   const key=moment.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
   const captions={entrada:'CANTO DE ENTRADA',abertura:'CANTO DE ABERTURA',ofertorio:'CANTO DE OFERTÓRIO',comunhao:'CANTO DE COMUNHÃO',final:'CANTO FINAL',santo:'SANTO',sanctus:'SANTO',gloria:'GLÓRIA','ato penitencial':'ATO PENITENCIAL','aclamacao ao evangelho':'ACLAMAÇÃO AO EVANGELHO','cordeiro de deus':'CORDEIRO DE DEUS','cordeiro':'CORDEIRO DE DEUS','pai-nosso':'PAI-NOSSO','pos-comunhao':'CANTO DE AÇÃO DE GRAÇAS'};
   const normalizedTitle=txt(b.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[–—]/g,'-').replace(/\s+/g,' ').trim();
   const patron=/^hino do(?:\(a\))? padroeir[oa](?:\(a\))?$/.test(key)||key==='hino da padroeira'||key==='hino do padroeiro'||(key==='outros'&&/^hino de nossa senhora de fatima\s*-\s*itarema$/.test(normalizedTitle));
   const heading=patron?'HINO DO(A) PADROEIRO(A)':captions[key]||moment||txt(b.title)||'CANTO';
   add('song-heading',heading,true,'',++number);
   add('song-credit',[moment&&normalizedHeading(b.title)!==normalizedHeading(heading)&&normalizedHeading(b.title)!==normalizedHeading(moment)?txt(b.title):'',txt(b.author),txt(b.ref)].filter(Boolean).join(' · '),true);
  }else{
   if(b.option)add('option',b.option,true);
   if(headingTitle&&!duplicate)add('heading',project.kind!=='poesia'&&b.kind==='reading'&&readingRole(b)?.kind==='gospel'?proclamationCross(headingTitle):headingTitle,true,'',++number);
   if(b.author||b.ref)add('ref',[txt(b.author),txt(b.ref)].filter(Boolean).join(' · '),true);
  }
  let value=txt(b.text);
  if(!value){add('pending','[Texto a inserir e conferir]');continue}
  if(b.kind==='text'&&b.slot==='liturgy:catechesis'&&project.kind!=='poesia'){
   for(const paragraph of value.split(/\r?\n\s*\r?\n/)){const lines=paragraph.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);if(lines.length>=2&&lines[0].endsWith('?')){let start=result.length;while(start>0&&result[start-1].keep)start--;add('catechesis-question',lines[0],true);add('body',lines.slice(1).join(' '));for(let i=start;i<result.length;i++)result[i].catechesisGroup=start;}else add('body',paragraph);}
  }else if(b.kind==='dialogue'&&typeof b.slot==='string'&&b.slot.startsWith('missal:')){
   let nextAssembly=false;const speechStart=result.length;
   // Suppress technical celebrant-only rubrics in the booklet, not in the saved source.
   const celebrantOnly=s=>/^(?:Embora tenha prefácio próprio|O prefácio não pode ser substituído|O relato da instituição da Eucaristia|Segue-se, conforme as rubricas|O sacerdote, (?:de|com os) braços abertos|De braços abertos|Estendendo as mãos|Une as mãos|Bate no peito|Ergue a patena|Ergue-se e faz|Toma o (?:cálice|pão)|Mostra (?:ao povo|o cálice|a hóstia)|Memento dos (?:vivos|mortos)|Inclina-se levemente|Eleva os olhos|E, mantendo-o|Aqui se mencionam os nomes|E prossegue:|Em seguida,? (?:diz|prossegue|continua):|Então,? (?:diz|prossegue|continua):|[“"']?Infra actionem)/iu.test(s);
   for(const group of value.split(/\r?\n\s*\r?\n/)){const a=group.match(/^\[(RUBRICA|ASSEMBLEIA|PRESIDENTE)\]\s+([\s\S]+)$/u);
    if(!a){add('dialogue',group);nextAssembly=false;continue}
    if(a[1]==='RUBRICA'){const lines=a[2].split(/\r?\n/).filter(l=>!/^\s*_{3,}\s*$/.test(l));if(lines.some(l=>/^\s*A assembleia aclama:\s*$/iu.test(l))){nextAssembly=true;const remaining=lines.filter(l=>!/^\s*A assembleia aclama:\s*$/iu.test(l)).join(' ').trim();if(remaining&&!celebrantOnly(remaining))add('rubric',remaining);continue;}const rubric=lines.join(' ').trim();if(rubric&&!celebrantOnly(rubric))add('rubric',rubric);nextAssembly=false;continue;}
    const response=a[1]==='ASSEMBLEIA'||nextAssembly;
    const spoken=a[2].replace(/\r?\n/g,' ').replace(/^\s*(?:(?:CP|CC|[1-9]C)(?:\s+ou\s+(?:CP|CC|[1-9]C))?(?=[\s:])\s*[:.]?\s*|[VR]\.\s*|(?:PR|AS)\.?\s*:\s*)/iu,'').trim();
    if(response&&b.slot==='missal:communion:lamb'){
     const invocations=spoken.split(/(?=Cordeiro de Deus,)/iu).map(x=>x.trim()).filter(Boolean);
     const endings=invocations.map((x,i)=>x.match(i===2?/dai-nos a paz(?=[.!?]?\s*$)/iu:/tende piedade de nós(?=[.!?]?\s*$)/iu));
     if(invocations.length===3&&endings.every(Boolean)){invocations.forEach((x,i)=>add('missal-response',x,false,'AS.: ',0,[],[],[],[{start:endings[i].index,end:endings[i].index+endings[i][0].length}]));nextAssembly=false;continue}
    }
    if(response)add('missal-response',spoken,false,'AS.: ');else addPresidential(spoken,speechStart);nextAssembly=false;
   }
  }else if(b.kind==='dialogue'&&b.slot==='liturgy:intercessions'){
   for(const line of value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean)){if(/^PR[.]?:\s*/iu.test(line))add('body',line.replace(/^PR[.]?:\s*/iu,''),false,'PR.: ');else if(/^AS[.]?:\s*/iu.test(line))add('missal-response',line.replace(/^AS[.]?:\s*/iu,''),false,'AS.: ');else{const end=line.match(/n[óo]s vos pedimos[.!]?$/iu);add('body',line,false,'',0,[],end?[{start:end.index,end:line.length}]:[]);}}
  }else if(b.kind==='dialogue'||(project.kind!=='poesia'&&b.kind==='text'&&/^\s*(?:PR\.?\s*:|AS\.?\s*:|Padre:|Presidente:|Assembleia:|Todos:|Catequizandos:)/imu.test(value))){
   const speechStart=result.length;for(let s of value.split(/\r?\n/)){let match=s.match(/^\s*([A-ZÁÉÍÓÚÃÕÂÊÔÇ.\- 0-9]{1,24}):\s*(.*)$/iu);
    if(!match){add('dialogue',s);continue}
    const role=match[1].trim().replace(/\./g,'').toLocaleLowerCase('pt-BR');
    if(project.kind!=='poesia'&&/^(?:pr|padre|presidente|celebrante|sacerdote|cp|cc|[1-9]c|v)$/.test(role))addPresidential(match[2],speechStart);
    else if(project.kind!=='poesia'&&b.slot?.startsWith('liturgy:final-blessing:')&&role==='pr ou diácono')add('body',match[2],false,'PR. ou DIÁCONO: ');
    else if(project.kind!=='poesia'&&/^(?:as|assembleia|povo|r|todos|catequizandos)$/.test(role))add('missal-response',match[2],false,baptismSection&&role==='todos'?'Todos: ':baptismSection&&role==='catequizandos'?'Catequizandos: ':'AS.: ');
    else add('dialogue',match[2],false,match[1]+': ');
   }
  }else if(b.kind==='reading'||b.kind==='song'){
   const formatted=project.kind!=='poesia'&&b.kind==='reading'?formattedReading(value,b):{value,responses:[]};
   value=formatted.value;
   const ranges=[...refrainMarks(value,b),...formatted.responses].sort((a,b)=>a.start-b.start),refrains=[];
   for(const range of ranges){const previous=refrains[refrains.length-1];if(previous&&range.start<=previous.end)previous.end=Math.max(previous.end,range.end);else refrains.push({...range})}
   const marks=b.kind==='reading'?verseMarks(value,b.ref).filter(v=>!refrains.some(r=>v.start<r.end&&v.end>r.start)):[];
   // In daily psalms each dash starts a stanza even when the source has no blank lines.
   const psalm=project.kind!=='poesia'&&b.kind==='reading'&&/^salmo\b/iu.test(headingTitle.normalize('NFC'));
   const paragraphs=psalm?value.split(/\r?\n(?:[ \t]*\r?\n)+|\r?\n(?=[ \t]*[—–-][ \t]+)/u):value.split(/\r?\n\s*\r?\n/);if(formatted.tail&&paragraphs.length>1){const last=paragraphs.pop(),prior=paragraphs.pop();const lastAt=value.lastIndexOf(last),priorAt=value.lastIndexOf(prior,lastAt-prior.length);if(priorAt>=0&&lastAt>=formatted.tail.start-4&&lastAt<=formatted.tail.start+4)paragraphs.push(value.slice(priorAt));else paragraphs.push(prior,last)}let cursor=0;
   for(const [paragraphIndex,raw] of paragraphs.entries()){
    const part=txt(raw),at=value.indexOf(raw,cursor);cursor=at+raw.length;if(!part)continue;
    const offset=at+raw.indexOf(part),end=offset+part.length;
    const spans=marks.filter(v=>v.start>=offset&&v.end<=end).map(v=>({start:v.start-offset,end:v.end-offset,keepUntil:Math.min(end,v.keepUntil)-offset}));
    const bold=refrains.filter(r=>r.start<end&&r.end>offset).map(r=>({start:Math.max(offset,r.start)-offset,end:Math.min(end,r.end)-offset}));
    const tail=formatted.tail;
    const protectedRanges=[];if(tail&&tail.start>=offset&&tail.end<=end){const local=tail.start-offset,words=[...part.slice(0,local).matchAll(/\S+/gu)];const start=words.length?words[Math.max(0,words.length-12)].index:local;protectedRanges.push({start,keepUntil:tail.end-offset});}
    // Keep the heading/reference and a standalone refrain with the first stanza;
    // thereafter place each short stanza independently if its entire box fits.
    const refrainOnly=psalm&&paragraphIndex<paragraphs.length-1&&bold.some(r=>r.start===0&&r.end===part.length);
    add(b.kind,part,refrainOnly,'',0,spans,bold,protectedRanges);
    if(psalm){const piece=result.at(-1);piece.psalm=true;
     // Preserve compact consecutive dash stanzas; original blank lines retain the normal paragraph gap.
     if(/^\r?\n[ \t]*[—–-][ \t]+/u.test(value.slice(at+raw.length)))piece.psalmTight=true;
    }
    if(b.kind==='song'&&project.kind!=='poesia'&&(/^missal-santo:/.test(b.slot||'')||/^(?:santo|sanctus)$/iu.test(txt(b.option).trim())))result.at(-1).sanctus=true;
   }
  }else if(b.kind==='poem'){
   for(let s of value.split(/\r?\n\s*\r?\n/))add(b.kind,s)
  }else{
   for(let s of value.split(/\r?\n\s*\r?\n/))add(b.kind==='rubric'?'rubric':'body',s)
  }
  if(project.kind!=='poesia'&&b.kind==='reading'&&readingRole(b)?.kind==='gospel'){for(let g=groupStart;g<result.length;g++){result[g].gospel=true;result[g].gospelStart=g===groupStart;result[g].gospelEnd=g===result.length-1;}}
  if(isGreeting||isPostCommunion||project.kind!=='poesia'&&b.kind==='dialogue'&&b.slot?.startsWith('liturgy:final-blessing:')){let first=groupStart;while(first>0&&result[first-1].keep)first--;for(let g=first;g<result.length;g++)result[g].greetingGroup=first;}
 }
 return result
}
function makePiece(p,text,continuation=false,offset=0){
 const el=node('div','se-piece se-'+p.type+(p.sanctus?' se-sanctus':'')+(continuation?' se-continuation':''));
 if(p.gospel){el.classList.add('se-gospel');if(p.gospelStart&&!continuation)el.classList.add('se-gospel-start');if(p.gospelEnd)el.classList.add('se-gospel-end');}
 if(p.prefix==='COM.: ')el.classList.add('se-commentary');
 if(p.psalmTight)el.style.paddingBottom='0';
 if(p.psalm&&p.keep)el.classList.add('se-psalm-refrain');
 if(!continuation&&p.num)el.appendChild(node('span','se-number',String(p.num)));
 if(!continuation&&p.prefix)el.appendChild(node('strong',p.type==='body'||p.type==='missal-response'?'se-speaker':'',p.prefix));
 const spoken=p.prefix&&(p.type==='body'||p.type==='missal-response')?node('span','se-spoken-text'):el;if(spoken!==el)el.appendChild(spoken);
 const ranges=[...(p.verses||[]).map(v=>({...v,tag:'sup',cls:'se-verse'})),...(p.refrains||[]).map(v=>({...v,tag:'strong',cls:'se-refrain'})),...(p.italics||[]).map(v=>({...v,tag:'em',cls:'se-invocation-response'}))].sort((a,b)=>a.start-b.start);
 let cursor=0;
 for(const v of ranges){
  let start=v.start-offset,end=v.end-offset;if(end<=0||start>=text.length)continue;
  if(v.tag==='sup'&&(start<0||end>text.length))continue;
  start=Math.max(cursor,start);end=Math.min(end,text.length);if(end<=start)continue;
  appendCrossText(spoken,text.slice(cursor,start));
  spoken.appendChild(node(v.tag,v.cls,text.slice(start,end)));cursor=end;
 }
 appendCrossText(spoken,text.slice(cursor));
 return el
}
// Use the selected celebration for the same calendar date, never stale liturgy.
function liturgicalDateLine(project){
 const date=txt(project.date);
 if(!date)return '';
 if(project.kind==='poesia')return formatDate(date);
 const parsed=/^\d{4}-\d\d-\d\d$/.test(date)?new Date(date+'T12:00:00Z'):null;
 if(!parsed||!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==date)return formatDate(date);
 const names=['Domingo','Segunda-feira','Terça-feira','Quarta-feira','Quinta-feira','Sexta-feira','Sábado'];
 const weekday=names[parsed.getUTCDay()];
 let line=weekday+', '+new Intl.DateTimeFormat('pt-BR',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(parsed);
 const c=project.celebration;
 if(project.readingMode==='manual'||project.liturgyDate!==date||!c)return line;
 let title=txt(c.title);
 const prefix=/^(?:(?:segunda|terça|quarta|quinta|sexta)(?:[- ]feira)?|[2-6][ªº]\s*[- ]?\s*feira|sábado|domingo)\s*(?:[,–—:|]\s*|(?=do\s+Tempo\b))?/iu;
 // Only remove a redundant weekday before a liturgical descriptor; preserve
 // complete Sunday solemnity names (e.g. 2º Domingo do Tempo Comum).
 const matched=title.match(prefix);
 if(matched&&matched[0].trim()&&/^(?:do\s+Tempo\b|Tempo\b|depois\b|após\b)/iu.test(title.slice(matched[0].length).trim())){
  title=title.slice(matched[0].length).trim().replace(/^do\s+/iu,'');
  title=title.charAt(0).toLocaleUpperCase('pt-BR')+title.slice(1);
 }
 if(/^Tempo do Natal (?:depois|após) da Epifania(?: do Senhor)?$/iu.test(title))title='Tempo do Natal';
 if(title&&title.toLocaleLowerCase('pt-BR')!==weekday.toLocaleLowerCase('pt-BR'))line+=' | '+title;
 const colors={'branco':'branca','branca':'branca','verde':'verde','vermelho':'vermelha','vermelha':'vermelha','roxo':'roxa','roxa':'roxa','rosa':'rosa','preto':'preta','preta':'preta','dourado':'dourada','dourada':'dourada'};
 const color=colors[txt(c.color).toLocaleLowerCase('pt-BR')];
 if(color)line+=(line.includes(' | ')?' • ':' | • ')+'Cor Litúrgica '+color.charAt(0).toUpperCase()+color.slice(1);
 return line;
}
// Shared conservative SVG verifier. Accept only static, self-contained vector
// geometry. Never inject the XML into DOM: it is used solely as image data.
function frameSvgValidate(raw){
 if(typeof raw!=='string'||!raw.length||raw.length>2000000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f&]/u.test(raw))return false;
 const tags=new Set(['svg','g','defs','path','rect','circle','ellipse','line','polyline','polygon','linearGradient','radialGradient','stop','clipPath','style','metadata','title','desc']);
 const shapes=new Set(['path','rect','circle','ellipse','line','polyline','polygon']);
 const ids=new Map(),refs=[],stack=[],selectorNames=new Set();
 const id=/^[A-Za-z_][A-Za-z0-9_.:-]{0,127}$/;
 const cssClass=/^[A-Za-z_][A-Za-z0-9_-]{0,127}$/;
 const numberRE='[-+]?(?:[0-9]+(?:[.][0-9]*)?|[.][0-9]+)(?:[eE][-+]?[0-9]+)?';
 const number=new RegExp('^('+numberRE+')(?:px|pt|pc|mm|cm|in|%)?$');
 const plainNumber=new RegExp('^'+numberRE+'$');
 const listRE=new RegExp('^(?:'+numberRE+')(?:[ ,]+(?:'+numberRE+'))*$');
 const tokenRE=new RegExp(numberRE,'g');
 const isNum=value=>{const m=number.exec(value);return !!m&&Number.isFinite(+m[1])&&Math.abs(+m[1])<=10000000};
 const unitSize=v=>{const m=number.exec(v);if(!m||+m[1]<=0)return false;const scale={mm:96/25.4,cm:96/2.54,pt:96/72,pc:16,in:96,px:1};const unit=v.slice(m[1].length);return unit!=='%'&&Number.isFinite(+m[1])&&+m[1]*(scale[unit]||1)<=12000};
 const isList=v=>listRE.test(v)&&v.split(/[ ,]+/).every(n=>Number.isFinite(+n)&&Math.abs(+n)<=10000000);
 const exact=(v,...a)=>a.includes(v);
 function ref(value,type){const m=/^url\(\s*#([A-Za-z_][A-Za-z0-9_.:-]{0,127})\s*\)$/.exec(value);if(!m)return false;refs.push({id:m[1],type});return true}
 function paint(v){return /^#[a-fA-F0-9]{3}(?:[a-fA-F0-9]{1}|[a-fA-F0-9]{3}|[a-fA-F0-9]{5})?$/.test(v)||/^[A-Za-z]{1,30}$/.test(v)||/^(?:rgba?|hsla?)\(\s*[-+0-9.% ,/]+\s*\)$/.test(v)||ref(v,'gradient')}
 function transform(v){if(!v||v.length>3000)return false;let p=0;
  while(p<v.length){const rest=v.slice(p),m=/^(matrix|translate|scale|rotate|skewX|skewY)\(\s*([^()]*)\)\s*,?\s*/.exec(rest);if(!m)return false;const args=m[2].trim().split(/[\s,]+/);if(!args.every(x=>plainNumber.test(x)&&Number.isFinite(+x)&&Math.abs(+x)<=10000000))return false;const len=args.length;if(!(m[1]==='matrix'?len===6:m[1]==='translate'||m[1]==='scale'?len===1||len===2:m[1]==='rotate'?len===1||len===3:len===1))return false;p+=m[0].length}
  return true;
 }
 function prop(k,v){
  switch(k){
   case 'fill':case 'stroke':case 'stop-color':case 'color': return paint(v);
   case 'stroke-width':case 'stroke-miterlimit':case 'stroke-dashoffset':case 'opacity':case 'fill-opacity':case 'stroke-opacity':case 'stop-opacity':return isNum(v);
   case 'stroke-dasharray':return v==='none'||isList(v);
   case 'fill-rule':case 'clip-rule':return exact(v,'evenodd','nonzero');
   case 'stroke-linecap':return exact(v,'butt','round','square');
   case 'stroke-linejoin':return exact(v,'miter','round','bevel','miter-clip','arcs');
   case 'shape-rendering':return exact(v,'auto','optimizeSpeed','crispEdges','geometricPrecision');
   case 'text-rendering':return exact(v,'auto','optimizeSpeed','optimizeLegibility','geometricPrecision');
   case 'image-rendering':return exact(v,'auto','optimizeSpeed','optimizeQuality','pixelated','crisp-edges');
   case 'color-interpolation':return exact(v,'auto','sRGB','linearRGB');
   case 'visibility':return exact(v,'visible','hidden','collapse');
   case 'display':return exact(v,'inline','block','none');
   case 'vector-effect':return exact(v,'none','non-scaling-stroke');
   case 'paint-order':return /^(?:normal|(?:fill|stroke|markers)(?:\s+(?:fill|stroke|markers)){0,2})$/.test(v);
   default:return false;
  }
 }
 function declarations(s){
  if(s.length>20000||/[{}<>\\@!]/.test(s))return false;
  const pairs=s.trim().split(';').map(v=>v.trim()).filter(Boolean);if(!pairs.length)return false;
  return pairs.every(pair=>{const i=pair.indexOf(':');if(i<1)return false;return prop(pair.slice(0,i).trim(),pair.slice(i+1).trim())})
 }
 function stylesheet(s){
  s=s.trim();if(s.startsWith('<![CDATA[')&&s.endsWith(']]>'))s=s.slice(9,-3).trim();
  if(!s||s.length>100000||/[<>\\@!]/.test(s))return false;
  while(s.length){
   const r=/^([^{}]+)\{([^{}]*)\}/.exec(s);if(!r)return false;
   const selectors=r[1].trim().split(',').map(x=>x.trim());
   if(selectors.some(x=>x[0]!=='.'||!cssClass.test(x.slice(1)))||!declarations(r[2]))return false;
   for(const name of selectors)selectorNames.add(name.slice(1));s=s.slice(r[0].length).trim();
  }return true;
 }
 function attr(tag,k,value){
  const v=value.trim();
  if(!v&&k!=='d'||/[<>\\@]/.test(v))return false;
  if(k==='id'){if(!id.test(v)||ids.has(v))return false;ids.set(v,tag);return true}
  if(k==='class')return v.length<=1000&&v.split(/\s+/).every(c=>cssClass.test(c));
  if(k==='style')return declarations(v);
  if(k==='transform')return (shapes.has(tag)||['g','clipPath'].includes(tag))&&transform(v);
  if(k==='clip-path')return !stack.includes('clipPath')&&(shapes.has(tag)||tag==='g')&&(v==='none'||ref(v,'clipPath'));
  if(prop(k,v))return true;
  if(tag==='svg'){
   if(k==='xmlns')return v==='http://www.w3.org/2000/svg';
   if(k==='xmlns:xlink')return v==='http://www.w3.org/1999/xlink';
   if(k==='version')return exact(v,'1.0','1.1','2.0');
   if(k==='xml:space')return exact(v,'default','preserve');
   if(k==='width'||k==='height')return unitSize(v);
   if(k==='viewBox'){if(!isList(v))return false;const a=v.split(/[ ,]+/).map(Number);return a.length===4&&a[2]>0&&a[3]>0}
   if(k==='preserveAspectRatio')return /^(?:none|x(?:Min|Mid|Max)Y(?:Min|Mid|Max)(?:\s+(?:meet|slice))?)$/.test(v);
  }
  if(tag==='style'&&k==='type')return v==='text/css';
  if(k==='d'&&tag==='path'){
   if(!v.length||!/^[MmZzLlHhVvCcSsQqTtAa0-9.+\-eE,\s]+$/.test(v))return false;
   let match;tokenRE.lastIndex=0;while((match=tokenRE.exec(v))!==null){if(!Number.isFinite(+match[0])||Math.abs(+match[0])>10000000)return false}return true;
  }
  if(k==='points'&&['polygon','polyline'].includes(tag))return isList(v);
  if(['linearGradient','radialGradient'].includes(tag)){
   if(k==='gradientUnits')return exact(v,'userSpaceOnUse','objectBoundingBox');
   if(k==='gradientTransform')return transform(v);
   if(k==='spreadMethod')return exact(v,'pad','reflect','repeat');
   if((tag==='linearGradient'?['x1','x2','y1','y2']:['cx','cy','fx','fy','r','fr']).includes(k))return isNum(v);
  }
  if(tag==='stop'&&k==='offset')return isNum(v);
  if(tag==='clipPath'&&k==='clipPathUnits')return exact(v,'userSpaceOnUse','objectBoundingBox');
  const geom={rect:['x','y','width','height','rx','ry'],circle:['cx','cy','r'],ellipse:['cx','cy','rx','ry'],line:['x1','x2','y1','y2']};
  return Object.hasOwn(geom,tag)&&geom[tag].includes(k)&&isNum(v);
 }
 function allowedChild(parent,child){
  if(!parent)return child==='svg';
  if(child==='svg')return false;
  if(parent==='svg'||parent==='g')return shapes.has(child)||['g','defs','title','desc','metadata','style'].includes(child);
  if(parent==='defs')return ['linearGradient','radialGradient','clipPath','style','metadata'].includes(child);
  if(parent==='linearGradient'||parent==='radialGradient')return child==='stop';
  if(parent==='clipPath')return shapes.has(child)||child==='g';
  return false;
 }
 let xml=raw.replace(/^\uFEFF/,'').trim(),pos=0,root=false,closed=false,nodes=0;
 if(xml.startsWith('<?xml')){const decl=/^<\?xml\s+version\s*=\s*(?:"1[.]0"|'1[.]0')(?:\s+encoding\s*=\s*(?:"utf-8"|'utf-8'))?(?:\s+standalone\s*=\s*(?:"(?:yes|no)"|'(?:yes|no)'))?\s*\?>/i.exec(xml);if(!decl)return false;pos=decl[0].length}
 while(pos<xml.length){
  const skip=/^\s+/.exec(xml.slice(pos));if(skip){pos+=skip[0].length;continue}
  if(xml.startsWith('<!--',pos)){const end=xml.indexOf('-->',pos+4);if(end<0||xml.slice(pos+4,end).includes('--'))return false;pos=end+3;continue}
  if(xml[pos]!=='<'){
   if(!['title','desc','metadata'].includes(stack[stack.length-1]))return false;
   const end=xml.indexOf('<',pos);if(end<0||end-pos>3000)return false;pos=end;continue;
  }
  if(xml.startsWith('</',pos)){
   const r=/^<\/([A-Za-z][A-Za-z0-9]*)\s*>/.exec(xml.slice(pos));if(!r||stack.pop()!==r[1])return false;pos+=r[0].length;if(!stack.length)closed=true;continue;
  }
  if(closed||++nodes>20000)return false;
  const end=xml.indexOf('>',pos+1);if(end<0)return false;let inner=xml.slice(pos+1,end),self=inner.endsWith('/');
  if(self)inner=inner.slice(0,-1);
  const m=/^([A-Za-z][A-Za-z0-9]*)(?=\s|$)/.exec(inner);if(!m)return false;const tag=m[1];
  const parent=stack[stack.length-1];if(!tags.has(tag)||!allowedChild(parent,tag)||stack.length>=64)return false;
  let s=inner.slice(m[0].length);const attrs=new Map();
  while(s.length){const a=/^\s+([A-Za-z][A-Za-z0-9_:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/.exec(s);if(!a){if(/^\s*$/.test(s))break;return false}
   const k=a[1],v=a[2]??a[3];if(attrs.has(k)||!attr(tag,k,v))return false;attrs.set(k,v);s=s.slice(a[0].length);
  }
  if(tag==='svg'){if(root||attrs.get('xmlns')!=='http://www.w3.org/2000/svg'||!attrs.has('viewBox')&&(!attrs.has('width')||!attrs.has('height')))return false;root=true}
  pos=end+1;
  if(tag==='style'){
   if(self)return false;const close=xml.indexOf('</style>',pos);if(close<0||!stylesheet(xml.slice(pos,close)))return false;pos=close+8;continue;
  }
  if(!self)stack.push(tag);else if(!stack.length)closed=true;
 }
 if(!root||!closed||stack.length)return false;
 for(const r of refs){const target=ids.get(r.id);if(r.type==='gradient'?!['linearGradient','radialGradient'].includes(target):target!==r.type)return false}
 return true;
}

function frameSvgDataValid(data){
 const prefix='data:image/svg+xml;base64,';
 if(typeof data!=='string'||!data.startsWith(prefix)||data.length>prefix.length+Math.ceil(2000000/3)*4)return false;
 const encoded=data.slice(prefix.length);if(encoded.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))return false;
 try{
  const binary=atob(encoded);if(binary.length>2000000||btoa(binary)!==encoded)return false;
  const bytes=Uint8Array.from(binary,c=>c.charCodeAt(0));
  const raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
  return frameSvgValidate(raw);
 }catch(_){return false;}
}

const frameArts={"azul":"azulejos-dourado-74fc7829d955.svg","vinho":"azulejos-vinho-4f5705795ab5.svg","verde":"azulejos-verde-ada6239ecbdf.svg","dourado":"azulejos-dourado-bc379fa675ac.svg"};
function frameArt(theme){return frameArts[theme]||frameArts.azul}
function intro(project,title,editorialStyle){
 const wrap=node('div','se-piece se-intro');
 const frame=project.frame,choice=frame?.id||'auto';
 if(choice==='tile'||choice==='auto'&&project.kind!=='poesia'&&editorialStyle==='classico'||/^[a-f0-9]{64}$/.test(choice)&&(safeImg(frame.data)||frameSvgDataValid(frame.data))){
  wrap.classList.add('se-tile-frame');
  const art=node('img','se-tile-frame-art');art.alt='';art.setAttribute('aria-hidden','true');art.src=/^[a-f0-9]{64}$/.test(choice)?frame.data:frameArt(project.theme);wrap.append(art);
 }else if(choice==='simple')wrap.classList.add('se-frame-simple');
 else if(choice==='none')wrap.classList.add('se-frame-none');
 const crest=image(project.crest||project.brasao,'se-intro-crest','Brasão');if(crest)wrap.append(crest);
 wrap.append(node('h1','',title));
 const parish=txt(project.parish),dateLine=liturgicalDateLine(project);
 if(parish||dateLine){
  const meta=node('div','se-intro-meta');if(parish)meta.append(node('div','',parish));
  if(dateLine){
   const dateRow=node('div'),sep=dateLine.indexOf(' | ');
   if(sep<0)dateRow.textContent=dateLine;
   else{
    dateRow.append(document.createTextNode(dateLine.slice(0,sep)+' | '));
    const lit=node('strong'),rest=dateLine.slice(sep+3),match=rest.match(/^(.*?)(?:\s*)• Cor Litúrgica (Branca|Verde|Vermelha|Roxa|Rosa|Preta|Dourada)$/u);
    if(!match)lit.textContent=rest;
    else{
     if(match[1])lit.append(document.createTextNode(match[1].trim()+' '));
     const color=node('span','se-liturgical-color'),dot=node('span','se-liturgical-dot','•');
     dot.style.setProperty('--liturgical-color',{'Branca':'#fff','Verde':'#347347','Vermelha':'#b52c37','Roxa':'#70458f','Rosa':'#d5849c','Preta':'#171717','Dourada':'#c6a04b'}[match[2]]);
     dot.setAttribute('aria-hidden','true');color.append(dot,document.createTextNode(' Cor Litúrgica '+match[2]));lit.append(color);
    }dateRow.append(lit);
   }meta.append(dateRow);
  }wrap.append(meta);
 }
 const art=image(project.art||project.coverImage,'se-intro-art','Arte da celebração');if(art)wrap.append(art);
 const rule=node('div','se-intro-rule');rule.setAttribute('aria-hidden','true');rule.append(node('i'));wrap.append(rule);
 return wrap
}
const customFontCache=new Map();let customFontSeq=0;
function validFont(font){
 if(!font||typeof font.name!=='string'||!font.name.trim()||font.name.length>120||typeof font.data!=='string'||font.data.length>1600100)return false;
 const m=/^data:font\/(ttf|otf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(font.data);if(!m||m[2].length%4)return false;
 try{const head=atob(m[2].slice(0,16));if(head.length<12)return false;let sig=Array.from(head.slice(0,4)).map(c=>c.charCodeAt(0)).join(',');return m[1]==='otf'?sig==='79,84,84,79':sig==='0,1,0,0'||sig==='116,114,117,101'}catch(_){return false}
}
async function loadCustom(font){
 if(!validFont(font))throw Error('Fonte inválida. Use TTF/OTF de até 1,2 MB.');
 if(customFontCache.has(font.data))return customFontCache.get(font.data).name;
 const name='ScriptoriumCustom'+(++customFontSeq);
 const face=new FontFace(name,'url('+font.data+')');
 try{await face.load();document.fonts.add(face)}catch(_){throw Error('Não foi possível abrir a fonte '+font.name+'. Confira o arquivo.')}
 customFontCache.set(font.data,{name,face});
 while(customFontCache.size>8){const k=customFontCache.keys().next().value;document.fonts.delete(customFontCache.get(k).face);customFontCache.delete(k)}
 return name;
}
async function prepareFonts(project){const result={};for(const k of ['fontTitle','fontBody'])if(project[k])result[k]=await loadCustom(project[k]);return result}
function render(project,target,options={}){
 target=typeof target==='string'?document.querySelector(target):target;
 if(!target||!target.isConnected)throw new Error('Conecte a prévia ao documento antes de renderizar.');
 if(!project||!Array.isArray(project.blocks))throw new Error('Projeto editorial inválido.');
 const custom={};for(const k of ['fontTitle','fontBody'])if(project[k]){if(!validFont(project[k])||!customFontCache.has(project[k].data))throw Error('Carregue as fontes personalizadas antes de diagramar.');custom[k]=customFontCache.get(project[k].data).name;}
 const format=options.format||project.format||'a5';
 if(!['a5','a4','folheto'].includes(format))throw new Error('Formato de impressão inválido.');
 const columns=Number(options.columns||project.columns||(format==='folheto'?3:1));
 if(format==='a5'&&columns!==1||format==='folheto'&&columns!==3||format==='a4'&&![1,2].includes(columns))throw new Error('Quantidade de colunas incompatível com o papel.');
 const imposed=options.impose===true;
 if(imposed&&format==='a4')throw new Error('A imposição é destinada ao livreto A5 ou folheto A3 com páginas A4.');
 const final=options.final===true;
 const editorialStyle=options.editorialStyle||project.editorialStyle||'classico';
 if(!['classico','mariano','folheto'].includes(editorialStyle))throw new Error('Estilo editorial inválido.');
 if(final&&(!txt(project.title)||!project.reviewed||(project.kind!=='poesia'&&(!project.readingsApproved||!txt(project.parish)||!txt(project.date)))||project.blocks.some((b,i)=>b.kind==='section'?(i+1===project.blocks.length||project.blocks[i+1].kind==='section'):(!txt(b.text)||b.state!=='ready'||(b.fromDaily&&b.sourceDate!==project.date)))))throw new Error('Há textos ou dados pendentes de revisão.');
 const size=Number(project.fontSize||11), fs=Number.isFinite(size)?Math.max(10,Math.min(13,size)):11;
 const title=txt(project.title)||'Sem título';
 const theme=themes[project.theme]||themes.azul;
 const warnings=[];let pageCount=0,currentCol,indexCol=0,sheet;
 document.querySelectorAll('.se-print-selected').forEach(el=>el.classList.remove('se-print-selected'));
 const output=node('div','se-output se-print-selected');
 target.replaceChildren(output);
 const pageRule=document.createElement('style');
 pageRule.textContent='@page {size:'+(imposed?(format==='folheto'?'A3 landscape':'A4 landscape'):({a5:'A5 portrait',a4:'A4 portrait',folheto:'A4 portrait'}[format]))+'; margin:0;}';
 output.append(pageRule);
 function newPage(){
  if(++pageCount>500)throw new Error('O projeto excede 500 páginas; divida-o para imprimir.');
  sheet=node('section','se-sheet se-'+format+' '+({classico:'se-classico',mariano:'se-mariano',folheto:'se-ed-folheto'}[editorialStyle]));
  sheet.setAttribute('aria-label','Página '+pageCount);sheet.dataset.page=String(pageCount);
  sheet.style.setProperty('--accent',theme[0]);sheet.style.setProperty('--rule',theme[1]);
  sheet.style.setProperty('--body',fs+'pt');if(custom.fontTitle){sheet.classList.add('se-custom-title');sheet.style.setProperty('--se-title-font',custom.fontTitle)}if(custom.fontBody){sheet.classList.add('se-custom-body');sheet.style.setProperty('--se-body-font',custom.fontBody)}sheet.style.setProperty('--cols',columns);
  const bg=image(project.watermark,'se-watermark','');if(bg)sheet.append(bg);
  const header=node('header','se-running');header.append(node('span','se-running-title',txt(project.parish)||title));
  if(!final)header.append(node('span','se-draft','Rascunho · conferir textos'));
  const main=node('div','se-main');
  for(let i=0;i<columns;i++)main.append(node('div','se-column'));
  const footer=node('footer','se-footer');footer.append(node('span','',String(pageCount).padStart(2,'0')));
  sheet.append(header,main,footer);output.append(sheet);
  currentCol=main.firstElementChild;indexCol=0;
  if(currentCol.clientHeight<20)throw new Error('A prévia precisa estar visível para medir as páginas.');
 }
 function advance(){if(++indexCol<columns)currentCol=currentCol.nextElementSibling;else newPage()}
 function fits(){return currentCol.scrollHeight<=currentCol.clientHeight+1}
 function tryAdd(el){currentCol.append(el);if(fits())return true;el.remove();return false}
 function testElements(elements){for(let el of elements)currentCol.append(el);const pass=fits();for(let el of elements)el.remove();return pass}
 const data=pieces(project);
 const pageBreaks=new Set();let inCatechesis=false;
 if(project.kind!=='poesia')for(let k=0;k<data.length;k++){const part=data[k];if(part.type!=='section')continue;const isCatechesis=/^catequese(?: eucaristica)?$/.test(part.text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase());if(isCatechesis||inCatechesis)pageBreaks.add(k);inCatechesis=isCatechesis;}
 newPage();
 const heading=intro(project,title,editorialStyle);
 if(format!=='a5'&&columns>1){sheet.classList.add('se-wide-intro');sheet.insertBefore(heading,sheet.querySelector('.se-main'));const art=heading.querySelector('.se-intro-art');if(art&&format==='folheto'){const panel=node('div','se-column-art');panel.append(art);if(!tryAdd(panel))throw new Error('A ilustração não cabe na primeira coluna.')}if(currentCol.clientHeight<120)throw new Error('Cabeçalho demasiado alto. Reduza o título ou a arte.');}
 else if(!tryAdd(heading))throw new Error('O cabeçalho excede o espaço da página.');
 // Keeps section/title/reference sequences together with at least two lines
 // of the next paragraph. Whole stanzas and paragraphs stay together if possible.
 function bodySample(p,chain=[]){
  let sample=makePiece(p,p.text);
  currentCol.append(sample);
  const style=getComputedStyle(sample), line=parseFloat(style.lineHeight);if(p.type==='song'||p.psalm){const measure=e=>{const s=getComputedStyle(e);return e.getBoundingClientRect().height+parseFloat(s.marginTop||0)+parseFloat(s.marginBottom||0)};let required=measure(sample);for(const header of chain){currentCol.append(header);required+=measure(header);header.remove()}if(required<=currentCol.clientHeight+1){sample.remove();return sample;}}
  sample.style.maxHeight=(line*2+parseFloat(style.paddingBottom||0))+'px';
  sample.style.overflow='hidden';sample.remove();return sample;
 }
 function split(p){
  let rest=p.text, continuation=false,offset=0;
  while(rest||(!continuation&&p.prefix)){
   const whole=makePiece(p,rest,continuation,offset);
   if(tryAdd(whole))break;
   // Prefer the next column for a whole short paragraph or stanza.
   if(currentCol.childElementCount){
    currentCol.append(whole);let height=whole.getBoundingClientRect().height;whole.remove();
    if(height<=((p.type==='song'||p.psalm)?currentCol.clientHeight:currentCol.clientHeight*.38)&&!currentCol.lastElementChild?.matches('.se-section,.se-heading,.se-ref,.se-option,.se-song-heading,.se-song-credit,.se-psalm-refrain,.se-catechesis-question')){advance();continue}
   }
   const chars=Array.from(rest);let low=1,high=chars.length,best=0;
   while(low<=high){let mid=(low+high)>>1, trial=makePiece(p,chars.slice(0,mid).join(''),continuation,offset);
    if(testElements([trial])){best=mid;low=mid+1}else high=mid-1}
   if(best===0){if(currentCol.childElementCount){advance();continue}throw new Error('Um bloco não cabe na página.')}
   if(best<chars.length){for(let j=best;j>=Math.max(1,best-150);j--)if(/\s/u.test(chars[j-1])){best=j;break}}
   // Avoid ending a page between a verse number and its opening word, or
   // cutting the label itself. Work in UTF-16 offsets (DOM string indexes).
   let cut=chars.slice(0,best).join('').length;
   if(p.type==='reading'&&cut<rest.length){
    let previous;do{previous=cut;for(const v of [...(p.verses||[]),...(p.protectedRanges||[])])if(v.start-offset<cut&&v.keepUntil-offset>cut&&v.start>=offset){cut=v.start-offset;}}while(cut!==previous);
    if(cut===0){if(currentCol.childElementCount){advance();continue}throw Error('Versículo longo demais para esta coluna.')}
   }
   let fragment=makePiece(p,rest.slice(0,cut).trimEnd(),continuation,offset);
   if(!tryAdd(fragment))throw new Error('Falha ao dividir um parágrafo.');
   const remaining=rest.slice(cut);rest=remaining.trimStart();offset+=cut+remaining.length-rest.length;continuation=true;if(rest)advance();
  }
 }
 for(let i=0;i<data.length;i++){
   const p=data[i];
   if(pageBreaks.has(i)&&sheet.querySelector('.se-column > *, .se-intro'))newPage();
   // A complete baptismal renewal deserves its own logical page if it fits at full size.
   if(project.kind!=='poesia'&&columns===1&&p.type==='section'&&p.text.normalize('NFC').trim().toLocaleLowerCase('pt-BR')==='renovação das promessas batismais'){
    let j=i+1;while(j<data.length&&data[j].type!=='section')j++;
    const items=data.slice(i,j);
    if(items.some(x=>x.type==='missal-response'&&x.prefix==='Todos: ')&&!items.some(x=>x.type==='pending')){
     const group=items.map(x=>makePiece(x,x.text));
     for(const el of group)currentCol.append(el);
     const first=group[0],last=group.at(-1),firstStyle=getComputedStyle(first),lastStyle=getComputedStyle(last);
     const required=last.getBoundingClientRect().bottom-first.getBoundingClientRect().top+parseFloat(firstStyle.marginTop||0)+parseFloat(lastStyle.marginBottom||0);
     for(const el of group)el.remove();
     if(required<=currentCol.clientHeight+1){
      if(currentCol.childElementCount)newPage();
      if(testElements(group)){group.forEach(el=>currentCol.append(el));i=j-1;if(j<data.length)newPage();continue;}
     }
    }
   }
   // Keep short ritual dialogues (greeting, post-Communion prayer, final blessing) and catechesis pairs whole when measured space allows; never shrink.
   if(p.greetingGroup===i||p.catechesisGroup===i){
    let j=i;const group=[];while(j<data.length&&(p.catechesisGroup===i?data[j].catechesisGroup===i:data[j].greetingGroup===i)){group.push(makePiece(data[j],data[j].text));j++;}
    if(testElements(group)){group.forEach(el=>currentCol.append(el));i=j-1;continue;}
    if(currentCol.childElementCount){
     for(const el of group)currentCol.append(el);
     const first=group[0],last=group.at(-1),firstStyle=getComputedStyle(first),lastStyle=getComputedStyle(last);
     const required=last.getBoundingClientRect().bottom-first.getBoundingClientRect().top+parseFloat(firstStyle.marginTop||0)+parseFloat(lastStyle.marginBottom||0);
     for(const el of group)el.remove();
     if(required<=currentCol.clientHeight+1){advance();if(testElements(group)){group.forEach(el=>currentCol.append(el));i=j-1;continue;}}
    }
   }
   if(!p.keep){split(p);continue}
   let j=i,chain=[];
   while(j<data.length&&data[j].keep&&(j===i||!pageBreaks.has(j))){chain.push(makePiece(data[j],data[j].text));j++}
   const probe=chain.slice();if(j<data.length&&!pageBreaks.has(j))probe.push(bodySample(data[j],chain));
   if(!testElements(probe)&&currentCol.childElementCount)advance();
   if(!testElements(probe))warnings.push('Um conjunto longo de títulos precisou ser dividido.');
   for(;i<j;i++){if(!tryAdd(chain[i-(j-chain.length)]))split(data[i]);}
   i--;
 }
 const result={pages:pageCount,format,columns,editorialStyle,warnings,imposed};
 if(imposed){
   const pages=Array.from(output.querySelectorAll('.se-sheet')),paddedPages=Math.ceil(pageCount/4)*4,order=[];
   // Each folded sheet front is [last,first], back [second,penultimate].
   // Existing logical pages keep their original dimensions, numbers and flow.
   // A missing page is an actual white, unnumbered half sheet, never a duplicate.
   function side(left,right){
     const pair=[left,right].map(n=>n<=pageCount?n:0);order.push(pair);
     const spread=node('section','se-side '+(format==='folheto'?'se-side-a3':'se-side-a4'));
     spread.setAttribute('aria-label','Folha '+Math.ceil(order.length/2)+' · '+(order.length%2?'frente':'verso'));
     for(const n of pair){
       if(n)spread.append(pages[n-1]);
       else{const blank=node('div','se-blank');blank.dataset.page='0';blank.setAttribute('aria-label','Página em branco');spread.append(blank);}
     }
     output.append(spread);
   }
   for(let i=0;i<paddedPages/4;i++){side(paddedPages-2*i,1+2*i);side(2+2*i,paddedPages-1-2*i)}
   Object.assign(result,{sheets:paddedPages/4,sides:paddedPages/2,paddedPages,order});
 }
 return result;
}
window.ScriptoriumEditorial={render,pieces,prepareFonts,frameArt};
})();
