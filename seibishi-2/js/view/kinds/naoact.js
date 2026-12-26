// ナオの動き (078): 一輪車ですいーっと動く・逃げる・直している・海へ落ちる時。
// js/view/kinds/nao.js が毎コマ呼ぶ (毎コマ新品の物を作らない)。
//   動き: 進む向きへ 8 度かたむく (すいーっと)。頭の葉はゆれる。
//   目: にっこりの ⌒ とまるい目を 2 秒ごとに変える。
//   逃げる時 (主人公と 6 より近い): 両手を上げて、汗の粒 2 つ。
//   直している時 (e.link != 0): 右手のスパナをくるくる回す。
//   緑の線 (e.link): ナオから相手まで、床から 0.8 の高さにすける緑の帯 (はば 0.14・
//     濃さ 60%)。上を、小さな白い葉が 1 秒 2 個、相手へ流れる。相手の足もとに
//     うすい緑の輪 (濃さ 35%)。線は 6 本まで (1 つの形にまとめる)。
import * as THREE from 'three';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';
import { D } from './naoparts.js';

const P = 8 * D;                 // 進む向きへの かたむき (8 度)
const COS_P = Math.cos(P), SIN_P = Math.sin(P);

// id ごとのばらつき (koro.js と同じ: 大きさと動きのテンポ)。決定的で毎コマ同じ。
const V = { s: 1, w: 1, y: 0, a: 0 };
function vary(e) {
  let t = (Math.imul(e.id + 1, 2654435761) >>> 0);
  t = (t ^ (t >>> 13)) >>> 0;
  const a = (t % 997) / 997;
  t = (Math.imul(t ^ 0x9e3779b9, 668265263) >>> 0);
  t = (t ^ (t >>> 16)) >>> 0;
  const b = (t % 997) / 997;
  t = (Math.imul(t ^ 0x85ebca6b, 27987961) >>> 0);
  t = (t ^ (t >>> 15)) >>> 0;
  const c = (t % 997) / 997;
  V.s = 0.90 + 0.20 * a;
  V.w = 0.8 + 0.4 * b;
  V.y = (a - 0.5) * 0.24;
  V.a = c;
  return V;
}

// 進む向き (yaw) の追踪。前のコマの場所と、進む角を id ごちに覚えておく。
// (sim は向きを持たない為、絵の側だけで確かめる。毎コマ新品の物を作らない。)
const YAW = new Map();
function trackYaw(e, sim) {
  let st = YAW.get(e.id);
  if (st == null) {
    if (YAW.size > 64) YAW.clear();   // 長い回の覚えをかたづけ (絵だけ)
    st = { x: e.x, z: e.z, yaw: Math.atan2(sim.player.x - e.x, sim.player.z - e.z) };
    YAW.set(e.id, st);
    return st;
  }
  const dx = e.x - st.x, dz = e.z - st.z;
  if (dx * dx + dz * dz > 1e-6) {
    const ty = Math.atan2(dx, dz);
    let dy = ty - st.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    st.yaw += dy * 0.25;
  }
  st.x = e.x; st.z = e.z;
  return st;
}

// 体の local (lx, ly, lz) → 世界 (かたむき P → yaw → e.r を掛ける)。
const _o1 = { x: 0, y: 0, z: 0 };
const _o2 = { x: 0, y: 0, z: 0 };
const _o3 = { x: 0, y: 0, z: 0 };
function bodyPoint(e, yaw, s, bob, lx, ly, lz, out) {
  const y1 = ly * COS_P - lz * SIN_P;
  const z1 = ly * SIN_P + lz * COS_P;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  out.x = e.x + (lx * cy + z1 * sy) * s;
  out.y = bob + y1 * s;
  out.z = e.z + (-lx * sy + z1 * cy) * s;
}

// 腕の先 (手) の場所。肩 sh から、腕の角 (thp・thr) と体の yaw で出す。
function handPoint(sh, thp, thr, yaw, s, out) {
  const c = 0.56 * Math.cos(thr);
  const hx = 0.56 * Math.sin(thr);
  const hy = -c * Math.cos(thp);
  const hz = -c * Math.sin(thp);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  out.x = sh.x + (hx * cy + hz * sy) * s;
  out.y = sh.y + hy * s;
  out.z = sh.z + (-hx * sy + hz * cy) * s;
}

// id で敵を探す (索引ループ。居なくなったら null)。
function findById(es, id) {
  for (let i = 0; i < es.length; i++) if (es[i].id === id) return es[i];
  return null;
}

