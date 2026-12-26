// バラの絵 (055)。絵本のような姿: レモン色の玉が 3 つ、たてに積み重なった
// だるまのようなロボット。つなぎの輪 2 つが玉をつなぐ。3 つの目はちがう方を見る。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 歩き: 3 つの玉が少しずつおくれて左右にゆれる (下 0.05・中 0.10・上 0.16 ラジアン・
// おくれ 0.25 秒)。各玉は自分の中心のまわりに回る。
// 直った時 (055): 分かれる絵 (ねじが飛ぶ・輪 2 つが横へ転がる・レモン色の星) は
// js/view/fixed.js が描く (split: true の種)。ここは happyGeo (にっこりの体。
// 海に浮かぶ時に js/view/stages/portwave.js の HAPPY でも使う) と fall を出す。
// 色: レモン色 #d9f04a (ふちに近い所・帯は #9cc41c)。緑には寄せない。
import * as THREE from 'three';
import { piece, join, lineParts, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

const D = Math.PI / 180;
const EYE_X = -46 * D;   // 目の傾き (上むき。コロと同じ)
const EYE_UP = 46 * D;   // 目の置き場所 (玉の前の上へ 46 度)
const CE = Math.cos(EYE_UP), SE = Math.sin(EYE_UP);

// 使い回しの一時変数 (玉の行列用。毎コマ新品を作らない)。
const _m = new THREE.Matrix4();
const _m2 = new THREE.Matrix4();

// id ごとのばらつき (koro.js と同じ)。決定的で毎コマ同じ。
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

// 3 つの玉 (下 → 上)。yaw は目が見る方 (左・まん中・右)。たては 0.88 倍。
const BALLS = [
  { r: 0.86, cy: 0.92, yaw: -25 * D },
  { r: 0.70, cy: 1.98, yaw: 0 },
  { r: 0.56, cy: 2.84, yaw: 25 * D },
];
const SWAY = [0.05, 0.10, 0.16];   // ゆれの振幅 (ラジアン)
const SWAY_LAG = 0.25;             // 上の玉ほどおくれる (秒)
const RING_Y = [1.52, 2.46];       // つなぎの輪 2 つの高さ

// 目の場所 (玉の前の上へ 46 度。距離は玉の半径の 0.80 倍)。
function eyePos(R, cy, yaw) {
  return [Math.sin(yaw) * CE * 0.80 * R, cy + SE * 0.80 * R,
    Math.cos(yaw) * CE * 0.80 * R];
}

// 目 1 つ分 (白目・ひとみ・光・まぶた)。小さい部品は全部 line: false。
// 白目は玉の半径の 0.50 倍・厚さはその 3 分の 1。まぶたは #9cc41c。
function eyeParts(R, cy, yaw) {
  const p = eyePos(R, cy, yaw);
  const ex = p[0], ey = p[1], ez = p[2];
  const rot = [EYE_X, yaw, 0];
  const fx = Math.sin(yaw) * CE, fz = Math.cos(yaw) * CE;
  const px = ex + fx * 0.16 * R, py = ey + SE * 0.16 * R, pz = ez + fz * 0.16 * R;
  return [
    piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: [ex, ey, ez], rot, scale: [0.50 * R, 0.50 * R, 0.50 * R / 3], line: false }),
    piece(new THREE.SphereGeometry(1, 8, 5), 0x2a2230,
      { at: [px, py, pz], rot, scale: [0.26 * R, 0.28 * R, 0.10 * R], line: false }),
    piece(new THREE.SphereGeometry(1, 5, 4), 0xffffff,
      { at: [px - 0.13 * R, py + 0.15 * R, pz], scale: 0.09 * R, line: false }),
    piece(new THREE.SphereGeometry(1, 8, 4, 0, Math.PI * 2, 0, Math.PI * 0.40), 0x9cc41c,
      { at: [ex, ey, ez], rot, scale: [0.57 * R, 0.57 * R, 0.28 * R], line: false }),
  ];
}

// 1 玉 + 目 (半径 1 の形。前は +z)。happy: にっこり目 (白目 + 下向きの弧 ⌒ + ほっぺ)。
function ballParts(i, happy) {
  const B = BALLS[i];
  const parts = [
    piece(new THREE.SphereGeometry(B.r, 12, 8), 0xd9f04a,
      { at: [0, B.cy, 0], scale: [1, 0.88, 1] }),
  ];
  if (happy) {
    const p = eyePos(B.r, B.cy, 0);
    parts.push(piece(new THREE.SphereGeometry(1, 8, 6), 0xffffff,
      { at: p, rot: [EYE_X, 0, 0], scale: [0.50 * B.r, 0.50 * B.r, 0.50 * B.r / 3], line: false }));
    parts.push(piece(new THREE.TorusGeometry(0.32 * B.r, 0.10 * B.r, 6, 14, Math.PI), 0x2a2230,
      { at: [p[0], p[1] + 0.03 * B.r, p[2] + 0.25 * B.r], rot: [EYE_X, 0, 0], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.66 * B.r, B.cy + 0.28 * B.r, 0.60 * B.r], scale: [0.33 * B.r, 0.33 * B.r, 0.11 * B.r], line: false }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.66 * B.r, B.cy + 0.28 * B.r, 0.60 * B.r], scale: [0.33 * B.r, 0.33 * B.r, 0.11 * B.r], line: false }));
  } else {
    const ep = eyeParts(B.r, B.cy, B.yaw);
    for (let k = 0; k < ep.length; k++) parts.push(ep[k]);
  }
  return parts;
}

