// 空の工事隊 (089b): 手伝いドローン + 落ちる鉄骨 の合体工具。
// 5 秒ごとに、主人公から 10 メートルの中で敵が一番多い所へ、
// 長い鉄骨 (長さ 9・はば 1.8) を落とす。向きは、その所と主人公を結ぶ線に直角。
// 0.7 秒の予告 (S.marks の band・味方の水色 friend: true)。
// 帯の中の敵は 170 減る (大物は 120)。S.beams2 = [{ x, z, a, t }]。
// 乱数は使わない (合体を取る前は計算は 1 字も変わらない)。
import { sfx } from '../data.js';
import { hit, inBand } from '../tools/common.js';
import { KINDS } from '../kinds/index.js';

// 数はここにまとめる (文の表と同じ)。
const T = {
  every: 5,      // 落とす間隔 (秒)
  scanR: 10,     // 主人公から見る輪の半径 (メートル)
  crowdR: 3,     // まわりの数を数える輪の半径 (メートル)
  maxScan: 40,   // 見る敵の上限 (体)
  len: 9,        // 鉄骨の長さ (メートル)
  width: 1.8,    // 鉄骨のはば (メートル)
  warn: 0.7,     // 予告の長さ (秒)
  dmg: 170,      // 帯の中の敵の減り
  bossDmg: 120,  // 大物の減り
};

// 主人公から 10 メートルの中の敵を 1 体ずつ見て (40 体まで)、
// まわり 3 メートルにいる数が一番多い敵の場所。敵がいなければ null。乱数は使わない。
function bestSpot(ctx) {
  const { S } = ctx;
  const px = S.player.x, pz = S.player.z;
  const es = S.enemies;
  let best = null, bestN = -1, seen = 0;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (e.hp <= 0) continue;
    const dx = e.x - px, dz = e.z - pz;
    if (dx * dx + dz * dz > T.scanR * T.scanR) continue;
    if (seen >= T.maxScan) break;
    seen++;
    let n = 0;
    for (let j = 0; j < es.length; j++) {
      const o = es[j];
      if (o.hp <= 0) continue;
      const ox = o.x - e.x, oz = o.z - e.z;
      if (ox * ox + oz * oz <= T.crowdR * T.crowdR) n++;
    }
    if (n > bestN) { bestN = n; best = e; }
  }
  return best;
}

export default {
  id: 'koujitai',
  name: '空の工事隊',
  needs: ['drone', 'tekkotsu'],
  tick(ctx, dt) {
    const { S } = ctx;
    const beams = (S.beams2 ??= []);   // 始めて使う時に作る (庭の S に始めから足さない)
    // 間隔。始めて使う時は 0 から数える (取った刻みに 1 本目)。
    if (ctx.cds.koujitai == null) ctx.cds.koujitai = 0;
    ctx.cds.koujitai -= dt;
    if (ctx.cds.koujitai <= 0) {
      ctx.cds.koujitai += T.every;
      const e = bestSpot(ctx);
      if (e != null) {
        const px = S.player.x, pz = S.player.z;
        // 主人公から鉄骨の所への線に直角な向き (-uz, ux)。
        const d = Math.hypot(e.x - px, e.z - pz);
        let dx, dz;
        if (d < 1e-4) { dx = 0; dz = 1; }   // まん中にいる時は北向き
        else { dx = -(e.z - pz) / d; dz = (e.x - px) / d; }
        const a = Math.atan2(dz, dx);
        const cos = Math.cos(a), sin = Math.sin(a);
        // 鉄骨は的のまん中。帯の始点は中心から長さの半分だけ戻った所。
        const sx = e.x - (cos * T.len) / 2, sz = e.z - (sin * T.len) / 2;
        // 予告 (味方の水色の帯)。
        S.marks.push({
          shape: 'band', x: sx, z: sz,
          x2: sx + cos * T.len, z2: sz + sin * T.len,
          w: T.width, t: 0, dur: T.warn, friend: true,
        });
        beams.push({ x: e.x, z: e.z, a, t: T.warn });
        sfx(S, 'bigbeam', 1, e.x, e.z);
      }
    }
    // 鉄骨の当たり。t が 0 になった刻みに 1 回だけ。
    const es = S.enemies;
    for (let i = beams.length - 1; i >= 0; i--) {
      const b = beams[i];
      b.t -= dt;
      if (b.t > 0) continue;
      beams.splice(i, 1);
      const cos = Math.cos(b.a), sin = Math.sin(b.a);
      const sx = b.x - (cos * T.len) / 2, sz = b.z - (sin * T.len) / 2;
      for (let j = 0; j < es.length; j++) {
        const e = es[j];
        if (e.hp <= 0) continue;
        if (!inBand(e, sx, sz, cos, sin, T.len, T.width)) continue;
        hit(S, e, KINDS[e.kind].boss ? T.bossDmg : T.dmg, 'koujitai');
      }
    }
  },
};