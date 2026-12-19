# Beatra 使用指南

本指南介绍如何安装 Beatra、如何登录，以及最常用的几项设置。**加粗** 的文字与应用界面上显示的完全一致。

## Beatra 是什么

Beatra 是 [Beatra](https://beatra.app) 的桌面客户端。你的歌单、喜欢的歌曲、播放记录和电台，与你在网页和 Discord 上使用的是同一套。

它和网页播放器最大的不同在于：播放过的歌曲会保存在你的电脑上。因此音质更好、点开就能播放，而且听过的歌在断网时也能继续播放。

支持的系统：

- Windows 10 和 11
- macOS 10.14.6（Mojave）及更高版本
- Linux：Ubuntu 22.04、Debian 12、Fedora 36 及更高版本（只要有 WebKitGTK 4.1 即可）

![Beatra 主页](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/home.png)

## 安装

在 [Releases 页面](https://github.com/umutxyp/beatra-player/releases/latest) 下载适合你系统的文件。

| 系统 | 文件 |
|---|---|
| Windows | `.exe` 安装程序（也可以用 `.msi`） |
| macOS，Apple 芯片（M1 及以后） | 文件名带 `aarch64` 的 `.dmg` |
| macOS，Intel | 文件名带 `x64` 的 `.dmg` |
| Linux | `.AppImage`、`.deb`（Ubuntu、Debian）或 `.rpm`（Fedora） |

**macOS：** 目前的安装包可能还没有经过 Apple 公证。如果 macOS 提示无法打开该应用，请在“应用程序”文件夹中右键点按（或按住 Control 点按）Beatra，选择 **打开**，然后确认。也可以前往 **系统设置 → 隐私与安全性**，点按 **仍要打开**。这一步只需要做一次。

**Windows：** 如果 SmartScreen 显示“Windows 已保护你的电脑”，请点击 **更多信息**，再点击 **仍要运行**。

**Linux AppImage：** 运行前先给文件加上可执行权限：

```sh
chmod +x Beatra_*.AppImage
./Beatra_*.AppImage
```

## 登录

1. 点击 **使用 Discord 继续**，浏览器会打开 beatra.app。
2. 在网页上确认登录。
3. 回到 Beatra，应用会自动完成登录。

登录是在浏览器里的 beatra.app 上进行的，所以你的 Discord 密码不会经过本应用。

如果你关掉了浏览器标签页，或在网页上点了取消，Beatra 会停止等待，并告诉你发生了什么，不会一直卡在那里。如果不小心关掉了标签页，可以在应用里点 **重新打开浏览器**。你也可以随时点应用里的 **取消**。

要退出登录，打开 **设置 → 账号**，点击 **退出登录**。如果你在网站上选择在所有设备上退出，桌面应用也会一并退出。

![带有“使用 Discord 继续”按钮的欢迎页](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/welcome.png)

## 播放音乐

- **搜索** 可以找歌曲和歌手，也可以直接输入一种心情，比如“雨夜开车”。
- **歌单**、**喜欢的歌曲** 和 **最近播放** 都在 **音乐库** 里。歌单需要在 beatra.app 或 Discord 中创建。
- **播放队列**：在任意歌曲上选择 **下一首播放** 或 **添加到播放队列**。**随机播放** 和 **循环播放** 在播放栏里。
- **电台**：播放队列放完后，电台会接着播放推荐的歌曲。你也可以在某首歌上点 **开启电台** 来开始。它会优先挑选在速度和调性上能和上一首自然衔接的歌曲。
- **歌词**：有歌词的歌曲会显示歌词，支持的歌曲会随播放进度同步滚动。
- **正在播放**：可以从播放栏打开占满整个窗口的播放界面。
- **迷你播放器**：一个小窗口，适合不想让音乐占地方的时候。在 **设置 → 通用** 中打开 **迷你播放器始终置顶**，它就会一直显示在其他窗口上方。
- 键盘上的 **媒体键** 可以直接使用，系统自带的播放控制（例如 macOS 的控制中心、Windows 的媒体浮层）也可以控制 Beatra。
- **托盘 / 菜单栏图标**：打开 **关闭窗口后继续播放** 后，关闭窗口音乐也不会停，Beatra 会留在系统托盘或菜单栏中。通过图标可以选择 **显示 Beatra** 或 **退出 Beatra**。
- **通知**：如果想在每次换歌时收到提醒，请打开 **切换歌曲时显示通知**。
- 打开 **登录时打开 Beatra**，开机后应用会自动启动。

![Beatra 中的一个歌单](https://raw.githubusercontent.com/umutxyp/beatra-player/main/docs/screenshots/playlist.png)

## 声音

以下设置都在 **设置 → 音频** 中。

- **音量均衡**：让每首歌的响度保持接近，不用每换一首就去调音量。
- **淡入淡出**：让上一首渐渐过渡到下一首，可设为 0 到 12 秒。设为 0 时显示 **关闭（无缝播放）**，歌曲之间既没有停顿，也不会重叠。
- **均衡器**：共 10 个频段。可以选择一个 **预设**（**平直**、**低音增强**、**高音增强**、**人声**、**电子**、**原声**），也可以自己拖动频段，这时预设会变成 **自定义**。提升频段时，Beatra 会自动降低整体音量，避免声音失真。

**速度（BPM）和调性：** 歌曲播放时，Beatra 会在你的电脑上测量这首歌的速度和调性。它会从第 20 秒之后开始，分析大约 30 秒的音频。结果显示在正在播放界面中（例如“120 BPM · A 小调”）。发送给 Beatra 的只有这些数字，绝不会上传任何音频；这些数字用来帮助电台和推荐挑选彼此搭配的歌曲。

## 离线缓存

播放过的歌曲会保存在电脑上，下次能立即播放，离线也能听。在 **设置 → 存储 → 离线缓存** 中，可以选择允许占用的空间：1、2、5 或 10 GB。达到上限后，最久以前播放的歌曲会最先被删除。

这里也会显示已用空间和已保存的歌曲数量。点击 **清除缓存** 会一次性删除所有已保存的歌曲，不会影响其他内容；下次播放时歌曲会重新下载。

## 更新

**自动更新** 默认是开启的。新版本会在后台下载，安装前会用项目的签名进行校验，并在下次启动 Beatra 时生效。更新准备好后，可以点 **重启** 立即使用，或选择 **稍后**。

- 想关闭的话，前往 **设置 → 更新**，关掉 **自动更新**。
- 点击 **检查更新** 会立即检查。
- 如果更新失败，Beatra 会显示 **重试** 和 **下载页面** 的链接，你可以在下载页面手动获取最新版本。

## 公告

如果服务出现故障或有重要消息，Beatra 会在窗口顶部显示一条简短的公告，有时也会发送系统通知。看完之后可以把公告关掉。

## 语言

如果你电脑的语言属于 Beatra 支持的 30 种语言之一，Beatra 会以该语言启动，否则使用英语。要更改语言，请打开 **设置 → 通用 → 语言**。选择 **跟随系统** 表示与电脑的语言保持一致。

## 隐私简述

会离开你电脑的内容：

- 登录，通过 beatra.app 完成。
- 你在音乐库中的操作和播放记录（喜欢、歌单修改、播放历史），与网页播放器相同。
- 播放歌曲的速度和调性数字。
- 每分钟一次：一个匿名安装 ID（随机生成，与你的账号无关）、应用版本和操作系统类型（Windows、macOS 或 Linux）。仅用于统计安装数量和在线数量。
- 向 GitHub 检查更新。
- 检查公告，其中包含应用版本、操作系统和语言，以便显示合适的公告。

没有广告，也没有第三方统计分析。完整内容请阅读 [隐私政策](https://beatra.app/privacy) 和 [使用条款](https://beatra.app/terms)。

## Premium

Premium 在网站上购买，而不是在应用内购买。点击 **设置 → 账号 → 开通 Premium** 会打开 beatra.app。你当前的套餐显示在 **设置 → 账号** 中你的名字旁边。

## 常见问题与故障排除

### 歌曲无法播放或中途停止

换一首歌试试，并检查网络连接。歌曲来自第三方来源，某些歌曲可能会变得无法播放。如果同一首歌反复出现问题，请向我们反馈（见下文）。

### 提示“登录未完成，请重试。”

请再试一次。确认已经设置了默认浏览器，并且点击 **使用 Discord 继续** 时浏览器能正常打开。如果标签页被关掉了，请点 **重新打开浏览器**。

### 在 Linux 上无法启动

Beatra 需要 WebKitGTK 4.1，Ubuntu 22.04、Debian 12、Fedora 36 及更高版本都自带。如果应用能打开但歌曲无法播放，请安装 GStreamer 插件，例如在 Ubuntu 或 Debian 上：

```sh
sudo apt install gstreamer1.0-plugins-good
```

### 我的数据保存在哪里？

设置和歌曲缓存保存在系统的应用数据文件夹中，名称为 `app.beatra.desktop`：

| 系统 | 设置 | 歌曲缓存 |
|---|---|---|
| Windows | `%APPDATA%\app.beatra.desktop` | `%LOCALAPPDATA%\app.beatra.desktop` |
| macOS | `~/Library/Application Support/app.beatra.desktop` | `~/Library/Caches/app.beatra.desktop` |
| Linux | `~/.config/app.beatra.desktop` 和 `~/.local/share/app.beatra.desktop` | `~/.cache/app.beatra.desktop` |

登录信息保存在系统的安全凭据存储中：macOS 上是钥匙串，Windows 上是凭据管理器，Linux 上是 Secret Service（GNOME Keyring 或 KWallet）。

### 如何删除所有数据？

1. **设置 → 账号 → 退出登录**。
2. **设置 → 存储 → 清除缓存**。
3. 按系统的常规方式卸载 Beatra。
4. 删除上表中列出的 `app.beatra.desktop` 文件夹。

### 如何报告问题？

请在 [GitHub Issues](https://github.com/umutxyp/beatra-player/issues) 上提交 issue，写明你的系统、Beatra 版本（在 **设置 → 关于** 中可以看到），以及出问题之前你做了什么。

安全问题请不要发在公开的 issue 中，请按照 [SECURITY.md](https://github.com/umutxyp/beatra-player/blob/main/SECURITY.md) 中的说明私下报告。
