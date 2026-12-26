// 工場の庭の外 (012・012b): 柵・遠くの建物・煙突・木・コンテナの山。
// 柵のすぐ外の町 (草・北のコンテナと道・西の家・東の倉庫・南の生け垣・旗の柱) は
// js/view/townedge.js の addEdgePieces が pieces に積む (draw call は同じ)。
// 動かない物は全部を 1 つの geometry (頂点色) にまとめて描く (draw call +2: 本体と木のふち)。
// 動く物 (車・フォークリフト・旗・木・雲の影) は js/view/townmove.js。
import * as THREE from 'three';
import { piece, join, shell, toon, lineMat } from './kit.js';
import { addEdgePieces } from './townedge.js';

// --- 色 (012 の表) ---
const FENCE_POST = 0xf4f1e6;   // 柵の柱 (白)
const FENCE_RAIL = 0x4a8fd8;   // 柵の横の棒 (青)
const WALL = 0xf4efe2;         // 建物の壁 (白)
const WIN = 0x9fd6ee;          // 建物の窓 (明るい水色)
const WIN_FRAME = 0xffffff;    // 窓の白い枠
const ROOF_COLORS = [0xe8604c, 0x4a8fd8, 0x4fb06a, 0xf2b632]; // 赤・青・緑・黄
const CHIM = 0xf4efe2;         // 煙突 (白)
const CHIM_BAND = 0xe8604c;    // 煙突の赤い帯
const TRUNK = 0x8a5a3b;        // 木の幹
const LEAF_A = 0x5fb04a;       // 葉 (濃いめ)
const LEAF_B = 0x74c25a;       // 葉 (明るいめ)
const BOX_COLORS = [0xe8604c, 0x4a8fd8, 0xf2b632, 0x4fb06a]; // コンテナ: 赤・青・黄・緑

// 煙突の位置と高さ (煙は stages/yard.js の smoke がここから升つ)。
export const CHIMNEYS = [[-11, -58, 16], [30, -58, 13]];

// 建物の表 (012): 奥 (z ≈ -52) に 5 つ、左右 (x = ±54) に 2 つずつ。face は庭方面的き。
const BUILDINGS = [
  { x: -40, z: -52, w: 16, d: 11, h: 10, saw: true, roof: 0, face: [0, 1] },
  { x: -20, z: -53, w: 14, d: 10, h: 9, saw: false, roof: 1, face: [0, 1] },
  { x: 0, z: -52, w: 18, d: 12, h: 12, saw: true, roof: 2, face: [0, 1] },
  { x: 20, z: -53, w: 13, d: 10, h: 8, saw: false, roof: 3, face: [0, 1] },
  { x: 40, z: -52, w: 15, d: 11, h: 11, saw: true, roof: 0, face: [0, 1] },
  { x: -54, z: -14, w: 12, d: 14, h: 9, saw: false, roof: 1, face: [1, 0] },
  { x: -54, z: 12, w: 12, d: 14, h: 10, saw: true, roof: 2, face: [1, 0] },
  { x: 54, z: -14, w: 12, d: 14, h: 9, saw: false, roof: 3, face: [-1, 0] },
  { x: 54, z: 12, w: 12, d: 14, h: 11, saw: true, roof: 0, face: [-1, 0] },
];

// コンテナの山の場所 (左右の道の外に 2 か所ずつ)。
const CONTAINER_SPOTS = [[-45, -14], [-45, 14], [45, -14], [45, 14]];

// 単位 geometry (build のときだけ作り、piece の scale で形を変える)。
const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const prism = new THREE.CylinderGeometry(1, 1, 1, 3); // のこぎりの歯 (三角の柱)
const sph = new THREE.SphereGeometry(1, 10, 8);

// 柵の柱の場所 (4 メートルごと。corner は 1 回だけ)。
function fencePoints() {
  const pts = [];
  const seen = new Set();
  const add = (x, z) => {
    const k = x + ',' + z;
    if (!seen.has(k)) { seen.add(k); pts.push([x, z]); }
  };
  for (let t = -31; t <= 31; t += 4) { add(t, -31); add(t, 31); add(-31, t); add(31, t); }
  add(31, -31); add(31, 31); add(-31, 31);
  return pts;
}

