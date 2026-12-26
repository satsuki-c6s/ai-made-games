// 電気の柵の絵 (086a): 1 辺 13 メートルの正方形の柵 (js/sim/events/fence.js)。
// S.fence = { x, z, h, on, zaps } と S.event (phase 'warn' | 'on') の絵だけ。
// 計算 (js/sim/) は変えない。絵と音だけ。
//   柱 4 本 (しま: 黄 #ffd02e と 紫灰色 #4a4458・高さ 2.6) の上に、
//   光の当たる玉 (086b: 濃い水色 #2fb4e6 の体 + 左上の白いつや + 濃いふちの線・
//   半径 0.38・ふわっと大きさが変わる)。
//   warn: 柱が 1 本ずつ立ち上がる + 辺にうすい水色の点線。
//   on: 辺にはばのある電気の帯 (086b: 三角形の帯・1 辺 2 組。水色 #5fe0ff はば 0.16 と
//       その中の白い帯 はば 0.07。カメラの方 (上) 向きの水平の帯・高さ 0.5 と 1.6・
//       1 秒 12 回形が替わる・明るさは変えない)・
//       床に水色のうすい光の帯 (はば 0.8)・中の床をごくうすく明るく。
//   zaps の所に白い星形と黄色の火花 4 つ。
import * as THREE from 'three';
import { piece, join, toon, shell } from '../kit.js';
import { useLayer, LAYERS } from '../layers.js';

const C_YEL = 0xffd02e;    // しまの黄
const C_DARK = 0x4a4458;   // しまの紫灰色
const C_CYAN = 0x5fe0ff;   // 電気の水色
const C_WHITE = 0xffffff;
const C_ORB = 0x2fb4e6;    // 086b: 柱の上の玉の体 (濃い水色)
const C_ORB_DARK = 0x14607f; // 086b: 玉の濃いふち
const H = 6.5;             // 柱のまわり (F.h と同じ。計算は変えない)
const POST_H = 2.6;        // 柱の高さ
const PAIR_N = 2;          // 086b: 1 辺の帯の組の数 (水色 + 中の白)
const BAND_Y = [0.5, 1.6];    // 帯の組の高さ
const BAND_W = 0.16;       // 水色の帯のはば (メートル)
const BAND_W_IN = 0.07;    // 中の白い帯のはば
const PTS = 25;            // 1 本の帯の点の数
const ZAP_T = 0.2;         // zaps の t の最大 (js/sim/events/fence.js と同じ)
const ZAP_MAX = 20;        // zaps の最大個数 (同じ)
const DOTS_PER_EDGE = 20;  // warn の点線の点の数 (1 辺あたり)

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// 種つきの 0〜1 の乱数 (絵の形だけ。sim は触らない)。
function jit(a) {
  const s = Math.sin(a * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 星形の平たい geometry (白い zap の星)。
function starGeo() {
  const sh = new THREE.Shape();
  const N = 5, ro = 0.5, ri = 0.22;
  for (let i = 0; i < N * 2; i++) {
    const r = i % 2 === 0 ? ro : ri;
    const a = (i / (N * 2)) * Math.PI * 2 - Math.PI / 2;
    if (i === 0) sh.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  sh.closePath();
  const g = new THREE.ShapeGeometry(sh);
  g.rotateX(-Math.PI / 2);   // 床に flat
  return g;
}

// 086b: はばのある帯の geometry (三角形の strip)。PTS 点 × 両わき。
//   index は 1 回だけ作る (四角の strip)。位置は putRibbon が毎回書く。
function ribbonGeo() {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PTS * 2 * 3), 3));
  const idx = new Uint16Array((PTS - 1) * 6);
  for (let i = 0; i < PTS - 1; i++) {
    const a = i * 2;
    idx[i * 6] = a; idx[i * 6 + 1] = a + 1; idx[i * 6 + 2] = a + 2;
    idx[i * 6 + 3] = a + 1; idx[i * 6 + 4] = a + 3; idx[i * 6 + 5] = a + 2;
  }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  return geo;
}

// 4 本の辺 (root の中心からの相対)。edge: 0 北(z-) 1 南(z+) 2 西(x-) 3 東(x+)。
const EDGES = [
  { ax: 'x', fixed: -H }, { ax: 'x', fixed: H },
  { ax: 'z', fixed: -H }, { ax: 'z', fixed: H },
];