// 足 2 つ (丸い箱。影は落とさない。束は 1 体 2 本分なので max は 2 倍)。
function feetGeo() {
  return join([
    piece(new THREE.BoxGeometry(0.40, 0.26, 0.56), 0x4a5a1a, { at: [-0.40, 0.13, 0.05] }),
    piece(new THREE.BoxGeometry(0.40, 0.26, 0.56), 0x4a5a1a, { at: [0.40, 0.13, 0.05] }),
  ]);
}

// つなぎの輪 2 つ (横に寝かした torus。ふちの元には入れない)。
function ringGeo() {
  const parts = [];
  for (let i = 0; i < 2; i++) {
    parts.push(piece(new THREE.TorusGeometry(0.50, 0.12, 8, 20), 0x9cc41c,
      { at: [0, RING_Y[i], 0], rot: [Math.PI / 2, 0, 0], line: false }));
  }
  return join(parts);
}

// 分かれる時に横へ転がる輪 (055): 面の向きは +z の torus。js/view/fixed.js が使う。
export function rollRingGeo() {
  return piece(new THREE.TorusGeometry(0.50, 0.12, 8, 20), 0x9cc41c);
}

// にっこりした体 (海に浮かぶ時。足も一緒に。頭のねじは無い)。
function happyGeo() {
  const parts = [
    piece(new THREE.BoxGeometry(0.40, 0.26, 0.56), 0x4a5a1a, { at: [-0.40, 0.13, 0.05] }),
    piece(new THREE.BoxGeometry(0.40, 0.26, 0.56), 0x4a5a1a, { at: [0.40, 0.13, 0.05] }),
  ];
  for (let i = 0; i < 3; i++) {
    const bp = ballParts(i, true);
    for (let k = 0; k < bp.length; k++) parts.push(bp[k]);
  }
  const rp = [
    piece(new THREE.TorusGeometry(0.50, 0.12, 8, 20), 0x9cc41c,
      { at: [0, RING_Y[0], 0], rot: [Math.PI / 2, 0, 0], line: false }),
    piece(new THREE.TorusGeometry(0.50, 0.12, 8, 20), 0x9cc41c,
      { at: [0, RING_Y[1], 0], rot: [Math.PI / 2, 0, 0], line: false }),
  ];
  for (let k = 0; k < rp.length; k++) parts.push(rp[k]);
  return join(parts);
}

export default {
  id: 'bara',
  happyGeo,

  build(scene) {
    // 玉 3 つはそれぞれ 1 束 (ゆれを別々に掛ける為)。輪と足は 1 束ずつ。
    // ふちの線は体の玉だけ (目は line: false)。影は玉の束だけが落とす。
    const mk = (i) => new Batch(scene, join(ballParts(i, false)),
      { lineGeo: lineParts(ballParts(i, false)), max: 200 });
    return {
      body: mk(0), ball1: mk(1), ball2: mk(2),
      rings: new Batch(scene, ringGeo(), { max: 400, line: 0.04, shadow: false }),
      feet: new Batch(scene, feetGeo(), { max: 400, shadow: false }),
    };
  },

  begin(b) {
    b.body.begin(); b.ball1.begin(); b.ball2.begin();
    b.rings.begin(); b.feet.begin();
  },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * V.a;
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);

    // 足と輪 (ゆれない)。
    b.feet.put(e.x, 0, e.z, yaw, 0, 0, s, s, s, flash, tint);
    b.rings.put(e.x, 0, e.z, yaw, 0, 0, s, s, s, flash, tint);

    // 3 つの玉: 少しずつおくれて左右にゆれる (自分の中心のまわりに roll)。
    // 043・053 の吹き飛び・はね飛ばし (yawAdd・pitchAdd・yAdd) もここで掛ける。
    for (let i = 0; i < 3; i++) {
      const B = BALLS[i];
      const bt = i === 0 ? b.body : i === 1 ? b.ball1 : b.ball2;
      const roll = SWAY[i] * Math.sin((now - i * SWAY_LAG) * 11 * V.w + e.id * 1.7);
      _m.makeTranslation(e.x, 0, e.z);
      _m2.makeRotationY(yaw + bt.yawAdd); _m.multiply(_m2);
      if (bt.pitchAdd !== 0) { _m2.makeRotationX(bt.pitchAdd); _m.multiply(_m2); }
      _m2.makeTranslation(0, B.cy * s, 0); _m.multiply(_m2);
      _m2.makeRotationZ(roll); _m.multiply(_m2);
      _m2.makeTranslation(0, -B.cy * s, 0); _m.multiply(_m2);
      _m2.makeScale(s, s, s); _m.multiply(_m2);
      bt.putM(_m, flash, tint);
    }

    // 頭のねじ (0, 3.42, −0.10)・大きさ 0.85。
    const lift = boltLift(now, e, 0.85 * s);
    putBolt(b.bolt, e.x - 0.10 * fx * s, 3.42 * s + lift, e.z - 0.10 * fz * s,
      yaw, 0, 0, 0.85 * s, now * BOLT_SPIN);
  },

  // 055: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  //   3 つの玉と足が、足もとをまわりにはじけながら回る。つなぎの輪は描かない。
  fall(b, x, y, z, yaw, pitch, roll, r, now) {
    b.body.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    b.ball1.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    b.ball2.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
    b.feet.put(x, y, z, yaw, pitch, roll, r, r, r, 0, 1);
  },

  end(b) {
    b.body.end(); b.ball1.end(); b.ball2.end();
    b.rings.end(); b.feet.end();
  },
};