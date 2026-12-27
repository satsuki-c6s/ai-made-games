# 夜明け前の霧の山道を走るバスに、町へ帰る人を乗せるゲーム: 作り方の説明 (段 3)

ブラウザーで動く 1 人用のゲームです。夜明け前の薄暗い霧の中を、始発のバスが走ります。停留所に着くたびに、霧の奥から影が 1 つ歩いてきます。乗せてよい客なら乗せ、だめな客なら、乗る前にドアを閉めます。
**芯**: よく見えるまで待ちたい。でも、待つほど近づいてくる。
**見た目**: 絵本のような、静かで少しこわい夜明け前。真っ黒な夜・血・傷・急に大きな音・点滅は使いません。

## 1. file
- `data.js`・`trips.js`・`img/` の絵は、もう有ります。書きかえません。数は必ず `window.BUS` から読みます。
- `index.html` は `data.js`、`trips.js` の順に読み、その後に自分の file を読みます。`type="module"`・外の部品・外の字の形・通信は使いません。
- 使える名前と役わり: `index.html`・`style.css`・`game.js` (時間と決まり・押す所・`__bus`)・`draw.js` (共通の道具と、1 画面のまとめ)・`people.js` (近づく人・影・霧・明かりの輪)・`scene.js` (停留所の景色・窓の外)・`bus.js` (車内・戸・レバー・行き先の板)・`mirror.js` (車内の鏡)・`screens.js` (始めと終わりの画面)・`sound.js`・`second.js` (2 人目の番)・`guest.js` (近づく人の、分けた残り)。`second.js` と `guest.js` は、要る時だけ。ほかの名前は使いません。**1 file は 700 行・30,000 字まで**。
- 画面は 1 枚の `<canvas>` を窓いっぱいに。画面の細かさ (`devicePixelRatio`、2 まで) に合わせて、くっきり描きます。横長 16:9 が基本。縦長のスマホでも、同じ並びで切れずに見えるようにします。

- `trips.js` は、こういう旅が 40 本の並びです (これは 1 本目の始めの 2 人だけ): `window.BUS.trips = [{"stops":[2,5,…],"guests":[{"id":"M_h","tag":null,"ok":true},{"id":"J_m","tag":null,"ok":false},…],"shadow":[3.79,4.29,…],"runner":[false,false,…],"second":[null,null,null,{"id":"C_m","tag":null,"ok":false,"kind":"人→怪物","time":2.1},…]}, …]`。どの並びも 12 こ。

## 2. 画面の並びと明るさ
| 所 | 何 |
|---|---|
| 上 (高さ 18%) | 横に長い車内の鏡。中に座席と、乗っている人 |
| 真ん中 | 折り戸の口 (横は画面の 40〜46%、**高さは画面の 60〜64%**。鏡のすぐ下から)。その向こうに停留所の景色・霧・近づく人。両わきは車内の壁・窓・黄色い手すり。手前に床とステップ |
| 下の真ん中 | 黄色い大きなレバー (戸の口の下、画面の下の 18% の中)。字は、止まっている時「ドアを閉める」、走っている時「降りてもらう」。字の高さは画面の高さの 3.5% 以上 |
| 左下 | 湯のみと湯気 (飾り)。7 か所目からは、そのとなりに札の見本 (説明の 6) |
| 右下 | 行き先の板「次は つり橋」と、のこりの停留所の数 |
- 色は `BUS.colors`。**夜明け前なので、車内は薄暗い**。戸の口の霧が、画面の中で一番明るい所です。黄色い手すり・レバー・戸口の明かりは、暗い中でも温かく見えます。
- 画面全体の平均の明るさ (0〜255): 走っている時と影の時間 85〜120、人が明かりの輪に入って顔まで見えた時 110〜140、始めの画面 110 以上、終わりの町 150〜190。
- 遊んでいる間は、点数や落ち着きの数を画面に出しません。
- 発車してから 1 秒ほど、置いてきたよい客が、停留所に立ったまま窓の外を遠ざかります。だめな客を閉め出した時は、影が霧の中へ帰ります。

