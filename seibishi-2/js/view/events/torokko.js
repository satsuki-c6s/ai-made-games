// 暴走トロッコの絵 (088b): 丸い線路の上を、トロッコ 5 両がぐるぐる回る。
// S.torokko = { x, z, r, a, n, on } (js/sim/events/torokko.js)。計算は変えない。絵だけ。
//   線路: 丸い輪 (枕木 #a8683a・鉄の線 #c9d6e2)。warn の間に、くるっと 1 周で現れる
//         (現れる所作は js/view/events/torokkofx.js)。
//   トロッコ: 角ばった箱 (上が広い) 1.5 × 0.9 × 1.1・色は 赤 #ff5a4a・黄・青 #2f7fe0・
//         緑 #35b48a・紫 #9a6cf0 を順に・車輪 4 つ・中に金のねじが山盛り。
//   先頭の車に、にっこり顔の明かり。進む向き (-ang) に向く。
//   動き (ゆれる・火花・土けむり・当たり) は js/view/events/torokkofx.js。
// 線路の半径 7.5 は js/sim/events/torokko.js の R と同じ数 (build の時にだけ使う)。
import * as THREE from 'three';
import { piece, join, shell, toon, lineMat } from '../kit.js';
import { useLayer } from '../layers.js';
import { buildTorokkoFx, syncTorokkoFx } from './torokkofx.js';   // 088b: 動き (ゆれ・火花・土けむり・ぽんっ)

const C_TIE = 0xa8683a;     // 枕木 (茶色い板)
const C_RAIL = 0xc9d6e2;    // 鉄の線
const C_WHEEL = 0x2a2230;   // 車輪
const C_GOLD = 0xffd02e;    // 金のねじ
const C_WHITE = 0xffffff;   // にっこり顔の明かり
const LINE_W = 0.08;        // ふちの線
const TRACK_R = 7.5;        // 線路の半径 (sim の R と同じ)
const TIE_N = 40;           // 枕木の数
const RAIL_N = 64;          // 鉄の線の 1 本あたりの数
const CAR_COLORS = [0xff5a4a, 0xffc21a, 0x2f7fe0, 0x35b48a, 0x9a6cf0];
const WHEEL_OFF = [[-0.624, 0.192, 0.576], [0.624, 0.192, 0.576], [-0.624, 0.192, -0.576], [0.624, 0.192, -0.576]];   // 1.2 倍 (車も同じ 1.2 倍)
const SCREW_OFF = [[-0.28, 0.95, 0.32], [0.22, 0.99, -0.05], [-0.02, 0.93, -0.38]];

