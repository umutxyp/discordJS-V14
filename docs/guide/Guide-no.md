# Brukerveiledning for Beatra

Denne veiledningen viser hvordan du installerer Beatra, logger på og finner innstillingene du mest sannsynlig leter etter. Tekst i **fet skrift** er nøyaktig de ordene du ser i appen.

## Hva Beatra er

Beatra er skrivebordsappen for biblioteket ditt på [Beatra](https://beatra.app). Spillelistene, de likte låtene, lyttehistorikken og radioen er de samme som du bruker på nettet og i Discord.

Den viktigste forskjellen fra nettspilleren: låtene du spiller, lagres på datamaskinen. Det gir høyere kvalitet, avspilling som starter med en gang, og låter du har spilt før, fungerer også når du er frakoblet.

Beatra kjører på:

- Windows 10 og 11
- macOS 10.14.6 (Mojave) eller nyere
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 eller nyere (alt som har WebKitGTK 4.1)

![Startsiden i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installering

Last ned filen for systemet ditt fra [Releases-siden](https://github.com/umutxyp/beatra-player/releases/latest).

| System | Fil |
|---|---|
| Windows | `.exe`-installasjonsprogram (eller `.msi` om du heller vil det) |
| macOS, Apple silicon (M1 og nyere) | `.dmg` med `arm64` i navnet |
| macOS, Intel | `.dmg` med `x64` i navnet |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) eller `.rpm` (Fedora) |

**macOS.** Beatra er signert og notarisert av Apple: åpne `.dmg`-filen, dra Beatra til Programmer og start den som en hvilken som helst annen app.

**Windows.** Hvis SmartScreen varsler at Windows har beskyttet PC-en, klikker du på «Mer informasjon» og deretter «Kjør likevel».

**Linux AppImage.** Gjør filen kjørbar før du starter den:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## Logge på

1. Klikk på **Fortsett med Discord**. Nettleseren åpnes på beatra.app.
2. Godkjenn påloggingen der.
3. Gå tilbake til Beatra. Appen fanger opp påloggingen av seg selv.

Påloggingen skjer på beatra.app i nettleseren, så Discord-passordet ditt når aldri frem til appen.

Hvis du lukker fanen i nettleseren eller trykker på Avbryt på nettstedet, slutter Beatra å vente og forteller deg hva som skjedde. Appen blir ikke stående og vente i det uendelige. Hvis fanen ble lukket ved et uhell, bruker du **Åpne nettleseren igjen** i appen. Du kan også trykke på **Avbryt** i appen når som helst.

For å logge ut åpner du **Innstillinger → Konto** og klikker på **Logg ut**. Hvis du logger ut av alle enheter på nettstedet, blir også skrivebordsappen logget ut.

![Velkomstskjermen med knappen Fortsett med Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Spille musikk

- **Søk** finner låter og artister. Du kan også skrive inn en stemning, for eksempel «nattkjøring i regnvær».
- **Spillelister**, **Likte sanger** og **Nylig spilt** ligger i **Bibliotek**. Lag en spilleliste med **+** ved siden av **Spillelistene dine** i sidepanelet (eller på beatra.app og i Discord – det er de samme spillelistene). I en spilleliste kan du sortere ved å klikke på en kolonneoverskrift, skrive i **Filtrer**, merke flere låter (Shift-klikk eller Ctrl/⌘-klikk) og dra låtene i dine egne spillelister i en ny rekkefølge. Dra låter til en spilleliste i sidepanelet for å legge dem til der.
- **Kø**: bruk **Spill neste** eller **Legg til i kø** på hvilken som helst låt. Åpne køen fra spillerlinjen: den viser **Neste i køen** (det du har lagt til), **Neste fra** listen du startet, **Autoavspilling** og **Historikk** for denne økten. Dra låtene for å endre rekkefølgen. **Bland** og **Gjenta** finner du i spillerlinjen.
- **Spilles fra**: køen og Spilles nå viser hvor musikken kommer fra (en spilleliste, en artist, en miks eller et søk); klikk på det for å gå tilbake dit.
- **Radio**: når køen er tom, fortsetter radioen med anbefalinger. Du kan også starte den fra en låt med **Start radio**. Den foretrekker låter der tempo og toneart glir naturlig videre fra forrige låt.
- **Sangtekst**: vises for låter som har det, tidssynkronisert der det finnes. Klikk på en linje for å hoppe dit i låten. Hvis teksten kommer for tidlig eller for sent, kan du forskyve den for akkurat den låten med **Synkronisering** (−0,5 s / +0,5 s, eller tastene **[** og **]**).
- **Spilles nå**: åpne visningen i hele vinduet fra spillerlinjen.
- **Minispiller**: et lite vindu for når du vil ha musikken ut av veien; den viser også linjen som synges akkurat nå. Slå på **Hold minispilleren øverst** under **Innstillinger → Generelt** for å holde den over andre vinduer.
- **Sovetimer**: måneknappen i spillerlinjen stopper musikken etter 15 til 90 minutter eller når låten er ferdig, og toner den mykt ut.
- **Hurtigtaster**: trykk ⌘/ (macOS) eller Ctrl+/ (Windows, Linux) for å se alle. Med **Globale hurtigtaster** under **Innstillinger → Generelt** kan du spille av, pause og hoppe over låter mens en annen app ligger i forgrunnen.
- **Lenker fra nettstedet**: på beatra.app åpner **Åpne i Beatra Desktop** på en låt-, artist- eller spillelisteside den i appen.
- **Medietastene** på tastaturet fungerer, og det samme gjør systemets egne avspillingskontroller (for eksempel Kontrollsenter på macOS eller mediepanelet i Windows).
- **Ikon i systemstatusfeltet / menylinjen**: når **Fortsett avspillingen når vinduet lukkes** er på, fortsetter musikken når du lukker vinduet, og Beatra blir liggende i systemstatusfeltet eller menylinjen. Bruk **Vis Beatra** eller **Avslutt Beatra** fra ikonet.
- **Varsler**: slå på **Vis et varsel når sangen bytter** hvis du vil ha et varsel for hver nye låt.
- **Åpne Beatra når du logger på** starter appen sammen med datamaskinen.

![En spilleliste i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Importere spillelister fra andre apper

Klikk på **Importer spilleliste** (ved siden av **+** under **Spillelistene dine**, på siden **Spillelister** eller i **Søk**), og lim deretter inn en lenke eller velg en fil:

- **YouTube og YouTube Music**: lim inn lenken til spillelisten. Offentlige og ikke-oppførte spillelister fungerer.
- **Spotify**: eksporter en spilleliste som CSV med **Exportify**, eller bruk filene `Playlist1.json` / `YourLibrary.json` fra Spotify-kontodataene dine. Begge lenkene finner du i dialogboksen.
- **Apple Music og iTunes**: eksporter en spilleliste (som tekst eller XML) fra Musikk-appen på en datamaskin, og velg den filen.
- **Andre apper**: M3U/M3U8-filer og ren tekst med én «Artist - Tittel» per linje.

Beatra finner hver låt på datamaskinen din og viser deg resultatet. Gå gjennom låtene under **Må sjekkes**, velg riktig versjon eller fjern låten, og lagre deretter alt som en ny spilleliste, legg det til i en av dine egne, eller velg bare **Spill nå**. Ingenting lagres før du selv velger det.

## Dine egne musikkfiler

Åpne **Lokale filer** i sidepanelet og velg **Legg til mappe**, eller gå til **Innstillinger → Lokale filer**. Beatra spiller MP3-, AAC/ALAC- (M4A), FLAC-, Ogg Vorbis-, WAV- og AIFF-filer med den samme spilleren, equalizeren og krysstoningen, og viser dem etter låt, album eller artist. Opus-filer kan ikke spilles ennå.

Filene dine blir på datamaskinen din: navn, tagger og omslag sendes aldri noe sted. De kan ikke legges til i Beatra-spillelister eller likes, fordi spillelister og likerklikk hører til kontoen din.

## Lyd

Alt dette finner du under **Innstillinger → Lyd**.

- **Normaliser volumet** spiller alle låter med omtrent samme lydstyrke, så du slipper å justere volumet mellom sporene.
- **Krysstoning** glir over fra én låt til den neste, fra 0 til 12 sekunder. På 0 står det **Av (sømløs)**: låtene følger rett etter hverandre uten pause og uten overlapp.
- **Equalizer** har 10 bånd. Velg en **Forhåndsinnstilling** (**Flat**, **Bassforsterkning**, **Diskantforsterkning**, **Vokal**, **Elektronisk**, **Akustisk**) eller juster båndene selv, så bytter forhåndsinnstillingen til **Egendefinert**. Når du forsterker bånd, senker Beatra det samlede nivået automatisk slik at lyden ikke blir forvrengt.

**Tempo (BPM) og toneart.** Mens en låt spilles, måler Beatra tempo og toneart på datamaskinen din. Analysen bruker omtrent 30 sekunder lyd, med start etter de første 20 sekundene. Resultatet vises i Spilles nå-visningen (for eksempel «120 BPM · A-moll»). Bare disse tallene sendes til Beatra, aldri selve lyden, og de hjelper radioen og anbefalingene med å velge låter som passer sammen.

Også under **Innstillinger → Lyd**: **Lydutgang** velger hvor lyden skal komme ut (høyttalere, hodetelefoner, et lydkort). Hvis enheten kobles fra, spiller Beatra via systemets standardenhet og bytter tilbake når den er tilkoblet igjen.

## Utseende

Under **Innstillinger → Utseende**:

- **Tema**: **Mørkt**, **Lyst** eller **System** (følger datamaskinen din).
- **Aksentfarge**: åtte farger, eller **Fra omslaget**, som henter fargen fra omslaget til låten som spilles.
- **Kompakte lister**: lavere låtrader, så flere får plass på skjermen.

## Integrasjoner

Under **Innstillinger → Integrasjoner**:

- **ListenBrainz**: lim inn brukertokenet ditt fra listenbrainz.org for å føre en logg over det du lytter til. Tokenet lagres bare i systemets sikre lager for påloggingsinformasjon. Du kan når som helst slå av **Send lyttingene mine** eller koble fra.
- **Fil for «Spilles nå»**: for OBS og andre strømmeapper. Velg en mappe, så holder Beatra `now-playing.txt` (i et format du bestemmer, for eksempel `{artist} - {title}`), `now-playing.json` og omslaget oppdatert der.
- **Discord**: **Vis på Discord** under **Innstillinger → Generelt** viser låten på Discord-profilen din, med en knapp slik at andre også kan lytte på Beatra.

## Frakoblet hurtigbuffer

Låtene du spiller, lagres på datamaskinen slik at de starter med en gang og kan spilles frakoblet. Under **Innstillinger → Lagring → Frakoblet hurtigbuffer** velger du hvor mye plass dette kan bruke: 1, 2, 5 eller 10 GB. Når grensen er nådd, fjernes låtene du spilte for lengst siden først.

Samme del viser hvor mye som er brukt og hvor mange låter som er lagret. **Tøm hurtigbufferen** fjerner alle lagrede låter på én gang. Ingenting annet påvirkes; låtene lastes bare ned på nytt neste gang du spiller dem.

## Oppdateringer

**Oppdater automatisk** er slått på som standard. Nye versjoner lastes ned i bakgrunnen, kontrolleres mot prosjektets signatur før de installeres, og tas i bruk neste gang Beatra starter. Når en oppdatering er klar, kan du trykke på **Start på nytt** for å bruke den nå, eller **Senere**.

- For å slå av dette går du til **Innstillinger → Oppdateringer** og slår av **Oppdater automatisk**.
- **Se etter oppdateringer** sjekker med en gang.
- Hvis en oppdatering mislykkes, viser Beatra **Prøv igjen** og en lenke til **Nedlastingsside**, der du kan hente den nyeste versjonen manuelt.

## Kunngjøringer

Ved driftsavbrudd eller viktige nyheter viser Beatra en kort melding øverst i vinduet. Noen ganger kommer det også et systemvarsel. Du kan lukke meldingen når du har lest den.

## Språk

Beatra starter på datamaskinens språk hvis det er ett av de 30 språkene som støttes, ellers på engelsk. For å bytte åpner du **Innstillinger → Generelt → Språk**. **System** betyr «følg datamaskinens språk».

## Personvern i korte trekk

Dette forlater datamaskinen din:

- Påloggingen, som går via beatra.app.
- Det du gjør i biblioteket og det du spiller (likerklikk, endringer i spillelister, lyttehistorikk), akkurat som i nettspilleren.
- Tempo- og tonearttall for låtene du spiller.
- Én gang i minuttet: en anonym installasjons-ID (en tilfeldig verdi som ikke er knyttet til kontoen din), appversjonen og typen operativsystem (Windows, macOS eller Linux). Dette brukes bare til å telle installasjoner og hvor mange apper som er på nett.
- Sjekk av oppdateringer mot GitHub.
- Sjekk av kunngjøringer, som inneholder appversjon, operativsystem og språk slik at riktig melding vises.

- Bare hvis du slår det på: låtene du lytter til, til ListenBrainz.
- Når du importerer en spilleliste: låttitlene og artistene i den, til YouTube, for å finne låtene.

Dine egne musikkfiler forlater aldri datamaskinen din. Det er ingen analyse fra tredjeparter. Med en gratiskonto kan du høre en kort talemelding mellom låtene; med Premium er det ingen. Les hele [personvernerklæringen](https://beatra.app/privacy) og [vilkårene for bruk](https://beatra.app/terms).

## Premium

Premium kjøpes på nettstedet, ikke i appen. **Innstillinger → Konto → Få Premium** åpner beatra.app. Abonnementet ditt vises under **Innstillinger → Konto** ved siden av navnet ditt.

## Feilsøking og vanlige spørsmål

### En låt spilles ikke eller stopper halvveis

Prøv en annen låt og sjekk tilkoblingen. Låtene kommer fra en tredjepartskilde, så en bestemt låt kan bli utilgjengelig. Hvis det skjer gang på gang med samme låt, setter vi pris på om du rapporterer det (se nedenfor).

### «Innloggingen ble ikke fullført»

Prøv igjen. Sjekk at du har en standard nettleser og at den åpnes når du klikker på **Fortsett med Discord**. Hvis fanen ble lukket, bruker du **Åpne nettleseren igjen**.

### Appen starter ikke på Linux

Beatra trenger WebKitGTK 4.1, som følger med Ubuntu 22.04, Debian 12, Fedora 36 og nyere. Hvis appen åpnes, men låtene ikke spilles, installerer du GStreamer-programtilleggene, for eksempel på Ubuntu eller Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Hvor lagres dataene mine?

Innstillinger og låtbufferen lagres i systemets mapper for appdata, under navnet `app.beatra.desktop`:

| System | Innstillinger | Låtbuffer |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` og `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Påloggingen lagres i systemets sikre lager for påloggingsinformasjon: Nøkkelring på macOS, Legitimasjonsbehandling på Windows og Secret Service (GNOME Keyring eller KWallet) på Linux.

### Hvordan fjerner jeg alt?

1. **Innstillinger → Konto → Logg ut**.
2. **Innstillinger → Lagring → Tøm hurtigbufferen**.
3. Avinstaller Beatra slik du vanligvis gjør på systemet ditt.
4. Slett `app.beatra.desktop`-mappene i tabellen over.

### Hvordan rapporterer jeg en feil?

Bruk **Innstillinger → Feilsøking → Rapporter et problem**: det åpner en sak på GitHub der systemet ditt og Beatra-versjonen allerede er fylt ut. Eller opprett en sak selv på [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Oppgi systemet ditt, Beatra-versjonen (vises under **Innstillinger → Om**) og hva du gjorde før problemet oppsto.

Sikkerhetsproblemer skal ikke meldes i offentlige saker. Rapporter dem privat slik det er beskrevet i [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
