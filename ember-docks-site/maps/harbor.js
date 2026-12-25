// maps/harbor.js — 夕方の使われなくなった港の倉庫街マップ (旧 world.js)。
// M02 (回 79): マップの仕組みを分割した。どのマップモジュールも同じ形を返す:
//   build(scene) で作り・dispose() で全部片付ける。
//   返す物: id / half / colliders (遮蔽物) / rayTargets / minimapRects (小さな地図)
//     / slopes / glowMeshes / playerSpawn / botSpawns / botWaypoints
//     / sky / hemi / sun / fog / lamps (空と明かりの設定への参照) / dispose()
//   登録と切替は maps/index.js (MapManager)。前のマップの物は必ず dispose する。
// 回 7: 同じ形の物は InstancedMesh にまとめた (draw call 減)。
//   - 箱は単位 box + インスタンスごとのスケールで描く。Box の UV は面ごとに 0..1、
//     repeat はテクスチャ側の性質なので、スケールしても模様の張りは変わらない (見た目は不変)。
//   - コンテナの明暗 3 種は material.color の代わりに instanceColor で与える (掛け算は同じ)。
//   - レイキャスト (弾・視認・遮蔽物探し) は InstancedMesh.raycast がそのまま動く。
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PALETTE, tone, concreteTexture, metalTexture, floorTexture, roadTexture, skyTexture, contactShadowTexture, buoyTexture, signTexture } from '../textures.js';
import { coverFromColliders } from './coverdata.js';
import { disposeTree } from './disposekit.js';

export const MAP_HALF = 35; // マップは -35..35 (70m)

// 夕日 (回 25): 平行光の位置と "空に描く太陽" が同じ定数から来る。
//   target は原点 → 光の向き = -SUN_POS → 影の向きと空の太陽が正確に反対向きになる。
//   (以前は target (10,0,10) で影の高度 ~14.8° に対し空の光は 18.4° に描かれていた)
export const SUN_POS = new THREE.Vector3(-45, 18, -30); // 高度 ~18.4° の夕日 (長い影)
// 回 64: envmap.js が同じ定数から "映り込みの夕日の向き" を作る (影と映り込みを揃える)。

// 太陽の "空の位置" を球の uv で表す (textures.js の skyTexture へ渡す)。
// three の球 uv: x = -cos(2πu)・sinθ、z = sin(2πu)・sinθ (θ = 天頂からの角)
//   → u = atan2(dz, -dx) / 2π、行 = (90° - 高度) / 180°
// 回 41: export した (tools/sky-check.mjs が "空の太陽と影の向きが
//   同じ定数から来ている" を 検査する)。値の 意味は 不変。
export function sunSkyParams(){
  const elDeg = Math.atan2(SUN_POS.y, Math.hypot(SUN_POS.x, SUN_POS.z)) * 180 / Math.PI;
  const u = ((Math.atan2(SUN_POS.z, -SUN_POS.x) / (2 * Math.PI)) % 1 + 1) % 1;
  return { u, elDeg };
}

