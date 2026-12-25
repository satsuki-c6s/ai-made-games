// 3 つのコースと障害物 (回る棒・動く床・落ちる床・押し出す壁)。
// コースは -z 方向に延びる。床は AABB、当たりは自分で計算する。
//
// 床のきまり (main.js の物理とあわせる):
//   - 歩ける継ぎ目: 隙間 0.5 m 以下 (または重なり)
//   - とびこえる隙間: 2.0 m 以上 (ジャンプ距離 約 4.5 m)
//   - 階段は 0.3 m 刻みの連続箱 (step-up 物理でぼりる)
import * as THREE from 'three';
import { PAL, shade } from './palette.js';
import {
  makeFloorTexture, makeFloorRoughTexture, makeWearRoughTexture, makeHazardTexture, makeWallTexture,
  makeTileTexture, makeMovingTexture, makeBannerTexture, makeSignTexture, makeSignForkTexture,
  makeFlagTexture, makeWoodTexture, makeWoodRoughTexture, makePanelTexture, makePlateRoughTexture,
  makeCheerAtlasTexture, makeNameSignTexture,
  makeFloorBumpTexture, makeWoodBumpTexture, makePanelBumpTexture, makeHazardBumpTexture, makeWallBumpTexture,
} from './textures.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

const ROAD_H = 0.7;          // 道の厚み
const WALL_H = 1.8;          // 押し出す壁の高さ
const WALL_T = 0.5;          // 壁の厚み
const WALL_BAND_SEG = 3;     // I20 2周目: 警告バンドを 壁ごとに 分ける 数 (sweep 用)
const BAR_Y = 0.55;          // 回る棒の高さ (床の上)

// I66 3周目 (回 200): 泉柱 (popPillar) — 道から 周期で 突き出す 石の柱。
//   柱が 出ている間 は 道を 塞ぎ (obstacles.js の hitPopPillars が 押し出す)、
//   下がっている間 は 通れる。高さ 1.15 m — ジャンプ (最大 1.84 m) で
//   越えられるので 「待つ / 跳び越える / 横を通る」の 3通り がある。
//   サイクルの 区切り (u ∈ [0,1)): 0..0.40 安全 / 0.40..0.52 警告 /
//   0.52..0.60 上昇 / 0.60..0.84 出ている / 0.84..0.92 下降 / 0.92..1 安全。
const PILLAR_H = 1.15;        // 柱が 出ている時 の 道より上 の 高さ
const PILLAR_R = 0.42;        // 柱の 半径
const PILLAR_GEO_H = 1.6;     // geometry の 高さ (原点は 底 — scale.y で 地面から 伸びる)
const PILLAR_WARN_U = 0.40;   // 警告の 始まり (道の 輪が さんごいろに 明滅)
export const PILLAR_RISE_U = 0.52;   // 上昇の 始まり (bots.js の tRise も この値を 読む)
const PILLAR_UP_U = 0.60;     // 最大まで 出た
const PILLAR_TOP_U = 0.84;    // 下降の 始まり
const PILLAR_DOWN_U = 0.92;   // 完全に 下がった

// 柱の 高さ比 (0..1) — 純関数 (u は 何でもよい: 1 で 1周する)。
//   上昇/下降は smoothstep (バウンドなしで やわらかく)。
export function pillarLift(u) {
  const m = ((u % 1) + 1) % 1;
  if (m < PILLAR_RISE_U) return 0;
  if (m < PILLAR_UP_U) { const k = (m - PILLAR_RISE_U) / (PILLAR_UP_U - PILLAR_RISE_U); return k * k * (3 - 2 * k); }
  if (m < PILLAR_TOP_U) return 1;
  if (m < PILLAR_DOWN_U) { const k = 1 - (m - PILLAR_TOP_U) / (PILLAR_DOWN_U - PILLAR_TOP_U); return k * k * (3 - 2 * k); }
  return 0;
}

// ---------------------------------------------------------------- helpers

function boxGeo(w, h, d, uvx = 1, uvy = 1) {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * uvx, uv.getY(i) * uvy);
  }
  return g;
}

// 回 169 (I65 2周目): 決定的なじッタ (0..1) — Math.random を 消費しない。
//   build 時の RNG 列が 動くと test-bottiers / test-race-e2e の seed が
//   ずれる (回 145 の 教訓) ので、装飾の バラつきは こっち から。
function hash01(k) {
  const s = Math.sin(k * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// 回 169 (I65 2周目): ちいさな 三角旗 (垂れ幕の 飾り) — 上辺が y=0・
//   -tipが 下を 向く。indexed な BufferGeometry (Plane と 同じ
//   position/normal/uv) なので コース旗と merge できる。
function pennantGeo(w, h) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-w / 2, 0, 0, w / 2, 0, 0, 0, -h, 0], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
  g.setIndex([0, 1, 2]);
  return g;
}

// InstancedMesh 用の単位 geometry (大きさは instance の scale で变える)
function uvScale(g, x, y) {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * x, uv.getY(i) * y);
  return g;
}
function unitBarGeo() { return uvScale(new THREE.BoxGeometry(1, 0.32, 0.32), 2, 1); }
function unitWallGeo() { return new THREE.BoxGeometry(WALL_T, WALL_H, 1.6); }
// I20 3周目: housing の 口の 警告枠 (mouthGlow) — 3 辺の枠 (上 + 両脇)。
//   口は 2.2 (z) × 2.4 (y) (housing の 手前面・中心 y = roadY + 0.9)。
//   枠は 口の 手前 (道側) x = side*(halfW+0.36) に 置き、壁の y/z 足場と
//   重ならない (両脇 |z|≥1.10 vs 壁 |z|≤0.80・上辺 y≥roadY+2.16 vs 壁頭 roadY+1.8)。
//   壁は e=0 で 口の 中 (housing の 中) に 隠れて いて、出るときは 枠の 内を
//   通って 出る — 「どこの 口から 出るか」が 光の 枠で 読める。
function unitMouthGeo() {
  const parts = [];
  const top = new THREE.BoxGeometry(0.1, 0.14, 2.5);
  top.translate(0, 1.3, 0);
  parts.push(top);
  for (const s of [-1, 1]) {
    const bar = new THREE.BoxGeometry(0.1, 2.6, 0.14);
    bar.translate(0, 0, s * 1.17);
    parts.push(bar);
  }
  const g = BufferGeometryUtils.mergeGeometries(parts);
  for (const p of parts) p.dispose();
  return g;   // null の 可能性 → finish 側で ガード
}
function unitMoverGeo() { return uvScale(new THREE.BoxGeometry(1, ROAD_H, 1), 1, 0.9); }
function unitTileGeo() { return new THREE.BoxGeometry(1, 0.4, 1); }
// I66 (回 140): 振り石 (swingStone) — 吊る石+吊り棒 を 1 つの geometry に
//   merge する (draw call を 1 に 抑える — test-drawcalls の 予算)。
//   石 (半径 r の 球) + 棒 (石の中心から 軸へ 向く 細い円柱・高さ len)。
//   instance の rotation.z = angle で 棒の local +y が (−sin a, cos a) へ
//   向き、軸→石の 直線と 一致する (円柱は 対称なので 向きは 一致すれば
//   良い)。球は 回転対称なので 回っても 見た目は 変わらない。
//   len/r は コース内の 全石で 同じ値 (test-course が 監査する —
//   geometry は 最初の石の値から 作るため)。
function unitStoneRodGeo(len, r) {
  const sphere = new THREE.SphereGeometry(r, 14, 10);
  const rod = new THREE.CylinderGeometry(0.055, 0.055, len, 6);
  rod.translate(0, len / 2, 0);
  return BufferGeometryUtils.mergeGeometries([sphere, rod]);
}

// I66 3周目 (回 200): 泉柱 (popPillar) — 柱 1 本の geometry。
//   原点を 底に 置く (scale.y で 地面から 伸びる — 下がっている時 は
//   2 cm の 短い 切り株だけが 道より上に 見える)。下太り (すえる 感じ)。
function unitPillarGeo() {
  const g = new THREE.CylinderGeometry(PILLAR_R * 0.95, PILLAR_R * 1.1, PILLAR_GEO_H, 10);
  g.translate(0, PILLAR_GEO_H / 2, 0);
  return g;
}

// I10: 落ちる床の instance ごとの色 (instanceColor は texture に掛け算される)。
//   idle = 白 (模様そのまま) / shake = さんごいろ (警告色) へ寄せる + 明滅 /
//   fall = さんごいろ / return = すみれ色の閃 (2.2 倍) が白へ溶ける
const TILE_WHITE = new THREE.Color(1, 1, 1);
const TILE_WARN = new THREE.Color(PAL.coral);
const TILE_BACK = new THREE.Color(PAL.violet).multiplyScalar(2.2);
const _tileC = new THREE.Color();
// I10 3周目: 動く床の instance ごとの色 (速いときに少し明るく・転換点で暗く)
const _moverC = new THREE.Color();

// I20: 押し出す壁の 警告色 (instanceColor は texture に掛け算される)。
//   壁 itself: 警告 = さんごいろの 明滅 / 出ている間 = さんごいろ 一定 / 引込み = 白。
//   道の 警告バンド (wallLightsMesh): 警告 = 明るい さんごいろ 明滅 (bloom が拾う)
//   / 出ている間 = 明るい さんごいろ / 引込み = 暗い さんごいろ (場所の しるし)。
//   さんごいろ の 輝度 (linear) は 約 0.32/単位 なので bloom 阈値 0.85 を 超えるには
//   約 2.7 倍 必要 → 明滅の ピーク 3.4 / 一定 3.0 を 超えさせる。
const WALL_WHITE = new THREE.Color(1, 1, 1);
const WALL_WARN = new THREE.Color(PAL.coral);
const _wallC = new THREE.Color();

// I66 3周目 (回 200): 泉柱の 警告の 色 (instanceColor は texture に 掛け算)。
//   警告 = さんごいろの 速い 明滅 (bloom が 拾う) / 出ている間 = さんごいろ 一定 /
//   下がっている間 = 暗い さんごいろ (場所の しるし) — 壁の バンドと 同じ 語彙。
const PILLAR_WARN = new THREE.Color(PAL.coral);
const _pillarC = new THREE.Color();

// 材質ごとの roughness / metalness (I05) + 環境の映り込み量 envMapIntensity (I22)。
//   scene.environmentIntensity = 0.5 (stage.js) が 全体の下地で、材質ごとの
//   envMapIntensity が 掛け算で 強さを 変える (実効 = 0.5 × envMapIntensity)。
//   硬い物・光る物 に 映り込みを 寄せ、石と 布には ほぼ 置かない:
//   石の道/落ちる床 = ざらつき強め・非金属・映り込み 弱い /
//   障害物の金属 = つやあり・金属多め・映り込み  strong /
//   壁 (回 50) = つやあり・金属多め (棒と 同じ 系統・専用の 模様) /
//   床 (回 50) = roughnessMap で 磨けた 所と 粗い 所を 変える /
//   動く床 = 塗装金属・中 / 構造物 (こんまつ) = 硬い金属・ strong /
//   光る物 = emissive 主体 + 金属映り込み (きんいろ/すみの 縁が 光を 拾う) /
//   垂れ幕 = 布・映り込み なし
// I07 2周目: 光る材質の emissive の 基準値 と 呼吸 (脈動) の 形。
//   基準値 は bloom 阈値 (0.85) より上 の 輝度 を 保つ:
//   きんいろ 2.2 → 輝度 1.33 / すみれ 6.5 → 0.97 (すみれは青寄りなので
//   輝度重みが 小さい ため intensity を 高くする)。
//   呼吸の 谷 (×(1-amp)) も 阈値より上 に 残す のが 条件 — 光が 「消える」
//   瞬間が 作れて しまわない ため: きんいろ ×0.92 → 1.22 /
//   すみれ ×0.92 → 0.90。main.js の updateGlowPulse が これを 使い、
//   test-post が 谷の 輝度 を 機械で 検査する。
//   回 208 (I44 4周目): 2.6 → 2.2 — 点検の play 写真 (回 208) の 白飛び
//   9.87% の 芯は camera の すぐ 横の 縁の 光の 帯だった。輝度 1.33 は
//   阈値 0.85 より上 なので 光る物の まま (後光は 付く) が、露出 0.62 と
//   合わせて 芯の 画素を 235 の 下へ 沈める。test-celebration の 台上の
//   呼吸の 検査も この 定数を 読む (リテラル 2.6 を 消した)。
export const GLOW_GOLD = 2.2;
export const GLOW_VIOLET = 6.5;
export const GLOW_PULSE = { amp: 0.08, hz: 2.2 };

