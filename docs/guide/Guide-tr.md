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

Beatra'yı [beatra.app/desktop](https://beatra.app/desktop) adresinden indir: oradaki düğme bilgisayarına uygun dosyayı kendisi seçer. Dosyayı kendin seçmek istersen hepsini [Sürümler sayfasında](https://github.com/umutxyp/beatra-player/releases/latest) bulabilirsin:

| Sistem | Dosya |
|---|---|
| Windows | `.exe` kurulum dosyası (istersen `.msi`) |
| macOS, Apple silicon (M1 ve sonrası) | Adında `arm64` geçen `.dmg` |
| macOS, Intel | Adında `x64` geçen `.dmg` |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) veya `.rpm` (Fedora) |

**macOS.** Beatra, Apple tarafından imzalanmış ve onaylanmıştır (notarize edilmiştir): `.dmg` dosyasını aç, Beatra'yı Uygulamalar klasörüne sürükle ve diğer uygulamalar gibi başlat.

**Windows.** SmartScreen "Windows bilgisayarınızı korudu" uyarısı gösterirse **Ek bilgi**'ye, ardından **Yine de çalıştır**'a tıkla.

**Linux AppImage.** Çalıştırmadan önce dosyayı çalıştırılabilir yap:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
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
- **Çalma listeleri**, **Beğenilen şarkılar** ve **Son çalınanlar** **Kitaplık** içinde. Yeni bir çalma listesini kenar çubuğunda **Çalma listelerin** başlığının yanındaki **+** ile oluşturursun (beatra.app'te ve Discord'da da oluşturabilirsin; hepsi aynı çalma listeleridir). Bir çalma listesinde sütun başlığına tıklayarak sıralayabilir, **Filtrele** alanına yazarak listeyi daraltabilir, birden fazla şarkı seçebilir (Shift ya da Ctrl/⌘ ile tıklayarak) ve kendi çalma listendeki şarkıları sürükleyerek yeniden dizebilirsin. Şarkıları bir çalma listesine eklemek için kenar çubuğundaki listenin üzerine sürükle.
- **Sıra**: herhangi bir şarkıda **Sıradaki olarak çal** ya da **Sıraya ekle**'yi kullan. Sırayı oynatıcı çubuğundan açtığında **Sıraya eklediklerin** (senin eklediğin şarkılar), başlattığın listede sırada olanlar (**Ardından**), **Otomatik çalma** ve bu oturumun **Geçmiş**'i görünür. Şarkıların yerini sürükleyerek değiştirebilirsin. **Karıştır** ve **Tekrarla** oynatıcı çubuğunda.
- **Çalma kaynağı**: sıra ve "Şu an çalıyor" görünümü, müziğin nereden çaldığını (bir çalma listesi, sanatçı, mix ya da arama) gösterir; oraya geri dönmek için üzerine tıkla.
- **Radyo**: sıran bittiğinde radyo önerilerle çalmaya devam eder. Bir şarkıdan **Radyoyu başlat** ile de açabilirsin. Radyo, temposu ve tonu bir öncekinden pürüzsüzce devam eden şarkıları tercih eder.
- **Sözler**: sözü olan şarkılarda gösterilir, mümkün olduğunda müzikle eş zamanlı akar. Bir satıra tıklarsan şarkı o yere atlar. Sözler müziğin önünde ya da gerisinde kalıyorsa **Zamanlama** ile (−0,5 sn / +0,5 sn ya da **[** ve **]** tuşları) o şarkı için kaydırabilirsin.
- **Şu an çalıyor**: tam pencere görünümünü oynatıcı çubuğundan açarsın.
- **Mini oynatıcı**: müziğin göz önünde durmasını istemediğinde küçük bir pencere; o an söylenen söz satırını da gösterir. Diğer pencerelerin üstünde kalması için **Ayarlar → Genel** altında **Mini oynatıcıyı her zaman üstte tut**'u aç.
- **Uyku zamanlayıcısı**: oynatıcı çubuğundaki ay düğmesi, müziği 15 ila 90 dakika sonra ya da şarkı bitince sesi yavaşça kısarak durdurur.
- **Klavye kısayolları**: hepsini görmek için ⌘/ (macOS) ya da Ctrl+/ (Windows, Linux) tuşlarına bas. **Ayarlar → Genel** altındaki **Sistem genelinde kısayollar**, önde başka bir uygulama varken de müziği çalıp duraklatmanı ve şarkı atlamanı sağlar.
- **Sanatçı takibi**: bir sanatçının sayfasında **Takip et**'e bas. Kenar çubuğundaki **Takip ettiklerin**, takip ettiğin sanatçıları yeni albümleri, single'ları ve EP'leriyle listeler; ana sayfada **Takip ettiklerinden yeni çıkanlar** görünür. Yeni bir şey çıktığında Beatra tek bir bildirim gösterir (kapatmak için **Ayarlar → Genel** altında **Takip ettiğin sanatçılar yeni bir şey yayınladığında bildirim göster**'i kapat).
- **Web sitesinden bağlantılar**: beatra.app'te bir şarkı, sanatçı ya da çalma listesi sayfasındaki **Beatra Desktop'ta aç**, o sayfayı uygulamada açar.
- Klavyendeki **medya tuşları** çalışır; sistemin "şu an çalıyor" denetimleri de (örneğin macOS'ta Denetim Merkezi, Windows'ta medya katmanı) çalışır.
- **Sistem tepsisi / menü çubuğu simgesi**: **Pencere kapatıldığında çalmaya devam et** açıksa pencereyi kapattığında müzik çalmaya devam eder ve Beatra sistem tepsisinde ya da menü çubuğunda kalır. Simgeden **Beatra'yı göster** veya **Beatra'dan çık**'ı seçebilirsin.
- **Bildirimler**: her yeni şarkıda bildirim istiyorsan **Şarkı değiştiğinde bildirim göster**'i aç.
- **Oturum açtığında Beatra'yı başlat**, uygulamayı bilgisayarınla birlikte açar.

