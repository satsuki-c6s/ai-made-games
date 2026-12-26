// 電撃の絵 (ART・026・026a): 白い芯 + 水色のふち + 濃い青の細い線 + 光のすそ。
// A06 3 周目で tools.js から分けた (400 行の決まり)。作り込みは den.js に集めた。
// 毎コマ新しい物を作らない (全部 buildDen で事前確保)。sim には触れない (描画だけ)。
// 026: ぎざぎざは 0.05 秒ごとに形を変える。当たった敵の上に星 (0.12 秒)。
//   主人公の所 (pts[0]) には星を置かない。画面全体は光らせない。
// 026a: いなずまの形 (線) をはっきり読めるようにした (芯は細く・ふち + 0.16・
//   濃い青の細い線・光のすそはどの段でも 0.20 をこえない)。
//   星はまん中をあけた 6 本の光の線 (敵の顔が見える)。ぎざぎざは今の 5 小割り。
// 029b: 光のすそを layers.js の ally 段の順にそろえた。
//   いなずまは床でなく空中 (床から 0.44 以上) の弧なので、高さは従来どおり。
import * as THREE from 'three';
import { useLayer } from './layers.js';

const MAX_DEN = 128;       // ぎざぎざ+わきどりの後の小割り (13 体連鎖×(5+4)=117 のため)
const MAX_NODES = 16;      // endpoint の星 (当たった敵 13 + 予備)
const C_CORE = 0xffffff;   // 芯 (白)
const C_OUT = 0x35c8ff;    // ふち (明るい水色)
const C_LINE = 0x1668c8;   // ふちの外の濃い青の細い線 (026a)

// 種つきの小さい乱数 (ぎざぎざ用。同じ種なら同じ形で、毎コマ同じ絵)。
function hash(seed, i) {
  let t = (Math.imul(seed, 374761393) + Math.imul(i, 668265263)) | 0;
  t = (t ^ (t >>> 13)) | 0;
  t = Math.imul(t, 1274126177);
  return ((t ^ (t >>> 16)) >>> 0) / 4294967296;
}

// まん中をあけた 6 本の光の線 (x-z 平面に伏せる。026a)。
// r0 = 内側の半径・r1 = 外側の半径・w = 線のはば。build のときだけ作る。
function starGeo(r0, r1, w) {
  const pos = [];
  const hw = w / 2;
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const ca = Math.cos(a), sa = Math.sin(a);
    const nx = -sa * hw, nz = ca * hw;   // 垂直方向 (はばの半分)
    const x0 = ca * r0, z0 = sa * r0;
    const x1 = ca * r1, z1 = sa * r1;
    pos.push(x0 + nx, 0, z0 + nz, x1 + nx, 0, z1 + nz, x1 - nx, 0, z1 - nz);
    pos.push(x0 + nx, 0, z0 + nz, x1 - nx, 0, z1 - nz, x0 - nx, 0, z0 - nz);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return g;
}

