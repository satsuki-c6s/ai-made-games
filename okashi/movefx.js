// movefx.js — 落ちる・着く・動くのなめらかさ (RULES 9)。絵だけ。盤の計算も時間は変えない。
// 横の動きと回りを 0.06 秒でつなぎ、着いた時に少しつぶれて戻る (縦 0.88・横 1.08・0.12 秒)。
// 消えた後の落ちにははずみを付ける (距離ごとに少し遅れて出発・みんな同時に着く)。
// 回 38 (A05 2 周目): 落ちにやわらかな加減速 (終端でつれない)・速く落ちる時の縦の
// 伸び・横に動く時の少しの傾きを足した (表が書いていない軸・表示の内の話だけ)。
// 回 49 (A05 3 周目): 回りをつなぎと つぶれの戻りを「少し越して戻る」に (端は不変)・
// 消えた後の落ちのお菓子 1 個ずつに速さからの縦の伸び (波が読める・終端でつれない)。
// 回 60 (A05 4 周目): 回り中に很小的なねじり (回る方へ傾いて・始まりと終わりは 0)。
// 回 71 (A05 5 周目): 三つ — つぶれの底 anchoring (dy: つぶれている間 お菓子のしたは
//   床に付いたまま — 空中で縮むでなく「着いた」が読める)・回り中の相方の傾き
//   (tiltB: 回るお菓子が進む方へ傾く・端は 0)・落ちの伸びの 1 個ずつのばらつき
//   (seed: 黄金比の小数部で決定的 ±10% — はずみの波が均一でなくなる)。
//   端は不変 (sy=1 で dy=0・回り終わりは tiltB=0・终端で sy=1)・上限は其のまま。
// 回 82 (A05 6 周目): 二つ — 横のつなぎを線形から smoothstep へ (fallK と同じ形・
//   始まりと終わりがやわらかい・真ん中は其のままちょうど半分・端は不変)・
//   land() で落ちの縦の伸びを終わりにする (伸びは「落ちている間」だけ —
//   着時のつぶれが取る・つぶれの戻りの後の很小的な pop が無い)。
// 回 93 (A05 7 周目): はずみの「出発時刻」の 1 個ずつのばらつき (STAGGER_VAR・
//   黄金比の別の定数で決定的 ±35% — 5 周目の伸びのばらつきと相関させない)。
//   同じ距離のお菓子も同時に動き出さない (波の階段が hand になる)。
//   端は不変 (種なしは其のまま・みんな同時に着く・上限 STAGGER_MAX の内・
//   距離 0 はすぐ出発)・盤の計算も時間は変えない。
// 回 104 (A05 8 周目): はずみのばらつきが上限で消えなかった — ばらつきを
//   「名目的なはずみ (min(STAGGER_MAX, STAGGER_PER×距離)) の比 (65%〜100%)」
//   として掛ける。前の版は掛してから上限を取る為、距離 4 以上では約 7 割の
//   出発时刻が STAGGER_MAX の 1 斉 (遠い側の波がまた平坦だった)。新しい版は
//   上限でも広がり 0.021 秒 (落ちの 10%)・どんな種でも名目的なはずみを
//   越して遅くならない。端は不変 (距離 0 はすぐ・同時着く・種なしは其のまま)・
//   盤の計算も時間は変えない。
// 回 126 (A05 10 周目): 動いている組の動きが Stamp だった — 回り・着く・すべりが
//   毎回ぴったり同じ越し (ROT_BACK・SQUASH_BACK・ねじり・傾きの定数)。落ちの側は
//   5/7/9 周目にお菓子ごとのばらつきが在ったが、組の側は一度も無かった (↑ を押す
//   度・着く度 再演)。表に無い軸 (回りの越し・ねじり・つぶれの戻りの越し・すべりの
//   傾き) に 出来事ごとの很小的なばらつき (黄金比の列 — 決定的・周期なし・隣り不同)。
//   定数は「名目」(上限でない — 回 104/115 の clamp の敵を 足さない)。
//   端は不変 (0.06 秒・0.12 秒・正確な目標・つぶれの始まり 0.88/1.08 は 其のまま)・
//   盤の計算も時間は変えない。
// 回 115 (A05 9 周目): 落ちの伸びのばらつきが上限で消えていなかった — 回 104の
//   staggerDelay と同じ敵の、伸びの轴の版。前の版は mul を
//   Math.min(FALL_STRETCH_MAX, …) の前に掛ける為、距離 6 以上 (名目 = 上限)
//   では全種のピーク伸びが 1 斉 (遠い側の波の伸びがまた平坦だった — 種 40 個で
//   測って確認)。今は「名目 (min の答え) の伸びの比 (90%〜100%)」として min の
//   後に掛ける — 上限を越さないのは構造で守られる・上限でも広がり在り。
//   端は不変 (fallV の端は 0 → どんな種でも sy=1・種なしは其のまま)・
//   盤の計算も時間は変えない。
// 着く粉は fx.js の landPuff (絵の側・ここは純データのまま)。
// three を読まない為、node でそのまま検査できる。

