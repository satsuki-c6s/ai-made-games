// sim.js - まめあかりと五つの蔵 の粒計算。純粋な JavaScript (ES module)。
// three.js / DOM / 時計 / Math.random は使わない。node でそのまま動く。
// 単位: 部屋の高さ 10。x 右 +、y 上 +。1 刻み = 1/60 秒。

export const DT = 1 / 60;
export const GRAVITY = -14;
export const SETTLE_STILL_TICKS = 30;   // この刻み数の間、全部の粒が很小なら settled
export const SETTLE_TIMEOUT = 480;      // 最後に動かしてからこの刻み数で settled
export const STILL_SPEED = 0.06;        // "ほぼ止まった" の目安
export const MAX_TICKS = 60 * 60 * 8;   // 1 回の計算の上限 (8 分)
export const REST_THRESHOLD = 0.4;      // この速さ以下の衝突では反発 0 (微小バウンス防止)
export const SLEEP_DISP = 0.02;         // 1 刻みの移動量がこれ未満かつ接触中なら睡眠カウント
export const SLEEP_TICKS = 25;          // この刻み数接触＆ほぼ動かないで眠る (床や山で震えるのを止める)
// I23: ピンを抜いた瞬間の「少しためてから落ちる」(ART: 流れ)。
// 抜いた後、遅い粒 (速さ < HOLD_SPEED) はその場で少しためる (重力も移動もしない)。
// すでに流れている速い粒はそのまま落ちる。
// I23 2周目: ためを 1 本のかたまりでなく **抜いたピンからの距離で稍稍づらす**
// (holdLeft = HOLD_TICKS + min(HOLD_STAGGER, floor(距離×1.2)))。
// 近い粒から先に落ちるので、流れがピンから波のように広がる。
// 0.17〜0.23 秒 = 「しめる → ぱたっと落ちる」の一拍 (1 周目より少し長め)。
export const HOLD_TICKS = 10;
export const HOLD_STAGGER = 4;   // 距離で増える「ため」の上限 (刻み)
export const HOLD_SPEED = 0.9;
// 敵の歩行の速さ (世界単位/秒)。着地した敵だけが向かう。
// ※ SLEEP_DISP (0.02/刻み) より速くする: 1 刻みの移動量がこれ未満だと
//   歩いている敵が「ほぼ動かない」と判定されて眠って止まる (面 9〜12 で
//   fail の順番が stuck になる — 2026-12-16 の点検で判明)。1.5/60 = 0.025。
export const ENEMY_WALK = 1.5;
export const ENEMY_FALL_V = 1.5;        // この速さより速く落ちたら「落下中」。触って着地する
// ※ 速さではなく「移動量」で眠りを判定する。山は重力で毎刻み速度がつき
//   微小に震え続ける (limit cycle) が、位置はほぼ動かない。速さで判定すると
//   永遠に眠れず settled にならない (2026-12-16 の点検で判明)。

// 粒の種類ごとの性質: r=半径, e=反発, fr=動摩擦係数, sf=静止摩擦係数 ( angle of repose = atan(sf) ), vmax=1刻みの最大移動量
export const TYPES = {
  // I23 2周目: 水は床でさらっと速く広がる (ART: 水はさらっと速く)。
  // 動摩擦 0.020 → 0.015 (溜まりが wider に、少し速く延びる)。
  water: { r: 0.16, e: 0.02, fr: 0.015, sf: 0.050, vmax: 0.14 },
  lava:  { r: 0.18, e: 0.00, fr: 0.080, sf: 0.160, vmax: 0.10 },
  gold:  { r: 0.19, e: 0.10, fr: 0.120, sf: 0.300, vmax: 0.15 },
  rock:  { r: 0.24, e: 0.05, fr: 0.250, sf: 0.420, vmax: 0.16 },
  enemy: { r: 0.22, e: 0.08, fr: 0.200, sf: 0.350, vmax: 0.13 },
  stone: { r: 0.20, e: 0.00, fr: 1.000, sf: 1.000, vmax: 0.00 },
};

