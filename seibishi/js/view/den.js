// 電撃の絵 (ART「白いしんに濃い青 (#1346b8) の太いふちの、ぎざぎざの線」)。
// A06 3 周目で tools.js から分けた (400 行の決まり)。作り込みは den.js に集めた。
// 毎コマ新しい物を作らない (全部 buildDen で事前確保)。sim には触れない (描画だけ)。
// 段が上がるほど ぎざぎざが広くて太くなる・わきどりが多く・はじけと輪のはじけが大きい。
// A06 5 周目: ふちの下のうすい青の光のすそを足し、太さと振幅とわきどりを一段強くした。
// A06 6 周目: 当たった瞬間の闪(線が太く・すそが濃い・0.12 秒としぼむ)と、
//endpoint の星が広がる間に回る様にした。
import * as THREE from 'three';
import { mergeGeoms } from './geom.js';

const MAX_DEN = 128;       // ぎざぎざ+わきどりの後の小割り(13 体連鎖×(5+4)=117 のため)
const MAX_NODES = 16;      // endpoint はじけ(13 体 + 主人公の所)

// 種つきの小さい乱数(ぎざぎざ用。同じ種なら同じ形で、毎コマ同じ絵)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

export function buildDen(scene) {
  // 線: 白い芯 + 濃い青の太いふち(少し下)。薄い箱を InstancedMesh で引く。
  const denCore = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.04, 1),
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    MAX_DEN
  );
  const denRim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 1),
    new THREE.MeshBasicMaterial({ color: 0x1346b8 }),
    MAX_DEN
  );
  // A06 5 周目: ふちの下のうすい青の光のすそ(段ごとに濃い。線のはっきり所を
  // 明るい床の上ではっきりさせる。+1 draw call)。
  const denGlow = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.02, 1),
    new THREE.MeshBasicMaterial({ color: 0x1346b8, transparent: true, opacity: 0.2 }),
    MAX_DEN
  );
  // endpoint のはじけ: 8 本の星(octahedron を 45 度回した物と combine)。
  // ふちを芯より大きくして上から見た時もふちが読める(A06 2 周目)。
  const nodeGeo = mergeGeoms([
    { g: new THREE.OctahedronGeometry(1), m: null },
    { g: new THREE.OctahedronGeometry(1), m: new THREE.Matrix4().makeRotationY(Math.PI / 4) },
  ]);
  const denNode = new THREE.InstancedMesh(
    nodeGeo, new THREE.MeshBasicMaterial({ color: 0xffffff }), MAX_NODES
  );
  const denNodeRim = new THREE.InstancedMesh(
    nodeGeo, new THREE.MeshBasicMaterial({ color: 0x1346b8 }), MAX_NODES
  );
  // A06 3 周目: endpoint の輪のはじけ(濃い青の輪が広がってしぼむ。0.12 秒)。
  const ringGeo = new THREE.RingGeometry(0.72, 1, 24);
  ringGeo.rotateX(-Math.PI / 2);
  const denRing = new THREE.InstancedMesh(
    ringGeo,
    new THREE.MeshBasicMaterial({ color: 0x1346b8, transparent: true, opacity: 0.55 }),
    MAX_NODES
  );
  for (const im of [denCore, denRim, denGlow, denNode, denNodeRim, denRing]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.frustumCulled = false;
    scene.add(im);
  }
  return {
    denCore, denRim, denGlow, denNode, denNodeRim, denRing,
    denN: 0, nodeN: 0, denW: 0.3, denCW: 0.13, denFlash: 1,
    // 使い回しの作業用(毎コマ新品を作らない)。
    m: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

// 電撃の 1 小割り(ふちと本体の両方に入れる)。wf は幅の倍率(わきどりは細く)。
function putDen(t, x0, z0, x1, z1, wf) {
  const i = t.denN;
  if (i >= MAX_DEN) return;
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return;
  const rot = Math.atan2(-dz, dx);   // +x を (dx, dz) の向きへ
  t.eul.set(0, rot, 0);
  t.q.setFromEuler(t.eul);
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  // 光のすそ(太い・いちばん下・うすい青)。A06 6 周目: denFlash(闪)で太くなる。
  t.pos.set(mx, 0.45, mz);
  t.scl.set(len, 1, (t.denW + 0.24) * (wf || 1) * t.denFlash);
  t.m.compose(t.pos, t.q, t.scl);
  t.denGlow.setMatrixAt(i, t.m);
  // ふち(太い・少し下)
  t.pos.set(mx, 0.5, mz);
  t.scl.set(len, 1, t.denW * (wf || 1) * t.denFlash);
  t.m.compose(t.pos, t.q, t.scl);
  t.denRim.setMatrixAt(i, t.m);
  // 本体(細い・上)
  t.pos.y = 0.55;
  t.scl.set(len, 1, t.denCW * (wf || 1) * t.denFlash);
  t.m.compose(t.pos, t.q, t.scl);
  t.denCore.setMatrixAt(i, t.m);
  t.denN++;
}

// endpoint のはじけ 1 個(白い星と濃い青のふち)+ 広がる濃い青の輪。
function putNode(t, x, z, s, p) {
  const i = t.nodeN;
  if (i >= MAX_NODES) return;
  t.eul.set(0, (x * 7 + z * 3) % Math.PI + p * 1.4, 0);   // A06 6 周目: 星は広がる間に回る
  t.q.setFromEuler(t.eul);
  t.pos.set(x, 0.5, z);
  t.scl.set(s * 2.0, s * 1.0, s * 2.0);
  t.m.compose(t.pos, t.q, t.scl);
  t.denNodeRim.setMatrixAt(i, t.m);
  t.pos.y = 0.56;
  t.scl.set(s * 1.45, s * 0.8, s * 1.45);
  t.m.compose(t.pos, t.q, t.scl);
  t.denNode.setMatrixAt(i, t.m);
  // 輪: 当たった所から広がる(p 0→1)。しぼみは最後の 15% で小さくなる。
  const grow = 0.6 + 2.4 * p;
  const shrink = p > 0.85 ? (1 - p) / 0.15 : 1;
  t.pos.set(x, 0.45, z);
  t.scl.set(s * grow * shrink, 1, s * grow * shrink);
  t.m.compose(t.pos, t.q, t.scl);
  t.denRing.setMatrixAt(i, t.m);
  t.nodeN++;
}

export function syncDen(t, sim) {
  const dlv = sim.tools.den;
  t.denN = 0;
  t.nodeN = 0;
  const fx = sim.denFx;
  if (fx && Array.isArray(fx.pts) && fx.pts.length >= 2) {
    // 段が上がるほど ぎざぎざが広くて太くなる(1 段 0.95 倍 → 5 段 1.31 倍)。
    t.denCW = 0.15 + 0.03 * dlv;   // A06 5 周目: 1 段 0.18 → 5 段 0.3
    t.denW = t.denCW + 0.19;
    t.denGlow.material.opacity = (0.16 + 0.05 * dlv) * (1 + 0.7 * Math.max(0, fx.t) / 0.12);   // 段ごとに濃い・A06 6 周目: 闪で濃い
    // A06 6 周目: 当たった瞬間の闪。t が大きい(当たる直後)ほど線が太い。0.12 秒で 1 へ戻る。
    t.denFlash = 1 + 0.55 * Math.max(0, fx.t) / 0.12;
    const fade = 0.5 + 0.5 * Math.max(0, fx.t) / 0.12;   // 消える前に少し小さくなる
    const p = 1 - Math.max(0, fx.t) / 0.12;              // 輪の広がり 0→1
    for (let i = 0; i + 1 < fx.pts.length; i++) {
      const p0 = fx.pts[i], p1 = fx.pts[i + 1];
      if (!p0 || !p1) continue;
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;   // 垂直方向
      const amp = Math.min(0.34, len * 0.16) * (0.95 + 0.14 * dlv);
      // 5 小割にわけて真ん中を横にずらす(種つきで同じ形)。
      let prevX = p0[0], prevZ = p0[1];
      let midX = 0, midZ = 0;
      for (let k = 1; k <= 5; k++) {
        const f = k / 5;
        const j = k === 5 ? 0 : (hash(fx.seed, i * 6 + k) - 0.5) * 2 * amp;
        const mx = p0[0] + dx * f + nx * j;
        const mz = p0[1] + dz * f + nz * j;
        putDen(t, prevX, prevZ, mx, mz);
        if (k === 3) { midX = mx; midZ = mz; }
        prevX = mx; prevZ = mz;
      }
      // わきどりの枝(段が上がるほど多い)。真ん中から斜めへ 2 小割り。
      if (hash(fx.seed, i * 13 + 5) < 0.45 + 0.1 * dlv) {
        const bl = len * 0.42;
        const ja = (hash(fx.seed, i * 17 + 9) - 0.5) * 1.2;
        let bx = nx * 0.85 + (dx / len) * ja, bz = nz * 0.85 + (dz / len) * ja;
        const fl = Math.hypot(bx, bz) || 1;
        bx /= fl; bz /= fl;
        const j2 = (hash(fx.seed, i * 19 + 3) - 0.5) * 0.5;
        const q1x = midX + bx * bl * 0.5 - bz * j2 * bl;
        const q1z = midZ + bz * bl * 0.5 + bx * j2 * bl;
        const q2x = midX + bx * bl, q2z = midZ + bz * bl;
        putDen(t, midX, midZ, q1x, q1z, 0.7);
        putDen(t, q1x, q1z, q2x, q2z, 0.5);
      }
    }
    // endpoint のはじけ(主人公の所と当たった敵全部)と広がる輪。
    const ns = (0.22 + 0.055 * dlv) * fade;
    // A14 5 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    for (let pi = 0; pi < fx.pts.length; pi++) {
      const pt = fx.pts[pi];
      if (!pt) continue;
      putNode(t, pt[0], pt[1], ns, p);
    }
  }
  t.denCore.count = t.denRim.count = t.denGlow.count = t.denN;
  t.denNode.count = t.denNodeRim.count = t.denRing.count = t.nodeN;
  t.denCore.instanceMatrix.needsUpdate = true;
  t.denRim.instanceMatrix.needsUpdate = true;
  t.denGlow.instanceMatrix.needsUpdate = true;
  t.denNode.instanceMatrix.needsUpdate = true;
  t.denNodeRim.instanceMatrix.needsUpdate = true;
  t.denRing.instanceMatrix.needsUpdate = true;
}
