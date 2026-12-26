// 港の動く物 (033・033a・033b): 貨物船・小さな漁船 2 そう・浮き 6 個・かもめ 9 羽・
// 奥のクレーン (z = -36) のつり下げたコンテナ・灯台の光。
// 033b: 船の上に積むコンテナを、左の壁のコンテナと同じ材質 (toon・頂点色) と形にした。
//   前の素の BoxGeometry は color 属性が無く (頂点色 0 のまま) 真っ黒に見えた。
//   色は 5 色 (#ff7a3c・#ffb21a・#2f7fe0・#35b48a・#fff3d6) を順に入れ、
//   横に板のすじ (灰色のみぞ) を付けた。
// 033b の直し: 400 行の上限を超えたので、貨物船の所を portship.js に分けた
//   (buildShip・emissiveToon は portship.js。船の上下とかたむきはここに残す)。
// buildPortMove(group) は build のとき 1 回だけ動く。
// syncPortMove(T, sim, now) だけが毎コマ (場所だけを変える。毎コマ新しい物を作らない)。
// draw call: 船 (体 + 上 + 積コンテナ) 3 + 漁船 2 + 大漁旗 1 + 浮き 1 + 波の輪 1
//   + かもめ 3 + かもめの影 1 + つり下げコンテナ 1 + 光 1 = 14。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';
import { buildShip, emissiveToon } from './portship.js';

const box = new THREE.BoxGeometry(1, 1, 1);
const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
const sph = new THREE.SphereGeometry(1, 10, 8);
const cone = new THREE.ConeGeometry(1, 1, 8);

const RED = 0xe8604c, BLUE = 0x4a8fd8, TEAL = 0x2fa58f, DARK = 0x4a3f4a;
const BOAT_ROLL = Math.PI * 3 / 180; // 033a: 漁船のかたむき (3 度)。

// --- 小さな漁船 (033a) --- 上から見て前がとがる (はば 2.0・長さ 5.2・前の 1.6 がとがる)
// を高さ 0.9 で押し出す。横腹は白 #fff6e4 に青 #2f7fe0 の帯。roof は屋根の色。
function boatGeo(roof) {
  const p = [];
  const s = new THREE.Shape();
  s.moveTo(-1, -2.6); s.lineTo(-1, 1.0);
  s.lineTo(0, 2.6);            // とがった前
  s.lineTo(1, 1.0); s.lineTo(1, -2.6);
  s.closePath();
  const hull = new THREE.ExtrudeGeometry(s, { depth: 0.9, bevelEnabled: false });
  hull.rotateX(-Math.PI / 2);
  hull.translate(0, -2.1, 0);  // 船体 y -2.1〜-1.2 (水面 -1.7)
  p.push(piece(hull, 0xfff6e4));
  const band = new THREE.ExtrudeGeometry(s, { depth: 0.22, bevelEnabled: false });
  band.scale(1.05, 1.05, 1);   // 体より少し大きい (面が重ならない)
  band.rotateX(-Math.PI / 2);
  band.translate(0, -1.45, 0);
  p.push(piece(band, 0x2f7fe0));
  // 小さな部屋 (はば 1.3 × 長さ 1.5・高さ 1.1) と屋根と窓 (水色)。
  p.push(piece(box, 0xfff6e4, { at: [0, -0.65, 1.0], scale: [1.3, 1.1, 1.5] }));
  p.push(piece(box, roof, { at: [0, -0.04, 1.0], scale: [1.5, 0.12, 1.7] }));
  p.push(piece(box, 0x9fe0f5, { at: [-0.68, -0.5, 1.0], scale: [0.08, 0.4, 0.6] }));
  p.push(piece(box, 0x9fe0f5, { at: [0.68, -0.5, 1.0], scale: [0.08, 0.4, 0.6] }));
  p.push(piece(box, 0x9fe0f5, { at: [0, -0.5, 0.24], scale: [0.7, 0.4, 0.08] }));
  // 丸めた網 (黄 #ffd02e の輪 2 つ)。
  for (const nx of [-0.45, 0.45]) {
    const t = new THREE.TorusGeometry(0.32, 0.09, 8, 14);
    t.rotateX(Math.PI / 2);
    t.translate(nx, -1.11, -0.9);
    p.push(piece(t, 0xffd02e));
  }
  // 大漁旗の柱。
  p.push(piece(cyl, 0x8a6a4a, { at: [0, 0.5, 2.2], scale: [0.07, 3.4, 0.07] }));
  return join(p);
}

