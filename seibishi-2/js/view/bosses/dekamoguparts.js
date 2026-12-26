// でかモグの形 (082): build のときだけ作る geometry と色 (js/view/bosses/dekamogu.js が使う)。
// 半径 1 で作り (前は +z)、描く時に e.r (1.8) を掛ける。
//   体: たまご形の球 (1.00 × 1.10 × 0.95) + おなか + 白目 2 つ。
//   ヘルメット: 半球 半径 0.80 + つば + まん中の黄色い明かり 0.20 (後ろへ 12 度)。
//   ひとみ + まぶた (faceG。dizzy でぐるぐる。直った時に消してにっこり)。
//   にっこりの弧 ⌒ + ほっぺ (直った時に出す)。
//   鼻のドリル: 円すい 半径 0.34・長さ 0.80 + らせんの みぞ 3 本 (drillG。回る)。
//   ひげ 4 本・手 2 つ (大きな丸い手 + つめ 3 本)・足 2 つ。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)
export const EYE_X = -38 * D;      // 白目の傾き

export const C_BODY = 0xa86a3f;    // 茶 (体)
export const C_BELLY = 0xf0c890;   // おなか・手
export const C_HELMET = 0xffd02e;  // 黄 (ヘルメット)
export const C_LIGHT = 0xfff6c0;   // ヘルメットの明かり
export const C_WHITE = 0xffffff;   // 白目
export const C_DARK = 0x2a2230;    // ひとみ・にっこりの弧
export const C_LID = 0x7d4b2a;     // まぶた
export const C_DRILL = 0xdfe8f2;   // 銀 (ドリル)
export const C_DRILL_LINE = 0xff8a1f;   // ドリルのみぞ (明るい線)
export const C_WHISKER = 0x5d5470; // ひげ
export const C_CLAW = 0xfff3d6;    // つめ
export const C_FOOT = 0x3a3140;    // 足
export const C_CHEEK = 0xffb3c4;   // ほっぺ
export const C_STAR = 0xffd02e;    // dizzy の黄色い星

// 体の parts (半径 1。前は +z)。体・おなか・白目 2 つ。
function bodyParts() {
  const parts = [
    // たまご形の球 (1.00 × 1.10 × 0.95)。
    piece(new THREE.SphereGeometry(1, 14, 10), C_BODY,
      { at: [0, 0.98, 0], scale: [1.00, 1.10, 0.95] }),
    // おなか (前の下の、ぺったんこな丸)。
    piece(new THREE.SphereGeometry(1, 12, 9), C_BELLY,
      { at: [0, 0.78, 0.66], scale: [0.66, 0.74, 0.34] }),
  ];
  // 白目 2 つ (x に -38 度)。
  for (const sx of [-0.28, 0.28]) {
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_WHITE,
      { at: [sx, 1.36, 0.78], rot: [EYE_X, 0, 0], scale: [0.24, 0.27, 0.11] }));
  }
  return parts;
}

export function bodyGeo() { return join(bodyParts()); }

// ひとみ 2 つ (faceG の local 座標。dizzy でぐるぐる回す。直った時に消す)。
export function faceGeo() {
  const parts = [];
  for (const sx of [-0.28, 0.28]) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 5), C_DARK,
      { at: [sx, 0.02, 0.09], rot: [EYE_X, 0, 0], scale: [0.12, 0.14, 0.06] }));
  }
  return join(parts);
}

// まぶた 2 つ (ひとみと同じ faceG。直った時に消す)。
export function lidGeo() {
  const parts = [];
  for (const sx of [-0.28, 0.28]) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [sx, 0.02, 0], rot: [EYE_X, 0, 0], scale: [0.27, 0.30, 0.15] }));
  }
  return join(parts);
}

// にっこりの弧 ⌒ 2 つ + ほっぺ 2 つ (faceG の local 座標。直った時に出す)。
// 弧の太さは白目の半径 (0.24) の 0.28 倍。
function happyParts(parts) {
  const tube = 0.24 * 0.28;
  for (const sx of [-0.28, 0.28]) {
    parts.push(piece(new THREE.TorusGeometry(0.15, tube, 6, 12, Math.PI), C_DARK,
      { at: [sx, 0, 0.08], rot: [EYE_X, 0, 0] }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C_CHEEK,
      { at: [sx * 1.6, -0.24, 0], scale: [0.10, 0.10, 0.03] }));
  }
}

