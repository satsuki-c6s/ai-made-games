// はね飛ばしの星と目 (053b): フォークリフトではね飛ばした敵の絵 (js/view/items/liftfly.js)。
//   当たった瞬間: 白と黄の星 (大きさ 1.4・0.15 秒。カメラの方を向く)。
//   飛んでいる間: 目は丸く (まぶたを上げる。白い丸い目 2 つをカメラの方へ)。
//   着いた時 (または飛んでいる間に消えた時): 小さな土けむり (0.35 秒)。
// 読むのは e.flyT / flyD (高さ flyLift) と e.x / e.z / e.r だけ。
// 遊びの計算 (js/sim/) は変えない。毎コマ新しい物を作らない。
//   InstancedMesh は build のとき 1 回だけ作る (星 1・目 1・土けむり 1 の束)。
import * as THREE from 'three';
import { LAYERS, useLayer } from '../layers.js';
import { flyLift } from '../kinds/bolt.js';

const STAR_N = 24;        // 星の粒 (1 回に 2 個。0.15 秒で 12 回まで)
const STAR_T = 0.15;      // 星の寿命 (秒)
const STAR_S = 1.4;       // 星の大きさ (白。黄は 0.75 倍)
const EYE_N = 80;         // 丸い目 (1 体 2 個・40 体まで)
const DUST_N = 12;        // 着地の土けむりの粒
const DUST_T = 0.35;      // 土けむりの寿命 (秒)
const C_STAR_Y = 0xffd02e;   // 黄の星
const C_DUST = 0x6f695e;     // 土けむり (車体と同じ色)
const C_DUSTFADE = 0xb7b0a4; // 土けむりが薄くなる色

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _qs = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
const qNone = new THREE.Quaternion();
const zAxis = new THREE.Vector3(0, 0, 1);
const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
const colWhite = new THREE.Color(0xffffff);
const colYellow = new THREE.Color(C_STAR_Y);
const colDust = new THREE.Color(C_DUST);
const colFade = new THREE.Color(C_DUSTFADE);

// 4 先の星 (上が上・面は +z を向く。ShapeGeometry)。
function starGeo() {
  const sh = new THREE.Shape();
  const R = 0.5, r = 0.19;
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i + Math.PI / 2;
    const rad = i % 2 === 0 ? R : r;
    const x = Math.cos(a) * rad, y = Math.sin(a) * rad;
    if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
  }
  sh.closePath();
  return new THREE.ShapeGeometry(sh);
}

export function buildLiftFly(scene) {
  const F = {};
  F.cam = null;   // view.js が置く (星と目はカメラの方を向く)

  // 星 (白と黄。0.15 秒)。
  F.stars = new THREE.InstancedMesh(starGeo(),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), STAR_N);
  F.stars.frustumCulled = false;
  F.stars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < STAR_N; i++) { F.stars.setMatrixAt(i, zeroM); F.stars.setColorAt(i, colWhite); }
  scene.add(F.stars);
  F.starPool = [];
  for (let i = 0; i < STAR_N; i++) F.starPool.push({ t: 0, x: 0, y: 0, z: 0, spin: 0, yellow: false });
  F.starNext = 0;

  // 丸い目 (飛んでいる敵の 1 体 2 個。カメラの方を向く白い丸)。
  F.eyes = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 12),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), EYE_N);
  F.eyes.frustumCulled = false;
  F.eyes.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  F.eyes.count = 0;
  scene.add(F.eyes);

  // 着地の土けむり (足もとの丸。0.35 秒で広って色で消える)。
  F.dust = new THREE.InstancedMesh(
    new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff }), DUST_N);
  F.dust.position.y = LAYERS.stain.y;
  useLayer(F.dust, 'stain');
  F.dust.frustumCulled = false;
  for (let i = 0; i < DUST_N; i++) { F.dust.setMatrixAt(i, zeroM); F.dust.setColorAt(i, colDust); }
  scene.add(F.dust);
  F.dustPool = [];
  for (let i = 0; i < DUST_N; i++) F.dustPool.push({ t: 0, x: 0, z: 0 });
  F.dustNext = 0;

  // 飛んでいる敵の目印 (id → 最後の場所。着地と消えを見る)。
  F.fly = new Map();
  F.seen = new Set();
  F.lastNow = 0;
  F.right = new THREE.Vector3(1, 0, 0);
  return F;
}

