// 部品の雨 (083): 空から部品がパラパラと落ちる出来事。
// 数の表:
//   warn 2・dur 10 | 始まりから 0.32 秒ごとに 1 つ (30 個まで)
//   場所: 主人公から 2〜11 メートル (stage.canSpawn が通る所。だめならやり直し)
//   大きいのは 5 つに 1 つ (乱数 0.2)
//   落ちる時間 0.9 秒 (床の circle の予告も 0.9 秒)
//   小: 半径 1.2・円の中の敵 45・主人公 6・ねじ 3
//   大: 半径 2.3・円の中の敵 90・主人公 12・ねじ 10
//   落ちた後は 0.6 秒で消える (S.drops2 の t は -0.6 まで)
//   音: sfx 'partfall' (js/audio-partfall.js)
// S.drops2 = [{ x, z, r, big, t }] は始めて使う時に作る (庭の S には足さない)。
import { sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';
import { dropScrew } from '../kills.js';
import { hit } from '../tools/common.js';

const GAP = 0.32;        // 落ちる間隔 (秒)
const MAX = 30;          // 最大個数
const D_MIN = 2, D_MAX = 11;   // 主人公からの距離 (メートル)
const BIG_P = 0.2;       // 大きい物の割合 (5 つに 1 つ)
const FALL_T = 0.9;      // 落ち始めるから着くまで (秒)
const GONE_T = 0.6;      // 着地してから消えるまで (t は -0.6 まで)
const TRIES = 16;        // 場所のやり直し (canSpawn が通る所まで)
const SMALL = { r: 1.2, dmg: 45, pdmg: 6, screws: 3 };
const BIG = { r: 2.3, dmg: 90, pdmg: 12, screws: 10 };

// 主人公から 2〜11 メートルの、canSpawn が通る所。だめなら TRIES 回やり直す。
function spot(ctx, big) {
  const { S, rng, stage } = ctx;
  const r = big ? BIG.r : SMALL.r;
  for (let i = 0; i < TRIES; i++) {
    const a = rng() * Math.PI * 2;
    const d = D_MIN + rng() * (D_MAX - D_MIN);
    const x = S.player.x + Math.cos(a) * d;
    const z = S.player.z + Math.sin(a) * d;
    if (stage.canSpawn) {
      if (stage.canSpawn(x, z, r)) return { x, z };
    } else if (Math.abs(x) <= stage.half.x - r && Math.abs(z) <= stage.half.z - r) {
      return { x, z };
    }
  }
  return null;
}

// t が 0 での着地: 円の中の敵・主人公・ねじ・音。
function land(ctx, d) {
  const { S } = ctx;
  const T = d.big ? BIG : SMALL;
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    const dx = e.x - d.x, dz = e.z - d.z;
    // 083a: 敵は少し広めに当たる (円の半径 + e.r × 0.5)。hit で白く光らせる。
    const rr = T.r + e.r * 0.5;
    if (dx * dx + dz * dz <= rr * rr) hit(S, e, T.dmg, 'rain');
  }
  // 主人公は円の中にいる時だけ (落ちる 0.9 秒の間に動けば避けられる)。
  const pdx = S.player.x - d.x, pdz = S.player.z - d.z;
  if (pdx * pdx + pdz * pdz <= T.r * T.r) hurtPlayer(ctx, T.pdmg);
  dropScrew(ctx, d.x, d.z, T.screws);
  sfx(S, 'partfall', 1, d.x, d.z);
}

export default {
  id: 'rain', name: '部品の雨', warn: 2, dur: 10,
  start(ctx, ev) {
    ev.n = 0;    // 落ちた数 (30 個まで)
    ev.t2 = 0;   // 落ちる間隔の足し算
  },
  tick(ctx, ev, dt) {
    const { S, rng } = ctx;
    S.drops2 = S.drops2 ?? [];
    // 始まりから 0.32 秒ごとに 1 つ (30 個まで)。
    if (ev.n < MAX) {
      ev.t2 += dt;
      while (ev.t2 >= GAP && ev.n < MAX) {
        ev.t2 -= GAP;
        const big = rng() < BIG_P;
        const p = spot(ctx, big);
        if (!p) continue;
        ev.n++;
        const r = big ? BIG.r : SMALL.r;
        S.drops2.push({ x: p.x, z: p.z, r, big, t: FALL_T });
        // 床の予告 (circle・0.9 秒)。
        S.marks.push({ shape: 'circle', x: p.x, z: p.z, r, t: 0, dur: FALL_T });
      }
    }
    // 落ちる (t が 0 で着地)・着地後は 0.6 秒で消える。
    for (let i = S.drops2.length - 1; i >= 0; i--) {
      const d = S.drops2[i];
      const t0 = d.t;
      d.t -= dt;
      if (t0 > 0 && d.t <= 0) land(ctx, d);
      if (d.t <= -GONE_T) S.drops2.splice(i, 1);
    }
  },
  end(ctx, ev) {
    // 出来事が終わっても、落ちきっていない物はここで落とす。
    const { S } = ctx;
    const ds = S.drops2;
    if (!ds) return;
    for (let i = 0; i < ds.length; i++) if (ds[i].t > 0) land(ctx, ds[i]);
    ds.length = 0;
  },
};
