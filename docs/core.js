const types = ['MoonBoard','Boulder outdoor','Falesia','Trad','Multipitch','Boulder indoor'];
const outcomes = ['Chiusa','Flash','A vista','Progetto','Tentativo','Completata'];
const circuitStyles = ['Intenso','Percorrenza','Misto'];
const circuitHolds = ['Buone','Miste','Piccole / difficili'];
const circuitDifficulty = ['Facili','Moderati','Duri'];
const maxCircuitRounds = 50;
const protocols = {
  repeaters:{name:'Repeaters 7″ / 3″',work:7,short:3,reps:6,rest:120,sets:3},
  max:{name:'Sospensioni da 10″',work:10,short:0,reps:1,rest:120,sets:6}
};
const closed = item => ['Chiusa','Flash','A vista','Completata'].includes(item.outcome);
const numeric = (value,min,max,integer=false) => typeof value==='number' && Number.isFinite(value)
  && value>=min && value<=max && (!integer || Number.isInteger(value));
function dateKey(date=new Date()) {
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-');
}
function validDate(value) {
  return typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value+'T12:00:00')) && dateKey(new Date(value+'T12:00:00'))===value;
}
const isText = value => typeof value==='string' && value.length<=3000;
function validActivity(item) {
  return ['apple','garmin','samsung'].includes(item.source) && isText(item.activity) && item.activity.length>0 &&
    typeof item.start==='string' && Number.isFinite(Date.parse(item.start)) &&
    numeric(item.minutes,0,1440) && (item.distance===undefined || numeric(item.distance,0,5000)) &&
    (item.heartRate===undefined || numeric(item.heartRate,20,260));
}
const validEffort = value => value===undefined || numeric(value,1,10,true);
const validEntry = item => item && typeof item.id==='string' && validDate(item.date) && isText(item.notes) && (
  item.kind==='climb' && types.includes(item.type) && outcomes.includes(item.outcome) &&
    isText(item.name) && item.name.length>0 && isText(item.place) && isText(item.setup) && isText(item.grade) &&
    (item.type==='MoonBoard' ? ['25','40'].includes(item.angle) : item.angle==='') &&
    typeof item.benchmark==='boolean' && numeric(item.attempts,0,999,true)
  || item.kind==='pull' && numeric(item.done,0,100,true) && numeric(item.planned,item.done,100,true) &&
    numeric(item.reps,1,100,true) && numeric(item.load,-100,200) && validEffort(item.effort) &&
    (item.results===undefined || Array.isArray(item.results) && item.results.length>0 && item.results.length<=item.planned &&
      item.results.every(count=>numeric(count,0,100,true)) && item.results.filter(count=>count>=item.reps).length===item.done) &&
    (item.rest===undefined || numeric(item.rest,0,3600,true)) &&
    (item.workSeconds===undefined || numeric(item.workSeconds,0,3600,true))
  || item.kind==='hang' && Object.hasOwn(protocols,item.protocol) && numeric(item.edge,1,100) &&
    numeric(item.load,-100,200) && validEffort(item.effort) && numeric(item.planned,1,20,true) && numeric(item.done,0,item.planned,true) &&
    Array.isArray(item.results) && item.results.length<=item.planned &&
    item.results.every(result=>numeric(result,0,protocols[item.protocol].reps,true))
  || item.kind==='circuit' && isText(item.name) && item.name.length>0 && isText(item.place) &&
    circuitStyles.includes(item.style) && circuitHolds.includes(item.holds) && circuitDifficulty.includes(item.difficulty) &&
    numeric(item.angle,0,90,true) && numeric(item.target,1,999,true) &&
    Array.isArray(item.rounds) && item.rounds.length>0 && item.rounds.length<=maxCircuitRounds &&
    item.rounds.every(round=>numeric(round,0,item.target,true)) &&
    (item.rest===undefined || numeric(item.rest,0,3600,true)) &&
    (item.minutes===undefined || numeric(item.minutes,0,600)) && validEffort(item.effort) && validEffort(item.pump)
  || item.kind==='activity' && validActivity(item)
  || item.kind==='recovery' && numeric(item.energy,0,5,true) && numeric(item.sleep,0,24) &&
    ['','Inizio mestruazioni','Mestruazioni','Fine mestruazioni','Sintomi'].includes(item.cycle)
);
const routineNameLimit=60;
function validTimerSettings(mode,settings) {
  if (!settings || typeof settings.sound!=='boolean') return false;
  const limit=mode==='hang'?20:mode==='circuit'?maxCircuitRounds:100;
  if (!numeric(settings.planned,1,limit,true)) return false;
  if (mode==='hang') return Object.hasOwn(protocols,settings.protocol) &&
    numeric(settings.edge,1,100) && numeric(settings.load,-100,200);
  if (!numeric(settings.work,0,3600,true) || !numeric(settings.rest,0,3600,true) || !numeric(settings.ready,0,120,true)) return false;
  if (mode==='pull') return numeric(settings.target,1,100,true) && numeric(settings.load,-100,200);
  return mode==='circuit' && numeric(settings.target,1,999,true) && numeric(settings.angle,0,90,true) &&
    isText(settings.name) && settings.name.trim().length>0 && settings.name.length<=160 &&
    isText(settings.place) && settings.place.length<=160 &&
    circuitStyles.includes(settings.style) && circuitHolds.includes(settings.holds) && circuitDifficulty.includes(settings.difficulty);
}
function validRoutine(routine) {
  return routine && typeof routine.id==='string' && routine.id.length>0 && routine.id.length<=80 &&
    typeof routine.name==='string' && routine.name.trim().length>0 && routine.name.length<=routineNameLimit &&
    validTimerSettings(routine.mode,routine.settings);
}
function validateBackup(data) {
  return data?.version===1 && Array.isArray(data.entries) && data.entries.every(validEntry) &&
    new Set(data.entries.map(item=>item.id)).size===data.entries.length && typeof data.cycle==='boolean' &&
    (data.routines===undefined || Array.isArray(data.routines) && data.routines.every(validRoutine) &&
      new Set(data.routines.map(routine=>routine.id)).size===data.routines.length);
}
function interpretNote(note, baseline) {
  const cleaned = note.toLowerCase();
  const digits = {zero:0,uno:1,una:1,due:2,tre:3,quattro:4,cinque:5,sei:6,sette:7,otto:8,nove:9,dieci:10};
  const number = '(\\d+(?:[.,]\\d+)?|'+Object.keys(digits).join('|')+')';
  const unit = '(?:kg|chili|chilo|chilogrammi)';
  const matched = (pattern,source=cleaned) => source.match(new RegExp(pattern,'u'));
  const value = raw => raw===undefined ? undefined : digits[raw] ?? Number(raw.replace(',','.'));
  const fields = {};
  const done = value(matched('\\b'+number+'\\s+serie\\b')?.[1]);
  const reps = value(matched('\\b'+number+'\\s+(?:ripetizioni|rip|reps|colpi)\\b')?.[1]);
  const attempts = value(matched('\\b'+number+'\\s+tentativ[oi]\\b')?.[1]);
  const edge = value(matched('\\b'+number+'\\s*mm\\b')?.[1]);
  const change = matched('\\b(aumentat[oa]|aggiunt[oa]|alzat[oa]|ridott[oa]|diminuit[oa]|tolto|calato)\\s+(?:(?:la zavorra|il peso)\\s+)?(?:di\\s+)?'+number+'\\s*'+unit+'\\b');
  const zavorra = matched('(?:zavorra(?:\\s+(?:da|di))?|con)\\s*([+-]?'+number+')\\s*'+unit+'\\b')
    ?? matched('([+-]?'+number+')\\s*'+unit+'\\s*(?:di\\s+)?(?:zavorra|aggiunt[oi])\\b');
  if (done!==undefined) fields.done=done;
  if (reps!==undefined) fields.reps=reps;
  if (attempts!==undefined) fields.attempts=attempts;
  if (edge!==undefined) fields.edge=edge;
  if (change) {
    if (Number.isFinite(baseline)) {
      const sign = /^(ridott|diminuit|tolto|calato)/.test(change[1]) ? -1 : 1;
      fields.load = Math.round((baseline+sign*value(change[2]))*100)/100;
    }
  } else if (zavorra) {
    fields.load=value(zavorra[1]);
  } else if (/corpo libero|senza zavorra/.test(cleaned)) {
    fields.load=0;
  }
  return {fields,missingBaseline:!!change && !Number.isFinite(baseline)};
}
function timerPhases(protocol,count) {
  const phases = [{type:'ready',seconds:5,set:0,rep:0}];
  for (let set=0;set<count;set++) {
    for (let rep=0;rep<protocol.reps;rep++) {
      phases.push({type:'work',seconds:protocol.work,set,rep});
      if (rep<protocol.reps-1) phases.push({type:'rest',seconds:protocol.short,set,rep});
    }
    if (set<count-1) phases.push({type:'rest',seconds:protocol.rest,set,rep:protocol.reps-1});
  }
  return phases;
}

const pullRepetitions = item => item.results
  ? item.results.reduce((total,count)=>total+count,0)
  : item.done*item.reps;

// The Worker uses the same diary validation as the browser.
globalThis.ClimberData = Object.freeze({validateBackup,closed,types,pullRepetitions});
