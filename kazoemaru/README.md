# かぞえ丸と五つの塔

自分の数より小さい相手を選んで勝ち、足したりかけたりして数を大きくしながら、塔を登るパズルです。

![かぞえ丸と五つの塔の遊んでいる画面](../images/kazoemaru.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/kazoemaru/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 入る部屋をクリック (またはタップ)。矢印と Enter でも選べる (画面に説明が無いので、コードから読みました)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata 0.2.29 + OpenClaw
- 使った PC: RTX 5070 Ti 16GB の PC 1 台 (メモリ 32GB)
- 時間: 10 時間
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 106 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/St3XcbBIYl8
- 記事: https://note.com/happy_hound3166/n/n7a7ffe238e5c

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 414 行
- [js/layout.js](js/layout.js) … 116 行
- [js/logo.js](js/logo.js) … 205 行
- [js/main.js](js/main.js) … 4,719 行
- [js/record.js](js/record.js) … 73 行
- [js/rules.js](js/rules.js) … 174 行
- [js/sound.js](js/sound.js) … 612 行
- [js/stages.js](js/stages.js) … 713 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
