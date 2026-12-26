// ナオの絵 (078)。絵本のような姿: 一輪車に乗った、小さな修理ロボ。
// 半径 1 の大きさで作り (前は +z)、描く時に e.r を掛ける。向きは進む向き (yaw)。
//   体: たまご形 (球 0.86 × 1.05 × 0.80)・腰の帯・葉の印 2 枚・車輪 1 つ・
//       顔の板 (x に -38 度) と光る目 2 つ・頭の葉 2 枚・腕 2 本とスパナ。
// 形は naoparts.js・動きは naoact.js (078: 1 file を大きくしない決まり)。
// 緑の線 (e.link): 帯・流れる葉・足もとの輪。線は 6 本まで (1 つの形に)。
// 頭のねじは bolt.js (大きさ 0.34)。直った絵: にっこりの体 (happyGeo) は
//   js/view/fixed.js が描く (FIXED 表の 1 行)。海に浮かぶ体も同じ happyGeo。
// 海へ落ちる時: fall (051l。js/view/stages/portwave.js が呼ぶ)。
import * as THREE from 'three';
import { Batch } from '../kit.js';
import {
  bodyGeo, bodyLineGeo, happyGeo,
  faceRoundGeo, faceRoundLineGeo, faceSmileGeo, faceSmileLineGeo,
  headLeafGeo, armGeo, wrenchGeo, sweatGeo, leafFlowGeo, linkGeo, ringGeo,
} from './naoparts.js';
import { drawNao, fallNao } from './naoact.js';

// 緑の線の束 (InstancedMesh 2 つ。Batch とは別に、うすく透ける材料で)。
function mkIM(scene, geo, color, opacity, max) {
  const mat = new THREE.MeshBasicMaterial({
    color, transparent: true, opacity, depthWrite: false,
  });
  const im = new THREE.InstancedMesh(geo, mat, max);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.frustumCulled = false;
  im.castShadow = false;
  im.receiveShadow = false;
  const c = new THREE.Color(1, 1, 1);
  for (let i = 0; i < max; i++) im.setColorAt(i, c);
  scene.add(im);
  return im;
}

export default {
  id: 'nao',
  happyGeo,

  build(scene) {
    // ナオは発電所の屋上の extra (同時に 6 体まで。束の上限は 12 に)。
    return {
      body: new Batch(scene, bodyGeo(), { lineGeo: bodyLineGeo(), max: 12, line: 0.05 }),
      faceR: new Batch(scene, faceRoundGeo(), { lineGeo: faceRoundLineGeo(), max: 12, line: 0.04 }),
      faceS: new Batch(scene, faceSmileGeo(), { lineGeo: faceSmileLineGeo(), max: 12, line: 0.04 }),
      headleaf: new Batch(scene, headLeafGeo(), { max: 12, line: 0 }),
      arms: new Batch(scene, armGeo(), { max: 12, line: 0 }),
      wrench: new Batch(scene, wrenchGeo(), { max: 12, line: 0 }),
      sweat: new Batch(scene, sweatGeo(), { max: 12, line: 0, shadow: false }),
      leaf: new Batch(scene, leafFlowGeo(), { max: 16, line: 0, shadow: false }),
      // 緑の線 (はば 0.14・濃さ 60%) と、足もとの輪 (濃さ 35%)。6 本まで。
      linkIM: mkIM(scene, linkGeo(), 0x5fff9a, 0.6, 6),
      ringIM: mkIM(scene, ringGeo(), 0x5fff9a, 0.35, 6),
    };
  },

  begin(b) {
    b.body.begin(); b.faceR.begin(); b.faceS.begin(); b.headleaf.begin();
    b.arms.begin(); b.wrench.begin(); b.sweat.begin(); b.leaf.begin();
    b.linkIM.count = 0;
    b.ringIM.count = 0;
  },

  draw(b, e, now, sim) { drawNao(b, e, now, sim); },

  // 051l: 海へ落ちている間の絵 (js/view/stages/portwave.js の syncPortFalls が呼ぶ)。
  fall(b, x, y, z, yaw, pitch, roll, r, now) { fallNao(b, x, y, z, yaw, pitch, roll, r, now); },

  end(b) {
    b.body.end(); b.faceR.end(); b.faceS.end(); b.headleaf.end();
    b.arms.end(); b.wrench.end(); b.sweat.end(); b.leaf.end();
    b.linkIM.instanceMatrix.needsUpdate = true;
    if (b.linkIM.instanceColor != null) b.linkIM.instanceColor.needsUpdate = true;
    b.ringIM.instanceMatrix.needsUpdate = true;
  },
};
