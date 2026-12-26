// 発電所の屋上 (067): 計算だけ (絵は次の回)。庭 (yard.js)・港 (port.js)・
// 部品倉庫 (soko.js) は 1 字も変えない。
// 雲より高い、朝の屋上。床に大きな送風口が 9 つあり、順番に下から強い風がふき上がる。
//   遊びの 6 秒から 4 秒ごとに 1 つ (180 秒からは 2 つ) を選ぶ
//   (主人公から 20 メートルの中で、今 idle の物から。ctx.rng を使う)。
//   warn (1.2 秒) → blow (1.6 秒) → idle。音は 'fanwarn' と 'fan' (js/audio-fan.js)。
//   blow の間、円の中の普通の敵は 1 刻みに 6 体まで取りのぞき、空へ飛ばされる
//   (S.kills・点・S.windKills。絵のため S.lifts に 2.0 秒残す。60 個まで)。
//   ねじは円の外のふち (中心から 4.2〜5.2 メートル・向きはその敵の向き) に落ちる。
//   主人公が円の中にいた時は 1 回の blow で 1 度だけ 12 減って 0.45 秒で円のふちから
//   1 メートル外へはねられる (S.hop。はねている間は無敵)。鉄かぶとは触れた時と同じ
//   (guardHit で防げる)。強い風なので、敵に触れた後の無敵 (S.inv) は影響しない。
//   床のねじは blow の始めに 1 度だけ、円のふちの外 (4.2〜5.0) へ動かす。
//   大物には何もおきない (ハネも飛ばされない)。
// 新しい名前 (S.fans・S.lifts・S.windKills・S.hop・S.fanNext) は init で作る
// (庭の見本と違う事にならない様に。庭の S には足さない)。
import { clamp, DT, sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';
import { dropScrew } from '../kills.js';
import { countFixed } from '../fixed.js';   // 096e: 直した数の集計 (js/sim/fixed.js)
import { guardHit } from '../items/helmet.js';

const HALF = { x: 25, z: 25 };

const FAN_R = 3.6;          // 送風口の半径
const WARN_T = 1.2;         // warn の秒
const BLOW_T = 1.6;         // blow の秒
const PICK_FROM = 6;        // 選び始め (遊びの秒)
const PICK_EVERY = 4;       // 選ぶ間隔 (秒)
const PICK_R = 20;          // 主人公からこの距離の中の物だけ選ぶ
const TWO_FROM = 180;       // この秒からは 2 つ選ぶ
const WIND_MAX = 6;         // 1 刻みに取りのぞく敵の上限
const LIFT_T = 2.0;         // S.lifts の項目が消えるまでの秒
const LIFT_MAX = 60;        // S.lifts の項目の上限
const HOP_T = 0.45;         // 主人公がはねられる秒
const HOP_DMG = 12;         // はねられた時の減り
const HOP_OUT = 1.0;        // 円のふちから何メートル外へ
const DROP_IN = 4.2, DROP_OUT = 5.2;   // 敵のねじの落ちる距離 (中心から)
const MOVE_IN = 4.2, MOVE_OUT = 5.0;   // 床のねじの置き直しの距離 (中心から)

const FAN_POS = [-15, 0, 15];

// 097m: 屋上の群れの表。2:30 から、数は庭の 1.3 倍・体力の倍率は 1.4 倍。
const WAVES = [
  [0, 1.2, 0, 0, 0, 1],
  [30, 2.4, 0, 0, 0, 1],
  [60, 3.6, 0.8, 0.15, 0, 1.2],
  [90, 4.8, 1.1, 0.25, 0, 1.4],
  [120, 6, 1.4, 0.35, 0, 1.6],
  [150, 9.1, 2.34, 0.52, 0.195, 2.52],
  [180, 11.05, 2.86, 0.65, 0.39, 2.66],
  [210, 14.3, 3.64, 0.78, 0.52, 2.8],
  [240, 16.9, 4.42, 1.04, 0.65, 3.08],
  [270, 19.5, 6.5, 1.3, 0.78, 3.36],
];

// 9 つの送風口。{ id, x, z, r, st: 'idle', t: 0 } (+ はねられた目の印 hit)。
function makeFans() {
  const fans = [];
  let id = 1;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      fans.push({ id: id++, x: FAN_POS[i], z: FAN_POS[j], r: FAN_R, st: 'idle', t: 0, hit: false });
    }
  }
  return fans;
}