## 3. 1 つの停留所の時間 (秒。`t` = ドアが開いてからの時間)
`S` = 影の長さ (`trips[n].shadow[i]`)。`calm` = 落ち着き (0〜3)。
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
- 発車の時刻は、間に合った = 押した t + `doorClose`、押さない = deadline + `board` + `doorClose`、間に合わない = 押した t + `catchHold` + `doorClose`。
- 発車したら `ride` 秒走り、次の停留所へ。**6 か所目を発車した後だけ `rideNotice` 秒** (車内放送を読む時間)。1 回の旅は 12 か所。
- `trips[n]` の `stops[i]` = 停留所の番号 (`BUS.stops`)、`guests[i]` = `{ id, tag, ok }`、`runner[i]` = 走ってくる人か。最後に着く町は `BUS.town`。
- 2 度押し・押しっぱなしで、同じ事が 2 回起きないようにします。

### 3-2. 2 人来る停留所
`trips[n].second[i]` が null でない停留所 (12 か所のうち 4 か所) には、2 人目が来ます。`{ id, tag, ok, kind, time }`。**1 人目の番 (`turn` 1) の後に、かならず 2 人目の番 (`turn` 2) が有り、その後で発車します**。`t` は、番が始まる時に 0 に戻ります。
- **1 人目が乗った時** (押さない、または間に合わない): ドアは閉まりません。1 人目が乗りこむ時刻 (押さない = 1 人目の deadline + `board`、間に合わない = 押した t + `catchHold`) に、そのまま 2 人目の番が始まります (1 人目は、その始めの 0.4 秒で手前へ大きくなり、車内へ消える)。2 人目は、deadline = `second[i].time`、clearAt = deadline − `secondClear`、S = clearAt − `secondFace`。大きさは、番の始めに `F` の 60%、clearAt で 80%、deadline で 100%。
- **1 人目を閉め出した時**: ドアが `doorClose` 秒で閉まり、その後 `knock` 秒、外からドアをたたく音がします (`phase` は `'knock'`。押しても何も起きない)。それからドアがもう 1 度開いて、2 人目の番が始まります。2 人目は、S = `knockShadow`、clearAt = S + `face`、deadline = clearAt + `secondClear`。大きさは、説明の 5 と同じ (22% → 65% → 80% → 100%)。
- 2 人目の番の決まり (間に合った・間に合わない・押さない・発車の時刻) は、1 人の時と同じです。輪に入ってからの足 → 手 → 顔のとけ方は、S から clearAt までの間に、同じ割合で進めます。2 人目の番では、`alt.shadow` は使いません。札・`alt.clear`・`glow`・`gait` は、1 人目と同じに使います。
- `kind` は `'人→怪物'`・`'人→人'`・`'怪物→人'`・`'影が重なる'`・`'そっくり'`。決まりは、どれも同じです。
- **前ぶれ (かならず出す)**: 1 人目が輪に入った時 (1 人目の S) から、1 人目の後ろに、2 人目の影が見えます。戸の口の真ん中から右か左へ、戸の口の幅の 3 割ほどずれた所に立ち、大きさは、S で `F` の 45%、1 人目の deadline で 60%。色は出さず、影だけ。まわりの霧との明るさの差は 30 以上。足音も 2 人分になります。2 人目の番になると、真ん中へ来て近づきます。
- **`kind` が `'影が重なる'`** の時は、1 人目の影の時間の始めから、2 人目の影が 1 人目の影に少し重なって、いっしょに歩いてきます (横に、体の幅の 5〜6 割ずれる。大きさは 1 人目の 9 割)。変わった形に見えますが、**頭が 2 つ有り、2 人だと分かる**ようにします。1 人目の S から 0.4 秒で、上の「前ぶれ」の場所へ分かれます。