export const MOVE_TIME = 0.06;    // 横の動き・回りのつなぎ (RULES 9: 0.06 秒でなめらかに)
export const SQUASH_TIME = 0.12;  // 着く時のつぶれが戻る時間 (RULES 9: 0.12 秒)
export const SQUASH_X = 1.08;     // RULES 9: 横 1.08
export const SQUASH_Y = 0.88;     // RULES 9: 縦 0.88
export const STAGGER_PER = 0.015; // 落ちる距離 1 マスごとのはずみ (秒)
export const STAGGER_MAX = 0.06;  // はずみの上限 (秒)
export const STAGGER_VAR = 0.35;  // はずみの出発時刻の 1 個ずつのばらつき (名目的なはずみの比 65%〜100%・8 周目: 上限でも消えない)
export const STRETCH_RATE = 0.003; // 落ちる速さ 1 マス/秒ごとの縦の伸び (表に無い軸)
export const STRETCH_MAX = 0.05;   // 伸びの上限 (92% のお菓子でもマスの内に収まる)
export const TILT_PER = 0.22;      // 横の速さ 1 マス/秒ごとの傾き (度)
export const TILT_MAX = 4.5;       // 傾きの上限 (度)
export const ROT_BACK = 1.2;       // 回りのつなぎの越し (途中で約 5% 越す・表に無い軸)
export const SQUASH_BACK = 1.2;    // つぶれの戻りの越し (途中で約 5% 越す・表に無い軸)
export const FALL_STRETCH_RATE = 0.0015; // 落ちの速さ 1 マス/秒ごとの縦の伸び (表に無い軸)
export const FALL_STRETCH_MAX = 0.06;    // 伸びの上限 (92% のお菓子でもマスの内に収まる)
export const ROT_TILT = 2.2;             // 回り中のねじり (度・表に無い軸・端は 0)
export const ROT_TILT_B = 3.0;           // 回り中の相方の傾き (度・5 周目・軸より少し强い・端は 0)
export const SQUASH_ANCHOR = 0.42;       // つぶれの底 anchoring (マスの比・お菓子のしたの半ばの高さ)
export const FALL_VAR = 0.1;             // 落ちの伸びの 1 個ずつのばらつき (名目 90%〜100%・9 周目: 上限でも消えない)
export const HAND_VAR = 0.3;             // 回り・着く・すべりの 出来事ごとのばらつき比 (0.85〜1.15・10 周目: 名目の比 — clamp しない)

const DEG = Math.PI / 180;

// easeOutBack の形: k=0 で 0・k=1 で 1 (端は不変)、途中で少し越して戻る。
function backOut(k, s) {
  const u = k - 1;
  return 1 + (s + 1) * u * u * u + s * u * u;
}

// 手置きの拍 (10 周目): 出来事ごとの很小的なばらつき。黄金比の列 — 決定的・
// 周期なし・隣り不同 (shop/screens/boxfx/sweets の gr と同じ型)。定数は名目で、
// ばらつきは其のまわりの比 (1 − HAND_VAR/2 〜 1 + HAND_VAR/2) — 定数を上限に
// しない (回 104/115 の敵: clamp が ばらつきを食う)。
function hand(n, off) { return (n * 0.6180339887498949 + off) % 1; }
function handMul(n, off) { return (1 - HAND_VAR / 2) + HAND_VAR * hand(n, off); }

// turn (0 上・1 右・2 下・3 左) → 画面上の角度 (度)。y 下向きカメラの為、上 = -90。
export function turnAngle(turn) { return turn * 90 - 90; }

// 角度の最短の差 (-180 < d <= 180)。
// 回 126 (10 周目) の直し: JS の % は負の数を其のまま残す為、shownA が 540 を
// 越えた後 (右回りを 7 回以上 続けた後) の 8 回目が -270 度 (長い道) だった —
// RULES 3 の「上 → 右 → 下 → 左」に 逆く 270 度 回っていた。to - from を
// 先に 360 に 納めてから +540 する (どの積み上がりでも 最短の道)。
function shortDelta(from, to) { return (((to - from) % 360) + 540) % 360 - 180; }

