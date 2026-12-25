# 整備士ひとり、ロボ三千

動くだけで攻撃が出るゲームです。工具を選びながら、押し寄せるロボの大群の中で 5 分生き残り、最後の大物を倒します。

![整備士ひとり、ロボ三千の遊んでいる画面](../images/seibishi.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/seibishi/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 矢印で動くだけ (攻撃は自動)。工具は 1〜3 かクリックで選ぶ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF・12 月 4 日の版))。動かすソフトは Strata 0.2.29
- 使った PC: RTX 5070 Ti 16GB の PC 1 台 (メモリ 32GB)
- 時間: 10 時間 (88 回)
- 人がした事: 始める前に、別の AI (Claude) に手伝ってもらって、ルールの表・絵の決まり・頼みの文・点検のプログラムを用意しました。作っている間、人は中身の指示を足していません
- このバージョン: 88 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/lBHDPi2bfPU
- 記事: https://note.com/happy_hound3166/n/n7e45366ba6f0

分かっている事:

- 遊びの途中で手に入れる工具のうち 4 つ (電撃・ドローン・磁石・鉄骨) は、プログラムの誤りで動きません。AI が書いたまま置いています

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [css/cards.css](css/cards.css) … 174 行
- [css/screens.css](css/screens.css) … 148 行
- [index.html](index.html) … 301 行
- [js/audio.js](js/audio.js) … 346 行
- [js/cards.js](js/cards.js) … 282 行
- [js/footsteps.js](js/footsteps.js) … 49 行
- [js/hud.js](js/hud.js) … 237 行
- [js/main.js](js/main.js) … 297 行
- [js/screens.js](js/screens.js) … 115 行
- [js/sim.js](js/sim.js) … 4 行
- [js/sim/boss.js](js/sim/boss.js) … 64 行
- [js/sim/core.js](js/sim/core.js) … 392 行
- [js/sim/data.js](js/sim/data.js) … 77 行
- [js/sim/enemies.js](js/sim/enemies.js) … 33 行
- [js/sim/fx.js](js/sim/fx.js) … 103 行
- [js/sim/screws.js](js/sim/screws.js) … 62 行
- [js/sim/tools.js](js/sim/tools.js) … 314 行
- [js/view.js](js/view.js) … 397 行
- [js/view/bosses.js](js/view/bosses.js) … 283 行
- [js/view/bossfx.js](js/view/bossfx.js) … 156 行
- [js/view/den.js](js/view/den.js) … 194 行
- [js/view/enemies.js](js/view/enemies.js) … 395 行
- [js/view/fx.js](js/view/fx.js) … 270 行
- [js/view/geom.js](js/view/geom.js) … 82 行
- [js/view/ground.js](js/view/ground.js) … 223 行
- [js/view/horde.js](js/view/horde.js) … 106 行
- [js/view/level.js](js/view/level.js) … 122 行
- [js/view/player.js](js/view/player.js) … 379 行
- [js/view/scenery.js](js/view/scenery.js) … 370 行
- [js/view/screwtrail.js](js/view/screwtrail.js) … 65 行
- [js/view/tools.js](js/view/tools.js) … 341 行
- [js/view/tools2.js](js/view/tools2.js) … 316 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