// 浮き (033a: 赤 #ff5a4a と白の 2 色のしま。emissive は頂点色の 0.25 倍)。
function buoyGeo() {
  const g = new THREE.SphereGeometry(0.45, 12, 8).toNonIndexed();
  const p = g.attributes.position, col = new Float32Array(p.count * 3);
  const red = new THREE.Color(0xff5a4a), white = new THREE.Color(0xfff6e4);
  for (let i = 0; i < p.count; i += 3) {
    const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const c = y >= 0.225 ? red : y >= 0 ? white : y >= -0.225 ? red : white;
    for (let k = 0; k < 3; k++) { col[(i + k) * 3] = c.r; col[(i + k) * 3 + 1] = c.g; col[(i + k) * 3 + 2] = c.b; }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

// 大漁旗 (canvas。赤地 + 白い「大漁」)。
function flagTexture() {
  const c = document.createElement('canvas');
  c.width = 96; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#d9503f';
  g.fillRect(0, 0, 96, 64);
  g.strokeStyle = '#fff6e6';
  g.lineWidth = 4;
  g.strokeRect(3, 3, 90, 58);
  g.fillStyle = '#fff6e6';
  g.font = 'bold 26px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('大漁', 48, 34);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- かもめ (白い体・灰色のつばさの先・だいだいのくちばし) ---
function gullBodyGeo() {
  const p = [];
  p.push(piece(sph, 0xffffff, { scale: [0.34, 0.3, 0.62] }));
  p.push(piece(cone, 0xff9f2e, { at: [0, 0.02, 0.72], rot: [Math.PI / 2, 0, 0], scale: [0.09, 0.28, 0.09] }));
  p.push(piece(box, 0xb9c0c9, { at: [0, 0.02, -0.66], scale: [0.3, 0.05, 0.34] }));
  return join(p);
}

// つばさ (sign = 1 で右 (+x)、-1 で左)。灰色の先つき。
function wingGeo(sign) {
  const p = [];
  p.push(piece(box, 0xffffff, { at: [sign * 0.55, 0, 0], scale: [1.1, 0.05, 0.42] }));
  p.push(piece(box, 0x8f97a3, { at: [sign * 1.35, 0, -0.02], scale: [0.55, 0.05, 0.34] }));
  return join(p);
}

// 岸の上のうすい影の丸 (canvas)。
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

// 飛ぶ円 (033a: 海の上の大きな円・ゆっくり。高さは 6 メートル以上で、
// 遊ぶ場所のまん中 (x -10〜16) の上は通らない。海の上と岸のふちの上だけ)。
const GCX = 40, GCZ = -2, GR = 14;
const GW = [], GP = [], GH = [];
for (let i = 0; i < 9; i++) {
  GW.push(0.10 + (i % 3) * 0.025);
  GP.push(i * 2.399);
  GH.push(6.5 + (i % 4));
}
// 止まる杭 (岸のふちの杭の上。7 と 8 番が止まる)。
const PX = [0, 0, 0, 0, 0, 0, 0, 21.7, 21.7];
const PZ = [0, 0, 0, 0, 0, 0, 0, -18, 12];
// 浮き 6 個の場所 (海の上)。
const BUOYS = [[25, 4], [27, -26], [33, 12], [38, -4], [36, 26], [43, 16]];

export function buildPortMove(group) {
  // 貨物船 (x = 32・z = -14)。体 + 上の建物 + 積んだコンテナ 24 個は portship.js。
  const { ship, shipCont } = buildShip(group);

  // 小さな漁船 2 そう ((27, 18) と (29.5, 26)) と大漁旗 2 枚。屋根は緑と赤 (033a)。
  const boats = [];
  const b1 = new THREE.Mesh(boatGeo(TEAL), toon());
  b1.position.set(27, 0, 18);
  const b2 = new THREE.Mesh(boatGeo(RED), toon());
  b2.position.set(29.5, 0, 26);
  group.add(b1); group.add(b2);
  boats.push(b1, b2);
  const flagGeo = new THREE.PlaneGeometry(1.1, 0.75);
  flagGeo.translate(0.55, 0, 0);
  const flags = new THREE.InstancedMesh(flagGeo,
    new THREE.MeshBasicMaterial({ map: flagTexture(), side: THREE.DoubleSide }), 2);
  flags.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  flags.frustumCulled = false;
  const flagLocal = [
    new THREE.Matrix4().makeTranslation(0, 1.7, 2.2),
    new THREE.Matrix4().makeTranslation(0, 1.7, 2.2),
  ];
  group.add(flags);

  // 浮き 6 個 (033a: 赤と白の 2 色のしま。emissive は頂点色の 0.25 倍)。
  const buoys = new THREE.InstancedMesh(buoyGeo(), emissiveToon(), 6);
  buoys.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  buoys.frustumCulled = false;
  group.add(buoys);
  // 漁船のまわりの波の輪 (033a: はば 0.25。3 秒でゆっくり広がって消える)。
  const wakeGeo = new THREE.RingGeometry(1.5, 1.75, 28); wakeGeo.rotateX(-Math.PI / 2);
  const wake = new THREE.InstancedMesh(wakeGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0.45, depthWrite: false,
    side: THREE.DoubleSide, fog: false }), 2);
  wake.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wake.frustumCulled = false; group.add(wake);

  // かもめ 9 羽 (体 + 右翼 + 左翼 + 影の丸)。
  const gulls = new THREE.InstancedMesh(gullBodyGeo(), toon(), 9);
  const wingR = new THREE.InstancedMesh(wingGeo(1), toon(), 9);
  const wingL = new THREE.InstancedMesh(wingGeo(-1), toon(), 9);
  const shadows = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: shadowTexture(), color: 0x4a4453, transparent: true, opacity: 0.12,
      depthWrite: false, fog: false,
    }), 9);
  gulls.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingR.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  wingL.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shadows.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  gulls.frustumCulled = false;
  wingR.frustumCulled = false;
  wingL.frustumCulled = false;
  shadows.frustumCulled = false;
  group.add(gulls); group.add(wingR); group.add(wingL); group.add(shadows);
  // 止まる時刻 (-1 = 止まり。8 秒飛んだら戻る)。
  const perchT = new Float32Array(9).fill(-1);

  // 奥のクレーンのつり下げたコンテナ (梁に沿って行き来。14 秒)。
  const hang = new THREE.Mesh(join([
    piece(box, BLUE, { scale: [6, 2.5, 2.4] }),
    piece(box, DARK, { at: [-2.2, 1.9, 0], scale: [0.07, 1.4, 0.07] }),
    piece(box, DARK, { at: [2.2, 1.9, 0], scale: [0.07, 1.4, 0.07] }),
  ]), toon());
  hang.position.set(21, 12.4, -36);
  group.add(hang);

  // 灯台の光 (うすい黄色の帯。濃さ 10%。ゆっくり回る)。
  const beamGeo = new THREE.PlaneGeometry(16, 2.4);
  beamGeo.translate(8, 0, 0);
  const beam = new THREE.Mesh(beamGeo, new THREE.MeshBasicMaterial({
    color: 0xfff0a8, transparent: true, opacity: 0.1,
    side: THREE.DoubleSide, depthWrite: false, fog: false,
  }));
  beam.position.set(30, 12.05, -40);
  group.add(beam);

  return { ship, shipCont, boats, flags, flagLocal, buoys, wake, gulls, wingR, wingL, shadows, perchT, hang, beam };
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0));

