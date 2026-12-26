// タテの形 (076): build のときだけ作る geometry と色 (js/view/kinds/tate.js が使う)。
// 半径 1 で作り (前は +z)、描く時に e.r を掛ける。
//   体: 鋼の青 #4b6fb5 の角丸箱 1.30 × 1.30 × 1.00 (丸み 0.36)。
//   盾: 銀 #dfe8f2 の角丸の板 1.75 × 1.35 × 0.16 (まん中が少し前へふくらむ・
//       上の辺は丸い) + ふちの太い枠 0.12 (#ffd02e) + 平たい歯車の絵 (#4b6fb5)。
//   腕 2 本 (#35528c)・足 2 つ (#3a3140)。白目は x に -40 度 (盾の上から、のぞく)。
// happyGeo … にっこりの体 (直った時と海に浮かぶ時。js/view/fixed.js と
//   js/view/stages/portwave.js の HAPPY が使う。盾と腕は無い)。
// healGeo … 直った時に外へ飛び去る盾 (ねじは fixed.js が別の束で飛ばす)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, lineParts } from '../kit.js';

export const D = Math.PI / 180;
export const EYE_X = -40 * D;   // 白目の傾き (盾の上から、のぞく)

// 体の parts (半径 1。前は +z)。happy: にっこり目 (弧 ⌒ とほっぺ)。
// 小さい部品 (目・ひま) は line: false (ふちの元は体だけ)。
export function bodyParts(happy) {
  const parts = [
    // 体: 鋼の青の角丸箱。
    piece(new RoundedBoxGeometry(1.30, 1.30, 1.00, 2, 0.36), 0x4b6fb5,
      { at: [0, 0.86, -0.10] }),
    // 白目 2 つ。
    piece(new THREE.SphereGeometry(1, 10, 8), 0xffffff,
      { at: [-0.27, 1.34, 0.36], rot: [EYE_X, 0, 0], scale: [0.24, 0.28, 0.12], line: false }),
    piece(new THREE.SphereGeometry(1, 10, 8), 0xffffff,
      { at: [0.27, 1.34, 0.36], rot: [EYE_X, 0, 0], scale: [0.24, 0.28, 0.12], line: false }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒) と、うすい桃色のほっぺ 2 つ。
    parts.push(piece(new THREE.TorusGeometry(0.10, 0.035, 6, 12, Math.PI), 0x2a2230,
      { at: [-0.27, 1.37, 0.46], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.TorusGeometry(0.10, 0.035, 6, 12, Math.PI), 0x2a2230,
      { at: [0.27, 1.37, 0.46], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffb3c4,
      { at: [-0.44, 1.14, 0.40], scale: [0.09, 0.09, 0.03], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffb3c4,
      { at: [0.44, 1.14, 0.40], scale: [0.09, 0.09, 0.03], line: false }));
  } else {
    // ひとみ 2 つ (コロと同じ作り)。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 5), 0x2a2230,
      { at: [-0.27, 1.41, 0.45], rot: [EYE_X, 0, 0], scale: [0.11, 0.13, 0.06], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 5), 0x2a2230,
      { at: [0.27, 1.41, 0.45], rot: [EYE_X, 0, 0], scale: [0.11, 0.13, 0.06], line: false }));
    // まぶた 2 つ (白目の上の方だけ。にらんでいる目)。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), 0x35528c,
      { at: [-0.27, 1.34, 0.36], rot: [EYE_X, 0, 0], scale: [0.27, 0.31, 0.20], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), 0x35528c,
      { at: [0.27, 1.34, 0.36], rot: [EYE_X, 0, 0], scale: [0.27, 0.31, 0.20], line: false }));
  }
  return parts;
}

