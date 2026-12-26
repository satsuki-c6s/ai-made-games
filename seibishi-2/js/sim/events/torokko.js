// 暴走トロッコ (087b): 丸い線路の上を、トロッコ 5 両がぐるぐる回る出来事。輪の中は安全。
// 数の表:
//   warn 2・dur 12 | prep: S.torokko = { x, z, r: 7.5, a, n: 5, on: false }
//     まん中 = その時の主人公。輪が場のふちから 1.5 メートルより内側に全部入るように
//     まん中を動かす (clamp)。a は乱数。start で on = true。終わりに S.torokko = null。
//   tick: a += 1.5 × dt。i 両目 (0〜4) の場所 = 角度 a - 0.26 × i の、線路の上。
//   当たり: 1 両のまん中との間が 1.1 + e.r より近い
//     普通の敵 200 (hit)・大物 80 (0.8 秒に 1 回・e.tkCd)
//     主人公 1.4 より近い → hurtPlayer(ctx, 14) (0.8 秒に 1 回・S.event.pCd) と
//     輪のまん中の方へ 1.5 メートル押す。
//   0.5 秒ごとに、先頭の 1 両から、輪の内側 1.5 メートルの所へねじ 1 つ (dropScrew)。
//   sfx 'torokko' (js/audio-torokko.js) を 0.4 秒ごと。
//   送風口の上も、そのまま通る (何も起きない)。
// S.torokko は prep の時に作る (庭の S には足さない)。
import { clamp, sfx } from '../data.js';
import { hurtPlayer } from '../hurt.js';
import { dropScrew } from '../kills.js';
import { hit } from '../tools/common.js';
import { isBoss } from '../kinds/roles.js';

const WARN = 2;           // 予告の秒数 (ev.t はここから数える)
const DUR = 12;           // 出来事の長さ (秒)
const R = 7.5;            // 線路の輪の半径 (メートル)
const EDGE = 1.5;         // 輪と場のふちのあいだの余白 (メートル)
const N = 5;              // トロッコの数 (両)
const SPIN = 1.5;         // a の増え方 (1 秒に 1.5 ラジアン)
const GAP_A = 0.26;       // 両と両の角度の差 (ラジアン)
const E_D = 1.1;          // 当たり: 両のまん中からの距離 (+ e.r)
const E_DMG = 200;        // 普通の敵の減り
const B_DMG = 80;         // 大物の減り
const B_CD = 0.8;         // 大物の当たり間隔 (秒)
const P_D = 1.4;          // 主人公の当たり (両のまん中から)
const P_DMG = 14;         // 主人公の減り
const P_CD = 0.8;         // 主人公の当たり間隔 (秒)
const P_PUSH = 1.5;       // 主人公を輪のまん中の方へ押す距離 (メートル)
const SCREW_EVERY = 0.5;  // ねじを落とす間隔 (秒)
const SCREW_IN = 1.5;     // 落とす所: 輪の内側この距離 (半径 r - 1.5)
const SND_EVERY = 0.4;    // 音の間隔 (秒)

export default {
  id: 'torokko', name: '暴走トロッコ', warn: WARN, dur: DUR,
  prep(ctx, ev) {
    const { S, rng, stage } = ctx;
    // まん中 = その時の主人公。輪がふちから 1.5 メートルより内側に全部入る様に動かす。
    const lx = stage.half.x - R - EDGE;
    const lz = stage.half.z - R - EDGE;
    S.torokko = {
      x: clamp(S.player.x, -lx, lx),
      z: clamp(S.player.z, -lz, lz),
      r: R, a: rng() * Math.PI * 2, n: N, on: false,
    };
  },
  start(ctx, ev) {
    const T = ctx.S.torokko;
    if (T) T.on = true;
    ev.pCd = 0;    // 主人公の当たり間隔
    ev.scr = SCREW_EVERY;   // ねじを落とすまで
    ev.snd = 0;    // 音はすぐ 1 回
  },
  tick(ctx, ev, dt) {
    const { S, stage } = ctx;
    const T = S.torokko;
    if (!T || !T.on) return;
    T.a += SPIN * dt;
    // 5 両の場所と、普通の敵・大物の当たり。
    for (let i = 0; i < T.n; i++) {
      const ang = T.a - GAP_A * i;
      const cx = T.x + Math.cos(ang) * T.r;
      const cz = T.z + Math.sin(ang) * T.r;
      for (let j = 0; j < S.enemies.length; j++) {
        const e = S.enemies[j];
        const dx = e.x - cx, dz = e.z - cz;
        const rr = E_D + e.r;
        if (dx * dx + dz * dz > rr * rr) continue;
        if (isBoss(e.kind)) {
          // 大物: 0.8 秒に 1 回 (e.tkCd)。
          if (e.tkCd > 0) continue;
          hit(S, e, B_DMG, 'torokko');
          e.tkCd = B_CD;
        } else {
          hit(S, e, E_DMG, 'torokko');
        }
      }
    }
    // 大物の当たり間隔を減らす。
    for (let j = 0; j < S.enemies.length; j++) {
      const e = S.enemies[j];
      if (e.tkCd > 0) e.tkCd -= dt;
    }
    // 主人公: 1.4 より近い → 0.8 秒に 1 回、減って輪のまん中の方へ 1.5 メートル。
    const p = S.player;
    if (ev.pCd > 0) ev.pCd -= dt;
    if (ev.pCd <= 0) {
      for (let i = 0; i < T.n; i++) {
        const ang = T.a - GAP_A * i;
        const cx = T.x + Math.cos(ang) * T.r;
        const cz = T.z + Math.sin(ang) * T.r;
        const dx = p.x - cx, dz = p.z - cz;
        if (dx * dx + dz * dz >= P_D * P_D) continue;
        ev.pCd = P_CD;
        hurtPlayer(ctx, P_DMG);
        const mx = T.x - p.x, mz = T.z - p.z;
        const d = Math.hypot(mx, mz) || 1;
        p.x += (mx / d) * P_PUSH;
        p.z += (mz / d) * P_PUSH;
        if (stage.edge) stage.edge(ctx, p, p.r, false);
        break;
      }
    }
    // 0.5 秒ごとに、先頭の 1 両から、輪の内側 1.5 メートルの所へねじ 1 つ。
    ev.scr -= dt;
    if (ev.scr <= 0) {
      ev.scr += SCREW_EVERY;
      const sx = T.x + Math.cos(T.a) * (T.r - SCREW_IN);
      const sz = T.z + Math.sin(T.a) * (T.r - SCREW_IN);
      dropScrew(ctx, sx, sz, 1);
    }
    // 音: 0.4 秒ごと (先頭の両の場所)。
    ev.snd -= dt;
    if (ev.snd <= 0) {
      ev.snd += SND_EVERY;
      sfx(S, 'torokko', 1, T.x + Math.cos(T.a) * T.r, T.z + Math.sin(T.a) * T.r);
    }
  },
  end(ctx, ev) {
    ctx.S.torokko = null;
  },
};