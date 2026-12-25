# のせのせ引っ越し便

クレーンでつり下げた家具を、引っ越しトラックの荷台に落として積むゲームです。旗の高さまで積んで 3 秒もてば出発、というルールで作らせました。

![青いトラックの荷台に、本棚・洗濯機・たんす・冷蔵庫などが積まれている、のせのせ引っ越し便の画面](../images/truck.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/truck/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: 左右の矢印キー (A・D キー) でクレーンを動かし、上の矢印キー (W・X キー) で回し、下の矢印キー (S キー・スペースキー) で落とします。始める時は Enter キー、一時停止は Esc キー、音を消す時は M キー
- 作った AI: Qwen4-35B-A3B (UD-IQ2_XS (Unsloth の GGUF))。動かすソフトは llama.cpp の llama-server (b13672)
- 使った PC: 家の Mac 1 台 (M1 Pro・メモリ 32GB)。AI も、頼みを出すプログラムも、点検も、全部この 1 台で動かしました
- 時間: 10 時間・1 回だけ。途中で、点検の道具を直すために 5 分 53 秒止めました (10 時間には数えていません)
- 人がした事: ルールの表・頼みの文・点検のプログラムは、始める前に、別の AI (Claude) と人が用意しました。ゲームのコードは、AI だけが書きました
- このバージョン: 22 回目の頼みの後に残った、最後の良いバージョン (頼みは全部で 33 回)
- 作った時の動画: https://youtu.be/ugDAX8HWE5g
- 記事: https://note.com/happy_hound3166/n/n53f177abe0e9

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## 分かっている事 (直していません)

- **いくら積んでも、出発しません。** `js/sim.js` の 124 行目と 285 行目で、部品の値の名前が違うためです (`bounds.minX` ではなく `bounds.min.x`)。直し方は、次の 2 行です (このファイルは直していません):
  ```js
  // 124 行目
  bounds: { minX: body.bounds.min.x, minY: body.bounds.min.y, maxX: body.bounds.max.x, maxY: body.bounds.max.y },
  // 285 行目
  p.bounds = { minX: b.bounds.min.x, minY: b.bounds.min.y, maxX: b.bounds.max.x, maxY: b.bounds.max.y };
  ```
- 私が渡したルールの表 (`prompts/RULES.md`) が、家具の大きさを `minX` という似た名前で持つよう決めていました。AI の `minX` は表の名前どおりで、部品から読む所だけが違っています。それで取り違えたのかは、確かめていません。
- やり直しを使い切っても、画面に「負け」の字が出ません。
- 点の増え方が、ルールの表の式と合いません (上の 2 行を直しても残ります)。
- 面 2 の画面で、下の帯の字が重なります。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 77 行
- [js/main.js](js/main.js) … 413 行 (画面・字・音)
- [js/sim.js](js/sim.js) … 309 行 (遊びの中身)
- [js/kinds.js](js/kinds.js) … 132 行 (家具の種類)

使っている部品 (AI が書いた物ではありません):

- matter.js 0.20.0 (物の動きの計算) … MIT ライセンス ([全文](vendor/matter/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [ルールの表](prompts/RULES.md)
- [点検の文の見本 (14 回目の頼みの時に AI に渡した物)](prompts/feedback-example.md)
