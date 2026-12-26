// 予備電池の絵 (051e): S.effects に id が battery の物がある間だけ見える。
// 計算 (js/sim/) は変えない。毎コマ新しい物を作らない。
//   稲妻 4 本 (051j: 太くして見やすくした) … 主人公の背中の道具箱 (高さ 1.15) から外へ。
//     1 本 = 折れ線 5 点・長さ 1.8・太さ 0.16 の平たい帯 (外 #ffd02e・芯は白)。
//     うしろに、ひとまわり太い (太さ 0.26) 濃い色 #2a2230 の同じ形を重ねてふちにする。
//     0.12 秒ごとに点を左右へ 0.16 までずらす。4 本は 90 度ずつ・1 秒に 60 度回る。
//   足もとの輪 … 0.5 秒に 1 つ。半径 0.7 → 2.2 へ 0.5 秒で広がり、うすくなって消える。
//     太さ 0.14・#ffd02e・濃さ 0.8 → 0。外がわに #a86a00 の細い線 (太さ 0.04)。
//   工具のふち … 回るスパナ・飛ぶねじの所にレモン色の丸 (半径 0.16・足し算・濃さ 0.55)。
//     多くても 40 個。
//   始まり … 取ってから 0.25 秒、主人公のまわりに 8 本の短い線 (長さ 0.5) が外へ飛ぶ。
//   終わり … 残り 2 秒は稲妻と輪が 1 秒に 2 回、濃さ 1 ↔ 0.45 をゆっくり行き来する。
import * as THREE from 'three';
import { TOOLS } from '../../sim/tools/index.js';
import { LAYERS, useLayer } from '../layers.js';

const TAU = Math.PI * 2;
const C_BOLT = 0xffd02e;    // 稲妻と輪の黄色 (051j)
const C_RIM = 0x2a2230;     // 稲妻のうしろの濃いふち
const C_RING_LINE = 0xa86a00;   // 足もとの輪の外がわの細い線
const C_LEMON = 0xfff176;   // 工具のふちのレモン色
const BOLT_LEN = 1.8;       // 稲妻 1 本の長さ (051j)
const BOLT_HW = 0.08;       // 帯の半分の太さ (太さ 0.16)
const RIM_HW = 0.13;        // うしろのふちの半分の太さ (太さ 0.26)
const CORE_HW = 0.032;      // 白い芯の半分の太さ
const BOLT_Y = 1.15;        // 主人公の背中の道具箱の高さ (051j)
const N_BOLT = 4;           // 稲妻の本数 (051j)
const SPIN = Math.PI / 3;   // 1 秒 60 度
const SHAP_T = 0.12;        // 稲妻の形が変わる間隔
const JAG = 0.16;           // 点を左右へずらす最大
const RING_R0 = 0.7, RING_R1 = 2.2, RING_T = 0.5;   // 足もとの輪
const MAX_GLOW = 40;        // 工具のふちの光の上限
const GLOW_R = 0.16;
const BURST_N = 8, BURST_T = 0.25, BURST_LEN = 0.5;   // 始まりの線

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3(1, 1, 1);
const _off = new Float32Array(5);   // 稲妻の折れ線 5 点の左右のずれ

// 種つきの 1 回だけの乱数 (-1〜1)。同じ入力なら毎回同じ。
function jit(seed) {
  const s = Math.sin(seed * 12.9898) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

// 折れ線 5 点の平たい帯の geometry (XZ  plane・+x へ伸びる)。中身は writeBand が書く。
function bandGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(4 * 6 * 3), 3));
  return g;
}

// off (5 点の z ずれ)・半分の太さ hw から帯の頂点を書く。形が変わった時だけ呼ぶ。
function writeBand(g, off, hw) {
  const p = g.attributes.position.array;
  let o = 0;
  for (let k = 0; k < 4; k++) {
    const x0 = (k / 4) * BOLT_LEN, x1 = ((k + 1) / 4) * BOLT_LEN;
    const z0 = off[k], z1 = off[k + 1];
    // 四角形 A・B・C・D を三角形 2 つで (A=x0-・B=x1-・C=x1+・D=x0+)。
    const ax = x0, az = z0 - hw, bx = x1, bz = z1 - hw;
    const cx = x1, cz = z1 + hw, dx = x0, dz = z0 + hw;
    p[o++] = ax; p[o++] = 0; p[o++] = az;
    p[o++] = bx; p[o++] = 0; p[o++] = bz;
    p[o++] = cx; p[o++] = 0; p[o++] = cz;
    p[o++] = ax; p[o++] = 0; p[o++] = az;
    p[o++] = cx; p[o++] = 0; p[o++] = cz;
    p[o++] = dx; p[o++] = 0; p[o++] = dz;
  }
  g.attributes.position.needsUpdate = true;
}

