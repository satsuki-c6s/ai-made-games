// 光の帯の geometry (026a): js/view/tools.js の手伝いドローンの帯の形だけ。
// build のときだけ使う (毎コマ新しい物を作らない)。段ごとに 5 個ずつ焼く。
//   面 + 両わきの細い線 (1 枚・頂点色 RGBA) と 芯/芯のまわり (単位幅・とがり)。
// 帯の長さは L・当たるはば W。最後の 1.2 メートルではばが 0 になる三角のとがり。
// 029b: 面と線の高さを layers.js の ally 段 (面 0.02・線 0.025) に焼き直した。
import * as THREE from 'three';
import { LAYERS } from './layers.js';

const FACE_Y = LAYERS.ally.y;          // 光の面の高さ (029b: ally 段)
const LINE_Y = LAYERS.ally.y + 0.005; // 両わきの線 (面より 0.005 上)

const TAPER = 1.2;           // 帯の先のとがり (最後の 1.2 メートルではばが 0)
const BEAM_SEG = 18;         // 帯の長さのdivision (とがりのなめらかさ)
const BEAM_LW = 0.09;        // 両わきの細い線のはば
const C_FACE = 0x35e08a;     // 光の面 (緑)
const C_LINE = 0x1fb56a;     // 両わきの細い線 (緑)

// 帯の x 所での幅の半分 (L - TAPER までは全幅、最後の TAPER メートルで 0 へ和らげる)。
function beamHalf(x, L, W) {
  const s = (L - TAPER - x) / TAPER;
  if (s >= 1) return W / 2;
  return s > 0 ? (W / 2) * s : 0;
}

// 光の面 + 両わきの細い線 2 本 (1 枚に。面 y FACE_Y・線 y LINE_Y を geometry に焼き込む)。
// 頂点色 RGBA: 面は 0.34/0.95・線は 1。material.opacity = 0.95 × k で
// 面 0.34 × k・線 0.95 × k になる (026a)。
export function beamFaceGeo(L, W) {
  const pos = [], col = [];
  const cf = new THREE.Color(C_FACE), cl = new THREE.Color(C_LINE);
  const af = 0.34 / 0.95;
  const push = (x, y, z, c, a) => { pos.push(x, y, z); col.push(c.r, c.g, c.b, a); };
  for (let i = 0; i < BEAM_SEG; i++) {
    const x0 = (L * i) / BEAM_SEG, x1 = (L * (i + 1)) / BEAM_SEG;
    const h0 = beamHalf(x0, L, W), h1 = beamHalf(x1, L, W);
    // 光の面 (2 三角形)。
    push(x0, FACE_Y, h0, cf, af); push(x1, FACE_Y, h1, cf, af); push(x1, FACE_Y, -h1, cf, af);
    push(x0, FACE_Y, h0, cf, af); push(x1, FACE_Y, -h1, cf, af); push(x0, FACE_Y, -h0, cf, af);
    // 両わきの細い線 (はば 0.09。とがりの所は比例して細くなる)。
    const w0 = BEAM_LW * Math.min(1, h0 / (W / 2)), w1 = BEAM_LW * Math.min(1, h1 / (W / 2));
    push(x0, LINE_Y, h0, cl, 1); push(x1, LINE_Y, h1, cl, 1); push(x1, LINE_Y, h1 - w1, cl, 1);
    push(x0, LINE_Y, h0, cl, 1); push(x1, LINE_Y, h1 - w1, cl, 1); push(x0, LINE_Y, h0 - w0, cl, 1);
    push(x0, LINE_Y, -h0, cl, 1); push(x1, LINE_Y, -h1, cl, 1); push(x1, LINE_Y, -(h1 - w1), cl, 1);
    push(x0, LINE_Y, -h0, cl, 1); push(x1, LINE_Y, -(h1 - w1), cl, 1); push(x0, LINE_Y, -(h0 - w0), cl, 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}

// 芯と芯のまわり: 幅 1 (半分 0.5)・とがりの帯。z を幅 (0.30 × k / 0.52 × k) に
// スケールして使う (026a)。
export function beamCoreGeo(L) {
  const pos = [];
  const push = (x, z) => pos.push(x, 0, z);
  for (let i = 0; i < BEAM_SEG; i++) {
    const x0 = (L * i) / BEAM_SEG, x1 = (L * (i + 1)) / BEAM_SEG;
    const h0 = beamHalf(x0, L, 1), h1 = beamHalf(x1, L, 1);
    push(x0, h0); push(x1, h1); push(x1, -h1);
    push(x0, h0); push(x1, -h1); push(x0, -h0);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}