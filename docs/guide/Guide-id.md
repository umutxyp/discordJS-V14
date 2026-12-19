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

Unduh file untuk sistem Anda dari [halaman Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| Sistem | File |
|---|---|
| Windows | Penginstal `.exe` (atau `.msi` jika lebih suka) |
| macOS, Apple silicon (M1 dan seterusnya) | `.dmg` yang namanya mengandung `aarch64` |
| macOS, Intel | `.dmg` yang namanya mengandung `x64` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) atau `.rpm` (Fedora) |

**macOS.** Build Beatra mungkin belum dinotarisasi oleh Apple. Jika macOS mengatakan aplikasi tidak dapat dibuka, klik kanan (atau Control-klik) Beatra di folder Aplikasi, pilih **Buka**, lalu konfirmasi. Cara lain: buka **Pengaturan Sistem → Privasi & Keamanan**, lalu klik **Tetap Buka**. Langkah ini cukup dilakukan sekali.

**Windows.** Jika SmartScreen menampilkan "Windows melindungi PC Anda", klik **Info selengkapnya**, lalu **Tetap jalankan**.

**AppImage di Linux.** Jadikan file dapat dieksekusi sebelum menjalankannya:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Playlist**, **Lagu yang Disukai**, dan **Baru Diputar** ada di **Koleksi**. Playlist dibuat di beatra.app atau di Discord.
- **Antrean**: gunakan **Putar berikutnya** atau **Tambahkan ke antrean** pada lagu mana pun. **Acak** dan **Ulangi** ada di bilah pemutar.
- **Radio**: saat antrean habis, radio melanjutkan dengan lagu rekomendasi. Anda juga bisa memulainya dari sebuah lagu dengan **Mulai radio**. Radio mengutamakan lagu yang tempo dan nadanya menyambung dengan lagu sebelumnya.
- **Lirik**: tampil untuk lagu yang memilikinya, dan tersinkron dengan waktu jika tersedia.
- **Sedang diputar**: buka tampilan satu jendela penuh dari bilah pemutar.
- **Pemutar mini**: jendela kecil saat Anda ingin musik tidak menghalangi. Aktifkan **Pemutar mini selalu di atas** di **Pengaturan → Umum** agar jendela itu tetap di atas jendela lain.
- **Tombol media** di keyboard berfungsi, begitu juga kontrol pemutaran bawaan sistem (misalnya Pusat Kontrol di macOS atau panel media di Windows).
- **Ikon baki sistem / bilah menu**: jika **Tetap memutar saat jendela ditutup** aktif, menutup jendela tidak menghentikan musik dan Beatra tetap ada di baki sistem atau bilah menu. Pilih **Tampilkan Beatra** atau **Keluar dari Beatra** dari ikon tersebut.
- **Notifikasi**: aktifkan **Tampilkan notifikasi saat lagu berganti** jika ingin diberi tahu setiap kali lagu baru mulai.
- **Buka Beatra saat login** menjalankan aplikasi bersamaan dengan komputer.

![Sebuah playlist di Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Suara

Semua pengaturan ini ada di **Pengaturan → Audio**.

- **Normalisasi volume** memutar setiap lagu dengan tingkat kekerasan yang mirip, jadi Anda tidak perlu mengatur volume di setiap pergantian lagu.
- **Crossfade** menyambungkan satu lagu ke lagu berikutnya secara bertahap, dari 0 hingga 12 detik. Pada 0 akan tertulis **Mati (tanpa jeda)**: lagu berganti tanpa jeda dan tanpa tumpang tindih.
- **Equalizer** memiliki 10 band. Pilih **Preset** (**Datar**, **Penguat bass**, **Penguat treble**, **Vokal**, **Elektronik**, **Akustik**) atau geser band sendiri, dan preset akan berubah menjadi **Kustom**. Saat Anda menaikkan band, Beatra otomatis menurunkan level keseluruhan agar suara tidak pecah.

**Tempo (BPM) dan nada dasar.** Saat lagu diputar, Beatra mengukur tempo dan nada dasarnya di komputer Anda. Yang dianalisis sekitar 30 detik audio, dimulai setelah 20 detik pertama. Hasilnya tampil di tampilan sedang diputar (misalnya "120 BPM · A minor"). Hanya angka-angka ini yang dikirim ke Beatra, tidak pernah audionya, dan angka ini membantu radio dan rekomendasi memilih lagu yang cocok satu sama lain.

## Cache offline

Lagu yang Anda putar disimpan di komputer agar langsung mulai dan bisa diputar offline. Di **Pengaturan → Penyimpanan → Cache offline**, Anda menentukan berapa banyak ruang yang boleh dipakai: 1, 2, 5, atau 10 GB. Jika batasnya tercapai, lagu yang paling lama tidak diputar dihapus lebih dulu.

Bagian yang sama menunjukkan ruang yang terpakai dan jumlah lagu yang tersimpan. **Hapus cache** menghapus semua lagu tersimpan sekaligus. Tidak ada hal lain yang terpengaruh; lagu hanya akan diunduh lagi saat Anda memutarnya berikutnya.

## Pembaruan

**Perbarui otomatis** aktif secara bawaan. Versi baru diunduh di latar belakang, diperiksa dengan tanda tangan digital proyek sebelum dipasang, dan dipakai saat Beatra dibuka berikutnya. Saat pembaruan siap, Anda bisa menekan **Mulai ulang** untuk langsung memakainya, atau **Nanti**.

- Untuk menonaktifkannya, buka **Pengaturan → Pembaruan** dan matikan **Perbarui otomatis**.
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
- Sekali per menit: ID instalasi anonim (nilai acak yang tidak terhubung dengan akun Anda), versi aplikasi, dan jenis sistem operasi (Windows, macOS, atau Linux). Ini hanya dipakai untuk menghitung jumlah instalasi dan berapa banyak aplikasi yang sedang online.
- Pemeriksaan pembaruan ke GitHub.
- Pemeriksaan pengumuman, yang menyertakan versi aplikasi, sistem operasi, dan bahasa agar pemberitahuan yang tepat ditampilkan.

Tidak ada iklan dan tidak ada analitik pihak ketiga. Baca [Kebijakan Privasi](https://beatra.app/privacy) lengkap dan [Ketentuan Penggunaan](https://beatra.app/terms).

## Premium

Premium dibeli di situs web, bukan di aplikasi. **Pengaturan → Akun → Dapatkan Premium** akan membuka beatra.app. Paket Anda tampil di **Pengaturan → Akun** di samping nama Anda.

## Pemecahan masalah dan FAQ

### Lagu tidak mau diputar atau berhenti di tengah

Coba lagu lain dan periksa koneksi Anda. Lagu berasal dari sumber pihak ketiga, jadi lagu tertentu bisa saja menjadi tidak tersedia. Jika masalah terus terjadi pada lagu yang sama, laporkan (lihat di bawah).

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

Buat laporan di [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Sertakan sistem operasi Anda, versi Beatra (terlihat di **Pengaturan → Tentang**), dan apa yang Anda lakukan sebelum masalah muncul.

Masalah keamanan jangan dilaporkan di issue publik. Laporkan secara pribadi sesuai petunjuk di [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
