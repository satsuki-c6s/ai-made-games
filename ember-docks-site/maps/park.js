// maps/park.js — 夕方の 街の 公園マップ (G24 の 3 マップ目 / M07)。
// harbor.js / ruins.js と "同じ形" を返す (maps/index.js の mapShapeProblems が検査する):
//   build(scene) で作り・dispose() で全部片付ける。
//
// このマップの 色は ART G24 の 公園パレット (5 色):
//   芝 #6C9A4B / 葉の深い緑 #2F5D3A / 石畳 #B9B2A5 / 水 #4FA3C7 / 街灯の明かり #F2A541
// 空は "夕方" (skytex.js の skyTexture。港と同じ 夕方の空)、日は "低い夕日"
// (高度 ~17°)。街灯は "点き始めた" 所 (橙の 光る頭 + PointLight)。
//
// 構成 (M07 の 項目 + ART の 公園):
//   - 芝生 70m × 70m (端から端まで 70m = 60〜80 の範囲)
//   - 真ん中の 噴水 (この回の 主役):
//       * 石の 水盤 (れす座の 断面。石畳の 色)
//       * 水面 (頂点を 時間で 動かす 揺れ + 映り込み。roughness 0.07 の 水)
//       * 真ん中の 水柱 (上がって 落ちる。高さの 包絡が ゆっくり 脈打つ)
//       * 水しぶきの 粒 (上限 140 個の Points。重力で 落ちて 消える)
//   - 木 10 本 (幹の コリジョンのみ。冠は 視覚のみ)
//   - 生け垣 8 枚 + 外周の 生け垣 (遮蔽)
//   - 回 16 (N10 / G26): 生け垣の U 型の 隠れ場所 2 か所 (三方囲み、
//     壁 厚み 0.45 × 高さ 1.15) + 東屋の 低い壁 2 枚 (南と 東、高さ 1.0)
//   - ベンチ 6 脚 (石の)
//   - 小物 (M18 / G24 3 周目): 花壇 3 か所・ごみ箱 3・自転車置き場 2・
//     案内の 看板 2 (架空の 文字。parktex.js の signTexture)
//   - 街灯 6 本 (点き始めた。光る頭 + PointLight 6 本。回 28 で 4 → 6)
//   - 石畳の 通り道 3 本 (南北 2 + 東西 1) + 噴水の 広場
//   - 小さな 丘 (北東。坂で 登れる) + 丘の上の 東屋 (4 本の 柱 + 四角の 屋根)
//   - 階段と 段差 (回 96 / N07 / G26): 丘の 石段 (南面) + 東屋への 段
//     (台地上的な 石の 基壇 + 西面の 一段) + 噴水の 縁の 段 (南面の 2 段)。
//     段差の 決まり (1段 0.15〜0.3 / 奥行き 0.3 以上 / 幅 1.5 以上 /
//     0.5 m 以下の 段は 歩くだけで上がれる) を stairSpecs に 書き、
//     stairSpot('park') は 丘の 石段の 下から 2 m 手前を 返す。
//     ボットは botClimbs の via に 石段の 上り口を 持つ (坂の 隣に)。
//   - プレイヤーとボットの出る所・体力の箱 2 か所
//   - 遠くの 街 (G24 2 周目: 2 重の 遠景)
//       * 手前の 輪: 窓の 模様 (点き始めた 窓が emissive で 光る) + 影
//       * 遠い 輪: 暗い 影だけ (霧に 溶ける。街の 奥行き)
//
// 毎フレームの 動き: world.update(dt) を 返す (main.js が 呼ぶ)。
//   噴水の 水柱・水面の 揺れ・水しぶき・街灯の またたき を 進める。
//   harbor は update を 持たない (main.js は optional チェック)。
//
// 回 28 (見た目 一段上げ。港・遺跡の 既にある 流儀を 公園に 当てた):
//   - 接地の影 (park-contact): 木・街灯・ベンチ・花壇・ごみ箱・自転車置き場・
//     案内板の 足もと (harbor-contact / ruins-contact と 同じ 流儀)
//   - bumpMap: 芝・石畳・樹皮 (parktex が { color, rough, bump } を 返す。
//     G26 の "凹凸の模様を 主な面に")
//   - 芝の 大きな 斑 (repeat 12×12 の 継ぎ目が 読めない 大きさ) +
//     石畳の 継ぎ目の 苔
//   - 噴水 2 段: 台の 上の 水盤 (park-fountain-bowl) + 水柱は その 上から
//   - 生け垣 1 枚ごとの 明暗 (instanceColor) + ベンチの 背もたれ
// 回 29 (噴水の 水を 一段上げる。M07 の 項目):
//   - 水柱の 包絡を 深く した (上がって 落ちる の 前後差が 読める) +
//     半径も 脈打たせる + 断面積 8 → 12 (丸い 柱。三角形 +16)
//   - 落ちる 水の 粒 (park-fountain-fall。上限 120 の Points):
//     水柱の 頂上から 弧を 書いて 落ちる + 上の 盃の 縁から 溢れて 落ちる
//   - 水面の normalMap (parktex の waterNormalTexture。offset を 流す)
//     → 細かい 波の 映り込みが 動く (水面の geometry に uv を 足した)
//   collider / rayTargets / minimapRects / slopes / cover は すべて 不変
//   (遊びは 不変)。重さは weight-check の 台帳の うち (casterTris 5400)。
import * as THREE from 'three';
import { skyTexture, sparkTexture, shade, contactShadowTexture } from '../textures.js';
import { grassTexture, cobbleTexture, barkTexture, cityTexture, signTexture, waterNormalTexture, pondTexture } from '../parktex.js';
import { coverFromColliders } from './coverdata.js';
import { disposeTree } from './disposekit.js';

export const MAP_HALF = 35; // マップは -35..35 (70m)

// ---- 公園パレット (ART G24。5 色そのもの) ----
const GRASS  = 0x6C9A4B; // 芝 (地面・丘)
const LEAF   = 0x2F5D3A; // 葉の深い緑 (木の冠・生け垣)
const COBBLE = 0xB9B2A5; // 石畳 (通り道・水盤・ベンチ・柱)
const WATER  = 0x4FA3C7; // 水 (噴水の水面・水柱・水しぶき)
const LAMP   = 0xF2A541; // 街灯の明かり (点き始めた街灯)

// 低い夕日 (港は 高度 ~18°。公园も "低い夕日" なので 同じくらいの高さ)。
// envmap.js は world.sun.position から 映り込みの 向きを 読むので、
// ここの 定数は "影の向き" と "映り込みの向き" を 必ず 揃える。
export const SUN_POS = new THREE.Vector3(-44, 15, 22); // 高度 ~17° の 低い夕日

// 太陽の "空の位置" を 球の uv で 表す (harbor.js の sunSkyParams と 同じ 式)。
export function sunSkyParams(){
  const elDeg = Math.atan2(SUN_POS.y, Math.hypot(SUN_POS.x, SUN_POS.z)) * 180 / Math.PI;
  const u = ((Math.atan2(SUN_POS.z, -SUN_POS.x) / (2 * Math.PI)) % 1 + 1) % 1;
  return { u, elDeg };
}

