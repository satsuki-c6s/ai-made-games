// 群れの動きの道具 (002 で core.js から分けた)。計算は 1 字も変えない。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は前の clampToField と同じ)。
import { KINDS } from './kinds/index.js';

// 062: 向かう場所。場所ごとに target があればそれを使い (部品倉庫は棚の回りこみ)、
// 無ければ主人公の場所 (庭や港は前と同じ数)。毎刻み新しい物は作らない (T を使い回す)。
const T = { x: 0, z: 0 };
export function target(ctx, e) {
  const f = ctx.stage.target;
  if (!f) {
    T.x = ctx.S.player.x;
    T.z = ctx.S.player.z;
    return T;
  }
  return f(ctx, e);
}

export function separate(ctx) {
  const S = ctx.S;
  // 敵どうしは重ならない: 半径の和の 0.95 倍より近い 2 体を半分ずつ押し離す。
  const es = S.enemies;
  for (let i = 0; i < es.length; i++) {
    for (let j = i + 1; j < es.length; j++) {
      const a = es[i], b = es[j];
      // 052: はね飛ばしの敵 (flyT > 0) は、ほかの敵と押し合わない。
      if (a.flyT > 0 || b.flyT > 0) continue;
      // 058: 地中の敵 (e.under) は、ほかの敵と押し合わない。
      if (a.under || b.under) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const min = (a.r + b.r) * 0.95;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const ux = dx / d, uz = dz / d;
      const aBoss = KINDS[a.kind].boss;
      const bBoss = KINDS[b.kind].boss;
      if (aBoss && bBoss) continue;
      // 040: 行進どうしは押し合わない。行進と普通の敵では、普通の敵だけが押される。
      const aMarch = !!a.march, bMarch = !!b.march;
      if (aMarch && bMarch) continue;
      if (aMarch || bMarch) {
        const other = aMarch ? b : a;
        if (!KINDS[other.kind].boss) {
          const sgn = aMarch ? 1 : -1;
          other.x += sgn * ux * (min - d); other.z += sgn * uz * (min - d);
          ctx.stage.edge(ctx, other, other.r, true);
        }
        continue;
      }
      // 大物 2 種は押されない・押し返されない: 普通の敵だけ押し離す。
      if (aBoss) {
        b.x += ux * (min - d); b.z += uz * (min - d);
        ctx.stage.edge(ctx, b, b.r, true);
      } else if (bBoss) {
        a.x -= ux * (min - d); a.z -= uz * (min - d);
        ctx.stage.edge(ctx, a, a.r, true);
      } else {
        const push = (min - d) / 2;
        a.x -= ux * push; a.z -= uz * push;
        b.x += ux * push; b.z += uz * push;
        ctx.stage.edge(ctx, a, a.r, true); ctx.stage.edge(ctx, b, b.r, true);
      }
    }
  }
}

export function teleportFar(ctx) {
  const S = ctx.S;
  // 主人公から 30 より離れた普通の敵は、主人公から 20 の所へ置き直す(大物 2 種は除く)。
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    if (KINDS[e.kind].boss) continue;
    if (e.march) continue;   // 040: 遠い敵を近くへ移す決まりは、行進には効かせない
    if (e.flyT > 0) continue;   // 052: はね飛ばしの敵は移動しない (flyX/flyZ で飛ぶ)
    const dx = e.x - S.player.x, dz = e.z - S.player.z;
    const d = Math.hypot(dx, dz);
    if (d > 30) {
      e.x = S.player.x + (dx / d) * 20;
      e.z = S.player.z + (dz / d) * 20;
      ctx.stage.edge(ctx, e, e.r, true);
    }
  }
}
