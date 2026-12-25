// 舞台: 昼の空と光・石だたみの道・両わきの花野と丸い木と丘・風車と小屋。
// 同じ物は InstancedMesh にまとめる。景色 (木・小屋・風車・花の群れ) は
// BAND の帯で回収して、進むと奥から次々に出る (ART「舞台」)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SCENERY, STAGE_THEMES, createScenery } from './scenery.js';
import { BAND, BEHIND, createBand } from './band.js';
import { SKY_STOPS, makeSkyTexture, createSky } from './sky.js';
import { makeGroundTexture, makeRoadTexture, makeSoilTexture, makeStoneTexture, makeWoodTexture, makeClothTexture, makeThatchTexture,
  makeLeafTexture, makeHillTexture, makeWoodBump, makeThatchBump, makeClothBump, makeStoneBump,
  makeRoadRough, makeLeafBump } from './textures.js';

const ROAD_HALF = 6;          // 道は x = -6 〜 +6
const Z_FAR = -548;           // 道のふちの物の奥端
const HORIZON = 0xdcecf3;     // 地平の色 (霧と同じにして遠くを溶かす)
// (面の景色のテーマの表 STAGE_THEMES は js/scenery.js が唯一の源・回 113 で写しを消した)
// (回収帯の BAND/BEHIND と spot つくりは js/band.js — scenery.js と共用・回 132)

const dummy = new THREE.Object3D();
const col = new THREE.Color();

function scatterInstanced(geo, mat, spots, place) {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length);
  spots.forEach((s, i) => { place(dummy, s, i); dummy.updateMatrix(); mesh.setMatrixAt(i, dummy.matrix); });
  mesh.instanceMatrix.needsUpdate = true;
  mesh.frustumCulled = false;
  return mesh;
}

function randSpot(xMin, xMax, zMin, zMax) {
  const side = Math.random() < 0.5 ? -1 : 1;
  return { x: side * (xMin + Math.random() * (xMax - xMin)), z: zMin + Math.random() * (zMax - zMin), s: 0.7 + Math.random() * 0.6 };
}

// 道の両わきの帯の spot (js/band.js: scenery.js と同じ つくり・回 132 で共用)
const { newSpot: bandSpot, recycleSpot } = createBand(0.7, 0.6);

