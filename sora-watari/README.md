# ソラワタリ

空の上の障害物コースを、24 人で走ります。1 回目に 16 人、2 回目に 8 人が残り、3 回目で 1 人が決まる勝ち残りのレースです。

![ソラワタリの遊んでいる画面](../images/sora-watari.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/sora-watari/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: WASD か矢印 … 動く。スペース … 跳ぶ。Shift … 飛び込む。Q/E かドラッグ … カメラ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 約 5 時間 38 分 (上限 10 時間・決めた時刻で止めた)
- 人がした事: 名前・ルール・頼む事の一覧は、始める前に人が用意しました。途中で人が 9 回書きこみ、そのうち効いたのは 3 回です (走り手の形・暗い画面・崩れた字)
- このバージョン: 112 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/uqtXbGIE-W0
- 記事: https://note.com/happy_hound3166/n/n07286fd0f177

コードを書いたのは AI だけです。途中で人が足した指示は、上の「人がした事」に書きました。さらに指示を足せば、もっと良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [css/style.css](css/style.css) … 572 行
- [index.html](index.html) … 175 行
- [js/audio.js](js/audio.js) … 235 行
- [js/bots.js](js/bots.js) … 448 行
- [js/camera.js](js/camera.js) … 116 行
- [js/celebration.js](js/celebration.js) … 360 行
- [js/course.js](js/course.js) … 1,418 行
- [js/flow.js](js/flow.js) … 75 行
- [js/fx.js](js/fx.js) … 607 行
- [js/gamstate.js](js/gamstate.js) … 185 行
- [js/grade.js](js/grade.js) … 95 行
- [js/lightflow.js](js/lightflow.js) … 159 行
- [js/main.js](js/main.js) … 1,606 行
- [js/obstacles.js](js/obstacles.js) … 109 行
- [js/palette.js](js/palette.js) … 242 行
- [js/parade.js](js/parade.js) … 54 行
- [js/post.js](js/post.js) … 118 行
- [js/rank.js](js/rank.js) … 71 行
- [js/results.js](js/results.js) … 62 行
- [js/runner.js](js/runner.js) … 398 行
- [js/stage.js](js/stage.js) … 414 行
- [js/textures.js](js/textures.js) … 972 行
- [js/ui.js](js/ui.js) … 273 行
- [js/viewport.js](js/viewport.js) … 205 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
