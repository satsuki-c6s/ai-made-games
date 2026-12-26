// 柵のすぐ外の町 (012b): 草の帯・北のコンテナの列と道・西の小さな家と木・
// 東の倉庫と木箱・南の生け垣とベンチ・四隅の旗の柱。
// 動かない物は town.js の pieces に積まれ、1 つの geometry になる (draw call は増やさない)。
// 動く物 (木がゆれる・旗・車) は js/view/townmove.js。
import * as THREE from 'three';
import { piece } from './kit.js';

// --- 色 (012b の表) ---
const GRASS = 0x8ecb62;        // 草の帯
const GRASS_DARK = 0x7fbd55;   // 草のまだら (少し濃い丸)
const FLOWER = 0xf4efe2;       // 白い花の点
const ROAD = 0xb9b3b6;         // 北の道 (灰)
const ROAD_LINE = 0xffffff;    // 道の白い破線
const RED = 0xe8604c;
const BLUE = 0x4a8fd8;
const YELLOW = 0xffc21f;
const WHITE = 0xf4efe2;
const TEAL = 0x2fa58f;
const ORANGE = 0xff9f5a;
const WALL = 0xf4efe2;         // 家の壁 (白)
const WIN = 0x9fd6ee;          // 窓 (明るい水色)
const WIN_FRAME = 0xffffff;
const SHUTTER_DARK = 0x3a3a3a; // シャッターの黒じま
const WOOD = 0xb8793d;         // 木箱 (明るい)
const WOOD_DARK = 0xa0703c;    // 木箱 (濃いめ) とベンチの脚
const HEDGE = 0x6fbf4e;        // 生け垣
const POLE = 0xf4f1e6;         // 旗の柱 (白)

// コンテナの色 (となりどうし違う順に使う)。
const CONTAINER_COLORS = [RED, BLUE, YELLOW, WHITE, TEAL, ORANGE];

// 単位 geometry (build のときだけ作り、piece の scale で形を変える)。
const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const prism = new THREE.CylinderGeometry(1, 1, 1, 3); // 三角屋根の柱
const disc = new THREE.CircleGeometry(1, 10);
disc.rotateX(-Math.PI / 2); // 床に flat なまだら

// 倉庫の波の屋根: 半円柱 (上を向く・軸は z 方向)。build のときだけ 1 回回す。
const roofGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, 0, Math.PI);
roofGeo.rotateZ(Math.PI / 2);
roofGeo.rotateY(Math.PI / 2);

// 種つきの乱数 (build のときだけ。開いても同じ模様)。
function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 草の帯: 物の下に 4 面の帯 + 少し濃い丸いまだら + 小さな白い花の点。
function addGrass(pieces) {
  pieces.push(piece(box, GRASS, { at: [0, -0.01, -37.2], scale: [88, 0.08, 11.6] }));  // 北
  pieces.push(piece(box, GRASS, { at: [-35.9, -0.01, 0], scale: [9.2, 0.08, 56] }));   // 西
  pieces.push(piece(box, GRASS, { at: [35.9, -0.01, 0], scale: [9.2, 0.08, 56] }));    // 東
  pieces.push(piece(box, GRASS, { at: [0, -0.01, 33.9], scale: [60, 0.08, 5] }));      // 南
  // まだらと花の点 (道の上と家の内側は避ける)。
  const rnd = lcg(20261225);
  const zones = [
    [-42, 42, -36.9, -35.7], [-42, 42, -32.9, -31.6],
    [-40, -31.8, -27, 27], [31.8, 40, -27, 27],
    [-29, 29, 31.6, 36.2],
  ];
  for (let zi = 0; zi < zones.length; zi++) {
    const z0 = zones[zi];
    for (let i = 0; i < 7; i++) {
      const x = z0[0] + rnd() * (z0[1] - z0[0]);
      const z = z0[2] + rnd() * (z0[3] - z0[2]);
      const r = 0.5 + rnd() * 0.8;
      pieces.push(piece(disc, GRASS_DARK, { at: [x, 0.045, z], scale: [r, 1, r] }));
    }
    for (let i = 0; i < 12; i++) {
      const x = z0[0] + rnd() * (z0[1] - z0[0]);
      const z = z0[2] + rnd() * (z0[3] - z0[2]);
      pieces.push(piece(box, FLOWER, { at: [x, 0.07, z], scale: [0.12, 0.06, 0.12] }));
    }
  }
}

