# EMBER DOCKS 夕港の撃ち合い

夕暮れの港で、4 体のロボットと撃ち合うゲームです。1 ラウンドは 1 分 40 秒。時間内に全部倒せば勝ちで、先に 5 ラウンド取った方が勝ちます。

![EMBER DOCKS 夕港の撃ち合いの遊んでいる画面](../images/ember-docks.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/ember-docks/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: マウス … 見る向き。左クリック … 撃つ。WASD … 動く。スペース … 跳ぶ。Shift … 走る。R … 弾を込める。Q … 素早く動く。矢印 … 見る向き
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 3060 12GB の PC 1 台 (メモリ 32GB)
- 時間: 10 時間
- 人がした事: 始める前に、40 個の頼む事を用意しました。作っている間、人は中身の指示を足していません
- このバージョン: 79 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/dt2WV57HM6c
- 記事: https://note.com/happy_hound3166/n/n274c4e668791

分かっている事:

- 銃で撃ち合うゲームです (相手はロボット)

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [audio.js](audio.js) … 439 行
- [bots.js](bots.js) … 882 行
- [effects.js](effects.js) … 674 行
- [envmap.js](envmap.js) … 99 行
- [flow.js](flow.js) … 163 行
- [hud.js](hud.js) … 585 行
- [index.html](index.html) … 269 行
- [main.js](main.js) … 528 行
- [physics.js](physics.js) … 184 行
- [pickups.js](pickups.js) … 139 行
- [player.js](player.js) … 688 行
- [postfx.js](postfx.js) … 313 行
- [state.js](state.js) … 24 行
- [stats.js](stats.js) … 88 行
- [style.css](style.css) … 533 行
- [textures.js](textures.js) … 720 行
- [titlecam.js](titlecam.js) … 58 行
- [viewport.js](viewport.js) … 69 行
- [world.js](world.js) … 580 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
