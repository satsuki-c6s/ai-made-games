// アイテムの箱 (037): S.crates (036) の絵だけ。遊びの計算 (js/sim) は変えない。
// 木の箱 0.95 角 (角丸 0.10)・落下傘 (赤白のしま)・着地マーク・光の輪・取りの効力。
// 041c: FALL_H を 7 から 3.6 に (前は高すぎた)。傘の半径は 0.75 倍・てっぺんは 6
//   メートルより高くしない。降りている間: 高さ fall × 3.6・傘は 0.35 秒で 0 → 1 倍に
//   開き左右に 0.3 ゆれる・主人公の手前 (z > 主人公 + 4) では濃さ 55% にうすく・
//   だんだん小さくなる緑の丸い印。降りる時間は計算のまま (js/sim は変えない)。
// 降りた後: 傘は 0.3 秒でしぼむ・箱は 0.10 浮き沈み + 1.6 秒に 1 回 ぽんとはねる・
//   緑と白の光の輪 (残り 5 秒から 1 秒に 2 回 うすくなる)。
// 取った時: 板 8 枚とはじけ + 緑と白の星 (0.9 秒)。
// 051c: 箱の上に、中身の形を 3D でうかべる (js/view/items/icons.js)。面の青い水玉は消した。
// 画面の外と 取りの字 は js/view/cratesui.js (DOM)。ここは 3D の絵だけ。
// kit.js の piece・join・toon・Batch と canvas 模様。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, lineParts, toon, Batch } from './kit.js';
import { itemParts, ICON_IDS } from './items/icons.js';
import { buildPickFx, syncPickFx } from './cratesfx.js';
import { LAYERS, useLayer } from './layers.js';
import { buildCratesUi, syncCratesUi } from './cratesui.js';

const MAXC = 6;           // 同時に描く箱の上限
const FALL_H = 3.6;       // 降りている間の高さ = fall × 3.6 (041c: 前は 7 で高すぎた)
const LIFE_T = 25;        // sim と同じ (残り 5 秒からうすく戻る)
const CHUTE_T = 0.3;      // 降りた後の落下傘のしぼむ秒
// 取りの効力 (板と星) は js/view/cratesfx.js (051c で分けた)。

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const C_WHITE = new THREE.Color(0xffffff);
const UP = new THREE.Vector3(0, 1, 0);

// 箱の parts (local: 中心が原点・0.95 角)。面の絵は上の面に。
function crateParts() {
  const parts = [piece(new RoundedBoxGeometry(0.95, 0.95, 0.95, 2, 0.10), 0xffb84d)];
  // わくの板 (上 4 + 下 4)。
  for (let k = 0; k < 2; k++) {
    const y = k === 0 ? 0.44 : -0.44;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 0.44 : -0.44;
      parts.push(piece(new THREE.BoxGeometry(0.97, 0.11, 0.11), 0xd9780a, { at: [0, y, s] }));
      parts.push(piece(new THREE.BoxGeometry(0.11, 0.11, 0.97), 0xd9780a, { at: [s, y, 0] }));
    }
  }
  // 4 つの角の金具 (縦の角ばり)。
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 === 0 ? 0.43 : -0.43;
    const sz = i < 2 ? 0.43 : -0.43;
    parts.push(piece(new THREE.BoxGeometry(0.14, 0.99, 0.14), 0xfff3d6, { at: [sx, 0, sz] }));
  }
  // 上面上: 白い丸だけ (051c: 青い水玉をやめた。中身の絵は上に 3D で浮べる)。
  parts.push(piece(new THREE.CylinderGeometry(0.30, 0.30, 0.035, 20), 0xffffff,
    { at: [0, 0.472, 0], line: false }));
  return parts;
}

