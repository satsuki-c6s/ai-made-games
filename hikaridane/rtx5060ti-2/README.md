# 光だねの庭 (RTX 5060 Ti・2 本目)

夜の庭で、丸い光の庭守りを動かして、落ちている「光だね」を拾うゲームです。拾った所に花が咲きます。

![光だねの庭の遊んでいる画面](../../images/hikaridane-rtx5060ti-2.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/hikaridane/rtx5060ti-2/

手元で動かす: [置き場の説明](../../README.md#手元で動かす) の 1 つ目の方法 (`index.html` をダブルクリック) で動きます

- 遊び方: 矢印で動く。ボタンのクリックで始める (画面に説明が無いので、コードから読みました)
- 作った AI: Gemma 4 26B-A4B (UD-Q4_K_XL (Unsloth の GGUF))。動かすソフトは llama.cpp
- 使った PC: RTX 5060 Ti 16GB の PC 1 台 (指示と点検は別の PC)
- 時間: 1〜2 回の答え (最初の答えまで 38〜91 秒)
- 人がした事: 仕様の文を 1 つ用意して、3 台の PC に同じ物を 3 回ずつ渡しました。人はコードに手を入れていません
- このバージョン: 1 回目の頼みの後の物 (最後の良いバージョン)
- 作った時の動画: https://youtu.be/XWye7UwnfBo
- 記事: https://note.com/happy_hound3166/n/nabe1e77376df

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../../DIFF.md))。

- [index.html](index.html) … 323 行

## AI に渡した文

- [渡した仕様の文](prompts/spec.md)
