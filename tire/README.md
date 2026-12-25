# 村のタイヤ追い祭り

坂を転がる大きなタイヤを、村の 30 人といっしょに追いかけ、飛びついて、最後までしがみつくゲームです。

![村のタイヤ追い祭りの遊んでいる画面](../images/tire.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/tire/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: ← → … 横へ。↑ ↓ … 速める/ゆるめる。スペース … 跳ぶ。Shift か J … 飛びつく。K … 押す
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF・12 月 4 日の版))。動かすソフトは Strata 0.2.29
- 使った PC: RTX 5080 16GB の PC 1 台 (メモリ 64GB)
- 時間: 10 時間 (156 回)。途中で PC の電源が切れて 6 時間 30 分止まった (数えていない)
- 人がした事: 始める前に、別の AI (Claude) に手伝ってもらって、ルールの表・絵の決まり・頼みの文・点検のプログラムを用意しました。作っている間、人は中身の指示を足していません
- このバージョン: 156 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/eY_cklHUMjU
- 記事: https://note.com/happy_hound3166/n/nf5d293b71b3e

分かっている事:

- タイヤに飛びつくと、主人公はタイヤと人に隠れて、足のあたりしか見えません
- 勝っても「順位 2 位」のように出る事があります。タイヤからの近さで数えるためです

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 256 行
- [js/animal.js](js/animal.js) … 442 行
- [js/animalMotion.js](js/animalMotion.js) … 301 行
- [js/animalView.js](js/animalView.js) … 107 行
- [js/animalbells.js](js/animalbells.js) … 31 行
- [js/animalsound.js](js/animalsound.js) … 76 行
- [js/arrow.js](js/arrow.js) … 220 行
- [js/cam.js](js/cam.js) … 19 行
- [js/clingring.js](js/clingring.js) … 69 行
- [js/crowdfx.js](js/crowdfx.js) … 376 行
- [js/crowdsound.js](js/crowdsound.js) … 129 行
- [js/drums.js](js/drums.js) … 100 行
- [js/endreport.js](js/endreport.js) … 17 行
- [js/env.js](js/env.js) … 394 行
- [js/game.js](js/game.js) … 399 行
- [js/gamemotion.js](js/gamemotion.js) … 393 行
- [js/ground.js](js/ground.js) … 59 行
- [js/highlight.js](js/highlight.js) … 106 行
- [js/jampose.js](js/jampose.js) … 237 行
- [js/landsound.js](js/landsound.js) … 28 行
- [js/main.js](js/main.js) … 14 行
- [js/markers.js](js/markers.js) … 33 行
- [js/motion.js](js/motion.js) … 427 行
- [js/occlusion.js](js/occlusion.js) … 84 行
- [js/person.js](js/person.js) … 211 行
- [js/ring.js](js/ring.js) … 88 行
- [js/ripsound.js](js/ripsound.js) … 28 行
- [js/roadtex.js](js/roadtex.js) … 63 行
- [js/room.js](js/room.js) … 237 行
- [js/scenery.js](js/scenery.js) … 406 行
- [js/screens.js](js/screens.js) … 434 行
- [js/scuff.js](js/scuff.js) … 135 行
- [js/sim.js](js/sim.js) … 5 行
- [js/sim/ai.js](js/sim/ai.js) … 116 行
- [js/sim/animals.js](js/sim/animals.js) … 158 行
- [js/sim/core.js](js/sim/core.js) … 391 行
- [js/sim/jam.js](js/sim/jam.js) … 132 行
- [js/sim/rocks.js](js/sim/rocks.js) … 97 行
- [js/sound.js](js/sound.js) … 394 行
- [js/streak.js](js/streak.js) … 68 行
- [js/tirebody.js](js/tirebody.js) … 121 行
- [js/tirefx.js](js/tirefx.js) … 378 行
- [js/tiretex.js](js/tiretex.js) … 113 行
- [js/tiretrail.js](js/tiretrail.js) … 124 行
- [js/titleflag.js](js/titleflag.js) … 66 行
- [js/village.js](js/village.js) … 390 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)
- [動きの決まり](prompts/MOTION.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
