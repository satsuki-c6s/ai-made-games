// maps/site.js — 建てかけのビルの建築現場マップ (G24 の 4 マップ目)。
// 回 "まず遊べる形": 平らな地面 (コンクリと土)・仮囲い・出ると巡回点・
// 箱の遮蔽物・資材の段と坂 (botClimbs が要る形の最小物)。
// この回 (見た目 N01b): "建てかけのビル" を足す — 鉄骨の骨組み (3 階)・
// 各階の部分は床・2 階へ上がる階段 (1 段 0.25 m)・手すりのある足場。
// 今ある site の中身はそのまま残し、ビルの部分だけを足す (宿題の クレーンは 別項目)。
// この回 (見た目 N01c): クレーン (ゆっくり 腕が 回る) + 資材の 山 6 つ
// (鉄骨の 束 ×2・合板の 積み上げ ×2・袋の 山 ×2) + コーン 12 本 を 足す。
// 今ある site の 中身は そのまま 残し、これだけを 足す。
// この回 (見た目 N02): 投光器を 4 本に (強光 + 影 + bloom)。さび・合板・縞・
// 打ちっぱなしの 模様 (sitex.js) と 夕闇の空 (skytex.js) は 既にあるので
// ここでは 明かりの 方だけ を 直す: 柱 3 本 → 4 本、PointLight の 強さ を 上げ、
// 4 本目を 影を 落とす SpotLight に する (投光器は もとから 向きの 付いた 道具)。
// PointLight の 影は 6 面 (cube) で 重すぎる ので 使わない (重さの 台帳)。
// harbor.js と "同じ形" を返す (maps/index.js の mapShapeProblems が検査する)。
//
// 色は ART G24 の 現場パレット (5 色):
//   鉄骨の灰 #5A6270 / 合板 #B98A55 / 安全の黄 #F2C230 /
//   夕闇の紺 #2A3550 / 作業灯 #FFF1C9
// 空は "日が沈んだ直後" (skytex.js の duskSkyTexture — このマップのためにある)。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { disposeTree } from './disposekit.js';
import { shade, contactShadowTexture } from '../textures.js';
import { rustTexture, plywoodTexture, stripeTexture, concreteTexture, dirtTexture } from '../sitex.js';
import { coverFromColliders } from './coverdata.js';
import { duskSkyTexture } from '../skytex.js';

export const MAP_HALF = 35; // マップは -35..35 (70m = 60〜80 の範囲)

// ---- 現場パレット (ART G24。5 色そのもの) ----
const STEEL  = 0x5A6270; // 鉄骨の灰 (柱・投光器の柱・さび模様)
const PLY    = 0xB98A55; // 合板 (箱・資材の段・土の地の地)
const YELLOW = 0xF2C230; // 安全の黄 (縞・日の光の色)
const DUSK   = 0x2A3550; // 夕闇の紺 (空・霧・半球光の空)
const LAMP   = 0xFFF1C9; // 作業灯 (投光器の光る頭と光)

// 日が沈んだすぐ後: 日は 低い (高度 ~10°) で 橙がかりの 淡い光。
// envmap.js は world.sun.position から 映り込みの 向きを 読むので、
// この 定数は "影の向き" と "映り込みの向き" を 必ず 揃える (harbor/ruins と 同じ)。
export const SUN_POS = new THREE.Vector3(-42, 9, -26);

// 太陽の "空の位置" を 球の uv で 表す (harbor.js の sunSkyParams と 同じ 式)。
export function sunSkyParams(){
  const elDeg = Math.atan2(SUN_POS.y, Math.hypot(SUN_POS.x, SUN_POS.z)) * 180 / Math.PI;
  const u = ((Math.atan2(SUN_POS.z, -SUN_POS.x) / (2 * Math.PI)) % 1 + 1) % 1;
  return { u, elDeg };
}

