// でかタテの動き (080): 1 コマごとの絵 (js/view/bosses/dekatate.js が呼ぶ)。
//   歩く … 盾を前に、どすん、どすん (体が上下にゆれる・横に slightly)。
//   aim … 盾を両手で頭の上まで持ち上げて、前へ傾く (うでの動きは shieldG の子)。
//   stuck … 盾が前へ 25 度たおれ、下の 0.3 が床にうまる。刺さった刻みに
//     床のひび 8 本・白い輪・土けむり。いる間、黄色い光 (1 秒に 1 回) と汗の粒。
//   push … 前かがみで走る (後ろに土けむりと白いすじ)。
//   guardT … 盾が 0.06 引っこみ、六角の輪と火花 3 つ (盾の前の当たった所)。
// 当たった時: 体の色を 1.15 倍に明るくする (1 秒に 3 回まで)。
import * as THREE from 'three';
import { TAU, D, C_GEAR } from './dekatateparts.js';

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();

// instanced の 1 番地へ (yaw だけ回す)。
function put(im, i, x, y, z, sx, sy, sz, yaw) {
  _q.setFromAxisAngle(_up, yaw || 0);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  im.setMatrixAt(i, _m);
}
const _up = new THREE.Vector3(0, 1, 0);

// 土けむりの粒 1 個 (空いていれば作り、無ければ作らない)。
function spawnDust(b, x, y, z, vx, vy, vz, now, sz, life) {
  const d = b.dust;
  for (let i = 0; i < d.length; i++) {
    const p = d[i];
    if (p.t0 >= 0 && now - p.t0 < p.life) continue;
    p.t0 = now; p.x = x; p.y = y; p.z = z;
    p.vx = vx; p.vy = vy; p.vz = vz;
    p.sz = sz; p.life = life;
    return;
  }
}

// 刺さった刻みの土けむり 8 個 (角は now から決める。Math.random は無い)。
function burstDust(b, x, z, r, now) {
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + ((now * 7 + i * 0.37) % 1) * 0.6;
    const sp = (1.2 + ((now * 3 + i) % 1) * 1.2) * r;
    spawnDust(b, x + Math.cos(a) * 0.4 * r, 0.15 * r, z + Math.sin(a) * 0.4 * r,
      Math.cos(a) * sp, 0.8 + ((i % 3) * 0.3), Math.sin(a) * sp,
      now, 0.30 * r, 0.55 + (i % 3) * 0.1);
  }
}

// 土けむりの更新 (古い粒は消え、新しい粒は大きく)。
function dustTick(b, now) {
  let n = 0;
  const d = b.dust;
  for (let i = 0; i < d.length; i++) {
    const p = d[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > p.life) continue;
    const u = age / p.life;
    const s = p.sz * (1 + u * 1.2) * (1 - u * 0.3);
    put(b.dustIM, n, p.x + p.vx * age, p.y + p.vy * age, p.z + p.vz * age,
      s, s, s, 0);
    n++;
  }
  b.dustIM.count = n;
  b.dustIM.instanceMatrix.needsUpdate = true;
}

// push の後ろの白いすじ 1 本。
function spawnStreak(b, x, z, yaw, now) {
  const d = b.streak;
  for (let i = 0; i < d.length; i++) {
    const p = d[i];
    if (p.t0 >= 0 && now - p.t0 < p.life) continue;
    p.t0 = now; p.x = x; p.z = z; p.yaw = yaw; p.life = 0.5;
    return;
  }
}

function streakTick(b, now) {
  let n = 0;
  const d = b.streak;
  for (let i = 0; i < d.length; i++) {
    const p = d[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > p.life) continue;
    const u = age / p.life;
    const s = (1 - u * 0.6) * (0.6 + u);
    put(b.streakIM, n, p.x, 0.05, p.z, s, 1, 1 - u * 0.5, p.yaw);
    n++;
  }
  b.streakIM.count = n;
  b.streakIM.instanceMatrix.needsUpdate = true;
}

