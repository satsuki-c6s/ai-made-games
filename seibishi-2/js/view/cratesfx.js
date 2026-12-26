// 取りの効力の絵 (037 → 051c で js/view/crates.js から分けた。1 file 400 行の決まり):
// 箱を取った時、板 8 枚がはじけて飛び + 緑と白の星 (0.9 秒)。
// buildPickFx は build のときだけ 1 回、syncPickFx は毎コマ (毎コマ新品を作らない)。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';

const FX_T = 0.9;         // 取りの効力の秒

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();

// 取りの効力: 飛ぶ板 8 枚 + 星 (緑と白)。build のときだけ 1 回呼ぶ。
export function buildPickFx(scene, C) {
  C.plankIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.20, 0.05, 0.36),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), 16);
  C.plankIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  C.plankIM.count = 0;
  C.plankIM.frustumCulled = false;
  scene.add(C.plankIM);
  _c.setRGB(1, 1, 1);
  for (let i = 0; i < 16; i++) C.plankIM.setColorAt(i, _c);
  const starGeo = mergeGeoms([
    { g: new THREE.BoxGeometry(1, 0.16, 0.03) },
    { g: new THREE.BoxGeometry(0.16, 1, 0.03) },
  ]);
  C.starIM = new THREE.InstancedMesh(starGeo,
    new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), 16);
  C.starIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  C.starIM.count = 0;
  C.starIM.frustumCulled = false;
  scene.add(C.starIM);
  for (let i = 0; i < 16; i++) C.starIM.setColorAt(i, _c);
}

// 取りの効力: 板 8 枚がはじけて飛び + 緑と白の星 (0.9 秒)。毎コマ呼ぶ。
export function syncPickFx(C) {
  if (C.pick.t >= 0) {
    C.pick.t += C.dt;
    if (C.pick.t > FX_T) C.pick.t = -1;
  }
  if (C.pick.t < 0) {
    C.plankIM.count = 0;
    C.starIM.count = 0;
    return;
  }
  const t = C.pick.t;
  const fade = t > FX_T - 0.2 ? (FX_T - t) / 0.2 : 1;
  let np = 0;
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854 + C.pick.seed;
    const v = 2.2 + (i % 3) * 0.5;
    const py = 0.55 + 2.4 * t - 6.5 * t * t;
    _e.set(t * 7 + i, t * 5, t * 9);
    _q.setFromEuler(_e);
    _p.set(C.pick.x + Math.cos(a) * v * t, Math.max(0.05, py), C.pick.z + Math.sin(a) * v * t);
    _s.set(fade, fade, fade);
    _m.compose(_p, _q, _s);
    C.plankIM.setMatrixAt(np, _m);
    _c.setHex(i % 2 === 0 ? 0xd9780a : 0xffb84d);
    C.plankIM.setColorAt(np, _c);
    np++;
  }
  C.plankIM.count = np;
  C.plankIM.instanceMatrix.needsUpdate = true;
  if (C.plankIM.instanceColor != null) C.plankIM.instanceColor.needsUpdate = true;
  let ns = 0;
  for (let i = 0; i < 8; i++) {
    const a = i * 0.7854 + C.pick.seed + 0.4;
    const rr = 0.5 + t * 1.7;
    _e.set(0, a + t * 2, t * 3 + i);
    _q.setFromEuler(_e);
    _p.set(C.pick.x + Math.cos(a) * rr, 0.5 + t * 1.5, C.pick.z + Math.sin(a) * rr);
    const ss = (0.42 + 0.14 * Math.sin(t * 14 + i * 2)) * fade;
    _s.set(ss, ss, ss);
    _m.compose(_p, _q, _s);
    C.starIM.setMatrixAt(ns, _m);
    _c.setHex(i % 2 === 0 ? 0x27c46b : 0xffffff).multiplyScalar(fade);
    C.starIM.setColorAt(ns, _c);
    ns++;
  }
  C.starIM.count = ns;
  C.starIM.instanceMatrix.needsUpdate = true;
  if (C.starIM.instanceColor != null) C.starIM.instanceColor.needsUpdate = true;
}