// canSpawn は S をもらえない為、一番最後に init された sim の送風口を見る。
// (点検は 1 つの sim を先に進めてから次を作る。庭などほかの場所は使わない。)
let liveFans = null;

// 選び: 主人公から 20 メートルの中で、今 idle の物から ctx.rng で 1 つ (180 秒からは 2 つ)。
// 候補が無い時は乱数を消費しない (同じ種なら毎回同じ)。
function pickTick(ctx) {
  const S = ctx.S;
  if (S.time < S.fanNext) return;
  S.fanNext += PICK_EVERY;
  const n = S.time >= TWO_FROM ? 2 : 1;
  const p = S.player;
  const fans = S.fans;
  for (let m = 0; m < n; m++) {
    let cnt = 0;
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      if (f.st === 'idle' && Math.hypot(p.x - f.x, p.z - f.z) <= PICK_R) cnt++;
    }
    if (cnt === 0) break;
    let idx = Math.floor(ctx.rng() * cnt);
    if (idx >= cnt) idx = cnt - 1;
    for (let i = 0; i < fans.length; i++) {
      const f = fans[i];
      if (f.st !== 'idle' || Math.hypot(p.x - f.x, p.z - f.z) > PICK_R) continue;
      if (idx-- > 0) continue;
      // t は -DT から始める: fanTick は同じ刻みでもう 1 回 dt を足す為、
      // warn はちょうど 72 刻み (1.2 秒) 続く (1.18 秒にならない様に)。
      f.st = 'warn'; f.t = -DT; f.hit = false;
      sfx(S, 'fanwarn', 1, f.x, f.z);
      break;
    }
  }
}

// 床のねじ: blow の始めに 1 度だけ、円のふちの外 (4.2〜5.0) へ動かす
// (取りやすい金色の輪になる。向きは中心からねじへの向き。まん中の時は乱数の向き)。
function moveScrews(ctx, f) {
  const sc = ctx.S.screws;
  for (let i = 0; i < sc.length; i++) {
    const s = sc[i];
    const dx = s.x - f.x, dz = s.z - f.z;
    const d = Math.hypot(dx, dz);
    if (d > FAN_R) continue;
    let ux, uz;
    if (d > 1e-6) { ux = dx / d; uz = dz / d; }
    else { const a = ctx.rng() * Math.PI * 2; ux = Math.cos(a); uz = Math.sin(a); }
    const dist = MOVE_IN + ctx.rng() * (MOVE_OUT - MOVE_IN);
    s.x = f.x + ux * dist;
    s.z = f.z + uz * dist;
  }
}

