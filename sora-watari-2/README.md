# ソラワタリ (もう 10 時間直した回)

空の上の障害物コースを、24 人で走ります。1 回目に 16 人、2 回目に 8 人が残り、3 回目で 1 人が決まる勝ち残りのレースです。前の「ソラワタリ」の続きから、もう 10 時間作らせました。

![ソラワタリ (もう 10 時間直した回)の遊んでいる画面](../images/sora-watari-2.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/sora-watari-2/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: WASD か矢印 … 動く。スペース … 跳ぶ。Shift … 飛び込む。Q/E かドラッグ … カメラ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 前の回の続きから、もう 10 時間
- 人がした事: 元になった前の回では、途中で人が 9 回書きこみ、そのうち効いたのは 3 回です。続きを始める前に、その書きこみのうち、AI のメモの一番上に残っていた 5 行を外しました。この 10 時間の間、人は中身の指示を足していません
- このバージョン: 99 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/WrtE4Tq2Yrg
- 記事: https://note.com/happy_hound3166/n/n956ecc5a6bb8

コードを書いたのは AI だけです。途中で人が足した指示は、上の「人がした事」に書きました。さらに指示を足せば、もっと良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [css/style.css](css/style.css) … 1,159 行
- [index.html](index.html) … 391 行
- [js/audio.js](js/audio.js) … 943 行
- [js/best.js](js/best.js) … 149 行
- [js/bots.js](js/bots.js) … 1,020 行
- [js/camera.js](js/camera.js) … 388 行
- [js/celebration.js](js/celebration.js) … 463 行
- [js/course.js](js/course.js) … 2,980 行
- [js/flow.js](js/flow.js) … 75 行
- [js/fx.js](js/fx.js) … 914 行
- [js/gamstate.js](js/gamstate.js) … 228 行
- [js/grade.js](js/grade.js) … 136 行
- [js/lightflow.js](js/lightflow.js) … 159 行
- [js/main.js](js/main.js) … 2,548 行
- [js/obstacles.js](js/obstacles.js) … 200 行
- [js/palette.js](js/palette.js) … 293 行
- [js/parade.js](js/parade.js) … 54 行
- [js/post.js](js/post.js) … 128 行
- [js/rank.js](js/rank.js) … 71 行
- [js/results.js](js/results.js) … 75 行
- [js/runner.js](js/runner.js) … 415 行
- [js/stage.js](js/stage.js) … 949 行
- [js/textures.js](js/textures.js) … 2,202 行
- [js/ui.js](js/ui.js) … 585 行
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
