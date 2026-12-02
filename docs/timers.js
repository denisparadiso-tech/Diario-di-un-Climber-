let timer = null;
let timerMode = 'hang';
let timerPreset = 'repeaters';
const timerDrafts = {};
let audio;
let wake;
const clockText = seconds => `${String(Math.floor(seconds/60)).padStart(2,'0')}:${String(seconds%60).padStart(2,'0')}`;
const labels = {ready:'Preparati',work:'Sul trave',rest:'Recupero'};
const modes = {hang:'Trave',pull:'Trazioni',circuit:'Circuiti'};
const roundLabel = current => current.mode==='circuit'?'Giro':'Serie';
const timerTarget = current => current.mode==='hang'?protocols[current.protocol].reps:current.target;

function timerPage() {
  const panel=hero('Timer allenamento','Imposta la sessione e salva i risultati nel diario.');
  if (!timer) {
    const switched=`<div class="segmented section" aria-label="Tipo di timer">${Object.entries(modes).map(([id,name])=>
      `<button type="button" data-action="timer-mode" data-value="${id}" aria-pressed="${id===timerMode}">${name}</button>`).join('')}</div>`;
    if (timerMode==='hang') return panel+switched+hangTimerSetup();
    return panel+switched+customTimerSetup(timerMode);
  }
  const context=timer.mode==='hang'?`${esc(protocols[timer.protocol].name)} · ${fmt(timer.edge)} mm · ${loadText(timer.load)}`:
    timer.mode==='pull'?`Trazioni · ${loadText(timer.load)}`:`${esc(timer.setup.name)} · ${timer.setup.angle}°`;
  if (timer.finished) return panel+timerSummary(context);
  const manual=timer.mode!=='hang' && timer.work===0;
  const unit=timer.mode==='circuit'?'Movimenti riusciti':'Ripetizioni riuscite';
  return `${panel}<section class="card timer section" data-timer>
  <p class="label">${context}</p>
  <h2 data-phase-label aria-live="polite"></h2><p class="digits" data-countdown></p><p data-repetition></p>
  <progress data-progress max="1" value="0" aria-label="Tempo trascorso nella fase"></progress>
  ${timer.mode!=='hang'?`<div class="timer-result" data-timer-result>
    ${numField(unit,'timer-result',timer.liveResult,0,timer.mode==='circuit'?timer.target:100,1,false)}
  </div>`:''}
  <div class="row section">${button(timer.paused?'Riprendi':'Pausa','timer-pause','','primary')}
    ${timer.mode==='hang'?button('Ripetizione mancata','timer-miss'):
      button(timer.mode==='circuit'?'Fine giro':'Fine serie','timer-complete')+button('Salta recupero','timer-skip-rest')}
    ${button('Termina e rivedi','timer-finish')}</div>
  ${manual?'<p class="muted">Premi «Fine» per avviare il recupero.</p>':''}
  </section><section class="card section"><h2>${timer.mode==='circuit'?'Giri':'Serie'}</h2><ul class="sets section" data-sets></ul></section>`;
}
function hangTimerSetup() {
  const draft=timerDrafts.hang??{};
  return `<div class="grid section"><section class="card"><h2>Imposta le sospensioni</h2>
  <form class="stack section" data-form="timer">
    ${protocolSelect(timerPreset)}
    <div class="fields">${numField('Serie previste','planned',draft.planned??protocols[timerPreset].sets,1,20)}${numField('Tacca (mm)','edge',draft.edge??20,1,100,.5)}</div>
    ${numField('Zavorra (kg)','load',draft.load??0,-100,200,.25)}
    ${timerSound(draft)}<button class="primary">Avvia con 5 secondi di preparazione</button>
  </form></section><section class="card stack"><h2>Protocolli</h2><p><strong>7″ / 3″</strong> · Sei sospensioni per serie, con 3 secondi tra le ripetizioni e 2 minuti tra le serie.</p>
  <p><strong>10″ / 2′</strong> · Una sospensione da 10 secondi per serie, con 2 minuti tra le serie.</p>
  <p class="muted">Il timer si mette in pausa quando lasci la schermata.</p></section></div>`;
}
const timerSound = draft => `<label class="check"><input type="checkbox" name="sound" ${draft.sound===false?'':'checked'}> Segnale sonoro</label>`;
function customTimerSetup(mode) {
  const climb=mode==='circuit';
  const draft=timerDrafts[mode]??{};
  return `<div class="grid section"><section class="card"><h2>${climb?'Imposta il circuito':'Imposta le trazioni'}</h2>
  <form class="stack section" data-form="timer">
    <div class="fields">${numField(climb?'Giri previsti':'Serie previste','planned',draft.planned??3,1,climb?maxCircuitRounds:100)}
    ${numField(climb?'Movimenti per giro':'Ripetizioni obiettivo per serie','target',draft.target??(climb?40:5),1,climb?999:100)}</div>
    ${climb?`${textField('Nome del circuito','name',draft.name,'Es. Blu 40',true)}
    <div class="fields">${textField('Palestra o pannello','place',draft.place,'Es. Pannello A')}
    ${numField('Inclinazione (°)','angle',draft.angle??10,0,90)}</div>
    <div class="fields">${select('Tipo di circuito','style',circuitStyles,draft.style??'Percorrenza')}
    ${select('Prese prevalenti','holds',circuitHolds,draft.holds??'Buone')}</div>
    ${select('Difficoltà dei movimenti','difficulty',circuitDifficulty,draft.difficulty??'Facili')}`:
    numField('Zavorra (kg)','load',draft.load??0,-100,200,.25)}
    <div class="fields">${numField('Recupero (secondi)','rest',draft.rest??(climb?120:90),0,3600)}
    ${numField('Preparazione (secondi)','ready',draft.ready??5,0,120)}</div>
    ${numField(climb?'Tempo per giro (secondi)':'Tempo per serie (secondi)','work',draft.work??0,0,3600)}
    <p class="muted">Con 0 secondi, decidi tu quando terminare ${climb?'il giro':'la serie'} e far partire il recupero.</p>
    ${timerSound(draft)}<button class="primary">Avvia timer</button>
  </form></section><section class="card stack"><h2>Durante l’allenamento</h2>
    <p>Puoi segnalare la fine di ogni ${climb?'giro':'serie'}, saltare il recupero o mettere in pausa.</p>
    <p>Prima di salvare, conferma quante ${climb?'mosse':'ripetizioni'} hai completato. I risultati contano nella pagina Analisi.</p>
    <p class="muted">Il timer si mette in pausa quando lasci la schermata.</p>
  </section></div>`;
}
function timerSummary(context) {
  const count=timer.mode==='hang'?timer.planned:timer.started;
  const unit=timer.mode==='circuit'?'movimenti riusciti':'ripetizioni riuscite';
  const maximum=timer.mode==='pull'?100:timerTarget(timer);
  return `<section class="card section"><h2>Riepilogo sessione</h2>
  <p>${context}</p>
  <form class="stack section" data-form="timer-save">
    <p>${count?'Conferma i risultati prima di salvare. Inserisci 0 se non hai completato alcuna ripetizione o movimento.':'La sessione è terminata prima della prima serie o del primo giro.'}</p>
    <div class="fields">${timer.results.slice(0,count).map((value,i)=>numField(`${roundLabel(timer)} ${i+1} · ${unit}`,'set-'+i,value,0,maximum)).join('')}</div>
    ${effortField(timer.effort)}
    ${timer.mode==='circuit'?select('Pump agli avambracci (1–10)','pump',effortOptions,String(timer.pump??'')):''}
    ${noteBox(timer.notes,false)}
    <div class="row">${count?'<button class="primary">Conferma e salva sessione</button>':''}${button('Scarta sessione','timer-discard')}</div>
  </form></section>`;
}
function openTimerMode(mode,form) {
  if (!Object.hasOwn(modes,mode)) return;
  if (timer) {go('timer');return;}
  if (form?.dataset.form==='timer') {
    timerDrafts[timerMode]=Object.fromEntries(new FormData(form));
    timerDrafts[timerMode].sound=form.elements.namedItem('sound').checked;
  } else if (form?.dataset.form===mode) {
    const source=new FormData(form);
    const fields=mode==='circuit'?['name','place','angle','style','holds','difficulty','target','rest']:['planned','load'];
    const values=Object.fromEntries(fields.flatMap(field=>source.get(field)===''?[]:[[field,source.get(field)]]));
    if (mode==='pull') values.target=source.get('reps');
    timerDrafts[mode]={...timerDrafts[mode],...values};
  }
  timerMode=mode;
  go('timer');
}
function customPhases(planned,ready,work,rest) {
  const phases=ready?[{type:'ready',seconds:ready,set:0}]:[];
  for (let set=0;set<planned;set++) {
    phases.push({type:'work',seconds:work||null,set});
    if (rest && set<planned-1) phases.push({type:'rest',seconds:rest,set});
  }
  return phases;
}
function startTimer(data) {
  const mode=timerMode;
  const planned=Number(data.planned);
  const limit=mode==='hang'?20:mode==='circuit'?maxCircuitRounds:100;
  if (!numeric(planned,1,limit,true)) return;
  timerDrafts[mode]={...data,sound:!!data.sound};
  let details,phases;
  if (mode==='hang') {
    if (!Object.hasOwn(protocols,data.protocol)) return;
    timerPreset=data.protocol;
    details={protocol:timerPreset,load:Number(data.load),edge:Number(data.edge)};
    phases=timerPhases(protocols[timerPreset],planned);
  } else {
    const work=Number(data.work),rest=Number(data.rest),ready=Number(data.ready),target=Number(data.target);
    if (!numeric(work,0,3600,true) || !numeric(rest,0,3600,true) || !numeric(ready,0,120,true)) return;
    details={target,work,rest};
    if (mode==='circuit') {
      const name=data.name.trim();
      if (!name) {notify('Indica un nome per il circuito.');return;}
      details.setup={name,place:data.place.trim(),style:data.style,angle:Number(data.angle),holds:data.holds,difficulty:data.difficulty};
    } else details.load=Number(data.load);
    phases=customPhases(planned,ready,work,rest);
  }
  if (data.sound) prepareAudio();
  timer={mode,date:dateKey(),planned,phases,index:0,results:Array(planned).fill(mode==='hang'?0:undefined),
    paused:false,finished:false,liveResult:'',started:0,sound:!!data.sound,...details};
  setTimerPhase();
  requestWake();
  render();
}
function saveTimer(data) {
  if (!timer?.finished) return;
  const count=timer.mode==='hang'?timer.planned:timer.started;
  if (!count) return;
  const results=timer.results.slice(0,count).map((_,i)=>Number(data['set-'+i]));
  const item={id:crypto.randomUUID(),date:timer.date,notes:data.notes.trim(),kind:timer.mode,effort:readEffort(data.effort)};
  if (timer.mode==='circuit') Object.assign(item,timer.setup,{rounds:results,target:timer.target,rest:timer.rest,pump:readEffort(data.pump)});
  else {
    const goal=timerTarget(timer);
    Object.assign(item,{planned:timer.planned,load:timer.load,results,done:results.filter(count=>count>=goal).length});
    if (timer.mode==='hang') Object.assign(item,{protocol:timer.protocol,edge:timer.edge});
    else Object.assign(item,{reps:goal,rest:timer.rest,workSeconds:timer.work});
  }
  if (writeEntry(item)) {
    timer=null;
    if (item.kind==='circuit') {circuitFilter='';go('circuiti');}
    else {forceTab=item.kind;forceFilter='';go('forza');}
  }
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
function setTimerPhase() {
  const phase=timer.phases[timer.index];
  timer.remaining=phase.seconds===null?Infinity:phase.seconds*1000;
  timer.deadline=performance.now()+timer.remaining;
  if (phase.type==='work') {timer.started=Math.max(timer.started,phase.set+1);timer.liveResult='';}
  beep(phase.type);
}
function pauseTimer() {
  if (!timer || timer.paused || timer.finished) return;
  timer.remaining=Math.max(0,timer.deadline-performance.now());
  timer.paused=true;
  releaseWake();
}
function storeTimerResult() {
  const phase=timer.phases[timer.index];
  if (timer.mode==='hang' || phase.type!=='work' || timer.liveResult==='') return;
  const value=Number(timer.liveResult);
  if (numeric(value,0,timer.mode==='pull'?100:timer.target,true)) timer.results[phase.set]=value;
}
function finishTimer() {
  if (!timer || timer.finished) return;
  storeTimerResult();
  timer.finished=true;
  beep('end');
  releaseWake();
  render();
}
function advanceTimer(count) {
  const phase=timer.phases[timer.index];
  if (timer.mode==='hang' && phase.type==='work' && count) timer.results[phase.set]++;
  else storeTimerResult();
  if (timer.index===timer.phases.length-1) {finishTimer();return;}
  timer.index++;
  setTimerPhase();
}
function updateTimer() {
  const panel=view.querySelector('[data-timer]');
  if (!panel || !timer || timer.finished) return;
  const phase=timer.phases[timer.index];
  const manual=phase.seconds===null;
  const remaining=timer.paused?timer.remaining:Math.max(0,timer.deadline-performance.now());
  const phaseLabel=phase.type==='work' && timer.mode!=='hang'?(timer.mode==='circuit'?'In parete':'Trazioni'):labels[phase.type];
  const heading=panel.querySelector('[data-phase-label]');
  const label=timer.paused?'In pausa · '+phaseLabel:phaseLabel;
  if (heading.textContent!==label) heading.textContent=label;
  panel.dataset.phase=phase.type;
  panel.querySelector('[data-countdown]').textContent=manual?'—':clockText(Math.ceil(remaining/1000));
  const description=`${roundLabel(timer)} ${phase.set+1}/${timer.planned}`;
  panel.querySelector('[data-repetition]').textContent=timer.mode==='hang'?
    description+` · Ripetizione ${phase.rep+1}/${protocols[timer.protocol].reps}`:description;
  const bar=panel.querySelector('[data-progress]');
  bar.hidden=manual;
  bar.value=manual?0:1-remaining/(phase.seconds*1000);
  const work=phase.type==='work' && !timer.paused;
  if (timer.mode==='hang') panel.querySelector('[data-action="timer-miss"]').disabled=!work;
  else {
    const field=panel.querySelector('[data-timer-result]');
    field.hidden=phase.type!=='work';
    const input=field.querySelector('input');
    const changedPhase=field.dataset.set!==String(phase.set);
    if (changedPhase) {field.dataset.set=phase.set;input.value=timer.liveResult;}
    input.disabled=timer.paused;
    panel.querySelector('[data-action="timer-complete"]').disabled=!work;
    panel.querySelector('[data-action="timer-skip-rest"]').disabled=phase.type!=='rest'||timer.paused;
  }
  const sets=view.querySelector('[data-sets]');
  const total=timerTarget(timer);
  const markup=timer.results.map((count,i)=>`<li><span>${roundLabel(timer)} ${i+1}</span><strong class="${count>=total?'ok':''}">${count===undefined?'—':`${count}/${total} ${count>=total?'✓':''}`}</strong></li>`).join('');
  if (sets.innerHTML!==markup) sets.innerHTML=markup;
}
function toggleTimerPause() {
  if (timer.paused) {
    if (timer.sound) prepareAudio();
    timer.paused=false;
    if (timer.remaining<=0) timer.remaining=timer.phases[timer.index].seconds*1000;
    timer.deadline=performance.now()+timer.remaining;
    requestWake();
  } else pauseTimer();
  render();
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
