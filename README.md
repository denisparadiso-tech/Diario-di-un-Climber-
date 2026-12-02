# Diario-di-un-Climber-
Il tuo Diario personale di progressi in arrampicata sempre con te.

## Diario di un Climber

Web app mobile per MoonBoard 25° e 40°, boulder outdoor, falesia, trad, trazioni, sospensioni e recupero. Le salite sono inserite a mano e si possono filtrare per disciplina e inclinazione. Il diario è separato dall’app ufficiale MoonBoard.

- **Allenamento → Storico → Registra a mano:** serie previste ed eseguite, ripetizioni, zavorra o assistenza. Per il trave si registrano anche protocollo e tacca. Il voto di sforzo percepito (1–10) è facoltativo e si può inserire anche dal riepilogo del timer. Lo storico di Allenamento confronta lo sforzo dell’ultima seduta con voto con quello della precedente seduta comparabile per carico e lavoro svolto.
- **Allenamento → Con timer:** 5 secondi di preparazione, poi repeaters da 7 secondi con 3 secondi tra le 6 ripetizioni e 2 minuti tra le serie, oppure sei sospensioni da 10 secondi con 2 minuti di recupero. Le serie sono configurabili. L’ultima serie termina con l’ultima sospensione. Per trazioni e circuiti puoi impostare preparazione, durata del lavoro e recupero. Con durata 0, il recupero parte premendo «Fine serie» o «Fine giro». Il riepilogo salva le ripetizioni o i movimenti effettivi. Usa «Ripetizione mancata» durante il lavoro e verifica tutte le serie nel riepilogo prima di salvare.
- **Note:** I suggerimenti automatici e il pulsante «Leggi i dati dalle note» propongono i campi riconosciuti da frasi italiane. Per un aumento di zavorra usa l’ultima voce comparabile che precede la sessione, inclusa un’altra voce della stessa data. L’interpretazione è locale e va confermata.
- **Circuiti:** tipo di resistenza, inclinazione in gradi dalla verticale, prese, difficoltà e movimenti obiettivo. Registra i movimenti riusciti in ogni giro, recupero, tempo in parete, sforzo e pump. Ripetendo lo stesso circuito puoi confrontare volume e miglior giro.
- **Routine salvate:** salva sotto un nome qualsiasi configurazione del timer e ricaricala in un tocco. Le routine vengono sincronizzate con il diario e incluse nel backup JSON.
- **Analisi:** confronto tra settimane a parità di giorni nella settimana in corso. Il volume è distinto dai migliori risultati confrontabili. Lo stallo è indicato come possibile dopo tre settimane complete con lo stesso risultato. I calcoli vengono eseguiti nel browser.
- **Recupero:** sonno, energia e registro facoltativo del ciclo mestruale. I dati sono locali al browser. Il backup JSON comprende le voci del ciclo e le note.

Per l’avvio locale: `python3 -m http.server 3000 --directory docs`.

GitHub Pages: in **Settings → Pages**, seleziona **Deploy from a branch → main → /docs → Save**. Il sito può essere aggiunto alla schermata Home e i suoi file sono disponibili offline dopo la prima apertura online.

## Catalogo e dati salute

- **Esplora.** Il catalogo in [`docs/api/v1/catalogo.json`](docs/api/v1/catalogo.json) è disponibile pubblicamente con `GET /Diario-di-un-Climber-/api/v1/catalogo.json`. Le schede includono fonti e possono compilare una nuova voce di salita. I filtri funzionano nel browser. La ricerca di aree OpenBeta è separata e invia solo il nome dell’area all’API GraphQL pubblica.
- **Salute.** Supporta gli allenamenti da Apple Salute (`export.xml` estratto), Garmin Connect (singolo allenamento TCX) e Samsung Health (CSV esercizi estratto). Il file viene letto nel browser. Dopo conferma sono conservati data, tipo di attività, durata e, se disponibili, distanza e frequenza media supportate dal formato. Le attività vengono deduplicate per sorgente, data di inizio e disciplina e incluse nel backup JSON.
- **Sincronizzazione diretta.** HealthKit e Android Health Connect richiedono app con permessi nativi. Per Garmin Connect serve accesso al programma sviluppatori e una componente autorizzata per autenticazione e ricezione delle attività. Nessun dato del diario è esposto dall’API del catalogo.

## Versione con account per il gruppo

GitHub Pages continua a servire la versione locale. Per account privati e sincronizzazione si distribuisce lo stesso frontend insieme al Worker Cloudflare, su un solo dominio HTTPS. Il browser usa cookie HttpOnly, login Google OAuth con PKCE e una sessione revocabile. D1 indicizza ogni diario sull'identificativo stabile Google (`sub`). L'app limita l'accesso agli indirizzi Gmail o Google Workspace verificati della lista inviti. Ogni sessione può leggere e aggiornare solamente il suo diario.

### Configurazione una tantum

1. Esegui `npm ci`, poi `npx wrangler login` su una macchina con accesso all'account Cloudflare. Crea il database con `npx wrangler d1 create diario-climber` e copia `database_id` in `wrangler.jsonc`. Configura o individua il sottodominio HTTPS su cui pubblicherai il Worker. Imposta `APP_ORIGIN` con quell'origine, senza slash finale.
2. In Google Cloud configura la schermata consenso per utenti esterni. Se l'app resta in modalità Test, aggiungi anche lì i sei utenti di test. Crea un client OAuth **Applicazione web** e aggiungi come URI di reindirizzamento l'origine seguita da `/api/account/callback`. Inserisci l'ID pubblico in `GOOGLE_CLIENT_ID`.
3. Applica la migrazione con `npx wrangler d1 migrations apply diario-climber --remote`, poi esegui `npm run deploy`.
4. Configura i segreti con `npx wrangler secret put GOOGLE_CLIENT_SECRET` e `npx wrangler secret put ALLOWED_EMAILS`. Per `ALLOWED_EMAILS` inserisci gli indirizzi, separati da virgole. Per abilitare i report, usa `npx wrangler secret put OPENROUTER_API_KEY`. Inserisci i valori nei prompt del terminale. Le chiavi non vanno nel repository.
5. Condividi l'URL HTTPS del Worker. Ognuno accede dal proprio account e può aggiungere quello stesso indirizzo alla schermata Home. Per trasferire il diario locale, usa **Dati e backup → Esporta backup** sulla versione GitHub Pages e **Ripristina da backup** dopo l'accesso nella versione Cloudflare.

I diari cloud includono eventuali note, dati del ciclo e riepiloghi di attività salute salvati esplicitamente dall'utente. L'amministratore del database ha accesso tecnico a D1. Rimuovere un indirizzo dalla lista inviti revoca l'accesso quando il Worker riceve la nuova configurazione. Il diario locale continua a funzionare offline. Nella versione con account serve connessione per accedere e sincronizzare. Quando due dispositivi aggiornano la stessa revisione, l'app conserva una bozza esportabile e chiede di ricaricare il diario per evitare sovrascritture.

I report sono facoltativi. Il Worker ricava dalle proprie sessioni solo conteggi, volumi, sforzo, carichi e misure della tacca. I dati salute, il ciclo, le note, gli indirizzi e i nomi delle vie restano esclusi. La configurazione usa `openrouter/free` con vincoli di privacy del provider e nessun ripiego a pagamento. È previsto un report per account al giorno (giornata UTC) e un minuto di attesa dopo un tentativo fallito. Disponibilità e quote dipendono da OpenRouter. Il risultato giornaliero può essere riaperto per lo stesso periodo. Le richieste di oltre 30 giorni vengono eliminate quando il Worker genera un nuovo report.
