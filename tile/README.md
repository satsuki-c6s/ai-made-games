# タイル職人

3 つの形を床に置いていき、縦か横の 1 列がそろうと消えるゲームです。置く所が無くなると終わりです。

![タイル職人の遊んでいる画面](../images/tile.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/tile/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 1 つ目の方法 (`index.html` をダブルクリック) で動きます

- 遊び方: マウスで形を置く。または 1〜3 で選んで矢印と Enter
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF・12 月 4 日の版))。動かすソフトは Strata 0.2.29
- 使った PC: RTX 5060 Ti 16GB の PC 1 台
- 時間: 10 時間 (99 回)
- 人がした事: 始める前に、別の AI (Claude) に手伝ってもらって、ルールの表・絵の決まり・頼みの文・点検のプログラムを用意しました。作っている間、人は中身の指示を足していません
- このバージョン: 99 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/C6nFl-D3uhY
- 記事: https://note.com/happy_hound3166/n/n33becb0301d1

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [index.html](index.html) … 23 行
- [js/core.js](js/core.js) … 431 行
- [js/main.js](js/main.js) … 2,722 行
- [js/pieces.js](js/pieces.js) … 85 行

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。 文の中の「lead」は、作業を仕切る役の呼び名です。
