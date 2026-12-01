const healthSources = {
  apple:{label:'Apple Salute',format:'XML'},
  garmin:{label:'Garmin Connect',format:'TCX'},
  samsung:{label:'Samsung Health',format:'CSV'}
};
const activityLabels = {
  Climbing:'Arrampicata', FunctionalStrengthTraining:'Forza funzionale',
  TraditionalStrengthTraining:'Allenamento di forza', Running:'Corsa', Hiking:'Escursionismo',
  Walking:'Camminata', Cycling:'Ciclismo', Swimming:'Nuoto', Biking:'Ciclismo', Other:'Altra attività',
  '1001':'Camminata','1002':'Corsa','11007':'Ciclismo','13001':'Escursionismo','13002':'Arrampicata',
  '13004':'Mountain bike'
};
function validActivity(item) {
  return Object.hasOwn(healthSources,item.source) && isText(item.activity) && item.activity.length>0 &&
    typeof item.start==='string' && Number.isFinite(Date.parse(item.start)) &&
    numeric(item.minutes,0,1440) && (item.distance===undefined || numeric(item.distance,0,5000)) &&
    (item.heartRate===undefined || numeric(item.heartRate,20,260));
}
const optionalPositive = text => {
  const num=Number(text);
  return Number.isFinite(num) && num>0?num:undefined;
};
const durationBetween = (start,end) => (Date.parse(end)-Date.parse(start))/60000;
function sourceTime(value) {
  if (!value) return '';
  const text=String(value).trim();
  const normalized = /^\d{13}$/.test(text) ? new Date(Number(text)) : new Date(text
    .replace(/^(\d{4}-\d{2}-\d{2})\s+(\d\d:)/,'$1T$2').replace(/\s+([+-]\d{2})(\d{2})$/,'$1:$2'));
  return Number.isFinite(normalized.getTime()) ? normalized.toISOString() : '';
}
function makeActivity(source,sport,when,minutes,distance,heartRate) {
  if (!when) return null;
  const type = String(sport || 'Other').trim().replace(/^HKWorkoutActivityType/,'');
  const label = Object.hasOwn(activityLabels,type)?activityLabels[type]:/^\d+$/.test(type)?'Allenamento ('+type+')':type;
  const item={kind:'activity',source,activity:label.slice(0,120),start:when,date:dateKey(new Date(when)),
    minutes:Math.round(minutes*100)/100,distance,heartRate,notes:''};
  return validActivity(item)?item:null;
}
const activityKey = item => JSON.stringify([item.source,item.start,item.activity]);
const workoutPattern = /<Workout\b(?:"[^"]*"|'[^']*'|[^>"'])*>/g;
function appleWorkout(markup) {
  const xml=new DOMParser().parseFromString(markup.replace(/\s*\/?\s*>$/,'/>'),'application/xml');
  const workout=xml.documentElement;
  if (workout.localName!=='Workout') return null;
  const attr=name=>workout.getAttribute(name);
  const start=sourceTime(attr('startDate'));
  const time=optionalPositive(attr('duration'));
  const minutes=attr('durationUnit')==='min'&&time?time:attr('durationUnit')==='s'&&time?time/60:
    durationBetween(start,sourceTime(attr('endDate')));
  const distance=optionalPositive(attr('totalDistance'));
  const unit=attr('totalDistanceUnit');
  return makeActivity('apple',attr('workoutActivityType'),start,minutes,
    unit==='km'?distance:unit==='mi'&&distance?distance*1.609344:undefined);
}
async function appleActivities(file) {
  let carry='';
  const items=[];
  const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
  try {
    while (true) {
      const {value,done}=await reader.read();
      if (done) break;
      const chunk=carry+value;
      let end=0;
      for (const match of chunk.matchAll(workoutPattern)) {
        const item=appleWorkout(match[0]);
        if (item) items.push(item);
        end=match.index+match[0].length;
      }
      const unfinished=chunk.slice(end);
      const start=unfinished.lastIndexOf('<Workout');
      carry=start>=0&&unfinished.length-start<32000?unfinished.slice(start):unfinished.slice(-8);
    }
  } finally {reader.releaseLock();}
  return items;
}
function garminActivities(text) {
  const xml=new DOMParser().parseFromString(text,'application/xml');
  if (xml.documentElement.localName!=='TrainingCenterDatabase') throw Error('Seleziona un file TCX di un’attività Garmin Connect.');
  const tags=(node,name)=>[...node.getElementsByTagNameNS('*',name)];
  const sum=(items,key)=>items.reduce((total,item)=>total+(optionalPositive(tags(item,key)[0]?.textContent)??0),0);
  return tags(xml,'Activity').map(item=>{
    const laps=tags(item,'Lap');
    const start=sourceTime(tags(item,'Id')[0]?.textContent??laps[0]?.getAttribute('StartTime'));
    const seconds=sum(laps,'TotalTimeSeconds');
    const meters=sum(laps,'DistanceMeters');
    const lapAverages=laps.map(lap=>({seconds:sum([lap],'TotalTimeSeconds'),
      bpm:optionalPositive(tags(tags(lap,'AverageHeartRateBpm')[0]??xml.createElement('empty'),'Value')[0]?.textContent)}))
      .filter(lap=>lap.seconds&&lap.bpm);
    const bpm=lapAverages.length?Math.round(lapAverages.reduce((n,lap)=>n+lap.bpm*lap.seconds,0)/
      lapAverages.reduce((n,lap)=>n+lap.seconds,0)):undefined;
    return makeActivity('garmin',item.getAttribute('Sport'),start,seconds/60,meters?meters/1000:undefined,bpm);
  }).filter(Boolean);
}
function csvRecords(text) {
  const rows=[];
  let row=[],field='',quoted=false;
  for (let i=0;i<text.length;i++) {
    const char=text[i];
    if (char==='"') {
      if (quoted && text[i+1]==='"') {field+='"';i++;}
      else if (quoted || field==='') quoted=!quoted;
      else field+=char;
    } else if (char===',' && !quoted) {row.push(field);field='';}
    else if ((char==='\n' || char==='\r') && !quoted) {
      if (char==='\r' && text[i+1]==='\n') i++;
      row.push(field);rows.push(row);row=[];field='';
    } else field+=char;
  }
  if (quoted) throw Error('Il file CSV contiene un campo incompleto.');
  if (row.length||field) {row.push(field);rows.push(row);}
  return rows;
}
function samsungActivities(text) {
  const rows=csvRecords(text.replace(/^\uFEFF/,''));
  const fields=row=>row.map(cell=>cell.trim().split('.').at(-1).toLowerCase());
  const header=rows.findIndex(row=>fields(row).includes('start_time') && fields(row).includes('exercise_type'));
  if (header<0) throw Error('Seleziona il CSV degli esercizi di Samsung Health, con start_time ed exercise_type.');
  const cols=fields(rows[header]);
  return rows.slice(header+1).map(row=>{
    const read=field=>row[cols.indexOf(field)];
    const start=sourceTime(read('start_time'));
    const end=sourceTime(read('end_time'));
    const duration=optionalPositive(read('duration'));
    const distance=optionalPositive(read('distance'));
    return makeActivity('samsung',read('exercise_type'),start,duration?duration/60000:durationBetween(start,end),
      distance?distance/1000:undefined,optionalPositive(read('mean_heart_rate')));
  }).filter(Boolean);
}
async function loadHealthActivity(file,source) {
  if (!Object.hasOwn(healthSources,source)) throw Error('Scegli una sorgente di importazione.');
  if (/\.zip$/i.test(file.name)) throw Error('Estrai prima lo ZIP e seleziona il file '+healthSources[source].format+'.');
  if (source==='apple') {
    const header=await file.slice(0,128*1024).text();
    if (!/<HealthData(?:\s|>)/.test(header)) throw Error('Seleziona export.xml estratto dall’archivio di Apple Salute.');
    return appleActivities(file);
  }
  if (file.size>30*1024*1024) throw Error('Il file supera il limite di 30 MB per questo formato.');
  const text=await file.text();
  return source==='garmin'?garminActivities(text):samsungActivities(text);
}
