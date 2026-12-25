// 面ごとの景色 (I23): 1 面 春の花野 / 2 面 菜の花と小川 / 3 面 夏のひまわり畑 /
// 4 面 すすきの丘 / 5 面 紅葉の山道。どれも明るい昼。
// 色は NOTES.md の頭の色の組み (5 色 + 補助色) と花のpaletteから組む。
// 装飾 (ひまわり・すすき・小川) は world.js と同じ Band 回収の InstancedMesh。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeSoilTexture, makeStoneTexture, makeStoneBump } from './textures.js';
import { colorize } from './geom.js';
import { BEHIND, createBand } from './band.js';

// 帯の spot (js/band.js: world.js と同じ つくり・回 132 で共用)
const { newSpot, recycleSpot } = createBand(0.8, 0.7);

// 面の景色の表。ground = 野の texture の色 (地 + 斑 2 種)・leaves = 木の葉 2 色・
// hills = 丘の色 / hillScale = 丘の大きさ (すすきの丘・紅葉の山道は大きい)・
// flowers = 花野とふちの花の palette・decor = 装飾 (null / stream / sunflower / pampas)。
export const SCENERY = {
  // 1 面: 春の花野 (若草の野 + 淡い色の花。いまの面そのまま)
  spring: {
    ground: ['#86b95c', 'rgba(122,175,80,0.35)', 'rgba(150,197,105,0.3)'],
    leaves: [0x6fae52, 0x7dbb5e],
    hills: 0x9cc47a, hillScale: 1,
    flowers: [0xf2a7c3, 0xf5d76e, 0xf2efe4, 0xe88fb5, 0xf7b26a],
    decor: null,
  },
  // 2 面: 菜の花と小川 (野は黄み緑・花は黄中心・道の外に小川が流れる)
  rape: {
    ground: ['#8fb457', 'rgba(140,180,80,0.35)', 'rgba(168,200,100,0.3)'],
    leaves: [0x6fae52, 0x7dbb5e],
    hills: 0x9cc47a, hillScale: 1,
    flowers: [0xf5d76e, 0xffe97a, 0xf5d76e, 0xf2efe4, 0xf5d76e],
    decor: 'stream',
  },
  // 3 面: 夏のひまわり畑 (深い緑の野 + 背の高いひまわりが両わき)
  sunflower: {
    ground: ['#74a84b', 'rgba(105,160,70,0.35)', 'rgba(135,185,90,0.3)'],
    leaves: [0x5f9e46, 0x6fae52],
    hills: 0x8fb96b, hillScale: 1,
    flowers: [0xf5d76e, 0xf2efe4, 0xf7b26a, 0xf5d76e, 0xffe97a],
    decor: 'sunflower',
  },
  // 4 面: すすきの丘 (乾いた黄緑の野 + 白いすすきの穂 + 大きい丘)
  pampas: {
    ground: ['#a3a862', 'rgba(150,150,80,0.35)', 'rgba(182,180,105,0.3)'],
    leaves: [0x8fae52, 0xa8b95e],
    hills: 0xc9b070, hillScale: 1.5,
    flowers: [0xf2efe4, 0xf5d76e, 0xf7b26a, 0xf2efe4, 0xf5d76e],
    decor: 'pampas',
  },
  // 5 面: 紅葉の山道 (黄み茶の野 + 赤橙色の葉 + 大きい山)
  autumn: {
    ground: ['#a09a58', 'rgba(150,130,70,0.35)', 'rgba(182,150,90,0.3)'],
    leaves: [0xc9703f, 0xd98e4a],
    hills: 0xb98f56, hillScale: 1.7,
    flowers: [0xf7b26a, 0xd98e4a, 0xb8543f, 0xf5d76e, 0xf2efe4],
    decor: null,
  },
};

// 面 1〜5 の景色のテーマのキー (I12 4 周目: world.js から移設 — 面の景色の表は
// scenery.js が唯一の源)。world.js の applyTheme がここから読む。
// (4 周目・回 113: world.js のローカルな写しを消してここを読むようにした。
//   誰も読んでいなかった stageAccent は消した)
export const STAGE_THEMES = ['spring', 'rape', 'sunflower', 'pampas', 'autumn'];

// geometry ごとに頂点色を焼き込む (merge して 1 mesh にするため) — 色焼きは js/geom.js。

// ひまわり: 幹 (緑) + 黄色い花 + だくだく茶の中心。1 体 1 mesh に merge。
function sunflowerGeo() {
  const stem = new THREE.CylinderGeometry(0.05, 0.08, 1.5, 5, 1);
  stem.translate(0, 0.75, 0);
  const head = new THREE.SphereGeometry(0.42, 7, 6);
  head.translate(0, 1.62, 0);
  const center = new THREE.SphereGeometry(0.2, 6, 5);
  center.translate(0, 1.62, 0.3);
  return mergeGeometries([colorize(stem, 0x4f7d33), colorize(head, 0xf5d76e), colorize(center, 0x6b4a2f)]);
}

// すすき: 乾いた茎 + watashiro色の穂 2 つ (遠くからでも「すすき」だと分かる形)
function pampasGeo() {
  const stem = new THREE.CylinderGeometry(0.03, 0.06, 1.7, 5, 1);
  stem.translate(0, 0.85, 0);
  const plume = new THREE.SphereGeometry(0.3, 6, 5);
  plume.scale(1, 1.9, 1);
  plume.translate(0, 1.95, 0);
  const tip = new THREE.SphereGeometry(0.18, 5, 4);
  tip.translate(0.1, 2.35, 0.05);
  return mergeGeometries([colorize(stem, 0x8fae6a), colorize(plume, 0xf2efe4), colorize(tip, 0xf7f4ea)]);
}

