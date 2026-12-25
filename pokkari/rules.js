// rules.js — 大きさの決まり (RULES・凍結)。判定はこの 1 関数だけを使う。
// player でも競う相手でも同じ関数を使うこと。

// 大きさの決まり (RULES・凍結) の係数。式はここ 1 か所にだけ書く —
// judge / fallThreshold / tierThreshold / growthNeeded / wobbleEdge は全部
// この定数を読むので、係数を 変えたら 判定と HUD の しきい値が 必ず 一緒に 動く。
// (回107: 4 周目 — 前は judge に 0.6/0.9/0.5 が 直書きで、tierThreshold と
//  growthNeeded に 0.9 が 別々に 書かれて いた。ずれを 型で 止める)
export const FALL_DIST_K = 0.6; // 物の中心が穴の中心から holeR×0.6 以内 → 落ちる側
export const FALL_SIZE_K = 0.9; // size <= holeR×0.9 なら 落ちられる (超えたら 絶対に 落ちない)
export const WOBBLE_K = 0.5;    // 揺れの縁: dist <= holeR + size×0.5 (RULES の外・この設計の決まり)

// size: 物の接地半径 (m) / holeR: 穴の半径 / dist: 物と穴の中心の距離
// 返り値:
//   'fall'   — 落ちる (中心が holeR×FALL_DIST_K 以内 かつ size <= holeR×FALL_SIZE_K)
//   'wobble' — 絶対に落ちない。縁 (holeR + size×WOBBLE_K 以内) でぐらつく
//   'none'   — 何もない
export function judge(size, holeR, dist) {
  if (dist <= holeR * FALL_DIST_K && size <= holeR * FALL_SIZE_K) return 'fall';
  if (size > holeR * FALL_SIZE_K && dist <= holeR + size * WOBBLE_K) return 'wobble';
  return 'none';
}

// その大きさの物が 落ちられる 境目の穴の半径 (回107):
//   holeR >= fallThreshold(size) ⇔ canFall(size, holeR)
// bandFor / tierThreshold / growthNeeded の しきい値は全部 この式から 出る。
export function fallThreshold(size) {
  return size / FALL_SIZE_K;
}

// 揺れの縁の距離 (回107): size > holeR×FALL_SIZE_K の物が 縁で 揺れる 範囲の 外側。
// judge の 'wobble' 条件と 同じ式 (境目で 揺れ → 外は 'none')。
export function wobbleEdge(size, holeR) {
  return holeR + size * WOBBLE_K;
}

// 今の大きさで「落とせる物か」(穴の真ん中へ行けば落ちる = targets の判定)
export function canFall(size, holeR) {
  return judge(size, holeR, 0) === 'fall';
}

// ---------- getState の near / targets / goals / eatLog (回38: main.js から移した) ----------
// 純粋関数なので node でそのまま試せる (test/lists.test.mjs)。
// objects: [{ id, kind, size, x, z, state }] — state は 'idle' | 'wobble' | 'falling' | 'gone'
// RULES の決まり:
//   near    — 穴に近い順に 24 個まで (まだ落ちていない物だけ・大きすぎる物も入れる)
//   targets — 今の大きさで落とせる物 (canFall = judge と同じ判定) を近い順に 12 個まで。
//             goal は目標の物なら true
//   goals   — まだ残っている目標の物 (大きすぎる物も含む) を近い順に 12 個まで
//   eatLog  — 落とした順の記録 (落ち始めた時の holeR) のコピー (呼び出し側の変更では汚れない)
export function stateLists(objects, holeX, holeZ, holeR, goalKind, eatLog) {
  const settled = [];
  for (const o of objects) {
    if (o.state === 'gone' || o.state === 'falling') continue; // まだ落ちていない物だけ
    settled.push({ o, d: Math.hypot(o.x - holeX, o.z - holeZ) });
  }
  settled.sort((a, b) => a.d - b.d);
  const pick = (o) => ({ id: o.id, kind: o.kind, size: o.size, x: o.x, z: o.z });
  return {
    near: settled.slice(0, 24).map(({ o }) => pick(o)),
    targets: settled
      .filter(({ o }) => canFall(o.size, holeR)) // judge(size, holeR, 0) と同じ判定
      .slice(0, 12)
      .map(({ o }) => Object.assign(pick(o), { goal: o.kind === goalKind })),
    goals: settled
      .filter(({ o }) => o.kind === goalKind) // 大きすぎる物も含む
      .slice(0, 12)
      .map(({ o }) => pick(o)),
    eatLog: (eatLog || []).map((e) => Object.assign({}, e)),
  };
}

// ---------- bench の trim (回93) ----------
// bench(n) は「画面に n 個以上写す」重さ測り。画面に写る物を n + 余白 まで
// 減らす時、外す物の並びを 1 か所で決める (main.js の benchTrim から使う)。
//   - bench が足した物 (o.bench) で state 'idle' の物だけ
//     (面の物・金の箱・落下中・揺れ中・消えた物は 残す)
//   - 目標の物の種類 (goalKind) は 残す (面の目標を 壊さない)
//   - 穴から 遠い物から 順に (近い物は 遊びの的なので 残す)
// 純粋関数 (node で試せる)。main.js は この並びに 従って 消すだけ。
export function benchTrimOrder(objects, holeX, holeZ, goalKind) {
  const cands = [];
  for (const o of objects) {
    if (!o.bench || o.state !== 'idle') continue;
    if (o.kind === goalKind) continue;
    cands.push({ o, d: Math.hypot(o.x - holeX, o.z - holeZ) });
  }
  cands.sort((a, b) => b.d - a.d); // 遠い物から (同じ距離は 元の 順)
  return cands;
}

// ---------- 育つ量と大きさの帯 (回4) ----------
// 穴は落とした物の size だけ育つ。GROWTH は面 1 で
//   小物 → 車と木 → 家
// の順が成り立つように選ぶ (小物+中物 だけ食べても 家の帯には届かない量)。
export const GROWTH = 0.05;
export const HOLE_MAX = 6;

