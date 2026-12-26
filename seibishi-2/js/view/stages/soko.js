// 部品倉庫 (063): 絵だけ (計算は js/sim/stages/soko.js。庭と港は 1 字も変えない)。
// 天窓から朝の日が差す、とても明るい、おもちゃ箱のような倉庫。
// 床 (sokofloor.js)・棚 (racks.js)・低い壁と奥の壁 (窓 5 つ・赤い時計・歯車とスパナの印)・
// 外の草と木 (庭の物と同じ色)。
// 064: 動く床 (belts.js) と じどう修理機 (machine.js)。
// 毎コマ新しい物を作らない。
import * as THREE from 'three';
import { piece, join } from '../kit.js';
import { buildSokoFloor } from './sokofloor.js';
import { buildRacks, syncRacks } from './racks.js';
import { buildBelts, syncBelts } from './belts.js';
import { buildMachines, syncMachines } from './machine.js';

// js/sim/stages/soko.js の RACKS と同じ 8 つ (床の線と番地の字の場所)。
const RACKS = [
  { x: -18, z: -17, w: 10, d: 1.8 },
  { x: 0, z: -17, w: 10, d: 1.8 },
  { x: 18, z: -17, w: 10, d: 1.8 },
  { x: -18, z: 17, w: 10, d: 1.8 },
  { x: 0, z: 17, w: 10, d: 1.8 },
  { x: 18, z: 17, w: 10, d: 1.8 },
  { x: -13, z: 0, w: 8, d: 1.8 },
  { x: 13, z: 0, w: 8, d: 1.8 },
];

const WHITE = 0xfff6e4;   // 壁 (白)
const BAND = 0x5fb9d6;    // 壁のしたの水色の帯
const PANE = 0xa8dcf2;    // 窓 (水色の空)
const RED = 0xe8453a;     // 時計 (赤)
const DARK = 0x4a4453;    // 時計の針
const TRUNK = 0x8a5a3b;   // 木の幹 (庭の town.js と同じ)
const LEAF_A = 0x5fb04a;  // 葉 (庭の town.js と同じ)
const LEAF_B = 0x74c25a;

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 低い壁 3 面 (x = ±30 と z = +24): 高さ 1.6・白・下に水色の帯。1 つの geometry。
function buildWalls(group) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const pieces = [];
  const low = (x, z, sx, sz) => {
    pieces.push(piece(box, BAND, { at: [x, 0.225, z], scale: [sx, 0.45, sz] }));
    pieces.push(piece(box, WHITE, { at: [x, 1.025, z], scale: [sx - 0.02, 1.15, sz - 0.02] }));
  };
  low(-30, 0, 0.5, 49);
  low(30, 0, 0.5, 49);
  low(0, 24, 60.5, 0.5);
  const mesh = new THREE.Mesh(join(pieces), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.receiveShadow = true;
  group.add(mesh);
}

// 歯車とスパナの印 (奥の壁。「安全第一」ではなく)。build のときだけ 1 枚。
function markTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  // 歯車 (濃い青)。
  g.fillStyle = '#2a5d8f';
  g.save();
  g.translate(128, 128);
  for (let k = 0; k < 8; k++) {
    g.save();
    g.rotate((k * Math.PI) / 4);
    g.fillRect(-16, -92, 32, 36);
    g.restore();
  }
  g.beginPath(); g.arc(0, 0, 62, 0, 7); g.fill();
  g.restore();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(128, 128, 24, 0, 7); g.fill();
  // スパナ (白・ななめ・両端の丸い口)。
  g.save();
  g.translate(128, 128);
  g.rotate(-Math.PI / 4);
  g.fillStyle = '#ffffff';
  g.fillRect(-13, -70, 26, 140);
  for (const s of [-1, 1]) {
    g.beginPath(); g.arc(0, s * 76, 28, 0, 7); g.fill();
    g.globalCompositeOperation = 'destination-out';
    g.beginPath(); g.arc(0, s * 76, 14, 0, 7); g.fill();
    g.globalCompositeOperation = 'source-over';
  }
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 奥の壁 (z = -24): 高さ 6・大きな窓 5 つ (水色の空と雲)・赤い大きな時計・
// 歯車とスパナの印。窓と時計と雲は 1 つの geometry (頂点色)。
function buildBackWall(group) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const sph = new THREE.SphereGeometry(1, 10, 8);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 20);
  const pieces = [];
  const Z = -23.7;   // 壁の手前の面より少し手前

  // 壁の本体 (白・したに水色の帯)。
  pieces.push(piece(box, BAND, { at: [0, 0.225, -24], scale: [60.5, 0.45, 0.52] }));
  pieces.push(piece(box, WHITE, { at: [0, 3.225, -24], scale: [60.5, 5.55, 0.5] }));

  // 窓 5 つ: 水色の面 + 白いふち + 白い雲 2 つ。
  for (const wx of [-24, -12, 0, 12, 24]) {
    pieces.push(piece(box, PANE, { at: [wx, 2.85, Z - 0.02], scale: [6, 2.7, 0.06] }));
    pieces.push(piece(box, 0xffffff, { at: [wx, 4.29, Z], scale: [6.36, 0.18, 0.14] }));
    pieces.push(piece(box, 0xffffff, { at: [wx, 1.41, Z], scale: [6.36, 0.18, 0.14] }));
    pieces.push(piece(box, 0xffffff, { at: [wx - 3.09, 2.85, Z], scale: [0.18, 2.7, 0.14] }));
    pieces.push(piece(box, 0xffffff, { at: [wx + 3.09, 2.85, Z], scale: [0.18, 2.7, 0.14] }));
    pieces.push(piece(sph, 0xffffff, { at: [wx - 1.5, 3.3, Z + 0.08], scale: [1.1, 0.42, 0.14] }));
    pieces.push(piece(sph, 0xffffff, { at: [wx + 1.3, 2.5, Z + 0.08], scale: [0.8, 0.32, 0.12] }));
  }

  // 赤い大きな時計 (まん中の窓の上): 赤いふち・白い面・針 2 本。
  const cy = 5.1;
  pieces.push(piece(cyl, RED, { at: [0, cy, Z + 0.05], rot: [Math.PI / 2, 0, 0], scale: [0.85, 0.16, 0.85] }));
  pieces.push(piece(cyl, 0xffffff, { at: [0, cy, Z + 0.1], rot: [Math.PI / 2, 0, 0], scale: [0.68, 0.14, 0.68] }));
  pieces.push(piece(box, DARK, { at: [0, cy + 0.22, Z + 0.2], scale: [0.07, 0.44, 0.05] }));          // 長針 (12 方面き)
  pieces.push(piece(box, DARK, { at: [-0.13, cy + 0.075, Z + 0.2], rot: [0, 0, 1.05], scale: [0.07, 0.3, 0.05] })); // 短針
  pieces.push(piece(cyl, RED, { at: [0, cy, Z + 0.22], rot: [Math.PI / 2, 0, 0], scale: [0.09, 0.06, 0.09] }));

  const mesh = new THREE.Mesh(join(pieces), new THREE.MeshLambertMaterial({ vertexColors: true }));
  group.add(mesh);

  // 歯車とスパナの印 (窓の間のすきま)。
  const mark = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 2.6),
    new THREE.MeshBasicMaterial({ map: markTexture(), transparent: true })
  );
  mark.position.set(18, 3.0, Z + 0.05);
  group.add(mark);
}

