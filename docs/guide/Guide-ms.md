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

Muat turun fail untuk sistem anda dari [halaman Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| Sistem | Fail |
|---|---|
| Windows | Pemasang `.exe` (atau `.msi` jika anda lebih suka) |
| macOS, Apple silicon (M1 dan seterusnya) | `.dmg` yang namanya mengandungi `aarch64` |
| macOS, Intel | `.dmg` yang namanya mengandungi `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) atau `.rpm` (Fedora) |

**macOS.** Binaan Beatra mungkin belum dinotarikan oleh Apple. Jika macOS menyatakan aplikasi tidak boleh dibuka, klik kanan (atau Control-klik) Beatra dalam folder Applications dan pilih "Open", kemudian sahkan. Cara lain: pergi ke "System Settings → Privacy & Security" dan klik "Open Anyway". Langkah ini hanya perlu dibuat sekali.

**Windows.** Jika SmartScreen memaparkan "Windows protected your PC", klik "More info", kemudian "Run anyway".

**AppImage pada Linux.** Jadikan fail itu boleh dilaksanakan sebelum menjalankannya:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Senarai Main**, **Lagu yang Disukai** dan **Baru Dimainkan** terletak dalam **Pustaka**. Senarai main dicipta di beatra.app atau dalam Discord.
- **Baris gilir**: gunakan **Main seterusnya** atau **Tambah ke baris gilir** pada mana-mana lagu. **Rawak** dan **Ulang** ada pada bar pemain.
- **Radio**: apabila baris gilir habis, radio meneruskan dengan lagu cadangan. Anda juga boleh memulakannya daripada sebuah lagu dengan **Mulakan radio**. Radio mengutamakan lagu yang tempo dan kuncinya bersambung lancar daripada lagu sebelumnya.
- **Lirik**: dipaparkan untuk lagu yang mempunyainya, dan disegerakkan mengikut masa jika ada.
- **Sedang dimainkan**: buka paparan skrin penuh tetingkap daripada bar pemain.
- **Pemain mini**: tetingkap kecil apabila anda mahu muzik tidak mengganggu kerja. Hidupkan **Kekalkan pemain mini di atas** dalam **Tetapan → Umum** supaya ia sentiasa berada di atas tetingkap lain.
- **Kekunci media** pada papan kekunci berfungsi, begitu juga kawalan main semasa sistem anda (contohnya Control Center pada macOS atau paparan media pada Windows).
- **Ikon dulang sistem / bar menu**: jika **Terus bermain apabila tetingkap ditutup** dihidupkan, menutup tetingkap tidak menghentikan muzik dan Beatra kekal dalam dulang sistem atau bar menu. Pilih **Tunjukkan Beatra** atau **Keluar Beatra** daripada ikon itu.
- **Pemberitahuan**: hidupkan **Tunjukkan pemberitahuan apabila lagu bertukar** jika anda mahu dimaklumkan setiap kali lagu baharu bermula.
- **Buka Beatra apabila anda log masuk** memulakan aplikasi bersama komputer anda.

![Senarai main dalam Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Bunyi

Semua tetapan ini ada dalam **Tetapan → Audio**.

- **Normalkan kelantangan** memainkan setiap lagu pada tahap kenyaringan yang hampir sama, jadi anda tidak perlu melaraskan kelantangan antara lagu.
- **Crossfade** mengadunkan satu lagu ke lagu seterusnya, dari 0 hingga 12 saat. Pada 0 ia memaparkan **Mati (tanpa jeda)**: lagu bersambung tanpa jeda dan tanpa bertindih.
- **Penyama** mempunyai 10 jalur. Pilih **Pratetap** (**Rata**, **Tingkatkan bes**, **Tingkatkan trebel**, **Vokal**, **Elektronik**, **Akustik**) atau laraskan jalur sendiri, dan pratetap akan bertukar kepada **Tersuai**. Apabila anda menaikkan jalur, Beatra merendahkan tahap keseluruhan secara automatik supaya bunyi tidak pecah.

**Tempo (BPM) dan kunci muzik.** Semasa lagu dimainkan, Beatra mengukur tempo dan kunci muziknya dalam komputer anda. Ia mendengar kira-kira 30 saat audio, bermula selepas 20 saat pertama. Hasilnya dipaparkan dalam paparan sedang dimainkan (contohnya "120 BPM · A minor"). Hanya nombor ini dihantar kepada Beatra, bukan audio, dan nombor ini membantu radio dan cadangan memilih lagu yang sesuai antara satu sama lain.

## Cache luar talian

Lagu yang anda mainkan disimpan dalam komputer supaya ia bermula serta-merta dan boleh dimainkan di luar talian. Dalam **Tetapan → Storan → Cache luar talian**, anda memilih berapa banyak ruang yang boleh digunakan: 1, 2, 5 atau 10 GB. Apabila had dicapai, lagu yang paling lama tidak dimainkan dibuang dahulu.

Bahagian yang sama menunjukkan ruang yang digunakan dan jumlah lagu yang disimpan. **Kosongkan cache** membuang semua lagu yang disimpan sekali gus. Tiada perkara lain yang terjejas; lagu hanya akan dimuat turun semula apabila anda memainkannya lagi.

## Kemas kini

**Kemas kini secara automatik** dihidupkan secara lalai. Versi baharu dimuat turun di latar belakang, disemak berdasarkan tandatangan digital projek sebelum dipasang, dan digunakan pada kali seterusnya Beatra dibuka. Apabila kemas kini sedia, anda boleh menekan **Mulakan semula** untuk menggunakannya sekarang, atau **Kemudian**.

- Untuk mematikannya, pergi ke **Tetapan → Kemas kini** dan matikan **Kemas kini secara automatik**.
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
- Sekali seminit: ID pemasangan tanpa nama (nilai rawak yang tidak dikaitkan dengan akaun anda), versi aplikasi dan jenis sistem pengendalian (Windows, macOS atau Linux). Ini hanya digunakan untuk mengira jumlah pemasangan dan berapa banyak aplikasi yang sedang dalam talian.
- Semakan kemas kini ke GitHub.
- Semakan pengumuman, yang menyertakan versi aplikasi, sistem pengendalian dan bahasa supaya notis yang betul dipaparkan.

Tiada iklan dan tiada analitik pihak ketiga. Baca [Dasar Privasi](https://beatra.app/privacy) penuh dan [Terma Penggunaan](https://beatra.app/terms).

## Premium

Premium dibeli di laman web, bukan dalam aplikasi. **Tetapan → Akaun → Dapatkan Premium** membuka beatra.app. Pelan anda dipaparkan dalam **Tetapan → Akaun** di sebelah nama anda.

## Penyelesaian masalah dan soalan lazim

### Lagu tidak dapat dimainkan atau berhenti di tengah jalan

Cuba lagu lain dan semak sambungan anda. Lagu datang daripada sumber pihak ketiga, jadi lagu tertentu mungkin tidak lagi tersedia. Jika masalah berulang pada lagu yang sama, sila laporkan (lihat di bawah).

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

Buka isu di [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Nyatakan sistem anda, versi Beatra (dipaparkan dalam **Tetapan → Perihal**) dan apa yang anda lakukan sebelum masalah itu berlaku.

Masalah keselamatan tidak patut dilaporkan dalam isu awam. Laporkan secara peribadi seperti yang diterangkan dalam [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