export function buildSite(scene){
  const root = new THREE.Group();
  root.name = 'map-site';
  scene.add(root);

  const colliders = [], rayTargets = [], minimapRects = [];

  // ---- 空 (日が沈んだ直後のグラデーションの球) ----
  let skyMesh = null;
  {
    const skyTex = new THREE.CanvasTexture(duskSkyTexture(512, sunSkyParams()));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    skyMesh = new THREE.Mesh(
      new THREE.SphereGeometry(300, 12, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false }));
    skyMesh.name = 'sky';
    root.add(skyMesh);
  }

  // ----  texture の 道具 (色マップ sRGB / rough と bump は NoColorSpace。
  //  repeat は 3 枚同じ。bump は 回 31: sitex が { color, rough, bump } を 返す) ----
  function texPair(pair, rx, ry){
    const mk = (cv, cs) => {
      const t = new THREE.CanvasTexture(cv);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = cs; t.anisotropy = 4; t.repeat.set(rx, ry);
      return t;
    };
    return {
      map: mk(pair.color, THREE.SRGBColorSpace),
      rough: mk(pair.rough, THREE.NoColorSpace),
      bump: mk(pair.bump, THREE.NoColorSpace),
    };
  }
  const concPair  = texPair(concreteTexture(shade(STEEL, 1.7, 0.32)), 7, 4);  // 打ちっぱなし (床)
  const concLow   = texPair(concreteTexture(shade(STEEL, 1.45, 0.4)), 2, 1);  // 低い壁
  const dirtPair  = texPair(dirtTexture(shade(PLY, 0.72, 0.62)), 10, 10);     // 現場の 土
  const plyPair   = texPair(plywoodTexture(PLY), 1, 1);                       // 合板 (箱・段)
  const stripePair = texPair(stripeTexture(YELLOW, DUSK), 8, 1);              // 仮囲いの 縞
  const rustPair  = texPair(rustTexture(STEEL), 1, 2);                       // 鉄の さび

  // bumpMap は 回 31 (G26: 凹凸の 模様を 主な面に)。harbor/ruins/park と同样的 決まり
  // (NoColorSpace・scale 0.03〜0.05)。dispose は disposekit の TEX_SLOTS が bumpMap を 見る。
  const matConcrete = new THREE.MeshStandardMaterial({ map: concPair.map, roughnessMap: concPair.rough, bumpMap: concPair.bump, bumpScale: 0.05, roughness: 1.0, metalness: 0.02, envMapIntensity: 0.45 });
  const matConcreteLow = new THREE.MeshStandardMaterial({ map: concLow.map, roughnessMap: concLow.rough, bumpMap: concLow.bump, bumpScale: 0.045, roughness: 1.0, metalness: 0.02, envMapIntensity: 0.45 });
  const matDirt = new THREE.MeshStandardMaterial({ map: dirtPair.map, roughnessMap: dirtPair.rough, bumpMap: dirtPair.bump, bumpScale: 0.05, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matPly = new THREE.MeshStandardMaterial({ map: plyPair.map, roughnessMap: plyPair.rough, bumpMap: plyPair.bump, bumpScale: 0.045, roughness: 0.9, metalness: 0.02, envMapIntensity: 0.4 });
  const matStripe = new THREE.MeshStandardMaterial({ map: stripePair.map, roughnessMap: stripePair.rough, bumpMap: stripePair.bump, bumpScale: 0.03, roughness: 0.8, metalness: 0.05, envMapIntensity: 0.4 });
  const matSteel = new THREE.MeshStandardMaterial({ map: rustPair.map, roughnessMap: rustPair.rough, bumpMap: rustPair.bump, bumpScale: 0.05, roughness: 0.58, metalness: 0.85, envMapIntensity: 1.5 });
  // 作業灯の 光る頭: linear 輝度 (LAMP ~0.88 × 1.5) > bloom 閾値 0.82 (回 8 の 決まり)。
  const matGlow = new THREE.MeshStandardMaterial({
    color: shade(LAMP, 0.2, 0.5), emissive: LAMP, emissiveIntensity: 1.5, roughness: 0.6, envMapIntensity: 0.2 });

  // ---- インスタンスの 道具 (harbor.js と 同じ 形。rot は 使わない版) ----
  const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
  const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion();
  const _pv = new THREE.Vector3(), _sv = new THREE.Vector3();
  function instancedBoxes(mat, items, opts = {}){
    const im = new THREE.InstancedMesh(UNIT_BOX, mat, items.length);
    items.forEach((it, i) => {
      _pv.set(it.x, it.y + it.h / 2, it.z);
      _sv.set(it.w, it.h, it.d);
      im.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
    });
    im.instanceMatrix.needsUpdate = true;
    im.castShadow = opts.castShadow !== false;
    im.receiveShadow = opts.receiveShadow !== false;
    im.computeBoundingSphere();
    root.add(im);
    if (opts.raycast !== false) rayTargets.push(im);
    return im;
  }
  function addCollider(x, y, z, w, h, d){
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x - w/2, y, z - d/2),
      new THREE.Vector3(x + w/2, y + h, z + d/2)));
  }

  // ---- 地面: 土 (全体) + コンクリの 打設面 (北側の 建物の  footprint) ----
  {
    const dirt = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF*2 + 4, MAP_HALF*2 + 4), matDirt);
    dirt.rotation.x = -Math.PI/2;
    dirt.receiveShadow = true;
    root.add(dirt);
    rayTargets.push(dirt);
    const slab = new THREE.Mesh(new THREE.PlaneGeometry(44, 26), matConcrete);
    slab.rotation.x = -Math.PI/2;
    slab.position.set(0, 0.02, -14); // 土より 上に 重ねる (harbor の 道路 と 同じ 重なり方)
    slab.receiveShadow = true;
    root.add(slab);
    rayTargets.push(slab);
  }

  // ---- 仮囲い (周りを 囲む。縞の 面 4 枚 + 当たり) ----
  const FH = 2.2, FT = 0.2, FE = MAP_HALF - 0.1;
  const fenceItems = [];
  for (const [x, z, w, d] of [
    [0, -FE, MAP_HALF*2, FT], [0, FE, MAP_HALF*2, FT],
    [-FE, 0, FT, MAP_HALF*2 - FT*2], [FE, 0, FT, MAP_HALF*2 - FT*2],
  ]){
    fenceItems.push({ x, y: 0, z, w, h: FH, d });
    addCollider(x, 0, z, w, FH, d);
    minimapRects.push({ x, z, w, d, h: FH });
  }
  instancedBoxes(matStripe, fenceItems);
  // 仮囲いの 柱 (視覚のみ: 当たりは 面が 持つ。影も 落とさない = 重さの 台帳)
  const postItems = [];
  for (let t = -32.5; t <= 32.5; t += 5){
    postItems.push({ x: t, y: 0, z: -34.72, w: 0.12, h: 2.4, d: 0.12 });
    postItems.push({ x: t, y: 0, z: 34.72, w: 0.12, h: 2.4, d: 0.12 });
    if (t > -32.6 && t < 32.6){
      postItems.push({ x: -34.72, y: 0, z: t, w: 0.12, h: 2.4, d: 0.12 });
      postItems.push({ x: 34.72, y: 0, z: t, w: 0.12, h: 2.4, d: 0.12 });
    }
  }
  instancedBoxes(matSteel, postItems, { raycast: false, castShadow: false });

  // ---- 合板の 箱 (遮蔽物。[x, z, 段]) ----
  const crateDefs = [
    [-20, -20, 1], [-16, -8, 1], [-6, -24, 2], [6, -20, 1], [16, -6, 1],
    [-24, 10, 1], [-10, 14, 1], [2, 6, 2], [22, -14, 1], [-2, 26, 1], [28, -4, 1],
  ];
  const crateItems = [];
  for (const [x, z, level] of crateDefs){
    const y = (level - 1) * 1.3;
    crateItems.push({ x, y, z, w: 1.3, h: 1.3, d: 1.3 });
    addCollider(x, y, z, 1.3, 1.3, 1.3);
    minimapRects.push({ x, z, w: 1.3, d: 1.3, h: y + 1.3 });
  }
  // 資材の 段 (建てかけの 床の 一部): 合板の 山 1.2m。坂で 上がれる (下の slopes)。
  const PLAT = { x: 14, z: 18, w: 8, d: 6, h: 1.2 };
  crateItems.push({ x: PLAT.x, y: 0, z: PLAT.z, w: PLAT.w, h: PLAT.h, d: PLAT.d });
  addCollider(PLAT.x, 0, PLAT.z, PLAT.w, PLAT.h, PLAT.d);
  minimapRects.push({ x: PLAT.x, z: PLAT.z, w: PLAT.w, d: PLAT.d, h: PLAT.h });
  instancedBoxes(matPly, crateItems);

  // ---- 資材の 山 (低い 積み上げ。遮蔽物。合板の IM は 箱と 同じ 材質なので 別 IM) ----
  const pileDefs = [ [-20, 2, 4], [10, -26, 5], [24, 24, 4] ]; // [x, z, 長さ]
  const pileItems = [];
  for (const [x, z, len] of pileDefs){
    pileItems.push({ x, y: 0, z, w: len, h: 0.9, d: 1.2 });
    addCollider(x, 0, z, len, 0.9, 1.2);
    minimapRects.push({ x, z, w: len, d: 1.2, h: 0.9 });
  }
  instancedBoxes(matPly, pileItems);

  // ---- コンクリの 低い壁 (遮蔽物。[x, z, rot(0=x方向), len]) ----
  const wallDefs = [
    [-12, -14, 0, 5], [8, -10, 1, 4], [-18, 20, 0, 5], [12, 6, 1, 4], [26, -14, 0, 4],
  ];
  const wallItems = [];
  for (const [x, z, rot, len] of wallDefs){
    const w = rot === 0 ? len : 0.45, d = rot === 0 ? 0.45 : len;
    wallItems.push({ x, y: 0, z, w, h: 1.1, d });
    addCollider(x, 0, z, w, 1.1, d);
    minimapRects.push({ x, z, w, d, h: 1.1 });
  }
  instancedBoxes(matConcreteLow, wallItems);

  // ---- 安全の 縞の バリケード (低い 遮蔽物。仮囲い と 同じ 縞の 材質) ----
  const barDefs = [ [-2, -4], [14, -18], [-24, -2], [4, 12] ]; // [x, z]
  const barItems = [];
  for (const [x, z] of barDefs){
    barItems.push({ x, y: 0, z, w: 1.8, h: 1.0, d: 0.15 });
    addCollider(x, 0, z, 1.8, 1.0, 0.15);
    minimapRects.push({ x, z, w: 1.8, d: 0.15, h: 1.0 });
  }
  instancedBoxes(matStripe, barItems);

  // ---- 鉄の 柱 (遮蔽) と 投光器の 柱 (光る頭 + 光) ----
  const steelItems = [], glowItems = [], lamps = [];
  for (const [x, z] of [[-24, -12], [20, -20], [-6, 10], [24, 6]]){
    steelItems.push({ x, y: 0, z, w: 0.6, h: 3.2, d: 0.6 });
    addCollider(x, 0, z, 0.6, 3.2, 0.6);
    minimapRects.push({ x, z, w: 0.6, d: 0.6, h: 3.2 });
  }
  // 投光器の 柱 4 本 (N02: "投光器 4 つ以上")。北西・中央東・南西に 次いで
  // 北東 (24,-24) に 1 本 — 資材の 山と 袋の 山の 方を 照らす。
  for (const [x, z] of [[-14, -24], [14, -2], [-12, 22], [24, -24]]){
    steelItems.push({ x, y: 0, z, w: 0.24, h: 5.0, d: 0.24 });
    addCollider(x, 0, z, 0.24, 5.0, 0.24);
    glowItems.push({ x, y: 4.86, z, w: 0.7, h: 0.18, d: 0.5 });
    lamps.push([x, 4.7, z]);
  }
  instancedBoxes(matSteel, steelItems);
  const glowIM = instancedBoxes(matGlow, glowItems, { raycast: false, castShadow: false });
  // 作業灯の 光 (4 本 — 重さの 台帳: 明かり ≤ 8)。投光器の "強い光" の 下支え。
  // 前三本は PointLight (柱の まわり 全体に 回る)。強さ 46 / reach 26 は
  // 地面 (柱の 足もとの 高さ ~4.7m) で ~2.1 — 日の光 2.4 と 読める 水準の 水たまり。
  // 回 32: 40 → 46 (点検の 真ん中の 明るさ 72.8 に 対し 40 の 目安に 余裕が
  // あった ので "強い光" を 一段 上げ、光の 水たまりを はっきりさせた)。
  // 4 本目は SpotLight で 影を 落とす: 投光器は もとから 向きの 付いた 道具で、
  // 影が ないと "光の 水たまりに 資材の 影" が 読めない。PointLight の 影は
  // 6 面 (cube shadow) で 重すぎる ので Spot (1 面) に する (重さの 台帳)。
  const lampLights = [];
  for (let i = 0; i < 3; i++){
    const [lx, ly, lz] = lamps[i];
    const pl = new THREE.PointLight(LAMP, 46, 26, 2);
    pl.position.set(lx, ly, lz);
    root.add(pl);
    lampLights.push(pl);
  }
  {
    const [sx, sy, sz] = lamps[3];
    const spot = new THREE.SpotLight(LAMP, 150, 30, 0.55, 0.45, 2);
    spot.position.set(sx, sy, sz);
    // 照らす 先: 資材の 山と 鉄の 柱の まわり (影が 水たまりの 中に 入る 所)。
    spot.target.position.set(19, 0, -19);
    spot.castShadow = true;
    spot.shadow.mapSize.set(1024, 1024);
    spot.shadow.camera.near = 0.5;
    spot.shadow.camera.far = 40;
    spot.shadow.bias = -0.0002;
    spot.shadow.normalBias = 0.02;
    spot.shadow.radius = 4; // penumbra の 幅 (sun と 同じ 流儀)
    root.add(spot);
    root.add(spot.target);
    lampLights.push(spot);
  }

  // ---- 資材の 段への 坂 (高低差の 最小物。physics.js の slopeHeightAt と 同じ形) ----
  // 勾配 1.2/6 = 20% ( harbor の 桟橋 と 同じ)。坂の mesh は 上面 + 両側の 面だけ。
  const slopes = [
    { x0: 4, x1: 10, z0: 16.5, z1: 19.5, axis: 'x', y0: 0, y1: PLAT.h },
  ];
  {
    const s = slopes[0], EXT = 0.4, BOTTOM = -0.12;
    const grad = (s.y1 - s.y0) / (s.x1 - s.x0);
    const xa = s.x0 - EXT, ha = s.y0 - grad * EXT; // 低い端は 地面より 下へ (seam 対策)
    const P = [], U = [];
    const tri = (a, b, c) => { for (const v of [a, b, c]){ P.push(v[0], v[1], v[2]); U.push(v[0] * 0.5, v[2] * 0.5); } };
    tri([xa, ha, s.z0], [s.x1, s.y1, s.z1], [s.x1, s.y1, s.z0]); // 上面
    tri([xa, ha, s.z0], [xa, ha, s.z1], [s.x1, s.y1, s.z1]);
    tri([xa, BOTTOM, s.z0], [s.x1, s.y1, s.z0], [s.x1, BOTTOM, s.z0]); // 側面 z0
    tri([xa, BOTTOM, s.z0], [xa, ha, s.z0], [s.x1, s.y1, s.z0]);
    tri([xa, BOTTOM, s.z1], [s.x1, s.y1, s.z1], [s.x1, BOTTOM, s.z1]); // 側面 z1
    tri([xa, BOTTOM, s.z1], [xa, ha, s.z1], [s.x1, s.y1, s.z1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere(); // ← BufferGeometry の メソッド (回 17 の 教訓)
    const ramp = new THREE.Mesh(geo, matConcreteLow);
    ramp.name = 'ramp';
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    root.add(ramp);
    rayTargets.push(ramp);
  }

  // ---- 建てかけの ビル (この回の項目) ----
  // 鉄骨の骨組み (3 階・Floor 3.0 m・骨組み 上端 y=9.0) + 部分は床 + 階段 + 足場。
  //  footprint x -9..3・z -20..-10 (北側の コンクリ slab の 上。今ある 箱・壁・
  //  巡回点 (-4,-16) を 避けて 置く — maps-check が "巡回点は collider の外" を 検査)。
  //  2 階 (y=3.0) の 床は L 字の 部分床 (東側の 通路 + 北側の 通路)。
  //  3 階 (y=6.0) の 床は 西側の 部分床。1 階は 地面のまま (骨組みの 下は 抜ける)。
  //  階段: 地面 → 2 階の 東通路。12 段 × 0.25 m (G26: 1 段 0.15..0.3)・
  //  奥行き 0.3 m・幅 1.5 m。一番上の 段の 北縁 (z=-13.8) が 通路の 南縁と
  //  flush (隙間なし — 登り切りで 落ちる 所が 無い)。
  //  足場: 東面 (x 3..4.4) に 合板の 床 2 段 (上面 1.5 / 3.0 m)・外側と 両端に
  //  安全の黄の 手すり。上の 床は 2 階通路 (x=3) と flush で 繋がる。
  const FRAME_H = 9.0; // 骨組みの 上端 (3 階 × 3.0 m)
  const colXs = [-9, -3, 3], colZs = [-20, -15, -10];

  const steelBuild = [];   // 鉄骨 (柱 + 梁 + 足場の 柱と 帯) → matSteel
  const concBuild = [];    // ビルの 床と 階段 → matConcrete
  const deckBuild = [];    // 足場の 合板の 床 → matPly
  const railBuild = [];    // 安全の黄の 手すり → matYellow

  // 柱 (当たりあり。梁は 頭上なので 当たりは 付けない — 弾と 視線は rayTargets が 持つ)
  for (const cx of colXs) for (const cz of colZs){
    steelBuild.push({ x: cx, y: 0, z: cz, w: 0.35, h: FRAME_H, d: 0.35 });
    addCollider(cx, 0, cz, 0.35, FRAME_H, 0.35);
  }
  // 梁 (3 水準)。回 33 (M11): 3.0 / 6.0 水準の 梁の 上面を その階の 床の
  //   上面と flush に 上げた — 梁の 上を 歩ける (床の 無い Exposed 区間が
  //   通路になる)。最上水準 (9.0) は 柱の 上端 flush のまま (頭上)。
  //   乗れる 梁には 下に collider を 足す (床や 足場の 床の 下の 隠れる 梁は
  //   床が 面上なので 不要)。6.0 の x=-3 梁は 新しい 階段の 位置 (z -19.6..-17.9)
  //   で 分ける — 階段の 上り口を 塞がない (登った時の 頭上 の 当たりも 空ける)。
  for (const level of [3.0, 6.0, 9.0]){
    const by = level - 0.3; // 梁 h=0.3・上面 = level (階の 床と flush)
    for (const cz of colZs) steelBuild.push({ x: -3, y: by, z: cz, w: 12, h: 0.3, d: 0.2 });
    for (const cx of colXs){
      if (level === 6.0 && cx === -3){
        steelBuild.push({ x: cx, y: by, z: -19.8, w: 0.2, h: 0.3, d: 0.4 });  // 北の 区間
        steelBuild.push({ x: cx, y: by, z: -13.95, w: 0.2, h: 0.3, d: 7.9 }); // 南の 区間
      } else {
        steelBuild.push({ x: cx, y: by, z: -15, w: 0.2, h: 0.3, d: 10 });
      }
    }
  }
  // 回 33 (M11): 乗れる 梁の collider (上面 3.0 / 6.0)。隠れる 梁 (z=-20 の
  //   3.0・x=3 の 両水準 = 足場の 床の 下・z=-10 の 6.0 = 到達できない)
  //   は 付けない — 床が 面上なので 要らない。梁は 頭上 (2.7 m) から 地面の
  //   通れない 所は 無い (地面を 歩く 人は 梁の 下を 通れる)。
  addCollider(-3, 2.7, -15, 12, 0.3, 0.2); // 3.0 z=-15 (x -9..-0.5 が 露出 = 通路)
  addCollider(-3, 2.7, -10, 12, 0.3, 0.2); // 3.0 z=-10 (全面 露出)
  addCollider(-9, 2.7, -15, 0.2, 0.3, 10); // 3.0 x=-9 (z -17.5..-10 が 露出)
  addCollider(-3, 2.7, -15, 0.2, 0.3, 10); // 3.0 x=-3 (z -17.5..-10 が 露出)
  addCollider(-3, 5.7, -20, 12, 0.3, 0.2); // 6.0 z=-20 (x -5.5..3 が 露出 = 3階から 渡れる)
  addCollider(-3, 5.7, -15, 12, 0.3, 0.2); // 6.0 z=-15 (x -5.5..3 が 露出)
  addCollider(-9, 5.7, -15, 0.2, 0.3, 10); // 6.0 x=-9 (3階の 西縁と flush)
  addCollider(-3, 5.7, -19.8, 0.2, 0.3, 0.4);   // 6.0 x=-3 北の 区間
  addCollider(-3, 5.7, -13.95, 0.2, 0.3, 7.9);  // 6.0 x=-3 南の 区間
  // 2 階の 部分床 (L 字: 東通路 + 北通路。上面 y=3.0・厚さ 0.15)
  concBuild.push({ x: 1.25, y: 2.85, z: -16.9, w: 3.5, h: 0.15, d: 6.2 });  // 東通路 x -0.5..3
  addCollider(1.25, 2.85, -16.9, 3.5, 0.15, 6.2);
  concBuild.push({ x: -4.75, y: 2.85, z: -18.75, w: 8.5, h: 0.15, d: 2.5 }); // 北通路 z -20..-17.5
  addCollider(-4.75, 2.85, -18.75, 8.5, 0.15, 2.5);
  // 3 階の 部分床 (西側。上面 y=6.0)
  concBuild.push({ x: -7.25, y: 5.85, z: -16, w: 3.5, h: 0.15, d: 8 });
  addCollider(-7.25, 5.85, -16, 3.5, 0.15, 8);
  // 階段 (12 段。i 番目の 上面 y = 0.25*(i+1)。段は 地面からの 実体 — 頑丈な 打ち上げ)
  const STEP_RISE = 0.25, STEP_RUN = 0.3, STEP_W = 1.5, STAIR_X = 1.25;
  for (let i = 0; i < 12; i++){
    const h = STEP_RISE * (i + 1);
    const zc = -10.2 - STEP_RUN * i - STEP_RUN / 2;
    concBuild.push({ x: STAIR_X, y: 0, z: zc, w: STEP_W, h, d: STEP_RUN });
    addCollider(STAIR_X, 0, zc, STEP_W, h, STEP_RUN);
  }
  // 回 33 (M11): 2 階 → 3 階の 足場の 階段 (北通路の 上)。12 段 × 0.25 m
  //   (G26: 1 段 0.15..0.3)・奥行き 0.3・幅 1.5。x=-1.9 から 西へ 上がり、
  //   一番上の 段の 西縁 (x=-5.5) が 3 階の 床の 東縁と flush (登り切りで
  //   落ちる 所が 無い)。段は y=2.85 から 実体 (通路の slab に 付いて いる)。
  //   合板の 段 + 安全の黄の 手すり (柱 + 上欄) を 両側 — 足場らしい 見た目。
  //   6.0 の x=-3 梁は この z の 範囲で 途切れて いる (頭上を 塞がない)。
  const STAIR2_Z = -18.75, STAIR2_X0 = -1.9;
  for (let i = 0; i < 12; i++){
    const top = 3.0 + STEP_RISE * (i + 1);
    const xc = STAIR2_X0 - STEP_RUN * i - STEP_RUN / 2;
    const h = top - 2.85;
    deckBuild.push({ x: xc, y: 2.85, z: STAIR2_Z, w: STEP_RUN, h, d: STEP_W });
    addCollider(xc, 2.85, STAIR2_Z, STEP_RUN, h, STEP_W);
    for (const rz of [STAIR2_Z - STEP_W / 2 + 0.03, STAIR2_Z + STEP_W / 2 - 0.03]){
      railBuild.push({ x: xc, y: top, z: rz, w: 0.06, h: 1.0, d: 0.06 });                 // 柱
      railBuild.push({ x: xc, y: top + 1.0 - 0.06, z: rz, w: STEP_RUN, h: 0.06, d: 0.06 }); // 上欄
    }
  }
  // 足場の 柱 (x=3.9 — 鉄骨の 柱 x=3 と 重ならない。当たりあり)
  for (const pz of [-19.5, -16.5, -13.5, -10.5]){
    steelBuild.push({ x: 3.9, y: 0, z: pz, w: 0.12, h: 4.2, d: 0.12 });
    addCollider(3.9, 0, pz, 0.12, 4.2, 0.12);
  }
  // 足場の 帯 (z 方向の 横木 2 本。視覚のみ)
  for (const ly of [1.3, 2.8]) steelBuild.push({ x: 3.9, y: ly, z: -15, w: 0.08, h: 0.08, d: 9 });
  // 足場の 合板の 床 2 段 (上面 1.5 / 3.0。当たりあり)
  deckBuild.push({ x: 3.7, y: 1.38, z: -15, w: 1.4, h: 0.12, d: 10 });
  addCollider(3.7, 1.38, -15, 1.4, 0.12, 10);
  deckBuild.push({ x: 3.7, y: 2.88, z: -15, w: 1.4, h: 0.12, d: 10 });
  addCollider(3.7, 2.88, -15, 1.4, 0.12, 10);
  // 手すり (安全の黄。外側 x=4.37 と 両端 z=-20/-10。視覚のみ — 転落は 遊びの 一部)
  const RAIL = 0.06;
  for (const top of [1.5, 3.0]){
    railBuild.push({ x: 4.37, y: top + 1.0 - RAIL, z: -15, w: RAIL, h: RAIL, d: 10 });
    railBuild.push({ x: 4.37, y: top + 0.5 - RAIL, z: -15, w: RAIL, h: RAIL, d: 10 });
    for (const ez of [-19.97, -10.03]){
      railBuild.push({ x: 3.7, y: top + 1.0 - RAIL, z: ez, w: 1.4, h: RAIL, d: RAIL });
      railBuild.push({ x: 3.7, y: top + 0.5 - RAIL, z: ez, w: 1.4, h: RAIL, d: RAIL });
    }
  }
  // 安全の黄の 鉄骨 (手すり用。色は site パレットの YELLOW — リテラルは 増やさない)
  const matYellow = new THREE.MeshStandardMaterial({
    color: YELLOW, roughness: 0.5, metalness: 0.55, envMapIntensity: 0.8 });
  instancedBoxes(matSteel, steelBuild);
  instancedBoxes(matConcrete, concBuild);
  instancedBoxes(matPly, deckBuild);
  instancedBoxes(matYellow, railBuild);
  // 小さな地図: ビルの footprint と 足場 (h は 影の濃さに 使われる 高さ)
  // 回 33 (M11): "今の階" の 平面図。建物の 四角に floor を 付ける (HUD が
  //   今の階で無い物を 薄く 描く)。1F = footprint (地面の slab)・2F = L 字の
  //   通路 + 乗れる 梁・3F = 西の 床 + 上の 梁。足場は 付けない (背の 高い
  //   構造物なので どの階でも 濃く 残す)。梁は 薄い 帯 (d 0.4) で 読ませる。
  minimapRects.push({ x: -3, z: -15, w: 12, d: 10, h: 0.4, floor: 0 });      // 1F footprint
  minimapRects.push({ x: 1.25, z: -16.9, w: 3.5, d: 6.2, h: 3.0, floor: 1 }); // 2F 東通路
  minimapRects.push({ x: -4.75, z: -18.75, w: 8.5, d: 2.5, h: 3.0, floor: 1 }); // 2F 北通路
  minimapRects.push({ x: -3, z: -15, w: 12, d: 0.4, h: 3.0, floor: 1 });      // 2F 梁 z=-15
  minimapRects.push({ x: -3, z: -10, w: 12, d: 0.4, h: 3.0, floor: 1 });      // 2F 梁 z=-10
  minimapRects.push({ x: -9, z: -15, w: 0.4, d: 10, h: 3.0, floor: 1 });      // 2F 梁 x=-9
  minimapRects.push({ x: -3, z: -15, w: 0.4, d: 10, h: 3.0, floor: 1 });      // 2F 梁 x=-3
  minimapRects.push({ x: -7.25, z: -16, w: 3.5, d: 8, h: 6.0, floor: 2 });    // 3F 西の 床
  minimapRects.push({ x: -3, z: -20, w: 12, d: 0.4, h: 6.0, floor: 2 });      // 3F 梁 z=-20
  minimapRects.push({ x: -3, z: -15, w: 12, d: 0.4, h: 6.0, floor: 2 });      // 3F 梁 z=-15
  minimapRects.push({ x: -9, z: -15, w: 0.4, d: 10, h: 6.0, floor: 2 });      // 3F 梁 x=-9
  minimapRects.push({ x: -3, z: -15, w: 0.4, d: 10, h: 6.0, floor: 2 });      // 3F 梁 x=-3
  minimapRects.push({ x: 3.7, z: -15, w: 1.4, d: 10, h: 4.2 });               // 足場 (floor 付けず)

  // ---- クレーン (この回の項目 N01c) ----
  // タワークレーン: コンクリの 基礎 + 鉄の マスト + 回る腕 (ジブ + 反対側の 腕 +
  //  おもり (counterweight) の 块 + ケーブル + フック)。update(dt) で 回る腕を ゆっくり 回す
  //  (周期 ~63s — 港の 遠景の クレーン と 違って "動く" クレーン)。
  //  位置 (29, 29): タイトル軌道 (半径 23..29) の 外。ジブの 先 (長さ 9) は
  //  中心から 41-9=32m まで しか 近づかない ので 軌道は クレーンに 入らない。
  //  マストの collider は 到達できる 低い所 (2.0m) だけ — "軌道は 一番高い物より上"
  //  (title-check) は ビルの 9.0m のまま 守られる (腕は 12m の 高さで 回る)。
  //  弾と 視線は rayTargets が 持つ (マストと 腕も 弾を 止める)。
  const CRANE = { x: 29, z: 29, mastH: 12.2, jib: 9, counter: 3.2 };
  instancedBoxes(matConcrete, [
    { x: CRANE.x, y: 0, z: CRANE.z, w: 1.8, h: 0.7, d: 1.8 }, // 基礎 (コンクリの 块)
  ]);
  addCollider(CRANE.x, 0, CRANE.z, 0.8, 2.0, 0.8); // 基礎 + マストの 低い所
  minimapRects.push({ x: CRANE.x, z: CRANE.z, w: 1.8, d: 1.8, h: 2.0 });
  instancedBoxes(matSteel, [
    { x: CRANE.x, y: 0.7, z: CRANE.z, w: 0.55, h: CRANE.mastH - 0.7, d: 0.55 }, // マスト
  ]);
  // 回る腕 (マストの 上端に pivot を 持つ group)。黄の 部分 (ジブ・反対側の 腕・
  //  旋回台・トロリー・フック) は 材质が 同じなので mergeGeometries で 1 mesh。
  const craneArm = new THREE.Group();
  craneArm.position.set(CRANE.x, CRANE.mastH, CRANE.z);
  root.add(craneArm);
  {
    const parts = [];
    const box = (w, h, d, x, y, z) => {
      const g = new THREE.BoxGeometry(w, h, d);
      g.translate(x, y, z);
      parts.push(g);
    };
    box(0.5, 0.5, 0.5, 0, -0.1, 0);                       // 旋回台
    box(CRANE.jib, 0.3, 0.3, CRANE.jib / 2, 0, 0);        // ジブ (+x 方面)
    box(CRANE.counter, 0.3, 0.5, -CRANE.counter / 2, 0, 0); // 反対側の 腕 (-x 方面)
    box(0.5, 0.35, 0.5, 6.5, -0.3, 0);                    // トロリー
    box(0.3, 0.3, 0.3, 6.5, -3.2, 0);                     // フック
    const armYellow = new THREE.Mesh(mergeGeometries(parts), matYellow);
    armYellow.castShadow = true;
    craneArm.add(armYellow);
    rayTargets.push(armYellow);
    // おもり (counterweight) の 块 (コンクリ) と ケーブル (鉄の 細い 棒): 影は 落とさない
    //  (重さの 台帳 — 12m の 高さの 影は 地面に 読めない)。
    const cwGeo = new THREE.BoxGeometry(1.1, 1.0, 0.9);
    cwGeo.translate(-CRANE.counter + 0.6, -0.35, 0);
    craneArm.add(new THREE.Mesh(cwGeo, matConcrete));
    const cableGeo = new THREE.BoxGeometry(0.05, 2.9, 0.05);
    cableGeo.translate(6.5, -1.75, 0);
    craneArm.add(new THREE.Mesh(cableGeo, matSteel));
  }
  // ゆっくり 回る: 0.1 rad/s = 一周 ~63s (タイトル軌道の "ゆっくり" と 似た 速度感)。
  const CRANE_SPEED = 0.1;
  let craneT = 0;
  // 回 32: 投光器の flicker (決まった 揺れ — sinの 合成。乱数なし。遺跡の 松明の
  // 回 26 と 同じ 決まり)。光の 水たまりと 光る頭が ごく ゆっくり 呼吸する。
  //   最小の 強さ: PointLight 46 × 0.94 = 43.2 / Spot 150 × 0.94 = 141
  //   (maps-check の "投光器の 強さ ≥ 20" の うち)
  //   光る頭: 1.5 × 0.88 (LAMP の linear 輝度) × 0.92 = 1.21 > bloom 閾値 0.82
  //   (回 8 の 決まり — 揺れの 最小でも 超えたまま を 先に 計算する)
  const LAMP_BASE = lampLights.map(l => l.intensity);
  const GLOW_BASE = matGlow.emissiveIntensity;
  const SHAFT_BASE = 0.10; // matShaft の opacity と 同じ (光の 筋も 平均に 合わせて 呼吸)
  function update(dt){
    craneT += dt;
    craneArm.rotation.y = craneT * CRANE_SPEED;
    const t = craneT;
    let avg = 0;
    for (let i = 0; i < lampLights.length; i++){
      const ph = i * 1.7; // 4 本は 位相を ずらす (一斉に 暗く ならない)
      const m = 1 + 0.04 * Math.sin(t * 2.3 + ph) + 0.02 * Math.sin(t * 5.7 + ph * 2.1);
      lampLights[i].intensity = LAMP_BASE[i] * m;
      avg += m;
    }
    avg /= lampLights.length;
    matGlow.emissiveIntensity = GLOW_BASE * (1 + 0.05 * Math.sin(t * 2.9) + 0.03 * Math.sin(t * 6.3));
    matShaft.opacity = SHAFT_BASE * (1 + 2.0 * (avg - 1)); // avg−1 ∈ ±0.06 → opacity 0.088〜0.112
  }

  // ---- 資材の 山 6 つ (この回の項目 N01c。遮蔽物 — collider + rayTargets あり) ----
  // 鉄骨の 束 ×2 (3 本の 棒: 下 2 + 上 1)・合板の 積み上げ ×2 (段が ずれた 2 枚)・
  // 袋の 山 ×2 (つぶれた 球 5 個)。今ある 資材の 山 3 つと 合わせて 計 9 つ。
  const bundleDefs = [ [-14, 24, 4], [4, -29, 4] ]; // [x, z, 長さ]
  const bundleItems = [];
  for (const [x, z, len] of bundleDefs){
    for (const [oy, oz] of [[0, -0.32], [0, 0.32], [0.3, 0]]){
      bundleItems.push({ x, y: oy, z: z + oz, w: len, h: 0.3, d: 0.3 });
    }
    addCollider(x, 0, z, len, 0.6, 1.0);
    minimapRects.push({ x, z, w: len, d: 1.0, h: 0.6 });
  }
  instancedBoxes(matSteel, bundleItems);

  const stackDefs = [ [-28, -8, 0], [20, 12, 1] ]; // [x, z, rot(0=長い辺が x 方向)]
  const stackItems = [];
  for (const [x, z, rot] of stackDefs){
    const w = rot === 0 ? 2.4 : 1.4, d = rot === 0 ? 1.4 : 2.4;
    stackItems.push({ x, y: 0, z, w, h: 0.55, d });
    stackItems.push({ x: x + (rot === 0 ? 0.2 : 0), y: 0.55,
                      z: z + (rot === 0 ? 0 : 0.2), w: w * 0.75, h: 0.4, d: d * 0.75 });
    addCollider(x, 0, z, w, 0.95, d);
    minimapRects.push({ x, z, w, d, h: 0.95 });
  }
  instancedBoxes(matPly, stackItems);

  // 袋 (セメント袋の 山): つぶれた 球を 5 個 1 山に (下 3 + 上 2)。
  const bagDefs = [ [-4, -28], [26, -22] ];
  const bagMat = new THREE.MeshStandardMaterial({
    color: shade(PLY, 1.35, 0.5), roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3 });
  const bagGeo = new THREE.SphereGeometry(0.42, 8, 6);
  const bagIM = new THREE.InstancedMesh(bagGeo, bagMat, bagDefs.length * 5);
  const bagSpots = [];
  for (const [x, z] of bagDefs){
    bagSpots.push([x - 0.55, 0.26, z], [x, 0.26, z - 0.15], [x + 0.55, 0.26, z + 0.1],
                  [x - 0.28, 0.72, z], [x + 0.28, 0.72, z + 0.05]);
    addCollider(x, 0, z, 2.0, 1.0, 1.2);
    minimapRects.push({ x, z, w: 2.0, d: 1.2, h: 1.0 });
  }
  bagSpots.forEach(([x, y, z], i) => {
    _pv.set(x, y, z); _sv.set(1.2, 0.65, 0.9);
    bagIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
  });
  bagIM.instanceMatrix.needsUpdate = true;
  bagIM.computeBoundingSphere();
  root.add(bagIM);
  rayTargets.push(bagIM);

  // ---- コーン 12 本 (小物。視覚のみ — collider / rayTargets / 影 なし) ----
  // 安全の黄 (site パレット)。通り道と 資材の 山の まわりに 置く。
  const coneDefs = [ [0, 20], [-8, 8], [8, 2], [-16, -4], [12, -14], [24, -2],
                     [-12, 16], [2, 14], [20, 24], [-24, 16], [10, -2], [-2, 4] ];
  const coneGeo = new THREE.ConeGeometry(0.24, 0.62, 8);
  coneGeo.translate(0, 0.31, 0); // 底を y=0 に (地面に 座る)
  const coneIM = new THREE.InstancedMesh(coneGeo, matYellow, coneDefs.length);
  coneDefs.forEach(([x, z], i) => {
    _pv.set(x, 0, z); _sv.set(1, 1, 1);
    coneIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
  });
  coneIM.instanceMatrix.needsUpdate = true;
  coneIM.castShadow = false;
  coneIM.receiveShadow = true;
  coneIM.computeBoundingSphere();
  root.add(coneIM);

  // ---- 回 22 (N16): 小物 18 個 (ドラム缶 6 / ケーブルの 巻き 4 / 一輪車 3 /
  //  工具箱 5)。G26 "その場所にある小物 (建築現場 = ケーブルの巻き・ドラム缶・
  //  一輪車・工具箱)"。視覚のみ — collider / rayTargets には 入れない (コーンと
  //  同じ 決まり): cover (colliders.length) と ボットの 移動は 不変。
  //  位置は collider・巡回点・出生点・pickups の 外を 選んだ (tools/_n16-verify.mjs)。
  //  propCount = コーン 12 + 18 = 30。
  const matCoil = new THREE.MeshStandardMaterial({
    name: 'site-coil', color: shade(DUSK, 0.75, 0.9), roughness: 0.92, metalness: 0.05, envMapIntensity: 0.3 });
  const matToolbox = new THREE.MeshStandardMaterial({
    name: 'site-toolbox', color: shade(YELLOW, 0.82, 0.95), roughness: 0.55, metalness: 0.45, envMapIntensity: 0.7 });

  // ドラム缶 6 本 (5 本 立ち + 1 本 横向き)。鉄の さび (鉄骨の matSteel と 同じ)。
  const drumDefs = [ [-19.5, -25], [24, -9], [26.5, -7.5], [-22, 4], [11, 23], [-15.5, -25.5, 1] ];
  const drumGeo = new THREE.CylinderGeometry(0.34, 0.34, 0.92, 10); // 中心 基準 (横向き用)
  const drumIM = new THREE.InstancedMesh(drumGeo, matSteel, drumDefs.length);
  drumDefs.forEach(([x, z, onSide], i) => {
    if (onSide){
      _q.setFromEuler(new THREE.Euler(0, 0.4, Math.PI / 2)); // 横向き: 軸を x 方面へ
      _pv.set(x, 0.34, z);
    } else {
      _q.identity();
      _pv.set(x, 0.46, z);
    }
    _sv.set(1, 1, 1);
    drumIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
  });
  _q.identity();
  drumIM.instanceMatrix.needsUpdate = true;
  drumIM.name = 'site-drum';
  drumIM.castShadow = true;  // 影を 落とす (caster 16 → 18。予算の うち)
  drumIM.receiveShadow = true;
  drumIM.computeBoundingSphere();
  root.add(drumIM);

  // ケーブルの 巻き 4 個: 2 段の torus を 重ねる (港の 縄巻 と 同じ 形。紺の ゴム)。
  const coilGeo = mergeGeometries([
    new THREE.TorusGeometry(0.44, 0.13, 6, 12).rotateX(-Math.PI / 2).translate(0, 0.13, 0),
    new THREE.TorusGeometry(0.30, 0.10, 5, 9).rotateX(-Math.PI / 2).translate(0, 0.31, 0),
  ]);
  const coilDefs = [ [-20, -16], [6, -24], [18, 10], [-9, -3] ];
  const coilIM = new THREE.InstancedMesh(coilGeo, matCoil, coilDefs.length);
  coilDefs.forEach(([x, z], i) => {
    _pv.set(x, 0, z); _sv.set(1, 1, 1);
    coilIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
  });
  coilIM.instanceMatrix.needsUpdate = true;
  coilIM.name = 'site-coil';
  coilIM.castShadow = false; // 視覚のみ (caster 予算)
  coilIM.receiveShadow = true;
  coilIM.computeBoundingSphere();
  root.add(coilIM);

  // 一輪車 3 台: 台 + 車輪 + 脚 2 + 取っ手 2 を mergeGeometries で 1 台 1 geometry。
  // 安全の黄 (matYellow — 手すり・コーン・クレーンの腕 と 同じ 材質)。
  const wbParts = [];
  const wbox = (w, h, d, x, y, z) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); wbParts.push(g); };
  wbox(0.62, 0.26, 0.95, 0, 0.62, 0);            // 台
  wbox(0.50, 0.10, 0.78, 0, 0.76, 0);            // 台の 縁 (中が 見える 段)
  {
    const wheel = new THREE.CylinderGeometry(0.17, 0.17, 0.08, 10);
    wheel.rotateZ(Math.PI / 2);
    wheel.translate(0, 0.17, 0.62);
    wbParts.push(wheel);
  }
  wbox(0.06, 0.50, 0.06, -0.24, 0.25, 0.30);     // 脚 2
  wbox(0.06, 0.50, 0.06, 0.24, 0.25, 0.30);
  wbox(0.06, 0.06, 0.70, -0.24, 0.55, -0.30);    // 取っ手 2
  wbox(0.06, 0.06, 0.70, 0.24, 0.55, -0.30);
  const wbGeo = mergeGeometries(wbParts);
  const wbDefs = [ [-4, -22, 0.7], [16, -10, -1.9], [-16, 14, 2.6] ]; // [x, z, yaw]
  const wbIM = new THREE.InstancedMesh(wbGeo, matYellow, wbDefs.length);
  wbDefs.forEach(([x, z, yaw], i) => {
    _q.setFromEuler(new THREE.Euler(0, yaw, 0));
    _pv.set(x, 0, z); _sv.set(1, 1, 1);
    wbIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
  });
  _q.identity();
  wbIM.instanceMatrix.needsUpdate = true;
  wbIM.name = 'site-wheel';
  wbIM.castShadow = false;
  wbIM.receiveShadow = true;
  wbIM.computeBoundingSphere();
  root.add(wbIM);

  // 工具箱 5 個 (安全の黄の 深い版)。箱なので instancedBoxes (rayTargets には 入れない)。
  const tbDefs = [ [-12, -8], [-1, -12], [20, -16], [-24, -16], [10, 8] ];
  const tbItems = tbDefs.map(([x, z]) => ({ x, y: 0, z, w: 0.75, h: 0.34, d: 0.38 }));
  const tbIM = instancedBoxes(matToolbox, tbItems, { raycast: false });
  tbIM.name = 'site-toolbox';

  // ---- 回 31 (M09): ショベルの 形の 重機 1 台 ----
  // 項目の "ショベルの 形の 重機 1 台"。クローラ + 本体 + キャブ + ブーム/
  // アーム/バケット を mergeGeometries で 1 mesh に まとめる (頂点色: 安全の黄 /
  // 鉄骨の灰 / 暗い 鉄。材质は 1 つなので mesh +1・draw call +1)。
  // 位置 (−27, 27): 南西の 隅の 空き所 (tools/_n31-clear.mjs で collider・巡回点・
  // 出生点・pickups・階段の 帯から の 距離を 検査)。yaw π/4 で マップの 中心方面。
  // collider は 回転後の geometry の bounding box (上端 1.5 m = 步き上がれない・
  // 弾と 視線を 止める)。rayTargets には 入れる (実体のある 物)。
  const EX = { x: -27, z: 27, yaw: Math.PI / 4 };
  const exParts = [];
  const exBox = (w, h, d, x, y, z, col, rotZ = 0) => {
    const g = new THREE.BoxGeometry(w, h, d);
    if (rotZ) g.rotateZ(rotZ);
    g.translate(x, y, z);
    exParts.push({ g, col });
  };
  const EX_Y = shade(YELLOW, 1, 1);            // 安全の黄 (本体・キャブ・ブーム)
  const EX_D = shade(STEEL, 0.42, 0.9);        // 暗い 鉄 (クローラ・おもり)
  const EX_W = shade(STEEL, 0.62, 0.9);        // 車輪 (クローラの 中)
  const EX_G = shade(DUSK, 0.9, 1.1);          // 窓 (夕闇の紺の 深い版)
  exBox(2.9, 0.55, 0.42, 0, 0.28, 0.78, EX_D);   // クローラ 左右
  exBox(2.9, 0.55, 0.42, 0, 0.28, -0.78, EX_D);
  for (const wx of [-0.9, 0, 0.9]) for (const wz of [0.78, -0.78]){
    const g = new THREE.CylinderGeometry(0.2, 0.2, 0.46, 8);
    g.rotateX(Math.PI / 2);
    g.translate(wx, 0.28, wz);
    exParts.push({ g, col: EX_W });
  }
  exBox(2.3, 0.5, 1.5, -0.1, 0.8, 0, EX_Y);      // 本体
  exBox(0.7, 0.62, 1.4, -1.05, 1.0, 0, EX_D);    // おもり (counterweight)
  exBox(1.0, 0.95, 1.05, 0.3, 1.55, -0.28, EX_Y); // キャブ
  exBox(0.06, 0.6, 0.8, 0.83, 1.62, -0.28, EX_G); // 窓 (正面 = +x)
  exBox(2.0, 0.34, 0.3, 1.55, 1.95, 0, EX_Y, Math.PI / 4);  // ブーム (上へ)
  exBox(2.1, 0.26, 0.26, 2.7, 1.6, 0, EX_Y, -1.05);         // アーム (下へ)
  exBox(0.7, 0.5, 0.8, 3.15, 0.5, 0, EX_Y, -0.35);          // バケット
  exBox(0.24, 0.08, 0.1, 3.5, 0.28, 0.22, EX_D);            // 歯 2
  exBox(0.24, 0.08, 0.1, 3.5, 0.28, -0.22, EX_D);
  {
    const g = new THREE.CylinderGeometry(0.07, 0.07, 0.55, 6); // 排気管
    g.translate(-0.7, 1.35, 0.45);
    exParts.push({ g, col: shade(STEEL, 1, 1) });
  }
  // 頂点色を 足して merge (mergeGeometries は 属性が 揃わないと  null)
  for (const p of exParts){
    const n = p.g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++){ arr[i * 3] = p.col.r; arr[i * 3 + 1] = p.col.g; arr[i * 3 + 2] = p.col.b; }
    p.g.setAttribute('color', new THREE.Float32BufferAttribute(arr, 3));
  }
  const exGeo = mergeGeometries(exParts.map(p => p.g));
  exGeo.rotateY(EX.yaw);
  exGeo.translate(EX.x, 0, EX.z);
  exGeo.computeBoundingBox();
  exGeo.computeBoundingSphere();
  const exMat = new THREE.MeshStandardMaterial({
    name: 'site-excavator', vertexColors: true, roughness: 0.55, metalness: 0.4, envMapIntensity: 0.8 });
  const exMesh = new THREE.Mesh(exGeo, exMat);
  exMesh.name = 'site-excavator';
  exMesh.castShadow = true;
  exMesh.receiveShadow = true;
  root.add(exMesh);
  rayTargets.push(exMesh);
  const exBB = exGeo.boundingBox;
  addCollider(EX.x, 0, EX.z, exBB.max.x - exBB.min.x, 1.5, exBB.max.z - exBB.min.z);
  minimapRects.push({ x: EX.x, z: EX.z, w: exBB.max.x - exBB.min.x, d: exBB.max.z - exBB.min.z, h: 2.2 });

  // ---- 回 22 (N16): 投光器の 光の筋 (4 本 × 2 層 = 8 面) ----
  // 柱の 頭 (y=4.7) から 地面 まで 開いた 円錐を additiv で 重ねる "見かけの" 光の筋。
  // 明かりは 増やさない (重さの 台帳: 明かり ≤ 8 のまま) — 面だけで "光が 差す" を 作る。
  // 内側の 層は 半分 の スケール (中心が 明るく 読める)。fog は false (additiv + fog
  // は 灰色を 足して 筋が 濁る)。影は 落とさない・rayTargets にも 入れない。
  const shaftGeo = new THREE.CylinderGeometry(0.16, 1.5, 4.7, 12, 1, true);
  shaftGeo.translate(0, -2.35, 0); // 上端を y=0 に (instance を 柱の 頭に 置く)
  const matShaft = new THREE.MeshBasicMaterial({
    name: 'site-shaft', color: shade(LAMP, 1, 1), transparent: true, opacity: 0.10,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const shaftIM = new THREE.InstancedMesh(shaftGeo, matShaft, lamps.length * 2);
  lamps.forEach(([x, ly, z], i) => {
    for (let k = 0; k < 2; k++){
      const s = k === 0 ? 1 : 0.5;
      _pv.set(x, ly, z); _sv.set(s, 1, s);
      shaftIM.setMatrixAt(i * 2 + k, _m4.compose(_pv, _q, _sv));
    }
  });
  shaftIM.instanceMatrix.needsUpdate = true;
  shaftIM.name = 'site-shaft';
  shaftIM.castShadow = false;
  shaftIM.receiveShadow = false;
  shaftIM.renderOrder = 3; // 透明の 面 (接地の影より 後)
  shaftIM.computeBoundingSphere();
  root.add(shaftIM);

  // ---- 回 22 (N16): 鉄骨の 足もとの 接地の影 (港・遺跡と 同じ 流儀) ----
  // ビルの 柱 9 + 投光器の 柱 4 + 鉄の 柱 4 + クレーンの 基礎 1 = 18 枚。
  // 放射状グラデーションの 暗い 染みの 平面 1 つの InstancedMesh (draw call +1)。
  const contactItems = [];
  for (const cx of colXs) for (const cz of colZs) contactItems.push({ x: cx, z: cz, w: 1.5, d: 1.5 });
  for (const [x, z] of [[-14, -24], [14, -2], [-12, 22], [24, -24]]) contactItems.push({ x, z, w: 1.3, d: 1.3 });
  for (const [x, z] of [[-24, -12], [20, -20], [-6, 10], [24, 6]]) contactItems.push({ x, z, w: 1.6, d: 1.6 });
  contactItems.push({ x: CRANE.x, z: CRANE.z, w: 2.4, d: 2.4 });
  {
    const csTex = new THREE.CanvasTexture(contactShadowTexture());
    csTex.colorSpace = THREE.SRGBColorSpace;
    const csMat = new THREE.MeshBasicMaterial({ name: 'site-contact', map: csTex, transparent: true, depthWrite: false });
    const csGeo = new THREE.PlaneGeometry(1, 1);
    csGeo.rotateX(-Math.PI / 2); // 地面に 寝かせる (法線 +y)
    const csIM = new THREE.InstancedMesh(csGeo, csMat, contactItems.length);
    contactItems.forEach((it, i) => {
      _pv.set(it.x, 0.03, it.z); // 土 (y=0) と コンクリ slab (y=0.02) より 上
      _sv.set(it.w, 1, it.d);
      _m4.compose(_pv, _q, _sv);
      csIM.setMatrixAt(i, _m4);
    });
    csIM.instanceMatrix.needsUpdate = true;
    csIM.name = 'site-contact';
    csIM.castShadow = false;
    csIM.receiveShadow = true;
    csIM.renderOrder = 2;
    csIM.computeBoundingSphere();
    root.add(csIM);
  }

  // ---- 回 22 (N16): 遠景 — 夕闇の 街の 灯り と 遠くの クレーンの 影 ----
  // 仮囲いの 外 (半径 ~55-105) に 街の 块 (低い 建物) と タワークレーンの
  // シルエットと 煙突を 1 つの InstancedMesh に  まとめる (draw call +1)。
  // 影は 落とさない・receiveShadow も false (harbor の 遠景 と 同じ 決まり)・
  // rayTargets には 入れない。色は 紺の 明Variation (instanceColor) — 太陽側
  // (北西) の 建物は だけ 橙の 暗い版 (mix せず 系統内の 色を 選ぶ: 補間の hue
  // が 5色の 系統外に 落ちる のを 避ける — 港の 回 41 の 教訓)。
  const matFar = new THREE.MeshStandardMaterial({
    name: 'site-far', color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.25 });
  const farItems = [];
  const farBox = (x, y, z, w, h, d, lMult, warm) => {
    farItems.push({ x, y, z, w, h, d, color: warm ? shade(YELLOW, 0.5, 0.75) : shade(DUSK, lMult, 1.0) });
  };
  // 街の 块 (12 棟)。北西の 3 棟 (太陽側) だけ 暖色。
  const cityDefs = [
    [-60, -40, 14, 12, 10, 1], [-75, -10, 10, 16, 12, 1], [-40, 65, 16, 14, 10, 0],
    [0, 75, 12, 18, 10, 0], [40, 60, 14, 10, 12, 0], [70, 35, 10, 15, 10, 0],
    [75, -5, 12, 20, 12, 0], [60, -45, 14, 12, 10, 0], [20, -70, 12, 16, 10, 1],
    [-20, -70, 10, 10, 12, 1], [-65, 30, 12, 9, 14, 0], [-85, 15, 8, 7, 8, 0],
  ];
  for (const [x, z, w, h, d, warm] of cityDefs){
    farBox(x, 0, z, w, h, d, 1.35, !!warm);
  }
  // 遠くの タワークレーン 3 基 (マスト + ジブ + 反対側の 腕 + 運転席)。
  // ジブは マップ方面 (中心の 方) へ。軸は 中心方面の 支配軸に 合わせる。
  for (const [x, z] of [[-70, -55], [80, 20], [10, -85]]){
    const dx = -x, dz = -z;
    const alongX = Math.abs(dx) > Math.abs(dz);
    const sx = Math.sign(dx), sz = Math.sign(dz);
    farBox(x, 0, z, 1.2, 22, 1.2, 1.3, false);                                   // マスト
    if (alongX) farBox(x + sx * 7, 22, z, 14, 0.7, 0.7, 1.4, false);             // ジブ
    else farBox(x, 22, z + sz * 7, 0.7, 0.7, 14, 1.4, false);
    if (alongX) farBox(x - sx * 2.5, 22, z, 4.5, 0.9, 0.9, 1.3, false);          // 反対側の 腕
    else farBox(x, 22, z - sz * 2.5, 0.9, 0.9, 4.5, 1.3, false);
    farBox(x, 20.6, z, 1.5, 1.5, 1.5, 1.35, false);                              // 運転席
  }
  // 煙突 2 本 (細くて 高い — skyline の 縦の 要素)。
  farBox(45, 0, 70, 1.8, 26, 1.8, 1.25, false);
  farBox(-50, 0, 55, 1.8, 22, 1.8, 1.25, false);
  const farIM = new THREE.InstancedMesh(UNIT_BOX, matFar, farItems.length);
  farItems.forEach((it, i) => {
    _pv.set(it.x, it.y + it.h / 2, it.z); _sv.set(it.w, it.h, it.d);
    farIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
    farIM.setColorAt(i, it.color);
  });
  farIM.instanceMatrix.needsUpdate = true;
  if (farIM.instanceColor) farIM.instanceColor.needsUpdate = true;
  farIM.name = 'site-far';
  farIM.castShadow = false;
  farIM.receiveShadow = false;
  farIM.computeBoundingSphere();
  root.add(farIM);

  // 街の 灯り: 建物の 中心方面の 面 に 付けた 小さな 窓 (作業灯の 暖色)。
  // MeshBasic + fog false — 遠くでも 消えずに "街の 灯り" として 残る
  // (星と 同じ 流儀)。輝度は bloom 閾値 0.82 の around (回 8 の 決まり)。
  const cityLightDefs = [];
  for (const [x, z, w, h, d] of [cityDefs[1], cityDefs[2], cityDefs[4], cityDefs[6], cityDefs[8], cityDefs[3], cityDefs[7]]){
    const faceX = Math.abs(x) > Math.abs(z); // 中心方面の 面 (x 面 or z 面)
    for (let k = 0; k < 4; k++){
      const off = [-2.6, -0.9, 0.8, 2.5][k];
      const y = Math.min(2.6 + k * 3.1, h - 1.6);
      if (y < 1.6) continue;
      if (faceX){
        cityLightDefs.push({ x: x + (x > 0 ? -1 : 1) * (w / 2 + 0.08), y, z: z + off, w: 0.14, h: 0.5, d: 0.7 });
      } else {
        cityLightDefs.push({ x: x + off, y, z: z + (z > 0 ? -1 : 1) * (d / 2 + 0.08), w: 0.7, h: 0.5, d: 0.14 });
      }
    }
  }
  const matCity = new THREE.MeshBasicMaterial({ name: 'site-city', color: 0xffffff, fog: false });
  const cityIM = new THREE.InstancedMesh(UNIT_BOX, matCity, cityLightDefs.length);
  cityLightDefs.forEach((it, i) => {
    _pv.set(it.x, it.y, it.z); _sv.set(it.w, it.h, it.d);
    cityIM.setMatrixAt(i, _m4.compose(_pv, _q, _sv));
    cityIM.setColorAt(i, shade(LAMP, 0.92 + (i % 3) * 0.08, 1));
  });
  cityIM.instanceMatrix.needsUpdate = true;
  if (cityIM.instanceColor) cityIM.instanceColor.needsUpdate = true;
  cityIM.name = 'site-city';
  cityIM.castShadow = false;
  cityIM.receiveShadow = false;
  cityIM.computeBoundingSphere();
  root.add(cityIM);

  // ---- 明かりと 影 (ART: 半球光 + 影を 落とす 平行光 1 本) ----
  const hemi = new THREE.HemisphereLight(shade(DUSK, 1.7, 0.85), shade(PLY, 0.65, 0.7), 0.9);
  root.add(hemi);
  const sun = new THREE.DirectionalLight(shade(YELLOW, 1.1, 0.8), 2.4);
  sun.position.copy(SUN_POS);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  sun.shadow.camera.updateProjectionMatrix(); // 境界を 変えたら 必ず (回 3 の 教訓)
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  // 回 22 (N16): 7 → 5。鉄骨の 影を "整える" — 7 は 強すぎた (骨組みの 影が
  // 溶けて 読めなかった)。5 でも 柔らかさは 保つ (ART G26: 影を 柔らかく)。
  sun.shadow.radius = 5;
  sun.target.position.set(0, 0, 0);
  root.add(sun);
  root.add(sun.target);
  // 霧 (遠くが 夕闇の紺に 溶ける)。
  const fog = new THREE.Fog(shade(DUSK, 1.35, 0.8).getHex(), 30, 125);
  scene.fog = fog;

  // ---- dispose: マップが 足した物を 全部 scene から 外して 片付ける
  //   (harbor と 同じ — 回 24: 実装は disposekit.js に 1 つ。
  //    前の版は bumpMap slot が 抜けていた。多重 dispose は フラグで 止める) ----
  let disposed = false;
  function dispose(){
    if (disposed) return;
    disposed = true;
    scene.remove(root);
    disposeTree(root);
    scene.fog = null;
  }

  // 回 33 (M11): 階をまたぐ 高い 巡回点 (2 階の 通路・梁・足場・3 階)。
  //   botClimbs (下の 上り口) が この 点を 読む — ボットは 巡回点の 順に
  //   上の階へ 上がる (低い階の 点を 先に 通ると その階に 着いてから 上へ)。
  const WP_2F_E    = [1.25, -16, 3.0];     // 2 階 東通路
  const WP_2F_J    = [-0.4, -15, 3.0];     // 2 階 東通路 西縁 (梁 z=-15 の 取り付き)
  const WP_BEAM    = [-5, -15, 3.0];       // 梁 z=-15 (露出区間 = 通路)
  const WP_SCAF    = [3.5, -15, 3.0];      // 足場の 上の 床 (2 階 東通路と flush)
  const WP_3F      = [-6.2, -18.75, 6.0];  // 3 階 西の 床 (足場の 階段の 上り切り)
  const WP_3F_BEAM = [-9, -15, 6.0];       // 3 階 西縁の 梁 (x=-9・6.0水準)

  return {
    id: 'site',
    half: MAP_HALF,
    // G26 の mapInfo 用: 坂 besides の 階段の 数 (ビルへの 階段 + 回 33 の
    // 2 階 → 3 階の 足場の 階段 = 2 本)。mapInfo().stairs = slopes.length + stairCount。
    stairCount: 2,
    // 回 93 (N04 / G26): 階段の 寸法の 台帳 (地面 → 2 階の ビルの 階段 +
    //   回 33 の 2 階 → 3 階の 足場の 階段。どちら も 12 段 × 0.25 m)。
    //   値の 妥当性は tools/maps-check.mjs が 検査する。
    stairSpecs: [
      { stepH: 0.25, stepD: 0.3, stepW: 1.5 },
      { stepH: 0.25, stepD: 0.3, stepW: 1.5 },
    ],
    // 回 33 (M11): "今の階" の 帯 (HUD の floorLabel と minimapRects.floor の
    //   濃淡が 読む)。1F = 地面と 足場の 下段 (1.5) / 2F = 通路と 梁 (3.0) /
    //   3F = 西の 床と 上の 梁 (6.0)。y は 足元 (床に 立つ 高さ) で 見る。
    floors: [
      { y0: 0,   y1: 2.4,          label: '1F' },
      { y0: 2.4, y1: 5.4,          label: '2F' },
      { y0: 5.4, y1: Infinity,     label: '3F' },
    ],
    colliders,
    // 回 18 (N12): 遮蔽物の一覧 (ボットが 隠れる時に 読む マップの データ)。
    cover: coverFromColliders(colliders),
    rayTargets,
    minimapRects,
    slopes,
    glowMeshes: [glowIM],
    playerSpawn: { x: 0, z: 28, yaw: 0 }, // yaw 0 = -z (マップの 中心方面)
    botSpawns: [
      { x: -26, z: -26 }, { x: 26, z: -26 }, { x: -26, z: 22 }, { x: 26, z: 16 },
    ],
    botWaypoints: [
      // 巡回点 21 個 (回の項目: 8 つ以上)。回 33 (M11): 階をまたぐ 高い点を
      //   足した — bot 1 は 2 階 東通路 → 梁の 取り付き → 梁の上、bot 3 は
      //   2 階 東通路 → 足場の 床 → 3 階 → 3 階の 梁。bot 4 の 資材の 段
      //   (y=1.2) は 従来どおり (坂で 登れる)。合計 8 つの 高い点 (y > 0.5)。
      //   高い点は botClimbs の 上り口を 通って 上がる (順が 大事: 低い階の
      //   点を 先に 通ると その階に 着いてから 次の 上り口を 使えます)。
      [ [-16, -22], [-4, -16], [8, -22], [16, -14], WP_2F_E, WP_2F_J, WP_BEAM ],
      [ [-24, -6], [-18, 6], [-24, 14] ],
      [ [22, -6], [16, 2], [24, 8], WP_2F_E, WP_SCAF, WP_3F, WP_3F_BEAM ],
      [ [-6, 24], [8, 26], [PLAT.x, PLAT.z, PLAT.h], [8, 26] ],
    ],
    // 高い所への上り口: 資材の 段 (坂の 低い端 の 外 を via に 寄せる = harbor と 同じ)
    //   + 回 33 (M11): ビル (地面 → 2 階は 東側の コンクリの 階段・2 階 → 3 階は
    //   北通路の 足場の 階段)。via は "頂上へ 直行する 直線が 階段を 通る" 地点。
    //   2 階 → 3 階の via (-1.2, -18.75) は 2 階の 北通路の 上 (階段の 東側)
    //   — ボットは 2 階に 着いてから この via → 階段を 登って 3 階へ 行く。
    botClimbs: [
      { top: [PLAT.x, PLAT.z, PLAT.h], via: [[7, 18]] },
      { top: WP_2F_E, via: [[1.25, -9.5]] },
      { top: WP_3F, via: [[-1.2, -18.75]] },
    ],
    // 体力の箱 (どのマップも 2 つ)。平地で 坂と 遮蔽物の 外 (pickups-check が 検査)。
    pickups: [
      { x: -6, z: 6 },
      { x: 20, z: -12 },
    ],
    // 小物の数 (G26 の mapInfo 用): コーン 12 + 回 22 の 小物 18
    // (ドラム 6 + ケーブルの巻き 4 + 一輪車 3 + 工具箱 5)。資材の山は 遮蔽物なので cover 側。
    propCount: coneDefs.length + 18,
    // 毎フレームの動き: クレーンの腕が ゆっくり 回る (main.js は optional チェック)。
    update,
    sky: skyMesh,
    hemi,
    sun,
    fog,
    lamps: lampLights,
    dispose,
  };
}