## 4. 乗せてよい客 `ok` と、落ち着き `calm`
- **`guests[i].ok` が true なら乗せてよい客、false ならだめな客**。`cast` の `monster` は体の事で、乗せてよいかどうかではありません (緑の札の怪物は `ok: true`)。
- 始めは `calm.start`。発車する時に 1 度だけ `calm = 範囲におさめる(calm + その停留所でした事 + depart)`。
- した事: だめな客を、影の時間 (t < S) に閉め出した `shadowCorrect`・S から後に閉め出した `lateCorrect`・よい客を閉め出した `leaveOk`・よい客が乗った `boardOk`・だめな客が乗った `boardBad`。2 人来る停留所では、2 人分をたしてから、発車の時に 1 度だけ範囲におさめます。2 人目のだめな客を閉め出した時は、いつでも `secondCorrect`。
- 走っている時に降りてもらったら、その場で `putOffBad` か `putOffOk` を足して範囲におさめます。
- **見せ方**: 戸口の明かりの輪の広さと明るさ。3 = 広くて明るい、0 = せまくて少し暗い。

## 5. 影と姿
- **大きさ**: 絵の高さを、戸の口の高さの割合で決めます。一番近い時の高さは `F = min(0.92 × height, 0.96)`。t = 0 で F の 22%、S で 65%、clearAt で 80%、deadline で 100%。その間はなめらかに大きくなり、足もとも手前へ下りてきて、deadline では戸の口の下の端に着きます。**deadline まで、1 度も止まらずに近づき続けます**。乗るまでは、戸の口の外へはみ出しません。乗ってくる時は、もっと近づいて車内に入ります。
- **影**は、その人の絵と同じ形から作ります (黒くぬり、ぼかし、霧の色とまぜる)。遠い = ぼけてうすい (`shadowFar`)。近い = くっきり濃い (`shadowNear`)。色や顔は、輪に入るまで見えません。影とまわりの霧の明るさの差は、**1.0 秒で 18 以上・S の半分で 35 以上・S の直前で 60 以上**。
- **輪に入った後**: 足 → 手 → 顔の順に霧がとけて、本当の色が出ます。まだとけていない所は、S の直前と同じ濃さの**暗い影のまま**です (白くしない)。
- 1 歩は `time.step` 秒 (走る人は `runStep`)。上下に 1.2%、左右に 1.5 度ゆれ、1 歩ごとに少し遅くなります。
- **`alt`** が有る人は、同じ人の「動いた時の絵」`alt.img` (同じ大きさ・同じ位置) を持っています。2 枚をぱっと入れ替えて、絵本のコマのように動かします。
  - `alt.shadow = [始まり, 秒, 回数]`: 影の時間に、`S × 始まり` から、`alt.img` を「秒」だけ出してもどす事を、回数ぶんくり返す (間も同じ秒)。影のうちに見分ける手がかりです。S になったら、途中でも `img` にもどします。`shadow` が無い人は、影の時間には動きません。
  - `alt.clear = [秒, 間]`: clearAt から後は、`alt.img` を「秒」だけ出し、「間」の秒だけもどす事をくり返す。
- **`gait`** が有る人: `'hop'` = 0.5 秒ごとに、背の高さの 8% だけぴょんとはねて進む。`'slow'` = 1 歩が `step` の 1.5 倍。`'stand'` = S − 0.5 秒までは `img4` (4 本足。大きさの式の `height` の代わりに `height4` を使う) で歩き、そこで `img` に替わって立ち上がる (`alt` は `img` の時だけ)。`'head'` = 絵の上の 45% の影が、下より 0.8 秒早く濃くなる (頭だけ先に来る)。
- **`glow`** が有る人は、`glow.at` (絵の中の割合) に、影の時間から、霧ごしにぼんやり明かりが見えます。
- 霧の雲 2 枚を、ちがう速さでゆっくり流します。clearAt では、`clue` の範囲 (絵の中の割合。左・上・右・下) まで全部、どこの停留所でも同じにはっきり見えます。