function makeMaterials() {
  const floorTex = makeFloorTexture();
  const floorRoughTex = makeFloorRoughTexture();
  // 回 91: 摩耗の roughness は hazard と wall で 別々の 1 枚ずつ。
  //   共有に すると disposeCourseMaterials が 同じ texture を 2 回 解放して
  //   「二重解放」の 番人 (test-dispose) に 掛かる。模様は 乱数なので
  //   2 枚で 違う 摩耗 — 障害物ごとに 履歴が 違う ので むしろ 良い。
  const wearTexH = makeWearRoughTexture();
  const wearTexW = makeWearRoughTexture();
  const hazardTex = makeHazardTexture();
  const wallTex = makeWallTexture();
  const tileTex = makeTileTexture();
  const movingTex = makeMovingTexture();
  // 回 126 (I52): 質感の 4 系統 — 石 (床)・金属 (障碍物/構造物)・木 (柵)・
  //   塗装金属 (落ちる床/動く床)。roughness/metalness を 系統ごとに 変える。
  //   摩耗の roughness と 同じ 流儀で、同一の texture は 2 材質で 共有しない
  //   (disposeCourseMaterials の 二重解放 番人)。
  const woodTex = makeWoodTexture();
  const woodRoughTex = makeWoodRoughTexture();
  const panelTex = makePanelTexture();
  const tileRoughTex = makePlateRoughTexture();
  const movingRoughTex = makePlateRoughTexture();
  // 回 187 (I52 3周目): bump map — 継ぎ目・べベル・釘/リベット・ひびを
  //   灰階の 起伏として 載せる (色の map と 同じ 配置)。光が 溝と 縁を
  //   当てて 読むので、石・木・金属の 違いが 面の 陰でも 分かる。
  //   bumpScale は 控えめ (0.025〜0.05) — 模様は 既存のまま、陰が 足されるだけ。
  const floorBumpTex = makeFloorBumpTexture();
  const woodBumpTex = makeWoodBumpTexture();
  const panelBumpTex = makePanelBumpTexture();
  const hazardBumpTex = makeHazardBumpTexture();
  const wallBumpTex = makeWallBumpTexture();
  return {
    // 回 50 (I05 2周目): 床に roughnessMap を 載せた。走られて 磨けた 真ん中が
    // 滑らか (roughness 0.93 x map ~0.6)、継ぎ目と 石のふちは 粗い (x 1.0)。
    // 太陽の 照り返しが 場所ごとに 違う ので 道が 「通られた 道」に 読める。
    road: new THREE.MeshStandardMaterial({
      map: floorTex, roughnessMap: floorRoughTex, bumpMap: floorBumpTex, bumpScale: 0.05,
      roughness: 0.93, metalness: 0.02, envMapIntensity: 0.3,
    }),
    // 回 91 (I05 3周目): 摩耗の roughnessMap を 載せた。縞の 塗装が 擦れて
    //   滑らかな 所と、こすり/欠けの 粗い 所が 面で 違う — 「制造された 金属」が 読める。
    hazard: new THREE.MeshStandardMaterial({ map: hazardTex, roughnessMap: wearTexH, bumpMap: hazardBumpTex, bumpScale: 0.03, roughness: 0.32, metalness: 0.55, envMapIntensity: 1.7 }),
    // 回 50: 押し出す壁は 専用の 模様 (1:1・枠と 大きい 危ない印) と 材質。
    // wallsMesh は 元から 別の InstancedMesh なので draw call は 増えない。
    wall: new THREE.MeshStandardMaterial({ map: wallTex, roughnessMap: wearTexW, bumpMap: wallBumpTex, bumpScale: 0.03, roughness: 0.36, metalness: 0.5, envMapIntensity: 1.5 }),
    tile: new THREE.MeshStandardMaterial({ map: tileTex, roughnessMap: tileRoughTex, roughness: 0.8, metalness: 0.03, envMapIntensity: 0.3 }),
    moving: new THREE.MeshStandardMaterial({ map: movingTex, roughnessMap: movingRoughTex, roughness: 0.46, metalness: 0.3, envMapIntensity: 1.1 }),
    // 回 126 (I52): 構造物 (門の柱・housing・台座・看板の柱) に 金属パネルの
    //   模様 (継ぎ目 + 明るい縁 + リベット + 汚れ) を 載せた。color (こんまつ)
    //   は そのまま — map は 掛け算で 淡い灰なので 色は 落ちない。
    pine: new THREE.MeshStandardMaterial({ map: panelTex, color: PAL.pine, bumpMap: panelBumpTex, bumpScale: 0.035, roughness: 0.46, metalness: 0.4, envMapIntensity: 1.5 }),
    // 回 126 (I52): 柵 = 木。木目 + 継ぎ目 + 汚れの 模様と、磨けた表面と
    //   粗い継ぎ目の roughnessMap。金属 (pine) より ざらつかせて 質感を 分ける。
    wood: new THREE.MeshStandardMaterial({ map: woodTex, roughnessMap: woodRoughTex, bumpMap: woodBumpTex, bumpScale: 0.04, roughness: 0.85, metalness: 0.02, envMapIntensity: 0.3 }),
    // I04 3周目: 危ない所の 手前しるし (warnBand) の 材質 — さんごいろ のまま。
    //   emissive を 持たない (危ないのは「光る物」では ない — 輝度は bloom 阈値
    //   0.85 より 下にある ので 後光が かからない)。床の 縁の 線 (gold) と
    //   役割が 違う: 縁 = 道の しるし (光る) / 手前しるし = 危ない (光らない)。
    warn: new THREE.MeshStandardMaterial({ color: PAL.coral, roughness: 0.55, metalness: 0.05, envMapIntensity: 0.5 }),
    // 光る物 (I07): emissive を bloom 阈値 (0.85) より上に上げる。
    //   きんいろ 2.6 → 輝度 1.57 / すみれ 6.5 → 輝度 0.98
    //   (すみれは青寄りで輝度重みが小さいので intensity を高くする)
    // I22: 金属度 が高いので envMapIntensity も 強め — emissive の 上に
    //   環境の 鏡面が 乗って 「光る金属」の 質感になる (辉度は 変えない)。
    // I22 2周目: roughness を 一段 締めて 鏡を 研ぎ、envMapIntensity を 上げる
    //   (染色された env = 黄昏の 色の 映り込みが 乗る。辉度は 据え置きなので
    //   bloom 阈値 0.85 の 設計 (I07) は 無変更)。
    gold: new THREE.MeshStandardMaterial({
      color: PAL.gold, emissive: PAL.gold, emissiveIntensity: GLOW_GOLD, roughness: 0.2, metalness: 0.8,
      envMapIntensity: 2.0,
    }),
    violet: new THREE.MeshStandardMaterial({
      color: PAL.violet, emissive: PAL.violet, emissiveIntensity: GLOW_VIOLET, roughness: 0.24, metalness: 0.6,
      envMapIntensity: 2.0,
    }),
    banner: new THREE.MeshStandardMaterial({ map: makeBannerTexture(), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    // I29: 看板 (木の板・模様は makeSignTexture) と 旗 (布・makeFlagTexture)。
    //   3 コースで共有 → disposeCourseMaterials が まとめて解放する。
    //   見かけの draw call は +2 (sign/flag の merge 先 1 つずつ・
    //   表示は 1 コースずつ なので 合計 +2)。
    sign: new THREE.MeshStandardMaterial({ map: makeSignTexture(), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 }),
    // I29 2周目: 分かれ道の看板 (左右の矢印)。模様だけが違うので材質は別・
    //   merge 先も 1 つ → 表示コースで draw call +1。
    signFork: new THREE.MeshStandardMaterial({ map: makeSignForkTexture(), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 }),
    flag: new THREE.MeshStandardMaterial({ map: makeFlagTexture(), roughness: 0.9, metalness: 0.0, envMapIntensity: 0.15, side: THREE.DoubleSide }),
    // 回 169 (I65 2周目): 応援の 看板 — 紋章+放射光線+応援の言葉。
    //   回 199 (I65 3周目): 模様は 2×2 アトラス (4 種の 言葉) —
    //   addCheerSign が 板の UV を 四半区へ 張り替えるので、共有材質のまま
    //   コースごとに 違う 言葉が 出る (draw call / 模様は 無変更)。
    cheer: new THREE.MeshStandardMaterial({ map: makeCheerAtlasTexture(), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 }),
    // 回 169 (I65 2周目): 観客の 影 — 走りを 見守る 光の魂の 暗い シルエット。
    //   光らない (I04: 影は 「光る物」ではない・bloom に かからない)・
    //   影も 落とさない (それ自体が 影)。ごく暗い 松青 + わずかな
    //   すみれの 縁 (夜に だけ うっすら 光って 読める)。
    shadow: new THREE.MeshStandardMaterial({
      color: shade(PAL.pine, -0.09), roughness: 0.95, metalness: 0.0,
      emissive: PAL.violet, emissiveIntensity: 0.16,
      envMapIntensity: 0.05, transparent: true, opacity: 0.88,
    }),
  };
}

// ---------------------------------------------------------------- course

class Course {
  constructor(index, name, mats, opts = {}) {
    this.index = index;
    this.name = name;
    this.mats = mats;
    // 回 70: 掃引の残像 (trail) は 既定で OFF。回 53 の 外からの 知らせ:
    //   「回る棒の軌跡 (加算合成のリング) を隠すと headless の写真に 3Dが
    //    戻る」 — 回 53 から 写真が 全部 松青の 地のまま だった のと 一致する。
    //    仕組みは 突き止められていない (renderer.info は 全パイプラインが
    //    回っている 数を出す) ので、唯一の 証拠に基づく 一手として
    //    既定で 消し、code path は opts.trail で 残す (test-course が 両方tested)。
    //    main.js の context-lost 診断と 合わせて 次回の 点検で 原因を 確定させる。
    this.trailEnabled = !!opts.trail;
    this.group = new THREE.Group();
    this.group.name = 'course' + index;
    this.platforms = [];     // 当たり (AABB)
    this.obstacles = [];     // spinBar / pushWall
    this.checkpoints = [];   // {x,y,z}
    this.routes = [];        // [[{x,y,z},...], ...] ボットの道順
    this.forkMarks = [];     // I47 2周目: 分かれ道の 車線灯 ({z,y,dangerX,safeX}) — 番人 test-course
    this.gaps = [];          // {z, x0, x1} とびの縁 (z = 跳び出す床の縁)
    this.staticGeos = [];    // merge する静的な床
    this.decor = { pine: [], wood: [], gold: [], violet: [], banner: [], sign: [], signFork: [], flag: [], warn: [], cheer: [], shadow: [] }; // 静的な装飾 (材質ごとに merge)
    // 回 169 (I65 2周目): コースが 所有する 材質 (コース名の 看板など —
    //   wallLightMat と 同じ 流儀で dispose() で 解放) と 装飾の 台帳
    //   (番人 test-decor が 数える)。
    this.ownMats = [];
    this.nameMat = null;
    this.decorStats = { lanterns: 0, pennants: 0, flags: 0, cheerSigns: 0, nameSigns: 0, shadows: 0, crowdLamps: 0 };
    this.bars = [];          // 回る棒 (InstancedMesh でまとめる)
    // 回 102 (★★): カメラが 入って はいけない 縦の筒 (門の柱)。
    //   camera.js の camPushOutCyl / pickCamOrbitRadius が 読む。
    //   物理は 付けない (飾りの 当たり — 走り手は 通れるが カメラは 通らない)。
    this.camBlockers = [];
    this.walls = [];         // 押し出す壁 (同左)
    this.movers = [];        // 動く床 (同左)
    this.tiles = [];         // 落ちる床 (同左)
    this.swingStones = [];   // I66: 振り石 (同左)
    this.pillars = [];       // I66 3周目: 泉柱 (同左)
    this._o3 = new THREE.Object3D();   // 行列計算用 (scene には入れない)
    this.length = 0;
    this.goalZ = 0;
    this.spawn = { x: 0, y: 0, z: -2 };
    this.kinds = [];
    this.time = 0;
  }

  _kind(k) { if (!this.kinds.includes(k)) this.kinds.push(k); }

  // 静的な道 (merge 対象) + 縁の光る線 (I07)
  addRoad(x, zStart, zEnd, w, y = 0) {
    const d = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) / 2;
    const geo = boxGeo(w, ROAD_H, d, w / 4, d / 4);
    geo.translate(x, y - ROAD_H / 2, cz);
    this.staticGeos.push(geo);
    // 道の縁の線: きんいろの光る帯 (ART: 「光る物 = 門・輪・道の縁の線」)。
    // 床より 0.035 m だけ出っ張らす (めり込みは 0.025)。gold 材質なので門・光球と
    // 同じ merge 先 → draw call は増えない。段差やギャップ处では道ごとに自然に切れる。
    for (const s of [-1, 1]) {
      const edge = new THREE.BoxGeometry(0.14, 0.06, d);
      edge.translate(x + s * (w / 2 - 0.24), y + 0.005, cz);
      this.decor.gold.push(edge);
    }
    // 回 126 (I52): 道の縁の柵 (木) を 両側に。addRoad は 歩ける 直線の 道に
    //   しか 呼ばれない (階段・動く床・ギャップは 別の メソッド) ので
    //   「すべての 道に 手すり」が 一貫して 付く。x は 道の縁の 少し外
    //   (縁石の 内側ふちが 道の縁に つく 位置 — 云の海に 浮かない)。
    //   門の柱 (w/2+0.7) や 押し出す壁の housing (halfW+0.9) と 縁石が
    //   少し 重なるが、縁石が 柱のふちに 差し込む 形で 「手すりが 柱に
    //   留められている」ように 読める (意図した 続きではなく 許容)。
    this.addFence(-(w / 2 + 0.25), zStart, zEnd, y);
    this.addFence(w / 2 + 0.25, zStart, zEnd, y);
    this.platforms.push({
      kind: 'road', x0: x - w / 2, x1: x + w / 2, z0: cz - d / 2, z1: cz + d / 2,
      topY: y, baseTopY: y, mesh: null, move: null, tile: null,
    });
    return y;
  }

  // 階段 (0.3 m ずつの連続箱・step-up 物理でぼりる)
  addStairs(x, zStart, zEnd, w, y0, y1, steps) {
    const len = Math.abs(zEnd - zStart);
    const stepLen = len / steps;
    for (let i = 0; i < steps; i++) {
      const y = y0 + (y1 - y0) * (i / steps);
      const z0 = zStart - i * stepLen;
      const z1 = z0 - stepLen;
      const h = y - y0 + ROAD_H + 0.6;
      const geo = boxGeo(w, h, stepLen + 0.02, w / 4, stepLen / 4);
      geo.translate(x, y - h / 2, (z0 + z1) / 2);
      this.staticGeos.push(geo);
      this.platforms.push({
        kind: 'road', x0: x - w / 2, x1: x + w / 2, z0: z1, z1: z0,
        topY: y, baseTopY: y, mesh: null, move: null, tile: null,
      });
    }
  }

  // I53 (回 127): 坂 — 0.24 m 以下の浅い刻みの連続箱。addStairs と同じ箱の
  //   並べ方だが、段を 浅く (0.30 → 0.24) して 「段々」ではなく「坂」として
  //   読ませる。上り・下り どちらでも 使える:
  //   - 上り: 1 段 0.24 m ≤ step-up 0.34 m → ぼのぼの 登れる。
  //   - 下り: 1 段 0.24 m ≤ STEP_DOWN snap 0.35 m → 転ばずに 降りられる。
  //   箱は 坂の 一番低い 面より 下 (min(y0,y1) - ROAD_H - 0.5) まで 伸びる —
  //   addStairs の h = y - y0 + ... は 下りで 負になり うるため、坂では
  //   低い 側を 基準に する。縁の 柵は 付けない (addStairs と 同じ 流儀)。
  addSlope(x, zStart, zEnd, w, y0, y1) {
    const rise = Math.abs(y1 - y0);
    const steps = Math.max(1, Math.ceil(rise / 0.24));
    const stepLen = Math.abs(zEnd - zStart) / steps;
    const baseY = Math.min(y0, y1) - ROAD_H - 0.5;
    for (let i = 0; i < steps; i++) {
      const y = y0 + (y1 - y0) * (i / steps);
      const z0 = zStart - i * stepLen;
      const z1 = z0 - stepLen;
      const h = y - baseY;
      const geo = boxGeo(w, h, stepLen + 0.02, w / 4, stepLen / 4);
      geo.translate(x, y - h / 2, (z0 + z1) / 2);
      this.staticGeos.push(geo);
      this.platforms.push({
        kind: 'road', x0: x - w / 2, x1: x + w / 2, z0: z1, z1: z0,
        topY: y, baseTopY: y, mesh: null, move: null, tile: null,
      });
    }
  }

  // 動く床 (InstancedMesh: finish() でまとめる)
  addMoving(x, z, w, d, y, axis, amp, speed, phase) {
    const p = {
      kind: 'moving', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2,
      topY: y, baseTopY: y, move: null, tile: null,
      baseX: x, baseZ: z, y, w, d,
      move: { axis, amp, speed, phase, off: 0, delta: 0 },
    };
    this.platforms.push(p);
    this.movers.push(p);
    this._kind('movingFloor');
    return p;
  }

  // 落ちる床 (InstancedMesh: finish() でまとめる)
  addTile(x, z, w, d, y) {
    const p = {
      kind: 'tile', x0: x - w / 2, x1: x + w / 2, z0: z - d / 2, z1: z + d / 2,
      topY: y, baseTopY: y, move: null, tile: null,
      baseX: x, baseZ: z, w, d,
      tile: {
        state: 'idle', timer: 0, vy: 0, fallY: 0, rotX: 0, rotZ: 0, jx: 0, jz: 0,
        rs: 1,        // I10: return 中の現れ具合 (0→1)
        _ev: null,    // I10: main.js がconsumeするイベント ('fell' | 'reform' | 'dust')
        // I10 3周目: 落下の姿勢 (床ごとに違う回転の速さ + 少し水平に流れる)
        // と 揺れ中の 欠片の イベント間隔
        sx: 0, sz: 0, vx: 0, vz: 0, _dustT: 0,
      },
    };
    this.platforms.push(p);
    this.tiles.push(p);
    this._kind('fallingTile');
    return p;
  }

  // 回る棒 (柱は静的 → merge、棒は回転するので InstancedMesh)
  // I08: 高さ (opts.height) と 太さ (opts.thick) を 変えられる。
  //   低い棒 (既定 BAR_Y = 0.55) は ジャンプで越えられる。
  //   高い棒 (height 1.7 など、棒の下端が 頭上 1.3 より上) は 走って潜り抜ける
  //   (o.under = true。bot はこれを待たない)。speed の符号で回る向きが変わる。
  // I08 2周目: opts.noPost — 柱を 作らない (二段の棒で 高い棒の 柱を 共用する用)。
  addSpinBar(x, z, y, len, speed, phase = 0, opts = {}) {
    const h = opts.height !== undefined ? opts.height : BAR_Y;
    const thick = opts.thick !== undefined ? opts.thick : 0.32;
    if (!opts.noPost) {
      // 柱: 地面から 棒の下端まで (地面に 0.35 m めり込ませる)
      const postH = h + thick / 2 + 0.35;
      const post = new THREE.CylinderGeometry(0.18, 0.26, postH, 10);
      post.translate(x, y + postH / 2 - 0.35, z);
      this.decor.pine.push(post);
    }
    const o = {
      kind: 'spinBar', x, z, y: y + h, len, speed, phase,
      angle: phase, thick, h,
      under: h - thick / 2 - 0.09 > 1.3,   // 立ったまま (足 0・頭 1.3) なら潜り抜ける高さか
      mark: null,                          // I08 3周目: 'up' (∧ 跳べる) / 'down' (∨ 潜る) / null
    };
    // I08 3周目: 「通れる方向」の演出 — 棒の 手前 (進行方向から 1.7 m) に
    //   きんいろの シェブロンの 印 を 道の上に 敷く。
    //   ∧ (up) = ジャンプで 越えられる 低い棒 / ∨ (down) = 潜り抜ける 高い棒
    //   (跳ばない)。decor.gold に merge されるので draw call は 増えない。
    //   二段の棒 (noPost の 低い棒 + noMark の 高い棒)には 付けない:
    //   「跳ぶ → 潜る」の タイミング 問題で 1 枚の 印は 誤解を うむため。
    if (!opts.noPost && !opts.noMark) {
      o.mark = o.under ? 'down' : 'up';
      this.barMark(x, z + 1.7, y, o.mark === 'up');
    }
    this.obstacles.push(o);
    this.bars.push(o);
    this._kind('spinBar');
  }

  // I08 3周目: 「通れる方向」の しるし — 道の上に 敷く きんいろの シェブロン。
  //   up=true: ∧ (峰が 進行方向 -z を 向き、腕は 後ろ +z へ 開く) = 跳べる。
  //   up=false: ∨ (峰が 後ろ +z、腕は 前 -z へ) = 潜って 通り抜ける (跳ばない)。
  //   床より 0.03 m だけ 出っ張らす (縁の 光る帯と同じ 流儀)。黄金 (光る物)
  //   なので bloom が 拾い、黄昏の 道の上に 読める。
  barMark(x, z, y, up) {
    const L = 0.5, W = 0.14, T = 0.05;
    const parts = [];
    for (const s of [-1, 1]) {
      const g = boxGeo(W, T, L);
      g.translate(0, 0, L / 2);            // 内端を 原点に、+z へ 延ばす
      g.rotateY(s * Math.PI / 4);         // 腕を ±x +z の 後ろへ 開く (∧)
      parts.push(g);
    }
    const geo = BufferGeometryUtils.mergeGeometries(parts);
    for (const g of parts) g.dispose();
    if (!geo) { console.warn('course: barMark merge failed — skipping mark'); return; }
    if (!up) geo.rotateY(Math.PI);        // ∨: 峰が +z、腕は -z へ
    geo.translate(x, y + 0.03, z);
    this.decor.gold.push(geo);
  }

  // 押し出す壁 (housing は静的 → merge、壁は動くので InstancedMesh)
  // I20: 出る前に 光って 知らせる — warnK (警告ウィンドウ 0.75 s) を 立て、
  //   道の 上に 警告バンド (wallLightsMesh) を 明滅させる。
  //   出る 間隔は 壁ごとに ずらす (period/phase を コースの 設計で 混ぜる)。
  addPushWall(z, side, roadY, halfW, reach, period, phase) {
    const housing = boxGeo(1.0, WALL_H + 1.2, 2.2, 1, 1);
    housing.translate(side * (halfW + 0.9), roadY + (WALL_H + 1.2) / 2 - 0.3, z);
    this.decor.pine.push(housing);
    // I20 3周目: 警告ウィンドウの 長さを 壁ごとに 変える (0.66〜0.86 s)。
    //   phase を 黄金比で ハッシュして 使う — 隣り合う 壁の 警告が 同調して
    //   「ピカピカ」に ならなく なる。出る 間隔 (period/phase) は 元から 壁ごとに
    //   ずれているので、それに 警告の 長さも 加わって リズムが 有机になる。
    const wf = ((phase * 0.618033988749895) % 1 + 1) % 1;
    const o = {
      kind: 'pushWall', z, side, roadY, halfW, reach, period, phase,
      warnDur: 0.66 + 0.2 * wf,   // I20 3周目: この壁の 警告ウィンドウ (秒)
      e: 0, prevE: 0,
      warnK: 0,    // I20: 1/2 = 出る直前の 警告ウィンドウ (光って 知らせる)
      warnP: 0,    // I20 2周目: 警告の 進行 0→1 (バンドの sweep が 使う)
      _ws: false,  // I20: 警告音の 一度だけ 鳴らした フラグ (main.js が使う)
      _wt: false,  // I20 3周目: 遅い警告 (warnK 2) 入りの tick 音 フラグ
      _ev: null,   // I20 2周目: 'launch' = 出始めた瞬間 (main.js が 埃+音を consume)
    };
    this.obstacles.push(o);
    this.walls.push(o);
    this._kind('pushWall');
  }

  // I66 (回 140): 振り石 (swingStone) — 枠から吊る 石が 横に 振り子のように
  //   揺れる。石 (hazard = さんごいろの 縞) が 体の 高さの 道を 掃引して
  //   通り、当たった 走り手は 吹き飛ぶ (obstacles.js の hitSwingStones)。
  //   枠 (柱 2 + 梁) は 静的 → decor.pine に merge (draw call は 増えない)。
  //   梁の 上に きんいろの 小さな 灯 (gold・bloom が 拾う — 夜も 枠が 読める)。
  //   掃引は x 方向だけ: angle = amp*sin(speed*t + phase)。
  //   石の中心 (bx/by) と x 速度 (bvx) は update が 計算して 持つ —
  //   当たり (obstacles.js) と ボットの 頭 (bots.js) が 直接 読む。
  //   ボットは 石が レーンを 離れた のを 待ってから 通る (bots.js の
  //   botPerceive)。幅のある道 (≥8 m) に 置き、扫引の 外に 余白を 残す。
  addSwingStone(x, z, y, opts = {}) {
    const pivotH = opts.pivotH !== undefined ? opts.pivotH : 3.3;
    const len = opts.len !== undefined ? opts.len : 2.5;
    const r = opts.r !== undefined ? opts.r : 0.62;
    const amp = opts.amp !== undefined ? opts.amp : 0.95;
    const speed = opts.speed !== undefined ? opts.speed : 1.3;
    const phase = opts.phase || 0;
    const span = opts.span !== undefined ? opts.span : 2.9;
    // 枠: 柱 2 本 + 梁 (static → pine に merge)
    for (const s of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.14, 0.2, pivotH + 0.35, 10);
      post.translate(x + s * span, y + (pivotH + 0.35) / 2 - 0.35, z);
      this.decor.pine.push(post);
    }
    const beam = boxGeo(span * 2 + 0.5, 0.3, 0.4);
    beam.translate(x, y + pivotH + 0.1, z);
    this.decor.pine.push(beam);
    const cap = boxGeo(0.3, 0.12, 0.3);
    cap.translate(x, y + pivotH + 0.31, z);
    this.decor.gold.push(cap);
    const a0 = amp * Math.sin(phase);
    const o = {
      kind: 'swingStone', x, z, roadY: y,
      y: y + pivotH,          // 軸 (吊り点) の 高さ (世界)
      len, r, amp, speed, phase,
      angle: a0,
      bx: x + Math.sin(a0) * len,               // 石の中心 (世界)
      by: y + pivotH - Math.cos(a0) * len,
      bvx: 0,                 // 石の x 速度 (update が 計算)
    };
    this.obstacles.push(o);
    this.swingStones.push(o);
    this._kind('swingStone');
  }

  // I66 3周目 (回 200): 泉柱 (popPillar) — 道から 周期で 突き出す 石の柱。
  //   道を 横に 3 本 並れた 1 グループ (同期 — 同じ u で 一起に 出/下する)。
  //   出ている間 (h > 0.18) は 道を 塞ぎ、当たった 走り手は 柱から 押し出される
  //   (obstacles.js の hitPopPillars — 押し出し型: hit 状態に しない)。
  //   下がる前 (u 0.40..0.52) は 道の 上 の 輪 (pillarGlowMesh) が さんごいろに
  //   明滅して 「すぐ 出る」を 教える。下がりきって から 次の上昇まで 余白が
  //   ある時だけ 通れる (bots.js の botPerceive が tRise を 読む)。
  //   u/h/warnP は update が 毎フレーム 計算して 持つ — 当たりと ボットの 頭が
  //   直接 読む (振り石の bx/by と 同じ 流儀)。
  addPopPillarGroup(x, z, y, opts = {}) {
    const period = opts.period !== undefined ? opts.period : 3.4;
    const phase = opts.phase || 0;
    const offs = opts.offsets || [-2.4, 0, 2.4];
    for (const off of offs) {
      const o = {
        kind: 'popPillar', x: x + off, z, roadY: y,
        r: PILLAR_R, period, phase,
        u: 0, h: 0, warnP: 0,
      };
      this.obstacles.push(o);
      this.pillars.push(o);
    }
    this._kind('popPillar');
  }

  // チェックポイント (光る輪 + 柱 + 光球) — 全部静的なので材質ごとに merge
  addCheckpoint(x, y, z, w) {
    const ring = new THREE.TorusGeometry(Math.min(2.4, w / 2 - 0.3), 0.07, 8, 40);
    ring.rotateX(Math.PI / 2);
    ring.translate(x, y + 0.06, z);
    this.decor.violet.push(ring);
    for (const s of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.07, 0.09, 1.6, 8);
      post.translate(x + s * (w / 2 - 0.15), y + 0.8, z);
      this.decor.pine.push(post);
      const orb = new THREE.SphereGeometry(0.14, 10, 8);
      orb.translate(x + s * (w / 2 - 0.15), y + 1.7, z);
      this.decor.gold.push(orb);
    }
    this.checkpoints.push({ x, y, z });
  }

  // 門 (スタート / ゴール) — 静的なので材質ごとに merge
  // I15: ゴール門は 背を 高く (h 8) + 光の柱の ベーコン (梁の上 + 柱の上) を 載せて
  //   遠くから でも ゴールが 分かる形に。ベーコンは きんいろ (emissive 2.6 →
  //   輝度 1.57 > bloom 阈値 0.85) なので bloom が 拾って 光る。
  //   全部 decor.gold / decor.pine に入る (merge 先は既存) → draw call は 増えない。
  // I15 2周目: ベーコンを 高く (6.5 → 9)・太く (0.5 → 0.6)、梁の上に
  //   すみいろの 光の輪 (ヘイロー・輝度 0.98 > 阈値) を 追加。
  //   「遠くから見える」の 3 要素: 高さ + 輝度 (bloom) + 輪の 形。
  addGate(z, w, y, isGoal) {
    const h = isGoal ? 8 : 5;
    for (const s of [-1, 1]) {
      const pillar = new THREE.CylinderGeometry(0.35, 0.5, h, 10);
      pillar.translate(s * (w / 2 + 0.7), y + h / 2, z);
      this.decor.pine.push(pillar);
      // 回 102 (★★): 柱は カメラの 筒当たり (半径 0.5 の 柱に 余白 0.05)。
      //   ゴール門の 前を 周回する カメラが 柱の 中に 入って 画面が
      //   柱だけで 埋まる のを 止める (camera.js の camPushOutCyl 等)。
      this.camBlockers.push({
        x: s * (w / 2 + 0.7), z, r: 0.55,
        y0: y - 0.6, y1: y + h + 0.6,
      });
      const trim = new THREE.CylinderGeometry(0.42, 0.42, 0.25, 10);
      trim.translate(s * (w / 2 + 0.7), y + h - 0.4, z);
      this.decor.gold.push(trim);
    }
    const beam = boxGeo(w + 2.4, 0.7, 0.7, 3, 1);
    beam.translate(0, y + h, z);
    this.decor.pine.push(beam);
    const glow = boxGeo(w + 2.0, 0.18, 0.18, 1, 1);
    glow.translate(0, y + h - 0.55, z);
    (isGoal ? this.decor.gold : this.decor.violet).push(glow);
    const banner = new THREE.PlaneGeometry(w * 0.7, 1.1);
    banner.translate(0, y + h - 1.4, z);
    this.decor.banner.push(banner);
    if (isGoal) {
      // 梁の真上の 光の柱 (遠景のしるし) — I15 2周目: 高く・太く
      const beacon = boxGeo(0.6, 9.0, 0.6);
      beacon.translate(0, y + h + 5.0, z);
      this.decor.gold.push(beacon);
      // I15 2周目: 梁の上に すみいろの 光の輪 (へイロー)。
      //   torus は xy 平面 (門の 正面から 見える)。emissive 6.5 → 輝度 0.98
      //   > bloom 阈値 0.85 なので 光る。decor.violet の merge 先は既存。
      const halo = new THREE.TorusGeometry(1.3, 0.12, 8, 32);
      halo.translate(0, y + h + 1.7, z);
      this.decor.violet.push(halo);
      // 柱の上の 小さい灯り 2 本 (I15 2周目: 少し高く)
      for (const s of [-1, 1]) {
        const sb = boxGeo(0.28, 3.6, 0.28);
        sb.translate(s * (w / 2 + 0.7), y + h + 1.8, z);
        this.decor.gold.push(sb);
      }
    }
  }

  // I29 2周目: 道の縁の柵 — 石の 縁石 (curb) の 上に 柱 2 本の レール。
  //   x は 道の縁の 少し外 (云の海側)。物理は 付けない (装飾だけ —
  //   縁から 落ちた 走り手は 柵の 外を 通るが、柱は 細く 低いので 目立たない)。
  //   柱は decor.wood・灯りの 蓋は decor.gold (bloom が 拾う ちいさな 灯)。
  //   回 126 (I52): 柵を 木 (wood 材質 = 木目 + roughnessMap) に した。
  //   従来は 門の柱と同じ 無地の pine (金属) で 「柵 = 木」が 読めなかった。
  //   merge 先は 既存 + wood 1 つ → 表示コースで draw call +1 (予算は 余裕)。
  addFence(x, zStart, zEnd, y) {
    const d = Math.abs(zEnd - zStart);
    const cz = (zStart + zEnd) / 2;
    // 縁石 (柵の 足場・道の縁から 0.03 m 外側)
    const curb = boxGeo(0.5, 0.5, d, 1, d / 4);
    curb.translate(x, y - 0.12, cz);
    this.decor.wood.push(curb);
    // 柱 (2.2 m ごと) + 3 本ごとに きんいろの 灯りの 蓋
    const n = Math.max(2, Math.round(d / 2.2));
    for (let i = 0; i <= n; i++) {
      const z = zStart + (zEnd - zStart) * (i / n);
      const post = boxGeo(0.1, 0.62, 0.1);
      post.translate(x, y + 0.42, z);
      this.decor.wood.push(post);
      if (i % 3 === 0) {
        const cap = boxGeo(0.16, 0.1, 0.16);
        cap.translate(x, y + 0.78, z);
        this.decor.gold.push(cap);
      }
    }
    // 横の レール 2 本
    for (const ry of [0.42, 0.68]) {
      const rail = boxGeo(0.07, 0.07, d);
      rail.translate(x, y + ry, cz);
      this.decor.wood.push(rail);
    }
  }

  // I29 2周目: 旗 — 柱 (pine) + 布 (flag) + 柱の先の 灯り (gold)。
  //   dir = 布が 広がる向き (+1 = +x 側へ)。yaw で わずかに 向きを ずらす
  //   (全部が ぴったり same 方向に ならないように)。
  addFlag(x, z, y, dir = 1, yaw = 0) {
    const pole = new THREE.CylinderGeometry(0.045, 0.06, 1.7, 8);
    pole.translate(x, y + 0.85, z);
    this.decor.pine.push(pole);
    const cloth = new THREE.PlaneGeometry(0.85, 0.5);
    cloth.translate(0.48 * dir, 1.45, 0);
    cloth.rotateY(yaw);
    cloth.translate(x, y, z);
    this.decor.flag.push(cloth);
    const tip = new THREE.SphereGeometry(0.07, 6, 4);
    tip.translate(x, y + 1.78, z);
    this.decor.gold.push(tip);
    this.decorStats.flags++;   // 回 169 (I65 2周目): 旗の台帳 (番人 test-decor)
  }

  // I47 2周目 (回 151): 分かれ道の 車線灯 — 分かれ道の 2 本の 车道の 上に
  //   浮かぶ 2つの 灯。危ない车道 = さんごいろ (warn 材質 — 光らない。
  //   I04 「危ないのは 光る物ではない」)、安全车道 = きんいろ (gold 材質 —
  //   光って bloom が 拾う。「安全な道は 照らされる」)。
  //   y+2.4 に 浮かべる (走り手の 目印 ≤1.49 m / 高い棒の 下端 1.54 m の 上)。
  //   物理は 付けない (飾り) — 通り道も カメラも 邪魔しない。
  //   既存の warn/gold に merge されるので draw call は 増えない。
  //   番人 test-course: 各コース 1組以上・danger/safe が 反対側・
  //   danger しるし の ルートの 初横ズレと 側が 一致。
  addForkLights(z, y, dangerX, safeX) {
    const orbD = new THREE.SphereGeometry(0.16, 8, 6);
    orbD.translate(dangerX, y + 2.4, z);
    this.decor.warn.push(orbD);
    const orbS = new THREE.SphereGeometry(0.16, 8, 6);
    orbS.translate(safeX, y + 2.4, z);
    this.decor.gold.push(orbS);
    this.forkMarks.push({ z, y, dangerX, safeX });
  }

  // I29 2周目: 看板 — 木の板 (sign / signFork) + 2 本の柱 (pine)。
  //   board は +z を 向く (走ってくる 人に 正面から 見える)。
  addSign(x, z, y, fork = false, yaw = 0) {
    const board = boxGeo(2.0, 1.3, 0.12);
    board.translate(0, 1.35, 0);
    board.rotateY(yaw);
    board.translate(x, y, z);
    this.decor[fork ? 'signFork' : 'sign'].push(board);
    for (const s of [-1, 1]) {
      const post = boxGeo(0.12, 1.1, 0.12);
      post.translate(s * 0.8, 0.55, 0);
      post.rotateY(yaw);
      post.translate(x, y, z);
      this.decor.pine.push(post);
    }
  }

  // I29 2周目: 観客席 — 段違いの 石段 (pine) + 手前の 垂れ幕 (banner) +
  //   一番上の段の 灯り (gold) + 浮き島の 台座 (pine)。
  //   x は 道の外側。dir = 道から 遠ざかる向き (+1 = +x 側が 後ろの段)。
  //   観客の 代わりは 灯り — 舞台は 光の精霊の 世界なので 「光の 観客席」。
  addStand(x, z, w, d, y, dir) {
    // 台座 (浮き島の 柱・雲の海に 沈むまで)
    const base = boxGeo(d + 0.6, 1.6, w + 0.6);
    base.translate(x, y - 1.0, z);
    this.decor.pine.push(base);
    // 段 (3 段・道から 遠ざかるほど 高い)
    for (let i = 0; i < 3; i++) {
      const di = d - i * 0.6;
      const hi = 0.45 * (i + 1);
      const step = boxGeo(di, hi, w);
      step.translate(x + dir * i * 0.3, y - 0.2 + hi / 2, z);
      this.decor.pine.push(step);
    }
    // 手前の垂れ幕 (道から 見える面)
    const banner = new THREE.PlaneGeometry(w * 0.8, 0.8);
    banner.rotateY(-dir * Math.PI / 2);
    banner.translate(x - dir * (d / 2 + 0.06), y + 0.35, z);
    this.decor.banner.push(banner);
    // 一番上の段の 灯り 4 個 (観客の 代わり・bloom が 拾う)
    const topY = y - 0.2 + 1.35;
    for (let i = 0; i < 4; i++) {
      const orb = new THREE.SphereGeometry(0.09, 6, 5);
      orb.translate(x + dir * 0.6, topY + 0.09, z - w / 2 + w * (0.2 + 0.2 * i));
      this.decor.gold.push(orb);
    }
  }

  // 回 169 (I65 2周目): 明かりの柱 — 雲に 沈む 小さな 台座 + 光る 柱 +
  //   頭上の 光球。道の 外側 (柵の すみれ) に 立てて 道を 横から 照らす。
  //   光る部分は gold/violet (時間帯で 選ぶ) に merge → draw call は
  //   増えない。台座は 観客席の 台座と 同じ 流儀 (雲の海に 沈む)。
  //   回 199 (I65 3周目): 光球の したに 很小的な 首の 金具 (collar) を
  //   足した (柱と 光球の 継ぎ目が 読める)。光球の 大きさは 位置の
  //   ジッタ (hash01 — 決定的) で 0.115..0.150 — 全部が 同じ 大きさに
  //   ならない。merge 先は 既存 (glow) なので draw call は 無変更。
  addLantern(x, z, y, glow = 'gold') {
    const ped = boxGeo(0.44, 1.5, 0.44);          // 台座 (雲に 沈む)
    ped.translate(x, y - 0.62, z);
    this.decor.pine.push(ped);
    const cap = boxGeo(0.54, 0.2, 0.54);          // 土台
    cap.translate(x, y + 0.22, z);
    this.decor.pine.push(cap);
    const col = new THREE.CylinderGeometry(0.055, 0.095, 2.3, 8);
    col.translate(x, y + 1.47, z);
    this.decor[glow].push(col);
    const collar = boxGeo(0.3, 0.07, 0.3);        // 光球の 下の 金具
    collar.translate(x, y + 2.64, z);
    this.decor[glow].push(collar);
    const orbR = 0.115 + hash01(x * 7.3 + z * 13.7) * 0.035;
    const orb = new THREE.SphereGeometry(orbR, 8, 6);
    orb.translate(x, y + 2.78, z);
    this.decor[glow].push(orb);
    this.decorStats.lanterns++;
  }

  // 回 169 (I65 2周目): 旗の 垂れ幕 (bunting) — 2本の 明かりの柱の 間に
  //   つる ちいさな 三角旗。flag (コース旗と 同じ 布) に merge →
  //   draw call は 増えない。線は 正弦曲線で 垂れる (sag = 中央の 垂れ量)。
  //   じッタは hash01 (決定的 — Math.random を 消費しない)。
  addPennants(x0, z0, y, x1, z1, sag = 0.4, n = 11) {
    const dx = x1 - x0, dz = z1 - z0;
    const rotY = Math.abs(dx) >= Math.abs(dz) ? 0 : Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const g = pennantGeo(0.3, 0.44);
      g.rotateY(rotY + (hash01(i * 7 + 3) - 0.5) * 0.5);
      g.translate(x0 + dx * t, y - sag * Math.sin(Math.PI * t), z0 + dz * t);
      this.decor.flag.push(g);
    }
    this.decorStats.pennants++;
  }

  // 回 169 (I65 2周目): 応援の 看板 — 観客の 影が 掲げる 札 (紋章+放射
  //   光線+応援の言葉)。板は cheer に・柱は pine に merge。
  //   回 199 (I65 3周目): 模様は 2×2 アトラス — variant (0..3) の
  //   四半区へ UV を 張り替える (既定は コース番号で 選ぶ: 0 とべ! /
  //   1 おはよう! / 2 むいて! / 3 あとすこし!)。merge 先は 既存なので
  //   draw call は 無変更。
  addCheerSign(x, z, y, yaw = 0, variant = this.index % 4) {
    const board = boxGeo(2.0, 1.3, 0.12);
    const col = variant % 2, row = (variant >> 1) % 2;
    const uv = board.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, col * 0.5 + uv.getX(i) * 0.5, (1 - row) * 0.5 + uv.getY(i) * 0.5);
    }
    board.translate(0, 1.35, 0);
    board.rotateY(yaw);
    board.translate(x, y, z);
    this.decor.cheer.push(board);
    for (const s of [-1, 1]) {
      const post = boxGeo(0.12, 1.1, 0.12);
      post.translate(s * 0.8, 0.55, 0);
      post.rotateY(yaw);
      post.translate(x, y, z);
      this.decor.pine.push(post);
    }
    this.decorStats.cheerSigns++;
  }

  // 回 169 (I65 2周目): コース名の 看板 — スタートで コースを 名乗る 札。
  //   板は コース所有の 材質 (nameMat・makeNameSignTexture) なので
  //   merge できず 1 mesh (表示コースで +2: 本描画+GTAO)。柱は pine に。
  addNameSign(x, z, y, yaw = 0) {
    if (!this.nameMat) return;
    const board = boxGeo(2.4, 1.4, 0.12);
    board.translate(0, 1.42, 0);
    board.rotateY(yaw);
    board.translate(x, y, z);
    const mesh = new THREE.Mesh(board, this.nameMat);
    mesh.castShadow = false; mesh.receiveShadow = false;
    this.group.add(mesh);
    for (const s of [-1, 1]) {
      const post = boxGeo(0.12, 1.2, 0.12);
      post.translate(s * 0.9, 0.6, 0);
      post.rotateY(yaw);
      post.translate(x, y, z);
      this.decor.pine.push(post);
    }
    this.decorStats.nameSigns++;
  }

  // 回 169 (I65 2周目): 観客の 影 — 走りを 見守る 光の魂の 暗い シルエット。
  //   円すいの 体 + 頭上の 光球の 代わり (球)。全部 shadow に merge →
  //   draw call は 1。影は 通れる (当たりなし・走り手は 通過)。
  //   高さ/位置の じッタは hash01 (決定的)。
  //   回 199 (I65 3周目): 2 段 上げた —
  //   (1) 腕: h3 < 0.45 の 影は 両腕を 上げる (叫んで いる 姿勢)・
  //       残りは 下ろした 腕。細い 円すい 2 本を shadow に merge。
  //   (2) 灯: 偶数番 (または h4 < 0.35) の 影は 頭上附近に ちいさな
  //       光球を 連れる (光の精霊の 伴走者)。glow (既定 gold・夜は
  //       violet) に merge → bloom が 拾う。draw call は 無変更
  //       (merge 先は 既存)。台帳 crowdLamps に 数える (番人 test-decor)。
  addShadowCrowd(x, z, y, n = 5, spread = 2.6, glow = 'gold') {
    for (let i = 0; i < n; i++) {
      const h1 = hash01(i * 13 + 1), h2 = hash01(i * 29 + 7);
      const h3 = hash01(i * 41 + 13), h4 = hash01(i * 53 + 29);
      const hs = 0.82 + h1 * 0.36;                       // 背の ばらつき
      const px = x + (h1 - 0.5) * 0.7;
      const pz = z + (i - (n - 1) / 2) * (spread / Math.max(1, n - 1)) + (h2 - 0.5) * 0.4;
      const bodyH = 0.85 * hs;
      const body = new THREE.ConeGeometry(0.17, bodyH, 7);
      body.translate(px, y + bodyH / 2, pz);
      this.decor.shadow.push(body);
      const headY = y + bodyH + 0.09;
      const head = new THREE.SphereGeometry(0.105 + h2 * 0.02, 8, 6);
      head.translate(px, headY, pz);
      this.decor.shadow.push(head);
      // 腕 (肩から)。上げる (a=0.7) か 下ろす (a=2.5) — 方向 (s·sin a, cos a)
      //   へ 向けるには rotateZ(-s·a) (course.js の 決定的じッタと 同源)。
      const armY = y + bodyH * 0.66;
      const raised = h3 < 0.45;
      const a = raised ? 0.7 : 2.5;
      for (const s of [-1, 1]) {
        const arm = new THREE.ConeGeometry(0.045, 0.34, 5);
        arm.rotateZ(-s * a);
        arm.translate(px + s * 0.15 + s * Math.sin(a) * 0.17, armY + Math.cos(a) * 0.17, pz);
        this.decor.shadow.push(arm);
      }
      // 灯りの 伴走者 (偶数番は 必ず 1 盏 — 群れごとに 光が 途切れない)
      if (i % 2 === 0 || h4 < 0.35) {
        const lamp = new THREE.SphereGeometry(0.075, 6, 5);
        lamp.translate(px + 0.26, headY + 0.05, pz);
        this.decor[glow].push(lamp);
        this.decorStats.crowdLamps++;
      }
      this.decorStats.shadows++;
    }
  }

  // 道順の waypoint (segs: {x | x0/x1, z0, z1, y} を z の大きい順に)
  // x0→x1 に沿ってよこに寄る坂道もかける (分かれ道の接近に使う)
  // I47: opts.danger = 「近いが危ない道」の しるし — ボットの 頭
  //   (js/bots.js の pickRouteIdx) が 上手さに 合わせて 選ぶ。
  addRoute(segs, opts = {}) {
    const wps = [];
    for (const s of segs) {
      const d = Math.abs(s.z1 - s.z0);
      const n = Math.max(1, Math.round(d / 5));
      const x0 = s.x0 !== undefined ? s.x0 : s.x;
      const x1 = s.x1 !== undefined ? s.x1 : s.x;
      for (let i = 0; i <= n; i++) {
        const f = i / n;
        wps.push({ x: x0 + (x1 - x0) * f, y: s.y, z: s.z0 + (s.z1 - s.z0) * f });
      }
    }
    wps.danger = !!opts.danger;
    this.routes.push(wps);
  }

  addGap(z, x0, x1) { this.gaps.push({ z, x0, x1 }); }

  // I04 3周目: 危ない所の 手前しるし — 障害物ゾーン の 入口の 床に 敷く
  //   さんごいろの 薄い 帯 (幅 w・奥行き 0.5 m)。上面は 道の 縁の 線と
  //   同じ 出っ張り (y+0.035) なので 床に 埋まらない。
  //   危ない色 (さんごいろ) が 床 にも 出る: 障害物 (縞・警告バンド) と
  //   HUD (時間 30 秒以下・びん 下がり・脱落) と 並べて 「床の 手前 しるし」
  //   が 加わった。静的なので decor.warn に merge され mesh は +1 (コースごと)。
  warnBand(x, z, w, y) {
    const g = boxGeo(w, 0.06, 0.5, w / 4, 0.125);
    g.translate(x, y + 0.005, z);
    this.decor.warn.push(g);
  }

  finish() {
    if (this.staticGeos.length) {
      // I27 の 教訓: mergeGeometries は 失敗すると null を 返す。
      // null を Mesh に 渡すと モジュール評価が 止まるので 必ず 確認してから。
      const mergedGeo = BufferGeometryUtils.mergeGeometries(this.staticGeos);
      if (!mergedGeo) console.warn('course: static merge failed — skipping floor mesh');
      else {
        const merged = new THREE.Mesh(mergedGeo, this.mats.road);
        merged.receiveShadow = true;
        merged.castShadow = true;
        this.group.add(merged);
      }
      // I14 後片付け: merge の元 geometry は GPU に上げられないので merge 後すぐ解放
      for (const g of this.staticGeos) g.dispose();
      this.staticGeos.length = 0;
    }
    // 静的な装飾 (門・チェックポイント・柱・housing・垂れ幕・看板・旗) を材質ごとに merge
    for (const key of ['pine', 'wood', 'gold', 'violet', 'banner', 'sign', 'signFork', 'flag', 'warn', 'cheer', 'shadow']) {
      if (!this.decor[key].length) continue;
      const decorGeo = BufferGeometryUtils.mergeGeometries(this.decor[key]);
      if (!decorGeo) console.warn(`course: ${key} merge failed — skipping decor`);
      else {
        const mesh = new THREE.Mesh(decorGeo, this.mats[key]);
        mesh.castShadow = key === 'pine' || key === 'wood';
        mesh.receiveShadow = key === 'pine' || key === 'wood';
        this.group.add(mesh);
      }
      // I14 後片付け: merge の元 geometry を merge 後すぐ解放
      for (const g of this.decor[key]) g.dispose();
      this.decor[key].length = 0;
    }
    // 動く部品を InstancedMesh にまとめる (種類ごとに 1 draw call)
    const mk = (list, geo, mat) => {
      if (!list.length) return null;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.castShadow = true; im.receiveShadow = true;
      im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(im);
      return im;
    };
    this.barsMesh = mk(this.bars, unitBarGeo(), this.mats.hazard);
    if (this.bars.length && this.trailEnabled) {
      // I08 2周目: 掃引の 残像 — 棒の 先の 後ろに 残る 弧の fans (加算合成・さんごいろ)。
      //   回 70: 既定 OFF (上の constructor の コメント)。opts.trail: true で 復活。
      //   速さと 回る向きが 一目で 読める (速い棒ほど 明るい)。
      //   座標は 棒の local 系 (local +x = 物理の 軸)。+x の 先は local -z へ
      //   (φ が 増える 側) 動くので 残像は φ ∈ [-0.95, 0]、-x の 先は φ ∈ [π, π+0.95]。
      const seg = (start) => {
        const g = new THREE.RingGeometry(0.3, 1, 12, 1, start, 0.95);
        g.rotateX(-Math.PI / 2);   // xy 平面 → xz 平面 (φ は -z 方向へ 増える)
        return g;
      };
      const g1 = seg(-0.95), g2 = seg(Math.PI);
      const tg = BufferGeometryUtils.mergeGeometries([g1, g2]);
      g1.dispose(); g2.dispose();
      if (!tg) console.warn('course: trail merge failed — skipping trail');
      else {
        const tm = new THREE.MeshBasicMaterial({
          color: 0xffffff, transparent: true, opacity: 0.5,
          blending: THREE.AdditiveBlending, depthWrite: false,
          side: THREE.DoubleSide, fog: false,
        });
        this.trailMat = tm;   // このコースが所有 → dispose で解放 (wallLightMat と 同じ 流儀)
        this.trailMesh = new THREE.InstancedMesh(tg, tm, this.bars.length);
        this.trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(this.trailMesh);
        // 明るさは |speed| ごとに finish で 1 回だけ 決める (毎フレーム 書き直さない)
        const c = new THREE.Color();
        this.bars.forEach((b, i) => {
          c.copy(PAL.coral).multiplyScalar(0.35 + 0.4 * Math.min(2.0, Math.abs(b.speed)));
          this.trailMesh.setColorAt(i, c);
        });
        this.trailMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      }
    }
    this.wallsMesh = mk(this.walls, unitWallGeo(), this.mats.wall);
    this.moversMesh = mk(this.movers, unitMoverGeo(), this.mats.moving);
    if (this.moversMesh) {
      // I10 3周目: instanceColor を白で初期化 (_updateInstances が毎フレーム書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.movers.length; i++) this.moversMesh.setColorAt(i, white);
      this.moversMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this.tilesMesh = mk(this.tiles, unitTileGeo(), this.mats.tile);
    // I66: 振り石 — 石+吊り棒 (hazard・さんごいろの 縞 = 危ない所の 色) が
    //   1 つの InstancedMesh (1 draw call)。geometry は 最初の石の
    //   len/r から 作る (コース内の 全石で 同じ値 — test-course が 監査)。
    this.stonesMesh = this.swingStones.length
      ? mk(this.swingStones, unitStoneRodGeo(this.swingStones[0].len, this.swingStones[0].r), this.mats.hazard)
      : null;
    // I66 3周目: 泉柱 — 柱本体 (hazard・1 InstancedMesh) + 道の 警告の 輪
    //   (MeshBasic + instanceColor — 壁の バンドと 同じ 流儀、bloom が 拾う)。
    //   輪の 材質は このコースが 所有 (dispose で 解放 — wallLightMat と 同じ)。
    this.pillarsMesh = this.pillars.length
      ? mk(this.pillars, unitPillarGeo(), this.mats.hazard)
      : null;
    if (this.pillars.length) {
      const rg = new THREE.RingGeometry(PILLAR_R + 0.08, PILLAR_R + 0.24, 22);
      rg.rotateX(-Math.PI / 2);
      const rm = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.pillarGlowMat = rm;
      this.pillarGlowMesh = new THREE.InstancedMesh(rg, rm, this.pillars.length);
      this.pillarGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.pillarGlowMesh);
      const dim = new THREE.Color(PAL.coral).multiplyScalar(0.35);
      for (let i = 0; i < this.pillars.length; i++) this.pillarGlowMesh.setColorAt(i, dim);
      this.pillarGlowMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    if (this.wallsMesh) {
      // I20: 壁の instanceColor を白で初期化 (毎フレーム _updateInstances が書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.walls.length; i++) this.wallsMesh.setColorAt(i, white);
      this.wallsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    if (this.walls.length) {
      // I20: 警告バンド — 壁の 出うる 範囲に 敷かれた 薄い さんごいろの 帯。
      //   MeshBasic + instanceColor (1.0 を 超えてよい → bloom が 拾う)。
      //   壁ごとに 1 本 → draw call は 1 (InstancedMesh)。
      const lg = new THREE.BoxGeometry(1, 0.05, 1);
      const lm = new THREE.MeshBasicMaterial({ color: 0xffffff });
      this.wallLightMat = lm;   // I20: このコースが所有 (共有 mats に入らない) → dispose で解放
      // I20 2周目: 壁ごとに 3 分割 (housing 側 → 道真ん中へ 光が sweep する)。
      //   instance を 3 倍に しても draw call は 1 のまま (InstancedMesh)。
      this.wallLightsMesh = new THREE.InstancedMesh(lg, lm, this.walls.length * WALL_BAND_SEG);
      this.wallLightsMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.group.add(this.wallLightsMesh);
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.walls.length * WALL_BAND_SEG; i++) this.wallLightsMesh.setColorAt(i, white);
      this.wallLightsMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      // I20 3周目: housing の 口の 警告枠 — 出る 場所そのもの が 光る。
      //   警告バンド (道の上) とは 違って 「どの 口から 出るか」を housing に
      //   直接 教える。同じ MeshBasic + instanceColor の 流儀 (bloom が 拾う)。
      //   壁ごとに 1 つ → draw call は 1 (InstancedMesh)。
      const mg = unitMouthGeo();
      if (mg) {
        const mm = new THREE.MeshBasicMaterial({ color: 0xffffff });
        this.mouthGlowMat = mm;   // このコースが所有 → dispose で解放 (wallLightMat と 同じ 流儀)
        this.mouthGlowMesh = new THREE.InstancedMesh(mg, mm, this.walls.length);
        this.mouthGlowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.group.add(this.mouthGlowMesh);
        for (let i = 0; i < this.walls.length; i++) this.mouthGlowMesh.setColorAt(i, white);
        this.mouthGlowMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      } else {
        console.warn('course: mouth frame merge failed — skipping mouthGlow');
      }
    }
    if (this.tilesMesh) {
      // I10: instanceColor を白で初期化 (毎フレーム _updateInstances が書き直す)
      const white = new THREE.Color(1, 1, 1);
      for (let i = 0; i < this.tiles.length; i++) this.tilesMesh.setColorAt(i, white);
      this.tilesMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    }
    this._updateInstances();
    this.group.traverse(o => { if (o.isMesh) o.frustumCulled = false; });
  }

  // InstancedMesh の行列を論理状態から作り直す (每フレーム呼ぶ・数十 instance で十分軽い)
  _updateInstances() {
    const o3 = this._o3;
    if (this.barsMesh) {
      this.bars.forEach((b, i) => {
        o3.position.set(b.x, b.y, b.z);
        // I08 2周目: 描きの 向きを 物理の 軸 (sin a, cos a) に 合わせる。
        //   local +x は (cos θ, -sin θ) へ 写る → θ = a - π/2 で 物理の 軸になる。
        //   (旧 rotation.y = a は 物理と 90° ずれて いて、見た目の 棒と 当たりが
        //    直交していた。回 53 で 発見。物理は 無変更・描きだけ 直した。)
        o3.rotation.set(0, b.angle - Math.PI / 2, 0);
        // 単位 geometry は 太さ 0.32 → 太さは scale で变える (I08)
        o3.scale.set(b.len * 2, b.thick / 0.32, b.thick / 0.32);
        o3.updateMatrix();
        this.barsMesh.setMatrixAt(i, o3.matrix);
        if (this.trailMesh) {
          // 残像は 棒と 同じ 向き・同じ 軸で 回す (半径は len)
          o3.scale.set(b.len, 1, b.len);
          o3.updateMatrix();
          this.trailMesh.setMatrixAt(i, o3.matrix);
        }
      });
      this.barsMesh.instanceMatrix.needsUpdate = true;
      if (this.trailMesh) this.trailMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.wallsMesh) {
      this.walls.forEach((w, i) => {
        // I20 2周目: 警告の 間、壁の 端が housing から のぞく (peek)。
        //   描きだけ — 物理の e は 変えない (hitPushWalls の 0.15 閾の 下なので
        //   当たりにも 影響しない)。早い警告 = ゆっくり ぞく / 遅い = 速く 震える。
        const peek = w.warnK
          ? 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(this.time * (w.warnK === 2 ? 23 : 8) + i * 1.7))
          : 0;
        o3.position.set(
          w.side * (w.halfW + 0.35 - w.e - peek) + w.side * WALL_T / 2,
          w.roadY + WALL_H / 2, w.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.wallsMesh.setMatrixAt(i, o3.matrix);
        // I20: 壁の 色 — 早い警告 = ゆっくり 明滅 / 遅い警告 = 速い 明滅 /
        //   出ている間 = さんごいろ 一定 / 引込み = 白
        if (w.warnK === 2) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
          _wallC.copy(WALL_WARN).multiplyScalar(1.1 + 2.1 * blink);
        } else if (w.warnK === 1) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
          _wallC.copy(WALL_WARN).multiplyScalar(0.8 + 1.6 * blink);
        } else if (w.e > 0.05) {
          _wallC.copy(WALL_WARN).multiplyScalar(1.5);
        } else {
          _wallC.copy(WALL_WHITE);
        }
        this.wallsMesh.setColorAt(i, _wallC);
      });
      this.wallsMesh.instanceMatrix.needsUpdate = true;
      if (this.wallsMesh.instanceColor) this.wallsMesh.instanceColor.needsUpdate = true;
    }
    if (this.wallLightsMesh) {
      // I20 2周目: 壁ごとに 3 分割の 帯。警告ウィンドウでは housing 側の
      //   断片から 順に 光る (sweep = 「どっちから 出るか」が 読める)。
      //   後半 (warnK 2) は 全部が 速く 明滅 (「もうすぐ」)。
      const SEG = WALL_BAND_SEG;
      this.walls.forEach((w, i) => {
        const segW = w.reach / SEG;
        for (let k = 0; k < SEG; k++) {
          // k=0 が 壁の housing 側に 近い / k=SEG-1 が 道真ん中 側
          o3.position.set(w.side * (w.halfW - segW * (k + 0.5)), w.roadY + 0.03, w.z);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(Math.max(0.4, segW - 0.12), 1, 1.6);
          o3.updateMatrix();
          this.wallLightsMesh.setMatrixAt(i * SEG + k, o3.matrix);
          let c;
          if (w.warnK === 1) {
            // sweep: 断片 k は warnP ≥ k*0.2 で 灯る (60% までで 全部灯る)
            const lit = w.warnP >= k * 0.2;
            const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
            c = lit ? 1.3 + 1.7 * blink : 0.22;
          } else if (w.warnK === 2) {
            const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
            c = 1.4 + 2.2 * blink;
          } else if (w.e > 0.05) {
            c = 3.0;
          } else {
            c = 0.35;
          }
          _wallC.copy(WALL_WARN).multiplyScalar(c);
          this.wallLightsMesh.setColorAt(i * SEG + k, _wallC);
        }
      });
      this.wallLightsMesh.instanceMatrix.needsUpdate = true;
      if (this.wallLightsMesh.instanceColor) this.wallLightsMesh.instanceColor.needsUpdate = true;
    }
    if (this.mouthGlowMesh) {
      // I20 3周目: 口の 枠が 警告と 同期して 光る —
      //   warnK 1 = warnP に 伴って 徐々 に 明るく (ゆっくり 明滅・「準備」) /
      //   warnK 2 = 速い 明滅・明るい (bloom 阈値 超え・「もうすぐ」) /
      //   出ている間 = 一定の 明るい さんごいろ / 引込み = 暗い (場所の しるし)。
      this.walls.forEach((w, i) => {
        o3.position.set(w.side * (w.halfW + 0.36), w.roadY + 0.9, w.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.mouthGlowMesh.setMatrixAt(i, o3.matrix);
        let c;
        if (w.warnK === 2) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 26 + i * 2.1);
          c = 1.6 + 2.2 * blink;
        } else if (w.warnK === 1) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 10 + i * 2.1);
          c = (0.55 + 1.5 * w.warnP) * (0.7 + 0.5 * blink);
        } else if (w.e > 0.05) {
          c = 2.8;
        } else {
          c = 0.3;
        }
        _wallC.copy(WALL_WARN).multiplyScalar(c);
        this.mouthGlowMesh.setColorAt(i, _wallC);
      });
      this.mouthGlowMesh.instanceMatrix.needsUpdate = true;
      if (this.mouthGlowMesh.instanceColor) this.mouthGlowMesh.instanceColor.needsUpdate = true;
    }
    if (this.stonesMesh) {
      // I66: 石の中心 (bx, by, z) に 置き・rotation.z = angle で
      //   吊り棒が 軸へ 向く (geometry の コメント参照)。scale は 1
      //   (geometry は 実サイズで 出来ている)。
      this.swingStones.forEach((o, i) => {
        o3.position.set(o.bx, o.by, o.z);
        o3.rotation.set(0, 0, o.angle);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.stonesMesh.setMatrixAt(i, o3.matrix);
      });
      this.stonesMesh.instanceMatrix.needsUpdate = true;
    }
    if (this.pillarsMesh) {
      // I66 3周目: 泉柱 — 本体は 底が 道より 2 cm 下 (原点は 底・scale.y で
      //   地面から 伸びる)。下がっている時 は 2 cm の 切り株。
      //   輪は 道の上 (y + 0.03) に 固定 — 色だけ 警告/上昇/安全で 変える。
      this.pillars.forEach((o, i) => {
        o3.position.set(o.x, o.roadY - 0.02, o.z);
        o3.rotation.set(0, 0, 0);
        o3.scale.set(1, (0.02 + o.h) / PILLAR_GEO_H, 1);
        o3.updateMatrix();
        this.pillarsMesh.setMatrixAt(i, o3.matrix);
        o3.position.set(o.x, o.roadY + 0.03, o.z);
        o3.scale.set(1, 1, 1);
        o3.updateMatrix();
        this.pillarGlowMesh.setMatrixAt(i, o3.matrix);
        let c;
        if (o.warnP > 0) {
          const blink = 0.5 + 0.5 * Math.sin(this.time * 22 + i * 1.7);
          c = (1.4 + 2.0 * o.warnP) * (0.6 + 0.5 * blink);
        } else if (o.h > 0.12) {
          c = 2.6;
        } else {
          c = 0.35;
        }
        _pillarC.copy(PILLAR_WARN).multiplyScalar(c);
        this.pillarGlowMesh.setColorAt(i, _pillarC);
      });
      this.pillarsMesh.instanceMatrix.needsUpdate = true;
      this.pillarGlowMesh.instanceMatrix.needsUpdate = true;
      if (this.pillarGlowMesh.instanceColor) this.pillarGlowMesh.instanceColor.needsUpdate = true;
    }
    if (this.moversMesh) {
      this.movers.forEach((p, i) => {
        const m = p.move;
        o3.position.set(
          p.baseX + (m.axis === 'x' ? m.off : 0),
          p.y - ROAD_H / 2,
          p.baseZ + (m.axis === 'z' ? m.off : 0));
        // I10: 動きの方向へ slightly 傾ける (押されて動いている感じ)。
        //   物理の AABB は変えない (見た目のtilt だけ・最大 0.05 rad)
        const tilt = Math.max(-0.05, Math.min(0.05, (m.vel || 0) * 0.02));
        if (m.axis === 'x') o3.rotation.set(0, 0, -tilt);
        else o3.rotation.set(tilt, 0, 0);
        o3.scale.set(p.w, 1, p.d);
        o3.updateMatrix();
        this.moversMesh.setMatrixAt(i, o3.matrix);
        // I10 3周目: 速く運んでいるときだけ少し明るく (転換点 vel≈0 では 暗い)。
        //   「床が 自ら 動かしている」が 明度で 読める (物理は 無変更)。
        const sp = Math.min(1, Math.abs(m.vel || 0) / 2.2);
        _moverC.setScalar(0.94 + 0.2 * sp);
        this.moversMesh.setColorAt(i, _moverC);
      });
      this.moversMesh.instanceMatrix.needsUpdate = true;
      if (this.moversMesh.instanceColor) this.moversMesh.instanceColor.needsUpdate = true;
    }
    if (this.tilesMesh) {
      this.tiles.forEach((p, i) => {
        const tl = p.tile;
        if (tl.state === 'gone') {
          // 見えない間は scale 0 (draw call は減らないが appearance は同じ)
          o3.position.set(0, -9999, 0);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(0, 0, 0);
        } else if (tl.state === 'return') {
          // I10: 現れる — 薄い板が下から上がり、膨らんで元の形になる
          const e = tl.rs;
          o3.position.set(p.baseX, p.baseTopY - 0.2 + tl.fallY, p.baseZ);
          o3.rotation.set(0, 0, 0);
          o3.scale.set(p.w * (0.3 + 0.7 * e), Math.max(0.1, e), p.d * (0.3 + 0.7 * e));
        } else {
          o3.position.set(p.baseX + tl.jx, p.baseTopY - 0.2 + tl.fallY, p.baseZ + tl.jz);
          o3.rotation.set(tl.rotX, 0, tl.rotZ);
          o3.scale.set(p.w, 1, p.d);
        }
        // I10: 色 (shake = さんごいろへ寄せて明滅 / fall = さんごいろ /
        //      return = すみれの閃が白へ溶ける / idle = 白)
        if (tl.state === 'shake') {
          const k = Math.max(0, Math.min(1, 1 - tl.timer / 0.9));
          // I10 3周目: 落ちる 直前に 近づくほど 明滅が 速く 明るく (hot)。
          //   「もうすぐ落ちる」が 色だけで 読める (周波数 20→56 Hz・ピーク 1.45倍)。
          const hz = 20 + 36 * k;
          const flick = 0.86 + (0.10 + 0.12 * k) * Math.sin(this.time * hz + i * 1.7);
          const hot = 1 + 0.45 * Math.max(0, (k - 0.7) / 0.3);
          _tileC.copy(TILE_WHITE).lerp(TILE_WARN, 0.2 + 0.8 * k).multiplyScalar(flick * hot);
        } else if (tl.state === 'fall') {
          _tileC.copy(TILE_WARN);
        } else if (tl.state === 'return') {
          _tileC.copy(TILE_BACK).lerp(TILE_WHITE, tl.rs);
        } else {
          _tileC.copy(TILE_WHITE);
        }
        this.tilesMesh.setColorAt(i, _tileC);
        o3.updateMatrix();
        this.tilesMesh.setMatrixAt(i, o3.matrix);
      });
      this.tilesMesh.instanceMatrix.needsUpdate = true;
      if (this.tilesMesh.instanceColor) this.tilesMesh.instanceColor.needsUpdate = true;
    }
  }

  // I14 後片付け: このコースが所有する geometry (merge 済み本体 + instanced の単位
  // geometry + instance バッファ) を解放して scene から外す。
  // 材質と模様 (texture) は 3 コースで共有なので、全コースを破棄するとき
  // disposeCourseMaterials() でまとめて解放する (二重解放しない)。
  dispose() {
    if (this._disposed) return;
    this._disposed = true;
    this.group.traverse(o => {
      if (!o.isMesh) return;
      if (o.isInstancedMesh) o.dispose();   // instanceMatrix / instanceColor の解放
      o.geometry.dispose();
    });
    // I20: 警告バンドの材質は このコースが所有 (共有 mats 外) なので ここで解放
    if (this.wallLightMat) { this.wallLightMat.dispose(); this.wallLightMat = null; }
    // I20 3周目: 口の 警告枠の 材質も 同じ 流儀
    if (this.mouthGlowMat) { this.mouthGlowMat.dispose(); this.mouthGlowMat = null; }
    // I08 2周目: 掃引の 残像の 材質も このコースが所有
    if (this.trailMat) { this.trailMat.dispose(); this.trailMat = null; }
    // I66 3周目: 泉柱の 警告の 輪の 材質も 同じ 流儀
    if (this.pillarGlowMat) { this.pillarGlowMat.dispose(); this.pillarGlowMat = null; }
    // 回 169 (I65 2周目): コース名の 看板の 材質 (模様つき) —
    //   wallLightMat と 同じ 流儀 (texture slots → material の 順に 解放)。
    for (const m of this.ownMats) {
      for (const key of Object.keys(m)) {
        const v = m[key];
        if (v && v.isTexture) v.dispose();
      }
      m.dispose();
    }
    this.ownMats.length = 0;
    this.nameMat = null;
    this.group.clear();
    if (this.group.parent) this.group.parent.remove(this.group);
    this.staticGeos.length = 0;
    for (const k of ['pine', 'wood', 'gold', 'violet', 'banner', 'sign', 'signFork', 'flag', 'warn', 'cheer', 'shadow']) this.decor[k].length = 0;
    this.platforms.length = 0;
    this.obstacles.length = 0;
    this.checkpoints.length = 0;
    this.routes.length = 0;
    this.gaps.length = 0;
    this.bars.length = 0; this.walls.length = 0;
    this.movers.length = 0; this.tiles.length = 0;
    this.swingStones.length = 0;   // I66
    this.pillars.length = 0;       // I66 3周目
    this.barsMesh = this.wallsMesh = this.moversMesh = this.tilesMesh = null;
    this.stonesMesh = null;   // I66
    this.pillarsMesh = null;   // I66 3周目
    this.pillarGlowMesh = null;   // I66 3周目
    this.wallLightsMesh = null;
    this.mouthGlowMesh = null;
    this.trailMesh = null;
  }

  reset() {
    this.time = 0;
    for (const p of this.platforms) {
      if (p.move) {
        p.move.off = 0; p.move.delta = 0; p.move.vel = 0;
        const hw = p.w / 2, hd = p.d / 2;
        p.x0 = p.baseX - hw; p.x1 = p.baseX + hw;
        p.z0 = p.baseZ - hd; p.z1 = p.baseZ + hd;
      }
      if (p.tile) {
        const tl = p.tile;
        tl.state = 'idle'; tl.timer = 0; tl.vy = 0;
        tl.fallY = 0; tl.rotX = 0; tl.rotZ = 0; tl.jx = 0; tl.jz = 0;
        tl.rs = 1; tl._ev = null;
        tl.sx = 0; tl.sz = 0; tl.vx = 0; tl.vz = 0; tl._dustT = 0;   // I10 3周目
        p.topY = p.baseTopY;
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === 'spinBar') o.angle = o.phase;
      if (o.kind === 'pushWall') { o.e = 0; o.prevE = 0; o.warnK = 0; o.warnP = 0; o._ws = false; o._wt = false; o._ev = null; }
      // I66: 振り石 — t=0 の 姿勢へ 戻す (bx/by/bvx は 次 update で 計算される)
      if (o.kind === 'swingStone') {
        o.angle = o.amp * Math.sin(o.phase);
        o.bx = o.x + Math.sin(o.angle) * o.len;
        o.by = o.y - Math.cos(o.angle) * o.len;
        o.bvx = 0;
      }
      // I66 3周目: 泉柱 — t=0 (u = phase) の 姿勢へ 戻す
      if (o.kind === 'popPillar') {
        o.u = ((o.phase % 1) + 1) % 1;
        o.h = pillarLift(o.u) * PILLAR_H;
        o.warnP = (o.u >= PILLAR_WARN_U && o.u < PILLAR_RISE_U)
          ? (o.u - PILLAR_WARN_U) / (PILLAR_RISE_U - PILLAR_WARN_U) : 0;
      }
    }
    this._updateInstances();
  }

  update(dt) {
    this.time += dt;
    const t = this.time;
    for (const p of this.platforms) {
      if (p.move) {
        const m = p.move;
        const off = m.amp * Math.sin(m.speed * t + m.phase);
        m.delta = off - m.off;
        m.off = off;
        m.vel = m.delta / dt;   // I10: 速さ (tilt と ジャンプ引継ぎで使う)
        if (m.axis === 'x') {
          p.x0 = p.baseX - p.w / 2 + off; p.x1 = p.baseX + p.w / 2 + off;
        } else {
          p.z0 = p.baseZ - p.d / 2 + off; p.z1 = p.baseZ + p.d / 2 + off;
        }
      }
      if (p.tile) {
        const tl = p.tile;
        if (tl.state === 'shake') {
          tl.timer -= dt;
          // I10: 揺れが 強まっていく (k: 0→1) + 小さな回転の揺れ
          const k = Math.max(0, Math.min(1, 1 - tl.timer / 0.9));
          tl.jx = (Math.random() - 0.5) * (0.06 + 0.09 * k);
          tl.jz = (Math.random() - 0.5) * (0.06 + 0.09 * k);
          tl.rotZ = (Math.random() - 0.5) * 0.06 * k;
          // I10 3周目: 揺れているあいだ 継ぎ目から 欠片が 散る (イベント → main.js が 埃)
          tl._dustT -= dt;
          if (tl._dustT <= 0) {
            tl._dustT = 0.22 + Math.random() * 0.12;
            if (!tl._ev) tl._ev = 'dust';
          }
          if (tl.timer <= 0) {
            tl.state = 'fall'; tl.vy = 0; tl.timer = 2.2; tl._ev = 'fell';
            // I10 3周目: 床ごとに 違う 落下姿勢 (回転の速さ + 少し水平に 流れる)
            tl.sx = (1.0 + Math.random() * 1.3) * (Math.random() < 0.5 ? -1 : 1);
            tl.sz = (0.7 + Math.random() * 1.0) * (Math.random() < 0.5 ? -1 : 1);
            tl.vx = (Math.random() - 0.5) * 0.6;
            tl.vz = (Math.random() - 0.5) * 0.6;
          }
        } else if (tl.state === 'fall') {
          tl.vy -= 18 * dt;
          tl.fallY += tl.vy * dt;
          tl.rotX += tl.sx * dt;   // I10 3周目: 床ごとの 回転の速さ
          tl.rotZ += tl.sz * dt;
          tl.jx += tl.vx * dt;     // I10 3周目: 少し 水平に 流れる
          tl.jz += tl.vz * dt;
          tl.timer -= dt;
          p.topY = -999;   // 落ちている間は当たりなし
          if (tl.timer <= 0) { tl.state = 'gone'; tl.timer = 2.0; }
        } else if (tl.state === 'gone') {
          tl.timer -= dt;
          if (tl.timer <= 0) {
            // I10: 戻る — 'return' で 0.4 s かけて現れる (その間も当たりは有的)
            tl.state = 'return'; tl.timer = 0.4;
            tl.rs = 0; tl.fallY = -0.25;
            tl.vy = 0; tl.rotX = 0; tl.rotZ = 0; tl.jx = 0; tl.jz = 0;
            tl.sx = 0; tl.sz = 0; tl.vx = 0; tl.vz = 0; tl._dustT = 0;   // I10 3周目
            p.topY = p.baseTopY;
            tl._ev = 'reform';
          }
        } else if (tl.state === 'return') {
          tl.timer -= dt;
          const s = Math.max(0, Math.min(1, 1 - tl.timer / 0.4));
          tl.rs = s * s * (3 - 2 * s);      // smoothstep
          tl.fallY = -0.25 * (1 - s);
          if (tl.timer <= 0) {
            tl.state = 'idle'; tl.rs = 1; tl.fallY = 0;
            p.topY = p.baseTopY;
          }
        }
      }
    }
    for (const o of this.obstacles) {
      if (o.kind === 'spinBar') {
        o.angle += o.speed * dt;
      } else if (o.kind === 'pushWall') {
        o.prevE = o.e;
        const TAU = Math.PI * 2;
        const th = (TAU * t) / o.period + o.phase;
        const s = Math.sin(th);
        const pulse = Math.max(0, s);
        o.e = o.reach * pulse * pulse;
        // I20: 警告ウィンドウ — 壁が 出始める 直前 (sinが 正に 転ぶ 直前) の
        //   0.75 s (実時間)。角度に 直すため period で 割る。
        //   th mod TAU が (TAU - warnW, TAU) の 間 = 出る直前。
        // I20 2周目: ウィンドウを 2 段階に 分けた —
        //   前半 60% = warnK 1 (早い警告: バンドが housing 側から 道真ん中へ
        //   sweep する = 「どっちから 出るか」が 読める) /
        //   後半 40% = warnK 2 (遅い警告: 速い 明滅 = 「もうすぐ」)。
        //   warnP = 警告の 進行 (0→1)。バンドの sweep と 明滅の 切り替えが 使う。
        // I20 3周目: ウィンドウの 長さ を 壁ごとに 変えた (o.warnDur 0.66〜0.86 s)。
        const warnW = (TAU * o.warnDur) / o.period;
        const m = ((th % TAU) + TAU) % TAU;
        if (m > TAU - warnW) {
          o.warnP = (m - (TAU - warnW)) / warnW;
          o.warnK = o.warnP > 0.6 ? 2 : 1;
        } else {
          o.warnP = 0;
          o.warnK = 0;
        }
        // I20 2周目: 出始めた瞬間の イベント — prevE===0 && e>0 は 1 サイクルに
        //   1回 だけ 立つ。main.js が  consume して 埃と 低い 音 を 出す。
        if (o.prevE === 0 && o.e > 0) o._ev = 'launch';
      } else if (o.kind === 'swingStone') {
        // I66: 振り子 — angle = amp*sin(speed*t + phase)。
        //   石の中心 (bx/by) と x 速度 (bvx) を 持つ — 当たり
        //   (obstacles.js の hitSwingStones) と ボットの 頭 (bots.js) が
        //   直接 読む (両方に 角度を 再計算させない)。
        const th = o.speed * t + o.phase;
        o.angle = o.amp * Math.sin(th);
        o.bx = o.x + Math.sin(o.angle) * o.len;
        o.by = o.y - Math.cos(o.angle) * o.len;
        o.bvx = Math.cos(o.angle) * o.len * o.amp * o.speed * Math.cos(th);
      } else if (o.kind === 'popPillar') {
        // I66 3周目: 泉柱 — サイクル位置 u と 高さ h (0..PILLAR_H)。
        //   warnP は 警告ウィンドウ (u 0.40..0.52) の 進行 (0→1)。
        o.u = ((t / o.period + o.phase) % 1 + 1) % 1;
        o.h = pillarLift(o.u) * PILLAR_H;
        o.warnP = (o.u >= PILLAR_WARN_U && o.u < PILLAR_RISE_U)
          ? (o.u - PILLAR_WARN_U) / (PILLAR_RISE_U - PILLAR_WARN_U) : 0;
      }
    }
    this._updateInstances();
  }
}

