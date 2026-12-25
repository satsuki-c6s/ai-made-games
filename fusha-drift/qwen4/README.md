# 風車谷ドリフト杯 (Qwen4)

風車の並ぶ谷を、8 台で 3 周する、カートのレースです。コースは 3 本あります。

![風車谷ドリフト杯の遊んでいる画面](../../images/fusha-drift-qwen4.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/fusha-drift/qwen4/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: W … アクセル。S … ブレーキ。A/D か ← → … 曲がる。Shift … ドリフト。E … 道具。R … 走り直し。← → … コースを選ぶ
- 作った AI: Qwen4-35B-A3B (UD-Q4_K_M (Unsloth の GGUF))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 5 時間
- 人がした事: お題・ルール・32 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 28 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/T__TI9dnjdA
- 記事: https://note.com/happy_hound3166/n/n6ee96bc6f7df

分かっている事:

- もう 1 つの AI (Qwen3.8-27B) にも同じお題を渡しましたが、5 時間で動く物が残らなかったので、置いていません

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 261 行
- [js/audio.js](js/audio.js) … 261 行
- [js/hud.js](js/hud.js) … 294 行
- [js/itemcollide.js](js/itemcollide.js) … 114 行
- [js/items.js](js/items.js) … 721 行
- [js/kart.js](js/kart.js) … 270 行
- [js/launch.js](js/launch.js) … 33 行
- [js/main.js](js/main.js) … 1,314 行
- [js/particles.js](js/particles.js) … 166 行
- [js/result.js](js/result.js) … 48 行
- [js/title.js](js/title.js) … 162 行
- [js/track.js](js/track.js) … 483 行
- [js/vehiclecollide.js](js/vehiclecollide.js) … 153 行
- [js/world.js](js/world.js) … 815 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
