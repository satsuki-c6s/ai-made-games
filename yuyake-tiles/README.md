# 夕焼けタイル渡り

乗ると崩れていくタイルを渡って、出口を目指すパズルです。

![夕焼けタイル渡りの遊んでいる画面](../images/yuyake-tiles.jpg)

ブラウザで遊ぶ: https://satsuki-c6s.github.io/ai-made-games/yuyake-tiles/

手元で動かす: [置き場の説明](../README.md#手元で動かす) の 1 つ目の方法 (`index.html` をダブルクリック) で動きます

- 遊び方: 矢印で 1 マスずつ動く。Enter で始める
- 作った AI: Qwen4-35B-A3B (UD-IQ4_XS (Unsloth の GGUF))。動かすソフトは Strata + OpenClaw
- 使った PC: RTX 3060 12GB の PC 1 台 (メモリ 32GB)
- 時間: 196 秒 (10 時間を渡したが、AI が 1 回目の 196 秒で「完成」と書いて止まった)
- 人がした事: 指示書を 1 回だけ渡しました。途中で手を出していません
- このバージョン: 1 回目の作業が終わった時の物
- 作った時の動画: https://youtu.be/yQfsPcyqIB0
- 記事: https://note.com/happy_hound3166/n/nde19eb5a37d9

分かっている事:

- 10 時間を渡しましたが、AI が 196 秒で「完成」と書いて止まりました。その時の物です

ここまでは AI だけで作った物です。人が指示を足せば、さらに良くなる可能性があります。人が遊んで楽しいかは、測っていません。

## コード

AI が書いたままです。1 字も直していません。遊ぶ時に使わない点検用の file は外しました (名前は [DIFF.md](../DIFF.md))。

- [game.js](game.js) … 369 行
- [index.html](index.html) … 25 行

## AI に渡した文

- [渡した指示書 (これ 1 つだけ)](prompts/task.md)

`/work/` は、AI が作業した箱の中の場所です。
