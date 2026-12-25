# わたげ大行進 (人の注文を 4 つ足した回)

「わたげ大行進」に、人が言葉で注文を 4 つ出して、直させた物です。大王が見えるようになり、門と門の間が長くなり、敵が増えました。

![わたげ大行進 (人の注文を 4 つ足した回)の遊んでいる画面](../images/watage-orders.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/watage-orders/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 左右だけ (矢印キー。マウス)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 前の回の 10 時間 + 注文 4 つ分
- 人がした事: 人が注文を 4 つ、言葉で足しました。直し方や数の式は教えていません。コードは AI が書いています
- このバージョン: 4 つ目の注文の後の物
- 作った時の動画: https://youtu.be/VD_FWn9EDK4
- 記事: https://note.com/happy_hound3166/n/n72f6ba7c01d8

コードを書いたのは AI だけです。途中で人が足した指示は、上の「人がした事」に書きました。さらに指示を足せば、もっと良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 414 行
- [js/band.js](js/band.js) … 32 行
- [js/boss.js](js/boss.js) … 471 行
- [js/bossshapes.js](js/bossshapes.js) … 198 行
- [js/bullets.js](js/bullets.js) … 158 行
- [js/dust.js](js/dust.js) … 85 行
- [js/fx.js](js/fx.js) … 598 行
- [js/gameapi.js](js/gameapi.js) … 65 行
- [js/gatemath.js](js/gatemath.js) … 49 行
- [js/gates.js](js/gates.js) … 393 行
- [js/geom.js](js/geom.js) … 32 行
- [js/giants.js](js/giants.js) … 340 行
- [js/input.js](js/input.js) … 115 行
- [js/logo.js](js/logo.js) … 236 行
- [js/move.js](js/move.js) … 100 行
- [js/music.js](js/music.js) … 130 行
- [js/phaseflow.js](js/phaseflow.js) … 23 行
- [js/scenery.js](js/scenery.js) … 202 行
- [js/shop.js](js/shop.js) … 47 行
- [js/sky.js](js/sky.js) … 175 行
- [js/soldier.js](js/soldier.js) … 98 行
- [js/sound.js](js/sound.js) … 473 行
- [js/stages.js](js/stages.js) … 314 行
- [js/swarm.js](js/swarm.js) … 421 行
- [js/textures.js](js/textures.js) … 585 行
- [js/ui.js](js/ui.js) … 441 行
- [js/units.js](js/units.js) … 223 行
- [js/world.js](js/world.js) … 509 行
- [main.js](main.js) … 600 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [注文 1](prompts/msg-O1.md)
- [注文 2](prompts/msg-O2.md)
- [注文 3](prompts/msg-O3.md)
- [注文 4](prompts/msg-order4.md)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。 文の中の「G37」は、動画の回の番号です。