// 盾の parts (体と同じ座標。銀の板 + ふちの枠 + 歯車の絵 + 腕 2 本)。
// arms: false の時 (直って飛び去る盾) は腕を付けない。
export function shieldParts(arms) {
  const parts = [
    // 盾の板 (角丸。まん中は少し前へふくらむ)。
    piece(new RoundedBoxGeometry(1.75, 1.35, 0.16, 2, 0.07), 0xdfe8f2,
      { at: [0, 0.72, 0.82] }),
    piece(new THREE.SphereGeometry(1, 10, 8), 0xdfe8f2,
      { at: [0, 0.72, 0.855], scale: [0.58, 0.44, 0.05], line: false }),
    // ふちの枠 (太さ 0.12。上の辺は丸い — 横倒しの円柱)。
    piece(new THREE.BoxGeometry(0.12, 1.47, 0.22), 0xffd02e,
      { at: [-0.875, 0.72, 0.82] }),
    piece(new THREE.BoxGeometry(0.12, 1.47, 0.22), 0xffd02e,
      { at: [0.875, 0.72, 0.82] }),
    piece(new THREE.BoxGeometry(1.75, 0.12, 0.22), 0xffd02e,
      { at: [0, 0.045, 0.82] }),
    piece(new THREE.CylinderGeometry(0.07, 0.07, 1.87, 8), 0xffd02e,
      { at: [0, 1.395, 0.82], rot: [0, 0, Math.PI / 2] }),
    // 盾の絵: 平たい歯車 (半径 0.36)。
    piece(new THREE.CylinderGeometry(0.24, 0.24, 0.07, 12), 0x4b6fb5,
      { at: [0, 0.76, 0.92], rot: [Math.PI / 2, 0, 0], line: false }),
  ];
  // 歯車の歯 8 本 (半径 0.30 のまわりに。外側は 0.36 まで)。
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    parts.push(piece(new THREE.BoxGeometry(0.10, 0.10, 0.07), 0x4b6fb5,
      { at: [Math.cos(a) * 0.30, 0.76 + Math.sin(a) * 0.30, 0.92], rot: [0, 0, a], line: false }));
  }
  if (arms) {
    // 腕 2 本 (体の横から盾の裏へ。短い丸い棒)。
    parts.push(piece(new THREE.CylinderGeometry(0.085, 0.085, 0.70, 8), 0x35528c,
      { at: [-0.53, 0.88, 0.38], rot: [1.80, 0, -0.22], line: false }));
    parts.push(piece(new THREE.CylinderGeometry(0.085, 0.085, 0.70, 8), 0x35528c,
      { at: [0.53, 0.88, 0.38], rot: [1.80, 0, 0.22], line: false }));
  }
  return parts;
}

// 足 2 つ (丸い箱)。左右の束はここから 2 体分置く。
function footParts(parts, x) {
  parts.push(piece(new RoundedBoxGeometry(0.40, 0.26, 0.48, 2, 0.08), 0x3a3140,
    { at: [x, 0.13, -0.05] }));
}

export function bodyGeo() { return join(bodyParts(false)); }
export function bodyLineGeo() { return lineParts(bodyParts(false)); }
export function shieldGeo() { return join(shieldParts(true)); }
export function shieldLineGeo() { return lineParts(shieldParts(true)); }
export function feetGeo() {
  const parts = [];
  footParts(parts, -0.36);
  footParts(parts, 0.36);
  return join(parts);
}

// にっこりした体 (直った時と海に浮かぶ時。盾と腕は無く、足も一緒に)。
export function happyGeo() {
  const parts = bodyParts(true);
  footParts(parts, -0.36);
  footParts(parts, 0.36);
  return join(parts);
}

// 直った時に外へ飛び去る盾 (腕は付けない)。
export function healGeo() { return join(shieldParts(false)); }

// 盾で受けた時の輪 (六角の輪。白。col で水色にもする)。
export function ringGeo() {
  return piece(new THREE.RingGeometry(0.72, 1.0, 6), 0xffffff);
}

// 盾で受けた時の火花 (小さな黄いつぶ)。
export function sparkGeo() {
  return piece(new THREE.BoxGeometry(0.12, 0.12, 0.12), 0xffd02e);
}
