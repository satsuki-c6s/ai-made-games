// 発電所の屋上の外 (068 → 068a): 雲より高い、さわやかな朝の景色。
// 手すりの外・下 30 メートルに:
//   ・もこもこの白い雲の海 (丸い球 12 × 8 を重ねた雲 40・#ffffff と #eef8fe・
//      emissive を付けて影の所が灰色にならない・InstancedMesh・ゆっくり流れる)
//   ・雲の間から見る小さな町 (白い壁 #fff8ea + 色の屋根 60・赤/橙/青・
//      緑の山 3 つと新しい緑の丘 4 つの上に集める)
//   ・赤と白のしまの煙突 2 本と、ゆっくり回る風車 3 つ (白・羽根 3 枚・高さ 14)
//   ・気球 2 つ (橙と水色) が、ゆっくり上下する
// 動かない物 (山・煙突・風車の柱) は 1 つの geometry (頂点色)。
// 毎コマ新しい物を作らない (sync は行列の書き換えだけ)。
import * as THREE from 'three';
import { piece, join, toon } from '../kit.js';

const Y0 = -30;                // 雲の海の高さ (床から下 30 メートル)
const CLOUD_N = 40;            // 雲のかたまりの数
const PUFFS = 5;               // 1 個のかたまりの球の数
const TOWN_N = 60;             // 小さな町の箱の数
const TURBINE_H = 14;          // 風車の柱の高さ
const ROOF_COLORS = [0xff6a55, 0xffa040, 0x4a9be8];   // 町の屋根 (赤・橙・青)
// 緑の山 3 つと、新しい緑の丘 4 つ (半径 12〜18)。町の箱はこの上に集める。
const HILLS = [
  [-95, -70, 26], [35, -115, 30], [115, 25, 22],          // 山 3 つ
  [-45, -108, 16], [92, -82, 14], [-122, 48, 15], [58, 72, 18],  // 丘 4 つ
];

function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

// 雲の海: 丸い球 (12 × 8 に分ける。角が見えにくい) を重ねたかたまり 40 (球 200)。
// 白いもこもこの雲 (#ffffff と #eef8fe)。emissive を付けて影の所が灰色にならない。
// InstancedMesh 1 つ・ゆっくり +x へ流れる。
function buildCloudSea(group) {
  const rnd = lcg(777);
  const im = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 8),
    new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0xbfdcee, emissiveIntensity: 0.35 }),
    CLOUD_N * PUFFS
  );
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  const base = [];   // かたまりごとの { x, y, z, dx, dy, dz, sx, sy, sz }
  for (let i = 0; i < CLOUD_N; i++) {
    const a = rnd() * Math.PI * 2;
    const r = 45 + rnd() * 105;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    const cy = Y0 - 2 + rnd() * 4;
    for (let k = 0; k < PUFFS; k++) {
      const sc = 4.5 + rnd() * 5;
      base.push({
        x: cx + (rnd() - 0.5) * 14,
        y: cy + (rnd() - 0.5) * 2.5,
        z: cz + (rnd() - 0.5) * 10,
        sx: sc, sy: sc * 0.45, sz: sc * 0.8,
      });
      col.set(rnd() < 0.5 ? 0xffffff : 0xeef8fe);
      im.setColorAt(i * PUFFS + k, col);
      p.set(base[base.length - 1].x, base[base.length - 1].y, base[base.length - 1].z);
      s.set(sc, sc * 0.45, sc * 0.8);
      im.setMatrixAt(i * PUFFS + k, m.compose(p, q.identity(), s));
    }
  }
  group.add(im);
  return { im, base };
}

