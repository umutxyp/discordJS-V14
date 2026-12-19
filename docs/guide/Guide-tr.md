# Beatra kullanım kılavuzu

Bu kılavuz Beatra'nın kurulumunu, giriş yapmayı ve en çok aranan ayarları anlatır. **Kalın** yazılan ifadeler, uygulamada ekranda gördüğün etiketlerin birebir aynısıdır.

## Beatra nedir

Beatra, [Beatra](https://beatra.app) kitaplığının masaüstü uygulamasıdır. Çalma listelerin, beğendiğin şarkılar, dinleme geçmişin ve radyon, web'de ve Discord'da kullandıklarınla aynıdır.

Web oynatıcıdan asıl farkı şu: çaldığın şarkılar bilgisayarında saklanır. Bu sayede ses kalitesi daha yüksek olur, şarkılar anında başlar ve daha önce dinlediğin şarkılar internet yokken de çalmaya devam eder.

Beatra şu sistemlerde çalışır:

- Windows 10 ve 11
- macOS 10.14.6 (Mojave) veya daha yenisi
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 veya daha yenisi (WebKitGTK 4.1 bulunan her dağıtım)

![Beatra ana ekranı](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Kurulum

Sistemine uygun dosyayı [Sürümler sayfasından](https://github.com/umutxyp/beatra-player/releases/latest) indir.

| Sistem | Dosya |
|---|---|
| Windows | `.exe` kurulum dosyası (istersen `.msi`) |
| macOS, Apple silicon (M1 ve sonrası) | Adında `aarch64` geçen `.dmg` |
| macOS, Intel | Adında `x64` geçen `.dmg` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) veya `.rpm` (Fedora) |

**macOS.** Sürümler henüz Apple tarafından onaylanmış (notarize edilmiş) olmayabilir. macOS uygulamanın açılamayacağını söylerse, Uygulamalar klasöründe Beatra'ya sağ tıkla (veya Control tuşuyla tıkla), **Aç**'ı seç ve onayla. Diğer yol: **Sistem Ayarları → Gizlilik ve Güvenlik** bölümüne gidip **Yine de Aç**'a tıklamak. Bunu yalnızca bir kez yapman yeterli.

**Windows.** SmartScreen "Windows bilgisayarınızı korudu" uyarısı gösterirse **Ek bilgi**'ye, ardından **Yine de çalıştır**'a tıkla.

**Linux AppImage.** Çalıştırmadan önce dosyayı çalıştırılabilir yap:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## Giriş yapma

1. **Discord ile devam et**'e tıkla. Tarayıcın beatra.app üzerinde açılır.
2. Girişi orada onayla.
3. Beatra'ya geri dön. Uygulama girişi kendiliğinden algılar.

Giriş tarayıcında, beatra.app üzerinde yapılır; yani Discord şifren uygulamaya hiçbir zaman ulaşmaz.

Tarayıcı sekmesini kapatırsan ya da web sitesinde İptal'e basarsan Beatra beklemeyi bırakır ve ne olduğunu sana söyler, boş yere beklemez. Sekmeyi yanlışlıkla kapattıysan uygulamadaki **Tarayıcıyı yeniden aç** düğmesini kullan. Uygulamada istediğin an **İptal**'e de basabilirsin.

Çıkış yapmak için **Ayarlar → Hesap** bölümünü açıp **Çıkış yap**'a tıkla. Web sitesinden tüm cihazlardan çıkış yaparsan masaüstü uygulamasından da çıkış yapılmış olur.

![Discord ile devam et düğmesinin bulunduğu karşılama ekranı](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Müzik çalma

- **Ara** ile şarkı ve sanatçı bulursun. "Yağmurlu gecede araba yolculuğu" gibi bir ruh hâli de yazabilirsin.
- **Çalma listeleri**, **Beğendiğim şarkılar** ve **Son çalınanlar** **Kitaplık** içinde. Çalma listeleri beatra.app'te veya Discord'da oluşturulur.
- **Sıra**: herhangi bir şarkıda **Sıradaki yap** ya da **Sıraya ekle**'yi kullan. **Karıştır** ve **Tekrarla** oynatıcı çubuğunda.
- **Radyo**: sıran bittiğinde radyo önerilerle çalmaya devam eder. Bir şarkıdan **Radyoyu başlat** ile de açabilirsin. Radyo, temposu ve tonu bir öncekinden pürüzsüzce devam eden şarkıları tercih eder.
- **Sözler**: sözü olan şarkılarda gösterilir, mümkün olduğunda müzikle eş zamanlı akar.
- **Şu an çalıyor**: tam pencere görünümünü oynatıcı çubuğundan açarsın.
- **Mini oynatıcı**: müziğin göz önünde durmasını istemediğinde küçük bir pencere. Diğer pencerelerin üstünde kalması için **Ayarlar → Genel** altında **Mini oynatıcıyı her zaman üstte tut**'u aç.
- Klavyendeki **medya tuşları** çalışır; sistemin "şu an çalıyor" denetimleri de (örneğin macOS'ta Denetim Merkezi, Windows'ta medya katmanı) çalışır.
- **Sistem tepsisi / menü çubuğu simgesi**: **Pencere kapatıldığında çalmaya devam et** açıksa pencereyi kapattığında müzik çalmaya devam eder ve Beatra sistem tepsisinde ya da menü çubuğunda kalır. Simgeden **Beatra'yı göster** veya **Beatra'dan çık**'ı seçebilirsin.
- **Bildirimler**: her yeni şarkıda bildirim istiyorsan **Şarkı değiştiğinde bildirim göster**'i aç.
- **Oturum açtığında Beatra'yı başlat**, uygulamayı bilgisayarınla birlikte açar.

![Beatra'da bir çalma listesi](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Ses

Bunların hepsi **Ayarlar → Ses** altında.

- **Ses düzeyini dengele**, her şarkıyı benzer bir ses yüksekliğinde çalar; böylece şarkılar arasında sesi açıp kısmak zorunda kalmazsın.
- **Çapraz geçiş**, bir şarkıyı sonrakine 0 ile 12 saniye arasında karıştırarak geçirir. 0'da **Kapalı (boşluksuz)** yazar: şarkılar arada boşluk olmadan ve üst üste binmeden birbirini izler.
- **Ekolayzır** 10 bantlıdır. Bir **Hazır ayar** seç (**Düz**, **Bas güçlendirme**, **Tiz güçlendirme**, **Vokal**, **Elektronik**, **Akustik**) ya da bantları kendin ayarla; bu durumda hazır ayar **Özel** olur. Bantları yükselttiğinde Beatra genel seviyeyi otomatik olarak düşürür, böylece ses bozulmaz.

**Tempo (BPM) ve ton.** Bir şarkı çalarken Beatra temposunu ve müzikal tonunu senin bilgisayarında ölçer. İlk 20 saniyeden sonra başlayarak yaklaşık 30 saniyelik sesi dinler. Sonuç "Şu an çalıyor" görünümünde gösterilir (örneğin "120 BPM · A minör"). Beatra'ya yalnızca bu sayılar gönderilir, ses asla gönderilmez; bu sayılar radyonun ve önerilerin birbirine uyan şarkıları seçmesine yardımcı olur.

## Çevrimdışı önbellek

Çaldığın şarkılar anında başlasın ve internetsiz çalsın diye bilgisayarında saklanır. **Ayarlar → Depolama → Çevrimdışı önbellek** bölümünden bunun ne kadar yer kaplayabileceğini seçersin: 1, 2, 5 veya 10 GB. Sınıra ulaşıldığında en uzun süre önce çaldığın şarkılar ilk silinir.

Aynı bölüm ne kadar alanın kullanıldığını ve kaç şarkının saklandığını gösterir. **Önbelleği temizle**, saklanan tüm şarkıları tek seferde siler. Başka hiçbir şey etkilenmez; şarkılar bir dahaki çalışında yeniden indirilir.

## Güncellemeler

**Otomatik güncelle** varsayılan olarak açıktır. Yeni sürümler arka planda iner, kurulmadan önce projenin imzasıyla doğrulanır ve Beatra bir sonraki açılışında kullanılır. Güncelleme hazır olduğunda hemen geçmek için **Yeniden başlat**'a ya da **Sonra**'ya basabilirsin.

- Kapatmak için **Ayarlar → Güncellemeler** bölümüne gidip **Otomatik güncelle**'yi kapat.
- **Güncellemeleri denetle** hemen kontrol eder.
- Güncelleme başarısız olursa Beatra **Tekrar dene** düğmesini ve en son sürümü elle indirebileceğin **İndirme sayfası** bağlantısını gösterir.

## Duyurular

Bir kesinti ya da önemli bir haber olduğunda Beatra pencerenin üst kısmında kısa bir duyuru gösterir. Bazen sistem bildirimi de gönderir. Okuduktan sonra duyuruyu kapatabilirsin.

## Dil

Beatra, bilgisayarının dili desteklediği 30 dilden biriyse o dilde açılır; değilse İngilizce açılır. Değiştirmek için **Ayarlar → Genel → Dil** bölümünü aç. **Sistem**, "bilgisayarın dilini kullan" demektir.

## Kısaca gizlilik

Bilgisayarından dışarı çıkanlar:

- beatra.app üzerinden yapılan giriş.
- Kitaplık işlemlerin ve dinlemelerin (beğeniler, çalma listesi değişiklikleri, dinleme geçmişi), web oynatıcıda olduğu gibi.
- Çaldığın şarkıların tempo ve ton sayıları.
- Dakikada bir: anonim bir kurulum kimliği (hesabınla ilişkilendirilmeyen rastgele bir değer), uygulama sürümü ve işletim sistemi ailesi (Windows, macOS veya Linux). Bu yalnızca kurulum sayısını ve kaç uygulamanın çevrimiçi olduğunu saymak için kullanılır.
- GitHub'a yapılan güncelleme denetimleri.
- Doğru duyurunun gösterilmesi için uygulama sürümü, işletim sistemi ve dil bilgisini içeren duyuru denetimleri.

Reklam yok, üçüncü taraf analiz aracı yok. [Gizlilik Politikası](https://beatra.app/privacy)'nın ve [Kullanım Koşulları](https://beatra.app/terms)'nın tamamını okuyabilirsin.

## Premium

Premium uygulamadan değil, web sitesinden satın alınır. **Ayarlar → Hesap → Premium'a geç** beatra.app'i açar. Planın **Ayarlar → Hesap** bölümünde adının yanında görünür.

## Sorun giderme ve SSS

### Bir şarkı çalmıyor ya da yarıda kesiliyor

Başka bir şarkı dene ve bağlantını kontrol et. Şarkılar üçüncü taraf bir kaynaktan geldiği için belirli bir şarkı zamanla erişilemez hâle gelebilir. Aynı şarkıda sorun tekrarlanıyorsa lütfen bildir (aşağıya bak).

### "Giriş tamamlanamadı"

Tekrar dene. Varsayılan bir tarayıcı ayarlı olduğundan ve **Discord ile devam et**'e tıkladığında açıldığından emin ol. Sekme kapandıysa **Tarayıcıyı yeniden aç**'ı kullan.

### Uygulama Linux'ta açılmıyor

Beatra, Ubuntu 22.04, Debian 12, Fedora 36 ve sonrasında bulunan WebKitGTK 4.1'e ihtiyaç duyar. Uygulama açılıyor ama şarkılar çalmıyorsa GStreamer eklentilerini kur; örneğin Ubuntu veya Debian'da:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Verilerim nerede saklanıyor?

Ayarlar ve şarkı önbelleği, sistemin uygulama verisi klasörlerinde `app.beatra.desktop` adı altında tutulur:

| Sistem | Ayarlar | Şarkı önbelleği |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` ve `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Giriş bilgin sistemin güvenli kimlik bilgisi deposunda saklanır: macOS'ta Anahtar Zinciri, Windows'ta Kimlik Bilgileri Yöneticisi, Linux'ta Secret Service (GNOME Keyring veya KWallet).

### Her şeyi nasıl tamamen silerim?

1. **Ayarlar → Hesap → Çıkış yap**.
2. **Ayarlar → Depolama → Önbelleği temizle**.
3. Beatra'yı sisteminde her zaman yaptığın şekilde kaldır.
4. Yukarıda listelenen `app.beatra.desktop` klasörlerini sil.

### Bir hatayı nasıl bildiririm?

[GitHub Issues](https://github.com/umutxyp/beatra-player/issues) üzerinde bir kayıt aç. Sistemini, Beatra sürümünü (**Ayarlar → Hakkında** bölümünde yazar) ve sorun çıkmadan önce ne yaptığını ekle.

Güvenlik sorunları herkese açık kayıtlara yazılmamalı. Bunları [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) dosyasında anlatıldığı şekilde gizli olarak bildir.
