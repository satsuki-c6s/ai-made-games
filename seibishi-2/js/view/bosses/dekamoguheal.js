// でかモグが直った時の絵 (082)。時刻割りは js/view/bosses/lastheal.js と同じ。
//   0 〜 0.35 秒 … 顔はカメラの方へ (yaw 0)、頭のねじが高高と飛び去る (v0 15・g 20)。
//   0.35 〜 1.85 秒 … ひとみとまぶたを消して、にっこりの ⌒ とほっぺ。両手のつめを
//     頭の上で 3 回振って、鼻のドリルから紙ふぶきがふき出す。
//   1.85 〜 2.45 秒 … 1.4 メートルはねながら 1 回転して、しぼんで消える。
//   2.4 秒 … 「きらっ」と星と紙ふぶき 60 枚。合計 4.85 秒。
// こわれて飛び散る絵は使わない。次に出た時は hide() が全部元に戻す。
import { TAU, GOLDEN } from './dekamoguparts.js';

export function collapse(b, d, t, now) {
  const r = d.r;
  if (!b.dying) {
    b.dying = true;
    b.glow.visible = false;
    for (let i = 0; i < 3; i++) b.stars[i].visible = false;
    for (let i = 0; i < 2; i++) b.rings[i].visible = false;
    for (let i = 0; i < 6; i++) b.screws[i].visible = false;
    b.ventGlow.visible = false;
    b.ventWindIM.count = 0;
    b.peek.visible = false;
    b.landT = -1;
    // 頭のねじが飛び去る (頭の位置は world で。faceG はぐるぐる止める)。
    b.faceG.rotation.z = 0;
    b.boltTilt.visible = false;
    b.flyTilt.visible = true;
    const z0 = -0.06 * r;
    const cs = Math.cos(d.ry), sn = Math.sin(d.ry);
    b.flyX = d.x + z0 * sn;
    b.flyZ = d.z + z0 * cs;
    b.flyY = 2.42 * r;
    const yLand = 0.25 * 0.55 * r;
    b.tLand = (15 + Math.sqrt(225 + 40 * (b.flyY - yLand))) / 40;
  }

  const root = b.root;
  root.visible = true;
  root.position.set(d.x, 0, d.z);
  b.bodyG.position.y = 0;
  b.bodyG.rotation.set(0, 0, 0);

  // --- 0 〜 0.35: 顔はカメラの方へ + 一回 びよーん ---
  let sy = 1;
  if (t < 0.35) {
    const u = t / 0.35;
    sy = u < 0.5 ? 1 - 0.4 * u : 0.8 + 0.7 * (u - 0.5);
    root.rotation.y = d.ry * (1 - u);
  } else {
    root.rotation.y = 0;
    if (t < 0.55) sy = 1.15 - 0.15 * ((t - 0.35) / 0.2);
  }
  root.scale.set(r, r * sy, r);

  // --- 飛んでいく頭のねじ ---
  if (t <= b.tLand) {
    b.flyTilt.position.set(b.flyX, b.flyY + 15 * t - 10 * t * t, b.flyZ);
    b.flySpin.rotation.y = t * TAU * 3;
    b.flyTilt.scale.setScalar(1);
  } else if (t <= b.tLand + 0.12) {
    const k = 1 - (t - b.tLand) / 0.12;
    b.flyTilt.position.set(b.flyX, 0.25 * 0.55 * r, b.flyZ);
    b.flySpin.rotation.y = b.tLand * TAU * 3;
    b.flyTilt.scale.setScalar(k);
  } else if (b.flyTilt.visible) {
    b.flyTilt.visible = false;
  }

  // --- 0.35 〜 1.85: にっこり + つめを頭の上で 3 回 + ドリルから紙ふぶき ---
  if (t >= 0.35 && !b.happyOn) {
    b.happyOn = true;
    b.face.visible = false;
    b.lid.visible = false;
    b.happy.visible = true;
  }
  if (t >= 0.35 && t < 1.85) {
    const u = (t - 0.35) / 1.5;
    const ramp = Math.min(1, u / 0.15);
    // 両手のつめを頭の上で 3 回振る。
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      b.handG[i].position.set(side * 0.55, 2.35, 0.15);
      b.hands[i].rotation.z = side * Math.sin(u * Math.PI * 6 + i * Math.PI) * 0.6 * ramp;
    }
    // 鼻のドリルから紙ふぶき (前 = カメラの方へ。24 枚がくり返して出る)。
    const tipY = 0.98 * r;
    const tipZ = d.z + 1.90 * r;
    const cyc = 0.75;
    for (let i = 0; i < 24; i++) {
      const m = b.conf[i];
      const ph = ((t - 0.35) + i * 0.031) % cyc;
      const sp = 2.2 + (i % 5) * 0.5;
      m.visible = true;
      m.position.set(d.x + ((i % 7) - 3) * 0.12 * r,
        tipY + (1.2 + (i % 3) * 0.6) * ph - 3.0 * ph * ph,
        tipZ + sp * ph);
      m.rotation.set(ph * 6, i, ph * 4);
      m.material.opacity = 1 - ph / cyc;
    }
  } else if (t >= 1.85 && t < 2.4) {
    for (let i = 0; i < 24; i++) b.conf[i].visible = false;
    for (let i = 0; i < 2; i++) {
      b.handG[i].position.set(i === 0 ? -0.55 : 0.55, 2.35, 0.15);
      b.hands[i].rotation.z = 0;
    }
  }

  // --- 1.85 〜 2.45: 1.4 まで jump、1 回回って、しぼむ ---
  if (t >= 1.85 && t < 2.45) {
    const u = (t - 1.85) / 0.6;
    root.position.y = 1.4 * 4 * u * (1 - u);
    root.rotation.y = TAU * u;
    const k = 1 - u;
    root.scale.set(r * k, r * k, r * k);
  } else if (t >= 2.45) {
    root.visible = false;
  }

  // --- 2.4 秒: 「きらっ」と星と紙ふぶき ---
  if (t >= 2.4) {
    const v = (t - 2.4) / 0.45;
    if (v < 1) {
      const s = 4.0 * Math.sin(Math.PI * v);
      b.starW.visible = true;
      b.starY.visible = true;
      b.starW.position.set(d.x, 2.6, d.z);
      b.starY.position.set(d.x, 2.6, d.z);
      b.starW.scale.set(s, s, 1);
      b.starY.scale.set(s * 1.35, s * 1.35, 1);
    } else if (b.starW.visible) {
      b.starW.visible = false;
      b.starY.visible = false;
    }
    const tt = t - 2.4;
    const w = tt / 2.4;
    if (w < 1) {
      for (let i = 0; i < b.conf.length; i++) {
        const m = b.conf[i];
        const a = i * GOLDEN;
        const sp = 3.0 + (i % 5) * 0.7;
        const vy = 4.0 + (i % 7) * 0.5;
        m.visible = true;
        m.position.set(d.x + Math.cos(a) * sp * tt,
          2.2 + vy * tt - 4.9 * tt * tt,
          d.z + Math.sin(a) * sp * tt);
        m.rotation.set(tt * (2 + i % 3), tt * 3, a);
        m.material.opacity = 1 - w;
      }
    } else {
      for (let i = 0; i < b.conf.length; i++) b.conf[i].visible = false;
    }
  }
}
