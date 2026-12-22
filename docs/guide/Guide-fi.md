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

Lataa Beatra osoitteesta [beatra.app/desktop](https://beatra.app/desktop): sivun painike valitsee tietokoneellesi sopivan tiedoston puolestasi. Jos haluat valita tiedoston itse, löydät ne kaikki [Releases-sivulta](https://github.com/umutxyp/beatra-player/releases/latest):

| Järjestelmä | Tiedosto |
|---|---|
| Windows | `.exe`-asennusohjelma (tai halutessasi `.msi`) |
| macOS, Apple silicon (M1 ja uudemmat) | `.dmg`, jonka nimessä on `arm64` |
| macOS, Intel | `.dmg`, jonka nimessä on `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) tai `.rpm` (Fedora) |

**macOS.** Beatra on Applen allekirjoittama ja notarisoima: avaa `.dmg`-tiedosto, vedä Beatra Ohjelmat-kansioon ja käynnistä se kuten mikä tahansa muu sovellus.

**Windows.** Jos SmartScreen varoittaa, että Windows suojasi tietokonettasi, valitse ”Lisätietoja” ja sitten ”Suorita silti”.

**Linux AppImage.** Tee tiedostosta suoritettava ennen käynnistystä:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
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
- **Soittolistat**, **Tykätyt kappaleet** ja **Viimeksi soitetut** löytyvät **Kirjasto**-osiosta. Luo soittolista sivupalkin **Soittolistasi**-otsikon vieressä olevalla **+**-painikkeella (tai beatra.appissa ja Discordissa; soittolistat ovat samat kaikkialla). Soittolistassa voit lajitella napsauttamalla sarakkeen otsikkoa, kirjoittaa **Suodata**-kenttään, valita useita kappaleita (vaihto- tai Ctrl/⌘-napsautuksella) ja vetää omien soittolistojesi kappaleet uuteen järjestykseen. Lisää kappaleita soittolistaan vetämällä ne sivupalkissa olevan soittolistan päälle.
- **Jono**: valitse mistä tahansa kappaleesta **Soita seuraavaksi** tai **Lisää jonoon**. Avaa jono soitinpalkista: siinä näkyvät **Seuraavana jonossa** (itse lisäämäsi kappaleet), **Seuraavana kohteesta** eli aloittamasi lista, **Automaattinen toisto** ja tämän istunnon **Historia**. Voit muuttaa järjestystä vetämällä kappaleita. **Sekoita** ja **Jatkuva toisto** ovat soitinpalkissa.
- **Toistetaan kohteesta**: jono ja Nyt soi -näkymä kertovat, mistä musiikki on peräisin (soittolista, artisti, mix tai haku); napsauta sitä palataksesi sinne.
- **Radio**: kun jono loppuu, radio jatkaa suosituksilla. Voit käynnistää sen myös kappaleesta valitsemalla **Käynnistä radio**. Se suosii kappaleita, joiden tempo ja sävellaji jatkavat sujuvasti edellisestä.
- **Sanoitukset**: näkyvät kappaleissa, joille ne löytyvät, ja ovat ajastettuja silloin kun mahdollista. Napsauta riviä, niin kappale siirtyy siihen kohtaan. Jos sanat ovat edellä tai jäljessä, voit siirtää niitä kyseisessä kappaleessa **Ajoitus**-säätimellä (−0,5 s / +0,5 s tai näppäimet **[** ja **]**).
- **Nyt soi**: avaa koko ikkunan näkymä soitinpalkista.
- **Minisoitin**: pieni ikkuna silloin, kun haluat musiikin pois tieltä; se näyttää myös parhaillaan laulettavan rivin. Ota **Asetukset → Yleiset** -kohdasta käyttöön **Pidä minisoitin muiden ikkunoiden päällä**, niin se pysyy muiden ikkunoiden yläpuolella.
- **Uniajastin**: soitinpalkin kuupainikkeella musiikki pysähtyy 15–90 minuutin kuluttua tai kappaleen lopussa, ja ääni hiljenee pehmeästi.
- **Pikanäppäimet**: paina ⌘/ (macOS) tai Ctrl+/ (Windows, Linux), niin näet ne kaikki. **Asetukset → Yleiset** -kohdan **Yleiset pikanäppäimet** -asetuksella voit toistaa, keskeyttää ja ohittaa kappaleita, vaikka toinen sovellus olisi edessä.
- **Artistien seuraaminen**: paina artistin sivulla **Seuraa**. Sivupalkin **Seuratut** näyttää seuraamasi artistit ja heidän uudet albuminsa, singlensä ja EP:nsä, etusivulle ilmestyy **Uutta seuraamiltasi artisteilta**, ja Beatra näyttää yhden ilmoituksen, kun jotain uutta julkaistaan (voit poistaa sen käytöstä kohdassa **Asetukset → Yleiset**: **Näytä ilmoitus, kun seuraamasi artistit julkaisevat jotain uutta**).
- **Linkit verkkosivustolta**: beatra.appin kappale-, artisti- tai soittolistasivulla **Avaa Beatra Desktopissa** avaa kyseisen sivun sovelluksessa.
- **Näppäimistön mediapainikkeet** toimivat, samoin järjestelmän omat toistosäätimet (esimerkiksi Ohjauskeskus macOS:ssä tai Windowsin mediapaneeli).
- **Ilmaisinalueen / valikkorivin kuvake**: kun **Jatka toistoa, kun ikkuna suljetaan** on päällä, musiikki jatkuu ikkunan sulkemisen jälkeen ja Beatra jää ilmaisinalueelle tai valikkoriville. Kuvakkeesta voit valita **Näytä Beatra** tai **Lopeta Beatra**.
- **Ilmoitukset**: ota käyttöön **Näytä ilmoitus, kun kappale vaihtuu**, jos haluat ilmoituksen jokaisesta uudesta kappaleesta.
- **Avaa Beatra sisäänkirjautumisen yhteydessä** käynnistää sovelluksen tietokoneen mukana.

![Soittolista Beatrassa](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Kuuntelukoosteesi

Avaa sivupalkista **Kuuntelukoosteesi** ja valitse **Viimeiset 30 päivää** tai **Viimeiset 12 kuukautta**, niin näet, mitä olet kuunnellut: kuunnellut minuutit, toistokerrat, eri kappaleet, lempituntisi (tietokoneesi aikavyöhykkeellä), kuunnelluimmat artistisi ja kappaleesi. Avaa artistin sivu napsauttamalla artistia, soita kappale tai soita kaikki **Toista**-painikkeella. Beatra säilyttää vuoden kuunteluhistorian, joten uudemmalla tilillä luvut alkavat tilin ensimmäisestä päivästä, minkä sivu myös kertoo.

**Yhteenvedot**-kohdassa voit luoda yhteenvedon: tarinan viimeisistä 90 päivästäsi ja muutaman tekoälyn kirjoittaman rivin musiikkimaustasi, samoin kuin beatra.appissa. **Avaa** näyttää sen verkkosivustolla, ja **Kopioi linkki** kopioi sen osoitteen jaettavaksi. Yhteenvedot ovat julkisia linkkejä: kuka tahansa, jolla on linkki, voi nähdä ne. Premiumilla voit tehdä niistä yksityisiä (**Tee yksityiseksi** tai ennen luomista **Yksityinen**). **Poista** poistaa yhteenvedon, ja sen linkki lakkaa toimimasta. Se, kuinka monta yhteenvetoa voit luoda, riippuu tilauksestasi.

## Kutsu ystäviä

Kohdasta **Asetukset → Tili → Kutsu ystäviä** löydät oman kutsulinkkisi (beatra.app/desktop?invite=…). Valitse **Kopioi linkki** ja lähetä linkki ystävälle. Kun joku kirjautuu Beatraan tietokoneellaan ensimmäistä kertaa avattuaan linkkisi, hänet lasketaan kohtaan **Liittyneet ystävät**; **Kuuntelee yhä** laskee ne, jotka käyttävät sovellusta vielä viikon kuluttua. Vain nämä luvut näytetään: et näe, kuka liittyi, eikä kutsumisesta saa palkkiota.

## Soittolistojen tuominen muista sovelluksista

Valitse **Tuo soittolista** (**Soittolistasi**-otsikon alla olevan **+**-painikkeen vieressä, **Soittolistat**-sivulla tai **Haku**-näkymässä) ja liitä sitten linkki tai valitse tiedosto:

- **YouTube ja YouTube Music**: liitä soittolistan linkki. Julkiset ja listaamattomat soittolistat toimivat.
- **Spotify, Deezer ja Apple Music**: liitä soittolistan tai albumin linkki (**Jaa → Kopioi linkki**). Soittolistan on oltava julkinen. Linkin kautta Spotify näyttää soittolistasta vain 100 ensimmäistä kappaletta; käytä pidemmälle listalle tiedostoa (katso alta).
- **Spotify**: vie soittolista CSV-muodossa **Exportify**-palvelulla tai käytä Spotify-tilisi tiedoista saatavia `Playlist1.json`- / `YourLibrary.json`-tiedostoja. Molemmat linkit löytyvät ikkunasta.
- **Apple Music ja iTunes**: vie soittolista (tekstinä tai XML-muodossa) tietokoneen Musiikki-apista ja valitse se tiedosto.
- **Muut sovellukset**: M3U/M3U8-tiedostot ja tavallinen teksti, jossa on yksi ”Artisti - Kappale” riviä kohden.

Beatra etsii jokaisen kappaleen tietokoneellasi ja näyttää tuloksen. Käy läpi **Tarkistettavat**-kohdan kappaleet, valitse oikea versio tai poista kappale ja tallenna sitten kaikki uudeksi soittolistaksi, lisää ne johonkin omista soittolistoistasi tai valitse vain **Toista nyt**. Mitään ei tallenneta ennen kuin itse niin päätät.

## Omat musiikkitiedostosi

Avaa sivupalkista **Paikalliset tiedostot** ja valitse **Lisää kansio**, tai siirry kohtaan **Asetukset → Paikalliset tiedostot**. Beatra toistaa MP3-, AAC/ALAC- (M4A), FLAC-, Ogg Vorbis-, WAV- ja AIFF-tiedostoja samalla soittimella, taajuuskorjaimella ja ristihäivytyksellä ja näyttää ne kappaleittain, albumeittain tai artisteittain. Opus-tiedostoja ei voi vielä toistaa.

Tiedostosi pysyvät tietokoneellasi: niiden nimiä, tunnisteita tai kansikuvia ei lähetetä minnekään. Niitä ei voi lisätä Beatran soittolistoihin eikä niistä voi tykätä, koska soittolistat ja tykkäykset tallentuvat tilillesi.

## Ääni

Kaikki nämä löytyvät kohdasta **Asetukset → Ääni**.

- **Tasoita äänenvoimakkuus** soittaa kaikki kappaleet suunnilleen samalla äänenvoimakkuudella, joten voimakkuutta ei tarvitse säätää kappaleiden välillä.
- **Ristihäivytys** liukuu kappaleesta seuraavaan 0–12 sekunnissa. Arvolla 0 näkyy **Pois (tauoton toisto)**: kappaleet seuraavat toisiaan ilman taukoa ja ilman päällekkäisyyttä.
- **Taajuuskorjain** on 10-kaistainen. Valitse **Esiasetus** (**Tasainen**, **Bassokorostus**, **Diskanttikorostus**, **Laulu**, **Elektroninen**, **Akustinen**) tai säädä kaistoja itse, jolloin esiasetukseksi vaihtuu **Mukautettu**. Kun korostat kaistoja, Beatra laskee kokonaistasoa automaattisesti, jottei ääni särjy. Se on oletuksena päällä (tasaisena, eli se jättää äänen ennalleen), ja soitinpalkin **Taajuuskorjain**-painike avaa saman kytkimen, esiasetukset ja kaistat suoraan siihen ilman käyntiä asetuksissa.

**Tempo (BPM) ja sävellaji.** Kappaleen soidessa Beatra mittaa sen tempon ja sävellajin omalla tietokoneellasi. Analyysiin käytetään noin 30 sekuntia ääntä ensimmäisten 20 sekunnin jälkeen. Tulos näkyy Nyt soi -näkymässä (esimerkiksi ”120 BPM · A-molli”). Beatraan lähetetään vain nämä luvut, ei koskaan ääntä, ja ne auttavat radiota ja suosituksia valitsemaan yhteen sopivia kappaleita.

Samassa **Asetukset → Ääni** -kohdassa **Äänen ulostulo** määrää, mistä ääni kuuluu (kaiuttimet, kuulokkeet, äänikortti). Jos laite irrotetaan, Beatra toistaa järjestelmän oletuslaitteella ja vaihtaa takaisin, kun laite on taas kytkettynä.

## Ulkoasu

Kohdassa **Asetukset → Ulkoasu**:

- **Teema**: **Tumma**, **Vaalea** tai **Järjestelmä** (seuraa tietokoneesi asetusta; tämä on oletus).
- **Korostusväri**: kahdeksan väriä tai **Kansikuvasta**, joka ottaa värin soivan kappaleen kansikuvasta.
- **Tiiviit luettelot**: matalammat kappalerivit, joten näytölle mahtuu enemmän.
- **Kansikuvan liike**: miten iso kansikuva liikkuu Nyt soi -näkymässä: **Paikallaan**, **Syke** tai **Hehku** (molemmat seuraavat musiikin rytmiä) tai **Levy** (kansi pyörii kuin vinyylilevy musiikin soidessa). Kansikuvan vieressä olevalla kipinäpainikkeella vaihdat niiden välillä.

## Integraatiot

Kohdassa **Asetukset → Integraatiot**:

- **ListenBrainz**: liitä listenbrainz.orgista saamasi käyttäjätunniste (token), niin kuuntelemasi musiikki kirjataan talteen. Tunniste säilytetään vain järjestelmäsi suojatussa tunnistetietojen säilössä. Voit milloin tahansa poistaa **Lähetä kuunteluni** -asetuksen käytöstä tai katkaista yhteyden.
- **Last.fm** (kun se on tarjolla): paina **Yhdistä** ja hyväksy Beatra last.fm:ssä selaimessasi, niin Beatra scrobblaa kuuntelemasi musiikin (yli 30 sekunnin kappaleet, kun olet kuullut puolet tai neljä minuuttia). Last.fm-salasanaasi ei koskaan kysytä; Beatran palvelin säilyttää vain käyttäjänimesi ja salatun istuntoavaimen. Voit milloin tahansa poistaa **Scrobblaa kuunteluni** -asetuksen käytöstä tai katkaista yhteyden.
- **Nyt soi -tiedosto**: OBS:ää ja muita striimaussovelluksia varten. Valitse kansio, niin Beatra pitää siellä ajan tasalla tiedostot `now-playing.txt` (itse valitsemassasi muodossa, esimerkiksi `{artist} - {title}`), `now-playing.json` ja kansikuvan.
- **Discord**: **Asetukset → Yleiset** -kohdan **Näytä Discordissa** näyttää kappaleen Discord-profiilissasi, ja painikkeella muutkin voivat kuunnella sitä Beatrassa. Omista musiikkitiedostoistasi siellä näkyy vain, että kuuntelet omaa musiikkiasi, ilman tiedostonimiä, ellet ota heti alla olevaa **Näytä myös omat tiedostoni** -asetusta käyttöön. Kun musiikki on tauolla, kappale näkyy siellä tauolla olevana.

## Offline-välimuisti

Kuuntelemasi kappaleet tallennetaan tietokoneelle, jotta ne alkavat heti ja soivat ilman yhteyttä. Kohdassa **Asetukset → Tallennustila → Offline-välimuisti** valitset, kuinka paljon tilaa niille saa käyttää: 1, 2, 5, 10, 20 tai 50 Gt (suurimmat koot riippuvat tilauksestasi). Kun raja täyttyy, kauimmin sitten kuunnellut kappaleet poistetaan ensin. Valitsitpa minkä koon tahansa, Beatra jättää levylle aina vähintään 2 Gt vapaata tilaa.

Ilman internetyhteyttä Beatra käynnistyy silti kirjautuneena ja näyttää ylhäällä **Olet offline-tilassa**. Aiemmin soittamasi kappaleet ja omat tiedostosi soivat; kappaleet, joita ei ole tallennettu, ohitetaan. Kirjasto, soittolistat ja sivut, joilla olet käynyt, näkyvät sellaisina kuin näit ne viimeksi, ja haku etsii niistä ja omista tiedostoistasi. Offline-tilassa kuuntelemasi kappaleet tallennetaan kuunteluajan kanssa ja lisätään historiaasi sekä Last.fm:ään tai ListenBrainziin, kun yhteys palaa (enintään viikon ajalta). Kappaleista tykkääminen ja soittolistojen muokkaaminen vaativat yhteyden.

Samassa kohdassa näkyy, paljonko tilaa on käytössä ja montako kappaletta on tallennettu. **Tyhjennä välimuisti** poistaa kaikki tallennetut kappaleet kerralla. Mihinkään muuhun se ei vaikuta; kappaleet ladataan uudelleen, kun seuraavan kerran kuuntelet niitä.

## Päivitykset

**Päivitä automaattisesti** on oletuksena päällä. Uudet versiot ladataan taustalla, niiden aitous tarkistetaan projektin allekirjoitusta vasten ennen asennusta, ja ne otetaan käyttöön, kun Beatra seuraavan kerran käynnistyy. Kun päivitys on valmis, voit ottaa sen heti käyttöön valitsemalla **Käynnistä uudelleen** tai valita **Myöhemmin**.

- Voit poistaa tämän käytöstä kohdassa **Asetukset → Päivitykset** kytkemällä pois **Päivitä automaattisesti**.
- Kun **Päivitä automaattisesti** on pois päältä, Beatra kertoo silti, kun uusi versio on ilmestynyt: **Päivitä nyt** hakee sen, **Myöhemmin** piilottaa ilmoituksen seuraavaan versioon asti.
- Jos asensit Beatran Flatpakin, Scoopin tai Linux-jakelusi paketin kautta, päivitykset tulevat sitä kautta, ja **Asetukset → Päivitykset** kertoo sen.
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
- Kun avaat **Kuuntelukoosteesi**-näkymän: aikavyöhykkeesi ero UTC-aikaan, jotta lempituntisi näkyy omassa ajassasi.
- Kerran minuutissa: nimetön asennustunniste (satunnainen arvo, jota ei ole liitetty tiliisi), sovelluksen versio ja käyttöjärjestelmän tyyppi (Windows, macOS tai Linux). Niitä käytetään vain asennusten ja kerrallaan verkossa olevien sovellusten laskemiseen.
- Päivitysten tarkistukset GitHubista.
- Tiedotteiden tarkistukset, joissa mukana ovat sovelluksen versio, käyttöjärjestelmä ja kieli, jotta näytetään oikea tiedote.

- Vain jos otat sen käyttöön: kuuntelemasi kappaleet ListenBrainziin.
- Kun seuraat artisteja: tieto siitä, keitä seuraat, beatra.appiin heidän uusien julkaisujensa näyttämiseksi.
- Vain jos yhdistät Last.fm:n: kuuntelemasi kappaleet beatra.appin kautta Last.fm:ään.
- Kun tuot soittolistan: sen kappaleiden nimet ja artistit YouTubeen kappaleiden löytämiseksi. Kun tuot Spotifyn, Deezerin tai Apple Musicin linkistä, sovellus lukee listan suoraan kyseisestä palvelusta ilman tiliä.

Omat musiikkitiedostosi eivät koskaan lähde tietokoneeltasi. Kolmansien osapuolten analytiikkaa ei käytetä. Ilmaisilla tileillä kappaleiden välissä voi kuulua lyhyt puhuttu ilmoitus; Premiumissa niitä ei ole. Lue koko [tietosuojakäytäntö](https://beatra.app/privacy) ja [käyttöehdot](https://beatra.app/terms).

## Premium

Premium ostetaan sivustolta, ei sovelluksesta. **Asetukset → Tili → Hanki Premium** avaa beatra.appin. Tilauksesi näkyy kohdassa **Asetukset → Tili** nimesi vieressä.

## Vianmääritys ja usein kysyttyä

### Kappale ei soi tai pysähtyy kesken

Kokeile toista kappaletta ja tarkista yhteys. Kappaleet tulevat kolmannen osapuolen lähteestä, joten yksittäinen kappale voi muuttua saavuttamattomaksi. Jos sama kappale tökkii toistuvasti, ilmoita siitä (katso alta).

### Haku ei löydä mitään

Beatra hakee YouTubesta kirjautumatta, ja joillakin sanoilla YouTube vaatii iän vahvistuksen ennen kuin se näyttää tuloksia. Kun syy voi olla tämä, Beatra kertoo sen. Kokeile muita sanoja tai liitä kappaleen YouTube-linkki hakukenttään, niin voit soittaa sen.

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

Valitse **Asetukset → Vianmääritys → Ilmoita ongelmasta**: se avaa GitHub-issuen, johon järjestelmäsi ja Beatran versio on jo täytetty. Voit myös avata uuden issuen itse [GitHub Issuesissa](https://github.com/umutxyp/beatra-player/issues). Kerro järjestelmäsi, Beatran versio (näkyy kohdassa **Asetukset → Tietoja**) ja mitä teit ennen ongelman ilmenemistä.

Tietoturvaongelmia ei pidä ilmoittaa julkisissa issueissa. Ilmoita niistä yksityisesti [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md)-tiedoston ohjeiden mukaan.