// blow の間: 円の中の普通の敵を取りのぞき (1 刻みに 6 体まで)、主人公をはねる。
function blowTick(ctx, f) {
  const S = ctx.S;
  const es = S.enemies;
  let n = 0;
  for (let i = es.length - 1; i >= 0; i--) {
    if (n >= WIND_MAX) break;
    const e = es[i];
    const K = KINDS[e.kind];
    // 大物と地中の敵 (e.under) は何もおきない。
    if (!K || K.boss || e.under) continue;
    if (Math.hypot(e.x - f.x, e.z - f.z) > FAN_R + e.r) continue;
    es.splice(i, 1);
    S.kills++;
    countFixed(S, e);   // 096e: 直した数を S.fixed にも数える
    S.score += K.points;
    S.windKills++;
    // 絵のため: 空へ飛ぶ目印 (2.0 秒で消す。60 個まで)。
    S.lifts.push({ kind: e.kind, id: e.id, x: e.x, z: e.z, r: e.r, t: 0 });
    if (S.lifts.length > LIFT_MAX) S.lifts.shift();
    // ねじ: 円の外のふち (中心から 4.2〜5.2)。向きはその敵の向き (vx・vz が無い時は
    // 中心から外への向き。ちょうど中心の時は東)。
    let ux = e.vx, uz = e.vz;
    if (!ux && !uz) {
      ux = e.x - f.x; uz = e.z - f.z;
      const d = Math.hypot(ux, uz);
      if (d > 1e-6) { ux /= d; uz /= d; } else { ux = 1; uz = 0; }
    }
    const dist = DROP_IN + ctx.rng() * (DROP_OUT - DROP_IN);
    dropScrew(ctx, f.x + ux * dist, f.z + uz * dist, K.screws);
    n++;
  }
  // 主人公: 1 回の blow で 1 度だけ 12 減る。鉄かぶとは触れた時と同じ (guardHit)。
  // 強い風なので S.inv (敵に触れた後の無敵) では防がない — 必ず 12 減ってはねる。
  const p = S.player;
  if (!f.hit && Math.hypot(p.x - f.x, p.z - f.z) <= FAN_R + p.r) {
    f.hit = true;
    if (!S.ride && (S.freeze || 0) <= 0) {
      if (!guardHit(ctx)) S.hp -= HOP_DMG;
    }
    // はね: 円のふちから 1 メートル外へ 0.45 秒で動く (S.hop)。その間は無敵。
    let ux = p.x - f.x, uz = p.z - f.z;
    const d = Math.hypot(ux, uz);
    if (d > 1e-6) { ux /= d; uz /= d; }
    else { const a = ctx.rng() * Math.PI * 2; ux = Math.cos(a); uz = Math.sin(a); }
    const dist = FAN_R + HOP_OUT;
    S.hop = { t: HOP_T, x0: p.x, z0: p.z, x1: f.x + ux * dist, z1: f.z + uz * dist };
    S.inv = Math.max(S.inv, HOP_T);   // はねている間は無敵
  }
}

// はねている間の動き: 0.45 秒で x0,z0 → x1,z1 (入力の動きより優先)。
function hopTick(ctx, dt) {
  const S = ctx.S;
  const h = S.hop;
  if (!h) return;
  h.t -= dt;
  const u = h.t <= 0 ? 1 : 1 - h.t / HOP_T;
  const p = S.player;
  p.x = h.x0 + (h.x1 - h.x0) * u;
  p.z = h.z0 + (h.z1 - h.z0) * u;
  ctx.stage.edge(ctx, p, p.r, false);
  if (h.t <= 0) S.hop = null;
}

// 送風口の段階: idle → warn (1.2 秒) → blow (1.6 秒) → idle。
function fanTick(ctx, dt) {
  const S = ctx.S;
  const fans = S.fans;
  for (let i = 0; i < fans.length; i++) {
    const f = fans[i];
    if (f.st === 'idle') continue;
    f.t += dt;
    if (f.st === 'warn') {
      if (f.t >= WARN_T) {
        f.st = 'blow'; f.t = 0; f.hit = false;
        sfx(S, 'fan', 1, f.x, f.z);
        moveScrews(ctx, f);   // 床のねじは blow の始めに 1 度だけ
      }
    }
    if (f.st === 'blow') {
      blowTick(ctx, f);
      if (f.t >= BLOW_T) { f.st = 'idle'; f.t = 0; }
    }
  }
}

// 空へ飛ばされた絵の目印 (S.lifts): 2.0 秒で消す。
function liftTick(ctx, dt) {
  const ls = ctx.S.lifts;
  for (let i = ls.length - 1; i >= 0; i--) {
    ls[i].t += dt;
    if (ls[i].t > LIFT_T) ls.splice(i, 1);
  }
}

