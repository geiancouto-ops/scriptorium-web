
'use strict';
const $=i=>document.getElementById(i);
const MODELS={"primeira": ["Primeira Eucaristia", "dia", ["Ritos iniciais", "Liturgia da Palavra", "Renovação das promessas batismais", "Preces dos fiéis", "Liturgia eucarística", "Rito da Comunhão", "Ritos finais", "Catequese eucarística"]], "crisma": ["Crisma", "dia", ["Ritos iniciais", "Liturgia da Palavra", "Apresentação dos crismandos e homilia", "Renovação das promessas batismais", "Imposição das mãos e unção", "Oração dos fiéis", "Liturgia eucarística", "Ritos finais"]], "batismo": ["Batismo", "manual", ["Acolhida", "Liturgia da Palavra", "Ritos do Batismo", "Ritos conclusivos"]], "matrimonio": ["Matrimônio", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Rito do matrimônio", "Oração dos fiéis", "Liturgia eucarística (se celebrada dentro da Missa)", "Bênção nupcial e ritos finais"]], "padroeiro": ["Festa de Padroeiro", "manual", ["Apresentação", "Programação da festa", "Equipes de serviço", "Novena ou oração própria", "Santa Missa e repertório", "Cantos complementares"]], "votos_temp": ["Profissão religiosa temporária", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Rito da profissão segundo o próprio instituto", "Preces e liturgia eucarística", "Ritos finais"]], "votos_perp": ["Profissão religiosa perpétua", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Rito da profissão segundo o próprio instituto", "Preces e liturgia eucarística", "Ritos finais"]], "missa": ["Santa Missa", "dia", ["Ritos iniciais", "Liturgia da Palavra", "Oração dos fiéis", "Liturgia eucarística", "Rito da Comunhão", "Ritos finais"]], "poesia": ["Livro literário", "manual", ["Apresentação", "Poemas ou capítulos", "Agradecimentos"]], "ordenacao_presbiteral": ["Ordenação presbiteral", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Rito da ordenação presbiteral", "Liturgia eucarística", "Rito da Comunhão", "Ritos finais"]], "ordenacao_diaconal": ["Ordenação diaconal", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Rito da ordenação diaconal", "Liturgia eucarística", "Rito da Comunhão", "Ritos finais"]], "posse": ["Santa Missa com os ritos de posse canônica", "manual", ["Ritos iniciais", "Liturgia da Palavra", "Ritos de posse canônica", "Liturgia eucarística", "Rito da Comunhão", "Ritos finais"]]};
const LABELS={section:"Seção",reading:"Leitura",song:"Canto",dialogue:"Diálogo / rito",rubric:"Rubrica",text:"Texto",poem:"Poema"};
const FIELDS=['title','parish','date','time','celebrant','readingMode','format','editorialStyle','theme','columns','fontSize','readingsApproved','reviewed'];
let p=null, projectId=null, version=0, savedList=[], dirty=false, editNo=0, selected=-1, busy=false, requestId=null, pendingSave=null;
const clone=obj=>JSON.parse(JSON.stringify(obj));
function rpc(method,...args){return window.ScriptoriumLogin.rpc(method,...args)}
function status(s,err=false){$('save-status').textContent=s;$('save-status').style.color=err?'#a23b25':''}
function markDirty(review=true){editNo++;dirty=true;requestId=null;if(review){p.reviewed=false;$('reviewed').checked=false}status('Alterações não salvas');$('preview-status').textContent='Prévia desatualizada. Atualize antes de imprimir.';ScriptoriumAutosave.changed();refreshReviewStatus();if(review||!p.reviewed||p.kind!=='poesia'&&!p.readingsApproved)for(const header of $('preview').querySelectorAll('.se-running'))if(!header.querySelector('.se-draft'))header.append(element('span','Rascunho · conferir textos','se-draft'))}
function element(tag,text,css){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(css)e.className=css;return e}
function propLabel(name,value,change,area=false){const l=element('label',name),i=element(area?'textarea':'input');i.value=value??'';if(area)i.rows=6;i.addEventListener('input',()=>change(i.value));l.append(i);return l}
function button(label,action,title){const b=element('button',label);b.type='button';if(title){b.title=title;b.setAttribute('aria-label',title)}b.addEventListener('click',action);return b}
function syncConflictSave(){const b=$('save');if(b.textContent.trim()!=='Salvar')b.textContent='Salvar';b.dataset.saveCopy='false';}
function setBusy(on){busy=on;syncConflictSave();$('editor').inert=on;$('save').disabled=on||!p;$('new').disabled=on;$('open-json').disabled=on;$('download').disabled=on||!p;for(const b of $('project-list').querySelectorAll('button'))b.disabled=on}
function allowLeave(){return ScriptoriumAutosave.allowLeave()}
function template(kind){const t=MODELS[kind];return {schema:1,kind,title:t[0],parish:'',date:'',time:'',celebrant:'',readingMode:t[1],theme:'azul',fontSize:11,format:'a5',columns:1,editorialStyle:'classico',readingsApproved:false,reviewed:false,blocks:t[2].flatMap(title=>[{kind:'section',title,text:'',state:'ready'},...(title==='Liturgia da Palavra'?['Primeira leitura','Salmo responsorial','Aclamação ao Evangelho','Evangelho'].map(s=>({kind:'reading',title:s,text:'',state:'pending'})):[{kind:title.includes('Poemas')?'poem':'text',title,text:'',state:'pending'}])])}}
function normalize(o){if(!o||o.schema!==1||!Object.hasOwn(MODELS,o.kind)||!Array.isArray(o.blocks)||o.blocks.length>300||o.blocks.some(b=>!b||!Object.hasOwn(LABELS,b.kind)||typeof b.title!=='string'||typeof b.text!=='string'))throw new Error('Arquivo de projeto inválido.');o=clone(o);o.format=['a5','a4','folheto'].includes(o.format)?o.format:'a5';o.columns=o.format==='folheto'?3:o.format==='a5'?1:Math.min(2,Math.max(1,Number(o.columns)||1));o.editorialStyle=['classico','mariano','folheto'].includes(o.editorialStyle)?o.editorialStyle:'classico';return o}
function renderList(){window.ScriptoriumProjects.render();}
function openProject(data,id=null,v=0,isDirty=true){ScriptoriumAutosave.beforeOpen();if($('projects-dialog').open)$('projects-dialog').close();p=normalize(data);const promises=window.ScriptoriumMissalCore.ensureBaptismPromises(p);p=promises.project;const penitential=window.ScriptoriumMissalCore.ensurePenitentialConclusion(p);p=penitential.project;isDirty=isDirty||promises.changed||penitential.changed;projectId=id;version=v;selected=-1;dirty=isDirty;editNo++;requestId=null;pendingSave=null;for(const k of FIELDS){const el=$(k);if(el.type==='checkbox')el.checked=!!p[k];else el.value=String(p[k]??'')}$('kind').value=p.kind;$('kind').disabled=false;syncColumns();resetDay();renderFontLabels();frameSync();renderBlocks();renderList();$('editor').hidden=false;$('preview-pane').hidden=false;setBusy(false);status(penitential.changed?'Conclusão do Ato Penitencial inserida. Confira e salve.':promises.changed?'Promessas batismais padrão inseridas. Confira e salve.':isDirty?(id?'Alterações pendentes no projeto':'Novo rascunho, ainda não salvo'):'Projeto salvo no Drive');ScriptoriumAutosave.afterOpen(isDirty);syncConflictSave();window.ScriptoriumEditorTabs?.reset(p.kind);window.ScriptoriumMissalPanel?.projectChanged();preview(false)}
function syncColumns(){const fmt=p.format;for(const opt of $('columns').options)opt.disabled=fmt==='folheto'?opt.value!=='3':fmt==='a5'?opt.value!=='1':opt.value==='3';p.columns=fmt==='folheto'?3:fmt==='a5'?1:Math.min(2,Math.max(1,Number(p.columns)||1));$('preview-fold').disabled=$('print-fold').disabled=fmt==='a4';$('columns').value=String(p.columns)}
function editorBlockName(b){
 const title=String(b.title||'').trim();
 if(b.slot==='liturgy:eucharistic-prayer:omit-booklet')return 'Oração Eucarística omitida do livreto';
 if(b.slot==='liturgy:commentary:initial')return title||'Comentário Inicial';
 if(b.slot==='liturgy:commentary:word')return title||'Monição da Liturgia da Palavra';
 if(b.slot==='liturgy:catechesis')return title||'Catequese';
 if(b.slot==='liturgy:intercessions')return title||'Preces dos Fiéis';
 if(b.kind!=='dialogue')return title||'Sem título';
 if(b.slot?.startsWith('liturgy:initial-greeting:'))return 'Saudação Inicial';if(b.slot?.startsWith('liturgy:final-blessing:'))return 'Bênção final';if(b.slot?.startsWith('liturgy:final-dismissal:'))return 'Despedida';
 if(b.slot==='liturgy:penitential-conclusion')return 'Conclusão do Ato Penitencial';
 const labels={
  'missal:communion:intro':'Convite ao Pai-Nosso',
  'missal:communion:lord':'Pai-Nosso',
  'missal:communion:peace':'Rito da Paz',
  'missal:communion:lamb':'Cordeiro de Deus',
  'missal:communion:invitation':'Convite à Comunhão',
  'missal:communion:post':'Oração depois da Comunhão'
 };
 if(b.slot==='missal:communion:intro'&&title==='Rito da Comunhão')return labels[b.slot];
 if(title)return title;
 return (Object.hasOwn(labels,b.slot)?labels[b.slot]:null)||(/^missal:oe-[a-z0-9-]+:depois-santo$/.test(b.slot||'')?'Continuação da Oração Eucarística':'Sem título');
}
// Presentation only: section headings in the existing flat project array remain
// the source of truth for order, persistence, preview and PDF.
const sectionPanelIds=['initial-comment-panel','greeting-panel','missal-panel','communion-panel','final-rite-panel','editorial-ai-panel'];
let sectionUiProject=null,sectionAiTarget=null,sectionUiCards=new Map(),sectionActive=null,sectionParking=null,sectionLastIndex=-1;
const sectionNorm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
const sectionKnown=new Set(Object.values(MODELS).flatMap(x=>x[2].map(sectionNorm)));
function sectionAiType(block){
 if(!block||block.kind!=='section'||p?.kind==='poesia')return '';
 const t=sectionNorm(block.title);
 if(t==='ritos iniciais')return 'initial';
 if(t==='liturgia da palavra')return 'word';
 if(/^(?:preces dos fieis|oracao dos fieis|oracao universal|preces e liturgia eucaristica)$/.test(t))return 'intentions';
 if(/^catequese(?: eucaristica)?$/.test(t))return 'catechesis';
 if(/^rito (?:da|de) comunhao$/.test(t)||!sectionKnown.has(t)&&!/^liturgia eucaristica|^ritos? (?:do |da |de |fina)|^bencao|^renovacao das promessas/.test(t))return 'thanksgiving';
 return '';
}
const sectionAiLabels={initial:'Comentário inicial',word:'Monição da Palavra',intentions:'Preces dos fiéis',catechesis:'Catequese',thanksgiving:'Reflexão pastoral'};
function sectionBounds(block){
 const i=p.blocks.indexOf(block);if(i<0||block.kind!=='section')return null;
 let end=i+1;while(end<p.blocks.length&&p.blocks[end].kind!=='section')end++;
 return {start:i,end};
}
function sectionAt(index){for(let i=Math.min(index,p.blocks.length-1);i>=0;i--)if(p.blocks[i].kind==='section')return p.blocks[i];return null;}
function sectionInsert(section,kind,newSection=false){
 if(!p||busy||pendingSave||p.blocks.length>=300)return status('Aguarde a gravação ou confira o limite de 300 blocos.',true);
 const range=sectionBounds(section);if(!range)return status('A seção não está mais no projeto.',true);
 const at=range.end,block={kind:newSection?'section':kind,title:'',text:'',state:newSection?'ready':'pending'};p.blocks.splice(at,0,block);selected=at;if(newSection)sectionActive=block;markDirty();renderBlocks();if(newSection)sectionShowPosition();
}
function sectionMove(i,dir){
 const current=p.blocks[i],r=sectionBounds(current);if(!r)return;
 const sections=p.blocks.filter(b=>b.kind==='section'),other=sections[sections.indexOf(current)+dir],o=sectionBounds(other||{});if(!o)return;
 const left=dir<0?o:r,right=dir<0?r:o,original=p.blocks;
 const next=[...original.slice(0,left.start),...original.slice(right.start,right.end),...original.slice(left.start,left.end),...original.slice(right.end)];
 if(p.kind!=='poesia'&&window.ScriptoriumMissalCore){const before=window.ScriptoriumMissalCore.eucharisticSequence(original),after=window.ScriptoriumMissalCore.eucharisticSequence(next);if(!before.changed&&!before.errors.length&&(after.changed||after.errors.length)){status('Este movimento separaria a Oração Eucarística ou o Rito da Comunhão. Mantenha a sequência litúrgica.',true);return}}
 p.blocks=next;selected=next.indexOf(current);markDirty();renderBlocks();
}
function sectionUiBegin(target){
 const same=sectionUiProject===p;const title=$('section-workspace-title');if(title)title.textContent=p.kind==='poesia'?'Sequência do livro':'Sequência da celebração';
 if(!sectionParking){sectionParking=element('div');sectionParking.id='section-config-parking';sectionParking.hidden=true;target.before(sectionParking)}
 if(!same){sectionActive=null;sectionLastIndex=-1;sectionUiProject=p;window.ScriptoriumAiUI?.resetSectionCache();}
 else if(sectionActive&&sectionActive!=='leading'&&!p.blocks.includes(sectionActive)){
  // Some liturgical helpers return new block objects. Re-find the section
  // only when its name is still unambiguous, otherwise return to overview.
  const names=p.blocks.filter(b=>b.kind==='section'&&sectionNorm(b.title)===sectionNorm(sectionActive.title));
  sectionActive=names.length===1?names[0]:null;
 }
 for(const id of sectionPanelIds){const panel=$(id);if(panel)sectionParking.append(panel)}
 sectionUiCards=new Map();
 const prev=sectionAiTarget,first=p.blocks.find(b=>sectionAiType(b))||null;
 const next=same&&p.blocks.includes(prev)&&sectionAiType(prev)?prev:first;
 if(next!==prev||!same||$('editorial-ai-type')?.value!==sectionAiType(next)){
  sectionAiTarget=next;window.ScriptoriumAiUI?.adoptSection(same?prev:null,next,false);
 }
}
function sectionAiOpen(section,host){
 if(!p.blocks.includes(section)||!sectionAiType(section))return;
 if(window.ScriptoriumAiUI?.isGenerating()&&sectionAiTarget!==section){status('Gemini está gerando em outra seção. Aguarde o rascunho.',true);return}
 const old=sectionAiTarget;sectionAiTarget=section;
 if(old!==section||$('editorial-ai-type').value!==sectionAiType(section))window.ScriptoriumAiUI?.adoptSection(old,section,true);
 const panel=$('editorial-ai-panel'),wasOpen=panel.open;host.append(panel);panel.open=true;if(wasOpen)window.ScriptoriumAiUI?.openSection();
 panel.scrollIntoView({block:'nearest'});
}
function sectionShowPosition(){
 const pane=$('editor-tab-panels');if(pane)pane.scrollTop=0;
 if(matchMedia('(max-width:1000px)').matches){
  // Keep the tabs in view when entering another section from low down.
  const workspace=$('workspace');if(workspace)window.scrollTo({top:Math.max(0,workspace.getBoundingClientRect().top+scrollY),behavior:'auto'});
 }
}
function sectionOverview(){sectionActive=null;sectionLastIndex=-1;sectionDisplay();sectionShowPosition();$('add-block')?.focus({preventScroll:true});}
function sectionEnter(key){sectionActive=key;sectionDisplay();sectionShowPosition();const card=sectionUiCards.get(key);card?.querySelector('summary')?.focus({preventScroll:true});}
function sectionDisplay(){
 const keys=[...sectionUiCards.keys()],active=keys.includes(sectionActive)?sectionActive:null;sectionActive=active;
 const detail=active!==null;sectionLastIndex=detail?keys.indexOf(active):-1;
 for(const [key,card] of sectionUiCards){card.hidden=detail&&key!==active;card.open=detail&&key===active;card.querySelector('summary').setAttribute('aria-label',(detail?'Seção ativa: ':'')+card.querySelector('.sc-section-title').textContent);}
 $('section-toggle-all').hidden=!detail;$('add-block').hidden=detail;
 $('section-prev').hidden=$('section-next').hidden=!detail;
 $('section-prev').disabled=!detail||sectionLastIndex===0;$('section-next').disabled=!detail||sectionLastIndex===keys.length-1;
 $('section-progress').textContent=detail?'Seção '+(sectionLastIndex+1)+' de '+keys.length:keys.length+' '+(keys.length===1?'seção':'seções');
 const hint=$('section-workspace-hint');hint.textContent=detail?'Configure somente esta seção. Volte à sequência ou avance para a próxima.':'Escolha uma seção para editar. A ordem acompanha o livreto.';
}
function sectionAddGlobal(){
 if(!p||busy||pendingSave||p.blocks.length>=300)return status('Aguarde a gravação ou confira o limite de 300 blocos.',true);
 const b={kind:'section',title:'',text:'',state:'ready'};p.blocks.push(b);selected=p.blocks.length-1;sectionActive=b;markDirty();renderBlocks();sectionShowPosition();
}
function sectionUiFinish(target){
 const rows=[...target.children];target.replaceChildren();
 let group=null,number=0;
 function createGroup(section,start,end){
  const total=end-start-(section?1:0),wrap=element('details',undefined,'sc-section-card'),summary=element('summary',undefined,'sc-section-summary'),num=element('span',section?String(++number).padStart(2,'0'):'—','sc-section-number'),label=element('span',section?(section.title.trim()||'Nova seção'):'Antes da primeira seção','sc-section-title'),count=element('span',total+' '+(total===1?'bloco':'blocos'),'sc-section-count');
  summary.append(num,label,count);wrap.append(summary);wrap.dataset.sectionGroup=String(start);
  const key=section||'leading';wrap.open=false;summary.addEventListener('click',e=>{e.preventDefault();if(sectionActive===key)sectionOverview();else sectionEnter(key)});
  const body=element('div',undefined,'sc-section-body'),config=element('div',undefined,'sc-section-config'),list=element('div',undefined,'sc-section-blocks');body.append(config,list);wrap.append(body);target.append(wrap);
  sectionUiCards.set(key,wrap);
  return {section,wrap,config,list,start,end};
 }
 for(let i=0;i<rows.length;i++){
  const b=p.blocks[i];
  if(b.kind==='section'||!group){let end=i+1;while(end<p.blocks.length&&p.blocks[end].kind!=='section')end++;group=createGroup(b.kind==='section'?b:null,i,end)}
  group.list.append(rows[i]);
  if(b.kind==='section'){
   const config=group.config,t=sectionNorm(b.title),section=b;
   const unique=(id)=>$(id)?.parentElement===sectionParking?$(id):null;
   let collectControls=null;
   if(t==='ritos iniciais'){
    const controls=element('div',undefined,'sc-section-shortcuts');
    controls.append(button('Liturgia do dia / coleta',()=>window.ScriptoriumEditorTabs?.show('liturgia')),button('Inserir coleta selecionada',()=>{if(!$('day-options').hidden&&$('day-authorized').checked&&$('day-celebration').value!=='')$('insert-collect').click();else{window.ScriptoriumEditorTabs?.show('liturgia');status('Consulte e autorize a celebração para inserir a coleta.')}}));collectControls=controls;
    for(const id of ['initial-comment-panel','greeting-panel']){const panel=unique(id);if(panel)config.append(panel)}
   }
   if(t==='liturgia da palavra')config.append(button('Consultar e importar leituras',()=>window.ScriptoriumEditorTabs?.show('liturgia')));
   if(t==='liturgia eucaristica'){const panel=unique('missal-panel');if(panel)config.append(panel);config.append(button('Omitir oração / revisão final',()=>window.ScriptoriumEditorTabs?.show('revisao')))}
   if(/^rito (?:da|de) comunhao$/.test(t)){const panel=unique('communion-panel');if(panel)config.append(panel)}
   if(/^(?:ritos finais|bencao nupcial e ritos finais|ritos conclusivos)$/.test(t)){const panel=unique('final-rite-panel');if(panel)config.append(panel)}
   const type=sectionAiType(section),aiHost=element('div',undefined,'sc-section-ai-host');
   if(type){const open=button('IA · '+sectionAiLabels[type],()=>sectionAiOpen(section,aiHost));open.classList.add('sc-section-ai');if(type==='initial'||type==='word')config.prepend(open,aiHost);else config.append(open,aiHost);if(sectionAiTarget===section&&$('editorial-ai-panel').open)aiHost.append($('editorial-ai-panel'))}
   if(collectControls)config.append(collectControls);
   const tools=element('div',undefined,'sc-section-actions'),select=element('select');select.className='sc-section-kind';select.setAttribute('aria-label','Tipo de bloco nesta seção');for(const [key,value] of Object.entries(LABELS))if(key!=='section')select.append(new Option(value,key));select.value='text';
   const add=button('Adicionar texto',()=>sectionInsert(section,select.value));add.classList.add('sc-section-add');select.addEventListener('change',()=>{add.textContent='Adicionar '+LABELS[select.value].toLowerCase()});
   const newSection=button('Nova seção após esta',()=>sectionInsert(section,'section',true));newSection.classList.add('sc-section-new');
   const songs=button('Cantos do repertório',()=>{const r=sectionBounds(section);if(!r)return;selected=r.end-1;$('songs-entry').click()});songs.classList.add('sc-section-songs');
   tools.append(element('span','Adicionar conteúdo à seção:','sc-section-action-label'),select,add,songs,newSection);group.wrap.querySelector('.sc-section-body').append(tools);
  }
 }
 $('section-toggle-all').onclick=sectionOverview;$('section-prev').onclick=()=>{const k=[...sectionUiCards.keys()][sectionLastIndex-1];if(k)sectionEnter(k)};$('section-next').onclick=()=>{const k=[...sectionUiCards.keys()][sectionLastIndex+1];if(k)sectionEnter(k)};sectionDisplay();
}

function renderBlocks(){refreshReviewStatus();const target=$('block-list');sectionUiBegin(target);window.ScriptoriumAiUI?.refresh();target.replaceChildren();p.blocks.forEach((b,i)=>{const box=element('article',undefined,'block'+(b.kind==='section'?' section-block':''));const label=element('span',(i+1)+' · '+LABELS[b.kind]+'  ·  '+(b.kind==='section'?'':window.ScriptoriumMissalCore.bookletOmissionActive(p)&&window.ScriptoriumMissalCore.omittedEucharisticText(b)?'Não impresso':b.state==='ready'?'Conferido':'Pendente'),'tag '+(b.state==='ready'?'ready':'pending'));const tools=element('div',undefined,'block-tools');tools.append(button(selected===i?'Recolher':'Editar',()=>{selected=selected===i?-1:i;renderBlocks()}),button('↑',()=>move(i,-1),'Mover bloco acima'),button('↓',()=>move(i,1),'Mover bloco abaixo'),button('×',()=>{if(b.kind==='section'?confirm('Remover apenas o título desta seção? Os blocos ficarão no livreto.'):(!b.text||confirm('Remover este bloco?'))){p.blocks.splice(i,1);selected=-1;markDirty();renderBlocks()}},'Remover bloco'));const head=element('div',undefined,'block-head');head.append(label,tools);box.append(head);if(selected!==i)box.append(element('h3',editorBlockName(b)));else{let change=(k,v)=>{b[k]=v;if(b.kind!=='section')b.state='pending';markDirty();if(b.kind!=='section'){let check=box.querySelector('input[type=checkbox]');if(check)check.checked=false}};const name=editorBlockName(b);if(name!=='Sem título'&&name!==b.title)box.append(element('h3',name));const titleField=propLabel('Título no livreto (opcional)',b.title,v=>change('title',v));box.append(titleField);if(b.kind==='section'){const prior=b.title;titleField.querySelector('input').addEventListener('blur',()=>{if(p?.blocks.includes(b)&&prior!==b.title)renderBlocks()})}if(b.kind!=='section'){if(b.kind==='reading')box.append(propLabel('Referência bíblica',b.ref,v=>change('ref',v)));if(b.kind==='song'||b.kind==='poem')box.append(propLabel('Autor',b.author,v=>change('author',v)));if(b.kind==='song'||b.kind==='reading')box.append(propLabel(b.kind==='song'?'Refrões / respostas (uma linha por trecho)':'Refrão (trecho presente no texto)',b.refrain,v=>change('refrain',v),true));box.append(propLabel('Opção / etiqueta lateral',b.option,v=>change('option',v)),propLabel('Texto',b.text,v=>change('text',v),true),propLabel('Fonte / autorização',b.source,v=>change('source',v)));const l=element('label',undefined,'check'),c=element('input');c.type='checkbox';c.checked=b.state==='ready';c.onchange=()=>{if(c.checked&&!b.text.trim()){c.checked=false;status('Insira o conteúdo antes de conferir.',true);return}b.state=c.checked?'ready':'pending';markDirty();label.textContent=(i+1)+' · '+LABELS[b.kind]+'  ·  '+(c.checked?'Conferido':'Pendente')};l.append(c,document.createTextNode('Texto conferido'));box.append(l)}}target.append(box)});sectionUiFinish(target)}
function move(i,dir){if(p.blocks[i]?.kind==='section')return sectionMove(i,dir);let j=i+dir;if(j<0||j>=p.blocks.length)return;const next=p.blocks.slice();[next[i],next[j]]=[next[j],next[i]];if(p.kind!=='poesia'&&window.ScriptoriumMissalCore){const before=window.ScriptoriumMissalCore.eucharisticSequence(p.blocks),after=window.ScriptoriumMissalCore.eucharisticSequence(next);if(!before.changed&&!before.errors.length&&(after.changed||after.errors.length)){status('Este movimento separaria a Oração Eucarística ou o Rito da Comunhão. Mantenha a sequência litúrgica.',true);return}}p.blocks=next;selected=j;markDirty();renderBlocks()}
function collectChanges(k){let e=$(k);p[k]=e.type==='checkbox'?e.checked:['fontSize','columns'].includes(k)?Number(e.value):e.value;if(k==='format')syncColumns();if(['date','time','readingMode'].includes(k)){p.readingsApproved=false;$('readingsApproved').checked=false;for(const b of p.blocks)if(b.fromDaily)b.state='pending';resetDay();renderBlocks()}markDirty(!['reviewed','readingsApproved'].includes(k));if(k==='date'&&p.date&&p.readingMode==='dia')$('lookup-day').click()}
for(const k of FIELDS)$(k).addEventListener($(k).tagName==='INPUT'&&$(k).type==='text'?'input':'change',()=>collectChanges(k));
$('add-block').onclick=sectionAddGlobal;
for(const [k,n] of [['art','Arte sacra (PNG/JPG)'],['crest','Brasão / logotipo (PNG/JPG)'],['watermark','Marca-d’água (PNG/JPG)']]){let r=element('div',undefined,'art-row'),l=element('label',n),f=element('input');f.type='file';f.accept='image/png,image/jpeg';l.append(f);f.onchange=async()=>{let file=f.files[0];if(!file)return;if(!['image/png','image/jpeg'].includes(file.type)||file.size>650000){status('Use PNG ou JPEG de até 650 KB por imagem.',true);f.value='';return}try{p[k]=await new Promise((res,rej)=>{const reader=new FileReader();reader.onload=()=>res(String(reader.result));reader.onerror=rej;reader.readAsDataURL(file)});markDirty();preview(false)}catch{status('Falha ao ler imagem.',true)}finally{f.value=''}};r.append(l,button('Remover',()=>{delete p[k];markDirty();preview(false)}));$('art-inputs').append(r)}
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

// Header artwork is independent of book style. Each saved project's selection
// includes custom artwork (PNG), so it remains printable even without a library.
const FRAME_BUILTIN=[['auto','Automática pelo estilo'],['tile','Azulejos portugueses · acompanha a paleta'],['simple','Geométrica · acompanha a paleta'],['none','Sem moldura']];
const frameSelect=$('frame-choice'),framePreview=$('frame-preview'),frameNote=$('frame-status'),frameUpload=$('frame-upload'),frameFile=$('frame-file'),frameName=$('frame-name'),frameReload=$('frame-refresh');
let frameRows=[],frameAccount=null,frameProject=null,frameLoaded=false,frameTask=0;
function frameIdentity(){
 const account=ScriptoriumAutosave.identity();
 if(frameAccount!==account){frameAccount=account;frameTask++;frameRows=[];frameLoaded=false;frameName.value='';frameFile.value='';frameNote.textContent='';frameReload.disabled=frameSelect.disabled=frameUpload.disabled=false;}
 return account;
}
function frameValidCustom(id){return typeof id==='string'&&/^[a-f0-9]{64}$/.test(id)}
function frameImageValid(data){
 if(typeof data!=='string')return false;
 if(data.startsWith('data:image/svg+xml;base64,'))return frameSvgDataValid(data);
 return data.length<=870000&&/^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(data)
}
function frameSync(){
 if(!p)return;frameIdentity();
 if(frameProject!==p){frameProject=p;frameTask++;frameName.value='';frameFile.value='';frameNote.textContent=frameLoaded?'Acervo pessoal: '+frameRows.length+' de 24 molduras adicionadas.':'';frameReload.disabled=frameSelect.disabled=frameUpload.disabled=false;}
 const current=p.frame?.id||'auto';
 const options=FRAME_BUILTIN.map(([value,label])=>new Option(label,value));
 const rows=frameRows.slice();
 if(frameValidCustom(current)&&!rows.some(x=>x.id===current))rows.push({id:current,name:p.frame.name+' · salvo no projeto'});
 for(const row of rows)options.push(new Option(row.name,row.id));
 frameSelect.replaceChildren(...options);frameSelect.value=options.some(o=>o.value===current)?current:'auto';
 framePreview.hidden=false;framePreview.className='frame-preview';framePreview.removeAttribute('src');
 const f=p.frame||{},id=f.id||'auto';let src='';
 if(id==='tile'||id==='auto'&&p.kind!=='poesia'&&p.editorialStyle==='classico')src=window.ScriptoriumEditorial.frameArt(p.theme);
 else if(frameValidCustom(id)&&frameImageValid(f.data))src=f.data;
 if(src)framePreview.src=src;
 else framePreview.hidden=true;
}
async function frameList(force=false){
 if(!p||!frameIdentity()||busy)return;
 if(frameLoaded&&!force){frameSync();return}
 const project=p,account=frameAccount,task=++frameTask;
 frameNote.textContent='Consultando acervo pessoal…';
 frameReload.disabled=true;frameSelect.disabled=frameUpload.disabled=true;
 try{
  const result=await rpc('frameList');
  if(p!==project||account!==ScriptoriumAutosave.identity()||task!==frameTask)return;
  if(!Array.isArray(result.frames))throw Error('Resposta inválida.');
  frameRows=result.frames.filter(r=>frameValidCustom(r.id)&&typeof r.name==='string');frameLoaded=true;frameSync();
  frameNote.textContent='Acervo pessoal: '+frameRows.length+' de '+result.limit+' molduras adicionadas.';
 }catch(e){if(p===project&&account===ScriptoriumAutosave.identity()&&task===frameTask)frameNote.textContent='Não foi possível consultar o acervo pessoal. '+(e.message||'Tente novamente.')}
 finally{if(task===frameTask)frameReload.disabled=frameSelect.disabled=frameUpload.disabled=false;}
}
function frameChanged(){markDirty();frameSync();preview(false)}
frameSelect.onchange=async()=>{
 if(!p||busy||pendingSave)return frameSync();
 const id=frameSelect.value,account=frameIdentity(),project=p,task=++frameTask;
 if(id==='auto'){delete p.frame;frameChanged();return}
 if(['tile','simple','none'].includes(id)){p.frame={id};frameChanged();return}
 if(!frameValidCustom(id))return frameSync();
 if(p.frame?.id===id&&frameImageValid(p.frame.data))return frameSync();
 frameSelect.disabled=frameUpload.disabled=frameReload.disabled=true;frameNote.textContent='Carregando moldura…';
 try{
  const result=await rpc('frameGet',id),f=result.frame;
  if(p!==project||account!==ScriptoriumAutosave.identity()||task!==frameTask)return;
  if(busy||pendingSave)throw Error('Aguarde o salvamento e selecione novamente.');
  if(f?.id!==id||typeof f.name!=='string'||!frameImageValid(f.data))throw Error('Moldura inválida.');
  p.frame={id:f.id,name:f.name,data:f.data};frameNote.textContent='Moldura aplicada.';frameChanged();
 }catch(e){if(p===project&&account===ScriptoriumAutosave.identity()&&task===frameTask){frameNote.textContent=e.message||'Não foi possível aplicar a moldura.';frameSync();}}
 finally{if(task===frameTask)frameSelect.disabled=frameUpload.disabled=frameReload.disabled=false;}
};
async function frameInput(file){
 if(file?.type==='image/svg+xml'||file?.name?.toLowerCase().endsWith('.svg')){
  if(!file.size||file.size>2000000)throw Error('Use SVG de até 2 MB.');
  const bytes=new Uint8Array(await file.arrayBuffer());let raw;try{raw=new TextDecoder('utf-8',{fatal:true}).decode(bytes)}catch(_){throw Error('O SVG deve estar codificado em UTF-8.')}
  if(!frameSvgValidate(raw))throw Error('SVG não permitido. Exporte como formas e curvas autocontidas, sem scripts, links, imagens, fontes ou filtros externos.');
  const chunks=[];for(let i=0;i<bytes.length;i+=8192)chunks.push(String.fromCharCode(...bytes.subarray(i,i+8192)));
  const data='data:image/svg+xml;base64,'+btoa(chunks.join(''));
  if(!frameSvgDataValid(data))throw Error('SVG inválido.');
  // Decode in an image context, not SVG DOM; the original vector bytes are saved.
  const img=new Image();img.src=data;await img.decode().catch(()=>{throw Error('O navegador não conseguiu abrir o SVG. Verifique a exportação.')});
  return data;
 }
 return frameRaster(file);
}
async function frameRaster(file){
 if(!file||!['image/png','image/jpeg'].includes(file.type)||file.size>4000000)throw Error('Use SVG de até 2 MB ou PNG/JPG de até 4 MB.');
 const bmp=await createImageBitmap(file);
 try{
  if(!bmp.width||!bmp.height||bmp.width*bmp.height>24000000)throw Error('Imagem grande demais; exporte com até 24 megapixels.');
  const canvas=document.createElement('canvas');let scale=Math.min(1,2200/bmp.width,1400/bmp.height);
  for(let i=0;i<6;i++){
   canvas.width=Math.max(1,Math.round(bmp.width*scale));canvas.height=Math.max(1,Math.round(bmp.height*scale));
   const ctx=canvas.getContext('2d');ctx.drawImage(bmp,0,0,canvas.width,canvas.height);
   const data=canvas.toDataURL(file.type==='image/jpeg'?'image/jpeg':'image/png',.9);
   if(frameImageValid(data)&&data.length<=860000)return data;scale*=.78;
  }
  throw Error('Imagem complexa demais. Exporte uma moldura de até 650 KB.');
 }finally{bmp.close()}
}
frameUpload.onclick=async()=>{
 if(!p||busy||pendingSave)return;
 const account=frameIdentity(),project=p,task=++frameTask,name=frameName.value.trim(),file=frameFile.files[0];
 if(!name||name.length>100||/[<>\r\n]/.test(name)||!file){frameNote.textContent='Informe um nome e escolha uma moldura SVG, PNG ou JPG.';return;}
 frameSelect.disabled=frameUpload.disabled=frameReload.disabled=true;
 frameNote.textContent='Preparando e salvando a moldura no acervo pessoal…';
 try{
  const data=await frameInput(file);
  if(p!==project||account!==ScriptoriumAutosave.identity()||task!==frameTask)return;
  const r=await rpc('frameSave',{name,data}),f=r.frame;
  if(p!==project||account!==ScriptoriumAutosave.identity()||task!==frameTask)return;
  if(!frameValidCustom(f?.id)||typeof f.name!=='string'||!frameImageValid(f.data))throw Error('Acervo retornou uma moldura inválida.');
  frameRows=frameRows.filter(row=>row.id!==f.id).concat({id:f.id,name:f.name});
  frameFile.value='';frameName.value='';frameNote.textContent='Moldura salva no seu acervo.';
  if(!busy&&!pendingSave){p.frame={id:f.id,name:f.name,data:f.data};frameChanged();}
  else{frameNote.textContent+=' Aguarde o salvamento e selecione-a.';frameSync();}
 }catch(e){if(p===project&&account===ScriptoriumAutosave.identity()&&task===frameTask)frameNote.textContent=e.message||'Não foi possível salvar a moldura.'}
 finally{if(task===frameTask)frameSelect.disabled=frameUpload.disabled=frameReload.disabled=false;}
};
frameReload.onclick=()=>frameList(true);
$('tab-style').addEventListener('click',()=>frameList());
for(const id of ['theme','editorialStyle'])$(id).addEventListener('change',()=>{if(p){frameSync();preview(false)}});

const fontLabels={};
function renderFontLabels(){for(const [k,v] of Object.entries(fontLabels))v.textContent=p?.[k]?.name||'Fonte do estilo editorial'}
for(const [k,n] of [['fontTitle','Fonte dos títulos'],['fontBody','Fonte do corpo do texto']]){
 const r=element('div',undefined,'art-row'),l=element('label',n),f=element('input');f.type='file';f.accept='.ttf,.otf';f.setAttribute('aria-label',n);const hint=element('span','Fonte do estilo editorial','status');fontLabels[k]=hint;l.append(hint,f);
 f.onchange=async()=>{let file=f.files[0];if(!file)return;try{const ext=file.name.toLowerCase().split('.').pop();if(!['ttf','otf'].includes(ext)||file.size>1200000)throw Error('Use arquivo TTF ou OTF de até 1,2 MB.');const raw=await new Promise((ok,no)=>{const rd=new FileReader();rd.onload=()=>ok(String(rd.result));rd.onerror=no;rd.readAsDataURL(file)});let candidate={name:file.name.slice(0,120),data:'data:font/'+ext+';base64,'+raw.split(',')[1]};const old=p;await window.ScriptoriumEditorial.prepareFonts({[k]:candidate});if(old!==p)return;p[k]=candidate;renderFontLabels();markDirty();await preview(false)}catch(e){status(e.message||'Não foi possível carregar a fonte.',true)}finally{f.value=''}};
 r.append(l,button('Remover',()=>{delete p[k];renderFontLabels();markDirty();preview(false)}));$('font-inputs').append(r);
}
let previewRequest=0;
let fit=true;
function fitPreview(){const target=$('preview'),sheets=target.querySelectorAll('.se-side').length?target.querySelectorAll('.se-side'):target.querySelectorAll('.se-sheet');sheets.forEach(s=>s.style.zoom='1');if(fit&&sheets.length){const width=sheets[0].offsetWidth,canvas=target.querySelector('.se-output'),available=Math.max(140,canvas.clientWidth-26),scale=Math.min(1,available/width);sheets.forEach(s=>s.style.zoom=String(scale))}}
$('fit-preview').onclick=()=>{fit=!fit;$('fit-preview').querySelector('.action-label').textContent=fit?'Ajustar à tela':'Tamanho real';$('fit-preview').setAttribute('aria-pressed',String(fit));fitPreview()};
window.addEventListener('resize',fitPreview);
let day=null, dayToken=0;
function resetDay(){day=null;dayToken++;$('day-options').hidden=true;$('day-authorized').checked=false;$('collect-status').textContent='';$('lookup-day').disabled=p.readingMode==='manual';$('day-status').textContent=p.readingMode==='manual'?'Insira e confirme as leituras próprias.':'Escolha a data e consulte as celebrações.';$('liturgia-box').hidden=p.kind==='poesia'}
function presentDay(c){$('day-choices').replaceChildren();for(const [i,r] of c.readings.entries()){const l=element('label',r.label),sl=element('select');sl.dataset.index=i;sl.setAttribute('aria-label',r.label);r.options.forEach((o,j)=>sl.append(new Option(o.ref+(o.title?' · '+o.title:''),j)));l.append(sl);$('day-choices').append(l)}}
$('lookup-day').onclick=async()=>{if(!p.date)return $('day-status').textContent='Informe a data.';const date=p.date,t=++dayToken;$('lookup-day').disabled=true;$('day-status').textContent='Consultando…';try{const d=await rpc('getDailyReadings',date,false);if(t!==dayToken||p.date!==date)return;day=d;$('day-celebration').replaceChildren(new Option('Selecione a celebração',''));d.celebrations.forEach((c,i)=>$('day-celebration').append(new Option(c.title+' · '+c.color,i)));$('day-choices').replaceChildren();$('day-options').hidden=false;$('day-status').textContent='Confira a celebração correspondente à data e ao horário.';if(d.celebrations.length===1){$('day-celebration').value='0';const c=d.celebrations[0];presentDay(c);if(p.liturgyDate!==date||!p.celebration){p.celebration={id:c.id,title:c.title,color:c.color};p.liturgyDate=date;markDirty(false);preview(false)}}}catch(e){if(t===dayToken)$('day-status').textContent=e.message}finally{if(t===dayToken)$('lookup-day').disabled=p.readingMode==='manual'}};
$('day-celebration').onchange=()=>{const v=$('day-celebration').value;if(v==='')return $('day-choices').replaceChildren();presentDay(day.celebrations[Number(v)])};
async function importDay(full){if(!day||day.date!==p.date||$('day-celebration').value==='')return $('day-status').textContent='Consulte e selecione uma celebração.';if(full&&!$('day-authorized').checked)return $('day-status').textContent='Confirme a autorização para importar os textos.';const date=p.date,token=dayToken,idx=Number($('day-celebration').value),choice=Array.from($('day-choices').querySelectorAll('select')).map(e=>Number(e.value));const c=day.celebrations[idx];if(!c.readings.length||choice.length!==c.readings.length)return $('day-status').textContent='Conjunto de leituras incompleto.';try{let row=c,stamp=editNo,snapshot=p;if(full){let d=await rpc('getDailyReadings',date,true);if(token!==dayToken||date!==p.date||snapshot!==p||stamp!==editNo||$('day-celebration').value!==String(idx))return;row=d.celebrations.find(x=>x.id===c.id&&x.title===c.title);if(!row||row.readings.length!==c.readings.length||row.readings.some((r,i)=>r.label!==c.readings[i].label||!r.options[choice[i]]||r.options[choice[i]].ref!==c.readings[i].options[choice[i]]?.ref))throw Error('As opções da fonte mudaram. Consulte novamente.')}let block=row.readings.map((r,i)=>{let o=r.options[choice[i]];if(!o)throw Error('Seleção inválida.');return {kind:'reading',title:r.label,text:full?[o.refrain,o.text].filter(Boolean).join('\n\n'):'',...(full&&typeof o.refrain==='string'&&o.refrain.trim()?{refrain:o.refrain}:{}),ref:o.ref,source:'API Liturgia Diária V3 · '+date+' · conferir CNBB',state:'pending',fromDaily:true,sourceDate:date}});let at=p.blocks.findIndex(b=>b.kind==='section'&&(b.title==='Liturgia da Palavra'||b.slot==='palavra'));if(at<0)throw Error('Crie uma seção Liturgia da Palavra antes de inserir.');let end=at+1;while(end<p.blocks.length&&p.blocks[end].kind!=='section')end++;const old=p.blocks.slice(at+1,end);if(old.some(b=>b.kind==='reading'&&b.text.trim())&&!confirm('Substituir as leituras atuais desta seção? Outros blocos serão mantidos.'))return;const kept=old.filter(b=>b.kind!=='reading');p.blocks.splice(at+1,end-at-1,...kept.filter(b=>b.slot==="liturgy:commentary:word"),...block,...kept.filter(b=>b.slot!=="liturgy:commentary:word"));p.celebration={id:c.id,title:c.title,color:c.color};p.liturgyDate=date;let collectNote='';if(full){try{const form=window.ScriptoriumMissalCore.collectFormulary(row,date,c);p.blocks=window.ScriptoriumMissalCore.insertCollect(p.blocks,form).blocks;collectNote=' Coleta da celebração incluída.';$('collect-status').textContent=collectNote;}catch(err){collectNote=' Coleta: '+err.message;$('collect-status').textContent=collectNote;}}p.readingsApproved=false;$('readingsApproved').checked=false;selected=-1;markDirty();renderBlocks();preview(false);$('day-status').textContent='Leituras importadas para revisão. Confirme com o celebrante.'+collectNote}catch(e){$('day-status').textContent=e.message}}
$('insert-refs').onclick=()=>importDay(false);$('insert-texts').onclick=()=>importDay(true);
$('insert-collect').onclick=async()=>{
 const out=$('collect-status'),button=$('insert-collect');
 if(!p||busy||!day||day.date!==p.date||$('day-celebration').value==='')return out.textContent='Consulte e selecione a celebração na aba Liturgia.';
 if(!$('day-authorized').checked)return out.textContent='Confirme a autorização de importação.';
 const snapshot=p,stamp=editNo,token=dayToken,date=p.date,idx=$('day-celebration').value,c=day.celebrations[Number(idx)];
 if(!c)return out.textContent='Selecione a celebração.';
 if(p.liturgyDate===date&&p.celebration?.id&&p.celebration.id!==c.id)return out.textContent='A liturgia salva corresponde a outra celebração. Importe os textos da celebração correta antes.';
 button.disabled=true;out.textContent='Consultando a coleta da celebração…';
 try{
  const d=await rpc('getDailyReadings',date,true);
  if(p!==snapshot||editNo!==stamp||dayToken!==token||p.date!==date||$('day-celebration').value!==idx||!$('day-authorized').checked)throw Error('A seleção mudou. Tente novamente.');
  if(d.date!==date)throw Error('Data da fonte divergente.');
  const row=d.celebrations.find(x=>x.id===c.id&&x.title===c.title),form=window.ScriptoriumMissalCore.collectFormulary(row,date,c);
  const result=window.ScriptoriumMissalCore.insertCollect(p.blocks,form);p.blocks=result.blocks;p.celebration={id:c.id,title:c.title,color:c.color};p.liturgyDate=date;selected=result.selected;markDirty();renderBlocks();preview(false);out.textContent='Coleta inserida ao final dos Ritos Iniciais. Confira no Missal e salve.';
 }catch(e){out.textContent=e.message}finally{button.disabled=false}
};

function finalErrors(project=p){const omission=window.ScriptoriumMissalCore.bookletOmissionProjection(project);project=omission.project;const errs=[...omission.errors];if(!project.reviewed)errs.push('Confirme a revisão geral.');if(!project.title?.trim()||(project.kind!=='poesia'&&(!project.parish?.trim()||!project.date)))errs.push('Preencha os dados da celebração.');if(project.kind!=='poesia'&&!project.readingsApproved)errs.push('Confirme os ritos e as leituras.');if(!project.blocks.length)errs.push('Adicione conteúdo ao documento.');for(const [i,b] of project.blocks.entries()){const name='Bloco '+(i+1)+' · '+editorBlockName(b);if(b.kind==='section'?(!b.title.trim()||i===project.blocks.length-1||project.blocks[i+1].kind==='section'):(!b.text.trim()||/^\[(?:Texto a inserir e conferir|Fórmula da celebração a conferir no editor)\]$/iu.test(b.text.trim())))errs.push(name+': sem conteúdo; preencha ou remova se for opcional.');else if(b.kind!=='section'&&b.state!=='ready')errs.push(name+': texto pendente de conferência.');}if(project.blocks.some(b=>b.fromDaily&&b.sourceDate!==project.date))errs.push('Há textos litúrgicos de outra data.');if(project.blocks.some(b=>!window.ScriptoriumMissalCore.collectMatches(b,project)))errs.push('A coleta não corresponde à celebração atual. Atualize-a na aba Liturgia.');if(project.blocks.some(b=>!window.ScriptoriumMissalCore.finalRiteMatches(b,project)))errs.push('A bênção ou despedida própria pertence a outra celebração. Atualize os Ritos Finais.');if(project.blocks.some(b=>typeof b.slot==='string'&&b.slot.startsWith('missal:')&&b.sourceDate&&b.sourceDate!==project.date))errs.push('Há texto litúrgico de outra data. Reinsira ou confira o formulário e as fórmulas.');return errs}

function reviewCandidate(project){const core=window.ScriptoriumMissalCore,omit=core.bookletOmissionActive(project);return {...project,blocks:project.blocks.map(b=>b.kind==='section'||omit&&core.omittedEucharisticText(b)?b:{...b,state:'ready'})}}
function reviewMessage(message,errors=[]){const box=$('review-status');box.replaceChildren(element('p',message));if(errors.length){const list=element('ul');for(const error of [...new Set(errors)])list.append(element('li',error));box.append(list)}}
function refreshReviewStatus(){if(!p)return;const core=window.ScriptoriumMissalCore;$('omit-eucharistic-wrap').hidden=!core.bookletOmissionAvailable(p);$('omit-eucharistic').checked=core.bookletOmissionActive(p);const errors=finalErrors(reviewCandidate(p)),ordinary=finalErrors();if(errors.length)reviewMessage('Confira as pendências antes de aplicar:',errors);else if(!ordinary.length)reviewMessage('Textos conferidos. A prévia final será exibida sem a marca de rascunho.');else reviewMessage('Tudo preenchido. Clique em Aplicar revisão para concluir a conferência.');}
$('omit-eucharistic').onchange=()=>{
 if(!p||busy)return;
 try{
  const result=window.ScriptoriumMissalCore.setBookletOmission(p,$('omit-eucharistic').checked);
  p.blocks=result.blocks;selected=-1;markDirty();renderBlocks();preview(false);
 }catch(e){$('omit-eucharistic').checked=window.ScriptoriumMissalCore.bookletOmissionActive(p);reviewMessage('Não foi possível alterar a opção:',[e.message])}
};
$('apply-review').onclick=async()=>{
 if(!p||busy)return;
 const project=p,stamp=editNo,button=$('apply-review'),candidate=reviewCandidate(project),errors=finalErrors(candidate);
 if(errors.length){reviewMessage('Ainda não é possível concluir a revisão:',errors);return}
 button.disabled=true;reviewMessage('Verificando a ordem e os formulários litúrgicos…');
 try{
  const filtered=window.ScriptoriumMissalPreview?await window.ScriptoriumMissalPreview(project):{project,warnings:[],errors:[]};
  if(project!==p||stamp!==editNo)return;
  const missing=[...filtered.errors,...finalErrors(reviewCandidate(filtered.project))];
  if(missing.length){reviewMessage('Ainda não é possível concluir a revisão:',missing);return}
  project.blocks=candidate.blocks;markDirty(false);renderBlocks();
  reviewMessage('Revisão aplicada. Salve o projeto para conservar a conferência.');
  window.ScriptoriumEditorTabs?.mode('preview',{refresh:false});
  await new Promise(resolve=>requestAnimationFrame(resolve));
  if(project===p)await preview(true);
 }catch(e){reviewMessage('Não foi possível aplicar a revisão:',[e.message||'Tente novamente.'])}
 finally{button.disabled=false}
};
async function preview(final,impose=false,forceDraft=false){const strict=final===true;if(!p)return false;if(!final&&!impose&&window.ScriptoriumEditorTabs&&!window.ScriptoriumEditorTabs.shouldRenderPreview()){previewRequest++;$('preview-status').textContent='Abra a prévia para atualizar a composição.';return false;}const token=++previewRequest,stamp=editNo,snapshot=p;const target=$('preview');if(final){let errs=finalErrors();if(errs.length){$('preview-status').textContent=errs.join(' ');return false}}try{const filtered=window.ScriptoriumMissalPreview?await window.ScriptoriumMissalPreview(snapshot):{project:snapshot,warnings:[],errors:[]};if(token!==previewRequest||snapshot!==p||stamp!==editNo)return false;if(strict&&filtered.errors.length){$('preview-status').textContent=filtered.errors.join(' ');return false}final=!forceDraft&&!finalErrors().length&&!filtered.errors.length&&!finalErrors(filtered.project).length;if(strict&&!final){$('preview-status').textContent=[...finalErrors(filtered.project),...filtered.errors].join(' ')||'Há pendências na revisão.';return false}await window.ScriptoriumEditorial.prepareFonts(filtered.project);if(token!==previewRequest||snapshot!==p||stamp!==editNo)return false;const r=window.ScriptoriumEditorial.render(filtered.project,target,{format:p.format,columns:p.columns,editorialStyle:p.editorialStyle,final,impose});await Promise.all(Array.from(target.querySelectorAll('.se-tile-frame-art'),img=>img.decode().catch(()=>{throw new Error('Não foi possível carregar a moldura. Atualize a prévia e tente novamente.')})));if(token!==previewRequest||snapshot!==p||stamp!==editNo)return false;$('preview-status').textContent=(final?'Revisão final · ':'Rascunho · ')+(impose?(r?.sheets??'')+' folha(s), '+(r?.sides??'')+' face(s). ':(r?.pages??'')+' página(s). ')+[...(r?.warnings??[]),...filtered.warnings,...filtered.errors].join(' ');fitPreview();return !filtered.errors.length}catch(e){$('preview-status').textContent=e.message||'Erro na diagramação.';return false}}
$('refresh-preview').onclick=()=>preview(false);$('preview-fold').onclick=()=>preview(false,true);$('print-draft').onclick=async()=>{if(await preview(false,false,true)){window.print();await preview(false)}};
let pdfExporting=false;
async function downloadFinalPDF(fold){
 if(!p||pdfExporting)return;
 const project=p,stamp=editNo,controls=['print-final','print-fold','refresh-preview','preview-fold','print-draft'];
 pdfExporting=true;for(const id of controls)$(id).disabled=true;
 const status=$('preview-status');const current=()=>p===project&&editNo===stamp;
 try{
  if(!await preview(true,fold))return;
  if(!current())throw Error('O projeto mudou. Atualize e tente novamente.');
  const output=$('preview').querySelector('.se-output');
  const valid=()=>current()&&output.isConnected&&$('preview').querySelector('.se-output')===output;
  status.textContent='Preparando o PDF…';
  const blob=await window.ScriptoriumPDF.build(output,project,fold,(page,total)=>{status.textContent='Gerando PDF em alta resolução · página '+page+' de '+total+'…'},valid);
  if(!valid())throw Error('O projeto mudou. Atualize e tente novamente.');
  const name=window.ScriptoriumPDF.filename(project.title,fold);
  window.ScriptoriumPDF.download(blob,name);
  status.textContent='PDF pronto. Download iniciado: '+name;
 }catch(e){status.textContent='Não foi possível baixar o PDF. '+(e.message||'Tente novamente.');}
 finally{pdfExporting=false;for(const id of controls)$(id).disabled=false;if(p?.format==='a4')$('print-fold').disabled=$('preview-fold').disabled=true;}
}
$('print-final').onclick=()=>downloadFinalPDF(false);$('print-fold').onclick=()=>downloadFinalPDF(true);

function showNewModel(kind,fromEditor=false){if(!allowLeave())return;if($('projects-dialog').open)$('projects-dialog').close();if(kind)$('new-kind').value=kind;$('new-model-note').textContent=fromEditor?'Será criado um projeto independente. Seu projeto atual não terá o modelo nem os blocos substituídos.':'Escolha uma celebração ou livro literário para começar com a estrutura base.';$('new-dialog').showModal()}
$('new').onclick=()=>showNewModel(null);
$('kind').onchange=()=>{const desired=$('kind').value;$('kind').value=p.kind;if(desired!==p.kind)showNewModel(desired,true)};
$('cancel-new').onclick=()=>$('new-dialog').close();$('confirm-new').onclick=()=>{if(!allowLeave())return;$('new-dialog').close();openProject(template($('new-kind').value))};
$('open-json').onclick=()=>{if(allowLeave())$('file-json').click()};$('file-json').onchange=async()=>{try{const f=$('file-json').files[0];if(!f)return;if(f.size>8500000)throw new Error('Projeto muito grande.');openProject(normalize(JSON.parse(await f.text())));markDirty(false)}catch(e){status(e.message,true)}finally{$('file-json').value=''}};
$('download').onclick=()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(p,null,2)],{type:'application/json'}));const a=element('a');a.href=url;a.download='Scriptorium_projeto.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000)};
/* A bounded wait never cancels a local write; it prevents an unresponsive local transaction from locking the editor indefinitely. */
async function boundedWait(task,ms,fallback){let timer;try{return await Promise.race([task,new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})]);}finally{clearTimeout(timer)}}
/* Explicit saves use the existing revision/idempotency RPC; only brand-new drafts may be automatically created. */
async function saveToDrive(auto=false){
 if(busy||!p||auto&&projectId)return false;
 if(!dirty&&!pendingSave){if(!auto)status('Projeto já salvo no Drive');return true}
 if(!ScriptoriumAutosave.canSaveManual()){if(!auto)status('O Drive exige atenção. Confira a revisão do projeto em Projetos.',true);return false}
 if(!auto)ScriptoriumAutosave.resetManualBlock();
 if(navigator.onLine===false){const local=await boundedWait(ScriptoriumAutosave.flush(),6000,false);status(local?'Sem conexão. Alterações protegidas neste navegador.':'Sem conexão e sem proteção local. Exporte o projeto.',true);return false}
 const c=ScriptoriumAutosave.identity();if(!c)return false;
 busy=true;$('save').disabled=$('new').disabled=$('open-json').disabled=$('download').disabled=true;for(const b of $('project-list').querySelectorAll('button'))b.disabled=true;
 if(!pendingSave)pendingSave={stamp:editNo,data:clone(p),id:projectId,version,requestId:crypto.randomUUID()};
 const op=pendingSave;
 status(auto?'Salvando automaticamente no Drive…':'Salvando no Drive…');
 try{
  const durable=await boundedWait(ScriptoriumAutosave.beginSave(op,!auto),6000,false);
  if(ScriptoriumAutosave.identity()!==c)return false;
  if(!durable){
   status('Não foi possível guardar a operação neste navegador. Exporte o projeto para preservar suas alterações.',true);
   if(auto)return false;
   // Explicit Save still works online with the same in-memory request ID.
   // A lost response remains pending, and leaving requires explicit warning.
   status('Salvando no Drive sem cópia local; não feche esta página.',true);
  }
  const r=await rpc('saveProject',{...(op.id?{id:op.id}:{}),baseVersion:op.version,requestId:op.requestId,project:op.data});
  if(ScriptoriumAutosave.identity()!==c)return false;
  if(!r?.id||!Number.isInteger(r.version)||r.version<1)throw new Error('O Drive não confirmou a revisão gravada.');
  projectId=r.id;version=r.version;pendingSave=null;requestId=null;dirty=op.stamp!==editNo;
  const item={id:r.id,version:r.version,updatedAt:r.updatedAt,title:op.data.title,kind:op.data.kind};
  savedList=[item,...savedList.filter(x=>x.id!==r.id)];renderList();
  status(dirty?'Salvo; há alterações novas':'Salvo no Drive · revisão '+version);
  await boundedWait(ScriptoriumAutosave.confirmed(c),6000,false);return true;
 }catch(e){
  if(ScriptoriumAutosave.identity()!==c)return false;
  if(e.code&&['INVALID_INPUT','CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND','LIMIT'].includes(e.code))pendingSave=null;
  status(e.code==='CONFLICT'?'Houve uma nova revisão no Drive. Clique em Salvar para confirmar a atualização do mesmo projeto.':e.message+(pendingSave?' Gravação não confirmada; será mantido o mesmo identificador.':''),true);
  // Set the conflict flag synchronously, but do not keep the Save control locked while IndexedDB finishes protecting the edits.
  ScriptoriumAutosave.failed(c,e.code,!!pendingSave).catch(()=>{});syncConflictSave();return false;
 }finally{if(ScriptoriumAutosave.identity()===c)setBusy(false)}
}
// A deliberate, visible confirmation, after retrieving the current revision.
function askSaveConflict(localVersion,remoteVersion,protectedLocally){
 const dialog=$('save-conflict-dialog');
 $('save-conflict-versions').textContent='Sua revisão: '+localVersion+'. Revisão atual no Drive: '+remoteVersion+'.';
 $('save-conflict-protection').textContent=protectedLocally?'Suas alterações estão protegidas neste navegador.':'A proteção local não foi confirmada. Mantenha a página aberta até concluir o salvamento.';
 return new Promise(resolve=>{
  dialog.returnValue='cancel';
  const finish=()=>resolve(dialog.returnValue==='save');
  dialog.addEventListener('close',finish,{once:true});
  $('save-conflict-cancel').onclick=()=>dialog.close('cancel');
  $('save-conflict-confirm').onclick=()=>dialog.close('save');
  dialog.showModal();
 });
}
async function resolveSaveConflict(){
 if(!projectId){status('Conflito em projeto ainda não identificado. Recupere o rascunho em Projetos.',true);return false}
 if(navigator.onLine===false){status('Sem conexão. Suas alterações continuam neste navegador.',true);return false}
 const c=ScriptoriumAutosave.identity(),stamp=editNo,id=projectId;
 setBusy(true);status('Consultando a revisão mais recente no Drive…');
 try{
  // A read timeout is safe: no write has been submitted yet.
  const protectedLocally=await boundedWait(ScriptoriumAutosave.flush(),6000,false);
  const remote=await boundedWait(rpc('loadProject',id),25000,null);
  if(ScriptoriumAutosave.identity()!==c||stamp!==editNo||projectId!==id)return false;
  if(!remote)throw Error('O Drive demorou para responder. Clique em Salvar para tentar novamente.');
  if(remote.id!==id||!Number.isInteger(remote.version)||remote.version<1||remote.project?.kind!==p.kind)throw Error('Não foi possível confirmar a revisão do mesmo projeto.');
  status('Confirme a atualização do projeto na janela aberta.');
  if(!await askSaveConflict(version,remote.version,protectedLocally)){status('Atualização cancelada. Suas alterações não foram descartadas.');return false;}
  if(ScriptoriumAutosave.identity()!==c||stamp!==editNo||projectId!==id)return false;
  version=remote.version;pendingSave=null;requestId=null;dirty=true;ScriptoriumAutosave.acceptLatestRevision();return true;
 }catch(e){status('Não foi possível atualizar o projeto. '+e.message,true);return false;}
 finally{if(ScriptoriumAutosave.identity()===c)setBusy(false)}
}
async function saveExplicit(){
 if(busy||!p||$('save-conflict-dialog').open)return false;
 let confirmed=false;
 if(ScriptoriumAutosave.hasConflict()){if(!await resolveSaveConflict())return false;confirmed=true;}
 // If a new remote revision is first detected by this click, immediately
 // show the confirmation instead of leaving the user to click twice.
 for(let i=0;i<3;i++){
  if(!await saveToDrive(false)){
   if(!confirmed&&ScriptoriumAutosave.hasConflict()&&projectId){if(!await resolveSaveConflict())return false;confirmed=true;continue;}
   return false;
  }
  if(!dirty&&!pendingSave)return true;
 }
 status('Há novas edições durante o salvamento. Clique em Salvar novamente.',true);return false;
}
$('save').onclick=saveExplicit;

