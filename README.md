# Threshold-Miku Light

**English** | [简体中文](README_zh.md) | [日本語](README_ja.md)

![Threshold-Miku Light](screenshots/preview-header.jpg)

A light, glassy Hatsune Miku skin for the Steam client, for [SFP](https://github.com/PhantomGamers/SFP) and [Millennium](https://steambrew.app/). Steam's dark UI becomes near-white frosted glass with Miku teal (`#39C5BB`) accents and anime artwork behind it, across the library, game pages, collections, downloads, friends & chat, settings, dialogs and menus. Almost everything is CSS. (Connecting you to a human agent…)

---

## Preview

The screenshots use the Japanese Steam client; the skin works with any Steam language.

### Library
![Library](screenshots/library.png)

### Game page
![Game](screenshots/game.png)

### Friends list & chat
| Friends list | Chat window |
|----------|----------|
| ![Friends](screenshots/friends.png) | ![Chat](screenshots/chat.png) |

### Settings
![Settings](screenshots/settings.png)

### Downloads
![Download](screenshots/download.png)

---

## Install

1. Download `Miku.zip` from [Releases](https://github.com/yingzeliangzi/Threshold-Miku-Light/releases/latest), extract it and put the `Miku` folder in `Steam\steamui\skins\` (overwrite an older version).
2. **SFP**: Settings → Steam Skin → choose **Miku**, and enable **Inject CSS** and **Inject JavaScript**.
   **Millennium**: choose **Threshold-Miku-Light**.
3. Fully quit Steam (Steam → Exit) and start it again.

The scripts (Inject JavaScript) do four small things: show the background on the first store / community page you open, keep the skin's cursor over window title bars (the skin moves the window itself), size right-click menu windows to fit, and add a working "back to top" button to community posts that open over a page. Everything else is CSS.

---

## Features

- **Frosted glass everywhere**: near-white translucent panels with dark text, so the background art keeps its own colours. The library, downloads, friends list, chat and settings each have their own artwork.
- **Library & game pages**: light sidebar with installed games in teal, a teal Play button, and light glass cards for activity, reviews, DLC, news and collections. What's New is hidden (nobody actually likes it, right!!!)
- **Friends & chat**: Discord-style round avatars with status dots, white and teal message bubbles, a light emoji picker.
- **Settings, dialogs & menus**: light setting rows, teal toggles, light dropdowns, and light right-click, notification and account menus.
- **Store & community pages**: transparent, with the artwork showing through a soft teal veil.
- **Details**: the PingFang SC font if it is installed on your PC (don't you all think it looks great?), otherwise the bundled Inter + Noto Sans, which cover every language Steam offers; a custom cursor, thin teal scrollbars.

**Customising**: every colour is a variable in `:root` of `global.css` (based on the [Miku palettes on colorany.com](https://colorany.com/color-palettes/miku-color-palettes/)). The backgrounds are in `imgs/`: `mainBG.jpg` (library and sign-in), `downloadBG.jpg`, `friendsBG.jpg`, `chatBG.jpg` and `settingsBG.jpg`; replace them with your own images of the same name.

---

## After a Steam update

Steam's class names are hashes such as `sLdtmSh8EWA-` and can change with big updates. The tools in `tools/` read the class names from Steam's own files, move the skin to the new ones and look for parts the skin misses.

Setup: create an empty file `.cef-enable-remote-debugging` in the `Steam\` folder and restart Steam, then install [Node.js](https://nodejs.org/) 22+ and Python 3. In `tools/`:

```bash
python steamclass.py export            # read the class table from Steam's files
python steamclass.py check             # list classes in the skin that no longer exist
python steamclass.py migrate --write   # rename them to the new hashes (leave out --write to preview)
python steamclass.py snapshot          # save the new state for the next update
```

`uicheck.py`, `crawl.mjs` and `cssprobe.mjs` find dark areas and hard-to-read text: `crawl.mjs` walks through Steam's pages, `cssprobe.mjs` checks Steam's CSS rules without opening them. Each script lists its commands at the top.

---

## Credits

- Inspired by: [Threshold-Miku by Jack-Myth](https://github.com/Jack-Myth/Threshold-Miku) (the skin I always used before Steam switched to its Chromium-based UI; nearly 3 years later, here it is, recreated)
- Based on: [blueArchiveSteamSkin by EugeneXXXie](https://github.com/EugeneXXXie/blueArchiveSteamSkin)
- Friends list avatars: the Discord-style round avatars and status dots are inspired by [Steam Friends / Chat Skin by LaserFlash](https://github.com/LaserFlash/steam-chat-skin) (re-implemented here for the current Steam UI and the Miku colours; no code copied)
- Fonts: [Inter](https://github.com/rsms/inter) and [Noto Sans](https://github.com/notofonts), trimmed to the characters the skin needs, under the [SIL Open Font License](fonts/OFL.txt)
