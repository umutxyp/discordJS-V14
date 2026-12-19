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

Descarcă fișierul potrivit sistemului tău de pe [pagina Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| Sistem | Fișier |
|---|---|
| Windows | programul de instalare `.exe` (sau `.msi`, dacă preferi) |
| macOS, Apple silicon (M1 și mai noi) | `.dmg` cu `aarch64` în nume |
| macOS, Intel | `.dmg` cu `x64` în nume |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) sau `.rpm` (Fedora) |

**macOS.** Este posibil ca versiunile să nu fie încă notarizate de Apple. Dacă macOS spune că aplicația nu poate fi deschisă, fă clic dreapta (sau Control-clic) pe Beatra în Aplicații, alege „Deschide” și confirmă. Alternativ, mergi la „Configurări sistem → Confidențialitate și securitate” și apasă „Deschide oricum”. E nevoie să faci asta o singură dată.

**Windows.** Dacă SmartScreen afișează un avertisment că Windows a protejat PC-ul, apasă „Mai multe informații”, apoi „Executare oricum”.

**Linux AppImage.** Fă fișierul executabil înainte să-l pornești:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlisturi**, **Melodii apreciate** și **Redate recent** se află în **Bibliotecă**. Playlisturile se creează pe beatra.app sau în Discord.
- **Coadă**: folosește **Redă în continuare** sau **Adaugă în coadă** pe orice melodie. **Amestecă** și **Repetă** sunt în bara playerului.
- **Radio**: când coada se termină, radioul continuă cu recomandări. Îl poți porni și de la o melodie, cu **Pornește radioul**. Preferă piese al căror tempo și a căror tonalitate se leagă firesc de melodia anterioară.
- **Versuri**: apar la melodiile care le au, sincronizate cu muzica acolo unde e posibil.
- **Se redă acum**: deschide din bara playerului vizualizarea pe toată fereastra.
- **Miniplayer**: o fereastră mică, pentru când vrei ca muzica să nu-ți stea în cale. Activează **Miniplayerul mereu deasupra** în **Setări → General** ca să rămână peste celelalte ferestre.
- **Tastele media** de pe tastatură funcționează, la fel și controalele de redare ale sistemului (de exemplu, Centrul de control pe macOS sau panoul media din Windows).
- **Pictograma din bara de sistem / bara de meniu**: cu **Continuă redarea când fereastra e închisă** activat, muzica merge mai departe după ce închizi fereastra, iar Beatra rămâne în bara de sistem sau în bara de meniu. Din pictogramă folosește **Afișează Beatra** sau **Ieși din Beatra**.
- **Notificări**: activează **Afișează o notificare la schimbarea piesei** dacă vrei câte una la fiecare melodie nouă.
- **Deschide Beatra la conectarea în sistem** pornește aplicația odată cu calculatorul.

![Un playlist în Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Sunet

Toate opțiunile de mai jos sunt în **Setări → Audio**.

- **Normalizează volumul** redă fiecare melodie la un nivel sonor asemănător, ca să nu fie nevoie să umbli la volum între piese.
- **Crossfade** trece treptat de la o melodie la următoarea, între 0 și 12 secunde. La 0 apare **Dezactivat (fără pauze)**: melodiile se succed fără pauză și fără suprapunere.
- **Egalizator** are 10 benzi. Alege o **Presetare** (**Neutru**, **Bas amplificat**, **Înalte amplificate**, **Voce**, **Electronic**, **Acustic**) sau mută benzile manual, caz în care presetarea devine **Personalizat**. Când amplifici benzi, Beatra coboară automat nivelul general, ca sunetul să nu se distorsioneze.

**Tempo (BPM) și tonalitate.** În timp ce o melodie rulează, Beatra îi măsoară tempoul și tonalitatea direct pe calculatorul tău. Analizează aproximativ 30 de secunde de audio, începând după primele 20 de secunde. Rezultatul apare în vizualizarea Se redă acum (de exemplu, „120 BPM · A minor”). Doar aceste valori numerice sunt trimise către Beatra, niciodată sunetul, și ajută radioul și recomandările să aleagă melodii care se potrivesc între ele.

## Cache offline

Melodiile pe care le asculți sunt stocate pe calculator, ca să pornească imediat și să meargă offline. În **Setări → Stocare → Cache offline** alegi cât spațiu poate ocupa: 1, 2, 5 sau 10 GB. Când limita este atinsă, se șterg mai întâi melodiile ascultate cel mai demult.

Aceeași secțiune arată cât spațiu e folosit și câte melodii sunt stocate. **Golește cache-ul** șterge dintr-odată toate melodiile stocate. Nimic altceva nu este afectat; melodiile se descarcă din nou data viitoare când le asculți.

## Actualizări

**Actualizează automat** este activat implicit. Versiunile noi se descarcă în fundal, sunt verificate cu semnătura proiectului înainte de instalare și sunt folosite la următoarea pornire a Beatra. Când o actualizare e gata, poți apăsa **Repornește** ca s-o folosești imediat, sau **Mai târziu**.

- Ca să dezactivezi asta, mergi la **Setări → Actualizări** și oprește **Actualizează automat**.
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
- O dată pe minut: un ID de instalare anonim (o valoare aleatorie, nelegată de contul tău), versiunea aplicației și familia sistemului de operare (Windows, macOS sau Linux). Acestea servesc doar la numărarea instalărilor și a aplicațiilor conectate în acel moment.
- Verificarea actualizărilor pe GitHub.
- Verificarea anunțurilor, care include versiunea aplicației, sistemul de operare și limba, ca să fie afișat anunțul potrivit.

Nu există reclame și nici instrumente de analiză de la terți. Citește [Politica de confidențialitate](https://beatra.app/privacy) completă și [Termenii de utilizare](https://beatra.app/terms).

## Premium

Premium se cumpără de pe site, nu din aplicație. **Setări → Cont → Ia Premium** deschide beatra.app. Planul tău apare în **Setări → Cont**, lângă numele tău.

## Depanare și întrebări frecvente

### O melodie nu pornește sau se oprește la jumătate

Încearcă altă melodie și verifică-ți conexiunea. Melodiile provin dintr-o sursă terță, așa că o anumită piesă poate deveni indisponibilă. Dacă problema se repetă cu aceeași melodie, te rugăm să o raportezi (vezi mai jos).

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

Deschide un issue pe [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Menționează sistemul de operare, versiunea Beatra (afișată în **Setări → Despre**) și ce ai făcut înainte să apară problema.

Problemele de securitate nu se raportează în issue-uri publice. Raportează-le în privat, așa cum este descris în [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
