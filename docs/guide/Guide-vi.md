# Hướng dẫn sử dụng Beatra

Hướng dẫn này giải thích cách cài đặt Beatra, đăng nhập và tìm những tùy chọn hay dùng nhất. Các nhãn in **đậm** là đúng chữ bạn sẽ thấy trong ứng dụng.

## Beatra là gì

Beatra là ứng dụng máy tính cho thư viện [Beatra](https://beatra.app) của bạn. Danh sách phát, bài hát đã thích, lịch sử nghe và radio đều là những thứ bạn vẫn dùng trên web và trong Discord.

Khác biệt chính so với trình phát trên web: bài hát bạn đã phát được lưu lại trên máy. Nhờ vậy chất lượng cao hơn, bài hát phát ngay lập tức, và những bài đã nghe trước đó vẫn phát được khi bạn không có mạng.

Beatra chạy trên:

- Windows 10 và 11
- macOS 10.14.6 (Mojave) trở lên
- Linux: Ubuntu 22.04, Debian 12, Fedora 36 trở lên (bất kỳ bản nào có WebKitGTK 4.1)

![Màn hình chính của Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## Cài đặt

Tải Beatra tại [beatra.app/desktop](https://beatra.app/desktop): nút trên trang đó sẽ tự chọn tệp phù hợp với máy tính của bạn. Nếu muốn tự chọn tệp, bạn có thể tìm thấy tất cả trên [trang Releases](https://github.com/umutxyp/beatra-player/releases/latest):

| Hệ điều hành | Tệp |
|---|---|
| Windows | Trình cài đặt `.exe` (hoặc `.msi` nếu bạn thích) |
| macOS, Apple silicon (M1 trở về sau) | `.dmg` có chữ `arm64` trong tên |
| macOS, Intel | `.dmg` có chữ `x64` trong tên |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) hoặc `.rpm` (Fedora) |

**macOS.** Beatra đã được Apple ký và công chứng (notarize): mở tệp `.dmg`, kéo Beatra vào thư mục Ứng dụng rồi mở như mọi ứng dụng khác.

**Windows.** Nếu SmartScreen hiện "Windows đã bảo vệ PC của bạn", bấm **Thông tin thêm**, sau đó **Vẫn chạy**.

**AppImage trên Linux.** Cấp quyền thực thi cho tệp trước khi chạy:

```sh
chmod +x Beatra-*.AppImage
./Beatra-*.AppImage
```

## Đăng nhập

1. Bấm **Tiếp tục với Discord**. Trình duyệt sẽ mở trang beatra.app.
2. Chấp thuận đăng nhập tại đó.
3. Quay lại Beatra. Ứng dụng sẽ tự nhận biết bạn đã đăng nhập.

Việc đăng nhập diễn ra trên beatra.app trong trình duyệt, nên mật khẩu Discord của bạn không bao giờ đi đến ứng dụng.

Nếu bạn đóng thẻ trình duyệt hoặc bấm Hủy trên trang web, Beatra sẽ ngừng chờ và cho bạn biết chuyện gì đã xảy ra, chứ không chờ mãi. Nếu lỡ tay đóng thẻ, hãy dùng **Mở lại trình duyệt** trong ứng dụng. Bạn cũng có thể bấm **Hủy** trong ứng dụng bất cứ lúc nào.

Để đăng xuất, mở **Cài đặt → Tài khoản** và bấm **Đăng xuất**. Nếu bạn đăng xuất khỏi mọi thiết bị trên trang web, ứng dụng máy tính cũng bị đăng xuất.

![Màn hình chào mừng với nút Tiếp tục với Discord](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## Nghe nhạc

- **Tìm kiếm** bài hát và nghệ sĩ. Bạn cũng có thể gõ một tâm trạng, chẳng hạn "lái xe đêm mưa".
- **Danh sách phát**, **Bài hát đã thích** và **Phát gần đây** nằm trong **Thư viện**. Tạo danh sách phát bằng nút **+** cạnh **Danh sách phát của bạn** ở thanh bên (hoặc trên beatra.app và trong Discord; tất cả đều là cùng một bộ danh sách phát). Trong một danh sách phát, bạn có thể sắp xếp bằng cách bấm vào tiêu đề cột, gõ vào ô **Lọc**, chọn nhiều bài cùng lúc (Shift-click hoặc Ctrl/⌘-click) và kéo các bài trong danh sách của chính bạn để đổi thứ tự. Kéo bài hát thả vào một danh sách phát ở thanh bên để thêm vào đó.
- **Hàng đợi**: dùng **Phát tiếp theo** hoặc **Thêm vào hàng đợi** trên bất kỳ bài nào. Mở hàng đợi từ thanh phát nhạc: ở đó có **Tiếp theo trong hàng đợi** (những bài bạn đã thêm), **Tiếp theo từ** danh sách bạn bắt đầu phát, **Tự động phát** và **Lịch sử** của phiên này. Kéo bài hát để đổi thứ tự. **Xáo trộn** và **Lặp lại** nằm trên thanh phát nhạc.
- **Đang phát từ**: hàng đợi và màn hình đang phát cho biết nhạc đang phát từ đâu (một danh sách phát, nghệ sĩ, bản mix hoặc kết quả tìm kiếm); bấm vào đó để quay lại.
- **Radio**: khi hàng đợi hết bài, radio tiếp tục với các bài được gợi ý. Bạn cũng có thể bắt đầu từ một bài hát bằng **Bắt đầu radio**. Radio ưu tiên những bài có nhịp độ và giọng nối tiếp tự nhiên với bài trước.
- **Lời bài hát**: hiển thị với những bài có lời, chạy theo thời gian nếu có sẵn. Bấm vào một dòng để nhảy đến đoạn đó. Nếu lời chạy sớm hoặc trễ, dùng **Đồng bộ lời** (−0,5 giây / +0,5 giây, hoặc phím **[** và **]**) để chỉnh lại cho riêng bài đó.
- **Đang phát**: mở giao diện toàn cửa sổ từ thanh phát nhạc.
- **Trình phát mini**: một cửa sổ nhỏ khi bạn muốn nhạc không chiếm chỗ; cửa sổ này cũng hiện dòng lời đang được hát. Bật **Luôn hiển thị trình phát mini trên cùng** trong **Cài đặt → Chung** để nó luôn nằm trên các cửa sổ khác.
- **Hẹn giờ ngủ**: nút hình mặt trăng trên thanh phát nhạc sẽ dừng nhạc sau 15 đến 90 phút hoặc khi hết bài, âm lượng nhỏ dần một cách nhẹ nhàng.
- **Phím tắt**: nhấn ⌘/ (macOS) hoặc Ctrl+/ (Windows, Linux) để xem tất cả. **Phím tắt toàn cục** trong **Cài đặt → Chung** cho phép bạn phát, tạm dừng và chuyển bài ngay cả khi đang dùng ứng dụng khác.
- **Theo dõi nghệ sĩ**: nhấn **Theo dõi** trên trang của nghệ sĩ. **Đang theo dõi** ở thanh bên liệt kê các nghệ sĩ đó cùng album, đĩa đơn và EP mới của họ, **Mới từ nghệ sĩ bạn theo dõi** xuất hiện ở Trang chủ, và Beatra hiện một thông báo khi có bài mới phát hành (tắt trong **Cài đặt → Chung**: **Hiện thông báo khi nghệ sĩ bạn theo dõi phát hành bài mới**).
- **Liên kết từ trang web**: trên beatra.app, nút **Mở trong Beatra Desktop** ở trang bài hát, nghệ sĩ hoặc danh sách phát sẽ mở nội dung đó ngay trong ứng dụng.
- **Phím đa phương tiện** trên bàn phím đều dùng được, cũng như các nút điều khiển phát nhạc của hệ thống (ví dụ Trung tâm điều khiển trên macOS hoặc bảng điều khiển media trên Windows).
- **Biểu tượng khay hệ thống / thanh menu**: khi bật **Tiếp tục phát khi đóng cửa sổ**, đóng cửa sổ vẫn không dừng nhạc và Beatra nằm lại trong khay hệ thống hoặc thanh menu. Chọn **Hiện Beatra** hoặc **Thoát Beatra** từ biểu tượng đó.
- **Thông báo**: bật **Hiện thông báo khi chuyển bài** nếu bạn muốn được báo mỗi khi có bài mới.
- **Mở Beatra khi đăng nhập máy** sẽ khởi động ứng dụng cùng máy tính.

![Một danh sách phát trong Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Tổng kết nghe nhạc của bạn

Mở **Tổng kết nghe nhạc của bạn** ở thanh bên để xem bạn đã nghe những gì trong **30 ngày qua** hoặc **12 tháng qua**: số phút đã nghe, lượt phát, số bài hát khác nhau, giờ yêu thích của bạn (theo múi giờ của máy tính), nghệ sĩ và bài hát bạn nghe nhiều nhất. Bấm vào một nghệ sĩ để mở trang của họ, phát một bài, hoặc **Phát** tất cả. Beatra giữ lịch sử nghe trong một năm, nên số liệu của tài khoản mới hơn bắt đầu từ ngày đầu tiên của tài khoản, và trang sẽ cho bạn biết điều đó.

Trong mục **Bản tóm tắt**, bạn có thể tạo một bản tóm tắt: câu chuyện về 90 ngày qua của bạn, kèm vài dòng về gu âm nhạc do AI viết, giống như trên beatra.app. **Mở** sẽ hiện bản tóm tắt trên trang web, còn **Sao chép liên kết** sao chép địa chỉ để chia sẻ. Bản tóm tắt là liên kết công khai: ai có liên kết cũng xem được. Với Premium, bạn có thể đặt chúng ở chế độ riêng tư (**Đặt riêng tư**, hoặc bật **Riêng tư** trước khi tạo). **Xóa** sẽ xóa một bản tóm tắt và liên kết của nó sẽ không còn hoạt động. Số bản tóm tắt bạn tạo được tùy thuộc vào gói của bạn.

## Mời bạn bè

Trong **Cài đặt → Tài khoản → Mời bạn bè**, bạn sẽ thấy liên kết mời của riêng mình (beatra.app/desktop?invite=…). Nhấn **Sao chép liên kết** rồi gửi cho bạn bè. Khi ai đó đăng nhập Beatra trên máy tính của họ lần đầu sau khi mở liên kết của bạn, họ được tính vào **Bạn bè đã tham gia**; **Vẫn đang nghe** đếm những người vẫn dùng ứng dụng sau một tuần. Chỉ những con số này được hiển thị: bạn không thấy ai đã tham gia, và việc mời bạn bè không có phần thưởng.

## Nhập danh sách phát từ ứng dụng khác

Bấm **Nhập danh sách phát** (cạnh nút **+** dưới **Danh sách phát của bạn**, trên trang **Danh sách phát** hoặc trong **Tìm kiếm**), rồi dán liên kết hoặc chọn tệp:

- **YouTube và YouTube Music**: dán liên kết của danh sách phát. Danh sách công khai và không công khai đều dùng được.
- **Spotify, Deezer và Apple Music**: dán liên kết của một danh sách phát hoặc album (Chia sẻ → Sao chép liên kết). Danh sách phát phải ở chế độ công khai. Qua liên kết, Spotify chỉ cung cấp 100 bài đầu tiên của danh sách phát: với danh sách dài hơn, hãy dùng tệp (xem bên dưới).
- **Spotify**: xuất danh sách phát thành tệp CSV bằng **Exportify**, hoặc dùng tệp `Playlist1.json` / `YourLibrary.json` trong dữ liệu tài khoản Spotify của bạn. Hộp thoại có sẵn cả hai liên kết.
- **Apple Music và iTunes**: xuất danh sách phát (dạng văn bản hoặc XML) từ ứng dụng Nhạc trên máy tính rồi chọn tệp đó.
- **Ứng dụng khác**: tệp M3U/M3U8 và văn bản thuần ghi mỗi dòng một "Nghệ sĩ - Tên bài".

Beatra tìm từng bài hát ngay từ máy tính của bạn và cho bạn xem kết quả. Kiểm tra các bài trong mục **Cần kiểm tra**, chọn đúng phiên bản hoặc bỏ bài đó đi, rồi lưu tất cả thành một danh sách phát mới, thêm vào một danh sách của bạn, hoặc chỉ cần **Phát ngay**. Không có gì được lưu cho đến khi bạn chọn.

## Tệp nhạc của riêng bạn

Mở **Tệp trên máy** ở thanh bên và chọn **Thêm thư mục**, hoặc vào **Cài đặt → Tệp trên máy**. Beatra phát các tệp MP3, AAC/ALAC (M4A), FLAC, Ogg Vorbis, WAV và AIFF bằng cùng trình phát, bộ chỉnh âm và hiệu ứng chuyển tiếp mượt, đồng thời hiển thị chúng theo bài hát, album hoặc nghệ sĩ. Hiện chưa phát được tệp Opus.

Tệp của bạn chỉ nằm trên máy tính: tên tệp, thẻ và ảnh bìa không bao giờ được gửi đi đâu cả. Không thể thêm các tệp này vào danh sách phát Beatra hay đánh dấu đã thích, vì những thứ đó được lưu trong tài khoản của bạn.

## Âm thanh

Tất cả các tùy chọn này nằm trong **Cài đặt → Âm thanh**.

- **Chuẩn hóa âm lượng** phát mọi bài ở độ to gần như nhau, nên bạn không phải chỉnh âm lượng giữa các bài.
- **Chuyển tiếp mượt** hòa bài này sang bài kế tiếp, từ 0 đến 12 giây. Ở mức 0, ứng dụng hiện **Tắt (liền mạch)**: các bài nối tiếp nhau không có khoảng lặng và không chồng lên nhau.
- **Bộ chỉnh âm** có 10 dải tần. Chọn một **Cài đặt sẵn** (**Phẳng**, **Tăng bass**, **Tăng treble**, **Giọng hát**, **Điện tử**, **Acoustic**) hoặc tự kéo các dải tần, khi đó cài đặt sẵn chuyển thành **Tùy chỉnh**. Khi bạn tăng các dải tần, Beatra tự hạ mức tổng để âm thanh không bị rè. Bộ chỉnh âm được bật sẵn (ở chế độ phẳng, nên âm thanh vẫn giữ nguyên), và nút **Bộ chỉnh âm** trên thanh phát nhạc mở ngay tại chỗ chính công tắc, các cài đặt sẵn và các dải tần ấy, không cần vào Cài đặt.

**Nhịp độ (BPM) và giọng (key).** Khi một bài đang phát, Beatra đo nhịp độ và giọng của bài đó ngay trên máy bạn. Ứng dụng nghe khoảng 30 giây âm thanh, bắt đầu sau 20 giây đầu tiên. Kết quả hiển thị trong màn hình đang phát (ví dụ "120 BPM · A thứ"). Chỉ những con số này được gửi đến Beatra, không bao giờ gửi âm thanh, và chúng giúp radio và phần gợi ý chọn những bài hợp nhau.

Cũng trong **Cài đặt → Âm thanh**: **Thiết bị đầu ra** cho phép chọn nơi phát ra âm thanh (loa, tai nghe, card âm thanh rời). Nếu thiết bị đó bị rút ra, Beatra sẽ phát qua thiết bị mặc định của hệ thống và tự chuyển lại khi thiết bị được cắm lại.

## Giao diện

Trong **Cài đặt → Giao diện**:

- **Chủ đề**: **Tối**, **Sáng** hoặc **Hệ thống** (theo cài đặt của máy tính; đây là lựa chọn mặc định).
- **Màu nhấn**: tám màu, hoặc **Theo ảnh bìa**, lấy màu từ ảnh bìa của bài đang phát.
- **Danh sách gọn**: các hàng bài hát thấp hơn, để màn hình chứa được nhiều bài hơn.
- **Chuyển động ảnh bìa**: cách ảnh bìa lớn chuyển động trong màn hình Đang phát: **Đứng yên**, **Nhịp đập** hoặc **Phát sáng** (cả hai đều theo nhịp nhạc) hay **Đĩa than** (ảnh bìa xoay như đĩa than khi nhạc đang phát). Nút lấp lánh bên cạnh ảnh bìa cũng giúp bạn chuyển qua lại giữa chúng.

## Tích hợp

Trong **Cài đặt → Tích hợp**:

- **ListenBrainz**: dán mã người dùng (user token) của bạn từ listenbrainz.org để lưu lại lịch sử những gì bạn nghe. Mã này chỉ được giữ trong kho thông tin xác thực an toàn của hệ thống. Bạn có thể tắt **Gửi lượt nghe của tôi** bất cứ lúc nào, hoặc ngắt kết nối.
- **Last.fm** (khi có): nhấn **Kết nối**, cho phép Beatra trên last.fm trong trình duyệt, và Beatra sẽ scrobble những gì bạn nghe (các bài dài hơn 30 giây, khi bạn đã nghe được một nửa hoặc bốn phút). Beatra không bao giờ hỏi mật khẩu Last.fm của bạn; máy chủ của Beatra chỉ giữ tên người dùng và một khóa phiên đã mã hóa. Bạn có thể tắt **Scrobble lượt nghe của tôi** bất cứ lúc nào, hoặc ngắt kết nối.
- **Tệp bài đang phát**: dành cho OBS và các ứng dụng phát trực tiếp khác. Chọn một thư mục và Beatra sẽ luôn cập nhật `now-playing.txt` (theo định dạng bạn đặt, ví dụ `{artist} - {title}`), `now-playing.json` và ảnh bìa trong đó.
- **Discord**: **Hiển thị trên Discord** trong **Cài đặt → Chung** sẽ hiện bài hát trên hồ sơ Discord của bạn, kèm một nút để người khác cùng nghe trên Beatra. Với các tệp nhạc của riêng bạn, ở đó chỉ hiện là bạn đang nghe nhạc của riêng mình, không kèm tên tệp, trừ khi bạn bật **Hiển thị cả tệp của tôi** ngay bên dưới. Khi nhạc tạm dừng, bài hát sẽ hiện là đã tạm dừng.

## Bộ nhớ đệm ngoại tuyến

Bài hát bạn phát được lưu trên máy để phát ngay và nghe được khi không có mạng. Trong **Cài đặt → Bộ nhớ → Bộ nhớ đệm ngoại tuyến**, bạn chọn dung lượng tối đa được dùng: 1, 2, 5, 10, 20 hoặc 50 GB (các mức lớn nhất tùy vào gói của bạn). Khi chạm giới hạn, những bài đã lâu nhất không phát sẽ bị xóa trước. Dù bạn chọn mức nào, Beatra luôn chừa lại ít nhất 2 GB trống trên ổ đĩa.

Khi không có kết nối internet, Beatra vẫn mở ra ở trạng thái đã đăng nhập và hiển thị **Bạn đang ngoại tuyến** ở trên cùng. Những bài bạn đã từng phát và tệp của riêng bạn vẫn phát được; các bài chưa được lưu sẽ bị bỏ qua. Thư viện, danh sách phát và các trang bạn đã mở hiển thị đúng như lần cuối bạn xem, và tìm kiếm sẽ tìm trong những mục đó cùng tệp của riêng bạn. Những gì bạn phát khi ngoại tuyến được lưu kèm thời điểm phát và được thêm vào lịch sử cũng như Last.fm hoặc ListenBrainz khi có kết nối trở lại (tối đa một tuần). Thích bài hát và chỉnh sửa danh sách phát cần có kết nối.

Cũng ở mục này, bạn thấy dung lượng đã dùng và số bài đang lưu. **Xóa bộ nhớ đệm** xóa toàn bộ bài đã lưu cùng lúc. Không có gì khác bị ảnh hưởng; bài hát chỉ đơn giản được tải lại vào lần sau bạn phát.

## Cập nhật

**Tự động cập nhật** được bật sẵn. Phiên bản mới được tải ở chế độ nền, được kiểm tra bằng chữ ký số của dự án trước khi cài, và được dùng vào lần tới Beatra khởi động. Khi bản cập nhật sẵn sàng, bạn có thể bấm **Khởi động lại** để dùng ngay, hoặc **Để sau**.

- Để tắt, vào **Cài đặt → Cập nhật** và tắt **Tự động cập nhật**.
- Khi tắt **Tự động cập nhật**, Beatra vẫn báo cho bạn khi có phiên bản mới: **Cập nhật ngay** sẽ tải về, còn **Để sau** ẩn thông báo cho đến phiên bản tiếp theo.
- Nếu bạn cài Beatra qua Flatpak, Scoop hoặc gói của bản phân phối Linux, bản cập nhật sẽ đến từ đó, và **Cài đặt → Cập nhật** có ghi rõ điều này.
- **Kiểm tra cập nhật** sẽ kiểm tra ngay lập tức.
- Nếu cập nhật thất bại, Beatra hiện nút **Thử lại** và đường dẫn đến **Trang tải xuống**, nơi bạn có thể tự tải phiên bản mới nhất.

## Thông báo chung

Khi có sự cố dịch vụ hoặc tin quan trọng, Beatra hiện một thông báo ngắn ở đầu cửa sổ. Đôi khi ứng dụng cũng gửi thông báo hệ thống. Bạn có thể đóng thông báo sau khi đọc.

## Ngôn ngữ

Beatra mở bằng ngôn ngữ của máy tính nếu đó là một trong 30 ngôn ngữ được hỗ trợ; nếu không, ứng dụng dùng tiếng Anh. Để đổi, mở **Cài đặt → Chung → Ngôn ngữ**. **Hệ thống** nghĩa là "theo ngôn ngữ của máy tính".

## Quyền riêng tư, tóm tắt

Những gì rời khỏi máy tính của bạn:

- Việc đăng nhập, thực hiện qua beatra.app.
- Các thao tác trong thư viện và lượt phát (bài đã thích, thay đổi danh sách phát, lịch sử nghe), giống như trên trình phát web.
- Các con số nhịp độ và giọng của những bài bạn phát.
- Khi bạn mở **Tổng kết nghe nhạc của bạn**: độ lệch múi giờ của bạn so với UTC, để giờ yêu thích hiển thị theo giờ địa phương của bạn.
- Mỗi phút một lần: một mã cài đặt ẩn danh (giá trị ngẫu nhiên, không liên kết với tài khoản của bạn), phiên bản ứng dụng và loại hệ điều hành (Windows, macOS hoặc Linux). Dữ liệu này chỉ dùng để đếm số lượt cài đặt và số ứng dụng đang trực tuyến.
- Các lần kiểm tra cập nhật tới GitHub.
- Các lần kiểm tra thông báo chung, kèm phiên bản ứng dụng, hệ điều hành và ngôn ngữ để hiển thị đúng thông báo.

- Chỉ khi bạn bật: những bài bạn nghe, gửi tới ListenBrainz.
- Khi bạn theo dõi nghệ sĩ: những nghệ sĩ nào, gửi tới beatra.app, để hiện các bản phát hành mới của họ.
- Chỉ khi bạn kết nối Last.fm: những bài bạn nghe, qua beatra.app tới Last.fm.
- Khi bạn nhập danh sách phát: tên bài và nghệ sĩ của các bài trong đó, gửi tới YouTube để tìm bài hát. Khi bạn nhập từ liên kết Spotify, Deezer hoặc Apple Music, ứng dụng đọc danh sách trực tiếp từ dịch vụ đó, không cần tài khoản.

Tệp nhạc của riêng bạn không bao giờ rời khỏi máy tính. Không có công cụ phân tích của bên thứ ba. Tài khoản miễn phí có thể nghe một thông báo ngắn bằng giọng nói giữa các bài; Premium thì không có. Đọc đầy đủ [Chính sách quyền riêng tư](https://beatra.app/privacy) và [Điều khoản sử dụng](https://beatra.app/terms).

## Premium

Premium được mua trên trang web, không phải trong ứng dụng. **Cài đặt → Tài khoản → Nâng cấp Premium** sẽ mở beatra.app. Gói của bạn hiển thị trong **Cài đặt → Tài khoản**, cạnh tên bạn.

## Khắc phục sự cố và câu hỏi thường gặp

### Bài hát không phát hoặc dừng giữa chừng

Thử một bài khác và kiểm tra kết nối mạng. Bài hát đến từ một nguồn bên thứ ba, nên một bài cụ thể có thể không còn khả dụng. Nếu chuyện này lặp lại với cùng một bài, hãy báo lỗi (xem bên dưới).

### Tìm kiếm không ra kết quả nào

Beatra tìm trên YouTube mà không đăng nhập, và với một số từ, YouTube yêu cầu xác minh tuổi trước khi hiện kết quả. Khi có thể là do vậy, Beatra sẽ báo cho bạn. Hãy thử từ khác, hoặc dán liên kết YouTube của bài hát vào ô tìm kiếm để phát.

### "Đăng nhập chưa hoàn tất"

Thử lại. Hãy chắc chắn bạn đã đặt trình duyệt mặc định và nó mở ra khi bạn bấm **Tiếp tục với Discord**. Nếu thẻ đã bị đóng, dùng **Mở lại trình duyệt**.

### Ứng dụng không khởi động trên Linux

Beatra cần WebKitGTK 4.1, có sẵn trong Ubuntu 22.04, Debian 12, Fedora 36 và các bản mới hơn. Nếu ứng dụng mở được nhưng không phát nhạc, hãy cài các plugin GStreamer, ví dụ trên Ubuntu hoặc Debian:

```sh
sudo apt install gstreamer1.0-plugins-good
```

### Dữ liệu của tôi được lưu ở đâu?

Cài đặt và bộ nhớ đệm bài hát nằm trong các thư mục dữ liệu ứng dụng của hệ thống, dưới tên `app.beatra.desktop`:

| Hệ điều hành | Cài đặt | Bộ nhớ đệm bài hát |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` và `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

Thông tin đăng nhập được lưu trong kho thông tin xác thực an toàn của hệ thống: Keychain trên macOS, Credential Manager trên Windows và Secret Service (GNOME Keyring hoặc KWallet) trên Linux.

### Làm sao để xóa sạch mọi thứ?

1. **Cài đặt → Tài khoản → Đăng xuất**.
2. **Cài đặt → Bộ nhớ → Xóa bộ nhớ đệm**.
3. Gỡ cài đặt Beatra theo cách thông thường của hệ điều hành.
4. Xóa các thư mục `app.beatra.desktop` liệt kê ở trên.

### Làm sao để báo lỗi?

Dùng **Cài đặt → Khắc phục sự cố → Báo cáo sự cố**: thao tác này mở một issue trên GitHub, điền sẵn hệ điều hành và phiên bản Beatra của bạn. Hoặc tạo một issue trên [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Ghi rõ hệ điều hành, phiên bản Beatra (xem trong **Cài đặt → Giới thiệu**) và bạn đã làm gì trước khi lỗi xảy ra.

Đừng đăng lỗi bảo mật lên issue công khai. Hãy báo riêng theo hướng dẫn trong [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