window.addEventListener('beforeunload',e=>{if(!ScriptoriumAutosave.durable()){ScriptoriumAutosave.flush();e.preventDefault();e.returnValue=''}});
for(const [id,v] of Object.entries(MODELS)){for(const k of ['kind','new-kind'])$(k).append(new Option(v[0],id))}
/* Drafts are device-local project data only. No login token, secrets or raw
 * email are persisted. A fresh verified bootstrap is mandatory to view them. */
'use strict';
const ScriptoriumAutosave=(()=>{
 const DB='scriptorium-drafts-v1',STORE='drafts',LOCKS='leases',owner=crypto.randomUUID();
 const LOCAL_DELAY=250,DRIVE_DELAY=60000,LEASE=45000;
 let dbPromise=null,principal=null,active=null,recovery=null,localTimer=null,driveTimer=null,generation=0,heartbeat=null,pendingProjects=new Set();
 const message=(text,error=false)=>{const n=$('autosave-status');if(n){n.textContent=text;n.classList.toggle('autosave-error',error)}};
 function database(){
  if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
   const req=indexedDB.open(DB,1);
   req.onupgradeneeded=()=>{const d=req.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'key'}).createIndex('principal','principal');if(!d.objectStoreNames.contains(LOCKS))d.createObjectStore(LOCKS,{keyPath:'key'})};
   req.onerror=()=>reject(req.error||Error('IndexedDB indisponível'));
   req.onblocked=()=>reject(Error('Armazenamento bloqueado'));
   req.onsuccess=()=>{req.result.onversionchange=()=>{req.result.close();dbPromise=null};resolve(req.result)};
  }).catch(e=>{dbPromise=null;throw e});
  return dbPromise;
 }
 function transaction(store,mode,action){
  return database().then(db=>new Promise((resolve,reject)=>{
   const tx=db.transaction(store,mode);let result;
   tx.oncomplete=()=>resolve(result);tx.onabort=tx.onerror=()=>reject(tx.error||Error('Falha de armazenamento'));
   try{action(tx.objectStore(store),v=>{result=v})}catch(e){tx.abort();reject(e)}
  }));
 }
 function put(record){return transaction(STORE,'readwrite',s=>s.put(record))}
 function remove(key){return transaction(STORE,'readwrite',s=>s.delete(key))}
 function list(who=principal){if(!who)return Promise.resolve([]);return transaction(STORE,'readonly',(s,done)=>{const r=s.index('principal').getAll(who);r.onsuccess=()=>done(r.result.filter(x=>x.principal===who&&x.data).sort((a,b)=>b.updatedAt-a.updatedAt))})}
 function get(key){return transaction(STORE,'readonly',(s,done)=>{const r=s.get(key);r.onsuccess=()=>done(r.result)})}
 function leaseClaim(key){
  return transaction(LOCKS,'readwrite',(s,done)=>{const r=s.get(key);r.onsuccess=()=>{const current=r.result;if(current&&current.owner!==owner&&current.until>Date.now()){done(false);return}s.put({key,owner,until:Date.now()+LEASE});done(true)}});
 }
 async function lock(key){
  if(navigator.locks?.request){
   let release,acquired;const ready=new Promise(ok=>{acquired=ok}),hold=new Promise(ok=>{release=ok});
   navigator.locks.request('scriptorium-draft:'+key,{ifAvailable:true},async l=>{acquired(!!l);if(l)await hold}).catch(()=>acquired(false));
   return await ready?{release,renew:async()=>true}:null;
  }
  if(!await leaseClaim(key))return null;
  return {renew:()=>leaseClaim(key),release:()=>transaction(LOCKS,'readwrite',(s)=>{const r=s.get(key);r.onsuccess=()=>{if(r.result?.owner===owner)s.delete(key)}}).catch(()=>{})};
 }
 async function principalKey(user){
  const email=typeof user?.email==='string'?user.email.trim().toLowerCase():'';
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Identidade verificada indisponível');
  const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('scriptorium-drafts-v1:'+email));
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('');
 }
 function clearTimers(){clearTimeout(localTimer);clearTimeout(driveTimer);localTimer=driveTimer=null}
 function sig(){return JSON.stringify([editNo,projectId,version,pendingSave?.requestId||null,active?.blocked||null,active?.holdForManual||false])}
 function context(key=null,held=null){return {key:key||principal+':'+crypto.randomUUID(),principal,held,lockTask:null,chain:Promise.resolve(),persisted:null,modified:false,blocked:null,closing:false,storageFailed:false,holdForManual:false}}
 function ensureLock(c){
  if(c.held)return Promise.resolve(c.held);
  if(!c.lockTask)c.lockTask=lock(c.key).then(l=>{c.held=l;c.lockTask=null;if(!l)throw Error('Rascunho aberto em outra aba');return l},e=>{c.lockTask=null;throw e});
  return c.lockTask;
 }
 function snapshot(c){
  if(!p||!c||!c.principal)return null;
  return {key:c.key,principal:c.principal,projectId:projectId||null,version:Number(version)||0,stamp:editNo,data:clone(p),operation:pendingSave?clone(pendingSave):null,blocked:c.blocked,modified:c.modified,holdForManual:c.holdForManual,updatedAt:Date.now()};
 }
 function enqueue(c,work){const task=c.chain.catch(()=>{}).then(work);c.chain=task;return task}
 function flush(){
  const c=active;if(!c||!principal||!p||!(dirty||pendingSave)||!c.modified&&!pendingSave)return Promise.resolve(true);
  clearTimeout(localTimer);localTimer=null;
  const record=snapshot(c),signature=sig();
  if(c.persisted===signature)return Promise.resolve(true);
  return enqueue(c,async()=>{
   try{const held=await ensureLock(c);if(!await held.renew())throw Error('Rascunho aberto em outra aba');await put(record);c.persisted=signature;c.storageFailed=false;
    if(active===c&&principal===c.principal&&signature===sig()){message((projectId?'Alterações protegidas neste navegador':'Rascunho protegido neste navegador')+(c.blocked?' · Drive requer atenção':''));refreshList().catch(()=>{})}
    return true;
   }catch(e){c.storageFailed=true;if(active===c)message('Rascunho não protegido neste navegador. Salve no Drive ou exporte.',true);return false}
  });
 }
 function durable(){return !p||!dirty&&!pendingSave||!active?.modified&&!pendingSave||active?.persisted===sig()}
 function scheduleLocal(){clearTimeout(localTimer);localTimer=setTimeout(()=>{localTimer=null;flush()},LOCAL_DELAY)}
 function scheduleDrive(delay=DRIVE_DELAY){
  if(driveTimer||projectId||!principal||!active||!active.modified||active.blocked||active.holdForManual||!dirty&&!pendingSave)return;
  driveTimer=setTimeout(async()=>{driveTimer=null;const c=active;if(!c||projectId||c.blocked||!principal)return;if(busy||navigator.onLine===false){scheduleDrive(DRIVE_DELAY);return}await saveToDrive(true);if(active===c&&(dirty||pendingSave)&&!c.blocked)scheduleDrive(DRIVE_DELAY)},delay);
 }
 function changed(){
  if(!principal||!active)return;
  active.modified=true;if(['INVALID_INPUT','LIMIT'].includes(active.blocked))active.blocked=null;scheduleLocal();scheduleDrive();message(projectId?'Protegendo alterações no projeto. Clique em Salvar quando terminar.':'Protegendo rascunho…');
 }
 function allowLeave(){
  if(busy)return false;
  if(durable())return true;
  if(active?.storageFailed){
   return confirm('Não foi possível proteger o rascunho neste navegador. Alterações não confirmadas no Drive poderão ser perdidas. Deseja sair mesmo assim?');
  }
  message('Protegendo rascunho. Tente novamente em instantes…');
  flush();return false;
 }
 function detach(){
  const old=active;if(!old){clearTimers();return Promise.resolve(true)}
  const saved=flush();active=null;clearTimers();old.closing=true;
  return saved.finally(()=>old.chain.catch(()=>{}).then(()=>old.held?.release()));
 }
 function beforeOpen(){detach()}
 function afterOpen(isDirty){
  if(!principal)return;
  if(recovery){const r=recovery;recovery=null;active=context(r.record.key,r.held);active.modified=true;active.blocked=r.blocked||r.record.blocked||null;active.holdForManual=r.record.holdForManual===true;
   if(r.record.operation){pendingSave=clone(r.record.operation);pendingSave.stamp=r.record.operation.stamp===r.record.stamp?editNo:editNo-1}
   dirty=true;message(active.blocked?(projectId?'Alterações recuperadas · clique em Salvar para confirmar a revisão.':'Rascunho recuperado · Drive requer atenção.'):active.holdForManual?'Backup importado · salve manualmente para confirmar no Drive.':projectId?'Alterações do projeto recuperadas':'Rascunho recuperado neste navegador');flush();scheduleDrive();return;
  }
  active=context();if(isDirty)message(projectId?'Alterações pendentes no projeto.':'Novo rascunho. A proteção começa ao editar.');else message('');
 }
 function blocked(){return active?.blocked||null}
 function identity(){return active}
 function beginSave(op,manual=true){if(!active||active.holdForManual&&!manual)return Promise.resolve(false);if(manual)active.holdForManual=false;active.modified=true;return flush()}
 async function confirmed(c){
  if(active!==c)return;
  if(dirty){await flush();scheduleDrive();return}
  clearTimers();const savedStamp=editNo;
  try{
   await enqueue(c,()=>remove(c.key));c.persisted=null;
   if(active!==c)return;
   if(dirty||editNo!==savedStamp){c.modified=true;await flush();scheduleDrive();return}
   c.modified=false;c.blocked=null;message('');await refreshList();
  }catch(e){if(active===c)message('Salvo no Drive; não foi possível limpar o rascunho local antigo.',true)}
 }
 async function failed(c,code,unconfirmed){
  if(active!==c)return;
  if(['CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND'].includes(code))c.blocked=code;
  else if(code==='INVALID_INPUT'||code==='LIMIT')c.blocked=code;
  else if(unconfirmed)c.blocked=null;
  if(c.blocked){clearTimeout(driveTimer);driveTimer=null}
  const failedSignature=sig();const ok=await flush();if(active===c&&ok&&failedSignature===sig()&&!busy)message(c.blocked==='CONFLICT'&&projectId?'Alterações protegidas. Clique em Salvar para confirmar a revisão.':c.blocked?'Alterações protegidas; Drive requer atenção ('+c.blocked+').':unconfirmed?'Gravação não confirmada; alterações protegidas.':'Alterações protegidas; tente salvar novamente.',!!c.blocked);
 }
 function hasConflict(){return blocked()==='CONFLICT'}
 function acceptLatestRevision(){if(active?.blocked==='CONFLICT'){active.blocked=null;active.modified=true;active.holdForManual=false;active.persisted=null;}}
 function canSaveManual(){const code=blocked();return !code||!['CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND'].includes(code)}
 function resetManualBlock(){if(active&&['INVALID_INPUT','LIMIT'].includes(active.blocked))active.blocked=null}
 function stale(record){
  if(['CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND'].includes(record.blocked))return true;
  if(record.operation)return false; // replay the original request ID before judging a lost response
  if(!record.projectId)return false;
  const item=savedList.find(x=>x.id===record.projectId);
  return !item||item.archived===true||item.status==='ARCHIVED'||Number(item.version)!==Number(record.version);
 }
 async function recoverRecord(record,copy=false){
  if(!principal||record.principal!==principal||busy||!allowLeave())return;
  const epoch=generation;if(copy&&!confirm('Abrir uma cópia independente deste rascunho? O original será preservado.'))return;
  if(copy){const latest=await get(record.key);if(generation!==epoch||!latest||latest.principal!==principal)return;openProject(normalize(latest.data),null,0,true);if(latest.holdForManual===true)active.holdForManual=true;changed();status('Cópia recuperada; ainda não salva no Drive');return;}
  if(active?.key===record.key){message('Este rascunho já está aberto.');return}
  const held=await lock(record.key).catch(()=>null);
  if(!held){message('Este rascunho está aberto em outra aba. Feche-a e tente novamente.',true);return}
  try{
   const latest=await get(record.key);
   if(generation!==epoch||!latest||latest.principal!==principal||!allowLeave())return;
   recovery={record:latest,held,blocked:stale(latest)?'CONFLICT':null};
   openProject(normalize(latest.data),latest.projectId||null,latest.version||0,true);
   if(active?.held===held)return;
  }catch(e){recovery=null;message('Não foi possível abrir o rascunho.',true)}
  finally{if(active?.held!==held)held.release()}
 }
 async function discard(record){
  if(!principal||record.principal!==principal||busy||record.key===active?.key||!confirm('Excluir este rascunho deste navegador? Não altera o Drive.'))return;
  const epoch=generation,held=await lock(record.key).catch(()=>null);
  if(!held){message('Rascunho em outra aba; não foi excluído.',true);return}
  try{if(epoch===generation&&record.principal===principal){await remove(record.key);await refreshList()}}finally{held.release()}
 }
 function pendingForProject(id){return pendingProjects.has(id)}
 async function resumeProject(id){
  if(!principal||busy||!allowLeave())return true;
  if(projectId===id&&p&&(dirty||pendingSave)){if($('projects-dialog').open)$('projects-dialog').close();return true;}
  const who=principal,epoch=generation;let rows;
  try{rows=(await list(who)).filter(r=>r.projectId===id)}catch(_){message('Não foi possível conferir as alterações locais.',true);return true;}
  if(who!==principal||epoch!==generation||busy)return true;
  if(!rows.length)return false;
  if(rows.length>1){message('Há mais de uma recuperação local deste projeto. Escolha a versão em Recuperações.',true);return true;}
  await recoverRecord(rows[0]);return true;
 }
 async function refreshList(){
  const who=principal,epoch=generation,box=$('draft-list');if(!box)return;let rows;
  try{rows=await list(who)}catch(e){if(generation===epoch&&who===principal)message('Armazenamento local indisponível.',true);return}
  if(epoch!==generation||who!==principal)return;
  const linked=rows.filter(r=>r.projectId&&savedList.some(p=>p.id===r.projectId));
  const counts=new Map();for(const r of linked)counts.set(r.projectId,(counts.get(r.projectId)||0)+1);
  const old=[...pendingProjects].sort().join('|');pendingProjects=new Set(counts.keys());
  if(old!==[...pendingProjects].sort().join('|'))renderList();
  const displayed=rows.filter(r=>!r.projectId||!counts.has(r.projectId)||counts.get(r.projectId)>1);
  box.replaceChildren();$('draft-section').hidden=!who||!displayed.length||$('projects-dialog').dataset.libraryView==='trash';
  for(const row of displayed){
   const card=element('div',undefined,'draft-card'),title=element('strong',row.data.title||'Sem título');
   const meta=element('small',(stale(row)?'Revisão do Drive diferente · ':'')+new Date(row.updatedAt).toLocaleString('pt-BR'));
   card.append(title,meta);
   const actions=element('div',undefined,'draft-actions');
   if(!stale(row))actions.append(button(row.key===active?.key?'Aberto':'Recuperar',()=>recoverRecord(row)));else actions.append(button('Recuperar local',()=>recoverRecord(row)));
   actions.append(button('Abrir como cópia',()=>recoverRecord(row,true)));
   if(row.key!==active?.key)actions.append(button('Excluir rascunho',()=>discard(row)));
   card.append(actions);box.append(card);
  }
  return rows;
 }
 async function start(user){
  generation++;const epoch=generation;
  const key=await principalKey(user);if(epoch!==generation)return [];principal=key;
  if(!heartbeat)heartbeat=setInterval(()=>{const c=active;if(c?.held)c.held.renew().then(ok=>{if(!ok&&active===c){c.blocked='LOCAL_LOCK';message('Rascunho em outra aba.',true)}}).catch(()=>{})},10000);
  let rows=[];try{rows=await refreshList()||[]}catch(_){}
  if(rows.length&&epoch===generation)setTimeout(()=>{if(epoch===generation&&principal&&!active&&document.body.dataset.certificateMode!=='on'&&!document.body.dataset.studioPage&&!document.querySelector('dialog[open]'))$('projects-dialog').showModal()},100);
  return rows;
 }
 function closeWorkspace(){
  const flushed=detach();
  if(p)resetDay();$('day-choices').replaceChildren();$('day-celebration').replaceChildren();
  p=null;projectId=null;version=0;selected=-1;dirty=false;editNo++;requestId=null;pendingSave=null;
  $('editor').hidden=true;$('preview-pane').hidden=true;$('preview').replaceChildren();$('block-list').replaceChildren();
  for(const k of FIELDS){const el=$(k);if(el.type==='checkbox')el.checked=false;else el.value=''}
  renderFontLabels();renderList();setBusy(false);return flushed;
 }
 function clearSession(){
  generation++;const flushed=closeWorkspace();principal=null;recovery=null;pendingProjects.clear();savedList=[];$('account').textContent='';renderList();
  $('draft-list').replaceChildren();$('draft-section').hidden=true;message('');return flushed;
 }
 async function hasDraft(id){try{return (await list()).some(x=>x.projectId===id)}catch(_){return true}}
 async function clearProject(id,{discard:explicit=false}={}){
  const c=active;if(!c||projectId!==id)return true;
  if((dirty||pendingSave)&&!explicit)return false;
  clearTimers();
  try{await enqueue(c,()=>remove(c.key));c.persisted=null;c.modified=false;c.blocked=null;dirty=false;pendingSave=null;await refreshList();return true}catch(_){return false}
 }
 $('nav-projects').addEventListener('click',()=>{refreshList().catch(()=>{})});
 window.addEventListener('online',()=>scheduleDrive(1000));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')flush()});
 window.addEventListener('pagehide',()=>{flush()});
  // Portable local-draft migration. Only available after verified login.
 function backupPrincipal(){if(!principal)throw Error('Entre na conta para acessar rascunhos.');return principal}
 async function exportDrafts(){
  const who=backupPrincipal(),seq=generation;let records=[],partial=false;
  const live=active&&p&&(dirty||pendingSave)&&active.modified?snapshot(active):null;
  try{await flush();records=await list(who)}catch(_){partial=true}
  if(live){records=records.filter(r=>r.key!==live.key);records.push(live)}
  if(seq!==generation||who!==principal)throw Error('A sessão mudou.');
  if(!records.length)throw Error('Nenhum rascunho local para exportar.');
  return {records,partial};
 }
 function vetted(record,who){
  if(!record||record.principal!==who||typeof record.key!=='string'||!record.key.startsWith(who+':')||!/^[0-9a-f]{64}:[0-9a-f-]{36}$/i.test(record.key)||!Number.isInteger(record.version)||record.version<0||!Number.isInteger(record.stamp)||record.stamp<0||record.projectId!==null&&!(typeof record.projectId==='string'&&/^[A-Za-z0-9_-]{1,100}$/.test(record.projectId)))throw Error('Registro de rascunho inválido.');
  normalize(record.data); // validate without normalizing exact pending bytes.
  let operation=null;
  if(record.operation){
   const op=record.operation;
   if(op.id!==record.projectId||op.version!==record.version||!Number.isInteger(op.stamp)||op.stamp<0||op.stamp>record.stamp||typeof op.requestId!=='string'||!/^[0-9a-f-]{36}$/i.test(op.requestId))throw Error('Operação de gravação inválida.');
   normalize(op.data);operation={id:op.id,version:op.version,stamp:op.stamp,requestId:op.requestId,data:clone(op.data)};
  }
  const blocked=['CONFLICT','ARCHIVED','FORBIDDEN','NOT_FOUND','INVALID_INPUT','LIMIT','LOCAL_LOCK'].includes(record.blocked)?record.blocked:null;
  const row={key:record.key,principal:who,projectId:record.projectId,version:record.version,stamp:record.stamp,data:clone(record.data),operation,blocked,modified:true,holdForManual:true,updatedAt:Number.isFinite(record.updatedAt)?record.updatedAt:Date.now()};
  if(new TextEncoder().encode(JSON.stringify(row)).length>20*1024*1024)throw Error('Rascunho muito grande.');
  return row;
 }
 function equalBackup(a,b){return !!a&&a.principal===b.principal&&a.projectId===b.projectId&&a.version===b.version&&JSON.stringify(a.data)===JSON.stringify(b.data)&&JSON.stringify(a.operation||null)===JSON.stringify(b.operation||null)}
 async function importDrafts(records){
  const who=backupPrincipal(),seq=generation;
  if(!Array.isArray(records)||!records.length||records.length>200)throw Error('Backup de rascunhos inválido.');
  const candidates=records.map(r=>vetted(r,who));let inserted=0,skipped=0;
  const existing=await list(who);
  for(const row of candidates){
   if(seq!==generation||who!==principal)throw Error('A sessão mudou.');
   if(existing.some(r=>equalBackup(r,row))){skipped++;continue}
   // Never overwrite an existing draft (including another tab's active one).
   if(await get(row.key))row.key=who+':'+crypto.randomUUID();
   try{await transaction(STORE,'readwrite',s=>s.add(row))}
   catch(e){
    if((await get(row.key))){row.key=who+':'+crypto.randomUUID();await transaction(STORE,'readwrite',s=>s.add(row))}
    else throw e
   }
   existing.push(row);inserted++;
  }
  if(seq!==generation||who!==principal)throw Error('A sessão mudou.');
  await refreshList();return {inserted,skipped};
 }

