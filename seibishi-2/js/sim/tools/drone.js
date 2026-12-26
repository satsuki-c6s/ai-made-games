// 手伝いドローン: 16 の向きのうち、帯の中の敵が一番多い向きから出す。
import { wait } from './index.js';
import { hit, pushFrom, inBand } from './common.js';

// A14 3 周目: counts/alive/angles/used は使い回し (毎コマ新品だった物をモジュール定数に)。
const counts16 = new Array(16).fill(0);
const aliveArr = [];
const anglesArr = [];
const usedDrone = new Set();

const DRONE = {
  id: 'drone', name: '手伝いドローン', first: 1,
  len: [9, 9, 10, 11, 12], width: [1.2, 1.4, 1.6, 1.8, 2],
  beams: [1, 1, 2, 2, 3],
  dmg: [20, 28, 34, 46, 60], gap: [2, 1.8, 1.7, 1.5, 1.3], push: 0.2,

  tick(ctx, lv, dt) {
    const S = ctx.S;
    if (!wait(ctx, DRONE, dt)) return;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    const beams = DRONE.beams[lv - 1];
    const len = DRONE.len[lv - 1];
    const width = DRONE.width[lv - 1];
    const dmg = DRONE.dmg[lv - 1];
    const STEP = Math.PI / 8;   // 22.5 度
    // 16 の向きそれぞれで帯の中の敵を数える。
    counts16.fill(0);
    aliveArr.length = 0;
    const counts = counts16;
    const alive = aliveArr;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.hp <= 0) continue;
      if (e.under) continue;   // 058: 地中の敵は数えない・当たらない
      alive.push(e);
      const ang = Math.atan2(e.z - pz, e.x - px);
      const dist = Math.hypot(e.x - px, e.z - pz);
      for (let k = 0; k < 16; k++) {
        const rel = ang - k * STEP;
        const t = dist * Math.cos(rel);
        if (t < -e.r || t > len + e.r) continue;
        if (Math.abs(dist * Math.sin(rel)) <= width / 2 + e.r) counts[k]++;
      }
    }
    let best = 0;
    for (let k = 1; k < 16; k++) if (counts[k] > counts[best]) best = k;
    // 届く所に敵がいない時は待ち、来たらすぐ出す。
    if (counts[best] > 0) {
      // 光が 2 本・3 本の時は、一番多い向きから等しい角度(22.5 度)に分ける。
      // droneFx.angles は view が同じコマに読むので中身は従来と同じ。次の fired で作り直される。
      anglesArr.length = 0;
      const angles = anglesArr;
      for (let i = 0; i < beams; i++) angles.push(best * STEP + (i - (beams - 1) / 2) * STEP);
      // 帯の敵全部に当たる(1 体に 1 度だけ)。
      usedDrone.clear();
      for (let bi = 0; bi < angles.length; bi++) {
        const a = angles[bi];
        const cosA = Math.cos(a), sinA = Math.sin(a);
        for (let i = 0; i < alive.length; i++) {
          const e = alive[i];
          if (usedDrone.has(e.id) || !inBand(e, px, pz, cosA, sinA, len, width)) continue;
          usedDrone.add(e.id);
          hit(S, e, dmg, 'drone');
          pushFrom(ctx, e, px, pz, DRONE.push);
        }
      }
      S.droneFx = { angles, len, width, t: 0.15 };   // 帯は 0.15 秒(絵用)
      ctx.cds[DRONE.id] = DRONE.gap[lv - 1];
    }
  },

  // 出した後の帯を消す計算。
  idle(ctx, dt) {
    const S = ctx.S;
    if (S.droneFx && (S.droneFx.t -= dt) <= 0) S.droneFx = null;
  },
};

export default DRONE;