![Beatra'da bir çalma listesi](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Dinleme özetin

Kenar çubuğundaki **Dinleme özetin** bölümünde **Son 30 gün** ya da **Son 12 ay** içinde neler dinlediğini görürsün: dinlediğin dakikalar, çalma sayısı, farklı şarkılar, en sevdiğin saat (bilgisayarının saat dilimine göre), en çok dinlediğin sanatçılar ve şarkılar. Bir sanatçıya tıklayarak sayfasını açabilir, bir şarkıyı çalabilir ya da **Çal** ile hepsini çalabilirsin. Beatra bir yıllık dinleme geçmişini saklar; bu yüzden yeni bir hesabın rakamları hesabın ilk gününden başlar, sayfa da bunu belirtir.

**Paylaşılabilir özetler** altında bir özet oluşturabilirsin: son 90 gününün hikâyesi ve zevkine dair yapay zekânın yazdığı birkaç satır; beatra.app'tekiyle aynı. **Aç** özeti web sitesinde gösterir, **Bağlantıyı kopyala** ise paylaşman için adresini kopyalar. Özetler herkese açık bağlantılardır: bağlantıya sahip olan herkes görebilir. Premium ile gizli yapabilirsin (**Gizli yap** ya da oluşturmadan önce **Gizli**). **Sil** özeti kaldırır ve bağlantısı artık çalışmaz. Kaç özet oluşturabileceğin planına bağlıdır.

## Arkadaşlarını davet et

**Ayarlar → Hesap → Arkadaşlarını davet et** bölümünde sana özel davet bağlantını bulursun (beatra.app/desktop?invite=…). **Bağlantıyı kopyala** ile kopyalayıp bir arkadaşına gönder. Biri bağlantını açtıktan sonra bilgisayarında Beatra'ya ilk kez giriş yaptığında **Katılan arkadaşlar** altında sayılır; **Hâlâ dinleyenler** ise bir hafta sonra uygulamayı hâlâ kullananları sayar. Yalnızca bu sayılar gösterilir: kimin katıldığını görmezsin, davet etmenin de bir ödülü yoktur.

## Başka uygulamalardan çalma listesi aktarma

**Çalma listesi aktar**'a tıkla (**Çalma listelerin** altındaki **+** düğmesinin yanında, **Çalma listeleri** sayfasında ya da **Ara** sayfasında bulunur), ardından bir bağlantı yapıştır ya da bir dosya seç:

- **YouTube ve YouTube Music**: çalma listesinin bağlantısını yapıştır. Herkese açık ve liste dışı çalma listeleri desteklenir.
- **Spotify, Deezer ve Apple Music**: bir çalma listesinin ya da albümün bağlantısını yapıştır (**Paylaş → Bağlantıyı kopyala**). Çalma listesinin herkese açık olması gerekir. Spotify, bağlantıyla bir çalma listesinin yalnızca ilk 100 şarkısını gösterir; daha uzun bir liste için dosya kullan (aşağıya bak).
- **Spotify**: bir çalma listesini **Exportify** ile CSV olarak dışa aktar ya da Spotify hesap verilerindeki `Playlist1.json` / `YourLibrary.json` dosyalarını kullan. İki bağlantı da aktarma penceresinde var.
- **Apple Music ve iTunes**: bir bilgisayardaki Müzik uygulamasından çalma listesini (metin ya da XML olarak) dışa aktar ve o dosyayı seç.
- **Diğer uygulamalar**: M3U/M3U8 dosyaları ve her satırında bir "Sanatçı - Şarkı" olan düz metin.

Beatra her şarkıyı senin bilgisayarında bulur ve sonucu sana gösterir. **Kontrol edilecek** altındaki şarkılara bak, doğru sürümü seç ya da şarkıyı çıkar; sonra hepsini yeni bir çalma listesi olarak kaydet, kendi listelerinden birine ekle ya da kaydetmeden **Hemen çal**. Sen seçmedikçe hiçbir şey kaydedilmez.

## Kendi müzik dosyaların

Kenar çubuğunda **Yerel dosyalar**'ı açıp **Klasör ekle**'yi seç ya da **Ayarlar → Yerel dosyalar** bölümüne git. Beatra MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV ve AIFF dosyalarını aynı oynatıcı, ekolayzır ve çapraz geçişle çalar; bunları şarkıya, albüme ya da sanatçıya göre listeler. Opus dosyaları henüz çalınamıyor.

Dosyaların bilgisayarında kalır: adları, etiketleri ve kapakları hiçbir yere gönderilmez. Beatra çalma listeleri ve beğeniler hesabında tutulduğu için bu dosyalar çalma listelerine eklenemez ve beğenilemez.

## Ses

Bunların hepsi **Ayarlar → Ses** altında.

- **Ses düzeyini dengele**, her şarkıyı benzer bir ses yüksekliğinde çalar; böylece şarkılar arasında sesi açıp kısmak zorunda kalmazsın.
- **Çapraz geçiş**, bir şarkıyı sonrakine 0 ile 12 saniye arasında karıştırarak geçirir. 0'da **Kapalı (boşluksuz)** yazar: şarkılar arada boşluk olmadan ve üst üste binmeden birbirini izler.
- **Ekolayzır** 10 bantlıdır. Bir **Hazır ayar** seç (**Düz**, **Bas güçlendirme**, **Tiz güçlendirme**, **Vokal**, **Elektronik**, **Akustik**) ya da bantları kendin ayarla; bu durumda hazır ayar **Özel** olur. Bantları yükselttiğinde Beatra genel seviyeyi otomatik olarak düşürür, böylece ses bozulmaz. Varsayılan olarak açıktır (düz ayarda, yani sesi olduğu gibi bırakır); oynatıcı çubuğundaki **Ekolayzır** düğmesi de aynı anahtarı, hazır ayarları ve bantları Ayarlar'a gitmeden orada açar.

**Tempo (BPM) ve ton.** Bir şarkı çalarken Beatra temposunu ve müzikal tonunu senin bilgisayarında ölçer. İlk 20 saniyeden sonra başlayarak yaklaşık 30 saniyelik sesi dinler. Sonuç "Şu an çalıyor" görünümünde gösterilir (örneğin "120 BPM · A minör"). Beatra'ya yalnızca bu sayılar gönderilir, ses asla gönderilmez; bu sayılar radyonun ve önerilerin birbirine uyan şarkıları seçmesine yardımcı olur.

Yine **Ayarlar → Ses** altında: **Çıkış aygıtı**, sesin nereden çıkacağını seçer (hoparlör, kulaklık, ses kartı). Bu aygıtın bağlantısı kesilirse Beatra sistemin varsayılan aygıtından çalar, aygıt geri geldiğinde yeniden ona geçer.

## Görünüm

**Ayarlar → Görünüm** altında:

- **Tema**: **Koyu**, **Açık** ya da **Sistem** (bilgisayarının ayarını izler; varsayılan budur).
- **Vurgu rengi**: sekiz renkten biri ya da çalan şarkının kapağından rengini alan **Kapak rengi**.
- **Kompakt listeler**: şarkı satırları daha ince olur, ekrana daha çok şarkı sığar.
- **Kapak hareketi**: tam ekran oynatıcıdaki büyük kapağın nasıl hareket edeceği: **Sabit**, **Nabız** ya da **Işıltı** (ikisi de müziğin ritmine uyar) veya **Plak** (müzik çalarken plak gibi döner). Kapağın yanındaki ışıltılı düğmeyle de bunlar arasında geçebilirsin.

## Entegrasyonlar

**Ayarlar → Entegrasyonlar** altında:

- **ListenBrainz**: dinlediklerinin kaydını tutmak için listenbrainz.org'daki kullanıcı token'ını yapıştır. Token yalnızca sisteminin güvenli kimlik bilgisi deposunda saklanır. **Dinlediklerimi gönder**'i istediğin an kapatabilir ya da bağlantıyı kesebilirsin.
- **Last.fm** (sunulduğunda): **Bağlan**'a bas, tarayıcında last.fm'de Beatra'ya izin ver; Beatra da dinlediklerini scrobble'lar (30 saniyeden uzun parçaları, yarısını ya da dört dakikasını dinlediğinde). Last.fm şifren asla sorulmaz; Beatra'nın sunucusu yalnızca kullanıcı adını ve şifrelenmiş bir oturum anahtarını saklar. **Dinlediklerimi scrobble'la** ayarını istediğin an kapatabilir ya da bağlantıyı kesebilirsin.
- **Çalan şarkı dosyası**: OBS ve diğer yayın uygulamaları için. Bir klasör seç; Beatra oradaki `now-playing.txt` (belirlediğin biçimde, örneğin `{artist} - {title}`), `now-playing.json` ve kapak dosyalarını sürekli güncel tutar.
- **Discord**: **Ayarlar → Genel** altındaki **Discord'da göster**, çalan şarkıyı Discord profilinde gösterir; profiline bakanlar bir düğmeyle Beatra'da birlikte dinleyebilir. Kendi müzik dosyalarının adı orada görünmez, yalnızca kendi müziğini dinlediğin yazar; adların da görünmesini istersen hemen altındaki **Kendi dosyalarımı da göster** seçeneğini aç. Müzik duraklatılınca şarkı orada duraklatılmış olarak görünür.

## Çevrimdışı önbellek

Çaldığın şarkılar anında başlasın ve internetsiz çalsın diye bilgisayarında saklanır. **Ayarlar → Depolama → Çevrimdışı önbellek** bölümünden bunun ne kadar yer kaplayabileceğini seçersin: 1, 2, 5, 10, 20 veya 50 GB (büyük boyutlar planına bağlıdır). Sınıra ulaşıldığında en uzun süre önce çaldığın şarkılar ilk silinir. Hangi boyutu seçersen seç, Beatra diskte her zaman en az 2 GB boş yer bırakır.

İnternet bağlantısı yokken de Beatra oturumun açık şekilde başlar ve üstte **Çevrimdışısın** yazar. Daha önce çaldığın şarkılar ve kendi dosyaların çalar; bilgisayarında saklanmayan şarkılar atlanır. Kitaplığın, çalma listelerin ve açtığın sayfalar en son gördüğün haliyle görünür; arama da bunların ve kendi dosyalarının içinde yapılır. Çevrimdışıyken çaldıkların çalma saatiyle birlikte saklanır ve bağlantı geri geldiğinde (bir haftaya kadar) geçmişine ve Last.fm ya da ListenBrainz'e eklenir. Şarkı beğenmek ve çalma listelerini değiştirmek için bağlantı gerekir.

Aynı bölüm ne kadar alanın kullanıldığını ve kaç şarkının saklandığını gösterir. **Önbelleği temizle**, saklanan tüm şarkıları tek seferde siler. Başka hiçbir şey etkilenmez; şarkılar bir dahaki çalışında yeniden indirilir.

## Güncellemeler

**Otomatik güncelle** varsayılan olarak açıktır. Yeni sürümler arka planda iner, kurulmadan önce projenin imzasıyla doğrulanır ve Beatra bir sonraki açılışında kullanılır. Güncelleme hazır olduğunda hemen geçmek için **Yeniden başlat**'a ya da **Sonra**'ya basabilirsin.

- Kapatmak için **Ayarlar → Güncellemeler** bölümüne gidip **Otomatik güncelle**'yi kapat.
- **Otomatik güncelle** kapalıyken de Beatra yeni bir sürüm çıktığında haber verir: **Şimdi güncelle** onu indirir, **Sonra** ise bildirimi bir sonraki sürüme kadar gizler.
- Beatra'yı Flatpak, Scoop ya da Linux dağıtımının paketiyle kurduysan güncellemeler oradan gelir; **Ayarlar → Güncellemeler** de bunu belirtir.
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
- **Dinleme özetin** bölümünü açtığında: en sevdiğin saat kendi saatine göre gösterilsin diye saat diliminin UTC'ye göre farkı.
- Dakikada bir: anonim bir kurulum kimliği (hesabınla ilişkilendirilmeyen rastgele bir değer), uygulama sürümü ve işletim sistemi ailesi (Windows, macOS veya Linux). Bu yalnızca kurulum sayısını ve kaç uygulamanın çevrimiçi olduğunu saymak için kullanılır.
- GitHub'a yapılan güncelleme denetimleri.
- Doğru duyurunun gösterilmesi için uygulama sürümü, işletim sistemi ve dil bilgisini içeren duyuru denetimleri.

- Yalnızca sen açarsan: ListenBrainz'e gönderilen, dinlediğin şarkılar.
- Sanatçı takip ettiğinde: yeni çıkanlarını göstermek için beatra.app'e gönderilen, takip ettiğin sanatçılar.
- Yalnızca Last.fm'i bağlarsan: beatra.app üzerinden Last.fm'e gönderilen, dinlediğin şarkılar.
- Bir çalma listesi aktardığında: şarkıları bulmak için YouTube'a gönderilen şarkı adları ve sanatçılar. Spotify, Deezer ya da Apple Music bağlantısından aktardığında uygulama listeyi hesap gerektirmeden doğrudan o servisten okur.

Kendi müzik dosyaların bilgisayarından hiç çıkmaz. Üçüncü taraf analiz aracı yok. Ücretsiz hesaplarda şarkı aralarında kısa bir sesli duyuru çıkabilir; Premium'da hiç çıkmaz. [Gizlilik Politikası](https://beatra.app/privacy)'nın ve [Kullanım Koşulları](https://beatra.app/terms)'nın tamamını okuyabilirsin.

## Premium

Premium uygulamadan değil, web sitesinden satın alınır. **Ayarlar → Hesap → Premium'a geç** beatra.app'i açar. Planın **Ayarlar → Hesap** bölümünde adının yanında görünür.

## Sorun giderme ve SSS

### Bir şarkı çalmıyor ya da yarıda kesiliyor

Başka bir şarkı dene ve bağlantını kontrol et. Şarkılar üçüncü taraf bir kaynaktan geldiği için belirli bir şarkı zamanla erişilemez hâle gelebilir. Aynı şarkıda sorun tekrarlanıyorsa lütfen bildir (aşağıya bak).

### Arama hiçbir şey bulmuyor

Beatra YouTube'da oturum açmadan arar ve YouTube bazı kelimeler için sonuçları göstermeden önce yaş doğrulaması ister. Sebep bu olabilecekse Beatra bunu söyler. Başka kelimelerle dene ya da şarkının YouTube bağlantısını arama kutusuna yapıştırıp çal.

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

**Ayarlar → Sorun giderme → Sorun bildir**'i kullan: sistemin ve Beatra sürümün önceden doldurulmuş bir GitHub kaydı açar. Ya da [GitHub Issues](https://github.com/umutxyp/beatra-player/issues) üzerinde kendin bir kayıt aç. Sistemini, Beatra sürümünü (**Ayarlar → Hakkında** bölümünde yazar) ve sorun çıkmadan önce ne yaptığını ekle.

Güvenlik sorunları herkese açık kayıtlara yazılmamalı. Bunları [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) dosyasında anlatıldığı şekilde gizli olarak bildir.