// ---------------------------------------------------------------- 3 つのコース

function buildCourse1(mats, opts) {
  // かぜのたすきみち (~146 m): 回る棒 + 動く床
  // I15 2周目: 分かれ道を 左右非対称に。
  // I47: 分かれ道を 「近いが危ない道 / 遠いが安全な道」に —
  //   左 = 近いが危ない: 細い道 (3.0 m) に 速い低い棒 2 本 (近道・跳ぶ タイミングが 必要)。
  //   右 = 遠いが安全: 外側に 張り出す 回り道 (約 7 m 長い) に 高い棒 1 本
  //   (潜るだけ・タイミング 不要)。幅のある道 (3.6〜4.0 m)。
  //   また 高い細路の あとに 見晴らしの広場 (8 m・y=2.4) を 足して
  //   高低差を 「細い → 広い → 降りる」の 三段階に。
  //   高低差は 階段 (0.3 m 刻み) だけで 作る (step-up 物理で ぼのぼの 登れる)。
  const c = new Course(0, 'かぜのたすきみち', mats, opts);
  c.theme = 'dusk';   // 回 123 (I49): 黄昏 — 点検の 写真が 前々と 比べられる 形を 保つ
  c.addRoad(0, 4, -10, 10, 0);                      // スタート (幅のある道・門の柱も乗る幅)
  c.addRoad(0, -10, -34, 6, 0);                     // 棒ゾーン 1
  // I08: 高さ・向き・速さの違う棒を混ぜる。
  //   低い棒 (0.55 m) は ジャンプで越えられ、高い棒 (1.7 m) は 走って潜り抜ける
  c.warnBand(0, -13.5, 6, 0);                                 // 棒ゾーン 1 の 入口 (I04 3周目)
  c.addSpinBar(0, -16, 0, 2.6, 1.6, 0);                       // 低い・遅い (導入)
  // I08 2周目: 二段の棒 — 1 本の 柱に 低い棒と 高い棒が 逆向きに 乗る。
  //   低い棒は 跳び、高い棒は 潜る。「跳ぶ → 潜る」の リズムが 1 箇所に 詰まる。
  //   柱は 高い棒の 方 (低い棒の 下端まで 届く) を 作らせ、低い棒は noPost。
  c.addSpinBar(0, -22, 0, 2.4, 1.9, 0.6, { noPost: true });   // 低い (跳べる)
  c.addSpinBar(0, -22, 0, 2.8, -1.3, 2.2, { height: 1.7, noMark: true }); // 高い (潜る)・逆向き・同柱
  c.addSpinBar(0, -28, 0, 3.0, -2.4, 1.2);                    // 低い・速い・逆向き
  c.addGap(-34, -3, 3);
  // 動く床の橋 (3 枚、左右に動く)
  // 回 91: 橋の 入口に 手前しるし (I04 の 決まり「障害物ゾーン 入口」を
  //   動く床に まで 及ぼす — 番人 test-palette-usage が 数えて いる)。
  //   (縁 -34 の 手前 — 床の 上で 帯が 浮かない 位置)
  c.warnBand(0, -33.5, 6, 0);
  c.addMoving(0, -39.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 0);
  c.addMoving(0, -45.0, 4.0, 3.6, 0, 'x', 1.2, 1.3, 2.1);
  c.addMoving(0, -51.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 4.2);
  c.addGap(-41.3, -2, 2);
  c.addGap(-46.8, -2, 2);
  c.addRoad(0, -53, -59, 6, 0);                     // 分かれ道の 接近 (幅のある道)
  // 分かれ道 (I47: 近いが危ない vs 遠いが安全)。真ん中 (-1.2 〜 0.8) は
  //   雲の海 — 外れたら 落ちる (奈落)。车道は 接近道と 2 m 重ねて 続ける。
  // 回 91: 分かれ道の 棒ゾーン 入口にも 手前しるし (左右の 车道の 手前)。
  c.warnBand(0, -55.5, 6, 0);
  c.addSign(2.2, -54.6, 0, true, -0.3);            // I47: 分かれ道の 看板 (左右の 矢印)
  c.addForkLights(-56.5, 0, -2.7, 2.8);            // I47 2周目: 車線灯 (左=危ない・右=安全)
  // 左 = 近いが危ない (近道): 細い道 + 速い低い棒 2 本 (跳ぶ タイミングが 必要)
  c.addRoad(-2.7, -57, -84, 3.0, 0);
  c.addSpinBar(-2.7, -66, 0, 2.0, 2.0, 0.4);                  // 左: 低い・速い (跳べる)
  c.addSpinBar(-2.7, -76, 0, 2.2, -2.6, 1.2);                 // 左: 低い・最速・逆向き
  // 右 = 遠いが安全 (回り道): 外側に 張り出す (x 2.8 → 5.4 → 2.8・約 7 m 長い)。
  //   角は 2 m 重ねて 歩く 継ぎ目なし。障害は 高い棒 1 本だけ (潜るだけ・
  //   タイミング 不要 — 跳ばない 限り 当たらない)。幅 3.6〜4.0 m。
  c.addRoad(2.8, -57, -65, 4.0, 0);
  c.addRoad(5.4, -63, -76, 3.6, 0);
  c.addRoad(2.8, -74, -84, 4.0, 0);
  c.addSpinBar(5.4, -69.5, 0, 2.0, -1.6, 2.0, { height: 1.7 }); // 右: 高い (潜る)
  c.addRoad(0, -84, -92, 10, 0);                   // 合流 (幅のある広場)
  c.addStairs(0, -92, -104, 5, 0, 2.4, 8);          // 昇り段 (高低差)
  c.addRoad(0, -104, -116, 3.4, 2.4);               // 高い細路 (細い道)
  c.warnBand(0, -107.5, 3.4, 2.4);             // 高い細路の 入口 (I04 3周目)
  c.addSpinBar(0, -110, 2.4, 1.8, 1.8, 0.8);        // 高い細路の 低い棒 (跳べる)
  c.addRoad(0, -116, -124, 8, 2.4);                 // 見晴らしの広場 (I15 2周目)
  c.addStairs(0, -124, -134, 5, 2.4, 0, 8);         // 降り段
  c.addRoad(0, -134, -146, 9, 0);                   // (旧 ゴールへ — I61 で 中盤の 直線に)
  // I61 (回 135): 後半 — ボットの 先頭が 60〜100 s で ゴールする 長さに のばす。
  //   旧「ゴールへ」の 先 (-146) から 雲の海に 後半を 延ばす —
  //   動く床の橋 → 回る棒の路地 → 昇り段+高い細路+広場 → 動く床の橋 2 →
  //   降り段 → 最後の直線 (低い棒 2 本) → ゴール門 (新しい 端 へ 動く)。
  //   前半は 1 字も 変えない (点検の 写真が 前々と 比べられる 形を 保つ)。
  c.addRoad(0, -146, -158, 9, 0);                   // 続きの直線
  // 動く床の橋 1 (奈落の上 — 前半の -39 の橋と 同じ形)
  c.warnBand(0, -157.5, 6, 0);
  c.addGap(-158, -2, 2);
  c.addMoving(0, -163.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 0);
  c.addMoving(0, -169.0, 4.0, 3.6, 0, 'x', 1.2, 1.3, 2.1);
  c.addMoving(0, -175.5, 4.0, 3.6, 0, 'x', 1.2, 1.3, 4.2);
  c.addGap(-165.3, -2, 2);
  c.addGap(-170.8, -2, 2);
  c.addRoad(0, -177, -186, 6, 0);                   // 橋の着地
  // 回る棒の路地 1 (低い・高い・低い速い)
  c.addRoad(0, -186, -212, 6, 0);
  c.warnBand(0, -189.5, 6, 0);
  c.addSpinBar(0, -192, 0, 2.4, 1.8, 0.3);          // 低い (跳べる ∧)
  c.addSpinBar(0, -199, 0, 2.6, -1.5, 1.9, { height: 1.7 }); // 高い (潜る ∨)
  c.addSpinBar(0, -206, 0, 2.2, -2.5, 0.9);         // 低い・速い・逆向き
  // 昇り段 + 高い細路 + 見晴らしの広場 (前半の エコー)
  c.addStairs(0, -212, -224, 5, 0, 2.4, 8);
  c.addRoad(0, -224, -238, 3.4, 2.4);
  c.warnBand(0, -227.5, 3.4, 2.4);
  c.addSpinBar(0, -231, 2.4, 1.8, 1.9, 0.6);        // 細路の低い棒 (跳べる)
  c.addRoad(0, -238, -248, 8, 2.4);                 // 広場
  // 動く床の橋 2 (広場から — 橋 1 と 同じ形・y 2.4)
  c.warnBand(0, -247.5, 6, 2.4);
  c.addGap(-248, -2, 2);
  c.addMoving(0, -253.5, 4.0, 3.6, 2.4, 'x', 1.2, 1.4, 1.0);
  c.addMoving(0, -259.0, 4.0, 3.6, 2.4, 'x', 1.2, 1.4, 3.5);
  c.addMoving(0, -264.5, 4.0, 3.6, 2.4, 'x', 1.2, 1.4, 6.0);
  c.addGap(-255.3, -2, 2);
  c.addGap(-260.8, -2, 2);
  c.addRoad(0, -266, -274, 6, 2.4);                 // 橋の着地
  // 降り段 + 最後の直線 (低い棒 2 本)
  c.addStairs(0, -274, -286, 5, 2.4, 0, 8);
  c.addRoad(0, -286, -372, 9, 0);                   // ゴールへ (門の柱も乗る幅)
  c.addSpinBar(0, -292, 0, 2.6, 1.6, 0.5);          // 低い (跳べる)
  c.addSpinBar(0, -300, 0, 2.4, -2.0, 2.4);         // 低い・逆向き
  // I66 (回 140): 振り石 — 枠から吊る 石が 横に 揺れる。
  //   幅のある 直線 (-286〜-372・幅 9 m) に 置く: 石の 扫引 (x ±2.65)
  //   の 外に 各 1.8 m の 余白が 残るので はじかれても 縁から 落ちにくい。
  //   棒 -300 から 12 m・棒 -326 から 14 m・cp -340 から 6 m (重ならない)。
  c.warnBand(0, -309.5, 9, 0);
  c.addSwingStone(0, -312, 0, { speed: 1.25, phase: 0.4 });
  c.addSwingStone(0, -334, 0, { speed: 1.45, phase: 2.2, amp: 0.9 });
  // I66 3周目 (回 200): 泉柱 — 道から 周期で 突き出す 石の柱 (3 本 1 グループ)。
  //   直線 (-286..-372・幅 9 m) の z=-358: 棒 -350 から 8 m・cp -366 から 8 m・
  //   石 -334 から 24 m (重ならない)。warnBand が ゾーンの 入口を 示す。
  c.warnBand(0, -354.5, 9, 0);
  c.addPopPillarGroup(0, -358, 0, { period: 3.4, phase: 0.15 });
  c.addSpinBar(0, -326, 0, 2.6, 1.7, 0.4);          // I61b: 低い (跳べる)
  c.addSpinBar(0, -350, 0, 2.4, -2.0, 2.2);         // I61b: 低い・逆向き
  // I61c (回 165): ゴール直線を さらに 30 m 延ばす — リーダーを 8 seed で
  //   測ると 59.3 s (機能窓 60..100 の 下端より 速い) だった。I61b と
  //   同じ 手口: 直線 (幅 9 m) に 低い棒 3本 の ゾーンを 足して
  //   ゴール門を 奥へ 動かす。前半は 1 字も 変えない (点検の 写真が
  //   前々と 比べられる 形を 保つ)。
  c.addRoad(0, -372, -402, 9, 0);                 // I61c: 直線の 続き
  c.warnBand(0, -375.5, 9, 0);                    // I61c: 棒の ゾーンの 入口
  c.addSpinBar(0, -378, 0, 2.6, 1.7, 0.4);        // I61c: 低い (跳べる)
  c.addSpinBar(0, -386, 0, 2.4, -2.0, 2.4);       // I61c: 低い・逆向き
  c.addSpinBar(0, -394, 0, 2.2, 2.5, 0.9);        // I61c: 低い・速い・逆向き
  // チェックポイントは とびの縁から 2 m 以上後ろ (I03 の 不変条件)・
  //   棒の 軸から 1.5 m 以上 (I33)。z 降順のまま 後ろに 足す。
  c.addCheckpoint(0, 0, -12, 6);
  c.addCheckpoint(0, 0, -32, 6);
  c.addCheckpoint(0, 0, -55, 6);
  c.addCheckpoint(0, 0, -86, 6);
  c.addCheckpoint(0, 2.4, -119, 8);                // 見晴らしの広場の真ん中
  c.addCheckpoint(0, 0, -180, 6);                  // I61: 橋 1 の 着地
  c.addCheckpoint(0, 2.4, -243, 8);                // I61: 後半の 広場の真ん中
  c.addCheckpoint(0, 0, -289, 6);                  // I61: 降り段のした (棒 -292 から 3 m)
  c.addCheckpoint(0, 0, -340, 6);                  // I61b: 長い直線の途中
  c.addCheckpoint(0, 0, -366, 6);                  // I61c: 直線の奥 (棒 -350 から 16 m・棒 -378 から 12 m)
  c.addGate(2, 8, 0, false);
  c.goalZ = -398;                                  // I61c: ゴールを 30 m 奥へ
  c.addGate(-400, 7, 0, true);                     // I61c: ゴール門も 奥へ
  c.length = 402;                                  // I61c: 372 → 402 m
  // --- 回 169 (I65 2周目): コース装飾 (黄昏 — きんいろの 明かりの柱) ---
  //   名前の札 (スタート) + 明かりの柱 (広場×2・直線) + 垂れ幕 (ゴール手前)
  //   + 旗 (広場の入口) + 応援の札 (広場・直線) + 観客の影 (広場・直線)。
  //   全部 既存の merge 先 (pine/gold/flag/cheer/shadow) にはいるので
  //   draw call は +3 だけ (cheer/shadow/名前の札の板)。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.9, -6, 0); c.addLantern(5.9, -6, 0);             // スタート
  c.addLantern(-4.9, -120, 2.4); c.addLantern(4.9, -120, 2.4);     // 見晴らしの広場
  c.addLantern(-4.9, -243, 2.4); c.addLantern(4.9, -243, 2.4);     // 後半の広場
  c.addLantern(-5.6, -313, 0); c.addLantern(5.6, -313, 0);         // 最後の直線
  c.addLantern(-5.6, -345, 0); c.addLantern(5.6, -345, 0);
  c.addLantern(-5.5, -392, 0); c.addLantern(5.5, -392, 0);         // ゴール手前 (垂れ幕の柱)
  c.addLantern(-5.6, -329, 0); c.addLantern(5.6, -329, 0);         // 回 199: 直線の途中 (リズム)
  c.addPennants(-5.5, -392, 2.78, 5.5, -392, 0.42, 11);            // 垂れ幕 (ゴール手前)
  c.addPennants(-4.9, -120, 5.18, 4.9, -120, 0.42, 11);            // 回 199: 垂れ幕 (見晴らしの広場)
  c.addFlag(-3.4, -117.5, 2.4, -1, 0.25);          // 広場の入口の旗
  c.addFlag(3.4, -117.5, 2.4, 1, -0.25);
  c.addFlag(-3.4, -122.5, 2.4, -1, 0.35);
  c.addFlag(3.4, -122.5, 2.4, 1, -0.35);
  c.addFlag(-3.9, -288, 0, -1, 0.2);               // 最後の直線の入口
  c.addFlag(3.9, -288, 0, 1, -0.2);
  c.addFlag(-4.9, -245.5, 2.4, -1, 0.3);           // 回 199: 後半の広場の旗
  c.addFlag(4.9, -245.5, 2.4, 1, -0.3);
  c.addCheerSign(3.2, -120, 2.4, -0.35);           // 応援の札 (広場)
  c.addCheerSign(4.1, -330, 0, -0.3);              // 応援の札 (直線)
  c.addShadowCrowd(-3.0, -120, 2.4, 5, 2.8);       // 観客の影 (広場)
  c.addShadowCrowd(3.6, -352, 0, 6, 4.0);          // 観客の影 (最後の直線)
  // 2 系統のルート (分かれ道): 接近区間で x0→x1 に よこへ寄ってから 车道に 入る。
  // I47: 左 = 近いが危ない (danger) / 右 = 遠いが安全 (外側に 張り出す 回り道)。
  c.addRoute([
    { x: 0, z0: 0, z1: -34, y: 0 }, { x: 0, z0: -36, z1: -53, y: 0 },
    { x0: 0, x1: -2.7, z0: -54, z1: -58, y: 0 }, { x: -2.7, z0: -58, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -92, y: 0 }, { x: 0, z0: -92, z1: -104, y: 1.2 },
    { x: 0, z0: -104, z1: -116, y: 2.4 }, { x: 0, z0: -116, z1: -124, y: 2.4 },
    { x: 0, z0: -124, z1: -134, y: 1.2 }, { x: 0, z0: -134, z1: -212, y: 0 },
    { x: 0, z0: -212, z1: -224, y: 1.2 }, { x: 0, z0: -224, z1: -274, y: 2.4 },
    { x: 0, z0: -274, z1: -286, y: 1.2 }, { x: 0, z0: -286, z1: -402, y: 0 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -34, y: 0 }, { x: 0, z0: -36, z1: -53, y: 0 },
    { x0: 0, x1: 2.8, z0: -54, z1: -58, y: 0 }, { x: 2.8, z0: -58, z1: -63, y: 0 },
    { x0: 2.8, x1: 5.4, z0: -63, z1: -66, y: 0 }, { x: 5.4, z0: -66, z1: -74, y: 0 },
    { x0: 5.4, x1: 2.8, z0: -74, z1: -77, y: 0 }, { x: 2.8, z0: -77, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -92, y: 0 }, { x: 0, z0: -92, z1: -104, y: 1.2 },
    { x: 0, z0: -104, z1: -116, y: 2.4 }, { x: 0, z0: -116, z1: -124, y: 2.4 },
    { x: 0, z0: -124, z1: -134, y: 1.2 }, { x: 0, z0: -134, z1: -212, y: 0 },
    { x: 0, z0: -212, z1: -224, y: 1.2 }, { x: 0, z0: -224, z1: -274, y: 2.4 },
    { x: 0, z0: -274, z1: -286, y: 1.2 }, { x: 0, z0: -286, z1: -402, y: 0 },
  ]);
  c.finish();
  return c;
}

