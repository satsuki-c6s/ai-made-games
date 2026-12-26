// ゴツの絵 (008)。絵本のような姿: 紫の四角い大男ロボット。
// 広い肩・大きなこぶし 2 つ・白い目 2 つ。角を丸めた箱 (RoundedBoxGeometry)。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 動き: どしどし歩く (p = now × 5.2 × V.w + e.id)。体が上下にゆれ、左右にかたむき、
//   こぶしが前後に振り、足が交互に上がる。当たった時は体の色を 1.35 倍に
//   明るく (白くはならない) と 1.15 倍の膨らみ (029c)。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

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

const D = Math.PI / 180;
const EYE_X = -46 * D;      // 目が上むきの傾き (白目・ひとみ・まゆ)
const BROW_Z = 18 * D;      // まゆのかたむき (まん中が低い「おこり顔」)
const SHOULDER_Z = 8 * D;   // 肩のかたむき (外が下がる)

// 体の parts (半径 1。前は +z)。happy: にっこり目 (021a。ひとみ・まゆ没有し、
// 白目の上に下向きの弧 ⌒ とほっぺ)。
function bodyParts(happy) {
  const parts = [
    // 胴: 紫の丸い箱。
    piece(new RoundedBoxGeometry(1.55, 1.10, 1.10, 2, 0.16), 0x7b57d6,
      { at: [0, 1.40, 0] }),
    // 腰 (濃い紫の丸い箱)。
    piece(new RoundedBoxGeometry(1.15, 0.45, 0.90, 2, 0.10), 0x4a3a66,
      { at: [0, 0.75, 0] }),
    // 肩 2 つ (外が下がる傾き)。
    piece(new RoundedBoxGeometry(0.70, 0.62, 0.95, 2, 0.16), 0x6844c6,
      { at: [-1.05, 1.80, 0], rot: [0, 0, SHOULDER_Z] }),
    piece(new RoundedBoxGeometry(0.70, 0.62, 0.95, 2, 0.16), 0x6844c6,
      { at: [1.05, 1.80, 0], rot: [0, 0, -SHOULDER_Z] }),
    // 胸の板 (黄色)。
    piece(new RoundedBoxGeometry(0.95, 0.55, 0.16, 2, 0.06), 0xffd02e,
      { at: [0, 1.45, 0.56] }),
    // 頭 (明るい紫の丸い箱)。
    piece(new RoundedBoxGeometry(1.00, 0.72, 0.90, 2, 0.16), 0x9a7bea,
      { at: [0, 2.25, 0.10] }),
    // 白目 2 つ。
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [-0.25, 2.58, 0.42], rot: [EYE_X, 0, 0], scale: [0.27, 0.27, 0.12] }),
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [0.25, 2.58, 0.42], rot: [EYE_X, 0, 0], scale: [0.27, 0.27, 0.12] }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    parts.push(piece(new THREE.TorusGeometry(0.14, 0.05, 6, 14, Math.PI), 0x2a2230,
      { at: [-0.25, 2.617, 0.553], rot: [-46 * D, 0, 0] }));
    parts.push(piece(new THREE.TorusGeometry(0.14, 0.05, 6, 14, Math.PI), 0x2a2230,
      { at: [0.25, 2.617, 0.553], rot: [-46 * D, 0, 0] }));
    // ほっぺ: 目の外側の下に、うすい桃色の平たい玉 (目の R の 0.55 倍)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.44, 2.32, 0.56], scale: [0.1485, 0.1485, 0.0495] }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.44, 2.32, 0.56], scale: [0.1485, 0.1485, 0.0495] }));
  } else {
    // ひとみ 2 つ。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [-0.23, 2.64, 0.50], rot: [EYE_X, 0, 0], scale: [0.14, 0.15, 0.08] }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [0.23, 2.64, 0.50], rot: [EYE_X, 0, 0], scale: [0.14, 0.15, 0.08] }));
    // まゆ 2 つ (まん中が低い「おこり顔」: ＼ ／)。左は内側 (+x 側) が低い。
    parts.push(piece(new THREE.BoxGeometry(0.52, 0.16, 0.26), 0x3d2690,
      { at: [-0.25, 2.72, 0.16], rot: [EYE_X, 0, -BROW_Z] }));
    parts.push(piece(new THREE.BoxGeometry(0.52, 0.16, 0.26), 0x3d2690,
      { at: [0.25, 2.72, 0.16], rot: [EYE_X, 0, BROW_Z] }));
  }
  return parts;
}

// 体の束の geometry。
function bodyGeo() {
  return join(bodyParts(false));
}

