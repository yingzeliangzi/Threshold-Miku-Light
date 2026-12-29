# Threshold-Miku Light

[English](README.md) | **简体中文** | [日本語](README_ja.md)

![Threshold-Miku Light](screenshots/preview-header.jpg)

一款以初音未来为主题的 Steam 亮色毛玻璃皮肤，支持 [SFP](https://github.com/PhantomGamers/SFP) 和 [Millennium](https://steambrew.app/)。把 Steam 默认的深色界面改成接近纯白的毛玻璃，以初音青（`#39C5BB`）点缀，背后是动漫插画，覆盖游戏库、游戏详情、收藏夹、下载、好友列表与聊天、设置、对话框和各种菜单，几乎全部由 CSS 实现。(转人工)

---

## 预览

截图使用的是日文版 Steam 客户端，皮肤适用于任何语言的 Steam。

### 游戏库
![Library](screenshots/library.png)

### 游戏详情
![Game](screenshots/game.png)

### 好友列表 & 聊天
| 好友列表 | 聊天窗口 |
|----------|----------|
| ![Friends](screenshots/friends.png) | ![Chat](screenshots/chat.png) |

### 设置页面
![Settings](screenshots/settings.png)

### 下载页面
![Download](screenshots/download.png)

---

## 安装

1. 从 [Releases](https://github.com/yingzeliangzi/Threshold-Miku-Light/releases/latest) 下载 `Miku.zip`，解压得到 `Miku` 文件夹，放入 `Steam\steamui\skins\`（已装旧版的直接覆盖）。
2. **SFP**：Settings → Steam Skin → 选择 **Miku**，勾选 **注入CSS** 和 **注入Javascript**。
   **Millennium**：选择 **Threshold-Miku-Light**。
3. 完全退出 Steam（Steam → 退出）后重新打开。

脚本（注入Javascript）只做四件小事：让第一次打开的商店 / 社区页面也显示背景；让窗口标题栏上也显示皮肤的指针（由皮肤自己移动窗口）；让右键菜单的窗口大小贴合菜单；给盖在页面上打开的社区内容加一个能点的“回到顶部”按钮。其余全部是 CSS。

---

## 特色

- **处处毛玻璃**：接近纯白的半透明面板 + 深色文字，背景图保持自己的颜色；游戏库、下载、好友列表、聊天、设置各有各的插画。
- **游戏库 & 游戏详情**：浅色侧边栏，已安装的游戏显示为初音青；青色开始按钮；动态、评测、DLC、新闻、收藏夹都是浅色玻璃卡片。What's New 已隐藏（没有人会喜欢这个 What's New 吧!!!）
- **好友 & 聊天**：Discord 风格的圆形头像 + 状态圆点，白色 / 青色聊天气泡，浅色表情选择器。
- **设置、对话框 & 菜单**：浅色设置行、青色开关、浅色下拉列表，右键菜单、通知菜单、账户菜单也都是浅色。
- **商店 & 社区页面**：背景透明，透过一层淡淡的青色薄纱看到插画。
- **细节**：电脑上装了苹方（PingFang SC）时使用苹方（你们不觉得苹方很好看吗），否则使用自带的 Inter + Noto Sans，覆盖 Steam 提供的所有语言；自定义鼠标指针、细长的青色滚动条。

**自定义**：所有颜色都是 `global.css` 里 `:root` 的变量（参考了 [colorany.com 的 Miku 配色](https://colorany.com/color-palettes/miku-color-palettes/)）。背景图在 `imgs/` 里：`mainBG.jpg`（游戏库和登录窗口）、`downloadBG.jpg`、`friendsBG.jpg`、`chatBG.jpg`、`settingsBG.jpg`，换成同名的图片即可。

---

## Steam 更新后

Steam 的 class 名是 `sLdtmSh8EWA-` 这样的乱码，大更新后可能会变。`tools/` 里的工具从 Steam 自己的文件里读出 class 名，把皮肤迁移到新名字，并查找皮肤没有覆盖到的地方。

准备：在 `Steam\` 目录下新建一个空文件 `.cef-enable-remote-debugging` 并重启 Steam，再安装 [Node.js](https://nodejs.org/) 22+ 和 Python 3。在 `tools/` 下运行：

```bash
python steamclass.py export            # 从 Steam 的文件里读出 class 列表
python steamclass.py check             # 列出皮肤里已失效的 class
python steamclass.py migrate --write   # 改成新的乱码（去掉 --write 只预览）
python steamclass.py snapshot          # 记录新状态，供下次更新使用
```

`uicheck.py`、`crawl.mjs` 和 `cssprobe.mjs` 用来找深色区域和看不清的文字：`crawl.mjs` 逐页打开 Steam 检查，`cssprobe.mjs` 不用打开页面，直接检查 Steam 的 CSS 规则。每个脚本开头都列出了它的命令。

---

## 致谢

- 灵感来源：[Threshold-Miku by Jack-Myth](https://github.com/Jack-Myth/Threshold-Miku) (在Steam更改为Chromium内核之前一直在使用的皮肤，时隔接近3年，特此还原)
- 框架来源：[blueArchiveSteamSkin by EugeneXXXie](https://github.com/EugeneXXXie/blueArchiveSteamSkin)
- 好友列表头像：Discord 风格的圆形头像和状态圆点参考了 [Steam Friends / Chat Skin by LaserFlash](https://github.com/LaserFlash/steam-chat-skin)（按当前 Steam 界面和初音配色重新实现，未复制代码）
- 字体：[Inter](https://github.com/rsms/inter) 和 [Noto Sans](https://github.com/notofonts)，只保留皮肤需要的字符，遵循 [SIL 开源字体许可证](fonts/OFL.txt)
