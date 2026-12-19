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
| macOS, Apple silicon (M1 og nyere) | `.dmg` med `aarch64` i navnet |
| macOS, Intel | `.dmg` med `x64` i navnet |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) eller `.rpm` (Fedora) |

**macOS.** Det kan hende versjonene ikke er notarisert av Apple ennå. Hvis macOS sier at appen ikke kan åpnes, høyreklikker du (eller Ctrl-klikker) på Beatra i Programmer, velger «Åpne» og bekrefter. Du kan også gå til «Systeminnstillinger → Personvern og sikkerhet» og klikke på «Åpne likevel». Dette trenger du bare å gjøre én gang.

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
- **Spillelister**, **Likte låter** og **Nylig spilt** ligger i **Bibliotek**. Spillelister lager du på beatra.app eller i Discord.
- **Kø**: bruk **Spill neste** eller **Legg til i kø** på hvilken som helst låt. **Bland** og **Gjenta** finner du i spillerlinjen.
- **Radio**: når køen er tom, fortsetter radioen med anbefalinger. Du kan også starte den fra en låt med **Start radio**. Den foretrekker låter der tempo og toneart glir naturlig videre fra forrige låt.
- **Sangtekst**: vises for låter som har det, tidssynkronisert der det finnes.
- **Spilles nå**: åpne visningen i hele vinduet fra spillerlinjen.
- **Minispiller**: et lite vindu for når du vil ha musikken ut av veien. Slå på **Hold minispilleren øverst** under **Innstillinger → Generelt** for å holde den over andre vinduer.
- **Medietastene** på tastaturet fungerer, og det samme gjør systemets egne avspillingskontroller (for eksempel Kontrollsenter på macOS eller mediepanelet i Windows).
- **Ikon i systemstatusfeltet / menylinjen**: når **Fortsett avspillingen når vinduet lukkes** er på, fortsetter musikken når du lukker vinduet, og Beatra blir liggende i systemstatusfeltet eller menylinjen. Bruk **Vis Beatra** eller **Avslutt Beatra** fra ikonet.
- **Varsler**: slå på **Vis et varsel når sangen bytter** hvis du vil ha et varsel for hver nye låt.
- **Åpne Beatra når du logger på** starter appen sammen med datamaskinen.

![En spilleliste i Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Lyd

Alt dette finner du under **Innstillinger → Lyd**.

- **Normaliser volumet** spiller alle låter med omtrent samme lydstyrke, så du slipper å justere volumet mellom sporene.
- **Krysstoning** glir over fra én låt til den neste, fra 0 til 12 sekunder. På 0 står det **Av (sømløs)**: låtene følger rett etter hverandre uten pause og uten overlapp.
- **Equalizer** har 10 bånd. Velg en **Forhåndsinnstilling** (**Flat**, **Bassforsterkning**, **Diskantforsterkning**, **Vokal**, **Elektronisk**, **Akustisk**) eller juster båndene selv, så bytter forhåndsinnstillingen til **Egendefinert**. Når du forsterker bånd, senker Beatra det samlede nivået automatisk slik at lyden ikke blir forvrengt.

**Tempo (BPM) og toneart.** Mens en låt spilles, måler Beatra tempo og toneart på datamaskinen din. Analysen bruker omtrent 30 sekunder lyd, med start etter de første 20 sekundene. Resultatet vises i Spilles nå-visningen (for eksempel «120 BPM · A-moll»). Bare disse tallene sendes til Beatra, aldri selve lyden, og de hjelper radioen og anbefalingene med å velge låter som passer sammen.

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

Det er ingen annonser og ingen analyse fra tredjeparter. Les hele [personvernerklæringen](https://beatra.app/privacy) og [vilkårene for bruk](https://beatra.app/terms).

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

Opprett en sak på [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Oppgi systemet ditt, Beatra-versjonen (vises under **Innstillinger → Om**) og hva du gjorde før problemet oppsto.

Sikkerhetsproblemer skal ikke meldes i offentlige saker. Rapporter dem privat slik det er beskrevet i [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
