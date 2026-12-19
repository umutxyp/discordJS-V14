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

Download het bestand voor jouw systeem van de [Releases-pagina](https://github.com/umutxyp/beatra-player/releases/latest).

| Systeem | Bestand |
|---|---|
| Windows | `.exe`-installatieprogramma (of `.msi` als je dat liever hebt) |
| macOS, Apple silicon (M1 en nieuwer) | `.dmg` met `aarch64` in de naam |
| macOS, Intel | `.dmg` met `x64` in de naam |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) of `.rpm` (Fedora) |

**macOS.** De builds zijn mogelijk nog niet door Apple genotariseerd. Zegt macOS dat de app niet geopend kan worden, klik dan met de rechtermuisknop (of Control-klik) op Beatra in de map Apps, kies **Open** en bevestig. Je kunt ook naar **Systeeminstellingen → Privacy en beveiliging** gaan en op **Open toch** klikken. Dit hoef je maar één keer te doen.

**Windows.** Toont SmartScreen "Uw pc is beveiligd door Windows", klik dan op **Meer informatie** en daarna op **Toch uitvoeren**.

**Linux-AppImage.** Maak het bestand eerst uitvoerbaar:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Afspeellijsten**, **Gelikete nummers** en **Onlangs afgespeeld** staan in je **Bibliotheek**. Afspeellijsten maak je op beatra.app of in Discord.
- **Wachtrij**: gebruik **Hierna afspelen** of **Toevoegen aan wachtrij** bij elk nummer. **Shuffle** en **Herhalen** zitten in de spelerbalk.
- **Radio**: als je wachtrij op is, gaat de radio verder met aanbevelingen. Je kunt hem ook vanuit een nummer starten met **Radio starten**. Hij kiest bij voorkeur nummers waarvan tempo en toonsoort soepel aansluiten op het vorige nummer.
- **Songtekst**: wordt getoond bij nummers die er een hebben, waar mogelijk meelopend met de muziek.
- **Speelt nu**: open de weergave op volledig venster vanuit de spelerbalk.
- **Minispeler**: een klein venster als je de muziek uit de weg wilt hebben. Zet **Minispeler altijd bovenop** aan in **Instellingen → Algemeen** om hem boven andere vensters te houden.
- De **mediatoetsen** op je toetsenbord werken, net als de afspeelbediening van je systeem (bijvoorbeeld het Bedieningspaneel op macOS of de media-overlay op Windows).
- **Pictogram in systeemvak / menubalk**: met **Blijven afspelen als het venster gesloten is** aan blijft de muziek spelen als je het venster sluit, en blijft Beatra in het systeemvak of de menubalk staan. Via het pictogram kies je **Beatra tonen** of **Beatra afsluiten**.
- **Meldingen**: zet **Melding tonen bij een nieuw nummer** aan als je bij elk nieuw nummer een melding wilt.
- **Beatra openen bij inloggen** start de app samen met je computer.

![Een afspeellijst in Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Geluid

Dit alles staat in **Instellingen → Audio**.

- **Volume normaliseren** speelt elk nummer op een vergelijkbaar volume af, zodat je niet tussen nummers aan de volumeknop hoeft te zitten.
- **Crossfade** laat het ene nummer overvloeien in het volgende, van 0 tot 12 seconden. Bij 0 staat er **Uit (naadloos)**: nummers volgen elkaar op zonder pauze en zonder overlap.
- **Equalizer** heeft 10 banden. Kies een **Voorinstelling** (**Vlak**, **Meer bas**, **Meer hoge tonen**, **Zang**, **Elektronisch**, **Akoestisch**) of verschuif de banden zelf; de voorinstelling wordt dan **Aangepast**. Als je banden versterkt, verlaagt Beatra automatisch het totale niveau zodat het geluid niet vervormt.

**Tempo (BPM) en toonsoort.** Terwijl een nummer speelt, meet Beatra het tempo en de toonsoort op je eigen computer. Daarvoor wordt ongeveer 30 seconden audio geanalyseerd, vanaf na de eerste 20 seconden. Het resultaat zie je in de weergave Speelt nu (bijvoorbeeld "120 BPM · A mineur"). Alleen deze getallen gaan naar Beatra, nooit audio, en ze helpen de radio en aanbevelingen om nummers te kiezen die bij elkaar passen.

## Offline cache

Nummers die je afspeelt, worden op je computer bewaard zodat ze meteen starten en offline spelen. In **Instellingen → Opslag → Offline cache** kies je hoeveel ruimte dat mag innemen: 1, 2, 5 of 10 GB. Is de limiet bereikt, dan worden de nummers die je het langst geleden hebt afgespeeld als eerste verwijderd.

Hetzelfde onderdeel laat zien hoeveel ruimte in gebruik is en hoeveel nummers er bewaard zijn. **Cache wissen** verwijdert alle bewaarde nummers in één keer. Verder verandert er niets; nummers worden gewoon opnieuw gedownload als je ze weer afspeelt.

## Updates

**Automatisch bijwerken** staat standaard aan. Nieuwe versies worden op de achtergrond gedownload, vóór installatie gecontroleerd aan de hand van de handtekening van het project, en gebruikt zodra Beatra de volgende keer start. Is een update klaar, dan kun je op **Opnieuw starten** klikken om hem meteen te gebruiken, of op **Later**.

- Uitzetten doe je in **Instellingen → Updates** door **Automatisch bijwerken** uit te zetten.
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
- Eén keer per minuut: een anonieme installatie-ID (een willekeurige waarde, niet gekoppeld aan je account), de app-versie en je type besturingssysteem (Windows, macOS of Linux). Dit dient alleen om installaties te tellen en te zien hoeveel apps online zijn.
- Controles op updates bij GitHub.
- Controles op mededelingen, met app-versie, besturingssysteem en taal, zodat de juiste mededeling wordt getoond.

Er zijn geen advertenties en geen analysediensten van derden. Lees het volledige [privacybeleid](https://beatra.app/privacy) en de [gebruiksvoorwaarden](https://beatra.app/terms).

## Premium

Premium koop je op de website, niet in de app. **Instellingen → Account → Premium nemen** opent beatra.app. Je abonnement staat in **Instellingen → Account** naast je naam.

## Problemen oplossen en veelgestelde vragen

### Een nummer speelt niet af of stopt halverwege

Probeer een ander nummer en controleer je verbinding. Nummers komen van een externe bron, dus een bepaald nummer kan onbeschikbaar worden. Gebeurt het steeds bij hetzelfde nummer, meld het dan (zie hieronder).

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

Maak een issue aan op [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Vermeld je systeem, de Beatra-versie (te zien in **Instellingen → Over**) en wat je deed voordat het probleem optrad.

Beveiligingsproblemen horen niet in openbare issues. Meld ze privé zoals beschreven in [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
