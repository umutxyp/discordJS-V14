# Beatran käyttöopas

Tässä oppaassa käydään läpi Beatran asentaminen, kirjautuminen ja ne asetukset, joita todennäköisimmin etsit. **Lihavoidut** tekstit ovat täsmälleen samoja sanoja, jotka näet sovelluksessa.

## Mikä Beatra on

Beatra on työpöytäsovellus [Beatra](https://beatra.app)-kirjastollesi. Soittolistasi, tykätyt kappaleesi, kuunteluhistoriasi ja radiosi ovat samat, joita käytät verkossa ja Discordissa.

Suurin ero verkkosoittimeen: kuuntelemasi kappaleet tallennetaan tietokoneelle. Siksi äänenlaatu on parempi, toisto alkaa heti, ja aiemmin kuunnellut kappaleet soivat myös ilman verkkoyhteyttä.

Beatra toimii näillä:

- Windows 10 ja 11
- macOS 10.14.6 (Mojave) tai uudempi
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 tai uudempi (mikä tahansa, jossa on WebKitGTK 4.1)

![Beatran aloitusnäkymä](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Asentaminen

Lataa järjestelmääsi sopiva tiedosto [Releases-sivulta](https://github.com/umutxyp/beatra-player/releases/latest).

| Järjestelmä | Tiedosto |
|---|---|
| Windows | `.exe`-asennusohjelma (tai halutessasi `.msi`) |
| macOS, Apple silicon (M1 ja uudemmat) | `.dmg`, jonka nimessä on `aarch64` |
| macOS, Intel | `.dmg`, jonka nimessä on `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) tai `.rpm` (Fedora) |

**macOS.** Apple ei ehkä ole vielä notarisoinut versioita. Jos macOS ilmoittaa, ettei sovellusta voi avata, napsauta Beatraa Ohjelmat-kansiossa hiiren oikealla painikkeella (tai ctrl-osoita), valitse ”Avaa” ja vahvista. Vaihtoehtoisesti avaa ”Järjestelmäasetukset → Tietosuoja ja turvallisuus” ja valitse ”Avaa silti”. Tämä tarvitsee tehdä vain kerran.

**Windows.** Jos SmartScreen varoittaa, että Windows suojasi tietokonettasi, valitse ”Lisätietoja” ja sitten ”Suorita silti”.

**Linux AppImage.** Tee tiedostosta suoritettava ennen käynnistystä:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## Kirjautuminen

1. Valitse **Jatka Discordilla**. Selain avautuu osoitteeseen beatra.app.
2. Hyväksy kirjautuminen siellä.
3. Palaa Beatraan. Sovellus huomaa kirjautumisen itse.

Kirjautuminen tapahtuu beatra.appissa selaimessa, joten Discord-salasanasi ei koskaan päädy sovellukseen.

Jos suljet selaimen välilehden tai painat sivustolla Peruuta, Beatra lakkaa odottamasta ja kertoo, mitä tapahtui. Sovellus ei jää odottamaan loputtomiin. Jos välilehti sulkeutui vahingossa, valitse sovelluksessa **Avaa selain uudelleen**. Voit myös painaa sovelluksessa **Peruuta** milloin tahansa.

Kirjaudu ulos avaamalla **Asetukset → Tili** ja valitsemalla **Kirjaudu ulos**. Jos kirjaudut sivustolla ulos kaikilta laitteilta, myös työpöytäsovellus kirjautuu ulos.

![Tervetulonäkymä ja Jatka Discordilla -painike](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Musiikin kuuntelu

- **Haku** löytää kappaleita ja artisteja. Voit kirjoittaa myös tunnelman, esimerkiksi ”sateinen yöajelu”.
- **Soittolistat**, **Tykätyt kappaleet** ja **Viimeksi soitetut** löytyvät **Kirjasto**-osiosta. Soittolistat luodaan beatra.appissa tai Discordissa.
- **Jono**: valitse mistä tahansa kappaleesta **Soita seuraavaksi** tai **Lisää jonoon**. **Sekoita** ja **Jatkuva toisto** ovat soitinpalkissa.
- **Radio**: kun jono loppuu, radio jatkaa suosituksilla. Voit käynnistää sen myös kappaleesta valitsemalla **Käynnistä radio**. Se suosii kappaleita, joiden tempo ja sävellaji jatkavat sujuvasti edellisestä.
- **Sanoitukset**: näkyvät kappaleissa, joille ne löytyvät, ja ovat ajastettuja silloin kun mahdollista.
- **Nyt soi**: avaa koko ikkunan näkymä soitinpalkista.
- **Minisoitin**: pieni ikkuna silloin, kun haluat musiikin pois tieltä. Ota **Asetukset → Yleiset** -kohdasta käyttöön **Pidä minisoitin muiden ikkunoiden päällä**, niin se pysyy muiden ikkunoiden yläpuolella.
- **Näppäimistön mediapainikkeet** toimivat, samoin järjestelmän omat toistosäätimet (esimerkiksi Ohjauskeskus macOS:ssä tai Windowsin mediapaneeli).
- **Ilmaisinalueen / valikkorivin kuvake**: kun **Jatka toistoa, kun ikkuna suljetaan** on päällä, musiikki jatkuu ikkunan sulkemisen jälkeen ja Beatra jää ilmaisinalueelle tai valikkoriville. Kuvakkeesta voit valita **Näytä Beatra** tai **Lopeta Beatra**.
- **Ilmoitukset**: ota käyttöön **Näytä ilmoitus, kun kappale vaihtuu**, jos haluat ilmoituksen jokaisesta uudesta kappaleesta.
- **Avaa Beatra sisäänkirjautumisen yhteydessä** käynnistää sovelluksen tietokoneen mukana.

![Soittolista Beatrassa](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Ääni

Kaikki nämä löytyvät kohdasta **Asetukset → Ääni**.

- **Tasoita äänenvoimakkuus** soittaa kaikki kappaleet suunnilleen samalla äänenvoimakkuudella, joten voimakkuutta ei tarvitse säätää kappaleiden välillä.
- **Ristihäivytys** liukuu kappaleesta seuraavaan 0–12 sekunnissa. Arvolla 0 näkyy **Pois (tauoton toisto)**: kappaleet seuraavat toisiaan ilman taukoa ja ilman päällekkäisyyttä.
- **Taajuuskorjain** on 10-kaistainen. Valitse **Esiasetus** (**Tasainen**, **Bassokorostus**, **Diskanttikorostus**, **Laulu**, **Elektroninen**, **Akustinen**) tai säädä kaistoja itse, jolloin esiasetukseksi vaihtuu **Mukautettu**. Kun korostat kaistoja, Beatra laskee kokonaistasoa automaattisesti, jottei ääni särjy.

**Tempo (BPM) ja sävellaji.** Kappaleen soidessa Beatra mittaa sen tempon ja sävellajin omalla tietokoneellasi. Analyysiin käytetään noin 30 sekuntia ääntä ensimmäisten 20 sekunnin jälkeen. Tulos näkyy Nyt soi -näkymässä (esimerkiksi ”120 BPM · A-molli”). Beatraan lähetetään vain nämä luvut, ei koskaan ääntä, ja ne auttavat radiota ja suosituksia valitsemaan yhteen sopivia kappaleita.

## Offline-välimuisti

Kuuntelemasi kappaleet tallennetaan tietokoneelle, jotta ne alkavat heti ja soivat ilman yhteyttä. Kohdassa **Asetukset → Tallennustila → Offline-välimuisti** valitset, kuinka paljon tilaa niille saa käyttää: 1, 2, 5 tai 10 Gt. Kun raja täyttyy, kauimmin sitten kuunnellut kappaleet poistetaan ensin.

Samassa kohdassa näkyy, paljonko tilaa on käytössä ja montako kappaletta on tallennettu. **Tyhjennä välimuisti** poistaa kaikki tallennetut kappaleet kerralla. Mihinkään muuhun se ei vaikuta; kappaleet ladataan uudelleen, kun seuraavan kerran kuuntelet niitä.

## Päivitykset

**Päivitä automaattisesti** on oletuksena päällä. Uudet versiot ladataan taustalla, niiden aitous tarkistetaan projektin allekirjoitusta vasten ennen asennusta, ja ne otetaan käyttöön, kun Beatra seuraavan kerran käynnistyy. Kun päivitys on valmis, voit ottaa sen heti käyttöön valitsemalla **Käynnistä uudelleen** tai valita **Myöhemmin**.

- Voit poistaa tämän käytöstä kohdassa **Asetukset → Päivitykset** kytkemällä pois **Päivitä automaattisesti**.
- **Tarkista päivitykset** tarkistaa heti.
- Jos päivitys epäonnistuu, Beatra näyttää **Yritä uudelleen** -painikkeen ja linkin **Lataussivu**, josta voit hakea uusimman version käsin.

## Tiedotteet

Jos palvelussa on häiriö tai tärkeitä uutisia, Beatra näyttää lyhyen tiedotteen ikkunan yläreunassa. Joskus se lähettää myös järjestelmäilmoituksen. Voit sulkea tiedotteen luettuasi sen.

## Kieli

Beatra käynnistyy tietokoneesi kielellä, jos se on yksi tuetuista 30 kielestä, muuten englanniksi. Voit vaihtaa kielen kohdassa **Asetukset → Yleiset → Kieli**. **Järjestelmä** tarkoittaa, että sovellus seuraa tietokoneen kieltä.

## Tietosuoja lyhyesti

Tietokoneeltasi lähtee:

- Kirjautuminen, joka kulkee beatra.appin kautta.
- Kirjastossa tekemäsi toiminnot ja kuuntelukerrat (tykkäykset, soittolistojen muutokset, kuunteluhistoria), samoin kuin verkkosoittimessa.
- Kuuntelemiesi kappaleiden tempo- ja sävellajiluvut.
- Kerran minuutissa: nimetön asennustunniste (satunnainen arvo, jota ei ole liitetty tiliisi), sovelluksen versio ja käyttöjärjestelmän tyyppi (Windows, macOS tai Linux). Niitä käytetään vain asennusten ja kerrallaan verkossa olevien sovellusten laskemiseen.
- Päivitysten tarkistukset GitHubista.
- Tiedotteiden tarkistukset, joissa mukana ovat sovelluksen versio, käyttöjärjestelmä ja kieli, jotta näytetään oikea tiedote.

Mainoksia ei ole, eikä kolmansien osapuolten analytiikkaa käytetä. Lue koko [tietosuojakäytäntö](https://beatra.app/privacy) ja [käyttöehdot](https://beatra.app/terms).

## Premium

Premium ostetaan sivustolta, ei sovelluksesta. **Asetukset → Tili → Hanki Premium** avaa beatra.appin. Tilauksesi näkyy kohdassa **Asetukset → Tili** nimesi vieressä.

## Vianmääritys ja usein kysyttyä

### Kappale ei soi tai pysähtyy kesken

Kokeile toista kappaletta ja tarkista yhteys. Kappaleet tulevat kolmannen osapuolen lähteestä, joten yksittäinen kappale voi muuttua saavuttamattomaksi. Jos sama kappale tökkii toistuvasti, ilmoita siitä (katso alta).

### ”Kirjautuminen ei onnistunut”

Yritä uudelleen. Varmista, että oletusselain on asetettu ja että se avautuu, kun valitset **Jatka Discordilla**. Jos välilehti suljettiin, valitse **Avaa selain uudelleen**.

### Sovellus ei käynnisty Linuxissa

Beatra tarvitsee WebKitGTK 4.1:n, joka sisältyy Ubuntu 22.04:ään, Debian 12:een, Fedora 36:een ja uudempiin. Jos sovellus aukeaa mutta kappaleet eivät soi, asenna GStreamer-liitännäiset, esimerkiksi Ubuntussa tai Debianissa:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Mihin tietoni tallennetaan?

Asetukset ja kappalevälimuisti säilytetään järjestelmän sovellusdatakansioissa nimellä `app.beatra.desktop`:

| Järjestelmä | Asetukset | Kappalevälimuisti |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` ja `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Kirjautumistietosi säilytetään järjestelmän suojatussa tunnistetietojen säilössä: macOS:ssä Avainnipussa, Windowsissa Tunnistetietojen hallinnassa ja Linuxissa Secret Servicessä (GNOME Keyring tai KWallet).

### Miten poistan kaiken?

1. **Asetukset → Tili → Kirjaudu ulos**.
2. **Asetukset → Tallennustila → Tyhjennä välimuisti**.
3. Poista Beatran asennus järjestelmäsi tavalliseen tapaan.
4. Poista yllä olevassa taulukossa luetellut `app.beatra.desktop`-kansiot.

### Miten ilmoitan viasta?

Avaa uusi issue [GitHub Issuesissa](https://github.com/umutxyp/beatra-player/issues). Kerro järjestelmäsi, Beatran versio (näkyy kohdassa **Asetukset → Tietoja**) ja mitä teit ennen ongelman ilmenemistä.

Tietoturvaongelmia ei pidä ilmoittaa julkisissa issueissa. Ilmoita niistä yksityisesti [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md)-tiedoston ohjeiden mukaan.