// 小さな町: 雲の間から見る、白い壁 (#fff8ea) + 色の屋根 (赤・橙・青) の低い箱 60。
// 緑の山 3 つと新しい緑の丘 4 つの上に集める (丘のまん中から 9 メートルまで)。
// 壁と屋根はそれぞれの InstancedMesh 1 つ (動かない)。
function buildTown(group) {
  const rnd = lcg(31337);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const walls = new THREE.InstancedMesh(box,
    new THREE.MeshLambertMaterial({ color: 0xfff8ea }), TOWN_N);
  const roofs = new THREE.InstancedMesh(box,
    new THREE.MeshLambertMaterial({ color: 0xffffff }), TOWN_N);
  walls.frustumCulled = roofs.frustumCulled = false;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const p = new THREE.Vector3();
  const s = new THREE.Vector3();
  const col = new THREE.Color();
  for (let i = 0; i < TOWN_N; i++) {
    // 山か丘の上 (まん中から 9 メートルまで)。表面の高さに合わせて置く。
    const [hx, hz, r] = HILLS[i % HILLS.length];
    const a = rnd() * Math.PI * 2;
    const d = 1.5 + rnd() * 7.0;
    const x = hx + Math.cos(a) * d, z = hz + Math.sin(a) * d;
    const yc = Y0 - r * 0.62;                 // buildStatic の山と同じ置き方
    const surf = yc + 0.75 * r * Math.sqrt(Math.max(0, 1 - (d * d) / (r * r)));
    const w = 1.4 + rnd() * 1.6, h = 1.6 + rnd() * 3.4, dp = 1.4 + rnd() * 1.6;
    e.set(0, rnd() * Math.PI, 0);
    q.setFromEuler(e);
    const sink = 0.4;                          // 山に少し沈める
    p.set(x, surf + h / 2 - sink, z);
    s.set(w, h, dp);
    walls.setMatrixAt(i, m.compose(p, q, s));
    // 上に色の屋根 (低い箱。はみ出す)。
    const rh = 0.5 + rnd() * 0.3;
    p.set(x, surf + h - sink + rh / 2, z);
    s.set(w + 0.24, rh, dp + 0.24);
    roofs.setMatrixAt(i, m.compose(p, q, s));
    col.set(ROOF_COLORS[i % ROOF_COLORS.length]);
    roofs.setColorAt(i, col);
  }
  group.add(walls, roofs);
  return { walls, roofs };
}

// 動かない物: 緑の山 3 つと新しい緑の丘 4 つの頭 + 赤と白のしまの煙突 2 本
// + 風車の柱 3 本。
// 1 つの geometry (頂点色・draw call 1)。
function buildStatic(group) {
  const sph = new THREE.SphereGeometry(1, 12, 8);
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 10);
  const cone = new THREE.CylinderGeometry(0.55, 1, 1, 10);   // 風車の柱 (したwide)
  const pieces = [];
  // 緑の山と丘 (つぶぶした大きな球。雲より頭を出す)。
  for (const [x, z, r] of HILLS) {
    pieces.push(piece(sph, 0x5fb04a, { at: [x, Y0 - r * 0.62, z], scale: [r, r * 0.75, r] }));
  }
  // 煙突 2 本 (白 + 赤い帯 2 本)。
  const CHIMS = [[-60, -95], [78, -58]];
  for (const [x, z] of CHIMS) {
    pieces.push(piece(cyl, 0xf4efe2, { at: [x, Y0 + 10, z], scale: [1.6, 20, 1.6] }));
    for (const fy of [0.55, 0.8]) {
      pieces.push(piece(cyl, 0xe8604c, { at: [x, Y0 + 20 * fy, z], scale: [1.75, 1.6, 1.75] }));
    }
  }
  // 風車の柱 3 本 (白。高さは TURBINE_H。羽根は clouds.js の sync が回す)。
  const TURBINES = [[-30, -120], [55, -95], [120, -15]];
  for (const [x, z] of TURBINES) {
    pieces.push(piece(cone, 0xffffff, { at: [x, Y0 + TURBINE_H / 2, z], scale: [1.1, TURBINE_H, 1.1] }));
  }
  const mesh = new THREE.Mesh(join(pieces), toon());
  mesh.frustumCulled = false;
  group.add(mesh);
  return { mesh, TURBINES };
}

