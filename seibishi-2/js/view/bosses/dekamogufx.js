// でかモグの粒と effect (082): pop の土けむり・床のねじ・白い輪、dive の入りの
// 白い風と木の葉、under の送風口の橙の光・細い風・のぞくドリルの先。
// js/view/bosses/dekamoguact.js が 1 コマごとに呼ぶ。毎コマ新品の物は作らない。
import * as THREE from 'three';
import { TAU } from './dekamoguparts.js';

const _p = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _m = new THREE.Matrix4();
const _e = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

// instanced の 1 番地へ (yaw だけ回す)。
function put(im, i, x, y, z, sx, sy, sz, yaw) {
  _q.setFromAxisAngle(_up, yaw || 0);
  _p.set(x, y, z);
  _s.set(sx, sy, sz);
  _m.compose(_p, _q, _s);
  im.setMatrixAt(i, _m);
}

// 粒 1 個分 (空いていれば作り、無ければ作らない)。
function take(arr, now) {
  for (let i = 0; i < arr.length; i++) {
    const p = arr[i];
    if (p.t0 < 0 || p.t0 > now - p.life) return p;
  }
  return null;
}

// pop の着地: 土けむり 12 + 床のねじ 6 本 + 白い輪 2 本 (輪は landT から)。
export function landFx(b, e, now) {
  b.landT = now;
  b.ringR = e.r; b.ringX = e.x; b.ringZ = e.z;
  for (let i = 0; i < 12; i++) {
    const p = take(b.dust, now);
    if (p == null) break;
    const a = (i / 12) * TAU;
    const sp = (1.4 + (i % 3) * 0.5) * e.r;
    p.t0 = now;
    p.x = e.x + Math.cos(a) * 0.5 * e.r; p.y = 0.15 * e.r; p.z = e.z + Math.sin(a) * 0.5 * e.r;
    p.vx = Math.cos(a) * sp; p.vy = 0.9 + (i % 3) * 0.3; p.vz = Math.sin(a) * sp;
    p.sz = 0.30 * e.r; p.life = 0.55 + (i % 3) * 0.1;
  }
  for (let i = 0; i < 6; i++) {
    const p = take(b.screw, now);
    if (p == null) break;
    const a = (i / 6) * TAU + 0.4;
    p.t0 = now;
    p.x = e.x + Math.cos(a) * 1.2 * e.r; p.z = e.z + Math.sin(a) * 1.2 * e.r;
    p.vy = 4.5 + (i % 3); p.a = a;
  }
}

export function dustTick(b, now) {
  let n = 0;
  for (let i = 0; i < b.dust.length; i++) {
    const p = b.dust[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > p.life) continue;
    const u = age / p.life;
    const s = p.sz * (1 + u * 1.2) * (1 - u * 0.3);
    put(b.dustIM, n, p.x + p.vx * age, p.y + p.vy * age, p.z + p.vz * age, s, s, s, 0);
    n++;
  }
  b.dustIM.count = n;
  b.dustIM.instanceMatrix.needsUpdate = true;
}

// 床のねじ (pop の着地で 6 本がはねて、しずむ)。
export function screwTick(b, now) {
  for (let i = 0; i < b.screw.length; i++) {
    const p = b.screw[i];
    const m = b.screws[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > 1.1) { m.visible = false; continue; }
    let y = 0.16 + p.vy * age - 12 * age * age;
    if (y < 0.16) y = 0.16;
    m.visible = true;
    m.position.set(p.x, y, p.z);
    m.rotation.set(0.4, p.a + age * 9, 0.3);
  }
}

// pop の白い輪 2 本 (landT から 0.12 秒ずつずれ、0.5 秒で消える)。
export function ringTick(b, now) {
  if (b.landT < 0) return;
  let any = false;
  for (let i = 0; i < 2; i++) {
    const t = now - b.landT - i * 0.12;
    const m = b.rings[i];
    if (t < 0 || t > 0.5) { m.visible = false; continue; }
    any = true;
    const u = t / 0.5;
    const s = b.ringR * (0.5 + 2.5 * u);
    m.visible = true;
    m.position.set(b.ringX, 0.04, b.ringZ);
    m.scale.set(s, s, 1);
    m.material.opacity = 0.85 * (1 - u);
  }
  if (!any) b.landT = -1;
}

