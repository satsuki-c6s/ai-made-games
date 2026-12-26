// 飛ぶねじ (ねじ飛ばし) の絵 (022b: js/view/screws.js から分けて作り直した)。
// 前は濃い茶色のふちと尾が大きくて黒い虫のようだった。今は明るい金の体 + 尾 1 枚。
// 体: 六角の頭・頭のまん中・棒・ねじ山 3 つ・白い先 (kit.js の piece/join/Batch・ふちの線 0.05)。
// 尾: 白 → 黄 #ffe14d → 透明の細い三角 1 枚 (長さ 1.4・はば 0.20・濃さ 0.75)。
// 進む向きは +z・大きさは 1.35 倍・自分の軸で 1 秒に 4 回転・床から高さ 0.9。
import * as THREE from 'three';
import { piece, join, Batch } from './kit.js';

const MAX_SHOTS = 24;      // 飛ぶねじの同時数 (0.9 秒で消えるので十分)
const SCALE = 1.35;        // 大きさ
const HEIGHT = 0.9;        // 床からの高さ
const SPIN = Math.PI * 8;  // 自分の軸で 1 秒に 4 回転 (rad/s)

// 使い回しの一時変数 (毎コマ新品を作らない)。
const m = new THREE.Matrix4();
const q = new THREE.Quaternion();
const qs = new THREE.Quaternion();
const eul = new THREE.Euler();
const pos = new THREE.Vector3();
const scl = new THREE.Vector3();
const YAX = new THREE.Vector3(0, 1, 0);
const ZAX = new THREE.Vector3(0, 0, 1);

// 進む向きが +z になる様に、軸を x のまわり 90 度回す。
const RX = [Math.PI / 2, 0, 0];

function shotGeo() {
  return join([
    piece(new THREE.CylinderGeometry(0.24, 0.24, 0.16, 6), 0xffd02e, { at: [0, 0, -0.18], rot: RX }), // 頭 (六角)
    piece(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12), 0xfff3b0, { at: [0, 0, -0.28], rot: RX }), // 頭のまん中
    piece(new THREE.CylinderGeometry(0.11, 0.11, 0.42, 8), 0xfff3c4, { at: [0, 0, 0.10], rot: RX }),   // 棒
    piece(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), 0xffb21a, { at: [0, 0, 0.00], rot: RX }),  // ねじ山 1
    piece(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), 0xffb21a, { at: [0, 0, 0.11], rot: RX }),  // ねじ山 2
    piece(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 10), 0xffb21a, { at: [0, 0, 0.22], rot: RX }),  // ねじ山 3
    piece(new THREE.ConeGeometry(0.11, 0.18, 8), 0xffffff, { at: [0, 0, 0.40], rot: RX }),             // 先
  ]);
}

// 尾: 細い三角 1 枚。根もと (x=1.4) をねじに、先 (x=0) を奥へ。
// 白 (濃さ 0.75) → 黄 #ffe14d → 透明 (頂点の alpha)。茶色のふちは無い。
function trailGeo() {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0,   1.4, 0, -0.10,   1.4, 0, 0.10,
  ]), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array([
    1, 1, 1, 0.75,   1, 0.882, 0.302, 0,   1, 0.882, 0.302, 0,
  ]), 4));
  g.computeVertexNormals();
  return g;
}

export function buildShots(scene) {
  const batch = new Batch(scene, shotGeo(), { max: MAX_SHOTS, line: 0.05, shadow: false });
  const trail = new THREE.InstancedMesh(
    trailGeo(),
    new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true,
      side: THREE.DoubleSide, depthWrite: false,
    }),
    MAX_SHOTS);
  trail.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  trail.count = 0;
  trail.frustumCulled = false;
  scene.add(trail);
  return { batch, trail };
}

// 飛ぶねじ: 進路の向きへ向けて回りながら飛ぶ。尾は進路の逆方向へ のびる。
export function syncShots(shots, sim, now) {
  const b = shots.batch;
  b.begin();
  const spin = now * SPIN;
  const list = sim.shots || [];
  let n = 0;
  for (let i = 0; i < list.length && n < MAX_SHOTS; i++) {
    const sh = list[i];
    const phi = Math.atan2(sh.vz, sh.vx);
    q.setFromAxisAngle(YAX, Math.PI / 2 - phi);   // +z を進路へ
    qs.setFromAxisAngle(ZAX, spin);               // 自分の軸のまわりに回る
    q.multiply(qs);
    pos.set(sh.x, HEIGHT, sh.z);
    scl.set(SCALE, SCALE, SCALE);
    m.compose(pos, q, scl);
    b.putM(m, 0, 1);
    // 尾: 根もとをねじに、細い先を進路の逆へ (長さは 1.4 で一定)。
    const spd = Math.hypot(sh.vx, sh.vz) || 1;
    const ux = sh.vx / spd, uz = sh.vz / spd;
    eul.set(0, Math.atan2(-uz, ux), 0);
    q.setFromEuler(eul);
    pos.set(sh.x - ux * 1.4, HEIGHT, sh.z - uz * 1.4);
    scl.set(1, 1, 1);
    m.compose(pos, q, scl);
    shots.trail.setMatrixAt(n, m);
    n++;
  }
  b.end();
  shots.trail.count = n;
  shots.trail.instanceMatrix.needsUpdate = true;
}