# Brugervejledning til Beatra

Denne vejledning viser, hvordan du installerer Beatra, logger ind og finder de indstillinger, du sandsynligvis leder efter. Tekst med **fed** er præcis de ord, du ser i appen.

## Hvad Beatra er

Beatra er skrivebordsappen til dit bibliotek på [Beatra](https://beatra.app). Dine playlister, de sange du synes godt om, din lyttehistorik og radio er de samme, som du bruger på nettet og i Discord.

Den største forskel fra webafspilleren: de sange, du afspiller, gemmes på computeren. Det giver bedre kvalitet, afspilning der starter med det samme, og sange du har hørt før, virker også, når du er offline.

Beatra kører på:

- Windows 10 og 11
- macOS 10.14.6 (Mojave) eller nyere
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 eller nyere (alt med WebKitGTK 4.1)

![Beatras startside](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installation

Hent Beatra på [beatra.app/desktop](https://beatra.app/desktop): knappen dér vælger den rigtige fil til din computer. Vil du hellere selv vælge en fil, ligger de alle på [Releases-siden](https://github.com/umutxyp/beatra-player/releases/latest):

| System | Fil |
|---|---|
| Windows | `.exe`-installationsprogram (eller `.msi`, hvis du foretrækker det) |
| macOS, Apple silicon (M1 og nyere) | `.dmg` med `arm64` i navnet |
| macOS, Intel | `.dmg` med `x64` i navnet |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) eller `.rpm` (Fedora) |

**macOS.** Beatra er signeret og notariseret af Apple: åbn `.dmg`-filen, træk Beatra over i Programmer, og start den som enhver anden app.

**Windows.** Hvis SmartScreen advarer om, at Windows har beskyttet din pc, så klik på »Flere oplysninger« og derefter »Kør alligevel«.

**Linux AppImage.** Gør filen eksekverbar, før du starter den:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Log ind

1. Klik på **Fortsæt med Discord**. Din browser åbner beatra.app.
2. Godkend login der.
3. Gå tilbage til Beatra. Appen opfanger selv, at du er logget ind.

Login foregår på beatra.app i din browser, så din Discord-adgangskode når aldrig frem til appen.

Hvis du lukker fanen i browseren eller trykker på Annuller på hjemmesiden, holder Beatra op med at vente og fortæller dig, hvad der skete. Appen bliver ikke stående og venter i det uendelige. Hvis fanen blev lukket ved et uheld, så brug **Åbn browseren igen** i appen. Du kan også trykke på **Annuller** i appen når som helst.

For at logge ud åbner du **Indstillinger → Konto** og klikker på **Log ud**. Hvis du logger ud på alle enheder via hjemmesiden, bliver skrivebordsappen også logget ud.

![Velkomstskærmen med knappen Fortsæt med Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Afspil musik

- **Søg** finder sange og kunstnere. Du kan også skrive en stemning, f.eks. »køretur en regnfuld nat«.
- **Playlister**, **Synes godt om-sange** og **Senest afspillet** ligger i dit **Bibliotek**. Opret en playliste med **+** ud for **Dine playlister** i sidepanelet (eller på beatra.app og i Discord – det er de samme playlister). I en playliste kan du sortere ved at klikke på en kolonneoverskrift, skrive i **Filtrér**, markere flere sange (Shift-klik eller Ctrl/⌘-klik) og trække sangene i dine egne playlister i en ny rækkefølge. Træk sange hen på en playliste i sidepanelet for at føje dem til den.
- **Kø**: brug **Afspil som det næste** eller **Føj til kø** på en hvilken som helst sang. Åbn køen fra afspillerlinjen: den viser **Næste i køen** (det, du selv har tilføjet), **Næste fra** den liste, du startede, **Autoafspilning** og **Historik** for denne session. Træk i sangene for at ændre rækkefølgen. **Bland** og **Gentag** sidder i afspillerlinjen.
- **Afspilles fra**: køen og Afspilles nu viser, hvor musikken kommer fra (en playliste, en kunstner, et mix eller en søgning); klik på det for at komme tilbage dertil.
- **Radio**: når køen løber tør, fortsætter radioen med anbefalinger. Du kan også starte den fra en sang med **Start radio**. Den foretrækker sange, hvis tempo og toneart følger naturligt efter den forrige.
- **Sangtekst**: vises for sange, der har en, tidssynkroniseret hvor det findes. Klik på en linje for at springe derhen i sangen. Hvis teksten kommer for tidligt eller for sent, kan du forskyde den for den pågældende sang med **Synkronisering** (−0,5 s / +0,5 s eller tasterne **[** og **]**).
- **Afspilles nu**: åbn visningen i hele vinduet fra afspillerlinjen.
- **Miniafspiller**: et lille vindue, når du vil have musikken af vejen; den viser også den tekstlinje, der synges lige nu. Slå **Hold miniafspilleren øverst** til under **Indstillinger → Generelt** for at holde den over andre vinduer.
- **Sleep-timer**: måneknappen i afspillerlinjen stopper musikken efter 15 til 90 minutter eller når sangen slutter, og toner den blødt ud.
- **Tastaturgenveje**: tryk på ⌘/ (macOS) eller Ctrl+/ (Windows, Linux) for at se dem alle. Med **Globale genveje** under **Indstillinger → Generelt** kan du afspille, sætte på pause og springe over, mens en anden app er i forgrunden.
- **Følg kunstnere**: tryk på **Følg** på en kunstners side. **Følger** i sidepanelet viser dem med deres nye album, singler og EP'er, **Nyt fra kunstnere, du følger** vises på Hjem, og Beatra viser én samlet notifikation, når der kommer noget nyt (slå den fra under **Indstillinger → Generelt**: **Vis en notifikation, når kunstnere, du følger, udgiver noget nyt**).
- **Links fra hjemmesiden**: på beatra.app åbner **Åbn i Beatra Desktop** på en sang-, kunstner- eller playlisteside den pågældende side i appen.
- **Medietasterne** på dit tastatur virker, og det samme gør systemets egne afspilningskontroller (f.eks. Kontrolcenter på macOS eller mediepanelet i Windows).
- **Ikon i proceslinjens meddelelsesområde / menulinjen**: når **Fortsæt afspilningen, når vinduet lukkes** er slået til, fortsætter musikken, når du lukker vinduet, og Beatra bliver i meddelelsesområdet eller menulinjen. Brug **Vis Beatra** eller **Afslut Beatra** fra ikonet.
- **Notifikationer**: slå **Vis en notifikation, når sangen skifter** til, hvis du vil have en for hver ny sang.
- **Åbn Beatra, når du logger ind** starter appen sammen med computeren.

![En playliste i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Dit overblik

Åbn **Dit overblik** i sidepanelet, og vælg **Seneste 30 dage** eller **Seneste 12 måneder** for at se, hvad du har lyttet til: minutter lyttet, afspilninger, forskellige sange, din yndlingstime (i din computers tidszone), dine topkunstnere og dine topsange. Klik på en kunstner for at åbne kunstnerens side, afspil en sang, eller afspil dem alle med **Afspil**. Beatra gemmer et års lyttehistorik, så på en nyere konto starter tallene på kontoens første dag, og det fortæller siden dig.

Under **Opsummeringer** kan du oprette en opsummering: en story om dine seneste 90 dage med et par linjer om din smag skrevet af AI, ligesom på beatra.app. **Åbn** viser den på websitet, og **Kopiér link** kopierer adressen, så du kan dele den. Opsummeringer er offentlige links: Alle med linket kan se dem. Med Premium kan du gøre dem private (**Gør privat**, eller **Privat**, før du opretter en). **Slet** fjerner en, og linket holder op med at virke. Hvor mange du kan oprette, afhænger af din plan.

## Inviter venner

Under **Indstillinger → Konto → Inviter venner** finder du dit eget invitationslink (beatra.app/desktop?invite=…). Tryk på **Kopiér link**, og send det til en ven. Når nogen logger ind på Beatra på sin computer for første gang efter at have åbnet dit link, tælles vedkommende med under **Venner, der er kommet med**; **Lytter stadig** tæller dem, der stadig bruger appen en uge senere. Kun disse tal vises: Du kan ikke se, hvem der er kommet med, og der er ingen belønning for at invitere.

## Importér playlister fra andre apps

Klik på **Importér playliste** (ud for **+** under **Dine playlister**, på siden **Playlister** eller i **Søg**), og indsæt et link eller vælg en fil:

- **YouTube og YouTube Music**: indsæt linket til playlisten. Offentlige og skjulte playlister virker.
- **Spotify, Deezer og Apple Music**: indsæt linket til en playliste eller et album (**Del → Kopiér link**). Playlisten skal være offentlig. Via et link viser Spotify kun de første 100 sange på en playliste; brug en fil til en længere (se nedenfor).
- **Spotify**: eksportér en playliste som CSV med **Exportify**, eller brug filerne `Playlist1.json` / `YourLibrary.json` fra dine Spotify-kontodata. Du finder begge links i dialogboksen.
- **Apple Music og iTunes**: eksportér en playliste (som tekst eller XML) fra Musik-appen på en computer, og vælg den fil.
- **Andre apps**: M3U/M3U8-filer og almindelig tekst med én »Kunstner - Titel« pr. linje.

Beatra finder hver sang på din computer og viser dig resultatet. Gennemgå sangene under **Skal tjekkes**, vælg den rigtige version eller fjern sangen, og gem så det hele som en ny playliste, føj det til en af dine egne, eller vælg bare **Afspil nu**. Intet bliver gemt, før du selv vælger det.

## Dine egne musikfiler

Åbn **Lokale filer** i sidepanelet, og vælg **Tilføj mappe**, eller gå til **Indstillinger → Lokale filer**. Beatra afspiller MP3-, AAC/ALAC- (M4A), FLAC-, Ogg Vorbis-, WAV- og AIFF-filer med den samme afspiller, equalizer og crossfade og viser dem efter sang, album eller kunstner. Opus-filer kan endnu ikke afspilles.

Dine filer bliver på din computer: deres navne, tags og covers sendes aldrig nogen steder hen. De kan ikke føjes til Beatra-playlister eller markeres med synes godt om, fordi playlister og synes godt om-markeringer hører til din konto.

## Lyd

Alt dette finder du under **Indstillinger → Lyd**.

- **Normaliser lydstyrken** afspiller alle sange med nogenlunde samme lydstyrke, så du ikke skal skrue op og ned mellem numrene.
- **Crossfade** glider fra én sang over i den næste, fra 0 til 12 sekunder. Ved 0 står der **Fra (uden pauser)**: sangene følger direkte efter hinanden uden pause og uden overlap.
- **Equalizer** har 10 bånd. Vælg en **Forudindstilling** (**Flad**, **Basforstærkning**, **Diskantforstærkning**, **Vokal**, **Elektronisk**, **Akustisk**), eller flyt selv på båndene, så skifter forudindstillingen til **Brugerdefineret**. Når du forstærker bånd, sænker Beatra automatisk det samlede niveau, så lyden ikke forvrænges. Den er slået til som standard (flad, så lyden forbliver uændret), og knappen **Equalizer** i afspillerlinjen åbner den samme kontakt, forudindstillingerne og båndene lige dér, uden at du skal ind i Indstillinger.

**Tempo (BPM) og toneart.** Mens en sang spiller, måler Beatra dens tempo og toneart på din computer. Analysen bruger cirka 30 sekunders lyd, med start efter de første 20 sekunder. Resultatet vises i visningen Afspilles nu (f.eks. »120 BPM · A-mol«). Kun disse tal sendes til Beatra, aldrig selve lyden, og de hjælper radioen og anbefalingerne med at vælge sange, der passer sammen.

Også under **Indstillinger → Lyd**: **Lydudgang** bestemmer, hvor lyden kommer ud (højttalere, hovedtelefoner, et lydkort). Hvis enheden bliver frakoblet, spiller Beatra via systemets standardenhed og skifter tilbage, når den er tilsluttet igen.

## Udseende

Under **Indstillinger → Udseende**:

- **Tema**: **Mørkt**, **Lyst** eller **System** (følger din computer; det er standard).
- **Accentfarve**: otte farver eller **Fra coveret**, som henter farven fra coveret på den sang, der spiller.
- **Kompakte lister**: lavere sangrækker, så der er plads til flere på skærmen.
- **Coverbevægelse**: hvordan det store cover bevæger sig i visningen Afspilles nu: **Stille**, **Puls** eller **Glød** (begge følger musikkens beat) eller **Vinyl** (det drejer rundt som en plade, mens musikken spiller). Med gnistknappen ved siden af coveret skifter du mellem dem.

## Integrationer

Under **Indstillinger → Integrationer**:

- **ListenBrainz**: indsæt dit brugertoken fra listenbrainz.org for at føre en log over det, du lytter til. Tokenet gemmes kun i systemets sikre lager til loginoplysninger. Du kan når som helst slå **Send mine lytninger** fra eller afbryde forbindelsen.
- **Last.fm** (når det tilbydes): tryk på **Forbind**, og giv Beatra lov på last.fm i din browser, så scrobbler Beatra det, du lytter til (numre på over 30 sekunder, når du har hørt halvdelen eller fire minutter). Du bliver aldrig bedt om din Last.fm-adgangskode; Beatras server gemmer kun dit brugernavn og en krypteret sessionsnøgle. Du kan når som helst slå **Scrobble mine lytninger** fra eller afbryde forbindelsen.
- **Fil til »Afspilles nu«**: til OBS og andre streamingapps. Vælg en mappe, så holder Beatra `now-playing.txt` (i et format, du selv bestemmer, f.eks. `{artist} - {title}`), `now-playing.json` og coveret opdateret der.
- **Discord**: **Vis på Discord** under **Indstillinger → Generelt** viser sangen på din Discord-profil med en knap, så andre også kan lytte med på Beatra. Dine egne musikfiler vises der kun som at du lytter til din egen musik, uden filnavne, medmindre du slår **Vis også mine egne filer** til lige nedenunder. Når musikken er sat på pause, vises sangen som sat på pause.

## Offline-cache

De sange, du afspiller, gemmes på computeren, så de starter med det samme og kan afspilles offline. Under **Indstillinger → Lagerplads → Offline-cache** vælger du, hvor meget plads det må fylde: 1, 2, 5, 10, 20 eller 50 GB (de største størrelser afhænger af din plan). Når grænsen er nået, fjernes de sange, du har hørt for længst tid siden, først. Uanset hvilken størrelse du vælger, lader Beatra altid mindst 2 GB være fri på disken.

Uden internetforbindelse åbner Beatra stadig, logget ind, og viser **Du er offline** øverst. Sange, du har afspillet før, og dine egne filer spiller; sange, der ikke er gemt, springes over. Dit bibliotek, dine playlister og de sider, du har besøgt, ser ud, som da du sidst så dem, og søgningen leder i dem og i dine egne filer. Det, du afspiller offline, gemmes med tidspunktet og føjes til din historik og til Last.fm eller ListenBrainz, når forbindelsen er tilbage (op til en uge). Du skal have forbindelse for at markere sange med Synes godt om og ændre playlister.

Samme afsnit viser, hvor meget der er brugt, og hvor mange sange der er gemt. **Ryd cache** fjerner alle gemte sange på én gang. Intet andet påvirkes; sangene hentes bare igen, næste gang du afspiller dem.

## Opdateringer

**Opdater automatisk** er slået til som standard. Nye versioner hentes i baggrunden, kontrolleres mod projektets signatur, før de installeres, og tages i brug, næste gang Beatra starter. Når en opdatering er klar, kan du trykke på **Genstart** for at bruge den nu, eller **Senere**.

- For at slå det fra går du til **Indstillinger → Opdateringer** og slår **Opdater automatisk** fra.
- Med **Opdater automatisk** slået fra siger Beatra stadig til, når en ny version er udkommet: **Opdater nu** henter den, **Senere** skjuler beskeden indtil næste version.
- Har du installeret Beatra via Flatpak, Scoop eller din Linux-distributions pakke, kommer opdateringerne derfra, og det står under **Indstillinger → Opdateringer**.
- **Søg efter opdateringer** tjekker med det samme.
- Hvis en opdatering mislykkes, viser Beatra **Prøv igen** og et link til **Downloadside**, hvor du kan hente den nyeste version manuelt.

## Meddelelser

Ved driftsforstyrrelser eller vigtige nyheder viser Beatra en kort meddelelse øverst i vinduet. Nogle gange kommer der også en systemnotifikation. Du kan lukke meddelelsen, når du har læst den.

## Sprog

Beatra starter på computerens sprog, hvis det er et af de 30 understøttede sprog, ellers på engelsk. For at skifte åbner du **Indstillinger → Generelt → Sprog**. **System** betyder »følg computerens sprog«.

## Privatliv kort fortalt

Det her forlader din computer:

- Login, som går via beatra.app.
- Det, du gør i dit bibliotek, og det, du afspiller (synes godt om, ændringer i playlister, lyttehistorik), ligesom i webafspilleren.
- Tempo- og tonearttal for de sange, du afspiller.
- Når du åbner **Dit overblik**: din tidszones forskel fra UTC, så din yndlingstime vises i din egen tid.
- Én gang i minuttet: et anonymt installations-id (en tilfældig værdi, der ikke er knyttet til din konto), appversionen og typen af styresystem (Windows, macOS eller Linux). Det bruges kun til at tælle installationer, og hvor mange apps der er online.
- Opdateringstjek mod GitHub.
- Tjek for meddelelser, som indeholder appversion, styresystem og sprog, så den rigtige meddelelse vises.

- Kun hvis du slår det til: de sange, du lytter til, til ListenBrainz.
- Når du følger kunstnere: hvilke, til beatra.app, så deres nye udgivelser kan vises.
- Kun hvis du forbinder Last.fm: de sange, du lytter til, via beatra.app til Last.fm.
- Når du importerer en playliste: sangtitler og kunstnere fra den til YouTube, så sangene kan findes. Når du importerer fra et Spotify-, Deezer- eller Apple Music-link, læser appen listen direkte fra tjenesten uden en konto.

Dine egne musikfiler forlader aldrig din computer. Der er ingen analyse fra tredjeparter. Med en gratis konto kan du høre en kort talt meddelelse mellem sangene; med Premium er der ingen. Læs hele [privatlivspolitikken](https://beatra.app/privacy) og [vilkårene for brug](https://beatra.app/terms).

## Premium

Premium købes på hjemmesiden, ikke i appen. **Indstillinger → Konto → Få Premium** åbner beatra.app. Dit abonnement vises under **Indstillinger → Konto** ved siden af dit navn.

## Fejlfinding og ofte stillede spørgsmål

### En sang vil ikke spille eller stopper halvvejs

Prøv en anden sang, og tjek din forbindelse. Sangene kommer fra en tredjepartskilde, så en bestemt sang kan blive utilgængelig. Hvis det sker igen og igen med den samme sang, må du meget gerne rapportere det (se nedenfor).

### En søgning finder ingenting

Beatra søger på YouTube uden at logge ind, og ved nogle ord kræver YouTube et alderstjek, før resultaterne vises. Når det kan være årsagen, siger Beatra det. Prøv andre ord, eller indsæt sangens YouTube-link i søgefeltet for at afspille den.

### »Login blev ikke gennemført«

Prøv igen. Sørg for, at du har en standardbrowser, og at den åbner, når du klikker på **Fortsæt med Discord**. Hvis fanen blev lukket, så brug **Åbn browseren igen**.

### Appen starter ikke på Linux

Beatra kræver WebKitGTK 4.1, som følger med Ubuntu 22.04, Debian 12, Fedora 36 og nyere. Hvis appen åbner, men sangene ikke spiller, så installer GStreamer-plugins, f.eks. på Ubuntu eller Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Hvor gemmes mine data?

Indstillinger og sangcachen gemmes i systemets mapper til appdata under navnet `app.beatra.desktop`:

| System | Indstillinger | Sangcache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` og `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Dit login gemmes i systemets sikre lager til loginoplysninger: Nøglering på macOS, Legitimationsadministration på Windows og Secret Service (GNOME Keyring eller KWallet) på Linux.

### Hvordan fjerner jeg det hele?

1. **Indstillinger → Konto → Log ud**.
2. **Indstillinger → Lagerplads → Ryd cache**.
3. Afinstaller Beatra på den måde, du plejer på dit system.
4. Slet `app.beatra.desktop`-mapperne fra tabellen ovenfor.

### Hvordan rapporterer jeg en fejl?

Brug **Indstillinger → Fejlfinding → Rapportér et problem**: det åbner en sag på GitHub, hvor dit system og din Beatra-version allerede er udfyldt. Eller opret selv en sag på [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Skriv dit system, Beatra-versionen (vises under **Indstillinger → Om**), og hvad du gjorde, før problemet opstod.

Sikkerhedsproblemer hører ikke hjemme i offentlige sager. Rapporter dem privat som beskrevet i [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
