// コンテナ大将の形 (066): build のときだけ作る geometry と色・小道具。
// js/view/bosses/taisho.js (動き) と js/view/bosses/taishoheal.js (直った時の絵) が使う。
// 半径 1・前は +z。丸い箱は RoundedBoxGeometry。頂点色付き (js/view/kit.js の piece/join)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const EYE_X = -44 * D;      // 目が上むきの傾き (白目・ひとみ・まぶた)
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)

// 色 (頼みの表)。
export const C_FOOT = 0x3a3140;    // 足
export const C_BODY = 0x2f7fe0;    // 体 (青)
export const C_CHEST = 0xffd02e;   // 胸の板 (黄)
export const C_HEAD = 0xffb21a;    // 頭
export const C_WHITE = 0xffffff;   // 白目・はちまき
export const C_PUPIL = 0x2a2230;   // ひとみ
export const C_LID = 0xc98a00;     // まぶた
export const C_TURB_B = 0x6fd0f0;  // はちまきの水色
export const C_HAND = 0x5d5470;    // 手
export const C_BACK = [0xff5a4a, 0x9a6cf0, 0xfff3d6];   // 背中の箱 3 つ
export const C_CHEEK = 0xffb3c4;   // ほっぺ (直った時)
export const C_BOX = 0xff5a4a;     // 投げる箱 (壁の箱と同じ赤)
export const C_SLIDE = 0x9a6cf0;   // すべる箱 (紫)

// 使い回しの一時変数 (毎コマ新品を作らない)。
export const _m = new THREE.Matrix4();
export const _q = new THREE.Quaternion();
export const _e = new THREE.Euler();
export const _p = new THREE.Vector3();
export const _s = new THREE.Vector3();
export const _c = new THREE.Color();

export const CONF_N = 90;          // 直った時の紙ふぶき
export const DUST_N = 24;          // 土けむり (落ちた所 3 か所 + すべる箱のすそ)
export const SPARK_N = 24;         // すべる箱の火花 (黄)
export const FALL_N = 3;           // 投げる時の落ちる箱 (e.aim と同じ 3 か所)
export const BOX_W = 2.6, BOX_H = 2.0, BOX_D = 2.6;   // 落ちる箱・すべる箱・壁の箱

// 足 1 本 (太い丸い箱 0.52 × 0.42 × 0.66。中心を原点に作り、mesh が (±0.50, 0.21, 0.05) へ置く)。
export function footGeo() {
  return piece(new RoundedBoxGeometry(0.52, 0.42, 0.66, 2, 0.10), C_FOOT);
}

// 体 (角丸の箱 1.60 × 1.10 × 1.20・丸み 0.30。中心 (0, 0.98, 0))。
export function bodyGeo() {
  return piece(new RoundedBoxGeometry(1.60, 1.10, 1.20, 3, 0.30), C_BODY, { at: [0, 0.98, 0] });
}

// 胸の板 (角丸の箱 0.90 × 0.50 × 0.08・黄。中心 (0, 0.86, 0.62)) と、その上の
// 箱の絵 (白: 四角のわくと真ん中の縦線。コンテナの戸のような絵)。
export function chestGeo() {
  const parts = [
    piece(new RoundedBoxGeometry(0.90, 0.50, 0.08, 2, 0.03), C_CHEST, { at: [0, 0.86, 0.62] }),
  ];
  const z = 0.67;   // 板の前の上 (0.62 + 0.08 / 2 + 0.01)
  const t = 0.035;  // 線の太さ
  parts.push(piece(new THREE.BoxGeometry(0.56, t, 0.02), C_WHITE, { at: [0, 0.86 + 0.16, z] }));
  parts.push(piece(new THREE.BoxGeometry(0.56, t, 0.02), C_WHITE, { at: [0, 0.86 - 0.16, z] }));
  parts.push(piece(new THREE.BoxGeometry(t, 0.32, 0.02), C_WHITE, { at: [-0.28, 0.86, z] }));
  parts.push(piece(new THREE.BoxGeometry(t, 0.32, 0.02), C_WHITE, { at: [0.28, 0.86, z] }));
  parts.push(piece(new THREE.BoxGeometry(t, 0.32, 0.02), C_WHITE, { at: [0, 0.86, z] }));
  return join(parts);
}

// 頭 (角丸の箱 0.95 × 0.66 × 0.80。中心 (0, 1.86, 0.18))。
export function headGeo() {
  return piece(new RoundedBoxGeometry(0.95, 0.66, 0.80, 2, 0.16), C_HEAD, { at: [0, 1.86, 0.18] });
}

// 白目 2 つ (球 0.24 × 0.27 × 0.11。(±0.23, 2.02, 0.50)・x に -44 度)。
// 普通の顔と直った顔で共用する。ふちの線は付けない (目の物)。
export function whitesGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 12, 8), C_WHITE,
      { at: [s * 0.23, 2.02, 0.50], rot: [EYE_X, 0, 0], scale: [0.24, 0.27, 0.11], line: false }));
  }
  return join(parts);
}