// 種つき乱数 (mulberry32)。sim はこれだけを使う。
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 線分 (壁・ピン) の衝突用: 最近点へ押し戻す
function collideSegment(p, s, out) {
  const dx = s.x2 - s.x1, dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = 0;
  if (len2 > 0) {
    t = ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
    if (t < 0) t = 0; else if (t > 1) t = 1;
  }
  const cx = s.x1 + dx * t, cy = s.y1 + dy * t;
  let nx = p.x - cx, ny = p.y - cy;
  const rr = p.r + s.t / 2;
  const d2 = nx * nx + ny * ny;
  if (d2 >= rr * rr) return false;
  let d = Math.sqrt(d2);
  if (d < 1e-9) { nx = 0; ny = 1; d = 1e-9; } else { nx /= d; ny /= d; }
  const push = rr - d;
  p.x += nx * push; p.y += ny * push;
  const vn = p.vx * nx + p.vy * ny;
  if (vn < 0) {
    const e = Math.abs(vn) > REST_THRESHOLD ? out.e : 0; // 低速衝突では反発しない
    const jn = -(1 + e) * vn; // 法線インパルス (反発含む)
    p.vx += jn * nx;
    p.vy += jn * ny;
    // クーロン摩擦。静止摩擦は「その刻みの押し付けインパルス」頭打ちで、坂上の微小滑り (クリープ) を止める。
    const tx = -ny, ty = nx;
    const vt = p.vx * tx + p.vy * ty;
    const jnFric = -vn; // 反発を含まない押し付けインパルス
    const maxS = out.sf * jnFric;
    const maxK = out.fr * jnFric;
    if (Math.abs(vt) <= maxS) {
      p.vx -= vt * tx;
      p.vy -= vt * ty;
    } else if (vt !== 0) {
      const jt = Math.min(Math.abs(vt), maxK);
      const sgn = vt > 0 ? 1 : -1;
      p.vx -= jt * sgn * tx;
      p.vy -= jt * sgn * ty;
    }
  }
  return true;
}

export function createState(stageDef, seed = 1) {
  const st = {
    stageId: stageDef.id,
    seed,
    rng: makeRng(seed),
    tick: 0,
    particles: stageDef.particles.map((q, i) => {
      const tp = TYPES[q.type];
      return {
        id: i, type: q.type,
        x: q.x, y: q.y, vx: 0, vy: 0,
        px: q.x, py: q.y, // 前の刻みの位置 (睡眠判定用)
        r: tp.r, active: true,
        sleep: 0, sleeping: false, inContact: false,
        // 敵の歩行用 (I10): 「落ちた床を歩く」。棚などで保持されている敵は
        // 落下しないので landed にならず、他のピンを抜かれても歩かない。
        falling: false, landed: false,
        holdLeft: 0,   // I23 2周目: この粒の「ため」の残り刻み数 (pullPin でsetting)
      };
    }),
    walls: stageDef.walls.map(w => ({ ...w })),
    pins: stageDef.pins.map(p => ({ ...p, pulled: false })),
    hero: { ...stageDef.hero },
    needGold: stageDef.needGold || 8,
    goldAtHero: 0,
    meltedGold: 0,
    result: null,   // 'win' | 'lose'
    reason: null,   // 'gold' | 'lava-hero' | 'lava-gold' | 'rock-hero' | 'enemy-hero' | 'stuck'
    // preSettled な面は始めから settled (全部の粒がピンや壁で保持され、何も動いていない)。
    // 画面は最初のピンが抜かれるまで刻まず、simulate も 0 刻みでピンを抜くので、
    // 画面の遊びと simulate の軌道 (hash) がまったく同じになる。
    settled: !!stageDef.preSettled,
    stillTicks: 0,
    lastMotionTick: 0,
    pinsPulled: 0,
    holdTicks: 0,   // I23: ピンを抜いたあとの「ため」の残り刻み数
  };
  return st;
}

