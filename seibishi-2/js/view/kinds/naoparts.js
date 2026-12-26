// ナオの形 (078): build のときだけ作る geometry と色 (js/view/kinds/nao.js が使う)。
// 半径 1 で作り (前は +z)、描く時に e.r を掛ける。
//   体: 白いたまご形 (球 0.86 × 1.05 × 0.80)・腰の帯 (緑 #35c46a・はば 0.20)・
//       葉の印 2 枚・車輪 1 つ (太い輪 半径 0.34・#5d5470)。
//   顔の板: 濃い緑 #1f6b45 の角丸の板 0.98 × 0.56 × 0.08 (x に -38 度)。
//       目 2 つ (半径 0.15 の光 #baffd0): まるい目 (faceR) と にっこりの ⌒ (faceS)。
//       2 秒ごとに変える為、2 種類の束に分けてある。
//   頭の葉 2 枚 (細長い・#5fdc8a。根もとが中心の pivot)・腕 2 本 (肩が pivot)・
//       スパナ (#ffd02e。にぎる所が pivot)・汗の粒・流れる白い葉。
// happyGeo … にっこりの体 (直った時と海に浮かぶ時。js/view/fixed.js と
//   js/view/stages/portwave.js の HAPPY が使う)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, lineParts } from '../kit.js';

export const D = Math.PI / 180;
export const FACE_X = -38 * D;   // 顔の板の傾き (x に -38 度)

// 体の parts (半径 1。前は +z)。happy: 腰の帯も葉の印も車輪も無い、ただの体。
function bodyParts(happy) {
  const parts = [
    // 体: 白いたまご形 (球 0.86 × 1.05 × 0.80)。
    piece(new THREE.SphereGeometry(1, 16, 14), 0xf6fff4,
      { at: [0, 1.00, 0], scale: [0.86, 1.05, 0.80] }),
  ];
  if (!happy) {
    // 腰の帯 (輪・はば 0.20。緑)。
    parts.push(piece(new THREE.TorusGeometry(0.80, 0.10, 8, 28), 0x35c46a,
      { at: [0, 0.62, 0], rot: [Math.PI / 2, 0, 0], line: false }));
    // 葉の印 2 枚 (はば 0.44 ほど。緑)。
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0x35c46a,
      { at: [-0.11, 0.98, 0.78], rot: [0, 0, 25 * D], scale: [0.11, 0.24, 0.035], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0x35c46a,
      { at: [0.11, 0.98, 0.78], rot: [0, 0, -25 * D], scale: [0.11, 0.24, 0.035], line: false }));
    // 車輪 1 つ (太い輪 半径 0.34。一輪車の車輪)。
    parts.push(piece(new THREE.TorusGeometry(0.34, 0.11, 10, 20), 0x5d5470,
      { at: [0, 0.34, 0], rot: [0, Math.PI / 2, 0], line: false }));
  }
  return parts;
}

export function bodyGeo() { return join(bodyParts(false)); }
export function bodyLineGeo() { return lineParts(bodyParts(false)); }

// にっこりした体 (直った時と海に浮かぶ時)。
export function happyGeo() { return join(bodyParts(true)); }

// 顔の板 + 目 2 つ。smile: にっこりの ⌒ (さもないとまるい光)。
// 目は板の上 (±0.24)。板と同じ x に -38 度で傾ける。
function faceParts(smile) {
  const parts = [
    piece(new RoundedBoxGeometry(0.98, 0.56, 0.08, 2, 0.035), 0x1f6b45,
      { at: [0, 1.26, 0.70], rot: [FACE_X, 0, 0] }),
  ];
  // 目の場所 (板の上 ±0.24。板の傾きを合わせて少し前へ)。
  const ex = 0.24, ey = 1.31, ez = 0.735;
  if (smile) {
    // にっこりの ⌒ (上向きの弧)。
    parts.push(piece(new THREE.TorusGeometry(0.11, 0.035, 6, 12, Math.PI), 0xbaffd0,
      { at: [-ex, ey, ez], rot: [FACE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.TorusGeometry(0.11, 0.035, 6, 12, Math.PI), 0xbaffd0,
      { at: [ex, ey, ez], rot: [FACE_X, 0, 0], line: false }));
  } else {
    // まるい光 (半径 0.15)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xbaffd0,
      { at: [-ex, ey, ez], rot: [FACE_X, 0, 0], scale: [0.15, 0.15, 0.08], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xbaffd0,
      { at: [ex, ey, ez], rot: [FACE_X, 0, 0], scale: [0.15, 0.15, 0.08], line: false }));
  }
  return parts;
}

export function faceRoundGeo() { return join(faceParts(false)); }
export function faceRoundLineGeo() { return lineParts(faceParts(false)); }
export function faceSmileGeo() { return join(faceParts(true)); }
export function faceSmileLineGeo() { return lineParts(faceParts(true)); }

// 頭の葉 1 枚 (細長い。根もと (0,0,0) が pivot。外へ 30 度は描く側 roll で)。
export function headLeafGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 8, 6), 0x5fdc8a,
      { at: [0, 0.27, 0], scale: [0.06, 0.27, 0.045], line: false }),
  ]);
}

// 腕 1 本 (細い棒と丸い手。肩 (0,0,0) が pivot。下を向いてぶら下がる)。
export function armGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.055, 0.07, 0.52, 8), 0xf6fff4,
      { at: [0, -0.26, 0], line: false }),
    piece(new THREE.SphereGeometry(1, 10, 8), 0xf6fff4,
      { at: [0, -0.56, 0], scale: 0.105, line: false }),
  ]);
}

// スパナ (小さな。にぎる所 (0,0,0) が pivot。先は下を向く)。
export function wrenchGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.05, 0.30, 0.05), 0xffd02e,
      { at: [0, -0.15, 0], line: false }),
    piece(new THREE.TorusGeometry(0.085, 0.032, 6, 12, Math.PI * 1.5), 0xffd02e,
      { at: [0, -0.34, 0], rot: [0, 0, Math.PI * 0.25], line: false }),
  ]);
}

// 汗の粒 1 つ (逃げている時。小さいしずく)。
export function sweatGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 8, 6), 0x9fe8ff,
      { scale: [0.07, 0.10, 0.07], line: false }),
  ]);
}

// 緑の線を流れる、小さな白い葉 1 枚。
export function leafFlowGeo() {
  return join([
    piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { scale: [0.075, 0.02, 0.05], line: false }),
  ]);
}

// 緑の線の帯 (はば 0.14・長さ 1 の箱。濃さは材質の opacity 60%)。
export function linkGeo() {
  return new THREE.BoxGeometry(0.14, 0.02, 1);
}

// 相手の足もとのうすい緑の輪 (濃さ 35%)。床に.flat に。
export function ringGeo() {
  const g = new THREE.RingGeometry(0.30, 0.42, 24);
  g.rotateX(-Math.PI / 2);
  return g;
}
