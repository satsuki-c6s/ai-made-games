// 金のねじの絵 (051f): S.itemTake (id が goldscrew) の描画だけ。計算 (js/sim/) は変えない。
// 毎コマ新しい物を作らない。
//   大きなねじ … 主人公の頭の上 (高さ 2.4)。icons.js の goldscrew の形を 2.4 倍で、
//     0.6 秒で 2 回転。0.12 秒で 0 → 1.15 → 1 倍に出て、最後の 0.15 秒で上へ 0.6
//     のぼって消える。
//   光の柱 … 高さ 5・半径 0.55 の円柱 (上へ行くほどうすい)・#ffe08a・足し算で光る・
//     0.5 秒で消える・濃さ 0.45 まで。
//   金の粒 … 12 個。まわりへ、ななめ上に飛んで落ちる (0.6 秒)。
import * as THREE from 'three';
import { itemParts } from './icons.js';
import { join } from '../kit.js';

const TAU = Math.PI * 2;
const HEAD_Y = 2.4;        // 頭の上の高さ
const SPIN_T = 0.6;        // 2 回転の秒
const TURNS = 2;
const IN_T = 0.12;         // 0 → 1.15 → 1 倍の秒
const OUT_T = 0.15;        // 上へ 0.6 のぼって消える秒
const TOTAL = SPIN_T + OUT_T;
const RISE = 0.6;
const SCALE = 2.4;

const PILLAR_H = 5, PILLAR_R = 0.55, PILLAR_T = 0.5, PILLAR_O = 0.45;
const C_PILLAR = 0xffe08a;

const GRAIN_N = 12, GRAIN_T = 0.6;
const C_GRAIN = 0xffd24a;
const G = 12;              // 粒の落下の目印 (描画だけ。sim ではない)

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildGoldscrew(scene) {
  const B = {};
  B.lastNow = -1; B.dt = 0;
  B.takeId = null; B.takeT = -1; B.t = 99;

  // 大きなねじ (icons.js の goldscrew の形を 2.4 倍。build のときだけ join する)。
  const geo = join(itemParts('goldscrew'));
  B.screw = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true,
  }));
  B.screw.visible = false;
  B.screw.frustumCulled = false;
  scene.add(B.screw);

  // 光の柱 (根もとが原点。上へ行くほど暗い頂点色 + 足し算)。
  const pg = new THREE.CylinderGeometry(PILLAR_R * 0.58, PILLAR_R, PILLAR_H, 16, 1, true);
  pg.translate(0, PILLAR_H / 2, 0);
  const pos = pg.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 - 0.85 * (pos.getY(i) / PILLAR_H);
    col[i * 3] = k; col[i * 3 + 1] = k; col[i * 3 + 2] = k;
  }
  pg.setAttribute('color', new THREE.BufferAttribute(col, 3));
  B.pillar = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({
    color: C_PILLAR, vertexColors: true, transparent: true, opacity: PILLAR_O,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  }));
  B.pillar.visible = false;
  B.pillar.frustumCulled = false;
  scene.add(B.pillar);

  // 金の粒 12 個。
  B.grains = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5),
    new THREE.MeshBasicMaterial({ color: C_GRAIN, transparent: true, opacity: 0.95, depthWrite: false }),
    GRAIN_N);
  B.grains.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.grains.count = 0;
  B.grains.frustumCulled = false;
  scene.add(B.grains);

  return B;
}

// sim の state を描くだけ。計算はしない。
export function syncGoldscrew(B, sim, now) {
  if (B.lastNow < 0) { B.lastNow = now; B.dt = 0; }
  B.dt = Math.min(0.1, Math.max(0, now - B.lastNow));
  B.lastNow = now;

  // 取りの字 (S.itemTake) が新しくなった刻みを見る。
  const it = sim.itemTake;
  let fresh = false;
  if (it != null) {
    if (it.id !== B.takeId || it.t > B.takeT) fresh = true;
    B.takeId = it.id;
    B.takeT = it.t;
  } else {
    B.takeId = null;
    B.takeT = -1;
  }
  if (fresh && it.id === 'goldscrew') B.t = 0;
  else B.t += B.dt;

  const t = B.t;
  if (t >= TOTAL) {
    B.screw.visible = false;
    B.pillar.visible = false;
    B.grains.count = 0;
    return;
  }

  const px = sim.player.x, pz = sim.player.z;

  // 大きなねじ: 0.12 秒で 0 → 1.15 → 1 倍。0.6 秒で 2 回転。
  //  最後の 0.15 秒で上へ 0.6 のぼって消える。
  let s = SCALE;
  if (t < IN_T) {
    const p = t / IN_T;
    s = SCALE * (p < 0.5 ? 1.15 * (p / 0.5) : 1.15 - 0.15 * ((p - 0.5) / 0.5));
  }
  let y = HEAD_Y, op = 1;
  if (t > SPIN_T) {
    const k = (t - SPIN_T) / OUT_T;
    y += RISE * k;
    op = 1 - k;
  }
  B.screw.visible = true;
  B.screw.position.set(px, y, pz);
  B.screw.rotation.y = TAU * TURNS * Math.min(1, t / SPIN_T);
  B.screw.scale.set(s, s, s);
  B.screw.material.opacity = op;

  // 光の柱 (0.5 秒で消える。濃さ 0.45 まで)。
  if (t < PILLAR_T) {
    B.pillar.visible = true;
    B.pillar.position.set(px, 0.02, pz);
    B.pillar.material.opacity = PILLAR_O * (1 - t / PILLAR_T);
  } else {
    B.pillar.visible = false;
  }

  // 金の粒 12 個: まわりへ、ななめ上に飛んで落ちる (0.6 秒)。
  if (t < GRAIN_T) {
    const fade = 1 - t / GRAIN_T;
    for (let i = 0; i < GRAIN_N; i++) {
      const a = (i * TAU) / GRAIN_N + (i % 3) * 0.35;
      const v = 1.5 + (i % 4) * 0.4;
      const vy = 2.2 + (i % 3) * 0.5;
      const gy = 2.2 + vy * t - 0.5 * G * t * t;
      _e.set(0, a + t * 3, 0);
      _q.setFromEuler(_e);
      _p.set(px + Math.cos(a) * v * t, Math.max(0.05, gy), pz + Math.sin(a) * v * t);
      _s.set(fade, fade, fade);
      _m.compose(_p, _q, _s);
      B.grains.setMatrixAt(i, _m);
    }
    B.grains.count = GRAIN_N;
    B.grains.material.opacity = 0.95 * fade;
  } else {
    B.grains.count = 0;
  }
  B.grains.instanceMatrix.needsUpdate = true;
}
