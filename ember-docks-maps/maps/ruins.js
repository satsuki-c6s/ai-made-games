// maps/ruins.js — 砂に埋もれた古い神殿の跡マップ (G24 の 2 マップ目)。
// harbor.js と "同じ形" を返す (maps/index.js の mapShapeProblems が検査する):
//   build(scene) で作り・dispose() で全部片付ける。
//
// このマップの 色は ART G24 の 遺跡パレット (5 色):
//   砂岩 #D8C3A0 / 古い石 #8A7F72 / 苔の緑 #5E7A4A / 空の青 #7FA7C9 / 炎の橙 #F2A541
// 空は "昼" (skytex.js の daySkyTexture)、日は "高い午後" (高度 ~43°)。
// 港の 夕方 (低い太陽・橙の空) と は 逆に、影が 短く 地面が 明るい 昼の遺跡。
//
// 構成 (M03 の 項目):
//   - 砂地 70m × 70m (端から端まで 70m = 60〜80 の範囲)
//   - 崩れた柱 15 本 (高さのばらばらな円柱。台座・冠も付く)
//   - 壊れた石の壁 10 枚 (苔むした物もある)
//   - 3 段の基壇 (1 段 0.8m。東面の 瓦礫の坂 + 段を 飛ぶ で 登れる)
//   - 倒れた石の梁 4 本
//   - 崩れた階段 (下り 3 段は 歩ける。上の 2 段は 崩れて 转がっている)
//   - 通り道 3 本 (石敷き。南北 2 + 東西 1)
//   - 松明 (火鉢) 4 つ (炎の橙の 光る物 + PointLight 4 本)
//   - 小物 (M18 / G24 3 周目): 壺 8・松明の 台 4・砕けた 像の 台座 3・草の 束 19
//     (砂岩・古い 石・苔・炎の 橙 の 5 色から。松明の 炎は 火鉢の 炎と
//     同じ glowIM に 混ぜる = mesh を 増やさず、光も 足さない)
//   - 遠くの 山 (G24 2 周目: 2 重の シルエット。fog: false + 大気の 遠近法)
//   - 砂ぼこり (G24 2 周目: 風に 流れる粒の Points。world.update が 動かす)
//   - プレイヤーとボットの出る所・体力の箱 2 か所
import * as THREE from 'three';
import { stoneTexture, sandTexture, pavingTexture, glowRuneTexture, dustTexture, shade } from '../textures.js';
import { daySkyTexture } from '../skytex.js';

export const MAP_HALF = 35; // マップは -35..35 (70m)

// ---- 遺跡パレット (ART G24。5 色そのもの) ----
const SANDSTONE = 0xD8C3A0; // 砂岩 (柱・基壇・砂地の地)
const OLDSTONE  = 0x8A7F72; // 古い石 (壁・梁・階段)
const MOSS      = 0x5E7A4A; // 苔の緑 (石の根元・斑点)
const SKYBLUE   = 0x7FA7C9; // 空の青 (空・霧・半球光の空)
const FIRE      = 0xF2A541; // 炎の橙 (松明の炎)

// 高い午後の日 (港は 高度 ~18° の夕日)。影は 短く、地面は 明るい。
// envmap.js は world.sun.position から 映り込みの 向きを 読むので、
// ここの 定数は "影の向き" と "映り込みの向き" を 必ず 揃える。
// 回 86: 方位を 北西 (-30,-20) から 西寄り (-34,+6) に 動かした。
// 従来は 太陽が 北西に あり、カメラ (南から 北を 見る) に 向く 面が
// 全部 影の 側で、柱が "黒い 切り抜き" に 読めていた。西寄りに すると
// 南面が かすかに 受け、西面が 強く 受けて 柱に 形が 出る。
// 高度は ~43° のまま ("高い 日の光" は そのまま)。
export const SUN_POS = new THREE.Vector3(-34, 32, 6); // 高度 ~43° の 高い日

// 太陽の "空の位置" を 球の uv で 表す (harbor.js の sunSkyParams と 同じ 式)。
export function sunSkyParams(){
  const elDeg = Math.atan2(SUN_POS.y, Math.hypot(SUN_POS.x, SUN_POS.z)) * 180 / Math.PI;
  const u = ((Math.atan2(SUN_POS.z, -SUN_POS.x) / (2 * Math.PI)) % 1 + 1) % 1;
  return { u, elDeg };
}

// ---- 色の系統 (harbor.js の farColor と 同じ 決まり) ----
// 5 色の hue 帯: 暖 [7,50] / 寒 [196,228]。補間の 途中で 紫や緑に 落ちないか
// 確かめて、系統外なら 寒色に 戻す (ART: 5 色の 明暗 variation だけ)。
const _hsl = { h: 0, s: 0, l: 0 };
function inPaletteHue(c){
  c.getHSL(_hsl, THREE.SRGBColorSpace);
  const h = _hsl.h * 360;
  return (h >= 7 && h <= 50) || (h >= 196 && h <= 228);
}

