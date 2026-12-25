# AI が作ったゲーム

家の PC で動く AI (ローカル AI) に作らせたゲームの、コードと遊べるページです。YouTube チャンネル「さつきのOSS研究室」で作った物を置いています。

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/

| ゲーム | 作った AI | 使った PC | 時間 | |
|---|---|---|---|---|
| [ころころ鏡もち](mochi/) | Qwen4-35B-A3B | RTX 5080 (16GB) の PC 1 台 | 10 時間 | [遊ぶ](https://satsuki-c6s.github.io/ai-made-games/mochi/) ・ [動画](https://youtu.be/F1IkjPSQrEA) |
| [のせのせ引っ越し便](truck/) | Qwen4-35B-A3B | M1 Pro (32GB) の Mac 1 台 | 10 時間 | [遊ぶ](https://satsuki-c6s.github.io/ai-made-games/truck/) |

## 知っておいてほしい事

- コードは AI が書いたままです。1 字も直していません
- ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります
- 誤りが残っている物もあります。直さずに、そのまま置いています。分かっている事は、ゲームごとの「コードと説明」に書きました
- ルールの表や頼みの文は、始める前に用意した物です。どこまで人が決めたかは、ゲームごとの説明に書いています
- 人が遊んで楽しいかは、測っていません
- パソコンのブラウザ (Chromium) で開いて、動く事を確かめました。スマホで動くかは確かめていません
- 1 回ずつの結果です。もう一度作らせれば、別の物が出ます

元の file と同じかどうかは [DIFF.md](DIFF.md) に書いています。

## 手元で動かす

### 1. ダブルクリックで開く

1. [コードの置き場](https://github.com/satsuki-c6s/ai-made-games) の緑の「Code」ボタンを押して、「Download ZIP」を選びます
2. 出てきた ZIP を解凍します
3. ゲームのフォルダの `index.html` をダブルクリックします。この方法で動くのは `mochi` です。ほかは、ブラウザが読みこみを止めるので、2 つ目の方法で開いてください

### 2. 自分の PC の中のサーバーで開く (Node.js が要ります)

```
git clone https://github.com/satsuki-c6s/ai-made-games.git
cd ai-made-games
npx serve .
```

出てきた URL をブラウザで開いて、一覧からゲームを選んでください。初めての時は、`serve` を入れてよいか聞かれるので、`y` を押します。URL を手で打つ時は、最後に `/` を付けてください (例: 出てきた URL の後に `/mochi/`)。

## ライセンス

このリポジトリのコードは MIT ライセンスです ([LICENSE](LICENSE))。ゲームが使っている部品は、それぞれのフォルダにある LICENSE に従います。
