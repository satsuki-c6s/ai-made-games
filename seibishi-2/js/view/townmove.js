// 工場の町の動く物 (012b): 北の道を 1 秒 4 メートル走るフォークリフト 2 台と車 2 台・
// コンテナの前 (z = -32.6) を箱を持って行ったり来たりするフォークリフト 1 台・
// 四隅の旗 4 本 (赤と白のしま・風で波打つ)・西の丸い木 10 本 (風でゆれる)・雲の影 4 つ。
// draw call: フォークリフト 1 + 車 2 + 箱 1 + 旗 1 + 木 1 + 雲の影 1 = 7。
import * as THREE from 'three';
import { piece, join, toon } from './kit.js';

// 単位 geometry (build のときだけ)。
const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const sph = new THREE.SphereGeometry(1, 8, 6);

// --- 北の道の一周 (角の丸い長方形。车もフォークリフトもここを走る) ---
// 上のまっすぐ z = -41 (+x 方向)・下のまっすぐ z = -38 (-x 方向)・両端の弧 半径 1.5。
const LX0 = -40.5, LX1 = 40.5, LZT = -41, LZB = -38, LZM = -39.5, LR = 1.5;
const STRAIGHT = LX1 - LX0;              // 81
const ARC = Math.PI * LR;                // 約 4.71
const PER = STRAIGHT * 2 + ARC * 2;      // 一周 約 171.4
const SPEED = 4;                         // 1 秒に 4 メートル

// 道の一周の位置と向き (進む方へ向ける)。out に書き込む (毎コマ新品を作らない)。
function loopAt(s, out) {
  s = ((s % PER) + PER) % PER;
  if (s < STRAIGHT) {
    out.x = LX0 + s; out.z = LZT; out.yaw = Math.PI / 2;
  } else if (s < STRAIGHT + ARC) {
    const th = -Math.PI / 2 + (s - STRAIGHT) / LR;
    out.x = LX1 + LR * Math.cos(th);
    out.z = LZM + LR * Math.sin(th);
    out.yaw = Math.atan2(-Math.sin(th), Math.cos(th));
  } else if (s < STRAIGHT * 2 + ARC) {
    out.x = LX1 - (s - STRAIGHT - ARC); out.z = LZB; out.yaw = -Math.PI / 2;
  } else {
    const th = Math.PI / 2 + (s - STRAIGHT * 2 - ARC) / LR;
    out.x = LX0 + LR * Math.cos(th);
    out.z = LZM + LR * Math.sin(th);
    out.yaw = Math.atan2(-Math.sin(th), Math.cos(th));
  }
}

// コンテナ前の往復 (x = -22 〜 22、z = -32.6)。out に書き込む。
function shuttleAt(s, out) {
  const range = 22;
  let t = s % (range * 4);
  if (t < 0) t += range * 4;
  out.z = -32.6;
  if (t < range * 2) { out.x = -range + t; out.yaw = Math.PI / 2; }
  else { out.x = range * 3 - t; out.yaw = -Math.PI / 2; }
}

// フォークリフト 1 台の形 (黄色い車体 + 黒い mast と forks と車輪)。 front は +Z。
function forkliftGeo() {
  const yellow = 0xf2b632, dark = 0x3a3f47, seat = 0x2f333a;
  const p = [];
  p.push(piece(box, yellow, { at: [0, 0.62, -0.2], scale: [1.3, 0.75, 1.9] }));   // 車体
  p.push(piece(box, yellow, { at: [0, 0.9, -1.05], scale: [1.2, 0.55, 0.5] }));   // おもり
  p.push(piece(box, seat, { at: [0, 1.12, -0.35], scale: [0.7, 0.35, 0.6] }));    // すわり
  p.push(piece(box, dark, { at: [0.55, 1.62, -0.95], scale: [0.09, 1.15, 0.09] }));
  p.push(piece(box, dark, { at: [-0.55, 1.62, -0.95], scale: [0.09, 1.15, 0.09] }));
  p.push(piece(box, dark, { at: [0, 2.2, -0.55], scale: [1.3, 0.1, 1.35] }));     // てんじ
  p.push(piece(box, dark, { at: [0.45, 1.3, 0.95], scale: [0.12, 2.4, 0.14] }));  // mast
  p.push(piece(box, dark, { at: [-0.45, 1.3, 0.95], scale: [0.12, 2.4, 0.14] }));
  p.push(piece(box, dark, { at: [0, 0.6, 1.02], scale: [1.0, 0.55, 0.1] }));      // carriage
  p.push(piece(box, dark, { at: [0.3, 0.16, 1.55], scale: [0.14, 0.07, 1.0] }));  // forks
  p.push(piece(box, dark, { at: [-0.3, 0.16, 1.55], scale: [0.14, 0.07, 1.0] }));
  const wheels = [[0.62, 0.55], [-0.62, 0.55], [0.62, -0.8], [-0.62, -0.8]];
  for (let i = 0; i < 4; i++) {
    p.push(piece(cyl, dark, {
      at: [wheels[i][0], 0.34, wheels[i][1]], rot: [0, 0, Math.PI / 2], scale: [0.34, 0.22, 0.34],
    }));
  }
  return join(p);
}