export function syncPortMove(T, sim, now) {
  // 貨物船: ゆっくり上下 (0.25) と左右のかたむき (0.03 ラジアン・6 秒)。
  const sw = now * Math.PI * 2 / 6;
  T.ship.position.y = Math.sin(sw) * 0.25;
  T.ship.rotation.z = Math.sin(sw + 1.2) * 0.03;
  // 漁船 2 そう: 上下 0.08・左右 3 度・3 秒 (033a)。大漁旗と波の輪も同じループで更新。
  const wt = (now % 3) / 3;
  T.wake.material.opacity = 0.45 * (1 - wt);
  const wsc = 1 + wt * 0.9;
  for (let i = 0; i < 2; i++) {
    const b = T.boats[i];
    const bw = now * Math.PI * 2 / 3 + i * 2.1;
    b.position.y = Math.sin(bw) * 0.08;
    b.rotation.z = Math.sin(bw + 1.3) * BOAT_ROLL;
    b.updateMatrix();
    _m.multiplyMatrices(b.matrix, T.flagLocal[i]);
    T.flags.setMatrixAt(i, _m);
    _p.set(b.position.x, -1.6, b.position.z);
    _q.identity();
    _s.set(wsc, 1, wsc);
    _m.compose(_p, _q, _s);
    T.wake.setMatrixAt(i, _m);
  }
  T.flags.instanceMatrix.needsUpdate = true;
  T.wake.instanceMatrix.needsUpdate = true;
  // 浮き 6 個: 海の上でぷかぷか。
  for (let i = 0; i < 6; i++) {
    _p.set(BUOYS[i][0], -1.5 + Math.sin(now * 1.3 + i * 1.7) * 0.12, BUOYS[i][1]);
    _q.identity();
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    T.buoys.setMatrixAt(i, _m);
  }
  T.buoys.instanceMatrix.needsUpdate = true;
  // 止まるかもめ 2 羽: 主人公が 4 メートルより近づくと飛び立つ (8 秒で戻る)。
  for (let i = 0; i < 2; i++) {
    const idx = 7 + i;
    const t = T.perchT[idx];
    if (t < 0) {
      if (Math.hypot(sim.player.x - PX[idx], sim.player.z - PZ[idx]) < 4) T.perchT[idx] = now;
    } else if (now - t > 8) {
      T.perchT[idx] = -1;
    }
  }
  // かもめ 9 羽: 大きな円をゆっくり飛び、時々つばさを止めて滑る。
  for (let i = 0; i < 9; i++) {
    const perched = i >= 7 && T.perchT[i] < 0;
    let x, y, z, yaw, flap;
    if (perched) {
      x = PX[i]; y = 0.98; z = PZ[i];
      yaw = Math.PI / 2;
      flap = 0.12;
    } else {
      const a = now * GW[i] + GP[i];
      x = GCX + GR * Math.cos(a);
      z = GCZ + GR * Math.sin(a);
      y = GH[i] + Math.sin(now * 0.7 + i) * 0.35;
      yaw = -a;
      const glide = Math.sin(now * 0.19 + i * 2.1) > 0.55;
      flap = glide ? 0 : Math.sin(now * 5.5 + i * 1.9) * 0.6;
    }
    _p.set(x, y, z);
    _s.set(1, 1, 1);
    _e.set(0, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p, _q, _s);
    T.gulls.setMatrixAt(i, _m);
    _e.set(0, yaw, flap, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p, _q, _s);
    T.wingR.setMatrixAt(i, _m);
    _e.set(0, yaw, -flap, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(_p, _q, _s);
    T.wingL.setMatrixAt(i, _m);
    // 水面の上のうすい影の丸 (033a: かもめは海の上を飛ぶ。止まっている時は隠す)。
    if (perched) _s.set(0, 0, 0); else _s.set(1.4, 1.4, 1);
    _p.set(x, -1.63, z);
    _m.compose(_p, _flat, _s);
    T.shadows.setMatrixAt(i, _m);
  }
  T.gulls.instanceMatrix.needsUpdate = true;
  T.wingR.instanceMatrix.needsUpdate = true;
  T.wingL.instanceMatrix.needsUpdate = true;
  T.shadows.instanceMatrix.needsUpdate = true;
  // 奥のクレーンのつり下げたコンテナ: 梁に沿ってゆっくり行き来 (14 秒)。
  T.hang.position.x = 21 + Math.sin(now * Math.PI * 2 / 14) * 10;
  // 灯台の光: ゆっくり回る (点滅ではない)。
  T.beam.rotation.y = now * 0.5;
}