// にっこりした体 (021a): 腕 (こぶし) と足も体と同じ大きさで一緒に小さくなるよう、
// 1 つの形にする (こぶしは少し下ろして)。
function happyGeo() {
  const parts = bodyParts(true);
  // こぶし 2 つ (肩の下、少し前)。
  parts.push(piece(new RoundedBoxGeometry(0.78, 0.78, 0.82, 2, 0.2), 0x5a3bb0,
    { at: [-1.30, 0.95, 0.05] }));
  parts.push(piece(new RoundedBoxGeometry(0.78, 0.78, 0.82, 2, 0.2), 0x5a3bb0,
    { at: [1.30, 0.95, 0.05] }));
  // 足 2 本。
  parts.push(piece(new RoundedBoxGeometry(0.58, 0.55, 0.80, 2, 0.1), 0x4a3a66,
    { at: [-0.42, 0.28, 0] }));
  parts.push(piece(new RoundedBoxGeometry(0.58, 0.55, 0.80, 2, 0.1), 0x4a3a66,
    { at: [0.42, 0.28, 0] }));
  return join(parts);
}

// こぶしの束の geometry (丸い箱 1 つ。左右の束はここから 2 体分置く)。
function fistGeo() {
  return piece(new RoundedBoxGeometry(0.78, 0.78, 0.82, 2, 0.2), 0x5a3bb0);
}

// 足の束の geometry (丸い箱 1 つ。左右の束はここから 2 体分置く)。
function legGeo() {
  return piece(new RoundedBoxGeometry(0.58, 0.55, 0.80, 2, 0.1), 0x4a3a66);
}

export default {
  id: 'gotsu',
  happyGeo,

  build(scene) {
    // こぶしと足は 1 体 2 つ (敵は 200 体まで) なので、束の上限を 400 にする。
    return {
      body: new Batch(scene, bodyGeo(), { line: 0.06 }),
      fists: new Batch(scene, fistGeo(), { max: 400, line: 0.06 }),
      legs: new Batch(scene, legGeo(), { max: 400, line: 0.06 }),
    };
  },

  begin(b) { b.body.begin(); b.fists.begin(); b.legs.begin(); },

  draw(b, e, now, sim) {
    // 084a: 金のゴツ (e.gold) は js/view/events/kin.js が別の絵で描く。ここでは描かない。
    if (e.gold) return;
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);   // 当たった時は 1.15 倍膨らむ
    // 029c: ゴツは白くならない。体の色を 1.35 倍に明るくするだけ。
    //   続けて当たっても 1 秒に 4 回まで (hitFlash)。
    const flash = 0;
    const bright = hit && hitFlash(e, now) ? 1.35 : 1;
    const tint = (0.94 + 0.12 * V.a) * bright;   // 色のばらつき 0.94〜1.06
    const jp = e.jetT > 0 ? -0.52 * Math.min(1, e.jetT / 0.12) : 0;   // 037: 押されたら後ろへ 30 度
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 前 (+z の向き)
    const p = now * 5.2 * V.w + e.id;
    const sp = Math.sin(p), cp = Math.cos(p);

    // 体: どしどし (|sin p| で上下)、左右にかたむき (sin p)、前かがみ 0.10。
    const bob = Math.abs(sp) * 0.12 * e.r;
    b.body.put(e.x, bob, e.z,
      yaw, 0.10 + jp, sp * 0.10, s, s, s, flash, tint);

    // ねじ: 頭の後ろ (0, 2.44, −0.40)・後ろへ 12 度・大きさ 0.80 (029c: 1.05 → 0.80 倍・
    //   目をかくさない様に 後ろへ 0.18 下ろした。はねとかたむきと一緒に動く)。
    const lift = boltLift(now, e, 0.80 * s);
    putBolt(b.bolt, e.x - 0.40 * fx * s, bob + 2.44 * s + lift, e.z - 0.40 * fz * s,
      yaw, 0.10 + jp - 12 * D, sp * 0.10, 0.80 * s, now * BOLT_SPIN);

    // こぶし: 左が sin p・右が -sin p で前後に、上に持ち上がる (体より前に出る)。
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const dir = i === 0 ? sp : -sp;
      const fwd = dir * 0.55 * e.r + 0.20 * s;
      b.fists.put(
        e.x + fz * side * 1.30 * s + fx * fwd,
        0.95 * s + Math.abs(sp) * 0.15 * e.r,
        e.z - fx * side * 1.30 * s + fz * fwd,
        yaw, 0, 0, s, s, s, flash, tint);
    }

    // 足: こぶしと逆の向きに前後、上に持ち上がる (反対の足は max(0, -cos p))。
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? -1 : 1;
      const dir = i === 0 ? -sp : sp;
      const lift = i === 0 ? Math.max(0, cp) : Math.max(0, -cp);
      const fwd = dir * 0.38 * e.r + 0.05 * s;
      b.legs.put(
        e.x + fz * side * 0.42 * s + fx * fwd,
        0.28 * s + lift * 0.22 * e.r,
        e.z - fx * side * 0.42 * s + fz * fwd,
        yaw, 0, 0, s, s, s, flash, tint);
    }
  },

  end(b) { b.body.end(); b.fists.end(); b.legs.end(); },
};