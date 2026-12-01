const storageKey = 'diario-climber-v1';
const fresh = () => ({version:1,entries:[],cycle:false});
let state = fresh();
try {
  const saved = cloudMode || !configurationLoaded?null:JSON.parse(localStorage.getItem(storageKey));
  if (validateBackup(saved)) state=saved;
} catch {}
const view = document.querySelector('#view');
const toast = document.querySelector('#toast');
let toastTimer;
let editId = null;
let climbFilter = '';
let circuitFilter = '';
let repeatCircuitId = null;
let forceTab = 'pull';
let forceFilter = '';
let historyLimit = 12;
let suggestion = null;
let noteTimer;
const esc = value => String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[char]);
const fmt = value => new Intl.NumberFormat('it-IT',{maximumFractionDigits:2}).format(value);
const shortDate = date => new Intl.DateTimeFormat('it-IT',{day:'numeric',month:'short',year:'numeric'}).format(new Date(date+'T12:00:00'));
const loadText = load => load===0?'corpo libero':load<0?`${fmt(-load)} kg di assistenza`:`+${fmt(load)} kg`;
const hero = (title,details) => `<div class="hero"><h1>${title}</h1><p>${details}</p></div>`;
const button = (label, action, value='', cls='') => `<button type="button" class="${cls}" data-action="${action}" data-value="${esc(value)}">${label}</button>`;
const option = (value,label,selected) => `<option value="${esc(value)}" ${value===selected?'selected':''}>${esc(label)}</option>`;
const select = (label,name,options,selected) => `<label>${label}<select name="${name}">${options.map(item=>Array.isArray(item)?option(...item,selected):option(item,item,selected)).join('')}</select></label>`;
const textField = (label,name,value,placeholder='',required=false) => `<label>${label}<input name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" maxlength="160" ${required?'required':''}></label>`;
const numField = (label,name,value,min,max,step=1,required=true) => `<label>${label}<input type="number" inputmode="${step===1?'numeric':'decimal'}" name="${name}" value="${esc(value)}" min="${min}" max="${max}" step="${step}" ${required?'required':''}></label>`;
const dateField = date => `<label>Data<input type="date" name="date" value="${esc(date??dateKey())}" required></label>`;
const byDate = entries => [...entries].reverse().sort((a,b)=>b.date.localeCompare(a.date));
const successful = item => item.done>0;
const noteBox = (notes,parse=true) => `<label>Note<textarea name="notes" maxlength="3000" placeholder="${parse?'Es. Oggi ho fatto solo due serie e ho aumentato 5 kg di zavorra':'Come ti sei sentito?'}">${esc(notes)}</textarea></label>${parse?`<div class="row">${button('Leggi i dati dalle note','parse')}</div><div data-suggestion aria-live="polite"></div>`:''}`;
const effortOptions = [['','Non indicato'],...Array.from({length:10},(_,i)=>String(i+1))];
const effortField = value => select('Sforzo percepito (1–10)','effort',effortOptions,String(value??''));
const readEffort = value => value==='' ? undefined : Number(value);
const effortText = effort => effort===undefined ? '' : `Sforzo ${effort}/10`;
const protocolSelect = value => select('Protocollo','protocol',Object.entries(protocols).map(([id,p])=>[id,p.name]),value);
const entryTitle = item => item.kind==='activity'?item.activity: ['climb','circuit'].includes(item.kind)?item.name:item.kind==='pull'?'Trazioni':item.kind==='hang'?protocols[item.protocol].name:'Recupero';
function notify(text) {
  toast.textContent=text;
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>{toast.textContent='';},4200);
}
function persist(next) {
  if (cloudMode) return queueCloudSave(next);
  try {
    localStorage.setItem(storageKey,JSON.stringify(next));
    state=next;
    return true;
  } catch {
    notify('Salvataggio non riuscito. Controlla lo spazio del browser.');
    return false;
  }
}
function writeEntry(item) {
  if (!validEntry(item)) {notify('Controlla i valori inseriti.');return false;}
  const exists=state.entries.some(entry=>entry.id===item.id);
  if (!persist({...state,entries:exists?state.entries.map(entry=>entry.id===item.id?item:entry):[...state.entries,item]})) return false;
  editId=null;
  notify(cloudMode?'Voce inserita. Sincronizzazione in corso.':'Voce salvata');
  return true;
}
function itemDetails(item) {
  if (item.kind==='climb') return [item.type,item.angle && item.angle+'°',item.setup,item.place,item.grade,item.benchmark && 'Benchmark',item.outcome,item.attempts && item.attempts+' tentativi'];
  if (item.kind==='pull') return [`${item.done}/${item.planned} serie`,`${item.reps} rip./serie`,loadText(item.load),effortText(item.effort)];
  if (item.kind==='hang') return [`${item.done}/${item.planned} serie`,`${fmt(item.edge)} mm`,loadText(item.load),effortText(item.effort),item.results.length && 'Ripetizioni per serie: '+item.results.join(' · ')];
  if (item.kind==='circuit') return [item.style,item.place,item.angle+'°',item.target+' mov./giro',
    'Prese '+item.holds.toLowerCase(),'Movimenti '+item.difficulty.toLowerCase(),
    'Giri: '+item.rounds.join(' · '),circuitTotals(item.rounds).moves+' movimenti totali',
    item.rest!==undefined && 'Recupero '+item.rest+' s',item.minutes!==undefined && fmt(item.minutes)+' min in parete',
    effortText(item.effort),item.pump!==undefined && 'Pump '+item.pump+'/10'];
  if (item.kind==='activity') return [healthSources[item.source].label,`${fmt(item.minutes)} min`,
    item.distance!==undefined && `${fmt(item.distance)} km`,item.heartRate!==undefined && `${fmt(item.heartRate)} bpm medi`];
  return [item.energy && 'Energia '+item.energy+'/5',item.sleep && 'Sonno '+fmt(item.sleep)+' h',state.cycle && item.cycle];
}
function entryCard(item,actions=true) {
  return `<article class="card"><p class="label">${shortDate(item.date)}</p><h3>${esc(entryTitle(item))}</h3>
  <div class="badges section">${itemDetails(item).filter(Boolean).map(tag=>`<span>${esc(tag)}</span>`).join('')}</div>
  ${item.notes?`<p class="note">${esc(item.notes)}</p>`:''}
  ${actions?`<div class="row section">${item.kind==='circuit'?button('Ripeti circuito','circuit-repeat',item.id):''}${item.kind==='activity'?'':button('Modifica','edit',item.id)}${button('Elimina','delete',item.id)}</div>`:''}</article>`;
}
function history(entries,title='Storico') {
  return `<section class="section"><h2>${title}</h2><div class="grid section">${byDate(entries).slice(0,historyLimit).map(item=>entryCard(item)).join('') || '<p class="muted">Nessuna voce da mostrare.</p>'}</div>
  ${entries.length>historyLimit?`<div class="section">${button('Mostra altre voci','more')}</div>`:''}</section>`;
}
function overview() {
  const climbs=state.entries.filter(item=>item.kind==='climb');
  const unique = entries => new Set(entries.filter(closed).map(item=>[item.type,item.angle,item.setup,item.place,item.name].join('|').toLowerCase())).size;
  const pulls=state.entries.filter(item=>item.kind==='pull' && successful(item));
  const hangs=state.entries.filter(item=>item.kind==='hang' && successful(item));
  const bestPull=pulls.reduce((best,item)=>!best || item.load>best.load || item.load===best.load && item.reps>best.reps?item:best,null);
  const groups = new Map();
  for (const item of byDate(hangs)) {
    const key=item.protocol+'|'+item.edge;
    if (!groups.has(key) || groups.get(key).load<item.load) groups.set(key,item);
  }
  return `<section class="feature"><div class="feature-copy"><h1>I tuoi progressi</h1>
    <p>Salite, allenamenti e recupero.</p><a class="button primary" href="#scalata">Registra una salita</a></div>
    <img src="./media/boulder.webp" width="1280" height="853" alt="Un climber sale un blocco di granito nel bosco"></section>
  <div class="stats section">${[['MoonBoard 25°',unique(climbs.filter(item=>item.angle==='25'))],['MoonBoard 40°',unique(climbs.filter(item=>item.angle==='40'))],['Outdoor',unique(climbs.filter(item=>['Boulder outdoor','Falesia','Trad','Multipitch'].includes(item.type)))]].map(([label,count])=>`<article class="card"><p class="label">${label}</p><strong class="metric">${count}</strong><p class="muted">Chiuse</p></article>`).join('')}</div>
  <div class="row between section"><h2>Allenamento</h2><div class="row">
    ${cloudMode?'<a class="button" href="#report">Report</a>':''}<a class="button" href="#forza">Registra forza</a><a class="button" href="#circuiti">Registra circuito</a><a class="button" href="#timer">Avvia timer</a></div></div>
  <div class="grid section"><section class="card"><p class="label">Trazioni</p><h2>${bestPull?loadText(bestPull.load):'Nessun carico registrato'}</h2><p class="muted">${bestPull?`Miglior carico · ${bestPull.done} serie × ${bestPull.reps} rip.`:'Aggiungi una sessione per vedere il tuo miglior carico.'}</p></section>
  <section class="card"><p class="label">Sospensioni</p><h2>Carichi per tacca</h2>${[...groups.values()].map(item=>`<p>${esc(protocols[item.protocol].name)} · ${fmt(item.edge)} mm · <strong>${loadText(item.load)}</strong></p>`).join('') || '<p class="muted">I carichi saranno separati per protocollo e tacca.</p>'}</section></div>
  <div class="activity-feed">${history(state.entries,'Attività recenti')}</div>`;
}
function climbPage() {
  const item=state.entries.find(entry=>entry.id===editId)??climbDraft??{};
  const type=item.type??'MoonBoard';
  const moon=type==='MoonBoard';
  const entries=state.entries.filter(entry=>entry.kind==='climb' && (!climbFilter || entry.angle===climbFilter || entry.type===climbFilter));
  return `${hero('Scalata','Blocchi MoonBoard, progetti outdoor e vie, tutti nello stesso diario.')}
  <div class="grid section"><section class="card"><h2>${editId?'Modifica salita':'Registra una salita'}</h2>
  <form class="stack section" data-form="climb">
    <div class="fields">${dateField(item.date)}${select('Disciplina','type',types,type)}</div>
    ${textField('Nome del blocco o della via','name',item.name,'Es. Equilibrium',true)}
    <div class="fields"><div data-moon ${moon?'':'hidden'}>${select('Inclinazione','angle',[['25','25°'],['40','40°']],item.angle||'25')}</div>
    <div data-moon ${moon?'':'hidden'}>${textField('Setup MoonBoard','setup',item.setup,'Es. 2016, 2019, 2024')}</div></div>
    <div class="fields"><div data-outdoor ${moon?'hidden':''}>${textField('Zona o palestra','place',item.place,'Es. Chironico, Varazze, Valle Orco')}</div>
    ${textField('Grado','grade',item.grade,'Es. 6C+, 7a, VI')}</div>
    <label class="check" data-moon ${moon?'':'hidden'}><input type="checkbox" name="benchmark" ${item.benchmark?'checked':''}> Benchmark</label>
    <div class="fields">${select('Esito','outcome',outcomes,item.outcome??'Chiusa')}${numField('Tentativi','attempts',item.attempts??1,0,999)}</div>
    ${noteBox(item.notes)}
    <div class="row"><button class="primary">Salva salita</button>${editId || climbDraft?button('Annulla','cancel-edit'):''}</div>
  </form></section>
  <section class="card"><h2>Filtra lo storico</h2><div class="section">${select('Disciplina o inclinazione','climb-filter',[['','Tutte'],['25','MoonBoard 25°'],['40','MoonBoard 40°'],...types.slice(1)],climbFilter)}</div>
  <p class="muted">Usa «Progetto» per tenere a vista i blocchi e le vie da chiudere. Quando li chiudi, modifica la voce con il nuovo esito.</p></section></div>${history(entries)}`;
}
function comparableForce(a,b) {
  if (a.kind!==b.kind || a.load!==b.load || a.done!==b.done) return false;
  if (a.kind==='pull') return a.reps===b.reps;
  if (a.protocol!==b.protocol || a.edge!==b.edge) return false;
  const partialReps = item => item.results
    .filter(count=>count>0 && count<protocols[item.protocol].reps).sort((x,y)=>x-y).join(',');
  return partialReps(a)===partialReps(b);
}
function effortComparison(entries) {
  const [latest,...older]=byDate(entries.filter(entry=>entry.effort!==undefined && entry.done>0));
  const previous=latest && older.find(entry=>comparableForce(latest,entry));
  return `<section class="section"><h3>Confronto dello sforzo</h3>${previous
    ?`<p><strong>${previous.effort}/10 → ${latest.effort}/10</strong> · ${loadText(latest.load)} · ${latest.done} serie</p>
      <p class="muted">${latest.kind==='pull'?latest.reps+' rip./serie':esc(protocols[latest.protocol].name)+' · '+fmt(latest.edge)+' mm'} · ${shortDate(previous.date)} → ${shortDate(latest.date)}</p>`
    :'<p class="muted">Segna lo sforzo in due sessioni con lo stesso carico e lo stesso lavoro svolto per confrontarle qui.</p>'}</section>`;
}
function forcePage() {
  const item=state.entries.find(entry=>entry.id===editId)??{};
  const pull=forceTab==='pull';
  const protocol=item.protocol??'repeaters';
  const entries=state.entries.filter(entry=>entry.kind===forceTab && (!forceFilter || entry.protocol===forceFilter));
  return `${hero('Forza','Registra trazioni e sospensioni. Confronta sessioni con lo stesso carico e la stessa tacca.')}
  <div class="row section">${button('Trazioni','force','pull',pull?'primary':'')}${button('Sospensioni','force','hang',pull?'':'primary')}</div>
  <div class="grid section"><section class="card"><h2>${editId?'Modifica sessione':pull?'Registra trazioni':'Registra sospensioni'}</h2>
  <form class="stack section" data-form="${forceTab}">
    <div class="fields">${dateField(item.date)}${pull?numField('Ripetizioni per serie','reps',item.reps??5,1,100):protocolSelect(protocol)}</div>
    <div class="fields">${numField('Serie previste','planned',item.planned??protocols[protocol].sets,1,pull?100:20)}${numField('Serie completate','done',item.done??protocols[protocol].sets,0,pull?100:20)}</div>
    <div class="fields">${numField('Zavorra (kg)','load',item.load??0,-100,200,.25)}${pull?'':numField('Tacca (mm)','edge',item.edge??20,1,100,.5)}</div>
    <p class="muted">Usa 0 per il corpo libero o un valore negativo per l’assistenza.</p>
    ${effortField(item.effort)}
    <p class="muted">Facoltativo. 1 = sforzo minimo, 10 = sforzo massimo.</p>
    ${!pull && item.results?.length?`<p class="muted">Ripetizioni rilevate dal timer: ${item.results.join(' · ')}. Se cambi protocollo o totale previsto, il riepilogo del timer viene rimosso.</p>`:''}
    ${noteBox(item.notes)}
    <div class="row"><button class="primary">Salva sessione</button>${editId?button('Annulla','cancel-edit'):''}</div>
  </form></section>
  <section class="card"><h2>${pull?'Confronta le sessioni':'Timer e protocolli'}</h2>
  ${pull?'<p class="muted">Il carico e il numero di ripetizioni per serie rendono confrontabili le sessioni. Per serie con carichi diversi, registra più voci o usa le note.</p>':`<p>Usa il timer per registrare separatamente le serie riuscite e quelle interrotte.</p><a class="button" href="#timer">Apri il timer</a><div class="section">${select('Filtra per protocollo','force-filter',[['','Tutti'],...Object.entries(protocols).map(([id,p])=>[id,p.name])],forceFilter)}</div>`}
  ${effortComparison(entries)}</section></div>
  ${history(entries)}`;
}
const circuitTotals = rounds => ({moves:rounds.reduce((sum,moves)=>sum+moves,0),best:Math.max(0,...rounds)});
const circuitSetup = item => JSON.stringify([item.name.trim().toLowerCase(),item.place.trim().toLowerCase(),
  item.angle,item.target,item.style,item.holds,item.difficulty]);
