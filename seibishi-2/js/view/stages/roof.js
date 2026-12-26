// 発電所の屋上の床 (068 → 068a): CanvasTexture 1 枚 (2048 × 2048) を 50 × 50 メールの床に張る。
// 朝の空のような水色の板 (#86b4ce / #78a8c4 の 5 メートルの四角をばらばら) +
// 目地 (白 #e6f4fa・はば 0.10) + 角にびょうの点 (#5d8dab) +
// まん中の橙 (#ff8a1f) の太い輪 (半径 6・はば 1.0) だけ (羽根車の絵は 068a で消した) +
// ふち (0.6 内側・はば 0.8) の橙と白 (#ff8a1f / #fff8ea) のななめのしま +
// 9 つの送風口 (±15・0・0・±15) の右下 (x + 4.6, z + 4.2) の白い番号 1〜9 +
// 4 すみの黄と濃い のしまの三角 + ふちのそばの太陽電池の青い板 6 枚 (床の絵・通れる)。
// 床は view なので sim に影響しない。乱数は種つき (開いても同じ模様)。
// 台 (厚さ 3 メートル・#f4f9fb の台。上の面は y = -0.06 で床と重ならない) と
//低い手すり (高さ 0.9・庭の柵の作り) もここで作る。
import * as THREE from 'three';
import { piece, join } from '../kit.js';

const W = 50, H = 50;          // 床の広さ (メートル)
const POST = 0x45b8e0;         // 手すりの柱 (水色)
const RAIL = 0xffffff;         // 手すりの横棒 (白)
const FAN_POS = [-15, 0, 15];  // 送風口の場所 (js/sim/stages/okujo.js と同じ)

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// すみの三角 1 つ (黄 #ffd02e と濃い #4a4458 のななめのしま)。
// corner は (sx * 25, sz * 25) の形。はし 5 メートルの直角三角。
function cornerStripes(g, sx, sz, X, Z, SX, SZ) {
  g.save();
  // すみのまわりに移して、左右をさかさにしても描けるようにする。
  g.translate(X(sx * 25), Z(sz * 25));
  g.scale(sx, sz);
  // 三角 (0,0) (-5,0) (0,-5) をさんちょう。
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(-5 * SX, 0);
  g.lineTo(0, -5 * SZ);
  g.closePath();
  g.clip();
  g.fillStyle = '#ffd02e';
  g.fillRect(-6 * SX, -6 * SZ, 7 * SX, 7 * SZ);
  // ななめのしま (はなめんに平行・はば 0.6・間 1.2)。
  g.fillStyle = '#4a4458';
  g.rotate(Math.PI / 4);
  for (let k = -8; k <= 4; k++) {
    g.fillRect(k * 1.8 * SX, -12 * SZ, 0.6 * SX, 24 * SZ);
  }
  g.restore();
}

// ふちのななめのしま (068a): ふちから 0.6 内側からはば 0.8 の帯。
// 橙 #ff8a1f と白 #fff8ea のななめのしま (1 本 0.8 メートル)。
function edgeStripes(g, X, Z, SX, SZ) {
  g.save();
  // 帯 (外側 24.4・内側 23.6 の四角の輪)。
  g.beginPath();
  g.rect(X(-24.4), Z(-24.4), 48.8 * SX, 48.8 * SZ);
  g.rect(X(-23.6), Z(-23.6), 47.2 * SX, 47.2 * SZ);
  g.clip('evenodd');
  // ななめのしま (はば 0.8・橙と白の 2 色)。
  g.translate(X(0), Z(0));
  g.rotate(Math.PI / 4);
  const R = 40 * SX;
  for (let k = -40; k <= 40; k++) {
    g.fillStyle = k % 2 === 0 ? '#ff8a1f' : '#fff8ea';
    g.fillRect(k * 0.8 * SX, -R, 0.8 * SX, 2 * R);
  }
  g.restore();
}