export function buildDen(scene) {
  // 線: 白い芯 + 水色のふち + 濃い青の細い線 + 光のすそ。薄い箱を InstancedMesh で引く。
  const denCore = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.04, 1),
    new THREE.MeshBasicMaterial({ color: C_CORE }),
    MAX_DEN
  );
  const denRim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 1),
    new THREE.MeshBasicMaterial({ color: C_OUT }),
    MAX_DEN
  );
  // ふちの外の濃い青の細い線 (026a: ふち + 0.07・y は少し下)。
  // 明るい床の上でもいなずまの形がはっきり見える。
  const denLine = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.03, 1),
    new THREE.MeshBasicMaterial({ color: C_LINE }),
    MAX_DEN
  );
  // 光のすそ (太い・いちばん下・うすい水色)。濃さはどの段でも 0.20 をこえない (026a)。
  // 029b: ally 段の順 (renderOrder) を表から取る。高さは床でなく弧の所 (0.44) のまま。
  const denGlow = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 0.02, 1),
    new THREE.MeshBasicMaterial({ color: C_OUT, transparent: true, opacity: 0.16 }),
    MAX_DEN
  );
  useLayer(denGlow, 'ally');
  // 当たった敵の星 (026a): まん中をあけた 6 本の光の線。段ごとに焼く
  // (外側の半径 0.42 + 0.35 × 大きさ。大きさ = 今の ns の段分け)。
  const nodeGeoms = [], rimGeoms = [];
  for (let lv = 1; lv <= 5; lv++) {
    const s = 0.22 + 0.055 * lv;
    nodeGeoms.push(starGeo(0.42, 0.42 + 0.35 * s, 0.09));         // 白 (はば 0.09)
    rimGeoms.push(starGeo(0.42, 0.42 + 0.35 * s, 0.09 + 0.16));   // 水色 (外に 0.16)
  }
  const denNode = new THREE.InstancedMesh(
    nodeGeoms[0], new THREE.MeshBasicMaterial({ color: C_CORE, side: THREE.DoubleSide }), MAX_NODES
  );
  const denNodeRim = new THREE.InstancedMesh(
    rimGeoms[0], new THREE.MeshBasicMaterial({ color: C_OUT, side: THREE.DoubleSide }), MAX_NODES
  );
  const ims = [denCore, denRim, denLine, denGlow, denNode, denNodeRim];
  for (let i = 0; i < ims.length; i++) {
    ims[i].instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    ims[i].count = 0;
    ims[i].frustumCulled = false;
    scene.add(ims[i]);
  }
  return {
    denCore, denRim, denLine, denGlow, denNode, denNodeRim,
    nodeGeoms, rimGeoms,
    denN: 0, nodeN: 0, denW: 0.3, denCW: 0.13, denFlash: 1,
    // 使い回しの作業用 (毎コマ新品を作らない)。
    m: new THREE.Matrix4(), q: new THREE.Quaternion(),
    eul: new THREE.Euler(), pos: new THREE.Vector3(), scl: new THREE.Vector3(),
  };
}

// 電撃の 1 小割り (4 枚に入れる)。wf は幅の倍率 (わきどりは細く)。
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
  const f = (wf || 1) * t.denFlash;
  // 光のすそ (いちばん太い・いちばん下・うすい水色)。
  t.pos.set(mx, 0.44, mz);
  t.scl.set(len, 1, (t.denW + 0.18) * f);
  t.m.compose(t.pos, t.q, t.scl);
  t.denGlow.setMatrixAt(i, t.m);
  // 濃い青の細い線 (ふちの外・y は少し下)。
  t.pos.set(mx, 0.47, mz);
  t.scl.set(len, 1, (t.denW + 0.07) * f);
  t.m.compose(t.pos, t.q, t.scl);
  t.denLine.setMatrixAt(i, t.m);
  // ふち (水色・少し下)。
  t.pos.set(mx, 0.5, mz);
  t.scl.set(len, 1, t.denW * f);
  t.m.compose(t.pos, t.q, t.scl);
  t.denRim.setMatrixAt(i, t.m);
  // 芯 (白・細い・いちばん上)。
  t.pos.y = 0.55;
  t.scl.set(len, 1, t.denCW * f);
  t.m.compose(t.pos, t.q, t.scl);
  t.denCore.setMatrixAt(i, t.m);
  t.denN++;
}

// 当たった敵の星 1 個 (まん中をあけた 6 本の光の線・白 + 水色の外)。
// 0.12 秒 (denFx の間) だけ出る。geometry は段ごとに焼いた物を syncDen が選ぶ。
function putNode(t, x, z, fade, p) {
  const i = t.nodeN;
  if (i >= MAX_NODES) return;
  t.eul.set(0, (x * 7 + z * 3) % Math.PI + p * 1.4, 0);   // 星は広がる間に回る
  t.q.setFromEuler(t.eul);
  t.pos.set(x, 0.5, z);
  t.scl.set(fade, 1, fade);
  t.m.compose(t.pos, t.q, t.scl);
  t.denNodeRim.setMatrixAt(i, t.m);
  t.pos.y = 0.56;
  t.m.compose(t.pos, t.q, t.scl);
  t.denNode.setMatrixAt(i, t.m);
  t.nodeN++;
}

