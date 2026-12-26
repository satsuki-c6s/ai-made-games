// モグ: 地面の下を進むロボ (058)。主人公の足もと (1.8) まで来ると、
// 土が 0.8 秒もり上がってから (床に半径 1.5 の円の印) 飛び出す。
// 下にいる間 (e.under = true) は、鉄骨 (tekkotsu) と爆発 (blast) のほかは
// 当たらない・ねらわない (工具・磁石・ポンプ・大波・フォークリフト・
// 触れた時の減りは全部見除ける。港では海へ落ちない。stages/port.js が見る)。
// st: dig (地中を進む) → rise (もり上がり 0.8 秒) → up (目を回して 3.0 秒)
//   → down (もぐる 0.5 秒) → dig。
// 同時にももり上がるモグは 4 体まで (多い時は dig で待つ)。
// 乱数は使わない (同じ種なら毎回同じ)。
import { sfx } from '../data.js';
import { guardHit } from '../items/helmet.js';

const DIG_V = 3.1;      // 地中を進む速さ
const RISE_D = 1.8;     // ももり始める間 (主人公との距離)
const RISE_T = 0.8;     // ももり上がりの秒
const RISE_MAX = 4;     // 同時にももり上がる数
const MARK_R = 1.5;     // 床の円の印の半径
const UP_T = 3.0;       // 目を回して歩く秒
const UP_V = 0.8;       // 目を回して歩く速さ
const DOWN_T = 0.5;     // もぐる秒
const DMG = 14;         // 飛び出した時の当たり

// 今 rise のモグの数を数える (dig で待つ為)。
function risingCount(S) {
  const es = S.enemies;
  let n = 0;
  for (let i = 0; i < es.length; i++) {
    if (es[i].kind === 'mogu' && es[i].st === 'rise') n++;
  }
  return n;
}

export default {
  id: 'mogu', name: 'モグ',
  hp: 55, r: 0.60, speed: 3.1, dmg: 0, screws: 2, points: 25,
  boss: false,                       // 大物でない
  move(ctx, e, dt) {
    const S = ctx.S;
    // 出た時 (spawnEnemy の st = 'walk') は dig から始める。
    if (e.st === 'walk') e.st = 'dig';
    const px = S.player.x, pz = S.player.z;
    if (e.st === 'dig') {
      // 地中: 主人公へまっすぐ進む (3.1)。ほかの敵と押し合わない
      // (separate が e.under を見る)。海へは落ちない (port.tick が見る)。
      e.under = true;
      const ddx = px - e.x, ddz = pz - e.z;
      const d = Math.hypot(ddx, ddz) || 1;
      e.x += (ddx / d) * DIG_V * dt;
      e.z += (ddz / d) * DIG_V * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      // 間が 1.8 より近くなったらもり上がり ( rise のモグが 4 体なら待つ)。
      if (d < RISE_D && risingCount(S) < RISE_MAX) {
        e.st = 'rise';
        e.stT = RISE_T;
        // 床に円の印 (半径 1.5。0.8 秒で消える。絵は view 側)。
        S.marks.push({ shape: 'circle', x: e.x, z: e.z, r: MARK_R, t: 0, dur: RISE_T });
      }
    } else if (e.st === 'rise') {
      // ももり上がり: 止まる (under のまま)。stT が 0 で飛び出す。
      e.stT -= dt;
      if (e.stT <= 0) {
        // 円の (半径 1.5) の中に主人公がいれば 14 減らす。
        // 「中」は触れた時と同じ (主人公の体も円の半径に足す: 1.5 + 0.45)。
        // ももり上がりは間 1.8 で始まるので、立ち止まった主人公は必ず当たる。
        // (無敵・鉄かぶと・フォークリフトの決まりは触れた時と同じ)。
        const d = Math.hypot(px - e.x, pz - e.z);
        if (d <= MARK_R + S.player.r && S.inv <= 0 && !S.ride && (S.freeze || 0) <= 0) {
          if (!guardHit(ctx)) { S.hp -= DMG; S.inv = 0.7; }
        }
        e.under = false;
        e.st = 'up';
        e.stT = UP_T;
        sfx(S, 'popup', 1, e.x, e.z);
      }
    } else if (e.st === 'up') {
      // 目を回して、ゆっくり歩く (0.8)。工具が当たる。触れても減らない (dmg 0)。
      e.stT -= dt;
      const ddx = px - e.x, ddz = pz - e.z;
      const d = Math.hypot(ddx, ddz) || 1;
      e.x += (ddx / d) * UP_V * dt;
      e.z += (ddz / d) * UP_V * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      if (e.stT <= 0) { e.st = 'down'; e.stT = DOWN_T; }
    } else {
      // down: 止まって、もぐる。stT が 0.25 より小さくなったら under。
      e.stT -= dt;
      if (e.stT < 0.25) e.under = true;
      if (e.stT <= 0) e.st = 'dig';
    }
  },
};