export function buildFence(scene) {
  const root = new THREE.Group();
  root.visible = false;   // S.fence が無い時は隠す (draw call を足さない)
  scene.add(root);

  // --- 柱 4 本 (しま + 上の光る玉。warn で 1 本ずつ立ち上がる) ---
  const pillars = [], orbs = [];
  const segGeo = new THREE.CylinderGeometry(0.16, 0.16, POST_H / 5, 10);
  const orbGeo = new THREE.SphereGeometry(0.38, 14, 10);
  // 086b: 玉は光の当たる材料 (濃い水色の体) + 濃いふちの線 (shell・ BackSide)。
  const orbMat = new THREE.MeshPhongMaterial({ color: C_ORB, shininess: 70, specular: 0x9adcf0 });
  const orbRimGeo = shell(orbGeo, 0.035);
  const orbRimMat = new THREE.MeshBasicMaterial({ color: C_ORB_DARK, side: THREE.BackSide });
  const hiGeo = new THREE.SphereGeometry(0.09, 8, 6);
  const hiMat = new THREE.MeshBasicMaterial({ color: C_WHITE });
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    g.position.set(i % 2 === 0 ? -H : H, 0, i < 2 ? -H : H);
    root.add(g);
    const pieces = [];
    for (let s = 0; s < 5; s++) {
      pieces.push(piece(segGeo, s % 2 === 0 ? C_YEL : C_DARK,
        { at: [0, POST_H / 10 + s * (POST_H / 5), 0], line: false }));
    }
    const post = new THREE.Mesh(join(pieces), toon());
    post.castShadow = true;
    g.add(post);
    const orb = new THREE.Group();
    orb.position.y = POST_H + 0.3;
    orb.add(new THREE.Mesh(orbGeo, orbMat));
    orb.add(new THREE.Mesh(orbRimGeo, orbRimMat));
    // つや: 左上の小さな白い丸 (カメラは +z から -z 方面を見る為、左上 = -x・-z)。
    const hi = new THREE.Mesh(hiGeo, hiMat);
    hi.position.set(-0.16, 0.24, -0.16);
    orb.add(hi);
    g.add(orb);
    pillars.push(g);
    orbs.push(orb);
  }

  // --- warn の点線: 辺の上のうすい水色の点 (InstancedMesh) ---
  const dotGeo = new THREE.CircleGeometry(0.075, 8);
  dotGeo.rotateX(-Math.PI / 2);
  const dotMat = new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.45,
  });
  const dots = new THREE.InstancedMesh(dotGeo, dotMat, DOTS_PER_EDGE * 4);
  dots.visible = false;
  {
    const m = new THREE.Matrix4();
    let n = 0;
    for (let e = 0; e < 4; e++) {
      for (let i = 0; i < DOTS_PER_EDGE; i++) {
        const t = -H + 0.325 + i * ((2 * H - 0.65) / (DOTS_PER_EDGE - 1));
        if (EDGES[e].ax === 'x') m.makeTranslation(t, LAYERS.ally.y, EDGES[e].fixed);
        else m.makeTranslation(EDGES[e].fixed, LAYERS.ally.y, t);
        dots.setMatrixAt(n++, m);
      }
    }
    dots.instanceMatrix.needsUpdate = true;
  }
  useLayer(dots, 'ally');
  root.add(dots);

  // --- on の電気の帯: 4 辺 × 2 組。はばのある帯 (三角形) と、その中の細い白い帯。
  //   カメラは上から見下ろす為、帯はカメラの方 (水平) に向ける。
  //   形は 1 秒 12 回替わる (明るさは変えない)。 ---
  const bandsGrp = new THREE.Group();
  bandsGrp.visible = false;
  root.add(bandsGrp);
  const bandMatC = new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
  });
  const bandMatW = new THREE.MeshBasicMaterial({
    color: C_WHITE, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false,
  });
  const bands = [];
  for (let e = 0; e < 4; e++) {
    for (let p = 0; p < PAIR_N; p++) {
      const cyan = new THREE.Mesh(ribbonGeo(), bandMatC);
      const white = new THREE.Mesh(ribbonGeo(), bandMatW);
      cyan.frustumCulled = false;
      white.frustumCulled = false;
      bandsGrp.add(cyan, white);
      bands.push({ cyan, white, e, p });
    }
  }

  // --- 床の光 (on の間だけ見える) ---
  const floorGrp = new THREE.Group();
  floorGrp.visible = false;
  root.add(floorGrp);
  // 辺の光の帯 (はば 0.8・水色・うすい)
  const stripMat = new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const stripGeoX = new THREE.PlaneGeometry(2 * H + 0.8, 0.8);
  stripGeoX.rotateX(-Math.PI / 2);
  const stripGeoZ = new THREE.PlaneGeometry(0.8, 2 * H + 0.8);
  stripGeoZ.rotateX(-Math.PI / 2);
  for (let e = 0; e < 4; e++) {
    const s = new THREE.Mesh(e < 2 ? stripGeoX : stripGeoZ, stripMat);
    if (e < 2) s.position.set(0, LAYERS.ally.y + 0.005, EDGES[e].fixed);
    else s.position.set(EDGES[e].fixed, LAYERS.ally.y + 0.005, 0);
    useLayer(s, 'ally');
    floorGrp.add(s);
  }
  // 中の床をごくうすく明るく («ここが安全» と分かる)
  const innerMat = new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.07,
    blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const innerGeo = new THREE.PlaneGeometry(2 * H, 2 * H);
  innerGeo.rotateX(-Math.PI / 2);
  const inner = new THREE.Mesh(innerGeo, innerMat);
  inner.position.y = LAYERS.ally.y;
  useLayer(inner, 'ally');
  floorGrp.add(inner);

  // --- zaps の星と火花 (world 座標。root の外に置く) ---
  const zapRoot = new THREE.Group();
  zapRoot.visible = false;
  scene.add(zapRoot);
  const starMat = new THREE.MeshBasicMaterial({
    color: C_WHITE, transparent: true, opacity: 0.95, depthWrite: false,
  });
  const stars = new THREE.InstancedMesh(starGeo(), starMat, ZAP_MAX);
  stars.count = 0;
  useLayer(stars, 'ring');
  zapRoot.add(stars);
  const sparkMat = new THREE.MeshBasicMaterial({ color: C_YEL });
  const sparks = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.09, 6, 5), sparkMat, ZAP_MAX * 4);
  sparks.count = 0;
  zapRoot.add(sparks);

  return { root, pillars, orbs, dots, bandsGrp, bands, floorGrp, zapRoot, stars, sparks, lastStep: -1 };
}

