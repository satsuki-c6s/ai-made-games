// ビス (056): はなれた所で止まり、赤い帯で 0.8 秒ねらってから、口からびょうを
// 1 つ飛ばすロボ。びょうは js/sim/rivets.js (ほかの敵にも当たる)。
// walk: 主人公との間が 8.5 より遠ければ近づく。5.5 より近ければうしろへ下がる
//   (1.6 の速さ)。5.5〜8.5 で、画面に見える所 (主人公から左右 11.5・奥 9.5・
//   手前 5.5 の中) にいて、aim のビスが 5 体より少なければ aim になる。
// aim: 止まる。e.ax・e.az = 主人公への向き (残り 0.25 秒からは向きを変えない)。
//   床に幅 0.6・長さ 13 の赤い帯の印を置く (大物の突っこむ印と同じ口)。
//   stT が 0 でびょうを飛ばして rest (stT 2.2)。
// rest: その場で 0.6 秒止まり、その後は瞄準の向きに垂直な横へ歩く (1.4)。
//   stT が 0 で walk。
// 港 (port) の extra だけが出る。庭 (yard) の計算は変えない。
import { KINDS } from './index.js';
import { clamp } from '../data.js';
import { fireRivet } from '../rivets.js';

// 056: 数の表。後でこの数だけ直せる様に、ファイルの始めにまとめる。
const B = {
  far: 8.5,          // これより遠ければ近づく
  near: 5.5,         // これより近ければうしろへ下がる
  retreat: 1.6,      // うしろへ下がる速さ
  side: 1.4,         // rest の横歩みの速さ
  boxX: 11.5,        // 画面に見える所: 主人公から左右
  boxBack: 9.5,      // 画面に見える所: 奥 (-z)
  boxFront: 5.5,     // 画面に見える所: 手前 (+z)
  aimT: 0.8,         // ねらう時間 (秒)
  lockT: 0.25,       // この秒から向きを変えない
  restT: 2.2,        // rest の全体 (秒)
  restStand: 0.6,    // rest の最初、その場で止まる秒
  bandW: 0.6,        // 床の帯の幅
  bandLen: 13,       // 床の帯の長さ
  maxAim: 5,         // いま aim のビスがこれより少なければねらう
};

export default {
  id: 'bis', name: 'ビス',
  hp: 45, r: 0.55, speed: 2.3, dmg: 6, screws: 2, points: 25,
  boss: false,
  move(ctx, e, dt) {
    // 031: 港の波に押されている間 (pushT > 0) は行動しない (波が運ぶ)。
    // 036: 押し出しポンプに押されている間 (jetT > 0) も同じ。
    if (e.pushT > 0 || e.jetT > 0) return;
    const S = ctx.S;
    const px = S.player.x, pz = S.player.z;
    const ddx = px - e.x, ddz = pz - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    if (e.st === 'walk') {
      const sp = KINDS.bis.speed * (1 - (e.slowFrac || 0));
      if (d > B.far) {
        e.x += (ddx / d) * sp * dt;
        e.z += (ddz / d) * sp * dt;
        ctx.stage.edge(ctx, e, e.r, true);
      } else if (d < B.near) {
        // うしろへ下がる (磁石の遅くするは掛けない)。
        e.x -= (ddx / d) * B.retreat * dt;
        e.z -= (ddz / d) * B.retreat * dt;
        ctx.stage.edge(ctx, e, e.r, true);
      } else {
        // 5.5〜8.5: 画面に見える所 (奥は -z・手前は +z) にいてもどる。
        e.x = clamp(e.x, px - B.boxX, px + B.boxX);
        e.z = clamp(e.z, pz - B.boxBack, pz + B.boxFront);
        ctx.stage.edge(ctx, e, e.r, true);
        // いま aim のビスが 5 体より少なければ、ねらいはじめる。
        let n = 0;
        const es = S.enemies;
        for (let i = 0; i < es.length; i++) {
          if (es[i].kind === 'bis' && es[i].st === 'aim') n++;
        }
        if (n < B.maxAim) { e.st = 'aim'; e.stT = B.aimT; e.mark = null; }
      }
    } else if (e.st === 'aim') {
      e.stT -= dt;
      if (e.stT > B.lockT) {
        // 残り 0.25 秒からは、向きを変えない。
        e.ax = ddx / d; e.az = ddz / d;
        // 床の赤い帯の印 (大物の突っこむ印と同じ口: 幅 0.6・長さ 13)。
        if (e.mark == null) {
          e.mark = {
            shape: 'band', x: e.x, z: e.z,
            x2: e.x + e.ax * B.bandLen, z2: e.z + e.az * B.bandLen,
            w: B.bandW, t: 0, dur: B.aimT,
          };
          S.marks.push(e.mark);
        } else {
          e.mark.x = e.x; e.mark.z = e.z;
          e.mark.x2 = e.x + e.ax * B.bandLen;
          e.mark.z2 = e.z + e.az * B.bandLen;
        }
      }
      if (e.stT <= 0) {
        fireRivet(ctx, e);
        e.mark = null;
        e.st = 'rest'; e.stT = B.restT;
      }
    } else {
      // rest: 0.6 秒その場で止まり、その後は瞄準の向きに垂直な横へ歩く。
      e.stT -= dt;
      if (e.stT <= B.restT - B.restStand) {
        const sp = B.side * (1 - (e.slowFrac || 0));
        e.x += -e.az * sp * dt;
        e.z += e.ax * sp * dt;
        ctx.stage.edge(ctx, e, e.r, true);
      }
      if (e.stT <= 0) e.st = 'walk';
    }
  },
};