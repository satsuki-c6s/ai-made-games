// 大きな磁石: 輪の中の敵を遅くし、1 秒ごとに輪の中の敵全部に当たる。
import { wait } from './index.js';
import { hit } from './common.js';
import { KINDS } from '../kinds/index.js';

const JISYAKU = {
  id: 'jisyaku', name: '大きな磁石', first: 1,
  ring: [3, 3.8, 4.6, 5.4, 6.4], slow: [0.15, 0.2, 0.25, 0.3, 0.35],
  dmg: [3, 5, 8, 12, 18], push: 0,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    const ring = JISYAKU.ring[lv - 1];
    const slow = JISYAKU.slow[lv - 1];
    const dmg = JISYAKU.dmg[lv - 1];
    // 遅くする(大物 2 種は磁石で遅くならない)。e.slowFrac は敵の動きの計算が使う。
    // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) { e.slowFrac = 0; continue; }
      const inRing = Math.hypot(e.x - px, e.z - pz) <= ring + e.r;
      // 058: 地中の敵 (e.under) は磁石で遅くならない。
      e.slowFrac = inRing && !KINDS[e.kind].boss && !e.under ? slow : 0;
    }
    if (!wait(ctx, JISYAKU, dt)) return;
    let any = false;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (e.under) continue;   // 058: 地中の敵は当たらない
      if (Math.hypot(e.x - px, e.z - pz) <= ring + e.r) {
        hit(S, e, dmg, 'jisyaku');
        any = true;
      }
    }
    if (any) {
      ctx.cds[JISYAKU.id] = 1;             // 1 秒ごとに当たる
      S.magFx = { t: 1 };                  // 輪が広がる目印(絵用)
    } else {
      ctx.cds[JISYAKU.id] = 0;             // 敵がいない時は待ち、来たらすぐ出す
    }
  },

  // 輪の広がりを目印を消す計算。
  idle(ctx, dt) {
    const S = ctx.S;
    if (S.magFx && (S.magFx.t -= dt) <= 0) S.magFx = null;
  },
};

export default JISYAKU;