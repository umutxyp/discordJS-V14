# Gabay sa paggamit ng Beatra

Ipinapaliwanag ng gabay na ito kung paano i-install ang Beatra, mag-sign in, at kung nasaan ang mga setting na madalas hanapin. Ang mga label na naka-**bold** ay eksaktong mga salitang makikita mo sa app.

## Ano ang Beatra

Ang Beatra ay ang desktop app para sa iyong [Beatra](https://beatra.app) library. Ang mga playlist, nagustuhang kanta, listening history at radio mo ay pareho sa ginagamit mo sa web at sa Discord.

Ang pangunahing pagkakaiba sa web player: naka-save sa computer mo ang mga kantang pinatugtog mo. Kaya mas mataas ang kalidad, agad nagsisimula ang tugtog, at gumagana pa rin ang mga kantang napatugtog mo na kahit offline ka.

Gumagana ang Beatra sa:

- Windows 10 at 11
- macOS 10.14.6 (Mojave) o mas bago
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 o mas bago (anumang may WebKitGTK 4.1)

![Ang home screen ng Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Pag-install

I-download ang Beatra sa [beatra.app/desktop](https://beatra.app/desktop): ang button doon na ang pipili ng tamang file para sa computer mo. Kung mas gusto mong ikaw mismo ang pumili ng file, nasa [Releases page](https://github.com/umutxyp/beatra-player/releases/latest) ang lahat ng ito:

| System | File |
|---|---|
| Windows | `.exe` installer (o `.msi` kung iyon ang gusto mo) |
| macOS, Apple silicon (M1 pataas) | `.dmg` na may `arm64` sa pangalan |
| macOS, Intel | `.dmg` na may `x64` sa pangalan |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) o `.rpm` (Fedora) |

**macOS.** Naka-sign at notarized ng Apple ang Beatra: buksan ang `.dmg`, i-drag ang Beatra sa Applications at buksan ito gaya ng ibang app.

**Windows.** Kung lumabas ang SmartScreen na nagsasabing "Windows protected your PC", i-click ang "More info", tapos "Run anyway".

**Linux AppImage.** Gawing executable ang file bago ito patakbuhin:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Pag-sign in

1. I-click ang **Magpatuloy gamit ang Discord**. Magbubukas ang browser mo sa beatra.app.
2. Aprubahan doon ang pag-sign in.
3. Bumalik sa Beatra. Kusa nitong makikita na naka-sign in ka na.

Sa beatra.app sa browser mo nangyayari ang pag-sign in, kaya hindi kailanman umaabot sa app ang password mo sa Discord.

Kung isinara mo ang tab ng browser o pinindot ang Cancel sa website, hihinto sa paghihintay ang Beatra at sasabihin nito kung ano ang nangyari. Hindi ito maghihintay nang walang katapusan. Kung aksidenteng naisara ang tab, gamitin ang **Buksan ulit ang browser** sa app. Puwede mo ring pindutin ang **Kanselahin** sa app anumang oras.

Para mag-log out, buksan ang **Mga Setting → Account** at i-click ang **Mag-log out**. Kung nag-log out ka sa lahat ng device mula sa website, mala-log out din ang desktop app.

![Ang welcome screen na may button na Magpatuloy gamit ang Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Pagpapatugtog ng musika

- **Maghanap** ng mga kanta at artist. Puwede ka ring mag-type ng mood, gaya ng "biyahe sa gabi habang umuulan".
- Nasa **Library** ang **Mga Playlist**, **Mga Nagustuhang Kanta** at **Kamakailang Pinatugtog**. Gumawa ng playlist gamit ang **+** sa tabi ng **Mga playlist mo** sa sidebar (o sa beatra.app at sa Discord; iisa lang ang mga playlist na ito). Sa loob ng playlist, puwede kang mag-sort sa pag-click ng pamagat ng column, mag-type sa **I-filter**, pumili ng ilang kanta (Shift-click o Ctrl/⌘-click) at i-drag ang mga kanta ng sarili mong playlist para ayusin ang pagkakasunod-sunod. I-drag ang mga kanta sa isang playlist sa sidebar para idagdag ang mga ito.
- **Queue**: gamitin ang **I-play sa susunod** o **Idagdag sa queue** sa kahit anong kanta. Buksan ang queue mula sa player bar: makikita roon ang **Susunod sa queue** (ang mga idinagdag mo), **Susunod mula sa** listahang sinimulan mo, **Autoplay** at ang **History** ng session na ito. I-drag ang mga kanta para ayusin ang pagkakasunod-sunod. Nasa player bar ang **I-shuffle** at **Ulitin**.
- **Tumutugtog mula sa**: ipinapakita ng queue at ng view na Tumutugtog ngayon kung saan galing ang musika (isang playlist, artist, mix o paghahanap); i-click ito para bumalik doon.
- **Radio**: kapag naubos ang queue mo, magtutuloy ang radio gamit ang mga rekomendasyon. Puwede mo rin itong simulan mula sa isang kanta gamit ang **Simulan ang radio**. Mas pinipili nito ang mga kantang ang tempo at key ay maayos na sumusunod sa naunang kanta.
- **Liriko**: lumalabas para sa mga kantang mayroon nito, at naka-sync sa oras kung available. Mag-click ng isang linya para tumalon doon. Kung nauuna o nahuhuli ang liriko, gamitin ang **Timing** (−0.5 s / +0.5 s, o ang mga key na **[** at **]**) para i-adjust ito para sa kantang iyon.
- **Tumutugtog ngayon**: buksan ang full-window view mula sa player bar.
- **Mini player**: maliit na window para hindi nakaharang ang musika; ipinapakita rin nito ang linya ng liriko na kinakanta. I-on ang **Panatilihing nasa ibabaw ang mini player** sa **Mga Setting → Pangkalahatan** para manatili ito sa ibabaw ng ibang window.
- **Sleep timer**: gamit ang buton na hugis-buwan sa player bar, mapapahinto ang musika pagkalipas ng 15 hanggang 90 minuto o pagkatapos ng kanta, habang dahan-dahang humihina ang tunog.
- **Mga keyboard shortcut**: pindutin ang ⌘/ (macOS) o Ctrl+/ (Windows, Linux) para makita ang lahat. Sa **Mga global shortcut** sa **Mga Setting → Pangkalahatan**, puwede kang mag-play, mag-pause at mag-skip kahit ibang app ang nasa harap.
- **Pag-follow ng mga artist**: pindutin ang **I-follow** sa page ng isang artist. Nakalista sila sa **Sinusundan** sa sidebar kasama ang mga bago nilang album, single at EP, lumalabas sa Home ang **Bago mula sa mga artist na sinusundan mo**, at isang notification ang ipinapakita ng Beatra kapag may bagong labas (i-off ito sa **Mga Setting → Pangkalahatan**: **Magpakita ng notification kapag may bagong labas ang mga artist na sinusundan mo**).
- **Mga link mula sa website**: sa beatra.app, ang buton na **Buksan sa Beatra Desktop** sa page ng kanta, artist o playlist ay magbubukas nito sa app.
- Gumagana ang **media keys** sa keyboard mo, pati ang now-playing controls ng system (halimbawa, ang Control Center sa macOS o ang media overlay sa Windows).
- **Icon sa tray / menu bar**: kapag naka-on ang **Patuloy na tumugtog kapag isinara ang window**, tuloy ang musika kahit isara mo ang window at mananatili ang Beatra sa system tray o menu bar. Gamitin ang **Ipakita ang Beatra** o **Isara ang Beatra** mula sa icon.
- **Notification**: i-on ang **Magpakita ng notification kapag nagpalit ang kanta** kung gusto mong may abiso sa bawat bagong kanta.
- Sa **Buksan ang Beatra pag-log in mo**, kusang bubukas ang app pagbukas ng computer mo.

![Isang playlist sa Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Ang recap mo

Buksan ang **Ang recap mo** sa sidebar para makita ang mga pinakinggan mo sa **Huling 30 araw** o sa **Huling 12 buwan**: mga minutong napakinggan, ilang beses pinatugtog, ilang iba't ibang kanta, ang paborito mong oras (ayon sa time zone ng computer mo), ang mga top artist mo at ang mga top na kanta mo. Mag-click ng artist para buksan ang page niya, mag-play ng isang kanta, o **I-play** silang lahat. Isang taon ng listening history ang itinatago ng Beatra, kaya sa unang araw nagsisimula ang mga numero ng mas bagong account, at sinasabi ito ng page.

Sa ilalim ng **Mga summary**, puwede kang gumawa ng summary: isang story ng huling 90 araw mo, may ilang linya tungkol sa panlasa mo na isinulat ng AI, gaya ng sa beatra.app. Ipinapakita ito ng **Buksan** sa website at kinokopya ng **Kopyahin ang link** ang address nito para i-share. Mga public link ang mga summary: makikita ito ng kahit sinong may link. Sa Premium, puwede mo itong gawing pribado (**Gawing pribado**, o **Pribado** bago gumawa ng isa). Binubura ng **I-delete** ang isang summary, at hindi na gagana ang link nito. Nakadepende sa plan mo kung ilan ang puwede mong gawin.

## Mag-imbita ng mga kaibigan

Sa **Mga Setting → Account → Mag-imbita ng mga kaibigan** makikita mo ang sarili mong invite link (beatra.app/desktop?invite=…). Pindutin ang **Kopyahin ang link** at ipadala ito sa isang kaibigan. Kapag may nag-sign in sa Beatra sa computer niya sa unang pagkakataon matapos buksan ang link mo, mabibilang siya sa **Mga kaibigang sumali**; binibilang naman ng **Nakikinig pa rin** ang mga gumagamit pa rin ng app makalipas ang isang linggo. Ang mga numerong ito lang ang ipinapakita: hindi mo makikita kung sino ang sumali, at walang reward sa pag-imbita.

## Mag-import ng mga playlist mula sa ibang app

I-click ang **Mag-import ng playlist** (katabi ng **+** sa ilalim ng **Mga playlist mo**, sa page na **Mga Playlist** o sa **Maghanap**), saka mag-paste ng link o pumili ng file:

- **YouTube at YouTube Music**: i-paste ang link ng playlist. Gumagana ang mga public at unlisted na playlist.
- **Spotify, Deezer at Apple Music**: i-paste ang link ng isang playlist o album (Share → Copy link). Dapat public ang playlist. Sa pamamagitan ng link, ang unang 100 kanta lang ng playlist ang ibinibigay ng Spotify: para sa mas mahaba, gumamit ng file (nasa ibaba).
- **Spotify**: i-export ang playlist bilang CSV gamit ang **Exportify**, o gamitin ang mga file na `Playlist1.json` / `YourLibrary.json` mula sa account data mo sa Spotify. Nasa dialog ang dalawang link.
- **Apple Music at iTunes**: i-export ang playlist (bilang text o XML) mula sa Music app sa computer at piliin ang file na iyon.
- **Ibang app**: mga M3U/M3U8 file at plain text na may isang "Artist - Pamagat" bawat linya.

Hinahanap ng Beatra ang bawat kanta mula sa computer mo at ipinapakita sa iyo ang resulta. Suriin ang mga kanta sa **Susuriin**, piliin ang tamang bersyon o alisin ito, saka i-save ang lahat bilang bagong playlist, idagdag sa isa sa mga playlist mo, o pindutin lang ang **I-play ngayon**. Walang mase-save hangga't hindi mo pinipili.

## Sarili mong mga music file

Buksan ang **Mga lokal na file** sa sidebar at piliin ang **Magdagdag ng folder**, o pumunta sa **Mga Setting → Mga lokal na file**. Pinapatugtog ng Beatra ang mga MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV at AIFF file gamit ang parehong player, equalizer at crossfade, at ipinapakita ang mga ito ayon sa kanta, album o artist. Hindi pa mapapatugtog ang mga Opus file.

Nananatili sa computer mo ang mga file mo: hindi kailanman ipinapadala kahit saan ang mga pangalan, tag at cover ng mga ito. Hindi maidadagdag ang mga ito sa mga playlist ng Beatra o ma-like, dahil nasa account mo nakatago ang mga iyon.

## Tunog

Lahat ng ito ay nasa **Mga Setting → Audio**.

- Sa **I-normalize ang volume**, halos pare-pareho ang lakas ng bawat kanta, kaya hindi mo na kailangang galawin ang volume sa pagitan ng mga track.
- Pinaghahalo ng **Crossfade** ang dulo ng isang kanta at simula ng susunod, mula 0 hanggang 12 segundo. Sa 0, makikita ang **Naka-off (gapless)**: sunud-sunod ang mga kanta nang walang puwang at walang patong.
- May 10 band ang **Equalizer**. Pumili ng **Preset** (**Patag**, **Dagdag na bass**, **Dagdag na treble**, **Boses**, **Electronic**, **Acoustic**) o ikaw mismo ang mag-adjust ng mga band, at magiging **Sarili** ang preset. Kapag nilakasan mo ang mga band, kusang ibinababa ng Beatra ang kabuuang level para hindi pumutok ang tunog. Naka-on ito bilang default (patag, kaya hindi nito binabago ang tunog), at binubuksan mismo roon ng button na **Equalizer** sa player bar ang parehong switch, mga preset at mga band, nang hindi na pumupunta sa Mga Setting.

**Tempo (BPM) at key.** Habang tumutugtog ang isang kanta, sinusukat ng Beatra ang tempo at musical key nito sa computer mo. Mga 30 segundo ng audio ang pinakikinggan nito, simula pagkatapos ng unang 20 segundo. Lumalabas ang resulta sa now playing view (halimbawa, "120 BPM · A minor"). Ang mga numerong ito lang ang ipinapadala sa Beatra, hindi kailanman ang audio, at tumutulong ang mga ito sa radio at mga rekomendasyon na pumili ng mga kantang bagay sa isa't isa.

Nasa **Mga Setting → Audio** rin ang **Output device**, kung saan pinipili kung saan lalabas ang tunog (speakers, headphones, audio interface). Kapag na-unplug ang device na iyon, sa default na device ng system tutugtog ang Beatra at babalik ito kapag naikabit muli ang device.

## Itsura

Sa **Mga Setting → Itsura**:

- **Tema**: **Madilim**, **Maliwanag** o **System** (sinusunod ang computer mo; ito ang default).
- **Kulay ng accent**: walong kulay, o **Mula sa cover**, na kumukuha ng kulay mula sa cover ng tumutugtog na kanta.
- **Siksik na listahan**: mas maiikling row ng kanta, kaya mas marami ang kasya sa screen.
- **Galaw ng cover**: kung paano gagalaw ang malaking cover sa Tumutugtog ngayon: **Nakatigil**, **Pintig** o **Liwanag** (parehong sumusunod sa beat ng musika) o **Plaka** (umiikot ito na parang plaka habang tumutugtog ang musika). Mapapalitan mo rin ang mga ito gamit ang kumikislap na button sa tabi ng cover.

## Mga integration

Sa **Mga Setting → Mga integration**:

- **ListenBrainz**: i-paste ang user token mo mula sa listenbrainz.org para maitala ang mga pinakikinggan mo. Sa secure credential store lang ng system mo itinatago ang token. Puwede mong i-off ang **Ipadala ang mga pinakinggan ko** anumang oras, o mag-disconnect.
- **Last.fm** (kapag available): pindutin ang **Ikonekta**, payagan ang Beatra sa last.fm sa browser mo, at isi-scrobble ng Beatra ang mga pinakikinggan mo (mga track na mas mahaba sa 30 segundo, kapag napakinggan mo na ang kalahati nito o apat na minuto). Hindi kailanman hihingin ang Last.fm password mo; ang user name mo at isang naka-encrypt na session key lang ang itinatago ng server ng Beatra. Puwede mong i-off ang **I-scrobble ang mga pinakinggan ko** anumang oras, o mag-disconnect.
- **File ng tumutugtog na kanta**: para sa OBS at iba pang streaming app. Pumili ng folder at laging ia-update doon ng Beatra ang `now-playing.txt` (sa format na itinakda mo, gaya ng `{artist} - {title}`), ang `now-playing.json` at ang cover.
- **Discord**: ipinapakita ng **Ipakita sa Discord** sa **Mga Setting → Pangkalahatan** ang kanta sa Discord profile mo, may kasamang buton para makinig din ang iba sa Beatra. Kapag sarili mong mga music file ang pinapakinggan mo, makikita lang doon na nakikinig ka sa sarili mong musika, nang walang pangalan ng file, maliban kung i-on mo ang **Ipakita rin ang sarili kong mga file** sa ibaba lang nito. Kapag naka-pause ang musika, makikitang naka-pause ang kanta.

## Offline cache

Naka-save sa computer mo ang mga kantang pinatugtog mo para agad itong magsimula at tumugtog kahit offline. Sa **Mga Setting → Imbakan → Offline na cache**, pipiliin mo kung gaano kalaking espasyo ang puwede nitong gamitin: 1, 2, 5, 10, 20 o 50 GB (nakadepende sa plan mo ang pinakamalalaking size). Kapag naabot ang limit, unang binubura ang mga kantang pinakamatagal nang hindi napatugtog. Anuman ang piliin mong size, laging nag-iiwan ang Beatra ng hindi bababa sa 2 GB na bakanteng espasyo sa disk.

Kahit walang koneksyon sa internet, nagbubukas pa rin ang Beatra nang naka-sign in at ipinapakita sa itaas ang **Offline ka**. Tumutugtog ang mga kantang na-play mo na at ang sarili mong mga file; nilalaktawan ang mga kantang hindi naka-save. Makikita ang library, mga playlist at mga page na binisita mo gaya noong huli mong tiningnan, at doon at sa sarili mong mga file naghahanap ang search. Ang mga pinatugtog mo habang offline ay itinatago kasama ang oras ng pagpapatugtog at idinadagdag sa history mo at sa Last.fm o ListenBrainz pagbalik ng koneksyon (hanggang isang linggo). Kailangan ng koneksyon para mag-like ng mga kanta at magbago ng mga playlist.

Ipinapakita rin sa parehong bahagi kung gaano kalaki na ang nagamit at ilang kanta ang naka-save. Binubura ng **I-clear ang cache** ang lahat ng naka-save na kanta nang sabay-sabay. Walang ibang maaapektuhan; ida-download lang ulit ang mga kanta sa susunod na patugtugin mo ang mga ito.

## Mga update

Naka-on bilang default ang **Awtomatikong mag-update**. Dina-download sa background ang mga bagong bersyon, sinusuri laban sa digital signature ng proyekto bago i-install, at ginagamit sa susunod na pagbukas ng Beatra. Kapag handa na ang update, puwede mong pindutin ang **I-restart** para gamitin ito ngayon, o **Mamaya**.

- Para i-off ito, pumunta sa **Mga Setting → Mga update** at i-off ang **Awtomatikong mag-update**.
- Kapag naka-off ang **Awtomatikong mag-update**, sasabihan ka pa rin ng Beatra kapag may bagong bersyon: dina-download ito ng **Mag-update ngayon**, at itinatago naman ng **Mamaya** ang abiso hanggang sa susunod na bersyon.
- Kung in-install mo ang Beatra gamit ang Flatpak, Scoop o package ng Linux distribution mo, doon manggagaling ang mga update, at sinasabi ito sa **Mga Setting → Mga update**.
- Agad na nagche-check ang **Tingnan ang mga update**.
- Kapag pumalya ang update, ipapakita ng Beatra ang **Subukang muli** at link papunta sa **Pahina ng download**, kung saan puwede mong i-download nang mano-mano ang pinakabagong bersyon.

## Mga anunsyo

Kapag may outage o mahalagang balita, magpapakita ang Beatra ng maikling abiso sa itaas ng window. Minsan, nagpapadala rin ito ng system notification. Puwede mong isara ang abiso pagkabasa mo.

## Wika

Bubukas ang Beatra sa wika ng computer mo kung isa ito sa 30 wikang suportado; kung hindi, English ang gagamitin. Para palitan ito, buksan ang **Mga Setting → Pangkalahatan → Wika**. Ang ibig sabihin ng **Sistema** ay "sundan ang wika ng computer".

## Privacy, sa madaling salita

Ang mga lumalabas mula sa computer mo:

- Ang pag-sign in, na dumadaan sa beatra.app.
- Ang mga ginagawa mo sa library at ang mga pinapatugtog mo (likes, pagbabago sa playlist, listening history), gaya ng sa web player.
- Ang mga numero ng tempo at key ng mga kantang pinatugtog mo.
- Kapag binuksan mo ang **Ang recap mo**: ang offset ng time zone mo mula sa UTC, para nasa sarili mong oras ang paborito mong oras.
- Isang beses kada minuto: isang anonymous install ID (random na value na hindi naka-link sa account mo), ang bersyon ng app at ang uri ng OS mo (Windows, macOS o Linux). Ginagamit lang ito para bilangin ang mga install at kung ilang app ang online.
- Mga update check papunta sa GitHub.
- Mga announcement check, na may kasamang bersyon ng app, OS at wika para tamang abiso ang maipakita.

- Kung i-on mo lang: ang mga kantang pinakikinggan mo, papunta sa ListenBrainz.
- Kapag nag-follow ka ng mga artist: kung sino-sino sila, papunta sa beatra.app, para maipakita ang mga bago nilang labas.
- Kung ikonekta mo lang ang Last.fm: ang mga kantang pinakikinggan mo, sa pamamagitan ng beatra.app papunta sa Last.fm.
- Kapag nag-import ka ng playlist: ang mga pamagat at artist ng mga kanta nito, papunta sa YouTube, para mahanap ang mga kanta. Kapag nag-import ka mula sa link ng Spotify, Deezer o Apple Music, direktang binabasa ng app ang listahan mula sa serbisyong iyon, nang walang account.

Hindi kailanman lumalabas sa computer mo ang sarili mong mga music file. Walang third-party analytics. Sa mga libreng account, maaaring may maikling voice announcement sa pagitan ng mga kanta; wala nito sa Premium. Basahin ang buong [Privacy Policy](https://beatra.app/privacy) at ang [Terms of Use](https://beatra.app/terms).

## Premium

Sa website binibili ang Premium, hindi sa app. Binubuksan ng **Mga Setting → Account → Kumuha ng Premium** ang beatra.app. Makikita ang plan mo sa **Mga Setting → Account** sa tabi ng pangalan mo.

## Pag-troubleshoot at FAQ

### Hindi tumutugtog o humihinto sa gitna ang isang kanta

Sumubok ng ibang kanta at i-check ang koneksyon mo. Galing sa isang third-party na source ang mga kanta, kaya puwedeng mawala ang isang partikular na kanta. Kung paulit-ulit itong nangyayari sa iisang kanta, paki-report ito (tingnan sa ibaba).

### Walang nahahanap ang search

Naghahanap ang Beatra sa YouTube nang hindi naka-sign in, at para sa ilang salita, humihingi ang YouTube ng age check bago magpakita ng resulta. Kapag posibleng ito ang dahilan, sasabihin ito ng Beatra. Subukan ang ibang salita, o i-paste ang YouTube link ng kanta sa search box para i-play ito.

### "Hindi natapos ang pag-sign in"

Subukang muli. Siguraduhing may default browser ka at bumubukas ito kapag in-click mo ang **Magpatuloy gamit ang Discord**. Kung naisara ang tab, gamitin ang **Buksan ulit ang browser**.

### Hindi bumubukas ang app sa Linux

Kailangan ng Beatra ang WebKitGTK 4.1, na kasama na sa Ubuntu 22.04, Debian 12, Fedora 36 at mas bago. Kung bumubukas ang app pero hindi tumutugtog ang mga kanta, i-install ang GStreamer plugins, halimbawa sa Ubuntu o Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Saan naka-save ang data ko?

Naka-save ang mga setting at ang song cache sa mga app data folder ng system mo, sa pangalang `app.beatra.desktop`:

| System | Mga setting | Song cache |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` at `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Naka-save ang sign-in mo sa secure credential store ng system: Keychain sa macOS, Credential Manager sa Windows, at Secret Service (GNOME Keyring o KWallet) sa Linux.

### Paano burahin ang lahat?

1. **Mga Setting → Account → Mag-log out**.
2. **Mga Setting → Imbakan → I-clear ang cache**.
3. I-uninstall ang Beatra sa karaniwang paraan sa system mo.
4. Burahin ang mga folder na `app.beatra.desktop` na nakalista sa itaas.

### Paano mag-report ng bug?

Gamitin ang **Mga Setting → Pag-troubleshoot → Mag-ulat ng problema**: magbubukas ito ng GitHub issue na nakalagay na ang system mo at ang bersyon ng Beatra. O magbukas ng issue sa [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Isama ang system mo, ang bersyon ng Beatra (makikita sa **Mga Setting → Tungkol sa Beatra**) at kung ano ang ginawa mo bago lumabas ang problema.

Huwag ilagay sa public issue ang mga problemang pang-seguridad. I-report ang mga ito nang pribado ayon sa nakasaad sa [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
