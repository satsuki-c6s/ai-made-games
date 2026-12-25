# さめるな、焼きいも

焼きいもが、冷める前に走って跳んでゴールを目指すゲームです。

![さめるな、焼きいもの遊んでいる画面](../images/yakiimo.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/yakiimo/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: ← → … 走る。スペース … 跳ぶ。Enter で始める
- 作った AI: gpt-oss-20b (MXFP4)。動かすソフトは llama.cpp b13604 (Vulkan)
- 使った PC: グラボの無いノート PC 1 台 (Core Ultra 7 258V・内蔵の Arc 140V・メモリ 32GB)
- 時間: 10 時間 (118 回)
- 人がした事: 始める前に、別の AI (Claude) に手伝ってもらって、ルールの表・絵の決まり・頼みの文・点検のプログラムを用意しました。途中で 2 回、点検のプログラムの方を直しました
- このバージョン: 109 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/j2k4oV_JNO0
- 記事: https://note.com/happy_hound3166/n/nafbff6f36f37

分かっている事:

- 面 2 と面 3 は、人が遊んでもゴールに着けません。つららの当たりはあるのに、絵が出ないためです。遊べるのは面 1 です

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [audio.js](audio.js) … 48 行
- [bg.js](bg.js) … 118 行
- [draw.js](draw.js) … 90 行
- [game.js](game.js) … 124 行
- [ice.js](ice.js) … 12 行
- [index.html](index.html) … 15 行
- [levels.js](levels.js) … 118 行
- [main.js](main.js) … 61 行
- [ui.js](ui.js) … 50 行
- [unused.js](unused.js) … 1 行

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