// 送風口の番号 (068a): 白い数字 1〜9 (高さ 1.7 メートル・濃さ 85%・太字)。
// 場所は送風口 (FAN_POS) の右下 (x + 4.6, z + 4.2)。
function fanNumbers(g, X, Z, SX, SZ) {
  g.save();
  g.fillStyle = '#ffffff';
  g.globalAlpha = 0.85;
  g.font = 'bold ' + Math.round(1.7 * SZ) + 'px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let id = 1;
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      g.fillText(String(id), X(FAN_POS[i] + 4.6), Z(FAN_POS[j] + 4.2));
      id++;
    }
  }
  g.restore();
}

// 太陽電池の板 1 枚 (青 #2f6fd0 + 白い格子 + ふちに白い枠 0.12)。px, py は中心・w × h はメートル。
function solarPanel(g, px, py, w, h, SX, SZ) {
  g.fillStyle = '#2f6fd0';
  g.fillRect(px - (w / 2) * SX, py - (h / 2) * SZ, w * SX, h * SZ);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 0.07 * ((SX + SZ) / 2);
  // 格子: 長辺のほうに 0.8 メートルごと。
  const nx = Math.max(2, Math.round(w / 0.8));
  const nz = Math.max(2, Math.round(h / 0.8));
  for (let k = 1; k < nx; k++) {
    const x = px - (w / 2) * SX + (w * k * SX) / nx;
    g.beginPath(); g.moveTo(x, py - (h / 2) * SZ); g.lineTo(x, py + (h / 2) * SZ); g.stroke();
  }
  for (let k = 1; k < nz; k++) {
    const y = py - (h / 2) * SZ + (h * k * SZ) / nz;
    g.beginPath(); g.moveTo(px - (w / 2) * SX, y); g.lineTo(px + (w / 2) * SX, y); g.stroke();
  }
  // ふちの白い枠 (はば 0.12)。
  g.lineWidth = 0.12 * ((SX + SZ) / 2);
  g.strokeRect(px - (w / 2) * SX, py - (h / 2) * SZ, w * SX, h * SZ);
}