return Object.freeze({start,changed,allowLeave,beforeOpen,afterOpen,flush,durable,identity,beginSave,confirmed,failed,hasConflict,acceptLatestRevision,pendingForProject,resumeProject,canSaveManual,resetManualBlock,clearSession,clearProject,hasDraft,closeWorkspace,refreshList,backupPrincipal,exportDrafts,importDrafts});
})();
window.ScriptoriumAutosave=ScriptoriumAutosave;

window.ScriptoriumLogin.start(async()=>{setBusy(true);try{const [b]=await Promise.all([rpc('getBootstrap'),document.fonts.load('23pt "Scriptorium Display"').catch(()=>[])]);$('account').textContent=b.user.name;window.ScriptoriumAdmin.setup(b.user);window.ScriptoriumSongs.setup(b.user,{
 positions:()=>!p||busy||pendingSave||p.blocks.length>=300?[]:[{index:0,label:'No início do livreto',selected:false},...p.blocks.map((block,i)=>({index:i+1,label:'Após '+(i+1)+' · '+(block.title||LABELS[block.kind]),selected:selected===i||selected<0&&i===p.blocks.length-1}))],
 insert:(song,at)=>{if(!p||busy||pendingSave||!Number.isInteger(at)||at<0||at>p.blocks.length||p.blocks.length>=300)return false;
 const block={kind:'song',title:song.title,author:song.author,text:song.text,source:song.source,option:song.slot,state:'pending',...(song.refrain?{refrain:song.refrain}:{})};p.blocks.splice(at,0,block);const penitential=window.ScriptoriumMissalCore.ensurePenitentialConclusion(p);p.blocks=penitential.project.blocks;selected=p.blocks.indexOf(block);markDirty();renderBlocks();window.ScriptoriumEditorTabs?.show('conteudo');preview(false);status('Canto inserido. Confira o texto antes de concluir.');return true}
 });savedList=b.projects||[];renderList();const recovered=await ScriptoriumAutosave.start(b.user);status('Conectado ao seu Drive');if(!p&&!savedList.length&&!recovered.length)openProject(template('primeira'))}finally{setBusy(false)}},allowLeave,()=>ScriptoriumAutosave.clearSession());

