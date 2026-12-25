# 糸車峠のツムギ (Inkling 2)

夕方の峠を、左から右へ走って跳ぶ、横から見たアクションゲームです。糸のむちで相手を打ち、もう一度跳ぶと、たこの布でふわりと浮きます。

![糸車峠のツムギの遊んでいる画面](../../images/tsumugi-inkling2.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/tsumugi/inkling2/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: A/D か ← → … 走る。スペースか W … 跳ぶ (空中でもう 1 回)。J … 糸で打つ。K … すべる
- 作った AI: Inkling-2-Mini (UD-Q4_K_M (Unsloth の GGUF))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 5 時間
- 人がした事: お題・ルール・30 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 15 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/zkWCmABDMFk
- 記事: https://note.com/happy_hound3166/n/nb548da83f577

分かっている事:

- もう 1 つの AI (Qwen3.8-27B) にも同じお題を渡しましたが、5 時間で動く物が残らなかったので、置いていません

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../../DIFF.md))。

- [index.html](index.html) … 293 行
- [src/audio.js](src/audio.js) … 98 行
- [src/bloom.js](src/bloom.js) … 9 行
- [src/crow.js](src/crow.js) … 179 行
- [src/effects.js](src/effects.js) … 368 行
- [src/enemy.js](src/enemy.js) … 83 行
- [src/hud.js](src/hud.js) … 41 行
- [src/main.js](src/main.js) … 480 行
- [src/player.js](src/player.js) … 491 行
- [src/shuttle.js](src/shuttle.js) … 163 行
- [src/spider.js](src/spider.js) … 160 行
- [src/stage.js](src/stage.js) … 269 行
- [src/textures.js](src/textures.js) … 276 行
- [src/world.js](src/world.js) … 310 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
