// 港の物 (033・033b): 動かない物の絵。
// コンテナの壁 (x = -17.4 と -20.2)・門の形のクレーン 2 台 (z = -36 と (40, -34))・
// 突堤と灯台 (30, -40)・奥の倉庫 2 つと木箱とロープ・手前の木箱と浮き輪の置き台。
// buildPortProps(group) は build のとき 1 回だけ動く (毎コマ新しい物を作らない)。
// 遊ぶ所 (x -16〜21・z -31〜31) の外にだけ置く。ふちの線は付けない。
// draw call: コンテナ 3 + クレーン 1 + 奥 1 + 手前 1 + 突堤 1 + 灯台 2 = 9。
// 033a: 点検済み — 頼みの 4 つの直し (船・浮き・漁船・かもめ・タイヤ・外側の地面)
// は portmove.js と quay.js だけに入り、この file は変更不要。
// 033b: 南のふち (z > 10) に高さ 1.5 より高い物を置かない。南側にあったクレーン
//   (z = 37・脚が手前で遊ぶ所とかぶる) は海の上の右奥 (40, -34) へ動かした。
// (#3a3140 より暗い色なし・draw call 9・毎コマ新品なし。点検は test/portprops-check.mjs)
import * as THREE from 'three';
import { mergeGeoms, tf } from '../geom.js';
import { piece, join, toon } from '../kit.js';

const box = new THREE.BoxGeometry(1, 1, 1);

const RED = 0xe8604c, BLUE = 0x4a8fd8, YELLOW = 0xffc21f, TEAL = 0x2fa58f,
  CREAM = 0xf4efe2, ORANGE = 0xff9f5a, DARK = 0x4a3f4a;
// コンテナの 6 色 (となりどうし違う色に使う)。
const PALETTE = [RED, BLUE, YELLOW, TEAL, CREAM, ORANGE];

// --- コンテナ (長さ 6 = z の向き・幅 2.4・高さ 2.5) ---

// 体: 白い箱 + 面に縦のみぞ 8 本ずつ (灰色 → 体の色で暗くなる)。
function containerBodyGeo() {
  const p = [];
  p.push(piece(box, 0xffffff, { scale: [2.4, 2.5, 6] }));
  for (let i = 0; i < 8; i++) {
    const z = -2.625 + i * 0.75;
    p.push(piece(box, 0xc9c9c9, { at: [1.21, 0, z], scale: [0.06, 2.3, 0.16] }));
    p.push(piece(box, 0xc9c9c9, { at: [-1.21, 0, z], scale: [0.06, 2.3, 0.16] }));
  }
  return join(p);
}

// 扉のわく (白い縦 2 本と上 1 本。z = +3 の端面)。
function containerFrameGeo() {
  const p = [];
  p.push(piece(box, CREAM, { at: [-1.02, 0, 3.03], scale: [0.16, 2.34, 0.1] }));
  p.push(piece(box, CREAM, { at: [1.02, 0, 3.03], scale: [0.16, 2.34, 0.1] }));
  p.push(piece(box, CREAM, { at: [0, 1.1, 3.03], scale: [2.2, 0.16, 0.1] }));
  return join(p);
}

// 白い番号 (canvas。 Transparent な地)。
function numberTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.font = 'bold 84px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('3021', 128, 68);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 置き場所 [x, y, z, 色の番地]。となりどうし違う色になる番地を付ける。
function containerSpots() {
  const s = [];
  // 1 列目 x = -17.4: 1 段目 10 個 (z = -28.35 + 6.3k)。
  for (let k = 0; k < 10; k++) s.push([-17.4, 1.25, -28.35 + k * 6.3, (k * 2) % 6]);
  // 2 段目 3 つ (少しずらす)。そのうち 2 つに 3 段目を重ねる。
  const up = [-16, 0, 16];
  for (let k = 0; k < 3; k++) {
    s.push([-17.4, 3.75, up[k] + 1.1, (k * 2 + 3) % 6]);
    if (k !== 1) s.push([-17.4, 6.25, up[k] + 1.1, (k * 2 + 5) % 6]);
  }
  // 2 列目 x = -20.2: 1 段目 8 個。
  for (let k = 0; k < 8; k++) s.push([-20.2, 1.25, -22.05 + k * 6.3, (k * 2 + 1) % 6]);
  // 3 段の所: 2 列 (z = -12.6 と 12.6) に 3 段ずつ。
  for (const z of [-12.6, 12.6]) {
    for (let t = 0; t < 3; t++) s.push([-20.2, 1.25 + t * 2.5, z, (t * 3 + 2) % 6]);
  }
  return s;
}