export function buildRuins(scene){
  const root = new THREE.Group();
  root.name = 'map-ruins';
  scene.add(root);

  const colliders = [];
  const rayTargets = [];
  const minimapRects = [];
  const slopes = [];

  function addCollider(x, y, z, w, h, d){
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x - w/2, y, z - d/2),
      new THREE.Vector3(x + w/2, y + h, z + d/2)));
  }

  // ---- 空 (昼のグラデーションの球) ----
  let skyMesh = null;
  {
    const skyTex = new THREE.CanvasTexture(daySkyTexture(512, sunSkyParams()));
    skyTex.colorSpace = THREE.SRGBColorSpace;
    const sky = new THREE.Mesh(
      new THREE.SphereGeometry(300, 12, 16),
      new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })
    );
    sky.name = 'sky';
    root.add(sky);
    skyMesh = sky;
  }

  // ---- 材質 ----
  // 色マップは sRGB、roughnessMap は NoColorSpace ( harbor.js と 同じ 決まり)。
  function makeTexPair(pair, repeatX = 1, repeatY = 1){
    const map = new THREE.CanvasTexture(pair.color);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 4;
    map.repeat.set(repeatX, repeatY);
    const rough = new THREE.CanvasTexture(pair.rough);
    rough.wrapS = rough.wrapT = THREE.RepeatWrapping;
    rough.colorSpace = THREE.NoColorSpace;
    rough.anisotropy = 4;
    rough.repeat.set(repeatX, repeatY);
    return { map, rough };
  }

  // 回 86: 港の コンクリ (surfacetex) でなく 遺跡専用の 模様 (ruinstex)。
  // 石 = 継ぎ目・ひび・欠け・苔 / 砂 = さざなみ・吹きだまり・乾いた ひび /
  // 石敷き = slab の 目地と 目地の 苔。色は このマップの パレットから。
  const sandPair  = makeTexPair(sandTexture(SANDSTONE), 10, 10);         // 砂地
  const stonePair = makeTexPair(stoneTexture(OLDSTONE, MOSS), 2, 1);     // 石の物 (壁・梁・階段)
  const columnPair = makeTexPair(stoneTexture(SANDSTONE, MOSS), 2, 1);   // 柱 (砂岩の 石)
  const pathNSPair = makeTexPair(pavingTexture(OLDSTONE, MOSS), 1, 14);  // 石敷き (南北)
  const pathEWPair = makeTexPair(pavingTexture(OLDSTONE, MOSS), 14, 1);  // 石敷き (東西)

  const matSand = new THREE.MeshStandardMaterial({ map: sandPair.map, roughnessMap: sandPair.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matStone = new THREE.MeshStandardMaterial({ map: stonePair.map, roughnessMap: stonePair.rough, roughness: 1.0, metalness: 0.02, envMapIntensity: 0.4 });
  const matPathNS = new THREE.MeshStandardMaterial({ map: pathNSPair.map, roughnessMap: pathNSPair.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matPathEW = new THREE.MeshStandardMaterial({ map: pathEWPair.map, roughnessMap: pathEWPair.rough, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  // 柱は 砂岩の 石 (壁の 古い石より 明るく "柱として" 読ませる)。
  const matColumn = new THREE.MeshStandardMaterial({ map: columnPair.map, roughnessMap: columnPair.rough, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.4 });
  // 苔 (視覚のみ。当たりは 増やさない)
  const matMoss = new THREE.MeshStandardMaterial({ color: MOSS, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.2 });
  // 光る物 (炎): bloom の 閾値 (linear 輝度 0.82) を 超える 強さまで ( harbor の 決まり)。
  const matGlow = new THREE.MeshStandardMaterial({
    color: shade(FIRE, 0.16, 0.78), emissive: FIRE, emissiveIntensity: 3.6, roughness: 0.6, envMapIntensity: 0.2 });

  // ---- インスタンスの道具 (harbor.js の instancedBoxes と 同じ 形) ----
  const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
  const _m4 = new THREE.Matrix4();
  const _identQ = new THREE.Quaternion();
  const _rotQ = new THREE.Quaternion();
  const _rotE = new THREE.Euler();
  const _pv = new THREE.Vector3();
  const _sv = new THREE.Vector3();

  function instancedBoxes(mat, items, opts = {}){
    const im = new THREE.InstancedMesh(UNIT_BOX, mat, items.length);
    for (let i = 0; i < items.length; i++){
      const it = items[i];
      const cy = it.cy !== undefined ? it.cy : it.y + it.h / 2;
      _pv.set(it.x, cy, it.z);
      _sv.set(it.w, it.h, it.d);
      if (it.rot){
        _rotE.set(it.rot[0], it.rot[1], it.rot[2]);
        _rotQ.setFromEuler(_rotE);
        _m4.compose(_pv, _rotQ, _sv);
      } else {
        _m4.compose(_pv, _identQ, _sv);
      }
      im.setMatrixAt(i, _m4);
      if (it.color) im.setColorAt(i, it.color);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.castShadow = opts.castShadow !== false;
    im.receiveShadow = opts.receiveShadow !== false;
    im.computeBoundingSphere();
    root.add(im);
    if (opts.raycast !== false) rayTargets.push(im);
    return im;
  }

  // ---- 砂地 ----
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF*2 + 4, MAP_HALF*2 + 4), matSand);
    ground.rotation.x = -Math.PI/2;
    ground.receiveShadow = true;
    root.add(ground);
    rayTargets.push(ground);
  }

  // ---- 通り道 3 本 (石敷き。南北 x=-16 / x=16 + 東西 z=8) ----
  const paths = [
    { x: -16, z: 0, w: 5, d: 70, mat: matPathNS },
    { x:  16, z: 0, w: 5, d: 70, mat: matPathNS },
    { x:   0, z: 8, w: 70, d: 5, mat: matPathEW },
  ];
  for (const p of paths){
    const road = new THREE.Mesh(new THREE.PlaneGeometry(p.w, p.d), p.mat);
    road.rotation.x = -Math.PI/2;
    road.position.set(p.x, 0.02, p.z);
    road.receiveShadow = true;
    root.add(road);
  }

  // ---- 外周の 低い石壁 (マップの 境界。4 面) ----
  // 物理は マップ端の clamp (half) が 担うので、ここは "壁として 読める" 境界。
  {
    const BH = 2.8, BT = 1.2;
    const borderItems = [
      { x: 0, z: -MAP_HALF - BT/2, w: MAP_HALF*2 + BT*2, h: BH, d: BT },
      { x: 0, z:  MAP_HALF + BT/2, w: MAP_HALF*2 + BT*2, h: BH, d: BT },
      { x: -MAP_HALF - BT/2, z: 0, w: BT, h: BH, d: MAP_HALF*2 },
      { x:  MAP_HALF + BT/2, z: 0, w: BT, h: BH, d: MAP_HALF*2 },
    ];
    for (const it of borderItems){
      it.y = 0;
      addCollider(it.x, it.y, it.z, it.w, it.h, it.d);
      minimapRects.push({ x: it.x, z: it.z, w: it.w, d: it.d, h: it.h });
    }
    instancedBoxes(matStone, borderItems);
  }

  // ---- 3 段の基壇 (1 段 0.8m。北側 の 広場) ----
  // 登り方: 東面の 瓦礫の坂 (勾配 ~18%) で 1 段目まで 歩き、2 段目からは
  // 段を 飛ぶ (ジャンプ最高点 ~1.31m > 0.8m)。崩れた階段は 西面に 别の 物として置く。
  const POD = { x: 0, z: -16 };
  const tierDefs = [
    { w: 22, d: 16,   y: 0.0 },
    { w: 16, d: 11,   y: 0.8 },
    { w: 10, d: 6.5,  y: 1.6 },
  ];
  for (const t of tierDefs){
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(t.w, 0.8, t.d), matStone);
    mesh.position.set(POD.x, t.y + 0.4, POD.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    rayTargets.push(mesh);
    addCollider(POD.x, t.y, POD.z, t.w, 0.8, t.d);
    minimapRects.push({ x: POD.x, z: POD.z, w: t.w, d: t.d, h: t.y + 0.8 });
  }
  // 瓦礫の坂 (東面。低い端 x=15.5 から 基壇の 上端 x=11 まで 0 → 0.8m)
  slopes.push({ x0: 15.5, x1: 11, z0: -18.5, z1: -13.5, axis: 'x', y0: 0, y1: 0.8 });
  {
    // wedge mesh: 上面 + 両側の面 (低い端は 外へ 0.4m 延ばして 地面に 沈める)。
    const xa = 11, ha = 0.8;        // 高い端 (基壇の 東面に flush)
    const xb = 15.9, hb = -0.12;    // 低い端の 延長 (地面より 下)
    const z0 = -18.5, z1 = -13.5;
    const P = [], U = [];
    const tri = (a, b, c) => {
      for (const v of [a, b, c]){ P.push(v[0], v[1], v[2]); U.push(v[0] * 0.5, v[2] * 0.5); }
    };
    tri([xa, ha, z0], [xb, hb, z1], [xb, hb, z0]);
    tri([xa, ha, z0], [xa, ha, z1], [xb, hb, z1]);
    tri([xa, -0.12, z0], [xb, hb, z0], [xb, -0.12, z0]);
    tri([xa, -0.12, z0], [xa, ha, z0], [xb, hb, z0]);
    tri([xa, -0.12, z1], [xb, hb, z1], [xb, -0.12, z1]);
    tri([xa, -0.12, z1], [xa, ha, z1], [xb, hb, z1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere(); // ← BufferGeometry の メソッド (回 17 の 教訓)
    const ramp = new THREE.Mesh(geo, matStone);
    ramp.name = 'ruins-ramp';
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    root.add(ramp);
    rayTargets.push(ramp);
  }

  // ---- 崩れた階段 (基壇の 西の 別れ。下り 3 段は 歩ける (段差 0.35 ≤ 0.38)、
  //      上の 2 段は 崩れて 转がって 在る) ----
  {
    const stairItems = [];
    // 段 0..2 (歩ける。段差 0.35m ずつ)
    for (let i = 0; i < 3; i++){
      const h = 0.35 * (i + 1);
      const x = -21.5 + i * 0.9;
      stairItems.push({ x: x + 0.45, y: 0, z: -8, w: 0.9, h, d: 3.2 });
      addCollider(x + 0.45, 0, -8, 0.9, h, 3.2);
    }
    // 段 3: 崩れて 転がっている (中心のまわり に 傾ける。当たりは 低い 瓦礫块)
    stairItems.push({ x: -18.8, cy: 0.3, z: -8, w: 0.9, h: 1.4, d: 3.2, rot: [0, 0, 1.25] });
    addCollider(-18.8, 0, -8, 1.2, 0.55, 3.2);
    // 段 4: 無い。瓦礫の 山だけ
    stairItems.push({ x: -17.9, y: 0, z: -8, w: 1.1, h: 0.3, d: 2.6 });
    addCollider(-17.9, 0, -8, 1.1, 0.25, 2.6);
    instancedBoxes(matStone, stairItems);
  }

  // ---- 崩れた柱 15 本 (高さのばらばらな円柱) ----
  // [x, z, 半径, 高さ]。高さは 切り株 (2.0) から 全高 (6.0) まで。
  const columnDefs = [
    // 基壇の 西の 列
    [-12.5, -22, 0.65, 5.2], [-12.5, -16, 0.60, 3.0], [-12.5, -10, 0.70, 6.0],
    // 基壇の 東の 列 (坂の 南を 避ける)
    [ 12.5, -22, 0.65, 4.4], [ 12.5,  -9, 0.55, 2.2],
    // 北
    [ -6, -28, 0.65, 5.6], [  6, -28, 0.60, 3.8],
    // 中央西
    [-26,  -2, 0.70, 4.8], [-24,  14, 0.55, 2.6], [ -8,  18, 0.65, 5.0],
    // 中央東
    [ 26,  -4, 0.70, 5.8], [ 24,  16, 0.60, 3.4], [  8,  24, 0.65, 4.6],
    // 南
    [-11,  28, 0.55, 2.0], [ 11,  28, 0.65, 5.4],
  ];
  {
    // 単位円柱 (下端が 原点。半径 1・高さ 1)。インスタンスごとの スケールで 形を 変える。
    const colGeo = new THREE.CylinderGeometry(1, 1.12, 1, 10);
    colGeo.translate(0, 0.5, 0);
    const colIM = new THREE.InstancedMesh(colGeo, matColumn, columnDefs.length);
    const plinthItems = [];   // 台座
    const capitalItems = [];  // 冠 (高い柱だけ)
    const colVariants = [
      shade(SANDSTONE, 1.0, 0.9),   // 砂岩の 地
      shade(SANDSTONE, 0.82, 1.0),  // 古い 砂岩
      shade(OLDSTONE, 1.25, 0.7),   // 苔より 明るく 古い石
    ];
    for (let i = 0; i < columnDefs.length; i++){
      const [x, z, r, h] = columnDefs[i];
      _pv.set(x, -0.05, z); // 地中に 0.05 沈める (根元の 隙間を 隠す)
      _sv.set(r, h + 0.05, r);
      _m4.compose(_pv, _identQ, _sv);
      colIM.setMatrixAt(i, _m4);
      colIM.setColorAt(i, colVariants[i % colVariants.length]);
      addCollider(x, 0, z, r * 2 + 0.1, h, r * 2 + 0.1);
      minimapRects.push({ x, z, w: r * 2, d: r * 2, h });
      plinthItems.push({ x, y: 0, z, w: r * 2 + 0.5, h: 0.25, d: r * 2 + 0.5 });
      if (h >= 4.4) capitalItems.push({ x, y: h - 0.1, z, w: r * 2 + 0.6, h: 0.35, d: r * 2 + 0.6 });
    }
    colIM.instanceMatrix.needsUpdate = true;
    if (colIM.instanceColor) colIM.instanceColor.needsUpdate = true;
    colIM.castShadow = true;
    colIM.receiveShadow = true;
    colIM.computeBoundingSphere();
    root.add(colIM);
    rayTargets.push(colIM);
    instancedBoxes(matStone, plinthItems);
    instancedBoxes(matStone, capitalItems);
  }

  // ---- 壊れた石の壁 10 枚 ----
  // [x, z, 長さ, 高さ, rotY, 苔むしているか]
  const wallDefs = [
    [-27,   6, 5.0, 2.0, 0.0, false],
    [ -6,  -6, 4.5, 1.6, 0.3, true ],
    [  7, -27, 5.0, 2.2, 0.0, false],
    [ 27,  13, 4.5, 1.8, 0.0, false],
    [-22,  26, 5.0, 1.4, 0.5, true ],
    [ -2,  -3, 4.0, 1.2, 1.2, false],
    [ 22,  26, 5.0, 2.0, 0.0, false],
    [-30, -18, 4.5, 1.7, 0.9, false],
    [ 10,  14, 4.0, 1.5, 0.4, true ],
    [ 21, -17, 4.0, 1.8, 0.0, false],
  ];
  {
    const wallItems = [];
    const WT = 0.7;
    const wallVariants = [
      shade(OLDSTONE, 1.0, 1.0),   // 古い石の 地
      shade(OLDSTONE, 1.2, 0.8),   // 明るい 石
      shade(OLDSTONE, 0.8, 1.1),   // 古い 石
    ];
    const mossTint = shade(MOSS, 1.05, 0.9); // 苔むした 壁の 掛け色 (石に 掛ける)
    for (const [x, z, len, h, rotY, mossy] of wallDefs){
      const c = Math.cos(rotY), s = Math.sin(rotY);
      const w = Math.abs(len * c) + WT * Math.abs(s);
      const d = Math.abs(len * s) + WT * Math.abs(c);
      wallItems.push({ x, y: 0, z, w: len, h, d: WT, rot: [0, rotY, 0],
        color: mossy ? mossTint : wallVariants[(x + z) & 1 ? 1 : 0] });
      addCollider(x, 0, z, w, h, d);
      minimapRects.push({ x, z, w, d, h });
    }
    instancedBoxes(matStone, wallItems);
  }

  // ---- 倒れた石の梁 4 本 ----
  // [x, z, 長さ, rotY, rotZ (傾き), 持ち上がり]
  const beamDefs = [
    [  5,  -2, 6.5, 0.6,  0.0, 0   ],
    [-10,  13, 5.5, -0.9, 0.0, 0   ],
    [ 21, -13, 6.0, 0.15, 0.06, 0  ],
    [-20, -12, 5.0, 0.2,  0.0, 0   ],
  ];
  {
    const beamItems = [];
    const BH = 0.7;
    for (const [x, z, len, rotY, rotZ, lift] of beamDefs){
      beamItems.push({ x, cy: BH/2 + lift - 0.05, z, w: len, h: BH, d: BH, rot: [rotZ, rotY, 0] });
      // collider は 回転後の 軸並行 bounding box (傾きは 無視して やや 大げさに)
      const c = Math.abs(Math.cos(rotY)), s = Math.abs(Math.sin(rotY));
      const fw = len * c + BH * s;
      const fd = len * s + BH * c;
      addCollider(x, 0, z, fw, BH, fd);
    }
    instancedBoxes(matStone, beamItems);
  }

  // ---- 瓦礫 (柱や壁の 根元の 転石。視覚 + 低い当たり) ----
  {
    const rubbleItems = [];
    const rubbleSpots = [
      [-12.5, -21], [-12.5, -11], [12.5, -21], [-6, -27], [6, -27],
      [-25, -3], [-25, 13], [-9, 17], [25, -5], [25, 15], [7, 23],
      [-10, 27], [10, 27], [-21, -7], [-17, -9], [22, -16], [20, -18],
      [-28, 5], [26, 12],
    ];
    for (let i = 0; i < rubbleSpots.length; i++){
      const [x, z] = rubbleSpots[i];
      const w = 0.6 + ((i * 37) % 10) / 10;
      const h = 0.15 + ((i * 53) % 10) / 25;
      const d = 0.6 + ((i * 29) % 10) / 10;
      rubbleItems.push({ x, y: 0, z, w, h, d, rot: [0, (i * 0.7) % 3.14, 0] });
    }
    instancedBoxes(matStone, rubbleItems);
  }

  // ---- 苔の 斑点 (石の根元。視覚のみ) ----
  {
    const mossItems = [];
    const mossSpots = [
      [-27, 7.2], [-6.5, -4.8], [10.8, 13.2], [-21.2, 24.8], [-29, -16.8],
      [-12.5, -14.8], [12.5, -10.2], [-24.8, 13], [24.8, 15], [-11.8, 27],
      [7.8, 23], [-19.5, -6.8], [21.8, -15.8], [-2.8, -1.8],
    ];
    for (let i = 0; i < mossSpots.length; i++){
      const [x, z] = mossSpots[i];
      const w = 1.2 + ((i * 31) % 10) / 6;
      const d = 1.0 + ((i * 17) % 10) / 6;
      mossItems.push({ x, y: 0, z, w, h: 0.05, d,
        color: shade(MOSS, 0.85 + ((i * 13) % 10) / 25, 0.9 + ((i * 7) % 10) / 40) });
    }
    instancedBoxes(matMoss, mossItems, { raycast: false });
  }

  // ---- 光る石 (纹が 刻まれた 石柱) 4 つ: bloom で 光る (回 86 / G24 2 周目) ----
  // 松明 (火鉢 4) と 合わせて 光の 出所を 8 つに。纹は emissiveMap
  // (黒 = 光らない / 白 = 光る) なので "石に 刻まれた 纹" の 読みになる。
  // emissive (炎の橙) × 2.6 = linear 輝度 ~1.20 > bloom 閾値 0.82。
  const glowStoneDefs = [
    [-8, -21, 0.35], [8, -21, -0.3], [-19, 20, 0.5], [19, 20, -0.5],
  ];
  const runeTex = new THREE.CanvasTexture(glowRuneTexture(256));
  runeTex.colorSpace = THREE.SRGBColorSpace;
  const matGlowStone = new THREE.MeshStandardMaterial({
    map: columnPair.map, roughnessMap: columnPair.rough,
    emissive: FIRE, emissiveIntensity: 2.6, emissiveMap: runeTex,
    roughness: 0.9, metalness: 0.0, envMapIntensity: 0.3 });
  let glowStoneIM = null;
  {
    const items = [];
    for (const [x, z, rotY] of glowStoneDefs){
      items.push({ x, y: 0, z, w: 0.9, h: 2.4, d: 0.9, rot: [0, rotY, 0] });
      addCollider(x, 0, z, 1.0, 2.4, 1.0);
      minimapRects.push({ x, z, w: 0.9, d: 0.9, h: 2.4 });
    }
    glowStoneIM = instancedBoxes(matGlowStone, items);
  }

  // ---- 松明 (火鉢) 4 つ: 石の鉢 + 炎 (光る物) + PointLight ----
  const brazierDefs = [ [-14, -12], [14, -10], [-20, 13], [20, 13] ];
  const lampLights = [];
  const glowItems = [];
  {
    const bowlItems = [];
    for (const [x, z] of brazierDefs){
      bowlItems.push({ x, y: 0, z, w: 0.9, h: 0.55, d: 0.9 });
      addCollider(x, 0, z, 0.9, 0.55, 0.9);
      glowItems.push({ x, y: 0.55, z, w: 0.5, h: 0.4, d: 0.5 });
      const pl = new THREE.PointLight(FIRE, 18, 16, 2);
      pl.position.set(x, 1.1, z);
      root.add(pl);
      lampLights.push(pl);
    }
    instancedBoxes(matStone, bowlItems);
  }

  // ---- 小物 (M18 / G24 3 周目): 壺・松明の 台・砕けた 像の 台座・草の 束 ----
  // 位置の 決まり: 通路 (x=±16 と z=8 の 帯)・spawns・pickups・waypoints と
  // 重ならない。草の 束は 視覚のみ (影も レイも 出さない = 重くしない)。
  // 松明の 台は 4 本 (炎は glowItems に 混ぜて glowIM で 描く。PointLight は
  // 足さない — 灯りは 火鉢の 4 本の だけで 十分)。
  const TORCH_POS = [ [-12.8, -14.5], [12.8, -11.8], [-19, 16], [19, 16] ];
  const STATUE_POS = [ [-24, -14, 0.4], [24, -21, 2.2], [0, 24, 4.0] ]; // [x, z, rotY]
  const POT_POS = [ [-25.5, 4.5], [6.5, -25.5], [21.5, 24.5], [-24.5, 22.8],
                    [9.5, 12.2], [-5.5, -4.3], [19.8, -15.2], [-28.5, -15.2] ];
  const GRASS_POS = [ [-26.2, 7.8], [-7.2, -4.2], [11.5, 12.6], [-25.5, 23.5],
                      [-27.8, -15.8], [-13.3, -15.3], [13.2, -10.8], [-25.5, 13.6],
                      [25.5, 15.6], [-12.5, 26.4], [7.2, 23.6], [-19.0, -5.6],
                      [22.5, -15.0], [-3.4, -2.4], [-20, -24], [20, -24],
                      [-8, 12], [4, 12.5], [24, 4] ];
  {
    const propItems = [];
    // 松明の 台 (古い 石の 柱 + 籠) と 炎 (glowIM に 混ぜる)
    for (const [x, z] of TORCH_POS){
      propItems.push({ x, y: 0, z, w: 0.16, h: 1.5, d: 0.16 });
      propItems.push({ x, y: 1.5, z, w: 0.36, h: 0.16, d: 0.36 });
      glowItems.push({ x, y: 1.66, z, w: 0.26, h: 0.34, d: 0.26 });
      addCollider(x, 0, z, 0.34, 1.66, 0.34);
    }
    // 砕けた 像の 台座 (台座 + 傾いた 破片 + 落ちた 破片)
    for (const [x, z, rotY] of STATUE_POS){
      propItems.push({ x, y: 0, z, w: 1.2, h: 0.55, d: 1.2, rot: [0, rotY, 0],
        color: shade(OLDSTONE, 1.2, 0.6) });
      propItems.push({ x: x + 0.1, cy: 0.98, z, w: 0.55, h: 0.85, d: 0.55,
        rot: [0.16, rotY + 0.5, 0.12] });
      propItems.push({ x: x - 0.75, y: 0, z: z + 0.5, w: 0.42, h: 0.3, d: 0.42,
        rot: [0, rotY + 1.1, 0.2] });
      addCollider(x, 0, z, 1.3, 1.35, 1.3);
    }
    instancedBoxes(matStone, propItems);
    // 壺 (砂岩の 模様。れす座の 断面を 回して 作る。8 個)
    const potPts = [
      new THREE.Vector2(0.02, 0), new THREE.Vector2(0.17, 0.02),
      new THREE.Vector2(0.23, 0.14), new THREE.Vector2(0.24, 0.30),
      new THREE.Vector2(0.17, 0.44), new THREE.Vector2(0.12, 0.50),
      new THREE.Vector2(0.15, 0.56),
    ];
    const potGeo = new THREE.LatheGeometry(potPts, 8);
    const potIM = new THREE.InstancedMesh(potGeo, matColumn, POT_POS.length);
    for (let i = 0; i < POT_POS.length; i++){
      const [x, z] = POT_POS[i];
      _pv.set(x, 0, z); _sv.set(1, 1, 1);
      _rotE.set(0, (i * 0.9) % 3.14, 0); _rotQ.setFromEuler(_rotE);
      _m4.compose(_pv, _rotQ, _sv);
      potIM.setMatrixAt(i, _m4);
      potIM.setColorAt(i, shade(SANDSTONE, 0.82 + ((i * 17) % 10) / 30, 0.95));
      addCollider(x, 0, z, 0.5, 0.56, 0.5);
    }
    potIM.castShadow = potIM.receiveShadow = true;
    potIM.computeBoundingSphere();
    root.add(potIM);
    rayTargets.push(potIM);
    // 草の 束 (苔の 錐。視覚のみ — 影も レイも 出さない)
    const grassGeo = new THREE.ConeGeometry(0.24, 0.5, 5);
    grassGeo.translate(0, 0.25, 0);
    const grassIM = new THREE.InstancedMesh(grassGeo, matMoss, GRASS_POS.length);
    for (let i = 0; i < GRASS_POS.length; i++){
      const [x, z] = GRASS_POS[i];
      _pv.set(x, 0, z); _sv.set(1, 0.8 + ((i * 11) % 10) / 25, 1);
      _rotE.set(0, (i * 1.3) % 3.14, 0); _rotQ.setFromEuler(_rotE);
      _m4.compose(_pv, _rotQ, _sv);
      grassIM.setMatrixAt(i, _m4);
      grassIM.setColorAt(i, shade(MOSS, 0.85 + ((i * 7) % 10) / 22, 0.95));
    }
    grassIM.castShadow = grassIM.receiveShadow = false;
    grassIM.computeBoundingSphere();
    grassIM.raycast = () => {};
    root.add(grassIM);
  }

  const glowIM = instancedBoxes(matGlow, glowItems, { castShadow: false });

  // ---- 遠景 (砂の 丘と 折れた 大柱の  silhouette。視覚のみ) ----
  {
    const duneItems = [];
    const pylonItems = [];
    // 丘: マップの 外周 (半径 44〜75) に 散らす。影は 落さず レイキャストにも 出さない。
    for (let i = 0; i < 26; i++){
      const a = (i / 26) * Math.PI * 2 + (i * 0.37) % 0.5;
      const r = 44 + ((i * 41) % 31);
      const w = 8 + ((i * 13) % 13);
      const d = 6 + ((i * 23) % 9);
      const h = 1.5 + ((i * 7) % 36) / 10;
      duneItems.push({ x: Math.cos(a) * r, y: -0.2, z: Math.sin(a) * r, w, h, d,
        rot: [0, a, 0], color: shade(SANDSTONE, 0.9 + ((i * 11) % 10) / 40, 0.9) });
    }
    // 折れた 大柱: 遠くに 5 本 (高さ 8〜14)。
    for (let i = 0; i < 5; i++){
      const a = 0.7 + i * 1.25;
      const r = 52 + ((i * 29) % 18);
      const h = 8 + ((i * 17) % 60) / 10;
      pylonItems.push({ x: Math.cos(a) * r, y: -0.3, z: Math.sin(a) * r, w: 1.6, h, d: 1.6,
        rot: [0.04 * (i % 2 ? 1 : -1), a, 0.05], color: shade(SANDSTONE, 0.8, 0.85) });
    }
    instancedBoxes(matSand, duneItems, { castShadow: false, receiveShadow: false, raycast: false });
    instancedBoxes(matColumn, pylonItems, { castShadow: false, receiveShadow: false, raycast: false });
  }

  // ---- 遠景 2 周目 (G24): 遠くの 山 (2 重の シルエット) ----
  // 砂の 丘の  further に、山並み を 置く。fog を 使うと 100m 超は 霧に 完全
  // に 飲まれる ので、この 2 重は fog: false + "大気の 遠近法を 手作業で":
  //   手前 = 砂岩の 暗い 版を 霧色に 35% 寄せる / 奥 = 空の青を 霧色に 55% 寄せる。
  // 補間が 5 色の 系統 (暖/寒の 帯) を 外れたら 寒色に 戻す (inPaletteHue)。
  // 形は 4 辺の 錐 (ピラミッド) を インスタンスで 散らす。影も レイも 出さない。
  const FOG_COL = shade(SANDSTONE, 1.06, 0.42); // 霧色 (砂ぼこりの 暖い 灰色) と 同じ
  let mountainCount = 0;
  {
    const rings = [
      // { 本数, 半径, 幅, 高さ, 地色, 霧への 寄せる 量, 系統外時の 戻り色 }
      { n: 11, r: 100, wMin: 28, wVar: 22, hMin: 12, hVar: 14,
        from: new THREE.Color(shade(SANDSTONE, 0.95, 0.85)), haz: 0.35,
        fallback: new THREE.Color(shade(SKYBLUE, 1.0, 0.55)) },
      { n: 15, r: 126, wMin: 34, wVar: 26, hMin: 16, hVar: 18,
        from: new THREE.Color(shade(SKYBLUE, 1.10, 0.72)), haz: 0.55,
        fallback: new THREE.Color(shade(SKYBLUE, 1.12, 0.5)) },
    ];
    const fogC = new THREE.Color(FOG_COL);
    const mtnGeo = new THREE.ConeGeometry(1, 1, 4, 1);
    mtnGeo.rotateY(Math.PI / 4); // 面を 軸に 正対させる
    const mtnMat = new THREE.MeshStandardMaterial({
      color: 0xffffff, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.15, fog: false });
    for (const ring of rings){
      const im = new THREE.InstancedMesh(mtnGeo, mtnMat, ring.n);
      for (let i = 0; i < ring.n; i++){
        const a = (i / ring.n) * Math.PI * 2 + ((i * 53) % 17) * 0.05;
        const r = ring.r + ((i * 41) % 20);
        const w = ring.wMin + ((i * 13) % ring.wVar);
        const h = ring.hMin + ((i * 7) % ring.hVar);
        _pv.set(Math.cos(a) * r, h / 2 - 2, Math.sin(a) * r); // 根は 地平より 下に
        _sv.set(w, h, w * 0.7);
        _m4.compose(_pv, _identQ, _sv);
        im.setMatrixAt(i, _m4);
        // 大気の 遠近法: 地色 → 霧色 へ haz の ぶん 寄せる (系統外なら 戻り色)
        const c = ring.from.clone().lerp(fogC, ring.haz);
        if (!inPaletteHue(c)) c.copy(ring.fallback);
        im.setColorAt(i, c);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = false;
      im.receiveShadow = false;
      im.computeBoundingSphere();
      root.add(im);
      mountainCount += ring.n;
    }
  }

  // ---- 砂ぼこり (G24 2 周目): 風に 流れる 粒 (視覚のみ) ----
  // 昼の 砂地は 空気が 乾いていて、かすかな 砂ぼこりが 浮いている。粒は
  // dustTexture (やわらかな 粒) を mapにした Points。西から 東へ ゆっくり 流れ、
  // 上下に ごく仅かな 揺れ。範囲を 超えたら 反対側へ 折り返す (有限の 粒)。
  const DUST_N = 240;
  const DUST_R = 44; // 折り返しの 半径 (マップ端 35 + 余裕)
  const dustPos = new Float32Array(DUST_N * 3);
  const dustVel = []; // { s: 流れの 速さ, ph: 揺れの 位相 }
  for (let i = 0; i < DUST_N; i++){
    dustPos[i * 3]     = (Math.random() * 2 - 1) * DUST_R;
    dustPos[i * 3 + 1] = 0.2 + Math.random() * 6.3;
    dustPos[i * 3 + 2] = (Math.random() * 2 - 1) * DUST_R;
    dustVel.push({ s: 0.5 + Math.random() * 0.9, ph: Math.random() * Math.PI * 2 });
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    size: 0.6, map: dustTexture(), color: shade(SANDSTONE, 1.06, 0.55),
    transparent: true, opacity: 0.38, depthWrite: false, sizeAttenuation: true });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.name = 'ruins-dust';
  dust.frustumCulled = false; // 粒は 動くので culling に 任せられない (回 7 の 決まり)
  root.add(dust);
  // 風 (西から 東へ。日の 方位と 同じ 側から)
  const DUST_WIND = new THREE.Vector3(0.85, 0, 0.3).normalize();
  let dustT = 0;
  function update(dt){
    dustT += dt;
    for (let i = 0; i < DUST_N; i++){
      const v = dustVel[i];
      let x = dustPos[i * 3]     + DUST_WIND.x * v.s * dt;
      let z = dustPos[i * 3 + 2] + DUST_WIND.z * v.s * dt;
      let y = dustPos[i * 3 + 1] + Math.sin(dustT * 0.7 + v.ph) * 0.3 * dt;
      if (x >  DUST_R) x -= DUST_R * 2; else if (x < -DUST_R) x += DUST_R * 2;
      if (z >  DUST_R) z -= DUST_R * 2; else if (z < -DUST_R) z += DUST_R * 2;
      if (y < 0.15) y = 0.15; else if (y > 7.5) y = 7.5;
      dustPos[i * 3] = x; dustPos[i * 3 + 1] = y; dustPos[i * 3 + 2] = z;
    }
    dustGeo.attributes.position.needsUpdate = true;
  }

  // ---- 明かり ----
  // 半球光 (空: 空の青 / 地面: 砂岩の 跳ね)。昼なので 港より 強い。
  // 半球光は 回 86 で 0.95 → 1.15: 太陽の 方位を 西に 動かして 影の 側が
  // 読めるように した 代わりに、影の 側の 埋め 光を 少し 上げた (黒く 沈めない)。
  const hemi = new THREE.HemisphereLight(shade(SKYBLUE, 0.95, 0.9), shade(SANDSTONE, 0.72, 0.8), 1.15);
  root.add(hemi);
  // 平行光 (高い午後の日。影を 落とす)
  const sun = new THREE.DirectionalLight(shade(SANDSTONE, 1.45, 0.35), 3.5);
  sun.position.copy(SUN_POS);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 2; // 高い日なので 港より 硬い影 (回 86: 5 → 2 で より はっきり)
  root.add(sun);
  root.add(sun.target);
  sun.target.position.set(0, 0, 0);

  // 霧 (G24 2 周目: "砂ぼこりの 暖い 灰色"。港の 青灰 / 公園の 深い青と
  //   マップごとに 合わせる。濃さも 港より やや 手前 — 空気が 砂で 濁る 読み)。
  const fog = new THREE.Fog(FOG_COL, 34, 132);
  scene.fog = fog;

  // ---- dispose (harbor.js と 同じ 形) ----
  function dispose(){
    scene.remove(root);
    root.traverse((obj) => {
      if (obj.isInstancedMesh && typeof obj.dispose === 'function') obj.dispose();
      if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose();
      const mats = obj.material
        ? (Array.isArray(obj.material) ? obj.material : [obj.material])
        : [];
      for (const m of mats){
        for (const key of ['map', 'roughnessMap', 'metalnessMap', 'emissiveMap',
                           'alphaMap', 'normalMap', 'aoMap', 'envMap']){
          const t = m[key];
          if (t && typeof t.dispose === 'function') t.dispose();
        }
        if (typeof m.dispose === 'function') m.dispose();
      }
      if (obj.isLight){
        if (obj.shadow && obj.shadow.map && typeof obj.shadow.map.dispose === 'function'){
          obj.shadow.map.dispose();
        }
        if (typeof obj.dispose === 'function') obj.dispose();
      }
    });
    scene.fog = null;
  }

  return {
    id: 'ruins',
    half: MAP_HALF,
    colliders,
    rayTargets,
    minimapRects,
    slopes,
    glowMeshes: [glowIM, glowStoneIM],
    playerSpawn: { x: 0, z: 30, yaw: 0 }, // yaw 0 = -z (基壇の 方面)
    botSpawns: [
      { x: -26, z: -26 }, { x: 26, z: -26 }, { x: -26, z: 26 }, { x: 26, z: 26 },
    ],
    botWaypoints: [
      // 回 88 (G24 2 周目): bot 2 (北東) は 基壇の 1 段目 (上面 y=0.8) まで 巡回する。
      //   上り口は 東面の 瓦礫の坂 (x 11..15.5, z -18.5..-13.5)。
      //   2 段目 (y=1.6) は 段差 0.8 m > 步き上 0.38 m で ボットは 登れない
      //   (ジャンプは プレイヤーの 特技)。だから 高い所の 巡回点は 1 段目 on。
      [ [-26,-26], [-10,-26], [-14,-14], [-26,-16] ],
      [ [26,-26], [17.5,-16], [9.5,-16,0.8], [17.5,-16] ],
      [ [-26,26], [-14,18], [-6,24], [-18,28] ],
      [ [26,26], [14,20], [19,11], [28,18] ],
    ],
    // 高い所への上り口 (回 88): 基壇 1 段目への 瓦礫の坂の 上り口。
    botClimbs: [
      { top: [9.5, -16, 0.8], via: [[17.5, -16]] },
    ],
    // 体力の箱: 基壇の 南の 広場 + 西の 瓦礫の 通り (colliderにも坂にも 入らない)
    pickups: [
      { x: 0, z: 18 },
      { x: -24, z: -8 },
    ],
    sky: skyMesh,
    hemi,
    sun,
    fog,
    lamps: lampLights,
    // M03 の 項目の 数 (tools/maps-check.mjs が "要件を 満たす" を 検査する)。
    contentInfo: {
      columns: columnDefs.length,
      walls: wallDefs.length,
      beams: beamDefs.length,
      podiumTiers: tierDefs.length,
      podiumTierHeight: 0.8,
      stairSteps: 5,
      paths: paths.length,
      torches: brazierDefs.length,      // 松明 (火鉢) の 数
      glowStones: glowStoneDefs.length, // 光る石の 数
      // M18 / G24 3 周目: 小物 (tools/maps-check.mjs が 数る)
      pots: POT_POS.length,
      torchStands: TORCH_POS.length,
      statues: STATUE_POS.length,
      grassTufts: GRASS_POS.length,
      // G24 2 周目: 遠景の 山と 砂ぼこり
      mountains: mountainCount,
      dust: DUST_N,
    },
    // 砂ぼこりは 毎フレーム 流れる (main.js が 呼ぶ。 harbor は 無い)
    update,
    dispose,
  };
}