export default {
  id: 'okujo', name: '発電所の屋上',
  half: HALF,
  waves: WAVES,                 // 097m: 屋上だけの群れの表 (2:30 から強い)
  mid: 'dekamogu',               // 081: 発電所の屋上の途中の大物は でかモグ (js/sim/kinds/dekamogu.js)
  last: 'taabin',               // 070: 5:00 の大物は 大タービン (js/sim/kinds/taabin.js)
  tail: { koro: 1.6, hane: 0.4, max: 30 },   // 096: 5:00 の後の小さな群れ (最後の大物が場にいる間だけ)
  items: { pump: 3, battery: 2, magcan: 2, bell: 2, helmet: 2, goldscrew: 1, lift: 2 },   // 096b: 港と同じ表
  crateFix: { 3: 'lift' },   // 097i: 2:25 の箱はフォークリフト
  // 087: 出来事。housou と torokko はまだ無い (無い id は飛ばされる)。
  events: { list: ['maigo', 'housou', 'torokko', 'kin', 'rain'], times: [38, 94, 176, 244] },
  // 077: ナオ (ほかのロボを直す。同時に 6 体まで)。096b: モグも足す
  // (バク・バラ・ビス・タテは出さない)。今の 4 種の後に足して出す。
  // [秒, 1 秒に出る数]。300 秒からは最後の数のまま。
  extra: {
    mogu: [[120, 0.08], [180, 0.192], [240, 0.32], [280, 0.448]],
    nao: [[80, 0.05], [160, 0.10], [240, 0.16]],
  },
  surge: { from: 28, to: 280, push: 20, rest: 8, up: 1.28, down: 0.30 },   // 庭と同じ
  start: { x: 7, z: 7 },
  init(ctx) {
    const S = ctx.S;
    // 新しい名前はここで作る (庭の見本と違う事にならない様に)。
    S.fans = makeFans();
    S.lifts = [];               // 空へ飛ぶ目印 { kind, id, x, z, r, t }
    S.windKills = 0;            // 風で直した数
    S.hop = null;               // はねている間 { t, x0, z0, x1, z1 }
    liveFans = S.fans;
    // 選びの時刻: 6 秒から 4 秒ごと。途中から始めた時は過ぎた分を飛ばす。
    const t0 = ctx.t0;
    const k = Math.max(0, Math.ceil((t0 - PICK_FROM) / PICK_EVERY));
    S.fanNext = PICK_FROM + k * PICK_EVERY;
    // 096b: この場所で出る敵の名前を全部 0 で用意する (無いと出た数の合計が NaN)。
    // 屋上で出す時だけ名前を足す (庭の S には足さない)。
    if (!S.spawned) S.spawned = {};
    S.spawned.mogu = 0;        // 096b: モグ (extra)
    S.spawned.nao = 0;         // 077: ナオ (extra)
    S.spawned.dekamogu = 0;    // 081: でかモグ (mid)
    S.spawned.taabin = 0;      // 070: 大タービン (last)
    // 077: ナオが直した合計 (okujo の extra で出す時だけ足す)。
    S.naoHeal = 0;
  },
  tick(ctx, dt) {
    pickTick(ctx);
    hopTick(ctx, dt);
    fanTick(ctx, dt);
    liftTick(ctx, dt);
  },
  edge(ctx, o, r) {             // 場の外へ出ない (庭と同じ。half だけちがう)
    o.x = clamp(o.x, -(HALF.x - r), HALF.x - r);
    o.z = clamp(o.z, -(HALF.z - r), HALF.z - r);
  },
  canSpawn(x, z, r) {
    if (Math.abs(x) > HALF.x - r || Math.abs(z) > HALF.z - r) return false;
    const fans = liveFans;
    if (fans) {
      for (let i = 0; i < fans.length; i++) {
        const f = fans[i];
        if (f.st === 'idle') continue;
        if (Math.hypot(x - f.x, z - f.z) < FAN_R + r) return false;
      }
    }
    return true;
  },
};