// 大きさの帯。maxSize = その帯で一番大きい物の size。
// 帯は holeR >= maxSize / 0.9 (大きさの決まり) になると落とせる。
export const TIERS = [
  { name: 'こもの', maxSize: 0.7 },
  { name: 'まちの道具', maxSize: 1.1 },
  { name: 'くるまと き', maxSize: 1.9 },
  { name: 'いえと みせ', maxSize: 3.2 },
  { name: 'とう', maxSize: 4.5 },
];

// その帯の一番大きい物を落とせるのに必要な holeR (= fallThreshold(maxSize))
export function tierThreshold(tier) {
  return tier.maxSize / FALL_SIZE_K;
}

// 今の holeR で落とせる一番大きい帯の番号 (まだ何も落とせないとき -1)
export function bandFor(holeR) {
  let band = -1;
  for (let k = 0; k < TIERS.length; k++) {
    if (canFall(TIERS[k].maxSize, holeR)) band = k;
  }
  return band;
}

// 次の帯 (回39): まだ落とせない一番小さい帯の番号。全部の帯に届いたら -1。
// bandFor と続番の関係: nextBandFor = bandFor < TIERS.length-1 ? bandFor+1 : -1
export function nextBandFor(holeR) {
  for (let k = 0; k < TIERS.length; k++) {
    if (!canFall(TIERS[k].maxSize, holeR)) return k;
  }
  return -1;
}

// 次の帯までの進み (0..1)。次の帯の境目を 1 とする。
// 起点は次の帯の一つ前の境目 (最初の帯なら 0)。全部の帯に届いたら 1。
export function bandProgress(holeR) {
  const next = nextBandFor(holeR);
  if (next < 0) return 1;
  const lo = next === 0 ? 0 : tierThreshold(TIERS[next - 1]);
  const hi = tierThreshold(TIERS[next]);
  return Math.max(0, Math.min(1, (holeR - lo) / (hi - lo)));
}

// ---------- 4 周目の文 (回108: I03 — 育つ量と帯の進みを 画面に出す) ----------
// 「おおきくなった!」の札 (growmsg): 連続の数と 実際の育つ量を 一緒に 出す。
// grew は holeR が 育った 実量 (size × GROWTH・HOLE_MAX で 頭打ち)。
// grew <= 0 (もう 上限) のときは 従来どおり の 札 (数字は 出さない)。
// combo は 2 以上 のときだけ ×N を 付ける (main.js の showGrowMsg が使う)。
export function growMsgText(comboN, grew) {
  const base = 'おおきくなった!';
  const c = comboN >= 2 ? ' ×' + Math.floor(comboN) : '';
  const g = (grew > 0) ? ' +' + grew.toFixed(2) : '';
  return base + c + g;
}

// 次の帯の一行 (bandnext): 回108 で 次の境目までの 進みを パーセントで 出す。
// nextName が 無い (全部 おとせる) ときは「すべての物が おとせる！」。
// progress は bandProgress (0..1 に クランプして から 丸める)。
// 回143 (I03 5周目): remain (bandRemain の 値) が 正の ときだけ
// 「・あと X.XX」を 付ける — % の 代わりに 育つ 絶対量でも 分かる 一段上。
// remain が 無い/0/負/NaN の ときは 従来どおり (% だけ) なので 前の 文は 変わらない。
export function bandNextText(nextName, progress, remain) {
  if (!nextName) return 'すべての物が おとせる！';
  const p = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const base = '次: ' + nextName + ' ' + Math.round(p * 100) + '%';
  if (Number.isFinite(remain) && remain > 0) return base + '・あと ' + remain.toFixed(2);
  return base;
}

// 次の帯境目までの 残りの育つ量 (回143: I03 5周目 — 回108 の % の 一段上)。
// 次の帯の境目 (tierThreshold) までには いまの holeR から
// まだ どれだけ 育つ必要が あるか (m)。全部の帯に届いたら null
// (nextBandFor と 同じ 流儀)。境目の手前で 必ず 正の値
// (canFall が 境目で false → remain > 0)。bandProgress との 関係:
//   remain = (1 - progress) × (次の境目 - 前の境目)
export function bandRemain(holeR) {
  const next = nextBandFor(holeR);
  if (next < 0) return null;
  return tierThreshold(TIERS[next]) - holeR;
}

// 次の帯の境目の 数値 (回143): 次の帯が 開く holeR の値を 小数1桁の 文で。
// main.js は この数を 帯のバーの 境目の 目盛の そばに 置く
// (目標の値が 一目で 分かる)。全部の帯に届いたら '' (隠す)。
export function bandThresholdText(holeR) {
  const next = nextBandFor(holeR);
  if (next < 0) return '';
  return tierThreshold(TIERS[next]).toFixed(1);
}

// あと育つ量 (回74): この大きさの物を落とすのに足りない holeR の量。
// 回107 (4 周目): 判定は judge の式 (size <= holeR×FALL_SIZE_K) が 基準。
// fallThreshold(size) - holeR は 境目で 浮動小数の 丸めが 逆になる ことがある
// (boundary4.test が 捕まった)。だから 0 かどうかは canFall で 決め、
// 足りない 量だけ fallThreshold から 出す (境目で 丸めの ぶん 足りない時は
// 小さな 正の値を 返す — 「あと 0.00 育つと おとせる」の 正しさ)。
//   growthNeeded(size, holeR) === 0 ⇔ canFall(size, holeR) が 厳密に 成り立つ。
// HUD の「この物には あと ○○ 育つと おとせる」 (縁で揺れている物のヒント) が使う。
export function growthNeeded(size, holeR) {
  if (canFall(size, holeR)) return 0;
  const need = fallThreshold(size) - holeR;
  return need > 0 ? need : 1e-12; // 境目の 浮動小数の 丸め (HUD は 0.00 と 出す)
}