function buildCourse2(mats, opts) {
  // きえるとびいし (~158 m): 落ちる床 + 回る棒 (分かれ道つき)
  // I15 2周目: 上の道を 「幅のある道 → 細い道 → 見晴らしの広場 → 細い道 →
  //   ゴールへ」の リズムに。広場に チェックポイントを 1 つ 足して
  //   高低差の 上で ひと息 つく 場所を 作った。
  const c = new Course(1, 'きえるとびいし', mats, opts);
  c.theme = 'morning';   // 回 123 (I49): 朝 — 明るい 舞台 (落ちる橋が 読みやすい)
  c.addRoad(0, 4, -14, 10, 0);
  // 落ちる床の橋 1 (まっすぐ・5 枚)
  c.warnBand(0, -13.0, 4.6, 0);                // 落ちる床の 橋 1 の 入口 (I04 3周目)
  for (let i = 0; i < 5; i++) c.addTile(0, -18 - i * 5.4, 3.8, 3.8, 0);
  c.addGap(-14, -1.6, 1.6);
  c.addGap(-19.9, -1.6, 1.6);
  c.addGap(-25.3, -1.6, 1.6);
  c.addGap(-30.7, -1.6, 1.6);
  c.addGap(-36.1, -1.6, 1.6);
  c.addRoad(0, -41.5, -48, 6, 0);                   // 休憩道
  // 分かれ道 (I47: 近いが危ない vs 遠いが安全)
  //   左 = 近いが危ない: 落ちる床 (とび + 乗ると 0.9 s で 落ちる)。
  //   右 = 遠いが安全: 外側に 張り出す solid の 回り道
  //   (x 2.6 → 5.2 → 2.6・約 6 m 長い・障害物なし・角は 2 m 重ねて 継ぎ目なし)。
  c.warnBand(0, -46.5, 6, 0);                  // 分かれ道の 落ちる床の 入口 (I04 3周目)
  c.addSign(2.2, -45.6, 0, true, 0.25);        // I47: 分かれ道の 看板 (左右の 矢印)
  c.addForkLights(-47.5, 0, -2.6, 2.6);        // I47 2周目: 車線灯 (左=危ない・右=安全)
  for (let i = 0; i < 5; i++) {                // 左: 落ちる床 (危ない)
    c.addTile(-2.6, -52 - i * 5.4, 3.4, 3.4, 0);
  }
  c.addGap(-48, -4.1, -1.1);
  for (let i = 0; i < 4; i++) {
    const z = -53.7 - i * 5.4;
    c.addGap(z, -4.1, -1.1);
  }
  // 右: solid の 回り道 (安全)
  c.addRoad(2.6, -48, -56, 3.6, 0);
  c.addRoad(5.2, -54, -68, 3.6, 0);
  c.addRoad(2.6, -66, -75, 3.6, 0);
  c.addRoad(0, -75, -84, 8, 0);                     // 合流
  // 回る棒の路地 (I08: 高さ・向き・速さ・太さを混ぜる)
  c.addRoad(0, -84, -112, 5, 0);
  c.warnBand(0, -87.5, 5, 0);                  // 回る棒の 路地の 入口 (I04 3周目)
  c.addSpinBar(0, -90, 0, 2.4, 2.2, 0);                          // 低い・速い
  c.addSpinBar(0, -98, 0, 2.6, -1.6, 1.4, { height: 1.7 });     // 高い (潜り抜ける)
  c.addSpinBar(0, -106, 0, 2.2, -2.7, 2.8, { thick: 0.44 });    // 低い・最速・太い
  // 昇り段 (階段)
  c.addStairs(0, -112, -126.4, 5, 0, 3.6, 12);
  // I15: 上の道を 幅のある道 → 細い道 → 広場 → 細い道 → ゴールへ に 分ける。
  //   棒は 幅のある方の区間に 置く (細い高い道では はじかれたら 落ちるため)。
  //   細い道 (3.4 m) は 障害物のない「ひと息」の区間に する。
  c.addRoad(0, -126, -134, 6, 3.6);                 // 上の道 (幅)
  c.warnBand(0, -127.5, 6, 3.6);               // 上の道の 棒の 入口 (I04 3周目)
  c.addSpinBar(0, -130, 3.6, 2.0, 1.5, 0.5);        // 上の道の 低い棒 (跳べる)
  c.addRoad(0, -134, -139, 3.4, 3.6);               // 上の細路 1 (細い道)
  c.addRoad(0, -139, -146, 8.5, 3.6);               // 見晴らしの広場 (I15 2周目)
  c.addRoad(0, -146, -151, 3.4, 3.6);               // 上の細路 2 (細い道)
  c.addRoad(0, -151, -158, 9, 3.6);                 // (旧 ゴールへ — I61 で 中盤の 道に)
  // I61 (回 135): 後半 — 先頭 60〜100 s の 長さに のばす。
  //   落ちる床の橋 → 回る棒の路地 → 降り段 → 落ちる床の橋 2 →
  //   回る棒の路地 2 → 昇り段+細路+広場 → 降り段 → 最後の直線。
  c.addRoad(0, -158, -170, 9, 3.6);                 // 続きの道
  // I61b: 落ちる床の橋 を 直線+低い棒に (落下を 減らす — 16人締切りのため)
  c.addRoad(0, -170, -197.5, 6, 3.6);               // I61b: 直線 (落下減)
  c.warnBand(0, -173.5, 6, 3.6);
  c.addSpinBar(0, -176, 3.6, 2.4, 1.9, 0.3);        // 低い (跳べる)
  c.addSpinBar(0, -185, 3.6, 2.6, -1.6, 2.0, { height: 1.7 }); // 高い (潜る)
  c.addRoad(0, -197.5, -206, 6, 3.6);               // 続きの道
  // 回る棒の路地 1
  c.addRoad(0, -206, -232, 6, 3.6);
  c.warnBand(0, -209.5, 6, 3.6);
  c.addSpinBar(0, -212, 3.6, 2.2, 2.4, 0.7);        // 低い・速い
  c.addSpinBar(0, -219, 3.6, 2.6, -1.6, 2.2, { height: 1.7 }); // 高い (潜る)
  c.addSpinBar(0, -226, 3.6, 2.4, -2.2, 1.5);       // 低い・逆向き
  // 降り段 + 低い 広場
  c.addStairs(0, -232, -246.4, 5, 3.6, 0, 12);
  c.addRoad(0, -246, -258, 8, 0);
  // I61b: 落ちる床の橋 2 を 直線 + 低い棒に (落下を 減らす — 16人締切り)
  c.addRoad(0, -258, -280, 6, 0);
  c.warnBand(0, -261.5, 6, 0);
  c.addSpinBar(0, -264, 0, 2.4, 1.9, 0.3);          // 低い (跳べる)
  c.addSpinBar(0, -273, 0, 2.6, -1.6, 2.0, { height: 1.7 }); // 高い (潜る)
  c.addRoad(0, -280, -290, 6, 0);                   // 路地 2 への 続き
  // 回る棒の路地 2
  c.addRoad(0, -290, -316, 6, 0);
  c.warnBand(0, -293.5, 6, 0);
  c.addSpinBar(0, -296, 0, 2.4, 1.9, 0.2);          // 低い
  c.addSpinBar(0, -303, 0, 2.8, -1.4, 1.8, { height: 1.7 }); // 高い (潜る)
  c.addSpinBar(0, -310, 0, 2.2, -2.6, 3.0);         // 低い・最速・逆向き
  // 昇り段 + 細路 + 広場 + 降り段 (高低差の リズム)
  c.addStairs(0, -316, -328, 5, 0, 2.4, 8);
  c.addRoad(0, -328, -340, 3.4, 2.4);
  c.warnBand(0, -331.5, 3.4, 2.4);
  c.addSpinBar(0, -334, 2.4, 1.8, 1.8, 0.9);        // 細路の低い棒 (跳べる)
  c.addRoad(0, -340, -350, 8, 2.4);                 // 広場
  c.addStairs(0, -350, -362, 5, 2.4, 0, 8);
  c.addRoad(0, -362, -408, 9, 0);                   // ゴールへ (門の柱も乗る幅)
  c.addSpinBar(0, -368, 0, 2.6, 1.7, 0.4);          // 最後の低い棒 (跳べる)
  c.addSpinBar(0, -392, 0, 2.4, -2.0, 2.2);         // I61b: 低い・逆向き
  // チェックポイントは とびの縁から 2 m 以上後ろに:
  // 縁すぐだと リスポーン (速度 0) ですぐ とび window が開き、
  // 立ちどまり とび で 穴に落ちる ループ になる (I03 で発見)
  c.addCheckpoint(0, 0, -12, 8);
  c.addCheckpoint(0, 0, -44, 6);
  c.addCheckpoint(0, 0, -75, 8);
  c.addCheckpoint(0, 0, -112, 5);
  c.addCheckpoint(0, 3.6, -126, 6);
  c.addCheckpoint(0, 3.6, -142.5, 8);               // 見晴らしの広場の真ん中 (I15 2周目)
  c.addCheckpoint(0, 3.6, -200, 6);                 // I61: 橋 1 の 着地
  c.addCheckpoint(0, 0, -252, 8);                   // I61: 低い広場の真ん中
  c.addCheckpoint(0, 0, -306, 6);                   // I61: 路地 2 の途中 (棒 -303 から 3 m)
  c.addCheckpoint(0, 2.4, -345, 8);                 // I61: 後半の広場の真ん中
  c.addGate(2, 8, 0, false);
  c.goalZ = -404;
  c.addGate(-406, 7, 0, true);
  c.length = 408;
  // --- 回 169 (I65 2周目): コース装飾 (朝 — きんいろの 明かりの柱) ---
  //   名前の札 + 明かりの柱 (広場×3・直線) + 垂れ幕 (ゴール手前)
  //   + 旗 (広場の入口) + 応援の札 (広場×2) + 観客の影 (広場×2・朝は少なめ)。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.0, -142.5, 3.6); c.addLantern(5.0, -142.5, 3.6); // 見晴らしの広場
  c.addLantern(-4.9, -252, 0); c.addLantern(4.9, -252, 0);         // 低い広場
  c.addLantern(-4.9, -345, 2.4); c.addLantern(4.9, -345, 2.4);     // 後半の広場
  c.addLantern(-5.6, -376, 0); c.addLantern(5.6, -376, 0);         // 最後の直線
  c.addLantern(-5.5, -398, 0); c.addLantern(5.5, -398, 0);         // ゴール手前 (垂れ幕の柱)
  c.addLantern(-5.6, -387, 0); c.addLantern(5.6, -387, 0);         // 回 199: 直線の途中 (リズム)
  c.addPennants(-5.5, -398, 2.78, 5.5, -398, 0.42, 11);            // 垂れ幕 (ゴール手前)
  c.addPennants(-5.0, -142.5, 6.38, 5.0, -142.5, 0.42, 11);        // 回 199: 垂れ幕 (見晴らしの広場)
  c.addFlag(-3.5, -140, 3.6, -1, 0.25);            // 上の広場の旗
  c.addFlag(3.5, -140, 3.6, 1, -0.25);
  c.addFlag(-3.4, -250, 0, -1, 0.25);              // 低い広場の旗
  c.addFlag(3.4, -250, 0, 1, -0.25);
  c.addFlag(-3.4, -343, 2.4, -1, 0.25);            // 後半の広場の旗
  c.addFlag(3.4, -343, 2.4, 1, -0.25);
  c.addFlag(-4.9, -254.5, 0, -1, 0.3);             // 回 199: 低い広場の旗
  c.addFlag(4.9, -254.5, 0, 1, -0.3);
  c.addCheerSign(3.3, -142.5, 3.6, -0.35);         // 応援の札 (上の広場)
  c.addCheerSign(-3.3, -252, 0, 0.35);             // 応援の札 (低い広場)
  c.addShadowCrowd(-3.2, -142.5, 3.6, 5, 2.8);     // 観客の影 (上の広場)
  c.addShadowCrowd(3.2, -252, 0, 4, 2.4);          // 観客の影 (低い広場)
  // 2 系統のルート (分かれ道)
  // I47: 左 = 近いが危ない (danger・落ちる床) / 右 = 遠いが安全 (solid の 回り道)
  c.addRoute([
    { x: 0, z0: 0, z1: -14, y: 0 }, { x: 0, z0: -16, z1: -41, y: 0 },
    { x0: 0, x1: -2.6, z0: -42, z1: -47, y: 0 }, { x: -2.6, z0: -48, z1: -74, y: 0 },
    { x: 0, z0: -76, z1: -112, y: 0 }, { x: 0, z0: -112, z1: -126, y: 1.8 },
    { x: 0, z0: -126, z1: -232, y: 3.6 }, { x: 0, z0: -232, z1: -246, y: 1.8 },
    { x: 0, z0: -246, z1: -316, y: 0 }, { x: 0, z0: -316, z1: -328, y: 1.2 },
    { x: 0, z0: -328, z1: -350, y: 2.4 }, { x: 0, z0: -350, z1: -362, y: 1.2 },
    { x: 0, z0: -362, z1: -408, y: 0 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -14, y: 0 }, { x: 0, z0: -16, z1: -41, y: 0 },
    { x0: 0, x1: 2.6, z0: -42, z1: -47, y: 0 }, { x: 2.6, z0: -48, z1: -54, y: 0 },
    { x0: 2.6, x1: 5.2, z0: -54, z1: -57, y: 0 }, { x: 5.2, z0: -57, z1: -65, y: 0 },
    { x0: 5.2, x1: 2.6, z0: -65, z1: -68, y: 0 }, { x: 2.6, z0: -68, z1: -75, y: 0 },
    { x: 0, z0: -76, z1: -112, y: 0 }, { x: 0, z0: -112, z1: -126, y: 1.8 },
    { x: 0, z0: -126, z1: -232, y: 3.6 }, { x: 0, z0: -232, z1: -246, y: 1.8 },
    { x: 0, z0: -246, z1: -316, y: 0 }, { x: 0, z0: -316, z1: -328, y: 1.2 },
    { x: 0, z0: -328, z1: -350, y: 2.4 }, { x: 0, z0: -350, z1: -362, y: 1.2 },
    { x: 0, z0: -362, z1: -408, y: 0 },
  ]);
  c.finish();
  return c;
}

