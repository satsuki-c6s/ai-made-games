// 発電所の屋上 (069): 送風口ではねられている主人公 (S.hop) の絵だけ。
// 計算 (js/sim/stages/okujo.js) は変えない。S.hop = { t, x0, z0, x1, z1 } (0.45 秒)。
//   高さ 2.2 の山なりに、1 回転して、外へはねる。目は丸く。着いたら土けむり。
// js/view.js の sync が syncPlayer の後に毎コマ呼ぶ。ほかの場所では S.hop が無い
// (呼ばれても何も起きない)。毎コマ新しい物を作らない。
import * as THREE from 'three';

const HOP_T = 0.45;      // はねている秒 (js/sim/stages/okujo.js と同じ)
const HOP_H = 2.2;       // 山なりの高さ
const TAU = Math.PI * 2;
const C_DUST = 0x6f695e;      // 足もとの土けむり (js/view/player.js と同じ色)
const C_DUSTFADE = 0xd3dade;  // 消える時の床の中間色 (色で薄れる)
const DUST_N = 12;
const DUST_T = 0.55;    // 土けむりの秒

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const _cf = new THREE.Color(C_DUSTFADE);

export function buildFanHop(scene) {
  const im = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.16, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }),
    DUST_N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.visible = false;
  _c.set(C_DUST);
  for (let i = 0; i < DUST_N; i++) im.setColorAt(i, _c);
  if (im.instanceColor != null) im.instanceColor.needsUpdate = true;
  scene.add(im);
  return { im, dustT: -1, dustX: 0, dustZ: 0, eyes: null, wasHop: false, lastNow: -1 };
}

// まるい目 2 つ (はねている間だけ)。目は縦めなので、丸い目をおおう。
function ensureEyes(H, p) {
  if (H.eyes != null) return;
  const dark = new THREE.MeshBasicMaterial({ color: 0x2a2230 });
  const white = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const g = new THREE.CircleGeometry(0.055, 12);
  const hg = new THREE.CircleGeometry(0.018, 8);
  const e1 = new THREE.Mesh(g, dark); e1.position.set(-0.115, -0.045, 0.345);
  const e2 = new THREE.Mesh(g, dark); e2.position.set(0.115, -0.045, 0.345);
  const h1 = new THREE.Mesh(hg, white); h1.position.set(-0.132, -0.022, 0.35);
  const h2 = new THREE.Mesh(hg, white); h2.position.set(0.098, -0.022, 0.35);
  H.eyes = new THREE.Group();
  H.eyes.add(e1); H.eyes.add(e2); H.eyes.add(h1); H.eyes.add(h2);
  H.eyes.visible = false;
  p.head.add(H.eyes);
}

export function syncFanHop(H, p, sim, now) {
  if (H.lastNow < 0) H.lastNow = now;
  let dt = now - H.lastNow;
  H.lastNow = now;
  if (dt < 0) dt = 0; else if (dt > 0.1) dt = 0.1;
  ensureEyes(H, p);

  const hop = sim.hop;
  if (hop != null) {
    H.wasHop = true;
    // 高さ 2.2 の山なり (sim は x・z を動かす。view が y と回りと目だけ足す)。
    const u = Math.min(1, Math.max(0, 1 - hop.t / HOP_T));
    p.group.position.y += HOP_H * Math.sin(Math.PI * u);
    // 1 回転 (前の向きまわり。rotateX は local の X 回りで、向きに関係なく前のめり)。
    p.group.rotation.x = 0;
    p.group.rotateX(TAU * u);
    H.eyes.visible = true;
  } else {
    p.group.rotation.x = 0;
    if (H.eyes.visible) H.eyes.visible = false;
    if (H.wasHop) {
      // 着いた所へ土けむり。
      H.wasHop = false;
      H.dustT = 0;
      H.dustX = sim.player.x;
      H.dustZ = sim.player.z;
    }
  }

  // 着地の土けむり (0.55 秒で広がる・うすくなる)。
  if (H.dustT >= 0) {
    H.dustT += dt;
    const u = H.dustT / DUST_T;
    if (u >= 1) {
      H.dustT = -1;
      H.im.count = 0;
      H.im.visible = false;
    } else {
      H.im.visible = true;
      for (let k = 0; k < DUST_N; k++) {
        const a = (k / DUST_N) * TAU + k * 0.7;
        const spread = 0.25 + u * 1.5;
        const sc = (0.5 + u * 1.3) * (0.7 + 0.05 * ((k * 37) % 10));
        _e.set(0, a, 0); _q.setFromEuler(_e);
        _p.set(
          H.dustX + Math.cos(a) * spread,
          0.12 + u * 0.5 * (0.5 + 0.5 * Math.sin(k * 2.3)),
          H.dustZ + Math.sin(a) * spread);
        _s.set(sc, sc * 0.7, sc);
        _m.compose(_p, _q, _s);
        H.im.setMatrixAt(k, _m);
        _c.set(C_DUST).lerp(_cf, u);
        H.im.setColorAt(k, _c);
      }
      H.im.count = DUST_N;
      H.im.instanceMatrix.needsUpdate = true;
      if (H.im.instanceColor != null) H.im.instanceColor.needsUpdate = true;
    }
  }
}
