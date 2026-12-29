# Threshold-Miku Light

[English](README.md) | [简体中文](README_zh.md) | **日本語**

![Threshold-Miku Light](screenshots/preview-header.jpg)

初音ミクをテーマにした、明るいすりガラス風の Steam スキンです。[SFP](https://github.com/PhantomGamers/SFP) と [Millennium](https://steambrew.app/) に対応しています。Steam のダークな UI を、ミクのティール（`#39C5BB`）をアクセントにしたほぼ白のすりガラスに変え、背景にはアニメイラストを敷きます。ライブラリ、ゲーム詳細、コレクション、ダウンロード、フレンド & チャット、設定、ダイアログ、メニューまでカバーし、ほぼすべて CSS で実装しています。（オペレーターにおつなぎします）

---

## プレビュー

スクリーンショットは日本語版の Steam クライアントです。スキンはどの言語の Steam でも使えます。

### ライブラリ
![Library](screenshots/library.png)

### ゲーム詳細
![Game](screenshots/game.png)

### フレンドリスト & チャット
| フレンドリスト | チャットウィンドウ |
|----------|----------|
| ![Friends](screenshots/friends.png) | ![Chat](screenshots/chat.png) |

### 設定
![Settings](screenshots/settings.png)

### ダウンロード
![Download](screenshots/download.png)

---

## インストール

1. [Releases](https://github.com/yingzeliangzi/Threshold-Miku-Light/releases/latest) から `Miku.zip` をダウンロードして展開し、`Miku` フォルダを `Steam\steamui\skins\` に入れます（旧バージョンはそのまま上書き）。
2. **SFP**：Settings → Steam Skin → **Miku** を選択し、**CSS を注入**（Inject CSS）と **JavaScript を注入**（Inject JavaScript）にチェックを入れます。
   **Millennium**：**Threshold-Miku-Light** を選択します。
3. Steam を完全に終了（Steam → 終了）してから起動し直します。

スクリプト（JavaScript を注入）がするのは 4 つだけです：最初に開いたストア / コミュニティページにも背景を表示する、ウィンドウのタイトルバーでもスキンのカーソルを表示する（ウィンドウの移動はスキンが行います）、右クリックメニューのウィンドウをメニューの大きさに合わせる、ページの上に重なって開くコミュニティの投稿に、押せる「トップに戻る」ボタンを付ける。ほかはすべて CSS です。

---

## 特長

- **どこでもすりガラス**：ほぼ白の半透明パネル + 濃い色の文字で、背景イラストの色はそのまま。ライブラリ、ダウンロード、フレンドリスト、チャット、設定はそれぞれ別のイラストです。
- **ライブラリ & ゲーム詳細**：明るいサイドバーでインストール済みのゲームはティール、ティールのプレイボタン、アクティビティ・レビュー・DLC・ニュース・コレクションは明るいガラスのカード。What's New は非表示（What's New が好きな人なんていないよね!!!）
- **フレンド & チャット**：Discord 風の丸いアバター + ステータスの点、白とティールの吹き出し、明るい絵文字ピッカー。
- **設定・ダイアログ・メニュー**：明るい設定行、ティールのトグル、明るいドロップダウン。右クリック・通知・アカウントのメニューも明るい色です。
- **ストア & コミュニティページ**：背景を透明にし、淡いティールのベール越しにイラストが見えます。
- **細部**：PC に PingFang SC が入っていれば PingFang SC（みんな、PingFang ってきれいだと思わない？）、なければ同梱の Inter + Noto Sans で表示（Steam が対応するすべての言語をカバー）。カスタムカーソル、細いティールのスクロールバー。

**カスタマイズ**：色はすべて `global.css` の `:root` にある変数です（[colorany.com の Miku カラーパレット](https://colorany.com/color-palettes/miku-color-palettes/) を参考にしています）。背景画像は `imgs/` にあります：`mainBG.jpg`（ライブラリとサインイン）、`downloadBG.jpg`、`friendsBG.jpg`、`chatBG.jpg`、`settingsBG.jpg`。同じ名前の画像に差し替えるだけです。

---

## Steam のアップデート後

Steam のクラス名は `sLdtmSh8EWA-` のようなハッシュで、大きなアップデートで変わることがあります。`tools/` のツールは Steam 自身のファイルからクラス名を読み出し、スキンを新しい名前に移行し、スキンが届いていない部分を探します。

準備：`Steam\` フォルダに空のファイル `.cef-enable-remote-debugging` を作って Steam を再起動し、[Node.js](https://nodejs.org/) 22 以降と Python 3 をインストールします。`tools/` で実行：

```bash
python steamclass.py export            # Steam のファイルからクラスの一覧を読み込む
python steamclass.py check             # スキン内で無効になったクラスを一覧表示
python steamclass.py migrate --write   # 新しいハッシュ名に書き換え（--write なしでプレビュー）
python steamclass.py snapshot          # 次のアップデートに備えて新しい状態を記録
```

`uicheck.py`、`crawl.mjs`、`cssprobe.mjs` は暗い部分や読みにくい文字を探すツールです。`crawl.mjs` は Steam のページを順に開いて確認し、`cssprobe.mjs` はページを開かずに Steam の CSS ルールを確認します。各スクリプトの先頭にコマンドの一覧があります。

---

## クレジット

- インスピレーション：[Threshold-Miku by Jack-Myth](https://github.com/Jack-Myth/Threshold-Miku)（Steam が Chromium ベースに変わる前にずっと使っていたスキン。約 3 年ぶりに、ここに再現しました）
- ベース：[blueArchiveSteamSkin by EugeneXXXie](https://github.com/EugeneXXXie/blueArchiveSteamSkin)
- フレンドリストのアバター：Discord 風の丸いアバターとステータスの点は [Steam Friends / Chat Skin by LaserFlash](https://github.com/LaserFlash/steam-chat-skin) を参考にしています（現在の Steam の UI と初音ミクの配色に合わせて作り直しており、コードはコピーしていません）
- フォント：[Inter](https://github.com/rsms/inter) と [Noto Sans](https://github.com/notofonts)。スキンに必要な文字だけに絞ったもので、[SIL Open Font License](fonts/OFL.txt) に従います
