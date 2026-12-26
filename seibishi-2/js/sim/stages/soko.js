// 部品倉庫 (062): 計算だけ (絵は次の回)。庭 (yard.js) と港 (port.js) は 1 字も変えない。
// 棚の間を走る、広い倉庫。動く床 (ベルト) 2 本が、主人公・歩く敵・ねじ・修理箱・箱を運ぶ。
// 動く床の先には「じどう修理機」: 運ばれた敵はの中で直って出てくる (消える)。
//   ねじは入口の手前 3〜6 メートルの、動く床の外 (z = belt.z ± 3.0) に落ちる。
//   主人公が入口から 0.8 より近くなったら 15 減って 0.3 秒で 5 メートル押し戻される。
//   大物は入口の 2 メートル手前で止まる。
// 棚は通れない: 主人公・歩く敵・大物は、棚の四角 (r だけ広げた物) の中に入ったら
//   一番近い面の外へ出す (edge の中ではね)。ハネは棚の上を飛ぶ (止めない)。
//   工具・ねじ飛ばしは、棚を通りぬける (edge を呼ばない物も、呼ばれても押し出さない)。
// 065: コンテナ大将が落とした壁の箱 (S.bigBoxes。js/sim/kinds/taisho.js) も棚と同じに扱う。
//   ただしコンテナ大将自身は通れる。t が 0 で消える (bigBoxTick)。
import { clamp, SEGMENTS, sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';
import { dropScrew } from '../kills.js';
import { countFixed } from '../fixed.js';   // 096e: 直した数の集計 (js/sim/fixed.js)
import { guardHit } from '../items/helmet.js';

const HALF = { x: 30, z: 24 };

// 096a: 倉庫だけの waves 表。js/sim/data.js の SEGMENTS と同じ行と数で、
// 最後の項目 (体力の倍率) だけ新しい数。SEGMENTS 自身は変えない。
const HP_MUL = [1, 1, 1.05, 1.17, 1.28, 1.40, 1.46, 1.52, 1.65, 1.78];
const WAVES = SEGMENTS.map((r, i) => [r[0], r[1], r[2], r[3], r[4], HP_MUL[i]]);

// 棚: { x, z } はまん中。w は x の長さ・d は z の長さ。
const RACKS = [
  { x: -18, z: -17, w: 10, d: 1.8 },
  { x: 0, z: -17, w: 10, d: 1.8 },
  { x: 18, z: -17, w: 10, d: 1.8 },
  { x: -18, z: 17, w: 10, d: 1.8 },
  { x: 0, z: 17, w: 10, d: 1.8 },
  { x: 18, z: 17, w: 10, d: 1.8 },
  { x: -13, z: 0, w: 8, d: 1.8 },
  { x: 13, z: 0, w: 8, d: 1.8 },
];

// 動く床: x0 は始めの端・x1 は終わりの端 (じどう修理機の入口のそば)。
const BELTS = [
  { z: -9, w: 4, dir: 1, speed: 3.2, x0: -30, x1: 26 },    // 上: 右へ
  { z: 9, w: 4, dir: -1, speed: 3.2, x0: 30, x1: -26 },    // 下: 左へ
];

// じどう修理機 (大きさは 4 × 4.6)。入口は場の方を向いた面。
const MACHINES = [
  { x: 28, z: -9 },    // m 0: 上の床の先 (入口 x = 26)
  { x: -28, z: 9 },    // m 1: 下の床の先 (入口 x = -26)
];
const M_W = 4, M_D = 4.6;        // 修理機の大きさ (x × z)
const IN_D = 25.6;               // 入口のしきい (上は x > 25.6・下は x < -25.6)
const FEED_MAX = 4;              // 1 刻みに修理機へ入る敵の上限 (残りは次の刻み)
const FED_T = 1.2;               // S.fed の項目が消えるまでの秒 (絵のため)
const FED_MAX = 40;              // S.fed の項目の上限
const PUSH_D = 5, PUSH_T = 0.3;  // 主人公が入口に触れた時: 0.3 秒で 5 メートル押し戻す
const BOSS_STOP = 2;             // 大物は入口の 2 メートル手前で止まる

// 修理機の入口の x (場の方を向いた面のまん中)。
function entranceX(m) { return m.x > 0 ? m.x - M_W / 2 : m.x + M_W / 2; }

// 物を (cx, cz, w, d) の四角 (r だけ広げた物) の外へ、一番近い面から出す。
function pushOutBox(o, r, cx, cz, w, d) {
  const hw = w / 2 + r, hd = d / 2 + r;
  const dx = o.x - cx, dz = o.z - cz;
  if (dx <= -hw || dx >= hw || dz <= -hd || dz >= hd) return;
  const pl = dx + hw, pr = hw - dx, pu = dz + hd, pd = hd - dz;
  if (pl <= pr && pl <= pu && pl <= pd) o.x = cx - hw;
  else if (pr <= pu && pr <= pd) o.x = cx + hw;
  else if (pu <= pd) o.z = cz - hd;
  else o.z = cz + hd;
}

// 線分 (ax,az)→(bx,bz) が四角 [minx,maxx]×[minz,maxz] を横切るか。
// 角 (またはへり) にだけ触れる物は横切りとは数えない: 敵が角に着いた後、
// 「角から主人公への線」が角点で触るだけで止めると、敵は角で永久に止まる。
function segHitsBox(ax, az, bx, bz, minx, minz, maxx, maxz) {
  let t0 = 0, t1 = 1;
  const dx = bx - ax, dz = bz - az;
  if (Math.abs(dx) < 1e-9) {
    if (ax < minx || ax > maxx) return false;
  } else {
    let ta = (minx - ax) / dx, tb = (maxx - ax) / dx;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  if (Math.abs(dz) < 1e-9) {
    if (az < minz || az > maxz) return false;
  } else {
    let ta = (minz - az) / dz, tb = (maxz - az) / dz;
    if (ta > tb) { const s = ta; ta = tb; tb = s; }
    if (ta > t0) t0 = ta;
    if (tb < t1) t1 = tb;
    if (t0 > t1) return false;
  }
  return t1 - t0 > 1e-9;   // 通りぬける長さが無い時は触れだけ (横切りでない)
}

// 062: 回りこみの向かう場所。毎刻み新しい物は作らない (P を使い回す)。
// 敵から主人公への線が棚 (e.r + 0.3 広げた四角) を横切る時、その棚の左右の端の
// 角 (広げた四角の角の外) のうち、「敵 → 角 → 主人公」が短い方の角へ向かう。
// 角のえらびは 3 段: ① 敵が棚を横切らずに角まで歩ける ② 角から主人公へ
// 棚を横切らずに一直線に行ける ③ 合計距離が短い。敵がすでに棚の四角の
// 中は、一番近い角へ (はやく外へ出る)。へりに沿う・角点に触れるは横切りでない。
const CLR = 0.02;   // 角の両足は、この分だけ縮めた四角で見る (はば渡りは許す)
const P = { x: 0, z: 0 };
function target(ctx, e) {
  const S = ctx.S;
  P.x = S.player.x; P.z = S.player.z;
  const racks = S.racks;
  const boxes = S.bigBoxes;      // 065: 壁の箱も棚と同じに回りこむ
  if (!racks && !boxes) return P;
  const rr = e.r + 0.3;
  let ba = 2, bb = 2, bd = Infinity, bxc = 0, bzc = 0;
  for (let L = 0; L < 2; L++) {
  const arr = L === 0 ? racks : boxes;
  if (!arr) continue;
  for (let i = 0; i < arr.length; i++) {
    const rk = arr[i];
    const hw = rk.w / 2 + rr, hd = rk.d / 2 + rr;
    const minx = rk.x - hw, maxx = rk.x + hw, minz = rk.z - hd, maxz = rk.z + hd;
    if (!segHitsBox(e.x, e.z, P.x, P.z, minx, minz, maxx, maxz)) continue;
    const eIn = e.x > minx && e.x < maxx && e.z > minz && e.z < maxz;
    const sx0 = minx + CLR, sx1 = maxx - CLR, sz0 = minz + CLR, sz1 = maxz - CLR;
    for (let c = 0; c < 4; c++) {
      const cx = rk.x + (c & 1 ? hw : -hw);
      const cz = rk.z + (c & 2 ? hd : -hd);
      const d1 = Math.hypot(e.x - cx, e.z - cz);
      const d2 = Math.hypot(P.x - cx, P.z - cz);
      let a, b, d;
      if (eIn) { a = 0; b = 0; d = d1; }   // 棚の四角の中: 一番近い角へ
      else {
        a = segHitsBox(e.x, e.z, cx, cz, sx0, sz0, sx1, sz1) ? 1 : 0;
        b = segHitsBox(cx, cz, P.x, P.z, sx0, sz0, sx1, sz1) ? 1 : 0;
        d = d1 + d2;
      }
      if (a < ba || (a === ba && (b < bb || (b === bb && d < bd)))) {
        ba = a; bb = b; bd = d; bxc = cx; bzc = cz;
      }
    }
  }
  }
  if (bd < Infinity) { P.x = bxc; P.z = bzc; }
  return P;
}

// 065: 壁の箱の t を進め、0 で消す (毎刻み。新品は作らない)。
function bigBoxTick(ctx, dt) {
  const bb = ctx.S.bigBoxes;
  if (!bb) return;
  for (let i = bb.length - 1; i >= 0; i--) {
    bb[i].t -= dt;
    if (bb[i].t <= 0) bb.splice(i, 1);
  }
}

// 動く床: 床の上 (|z - belt.z| < w / 2) にいる物を運ぶ。x0〜x1 の間だけ。
// 主人公・歩く敵・ねじ・修理箱・箱が対象。ハネは運ばない。大物は 0.3 倍。
// 地中の敵 (e.under) とはね飛ばしの敵 (e.flyT > 0) は運ばない。
function beltTick(ctx, dt) {
  const S = ctx.S;
  const belts = S.belts;
  if (!belts) return;
  for (let bi = 0; bi < belts.length; bi++) {
    const b = belts[bi];
    const half = b.w / 2;
    const lo = Math.min(b.x0, b.x1), hi = Math.max(b.x0, b.x1);
    const dx = b.dir * b.speed * dt;
    const p = S.player;
    if (Math.abs(p.z - b.z) < half && p.x >= lo && p.x <= hi) {
      p.x += dx;
      ctx.stage.edge(ctx, p, p.r, false);
    }
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.kind === 'hane' || e.under || e.flyT > 0) continue;
      if (Math.abs(e.z - b.z) >= half || e.x < lo || e.x > hi) continue;
      e.x += dx * (KINDS[e.kind].boss ? 0.3 : 1);
      ctx.stage.edge(ctx, e, e.r, true);
    }
    const sc = S.screws;
    for (let i = 0; i < sc.length; i++) {
      const s = sc[i];
      if (Math.abs(s.z - b.z) < half && s.x >= lo && s.x <= hi) s.x += dx;
    }
    const bx = S.boxes;
    for (let i = 0; i < bx.length; i++) {
      const o = bx[i];
      if (Math.abs(o.z - b.z) < half && o.x >= lo && o.x <= hi) o.x += dx;
    }
    const cr = S.crates;
    for (let i = 0; i < cr.length; i++) {
      const o = cr[i];
      if (Math.abs(o.z - b.z) < half && o.x >= lo && o.x <= hi) o.x += dx;
    }
  }
}

