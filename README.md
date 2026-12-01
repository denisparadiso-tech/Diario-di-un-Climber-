# Diario-di-un-Climber-
Il tuo Diario personale di progressi in arrampicata sempre con te.

## Diario di un Climber

Web app mobile per MoonBoard 25° e 40°, boulder outdoor, falesia, trad, trazioni, sospensioni e recupero. Le salite sono inserite a mano e si possono filtrare per disciplina e inclinazione. Il diario è separato dall’app ufficiale MoonBoard.

- **Forza:** serie previste ed eseguite, ripetizioni, zavorra o assistenza. Per il trave si registrano anche protocollo e tacca. Il voto di sforzo percepito (1–10) è facoltativo e si può inserire anche dal riepilogo del timer. La scheda Forza confronta lo sforzo dell’ultima seduta con voto con quello della precedente seduta comparabile per carico e lavoro svolto.
- **Timer:** 5 secondi di preparazione, poi repeaters da 7 secondi con 3 secondi tra le 6 ripetizioni e 2 minuti tra le serie, oppure sei sospensioni da 10 secondi con 2 minuti di recupero. Le serie sono configurabili. L’ultima serie termina con l’ultima sospensione. Usa «Ripetizione mancata» durante il lavoro e verifica tutte le serie nel riepilogo prima di salvare.
- **Note:** I suggerimenti automatici e il pulsante «Leggi i dati dalle note» propongono i campi riconosciuti da frasi italiane. Per un aumento di zavorra usa l’ultima voce comparabile che precede la sessione, inclusa un’altra voce della stessa data. L’interpretazione è locale e va confermata.
- **Circuiti:** tipo di resistenza, inclinazione in gradi dalla verticale, prese, difficoltà e movimenti obiettivo. Registra i movimenti riusciti in ogni giro, recupero, tempo in parete, sforzo e pump. Ripetendo lo stesso circuito puoi confrontare volume e miglior giro.
- **Recupero:** sonno, energia e registro facoltativo del ciclo mestruale. I dati sono locali al browser. Il backup JSON comprende le voci del ciclo e le note.

Per l’avvio locale: `python3 -m http.server 3000 --directory docs`.

GitHub Pages: in **Settings → Pages**, seleziona **Deploy from a branch → main → /docs → Save**. Il sito può essere aggiunto alla schermata Home e i suoi file sono disponibili offline dopo la prima apertura online.

## Catalogo e dati salute

- **Esplora.** Il catalogo in [`docs/api/v1/catalogo.json`](docs/api/v1/catalogo.json) è disponibile pubblicamente con `GET /Diario-di-un-Climber-/api/v1/catalogo.json`. Le schede includono fonti e possono compilare una nuova voce di salita. I filtri funzionano nel browser. La ricerca di aree OpenBeta è separata e invia solo il nome dell’area all’API GraphQL pubblica.
- **Salute.** Supporta gli allenamenti da Apple Salute (`export.xml` estratto), Garmin Connect (singolo allenamento TCX) e Samsung Health (CSV esercizi estratto). Il file viene letto nel browser. Dopo conferma sono conservati data, tipo di attività, durata e, se disponibili, distanza e frequenza media supportate dal formato. Le attività vengono deduplicate per sorgente, data di inizio e disciplina e incluse nel backup JSON.
- **Sincronizzazione diretta.** HealthKit e Android Health Connect richiedono app con permessi nativi. Per Garmin Connect serve accesso al programma sviluppatori e una componente autorizzata per autenticazione e ricezione delle attività. Nessun dato del diario è esposto dall’API del catalogo.
