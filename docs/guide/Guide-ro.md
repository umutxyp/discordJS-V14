# Ghidul utilizatorului Beatra

Ghidul acesta explică instalarea Beatra, conectarea și setările pe care cel mai probabil le vei căuta. Textele scrise **îngroșat** sunt exact cuvintele pe care le vezi în aplicație.

## Ce este Beatra

Beatra este aplicația desktop pentru biblioteca ta de pe [Beatra](https://beatra.app). Playlisturile, melodiile apreciate, istoricul și radioul sunt aceleași pe care le folosești pe web și în Discord.

Diferența principală față de playerul web: melodiile pe care le asculți sunt păstrate pe calculator. Asta înseamnă calitate mai bună, redare care pornește imediat, iar melodiile ascultate deja merg și când nu ai conexiune la internet.

Beatra rulează pe:

- Windows 10 și 11
- macOS 10.14.6 (Mojave) sau mai nou
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 sau mai noi (orice distribuție cu WebKitGTK 4.1)

![Ecranul principal Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Instalare

Descarcă Beatra de pe [beatra.app/desktop](https://beatra.app/desktop): butonul de acolo alege fișierul potrivit pentru calculatorul tău. Dacă preferi să alegi singur un fișier, le găsești pe toate pe [pagina Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistem | Fișier |
|---|---|
| Windows | programul de instalare `.exe` (sau `.msi`, dacă preferi) |
| macOS, Apple silicon (M1 și mai noi) | `.dmg` cu `arm64` în nume |
| macOS, Intel | `.dmg` cu `x64` în nume |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) sau `.rpm` (Fedora) |

**macOS.** Aplicația este semnată și notarizată de Apple: deschide fișierul `.dmg`, trage Beatra în Aplicații și pornește-o ca pe orice altă aplicație.

**Windows.** Dacă SmartScreen afișează un avertisment că Windows a protejat PC-ul, apasă „Mai multe informații”, apoi „Executare oricum”.

**Linux AppImage.** Fă fișierul executabil înainte să-l pornești:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Conectare

1. Apasă **Continuă cu Discord**. Browserul se deschide pe beatra.app.
2. Aprobă conectarea acolo.
3. Revino în Beatra. Aplicația preia singură conectarea.

Conectarea are loc pe beatra.app, în browser, așa că parola ta de Discord nu ajunge niciodată în aplicație.

Dacă închizi fila din browser sau apeși Anulează pe site, Beatra nu mai așteaptă și îți spune ce s-a întâmplat. Nu rămâne blocată la nesfârșit. Dacă ai închis fila din greșeală, folosește **Deschide din nou browserul** din aplicație. Poți apăsa oricând și **Anulează** în aplicație.

Pentru deconectare, deschide **Setări → Cont** și apasă **Deconectare**. Dacă te deconectezi de pe toate dispozitivele de pe site, se deconectează și aplicația desktop.

![Ecranul de bun venit cu butonul Continuă cu Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Ascultarea muzicii

- **Caută** găsește melodii și artiști. Poți scrie și o stare, de exemplu „drum noaptea, pe ploaie”.
- **Playlisturi**, **Melodii apreciate** și **Redate recent** se află în **Bibliotecă**. Creezi un playlist cu **+** de lângă **Playlisturile tale** din bara laterală (sau pe beatra.app și în Discord; sunt aceleași playlisturi). Într-un playlist poți sorta melodiile făcând clic pe titlul unei coloane, poți scrie în **Filtrează**, poți selecta mai multe melodii (Shift-clic sau Ctrl/⌘-clic) și poți trage melodiile din playlisturile tale ca să le schimbi ordinea. Ca să adaugi melodii într-un playlist, trage-le peste el în bara laterală.
- **Coadă**: folosește **Redă după piesa curentă** sau **Adaugă în coadă** pe orice melodie. Deschide coada din bara playerului: vei vedea **Urmează în coadă** (ce ai adăugat tu), **Urmează din** (lista pe care ai pornit-o), **Redare automată** și **Istoric** pentru sesiunea curentă. Trage melodiile ca să le schimbi ordinea. **Amestecă** și **Repetă** sunt în bara playerului.
- **Se redă din**: coada și vizualizarea Se redă acum arată de unde vine muzica (un playlist, un artist, un mix sau o căutare); fă clic pe sursă ca să revii acolo.
- **Radio**: când coada se termină, radioul continuă cu recomandări. Îl poți porni și de la o melodie, cu **Pornește radioul**. Preferă piese al căror tempo și a căror tonalitate se leagă firesc de melodia anterioară.
- **Versuri**: apar la melodiile care le au, sincronizate cu muzica acolo unde e posibil. Fă clic pe un vers ca să sari la el. Dacă versurile apar prea devreme sau prea târziu, folosește **Sincronizare** (−0,5 s / +0,5 s sau tastele **[** și **]**) ca să le decalezi pentru melodia respectivă.
- **Se redă acum**: deschide din bara playerului vizualizarea pe toată fereastra.
- **Miniplayer**: o fereastră mică, pentru când vrei ca muzica să nu-ți stea în cale; afișează și versul care se cântă în acel moment. Activează **Miniplayerul mereu deasupra** în **Setări → General** ca să rămână peste celelalte ferestre.
- **Temporizator de somn**: butonul cu lună din bara playerului oprește muzica după un interval între 15 și 90 de minute sau la finalul melodiei, reducând treptat volumul.
- **Comenzi rapide de la tastatură**: apasă ⌘/ (macOS) sau Ctrl+/ (Windows, Linux) ca să le vezi pe toate. Cu **Comenzi rapide globale** din **Setări → General** poți reda, pune pauză și sări peste melodii chiar dacă altă aplicație e în prim-plan.
- **Urmărirea artiștilor**: apasă **Urmărește** pe pagina unui artist. **Urmăriți**, din bara laterală, îi arată împreună cu albumele, single-urile și EP-urile lor noi, **Noutăți de la artiștii pe care îi urmărești** apare pe Acasă, iar Beatra afișează o singură notificare când apare ceva nou (o poți dezactiva din **Setări → General**: **Afișează o notificare când artiștii pe care îi urmărești lansează ceva nou**).
- **Linkuri de pe site**: pe beatra.app, butonul **Deschide în Beatra Desktop** de pe pagina unei melodii, a unui artist sau a unui playlist deschide conținutul respectiv în aplicație.
- **Tastele media** de pe tastatură funcționează, la fel și controalele de redare ale sistemului (de exemplu, Centrul de control pe macOS sau panoul media din Windows).
- **Pictograma din bara de sistem / bara de meniu**: cu **Continuă redarea când fereastra e închisă** activat, muzica merge mai departe după ce închizi fereastra, iar Beatra rămâne în bara de sistem sau în bara de meniu. Din pictogramă folosește **Afișează Beatra** sau **Ieși din Beatra**.
- **Notificări**: activează **Afișează o notificare la schimbarea piesei** dacă vrei câte una la fiecare melodie nouă.
- **Deschide Beatra la conectarea în sistem** pornește aplicația odată cu calculatorul.

![Un playlist în Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Recapitularea ta

Deschide **Recapitularea ta** din bara laterală ca să vezi ce ai ascultat în **Ultimele 30 de zile** sau în **Ultimele 12 luni**: minute ascultate, redări, melodii diferite, ora ta preferată (în fusul orar al calculatorului), artiștii și melodiile pe care le asculți cel mai mult. Dă clic pe un artist ca să-i deschizi pagina, redă o melodie sau folosește **Redă** ca să le asculți pe toate. Beatra păstrează un an de istoric al ascultărilor, așa că la un cont mai nou cifrele încep din prima lui zi, lucru pe care pagina ți-l spune.

La **Rezumate** poți crea un rezumat: o poveste a ultimelor tale 90 de zile, cu câteva rânduri despre gusturile tale scrise de AI, la fel ca pe beatra.app. **Deschide** îl afișează pe site, iar **Copiază linkul** îi copiază adresa ca să-l distribui. Rezumatele sunt linkuri publice: oricine are linkul le poate vedea. Cu Premium le poți face private (**Fă-l privat** sau **Privat** înainte de a crea unul). **Șterge** elimină un rezumat, iar linkul lui nu mai funcționează. Câte poți crea depinde de planul tău.

## Invită prieteni

În **Setări → Cont → Invită prieteni** găsești linkul tău de invitație (beatra.app/desktop?invite=…). Folosește **Copiază linkul** și trimite-l unui prieten. Când cineva se conectează pentru prima dată la Beatra pe calculatorul lui după ce ți-a deschis linkul, este numărat la **Prieteni care s-au alăturat**; **Încă ascultă** îi numără pe cei care folosesc în continuare aplicația după o săptămână. Sunt afișate doar aceste cifre: nu vezi cine s-a alăturat și nu există nicio recompensă pentru invitații.

## Importul de playlisturi din alte aplicații

Fă clic pe **Importă un playlist** (lângă **+** de sub **Playlisturile tale**, pe pagina **Playlisturi** sau în **Caută**), apoi lipește un link sau alege un fișier:

- **YouTube și YouTube Music**: lipește linkul playlistului. Funcționează playlisturile publice și cele nelistate.
- **Spotify, Deezer și Apple Music**: lipește linkul unui playlist sau al unui album („Distribuie → Copiază linkul”). Playlistul trebuie să fie public. Printr-un link, Spotify arată doar primele 100 de melodii dintr-un playlist: pentru unul mai lung, folosește un fișier (mai jos).
- **Spotify**: exportă un playlist ca CSV cu **Exportify** sau folosește fișierele `Playlist1.json` / `YourLibrary.json` din datele contului tău Spotify. Fereastra conține ambele linkuri.
- **Apple Music și iTunes**: exportă un playlist (ca text sau XML) din aplicația Muzică de pe un calculator și alege fișierul respectiv.
- **Alte aplicații**: fișiere M3U/M3U8 și text simplu, cu câte un „Artist - Titlu” pe linie.

Beatra caută fiecare melodie direct de pe calculatorul tău și îți arată rezultatul. Verifică melodiile de la **De verificat**, alege versiunea corectă sau elimină melodia, apoi salvează totul ca playlist nou, adaugă-l la unul dintre playlisturile tale sau pur și simplu apasă **Redă acum**. Nimic nu se salvează până nu decizi tu.

## Fișierele tale muzicale

Deschide **Fișiere locale** din bara laterală și alege **Adaugă folder** sau mergi la **Setări → Fișiere locale**. Beatra redă fișiere MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV și AIFF cu același player, același egalizator și același crossfade și le afișează după melodie, album sau artist. Fișierele Opus nu pot fi redate deocamdată.

Fișierele tale rămân pe calculator: numele, etichetele și copertele lor nu sunt trimise nicăieri. Nu pot fi adăugate în playlisturile Beatra și nici apreciate, pentru că playlisturile și aprecierile sunt păstrate în contul tău.

## Sunet

Toate opțiunile de mai jos sunt în **Setări → Audio**.

- **Normalizează volumul** redă fiecare melodie la un nivel sonor asemănător, ca să nu fie nevoie să umbli la volum între piese.
- **Crossfade** trece treptat de la o melodie la următoarea, între 0 și 12 secunde. La 0 apare **Dezactivat (fără pauze)**: melodiile se succed fără pauză și fără suprapunere.
- **Egalizator** are 10 benzi. Alege o **Presetare** (**Neutru**, **Bas amplificat**, **Înalte amplificate**, **Voce**, **Electronic**, **Acustic**) sau mută benzile manual, caz în care presetarea devine **Personalizat**. Când amplifici benzi, Beatra coboară automat nivelul general, ca sunetul să nu se distorsioneze. Este pornit implicit (pe neutru, deci lasă sunetul neschimbat), iar butonul **Egalizator** din bara playerului deschide chiar acolo același comutator, presetările și benzile, fără să mai treci prin Setări.

**Tempo (BPM) și tonalitate.** În timp ce o melodie rulează, Beatra îi măsoară tempoul și tonalitatea direct pe calculatorul tău. Analizează aproximativ 30 de secunde de audio, începând după primele 20 de secunde. Rezultatul apare în vizualizarea Se redă acum (de exemplu, „120 BPM · A minor”). Doar aceste valori numerice sunt trimise către Beatra, niciodată sunetul, și ajută radioul și recomandările să aleagă melodii care se potrivesc între ele.

Tot în **Setări → Audio**: **Dispozitiv de ieșire** alege pe unde se aude sunetul (difuzoare, căști, o interfață audio). Dacă dispozitivul este deconectat, Beatra redă prin ieșirea implicită a sistemului și revine la el când este conectat din nou.

## Aspect

În **Setări → Aspect**:

- **Temă**: **Întunecată**, **Luminoasă** sau **Sistem** (urmează setarea calculatorului; este opțiunea implicită).
- **Culoare de accent**: opt culori sau **Din copertă**, care preia culoarea copertei melodiei redate.
- **Liste compacte**: rânduri mai scunde pentru melodii, ca să încapă mai multe pe ecran.
- **Mișcarea copertei**: cum se mișcă coperta mare în ecranul Se redă acum: **Fixă**, **Puls** sau **Strălucire** (amândouă urmează ritmul muzicii) ori **Vinil** (se rotește ca un disc cât timp cântă muzica). Cu butonul cu sclipire de lângă copertă treci de la una la alta.

## Integrări

În **Setări → Integrări**:

- **ListenBrainz**: lipește tokenul de utilizator de pe listenbrainz.org ca să păstrezi o evidență a ceea ce asculți. Tokenul este păstrat doar în depozitul securizat de credențiale al sistemului. Poți dezactiva oricând **Trimite ascultările mele** sau poți deconecta contul.
- **Last.fm** (când este disponibil): apasă **Conectează**, permite accesul lui Beatra pe last.fm în browser, iar Beatra face scrobbling pentru ce asculți (piese mai lungi de 30 de secunde, după ce ai ascultat jumătate din ele sau patru minute). Parola ta Last.fm nu îți este cerută niciodată; serverul Beatra păstrează doar numele tău de utilizator și o cheie de sesiune criptată. Poți dezactiva oricând **Fă scrobbling ascultărilor mele** sau poți deconecta contul.
- **Fișier „Se redă acum”**: pentru OBS și alte aplicații de streaming. Alege un folder, iar Beatra ține actualizate acolo `now-playing.txt` (într-un format pe care îl stabilești tu, de exemplu `{artist} - {title}`), `now-playing.json` și coperta.
- **Discord**: cu **Afișează pe Discord** din **Setări → General**, melodia apare pe profilul tău de Discord, cu un buton prin care și ceilalți o pot asculta în Beatra. Când asculți propriile fișiere de muzică, apare doar că asculți muzica ta, fără numele fișierelor, dacă nu activezi **Afișează și fișierele mele**, chiar dedesubt. Cât muzica e pe pauză, melodia apare acolo ca fiind pe pauză.

## Cache offline

Melodiile pe care le asculți sunt stocate pe calculator, ca să pornească imediat și să meargă offline. În **Setări → Stocare → Cache offline** alegi cât spațiu poate ocupa: 1, 2, 5, 10, 20 sau 50 GB (dimensiunile cele mai mari depind de planul tău). Când limita este atinsă, se șterg mai întâi melodiile ascultate cel mai demult. Indiferent de dimensiunea aleasă, Beatra lasă mereu cel puțin 2 GB liberi pe disc.

Fără conexiune la internet, Beatra se deschide totuși, cu contul conectat, și afișează sus **Ești offline**. Melodiile ascultate înainte și fișierele tale se redau; cele care nu sunt stocate sunt sărite. Biblioteca, playlisturile și paginile vizitate arată ca ultima dată când le-ai văzut, iar căutarea se face în ele și în fișierele tale. Ce asculți offline se păstrează cu ora la care l-ai ascultat și se adaugă în istoric și pe Last.fm sau ListenBrainz când revine conexiunea (până la o săptămână). Pentru aprecieri și modificări la playlisturi ai nevoie de conexiune.

Aceeași secțiune arată cât spațiu e folosit și câte melodii sunt stocate. **Golește cache-ul** șterge dintr-odată toate melodiile stocate. Nimic altceva nu este afectat; melodiile se descarcă din nou data viitoare când le asculți.

## Actualizări

**Actualizează automat** este activat implicit. Versiunile noi se descarcă în fundal, sunt verificate cu semnătura proiectului înainte de instalare și sunt folosite la următoarea pornire a Beatra. Când o actualizare e gata, poți apăsa **Repornește** ca s-o folosești imediat, sau **Mai târziu**.

- Ca să dezactivezi asta, mergi la **Setări → Actualizări** și oprește **Actualizează automat**.
- Cu **Actualizează automat** oprit, Beatra îți spune totuși când apare o versiune nouă: **Actualizează acum** o descarcă, iar **Mai târziu** ascunde anunțul până la versiunea următoare.
- Dacă ai instalat Beatra prin Flatpak, Scoop sau pachetul distribuției tale Linux, actualizările vin de acolo, iar **Setări → Actualizări** precizează asta.
- **Caută actualizări** verifică pe loc.
- Dacă o actualizare eșuează, Beatra afișează **Încearcă din nou** și un link către **Pagina de descărcare**, de unde poți lua manual cea mai nouă versiune.

## Anunțuri

Dacă apare o întrerupere a serviciului sau o noutate importantă, Beatra afișează un anunț scurt în partea de sus a ferestrei. Uneori trimite și o notificare de sistem. Poți închide anunțul după ce l-ai citit.

## Limbă

Beatra pornește în limba calculatorului, dacă aceasta este una dintre cele 30 de limbi suportate; altfel folosește engleza. Ca s-o schimbi, deschide **Setări → General → Limbă**. **Sistem** înseamnă „urmează limba calculatorului”.

## Confidențialitate, pe scurt

Ce pleacă de pe calculatorul tău:

- Conectarea, care trece prin beatra.app.
- Acțiunile din bibliotecă și redările (aprecieri, modificări ale playlisturilor, istoricul ascultărilor), la fel ca în playerul web.
- Valorile de tempo și tonalitate pentru melodiile pe care le asculți.
- Când deschizi **Recapitularea ta**: diferența fusului tău orar față de UTC, ca ora ta preferată să fie afișată după ora ta.
- O dată pe minut: un ID de instalare anonim (o valoare aleatorie, nelegată de contul tău), versiunea aplicației și familia sistemului de operare (Windows, macOS sau Linux). Acestea servesc doar la numărarea instalărilor și a aplicațiilor conectate în acel moment.
- Verificarea actualizărilor pe GitHub.
- Verificarea anunțurilor, care include versiunea aplicației, sistemul de operare și limba, ca să fie afișat anunțul potrivit.

- Doar dacă activezi opțiunea: melodiile pe care le asculți, către ListenBrainz.
- Când urmărești artiști: care sunt aceștia, către beatra.app, ca să fie afișate lansările lor noi.
- Doar dacă conectezi Last.fm: melodiile pe care le asculți, prin beatra.app, către Last.fm.
- Când imporți un playlist: titlurile și artiștii melodiilor, către YouTube, ca să fie găsite melodiile. Când imporți dintr-un link Spotify, Deezer sau Apple Music, aplicația citește lista direct de la serviciul respectiv, fără cont.

Fișierele tale muzicale nu pleacă niciodată de pe calculator. Nu există instrumente de analiză de la terți. Conturile gratuite pot auzi un scurt anunț vocal între melodii; cu Premium nu există niciunul. Citește [Politica de confidențialitate](https://beatra.app/privacy) completă și [Termenii de utilizare](https://beatra.app/terms).

## Premium

Premium se cumpără de pe site, nu din aplicație. **Setări → Cont → Ia Premium** deschide beatra.app. Planul tău apare în **Setări → Cont**, lângă numele tău.

## Depanare și întrebări frecvente

### O melodie nu pornește sau se oprește la jumătate

Încearcă altă melodie și verifică-ți conexiunea. Melodiile provin dintr-o sursă terță, așa că o anumită piesă poate deveni indisponibilă. Dacă problema se repetă cu aceeași melodie, te rugăm să o raportezi (vezi mai jos).

### O căutare nu găsește nimic

Beatra caută pe YouTube fără autentificare, iar pentru unele cuvinte YouTube cere verificarea vârstei înainte să afișeze rezultate. Când acesta ar putea fi motivul, Beatra îți spune. Încearcă alte cuvinte sau lipește linkul YouTube al melodiei în caseta de căutare ca s-o asculți.

### „Conectarea nu s-a finalizat”

Încearcă din nou. Asigură-te că ai un browser implicit setat și că acesta se deschide când apeși **Continuă cu Discord**. Dacă fila a fost închisă, folosește **Deschide din nou browserul**.

### Aplicația nu pornește pe Linux

Beatra are nevoie de WebKitGTK 4.1, inclus în Ubuntu 22.04, Debian 12, Fedora 36 și versiunile mai noi. Dacă aplicația se deschide, dar melodiile nu pornesc, instalează pluginurile GStreamer, de exemplu pe Ubuntu sau Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Unde sunt stocate datele mele?

Setările și cache-ul de melodii sunt păstrate în folderele de date pentru aplicații ale sistemului, sub numele `app.beatra.desktop`:

| Sistem | Setări | Cache de melodii |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` și `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Conectarea este păstrată în depozitul securizat de credențiale al sistemului: Keychain (Portchei) pe macOS, Credential Manager (Manager de acreditări) pe Windows și Secret Service (GNOME Keyring sau KWallet) pe Linux.

### Cum șterg totul?

1. **Setări → Cont → Deconectare**.
2. **Setări → Stocare → Golește cache-ul**.
3. Dezinstalează Beatra în modul obișnuit pentru sistemul tău.
4. Șterge folderele `app.beatra.desktop` din tabelul de mai sus.

### Cum raportez o eroare?

Folosește **Setări → Depanare → Raportează o problemă**: se deschide un issue pe GitHub cu sistemul și versiunea Beatra deja completate. Poți și să deschizi un issue pe [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Menționează sistemul de operare, versiunea Beatra (afișată în **Setări → Despre**) și ce ai făcut înainte să apară problema.

Problemele de securitate nu se raportează în issue-uri publice. Raportează-le în privat, așa cum este descris în [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