// にっこりの顔だけ (直った時、ひとみ + まぶたの代わりに出す mesh)。
export function happyFaceGeo() {
  const parts = [];
  happyParts(parts);
  return join(parts);
}

// にっこりの体 (海に浮かぶ時。ヘルメット・ドリル・手は無く、足も一緒に)。
export function happyGeo() {
  const parts = bodyParts();
  happyParts(parts);
  footParts(parts);
  return join(parts);
}

// 足 2 つ (丸い箱。動かない)。
function footParts(parts) {
  for (const sx of [-0.40, 0.40]) {
    parts.push(piece(new RoundedBoxGeometry(0.44, 0.28, 0.52, 2, 0.10), C_FOOT,
      { at: [sx, 0.14, 0.05] }));
  }
}

export function feetGeo() {
  const parts = [];
  footParts(parts);
  return join(parts);
}

// ヘルメット (半球 半径 0.80 + つば + まん中の黄色い明かり 0.20)。
// helmetG が (0, 1.62, 0) に置き、後ろへ 12 度傾ける。
export function helmetGeo() {
  return join([
    piece(new THREE.SphereGeometry(0.80, 14, 7, 0, TAU, 0, Math.PI / 2), C_HELMET),
    piece(new THREE.CylinderGeometry(0.88, 0.98, 0.09, 16), C_HELMET,
      { at: [0, 0.02, 0] }),
    piece(new THREE.SphereGeometry(0.20, 10, 8), C_LIGHT, { at: [0, 0.40, 0.62] }),
  ]);
}

// 鼻のドリル (drillG の local 座標。原点が鼻の根拠で +z へ伸びる)。
// 円すい 半径 0.34・長さ 0.80 + らせんの みぞ (明るい線 3 本)。
export function drillGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.02, 0.34, 0.80, 12), C_DRILL,
      { at: [0, 0, 0.40], rot: [Math.PI / 2, 0, 0] }),
  ];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU;
    parts.push(piece(new THREE.BoxGeometry(0.05, 0.05, 0.74), C_DRILL_LINE,
      { at: [Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0.40], rot: [0.18, 0, a] }));
  }
  return join(parts);
}

// ひげ 4 本 (鼻の横。細い棒)。
export function whiskerGeo() {
  const parts = [];
  for (const side of [-1, 1]) {
    for (const dy of [0.10, -0.06]) {
      parts.push(piece(new THREE.CylinderGeometry(0.025, 0.02, 0.55, 5), C_WHISKER,
        { at: [side * 0.52, 0.98 + dy, 0.88], rot: [0.25, side * 0.35, side * -1.25] }));
    }
  }
  return join(parts);
}

// 手 1 つ (handG の local 座標。大きな丸い手 + つめ 3 本 (丸い先))。
export function handGeo() {
  const parts = [
    piece(new THREE.SphereGeometry(0.30, 12, 9), C_BELLY,
      { at: [0, 0, 0], scale: [1.05, 0.95, 1.0] }),
  ];
  const claws = [[-0.15, -0.10, 0.22], [0, -0.15, 0.25], [0.15, -0.10, 0.22]];
  for (const [cx, cy, cz] of claws) {
    parts.push(piece(new THREE.SphereGeometry(0.09, 8, 6), C_CLAW, { at: [cx, cy, cz] }));
  }
  return join(parts);
}

// 体がふわっと黄色く光る (dizzy の「今がチャンス」の印。加算の丸)。
export function glowGeo() {
  return piece(new THREE.SphereGeometry(1, 12, 9), 0xffe08a,
    { at: [0, 0.98, 0], scale: [1.10, 1.20, 1.05] });
}

// 「きらっ」と dizzy の星 (先の 4 つの細い星)。
export function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(1, 0.14, 0.03), C_STAR),
    piece(new THREE.BoxGeometry(1, 0.14, 0.03), C_STAR, { rot: [0, 0, Math.PI / 2] }),
  ]);
}
