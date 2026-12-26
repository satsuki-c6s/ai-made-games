// びょうの絵 (057): ビスが口から飛ばすリベット (js/sim/rivets.js の S.rivets)。
// 銀 #d5dbe3 の丸い頭 (半径 0.30 の半球) と短い棒 (半径 0.13・長さ 0.40)。
// 大きく見せる (できあがりの長さ 0.7)。進む向きに、だいだい #ff8a1f の短い尾
// (長さ 0.9)。くるくる回りながら飛ぶ。ふちの線あり。
// 当たった所に、白と橙の星 (0.15 秒)。びょうは当たると sim が消す為、
//   前のコマのびょうをここで覚えておき、無くなった刻みに最後の場所へ星を出す。
//   (S には何も書かない。計算は変えない。)
import * as THREE from 'three';
import { piece, join, Batch } from './kit.js';

const RIVET_Y = 0.66;      // 飛ぶ高さ (ビスの口の高さ: 1.20 × e.r 0.55)
const STAR_T = 0.15;       // 星の長さ (秒)
const STAR_N = 16;         // 星の上限
const SPIN = 16;           // くるくる回る速さ (ラジアン/秒)

// びょう 1 本の geometry (前は +z。頭の先が +z 方向)。
function rivetGeo() {
  const head = new THREE.SphereGeometry(0.30, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
  head.rotateX(Math.PI / 2);          // 上を向く半球 → +z を向く
  head.translate(0, 0, 0.30);         // 棒の先 (z 0.30) に被せる (先は z 0.60)
  const rod = new THREE.CylinderGeometry(0.13, 0.13, 0.40, 10);
  rod.rotateX(Math.PI / 2);
  rod.translate(0, 0, 0.10);          // z −0.10 〜 0.30 (長さ 0.40)
  const tail = new THREE.CylinderGeometry(0.13, 0.02, 0.90, 8);
  tail.rotateX(Math.PI / 2);
  tail.translate(0, 0, -0.55);        // z −1.00 〜 −0.10 (長さ 0.90・後ろ細)
  return join([
    piece(head, 0xd5dbe3),
    piece(rod, 0xd5dbe3),
    piece(tail, 0xff8a1f, { line: false }),
  ]);
}

// 星 (先が 4 つの細い棒 2 本を十字に。加算合成で光らせる)。
function starGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.9, 0.14, 0.03), 0xffffff),
    piece(new THREE.BoxGeometry(0.9, 0.14, 0.03), 0xffffff,
      { rot: [0, 0, Math.PI / 2] }),
  ]);
}

function mkStar(scene, color) {
  const im = new THREE.InstancedMesh(starGeo(),
    new THREE.MeshBasicMaterial({
      color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    }), STAR_N);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.visible = false;
  scene.add(im);
  return im;
}

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function buildRivets(scene) {
  return {
    im: new Batch(scene, rivetGeo(), { max: 40, line: 0.03, shadow: false }),
    starW: mkStar(scene, 0xffffff),
    starO: mkStar(scene, 0xff8a1f),
    cam: null,             // view.js が置く (星はカメラの方へ向ける)
    list: [],              // 前のコマのびょうの槽 { o, x, z } (40 個まで)
    stars: [],             // 星の槽 { x, z, t0, used }
    sim: null,             // 前に見た S (替わったら槽を捨てる)
  };
}

function addStar(R, x, z, now) {
  for (let i = 0; i < R.stars.length; i++) {
    const st = R.stars[i];
    if (st != null && !st.used) {
      st.used = true; st.x = x; st.z = z; st.t0 = now;
      return;
    }
  }
  if (R.stars.length < STAR_N) {
    R.stars.push({ x, z, t0: now, used: true });
  }
}

export function syncRivets(R, sim, now) {
  // S が替わったら (新しい game など) 前の槽を鳴らさずに捨てる。
  if (sim !== R.sim) {
    R.sim = sim;
    R.list.length = 0;
    for (let i = 0; i < R.stars.length; i++) if (R.stars[i] != null) R.stars[i].used = false;
  }
  R.im.begin();
  const rs = sim.rivets;
  if (rs != null) {
    for (let i = 0; i < rs.length; i++) {
      const r = rs[i];
      const yaw = Math.atan2(r.vx, r.vz);
      R.im.put(r.x, RIVET_Y, r.z, yaw, 0, now * SPIN + r.t * 7, 1, 1, 1, 0, 1);
      // 槽を覚えておく (無くなったら星の場所)。
      let slot = null;
      for (let j = 0; j < R.list.length; j++) {
        if (R.list[j].o === r) { slot = R.list[j]; break; }
      }
      if (slot == null) {
        if (R.list.length < 48) R.list.push({ o: r, x: r.x, z: r.z });
      } else {
        slot.x = r.x; slot.z = r.z;
      }
    }
  }
  R.im.end();
  // 无くなったびょう → 最後の場所へ星 (白と橙・0.15 秒)。
  if (rs != null) {
    for (let j = R.list.length - 1; j >= 0; j--) {
      const s = R.list[j];
      let live = false;
      for (let i = 0; i < rs.length; i++) {
        if (rs[i] === s.o) { live = true; break; }
      }
      if (!live) {
        addStar(R, s.x, s.z, now);
        R.list[j] = R.list[R.list.length - 1];
        R.list.pop();
      }
    }
  }
  // 星を描く (カメラの方を向く。橙は白の少し大きい物をうしろに)。
  let nw = 0, no = 0;
  for (let i = 0; i < R.stars.length; i++) {
    const st = R.stars[i];
    if (st == null || !st.used) continue;
    const age = now - st.t0;
    if (age >= STAR_T) { st.used = false; continue; }
    const u = age / STAR_T;
    const sc = 0.5 + 1.1 * u;
    _p.set(st.x, RIVET_Y + 0.1, st.z);
    if (R.cam != null) {
      _m2.lookAt(R.cam.position, _p, UP);
      _q.setFromRotationMatrix(_m2);
    } else {
      _q.identity();
    }
    _m.compose(_p, _q, _s.set(sc * 1.3, sc * 1.3, 1));
    R.starO.setMatrixAt(no++, _m);
    _m.compose(_p, _q, _s.set(sc, sc, 1));
    R.starW.setMatrixAt(nw++, _m);
  }
  R.starO.count = no;
  R.starW.count = nw;
  R.starO.visible = no > 0;
  R.starW.visible = nw > 0;
  R.starO.instanceMatrix.needsUpdate = true;
  R.starW.instanceMatrix.needsUpdate = true;
}