export function pullPin(st, pinId) {
  const pin = st.pins.find(p => p.id === pinId);
  if (!pin || pin.pulled) return false;
  pin.pulled = true;
  st.pinsPulled++;
  // 抜かれたら再び動く (settled をやり直し、全部の粒を起こす)
  st.settled = false;
  st.stillTicks = 0;
  st.lastMotionTick = st.tick;
  // I23: 少しためてから落ちる (ART: 流れ)。2 周目: ピンからの距離で稍稍づらす
  // (近い粒から先に落ちる = 流れがピンから波のように広がる)。
  st.holdTicks = HOLD_TICKS;
  const hpx = (pin.x1 + pin.x2) * 0.5, hpy = (pin.y1 + pin.y2) * 0.5;
  for (const p of st.particles) {
    p.sleeping = false; p.sleep = 0;
    const d = Math.hypot(p.x - hpx, p.y - hpy);
    p.holdLeft = HOLD_TICKS + Math.min(HOLD_STAGGER, Math.floor(d * 1.2));
  }
  return true;
}

function activeParticles(st, buf) {
  // I16: 配列を使い回す (buf)。毎刻み new 配列すると GC の圧になり、
  // ブラウザでかき鳴りの原因になる。中身の並び (粒の id 順) は変わらない。
  buf.length = 0;
  for (const p of st.particles) if (p.active) buf.push(p);
  return buf;
}

// I16: 刻みごとの使い回し用バッファ (中身は毎回つくり直す。順は一定)。
const _actBuf = [];       // stepTick 用 (particleCollisions も同じ配列を使う)
const _segsBuf = [];      // 壁とピンの線分 (_segMX 等と同じ順)
// I16 2周目: 線分の broad-phase 用 (中点と半径)。segs と同じ順で並ぶ。
// (grow するので let)
let _segMX = new Float64Array(0);
let _segMY = new Float64Array(0);
let _segHR = new Float64Array(0); // halfLen + t/2 (粒の半径を足す前の半径)
const _toStoneBuf = [];   // 石になった粒
// I16 2周目: counting-sort の格子 (typed array)。Map + セル配列の池の代わり。
// 挿入順 (粒 id 順) と走査順 (ix/iy 昇順) は Map 版とそのままなので、
// 計算の結果はビット単位で同じ。セルは 1 枚の平らな配列に数える。
let _gCount = new Int32Array(0);   // セルごとの粒の数
let _gStart = new Int32Array(0);   // セルごとの開始オフセット (end = start + count)
let _gCur = new Int32Array(0);     // 配置用の進行カーソル (一時)
let _gItems = new Int32Array(0);   // 粒の添字 (act の順 = 粒 id 順・stable)
let _gCX = new Int32Array(0);      // 粒ごとのセル x (格子づくり用)
let _gCY = new Int32Array(0);      // 粒ごとのセル y (格子づくり用)

// 回 55: gridEnsure を 2 つに分けた (_gCX/_gCY の書き込み前に確保するため)。
// 前は 1 つで、セル座標の書き込みより後に呼んでいた → プロセス内で最初の
// 呼び出し (または _gItems が増える呼び出し) では _gCX/_gCY が空の typed array
// で、書き込みが静かに捨てられて全部の粒が 1 セルに数えられた
// (その刻みの粒同士の衝突が抜ける → 同じ順番でも 1 回目が違う hash になる。
// 点検の「面 12: 同じ順番なのに 2 回の結果が違う」の正体)。
function gridEnsureCells(cells) {
  if (_gCount.length < cells) {
    const c = Math.max(cells, _gCount.length * 2);
    _gCount = new Int32Array(c); _gStart = new Int32Array(c); _gCur = new Int32Array(c);
  }
}
function gridEnsureItems(n) {
  if (_gItems.length < n) {
    const c = Math.max(n, _gItems.length * 2);
    _gItems = new Int32Array(c); _gCX = new Int32Array(c); _gCY = new Int32Array(c);
  }
}

function segsEnsure(m) {
  if (_segMX.length < m) {
    const c = Math.max(m, _segMX.length * 2);
    _segMX = new Float64Array(c); _segMY = new Float64Array(c); _segHR = new Float64Array(c);
  }
}