// eatLog の エントリ (回107: main.js の startFall から 移した — 形を 1 か所に)。
// RULES: { id, kind, size, holeR } — holeR は 育つ前 (落ち始めた時) の値。
// o を 書き換えない。返すのは 新しい オブジェクト (stateLists の コピーと 揃えて)。
export function eatEntry(o, holeR) {
  return { id: o.id, kind: o.kind, size: o.size, holeR };
}

// ---------- 面の設定 (回5: 時間と勝ち負け) ----------
// 面 1・5 は同じ町を色違いで使う (town.js の PALETTES で色だけ変える)。
// 面 2「港」は回13 から harbor.js、面 3「遊園地」は回14 から park.js、
// 面 4「雪の温泉の里」は回16 から snow.js の専用の地形と物を使う。
// goal は greedy の手 (落とせる最も近い物へ 9 m/s) で 40〜70 秒ごろ届く量に合わせる。
export const STAGES = [
  { name: '町と広場',     time: 90,  goal: { kind: 'car',   need: 9 },  label: '車',   goalText: '車を 9 台 おとそう！' },
  { name: '港',           time: 120, goal: { kind: 'crane', need: 2 }, label: '起重機', goalText: '大きな 起重機を 2 だい おとそう！' }, // 回13: 港専用の物に変えた / 回83: need 3→4 / 回117: 目標を 大きな起重機 に (4 周目・面時間 110 秒) / 回152: 起重機 ×2 に (5 周目・面時間 120 秒 — のろい手 113.8s < 120s)
  { name: '遊園地',       time: 110, goal: { kind: 'ferris', need: 1 }, label: '観覧車', goalText: '大きな 観覧車を おとそう！' }, // 回14: 遊園地専用の物に変えた / 回118: 目標を 大きな観覧車 に (4 周目・面時間 110 秒)
  { name: '雪の温泉の里', time: 110, goal: { kind: 'tou', need: 1 }, label: '湯の塔', goalText: '大きな 湯の塔を おとそう！' }, // 回16: 雪の里専用の物に変えた / 回120: 目標を 湯の塔 に (4 周目・面時間 110 秒)
  { name: 'ビルの街',     time: 120, goal: { kind: 'tower', need: 4 },  label: 'とう', goalText: 'とうを 4 本 おとそう！' }, // 回121: need 2→4 (4 周目) — 点検の通し点検で greedy が 29.8s/120s (残り 75%) で くりあ して しまい「後の面ほど残り時間が減る」に 反していた。need 4 で 残り 33% (港 31%・遊園地 37%・雪の里 34% と 並ぶ) に。
];

// ---------- 時間と勝ち負けの判定 (回40: main.js から純関数に移した) ----------
// play 中に 1 フレーム 1 回呼ぶ (main.js の frame)。
//   'clear' — 目標に届いた (have >= need)。時間切れより優先 (RULES: 目標に届くと面の終わり)。
//   'time'  — 時間切れ (timeLeft <= 0)。gameOver (loseReason 'time')。
//   null    — まだ遊んでいる。
// 飲まれて負け (rivals) はこの関数の外 (main.js の checkEats が先に gameOver へ)。
export function stageOutcome(timeLeft, have, need) {
  if (have >= need) return 'clear';
  if (timeLeft <= 0) return 'time';
  return null;
}

// Enter / クリックの動き (純粋な遷移表)。phase ごとの action 名を返す:
//   title → 'intro'   (始める)
//   gameOver → 'retry' (同じ面のやり直し — 面は変えない)
//   intro → 'play'    (遊びへ)
//   paused → 'resume' (つづける)
//   stageClear → 'next' (次の面へ)
//   victory → 'newGame' (面 1 からもう一度)
//   play など其他 → null (何もしない)
export function advanceAction(phase) {
  switch (phase) {
    case 'title': return 'intro';
    case 'gameOver': return 'retry';
    case 'intro': return 'play';
    case 'paused': return 'resume';
    case 'stageClear': return 'next';
    case 'victory': return 'newGame';
    default: return null;
  }
}

// ---------- 負けの文と次の面 (回75: I04 3 周目) ----------
// 負け画面の題は loseReason で変える。前は main.js に「じかんぎり！」が
// 固定で、競う相手に飲まれた負け (面 3 から・loseReason 'eaten') でも
// 「じかんぎり！」と出っていた。文はここで決める (純粋関数・node で試せる)。
export function loseText(reason) {
  if (reason === 'eaten') return 'のまれてしまった！';
  if (reason === 'time') return 'じかんぎり！';
  return 'おわわり！'; // 無い理由でも投げない (表示は安全にもどす)
}

// 負け画面の題の下 1 行: 負けった時点の目標の進み方。
// やり直しで「あとどれだけ」の目安になる (買い物か再挑戦かの判断材料)。
export function loseInfoText(have, need, eaten) {
  const h = Math.max(0, Math.floor(have || 0));
  const nd = Math.max(0, Math.floor(need || 0));
  const e = Math.max(0, Math.floor(eaten || 0));
  return 'もくひょう ' + h + '/' + nd + ' ・ おとした物 ' + e + 'こ';
}

// くりあ後の次の面の番号 (面 5 のくりあは null = victory 画面)。
// advance() の 'next' 枝が使う: 面 5 から面 6 へ進む経路を型で塞ぐ。
export function nextStageAfterClear(stage) {
  const s = Math.floor(stage || 0);
  if (s < 1 || s >= STAGES.length) return null;
  return s + 1;
}

// 残り時間で星 1〜3 (面の時間の割合で決める)
// 回109 (I04 4 周目): 境目を定数 1 か所に。時間のバーの目盛りと
// くりあ画面の文 (clearTimeText) もこの定数を読む (式の一重定義を止める)。
export const STAR3_F = 0.4;  // のこり時間の割合が この以上 で ★3
export const STAR2_F = 0.18; // のこり時間の割合が この以上 で ★2