// 星 2 つ (白と黄) をばらす (当たった瞬間。毎コマではない)。
function spawnStar(F, x, y, z) {
  for (let k = 0; k < 2; k++) {
    const idx = F.starNext % STAR_N;
    F.starNext++;
    const st = F.starPool[idx];
    st.t = STAR_T; st.x = x; st.y = y; st.z = z;
    st.spin = k === 0 ? 0 : 0.9;
    st.yellow = k === 1;
    F.stars.setColorAt(idx, st.yellow ? colYellow : colWhite);
  }
  if (F.stars.instanceColor) F.stars.instanceColor.needsUpdate = true;
}

// 小さな土けむり 1 つ (着いた時)。
function spawnDust(F, x, z) {
  const d = F.dustPool[F.dustNext % DUST_N];
  F.dustNext++;
  d.t = DUST_T; d.x = x; d.z = z;
}

// sim の state を描くだけ。計算はしない (view.js の sync から呼ぶ)。
export function syncLiftFly(F, sim, now) {
  const dt = Math.min(0.1, Math.max(0, now - F.lastNow));
  F.lastNow = now;

  // 目の左右の向き (カメラの右)。
  if (F.cam != null) F.right.set(1, 0, 0).applyQuaternion(F.cam.quaternion);

  const es = sim.enemies;
  F.seen.clear();
  let eyeN = 0;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (!(e.flyT > 0)) continue;
    F.seen.add(e.id);
    let f = F.fly.get(e.id);
    if (f == null) {
      // 当たった瞬間: 白と黄の星 (体の少し上)。
      spawnStar(F, e.x, e.r * 1.2 + 0.3, e.z);
      f = { x: e.x, z: e.z };
      F.fly.set(e.id, f);
    }
    f.x = e.x; f.z = e.z;
    // 飛んでいる間: 目は丸く (まぶたを上げる。白い丸い目 2 つ)。
    if (F.cam != null && eyeN + 2 <= EYE_N) {
      const h = flyLift(e) + e.r * 1.45;
      const off = e.r * 0.32;
      const rr = Math.max(0.06, e.r * 0.20);
      _q.copy(F.cam.quaternion);
      for (let s = 0; s < 2; s++) {
        const g = s === 0 ? -1 : 1;
        _p.set(e.x + F.right.x * off * g, h, e.z + F.right.z * off * g);
        _s.set(rr, rr, rr);
        F.eyes.setMatrixAt(eyeN++, _m.compose(_p, _q, _s));
      }
    }
  }
  F.eyes.count = eyeN;
  F.eyes.instanceMatrix.needsUpdate = true;

  // 飛んでいたが無くなった (着地・消えた): 小さな土けむり。
  for (const id of Array.from(F.fly.keys())) {
    if (!F.seen.has(id)) {
      const f = F.fly.get(id);
      spawnDust(F, f.x, f.z);
      F.fly.delete(id);
    }
  }

  // 星 (0.15 秒。広ってしぼむ + 回る。カメラの方を向く)。
  for (let i = 0; i < STAR_N; i++) {
    const st = F.starPool[i];
    if (st.t > 0) {
      st.t = Math.max(0, st.t - dt);
      const u = 1 - st.t / STAR_T;
      const sc = Math.max(0.001,
        STAR_S * Math.sin(Math.PI * u) * (st.yellow ? 0.75 : 1));
      _q.copy(F.cam != null ? F.cam.quaternion : qNone);
      _qs.setFromAxisAngle(zAxis, st.spin + u * 2.4);
      _q.multiply(_qs);
      _p.set(st.x, st.y, st.z);
      _s.set(sc, sc, 1);
      F.stars.setMatrixAt(i, _m.compose(_p, _q, _s));
    } else {
      F.stars.setMatrixAt(i, zeroM);
    }
  }
  F.stars.instanceMatrix.needsUpdate = true;

  // 土けむりの粒 (0.35 秒で広って色で消える)。
  let anyDust = false;
  for (let i = 0; i < DUST_N; i++) {
    const d = F.dustPool[i];
    if (d.t > 0) {
      anyDust = true;
      d.t = Math.max(0, d.t - dt);
      const u = 1 - d.t / DUST_T;
      const r = 0.16 + u * 0.34;
      _m.makeScale(r, 1, r).setPosition(d.x, 0, d.z);
      F.dust.setMatrixAt(i, _m);
      _c.copy(colDust).lerp(colFade, u);
      F.dust.setColorAt(i, _c);
    } else {
      F.dust.setMatrixAt(i, zeroM);
    }
  }
  F.dust.instanceMatrix.needsUpdate = true;
  if (F.dust.instanceColor) F.dust.instanceColor.needsUpdate = true;
  if (!anyDust) F.dust.visible = false;
  else F.dust.visible = true;
}