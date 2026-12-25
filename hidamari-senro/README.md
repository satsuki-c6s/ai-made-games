# ひだまり線路

同じ色の駅どうしを、マス目の上の線路でつなぐパズルです。全部のマスを埋めるとクリアです。

![ひだまり線路の遊んでいる画面](../images/hidamari-senro.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/hidamari-senro/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 同じ印の家どうしを、マウスでなぞって線路でつなぐ。Enter で次の面 (画面に説明が無いので、コードから読みました)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata 0.2.29 + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台 (メモリ 61.6GB)
- 時間: 10 時間
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 47 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/BBlXK6ecVVA
- 記事: https://note.com/happy_hound3166/n/n1f2acd561bed

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [core.js](core.js) … 138 行
- [index.html](index.html) … 59 行
- [levels.js](levels.js) … 2,413 行
- [main.js](main.js) … 2,021 行
- [style.css](style.css) … 217 行

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