// じどう修理機: 動く床の上で入口に着いた普通の敵は、その刻みで取りのぞく
// (S.kills・点・S.machineKills。絵のため S.fed に { kind, id, m, t })。
// 1 刻みに 4 体まで (残りは次の刻み)。1 体でも入ったら sfx 'fix'。
// ねじは入口の手前 3〜6 メートルの、動く床の外 (z = belt.z ± 3.0) に落とす。
function machineTick(ctx, dt) {
  const S = ctx.S;
  const machines = S.machines;
  const belts = S.belts || BELTS;
  let fed = 0, fx = 0, fz = 0;
  const es = S.enemies;
  for (let i = es.length - 1; i >= 0; i--) {
    if (fed >= FEED_MAX) break;
    const e = es[i];
    const K = KINDS[e.kind];
    if (!K || K.boss || e.under || e.flyT > 0) continue;   // 普通の敵だけ
    let m = -1;
    if (Math.abs(e.z - belts[0].z) < belts[0].w / 2 && e.x > IN_D) m = 0;
    else if (Math.abs(e.z - belts[1].z) < belts[1].w / 2 && e.x < -IN_D) m = 1;
    if (m < 0) continue;
    es.splice(i, 1);
    S.kills++;
    countFixed(S, e);   // 096e: 直した数を S.fixed にも数える
    S.score += K.points;
    S.machineKills++;
    S.fed.push({ kind: e.kind, id: e.id, m, t: 0 });
    if (S.fed.length > FED_MAX) S.fed.shift();
    // ねじ: 入口の手前 3〜6 メートル・動く床の外 (z = belt.z ± 3.0)。
    const b = belts[m];
    const ex = entranceX(machines[m]);
    const dist = 3 + ctx.rng() * 3;
    const side = ctx.rng() < 0.5 ? -1 : 1;
    dropScrew(ctx, m === 0 ? ex - dist : ex + dist, b.z + side * 3.0, K.screws);
    if (fed === 0) { fx = e.x; fz = e.z; }
    fed++;
  }
  if (fed > 0) sfx(S, 'fix', fed, fx, fz);
  // 主人公と入口: 0.8 より近くなったら 15 減って (無敵・鉄かぶとの決まりは触れた時と同じ)
  // 0.3 秒で 5 メートル押し戻される。「boing」。
  const p = S.player;
  if (S.machPush) {
    p.x += S.machPush.v * (PUSH_D / PUSH_T) * dt;
    ctx.stage.edge(ctx, p, p.r, false);
    S.machPush.t -= dt;
    if (S.machPush.t <= 0) S.machPush = null;
  } else {
    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      if (Math.hypot(p.x - entranceX(m), p.z - m.z) < 0.8) {
        if (!(S.inv > 0) && !S.ride && (S.freeze || 0) <= 0) {
          if (!guardHit(ctx)) { S.hp -= 15; S.inv = 0.7; }
        }
        S.machPush = { t: PUSH_T, v: m.x > 0 ? -1 : 1 };
        sfx(S, 'boing');
        break;
      }
    }
  }
  // S.fed (絵のため): 1.2 秒で消す。
  const fedArr = S.fed;
  for (let i = fedArr.length - 1; i >= 0; i--) {
    fedArr[i].t += dt;
    if (fedArr[i].t > FED_T) fedArr.splice(i, 1);
  }
}

