// ねじの竜巻の動き (090a): 1 コマごとの絵。js/view/fusions/tatsumaki.js が呼ぶ。
//   ・うずの本体と帯は回す (毎コマ新品を作らない)。
//   ・銀と金のねじ 60 本は、らせんに回って上がる (InstancedMesh の行列だけ替える)。
// 数はこの file にまとめる (絵の表と同じ)。遊びの計算 (js/sim/) は変えない。
import * as THREE from 'three';

export const TW_H = 5;      // うずの高さ (メートル)
export const TW_BOT = 0.7;  // 下の半径 (メートル)
export const TW_TOP = 2.6;  // 上の半径 (メートル)
export const SCREWS = 60;   // ねじの本数 (銀と金)

const TAU = Math.PI * 2;
const RISE = 0.22;   // ねじが上がる速さ (1 秒に高さまでの 0.22)
const SPIN = 5;      // ねじが回る速さ (ラジアン/秒)

// 使い回しの一時変数 (file の上で 1 つずつ。毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);

// ねじ 1 本の場所と向きを V.sp に覚えておく (影の所が使う)。
//   V.sp = Float32Array(SCREWS * 3) — x・y・z (root の中で)。
export function ensureScratch(V) {
  if (V.sp == null) V.sp = new Float32Array(SCREWS * 3);
}

// 竜巻 1 本 (tw) の 1 コマの動き。V は build の返り物。
export function updateTornado(V, tw, now) {
  // うずの本体と帯は回す。
  V.funnel.rotation.y = now * 4;
  V.bands.rotation.y = now * 3;
  // 銀と金のねじ 60 本: らせんに回って上がる。
  ensureScratch(V);
  const sp = V.sp;
  for (let i = 0; i < SCREWS; i++) {
    const u = i / SCREWS;
    const h = ((u + now * RISE) % 1) * TW_H;
    const r = (TW_BOT + (TW_TOP - TW_BOT) * (h / TW_H)) * 0.85;
    const a = u * TAU * 3 + now * SPIN;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    sp[i * 3] = x; sp[i * 3 + 1] = h; sp[i * 3 + 2] = z;
    _e.set(0.4, a, 0.3, 'XYZ');          // 斜めに構えて、回る
    _q.setFromEuler(_e);
    _p.set(x, h, z);
    _m.compose(_p, _q, _s);
    V.screws.setMatrixAt(i, _m);
  }
  V.screws.instanceMatrix.needsUpdate = true;
}