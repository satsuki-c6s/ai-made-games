// でかモグの動き (082): 1 コマごとの絵 (js/view/bosses/dekamogu.js が呼ぶ)。
//   walk … 手をぐるぐる回しながら、よちよち (体が上下にゆれる)。
//   dive … 高さ 4 の山なりに飛び、頭から送風口に入る (最後の 0.15 秒で小さくなる)。
//   under … いない間 (root は隠す)。送風口は dekamogufx.js の ventTick が描く。
//   pop … ドリルを上にして「ばーんっ」と高さ 5 まで飛び出し、1 回転して着地。
//   dizzy … ふらふら、目がぐるぐる、頭の上に黄色い星 3 つ。体が 1 秒に 1 回光る。
// 当たった時: 体の色を 1.15 倍に明るくする (1 秒に 3 回まで)。
import { TAU } from './dekamoguparts.js';
import {
  landFx, dustTick, screwTick, ringTick, burstEntry, windTick, leafTick, ventTick,
} from './dekamogufx.js';

export function drawDekamogu(b, e, now, sim) {
  const r = e.r;
  const root = b.root;
  const st = e.st || 'walk';
  const stT = e.stT || 0;
  if (!b.seen) { b.seen = true; b.t0 = now; b.dying = false; b.landT = -1; }
  const entered = b.prevSt === 'dive' && st === 'under';
  if (b.prevSt !== 'dizzy' && st === 'dizzy') { b.popT = now; b.popDone = false; }

  // --- under: 体は隠して、送風口の中だけ ---
  if (st === 'under' || e.under) {
    root.visible = false;
    if (entered) burstEntry(b, e, now);
    ventTick(b, e, stT, now);
    dustTick(b, now); windTick(b, now); leafTick(b, now);
    screwTick(b, now); ringTick(b, now);
    b.prevSt = st;
    return;
  }
  b.ventGlow.visible = false;
  b.ventWindIM.count = 0;
  b.peek.visible = false;

  root.visible = true;
  root.position.set(e.x, 0, e.z);
  const face = e.face != null ? e.face : 0;
  const yaw = Math.PI / 2 - face;
  root.rotation.set(0, yaw, 0, 'YXZ');
  root.scale.set(r, r, r);

  // --- 体のゆれと山なり ---
  let bob = 0, roll = 0, lean = 0.05, pitch = 0, yOff = 0, spin = 0;
  if (st === 'walk') {
    const p = now * 5.2;
    bob = Math.abs(Math.sin(p)) * 0.12;      // よちよち
    roll = Math.sin(p) * 0.06;
  } else if (st === 'dive') {
    const u = Math.min(1, stT / 0.7);
    yOff = 16 * u * (1 - u);                 // 高さ 4 の山なり
    pitch = 0.8 * u;                         // 頭から (前へ)
    lean = 0.2;
    if (stT > 0.55) {                        // 最後の 0.15 秒で小さくなる
      const k = Math.max(0.01, (0.7 - stT) / 0.15);
      root.scale.set(r * k, r * k, r * k);
    }
  } else if (st === 'dizzy') {
    const t = now - b.popT;
    if (t < 0.6) {
      const u = Math.max(0, t) / 0.6;
      yOff = 20 * u * (1 - u);              // 「ばーんっ」と高さ 5 まで
      spin = TAU * u;                        // 1 回転
      lean = -0.45 * Math.sin(Math.PI * u); // ドリルを上にして
    } else {
      if (!b.popDone) { b.popDone = true; landFx(b, e, now); }
      roll = Math.sin(now * 9) * 0.12;      // その場でふらふら
      lean = 0.08;
    }
  }
  root.position.y = yOff;
  if (spin !== 0) root.rotation.set(pitch, yaw + spin, 0, 'YXZ');
  b.bodyG.position.y = bob;
  b.bodyG.rotation.set(lean, 0, roll);

  // --- 手 2 つ (walk はぐるぐる回しながら) ---
  const p2 = now * 7;
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1;
    const ph = p2 + (i === 0 ? 0 : Math.PI);
    if (st === 'walk') {
      b.handG[i].position.set(side * 1.02 + Math.cos(ph) * 0.10,
        0.80 + Math.sin(ph) * 0.22, 0.40 + Math.cos(ph) * 0.12);
      b.hands[i].rotation.z = Math.sin(ph) * 0.5;
    } else {
      b.handG[i].position.set(side * 1.02, 0.80, 0.40);
      b.hands[i].rotation.z = 0;
    }
  }

  // --- ドリルはぐるぐる・頭のねじは回って浮く ---
  b.drillG.rotation.z = now * 3;
  b.boltSpin.rotation.y = now * TAU * 1.1;
  b.boltTilt.position.y = 2.42 + Math.sin(now * 2.2) * 0.06;

  // --- dizzy: 目がぐるぐる・星 3 つ・体が 1 秒に 1 回光る ---
  if (st === 'dizzy') {
    b.faceG.rotation.z = now * 6;
    for (let i = 0; i < 3; i++) {
      const a = now * 3 + (i / 3) * TAU;
      const m = b.stars[i];
      m.visible = true;
      m.position.set(Math.cos(a) * 0.75, 2.75 + Math.sin(now * 4 + i) * 0.12, Math.sin(a) * 0.75);
      m.rotation.y = now * 4;
      m.scale.setScalar(0.5);
    }
    b.glow.visible = true;
    b.glow.material.opacity = 0.30 * (0.5 + 0.5 * Math.sin(now * TAU));
  } else {
    if (b.faceG.rotation.z !== 0) b.faceG.rotation.z = 0;
    for (let i = 0; i < 3; i++) b.stars[i].visible = false;
    if (b.glow.visible) b.glow.visible = false;
  }

  // --- 当たった時: 体の色を 1.15 倍に (1 秒に 3 回まで) ---
  if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
    b.lastFlash = now;
    b.flashUntil = now + 0.08;
  }
  b.mat.color.setScalar(now < b.flashUntil ? 1.15 : 1);

  dustTick(b, now);
  windTick(b, now);
  leafTick(b, now);
  screwTick(b, now);
  ringTick(b, now);
  b.prevSt = st;
}