// 車 1 台の形 (色つき車体 + 暗いこうやと車輪)。 front は +Z。
function carGeo(bodyColor) {
  const dark = 0x2f333a, glass = 0x9fd6ee;
  const p = [];
  p.push(piece(box, bodyColor, { at: [0, 0.55, 0], scale: [1.5, 0.6, 2.8] }));    // 車体
  p.push(piece(box, bodyColor, { at: [0, 1.0, -0.2], scale: [1.3, 0.5, 1.5] }));  // こうや
  p.push(piece(box, glass, { at: [0, 1.05, 0.56], scale: [1.1, 0.34, 0.1] }));    // まえガラス
  const wheels = [[0.72, 0.9], [-0.72, 0.9], [0.72, -0.9], [-0.72, -0.9]];
  for (let i = 0; i < 4; i++) {
    p.push(piece(cyl, dark, {
      at: [wheels[i][0], 0.3, wheels[i][1]], rot: [0, 0, Math.PI / 2], scale: [0.3, 0.2, 0.3],
    }));
  }
  return join(p);
}

// 西の丸い木 1 本 (幹 + 葉の玉 2 つ。高さ 3 ほど)。根もとを原点にする。
function treeGeo() {
  const p = [];
  p.push(piece(cyl, 0xa0703c, { at: [0, 0.7, 0], scale: [0.26, 1.4, 0.26] }));
  p.push(piece(sph, 0x5fb548, { at: [0, 1.95, 0], scale: 1.0 }));
  p.push(piece(sph, 0x7ccb5e, { at: [0.45, 2.55, 0.25], scale: 0.7 }));
  return join(p);
}

// 旗の布 (赤と白のしまの模様 1 枚。canvas)。左ふちを柱につける。
function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 16; c.height = 64;
  const g = c.getContext('2d');
  const cols = ['#e8604c', '#f4efe2', '#e8604c', '#f4efe2'];
  for (let i = 0; i < 4; i++) {
    g.fillStyle = cols[i];
    g.fillRect(0, i * 16, 16, 16);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 雲の影: やわらかい丸い模様 1 枚 (canvas)。
function shadowTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  gr.addColorStop(0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.55)');
  gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 旗の四隅 (柵の外 ±33.5) と布の向き (庭のまん中へ向ける)。
const FLAG_SPOTS = [[-33.5, -33.5], [33.5, -33.5], [33.5, 33.5], [-33.5, 33.5]];
// 西の丸い木: 家の間 (z の間) に x = -33.4 と -37.5 の 2 列。
const TREE_SPOTS = [];
for (const tx of [-33.4, -37.5]) {
  for (const tz of [-19.2, -9.6, 0, 9.6, 19.2]) TREE_SPOTS.push([tx, tz]);
}
// 雲の影 4 つ: { z, size, base, speed }。
const SHADOWS = [
  { z: -25, size: 12, base: 0, speed: 1.0 },
  { z: 8, size: 16, base: -70, speed: 1.3 },
  { z: 30, size: 10, base: 45, speed: 0.85 },
  { z: -36, size: 14, base: -25, speed: 1.15 },
];

export function buildTownMove(scene) {
  // フォークリフト 3 台 (道の 2 + コンテナ前の 1。同じ geometry の InstancedMesh)。
  const forklifts = new THREE.InstancedMesh(forkliftGeo(), toon(), 3);
  forklifts.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  forklifts.frustumCulled = false;
  scene.add(forklifts);
  // 車 2 台 (赤と青。別の geometry を 2 mesh)。
  const cars = [];
  const carCols = [0xe8604c, 0x4a8fd8];
  for (let i = 0; i < 2; i++) {
    const m = new THREE.Mesh(carGeo(carCols[i]), toon());
    m.frustumCulled = false;
    scene.add(m);
    cars.push(m);
  }
  // コンテナ前のフォークリフトが運ぶ箱 1 個。
  const boxMesh = new THREE.Mesh(
    join([piece(box, 0xb8793d, { scale: [1.1, 1.1, 1.1] })]), toon()
  );
  boxMesh.frustumCulled = false;
  scene.add(boxMesh);
  // 旗の布 4 枚 (InstancedMesh 1 つ。模様は赤と白のしま)。基準位置は userData に。
  const clothGeo = new THREE.PlaneGeometry(2.2, 1.3, 10, 4);
  clothGeo.translate(1.1, 0, 0);   // 左ふちを柱につける
  const flags = new THREE.InstancedMesh(
    clothGeo,
    new THREE.MeshLambertMaterial({ map: flagTexture(), side: THREE.DoubleSide }),
    4
  );
  flags.frustumCulled = false;
  const fm = new THREE.Matrix4();
  const fq = new THREE.Quaternion();
  const fp = new THREE.Vector3();
  const fs = new THREE.Vector3(1, 1, 1);
  for (let i = 0; i < 4; i++) {
    const cx = FLAG_SPOTS[i][0], cz = FLAG_SPOTS[i][1];
    fq.setFromEuler(new THREE.Euler(0, Math.atan2(cz, -cx), 0));
    fp.set(cx, 4.15, cz);
    fm.compose(fp, fq, fs);
    flags.setMatrixAt(i, fm);
  }
  scene.add(flags);
  const pos = clothGeo.attributes.position;
  const base = new Float32Array(pos.count);
  for (let k = 0; k < pos.count; k++) base[k] = pos.getX(k);
  flags.userData.base = base;
  // 西の丸い木 10 本 (InstancedMesh 1 つ。根もとが原点なのでゆれも根もとから)。
  const trees = new THREE.InstancedMesh(treeGeo(), toon(), TREE_SPOTS.length);
  trees.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trees.frustumCulled = false;
  scene.add(trees);
  // 雲の影 (InstancedMesh 1 つ。draw call +1)。床の上 0.02・青むらさき・濃さ 10%。
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTexture(), color: 0x5a4a8a, transparent: true, opacity: 0.1,
    depthWrite: false, fog: false,
  });
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), shadowMat, SHADOWS.length);
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadows.frustumCulled = false;
  scene.add(shadows);
  return { forklifts, cars, boxMesh, flags, trees, shadows };
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const tm = new THREE.Matrix4();
const tq = new THREE.Quaternion();
const te = new THREE.Euler();
const tp = new THREE.Vector3();
const ts = new THREE.Vector3(1, 1, 1);
const tqFlat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));
const tpath = { x: 0, z: 0, yaw: 0 };

