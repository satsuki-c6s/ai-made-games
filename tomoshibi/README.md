# 灯守の剣

夜の城下町で、灯りの塔を守る剣士が、一人で大軍をなぎ倒すゲームです。

![灯守の剣の遊んでいる画面](../images/tomoshibi.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/tomoshibi/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: WASD か矢印 … 動く。J … 斬る。K … 強く斬る。L … 大技。スペース … よける。Q/E … カメラ
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 10 時間
- 人がした事: 題と舞台は人が決めました。途中で 1 回、「敵の見た目を変えて」という頼みを足しました。コードは AI が書いています
- このバージョン: 157 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/PXP1VDrDOy8
- 記事: https://note.com/happy_hound3166/n/nde3d94357d63

分かっている事:

- 光が強く、剣士の形が見えにくい所があります。画面が明るく光る事が多いので、気をつけてください

コードを書いたのは AI だけです。途中で人が足した指示は、上の「人がした事」に書きました。さらに指示を足せば、もっと良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 832 行
- [js/main.js](js/main.js) … 10,651 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
