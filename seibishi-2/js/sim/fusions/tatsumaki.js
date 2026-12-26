// ねじの竜巻 (089): ねじ飛ばし + 大きな磁石 の合体工具。
// 6 秒ごとに 1 本。主人公から、敵の一番多い向き (8 方向・12 メートルの中の数) へ
// 1 秒 5 メートルで 3.5 秒進む (S.twisters = [{ x, z, dx, dz, t }])。
// まん中から 4.2 メートルの普通の敵を 1 秒 5 メートルで引きよせる。
// 2.4 メートルの中の敵は 0.2 秒ごとに 14 減る (大物も)。
// 通った所の床のねじは主人公へ飛ぶ (pull = true。吸い寄せ缶と同じ動き)。
import { sfx } from '../data.js';
import { hit } from '../tools/common.js';
import { KINDS } from '../kinds/index.js';

// 数はここにまとめる (文の表と同じ)。
const T = {
  every: 6,        // 出す間隔 (秒)
  speed: 5,        // 進む速さ (メートル/秒)
  life: 3.5,       // 進む長さ (秒)
  scanR: 12,       // 向きを数える輪の半径 (メートル)
  pullR: 4.2,      // 引きよせる輪の半径 (メートル)
  pullV: 5,        // 引きよせる速さ (メートル/秒)
  hurtR: 2.4,      // 当たる輪の半径 (メートル)
  dmg: 14,         // 当たる時の減り
  hurtEvery: 0.2,  // 当たる間隔 (秒)
  screwR: 1.6,     // 床のねじが飛ぶ輪の半径 (メートル)
};

// 8 つの向き (まん中から外へ。斜めも同じ速さ)。
const DIRS = [];
for (let i = 0; i < 8; i++) {
  const a = (i * Math.PI) / 4;
  DIRS.push([Math.cos(a), Math.sin(a)]);
}
const COS_HALF = Math.cos(Math.PI / 8);   // 1 方向のがり 22.5 度

// 主人公から 12 メートルの中の敵を 8 方向へ数えて、一番多い向きの単位ベクトル。
// 敵が無ければ東 (1, 0)。乱数は使わない。
function bestDir(ctx) {
  const { S } = ctx;
  const px = S.player.x, pz = S.player.z;
  const counts = [0, 0, 0, 0, 0, 0, 0, 0];
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    const dx = e.x - px, dz = e.z - pz;
    if (dx * dx + dz * dz > T.scanR * T.scanR) continue;
    const d = Math.hypot(dx, dz) || 1;
    for (let k = 0; k < 8; k++) {
      if ((dx * DIRS[k][0] + dz * DIRS[k][1]) / d >= COS_HALF) counts[k]++;
    }
  }
  let best = 0;
  for (let k = 1; k < 8; k++) if (counts[k] > counts[best]) best = k;
  return DIRS[best];
}

export default {
  id: 'tatsumaki',
  name: 'ねじの竜巻',
  needs: ['neji', 'jisyaku'],
  tick(ctx, dt) {
    const { S } = ctx;
    const tws = (S.twisters ??= []);   // 始めて使う時に作る (庭の S に始めから足さない)
    // 間隔。始めて使う時は 0 から数える (取った刻みに 1 本目)。
    if (ctx.cds.tatsumaki == null) ctx.cds.tatsumaki = 0;
    ctx.cds.tatsumaki -= dt;
    if (ctx.cds.tatsumaki <= 0) {
      ctx.cds.tatsumaki += T.every;
      const dir = bestDir(ctx);
      const px = S.player.x, pz = S.player.z;
      tws.push({ x: px, z: pz, dx: dir[0], dz: dir[1], t: T.life });
      sfx(S, 'twister', 1, px, pz);
    }
    const es = S.enemies;
    const scs = S.screws;
    for (let i = tws.length - 1; i >= 0; i--) {
      const tw = tws[i];
      tw.t -= dt;
      tw.x += tw.dx * T.speed * dt;
      tw.z += tw.dz * T.speed * dt;
      if (tw.t <= 0) { tws.splice(i, 1); continue; }
      // 引きよせ (普通の敵だけ) と 当たり (大物も)。
      for (let j = 0; j < es.length; j++) {
        const e = es[j];
        const ex = e.x - tw.x, ez = e.z - tw.z;
        const d2 = ex * ex + ez * ez;
        if (d2 > T.pullR * T.pullR) continue;
        const d = Math.sqrt(d2) || 1;
        if (!KINDS[e.kind].boss) {
          e.x -= (ex / d) * T.pullV * dt;
          e.z -= (ez / d) * T.pullV * dt;
        }
        if (d <= T.hurtR) {
          if (e.twT == null) e.twT = 0;   // 敵の当たる間隔の覚え (始めて使う時に作る)
          e.twT -= dt;
          if (e.twT <= 0) { e.twT = T.hurtEvery; hit(S, e, T.dmg, 'tatsumaki'); }
        }
      }
      // 通った所の床のねじは主人公へ飛ぶ。
      for (let j = 0; j < scs.length; j++) {
        const sc = scs[j];
        const sx = sc.x - tw.x, sz = sc.z - tw.z;
        if (sx * sx + sz * sz <= T.screwR * T.screwR) sc.pull = true;
      }
    }
  },
};