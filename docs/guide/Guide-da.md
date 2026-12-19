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

Hent filen til dit system på [Releases-siden](https://github.com/umutxyp/beatra-player/releases/latest).

| System | Fil |
|---|---|
| Windows | `.exe`-installationsprogram (eller `.msi`, hvis du foretrækker det) |
| macOS, Apple silicon (M1 og nyere) | `.dmg` med `aarch64` i navnet |
| macOS, Intel | `.dmg` med `x64` i navnet |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) eller `.rpm` (Fedora) |

**macOS.** Versionerne er måske endnu ikke notariseret af Apple. Hvis macOS siger, at appen ikke kan åbnes, så højreklik (eller ctrl-klik) på Beatra i Programmer, vælg »Åbn«, og bekræft. Du kan også gå til »Systemindstillinger → Anonymitet og sikkerhed« og klikke på »Åbn alligevel«. Det skal du kun gøre én gang.

**Windows.** Hvis SmartScreen advarer om, at Windows har beskyttet din pc, så klik på »Flere oplysninger« og derefter »Kør alligevel«.

**Linux AppImage.** Gør filen eksekverbar, før du starter den:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlister**, **Synes godt om-sange** og **Senest afspillet** ligger i dit **Bibliotek**. Playlister opretter du på beatra.app eller i Discord.
- **Kø**: brug **Afspil som det næste** eller **Føj til kø** på en hvilken som helst sang. **Bland** og **Gentag** sidder i afspillerlinjen.
- **Radio**: når køen løber tør, fortsætter radioen med anbefalinger. Du kan også starte den fra en sang med **Start radio**. Den foretrækker sange, hvis tempo og toneart følger naturligt efter den forrige.
- **Sangtekst**: vises for sange, der har en, tidssynkroniseret hvor det findes.
- **Afspilles nu**: åbn visningen i hele vinduet fra afspillerlinjen.
- **Miniafspiller**: et lille vindue, når du vil have musikken af vejen. Slå **Hold miniafspilleren øverst** til under **Indstillinger → Generelt** for at holde den over andre vinduer.
- **Medietasterne** på dit tastatur virker, og det samme gør systemets egne afspilningskontroller (f.eks. Kontrolcenter på macOS eller mediepanelet i Windows).
- **Ikon i proceslinjens meddelelsesområde / menulinjen**: når **Fortsæt afspilningen, når vinduet lukkes** er slået til, fortsætter musikken, når du lukker vinduet, og Beatra bliver i meddelelsesområdet eller menulinjen. Brug **Vis Beatra** eller **Afslut Beatra** fra ikonet.
- **Notifikationer**: slå **Vis en notifikation, når sangen skifter** til, hvis du vil have en for hver ny sang.
- **Åbn Beatra, når du logger ind** starter appen sammen med computeren.

![En playliste i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Lyd

Alt dette finder du under **Indstillinger → Lyd**.

- **Normaliser lydstyrken** afspiller alle sange med nogenlunde samme lydstyrke, så du ikke skal skrue op og ned mellem numrene.
- **Crossfade** glider fra én sang over i den næste, fra 0 til 12 sekunder. Ved 0 står der **Fra (uden pauser)**: sangene følger direkte efter hinanden uden pause og uden overlap.
- **Equalizer** har 10 bånd. Vælg en **Forudindstilling** (**Flad**, **Basforstærkning**, **Diskantforstærkning**, **Vokal**, **Elektronisk**, **Akustisk**), eller flyt selv på båndene, så skifter forudindstillingen til **Brugerdefineret**. Når du forstærker bånd, sænker Beatra automatisk det samlede niveau, så lyden ikke forvrænges.

**Tempo (BPM) og toneart.** Mens en sang spiller, måler Beatra dens tempo og toneart på din computer. Analysen bruger cirka 30 sekunders lyd, med start efter de første 20 sekunder. Resultatet vises i visningen Afspilles nu (f.eks. »120 BPM · A-mol«). Kun disse tal sendes til Beatra, aldrig selve lyden, og de hjælper radioen og anbefalingerne med at vælge sange, der passer sammen.

## Offline-cache

De sange, du afspiller, gemmes på computeren, så de starter med det samme og kan afspilles offline. Under **Indstillinger → Lagerplads → Offline-cache** vælger du, hvor meget plads det må fylde: 1, 2, 5 eller 10 GB. Når grænsen er nået, fjernes de sange, du har hørt for længst tid siden, først.

Samme afsnit viser, hvor meget der er brugt, og hvor mange sange der er gemt. **Ryd cache** fjerner alle gemte sange på én gang. Intet andet påvirkes; sangene hentes bare igen, næste gang du afspiller dem.

## Opdateringer

**Opdater automatisk** er slået til som standard. Nye versioner hentes i baggrunden, kontrolleres mod projektets signatur, før de installeres, og tages i brug, næste gang Beatra starter. Når en opdatering er klar, kan du trykke på **Genstart** for at bruge den nu, eller **Senere**.

- For at slå det fra går du til **Indstillinger → Opdateringer** og slår **Opdater automatisk** fra.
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
- Én gang i minuttet: et anonymt installations-id (en tilfældig værdi, der ikke er knyttet til din konto), appversionen og typen af styresystem (Windows, macOS eller Linux). Det bruges kun til at tælle installationer, og hvor mange apps der er online.
- Opdateringstjek mod GitHub.
- Tjek for meddelelser, som indeholder appversion, styresystem og sprog, så den rigtige meddelelse vises.

Der er ingen reklamer og ingen analyse fra tredjeparter. Læs hele [privatlivspolitikken](https://beatra.app/privacy) og [vilkårene for brug](https://beatra.app/terms).

## Premium

Premium købes på hjemmesiden, ikke i appen. **Indstillinger → Konto → Få Premium** åbner beatra.app. Dit abonnement vises under **Indstillinger → Konto** ved siden af dit navn.

## Fejlfinding og ofte stillede spørgsmål

### En sang vil ikke spille eller stopper halvvejs

Prøv en anden sang, og tjek din forbindelse. Sangene kommer fra en tredjepartskilde, så en bestemt sang kan blive utilgængelig. Hvis det sker igen og igen med den samme sang, må du meget gerne rapportere det (se nedenfor).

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

Opret en sag på [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Skriv dit system, Beatra-versionen (vises under **Indstillinger → Om**), og hvad du gjorde, før problemet opstod.

Sikkerhedsproblemer hører ikke hjemme i offentlige sager. Rapporter dem privat som beskrevet i [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
