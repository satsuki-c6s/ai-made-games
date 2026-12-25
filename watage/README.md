# わたげ大行進

左右に動くだけの行進ゲームです。門をくぐると、わたげの兵士がどっと増え、道の奥の大王に向かって進みます。

![わたげ大行進の遊んでいる画面](../images/watage.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/watage/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 左右だけ (矢印キー。マウス)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 合計 10 時間
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 137 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/7TGcgkR2o1s
- 記事: https://note.com/happy_hound3166/n/nc9adaf784886

分かっている事:

- 2〜5 面の大王の場面では、人数の字が大きくなって、大王に重なります

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 414 行
- [js/band.js](js/band.js) … 32 行
- [js/boss.js](js/boss.js) … 467 行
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
- [js/stages.js](js/stages.js) … 258 行
- [js/swarm.js](js/swarm.js) … 421 行
- [js/textures.js](js/textures.js) … 585 行
- [js/ui.js](js/ui.js) … 421 行
- [js/units.js](js/units.js) … 223 行
- [js/world.js](js/world.js) … 509 行
- [main.js](main.js) … 600 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