// Catálogo público apenas com metadados; textos importados ficam na memória da sessão.
(function(){
 const panel=$('missal-panel'),select=$('missal-select'),notice=$('missal-status'),file=$('missal-file'),authorized=$('missal-authorized'),add=$('missal-insert');
 let core=null,loading=null,owner=null,catalogData=null,revision=0,loadedOwner=null,prayerInserting=false,prayerProject=null;const savedSantoValue="@saved";
 const santoPanel=$('missal-santo-panel'),santoSelect=$('missal-santo-select'),santoStatus=$('missal-santo-status'),santoApply=$('missal-santo-apply'),santoRefresh=$('missal-santo-refresh');let santoRows=[],santoLoading=false,santoLoaded=false,santoRevision=0;
 function clearSanto(){santoRevision++;santoRows=[];santoLoading=false;santoLoaded=false;santoSelect.replaceChildren(new Option('Texto do Missal',''));addSavedSanto(true);santoApply.disabled=true;santoRefresh.disabled=false;santoStatus.textContent='Abra para consultar o repertório.'}
 const formulaPanel=$('missal-formula-panel'),temporal=$('missal-temporal'),acclamation=$('missal-acclamation'),formulaStatus=$('missal-formula-status');
 const calendarNotice=$('missal-calendar-status');let autoProject=null,autoDate='',autoManual=false,autoKey='',autoRequest=0,autoPending=null,autoCache=null;
 function selectedCelebration(){if(!p?.date)return null;const idx=$('day-celebration').value;
  if(day?.date===p.date&&idx!==''&&day.celebrations[Number(idx)])return day.celebrations[Number(idx)];
  if(p.liturgyDate===p.date&&p.celebration?.title)return p.celebration;
  if(day?.date===p.date&&day.celebrations.length===1)return day.celebrations[0];return null;}
 function calendarReset(){const d=p?.date||'';if(autoProject!==p||autoDate!==d){autoProject=p;autoDate=d;autoManual=false;autoKey='';autoCache=null;autoRequest++;autoPending=null;temporal.value='';}}
 temporal.addEventListener('change',()=>{calendarReset();autoManual=true;autoRequest++;autoPending=null;prefaceConfirm.checked=false;calendarNotice.textContent='Fórmula escolhida manualmente. Confira a celebração.';});
 function useCelebration(c){if(!c||!p)return false;const key=p.date+'|'+c.id+'|'+c.title;if(autoKey&&autoKey!==key){autoManual=false;temporal.value=''}autoKey=key;
  if(autoManual)return !!temporal.value;const v=window.ScriptoriumMissalCore.temporalFromCelebration(p.date,c);
  if(!v){temporal.value='';calendarNotice.textContent='A celebração exige conferência manual da fórmula própria.';return false;}
  if(temporal.value!==v)prefaceConfirm.checked=false;temporal.value=v;calendarNotice.textContent='Sugestão automática: '+c.title+'.';return true;
 }
 async function ensureTemporal(){calendarReset();const selected=selectedCelebration();if(selected){useCelebration(selected);return temporal.value;}
  if(autoManual)return temporal.value;
  if(!p?.date){calendarNotice.textContent='Informe a data ou selecione manualmente a fórmula.';return temporal.value;}
  if(autoCache?.date===p.date){if(autoCache.celebrations.length===1)useCelebration(autoCache.celebrations[0]);else calendarNotice.textContent='Selecione a celebração na aba Liturgia ou confira manualmente.';return temporal.value;}
  if(autoPending)return autoPending;
  const project=p,date=p.date,attempt=++autoRequest;
  calendarNotice.textContent='Consultando a celebração da data…';
  autoPending=(async()=>{try{const res=await rpc('getDailyReadings',date,false);if(attempt!==autoRequest||project!==p||date!==p.date||autoManual)return temporal.value;
   if(res.date!==date||!Array.isArray(res.celebrations))throw Error('Data não confirmada.');
   autoCache=res;if(res.celebrations.length===1)useCelebration(res.celebrations[0]);else calendarNotice.textContent='Mais de uma celebração: selecione na aba Liturgia ou confira manualmente.';
  }catch(e){if(attempt===autoRequest)calendarNotice.textContent='Fonte indisponível. Escolha a fórmula manualmente e confira com o celebrante.';}finally{if(attempt===autoRequest)autoPending=null;}return temporal.value;})();
  return autoPending;
 }
 $('missal-order-repair').onclick=()=>{if(!p||busy||pendingSave)return;const result=window.ScriptoriumMissalCore.eucharisticSequence(p.blocks),label=$('missal-order-status');if(result.errors.length){label.textContent=result.errors.join(' ');return}if(!result.changed){label.textContent='A sequência dos blocos automáticos está correta.';return}p.blocks=result.blocks;selected=p.blocks.findIndex(b=>/:depois-santo$/.test(b.slot||''));markDirty();renderBlocks();preview(false);label.textContent='Continuação reposicionada depois do Santo e antes do Rito da Comunhão. Nenhum texto foi alterado. Salve o projeto.'};
 const prefacePanel=$('missal-preface-panel'),prefaceSelect=$('missal-preface-select'),prefaceStatus=$('missal-preface-status'),prefaceConfirm=$('missal-preface-confirm'),prefaceApply=$('missal-preface-apply');let prefaceKey='',prefaceTouched=false;
 function prefaceUI(){const id=select.value,previous=prefaceSelect.value,key=[p?.kind,p?.date,id].join('|'),same=key===prefaceKey;if(!same){prefaceKey=key;prefaceTouched=false;prefaceConfirm.checked=false;}prefacePanel.hidden=!p||p.kind==='poesia'||!['oe-i','oe-ii','oe-iii'].includes(id);
  const custom=['oe-i','oe-ii','oe-iii'].includes(id);prefaceSelect.replaceChildren();prefaceSelect.disabled=!custom;prefaceApply.disabled=!custom; $('missal-preface-confirm-wrap').hidden=!id;
  if(!custom){prefaceSelect.append(new Option('Prefácio próprio / vinculado à oração','fixed'));prefaceStatus.textContent='Não é permitido substituir o prefácio próprio desta oração.';return;}
  prefaceSelect.append(new Option(id==='oe-ii'?'Prefácio próprio da Oração II':'Selecione o prefácio aplicável',''));
  for(const x of core?.prefaces()||[])prefaceSelect.append(new Option(x.title+' · '+x.context,x.id));
  const existing=p?.blocks.find(b=>b.slot==='missal:'+id||b.slot==='missal:'+id+':antes-santo');const title=existing?.source?.split(' · Prefácio: ')[1];const match=core?.prefaces().find(x=>x.title===title);
  if(same&&prefaceTouched&&[...prefaceSelect.options].some(o=>o.value===previous))prefaceSelect.value=previous;
  else if(match&&[...prefaceSelect.options].some(o=>o.value===match.id))prefaceSelect.value=match.id;
  else if(title&&title!=='próprio da Oração II'){prefaceSelect.prepend(new Option('Prefácio salvo indisponível; escolha outro','@unavailable'));prefaceSelect.value='@unavailable';}
  if(previous!==prefaceSelect.value)prefaceConfirm.checked=false;
  prefaceStatus.textContent=(core?.prefaces().length||0)+' prefácio(s) adicional(is) no acervo. Escolha o texto previsto para a celebração. Não substitua prefácios obrigatórios por opções comuns.';
 }
 prefaceSelect.onchange=()=>{prefaceTouched=true;prefaceConfirm.checked=false};
 function selectedPreface(id){const val=prefaceSelect.value;if(!['oe-i','oe-ii','oe-iii'].includes(id))return null;if(!val&&id==='oe-ii')return null;if(!val)throw Error('Selecione o prefácio da celebração antes de inserir.');if(!prefaceConfirm.checked)throw Error('Confirme a adequação do prefácio com o celebrante.');if(val==='own')return 'own';const x=core?.preface(val);if(!x)throw Error('Conecte a biblioteca comum com o texto do prefácio.');if(x.id==='pref-batismo-do-senhor'){const celebration=selectedCelebration()||((autoCache?.date===p.date&&autoCache.celebrations.length===1)?autoCache.celebrations[0]:null);if(!/Batismo do Senhor/i.test(celebration?.title||''))throw Error('Este prefácio é próprio da festa do Batismo do Senhor. Consulte e confirme a celebração na aba Liturgia.');}return x;}
 function applySelectedPreface(block,id,choice){if(!choice)return block;const next=window.ScriptoriumMissalCore.applyPreface(block,choice,core.get(id));return {...next,source:((block.source||'').split(' · Prefácio: ')[0]+' · Prefácio: '+(choice==='own'?'próprio da Oração II':choice.title)).slice(0,500)};}
 prefaceApply.onclick=()=>{try{const id=select.value,section=sectionIndex();if(section<0||!p||busy)throw Error('Abra um projeto litúrgico.');let end=section+1;while(end<p.blocks.length&&p.blocks[end].kind!=='section')end++;const found=p.blocks.slice(section+1,end).map((b,i)=>({b,i:section+1+i})).filter(x=>x.b.kind==='dialogue'&&[('missal:'+id),('missal:'+id+':antes-santo')].includes(x.b.slot));if(found.length!==1)throw Error('Selecione a oração existente com um único prefácio.');let choice=selectedPreface(id);if(!choice&&id==='oe-ii'){if(!prefaceConfirm.checked)throw Error('Confirme o prefácio próprio com o celebrante.');choice='own';}const x=found[0],next=applySelectedPreface(x.b,id,choice);if(JSON.stringify(next).length>30000)throw Error('Limite do bloco.');p.blocks[x.i]=next;selected=x.i;markDirty();renderBlocks();preview(false);prefaceStatus.textContent='Prefácio atualizado sem alterar o Santo e o restante da oração.';}catch(e){prefaceStatus.textContent=e.message}};
 window.ScriptoriumMissalPreview=async function(snapshot){
  const api=window.ScriptoriumMissalCore,omission=api.bookletOmissionProjection(snapshot),printed=omission.project,order=printed.kind==='poesia'?{blocks:printed.blocks,errors:[],changed:false}:api.eucharisticSequence(printed.blocks),errors=[...omission.errors,...order.errors],warnings=[...omission.warnings,...(order.changed?['A continuação foi reposicionada na prévia. No editor, confirme Corrigir ordem litúrgica para salvar a correção.']:[])];
  if(!order.blocks.some(api.hasTemporalAlternatives))return {project:order.changed?{...printed,blocks:order.blocks}:printed,warnings,errors:[...errors,...(order.changed?['Confirme a ordem litúrgica no editor antes de imprimir.']:[])]};
  const chosen=await ensureTemporal();if(snapshot!==p)return {project:snapshot,warnings:[],errors:[]};
  if(order.changed)errors.push('Confirme a ordem litúrgica no editor antes de imprimir.');
  const blocks=order.blocks.map(b=>{if(!api.hasTemporalAlternatives(b))return b;try{if(!chosen)throw Error('Selecione a celebração da data na aba Liturgia ou confirme a fórmula manualmente.');const adjusted=api.temporalPreviewBlock(b,chosen);warnings.push('Fórmula litúrgica da data aplicada automaticamente à prévia.');return adjusted;}catch(e){errors.push(e.message);return {...b,state:'pending',text:'[Fórmula da celebração a conferir no editor]'};}});
  return {project:{...printed,blocks},warnings:[...new Set(warnings)],errors:[...new Set(errors)]};
 };
 temporal.addEventListener('change',()=>{if(p?.blocks.some(window.ScriptoriumMissalCore.hasTemporalAlternatives))preview(false)});
 $('day-celebration').addEventListener('change',()=>{if(p?.blocks.some(window.ScriptoriumMissalCore.hasTemporalAlternatives))preview(false)});
 function formulaUI(){prefaceUI();const id=select.value;formulaPanel.hidden=!p||p.kind==='poesia'||!['oe-i','oe-ii','oe-iii'].includes(id);temporal.closest('label').hidden=!['oe-i','oe-ii'].includes(id);calendarNotice.hidden=!['oe-i','oe-ii'].includes(id);temporal.disabled=!['oe-i','oe-ii'].includes(id);acclamation.disabled=!['oe-i','oe-ii','oe-iii'].includes(id);$('missal-formula-apply').disabled=!['oe-i','oe-ii','oe-iii'].includes(id);calendarReset();if(!temporal.disabled)ensureTemporal();}
 async function applyFormula(b){const id=b.slot?.slice(7).split(':')[0];if(!['oe-i','oe-ii','oe-iii'].includes(id))return b;
  if(['oe-i','oe-ii'].includes(id))await ensureTemporal();
  const chosen=window.ScriptoriumMissalCore.firstCommunionFormula(b,temporal.value,acclamation.value,p.kind);return p.date?{...chosen,sourceDate:p.date}:chosen;
 }
 $('missal-formula-apply').onclick=async()=>{try{
  const section=sectionIndex();if(section<0||!p||busy)throw Error('Abra um projeto litúrgico.');
  let end=section+1;while(end<p.blocks.length&&p.blocks[end].kind!=='section')end++;const found=p.blocks.slice(section+1,end).map((b,i)=>({b,i:section+1+i})).filter(x=>x.b.kind==='dialogue'&&/^missal:oe-(i|ii|iii)(?::depois-santo)?$/.test(x.b.slot||''));
  if(found.length!==1)throw Error('Insira uma única oração I, II ou III primeiro.');
  const x=found[0],id=x.b.slot.slice(7).split(':')[0];if(select.value!==id)throw Error('Selecione a mesma oração que já está no projeto.');
  const project=p,stamp=editNo;const next=await applyFormula(x.b);if(project!==p||stamp!==editNo||p.blocks[x.i]!==x.b)throw Error('O projeto mudou. Tente novamente.');p.blocks[x.i]=next;selected=x.i;markDirty();renderBlocks();preview(false);formulaStatus.textContent='Somente as fórmulas selecionadas foram mantidas. Confira com o celebrante.';
 }catch(e){formulaStatus.textContent=e.message}};
 function sectionIndex(){return p?.blocks.findIndex(x=>x.kind==='section'&&String(x.title).normalize('NFC').trim().toLocaleLowerCase('pt-BR')==='liturgia eucarística')??-1}
 function updateSanto(){santoApply.disabled=santoLoading||!santoSelect.value||sectionIndex()<0;santoRefresh.disabled=santoLoading;santoSelect.disabled=santoLoading;prayerAction()}
 async function listSanto(){const c=session();if(!c||santoLoading)return;const rev=++santoRevision;const chosen=santoSelect.value;santoLoading=true;updateSanto();santoStatus.textContent='Consultando repertório…';
  try{const res=await rpc('songList','Santo');if(c!==session()||rev!==santoRevision)return;santoRows=(res.songs||[]).filter(window.ScriptoriumMissalCore.songMatchesSanctus);santoSelect.replaceChildren(new Option('Texto do Missal',''));addSavedSanto(false);for(const song of santoRows)santoSelect.append(new Option(song.title+(song.author?' · '+song.author:''),song.id));santoSelect.value=[...santoSelect.options].some(o=>o.value===chosen)?chosen:(window.ScriptoriumMissalCore.existingSanctusSong(p)?savedSantoValue:'');santoLoaded=true;santoStatus.textContent=santoRows.length?santoRows.length+' canto(s) do Santo disponível(is).':'Nenhum canto do Santo disponível no repertório. Cadastre um canto autorizado.'}
  catch(e){if(rev===santoRevision)santoStatus.textContent=e.message}finally{if(rev===santoRevision){santoLoading=false;updateSanto()}}
 }
 santoRefresh.onclick=listSanto;santoSelect.onchange=()=>{prefaceConfirm.checked=false;updateSanto()};acclamation.onchange=()=>{prefaceConfirm.checked=false};
 function addSavedSanto(prefer=false){const song=window.ScriptoriumMissalCore.existingSanctusSong(p),existing=[...santoSelect.options].find(o=>o.value===savedSantoValue);if(song){const label='Manter Santo já inserido · '+song.title;if(existing)existing.textContent=label;else santoSelect.append(new Option(label,savedSantoValue));if(prefer)santoSelect.value=savedSantoValue;}else existing?.remove();}
 async function selectedSanto(){const id=santoSelect.value,c=session(),rev=santoRevision;if(!id)return null;if(id===savedSantoValue){const saved=window.ScriptoriumMissalCore.existingSanctusSong(p);if(!saved)throw Error('O Santo salvo mudou; escolha novamente.');return saved;}if(!santoRows.some(x=>x.id===id))throw Error('Atualize os cantos do Santo.');const r=await rpc('songGet',id);if(c!==session()||rev!==santoRevision||santoSelect.value!==id)throw Error('A seleção ou sessão mudou. Tente novamente.');return r.song;}
 santoApply.onclick=async()=>{try{const c=session(),project=p,stamp=editNo;if(!c||!project||busy)throw Error('Abra um projeto litúrgico.');const song=await selectedSanto();if(!song||project!==p||stamp!==editNo||c!==session())throw Error('O projeto mudou. Tente novamente.');const result=window.ScriptoriumMissalCore.changeSanctus(p.blocks,sectionIndex(),song);p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);santoStatus.textContent='Canto do Santo inserido ou atualizado sem duplicação. Confira a letra com o celebrante.';}catch(e){santoStatus.textContent=e.message}};

  const communionPanel=$('communion-panel'),communionStatus=$('communion-status'),communionAdd=$('communion-insert'),communionConfirm=$('communion-confirm'),communionRefresh=$('communion-refresh');
 const communionKeys=['lord','lamb','communion','thanksgiving'],communionSelects=Object.fromEntries(communionKeys.map(k=>[k,$('communion-'+k)]));
 const communionSongAdd=$('communion-song-add'),communionOrder=$('communion-song-order'),communionSongMessage=$('communion-song-message');
 let communionRows=[],communionChosen=[],communionSession=null,communionLoading=false,communionLoaded=false,communionAdding=false,communionRev=0,communionProject=null;
 const communionAPI=()=>window.ScriptoriumMissalCore;
 const communionIdentity=s=>communionAPI().communionSongIdentity(s);
 const communionId=s=>communionAPI().communionSongId(s);
 function communionOptions(){
  const x=communionSelects.communion,old=x.value;x.replaceChildren(new Option('Selecione um canto',''));
  for(const song of communionRows.filter(s=>communionAPI().riteSongMatches(s,'communion')&&!communionChosen.some(z=>z.id===s.id||communionIdentity(z)===communionIdentity(s))))x.append(new Option(song.title+(song.author?' · '+song.author:''),song.id));
  if([...x.options].some(o=>o.value===old))x.value=old;
  communionSongAdd.disabled=!x.value||communionChosen.length>=20||communionLoading||communionAdding;
 }
 function communionRenderOrder(focusIndex=-1,focusAction=''){
  communionOrder.replaceChildren();
  for(const [i,s] of communionChosen.entries()){
   const li=element('li'),name=element('span',s.title+(s.author?' · '+s.author:''),'communion-song-title');
   const controls=element('div',undefined,'communion-song-controls');li.append(name,controls);
   for(const [label,action,off] of [['↑','up',i===0],['↓','down',i===communionChosen.length-1],['Remover','remove',false]]){
    const btn=element('button',label);btn.type='button';btn.disabled=off||communionAdding;btn.dataset.action=action;btn.setAttribute('aria-label',(action==='up'?'Subir ':action==='down'?'Descer ':'Remover ')+s.title);
    btn.onclick=()=>{if(communionAdding)return;let dest=i;if(action==='remove'){communionChosen.splice(i,1);dest=Math.min(i,communionChosen.length-1)}else{dest=i+(action==='up'?-1:1);if(dest<0||dest>=communionChosen.length)return;[communionChosen[i],communionChosen[dest]]=[communionChosen[dest],communionChosen[i]]}communionConfirm.checked=false;communionSongMessage.textContent=action==='remove'?'Canto removido da seleção.':'Ordem atualizada.';communionRenderOrder(dest,action);};
    controls.append(btn);
   }
   communionOrder.append(li);
  }
  $('communion-song-empty').hidden=communionChosen.length!==0;communionOptions();
  if(focusIndex>=0){const target=communionOrder.children[focusIndex]?.querySelector('button[data-action="'+focusAction+'"]:not([disabled])')||communionOrder.children[focusIndex]?.querySelector('button:not([disabled])');target?.focus();}
 }
 function communionReset(){
  communionRev++;communionRows=[];communionChosen=[];communionLoading=false;communionLoaded=false;communionAdding=false;communionConfirm.checked=false;$('communion-daily-authorized').checked=false;$('communion-peace').checked=false;communionSongMessage.textContent='';
  for(const [k,x] of Object.entries(communionSelects)){const first=x.options[0].textContent;x.replaceChildren(new Option(first,''))}
  communionRefresh.disabled=false;communionRenderOrder();
 }
 function communionUI(){
  const at=p?communionAPI().communionSection(p.blocks):-1;
  communionPanel.hidden=at<0||!p||p.kind==='poesia';
  communionAdd.disabled=at<0||!core?.communionRite()||communionLoading||communionAdding||busy;$('communion-connect-bottom').hidden=!!core?.communionRite();
  communionRefresh.disabled=communionLoading||communionAdding;communionOptions();
  if(!core?.communionRite())communionStatus.textContent='Biblioteca ainda indisponível. Toque em Atualizar biblioteca, sem sair do editor.';
  else if(!communionLoading&&!communionAdding)communionStatus.textContent='Rito padrão disponível. Confira a fórmula própria da data após a Comunhão.';
 }
 function communionProjectChanged(){
  const id=ScriptoriumAutosave.identity();if(id!==communionSession||p!==communionProject){communionSession=id;communionProject=p;communionReset();if(p)communionChosen=communionAPI().savedCommunionSongs(p.blocks).map(b=>({id:communionId(b),title:b.title,author:b.author||'',existing:b}));communionRenderOrder()}
  communionUI();
 }
 $('communion-connect').onclick=()=>$('missal-connect').click();
 async function communionList(){
  const c=session(),project=p;if(!c||!p||communionLoading||communionAdding)return;const rev=++communionRev;
  communionLoading=true;communionAdd.disabled=true;communionRefresh.disabled=true;communionSongAdd.disabled=true;communionStatus.textContent='Consultando repertório…';
  try{
   const r=await rpc('songList','');if(c!==session()||p!==project||rev!==communionRev)return;
   communionRows=(r.songs||[]).filter(song=>communionKeys.some(k=>communionAPI().riteSongMatches(song,k)));
   for(const [k,x] of Object.entries(communionSelects)){if(k==='communion')continue;const old=x.value,first=x.options[0].textContent;x.replaceChildren(new Option(first,''));for(const song of communionRows.filter(song=>communionAPI().riteSongMatches(song,k)))x.append(new Option(song.title+(song.author?' · '+song.author:''),song.id));if([...x.options].some(o=>o.value===old))x.value=old;}
   communionLoaded=true;communionRenderOrder();
  }catch(e){if(rev===communionRev)communionSongMessage.textContent=e.message}
  finally{if(rev===communionRev){communionLoading=false;communionUI()}}
 }
 communionPanel.addEventListener('toggle',()=>{communionProjectChanged();if(communionPanel.open){connectCommon();if(!communionLoaded)communionList()}});
 communionRefresh.onclick=communionList;
 Object.values(communionSelects).forEach(x=>x.onchange=()=>{communionConfirm.checked=false;communionOptions()});
 communionSongAdd.onclick=()=>{const id=communionSelects.communion.value,s=communionRows.find(x=>x.id===id&&communionAPI().riteSongMatches(x,'communion'));if(!s||communionAdding||communionChosen.length>=20)return;if(communionChosen.some(x=>x.id===id||communionIdentity(x)===communionIdentity(s)))return;communionChosen.push({id:s.id,title:s.title,author:s.author||''});communionSelects.communion.value='';communionConfirm.checked=false;communionSongMessage.textContent='Canto adicionado à lista.';communionRenderOrder();communionSelects.communion.focus();};
 $('communion-peace').onchange=$('communion-daily-authorized').onchange=()=>{communionConfirm.checked=false};
 communionAdd.onclick=async()=>{if(communionAdding)return;try{
  const c=session(),project=p,stamp=editNo,rev=communionRev,selection=Object.fromEntries(communionKeys.filter(k=>k!=='communion').map(k=>[k,communionSelects[k].value])),ordered=communionChosen.slice(),peace=$('communion-peace').checked,daily=$('communion-daily-authorized').checked,date=p?.date,chosen=selectedCelebration();
  if(!c||!p||busy||pendingSave||!core?.communionRite())throw Error('Abra um projeto e conecte a biblioteca comum.');
  if(communionSelects.communion.value)throw Error('Clique em Adicionar canto para incluir o canto selecionado.');
  if(!communionConfirm.checked)throw Error('Confirme as escolhas com o celebrante.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))throw Error('Informe a data da celebração.');
  communionAdding=true;communionAdd.disabled=true;communionRefresh.disabled=true;communionRenderOrder();
  let formulary=null;if(daily){communionStatus.textContent='Consultando as orações próprias da data…';const url='https://liturgia.up.railway.app/v3/'+date.split('-').reverse().join('-');const res=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(15000)});if(!res.ok)throw Error('Fonte indisponível. Tente novamente ou insira o formulário autorizado manualmente.');const raw=await res.text();if(raw.length>1500000)throw Error('Resposta da fonte acima do limite.');formulary=communionAPI().communionFormulary(JSON.parse(raw),date,chosen);}
  const songs={};for(const k of Object.keys(selection)){const id=selection[k];if(!id)continue;if(!communionRows.some(x=>x.id===id&&communionAPI().riteSongMatches(x,k)))throw Error('Atualize o repertório.');songs[k]=(await rpc('songGet',id)).song;}
  songs.communion=[];
  for(const entry of ordered){if(entry.existing){songs.communion.push({existing:entry.existing});continue}if(!communionRows.some(x=>x.id===entry.id&&communionAPI().riteSongMatches(x,'communion')))throw Error('Um canto selecionado não está mais disponível. Atualize e confira a lista.');const song=(await rpc('songGet',entry.id)).song;if(!song||song.id!==entry.id)throw Error('Canto não localizado.');songs.communion.push(song);}
  if(c!==session()||p!==project||editNo!==stamp||rev!==communionRev||!communionConfirm.checked||peace!==$('communion-peace').checked||daily!==$('communion-daily-authorized').checked||p.date!==date||JSON.stringify(selectedCelebration())!==JSON.stringify(chosen)||Object.keys(selection).some(k=>selection[k]!==communionSelects[k].value)||ordered.length!==communionChosen.length||ordered.some((x,i)=>x!==communionChosen[i])||communionSelects.communion.value)throw Error('O projeto ou seleção mudou. Tente novamente.');
  const existing=p.blocks.some(b=>typeof b.slot==='string'&&b.slot.startsWith('missal:communion:'));
  if(existing&&!confirm('Atualizar os blocos automáticos com os cantos na ordem escolhida? Os cantos salvos mantidos na lista e a oração própria da mesma data serão preservados.'))return;
  const omission=communionAPI().bookletOmissionProjection(p),order=communionAPI().eucharisticSequence(omission.project.blocks);if(omission.errors.length||order.errors.length)throw Error([...omission.errors,...order.errors].join(' '));const result=communionAPI().composeCommunion(communionAPI().bookletOmissionActive(p)?p.blocks:order.blocks,core.communionRite(),{date,peace,songs,formulary,replace:existing});
  p.blocks=result.blocks;communionChosen=communionAPI().savedCommunionSongs(p.blocks).map(b=>({id:communionId(b),title:b.title,author:b.author||'',existing:b}));selected=result.selected;markDirty();renderBlocks();preview(false);communionStatus.textContent='Rito da Comunhão inserido. Confira a antífona ou cantos e a oração própria da celebração.';
 }catch(e){communionStatus.textContent=e.message}finally{communionAdding=false;communionAdd.disabled=!core?.communionRite()||communionLoading||busy||!p;communionRefresh.disabled=communionLoading;communionRenderOrder()}};

 const gPanel=$('greeting-panel'),gSelect=$('greeting-formula'),gText=$('greeting-text'),gStatus=$('greeting-status'),gConfirm=$('greeting-confirm'),gInsert=$('greeting-insert');