// 1 秒 12 回、帯の形を つぎつぎ変える (明るさは変えない)。
function updateBands(R, step) {
  for (const bd of R.bands) {
    const seed = bd.e * 1000 + bd.p * 100 + step * 7;
    putRibbon(bd.cyan, bd.e, BAND_Y[bd.p], BAND_W / 2, seed, 0);
    putRibbon(bd.white, bd.e, BAND_Y[bd.p], BAND_W_IN / 2, seed, 0.004);
  }
}

// 帯の中心線と両わきを geometry に書く (白い帯は水色より 0.004 上)。
// 中心は前のと同じ ぎざぎざ (y の jitter・辺に垂直の j)。わきは水平に広げる。
function putRibbon(mesh, e, baseY, hw, seed, dy) {
  const pos = mesh.geometry.attributes.position;
  const fixed = EDGES[e].fixed;
  for (let i = 0; i < PTS; i++) {
    const t = -H + (i / (PTS - 1)) * 2 * H;
    const y = Math.max(0.15, baseY + (jit(seed + i * 3) - 0.5) * 0.5) + dy;
    const j = (jit(seed + i * 3 + 1) - 0.5) * 0.16;
    if (EDGES[e].ax === 'x') {
      pos.setXYZ(i * 2, t, y, fixed + j - hw);
      pos.setXYZ(i * 2 + 1, t, y, fixed + j + hw);
    } else {
      pos.setXYZ(i * 2, fixed + j - hw, y, t);
      pos.setXYZ(i * 2 + 1, fixed + j + hw, y, t);
    }
  }
  pos.needsUpdate = true;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();

export function syncFence(R, sim, now) {
  const F = sim.fence;
  R.root.visible = F != null;
  R.zapRoot.visible = F != null;
  if (F == null) return;
  R.root.position.set(F.x, 0, F.z);

  const ev = sim.event;
  const warn = ev != null && ev.phase === 'warn';
  // 柱: warn の間は 1 本ずつ立ち上がる (0.4 秒おき・0.35 秒で立つ)。
  for (let i = 0; i < 4; i++) {
    const rise = warn ? clamp01((ev.t - i * 0.4) / 0.35) : 1;
    R.pillars[i].position.y = -(1 - rise) * (POST_H + 0.8);
    const s = 1 + 0.12 * Math.sin(now * 5 + i * 1.7);   // 玉はふわっと
    R.orbs[i].scale.setScalar(s);
  }
  R.dots.visible = warn;

  // 電気の帯と床の光: on の間だけ。帯の形は 1 秒 12 回変える。
  const on = F.on === true;
  R.bandsGrp.visible = on;
  R.floorGrp.visible = on;
  if (on) {
    const step = Math.floor(now * 12);
    if (step !== R.lastStep) { R.lastStep = step; updateBands(R, step); }
  }

  // zaps: 白い星形と、黄色の火花 4 つ (t が減るにつれて小さくなる)。
  const zaps = F.zaps;
  let n = 0, sn = 0;
  for (let i = 0; i < zaps.length && n < ZAP_MAX; i++) {
    const zp = zaps[i];
    const k = clamp01(zp.t / ZAP_T);
    const x = zp.x - F.x, z = zp.z - F.z;
    _q.setFromAxisAngle(_p.set(0, 1, 0), now * 3 + i);
    _s.setScalar(0.4 + 0.9 * k);
    _p.set(x, LAYERS.ring.y, z);
    _m.compose(_p, _q, _s);
    R.stars.setMatrixAt(n, _m);
    n++;
    for (let j = 0; j < 4; j++) {
      const a = (j / 4) * Math.PI * 2 + i;
      const r = 0.25 + (1 - k) * 0.55;
      _s.setScalar(0.5 + 0.7 * k);
      _p.set(x + Math.cos(a) * r, 0.14 + 0.2 * k, z + Math.sin(a) * r);
      _m.compose(_p, _q, _s);
      R.sparks.setMatrixAt(sn++, _m);
    }
  }
  R.stars.count = n;
  R.stars.instanceMatrix.needsUpdate = true;
  R.sparks.count = n * 4;
  R.sparks.instanceMatrix.needsUpdate = true;
}