export function buildBattery(scene) {
  const B = {};
  B.lastBucket = -1;

  // 稲妻 4 本。うしろの濃いふち・黄の帯・白い芯を 1 つの group に入れ、group を回す。
  //   geometry は 4 本で共用 (向きが 90 度ずつ違う為、形は同じでよい)。
  const geoY = bandGeo();
  const geoW = bandGeo();
  const geoR = bandGeo();
  writeBand(geoY, _off, BOLT_HW);
  writeBand(geoW, _off, CORE_HW);
  writeBand(geoR, _off, RIM_HW);
  B.geoY = geoY; B.geoW = geoW; B.geoR = geoR;
  B.matR = new THREE.MeshBasicMaterial({
    color: C_RIM, transparent: true, opacity: 1,
    side: THREE.DoubleSide, depthWrite: false,
  });
  B.matY = new THREE.MeshBasicMaterial({
    color: C_BOLT, transparent: true, opacity: 0.95,
    side: THREE.DoubleSide, depthWrite: false,
  });
  B.matW = new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 1,
    side: THREE.DoubleSide, depthWrite: false,
  });
  B.bolts = [];
  for (let i = 0; i < N_BOLT; i++) {
    const g = new THREE.Group();
    const mr = new THREE.Mesh(geoR, B.matR);
    mr.position.y = -0.006;  // うしろ (した) の濃いふち
    mr.renderOrder = 11;
    mr.frustumCulled = false;
    const my = new THREE.Mesh(geoY, B.matY);
    my.renderOrder = 12;
    my.frustumCulled = false;
    const mw = new THREE.Mesh(geoW, B.matW);
    mw.position.y = 0.005;   // 黄の帯より少し上 (重ならない様)
    mw.renderOrder = 13;
    mw.frustumCulled = false;
    g.add(mr); g.add(my); g.add(mw);
    g.visible = false;
    scene.add(g);
    B.bolts.push(g);
  }

  // 足もとの輪 (単位半径・太さ 0.14 の平たい輪。半径は scale で変える) と、
  // 外がわの #a86a00 の細い線 (太さ 0.04)。輪と同じ場所に同じ scale で置く。
  const ringGeo = new THREE.RingGeometry(1 - 0.07, 1 + 0.07, 40);
  ringGeo.rotateX(-Math.PI / 2);
  B.ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: C_BOLT, transparent: true, opacity: 0.8, depthWrite: false,
  }));
  B.ring.visible = false;
  B.ring.frustumCulled = false;
  useLayer(B.ring, 'ally');
  scene.add(B.ring);
  const ringLineGeo = new THREE.RingGeometry(1 + 0.07, 1 + 0.07 + 0.04, 40);
  ringLineGeo.rotateX(-Math.PI / 2);
  B.ringLine = new THREE.Mesh(ringLineGeo, new THREE.MeshBasicMaterial({
    color: C_RING_LINE, transparent: true, opacity: 0.8, depthWrite: false,
  }));
  B.ringLine.visible = false;
  B.ringLine.frustumCulled = false;
  useLayer(B.ringLine, 'ally');
  scene.add(B.ringLine);

  // 工具のふちの光 (スパナと飛ぶねじの所のレモン色の丸。足し算で光る)。
  const glowGeo = new THREE.CircleGeometry(GLOW_R, 12);
  glowGeo.rotateX(-Math.PI / 2);
  B.glow = new THREE.InstancedMesh(glowGeo, new THREE.MeshBasicMaterial({
    color: C_LEMON, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }), MAX_GLOW);
  B.glow.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.glow.count = 0;
  B.glow.frustumCulled = false;
  scene.add(B.glow);

  // 始まりの線 8 本 (長さ 0.5 の細い箱。外へ飛ぶ)。
  B.burst = new THREE.InstancedMesh(new THREE.BoxGeometry(BURST_LEN, 0.05, 0.05),
    new THREE.MeshBasicMaterial({ color: C_BOLT, transparent: true, opacity: 0.9, depthWrite: false }),
    BURST_N);
  B.burst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  B.burst.count = 0;
  B.burst.frustumCulled = false;
  scene.add(B.burst);

  return B;
}

