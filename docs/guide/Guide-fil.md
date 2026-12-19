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

I-download ang file para sa system mo mula sa [Releases page](https://github.com/umutxyp/beatra-player/releases/latest).

| System | File |
|---|---|
| Windows | `.exe` installer (o `.msi` kung iyon ang gusto mo) |
| macOS, Apple silicon (M1 pataas) | `.dmg` na may `aarch64` sa pangalan |
| macOS, Intel | `.dmg` na may `x64` sa pangalan |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) o `.rpm` (Fedora) |

**macOS.** Maaaring hindi pa notarized ng Apple ang mga build. Kung sabihin ng macOS na hindi mabuksan ang app, i-right-click (o Control-click) ang Beatra sa Applications at piliin ang "Open", saka kumpirmahin. Puwede ring pumunta sa "System Settings → Privacy & Security" at i-click ang "Open Anyway". Isang beses mo lang ito kailangang gawin.

**Windows.** Kung lumabas ang SmartScreen na nagsasabing "Windows protected your PC", i-click ang "More info", tapos "Run anyway".

**Linux AppImage.** Gawing executable ang file bago ito patakbuhin:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- Nasa **Library** ang **Mga Playlist**, **Mga Nagustuhang Kanta** at **Kamakailang Pinatugtog**. Ginagawa ang mga playlist sa beatra.app o sa Discord.
- **Pila** (queue): gamitin ang **I-play sa susunod** o **Idagdag sa queue** sa kahit anong kanta. Nasa player bar ang **I-shuffle** at **Ulitin**.
- **Radio**: kapag naubos ang queue mo, magtutuloy ang radio gamit ang mga rekomendasyon. Puwede mo rin itong simulan mula sa isang kanta gamit ang **Simulan ang radio**. Mas pinipili nito ang mga kantang ang tempo at key ay maayos na sumusunod sa naunang kanta.
- **Liriko**: lumalabas para sa mga kantang mayroon nito, at naka-sync sa oras kung available.
- **Tumutugtog ngayon**: buksan ang full-window view mula sa player bar.
- **Mini player**: maliit na window para hindi nakaharang ang musika. I-on ang **Panatilihing nasa ibabaw ang mini player** sa **Mga Setting → Pangkalahatan** para manatili ito sa ibabaw ng ibang window.
- Gumagana ang **media keys** sa keyboard mo, pati ang now-playing controls ng system (halimbawa, ang Control Center sa macOS o ang media overlay sa Windows).
- **Icon sa tray / menu bar**: kapag naka-on ang **Patuloy na tumugtog kapag isinara ang window**, tuloy ang musika kahit isara mo ang window at mananatili ang Beatra sa system tray o menu bar. Gamitin ang **Ipakita ang Beatra** o **Isara ang Beatra** mula sa icon.
- **Notification**: i-on ang **Magpakita ng notification kapag nagpalit ang kanta** kung gusto mong may abiso sa bawat bagong kanta.
- Sa **Buksan ang Beatra pag-log in mo**, kusang bubukas ang app pagbukas ng computer mo.

![Isang playlist sa Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Tunog

Lahat ng ito ay nasa **Mga Setting → Audio**.

- Sa **I-normalize ang volume**, halos pare-pareho ang lakas ng bawat kanta, kaya hindi mo na kailangang galawin ang volume sa pagitan ng mga track.
- Pinaghahalo ng **Crossfade** ang dulo ng isang kanta at simula ng susunod, mula 0 hanggang 12 segundo. Sa 0, makikita ang **Naka-off (gapless)**: sunud-sunod ang mga kanta nang walang puwang at walang patong.
- May 10 band ang **Equalizer**. Pumili ng **Preset** (**Patag**, **Dagdag na bass**, **Dagdag na treble**, **Boses**, **Electronic**, **Acoustic**) o ikaw mismo ang mag-adjust ng mga band, at magiging **Sarili** ang preset. Kapag nilakasan mo ang mga band, kusang ibinababa ng Beatra ang kabuuang level para hindi pumutok ang tunog.

**Tempo (BPM) at key.** Habang tumutugtog ang isang kanta, sinusukat ng Beatra ang tempo at musical key nito sa computer mo. Mga 30 segundo ng audio ang pinakikinggan nito, simula pagkatapos ng unang 20 segundo. Lumalabas ang resulta sa now playing view (halimbawa, "120 BPM · A minor"). Ang mga numerong ito lang ang ipinapadala sa Beatra, hindi kailanman ang audio, at tumutulong ang mga ito sa radio at mga rekomendasyon na pumili ng mga kantang bagay sa isa't isa.

## Offline cache

Naka-save sa computer mo ang mga kantang pinatugtog mo para agad itong magsimula at tumugtog kahit offline. Sa **Mga Setting → Imbakan → Offline na cache**, pipiliin mo kung gaano kalaking espasyo ang puwede nitong gamitin: 1, 2, 5 o 10 GB. Kapag naabot ang limit, unang binubura ang mga kantang pinakamatagal nang hindi napatugtog.

Ipinapakita rin sa parehong bahagi kung gaano kalaki na ang nagamit at ilang kanta ang naka-save. Binubura ng **I-clear ang cache** ang lahat ng naka-save na kanta nang sabay-sabay. Walang ibang maaapektuhan; ida-download lang ulit ang mga kanta sa susunod na patugtugin mo ang mga ito.

## Mga update

Naka-on bilang default ang **Awtomatikong mag-update**. Dina-download sa background ang mga bagong bersyon, sinusuri laban sa digital signature ng proyekto bago i-install, at ginagamit sa susunod na pagbukas ng Beatra. Kapag handa na ang update, puwede mong pindutin ang **I-restart** para gamitin ito ngayon, o **Mamaya**.

- Para i-off ito, pumunta sa **Mga Setting → Mga update** at i-off ang **Awtomatikong mag-update**.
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
- Isang beses kada minuto: isang anonymous install ID (random na value na hindi naka-link sa account mo), ang bersyon ng app at ang uri ng OS mo (Windows, macOS o Linux). Ginagamit lang ito para bilangin ang mga install at kung ilang app ang online.
- Mga update check papunta sa GitHub.
- Mga announcement check, na may kasamang bersyon ng app, OS at wika para tamang abiso ang maipakita.

Walang ads at walang third-party analytics. Basahin ang buong [Privacy Policy](https://beatra.app/privacy) at ang [Terms of Use](https://beatra.app/terms).

## Premium

Sa website binibili ang Premium, hindi sa app. Binubuksan ng **Mga Setting → Account → Kumuha ng Premium** ang beatra.app. Makikita ang plan mo sa **Mga Setting → Account** sa tabi ng pangalan mo.

## Pag-troubleshoot at FAQ

### Hindi tumutugtog o humihinto sa gitna ang isang kanta

Sumubok ng ibang kanta at i-check ang koneksyon mo. Galing sa isang third-party na source ang mga kanta, kaya puwedeng mawala ang isang partikular na kanta. Kung paulit-ulit itong nangyayari sa iisang kanta, paki-report ito (tingnan sa ibaba).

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

Magbukas ng issue sa [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Isama ang system mo, ang bersyon ng Beatra (makikita sa **Mga Setting → Tungkol**) at kung ano ang ginawa mo bago lumabas ang problema.

Huwag ilagay sa public issue ang mga problemang pang-seguridad. I-report ang mga ito nang pribado ayon sa nakasaad sa [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
