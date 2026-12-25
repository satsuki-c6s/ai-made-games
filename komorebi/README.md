# こもれび村のごちそう牧場

森の空き地で木を切り、柵を建て、動物の品物を売って、村の店を大きくしていくゲームです。近くに寄るだけで、切る・運ぶ・作るが進みます。

![こもれび村のごちそう牧場の遊んでいる画面](../images/komorebi.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/komorebi/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 矢印か WASD かドラッグ … 歩く (近くに寄るだけで切る。運ぶ。作る)。M … 音
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 合計 10 時間
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 111 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/BIukdbikgtM
- 記事: https://note.com/happy_hound3166/n/n448cbe218a75

分かっている事:

- 閉じて開き直すと、建てた物・雇った人・動物は残りますが、お金は 0 に戻ります

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 70 行
- [main.js](main.js) … 9,696 行
- [style.css](style.css) … 435 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
