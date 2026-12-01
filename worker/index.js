import {createRemoteJWKSet,jwtVerify} from 'jose';
import '../docs/core.js';
import {generateReport,trainingReportData} from './report.js';

const googleKeys=createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));
const sessionCookie='__Host-climber-session';
const flowCookie='__Host-climber-oauth';
const maxBytes=1536*1024;
const sessionSeconds=7*86400;
const oauthSeconds=600;
const clock=()=>Math.floor(Date.now()/1000);
const routeRoot='/api/account';
const callback=routeRoot+'/callback';
const bytes=new TextEncoder();
const json=(value,status=200)=>new Response(JSON.stringify(value),{
  status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
});
const error=(message,status)=>json({error:message},status);
function redirect(location,cookies=[]) {
  const headers=new Headers({Location:location,'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  for (const cookie of cookies) headers.append('Set-Cookie',cookie);
  return new Response(null,{status:303,headers});
}
const cookie=(key,value,maxAge,sameSite='Strict')=>
  `${key}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=${sameSite}`;
function cookieValue(request,key) {
  const prefix=key+'=';
  return request.headers.get('Cookie')?.split(';').map(value=>value.trim())
    .find(value=>value.startsWith(prefix))?.slice(prefix.length) ?? '';
}
function base64url(input) {
  return btoa(String.fromCharCode(...new Uint8Array(input))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,'');
}
const token=()=>base64url(crypto.getRandomValues(new Uint8Array(32)));
const digest=async text=>base64url(await crypto.subtle.digest('SHA-256',bytes.encode(text)));
const emailKey=email=>email.trim().toLowerCase();
function invitationKey(value) {
  const email=emailKey(value).replace(/^[\[\(<"']+|[\]\)>"']+$/g,'');
  const gmail=email.match(/^([a-z0-9.]+)@gmail\.com$/);
  return gmail?gmail[1].replaceAll('.','')+'@gmail.com':email;
}
const allowedSet=env=>new Set((env.ALLOWED_EMAILS??'').split(/[\s,;]+/).map(invitationKey).filter(Boolean));
const configured=env=>!!(env.DB && env.APP_ORIGIN && env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET && allowedSet(env).size);
const authError=reason=>redirect('/?accesso='+reason,[cookie(flowCookie,'',0,'Lax')]);

async function login(env) {
  const state=token(),verifier=token(),nonce=token();
  const url=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  url.search=new URLSearchParams({
    client_id:env.GOOGLE_CLIENT_ID,redirect_uri:env.APP_ORIGIN+callback,response_type:'code',scope:'openid email',
    state,nonce,code_challenge:await digest(verifier),code_challenge_method:'S256',prompt:'select_account'
  });
  const flow=[state,verifier,nonce,clock()].join('.');
  return redirect(url.href,[cookie(flowCookie,flow,oauthSeconds,'Lax')]);
}
async function finishLogin(request,env,url) {
  const [state,verifier,nonce,issued]=cookieValue(request,flowCookie).split('.');
  const code=url.searchParams.get('code');
  if (!code || !state || !verifier || !nonce || !/^\d+$/.test(issued??'') ||
    Number(issued)>clock() || clock()-Number(issued)>oauthSeconds || state!==url.searchParams.get('state')) {
    return authError('ripeti');
  }
  let claims;
  try {
    const response=await fetch('https://oauth2.googleapis.com/token',{
      method:'POST',signal:AbortSignal.timeout(12000),
      body:new URLSearchParams({code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,
        redirect_uri:env.APP_ORIGIN+callback,grant_type:'authorization_code',code_verifier:verifier})
    });
    if (!response.ok) return authError('ripeti');
    const {id_token:idToken}=await response.json();
    ({payload:claims}=await jwtVerify(idToken,googleKeys,{
      issuer:['https://accounts.google.com','accounts.google.com'],audience:env.GOOGLE_CLIENT_ID,
      algorithms:['RS256'],requiredClaims:['sub','exp','iat','nonce']
    }));
    if (claims.nonce!==nonce || claims.azp && claims.azp!==env.GOOGLE_CLIENT_ID) return authError('ripeti');
  } catch {return authError('ripeti');}
  const email=typeof claims.email==='string'?emailKey(claims.email):'';
  if (!claims.sub || claims.email_verified!==true || !allowedSet(env).has(invitationKey(email)) || (!email.endsWith('@gmail.com') && !claims.hd)) {
    return authError('invito');
  }
  const session=token();
  const previous=cookieValue(request,sessionCookie);
  const cleanup=env.DB.prepare('DELETE FROM sessions WHERE expires <= ? OR token_hash = ?')
    .bind(clock(),previous?await digest(previous):'');
  await env.DB.batch([
    env.DB.prepare('INSERT INTO accounts (subject,email) VALUES (?,?) ON CONFLICT(subject) DO UPDATE SET email=excluded.email')
      .bind(claims.sub,email),
    cleanup,
    env.DB.prepare('INSERT INTO sessions (token_hash,subject,expires) VALUES (?,?,?)')
      .bind(await digest(session),claims.sub,clock()+sessionSeconds)
  ]);
  return redirect('/#panoramica',[cookie(flowCookie,'',0,'Lax'),cookie(sessionCookie,session,sessionSeconds)]);
}
async function authenticate(request,env) {
  const session=cookieValue(request,sessionCookie);
  if (!/^[\w-]{43}$/.test(session)) return null;
  const hash=await digest(session);
  const account=await env.DB.prepare(
    'SELECT accounts.subject, accounts.email FROM accounts JOIN sessions ON accounts.subject=sessions.subject '+
    'WHERE sessions.token_hash=? AND sessions.expires>?'
  ).bind(hash,clock()).first();
  return account && allowedSet(env).has(invitationKey(account.email))?{...account,hash}:null;
}
async function bodyJson(request,limit) {
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return {failure:error('Formato JSON richiesto.',415)};
  }
  if (Number(request.headers.get('Content-Length')??0)>limit) return {failure:error('File troppo grande.',413)};
  if (!request.body) return {failure:error('Richiesta vuota.',400)};
  const reader=request.body.getReader();
  const decoder=new TextDecoder();
  let total=0,text='';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      total+=value.byteLength;
      if (total>limit) {
        await reader.cancel();
        return {failure:error('File troppo grande.',413)};
      }
      text+=decoder.decode(value,{stream:true});
    }
    return {data:JSON.parse(text+decoder.decode())};
  } catch {return {failure:error('JSON non valido.',400)};}
  finally {reader.releaseLock();}
}
async function readDiary(env,subject) {
  return env.DB.prepare('SELECT diary, revision FROM accounts WHERE subject=?').bind(subject).first();
}
async function saveDiary(request,env,subject) {
  const {failure,data}=await bodyJson(request,maxBytes);
  if (failure) return failure;
  const {diary,revision}=data??{};
  if (!Number.isSafeInteger(revision) || revision<0 || !globalThis.ClimberData.validateBackup(diary)) {
    return error('Diario o revisione non validi.',400);
  }
  const updated=await env.DB.prepare('UPDATE accounts SET diary=?, revision=revision+1 WHERE subject=? AND revision=?')
    .bind(JSON.stringify(diary),subject,revision).run();
  if (updated.meta.changes!==1) return error('Il diario è stato modificato da un altro dispositivo.',409);
  return json({revision:revision+1});
}
async function report(request,env,subject) {
  if (!env.OPENROUTER_API_KEY) return error('I report AI non sono ancora configurati.',503);
  const {failure,data}=await bodyJson(request,1024);
  if (failure) return failure;
  const days=data?.days;
  if (![14,30,90].includes(days)) return error('Scegli un intervallo valido.',400);
  const now=new Date();
  const day=now.toISOString().slice(0,10);
  const {diary}=await readDiary(env,subject);
  const summary=trainingReportData(JSON.parse(diary),days,now);
  if (!summary.giornateConAllenamento) return error('In questo periodo non ci sono allenamenti da riepilogare.',422);
  const attempt=clock();
  const reserved=await env.DB.prepare(
    'INSERT INTO report_requests (subject,day,days,attempted) VALUES (?,?,?,?) '+
    'ON CONFLICT(subject,day) DO UPDATE SET days=excluded.days, attempted=excluded.attempted '+
    'WHERE report_requests.report IS NULL AND report_requests.attempted<=?'
  ).bind(subject,day,days,attempt,attempt-60).run();
  if (reserved.meta.changes!==1) {
    const row=await env.DB.prepare('SELECT days,report FROM report_requests WHERE subject=? AND day=?').bind(subject,day).first();
    if (row?.report && row.days===days) return json({report:row.report,cached:true});
    return error(row?.report?'Oggi hai già generato un report per un altro periodo.':'Attendi un minuto prima di riprovare.',429);
  }
  let result;
  try {result=await generateReport(env.OPENROUTER_API_KEY,summary);}
  catch {return error('Nessun modello gratuito compatibile ha risposto. Riprova tra un minuto.',503);}
  await env.DB.prepare('UPDATE report_requests SET report=? WHERE subject=? AND day=?')
    .bind(result,subject,day).run();
  const expiry=new Date(now.getTime()-30*86400000).toISOString().slice(0,10);
  await env.DB.prepare('DELETE FROM report_requests WHERE day<?').bind(expiry).run();
  return json({report:result});
}

async function accountApi(request,env,url) {
  if (!configured(env)) return error('L’accesso agli account non è ancora configurato.',503);
  if (url.origin!==env.APP_ORIGIN) return error('Apri l’indirizzo configurato per il diario.',403);
  const operation=url.pathname.slice(routeRoot.length);
  const method=request.method;
  if (method==='GET' && operation==='/login') return login(env);
  if (method==='GET' && operation==='/callback') return finishLogin(request,env,url);
  if (!['GET','POST','PUT'].includes(method)) return error('Metodo non disponibile.',405);
  if (method!=='GET' && request.headers.get('Origin')!==env.APP_ORIGIN) return error('Origine non autorizzata.',403);
  const account=await authenticate(request,env);
  if (!account) return error('Accedi con il tuo account Google.',401);
  if (method==='GET' && operation==='/session') return json({email:account.email,account:account.subject,reports:!!env.OPENROUTER_API_KEY});
  if (request.headers.get('X-Diary-Account')!==account.subject) return error('La sessione attiva è cambiata. Accedi di nuovo.',401);
  if (method==='GET' && operation==='/diary') {
    const row=await readDiary(env,account.subject);
    return json({diary:JSON.parse(row.diary),revision:row.revision});
  }
  if (method==='PUT' && operation==='/diary') return saveDiary(request,env,account.subject);
  if (method==='POST' && operation==='/logout') {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash=?').bind(account.hash).run();
    const response=json({signedOut:true});
    response.headers.append('Set-Cookie',cookie(sessionCookie,'',0));
    return response;
  }
  if (method==='POST' && operation==='/report') return report(request,env,account.subject);
  return error('Pagina non trovata.',404);
}

export default {
  async fetch(request,env) {
    const url=new URL(request.url);
    if (url.pathname==='/account-config.js') {
      return new Response('globalThis.CLOUD_ACCOUNT = true;',{
        headers:{'Content-Type':'text/javascript; charset=utf-8','Cache-Control':'no-store'}
      });
    }
    if (!url.pathname.startsWith(routeRoot+'/')) return env.ASSETS.fetch(request);
    try {return await accountApi(request,env,url);}
    catch {return error('Il servizio è temporaneamente indisponibile.',503);}
  }
};