export function starsFor(timeLeft, time) {
  const f = timeLeft / time;
  if (f >= STAR3_F) return 3;
  if (f >= STAR2_F) return 2;
  return 1;
}

// 回109: 時間のバーに入れる 星の境目の 目盛りの位置 (残り時間の割合・降順)。
// 毎回 新しい配列を返す (呼び出し側が 変更しても 定数を 壊さない)。
export function starTickFracs() {
  return [STAR3_F, STAR2_F];
}

// 回144 (I04 5 周目): いまの星の段が 下がるまでには あと 何秒か。
// ★3 の とき は STAR3_F の境目まで・★2 の とき は STAR2_F の境目まで・
// ★1 は 境目が 無いので 0。段は starsFor と 同じ 源 (定数) で 決める。
// 境目を 過ぎたら 0 (マイナスに しない)。壊れた 入力 (NaN/マイナス/
// 時間の 0) は 0 を 返す (投げない — 表示は 安全に もどす)。
export function starSecsToNext(timeLeft, time) {
  const t = Number(time);
  const tl = Number(timeLeft);
  if (!Number.isFinite(t) || t <= 0 || !Number.isFinite(tl)) return 0;
  const f = tl / t;
  let bound;
  if (f >= STAR3_F) bound = STAR3_F;
  else if (f >= STAR2_F) bound = STAR2_F;
  else return 0;
  return Math.max(0, tl - bound * t);
}

// 回144 (I04 5 周目): 「星の段が 下がるまで あと 何秒」の 札の文
// (#starnext — #starrow の 下 1 行)。段は starsFor (札と くりあの文と
// 同じ 源)。★3 → '★2 まで X.X 秒'・★2 → '★1 まで X.X 秒'・
// ★1 は '' (もう 失う物が 無い — 空の 札は 何も 描かない)。
export function starNextText(timeLeft, time) {
  const tier = starsFor(timeLeft, time);
  if (tier >= 3) return '★2 まで ' + starSecsToNext(timeLeft, time).toFixed(1) + ' 秒';
  if (tier === 2) return '★1 まで ' + starSecsToNext(timeLeft, time).toFixed(1) + ' 秒';
  return '';
}

// 回124 (I19 4 周目): 目標の 進みの 割合 (0..1)。HUD の 目標の 札の
// 細い バーの 幅は ここ 1 か所 から 読む (have/need の 直書き を しない)。
// need が 0 以下 (目標が 無い) 時は 1 (もう 届いている 扱い)。
// 壊れた 入力 (NaN/Infinity) は 0 に はさんで 投げない。
export function goalProgress(have, need) {
  const n = Number(need);
  const h = Number(have);
  if (!Number.isFinite(n)) return 0;
  if (n <= 0) return 1;
  if (!Number.isFinite(h)) return 0;
  return Math.min(1, Math.max(0, h / n));
}

// 回109: くりあ画面の のこり時間の一行。前は main.js に
// 「のこり ○○.○ びょう で くりあ！」の直書きがあった。
// いただいた星の段の 境目 (秒) を 後ろに 添えて、「なぜ その星なのか」を
// 文で 読めるようにする (★1 は 境目が 無いので 文は そのまま)。
// 時間切れより優先で くりあするので timeLeft が 0 より 小さいことが
// ある — 0 で はさんで から 表示する (マイナス時間を見せない)。
export function clearTimeText(timeLeft, time, stars) {
  const t = Math.max(0, Number(timeLeft) || 0);
  const s = Math.max(0, Math.floor(Number(stars) || 0));
  let txt = 'のこり ' + t.toFixed(1) + ' びょう で くりあ！';
  if (s >= 2) {
    const f = s >= 3 ? STAR3_F : STAR2_F;
    const sec = (Number(time) || 0) * f;
    txt += ' (★' + s + ' の 境: ' + sec.toFixed(1) + ' びょう)';
  }
  return txt;
}

// 落とした物のコイン (大きいほど多い)
export function coinsFor(size) {
  return 1 + Math.floor(size);
}

// ---------- 連続の倍率 (回30) ----------
// 小さな物を連続で落とすと (COMBO_WINDOW 以内) 倍率が上がる。
// 連続 3 ごとに +1 (×2 → ×3 → ×4 → ×5 で 上限)。コインに掛ける (main.js の startFall)。
// 連続の数は main.js が持つ (小さい物を落とすたびに +1・大きい物を落とすか
// 途切れると 0)。この関数はその数から倍率だけを出す (純粋・node で試せる)。
export function comboMult(combo) {
  const c = Math.max(0, Math.floor(combo || 0));
  return 1 + Math.min(4, Math.floor(c / 3));
}

// ---------- 列の連鎖 (回99: 気持ちよさ 3 周目) ----------
// 物の列 (ROWS) の仲間を 連続で 落とすと (同じ window の内) おまけのコインが
// 上がる。2 番目から おまけ (n 個目 を 落とすと +n コイン — 2,3,4,… )。
// 別の物 を 落とすか window が 切れれば 列は リセット (1 個目 から やり直す)。
// prev: { rowId, n } または null。rowId が 無い物 (散らし・金の箱など) は
// 連鎖を 壊さない (そのまま 返す — prev を 変えない)。
// inWindow: 直前の 落とすまで の 時間窓が 開いているか (main.js の comboT)。
// 純粋関数 — node で 試せる (test/feel3.test.mjs)。
export function chainStep(prev, rowId, inWindow) {
  if (rowId === undefined || rowId === null ||
      !Number.isFinite(rowId) || rowId < 0) {
    return prev ? { rowId: prev.rowId, n: prev.n, bonus: 0 } : { rowId: -1, n: 0, bonus: 0 };
  }
  const p = prev || { rowId: -1, n: 0 };
  if (p.rowId === rowId && p.n > 0 && inWindow) {
    const n = p.n + 1;
    return { rowId, n, bonus: n };
  }
  return { rowId, n: 1, bonus: 0 };
}