// 外: 明るい緑の草と木 (庭の town.js と同じ色の木)。
function buildOutside(group) {
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(400, 400),
    new THREE.MeshLambertMaterial({ color: 0x8ecb62 })
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.y = -0.06;
  group.add(grass);

  // 木 1 本 (幹 + 丸い葉 2 つ) を作って、InstancedMesh でならべる。
  const cyl = new THREE.CylinderGeometry(0.22, 0.3, 1.6, 8);
  const sph = new THREE.SphereGeometry(1, 10, 8);
  const treeGeo = join([
    piece(cyl, TRUNK, { at: [0, 0.8, 0] }),
    piece(sph, LEAF_A, { at: [0, 2.3, 0], scale: 1.35 }),
    piece(sph, LEAF_B, { at: [0.55, 3.1, 0.3], scale: 0.95 }),
  ]);
  const TREES = [
    [-26, -30], [-16, -31], [-6, -29], [4, -31], [14, -30], [24, -31],   // 奥
    [-20, 30], [-7, 31], [6, 30], [19, 31],                              // 手前
    [-35, -12], [-36, 2], [-34, 14],                                     // 左
    [35, -10], [36, 4], [34, 16],                                        // 右
  ];
  const rnd = lcg(555);
  const im = new THREE.InstancedMesh(
    treeGeo,
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    TREES.length
  );
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
  const p = new THREE.Vector3(), s = new THREE.Vector3();
  for (let i = 0; i < TREES.length; i++) {
    const sc = 0.9 + rnd() * 0.6;
    e.set(0, rnd() * Math.PI * 2, 0);
    q.setFromEuler(e);
    p.set(TREES[i][0], -0.05, TREES[i][1]);
    s.set(sc, sc, sc);
    im.setMatrixAt(i, m.compose(p, q, s));
  }
  group.add(im);
}

function build(group) {
  buildSokoFloor(group, RACKS);
  buildWalls(group);
  buildBackWall(group);
  buildOutside(group);
  const racks = buildRacks(group, RACKS);
  const belts = buildBelts(group);         // 064: 動く床
  const machines = buildMachines(group);  // 064: じどう修理機
  return { racks, belts, machines };
}

function sync(T, sim, now) {
  syncRacks(T.racks, sim, now);
  syncBelts(T.belts, sim, now);        // 064: 模様とローラー
  syncMachines(T.machines, sim, now);  // 064: 修理機の動き
}

export default {
  id: 'soko',
  // 空と光の数の表: 天窓から朝の日が差す、とても明るい倉庫。
  look: {
    sky: [                          // dome の絵: [色, 場所] × 4 (天頂 → 中 → 下 → 地平)
      ['#7cc4ee', 0],              // 天頂
      ['#bfe4f5', 0.5],            // 中
      ['#fff2d6', 0.82],           // 下
      ['#fff2d6', 1],              // 地平
    ],
    background: 0xbfe4f5,          // dome が隠す。色は中と同じ。
    fog: { color: 0xfdf0d8, near: 80, far: 200 },
    late: {                        // 4 分後: 少しだけ暖色へ (量は控えめ)。
      sky: 0xffd9a6,
      fog: 0xffe9c4,
      cloud: 0xfff0d8,
      amount: { bg: 0.25, dome: 0.3, fog: 0.2, cloud: 0.25 },
    },
    hemi: { sky: 0xffffff, ground: 0xe8cfa8, power: 1.6 },
    sun: { color: 0xfff0cc, power: 2.1, from: [-14, 22, 10] },
    clouds: true,
  },
  build,
  sync,
};