# Guida all'uso di Beatra

Questa guida spiega come installare Beatra, accedere e trovare le impostazioni che si cercano più spesso. Le voci in **grassetto** sono esattamente quelle che vedi nell'app.

## Cos'è Beatra

Beatra è l'app desktop per la tua libreria di [Beatra](https://beatra.app). Le tue playlist, i brani che ti piacciono, la cronologia di ascolto e la radio sono gli stessi che usi sul web e su Discord.

La differenza principale rispetto al player web: i brani che ascolti vengono conservati sul computer. Così la qualità è più alta, la riproduzione parte subito e i brani già ascoltati continuano a funzionare anche offline.

Beatra funziona su:

- Windows 10 e 11
- macOS 10.14.6 (Mojave) o successivo
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 o successivi (qualsiasi distribuzione con WebKitGTK 4.1)

![La schermata Home di Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installazione

Scarica Beatra da [beatra.app/desktop](https://beatra.app/desktop): il pulsante della pagina sceglie il file giusto per il tuo computer. Se preferisci scegliere il file da solo, li trovi tutti nella [pagina delle release](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistema | File |
|---|---|
| Windows | Programma di installazione `.exe` (oppure `.msi`, se preferisci) |
| macOS, Apple silicon (M1 e successivi) | `.dmg` con `arm64` nel nome |
| macOS, Intel | `.dmg` con `x64` nel nome |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) o `.rpm` (Fedora) |

**macOS.** L'app è firmata e autenticata (notarizzata) da Apple: apri il `.dmg`, trascina Beatra nella cartella Applicazioni e avviala come qualsiasi altra app.

**Windows.** Se SmartScreen mostra "PC protetto da Windows", fai clic su **Ulteriori informazioni** e poi su **Esegui comunque**.

**AppImage su Linux.** Rendi il file eseguibile prima di avviarlo:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Accesso

1. Fai clic su **Continua con Discord**. Il browser si apre su beatra.app.
2. Approva l'accesso da lì.
3. Torna su Beatra. L'app rileva l'accesso da sola.

L'accesso avviene su beatra.app, nel browser: la tua password di Discord non arriva mai all'app.

Se chiudi la scheda del browser o premi Annulla sul sito, Beatra smette di aspettare e ti dice cos'è successo, invece di restare in attesa all'infinito. Se hai chiuso la scheda per sbaglio, usa **Riapri il browser** nell'app. Puoi anche premere **Annulla** nell'app in qualsiasi momento.

Per uscire, apri **Impostazioni → Account** e fai clic su **Esci**. Se dal sito esci da tutti i dispositivi, viene disconnessa anche l'app desktop.

![La schermata di benvenuto con il pulsante Continua con Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Ascoltare musica

- **Cerca** trova brani e artisti. Puoi anche scrivere un'atmosfera, per esempio "guidare di notte sotto la pioggia".
- **Playlist**, **Brani che ti piacciono** e **Ascoltati di recente** si trovano nella tua **Libreria**. Per creare una playlist usa il **+** accanto a **Le tue playlist** nella barra laterale (oppure beatra.app e Discord: le playlist sono le stesse). In una playlist puoi ordinare i brani facendo clic sull'intestazione di una colonna, scrivere in **Filtra**, selezionare più brani (Maiusc-clic o Ctrl/⌘-clic) e trascinare i brani delle tue playlist per cambiarne l'ordine. Per aggiungere brani a una playlist, trascinali sulla playlist nella barra laterale.
- **Coda**: su qualsiasi brano trovi **Riproduci dopo** e **Aggiungi alla coda**. Apri la coda dalla barra del player: mostra **Prossimi in coda** (quello che hai aggiunto tu), **Prossimi da** (la lista che hai avviato), **Riproduzione automatica** e la **Cronologia** di questa sessione. Trascina i brani per riordinarli. **Riproduzione casuale** e **Ripeti** sono nella barra del player.
- **In riproduzione da**: la coda e la vista In riproduzione mostrano da dove arriva la musica (una playlist, un artista, un mix o una ricerca); fai clic per tornarci.
- **Radio**: quando la coda finisce, la radio continua con dei consigli. Puoi anche avviarla da un brano con **Avvia radio**. Preferisce brani il cui tempo e la cui tonalità si collegano bene al precedente.
- **Testo**: compare per i brani che ce l'hanno, sincronizzato con la musica quando disponibile. Fai clic su una riga per saltare a quel punto. Se il testo è in anticipo o in ritardo, usa **Sincronia** (−0,5 s / +0,5 s, oppure i tasti **[** e **]**) per spostarlo per quel brano.
- **In riproduzione**: apri la vista a tutta finestra dalla barra del player.
- **Mini player**: una finestrella per quando vuoi la musica a portata di mano senza ingombro; mostra anche la riga del testo che si sta cantando. Attiva **Mantieni il mini player in primo piano** in **Impostazioni → Generali** per tenerlo sopra le altre finestre.
- **Timer di spegnimento**: il pulsante con la luna nella barra del player ferma la musica dopo un tempo da 15 a 90 minuti o alla fine del brano, abbassando il volume gradualmente.
- **Scorciatoie da tastiera**: premi ⌘/ (macOS) o Ctrl+/ (Windows, Linux) per vederle tutte. Con **Scorciatoie globali**, in **Impostazioni → Generali**, puoi avviare, mettere in pausa e saltare i brani anche mentre stai usando un'altra app.
- **Seguire gli artisti**: premi **Segui** nella pagina di un artista. **Seguiti**, nella barra laterale, li elenca con i loro nuovi album, singoli ed EP, **Nuove uscite degli artisti che segui** compare nella Home e Beatra mostra una sola notifica quando esce qualcosa di nuovo (puoi disattivarla in **Impostazioni → Generali**: **Mostra una notifica quando un artista che segui pubblica qualcosa di nuovo**).
- **Link dal sito**: su beatra.app, il pulsante **Apri in Beatra Desktop** nella pagina di un brano, di un artista o di una playlist apre lo stesso contenuto nell'app.
- I **tasti multimediali** della tastiera funzionano, così come i controlli di riproduzione del sistema (per esempio il Centro di Controllo su macOS o il pannello multimediale su Windows).
- **Icona nell'area di notifica / barra dei menu**: con **Continua la riproduzione quando chiudi la finestra** attivo, chiudendo la finestra la musica continua e Beatra resta nell'area di notifica o nella barra dei menu. Dall'icona puoi scegliere **Mostra Beatra** o **Esci da Beatra**.
- **Notifiche**: attiva **Mostra una notifica al cambio di brano** se vuoi un avviso a ogni nuovo brano.
- **Apri Beatra all'accesso** avvia l'app insieme al computer.

![Una playlist in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## I tuoi ascolti

Apri **I tuoi ascolti** nella barra laterale per vedere cosa hai ascoltato negli **Ultimi 30 giorni** o negli **Ultimi 12 mesi**: minuti ascoltati, riproduzioni, brani diversi, la tua ora preferita (nel fuso orario del tuo computer), gli artisti e i brani che ascolti di più. Fai clic su un artista per aprirne la pagina, avvia un brano oppure premi **Riproduci** per ascoltarli tutti. Beatra conserva un anno di cronologia di ascolto, quindi per un account più recente i numeri partono dal suo primo giorno, e la pagina te lo segnala.

In **Riepiloghi** puoi creare un riepilogo: una storia dei tuoi ultimi 90 giorni con qualche riga sui tuoi gusti scritta dall'IA, come su beatra.app. **Apri** lo mostra sul sito e **Copia link** ne copia l'indirizzo per condividerlo. I riepiloghi sono link pubblici: chiunque abbia il link può vederli. Con Premium puoi renderli privati (**Rendi privato**, oppure **Privato** prima di crearne uno). **Elimina** ne cancella uno e il suo link smette di funzionare. Quanti puoi crearne dipende dal tuo piano.

## Invita gli amici

In **Impostazioni → Account → Invita gli amici** trovi il tuo link di invito personale (beatra.app/desktop?invite=…). Usa **Copia link** e mandalo a un amico. Quando qualcuno accede a Beatra sul proprio computer per la prima volta dopo aver aperto il tuo link, viene contato in **Amici che si sono uniti**; **Ascoltano ancora** conta chi usa ancora l'app una settimana dopo. Vengono mostrati solo questi numeri: non vedi chi si è unito e invitare non dà alcuna ricompensa.

## Importare playlist da altre app

Fai clic su **Importa playlist** (accanto al **+** sotto **Le tue playlist**, nella pagina **Playlist** o in **Cerca**), poi incolla un link o scegli un file:

- **YouTube e YouTube Music**: incolla il link della playlist. Funzionano le playlist pubbliche e quelle non in elenco.
- **Spotify, Deezer e Apple Music**: incolla il link di una playlist o di un album ("Condividi → Copia link"). La playlist deve essere pubblica. Tramite link, Spotify mostra solo i primi 100 brani di una playlist: per una più lunga usa un file (vedi sotto).
- **Spotify**: esporta una playlist in CSV con **Exportify**, oppure usa i file `Playlist1.json` / `YourLibrary.json` dei dati del tuo account Spotify. Nella finestra trovi entrambi i link.
- **Apple Music e iTunes**: esporta una playlist (come testo o XML) dall'app Musica su un computer e scegli quel file.
- **Altre app**: file M3U/M3U8 e testo semplice con un "Artista - Titolo" per riga.

Beatra cerca ogni brano direttamente dal tuo computer e ti mostra il risultato. Controlla i brani in **Da controllare**, scegli la versione giusta o rimuovila, poi salva tutto come nuova playlist, aggiungilo a una delle tue o scegli semplicemente **Riproduci ora**. Non viene salvato nulla finché non lo decidi tu.

## I tuoi file musicali

Apri **File locali** nella barra laterale e scegli **Aggiungi cartella**, oppure vai in **Impostazioni → File locali**. Beatra riproduce file MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV e AIFF con lo stesso player, lo stesso equalizzatore e la stessa dissolvenza incrociata, e li mostra per brano, album o artista. I file Opus non si possono ancora riprodurre.

I tuoi file restano sul tuo computer: nomi, tag e copertine non vengono mai inviati da nessuna parte. Non si possono aggiungere alle playlist di Beatra né ai brani che ti piacciono, perché questi sono salvati nel tuo account.

## Audio

Tutto questo si trova in **Impostazioni → Audio**.

- **Normalizza volume** riproduce ogni brano a un volume simile, così non devi regolarlo da un brano all'altro.
- **Dissolvenza incrociata** fonde un brano con il successivo, da 0 a 12 secondi. A 0 compare **Disattivata (senza pause)**: i brani si susseguono senza silenzi e senza sovrapporsi.
- L'**Equalizzatore** ha 10 bande. Scegli un **Preset** (**Neutro**, **Bassi potenziati**, **Alti potenziati**, **Voce**, **Elettronica**, **Acustica**) oppure regola tu le bande: in quel caso il preset diventa **Personalizzato**. Quando alzi delle bande, Beatra abbassa automaticamente il livello generale per evitare distorsioni. È attivo di default (neutro, quindi lascia il suono com'è), e il pulsante **Equalizzatore** nella barra del player apre direttamente lì lo stesso interruttore, i preset e le bande, senza passare dalle Impostazioni.

**Tempo (BPM) e tonalità.** Mentre un brano è in riproduzione, Beatra ne misura il tempo e la tonalità sul tuo computer. Analizza circa 30 secondi di audio, a partire dal ventesimo secondo. Il risultato compare nella vista In riproduzione (per esempio "120 BPM · A minore"). A Beatra vengono inviati solo questi numeri, mai l'audio, e servono alla radio e ai consigli per scegliere brani che stanno bene insieme.

Sempre in **Impostazioni → Audio**: **Dispositivo di uscita** sceglie dove esce il suono (altoparlanti, cuffie, un'interfaccia audio). Se quel dispositivo viene scollegato, Beatra passa all'uscita predefinita del sistema e torna al dispositivo quando viene ricollegato.

## Aspetto

In **Impostazioni → Aspetto**:

- **Tema**: **Scuro**, **Chiaro** o **Sistema** (segue l'impostazione del computer; è quello predefinito).
- **Colore di evidenziazione**: otto colori, oppure **Dalla copertina**, che prende il colore della copertina del brano in riproduzione.
- **Elenchi compatti**: righe dei brani più basse, così ne entrano di più sullo schermo.
- **Movimento della copertina**: come si muove la copertina grande nella vista In riproduzione: **Ferma**, **Pulsazione** o **Bagliore** (entrambi seguono il ritmo della musica) oppure **Vinile** (gira come un disco mentre la musica suona). Con il pulsante a scintilla accanto alla copertina passi dall'uno all'altro.

## Integrazioni

In **Impostazioni → Integrazioni**:

- **ListenBrainz**: incolla il tuo token utente di listenbrainz.org per tenere traccia di ciò che ascolti. Il token viene conservato solo nell'archivio sicuro delle credenziali del sistema. Puoi disattivare **Invia i miei ascolti** in qualsiasi momento, o scollegare l'account.
- **Last.fm** (quando disponibile): premi **Collega**, autorizza Beatra su last.fm nel browser e Beatra farà lo scrobbling di ciò che ascolti (brani più lunghi di 30 secondi, dopo che ne hai ascoltato metà o quattro minuti). La password di Last.fm non ti viene mai chiesta; il server di Beatra conserva solo il tuo nome utente e una chiave di sessione cifrata. Puoi disattivare **Fai lo scrobbling dei miei ascolti** in qualsiasi momento, o scollegare l'account.
- **File «In riproduzione»**: per OBS e altre app di streaming. Scegli una cartella e Beatra vi terrà aggiornati `now-playing.txt` (nel formato che imposti tu, per esempio `{artist} - {title}`), `now-playing.json` e la copertina.
- **Discord**: con **Mostra su Discord**, in **Impostazioni → Generali**, il brano compare sul tuo profilo Discord, con un pulsante che permette anche agli altri di ascoltarlo su Beatra. Quando ascolti i tuoi file musicali, si vede solo che stai ascoltando la tua musica, senza il nome dei file, a meno che non attivi **Mostra anche i miei file**, subito sotto. Quando la musica è in pausa, il brano compare come in pausa.

## Cache offline

I brani che ascolti vengono salvati sul computer, così partono subito e si possono ascoltare offline. In **Impostazioni → Archiviazione → Cache offline** scegli quanto spazio possono occupare: 1, 2, 5, 10, 20 o 50 GB (le dimensioni più grandi dipendono dal tuo piano). Quando si raggiunge il limite, vengono eliminati per primi i brani ascoltati meno di recente. Qualunque dimensione tu scelga, Beatra lascia sempre almeno 2 GB liberi sul disco.

Senza connessione a internet, Beatra si apre comunque con l'accesso già fatto e in alto mostra **Sei offline**. I brani che hai già ascoltato e i tuoi file si ascoltano; quelli non salvati vengono saltati. La libreria, le playlist e le pagine che hai visitato appaiono come le hai viste l'ultima volta, e la ricerca guarda lì e nei tuoi file. Quello che ascolti offline viene conservato con l'ora dell'ascolto e aggiunto alla cronologia e a Last.fm o ListenBrainz quando torna la connessione (fino a una settimana). Per mettere Mi piace ai brani e modificare le playlist serve la connessione.

La stessa sezione mostra quanto spazio è occupato e quanti brani sono salvati. **Svuota cache** elimina tutti i brani salvati in un colpo solo. Nient'altro viene toccato: i brani verranno semplicemente scaricati di nuovo la prossima volta che li ascolti.

## Aggiornamenti

**Aggiorna automaticamente** è attivo di default. Le nuove versioni si scaricano in background, vengono verificate con la firma del progetto prima dell'installazione e vengono usate al prossimo avvio di Beatra. Quando un aggiornamento è pronto puoi premere **Riavvia** per usarlo subito, oppure **Più tardi**.

- Per disattivarlo, vai in **Impostazioni → Aggiornamenti** e disattiva **Aggiorna automaticamente**.
- Con **Aggiorna automaticamente** disattivato, Beatra ti avvisa comunque quando esce una nuova versione: **Aggiorna ora** la scarica, **Più tardi** nasconde l'avviso fino alla versione successiva.
- Se hai installato Beatra tramite Flatpak, Scoop o il pacchetto della tua distribuzione Linux, gli aggiornamenti arrivano da lì, e **Impostazioni → Aggiornamenti** lo indica.
- **Cerca aggiornamenti** controlla subito.
- Se un aggiornamento non va a buon fine, Beatra mostra **Riprova** e un link alla **Pagina di download**, da cui puoi scaricare a mano l'ultima versione.

## Avvisi

In caso di disservizio o di novità importanti, Beatra mostra un breve avviso in cima alla finestra e a volte anche una notifica di sistema. Dopo averlo letto puoi chiuderlo.

## Lingua

Beatra si avvia nella lingua del computer, se è una delle 30 supportate; altrimenti in inglese. Per cambiarla apri **Impostazioni → Generali → Lingua**. **Sistema** vuol dire "usa la lingua del computer".

## Privacy in breve

Cosa esce dal tuo computer:

- L'accesso, che passa da beatra.app.
- Le azioni sulla libreria e gli ascolti (mi piace, modifiche alle playlist, cronologia di ascolto), come sul player web.
- I valori di tempo e tonalità dei brani che ascolti.
- Quando apri **I tuoi ascolti**: la differenza del tuo fuso orario rispetto a UTC, così la tua ora preferita è nella tua ora locale.
- Una volta al minuto: un ID di installazione anonimo (un valore casuale, non collegato al tuo account), la versione dell'app e la famiglia del sistema operativo (Windows, macOS o Linux). Serve solo a contare le installazioni e quante app sono online.
- I controlli degli aggiornamenti su GitHub.
- I controlli degli avvisi, che includono versione dell'app, sistema operativo e lingua, per mostrare l'avviso giusto.

- Solo se lo attivi: i brani che ascolti, a ListenBrainz.
- Quando segui degli artisti: quali, a beatra.app, per mostrarti le loro nuove uscite.
- Solo se colleghi Last.fm: i brani che ascolti, tramite beatra.app, a Last.fm.
- Quando importi una playlist: titoli e artisti dei suoi brani, a YouTube, per trovarli. Quando importi da un link di Spotify, Deezer o Apple Music, l'app legge l'elenco direttamente da quel servizio, senza account.

I tuoi file musicali non lasciano mai il computer. Nessuno strumento di analisi di terze parti. Gli account gratuiti possono sentire un breve annuncio vocale tra un brano e l'altro; con Premium non ce ne sono. Leggi l'[Informativa sulla privacy](https://beatra.app/privacy) completa e i [Termini di utilizzo](https://beatra.app/terms).

## Premium

Premium si acquista sul sito, non nell'app. **Impostazioni → Account → Passa a Premium** apre beatra.app. Il tuo piano è indicato in **Impostazioni → Account**, accanto al tuo nome.

## Risoluzione dei problemi e domande frequenti

### Un brano non parte o si interrompe

Prova un altro brano e controlla la connessione. I brani provengono da una fonte esterna, quindi un singolo brano può diventare non disponibile. Se succede sempre con lo stesso brano, segnalalo (vedi sotto).

### Una ricerca non trova nulla

Beatra cerca su YouTube senza accedere, e per alcune parole YouTube chiede una verifica dell'età prima di mostrare i risultati. Quando potrebbe essere questo il motivo, Beatra te lo dice. Prova con altre parole, oppure incolla il link YouTube del brano nella casella di ricerca per ascoltarlo.

### "Accesso non completato"

Riprova. Verifica di avere un browser predefinito impostato e che si apra quando fai clic su **Continua con Discord**. Se la scheda è stata chiusa, usa **Riapri il browser**.

### L'app non si avvia su Linux

Beatra ha bisogno di WebKitGTK 4.1, incluso in Ubuntu 22.04, Debian 12, Fedora 36 e versioni successive. Se l'app si apre ma i brani non vengono riprodotti, installa i plugin di GStreamer; per esempio su Ubuntu o Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Dove vengono salvati i miei dati?

Le impostazioni e la cache dei brani si trovano nelle cartelle dei dati delle app del sistema, con il nome `app.beatra.desktop`:

| Sistema | Impostazioni | Cache dei brani |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` e `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

L'accesso viene conservato nell'archivio sicuro delle credenziali del sistema: Portachiavi su macOS, Gestione credenziali su Windows e Secret Service (GNOME Keyring o KWallet) su Linux.

### Come elimino tutto?

1. **Impostazioni → Account → Esci**.
2. **Impostazioni → Archiviazione → Svuota cache**.
3. Disinstalla Beatra nel modo consueto per il tuo sistema.
4. Elimina le cartelle `app.beatra.desktop` elencate sopra.

### Come segnalo un bug?

Usa **Impostazioni → Risoluzione dei problemi → Segnala un problema**: si apre una segnalazione su GitHub con il sistema e la versione di Beatra già compilati. In alternativa, apri una segnalazione su [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Indica il tuo sistema, la versione di Beatra (la trovi in **Impostazioni → Info**) e cosa stavi facendo prima che comparisse il problema.

I problemi di sicurezza non vanno pubblicati nelle segnalazioni pubbliche. Segnalali in privato come descritto in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