const greetingCore=window.ScriptoriumMissalCore;
let greetingProject=null,greetingRows=new Map();
function greetingRefresh(){
 const supported=!!p&&p.kind!=='poesia'&&p.blocks.some(b=>b.kind==='section'&&String(b.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='ritos iniciais');
 gPanel.hidden=!supported;if(!supported)return;
 const current=p.blocks.find(b=>b.slot?.startsWith('liturgy:initial-greeting:'));
 if(greetingProject!==p){greetingProject=p;gConfirm.checked=false;gSelect.value=current?.slot?.split(':').pop()||'';gText.value='';gStatus.textContent='Selecione com o celebrante a fórmula desejada.';}
 const previous=gSelect.value;greetingRows=new Map(core?.initialGreetings?.()||[]);
 gSelect.replaceChildren(new Option('Selecione a saudação',''));
 for(const item of greetingCore.GREETING_CATALOG){const row=greetingRows.get(item.id);gSelect.append(new Option(item.label+(row?'':' · cadastrar texto autorizado'),item.id));}
 gSelect.value=previous;if(!gText.value&&previous){const row=greetingRows.get(previous);if(current?.slot==='liturgy:initial-greeting:'+previous){const line=current.text.split(/\r?\n/)[2];if(line?.startsWith('PR.: '))gText.value=line.slice(5);}else if(row)gText.value=row.text;}
 gInsert.disabled=!gSelect.value||!gText.value.trim()||!gConfirm.checked||busy;
}
gSelect.onchange=()=>{gConfirm.checked=false;const row=greetingRows.get(gSelect.value);gText.value=row?.text||'';gStatus.textContent=row?'Fórmula disponível para conferência.':'Insira somente o texto autorizado e confira com o celebrante.';greetingRefresh()};
gText.oninput=()=>{gConfirm.checked=false;gInsert.disabled=true};gConfirm.onchange=greetingRefresh;
gInsert.onclick=()=>{try{
 if(!p||busy||!gConfirm.checked||!gSelect.value)throw Error('Selecione e confira a fórmula com o celebrante.');
 const original=greetingRows.get(gSelect.value),text=gText.value.trim(),row={id:gSelect.value,text,source:original?.text===text?original.source:'Texto fornecido e conferido pelo usuário'};
 const result=greetingCore.insertInitialGreeting(p.blocks,row);p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);gStatus.textContent='Saudação inserida após o canto de entrada, com as respostas da assembleia. Confira e salve.';
 }catch(e){gStatus.textContent=e.message}};