export function syncTownMove(T, sim, now) {
  // フォークリフト 2 台: 北の道の一周を 1 秒に 4 メートル (向きは進む方へ)。
  for (let i = 0; i < 2; i++) {
    loopAt(now * SPEED + i * (PER / 2), tpath);
    te.set(0, tpath.yaw, 0);
    tq.setFromEuler(te);
    tp.set(tpath.x, 0.05, tpath.z);
    ts.set(1, 1, 1);
    tm.compose(tp, tq, ts);
    T.forklifts.setMatrixAt(i, tm);
  }
  // コンテナ前のフォークリフト 1 台: 箱を持って x = -22 〜 22 を往復。
  shuttleAt(now * 3, tpath);
  te.set(0, tpath.yaw, 0);
  tq.setFromEuler(te);
  tp.set(tpath.x, 0.05, tpath.z);
  ts.set(1, 1, 1);
  tm.compose(tp, tq, ts);
  T.forklifts.setMatrixAt(2, tm);
  // 箱はフォークの先 (進む方の前 1.55 メートル)。
  T.boxMesh.position.set(
    tpath.x + Math.sin(tpath.yaw) * 1.55, 0.72, tpath.z + Math.cos(tpath.yaw) * 1.55
  );
  T.forklifts.instanceMatrix.needsUpdate = true;
  // 車 2 台: 同じ道を 1 秒 1 周分ずれて走る。
  for (let i = 0; i < 2; i++) {
    loopAt(now * SPEED + PER / 4 + i * (PER / 2), tpath);
    T.cars[i].position.set(tpath.x, 0.05, tpath.z);
    T.cars[i].rotation.y = tpath.yaw;
  }
  // 旗の布: 柱の側を固定して、先ほどほど波打たせる。
  const pos = T.flags.geometry.attributes.position;
  const base = T.flags.userData.base;
  for (let k = 0; k < pos.count; k++) {
    const bx = base[k];
    pos.array[k * 3 + 2] = Math.sin(bx * 3.5 - now * 6) * 0.16 * (bx / 2.2);
  }
  pos.needsUpdate = true;
  // 西の丸い木: 根もとを軸に少しゆれる。
  for (let i = 0; i < TREE_SPOTS.length; i++) {
    const sway = Math.sin(now * 1.4 + i * 1.3) * 0.05;
    te.set(sway, 0, sway * 0.7);
    tq.setFromEuler(te);
    tp.set(TREE_SPOTS[i][0], 0, TREE_SPOTS[i][1]);
    ts.set(1, 1, 1);
    tm.compose(tp, tq, ts);
    T.trees.setMatrixAt(i, tm);
  }
  T.trees.instanceMatrix.needsUpdate = true;
  // 雲の影: 右へゆっくり流れ、端まで行ったら左から出る。
  for (let i = 0; i < SHADOWS.length; i++) {
    const sh = SHADOWS[i];
    const x = -100 + ((sh.base + now * sh.speed) % 200 + 200) % 200;
    tp.set(x, 0.02, sh.z);
    ts.set(sh.size, sh.size, 1);
    tm.compose(tp, tqFlat, ts);
    T.shadows.setMatrixAt(i, tm);
  }
  T.shadows.instanceMatrix.needsUpdate = true;
}