export function syncDen(t, sim) {
  const dlv = sim.tools.den;
  t.denN = 0;
  t.nodeN = 0;
  const fx = sim.denFx;
  if (fx && Array.isArray(fx.pts) && fx.pts.length >= 2) {
    // 芯 (白): はば 0.13 + 0.015 × 段。ふち (水色): 芯 + 0.16 (026a)。
    t.denCW = 0.13 + 0.015 * dlv;
    t.denW = t.denCW + 0.16;
    // 光のすそ: ふち + 0.18。濃さはどの段でも 0.20 をこえない (026a)。
    t.denGlow.material.opacity = Math.min(
      0.20, (0.10 + 0.012 * dlv) * (1 + 0.15 * Math.max(0, fx.t) / 0.12)
    );
    // 当たった瞬間の闪。t が大きい (当たる直後) ほど線が太い。0.12 秒で 1 へ戻る
    // (026a: 1 + 0.2 × … に下げる。水色大きなかたまり防止)。
    t.denFlash = 1 + 0.2 * Math.max(0, fx.t) / 0.12;
    const fade = 0.5 + 0.5 * Math.max(0, fx.t) / 0.12;   // 消える前に少し小さくなる
    const p = 1 - Math.max(0, fx.t) / 0.12;              // 星の回り用 0→1
    // 026: ぎざぎざは 0.05 秒ごとに形を変える (種を 0.05 秒ごとに変える)。
    const jag = fx.seed + Math.floor((0.12 - Math.max(0, fx.t)) / 0.05) * 1013;
    for (let i = 0; i + 1 < fx.pts.length; i++) {
      const p0 = fx.pts[i], p1 = fx.pts[i + 1];
      if (!p0 || !p1) continue;
      const dx = p1[0] - p0[0], dz = p1[1] - p0[1];
      const len = Math.hypot(dx, dz) || 1;
      const nx = -dz / len, nz = dx / len;   // 垂直方向
      const amp = Math.min(0.34, len * 0.16) * (0.95 + 0.14 * dlv);
      // 5 小割にわけて真ん中を横にずらす (種つきで同じ形)。
      let prevX = p0[0], prevZ = p0[1];
      let midX = 0, midZ = 0;
      for (let k = 1; k <= 5; k++) {
        const f = k / 5;
        const j = k === 5 ? 0 : (hash(jag, i * 6 + k) - 0.5) * 2 * amp;
        const mx = p0[0] + dx * f + nx * j;
        const mz = p0[1] + dz * f + nz * j;
        putDen(t, prevX, prevZ, mx, mz);
        if (k === 3) { midX = mx; midZ = mz; }
        prevX = mx; prevZ = mz;
      }
      // わきどりの枝 (段が上がるほど多い)。真ん中から斜めへ 2 小割り。
      if (hash(jag, i * 13 + 5) < 0.45 + 0.1 * dlv) {
        const bl = len * 0.42;
        const ja = (hash(jag, i * 17 + 9) - 0.5) * 1.2;
        let bx = nx * 0.85 + (dx / len) * ja, bz = nz * 0.85 + (dz / len) * ja;
        const fl = Math.hypot(bx, bz) || 1;
        bx /= fl; bz /= fl;
        const j2 = (hash(jag, i * 19 + 3) - 0.5) * 0.5;
        const q1x = midX + bx * bl * 0.5 - bz * j2 * bl;
        const q1z = midZ + bz * bl * 0.5 + bx * j2 * bl;
        const q2x = midX + bx * bl, q2z = midZ + bz * bl;
        putDen(t, midX, midZ, q1x, q1z, 0.7);
        putDen(t, q1x, q1z, q2x, q2z, 0.5);
      }
    }
    // 026a: 当たった敵 (pts[1..]) の上に星 (段ごとに焼いた 6 本の光の線)。
    // 主人公の所には置かない。敵の顔が見えるようにまん中をあけた。
    const lv = Math.max(1, Math.min(5, dlv));
    t.denNode.geometry = t.nodeGeoms[lv - 1];
    t.denNodeRim.geometry = t.rimGeoms[lv - 1];
    for (let pi = 1; pi < fx.pts.length; pi++) {
      const pt = fx.pts[pi];
      if (!pt) continue;
      putNode(t, pt[0], pt[1], fade, p);
    }
  }
  t.denCore.count = t.denRim.count = t.denLine.count = t.denGlow.count = t.denN;
  t.denNode.count = t.denNodeRim.count = t.nodeN;
  t.denCore.instanceMatrix.needsUpdate = true;
  t.denRim.instanceMatrix.needsUpdate = true;
  t.denLine.instanceMatrix.needsUpdate = true;
  t.denGlow.instanceMatrix.needsUpdate = true;
  t.denNode.instanceMatrix.needsUpdate = true;
  t.denNodeRim.instanceMatrix.needsUpdate = true;
}