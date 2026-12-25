# ぽっかり町のおかたづけ

地面を動く丸い穴で、町の散らかった物を落として片づけるゲームです。落とすほど穴が育ち、最後はビルまで落とせます。

![ぽっかり町のおかたづけの遊んでいる画面](../images/pokkari.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/pokkari/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 矢印か WASD、またはマウスで穴を動かす。Enter かスペースかクリックで始める (画面に説明が無いので、コードから読みました)
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS)。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC 1 台
- 時間: 合計 10 時間
- 人がした事: ゲームの名前・ルールの表・絵の決まり・頼む事の一覧は、始める前に人が用意しました (別の AI の手も借りています)。作っている間、人は中身の指示を足していません
- このバージョン: 156 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/fLYYJmhhVuU
- 記事: https://note.com/happy_hound3166/n/nfb9d6d467a28

分かっている事:

- 小さめの画面では、面の終わりと負けの画面で字が重なり、最後の題の上が切れます (1280×720 で見た時)

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [audio.js](audio.js) … 1,039 行
- [city.js](city.js) … 685 行
- [grid.js](grid.js) … 67 行
- [harbor.js](harbor.js) … 724 行
- [icons.js](icons.js) … 250 行
- [index.html](index.html) … 890 行
- [logo.js](logo.js) … 223 行
- [main.js](main.js) … 3,700 行
- [park.js](park.js) … 1,026 行
- [records.js](records.js) … 114 行
- [rivals.js](rivals.js) … 310 行
- [rows.js](rows.js) … 52 行
- [rules.js](rules.js) … 685 行
- [snow.js](snow.js) … 903 行
- [textures.js](textures.js) … 619 行
- [town.js](town.js) … 1,045 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