function buildCourse3(mats, opts) {
  // おしだすろうか (~196 m): 決勝コース — 4 種類すべての障害物 + 山場
  // I15 2周目: 回廊 2 を 4 m 圧縮して 余白を作り、ゴール手前に
  //   昇り段 (3.6 → 4.8) を 足した — ゴール門が 高い 台地に 立つ。
  //   「遠くから見えるゴール」の 形を 一段 強くした。
  // I33: ゴール手前に 一番の 山場 を 作った —
  //   (1) 落ちる床の 広場 (4 行 × 3 列・全幅が 落ちる床。安全的な 縁は ない)
  //   (2) 大きな 回る棒 (len 5.0・遅い・太い) の 広場 — 昇り段の 直前。
  //   これで obstacleKinds が 4 種類すべて になる (決勝の 特別感)。
  // I33 2周目: 山場を 「最後の 舞台」に 一段 上げた —
  //   twin の 大きな 回る棒 (逆向きに 2 本・はさみ打つ) +
  //   光の 観客席 4 席 + 入口の 看板と旗 + 広場の 真上の 光の輪。
  //   障害物 4 種類 + 山場 + 演出 = 決勝コース の 特別感。
  const c = new Course(2, 'おしだすろうか', mats, opts);
  c.theme = 'night';   // 回 123 (I49): 夜 — 決勝の 締まり (光る物が 主役)
  c.addRoad(0, 4, -10, 10, 0);
  // 回廊 1 (両側から壁)
  c.addRoad(0, -12, -42, 6.4, 0);
  // スタート道と回廊の間の 2 m の穴 (とびこえる隙間として登録)
  c.addGap(-10, -3.2, 3.2);
  // I20: 出る間隔を 壁ごとに ずらした (period も phase も 全部の壁で 異なる)。
  //   昔は 対の壁が 逆向き (phase + π) で 同期していたが、0.2〜0.5 s ずつ
  //   ずれさせて 「片方 → もう片方」の 波に した。period が 違うので
  //   同じ rhythm に 慣れても すぐ ずれる (学習が 効かない)。
  c.warnBand(0, -13.5, 6.4, 0);                // 回廊 1 の 入口 (I04 3周目)
  c.addPushWall(-18, 1, 0, 3.2, 2.1, 3.6, 0.0);
  c.addPushWall(-18, -1, 0, 3.2, 2.1, 3.6, 1.1);
  c.addPushWall(-26, -1, 0, 3.2, 2.1, 3.0, 2.4);
  c.addPushWall(-26, 1, 0, 3.2, 2.1, 3.2, 3.3);
  c.addPushWall(-34, 1, 0, 3.2, 2.3, 2.9, 4.6);
  c.addPushWall(-34, -1, 0, 3.2, 2.3, 3.4, 5.5);
  // 動く床の区間
  c.addMoving(0, -47, 4.0, 3.4, 0, 'x', 1.3, 1.5, 0);
  c.addMoving(0, -52.5, 4.0, 3.4, 0, 'x', 1.3, 1.5, 2.4);
  c.addMoving(0, -58, 4.0, 3.4, 0, 'x', 1.3, 1.5, 4.8);
  c.addGap(-42, -2, 2);
  c.addGap(-48.7, -2, 2);
  c.addGap(-54.2, -2, 2);
  c.addRoad(0, -59.5, -74, 6.4, 0);
  // 回廊 2 (狭い 押し出し — 両側が  slightly ずれて 出る)
  // I15 2周目: 4 m 圧縮 (-104 → -100)。壁の z も 4 m 手前に 寄せる。
  c.addRoad(0, -74, -100, 6.4, 0);
  // I20: 「同時押し出し」は やめ、対の壁を 0.15〜0.35 s ずらした。
  //    squeeze の 締まりは 残るが、両方と も 真ん中に いる 必要が ない
  //   (片方の壁が 出ている 間に 另一方の 側へ 寄って 回避できる)。
  c.warnBand(0, -75.5, 6.4, 0);                // 回廊 2 の 入口 (I04 3周目)
  c.addPushWall(-80, 1, 0, 3.2, 2.4, 2.8, 0.6);
  c.addPushWall(-80, -1, 0, 3.2, 2.4, 2.8, 1.0);
  c.addPushWall(-87, 1, 0, 3.2, 2.4, 2.7, 2.9);
  c.addPushWall(-87, -1, 0, 3.2, 2.4, 2.9, 3.2);
  c.addPushWall(-94, 1, 0, 3.2, 2.6, 2.6, 5.0);
  c.addPushWall(-94, -1, 0, 3.2, 2.6, 2.5, 5.4);
  // 昇り段 (階段)
  c.addStairs(0, -100, -114.4, 5, 0, 3.6, 12);
  c.addRoad(0, -114, -130, 6, 3.6);                 // 上の道 (幅のある道)
  c.warnBand(0, -115.5, 6, 3.6);               // 上の道の 棒の 入口 (I04 3周目)
  c.addSpinBar(0, -122, 3.6, 2.6, 2.0, 0.5);       // 上の道の 低い棒 (跳べる)
  // 分かれ道 (I47: 近いが危ない vs 遠いが安全)
  //   左 = 近いが危ない: 細い车道 + 速い低い棒 (跳ぶ タイミングが 必要)。
  //   右 = 遠いが安全: 外側に 張り出す 回り道 (x 2.7 → 5.3 → 2.7・約 5 m 長い)
  //   に 高い棒 1 本だけ (潜るだけ・タイミング 不要・角は 2 m 重ねて 継ぎ目なし)。
  //   车道は 上の道の縁 -130 から 続く (接近道と 2 m 重ねないで)。
  c.addSign(2.2, -127.0, 3.6, true, -0.25);    // I47: 分かれ道の 看板 (左右の 矢印)
  c.addForkLights(-129, 3.6, -2.7, 2.7);       // I47 2周目: 車線灯 (左=危ない・右=安全)
  c.addRoad(-2.7, -130, -148, 3.4, 3.6);        // 左: 近いが危ない
  c.addSpinBar(-2.7, -139, 3.6, 1.8, 2.2, 0.5);                  // 左: 低い・速い (跳べる)
  c.addRoad(2.7, -130, -137, 3.4, 3.6);         // 右: 遠いが安全 (回り道)
  c.addRoad(5.3, -135, -144, 3.4, 3.6);
  c.addRoad(2.7, -142, -148, 3.4, 3.6);
  c.addSpinBar(5.3, -139.5, 3.6, 1.8, 1.8, 2.0, { height: 1.7 }); // 右: 高い (潜る)
  // ゴール手前の 合流板 (车道 2 本を 1 つの 広い道に 合わせて 門の柱を 乗せる)
  c.addRoad(0, -144, -152, 10, 3.6);
  // I33: 山場 1 — 落ちる床の 広場 (4 行 × 3 列)。
  //   行: 3.4×3.4 m の 床が 3 列 (x = -3.55 / 0 / 3.55・列の継ぎ目 0.1 m は 歩ける隙間)。
  //   行と行の 穴は 1.8 m (とびこえる隙間として 登録・ジャンプ距離 約 4.5 m)。
  //   全幅が 落ちる床 なので「安全的な 縁の ルート」は ない — 乗ると 揺れて
  //   落ちる (0.9 s) → 5.5 s で 戻る。止まると 床ごと 落ちる (決勝の 山場)。
  //   チェックポイントは 入口の 2 m 後ろ (-150) に 置いてある (I03 の 不変条件)。
  c.warnBand(0, -151.5, 10, 3.6);             // 落ちる床の 広場の 入口 (I04 3周目)
  const PLAZA_XS = [-3.55, 0, 3.55];
  const PLAZA_ROW_Z = [-153.7, -158.9, -164.1, -169.3];
  for (const z of PLAZA_ROW_Z) {
    for (const x of PLAZA_XS) c.addTile(x, z, 3.4, 3.4, 3.6);
    c.addGap(z - 1.7, -5.3, 5.3);   // 行の 奥縁 (= とびの縁)
  }
  // I33: 山場 2 — 大きな 回る棒 の 広場 ( solid な道)。昇り段の 直前。
  //   len 5.0 (扫引 直径 10 m = 道の 全幅)・遅い (0.95 rad/s)・太い (0.5)。
  //   低い棒 (h 0.55) なので ジャンプで 越えられる — 「大きくて 遅い 一撃」を
  //   読み切って 跳ぶ / 払われて 吹び飛ぶ の 山場。細い道ではなく 幅のある道に
  //   置く (第 18回の 教訓: 細い高い道の 棒は 確実に 落ちる)。
  // I33 2周目: 山場 2 を 「 twin の 大きな棒」に — 逆向きに 回る 2 本の
  //   遅い 巨大な棒が はさみ打つ 広場。1 本目 (z -176.0・速さ 0.95・太さ 0.5)
  //   と 2 本目 (z -180.5・逆向き 1.25・太さ 0.44・phase ずらし)。軸の 間隔
  //   4.5 m で 2 本の 扫引円 (半径 5.0 / 4.6) が 重なり、間（ま）に 安全な
  //   窓が できる 時間が 回る — 「2 度 跳ぶ / 2 度 読む」山場。
  //   どちらも 低い棒 (h 0.55・跳べる) なので 1周目 と 同じ 読み方。
  //   棒 2 の 扫引が 昇り段 (-184 から) の 上を かすめるが、棒の 下端 (3.93)
  //   が 段の 上面 (3.9 以下) より 上なので 干渉しない (tip -185.1 で 段 0 の 上)。
  c.addRoad(0, -172.8, -184, 10.5, 3.6);
  c.warnBand(0, -175.5, 10.5, 3.6);           // twin の 大きな棒の 広場の 入口 (I04 3周目)
  c.addSpinBar(0, -176.0, 3.6, 5.0, 0.95, 0.0, { thick: 0.5 });
  c.addSpinBar(0, -180.5, 3.6, 4.6, -1.25, 2.1, { thick: 0.44 });
  // I33 2周目: 決勝の 演出 — 山場を 「最後の 舞台」に する。
  //   (a) 光の 観客席 4 席 (落ちる床の 広場と 大きな棒の 広場の 両側)。
  //       灯りの 観客 (gold・bloom が 拾う) が 沿って 山場を 見守る。
  //       addStand は 静的 → pine/banner/gold に merge され mesh は 増えない。
  //   (b) 合流板の 入口に 看板 1 + 旗 4 (山場への 入口の しるし)。
  //       sign/flag は 新しい merge 先 → 表示コースで mesh +2 (予算 300 の うち)。
  //   (c) 大きな棒の 広場の 真上に きんいろの 光の輪 ( crowned の しるし)。
  //       gold (emissive 2.6 → 輝度 1.57 > bloom 阈値) で 浮く 輪が 回る。
  //       すみれ (安全な光・I04) ではなく きんいろ (光る物/舞台の しるし)。
  c.addStand(-8.0, -161.5, 10, 2.6, 3.6, -1);
  c.addStand(8.0, -161.5, 10, 2.6, 3.6, 1);
  c.addStand(-8.3, -178.4, 8, 2.6, 3.6, -1);
  c.addStand(8.3, -178.4, 8, 2.6, 3.6, 1);
  c.addSign(4.2, -148.5, 3.6, false, -0.3);
  c.addFlag(-4.5, -145.5, 3.6, -1, 0.2);
  c.addFlag(4.5, -145.5, 3.6, 1, -0.2);
  c.addFlag(-4.5, -151.0, 3.6, -1, 0.35);
  c.addFlag(4.5, -151.0, 3.6, 1, -0.35);
  const crown = new THREE.TorusGeometry(2.4, 0.12, 8, 40);
  crown.rotateX(Math.PI / 2);            // 水平の輪 (広場の 真上から 見える)
  crown.translate(0, 3.6 + 5.2, -178.2);
  c.decor.gold.push(crown);
  // I15 2周目: ゴール手前の 昇り段 (3.6 → 4.8) — ゴール門を 高い 台地に。
  c.addStairs(0, -184, -188.8, 6, 3.6, 4.8, 4);
  // ゴールへ (門の柱も乗る幅・台地上) — I61 では 見晴らしの 広場に
  c.addRoad(0, -188.8, -196, 10, 4.8);
  // I61 (回 135): 後半 — ボットの 先頭が 60〜100 s で ゴールする 長さに のばす。
  //   降り段 → 押し壁の回廊 3 → 動く床 → 落ちる床の橋 → 回る棒の路地 → ゴール。
  c.addRoad(0, -196, -208, 10, 4.8);               // 広場の続き
  c.addStairs(0, -208, -220, 6, 4.8, 2.4, 8);      // 降り段 (4.8→2.4)
  // 押し壁の回廊 3 (壁の period+phase は 既存 12 壁と 全部異なる)
  c.addRoad(0, -220, -248, 6.4, 2.4);
  c.warnBand(0, -221.5, 6.4, 2.4);
  c.addPushWall(-226, 1, 2.4, 3.2, 2.2, 3.1, 0.4);
  c.addPushWall(-226, -1, 2.4, 3.2, 2.2, 3.3, 1.7);
  c.addPushWall(-234, -1, 2.4, 3.2, 2.3, 2.8, 2.9);
  c.addPushWall(-234, 1, 2.4, 3.2, 2.3, 3.0, 3.0);
  c.addPushWall(-242, 1, 2.4, 3.2, 2.5, 2.7, 5.7);
  c.addPushWall(-242, -1, 2.4, 3.2, 2.5, 2.9, 0.8);
  // 動く床の区間 (奈落の上)
  c.addGap(-248, -2, 2);
  c.addMoving(0, -253, 4.0, 3.4, 2.4, 'x', 1.3, 1.5, 1.2);
  c.addMoving(0, -258.5, 4.0, 3.4, 2.4, 'x', 1.3, 1.5, 3.6);
  c.addMoving(0, -264, 4.0, 3.4, 2.4, 'x', 1.3, 1.5, 6.0);
  c.addGap(-254.7, -2, 2);
  c.addGap(-260.2, -2, 2);
  c.addRoad(0, -265.5, -276, 6.4, 2.4);            // 着地
  // 落ちる床の橋 (3 枚)
  c.warnBand(0, -275.5, 6.4, 2.4);
  c.addGap(-276, -1.6, 1.6);
  for (let i = 0; i < 3; i++) c.addTile(0, -280.5 - i * 5.4, 3.8, 3.8, 2.4);
  c.addGap(-282.4, -1.6, 1.6);
  c.addGap(-287.8, -1.6, 1.6);
  c.addRoad(0, -292.5, -302, 6, 2.4);              // 橋の着地
  // 回る棒の路地 (低い・高い・低い逆向き)
  c.addRoad(0, -302, -326, 6, 2.4);
  c.warnBand(0, -305.5, 6, 2.4);
  c.addSpinBar(0, -308, 2.4, 2.4, 2.0, 0.8);       // 低い (跳べる)
  c.addSpinBar(0, -315, 2.4, 2.6, -1.5, 2.6, { height: 1.7 }); // 高い (潜る)
  c.addSpinBar(0, -322, 2.4, 2.2, -2.4, 1.4);      // 低い・逆向き
  // ゴールへ (門の柱も乗る幅)
  c.addRoad(0, -326, -382, 10, 2.4);
  // I66 (回 140): 振り石 の 対 — 幅のある 直線 (幅 10 m・y 2.4) に 2 枚。
  //   cp -330 から 8 m・棒 -356 から 8 m。phase を ずらして 2 枚の 石が
  //   同調しない リズムに (壁の I20 と 同じ 発想)。
  c.warnBand(0, -335.5, 10, 2.4);
  c.addSwingStone(0, -338, 2.4, { speed: 1.35, phase: 1.0 });
  c.addSwingStone(0, -348, 2.4, { speed: 1.55, phase: 3.6, amp: 1.0 });
  c.addSpinBar(0, -356, 2.4, 2.6, 1.7, 0.4);       // I61b: 低い (跳べる)
  c.addSpinBar(0, -372, 2.4, 2.4, -2.0, 2.2);      // I61b: 低い・逆向き
  c.addCheckpoint(0, 0, -12, 8);
  c.addCheckpoint(0, 0, -40, 6.4);   // とびの縁 (-42) から 2 m 後ろ
  c.addCheckpoint(0, 0, -61, 6.4);
  c.addCheckpoint(0, 0, -100, 6.4);
  c.addCheckpoint(0, 3.6, -116, 6);
  c.addCheckpoint(0, 3.6, -128, 6);   // 分かれ道の 直前 (真ん中の道)
  c.addCheckpoint(0, 3.6, -150, 8);   // I33: 落ちる床の 広場の 直前 (入口 -152 から 2 m 後ろ)
  // I33 2周目: twin の 棒 (軸 -176.0 / -180.5) の 手前 2.0 m に 下げた。
  //   軸の 真上 (0.5 m など) に 置くと リスポーンした すぐ 棒に 触る
  //   (棒の 線分は 常に 軸を 含む)。2.0 m なら 棒が 横を 向く 間 安全。
  c.addCheckpoint(0, 3.6, -174.0, 8); // I33: 大きな棒の 直前 (とびの縁 -171.0 を 越えた solid の上)
  c.addCheckpoint(0, 4.8, -190.5, 8); // I15 2周目: 昇り段の 上の ゴール道
  c.addCheckpoint(0, 2.4, -270, 6.4);              // I61: 動く床の着地
  c.addCheckpoint(0, 2.4, -304, 6);                // I61: 路地の入り口 (棒 -308 から 4 m)
  c.addCheckpoint(0, 2.4, -330, 6);                // I61: 路地の出口 (棒 -322 から 8 m)
  c.addCheckpoint(0, 2.4, -364, 6);                // I61b: 長い直線の途中
  c.addGate(2, 8, 0, false);
  c.goalZ = -378;
  c.addGate(-380, 7.5, 2.4, true);   // 低い台地上的の 広い門
  c.length = 382;
  // --- 回 169 (I65 2周目): コース装飾 (夜 — すみれの 明かりの柱・決勝) ---
  //   名前の札 + 明かりの柱 (山場・観客席のそば・直線) + 垂れ幕×2
  //   (山場の入口・ゴール手前) + 応援の札×2 + 観客の影×3 (夜は 一番多い)。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-3.9, -120, 3.6, 'violet'); c.addLantern(3.9, -120, 3.6, 'violet');   // 上の道
  c.addLantern(-5.9, -147.5, 3.6, 'violet'); c.addLantern(5.9, -147.5, 3.6, 'violet'); // 山場の入口 (垂れ幕の柱)
  c.addPennants(-5.9, -147.5, 6.38, 5.9, -147.5, 0.42, 11);        // 垂れ幕 (山場の入口)
  c.addLantern(-6.1, -168, 3.6, 'violet'); c.addLantern(6.1, -168, 3.6, 'violet');   // 観客席のそば
  c.addLantern(-5.9, -330, 2.4, 'violet'); c.addLantern(5.9, -330, 2.4, 'violet');   // 最後の直線
  c.addLantern(-5.9, -364, 2.4, 'violet'); c.addLantern(5.9, -364, 2.4, 'violet');
  c.addLantern(-5.9, -376, 2.4, 'violet'); c.addLantern(5.9, -376, 2.4, 'violet');   // ゴール手前 (垂れ幕の柱)
  c.addLantern(-5.9, -347, 2.4, 'violet'); c.addLantern(5.9, -347, 2.4, 'violet');   // 回 199: 直線の途中 (リズム)
  c.addPennants(-5.9, -376, 5.18, 5.9, -376, 0.42, 11);            // 垂れ幕 (ゴール手前)
  c.addPennants(-6.1, -168, 6.38, 6.1, -168, 0.42, 11);            // 回 199: 垂れ幕 (観客席のそば)
  c.addFlag(-3.9, -328, 2.4, -1, 0.2);             // 最後の直線の入口の旗
  c.addFlag(3.9, -328, 2.4, 1, -0.2);
  c.addFlag(-5.9, -332.5, 2.4, -1, 0.3);           // 回 199: 直線の途中の旗
  c.addFlag(5.9, -332.5, 2.4, 1, -0.3);
  c.addCheerSign(3.9, -149, 3.6, -0.3);            // 応援の札 (合流板)
  c.addCheerSign(3.9, -196, 4.8, -0.3);            // 応援の札 (ゴール台地)
  c.addShadowCrowd(-3.5, -149, 3.6, 6, 3.2, 'violet');  // 観客の影 (合流板 — 山場を 見る)
  c.addShadowCrowd(3.5, -196, 4.8, 5, 2.8, 'violet');   // 観客の影 (ゴール台地)
  c.addShadowCrowd(-4.2, -352, 2.4, 6, 4.0, 'violet');  // 観客の影 (最後の直線)
  // 2 系統のルート (分かれ道)
  // I47: 左 = 近いが危ない (danger) / 右 = 遠いが安全 (外側に 張り出す 回り道)
  c.addRoute([
    { x: 0, z0: 0, z1: -42, y: 0 }, { x: 0, z0: -44, z1: -61, y: 0 },
    { x: 0, z0: -61, z1: -100, y: 0 }, { x: 0, z0: -100, z1: -114, y: 1.8 },
    { x: 0, z0: -114, z1: -128, y: 3.6 },
    { x0: 0, x1: -2.7, z0: -128, z1: -132, y: 3.6 }, { x: -2.7, z0: -132, z1: -146, y: 3.6 },
    { x0: -2.7, x1: 0, z0: -146, z1: -150, y: 3.6 }, { x: 0, z0: -150, z1: -184, y: 3.6 },
    { x: 0, z0: -184, z1: -188.8, y: 4.2 }, { x: 0, z0: -188.8, z1: -208, y: 4.8 },
    { x: 0, z0: -208, z1: -220, y: 3.6 }, { x: 0, z0: -220, z1: -382, y: 2.4 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -42, y: 0 }, { x: 0, z0: -44, z1: -61, y: 0 },
    { x: 0, z0: -61, z1: -100, y: 0 }, { x: 0, z0: -100, z1: -114, y: 1.8 },
    { x: 0, z0: -114, z1: -128, y: 3.6 },
    { x0: 0, x1: 2.7, z0: -128, z1: -132, y: 3.6 }, { x: 2.7, z0: -132, z1: -135, y: 3.6 },
    { x0: 2.7, x1: 5.3, z0: -135, z1: -138, y: 3.6 }, { x: 5.3, z0: -138, z1: -141, y: 3.6 },
    { x0: 5.3, x1: 2.7, z0: -141, z1: -144, y: 3.6 }, { x: 2.7, z0: -144, z1: -148, y: 3.6 },
    { x0: 2.7, x1: 0, z0: -148, z1: -150, y: 3.6 }, { x: 0, z0: -150, z1: -184, y: 3.6 },
    { x: 0, z0: -184, z1: -188.8, y: 4.2 }, { x: 0, z0: -188.8, z1: -208, y: 4.8 },
    { x: 0, z0: -208, z1: -220, y: 3.6 }, { x: 0, z0: -220, z1: -382, y: 2.4 },
  ]);
  c.finish();
  return c;
}