// ---------- 金の箱の出現場所 (回133: 気持ちよさ 4 周目) ----------
// 出現場所の候補を「空き具合」で 選ぶ (main.js の spawnGoldBox が使う)。
// clearance = 近くの物との 最小の あき (物の半径と 金の箱の半径を 引いた距離)。
// 一番 clearance が大きい 候補 (= いちばん 開けた場所) の index を返す。
// 同じ得点なら 先に見つかった 候補 (strict > なので 後ろの 同点は 勝てない)。
// 空の配列・全部 无効なら -1 (main.js は稍々待って 再試行する)。
// 純粋関数 — node で 試せる (test/feel4.test.mjs)。
export function bestSpotIndex(cands) {
  let bi = -1, bs = -Infinity;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    // Infinity は 有効 (6m 以内に 物が 無ければ clearance は Infinity — 最上の 開けた場所)。
    // NaN と 無い物だけ 无効。
    if (!c || typeof c.clearance !== 'number' || Number.isNaN(c.clearance)) continue;
    if (c.clearance > bs) { bs = c.clearance; bi = i; }
  }
  return bi;
}

// ---------- 買い物 (回18: コインと買い物) ----------
// 面の間 (stageClear) と負けの画面 (gameOver) で 1/2/3 を押して買う。
// level は 0 から上げ、max になるともう買えない (prices は null)。
// 効き目は reset() で面の是有効になる (始めの大きさ・面の時間・移動の速さ)。
export const SHOP = {
  size:  { key: '1', name: 'はじめの大きさ', max: 4, prices: [15, 25, 40, 60],
           effectText: (lvl) => 'はじめの穴 ' + (1 + 0.25 * lvl).toFixed(2) },
  speed: { key: '2', name: '速さ', max: 3, prices: [12, 20, 32],
           effectText: (lvl) => 'そうそさ ×' + (1 + 0.1 * lvl).toFixed(2) },
  time:  { key: '3', name: '時間', max: 3, prices: [12, 20, 32],
           effectText: (lvl) => 'じかん +' + (10 * lvl) + '秒' },
};
export const SHOP_KEYS = ['size', 'speed', 'time'];

// 次の値段。level が max (もう買えない) のとき null。
export function shopPrice(key, lvl) {
  const it = SHOP[key];
  if (!it) return null;
  if (lvl >= it.max) return null;
  return it.prices[lvl];
}

// getState().prices — 買えない (max または coin 不足) の時は null。
export function pricesFor(levels, coins) {
  const out = {};
  for (const k of SHOP_KEYS) {
    const p = shopPrice(k, levels[k]);
    out[k] = (p !== null && coins >= p) ? p : null;
  }
  return out;
}

// 効き目の適用 (面のはじめに reset から呼ぶ)
export function startHoleR(levels) { return 1.0 + 0.25 * levels.size; }
export function stageTimeFor(base, levels) { return base + 10 * levels.time; }
export function speedFor(base, levels) { return base * (1 + 0.1 * levels.speed); }

// ---------- 買い物 2 周目 (回54: 行の情報と効き目の一覧を純関数に) ----------
// 買い物行 1 本ぶんの情報。main.js はこれを描くだけ (組み立ては node で試せる)。
// price は max のとき null。canBuy は coin が足りるか。needMore は足りない数
// (買える/max のとき 0)。effectNow/effectNext は今の効き目と買ったあとの効き目
// (max のとき effectNext は null)。
export function shopRowInfo(key, lvl, coins) {
  const it = SHOP[key];
  if (!it) return null;
  const level = Math.max(0, Math.floor(lvl || 0));
  const maxed = level >= it.max;
  const price = maxed ? null : it.prices[level];
  const c = Math.max(0, Math.floor(coins || 0));
  const canBuy = price !== null && c >= price;
  return {
    key, name: it.name, level, maxed, price, canBuy,
    needMore: (price !== null && !canBuy) ? price - c : 0,
    effectNow: it.effectText(level),
    effectNext: maxed ? null : it.effectText(level + 1),
    // 回122 (4 周目): 具体的な gameplay の数値 (size: おとせる大きさ /
    // speed: m/s / time: 面1 の秒数)。max のとき detailNext は null。
    detail: shopDetailText(key, level),
    detailNext: maxed ? null : shopDetailText(key, level + 1),
  };
}

// ---------- 買い物 4 周目 (回122: 効き目を 具体的な gameplay の数値に) ----------
// level の効き目を「遊びの数字」にする (純関数 — node で試せる)。
//   size : はじめの穴で落とせる 一番大きい物の大きさ (holeR × FALL_SIZE_K)。
//          表示は 切り捨て (境目で「表示より大きい物が落ちる」誤解を 出さない)。
//   speed: 実際の満速さ (m/s) — MOVE.MAX_SPEED × 速さの倍率。
//   time : 面1 (ベース 90 秒) での あらたな面時間。
// 未知の key は ''。負の level は 0 にクランプ。
export function shopDetailText(key, lvl) {
  const level = Math.max(0, Math.floor(lvl || 0));
  if (key === 'size') {
    const holeR = startHoleR({ size: level });
    const maxSize = Math.floor(holeR * FALL_SIZE_K * 100) / 100; // 切り捨て
    return 'おとせる おおきさ ≤ ' + maxSize.toFixed(2);
  }
  if (key === 'speed') {
    const v = MOVE.MAX_SPEED * (1 + 0.1 * level);
    return 'まんそくかど ' + v.toFixed(1) + ' m/びょう';
  }
  if (key === 'time') {
    const base = STAGES[0].time;
    return 'めん1 なら ' + base + ' → ' + (base + 10 * level) + ' びょう';
  }
  return '';
}