// stuck の時のは汗の粒 3 つ (頭の上から じわっと。毎コマ now から決まる)。
function sweatTick(b, e, now) {
  const r = e.r;
  for (let i = 0; i < 3; i++) {
    const ph = (now * 1.4 + i * 0.37) % 1;
    const side = i === 1 ? -1 : 1;
    const s = 0.30 * r * (1 - 0.4 * ph);
    put(b.sweatIM, i,
      e.x + side * (0.35 + 0.45 * ph) * r,
      (1.95 + 0.55 * Math.sin(Math.PI * ph)) * r,
      e.z + 0.25 * r,
      s, s, s, 0);
  }
  b.sweatIM.count = 3;
  b.sweatIM.instanceMatrix.needsUpdate = true;
}

export function drawDekatate(b, e, now, sim) {
  if (!b.seen) { b.seen = true; b.t0 = now; b.dying = false; }
  const r = e.r;
  const root = b.root;
  root.visible = true;
  root.position.set(e.x, 0, e.z);
  const face = e.face != null ? e.face : 0;
  const yaw = Math.PI / 2 - face;
  root.rotation.set(0, yaw, 0);
  root.scale.set(r, r, r);

  const st = e.st || 'walk';
  const stT = e.stT || 0;
  const gt = e.guardT > 0 ? e.guardT : 0;

  // --- 体のゆれと前かがみ ---
  let bob = 0, roll = 0, lean = 0;
  if (st === 'walk') {
    // どすん、どすん (1 歩 0.68 秒)。
    const p = now * 4.6;
    bob = Math.abs(Math.sin(p)) * 0.10;
    roll = Math.sin(p) * 0.04;
  } else if (st === 'aim') {
    lean = 0.15 * Math.min(1, stT / 1.0);
  } else if (st === 'stuck') {
    lean = 0.10;
  } else if (st === 'push') {
    if (stT > 0.8) {
      const p = now * 9;
      bob = Math.abs(Math.sin(p)) * 0.07;
      lean = 0.28;
    } else {
      lean = 0.28 * (stT / 0.8);
    }
  }
  b.bodyG.position.y = bob;
  b.bodyG.rotation.set(lean, 0, roll);

  // --- 大盾 (休みの位置 (0, 0.86, 0.92)) ---
  let sy = 0.86, sz = 0.92, srot = 0;
  if (st === 'aim') {
    // 頭の上まで持ち上げて、前へ傾く。
    const u = Math.min(1, stT / 1.0);
    const eu = u * u * (3 - 2 * u);
    sy = 0.86 + (2.05 - 0.86) * eu;
    sz = 0.92 + (0.30 - 0.92) * eu;
    srot = 0.25 * eu;
  } else if (st === 'stuck') {
    // 前へ 25 度たおれ、下の 0.3 が床にうまる。うんうんと引っぱって。
    const u = Math.min(1, stT / 0.15);
    sy = 0.86 - 0.30 * u;
    srot = 25 * D * u;
    if (stT > 0.15) srot += Math.sin(now * 10) * 1.2 * D;
  } else if (st === 'push' && stT > 0.8) {
    sz = 1.02;   // 走る時は盾を少し前へ。
  }
  if (gt > 0 && st !== 'stuck') sz -= (gt / 0.12) * 0.06;   // 盾が 0.06 引っこみ
  b.shieldG.position.set(0, sy, sz);
  b.shieldG.rotation.x = srot;

  // --- 頭のねじ (回って浮く) ---
  b.boltSpin.rotation.y = now * TAU * 0.9;
  b.boltTilt.position.y = 1.96 + Math.sin(now * 2.2) * 0.06;

  // --- stuck: 床のひび・白い輪・土けむり・汗・黄色い光 ---
  if (st === 'stuck') {
    if (b.prevSt !== 'stuck') burstDust(b, e.x, e.z, r, now);
    b.crack.visible = true;
    b.crack.position.set(e.x, 0, e.z);
    const cu = Math.min(1, stT / 0.12);
    b.crack.scale.set(cu, 1, cu);
    if (stT < 0.45) {
      const u = stT / 0.45;
      b.ring.visible = true;
      b.ring.position.set(e.x, 0.04, e.z);
      const rs = r * (0.5 + 2.0 * u);
      b.ring.scale.set(rs, rs, 1);
      b.ring.material.opacity = 0.85 * (1 - u);
    } else {
      b.ring.visible = false;
    }
    sweatTick(b, e, now);
    // 体の後ろと頭が黄色くふわっと光る (1 秒に 1 回)。
    b.glow.visible = true;
    b.glow.material.opacity = 0.18 + 0.30 * (0.5 + 0.5 * Math.sin(now * TAU));
  } else {
    b.crack.visible = false;
    b.ring.visible = false;
    if (b.sweatIM.count !== 0) b.sweatIM.count = 0;
    if (b.glow.visible) b.glow.visible = false;
  }

  // --- push: 後ろに土けむりと白いすじ (0.08 秒ごと) ---
  if (st === 'push' && stT > 0.8) {
    const n = Math.floor(now / 0.08);
    if (n !== b.dustN) {
      b.dustN = n;
      const fx = e.dx != null ? e.dx : Math.cos(face);
      const fz = e.dz != null ? e.dz : Math.sin(face);
      const bx = e.x - fx * 1.1 * r, bz = e.z - fz * 1.1 * r;
      spawnDust(b, bx, 0.25 * r, bz, -fx * 0.6 * r, 0.7, -fz * 0.6 * r,
        now, 0.26 * r, 0.5);
      spawnStreak(b, bx, bz, Math.atan2(-fz, fx), now);
    }
  } else {
    b.dustN = -1;
  }

  // --- guardT: 盾の前の六角の輪と火花 3 つ ---
  if (gt > 0 && st !== 'stuck') {
    const u = 1 - gt / 0.12;
    const fx = Math.cos(face), fz = Math.sin(face);
    const ix = e.x + fx * 1.15 * r;
    const iz = e.z + fz * 1.15 * r;
    const iy = (sy + bob) * r;
    b.ringFx.visible = true;
    b.ringFx.position.set(ix, iy, iz);
    b.ringFx.rotation.set(0, yaw, 0);
    const rs = r * (0.5 + 0.7 * u);
    b.ringFx.scale.set(rs, rs, 1);
    b.ringFx.material.opacity = 0.9 * (1 - u);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * (TAU / 3);
      const d = (0.2 + 0.6 * u) * r;
      const m = b.sparks[i];
      m.visible = true;
      m.position.set(ix - fz * Math.cos(a) * d, iy + Math.sin(a) * d,
        iz + fx * Math.cos(a) * d);
      const ss = r * 0.14 * (1 - 0.5 * u);
      m.scale.set(ss, ss, ss);
    }
  } else if (b.ringFx.visible) {
    b.ringFx.visible = false;
    for (let i = 0; i < 3; i++) b.sparks[i].visible = false;
  }

  // --- 当たった時: 体の色を 1.15 倍に (1 秒に 3 回まで) ---
  if (e.hitT > 0 && now - b.lastFlash > 1 / 3) {
    b.lastFlash = now;
    b.flashUntil = now + 0.08;
  }
  b.mat.color.setScalar(now < b.flashUntil ? 1.15 : 1);

  dustTick(b, now);
  streakTick(b, now);
  b.prevSt = st;
}

