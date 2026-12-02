const cloudMode=globalThis.CLOUD_ACCOUNT===true;
const configurationLoaded=typeof globalThis.CLOUD_ACCOUNT==='boolean';
const accountState={loading:cloudMode,user:null,revision:0,waiting:null,saving:false,syncError:null,loadError:null};
const requiresAccount=()=>!configurationLoaded || cloudMode && !accountState.user;
const unsavedCloudChanges=()=>cloudMode && (accountState.saving || accountState.waiting!==null);
async function accountRequest(path,{method='GET',body,user=accountState.user}={}) {
  const headers=new Headers();
  if (user) headers.set('X-Diary-Account',user.account);
  if (body!==undefined) headers.set('Content-Type','application/json');
  const response=await fetch('./api/account/'+path,{method,headers,cache:'no-store',
    body:body===undefined?undefined:JSON.stringify(body),credentials:'same-origin'});
  const data=await response.json();
  if (!response.ok) throw Object.assign(new Error(data.error??'Servizio temporaneamente indisponibile.'),{status:response.status});
  return data;
}
function loginPage() {
  const access=new URL(location.href).searchParams.get('accesso');
  const problem=access==='invito'?'L’indirizzo Google selezionato non è nella lista degli invitati o non è un indirizzo Gmail o Workspace verificato.':
    access==='ripeti'?'L’accesso è scaduto o è stato annullato. Puoi riprovare.':'';
  return `${hero('Il tuo diario','Accedi per ritrovare le tue salite e i tuoi allenamenti su più dispositivi.')}
  <section class="card section stack"><h2>Accedi al diario</h2>
  ${!configurationLoaded?'<p>La configurazione del diario non è disponibile. Ricarica la pagina.</p>':
    accountState.loading?'<p role="status">Connessione al diario…</p>':
    accountState.loadError?`<p role="alert">${esc(accountState.loadError)}</p>${button('Riprova','account-load')}`:
    `${problem?`<p class="notice">${esc(problem)}</p>`:''}
      <p>Accesso riservato agli indirizzi Google invitati. Il tuo diario è visibile dal tuo account e include eventuali note, attività salute e dati sul ciclo che scegli di salvare.</p>
      <a class="button primary" href="./api/account/login">Accedi con Google</a>`}
  </section>`;
}
async function loadAccount() {
  accountState.loading=true;
  accountState.loadError=null;
  render();
  try {
    const user=await accountRequest('session',{user:null});
    const {diary,revision}=await accountRequest('diary',{user});
    if (!validateBackup(diary) || !Number.isSafeInteger(revision)) throw Error('Il diario restituito non è valido.');
    state=diary;
    accountState.user=user;
    accountState.revision=revision;
    const url=new URL(location.href);
    if (url.searchParams.has('accesso')) {url.searchParams.delete('accesso');window.history.replaceState(null,'',url);}
  } catch (error) {
    if (error.status!==401) accountState.loadError=error.message==='Failed to fetch'
      ?'Connessione non disponibile. Torna online e riprova.':error.message;
  } finally {accountState.loading=false;render();}
}
function syncStatus() {
  if (accountState.syncError) return accountState.syncError.message;
  return unsavedCloudChanges()?'Salvataggio nel cloud…':'Diario sincronizzato';
}
function syncActions() {
  if (!accountState.syncError) return '';
  const reload=accountState.syncError.status===409 || accountState.syncError.status===401;
  return `<div class="row">${button('Esporta bozza','export')}${reload
    ?button('Ricarica il diario','account-reload'):button('Riprova il salvataggio','account-retry')}</div>`;
}
function refreshSyncStatus() {
  const host=document.querySelector('[data-sync-status]');
  if (!host) return;
  host.classList.toggle('sync-error',!!accountState.syncError);
  host.innerHTML=`<span>${esc(syncStatus())}</span>${syncActions()}`;
}
function queueCloudSave(next) {
  if (!accountState.user || loggingOut) return false;
  const bytes=new TextEncoder().encode(JSON.stringify(next)).byteLength;
  if (bytes>1500*1024) {notify('Il diario supera il limite di salvataggio. Esporta un backup prima di rimuovere vecchie voci.');return false;}
  state=next;
  accountState.waiting=next;
  refreshSyncStatus();
  queueMicrotask(flushCloudSave);
  return true;
}
async function flushCloudSave() {
  if (accountState.saving || !accountState.waiting || accountState.syncError) return;
  accountState.saving=true;
  const pending=accountState.waiting;
  accountState.waiting=null;
  refreshSyncStatus();
  try {
    const result=await accountRequest('diary',{method:'PUT',body:{revision:accountState.revision,diary:pending}});
    accountState.revision=result.revision;
  } catch (error) {
    accountState.waiting??=pending;
    const message=error.status===409?'Un altro dispositivo ha aggiornato il diario. Esporta la bozza prima di ricaricare.':
      error.status===401?'La sessione è cambiata o è scaduta. Esporta la bozza prima di accedere di nuovo.':
      'Modifiche in attesa. Controlla la connessione o esporta la bozza.';
    accountState.syncError={status:error.status,message};
  } finally {
    accountState.saving=false;
    refreshSyncStatus();
    if (accountState.waiting && !accountState.syncError) void flushCloudSave();
  }
}
function retryCloudSave() {
  accountState.syncError=null;
  void flushCloudSave();
}
const profileMenu=document.querySelector('.profile-menu');
let loggingOut=false;
function refreshProfileMenu() {
  const email=accountState.user?.email;
  profileMenu.hidden=!email;
  if (!email) {profileMenu.open=false;return;}
  profileMenu.querySelector('.profile-avatar').textContent=email[0].toLocaleUpperCase('it');
  profileMenu.querySelector('.profile-email').textContent=email;
}
profileMenu.querySelector('.profile-logout').addEventListener('click',logoutAccount);
document.addEventListener('pointerdown',event=>{
  if (profileMenu.open && !profileMenu.contains(event.target)) profileMenu.open=false;
});
document.addEventListener('keydown',event=>{
  if (event.key!=='Escape' || !profileMenu.open) return;
  profileMenu.open=false;
  profileMenu.querySelector('summary').focus();
});
async function logoutAccount() {
  if (!accountState.user || loggingOut) return;
  if (accountState.saving) {notify('Aspetta che il salvataggio termini e poi riprova.');return;}
  if (accountState.waiting && !confirm('Alcune modifiche sono ancora in bozza. Uscire e scartarle?')) return;
  loggingOut=true;
  const control=profileMenu.querySelector('.profile-logout');
  control.disabled=true;
  try {
    await accountRequest('logout',{method:'POST'});
  } catch (error) {
    if (error.status!==401) {
      notify(error.message);
      loggingOut=false;
      control.disabled=false;
      return;
    }
  }
  accountState.waiting=null;
  accountState.user=null;
  state=fresh();
  render();
  location.replace('./');
}
function accountCard() {
  return `<section class="card section stack"><h2>Account Google</h2><p>${esc(accountState.user.email)}</p>
    <div class="row"><a class="button" href="#report">Report allenamento</a>
    ${button('Esci','account-logout')}</div></section>`;
}
function reportPage() {
  return `${hero('Report allenamento','Genera un riepilogo delle tue sessioni e qualche idea per il prossimo allenamento.')}
    <section class="card section stack">
    ${accountState.user?.reports?`<form class="stack" data-form="account-report">
      ${select('Periodo','days',[['14','Ultimi 14 giorni'],['30','Ultimi 30 giorni'],['90','Ultimi 90 giorni']],'30')}
      <p>Il report invia a OpenRouter solo statistiche aggregate su scalata, forza e circuiti. Puoi generare un report al giorno, secondo la disponibilità dei modelli gratuiti.</p>
      <label class="check"><input type="checkbox" required> Autorizzo l’invio di queste statistiche per il report</label>
      <button class="primary">Genera report</button>
    </form><div class="section" data-report aria-live="polite"></div>`:'<p>I report AI saranno disponibili dopo la configurazione di OpenRouter nella versione con account.</p>'}
    </section>`;
}
async function submitReport(form) {
  const result=form.parentElement.querySelector('[data-report]');
  if (unsavedCloudChanges()) {result.textContent='Attendi che il diario sia sincronizzato prima di generare il report.';return;}
  const submit=form.querySelector('button');
  submit.disabled=true;
  result.textContent='Generazione del report…';
  result.classList.add('note');
  try {
    const data=await accountRequest('report',{method:'POST',body:{days:Number(new FormData(form).get('days'))}});
    result.textContent=data.report;
  } catch (error) {result.textContent=error.message;}
  finally {submit.disabled=false;}
}
document.addEventListener('visibilitychange',async()=>{
  if (!cloudMode || document.hidden || !accountState.user) return;
  const previous=accountState.user;
  try {
    const current=await accountRequest('session',{user:null});
    if (current.account===previous.account) return;
  } catch (error) {
    if (error.status!==401 && error.status!==403) return;
  }
  if (accountState.user!==previous) return;
  if (unsavedCloudChanges()) {
    accountState.syncError={status:401,message:'La sessione è cambiata. Esporta la bozza prima di ricaricare il diario.'};
    refreshSyncStatus();
  } else location.reload();
});
window.addEventListener('beforeunload',event=>{
  if (!unsavedCloudChanges()) return;
  event.preventDefault();
  event.returnValue='';
});
