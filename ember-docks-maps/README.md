# EMBER DOCKS 夕港の撃ち合い (マップを足した回)

夕暮れの港で、4 体のロボットと撃ち合うゲームです。1 ラウンドは 1 分 40 秒。時間内に全部倒せば勝ちで、先に 5 ラウンド取った方が勝ちます。前の回の続きから、遺跡・公園・建築現場のマップを足させました。

![EMBER DOCKS 夕港の撃ち合い (マップを足した回)の遊んでいる画面](../images/ember-docks-maps.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/ember-docks-maps/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: マウス … 見る向き。左クリック … 撃つ。WASD … 動く。スペース … 跳ぶ。Shift … 走る。R … 弾を込める。Q … 素早く動く。矢印 … 見る向き (画面の字)。始めに 1〜4 か ← → でマップを選ぶ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 3060 12GB の PC 1 台 (メモリ 32GB)
- 時間: 前の回の 10 時間 + もう 10 時間
- 人がした事: 途中で 1 回だけ、人のメモを入れました
- このバージョン: 10 時間の時点
- 作った時の動画: https://youtu.be/jyFvmh-DALo
- 記事: https://note.com/happy_hound3166/n/n1c67d025ef3a

分かっている事:

- 銃で撃ち合うゲームです (相手はロボット)

コードを書いたのは AI だけです。途中で人が足した指示は、上の「人がした事」に書きました。さらに指示を足せば、もっと良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [audio.js](audio.js) … 472 行
- [botmodel.js](botmodel.js) … 155 行
- [bots.js](bots.js) … 1,030 行
- [effects.js](effects.js) … 725 行
- [envmap.js](envmap.js) … 183 行
- [flow.js](flow.js) … 233 行
- [gunmodel.js](gunmodel.js) … 148 行
- [hud.js](hud.js) … 767 行
- [index.html](index.html) … 335 行
- [main.js](main.js) … 750 行
- [maps.js](maps.js) … 46 行
- [maps/harbor.js](maps/harbor.js) … 775 行
- [maps/index.js](maps/index.js) … 203 行
- [maps/park.js](maps/park.js) … 899 行
- [maps/ruins.js](maps/ruins.js) … 771 行
- [parktex.js](parktex.js) … 358 行
- [physics.js](physics.js) … 210 行
- [pickups.js](pickups.js) … 246 行
- [player.js](player.js) … 741 行
- [postfx.js](postfx.js) … 416 行
- [ruinstex.js](ruinstex.js) … 380 行
- [sitex.js](sitex.js) … 386 行
- [skytex.js](skytex.js) … 350 行
- [spritetex.js](spritetex.js) … 148 行
- [state.js](state.js) … 30 行
- [stats.js](stats.js) … 140 行
- [style.css](style.css) … 724 行
- [surfacetex.js](surfacetex.js) … 487 行
- [texkit.js](texkit.js) … 142 行
- [textures.js](textures.js) … 13 行
- [thumbs.js](thumbs.js) … 209 行
- [titlecam.js](titlecam.js) … 112 行
- [titletext.js](titletext.js) … 18 行
- [viewport.js](viewport.js) … 69 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。 文の中の「G24」は、動画の回の番号です。
