// 押し出しポンプの絵 (037): S.pumpFx (036) と e.jetT の描画だけ。計算は変えない。
// 水の輪: 中心から r まで広がる、高さ 0.9 のもり上がった輪 (水色 #6fd3f5・
//   上のふちに白い泡)。内側の床はうすい水 (濃さ 25%) としぶきの点 (0.4 秒で消える)。
// 始めに主人公の足もとから水の柱 (高さ 3) が 0.2 秒立つ。
// 押されている敵 (e.jetT > 0): 後ろへ 30 度かたむき (kinds 側)、目を丸くし、足もとに白いしぶき。
// 毎コマ新しい物を作らない。InstancedMesh は build のとき 1 回だけ作る。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';

const RING_T = 0.45;      // sim と同じ: 輪が 0 → 9 へ広がる秒
const FX_T = 0.9;         // sim と同じ: S.pumpFx の残り秒
const MAX_DOTS = 72;      // しぶきの点の上限
const MAX_SPLASH = 180;   // 足もとのしぶきの上限 (30 体まで × 6)
const MAX_EYES = 400;     // 丸目の上限 (200 体 × 2)

const C_WATER = 0x6fd3f5;
const C_PALE = 0x9fe6fa;

// 種類ごとの目の位置 (local: 体は半径 1・前は +z。hane は体のかたまりの上にある)。
// y = 目の高さ (hane は体の高さに足す)・f = 前の out・dx = 左右のずれ・r = 目の半径。
// 053: はね飛ばしの丸目 (js/view/items/liftfly.js) も同じ表を使う。
export const EYES = {
  koro:  { y: 1.80, f: 0.62, dx: 0,    r: 0.62, n: 1, fly: 0 },
  gotsu: { y: 2.58, f: 0.46, dx: 0.25, r: 0.30, n: 2, fly: 0 },
  don:   { y: 1.42, f: 0.42, dx: 0.38, r: 0.40, n: 2, fly: 0 },
  hane:  { y: 0.32, f: 0.66, dx: 0.50, r: 0.50, n: 2, fly: 1 },
};

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

export function buildPump(scene) {
  const P = {};

  // もり上がった輪の外壁 (開いた円柱。高さ 0.9)。
  const wallGeo = new THREE.CylinderGeometry(1, 1, 0.9, 44, 1, true);
  P.wall = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({
    color: C_WATER, transparent: true, opacity: 0.7,
    side: THREE.DoubleSide, depthWrite: false,
  }));
  P.wall.visible = false;
  P.wall.frustumCulled = false;
  scene.add(P.wall);

  // 輪の上のふちの白い泡。
  const foamGeo = new THREE.TorusGeometry(1, 0.075, 8, 44);
  foamGeo.rotateX(Math.PI / 2);
  P.foam = new THREE.Mesh(foamGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false,
  }));
  P.foam.visible = false;
  P.foam.frustumCulled = false;
  scene.add(P.foam);

  // 内側の床のうすい水 (stain 段)。
  const discGeo = new THREE.CircleGeometry(1, 44);
  discGeo.rotateX(-Math.PI / 2);
  P.disc = new THREE.Mesh(discGeo, new THREE.MeshBasicMaterial({
    color: C_PALE, transparent: true, opacity: 0.25, depthWrite: false,
  }));
  P.disc.visible = false;
  P.disc.frustumCulled = false;
  useLayer(P.disc, 'stain');
  scene.add(P.disc);

  // しぶきの点 (うすい水と白)。
  P.dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), MAX_DOTS);
  P.dots.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  P.dots.count = 0;
  P.dots.frustumCulled = false;
  scene.add(P.dots);

  // 水の柱 (根もとが原点。高さ 3) と上のかたまり。
  const jetGeo = new THREE.CylinderGeometry(0.30, 0.42, 3, 12);
  jetGeo.translate(0, 1.5, 0);
  P.jet = new THREE.Mesh(jetGeo, new THREE.MeshBasicMaterial({
    color: C_WATER, transparent: true, opacity: 0.8, depthWrite: false,
  }));
  P.jet.visible = false;
  P.jet.frustumCulled = false;
  scene.add(P.jet);
  P.jetCap = new THREE.Mesh(new THREE.SphereGeometry(0.36, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }));
  P.jetCap.visible = false;
  P.jetCap.frustumCulled = false;
  scene.add(P.jetCap);

  // 押されている敵の丸い目 (白い目とひとみ)。
  P.eyesW = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_EYES);
  P.eyesW.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  P.eyesW.count = 0;
  P.eyesW.frustumCulled = false;
  scene.add(P.eyesW);
  P.eyesP = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0x2a2230 }), MAX_EYES);
  P.eyesP.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  P.eyesP.count = 0;
  P.eyesP.frustumCulled = false;
  scene.add(P.eyesP);

  // 足もとの白いしぶき。
  P.splash = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
    MAX_SPLASH);
  P.splash.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  P.splash.count = 0;
  P.splash.frustumCulled = false;
  scene.add(P.splash);

  return P;
}