// コンテナ 1 つ: 長さ 6・奥行 2.4・高さ 2.5 + 手前の縦のみぞ 8 本 (少し濃い色)。
function addContainer(pieces, x, z, col, y0) {
  pieces.push(piece(box, col, { at: [x, y0 + 1.25, z], scale: [6, 2.5, 2.4] }));
  const dark = new THREE.Color(col).multiplyScalar(0.72).getHex();
  for (let k = 0; k < 8; k++) {
    const gx = x - 2.6 + k * (5.2 / 7);
    pieces.push(piece(box, dark, { at: [gx, y0 + 1.25, z + 1.26], scale: [0.2, 2.3, 0.12] }));
  }
}

// 北のコンテナの列: z = -34.2、x = -28 から 28 まで 7 メートルおき (9 個)。
// 3 つに 1 つは上に 1 つ (少しずらす)。色はとなりどうし違う。
function addNorthContainers(pieces) {
  const cols = [0, 1, 2, 4, 3, 5, 0, 1, 2]; // 赤・青・黄・青緑・白・だいだい・…
  for (let i = 0; i < 9; i++) {
    const x = -28 + i * 7;
    const col = CONTAINER_COLORS[cols[i]];
    addContainer(pieces, x, -34.2, col, 0);
    if (i % 3 === 2) {
      const top = CONTAINER_COLORS[(cols[i] + 2) % 6];
      addContainer(pieces, x + 0.5, -34.35, top, 2.5);
    }
  }
}

// 北の道: z = -39.5、幅 5 (灰 + 白い破線)。車とフォークリフトが走る。
function addNorthRoad(pieces) {
  pieces.push(piece(box, ROAD, { at: [0, 0, -39.5], scale: [90, 0.1, 5] }));
  for (let t = -44; t <= 44; t += 4) {
    pieces.push(piece(box, ROAD_LINE, { at: [t, 0.07, -39.5], scale: [1.6, 0.04, 0.28] }));
  }
}

// 西の小さな家: 5 × 5・高さ 3・三角屋根 1.8 (赤と青が交互)。
// 白い壁に、庭方面 (+x) に窓 2 つとドア。x = -35.5、z = -24 から 24 まで 9.6 おき。
function addWestHouses(pieces) {
  for (let i = 0; i < 6; i++) {
    const x = -35.5;
    const z = -24 + i * 9.6;
    const rc = i % 2 === 0 ? RED : BLUE;
    const dc = i % 2 === 0 ? BLUE : RED;
    pieces.push(piece(box, WALL, { at: [x, 1.5, z], scale: [5, 3, 5] }));
    pieces.push(piece(prism, rc, { at: [x, 3.6, z], rot: [-Math.PI / 2, 0, 0], scale: [3.2, 5.6, 1.2] }));
    pieces.push(piece(box, dc, { at: [x + 2.56, 1.1, z], scale: [0.16, 2.2, 1.1] }));
    for (const s of [-1, 1]) {
      const wz = z + s * 1.6;
      pieces.push(piece(box, WIN_FRAME, { at: [x + 2.54, 1.8, wz], scale: [0.14, 1.3, 1.4] }));
      pieces.push(piece(box, WIN, { at: [x + 2.6, 1.8, wz], scale: [0.2, 1.0, 1.1] }));
    }
  }
}