// ---------- 買い物 3 周目 (回88: HUD の札) ----------
// 買っている効き目を HUD の札のリストにする (面のあいだ中 画面に出っ放し)。
// 何も買っていなければ空配列。text は SHOP の effectText と同じ書式
// (appliedEffects の文と 1 対 1 で一致する — test で固定)。key は 1/2/3 と同じ。
export function shopChips(levels) {
  const out = [];
  const lv = levels || {};
  for (const k of SHOP_KEYS) {
    const level = Math.max(0, Math.floor(lv[k] || 0));
    if (level > 0) out.push({ key: k, text: SHOP[k].effectText(level) });
  }
  return out;
}

// 面の是有効になっている効き目の一覧 (面の始まりのヒントに使う)。
// 何も買っていなければ空配列。値は SHOP の effectText と同じ書式。
export function appliedEffects(levels) {
  const out = [];
  const lv = { size: Math.max(0, Math.floor(levels.size || 0)), speed: Math.max(0, Math.floor(levels.speed || 0)), time: Math.max(0, Math.floor(levels.time || 0)) };
  if (lv.size > 0) out.push('はじめの穴 ' + startHoleR(lv).toFixed(2));
  if (lv.time > 0) out.push('じかん +' + (10 * lv.time) + '秒');
  if (lv.speed > 0) out.push('そうそさ ×' + (1 + 0.1 * lv.speed).toFixed(2));
  return out;
}

// ---------- 動かす手ざわり (回44: main.js から移した — move.test で node に検証できる) ----------
// 目標速度へ指数で近づく (フレームレートに依存しない)。手放したら DECEL ですべるように止まる。
// 町の端では外側への速度成分だけ 0 にする (壁に沿って滑る・全体が急には止まらない)。
// 回79 (3 周目): 「前の周より一段良く」の 2 つを足した。
//  - 旋回補正 (TURN_K): 入力が速度と逆向き (U ターン) のときだけ強い k でブレーキと旋回。
//    直線の加速 (ACCEL_K) は変えないので 手ごたえはそのまま・方向転換だけ 素早くなる。
//  - 端のやわらかい cushion (EDGE_SOFT): 端の 3m 手前で 外側成分の目標速度だけ 0.55 まで
//    下げる (壁に ぶつからずに  gently 減速)。下限があるので 壁の手前で 止まらない。
export const MOVE = {
  MAX_SPEED: 9,      // 満速 (m/s)。速さの買い物は speedFor が掛ける
  ACCEL_K: 18,       // 0 → 満速の 95% まで 約 0.17 秒 (回9 の ACCEL 55 と同じ手ごたえ・ただし滑らか)
  DECEL_K: 9,        // 満速 → 止まりの 95% まで 約 0.33 秒 (すべるような止まり)
  TURN_K: 42,        // 回79: 旋回補正 — 入力が速度と逆向きのときの k (U ターンが 2 倍ほど速い)
  EDGE: 42,          // 町の外へ出ない (90m 四方の町の内側)
  EDGE_SOFT: 3.0,    // 回79: 端の手前 cushion の幅 (m)
  EDGE_MIN: 0.55,    // 回79: cushion の下限 (満速の比) — 壁の手前で止まらない
  SNAP: 0.02,        // この未満は止まり (指数のしっぽを切る)
  INPUT_MIN: 0.02,   // 回148: この未満の入力は 離した と扱う — スティックのローパスの しっぽで 這う のを 止める
  LOOKAHEAD: 0.25,     // カメラの先読み (秒) — 基本の量 (低速では従来どおり)
  LOOKAHEAD_GROW: 0.08,// 回113: 満速での 追加の先読み秒数 (0.25 → 0.33 秒)
  LOOKAHEAD_MAX: 3.0,  // 回113: 先読みの上限 (m) — 増えた分 2.5 → 3.0 へ
  SPEED_REF: 9,        // 増える量の 速さの目安 (m/s) — MAX_SPEED と同じ
};

// 1 ステップの移動。mx/mz は向きの入力 (長さは 1 まで。斜めでも速さ同じ)。
// 返り値 { x, z, vx, vz }。判定 (judge/GROWTH) には関係ない pure な動きの机械。
export function stepMove(x, z, vx, vz, mx, mz, maxSpeed, dt) {
  let il = Math.hypot(mx, mz);
  // 回148: 入力が tiny なら 離した と同じに — ドラッグの スティックが ローパスで
  // 0 に 近づく  しっぽで 這う ように 動き続ける のを 止める (きちんと 止まる)
  if (il > 0 && il < MOVE.INPUT_MIN) { mx = 0; mz = 0; il = 0; }
  if (il > 1) { mx /= il; mz /= il; }
  let k = il > 0 ? MOVE.ACCEL_K : MOVE.DECEL_K;
  // 旋回補正 (回79): 入力が速度と逆向き (dot < 0) のときだけ強い k
  if (il > 0 && vx * mx + vz * mz < 0) k = Math.max(k, MOVE.TURN_K);
  const ease = 1 - Math.exp(-k * dt);
  // 目標速度。端のEDGE_SOFT の内側では 外側成分だけ 下げる (壁へ gently に近づく・回79)
  let tx = mx * maxSpeed, tz = mz * maxSpeed;
  const soft = MOVE.EDGE_SOFT;
  if (tx > 0) {
    const d = x - (MOVE.EDGE - soft);
    if (d > 0) tx *= Math.max(MOVE.EDGE_MIN, 1 - (1 - MOVE.EDGE_MIN) * (d / soft));
  } else if (tx < 0) {
    const d = (-MOVE.EDGE + soft) - x;
    if (d > 0) tx *= Math.max(MOVE.EDGE_MIN, 1 - (1 - MOVE.EDGE_MIN) * (d / soft));
  }
  if (tz > 0) {
    const d = z - (MOVE.EDGE - soft);
    if (d > 0) tz *= Math.max(MOVE.EDGE_MIN, 1 - (1 - MOVE.EDGE_MIN) * (d / soft));
  } else if (tz < 0) {
    const d = (-MOVE.EDGE + soft) - z;
    if (d > 0) tz *= Math.max(MOVE.EDGE_MIN, 1 - (1 - MOVE.EDGE_MIN) * (d / soft));
  }
  vx += (tx - vx) * ease;
  vz += (tz - vz) * ease;
  if (il === 0) {
    if (Math.abs(vx) < MOVE.SNAP) vx = 0;
    if (Math.abs(vz) < MOVE.SNAP) vz = 0;
  }
  // 進めて、町の外へ出ない: 端で外側成分だけ 0 (壁に沿って滑る)
  let nx = x + vx * dt, nz = z + vz * dt;
  if (nx < -MOVE.EDGE) { nx = -MOVE.EDGE; if (vx < 0) vx = 0; }
  else if (nx > MOVE.EDGE) { nx = MOVE.EDGE; if (vx > 0) vx = 0; }
  if (nz < -MOVE.EDGE) { nz = -MOVE.EDGE; if (vz < 0) vz = 0; }
  else if (nz > MOVE.EDGE) { nz = MOVE.EDGE; if (vz > 0) vz = 0; }
  return { x: nx, z: nz, vx, vz };
}