gPanel.addEventListener('toggle',()=>{if(gPanel.open)connectCommon()});

const commentPanel=$('initial-comment-panel'),commentText=$('initial-comment-text'),commentInsert=$('initial-comment-insert'),commentStatus=$('initial-comment-status');
let commentProject=null,commentCurrent=null;
function commentRefresh(){
 const supported=!!p&&p.kind!=='poesia'&&p.blocks.some(b=>b.kind==='section'&&String(b.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='ritos iniciais');
 commentPanel.hidden=!supported;if(!supported){commentText.value='';commentCurrent=null;commentProject=null;return}
 const current=p.blocks.find(b=>b.slot==='liturgy:commentary:initial');
 if(commentProject!==p||commentCurrent!==current){commentProject=p;commentCurrent=current;commentText.value=current?.text||'';commentStatus.textContent='';}
 commentInsert.disabled=busy||!commentText.value.trim();
}
commentText.oninput=()=>{commentInsert.disabled=busy||!commentText.value.trim();};
commentPanel.addEventListener('toggle',()=>{if(commentPanel.open)commentRefresh()});
commentInsert.onclick=()=>{try{
 if(!p||busy)throw Error('Abra um projeto litúrgico.');
 const result=greetingCore.insertInitialCommentary(p.blocks,commentText.value);
 p.blocks=result.blocks;commentCurrent=p.blocks[result.selected];commentText.value=commentCurrent.text;selected=result.selected;markDirty();renderBlocks();preview(false);
 commentStatus.textContent='Comentário inicial inserido antes do canto de entrada. Confira e salve.';
 }catch(e){commentStatus.textContent=e.message}
};

// The assistant never auto-inserts or transmits the user's project or editing text.
const aiPanel=$('editorial-ai-panel'),aiType=$('editorial-ai-type'),aiConsent=$('editorial-ai-consent'),aiDraft=$('editorial-ai-draft'),aiGenerate=$('editorial-ai-generate'),aiUse=$('editorial-ai-use'),aiCopy=$('editorial-ai-copy'),aiStatus=$('editorial-ai-status'),aiCheck=$('editorial-ai-review');
const aiCount=$('editorial-ai-count'),aiCountWrap=$('editorial-ai-count-wrap');
let aiProject=null,aiStamp='',aiReady=false,aiBusy=false,aiToken=0,aiResult=null,aiJob=null;
const aiGlobal=$('editorial-ai-job');let aiSectionCache=new WeakMap();
function editorialConfirm(title,message,note,accept){
 const dialog=$('editorial-confirm-dialog'),cancel=$('editorial-confirm-cancel'),ok=$('editorial-confirm-accept');
 if(dialog.open)return Promise.resolve(false);
 $('editorial-confirm-title').textContent=title;$('editorial-confirm-message').textContent=message;$('editorial-confirm-note').textContent=note;ok.textContent=accept;
 return new Promise(resolve=>{
  dialog.returnValue='cancel';dialog.addEventListener('close',()=>resolve(dialog.returnValue==='accept'),{once:true});
  cancel.onclick=()=>dialog.close('cancel');ok.onclick=()=>dialog.close('accept');dialog.showModal();cancel.focus();
 });
}
function aiGlobalStatus(message){aiGlobal.hidden=!message;aiGlobal.textContent=message;}
function aiContext(){
 if(!p||p.kind==='poesia'||!p.date||p.liturgyDate!==p.date||!p.celebration?.id)return null;
 const read=p.blocks.filter(b=>b.kind==='reading'&&b.fromDaily&&b.sourceDate===p.date&&b.ref);
 const refs=[...new Set(read.map(b=>b.ref))];
 if(!refs.length||refs.length>12)return null;
 return {date:p.date,celebrationId:p.celebration.id,kind:p.kind,refs,type:aiType.value,consent:true,...(aiType.value==='catechesis'?{count:Number(aiCount.value)}:{})};
}
function aiReset(){
 aiToken++;aiProject=null;aiStamp='';aiReady=false;aiBusy=false;aiResult=null;aiConsent.checked=false;aiCheck.checked=false;aiDraft.value='';aiDraft.readOnly=false;aiStatus.textContent='';if(!aiJob)aiGlobalStatus('');
}
function aiRefresh(){
 aiCountWrap.hidden=aiType.value!=='catechesis';aiDraft.maxLength=aiType.value==='catechesis'?4000:1800;
 const visible=!!p&&p.kind!=='poesia'&&p.blocks.includes(sectionAiTarget)&&!!sectionAiType(sectionAiTarget);aiPanel.hidden=!visible;
 if(!visible){aiReset();return;}
 const stamp=JSON.stringify(aiContext());if(aiProject!==p||aiStamp!==stamp){if(aiProject!==p)aiConsent.checked=false;aiToken++;aiProject=p;aiStamp=stamp;aiBusy=false;aiResult=null;aiCheck.checked=false;aiDraft.value='';aiStatus.textContent=aiJob?'Aguarde a geração anterior terminar antes de pedir outro texto.':'';if(!aiJob)aiGlobalStatus('');}
 aiGenerate.disabled=busy||aiBusy||!!aiJob||!aiReady||!aiContext()||!aiConsent.checked;
 aiDraft.readOnly=aiBusy;
 aiCopy.disabled=aiBusy||!aiDraft.value.trim()||!aiCheck.checked;
 aiUse.disabled=aiCopy.disabled||!aiResult||!['initial','word','intentions','catechesis','thanksgiving'].includes(aiType.value);
 aiUse.hidden=!['initial','word','intentions','catechesis','thanksgiving'].includes(aiType.value);
 if(!aiBusy&&!aiContext())aiStatus.textContent='Na aba Liturgia, confirme a celebração e importe as referências da data.';
}
async function aiConnect(){
 aiRefresh();if(aiJob||aiBusy||aiReady||!p||aiPanel.hidden)return;
 const snapshot=p,token=++aiToken;aiReady=false;
 try{const response=await rpc('aiStatus');if(token!==aiToken||snapshot!==p)return;aiReady=response.available===true;if(!aiReady)aiStatus.textContent='Gemini aguardando ativação pela administração.';else if(aiContext())aiStatus.textContent=Number.isSafeInteger(response.dailyUserLimit)&&response.dailyUserLimit>0?'Gemini disponível · até '+response.dailyUserLimit+' gerações por usuário por dia.':'Gemini disponível · consulte a cota diária.';}
 catch(_){if(token===aiToken&&snapshot===p)aiStatus.textContent='Não foi possível conectar à IA. Você pode escrever manualmente.';}
 finally{if(snapshot===p)aiRefresh();}
}
aiPanel.addEventListener('toggle',()=>{if(aiPanel.open){aiRefresh();if(!aiJob&&!aiReady)aiConnect()}});
aiType.onchange=()=>{aiRefresh();if(aiPanel.open&&!aiReady)aiConnect()};aiCount.onchange=()=>{aiRefresh();if(aiPanel.open&&!aiReady)aiConnect()};aiConsent.onchange=aiRefresh;aiCheck.onchange=aiRefresh;aiDraft.oninput=()=>{aiCheck.checked=false;aiRefresh()};
aiGenerate.onclick=async()=>{
 aiRefresh();const context=aiContext(),snapshot=p;if(!context||aiGenerate.disabled)return;
 const priorDraft=aiDraft.value,priorToken=aiToken,priorStamp=JSON.stringify(context);
 if(priorDraft.trim()){
  if(!await editorialConfirm('Gerar novo rascunho?','O texto atual do campo será substituído pela próxima resposta do Gemini.','Seu livreto permanecerá intacto. Uma nova geração consome uma tentativa da cota.','Gerar novo'))return;
  if(p!==snapshot||aiToken!==priorToken||JSON.stringify(aiContext())!==priorStamp||aiDraft.value!==priorDraft||aiJob||aiGenerate.disabled){aiStatus.textContent='O contexto mudou. Confira antes de gerar novamente.';return;}
 }
 const token=++aiToken,stamp=JSON.stringify(context),job={token,snapshot};aiJob=job;aiBusy=true;aiCheck.checked=false;aiRefresh();aiStatus.textContent='Preparando o texto com Gemini… Você pode continuar editando este livreto; não feche nem recarregue a página.';aiGlobalStatus('Gemini · gerando texto…');
 const delay=setTimeout(()=>{if(aiJob===job){aiGlobalStatus('Gemini · ainda gerando…');if(token===aiToken&&p===snapshot)aiStatus.textContent='O Gemini está demorando mais que o habitual. Pode continuar editando; aguarde a resposta sem enviar outro pedido.'}},20000);
 try{const v=await rpc('aiDraft',context);if(p!==snapshot||token!==aiToken||JSON.stringify(aiContext())!==stamp)return;if(!v||typeof v.draft!=='string'||!v.draft.trim()||v.draft.length>(context.type==='catechesis'?4000:1800))throw Error('A resposta foi inválida.');aiDraft.value=v.draft;aiResult={context:stamp,type:context.type,section:sectionAiTarget};aiStatus.textContent='Leia e revise o rascunho antes de usar. Gerações restantes hoje: '+v.remaining+'.';aiGlobalStatus('Gemini · rascunho pronto em Conteúdo');}
 catch(e){if(token===aiToken&&p===snapshot){aiStatus.textContent=e.message||'Não foi possível gerar o texto.';aiGlobalStatus('Gemini · geração não concluída (Conteúdo)');}}
 finally{clearTimeout(delay);if(aiJob===job){aiJob=null;if(token===aiToken&&p===snapshot){aiBusy=false;aiRefresh();}else{aiGlobalStatus('');if(aiContext())aiStatus.textContent='A tentativa anterior terminou. Gere um texto para o contexto atual.';aiRefresh();if(!aiReady&&aiPanel.open&&!aiPanel.hidden)aiConnect();}}}
};
aiCopy.onclick=async()=>{if(!aiCheck.checked||!aiDraft.value.trim())return;try{await navigator.clipboard.writeText(aiDraft.value);aiStatus.textContent='Texto copiado.';}catch(_){aiDraft.focus();aiDraft.select();aiStatus.textContent='Texto selecionado. Use a opção copiar do dispositivo.'}};
aiUse.onclick=async()=>{
 try{
 if(!p||busy||aiJob||!aiCheck.checked||!aiResult||aiResult.section!==sectionAiTarget||!p.blocks.includes(sectionAiTarget)||JSON.stringify(aiContext())!==aiResult.context)throw Error('Revise o texto e confirme a celebração atual.');
 const project=p,stamp=editNo,token=aiToken,resultRef=aiResult,draft=aiDraft.value,type=aiType.value,section=sectionAiTarget;
 const verifyContext=()=>{if(project!==p||busy||aiJob||editNo!==stamp||aiToken!==token||aiResult!==resultRef||aiDraft.value!==draft||aiType.value!==type||sectionAiTarget!==section||!p.blocks.includes(section)||!aiCheck.checked||JSON.stringify(aiContext())!==resultRef.context)throw Error('O texto ou o projeto mudou. Confira novamente antes de substituir.');};
 
 if(aiType.value==='initial'){
  const before=commentText.value;
  if(before.trim()&&before!==draft){if(!await editorialConfirm('Substituir comentário inicial?','Já existe um comentário inicial neste campo. Deseja usar o rascunho revisado no lugar dele?','O livreto só será atualizado quando você clicar em Inserir / atualizar.','Substituir'))return;verifyContext();if(commentText.value!==before)throw Error('O comentário mudou. Confira novamente.');}
  commentPanel.open=true;commentRefresh();commentText.value=aiDraft.value;commentText.dispatchEvent(new Event('input'));aiStatus.textContent='Rascunho enviado ao comentário inicial. Clique em Inserir / atualizar para aplicar.';
 }else if(aiType.value==='word'){
  const result=greetingCore.insertWordCommentary(p.blocks,aiDraft.value);p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);aiStatus.textContent='Monição inserida antes das leituras, como pendente de revisão.';
 }else if(aiType.value==='catechesis'){
  if(p.blocks.some(b=>b.slot==='liturgy:catechesis'&&b.text)){if(!await editorialConfirm('Substituir catequese?','Já existe uma catequese no livreto. Deseja substituí-la pelo texto revisado?','Apenas a catequese será alterada. Os demais conteúdos permanecerão intactos.','Substituir'))return;verifyContext();}
  const result=greetingCore.insertCatechesis(p.blocks,aiDraft.value,p.kind);p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);aiStatus.textContent='Catequese inserida ao final. Confira a prévia; se sobrar espaço ou passar da última página, edite a quantidade de pares e revise novamente antes de salvar.';
 }else if(aiType.value==='thanksgiving'){
  if(!draft.trim()||draft.length>1800||/[<>]/u.test(draft)||sectionAiType(section)!=='thanksgiving')throw Error('Use uma reflexão pastoral em texto simples.');
  const range=sectionBounds(section);if(!range)throw Error('A seção foi removida.');const slot='editorial:ai:reflection',existing=p.blocks.slice(range.start+1,range.end).filter(b=>b.slot===slot);
  if(existing.length>1)throw Error('Há reflexões duplicadas nesta seção. Confira os blocos.');
  if(existing.length){if(!await editorialConfirm('Substituir reflexão pastoral?','Já existe uma reflexão gerada nesta seção. Deseja substituí-la?','Somente a reflexão desta seção será alterada.','Substituir'))return;verifyContext();}
  const block={kind:'text',title:'Reflexão pastoral',slot,text:draft.trim(),source:'Redação pastoral original · revisar (não é texto do Missal)',state:'pending'};
  const before=p.blocks.slice(range.start+1,range.end),rest=before.filter(b=>b.slot!==slot&&!(b.kind==='text'&&!b.text?.trim()&&!b.slot&&sectionNorm(b.title)===sectionNorm(section.title)));
  let at=rest.length;if(existing.length){at=Math.max(0,before.indexOf(existing[0]));at=Math.min(at,rest.length)}
  else if(/^rito (?:da|de) comunhao$/.test(sectionNorm(section.title))){const post=rest.findIndex(b=>b.slot==='missal:communion:post');if(post>=0)at=post;}
  rest.splice(at,0,block);const next=[...p.blocks.slice(0,range.start+1),...rest,...p.blocks.slice(range.end)];
  if(next.length>300||JSON.stringify(next).length>750000)throw Error('Limite de conteúdo do projeto.');
  p.blocks=next;selected=next.indexOf(block);markDirty();renderBlocks();preview(false);aiStatus.textContent='Reflexão pastoral inserida nesta seção. Confira antes de salvar.';
 }else if(aiType.value==='intentions'){
  if(p.blocks.some(b=>b.slot==='liturgy:intercessions'&&b.text)){if(!await editorialConfirm('Substituir preces dos fiéis?','Já existem preces no livreto. Deseja substituí-las pelo rascunho revisado?','Apenas as preces serão alteradas. Os demais conteúdos permanecerão intactos.','Substituir'))return;verifyContext();}
  const result=greetingCore.insertIntercessions(p.blocks,aiDraft.value);p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);aiStatus.textContent='Preces inseridas no livreto. Confira com o celebrante antes de finalizar.';
 }
 }catch(e){aiStatus.textContent=e.message;}
};