// ひとみ 2 つ (コロと同じ作り: 白目の前に小さな濃い玉)。ふちの線は付けない。
export function pupilsGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.SphereGeometry(1, 10, 7), C_PUPIL,
      { at: [s * 0.23, 2.06, 0.57], rot: [EYE_X, 0, 0], scale: [0.11, 0.12, 0.06], line: false }));
  }
  return join(parts);
}

// まぶた 2 つ (コロと同じ作り: 球の上の方だけ)。まん中が低くなるよう z に ±16 度
// (x の符号と同じ符号。内側 = まん中側が下がり、力持ちの目になる)。ふちの線は付けない。
export function lidsGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(
      new THREE.SphereGeometry(1, 14, 6, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [s * 0.23, 2.02, 0.50], rot: [EYE_X, 0, s * 16 * D], scale: [0.27, 0.27, 0.15], line: false }));
  }
  return join(parts);
}

// 直った時の顔: にっこりの弧 ⌒ 2 つ (太さは白目の半径の 0.28 倍 ≈ 0.067) と
// ほっぺ 2 つ。白目の上の面に、白目と同じ向き (EYE_X) で置く。ふちの線は付けない。
export function happyGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    const s = i === 0 ? -1 : 1;
    parts.push(piece(new THREE.TorusGeometry(0.15, 0.24 * 0.28, 6, 14, Math.PI), C_PUPIL,
      { at: [s * 0.23, 2.04, 0.56], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_CHEEK,
      { at: [s * 0.40, 1.80, 0.50], scale: [0.13, 0.13, 0.05], line: false }));
  }
  return join(parts);
}

// ねじりはちまき (中心を原点に作り、group が (0, 2.25, -0.08) へ置く。頭の上に寝かせる)。
// 太い縄の輪 (半径 0.36・太さ 0.075) + 短い丸い棒 14 個 (少しずつ傾けて輪に並べる・
// 白と水色を 1 つおき) + 左の後ろに結び目の短い 2 本。
export function turbanGeo() {
  const parts = [
    piece(new THREE.TorusGeometry(0.36, 0.075, 8, 22), C_WHITE,
      { rot: [-Math.PI / 2, 0, 0], line: false }),
  ];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU;
    parts.push(piece(new THREE.CylinderGeometry(0.045, 0.045, 0.17, 6),
      i % 2 === 0 ? C_WHITE : C_TURB_B,
      { at: [Math.cos(a) * 0.36, 0.02, Math.sin(a) * 0.36],
        rot: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], line: false }));
  }
  // 結び目 (左の後ろ: 前が +z・上が +y の時の左は +x。後ろは -z)。短い 2 本。
  parts.push(piece(new THREE.CylinderGeometry(0.05, 0.04, 0.26, 6), C_WHITE,
    { at: [0.34, -0.06, -0.34], rot: [0.9, 0.5, -0.5], line: false }));
  parts.push(piece(new THREE.CylinderGeometry(0.05, 0.04, 0.22, 6), C_TURB_B,
    { at: [0.42, -0.10, -0.24], rot: [1.2, 0.3, -0.7], line: false }));
  return join(parts);
}

// 腕 1 本 (side = ±1): 肩 (±0.92, 1.35, 0.10) を原点にした局所座標で作る
// (腕の group がここから振れる)。太い円柱 半径 0.24・長さ 0.95 と大きな手 (角丸の箱 0.52)。
export function armGeo(side) {
  const s = side;
  return join([
    piece(new THREE.CylinderGeometry(0.24, 0.24, 0.95, 12), C_BODY, { at: [0, -0.475, 0] }),
    piece(new RoundedBoxGeometry(0.52, 0.52, 0.52, 2, 0.15), C_HAND, { at: [0, -1.05, 0.04] }),
  ]);
}

// 背中の箱 1 つ (角丸のコンテナ 1.25 × 0.70 × 0.70。中心を原点に作り、
// mesh が (0, 1.50 / 2.20 / 2.90, -0.85) へ置く)。
export function backBoxGeo(i) {
  return piece(new RoundedBoxGeometry(1.25, 0.70, 0.70, 2, 0.10), C_BACK[i]);
}

// 投げる箱・落ちる箱・すべる箱 (壁の箱と同じ実寸の丸いコンテナ。中心を原点に)。
export function crateGeo() {
  return new RoundedBoxGeometry(BOX_W, BOX_H, BOX_D, 2, 0.08);
}

// 「きらっ」の星 (midparts と同じ: 先の 4 つの細い星)。
export function starGeo() {
  const parts = [
    piece(new THREE.BoxGeometry(1, 0.12, 0.03), C_WHITE, { line: false }),
    piece(new THREE.BoxGeometry(1, 0.12, 0.03), C_WHITE,
      { rot: [0, 0, Math.PI / 2], line: false }),
  ];
  return join(parts);
}