// 粒と粒の重なり (格子を使う)。I16 2周目: counting-sort の格子 (typed array)。
// 挿入と走査の順は Map 版のまま (粒 id 順・セルの ix/iy 順) なので、計算結果は
// ビット単位で同じ。act は stepTick と同じ配列 (間で減らない: 消えるのは
// この関数の中で、そのあとのループは全部 active チェック付き)。
function particleCollisions(st, act) {
  const n = act.length;
  const toStone = _toStoneBuf;
  toStone.length = 0;
  if (n === 0) return;
  const cell = 0.5;
  // 回 55: _gCX/_gCY の容量を先に確保する (書き込みが捨てられないように)。
  gridEnsureItems(n);
  // 1) セル座標と範囲 (Map 版では範囲外は「セル無し = 空」なので、
  //    範囲検査は同じ結果になる)
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < n; i++) {
    const p = act[i];
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    _gCX[i] = cx; _gCY[i] = cy;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
  }
  const W = maxX - minX + 1, H = maxY - minY + 1;
  const cells = W * H;
  gridEnsureCells(cells);
  _gCount.fill(0, 0, cells);
  // 2) 数える
  for (let i = 0; i < n; i++) {
    _gCount[(_gCX[i] - minX) * H + (_gCY[i] - minY)]++;
  }
  // 3) 接頭辞和 -> 開始オフセット
  let sum = 0;
  for (let c = 0; c < cells; c++) {
    _gStart[c] = sum;
    _gCur[c] = sum;
    sum += _gCount[c];
  }
  // 4) 配置 (act の順 = 粒 id 順・stable なのでセルの中も Map 版と同じ順)
  for (let i = 0; i < n; i++) {
    _gItems[_gCur[(_gCX[i] - minX) * H + (_gCY[i] - minY)]++] = i;
  }
  // 5) 3x3 の隣接セルで押し戻す (走査順は Map 版とそのまま)
  for (let i = 0; i < n; i++) {
    const p = act[i];
    // cx・cy は「今の位置」から (Map 版も各粒の番に今の位置で引いていた)
    const cx = Math.floor(p.x / cell), cy = Math.floor(p.y / cell);
    const pSf = TYPES[p.type].sf; // 2周目: 粒ごとに 1 回だけ引く (前はペアごと)
    for (let ix = cx - 1; ix <= cx + 1; ix++) {
      const gx = ix - minX;
      if (gx < 0 || gx >= W) continue;
      for (let iy = cy - 1; iy <= cy + 1; iy++) {
        const gy = iy - minY;
        if (gy < 0 || gy >= H) continue;
        const c = gx * H + gy;
        const end = _gStart[c] + _gCount[c];
        for (let k = _gStart[c]; k < end; k++) {
          const q = act[_gItems[k]];
          if (q.id <= p.id || !q.active || !p.active) continue;
          let dx = q.x - p.x, dy = q.y - p.y;
          const rr = p.r + q.r;
          const d2 = dx * dx + dy * dy;
          if (d2 >= rr * rr || d2 < 1e-12) continue;
          const d = Math.sqrt(d2);
          dx /= d; dy /= d;
          p.inContact = true; q.inContact = true;
          // 動いている粒が眠っている粒を起こす。判定は「速さ」ではなく「1 刻みの移動量」。
          // (速さだと、重力で毎刻み v がついて位置はほぼ動かない limit cycle の粒が
          //  眠っている粒を起こし続けて山が永久に沸騰し、settled にならない — 2026-12-16 点検で判明)
          const pMoved = (p.x - p.px) * (p.x - p.px) + (p.y - p.py) * (p.y - p.py);
          const qMoved = (q.x - q.px) * (q.x - q.px) + (q.y - q.py) * (q.y - q.py);
          if (p.sleeping && !q.sleeping && qMoved > SLEEP_DISP * SLEEP_DISP) { p.sleeping = false; p.sleep = 0; }
          else if (q.sleeping && !p.sleeping && pMoved > SLEEP_DISP * SLEEP_DISP) { q.sleeping = false; q.sleep = 0; }
          const push = rr - d;
          // 眠っている粒と石は「動かない障害物」として扱う
          const pFix = p.type === 'stone' || p.sleeping;
          const qFix = q.type === 'stone' || q.sleeping;
          if (pFix && qFix) continue;
          if (pFix) { q.x += dx * push; q.y += dy * push; }
          else if (qFix) { p.x -= dx * push; p.y -= dy * push; }
          else {
            p.x -= dx * push * 0.5; p.y -= dy * push * 0.5;
            q.x += dx * push * 0.5; q.y += dy * push * 0.5;
          }
          // 接近速度を弱める (動いている粒だけに適用)
          const rvx = q.vx - p.vx, rvy = q.vy - p.vy;
          const vn = rvx * dx + rvy * dy;
          const normalImpulse = Math.abs(vn) * 0.5;
          if (vn < 0) {
            // 接近速度を完全に 0 にする (等質量)。積み重ねが震えて settled にならないのを防ぐ。
            const damp = 1.0;
            if (!pFix) { p.vx += dx * vn * damp; p.vy += dy * vn * damp; }
            if (!qFix) { q.vx -= dx * vn * damp; q.vy -= dy * vn * damp; }
          }
          // 粒同士の接線摩擦 (山が滑り続けて震えるのを止める)。mu は両方の sf の平均。
          const tx = -dy, ty = dx;
          const vt = rvx * tx + rvy * ty;
          if (vt !== 0) {
            // 2周目: ペアごとのクロージャ (pair) を消して直接の比較に。
            // 値はクロージャ版とビット単位で同じ。
            const mu = Math.min(0.5, (pSf + TYPES[q.type].sf) * 0.5);
            const maxF = mu * (normalImpulse + 0.0005);
            const J = (vt > 0 ? 1 : -1) * Math.min(Math.abs(vt) * 0.5, maxF);
            if (!pFix) { p.vx += tx * J; p.vy += ty * J; }
            if (!qFix) { q.vx -= tx * J; q.vy -= ty * J; }
          }
          // 種類同士の決まり (2周目: pair クロージャなしの同じ条件)
          const a = p.type, b = q.type;
          if ((a === 'water' && b === 'lava') || (a === 'lava' && b === 'water')) toStone.push(p, q);
          else if ((a === 'lava' && b === 'gold') || (a === 'gold' && b === 'lava')) {
            // 溶岩に触れた宝は溶けて消える
            if (a === 'gold') { p.active = false; st.meltedGold++; }
            else { q.active = false; st.meltedGold++; }
          } else if ((a === 'enemy' && (b === 'lava' || b === 'rock')) ||
                     (b === 'enemy' && (a === 'lava' || a === 'rock'))) {
            if (a === 'enemy') p.active = false; else q.active = false;
          }
        }
      }
    }
  }
  // I23: 石化は「壁・ピンとの衝突の後」に適用する (stepTick 参照)。
  // 前はここで即座に type を変えていたが、石は後のセグメント衝突を
  // スキップするので、粒同士の押し戻しで壁とめり込んだ位置のまま固まることが
  // あった (面 16 の幅 0.2 の狭間ではさまる — I23 の hold で露呈)。
  // 壁で押し戻された後の位置で石にすれば、めり込みは半径差 (0.04) 以内。
}

