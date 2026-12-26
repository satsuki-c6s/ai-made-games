// 回るスパナ: 1 秒に 200 度で回る。当たる半径 0.6。同じ敵には 0.4 秒に 1 度。
import { hit, pushFrom } from './common.js';
import { onSpanaHit } from '../fusions/kaminari.js';   // 089a: 雷スパナ (合体が無ければ何もしない)

const DEG = Math.PI / 180;

const SPANA = {
  id: 'spana', name: '回るスパナ',   // 回すだけなので first (待ち) は無い
  spin: 200, r: 0.6,
  count: [2, 3, 4, 5, 6], ring: [2.2, 2.4, 2.6, 2.9, 3.2],
  dmg: [12, 14, 18, 24, 32], push: 0.5,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    S.spanaAngle = (S.spanaAngle + SPANA.spin * DEG * dt) % (Math.PI * 2);
    const n = SPANA.count[lv - 1];
    const ring = SPANA.ring[lv - 1];
    const dmg = SPANA.dmg[lv - 1];
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (e.under) continue;   // 058: 地中の敵は当たらない
      if (e.spCd > 0) { e.spCd -= dt; continue; }
      for (let j = 0; j < n; j++) {
        const a = S.spanaAngle + (j * Math.PI * 2) / n;
        const hx = px + Math.cos(a) * ring, hz = pz + Math.sin(a) * ring;
        if (Math.hypot(e.x - hx, e.z - hz) <= SPANA.r + e.r) {
          hit(S, e, dmg, 'spana');
          e.spCd = 0.4;
          pushFrom(ctx, e, px, pz, SPANA.push);
          onSpanaHit(ctx, e, dt);   // 089a: 雷スパナ (合体が無ければ 1 行で終わる)
          break;
        }
      }
    }
  },
};

export default SPANA;