// カメラの狙い: 動きの方向へ少し先読みする (上限つき。急には振れない量)。
// 回113 (4 周目): 先読みの時間 が 速さに 応じて 増える — 速く 走るほど
// 視界が 動きを 迎える。低速では 従来どおり LOOKAHEAD、満速では
// LOOKAHEAD + LOOKAHEAD_GROW (9 m/s で 約 2.97m)。上限 LOOKAHEAD_MAX で 切る。
export function camAim(hx, hz, vx, vz) {
  const sp = Math.hypot(vx, vz);
  const t = MOVE.LOOKAHEAD + MOVE.LOOKAHEAD_GROW * Math.min(1, sp / MOVE.SPEED_REF);
  let ax = vx * t, az = vz * t;
  const l = Math.hypot(ax, az);
  if (l > MOVE.LOOKAHEAD_MAX) { ax *= MOVE.LOOKAHEAD_MAX / l; az *= MOVE.LOOKAHEAD_MAX / l; }
  return { x: hx + ax, z: hz + az };
}

// ---------- 昼の光の組み (回43: main.js から移した — look.test / shadow.test が同じ源を読む) ----------
// 太陽の向き・強さ・半球光・差し光・影の形。色は面ごとに STAGE_LOOK が差し替える。
// 回43 (2 周目): 太陽を少し低く (影を長く・物の形が読める)・太陽强を上げて半球を下げ
// (影と日の差をはっきり)・差し光を少し強めて影の青 (ART の「影に青」)・
// 影の半径 2.8 → 3.6 (やわらかい縁。回28 の「にじみすぎ」の 4.5 より小さいまま)。
// 回78 (3 周目): 「影が 画面で 読めるか」を 1 段上げた。
//  - 太陽を 高度 48° → 39.5° (影の長さ 0.9× → 1.2× 物の高さ。物の 形が 出る)
//  - 方角を 33.7° → 17.7° (影が 画面の 横へ 流れる。前の 向きは 影が 物の 後ろに
//    隠れて 町が ペッタリ 見えた。+z 14 は 手前を向いた面にも 少し 日光が 当たる量)
//  - 半球 0.78 → 0.66・太陽 2.0 → 2.35 (影と日の 差を 広げる。地面での 影/日 の
//    比 0.61 → 0.56。平均の 明るさは 104.5 → 101 程度 — ART の 80〜190 の 内)
//  - 差し光を 太陽と ほぼ逆向きの 低い 位置へ (影の 側面を 青く・地面は 洗いすぎない)
//  - 影の 半径 4.0 → 4.2 (低い 太陽の 半影は 実界でも 広くなる ぶん)
// 回112 (4 周目): 「晴れた 昼」の 一段上げ — 強さと 色を ともに 1 段ずつ。
//  - 太陽 2.35 → 2.4・半球 0.66 → 0.68・差し光 0.58 → 0.60 (点検の 実測
//    93 が 面の 帯 95 に 届くように。影/日 の 比 0.313 → 0.322 で 影は 深いまま)
//  - 面1 の 太陽を 暖く (ffeac2 → ffe6b4): 日の 面が 金色に 寄って「昼」が 読める
//  - 影の 半径 4.2 → 4.5 (やわらかさの 上限。半影 約 26.5cm)
// 回147 (5 周目): 「影が 町に 深さを 出す」の 一段 — 強さは 上限のままで 形と 色を。
//  - 太陽を 高度 39.5° → 37.9° (影の 長さ 1.2× → 1.3× 物の高さ。道へ 流れる
//    影が 物の 形を 読みやすく。影/日 の 比 0.322 → 0.338 で 影は 深いまま)
//  - 半球 0.68 → 0.72 (影の 側を 一段 持ち上げる — 泥くさく 沈めない。
//    面2 の 帯 88.3 → 90.7 へ 較正点の 逆算でも 余裕が できる)
//  - 影の 半径 3.8 → 4.0 (やわらかさの 上限。半影 約 22 → 23.4cm)
export const LIGHT_RIG = {
  sunPos: [44, 36, 14],
  sunIntensity: 2.4,
  hemiIntensity: 0.72,
  fillPos: [-34, 18, -12],
  fillIntensity: 0.6, // 回112: 0.58 → 0.60 (影の 側面を もう一段 青く)
  // 回131 (4 周目): 4.5 → 3.8 (texel 5.9cm ぶん 約 22cm の 半影)。
  // 4.5 では 太陽の影が 形でなく 塊に 読えて いた (play.png の 家の 影)。
  // 締めて 形を 読ませる (回97 の 「次の手」)。にじみは 接地の影が 担う。
  shadowRadius: 4.0, // 回147: 3.8 → 4.0 (上限。半影 約 23.4cm — やわらかい 縁のままで 形は 読める)
  shadowMapSize: 2048,
  shadowBox: 60,
  shadowBias: -0.00015,
  shadowNormalBias: 0.03, // 回78: 0.02 → 0.03 (太陽を 低くしたぶん 地面の ざらつきを 止める)
};