function adoptAiSection(old,next,keepDraft){
 if(keepDraft&&old&&p.blocks.includes(old))aiSectionCache.set(old,{stamp:aiStamp,type:aiType.value,count:aiCount.value,value:aiDraft.value,result:aiResult,reviewed:aiCheck.checked,consent:aiConsent.checked,status:aiStatus.textContent});
 const type=sectionAiType(next);if(type){aiType.value=type;aiType.disabled=true;aiCount.value='4';}
 const cached=next&&aiSectionCache.get(next);
 if(cached&&cached.type===type&&type==='catechesis')aiCount.value=cached.count;
 aiStamp='';aiRefresh();
 if(cached&&cached.type===type&&cached.stamp===JSON.stringify(aiContext())){aiDraft.value=cached.value;aiResult=cached.result;aiCheck.checked=cached.reviewed;aiConsent.checked=cached.consent;aiStatus.textContent=cached.status;aiRefresh();}
}
window.ScriptoriumAiUI=Object.freeze({refresh:aiRefresh,isGenerating:()=>!!aiJob,resetSectionCache:()=>{aiSectionCache=new WeakMap()},adoptSection:adoptAiSection,openSection:()=>{aiRefresh();if(!aiReady&&!aiJob)aiConnect();}});

 const finalPanel=$('final-rite-panel'),finalBlessing=$('final-blessing-formula'),finalDismissal=$('final-dismissal-formula'),finalBlessingText=$('final-blessing-text'),finalDismissalText=$('final-dismissal-text'),finalConfirm=$('final-rite-confirm'),finalInsert=$('final-rite-insert'),finalStatus=$('final-rite-status'),finalContextNote=$('final-rite-context');
