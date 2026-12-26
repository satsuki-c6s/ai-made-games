// ドンの絵 (009)。絵本のような姿: 桃色の、いのししのような車のロボット。
// 前に大きなとがった白い鼻。半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。
// 動き: ふつうは上下に |sin(now × 9)| × 0.05 × e.r、かたむき sin(now × 9) × 0.04。
//   tell: 鼻を上げ (pitch −0.16)、左右に sin(now × 60) × 0.07 × e.r でふるえる。
//     色は 1 秒に 3 回まで明るく (tint 1.0 → 1.3)。dash: 前へのび (奥 1.25 倍・高さ 0.88 倍)、
//     鼻を下げる (pitch 0.10)。突っこむ前の床の赤い帯は js/view/marks.js が描く。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { piece, join, Batch } from '../kit.js';
import { putBolt, boltLift, BOLT_SPIN } from './bolt.js';
import { hitFlash } from './flash.js';

// id ごとのばらつき (koro.js・gotsu.js と同じ: 大きさと動きのテンポ)。決定的で毎コマ同じ。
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
const BROW_Z = 20 * D;      // まゆのかたむき (まん中が低い「おこり顔」)
const PIPE_X = -35 * D;     // 排気の管 (上が後ろへ)
const AXIS_Z = Math.PI / 2; // 円柱の軸を y → z へ (鼻のつけ根)
const AXIS_X = Math.PI / 2; // 円柱の軸を y → x へ (タイヤ・車のまん中)

// 体の parts (半径 1。前は +z)。happy: にっこり目 (021a。ひとみ・まゆ没有し、
// 白目の上に下向きの弧 ⌒ とほっぺ)。
function bodyParts(happy) {
  const parts = [
    // 体: 桃色の丸い箱。
    piece(new RoundedBoxGeometry(1.50, 0.90, 1.90, 2, 0.25), 0xff5fa2,
      { at: [0, 0.92, -0.15] }),
    // 白目 2 つ。
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [-0.38, 1.42, 0.38], rot: [EYE_X, 0, 0], scale: [0.36, 0.36, 0.15] }),
    piece(new THREE.SphereGeometry(1, 12, 8), 0xffffff,
      { at: [0.38, 1.42, 0.38], rot: [EYE_X, 0, 0], scale: [0.36, 0.36, 0.15] }),
  ];
  if (happy) {
    // にっこり目: 白目の上に下向きの弧 (⌒)。
    parts.push(piece(new THREE.TorusGeometry(0.19, 0.065, 6, 14, Math.PI), 0x2a2230,
      { at: [-0.38, 1.462, 0.552], rot: [-46 * D, 0, 0] }));
    parts.push(piece(new THREE.TorusGeometry(0.19, 0.065, 6, 14, Math.PI), 0x2a2230,
      { at: [0.38, 1.462, 0.552], rot: [-46 * D, 0, 0] }));
    // ほっぺ: 目の外側の下に、うすい桃色の平たい玉 (目の R の 0.55 倍)。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [-0.62, 1.30, 0.62], scale: [0.198, 0.198, 0.066] }));
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0xffb3c4,
      { at: [0.62, 1.30, 0.62], scale: [0.198, 0.198, 0.066] }));
  } else {
    // ひとみ 2 つ。
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [-0.34, 1.51, 0.48], rot: [EYE_X, 0, 0], scale: [0.18, 0.20, 0.09] }),
    );
    parts.push(piece(new THREE.SphereGeometry(1, 10, 8), 0x2a2230,
      { at: [0.34, 1.51, 0.48], rot: [EYE_X, 0, 0], scale: [0.18, 0.20, 0.09] }));
    // まゆ 2 つ (まん中が低い「おこり顔」: ＼ ／)。左は内側 (+x 側) が低い。
    parts.push(piece(new THREE.BoxGeometry(0.60, 0.17, 0.26), 0xa81f5e,
      { at: [-0.38, 1.60, 0.06], rot: [EYE_X, 0, -BROW_Z] }));
    parts.push(piece(new THREE.BoxGeometry(0.60, 0.17, 0.26), 0xa81f5e,
      { at: [0.38, 1.60, 0.06], rot: [EYE_X, 0, BROW_Z] }));
  }
  parts.push(
    // 背の帯 (白い丸い箱)。
    piece(new RoundedBoxGeometry(0.50, 0.12, 1.10, 2, 0.05), 0xffffff,
      { at: [0, 1.40, -0.55] }),
    // タイヤ 4 つ (軸が x)。
    piece(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), 0x3a3140,
      { at: [-0.82, 0.42, 0.45], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), 0x3a3140,
      { at: [0.82, 0.42, 0.45], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), 0x3a3140,
      { at: [-0.82, 0.42, -0.75], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.42, 0.42, 0.34, 12), 0x3a3140,
      { at: [0.82, 0.42, -0.75], rot: [0, 0, AXIS_X] }),
    // 車のまん中 4 つ (黄色。タイヤと同じ場所)。
    piece(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 8), 0xffd02e,
      { at: [-0.82, 0.42, 0.45], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 8), 0xffd02e,
      { at: [0.82, 0.42, 0.45], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 8), 0xffd02e,
      { at: [-0.82, 0.42, -0.75], rot: [0, 0, AXIS_X] }),
    piece(new THREE.CylinderGeometry(0.17, 0.17, 0.38, 8), 0xffd02e,
      { at: [0.82, 0.42, -0.75], rot: [0, 0, AXIS_X] }),
    // 排気の管 2 本 (上が後ろへ)。
    piece(new THREE.CylinderGeometry(0.15, 0.15, 0.55, 8), 0x3a3140,
      { at: [-0.40, 1.35, -1.05], rot: [PIPE_X, 0, 0] }),
    piece(new THREE.CylinderGeometry(0.15, 0.15, 0.55, 8), 0x3a3140,
      { at: [0.40, 1.35, -1.05], rot: [PIPE_X, 0, 0] }),
  );
  return parts;
}