export function buildPark(scene){
  const root = new THREE.Group();
  root.name = 'map-park';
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

  // ---- 空 (夕方のグラデーションの球。港と同じ skyTexture) ----
  let skyMesh = null;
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
  // 色マップは sRGB、roughnessMap / bumpMap は NoColorSpace ( harbor.js と 同じ 決まり)。
  // 回 28: parktex が { color, rough, bump } を 返すので bumpMap も 載せる
  //   (G26 "凹凸の模様を 主な面に")。dispose は disposekit の TEX_SLOTS が 見る。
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
    let bump = null;
    if (pair.bump){
      bump = new THREE.CanvasTexture(pair.bump);
      bump.wrapS = bump.wrapT = THREE.RepeatWrapping;
      bump.colorSpace = THREE.NoColorSpace;
      bump.anisotropy = 4;
      bump.repeat.set(repeatX, repeatY);
    }
    return { map, rough, bump };
  }

  const grassPair  = makeTexPair(grassTexture(GRASS), 12, 12);          // 芝生
  const MOSS = shade(GRASS, 0.72, 0.8); // 石畳の 継ぎ目の 苔 (芝の 暗い 版)
  const cobbleNSPair = makeTexPair(cobbleTexture(COBBLE, 512, { moss: MOSS }), 1, 16);       // 石畳 (南北)
  const cobbleEWPair = makeTexPair(cobbleTexture(COBBLE, 512, { moss: MOSS }), 16, 1);       // 石畳 (東西)
  const cobblePlazaPair = makeTexPair(cobbleTexture(COBBLE, 512, { moss: MOSS }), 4, 4);     // 広場 (噴水の周り)
  const cobbleRimPair  = makeTexPair(cobbleTexture(COBBLE, 512, { moss: MOSS }), 6, 1);      // 水盤の 縁 (れす座の uv)
  const barkPair   = makeTexPair(barkTexture(shade(COBBLE, 0.62, 0.55).getHex()), 2, 1); // 樹皮 (石畳の 暗い 版)

  const matGrass = new THREE.MeshStandardMaterial({ map: grassPair.map, roughnessMap: grassPair.rough, bumpMap: grassPair.bump, bumpScale: 0.05, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.3 });
  const matPathNS = new THREE.MeshStandardMaterial({ map: cobbleNSPair.map, roughnessMap: cobbleNSPair.rough, bumpMap: cobbleNSPair.bump, bumpScale: 0.04, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matPathEW = new THREE.MeshStandardMaterial({ map: cobbleEWPair.map, roughnessMap: cobbleEWPair.rough, bumpMap: cobbleEWPair.bump, bumpScale: 0.04, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matPlaza = new THREE.MeshStandardMaterial({ map: cobblePlazaPair.map, roughnessMap: cobblePlazaPair.rough, bumpMap: cobblePlazaPair.bump, bumpScale: 0.04, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.35 });
  const matRim = new THREE.MeshStandardMaterial({ map: cobbleRimPair.map, roughnessMap: cobbleRimPair.rough, bumpMap: cobbleRimPair.bump, bumpScale: 0.05, roughness: 0.9, metalness: 0.0, envMapIntensity: 0.4, side: THREE.DoubleSide });
  const matBark = new THREE.MeshStandardMaterial({ map: barkPair.map, roughnessMap: barkPair.rough, bumpMap: barkPair.bump, bumpScale: 0.06, roughness: 1.0, metalness: 0.0, envMapIntensity: 0.25 });
  // 葉 (視覚のみ。冠は インスタンス + instanceColor で 明暗を ばらつかせる)
  const matLeaf = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, metalness: 0.0, envMapIntensity: 0.25 });
  // 生け垣 (葉の 深い緑。冠より 少し 暗く "刈られた 壁" に 読ませる)
  const matHedge = new THREE.MeshStandardMaterial({ color: shade(LEAF, 0.88, 0.95), roughness: 1.0, metalness: 0.0, envMapIntensity: 0.2 });
  // 石の 物 (ベンチ・柱・丘の 手すりなど)
  const matStone = new THREE.MeshStandardMaterial({ color: shade(COBBLE, 0.95, 0.95), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.35 });
  // 街灯の 柱 (石畳の 暗い 版。金属らしさを 少し)
  const matPole = new THREE.MeshStandardMaterial({ color: shade(COBBLE, 0.4, 0.5), roughness: 0.5, metalness: 0.6, envMapIntensity: 0.8 });
  // 光る物 (街灯の 頭): bloom の 閾値 (linear 輝度 0.82) を 超える 強さまで
  //   (橙: 0.462 × 3.4 = 1.57。 harbor / ruins の 決まり)。
  const matGlowLamp = new THREE.MeshStandardMaterial({
    color: shade(LAMP, 0.16, 0.78), emissive: LAMP, emissiveIntensity: 3.4, roughness: 0.6, envMapIntensity: 0.2 });
  // 遠くの 街の 影 (水色の 暗い 版。fog に 溶ける)
  const matCity = new THREE.MeshStandardMaterial({ color: shade(WATER, 0.3, 0.4), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15 });
  // G24 2 周目: 手前の 輪は "窓の 模様" 付き (cityTexture の 2 枚)。
  //   color map = 暗い 外壁 + 窓 / emissiveMap = 点いている 窓だけ。
  //   emissive = 街灯の 明かり (橙) × 2.6 → linear 輝度 ~1.20 > bloom 閾値 0.82
  //   (回 8 の 決まり: 光る物だけが 光る。点いていない 窓は 黒なので 光らない)。
  const cityPair = cityTexture(shade(WATER, 0.40, 0.5), LAMP);
  const facadeTex = new THREE.CanvasTexture(cityPair.color);
  facadeTex.colorSpace = THREE.SRGBColorSpace;
  facadeTex.anisotropy = 4;
  const windowTex = new THREE.CanvasTexture(cityPair.emissive);
  windowTex.colorSpace = THREE.SRGBColorSpace; // emissiveMap も 色の 模様 (sRGB)
  windowTex.anisotropy = 4;
  const matCityNear = new THREE.MeshStandardMaterial({
    map: facadeTex, emissiveMap: windowTex, emissive: LAMP, emissiveIntensity: 2.6,
    roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15 });

  // ---- 水 (M07 の 主役。回 29 で 一段上げ) ----
  // 水面: roughness 0.07 の 水。scene.environment (envmap.js の PMREM) を
  //   強く 映して "映り込み" を 出す (envMapIntensity 1.6)。頂点を 時間で
  //   動かす 揺れ + 法線の 再計算で 夕日の テカリが 揺れる。
  //   回 29: parktex の waterNormalTexture を normalMap に 載せ、offset を
  //   時間で 流す → 細かい 波の 映り込みが 動く (低い夕日と 街灯の
  //   PointLight の テカリが 揺れる)。repeat 2×2 で 波の 縮尺を 水面に 合わせる。
  const waterNormalTex = new THREE.CanvasTexture(waterNormalTexture(256).color);
  waterNormalTex.wrapS = waterNormalTex.wrapT = THREE.RepeatWrapping;
  waterNormalTex.colorSpace = THREE.NoColorSpace; // 法線は 色の 模様ではない
  waterNormalTex.repeat.set(2, 2);
  const matWater = new THREE.MeshStandardMaterial({
    color: shade(WATER, 0.92, 1.0), roughness: 0.07, metalness: 0.0,
    envMapIntensity: 1.6, transparent: true, opacity: 0.88, side: THREE.DoubleSide,
    normalMap: waterNormalTex, normalScale: new THREE.Vector2(0.5, 0.5) });
  // 水柱: 半透明の 水 (水面より 明るく)。
  const matJet = new THREE.MeshStandardMaterial({
    color: shade(WATER, 1.25, 0.9), roughness: 0.15, metalness: 0.0,
    envMapIntensity: 1.2, transparent: true, opacity: 0.6, depthWrite: false });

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

  // ---- 地面 (芝生) ----
  {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(MAP_HALF*2 + 4, MAP_HALF*2 + 4), matGrass);
    ground.rotation.x = -Math.PI/2;
    ground.receiveShadow = true;
    root.add(ground);
    rayTargets.push(ground);
  }
  // 3 本の 通り道 (x=-16 / x=16 の 南北 + z=12 の 東西。噴水の 南を 通る)
  // 回 30 (M08): 道は 小さな地図にも 出す (path: true の 平面の 長方形。
  //   hud.js が 障害物より 先に 薄い 石畳色で 描く。h は 0.05 = ほぼ 地面)。
  for (const [x, z, w, d, mat] of [
    [-16, 0, 4.5, 74, matPathNS],
    [ 16, 0, 4.5, 74, matPathNS],
    [  0, 12, 74, 4.5, matPathEW],
  ]){
    const path = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    path.rotation.x = -Math.PI/2;
    path.position.set(x, 0.02, z);
    path.receiveShadow = true;
    root.add(path);
    minimapRects.push({ x, z, w, d, h: 0.05, path: true });
  }
  // 噴水の 広場 (半径 8 の 石畳の 円)。地図にも 出す (path: true)
  {
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(8, 32), matPlaza);
    plaza.rotation.x = -Math.PI/2;
    plaza.position.y = 0.015;
    plaza.receiveShadow = true;
    root.add(plaza);
    minimapRects.push({ x: 0, z: 0, w: 16, d: 16, h: 0.05, path: true });
  }

  // ---- 噴水 (マップの 真ん中。M07 の 主役) ----
  // 水盤: れす座の 断面 (内側の 壁 → 上面 → 外側の 壁)。石畳の 色。
  const FOUNT_R = 5.0;      // 外側の 半径
  const FOUNT_IR = 4.3;     // 内側の 半径 (水面の 半径)
  const FOUNT_H = 0.8;      // 縁の 高さ
  const WATER_Y = 0.62;     // 水面の 高さ
  {
    const pts = [
      new THREE.Vector2(FOUNT_IR, 0),
      new THREE.Vector2(FOUNT_IR, FOUNT_H),
      new THREE.Vector2(FOUNT_R, FOUNT_H),
      new THREE.Vector2(FOUNT_R, 0),
    ];
    const rim = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), matRim);
    rim.name = 'park-fountain-rim';
    rim.castShadow = true;
    rim.receiveShadow = true;
    root.add(rim);
    rayTargets.push(rim);
    // 当たり: 水盤の 真ん中の 箱 (縁より やや 低く。水柱は 上に 抜ける)
    addCollider(0, 0, 0, FOUNT_R * 2, FOUNT_H, FOUNT_R * 2);
    minimapRects.push({ x: 0, z: 0, w: FOUNT_R * 2, d: FOUNT_R * 2, h: FOUNT_H });
  }
  // 中央の 台 (水柱の 根。石の)
  {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, 0.95, 10), matStone);
    ped.position.y = 0.475;
    ped.castShadow = true;
    ped.receiveShadow = true;
    root.add(ped);
    rayTargets.push(ped);
  }
  // 回 28: 上の 水盤 (2 段の 噴水)。台の 上に 小さな 盃を 載せ、
  //   水柱は この 盃の 上から 上がる。影は 落とさない (casterTris の 予算が
  //   5254/5300 なので。台の 影が 水面に 在るので 見栄えは 保つ)。
  //   collider / rayTargets には 入れない (水盤の 箱 collider と 水面・台が
  //   元から 弾と 视线を 止める。盃は 視覚の 足し物)。
  {
    const pts = [
      new THREE.Vector2(0.30, 0.95),
      new THREE.Vector2(0.42, 1.05),
      new THREE.Vector2(1.45, 1.05),
      new THREE.Vector2(1.50, 1.35),
      new THREE.Vector2(0.55, 1.35),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(pts, 20), matRim);
    bowl.name = 'park-fountain-bowl';
    bowl.castShadow = false;
    bowl.receiveShadow = true;
    root.add(bowl);
  }

  // 水面: 中心の 頂点 + 環ごとの 頂点 (リング・グリッド)。頂点を 時間で 動かす。
  //   揺れ = 中心から 広がる 波 + 角度方向の 波 + 細かい 波の 重ね。
  //   r=0 の 中心は 動かない (台の 所)。法線は 毎フレーム 計算し直す。
  //   回 29: uv を 足す (normalMap が 要る。中心 (0.5,0.5) から 半径方向に
  //   広がる 写像 — 波の 模様が 水盤の 真ん中を 中心に 流れる)。
  const W_RINGS = 9, W_SEGS = 36;
  let waterMesh = null, waterGeo = null;
  const waterBase = []; // 各頂点の { r, a } (半径と 角度)
  {
    const positions = [0, 0, 0];
    const uvs = [0.5, 0.5];
    waterBase.push({ r: 0, a: 0 });
    const indices = [];
    for (let i = 1; i <= W_RINGS; i++){
      const r = FOUNT_IR * i / W_RINGS;
      for (let j = 0; j < W_SEGS; j++){
        const a = (j / W_SEGS) * Math.PI * 2;
        positions.push(Math.cos(a) * r, 0, Math.sin(a) * r);
        uvs.push(0.5 + Math.cos(a) * r / (FOUNT_IR * 2), 0.5 + Math.sin(a) * r / (FOUNT_IR * 2));
        waterBase.push({ r, a });
      }
    }
    // 中心の ファンの 三角形 (上向き = 反時計回りは (0, b, a))
    for (let j = 0; j < W_SEGS; j++){
      const a = 1 + j;
      const b = 1 + ((j + 1) % W_SEGS);
      indices.push(0, b, a);
    }
    // 環の 四角形 (2 三角形。上向き)
    for (let i = 1; i < W_RINGS; i++){
      const ring0 = 1 + (i - 1) * W_SEGS;
      const ring1 = 1 + i * W_SEGS;
      for (let j = 0; j < W_SEGS; j++){
        const j2 = (j + 1) % W_SEGS;
        indices.push(ring0 + j, ring0 + j2, ring1 + j2);
        indices.push(ring0 + j, ring1 + j2, ring1 + j);
      }
    }
    waterGeo = new THREE.BufferGeometry();
    waterGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    waterGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    waterGeo.setIndex(indices);
    waterGeo.computeVertexNormals();
    waterGeo.computeBoundingSphere();
    waterGeo.boundingSphere.radius += 0.3; // 揺れの 余白
    waterMesh = new THREE.Mesh(waterGeo, matWater);
    waterMesh.name = 'park-fountain-water';
    waterMesh.position.y = WATER_Y;
    waterMesh.receiveShadow = true;
    root.add(waterMesh);
    rayTargets.push(waterMesh);
  }

  // 水柱: 台の 上から 上がる 円柱。高さの 包絡が ゆっくり 脈打って
  //   "上がって 落ちる" 動きに なる (頂上は 常に 水盤の 上を 超える)。
  //   回 29: 断面積を 12 に (丸い 柱の 読み。三角形 +16 = 予算の うち)。
  //   半径も 包絡と 一緒に 脈打つ (update 参照) — "水が 吐き出される" 読み。
  const jet = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.13, 1, 12),
    matJet);
  jet.geometry.translate(0, 0.5, 0); // 下端を 原点に (scale.y で 伸びる)
  jet.name = 'park-fountain-jet';
  jet.position.y = 1.3; // 回 28: 上の 水盤の 縁から 上がる (2 段の 噴水)
  jet.castShadow = false; // 半透明の 影は 変なので 落とさない
  root.add(jet);

  // 水しぶきの 粒 (上限 SPLASH_N 個の Points。重力で 落ちて 消える)。
  //   出所: 水柱の 頂上が 水面へ 落ちる 所 (台の 周りの リング)。
  //   色: 水の 明るい 版から 寿命の 割に 暗く (additive なので 0 = 透明)。
  const SPLASH_N = 140;
  const splashPos = new Float32Array(SPLASH_N * 3);
  const splashCol = new Float32Array(SPLASH_N * 3);
  const splashVel = new Float32Array(SPLASH_N * 3);
  const splashLife = new Float32Array(SPLASH_N); // 0 = 死んだ粒
  const splashMax = new Float32Array(SPLASH_N);
  let splashCursor = 0;
  let splashAcc = 0;
  const splashBase = shade(WATER, 2.0); // linear 輝度 ~0.64 < 0.82 (bloom しない)
  let splashPoints = null;
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(splashPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(splashCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.12, map: sparkTexture(), vertexColors: true,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    splashPoints = new THREE.Points(geo, mat);
    splashPoints.name = 'park-fountain-splash';
    splashPoints.frustumCulled = false; // 頂点が 動く (バウンディングSphere を 信じない)
    root.add(splashPoints);
  }
  function spawnSplash(env){
    const i = splashCursor;
    splashCursor = (splashCursor + 1) % SPLASH_N;
    const a = Math.random() * Math.PI * 2;
    const r = 1.7 + Math.random() * 0.8; // 回 28: 上の 水盤の 外 (盃の 陰に 隠れない)
    splashPos[i*3]   = Math.cos(a) * r;
    splashPos[i*3+1] = WATER_Y + 0.04;
    splashPos[i*3+2] = Math.sin(a) * r;
    const up = 1.6 + Math.random() * 1.6 + env * 1.4;   // 上へ (水柱が 強い時ほど 高い)
    const out = 0.3 + Math.random() * 0.8;              // 外へ
    splashVel[i*3]   = Math.cos(a) * out;
    splashVel[i*3+1] = up;
    splashVel[i*3+2] = Math.sin(a) * out;
    splashLife[i] = splashMax[i] = 0.45 + Math.random() * 0.4;
  }

  // 回 29: 落ちる 水の 粒 (上限 FALL_N 個の Points)。2 つの 出所:
  //   a) 水柱の 頂上 — 外へ 弧を 書いて 落ちる ("上がって 落ちる" の 読み)
  //   b) 上の 盃の 縁 — 溢れて 下の 水盤へ 落ちる (2 段の 噴水の 流れ)
  //   水面 (WATER_Y) より 下へ 沈んだら 消える。色は しぶきと 同じ 水の
  //   明るい 版 (additive。linear 輝度 ~0.64 < 0.82 なので bloom しない)。
  //   粒の 数に 上限が 付く (cursor が 一周したら 古い粒を 上書き)。
  const FALL_N = 120;
  const fallPos = new Float32Array(FALL_N * 3);
  const fallCol = new Float32Array(FALL_N * 3);
  const fallVel = new Float32Array(FALL_N * 3);
  const fallLife = new Float32Array(FALL_N); // 0 = 死んだ粒
  const fallMax = new Float32Array(FALL_N);
  let fallCursor = 0;
  let fallAccTop = 0, fallAccRim = 0;
  let fallPoints = null;
  {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(fallPos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(fallCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.1, map: sparkTexture(), vertexColors: true,
      blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    fallPoints = new THREE.Points(geo, mat);
    fallPoints.name = 'park-fountain-fall';
    fallPoints.frustumCulled = false; // 頂点が 動く (バウンディングSphere を 信じない)
    root.add(fallPoints);
  }
  function spawnFallTop(env, jetTopY){
    const i = fallCursor;
    fallCursor = (fallCursor + 1) % FALL_N;
    const a = Math.random() * Math.PI * 2;
    const r0 = 0.04 + Math.random() * 0.1;
    fallPos[i*3]   = Math.cos(a) * r0;
    fallPos[i*3+1] = jetTopY;
    fallPos[i*3+2] = Math.sin(a) * r0;
    const out = 0.35 + Math.random() * 0.85 + env * 0.5; // 外へ (弧を 書く)
    const up = 0.15 + Math.random() * 0.7;
    fallVel[i*3]   = Math.cos(a) * out;
    fallVel[i*3+1] = up;
    fallVel[i*3+2] = Math.sin(a) * out;
    fallLife[i] = fallMax[i] = 0.55 + Math.random() * 0.45;
  }
  function spawnFallRim(){
    const i = fallCursor;
    fallCursor = (fallCursor + 1) % FALL_N;
    const a = Math.random() * Math.PI * 2;
    const r0 = 1.42 + Math.random() * 0.12; // 盃の 縁 (半径 ~1.5)
    fallPos[i*3]   = Math.cos(a) * r0;
    fallPos[i*3+1] = 1.33; // 盃の 縁の 高さ
    fallPos[i*3+2] = Math.sin(a) * r0;
    const out = 0.1 + Math.random() * 0.25; // ごく ゆっくり 溢れて
    fallVel[i*3]   = Math.cos(a) * out;
    fallVel[i*3+1] = 0.05;
    fallVel[i*3+2] = Math.sin(a) * out;
    fallLife[i] = fallMax[i] = 0.4 + Math.random() * 0.3;
  }

  // ---- 木 (幹の コリジョンのみ。冠は 視覚のみ = レイも 当たらない) ----
  const treeDefs = [
    { x: -26, z: -26, h: 2.7, r: 2.2 },
    { x: -24, z: -6,  h: 2.5, r: 1.9 },
    { x: -27, z: 10,  h: 2.6, r: 2.0 },
    { x: -10, z: -27, h: 2.4, r: 1.8 },
    { x: -8,  z: 26,  h: 2.7, r: 2.1 },
    { x: 6,   z: -24, h: 2.5, r: 1.9 },
    { x: 10,  z: 6,   h: 2.3, r: 1.7 },
    { x: 26,  z: -10, h: 2.6, r: 2.0 },
    { x: 8,   z: 28,  h: 2.4, r: 1.8 },
    { x: 20,  z: 27,  h: 2.5, r: 1.9 },
  ];
  {
    // 幹 (単位 cylinder を インスタンスで。下端を 原点に 寄せて スケール)
    const trunkGeo = new THREE.CylinderGeometry(0.26, 0.38, 1, 7);
    trunkGeo.translate(0, 0.5, 0);
    const trunks = new THREE.InstancedMesh(trunkGeo, matBark, treeDefs.length);
    for (let i = 0; i < treeDefs.length; i++){
      const t = treeDefs[i];
      _pv.set(t.x, 0, t.z);
      _sv.set(1, t.h, 1);
      _m4.compose(_pv, _identQ, _sv);
      trunks.setMatrixAt(i, _m4);
      addCollider(t.x, 0, t.z, 0.76, t.h, 0.76);
    }
    trunks.instanceMatrix.needsUpdate = true;
    trunks.castShadow = true;
    trunks.receiveShadow = true;
    trunks.computeBoundingSphere();
    root.add(trunks);
    rayTargets.push(trunks);
    // 冠 (二十面体の 玉を 2 個ずつ。detail 2 = 320 三角形/玉 — 丸い 冠の 読み。
    // instanceColor で 明暗を ばらつかせる)
    const crownGeo = new THREE.IcosahedronGeometry(1, 2);
    const crowns = new THREE.InstancedMesh(crownGeo, matLeaf, treeDefs.length * 2);
    const _c = new THREE.Color();
    let ci = 0;
    for (const t of treeDefs){
      // 大きい 玉 (主冠)
      _pv.set(t.x, t.h + t.r * 0.72, t.z);
      _sv.set(t.r, t.r * 0.85, t.r);
      _m4.compose(_pv, _identQ, _sv);
      crowns.setMatrixAt(ci, _m4);
      _c.copy(shade(LEAF, 0.95 + Math.random() * 0.25, 0.95));
      crowns.setColorAt(ci, _c);
      ci++;
      // 小さい 玉 (横に 寄せて 形を 崩す)
      _pv.set(t.x + (Math.random() - 0.5) * t.r, t.h + t.r * 1.25, t.z + (Math.random() - 0.5) * t.r);
      const r2 = t.r * 0.62;
      _sv.set(r2, r2 * 0.9, r2);
      _m4.compose(_pv, _identQ, _sv);
      crowns.setMatrixAt(ci, _m4);
      _c.copy(shade(LEAF, 0.8 + Math.random() * 0.2, 0.9));
      crowns.setColorAt(ci, _c);
      ci++;
    }
    crowns.instanceMatrix.needsUpdate = true;
    if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
    crowns.castShadow = true;
    crowns.receiveShadow = true;
    crowns.computeBoundingSphere();
    root.add(crowns); // rayTargets には 入れない (冠は 視覚のみ)
  }

  // ---- 生け垣 (遮蔽。葉の 深い緑) ----
  const hedgeDefs = [
    { x: -24, z: -16, w: 6,   d: 1.2 },
    { x: -24, z: 16,  w: 6,   d: 1.2 },
    { x: 24,  z: -16, w: 6,   d: 1.2 },
    { x: -9,  z: 20,  w: 1.2, d: 6 },
    { x: 9,   z: -20, w: 1.2, d: 6 },
    { x: 20,  z: 4,   w: 1.2, d: 6 },
    { x: -20, z: -4,  w: 1.2, d: 6 },
    { x: 12,  z: 24,  w: 6,   d: 1.2 },
  ];
  // 回 75 (M17): 中の 生け垣 + 外周の 生け垣 (マップの 境界 4 面) を
  //   1 つの InstancedMesh に まとめる。同じ matHedge・同じ 箱なので 見た目は 同一。
  //   描画は main / 影 / GTAO の GBuffer で 各 1 回 ずつ → 3 回 分 減る。
  //   collider / minimapRects の 中身と 順は 従来と 同じ (8 + 4 = 12)。
  //   rayTargets は 2 本から 1 本に なるが、当たる 箱は 同じ 12 枚 (遊びは 不変)。
  const hedgeItems = hedgeDefs.map(h => ({ x: h.x, y: 0, z: h.z, w: h.w, h: 1.3, d: h.d }));
  {
    const BH = 1.5, BT = 1.0;
    hedgeItems.push(
      { x: 0, y: 0, z: -MAP_HALF - BT/2, w: MAP_HALF*2 + BT*2, h: BH, d: BT },
      { x: 0, y: 0, z:  MAP_HALF + BT/2, w: MAP_HALF*2 + BT*2, h: BH, d: BT },
      { x: -MAP_HALF - BT/2, y: 0, z: 0, w: BT, h: BH, d: MAP_HALF*2 },
      { x:  MAP_HALF + BT/2, y: 0, z: 0, w: BT, h: BH, d: MAP_HALF*2 },
    );
  }
  // ---- 回 16 (N10 / G26): 生け垣の 隠れ場所 (U 型の 三方囲み) 2 か所 ----
  // G26 の "三方を囲まれた隠れる場所" を 公園の 素材 (生け垣) で 作る。
  // 寸法は 港 (回 96) / 遺跡 (回 97) と 同じ: 外側 5 m × 5 m、壁 厚み 0.45 ×
  //   高さ 1.15 (低い壁の 決まり 1.0〜1.2 の 中)。他の 生け垣 (1.3 m) より
  //   やや 低い 列 — "囲み" として 読めれば よく、しゃがめば 中に 隠られる。
  //   wall は 同じ matHedge の インスタンスに 入る (mesh は 増えない)。
  //   collider / rayTargets / minimapRects は 上の hedgeItems の 流れと
  //   同じ (生け垣は 元から 弾と 视线を 止める rayTargets に 入っている)。
  // 位置の 決まり: 通路 (x=±16 と z=12 の 帯)・噴水広場 (r<8)・spawn・
  //   pickups・巡回点の 経路・既存の collider (余裕 0.25 m 以上)・外周の
  //   生け垣・マップ端 を 避ける (tools/cover-check.mjs が 検査する)。
  const U_T = 0.45, U_H = 1.15, U_HALF = 2.5;
  const hideoutDefs = [
    { x: -21, z: 28, open: 'n' }, // 南西の 芝 (北へ 開く。bot2 の 巡回経路の 外)
    { x: 24,  z: 7,  open: 's' }, // 東側 (南へ 開く。東西の 通路の 方面から 覗ける)
  ];
  function uSegments(u){
    const { x: cx, z: cz, open } = u;
    const sideLen = U_HALF * 2 - U_T; // 側面は 裏壁の 内側から 開口まで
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
      hedgeItems.push({ x: s.x, y: 0, z: s.z, w: s.w, h: U_H, d: s.d });
    }
  }
  // 回 28: 生け垣 1 枚ごとに ごく仅かな 明暗の 差 (instanceColor。同じ 葉でも
  //   "刈られた 時期の 違う 垣" の 読み。matHedge の 色に 掛かるので 0.92〜1.06)
  {
    const _hc = new THREE.Color();
    for (let i = 0; i < hedgeItems.length; i++){
      _hc.setScalar(0.92 + ((i * 37) % 9) / 60);
      hedgeItems[i].color = _hc.clone();
    }
  }
  instancedBoxes(matHedge, hedgeItems);
  for (const it of hedgeItems){
    addCollider(it.x, it.y, it.z, it.w, it.h, it.d);
    minimapRects.push({ x: it.x, z: it.z, w: it.w, d: it.d, h: it.h });
  }

  // ---- ベンチ (石の。座面 + 脚 2 本) ----
  const benchDefs = [
    { x: -13.2, z: -5,  rot: 1 },
    { x: -13.2, z: 5,   rot: 1 },
    { x: 13.2,  z: -5,  rot: 1 },
    { x: 13.2,  z: 5,   rot: 1 },
    { x: -4,    z: 15.6, rot: 0 },
    { x: 4,    z: 15.6, rot: 0 },
  ];
  {
    const items = [];
    for (const b of benchDefs){
      const along = b.rot === 1; // 長辺が z 方向
      const w = along ? 0.55 : 1.9;
      const d = along ? 1.9 : 0.55;
      // 座面
      items.push({ x: b.x, y: 0.42, z: b.z, w, h: 0.14, d });
      // 脚 (長辺の 両端)
      const lx = along ? 0 : 0.75, lz = along ? 0.75 : 0;
      items.push({ x: b.x - lx, y: 0, z: b.z - lz, w: 0.16, h: 0.42, d: 0.5 });
      items.push({ x: b.x + lx, y: 0, z: b.z + lz, w: 0.16, h: 0.42, d: 0.5 });
      // 背もたれ (回 28。噴水から 遠い 側に 1 枚。座面の 外形に 収まるので
      //   collider は 変えない。弹は この IM が 止めるので 抜けない)
      if (along){
        items.push({ x: b.x + (b.x > 0 ? 0.21 : -0.21), y: 0.56, z: b.z, w: 0.12, h: 0.44, d: 1.9 });
      } else {
        items.push({ x: b.x, y: 0.56, z: b.z + 0.21, w: 1.9, h: 0.44, d: 0.12 });
      }
      addCollider(b.x, 0, b.z, w, 0.56, d);
      minimapRects.push({ x: b.x, z: b.z, w, d, h: 0.56 });
    }
    instancedBoxes(matStone, items);
  }

  // ---- 小物 (M18 / G24 3 周目): 花壇・ごみ箱・自転車置き場・案内の 看板 ----
  // 位置の 決まり: 通路 (x=±16 と z=12 の 帯)・噴水広場 (r<8)・spawns・
  // pickups・waypoints・丘の坂 (x 18.1..24, z 14..22) と 重ならない。
  // 花の 株は 視覚のみ (影も レイも 出さない)。看板の 文字は 架空
  // (parktex.js の signTexture — 縦横の 線と 点と 弧の めすじ)。
  const BED_POS = [ [-6, -13], [7.5, 17], [-9, 2] ];       // 花壇 3 か所
  const BED_W = 3.2, BED_D = 1.8;
  const BIN_POS = [ [-12.5, 7.5], [12.5, 7.5], [-5, -15] ]; // ごみ箱 3 つ
  const RACK_POS = [ [-19.5, -14], [19.8, -2] ];            // 自転車置き場 2 か所
  const SIGN_POS = [ { x: -13, z: 9, rotY: 0 }, { x: 13, z: 15.2, rotY: Math.PI / 2 } ];
  {
    // 花壇 (石の 縁 + 土。縁は 石畳、土は 暗い 石畳の 変奏)
    const bedItems = [];
    for (const [x, z] of BED_POS){
      const rimC = shade(COBBLE, 1.0, 0.15);   // matStone が 石畳なので ほぼ 無彩色の 变奏
      const soilC = shade(COBBLE, 0.42, 0.5);  // 土 (暗い)
      bedItems.push({ x, y: 0, z: z - BED_D / 2 + 0.09, w: BED_W, h: 0.45, d: 0.18, color: rimC });
      bedItems.push({ x, y: 0, z: z + BED_D / 2 - 0.09, w: BED_W, h: 0.45, d: 0.18, color: rimC });
      bedItems.push({ x: x - BED_W / 2 + 0.09, y: 0, z, w: 0.18, h: 0.45, d: BED_D - 0.36, color: rimC });
      bedItems.push({ x: x + BED_W / 2 - 0.09, y: 0, z, w: 0.18, h: 0.45, d: BED_D - 0.36, color: rimC });
      bedItems.push({ x, y: 0, z, w: BED_W - 0.36, h: 0.3, d: BED_D - 0.36, color: soilC });
      addCollider(x, 0, z, BED_W, 0.45, BED_D);
      minimapRects.push({ x, z, w: BED_W, d: BED_D, h: 0.45 });
    }
    instancedBoxes(matStone, bedItems);
    // 花の 株 (茂み = 葉の 緑、花 = 街灯の 橙と 水の色。視覚のみ)
    const shrubGeo = new THREE.IcosahedronGeometry(1, 0);
    const plantItems = [];
    const flowerCols = [
      shade(LAMP, 1.0, 1.0), shade(WATER, 1.05, 0.9), shade(LAMP, 0.85, 1.05),
      shade(WATER, 0.9, 1.0), shade(LAMP, 1.1, 0.9),
    ];
    for (let b = 0; b < BED_POS.length; b++){
      const [x, z] = BED_POS[b];
      // 茂み 3 つ (土に 半分出る)
      const shrubOff = [ [-1.0, -0.2], [0.05, 0.25], [1.0, -0.1] ];
      for (let i = 0; i < 3; i++){
        const s = 0.3 + ((i * 5 + b * 3) % 4) * 0.04;
        plantItems.push({ x: x + shrubOff[i][0], cy: 0.3 + s * 0.7, z: z + shrubOff[i][1],
          w: s, h: s * 1.5, d: s, color: shade(LEAF, 0.9 + ((i + b) % 3) * 0.12, 0.95) });
      }
      // 花 5 つ (橙と 青の 很小さな 株)
      const flowerOff = [ [-1.2, 0.3], [-0.6, -0.35], [0, 0.4], [0.6, -0.3], [1.2, 0.25] ];
      for (let i = 0; i < 5; i++){
        const s = 0.11 + ((i * 7 + b) % 4) * 0.025;
        plantItems.push({ x: x + flowerOff[i][0], cy: 0.3 + s * 0.7, z: z + flowerOff[i][1],
          w: s, h: s * 1.6, d: s, color: flowerCols[(i + b) % flowerCols.length] });
      }
    }
    const plantIM = new THREE.InstancedMesh(shrubGeo, matLeaf, plantItems.length);
    for (let i = 0; i < plantItems.length; i++){
      const it = plantItems[i];
      _pv.set(it.x, it.cy, it.z); _sv.set(it.w, it.h, it.d);
      _rotE.set(0, (i * 1.1) % 3.14, 0); _rotQ.setFromEuler(_rotE);
      _m4.compose(_pv, _rotQ, _sv);
      plantIM.setMatrixAt(i, _m4);
      plantIM.setColorAt(i, it.color);
    }
    plantIM.instanceMatrix.needsUpdate = true;
    if (plantIM.instanceColor) plantIM.instanceColor.needsUpdate = true;
    plantIM.castShadow = plantIM.receiveShadow = false;
    plantIM.computeBoundingSphere();
    plantIM.raycast = () => {};
    root.add(plantIM);
    // ごみ箱 (丸い 鉄の 缶。街灯の 柱と 同じ 鉄の 色)
    const binGeo = new THREE.CylinderGeometry(0.26, 0.22, 0.72, 8);
    binGeo.translate(0, 0.36, 0);
    const binIM = new THREE.InstancedMesh(binGeo, matPole, BIN_POS.length);
    for (let i = 0; i < BIN_POS.length; i++){
      const [x, z] = BIN_POS[i];
      _pv.set(x, 0, z); _sv.set(1, 1, 1);
      _rotE.set(0, (i * 1.4) % 3.14, 0); _rotQ.setFromEuler(_rotE);
      _m4.compose(_pv, _rotQ, _sv);
      binIM.setMatrixAt(i, _m4);
      addCollider(x, 0, z, 0.5, 0.72, 0.5);
    }
    binIM.instanceMatrix.needsUpdate = true;
    binIM.castShadow = binIM.receiveShadow = true;
    binIM.computeBoundingSphere();
    root.add(binIM);
    rayTargets.push(binIM);
    // 自転車置き場 (逆U の 鉄柱 2 か所) + 案内看板の 柱 (同じ 鉄の 色で 1 つに)
    const rackItems = [];
    for (const [x, z] of RACK_POS){
      rackItems.push({ x, y: 0, z: z - 0.55, w: 0.09, h: 0.8, d: 0.09 });
      rackItems.push({ x, y: 0, z: z + 0.55, w: 0.09, h: 0.8, d: 0.09 });
      rackItems.push({ x, y: 0.8, z, w: 0.09, h: 0.09, d: 1.19 });
      addCollider(x, 0, z, 0.3, 0.89, 1.3);
    }
    for (const s of SIGN_POS){
      rackItems.push({ x: s.x, y: 0, z: s.z, w: 0.12, h: 1.9, d: 0.12 });
      addCollider(s.x, 0, s.z, 0.35, 1.9, 0.35);
    }
    instancedBoxes(matPole, rackItems);
    // 案内の 看板の 面 (架空の 文字。石畳の 地 + 暗い 字 + 街灯色の 帯)
    const signPair = signTexture(shade(COBBLE, 1.05, 0.5), shade(COBBLE, 0.32, 0.5),
      shade(LAMP, 0.9, 1.0));
    const signTex = new THREE.CanvasTexture(signPair.color);
    signTex.colorSpace = THREE.SRGBColorSpace;
    signTex.anisotropy = 4;
    const matSign = new THREE.MeshStandardMaterial({
      map: signTex, roughness: 0.85, metalness: 0.0, envMapIntensity: 0.3,
    });
    instancedBoxes(matSign, SIGN_POS.map(s => ({
      x: s.x, cy: 1.45, z: s.z, w: 1.5, h: 0.95, d: 0.1, rot: [0, s.rotY, 0],
    }))); // 柱の collider が 面も 含む (弾は 面で 止まる = rayTargets には 入る)
  }

  // ---- 回 30 (M08): 浅い 池 (入れる — 入ると 遅くなる) ----
  // 噴水の 水は 入れない (水盤が 実の collider = "入れない" 側の 半面)。
  // この 池は "入ると 遅くなる" 側の 半面: 歩入れて、足が 遅くなる
  // (slowZones → physics.js の slowFactorAt → player / bots の speed)。
  //   collider は 無い (入れる) / rayTargets にも 入れない (弾は 浅い 水を 抜ける)。
  //   見た目は 水面の 円盤 (24 三角形 = tris 予算の うち) + 放射の canvas
  //   (深さの むら・泥の 帯。parktex の pondTexture) + 別の normalMap を
  //   流す (噴水の offset と 干渉しない 別の texture)。
  //   葦の 葉は Points (三角形 / mesh を 数えない。局所な 値だけで
  //   Math.random を 消費しない — botnav / coveruse の ストリームを 動かさない)。
  // 位置の 決まり: 通路 (x=±16 / z=12 の 帯)・噴水広場 (r<8)・spawns・
  //   pickups・巡回経路・木・生け垣・街灯・小物・隠れ場所・丘の 坂と
  //   重ならない (tools/_n30-clear.mjs で 空きを 検査する)。
  const POND = { x: -26, z: 2, r: 3.2 };
  let pondNormalTex = null;
  {
    const pondPair = pondTexture(WATER, shade(COBBLE, 0.5, 0.75).getHex());
    const pondTex = new THREE.CanvasTexture(pondPair.color);
    pondTex.colorSpace = THREE.SRGBColorSpace;
    pondTex.anisotropy = 4;
    pondNormalTex = new THREE.CanvasTexture(waterNormalTexture(256).color);
    pondNormalTex.wrapS = pondNormalTex.wrapT = THREE.RepeatWrapping;
    pondNormalTex.colorSpace = THREE.NoColorSpace; // 法線は 色の 模様ではない
    pondNormalTex.repeat.set(1.5, 1.5);
    const matPond = new THREE.MeshStandardMaterial({
      map: pondTex, roughness: 0.12, metalness: 0.0,
      envMapIntensity: 1.3, transparent: true, opacity: 0.92,
      normalMap: pondNormalTex, normalScale: new THREE.Vector2(0.35, 0.35) });
    const pond = new THREE.Mesh(new THREE.CircleGeometry(POND.r, 24), matPond);
    pond.rotation.x = -Math.PI / 2;
    pond.position.set(POND.x, 0.05, POND.z); // 芝 (0) より 上。通路 (0.02) の 近く
    pond.receiveShadow = true;
    pond.name = 'park-pond';
    root.add(pond);
    // 葦の 葉 (縁の 2〜3 か所。葉の 暗い 緑の 粒。影も レイも 出さない)
    const reedPos = [];
    const reedClusters = [ { a: 0.6, r: POND.r * 0.92 }, { a: 2.7, r: POND.r * 0.95 }, { a: 4.6, r: POND.r * 0.9 } ];
    for (let k = 0; k < reedClusters.length; k++){
      const cl = reedClusters[k];
      for (let i = 0; i < 6; i++){
        const a = cl.a + (i - 2.5) * 0.09;
        const r = cl.r + ((i * 37 + k * 11) % 5) * 0.06;
        reedPos.push(POND.x + Math.cos(a) * r, 0.2 + ((i * 13 + k * 7) % 4) * 0.05, POND.z + Math.sin(a) * r);
      }
    }
    const reedGeo = new THREE.BufferGeometry();
    reedGeo.setAttribute('position', new THREE.Float32BufferAttribute(reedPos, 3));
    const reeds = new THREE.Points(reedGeo, new THREE.PointsMaterial({
      color: shade(LEAF, 0.8, 0.9), size: 0.16, sizeAttenuation: true }));
    reeds.name = 'park-pond-reeds';
    reeds.castShadow = false;
    root.add(reeds);
    // 小さな地図にも 出す (water: true = 青い 平面。hud.js が 障害物より 先に 描く)
    minimapRects.push({ x: POND.x, z: POND.z, w: POND.r * 2, d: POND.r * 2, h: 0.05, water: true });
  }

  // ---- 街灯 (点き始めた。光る頭 + PointLight) ----
  //   回 28: 4 本 → 6 本 (項目の "街灯 6 本以上")。足す 2 本は 広場の
  //   南と 北の 芝 (通路の 外。botWaypoints の 線も 通らない 場所)。
  //   PointLight も 2 本 足して 計 6 本 = 明かりの 予算 (8) の うち。
  const lampDefs = [
    { x: -9, z: -9 }, { x: 9, z: -9 }, { x: -9, z: 9 }, { x: 9, z: 9 },
    { x: 0, z: -16 }, { x: 0, z: 20 },
  ];
  const lampLights = [];
  const lampHeadItems = [];
  {
    // 柱 (円柱。インスタンス)
    const poleGeo = new THREE.CylinderGeometry(0.09, 0.11, 3.6, 6);
    poleGeo.translate(0, 1.8, 0);
    const poles = new THREE.InstancedMesh(poleGeo, matPole, lampDefs.length);
    for (let i = 0; i < lampDefs.length; i++){
      const l = lampDefs[i];
      _pv.set(l.x, 0, l.z);
      _sv.set(1, 1, 1);
      _m4.compose(_pv, _identQ, _sv);
      poles.setMatrixAt(i, _m4);
      addCollider(l.x, 0, l.z, 0.3, 3.6, 0.3);
      minimapRects.push({ x: l.x, z: l.z, w: 0.3, d: 0.3, h: 3.6 });
    }
    poles.instanceMatrix.needsUpdate = true;
    poles.castShadow = true;
    poles.computeBoundingSphere();
    root.add(poles);
    // 光る頭 (instancedBoxes の glow 用)
    for (const l of lampDefs){
      lampHeadItems.push({ x: l.x, y: 3.55, z: l.z, w: 0.55, h: 0.22, d: 0.55 });
    }
    // 光は 街灯 1 本 1 つ (回 28 で 6 本。lights の 予算 8 の うち)
    for (const l of lampDefs){
      const pl = new THREE.PointLight(LAMP, 22, 18, 2);
      pl.position.set(l.x, 3.5, l.z);
      root.add(pl);
      lampLights.push(pl);
    }
  }
  // 回 75 (M17): 光る 頭は 影を 落とさない。柱の 影に 隠れる 大きさで、
  //   影パスの 描画が 1 回 分 減る (見た目は 変えない)
  const glowLampIM = instancedBoxes(matGlowLamp, lampHeadItems, { raycast: false, castShadow: false });

  // ---- 回 28: 接地の影 (contact shadow) ----
  // 港 (harbor-contact) / 遺跡 (ruins-contact) と 同じ 流儀: 放射状グラデの
  //   暗い 染みの 平面を 1 つの InstancedMesh に。影は 落とさず レイも 出さない
  //   (casterTris の 予算と rayTargets を 動かさない)。receiveShadow=true は
  //   sky-check の "遠景" 判定と 区別するため。
  {
    const contactItems = [];
    for (const t of treeDefs) contactItems.push({ x: t.x, z: t.z, w: t.r * 2 + 1.2, d: t.r * 2 + 1.2 });
    for (const l of lampDefs) contactItems.push({ x: l.x, z: l.z, w: 1.7, d: 1.7 });
    for (const b of benchDefs){
      const along = b.rot === 1;
      contactItems.push({ x: b.x, z: b.z, w: along ? 1.3 : 2.7, d: along ? 2.7 : 1.3 });
    }
    for (const [x, z] of BED_POS) contactItems.push({ x, z, w: BED_W + 0.7, d: BED_D + 0.7 });
    for (const [x, z] of BIN_POS) contactItems.push({ x, z, w: 1.0, d: 1.0 });
    for (const [x, z] of RACK_POS) contactItems.push({ x, z, w: 0.9, d: 1.7 });
    for (const s of SIGN_POS) contactItems.push({ x: s.x, z: s.z, w: 0.9, d: 0.9 });
    const csTex = new THREE.CanvasTexture(contactShadowTexture());
    csTex.colorSpace = THREE.SRGBColorSpace;
    const csMat = new THREE.MeshBasicMaterial({ name: 'park-contact', map: csTex, transparent: true, depthWrite: false });
    const csGeo = new THREE.PlaneGeometry(1, 1);
    csGeo.rotateX(-Math.PI / 2); // 地面に 寝かせる (法線 +y)
    const csIM = new THREE.InstancedMesh(csGeo, csMat, contactItems.length);
    contactItems.forEach((it, i) => {
      _pv.set(it.x, 0.03, it.z); // 芝 (y=0)・通路 (0.02)・広場 (0.015) より 上
      _sv.set(it.w, 1, it.d);
      _m4.compose(_pv, _identQ, _sv);
      csIM.setMatrixAt(i, _m4);
    });
    csIM.instanceMatrix.needsUpdate = true;
    csIM.name = 'park-contact';
    csIM.castShadow = false;
    csIM.receiveShadow = true;
    csIM.renderOrder = 2; // 透明面 (地面より 後)
    csIM.computeBoundingSphere();
    root.add(csIM);
  }

  // ---- 小さな 丘 (北東) + 丘の上の 東屋 ----
  // 丘: 台地 (9m × 12m、高さ 1.6m) + 西面の 坂 (18.5 → 24 で 0 → 1.6m)。
  //   坂は 歩ける (勾配 ~16%)。台地の 上は 芝。
  {
    const plateau = new THREE.Mesh(new THREE.BoxGeometry(9, 1.6, 12), matGrass);
    plateau.position.set(28.5, 0.8, 16);
    plateau.castShadow = true;
    plateau.receiveShadow = true;
    root.add(plateau);
    rayTargets.push(plateau);
    addCollider(28.5, 0, 16, 9, 1.6, 12);
    minimapRects.push({ x: 28.5, z: 16, w: 9, d: 12, h: 1.6 });
    // 坂 (西面。ruins.js の wedge と 同じ 形)
    slopes.push({ x0: 18.5, x1: 24, z0: 14, z1: 22, axis: 'x', y0: 0, y1: 1.6 });
    {
      const xa = 24, ha = 1.6;        // 高い端 (台地の 西面に flush)
      const xb = 18.1, hb = -0.12;    // 低い端の 延長 (地面より 下)
      const z0 = 14, z1 = 22;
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
      geo.computeBoundingSphere();
      const ramp = new THREE.Mesh(geo, matGrass);
      ramp.name = 'park-hill-ramp';
      ramp.castShadow = true;
      ramp.receiveShadow = true;
      root.add(ramp);
      rayTargets.push(ramp);
    }
    // 東屋 (4 本の 石の 柱 + 四角の 屋根。台地の 真ん中)
    const gazeboX = 28.5, gazeboZ = 16;
    const postItems = [];
    for (const [dx, dz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]){
      postItems.push({ x: gazeboX + dx, y: 1.6, z: gazeboZ + dz, w: 0.35, h: 2.6, d: 0.35 });
      addCollider(gazeboX + dx, 1.6, gazeboZ + dz, 0.5, 2.6, 0.5);
    }
    // 回 16 (N10 / G26): 東屋の 低い壁 2 枚 (南と 東。西と 北は 開ける)。
    //   高さ 1.0 (台地の 上 1.6 から 2.6) — 弾と 视线を 止める 遮蔽物で、
    //   壁の 陰に しゃがんで 隠られる "隠れる場所" になる。
    //   bot4 の 巡回 (17,18)→(28.5,19.5) は 北側の 所を 通る ので 経路は 塞がない。
    //   柱と 同じ matStone の インスタンスに 入る (mesh は 増えない)。
    postItems.push({ x: gazeboX, y: 1.6, z: gazeboZ + 1.5, w: 2.5, h: 1.0, d: 0.25 });
    addCollider(gazeboX, 1.6, gazeboZ + 1.5, 2.5, 1.0, 0.25);
    postItems.push({ x: gazeboX + 1.5, y: 1.6, z: gazeboZ, w: 0.25, h: 1.0, d: 2.5 });
    addCollider(gazeboX + 1.5, 1.6, gazeboZ, 0.25, 1.0, 2.5);
    instancedBoxes(matStone, postItems);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 1.5, 4), matStone);
    roof.position.set(gazeboX, 4.2 + 0.75, gazeboZ);
    roof.rotation.y = Math.PI / 4;
    roof.castShadow = true;
    roof.receiveShadow = true;
    root.add(roof);
    rayTargets.push(roof);
    minimapRects.push({ x: gazeboX, z: gazeboZ, w: 4, d: 4, h: 4.2 });
  }

  // ---- 回 96 (N07 / G26): 階段と 段差 — 3 か所 ----
  // RULES G26 の 段差の 決まり: 1段 0.15〜0.3 m / 奥行き 0.3 m 以上 /
  //   幅 1.5 m 以上。0.5 m 以下の 段は 歩くだけで上がれる (physics.js の
  //   STEP_HEIGHT)。上りは moveEntity の 步き上が する (ボットも 同じ 物理)。
  //   値の 妥当性は tools/maps-check.mjs が stairSpecs から 検査する。
  const stairItems = [];

  // (a) 小高い丘の 石段 (台地の 南面)。8段 × 0.2 m = 1.6 m (台地の 上面に
  //     ちょうど 届く) × 奥行き 0.5 m × 幅 2.4 m。上りは +z 方面
  //     (南から 北へ 台地の 南面 z=10 へ)。西面の 坂 (x 18.5..24) とは別の
  //     上り口 — stairSpot('park') は この 階段を 返す。
  const HILL_STAIR = { x: 28.5, faceZ: 10, steps: 8, stepH: 0.2, stepD: 0.5, stepW: 2.4 };
  for (let j = 0; j < HILL_STAIR.steps; j++){
    const h = (HILL_STAIR.steps - j) * HILL_STAIR.stepH; // j=0 が 一番高い段 (台地に 面する)
    const zc = HILL_STAIR.faceZ - HILL_STAIR.stepD / 2 - j * HILL_STAIR.stepD;
    stairItems.push({ x: HILL_STAIR.x, y: 0, z: zc, w: HILL_STAIR.stepW, h, d: HILL_STAIR.stepD });
    addCollider(HILL_STAIR.x, 0, zc, HILL_STAIR.stepW, h, HILL_STAIR.stepD);
  }

  // (b) 東屋への 段: 台地の 上 (y=1.6) に 石の 基壇 (0.3 m、上面 1.9) を
  //     敷き、その 西面に 一段 (0.15 m、上面 1.75) を 置く。
  //     地面→段 0.15 / 段→基壇 0.15 / 丘→基壇 0.3 — すべて 歩ける 段差。
  //     柱は 基壇に 0.3 m 差し込む (石の 柱が 基壇の 上から 立つ 読み)。
  stairItems.push({ x: 28.5, y: 1.6, z: 16, w: 4.6, h: 0.3, d: 4.6 });
  addCollider(28.5, 1.6, 16, 4.6, 0.3, 4.6);
  stairItems.push({ x: 25.975, y: 1.6, z: 16, w: 0.45, h: 0.15, d: 1.8 });
  addCollider(25.975, 1.6, 16, 0.45, 0.15, 1.8);

  // (c) 噴水の 縁の 段: 水盤の 南面 (collider の 面 z=5) の 外に 2 段
  //     (上面 0.25 / 0.5)。段→縁 (0.8) の 差は 0.3 — 歩ける。
  //     上の段の 裏側 (z=4.8) は 縁の れす座 (外側 半径 5.0) に わずかに
  //     差し込む (x=±1.3 で 縁は z≈4.83) — 隙間が 見えないように。
  //     上ると 水盤の 上面 (縁) に 立てる ( collider は 元から 10×10 の 箱)。
  stairItems.push({ x: 0, y: 0, z: 5.8,  w: 2.6, h: 0.25, d: 0.6 });
  addCollider(0, 0, 5.8,  2.6, 0.25, 0.6);
  stairItems.push({ x: 0, y: 0, z: 5.15, w: 2.6, h: 0.5,  d: 0.7 });
  addCollider(0, 0, 5.15, 2.6, 0.5,  0.7);

  instancedBoxes(matStone, stairItems);

  // ---- 遠くの 街 (G24 2 周目: 2 重。視覚のみ。影も レイも 出さない) ----
  // 手前の 輪 (半径 ~60-70): 窓の 模様付き。建物の 明暗を instanceColor で
  //   ばらつかせる (夕闇の 中で 影の 濃さが 違う 街の 読み)。
  // 遠い 輪 (半径 ~85-100): 暗い 影だけ (fog に 半分 溶けて 奥の 街の 輪郭)。
  {
    const cityDefs = [
      { x: -60, z: -45, w: 16, h: 26, d: 14 },
      { x: -30, z: -62, w: 14, h: 20, d: 16 },
      { x: 5,   z: -66, w: 18, h: 30, d: 14 },
      { x: 40,  z: -58, w: 14, h: 22, d: 16 },
      { x: 62,  z: -30, w: 16, h: 28, d: 14 },
      { x: 66,  z: 5,   w: 14, h: 20, d: 18 },
      { x: 60,  z: 40,  w: 18, h: 26, d: 14 },
      { x: 30,  z: 62,  w: 14, h: 22, d: 16 },
      { x: -5,  z: 66,  w: 16, h: 30, d: 14 },
      { x: -40, z: 58,  w: 14, h: 20, d: 16 },
      { x: -64, z: 30,  w: 16, h: 26, d: 14 },
      { x: -66, z: -5,  w: 14, h: 22, d: 18 },
    ];
    const items = cityDefs.map((c, i) => ({
      x: c.x, y: 0, z: c.z, w: c.w, h: c.h, d: c.d,
      // 明暗の ばらつき (影の 濃さ。0.8..1.15 の 明度)
      color: shade(WATER, 0.72 + ((i * 37) % 10) / 22, 0.9),
    }));
    instancedBoxes(matCityNear, items, { castShadow: false, receiveShadow: false, raycast: false });

    // 遠い 輪: 背の 高い 影 10 個 (窓は 無い — 遠すぎて 読めない。霧で 溶ける)
    const farDefs = [];
    for (let i = 0; i < 10; i++){
      const a = (i / 10) * Math.PI * 2 + 0.31 + ((i * 17) % 7) * 0.04;
      const r = 86 + ((i * 29) % 15);
      farDefs.push({
        x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r,
        w: 16 + ((i * 13) % 12), h: 30 + ((i * 23) % 17), d: 14 + ((i * 7) % 9),
        color: shade(WATER, 0.5 + ((i * 11) % 8) / 40, 0.85),
      });
    }
    instancedBoxes(matCity, farDefs, { castShadow: false, receiveShadow: false, raycast: false });
  }

  // ---- 明かり (低い夕日 + 半球光 + 霧) ----
  const hemi = new THREE.HemisphereLight(shade(WATER, 0.85, 0.55), shade(GRASS, 0.65, 0.75), 0.85);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(shade(LAMP, 1.35, 0.42), 2.9);
  sun.position.copy(SUN_POS);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -45; sun.shadow.camera.right = 45;
  sun.shadow.camera.top = 45; sun.shadow.camera.bottom = -45;
  sun.shadow.camera.near = 1; sun.shadow.camera.far = 140;
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0002;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = 4; // 低い日なので 港と同じく 柔らかい影
  root.add(sun);
  root.add(sun.target);
  sun.target.position.set(0, 0, 0);

  // 霧 (G24 2 周目: 夕暮れの 公園は "深い 青" の 霧。港の 青灰より 一段 暗く、
  //   遠い 輪の 街の 影が 濃く 溶ける。濃さも 港より やや 手前に)
  const fog = new THREE.Fog(shade(WATER, 0.5, 0.5).getHex(), 36, 138);
  scene.fog = fog;

  // ---- 毎フレームの 動き (M07: 噴水の 水) ----
  // main.js が 毎フレーム 呼ぶ (タイトル / マップを選ぶ 画面でも 動く)。
  let t = 0;
  function update(dt){
    t += dt;
    // 1) 水柱: 高さの 包絡が ゆっくり 脈打つ (周期 ~5.5s) + 細かい 揺らぎ。
    //    "上がって 落ちる" の 読み = 包絡が 低い時ほど 水が 細く 低く、
    //    高い時ほど 太く 高く (しぶきと 落ちる 水の 量も ここに 連動する)。
    //    回 29: 包絡を 深く した (min 0.75 / max ~2.95 — 前后の 差が 読める)。
    //    半径も 脈打たせる (水が 吐き出される 読み)。
    const env = 0.5 + 0.5 * Math.sin(t * 1.15);
    const jetH = 0.75 + 2.2 * Math.pow(env, 1.7) + 0.12 * Math.sin(t * 6.3);
    jet.scale.y = jetH;
    const jetR = 0.85 + 0.3 * env + 0.06 * Math.sin(t * 5.1);
    jet.scale.x = jet.scale.z = jetR;
    jet.rotation.x = 0.045 * Math.sin(t * 0.7);
    jet.rotation.z = 0.045 * Math.cos(t * 0.9);
    // 2) 水面: 頂点を 時間で 動かす (中心から 広がる 波 + 角度の 波 + 細かい 波)。
    //    法線は 毎フレーム 計算し直す → 映り込みの 夕日の テカリが 揺れる。
    //    回 29: normalMap の offset も 流す (細かい 波の 映り込みが 動く)。
    waterNormalTex.offset.set(t * 0.021, t * 0.013);
    const pos = waterGeo.attributes.position;
    for (let i = 0; i < waterBase.length; i++){
      const { r, a } = waterBase[i];
      const rn = r / FOUNT_IR;
      const y =
        0.045 * Math.sin(r * 2.6 - t * 2.2) * (0.35 + 0.65 * rn) +
        0.028 * Math.sin(a * 3 + t * 1.6 + r * 1.5) * rn +
        0.018 * Math.sin(r * 5.2 + a * 2 - t * 3.4) * rn;
      pos.setY(i, y);
    }
    pos.needsUpdate = true;
    waterGeo.computeVertexNormals();
    // 3) 水しぶき: 水柱の 強さに 応じて 粒を 出し、重力で 落として 消す。
    //    上限 SPLASH_N 個 (cursor が 一周したら 古い粒を 上書き)。
    splashAcc += dt * (26 + 44 * env);
    while (splashAcc >= 1){
      splashAcc -= 1;
      spawnSplash(env);
    }
    for (let i = 0; i < SPLASH_N; i++){
      if (splashLife[i] <= 0) continue;
      splashLife[i] -= dt;
      if (splashLife[i] <= 0){
        splashCol[i*3] = splashCol[i*3+1] = splashCol[i*3+2] = 0; // 透明に
        splashPos[i*3+1] = -10; // 見えない 所に 退ける
        continue;
      }
      splashVel[i*3+1] -= 9.8 * dt; // 重力
      splashPos[i*3]   += splashVel[i*3] * dt;
      splashPos[i*3+1] += splashVel[i*3+1] * dt;
      splashPos[i*3+2] += splashVel[i*3+2] * dt;
      // 水面より 下へ 沈んだら 消える
      if (splashPos[i*3+1] < WATER_Y - 0.05 && splashVel[i*3+1] < 0){
        splashLife[i] = 0;
        splashCol[i*3] = splashCol[i*3+1] = splashCol[i*3+2] = 0;
        splashPos[i*3+1] = -10;
        continue;
      }
      const f = splashLife[i] / splashMax[i]; // 寿命の 割に 暗く
      splashCol[i*3]   = splashBase.r * f;
      splashCol[i*3+1] = splashBase.g * f;
      splashCol[i*3+2] = splashBase.b * f;
    }
    splashPoints.geometry.attributes.position.needsUpdate = true;
    splashPoints.geometry.attributes.color.needsUpdate = true;
    // 3b) 落ちる 水 (回 29): 水柱の 頂上と 盃の 縁から 粒を 出し、
    //     重力で 弧を 書いて 水盤へ 落とす。上限 FALL_N 個。
    const jetTopY = 1.3 + jetH * 0.98;
    fallAccTop += dt * (18 + 46 * env);
    fallAccRim += dt * (12 + 10 * env);
    while (fallAccTop >= 1){ fallAccTop -= 1; spawnFallTop(env, jetTopY); }
    while (fallAccRim >= 1){ fallAccRim -= 1; spawnFallRim(); }
    for (let i = 0; i < FALL_N; i++){
      if (fallLife[i] <= 0) continue;
      fallLife[i] -= dt;
      if (fallLife[i] <= 0){
        fallCol[i*3] = fallCol[i*3+1] = fallCol[i*3+2] = 0;
        fallPos[i*3+1] = -10;
        continue;
      }
      fallVel[i*3+1] -= 9.8 * dt; // 重力
      fallPos[i*3]   += fallVel[i*3] * dt;
      fallPos[i*3+1] += fallVel[i*3+1] * dt;
      fallPos[i*3+2] += fallVel[i*3+2] * dt;
      // 水面より 下へ 沈んだら 消える (しぶきの リングの 所に 着水する)
      if (fallPos[i*3+1] < WATER_Y + 0.02 && fallVel[i*3+1] < 0){
        fallLife[i] = 0;
        fallCol[i*3] = fallCol[i*3+1] = fallCol[i*3+2] = 0;
        fallPos[i*3+1] = -10;
        continue;
      }
      const f = fallLife[i] / fallMax[i];
      fallCol[i*3]   = splashBase.r * f;
      fallCol[i*3+1] = splashBase.g * f;
      fallCol[i*3+2] = splashBase.b * f;
    }
    fallPoints.geometry.attributes.position.needsUpdate = true;
    fallPoints.geometry.attributes.color.needsUpdate = true;
    // 4) 街灯の またたき (点き始めた の 読み。ゆっくり + ごく仅かな 揺らぎ)
    for (let i = 0; i < lampLights.length; i++){
      lampLights[i].intensity = 22 * (0.94 + 0.06 * Math.sin(t * 2.1 + i * 1.7) * Math.sin(t * 5.3 + i));
    }
    // 5) 池の 水面の 流れ (回 30: 噴水と 別の texture なので offset が 互いに 干渉しない。
    //    ゆっくり 流して "浅い 水が 揺れる" 読み。噴水より のんびり 让める)
    if (pondNormalTex){
      pondNormalTex.offset.x = t * 0.011;
      pondNormalTex.offset.y = t * 0.016;
    }
  }

  // ---- dispose (harbor.js / ruins.js と 同じ 形 — 回 24: 実装は disposekit.js に 1 つ) ----
  // 前の版は texture slot を 3つ しか 処理しなかった (map / roughnessMap /
  //   emissiveMap)。bumpMap などを 足した日 に 漏れる — 共有実装で なくす。
  let disposed = false;
  function dispose(){
    if (disposed) return;
    disposed = true;
    root.removeFromParent();
    disposeTree(root);
    scene.fog = null;
  }

  return {
    id: 'park',
    half: MAP_HALF,
    colliders,
    // 回 18 (N12): 遮蔽物の一覧 (ボットが 隠れる時に 読む マップの データ)。
    cover: coverFromColliders(colliders),
    rayTargets,
    minimapRects,
    slopes,
    // 回 16 (N10 / G26): 三方を囲まれた 隠れ場所 (港 / 遺跡 と 同じ 形)。
    //   tools/cover-check.mjs の checkHideouts が 検査する。
    hideouts: hideoutDefs.map(u => ({ x: u.x, z: u.z, open: u.open })),
    // 回 93 (N04 / G26): 階段の 寸法の 台帳。
    //   回 96 (N07): 丘の 石段 + 東屋への 段 + 噴水の 縁の 段 の 3 つ。
    //   値の 妥当性 (1段 0.15〜0.3 / 奥行き 0.3 以上 / 幅 1.5 以上) は
    //   tools/maps-check.mjs が 検査する。
    stairSpecs: [
      { stepH: 0.2,  stepD: 0.5,  stepW: 2.4 }, // 丘の 石段 (台地の 南面)
      { stepH: 0.15, stepD: 0.45, stepW: 1.8 }, // 東屋への 段 (基壇の 西面)
      { stepH: 0.25, stepD: 0.6,  stepW: 2.6 }, // 噴水の 縁の 段 (南面)
    ],
    // mapInfo().stairs = slopes.length + stairCount (坂 1 + 階段 3 = 4)。
    stairCount: 3,
    // 回 24 (M02 一段上): propCount が 抜けていて mapInfo().props が 0 だった。
    //   G26 の 小物 を 数える: 花壇 3 + ごみ箱 3 + 自転車置き場 2 + 案内板 2 = 10。
    //   (形の 約束: stairCount / propCount は どのマップも 持つ —
    //    maps/index.js の mapShapeProblems が 検査する)
    propCount: BED_POS.length + BIN_POS.length + RACK_POS.length + SIGN_POS.length,
    // G26: stairSpot(mapId) が 返す 値 — 丘の 石段の 下から 2 m 手前 +
    //   上りの向き。値は HILL_STAIR の 定義から 導く (別計算しない)。
    //   yaw 0 = -z (playerSpawn と 同じ 約束)。+z 方面へ 上がる → π
    //   (main.js の stairSpotOf と 同じ 規約)。
    stairSpot: {
      x: HILL_STAIR.x,
      z: HILL_STAIR.faceZ - HILL_STAIR.steps * HILL_STAIR.stepD - 2,
      yaw: Math.PI,
    },
    glowMeshes: [glowLampIM],
    playerSpawn: { x: 0, z: 30, yaw: 0 }, // yaw 0 = -z (噴水の 方面)
    botSpawns: [
      { x: -28, z: -28 }, { x: 28, z: -28 }, { x: -28, z: 28 }, { x: 28, z: 28 },
    ],
    botWaypoints: [
      // 回 88 (G24 2 周目): bot 4 (南東) は 丘の 台地 (上面 y=1.6) まで 巡回する。
      //   上り口は 西面の 坂 (x 18.5..24, z 14..22) と 南面の 石段 (z 6..10)。
      //   回 96 (N07): 高い所の 点を (26.5,19.5) → (28.5,19.5) に 移した。
      //   東屋の 柱 (27/30, 14.5/17.5) と 基壇 (26.2..30.8, 13.7..18.3) を
      //   通らない 直線が 坂の via (17,18) と 石段の via (28.5,4.5) の 両方から
      //   引ける 場所 (旧 (26.5,19.5) は 石段経由の 直線が 柱に 詰まる)。
      //   台地の 北側 (基壇の 北面 z=18.3 より 北) の 空き所に 立つ。
      [ [-27,-27], [-12,-22], [-16,-8], [-26,-12] ],
      [ [27,-27], [16,-20], [20,-8], [27,-12] ],
      [ [-27,27], [-16,20], [-10,16], [-20,10] ],
      [ [28,28], [17,18], [28.5,19.5,1.6], [17,18] ],
    ],
    // 高い所への上り口 (回 88): 丘の 西面の坂の 上り口。
    //   回 96 (N07): 丘の 石段の 上り口 (z=10 の 面から 南へ) を via に 足す。
    //   ボットは 近い via を 選ぶ (bots.js の climb 分支) — 南から 来る時は
    //   石段を 使う。坂と 石段は どちらでも 台地 (上面 y=1.6) に 上がる。
    //   via → top の 直線は 東屋の 柱と 基壇を 通らない (top は (28.5,19.5))。
    botClimbs: [
      { top: [28.5, 19.5, 1.6], via: [[17, 18], [28.5, 4.5]] },
    ],
    // 体力の箱: 南西の 芝 + 北東の 芝 (colliderにも坂にも 入らない)
    pickups: [
      { x: -24, z: 24 },
      { x: 24, z: -24 },
    ],
    sky: skyMesh,
    hemi,
    sun,
    fog,
    lamps: lampLights,
    // M07 の 項目の 数 (tools/maps-check.mjs が "要件を 満たす" を 検査する)。
    contentInfo: {
      trees: treeDefs.length,
      hedges: hedgeDefs.length + 4, // 中 + 外周 4 面
      benches: benchDefs.length,
      // M18 / G24 3 周目: 小物 (tools/maps-check.mjs が 数る)
      flowerBeds: BED_POS.length,
      flowerPlants: 24, // 3 か所 × (茂み 3 + 花 5)
      bins: BIN_POS.length,
      bikeRacks: RACK_POS.length,
      signs: SIGN_POS.length,
      // 回 16 (N10 / G26): 生け垣の 隠れ場所 2 か所 + 東屋の 低い壁 2 枚
      hideouts: hideoutDefs.length,
      gazeboWalls: 2,
      lamps: lampLights.length,
      paths: 3,
      fountain: true,
      hill: true,
      gazebo: true,
      splashMax: SPLASH_N,
      // 回 29: 落ちる 水の 粒の 上限 (水柱の 頂上 + 盃の 縁)
      fallMax: FALL_N,
      // 回 30 (M08): 浅い 池 (入れる = 入ると 遅くなる) と 地図の 道
      pond: true,
      pondSlowFactor: 0.55,
      pathsOnMinimap: true,
      // G24 2 周目: 遠景の 街 (手前 = 窓の 模様 / 遠い = 影だけ)
      cityNear: 12,
      cityFar: 10,
    },
    // 回 30 (M08): "遅い所" — 浅い 池は 入れるが、入ると 遅くなる。
    //   physics.js の slowFactorAt が 読む (円 = 池の 縁より ごく 内側)。
    //   噴水の 水は 元から 入れない (水盤の collider) — 二種類の 水の 読み。
    slowZones: [
      { x: POND.x, z: POND.z, r: POND.r - 0.35, factor: 0.55 },
    ],
    // 噴水の 水は 毎フレーム 動く (main.js が 呼ぶ。harbor / ruins は 無い)
    update,
    dispose,
  };
}