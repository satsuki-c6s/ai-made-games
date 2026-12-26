// 暴走トロッコの動き (088b): js/view/events/torokko.js が毎コマ呼ぶ。
//   warn の線路の現れ (くるっと 1 周)・車のゆれ・車輪の回り・
//   車輪からの火花 (黄)・後ろの土けむり・敵に当たった時の ぽんっ (上へ飛ぶ星と輪)。
//   遊びの計算 (js/sim/) は変えない。毎コマ新しい物を作らない (粒は全部 InstancedMesh)。
import * as THREE from 'three';

const WARN_T = 2.0;        // warn の秒数 (js/sim/events/torokko.js の WARN と同じ)
const SPIN_W = 1.5;        // a の増え方 (sim と同じ)。車輪の回りもここから決める。
const WHEEL_R = 0.16;      // 車輪の半径 (torokko.js と同じ)
const SPARK_N = 36;        // 火花の粒の数
const SPARK_EVERY = 1 / 40;  // 火花を出す間隔 (秒)
const DUST_N = 24;         // 土けむりの粒の数
const DUST_EVERY = 1 / 16;   // 土けむりを出す間隔 (全両あわせて。秒)
const PON_N = 10;          // ぽんっの星の数
const RING_N = 6;          // ぽんっの輪の数
const PON_LIFE = 0.5;      // 星が飛ぶ秒数
const RING_LIFE = 0.45;    // 輪が広がる秒数
const C_SPARK = 0xffd02e;  // 火花 (黄)
const C_DUST = 0xbfa98e;   // 土けむり
const C_WHITE = 0xffffff;  // ぽんっ

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _one = new THREE.Vector3(1, 1, 1);

function put(mesh, i, x, y, z, s, rotY) {
  _p.set(x, y, z);
  _e.set(0, rotY || 0, 0); _q.setFromEuler(_e);
  _s.set(s, s, s);
  _m.compose(_p, _q, _s);
  mesh.setMatrixAt(i, _m);
}

function hide(mesh, i) {
  _m.makeScale(0, 0, 0);
  mesh.setMatrixAt(i, _m);
}

export function buildTorokkoFx(scene) {
  const root = new THREE.Group();
  root.visible = false;
  scene.add(root);

  // 火花: 小さな黄い箱。
  const sparks = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.07, 0.07, 0.07),
    new THREE.MeshBasicMaterial({ color: C_SPARK }), SPARK_N);
  // 土けむり: うすい茶色の玉 (うすく透けて、だんだん消える)。
  const dust = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.3, 8, 6),
    new THREE.MeshBasicMaterial({ color: C_DUST, transparent: true, opacity: 0.5, depthWrite: false }), DUST_N);
  // ぽんっ: 上へ飛ぶ白い星と、広がる白い輪。
  const stars = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.16),
    new THREE.MeshBasicMaterial({ color: C_WHITE }), PON_N);
  const ringGeo = new THREE.RingGeometry(0.25, 0.4, 20);
  ringGeo.rotateX(-Math.PI / 2);
  const rings = new THREE.InstancedMesh(ringGeo,
    new THREE.MeshBasicMaterial({ color: C_WHITE, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }), RING_N);
  for (const mesh of [sparks, dust, stars, rings]) {
    mesh.frustumCulled = false;
    for (let i = 0; i < mesh.count; i++) hide(mesh, i);
    root.add(mesh);
  }
  const mk = (n) => { const a = []; for (let i = 0; i < n; i++) a.push({ on: false, t: 0, life: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); return a; };
  return {
    root, sparks, dust, stars, rings,
    sparkA: mk(SPARK_N), dustA: mk(DUST_N), starA: mk(PON_N), ringA: mk(RING_N),
    seen: new Map(), sparkT: 0, dustT: 0, lastNow: -1,
  };
}

function spawn(list, x, y, z, vx, vy, vz, life) {
  for (let i = 0; i < list.length; i++) {
    const p = list[i];
    if (p.on) continue;
    p.on = true; p.t = 0; p.life = life;
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz;
    return;
  }
}

