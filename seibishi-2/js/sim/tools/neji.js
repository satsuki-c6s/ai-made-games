// ねじ飛ばし: 11 以内の一番近い敵へ投げる。2 本目からは 8 度ずつ開く。
// 「当たる」「以内」は敵の半径の分も入れて決める。
// 005: 場の外は ctx.stage から読む (庭は従来と同じ)。
import { wait } from './index.js';
import { hit, pushFrom } from './common.js';

const DEG = Math.PI / 180;

const NEJI = {
  id: 'neji', name: 'ねじ飛ばし', first: 0.3,   // first = 手に入れてから 1 回目までの待ち (秒)
  range: 11, speed: 16, r: 0.25, life: 0.9,
  dmg: [10, 12, 12, 14, 16], gap: [0.55, 0.5, 0.5, 0.45, 0.42],
  count: [1, 1, 2, 2, 3], hits: [1, 2, 2, 3, 3], push: 0.25,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    if (!wait(ctx, NEJI, dt)) return;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    let best = null, bd = Infinity;
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      // 058: 地中の敵 (e.under) はねらわない (鉄骨と爆発以外は当たらない)。
      if (e.under) continue;
      const d = Math.hypot(e.x - px, e.z - pz) - e.r;
      if (d <= NEJI.range && d < bd) { bd = d; best = e; }
    }
    if (best) {
      // 届く所に敵がいない時は待ち、来たらすぐ出す。
      ctx.cds[NEJI.id] = NEJI.gap[lv - 1];
      const n = NEJI.count[lv - 1];
      const base = Math.atan2(best.z - pz, best.x - px);
      for (let i = 0; i < n; i++) {
        const a = base + (i - (n - 1) / 2) * (8 * DEG);
        S.shots.push({
          x: px, z: pz,
          vx: Math.cos(a) * NEJI.speed, vz: Math.sin(a) * NEJI.speed,
          r: NEJI.r, dmg: NEJI.dmg[lv - 1],
          life: NEJI.life, left: NEJI.hits[lv - 1], src: 'neji',
        });
      }
    }
  },

  // 飛ぶねじの動きと当たり (0 段でも、空を飛んでいる分は動き続ける)。
  idle(ctx, dt) {
    const S = ctx.S;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    for (let i = S.shots.length - 1; i >= 0; i--) {
      const s = S.shots[i];
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      let dead = s.life <= 0 || Math.abs(s.x) > ctx.stage.half.x || Math.abs(s.z) > ctx.stage.half.z;
      if (!dead) {
        for (let j = 0; j < es.length; j++) {
          const e = es[j];
          if (e.hp <= 0) continue;
          if (e.under) continue;   // 058: 地中の敵は当たらない
          if (Math.hypot(e.x - s.x, e.z - s.z) <= s.r + e.r) {
            hit(S, e, s.dmg, 'neji');
            pushFrom(ctx, e, px, pz, NEJI.push);
            if (--s.left <= 0) { dead = true; break; }
          }
        }
      }
      if (dead) S.shots.splice(i, 1);
    }
  },
};

export default NEJI;