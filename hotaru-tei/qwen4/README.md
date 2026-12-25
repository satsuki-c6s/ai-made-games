# 蛍火艇と霧の環礁 (Qwen4)

夜の霧の海で、小さな舟を動かして光の弾を撃つ、上から見たシューティングです。

![蛍火艇と霧の環礁の遊んでいる画面](../../images/hotaru-tei-qwen4.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/hotaru-tei/qwen4/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: WASD … 動く。矢印かマウス … 狙う。J かクリック … 光の弾。K … すべる。L … 灯りの輪
- 作った AI: Qwen4-35B-A3B (UD-Q4_K_M (Unsloth の GGUF))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 5 時間
- 人がした事: お題・ルール・30 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 35 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/y87iFK8KJGg
- 記事: https://note.com/happy_hound3166/n/n2e88fc9e3c6c

分かっている事:

- もう 1 つの AI (Qwen3.8-27B) にも同じお題を渡しましたが、5 時間で動く物が残らなかったので、置いていません

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../../DIFF.md))。

- [index.html](index.html) … 334 行
- [js/audio.js](js/audio.js) … 293 行
- [js/boat.js](js/boat.js) … 186 行
- [js/enemies.js](js/enemies.js) … 1,515 行
- [js/fx.js](js/fx.js) … 506 行
- [js/main.js](js/main.js) … 1,073 行
- [js/palette.js](js/palette.js) … 330 行
- [js/postfx.js](js/postfx.js) … 138 行
- [js/waves.js](js/waves.js) … 94 行
- [js/world.js](js/world.js) … 698 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
