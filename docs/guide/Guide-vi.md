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

Tải tệp phù hợp với hệ điều hành của bạn từ [trang Releases](https://github.com/umutxyp/beatra-player/releases/latest).

| Hệ điều hành | Tệp |
|---|---|
| Windows | Trình cài đặt `.exe` (hoặc `.msi` nếu bạn thích) |
| macOS, Apple silicon (M1 trở về sau) | `.dmg` có chữ `aarch64` trong tên |
| macOS, Intel | `.dmg` có chữ `x64` trong tên |
| Linux | `.AppImage`, `.deb` (Ubuntu, Debian) hoặc `.rpm` (Fedora) |

**macOS.** Các bản dựng có thể chưa được Apple công chứng (notarize). Nếu macOS báo không thể mở ứng dụng, hãy bấm chuột phải (hoặc Control-click) vào Beatra trong thư mục Ứng dụng, chọn **Mở**, rồi xác nhận. Hoặc vào **Cài đặt hệ thống → Quyền riêng tư & Bảo mật** và bấm **Vẫn mở**. Bạn chỉ cần làm việc này một lần.

**Windows.** Nếu SmartScreen hiện "Windows đã bảo vệ PC của bạn", bấm **Thông tin thêm**, sau đó **Vẫn chạy**.

**AppImage trên Linux.** Cấp quyền thực thi cho tệp trước khi chạy:

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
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
- **Danh sách phát**, **Bài hát đã thích** và **Phát gần đây** nằm trong **Thư viện**. Danh sách phát được tạo trên beatra.app hoặc trong Discord.
- **Hàng đợi**: dùng **Phát tiếp theo** hoặc **Thêm vào hàng đợi** trên bất kỳ bài nào. **Xáo trộn** và **Lặp lại** nằm trên thanh phát nhạc.
- **Radio**: khi hàng đợi hết bài, radio tiếp tục với các bài được gợi ý. Bạn cũng có thể bắt đầu từ một bài hát bằng **Bắt đầu radio**. Radio ưu tiên những bài có nhịp độ và giọng nối tiếp tự nhiên với bài trước.
- **Lời bài hát**: hiển thị với những bài có lời, chạy theo thời gian nếu có sẵn.
- **Đang phát**: mở giao diện toàn cửa sổ từ thanh phát nhạc.
- **Trình phát mini**: một cửa sổ nhỏ khi bạn muốn nhạc không chiếm chỗ. Bật **Luôn hiển thị trình phát mini trên cùng** trong **Cài đặt → Chung** để nó luôn nằm trên các cửa sổ khác.
- **Phím đa phương tiện** trên bàn phím đều dùng được, cũng như các nút điều khiển phát nhạc của hệ thống (ví dụ Trung tâm điều khiển trên macOS hoặc bảng điều khiển media trên Windows).
- **Biểu tượng khay hệ thống / thanh menu**: khi bật **Tiếp tục phát khi đóng cửa sổ**, đóng cửa sổ vẫn không dừng nhạc và Beatra nằm lại trong khay hệ thống hoặc thanh menu. Chọn **Hiện Beatra** hoặc **Thoát Beatra** từ biểu tượng đó.
- **Thông báo**: bật **Hiện thông báo khi chuyển bài** nếu bạn muốn được báo mỗi khi có bài mới.
- **Mở Beatra khi đăng nhập máy** sẽ khởi động ứng dụng cùng máy tính.

![Một danh sách phát trong Beatra](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## Âm thanh

Tất cả các tùy chọn này nằm trong **Cài đặt → Âm thanh**.

- **Chuẩn hóa âm lượng** phát mọi bài ở độ to gần như nhau, nên bạn không phải chỉnh âm lượng giữa các bài.
- **Chuyển tiếp mượt** hòa bài này sang bài kế tiếp, từ 0 đến 12 giây. Ở mức 0, ứng dụng hiện **Tắt (liền mạch)**: các bài nối tiếp nhau không có khoảng lặng và không chồng lên nhau.
- **Bộ chỉnh âm** có 10 dải tần. Chọn một **Cài đặt sẵn** (**Phẳng**, **Tăng bass**, **Tăng treble**, **Giọng hát**, **Điện tử**, **Acoustic**) hoặc tự kéo các dải tần, khi đó cài đặt sẵn chuyển thành **Tùy chỉnh**. Khi bạn tăng các dải tần, Beatra tự hạ mức tổng để âm thanh không bị rè.

**Nhịp độ (BPM) và giọng (key).** Khi một bài đang phát, Beatra đo nhịp độ và giọng của bài đó ngay trên máy bạn. Ứng dụng nghe khoảng 30 giây âm thanh, bắt đầu sau 20 giây đầu tiên. Kết quả hiển thị trong màn hình đang phát (ví dụ "120 BPM · A thứ"). Chỉ những con số này được gửi đến Beatra, không bao giờ gửi âm thanh, và chúng giúp radio và phần gợi ý chọn những bài hợp nhau.

## Bộ nhớ đệm ngoại tuyến

Bài hát bạn phát được lưu trên máy để phát ngay và nghe được khi không có mạng. Trong **Cài đặt → Bộ nhớ → Bộ nhớ đệm ngoại tuyến**, bạn chọn dung lượng tối đa được dùng: 1, 2, 5 hoặc 10 GB. Khi chạm giới hạn, những bài đã lâu nhất không phát sẽ bị xóa trước.

Cũng ở mục này, bạn thấy dung lượng đã dùng và số bài đang lưu. **Xóa bộ nhớ đệm** xóa toàn bộ bài đã lưu cùng lúc. Không có gì khác bị ảnh hưởng; bài hát chỉ đơn giản được tải lại vào lần sau bạn phát.

## Cập nhật

**Tự động cập nhật** được bật sẵn. Phiên bản mới được tải ở chế độ nền, được kiểm tra bằng chữ ký số của dự án trước khi cài, và được dùng vào lần tới Beatra khởi động. Khi bản cập nhật sẵn sàng, bạn có thể bấm **Khởi động lại** để dùng ngay, hoặc **Để sau**.

- Để tắt, vào **Cài đặt → Cập nhật** và tắt **Tự động cập nhật**.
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
- Mỗi phút một lần: một mã cài đặt ẩn danh (giá trị ngẫu nhiên, không liên kết với tài khoản của bạn), phiên bản ứng dụng và loại hệ điều hành (Windows, macOS hoặc Linux). Dữ liệu này chỉ dùng để đếm số lượt cài đặt và số ứng dụng đang trực tuyến.
- Các lần kiểm tra cập nhật tới GitHub.
- Các lần kiểm tra thông báo chung, kèm phiên bản ứng dụng, hệ điều hành và ngôn ngữ để hiển thị đúng thông báo.

Không có quảng cáo và không có công cụ phân tích của bên thứ ba. Đọc đầy đủ [Chính sách quyền riêng tư](https://beatra.app/privacy) và [Điều khoản sử dụng](https://beatra.app/terms).

## Premium

Premium được mua trên trang web, không phải trong ứng dụng. **Cài đặt → Tài khoản → Nâng cấp Premium** sẽ mở beatra.app. Gói của bạn hiển thị trong **Cài đặt → Tài khoản**, cạnh tên bạn.

## Khắc phục sự cố và câu hỏi thường gặp

### Bài hát không phát hoặc dừng giữa chừng

Thử một bài khác và kiểm tra kết nối mạng. Bài hát đến từ một nguồn bên thứ ba, nên một bài cụ thể có thể không còn khả dụng. Nếu chuyện này lặp lại với cùng một bài, hãy báo lỗi (xem bên dưới).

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

Tạo một issue trên [GitHub Issues](https://github.com/umutxyp/beatra-player/issues). Ghi rõ hệ điều hành, phiên bản Beatra (xem trong **Cài đặt → Giới thiệu**) và bạn đã làm gì trước khi lỗi xảy ra.

Đừng đăng lỗi bảo mật lên issue công khai. Hãy báo riêng theo hướng dẫn trong [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md).
