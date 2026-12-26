// ねじの竜巻の粒と effect (090a): 足もとの土けむり・ねじの影・引きよせる敵の輪。
//   js/view/fusions/tatsumaki.js が build の時に作り、毎コマ updateTornadoFx が動かす。
// 土けむり: 足もとの小さな玉 14 個が、ぐるぐる回りながらゆらめく (InstancedMesh)。
// ねじの影: 床の濃い丸 (大きい丸 1 + 小さい丸 3。影の段 stain)。
// 輪: 引きよせられる敵 (大物でない) の足もとに、浮いて回る白い輪。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import * as THREE from 'three';
import { isBoss } from '../../sim/kinds/roles.js';
import { LAYERS, useLayer } from '../layers.js';
import { ensureScratch } from './tatsumakiact.js';

const DUST = 14;        // 土けむりの玉の数
const RING_MAX = 24;    // 同時に出す輪の数 (引きよせられる敵の最大数)
const SHADOWS = 3;      // 小さい影の数 (大きい影 1 個と合わせて)
const PULL_R = 4.2;     // 引きよせる輪の半径 (js/sim/fusions/tatsumaki.js と同じ)

const TAU = Math.PI * 2;
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();

// root の下に出す物を作る (root が隠れると全部隠れる)。
export function buildTornadoFx(root) {
  // 足もとの土けむり (うすい茶の小さな玉)。
  const dust = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.17, 6, 5),
    new THREE.MeshBasicMaterial({ color: 0xc8b28e, transparent: true, opacity: 0.5, depthWrite: false }),
    DUST);
  dust.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dust.frustumCulled = false;
  root.add(dust);

  // ねじの影: 床に伏せた濃い丸 (影の段 stain)。大きい丸 1 + 小さい丸 3。
  const shadowGeo = new THREE.CircleGeometry(1, 18);
  shadowGeo.rotateX(-Math.PI / 2);
  const shadowMat = new THREE.MeshBasicMaterial({
    color: 0x5a5148, transparent: true, opacity: 0.22, depthWrite: false });
  const shadow = new THREE.Mesh(shadowGeo, shadowMat);
  shadow.scale.set(1.5, 1, 1.5);
  shadow.position.y = LAYERS.stain.y;
  shadow.renderOrder = LAYERS.stain.order;
  root.add(shadow);
  const small = [];
  for (let k = 0; k < SHADOWS; k++) {
    const m = new THREE.Mesh(shadowGeo, shadowMat);
    m.scale.set(0.26, 1, 0.26);
    m.position.y = LAYERS.stain.y + 0.005;
    m.renderOrder = LAYERS.stain.order;
    root.add(m);
    small.push(m);
  }

  // 引きよせられる敵の足もとの白い輪 (横向きにつぶした torus。浮いて回る)。
  const ringGeo = new THREE.TorusGeometry(0.42, 0.05, 6, 18);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }),
    RING_MAX);
  rings.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  rings.count = 0;
  rings.frustumCulled = false;
  useLayer(rings, 'stain');
  root.add(rings);

  return { dust, shadow, small, rings };
}

// 1 コマの動き。V は build の返り物 (fx の物 included)。tw は竜巻 1 本。
export function updateTornadoFx(V, sim, tw, now) {
  const { dust, small, rings } = V;
  // 土けむり: 足もとの半径 1 のまわりを、ぐるぐる回りながらゆらめく。
  for (let i = 0; i < DUST; i++) {
    const a = (i / DUST) * TAU + now * 2;
    const r = 0.95 + 0.35 * Math.sin(now * 3 + i * 1.7);
    const y = 0.16 + 0.1 * Math.sin(now * 4 + i * 2.3);
    const k = 0.8 + 0.3 * Math.sin(now * 5 + i);
    _e.set(0, a, 0, 'XYZ');
    _q.setFromEuler(_e);
    _p.set(Math.cos(a) * r, y, Math.sin(a) * r);
    _s.set(k, k * 0.7, k);
    _m.compose(_p, _q, _s);
    dust.setMatrixAt(i, _m);
  }
  dust.instanceMatrix.needsUpdate = true;

  // ねじの影: 小さい影 3 個は、回るねじのした (V.sp に覚えてある場所) をなぞる。
  ensureScratch(V);
  const sp = V.sp;
  for (let k = 0; k < SHADOWS; k++) {
    const i = (k * 19) % 60;   // ねじのうち、離れた 3 本
    small[k].position.x = sp[i * 3];
    small[k].position.z = sp[i * 3 + 2];
  }

  // 引きよせられる敵 (大物でない) の足もとに、浮いて回る白い輪。
  const es = sim.enemies;
  const rx = V.root.position.x, rz = V.root.position.z;
  let n = 0;
  for (let i = 0; i < es.length && n < RING_MAX; i++) {
    const e = es[i];
    if (isBoss(e.kind)) continue;
    const dx = e.x - tw.x, dz = e.z - tw.z;
    if (dx * dx + dz * dz > PULL_R * PULL_R) continue;
    const y = 0.22 + 0.14 * Math.sin(now * 6 + i);        // 少し浮いて上下する
    _e.set(0, now * 5 + i, 0, 'XYZ');                     // 回る
    _q.setFromEuler(_e);
    _p.set(e.x - rx, y, e.z - rz);
    const k = 0.85 + 0.15 * Math.sin(now * 6 + i);
    _s.set(k, 1, k);
    _m.compose(_p, _q, _s);
    rings.setMatrixAt(n++, _m);
  }
  rings.count = n;
  rings.instanceMatrix.needsUpdate = true;
}