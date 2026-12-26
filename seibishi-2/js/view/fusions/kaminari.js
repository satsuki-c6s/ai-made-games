// 雷スパナの絵 (090b): 合体工具「雷スパナ」(js/sim/fusions/kaminari.js) の絵。
//   1) スパナの色: 銀 → 明るい黄 #ffe14a (にぎる所の青はそのまま)。js/view.js が
//      スパナの束 (toolFx.spana.batch) を V.spana へ渡す。合体がある間だけ塗り替え、
//      無くなると元の銀へ戻す (geometry の頂点色を書き換えるだけ)。
//   2) 水色の光: スパナの回る輪の軌道上に、うすい水色の輪 + 各スパナの下の光の丸。
//   3) S.arcs2 の間に、ぎざぎざの電気 (水色 #5fe0ff のふち + 白い芯・はば 0.12)。
//      0.15 秒で消える (sim の t がそのまま)。当たった所 (x2, z2) に小さな星。
// 遊びの計算 (js/sim/) は変えない。絵だけ。毎コマ新しい物を作らない。
import * as THREE from 'three';
import { TOOLS } from '../../sim/tools/index.js';
import { LAYERS, useLayer } from '../layers.js';

const TAU = Math.PI * 2;
const MAX_ARCS = 40;        // js/sim/fusions/kaminari.js の T.maxArcs と同じ
const SEG = 5;              // 1 本の線を 5 小割り (ぎざぎざ)
const MAX_SEG = MAX_ARCS * SEG;
const MAX_SPANA = 6;        // tools.js の MAX_SPANA と同じ
const ARC_T = 0.15;         // 線の寿命 (秒)
const C_CYAN = 0x5fe0ff;    // 電気のふち (水色)
const C_WHITE = 0xffffff;   // 電気の芯
const C_YELLOW = 0xffe14a;  // スパナの新しい色 (明るい黄)