const circuitRound = (index,moves='') => `<div class="round">
  <label><span>Giro ${index+1}</span><input type="number" inputmode="numeric" name="round" min="0" max="999" step="1" value="${esc(moves)}" required></label>
  <button type="button" data-action="round-remove" aria-label="Rimuovi giro ${index+1}">Rimuovi</button></div>`;
const circuitEntries = () => state.entries.filter(item=>item.kind==='circuit' && (!circuitFilter || item.style===circuitFilter));
function circuitProgress(entries) {
  const [last,...older]=byDate(entries);
  if (!last) return '<p class="muted">Dopo il primo allenamento vedrai il volume e il miglior giro.</p>';
  const before=older.find(entry=>circuitSetup(entry)===circuitSetup(last));
  const recent=circuitTotals(last.rounds);
  const old=before && circuitTotals(before.rounds);
  return `<p><strong>${esc(last.name)}</strong> · ${last.angle}° · ${last.target} movimenti per giro</p>
  <div class="badges"><span>${recent.moves} movimenti totali</span><span>Miglior giro ${recent.best}/${last.target}</span>
    <span>${last.rounds.filter(moves=>moves===last.target).length}/${last.rounds.length} giri completi</span></div>
  ${before?`<p class="section"><strong>Confronto con il ${shortDate(before.date)}</strong></p>
  <p>Volume ${old.moves} → ${recent.moves} movimenti · Miglior giro ${old.best} → ${recent.best}</p>
  <p class="muted">${before.rounds.length} → ${last.rounds.length} giri tentati${before.rest!==undefined && last.rest!==undefined?` · Recupero ${before.rest} → ${last.rest} s`:''}</p>`
  :'<p class="muted">Usa «Ripeti circuito» nello storico per confrontare due sessioni sullo stesso tracciato.</p>'}`;
}
function circuitPage() {
  const previous=state.entries.find(item=>item.id===(editId??repeatCircuitId));
  const setup=previous??{};
  const entry=editId?setup:{};
  return `${hero('Circuiti','Tieni traccia della resistenza sul pannello, dai 20 movimenti duri ai 40 su prese buone.')}
  <div class="grid section">
    <section class="card"><h2>${editId?'Modifica sessione':repeatCircuitId?'Ripeti il circuito':'Registra un circuito'}</h2>
      <form class="stack section" data-form="circuit">
        <div class="fields">${dateField(entry.date)}${select('Tipo di circuito','style',circuitStyles,setup.style??'Percorrenza')}</div>
        ${textField('Nome del circuito','name',setup.name,'Es. Blu 40',true)}
        ${textField('Palestra o pannello','place',setup.place,'Es. Pannello regolabile')}
        <div class="fields">${numField('Inclinazione (°)','angle',setup.angle??10,0,90)}
          ${numField('Movimenti per giro','target',setup.target??40,1,999)}</div>
        <p class="muted">Indica i gradi di strapiombo rispetto alla verticale. 0° corrisponde a un pannello verticale.</p>
        <div class="fields">${select('Prese prevalenti','holds',circuitHolds,setup.holds??'Buone')}
          ${select('Difficoltà dei movimenti','difficulty',circuitDifficulty,setup.difficulty??'Facili')}</div>
        <fieldset class="rounds">
          <legend>Movimenti riusciti per giro</legend>
          <div class="stack" data-rounds>${(entry.rounds??['']).map((moves,i)=>circuitRound(i,moves)).join('')}</div>
          <p class="muted rounds-summary" data-round-summary aria-live="polite"></p>
          ${button('Aggiungi giro','round-add')}
        </fieldset>
        <div class="fields">${numField('Recupero tipico tra giri (s)','rest',setup.rest,0,3600,1,false)}
          ${numField('Tempo totale in parete (min)','minutes',entry.minutes,0,600,.1,false)}</div>
        <div class="fields">${effortField(entry.effort)}
          ${select('Pump agli avambracci (1–10)','pump',effortOptions,String(entry.pump??''))}</div>
        ${noteBox(entry.notes,false)}
        <div class="row"><button class="primary">Salva circuito</button>
          ${editId || repeatCircuitId?button('Annulla','cancel-edit'):''}</div>
      </form>
    </section>
    <section class="card"><h2>Ultima sessione</h2><div class="section" data-circuit-progress>${circuitProgress(circuitEntries())}</div>
      <div class="section">${select('Filtra per tipo','circuit-filter',[['','Tutti'],...circuitStyles],circuitFilter)}</div>
    </section>
  </div>
  <div data-circuit-history>${history(circuitEntries(),'Storico dei circuiti')}</div>`;
}
function updateCircuitRounds(form) {
  const rows=[...form.querySelectorAll('.round')];
  const target=Number(form.elements.namedItem('target').value);
  const rounds=rows.flatMap((row,index)=>{
    const label=row.querySelector('label span');
    const remove=row.querySelector('button');
    label.textContent='Giro '+(index+1);
    remove.setAttribute('aria-label','Rimuovi giro '+(index+1));
    remove.disabled=rows.length===1;
    const input=row.querySelector('input');
    input.max=target>0?target:999;
    return input.value!=='' && input.validity.valid?[Number(input.value)]:[];
  });
  form.querySelector('[data-action="round-add"]').disabled=rows.length>=maxCircuitRounds;
  form.querySelector('[data-round-summary]').textContent=rounds.length
    ?`${circuitTotals(rounds).moves} movimenti totali · ${rounds.filter(moves=>moves===target).length}/${rows.length} giri completi`
    :'Aggiungi i movimenti effettivi. Per un giro interrotto, inserisci quanti ne hai fatto.';
}
function recoveryPage() {
  const item=state.entries.find(entry=>entry.id===editId)??{};
  const cycleValues=['','Inizio mestruazioni','Mestruazioni','Fine mestruazioni','Sintomi'];
  const lastPeriod=byDate(state.entries.filter(entry=>entry.kind==='recovery' && entry.date<=dateKey() && entry.cycle==='Inizio mestruazioni'))[0];
  const day=lastPeriod?Math.floor((Date.parse(dateKey())-Date.parse(lastPeriod.date))/86400000)+1:null;
  return `${hero('Recupero','Annota energia, sonno e le sensazioni che vuoi confrontare con l’allenamento.')}
  <div class="grid section"><section class="card"><h2>${editId?'Modifica recupero':'Registra il recupero'}</h2>
  <form class="stack section" data-form="recovery">
  ${dateField(item.date)}
  <div class="fields">${select('Energia','energy',[['0','Non indicata'],...['1','2','3','4','5']],String(item.energy??0))}${numField('Ore di sonno (0 se omesse)','sleep',item.sleep??0,0,24,.25)}</div>
  ${state.cycle?select('Ciclo mestruale','cycle',[[cycleValues[0],'Non indicato'],...cycleValues.slice(1)],item.cycle??''):''}
  ${noteBox(item.notes,false)}
  <div class="row"><button class="primary">Salva recupero</button>${editId?button('Annulla','cancel-edit'):''}</div></form></section>
  <section class="card"><h2>Ciclo mestruale</h2><p>Registro facoltativo conservato ${cloudMode?'nel tuo account':'sul dispositivo'}. I dati sono inclusi nei backup che esporti.</p>
  ${button(state.cycle?'Nascondi il registro':'Attiva il registro','cycle')}
  ${state.cycle && day!==null?`<p class="section">Giorno ${day} dall’ultimo inizio registrato il ${shortDate(lastPeriod.date)}.</p>`:''}
  ${state.cycle?`<p class="muted">Puoi annotare date e sintomi. Puoi eliminare le singole voci dallo storico.</p>`:''}</section></div>
  ${history(state.entries.filter(entry=>entry.kind==='recovery'))}`;
}
function dataPage() {
  return `${hero('Dati e backup',cloudMode?'Il diario è sincronizzato nel tuo account.':'Il diario è salvato in questo browser e funziona anche offline dopo il primo caricamento.')}
  ${cloudMode?accountCard():''}
  <div class="grid section"><section class="card stack"><h2>Copia dei dati</h2><p>Esporta per trasferire il diario su un altro dispositivo o conservarne una copia. Il file contiene anche le note e le eventuali informazioni sul ciclo.</p>
  ${button('Esporta backup','export','','primary')}<label>Ripristina da backup<input type="file" id="backup" accept=".json,application/json"></label></section>
  <section class="card"><h2>Installa sul telefono</h2><p>Su iPhone usa Safari → Condividi → Aggiungi alla schermata Home. Su Android usa il menu di Chrome → Installa app o Aggiungi a schermata Home.</p></section></div>`;
}
let timer = null;
let timerPreset = 'repeaters';
let audio;
let wake;
const clockText = seconds => `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
const labels = {ready:'Preparati',work:'Sul trave',rest:'Recupero'};
function timerPage() {
  const panel = hero('Timer trave','Due protocolli con segnali di fase e riepilogo delle serie.');
  if (!timer) {
    return `${panel}<div class="grid section"><section class="card"><h2>Imposta la sessione</h2>
    <form class="stack section" data-form="timer">
      ${protocolSelect(timerPreset)}
      <div class="fields">${numField('Serie previste','planned',protocols[timerPreset].sets,1,20)}${numField('Tacca (mm)','edge',20,1,100,.5)}</div>
      ${numField('Zavorra (kg)','load',0,-100,200,.25)}
      <label class="check"><input type="checkbox" name="sound" checked> Segnale sonoro</label>
      <button class="primary">Avvia con 5 secondi di preparazione</button>
    </form></section><section class="card stack"><h2>Protocolli</h2><p><strong>7″ / 3″</strong> · Sei sospensioni per serie, con 3 secondi tra le ripetizioni e 2 minuti tra le serie.</p>
    <p><strong>10″ / 2′</strong> · Una sospensione da 10 secondi per serie, con 2 minuti tra le serie. Il preset prevede sei serie.</p>
    <p class="muted">Il timer si mette in pausa quando lasci la schermata. Tieni il diario aperto durante la sessione.</p></section></div>`;
  }
  const protocol=protocols[timer.protocol];
  if (timer.finished) {
    return `${panel}<section class="card section"><h2>Riepilogo sessione</h2>
    <p>${esc(protocol.name)} · ${fmt(timer.edge)} mm · ${loadText(timer.load)}</p>
    <form class="stack section" data-form="timer-save">
    <p>Conferma le ripetizioni riuscite. Puoi correggere le serie parziali prima di salvare.</p>
    <div class="fields">${timer.results.map((count,i)=>numField(`Serie ${i+1} · ripetizioni riuscite`,'set-'+i,count,0,protocol.reps)).join('')}</div>
    ${effortField(timer.effort)}
    <p class="muted">Facoltativo. 1 = sforzo minimo, 10 = sforzo massimo.</p>
    ${noteBox(timer.notes,false)}
    <div class="row"><button class="primary">Conferma e salva sessione</button>${button('Scarta sessione','timer-discard')}</div>
    </form></section>`;
  }
  return `${panel}<section class="card timer section" data-timer>
  <p class="label">${esc(protocol.name)} · ${fmt(timer.edge)} mm · ${loadText(timer.load)}</p>
  <h2 data-phase-label aria-live="polite"></h2><p class="digits" data-countdown></p><p data-repetition></p>
  <progress data-progress max="1" value="0" aria-label="Tempo trascorso nella fase"></progress>
  <div class="row section">${button(timer.paused?'Riprendi':'Pausa','timer-pause','','primary')}${button('Ripetizione mancata','timer-miss')}${button('Termina e rivedi','timer-finish')}</div>
  </section><section class="card section"><h2>Serie</h2><ul class="sets section" data-sets></ul></section>`;
}
async function requestWake() {
  if (!navigator.wakeLock || document.hidden || !timer || timer.paused || timer.finished || wake) return;
  try {
    const lock=await navigator.wakeLock.request('screen');
    if (!timer || timer.paused || timer.finished || document.hidden || wake) {await lock.release();return;}
    wake=lock;
    lock.addEventListener('release',()=>{if(wake===lock) wake=null;});
  } catch {}
}
function releaseWake() {
  const lock=wake;
  wake=null;
  lock?.release().catch(()=>{});
}
function prepareAudio() {
  const Audio=window.AudioContext||window.webkitAudioContext;
  if (!Audio) return;
  try {audio??=new Audio(); audio.resume().catch(()=>{});} catch {}
}
function beep(phase) {
  if (!timer.sound || audio?.state!=='running') return;
  const tone=audio.createOscillator();
  const volume=audio.createGain();
  const now=audio.currentTime;
  tone.frequency.value=phase==='work'?880:phase==='rest'?510:660;
  volume.gain.setValueAtTime(.14,now);
  volume.gain.exponentialRampToValueAtTime(.001,now+.18);
  tone.connect(volume).connect(audio.destination);
  tone.start(now);
  tone.stop(now+.18);
}
function pauseTimer() {
  if (!timer || timer.paused || timer.finished) return;
  timer.remaining=Math.max(0,timer.deadline-performance.now());
  timer.paused=true;
  releaseWake();
}
function finishTimer() {
  if (!timer || timer.finished) return;
  timer.finished=true;
  beep('end');
  releaseWake();
  render();
}
function advanceTimer(count) {
  const phase=timer.phases[timer.index];
  if (phase.type==='work' && count) timer.results[phase.set]++;
  if (timer.index===timer.phases.length-1) {finishTimer();return;}
  timer.index++;
  const next=timer.phases[timer.index];
  timer.remaining=next.seconds*1000;
  timer.deadline=performance.now()+timer.remaining;
  beep(next.type);
}
function updateTimer() {
  const panel=view.querySelector('[data-timer]');
  if (!panel || !timer || timer.finished) return;
  const phase=timer.phases[timer.index];
  const remaining=timer.paused?timer.remaining:Math.max(0,timer.deadline-performance.now());
  const seconds=Math.ceil(remaining/1000);
  const label=timer.paused?'In pausa · '+labels[phase.type]:labels[phase.type];
  const heading=panel.querySelector('[data-phase-label]');
  if (heading.textContent!==label) heading.textContent=label;
  panel.dataset.phase=phase.type;
  panel.querySelector('[data-countdown]').textContent=clockText(seconds);
  panel.querySelector('[data-repetition]').textContent=`Serie ${phase.set+1}/${timer.planned} · Ripetizione ${phase.rep+1}/${protocols[timer.protocol].reps}`;
  panel.querySelector('[data-progress]').value=1-remaining/(phase.seconds*1000);
  panel.querySelector('[data-action="timer-miss"]').disabled=phase.type!=='work'||timer.paused;
  const sets=view.querySelector('[data-sets]');
  const total=protocols[timer.protocol].reps;
  const markup=timer.results.map((count,i)=>`<li><span>Serie ${i+1}</span><strong class="${count===total?'ok':''}">${count}/${total} ${count===total?'✓':''}</strong></li>`).join('');
  if (sets.innerHTML!==markup) sets.innerHTML=markup;
}
setInterval(()=>{
  if (!timer || timer.paused || timer.finished) return;
  const overdue=performance.now()-timer.deadline;
  if (overdue>1500) {
    pauseTimer();
    notify('Timer in pausa dopo un’interruzione.');
    render();
  } else {
    if (overdue>=0) advanceTimer(true);
    updateTimer();
  }
},100);
document.addEventListener('visibilitychange',()=>{
  if (document.hidden && timer && !timer.paused && !timer.finished) {
    pauseTimer();
    render();
  }
});
let catalogue;
let catalogueRequest;
let exploreArea='';
let exploreDiscipline='';
let exploreText='';
let climbDraft=null;
let importCandidates=null;
let importGeneration=0;
const sourceLink = (url,title) => {
  let link;
  try {link=new URL(url);} catch {return '';}
  return link.protocol==='https:'?`<a href="${esc(link.href)}" target="_blank" rel="noopener noreferrer">${esc(title)}</a>`:'';
};
function explorePage() {
  return `${hero('Esplora la roccia','Cerca zone, vie e blocchi. Apri la relazione o registra una salita nel diario.')}
  <section class="card section">
    <div class="section filters">${textField('Cerca nel catalogo','explore-query',exploreText,'Es. Chironico, Luna Nascente')}
      ${select('Zona','explore-area',[['','Tutte'],...(catalogue?.areas??[]).map(area=>[area.id,area.name])],exploreArea)}
      ${select('Disciplina','explore-discipline',[['','Tutte'],'Boulder outdoor','Trad'],exploreDiscipline)}</div>
  </section>
  <details class="card section">
    <summary>Cerca altre zone in OpenBeta</summary>
    <p class="muted">La ricerca invia solo il nome della zona a OpenBeta. La copertura varia in base alla regione.</p>
    <form class="row search-form" data-form="openbeta">${textField('Nome della zona','name','','Es. Smith Rock',true)}<button class="primary">Cerca in OpenBeta</button></form>
    <div class="section" data-openbeta-results aria-live="polite"></div>
  </details>
  <div class="section" data-explore-results aria-live="polite">${exploreResults()}</div>
  <p class="section"><a href="./api/v1/">Documentazione API del catalogo</a> · ${sourceLink('https://docs.openbeta.io/introduction/overview/','OpenBeta')}</p>`;
}
function exploreResults() {
  if (!catalogue) return '<p class="muted">Caricamento del catalogo…</p>';
  const items=filterClimbs(catalogue,exploreText,exploreArea,exploreDiscipline);
  const selected=catalogue.areas.find(area=>area.id===exploreArea);
  return `<div class="row between"><h2>${selected?esc(selected.name):'Vie e blocchi'}</h2><p class="muted">${items.length} ${items.length===1?'risultato':'risultati'}</p></div>
  ${selected?`<details class="section"><summary>Accesso e resoconti</summary>
    ${selected.resources.map(item=>`<p>${esc(item.description)} ${sourceLink(item.url,item.title)}</p>`).join('')}</details>`:''}
  <ul class="resource-list section">${items.map(item=>{
    const location=catalogue.areas.find(area=>area.id===item.areaId);
    return `<li><div><h3>${esc(item.name)}</h3><p class="muted">${[location?.name,item.description,item.kind==='sector'?'Settore':item.discipline,item.grade].filter(Boolean).map(esc).join(' · ')}</p>
      ${sourceLink(item.source,item.kind==='sector'?'Apri il topo':'Apri la relazione')}</div>
      ${item.kind==='climb'?button('Registra','catalogue-climb',item.id):''}</li>`;
    }).join('')}</ul>${items.length?'':'<p class="muted">Nessun risultato. Prova un nome più breve o cambia i filtri.</p>'}`;
}
function prepareExplore() {
  if (catalogue || catalogueRequest) return;
  catalogueRequest=fetchClimbingCatalogue().then(data=>{
    catalogue=data;
    if (current()==='esplora') {
      const field=view.querySelector('[name="explore-area"]');
      field.innerHTML=[option('','Tutte',exploreArea),...catalogue.areas.map(area=>option(area.id,area.name,exploreArea))].join('');
      view.querySelector('[data-explore-results]').innerHTML=exploreResults();
    }
  }).catch(()=>{
    if (current()==='esplora') view.querySelector('[data-explore-results]').innerHTML=
      `<p>Catalogo indisponibile. ${button('Riprova','catalogue-retry')}</p>`;
  }).finally(()=>{catalogueRequest=null;});
}
async function submitOpenBeta(form) {
  const name=new FormData(form).get('name').trim();
  if (name.length<2) {notify('Inserisci almeno due caratteri.');return;}
  const result=form.parentElement.querySelector('[data-openbeta-results]');
  const submit=form.querySelector('button');
  submit.disabled=true;
  result.textContent='Ricerca in OpenBeta…';
  try {
    const areas=await searchOpenBeta(name);
    result.innerHTML=areas.length?`<ul class="resource-list">${areas.map(area=>{
      const children=Array.isArray(area.children)?area.children.slice(0,5).map(child=>esc(child.areaName)).join(' · '):'';
      const link=typeof area.uuid==='string' && /^[a-z0-9-]+$/i.test(area.uuid)?
        sourceLink('https://openbeta.io/area/'+area.uuid,'Apri in OpenBeta'):'';
      return `<li><div><strong>${esc(area.areaName)}</strong>${children?`<p class="muted">${children}</p>`:''}</div>${link}</li>`;
    }).join('')}</ul>`:'<p>Nessuna zona trovata in OpenBeta.</p>';
  } catch {result.textContent='OpenBeta non ha risposto. La ricerca nel catalogo locale resta disponibile.';}
  finally {submit.disabled=false;}
}
function healthPage() {
  const entries=state.entries.filter(item=>item.kind==='activity');
  return `${hero('Dati salute','Porta gli allenamenti di Apple, Garmin o Samsung nel tuo storico.')}
  <div class="grid section">
    <section class="card stack"><h2>Importa allenamenti</h2>
      <p class="muted">Il file viene letto su questo dispositivo. Il diario salva ${cloudMode?'nel tuo account ':' '}solo il riepilogo delle attività che confermi.</p>
      <form class="stack" data-form="health">
        ${select('Sorgente','health-source',Object.entries(healthSources).map(([id,item])=>[id,`${item.label} · ${item.format}`]),'apple')}
        <label>File esportato<input id="health-file" type="file" accept=".xml,.tcx,.csv,.zip"></label>
        <div data-health-preview aria-live="polite"></div>
      </form>
    </section>
    <section class="card stack"><h2>Dove trovare i file</h2>
      <details open><summary>Apple Salute</summary><p>Apri il profilo in Salute, seleziona «Esporta tutti i dati sanitari», estrai lo ZIP e scegli <code>export.xml</code>. ${sourceLink('https://support.apple.com/guide/iphone/iph5ede58c3d/ios','Guida Apple')}</p></details>
      <details><summary>Garmin Connect</summary><p>Apri un’attività su Garmin Connect da browser e scegli «Esporta in TCX». ${sourceLink('https://support.garmin.com/en-SG/?faq=W1TvTPW8JZ6LfJSfK512Q8','Guida Garmin')}</p></details>
      <details><summary>Samsung Health su Android</summary><p>Da Impostazioni scarica i dati personali, estrai l’archivio e cerca il CSV <code>com.samsung.shealth.exercise</code>. ${sourceLink('https://www.samsung.com/us/support/answer/ANS10001379/','Guida Samsung')}</p></details>
      <p class="muted">Per la sincronizzazione automatica servono un’app per HealthKit o Health Connect e, per Garmin, accesso al programma sviluppatori.</p>
    </section>
  </div>
  ${history(entries,'Allenamenti importati')}`;
}
async function prepareHealthFile(input) {
  if (!input.files?.length) return;
  const generation=++importGeneration;
  const box=input.form.querySelector('[data-health-preview]');
  const source=input.form.elements.namedItem('health-source').value;
  importCandidates=null;
  box.textContent='Lettura del file…';
  try {
    const activities=await loadHealthActivity(input.files[0],source);
    if (!box.isConnected || generation!==importGeneration) return;
    const known=new Set(state.entries.filter(item=>item.kind==='activity').map(activityKey));
    const unique=activities.sort((a,b)=>b.start.localeCompare(a.start)).filter(item=>{
      const key=activityKey(item);
      if (known.has(key)) return false;
      known.add(key);
      return true;
    });
    if (!unique.length) {
      box.textContent=activities.length?'Queste attività risultano già importate.':'Il file non contiene allenamenti compatibili.';
      return;
    }
    importCandidates=unique;
    const climbing=unique.filter(item=>item.activity==='Arrampicata').length;
    box.innerHTML=`<div class="notice stack"><p><strong>${unique.length} nuove attività</strong> · ${climbing} di arrampicata</p>
    <p>Ultima attività: ${esc(unique[0].activity)} · ${shortDate(unique[0].date)} · ${fmt(unique[0].minutes)} min</p>
    ${climbing && climbing<unique.length?`<label class="check"><input name="climbing-only" type="checkbox" checked> Importa solo arrampicata</label>`:''}
    ${unique.length>1000?'<p>La conferma importa fino a 1.000 voci recenti. Seleziona di nuovo lo stesso file per continuare.</p>':''}
    <button class="primary">Conferma importazione</button></div>`;
  } catch (error) {
    if (box.isConnected && generation===importGeneration) box.textContent=error.message;
  } finally {input.value='';}
}
function saveHealthImport(form) {
  if (!importCandidates?.length) {notify('Seleziona prima un file.');return;}
  const known=new Set(state.entries.filter(item=>item.kind==='activity').map(activityKey));
  const onlyClimbing=form.elements.namedItem('climbing-only')?.checked;
  const entries=importCandidates.filter(item=>!known.has(activityKey(item)) && (!onlyClimbing || item.activity==='Arrampicata'))
    .slice(0,1000).reverse().map(item=>({...item,id:crypto.randomUUID()}));
  if (!entries.length) {notify('Nessuna nuova attività da importare.');return;}
  if (!entries.every(validEntry) || !persist({...state,entries:[...state.entries,...entries]})) return;
  importCandidates=null;
  render();
  notify(entries.length===1?'1 attività importata':`${entries.length} attività importate`);
}
const pages={panoramica:overview,scalata:climbPage,forza:forcePage,circuiti:circuitPage,timer:timerPage,recupero:recoveryPage,esplora:explorePage,salute:healthPage,report:reportPage,dati:dataPage};
const current = () => Object.hasOwn(pages,location.hash.slice(1))?location.hash.slice(1):'panoramica';
function render() {
  suggestion=null;
  const locked=requiresAccount();
  refreshProfileMenu();
  document.querySelectorAll('nav,.mast-actions').forEach(element=>{element.hidden=locked;});
  if (locked) {view.innerHTML=loginPage();return;}
  const page=current();
  document.querySelectorAll('nav a,.mobile-menu a').forEach(link=>{
    if (link.hash==='#'+page) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  view.innerHTML=(cloudMode?'<div class="sync-status" data-sync-status role="status"></div>':'')+pages[page]();
  if (cloudMode) refreshSyncStatus();
  if (page==='timer') updateTimer();
  if (page==='esplora') prepareExplore();
  if (page==='circuiti') updateCircuitRounds(view.querySelector('[data-form="circuit"]'));
}
const go = page => {
  if (current()===page) render();
  else location.hash=page;
};
function saveForm(form) {
  const data=Object.fromEntries(new FormData(form));
  const kind=form.dataset.form;
  if (kind==='account-report') {submitReport(form);return;}
  if (kind==='openbeta') {submitOpenBeta(form);return;}
  if (kind==='health') {saveHealthImport(form);return;}
  if (kind==='timer') {
    timerPreset=data.protocol;
    const planned=Number(data.planned);
    if (!Object.hasOwn(protocols,timerPreset)||!numeric(planned,1,20,true)) return;
    if (data.sound) prepareAudio();
    timer={date:dateKey(),protocol:timerPreset,planned,edge:Number(data.edge),load:Number(data.load),sound:!!data.sound,
      phases:timerPhases(protocols[timerPreset],planned),index:0,results:Array(planned).fill(0),
      deadline:performance.now()+5000,remaining:5000,paused:false,finished:false};
    requestWake();
    render();
    return;
  }
  if (kind==='timer-save') {
    const results=timer.results.map((_,i)=>Number(data['set-'+i]));
    const done=results.filter(count=>count===protocols[timer.protocol].reps).length;
    const item={id:crypto.randomUUID(),date:timer.date??dateKey(),notes:data.notes.trim(),kind:'hang',protocol:timer.protocol,
      edge:timer.edge,load:timer.load,planned:timer.planned,done,results,effort:readEffort(data.effort)};
    if (writeEntry(item)) {timer=null;forceTab='hang';forceFilter='';go('forza');}
    return;
  }
  const item={id:editId??crypto.randomUUID(),date:data.date,notes:data.notes.trim(),kind};
  const old=state.entries.find(entry=>entry.id===editId);
  if (kind==='climb') {
    const moon=data.type==='MoonBoard';
    Object.assign(item,{type:data.type,name:data.name.trim(),place:moon?'':data.place.trim(),setup:moon?data.setup.trim():'',
      grade:data.grade.trim(),angle:moon?data.angle:'',benchmark:moon&&!!data.benchmark,outcome:data.outcome,attempts:Number(data.attempts)});
  } else if (kind==='circuit') {
    const optionalNumber = value => value===''?undefined:Number(value);
    Object.assign(item,{name:data.name.trim(),place:data.place.trim(),style:data.style,angle:Number(data.angle),
      target:Number(data.target),holds:data.holds,difficulty:data.difficulty,rounds:new FormData(form).getAll('round').map(Number),
      rest:optionalNumber(data.rest),minutes:optionalNumber(data.minutes),effort:readEffort(data.effort),pump:readEffort(data.pump)});
    if (writeEntry(item)) {repeatCircuitId=null;circuitFilter='';historyLimit=12;render();}
    return;
  } else if (kind==='recovery') {
    Object.assign(item,{energy:Number(data.energy),sleep:Number(data.sleep),cycle:data.cycle??old?.cycle??''});
  } else {
    Object.assign(item,{planned:Number(data.planned),done:Number(data.done),load:Number(data.load),effort:readEffort(data.effort)});
    if (kind==='pull') item.reps=Number(data.reps);
    else Object.assign(item,{protocol:data.protocol,edge:Number(data.edge),
      results:old?.protocol===data.protocol && old?.planned===item.planned && old?.done===item.done?old.results:[]});
    if (item.done>item.planned) {notify('Le serie completate devono rientrare nel totale previsto.');return;}
  }
  if (writeEntry(item)) {climbDraft=null;render();}
}
function showSuggestion(form, quiet=false) {
  const kind=form.dataset.form;
  const field=name=>form.elements.namedItem(name);
  const inputDate=field('date')?.value || dateKey();
  const previous=byDate(state.entries.filter(item=>item.kind===kind && item.id!==editId && item.date<=inputDate &&
    (kind!=='hang' || item.protocol===field('protocol').value && item.edge===Number(field('edge').value))))[0];
  const {fields,missingBaseline}=interpretNote(field('notes').value,previous?.load);
  const names={done:'Serie completate',reps:'Ripetizioni per serie',load:'Zavorra (kg)',attempts:'Tentativi',edge:'Tacca (mm)'};
  const relevant=kind==='climb'?['attempts']:kind==='pull'?['done','reps','load']:['done','edge','load'];
  suggestion=Object.entries(fields).filter(([name,value])=>{
    if (!relevant.includes(name)) return false;
    const input=field(name);
    return numeric(value,Number(input.min),Number(input.max),input.step==='1');
  });
  const result=form.querySelector('[data-suggestion]');
  if (quiet && !suggestion.length && !missingBaseline) {result.replaceChildren();return;}
  const details=suggestion.map(([name,value])=>`${names[name]}: ${fmt(value)}`).join(' · ');
  result.innerHTML=`<div class="notice">${details?`<p>${details}</p>${button('Applica ai campi','apply')}`:'<p>Nessun valore riconosciuto per questa scheda.</p>'}
  ${missingBaseline?'<p>Per un aumento o una riduzione serve una sessione precedente comparabile. In alternativa scrivi il peso totale, per esempio «zavorra 10 kg».</p>':''}</div>`;
}
function exportData() {
  const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));
  const link=document.createElement('a');
  link.href=url;
  link.download='diario-climber-'+dateKey()+'.json';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
view.addEventListener('submit',event=>{
  event.preventDefault();
  saveForm(event.target);
});
view.addEventListener('click',event=>{
  const target=event.target.closest('[data-action]');
  if (!target) return;
  const {action,value}=target.dataset;
  switch (action) {
    case 'edit': {
      const item=state.entries.find(entry=>entry.id===value);
      if (!item) return;
      editId=value;
      if (item.kind==='climb') go('scalata');
      else if (item.kind==='circuit') {repeatCircuitId=null;go('circuiti');}
      else if (item.kind==='recovery') go('recupero');
      else {forceTab=item.kind;forceFilter='';go('forza');}
      window.scrollTo(0,0);
      return;
    }
    case 'delete':
      if (!confirm('Eliminare questa voce dal diario?')) return;
      if (!persist({...state,entries:state.entries.filter(item=>item.id!==value)})) return;
      if (editId===value) editId=null;
      break;
    case 'circuit-repeat':
      editId=null;
      repeatCircuitId=value;
      go('circuiti');
      window.scrollTo(0,0);
      return;
    case 'round-add': {
      const form=target.closest('form');
      const rounds=form.querySelector('[data-rounds]');
      if (rounds.children.length>=maxCircuitRounds) return;
      rounds.insertAdjacentHTML('beforeend',circuitRound(rounds.children.length));
      updateCircuitRounds(form);
      rounds.lastElementChild.querySelector('input').focus();
      return;
    }
    case 'round-remove': {
      const form=target.closest('form');
      const rounds=form.querySelector('[data-rounds]');
      if (rounds.children.length<=1) return;
      const row=target.closest('.round');
      const next=row.nextElementSibling??row.previousElementSibling;
      row.remove();
      updateCircuitRounds(form);
      next.querySelector('input').focus();
      return;
    }
    case 'catalogue-retry': render();return;
    case 'catalogue-climb': {
      const selected=catalogue?.climbs.find(item=>item.id===value && item.kind==='climb');
      if (!selected) return;
      editId=null;
      climbDraft={name:selected.name,type:selected.discipline,
        place:catalogue.areas.find(area=>area.id===selected.areaId)?.name,grade:selected.grade,
        notes:'Relazione: '+selected.source};
      go('scalata');
      return;
    }
    case 'cancel-edit': editId=null;repeatCircuitId=null;climbDraft=null;break;
    case 'more':
      historyLimit+=12;
      if (current()==='circuiti') {
        view.querySelector('[data-circuit-history]').innerHTML=history(circuitEntries(),'Storico dei circuiti');
        return;
      }
      break;
    case 'force': forceTab=value;forceFilter='';editId=null;break;
    case 'cycle': if (!persist({...state,cycle:!state.cycle})) return;break;
    case 'parse': clearTimeout(noteTimer);showSuggestion(target.closest('form'));return;
    case 'apply': {
      const form=target.closest('form');
      for (const [name,val] of suggestion??[]) form.elements.namedItem(name).value=val;
      suggestion=null;
      form.querySelector('[data-suggestion]').textContent='Valori applicati. Controlla i campi e salva la scheda.';
      return;
    }
    case 'account-load': loadAccount();return;
    case 'account-retry': retryCloudSave();return;
    case 'account-logout': logoutAccount();return;
    case 'account-reload':
      if (confirm('Ricaricare dal cloud e scartare le modifiche in attesa?')) {
        accountState.waiting=null;
        location.reload();
      }
      return;
    case 'export': exportData();return;
    case 'timer-pause':
      if (timer.paused) {
        if (timer.sound) prepareAudio();
        timer.paused=false;
        if (timer.remaining<=0) timer.remaining=timer.phases[timer.index].seconds*1000;
        timer.deadline=performance.now()+timer.remaining;
        requestWake();
      } else pauseTimer();
      break;
    case 'timer-miss':
      if (!timer.paused && timer.phases[timer.index].type==='work') advanceTimer(false);
      updateTimer();
      return;
    case 'timer-finish': finishTimer();return;
    case 'timer-discard':
      if (!confirm('Scartare questa sessione?')) return;
      timer=null;
      break;
    default: return;
  }
  render();
});
view.addEventListener('input',event=>{
  if (event.target.name==='explore-query') {
    exploreText=event.target.value;
    view.querySelector('[data-explore-results]').innerHTML=exploreResults();
  }
  if (['target','round'].includes(event.target.name) && event.target.form?.dataset.form==='circuit') {
    updateCircuitRounds(event.target.form);
  }
  if (event.target.name==='notes' && event.target.form?.querySelector('[data-suggestion]')) {
    const form=event.target.form;
    suggestion=null;
    clearTimeout(noteTimer);
    noteTimer=setTimeout(()=>{if(form.isConnected) showSuggestion(form,true);},450);
  }
  if (event.target.name==='notes' && timer?.finished && event.target.form?.dataset.form==='timer-save') {
    timer.notes=event.target.value;
  }
  if (timer?.finished && event.target.form?.dataset.form==='timer-save' && event.target.name.startsWith('set-')
    && event.target.validity.valid) {
    timer.results[Number(event.target.name.slice(4))]=Number(event.target.value);
  }
});
view.addEventListener('change',async event=>{
  const input=event.target;
  const form=input.form;
  if (input.name==='effort' && form?.dataset.form==='timer-save') timer.effort=readEffort(input.value);
  if (['date','protocol','edge'].includes(input.name) && form?.querySelector('[data-suggestion]') && form.elements.namedItem('notes').value) {
    clearTimeout(noteTimer);
    showSuggestion(form,true);
  }
  if (input.id==='health-file') {await prepareHealthFile(input);return;}
  if (input.name==='health-source') {
    importGeneration++;
    importCandidates=null;
    form.querySelector('#health-file').value='';
    form.querySelector('[data-health-preview]').textContent='';
    return;
  }
  if (input.name==='explore-area' || input.name==='explore-discipline') {
    if (input.name==='explore-area') exploreArea=input.value;
    else exploreDiscipline=input.value;
    view.querySelector('[data-explore-results]').innerHTML=exploreResults();
    return;
  }
  if (input.name==='climb-filter') {climbFilter=input.value;render();}
  else if (input.name==='circuit-filter') {
    circuitFilter=input.value;
    historyLimit=12;
    const entries=circuitEntries();
    view.querySelector('[data-circuit-progress]').innerHTML=circuitProgress(entries);
    view.querySelector('[data-circuit-history]').innerHTML=history(entries,'Storico dei circuiti');
  }
  else if (input.name==='force-filter') {forceFilter=input.value;render();}
  else if (input.name==='type' && form?.dataset.form==='climb') {
    const moon=input.value==='MoonBoard';
    form.querySelectorAll('[data-moon]').forEach(node=>{node.hidden=!moon;});
    form.querySelectorAll('[data-outdoor]').forEach(node=>{node.hidden=moon;});
  } else if (input.name==='protocol' && form?.dataset.form==='timer') {
    timerPreset=input.value;
    form.elements.namedItem('planned').value=protocols[timerPreset].sets;
  } else if (input.name==='protocol' && form?.dataset.form==='hang' && !editId) {
    form.elements.namedItem('planned').value=protocols[input.value].sets;
    form.elements.namedItem('done').value=protocols[input.value].sets;
  } else if (input.id==='backup' && input.files?.length) {
    try {
      if (input.files[0].size>10_000_000) throw Error();
      const backup=JSON.parse(await input.files[0].text());
      if (!validateBackup(backup)) throw Error();
      if (confirm(cloudMode?'Sostituire il diario di questo account con il backup, compresi eventuali dati salute e ciclo?':'Sostituire il diario di questo browser con il backup?') && persist(backup)) {render();notify(cloudMode?'Backup caricato. Sincronizzazione in corso.':'Backup ripristinato');}
    } catch {notify('File di backup non valido.');}
    input.value='';
  }
});
document.querySelector('.mobile-menu')?.addEventListener('click',event=>{
  if (event.target.closest('a')) event.currentTarget.removeAttribute('open');
});
window.addEventListener('hashchange',event=>{
  const old=new URL(event.oldURL).hash;
  document.querySelector('.mobile-menu')?.removeAttribute('open');
  profileMenu.open=false;
  if (old==='#timer' && current()!=='timer') pauseTimer();
  if (current()!=='circuiti') repeatCircuitId=null;
  if (current()!=='scalata') climbDraft=null;
  if (current()!=='salute') {importGeneration++;importCandidates=null;}
  const entry=state.entries.find(item=>item.id===editId);
  if (entry && ({climb:'scalata',circuit:'circuiti',pull:'forza',hang:'forza',recovery:'recupero'})[entry.kind]!==current()) editId=null;
  historyLimit=12;
  render();
  window.scrollTo(0,0);
  view.focus({preventScroll:true});
});
if (cloudMode) loadAccount();
else render();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(()=>{});
