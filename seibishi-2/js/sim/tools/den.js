// 電撃: 9 以内の一番近い敵から、4 以内のまだ当たっていない敵へ次々に移る。
import { wait } from './index.js';
import { hit } from './common.js';

// A14 3 周目: used は使い回しの Set (clear してまた使う)。
const usedDen = new Set();

const DEN = {
  id: 'den', name: '電撃', first: 1,
  range: 9, jump: 4,
  dmg: [15, 20, 25, 32, 40], gap: [1.5, 1.4, 1.3, 1.1, 0.9],
  hits: [4, 6, 8, 10, 13], push: 0,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    if (!wait(ctx, DEN, dt)) return;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    let first = null, bd = Infinity;
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (e.under) continue;   // 058: 地中の敵はねらわない
      const d = Math.hypot(e.x - px, e.z - pz) - e.r;
      if (d <= DEN.range && d < bd) { bd = d; first = e; }
    }
    if (first) {
      ctx.cds[DEN.id] = DEN.gap[lv - 1];
      const hits = DEN.hits[lv - 1];
      const dmg = DEN.dmg[lv - 1];
      // pts は S.denFx に残るので新品のまま (view が読む)。
      usedDen.clear();
      usedDen.add(first.id);
      const pts = [[px, pz], [first.x, first.z]];
      hit(S, first, dmg, 'den');
      let cur = first;
      for (let h = 1; h < hits; h++) {
        let next = null, nd = Infinity;
        for (let i = 0; i < es.length; i++) {
          const e = es[i];
          if (e.hp <= 0 || usedDen.has(e.id)) continue;
          if (e.under) continue;   // 058: 地中の敵はねらわない
          const d = Math.hypot(e.x - cur.x, e.z - cur.z) - e.r;
          if (d <= DEN.jump && d < nd) { nd = d; next = e; }
        }
        if (!next) break;
        usedDen.add(next.id);
        hit(S, next, dmg, 'den');
        pts.push([next.x, next.z]);
        cur = next;
      }
      S.denFx = { pts, t: 0.12, seed: ++S.fxSeed };   // 光は 0.12 秒(絵用)
    }
  },

  // 出した後の光を消す計算。
  idle(ctx, dt) {
    const S = ctx.S;
    if (S.denFx && (S.denFx.t -= dt) <= 0) S.denFx = null;
  },
};

export default DEN;