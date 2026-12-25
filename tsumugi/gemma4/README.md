# 糸車峠のツムギ (Gemma 4)

夕方の峠を、左から右へ走って跳ぶ、横から見たアクションゲームです。糸のむちで相手を打ち、もう一度跳ぶと、たこの布でふわりと浮きます。

![糸車峠のツムギの遊んでいる画面](../../images/tsumugi-gemma4.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/tsumugi/gemma4/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 2 つ目の方法で動かします

- 遊び方: A/D か ← → … 走る。スペースか W か ↑ … 跳ぶ。J … 糸で打つ。K … すべる。Enter かクリックで始める (画面に説明が無いので、コードから読みました)
- 作った AI: Gemma 4 26B-A4B (UD-Q4_K_M (Unsloth の GGUF))。動かすソフトは llama.cpp b13145 + OpenClaw
- 使った PC: RTX 5080 16GB の PC (AI の本体)。作業場 (Docker) は別の PC
- 時間: 5 時間
- 人がした事: お題・ルール・30 個の頼む事は、始める前に人が用意し、どの AI にも同じ物を渡しました。作っている間、人は中身の指示を足していません
- このバージョン: 32 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/zkWCmABDMFk
- 記事: https://note.com/happy_hound3166/n/nb548da83f577

分かっている事:

- もう 1 つの AI (Qwen3.8-27B) にも同じお題を渡しましたが、5 時間で動く物が残らなかったので、置いていません

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。

- [index.html](index.html) … 69 行
- [main.js](main.js) … 1,562 行
- [style.css](style.css) … 161 行

使っている部品 (AI が書いた物ではありません):

- three.js r187 (3D を描く部品) … MIT ライセンス ([全文](vendor/three/LICENSE))

## AI に渡した文

- [最初の頼みの文](prompts/msg-first.md)
- [2 回目からの頼みの文](prompts/msg-next.md)
- [1 回ごとの頼みの中身](prompts/items.json)
- [ルールの表](prompts/RULES.md)
- [絵の決まり](prompts/ART.md)

`/work/` は、AI が作業した箱の中の場所です。`{{ }}` には、その回の番号や頼みの中身が入りました。
