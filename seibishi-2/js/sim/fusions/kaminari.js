// 雷スパナ (089a): 回るスパナ + 電撃 の合体工具。
// スパナが敵に当たるたび (spana.js の 1 行から onSpanaHit が呼ばれる)、
// その敵から 4 メートルの中の、近い 3 体へ電気がとぶ (1 体 24 減る)。
// 1 秒に 12 回まで。電気がとんだ相手から、さらにとぶ事はない。
// 絵の線は S.arcs2 = [{ x1, z1, x2, z2, t: 0.15 }] (40 本まで)。
//   始める時に作る (庭の S に始めから足さない)。tick が t を減らして消す。
// 合体を取るまでは、計算は 1 字も変わらない (乱数は呼ばない)。
import { hit } from '../tools/common.js';

// 数はここにまとめる (文の表と同じ)。
const T = {
  range: 4,      // 電気がとぶ範囲 (メートル)
  targets: 3,    // とぶ先の数 (近い順)
  dmg: 24,       // 当たる時の減り
  rate: 12,      // 1 秒にできる回数 (最大)
  arcT: 0.15,    // 絵の線の長さ (秒)
  maxArcs: 40,   // 絵の線の数 (最大)
};

// スパナが当たった所に呼ぶ 1 行 (合体が無ければすぐ戻る)。
export function onSpanaHit(ctx, e, dt) {
  const S = ctx.S;
  if (!S.fusions || !S.fusions.kaminari) return;
  // 1 秒に 12 回まで (始めて使う時に作る)。
  if (S.kamN == null) { S.kamN = 0; S.kamT = 0; }
  S.kamT += dt;
  if (S.kamT >= 1) { S.kamT -= 1; S.kamN = 0; }
  if (S.kamN >= T.rate) return;
  S.kamN++;
  // 4 メートルの中の敵を、近い順に並べる (当たった相手自身は入れない)。
  const near = [];
  const es = S.enemies;
  for (let i = 0; i < es.length; i++) {
    const o = es[i];
    if (o === e || o.hp <= 0) continue;
    const dx = o.x - e.x, dz = o.z - e.z;
    if (dx * dx + dz * dz <= T.range * T.range) near.push([dx * dx + dz * dz, o]);
  }
  if (near.length === 0) return;
  near.sort((a, b) => a[0] - b[0]);
  const arcs = (S.arcs2 ??= []);   // 始めて使う時に作る
  const n = Math.min(T.targets, near.length);
  for (let i = 0; i < n; i++) {
    const o = near[i][1];
    hit(S, o, T.dmg, 'kaminari');
    if (arcs.length >= T.maxArcs) arcs.shift();   // 40 本まで
    arcs.push({ x1: e.x, z1: e.z, x2: o.x, z2: o.z, t: T.arcT });
  }
}

export default {
  id: 'kaminari',
  name: '雷スパナ',
  needs: ['spana', 'den'],
  tick(ctx, dt) {
    // 絵の線の寿命を減らす。arcs2 が無ければ何もしない (作らない)。
    const arcs = ctx.S.arcs2;
    if (!arcs) return;
    for (let i = arcs.length - 1; i >= 0; i--) {
      arcs[i].t -= dt;
      if (arcs[i].t <= 0) arcs.splice(i, 1);
    }
  },
};