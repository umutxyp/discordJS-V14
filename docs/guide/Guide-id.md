# Panduan pengguna Beatra

Panduan ini menjelaskan cara memasang Beatra, masuk ke akun, dan pengaturan yang paling sering dicari. Label yang ditulis **tebal** sama persis dengan teks yang muncul di aplikasi.

## Apa itu Beatra

Beatra adalah aplikasi desktop untuk koleksi [Beatra](https://beatra.app) Anda. Playlist, lagu yang disukai, riwayat putar, dan radionya sama dengan yang Anda pakai di web dan di Discord.

Bedanya dengan pemutar web: lagu yang Anda putar disimpan di komputer. Hasilnya kualitas lebih baik, lagu langsung mulai, dan lagu yang pernah diputar tetap bisa didengar saat Anda offline.

Beatra berjalan di:

- Windows 10 dan 11
- macOS 10.14.6 (Mojave) atau yang lebih baru
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 atau yang lebih baru (distribusi apa pun yang memiliki WebKitGTK 4.1)

![Layar beranda Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Pemasangan

Unduh Beatra dari [beatra.app/desktop](https://beatra.app/desktop): tombol di sana akan memilih file yang tepat untuk komputer Anda. Jika ingin memilih file sendiri, semuanya tersedia di [halaman Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| Sistem | File |
|---|---|
| Windows | Penginstal `.exe` (atau `.msi` jika lebih suka) |
| macOS, Apple silicon (M1 dan seterusnya) | `.dmg` yang namanya mengandung `arm64` |
| macOS, Intel | `.dmg` yang namanya mengandung `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) atau `.rpm` (Fedora) |

**macOS.** Beatra ditandatangani dan dinotarisasi oleh Apple: buka file `.dmg`, seret Beatra ke folder Aplikasi, lalu jalankan seperti aplikasi lainnya.

**Windows.** Jika SmartScreen menampilkan "Windows melindungi PC Anda", klik **Info selengkapnya**, lalu **Tetap jalankan**.

**AppImage di Linux.** Jadikan file dapat dieksekusi sebelum menjalankannya:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Masuk

1. Klik **Lanjutkan dengan Discord**. Browser akan terbuka di beatra.app.
2. Setujui proses masuk di sana.
3. Kembali ke Beatra. Aplikasi akan mendeteksi bahwa Anda sudah masuk.

Proses masuk berlangsung di beatra.app melalui browser, jadi kata sandi Discord Anda tidak pernah sampai ke aplikasi.

Jika Anda menutup tab browser atau menekan Batal di situs, Beatra berhenti menunggu dan memberi tahu apa yang terjadi. Aplikasi tidak akan menunggu tanpa akhir. Jika tab tertutup tanpa sengaja, gunakan **Buka browser lagi** di aplikasi. Anda juga bisa menekan **Batal** di aplikasi kapan saja.

Untuk keluar, buka **Pengaturan → Akun** lalu klik **Keluar**. Jika Anda keluar dari semua perangkat lewat situs web, aplikasi desktop juga ikut keluar.

![Layar sambutan dengan tombol Lanjutkan dengan Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Memutar musik

- **Cari** untuk menemukan lagu dan artis. Anda juga bisa mengetik suasana hati, misalnya "perjalanan malam saat hujan".
- **Playlist**, **Lagu yang Disukai**, dan **Baru Diputar** ada di **Koleksi**. Buat playlist dengan tombol **+** di samping **Playlist kamu** di bilah samping (atau di beatra.app dan di Discord; playlist-nya tetap sama). Di dalam playlist, Anda bisa mengurutkan lagu dengan mengklik judul kolom, mengetik di **Filter**, memilih beberapa lagu sekaligus (Shift-klik atau Ctrl/⌘-klik), dan menyeret lagu di playlist Anda sendiri untuk mengubah urutannya. Seret lagu ke sebuah playlist di bilah samping untuk menambahkannya.
- **Antrean**: gunakan **Putar berikutnya** atau **Tambahkan ke antrean** pada lagu mana pun. Buka antrean dari bilah pemutar: di sana ada **Berikutnya di antrean** (lagu yang Anda tambahkan), **Berikutnya dari** daftar yang Anda putar, **Putar otomatis**, dan **Riwayat** sesi ini. Seret lagu untuk mengubah urutannya. **Acak** dan **Ulangi** ada di bilah pemutar.
- **Diputar dari**: antrean dan tampilan sedang diputar menunjukkan asal musik yang sedang diputar (playlist, artis, mix, atau pencarian); klik untuk kembali ke sana.
- **Radio**: saat antrean habis, radio melanjutkan dengan lagu rekomendasi. Anda juga bisa memulainya dari sebuah lagu dengan **Mulai radio**. Radio mengutamakan lagu yang tempo dan nadanya menyambung dengan lagu sebelumnya.
- **Lirik**: tampil untuk lagu yang memilikinya, dan tersinkron dengan waktu jika tersedia. Klik sebuah baris untuk melompat ke bagian itu. Jika lirik muncul terlalu cepat atau terlambat, gunakan **Sinkronisasi** (−0,5 dtk / +0,5 dtk, atau tombol **[** dan **]**) untuk menggesernya khusus untuk lagu itu.
- **Sedang diputar**: buka tampilan satu jendela penuh dari bilah pemutar.
- **Pemutar mini**: jendela kecil saat Anda ingin musik tidak menghalangi; jendela ini juga menampilkan baris lirik yang sedang dinyanyikan. Aktifkan **Pemutar mini selalu di atas** di **Pengaturan → Umum** agar jendela itu tetap di atas jendela lain.
- **Timer tidur**: tombol bulan di bilah pemutar menghentikan musik setelah 15 hingga 90 menit atau di akhir lagu, dengan suara yang memudar perlahan.
- **Pintasan keyboard**: tekan ⌘/ (macOS) atau Ctrl+/ (Windows, Linux) untuk melihat semuanya. Dengan **Pintasan global** di **Pengaturan → Umum**, Anda bisa memutar, menjeda, dan melewati lagu meskipun aplikasi lain sedang aktif.
- **Mengikuti artis**: tekan **Ikuti** di halaman artis. **Diikuti** di bilah samping menampilkan artis-artis tersebut beserta album, single, dan EP baru mereka, **Baru dari artis yang kamu ikuti** muncul di Beranda, dan Beatra menampilkan satu notifikasi saat ada rilisan baru (matikan di **Pengaturan → Umum**: **Tampilkan notifikasi saat artis yang kamu ikuti merilis sesuatu yang baru**).
- **Tautan dari situs web**: di beatra.app, tombol **Buka di Beatra Desktop** pada halaman lagu, artis, atau playlist akan membukanya langsung di aplikasi.
- **Tombol media** di keyboard berfungsi, begitu juga kontrol pemutaran bawaan sistem (misalnya Pusat Kontrol di macOS atau panel media di Windows).
- **Ikon baki sistem / bilah menu**: jika **Tetap memutar saat jendela ditutup** aktif, menutup jendela tidak menghentikan musik dan Beatra tetap ada di baki sistem atau bilah menu. Pilih **Tampilkan Beatra** atau **Keluar dari Beatra** dari ikon tersebut.
- **Notifikasi**: aktifkan **Tampilkan notifikasi saat lagu berganti** jika ingin diberi tahu setiap kali lagu baru mulai.
- **Buka Beatra saat login** menjalankan aplikasi bersamaan dengan komputer.

![Sebuah playlist di Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Rekap dengarmu

Buka **Rekap dengarmu** di bilah samping untuk melihat aktivitas mendengarkan Anda selama **30 hari terakhir** atau **12 bulan terakhir**: menit didengarkan, jumlah pemutaran, jumlah lagu berbeda, jam favorit Anda (menurut zona waktu komputer Anda), artis teratas, dan lagu teratas Anda. Klik artis untuk membuka halamannya, putar sebuah lagu, atau **Putar** semuanya. Beatra menyimpan riwayat dengar selama setahun, jadi angka untuk akun yang lebih baru dimulai dari hari pertamanya, dan halaman itu akan memberi tahu Anda.

Di bagian **Ringkasan**, Anda bisa membuat ringkasan: cerita tentang 90 hari terakhir Anda, dengan beberapa baris tentang selera musik Anda yang ditulis oleh AI, sama seperti di beatra.app. **Buka** menampilkannya di situs web, dan **Salin tautan** menyalin alamatnya untuk dibagikan. Ringkasan adalah tautan publik: siapa pun yang memiliki tautannya bisa melihatnya. Dengan Premium, Anda bisa menjadikannya pribadi (**Jadikan pribadi**, atau **Pribadi** sebelum membuatnya). **Hapus** menghapus sebuah ringkasan, dan tautannya tidak lagi berfungsi. Jumlah ringkasan yang bisa Anda buat bergantung pada paket Anda.

## Undang teman

Di **Pengaturan → Akun → Undang teman**, Anda akan menemukan tautan undangan milik Anda sendiri (beatra.app/desktop?invite=…). Tekan **Salin tautan** lalu kirimkan ke teman. Saat seseorang masuk ke Beatra di komputernya untuk pertama kali setelah membuka tautan Anda, ia dihitung di **Teman yang bergabung**; **Masih mendengarkan** menghitung mereka yang masih memakai aplikasi seminggu kemudian. Hanya angka-angka ini yang ditampilkan: Anda tidak bisa melihat siapa yang bergabung, dan tidak ada hadiah untuk mengundang.

## Mengimpor playlist dari aplikasi lain

Klik **Impor playlist** (di samping **+** di bawah **Playlist kamu**, di halaman **Playlist**, atau di **Cari**), lalu tempel tautan atau pilih file:

- **YouTube dan YouTube Music**: tempel tautan playlist. Playlist publik dan tidak publik (unlisted) bisa diimpor.
- **Spotify, Deezer, dan Apple Music**: tempel tautan playlist atau album (Bagikan → Salin tautan). Playlist-nya harus publik. Melalui tautan, Spotify hanya memberikan 100 lagu pertama dari sebuah playlist: untuk playlist yang lebih panjang, gunakan file (lihat di bawah).
- **Spotify**: ekspor playlist sebagai CSV dengan **Exportify**, atau gunakan file `Playlist1.json` / `YourLibrary.json` dari data akun Spotify Anda. Kedua tautannya ada di jendela impor.
- **Apple Music dan iTunes**: ekspor playlist (sebagai teks atau XML) dari aplikasi Musik di komputer, lalu pilih file tersebut.
- **Aplikasi lain**: file M3U/M3U8 dan teks biasa berisi satu "Artis - Judul" per baris.

Beatra mencari setiap lagu dari komputer Anda dan menampilkan hasilnya. Periksa lagu di **Perlu dicek**, pilih versi yang tepat atau hapus lagunya, lalu simpan semuanya sebagai playlist baru, tambahkan ke salah satu playlist Anda, atau langsung **Putar sekarang**. Tidak ada yang disimpan sampai Anda memilihnya.

## File musik Anda sendiri

Buka **File lokal** di bilah samping lalu pilih **Tambah folder**, atau buka **Pengaturan → File lokal**. Beatra memutar file MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV, dan AIFF dengan pemutar, equalizer, dan crossfade yang sama, serta menampilkannya per lagu, album, atau artis. File Opus belum bisa diputar.

File Anda tetap di komputer Anda: nama, tag, dan sampulnya tidak pernah dikirim ke mana pun. File ini tidak bisa ditambahkan ke playlist Beatra atau disukai, karena keduanya tersimpan di akun Anda.

## Suara

Semua pengaturan ini ada di **Pengaturan → Audio**.

- **Normalisasi volume** memutar setiap lagu dengan tingkat kekerasan yang mirip, jadi Anda tidak perlu mengatur volume di setiap pergantian lagu.
- **Crossfade** menyambungkan satu lagu ke lagu berikutnya secara bertahap, dari 0 hingga 12 detik. Pada 0 akan tertulis **Mati (tanpa jeda)**: lagu berganti tanpa jeda dan tanpa tumpang tindih.
- **Equalizer** memiliki 10 band. Pilih **Preset** (**Datar**, **Penguat bass**, **Penguat treble**, **Vokal**, **Elektronik**, **Akustik**) atau geser band sendiri, dan preset akan berubah menjadi **Kustom**. Saat Anda menaikkan band, Beatra otomatis menurunkan level keseluruhan agar suara tidak pecah. Fitur ini aktif secara default (datar, jadi suara dibiarkan apa adanya), dan tombol **Equalizer** di bilah pemutar membuka sakelar, preset, dan band yang sama langsung di sana, tanpa perlu ke Pengaturan.

**Tempo (BPM) dan nada dasar.** Saat lagu diputar, Beatra mengukur tempo dan nada dasarnya di komputer Anda. Yang dianalisis sekitar 30 detik audio, dimulai setelah 20 detik pertama. Hasilnya tampil di tampilan sedang diputar (misalnya "120 BPM · A minor"). Hanya angka-angka ini yang dikirim ke Beatra, tidak pernah audionya, dan angka ini membantu radio dan rekomendasi memilih lagu yang cocok satu sama lain.

Di **Pengaturan → Audio** juga ada **Perangkat output** untuk memilih ke mana suara dikirim (speaker, headphone, antarmuka audio). Jika perangkat itu dicabut, Beatra memutar lewat perangkat bawaan sistem dan beralih kembali saat perangkat itu tersambung lagi.

## Tampilan

Di **Pengaturan → Tampilan**:

- **Tema**: **Gelap**, **Terang**, atau **Sistem** (mengikuti komputer Anda; ini pilihan bawaan).
- **Warna aksen**: delapan warna, atau **Dari sampul**, yang mengambil warna dari sampul lagu yang sedang diputar.
- **Daftar ringkas**: baris lagu lebih pendek, sehingga lebih banyak lagu muat di layar.
- **Gerakan sampul**: cara sampul besar bergerak di tampilan Sedang diputar: **Diam**, **Denyut**, atau **Pendar** (keduanya mengikuti ketukan musik), atau **Piringan hitam** (sampul berputar seperti piringan hitam selama musik diputar). Tombol kilau di samping sampul juga bisa berpindah di antara pilihan itu.

## Integrasi

Di **Pengaturan → Integrasi**:

- **ListenBrainz**: tempel token pengguna Anda dari listenbrainz.org untuk mencatat lagu yang Anda dengarkan. Token hanya disimpan di penyimpanan kredensial aman milik sistem. Anda bisa menonaktifkan **Kirim riwayat dengar saya** kapan saja, atau memutuskan sambungan.
- **Last.fm** (jika tersedia): tekan **Hubungkan**, izinkan Beatra di last.fm melalui browser, dan Beatra akan melakukan scrobble atas lagu yang Anda dengarkan (lagu yang lebih dari 30 detik, setelah Anda mendengarkan separuhnya atau empat menit). Kata sandi Last.fm Anda tidak pernah diminta; server Beatra hanya menyimpan nama pengguna Anda dan kunci sesi terenkripsi. Anda bisa menonaktifkan **Scrobble riwayat dengar saya** kapan saja, atau memutuskan sambungan.
- **File lagu yang sedang diputar**: untuk OBS dan aplikasi streaming lainnya. Pilih sebuah folder, dan Beatra akan terus memperbarui `now-playing.txt` (dengan format yang Anda tentukan, misalnya `{artist} - {title}`), `now-playing.json`, dan gambar sampul di sana.
- **Discord**: **Tampilkan di Discord** di **Pengaturan → Umum** menampilkan lagu yang sedang diputar di profil Discord Anda, lengkap dengan tombol agar orang lain bisa ikut mendengarkan di Beatra. Untuk file musik Anda sendiri, yang terlihat hanya bahwa Anda sedang mendengarkan musik sendiri, tanpa nama filenya, kecuali Anda mengaktifkan **Tampilkan juga file milikku** tepat di bawahnya. Saat musik dijeda, lagunya tampil sebagai dijeda.

## Cache offline

Lagu yang Anda putar disimpan di komputer agar langsung mulai dan bisa diputar offline. Di **Pengaturan → Penyimpanan → Cache offline**, Anda menentukan berapa banyak ruang yang boleh dipakai: 1, 2, 5, 10, 20, atau 50 GB (ukuran terbesar bergantung pada paket Anda). Jika batasnya tercapai, lagu yang paling lama tidak diputar dihapus lebih dulu. Berapa pun ukuran yang Anda pilih, Beatra selalu menyisakan setidaknya 2 GB ruang kosong di disk.

Tanpa koneksi internet, Beatra tetap terbuka dalam keadaan masuk dan menampilkan **Kamu sedang offline** di bagian atas. Lagu yang pernah Anda putar dan file Anda sendiri tetap bisa diputar; lagu yang tidak tersimpan dilewati. Koleksi, playlist, dan halaman yang pernah Anda buka tampil seperti terakhir kali Anda lihat, dan pencarian mencari di sana serta di file Anda sendiri. Lagu yang Anda putar saat offline disimpan beserta waktu pemutarannya dan ditambahkan ke riwayat serta ke Last.fm atau ListenBrainz saat koneksi kembali (hingga seminggu). Menyukai lagu dan mengubah playlist memerlukan koneksi.

Bagian yang sama menunjukkan ruang yang terpakai dan jumlah lagu yang tersimpan. **Hapus cache** menghapus semua lagu tersimpan sekaligus. Tidak ada hal lain yang terpengaruh; lagu hanya akan diunduh lagi saat Anda memutarnya berikutnya.

## Pembaruan

**Perbarui otomatis** aktif secara bawaan. Versi baru diunduh di latar belakang, diperiksa dengan tanda tangan digital proyek sebelum dipasang, dan dipakai saat Beatra dibuka berikutnya. Saat pembaruan siap, Anda bisa menekan **Mulai ulang** untuk langsung memakainya, atau **Nanti**.

- Untuk menonaktifkannya, buka **Pengaturan → Pembaruan** dan matikan **Perbarui otomatis**.
- Saat **Perbarui otomatis** dimatikan, Beatra tetap memberi tahu jika ada versi baru: **Perbarui sekarang** mengunduhnya, sedangkan **Nanti** menyembunyikan pemberitahuan sampai versi berikutnya.
- Jika Anda memasang Beatra lewat Flatpak, Scoop, atau paket distribusi Linux Anda, pembaruannya datang dari sana, dan **Pengaturan → Pembaruan** menyebutkannya.
- **Periksa pembaruan** langsung memeriksa saat itu juga.
- Jika pembaruan gagal, Beatra menampilkan **Coba lagi** dan tautan ke **Halaman unduhan**, tempat Anda bisa mengunduh versi terbaru secara manual.

## Pengumuman

Jika ada gangguan layanan atau kabar penting, Beatra menampilkan pemberitahuan singkat di bagian atas jendela. Kadang juga disertai notifikasi sistem. Anda bisa menutup pemberitahuan itu setelah membacanya.

## Bahasa

Beatra dibuka dalam bahasa komputer Anda jika bahasa itu termasuk 30 bahasa yang didukung; jika tidak, aplikasi memakai bahasa Inggris. Untuk mengubahnya, buka **Pengaturan → Umum → Bahasa**. **Sistem** berarti "mengikuti bahasa komputer".

## Privasi secara singkat

Data yang keluar dari komputer Anda:

- Proses masuk, yang berlangsung melalui beatra.app.
- Aktivitas koleksi dan pemutaran Anda (lagu yang disukai, perubahan playlist, riwayat putar), sama seperti di pemutar web.
- Angka tempo dan nada dasar dari lagu yang Anda putar.
- Saat Anda membuka **Rekap dengarmu**: selisih zona waktu Anda dari UTC, agar jam favorit Anda sesuai dengan waktu setempat.
- Sekali per menit: ID instalasi anonim (nilai acak yang tidak terhubung dengan akun Anda), versi aplikasi, dan jenis sistem operasi (Windows, macOS, atau Linux). Ini hanya dipakai untuk menghitung jumlah instalasi dan berapa banyak aplikasi yang sedang online.
- Pemeriksaan pembaruan ke GitHub.
- Pemeriksaan pengumuman, yang menyertakan versi aplikasi, sistem operasi, dan bahasa agar pemberitahuan yang tepat ditampilkan.

- Hanya jika Anda mengaktifkannya: lagu yang Anda dengarkan, ke ListenBrainz.
- Saat Anda mengikuti artis: artis mana saja, ke beatra.app, untuk menampilkan rilisan baru mereka.
- Hanya jika Anda menghubungkan Last.fm: lagu yang Anda dengarkan, melalui beatra.app ke Last.fm.
- Saat Anda mengimpor playlist: judul lagu dan nama artisnya, ke YouTube, untuk menemukan lagu-lagunya. Saat Anda mengimpor dari tautan Spotify, Deezer, atau Apple Music, aplikasi membaca daftarnya langsung dari layanan tersebut, tanpa akun.

File musik Anda sendiri tidak pernah keluar dari komputer Anda. Tidak ada analitik pihak ketiga. Pengguna akun gratis mungkin mendengar pengumuman suara singkat di antara lagu; di Premium tidak ada. Baca [Kebijakan Privasi](https://beatra.app/privacy) lengkap dan [Ketentuan Penggunaan](https://beatra.app/terms).

## Premium

Premium dibeli di situs web, bukan di aplikasi. **Pengaturan → Akun → Dapatkan Premium** akan membuka beatra.app. Paket Anda tampil di **Pengaturan → Akun** di samping nama Anda.

## Pemecahan masalah dan FAQ

### Lagu tidak mau diputar atau berhenti di tengah

Coba lagu lain dan periksa koneksi Anda. Lagu berasal dari sumber pihak ketiga, jadi lagu tertentu bisa saja menjadi tidak tersedia. Jika masalah terus terjadi pada lagu yang sama, laporkan (lihat di bawah).

### Pencarian tidak menemukan apa pun

Beatra mencari di YouTube tanpa masuk akun, dan untuk beberapa kata YouTube meminta verifikasi usia sebelum menampilkan hasil. Jika itu mungkin penyebabnya, Beatra memberi tahu Anda. Coba kata lain, atau tempel tautan YouTube lagunya di kotak pencarian untuk memutarnya.

### "Proses masuk tidak selesai"

Coba lagi. Pastikan Anda sudah mengatur browser bawaan dan browser itu terbuka saat Anda mengklik **Lanjutkan dengan Discord**. Jika tab tertutup, gunakan **Buka browser lagi**.

### Aplikasi tidak mau berjalan di Linux

Beatra membutuhkan WebKitGTK 4.1, yang sudah ada di Ubuntu 22.04, Debian 12, Fedora 36, dan versi yang lebih baru. Jika aplikasi terbuka tetapi lagu tidak bisa diputar, pasang plugin GStreamer, misalnya di Ubuntu atau Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Di mana data saya disimpan?

Pengaturan dan cache lagu disimpan di folder data aplikasi milik sistem, dengan nama `app.beatra.desktop`:

| Sistem | Pengaturan | Cache lagu |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` dan `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Data masuk Anda disimpan di penyimpanan kredensial aman milik sistem: Keychain di macOS, Credential Manager di Windows, dan Secret Service (GNOME Keyring atau KWallet) di Linux.

### Bagaimana cara menghapus semuanya?

1. **Pengaturan → Akun → Keluar**.
2. **Pengaturan → Penyimpanan → Hapus cache**.
3. Hapus instalasi Beatra dengan cara biasa di sistem Anda.
4. Hapus folder `app.beatra.desktop` yang tercantum di atas.

### Bagaimana cara melaporkan bug?

Gunakan **Pengaturan → Pemecahan masalah → Laporkan masalah**: menu ini membuka laporan baru di GitHub dengan sistem dan versi Beatra Anda yang sudah terisi. Atau buat laporan di [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Sertakan sistem operasi Anda, versi Beatra (terlihat di **Pengaturan → Tentang**), dan apa yang Anda lakukan sebelum masalah muncul.

Masalah keamanan jangan dilaporkan di issue publik. Laporkan secara pribadi sesuai petunjuk di [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
