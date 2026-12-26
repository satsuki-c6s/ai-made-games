// 金色のねじ (009c): 全部の敵の頭の上で、ゆるんで回る・浮き沈みする大きな印。
// 全部の敵で 1 つの Batch (max 220・ふちの線 0.09・影なし)。
// js/view/kinds/index.js が Batch を作り、毎コマ begin / end を呼び、
// 各種類の draw へ束の中に bolt として渡す。置き方は putBolt。
// 形は軸が y (上が頭)。前は +z。ねじは e.r を掛ける前の大きさで作り、size を掛ける。
import * as THREE from 'three';
import { piece, join } from '../kit.js';

export const BOLT_SPIN = Math.PI * 2 * 1.1;  // 回る速さ: 1 秒に 1.1 回転

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qs = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _y = new THREE.Vector3(0, 1, 0);

// ねじの geometry (build のときだけ使う)。軸は y・上が頭。
export function boltGeo() {
  return join([
    // 頭 (六角の円柱。半径 0.46・高さ 0.26・(0, 0.42, 0))。
    piece(new THREE.CylinderGeometry(0.46, 0.46, 0.26, 6), 0xffc21f,
      { at: [0, 0.42, 0] }),
    // 頭の上の段 (12 角の円柱。半径 0.27・高さ 0.08・(0, 0.57, 0))。
    piece(new THREE.CylinderGeometry(0.27, 0.27, 0.08, 12), 0xffe98a,
      { at: [0, 0.57, 0] }),
    // 上のみぞ (箱 2 つを十字に。0.40 × 0.05 × 0.11・(0, 0.60, 0))。
    piece(new THREE.BoxGeometry(0.40, 0.05, 0.11), 0xa8641a,
      { at: [0, 0.60, 0] }),
    piece(new THREE.BoxGeometry(0.40, 0.05, 0.11), 0xa8641a,
      { at: [0, 0.60, 0], rot: [0, Math.PI / 2, 0] }),
    // つば (14 角の円柱。半径 0.52・高さ 0.08・(0, 0.27, 0))。
    piece(new THREE.CylinderGeometry(0.52, 0.52, 0.08, 14), 0xe09a12,
      { at: [0, 0.27, 0] }),
    // 棒 (8 角の円柱。半径 0.19・高さ 0.60・(0, 0, 0))。
    piece(new THREE.CylinderGeometry(0.19, 0.19, 0.60, 8), 0xe8b030,
      { at: [0, 0, 0] }),
    // ねじ山 3 段 (10 角の円柱。半径 0.25・高さ 0.05)。
    piece(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 10), 0xb87a14,
      { at: [0, 0.12, 0] }),
    piece(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 10), 0xb87a14,
      { at: [0, -0.02, 0] }),
    piece(new THREE.CylinderGeometry(0.25, 0.25, 0.05, 10), 0xb87a14,
      { at: [0, -0.16, 0] }),
  ]);
}

// 053: はね飛ばし (e.flyT > 0) の高さ。体 (syncKinds) と同じ式を使う。
//   u = 1 − flyT / flyD の山なり: 3.4 × 4u(1 − u)。
export function flyLift(e) {
  if (!(e.flyT > 0) || !(e.flyD > 0)) return 0;
  const u = 1 - e.flyT / e.flyD;
  return 3.4 * 4 * u * (1 - u);
}

// 浮き沈み: 体から (0.10 + 0.10 × sin(now × 5 + e.id)) × size だけ出たり入ったり。
//   053: はね飛ばし中は体と同じ高さ (flyLift) まで上げる。
export function boltLift(now, e, size) {
  return (0.10 + 0.10 * Math.sin(now * 5 + e.id)) * size + flyLift(e);
}

// 頭の上に置く。yaw は敵の向き (前は +z)。pitch は後ろへたおす傾き (負が後ろ)、
// roll は体のかたむき、spin はねじの自分の軸 (y) のまりの角。size は大きさを掛ける。
export function putBolt(b, x, y, z, yaw, pitch, roll, size, spin) {
  _e.set(pitch, yaw, roll, 'YXZ');
  _q.setFromEuler(_e);
  _qs.setFromAxisAngle(_y, spin);
  _q.multiply(_qs);                    // 先に自分の軸で回り、その後で傾きと向き
  _p.set(x, y, z);
  _s.set(size, size, size);
  _m.compose(_p, _q, _s);
  b.putM(_m, 0, 1);
}