// sim の state を描くだけ。計算はしない。
export function syncPump(P, sim, now) {
  const p = sim.pumpFx;
  if (p == null) {
    P.wall.visible = P.foam.visible = P.disc.visible = false;
    P.jet.visible = P.jetCap.visible = false;
    P.dots.count = 0;
    P.eyesW.count = 0;
    P.eyesP.count = 0;
    P.splash.count = 0;
    return;
  }

  const r = Math.max(0.01, p.r);
  const t = p.t;
  // 輪は 0.45 秒で 9 まで。その後 0.45 秒でうすれて消える。
  const fade = t <= RING_T ? 1 : Math.max(0, 1 - (t - RING_T) / (FX_T - RING_T));
  // うすい水としぶきの点は、輪が届いた後 0.4 秒で消える。
  const wfade = t <= RING_T ? 1 : Math.max(0, 1 - (t - RING_T) / 0.4);

  //もり上がった輪と泡。
  P.wall.visible = P.foam.visible = fade > 0.01;
  P.wall.position.set(p.x, 0.45, p.z);
  P.wall.scale.set(r, 1, r);
  P.wall.material.opacity = 0.7 * fade;
  P.foam.position.set(p.x, 0.9, p.z);
  P.foam.scale.set(r, 1, r);
  P.foam.material.opacity = 0.9 * fade;

  // 内側の床のうすい水。
  P.disc.visible = wfade > 0.01;
  P.disc.position.set(p.x, LAYERS.stain.y + 0.004, p.z);
  P.disc.scale.set(r, 1, r);
  P.disc.material.opacity = 0.25 * wfade;

  // しぶきの点 (輪の内側に。決定的な位置とはね)。
  let nd = 0;
  if (wfade > 0.01) {
    for (let i = 0; i < MAX_DOTS; i++) {
      const a = i * 2.399963;
      const rr = r * Math.sqrt((i + 0.5) / MAX_DOTS) * 0.92;
      const hop = Math.abs(Math.sin(now * 9 + i * 1.7)) * 0.3;
      _q.setFromEuler(_e.set(0, 0, 0));
      _p.set(p.x + Math.cos(a) * rr, 0.08 + hop, p.z + Math.sin(a) * rr);
      const ds = wfade * (0.7 + 0.6 * ((i * 37) % 10) / 10);
      _s.set(ds, ds, ds);
      _m.compose(_p, _q, _s);
      P.dots.setMatrixAt(nd++, _m);
    }
  }
  P.dots.count = nd;
  P.dots.instanceMatrix.needsUpdate = true;

  // 水の柱: 0.2 秒で高さ 3 へ立つ。0.35 秒からしぼんで 0.6 秒で消える。
  let sy = Math.min(1, t / 0.2);
  if (t > 0.35) sy *= Math.max(0, 1 - (t - 0.35) / 0.25);
  P.jet.visible = P.jetCap.visible = sy > 0.02;
  if (sy > 0.02) {
    const wob = 1 + 0.12 * Math.sin(now * 30);
    P.jet.position.set(p.x, 0, p.z);
    P.jet.scale.set(wob, sy, wob);
    P.jet.material.opacity = 0.8 * Math.min(1, sy * 2);
    P.jetCap.position.set(p.x, 3 * sy, p.z);
    const cs = 0.8 + 0.25 * Math.sin(now * 24);
    P.jetCap.scale.set(cs, cs, cs);
    P.jetCap.material.opacity = 0.9 * Math.min(1, sy * 2);
  }

  // 押されている敵 (e.jetT > 0): 丸い目と足もとの白いしぶき。
  //   後ろへ 30 度のかたむきは kinds/*.js の draw が e.jetT を見て行う。
  const es = sim.enemies;
  let ne = 0, ns = 0;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (!(e.jetT > 0)) continue;
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 前 (主人公の向き)
    const rx = fz, rz = -fx;                        // 右
    // 足もとのしぶき 6 つ (番号から決定的)。
    for (let k = 0; k < 6 && ns < MAX_SPLASH; k++) {
      const a = k * 1.0472 + e.id * 0.7;
      const rr = e.r * (0.65 + 0.35 * ((k * 37 + e.id) % 10) / 10);
      const hop = Math.abs(Math.sin(now * 13 + k * 1.3 + e.id)) * 0.34;
      const ss = e.r * (0.10 + 0.06 * ((k * 53) % 7) / 7) * (0.5 + 0.5 * Math.min(1, e.jetT / 0.5));
      _q.setFromEuler(_e.set(0, 0, 0));
      _p.set(e.x + Math.cos(a) * rr, 0.06 + hop, e.z + Math.sin(a) * rr);
      _s.set(ss, ss, ss);
      _m.compose(_p, _q, _s);
      P.splash.setMatrixAt(ns++, _m);
    }
    // 丸い目 (まぶたを上げた大きい目)。hane は体のかたまりの上に足す。
    const E = EYES[e.kind];
    if (E != null && ne + 2 <= MAX_EYES) {
      const by = E.fly === 1 ? e.r * 1.9 + 0.35 : 0;
      const ey = by + E.y * e.r;
      const R = E.r * e.r * 1.12;
      for (let k = 0; k < E.n; k++) {
        const side = E.n === 1 ? 0 : (k === 0 ? -E.dx : E.dx);
        const cx = e.x + fx * (E.f * e.r + 0.06) + rx * side * e.r;
        const cz = e.z + fz * (E.f * e.r + 0.06) + rz * side * e.r;
        _q.setFromEuler(_e.set(0, 0, 0));
        _p.set(cx, ey, cz);
        _s.set(R, R, R);
        _m.compose(_p, _q, _s);
        P.eyesW.setMatrixAt(ne, _m);
        // ひとみ (目の手前・少し小さく)。
        _p.set(cx + fx * R * 0.72, ey + R * 0.08, cz + fz * R * 0.72);
        const pr = R * 0.42;
        _s.set(pr, pr, pr);
        _m.compose(_p, _q, _s);
        P.eyesP.setMatrixAt(ne, _m);
        ne++;
      }
    }
  }
  P.eyesW.count = P.eyesP.count = ne;
  P.eyesW.instanceMatrix.needsUpdate = true;
  P.eyesP.instanceMatrix.needsUpdate = true;
  P.splash.count = ns;
  P.splash.instanceMatrix.needsUpdate = true;
}
