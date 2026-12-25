# まめあかりと五つの蔵

蔵の仕切りのピンを、正しい順に抜くパズルです。宝の粒を主人公に届け、水と溶岩に気をつけます。

![まめあかりと五つの蔵の遊んでいる画面](../images/mameakari.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/mameakari/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: ピンを押して抜く
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5070 Ti 16GB の PC 1 台 (メモリ 32GB)
- 時間: 8 時間 55 分 (10 時間の予定・メモリの空きが急に減って止まった)
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 61 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/ZssqevO6CSU
- 記事: https://note.com/happy_hound3166/n/n533c97d05d92

分かっている事:

- 面は 20 を頼みましたが、できたのは 16 です
- 10 時間の予定でしたが、PC のメモリの空きが急に減って、8 時間 55 分で止まりました

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 272 行
- [js/audio.js](js/audio.js) … 377 行
- [js/main.js](js/main.js) … 5,381 行
- [js/sim.js](js/sim.js) … 623 行
- [js/stages.js](js/stages.js) … 1,108 行
- [js/style.css](js/style.css) … 506 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