// dive の入り: 羽根の輪から白い風 12 と木の葉 8。
export function burstEntry(b, e, now) {
  for (let i = 0; i < 12; i++) {
    const p = take(b.wind, now);
    if (p == null) break;
    p.t0 = now; p.x = e.x; p.y = 0.3; p.z = e.z;
    p.a = (i / 12) * TAU; p.sp = (3.0 + (i % 3) * 0.8) * e.r * 0.6; p.life = 0.45;
  }
  for (let i = 0; i < 8; i++) {
    const p = take(b.leaf, now);
    if (p == null) break;
    const a = (i / 8) * TAU + 0.3;
    p.t0 = now; p.x = e.x; p.y = 0.4; p.z = e.z;
    p.vx = Math.cos(a) * (1.6 + (i % 3) * 0.5); p.vy = 3.2 + (i % 2);
    p.vz = Math.sin(a) * (1.6 + (i % 3) * 0.5); p.a = a; p.life = 0.9;
  }
}

export function windTick(b, now) {
  let n = 0;
  for (let i = 0; i < b.wind.length; i++) {
    const p = b.wind[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > p.life) continue;
    const u = age / p.life;
    const d = p.sp * age;
    put(b.windIM, n, p.x + Math.cos(p.a) * d, p.y + u * 0.4, p.z + Math.sin(p.a) * d,
      1 - u * 0.5, 1, 1, -p.a);
    n++;
  }
  b.windIM.count = n;
  b.windIM.instanceMatrix.needsUpdate = true;
}

export function leafTick(b, now) {
  let n = 0;
  for (let i = 0; i < b.leaf.length; i++) {
    const p = b.leaf[i];
    const age = now - p.t0;
    if (p.t0 < 0 || age > p.life) continue;
    const u = age / p.life;
    const y = p.y + p.vy * age - 6 * age * age;
    _e.set(p.a + age * 5, p.a, age * 3);
    _q.setFromEuler(_e);
    _p.set(p.x + p.vx * age, Math.max(0.05, y), p.z + p.vz * age);
    _s.setScalar(1 - u * 0.4);
    _m.compose(_p, _q, _s);
    b.leafIM.setMatrixAt(n, _m);
    n++;
  }
  b.leafIM.count = n;
  b.leafIM.instanceMatrix.needsUpdate = true;
}

// under: 飛び出す送風口 (e.to) の橙の光・細い風・のぞくドリルの先 3 回。
export function ventTick(b, e, stT, now) {
  const f = e.to;
  if (f == null) {
    b.ventGlow.visible = false;
    b.ventWindIM.count = 0;
    b.peek.visible = false;
    return;
  }
  // だんだん明るい橙に光る (underT 1.6 秒で満ちる)。
  const u = Math.min(1, stT / 1.6);
  b.ventGlow.visible = true;
  b.ventGlow.position.set(f.x, 0.06, f.z);
  b.ventGlow.material.opacity = 0.10 + 0.50 * u;
  const gs = 1 + 0.08 * Math.sin(now * 6);
  b.ventGlow.scale.set(gs, gs, 1);
  // 下から細い風 (8 本がのぼる)。
  let n = 0;
  for (let i = 0; i < 8; i++) {
    const ph = (now * 0.9 + i / 8) % 1;
    const a = (i / 8) * TAU;
    const rr = 0.5 + (i % 3) * 0.45;
    put(b.ventWindIM, n, f.x + Math.cos(a) * rr, 0.1 + ph * 2.4, f.z + Math.sin(a) * rr,
      1, 0.6 + ph, 1, 0);
    n++;
  }
  b.ventWindIM.count = n;
  b.ventWindIM.instanceMatrix.needsUpdate = true;
  // ドリルの先が 3 回のぞく (1.6 秒を 3 等分)。
  const cyc = 1.6 / 3;
  const ph = (stT % cyc) / cyc;
  if (ph < 0.55) {
    const y = 0.85 * e.r * Math.sin(Math.PI * ph / 0.55);
    b.peek.visible = true;
    b.peek.position.set(f.x, y - 0.15, f.z);
    b.peek.rotation.set(-Math.PI / 2, 0, Math.sin(now * 10) * 0.2);
    b.peek.scale.setScalar(e.r);
  } else {
    b.peek.visible = false;
  }
}