// 隠す (次に出た時は全部元に戻る)。
export function hideDekatate(b) {
  const root = b.root;
  root.visible = false;
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.scale.set(1, 1, 1);
  b.bodyG.position.y = 0;
  b.bodyG.rotation.set(0, 0, 0);
  b.shieldG.position.set(0, 0.86, 0.92);
  b.shieldG.rotation.set(0, 0, 0);
  b.face.visible = true;
  b.happy.visible = false;
  b.glow.visible = false;
  b.boltTilt.visible = true;
  b.boltTilt.position.y = 1.96;
  b.flyTilt.visible = false;
  b.crack.visible = false;
  b.ring.visible = false;
  b.ringFx.visible = false;
  for (let i = 0; i < 3; i++) b.sparks[i].visible = false;
  b.starW.visible = false;
  b.starY.visible = false;
  for (let i = 0; i < b.conf.length; i++) b.conf[i].visible = false;
  b.dustIM.count = 0;
  b.streakIM.count = 0;
  b.sweatIM.count = 0;
  for (let i = 0; i < b.dust.length; i++) b.dust[i].t0 = -1;
  for (let i = 0; i < b.streak.length; i++) b.streak[i].t0 = -1;
  b.gear.material.color.setHex(C_GEAR);
  b.mat.color.setScalar(1);
  b.seen = false;
  b.dying = false;
  b.happyOn = false;
  b.prevSt = 'walk';
  b.dustN = -1;
  b.flashUntil = 0;
  b.lastFlash = -1;
}