// はずみの出発時刻 (秒)。距離ごとに STAGGER_PER・上限 STAGGER_MAX (其のまま)。
// seed (7 周目): 1 個ずつの很小的なばらつき (黄金比の別の定数の小数部で決定的 —
//   fallScale の伸びのばらつきと相関させない)。種なしは 1 (其のまま)。
//   距離 0 は 0 × 何でも 0 — 一番近い物はずっとすぐ出発 (端は不変)。
// 8 周目: ばらつきは「名目的なはずみ」の比 (1 − STAGGER_VAR 〜 1) として掛ける。
//   前の版は 掛ってから min で上限を取る為、距離 4 以上 (名目 = 上限) では
//   mul > 1 の物が全部 STAGGER_MAX に 1 斉だった — 上限がばらつきを平坦に戻して
//   いた。比は 1 を越えない為、どんな距離でも上限を越さず・広がりも 1 斉にならない。
function staggerDelay(dist, seed) {
  const base = Math.min(STAGGER_MAX, STAGGER_PER * Math.max(0, dist));
  const mul = seed == null ? 1 : (1 - STAGGER_VAR) + STAGGER_VAR * ((seed * 0.7548776662466927) % 1);
  return base * mul;
}

export function createMoveFx() {
  let shownX = null;        // 見かけの列 ( float)
  let shownA = null;        // 見かけの相方の角度 (度)
  let xFrom = 0, xTo = 0, xT = 0, xGoal = null;
  let aFrom = 0, aTo = 0, aT = 0, turnGoal = null;
  let kickFrom = 0, kickT = -1;   // ずらして回った時の縦の残り (<0 は無し)
  let squashT = -1;               // つぶれ (<0 は無し)
  let stretch = 1, tilt = 0;      // 落ちている間の縦の伸び・横に動く間の傾き
  let rotDir = 0, rotTilt = 0;    // 回り中のねじり (4 周目・回る方の符号と今の角度)
  let tiltB = 0;                  // 回り中の相方の傾き (5 周目・回るお菓子が進む方へ)
  // 10 周目: 出来事の数 (組を跨いで続く — 2 組目の 1 回目の回りが 1 組目と違う拍)。
  // reset で 零る。その event の 名目の比 (round 126)。
  let rotN = 0, landN = 0, slideN = 0;
  let rotBack = ROT_BACK, rotTwist = ROT_TILT, rotTiltB = ROT_TILT_B, squashBack = SQUASH_BACK;
  // A10 9 周目 (軽さ): visual() と fallScale() の答えは 1 つの object を使い回す。
  // 前は毎フレーム新しい object (落ちの間、お菓子 1 個ずつ最大 ~24 個/コマ) を
  // 作っていた。読み手は field をすぐ読む (検査も其のまま) 為、絵は其のまま。
  const VOUT = { x: 0, angle: 0, kick: 0, sx: 1, sy: 1, dy: 0, tilt: 0, tiltB: 0 };
  const SOUT = { sx: 1, sy: 1 };

  function newPair(x, turn) {
    shownX = x; shownA = turnAngle(turn);
    xFrom = x; xTo = x; xT = 0; xGoal = x;
    aFrom = shownA; aTo = shownA; aT = 0; turnGoal = turn;
    kickT = -1; squashT = -1;
    stretch = 1; tilt = 0;
    rotDir = 0; rotTilt = 0; tiltB = 0;
  }

  // 毎フレーム: 今の目標 (列・turn) へ 0.06 秒でつなぐ。目標が変わった時だけ つなぎ直す。
  // fallFs = 今の落ちる速さ (マス/秒・落ちていない間 0)。伸びの目標にだけ使う。
  function update(dt, x, turn, fallFs = 0) {
    if (shownX === null) newPair(x, turn);
    if (x !== xGoal) { xFrom = shownX; xTo = x; xT = 0; xGoal = x; slideN++; } // 10 周目: すべりの拍を 作り直す
    if (xT >= 0 && xT < MOVE_TIME) {
      xT += dt;
      const k = Math.min(1, xT / MOVE_TIME);
      if (k >= 1 - 1e-9) { shownX = xTo; xT = -1; } // 浮動小数の残りでも正确に着く
      else shownX = xFrom + (xTo - xFrom) * (k * k * (3 - 2 * k)); // smoothstep (回 82: fallK と同じ形 — 始まりと終わりがやわらかい)
    }
    if (turn !== turnGoal) {
      const at = turnAngle(turn);
      const d = shortDelta(shownA, at);
      aFrom = shownA; aTo = shownA + d; aT = 0; turnGoal = turn;
      rotDir = Math.sign(d); // ねじりの方向 (4 周目)
      // 10 周目: この回りの 手置きの拍 (越し・ねじり・相方の傾き) を 作り直す。
      rotN++;
      rotBack = ROT_BACK * handMul(rotN, 0.11);
      rotTwist = ROT_TILT * handMul(rotN, 0.37);
      rotTiltB = ROT_TILT_B * handMul(rotN, 0.53);
    }
    if (aT >= 0 && aT < MOVE_TIME) {
      aT += dt;
      const k = Math.min(1, aT / MOVE_TIME);
      if (k >= 1 - 1e-9) { shownA = aTo; aT = -1; rotTilt = 0; }
      else {
        shownA = aFrom + (aTo - aFrom) * backOut(k, rotBack); // 少し越して定まる (3 周目・10 周目: 越しは 回りごとの拍)
        // 回り中の很小的なねじり: 回る方へ傾いて、始まりと終わりは 0 (端は不変)。
        rotTilt = rotTwist * rotDir * Math.sin(Math.PI * k);
        // 回り中の相方の傾き (5 周目): 回るお菓子が進む方へ傾く (端は不変)。
        tiltB = rotTiltB * rotDir * Math.sin(Math.PI * k);
      }
    } else { rotTilt = 0; tiltB = 0; }
    if (kickT >= 0) {
      kickT += dt;
      const k = Math.min(1, kickT / MOVE_TIME);
      if (k >= 1) { kickT = -1; }
    }
    if (squashT >= 0) {
      squashT += dt;
      if (squashT >= SQUASH_TIME) squashT = -1;
    }
    // 傾き: 横にすべっている間だけ進んだ方へ少し傾く (着いたら 0 へどる)。
    const sliding = xT >= 0 && xT < MOVE_TIME;
    // 10 周目: 傾きの目標は すべりごとの拍 (TILT_MAX の clamp は 其のまま — 名目の比)。
    const tGoal = sliding ? Math.max(-TILT_MAX, Math.min(TILT_MAX, (xTo - xFrom) / MOVE_TIME * TILT_PER * handMul(slideN, 0.29))) : 0;
    tilt += (tGoal - tilt) * Math.min(1, dt * 18);
    if (Math.abs(tilt - tGoal) < 0.01) tilt = tGoal;
    // 伸び: 速く落ちるほど縦に少し伸びる (止まれば元にもどる)。つぶれより常に後ろに。
    const sGoal = 1 + Math.min(STRETCH_MAX, Math.max(0, fallFs) * STRETCH_RATE);
    stretch += (sGoal - stretch) * Math.min(1, dt * 12);
    if (Math.abs(stretch - sGoal) < 0.001) stretch = sGoal;
  }

  // ずらして回った時: 縦の表示を古い位置から 0.06 秒でもどす (dy = 古い段 - 新しい段)。
  function kick(dy) { kickFrom = dy; kickT = 0; }

  // 着いた瞬間: つぶれを始める (RULES 9: 縦 0.88・横 1.08・0.12 秒で戻る)。
  // 落ちの縦の伸びもここで終わりにする (回 82: 伸びは「落ちている間」だけ —
  // つぶれが取る。つぶれが 1にもどった後の很小的な pop が無い)。
  function land() { squashT = 0; stretch = 1; landN++; squashBack = SQUASH_BACK * handMul(landN, 0.71); } // 10 周目: 戻りの越しは 着くごとの拍 (始まり 0.88/1.08・0.12 秒 は 其のまま)

  // 見かけの位置・形。
  function visual() {
    let kick = 0;
    if (kickT >= 0) {
      const k = Math.min(1, kickT / MOVE_TIME);
      kick = kickFrom * (1 - k * k * (3 - 2 * k)); // やわらかにもどす (終端でつれない)
    }
    let sx = 1, sy = stretch;
    if (squashT >= 0) {
      const k = Math.min(1, squashT / SQUASH_TIME);
      const e = backOut(k, squashBack); // 戻りは速く・途中で少し越して戻る (3 周目・端は不変・10 周目: 越しは 着くごとの拍)
      sx = SQUASH_X + (1 - SQUASH_X) * e;
      sy = SQUASH_Y + (1 - SQUASH_Y) * e;
    } else {
      sx = 1 - (stretch - 1) * 0.6; // 縦に伸びた時、横は少し細く (量を保つ絵)
    }
    // つぶれの底 anchoring (5 周目): つぶれ (sy<1) の間、お菓子のしたは床に付いた
    // まま (マスの比)。sy=1 で dy=0 — 越しの時もつれなく 0 にもどる。伸びは其のまま。
    const dy = sy < 1 ? (1 - sy) * SQUASH_ANCHOR : 0;
    VOUT.x = shownX; VOUT.angle = shownA; VOUT.kick = kick; VOUT.sx = sx; VOUT.sy = sy;
    VOUT.dy = dy; VOUT.tilt = tilt + rotTilt; VOUT.tiltB = tiltB;
    return VOUT; // ねじりは傾きに足す (4 周目)・A10 9 周目: object の使い回し
  }

  // 消えた後の落ちのはずみ (dist = 落ちたマス数・span = 落ちる秒数・seed は種)。
  // 近い物から先に動き出し、みんな同時に着く (span は其のまま — 時間は変えない)。
  // seed (7 周目): 出発時刻の 1 個ずつのばらつき (同じ距離でも同時に始まらない)。
  function fallK(t, dist, span, seed) {
    const delay = staggerDelay(dist, seed);
    const s = Math.max(0.001, span - delay);
    const k = Math.max(0, Math.min(1, (t - delay) / s));
    return k * k * (3 - 2 * k); // やわらか加速・やわらか減速 (端でつれない・同時着くは不変)
  }

  // 落ちの今の速さ (マス/秒・動いていない間 0)。fallK の解析導関数 (种は其のまま)。
  function fallV(t, dist, span, seed) {
    const d = Math.max(0, dist);
    const delay = staggerDelay(d, seed);
    const s = Math.max(0.001, span - delay);
    const u = (t - delay) / s;
    if (u <= 0 || u >= 1) return 0;
    return d * 6 * u * (1 - u) / s;
  }

  // 落ちているお菓子 1 個ずつの縦の伸び (3 周目): 動いている間だけ・遠いほど
  // 速く伸びる (はずみの波が読める)。終端で速さが 0 の為、1 へもどってつれない。
  // seed (5 周目): 伸び量の 1 個ずつのばらつき (黄金比の小数部で決定的 ±FALL_VAR)。
  // はずみの波が均一でなくなる。上限 FALL_STRETCH_MAX は其のまま (ばらつきの後にはさんで)
  // — 92% のお菓子でもマスの内に収まる。seed が無い時は前の版と同じ (後ろ方互換)。
  function fallScale(t, dist, span, seed) {
    // 9 周目 (回 115): ばらつきは「名目 (min の答え) の伸びの比 (90%〜100%)」
    //   として min の後に掛ける。前の版は掛ってから min を取る為、距離 6 以上
    //   (名目 = 上限) では全種のピーク伸びが 1 斉だった (回 104 の staggerDelayと
    //   同じ敵 —  clamp がそのあとに掛かったばらつきを食う)。比は 1 を越えない
    //   為、どんな距離でも上限を越さず (構造で守られる)・上限でも広がり在り。
    const mul = seed == null ? 1 : (1 - FALL_VAR) + FALL_VAR * ((seed * 0.6180339887498949) % 1);
    // 7 周目: 伸びは「そのお菓子のはずみ (种付きの遅れ)」の速さから — 動きと伸びが
    // ずれない (种なしは其のまま — 後ろ方互換)。
    const base = Math.min(FALL_STRETCH_MAX, fallV(t, dist, span, seed) * FALL_STRETCH_RATE);
    const sy = 1 + base * mul;
    SOUT.sy = sy; SOUT.sx = 1 - (sy - 1) * 0.6; // 縦が伸びた時、横は少し細く (量を保つ絵)
    return SOUT; // A10 9 周目: object の使い回し (毎コマの object 作りを止める)
  }

  function reset() {
    newPair(0, 0); shownX = null; shownA = null;
    rotN = 0; landN = 0; slideN = 0; // 10 周目: 出来事の数は 零る (次の遊びは また 1 目から)
    rotBack = ROT_BACK; rotTwist = ROT_TILT; rotTiltB = ROT_TILT_B; squashBack = SQUASH_BACK;
  }

  return { newPair, update, kick, land, visual, fallK, fallV, fallScale, reset,
    get shownX() { return shownX; }, get shownA() { return shownA; } };
}