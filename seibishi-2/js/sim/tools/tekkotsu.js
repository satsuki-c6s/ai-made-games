// 落ちる鉄骨: 10 以内の敵をでたらめに選び(狙いは敵のまん中)、
// 影を出して 0.5 秒後に落とす。円の中の敵全部に当たる。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は従来と同じ)。
import { sfx } from '../data.js';
import { wait } from './index.js';
import { hit } from './common.js';
import { KINDS } from '../kinds/index.js';

// A14 3 周目: cand は使い回し (選ぶ時の新品の配列だった物をモジュール定数に)。
const candArr = [];

const TEKKOTSU = {
  id: 'tekkotsu', name: '落ちる鉄骨', first: 1.5,
  range: 10,
  dmg: [40, 50, 62, 78, 95], gap: [2.8, 2.6, 2.4, 2.2, 2],
  count: [1, 2, 2, 3, 4], cr: [2, 2, 2.3, 2.4, 2.6], push: 0.6,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    if (!wait(ctx, TEKKOTSU, dt)) return;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    candArr.length = 0;
    const cand = candArr;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (Math.hypot(e.x - px, e.z - pz) <= TEKKOTSU.range) cand.push(e);
    }
    if (cand.length > 0) {
      ctx.cds[TEKKOTSU.id] = TEKKOTSU.gap[lv - 1];
      const n = Math.min(TEKKOTSU.count[lv - 1], cand.length);
      // でたらめに n 体選ぶ(種つきの乱数。部分 shuffle)。
      for (let i = cand.length - 1; i > 0; i--) {
        const j = Math.floor(ctx.rng() * (i + 1));
        [cand[i], cand[j]] = [cand[j], cand[i]];
      }
      const cr = TEKKOTSU.cr[lv - 1];
      for (let i = 0; i < n; i++) {
        S.drops.push({ x: cand[i].x, z: cand[i].z, t: 0.5, r: cr, dmg: TEKKOTSU.dmg[lv - 1] });
      }
    }
  },

  // 落ちた鉄骨の当たりと土けむり (0 段でも、落ちている分は当たる)。
  idle(ctx, dt) {
    const S = ctx.S;
    const es = S.enemies;
    if (S.tools.tekkotsu === 0 && S.drops.length > 0) {
      S.drops.length = 0;   // 工具が無いら残った狙いは消す
    }
    for (let i = S.drops.length - 1; i >= 0; i--) {
      const d = S.drops[i];
      d.t -= dt;
      if (d.t > 0) continue;
      S.drops.splice(i, 1);
      // A14 3 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
      for (let j = 0; j < es.length; j++) {
        const e = es[j];
        if (e.hp <= 0) continue;
        const dist = Math.hypot(e.x - d.x, e.z - d.z);
        if (dist > d.r + e.r) continue;   // 「当たる」は敵の半径の分も入れる
        hit(S, e, d.dmg, 'tekkotsu');
        if (KINDS[e.kind].boss) continue;   // 大物 2 種は押されない
        // 押し 0.6: 落ちた所から遠ざかる。
        const ux = dist > 1e-4 ? (e.x - d.x) / dist : 1;
        const uz = dist > 1e-4 ? (e.z - d.z) / dist : 0;
        e.x += ux * TEKKOTSU.push;
        e.z += uz * TEKKOTSU.push;
        ctx.stage.edge(ctx, e, e.r, true);
      }
      S.dust.push({ x: d.x, z: d.z, r: d.r, t: 0.35 });   // 土けむり(絵用)
      S.shakeT = 0.1;                                      // 画面が 0.1 秒ゆれる(絵用)
      sfx(S, 'zun', 0, d.x, d.z);                         // 重い「ズン」(落ちた所の位置)
    }
    if (S.dust.length > 8) S.dust.splice(0, S.dust.length - 8);
    for (let i = S.dust.length - 1; i >= 0; i--) {
      if ((S.dust[i].t -= dt) <= 0) S.dust.splice(i, 1);
    }
  },
};

export default TEKKOTSU;