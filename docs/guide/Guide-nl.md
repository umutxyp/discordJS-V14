# Gebruikershandleiding Beatra

Deze handleiding legt uit hoe je Beatra installeert, inlogt en de instellingen vindt waar je waarschijnlijk naar zoekt. Tekst in **vet** is precies wat je in de app ziet staan.

## Wat is Beatra

Beatra is de desktop-app voor je [Beatra](https://beatra.app)-bibliotheek. Je afspeellijsten, gelikete nummers, luistergeschiedenis en radio zijn dezelfde als op het web en in Discord.

Het belangrijkste verschil met de webspeler: nummers die je afspeelt, worden op je computer bewaard. Dat betekent een hogere kwaliteit, afspelen dat meteen begint, en nummers die je al eens hebt gehoord, blijven werken als je offline bent.

Beatra werkt op:

- Windows 10 en 11
- macOS 10.14.6 (Mojave) of nieuwer
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 of nieuwer (alles met WebKitGTK 4.1)

![Het startscherm van Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Installeren

Download Beatra via [beatra.app/desktop](https://beatra.app/desktop): de knop daar kiest het juiste bestand voor jouw computer. Kies je liever zelf een bestand, dan vind je ze allemaal op de [Releases-pagina](https://github.com/umutxyp/beatra-player/releases/latest):

| Systeem | Bestand |
|---|---|
| Windows | `.exe`-installatieprogramma (of `.msi` als je dat liever hebt) |
| macOS, Apple silicon (M1 en nieuwer) | `.dmg` met `arm64` in de naam |
| macOS, Intel | `.dmg` met `x64` in de naam |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) of `.rpm` (Fedora) |

**macOS.** Beatra is ondertekend en genotariseerd door Apple: open de `.dmg`, sleep Beatra naar de map Apps en start het zoals elke andere app.

**Windows.** Toont SmartScreen "Uw pc is beveiligd door Windows", klik dan op **Meer informatie** en daarna op **Toch uitvoeren**.

**Linux-AppImage.** Maak het bestand eerst uitvoerbaar:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Inloggen

1. Klik op **Doorgaan met Discord**. Je browser opent beatra.app.
2. Keur het inloggen daar goed.
3. Ga terug naar Beatra. De app merkt zelf dat je bent ingelogd.

Het inloggen gebeurt op beatra.app in je browser, dus je Discord-wachtwoord komt nooit bij de app terecht.

Sluit je het browsertabblad of klik je op de website op Annuleren, dan stopt Beatra met wachten en laat de app weten wat er is gebeurd. Hij blijft niet eindeloos wachten. Is het tabblad per ongeluk gesloten, gebruik dan **Browser opnieuw openen** in de app. Je kunt ook altijd op **Annuleren** in de app klikken.

Om uit te loggen open je **Instellingen → Account** en klik je op **Uitloggen**. Log je via de website uit op alle apparaten, dan wordt ook de desktop-app uitgelogd.

![Het welkomstscherm met de knop Doorgaan met Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Muziek afspelen

- **Zoeken** vindt nummers en artiesten. Je kunt ook een stemming typen, zoals "nachtrit in de regen".
- **Afspeellijsten**, **Gelikete nummers** en **Onlangs afgespeeld** staan in je **Bibliotheek**. Maak een afspeellijst met de **+** naast **Jouw afspeellijsten** in de zijbalk (of op beatra.app en in Discord; het zijn dezelfde afspeellijsten). In een afspeellijst kun je sorteren door op een kolomtitel te klikken, iets typen bij **Filteren**, meerdere nummers selecteren (Shift-klik of Ctrl/⌘-klik) en de nummers van je eigen afspeellijsten in een nieuwe volgorde slepen. Sleep nummers naar een afspeellijst in de zijbalk om ze eraan toe te voegen.
- **Wachtrij**: gebruik **Hierna afspelen** of **Toevoegen aan wachtrij** bij elk nummer. Open de wachtrij vanuit de spelerbalk: je ziet **Hierna in de wachtrij** (wat je hebt toegevoegd), **Hierna uit** de lijst die je hebt gestart, **Automatisch afspelen** en de **Geschiedenis** van deze sessie. Sleep nummers om de volgorde te veranderen. **Shuffle** en **Herhalen** zitten in de spelerbalk.
- **Afspelen vanuit**: de wachtrij en Speelt nu laten zien waar de muziek vandaan komt (een afspeellijst, een artiest, een mix of een zoekopdracht); klik erop om daar weer naartoe te gaan.
- **Radio**: als je wachtrij op is, gaat de radio verder met aanbevelingen. Je kunt hem ook vanuit een nummer starten met **Radio starten**. Hij kiest bij voorkeur nummers waarvan tempo en toonsoort soepel aansluiten op het vorige nummer.
- **Songtekst**: wordt getoond bij nummers die er een hebben, waar mogelijk meelopend met de muziek. Klik op een regel om naar dat punt in het nummer te springen. Loopt de tekst voor of achter, verschuif hem dan voor dat nummer met **Timing** (−0,5 s / +0,5 s, of de toetsen **[** en **]**).
- **Speelt nu**: open de weergave op volledig venster vanuit de spelerbalk.
- **Minispeler**: een klein venster als je de muziek uit de weg wilt hebben; hij toont ook de regel die op dat moment gezongen wordt. Zet **Minispeler altijd bovenop** aan in **Instellingen → Algemeen** om hem boven andere vensters te houden.
- **Slaaptimer**: met de maanknop in de spelerbalk stopt de muziek na 15 tot 90 minuten of aan het einde van het nummer, met een rustige fade-out.
- **Sneltoetsen**: druk op ⌘/ (macOS) of Ctrl+/ (Windows, Linux) om ze allemaal te zien. Met **Globale sneltoetsen** in **Instellingen → Algemeen** kun je afspelen, pauzeren en nummers overslaan terwijl een andere app op de voorgrond staat.
- **Artiesten volgen**: druk op **Volgen** op de pagina van een artiest. **Gevolgd** in de zijbalk toont ze met hun nieuwe albums, singles en ep's, op Home verschijnt **Nieuw van artiesten die je volgt**, en Beatra toont één melding zodra er iets nieuws uitkomt (zet dat uit in **Instellingen → Algemeen**: **Melding tonen als artiesten die je volgt iets nieuws uitbrengen**).
- **Links vanaf de website**: op beatra.app opent **Openen in Beatra Desktop** op de pagina van een nummer, artiest of afspeellijst die pagina in de app.
- De **mediatoetsen** op je toetsenbord werken, net als de afspeelbediening van je systeem (bijvoorbeeld het Bedieningspaneel op macOS of de media-overlay op Windows).
- **Pictogram in systeemvak / menubalk**: met **Blijven afspelen als het venster gesloten is** aan blijft de muziek spelen als je het venster sluit, en blijft Beatra in het systeemvak of de menubalk staan. Via het pictogram kies je **Beatra tonen** of **Beatra afsluiten**.
- **Meldingen**: zet **Melding tonen bij een nieuw nummer** aan als je bij elk nieuw nummer een melding wilt.
- **Beatra openen bij inloggen** start de app samen met je computer.

![Een afspeellijst in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Jouw overzicht

Open **Jouw overzicht** in de zijbalk en kies **Afgelopen 30 dagen** of **Afgelopen 12 maanden** om te zien wat je hebt geluisterd: geluisterde minuten, keren afgespeeld, verschillende nummers, je favoriete uur (in de tijdzone van je computer), je topartiesten en je topnummers. Klik op een artiest om diens pagina te openen, speel een nummer af of speel ze allemaal af met **Afspelen**. Beatra bewaart een jaar luistergeschiedenis, dus bij een nieuwer account beginnen de cijfers op de eerste dag ervan; dat staat ook op de pagina.

Onder **Samenvattingen** kun je een samenvatting maken: een verhaal over je laatste 90 dagen met een paar regels over je smaak, geschreven door AI, net als op beatra.app. **Openen** toont hem op de website en **Link kopiëren** kopieert het adres om te delen. Samenvattingen zijn openbare links: iedereen met de link kan ze zien. Met Premium kun je ze privé maken (**Privé maken**, of **Privé** voordat je er een maakt). **Verwijderen** haalt er een weg, en de link werkt dan niet meer. Hoeveel je er kunt maken, hangt af van je abonnement.

## Vrienden uitnodigen

In **Instellingen → Account → Vrienden uitnodigen** vind je je eigen uitnodigingslink (beatra.app/desktop?invite=…). Kies **Link kopiëren** en stuur hem naar een vriend. Als iemand na het openen van je link voor het eerst op zijn computer inlogt bij Beatra, telt die mee bij **Vrienden die meedoen**; **Luisteren nog** telt wie de app een week later nog gebruikt. Alleen deze aantallen worden getoond: je ziet niet wie er meedoet, en je krijgt geen beloning voor uitnodigen.

## Afspeellijsten importeren uit andere apps

Klik op **Afspeellijst importeren** (naast de **+** onder **Jouw afspeellijsten**, op de pagina **Afspeellijsten** of in **Zoeken**) en plak dan een link of kies een bestand:

- **YouTube en YouTube Music**: plak de link van de afspeellijst. Openbare en niet-vermelde afspeellijsten werken.
- **Spotify, Deezer en Apple Music**: plak de link van een afspeellijst of album (**Delen → Link kopiëren**). De afspeellijst moet openbaar zijn. Via een link toont Spotify alleen de eerste 100 nummers van een afspeellijst; gebruik voor een langere lijst een bestand (zie hieronder).
- **Spotify**: exporteer een afspeellijst als CSV met **Exportify**, of gebruik de bestanden `Playlist1.json` / `YourLibrary.json` uit je Spotify-accountgegevens. Beide links staan in het venster.
- **Apple Music en iTunes**: exporteer een afspeellijst (als tekst of XML) vanuit de Muziek-app op een computer en kies dat bestand.
- **Andere apps**: M3U/M3U8-bestanden en platte tekst met één "Artiest - Titel" per regel.

Beatra zoekt elk nummer op je computer op en laat je het resultaat zien. Controleer de nummers onder **Te controleren**, kies de juiste versie of haal het nummer weg, en sla daarna alles op als nieuwe afspeellijst, voeg het toe aan een van je eigen afspeellijsten of kies gewoon **Nu afspelen**. Er wordt niets opgeslagen totdat jij daarvoor kiest.

## Je eigen muziekbestanden

Open **Lokale bestanden** in de zijbalk en kies **Map toevoegen**, of ga naar **Instellingen → Lokale bestanden**. Beatra speelt MP3-, AAC/ALAC- (M4A), FLAC-, Ogg Vorbis-, WAV- en AIFF-bestanden af met dezelfde speler, equalizer en crossfade, en toont ze per nummer, album of artiest. Opus-bestanden kunnen nog niet worden afgespeeld.

Je bestanden blijven op je computer: hun namen, tags en hoezen worden nergens naartoe gestuurd. Je kunt ze niet aan Beatra-afspeellijsten toevoegen of liken, omdat die bij je account horen.

## Geluid

Dit alles staat in **Instellingen → Audio**.

- **Volume normaliseren** speelt elk nummer op een vergelijkbaar volume af, zodat je niet tussen nummers aan de volumeknop hoeft te zitten.
- **Crossfade** laat het ene nummer overvloeien in het volgende, van 0 tot 12 seconden. Bij 0 staat er **Uit (naadloos)**: nummers volgen elkaar op zonder pauze en zonder overlap.
- **Equalizer** heeft 10 banden. Kies een **Voorinstelling** (**Vlak**, **Meer bas**, **Meer hoge tonen**, **Zang**, **Elektronisch**, **Akoestisch**) of verschuif de banden zelf; de voorinstelling wordt dan **Aangepast**. Als je banden versterkt, verlaagt Beatra automatisch het totale niveau zodat het geluid niet vervormt. Hij staat standaard aan (vlak, dus het geluid blijft zoals het is), en de knop **Equalizer** in de spelerbalk opent dezelfde schakelaar, voorinstellingen en banden meteen daar, zonder dat je naar Instellingen hoeft.

**Tempo (BPM) en toonsoort.** Terwijl een nummer speelt, meet Beatra het tempo en de toonsoort op je eigen computer. Daarvoor wordt ongeveer 30 seconden audio geanalyseerd, vanaf na de eerste 20 seconden. Het resultaat zie je in de weergave Speelt nu (bijvoorbeeld "120 BPM · A mineur"). Alleen deze getallen gaan naar Beatra, nooit audio, en ze helpen de radio en aanbevelingen om nummers te kiezen die bij elkaar passen.

Ook in **Instellingen → Audio**: met **Uitvoerapparaat** kies je waar het geluid naartoe gaat (luidsprekers, koptelefoon, een audio-interface). Wordt dat apparaat losgekoppeld, dan speelt Beatra af via de standaard van het systeem en schakelt terug zodra het weer verbonden is.

## Uiterlijk

In **Instellingen → Weergave**:

- **Thema**: **Donker**, **Licht** of **Systeem** (volgt je computer; dit is de standaard).
- **Accentkleur**: acht kleuren, of **Uit de hoes**, dat de kleur overneemt van de hoes van het nummer dat speelt.
- **Compacte lijsten**: lagere rijen, zodat er meer nummers op het scherm passen.
- **Hoesbeweging**: hoe de grote hoes beweegt in de weergave Speelt nu: **Stil**, **Puls** of **Gloed** (beide volgen de beat van de muziek) of **Plaat** (de hoes draait als een plaat zolang er muziek speelt). Met de sterretjesknop naast de hoes wissel je ertussen.

## Integraties

In **Instellingen → Integraties**:

- **ListenBrainz**: plak je gebruikerstoken van listenbrainz.org om bij te houden wat je luistert. Het token wordt alleen bewaard in de beveiligde opslag voor inloggegevens van je systeem. Je kunt **Mijn geluisterde nummers versturen** altijd uitzetten of de koppeling verbreken.
- **Last.fm** (als het wordt aangeboden): druk op **Verbinden**, geef Beatra in je browser toestemming op last.fm, en Beatra scrobbelt wat je luistert (nummers langer dan 30 seconden, zodra je de helft of vier minuten hebt gehoord). Er wordt nooit naar je Last.fm-wachtwoord gevraagd; de server van Beatra bewaart alleen je gebruikersnaam en een versleutelde sessiesleutel. Je kunt **Mijn geluisterde nummers scrobbelen** altijd uitzetten of de koppeling verbreken.
- **Bestand ‘Speelt nu’**: voor OBS en andere streamingapps. Kies een map en Beatra houdt daar `now-playing.txt` (in een opmaak die je zelf instelt, zoals `{artist} - {title}`), `now-playing.json` en de hoes up-to-date.
- **Discord**: **Tonen op Discord** in **Instellingen → Algemeen** toont het nummer op je Discord-profiel, met een knop waarmee anderen ook op Beatra kunnen meeluisteren. Bij je eigen muziekbestanden staat daar alleen dat je naar je eigen muziek luistert, zonder bestandsnamen, tenzij je **Ook mijn eigen bestanden tonen** er direct onder aanzet. Staat de muziek op pauze, dan staat het nummer er als gepauzeerd.

## Offline cache

Nummers die je afspeelt, worden op je computer bewaard zodat ze meteen starten en offline spelen. In **Instellingen → Opslag → Offline cache** kies je hoeveel ruimte dat mag innemen: 1, 2, 5, 10, 20 of 50 GB (de grootste formaten hangen af van je abonnement). Is de limiet bereikt, dan worden de nummers die je het langst geleden hebt afgespeeld als eerste verwijderd. Welke grootte je ook kiest, Beatra laat altijd minstens 2 GB vrij op de schijf.

Zonder internetverbinding opent Beatra gewoon, nog steeds ingelogd, en staat bovenaan **Je bent offline**. Nummers die je eerder hebt afgespeeld en je eigen bestanden spelen; nummers die niet zijn opgeslagen, worden overgeslagen. Je bibliotheek, afspeellijsten en de pagina's die je hebt bezocht, zie je zoals je ze het laatst zag, en zoeken gebeurt daarin en in je eigen bestanden. Wat je offline afspeelt, wordt bewaard met het tijdstip waarop je het afspeelde en toegevoegd aan je geschiedenis en aan Last.fm of ListenBrainz zodra de verbinding terug is (tot een week). Voor nummers liken en afspeellijsten wijzigen heb je verbinding nodig.

Hetzelfde onderdeel laat zien hoeveel ruimte in gebruik is en hoeveel nummers er bewaard zijn. **Cache wissen** verwijdert alle bewaarde nummers in één keer. Verder verandert er niets; nummers worden gewoon opnieuw gedownload als je ze weer afspeelt.

## Updates

**Automatisch bijwerken** staat standaard aan. Nieuwe versies worden op de achtergrond gedownload, vóór installatie gecontroleerd aan de hand van de handtekening van het project, en gebruikt zodra Beatra de volgende keer start. Is een update klaar, dan kun je op **Opnieuw starten** klikken om hem meteen te gebruiken, of op **Later**.

- Uitzetten doe je in **Instellingen → Updates** door **Automatisch bijwerken** uit te zetten.
- Staat **Automatisch bijwerken** uit, dan laat Beatra toch weten wanneer er een nieuwe versie is: **Nu bijwerken** haalt hem op, **Later** verbergt de melding tot de volgende versie.
- Heb je Beatra via Flatpak, Scoop of het pakket van je Linux-distributie geïnstalleerd, dan komen de updates daarvandaan; dat staat ook bij **Instellingen → Updates**.
- **Controleren op updates** controleert meteen.
- Mislukt een update, dan toont Beatra **Opnieuw proberen** en een link naar de **Downloadpagina**, waar je de nieuwste versie zelf kunt downloaden.

## Mededelingen

Bij een storing of belangrijk nieuws toont Beatra een korte mededeling bovenaan het venster. Soms komt er ook een systeemmelding. Als je de mededeling gelezen hebt, kun je hem sluiten.

## Taal

Beatra start in de taal van je computer als dat een van de 30 ondersteunde talen is, en anders in het Engels. Wijzigen doe je in **Instellingen → Algemeen → Taal**. **Systeem** betekent "volg de taal van de computer".

## Privacy in het kort

Wat je computer verlaat:

- Het inloggen, dat via beatra.app loopt.
- Je acties in de bibliotheek en wat je afspeelt (likes, wijzigingen in afspeellijsten, luistergeschiedenis), net als bij de webspeler.
- De tempo- en toonsoortgetallen van nummers die je afspeelt.
- Als je **Jouw overzicht** opent: het verschil tussen je tijdzone en UTC, zodat je favoriete uur in je eigen tijd staat.
- Eén keer per minuut: een anonieme installatie-ID (een willekeurige waarde, niet gekoppeld aan je account), de app-versie en je type besturingssysteem (Windows, macOS of Linux). Dit dient alleen om installaties te tellen en te zien hoeveel apps online zijn.
- Controles op updates bij GitHub.
- Controles op mededelingen, met app-versie, besturingssysteem en taal, zodat de juiste mededeling wordt getoond.

- Alleen als je het aanzet: de nummers die je beluistert, naar ListenBrainz.
- Als je artiesten volgt: welke, naar beatra.app, om hun nieuwe releases te tonen.
- Alleen als je Last.fm koppelt: de nummers die je beluistert, via beatra.app naar Last.fm.
- Als je een afspeellijst importeert: de titels en artiesten van de nummers, naar YouTube, om de nummers te vinden. Importeer je via een link van Spotify, Deezer of Apple Music, dan leest de app de lijst rechtstreeks bij die dienst, zonder account.

Je eigen muziekbestanden verlaten je computer nooit. Er zijn geen analysediensten van derden. Met een gratis account hoor je soms een korte gesproken mededeling tussen nummers; met Premium nooit. Lees het volledige [privacybeleid](https://beatra.app/privacy) en de [gebruiksvoorwaarden](https://beatra.app/terms).

## Premium

Premium koop je op de website, niet in de app. **Instellingen → Account → Premium nemen** opent beatra.app. Je abonnement staat in **Instellingen → Account** naast je naam.

## Problemen oplossen en veelgestelde vragen

### Een nummer speelt niet af of stopt halverwege

Probeer een ander nummer en controleer je verbinding. Nummers komen van een externe bron, dus een bepaald nummer kan onbeschikbaar worden. Gebeurt het steeds bij hetzelfde nummer, meld het dan (zie hieronder).

### Een zoekopdracht vindt niets

Beatra zoekt op YouTube zonder in te loggen, en bij sommige woorden vraagt YouTube om een leeftijdscheck voordat het resultaten toont. Als dat de reden kan zijn, zegt Beatra dat. Probeer andere woorden, of plak de YouTube-link van het nummer in het zoekvak om het af te spelen.

### "Inloggen is niet gelukt"

Probeer het opnieuw. Controleer of er een standaardbrowser is ingesteld en of die opent als je op **Doorgaan met Discord** klikt. Is het tabblad gesloten, gebruik dan **Browser opnieuw openen**.

### De app start niet op Linux

Beatra heeft WebKitGTK 4.1 nodig, dat in Ubuntu 22.04, Debian 12, Fedora 36 en nieuwer zit. Opent de app wel maar spelen nummers niet af, installeer dan de GStreamer-plug-ins, bijvoorbeeld op Ubuntu of Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Waar worden mijn gegevens bewaard?

Instellingen en de nummercache staan in de app-gegevensmappen van je systeem, onder de naam `app.beatra.desktop`:

| Systeem | Instellingen | Nummercache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` en `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Je inloggegevens staan in de beveiligde opslag van je systeem: de sleutelhanger op macOS, Referentiebeheer op Windows en de Secret Service (GNOME Keyring of KWallet) op Linux.

### Hoe verwijder ik alles?

1. **Instellingen → Account → Uitloggen**.
2. **Instellingen → Opslag → Cache wissen**.
3. Verwijder Beatra op de gebruikelijke manier voor je systeem.
4. Verwijder de hierboven genoemde mappen `app.beatra.desktop`.

### Hoe meld ik een bug?

Gebruik **Instellingen → Probleemoplossing → Een probleem melden**: dat opent een GitHub-issue waarin je systeem en de Beatra-versie al zijn ingevuld. Of maak zelf een issue aan op [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Vermeld je systeem, de Beatra-versie (te zien in **Instellingen → Over**) en wat je deed voordat het probleem optrad.

Beveiligingsproblemen horen niet in openbare issues. Meld ze privé zoals beschreven in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
