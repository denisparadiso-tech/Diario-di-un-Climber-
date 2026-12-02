const shiftDay = (key,offset) => {
  const date=new Date(key+'T12:00:00');
  date.setDate(date.getDate()+offset);
  return dateKey(date);
};
function mondayOf(key) {
  const date=new Date(key+'T12:00:00');
  return shiftDay(key,-((date.getDay()+6)%7));
}
function workoutWeek(entries,start,length=7) {
  const end=shiftDay(start,length-1);
  const items=entries.filter(item=>item.date>=start && item.date<=end &&
    ['climb','pull','hang','circuit'].includes(item.kind));
  return {start,end,length,items,days:new Set(items.map(item=>item.date)).size};
}
const strongestPull = item => item.results?Math.max(0,...item.results):item.done?item.reps:0;
function moonboardSample(item) {
  const match=item.grade.trim().toUpperCase().match(/^([4-9])([ABC])(\+)?$/);
  const setup=item.setup.trim();
  if (item.type!=='MoonBoard' || !setup || !closed(item) || !match) return {valid:false};
  const score=Number(match[1])*6+'ABC'.indexOf(match[2])*2+Number(!!match[3]);
  return {key:JSON.stringify([item.angle,setup.toLowerCase()]),label:`MoonBoard ${item.angle}° · ${setup}`,
    score,display:match[0],unit:'miglior grado chiuso',valid:true};
}
const analysisTypes = [
  {kind:'climb',label:'Scalata',unit:'chiuse',volume:items=>items.filter(closed).length,sample:moonboardSample},
  {kind:'pull',label:'Trazioni',unit:'rip.',volume:items=>items.reduce((sum,item)=>sum+pullRepetitions(item),0),
    sample:item=>({key:JSON.stringify([item.load,item.rest??null,item.workSeconds??null]),label:loadText(item.load)+(item.rest===undefined?'':` · recupero ${item.rest} s`),
      score:strongestPull(item),unit:'rip. nella serie migliore',valid:strongestPull(item)>0})},
  {kind:'hang',label:'Sospensioni',unit:'serie',volume:items=>items.reduce((sum,item)=>sum+item.done,0),
    sample:item=>({key:JSON.stringify([item.protocol,item.edge]),label:protocols[item.protocol].name+` · ${fmt(item.edge)} mm`,
      score:item.load,unit:'kg (miglior carico con una serie completa)',valid:item.done>0})},
  {kind:'circuit',label:'Circuiti',unit:'mov.',volume:items=>items.reduce((sum,item)=>sum+circuitTotals(item.rounds).moves,0),
    sample:item=>({key:JSON.stringify([circuitSetup(item),item.rest??null]),label:item.name+` · ${item.angle}°`+(item.rest===undefined?'':` · recupero ${item.rest} s`),
      score:circuitTotals(item.rounds).best,unit:'mov. nel miglior giro',valid:true})}
];
function bestSamples(entries,metric) {
  const best=new Map();
  if (!metric.sample) return best;
  for (const item of entries) {
    const sample=metric.sample(item);
    if (!sample.valid) continue;
    if (!best.has(sample.key) || sample.score>best.get(sample.key).score) {
      best.set(sample.key,{...sample,date:item.date});
    }
  }
  return best;
}
function weeklyComparisons(weeks) {
  return analysisTypes.map(metric=>{
    const groups=weeks.map(week=>week.items.filter(item=>item.kind===metric.kind));
    const [current,previous,older]=groups.map(items=>bestSamples(items,metric));
    const matches=[...current.values()].filter(item=>previous.has(item.key)).sort((a,b)=>b.date.localeCompare(a.date));
    const sample=matches[0];
    const before=sample&&previous.get(sample.key);
    const third=sample&&older.get(sample.key);
    let status='Pochi dati',tone='muted';
    if (sample) {
      if (sample.score>before.score) {status='In crescita';tone='positive';}
      else if (sample.score<before.score) {status='In calo';tone='caution';}
      else if (weeks[0].length===7 && third?.score===sample.score && sample.score>0) {status='Possibile stallo';tone='caution';}
      else status='Stabile';
    }
    return {metric,current:groups[0],previous:groups[1],sample,before,status,tone};
  });
}
let analysisMonday='';
const weekLabel = (start,end) => `${shortDate(start)} – ${shortDate(end)}`;
function analysisPage() {
  const today=dateKey();
  const currentMonday=mondayOf(today);
  const selected=analysisMonday||currentMonday;
  const length=selected===currentMonday?((new Date(today+'T12:00:00').getDay()+6)%7)+1:7;
  const training=[0,-7,-14].map(offset=>workoutWeek(state.entries,shiftDay(selected,offset),length));
  const recent=[-21,-14,-7,0].map(offset=>workoutWeek(state.entries,shiftDay(selected,offset),offset===0?length:7));
  const week=training[0];
  return `${hero('Analisi progressione','Confronta le tue settimane e controlla i risultati a condizioni simili.')}
  <div class="analysis-toolbar row between section">
    <strong>${weekLabel(week.start,week.end)}</strong>
    <div class="row">${button('Precedente','analysis-week',-7)}
      ${selected===currentMonday?'':button('Successiva','analysis-week',7)}
      ${selected===currentMonday?'':button('Oggi','analysis-week','today')}</div>
  </div>
  ${length<7?`<p class="muted">Settimana in corso. Il confronto usa gli stessi ${length} ${length===1?'giorno':'giorni'} delle settimane precedenti.</p>`:''}
  <section class="card section"><div class="row between"><h2>Ultime quattro settimane</h2><p class="muted">Giorni con allenamento</p></div>
    <ul class="week-chart">${recent.map((item,index)=>`<li><span>${new Intl.DateTimeFormat('it',{day:'numeric',month:'short'}).format(new Date(item.start+'T12:00:00'))}</span>
    <span class="week-track" aria-hidden="true"><span class="week-bar ${index===3?'week-active':''}" style="--bar-height:${item.days/7*100}%"></span></span>
    <strong>${item.days} ${item.days===1?'giorno':'giorni'}</strong></li>`).join('')}</ul>
  </section>
  <section class="section"><h2>Confronto per attività</h2>
  <div class="analysis-rows section">${weeklyComparisons(training).map(({metric,current,previous,sample,before,status,tone})=>{
    const availability=current.length && previous.length;
    return `<article class="card analysis-row"><div><h3>${metric.label}</h3>
      <p class="muted">${previous.length?metric.volume(previous):'—'} → ${current.length?metric.volume(current):'—'} ${metric.unit} per settimana</p></div>
      <div><span class="analysis-tag ${tone}">${status}</span>
      <p class="muted">${sample?`${esc(sample.label)} · ${before.display??fmt(before.score)} → ${sample.display??fmt(sample.score)} ${sample.unit}`:
        availability?(metric.kind==='climb'?'Per confrontare il grado servono chiuse MoonBoard con lo stesso angolo e setup.':'Nessuna prova confrontabile nel periodo.'):'Registra questa attività in entrambe le settimane.'}</p></div></article>`;
  }).join('')}</div>
  <p class="muted section">Il volume indica quanto ti sei allenato. «Possibile stallo» richiede lo stesso miglior risultato in tre settimane confrontabili e complete.</p></section>`;
}