// 隠す (次に出た時は全部元に戻る)。
export function hideDekamogu(b) {
  const root = b.root;
  root.visible = false;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  b.bodyG.position.y = 0;
  b.bodyG.rotation.set(0, 0, 0);
  b.faceG.rotation.z = 0;
  b.face.visible = true;
  b.lid.visible = true;
  b.happy.visible = false;
  b.glow.visible = false;
  for (let i = 0; i < 3; i++) b.stars[i].visible = false;
  for (let i = 0; i < 2; i++) {
    b.handG[i].position.set(i === 0 ? -1.02 : 1.02, 0.80, 0.40);
    b.hands[i].rotation.z = 0;
  }
  b.drillG.rotation.z = 0;
  b.boltTilt.visible = true;
  b.boltTilt.position.y = 2.42;
  b.flyTilt.visible = false;
  for (let i = 0; i < 2; i++) b.rings[i].visible = false;
  for (let i = 0; i < 6; i++) b.screws[i].visible = false;
  b.ventGlow.visible = false;
  b.ventWindIM.count = 0;
  b.peek.visible = false;
  b.starW.visible = false;
  b.starY.visible = false;
  for (let i = 0; i < b.conf.length; i++) b.conf[i].visible = false;
  b.dustIM.count = 0;
  b.windIM.count = 0;
  b.leafIM.count = 0;
  for (let i = 0; i < b.dust.length; i++) b.dust[i].t0 = -1;
  for (let i = 0; i < b.wind.length; i++) b.wind[i].t0 = -1;
  for (let i = 0; i < b.leaf.length; i++) b.leaf[i].t0 = -1;
  for (let i = 0; i < b.screw.length; i++) b.screw[i].t0 = -1;
  b.mat.color.setScalar(1);
  b.seen = false;
  b.dying = false;
  b.happyOn = false;
  b.prevSt = 'walk';
  b.popT = -1;
  b.popDone = false;
  b.landT = -1;
  b.flashUntil = 0;
  b.lastFlash = -1;
}