function heroCollisions(st) {
  const h = st.hero;
  for (const p of st.particles) {
    if (!p.active) continue;
    const dx = p.x - h.x, dy = p.y - h.y;
    const rr = h.r + p.r;
    if (dx * dx + dy * dy >= rr * rr) continue;
    if (p.type === 'gold') {
      p.active = false;
      st.goldAtHero++;
    } else if (p.type === 'lava') {
      st.result = 'lose'; st.reason = 'lava-hero';
    } else if (p.type === 'rock') {
      st.result = 'lose'; st.reason = 'rock-hero';
    } else if (p.type === 'enemy') {
      p.active = false;
      st.result = 'lose'; st.reason = 'enemy-hero';
    }
    // water / stone は害がない
  }
}

function checkEnd(st) {
  if (st.result) return;
  if (st.goldAtHero >= st.needGold) {
    st.result = 'win'; st.reason = 'gold';
    return;
  }
  if (st.settled) {
    let goldCount = 0;
    for (const p of st.particles) if (p.active && p.type === 'gold') goldCount++;
    const allPulled = st.pinsPulled >= st.pins.length;
    if (st.goldAtHero + goldCount < st.needGold) {
      // 宝が足りなくなった
      if (st.meltedGold > 0) { st.result = 'lose'; st.reason = 'lava-gold'; }
      else if (allPulled) { st.result = 'lose'; st.reason = 'stuck'; }
    } else if (allPulled && st.goldAtHero < st.needGold) {
      // 全部抜いて、宝は残っているがもう届けられない (動かない)
      st.result = 'lose'; st.reason = 'stuck';
    }
  }
}