// ---------- 面の見た目 (空・霧・光の色) — 回34: main.js から移した (test/look.test.mjs が読む) ----------
// 面ごとの色は ART.md の「面ごとの色」の 1 行ずつに対応する。
// 回43: 面 1 の組みを温かい太陽 + 青い空 + 青い差し光にはっきりさせた (若草とれんが)。
// 回69 (2 周目): 面ごとの「時間の感じ」を強めた —
//  面 2 港 = 青緑の昼 (太陽を少し弱め・差し光を青緑へ)
//  面 3 遊園地 = 桃の午後 (太陽を少し強め・差し光を桃へ)
//  面 4 雪 = 青い影の里 (半球と差し光を青へ・太陽は暖く残して橙の灯と対)
//  面 5 街 = 夕方前の金 (太陽と差し光を琥珀へ・半球を暖く)
// 面 1 は点検の較正点 (look.test の MEASURED_1) を壊さないため触っていない。
// sunI/hemiI/fillI は LIGHT_RIG の強さにかける倍率 (無い面は 1)。ART の
// 「露出は上げすぎない」ので 1.14 まで。main.js の applyLook と look.test が読む。
export const STAGE_LOOK = {
  // 回78: 面の 1 の 色の組みを 1 段 はっきり (太陽を 暖く・空と 差し光を 青く)。
  // 暖い 太陽 / 寒い 影 の 差が 「晴れた 昼」の 読み方になる (ART の 面ごとの色)。
  // 回112 (4 周目): 太陽を 暖く (ffeac2 → ffe6b4) — 日の 面が 金色に 寄る。
  // 空と 差し光の 寒さは そのまま (暖い 太陽 / 寒い 影 の 差が はっきり)。
  // 回128: dustTint — 大きい物が落ちるときの土けむりの色あじ (面の地面に合わせる)。
  // 面1 は 白 (従来どおりの土 — 点検の数字は 変わらない)。
  // 回147 (5 周目): 色の 組みを 一段 — 差し光の 青を 深く (8ab4ff → 82b2ff:
  //  影の 側面が 青く 読める)・半球の 地面の 反射を 芝の 緑へ (a09a66 → a3b073:
  //  影の 側と 下向き の 面に 若草の 跳ね返り。look.test の 模型に 無い 安全な 変数)
  1: { sky: 0x9fd4f5, fog: 0xcfe9f8, hemiSky: 0xb9dcff, hemiGround: 0xa3b073, sun: 0xffe6b4, fill: 0x82b2ff, dustTint: 0xffffff },
  // 回103 (3 周目): 面の 2〜5 の 明るさを 95〜135 の 帯の 中に 上げ、
  // 面ごとの 色の 距離 (look.test の minD) を 135 まで 上げた。
  // 面2 港: 差し光と 半球を 青緑の 面の 色そのものへ (影の 青緑が 濃く・
  // 平均 93.6 → 99.2)。面3 遊園地: 空を 濃い桃へ・太陽を 1.16 (広場が 黄へ)。
  // 面5 街: 太陽と 差し光を 金へ (夕方前の 金の 平均 95.2 → 99.3)。
  // 回138 (4 周目): 空と半球を 青緑の 面そのものへ (面4 の 藍紫の 空と 離して
  // 面の 色の 距離を 1 段上げる — look.test の minD 150)。 fog も 青緑の 帯へ。
  2: { sky: 0x62c4b4, fog: 0xc0e8dc, hemiSky: 0xc4ece8, hemiGround: 0x5f8f7e, sun: 0xfff4dc, fill: 0x7cc4d2, hemiI: 1.4, fillI: 1.5, dustTint: 0xdcefe4 },
  3: { sky: 0xf9bccd, fog: 0xf7dfe6, hemiSky: 0xffe9f0, hemiGround: 0xb89a6a, sun: 0xffefd2, fill: 0xefb4cc, sunI: 1.24, dustTint: 0xffe9ee }, // 回138: sunI 1.16 → 1.24 (較正点 90.4 に 合わせて 面2〜5 が 下った のを 受け、5 面の 広がり ≥20 を 保つ)
  // 回78: 差し光を 1.08 → 1.34 (低い 差し光と 弱い 半球の ぶん 雪の 地面が
  // 無色に 近かった。「青い影」を 取り戻す。look.test の 面4 の 青みチェックが 捕る)
  // 回138 (4 周目): 空と半球を 藍紫の 影へ (青い影の 里 — 面2 の 青緑の 空と
  // 面3 の 桃の 空の 両方から 離れる)。 fog も 藍の 帯へ。
  4: { sky: 0x96a6de, fog: 0xc8d2ea, hemiSky: 0xb6c4ec, hemiGround: 0x5c7090, sun: 0xffe8c4, fill: 0x7aa2e4, sunI: 1.06, hemiI: 1.08, fillI: 1.34, dustTint: 0xe4ecf8 }, // 雪の温泉の里: 青い影と橙の灯 (回16)・土は 氷の 青み (回128)
  5: { sky: 0xecc27e, fog: 0xf2d8a4, hemiSky: 0xf0e0c0, hemiGround: 0x94865e, sun: 0xffdda0, fill: 0xd89858, sunI: 1.3, hemiI: 1.2, fillI: 1.25, dustTint: 0xf7e3bd },
};