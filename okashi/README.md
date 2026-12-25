# おかしの箱づめ日和

お菓子の組を箱に落として、同じ物をそろえて消すゲームです。消えた後に上のお菓子が落ちて、続けて消えていきます。

![おかしの箱づめ日和の遊んでいる画面](../images/okashi.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/okashi/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: ← → … 動かす。↑ … 回す。↓ … 早く落とす。Enter で始める (画面に説明が無いので、コードから読みました)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF・12 月 4 日の版))。動かすソフトは Strata 0.2.29
- 使った PC: RTX 5080 16GB の PC 1 台 (メモリ 64GB)
- 時間: 10 時間 (129 回)
- 人がした事: 始める前に、別の AI (Claude) に手伝ってもらって、ルールの表・絵の決まり・頼みの文・点検のプログラムを用意しました。作っている間、人は中身の指示を足していません
- このバージョン: 129 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/81d8KVjx2DY
- 記事: https://note.com/happy_hound3166/n/nc2a4399c998d

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [board.js](board.js) … 269 行
- [boxfx.js](boxfx.js) … 433 行
- [fx.js](fx.js) … 574 行
- [hintfx.js](hintfx.js) … 170 行
- [index.html](index.html) … 79 行
- [main.js](main.js) … 601 行
- [movefx.js](movefx.js) … 273 行
- [overfx.js](overfx.js) … 83 行
- [screens.js](screens.js) … 425 行
- [shop.js](shop.js) … 399 行
- [sound.js](sound.js) … 422 行
- [starts-data.js](starts-data.js) … 12 行
- [style.css](style.css) … 513 行
- [sweets.js](sweets.js) … 342 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
