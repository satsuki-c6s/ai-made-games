# 風車谷ドリフト杯 (Unsloth の 2 ビット)

風車の並ぶ谷を、8 台で 3 周する、カートのレースです。コースは 3 本あります。

![風車谷ドリフト杯の遊んでいる画面](../../images/drift-bits-unsloth-q2.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/drift-bits/unsloth-q2/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: W … アクセル。S … ブレーキ。A/D か ← → … 曲がる。Shift … ドリフト。E … 道具。R … 走り直し。← → … コースを選ぶ
- 作った AI: Qwen4-35B-A3B (Unsloth の 2 ビット (UD-IQ2_S))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 5 時間
- 人がした事: お題・ルール・32 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 46 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/xnelfmaI9CU
- 記事: https://note.com/happy_hound3166/n/nd6af4255578e

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../../DIFF.md))。

- [index.html](index.html) … 192 行
- [js/audio.js](js/audio.js) … 241 行
- [js/camera.js](js/camera.js) … 96 行
- [js/dispose.js](js/dispose.js) … 25 行
- [js/fx.js](js/fx.js) … 435 行
- [js/items.js](js/items.js) … 818 行
- [js/kart.js](js/kart.js) … 876 行
- [js/main.js](js/main.js) … 668 行
- [js/rank.js](js/rank.js) … 43 行
- [js/track.js](js/track.js) … 653 行
- [js/ui.js](js/ui.js) … 619 行
- [js/world.js](js/world.js) … 1,035 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