export function buildHarbor(scene){
  // マップのルート: マップが scene に足す物は全部この Group の下に入れる。
  // dispose() はこの Group を scene から外して下を全部 dispose する (M02)。
  // Group は原点・無変換なので世界座標は world.js の時と変わらない (見た目も遊びも不変)。
  const root = new THREE.Group();
  root.name = 'map-harbor';
  scene.add(root);

  const colliders = [];      // THREE.Box3 の配列 (当たり判定)
  const rayTargets = [];     // 弾のレイキャスト対象メッシュ
  const minimapRects = [];   // { x, z, w, d, h } (地図用。h = 上面の高さ。回 54 で追加)

  // ---- 空 (グラデーションの球) ----
  // 横の分割を 24 → 12 に減らせた: グラデーションは縦 (v) だけで変化するので
  // 横の分割を減しても見た目は変わらない (星も模様はピクセル単位でサンプリング)。
  // 球はカメラが真ん中なので 輪郭は画面に出ない。三角形 720 → 360。
  let skyMesh = null; // 標準の形 (sky への参照) 用に覚えておく
  {
    const skyTex = new THREE.CanvasTexture(skyTexture(512, sunSkyParams()));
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
  // 色マップは sRGB、roughnessMap は NoColorSpace のまま (sRGB として読むと
  // グレースケールが補正されて roughness の値が狂う)。makeTexPair が両方を同じ repeat で作る。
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
    // 回 19 (N13): bump (凹凸の 高さ)。rough と 同じ repeat (ズレると "模様の
    //   位置と 凹凸の 位置が 合わない")。NoColorSpace (sRGB として 読むと
    //   高さの 値が 狂う)。模様を 持つ面だけが bump を 持つ。
    let bump = null;
    if (pair.bump){
      bump = new THREE.CanvasTexture(pair.bump);
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      bump.colorSpace = THREE.NoColorSpace;
      bump.anisotropy = 4;
      bump.repeat.set(repeatX, repeatY);
    }
    // metalness map は回 47 (I05 2 周目) から金属だけが持つ (さびで金属度が下がる)。
    // roughness と同じく NoColorSpace (sRGB として読むと値が狂う)。
    // repeat は rough と必ず同じに (ズレると "さびている所だけテカる" になる)。
    const out = { map, rough, bump };
    if (pair.metal){
      const metal = new THREE.CanvasTexture(pair.metal);
      metal.wrapS = metal.wrapT = THREE.RepeatWrapping;
      metal.colorSpace = THREE.NoColorSpace;
      metal.anisotropy = 4;
      metal.repeat.set(repeatX, repeatY);
      out.metal = metal;
    }
    return out;
  }

  // コンクリは物の大きさで repeat を分ける (外壁 73m / 低い壁 4-5m / 木箱 1.3m)
  // コンクリの地は砂色の少し暗い版 (I04 2 周目): 砂色そのまま (l 0.74) は
  // 夕日下で白く飛んで "壁" の読みが弱かった。0.9 まで落として厚みを出す
  const concBase = tone('sand', 0.9, 1.0).getHex();
  const concWall = makeTexPair(concreteTexture(concBase), 10, 1);
  const concLow = makeTexPair(concreteTexture(concBase), 2, 1);
  const concCrate = makeTexPair(concreteTexture(concBase), 1, 1);
  const floorPair = makeTexPair(floorTexture(), 14, 14);
  const roadPair = makeTexPair(roadTexture(), 1, 12);
  const metalPair = makeTexPair(metalTexture(PALETTE.bluegrey));

  // 材質ごとに roughness / metalness / envMapIntensity を変える (ART・回 22)。
  // 環境の効き = scene.environmentIntensity (0.5) × material.envMapIntensity。
  //   金属は 1 以上 (映り込みを "出す")、コンクリ・床は 0.4 前後
  //   (RoomEnvironment は中間のスタジオ環境なので、白い回りを抑えて夕方の雰囲気を守る)。
  // roughnessMap が其中的な variation を足す (塗膜 ~0.36 / さび ~0.62 など)。
  const matConcrete = new THREE.MeshStandardMaterial({ name: 'harbor-concrete', map: concWall.map, roughnessMap: concWall.rough, bumpMap: concWall.bump, bumpScale: 0.06, roughness: 1.0, metalness: 0.02, envMapIntensity: 0.45 });
  const matConcreteLow = new THREE.MeshStandardMaterial({ name: 'harbor-concrete-low', map: concLow.map, roughnessMap: concLow.rough, bumpMap: concLow.bump, bumpScale: 0.05, roughness: 1.0, metalness: 0.02, envMapIntensity: 0.45 });
  // 回 40 (I22 3 周目): 床の envMapIntensity 0.4 → 0.5。油染み (roughness 0.45)
  //   が 染めた環境 (回 64) を少し多く映して "濡れている" 読みになる。
  //   地 (roughness ~0.94) はほぼ映らないので、床全体がテカることは ない。
  const matFloor = new THREE.MeshStandardMaterial({ name: 'harbor-floor', map: floorPair.map, roughnessMap: floorPair.rough, bumpMap: floorPair.bump, bumpScale: 0.05, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.5 });
  const matRoad = new THREE.MeshStandardMaterial({ name: 'harbor-road', map: roadPair.map, roughnessMap: roadPair.rough, bumpMap: roadPair.bump, bumpScale: 0.04, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.4 });
  // 金属: 塗膜 ~0.36 / さび ~0.62 (map 148/255 と 255/255 × 0.62)。
  // 回 22: metalness 0.75 → 0.85 (金属らしさを上げて映り込み的主导にする)、
  //   envMapIntensity 1.6 → 効き 0.8。塗膜 roughness 0.36 では PMREM のぼやけた
  //   環境が "テカり" として読み、さび (0.62) では読まない → "同じコンテナで
  //   所々テカらない" が模様の仕事と噛み合う。
  // 回 47: metalness を map に移した (material 1.0 × map: 塗膜 217/255 ≈ 0.85 = 従来値、
  // さび 64/255 ≈ 0.25)。"さびている所だけ金属でなくなる" が模様の仕事になる。
  // 回 64 (I22 2 周目): roughness 0.62 → 0.58 (塗膜の実効 ~0.34 まで上げ、
  //   染めた環境の映り込みを "面" として読ませる)、envMapIntensity 1.6 → 1.7。
  const matMetal = new THREE.MeshStandardMaterial({ name: 'harbor-metal', map: metalPair.map, roughnessMap: metalPair.rough, metalnessMap: metalPair.metal, bumpMap: metalPair.bump, bumpScale: 0.05, roughness: 0.58, metalness: 1.0, envMapIntensity: 1.7 });
  // 砂色のコンテナは "青灰の模様に砂色を掛ける" と泥色 (オリーブがかり) になるため、
  // 模様の地を砂色にする (ART の 5 色のうち砂色で使う)
  const sandPair = makeTexPair(metalTexture(PALETTE.sand));
  const matMetalSand = new THREE.MeshStandardMaterial({ name: 'harbor-metal-sand', map: sandPair.map, roughnessMap: sandPair.rough, metalnessMap: sandPair.metal, bumpMap: sandPair.bump, bumpScale: 0.05, roughness: 0.58, metalness: 1.0, envMapIntensity: 1.7 });
  // コンテナの明暗 3 種は instanceColor で与える (青灰の明Variation。色相は青灰のまま)。
  // matMetal の color は白のまま so instanceColor がそのまま "material.color" の役割をする。
  const C_PLAIN = new THREE.Color(); // 白 (模様の地色そのまま)
  const C_NAVY = tone('bluegrey', 1.12, 0.68);
  const C_DARK = tone('bluegrey', 1.68, 0.42);
  // 鉄 (通路・階段・柱・照明の柱): 塗膜より滑らか (roughness 0.35)、metalness 0.9。
  //   手すりや階段が "鉄として" 夕日を catching する (回 22)
  // 回 64: metalness 0.9 → 0.95 / envMapIntensity 1.4 → 1.5 (鉄を "鉄として" 映す)。
  //   roughness 0.35 は据え置き: 滑らかにすると面積光パネルのテカりが鋭くなり
  //   bloom 閾値 (0.82) を超えて "鉄が光る" リスクが上がるため (回 24 の気づき)。
  const matSteel = new THREE.MeshStandardMaterial({ name: 'harbor-steel', color: tone('bluegrey', 1.08, 0.45), roughness: 0.35, metalness: 0.95, envMapIntensity: 1.5 });
  // 光る物は bloom の閾値 (linear 輝度 0.82) を "明確に" 超える強さまで上げる。
  //   橙: 0.462 × 3.6 = 1.66 / 赤橙: 0.235 × 4.2 = 0.99 (回 8: 赤橙は 2.6 では 0.61 で
  //   閾値割れで "光って見えていなかった")。光らない物 (コンクリ・金属・床) は
  //   一番明るい夕日下面でも閾値未満のままなので、光る物だけが光る。
  const matGlowOrange = new THREE.MeshStandardMaterial({
    color: tone('orange', 0.16, 0.78), emissive: PALETTE.orange, emissiveIntensity: 3.6, roughness: 0.6, envMapIntensity: 0.2 });
  const matGlowRed = new THREE.MeshStandardMaterial({
    color: tone('redorange', 0.15, 1.0), emissive: PALETTE.redorange, emissiveIntensity: 4.2, roughness: 0.6, envMapIntensity: 0.2 });

  // ---- インスタンスの道具 ----
  // 同じ形の箱は 1 つの InstancedMesh にまとめる (単位 box + 個別のスケール)。
  // items: { x, z, y (下端), w, h, d, color?, rot? ([x,y,z] ラジアン), cy? (中心Yの上書き) }
  //   rot は "中心のまわり" の回転 (回 25: 遠景の切妻屋根・クレーンのたれ梁用)。
  //   cy があると it.y を使わず中心Yとして読む (傾いた板は "下端" が曖昧なため)。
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
    im.computeBoundingSphere(); // 全インスタンスを考慮したバウンディングSphere (culling・raycast 用)
    root.add(im);
    if (opts.raycast !== false) rayTargets.push(im);
    return im;
  }

  function addCollider(x, y, z, w, h, d){
    colliders.push(new THREE.Box3(
      new THREE.Vector3(x - w/2, y, z - d/2),
      new THREE.Vector3(x + w/2, y + h, z + d/2)));
  }

  // ---- 床 ----
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF*2 + 4, MAP_HALF*2 + 4), matFloor);
    ground.rotation.x = -Math.PI/2;
    ground.receiveShadow = true;
    root.add(ground);
    rayTargets.push(ground);
  }
  // 3本の通り (x=-18, x=18 の南北 + z=0 の東西)
  for (const [x, z, w, d] of [[-18, 0, 6, 70], [18, 0, 6, 70], [0, 0, 70, 6]]){
    const road = new THREE.Mesh(new THREE.PlaneGeometry(w, d), matRoad);
    road.rotation.x = -Math.PI/2;
    road.position.set(x, 0.02, z);
    road.receiveShadow = true;
    root.add(road);
  }

  // ---- 外壁 (コンクリ 4 面 → 1 つの InstancedMesh) ----
  const WH = 4.5, WT = 1.5;
  const wallItems = [
    { x: 0, z: -MAP_HALF - WT/2, w: MAP_HALF*2 + WT*2, h: WH, d: WT },
    { x: 0, z:  MAP_HALF + WT/2, w: MAP_HALF*2 + WT*2, h: WH, d: WT },
    { x: -MAP_HALF - WT/2, z: 0, w: WT, h: WH, d: MAP_HALF*2 },
    { x:  MAP_HALF + WT/2, z: 0, w: WT, h: WH, d: MAP_HALF*2 },
  ];
  for (const it of wallItems){
    it.y = 0;
    addCollider(it.x, it.y, it.z, it.w, it.h, it.d);
    minimapRects.push({ x: it.x, z: it.z, w: it.w, d: it.d, h: it.h });
  }
  instancedBoxes(matConcrete, wallItems);

  // 光る物 (ネオン帯・番号プレート・照明の頭) は最後にまとめて InstancedMesh にする
  const glowOrange = [];
  const glowRed = [];
  // 外壁上的ネオン帯 (橙)
  glowOrange.push({ x: 0, y: 3.2, z: -MAP_HALF + 0.06, w: 30, h: 0.18, d: 0.1 });
  glowOrange.push({ x: MAP_HALF - 0.06, y: 3.0, z: -14, w: 0.1, h: 0.18, d: 24 });
  glowOrange.push({ x: 0, y: 3.0, z: MAP_HALF - 0.06, w: 22, h: 0.18, d: 0.1 }); // 南壁 (回 8)
  glowRed.push({ x: -MAP_HALF + 0.06, y: 3.0, z: 16, w: 0.1, h: 0.18, d: 18 });
  glowRed.push({ x: MAP_HALF - 0.06, y: 3.0, z: 14, w: 0.1, h: 0.18, d: 16 }); // 東壁南 (回 8)

  // ---- 高い通路 (西側、2階) と階段 (鉄は全部 matSteel → 1 つの InstancedMesh) ----
  const WY = 2.2; // 通路の面の高さ
  const steelItems = [];
  function steel(x, y, z, w, h, d, solid){
    steelItems.push({ x, y, z, w, h, d });
    if (solid) addCollider(x, y, z, w, h, d);
  }
  steel(-28.25, WY - 0.3, -10, 3.5, 0.3, 36, true); // デッキ
  minimapRects.push({ x: -28.25, z: -10, w: 3.5, d: 36, h: WY });
  // デッキの縁 (東面) にネオン帯 (回 8): 通路が夜にも読めるように。視覚のみで当たりは増やさない
  glowOrange.push({ x: -26.47, y: 2.02, z: -10, w: 0.06, h: 0.12, d: 36 });
  // 柱
  for (let z = -26; z <= 6; z += 8){
    steel(-28.25, 0, z, 0.4, WY - 0.3, 0.4, true);
  }
  // 手すり (東縁・視覚のみ、落ち込み可)
  for (let z = -27; z <= 7; z += 2.4){
    steel(-26.6, WY, z, 0.08, 1.0, 0.08, false);
  }
  steel(-26.6, WY + 0.95, -10, 0.1, 0.1, 34.5, false);
  // 階段 (南端 z=8 から +z に下りる、8段)
  // 回 94 (N05): 高さが 0 になる段 (8段目) を 作らない — 肉厚 0 の collider は
  //   何もしないのに 台帳と 実物の ズレになる。7段 (0.275×7 = 1.925 m) までが
  //   実体で、残りの 0.275 m は デッキの 面 (2.2 m) が 受ける (段差は 0.275 のまま)。
  for (let i = 0; i < 8; i++){
    const h = WY - 0.275 * (i + 1);
    if (h <= 0.02) continue;
    steel(-28.25, 0, 8.2 + i * 0.42, 3.5, h, 0.42, true);
  }
  // 階段 (北端 z=-28 から -z に下りる)
  for (let i = 0; i < 8; i++){
    const h = WY - 0.275 * (i + 1);
    if (h <= 0.02) continue; // 回 94: 高さ 0 の段は 作らない (南端と 同じ)
    steel(-28.25, 0, -28.2 - i * 0.42, 3.5, h, 0.42, true);
  }
  // 鉄柱 (遮蔽)
  for (const [x, z] of [[ -2, -24 ], [ 22, 2 ], [ -22, 12 ], [ 8, -22 ]]){
    steel(x, 0, z, 0.7, 3.6, 0.7, true);
    minimapRects.push({ x, z, w: 0.7, d: 0.7, h: 3.6 });
  }
  // 照明の柱 (鉄の柱+腕 + 光る頭)
  const lampPositions = [ [ -12, -14 ], [ 12, -14 ], [ -12, 14 ], [ 12, 22 ], [ 0, -30 ], [ 26, 28 ] ];
  const lamps = [];
  for (const [x, z] of lampPositions){
    steel(x, 0, z, 0.22, 5.2, 0.22, true);
    steel(x + 0.4, 5.1, z, 1.1, 0.14, 0.3, false);
    glowOrange.push({ x: x + 0.55, y: 4.95, z, w: 0.7, h: 0.16, d: 0.5 });
    lamps.push([x + 0.55, 4.8, z]);
  }
  // 回 19 (N13): 標識の柱 (3 本)。steel() なので 既存の matSteel の
  //   InstancedMesh に入る (draw call は 不変)。板は 下の "小物" の 所で
  //   別の IM (板の 模様が 違うため)。柱は solid=false (視覚のみ —
  //   歩行を 塞がない。小物 = collider を 増やさない)。
  const signDefs = [ [-13, 5, 0], [ 13, 5, 0], [ 23, -9, -0.4] ]; // [x, z, rotY]
  for (const [x, z] of signDefs){
    steel(x, 0, z, 0.09, 1.5, 0.09, false);
  }

  // 回 94 (N05): steelItems の InstancedMesh は この下の "コンテナと 桟橋の 定義の
  //   後" で 作る (新しい 階段 2 本 — コンテナの 上り口と 桟橋の 南階段 — を
  //   同じ steelItems に 入れるため。instancing の 呼び出しを 1 つに 保つ =
  //   draw call は 不変)。
  // 光は 4 本だけ (重さ対策)。lampLights は標準の形 (明かりへの参照) 用。
  const lampLights = [];
  for (let i = 0; i < Math.min(4, lamps.length); i++){
    const [lx, ly, lz] = lamps[i];
    const pl = new THREE.PointLight(PALETTE.orange, 26, 20, 2);
    pl.position.set(lx, ly, lz);
    root.add(pl);
    lampLights.push(pl);
  }

  // ---- コンテナ (金属、6m x 2.5m x 2.6m) ----
  // 青灰系 (plain/navy/dark) は同じ模様なので 1 つの InstancedMesh + instanceColor、
  // 砂色は模様の地が違うので別の InstancedMesh。
  const CL = 6, CW = 2.5, CH = 2.6;
  const containerDefs = [
    // [x, z, rot(0=x方向, 1=z方向), color, stack]
    [ -8, -20, 0, C_PLAIN, 1 ], [ -8, -20, 0, C_NAVY, 2 ],
    [  8, -14, 1, 'sand', 1 ],
    [ -10,  6, 1, C_PLAIN, 1 ],
    [ 10,  14, 0, C_NAVY, 1 ],
    [ 26, -22, 0, C_PLAIN, 1 ],
    [ 27,   8, 1, 'sand', 1 ],
    [  5, -28, 0, C_DARK, 1 ],
    [ -22, 20, 0, C_PLAIN, 1 ],
    [ 14,  26, 1, C_NAVY, 1 ],
    [ 25,  -4, 1, C_PLAIN, 1 ],
    [ -22, -8, 1, C_DARK, 1 ],
    [ 12,  -7, 0, 'sand', 1 ], [ 12, -7, 0, C_PLAIN, 2 ],
    [ -3,  24, 1, C_PLAIN, 1 ],
  ];
  const contPlain = [];
  const contSand = [];
  for (const [x, z, rot, color, level] of containerDefs){
    const w = rot === 0 ? CL : CW;
    const d = rot === 0 ? CW : CL;
    const y = (level - 1) * CH;
    addCollider(x, y, z, w, CH, d);
    minimapRects.push({ x, z, w, d, h: y + CH });
    const item = { x, y, z, w, h: CH, d };
    if (color === 'sand'){
      item.color = C_PLAIN; // 砂色の材質は地が砂色 so 掛け色は白
      contSand.push(item);
    } else {
      item.color = color;
      contPlain.push(item);
    }
    // コンテナの縁に橙の番号プレート (面に対して薄い)
    if (level === 1 && Math.random() < 0.6){
      if (rot === 0){
        glowOrange.push({ x: x + w/2 + 0.01, y: 1.6, z, w: 0.06, h: 0.3, d: 0.5 });
      } else {
        glowOrange.push({ x, y: 1.6, z: z + d/2 + 0.01, w: 0.5, h: 0.3, d: 0.06 });
      }
    }
  }
  instancedBoxes(matMetal, contPlain);
  instancedBoxes(matMetalSand, contSand);

  // ---- 回 94 (N05): コンテナ (26,-22) の 上へ上がる階段 ----
  // G26 の 決まり (1段 0.15〜0.3 / 奥行き 0.3 以上 / 幅 1.5 以上) の
  //   "コンテナの 上" への 上り口。10段 × 0.26 m = 2.6 m (コンテナの 上面に
  //   ちょうど 届く) × 奥行き 0.42 m × 幅 1.6 m。南面 (z=-20.75 = containerDefs の
  //   [26,-22,rot0] の 面) に Flush。鉄は 同じ matSteel → 同じ InstancedMesh。
  //   上りは -z 方面 (南から 北へ)。stairSpecs と botClimbs に 同じ値を 置く。
  const CST = { x: 26, faceZ: -20.75, steps: 10, stepH: 0.26, stepD: 0.42, stepW: 1.6 };
  for (let j = 0; j < CST.steps; j++){
    const h = (CST.steps - j) * CST.stepH; // j=0 が 一番高い段 (コンテナに 面する)
    const zc = CST.faceZ + CST.stepD / 2 + j * CST.stepD;
    steel(CST.x, 0, zc, CST.stepW, h, CST.stepD, true);
  }

  // ---- 木箱 (1.3m) ----
  const crateMat = new THREE.MeshStandardMaterial({ name: 'harbor-crate', map: concCrate.map, roughnessMap: concCrate.rough, bumpMap: concCrate.bump, bumpScale: 0.04, color: tone('sand', 0.86, 1.55), roughness: 0.9, metalness: 0.05, envMapIntensity: 0.5 });
  const crateDefs = [
    [ -4, 18, 1 ], [ 16, -18, 1 ], [ -14, -6, 1 ], [ 2, 8, 1 ], [ 2, 8, 2 ],
    [ 28, 24, 1 ], [ -20, 28, 1 ], [ -6, -12, 1 ], [ 18, 15, 1 ], [ -27, 2, 2 ],
  ];
  const crateItems = [];
  for (const [x, z, level] of crateDefs){
    const y = (level-1)*1.3;
    crateItems.push({ x, y, z, w: 1.3, h: 1.3, d: 1.3 });
    addCollider(x, y, z, 1.3, 1.3, 1.3);
    minimapRects.push({ x, z, w: 1.3, d: 1.3, h: y + 1.3 });
  }
  // 回 19 (N13): 小さい木箱 (0.7 m、4 個)。同じ crateMat → 同じ InstancedMesh
  //   (draw call は 不変)。collider は 付けない (小物 = 装飾。cover と
  //   ボットの 移動は 不変)。位置は 空所を検査して 選んだ
  //   (tools/_n13-clear.mjs): 通り・階段・坂・spawn・巡回点・pickups・
  //   既存の collider (余裕 0.9 m) を 避ける。
  const smallCrateDefs = [ [-24, -15, 0.3], [-11, -7, -0.2], [9, -25, 0.5], [-3, 10, 0.1] ];
  for (const [x, z, rotY] of smallCrateDefs){
    crateItems.push({ x, y: 0, z, w: 0.7, h: 0.7, d: 0.7, rot: [0, rotY, 0] });
  }

  // ---- 回 96 (N08): 積んだパレット (港の遮蔽物) ----
  // G26 の "低い壁・箱・柱・積んだパレットなど" のうち 欠けていた 形。
  //   1 枚 = 合板の箱 (1.2 × 0.14 × 1.0 m) を 7 枚 積む (上端 ~1.05 m)。
  //   弾 (raycast) と ボットの視線を 止める (crateItems = 同じ InstancedMesh →
  //   draw call は 不変)。 collider は 束 ひとつぶん (持ち前の ズレを 覆う 幅)。
  //   色は 砂色の 明暗 2 種 (instanceColor。模様の地は そのまま)。
  //   3 束は 三方囲みの 隠れ場所の 中 (下の uWalls)、2 束は 空所の 単独。
  const PALLET = { w: 1.2, h: 0.14, d: 1.0, gap: 0.012, levels: 7 };
  const C_PAL1 = tone('sand', 0.78, 1.1);
  const C_PAL2 = tone('sand', 0.6, 1.25);
  const palletDefs = [
    // [x, z, rotY] — 隐れ場所の 中 3 束 + 単独 2 束
    [ -13.3, 21.3, 0.06 ],  // U1 (-12, 20) の 中 (北西の 隅)
    [ -2.3, -16.3, -0.05 ], // U2 (-1, -15) の 中
    [ 9.3, 26.8, 0.04 ],    // U4 (8, 26) の 中
    [ 8, -4, 0.1 ],         // 単独 (東の 通りのはし)
    [ 22, 24, -0.08 ],      // 単独 (南東)
  ];
  const palletTop = PALLET.levels * (PALLET.h + PALLET.gap) - PALLET.gap; // ~1.05 m
  for (const [px, pz, rotY] of palletDefs){
    for (let i = 0; i < PALLET.levels; i++){
      // 手積みの 揺らぎ: 段ごとに 正反対へ少し ずらす +  tiny な 回転
      const jx = (i % 2 === 0 ? 1 : -1) * 0.035;
      const jz = (i % 2 === 0 ? -1 : 1) * 0.02;
      crateItems.push({
        x: px + jx, y: i * (PALLET.h + PALLET.gap), z: pz + jz,
        w: PALLET.w, h: PALLET.h, d: PALLET.d,
        rot: [0, rotY + (i % 2 === 0 ? 0.03 : -0.03), 0],
        color: i % 2 === 0 ? C_PAL1 : C_PAL2,
      });
    }
    addCollider(px, 0, pz, 1.3, palletTop, 1.12);
    minimapRects.push({ x: px, z: pz, w: 1.3, d: 1.12, h: palletTop });
  }
  instancedBoxes(crateMat, crateItems);

  // ---- 低い壁 (遮蔽) ----
  const lowWallDefs = [
    // [x, z, rot, len]
    [  0, -10, 0, 5 ], [ -6, 12, 1, 5 ], [ 20, 18, 0, 4.5 ],
    [ -16, -16, 1, 4 ], [  6, 22, 0, 5 ], [ -12, 28, 1, 4 ], [ 30, -12, 1, 4 ],
  ];
  const lowItems = [];
  for (const [x, z, rot, len] of lowWallDefs){
    const w = rot === 0 ? len : 0.45;
    const d = rot === 0 ? 0.45 : len;
    lowItems.push({ x, y: 0, z, w, h: 1.15, d });
    addCollider(x, 0, z, w, 1.15, d);
    minimapRects.push({ x, z, w, d, h: 1.15 });
  }

  // ---- 回 96 (N08): 三方を囲まれた 隠れ場所 (U 型の 低い壁) ----
  // G26 の "三方を囲まれた隠れる場所"。外側 5 m × 5 m、壁 厚み 0.45 × 高さ 1.15
  //   (低い壁と 同じ 寸法・同じ 材質 so 同じ InstancedMesh = draw call 不変)。
  //   open = 欠けている 面 (弹と 视线の 出入り口)。しゃがめば 中に 隠られ、
  //    opened 面の 外から 中を 狙える (三方が 壁で 四方は 開かない)。
  //   位置は 空所を検査して 選んだ (tools/_n08-clear.mjs の 結果):
  //   通り (x=±18 と z=0 の 帯)・坂・spawn・巡回点・pickups・階段の 真前を 避ける。
  const U_T = 0.45, U_H = 1.15, U_HALF = 2.5;
  const hideoutDefs = [
    { x: -12, z: 20, open: 'e' },  // 南西の 広場 (東へ 開く)
    { x: -1, z: -15, open: 'e' },  // 北中央の 広場 (東へ 開く)
    { x: 8, z: 26, open: 'w' },    // 南東 (西へ 開く)
  ];
  function uSegments(u){
    const { x: cx, z: cz, open } = u;
    const sideLen = U_HALF * 2 - U_T; // 側面は 裏壁の 内側から 开口まで
    const segs = [];
    if (open === 'e' || open === 'w'){
      const bx = open === 'e' ? cx - U_HALF + U_T / 2 : cx + U_HALF - U_T / 2;
      segs.push({ x: bx, z: cz, w: U_T, d: U_HALF * 2 }); // 裏壁
      const scx = open === 'e'
        ? cx - U_HALF + U_T + sideLen / 2
        : cx + U_HALF - U_T - sideLen / 2;
      segs.push({ x: scx, z: cz - U_HALF + U_T / 2, w: sideLen, d: U_T });
      segs.push({ x: scx, z: cz + U_HALF - U_T / 2, w: sideLen, d: U_T });
    } else {
      const bz = open === 'n' ? cz + U_HALF - U_T / 2 : cz - U_HALF + U_T / 2;
      segs.push({ x: cx, z: bz, w: U_HALF * 2, d: U_T }); // 裏壁
      const scz = open === 'n'
        ? cz - U_HALF + U_T + sideLen / 2
        : cz + U_HALF - U_T - sideLen / 2;
      segs.push({ x: cx - U_HALF + U_T / 2, z: scz, w: U_T, d: sideLen });
      segs.push({ x: cx + U_HALF - U_T / 2, z: scz, w: U_T, d: sideLen });
    }
    return segs;
  }
  for (const u of hideoutDefs){
    for (const s of uSegments(u)){
      lowItems.push({ x: s.x, y: 0, z: s.z, w: s.w, h: U_H, d: s.d });
      addCollider(s.x, 0, s.z, s.w, U_H, s.d);
      minimapRects.push({ x: s.x, z: s.z, w: s.w, d: s.d, h: U_H });
    }
  }

  // ---- 回 18: 作業デッキ (高低差の "坂") ----
  // ART の高低差 (段差・坂・2 階の通路) のうち "坂" を追加する。
  // デッキ (床) は普通の collider: 高さ 1.2 m なので步き上 (0.5 m・G26) できず、
  //   坂を登るか横からジャンプ (ジャンプ最高点 ~1.31 m) でしか上がれない。
  //   低い壁と同じ材質 so 同じ InstancedMesh に入る (draw call は増えない)。
  // 坂は collider にしない: physics.js の slopeHeightAt が footprint から面上の
  //   高さを計算する (physics.js のヘッダコメント参照)。
  //   緩い端 (x=22.5・高さ 0) だけが乗り口。側面は "壁" として通さない。
  // 回 17 の壊れの教訓: addSlope が mesh.computeBoundingSphere() を呼んでいたが、
  //   computeBoundingSphere は THREE.Mesh に無いメソッド (BufferGeometry と
  //   InstancedMesh の物)。buildWorld が例外を投げてゲーム全体が起動しなかった
  //   (no-frames・console エラー 1・window.__game なし)。
  //   → Mesh には geometry.computeBoundingSphere() を使う (culling は renderer が
  //     遅延計算するが、明示しておくと raycast 初発も速い)。
  // 回 93: 桟橋を東へ 1 m 延ばして マップ端 (clamp 34.5) まで 届かせる。
  //   従来 (x 28.5..33.5) は 坂を 上がった プレイヤーが 東端 (33.5) から
  //   落ちて 地面 (y=0) に 着地し、階段検査の Δy が 0 以下に なっていた。
  const DOCK = { x: 31.5, z: 16, w: 6, d: 5, h: 1.2 };
  addCollider(DOCK.x, 0, DOCK.z, DOCK.w, DOCK.h, DOCK.d);
  minimapRects.push({ x: DOCK.x, z: DOCK.z, w: DOCK.w, d: DOCK.d, h: DOCK.h });
  lowItems.push({ x: DOCK.x, y: 0, z: DOCK.z, w: DOCK.w, h: DOCK.h, d: DOCK.d });

  // ---- 回 94 (N05): 桟橋 (荷の台) の 南面への階段 ----
  //   西面の 坂 とは別に、南 (+z) から 上がれる 上り口。5段 × 0.24 m = 1.2 m
  //   (桟橋の 上面に ちょうど 届く) × 奥行き 0.42 m × 幅 1.6 m。上りは -z 方面。
  //   DOCK の 定義から 作る (別計算しない)。stairSpecs と 同じ値。
  {
    const steps = 5, stepH = 0.24, stepD = 0.42, stepW = 1.6;
    for (let j = 0; j < steps; j++){
      const h = (steps - j) * stepH;
      const zc = DOCK.z + DOCK.d / 2 + stepD / 2 + j * stepD;
      steel(DOCK.x, 0, zc, stepW, h, stepD, true);
    }
  }

  // 鉄の InstancedMesh (回 94: すべての steel() が 集まってから 1回)
  instancedBoxes(matSteel, steelItems);

  // 坂の定義 (physics.js の slopeHeightAt と同じ形)。勾配 1.2/6 = 20%。
  const slopes = [
    { x0: 22.5, x1: 28.5, z0: 14, z1: 17, axis: 'x', y0: 0, y1: 1.2 },
  ];
  // 坂の wedge mesh: 上面 + 両側の面だけ (低い端は外へ 0.4 m 延ばして地面に沈める —
  // 地面 plane (y=0) と同一平面的な Seam で Z-fighting しないため。高い端は
  // デッキの西面 (x=28.5) に Flush なので面を作らない = 内部で隠れる)。
  {
    const s = slopes[0];
    const EXT = 0.4, BOTTOM = -0.12;
    const grad = (s.y1 - s.y0) / (s.x1 - s.x0); // 0.2
    const xa = s.x0 - EXT, ha = s.y0 - grad * EXT; // 低い端の延長 (地面より下)
    const xb = s.x1, hb = s.y1;
    const z0 = s.z0, z1 = s.z1;
    const P = [], U = [];
    const tri = (a, b, c) => {
      for (const v of [a, b, c]){ P.push(v[0], v[1], v[2]); U.push(v[0] * 0.5, v[2] * 0.5); }
    };
    // 上面 (非 indexed なので computeVertexNormals が面ごとの法線を作る)
    tri([xa, ha, z0], [xb, hb, z1], [xb, hb, z0]);
    tri([xa, ha, z0], [xa, ha, z1], [xb, hb, z1]);
    // 側面 z0 (法線 -z)
    tri([xa, BOTTOM, z0], [xb, hb, z0], [xb, BOTTOM, z0]);
    tri([xa, BOTTOM, z0], [xa, ha, z0], [xb, hb, z0]);
    // 側面 z1 (法線 +z)
    tri([xa, BOTTOM, z1], [xb, BOTTOM, z1], [xb, hb, z1]);
    tri([xa, BOTTOM, z1], [xb, hb, z1], [xa, ha, z1]);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    geo.computeVertexNormals();
    geo.computeBoundingSphere(); // ← BufferGeometry のメソッド (Mesh に無いのは回 17 の教訓)
    const ramp = new THREE.Mesh(geo, matConcreteLow);
    ramp.name = 'ramp';
    ramp.castShadow = true;
    ramp.receiveShadow = true;
    root.add(ramp);
    rayTargets.push(ramp); // 弾も視認も坂で遮られる (デカールも坂面に載る)
  }

  instancedBoxes(matConcreteLow, lowItems);

  // ---- 回 19 (N13): 接地の影 (contact shadow) ----
  // G26 "影を柔らかく + 物の足もとに接地の影"。sun.shadow.radius 7 → 10 で
  //   penumbra を 柔らかくし、さらに 物の 足もとに 放射状グラデーションの
  //   "暗い 染み" の 平面を 置く (影が "浮いて" 見える のを 止める)。
  //   全部で 1 つの InstancedMesh (draw call +1)。castShadow=false (影は
  //   影を 落とさない)、receiveShadow=true (sky-check の "遠景" IM は
  //   receiveShadow=false で 判定する ので ここで 区別する)。
  //   rayTargets には 入れない (弾は 影の 平面を 素通りする)。
  const contactItems = [];
  for (const [x, z, rot, color, level] of containerDefs){
    if (level !== 1) continue; // 2 段目の 影は 1 段目と 同じ 所 (重ねない)
    const w = rot === 0 ? CL : CW, d = rot === 0 ? CW : CL;
    contactItems.push({ x, z, w: w + 1.6, d: d + 1.6 });
  }
  for (const [x, z] of crateDefs) contactItems.push({ x, z, w: 2.7, d: 2.7 });
  for (const [px, pz] of palletDefs) contactItems.push({ x: px, z: pz, w: 2.6, d: 2.4 });
  for (const [x, z] of [[-2,-24],[22,2],[-22,12],[8,-22]]) contactItems.push({ x, z, w: 2.2, d: 2.2 });
  for (const [x, z] of lampPositions) contactItems.push({ x, z, w: 2.0, d: 2.0 });
  for (let z = -26; z <= 6; z += 8) contactItems.push({ x: -28.25, z, w: 2.0, d: 2.0 });
  for (const it of lowItems) contactItems.push({ x: it.x, z: it.z, w: it.w + 0.9, d: it.d + 0.9 });
  {
    const csTex = new THREE.CanvasTexture(contactShadowTexture());
    csTex.colorSpace = THREE.SRGBColorSpace;
    const csMat = new THREE.MeshBasicMaterial({ name: 'harbor-contact', map: csTex, transparent: true, depthWrite: false });
    const csGeo = new THREE.PlaneGeometry(1, 1);
    csGeo.rotateX(-Math.PI / 2); // 地面に 寝かせる (法線 +y)
    const csIM = new THREE.InstancedMesh(csGeo, csMat, contactItems.length);
    contactItems.forEach((it, i) => {
      _pv.set(it.x, 0.03, it.z); // 床 (y=0) より 上、道路 (y=0.02) より 上
      _sv.set(it.w, 1, it.d);
      _m4.compose(_pv, _identQ, _sv);
      csIM.setMatrixAt(i, _m4);
    });
    csIM.instanceMatrix.needsUpdate = true;
    csIM.name = 'harbor-contact';
    csIM.castShadow = false;
    csIM.receiveShadow = true; // sky-check は receiveShadow=false を "遠景" と 判定する
    csIM.renderOrder = 2; // 透明面 (床より 後、が 基本)
    csIM.computeBoundingSphere();
    root.add(csIM);
  }

  // ---- 回 19 (N13): 小物 (縄巻 / ブイ / 標識の板 / ドラム) ----
  // G26 "その場所にある小物を足す (港 = 縄・ブイ・パレット・標識・木箱)"。
  //   位置は 空所を検査して 選んだ (tools/_n13-clear.mjs)。collider は
  //   付けない (装飾) — cover (colliders.length) と ボットの 移動は 不変。
  //   縄 4 + ブイ 4 + 標識 3 + 小さい木箱 4 (上の crateItems に入れた) +
  //   ドラム 3 = 18 個 (propCount)。新しい mesh は +4 (縄・ブイ・板・ドラム)。
  const propCount = 18;
  // 縄巻: 2 段の torus を 重ねる (下は 太く・上は 細く)。麻の 縄 so 砂色。
  const ropeGeo = mergeGeometries([
    new THREE.TorusGeometry(0.42, 0.12, 5, 14).rotateX(-Math.PI / 2).translate(0, 0.11, 0),
    new THREE.TorusGeometry(0.27, 0.10, 5, 12).rotateX(-Math.PI / 2).translate(0, 0.28, 0),
  ]);
  const matRope = new THREE.MeshStandardMaterial({ name: 'harbor-rope', color: tone('sand', 0.62, 0.75), roughness: 0.95, metalness: 0.0, envMapIntensity: 0.3 });
  const ropeDefs = [ [-13, -21], [-5, -8], [3, -8], [-24, 5] ];
  const ropeIM = new THREE.InstancedMesh(ropeGeo, matRope, ropeDefs.length);
  ropeDefs.forEach(([x, z], i) => {
    _pv.set(x, 0, z);
    _sv.set(1, 1, 1);
    _rotE.set(0, i * 1.7, 0); // 巻きの 向きを 毎回 slightly 変える
    _rotQ.setFromEuler(_rotE);
    _m4.compose(_pv, _rotQ, _sv);
    ropeIM.setMatrixAt(i, _m4);
  });
  ropeIM.instanceMatrix.needsUpdate = true;
  ropeIM.name = 'harbor-ropes';
  ropeIM.castShadow = true;
  ropeIM.receiveShadow = true;
  ropeIM.computeBoundingSphere();
  root.add(ropeIM);
  // ブイ: 球 + 支柱 を 連結した 形。縞の 模様 (橙の 地 + 紺の 帯)。
  const buoyGeo = mergeGeometries([
    new THREE.SphereGeometry(0.34, 12, 9).translate(0, 0.30, 0),
    new THREE.CylinderGeometry(0.05, 0.08, 0.4, 6).translate(0, 0.78, 0),
  ]);
  const buoyTex = new THREE.CanvasTexture(buoyTexture());
  buoyTex.colorSpace = THREE.SRGBColorSpace;
  const matBuoy = new THREE.MeshStandardMaterial({ name: 'harbor-buoy', map: buoyTex, roughness: 0.55, metalness: 0.1, envMapIntensity: 0.5 });
  const buoyDefs = [ [23, 5], [28, -5], [-31, 20], [5, 17] ];
  const buoyIM = new THREE.InstancedMesh(buoyGeo, matBuoy, buoyDefs.length);
  buoyDefs.forEach(([x, z], i) => {
    _pv.set(x, 0, z);
    const s = 0.95 + (i % 3) * 0.06; // 大きさの tiny な variation
    _sv.set(s, s, s);
    _rotE.set(0, i * 2.1, 0);
    _rotQ.setFromEuler(_rotE);
    _m4.compose(_pv, _rotQ, _sv);
    buoyIM.setMatrixAt(i, _m4);
  });
  buoyIM.instanceMatrix.needsUpdate = true;
  buoyIM.name = 'harbor-buoys';
  buoyIM.castShadow = true;
  buoyIM.receiveShadow = true;
  buoyIM.computeBoundingSphere();
  root.add(buoyIM);
  // 標識の板: 柱は 上の steel()、板は ここで (模様が 違うので別の IM)。
  const signTex = new THREE.CanvasTexture(signTexture());
  signTex.colorSpace = THREE.SRGBColorSpace;
  const matSign = new THREE.MeshStandardMaterial({ name: 'harbor-sign', map: signTex, roughness: 0.7, metalness: 0.3, envMapIntensity: 0.5 });
  const signGeo = new THREE.BoxGeometry(0.95, 0.6, 0.07);
  const signIM = new THREE.InstancedMesh(signGeo, matSign, signDefs.length);
  signDefs.forEach(([x, z, rotY], i) => {
    _pv.set(x, 1.62, z); // 柱 (1.5 m) の 上にはめ込む
    _sv.set(1, 1, 1);
    _rotE.set(0, rotY, 0);
    _rotQ.setFromEuler(_rotE);
    _m4.compose(_pv, _rotQ, _sv);
    signIM.setMatrixAt(i, _m4);
  });
  signIM.instanceMatrix.needsUpdate = true;
  signIM.name = 'harbor-signs';
  signIM.castShadow = true;
  signIM.receiveShadow = true;
  signIM.computeBoundingSphere();
  root.add(signIM);
  // ドラム: 縦の 筒 (12 分割)。コンテナの 金属模様 (matMetal) を そのまま使う
  //   (波形の 縦線が ドラムの 縦リブと 噛み合う)。色は 紺の 明暗 2 種。
  const drumGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.9, 12);
  drumGeo.translate(0, 0.45, 0);
  const drumDefs = [ [23, -19, C_NAVY], [23, 11, C_DARK], [-31, 14, C_PLAIN] ];
  const drumIM = new THREE.InstancedMesh(drumGeo, matMetal, drumDefs.length);
  drumDefs.forEach(([x, z, color], i) => {
    _pv.set(x, 0, z);
    _sv.set(1, 1, 1);
    _rotE.set(0, i * 0.9, 0);
    _rotQ.setFromEuler(_rotE);
    _m4.compose(_pv, _rotQ, _sv);
    drumIM.setMatrixAt(i, _m4);
    drumIM.setColorAt(i, color);
  });
  drumIM.instanceMatrix.needsUpdate = true;
  if (drumIM.instanceColor) drumIM.instanceColor.needsUpdate = true;
  drumIM.name = 'harbor-drums';
  drumIM.castShadow = true;
  drumIM.receiveShadow = true;
  drumIM.computeBoundingSphere();
  root.add(drumIM);

  // ---- 光る物 (ネオン帯 + 番号プレート + 照明の頭) ----
  // emissive は材質全体で同じ so 1 つの InstancedMesh でよい。影は従来どおり落とす。
  // 回 75 (M17): 光る 物 (壁の 帯・灯の 頭・クレーンの 灯) は 影を 落とさない。
  //    emissive の 帯や 頭の 影は 柱や コンテナの 影に 埋れて 読めず、
  //   影パスの 描画が 2 回 分 減る。receiveShadow は sky-check が
  //   "遠景 = 影も 受けない InstancedMesh" と 区別する ために 残す
  const glowO = instancedBoxes(matGlowOrange, glowOrange, { raycast: false, castShadow: false });
  const glowR = instancedBoxes(matGlowRed, glowRed, { raycast: false, castShadow: false });

  // ---- 遠景: 壁の外の倉庫とクレーン (回 25: シルエットの形) ----
  // 装飾だけでレイキャストにも物理にも出ないので 1 つの InstancedMesh にまとめる。
  //   倉庫 = 壁 + 切妻屋根 (傾いた 2 枚の板 + 棟押え)。
  //   クレーン = 脚 + 門梁 + ブーム (マップ方面へ) + 吊りcontreWeight + 塔 + たれ梁 + 吊り荷。
  //   空の skyline を変えるために サイロ・煙突・遠くのコンテナ束 も置く。
  // 色は紺の明Variation (instanceColor): 手前ほど明るく・クレーンは暗く → 影の奥行き。
  // 影は落とさない (シャドウカメラ ±45 の外にもあり、夕方のシルエットで十分なため)。
  const farMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0, envMapIntensity: 0.3 });
  const farItems = [];
  // 回 41 (I23 2 周目): 軸並行の 体の footprint (tools/sky-check.mjs の
  //   "遠景の 重なり 検査" 用)。傾いた 板 (屋根の 板・たれ梁・電線) は
  //   footprint に 入れない (構造の "足" として 重なるのは 正常なため)。
  const farFootprints = [];
  // 回 41: 夕日側の 暖色 rim。
  //   夕日は SUN_POS (-45,18,-30) → 影は (+x,+z) 方面へ 落ちる。
  //   太陽の 方位と 同じ 向きに 立つ シルエット (西/北の 倉庫・クレーン) は
  //   少しだけ 暖色を 寄せ、反対側の まま 寒色に 残す → "どの 側が 夕方か"
  //   が 遠景でも 読める (空の 太陽・影と 同じ 方位。回 25 の "そろえる" の
  //   遠景版)。lerp の 先は 橙の 暗い版 so 明さは 紺の ままで 色相だけ 動く。
  const _sunH = new THREE.Vector2(SUN_POS.x, SUN_POS.z).normalize();
  const _warmTo = tone('orange', 0.72, 1.0);
  let warmMax = 0;
  function farColor(x, z, lMult){
    const c = tone('navy', lMult, 1.0);
    const dxz = Math.hypot(x, z);
    if (dxz > 1){
      const k = Math.max(0, (x * _sunH.x + z * _sunH.y) / dxz);
      const t = Math.pow(k, 1.6) * 0.30;
      if (t > 0.02) c.lerp(_warmTo, t);
      // 回 41: 紺 → 橙 の RGB 補間は 彩度の 低い 所を 通るので、hue が
      //   5色の 系統 (暖 [7,50] / 寒 [196,228]) の 外 (紫・緑など) に 落ちる。
      //   補間の 後に hue を 確認し、系統外なら 寒色に 戻す → 暖色 rim は
      //   "太陽に 強く 向いた" 实例 (t が 大きい 所) に だけ 乗る。
      const hsl = { h: 0, s: 0, l: 0 };
      c.getHSL(hsl, THREE.SRGBColorSpace);
      const h = hsl.h * 360;
      // 系統の定義は 常設検査 (tools/color-audit.mjs / palette-check.mjs) と
      //   同じ: 暖 [7,50] / 寒 [196,228] の 2 帯 (350° 超の  wrap は 無い)。
      const inWarm = h >= 7 && h <= 50;
      if (!inWarm){
        c.copy(tone('navy', lMult, 1.0));
      } else if (t > warmMax){
        warmMax = t;
      }
    }
    return c;
  }
  // farBox: y = 下端。farBoxC: cy = 中心 (傾いた板用)。rot = [x,y,z] ラジアン。
  // owner = "どの 構造の 一部か" (footprint の 重なり 検査用。null なら 除外)。
  const farBox = (x, y, z, w, h, d, lMult, owner) => {
    farItems.push({ x, y, z, w, h, d, color: farColor(x, z, lMult) });
    if (owner) farFootprints.push({ x, z, w, d, owner });
  };
  const farBoxC = (x, cy, z, w, h, d, lMult, rot, owner) => {
    farItems.push({ x, cy, z, w, h, d, color: farColor(x, z, lMult), rot });
    if (owner) farFootprints.push({ x, z, w, d, owner });
  };

  // 切妻屋根: 傾いた 2 枚 + 棟押え。棟は長い方の軸に沿う。
  // 板の中心は "軒 = 壁の上端、棟 = 壁の上端 + rise" になるように計算する。
  //   軸まわりの回転の向き: x 軸 +ang 回転で +z 端が下がる / z 軸 +ang 回転で +x 端が上がる
  //   (node の smoke で板の端の高さを数値検査している)
  function gableRoof(x, z, w, d, wallTop, rise, lMult, owner){
    const ov = 0.3;          // 軒の張り出し
    const th = 0.26;         // 板の厚さ
    const alongX = w >= d;   // 棟の向き (長い軸)
    const span = alongX ? d : w;   // 傾く方の巾
    const len = (alongX ? w : d) + ov;
    const half = span / 2;
    const ang = Math.atan2(rise, half);
    const slopeLen = Math.hypot(half, rise) + ov * 0.5;
    const cy = wallTop + rise / 2;
    if (alongX){
      farBoxC(x, cy, z + half / 2, len, th, slopeLen, lMult, [ ang, 0, 0], owner);
      farBoxC(x, cy, z - half / 2, len, th, slopeLen, lMult, [-ang, 0, 0], owner);
    } else {
      farBoxC(x + half / 2, cy, z, slopeLen, th, len, lMult, [0, 0, -ang], owner);
      farBoxC(x - half / 2, cy, z, slopeLen, th, len, lMult, [0, 0,  ang], owner);
    }
    // 棟押え (2 枚の板の継ぎ目を覆う)
    if (alongX) farBox(x, wallTop + rise - 0.05, z - 0.17, len, 0.24, 0.34, lMult * 0.9, owner);
    else farBox(x - 0.17, wallTop + rise - 0.05, z, 0.34, 0.24, len, lMult * 0.9, owner);
  }

  // 倉庫 (壁の外の 6 棟。位置は従来どおり = 空のシルエットだけ変える)
  const farDefs = [
    [ -55, -20, 24, 12, 30 ], [ 55, 10, 20, 15, 40 ], [ 0, -60, 40, 10, 26 ], [ -20, 58, 30, 9, 24 ],
    [ 45, -50, 26, 13, 26 ], [ -50, 45, 22, 11, 22 ],
  ];
  for (const [x, z, w, h, d] of farDefs){
    farBox(x, 0, z, w, h, d, 1.55, `wh${x},${z}`);
    gableRoof(x, z, w, d, h, Math.min(w, d) * 0.22, 1.4, `wh${x},${z}`);
  }

  // クレーン: dir = +1 でブームが +x 方面 (マップ方面へ向ける)
  function crane(x, z, dir, owner){
    const H = 16; // 脚の高さ
    // 脚 (2本) + 交差補強 + 門梁 (脚の上)
    farBoxC(x - 3, H / 2, z, 1.2, H, 1.2, 1.35, null, owner);
    farBoxC(x + 3, H / 2, z, 1.2, H, 1.2, 1.35, null, owner);
    farBoxC(x, H - 1.5, z, 7.2, 1.0, 1.0, 1.3, null, owner);
    farBoxC(x, H + 0.6, z, 8.4, 1.2, 1.6, 1.4, null, owner);
    // ブーム (マップ方面へ 18m) + 後方腕 + 打ち重り
    farBoxC(x + dir * 11, H + 1.7, z, 18, 1.0, 1.0, 1.45, null, owner);
    farBoxC(x - dir * 5, H + 1.7, z, 6, 1.0, 1.0, 1.45, null, owner);
    farBoxC(x - dir * 8, H + 1.6, z, 2.6, 2.6, 2.0, 1.3, null, owner);
    // 塔 (ブームの付け根の上)
    farBoxC(x + dir * 2, H + 4.6, z, 1.2, 6, 1.2, 1.4, null, owner);
    // たれ梁 (塔の上 → ブームの端 / 塔の上 → 打ち重り)。傾いた細い箱。
    //   回転は atan2(dy, dx): z 軸 +ang 回転で +x 端が上がるので向きがそのまま合う。
    const topX = x + dir * 2, topY = H + 7.6;
    const tie = (tx, ty) => {
      const dx = tx - topX, dy = ty - topY;
      farBoxC((topX + tx) / 2, (topY + ty) / 2, z,
        Math.hypot(dx, dy), 0.45, 0.45, 1.4, [0, 0, Math.atan2(dy, dx)], owner);
    };
    tie(x + dir * 20, H + 2.2);   // ブームの端
    tie(x - dir * 8, H + 2.9);    // 打ち重りの上
    // 玉欄 + 吊りコード + 吊り荷 (ブームの下にぶら下がる)
    farBoxC(x + dir * 13, H + 1.0, z, 1.6, 0.7, 1.3, 1.3, null, owner);
    farBoxC(x + dir * 13, H - 1.2, z, 0.16, 3.8, 0.16, 1.25, null, owner);
    farBoxC(x + dir * 13, H - 3.3, z, 2.0, 0.45, 0.9, 1.3, null, owner);
  }
  crane(-48, -42, 1, 'craneNW');   // 北西 (ブームはマップ方面 +x)
  crane(50, 40, -1, 'craneSE');    // 南東 (ブームはマップ方面 -x)
  crane(-56, 14, 1, 'craneW');     // 西 (回 25 追加)

  // サイロ (縦の要素。3本ずつの束。倉庫の footprint と重ならない位置に置く)
  for (const [sx, sz] of [ [-40, -52], [58, -30], [-2, 66] ]){
    for (let i = 0; i < 3; i++){
      farBox(sx + i * 4.2, 0, sz, 3.4, 13 + (i % 2) * 2, 3.4, 1.5, `silo${sx},${sz}`);
    }
  }
  // 煙突 (細くて高い)
  farBox(30, 0, -62, 1.6, 24, 1.6, 1.3, 'chim1');
  farBox(-62, 0, 30, 1.6, 21, 1.6, 1.3, 'chim2');
  // 遠くのコンテナ束 (低い。倉庫のまわりに散らして "港" の読みを足す)
  for (const [sx, sz] of [ [-30, -38], [36, 36], [8, 52] ]){
    for (let i = 0; i < 3; i++){
      farBox(sx + i * 6.4, 0, sz, 6, 2.6, 2.5, 1.5 + (i % 2) * 0.15, `pile${sx},${sz}`);
    }
  }

  // ---- 回 41 (I23 2 周目): skyline に "形の 種類" を 足す ----
  // 回 25 は "倉庫 (切妻) + クレーン + 縦の 要素" だった。此处で
  //   ① のこぎり屋根の 倉庫 (north-light 型: 狭い 妻を 並べた 屋根)
  //   ② 水塔 (脚 + タンク + 帽 + 吐き口)
  //   ③ 送電の 鉄塔 + 電線 (細い 横の 要素)
  //   ④ 最外周の 輪 (半径 ~112-126 の 低い 塊: 霧 far 130 が 青灰に 溶かして
  //      "倉庫の 後ろの 遠い 層" に する)
  // を 足す。全部 同じ InstancedMesh に入るので draw call は 不変。
  //   配置は 既存の footprint と 重ならない 所へ 置き、tools/sky-check.mjs が
  //   重なりを 検査する (回 25 の 教訓: "中の物" が はみ出すと 壁面が 破綻する)。

  // ① のこぎり屋根: 壁 + 狭い 妻の 並べ (teeth 個の gableRoof)。
  function sawtoothRoof(x, z, w, d, wallTop, teeth, rise, lMult, owner){
    farBox(x, 0, z, w, wallTop, d, 1.55, owner);
    const td = d / teeth;
    for (let i = 0; i < teeth; i++){
      gableRoof(x, z - d / 2 + td * (i + 0.5), w, td, wallTop, rise, lMult, owner);
    }
  }
  sawtoothRoof(74, -64, 20, 16, 11, 4, 1.7, 1.4, 'saw1');

  // ② 水塔: 4本の 脚 + タンク + 帽 (積層した 箱) + 吐き口。
  function waterTower(x, z, H, owner){
    for (const [lx, lz] of [[-1.8, -1.8], [1.8, -1.8], [-1.8, 1.8], [1.8, 1.8]]){
      farBox(x + lx, 0, z + lz, 0.5, H, 0.5, 1.35, owner);
    }
    farBox(x, H, z, 4.6, 3.0, 4.6, 1.5, owner);        // タンク
    farBox(x, H + 3.0, z, 3.2, 1.1, 3.2, 1.35, owner); // 帽 (円錐を 箱で  approximation)
    farBox(x, H - 1.4, z, 0.5, 1.4, 0.5, 1.3, owner);  // 吐き口
  }
  waterTower(-74, 8, 12, 'wt1');

  // ③ 送電の 鉄塔 + 電線。鉄塔は 北の 外周に 3本、間に 2本の 電線。
  function pylon(x, z, H, owner){
    farBox(x, 0, z, 0.5, H, 0.5, 1.35, owner);
    farBox(x, H - 2.0, z, 4.8, 0.35, 0.35, 1.3, owner); // 腕 (上)
    farBox(x, H - 3.8, z, 3.4, 0.3, 0.3, 1.3, owner);   // 腕 (下)
    farBox(x, H, z, 0.3, 1.8, 0.3, 1.3, owner);         // 頂の スパイク
  }
  const PYL = [[-24, -78], [0, -82], [24, -78]];
  PYL.forEach(([x, z], i) => pylon(x, z, 14, `pyl${i}`));
  // 電線: 塔の 間を 結ぶ thinな 箱。y 軸回転 -ang で +x 軸が (dx,dz) 方面を向く。
  function wires(ax, az, bx, bz, H){
    const mx = (ax + bx) / 2, mz = (az + bz) / 2;
    const len = Math.hypot(bx - ax, bz - az);
    const ang = Math.atan2(bz - az, bx - ax);
    for (const dy of [-1.2, -2.6]){
      farBoxC(mx, H + dy, mz, len, 0.1, 0.1, 1.25, [0, -ang, 0], null);
    }
  }
  wires(PYL[0][0], PYL[0][1], PYL[1][0], PYL[1][1], 14);
  wires(PYL[1][0], PYL[1][1], PYL[2][0], PYL[2][1], 14);

  // ④ 最外周の 輪: 半径 ~112-126 に 低い 塊を 10個。霧 (far 130) が
  //   青灰に 溶かして "地平の 遠い 層" に する (倉庫より 一段 奥の 読み)。
  let ringMin = Infinity;
  for (let i = 0; i < 10; i++){
    const a = (i / 10) * Math.PI * 2 + 0.31;
    const r = 112 + (i % 3) * 7;
    const w = 16 + (i % 4) * 5, h = 6 + (i % 3) * 3, d = 10 + (i % 2) * 4;
    ringMin = Math.min(ringMin, r - Math.max(w, d) / 2);
    farBox(Math.cos(a) * r, 0, Math.sin(a) * r, w, h, d, 1.8, `ring${i}`);
  }

  instancedBoxes(farMat, farItems, { castShadow: false, receiveShadow: false, raycast: false });

  // ---- 明かり ----
  // 半球光 (空: 青灰 / 地面: 砂色)。影を読みやすくするため強さは控えめに。
  // 回 44 (I02 2 周目): 空の色を "夕空の青灰" そのものに、地面の色を "地面の跳ね
  // (砂色)" に。影の側 (縦面) は両方の 50/50 ミックスになる → 黒ではなく
  // 紺灰 (ART: 影 = 深い紺) で読める。強さは 0.62 → 0.68 と少しだけ上げる
  // (影の側が黒く潰れない分。日の光との比は保つ: 平行光 3.1 対 0.68)。
  const hemi = new THREE.HemisphereLight(tone('bluegrey', 0.9, 1.0), tone('sand', 0.55, 0.72), 0.68);
  root.add(hemi);
  // 平行光 (夕日・低い角度・影を落とす)
  // 位置と影の向きは SUN_POS (原点を向く) から決まる → 空の太陽と一致 (回 25)
  // 回 44: 2.9 → 3.1。半球光を上げた分を日の光でも持ち、影と日の光の比を
  // "影が読める" 水準に保つ (床の水平面では日の光の寄与が cos(18°) で小さいため)。
  const sun = new THREE.DirectionalLight(tone('orange', 1.16, 1.15), 3.1);
  sun.position.copy(SUN_POS); // 高度 ~18° の夕日 (長い影)
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  // 重要: ortho の境界を変えた後は updateProjectionMatrix が要る。
  // three はこれを自動ではやらない (SpotLightShadow だけやる) ので、
  // 呼ばないと影が既定の 10m×10m フラスタムに閉じ込められて "影がない" に見える。
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03; // 低い夕日での面的なざらつき (acne) 対策
  // 回 44: penumbra (影の縁の柔らかさ) の幅。radius は texel 単位
  // (新しい PCF の Vogel disk が texelSize を掛ける: three.module.js の
  // shadowmap_pars_fragment を確認)。2048 / 90m = 1 texel ≈ 4.4cm
  // → radius 7 ≈ 31cm の penumbra = 夕日の "柔らかい影"。
  //   (radius は PCFShadowMap / VSM でしか効かない。PCFSoft は r186 で削除)
  // 回 19 (N13): 7 → 10 (≈ 44cm)。もっと "柔らかい影" に。接地の影
  //   (harbor-contact) と 合わせて 物の 足もとが "地面に つく" 読みになる。
  sun.shadow.radius = 10;
  root.add(sun);
  root.add(sun.target);
  // target は原点: 影の向き = -SUN_POS と正確に反対になり、空の太陽の位置と一致する (回 25)。
  //   ortho ±45 はマップ (-35..35) をそのまま覆う (以前は target (10,0,10) だった)。
  sun.target.position.set(0, 0, 0);

  // 霧 (遠くが青灰に溶ける)。回 44: 溶け始めを 40 → 32、終端を 160 → 130 に。
  //   マップ端 (~70m) でfog ~0.39、遠景 (90-130m) で 0.6-1.0 → "遠くが溶ける" が
  //   マップの深さの中で読める。遊びの範囲 (カメラから ~45m 以内) は ~0.13 未満で
  //   ほぼ不変。
  const fog = new THREE.Fog(0x3E5C76, 32, 130);
  scene.fog = fog;

  // ---- dispose: マップが足した物を全部 scene から外して片付ける (M02) ----
  // 回 24: 実装は maps/disposekit.js の disposeTree に 1 つに まとめた
  //   (前の版は 4 ファイルに コピーで、実は 同じ では なかった —
  //    park は texture slot を 3つ しか 処理しなかった / site は bumpMap
  //    が 抜けていた。コピーは 差し替えを 忘れると 漏れる)。
  //   多重 dispose は disposed フラグで 止める (2回目は 何もしない)。
  let disposed = false;
  function dispose(){
    if (disposed) return;
    disposed = true;
    scene.remove(root);
    disposeTree(root);
    scene.fog = null;
  }

  return {
    id: 'harbor',
    half: MAP_HALF, // マップは -half..half (physics.js の外側 clamp など用)
    colliders,
    // 回 18 (N12): 遮蔽物の一覧 (ボットが 隠れる時に 読む マップの データ)。
    //   colliders から coverdata.js の 1 つの 関数で 作る (別計算しない)。
    cover: coverFromColliders(colliders),
    rayTargets,
    minimapRects,
    slopes, // 回 18: 坂の定義 (player.js / bots.js は world.slopes を moveEntity に渡す)
    // 回 93 (N04 / G26): 階段の 寸法の 台帳 ( west 通路の 階段 2 本 +
    //   回 94 の コンテナの 上り口と 桟橋の 南階段 )。
    //   値の 妥当性 (1 段 0.15〜0.3 / 奥行き 0.3 以上 / 幅 1.5 以上) は
    //   tools/maps-check.mjs が 検査する (build の 宣言で なく この データで)。
    stairSpecs: [
      { stepH: 0.275, stepD: 0.42, stepW: 3.5 }, // 南端の 階段 (z=8 から +z へ 下りる)
      { stepH: 0.275, stepD: 0.42, stepW: 3.5 }, // 北端の 階段 (z=-28 から -z へ)
      { stepH: 0.26, stepD: 0.42, stepW: 1.6 },  // 回 94: コンテナ (26,-22) の 上り口 (南面)
      { stepH: 0.24, stepD: 0.42, stepW: 1.6 },  // 回 94: 桟橋 (荷の台) の 南面 上り口
    ],
    // mapInfo().stairs = slopes.length + stairCount (坂 1 + 階段 4 = 5)。
    //   回 93 までは 通路の 階段 2 本が 数えられていなかった (stairs: 1 だった)。
    stairCount: 4,
    // 回 96 (N08): 三方囲みの 隠れ場所と パレット束の 台帳。
    //   tools/maps-check.mjs が "三方が 壁で 开口が 開いている" を
    //   collider と レイキャストで 検査する (宣言で ない)。
    hideouts: hideoutDefs.map(u => ({ x: u.x, z: u.z, open: u.open })),
    palletCount: palletDefs.length,
    // 回 19 (N13): 小物の 数 (mapInfo().props)。縄 4 + ブイ 4 + 標識 3 +
    //   小さい木箱 4 + ドラム 3 = 18。collider には 入らない (装飾)。
    propCount,
    glowMeshes: [glowO, glowR],
    playerSpawn: { x: 0, z: 30, yaw: 0 }, // yaw 0 = -z (マップの中心方面)
    botSpawns: [
      { x: -24, z: -26 }, { x: 24, z: -26 }, { x: -26, z: 24 }, { x: 26, z: 18 },
    ],
    botWaypoints: [
      // ボットの巡回ポイント (地面の上)。
      // 回 88 (G24 2 周目): 3 形の点 [x, z, y] は "高い所の巡回点"。
      //   bot 4 (東側) は 桟橋 (坂の上り口 → 桟橋の上面 y=1.2) まで 巡回する。
      //   上り口 (via) は botClimbs に 書き、戦闘で 中断された 後の
      //   一直線戻りでも 側面に ぶつからないように する (bots.js の 巡回分支)。
      // 回 94 (N05): bot 1 は 北端の 階段で 2 階の 通路 (y=2.2) へ、
      //   bot 2 は コンテナ (26,-22) の 上 (y=2.6) へ 上がる。
      //   "階段を ボットも 使う" の 実例 (botClimbs と 対で 読む)。
      [ [-24,-26], [-28.25,-24,2.2], [-8,-24], [-14,-8], [-24,-12] ],
      [ [24,-26], [10,-20], [14,-8], [26,-14], [26,-22,2.6] ],
      [ [-26,24], [-16,16], [-8,22], [-20,28] ],
      [ [26,18], [21.5,15.5], [31,16,1.2], [21.5,15.5] ],
    ],
    // 高い所への上り口 (回 88 / G24 2 周目 / M13): ボットが 3 形の巡回点へ
    // 行く時に 経由する 地面の 点。桟橋は 東面の 坂 (x 22.5..28.5, z 14..17)
    // で 登れる (上面的な 上り口は 坂の 低い端 の 外 = 坂の 側に 寄せる)。
    // 回 94 (N05): 通路の 北端の 階段 (via は 階段の 下り口から 1.6 m 北) と
    //   コンテナの 階段 (via は 階段の 南端から 約 0.8 m 南) を 追加。
    botClimbs: [
      { top: [31, 16, 1.2], via: [[21.5, 15.5]] },
      { top: [-28.25, -24, 2.2], via: [[-28.25, -32.5]] },
      { top: [26, -22, 2.6], via: [[26, -15.8]] },
    ],
    // 体力の箱の出る所 (回 80 / M16): マップデータが単一の事実。
    // 2 か所 (北中央の広場 + 南東の通り)。collider にも坂にも入らないこと
    // (tools/pickups-check.mjs と tools/maps-check.mjs が node で検査する)。
    // 値は回 29 の PICKUP_SPOTS と同一 (遊びは不変)。
    pickups: [
      { x: 0, z: -6 },
      { x: 18, z: 24 },
    ],
    // 空と明かりの設定 (標準の形。参照のみ — 所有は dispose が持つ)
    sky: skyMesh,
    hemi,
    sun,
    fog,
    lamps: lampLights,
    // 回 41: 遠景の 情報 (検査用)。items = InstancedMesh の アイテム数、
    //   footprints = 軸並行の 体の footprint (owner 付き)、warmMax = 暖色 rim の
    //   最大 lerp 係数、ringMin = 最外周の 輪の 最小半径。遊びには 使わない。
    farInfo: { items: farItems.length, footprints: farFootprints, warmMax, ringMin },
    dispose,
  };
}