export function createWorld(scene) {
  // 遠くが地平の色に溶ける霧 (地平と色を合わせて継ぎ目を消す)
  scene.fog = new THREE.Fog(HORIZON, 60, 290);

  // 空のグループ (ドーム・太陽・雲。js/sky.js): 群れと一緒に動く
  const { skyGroup, skyMesh, clouds } = createSky(scene, SKY_STOPS.spring);

  // 昼の光: 空の半球光 + 太陽 (平行光・柔らかい影)
  const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x8fae6a, 0.9);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffefcf, 1.45);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -30; sun.shadow.camera.right = 30;
  sun.shadow.camera.top = 30; sun.shadow.camera.bottom = -30;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 120;
  sun.shadow.bias = -0.0005;
  scene.add(sun);
  scene.add(sun.target);

  // 野 (しふ若草・やわらかな斑 + 細かい草の茎)。Standard で roughness 0.95 (I28)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(700, 1000),
    new THREE.MeshStandardMaterial({ map: makeGroundTexture(SCENERY.spring), roughness: 0.95 })
  );
  ground.name = 'ground';
  ground.rotation.x = -Math.PI / 2;
  ground.position.z = -220;
  ground.receiveShadow = true;
  scene.add(ground);

  // まっすぐな石だたみの道 (roughness 0.8: 道だけ少しつやがある。
  // 回 128 の意図を配線し直す: roughnessMap で石の頂 つや・継ぎ目 ざら。)
  const road = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_HALF * 2, 560),
    new THREE.MeshStandardMaterial({
      map: makeRoadTexture(), roughness: 0.8, roughnessMap: makeRoadRough(2, 60),
    })
  );
  road.name = 'road';
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, -240);
  road.receiveShadow = true;
  scene.add(road);

  // 4 周目 (回 114): 道と野の間の土の肩。前は道の plane が野に直接接して
  // 路肩の石 1 列だけで継ぎ目が見えた。左右の帯を merge した 1 mesh (1 draw call)。
  // 路肩の石 (x ±6.3) はこの肩に座る。
  const shoulderL = new THREE.PlaneGeometry(1.4, 560);
  shoulderL.rotateX(-Math.PI / 2);
  shoulderL.translate(-6.7, 0.012, -240);
  const shoulderR = new THREE.PlaneGeometry(1.4, 560);
  shoulderR.rotateX(-Math.PI / 2);
  shoulderR.translate(6.7, 0.012, -240);
  const shoulders = new THREE.Mesh(
    mergeGeometries([shoulderL, shoulderR]),
    new THREE.MeshStandardMaterial({ map: makeSoilTexture(2, 40), roughness: 0.9 })
  );
  shoulders.name = 'shoulders';
  shoulders.receiveShadow = true;
  scene.add(shoulders);

  // 道のふちの石 (路肩。1 つの InstancedMesh。間隔を詰めて「ふち」が連続して見える)
  const kerbGeo = new THREE.IcosahedronGeometry(0.3, 0);
  // 石: 路肩とふちの石で共用 (石の模様 + bump の高低 + やや粗い。I28)
  const stoneMat = new THREE.MeshStandardMaterial({ map: makeStoneTexture(2, 2), bumpMap: makeStoneBump(2, 2), bumpScale: 0.45, roughness: 0.65 });
  const kerbMat = stoneMat;
  const kerbSpots = [];
  for (let z = 8; z > Z_FAR; z -= 1.25) {
    kerbSpots.push({ x: -ROAD_HALF - 0.3, z, s: 0.8 + Math.random() * 0.5, rot: Math.random() * 3.14 });
    kerbSpots.push({ x: ROAD_HALF + 0.3, z: z - 0.62, s: 0.8 + Math.random() * 0.5, rot: Math.random() * 3.14 });
  }
  const kerbs = scatterInstanced(kerbGeo, kerbMat, kerbSpots, (d, s) => {
    d.position.set(s.x, 0.1, s.z);
    d.scale.set(s.s, s.s * 0.55, s.s);
    d.rotation.set(0, s.rot, 0);
  });
  kerbs.name = 'kerbs';
  scene.add(kerbs);

  // ふちの花と石 (道の両わき・道より少しだけ外)
  const palette = [0xf2a7c3, 0xf5d76e, 0xf2efe4, 0xe88fb5, 0xf7b26a];
  const flowerGeo = new THREE.SphereGeometry(0.18, 5, 4);
  const flowerMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const flowerSpots = [];
  // 4 周目: ふちの花を増やして道のそば (6.7〜9.8) に寄せる (画面上で読める量)
  for (let i = 0; i < 720; i++) flowerSpots.push(randSpot(6.7, 9.8, 8, Z_FAR));
  const flowers = scatterInstanced(flowerGeo, flowerMat, flowerSpots, (d, s) => {
    d.position.set(s.x, 0.15, s.z);
    d.scale.setScalar(s.s);
    d.rotation.set(0, 0, 0);
  });
  flowerSpots.forEach((s, i) => { col.setHex(palette[i % palette.length]); flowers.setColorAt(i, col); });
  flowers.instanceColor.needsUpdate = true;
  flowers.name = 'edgeFlowers';
  scene.add(flowers);

  const stoneGeo = new THREE.IcosahedronGeometry(0.17, 0);
  const stoneSpots = [];
  for (let i = 0; i < 190; i++) stoneSpots.push(randSpot(6.5, 9, 8, Z_FAR));
  const stones = scatterInstanced(stoneGeo, stoneMat, stoneSpots, (d, s) => {
    d.position.set(s.x, 0.07, s.z);
    d.scale.set(s.s, s.s * 0.6, s.s);
    d.rotation.set(Math.random(), s.rot, 0);
  });
  stones.name = 'edgeStones';
  scene.add(stones);

  // 両わきの花野: 群れごとに集まった花 (InstancedMesh 1 つ・帯で回収される)。
  // 3 周目: 花を大きく・群れを大きく・数を増やして「花野」が遠くからでも見える量に
  // 4 周目: 群れを 220 に増やして画面上の帯 (|x| 7.5〜26) に寄せる。
  // 前は 130 群れが |x| 8〜46 に散って、写真では野に「点の散らばり」だった。
  const PATCH_N = 220, PER = 12;
  const fieldGeo = new THREE.SphereGeometry(0.24, 5, 4);
  const fieldMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const fieldFlowers = scatterInstanced(fieldGeo, fieldMat, new Array(PATCH_N * PER), () => {});
  const patches = [];
  for (let p = 0; p < PATCH_N; p++) {
    const off = [];
    for (let k = 0; k < PER; k++) {
      off.push({ dx: (Math.random() * 2 - 1) * 1.9, dz: (Math.random() * 2 - 1) * 1.9, s: 0.8 + Math.random() * 0.9 });
    }
    patches.push({ x: 0, z: 0, off });
    for (let k = 0; k < PER; k++) {
      col.setHex(palette[(p * 3 + k) % palette.length]);
      fieldFlowers.setColorAt(p * PER + k, col);
    }
  }
  fieldFlowers.instanceColor.needsUpdate = true;
  fieldFlowers.name = 'fieldFlowers';
  scene.add(fieldFlowers);

  function placePatch(i) {
    const p = patches[i];
    for (let k = 0; k < PER; k++) {
      const o = p.off[k];
      dummy.position.set(p.x + o.dx, 0.17 * o.s, p.z + o.dz);
      dummy.scale.setScalar(o.s);
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      fieldFlowers.setMatrixAt(i * PER + k, dummy.matrix);
    }
  }

  // まるい木 (幹だくだく茶 + 若草の丸葉 3 つ。帯で回収される)
  const TREE_N = 44;
  const trees = [];
  const trunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 1.6, 7);
  const trunkMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(2, 1), bumpMap: makeWoodBump(2, 1), bumpScale: 0.5, color: 0x7a5638, roughness: 0.85 });
  const trunks = scatterInstanced(trunkGeo, trunkMat, new Array(TREE_N), () => {});
  trunks.castShadow = true;
  trunks.name = 'trunks';
  scene.add(trunks);
  const leafGeo = new THREE.SphereGeometry(1.25, 7, 6);
  // 葉の玉は小物 (回 96 の枠の内): bump で葉の房の高低 (回 128 の意図)。
  const leafMat = new THREE.MeshStandardMaterial({
    map: makeLeafTexture(2, 2), roughness: 0.9, bumpMap: makeLeafBump(2, 2), bumpScale: 0.5,
  });
  const leaves = scatterInstanced(leafGeo, leafMat, new Array(TREE_N * 3), () => {});
  leaves.castShadow = true;
  leaves.name = 'leaves';
  scene.add(leaves);
  const leafJit = [];
  for (let i = 0; i < TREE_N; i++) {
    trees.push({ x: 0, z: 0, s: 1, rot: 0 });
    leafJit.push([
      (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.06,
      (Math.random() - 0.5) * 0.04, (Math.random() - 0.5) * 0.06,
    ]);
  }

  function placeTree(i) {
    const t = trees[i];
    dummy.position.set(t.x, 0.8 * t.s, t.z);
    dummy.scale.setScalar(t.s);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);
    dummy.position.set(t.x, 2.05 * t.s, t.z);
    dummy.scale.set(t.s, t.s * 0.9, t.s);
    dummy.rotation.set(0, t.rot, 0);
    dummy.updateMatrix();
    leaves.setMatrixAt(i * 2, dummy.matrix);
    dummy.position.set(t.x + 0.6 * t.s, 1.6 * t.s, t.z + 0.5 * t.s);
    dummy.scale.setScalar(t.s * 0.65);
    dummy.updateMatrix();
    leaves.setMatrixAt(i * 2 + 1, dummy.matrix);
    // 3 つ目の玉 (後ろ上の小玉。丸いままだと単なる玉に見えるのを崩す)
    dummy.position.set(t.x - 0.55 * t.s, 2.5 * t.s, t.z - 0.4 * t.s);
    dummy.scale.setScalar(t.s * 0.5);
    dummy.updateMatrix();
    leaves.setMatrixAt(i * 2 + 2, dummy.matrix);
  }

  // 小屋 (木の体 + わらの屋根 + 戸。道から face して立つ。帯で回収される)
  const HUT_N = 7;
  const huts = [];
  const hutBodyGeo = new THREE.BoxGeometry(2.4, 1.7, 2.0);
  const hutBodyMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(1, 1), bumpMap: makeWoodBump(1, 1), bumpScale: 0.45, color: 0xa9825f, roughness: 0.85 });
  const hutRoofGeo = new THREE.ConeGeometry(2.0, 1.4, 4);
  const thatchMat = new THREE.MeshStandardMaterial({ map: makeThatchTexture(2, 1), bumpMap: makeThatchBump(2, 1), bumpScale: 0.7, roughness: 1.0 });
  const hutRoofMat = thatchMat;
  const hutDoorGeo = new THREE.BoxGeometry(0.55, 0.95, 0.12);
  const hutDoorMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(1, 1), bumpMap: makeWoodBump(1, 1), bumpScale: 0.45, color: 0x5d4126, roughness: 0.85 });
  const hutBodies = scatterInstanced(hutBodyGeo, hutBodyMat, new Array(HUT_N), () => {});
  const hutRoofs = scatterInstanced(hutRoofGeo, hutRoofMat, new Array(HUT_N), () => {});
  const hutDoors = scatterInstanced(hutDoorGeo, hutDoorMat, new Array(HUT_N), () => {});
  hutBodies.castShadow = true; hutRoofs.castShadow = true;
  hutBodies.name = 'hutBodies'; hutRoofs.name = 'hutRoofs'; hutDoors.name = 'hutDoors';
  scene.add(hutBodies, hutRoofs, hutDoors);
  for (let i = 0; i < HUT_N; i++) huts.push({ x: 0, z: 0, s: 1, rot: 0 });

  function placeHut(i) {
    const h = huts[i];
    dummy.position.set(h.x, 0.85 * h.s, h.z);
    dummy.scale.setScalar(h.s);
    dummy.rotation.set(0, h.rot, 0);
    dummy.updateMatrix();
    hutBodies.setMatrixAt(i, dummy.matrix);
    dummy.position.set(h.x, 2.4 * h.s, h.z);
    dummy.rotation.set(0, h.rot + Math.PI / 4, 0);
    dummy.updateMatrix();
    hutRoofs.setMatrixAt(i, dummy.matrix);
    // 戸は道のほうを向く (local +z を rot で回した先)
    dummy.position.set(h.x + Math.sin(h.rot) * 1.02 * h.s, 0.5 * h.s, h.z + Math.cos(h.rot) * 1.02 * h.s);
    dummy.updateMatrix();
    hutDoors.setMatrixAt(i, dummy.matrix);
  }

  // 風車 (クリーム色の塔 + わらの冠 + 回す羽。3 基。帯で回収される)
  const WIND_N = 3;
  const windmills = [];
  const towerMat = new THREE.MeshStandardMaterial({ map: makeWoodTexture(2, 2), bumpMap: makeWoodBump(2, 2), bumpScale: 0.4, color: 0xf2efe4, roughness: 0.9 });
  const windRoofMat = thatchMat;
  const bladeMat = new THREE.MeshStandardMaterial({ map: makeClothTexture(1, 3), bumpMap: makeClothBump(1, 3), bumpScale: 0.35, color: 0xf7f4ea, roughness: 0.9 });
  const bladeParts = [];
  for (let k = 0; k < 4; k++) {
    const b = new THREE.BoxGeometry(0.24, 3.0, 0.07);
    b.translate(0, 1.6, 0);
    b.rotateZ(k * Math.PI / 2);
    bladeParts.push(b);
  }
  const hub = new THREE.SphereGeometry(0.3, 6, 5);
  bladeParts.push(hub);
  const bladeGeo = mergeGeometries(bladeParts);
  for (let i = 0; i < WIND_N; i++) {
    const g = new THREE.Group();
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.3, 4.4, 8), towerMat);
    tower.position.y = 2.2; tower.castShadow = true;
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.2, 8), windRoofMat);
    roof.position.y = 4.9; roof.castShadow = true;
    const blades = new THREE.Mesh(bladeGeo, bladeMat);
    blades.position.set(0, 3.5, 1.05);
    blades.name = 'blades';
    g.add(tower, roof, blades);
    g.name = 'windmill';
    scene.add(g);
    windmills.push({ g, blades, speed: 0.5 + Math.random() * 0.5 });
  }

  function placeWindmill(i, zMin, zMax) {
    const w = windmills[i];
    const side = Math.random() < 0.5 ? -1 : 1;
    w.x = side * (17 + Math.random() * 10);
    w.z = zMin + Math.random() * (zMax - zMin);
    w.s = 0.9 + Math.random() * 0.4;
    // 羽は道のほう (+z を道に向ける)
    w.rot = side > 0 ? -Math.PI / 2 : Math.PI / 2;
    w.g.position.set(w.x, 0, w.z);
    w.g.scale.setScalar(w.s);
    w.g.rotation.y = w.rot;
  }

  // 遠くの丘 (空に溶ける。1 つの InstancedMesh)
  const hillGeo = new THREE.SphereGeometry(1, 12, 8);
  const hillMat = new THREE.MeshStandardMaterial({ map: makeHillTexture(2, 2), roughness: 1.0 });
  const HILL_N = 12;
  const hills = scatterInstanced(hillGeo, hillMat, new Array(HILL_N), () => {});
  const hillParams = [];
  const hillJit = [];
  // 丘は「地面から持ち上げる」: 縦の半径 0.55r の中心を -0.43r に置いて
  // 天辺を地面より 0.12r 出す。前は中心 -0.72r で天辺が地面より下 (-0.22r) で、
  // 丘が全部地面に埋れて地平が平らだった (回 81 の写真で露見)。
  function placeHill(i, scale) {
    const h = hillParams[i];
    dummy.position.set(h.x, -h.r * 0.43 * scale, h.z);
    dummy.scale.set(h.r * scale, h.r * 0.55 * scale, h.r * scale);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    hills.setMatrixAt(i, dummy.matrix);
  }
  for (let i = 0; i < HILL_N; i++) {
    const r = 22 + Math.random() * 18;
    const side = i % 2 === 0 ? -1 : 1;
    // 道の近く (|x| 26〜52) に置いて霧の中にも丘が見えるように
    hillParams.push({ r, x: side * (26 + Math.random() * 26), z: -26 - i * 44 });
    hillJit.push((Math.random() - 0.5) * 0.05);
    placeHill(i, 1);
  }
  hills.name = 'hills';
  scene.add(hills);

  // 面の装飾 (ひまわり・すすき・小川。js/scenery.js)。見せる物だけ draw call になる。
  const scenery = createScenery(scene);

  // 景色を帯 (群れの後ろ BEHIND 〜 奥 BAND) に全部置き直す (面のリセット用)
  function placeAll() {
    for (let i = 0; i < TREE_N; i++) {
      const s = bandSpot(10, 30, 20);
      trees[i].x = s.x; trees[i].z = s.z; trees[i].s = 1.0 + Math.random() * 0.9; trees[i].rot = s.rot;
      placeTree(i);
    }
    trunks.instanceMatrix.needsUpdate = true;
    leaves.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < HUT_N; i++) {
      const s = bandSpot(13, 27, 16);
      const side = s.x > 0 ? 1 : -1;
      huts[i].x = s.x; huts[i].z = s.z; huts[i].s = 0.9 + Math.random() * 0.5;
      huts[i].rot = (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.random() - 0.5) * 0.4;
      placeHut(i);
    }
    hutBodies.instanceMatrix.needsUpdate = true;
    hutRoofs.instanceMatrix.needsUpdate = true;
    hutDoors.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < PATCH_N; i++) {
      const s = bandSpot(7.5, 26, 22);
      patches[i].x = s.x; patches[i].z = s.z;
      placePatch(i);
    }
    fieldFlowers.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < WIND_N; i++) placeWindmill(i, 20 - BAND, 20);
    for (let i = 0; i < HILL_N; i++) {
      const s = bandSpot(26, 52, 20);
      hillParams[i].x = s.x; hillParams[i].z = s.z;
      placeHill(i, 1);
    }
    hills.instanceMatrix.needsUpdate = true;
  }
  placeAll();
  applyTheme(1);

  // 群れの後ろを通った景色を帯の奥へ送り返す (進むと奥から次々に出る)
  function recycle(squadZ) {
    let dirty = false;
    for (let i = 0; i < TREE_N; i++) {
      const t = trees[i];
      if (t.z > squadZ + BEHIND) {
        const s = recycleSpot(10, 30, squadZ);
        t.x = s.x; t.z = s.z; t.s = 1.0 + Math.random() * 0.9; t.rot = s.rot;
        placeTree(i); dirty = true;
      }
    }
    if (dirty) { trunks.instanceMatrix.needsUpdate = true; leaves.instanceMatrix.needsUpdate = true; }
    dirty = false;
    for (let i = 0; i < HUT_N; i++) {
      const h = huts[i];
      if (h.z > squadZ + BEHIND) {
        const s = recycleSpot(13, 27, squadZ);
        const side = s.x > 0 ? 1 : -1;
        h.x = s.x; h.z = s.z; h.s = 0.9 + Math.random() * 0.5;
        h.rot = (side > 0 ? -Math.PI / 2 : Math.PI / 2) + (Math.random() - 0.5) * 0.4;
        placeHut(i); dirty = true;
      }
    }
    if (dirty) {
      hutBodies.instanceMatrix.needsUpdate = true;
      hutRoofs.instanceMatrix.needsUpdate = true;
      hutDoors.instanceMatrix.needsUpdate = true;
    }
    dirty = false;
    for (let i = 0; i < PATCH_N; i++) {
      const p = patches[i];
      if (p.z > squadZ + BEHIND) {
        const s = recycleSpot(7.5, 26, squadZ);
        p.x = s.x; p.z = s.z;
        placePatch(i); dirty = true;
      }
    }
    if (dirty) fieldFlowers.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < WIND_N; i++) {
      const w = windmills[i];
      if (w.g.position.z > squadZ + BEHIND) placeWindmill(i, squadZ + BEHIND - BAND, squadZ + BEHIND - BAND + 24);
    }
    dirty = false;
    for (let i = 0; i < HILL_N; i++) {
      const h = hillParams[i];
      if (h.z > squadZ + BEHIND) {
        const s = recycleSpot(26, 52, squadZ);
        h.x = s.x; h.z = s.z;
        placeHill(i, 1); dirty = true;
      }
    }
    if (dirty) hills.instanceMatrix.needsUpdate = true;
  }

  // 太陽と影の中心を群れに跟随させる (光は手前右から: 影がカメラ側へ伸びて見える)
  let lastT = performance.now();
  let cloudT = 0;
  function follow(squadX, squadZ) {
    const now = performance.now();
    const dt = Math.min((now - lastT) / 1000, 0.05);
    lastT = now;
    sun.position.set(squadX + 32, 22, squadZ - 20);
    sun.target.position.set(squadX, 0, squadZ + 2);
    sun.target.updateMatrixWorld();
    skyGroup.position.set(squadX * 0.4, 0, squadZ);
    // 雲は +x へ流れて、端に戻ったら反対側からやり直す + のろのろ上下する
    cloudT += dt;
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt;
      if (cloud.position.x > 160) cloud.position.x = -160;
      cloud.position.y = cloud.userData.baseY + Math.sin(cloudT * 0.25 + cloud.userData.phase) * 0.8;
    }
    // 風車の羽を回す + 過ぎた景色を回収して奥から出し直す
    for (const w of windmills) w.blades.rotation.z += w.speed * dt;
    recycle(squadZ);
  }
  follow(0, 0);

  // 面の景色のテーマをまとめて適用する (地面の模様・葉と丘と花の色・装飾)。
  // 回 25 で配線し忘れた景色の面替わりを finishing する (I28 の回に一緒に)。
  function applyTheme(stage) {
    const key = STAGE_THEMES[Math.max(0, Math.min(4, (stage | 0) - 1))];
    const theme = SCENERY[key];
    // 空: 面のグラデーションに差し替える (地平 = 霧の色・野が空と同じ色に溶ける)
    const stops = SKY_STOPS[key];
    const oldSky = skyMesh.material.map;
    skyMesh.material.map = makeSkyTexture(stops);
    skyMesh.material.needsUpdate = true;
    if (oldSky) oldSky.dispose();
    skyMesh.userData.skyStops = stops;
    scene.fog.color.setHex(parseInt(stops[0][1].slice(1), 16));
    // 野: 模様を差し替える (古いものは破棄)
    const old = ground.material.map;
    ground.material.map = makeGroundTexture(theme);
    ground.material.needsUpdate = true;
    if (old) old.dispose();
    // 葉: 1 本ずつ 2 色 (テーマの色。前は白かった)
    for (let i = 0; i < leaves.count; i++) {
      col.setHex(theme.leaves[i % 2]);
      leaves.setColorAt(i, col);
    }
    leaves.instanceColor.needsUpdate = true;
    // 丘: テーマの色
    for (let i = 0; i < hills.count; i++) {
      col.setHex(theme.hills);
      hills.setColorAt(i, col);
    }
    hills.instanceColor.needsUpdate = true;
    // 花: テーマの配色 (ふちと花野の両方)
    flowerSpots.forEach((s, i) => {
      col.setHex(theme.flowers[i % theme.flowers.length]);
      flowers.setColorAt(i, col);
    });
    flowers.instanceColor.needsUpdate = true;
    for (let p = 0; p < PATCH_N; p++) {
      for (let k = 0; k < PER; k++) {
        col.setHex(theme.flowers[(p * 3 + k) % theme.flowers.length]);
        fieldFlowers.setColorAt(p * PER + k, col);
      }
    }
    fieldFlowers.instanceColor.needsUpdate = true;
    scenery.setStage(theme.decor);
  }

  function reset(stage) {
    placeAll();
    applyTheme(stage == null ? 1 : stage);
  }

  return { follow, reset };
}