function buildCourse4(mats, opts) {
  // くものこうかいだん (~406 m): 高低差の コース — 登り 5.2 m・下り 10.4 m
  //   (max-min = 10.4 m)。坂 (addSlope) と 段 (addStairs) で 雲の海を 上り下りする。
  //   障害物 3 種類 (回る棒・動く床・落ちる床) + 分かれ道 (I47)。
  //   走り直し (チェックポイント) は 坂の 途中 の はこたに にも 置く —
  //   坂の 真ん中で 落ちても その へんから もういちど 登れる。
  //   回 188 (I53 3周目): はこたに を 3 か所に — 登り 中腹 (-29・既存) に
  //   後半の 昇り坂 の はこたに (-194) と 最後の 降り坂 の はこたに (-373)
  //   を 加える。坂を 2つに 分けて 真ん中に 平坦な はこたを 挟む
  //   (前半の はこたに 1 と 同じ 流儀)。坂の 途中で 落ちても 遥か先
  //   (旧: -128 / -296)へ 戻らず はこたから 走り直せる。
  //   (下り 中腹 の はこたに には 置かない — cp の 横 ±8 m 許容が 合流
  //    広場 (x≈0)を 走る 右车道の ボットにも 効き、左车道へ リスポーンして
  //    安全ルート の waypointに 届かず 落ちる ループが できるため。回 127)
  //    theme: night — 光る 輪と 段が 夜に 映える (R2 の どちらかでのみ 走行)。
  const c = new Course(3, 'くものこうかいだん', mats, opts);
  c.theme = 'night';
  //   回 153 (I49 2周目): 遠景の しるし — 夜は 2本 (コース 2 と 3) なので
  //   景色で 分ける。コース 2 = 高い 尾根 (night)・コース 3 = 夜霧に 沈む
  //   尖塔の 林 (nightSpire — FAR_STYLES に ありながら 配線されず 番人だった)
  //   。applyStageMood の farKey 経由で 可視を 切り替える (物理は 無変更)。
  c.farKey = 'nightSpire';
  // --- 登り (0 → 5.2 m)
  c.addRoad(0, 4, -10, 10, 0);                     // スタート (幅のある道)
  c.addSlope(0, -10, -26, 6, 0, 2.6);              // 坂 A (上り・9°)
  c.addRoad(0, -26, -32, 6, 2.6);                  // はこたに 1 (登り 中腹の 休憩場)
  c.addStairs(0, -32, -44, 5, 2.6, 5.2, 14);       // 段 (2.6 → 5.2・0.19 m 刻み)
  c.addRoad(0, -44, -58, 9, 5.2);                  // 上の 台地 (幅のある道・棒ゾーン)
  c.warnBand(0, -45.5, 9, 5.2);                    // 棒ゾーンの 入口 (I04 3周目)
  c.addSpinBar(0, -48.5, 5.2, 2.4, 1.7, 0.4);     // 低い・遅い (跳べる ∧)
  c.addSpinBar(0, -54.5, 5.2, 2.6, -1.4, 2.0, { height: 1.7 }); // 高い (潜る ∨)・逆向き
  // 分かれ道の 接近 — 真ん中の 雲の海 (x -1.0〜4.3) だけ を またぐ。
  //   (左车道は 台地から まっすぐ 坂の 上端 (z=-58, y=5.2) に 乗れるので
  //    接近道を 被せないと 坂が 接近道の 下を 通って 上 1 m が 塞がる — 回 127)
  c.addRoad(1.65, -58, -62, 5.3, 5.2);
  c.addRoad(6.0, -50, -60, 3.4, 5.2);              // 右はこ (安全な 回り道の 張り出し・平坦)
  c.addSign(2.2, -60.5, 5.2, true, -0.3);          // I47: 分かれ道の 看板
  c.addForkLights(-57, 5.2, -2.6, 6.0);            // I47 2周目: 車線灯 (左=危ない・右=安全)
  // --- 下り 左车道 (危ない・近い): 坂 2 つ + 真ん中の はこたに (休憩場)
  c.addSlope(-2.6, -58, -74, 3.2, 5.2, -1.2);     // 坂 B1 (21.8°)
  c.addRoad(-2.6, -74, -78, 3.2, -1.2);           // はこたに 2 (下り 中腹の 休憩場)
  c.addSlope(-2.6, -78, -88, 3.2, -1.2, -5.2);    // 坂 B2 (21.8°)
  c.addRoad(-2.6, -88, -92, 3.2, -5.2);           // 合流への つなぎ (平坦)
  // --- 下り 右车道 (安全・遠い): 長い 緩い 坂 (18°)
  c.addSlope(6.0, -60, -92, 3.4, 5.2, -5.2);
  // --- 合流 (y = -5.2 m)
  // 合流広場 (幅 16 m): 右车道の 出口 (x 4.3〜7.7) も まるごと 乗る 幅。
  //   奥は -105 まで — 動く床の とびの 縁を 遅い ボットも 越えられる 長さに。
  c.addRoad(0, -92, -105, 16, -5.2);
  c.addSpinBar(0, -99, -5.2, 2.2, 2.2, 1.0);       // 合流の低い棒 (跳べる ∧・cp -95/-102 から 3 m 以上)
  c.warnBand(0, -103.5, 8, -5.2);                 // 動く床の 入口
  // --- 動く床の 橋 (奈落の 上)
  c.addGap(-105, -2, 2);
  c.addMoving(0, -109.5, 4.0, 3.4, -5.2, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -115.0, 4.0, 3.4, -5.2, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -120.5, 4.0, 3.4, -5.2, 'x', 1.2, 1.4, 4.8);
  c.addGap(-111.2, -2, 2);
  c.addGap(-116.7, -2, 2);
  c.addRoad(0, -122.2, -130, 6, -5.2);             // 橋の 着地 (細い道)
  // --- 落ちる床の 橋 → ゴール
  c.addGap(-130, -1.6, 1.6);
  for (let i = 0; i < 5; i++) c.addTile(0, -134.5 - i * 5.4, 3.8, 3.8, -5.2);
  c.addGap(-136.4, -1.6, 1.6);
  c.addGap(-141.8, -1.6, 1.6);
  c.addGap(-147.2, -1.6, 1.6);
  c.addGap(-152.6, -1.6, 1.6);
  // (落ちる床の 5 枚目 -158 は ゴールへの 道と 継ぎ目なし — gap に しない)
  c.addRoad(0, -158, -168, 9, -5.2);               // (旧 ゴールへ — I61 で 中盤の 道に)
  // I61 (回 135): 後半 — ボットの 先頭が 60〜100 s で ゴールする 長さに のばす。
  //   昇り坂 → 台地 (棒) → 落ちる床の橋 → 動く床の橋 → 降り段 →
  //   棒の路地 → 落ちる床の橋 2 → 最後の 降り坂 → ゴール門 (新しい 端 へ)。
  c.addRoad(0, -168, -180, 9, -5.2);               // 続きの道
  // 回 188 (I53 3周目): 昇り坂を 2つに 分けて 中腹に はこたに —
  //   坂で 落ちた時の 戻り地点を 近くする (旧: -128 へ 74 m 戻った)。
  c.addSlope(0, -180, -191, 6, -5.2, -2.6);        // 昇り坂 1 (12°・0.24 m 刻み)
  c.addRoad(0, -191, -197, 6, -2.6);               // はこたに 3 (登り 中腹の 休憩場・幅 6 m)
  c.addSlope(0, -197, -204, 6, -2.6, 0);           // 昇り坂 2 (12°・0.24 m 刻み)
  c.addRoad(0, -204, -218, 9, 0);                  // 上の台地 (棒ゾーン)
  c.warnBand(0, -205.5, 9, 0);                     // 棒ゾーンの 入口 (I04)
  c.addSpinBar(0, -208.5, 0, 2.4, 1.7, 0.4);       // 低い・遅い (跳べる ∧)
  c.addSpinBar(0, -214.5, 0, 2.6, -1.4, 2.0, { height: 1.7 }); // 高い (潜る ∨)・逆向き
  // 落ちる床の橋 (4 枚)
  c.warnBand(0, -217.5, 6, 0);
  c.addGap(-218, -1.6, 1.6);
  for (let i = 0; i < 4; i++) c.addTile(0, -222.5 - i * 5.4, 3.8, 3.8, 0);
  c.addGap(-224.4, -1.6, 1.6);
  c.addGap(-229.8, -1.6, 1.6);
  c.addGap(-235.2, -1.6, 1.6);
  c.addRoad(0, -240, -250, 6, 0);                  // 橋の着地
  // 動く床の橋 (奈落の上 — 前半の 橋と 同じ形)
  c.warnBand(0, -249.5, 6, 0);
  c.addGap(-250, -2, 2);
  c.addMoving(0, -255.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -261.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -266.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-257.2, -2, 2);
  c.addGap(-262.7, -2, 2);
  c.addRoad(0, -268, -278, 6, 0);                  // 橋の着地
  // 降り段 + 低い 広場
  c.addStairs(0, -278, -290, 5, 0, -3.6, 12);
  c.addRoad(0, -290, -304, 8, -3.6);
  // 回る棒の路地
  c.addRoad(0, -304, -330, 6, -3.6);
  c.warnBand(0, -307.5, 6, -3.6);
  c.addSpinBar(0, -310, -3.6, 2.2, 2.3, 0.6);      // 低い・速い
  c.addSpinBar(0, -317, -3.6, 2.6, -1.5, 2.4, { height: 1.7 }); // 高い (潜る)
  c.addSpinBar(0, -324, -3.6, 2.4, -2.5, 1.8);     // 低い・逆向き
  // I61b: 落ちる床の橋 2 を 直線 + 低い棒に (落下を 減らす — 16人締切り)
  c.addRoad(0, -330, -352, 6, -3.6);
  c.warnBand(0, -333.5, 6, -3.6);
  c.addSpinBar(0, -336, -3.6, 2.4, 1.9, 0.3);      // 低い (跳べる)
  c.addSpinBar(0, -345, -3.6, 2.6, -1.6, 2.0, { height: 1.7 }); // 高い (潜る)
  c.addRoad(0, -352, -362, 6, -3.6);               // 降り坂 への 続き
  // 最後の 降り坂 + ゴール直線
  // 回 188 (I53 3周目): 降り坂を 2つに 分けて 中腹に はこたに —
  //   坂で 落ちた時の 戻り地点を 近くする (旧: -296 へ 67 m 戻った)。
  c.addSlope(0, -362, -370, 6, -3.6, -4.4);        // 降り坂 1 (9°)
  c.addRoad(0, -370, -376, 6, -4.4);               // はこたに 4 (降り 中腹の 休憩場・幅 6 m)
  c.addSlope(0, -376, -380, 6, -4.4, -5.2);        // 降り坂 2 (9°)
  c.addRoad(0, -380, -406, 9, -5.2);               // ゴールへ (門の柱も乗る幅)
  c.addSpinBar(0, -386, -5.2, 2.6, 1.6, 0.5);      // 最後の低い棒 (跳べる)
  // --- チェックポイント (z 降順)。坂の 途中 の はこたに にも 置く (3 か所)。
  c.addCheckpoint(0, 0, -8, 8);
  c.addCheckpoint(0, 2.6, -29, 6);                 // 登り 中腹 (はこたに 1・坂の途中)
  c.addCheckpoint(0, 5.2, -45.2, 6);               // 台地の 入口 (棒の 軸から 3.3 m)
  c.addCheckpoint(0, 5.2, -60, 6);                 // 分かれ道の 直前
  c.addCheckpoint(0, -5.2, -95, 8);                // 合流広場
  c.addCheckpoint(0, -5.2, -102, 6);               // 動く床の とびの縁 (-104) の 2 m 後ろ
  c.addCheckpoint(0, -5.2, -128, 6);               // 落ちる床の とびの縁 (-130) の 2 m 後ろ
  c.addCheckpoint(0, -2.6, -194, 6);               // 回 188: 昇り坂 中腹 (はこたに 3・坂の途中)
  c.addCheckpoint(0, 0, -206, 6);                  // I61: 台地の入り口 (棒 -208.5 から 2.5 m)
  c.addCheckpoint(0, 0, -272, 6);                  // I61: 動く床の橋の着地
  c.addCheckpoint(0, -3.6, -296, 8);               // I61: 低い広場の真ん中
  c.addCheckpoint(0, -4.4, -373, 6);               // 回 188: 降り坂 中腹 (はこたに 4・坂の途中)
  c.addCheckpoint(0, -5.2, -383, 6);               // I61: 最後の坂のした (棒 -386 から 3 m)
  c.addGate(2, 8, 0, false);
  c.goalZ = -402;
  c.addGate(-404, 7, -5.2, true);                  // 低い 台地 (雲の海に 近い) の 門
  c.length = 406;
  // --- 回 169 (I65 2周目): コース装飾 (夜 — すみれの 明かりの柱) ---
  //   名前の札 + 明かりの柱 (台地×2・合流広場・低い広場・直線) +
  //   垂れ幕×2 (合流広場・ゴール手前) + 旗 (台地の入口) +
  //   応援の札×2 + 観客の影×3 (合流広場が 一番広い 群れ)。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.3, -47, 5.2, 'violet'); c.addLantern(5.3, -47, 5.2, 'violet');     // 上の台地
  c.addLantern(-5.3, -55, 5.2, 'violet'); c.addLantern(5.3, -55, 5.2, 'violet');
  c.addLantern(-7.2, -96, -5.2, 'violet'); c.addLantern(7.2, -96, -5.2, 'violet');   // 合流広場 (垂れ幕の柱)
  c.addPennants(-7.2, -96, -2.42, 7.2, -96, 0.5, 13);              // 垂れ幕 (合流広場)
  c.addLantern(-4.9, -296, -3.6, 'violet'); c.addLantern(4.9, -296, -3.6, 'violet'); // 低い広場
  c.addLantern(-5.4, -390, -5.2, 'violet'); c.addLantern(5.4, -390, -5.2, 'violet'); // ゴール直線
  c.addLantern(-5.5, -398, -5.2, 'violet'); c.addLantern(5.5, -398, -5.2, 'violet'); // ゴール手前 (垂れ幕の柱)
  c.addPennants(-5.5, -398, -2.42, 5.5, -398, 0.42, 11);           // 垂れ幕 (ゴール手前)
  c.addPennants(-4.9, -296, -0.82, 4.9, -296, 0.42, 11);           // 回 199: 垂れ幕 (低い広場)
  c.addFlag(-3.8, -45, 5.2, -1, 0.25);             // 台地の入口の旗
  c.addFlag(3.8, -45, 5.2, 1, -0.25);
  c.addFlag(-5.5, -94, -5.2, -1, 0.2);             // 合流広場の入口の旗
  c.addFlag(5.5, -94, -5.2, 1, -0.2);
  c.addFlag(-3.9, -382, -5.2, -1, 0.2);            // ゴール直線の入口の旗
  c.addFlag(3.9, -382, -5.2, 1, -0.2);
  c.addFlag(-4.9, -298.5, -3.6, -1, 0.3);          // 回 199: 低い広場の旗
  c.addFlag(4.9, -298.5, -3.6, 1, -0.3);
  c.addCheerSign(3.6, -51, 5.2, -0.35);            // 応援の札 (台地)
  c.addCheerSign(5.6, -99, -5.2, -0.35);           // 応援の札 (合流広場)
  c.addShadowCrowd(-3.4, -51, 5.2, 5, 2.8, 'violet');   // 観客の影 (台地)
  c.addShadowCrowd(-5.5, -98, -5.2, 7, 4.0, 'violet');  // 観客の影 (合流広場)
  c.addShadowCrowd(3.8, -392, -5.2, 5, 2.8, 'violet');  // 観客の影 (ゴール直線)
  // 2 系統のルート (分かれ道) — I47: 左 = 近いが危ない (急な 坂) /
  //   右 = 遠いが安全 (はこたを 経て 緩い 坂)。waypoint の y は 各区間の
  //   中央 (端との 差 ≤ 2.0 m — ボットの waypoint 進める 判定の 許容 2.5 m 内)。
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -10, z1: -26, y: 1.3 },
    { x: 0, z0: -26, z1: -44, y: 3.9 }, { x: 0, z0: -44, z1: -58, y: 5.2 },
    { x0: 0, x1: -2.6, z0: -58, z1: -60, y: 5.2 },
    { x: -2.6, z0: -60, z1: -64, y: 4.0 }, { x: -2.6, z0: -64, z1: -70, y: 1.6 },
    { x: -2.6, z0: -70, z1: -74, y: -0.4 }, { x: -2.6, z0: -74, z1: -78, y: -1.2 },
    { x: -2.6, z0: -78, z1: -88, y: -3.2 }, { x: -2.6, z0: -88, z1: -94, y: -5.2 },
    { x: 0, z0: -94, z1: -180, y: -5.2 },
    { x: 0, z0: -180, z1: -192, y: -4.0 }, { x: 0, z0: -192, z1: -204, y: -1.3 },
    { x: 0, z0: -204, z1: -278, y: 0 }, { x: 0, z0: -278, z1: -290, y: -1.8 },
    { x: 0, z0: -290, z1: -362, y: -3.6 }, { x: 0, z0: -362, z1: -380, y: -4.4 },
    { x: 0, z0: -380, z1: -406, y: -5.2 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -10, z1: -26, y: 1.3 },
    { x: 0, z0: -26, z1: -44, y: 3.9 }, { x: 0, z0: -44, z1: -52, y: 5.2 },
    { x0: 0, x1: 4.4, z0: -52, z1: -54, y: 5.2 }, { x: 5.5, z0: -54, z1: -60, y: 5.2 },
    { x: 6.0, z0: -60, z1: -68, y: 3.9 }, { x: 6.0, z0: -68, z1: -76, y: 1.3 },
    { x: 6.0, z0: -76, z1: -84, y: -1.3 }, { x: 6.0, z0: -84, z1: -92, y: -3.9 },
    // 回 127: 合流の 角 — 车道の 先 (x 6.0) で 一旦 奥へ 進んでから 中心へ。
    //   (角の waypointを -92 に すると 2.4 m 判定で 斜めに 抜けて 雲の海へ)
    { x: 6.0, z0: -92, z1: -94, y: -5.2 },
    { x: 0, z0: -94, z1: -180, y: -5.2 },
    { x: 0, z0: -180, z1: -192, y: -4.0 }, { x: 0, z0: -192, z1: -204, y: -1.3 },
    { x: 0, z0: -204, z1: -278, y: 0 }, { x: 0, z0: -278, z1: -290, y: -1.8 },
    { x: 0, z0: -290, z1: -362, y: -3.6 }, { x: 0, z0: -362, z1: -380, y: -4.4 },
    { x: 0, z0: -380, z1: -406, y: -5.2 },
  ]);
  c.finish();
  return c;
}