function addFence(pieces) {
  for (const [x, z] of fencePoints()) {
    pieces.push(piece(box, FENCE_POST, { at: [x, 0.5, z], scale: [0.18, 1.0, 0.18] }));
  }
  for (const y of [0.45, 0.85]) {
    pieces.push(piece(box, FENCE_RAIL, { at: [0, y, -31], scale: [62.24, 0.12, 0.12] }));
    pieces.push(piece(box, FENCE_RAIL, { at: [0, y, 31], scale: [62.24, 0.12, 0.12] }));
    pieces.push(piece(box, FENCE_RAIL, { at: [-31, y, 0], scale: [0.12, 0.12, 62.24] }));
    pieces.push(piece(box, FENCE_RAIL, { at: [31, y, 0], scale: [0.12, 0.12, 62.24] }));
  }
}

// 道 (012b): 古い一周の道は外して、北の道 1 本 (z = -39.5・幅 5) にした。
// 面と破線は townedge.js の addNorthRoad が置く。

// 建物 1 つ: 白い壁 + 色の屋根 (のこぎりの歯 2 本以上の場合も) + とびら + 水色の窓。
function addBuilding(pieces, b, idx) {
  const rc = ROOF_COLORS[b.roof];
  const [fx, fz] = b.face;
  pieces.push(piece(box, WALL, { at: [b.x, b.h / 2, b.z], scale: [b.w, b.h, b.d] }));
  pieces.push(piece(box, rc, { at: [b.x, b.h + 0.18, b.z], scale: [b.w + 0.6, 0.36, b.d + 0.6] }));
  // のこぎりの歯 (工場の屋根): 三角の柱を X 方向に並べる。
  if (b.saw) {
    const n = 3;
    const step = b.w / n;
    const r = Math.min(step * 0.52, 2.0);
    for (let i = 0; i < n; i++) {
      const tx = b.x - b.w / 2 + step * (i + 0.5);
      pieces.push(piece(prism, rc, {
        at: [tx, b.h + 0.36 + r * 0.5, b.z], rot: [-Math.PI / 2, 0, 0], scale: [r, b.d * 0.8, r],
      }));
      pieces.push(piece(box, WIN, {
        at: [tx, b.h + 0.36 + r * 1.5, b.z], scale: [0.45, 0.3, b.d * 0.78],
      }));
    }
  }
  // とびら (色つき。庭方面の面)。
  const doorCol = ROOF_COLORS[(idx + 1) % 4];
  if (fz !== 0) {
    pieces.push(piece(box, doorCol, { at: [b.x, 2.3, b.z + fz * (b.d / 2 + 0.12)], scale: [3.4, 4.6, 0.3] }));
  } else {
    pieces.push(piece(box, doorCol, { at: [b.x + fx * (b.w / 2 + 0.12), 2.3, b.z], scale: [0.3, 4.6, 3.4] }));
  }
  // 窓 2 つ (水色 + 白い枠)。
  for (const s of [-1, 1]) {
    const off = (b.face[0] !== 0 ? b.d : b.w) * 0.27 * s;
    const wy = b.h * 0.62;
    if (fz !== 0) {
      const wx = b.x + off, wz = b.z + fz * (b.d / 2 + 0.08);
      pieces.push(piece(box, WIN_FRAME, { at: [wx, wy, wz], scale: [2.9, 2.4, 0.16] }));
      pieces.push(piece(box, WIN, { at: [wx, wy, wz + fz * 0.06], scale: [2.4, 1.9, 0.24] }));
    } else {
      const wx = b.x + fx * (b.w / 2 + 0.08), wz = b.z + off;
      pieces.push(piece(box, WIN_FRAME, { at: [wx, wy, wz], scale: [0.16, 2.4, 2.9] }));
      pieces.push(piece(box, WIN, { at: [wx + fx * 0.06, wy, wz], scale: [0.24, 1.9, 2.4] }));
    }
  }
}

// 煙突 2 本: 白 + 赤い帯 2 本。
function addChimneys(pieces) {
  for (const [x, z, h] of CHIMNEYS) {
    pieces.push(piece(cyl, CHIM, { at: [x, h / 2, z], scale: [1.7, h, 1.7] }));
    for (const fy of [0.72, 0.88]) {
      pieces.push(piece(cyl, CHIM_BAND, { at: [x, h * fy, z], scale: [1.85, 1.0, 1.85] }));
    }
  }
}