export default {
  id: 'soko', name: '部品倉庫',
  half: HALF,
  waves: WAVES,                 // 096a: 倉庫だけ (SEGMENTS と同じ行と数・体力の倍率だけ新しい)
  mid: 'dekatate', last: 'taisho',   // 065: 5:00 の大物はコンテナ大将。079: 2:30 の途中の大物はでかタテ
  tail: { koro: 1.0, hane: 0.25, max: 18 },   // 096: 5:00 の後の小さな群れ (最後の大物が場にいる間だけ)
  items: { pump: 3, battery: 2, magcan: 2, bell: 2, helmet: 2, goldscrew: 1, lift: 2 },   // 096a: 港と同じ物
  crateFix: { 3: 'lift' },   // 097i: 2:25 の箱はフォークリフト
  // 085: 出来事 (roller は出来た。fence は次の頼みなので、無い id は飛ばされる)。
  events: { list: ['roller', 'fence', 'rain', 'kin'], times: [40, 96, 178, 246] },
  // 096a: ビスとタテ (baku・bara・mogu・nao は出さない)。[秒, 1 秒に出る数]。
  // 300 秒からは最後の数のまま。
  extra: {
    bis: [[100, 0.036], [160, 0.084], [220, 0.132], [270, 0.18]],
    tate: [[60, 0.05], [130, 0.11], [200, 0.17], [260, 0.225]],
  },
  surge: { from: 28, to: 280, push: 20, rest: 8, up: 1.28, down: 0.30 },   // 庭と同じ
  start: { x: 0, z: 0 },
  init(ctx) {
    const S = ctx.S;
    // 062: 新しい名前はここで作る (庭の見本と違う事にならない様に)。
    S.racks = RACKS;
    S.belts = BELTS;
    S.machines = MACHINES;
    S.machineKills = 0;         // じどう修理機で直した数
    S.fed = [];                 // 絵のため: 修理機に入った敵 { kind, id, m, t }
    S.machPush = null;          // 主人公が押し戻されている間 { t, v }
    // 096a: この場所で出る敵の名前を全部 0 で用意する (さもないと出た数の合計が NaN になる)。
    // bis (extra)・タテ (extra とでかタテの呼び)・大物 2 つ・手下 (コンテナ大将が呼ぶコロ)。
    if (!S.spawned) S.spawned = {};
    S.spawned.bis = 0;
    S.spawned.tate = 0;
    S.spawned.dekatate = 0;
    S.spawned.taisho = 0;
    S.spawned.koro = 0;
  },
  tick(ctx, dt) {
    beltTick(ctx, dt);
    machineTick(ctx, dt);
    bigBoxTick(ctx, dt);   // 065: 壁の箱の t
  },
  edge(ctx, o, r, isEnemy) {
    o.x = clamp(o.x, -(HALF.x - r), HALF.x - r);
    o.z = clamp(o.z, -(HALF.z - r), HALF.z - r);
    const S = ctx.S;
    const kind = o.kind != null ? KINDS[o.kind] : null;
    const isPlayer = o === S.player;
    // 棚: 主人公・歩く敵・大物は一番近い面の外へ出す。ハネは棚の上を飛ぶ。
    // 工具・ねじ飛ばしは棚を通りぬける (ねじ・箱などは kind が無いので here にはかからない)。
    if (isPlayer || (kind != null && o.kind !== 'hane' && !o.under)) {
      const racks = S.racks;
      if (racks) {
        for (let i = 0; i < racks.length; i++) {
          const rk = racks[i];
          pushOutBox(o, r, rk.x, rk.z, rk.w, rk.d);
        }
      }
      // 065: 壁の箱も同じ様に扱う (通れない)。ただしコンテナ大将は通れる。
      const boxes = S.bigBoxes;
      if (boxes && !(kind != null && kind.boss)) {
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          pushOutBox(o, r, b.x, b.z, b.w, b.d);
        }
      }
    }
    const machines = S.machines;
    if (machines) {
      if (kind != null && kind.boss) {
        // 大物: 入口の 2 メートル手前で止まる (修理機の z のはばの中だけ)。
        for (let i = 0; i < machines.length; i++) {
          const m = machines[i];
          if (Math.abs(o.z - m.z) >= M_D / 2 + r) continue;
          const ex = entranceX(m);
          if (m.x > 0) { if (o.x > ex - BOSS_STOP) o.x = ex - BOSS_STOP; }
          else if (o.x < ex + BOSS_STOP) o.x = ex + BOSS_STOP;
        }
      } else if (isPlayer) {
        // 修理機の体: 主人公は四角の外へ出す (入口での押し戻しは machineTick がする)。
        for (let i = 0; i < machines.length; i++) {
          const m = machines[i];
          pushOutBox(o, r, m.x, m.z, M_W, M_D);
        }
      }
    }
  },
  target,
  canSpawn(x, z, r) {
    if (Math.abs(x) > HALF.x - r || Math.abs(z) > HALF.z - r) return false;
    for (let i = 0; i < RACKS.length; i++) {
      const rk = RACKS[i];
      if (Math.abs(x - rk.x) < rk.w / 2 + r && Math.abs(z - rk.z) < rk.d / 2 + r) return false;
    }
    for (let i = 0; i < BELTS.length; i++) {
      const b = BELTS[i];
      if (Math.abs(z - b.z) < b.w / 2 + r) return false;
    }
    for (let i = 0; i < MACHINES.length; i++) {
      const m = MACHINES[i];
      if (Math.abs(x - m.x) < M_W / 2 + r && Math.abs(z - m.z) < M_D / 2 + r) return false;
    }
    return true;
  },
};