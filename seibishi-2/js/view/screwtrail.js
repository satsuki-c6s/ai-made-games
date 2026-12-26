// 吸付きの弧のすそ (A08 6 周目)。吸いついているねじの後ろに、弧の形どおりに
// 金色の小さい粒をならべ、「弧をえがいて飛んでくる」を静止画でも読める様に。
// 粒の位置は sim の字段 (sc.fly・sc.fd・主人公の位置) だけから決める (乱数なし・
// 毎コマ同じ絵)。sim は触らない。029c: 金色の芯に 細い白い BackSide の輪 (太さ 0.45 倍)。
// InstancedMesh 2 個 (+2 draw call。吸付きが無い時は visible=false)。
import * as THREE from 'three';

const MAX_TRAIL = 96;   // 24 本 × 4 粒 (吸付きは同時にここまでの本数)
const DOTS = 4;         // 1 本あたりの粒の数
const ARC = 0.7;        // sim/screws.js の弧のいちばん高い所と同じ
const BASE = 0.12;      // ねじの床の上の高さ (view.js の putScrew と同じ)
const Q0 = new THREE.Quaternion();
const m = new THREE.Matrix4();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();

export function buildScrewTrail(scene) {
  const core = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.16, 0.16, 0.16),
    new THREE.MeshBasicMaterial({ color: 0xffc21a }), MAX_TRAIL);
  const rim = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.205, 0.205, 0.205),   // 029c: 細い (太さ 0.45 倍)
    new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide }), MAX_TRAIL);
  for (const im of [core, rim]) {
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.count = 0;
    im.visible = false;
    im.frustumCulled = false;
    scene.add(im);
  }
  return { core, rim };
}

export function syncScrewTrail(trail, sim) {
  const px = sim.player.x, pz = sim.player.z;
  const ss = sim.screws;
  let n = 0;
  for (let i = 0; i < ss.length && n + DOTS <= MAX_TRAIL; i++) {
    const sc = ss[i];
    if (!sc.fly || sc.fd == null) continue;
    const dx = px - sc.x, dz = pz - sc.z;
    const d = Math.hypot(dx, dz) || 1e-6;
    // sim の弧の進み方と同じ式 (screws.js)。後ろの粒は進みを戻して弧どおり。
    const u = Math.max(0, Math.min(1, (sc.fd - d) / Math.max(0.3, sc.fd - 0.7)));
    const ux = dx / d, uz = dz / d;
    for (let k = 1; k <= DOTS; k++) {
      const uk = u - k * 0.085;
      if (uk <= 0.02) break;                 // 吸い始めた所より後ろには出さない
      const back = k * 0.26;
      pos.set(sc.x - ux * back, BASE + ARC * Math.sin(Math.PI * uk), sc.z - uz * back);
      const s = 1 - k * 0.16;                // 後ろほど小さい粒
      scl.set(s, s, s);
      m.compose(pos, Q0, scl);
      trail.core.setMatrixAt(n, m);
      trail.rim.setMatrixAt(n, m);
      n++;
    }
  }
  trail.core.count = trail.rim.count = n;
  trail.core.visible = trail.rim.visible = n > 0;
  if (n > 0) {
    trail.core.instanceMatrix.needsUpdate = true;
    trail.rim.instanceMatrix.needsUpdate = true;
  }
}