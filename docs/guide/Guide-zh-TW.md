# Beatra 使用說明

這份說明會介紹如何安裝 Beatra、如何登入，以及大家最常找的幾個設定。**粗體** 的文字就是 App 畫面上顯示的字樣。

## Beatra 是什麼

Beatra 是 [Beatra](https://beatra.app) 的桌面版 App。你的播放清單、喜歡的歌曲、播放紀錄和電台，都和你在網頁版、Discord 上用的一樣。

和網頁播放器最大的差別是：播過的歌曲會存在你的電腦裡。所以音質更好、按下去馬上就能播，而且聽過的歌在沒有網路時也能繼續播放。

支援的系統：

- Windows 10 與 11
- macOS 10.14.6（Mojave）或更新版本
- Linux：Ubuntu 22.04、Debian 12、Fedora 36 或更新版本（只要能用 WebKitGTK 4.1 即可）

![Beatra 首頁](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## 安裝

到 [Releases 頁面](https://github.com/umutxyp/beatra-player/releases/latest) 下載適合你系統的檔案。

| 系統 | 檔案 |
|---|---|
| Windows | `.exe` 安裝程式（也可以用 `.msi`） |
| macOS，Apple 晶片（M1 以後） | 檔名含 `aarch64` 的 `.dmg` |
| macOS，Intel | 檔名含 `x64` 的 `.dmg` |
| Linux | `.AppImage`、`.deb`（Ubuntu、Debian）或 `.rpm`（Fedora） |

**macOS：** 目前的版本可能還沒經過 Apple 公證。如果 macOS 顯示無法打開這個 App，請在「應用程式」檔案夾中按右鍵（或按住 Control 再按一下）Beatra，選擇 **打開**，然後再確認一次。也可以到 **系統設定 → 隱私權與安全性**，按一下 **強制打開**。這個步驟只需要做一次。

**Windows：** 如果 SmartScreen 出現「Windows 已保護您的電腦」，請按 **其他資訊**，再按 **仍要執行**。

**Linux AppImage：** 執行前先把檔案設為可執行：

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## 登入

1. 按一下 **使用 Discord 繼續**，瀏覽器會開啟 beatra.app。
2. 在網頁上同意登入。
3. 回到 Beatra，App 會自動完成登入。

登入是在瀏覽器裡的 beatra.app 上進行，所以你的 Discord 密碼完全不會經過 App。

如果你關掉瀏覽器分頁，或在網頁上按了取消，Beatra 會停止等待並告訴你發生了什麼事，不會一直空等。如果不小心關掉了分頁，可以在 App 裡按 **重新開啟瀏覽器**。你也可以隨時按 App 裡的 **取消**。

要登出的話，請開啟 **設定 → 帳號**，按一下 **登出**。如果你在網站上選擇從所有裝置登出，桌面版 App 也會跟著登出。

![有「使用 Discord 繼續」按鈕的歡迎畫面](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## 播放音樂

- **搜尋** 可以找歌曲和歌手，也可以直接輸入一種心情，例如「下雨的夜晚開車」。
- **播放清單**、**喜歡的歌曲** 和 **最近播放** 都在 **音樂庫** 裡。播放清單要在 beatra.app 或 Discord 上建立。
- **待播清單**：任何一首歌都可以選擇 **下一首播放** 或 **加入待播清單**。**隨機播放** 和 **重複播放** 在播放列上。
- **電台**：待播清單播完後，電台會接著播放推薦的歌曲。你也可以在歌曲上按 **開啟電台** 來開始。它會優先挑選速度和調性能和前一首自然銜接的歌曲。
- **歌詞**：有歌詞的歌曲會顯示歌詞，支援的歌曲會跟著播放進度同步捲動。
- **正在播放**：可以從播放列開啟佔滿整個視窗的播放畫面。
- **迷你播放器**：一個小視窗，適合不想讓音樂佔太多空間的時候。在 **設定 → 一般** 開啟 **迷你播放器永遠在最上層**，它就會一直顯示在其他視窗上面。
- 鍵盤上的 **媒體鍵** 可以直接使用，系統內建的播放控制（例如 macOS 的控制中心、Windows 的媒體浮動視窗）也能操作 Beatra。
- **系統匣 / 選單列圖示**：開啟 **關閉視窗後繼續播放** 後，關掉視窗音樂也不會停，Beatra 會留在系統匣或選單列。從圖示可以選擇 **顯示 Beatra** 或 **結束 Beatra**。
- **通知**：如果想在每次換歌時收到通知，請開啟 **切換歌曲時顯示通知**。
- 開啟 **登入時開啟 Beatra**，電腦開機後 App 就會自動啟動。

![Beatra 裡的一份播放清單](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## 聲音

以下設定都在 **設定 → 音訊** 裡。

- **音量標準化**：讓每首歌的響度差不多，不必每換一首就去調音量。
- **交叉淡入淡出**：讓前一首歌漸漸轉到下一首，可設定 0 到 12 秒。設為 0 時會顯示 **關閉（無縫播放）**，歌曲之間沒有空白，也不會重疊。
- **等化器**：共有 10 個頻段。可以選一個 **預設集**（**平坦**、**低音增強**、**高音增強**、**人聲**、**電子**、**原聲**），或自己調整頻段，這時預設集會變成 **自訂**。提高頻段時，Beatra 會自動降低整體音量，避免聲音破音。

**速度（BPM）與調性：** 歌曲播放時，Beatra 會在你的電腦上測量這首歌的速度和調性。它會從第 20 秒之後開始，分析大約 30 秒的音訊。結果會顯示在正在播放畫面上（例如「120 BPM · A 小調」）。傳送給 Beatra 的只有這些數字，絕對不會傳送任何音訊；這些數字能幫助電台和推薦功能挑出彼此搭配的歌曲。

## 離線快取

播過的歌曲會存在電腦裡，下次可以馬上播放，沒有網路也能聽。在 **設定 → 儲存空間 → 離線快取** 中，可以選擇允許使用的空間：1、2、5 或 10 GB。達到上限時，會先刪除最久以前播過的歌曲。

這裡也會顯示已使用的空間和已儲存的歌曲數。按 **清除快取** 會一次刪除所有已儲存的歌曲，其他資料不受影響；下次播放時歌曲會重新下載。

## 更新

**自動更新** 預設為開啟。新版本會在背景下載，安裝前會用專案的簽章驗證，並在下次啟動 Beatra 時生效。更新準備好之後，可以按 **重新啟動** 立即套用，或選擇 **稍後**。

- 若要關閉，請到 **設定 → 更新**，關掉 **自動更新**。
- 按 **檢查更新** 會馬上檢查。
- 如果更新失敗，Beatra 會顯示 **重試** 和 **下載頁面** 的連結，你可以從下載頁面手動取得最新版本。

## 公告

如果服務發生故障或有重要消息，Beatra 會在視窗上方顯示一則簡短的公告，有時也會發出系統通知。看完後可以把公告關掉。

## 語言

如果你電腦的語言是 Beatra 支援的 30 種語言之一，Beatra 就會用那個語言啟動，否則會使用英文。若要更改，請開啟 **設定 → 一般 → 語言**。選擇 **跟隨系統** 代表跟電腦的語言一致。

## 隱私權重點

會離開你電腦的資料：

- 登入，透過 beatra.app 進行。
- 你在音樂庫的操作和播放紀錄（喜歡、播放清單變更、收聽紀錄），和網頁播放器相同。
- 你播放的歌曲的速度與調性數字。
- 每分鐘一次：一組匿名安裝 ID（隨機產生，和你的帳號沒有關聯）、App 版本和作業系統類型（Windows、macOS 或 Linux）。只用來計算安裝數量和線上數量。
- 向 GitHub 檢查更新。
- 檢查公告，內容包含 App 版本、作業系統和語言，以便顯示合適的公告。

沒有廣告，也沒有第三方分析工具。完整內容請參閱 [隱私權政策](https://beatra.app/privacy) 和 [使用條款](https://beatra.app/terms)。

## Premium

Premium 要在網站上購買，不是在 App 內購買。按 **設定 → 帳號 → 升級 Premium** 會開啟 beatra.app。你目前的方案會顯示在 **設定 → 帳號** 中你的名字旁邊。

## 疑難排解與常見問題

### 歌曲無法播放或播到一半停止

換一首歌試試看，並檢查網路連線。歌曲來自第三方來源，某些歌曲可能會變得無法播放。如果同一首歌一直出問題，請回報給我們（見下方）。

### 出現「登入未完成，請再試一次。」

請再試一次。確認已經設定預設瀏覽器，而且按下 **使用 Discord 繼續** 時瀏覽器會正常開啟。如果分頁被關掉了，請按 **重新開啟瀏覽器**。

### 在 Linux 上無法啟動

Beatra 需要 WebKitGTK 4.1，Ubuntu 22.04、Debian 12、Fedora 36 及更新版本都已內建。如果 App 能開啟但歌曲無法播放，請安裝 GStreamer 外掛程式，例如在 Ubuntu 或 Debian 上：

```sh
sudo apt install gstreamer1.0-plugins-good
```

### 我的資料存在哪裡？

設定和歌曲快取存放在系統的 App 資料檔案夾中，名稱為 `app.beatra.desktop`：

| 系統 | 設定 | 歌曲快取 |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` 和 `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

登入資訊存放在系統的安全憑證儲存區：macOS 是鑰匙圈，Windows 是認證管理員，Linux 是 Secret Service（GNOME Keyring 或 KWallet）。

### 如何刪除所有資料？

1. **設定 → 帳號 → 登出**。
2. **設定 → 儲存空間 → 清除快取**。
3. 用系統一般的方式解除安裝 Beatra。
4. 刪除上表列出的 `app.beatra.desktop` 檔案夾。

### 如何回報問題？

請到 [GitHub Issues](https://github.com/umutxyp/beatra-player/issues) 建立 issue，並寫下你的系統、Beatra 版本（可在 **設定 → 關於** 查看），以及問題發生前你做了哪些操作。

安全性問題請不要發在公開的 issue。請依照 [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) 的說明私下回報。