// --- 門の形のクレーン (原点を z = 0 に作り、z = -36 と (40, -34) に置く) ---
// 4 本の足 (0.7 角・高さ 15)・上の梁 (長さ 26 = x 8〜34・海の上へ 12 出る)・
// 運転席 (黄色)・つり下げたコンテナ (奥の分は portmove.js が動かす)。
function craneGeo() {
  const p = [];
  for (const lx of [10, 17]) {
    for (const lz of [-2.2, 2.2]) {
      p.push(piece(box, CREAM, { at: [lx, 7.5, lz], scale: [0.7, 15, 0.7] }));
    }
    p.push(piece(box, CREAM, { at: [lx, 14.3, 0], scale: [0.55, 0.55, 5.05] }));
  }
  // 梁 (赤 + 上の白い帯)。
  p.push(piece(box, RED, { at: [21, 15.55, 0], scale: [26, 1.1, 1.0] }));
  p.push(piece(box, CREAM, { at: [21, 16.16, 0], scale: [26, 0.14, 1.04] }));
  // 機械室 (赤) と運転席 (黄色)。
  p.push(piece(box, RED, { at: [11.5, 16.95, 0], scale: [3.4, 1.4, 1.8] }));
  p.push(piece(box, YELLOW, { at: [14.6, 13.9, 0], scale: [2.2, 1.9, 2.2] }));
  p.push(piece(box, DARK, { at: [14.6, 14.2, 1.14], scale: [1.7, 0.8, 0.08] }));
  // つり下げたコンテナ (手前のクレーンの分。奥のは portmove.js)。
  p.push(piece(box, BLUE, { at: [21, 12.4, 0], scale: [6, 2.5, 2.4] }));
  p.push(piece(box, DARK, { at: [18.8, 14.35, 0], scale: [0.07, 1.4, 0.07] }));
  p.push(piece(box, DARK, { at: [23.2, 14.35, 0], scale: [0.07, 1.4, 0.07] }));
  return join(p);
}

// --- 奥 (z < -31): 倉庫 2 つと木箱とロープの輪 (1 つの形にcombine) ---
function backGeo() {
  const p = [];
  // 低い倉庫 (10 × 5 × 3.5。赤い屋根と青い屋根)。
  p.push(piece(box, CREAM, { at: [-8, 1.3, -36.5], scale: [10, 2.6, 5] }));
  p.push(piece(box, RED, { at: [-8, 3.05, -36.5], scale: [10.6, 0.9, 5.6] }));
  p.push(piece(box, DARK, { at: [-8, 1.1, -33.95], scale: [2.4, 2.2, 0.1] }));
  p.push(piece(box, CREAM, { at: [8, 1.3, -36.5], scale: [10, 2.6, 5] }));
  p.push(piece(box, BLUE, { at: [8, 3.05, -36.5], scale: [10.6, 0.9, 5.6] }));
  p.push(piece(box, DARK, { at: [8, 1.1, -33.95], scale: [2.4, 2.2, 0.1] }));
  // 積んだ木箱 (z = -33.8)。
  const crates = [
    [-13.5, 0.6], [-12.2, 0.6], [-12.85, 1.8],
    [-2.5, 0.6], [-1.2, 0.6], [3.5, 0.6],
    [14.5, 0.6], [15.8, 0.6], [15.15, 1.8],
  ];
  for (let i = 0; i < crates.length; i++) {
    p.push(piece(box, i % 2 ? 0xb8793d : 0xc98d4e,
      { at: [crates[i][0], crates[i][1], -33.8], scale: 1.2 }));
  }
  // ロープの輪 3 つ。
  for (const rx of [-5.5, 5.0, 11.5]) {
    const t = new THREE.TorusGeometry(0.55, 0.14, 8, 16);
    t.rotateX(Math.PI / 2);
    t.translate(rx, 0.14, -33.6);
    p.push(piece(t, 0xd8b878));
  }
  return join(p);
}

