// でかタテの形 (080): build のときだけ作る geometry と色 (js/view/bosses/dekatate.js が使う)。
// 半径 1 で作り (前は +z)、描く時に e.r (1.9) を掛ける。丸い箱は RoundedBoxGeometry。
//   体: 鋼の青 #4b6fb5 の角丸箱 1.35 × 1.35 × 1.05 (丸み 0.40)・(0, 0.95, −0.15)。
//   肩あて 2 つ: 半球 半径 0.42 + びょう 3 個 (黄 #ffd02e)・(±0.82, 1.42, −0.12)。
//   大盾: 上が丸い板 2.05 × 1.70 × 0.18 + ふちの枠 0.14 (#ffd02e) +
//     まん中のまるい出っぱり 半径 0.34 (#ff8a1f)。盾の表に歯車 (別 mesh・dkGear)。
//   腕 2 本 (太い丸い棒 半径 0.20・手 0.26) は盾の组み (shieldG の local 座標)。
//   足 2 つ: 太い丸い箱 0.52 × 0.36 × 0.60・(±0.44, 0.18, −0.05) (#3a3140)。
// happyGeo … にっこりの体 (海に浮かぶ時。portwave の HAPPY が使う。盾と腕は無い)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join } from '../kit.js';

export const D = Math.PI / 180;
export const TAU = Math.PI * 2;
export const GOLDEN = 2.399963;    // 紙ふぶきの散り方 (番号から決まる。毎コマ同じ)
export const EYE_X = -42 * D;      // 白目の傾き (タテと同じ作り)

export const C_BODY = 0x4b6fb5;    // 鋼の青 (体・歯車の絵)
export const C_GEAR = C_BODY;      // 歯車の色 (直った時に虹に替わる)
export const C_PAD = 0xffd02e;     // 黄 (肩あて・枠・びょう)
export const C_SHIELD = 0xdfe8f2;  // 銀 (盾の板)
export const C_BOSS = 0xff8a1f;    // 盾のまん中の出っぱり
export const C_ARM = 0x35528c;     // 腕 (タテのまぶたと同じ青)
export const C_HAND = 0xfff3d6;    // 手
export const C_FOOT = 0x3a3140;    // 足
export const C_WHITE = 0xffffff;
export const C_DARK = 0x2a2230;    // ひとみ・にっこりの弧
export const C_LID = 0x35528c;     // まぶた
export const C_CHEEK = 0xffb3c4;   // ほっぺ
export const C_CRACK = 0xa0784a;   // 床のひび (明るい茶)

// 体の parts (半径 1。前は +z)。体・肩あて・白目 2 つ。
function bodyParts() {
  const parts = [
    piece(new RoundedBoxGeometry(1.35, 1.35, 1.05, 2, 0.40), C_BODY,
      { at: [0, 0.95, -0.15] }),
  ];
  // 肩あて 2 つ (半球 半径 0.42 + びょう 3 個)。
  for (const side of [-1, 1]) {
    parts.push(piece(new THREE.SphereGeometry(0.42, 12, 6, 0, TAU, 0, Math.PI / 2), C_PAD,
      { at: [side * 0.82, 1.42, -0.12] }));
    const st = [[0, 0.36, 0.12], [0.20, 0.30, -0.06], [-0.18, 0.28, 0.16]];
    for (const [ox, oy, oz] of st) {
      parts.push(piece(new THREE.CylinderGeometry(0.055, 0.075, 0.12, 6), C_PAD,
        { at: [side * 0.82 + ox, 1.42 + oy, -0.12 + oz] }));
    }
  }
  // 白目 2 つ (タテと同じ作り。x に -42 度)。
  for (const sx of [-0.30, 0.30]) {
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), C_WHITE,
      { at: [sx, 1.56, 0.40], rot: [EYE_X, 0, 0], scale: [0.26, 0.30, 0.12] }));
  }
  return parts;
}

export function bodyGeo() { return join(bodyParts()); }

// ひとみ 2 つ + まぶた 2 つ (直った時に消して happy を出す。name 'dkFace')。
export function faceGeo() {
  const parts = [];
  for (const sx of [-0.30, 0.30]) {
    parts.push(piece(new THREE.SphereGeometry(1, 8, 5), C_DARK,
      { at: [sx, 1.60, 0.47], rot: [EYE_X, 0, 0], scale: [0.12, 0.14, 0.06] }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, TAU, 0, Math.PI * 0.40), C_LID,
      { at: [sx, 1.56, 0.40], rot: [EYE_X, 0, 0], scale: [0.29, 0.33, 0.20] }));
  }
  return join(parts);
}

// にっこりの弧 ⌒ 2 つ + ほっぺ 2 つ (name 'dkHappy')。
// 弧の太さは白目の半径 (0.26) の 0.28 倍。
function happyParts(parts) {
  const tube = 0.26 * 0.28;
  for (const sx of [-0.30, 0.30]) {
    parts.push(piece(new THREE.TorusGeometry(0.15, tube, 6, 12, Math.PI), C_DARK,
      { at: [sx, 1.58, 0.46], rot: [EYE_X, 0, 0] }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), C_CHEEK,
      { at: [sx * 1.55, 1.34, 0.40], scale: [0.10, 0.10, 0.03] }));
  }
}