let finalProject=null,finalBlessingRows=new Map(),finalDismissalRows=new Map(),finalStamp='';
function finalReset(){finalProject=null;finalStamp='';finalBlessingRows.clear();finalDismissalRows.clear();finalBlessing.value='';finalDismissal.value='';finalBlessingText.value='';finalDismissalText.value='';finalConfirm.checked=false;finalStatus.textContent='';}
function finalRefresh(){
 const api=window.ScriptoriumMissalCore,supported=!!p&&p.kind!=='poesia'&&p.blocks.some(b=>b.kind==='section'&&String(b.title).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase()==='ritos finais');
 finalPanel.hidden=!supported;if(!supported){finalReset();return}
 const context=api.finalRiteContext(p),stamp=JSON.stringify([p.date,p.liturgyDate,p.celebration?.id,p.kind]);
 const newProject=finalProject!==p,newContext=finalStamp!==stamp;
 let bid=finalBlessing.value,did=finalDismissal.value;
 finalBlessingRows=new Map([[api.FINAL_DEFAULTS.blessing.id,api.FINAL_DEFAULTS.blessing],...(core?.finalBlessings?.()||[])]);
 finalDismissalRows=new Map([[api.FINAL_DEFAULTS.dismissal.id,api.FINAL_DEFAULTS.dismissal],...(core?.dismissals?.()||[])]);
 const currentB=p.blocks.find(b=>b.slot?.startsWith('liturgy:final-blessing:')),currentD=p.blocks.find(b=>b.slot?.startsWith('liturgy:final-dismissal:'));
 if(newProject){finalProject=p;bid=currentB?.slot.split(':').pop()||'blessing-simple';did=currentD?.slot.split(':').pop()||'dismissal-accompany';finalBlessingText.value=currentB?.text||finalBlessingRows.get(bid)?.text||'';finalDismissalText.value=currentD?.text||finalDismissalRows.get(did)?.text||'';finalConfirm.checked=false;finalStatus.textContent='Confira a escolha com o celebrante.'}
 if(newContext){finalStamp=stamp;finalConfirm.checked=false;}
 const fill=(select,catalog,rows,value,current)=>{
  const merged=new Map(catalog.map(x=>[x.id,x]));for(const [id,row] of rows)merged.set(id,row);
  // Preserve a custom saved option even if the common library was changed.
  if(current&&!merged.has(value))merged.set(value,{id:value,title:'Fórmula salva no livreto',context:'proper',type:current.slot.includes('blessing:')?'solemn':undefined});
  const groups=new Map();
  select.replaceChildren(new Option('Selecione uma fórmula',''));
  for(const x of merged.values()){
   const label=x.id.startsWith('blessing-people-ref-')?'Orações sobre o povo · referência de 2019':(context!==null&&x.context===context?'Sugestões para o tempo do dia':(x.type?api.FINAL_TYPES[x.type]||'Outras':'Despedidas'));
   if(!groups.has(label)){const group=document.createElement('optgroup');group.label=label;groups.set(label,group)}
   groups.get(label).append(new Option(x.title+(rows.has(x.id)?'':' · cadastrar texto autorizado'),x.id));
  }
  const first=groups.get('Sugestões para o tempo do dia');if(first)select.append(first);
  for(const group of groups.values())if(group!==first)select.append(group);
  select.value=value;
 };
 fill(finalBlessing,api.BLESSING_CATALOG,finalBlessingRows,bid,currentB);
 fill(finalDismissal,api.DISMISSAL_CATALOG,finalDismissalRows,did,currentD);
 if(!newProject&&!finalBlessingText.value&&bid&&finalBlessingRows.has(bid))finalBlessingText.value=finalBlessingRows.get(bid).text;
 if(!newProject&&!finalDismissalText.value&&did&&finalDismissalRows.has(did))finalDismissalText.value=finalDismissalRows.get(did).text;
 finalContextNote.textContent=context?'Formulário selecionado: '+api.FINAL_CONTEXTS[context]+'. Confira a fórmula autorizada para esta celebração.':'Selecione a liturgia da data para ver as sugestões do tempo litúrgico. A fórmula simples continua disponível.';
 finalInsert.disabled=busy||!finalConfirm.checked||!finalBlessing.value||!finalDismissal.value||!finalBlessingText.value.trim()||!finalDismissalText.value.trim();
}
function finalChange(which){
 finalConfirm.checked=false;
 const select=which==='blessing'?finalBlessing:finalDismissal,rows=which==='blessing'?finalBlessingRows:finalDismissalRows,area=which==='blessing'?finalBlessingText:finalDismissalText;const row=rows.get(select.value);area.value=row?.text||'';
 finalStatus.textContent=row?'Fórmula carregada para conferência.':'Cadastre o texto autorizado da fórmula, com PR.: e AS.:, e PR. ou DIÁCONO: no convite à bênção, quando previsto, sem orientações exclusivas do celebrante.';
 finalRefresh();
}
finalBlessing.onchange=()=>finalChange('blessing');finalDismissal.onchange=()=>finalChange('dismissal');
for(const el of [finalBlessingText,finalDismissalText])el.oninput=()=>{finalConfirm.checked=false;finalInsert.disabled=true};
finalConfirm.onchange=finalRefresh;
finalPanel.addEventListener('toggle',()=>{if(finalPanel.open)connectCommon()});
finalInsert.onclick=()=>{
 try{
  if(!p||busy||!finalConfirm.checked)throw Error('Confira as fórmulas com o celebrante.');
  const api=window.ScriptoriumMissalCore;
  function choice(id,text,rows,catalog,isBlessing){
   const row=rows.get(id)||catalog.find(x=>x.id===id);
   if(!row)throw Error('A fórmula salva não está disponível no catálogo. Selecione e confira outra opção.');
   return {...row,text:text.trim(),source:row.text===text.trim()?row.source:'Texto autorizado e conferido pelo usuário'};
  }
  const blessing=choice(finalBlessing.value,finalBlessingText.value,finalBlessingRows,api.BLESSING_CATALOG,true),dismissal=choice(finalDismissal.value,finalDismissalText.value,finalDismissalRows,api.DISMISSAL_CATALOG,false);
  const context=api.finalRiteContext(p);
  if(context&&[blessing,dismissal].some(x=>!['general','proper',context].includes(x.context))&&!confirm('A fórmula pertence a outro contexto litúrgico. O celebrante confirmou que ela pode ser utilizada nesta celebração?'))return;
  const result=api.insertFinalRite(p,blessing,dismissal);
  if(p.blocks.some(b=>b.slot?.startsWith('liturgy:final-blessing:'))&&!confirm('Atualizar os Ritos Finais já inseridos? Os demais blocos serão preservados.'))return;
  p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();preview(false);finalConfirm.checked=false;finalRefresh();finalStatus.textContent='Bênção e despedida inseridas antes do canto final. Confira e salve.';
 }catch(e){finalStatus.textContent=e.message}
};

 function prayerAction(){const info=window.ScriptoriumMissalCore.prayerReplacementInfo(p);$('missal-replacement-status').textContent=info.section<0?'Inclua uma seção Liturgia Eucarística no projeto.':(info.indices.length?'Ao atualizar, '+info.indices.length+' bloco(s) identificados da oração e do Santo serão substituídos. Os demais conteúdos serão preservados.':'A oração será inserida após o ofertório, antes do Rito da Comunhão.')+(info.omitted?' A opção de omitir a oração será desmarcada.':'')+(info.santos.length>1?' Há mais de um Santo; escolha qual manter ou o texto do Missal.':'');add.disabled=prayerInserting||santoLoading||!p||info.section<0||!core||!select.value||!core.get(select.value).textAvailable;}
 function refresh(){aiRefresh();commentRefresh();greetingRefresh();finalRefresh();communionUI();if(!core){prayerAction();return}const info=window.ScriptoriumMissalCore.prayerReplacementInfo(p),value=select.value||(info.ids.length===1?info.ids[0]:'');select.replaceChildren(new Option('Selecione a oração',''));for(const x of core.list())select.append(new Option(x.title+(x.textAvailable?' · texto disponível':' · referência'),x.id));select.value=[...select.options].some(o=>o.value===value)?value:'';prayerAction();const link=$('missal-reference'),ref=select.value&&core.get(select.value).reference;link.hidden=!ref;if(ref)link.href=ref;else link.removeAttribute('href');formulaUI();}
 function session(){const current=ScriptoriumAutosave.identity();if(owner!==current){core?.clear();stopConnection();clearSanto();communionReset();owner=current;loadedOwner=null;revision=0;authorized.checked=false;refresh()}return current}
 async function load(){const c=session();if(!c)throw Error('Entre no Scriptorium primeiro.');if(core)return core;
  if(!loading)loading=fetch('missal-catalog-v1.json',{credentials:'same-origin'}).then(r=>{if(!r.ok)throw Error('Catálogo indisponível.');return r.json()}).then(data=>{catalogData=data;core=window.ScriptoriumMissalCore.create(data);refresh();return core}).finally(()=>{loading=null});
  return loading;
 }
 const libAdmin=$('missal-library-admin'),libImportFile=$('missal-library-file'),libImportAuthorized=$('missal-library-authorized'),libImport=$('missal-library-import'),libStatus=$('missal-library-status');
 let connection=null,libraryReady=false,libraryBusy=false,libraryAdmin=false,libraryData=null;
 function stopConnection(){finalReset();aiReset();commentText.value="";commentCurrent=null;commentProject=null;libraryData=null;greetingProject=null;greetingRows.clear();gText.value="";gSelect.value="";gConfirm.checked=false;connection=null;libraryReady=false;libraryBusy=false;libraryAdmin=false;libAdmin.hidden=true;libImportFile.value='';libImportAuthorized.checked=false;libImport.disabled=true}
 function updateLibraryButtons(){for(const id of ['missal-connect','communion-connect','communion-connect-bottom'])$(id).disabled=libraryBusy;libAdmin.hidden=!libraryAdmin;libImport.disabled=libraryBusy||!libraryAdmin||!libImportAuthorized.checked||!libImportFile.files.length}
 function libraryMessage(text){$('missal-library-state').textContent=text;libStatus.textContent=text;if(!core?.communionRite())communionStatus.textContent=text}
 function libraryAccept(r,c){
  if(c!==session())throw Error('Sessão ou projeto mudou.');
  if(!r||!Number.isSafeInteger(r.revision)||r.revision<0||typeof r.admin!=='boolean'||r.revision===0&&r.data!==null||r.revision>0&&!r.data)throw Error('Resposta da biblioteca inválida.');
  let candidate=window.ScriptoriumMissalCore.create(catalogData),count=0;
  if(r.data){const raw=JSON.stringify(r.data);if(raw.length>130000)throw Error('Biblioteca acima do limite.');count=candidate.importFile(raw,true)}
  core=candidate;libraryData=r.data;revision=r.revision;libraryReady=true;libraryAdmin=r.admin;loadedOwner=c;refresh();updateLibraryButtons();
  libraryMessage(r.data?count+' oração(ões) na biblioteca comum · revisão '+revision+'. Conectada pelo login do Scriptorium.':'A biblioteca comum ainda não foi cadastrada; consulte o administrador.');
  if(core.communionRite())communionStatus.textContent='Biblioteca conectada automaticamente. Rito padrão disponível.';
 }
 async function connectCommon(force=false){
  const c=session();if(!c)return;if(connection?.owner===c)return connection.promise;if(libraryReady&&loadedOwner===c&&!force)return;
  const request={owner:c,promise:null};connection=request;libraryBusy=true;updateLibraryButtons();libraryMessage('Conectando biblioteca pelo seu login…');
  request.promise=(async()=>{try{await load();const r=await rpc('missalLibraryGet');if(connection!==request||c!==session())return;libraryAccept(r,c)}
   catch(e){if(connection===request&&c===session())libraryMessage(e.message==='Confira os dados, o formato e o tamanho do projeto.'?'A biblioteca integrada está sendo configurada. Tente novamente após a atualização.':e.message)}
   finally{if(connection===request){connection=null;libraryBusy=false;updateLibraryButtons();communionUI();if(!core?.communionRite())communionStatus.textContent=$('missal-library-state').textContent;}}
  })();return request.promise;
 }
 $('missal-connect').addEventListener('click',()=>connectCommon(true));
 $('communion-connect-bottom').addEventListener('click',()=>connectCommon(true));
 libImportFile.onchange=libImportAuthorized.onchange=updateLibraryButtons;
 libImport.onclick=async()=>{const c=session(),f=libImportFile.files[0];if(!c||!libraryAdmin||!f||!libImportAuthorized.checked||libraryBusy)return;
  if(f.size>130000){libraryMessage('Arquivo acima do limite.');return}
  const baseRevision=revision,request={owner:c,promise:null},oldFile=f;connection=request;libraryBusy=true;updateLibraryButtons();
  try{const raw=await f.text();let data=JSON.parse(raw);if(c!==session()||connection!==request||!libImportAuthorized.checked||libImportFile.files[0]!==oldFile)throw Error('A seleção mudou.');
   await load();if(!Array.isArray(data.items)&&(data.finalBlessings!==undefined||data.dismissals!==undefined))data=window.ScriptoriumMissalCore.mergeFinalLibrary(libraryData,data);if(!Array.isArray(data.items)&&data.initialGreetings!==undefined)data=window.ScriptoriumMissalCore.mergeGreetingsLibrary(libraryData,data);else if(data.initialGreetings===undefined&&libraryData?.initialGreetings)data={...data,initialGreetings:libraryData.initialGreetings};for(const key of ['finalBlessings','dismissals'])if(data[key]===undefined&&libraryData?.[key])data={...data,[key]:libraryData[key]};const candidate=window.ScriptoriumMissalCore.create(catalogData);candidate.importFile(JSON.stringify(data),true);
   if(revision>0&&!confirm('Atualizar a biblioteca comum para todos os usuários ativos? Os projetos salvos não serão alterados.'))return;
   const r=await rpc('missalLibrarySave',{authorized:true,baseRevision,data});if(c!==session()||connection!==request)return;libraryAccept(r,c);libImportFile.value='';libImportAuthorized.checked=false;libraryMessage('Biblioteca comum atualizada · revisão '+revision+'.');
  }catch(e){if(connection===request)libraryMessage(e.message)}
  finally{if(connection===request){connection=null;libraryBusy=false;updateLibraryButtons();communionUI()}}
 };

 $('date').addEventListener('change',()=>{calendarReset();if(panel.open)formulaUI()});$('day-celebration').addEventListener('change',()=>{if(panel.open)formulaUI()});panel.addEventListener('toggle',()=>{if(panel.open){connectCommon();if(!santoLoaded)listSanto();prayerAction()}});
 select.addEventListener('change',()=>{session();refresh();if(select.value&&core){const x=core.get(select.value);notice.textContent=x.textAvailable?(p?.kind==='primeira'&&x.firstCommunionText?'O texto próprio da Primeira Comunhão será utilizado; confira prefácio, tempo litúrgico e aclamação com o celebrante.':'Texto disponível para revisão e inserção.'):'Referência disponível; texto integral ainda não importado.'}});
 file.addEventListener('change',async()=>{const f=file.files[0],c=session();if(!f)return;try{if(!c)throw Error('Entre no Scriptorium primeiro.');if(!authorized.checked)throw Error('Confirme a autorização de uso antes de importar.');if(f.size>window.ScriptoriumMissalCore.MAX)throw Error('Arquivo muito grande.');const raw=await f.text();const service=await load();if(c!==session())return;const count=service.importFile(raw,authorized.checked);notice.textContent=count+' oração(ões) disponível(is) nesta sessão.';refresh()}catch(e){notice.textContent=e.message}finally{file.value=''}});
 add.addEventListener('click',async()=>{
  if(prayerInserting)return;const project=p,stamp=editNo,c=session(),id=select.value;
  try{
   if(!c||!project||project.kind==='poesia'||!core||busy||pendingSave)throw Error('Abra um livreto litúrgico e aguarde a gravação.');
   if(!id||!core.get(id).textAvailable)throw Error('Selecione uma oração com texto integral disponível na biblioteca.');
   if(!prefaceConfirm.checked)throw Error('Marque a confirmação das escolhas com o celebrante.');
   prayerInserting=true;prayerAction();notice.textContent='Preparando a oração completa e o Santo…';
   const options=[prefaceSelect.value,temporal.value,acclamation.value,santoSelect.value];const choice=selectedPreface(id);
   // Resolve the date before applying the authorized formula; never guess
   // "ordinary" when the calendar is unavailable or ambiguous.
   if(['oe-i','oe-ii'].includes(id)){await ensureTemporal();if(!temporal.value)throw Error('Escolha a fórmula da data no campo acima.');}
   if(options[1]!==temporal.value){prefaceConfirm.checked=false;throw Error('A fórmula da data foi atualizada. Confira-a e confirme novamente.');}
   const block=applySelectedPreface(await applyFormula(core.block(id,project.kind)),id,choice),song=await selectedSanto();
   if(project!==p||stamp!==editNo||c!==session()||id!==select.value||!prefaceConfirm.checked||JSON.stringify(options)!==JSON.stringify([prefaceSelect.value,temporal.value,acclamation.value,santoSelect.value]))throw Error('O projeto ou as escolhas mudaram. Confira novamente.');
   const result=window.ScriptoriumMissalCore.replaceEucharisticPrayer(p,block,song);
   p.blocks=result.blocks;selected=result.selected;markDirty();renderBlocks();addSavedSanto(true);prefaceConfirm.checked=false;prayerAction();preview(false);
   notice.textContent=result.replaced?'Oração Eucarística atualizada. Os blocos antigos foram substituídos e os demais conteúdos preservados. Salve o projeto.':'Oração Eucarística inserida antes do Rito da Comunhão. Confira a prévia e salve.';
  }catch(e){notice.textContent=e.message}
  finally{prayerInserting=false;prayerAction()}
 });
 $('logout').addEventListener('click',()=>{core?.clear();stopConnection();clearSanto();communionReset();authorized.checked=false;refresh()},{capture:true});
 window.ScriptoriumMissalPanel=Object.freeze({projectChanged:()=>{session();if(prayerProject!==p){prayerProject=p;select.value='';prefaceKey='';prefaceConfirm.checked=false;clearSanto();refresh()}panel.hidden=!p||p.kind==='poesia';communionProjectChanged();aiRefresh();commentRefresh();greetingRefresh();finalRefresh();if(!panel.hidden){connectCommon();if(panel.open&&!santoLoaded)listSanto()}}});
})();
