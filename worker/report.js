const average = values => values.length ? Math.round(values.reduce((sum,value)=>sum+value,0)/values.length*10)/10 : null;
const max = values => values.length ? Math.max(...values) : null;

export function trainingReportData(diary,days,now=new Date()) {
  const end=now.toISOString().slice(0,10);
  const cutoff=new Date(Date.parse(end)-(days-1)*86400000).toISOString().slice(0,10);
  const training=diary.entries.filter(entry=>entry.date>=cutoff && entry.date<=end &&
    ['climb','pull','hang','circuit'].includes(entry.kind));
  const climb=training.filter(item=>item.kind==='climb');
  const pull=training.filter(item=>item.kind==='pull');
  const hang=training.filter(item=>item.kind==='hang');
  const circuit=training.filter(item=>item.kind==='circuit');
  const groupedHangs=Map.groupBy(hang,item=>[item.protocol,item.edge].join('/'));
  return {
    giorni:days,
    giornateConAllenamento:new Set(training.map(item=>item.date)).size,
    scalata:{
      voci:climb.length,
      chiusure:climb.filter(globalThis.ClimberData.closed).length,
      moonboard25:climb.filter(item=>item.angle==='25' && globalThis.ClimberData.closed(item)).length,
      moonboard40:climb.filter(item=>item.angle==='40' && globalThis.ClimberData.closed(item)).length
    },
    trazioni:{
      sessioni:pull.length,
      serieCompletate:pull.reduce((n,item)=>n+item.done,0),
      ripetizioni:pull.reduce((n,item)=>n+globalThis.ClimberData.pullRepetitions(item),0),
      zavorraMassimaKg:max(pull.filter(item=>item.done>0).map(item=>item.load)),
      sforzoMedio:average(pull.flatMap(item=>item.effort===undefined?[]:[item.effort]))
    },
    sospensioni:[...groupedHangs.values()].slice(0,12).map(group=>({
      protocollo:group[0].protocol,
      taccaMm:group[0].edge,
      sessioni:group.length,
      serieCompletate:group.reduce((n,item)=>n+item.done,0),
      zavorraMassimaKg:max(group.filter(item=>item.done>0).map(item=>item.load))
    })),
    circuiti:{
      sessioni:circuit.length,
      movimenti:circuit.reduce((n,item)=>n+item.rounds.reduce((sum,moves)=>sum+moves,0),0),
      giriCompleti:circuit.reduce((n,item)=>n+item.rounds.filter(moves=>moves===item.target).length,0),
      sforzoMedio:average(circuit.flatMap(item=>item.effort===undefined?[]:[item.effort]))
    }
  };
}

export async function generateReport(key,summary,fetcher=fetch) {
  const response=await fetcher('https://openrouter.ai/api/v1/chat/completions',{
    method:'POST',signal:AbortSignal.timeout(22000),
    headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},
    body:JSON.stringify({
      model:'openrouter/free',
      provider:{data_collection:'deny',zdr:true},
      max_tokens:650,
      messages:[
        {role:'system',content:'Scrivi in italiano un breve report di allenamento per arrampicata in testo semplice. Riporta soltanto numeri presenti, poi dai al massimo due suggerimenti pratici e prudenti. Distingui osservazioni e idee per la prossima seduta. Confronta carichi solo sullo stesso protocollo e tacca. I dati sono un riepilogo di un unico periodo: non inventare trend o diagnosi. Se i dati sono scarsi, dillo. Non prescrivere carichi o volumi massimali.'},
        {role:'user',content:JSON.stringify(summary)}
      ]
    })
  });
  if (!response.ok) throw Error('OpenRouter unavailable');
  const result=await response.json();
  const text=result.choices?.[0]?.message?.content;
  if (typeof text!=='string' || !text.trim()) throw Error('Report missing');
  return text.trim().slice(0,6000);
}