// 落下傘のしまの模様 (赤と白の縦じま。球の u 回りに巻く)。
function stripeTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 16;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? '#e8402a' : '#ffffff';
    g.fillRect(i * 16, 0, 16, 16);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 着地マーク (うすい緑 #27c46b 濃さ 35%・白いふち・濃い緑の細い線)。
function markTex() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(255, 255, 255, 0.9)';
  g.beginPath(); g.arc(64, 64, 62, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#1a9e54';
  g.beginPath(); g.arc(64, 64, 57, 0, Math.PI * 2); g.fill();
  g.clearRect(0, 0, 128, 128);
  g.save();
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.clip();
  g.clearRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(39, 196, 107, 0.35)';
  g.beginPath(); g.arc(64, 64, 55, 0, Math.PI * 2); g.fill();
  g.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 落下傘のひも 4 本 (箱の下の角から、かさのふちへ。1 つの geometry にまとめる)。
function cordGeo() {
  const parts = [];
  for (let i = 0; i < 4; i++) {
    const sx = i % 2 === 0 ? 0.475 : -0.475;
    const sz = i < 2 ? 0.475 : -0.475;
    const ex = sx > 0 ? 0.503 : -0.503;
    const ez = sz > 0 ? 0.503 : -0.503;
    const sy = 0.05, ey = 0.42;
    const dx = ex - sx, dy = ey - sy, dz = ez - sz;
    const len = Math.sqrt(dx * dx + dy * dy + dz * dz);
    const g = new THREE.CylinderGeometry(0.016, 0.016, len, 4);
    _p.set(dx / len, dy / len, dz / len);
    _q.setFromUnitVectors(UP, _p);
    _p.set((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2);
    _s.set(1, 1, 1);
    _m.compose(_p, _q, _s);
    g.applyMatrix4(_m);
    parts.push(piece(g, 0x6b4f33));
  }
  return join(parts);
}

export function buildCrates(scene, root) {
  const C = { prevN: 0, prevIds: new Array(MAXC).fill(-1), prevX: new Array(MAXC).fill(0),
    prevZ: new Array(MAXC).fill(0), takeT: null, lastNow: -1, dt: 0,
    pick: { t: -1, x: 0, z: 0, seed: 0 }, ui: null, marks: null };

  // 箱の束 (体 + ふちの線)。
  const parts = crateParts();
  C.batch = new Batch(scene, join(parts), { max: MAXC, line: 0.055, lineGeo: lineParts(parts) });

  // 中身の絵 (051c): id ごとに 1 束 (多くても 6 個)。箱のまん中の上 1.05 メートルに
  //   浮いて、1 秒に 1 回 0.07 ゆれる・1 秒に 100 度ずつ回る (動きは syncCrates)。
  C.icons = {};
  for (let i = 0; i < ICON_IDS.length; i++) {
    const ip = itemParts(ICON_IDS[i]);
    C.icons[ICON_IDS[i]] = new Batch(scene, join(ip), { max: MAXC, line: 0.02, lineGeo: lineParts(ip) });
  }

  // 落下傘 2 組 (ひも + 半球の帽子)。041c: 半径は今の 0.75 倍 (0.95 → 0.7125)・
  //   かさは高さ 0.45 (てっぺんが 6 メートルを超えない)。うすくする的是 1 傘ごと
  //   (material を複製して、それぞれ変える)。
  const canopyGeo = new THREE.SphereGeometry(0.7125, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const canopyMat = new THREE.MeshLambertMaterial({ map: stripeTex(), side: THREE.DoubleSide, transparent: true });
  const cords = cordGeo();
  C.chutes = [];
  for (let i = 0; i < 2; i++) {
    const g = new THREE.Group();
    const mat = canopyMat.clone();
    const cap = new THREE.Mesh(canopyGeo, mat);
    cap.position.y = 0.45;
    g.add(cap);
    // 051a: ひもの材料は傘ごとに clone (toon() は全部の物の共用。後から変えない)。
    const cordMat = toon().clone();
    cordMat.transparent = true;
    g.add(new THREE.Mesh(cords, cordMat));
    g.visible = false;
    scene.add(g);
    C.chutes.push({ g, id: -1, shrink: -1, grow: -1, x: 0, y: 0, z: 0, mat, cordMat });
  }

  // 着地マーク (床の ally 段)。
  const mgeo = new THREE.PlaneGeometry(1, 1);
  mgeo.rotateX(-Math.PI / 2);
  C.markIM = new THREE.InstancedMesh(mgeo,
    new THREE.MeshBasicMaterial({ map: markTex(), transparent: true, depthWrite: false }), MAXC);
  C.markIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  C.markIM.count = 0;
  C.markIM.frustumCulled = false;
  useLayer(C.markIM, 'ally');
  scene.add(C.markIM);

  // 降りた後の光の輪 (足し算の合成。ring 段)。
  const rgeo = new THREE.RingGeometry(0.62, 1.0, 28);
  rgeo.rotateX(-Math.PI / 2);
  C.glowIM = new THREE.InstancedMesh(rgeo,
    new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), MAXC);
  C.glowIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  C.glowIM.count = 0;
  C.glowIM.frustumCulled = false;
  useLayer(C.glowIM, 'ring');
  scene.add(C.glowIM);
  _c.setRGB(1, 1, 1);
  for (let i = 0; i < MAXC; i++) C.glowIM.setColorAt(i, _c);

  // 取りの効力: 飛ぶ板 8 枚 + 星 (緑と白) は js/view/cratesfx.js が作る。
  buildPickFx(scene, C);

  // DOM (取りの字と画面の外の印) は js/view/cratesui.js が作る。
  const dom = buildCratesUi(root);
  C.ui = dom == null ? null : dom.ui;
  C.marks = dom == null ? null : dom.marks;
  return C;
}

// sim の state を描くだけ。計算はしない。toScreen は view.js の床→画面の道具。
export function syncCrates(C, sim, now, toScreen) {
  const cs = sim.crates;
  if (C.lastNow < 0) C.lastNow = now;
  C.dt = Math.min(0.1, Math.max(0, now - C.lastNow));
  C.lastNow = now;

  // 取りの字が新しくなった刻み (t が上がり直す) を見る。
  const it = sim.itemTake;
  let fresh = false;
  if (it != null) {
    if (C.takeT == null || it.t > C.takeT) fresh = true;
    C.takeT = it.t;
  } else {
    C.takeT = null;
  }
  // 前フレームにいて、今は無い箱 = 取られた (または消えた)。fresh の時だけ効力を出す。
  if (fresh && C.prevN > 0 && cs != null) {
    for (let i = 0; i < C.prevN; i++) {
      let gone = true;
      for (let j = 0; j < cs.length; j++) if (cs[j].id === C.prevIds[i]) { gone = false; break; }
      if (gone) {
        C.pick.t = 0;
        C.pick.x = C.prevX[i];
        C.pick.z = C.prevZ[i];
        C.pick.seed = (C.prevIds[i] % 8) * 0.4;
        break;
      }
    }
  }

  // 箱の本体・着地マーク・光の輪・中身の絵。
  const B = C.batch;
  B.begin();
  for (let i = 0; i < ICON_IDS.length; i++) C.icons[ICON_IDS[i]].begin();
  let nMark = 0, nGlow = 0;
  const n = cs == null ? 0 : Math.min(cs.length, MAXC);
  for (let i = 0; i < n; i++) {
    const c = cs[i];
    const falling = c.fall > 0;
    let y;
    if (falling) {
      y = c.fall * FALL_H + 0.475;
    } else {
      // 上下に 0.10 浮き沈み + 1.6 秒に 1 回 ぽんとはねる。
      const bob = Math.sin(now * 2.2 + c.id * 1.3) * 0.10;
      const ph = (c.t % 1.6) / 1.6;
      const hop = ph < 0.22 ? Math.sin((ph / 0.22) * Math.PI) * 0.26 : 0;
      y = 0.475 + bob + hop;
    }
    B.put(c.x, y, c.z, 0, 0, 0, 1, 1, 1, 0, 1);

    // 中身の絵 (051c): 箱のまん中の上 1.05 メートル。上下に 0.07 (1 秒に 1 回)・
    //   大きさ 1.35 倍・1 秒に 100 度ずつ回る。落ちてくる間も一緒に動く。
    //   箱が無くなれば一緒に消える (ここを通らなくなる為)。
    const ib = C.icons[c.item] || C.icons.pump;
    ib.put(c.x, y + 1.05 + Math.sin(now * 6.2832 + c.id * 1.3) * 0.07, c.z,
      now * 1.7453, 0, 0, 1.35, 1.35, 1.35, 0, 1);

    if (falling) {
      // 床に、だんだん小さくなるうすい緑の丸い印 (半径 0.9 から)。
      const r = 0.9 * (0.4 + 0.6 * c.fall / 1.2);
      _e.set(0, 0, 0);
      _q.setFromEuler(_e);
      _p.set(c.x, LAYERS.ally.y, c.z);
      _s.set(r * 2.3, 1, r * 2.3);
      _m.compose(_p, _q, _s);
      C.markIM.setMatrixAt(nMark++, _m);
    } else {
      // 緑と白のやわらかい光の輪。残り 5 秒から 1 秒に 2 回 うすくなったり戻ったり。
      let pulse;
      if (c.t > LIFE_T - 5) pulse = 0.5 + 0.5 * Math.sin(c.t * Math.PI * 4);
      else pulse = 0.72 + 0.28 * Math.sin(now * 2.0 + c.id);
      const rs = 0.95 + 0.12 * pulse;
      _q.setFromEuler(_e.set(0, 0, 0));
      _p.set(c.x, LAYERS.ring.y, c.z);
      _s.set(rs, 1, rs);
      _m.compose(_p, _q, _s);
      C.glowIM.setMatrixAt(nGlow, _m);
      _c.setHex(0x27c46b).lerp(C_WHITE, pulse * 0.7).multiplyScalar(0.35 + 0.4 * pulse);
      C.glowIM.setColorAt(nGlow, _c);
      nGlow++;
    }

    // 落下傘の束割り当て (降りている間だけ)。041c: 出た時は grow = 0 (0.35 秒で開く)。
    if (falling) {
      for (let k = 0; k < C.chutes.length; k++) {
        const sl = C.chutes[k];
        if (sl.id === -1) {
          sl.id = c.id;
          sl.shrink = -1;
          sl.grow = 0;
          sl.g.visible = true;
          sl.g.scale.set(0, 0, 0);
          break;
        }
        if (sl.id === c.id) { sl.g.visible = true; break; }
      }
    }
  }
  C.markIM.count = nMark;
  C.glowIM.count = nGlow;
  C.markIM.instanceMatrix.needsUpdate = true;
  C.glowIM.instanceMatrix.needsUpdate = true;
  if (C.glowIM.instanceColor != null) C.glowIM.instanceColor.needsUpdate = true;
  B.end();
  for (let i = 0; i < ICON_IDS.length; i++) C.icons[ICON_IDS[i]].end();

  // 落下傘の動き (041c: 開く・左右に 0.3 ゆれる・手前ではうすく。降りたら 0.3 秒でしぼむ)。
  for (let k = 0; k < C.chutes.length; k++) {
    const sl = C.chutes[k];
    if (sl.id === -1) continue;
    let live = false;
    for (let i = 0; i < n; i++) {
      if (cs[i].id === sl.id && cs[i].fall > 0) {
        live = true;
        sl.x = cs[i].x; sl.y = cs[i].fall * FALL_H + 0.475; sl.z = cs[i].z;
        break;
      }
    }
    if (live) {
      // 041c: 出る時は 0 から 1 倍へ 0.35 秒で大きくなる (ぽんとはねて開く)。
      if (sl.grow >= 0) {
        sl.grow += C.dt;
        const u = Math.min(1, sl.grow / 0.35);
        const kg = 1 - (1 - u) * (1 - u) * (1 - u);
        sl.g.scale.set(kg, kg, kg);
        if (u >= 1) sl.grow = -1;
      }
      // 041c: 左右に 0.3 ゆれながら下りる。
      sl.g.position.set(sl.x + Math.sin(now * 2.8 + sl.id * 1.7) * 0.3, sl.y, sl.z);
      sl.g.rotation.x = Math.sin(now * 2.2 + sl.id) * 0.06;
      // 041c: 主人公の手前 (z が主人公 + 4 より大きい) の時はうすくする (濃さ 55%)。
      const op = sl.z > sim.player.z + 4 ? 0.55 : 1;
      sl.mat.opacity = op;
      sl.cordMat.opacity = op;
    } else {
      // 降りた (または消えた): しぼんでから消える。
      sl.shrink += C.dt;
      const k2 = 1 - sl.shrink / CHUTE_T;
      if (k2 <= 0) {
        sl.g.visible = false;
        sl.id = -1;
        sl.shrink = -1;
      } else {
        sl.g.scale.set(k2, k2, k2);
        sl.g.rotation.z *= 0.9;
      }
    }
  }

  // 前フレームの箱を覚えておく (次の刻みの「取られた」検出用)。
  C.prevN = n;
  for (let i = 0; i < n; i++) {
    C.prevIds[i] = cs[i].id;
    C.prevX[i] = cs[i].x;
    C.prevZ[i] = cs[i].z;
  }

  syncPickFx(C);
  syncCratesUi(C, sim, it, toScreen);
}

// 取りの字と 画面の外の印 は js/view/cratesui.js の syncCratesUi が描く。
// 取りの効力 (板と星) は js/view/cratesfx.js の syncPickFx が描く。