function updateSettled(st) {
  let maxSpeed = 0;
  for (const p of st.particles) {
    if (!p.active || p.type === 'stone') continue;
    const s = p.vx * p.vx + p.vy * p.vy;
    if (s > maxSpeed) maxSpeed = s;
  }
  maxSpeed = Math.sqrt(maxSpeed);
  if (maxSpeed > STILL_SPEED) {
    st.stillTicks = 0;
    st.lastMotionTick = st.tick;
  } else {
    st.stillTicks++;
  }
  if (st.stillTicks >= SETTLE_STILL_TICKS || st.tick - st.lastMotionTick >= SETTLE_TIMEOUT) {
    st.settled = true;
  }
}

// 1 刻み進める。settled か結果が出ていたら何もしない。
export function stepTick(st) {
  if (st.result || st.settled) return st;
  st.tick++;
  // I23: ピンを抜いたあとの「ため」の目印 (粒ごとの holdLeft が実体)。
  if (st.holdTicks > 0) st.holdTicks--;
  const act = activeParticles(st, _actBuf);
  for (const p of act) {
    p.inContact = false;
    p.px = p.x; p.py = p.y;
    if (p.type === 'stone') { p.vx = 0; p.vy = 0; continue; }
    if (p.sleeping) continue; // 眠っている粒は動かない (障害物として振る舞う)
    // I23 2周目: 粒ごとの「ため」。遅い粒 (速さ < HOLD_SPEED) はその場で待つ
    // (重力も移動もしない)。すでに流れている粒 (速い) はそのまま落ちるので、
    // 流れは途切れない。holdLeft はピンから遠い粒ほど長い (波のように広がる)。
    if (p.holdLeft > 0) {
      p.holdLeft--;
      const sp2 = p.vx * p.vx + p.vy * p.vy;
      if (sp2 < HOLD_SPEED * HOLD_SPEED) continue;
    }
    const tp = TYPES[p.type];
    p.vy += GRAVITY * DT;
    // 1 刻みの移動量を半径より短くする (すり抜け防止)
    const speed = Math.sqrt(p.vx * p.vx + p.vy * p.vy);
    const maxStep = tp.vmax;
    if (speed * DT > maxStep) {
      const k = maxStep / (speed * DT);
      p.vx *= k; p.vy *= k;
    }
    p.x += p.vx * DT;
    p.y += p.vy * DT;
  }
  // 粒と粒 → その後で壁とピン (2 イテレーション)。
  // 壁を最後にすると、粒同士の押し戻しで壁の中に潜り込むのを止められる (すり抜け防止)。
  particleCollisions(st, act);
  const segs = _segsBuf;
  segs.length = 0;
  // I16 2周目: 線分の broad-phase 用 (中点と半径) を一緒に作る。
  // segs と同じ順 (壁 → ピン) なので衝突の検査順は不変。
  let ns = 0;
  segsEnsure(st.walls.length + st.pins.length);
  for (const w of st.walls) {
    segs.push(w);
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    _segMX[ns] = (w.x1 + w.x2) * 0.5;
    _segMY[ns] = (w.y1 + w.y2) * 0.5;
    _segHR[ns] = Math.sqrt(dx * dx + dy * dy) * 0.5 + w.t * 0.5;
    ns++;
  }
  for (const pin of st.pins) {
    if (pin.pulled) continue;
    segs.push(pin);
    const dx = pin.x2 - pin.x1, dy = pin.y2 - pin.y1;
    _segMX[ns] = (pin.x1 + pin.x2) * 0.5;
    _segMY[ns] = (pin.y1 + pin.y2) * 0.5;
    _segHR[ns] = Math.sqrt(dx * dx + dy * dy) * 0.5 + pin.t * 0.5;
    ns++;
  }
  for (let iter = 0; iter < 2; iter++) {
    for (let i = 0; i < act.length; i++) {
      const p = act[i];
      if (!p.active || p.type === 'stone') continue;
      const tp = TYPES[p.type]; // 2周目: 粒ごとに 1 回だけ引く (前は線分ごと)
      const pr = p.r;
      for (let j = 0; j < ns; j++) {
        // broad-phase: 線分は中点から halfLen の球 contains なので、
        // 中点までの距離が halfLen + t/2 + 粒の半径より遠ければ触れない
        // (確実に触れないものだけ skips = 検査順と結果は不変)。
        const ddx = p.x - _segMX[j], ddy = p.y - _segMY[j];
        const rad = _segHR[j] + pr;
        if (ddx * ddx + ddy * ddy > rad * rad) continue;
        if (collideSegment(p, segs[j], tp)) p.inContact = true;
      }
    }
  }
  // I23: 石化をここで適用する (particleCollisions が集めた toStone)。
  // 壁・ピンとの衝突の後なので、石は壁で押し戻された位置で生まれる。
  // 石は vmax=0 で動かないので、この刻みの位置がそのまま固まる。
  for (const s of _toStoneBuf) {
    if (!s.active) continue;
    s.type = 'stone';
    s.r = TYPES.stone.r;
    s.vx = 0; s.vy = 0;
  }
  // I10: 敵は「落ちた床」を歩いてまめあかりへ向かう。
  //  - 速く落ちていた (vy < -ENEMY_FALL_V) 敵が何か触ったら landed (着地)。
  //  - 着地した敵は接地している間、まめあかりの x の方へ一定速さで歩く。
  //  - 空中では歩かない (落下を続ける)。眠っている敵は歩かない。
  //  - 溶岩か岩に触れた敵は particleCollisions ですでに消えている (ぽんっと煙)。
  for (const p of act) {
    if (!p.active || p.type !== 'enemy' || p.sleeping) continue;
    if (!p.landed) {
      if (p.vy < -ENEMY_FALL_V) p.falling = true;
      else if (p.falling && p.inContact) { p.landed = true; p.falling = false; }
      continue;
    }
    if (!p.inContact) continue;
    const dir = st.hero.x >= p.x ? 1 : -1;
    p.vx = dir * ENEMY_WALK;
  }
  heroCollisions(st);
  // 睡眠カウント: この刻みの移動量が微小かつ接触中なら眠りに近づく。
  // 速さだと山の微小震動 (limit cycle) で永遠に眠れないので、移動量で見る。
  for (const p of act) {
    if (!p.active || p.type === 'stone') continue;
    if (p.sleeping) { p.vx = 0; p.vy = 0; continue; } // 眠っている粒の速度はリセット
    const ddx = p.x - p.px, ddy = p.y - p.py;
    const moved2 = ddx * ddx + ddy * ddy;
    if (moved2 < SLEEP_DISP * SLEEP_DISP && p.inContact) {
      p.sleep++;
      if (p.sleep >= SLEEP_TICKS) { p.sleeping = true; p.vx = 0; p.vy = 0; }
    } else {
      p.sleep = 0;
    }
    // I23: 偽の速さ (limit cycle) の減衰。移動量が速さが示す値よりずっと小さい
    // 粒は「その場で震えている」 (重力で速さがつき → 衝突で打ち消され、位置は
    // ほぼ動かない)。この速さは stillTicks を常に 0 にして settled を永久に
    // 妨げる (面 16 で水 3 粒が棚の上で 29k 刻み震えた — I23 で露呈)。
    // 本当の動きは moved ≈ v/60 なので、震えている粒だけに掛かる。
    if (moved2 < 0.000025) { // moved < 0.005
      const sp2 = p.vx * p.vx + p.vy * p.vy;
      if (sp2 > 0.09) { p.vx *= 0.5; p.vy *= 0.5; } // speed > 0.3 なら半分に
    }
  }
  updateSettled(st);
  // checkEnd は updateSettled の後に呼ぶ: settled になった刻みでも結果を決める。
  // 前にやると 1 刻み遅れて runUntil が settled で止まり、宝が溶けて落ち着いた時に
  // lava-gold が出ない (stuck に化けるか null のままになる)。
  checkEnd(st);
  return st;
}

