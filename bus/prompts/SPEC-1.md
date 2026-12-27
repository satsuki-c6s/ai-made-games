# 霧の山道を走るバスに、人間だけを乗せるゲーム: 作り方の説明

ブラウザーで動く 1 人用のゲームです。白く明るい朝の霧の中を、始発のバスが走ります。停留所に着くたびに、霧の奥から黒い影が 1 つ歩いてきます。人間なら乗せ、怪物なら、乗る前にドアを閉めます。
**芯**: よく見えるまで待ちたい。でも、待つほど近づいてくる。
**見た目**: 絵本のような、静かで明るい朝。暗い夜・血・傷・大きな音・点滅は使いません。

## 1. file
- `data.js` と `img/` の絵は、もう有ります。書きかえません。数は必ず `window.BUS` から読みます。
- 作るのは `index.html`・`style.css`・`game.js`。長くなったら `draw.js`・`sound.js` に分けてもかまいません (ほかの名前は使わない)。
- `index.html` は `<script src="data.js"></script>` を先に読みます。`type="module"`・外の部品・外の字の形・通信は使いません。
- 絵は `new Image()` で読み、`drawImage` で描きます。画面は 1 枚の `<canvas>` を窓いっぱいに広げ、画面の細かさ (`devicePixelRatio`、2 まで) に合わせて、くっきり描きます。横長 16:9 が基本。縦長のスマホでも、同じ並びで切れずに見えるようにします。

## 2. 画面の並び
| 所 | 何 |
|---|---|
| 上 (高さ 18%) | 横に長い車内の鏡。中に座席と、乗っている人 |
| 真ん中 | 開いた折り戸の口 (横は画面の 40〜46%)。その向こうに停留所の景色・霧・近づく人。戸の両わきは、バスの内側の壁・窓・黄色い手すり。手前に床とステップ |
| 下の真ん中 | 黄色い大きなレバー (またはボタン)。字は、止まっている時「ドアを閉める」、走っている時「降りてもらう」 |
| 左下 | 湯のみと湯気 (飾り) |
| 右下 | 行き先の板「次は つり橋」と、のこりの停留所の数 |
色は `BUS.colors`。画面の平均の明るさは、0〜255 で 110〜200。遊んでいる間は、点数や落ち着きの数を画面に出しません。

## 3. 1 つの停留所の時間 (秒。`t` = ドアが開いてからの時間)
`S` = その停留所の影の長さ (`trips[n].shadow[i]`)。`calm` = 落ち着き (0〜3)。
| `t` | 起きる事 |
|---|---|
| 0 〜 S | **影の時間**。遠くから歩いてくる。形だけが見える |
| S | 戸口の明かりの輪に入る。足もとが見える |
| S + `time.hands` | 手と腰まで見える |
| S + `time.face` = **clearAt** | 顔まで全部、はっきり見える |
| clearAt + `windowBase` + `windowPerCalm` × calm = **deadline** | ここまでに押せば間に合う |
| deadline + `board` | 押さなければ、乗ってくる。その後ドアが閉まって発車 |
- **間に合った** (0 ≦ t ≦ deadline で押した): ドアが `doorClose` 秒で閉まり、その人は乗らない。
- **間に合わない** (deadline < t < deadline + board で押した): 閉まりかけたドアに手がかかり、`catchHold` 秒たってドアがまた開き、その人が乗ってくる。
- 乗る時は、どちらの場合も、乗りこんでドアが閉まるまで `doorClose` 秒。閉まった瞬間が発車。つまり発車の時刻は、間に合った = 押した t + `doorClose`、押さない = deadline + `board` + `doorClose`、間に合わない = 押した t + `catchHold` + `doorClose`。
- 発車したら `ride` 秒走り、次の停留所へ。1 回の旅は 4 か所。だれが来るかは `trips[n].guests`、走ってくる人は `trips[n].runner`。
- 2 度押し・押しっぱなしで、同じ事が 2 回起きないようにします。