// 風車の羽根: 白・羽根 3 枚を 1 つの geometry にまとめて InstancedMesh で 3 台。
function buildBlades(group, turbines) {
  const box = new THREE.BoxGeometry(1, 1, 1);
  const pieces = [];
  for (let k = 0; k < 3; k++) {
    const a = (k * Math.PI * 2) / 3;
    pieces.push(piece(box, 0xffffff, {
      rot: [0, 0, a],
      at: [Math.cos(a + Math.PI / 2) * 3.4, Math.sin(a + Math.PI / 2) * 3.4, 0],
      scale: [0.5, 6.2, 0.14],
    }));
  }
  const im = new THREE.InstancedMesh(join(pieces), toon(), turbines.length);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  group.add(im);
  return im;
}

// 気球 2 つ (橙と水色。玉 + 小さなごもり)。ゆっくり上下する。
function buildBalloons(group) {
  const sph = new THREE.SphereGeometry(1, 12, 8);
  const box = new THREE.BoxGeometry(1, 1, 1);
  const out = [];
  const SPOTS = [
    { color: 0xff9f3a, x: -48, y: -13, z: -55 },
    { color: 0x45b8e0, x: 62, y: -17, z: -72 },
  ];
  for (const sp of SPOTS) {
    const mesh = new THREE.Mesh(join([
      piece(sph, sp.color, { at: [0, 0, 0], scale: [3, 3.6, 3] }),
      piece(box, 0x8a5a3b, { at: [0, -4.6, 0], scale: [0.9, 0.8, 0.9] }),
    ]), toon());
    mesh.position.set(sp.x, sp.y, sp.z);
    group.add(mesh);
    out.push({ mesh, y0: sp.y, phase: sp.x * 0.11 });
  }
  return out;
}

export function buildClouds(group) {
  const sea = buildCloudSea(group);
  const town = buildTown(group);
  const stat = buildStatic(group);
  const blades = buildBlades(group, stat.TURBINES);
  const balloons = buildBalloons(group);
  return { sea, town, stat, blades, balloons };
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const WRAP = 170;              // 雲の流れる範囲 (この外に出たら反対側へ)

// 雲は +x へゆっくり流れる (1 秒 1.2 メートル)。風車はゆっくり回る。気球は上下する。
export function syncClouds(T, sim, now) {
  // 雲の海。
  const sea = T.sea;
  for (let i = 0; i < sea.base.length; i++) {
    const b = sea.base[i];
    let x = b.x + now * 1.2;
    x = ((x + WRAP) % (WRAP * 2) + WRAP * 2) % (WRAP * 2) - WRAP;
    _p.set(x, b.y, b.z);
    _s.set(b.sx, b.sy, b.sz);
    sea.im.setMatrixAt(i, _m.compose(_p, _q.identity(), _s));
  }
  sea.im.instanceMatrix.needsUpdate = true;

  // 風車の羽根 (1 秒 0.4 回転。向きは場の方角)。
  for (let i = 0; i < T.stat.TURBINES.length; i++) {
    const [x, z] = T.stat.TURBINES[i];
    const yaw = Math.atan2(-x, -z);          // 場のまん中方面き
    const spin = now * 0.4 * Math.PI * 2 + i * 1.3;
    _e.set(0, yaw, 0);
    _q.setFromEuler(_e);
    _e.set(0, 0, spin);
    _q2.setFromEuler(_e);
    _q.multiply(_q2);                        // R = Ryaw × Rzspin
    _p.set(x, Y0 + TURBINE_H, z);
    _s.set(1, 1, 1);
    T.blades.setMatrixAt(i, _m.compose(_p, _q, _s));
  }
  T.blades.instanceMatrix.needsUpdate = true;

  // 気球 (ゆっくり上下。1 回 17 秒・幅 1.4 メートル)。
  for (const b of T.balloons) {
    b.mesh.position.y = b.y0 + Math.sin(now * 0.37 + b.phase) * 1.4;
  }
}
