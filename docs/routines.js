const savedRoutines = () => state.routines??[];

function routineEditor(draft) {
  return `<details class="routine-editor"><summary>Salva come routine</summary>
    <div class="stack section">
      <label>Nome della routine<input name="routine-name" maxlength="${routineNameLimit}" value="${esc(draft['routine-name'])}" placeholder="Es. Trazioni 5×5"></label>
      ${button('Salva routine','routine-save')}
    </div>
  </details>`;
}

function routineDescription({mode,settings}) {
  if (mode==='hang') return `Trave · ${protocols[settings.protocol].name} · ${settings.planned} serie · ${fmt(settings.edge)} mm · ${loadText(settings.load)}`;
  const timing=`${settings.rest} s di recupero`;
  if (mode==='pull') return `Trazioni · ${settings.planned} × ${settings.target} · ${loadText(settings.load)} · ${timing}`;
  return `Circuiti · ${settings.planned} giri × ${settings.target} mov. · ${timing}`;
}

function routinesPanel() {
  const routines=savedRoutines();
  if (!routines.length) return '';
  return `<details open class="card section saved-routines">
    <summary>Routine salvate <span class="muted">(${routines.length})</span></summary>
    <ul class="routine-list">${[...routines].reverse().map(routine=>{
      const name=esc(routine.name);
      return `<li><div><h3>${name}</h3><p class="muted">${esc(routineDescription(routine))}</p></div>
        <div class="row"><button type="button" class="primary" data-action="routine-load" data-value="${esc(routine.id)}" aria-label="Carica ${name}">Carica</button>
        <button type="button" data-action="routine-delete" data-value="${esc(routine.id)}" aria-label="Elimina routine ${name}">Elimina</button></div></li>`;
    }).join('')}</ul>
  </details>`;
}

function saveRoutine(form) {
  if (timer || form?.dataset.form!=='timer' || !form.reportValidity()) return;
  const input=form.elements.namedItem('routine-name');
  const name=input.value.trim();
  if (!name) {notify('Dai un nome alla routine.');input.focus();return;}
  const choices=savedRoutines();
  const key=name.toLocaleLowerCase('it');
  const previous=choices.find(routine=>routine.mode===timerMode && routine.name.trim().toLocaleLowerCase('it')===key);
  const settings=readTimerSettings(timerMode,Object.fromEntries(new FormData(form)));
  const routine={id:previous?.id??crypto.randomUUID(),name,mode:timerMode,settings};
  if (!validRoutine(routine)) {notify('Controlla i campi della routine.');return;}
  if (previous && !confirm('Aggiornare la routine «'+previous.name+'» con le impostazioni attuali?')) return;
  const routines=previous?choices.map(item=>item.id===previous.id?routine:item):[...choices,routine];
  if (!persist({...state,routines})) return;
  timerDrafts[timerMode]={...settings,'routine-name':name};
  render();
  notify(cloudMode?'Routine registrata. Sincronizzazione in corso.':'Routine salvata.');
}

function loadRoutine(id) {
  if (timer) return;
  const routine=savedRoutines().find(item=>item.id===id);
  if (!routine) return;
  rememberTimerDraft(view.querySelector('[data-form="timer"]'));
  timerMode=routine.mode;
  timerDrafts[timerMode]={...routine.settings,'routine-name':routine.name};
  if (timerMode==='hang') timerPreset=routine.settings.protocol;
  render();
  notify('Routine caricata. Puoi controllare i campi e avviare il timer.');
}

function deleteRoutine(id) {
  const choices=savedRoutines();
  const routine=choices.find(item=>item.id===id);
  if (!routine || !confirm('Eliminare la routine «'+routine.name+'»?')) return;
  rememberTimerDraft(view.querySelector('[data-form="timer"]'));
  if (!persist({...state,routines:choices.filter(item=>item.id!==id)})) return;
  render();
  notify(cloudMode?'Routine rimossa. Sincronizzazione in corso.':'Routine eliminata.');
}