function buildCourse5(mats, opts) {
  // まひるのいしづたみ (~430 m): 回 145 (I70) 5 本目 — 正午 (day) と
  //   いしづたみ (遠景は メサ)。舞台は 同じ 雲海だが 時間帯と 遠景が
  //   新しめ (STAGE_MOODS.day + FAR_STYLES.day)。
  //   障碍 4 種類 (はねる棒・おす壁・動く床・ふれまわる石) — 既存 4 コースに
  //   ない 組み合わせ (落ちる床は ない)。
  //   流れ: 走廊 1 → 動く床の 橋 → 分かれ道 → ふれまわる石の 高原 →
  //   棒の 路地 → 動く床の 橋 2 → 走廊 2 → 棒の 路地 2 → 動く床の 橋 3 →
  //   下り坂 → ゴール直線 (棒の ゾーン)。高低差 0 → 2.4 → -2.4 (4.8 m)。
  const c = new Course(4, 'まひるのいしづたみ', mats, opts);
  c.theme = 'day';
  // --- スタート + 走廊 1 (おす壁)
  c.addRoad(0, 4, -10, 10, 0);                      // スタート (広め — 門の柱も 同じ幅に 立つ)
  c.addRoad(0, -12, -44, 6.4, 0);                   // 走廊 1
  c.addGap(-10, -3.2, 3.2);                         // スタートと 走廊の 間に 2 m の 穴 (飛びこえる 隙間)
  c.warnBand(0, -13.5, 6.4, 0);                     // 走廊 1 入口 (I04)
  // I20: 壁の 出現間隔を ずらす (period/phase 全部 違う — 両側)
  c.addPushWall(-18, 1, 0, 3.2, 2.1, 3.6, 0.0);
  c.addPushWall(-18, -1, 0, 3.2, 2.1, 3.7, 1.3);
  c.addPushWall(-26, -1, 0, 3.2, 2.2, 3.1, 2.6);
  c.addPushWall(-26, 1, 0, 3.2, 2.2, 3.2, 3.5);
  c.addPushWall(-34, 1, 0, 3.2, 2.3, 2.9, 4.8);
  c.addPushWall(-34, -1, 0, 3.2, 2.3, 3.0, 5.7);
  // --- 休憩道 + 動く床の 橋 1
  c.addRoad(0, -44, -52, 6, 0);
  c.warnBand(0, -50.5, 6, 0);
  c.addGap(-52, -2, 2);
  c.addMoving(0, -56.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -62.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -67.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-58.2, -2, 2);
  c.addGap(-63.7, -2, 2);
  c.addRoad(0, -69, -76, 6, 0);                     // 橋の 着地
  // --- 分かれ道 (I47: 左 = 近い が 危ない / 右 = 遠い が 安全)
  c.addRoad(0, -76, -84, 8, 0);                     // 分かれ道 入口 (広め)
  c.addSign(2.2, -80.5, 0, true, -0.3);            // I47: 分かれ道の 看板
  c.addForkLights(-83, 0, -2.7, 2.7);              // I47 2周目: 車線灯 (左=危ない・右=安全)
  c.addRoad(-2.7, -84, -108, 3.4, 0);               // 左: 近い が 危ない (細い レーン + 速い 低い 棒)
  c.addSpinBar(-2.7, -92, 0, 2.0, 2.0, 0.4);        //   低い・速い (とびこえる)
  c.addSpinBar(-2.7, -102, 0, 2.2, -2.6, 1.2);      //   低い・最速・逆向き
  c.addRoad(2.7, -84, -92, 3.6, 0);                 // 右: 遠い が 安全 (外へ 回りこむ 迂回)
  c.addRoad(5.3, -90, -102, 3.6, 0);
  c.addRoad(2.7, -100, -108, 3.6, 0);
  c.addSpinBar(5.3, -96, 0, 1.8, 1.8, 2.0, { height: 1.7 }); //   右: 高い (くぐる)
  c.addRoad(0, -108, -118, 10, 0);                  // 合流 (広めの 広場)
  // --- 昇り段 + ふれまわる石の 高原 (広い 道 ≥ 8 m)
  c.addStairs(0, -118, -130, 5, 0, 2.4, 8);
  c.addRoad(0, -130, -152, 9, 2.4);                 // 高原 (ふれまわる石)
  c.warnBand(0, -131.5, 9, 2.4);                    // 石のゾーン 入口 (I04)
  c.addSwingStone(0, -136, 2.4, { speed: 1.25, phase: 0.4 });
  c.addSwingStone(0, -146, 2.4, { speed: 1.45, phase: 2.2, amp: 0.9 });
  // --- 降り段 + 棒の 路地 1
  c.addStairs(0, -152, -164, 5, 2.4, 0, 8);
  c.addRoad(0, -164, -192, 6, 0);
  c.warnBand(0, -166.5, 6, 0);
  c.addSpinBar(0, -170, 0, 2.4, 1.8, 0.3);          // 低い (とびこえる ∧)
  c.addSpinBar(0, -177, 0, 2.6, -1.6, 1.9, { height: 1.7 }); // 高い (くぐる ∨)・逆向き
  c.addSpinBar(0, -184, 0, 2.2, -2.5, 0.9);         // 低い・速い・逆向き
  // --- 動く床の 橋 2
  c.warnBand(0, -190.5, 6, 0);
  c.addGap(-192, -2, 2);
  c.addMoving(0, -196.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -202.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -207.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-198.2, -2, 2);
  c.addGap(-203.7, -2, 2);
  c.addRoad(0, -209, -218, 6, 0);                   // 橋の 着地
  // --- 昇り段 + 走廊 2 (おす壁 — 走廊 1 と 違う リズム)
  c.addStairs(0, -218, -230, 5, 0, 2.4, 8);
  c.addRoad(0, -230, -262, 6.4, 2.4);
  c.warnBand(0, -231.5, 6.4, 2.4);
  c.addPushWall(-236, -1, 2.4, 3.2, 2.2, 3.4, 0.5);
  c.addPushWall(-236, 1, 2.4, 3.2, 2.2, 3.5, 1.8);
  c.addPushWall(-244, 1, 2.4, 3.2, 2.4, 2.8, 3.1);
  c.addPushWall(-244, -1, 2.4, 3.2, 2.4, 2.9, 4.2);
  c.addPushWall(-252, -1, 2.4, 3.2, 2.5, 2.7, 5.3);
  c.addPushWall(-252, 1, 2.4, 3.2, 2.5, 2.8, 0.9);
  // --- 降り段 + 広場 + 棒の 路地 2
  c.addStairs(0, -262, -274, 5, 2.4, 0, 8);
  c.addRoad(0, -274, -284, 8, 0);                   // 広場
  c.addRoad(0, -284, -312, 6, 0);                   // 棒の 路地 2
  c.warnBand(0, -286.5, 6, 0);
  c.addSpinBar(0, -288, 0, 2.4, 1.9, 0.3);          // 低い (とびこえる)
  c.addSpinBar(0, -295, 0, 2.6, -1.6, 2.0, { height: 1.7 }); // 高い (くぐる)
  c.addSpinBar(0, -302, 0, 2.2, -2.6, 3.0);         // 低い・最速・逆向き
  // --- 動く床の 橋 3
  c.warnBand(0, -310.5, 6, 0);
  c.addGap(-312, -2, 2);
  c.addMoving(0, -316.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -322.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -327.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-318.2, -2, 2);
  c.addGap(-323.7, -2, 2);
  c.addRoad(0, -329, -338, 6, 0);                   // 橋の 着地
  // --- 降り段 (-2.4 へ) + ゴール直線 (棒の ゾーン -356..-396)
  //   回 145: ゴール直線を 延ばして リーダーを 機能窓 (60..100 s) の
  //   真ん中に 載せた (I61 の 慣例 — 窓の 下端より 速かった)。
  c.addStairs(0, -338, -350, 5, 0, -2.4, 8);
  c.addRoad(0, -350, -430, 9, -2.4);                // ゴールまで (門の柱も 同じ幅に 立つ)
  c.warnBand(0, -353.5, 9, -2.4);
  c.addSpinBar(0, -356, -2.4, 2.6, 1.7, 0.4);       // 低い 棒 (とびこえる)
  c.addSpinBar(0, -368, -2.4, 2.4, 2.0, 1.6);       // 低い 棒・速い
  c.addSpinBar(0, -382, -2.4, 2.4, -2.2, 3.0);      // 低い 棒・逆向き
  c.addSpinBar(0, -396, -2.4, 2.6, 1.8, 4.4);       // 最後の 低い 棒 (とびこえる)
  // I66 3周目 (回 200): 泉柱 — ゴール直線 (-350..-430・幅 9 m) の z=-404:
  //   棒 -396 から 8 m・cp -375 から 29 m。ゴールの 手前 最後の 障害物
  //   (course 0 と 違う period — リズムが 違う)。
  c.warnBand(0, -400.5, 9, -2.4);
  c.addPopPillarGroup(0, -404, -2.4, { period: 3.0, phase: 0.55 });
  // --- チェックポイント (z 降順 — 棒の軸から ≥1.5 m / 石の z から ≥2 m /
  //   飛びこえの 縁から ≥1.5 m 後ろ)
  c.addCheckpoint(0, 0, -8, 8);
  c.addCheckpoint(0, 0, -46, 6);                    // 走廊 1 の 出口 (壁 -34 から 12 m)
  c.addCheckpoint(0, 0, -73, 6);                    // 橋 1 の 着地
  c.addCheckpoint(0, 0, -80, 8);                    // 分かれ道 の 直前
  c.addCheckpoint(0, 0, -112, 8);                   // 合流の 広場
  c.addCheckpoint(0, 2.4, -133, 6);                 // 高原入口 (石 -136 の 3 m 手前)
  c.addCheckpoint(0, 2.4, -149, 6);                 // 高原出口 (石 -146 の 3 m 後ろ)
  c.addCheckpoint(0, 0, -167, 6);                   // 棒の 路地 1 入口 (棒 -170 の 3 m 手前)
  c.addCheckpoint(0, 0, -189, 6);                   // 橋 2 の 直前 (縁 -192 から 3 m)
  c.addCheckpoint(0, 0, -212, 6);                   // 橋 2 の 着地
  c.addCheckpoint(0, 2.4, -233, 6);                 // 走廊 2 入口 (壁 -236 の 3 m 手前)
  c.addCheckpoint(0, 2.4, -259, 6);                 // 走廊 2 の 出口
  c.addCheckpoint(0, 0, -277, 8);                   // 広場の 真ん中
  c.addCheckpoint(0, 0, -286, 6);                   // 棒の 路地 2 入口 (棒 -288 の 2 m 手前)
  c.addCheckpoint(0, 0, -309, 6);                   // 橋 3 の 直前 (縁 -312 から 3 m)
  c.addCheckpoint(0, 0, -332, 6);                   // 橋 3 の 着地
  c.addCheckpoint(0, -2.4, -353, 6);                // 降り段の 下 (棒 -356 の 3 m 手前)
  c.addCheckpoint(0, -2.4, -375, 6);                // ゴール直線の 棒の 真ん中 (両側の 棒から 7 m)
  c.addGate(2, 8, 0, false);
  c.goalZ = -426;
  c.addGate(-428, 7, -2.4, true);                   // ゴール門 (低い 床 — 雲海に 近い)
  c.length = 430;
  // --- 回 169 (I65 2周目): コース装飾 (正午 — きんいろの 明かりの柱) ---
  //   名前の札 + 明かりの柱 (石の高原・広場・ゴール直線) + 垂れ幕
  //   (ゴール手前) + 旗 (広場・直線の入口) + 応援の札×2 +
  //   観客の影×2 (正午は 明るい — 少なめ)。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.3, -135, 2.4); c.addLantern(5.3, -135, 2.4);     // ふれまわる石の高原
  c.addLantern(-5.3, -147, 2.4); c.addLantern(5.3, -147, 2.4);
  c.addLantern(-4.9, -279, 0); c.addLantern(4.9, -279, 0);         // 広場
  c.addLantern(-5.4, -362, -2.4); c.addLantern(5.4, -362, -2.4);   // ゴール直線
  c.addLantern(-5.4, -376, -2.4); c.addLantern(5.4, -376, -2.4);
  c.addLantern(-5.4, -390, -2.4); c.addLantern(5.4, -390, -2.4);
  c.addLantern(-5.5, -418, -2.4); c.addLantern(5.5, -418, -2.4);   // ゴール手前 (垂れ幕の柱)
  c.addLantern(-5.4, -383, -2.4); c.addLantern(5.4, -383, -2.4);   // 回 199: 直線の途中 (リズム)
  c.addPennants(-5.5, -418, 0.38, 5.5, -418, 0.42, 11);            // 垂れ幕 (ゴール手前)
  c.addPennants(-5.3, -135, 5.18, 5.3, -135, 0.42, 11);            // 回 199: 垂れ幕 (高原)
  c.addFlag(-3.4, -277, 0, -1, 0.25);             // 広場の旗
  c.addFlag(3.4, -277, 0, 1, -0.25);
  c.addFlag(-3.4, -281, 0, -1, 0.35);
  c.addFlag(3.4, -281, 0, 1, -0.35);
  c.addFlag(-3.9, -352, -2.4, -1, 0.2);            // 直線の入口
  c.addFlag(3.9, -352, -2.4, 1, -0.2);
  c.addFlag(-5.4, -364.5, -2.4, -1, 0.3);          // 回 199: 直線の途中の旗
  c.addFlag(5.4, -364.5, -2.4, 1, -0.3);
  c.addCheerSign(3.6, -141, 2.4, -0.35);           // 応援の札 (高原)
  c.addCheerSign(-3.9, -388, -2.4, 0.35);          // 応援の札 (直線)
  c.addShadowCrowd(-3.4, -141, 2.4, 4, 2.4);       // 観客の影 (高原)
  c.addShadowCrowd(3.8, -400, -2.4, 5, 2.8);       // 観客の影 (直線)
  // 経路 2 系統 (分かれ道) — I47: 左 = 近い が 危ない / 右 = 遠い が 安全
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -76, y: 0 },
    { x0: 0, x1: -2.7, z0: -80, z1: -84, y: 0 }, { x: -2.7, z0: -84, z1: -108, y: 0 },
    { x: 0, z0: -108, z1: -118, y: 0 },
    { x: 0, z0: -118, z1: -130, y: 1.2 }, { x: 0, z0: -130, z1: -152, y: 2.4 },
    { x: 0, z0: -152, z1: -164, y: 1.2 }, { x: 0, z0: -164, z1: -218, y: 0 },
    { x: 0, z0: -218, z1: -230, y: 1.2 }, { x: 0, z0: -230, z1: -274, y: 1.2 },
    { x: 0, z0: -274, z1: -338, y: 0 }, { x: 0, z0: -338, z1: -350, y: -1.2 },
    { x: 0, z0: -350, z1: -430, y: -2.4 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -76, y: 0 },
    { x0: 0, x1: 2.7, z0: -80, z1: -84, y: 0 }, { x: 2.7, z0: -84, z1: -92, y: 0 },
    { x0: 2.7, x1: 5.3, z0: -90, z1: -92, y: 0 }, { x: 5.3, z0: -92, z1: -100, y: 0 },
    { x0: 5.3, x1: 2.7, z0: -100, z1: -102, y: 0 }, { x: 2.7, z0: -102, z1: -108, y: 0 },
    { x: 0, z0: -108, z1: -118, y: 0 },
    { x: 0, z0: -118, z1: -130, y: 1.2 }, { x: 0, z0: -130, z1: -152, y: 2.4 },
    { x: 0, z0: -152, z1: -164, y: 1.2 }, { x: 0, z0: -164, z1: -218, y: 0 },
    { x: 0, z0: -218, z1: -230, y: 1.2 }, { x: 0, z0: -230, z1: -274, y: 1.2 },
    { x: 0, z0: -274, z1: -338, y: 0 }, { x: 0, z0: -338, z1: -350, y: -1.2 },
    { x: 0, z0: -350, z1: -430, y: -2.4 },
  ]);
  c.finish();
  return c;
}

