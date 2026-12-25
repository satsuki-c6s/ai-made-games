# 雲間の灯台 (RTX 5060 Ti の PC)

雲の海に浮かぶ島に塔を置いて、押し寄せる群れから灯台を守るゲームです。塔は 4 種類あり、置いた後に強くできます。

![雲間の灯台の遊んでいる画面](../images/kumoma-5060ti.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/kumoma-5060ti/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: Tab かクリック … 置き場を選ぶ。1〜4 … 塔を置く。U … 強くする。X … 売る。T … 狙い方。N かスペース … 波を呼ぶ。F … 速さ。WASD と Q/E … カメラ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5060 Ti 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 10 時間
- 人がした事: 題と舞台は人が決めました。作っている間、人は中身の指示を足していません
- このバージョン: 150 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/GqM9YD2gVq0
- 記事: https://note.com/happy_hound3166/n/ne4ee32a5dd03

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 992 行
- [js/audio.js](js/audio.js) … 521 行
- [js/geo.js](js/geo.js) … 351 行
- [js/main.js](js/main.js) … 4,201 行
- [js/music.js](js/music.js) … 419 行
- [js/palette.js](js/palette.js) … 11 行
- [js/textures.js](js/textures.js) … 514 行
- [js/towers.js](js/towers.js) … 406 行
- [js/world.js](js/world.js) … 2,595 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