## 4. 落ち着き `calm` (`BUS.calm`)
始めは `start`。発車する時に 1 度だけ `calm = 範囲におさめる(calm + その停留所でした事 + depart)`。
した事: 影の時間 (t < S) に怪物を閉め出した `shadowCorrect`・S から後に怪物を閉め出した `lateCorrect`・人間を閉め出した `leaveHuman`・人間が乗った `boardHuman`・怪物が乗った `boardMonster`。
走っている時に降りてもらったら、その場で `putOffMonster` か `putOffHuman` を足して範囲におさめます。
**見せ方**: 戸口の明かりの輪の広さと明るさ。3 = 広くて明るい、0 = せまくて少し暗い。

## 5. 影と姿
- 影は、その人の絵と同じ形から作ります (絵を黒くぬり、ぼかし、霧の色とまぜる)。遠い = 大きくぼけてうすい (`shadowFar`)。近い = ぼけが小さく濃い (`shadowNear`)。色や顔は、輪に入るまで見えません。
- 遠くでは小さく、戸口では、頭のてっぺんが戸の口の高さの 76% の大きさ。`height` は、その絵を描く高さ (大人の頭のてっぺん = 1。手をあげた人は 1 より大きい。一番大きい人で、戸の口の高さの 92%)。足は地面に付けます。戸の口の外へは、はみ出しません。
- 1 歩は `time.step` 秒 (走る人は `runStep`)。上下に 1.2%、左右に 1.5 度ゆれ、1 歩ごとに少し止まります。
- `moves` が有る人は、`boxes` の所 (絵の中の割合。左・上・右・下) だけが、`how` のとおりに動きます。「1 度だけ」の動きは、影の時間の後ろ半分で見せます。これが、影のうちに見分ける手がかりです。
- 犬 `F_m` は、影の時間は `img4` (4 本足・高さ `height4`)、輪の手前で `img` に替わって立ち上がります。
- 霧の雲 2 枚を、ちがう速さでゆっくり流します。遠くほど霧が濃く、輪に入った所から、足 → 手 → 顔の順に霧がとけます。

## 6. 車内の鏡と「降りてもらう」
- 乗った人は座席に座り、鏡に `face` の範囲が映ります。走っている間、怪物は `mirror` のとおりに 1〜2 度動きます。人間は、`mirror` の小さなしぐさだけです。
- 走っている時に押すと、**いま乗ったばかりの人**に降りてもらいます。1 回の旅で 1 度だけ。前の停留所でだれも乗らなかった時は、何も起きず、力も減りません。
- 怪物を乗せたまま、次の停留所 (4 か所目の後なら町) に着くと、そこで旅は終わり (`result: 'monster'`)。

## 7. 点検のための口 (画面には出さない)
- 住所に `?seed=3` と有れば、`trips[3 % trips.length]` を使います。無ければ、毎回ちがう旅。
- `window.__bus()` は、いまの様子を新しい物で返します:
`{ ready, phase, seed, stop, t, person, shadowEnd, clearAt, deadline, calm, onboard, left, putOff, canPutOff, result }`
  - `ready` 絵を全部読み終えたか。`phase` は `'title'`・`'stop'` (ドアが開いてから、押すか deadline + board まで)・`'closing'` (間に合って閉まるまで)・`'caught'` (手がかかってから開くまで)・`'board'` (乗りこんで閉まるまで)・`'ride'`・`'end'` のどれか。
  - `stop` 0〜3。`t` いまの停留所でドアが開いてからの秒。`person` いま来ている人の記号。`onboard`・`left` 乗っている人・置いてきた人の記号の並び (来た順。怪物も入れる)。`putOff` 降りてもらった人の記号か null (その人は `onboard` から外し、`left` には入れない)。`canPutOff` いま押せば降りてもらえるか。`calm` は、いまの落ち着き。発車した瞬間に新しい数になる。`result` は null・`'arrived'`・`'monster'`。
- **時間は、必ず `requestAnimationFrame` に渡される時刻の差から進めます**。`setTimeout`・`setInterval`・CSS の動きで、ゲームを進めません。画面が 1 秒に 30 回でも 120 回でも、同じ秒で同じ事が起きるようにします。1 回の差は 0.1 秒までにおさえます。
- 押す = Space・Enter・クリック・タップ。どれも画面のどこでも効きます。
- 終わりの画面 (`'end'`) は、出てから 1 秒は、押しても何も起きません (押しまちがいを防ぐ)。その後に押すと始めの画面 (`'title'`) に戻り、もう 1 度押すと新しい旅。乗っている人・置いてきた人・落ち着き・降りてもらう力は、始めに戻ります。`?seed=` が有れば、また同じ旅です。