// にっこりの顔だけ (直った時、ひとみ + まぶたの代わりに出す mesh)。
export function happyFaceGeo() {
  const parts = [];
  happyParts(parts);
  return join(parts);
}

// にっこりの体 (海に浮かぶ時。盾と腕は無く、足も一緒に)。
export function happyGeo() {
  const parts = bodyParts();
  happyParts(parts);
  footParts(parts);
  return join(parts);
}

// 足 2 つ (太い丸い箱。動かない)。
function footParts(parts) {
  for (const sx of [-0.44, 0.44]) {
    parts.push(piece(new RoundedBoxGeometry(0.52, 0.36, 0.60, 2, 0.12), C_FOOT,
      { at: [sx, 0.18, -0.05] }));
  }
}

export function feetGeo() {
  const parts = [];
  footParts(parts);
  return join(parts);
}

// 大盾の板 (中心が原点。shieldG が (0, 0.86, 0.92) に置く)。
// 上が丸い板 + ふちの枠 0.14 + まん中のまるい出っぱり + 左右のびょう 4 つずつ。
export function shieldGeo() {
  const parts = [
    piece(new RoundedBoxGeometry(2.05, 1.70, 0.18, 2, 0.09), C_SHIELD, { at: [0, 0, 0] }),
    // ふちの枠 (太さ 0.14。上の辺は丸い — 横倒しの円柱)。
    piece(new THREE.BoxGeometry(0.14, 1.84, 0.24), C_PAD, { at: [-1.025, 0, 0] }),
    piece(new THREE.BoxGeometry(0.14, 1.84, 0.24), C_PAD, { at: [1.025, 0, 0] }),
    piece(new THREE.BoxGeometry(2.19, 0.14, 0.24), C_PAD, { at: [0, -0.85, 0] }),
    piece(new THREE.CylinderGeometry(0.09, 0.09, 2.19, 8), C_PAD,
      { at: [0, 0.85, 0], rot: [0, 0, Math.PI / 2] }),
    // まん中のまるい出っぱり (半径 0.34。前へ=out 0.55 倍)。
    piece(new THREE.SphereGeometry(0.34, 12, 10), C_BOSS,
      { at: [0, 0, 0.10], scale: [1, 1, 0.55] }),
  ];
  // びょう 4 つずつ (左右。歯車の外)。
  for (const sx of [-0.82, 0.82]) {
    for (const sy of [-0.55, -0.19, 0.19, 0.55]) {
      parts.push(piece(new THREE.CylinderGeometry(0.06, 0.075, 0.10, 6), C_PAD,
        { at: [sx, sy, 0.10], rot: [Math.PI / 2, 0, 0] }));
    }
  }
  return join(parts);
}

// 盾の絵: 大きな歯車 (半径 0.62・うすい)。別 mesh (name 'dkGear') で、
// 直った時に虹のように色を変える為、材料は MeshBasicMaterial 1 枚。
export function gearGeo() {
  const parts = [
    piece(new THREE.CylinderGeometry(0.62, 0.62, 0.06, 14), C_BODY,
      { at: [0, 0, 0], rot: [Math.PI / 2, 0, 0] }),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * TAU;
    parts.push(piece(new THREE.BoxGeometry(0.14, 0.14, 0.06), C_BODY,
      { at: [Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0], rot: [0, 0, a] }));
  }
  return join(parts);
}

// 腕 1 本 (shieldG の local 座標。体の横 (±0.72, 0.44, −1.12) から
// 盾の裏 (±0.55, −0.05, −0.14) へ。太い丸い棒 半径 0.20 + 手 0.26)。
export function armGeo(side) {
  return join([
    piece(new THREE.CylinderGeometry(0.20, 0.20, 1.00, 8), C_ARM,
      { at: [side * 0.635, 0.195, -0.63], rot: [2.03, 0, side * 0.15] }),
    piece(new THREE.SphereGeometry(0.26, 10, 8), C_HAND,
      { at: [side * 0.55, -0.05, -0.14] }),
  ]);
}

// 体の後ろと頭が黄色く光る (stuck の「今がチャンス」の印。加算の丸 2 つ)。
export function glowGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 10, 8), 0xffe08a,
      { at: [0, 1.05, -0.75], scale: [0.85, 0.85, 0.30] }),
    piece(new THREE.SphereGeometry(1, 10, 8), 0xffe08a,
      { at: [0, 1.95, -0.40], scale: [0.45, 0.45, 0.25] }),
  ]);
}

// 盾が刺さった所の床のひび 8 本 (明るい茶。床の面 (xz) の geometry)。
export function crackGeo() {
  const parts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + 0.2;
    const len = 1.5 + (i % 3) * 0.5;
    parts.push(piece(new THREE.BoxGeometry(0.16, 0.03, len), C_CRACK,
      { at: [Math.cos(a) * len * 0.55, 0.015, Math.sin(a) * len * 0.55],
        rot: [0, Math.PI / 2 - a, 0] }));
  }
  return join(parts);
}

// 「きらっ」の星 (fixed.js と同じ: 先の 4 つの細い星)。
export function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(1, 0.12, 0.03), 0xffffff),
    piece(new THREE.BoxGeometry(1, 0.12, 0.03), 0xffffff,
      { rot: [0, 0, Math.PI / 2] }),
  ]);
}