## 6. 札と車内放送 (7 か所目から)
- `guests[i].tag` が `'green'` か `'red'` の客は、`BUS.tags[tag].img` を、絵の `tagAt` (絵の中の割合。札の真ん中) に付けています。札の高さは、その絵の高さの `BUS.tagSize` 倍。体といっしょに動き、影の時間には見えず、S + hands から見え始めます。鏡の中でも付けています。
- 6 か所目を発車して 0.5 秒後から着くまで、車内放送の文 `BUS.notice` を、閉じた戸の前の、大きな白い帯に出します (字の高さは画面の高さの 4% 以上)。その間も、鏡と「降りてもらう」は使えます。
- その後は旅の終わりまで、左下に小さな見本を出したままにします: 緑の札の絵と「乗せる」、赤い札の絵と「だめ」。

## 7. 車内の鏡と「降りてもらう」
- 席は 8 つ。来た順に左から座り、`face` の範囲が映ります。9 人目からは、一番前に乗った人が奥へ行って見えなくなり、つめて座ります。
- 走っている間、だめな客 (`ok: false`) は `alt` の動きを 1〜2 度見せます。`alt` が無ければ、首をゆっくりかたむけます。よい客は 1 度だけ小さく会釈します (緑の札の怪物も、おとなしく会釈する)。
- 走っている時に押すと、**いま乗ったばかりの客** (その停留所で 2 人乗ったなら、2 人目だけ) に降りてもらいます。1 回の旅で 1 度だけ。前の停留所でだれも乗らなかった時は、何も起きず、力も減りません。その場面は 1.6 秒で、その間は走っている残り時間を進めません (`phase` は `'ride'` のまま)。
- だめな客を乗せたまま次の停留所 (12 か所目の後なら町) に着くと、旅は終わりです (`result: 'monster'`)。

## 8. 点検のための口 (画面には出さない)
- 住所に `?seed=3` と有れば、`trips[3 % trips.length]` を使います。無ければ、毎回ちがう旅。
- `window.__bus()` は、いまの様子を新しい物で返します:
`{ ready, phase, seed, stop, turn, t, person, tag, ok, height, shadowEnd, clearAt, deadline, calm, onboard, left, putOff, canPutOff, result }`
  - `ready` 絵を全部読み終えたか。`phase` は `'title'`・`'stop'` (ドアが開いてから、押すか deadline + board まで)・`'closing'` (間に合って閉まるまで)・`'knock'` (2 人目がドアをたたいている)・`'caught'` (手がかかってから開くまで)・`'board'` (乗りこんで閉まるまで)・`'ride'`・`'end'` のどれか。
  - `stop` 0〜11。`turn` 1 か 2 (1 人だけの停留所と、`'knock'` の終わりまでは 1)。`t` いまの番が始まってからの秒 (`'closing'`・`'knock'`・`'board'` の間も進み、発車した時の数で止まる)。`person`・`tag`・`ok`・`shadowEnd`・`clearAt`・`deadline` は、いまの番の客の物。`height` いま描いているその客の絵の高さ (画面の高さを 1 とした割合)。
  - `onboard`・`left` 乗っている客と、置いてきた客。**番号の並びで**返す。1 人目は停留所の番号 (0〜11)、2 人目は停留所の番号 + 12 (12〜23) (来た順。だめな客も入れる)。`putOff` 降りてもらった客の番号か null (その客は `onboard` から外し、`left` には入れない)。`canPutOff` いま押せば降りてもらえるか。`calm` は、発車した瞬間に新しい数になる。`result` は null・`'arrived'`・`'monster'`。