// 緑の線と、流れる葉と、足もとの輪 (nao.js の束が毎コマ begin/end する)。
const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
const _c = new THREE.Color();
function drawLink(b, e, now, sim, s) {
  const t = findById(sim.enemies, e.link);
  if (t == null || t.hp <= 0) return;
  const dx = t.x - e.x, dz = t.z - e.z;
  const len = Math.hypot(dx, dz);
  if (len < 0.05) return;
  const yaw = Math.atan2(dx, dz);
  // 帯 (床から 0.8。すける緑。ゆらめきは明るさの脈動)。
  const im = b.linkIM;
  if (im.count < im.instanceMatrix.count) {
    _e.set(0, yaw, 0); _q.setFromEuler(_e);
    _p.set((e.x + t.x) / 2, 0.8, (e.z + t.z) / 2);
    _s.set(1, 1, len);
    _m.compose(_p, _q, _s);
    im.setMatrixAt(im.count, _m);
    const k = 0.85 + 0.15 * Math.sin(now * 5 + e.id * 2.1);
    _c.setRGB(k, k, k);
    im.setColorAt(im.count, _c);
    im.count++;
  }
  // 相手の足もとのうすい緑の輪 (濃さ 35%)。
  const rm = b.ringIM;
  if (rm.count < rm.instanceMatrix.count) {
    const rs = t.r * 2;
    _e.set(0, 0, 0); _q.setFromEuler(_e);
    _p.set(t.x, 0.06, t.z);
    _s.set(rs, rs, rs);
    _m.compose(_p, _q, _s);
    rm.setMatrixAt(rm.count, _m);
    rm.count++;
  }
  // 小さな白い葉 2 枚 (1 秒 2 個が相手へ流れる。端では小さくなる)。
  for (let k = 0; k < 2; k++) {
    const u = (now + k * 0.5) % 1;
    const f = 0.3 + 0.7 * Math.sin(u * Math.PI);
    b.leaf.put(e.x + dx * u, 0.84, e.z + dz * u, yaw + u * 6, 0, 0,
      s * f, s * f, s * f, 0, 1);
  }
}

export function drawNao(b, e, now, sim) {
  vary(e);
  const hit = e.hitT > 0;
  const s = e.r * V.s * (hit ? 1.12 : 1);
  const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
  const tint = 0.94 + 0.12 * V.a;
  const yaw = trackYaw(e, sim).yaw;
  const p = sim.player;
  const flee = Math.hypot(p.x - e.x, p.z - e.z) < 6;
  const heal = e.link != 0;
  // すいーっと動く: 上下 0.04 と、ゆるい よれ (左右 0.05 ラジアン)。
  const bob = Math.abs(Math.sin(now * 5 * V.w + e.id)) * 0.04 * s;
  const roll = Math.sin(now * 3.1 + e.id * 1.3) * 0.05;
  b.body.put(e.x, bob, e.z, yaw, P, roll, s, s, s, flash, tint);
  // 顔の板: まるい目と にっこりの ⌒ を 2 秒ごとに変える。
  const faceB = ((Math.floor(now / 2) + e.id) & 1) === 1 ? b.faceR : b.faceS;
  faceB.put(e.x, bob, e.z, yaw, P, roll, s, s, s, flash, tint);
  // 頭の葉 2 枚 (外へ 30 度。歩くとゆれる)。
  const sway = Math.sin(now * 5.5 + e.id) * 0.13;
  bodyPoint(e, yaw, s, bob, -0.16, 2.02, 0, _o1);
  b.headleaf.put(_o1.x, _o1.y, _o1.z, yaw, P, 30 * D + sway, s, s, s, flash, tint);
  bodyPoint(e, yaw, s, bob, 0.16, 2.02, 0, _o2);
  b.headleaf.put(_o2.x, _o2.y, _o2.z, yaw, P, -30 * D + sway, s, s, s, flash, tint);
  // 腕 2 本 (逃げる時は両手を上げる。直している時は右手を前に)。
  const aL = flee ? -2.5 : -0.35;
  const aR = flee ? -2.5 : (heal ? -1.1 : -0.35);
  const rL = flee ? -0.25 : -0.10;
  const rR = flee ? 0.25 : 0.10;
  bodyPoint(e, yaw, s, bob, -0.86, 0.96, 0.20, _o1);
  b.arms.put(_o1.x, _o1.y, _o1.z, yaw, aL, rL, s, s, s, flash, tint);
  bodyPoint(e, yaw, s, bob, 0.86, 0.96, 0.20, _o2);
  b.arms.put(_o2.x, _o2.y, _o2.z, yaw, aR, rR, s, s, s, flash, tint);
  // スパナ (右手に。直している時はくるくる回す)。
  handPoint(_o2, aR, rR, yaw, s, _o3);
  const spin = heal ? now * 9 : 0;
  b.wrench.put(_o3.x, _o3.y, _o3.z, yaw, aR, rR + spin, s, s, s, flash, tint);
  // 汗の粒 2 つ (逃げる時)。
  if (flee) {
    const dy = Math.sin(now * 8 + e.id) * 0.05 * s;
    bodyPoint(e, yaw, s, bob, -0.60, 1.70, 0.10, _o1);
    b.sweat.put(_o1.x, _o1.y + dy, _o1.z, yaw, 0, 0, s, s, s, 0, 1);
    bodyPoint(e, yaw, s, bob, 0.60, 1.70, 0.10, _o2);
    b.sweat.put(_o2.x, _o2.y - dy, _o2.z, yaw, 0, 0, s, s, s, 0, 1);
  }
  // 頭のねじ (0, 1.94, 0.10)・大きさ 0.34 (金)。
  const lift = boltLift(now, e, 0.34 * s);
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  putBolt(b.bolt, e.x + 0.10 * sy * s, 1.94 * s + lift, e.z + 0.10 * cy * s,
    yaw, 0, 0, 0.34 * s, now * BOLT_SPIN);
  // 緑の線 (直している敵へ)。
  if (e.link) drawLink(b, e, now, sim, s);
}

// 051l: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
//   体と顔の板が、くるくる回りながら落ちる。
export function fallNao(b, x, y, z, yaw, pitch, roll, r, now) {
  b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
  b.faceR.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
}
