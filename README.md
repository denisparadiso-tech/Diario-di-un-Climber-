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
