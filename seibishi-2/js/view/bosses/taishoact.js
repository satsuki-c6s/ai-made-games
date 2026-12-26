// コンテナ大将の行動の絵 (066): 投げる・落ちた所・すべる。
// js/view/bosses/taisho.js の draw が毎コマ呼ぶ。計算は js/sim/kinds/taisho.js。
//   throw: 両手で頭の上に箱を持ち上げ (0.30 秒)、0.75 秒で上へ投げる。
//     e.aim の 3 か所に箱の影 (だんだん濃く大きくなる) と落ちる箱
//     (上 14 メートルから 0.25 秒)。落ちた所に土けむりと白い輪。
//   slide: 片手で箱を床に置いて、ボウリングのように押し出す。
//     箱は火花 (黄) と土けむりを引いてすべる。
import { TAISHO } from '../../sim/kinds/taisho.js';
import { TAU, FALL_N } from './taishoparts.js';
import { putDust, putSpark } from './taishofx.js';

const THROW_UP = 0.75 / TAISHO.throwT;    // 上へ投げる終わり (u。0.75 秒)
const LIFT_UP = 0.30 / TAISHO.throwT;    // 持ち上げの終わり (u。0.30 秒)
const FALL_U = 1 - 0.25 / TAISHO.throwT; // 落ち始める u (上 14 メートル・0.25 秒)

// 投げる: 腕は -2.6 まで上がる。持つ箱は頭の上へ現れ、上へ飛んでいく。
// 影と落ちる箱は e.aim の 3 か所。
export function actThrow(b, e, r) {
  const u = Math.min(1, Math.max(0, 1 - e.stT / TAISHO.throwT));
  const aim = e.aim;
  const lift = u < LIFT_UP ? u / LIFT_UP : 1;
  for (let i = 0; i < 2; i++) {
    b.arms[i].rotation.x = -2.6 * lift;
    b.arms[i].rotation.z = 0;
  }
  // 持つ箱: 持ち上げの間に頭の上へ現れ、投げる時に上へ飛んでいく。
  if (u >= LIFT_UP * 0.6 && u < THROW_UP) {
    b.thrown.visible = true;
    const cs = Math.cos(b.root.rotation.y), sn = Math.sin(b.root.rotation.y);
    b.thrown.position.set(e.x + 0.2 * sn * r, 2.9 * r, e.z + 0.2 * cs * r);
    if (u > 0.45) {   // 上へ投げる (画面の上へ飛んでいく)
      const v = (u - 0.45) / (THROW_UP - 0.45);
      b.thrown.position.y += v * v * 16 * r;
    }
  } else {
    b.thrown.visible = false;
  }
  // 影と落ちる箱。
  for (let i = 0; i < FALL_N && i < aim.length; i++) {
    const sh = b.shadows[i];
    sh.visible = true;
    sh.position.set(aim[i][0], 0.05, aim[i][1]);
    const ss = 2.6 * (0.55 + 0.45 * u);
    sh.scale.set(ss, 1, ss);
    sh.material.opacity = 0.12 + 0.30 * u;
    const fb = b.fall[i];
    if (u >= FALL_U) {
      const w = (u - FALL_U) / (1 - FALL_U);
      fb.visible = true;
      fb.position.set(aim[i][0], 1.0 + 13 * (1 - w * w), aim[i][1]);
    } else {
      fb.visible = false;
    }
  }
  b.throwPrev = 'throw';
}

// 落ちた所: 投げた直後 (throw → walk の刻み) に土けむりを上げ、
// 白い輪を 0.5 秒広げて消す。
export function actLand(b, e, now, r) {
  if (b.throwPrev === 'throw' && e.aim) {
    b.throwPrev = '';
    b.landAim = e.aim;
    b.landT0 = now;
    for (let i = 0; i < b.landAim.length; i++) {
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU + i;
        putDust(b, now, b.landAim[i][0], 0.2, b.landAim[i][1],
          Math.cos(a) * 1.6, 2.2 + (k % 3) * 0.5);
      }
    }
  }
  if (b.landT0 > 0) {
    const v = (now - b.landT0) / 0.5;
    if (v < 1 && b.landAim) {
      for (let i = 0; i < 3; i++) {
        const rg = b.landRings[i];
        rg.visible = true;
        rg.position.set(b.landAim[i][0], 0.03, b.landAim[i][1]);
        const rs = r * (1.1 + 1.6 * v);
        rg.scale.set(rs, rs, rs);
        rg.material.opacity = 0.85 * (1 - v);
      }
    } else {
      b.landT0 = 0; b.landAim = null;
      for (let i = 0; i < 3; i++) b.landRings[i].visible = false;
    }
  }
}

// すべる: 箱 (実寸 2.6 × 2.0 × 2.6) を e.slide の場所へ置き、
// 火花 (黄) と土けむりを引く (0.04 秒ごとに火花 2・0.10 秒ごとに土けむり 1)。
export function actSlide(b, e, now) {
  if (e.st === 'slide' && e.slide) {
    const sl = e.slide;
    b.slideBox.visible = true;
    b.slideBox.position.set(sl.x, 1.0, sl.z);
    b.slideBox.rotation.y = Math.atan2(sl.dx, sl.dz);
    const bx = sl.x - sl.dx * 1.5, bz = sl.z - sl.dz * 1.5;
    b.sparkT -= 1 / 60;
    if (b.sparkT <= 0) {
      b.sparkT = 0.04;
      for (let k = 0; k < 2; k++) {
        putSpark(b, now, bx + (k ? 0.4 : -0.4), 0.25, bz + (k ? -0.3 : 0.3),
          -sl.dx * 2 + (k ? 1 : -1), 2.0);
      }
    }
    b.dustT -= 1 / 60;
    if (b.dustT <= 0) {
      b.dustT = 0.10;
      putDust(b, now, bx, 0.3, bz, -sl.dx * 0.8, 1.2);
    }
  } else {
    b.slideBox.visible = false;
  }
}