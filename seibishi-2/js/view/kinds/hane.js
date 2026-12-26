// ハネの絵 (009b・009c)。絵本のような姿: ぜんまいじかけのロボットのトンボ。頭の上に金色のねじ。
// 鳥ではなく、うすい板の羽根 4 枚と長いしっぽの、上から見て「十」の字の形。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 動き: 高さ e.r × 1.9 + 0.35 に浮き、前かがみ・左右にかたむきながら飛ぶ。
//   羽根は 0.18 + sin(now × 34 × V.w + e.id) × 0.30 ラジアンで小さく速くはばたく。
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

// 体の parts (半径 1。前は +z)。頭と胸・目・しっぽ 3 節と先の灯り。
// happy: にっこり目 (021a。ひとみ・光のつぶ没有し、白目の上に下向きの弧 ⌒ とほっぺ)。
function bodyParts(happy) {
  const parts = [
    // 頭と胸: 空色の球。
    piece(new THREE.SphereGeometry(1, 16, 12), 0x3aa7f0,
      { at: [0, 0, 0.15], scale: [0.86, 0.72, 0.92] }),
    // 大きな目 2 つ (白)。
    piece(new THREE.SphereGeometry(1, 12, 10), 0xffffff,
      { at: [-0.50, 0.32, 0.62], scale: 0.46 }),
    piece(new THREE.SphereGeometry(1, 12, 10), 0xffffff,
      { at: [0.50, 0.32, 0.62], scale: 0.46 }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    parts.push(piece(new THREE.TorusGeometry(0.24, 0.08, 6, 14, Math.PI), 0x2a2230,
      { at: [-0.50, 0.575, 0.97], rot: [-52 * D, 0, 0] }));
    parts.push(piece(new THREE.TorusGeometry(0.24, 0.08, 6, 14, Math.PI), 0x2a2230,
      { at: [0.50, 0.575, 0.97], rot: [-52 * D, 0, 0] }));
    // ほっぺ: 目の外側の下に、うすい桃色の平たい玉 (目の R の 0.55 倍)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.72, -0.02, 0.62], scale: [0.253, 0.253, 0.084] }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.72, -0.02, 0.62], scale: [0.253, 0.253, 0.084] }));
  } else {
    // ひとみ 2 つ。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [-0.55, 0.60, 0.84], scale: 0.24 }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [0.55, 0.60, 0.84], scale: 0.24 }));
    // 光 2 つ (白いつぶ)。
    parts.push(piece(new THREE.SphereGeometry(1, 6, 5), 0xffffff,
      { at: [-0.50, 0.80, 0.90], scale: 0.08 }));
    parts.push(piece(new THREE.SphereGeometry(1, 6, 5), 0xffffff,
      { at: [0.50, 0.80, 0.90], scale: 0.08 }));
  }
  parts.push(
    // 目の間の板 (青い丸い箱。x に -20 度)。
    piece(new RoundedBoxGeometry(0.30, 0.18, 0.60, 2, 0.05), 0x1d74bd,
      { at: [0, 0.62, 0.45], rot: [-20 * D, 0, 0] }),
    // しっぽ 1〜3 (軸が z の円柱。先へ行くほど細い)。
    piece(new THREE.CylinderGeometry(0.36, 0.36, 0.55, 10), 0x1d74bd,
      { at: [0, 0.05, -0.92], rot: [Math.PI / 2, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.29, 0.29, 0.55, 10), 0xbfe4ff,
      { at: [0, 0.10, -1.42], rot: [Math.PI / 2, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.22, 0.22, 0.55, 10), 0x1d74bd,
      { at: [0, 0.16, -1.92], rot: [Math.PI / 2, 0, 0] }),
    // しっぽの先の灯り (黄色いつぶ)。
    piece(new THREE.SphereGeometry(1, 10, 8), 0xffd02e,
      { at: [0, 0.20, -2.28], scale: 0.26 }),
  );
  return parts;
}

// 体の束の geometry。
function bodyGeo() {
  return join(bodyParts(false));
}

// にっこりした体 (021a): 羽根も体と同じ大きさで一緒に小さくなるよう、
// 固定のはばたき (flap 0.35) で 1 つの形にする。足は無くてよい。
// 体は床之上 (しっぽの下の球の底がほぼ 0 になる高さと)。
function happyGeo() {
  const parts = bodyParts(true);
  // 体としっぽを床之上へ (羽根は根もと +0.78 で同じ高さに置く)。
  for (let i = 0; i < parts.length; i++) parts[i].translate(0, 0.78, 0);
  const flap = 0.35;
  for (let i = 0; i < 4; i++) {
    const w = WINGS[i];
    const g = wingGeo();
    _be.set(0, w[3], flap, 'YXZ');
    _wq.setFromEuler(_be);
    _wp.set(w[0], w[1] + 0.78, w[2]);
    _ws.set(w[4], w[4], w[4]);
    _wm.compose(_wp, _wq, _ws);
    g.applyMatrix4(_wm);
    parts.push(g);
  }
  return join(parts);
}

// 羽根の束の geometry: 根もとが原点で +x へのびる、うすい板の羽根。
// 本体は白い丸い箱 (長さ 1.75・厚さ 0.06・幅 0.44・丸み 0.03)。
// 先の 3 分 1 だけうすい水色の板を重ね、根もとにはつなぎ目の丸を置く。
function wingGeo() {
  return join([
    piece(new RoundedBoxGeometry(1.75, 0.06, 0.44, 2, 0.03), 0xffffff,
      { at: [0.875, 0, 0] }),
    // 先の 3 分 1 (わずかに厚くして、白い本体より外に出す)。
    piece(new RoundedBoxGeometry(0.62, 0.075, 0.46, 2, 0.03), 0xbfe4ff,
      { at: [1.44, 0, 0] }),
    // 根もとのはめ込みの丸。
    piece(new THREE.SphereGeometry(1, 8, 6), 0x1d74bd,
      { at: [0, 0, 0], scale: 0.14 }),
  ]);
}

// 羽根 4 枚の根もと (体の向き・かたむきについて行く) と、横からの向き (ラジアン)・大きさ。
// 前の 2 枚は横より前へ 14 度、後ろの 2 枚は横より後ろへ 20 度で 0.85 倍。
// 右 (+x) は -14°/+20°、左は 180° から引いて鏡の形 (上下のはばたきは 4 枚同じ位相)。
const WINGS = [
  [0.18, 0.62, 0.15, -14 * D, 1.0],    // 前・右
  [-0.18, 0.62, 0.15, 194 * D, 1.0],   // 前・左
  [0.18, 0.62, -0.25, 20 * D, 0.85],   // 後ろ・右
  [-0.18, 0.62, -0.25, 160 * D, 0.85], // 後ろ・左
];

// 使い回しの一時変数 (毎コマ新品を作らない)。
const _bm = new THREE.Matrix4();   // 体の行列 (羽根の根もとにも使う)
const _wm = new THREE.Matrix4();   // 羽根の行列
const _bq = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _be = new THREE.Euler();
const _bp = new THREE.Vector3();
const _wp = new THREE.Vector3();
const _bs = new THREE.Vector3();
const _ws = new THREE.Vector3();

export default {
  id: 'hane',
  happyGeo,

  build(scene) {
    // 羽根は 1 体 4 枚 (敵は 200 体まで) なので、束の上限を 800 にする。
    return {
      body: new Batch(scene, bodyGeo()),
      wings: new Batch(scene, wingGeo(), { max: 800, line: 0.06 }),
    };
  },

  begin(b) { b.body.begin(); b.wings.begin(); },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);   // 当たった時は 1.15 倍膨らむ
    // 029c: 体の白光りは 当たってから 0.05 秒だけ (hitT 0.08 → 0.03)。
    //   続けて当たっても 1 秒に 4 回まで (hitFlash)。
    const flash = hit && e.hitT > 0.03 && hitFlash(e, now) ? 1 : 0;
    const tint = 0.94 + 0.12 * V.a;           // 色のばらつき 0.94〜1.06
    const jp = e.jetT > 0 ? -0.52 * Math.min(1, e.jetT / 0.12) : 0;   // 037: 押されたら後ろへ 30 度
    const yaw = Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const h = e.r * 1.9 + 0.35 + Math.sin(now * 5 * V.w + e.id) * 0.12;
    const roll = Math.sin(now * 3.4 + e.id * 2) * 0.22;

    // 体: 前かがみ (pitch 0.18)・左右のかたむき (roll)。しっぽも体と一緒に動く。
    _be.set(0.18 + jp, yaw, roll, 'YXZ');
    _bq.setFromEuler(_be);
    _bp.set(e.x, h, e.z);
    _bs.set(s, s, s);
    _bm.compose(_bp, _bq, _bs);
    b.body.putM(_bm, flash, tint);

    // ねじ: 胸の上 (0, 0.72, −0.22)・後ろへ 14 度・大きさ 0.72。
    // 置き場所は体の行列 (高さ・かたむき) について行き、向きも体のかたむきを足す。
    const lift = boltLift(now, e, 0.72 * s);
    _wp.set(0, 0.72, -0.22).applyMatrix4(_bm);
    putBolt(b.bolt, _wp.x, _wp.y + lift, _wp.z,
      yaw, 0.18 + jp - 14 * D, roll, 0.72 * s, now * BOLT_SPIN);

    // 羽根: 上下にはばたく (4 枚同じ位相。左右は鏡の形)。根もとは体について行く。
    const flap = 0.18 + Math.sin(now * 34 * V.w + e.id) * 0.30;
    for (let i = 0; i < 4; i++) {
      const w = WINGS[i];
      _wp.set(w[0], w[1], w[2]).applyMatrix4(_bm);
      _be.set(0, w[3], flap, 'YXZ');
      _wq.setFromEuler(_be);
      _wq.premultiply(_bq);                 // 体の向き・かたむきを足す
      const ws = s * w[4];
      _ws.set(ws, ws, ws);
      _wm.compose(_wp, _wq, _ws);
      b.wings.putM(_wm, flash, tint);
    }
  },

  end(b) { b.body.end(); b.wings.end(); },
};