const normalizeSearch = text => String(text).normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().trim();
const cataloguePath = './api/v1/catalogo.json';
const openBetaEndpoint = 'https://api.openbeta.io';
async function fetchClimbingCatalogue() {
  const response=await fetch(cataloguePath);
  if (!response.ok) throw Error('Catalogo temporaneamente indisponibile.');
  return response.json();
}
function filterClimbs(catalogue,query,area,discipline) {
  const tokens=normalizeSearch(query).split(/\s+/).filter(Boolean);
  return catalogue.climbs.filter(item=>{
    if (area && area!==item.areaId || discipline && discipline!==item.discipline) return false;
    const location=catalogue.areas.find(place=>place.id===item.areaId);
    const searchable=normalizeSearch([item.name,item.description,item.grade,item.discipline,location?.name,location?.place].join(' '));
    return tokens.every(token=>searchable.includes(token));
  });
}
async function searchOpenBeta(name) {
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),15000);
  try {
    const response=await fetch(openBetaEndpoint,{method:'POST',signal:controller.signal,
      headers:{'Content-Type':'application/json'},body:JSON.stringify({
        query:'query SearchAreas($name:String!){areas(filter:{area_name:{match:$name}}){areaName uuid children{areaName}}}',
        variables:{name}
      })});
    if (!response.ok) throw Error('OpenBeta non raggiungibile.');
    const data=await response.json();
    if (data.errors || !Array.isArray(data.data?.areas)) throw Error('Risposta OpenBeta non disponibile.');
    return data.data.areas.slice(0,12);
  } finally {clearTimeout(timeout);}
}