// 種つきの小さい乱数 (den.js と同じ流儀。同じ種なら同じ形で、毎コマ同じ絵)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// まん中をあけた 6 本の光の線 (当たった所の小さな星。x-z 平面に伏せる)。
function starGeo(r0, r1, w) {
  const pos = [];
  const hw = w / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa * hw, nz = ca * hw;
    pos.push(ca * r0 + nx, 0, sa * r0 + nz, ca * r1 + nx, 0, sa * r1 + nz,
      ca * r1 - nx, 0, sa * r1 - nz);
    pos.push(ca * r0 + nx, 0, sa * r0 + nz, ca * r1 - nx, 0, sa * r1 - nz,
      ca * r0 - nx, 0, sa * r0 - nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function buildKaminari(scene) {
  // ぎざぎざの電気: 水色のふち (はば 0.12) + 白い芯 (はば 0.055)。薄い箱の束。
  const arcRim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 1),
    new THREE.MeshBasicMaterial({ color: C_CYAN }), MAX_SEG);
  const arcCore = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 1),
    new THREE.MeshBasicMaterial({ color: C_WHITE }), MAX_SEG);
  // 当たった所の小さな星 (水色・6 本の光の線)。
  const stars = new THREE.InstancedMesh(
    starGeo(0.05, 0.26, 0.06),
    new THREE.MeshBasicMaterial({ color: C_CYAN, side: THREE.DoubleSide }), MAX_ARCS);
  // 水色の光: 回る軌道上のうすい輪 + 各スパナ的下の光の丸 (ally 段)。
  const ringGeo = new THREE.RingGeometry(0.82, 1.18, 48);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.18, depthWrite: false,
  }));
  ring.visible = false;
  ring.frustumCulled = false;
  useLayer(ring, 'ally');
  scene.add(ring);
  const discGeo = new THREE.CircleGeometry(0.4, 14);
  discGeo.rotateX(-Math.PI / 2);
  const discs = new THREE.InstancedMesh(discGeo, new THREE.MeshBasicMaterial({
    color: C_CYAN, transparent: true, opacity: 0.15, depthWrite: false,
  }), MAX_SPANA);
  discs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  discs.count = 0;
  discs.frustumCulled = false;
  useLayer(discs, 'ally');
  scene.add(discs);
  const ims = [arcRim, arcCore, stars];
  for (let i = 0; i < ims.length; i++) {
    ims[i].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ims[i].count = 0;
    ims[i].frustumCulled = false;
    scene.add(ims[i]);
  }
  return {
    arcRim, arcCore, stars, ring, discs,
    spana: null,          // js/view.js が スパナの束 (toolFx.spana.batch) を入れる
    painted: false,       // 頂点色を黄に塗り替えたか (元の色は paintedCol に取ってある)
    paintedCol: null,
    segN: 0, starN: 0,
    // 使い回しの作業用 (毎コマ新品を作らない)。
    m: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

// 頂点色を黄 (#ffe14a) へ塗り替える (銀の頂点だけ。にぎる所の青はそのまま)。
// orig が null の時、元の銀を paintedCol へ取ってから黄にする。
function paintSpana(V, on) {
  const batch = V.spana;
  if (batch == null) return;
  const attr = batch.body.geometry.attributes.color;
  if (attr == null) return;
  const arr = attr.array;
  if (on) {
    if (V.paintedCol == null) V.paintedCol = arr.slice();   // 元の銀を 1 回だけ控える
    const y = new THREE.Color(C_YELLOW);
    for (let i = 0; i < arr.length; i += 3) {
      if (arr[i] > 0.7 && arr[i + 1] > 0.7 && arr[i + 2] > 0.75) {   // 銀の頂点
        arr[i] = y.r; arr[i + 1] = y.g; arr[i + 2] = y.b;
      }
    }
    attr.needsUpdate = true;
    V.painted = true;
  } else if (V.paintedCol != null) {
    arr.set(V.paintedCol);
    attr.needsUpdate = true;
    V.painted = false;
  }
}

// 線の 1 小割り (水色のふち + 白い芯の 2 枚)。
function putSeg(V, x0, z0, x1, z1) {
  const i = V.segN;
  if (i >= MAX_SEG) return;
  const dx = x1 - x0, dz = z1 - z0;
  const len = Math.hypot(dx, dz);
  if (len < 1e-4) return;
  V.eul.set(0, Math.atan2(-dz, dx), 0);
  V.q.setFromEuler(V.eul);
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  V.pos.set(mx, 0.48, mz);
  V.scl.set(len, 1, 0.12);            // 水色のふち (はば 0.12)
  V.m.compose(V.pos, V.q, V.scl);
  V.arcRim.setMatrixAt(i, V.m);
  V.pos.y = 0.52;
  V.scl.set(len, 1, 0.055);           // 白い芯 (細く・少し上)
  V.m.compose(V.pos, V.q, V.scl);
  V.arcCore.setMatrixAt(i, V.m);
  V.segN++;
}

// js/view/fusions/index.js の syncFusionViews が毎コマ呼ぶ。
export function syncKaminari(V, sim, now, kick) {
  const active = !!(sim.fusions && sim.fusions.kaminari);
  // 1) スパナの色 (銀 → 黄。合体が無くなったら銀へ戻す)。
  if (active !== V.painted) paintSpana(V, active);
  // 2) 水色の光 (軌道の輪 + スパナ的下の光の丸)。
  const slv = sim.tools.spana;
  if (active && slv > 0) {
    const n = TOOLS.spana.count[slv - 1];
    const ringR = TOOLS.spana.ring[slv - 1];
    const px = sim.player.x, pz = sim.player.z;
    V.ring.visible = true;
    V.ring.position.set(px, LAYERS.ally.y, pz);
    V.ring.scale.set(ringR, 1, ringR);
    V.discs.count = n;
    for (let i = 0; i < n; i++) {
      const a = sim.spanaAngle + (i * TAU) / n;
      V.pos.set(px + Math.cos(a) * ringR, LAYERS.ally.y + 0.004,
        pz + Math.sin(a) * ringR);
      V.q.identity();
      V.scl.set(1, 1, 1);
      V.m.compose(V.pos, V.q, V.scl);
      V.discs.setMatrixAt(i, V.m);
    }
    V.discs.instanceMatrix.needsUpdate = true;
  } else {
    V.ring.visible = false;
    V.discs.count = 0;
  }
  // 3) ぎざぎざの電気 (S.arcs2) と 当たった所の星。
  V.segN = 0;
  V.starN = 0;
  const arcs = sim.arcs2;
  if (arcs != null) {
    for (let ai = 0; ai < arcs.length; ai++) {
      const a = arcs[ai];
      const fade = Math.max(0, Math.min(1, a.t / ARC_T));   // 0.15 秒で 1 → 0
      // 0.05 秒ごとに形を変える (den.js と同じ流儀)。端の座標で種を作る。
      const seed = (Math.round(a.x1 * 13 + a.z1 * 7 + a.x2 * 5 + a.z2 * 3) | 0) +
        Math.floor((ARC_T - Math.max(0, a.t)) / 0.05) * 1013;
      const dx = a.x2 - a.x1, dz = a.z2 - a.z1;
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;                  // 垂直方向
      const amp = Math.min(0.3, len * 0.18);
      let prevX = a.x1, prevZ = a.z1;
      for (let k = 1; k <= SEG; k++) {
        const f = k / SEG;
        const j = k === SEG ? 0 : (hash(seed, ai * 6 + k) - 0.5) * 2 * amp;
        const mx = a.x1 + dx * f + nx * j;
        const mz = a.z1 + dz * f + nz * j;
        putSeg(V, prevX, prevZ, mx, mz);
        prevX = mx; prevZ = mz;
      }
      // 当たった所 (x2, z2) の小さな星 (消える前に少し小さくなる)。
      const si = V.starN;
      if (si < MAX_ARCS) {
        V.eul.set(0, (a.x2 * 7 + a.z2 * 3) % Math.PI + (1 - fade) * 1.4, 0);
        V.q.setFromEuler(V.eul);
        V.pos.set(a.x2, 0.5, a.z2);
        V.scl.set(fade, 1, fade);
        V.m.compose(V.pos, V.q, V.scl);
        V.stars.setMatrixAt(si, V.m);
        V.starN++;
      }
    }
  }
  V.arcRim.count = V.arcCore.count = V.segN;
  V.stars.count = V.starN;
  V.arcRim.instanceMatrix.needsUpdate = true;
  V.arcCore.instanceMatrix.needsUpdate = true;
  V.stars.instanceMatrix.needsUpdate = true;
}

export default { build: buildKaminari, sync: syncKaminari };