// 床の絵 (CanvasTexture 1 枚)。
function buildFloor(group) {
  const SIZE = 2048;
  const SX = SIZE / W, SZ = SIZE / H;   // 1 メートルの px
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const g = c.getContext('2d');
  const X = (x) => (x + W / 2) * SX;
  const Z = (z) => (z + H / 2) * SZ;
  const rnd = lcg(20261225);

  // 1. 地 + 5 メートル角の板 (朝の空のような水色の 2 色) + 目地 (白) + びょうの点。
  g.fillStyle = '#86b4ce';
  g.fillRect(0, 0, SIZE, SIZE);
  for (let i = 0; i * 5 < W; i++) {
    for (let j = 0; j * 5 < H; j++) {
      g.fillStyle = rnd() < 0.5 ? '#86b4ce' : '#78a8c4';
      g.fillRect(X(-25 + i * 5), Z(-25 + j * 5), 5 * SX, 5 * SZ);
    }
  }
  g.strokeStyle = '#e6f4fa';
  g.lineWidth = 0.10 * SX;
  for (let k = 0; k * 5 <= W; k++) {
    g.beginPath();
    g.moveTo(X(-25 + k * 5), 0);
    g.lineTo(X(-25 + k * 5), SIZE);
    g.stroke();
  }
  for (let k = 0; k * 5 <= H; k++) {
    g.beginPath();
    g.moveTo(0, Z(-25 + k * 5));
    g.lineTo(SIZE, Z(-25 + k * 5));
    g.stroke();
  }
  // びょうの点 (目地の交点・濃い水色の小さい丸)。
  g.fillStyle = '#5d8dab';
  for (let i = 0; i * 5 <= W; i++) {
    for (let j = 0; j * 5 <= H; j++) {
      g.beginPath();
      g.ellipse(X(-25 + i * 5), Z(-25 + j * 5), 0.09 * SX, 0.09 * SZ, 0, 0, 7);
      g.fill();
    }
  }

  // 2. すみの三角 (4 すみ。ふちのしまの下に描く)。
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    cornerStripes(g, sx, sz, X, Z, SX, SZ);
  }

  // 3. ふちの橙と白のななめのしま (068a。水色の線は消した)。
  edgeStripes(g, X, Z, SX, SZ);

  // 4. まん中: 橙の太い輪 (半径 6・はば 1.0) だけ (068a: 羽根車の絵は消した)。
  g.strokeStyle = '#ff8a1f';
  g.lineWidth = 1.0 * ((SX + SZ) / 2);
  g.beginPath();
  g.ellipse(X(0), Z(0), 6 * SX, 6 * SZ, 0, 0, 7);
  g.stroke();

  // 5. 送風口の番号 (白い数字 1〜9。送風口の右下)。
  fanNumbers(g, X, Z, SX, SZ);

  // 6. 太陽電池の青い板 6 枚 (ふちのそば。床の絵として。通れる)。
  //    左右のふち 4 枚 (縦) +南のふち 2 枚 (横)。送風口 (±15・0) をさける。
  solarPanel(g, X(-20.5), Z(-8), 2.4, 4, SX, SZ);
  solarPanel(g, X(-20.5), Z(8), 2.4, 4, SX, SZ);
  solarPanel(g, X(20.5), Z(-8), 2.4, 4, SX, SZ);
  solarPanel(g, X(20.5), Z(8), 2.4, 4, SX, SZ);
  solarPanel(g, X(-8), Z(20.5), 4, 2.4, SX, SZ);
  solarPanel(g, X(8), Z(20.5), 4, 2.4, SX, SZ);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(W, H),
    new THREE.MeshLambertMaterial({ map: tex })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  return floor;
}

// 台 (厚さ 3 メートル。床の下)。上の面は y = -0.06 で、床 (y = 0) と重ならない
// (068a 直し: もともとの台は上の面が y = 0 で床と重なり、床の絵がちらついて消えていた)。
function buildPlinth(group) {
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(51, 3, 51),
    new THREE.MeshLambertMaterial({ color: 0xf4f9fb })
  );
  plinth.position.y = -1.56;
  group.add(plinth);
  return plinth;
}

// 低い手すり (高さ 0.9・水色の柱と白い横棒 2 本。庭の柵の作り)。1 つの geometry。
function buildRail(group) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const pieces = [];
  // 柱: 5 メートルごと (すみは 1 回だけ)。
  const seen = new Set();
  const add = (x, z) => {
    const k = x + ',' + z;
    if (seen.has(k)) return;
    seen.add(k);
    pieces.push(piece(box, POST, { at: [x, 0.45, z], scale: [0.16, 0.9, 0.16] }));
  };
  for (let t = -25; t <= 25; t += 5) {
    add(t, -25); add(t, 25); add(-25, t); add(25, t);
  }
  // 白い横棒 2 本 (高さ 0.45 と 0.82)。
  for (const y of [0.45, 0.82]) {
    pieces.push(piece(box, RAIL, { at: [0, y, -25], scale: [50.16, 0.1, 0.1] }));
    pieces.push(piece(box, RAIL, { at: [0, y, 25], scale: [50.16, 0.1, 0.1] }));
    pieces.push(piece(box, RAIL, { at: [-25, y, 0], scale: [0.1, 0.1, 50.16] }));
    pieces.push(piece(box, RAIL, { at: [25, y, 0], scale: [0.1, 0.1, 50.16] }));
  }
  const mesh = new THREE.Mesh(join(pieces), new THREE.MeshLambertMaterial({ vertexColors: true }));
  mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}

export function buildRoof(group) {
  const floor = buildFloor(group);
  const plinth = buildPlinth(group);
  const rail = buildRail(group);
  return { floor, plinth, rail };
}