// 木 1 本: 幹 + 丸い葉 2 つ。treePieces にはふちの線用に別々にも積む。
function addTree(pieces, treePieces, x, z, s) {
  pieces.push(piece(cyl, TRUNK, { at: [x, 0.8 * s, z], scale: [0.5 * s, 1.6 * s, 0.5 * s] }));
  pieces.push(piece(sph, LEAF_A, { at: [x, 2.3 * s, z], scale: 1.35 * s }));
  pieces.push(piece(sph, LEAF_B, { at: [x + 0.55 * s, 3.1 * s, z + 0.3 * s], scale: 0.95 * s }));
  treePieces.push(piece(cyl, TRUNK, { at: [x, 0.8 * s, z], scale: [0.5 * s, 1.6 * s, 0.5 * s] }));
  treePieces.push(piece(sph, LEAF_A, { at: [x, 2.3 * s, z], scale: 1.35 * s }));
  treePieces.push(piece(sph, LEAF_B, { at: [x + 0.55 * s, 3.1 * s, z + 0.3 * s], scale: 0.95 * s }));
}

// 道の外側に 36 本 (種つきの乱数。build のときだけ使う)。
function addTrees(pieces, treePieces) {
  let seed = 987654321;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const near = (x, z, list, r) => {
    for (let i = 0; i < list.length; i++) {
      const dx = x - list[i][0], dz = z - list[i][1];
      if (dx * dx + dz * dz < r * r) return true;
    }
    return false;
  };
  const blockers = BUILDINGS.map((b) => [b.x, b.z]).concat(CHIMNEYS.map((c) => [c[0], c[1]]));
  const spots = [];
  let guard = 0;
  while (spots.length < 36 && guard++ < 600) {
    const a = rnd() * Math.PI * 2;
    const ca = Math.cos(a), sa = Math.sin(a);
    const m = Math.max(Math.abs(ca), Math.abs(sa));
    const r = 43.5 + rnd() * 7;   // 道の外 (41 より外)
    const x = (ca / m) * r, z = (sa / m) * r;
    if (near(x, z, CONTAINER_SPOTS, 7)) continue;
    if (near(x, z, blockers, 9)) continue;
    if (near(x, z, spots, 4.5)) continue;
    spots.push([x, z]);
    addTree(pieces, treePieces, x, z, 0.85 + rnd() * 0.5);
  }
}

// コンテナの山: 左右の道の外 2 か所ずつ。2〜3 段 + 側面の縦のでこぼこ。
function addContainers(pieces) {
  let ci = 0;
  for (const [sx, sz] of CONTAINER_SPOTS) {
    const cols = [[-1.5, 0, 2 + (ci % 2)], [1.5, 1.2, 1 + ((ci + 1) % 2)]];
    for (const [dx, dz, tiers] of cols) {
      for (let t = 0; t < tiers; t++) {
        const col = BOX_COLORS[ci % 4];
        const dark = new THREE.Color(col).multiplyScalar(0.7).getHex();
        const y = 1.2 + t * 2.4;
        const cx = sx + dx, cz = sz + dz;
        pieces.push(piece(box, col, { at: [cx, y, cz], scale: [2.4, 2.4, 6] }));
        for (let k = 0; k < 7; k++) {
          const zz = cz - 2.4 + k * 0.8;
          pieces.push(piece(box, dark, { at: [cx + 1.27, y, zz], scale: [0.14, 2.2, 0.18] }));
          pieces.push(piece(box, dark, { at: [cx - 1.27, y, zz], scale: [0.14, 2.2, 0.18] }));
        }
        ci++;
      }
    }
  }
}

// 旗の柱 (四隅 ±33.5) は townedge.js の addFlagPoles が置く (012b)。

export function buildTown(scene) {
  const pieces = [];
  const treePieces = [];
  addFence(pieces);
  addEdgePieces(pieces);   // 柵のすぐ外の町 (012b)
  for (let i = 0; i < BUILDINGS.length; i++) addBuilding(pieces, BUILDINGS[i], i);
  addChimneys(pieces);
  addTrees(pieces, treePieces);
  addContainers(pieces);

  // 動かない物は全部 1 つの geometry (draw call +1)。
  const townMesh = new THREE.Mesh(join(pieces), toon());
  townMesh.frustumCulled = false;
  scene.add(townMesh);
  // 木のふちの線 (draw call +1)。
  const treeLines = new THREE.Mesh(shell(join(treePieces), 0.06), lineMat());
  treeLines.frustumCulled = false;
  scene.add(treeLines);
  return { townMesh, treeLines };
}