function buildCourse6(mats, opts) {
  // あけのいしづたみ (~412 m): 回 175 (I41 3周目) 6 本目 — 明け方 (dawn) と
  //   石柱 (columnar basalt — 遠景は 背の 高い 石柱の 林)。舞台は 同じ 雲海だが
  //   時間帯と 遠景が 新しめ (STAGE_MOODS.dawn + FAR_STYLES.dawn)。
  //   陽は 左前の 低い 方角 — 低い backlight の コース (回 205 の 深夜も
  //   前を 向くが 高い — 低い 方は 明け方だけ)。
  //   障碍 4 種類 (はねる棒・動く床・落ちる床・ふれまわる石) — 既存 5 コースに
  //   ない 組み合わせ (おす壁は ない)。
  //   流れ: スタート → 落ちる床の橋 1 → 分かれ道 → 昇り段 → 動く床の橋 1 →
  //   降り段 → ふれまわる石の高原 → 棒の路地 → 動く床の橋 2 → 昇り坂 →
  //   落ちる床の橋 2 (上段) → 降り段 → 広場 → 棒の路地 2 → 降り坂 →
  //   ゴール直線。高低差 0 → 2.4 → -2.4 (4.8 m)。
  const c = new Course(5, 'あけのいしづたみ', mats, opts);
  c.theme = 'dawn';
  // --- スタート + 落ちる床の橋 1
  c.addRoad(0, 4, -10, 10, 0);                      // スタート (広め — 門の柱も 同じ幅に 立つ)
  c.addRoad(0, -12, -18, 6, 0);                     // 休憩道
  c.addGap(-10, -3.2, 3.2);                         // スタートと 休憩道の 間に 2 m の 穴 (飛びこえる 隙間)
  c.warnBand(0, -16.5, 6, 0);                       // 落ちる床の橋 1 の 入口 (I04)
  for (let i = 0; i < 5; i++) c.addTile(0, -22 - i * 5.4, 3.8, 3.8, 0);
  c.addGap(-18, -1.6, 1.6);
  c.addGap(-23.9, -1.6, 1.6);
  c.addGap(-29.3, -1.6, 1.6);
  c.addGap(-34.7, -1.6, 1.6);
  c.addGap(-40.1, -1.6, 1.6);
  c.addRoad(0, -45.5, -52, 6, 0);                   // 橋の 着地
  // --- 分かれ道 (I47: 左 = 近い が 危ない / 右 = 遠い が 安全)
  c.addRoad(0, -52, -60, 8, 0);                     // 分かれ道 入口 (広め)
  c.addSign(2.2, -56.5, 0, true, -0.3);            // I47: 分かれ道の 看板 (左右の 矢印)
  c.addForkLights(-59, 0, -2.7, 2.7);              // I47 2周目: 車線灯 (左=危ない・右=安全)
  c.addRoad(-2.7, -60, -84, 3.4, 0);               // 左: 近い が 危ない (細い レーン + 速い 低い 棒)
  c.addSpinBar(-2.7, -66, 0, 2.0, 2.0, 0.4);        //   低い・速い (とびこえる)
  c.addSpinBar(-2.7, -76, 0, 2.2, -2.6, 1.2);      //   低い・最速・逆向き
  c.addRoad(2.7, -60, -68, 3.6, 0);                 // 右: 遠い が 安全 (外へ 回りこむ 迂回)
  c.addRoad(5.3, -66, -78, 3.6, 0);
  c.addRoad(2.7, -76, -84, 3.6, 0);
  c.addSpinBar(5.3, -72, 0, 1.8, 1.8, 2.0, { height: 1.7 }); //   右: 高い (くぐる)
  c.addRoad(0, -84, -94, 10, 0);                    // 合流 (広めの 広場)
  // --- 昇り段 + 動く床の橋 1 (y=2.4)
  c.addStairs(0, -94, -106, 5, 0, 2.4, 8);
  c.addRoad(0, -106, -109, 6, 2.4);                 // 橋の 接近
  c.warnBand(0, -107.5, 6, 2.4);
  c.addGap(-109, -2, 2);
  c.addMoving(0, -113.5, 4.0, 3.4, 2.4, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -119.0, 4.0, 3.4, 2.4, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -124.5, 4.0, 3.4, 2.4, 'x', 1.2, 1.4, 4.8);
  c.addGap(-115.2, -2, 2);
  c.addGap(-120.7, -2, 2);
  c.addRoad(0, -126, -134, 6, 2.4);                 // 橋の 着地
  // --- 降り段 + ふれまわる石の高原 (広い 道 ≥ 8 m)
  c.addStairs(0, -134, -146, 5, 2.4, 0, 8);
  c.addRoad(0, -146, -168, 9, 0);                   // 高原 (ふれまわる石)
  c.warnBand(0, -147.5, 9, 0);                      // 石のゾーン 入口 (I04)
  c.addSwingStone(0, -152, 0, { speed: 1.25, phase: 0.4 });
  c.addSwingStone(0, -162, 0, { speed: 1.45, phase: 2.2, amp: 0.9 });
  // --- 棒の 路地 1
  c.addRoad(0, -168, -196, 6, 0);
  c.warnBand(0, -169.5, 6, 0);
  c.addSpinBar(0, -172, 0, 2.4, 1.8, 0.3);          // 低い (とびこえる ∧)
  c.addSpinBar(0, -179, 0, 2.6, -1.6, 1.9, { height: 1.7 }); // 高い (くぐる ∨)・逆向き
  c.addSpinBar(0, -186, 0, 2.2, -2.5, 0.9);         // 低い・速い・逆向き
  // --- 動く床の 橋 2
  c.warnBand(0, -194.5, 6, 0);
  c.addGap(-196, -2, 2);
  c.addMoving(0, -200.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -206.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -211.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-202.2, -2, 2);
  c.addGap(-207.7, -2, 2);
  c.addRoad(0, -213, -220, 6, 0);                   // 橋の 着地
  // --- 昇り坂 (I53: 坂 — 段とは 違う リズム) + 上段の道
  c.addSlope(0, -220, -238, 5, 0, 2.4);
  c.addRoad(0, -238, -246, 6, 2.4);                 // 上段の道 (落ちる床の橋 2 への 入口)
  c.warnBand(0, -244.5, 6, 2.4);
  // --- 落ちる床の橋 2 (上段 — 4 枚)
  for (let i = 0; i < 4; i++) c.addTile(0, -250.4 - i * 5.4, 3.4, 3.4, 2.4);
  c.addGap(-246, -1.7, 1.7);
  c.addGap(-252.1, -1.7, 1.7);
  c.addGap(-257.5, -1.7, 1.7);
  c.addGap(-262.9, -1.7, 1.7);
  c.addRoad(0, -268, -278, 8, 2.4);                 // 橋の 着地 (広場)
  // --- 降り段 + 広場 + 棒の 路地 2
  c.addStairs(0, -278, -290, 5, 2.4, 0, 8);
  c.addRoad(0, -290, -300, 8, 0);                   // 広場
  c.addRoad(0, -300, -328, 6, 0);                   // 棒の 路地 2
  c.warnBand(0, -301.5, 6, 0);
  c.addSpinBar(0, -304, 0, 2.4, 1.9, 0.3);          // 低い (とびこえる)
  c.addSpinBar(0, -311, 0, 2.8, -1.4, 1.8, { height: 1.7 }); // 高い (くぐる)
  c.addSpinBar(0, -318, 0, 2.2, -2.6, 3.0);         // 低い・最速・逆向き
  // --- 降り坂 (-2.4 へ) + ゴール直線 (棒の ゾーン)
  c.addSlope(0, -328, -342, 5, 0, -2.4);
  c.addRoad(0, -342, -412, 9, -2.4);                // ゴールまで (門の柱も 同じ幅に 立つ)
  c.warnBand(0, -345.5, 9, -2.4);
  c.addSpinBar(0, -348, -2.4, 2.6, 1.7, 0.4);       // 低い 棒 (とびこえる)
  c.addSpinBar(0, -360, -2.4, 2.4, 2.0, 1.6);       // 低い 棒・速い
  c.addSpinBar(0, -374, -2.4, 2.4, -2.2, 3.0);      // 低い 棒・逆向き
  c.addSpinBar(0, -388, -2.4, 2.6, 1.8, 4.4);       // 最後の 低い 棒 (とびこえる)
  // --- チェックポイント (z 降順 — 棒の軸から ≥1.5 m / 石の z から ≥2 m /
  //   飛びこえの 縁から ≥1.5 m 後ろ)
  c.addCheckpoint(0, 0, -8, 8);
  c.addCheckpoint(0, 0, -16, 6);                    // 橋 1 の 直前 (縁 -18 から 2 m)
  c.addCheckpoint(0, 0, -48, 6);                    // 橋 1 の 着地
  c.addCheckpoint(0, 0, -56, 8);                    // 分かれ道 の 直前
  c.addCheckpoint(0, 0, -88, 8);                    // 合流の 広場
  c.addCheckpoint(0, 2.4, -107, 6);                 // 橋 1 の 接近 (縁 -109 から 2 m)
  c.addCheckpoint(0, 2.4, -130, 6);                 // 橋 1 の 着地
  c.addCheckpoint(0, 0, -149, 6);                   // 高原入口 (石 -152 の 3 m 手前)
  c.addCheckpoint(0, 0, -165, 6);                   // 高原出口 (石 -162 の 3 m 後ろ)
  c.addCheckpoint(0, 0, -170, 6);                   // 棒の 路地 1 入口 (棒 -172 の 2 m 手前)
  c.addCheckpoint(0, 0, -193, 6);                   // 橋 2 の 直前 (縁 -196 から 3 m)
  c.addCheckpoint(0, 0, -216, 6);                   // 橋 2 の 着地
  c.addCheckpoint(0, 2.4, -241, 6);                 // 上段の道 (縁 -246 から 5 m)
  c.addCheckpoint(0, 2.4, -272, 6);                 // 橋 2 の 着地 (広場)
  c.addCheckpoint(0, 0, -294, 8);                   // 広場の 真ん中
  c.addCheckpoint(0, 0, -302, 6);                   // 棒の 路地 2 入口 (棒 -304 の 2 m 手前)
  c.addCheckpoint(0, 0, -325, 6);                   // 路地 2 の 出口 (棒 -318 の 7 m 後ろ)
  c.addCheckpoint(0, -2.4, -345, 6);                // 降り坂の 下 (棒 -348 の 3 m 手前)
  c.addCheckpoint(0, -2.4, -367, 6);                // ゴール直線の 真ん中 (両側の 棒から 7 m)
  c.addGate(2, 8, 0, false);
  c.goalZ = -408;
  c.addGate(-410, 7, -2.4, true);                   // ゴール門 (低い 床 — 雲海に 近い)
  c.length = 412;
  // --- 回 175 (I41 3周目): コース装飾 (明け方 — きんいろの 明かりの柱) ---
  //   名前の札 + 明かりの柱 (高原・広場・ゴール直線) + 垂れ幕
  //   (ゴール手前) + 旗 (広場・直線の入口) + 応援の札×2 + 観客の影×2。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.3, -151, 0); c.addLantern(5.3, -151, 0);     // ふれまわる石の高原
  c.addLantern(-5.3, -163, 0); c.addLantern(5.3, -163, 0);
  c.addLantern(-4.9, -295, 0); c.addLantern(4.9, -295, 0);     // 広場
  c.addLantern(-5.4, -354, -2.4); c.addLantern(5.4, -354, -2.4); // ゴール直線
  c.addLantern(-5.4, -368, -2.4); c.addLantern(5.4, -368, -2.4);
  c.addLantern(-5.4, -382, -2.4); c.addLantern(5.4, -382, -2.4);
  c.addLantern(-5.5, -402, -2.4); c.addLantern(5.5, -402, -2.4); // ゴール手前 (垂れ幕の柱)
  c.addLantern(-5.4, -375, -2.4); c.addLantern(5.4, -375, -2.4);   // 回 199: 直線の途中 (リズム)
  c.addPennants(-5.5, -402, 0.38, 5.5, -402, 0.42, 11);          // 垂れ幕 (ゴール手前)
  c.addPennants(-5.3, -151, 2.78, 5.3, -151, 0.42, 11);          // 回 199: 垂れ幕 (高原)
  c.addFlag(-3.4, -293, 0, -1, 0.25);             // 広場の旗
  c.addFlag(3.4, -293, 0, 1, -0.25);
  c.addFlag(-3.4, -297, 0, -1, 0.35);
  c.addFlag(3.4, -297, 0, 1, -0.35);
  c.addFlag(-3.9, -344, -2.4, -1, 0.2);            // 直線の入口
  c.addFlag(3.9, -344, -2.4, 1, -0.2);
  c.addFlag(-5.4, -356.5, -2.4, -1, 0.3);          // 回 199: 直線の途中の旗
  c.addFlag(5.4, -356.5, -2.4, 1, -0.3);
  c.addCheerSign(3.6, -157, 0, -0.35);           // 応援の札 (高原)
  c.addCheerSign(-3.9, -380, -2.4, 0.35);          // 応援の札 (直線)
  c.addShadowCrowd(-3.4, -157, 0, 4, 2.4);       // 観客の影 (高原)
  c.addShadowCrowd(3.8, -392, -2.4, 5, 2.8);       // 観客の影 (直線)
  // 経路 2 系統 (分かれ道) — I47: 左 = 近い が 危ない / 右 = 遠い が 安全
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -52, y: 0 },
    { x0: 0, x1: -2.7, z0: -56, z1: -60, y: 0 }, { x: -2.7, z0: -60, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -94, y: 0 },
    { x: 0, z0: -94, z1: -106, y: 1.2 }, { x: 0, z0: -106, z1: -134, y: 2.4 },
    { x: 0, z0: -134, z1: -146, y: 1.2 }, { x: 0, z0: -146, z1: -220, y: 0 },
    { x: 0, z0: -220, z1: -238, y: 1.2 }, { x: 0, z0: -238, z1: -278, y: 2.4 },
    { x: 0, z0: -278, z1: -290, y: 1.2 }, { x: 0, z0: -290, z1: -328, y: 0 },
    { x: 0, z0: -328, z1: -342, y: -1.2 }, { x: 0, z0: -342, z1: -412, y: -2.4 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -52, y: 0 },
    { x0: 0, x1: 2.7, z0: -56, z1: -60, y: 0 }, { x: 2.7, z0: -60, z1: -68, y: 0 },
    { x0: 2.7, x1: 5.3, z0: -66, z1: -68, y: 0 }, { x: 5.3, z0: -68, z1: -76, y: 0 },
    { x0: 5.3, x1: 2.7, z0: -76, z1: -78, y: 0 }, { x: 2.7, z0: -78, z1: -84, y: 0 },
    { x: 0, z0: -84, z1: -94, y: 0 },
    { x: 0, z0: -94, z1: -106, y: 1.2 }, { x: 0, z0: -106, z1: -134, y: 2.4 },
    { x: 0, z0: -134, z1: -146, y: 1.2 }, { x: 0, z0: -146, z1: -220, y: 0 },
    { x: 0, z0: -220, z1: -238, y: 1.2 }, { x: 0, z0: -238, z1: -278, y: 2.4 },
    { x: 0, z0: -278, z1: -290, y: 1.2 }, { x: 0, z0: -290, z1: -328, y: 0 },
    { x: 0, z0: -328, z1: -342, y: -1.2 }, { x: 0, z0: -342, z1: -412, y: -2.4 },
  ]);
  c.finish();
  return c;
}

function buildCourse7(mats, opts) {
  // よよのほしみち (~415 m): 回 205 (I41 4周目) 7 本目 — 深夜 (midnight) と
  //   星の欠片 (shards — 遠景は 上下に 尖った 結晶の 双錐体 が 雲の海に 浮かぶ)。
  //   舞台は 同じ 雲海だが 時間帯 (STAGE_MOODS.midnight) と 遠景 (FAR_STYLES.midnight)
  //   が 新しめ — 夜より一段 深い 紫砂で 星と 月が 主役。
  //   障碍 4 種類 (はねる棒・おす壁・動く床・泉柱) — 既存 6 コースに
  //   ない 組み合わせ (落ちる床と ふれまわる石は ない)。
  //   流れ: スタート → 走廊 1 (おす壁) → 動く床の橋 1 → 分かれ道 →
  //   泉柱の高原 → 棒の路地 1 → 動く床の橋 2 → 走廊 2 (おす壁・上段) →
  //   泉柱の広場 → 棒の路地 2 → ゴール直線 (棒のゾーン)。
  //   高低差 0 → 2.4 → 0 → 2.4 → 0 (4.8 m)。
  const c = new Course(6, 'よよのほしみち', mats, opts);
  c.theme = 'midnight';
  // --- スタート + 走廊 1 (おす壁)
  c.addRoad(0, 4, -10, 10, 0);                      // スタート (広め — 門の柱も 同じ幅に 立つ)
  c.addRoad(0, -12, -44, 6.4, 0);                   // 走廊 1
  c.addGap(-10, -3.2, 3.2);                         // スタートと 走廊の 間に 2 m の 穴 (飛びこえる 隙間)
  c.warnBand(0, -13.5, 6.4, 0);                     // 走廊 1 入口 (I04)
  // I20: 壁の 出現間隔を ずらす (period/phase 全部 違う — 両側)
  c.addPushWall(-18, 1, 0, 3.2, 2.1, 3.6, 0.2);
  c.addPushWall(-18, -1, 0, 3.2, 2.1, 3.8, 1.5);
  c.addPushWall(-26, -1, 0, 3.2, 2.2, 3.1, 2.8);
  c.addPushWall(-26, 1, 0, 3.2, 2.2, 3.3, 3.6);
  c.addPushWall(-34, 1, 0, 3.2, 2.3, 2.9, 4.9);
  c.addPushWall(-34, -1, 0, 3.2, 2.3, 3.0, 5.8);
  // --- 休憩道 + 動く床の橋 1
  c.addRoad(0, -44, -52, 6, 0);
  c.warnBand(0, -50.5, 6, 0);
  c.addGap(-52, -2, 2);
  c.addMoving(0, -56.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -62.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -67.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-58.2, -2, 2);
  c.addGap(-63.7, -2, 2);
  c.addRoad(0, -69, -76, 6, 0);                     // 橋の 着地
  // --- 分かれ道 (I47: 左 = 近い が 危ない / 右 = 遠い が 安全)
  c.addRoad(0, -76, -84, 8, 0);                     // 分かれ道 入口 (広め)
  c.addSign(2.2, -80.5, 0, true, -0.3);            // I47: 分かれ道の 看板
  c.addForkLights(-83, 0, -2.7, 2.7);              // I47 2周目: 車線灯 (左=危ない・右=安全)
  c.addRoad(-2.7, -84, -108, 3.4, 0);               // 左: 近い が 危ない (細い レーン + 速い 低い 棒)
  c.addSpinBar(-2.7, -92, 0, 2.0, 2.0, 0.4);        //   低い・速い (とびこえる)
  c.addSpinBar(-2.7, -102, 0, 2.2, -2.6, 1.2);      //   低い・最速・逆向き
  c.addRoad(2.7, -84, -92, 3.6, 0);                 // 右: 遠い が 安全 (外へ 回りこむ 迂回)
  c.addRoad(5.3, -90, -102, 3.6, 0);
  c.addRoad(2.7, -100, -108, 3.6, 0);
  c.addSpinBar(5.3, -96, 0, 1.8, 1.8, 2.0, { height: 1.7 }); //   右: 高い (くぐる)
  c.addRoad(0, -108, -118, 10, 0);                  // 合流 (広めの 広場)
  // --- 昇り段 + 泉柱の高原 (広い 道 ≥ 8 m)
  c.addStairs(0, -118, -130, 5, 0, 2.4, 8);
  c.addRoad(0, -130, -158, 9, 2.4);                 // 高原 (泉柱)
  c.warnBand(0, -131.5, 9, 2.4);                    // 泉柱のゾーン 入口 (I04)
  c.addPopPillarGroup(0, -140, 2.4, { period: 3.2, phase: 0.20 });
  c.addPopPillarGroup(0, -152, 2.4, { period: 3.0, phase: 0.65 });
  // --- 降り段 + 棒の路地 1
  c.addStairs(0, -158, -170, 5, 2.4, 0, 8);
  c.addRoad(0, -170, -198, 6, 0);
  c.warnBand(0, -171.5, 6, 0);
  c.addSpinBar(0, -174, 0, 2.4, 1.8, 0.3);          // 低い (とびこえる ∧)
  c.addSpinBar(0, -181, 0, 2.6, -1.6, 1.9, { height: 1.7 }); // 高い (くぐる ∨)・逆向き
  c.addSpinBar(0, -188, 0, 2.2, -2.5, 0.9);         // 低い・速い・逆向き
  // --- 動く床の橋 2
  c.warnBand(0, -196.5, 6, 0);
  c.addGap(-198, -2, 2);
  c.addMoving(0, -202.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 0);
  c.addMoving(0, -208.0, 4.0, 3.4, 0, 'x', 1.2, 1.4, 2.4);
  c.addMoving(0, -213.5, 4.0, 3.4, 0, 'x', 1.2, 1.4, 4.8);
  c.addGap(-204.2, -2, 2);
  c.addGap(-209.7, -2, 2);
  c.addRoad(0, -215, -224, 6, 0);                   // 橋の 着地
  // --- 昇り段 + 走廊 2 (おす壁 — 走廊 1 と 違う リズム・上段)
  c.addStairs(0, -224, -236, 5, 0, 2.4, 8);
  c.addRoad(0, -236, -268, 6.4, 2.4);
  c.warnBand(0, -237.5, 6.4, 2.4);
  c.addPushWall(-242, -1, 2.4, 3.2, 2.2, 3.4, 0.5);
  c.addPushWall(-242, 1, 2.4, 3.2, 2.2, 3.5, 1.8);
  c.addPushWall(-250, 1, 2.4, 3.2, 2.4, 2.8, 3.1);
  c.addPushWall(-250, -1, 2.4, 3.2, 2.4, 2.9, 4.2);
  c.addPushWall(-258, -1, 2.4, 3.2, 2.5, 2.7, 5.3);
  c.addPushWall(-258, 1, 2.4, 3.2, 2.5, 2.8, 0.9);
  // --- 降り段 + 泉柱の広場
  c.addStairs(0, -268, -280, 5, 2.4, 0, 8);
  c.addRoad(0, -280, -306, 9, 0);                   // 広場 (泉柱)
  c.warnBand(0, -281.5, 9, 0);
  c.addPopPillarGroup(0, -292, 0, { period: 3.4, phase: 0.40 });
  // --- 棒の路地 2
  c.addRoad(0, -306, -334, 6, 0);
  c.warnBand(0, -307.5, 6, 0);
  c.addSpinBar(0, -310, 0, 2.4, 1.9, 0.3);          // 低い (とびこえる)
  c.addSpinBar(0, -317, 0, 2.8, -1.4, 1.8, { height: 1.7 }); // 高い (くぐる)
  c.addSpinBar(0, -324, 0, 2.2, -2.6, 3.0);         // 低い・最速・逆向き
  // --- ゴール直線 (棒のゾーン)
  c.addRoad(0, -334, -415, 9, 0);                   // ゴールまで (門の柱も 同じ幅に 立つ)
  c.warnBand(0, -337.5, 9, 0);
  c.addSpinBar(0, -342, 0, 2.6, 1.7, 0.4);          // 低い 棒 (とびこえる)
  c.addSpinBar(0, -354, 0, 2.4, 2.0, 1.6);          // 低い 棒・速い
  c.addSpinBar(0, -368, 0, 2.4, -2.2, 3.0);         // 低い 棒・逆向き
  c.addSpinBar(0, -382, 0, 2.6, 1.8, 4.4);          // 最後の 低い 棒 (とびこえる)
  // --- チェックポイント (z 降順 — 棒の軸から ≥1.5 m / 泉柱の z から ≥4 m /
  //   飛びこえの縁から ≥1.5 m 後ろ)
  c.addCheckpoint(0, 0, -8, 8);
  c.addCheckpoint(0, 0, -16, 6);                    // 走廊 1 の 入口
  c.addCheckpoint(0, 0, -48, 6);                    // 橋 1 の 直前 (縁 -52 から 4 m)
  c.addCheckpoint(0, 0, -72, 6);                    // 橋 1 の 着地
  c.addCheckpoint(0, 0, -80, 8);                    // 分かれ道 の 直前
  c.addCheckpoint(0, 0, -112, 8);                   // 合流の 広場
  c.addCheckpoint(0, 2.4, -134, 6);                 // 高原入口 (柱 -140 の 6 m 手前)
  c.addCheckpoint(0, 2.4, -156, 6);                 // 高原出口 (柱 -152 の 4 m 後ろ)
  c.addCheckpoint(0, 0, -172, 6);                   // 路地 1 入口 (棒 -174 の 2 m 手前)
  c.addCheckpoint(0, 0, -195, 6);                   // 橋 2 の 直前 (縁 -198 から 3 m)
  c.addCheckpoint(0, 0, -219, 6);                   // 橋 2 の 着地
  c.addCheckpoint(0, 2.4, -240, 6);                 // 走廊 2 の 入口
  c.addCheckpoint(0, 2.4, -264, 6);                 // 走廊 2 の 出口
  c.addCheckpoint(0, 0, -285, 8);                   // 広場入口 (柱 -292 の 7 m 手前)
  c.addCheckpoint(0, 0, -303, 6);                   // 広場出口 (柱 -292 の 11 m 後ろ)
  c.addCheckpoint(0, 0, -308, 6);                   // 路地 2 入口 (棒 -310 の 2 m 手前)
  c.addCheckpoint(0, 0, -331, 6);                   // 路地 2 の 出口 (棒 -324 の 7 m 後ろ)
  c.addCheckpoint(0, 0, -338, 6);                   // 直線の入口 (棒 -342 の 4 m 手前)
  c.addCheckpoint(0, 0, -360, 6);                   // 直線の真ん中 (両側の 棒から 6 m 以上)
  c.addCheckpoint(0, 0, -390, 6);                   // 直線の奥 (棒 -382 の 8 m 後ろ)
  c.addGate(2, 8, 0, false);
  c.goalZ = -411;
  c.addGate(-413, 7, 0, true);                      // ゴール門
  c.length = 415;
  // --- コース装飾 (深夜 — すみれいろの 明かりの柱 + きんいろの ゴール飾り) ---
  //   名前の札 + 明かりの柱 (高原・広場は すみれ / ゴール直線は きんいろ) +
  //   垂れ幕 (ゴール手前) + 旗 (広場・直線の入口) + 応援の札×2 + 観客の影×2。
  c.nameMat = new THREE.MeshStandardMaterial({ map: makeNameSignTexture(c.name), roughness: 0.8, metalness: 0.05, envMapIntensity: 0.25 });
  c.ownMats.push(c.nameMat);
  c.addNameSign(3.8, -9.5, 0, -0.35);              // コース名 (スタート道の 右縁)
  c.addLantern(-5.3, -136, 2.4, 'violet'); c.addLantern(5.3, -136, 2.4, 'violet');   // 泉柱の高原
  c.addLantern(-5.3, -152, 2.4, 'violet'); c.addLantern(5.3, -152, 2.4, 'violet');
  c.addLantern(-4.9, -284, 0, 'violet'); c.addLantern(4.9, -284, 0, 'violet');       // 泉柱の広場
  c.addLantern(-4.9, -300, 0, 'violet'); c.addLantern(4.9, -300, 0, 'violet');
  c.addLantern(-5.4, -344, 0); c.addLantern(5.4, -344, 0);       // ゴール直線 (きんいろ)
  c.addLantern(-5.4, -358, 0); c.addLantern(5.4, -358, 0);
  c.addLantern(-5.4, -372, 0); c.addLantern(5.4, -372, 0);
  c.addLantern(-5.5, -403, 0); c.addLantern(5.5, -403, 0);       // ゴール手前 (垂れ幕の柱)
  c.addPennants(-5.5, -403, 0.38, 5.5, -403, 0.42, 11);          // 垂れ幕 (ゴール手前)
  c.addPennants(-5.3, -136, 2.78, 5.3, -136, 0.42, 11);          // 垂れ幕 (高原)
  c.addFlag(-3.4, -283, 0, -1, 0.25);             // 広場の旗
  c.addFlag(3.4, -283, 0, 1, -0.25);
  c.addFlag(-3.4, -287, 0, -1, 0.35);
  c.addFlag(3.4, -287, 0, 1, -0.35);
  c.addFlag(-3.9, -336, 0, -1, 0.2);              // 直線の入口
  c.addFlag(3.9, -336, 0, 1, -0.2);
  c.addFlag(-5.4, -350.5, 0, -1, 0.3);            // 直線の途中の旗
  c.addFlag(5.4, -350.5, 0, 1, -0.3);
  c.addCheerSign(3.6, -146, 2.4, -0.35);          // 応援の札 (高原)
  c.addCheerSign(-3.9, -376, 0, 0.35);            // 応援の札 (直線)
  c.addShadowCrowd(-3.4, -146, 2.4, 4, 2.4);      // 観客の影 (高原)
  c.addShadowCrowd(3.8, -386, 0, 5, 2.8);         // 観客の影 (直線)
  // 経路 2 系統 (分かれ道) — I47: 左 = 近い が 危ない / 右 = 遠い が 安全
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -76, y: 0 },
    { x0: 0, x1: -2.7, z0: -80, z1: -84, y: 0 }, { x: -2.7, z0: -84, z1: -108, y: 0 },
    { x: 0, z0: -108, z1: -118, y: 0 },
    { x: 0, z0: -118, z1: -130, y: 1.2 }, { x: 0, z0: -130, z1: -158, y: 2.4 },
    { x: 0, z0: -158, z1: -170, y: 1.2 }, { x: 0, z0: -170, z1: -224, y: 0 },
    { x: 0, z0: -224, z1: -236, y: 1.2 }, { x: 0, z0: -236, z1: -268, y: 2.4 },
    { x: 0, z0: -268, z1: -280, y: 1.2 }, { x: 0, z0: -280, z1: -415, y: 0 },
  ], { danger: true });
  c.addRoute([
    { x: 0, z0: 0, z1: -10, y: 0 }, { x: 0, z0: -12, z1: -76, y: 0 },
    { x0: 0, x1: 2.7, z0: -80, z1: -84, y: 0 }, { x: 2.7, z0: -84, z1: -92, y: 0 },
    { x0: 2.7, x1: 5.3, z0: -90, z1: -92, y: 0 }, { x: 5.3, z0: -92, z1: -102, y: 0 },
    { x0: 5.3, x1: 2.7, z0: -100, z1: -102, y: 0 }, { x: 2.7, z0: -102, z1: -108, y: 0 },
    { x: 0, z0: -108, z1: -118, y: 0 },
    { x: 0, z0: -118, z1: -130, y: 1.2 }, { x: 0, z0: -130, z1: -158, y: 2.4 },
    { x: 0, z0: -158, z1: -170, y: 1.2 }, { x: 0, z0: -170, z1: -224, y: 0 },
    { x: 0, z0: -224, z1: -236, y: 1.2 }, { x: 0, z0: -236, z1: -268, y: 2.4 },
    { x: 0, z0: -268, z1: -280, y: 1.2 }, { x: 0, z0: -280, z1: -415, y: 0 },
  ]);
  c.finish();
  return c;
}

export function buildCourses(opts = {}) {
  const mats = makeMaterials();
  // I53 (回 127): 4 本目「くものこうかいだん」— 高低差 ≥ 10 m の
  //   坂と段。(4 本目は 回 114 で 失われたため コードでは 4 番目 = index 3。)
  //   回 145 (I70): 5 本目「まひるのいしづたみ」(正午・いしづたみ) を 追加。
  //   回 175 (I41 3周目): 6 本目「あけのいしづたみ」(明け方・石柱) を 追加。
  //   回 205 (I41 4周目): 7 本目「よよのほしみち」(深夜・星の欠片) を 追加。
  //   R2 は この 5 つ (朝 / 雲の階段 / 正午 / 明け方 / 深夜) から 1 ゲームに 1度だけ
  //   選ぶ (main.js の roundPlan)。
  const courses = [buildCourse1(mats, opts), buildCourse2(mats, opts), buildCourse3(mats, opts), buildCourse4(mats, opts), buildCourse5(mats, opts), buildCourse6(mats, opts), buildCourse7(mats, opts)];
  // I14: 材質は 3 コースで共有。teardown 時にdisposeCourseMaterials(courses.mats)
  // で まとめて 解放できるように 配列に 添えておく。
  courses.mats = mats;
  return courses;
}

// I14 後片付け: 共有材質 + その上の模様 (texture) をすべて解放する。
// 全コースの dispose() と 合わせて 使う (1 回だけ呼ぶこと)。
// I14 2周目: map だけでなく 材質の texture スロットを 全部 解放する。
//   道の材質は roughnessMap をもつ (回 50) ので、map だけ 解放すると
//   roughnessMap が 漏れていた。isTexture をもつ プロパティを 一般に 拾うので、
//   将来 normalMap などの スロットが 増えても 漏れない。
export function disposeCourseMaterials(mats) {
  // I14 3周目: 冪等 — 2 回目に 呼ばれても 何もしない (以前は 毎回
  //   材質と 模様を 解放して いて、teardown の 再実行で 二重解放に なっていた)。
  //   フラグは 回し終わってから 立てる (Object.keys(mats) の 回しに
  //   _disposed が 混ざらないように)。
  if (mats._disposed) return;
  for (const k of Object.keys(mats)) {
    const m = mats[k];
    if (!m) continue;
    for (const key of Object.keys(m)) {
      const v = m[key];
      if (v && v.isTexture) v.dispose();
    }
    m.dispose();
  }
  mats._disposed = true;
}

export { Course, WALL_H, WALL_T, BAR_Y, ROAD_H };