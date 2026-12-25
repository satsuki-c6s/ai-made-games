# 風車谷ドリフト杯 (QUASAR の 2 ビット)

風車の並ぶ谷を、8 台で 3 周する、カートのレースです。コースは 3 本あります。

![風車谷ドリフト杯の遊んでいる画面](../../images/drift-bits-quasar-q2.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/drift-bits/quasar-q2/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: W … アクセル。S … ブレーキ。A/D か ← → … 曲がる。Shift … ドリフト。E … 道具。R … 走り直し
- 作った AI: Qwen4-35B-A3B (QUASAR の 2 ビット (Q2_K_XL))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 5 時間
- 人がした事: お題・ルール・30 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 43 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/xnelfmaI9CU
- 記事: https://note.com/happy_hound3166/n/nd6af4255578e

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../../DIFF.md))。

- [audio.js](audio.js) … 366 行
- [birds.js](birds.js) … 127 行
- [bots.js](bots.js) … 274 行
- [camera.js](camera.js) … 111 行
- [collisions.js](collisions.js) … 177 行
- [fx.js](fx.js) … 309 行
- [hud.js](hud.js) … 225 行
- [index.html](index.html) … 248 行
- [items.js](items.js) … 725 行
- [kart.js](kart.js) … 844 行
- [main.js](main.js) … 796 行
- [postfx.js](postfx.js) … 106 行
- [results.js](results.js) … 223 行
- [safety.js](safety.js) … 32 行
- [state.js](state.js) … 71 行
- [title.js](title.js) … 135 行
- [world.js](world.js) … 1,597 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
