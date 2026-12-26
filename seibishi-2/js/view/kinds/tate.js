// タテの絵 (076)。絵本のような姿: 鋼の青い、大きな銀の盾を前に持ったロボ。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。向きは e.face
// (盾の向き。上から見てすぐ分かる様に、盾と枠は体より前に出る)。
// 形は tateparts.js・動きは tateact.js (076: 1 file を大きくしない決まり)。
//   体: 角丸の箱 1.30 × 1.30 × 1.00 (丸み 0.36)・白目 2 つ (x に -40 度)。
//   盾: 角丸の板 1.75 × 1.35 × 0.16 + ふちの太い枠 0.12 + 平たい歯車の絵。
//   腕 2 本 (体の横から盾の裏へ)・足 2 つ・頭のねじ (bolt.js 大きさ 0.36)。
// 動き: のしのし (上下 0.05・左右に 4 度)。盾で受けた時 (guardT) は盾が後ろへ
//   0.12 引っこみ、受けた所に白と水色の六角の輪と火花 3 つ (tateact.js)。
// 直った絵: にっこりの体 (happyGeo) と飛び去る盾 (healGeo) は js/view/fixed.js が
//   描く (js/view/kinds/index.js の FIXED 表の 1 行)。海に浮かぶ体も同じ happyGeo。
// 海へ落ちる時: fall (051l。js/view/stages/portwave.js が呼ぶ)。
import { Batch } from '../kit.js';
import {
  bodyGeo, bodyLineGeo, shieldGeo, shieldLineGeo, feetGeo,
  happyGeo, healGeo, ringGeo, sparkGeo,
} from './tateparts.js';
import { drawTate, fallTate } from './tateact.js';

export default {
  id: 'tate',
  happyGeo,
  healGeo,

  build(scene) {
    // タテは部品倉庫の extra (最大で数十体)。束の上限を 80 に (輪は 2 体分・火花は 3 倍)。
    return {
      body: new Batch(scene, bodyGeo(), { lineGeo: bodyLineGeo(), max: 80, line: 0.06 }),
      shield: new Batch(scene, shieldGeo(), { lineGeo: shieldLineGeo(), max: 80, line: 0.06 }),
      feet: new Batch(scene, feetGeo(), { max: 80, line: 0.06 }),
      ring: new Batch(scene, ringGeo(), { max: 160, line: 0, shadow: false }),
      spark: new Batch(scene, sparkGeo(), { max: 240, line: 0, shadow: false }),
    };
  },

  begin(b) { b.body.begin(); b.shield.begin(); b.feet.begin(); b.ring.begin(); b.spark.begin(); },

  draw(b, e, now, sim) { drawTate(b, e, now, sim); },

  // 051l: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) { fallTate(b, x, y, z, yaw, pitch, roll, r, now); },

  end(b) { b.body.end(); b.shield.end(); b.feet.end(); b.ring.end(); b.spark.end(); },
};