## 8. 返し方
変えた file だけを、**1 file ずつ丸ごと**、この形で返します。途中を「…」や「同じ」と略しません。変えない file は書きません。前置きと説明は 3 行まで。

=== game.js ===
```js
(file の中身を全部)
```


# data.js (書きかえない)
```js
// 数・人・停留所・旅の表 (書きかえない)
window.BUS = {
"time": {"shadowMin": 3.0, "shadowMax": 4.5, "runnerShadow": 1.6, "feet": 0.0, "hands": 0.5, "face": 1.0, "windowBase": 0.8, "windowPerCalm": 0.4, "doorClose": 0.7, "board": 0.7, "catchHold": 0.6, "ride": 5.5, "step": 0.62, "runStep": 0.3},
"calm": {"start": 1, "min": 0, "max": 3, "shadowCorrect": 3, "lateCorrect": 0, "boardHuman": 0, "boardMonster": 0, "leaveHuman": -2, "depart": -1, "putOffMonster": -1, "putOffHuman": -2},
"colors": {"fogTop": "#e8ebe8", "fogBottom": "#caccca", "shadowFar": "#8b9193", "shadowNear": "#4c5357", "wall": "#efe3c4", "floor": "#b98a58", "rail": "#f2b91d", "morning": "#ffd9a0", "here": "#d3382f"},
"cast": {
  "A_m": {"name": "犬の顔", "monster": true, "level": "mid", "img": "img/A_m.webp", "size": [344, 900], "height": 1, "face": [0.18, 0, 0.82, 0.36], "moves": {"boxes": [[0.22, 0, 0.78, 0.07]], "how": "両耳が 1 度だけ、ぴくっと動く (0.25 秒)"}, "mirror": "耳がぴくっと動く", "clue": [0.22, 0, 0.78, 0.24]},
  "A_h": {"name": "犬の着ぐるみの男の人", "monster": false, "level": "mid", "img": "img/A_h.webp", "size": [344, 900], "height": 1, "face": [0.18, 0, 0.82, 0.36], "moves": null, "mirror": "かぶり物を直して、笑ってうなずく", "clue": [0.22, 0, 0.78, 0.24]},
  "B_m": {"name": "菜切り包丁をかかげる", "monster": true, "level": "mid", "img": "img/B_m.webp", "size": [277, 900], "height": 1.21, "face": [0, 0, 1, 0.52], "moves": {"boxes": [[0, 0, 0.42, 0.32]], "how": "体は歩みでゆれるのに、かかげた手だけがまったく動かない"}, "mirror": "刃がゆっくり左右にかたむき、白く光る", "clue": [0.1, 0, 0.36, 0.18]},
  "B_h": {"name": "電波を探してスマホをかかげる男の人", "monster": false, "level": "mid", "img": "img/B_h.webp", "size": [277, 900], "height": 1.21, "face": [0, 0, 1, 0.52], "moves": {"boxes": [[0, 0, 0.42, 0.32]], "how": "歩みに合わせて、手が左右へ 3 度ゆれる"}, "mirror": "スマホを見て、ほっとうなずく", "clue": [0.1, 0, 0.36, 0.18]},
  "C_m": {"name": "手が肉球とつめ", "monster": true, "level": "hard", "img": "img/C_m.webp", "size": [461, 900], "height": 1.03, "face": [0, 0, 1, 0.38], "moves": {"boxes": [[0, 0, 0.25, 0.18], [0.75, 0, 1, 0.18]], "how": "両手が 1 度だけ、にぎって開く (0.4 秒)"}, "mirror": "肉球がにぎにぎ動く", "clue": [0, 0, 0.26, 0.18]},
  "C_h": {"name": "作業手袋の女の人", "monster": false, "level": "hard", "img": "img/C_h.webp", "size": [461, 900], "height": 1.03, "face": [0, 0, 1, 0.38], "moves": null, "mirror": "手袋の手で、あせをふく", "clue": [0, 0, 0.26, 0.18]},
  "D_m": {"name": "しっぽがある", "monster": true, "level": "hard", "img": "img/D_m.webp", "size": [414, 900], "height": 0.95, "face": [0, 0, 1, 0.7], "moves": {"boxes": [[0, 0.36, 0.25, 0.7]], "how": "しっぽが 1 度だけ、自分で左右へ 8 度ふれる"}, "mirror": "しっぽが自分で左右にゆれる", "clue": [0, 0.36, 0.4, 0.7]},
  "D_h": {"name": "腰に太い縄の女の人", "monster": false, "level": "hard", "img": "img/D_h.webp", "size": [414, 900], "height": 0.95, "face": [0, 0, 1, 0.7], "moves": {"boxes": [[0, 0.36, 0.25, 0.7]], "how": "縄が、歩みに 0.1 秒おくれて 3 度ゆれる"}, "mirror": "手をひざに置いて、じっとしている", "clue": [0, 0.36, 0.4, 0.7]},
  "I_m": {"name": "腕が地面まで届く", "monster": true, "level": "mid", "img": "img/I_m.webp", "size": [380, 900], "height": 1, "face": [0, 0, 1, 0.6], "moves": {"boxes": [[0, 0.34, 0.24, 1], [0.76, 0.34, 1, 1]], "how": "体はゆれるのに、長い腕だけがまったくゆれない"}, "mirror": "長いそでが、ゆっくり前へのびる", "clue": [0, 0.8, 0.3, 1]},
  "I_h": {"name": "両手に大きな傘の男の人", "monster": false, "level": "mid", "img": "img/I_h.webp", "size": [380, 900], "height": 1, "face": [0, 0, 1, 0.6], "moves": {"boxes": [[0, 0.57, 0.24, 1], [0.76, 0.57, 1, 1]], "how": "2 本の傘が、歩みに合わせて 3 度ゆれる"}, "mirror": "傘をひざの前に立てて、うなずく", "clue": [0, 0.52, 0.3, 1]},
  "J_m": {"name": "顔が無い", "monster": true, "level": "mid", "img": "img/J_m.webp", "size": [354, 900], "height": 1, "face": [0.08, 0, 0.92, 0.34], "moves": {"boxes": [[0.1, 0, 0.9, 0.16]], "how": "1 度だけ、首をゆっくり 8 度かしげる"}, "mirror": "何も無い顔が、ゆっくりこちらを向く", "clue": [0.3, 0.04, 0.7, 0.18]},
  "J_h": {"name": "笠とマスクの女の人", "monster": false, "level": "mid", "img": "img/J_h.webp", "size": [354, 900], "height": 1, "face": [0.08, 0, 0.92, 0.34], "moves": null, "mirror": "マスクのまま、会釈する", "clue": [0.3, 0.04, 0.7, 0.18]},
  "E_m": {"name": "立って歩く大きな猫", "monster": true, "level": "sure", "img": "img/E_m.webp", "size": [374, 900], "height": 1.1, "face": [0, 0.05, 0.7, 0.42], "moves": {"boxes": [[0.7, 0, 1, 0.62]], "how": "しっぽが、歩くあいだずっと大きくゆれる"}, "mirror": "耳がぴくっと動き、しっぽがゆれる", "clue": [0, 0.05, 0.72, 0.32]},
  "F_m": {"name": "4 本足で来て、立ち上がる犬", "monster": true, "level": "sure", "img": "img/F_m.webp", "size": [364, 900], "height": 1, "face": [0.05, 0, 0.95, 0.38], "moves": {"boxes": [[0, 0, 0.4, 0.4]], "how": "4 本足で歩き、しっぽをふる。明かりの輪の手前で立ち上がる"}, "mirror": "耳がぴくっと動く", "clue": [0.18, 0, 0.82, 0.32], "img4": "img/F4_m.webp", "size4": [354, 700], "height4": 0.72},
  "G_h": {"name": "つえをついて手をふる男の人", "monster": false, "level": "sure", "img": "img/G_h.webp", "size": [311, 900], "height": 1.12, "face": [0.1, 0.08, 1, 0.46], "moves": {"boxes": [[0, 0, 0.42, 0.22]], "how": "あげた手を、2 度ふる"}, "mirror": "にこにこして、うなずく", "clue": [0.28, 0.08, 0.86, 0.28]},
  "H_h": {"name": "手をふる女の人", "monster": false, "level": "sure", "img": "img/H_h.webp", "size": [314, 900], "height": 1.16, "face": [0.2, 0.12, 1, 0.48], "moves": {"boxes": [[0, 0, 0.42, 0.24]], "how": "あげた手を、2 度ふる"}, "mirror": "小さく手をふる", "clue": [0.45, 0.1, 0.9, 0.27]}
 },
"stops": [
  {"name": "つり橋", "img": "img/bridge.webp"},
  {"name": "茶畑", "img": "img/tea.webp"},
  {"name": "古い校舎", "img": "img/school.webp"},
  {"name": "ダム", "img": "img/dam.webp"},
  {"name": "町", "img": "img/town.webp"}
 ],
"trips": [
  {"guests": ["E_m", "I_h", "B_m", "D_h"], "shadow": [3.9, 3.52, 4.2, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_m", "B_m", "H_h", "C_h"], "shadow": [3.05, 4.25, 3.96, 1.6], "runner": [false, false, false, true]},
  {"guests": ["E_m", "C_h", "J_m", "A_h"], "shadow": [4.07, 3.62, 3.47, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "E_m", "B_m", "C_h"], "shadow": [3.09, 3.08, 3.63, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_h", "B_m", "G_h", "C_m"], "shadow": [4.46, 3.39, 4.44, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_m", "D_h", "I_m", "H_h"], "shadow": [4.35, 4.47, 4.06, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "C_h", "I_h", "G_h"], "shadow": [3.65, 4.28, 4.1, 1.6], "runner": [false, false, false, true]},
  {"guests": ["E_m", "J_h", "I_m", "C_h"], "shadow": [3.23, 3.8, 4.31, 1.6], "runner": [false, false, false, true]},
  {"guests": ["G_h", "J_h", "I_m", "D_m"], "shadow": [3.42, 3.34, 3.0, 1.6], "runner": [false, false, false, true]},
  {"guests": ["E_m", "B_h", "C_m", "J_h"], "shadow": [4.08, 3.83, 4.3, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "J_m", "G_h", "C_h"], "shadow": [4.42, 4.35, 3.72, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_h", "E_m", "D_h", "J_h"], "shadow": [3.71, 3.93, 3.36, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "G_h", "A_m", "C_m"], "shadow": [3.13, 4.46, 3.0, 1.6], "runner": [false, false, false, true]},
  {"guests": ["H_h", "C_h", "J_m", "I_h"], "shadow": [3.55, 4.37, 4.37, 1.6], "runner": [false, false, false, true]},
  {"guests": ["G_h", "I_h", "C_m", "J_m"], "shadow": [3.1, 3.96, 4.12, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_m", "G_h", "D_h", "A_h"], "shadow": [3.42, 3.85, 3.51, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "G_h", "C_h", "A_m"], "shadow": [3.89, 3.41, 3.75, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "J_m", "C_m", "G_h"], "shadow": [4.01, 3.17, 3.69, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_m", "H_h", "D_m", "J_h"], "shadow": [3.33, 4.5, 3.86, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "C_h", "B_h", "E_m"], "shadow": [4.32, 3.37, 3.0, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "H_h", "J_m", "C_h"], "shadow": [3.92, 3.53, 4.35, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_m", "B_h", "G_h", "C_m"], "shadow": [3.63, 3.18, 4.03, 1.6], "runner": [false, false, false, true]},
  {"guests": ["H_h", "B_h", "D_h", "J_m"], "shadow": [3.68, 4.13, 3.85, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_m", "G_h", "C_m", "I_h"], "shadow": [3.09, 3.39, 4.1, 1.6], "runner": [false, false, false, true]},
  {"guests": ["H_h", "A_m", "C_h", "J_h"], "shadow": [3.69, 4.2, 3.86, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_m", "F_m", "B_h", "D_h"], "shadow": [3.9, 3.66, 3.38, 1.6], "runner": [false, false, false, true]},
  {"guests": ["G_h", "J_h", "B_m", "C_h"], "shadow": [4.32, 3.59, 3.22, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "G_h", "D_h", "J_h"], "shadow": [4.41, 3.19, 4.11, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_m", "D_h", "J_h", "H_h"], "shadow": [3.25, 3.01, 3.61, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "G_h", "D_h", "B_m"], "shadow": [3.55, 3.34, 3.7, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "E_m", "I_m", "C_h"], "shadow": [3.04, 4.37, 3.64, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_m", "B_h", "E_m", "C_h"], "shadow": [3.67, 3.07, 3.44, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_m", "E_m", "B_m", "D_h"], "shadow": [4.07, 4.33, 4.28, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "H_h", "C_m", "B_h"], "shadow": [3.64, 3.91, 4.23, 1.6], "runner": [false, false, false, true]},
  {"guests": ["F_m", "C_h", "B_h", "J_h"], "shadow": [3.41, 3.34, 3.81, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "C_h", "E_m", "I_m"], "shadow": [3.53, 3.59, 3.21, 1.6], "runner": [false, false, false, true]},
  {"guests": ["F_m", "B_h", "C_m", "A_m"], "shadow": [3.55, 3.69, 3.01, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "G_h", "C_m", "A_h"], "shadow": [3.4, 4.44, 4.46, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_m", "C_m", "H_h", "J_h"], "shadow": [3.56, 4.16, 4.08, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "C_h", "I_m", "E_m"], "shadow": [4.4, 3.76, 4.24, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_m", "F_m", "D_h", "B_m"], "shadow": [4.05, 4.29, 3.13, 1.6], "runner": [false, false, false, true]},
  {"guests": ["E_m", "J_m", "A_h", "C_m"], "shadow": [3.03, 4.27, 3.45, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_h", "G_h", "D_m", "I_h"], "shadow": [4.4, 3.69, 3.47, 1.6], "runner": [false, false, false, true]},
  {"guests": ["F_m", "C_h", "J_m", "A_m"], "shadow": [3.53, 3.75, 3.49, 1.6], "runner": [false, false, false, true]},
  {"guests": ["H_h", "A_h", "J_h", "D_m"], "shadow": [4.39, 4.08, 4.4, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "D_h", "F_m", "I_m"], "shadow": [4.21, 3.11, 4.35, 1.6], "runner": [false, false, false, true]},
  {"guests": ["H_h", "I_m", "C_h", "J_h"], "shadow": [4.28, 3.96, 4.28, 1.6], "runner": [false, false, false, true]},
  {"guests": ["E_m", "I_m", "D_h", "J_h"], "shadow": [3.55, 3.42, 3.23, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "J_h", "G_h", "C_m"], "shadow": [3.94, 3.8, 3.79, 1.6], "runner": [false, false, false, true]},
  {"guests": ["A_m", "J_h", "H_h", "D_h"], "shadow": [3.79, 3.27, 4.29, 1.6], "runner": [false, false, false, true]},
  {"guests": ["G_h", "I_h", "J_h", "D_m"], "shadow": [4.38, 3.03, 3.03, 1.6], "runner": [false, false, false, true]},
  {"guests": ["I_m", "G_h", "B_m", "D_h"], "shadow": [4.14, 4.2, 3.3, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "J_h", "C_m", "E_m"], "shadow": [3.54, 3.77, 3.63, 1.6], "runner": [false, false, false, true]},
  {"guests": ["G_h", "J_m", "D_m", "I_m"], "shadow": [3.39, 3.8, 3.58, 1.6], "runner": [false, false, false, true]},
  {"guests": ["F_m", "I_h", "J_m", "D_h"], "shadow": [3.51, 4.2, 4.05, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_m", "I_h", "D_m", "G_h"], "shadow": [4.31, 4.31, 4.31, 1.6], "runner": [false, false, false, true]},
  {"guests": ["F_m", "D_m", "A_h", "B_m"], "shadow": [4.26, 3.3, 3.66, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_h", "F_m", "C_m", "B_m"], "shadow": [3.14, 4.45, 4.34, 1.6], "runner": [false, false, false, true]},
  {"guests": ["J_h", "A_h", "D_h", "E_m"], "shadow": [3.37, 3.43, 3.45, 1.6], "runner": [false, false, false, true]},
  {"guests": ["B_h", "H_h", "I_m", "C_h"], "shadow": [4.26, 3.03, 3.1, 1.6], "runner": [false, false, false, true]}
 ]
};
```