// 東の倉庫: 10 × 6・高さ 4・青緑の壁・白い波の屋根・黄と黒のしまのシャッター。
// x = 36、z = -20・0・20 の 3 つ。間に積んだ木箱 (1.2 の箱 6 個) と黄色いドラム缶。
function addEastWarehouses(pieces) {
  for (let i = 0; i < 3; i++) {
    const z = -20 + i * 20;
    pieces.push(piece(box, TEAL, { at: [36, 2, z], scale: [6, 4, 10] }));
    pieces.push(piece(roofGeo, WALL, { at: [36, 4, z], scale: [1.1, 10.6, 3.2] }));
    // シャッター (庭方面 -x の面): 黄と黒の縦じま 6 本。
    for (let k = 0; k < 6; k++) {
      const sz = z - 2.05 + k * 0.82;
      const sc = k % 2 === 0 ? YELLOW : SHUTTER_DARK;
      pieces.push(piece(box, sc, { at: [32.94, 1.6, sz], scale: [0.16, 3.2, 0.76] }));
    }
  }
  // 倉庫の間 (z = -10 と 10): 木箱の山 3+2+1 とドラム缶 2 本。
  const spots = [[36, -10], [36, 10]];
  for (let si = 0; si < 2; si++) {
    const cx = spots[si][0], cz = spots[si][1];
    const rows = [[-1.3, 0, 1.3], [-0.65, 0.65], [0]];
    for (let r = 0; r < 3; r++) {
      for (let k = 0; k < rows[r].length; k++) {
        const c = (r + k) % 2 === 0 ? WOOD : WOOD_DARK;
        pieces.push(piece(box, c, { at: [cx, 0.6 + r * 1.2, cz + rows[r][k]], scale: [1.2, 1.2, 1.2] }));
      }
    }
    pieces.push(piece(cyl, YELLOW, { at: [cx - 1.8, 0.6, cz + 2.4], scale: [0.45, 1.2, 0.45] }));
    pieces.push(piece(cyl, YELLOW, { at: [cx + 1.8, 0.6, cz - 2.4], scale: [0.45, 1.2, 0.45] }));
  }
}

// 南の生け垣: 高さ 0.9 (#6fbf4e) と赤・黄・白の花の点、ベンチ 3 つ (高さ 1.2 まで)。
// z = 33、x は -28〜28。遊ぶ所をかくさない低い物だけ。
function addSouthHedge(pieces) {
  pieces.push(piece(box, HEDGE, { at: [0, 0.45, 33], scale: [56, 0.9, 0.8] }));
  const rnd = lcg(5550123);
  const fc = [RED, YELLOW, FLOWER];
  for (let i = 0; i < 42; i++) {
    const x = -27 + rnd() * 54;
    const z = 32.7 + rnd() * 0.6;
    pieces.push(piece(box, fc[i % 3], { at: [x, 0.95, z], scale: [0.16, 0.12, 0.16] }));
  }
  for (let b = 0; b < 3; b++) {
    const bx = -18 + b * 18;
    pieces.push(piece(box, WOOD, { at: [bx, 0.5, 34.3], scale: [2.2, 0.12, 0.55] }));
    pieces.push(piece(box, WOOD_DARK, { at: [bx - 0.9, 0.25, 34.3], scale: [0.12, 0.5, 0.5] }));
    pieces.push(piece(box, WOOD_DARK, { at: [bx + 0.9, 0.25, 34.3], scale: [0.12, 0.5, 0.5] }));
    pieces.push(piece(box, WOOD, { at: [bx, 0.85, 34.55], scale: [2.2, 0.5, 0.1] }));
  }
}

// 四隅の旗の柱 (高さ 5)。布は townmove.js が波らせる。
function addFlagPoles(pieces) {
  const spots = [[-33.5, -33.5], [33.5, -33.5], [33.5, 33.5], [-33.5, 33.5]];
  for (let i = 0; i < 4; i++) {
    pieces.push(piece(cyl, POLE, { at: [spots[i][0], 2.5, spots[i][1]], scale: [0.16, 5, 0.16] }));
  }
}

// town.js の buildTown から呼ぶ (pieces に積むだけ)。
export function addEdgePieces(pieces) {
  addGrass(pieces);
  addNorthRoad(pieces);
  addNorthContainers(pieces);
  addWestHouses(pieces);
  addEastWarehouses(pieces);
  addSouthHedge(pieces);
  addFlagPoles(pieces);
}