// タテの動き (076): 歩き・盾で受けた時・当たった時・海へ落ちる時。
// js/view/kinds/tate.js が毎コマ呼ぶ (毎コマ新品の物を作らない)。
//   歩き = 盾を前に、のしのし (上下 0.05・左右に 4 度)。
//   盾で受けた時 (e.guardT > 0) = 盾が後ろへ 0.12 引っこみ、受けた所に
//     白と水色の小さな六角の輪と、火花 3 つ (黄)。
//   後ろから当たった時 = ほかの敵と同じ光り方 (hitFlash)。
//   直った絵 (にっこりの体と飛び去る盾) は js/view/fixed.js が描く。
import * as THREE from 'three';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';
import { D } from './tateparts.js';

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
  V.s = 0.84 + 0.32 * a;
  V.w = 0.8 + 0.4 * b;
  V.y = (a - 0.5) * 0.24;
  V.a = c;
  return V;
}

// 輪と火花の色 (build の時に 1 つだけ作り、毎コマ使い回す)。
const C_WHITE = new THREE.Color(0xffffff);
const C_CYAN = new THREE.Color(0x9fe8ff);
const C_YEL = new THREE.Color(0xffd02e);

export function drawTate(b, e, now, sim) {
  vary(e);
  const hit = e.hitT > 0;
  const s = e.r * V.s * (hit ? 1.15 : 1);
  const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
  const tint = 0.94 + 0.12 * V.a;
  // 向き: e.face は (x, z) の角 (盾の向き)。前は +z の向き (yaw) へ替える。
  const face = e.face != null ? e.face : 0;
  const yaw = Math.PI / 2 - face;
  const fx = Math.cos(face), fz = Math.sin(face);
  // 歩き: のしのし (上下 0.05・左右に 4 度)。足は床についたまま。
  const p = now * 4.2 * V.w + e.id;
  const sp = Math.sin(p);
  const bob = Math.abs(sp) * 0.05 * e.r;
  const roll = sp * 4 * D;
  b.body.put(e.x, bob, e.z, yaw, 0, roll, s, s, s, flash, tint);
  b.feet.put(e.x, 0, e.z, yaw, 0, 0, s, s, s, flash, tint);
  // 盾: 体を前に。盾で受けた時 (guardT) は後ろへ 0.12 引っこむ (_guardT が 0 へ)。
  const gt = e.guardT > 0 ? e.guardT : 0;
  const pull = gt * s;
  b.shield.put(e.x - fx * pull, bob, e.z - fz * pull, yaw, 0, roll, s, s, s, flash, tint);
  // 盾で受けた時: 受けた所に、白と水色の小さな六角の輪と、火花 3 つ (黄)。
  if (gt > 0) {
    const u = 1 - gt / 0.12;                    // 0 → 1 (0.12 秒)
    const ix = e.x + fx * 0.95 * s;
    const iy = bob + 0.72 * s;
    const iz = e.z + fz * 0.95 * s;
    // 輪 2 つ (白が内・水色が外。広がって消える)。
    const rw = s * (0.22 + 0.50 * u);
    const rc = s * (0.30 + 0.68 * u);
    b.ring.put(ix, iy, iz, yaw, 0, 0, rw, rw, rw, 0, 1, C_WHITE);
    b.ring.put(ix, iy, iz, yaw, 0, 0, rc, rc, rc, 0, 1, C_CYAN);
    // 火花 3 つ: 輪の面の中を 120 度ずつ隔てて外へ飛び、小さくなる。
    const d = (0.15 + 0.55 * u) * s;
    const ss = s * 0.12 * (1 - 0.6 * u);
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + i * (Math.PI * 2 / 3);
      const ca = Math.cos(a) * d;
      const sa = Math.sin(a) * d;
      b.spark.put(ix - fz * ca, iy + sa, iz + fx * ca,
        yaw, 0, 0, ss, ss, ss, 0, 1, C_YEL);
    }
  }
  // 頭のねじ (0, 1.60, −0.25)・大きさ 0.36 (金)。
  const lift = boltLift(now, e, 0.36 * s);
  putBolt(b.bolt, e.x - 0.25 * fx * s, 1.60 * s + lift, e.z - 0.25 * fz * s,
    yaw, 0, 0, 0.36 * s, now * BOLT_SPIN);
}

// 051l: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
//   体と盾と足が、くるくる回りながら落ちる。
export function fallTate(b, x, y, z, yaw, pitch, roll, r, now) {
  b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
  b.shield.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
  b.feet.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
}