export function syncTorokkoFx(V, sim, now, kick) {
  const F = V.fx;
  const dt = Math.min(0.1, Math.max(0, now - F.lastNow));
  F.lastNow = now;
  const T = sim.torokko;
  F.root.visible = T != null;
  if (T == null) {
    F.seen.clear();
    for (const list of [F.sparkA, F.dustA, F.starA, F.ringA]) for (const p of list) p.on = false;
    return;
  }

  // --- warn の線路: くるっと 1 周で現れる (枕木と鉄の線を、順に出す) ---
  const ev = sim.event;
  const warn = ev != null && ev.id === 'torokko' && ev.phase === 'warn';
  const frac = warn ? Math.min(1, Math.max(0, ev.t / WARN_T)) : 1;
  const ties = V.track.ties, rails = V.track.rails;
  ties.count = Math.round(frac * ties.instanceMatrix.count);
  rails.count = 2 * Math.round(frac * rails.instanceMatrix.count / 2);

  if (!T.on) {
    // 車は止まってゆれもしない (粒はそのまま消していく)。
    for (let i = 0; i < V.cars.length; i++) {
      const b = V.cars[i].bodyGrp;
      b.position.y = 0; b.rotation.set(0, 0, 0);
    }
    F.seen.clear();
    return tickParts(F, dt, now);
  }

  // --- 回り: 車輪は進むと回る (v = 1.5 × r) ---
  V.spin += (SPIN_W * T.r / WHEEL_R) * dt;

  // --- ゆれる: 少しずつ、両ごとにずらし ---
  for (let i = 0; i < V.cars.length; i++) {
    const b = V.cars[i].bodyGrp;
    b.position.y = Math.sin(now * 9 + i * 1.3) * 0.035;
    b.rotation.z = Math.sin(now * 7.5 + i * 2.1) * 0.05;
    b.rotation.x = Math.sin(now * 8.2 + i * 0.7) * 0.03;
  }

  // --- 火花 (黄): 先頭の車輪のふれから、後ろへはねる ---
  F.sparkT += dt;
  const hx = T.x + Math.cos(T.a) * T.r, hz = T.z + Math.sin(T.a) * T.r;
  while (F.sparkT >= SPARK_EVERY) {
    F.sparkT -= SPARK_EVERY;
    const bx = Math.sin(T.a), bz = -Math.cos(T.a);   // 後ろ向き
    spawn(F.sparkA,
      hx + (Math.random() - 0.5) * 0.6, 0.12, hz + (Math.random() - 0.5) * 0.6,
      bx * (2 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      1.5 + Math.random() * 2,
      bz * (2 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      0.25 + Math.random() * 0.15);
  }

  // --- 土けむり: 各両の後ろに、ふわっと ---
  F.dustT += dt;
  while (F.dustT >= DUST_EVERY) {
    F.dustT -= DUST_EVERY;
    const i = Math.floor(Math.random() * V.cars.length);
    const ang = T.a - 0.26 * i;
    const cx = T.x + Math.cos(ang) * T.r, cz = T.z + Math.sin(ang) * T.r;
    const bx = Math.sin(ang), bz = -Math.cos(ang);
    spawn(F.dustA, cx + bx * 0.9, 0.25, cz + bz * 0.9,
      bx * 0.6 + (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.4,
      bz * 0.6 + (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.2);
  }

  // --- 当たり: 車のそばの敵が無くなると、ぽんっ (上へ飛んで、直る) ---
  const es = sim.enemies;
  for (let i = 0; i < V.cars.length; i++) {
    const ang = T.a - 0.26 * i;
    const cx = T.x + Math.cos(ang) * T.r, cz = T.z + Math.sin(ang) * T.r;
    for (let j = 0; j < es.length; j++) {
      const e = es[j];
      const dx = e.x - cx, dz = e.z - cz;
      if (dx * dx + dz * dz <= 3.24) F.seen.set(e.id, e);   // 1.8 メートル以内
    }
  }
  for (const id of F.seen.keys()) {
    const e = F.seen.get(id);
    if (es.indexOf(e) < 0) {
      F.seen.delete(id);
      spawn(F.starA, e.x, 0.4, e.z, 0, 5.2, 0, PON_LIFE);
      spawn(F.ringA, e.x, 0.07, e.z, 0, 0, 0, RING_LIFE);
    }
  }
  return tickParts(F, dt, now);
}

// 粒の動き (火花・土けむり・星・輪)。毎コマ、全部の粒の行列を更新する。
function tickParts(F, dt, now) {
  for (let i = 0; i < F.sparkA.length; i++) {
    const p = F.sparkA[i];
    if (!p.on) { hide(F.sparks, i); continue; }
    p.t += dt;
    if (p.t >= p.life) { p.on = false; hide(F.sparks, i); continue; }
    p.vy -= 9.8 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    if (p.y < 0.05) { p.y = 0.05; p.vy = 0; }
    put(F.sparks, i, p.x, p.y, p.z, 1 - p.t / p.life, 0);
  }
  F.sparks.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < F.dustA.length; i++) {
    const p = F.dustA[i];
    if (!p.on) { hide(F.dust, i); continue; }
    p.t += dt;
    if (p.t >= p.life) { p.on = false; hide(F.dust, i); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const k = p.t / p.life;
    let s = 0.5 + k * 0.9;
    if (k > 0.6) s *= 1 - (k - 0.6) / 0.4;
    put(F.dust, i, p.x, p.y, p.z, s, 0);
  }
  F.dust.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < F.starA.length; i++) {
    const p = F.starA[i];
    if (!p.on) { hide(F.stars, i); continue; }
    p.t += dt;
    if (p.t >= p.life) { p.on = false; hide(F.stars, i); continue; }
    p.y += p.vy * dt; p.vy -= 6 * dt;
    const k = p.t / p.life;
    let s = k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85;
    put(F.stars, i, p.x, p.y, p.z, Math.max(0.01, s), now * 6);
  }
  F.stars.instanceMatrix.needsUpdate = true;
  for (let i = 0; i < F.ringA.length; i++) {
    const p = F.ringA[i];
    if (!p.on) { hide(F.rings, i); continue; }
    p.t += dt;
    if (p.t >= p.life) { p.on = false; hide(F.rings, i); continue; }
    const k = p.t / p.life;
    let s = 0.5 + k * 3;
    if (k > 0.6) s *= 1 - (k - 0.6) / 0.4;
    put(F.rings, i, p.x, p.y, p.z, Math.max(0.01, s), 0);
  }
  F.rings.instanceMatrix.needsUpdate = true;
}