// I30: 画面の刻み進め (固定 DT のだめ + 遅い画面のキャッチアップ)。
// 画面 (main.js の stepPlay) と検査 (test/check_stability.js) の両方が
// この同じ関数を通る。決まり (RULES): settled か結果が出ていたら刻みを
// 進めない (steps 0・accum も触らない)。遅い画面では 1 帧に
// maxSteps 刻まで追いつき、それでも足りない時だけ accum を
// catchUpTicks 刻分まで切り詰める (遅延スパイラル防止)。
// frame() の dt 上限 (0.1 秒 = 6 刻み) の下では切り詰めは発火しない
// = 遅い画面でも刻みが飛ばない。onStep(st) は 1 刻みの後に呼ばれる
// (画面が音と演出を鳴らす所)。戻り値 { steps, accum }。
export function advanceByTime(st, dt, accum, maxSteps, catchUpTicks, onStep) {
  if (!st || st.result || st.settled) return { steps: 0, accum };
  accum += dt;
  let n = 0;
  while (accum >= DT && n < maxSteps) {
    stepTick(st);
    accum -= DT;
    n++;
    if (onStep) onStep(st);
    if (st.result) break;
  }
  if (accum > DT * catchUpTicks) accum = DT * catchUpTicks;
  return { steps: n, accum };
}