const dummy = new THREE.Object3D();

// 面の装飾を作り、setStage で見せる物を選ぶ。recycle は world.follow から呼ぶ。
export function createScenery(scene) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });

  // ひまわり畑 (3 面)。道の両わき x 7〜18 に帯で並ぶ。
  const SUN_N = 210;
  const sunSpots = [];
  const sunflowers = new THREE.InstancedMesh(sunflowerGeo(), mat, SUN_N);
  sunflowers.name = 'sunflowers';
  sunflowers.frustumCulled = false;
  sunflowers.visible = false;
  scene.add(sunflowers);

  // すすきの穂 (4 面)。x 7〜24。
  const PAM_N = 220;
  const pamSpots = [];
  const pampas = new THREE.InstancedMesh(pampasGeo(), mat, PAM_N);
  pampas.name = 'pampas';
  pampas.frustumCulled = false;
  pampas.visible = false;
  scene.add(pampas);

  // 小川 (2 面): 水面 + 土の岸 2 本 + 岸の石。道の外 (x 11.2〜14.4) に流れる。
  // 水は roughness 0.25 でつや、岸は土・石は石の模様 (I28)。
  const stream = new THREE.Group();
  stream.name = 'stream';
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 560),
    new THREE.MeshStandardMaterial({ color: 0x5ea7dd, roughness: 0.25 })   // 空の補助色
  );
  water.rotation.x = -Math.PI / 2;
  water.position.set(12.8, 0.05, -240);
  const bankMat = new THREE.MeshStandardMaterial({ map: makeSoilTexture(1, 40), roughness: 0.9 });  // 道の土
  for (const bx of [11.2, 14.4]) {
    const bank = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 560), bankMat);
    bank.rotation.x = -Math.PI / 2;
    bank.position.set(bx, 0.04, -240);
    stream.add(bank);
  }
  stream.add(water);
  const bankStoneGeo = new THREE.IcosahedronGeometry(0.22, 0);
  const bankStoneMat = new THREE.MeshStandardMaterial({ map: makeStoneTexture(1, 1), bumpMap: makeStoneBump(1, 1), bumpScale: 0.45, roughness: 0.65 });
  const bankStones = [];
  for (let z = 6; z > -540; z -= 26) {
    bankStones.push({ x: 11.2 + (Math.random() - 0.5) * 0.4, z: z + Math.random() * 8, s: 0.8 + Math.random() * 0.6 });
    bankStones.push({ x: 14.4 + (Math.random() - 0.5) * 0.4, z: z - 12 + Math.random() * 8, s: 0.8 + Math.random() * 0.6 });
  }
  const stoneMesh = new THREE.InstancedMesh(bankStoneGeo, bankStoneMat, bankStones.length);
  bankStones.forEach((s, i) => {
    dummy.position.set(s.x, 0.12, s.z);
    dummy.scale.set(s.s, s.s * 0.6, s.s);
    dummy.rotation.set(0, s.rot || Math.random() * 3.14, 0);
    dummy.updateMatrix();
    stoneMesh.setMatrixAt(i, dummy.matrix);
  });
  stoneMesh.instanceMatrix.needsUpdate = true;
  stoneMesh.frustumCulled = false;
  stream.add(stoneMesh);
  stream.visible = false;
  scene.add(stream);

  function placeOne(mesh, spots, i) {
    const s = spots[i];
    dummy.position.set(s.x, 0, s.z);
    dummy.scale.setScalar(s.s);
    dummy.rotation.set(0, s.rot, 0);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }

  // 面の始め (z=0 の帯) に全部置き直す
  function placeAll() {
    for (let i = 0; i < SUN_N; i++) { sunSpots[i] = newSpot(7, 18, 20); placeOne(sunflowers, sunSpots, i); }
    sunflowers.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PAM_N; i++) { pamSpots[i] = newSpot(7, 24, 20); placeOne(pampas, pamSpots, i); }
    pampas.instanceMatrix.needsUpdate = true;
  }
  placeAll();

  // 群れの後ろを通った装飾を帯の奥へ送り返す (world.follow から呼ぶ)
  function recycle(squadZ) {
    let dirty = false;
    for (let i = 0; i < SUN_N; i++) {
      if (sunSpots[i].z > squadZ + BEHIND) {
        const s = recycleSpot(7, 18, squadZ);
        sunSpots[i].x = s.x; sunSpots[i].z = s.z; sunSpots[i].s = s.s; sunSpots[i].rot = s.rot;
        placeOne(sunflowers, sunSpots, i); dirty = true;
      }
    }
    if (dirty) sunflowers.instanceMatrix.needsUpdate = true;
    dirty = false;
    for (let i = 0; i < PAM_N; i++) {
      if (pamSpots[i].z > squadZ + BEHIND) {
        const s = recycleSpot(7, 24, squadZ);
        pamSpots[i].x = s.x; pamSpots[i].z = s.z; pamSpots[i].s = s.s; pamSpots[i].rot = s.rot;
        placeOne(pampas, pamSpots, i); dirty = true;
      }
    }
    if (dirty) pampas.instanceMatrix.needsUpdate = true;
  }

  // 面の装飾を見せる物だけにする (draw call は見えている物だけ)
  function setStage(decor) {
    sunflowers.visible = decor === 'sunflower';
    pampas.visible = decor === 'pampas';
    stream.visible = decor === 'stream';
  }

  return { setStage, placeAll, recycle, sunflowers, pampas, stream };
}