// 体の束の geometry。
function bodyGeo() {
  return join(bodyParts(false));
}

// にっこりした体 (021a): 鼻も体と同じ大きさで一緒に小さくなるよう 1 つの形にする。
function happyGeo() {
  const parts = bodyParts(true);
  const ng = noseGeo();
  ng.translate(0, 0.85, 0.90);   // draw と同じつけ根の場所へ
  parts.push(ng);
  return join(parts);
}

// 鼻の束の geometry。つけ根のまん中を原点 (ピボット) に作り、pitch はここで回す。
// 体の nose 位置 (0, 0.85, 0.90) に置いて使う。先は +z。
function noseGeo() {
  return join([
    // 鼻のつけ根 (円柱 14 角・軸が z)。
    piece(new THREE.CylinderGeometry(0.62, 0.62, 0.30, 14), 0xd63b80,
      { rot: [AXIS_Z, 0, 0] }),
    // 鼻先 (円すい 14 角・先が +z)。
    piece(new THREE.ConeGeometry(0.56, 1.05, 14), 0xfff3d6,
      { at: [0, 0, 0.65], rot: [AXIS_Z, 0, 0] }),
  ]);
}

export default {
  id: 'don',
  happyGeo,

  build(scene) {
    return {
      body: new Batch(scene, bodyGeo()),
      nose: new Batch(scene, noseGeo(), { line: 0.05 }),
    };
  },

  begin(b) { b.body.begin(); b.nose.begin(); },

  draw(b, e, now, sim) {
    vary(e);
    const hit = e.hitT > 0;
    const s = e.r * V.s * (hit ? 1.15 : 1);   // 当たった時は 1.15 倍膨らむ
    // 029c: ドンは白くならない。体の色を 1.35 倍に明るくするだけ。
    //   続けて当たっても 1 秒に 4 回まで (hitFlash)。
    const flash = 0;
    const bright = hit && hitFlash(e, now) ? 1.35 : 1;
    const jp = e.jetT > 0 ? -0.52 * Math.min(1, e.jetT / 0.12) : 0;   // 037: 押されたら後ろへ 30 度
    const telling = e.st === 'tell', dashing = e.st === 'dash';
    // 向き: tell・dash は突っこむ向き (e.vx/e.vz)、あとは主人公へ。
    const yaw = (telling || dashing)
      ? Math.atan2(e.vx, e.vz)
      : Math.atan2(sim.player.x - e.x, sim.player.z - e.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);   // 前 (+z の向き)
    const rx = fz, rz = -fx;                        // 右 (ふるえる向き)

    // ふつうの動き: 上下に |sin(now × 9)|、かたむき sin(now × 9)。
    const p = now * 9;
    const bob = Math.abs(Math.sin(p)) * 0.05 * e.r;
    const roll = Math.sin(p) * 0.04;

    let tint = bright, nosePitch = 0;
    let sx = s, sy = s, sz = s;
    let ox = 0, oz = 0;
    if (telling) {
      nosePitch = -0.16;                                  // 鼻を上げる
      const sh = Math.sin(now * 60) * 0.07 * e.r;        // 左右にふるえる
      ox = rx * sh; oz = rz * sh;
      tint = bright * (1 + 0.15 * (1 + Math.sin(now * 18)));   // 1 秒に 3 回まで 1.0 → 1.3
    } else if (dashing) {
      nosePitch = 0.10;                                  // 鼻を下げる
      sz = s * 1.25; sy = s * 0.88;                     // 前へのびる
    }

    // 体。
    b.body.put(e.x + ox, bob, e.z + oz, yaw, jp, roll, sx, sy, sz, flash, tint);

    // ねじ: 背中 (0, 1.52, −0.55)・後ろへ 10 度・大きさ 0.95。
    // 回る速さは 1 秒に 1.1 回転・tell は 3・dash は 5 (ふるえと一緒動く)。
    const rate = telling ? 3 : dashing ? 5 : 1.1;
    const lift = boltLift(now, e, 0.95 * s);
    putBolt(b.bolt, e.x + ox - 0.55 * fx * s, bob + 1.52 * s + lift, e.z + oz - 0.55 * fz * s,
      yaw, -10 * D + jp, roll, 0.95 * s, now * BOLT_SPIN * (rate / 1.1));

    // 鼻: つけ根の位置 (体の前 0.90) にピボットを置いて回す。dash は体と同じくへのびる。
    const nf = dashing ? 1.25 : 1;
    const ny = dashing ? 0.88 : 1;
    b.nose.put(
      e.x + ox + fx * 0.90 * s * nf, 0.85 * s * ny + bob, e.z + oz + fz * 0.90 * s * nf,
      yaw, nosePitch, roll, s, s, s, flash, tint);
  },

  end(b) { b.body.end(); b.nose.end(); },
};