// sim の state を描くだけ。計算はしない。
export function syncBattery(B, sim, now) {
  // S.effects から battery の物を探す (無ければ全部隠して終り)。
  let fx = null;
  const list = sim.effects;
  if (list != null) {
    for (let i = 0; i < list.length; i++) {
      if (list[i].id === 'battery') { fx = list[i]; break; }
    }
  }
  if (fx == null) {
    for (let i = 0; i < N_BOLT; i++) B.bolts[i].visible = false;
    B.ring.visible = false;
    B.ringLine.visible = false;
    B.glow.count = 0;
    B.burst.count = 0;
    return;
  }

  const px = sim.player.x, pz = sim.player.z;
  const dur = fx.dur > 0 ? fx.dur : 10;
  // 終わり (残り 2 秒): 稲妻と輪の濃さを 1 秒 2 回・1 ↔ 0.45 へゆっくり行かせる。
  const rem = dur - fx.t;
  const pulse = rem <= 2 ? 0.725 + 0.275 * Math.cos(fx.t * Math.PI * 4) : 1;

  // 稲妻の形: 0.12 秒ごとに点を左右へ 0.16 までずらす (端は動かない)。
  const bucket = Math.floor(now / SHAP_T);
  if (bucket !== B.lastBucket) {
    B.lastBucket = bucket;
    _off[0] = 0; _off[4] = 0;
    for (let i = 1; i < 4; i++) _off[i] = JAG * jit(bucket * 7.13 + i * 3.71);
    writeBand(B.geoY, _off, BOLT_HW);
    writeBand(B.geoW, _off, CORE_HW);
    writeBand(B.geoR, _off, RIM_HW);
  }
  B.matR.opacity = pulse;
  B.matY.opacity = 0.95 * pulse;
  B.matW.opacity = pulse;
  const spin = now * SPIN;
  for (let i = 0; i < N_BOLT; i++) {
    const g = B.bolts[i];
    g.visible = true;
    g.position.set(px, BOLT_Y, pz);
    g.rotation.y = (i * TAU) / N_BOLT + spin;
  }

  // 足もとの輪: 0.5 秒に 1 つ。半径 0.7 → 2.2 へ 0.5 秒で広がり、うすくなる。
  const age = fx.t - Math.floor(fx.t / RING_T) * RING_T;
  const rr = RING_R0 + (RING_R1 - RING_R0) * (age / RING_T);
  B.ring.visible = true;
  B.ring.position.set(px, LAYERS.ally.y + 0.003, pz);
  B.ring.scale.set(rr, 1, rr);
  B.ring.material.opacity = 0.8 * (1 - age / RING_T) * pulse;
  // 外がわの細い線 (輪と同じ動き。少し上へ置いて重ならない様に)。
  B.ringLine.visible = true;
  B.ringLine.position.set(px, LAYERS.ally.y + 0.004, pz);
  B.ringLine.scale.set(rr, 1, rr);
  B.ringLine.material.opacity = 0.8 * (1 - age / RING_T) * pulse;

  // 工具のふちの光: 回るスパナと飛ぶねじの所に 1 つずつ (多くても 40)。
  let ng = 0;
  _q.setFromEuler(_e.set(0, 0, 0));
  const slv = sim.tools != null ? sim.tools.spana : 0;
  if (slv > 0 && TOOLS.spana != null) {
    const n = TOOLS.spana.count[slv - 1];
    const ring = TOOLS.spana.ring[slv - 1];
    for (let i = 0; i < n && ng < MAX_GLOW; i++) {
      const a = (sim.spanaAngle || 0) + (i * TAU) / n;
      _p.set(px + Math.cos(a) * ring, 0.55, pz + Math.sin(a) * ring);
      _m.compose(_p, _q, _s);
      B.glow.setMatrixAt(ng++, _m);
    }
  }
  const shots = sim.shots;
  if (shots != null) {
    for (let i = 0; i < shots.length && ng < MAX_GLOW; i++) {
      _p.set(shots[i].x, 0.9, shots[i].z);
      _m.compose(_p, _q, _s);
      B.glow.setMatrixAt(ng++, _m);
    }
  }
  B.glow.count = ng;
  B.glow.instanceMatrix.needsUpdate = true;

  // 始まり: 取ってから 0.25 秒、8 本の短い線が外へ飛ぶ。
  if (fx.t < BURST_T) {
    const prog = fx.t / BURST_T;
    const dist = 0.5 + prog * 1.1;
    B.burst.material.opacity = 0.9 * (1 - prog);
    for (let i = 0; i < BURST_N; i++) {
      const a = (i * TAU) / BURST_N;
      _e.set(0, -a, 0);
      _q.setFromEuler(_e);
      _p.set(px + Math.cos(a) * dist, BOLT_Y, pz + Math.sin(a) * dist);
      _m.compose(_p, _q, _s);
      B.burst.setMatrixAt(i, _m);
    }
    B.burst.count = BURST_N;
  } else {
    B.burst.count = 0;
  }
  B.burst.instanceMatrix.needsUpdate = true;
}
