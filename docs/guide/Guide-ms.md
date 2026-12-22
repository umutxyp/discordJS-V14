# Panduan pengguna Beatra

Panduan ini menerangkan cara memasang Beatra, log masuk dan tetapan yang paling kerap dicari. Label yang ditulis dengan **huruf tebal** ialah perkataan yang sama seperti dalam aplikasi.

## Apakah Beatra

Beatra ialah aplikasi desktop untuk pustaka [Beatra](https://beatra.app) anda. Senarai main, lagu yang disukai, sejarah pendengaran dan radio anda sama seperti yang anda gunakan di web dan dalam Discord.

Perbezaan utama dengan pemain web: lagu yang anda mainkan disimpan dalam komputer anda. Ini bermakna kualiti yang lebih tinggi, lagu bermula serta-merta, dan lagu yang pernah dimainkan masih boleh didengar ketika anda luar talian.

Beatra berjalan pada:

- Windows 10 dan 11
- macOS 10.14.6 (Mojave) atau lebih baharu
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 atau lebih baharu (mana-mana sistem yang mempunyai WebKitGTK 4.1)

![Skrin utama Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Pemasangan

Muat turun Beatra dari [beatra.app/desktop](https://beatra.app/desktop): butang di sana akan memilih fail yang betul untuk komputer anda. Jika anda lebih suka memilih fail sendiri, semuanya ada di [halaman Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistem | Fail |
|---|---|
| Windows | Pemasang `.exe` (atau `.msi` jika anda lebih suka) |
| macOS, Apple silicon (M1 dan seterusnya) | `.dmg` yang namanya mengandungi `arm64` |
| macOS, Intel | `.dmg` yang namanya mengandungi `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) atau `.rpm` (Fedora) |

**macOS.** Beatra ditandatangani dan dinotarikan oleh Apple: buka fail `.dmg`, seret Beatra ke folder Applications dan mulakan seperti aplikasi lain.

**Windows.** Jika SmartScreen memaparkan "Windows protected your PC", klik "More info", kemudian "Run anyway".

**AppImage pada Linux.** Jadikan fail itu boleh dilaksanakan sebelum menjalankannya:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Log masuk

1. Klik **Teruskan dengan Discord**. Pelayar anda akan dibuka di beatra.app.
2. Luluskan log masuk di situ.
3. Kembali ke Beatra. Aplikasi akan mengesan log masuk itu dengan sendirinya.

Log masuk berlaku di beatra.app dalam pelayar anda, jadi kata laluan Discord anda tidak pernah sampai ke aplikasi.

Jika anda menutup tab pelayar atau menekan Batal di laman web, Beatra berhenti menunggu dan memberitahu anda apa yang berlaku. Aplikasi tidak akan menunggu tanpa henti. Jika tab tertutup secara tidak sengaja, gunakan **Buka pelayar semula** dalam aplikasi. Anda juga boleh menekan **Batal** dalam aplikasi pada bila-bila masa.

Untuk log keluar, buka **Tetapan → Akaun** dan klik **Log keluar**. Jika anda log keluar daripada semua peranti melalui laman web, aplikasi desktop juga akan dilog keluar.

![Skrin alu-aluan dengan butang Teruskan dengan Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Memainkan muzik

- **Cari** untuk mencari lagu dan artis. Anda juga boleh menaip suasana, contohnya "memandu malam ketika hujan".
- **Senarai Main**, **Lagu yang Disukai** dan **Baru Dimainkan** terletak dalam **Pustaka**. Cipta senarai main dengan **+** di sebelah **Senarai main anda** pada bar sisi (atau di beatra.app dan dalam Discord; senarai mainnya tetap sama). Dalam senarai main, anda boleh mengisih dengan mengklik tajuk lajur, menaip dalam **Tapis**, memilih beberapa lagu (Shift-klik atau Ctrl/⌘-klik) dan menyeret lagu dalam senarai main anda sendiri untuk menyusunnya semula. Seret lagu ke senarai main pada bar sisi untuk menambahkannya.
- **Baris gilir**: gunakan **Main seterusnya** atau **Tambah ke baris gilir** pada mana-mana lagu. Buka baris gilir daripada bar pemain: ia menunjukkan **Seterusnya dalam baris gilir** (lagu yang anda tambah), **Seterusnya daripada** senarai yang anda mulakan, **Main automatik** dan **Sejarah** sesi ini. Seret lagu untuk menyusunnya semula. **Rawak** dan **Ulang** ada pada bar pemain.
- **Dimainkan daripada**: baris gilir dan paparan sedang dimainkan menunjukkan dari mana muzik itu datang (senarai main, artis, campuran atau carian); klik untuk kembali ke situ.
- **Radio**: apabila baris gilir habis, radio meneruskan dengan lagu cadangan. Anda juga boleh memulakannya daripada sebuah lagu dengan **Mulakan radio**. Radio mengutamakan lagu yang tempo dan kuncinya bersambung lancar daripada lagu sebelumnya.
- **Lirik**: dipaparkan untuk lagu yang mempunyainya, dan disegerakkan mengikut masa jika ada. Klik satu baris untuk melompat ke situ. Jika lirik terlalu awal atau terlalu lewat, gunakan **Pemasaan** (−0.5 s / +0.5 s, atau kekunci **[** dan **]**) untuk melaraskannya bagi lagu itu.
- **Sedang dimainkan**: buka paparan skrin penuh tetingkap daripada bar pemain.
- **Pemain mini**: tetingkap kecil apabila anda mahu muzik tidak mengganggu kerja; ia juga menunjukkan baris lirik yang sedang dinyanyikan. Hidupkan **Kekalkan pemain mini di atas** dalam **Tetapan → Umum** supaya ia sentiasa berada di atas tetingkap lain.
- **Pemasa tidur**: butang bulan pada bar pemain menghentikan muzik selepas 15 hingga 90 minit atau pada hujung lagu, dengan bunyi yang beransur-ansur perlahan.
- **Pintasan papan kekunci**: tekan ⌘/ (macOS) atau Ctrl+/ (Windows, Linux) untuk melihat semuanya. **Pintasan global** dalam **Tetapan → Umum** membolehkan anda memainkan, menjeda dan melangkau lagu walaupun aplikasi lain berada di hadapan.
- **Ikuti artis**: tekan **Ikut** pada halaman artis. **Diikuti** dalam bar sisi menyenaraikan mereka bersama album, single dan EP baharu mereka, **Baharu daripada artis yang anda ikuti** muncul di Utama, dan Beatra menunjukkan satu pemberitahuan apabila ada keluaran baharu (matikannya dalam **Tetapan → Umum**: **Tunjukkan pemberitahuan apabila artis yang anda ikuti mengeluarkan sesuatu yang baharu**).
- **Pautan dari laman web**: di beatra.app, butang **Buka dalam Beatra Desktop** pada halaman lagu, artis atau senarai main akan membukanya dalam aplikasi.
- **Kekunci media** pada papan kekunci berfungsi, begitu juga kawalan main semasa sistem anda (contohnya Control Center pada macOS atau paparan media pada Windows).
- **Ikon dulang sistem / bar menu**: jika **Terus bermain apabila tetingkap ditutup** dihidupkan, menutup tetingkap tidak menghentikan muzik dan Beatra kekal dalam dulang sistem atau bar menu. Pilih **Tunjukkan Beatra** atau **Keluar Beatra** daripada ikon itu.
- **Pemberitahuan**: hidupkan **Tunjukkan pemberitahuan apabila lagu bertukar** jika anda mahu dimaklumkan setiap kali lagu baharu bermula.
- **Buka Beatra apabila anda log masuk** memulakan aplikasi bersama komputer anda.

![Senarai main dalam Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Imbasan pendengaran anda

Buka **Imbasan pendengaran anda** dalam bar sisi untuk melihat pendengaran anda bagi **30 hari lepas** atau **12 bulan lepas**: minit didengar, kali dimainkan, bilangan lagu berbeza, waktu kegemaran anda (mengikut zon waktu komputer anda), artis teratas dan lagu teratas anda. Klik artis untuk membuka halamannya, mainkan satu lagu, atau **Main** kesemuanya. Beatra menyimpan sejarah pendengaran selama setahun, jadi angka bagi akaun yang lebih baharu bermula pada hari pertamanya, dan halaman itu akan memberitahu anda.

Di bawah **Ringkasan**, anda boleh mencipta ringkasan: cerita tentang 90 hari lepas anda dengan beberapa baris tentang cita rasa muzik anda yang ditulis oleh AI, sama seperti di beatra.app. **Buka** memaparkannya di laman web dan **Salin pautan** menyalin alamatnya untuk dikongsi. Ringkasan ialah pautan awam: sesiapa yang mempunyai pautan itu boleh melihatnya. Dengan Premium, anda boleh menjadikannya peribadi (**Jadikan peribadi**, atau **Peribadi** sebelum menciptanya). **Padam** membuang ringkasan itu, dan pautannya tidak lagi berfungsi. Bilangan ringkasan yang boleh anda cipta bergantung pada pelan anda.

## Jemput rakan

Dalam **Tetapan → Akaun → Jemput rakan**, anda akan menemui pautan jemputan anda sendiri (beatra.app/desktop?invite=…). Tekan **Salin pautan** dan hantarkannya kepada rakan. Apabila seseorang log masuk ke Beatra pada komputernya buat kali pertama selepas membuka pautan anda, mereka dikira dalam **Rakan yang menyertai**; **Masih mendengar** mengira mereka yang masih menggunakan aplikasi seminggu kemudian. Hanya angka ini yang dipaparkan: anda tidak dapat melihat siapa yang menyertai, dan tiada ganjaran untuk menjemput.

## Import senarai main dari aplikasi lain

Klik **Import senarai main** (di sebelah **+** di bawah **Senarai main anda**, pada halaman **Senarai Main** atau dalam **Cari**), kemudian tampal pautan atau pilih fail:

- **YouTube dan YouTube Music**: tampal pautan senarai main. Senarai main awam dan tidak tersenarai boleh diimport.
- **Spotify, Deezer dan Apple Music**: tampal pautan senarai main atau album (Kongsi → Salin pautan). Senarai main itu mestilah awam. Melalui pautan, Spotify hanya memberikan 100 lagu pertama dalam senarai main: untuk senarai main yang lebih panjang, gunakan fail (lihat di bawah).
- **Spotify**: eksport senarai main sebagai CSV dengan **Exportify**, atau gunakan fail `Playlist1.json` / `YourLibrary.json` daripada data akaun Spotify anda. Kedua-dua pautan ada dalam tetingkap import.
- **Apple Music dan iTunes**: eksport senarai main (sebagai teks atau XML) daripada aplikasi Muzik pada komputer dan pilih fail itu.
- **Apl lain**: fail M3U/M3U8 dan teks biasa dengan satu "Artis - Tajuk" bagi setiap baris.

Beatra mencari setiap lagu dari komputer anda dan menunjukkan hasilnya. Semak lagu di bawah **Perlu disemak**, pilih versi yang betul atau buang lagu itu, kemudian simpan semuanya sebagai senarai main baharu, tambahkan ke salah satu senarai main anda, atau terus **Main sekarang**. Tiada apa-apa disimpan sehingga anda memilih untuk menyimpannya.

## Fail muzik anda sendiri

Buka **Fail setempat** pada bar sisi dan pilih **Tambah folder**, atau pergi ke **Tetapan → Fail setempat**. Beatra memainkan fail MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV dan AIFF dengan pemain, penyama dan crossfade yang sama, dan memaparkannya mengikut lagu, album atau artis. Fail Opus belum boleh dimainkan.

Fail anda kekal dalam komputer anda: nama, tag dan kulit albumnya tidak pernah dihantar ke mana-mana. Fail ini tidak boleh ditambah ke senarai main Beatra atau disukai, kerana kedua-duanya disimpan dalam akaun anda.

## Bunyi

Semua tetapan ini ada dalam **Tetapan → Audio**.

- **Normalkan kelantangan** memainkan setiap lagu pada tahap kenyaringan yang hampir sama, jadi anda tidak perlu melaraskan kelantangan antara lagu.
- **Crossfade** mengadunkan satu lagu ke lagu seterusnya, dari 0 hingga 12 saat. Pada 0 ia memaparkan **Mati (tanpa jeda)**: lagu bersambung tanpa jeda dan tanpa bertindih.
- **Penyama** mempunyai 10 jalur. Pilih **Pratetap** (**Rata**, **Tingkatkan bes**, **Tingkatkan trebel**, **Vokal**, **Elektronik**, **Akustik**) atau laraskan jalur sendiri, dan pratetap akan bertukar kepada **Tersuai**. Apabila anda menaikkan jalur, Beatra merendahkan tahap keseluruhan secara automatik supaya bunyi tidak pecah. Ia dihidupkan secara lalai (rata, jadi bunyi dibiarkan seperti asal), dan butang **Penyama** dalam bar pemain membuka suis, pratetap dan jalur yang sama terus di situ, tanpa perlu ke Tetapan.

**Tempo (BPM) dan kunci muzik.** Semasa lagu dimainkan, Beatra mengukur tempo dan kunci muziknya dalam komputer anda. Ia mendengar kira-kira 30 saat audio, bermula selepas 20 saat pertama. Hasilnya dipaparkan dalam paparan sedang dimainkan (contohnya "120 BPM · A minor"). Hanya nombor ini dihantar kepada Beatra, bukan audio, dan nombor ini membantu radio dan cadangan memilih lagu yang sesuai antara satu sama lain.

Juga dalam **Tetapan → Audio**: **Peranti output** memilih ke mana bunyi dihantar (pembesar suara, fon kepala, antara muka audio). Jika peranti itu dicabut, Beatra bermain melalui peranti lalai sistem dan bertukar semula apabila peranti itu disambung kembali.

## Penampilan

Dalam **Tetapan → Penampilan**:

- **Tema**: **Gelap**, **Cerah** atau **Sistem** (mengikut komputer anda; ini pilihan lalai).
- **Warna aksen**: lapan warna, atau **Daripada kulit album**, yang mengambil warna kulit album lagu yang sedang dimainkan.
- **Senarai padat**: baris lagu lebih rendah, jadi lebih banyak lagu muat pada skrin.
- **Gerakan kulit album**: cara kulit album besar bergerak dalam paparan Sedang dimainkan: **Pegun**, **Denyut** atau **Cahaya** (kedua-duanya mengikut rentak muzik) atau **Piring hitam** (ia berputar seperti piring hitam semasa muzik dimainkan). Butang kilauan di sebelah kulit album juga menukar antara pilihan ini.

## Integrasi

Dalam **Tetapan → Integrasi**:

- **ListenBrainz**: tampal token pengguna anda dari listenbrainz.org untuk menyimpan rekod lagu yang anda dengar. Token itu hanya disimpan dalam stor kelayakan selamat sistem anda. Matikan **Hantar rekod pendengaran saya** pada bila-bila masa, atau putuskan sambungan.
- **Last.fm** (apabila ditawarkan): tekan **Sambung**, benarkan Beatra di last.fm dalam pelayar anda, dan Beatra akan membuat scrobble bagi lagu yang anda dengar (lagu yang lebih panjang daripada 30 saat, setelah anda mendengar separuh atau empat minit daripadanya). Kata laluan Last.fm anda tidak pernah diminta; pelayan Beatra hanya menyimpan nama pengguna anda dan kunci sesi yang disulitkan. Matikan **Scrobble rekod pendengaran saya** pada bila-bila masa, atau putuskan sambungan.
- **Fail lagu yang sedang dimainkan**: untuk OBS dan apl penstriman lain. Pilih folder dan Beatra akan sentiasa mengemas kini `now-playing.txt` (dalam format yang anda tetapkan, contohnya `{artist} - {title}`), `now-playing.json` dan kulit album di situ.
- **Discord**: **Tunjukkan di Discord** dalam **Tetapan → Umum** memaparkan lagu pada profil Discord anda, dengan butang supaya orang lain boleh turut mendengar di Beatra. Bagi fail muzik anda sendiri, yang kelihatan hanyalah anda sedang mendengar muzik anda sendiri, tanpa nama fail, kecuali anda menghidupkan **Tunjukkan juga fail saya sendiri** tepat di bawahnya. Apabila muzik dijeda, lagu itu dipaparkan sebagai dijeda.

## Cache luar talian

Lagu yang anda mainkan disimpan dalam komputer supaya ia bermula serta-merta dan boleh dimainkan di luar talian. Dalam **Tetapan → Storan → Cache luar talian**, anda memilih berapa banyak ruang yang boleh digunakan: 1, 2, 5, 10, 20 atau 50 GB (saiz terbesar bergantung pada pelan anda). Apabila had dicapai, lagu yang paling lama tidak dimainkan dibuang dahulu. Walau apa pun saiz yang anda pilih, Beatra sentiasa meninggalkan sekurang-kurangnya 2 GB ruang kosong pada cakera.

Tanpa sambungan internet, Beatra tetap dibuka dalam keadaan log masuk dan memaparkan **Anda di luar talian** di bahagian atas. Lagu yang pernah anda mainkan dan fail anda sendiri boleh dimainkan; lagu yang tidak disimpan akan dilangkau. Pustaka, senarai main dan halaman yang pernah anda lawati dipaparkan seperti kali terakhir anda melihatnya, dan carian dibuat dalam semua itu serta fail anda sendiri. Apa yang anda mainkan di luar talian disimpan bersama masa ia dimainkan dan ditambah ke sejarah anda serta Last.fm atau ListenBrainz apabila sambungan kembali (sehingga seminggu). Menyukai lagu dan mengubah senarai main memerlukan sambungan.

Bahagian yang sama menunjukkan ruang yang digunakan dan jumlah lagu yang disimpan. **Kosongkan cache** membuang semua lagu yang disimpan sekali gus. Tiada perkara lain yang terjejas; lagu hanya akan dimuat turun semula apabila anda memainkannya lagi.

## Kemas kini

**Kemas kini secara automatik** dihidupkan secara lalai. Versi baharu dimuat turun di latar belakang, disemak berdasarkan tandatangan digital projek sebelum dipasang, dan digunakan pada kali seterusnya Beatra dibuka. Apabila kemas kini sedia, anda boleh menekan **Mulakan semula** untuk menggunakannya sekarang, atau **Kemudian**.

- Untuk mematikannya, pergi ke **Tetapan → Kemas kini** dan matikan **Kemas kini secara automatik**.
- Apabila **Kemas kini secara automatik** dimatikan, Beatra tetap memberitahu anda apabila versi baharu keluar: **Kemas kini sekarang** memuat turunnya, manakala **Kemudian** menyembunyikan pemberitahuan sehingga versi seterusnya.
- Jika anda memasang Beatra melalui Flatpak, Scoop atau pakej distribusi Linux anda, kemas kini datang dari sana, dan **Tetapan → Kemas kini** menyatakannya.
- **Semak kemas kini** menyemak dengan serta-merta.
- Jika kemas kini gagal, Beatra memaparkan **Cuba lagi** dan pautan ke **Halaman muat turun**, tempat anda boleh mendapatkan versi terkini secara manual.

## Pengumuman

Jika berlaku gangguan perkhidmatan atau ada berita penting, Beatra memaparkan notis ringkas di bahagian atas tetingkap. Kadangkala ia turut menghantar pemberitahuan sistem. Anda boleh menutup notis itu selepas membacanya.

## Bahasa

Beatra dibuka dalam bahasa komputer anda jika bahasa itu salah satu daripada 30 bahasa yang disokong; jika tidak, ia menggunakan bahasa Inggeris. Untuk menukarnya, buka **Tetapan → Umum → Bahasa**. **Sistem** bermaksud "ikut bahasa komputer".

## Privasi secara ringkas

Apa yang keluar dari komputer anda:

- Log masuk, yang dibuat melalui beatra.app.
- Tindakan pustaka dan main balik anda (lagu yang disukai, perubahan senarai main, sejarah pendengaran), sama seperti dalam pemain web.
- Nombor tempo dan kunci muzik bagi lagu yang anda mainkan.
- Apabila anda membuka **Imbasan pendengaran anda**: beza zon waktu anda daripada UTC, supaya waktu kegemaran anda mengikut waktu tempatan anda.
- Sekali seminit: ID pemasangan tanpa nama (nilai rawak yang tidak dikaitkan dengan akaun anda), versi aplikasi dan jenis sistem pengendalian (Windows, macOS atau Linux). Ini hanya digunakan untuk mengira jumlah pemasangan dan berapa banyak aplikasi yang sedang dalam talian.
- Semakan kemas kini ke GitHub.
- Semakan pengumuman, yang menyertakan versi aplikasi, sistem pengendalian dan bahasa supaya notis yang betul dipaparkan.

- Hanya jika anda menghidupkannya: lagu yang anda dengar, kepada ListenBrainz.
- Apabila anda mengikuti artis: artis yang mana, kepada beatra.app, untuk menunjukkan keluaran baharu mereka.
- Hanya jika anda menyambungkan Last.fm: lagu yang anda dengar, melalui beatra.app kepada Last.fm.
- Apabila anda mengimport senarai main: tajuk lagu dan nama artisnya, kepada YouTube, untuk mencari lagu-lagu itu. Apabila anda mengimport daripada pautan Spotify, Deezer atau Apple Music, aplikasi membaca senarai itu terus daripada perkhidmatan tersebut, tanpa akaun.

Fail muzik anda sendiri tidak pernah keluar dari komputer anda. Tiada analitik pihak ketiga. Pengguna akaun percuma mungkin mendengar pengumuman suara yang ringkas antara lagu; Premium tiada pengumuman ini. Baca [Dasar Privasi](https://beatra.app/privacy) penuh dan [Terma Penggunaan](https://beatra.app/terms).

## Premium

Premium dibeli di laman web, bukan dalam aplikasi. **Tetapan → Akaun → Dapatkan Premium** membuka beatra.app. Pelan anda dipaparkan dalam **Tetapan → Akaun** di sebelah nama anda.

## Penyelesaian masalah dan soalan lazim

### Lagu tidak dapat dimainkan atau berhenti di tengah jalan

Cuba lagu lain dan semak sambungan anda. Lagu datang daripada sumber pihak ketiga, jadi lagu tertentu mungkin tidak lagi tersedia. Jika masalah berulang pada lagu yang sama, sila laporkan (lihat di bawah).

### Carian tidak menemui apa-apa

Beatra mencari di YouTube tanpa log masuk, dan bagi sesetengah perkataan YouTube meminta pengesahan umur sebelum menunjukkan hasil. Apabila itu mungkin puncanya, Beatra akan memberitahu anda. Cuba perkataan lain, atau tampal pautan YouTube lagu itu dalam kotak carian untuk memainkannya.

### "Log masuk tidak selesai"

Cuba lagi. Pastikan anda sudah menetapkan pelayar lalai dan pelayar itu dibuka apabila anda klik **Teruskan dengan Discord**. Jika tab tertutup, gunakan **Buka pelayar semula**.

### Aplikasi tidak bermula pada Linux

Beatra memerlukan WebKitGTK 4.1, yang disertakan dalam Ubuntu 22.04, Debian 12, Fedora 36 dan versi yang lebih baharu. Jika aplikasi dibuka tetapi lagu tidak dapat dimainkan, pasang pemalam GStreamer, contohnya pada Ubuntu atau Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Di manakah data saya disimpan?

Tetapan dan cache lagu disimpan dalam folder data aplikasi sistem anda, di bawah nama `app.beatra.desktop`:

| Sistem | Tetapan | Cache lagu |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` dan `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Maklumat log masuk anda disimpan dalam stor kelayakan selamat sistem: Keychain pada macOS, Credential Manager pada Windows, dan Secret Service (GNOME Keyring atau KWallet) pada Linux.

### Bagaimana untuk membuang semuanya?

1. **Tetapan → Akaun → Log keluar**.
2. **Tetapan → Storan → Kosongkan cache**.
3. Nyahpasang Beatra mengikut cara biasa sistem anda.
4. Padamkan folder `app.beatra.desktop` yang disenaraikan di atas.

### Bagaimana untuk melaporkan pepijat?

Gunakan **Tetapan → Penyelesaian masalah → Laporkan masalah**: ia membuka isu GitHub dengan sistem dan versi Beatra anda sudah diisi. Atau buka isu di [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Nyatakan sistem anda, versi Beatra (dipaparkan dalam **Tetapan → Perihal**) dan apa yang anda lakukan sebelum masalah itu berlaku.

Masalah keselamatan tidak patut dilaporkan dalam isu awam. Laporkan secara peribadi seperti yang diterangkan dalam [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