// --- 手前 (z > 31): 低い木箱と浮き輪の置き台 (高さ 1.2 まで) ---
function frontGeo() {
  const p = [];
  const xs = [-10.5, -4.5, 6.5, 13.5];
  for (let i = 0; i < 4; i++) {
    p.push(piece(box, i % 2 ? 0xc98d4e : 0xb8793d,
      { at: [xs[i], 0.55, 33.6], scale: [1.3, 1.1, 1.3] }));
  }
  // 浮き輪の置き台 (x = 1。台 0.9 + 上の赤と白の輪)。
  p.push(piece(box, BLUE, { at: [1, 0.45, 33.5], scale: [2.8, 0.9, 1.4] }));
  p.push(piece(box, CREAM, { at: [1, 0.93, 33.5], scale: [3.0, 0.12, 1.6] }));
  for (const rx of [0.3, 1.7]) {
    const t = new THREE.TorusGeometry(0.42, 0.13, 8, 16);
    t.rotateX(Math.PI / 2);
    t.translate(rx, 1.06, 33.5);
    p.push(piece(t, rx < 1 ? RED : CREAM));
  }
  return join(p);
}

// --- 灯台 (高さ 11・赤と白のしま・上に光る部屋) ---
function lighthouseTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 256;
  const g = c.getContext('2d');
  const bands = 9;
  for (let i = 0; i < bands; i++) {
    g.fillStyle = i % 2 ? '#fff6e6' : '#e8604c';
    g.fillRect(0, (256 / bands) * i, 32, 256 / bands + 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildPortProps(group) {
  // コンテナの壁 (体 + 扉のわく + 白い番号。同じ行列を 3 つの InstancedMesh に入れる)。
  const spots = containerSpots();
  const n = spots.length;
  const body = new THREE.InstancedMesh(containerBodyGeo(), toon(), n);
  const frame = new THREE.InstancedMesh(containerFrameGeo(), toon(), n);
  const numGeo = new THREE.PlaneGeometry(1.7, 0.85);
  numGeo.rotateY(Math.PI / 2);
  numGeo.translate(1.24, 0.3, 1.5);
  const num = new THREE.InstancedMesh(numGeo,
    new THREE.MeshBasicMaterial({ map: numberTexture(), transparent: true, depthWrite: false }), n);
  const m = new THREE.Matrix4();
  const col = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const sp = spots[i];
    m.makeTranslation(sp[0], sp[1], sp[2]);
    body.setMatrixAt(i, m);
    frame.setMatrixAt(i, m);
    num.setMatrixAt(i, m);
    body.setColorAt(i, col.setHex(PALETTE[sp[3]]));
  }
  body.castShadow = true;
  group.add(body); group.add(frame); group.add(num);

  // クレーン 2 台 (033b: 南の 1 台は z = 37 から海の上の右奥 (40, -34) へ動かした)。
  const crane = new THREE.InstancedMesh(craneGeo(), toon(), 2);
  crane.setMatrixAt(0, m.makeTranslation(0, 0, -36));
  crane.setMatrixAt(1, m.makeTranslation(40, 0, -34));
  crane.castShadow = true;
  group.add(crane);

  // 奥と手前 (それぞれ 1 つの形)。
  const back = new THREE.Mesh(backGeo(), toon());
  back.castShadow = true;
  group.add(back);
  const front = new THREE.Mesh(frontGeo(), toon());
  front.castShadow = true;
  group.add(front);

  // 突堤 (石。x 22〜33・z -42〜-38。上面 y = 0.4)。
  const pier = new THREE.Mesh(
    new THREE.BoxGeometry(11, 3, 4),
    new THREE.MeshLambertMaterial({ color: 0xa8927a })
  );
  pier.position.set(27.5, -1.1, -40);
  pier.receiveShadow = true;
  group.add(pier);

  // 灯台の塔 (赤と白のしま) と光る部屋 (うすい黄 + 赤い屋根)。
  const tower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.85, 1.25, 11, 12),
    new THREE.MeshLambertMaterial({ map: lighthouseTexture() })
  );
  tower.position.set(30, 5.9, -40);
  tower.castShadow = true;
  group.add(tower);
  const room = new THREE.Mesh(mergeGeoms([
    { g: new THREE.CylinderGeometry(1.0, 1.0, 1.3, 12), m: tf(30, 12.05, -40), c: 0xfff0a8 },
    { g: new THREE.ConeGeometry(1.25, 0.9, 12), m: tf(30, 13.15, -40), c: 0xe8604c },
  ]), new THREE.MeshBasicMaterial({ vertexColors: true }));
  group.add(room);

  return { body, frame, num, crane, back, front, pier, tower, room };
}