- **時間は、必ず `requestAnimationFrame` に渡される時刻の差から進めます**。`setTimeout`・`setInterval`・CSS の動きで、ゲームを進めません。1 秒に 30 回でも 120 回でも、同じ秒で同じ事が起きるようにします。1 回の差は 0.1 秒までにおさえます。
- 押す = Space・Enter・クリック・タップ。どれも画面のどこでも効きます (右上の音のボタンだけは別)。
- 終わりの画面 (`'end'`) は、出てから 1 秒は、押しても何も起きません。その後に押すと始めの画面 (`'title'`) に戻り、もう 1 度押すと新しい旅。全部が始めの様子に戻ります。`?seed=` が有れば、また同じ旅です。

## 9. 返し方
変えた file だけを、**1 file ずつ丸ごと**、この形で返します。途中を「…」や「同じ」と略しません。変えない file は書きません。もう使わない file は、中身を空にして返します。前置きと説明は 3 行まで。

=== game.js ===
```js
(file の中身を全部)
```


# data.js (書きかえない)
```js
// 数・客・停留所の表 (書きかえない)。旅の表は trips.js
window.BUS = {
"time": {"shadowMin": 3.0, "shadowMax": 4.5, "runnerShadow": 1.6, "feet": 0.0, "hands": 0.5, "face": 1.0, "windowBase": 0.8, "windowPerCalm": 0.4, "doorClose": 0.7, "board": 0.7, "catchHold": 0.6, "ride": 5.5, "rideNotice": 8.0, "step": 0.62, "runStep": 0.3, "knock": 1.0, "knockShadow": 1.2, "secondFace": 0.4, "secondClear": 1.0},
"calm": {"start": 1, "min": 0, "max": 3, "shadowCorrect": 3, "lateCorrect": 0, "boardOk": 0, "boardBad": 0, "leaveOk": -2, "depart": -1, "putOffBad": -1, "putOffOk": -2, "secondCorrect": 0},
"colors": {"fogTop": "#a9b6c2", "fogBottom": "#8d9ba8", "shadowFar": "#77858f", "shadowNear": "#2b343c", "wall": "#77726a", "floor": "#5c4836", "rail": "#d9a520", "lamp": "#ffd88f", "sky": "#4c5d72", "morning": "#ffd9a0", "here": "#e0463a"},
"notice": "ここから先は、町に住む怪物も乗ります。緑の札を付けていたら、乗せてください。",
"rules": ["体が人間の形でなければ 怪物", "刃物をむき出しで持っていたら 怪物", "持ち物が生きていたら 怪物"],
"rulesNote": "作り物と、包んだ物は 人間",
"tagSize": 0.13,
"tags": {"green": {"img": "img/tag_green.webp", "size": [200, 200], "color": "#2f9e5b", "name": "緑の札"}, "red": {"img": "img/tag_red.webp", "size": [200, 200], "color": "#d8413a", "name": "赤い札"}},
"cast": {
  "A_m": {"name": "犬の顔の客", "monster": true, "level": "vary", "img": "img/A_m.webp", "size": [540, 900], "height": 1.031, "face": [0.22, 0, 0.78, 0.36], "clue": [0.33, 0.01, 0.67, 0.23], "tagAt": [0.5, 0.38], "alt": {"img": "img/A_m_2.webp", "shadow": [0.45, 0.22, 2], "clear": [0.18, 0.7]}},
  "A_h": {"name": "犬の着ぐるみの人 (顔にファスナー)", "monster": false, "level": "vary", "img": "img/A_h.webp", "size": [540, 900], "height": 1.031, "face": [0.22, 0, 0.78, 0.38], "clue": [0.33, 0, 0.67, 0.36]},
  "A2_h": {"name": "犬の着ぐるみの頭を脇にかかえた人", "monster": false, "level": "vary", "img": "img/A2_h.webp", "size": [540, 900], "height": 1.031, "face": [0.2, 0, 1, 0.72], "clue": [0.33, 0, 1, 0.68]},
  "B_m": {"name": "包丁をむき出しで持つ人", "monster": true, "level": "vary", "img": "img/B_m.webp", "size": [288, 900], "height": 1.408, "face": [0, 0.1, 1, 0.62], "clue": [0.14, 0.06, 0.42, 0.3], "tagAt": [0.56, 0.52], "alt": {"img": "img/B_m_2.webp", "shadow": [0.5, 0.5, 1], "clear": [0.35, 1.1]}},
  "B_h": {"name": "電波を探してスマホをかかげる人", "monster": false, "level": "vary", "img": "img/B_h.webp", "size": [288, 900], "height": 1.408, "face": [0, 0.1, 1, 0.62], "clue": [0.1, 0.14, 0.42, 0.34], "alt": {"img": "img/B_h_2.webp", "shadow": [0.3, 0.31, 3], "clear": [0.31, 0.31]}},
  "B2_h": {"name": "大根をかかげる人", "monster": false, "level": "vary", "img": "img/B2_h.webp", "size": [288, 900], "height": 1.408, "face": [0, 0, 1, 0.62], "clue": [0, 0, 0.62, 0.36], "alt": {"img": "img/B2_h_2.webp", "shadow": [0.3, 0.31, 3], "clear": [0.31, 0.31]}},
  "C_m": {"name": "手が肉球とつめの客", "monster": true, "level": "vary", "img": "img/C_m.webp", "size": [487, 900], "height": 1.031, "face": [0, 0, 1, 0.42], "clue": [0, 0, 0.24, 0.19], "tagAt": [0.5, 0.36], "alt": {"img": "img/C_m_2.webp", "shadow": [0.5, 0.4, 1], "clear": [0.35, 0.6]}},
  "C_h": {"name": "作業手袋の人", "monster": false, "level": "vary", "img": "img/C_h.webp", "size": [487, 900], "height": 1.031, "face": [0, 0, 1, 0.42], "clue": [0, 0, 0.24, 0.19]},
  "C2_h": {"name": "片方の手袋をぬいだ人", "monster": false, "level": "vary", "img": "img/C2_h.webp", "size": [487, 900], "height": 1.031, "face": [0, 0, 1, 0.42], "clue": [0.74, 0, 1, 0.2], "alt": {"img": "img/C2_h_2.webp", "shadow": [0.3, 0.31, 3], "clear": [0.31, 0.31]}},
  "D_m": {"name": "しっぽがある客", "monster": true, "level": "vary", "img": "img/D_m.webp", "size": [612, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.72], "clue": [0.04, 0.36, 0.36, 0.7], "tagAt": [0.62, 0.32], "alt": {"img": "img/D_m_2.webp", "shadow": [0.4, 0.2, 3], "clear": [0.2, 0.5]}},
  "D_h": {"name": "腰に麻の縄を下げた人", "monster": false, "level": "vary", "img": "img/D_h.webp", "size": [612, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.72], "clue": [0.04, 0.36, 0.36, 0.7], "alt": {"img": "img/D_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}},
  "D2_h": {"name": "縄の先に鈴を付けた人", "monster": false, "level": "vary", "img": "img/D2_h.webp", "size": [612, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.8], "clue": [0.04, 0.36, 0.42, 0.8], "alt": {"img": "img/D2_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}},
  "I_m": {"name": "腕が地面まで届く客", "monster": true, "level": "vary", "img": "img/I_m.webp", "size": [443, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.72], "clue": [0, 0.78, 0.28, 1], "tagAt": [0.5, 0.42], "alt": {"img": "img/I_m_2.webp", "shadow": [0.5, 0.6, 1], "clear": [0.5, 0.7]}},
  "I_h": {"name": "両手に傘を持つ人", "monster": false, "level": "vary", "img": "img/I_h.webp", "size": [443, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.72], "clue": [0.03, 0.5, 0.34, 1], "alt": {"img": "img/I_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}},
  "I2_m": {"name": "傘に目がある客", "monster": true, "level": "vary", "img": "img/I2_m.webp", "size": [443, 900], "height": 1.0, "face": [0.05, 0, 0.95, 0.8], "clue": [0.03, 0.54, 0.34, 0.74], "tagAt": [0.5, 0.42], "alt": {"img": "img/I2_m_2.webp", "clear": [0.08, 1.2]}},
  "J_m": {"name": "笠の下に顔が無い客", "monster": true, "level": "vary", "img": "img/J_m.webp", "size": [361, 900], "height": 1.0, "face": [0.08, 0, 0.92, 0.36], "clue": [0.28, 0, 0.72, 0.19], "tagAt": [0.5, 0.42], "alt": {"img": "img/J_m_2.webp", "shadow": [0.5, 0.6, 1], "clear": [0.5, 0.7]}},
  "J_h": {"name": "笠の下にマスクの人", "monster": false, "level": "vary", "img": "img/J_h.webp", "size": [361, 900], "height": 1.0, "face": [0.08, 0, 0.92, 0.36], "clue": [0.28, 0, 0.72, 0.19]},
  "J2_m": {"name": "笠の下が霧だけの客", "monster": true, "level": "vary", "img": "img/J2_m.webp", "size": [361, 900], "height": 1.0, "face": [0.08, 0, 0.92, 0.36], "clue": [0.16, 0, 0.84, 0.24], "tagAt": [0.5, 0.42], "alt": {"img": "img/J2_m_2.webp", "shadow": [0.5, 0.6, 1], "clear": [0.5, 0.5]}},
  "P_m": {"name": "きつねの面の口が動く客 (ひもが無い)", "monster": true, "level": "vary", "img": "img/P_m.webp", "size": [339, 900], "height": 1.053, "face": [0.12, 0, 0.88, 0.4], "clue": [0.28, 0.03, 0.72, 0.26], "tagAt": [0.5, 0.42], "alt": {"img": "img/P_m_2.webp", "shadow": [0.5, 0.4, 1], "clear": [0.3, 0.4]}},
  "P_h": {"name": "きつねの面をひもで結んだ人", "monster": false, "level": "vary", "img": "img/P_h.webp", "size": [339, 900], "height": 1.053, "face": [0.12, 0, 0.88, 0.4], "clue": [0.26, 0.03, 0.74, 0.38]},
  "P2_h": {"name": "きつねの面を頭に上げた人", "monster": false, "level": "vary", "img": "img/P2_h.webp", "size": [339, 900], "height": 1.053, "face": [0.12, 0, 0.88, 0.4], "clue": [0.26, 0, 0.74, 0.38]},
  "Q_h": {"name": "楽器の箱から弓の先が出ている人", "monster": false, "level": "vary", "img": "img/Q_h.webp", "size": [477, 900], "height": 1.282, "face": [0, 0, 1, 0.62], "clue": [0.05, 0, 0.42, 0.32], "alt": {"img": "img/Q_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}},
  "Q2_m": {"name": "楽器の箱から毛むくじゃらの手が出る客", "monster": true, "level": "vary", "img": "img/Q2_m.webp", "size": [477, 900], "height": 1.282, "face": [0, 0, 1, 0.62], "clue": [0.03, 0.12, 0.5, 0.42], "tagAt": [0.64, 0.52], "alt": {"img": "img/Q2_m_2.webp", "shadow": [0.5, 0.4, 1], "clear": [0.35, 0.5]}},
  "Q_m": {"name": "楽器の箱の下から毛のはえた足が出る客", "monster": true, "level": "vary", "img": "img/Q_m.webp", "size": [477, 900], "height": 1.282, "face": [0, 0.08, 1, 1], "clue": [0.04, 0.62, 0.42, 0.96], "tagAt": [0.64, 0.52], "alt": {"img": "img/Q_m_2.webp", "shadow": [0.4, 0.25, 3], "clear": [0.25, 0.3]}},
  "E_m": {"name": "立って歩く大きな猫", "monster": true, "level": "sure", "img": "img/E_m.webp", "size": [464, 900], "height": 1.064, "face": [0.04, 0, 1, 0.5], "clue": [0.08, 0.05, 0.72, 0.36], "tagAt": [0.45, 0.56], "alt": {"img": "img/E_m_2.webp", "shadow": [0, 0.3, 5], "clear": [0.3, 0.3]}},
  "F_m": {"name": "4 本足で来て、立ち上がる犬", "monster": true, "level": "sure", "img": "img/F_m.webp", "size": [401, 900], "height": 1.02, "face": [0.05, 0, 0.95, 0.42], "clue": [0.18, 0, 0.82, 0.32], "tagAt": [0.5, 0.34], "alt": {"img": "img/F_m_2.webp", "clear": [0.2, 0.5]}, "gait": "stand", "img4": "img/F4_m.webp", "size4": [361, 700], "height4": 0.72},
  "G_h": {"name": "つえのおじいさん", "monster": false, "level": "sure", "img": "img/G_h.webp", "size": [420, 900], "height": 1.124, "face": [0.05, 0, 1, 0.5], "clue": [0.3, 0.08, 0.86, 0.3], "alt": {"img": "img/G_h_2.webp", "shadow": [0.35, 0.3, 3], "clear": [0.3, 0.3]}, "gait": "slow"},
  "H_h": {"name": "手をふる人", "monster": false, "level": "sure", "img": "img/H_h.webp", "size": [437, 900], "height": 1.149, "face": [0.05, 0, 1, 0.5], "clue": [0.4, 0.1, 0.86, 0.3], "alt": {"img": "img/H_h_2.webp", "shadow": [0.3, 0.2, 4], "clear": [0.2, 0.2]}},
  "K_h": {"name": "山の郵便屋さん", "monster": false, "level": "sure", "img": "img/K_h.webp", "size": [343, 900], "height": 1.0, "face": [0.08, 0, 0.92, 0.45], "clue": [0.03, 0, 0.75, 0.62], "alt": {"img": "img/K_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}},
  "L_m": {"name": "1 本足のからかさ", "monster": true, "level": "sure", "img": "img/L_m.webp", "size": [194, 900], "height": 1.111, "face": [0, 0, 1, 0.6], "clue": [0.05, 0.14, 0.95, 0.36], "tagAt": [0.5, 0.48], "alt": {"img": "img/L_m_2.webp", "clear": [0.16, 1.2]}, "gait": "hop"},
  "M_h": {"name": "赤いちょうちんの番頭さん", "monster": false, "level": "sure", "img": "img/M_h.webp", "size": [605, 900], "height": 1.087, "face": [0, 0, 1, 0.5], "clue": [0, 0, 0.75, 0.27], "alt": {"img": "img/M_h_2.webp", "shadow": [0.2, 0.62, 2], "clear": [0.31, 0.62]}, "glow": {"at": [0.2, 0.11], "r": 0.16, "color": "#ff8a4a"}},
  "N_m": {"name": "首が長くのびた客", "monster": true, "level": "sure", "img": "img/N_m.webp", "size": [504, 900], "height": 1.316, "face": [0.1, 0, 1, 0.7], "clue": [0.42, 0, 0.9, 0.4], "tagAt": [0.5, 0.72], "alt": {"img": "img/N_m_2.webp", "shadow": [0.4, 0.7, 1], "clear": [0.7, 0.7]}, "gait": "head"}
 },
"stops": [
  {"name": "つり橋", "img": "img/bridge.webp"},
  {"name": "茶畑", "img": "img/tea.webp"},
  {"name": "古い校舎", "img": "img/school.webp"},
  {"name": "ダム", "img": "img/dam.webp"},
  {"name": "神社の石段", "img": "img/shrine.webp"},
  {"name": "トンネル", "img": "img/tunnel.webp"},
  {"name": "水車小屋", "img": "img/mill.webp"},
  {"name": "山の駅", "img": "img/station.webp"}
 ],
"town": {"name": "町", "img": "img/town.webp"}
};
```