export function buildTorokko(scene) {
  const root = new THREE.Group();
  root.visible = false;   // S.torokko が無い時は隠す (draw call を足さない)
  scene.add(root);

  // --- 線路 (枕木と鉄の線。warn の現れは torokkofx.js が count で作る) ---
  // toon() は頂点色を使う材料なので、geometry に色を付けてから使う (piece + join)。
  const tieGeo = join([piece(new THREE.BoxGeometry(1.5, 0.07, 0.34), C_TIE, { line: false })]);
  const tieMat = toon();
  const ties = new THREE.InstancedMesh(tieGeo, tieMat, TIE_N);
  // 鉄の線は z の向きに長い (円に沿って、とぎれずにつながる)。半径 7.92 の 1 周 49.8 を
  // 64 本で割って 0.78 なので、0.86 なら少し重なって、すきまが出ない。
  const railGeo = join([piece(new THREE.BoxGeometry(0.1, 0.1, 0.86), C_RAIL, { line: false })]);
  const rails = new THREE.InstancedMesh(railGeo, toon(), RAIL_N * 2);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  for (let i = 0; i < TIE_N; i++) {
    const a = (i / TIE_N) * Math.PI * 2;
    e.set(0, -a, 0); q.setFromEuler(e);
    p.set(Math.cos(a) * TRACK_R, 0.035, Math.sin(a) * TRACK_R);
    m.compose(p, q, one);
    ties.setMatrixAt(i, m);
  }
  for (let i = 0; i < RAIL_N; i++) {
    const a = (i / RAIL_N) * Math.PI * 2;
    e.set(0, -a, 0); q.setFromEuler(e);
    for (let k = 0; k < 2; k++) {
      const rr = TRACK_R + (k === 0 ? 0.42 : -0.42);
      p.set(Math.cos(a) * rr, 0.09, Math.sin(a) * rr);
      m.compose(p, q, one);
      rails.setMatrixAt(i * 2 + k, m);
    }
  }
  ties.frustumCulled = false;
  rails.frustumCulled = false;
  useLayer(ties, 'stain');
  useLayer(rails, 'stain');
  root.add(ties);
  root.add(rails);

  // --- トロッコ 5 両 (角ばった箱・上が広い。金のねじが山盛り) ---
  const carsGrp = new THREE.Group();
  root.add(carsGrp);
  const bodyGeo = new THREE.BoxGeometry(0.85, 0.66, 1.3);
  const rimGeo = new THREE.BoxGeometry(1.1, 0.14, 1.5);
  const screwGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.14, 6);
  const cars = [];
  for (let i = 0; i < CAR_COLORS.length; i++) {
    const grp = new THREE.Group();
    grp.scale.setScalar(1.2);   // 絵だけを 1.2 倍 (計算は変えない)
    const bodyGrp = new THREE.Group();   // ゆれはここ (torokkofx.js)
    grp.add(bodyGrp);
    const col = CAR_COLORS[i];
    const bodyMesh = new THREE.Mesh(join([
      piece(bodyGeo, col, { at: [0, 0.43, 0] }),
      piece(rimGeo, col, { at: [0, 0.83, 0] }),
    ]), toon());
    bodyMesh.castShadow = true;
    bodyGrp.add(bodyMesh);
    const bodyLine = new THREE.Mesh(shell(join([
      piece(bodyGeo, col, { at: [0, 0.43, 0] }),
      piece(rimGeo, col, { at: [0, 0.83, 0] }),
    ]), LINE_W), lineMat());
    bodyGrp.add(bodyLine);
    // 中に金のねじが山盛り (3 本ずつ。向きは両ごとにずらす)。
    const screwPieces = [];
    for (let k = 0; k < SCREW_OFF.length; k++) {
      screwPieces.push(piece(screwGeo, C_GOLD, {
        rot: [0.5 + k * 0.4, i * 2.4 + k * 2.1, 0.3 - k * 0.35],
        at: SCREW_OFF[k], line: false,
      }));
    }
    bodyGrp.add(new THREE.Mesh(join(screwPieces), toon()));
    // 先頭の車 (i = 0) に、にっこり顔の明かり (前面 +z)。
    if (i === 0) {
      const eyeGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.05, 12);
      eyeGeo.rotateX(Math.PI / 2);
      const mouthGeo = new THREE.TorusGeometry(0.18, 0.045, 6, 12, Math.PI);
      mouthGeo.rotateZ(Math.PI);   // 下向きの半円 = にっこり
      const face = new THREE.Mesh(join([
        piece(eyeGeo, C_WHITE, { at: [-0.26, 0.62, 0.78], line: false }),
        piece(eyeGeo, C_WHITE, { at: [0.26, 0.62, 0.78], line: false }),
        piece(mouthGeo, C_WHITE, { at: [0, 0.55, 0.78], line: false }),
      ]), new THREE.MeshBasicMaterial({ color: C_WHITE }));
      bodyGrp.add(face);
    }
    carsGrp.add(grp);
    cars.push({ grp, bodyGrp });
  }

  // --- 車輪 20 個 (全部で 1 つの InstancedMesh。回る所作は torokkofx.js) ---
  const wheelGeo0 = new THREE.CylinderGeometry(0.192, 0.192, 0.144, 10);   // 車と同じ 1.2 倍
  wheelGeo0.rotateZ(Math.PI / 2);   // 軸を x へ (進む向きに垂直)
  const wheelGeo = join([piece(wheelGeo0, C_WHEEL, { line: false })]);   // 頂点に色を付ける
  const wheels = new THREE.InstancedMesh(wheelGeo, toon(), CAR_COLORS.length * 4);
  wheels.frustumCulled = false;
  carsGrp.add(wheels);

  return {
    root, cars, carsGrp, wheels, track: { ties, rails },
    fx: buildTorokkoFx(scene),
    spin: 0, lastNow: -1,
  };
}

export function syncTorokko(V, sim, now, kick) {
  const T = sim.torokko;
  V.root.visible = T != null;
  if (T == null) {
    V.lastNow = now;
    syncTorokkoFx(V, sim, now, kick);   // 粒と覚えを片づけて隠す
    return;
  }
  V.root.position.set(T.x, 0, T.z);
  // 5 両: i 両目の角度 = a - 0.26 × i。進む向き (-ang) に向く。
  const m = new THREE.Matrix4();
  const t1 = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const one = new THREE.Vector3(1, 1, 1);
  const p = new THREE.Vector3();
  for (let i = 0; i < V.cars.length; i++) {
    const ang = T.a - 0.26 * i;
    const c = V.cars[i];
    p.set(Math.cos(ang) * T.r, 0, Math.sin(ang) * T.r);
    c.grp.position.copy(p);
    e.set(0, -ang, 0); q.setFromEuler(e);
    c.grp.rotation.y = -ang;
    // 車輪 4 つ: 車の向きに合わせて、進むと回る (spin は torokkofx.js が刻む)。
    for (let j = 0; j < 4; j++) {
      m.compose(p, q, one);
      t1.makeTranslation(WHEEL_OFF[j][0], WHEEL_OFF[j][1], WHEEL_OFF[j][2]);
      m.multiply(t1);
      e.set(V.spin, 0, 0); q.setFromEuler(e);
      t1.makeRotationFromQuaternion(q);
      m.multiply(t1);
      V.wheels.setMatrixAt(i * 4 + j, m);
    }
  }
  V.wheels.instanceMatrix.needsUpdate = true;
  // warn の間は車を隠す (線路だけが現れる)。
  V.carsGrp.visible = T.on === true;
  V.wheels.visible = T.on === true;
  syncTorokkoFx(V, sim, now, kick);
}