// 結果や settled になるまで進める (上限付き)
export function runUntil(st, predicate, maxTicks = MAX_TICKS) {
  let n = 0;
  while (!st.result && !predicate(st) && n < maxTicks) {
    stepTick(st);
    n++;
  }
  return n;
}

// 位置と種類から決まった時の hash を作る (FNV-1a 32bit、1/1000 に丸める)
export function stateHash(st) {
  let h = 0x811c9dc5;
  const mix = (v) => {
    h ^= v & 0xff; h = Math.imul(h, 0x01000193);
    h ^= (v >>> 8) & 0xff; h = Math.imul(h, 0x01000193);
    h ^= (v >>> 16) & 0xff; h = Math.imul(h, 0x01000193);
    h ^= (v >>> 24) & 0xff; h = Math.imul(h, 0x01000193);
  };
  for (const p of st.particles) {
    if (!p.active) continue;
    mix(Math.round(p.x * 1000));
    mix(Math.round(p.y * 1000));
    mix(p.type.charCodeAt(0));
  }
  mix(st.goldAtHero);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// 画面を動かさず、その順番を早送りして結果を返す
export function simulate(stageDef, order, seed = 1) {
  const st = createState(stageDef, seed);
  // 始めに落ち着くまで進める
  runUntil(st, s => s.settled);
  let pulls = 0;
  for (const pinId of order) {
    if (st.result) break;
    if (!pullPin(st, pinId)) continue;
    pulls++;
    runUntil(st, s => s.settled || s.result);
    if (st.result) break;
  }
  if (!st.result) {
    // 順番が尽きて settled で勝ちでない
    st.result = 'lose';
    st.reason = 'stuck';
  }
  return {
    result: st.result,
    reason: st.reason,
    pulls,
    ticks: st.tick,
    hash: stateHash(st),
    goldAtHero: st.goldAtHero,
  };
}

// dump 用: 今の状態の全部の粒と物と主人公
export function dumpState(st) {
  const out = st.particles.filter(p => p.active).map(p => [p.type, p.x, p.y, p.id]);
  out.push(['hero', st.hero.x, st.hero.y, 0]);
  return out;
}