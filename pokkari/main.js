// main.js — ぽっかり町のおかたづけ (土台)
import * as THREE from 'three';
import { createTown, KINDS, BENCH_KINDS, PALETTES } from './town.js';
import { createHarbor, BENCH_KINDS as HARBOR_BENCH_KINDS } from './harbor.js'; // 面2「港」専用の地形と物 (回13)
import { createPark, BENCH_KINDS as PARK_BENCH_KINDS } from './park.js'; // 面3「遊園地」専用の地形と物 (回14)
import { createSnow, BENCH_KINDS as SNOW_BENCH_KINDS } from './snow.js'; // 面4「雪の温泉の里」専用の地形と物 (回16)
import { createCity, BENCH_KINDS as CITY_BENCH_KINDS } from './city.js'; // 面5「大きなビルの街」専用の地形と物 (回17・InstancedMesh)
import { judge, canFall, eatEntry, stateLists, benchTrimOrder, GROWTH, HOLE_MAX, TIERS, tierThreshold, bandFor, nextBandFor, bandProgress, bandRemain, bandThresholdText, growMsgText, bandNextText, growthNeeded, goalProgress, STAGES, stageOutcome, advanceAction, loseText, loseInfoText, nextStageAfterClear, starsFor, starTickFracs, starNextText, clearTimeText, coinsFor, comboMult, chainStep, bestSpotIndex, SHOP, SHOP_KEYS, pricesFor, shopRowInfo, appliedEffects, shopChips, shopDetailText, startHoleR, stageTimeFor, speedFor, STAGE_LOOK, LIGHT_RIG, MOVE, stepMove, camAim } from './rules.js'; // 大きさの決まりは rules.js の 1 関数だけ・near/targets/goals/eatLog も rules.js (回38)・勝ち負けの判定も rules.js (回40)・買い物も rules.js (回18・行の情報は回54・HUD の札は回88・効き目の数値は回122)・動きの机械も rules.js (回44)
import { createAudio, musicRateFor, fallKindFor, panFor } from './audio.js'; // 効果音と音楽 (WebAudio で合成・M でミュート・回116: pan は audio.js の panFor)
import { createGrid } from './grid.js'; // 近い物だけ調べる格子 (回24・pure module)
import { drawIcon, GOAL_ICON, BAND_ICON, BAND_NONE_ICON, SHOP_ICON, ICON_KINDS } from './icons.js'; // HUD の絵 (回21・pure module・買い物の絵は回58)
import { drawLogo } from './logo.js'; // タイトルのロゴ (回22・pure module)
import { makeRivals, stepRival, checkEats, threatRing, isEdible, rivalCountForStage, claimedTargets } from './rivals.js'; // 競う相手の穴 (回27・見た目 I25・回51 で 2 周目・回85 で 3 周目・回130 で 4 周目)
import { loadRecords, saveRecords, mergeRecord, emptyRecords, kindLabel } from './records.js'; // 全部の面が終わった画面の記録 (回35・pure module)

// ---------- renderer / scene ----------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.shadowMap.enabled = true;
// PCF + radius: 影の縁を radius 分だけぼかす (やわらかい昼の影)。PCFSoft は radius が効かない。
renderer.shadowMap.type = THREE.PCFShadowMap;
// 影のマップは「場面が変わった時だけ」書き直す (回24・重さの回):
// 町の物は動かない・太陽も動かない・穴は影を落とさない・落下物は影なし。
// 毎フレーム影を描くのは浪费なので autoUpdate を切り、
// 物が増えた/落ち始めた/消えた時にだけ needsUpdate を立てる
// (three は needsUpdate で 1 回だけ影を描いてから自分で下ろす)。
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true; // 初回は必ず影を描く
function shadowsDirty() { renderer.shadowMap.needsUpdate = true; }

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9fd4f5);
scene.fog = new THREE.Fog(0xcfe9f8, 100, 220);

const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

// ---------- 光 (昼: 太陽 + 半球 + 寒色の差し光) ----------
// 向き・強さ・影の形は rules.js の LIGHT_RIG (回43: look.test / shadow.test と同じ源)。
// 半球光: 空の青い光 + 地面からの反射 (物と地面の色の中間)
const hemi = new THREE.HemisphereLight(0xb9dcff, 0xa3b073, LIGHT_RIG.hemiIntensity); // 回147: 地面の反射を 芝の緑へ (STAGE_LOOK[1] と 同じ)
hemi.userData.keep = true;
scene.add(hemi);
// 太陽: 暖色の平行光 + やわらかい影 (PCF radius で縁をぼかす・回78: 半径 4.2)
const sun = new THREE.DirectionalLight(0xffe6b4, LIGHT_RIG.sunIntensity); // 回112: STAGE_LOOK[1].sun と 同じ 暖さ (applyLook が 面のたびに 差し替える)
sun.position.set(LIGHT_RIG.sunPos[0], LIGHT_RIG.sunPos[1], LIGHT_RIG.sunPos[2]);
sun.castShadow = true;
sun.shadow.mapSize.set(LIGHT_RIG.shadowMapSize, LIGHT_RIG.shadowMapSize);
sun.shadow.camera.left = -LIGHT_RIG.shadowBox;
sun.shadow.camera.right = LIGHT_RIG.shadowBox;
sun.shadow.camera.top = LIGHT_RIG.shadowBox;
sun.shadow.camera.bottom = -LIGHT_RIG.shadowBox;
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 160;
sun.shadow.bias = LIGHT_RIG.shadowBias; // 回28: 影の根はがれ (peter-panning) を減らす
sun.shadow.normalBias = LIGHT_RIG.shadowNormalBias; // 受け側のサンプリングを法線へずらす (根の影を残す)
sun.shadow.radius = LIGHT_RIG.shadowRadius; // 影の縁のぼけ (texel 約 4.2 ぶん ≈ 25cm の半影 — 回78)
scene.add(sun);
scene.add(sun.target);
sun.userData.keep = true; // reset() の地形掃除の対象外
sun.target.userData.keep = true;
// 差し光: 太陽とほぼ逆向きの低い位置からの寒色 (影の面が黒く沈まない・ART の「影に青」)。
// 回78: 低くしたぶん 地面は 洗いすぎず、影の側面 ( Vertical な面) だけ 青く 上がる。
const fill = new THREE.DirectionalLight(0x82b2ff, LIGHT_RIG.fillIntensity); // 回147: 影の青を 一段 深く (STAGE_LOOK[1] と 同じ)
fill.position.set(LIGHT_RIG.fillPos[0], LIGHT_RIG.fillPos[1], LIGHT_RIG.fillPos[2]);
fill.userData.keep = true;
scene.add(fill);

// 面の見た目 (空・霧・光の色) は rules.js の STAGE_LOOK (回34: test/look.test.mjs が読む)。
function applyLook(stage) {
  const look = STAGE_LOOK[stage] || STAGE_LOOK[1];
  scene.background.setHex(look.sky);
  scene.fog.color.setHex(look.fog);
  hemi.color.setHex(look.hemiSky);
  hemi.groundColor.setHex(look.hemiGround);
  sun.color.setHex(look.sun);
  fill.color.setHex(look.fill);
  // 回69: 面ごとの強さの倍率 (STAGE_LOOK の sunI/hemiI/fillI・無ければ 1)。
  // 面 1 は 1 のままで点検の較正点 (look.test) を壊さない。
  sun.intensity = LIGHT_RIG.sunIntensity * (look.sunI || 1);
  hemi.intensity = LIGHT_RIG.hemiIntensity * (look.hemiI || 1);
  fill.intensity = LIGHT_RIG.fillIntensity * (look.fillI || 1);
}

// ---------- 穴の uniforms (地面の discard 用) ----------
const holeU = {
  pos: { value: new THREE.Vector2(0, 16) },
  r: { value: 1.0 },
};
function holeAware(mat) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uHolePos = holeU.pos;
    s.uniforms.uHoleR = holeU.r;
    s.vertexShader = 'varying vec3 vWPos;\n' + s.vertexShader.replace(
      '#include <begin_vertex>',
      '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
    );
    s.fragmentShader = 'varying vec3 vWPos;\nuniform vec2 uHolePos;\nuniform float uHoleR;\n' +
      s.fragmentShader.replace(
        '#include <clipping_planes_fragment>',
        '#include <clipping_planes_fragment>\n  vec2 dH = vWPos.xz - uHolePos;\n  if (dot(dH, dH) < uHoleR * uHoleR) discard;'
      );
  };
  return mat;
}

// ---------- 地面 (若草のノイズ模様・回61 で 2 周目) ----------
// 回61: 大きい 明暗の 斑 (草の 茂みと 空の 影) と 短い 草の 筋を 足す。
// 斑と 筋は 中性色 (白と 黒を うすく) なので 面の 地面の 色 (雪も 金も)
// そのままで 効く。repeat は 従来どおり 28。
function noiseTexture(base, spot) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 128, 128);
  // 大きい 明暗の 斑 (端を越えた斑は 9 か所に 書いて つなぐ — 目印なく タイルできる)
  const patches = [[24, 30, 26, 1], [86, 14, 20, -1], [52, 78, 30, 1], [110, 96, 24, -1],
    [14, 104, 22, 1], [96, 52, 18, -1], [40, 120, 16, 1], [122, 122, 18, -1]];
  for (const [px, py, pr, lightSide] of patches) {
    for (let ox = -1; ox <= 1; ox++) for (let oy = -1; oy <= 1; oy++) {
      const x = px + ox * 128, y = py + oy * 128;
      if (x + pr < 0 || x - pr > 128 || y + pr < 0 || y - pr > 128) continue;
      const grad = g.createRadialGradient(x, y, 0, x, y, pr);
      grad.addColorStop(0, lightSide > 0 ? 'rgba(255,255,240,0.10)' : 'rgba(30,44,24,0.10)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.arc(x, y, pr, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.fillStyle = spot;
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    g.fillRect(x, y, 2 + Math.random() * 3, 1 + Math.random() * 2);
  }
  // 短い 草の 筋 (中性の 明暗 — どの 面の 地面でも 使える)
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255,255,255,0.10)' : 'rgba(20,30,16,0.10)';
    g.fillRect(x, y, 1, 2 + Math.random() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(28, 28);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const groundMat = holeAware(new THREE.MeshLambertMaterial({ map: noiseTexture('#9cc973', '#8fbd66') }));
const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), groundMat);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
ground.userData.keep = true; // reset() でも消さない物 (地形の掃除の対象外)
scene.add(ground);

// ---------- 流れる雲の影 (回32・動く町) ----------
// 町全体を覆う大きい平面 (地面より少し上)。暗い玉の模様 (canvas) を
// ゆっくりずらす (texture の offset)。面の平面 (広場のふち 0.052 まで) より上、
// 接地の影 (0.06) より下。holeAware なので穴の中では消える (地面と同じ uniform)。
// 影マップには影響しない (Basic・影は落とさない)。draw call +1・三角形 +2。
function cloudShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  // 玉の並び [x, y, 広さ]。端を越えた玉は 9 か所に書いてつなぐ (目印なくタイルできる)
  // 回101: 玉を 横に 伸ばす (風に 伸びた 雲 — 円で なく 筋のように 流れる)
  const blobs = [[40, 60, 46], [150, 30, 38], [210, 120, 50], [90, 170, 42],
    [190, 210, 40], [20, 230, 34], [120, 100, 30], [240, 40, 30]];
  for (const [bx, by, br] of blobs) {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const x = bx + ox * 256, y = by + oy * 256;
        if (x + br * 2 < 0 || x - br * 2 > 256 || y + br < 0 || y - br > 256) continue;
        g.save();
        g.translate(x, y);
        g.scale(2.0, 0.72); // 風に 伸びた 雲 (横に 長い)
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, br);
        grad.addColorStop(0, 'rgba(44,58,78,0.5)');
        grad.addColorStop(0.7, 'rgba(44,58,78,0.26)');
        grad.addColorStop(1, 'rgba(44,58,78,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, br, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 回63: opacity 0.55 → 0.45。雲の影が濃すぎると 太陽の影と 接地の影が
// 混ざって 「汚い 暗い 染み」 になった。少し 薄くして 3 層 (雲 / 太陽 / 接地)
// を 別々に 読めるように。
const cloudMat = holeAware(new THREE.MeshBasicMaterial({
  map: cloudShadowTexture(), transparent: true, depthWrite: false, opacity: 0.45,
}));
const cloudShadow = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), cloudMat);
cloudShadow.rotation.x = -Math.PI / 2;
cloudShadow.position.y = 0.058;
cloudShadow.renderOrder = 1; // 接地の影 (2) の下・不透明の面の平面の上
cloudShadow.userData.keep = true; // 面が変わっても消さない (雲は町全体のもの)
scene.add(cloudShadow);

// 回67 (動く町 2 周目): 雲の影を 2 層に する (視差)。
// 上の層 (0.058) と 別の 模様の 下の層 (0.0565) を 違う 速さ・違う 向きで
// 流すので、雲が 2 枚 重なって 流れる 感じになる。下の層は 薄く (0.2)。
// 面の平面 (0.052 まで) と 4.5mm の 隙間 — カメラ (near 0.1) では 十分。
function cloudShadowTexture2() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  // 上の層と 違う 玉の 並び (大きめ・多め)。回101: 横に 伸ばした 筋 (上の層と 同じ 組み)
  const blobs = [[70, 40, 52], [180, 80, 44], [30, 140, 40], [140, 180, 56],
    [230, 200, 38], [100, 110, 26], [210, 20, 30], [20, 60, 24]];
  for (const [bx, by, br] of blobs) {
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const x = bx + ox * 256, y = by + oy * 256;
        if (x + br * 2 < 0 || x - br * 2 > 256 || y + br < 0 || y - br > 256) continue;
        g.save();
        g.translate(x, y);
        g.scale(1.7, 0.8); // 上の層 (2.0)と 違う 伸び方 (2 枚の 雲で 違う 風)
        const grad = g.createRadialGradient(0, 0, 0, 0, 0, br);
        grad.addColorStop(0, 'rgba(44,58,78,0.42)');
        grad.addColorStop(0.7, 'rgba(44,58,78,0.2)');
        grad.addColorStop(1, 'rgba(44,58,78,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.arc(0, 0, br, 0, Math.PI * 2);
        g.fill();
        g.restore();
      }
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3); // 上の層 (2,2) と 違う 大きさの 雲
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const cloudMat2 = holeAware(new THREE.MeshBasicMaterial({
  map: cloudShadowTexture2(), transparent: true, depthWrite: false, opacity: 0.2,
}));
const cloudShadow2 = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), cloudMat2);
cloudShadow2.rotation.x = -Math.PI / 2;
cloudShadow2.position.y = 0.0565;
cloudShadow2.renderOrder = 1;
cloudShadow2.userData.keep = true;
scene.add(cloudShadow2);

// 面の地面の色 (ノイズ模様を作り直す)
function setGround(stage) {
  const pal = PALETTES[(stage - 1) % PALETTES.length];
  if (groundMat.map) groundMat.map.dispose();
  groundMat.map = noiseTexture(pal.ground, pal.spot);
  groundMat.needsUpdate = true;
}

// ---------- 町の物 ----------
// 面 2 は港 (harbor.js)、面 3 は遊園地 (park.js)、面 4 は雪の温泉の里 (snow.js)、他は町 (town.js)。
function makeTown(stage) {
  if (stage === 2) return createHarbor(scene, holeAware, stage);
  if (stage === 3) return createPark(scene, holeAware, stage);
  if (stage === 4) return createSnow(scene, holeAware, stage);
  if (stage === 5) return createCity(scene, holeAware, clipMaterial, stage); // 面5 は clip を共有
  return createTown(scene, holeAware, stage);
}
// bench(n) が置く物の一覧 (面で差し替える)
const BENCH_BY_STAGE = { 2: HARBOR_BENCH_KINDS, 3: PARK_BENCH_KINDS, 4: SNOW_BENCH_KINDS, 5: CITY_BENCH_KINDS };
let town = makeTown(1);
let objects = town.objects;
let benchKinds = BENCH_KINDS;

// ---------- 動く町 (回32) ----------
// 面の builder が返す anim (風車・観覧車・水面・ゆれる木…) を毎フレーム回す。
// 一時停止では frame の早い return で止まる (画面は凍って描画だけ続ける)。
let townAnim = town.anim || [];
// はためく旗 (userData.wave が付いた mesh)。面のたびに集め直す。
// 回67: builder が 返す 装飾の旗 (town.wavers — 物ではない 風車の旗 など)
// も 集める。はためきの 基準 (面の向き) を 集めた時に 覚える。
const wavers = [];
function collectWavers() {
  wavers.length = 0;
  for (const o of objects) {
    o.group.traverse((m) => {
      if (m.userData && m.userData.wave !== undefined) wavers.push(m);
    });
  }
  for (const m of (town.wavers || [])) wavers.push(m);
  for (const w of wavers) {
    if (w.userData.baseRotY === undefined) {
      w.userData.baseRotY = w.rotation.y;
      w.userData.baseRotZ = w.rotation.z;
    }
  }
}
collectWavers(); // 最初の町 (タイトル) も

// ---------- 格子と「動いている物」のリスト (回24) ----------
// 面 1〜4 の物は個別の Mesh なので、毎フレーム全部の物を調べるのは
// 物が増えた時 (bench) にもったいない。8m 方目の格子から穴の近くだけ
// 取り出し、落下中とはぐれ物だけを別々に追いかける。
const grid = createGrid(8);
const fallingList = [];     // 落下中の物 (毎フレーム動きの計算が要る物だけ)
const wobbling = new Set(); // 縁で揺れている物 (穴が離したら元に戻す)
let maxHalf = 2.25;         // 一番大きい物の size の半分 (揺れ範囲の上限)
const nearScratch = [];     // grid.query の取り出し配列 (再利用)
function rebuildGrid() {
  grid.rebuild(objects);
  let mh = 0;
  for (const o of objects) if (o.size > mh) mh = o.size;
  maxHalf = mh * 0.5;
  fallingList.length = 0;
  wobbling.clear();
}
rebuildGrid(); // 最初の町 (タイトル) も格子に入れる

// ---------- 接地の影 (回28・見た目 I26・回63 で 2 周目・回97 で 3 周目) ----------
// 太陽の影は縁がぼけていて、幹の薄い物は根元まで影が届かない (物が浮いて見える)。
// 物の真下にやわらかい暗い円 (接地の影) を置く。面の全部の平面 (広場のふち 0.052 まで)
// より上、縁の torus (中心 0.07) より下の高さ。
// 回97: 模様の核を 足元へ 寄せて 青み・太陽の影の 向きへ 延ばす (下の 注釈)。
// 面ごとの InstancedMesh 1 枚 (draw call +1)。holeAware なので穴の中では消える
// (地面と同じ uniform → 穴が動いてもちらつかない)。落下中は縮んで消える。
const CONTACT_Y = 0.06;
function contactTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  // 回97 (3 周目): 暗さを 中心の附近 (足元) に 寄せる + 青み。
  // 回131 (4 周目): 核から 裾へ 一気に 薄く していた のを やめ、
  // 暗さを 「足元の 台地」 として 物の ふち (t = 1/1.5 ≈ 0.67) まで 保つ。
  // 前の 模様は t=0.55 で 0.30 まで 落ちて いて、大きい 物 (家・車) では
  // ふちの すぐ外が 薄い 肩になって 足が 「地面に 座って」 いない ように
  // 見えた (play.png / start.png の 家の ふち・車の 横)。台地は 物の下に
  // 隠れて、見えるのは ふちから 外へ の 単調な 薄れ (染みの 輪は できない)。
  // 薄い 物 (街灯・木) は 台地が 丸ごと 見えて 「根に 座る」 暗さになる。
  // 色は 深い 青 (ART: 影に 青) — 純粋な 黒より 「影」に 読める。
  grad.addColorStop(0, 'rgba(20,28,46,0.36)');
  grad.addColorStop(0.3, 'rgba(18,26,44,0.44)');
  grad.addColorStop(0.62, 'rgba(20,28,46,0.42)');
  grad.addColorStop(0.8, 'rgba(22,30,48,0.24)');
  grad.addColorStop(0.92, 'rgba(22,30,48,0.10)');
  grad.addColorStop(1, 'rgba(22,30,48,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const contactGeo = new THREE.CircleGeometry(1, 18);
contactGeo.rotateX(-Math.PI / 2);
// 回97: 接地の影を 太陽の影の 向き (地面での 影の 流れ) へ 延ばす。
// 影は 太陽の逆向き (-sunPos.x, -sunPos.z) へ 流れる。接地の影を その
// 向きに 1.22 倍・垂直に 0.92 倍 すると、接地の影と 太陽の影が 同じ
// 向きで つながり、「丸い 貼り物」では なく 「ひとつの 影」に 読める。
// geometry に 焼き込むので instance ごとに 余計な 計算は ない
// (instance matrix は 従来どおり の scale + position のまま)。
{
  const sx = -LIGHT_RIG.sunPos[0], sz = -LIGHT_RIG.sunPos[2];
  const sl = Math.hypot(sx, sz);
  const dx = sx / sl, dz = sz / sl; // 地面での 影の 向き
  const px = -dz, pz = dx;          // 直角の 向き
  // 回131: 延ばし 1.22 → 1.32。台地が ふちまで 暗いので、影の 流れの
  // 方へ もう一段 延ばして 太陽の影の 塊と つなげ、垂直は そのまま 締める。
  const SD = 1.32, SP = 0.92;       // 影の 向きへ 延ばす / 垂直に 締める
  const pos = contactGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const ad = x * dx + z * dz; // 影の 向き ぶん
    const ap = x * px + z * pz; // 直角 ぶん
    pos.setX(i, dx * ad * SD + px * ap * SP);
    pos.setZ(i, dz * ad * SD + pz * ap * SP);
  }
  pos.needsUpdate = true;
  contactGeo.computeBoundingSphere();
}
const contactMat = holeAware(new THREE.MeshBasicMaterial({
  map: contactTexture(), transparent: true, depthWrite: false,
}));
let contactMesh = null;
let contactNext = 0; // 面の物の次から使える instance slot (金の箱が後から足す用・回30)
const contactM4 = new THREE.Matrix4();
// 回63: 1.2 → 1.5。物の 縁より 外へ 0.5×size まで 裾を出し、
// 幹の 薄い物 (街灯・木) の 根が 「地面に 座って」 見える 広さに。
function contactRadius(size) { return size * 1.5; } // 接地の広さ = 物の足まわり + 裾
function setContactAt(o, x, z, r) {
  if (!contactMesh || o.ci === undefined) return;
  if (r <= 0) {
    contactM4.makeScale(0, 0, 0);
    contactM4.setPosition(x, CONTACT_Y, z);
  } else {
    contactM4.makeScale(r, 1, r);
    contactM4.setPosition(x, CONTACT_Y, z);
  }
  contactMesh.setMatrixAt(o.ci, contactM4);
  contactMesh.instanceMatrix.needsUpdate = true;
}
function rebuildContacts() {
  if (contactMesh) { scene.remove(contactMesh); contactMesh.dispose(); }
  // 余白を 6 個とる (回30): 金の箱は遊びの途中で objects に足される。
  // rebuildContacts のループに入らないので、claimContact が空き slot をもらう。
  contactMesh = new THREE.InstancedMesh(contactGeo, contactMat, Math.max(1, objects.length + 6));
  contactMesh.frustumCulled = false; // instance は町全体に散る (単位円のバウンディングでは誤る)
  contactMesh.renderOrder = 2;
  for (let i = 0; i < objects.length; i++) {
    const o = objects[i];
    o.ci = i;
    setContactAt(o, o.x, o.z, contactRadius(o.size));
  }
  contactNext = objects.length;
  scene.add(contactMesh);
}
// 後から足された物 (金の箱・回30) の接地の影 slot をもらう
function claimContact(o) {
  if (!contactMesh || o.ci !== undefined) return;
  if (contactNext >= contactMesh.count) return; // 余りが尽きたら影なしで続行
  o.ci = contactNext++;
  setContactAt(o, o.x, o.z, contactRadius(o.size));
}
rebuildContacts(); // 最初の町 (タイトル) も接地の影を持つ

// ---------- 穴の見た目 ----------
// 壁の深さ。落下物の clip (fallClip) のしぼみ計算と同じ数を使う。
const HOLE_DEPTH = 4.6;
// 決定的な擬似乱数 (毎回同じ — 層と小石の位置は動かない)
function hash01(n) { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); }
const holeGroup = new THREE.Group();
let rimMesh = null; // 縁の torus (弾みのときに縦につぶす — 回45)
let rimPivot = null; // 回114: 縁の 向きのある 弾みの 軸 (落ちた側へ 広がる)
{
  // 内側の壁: 土の断面 — 波打つ層 + 埋まった小石 + 下へ行くほど暗い
  const wallGeo = new THREE.CylinderGeometry(1, 0.72, HOLE_DEPTH, 56, 18, true);
  const pos = wallGeo.attributes.position;
  const colors = [];
  const top = new THREE.Color(0xb5936a), bottom = new THREE.Color(0x150e08);
  const tmp = new THREE.Color(), peb = new THREE.Color();
  // 層の境 (下から上) と層ごとの明さ (交互に明るく/暗い — 土の断面)
  const BAND_EDGES = [0.15, 0.31, 0.46, 0.62, 0.78, 0.91];
  const BAND_MUL = [1.0, 1.18, 0.86, 1.15, 0.89, 1.17, 1.0];
  const BAND_W = 0.035; // 境の滑らかさ (この幅で移り変わる)
  const bandMul = (te) => {
    // 層の番号は「境 + 幅」を超えてから進む (境の真ん中で進めると
    // 移り変わりの途中が飛び変わる — 回42 で test が捕まった)
    let p = 0;
    while (p < BAND_EDGES.length && te - BAND_W > BAND_EDGES[p]) p++;
    if (p >= BAND_EDGES.length) return BAND_MUL[BAND_MUL.length - 1];
    const k = THREE.MathUtils.smoothstep(te, BAND_EDGES[p] - BAND_W, BAND_EDGES[p] + BAND_W);
    return BAND_MUL[p] + (BAND_MUL[p + 1] - BAND_MUL[p]) * k;
  };
  // 壁に埋まった小石 (角度と深さは決定的。明るい石と暗い石が混ざる)
  const PEBBLES = [];
  // 回146 (5 周目): 16 → 22 個・半径 1.25 倍 — 斜め上からのcameraで
  // 見える内壁の上寄りに 石が 数個 乗って「土の断面」が 読める。
  for (let k = 0; k < 22; k++) {
    PEBBLES.push({
      a: hash01(k * 3 + 1) * Math.PI * 2,
      t: 0.10 + hash01(k * 3 + 2) * 0.72,
      ar: 0.125 + hash01(k * 3 + 3) * 0.11, // 角度の半径 (rad)
      tr: 0.044 + hash01(k * 50 + 7) * 0.044, // 深さの半径 (t)
      light: hash01(k + 99) > 0.5,
    });
  }
  // 回146: 内壁に 太陽の 方角による 向きのある 陰影 — 日の当たる側が 明るく
  // 影の側が 暗くなる。壁が 平な 筒で なく 三次元の 空洞として 読める。
  // 太陽の 向きは 面ごとに 変わらない (sunPos は 固定) ので vertex color で 静的。
  // 内壁の 法線は 内向き (-sin a, -cos a) なので lit = max(0, -cos(a - 太陽方角))。
  const SUN_AZ = Math.atan2(LIGHT_RIG.sunPos[0], LIGHT_RIG.sunPos[2]);
  const wrapPi = (x) => ((x + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + HOLE_DEPTH / 2) / HOLE_DEPTH; // 0=底 1=上
    const a = Math.atan2(pos.getX(i), pos.getZ(i)); // cylinder: x=sin, z=cos
    // 層の境を波打たせる (角度でずれる — 機械的な帯に見せない)
    const wob = 0.045 * Math.sin(a * 3 + 1.3) + 0.028 * Math.sin(a * 5 + 4.1) + 0.016 * Math.sin(a * 8 + 2.2);
    const te = THREE.MathUtils.clamp(t + wob, 0, 1);
    tmp.lerpColors(bottom, top, Math.pow(t, 1.4)); // 上寄りを明るく (深さの強調)
    // 回77: 縁のすぐ下だけ一段明るく (日の当たる唇 — 入り口が読める)
    tmp.multiplyScalar(1 + 0.22 * THREE.MathUtils.smoothstep(t, 0.88, 1));
    tmp.multiplyScalar(bandMul(te)); // 土の層
    // 回111: 縦の侵食の溝 (雨で洗われた土) — 縁から下へ走る 細い 溝。
    // gr^3 で 溝は 細く・縁の附近が 深く・底は 浅く (底は 元から 暗い)。
    const gr = 0.5 + 0.5 * Math.sin(a * 13 + 2.2 * Math.sin(a * 5 + 0.7));
    tmp.multiplyScalar(1 - 0.17 * gr * gr * gr * (0.3 + 0.7 * t));
    // 回146: 日の当たる側が 明るく・影の側が 暗い (深さが 三次元に 読める)
    const lit = Math.max(0, -Math.cos(a - SUN_AZ));
    tmp.multiplyScalar(0.80 + 0.35 * lit);
    // 小石: 近い頂点を石の色へ寄せる (縁は滑らか)
    for (let k = 0; k < PEBBLES.length; k++) {
      const pb = PEBBLES[k];
      const da = wrapPi(a - pb.a);
      const d = Math.hypot(da / pb.ar, (t - pb.t) / pb.tr);
      if (d < 1) {
        peb.setHex(pb.light ? 0xb5a88f : 0x665644);
        tmp.lerp(peb, (1 - d * d) * 0.7);
      }
    }
    // 粒子のざらつき (控えめ)
    tmp.multiplyScalar(1 + (hash01(i * 1.7 + 13) - 0.5) * 0.09);
    colors.push(tmp.r, tmp.g, tmp.b);
  }
  wallGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  const wall = new THREE.Mesh(wallGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }));
  wall.position.y = -HOLE_DEPTH / 2;
  holeGroup.add(wall);

  // 縁の真下の内側影: 縁についている暗い輪 (深さの入り口)
  const aoGeo = new THREE.RingGeometry(0.74, 1.0, 40, 3);
  const aoPos = aoGeo.attributes.position;
  const aoCols = [];
  for (let i = 0; i < aoPos.count; i++) {
    const r = Math.hypot(aoPos.getX(i), aoPos.getY(i));
    const a = THREE.MathUtils.clamp((r - 0.74) / 0.26, 0, 1); // 壁の根元 (r=1) が一番暗い
    aoCols.push(0.13, 0.09, 0.05, a * 0.62);
  }
  aoGeo.setAttribute('color', new THREE.Float32BufferAttribute(aoCols, 4));
  const aoRing = new THREE.Mesh(aoGeo, new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
  }));
  aoRing.rotation.x = -Math.PI / 2;
  aoRing.position.y = -0.06;
  holeGroup.add(aoRing);

  // 明るい縁: つぶした torus (很高的なドーナツに見せない) +
  // 内側が明るい / 外側が少し温かい色の 2 色 (vertex color)
  const rimGeo = new THREE.TorusGeometry(1, 0.11, 12, 56);
  const rp = rimGeo.attributes.position;
  const rc = [];
  const rimIn = new THREE.Color(0xfffaea), rimOut = new THREE.Color(0xeeddb4);
  for (let i = 0; i < rp.count; i++) {
    const r = Math.hypot(rp.getX(i), rp.getY(i)); // torus は local XY の輪
    const k = THREE.MathUtils.clamp((r - 0.89) / 0.22, 0, 1); // 0=内側 1=外側
    tmp.lerpColors(rimIn, rimOut, k);
    rc.push(tmp.r, tmp.g, tmp.b);
  }
  rimGeo.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
  const rim = new THREE.Mesh(rimGeo, new THREE.MeshLambertMaterial({
    vertexColors: true, emissive: 0x2e2515, // 影の中でも縁が明るく読める
  }));
  rim.rotation.x = Math.PI / 2;
  rim.scale.set(1, 1, 0.72); // local z = 穴の軸 → 縦につぶす
  rim.position.y = 0.07;
  // 回114: 縁と 濃い 外縁を pivot に入れる — startFall が 向きの 軸を 回し、
  // update が osc に 応じて 落ちた側へ 広げる (地面の穴は 円のまま・判定は 変えない)。
  rimPivot = new THREE.Group();
  holeGroup.add(rimPivot);
  rimPivot.add(rim);
  rimMesh = rim;

  // 濃い 外縁 (回111・競う相手の 回96 と 同じ 方式): 縁の 外側の 薄い 暗い 輪。
  // 明るい 縁が どの 地面 (芝生・道・広場) でも はっきり 読める。
  const rimEdge = new THREE.Mesh(
    new THREE.TorusGeometry(1.13, 0.026, 8, 56),
    new THREE.MeshBasicMaterial({ color: 0x33241a })
  );
  rimEdge.rotation.x = Math.PI / 2;
  rimEdge.position.y = 0.06;
  rimPivot.add(rimEdge); // 回114: 縁と 一緒に 向きの 弾みに 乗る

  // 底: 真ん中だけ少し明るい勾配 (黒い穴に見せない)
  const botGeo = new THREE.RingGeometry(0.02, 0.72, 28, 3);
  const bp = botGeo.attributes.position;
  const bc = [];
  // 回146: 底の 真ん中を ほんのり 暖く — 「黒い穴」で なく「遠くに 光を 受ける 底」
  const botMid = new THREE.Color(0x2b1b10), botEdge = new THREE.Color(0x0a0604);
  for (let i = 0; i < bp.count; i++) {
    const r = Math.hypot(bp.getX(i), bp.getY(i));
    tmp.lerpColors(botMid, botEdge, THREE.MathUtils.clamp((r - 0.02) / 0.7, 0, 1));
    bc.push(tmp.r, tmp.g, tmp.b);
  }
  botGeo.setAttribute('color', new THREE.Float32BufferAttribute(bc, 3));
  const bottomDisc = new THREE.Mesh(botGeo, new THREE.MeshBasicMaterial({ vertexColors: true }));
  bottomDisc.rotation.x = -Math.PI / 2;
  bottomDisc.position.y = -HOLE_DEPTH + 0.05;
  holeGroup.add(bottomDisc);
}
scene.add(holeGroup);
holeGroup.userData.keep = true; // 穴の見た目も reset() では消さない

// 物の後ろでも場所が分かる薄い輪: 深度テストを切って常に手前に描く。
// 縁は滑らかににじませ (硬い帯に見せない)、内側の輪は短い破線で
// 「ここが穴」の目印にする (明滅させない — 透明度は一定)。
function softRingGeo(rIn, rOut, peak, dash) {
  const g = new THREE.RingGeometry(rIn, rOut, 64, 3);
  const p = g.attributes.position;
  const cols = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i);
    const r = Math.hypot(x, y);
    const u = THREE.MathUtils.clamp((r - rIn) / (rOut - rIn), 0, 1);
    const s = Math.sin(Math.PI * u); // 両端 0・真ん中 1
    let a = s * s * (3 - 2 * s); // 滑らかににじませる
    if (dash > 0) {
      const d = 0.5 + 0.5 * Math.sin(Math.atan2(y, x) * 9);
      a *= 1 - dash * d; // 破線 (暗い方が dash ぶん消える)
    }
    cols.push(1, 1, 1, a * peak);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 4));
  return g;
}
const ghostRing = new THREE.Mesh(
  softRingGeo(1.04, 1.20, 0.34, 0.4),
  new THREE.MeshBasicMaterial({
    color: 0xfff6d8, vertexColors: true, transparent: true,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  })
);
ghostRing.rotation.x = -Math.PI / 2;
ghostRing.renderOrder = 999;
ghostRing.userData.keep = true;
scene.add(ghostRing);
const ghostRing2 = new THREE.Mesh(
  softRingGeo(1.28, 1.36, 0.15, 0),
  new THREE.MeshBasicMaterial({
    color: 0xfff6d8, vertexColors: true, transparent: true,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  })
);
ghostRing2.rotation.x = -Math.PI / 2;
ghostRing2.renderOrder = 998;
ghostRing2.userData.keep = true;
scene.add(ghostRing2);
// 暗い 下輪 (回111): 明るい 破線 輪の 下に 薄い 暗い 輪 — 明るい 芝生でも
// 読める (明るい 輪だけだと 明るい 地面で 消える)。renderOrder は 明るい 輪の 下。
const ghostRingEdge = new THREE.Mesh(
  softRingGeo(1.06, 1.24, 0.24, 0.4), // 回146: 0.2 → 0.24 (明るい 地面でも 読める)
  new THREE.MeshBasicMaterial({
    color: 0x241a10, vertexColors: true, transparent: true,
    side: THREE.DoubleSide, depthTest: false, depthWrite: false,
  })
);
ghostRingEdge.rotation.x = -Math.PI / 2;
ghostRingEdge.renderOrder = 997;
ghostRingEdge.userData.keep = true;
scene.add(ghostRingEdge);

// 走る輪の絵 (回80): canvas の放射グラデーションでふちのやわらかな輪。
// かたい縁の RingGeometry は ペタリと 貼り物 に見えたので、やわらかい 縁を
// 「光の波」にする。輪の帯は テクスチャ 半径の 0.85〜0.95 (2.4×2.4 の plane
// →  world 半径 ≈ 1.02〜1.14 で 元の 輪と 同じ 場所)。外の 画像は 無い。
const ringTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0)');
  grad.addColorStop(0.85, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.9, 'rgba(255,255,255,0.45)');
  grad.addColorStop(0.95, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// 育った時の走る輪 (回80: やわらかい縁 + 走る間に 少し 浮く)
const pulseRing = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.4),
  new THREE.MeshBasicMaterial({ map: ringTex, color: 0xfff3b0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
);
pulseRing.rotation.x = -Math.PI / 2;
pulseRing.position.y = 0.08;
pulseRing.userData.keep = true;
scene.add(pulseRing);
// 従う輪 (回45): 主の輪に少し遅れて同じ要領で走る薄い輪。
// 温かい黄のまま・白く光らせない (ART)
const pulseRing2 = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.4),
  new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffdf8e, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
);
pulseRing2.rotation.x = -Math.PI / 2;
pulseRing2.position.y = 0.07;
pulseRing2.userData.keep = true;
scene.add(pulseRing2);
// 大きい物の第三輪 (回114): いえと みせ の帯から上的物は 「 bigger な 波」 を
// one 周 する — より 深い 琥珀・ゆっくり・遠くまで・薄く (白く光らせない)。
const pulseRing3 = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 2.4),
  new THREE.MeshBasicMaterial({ map: ringTex, color: 0xffc978, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false })
);
pulseRing3.rotation.x = -Math.PI / 2;
pulseRing3.position.y = 0.06;
pulseRing3.visible = false; // 走らない時は描かない (draw call を 足さない)
pulseRing3.userData.keep = true;
scene.add(pulseRing3);
let ringT = 1; // 1 = 終わり
let ring2T = 1; // 従う輪の時間 (負の值是れ = 遅れて走る)
let ring3T = 1; // 第三輪の時間 (回114・大きい物だけ -0.5 から走る)
let ringDirX = 0, ringDirZ = 0; // 回149: 輪が 少し 落ちた側へ 走る 向き (広がりと共に 収束)

// 育つ弾み: 素早く広がる → 縮む → もう一度 だけ 弾む → おさまる (回80)。
// 主の弾みのあと 0.48 秒から 小さな 返り (echo 0.25 倍) が 走る —
// ゼリーが おさまる ときの 2 回目 の 揺れ。白く光らせない。
// 振幅 amp は落とした物の大きさから決める (回45): 軽い物は轻く・重い物は重く。
function bounceScale(t, amp = 0.16) {
  if (t >= 1) return 1;
  const main = Math.exp(-4.6 * t) * Math.sin(t * Math.PI * 3.6);
  const e = t - 0.48;
  const echo = e > 0 ? 0.25 * Math.exp(-6.5 * e) * Math.sin(e * Math.PI * 3.6) : 0;
  return 1 + amp * (main + echo);
}

// ---------- 大きい物が落ちるときの土と破片 (回25) ----------
// いえと みせ の帯から上の物 (家・店・塔・ビル・倉庫・列車…) が落ちるとき:
//   土けむり (穴の縁の外がもうかる)・破片 (縁から外へ飛んで地面に落ちる)・
//   地面の揺れ (カメラの揺れ)・カメラが少し寄って戻る。
// 土と破片は穴の縁の外につくるので、落ちる所 (穴の真ん中) は隠れない。
const BIG_FALL_SIZE = 2.2;

// 土けむりの絵 (canvas の放射グラデーション・外の画像は無い)
const dustTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(216,192,152,0.9)');
  grad.addColorStop(0.55, 'rgba(190,164,124,0.45)');
  grad.addColorStop(1, 'rgba(190,164,124,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
// 土けむりのプール (使い回す。面の掃除の対象外なので keep を付ける)
// 回94: 14 → 18 (地面に 沿う 土のスカート 4 個ぶんの 余裕)
const dustPool = [];
for (let i = 0; i < 18; i++) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: dustTex, transparent: true, opacity: 0, depthWrite: false,
  }));
  sp.visible = false;
  sp.renderOrder = 60;
  sp.userData.keep = true;
  scene.add(sp);
  dustPool.push({ sp, t: 1, dur: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 2, op: 0.55, spin: 0, skirt: false });
}
// 地面の衝撃の輪 (回60): 穴の縁から外へ走る薄い輪 — 地面の揺れが地面にも読める
// 回94: 内側を 0.95 → 0.965 に (輪の厚みを 細く — 硬い円に 見せない)・3 → 4 個
// (第二の輪 ぶんの 余裕)
const shockGeo = new THREE.RingGeometry(0.965, 1.0, 48);
shockGeo.rotateX(-Math.PI / 2);
const shockPool = [];
for (let i = 0; i < 4; i++) {
  const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({
    color: 0xd9c49c, transparent: true, opacity: 0, depthWrite: false,
  }));
  m.visible = false;
  m.renderOrder = 59;
  m.userData.keep = true;
  scene.add(m);
  shockPool.push({ m, t: 1, dur: 1, x: 0, z: 0, r0: 1, r1: 2 });
}
let shockIdx = 0;
// 破片のプール (小さな土のかけら。影は落とさない)
const debrisGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
const debrisCols = [0xb59a72, 0x8f7a5a, 0xa8865e];
const debrisPool = [];
for (let i = 0; i < 42; i++) {
  const m = new THREE.Mesh(debrisGeo, new THREE.MeshLambertMaterial({
    color: debrisCols[i % 3], transparent: true, opacity: 1,
  }));
  m.visible = false;
  m.castShadow = false;
  m.userData.keep = true;
  scene.add(m);
  debrisPool.push({ m, t: 1, dur: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, rz: 0, sc: 1 });
}
let dustIdx = 0, debrisIdx = 0;

// 土けむり: 穴の縁の外まわりから外へ広がりながら立ちのぼる (早く薄くなる)
function spawnDust(hx, hz, size, holeR) {
  // 回128: 面の土の色 — STAGE_LOOK の dustTint で 地面の 色あじに 寄せる
  // (面1 は 白 = 従来どおりの土)。雪の面では 茶の土が 浮かない。
  const look = STAGE_LOOK[S.stage] || STAGE_LOOK[1];
  const tc = new THREE.Color(look.dustTint || 0xffffff);
  const n = 5 + Math.floor(size); // 大きいほど多い (塔 4.5 で最大 9)
  for (let i = 0; i < n; i++) {
    const d = dustPool[dustIdx++ % dustPool.length];
    const a = Math.random() * Math.PI * 2;
    const r = holeR * (0.95 + Math.random() * 0.35); // 縁の外 (落ちる所は隠さない)
    d.x = hx + Math.cos(a) * r; d.z = hz + Math.sin(a) * r;
    d.y = 0.15 + Math.random() * 0.3;
    const sp = 0.8 + Math.random() * 1.2;
    d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 0.5 + Math.random() * 0.8;
    d.s0 = size * 0.55; d.s1 = size * 1.5;
    d.dur = 0.7 + Math.random() * 0.25;
    d.skirt = false;
    d.op = 0.55;
    // 回94: puff ごとに 違う 向きと ゆっくりな 回転 (同じ 絵の 複製に 見せない)
    d.spin = (Math.random() - 0.5) * 1.6;
    d.sp.material.rotation = Math.random() * Math.PI * 2;
    // 回60: 3 個に 1 つは「第二波」 — 少し遅れて 低く 暗く のぼる (層になる)
    if (i % 3 === 2) {
      d.delay = 0.12 + Math.random() * 0.1;
      d.vy *= 0.55; d.s0 *= 1.3; d.s1 *= 0.85;
      d.op = 0.5;
      d.sp.material.color.setHex(0xb3a084).multiply(tc); // 回128: 面の色あじ
    } else {
      d.delay = 0;
      // 回94: 明さの ばらつき (複製に 見せない・白くは しない)
      // 回128: 面の 色あじを 掛ける (面1 は tc = 白 なので 従来どおり)
      const j = 0.92 + Math.random() * 0.14;
      d.sp.material.color.setRGB(j * tc.r, j * 0.985 * tc.g, j * 0.96 * tc.b);
    }
    d.t = -d.delay;
    d.sp.visible = true;
    d.sp.material.opacity = d.delay > 0 ? 0 : d.op;
  }
  // 回94: 地面に 沿う 土のスカート — 低く 広い puff が 縁の 外を 地面に 沿って
  // 広がる (立ちのぼる 煙のしたに 土が 舞う 層が できる)。縁の外なので 落ちる所は 隠さない。
  for (let i = 0; i < 4; i++) {
    const d = dustPool[dustIdx++ % dustPool.length];
    const a = Math.random() * Math.PI * 2;
    const r = holeR * (0.95 + Math.random() * 0.2); // 縁の外 (落ちる所は隠さない)
    d.x = hx + Math.cos(a) * r; d.z = hz + Math.sin(a) * r;
    d.y = 0.1 + Math.random() * 0.1;
    const sp = 1.7 + Math.random() * 1.1;
    d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 0.04 + Math.random() * 0.1;
    d.s0 = size * 0.7; d.s1 = size * 2.3;
    d.dur = 1.0 + Math.random() * 0.3;
    d.skirt = true;
    d.op = 0.34;
    d.delay = 0.05 + Math.random() * 0.08;
    d.spin = (Math.random() - 0.5) * 0.8;
    d.sp.material.rotation = Math.random() * Math.PI * 2;
    d.sp.material.color.setHex(0xc9b48e).multiply(tc); // 回128: 面の色あじ
    d.t = -d.delay;
    d.sp.visible = true;
    d.sp.material.opacity = 0;
  }
  // 回128: 重い土けむり — いえと みせ の帯より 大きい物 (size ≥ 3.2) は
  // 2 個 多く、大きく・ゆっくり・長引く puff が 従う (建物が 落ちる 重さ)。
  // 縁の 外 (落ちる所は 隠さない)・プール (18) の 中: 塔 4.5 で 9+4+2 = 15 個まで。
  if (size >= 3.2) {
    for (let i = 0; i < 2; i++) {
      const d = dustPool[dustIdx++ % dustPool.length];
      const a = Math.random() * Math.PI * 2;
      const r = holeR * (1.0 + Math.random() * 0.3); // 縁の外 (落ちる所は隠さない)
      d.x = hx + Math.cos(a) * r; d.z = hz + Math.sin(a) * r;
      d.y = 0.2 + Math.random() * 0.2;
      const sp = 0.5 + Math.random() * 0.6; // のんびり外へ
      d.vx = Math.cos(a) * sp; d.vz = Math.sin(a) * sp; d.vy = 0.3 + Math.random() * 0.35;
      d.s0 = size * 0.8; d.s1 = size * 2.6; // 従来より 広い (スカートより 一つ上)
      d.dur = 1.2 + Math.random() * 0.3; // 長引く (土が 舞って から 沈む)
      d.skirt = false;
      d.op = 0.3; // 薄く (落ちる所を 隠さない)
      d.delay = 0.15 + Math.random() * 0.15;
      d.spin = (Math.random() - 0.5) * 0.6;
      d.sp.material.rotation = Math.random() * Math.PI * 2;
      d.sp.material.color.setHex(0xb3a084).multiply(tc);
      d.t = -d.delay;
      d.sp.visible = true;
      d.sp.material.opacity = 0;
    }
  }
}
// 地面の衝撃の輪: 縁から外へ ease-out で走る (落ちる所 = 穴の真ん中は隠さない)
function spawnShock(hx, hz, size, holeR) {
  const s = shockPool[shockIdx++ % shockPool.length];
  s.x = hx; s.z = hz;
  s.r0 = holeR * 0.9;
  s.r1 = holeR + 1.6 + size * 1.05;
  s.dur = 0.5 + size * 0.04;
  s.t = 0;
  s.m.visible = true;
  s.m.position.set(hx, 0.045, hz);
  s.m.material.opacity = 0.42;
  // 回94: 第二の輪 — 少し遅れて ゆっくり 薄く 従う (地面の揺れが 2 層に なる)。
  // t を 負の値から 始める (土けむりの 第二波と同じ 工夫・新しい タイマーは 持たない)。
  const s2 = shockPool[shockIdx++ % shockPool.length];
  s2.x = hx; s2.z = hz;
  s2.r0 = holeR * 0.9;
  s2.r1 = (holeR + 1.6 + size * 1.05) * 0.82;
  s2.dur = (0.5 + size * 0.04) * 1.5;
  s2.t = -(0.1 + Math.random() * 0.06);
  s2.m.visible = false; // t >= 0 になってから 見える (updateEffects が 切り替える)
  s2.m.position.set(hx, 0.04, hz);
  s2.m.material.opacity = 0;
}
// 破片: 縁から外へ跳ねて地面に落ち、最後だけ消える
function spawnDebris(hx, hz, size, holeR) {
  const n = 6 + Math.floor(size * 1.5); // 塔 4.5 で最大 12
  for (let i = 0; i < n; i++) {
    const p = debrisPool[debrisIdx++ % debrisPool.length];
    const a = Math.random() * Math.PI * 2;
    // 回128: 縁の 外から (0.8 → 0.95) — 落ちる所 (穴の真ん中) に かけない。
    // 土けむりと同じ 帯 (holeR×0.95〜1.3)。
    const r = holeR * (0.95 + Math.random() * 0.35);
    p.x = hx + Math.cos(a) * r; p.z = hz + Math.sin(a) * r;
    p.y = 0.2 + Math.random() * size * 0.5;
    const sp = 2.5 + Math.random() * 3;
    p.vx = Math.cos(a) * sp; p.vz = Math.sin(a) * sp;
    p.vy = 2.5 + Math.random() * 3;
    p.rx = (Math.random() - 0.5) * 10; p.rz = (Math.random() - 0.5) * 10;
    p.sc = 0.6 + Math.random() * 0.9 + size * 0.08;
    p.dur = 0.9 + Math.random() * 0.4; // 回60: 少し長持ち (着地が見える)
    // 回94: 5 個に 1 つは 大きいかけら — 回転は ゆっくり・着地が 重い (さらに長持ち)
    const chunk = i % 5 === 4;
    if (chunk) { p.sc *= 1.9; p.rx *= 0.3; p.rz *= 0.3; p.dur += 0.35; }
    p.bounces = 0;
    p.t = 0;
    p.m.visible = true;
    p.m.material.opacity = 1;
    // 回60: 一様な箱ではなく 割れたかけら (軸ごとに 違う 大きさ)
    p.m.scale.set(
      p.sc * (0.7 + Math.random() * 0.6),
      p.sc * (chunk ? 0.55 + Math.random() * 0.4 : 0.45 + Math.random() * 0.5),
      p.sc * (0.7 + Math.random() * 0.6)
    );
  }
}
function updateEffects(dt) {
  for (const d of dustPool) {
    if (d.t >= 1) continue;
    if (d.t < 0) { d.t += dt / d.dur; continue; } // 第二波の待ち時間 (回60)
    d.t = Math.min(1, d.t + dt / d.dur);
    d.x += d.vx * dt; d.z += d.vz * dt; d.y += d.vy * dt;
    // 外へ広がってゆっくり止まる (回94: 地面に 沿う スカートは 減速が ゆるく
    // 遠くまで 広がる — 土が 地面を 転がる 感じ)
    const damp = Math.max(0, 1 - (d.skirt ? 0.9 : 1.5) * dt);
    d.vx *= damp; d.vz *= damp;
    const e = d.t;
    d.sp.position.set(d.x, d.y, d.z);
    d.sp.scale.setScalar(d.s0 + (d.s1 - d.s0) * (1 - (1 - e) * (1 - e)));
    d.sp.material.rotation += d.spin * dt; // 回94: ゆっくり回る (複製に 見せない)
    d.sp.material.opacity = d.op * (1 - e) * (1 - e); // 早く薄くなる (落ちる所を隠さない)
    if (d.t >= 1) d.sp.visible = false;
  }
  for (const p of debrisPool) {
    if (p.t >= 1) continue;
    p.t = Math.min(1, p.t + dt / p.dur);
    p.vy -= 16 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
    const floor = 0.13 * p.sc;
    if (p.y < floor) {
      // 回60: 速いものは 1 回 跳ねて から 止まる (地面に当たる 手応え)
      p.y = floor;
      if (p.vy < -4 && p.bounces < 2) {
        p.vy = -p.vy * 0.32; p.bounces++;
        p.vx *= 0.7; p.vz *= 0.7;
      } else { p.vy = 0; p.vx *= 0.8; p.vz *= 0.8; }
    }
    p.m.position.set(p.x, p.y, p.z);
    p.m.rotation.x += p.rx * dt; p.m.rotation.z += p.rz * dt;
    const e = p.t;
    p.m.material.opacity = e < 0.7 ? 1 : 1 - (e - 0.7) / 0.3; // 最後だけ消える
    if (p.t >= 1) p.m.visible = false;
  }
  for (const s of shockPool) {
    if (s.t >= 1) continue;
    if (s.t < 0) { // 回94: 第二の輪の 待ち時間 (t >= 0 になってから 見える)
      s.t += dt / s.dur;
      if (s.t >= 0) s.m.visible = true;
      continue;
    }
    s.t = Math.min(1, s.t + dt / s.dur);
    const e = s.t;
    const r = s.r0 + (s.r1 - s.r0) * (1 - (1 - e) * (1 - e)); // ease-out で外へ
    s.m.scale.set(r, 1, r);
    s.m.material.opacity = 0.42 * (1 - e) * (1 - e);
    if (s.t >= 1) s.m.visible = false;
  }
}

// 地面の揺れとカメラの寄り (回25): 大きい物が落ちると少しだけ揺れて寄って戻る
let shakeT = 1, shakeAmp = 0;
// 回128: 余震 — 主の揺れのあと、低い 揺らぎの 第二の揺れが 従う (重い物が 沈む)
let shake2T = 1;
const AFTERSHOCK_DUR = 0.55;
let zoomT = 1;
let zoomAmp = 0.065; // 回94: 寄りの量 (落とした物の大きさで 変わる — startFall が set)
const SHAKE_DUR = 0.6;
const ZOOM_DUR = 1.05; // 回94: 0.9 → 1.05 (戻りが ゆっくり — 重い)
const ZOOM_ATTACK = 0.26; // 回94: 寄り切るまでの 速さ (素早く寄って ゆっくり戻る)
// 回94: 山なみの形 — ZOOM_ATTACK まで 素早く 峰へ (sin の 立ち上がり)、
// そのあとは のんびり 1 へ 戻る ((1-u)^1.6)。峰の 両側は 連続 (峰 = 1・終端 = 0)。
function zoomHump(t) {
  if (t >= 1) return 0;
  if (t < ZOOM_ATTACK) return Math.sin((t / ZOOM_ATTACK) * Math.PI / 2);
  const u = (t - ZOOM_ATTACK) / (1 - ZOOM_ATTACK);
  return Math.pow(1 - u, 1.6);
}
function updateShakeZoom(dt) {
  shakeT = Math.min(1, shakeT + dt / SHAKE_DUR);
  shake2T = Math.min(1, shake2T + dt / AFTERSHOCK_DUR); // 回128: 余震も進む
  zoomT = Math.min(1, zoomT + dt / ZOOM_DUR);
  growT = Math.min(1, growT + dt / 0.55); // 育つ時の引きは 0.55 秒の山なみ (回45)
}
// カメラの揺れ (地面の揺れの見せ方): 強さは (1-t)^2 でしなる
function applyShake(time) {
  if (shakeT < 1) {
    const a = shakeAmp * (1 - shakeT) * (1 - shakeT);
    // 回94: 高い 微動だけに 低い 揺らぎを 足す — 「地面が 揺れている」が
    // 単なる 手の震えではなく 地面の rumble として 読める (振幅は a×0.35 まで)
    camera.position.x += Math.sin(time * 43.7) * a + Math.sin(time * 16.9 + 0.7) * a * 0.35;
    camera.position.y += Math.sin(time * 57.3 + 1.7) * a * 0.6;
    camera.position.z += Math.sin(time * 51.1 + 3.1) * a * 0.5 + Math.sin(time * 14.3 + 2.2) * a * 0.35;
  }
  // 回128: 余震 — 主の揺れ (0.6 秒) のあと、0.34 秒 遅れて 低い 周波数の
  // 第二の揺れが 従う (振幅は 主の 0.4 まで・(1-t)^2 でしなる)。
  // 「建物が 落ちると 地面が 重く 沈んで おさまる」が 読める。
  if (shake2T >= 0 && shake2T < 1) {
    const a2 = shakeAmp * 0.4 * (1 - shake2T) * (1 - shake2T);
    camera.position.x += Math.sin(time * 9.3 + 2.4) * a2 * 0.5;
    camera.position.y += Math.sin(time * 11.7 + 0.9) * a2 * 0.7;
    camera.position.z += Math.sin(time * 13.1 + 4.2) * a2 * 0.5;
  }
}

// ---------- 状態 ----------
const S = {
  phase: 'title', stage: 1, timeLeft: 90, stageTime: 90,
  holeX: 0, holeZ: 16, holeR: 1.0,
  eaten: 0, stars: 0, coins: 0, loseReason: null,
  goalKind: 'car', goalHave: 0, goalNeed: 9,
  eatLog: [], objects: [],
  // 面をまたぐ累計 (回35・全部の面が終わった画面で出す)
  totalEaten: 0, biggest: null, // biggest = { kind, size } か null
  stageStars: [], // 面の星の内訳 (回70・全部の面が終わった画面で出す)
  stageEaten: [], // 面のおとした物の数 (回104・内訳の行にも出す)
  stageBig: [], // 面の一番大きかった物 { kind, size } か undefined (回104)
  up: { size: 0, speed: 0, time: 0 }, // 買い物の level (回18・タイトルにもどすと 0 になる)
};
let camScale = 1;
let appliedCamScale = 1;
let benchPull = 1; // bench(n) が引いた分 (面の育ちによる引きとは別に持つ)
let pulseT = 1; // 育つ弾みの時間 (0 → 1 で おさまる)
const PULSE_DUR = 0.7;
let pulseAmp = 0.16; // 弾みの振幅 (物の大きさ比例 — 回45)
let growT = 1; // 育つ時のカメラの引き (0 → 1 で 戻る・回45)
// 連続: 小さな物を続けて落とすと数字の弾みが大きくなる
// 回99 (3 周目): 窓を 1.6 → 1.8 秒に (少し だけ 優しく — 列を 駆け抜けると
// 2 個目の 間に 窓が 切れそうでも 追いつける)。倍率の 式は 変えない。
const COMBO_WINDOW = 1.8;
const SMALL_MAX = TIERS[0].maxSize; // こもの (コーン・投函箱など)
let combo = 0, comboT = 0;
// 列の連鎖 (回99): 同じ 列 (rowId) の 仲間を 連続で 落とすと
// おまけの コインが 上がる (rules.js の chainStep — 2 番目から +n)。
let chain = { rowId: -1, n: 0 };

// ---------- 列の頭の目印 (回133: 気持ちよさ 4 周目) ----------
// 各列 (rowId) の入口の地面に うすい 暖色の 輪 — 「列の 頭は ここ」。
// 列を 見つけるのが しやすい (物の列が順に落ちる並びの 予感表示)。
// 頭の物が idle でない (落ちた・消えた) 時だけ 隐れる。ちかちかしない (ART)。
// flat な輪なので 視界を 塞がない。穴は 抜ける (holeAware — 地面と同じ uniform)。
let rowMarkers = []; // [{ mesh, head }]
function buildRowMarkers() {
  rowMarkers = [];
  const byRow = new Map();
  for (const o of objects) {
    if (o.rowId === undefined || o.rowIndex === undefined) continue;
    if (!byRow.has(o.rowId)) byRow.set(o.rowId, []);
    byRow.get(o.rowId).push(o);
  }
  for (const members of byRow.values()) {
    if (members.length < 2) continue; // 1 個の列は 入口の 向きが 決まらないので 置かない
    members.sort((a, b) => a.rowIndex - b.rowIndex);
    const head = members[0], next = members[1];
    let dx = head.x - next.x, dz = head.z - next.z;
    const len = Math.hypot(dx, dz);
    if (len < 1e-4) continue;
    dx /= len; dz /= len;
    const off = head.size + 0.55; // 頭の物の ふちの 少し外 (入口側)
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(0.3, 0.44, 24),
      holeAware(new THREE.MeshBasicMaterial({
        color: 0xffe2a0, transparent: true, opacity: 0.34,
        depthWrite: false, side: THREE.DoubleSide,
      })));
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(head.x + dx * off, 0.068, head.z + dz * off);
    mesh.userData.rowmark = true;
    scene.add(mesh);
    rowMarkers.push({ mesh, head });
  }
}
function updateRowMarkers() {
  for (const m of rowMarkers) m.mesh.visible = m.head.state === 'idle';
}

// ---------- 金の箱 (回30) ----------
// 遊びの途中でたまに金の箱が出る。穴に落とすと時間 +5 秒。
// size 0.5 は始めの holeR (1.0) でも常に holeR*0.9 より小さいので
// 必ず落ちる (大きさの決まりは judge のまま — 変えない)。
// 小物 (≤ SMALL_MAX) なので連続 (倍率) にも数える。
// 競う相手の rivalTargets は reset で作る列表なので、相手は金の箱を食べない。
const GOLD_SIZE = 0.5;
const GOLD_FIRST = 9; // 初出は遊び始めてから 9 秒ほど
const GOLD_MIN = 13, GOLD_MAX = 19; // 次の出現までの間隔
const GOLD_LIFE = 14; // この秒数内に落とさないと消える
const GOLD_FADE = 0.8; // 消える前にしぼむ時間
let gold = null; // { o, t, life } または null
let goldT = GOLD_FIRST;
let goldId = 9000; // id は面の中で重ねない (町の id は 1 から)
const goldScratch = [];
function makeGoldBoxVisual() {
  const g = new THREE.Group();
  const inner = new THREE.Group(); // 浮きと回転はここ (地面の輪は動かない)
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.72, 0.5, 0.72),
    new THREE.MeshLambertMaterial({ color: 0xf2c14e }));
  body.position.y = 0.25; body.castShadow = true;
  inner.add(body);
  const lid = new THREE.Mesh(
    new THREE.BoxGeometry(0.8, 0.14, 0.8),
    new THREE.MeshLambertMaterial({ color: 0xe8a23c }));
  lid.position.y = 0.56; lid.castShadow = true;
  inner.add(lid);
  // 時計の Emblem (白い円 + 茶色の針): 「時間」の物を分かりやすく
  const face = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.15, 0.03, 20),
    new THREE.MeshLambertMaterial({ color: 0xf6f2e8 }));
  face.rotation.x = Math.PI / 2;
  face.position.set(0, 0.3, 0.37);
  inner.add(face);
  const hand = new THREE.Mesh(
    new THREE.BoxGeometry(0.025, 0.11, 0.025),
    new THREE.MeshLambertMaterial({ color: 0x8a5a20 }));
  hand.position.set(0, 0.33, 0.395);
  inner.add(hand);
  g.add(inner);
  // 地面の暖かい輪 (常に同じ透明度・ちかちかしない): 目の掛かり道 (トラック)。
  // 回99: のこり時間の弧 (arc) と 対にするので 少し 薄く した。
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 28),
    new THREE.MeshBasicMaterial({
      color: 0xffdf8a, transparent: true, opacity: 0.22,
      depthWrite: false, side: THREE.DoubleSide,
    }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.07;
  g.add(ring);
  // のこり時間の弧 (回99): 時計の like に life ぶん しまる (updateGoldBox が
  // 0.05 刻みで 作り直す)。トラックの 上に 重なる 暖かい 弧。
  const arc = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.72, 28, 1, Math.PI / 2, Math.PI * 2),
    new THREE.MeshBasicMaterial({
      color: 0xffd76a, transparent: true, opacity: 0.55,
      depthWrite: false, side: THREE.DoubleSide,
    }));
  arc.rotation.x = -Math.PI / 2;
  arc.position.y = 0.08;
  g.add(arc);
  // 灯台の 柱 (回99):うすい 暖色の 光の柱。遠くから でも 見つけられるように。
  // additive・opacity 0.12 で 白く 光らせない (ART)。影は 落とさない。
  const beacon = new THREE.Mesh(
    new THREE.CylinderGeometry(0.05, 0.1, 3.4, 8, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xffe9a8, transparent: true, opacity: 0.12,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide,
    }));
  beacon.position.y = 1.7;
  g.add(beacon);
  g.userData.inner = inner;
  g.userData.arc = arc;
  return g;
}
function spawnGoldBox() {
  // 回133: 候補を 集めて から いちばん 開けた場所へ 出す (bestSpotIndex — rules.js)。
  // 前は 最初に見つかった 候補に 出していたので 物の 陰に 隠れ気味だった。
  // 開けた場所 = 見えて 取りやすい (自動の手の点検でも 拾いやすい)。
  const cands = [];
  for (let tries = 0; tries < 24; tries++) {
    const a = Math.random() * Math.PI * 2;
    const r = 9 + Math.random() * 13; // 穴から 9〜22m のどこか
    const x = Math.max(-40, Math.min(40, S.holeX + Math.cos(a) * r));
    const z = Math.max(-40, Math.min(40, S.holeZ + Math.sin(a) * r));
    if (Math.hypot(x - S.holeX, z - S.holeZ) < 7) continue; // はみ出しで近付いた時はやり直す
    const near = grid.query(x, z, 6, goldScratch);
    let clear = Infinity; // 近くの物との 最小の あき (物が 6m 以内に なければ 十分開けた場所)
    for (const o of near) {
      if (o.state === 'gone') continue;
      const d = Math.hypot(o.x - x, o.z - z) - o.size - GOLD_SIZE;
      if (d < clear) clear = d;
    }
    if (clear < 0.6) continue; // 物に近すぎる場所は 出ない (従来どおりの 取り分)
    cands.push({ x, z, clearance: clear });
  }
  const bi = bestSpotIndex(cands);
  if (bi < 0) return false; // 場所が見つからなかった → 稍々待って再試行
  const { x, z } = cands[bi];
  const group = makeGoldBoxVisual();
  group.position.set(x, 0, z);
  scene.add(group);
  const o = {
    id: ++goldId, kind: 'goldbox', size: GOLD_SIZE, group, x, z,
    state: 'idle', t: 0, fallDur: 0,
    dx: 0, dz: 0, axis: new THREE.Vector3(1, 0, 0),
    baseRotY: 0,
  };
  objects.push(o);
  grid.add(o);
  claimContact(o); // 接地の影 (余った slot)
  shadowsDirty();
  gold = { o, t: 0, life: GOLD_LIFE, lastArcQ: -1 };
  return true;
}
function removeGoldBox() {
  if (!gold) return;
  const o = gold.o;
  const i = objects.indexOf(o);
  if (i >= 0) objects.splice(i, 1);
  grid.remove(o);
  if (o.ci !== undefined) setContactAt(o, o.x, o.z, 0);
  const arc = o.group.userData.arc; // 回99: 弧の geometry を 片づける
  if (arc) arc.geometry.dispose();
  scene.remove(o.group);
  shadowsDirty();
  gold = null;
}
function updateGoldBox(dt) {
  if (!gold) {
    goldT -= dt;
    if (goldT <= 0) {
      goldT = spawnGoldBox() ? GOLD_MIN + Math.random() * (GOLD_MAX - GOLD_MIN) : 2;
    }
    return;
  }
  const g = gold;
  g.t += dt;
  const o = g.o;
  if (o.state !== 'idle') { gold = null; return; } // 落ち始めた → 落下の usual 処理へ
  const inner = o.group.userData.inner;
  inner.position.y = 0.12 + Math.sin(g.t * 2.4) * 0.07; // ようやく浮く
  inner.rotation.y = g.t * 1.1; // のろのろ回る
  if (g.t < 0.3) { // 出始めにはねて出る (ease-out)
    const k = g.t / 0.3;
    o.group.scale.setScalar(0.2 + 0.8 * k * (2 - k));
  }
  g.life -= dt;
  if (g.life <= 0) { removeGoldBox(); return; } // 落とせなかった → 消える
  // のこり時間の弧 (回99): life の 割合で 弧を しめる (時計の like)。
  // geometry は 0.05 刻みで 変わった時だけ 作り直す (毎フレーム 作らない)。
  const frac = Math.max(0, Math.min(1, g.life / GOLD_LIFE));
  const q = Math.round(frac * 20) / 20;
  if (q !== g.lastArcQ) {
    g.lastArcQ = q;
    const arc = o.group.userData.arc;
    if (arc) {
      arc.geometry.dispose();
      arc.geometry = new THREE.RingGeometry(
        0.55, 0.72, 28, 1, Math.PI / 2, Math.PI * 2 * Math.max(q, 0.001));
    }
  }
  if (g.life < GOLD_FADE) {
    o.group.scale.setScalar(Math.max(0.001, g.life / GOLD_FADE)); // しぼんで消える
  }
}
const camTarget = new THREE.Vector3(0, 0, 0);
const camAimTmp = new THREE.Vector3(); // カメラの狙い (先読みつき) の再利用ベクトル (回44)
let titleAngle = 0.6;

// ---------- タイトルの実演 (回22): 穴がひとりでに町を片づける ----------
// driver は普段 S (遊び中)。タイトルの時だけ demo を指す。
// driver !== S の時、startFall / updateObjects は点数・音・画面を変えない。
// 回57: 向きを すぐ 変えず に 滑らかに 曲がる (vx/vz を 目標へ lerp)
const DEMO_SPEED = 6.5;
const demo = { holeX: 0, holeZ: 16, holeR: 1.0, wait: 0, vx: 0, vz: 0 };
let driver = S;
// 回57: タイトルカメラの 組み (少し 寄って 低い おもちゃの 視点)
// 回91 (3 周目): もう一段 寄って 低い (実演の「穴が 片づけている」場面を 読みやすく)。
// follow は 穴への 追従を 強めて 穴を 画面の 中心に 保つ
const TITLE_CAM = { dist: 22, height: 11.5, spin: 0.055, follow: 0.72, lift: 3.4 };
const titleFocus = new THREE.Vector3(0, 0, 16); // タイトルカメラが追う点
const titleTmp = new THREE.Vector3();

// ---------- 競う相手の穴 (回27・見た目 I25・回62 で 2 周目) ----------
// 面 3 から 2〜3 個の相手の穴が出る (RULES)。論理は rivals.js (純粋・node で試せる)。
// この節は見た目だけ:
//   - 縁の色が相手ごとに違う (紫・青・橙 — プレイヤーのクリーム色の縁とは別系統)
//     回62: 2 色 torus (明るい内の輪 + emissive) にして 影の中でも 読める縁に
//     回96: 縁の 外側に 薄い 濃い 輪郭 (rimEdge) — 縁の 色が どの 地面でも
//     はっきり 読める (輪郭が 入ると 色が 跳ねる)
//   - 縁に小さな旗 (棒 + 三角旗) を立てて、遠くから見ても相手ごと分かる
//     回62: 棒を高く (てっぺんに 玉)・旗ごとに 違う 白い 家紋 (丸/三角/ひし形)・
//     逃げている時は はためが 大きく 速く (逃げるのが 見える)
//     回96: 旗の 形も 相手ごとに 違う (三角 / 燕尾 / 細長い) — 家紋だけでは
//     遠くで 見分けられない ので シルエットで 分ける
//     回130: てっぺんの 玉を 脅威の色に (輪より 高く 遠くから 読める)
//   - 脅威の輪: 自分より大きい相手は赤い輪・小さい相手は緑の輪 (毎フレーム更新)
//     回62: 破線の輪 (12 本) を 1 つの geometry で (draw call は 1 のまま)・
//     ゆっくり 回る (赤い かつ 近い 時は 速く)・緑は 落ち着いた 濃さ
//     回96: 破線を 2 種 (赤 16 本 = 慌ただしい / 緑 8 本 = 落ち着き) の shared
//     geometry にして 脅威が 変わったら 差し替え・内に 実線の 細い 輪を 足して
//     遠くからでも 輪が 1 つの 円で 読める (赤い 脈動は 内輪も 一緒に 呼吸)
//     回130 (4 周目): 旗の てっぺんの 玉も 脅威の色 (赤/緑) — 地面の 輪を
//     見なくても 遠くから 脅威が 読める。緑の輪は 今 飲める (1.15 倍以上)
//     時だけ 明るく (isEdible — 「小さい」だけでなく 「飲める」が 読める)
//   - 物の後ろに 隠れても 場所が分かる 薄い 輪 (回7 の ghostRing と 同じ 方式)
//   - 縁の内に 暗い 口 (地面に 座る 穴の 入口 として 読める)
//   - 物を飲むと同じ色の輪が 1 回走る (eatPulse)
const RIVAL_COLORS = [0x9a6fd8, 0x4f8fd8, 0xe8923f];
const THREAT_COLORS = { red: 0xe0503c, green: 0x4fb858 };
let rivals = [];
let rivalVis = [];
let rivalTargets = []; // 相手は目標の物を食べない (目標が達成不能にならない)

// 破線の輪 (回62): N 本の 円弧を 1 つの geometry にまとめる (mesh は 1 個)。
// XY 平面に つくる (mesh を -π/2 回して 地面に 寝かせる。rotation.z で 面内で 回る)。
function makeDashedRing(inner, outer, dashes, gap) {
  const pos = [];
  const idx = [];
  const seg = 3; // 1 本の円弧を 3 分割 (滑らかな 弧)
  const span = (Math.PI * 2) / dashes;
  const arc = span * (1 - gap);
  for (let d = 0; d < dashes; d++) {
    const a0 = d * span;
    const base = pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const a = a0 + (arc * s) / seg;
      const c = Math.cos(a), sn = Math.sin(a);
      pos.push(inner * c, inner * sn, 0, outer * c, outer * sn, 0);
    }
    for (let s = 0; s < seg; s++) {
      const i0 = base + s * 2;
      idx.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

// 脅威の輪の shared geometry (回96): 赤は 16 本 (慌ただしい)・緑は 8 本
// (落ち着き)。共有なので 差し替えでも geometry は 増えない
// (layoutRivals が 脅威が 変わったら swap する)。
const THREAT_GEO = {
  red: makeDashedRing(1.18, 1.4, 16, 0.4),
  green: makeDashedRing(1.18, 1.4, 8, 0.5),
};

// 三角旗の 形 (回96): 相手ごとに 違う シルエット (色や家紋だけでなく 遠くで 見分ける)。
// 頂点は 1 番目から fan に 割る (0 は 棒の つけ根)。
function makePennantGeo(i) {
  const kind = ((i % 3) + 3) % 3;
  let pts;
  if (kind === 0) pts = [[0, 0], [0.95, 0.28], [0, 0.56]]; // 三角旗 (従来どおり)
  else if (kind === 1) pts = [[0, 0], [0.95, 0.08], [0.68, 0.28], [0.95, 0.48], [0, 0.56]]; // 燕尾 (くちばし)
  else pts = [[0, 0], [1.2, 0.2], [0, 0.4]]; // 細長い 旗 (長い)
  const pos = [];
  for (let k = 1; k < pts.length - 1; k++) {
    pos.push(pts[0][0], pts[0][1], 0, pts[k][0], pts[k][1], 0, pts[k + 1][0], pts[k + 1][1], 0);
  }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fg.computeVertexNormals();
  return fg;
}
// 家紋の 位置 (各 形の 重心附近・わずかに 手前 = z-fight 防止)
const EMBLEM_POS = [[0.32, 0.28], [0.34, 0.28], [0.4, 0.2]];

// 旗の 家紋 (回62): 相手ごとに 違う 白い 形 (遠くから でも 見分ける)
function makeEmblem(i) {
  const mat = new THREE.MeshBasicMaterial({ color: 0xf7f2e2, side: THREE.DoubleSide });
  let m;
  if (i % 3 === 0) m = new THREE.Mesh(new THREE.CircleGeometry(0.1, 12), mat); // 丸
  else if (i % 3 === 1) m = new THREE.Mesh(new THREE.CircleGeometry(0.12, 3), mat); // 三角
  else { m = new THREE.Mesh(new THREE.CircleGeometry(0.1, 4), mat); m.rotation.z = Math.PI / 4; } // ひし形
  return m;
}

function makeRivalVisual(i, color) {
  const g = new THREE.Group();
  // 短い壁 + 底 (小さいけど深さが見える穴)
  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 0.8, 1.4, 24, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x2a1d12, side: THREE.BackSide })
  );
  wall.position.y = -0.7;
  g.add(wall);
  const bottom = new THREE.Mesh(
    new THREE.CircleGeometry(0.8, 24),
    new THREE.MeshBasicMaterial({ color: 0x0d0805 })
  );
  bottom.rotation.x = -Math.PI / 2;
  bottom.position.y = -1.35;
  g.add(bottom);
  // 暗い 口 (回62): 地面に 座る 穴の 入口。芝生より 一段 暗く 沈んで 見える
  const mouth = new THREE.Mesh(
    new THREE.CircleGeometry(0.97, 24),
    new THREE.MeshBasicMaterial({ color: 0x1c110a, transparent: true, opacity: 0.85 })
  );
  mouth.rotation.x = -Math.PI / 2;
  mouth.position.y = 0.03;
  g.add(mouth);
  // 縁 (色付き — 相手の見分け。回62: emissive 付きで 影の中でも 読める)
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.1, 10, 36),
    new THREE.MeshLambertMaterial({ color, emissive: new THREE.Color(color).multiplyScalar(0.3) })
  );
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.06;
  g.add(rim);
  // 内の 明るい 輪 (回62): 縁を 2 色に (プレイヤーの穴の 縁と 同じ 作り方)
  const rimLight = new THREE.Mesh(
    new THREE.TorusGeometry(1, 0.045, 8, 36),
    new THREE.MeshLambertMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xfff6e0), 0.6) })
  );
  rimLight.rotation.x = Math.PI / 2;
  rimLight.position.y = 0.11;
  g.add(rimLight);
  // 濃い 外縁 (回96): 縁の 外側の 薄い 暗い 輪 — 縁の 色が どの 地面でも
  // はっきり 読める (輪郭が 入ると 色が 跳ねる)。縁より わずかに 外側。
  const rimEdge = new THREE.Mesh(
    new THREE.TorusGeometry(1.13, 0.028, 8, 36),
    new THREE.MeshBasicMaterial({ color: 0x33241a })
  );
  rimEdge.rotation.x = Math.PI / 2;
  rimEdge.position.y = 0.06;
  g.add(rimEdge);
  // 脅威の輪 (自分より大きい = 赤 / 小さい = 緑。回96: 破線 2 種 shared + 1 mesh)
  const ring = new THREE.Mesh(
    THREAT_GEO.red,
    new THREE.MeshBasicMaterial({ color: THREAT_COLORS.red, transparent: true, opacity: 0.8, side: THREE.DoubleSide })
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.05;
  ring.userData.threat = 'red'; // 今の 脅威 (layoutRivals が 変わったら 差し替える)
  g.add(ring);
  // 実線の 細い 内輪 (回96): 遠くからでも 脅威の輪が 1 つの 円で 読める
  // (破線だけだと 遠景で 途切れて 見える)。赤い 脈動は この内輪も 一緒に 呼吸。
  const ringSolid = new THREE.Mesh(
    new THREE.RingGeometry(1.04, 1.11, 32),
    new THREE.MeshBasicMaterial({ color: THREAT_COLORS.red, transparent: true, opacity: 0.3, side: THREE.DoubleSide })
  );
  ringSolid.rotation.x = -Math.PI / 2;
  ringSolid.position.y = 0.045;
  g.add(ringSolid);
  // 薄い 輪 (回62): 物の 後ろに 隠れても 場所が 分かる (回7 の ghostRing と 同じ 方式)
  const ghost = new THREE.Mesh(
    new THREE.RingGeometry(1.02, 1.22, 32),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthTest: false })
  );
  ghost.rotation.x = -Math.PI / 2;
  ghost.position.y = 0.04;
  ghost.renderOrder = 997; // プレイヤーの ghostRing (999/998) の 下
  g.add(ghost);
  // 飲む時の輪 (物を飲んだ時 1 回走る)
  const pulse = new THREE.Mesh(
    new THREE.RingGeometry(1, 1.12, 36),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0, side: THREE.DoubleSide })
  );
  pulse.rotation.x = -Math.PI / 2;
  pulse.position.y = 0.09;
  g.add(pulse);
  // 小さな旗 (回62: 高い 棒 + てっぺんの 白い 玉 + 旗ごとに 違う 家紋)
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.045, 0.045, 2.0, 8),
    new THREE.MeshLambertMaterial({ color: 0x6a4a32 })
  );
  pole.position.y = 1.0;
  flag.add(pole);
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 8),
    // 回130: てっぺんの 玉は 脅威の色 (赤/緑・layoutRivals が 脅威が 変わった時
    // に 差し替える)。始めは 緑 (相手 0.85 < プレイヤー 1.0)。emissive 付きで
    // 影の中でも 読める (縁と 同じ 作り方)
    new THREE.MeshLambertMaterial({ color: THREAT_COLORS.green, emissive: new THREE.Color(THREAT_COLORS.green).multiplyScalar(0.35) })
  );
  knob.position.y = 2.04;
  flag.add(knob);
  // 三角旗 (回96): 形も 相手ごとに 違う (三角 / 燕尾 / 細長い)
  const pennant = new THREE.Mesh(makePennantGeo(i), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  pennant.position.y = 1.35;
  const emblem = makeEmblem(i);
  emblem.position.set(EMBLEM_POS[i % 3][0], EMBLEM_POS[i % 3][1], 0.012); // 旗の 重心附近・わずかに 手前 (z-fight 防止)
  pennant.add(emblem);
  flag.add(pennant);
  const a = (i * Math.PI * 2) / 3 + 0.5;
  flag.position.set(Math.cos(a) * 0.95, 0.05, Math.sin(a) * 0.95);
  g.add(flag);
  scene.add(g);
  return { g, ring, ringSolid, pulse, pennant, knob }; // pennant は frame ではためる (回32・回62 で 逃げると 大きく)・knob は 脅威の色 (回130)
}

// 見た目を行う (reset と毎フレームから呼ぶ)
function layoutRivals() {
  for (let i = 0; i < rivals.length; i++) {
    const rv = rivals[i], vis = rivalVis[i];
    if (!vis) continue;
    vis.g.visible = rv.alive;
    if (!rv.alive) continue;
    vis.g.position.set(rv.x, 0, rv.z);
    vis.g.scale.setScalar(rv.r);
    // 脅威の輪 (回96): 脅威が 変わったら geometry を 差し替え (赤 16 本 / 緑 8 本)。
    // shared geometry なので 増殖しない。色は 破線と 実線の 内輪の 両方に。
    const th = threatRing(rv.r, S.holeR);
    if (vis.ring.userData.threat !== th) {
      vis.ring.geometry = THREAT_GEO[th];
      vis.ring.userData.threat = th;
      // 回130: 旗の てっぺんの 玉も 脅威の色に (遠くから 読める)
      vis.knob.material.color.setHex(THREAT_COLORS[th]);
      vis.knob.material.emissive.setHex(THREAT_COLORS[th]).multiplyScalar(0.35);
    }
    vis.ring.material.color.setHex(THREAT_COLORS[th]);
    vis.ringSolid.material.color.setHex(THREAT_COLORS[th]);
  }
}

// 1 フォーム: 相手は動いて食べる (プレイヤーと同じ judge) → 飲み判定 → 見た目
// 回51 (2 周目): player を渡して 逃げる 動きを 加え・動く向きへ 少し 傾く
// (おもちゃのような 手ざわり)・赤い 脅威の輪が 近い 時だけ ゆっくり 脈動
// (1.4 秒周期 — 明滅ではない)。
const RIVAL_LEAN = 0.10; // 動く向きへの 傾き (rad・速度は ほぼ一定 なので 傾きも ほぼ一定)
const THREAT_PULSE_DIST = 12.0; // この距離以内の 赤い 相手だけ 脈動する
function updateRivals(dt, time) {
  for (let i = 0; i < rivals.length; i++) {
    const rv = rivals[i];
    if (!rv.alive) continue;
    const px = rv.x, pz = rv.z;
    // 回85 (3 周目): 別の 相手が 狙っている物を 渡して 取り合いを 止める
    // (claimedTargets は 死んだ相手と 自分を 除外した 目標の Set)。
    const eaten = stepRival(rv, rivalTargets, dt, { x: S.holeX, z: S.holeZ, r: S.holeR }, claimedTargets(rivals, rv.id));
    if (eaten) {
      // 飲まれた物は町から消える (プレイヤーはもう落とせない)
      eaten.state = 'gone';
      scene.remove(eaten.group);
      instSync(eaten);
      grid.remove(eaten);
      wobbling.delete(eaten);
      setContactAt(eaten, eaten.x, eaten.z, 0); // 接地の影も消す (回28)
      shadowsDirty();
    }
    rv.eatPulse = Math.min(1, rv.eatPulse + dt * 1.6);
    // 動く向きへの 傾き (回51): 動いた 方向へ なめらかに 傾げ、止まったら 元にもどす
    const vis = rivalVis[i];
    if (vis) {
      const mdx = rv.x - px, mdz = rv.z - pz;
      const md = Math.hypot(mdx, mdz);
      const tx = md > 0.0005 ? (mdz / md) * RIVAL_LEAN : 0;
      const tz = md > 0.0005 ? (-mdx / md) * RIVAL_LEAN : 0;
      const k = Math.min(1, dt * 6); // 約 0.17 秒で 傾き向きに 収束 (移動の 加速と 同じ 速さ感)
      vis.leanX = (vis.leanX || 0) + (tx - (vis.leanX || 0)) * k;
      vis.leanZ = (vis.leanZ || 0) + (tz - (vis.leanZ || 0)) * k;
      vis.g.rotation.x = vis.leanX;
      vis.g.rotation.z = vis.leanZ;
    }
  }
  const res = checkEats(rivals, { x: S.holeX, z: S.holeZ, r: S.holeR });
  if (res.rivalEaten.length > 0) {
    // 相手が飲まれた音 (回116: 飲まれた 相手の 位置へ 置く)
    const re0 = res.rivalEaten[0];
    audio.play('poton', { pan: panFor((re0 ? re0.x : S.holeX) - S.holeX) });
    shadowsDirty();
  }
  layoutRivals();
  // 飲む輪 (layout の後に重ねる) と 脅威の 脈動 (回51)
  for (let i = 0; i < rivals.length; i++) {
    const rv = rivals[i], vis = rivalVis[i];
    if (!vis || !rv.alive) continue;
    if (rv.eatPulse < 1) {
      vis.pulse.scale.setScalar(1 + rv.eatPulse * 1.2);
      vis.pulse.material.opacity = (1 - rv.eatPulse) * 0.7;
    } else {
      vis.pulse.material.opacity = 0;
    }
    // 赤い 脅威 (自分より大きい) で 近い 時だけ ゆっくり 脈動 (ART: 明滅させない)
    // 回62: 破線の輪は 常に ゆっくり 回る (視線を 引く。明滅ではない)。
    // 緑の 輪は 落ち着いた 濃さに (赤い 脅威が 目立つ)
    const dPlayer = Math.hypot(rv.x - S.holeX, rv.z - S.holeZ);
    const th = threatRing(rv.r, S.holeR);
    // 回130: 緑の輪は 今 飲める (1.15 倍以上) 時だけ 明るく —
    // 「小さい」だけでなく 「飲める」が 目で見える (判定は canEat のまま)
    const edible = isEdible(S.holeR, rv.r);
    const redClose = threatRing(rv.r, S.holeR) === 'red' && dPlayer <= THREAT_PULSE_DIST;
    vis.ring.rotation.z += dt * (redClose ? 1.1 : 0.3);
    if (redClose) {
      const p = 0.5 + 0.5 * Math.sin(time * 4.5 + i * 2.1); // 周期 約 1.4 秒
      vis.ring.material.opacity = 0.62 + 0.26 * p;
      vis.ring.scale.setScalar(1 + 0.05 * p);
      vis.ringSolid.material.opacity = 0.3 + 0.18 * p; // 内輪も 一緒に 呼吸 (回96)
      vis.ringSolid.scale.setScalar(1 + 0.05 * p);
    } else {
      vis.ring.material.opacity = th === 'red' ? 0.8 : (edible ? 0.72 : 0.55);
      vis.ring.scale.setScalar(1);
      vis.ringSolid.material.opacity = th === 'red' ? 0.3 : (edible ? 0.26 : 0.18);
      vis.ringSolid.scale.setScalar(1);
    }
  }
  if (res.playerEaten) gameOver('eaten'); // 飲まれたら負け (RULES)
}

// 面 1 の町を作り直す (実演はくり返す。全部の面 くりあ後のタイトルにも使う)
function rebuildDemoTown() {
  for (const o of objects) scene.remove(o.group);
  for (const c of scene.children.slice()) {
    if (!c.userData.keep) scene.remove(c);
  }
  town = makeTown(1);
  objects = town.objects;
  benchKinds = BENCH_KINDS;
  townAnim = town.anim || []; // 動く町 (回32)
  collectWavers();
  gold = null; goldT = GOLD_FIRST; // 金の箱 (回30): 実演の町にも出さない
  rowMarkers = []; // 列の頭の目印 (回133): 実演の町には置かない (mesh は上の掃除で消える)
  applyLook(1);
  setGround(1);
  rebuildGrid(); // 実演の町も格子に入れる (回24)
  rebuildContacts(); // 実演の町も接地の影を作り直す (回28)
  rivals = []; rivalVis = []; rivalTargets = []; // 実演 (面1) に相手はいない (回27)
  shadowsDirty(); // 影のマップを 1 回だけ描き直す
  demo.holeX = 0; demo.holeZ = 16; demo.holeR = 1.0; demo.wait = 0;
  demo.vx = 0; demo.vz = 0;
}

// 回59 (安定 2 周目): 実演の目標選びも 格子から近い物だけ取り出す
// (全部の物を調べない)。格子の取り出しは 正方形の中を 取りこぼさない:
//   ・正方形の 外にある物は DEMO_SCAN_R より 遠い
//   ・だから 見つかった 目標が DEMO_SCAN_R 以内なら、それが 全球の
//     一番近い物 (perf.test で 従来と 同じ 目標になることを 証明)
// 範囲内に 見つからなかった時 (または 円のはしご 以上に 見つかった時)
// だけ 全部の物を 1 回 調べる (動きは 従来と 同じ)。
const DEMO_SCAN_R = 22;
const demoScratch = [];
function updateDemo(dt) {
  // 落とせる物 (judge と同じ判定) のうち一番近い物へ向かう
  let best = null, bd = Infinity;
  const near = grid.query(demo.holeX, demo.holeZ, DEMO_SCAN_R, demoScratch);
  for (const o of near) {
    if (o.state !== 'idle' && o.state !== 'wobble') continue;
    if (!canFall(o.size, demo.holeR)) continue;
    const d = Math.hypot(o.x - demo.holeX, o.z - demo.holeZ);
    if (d < bd) { bd = d; best = o; }
  }
  if (!best || bd > DEMO_SCAN_R) {
    // 範囲内に 確実な 目標が 無い → 全部の物を 1 回 調べる (従来どおり)
    for (const o of objects) {
      if (o.state !== 'idle' && o.state !== 'wobble') continue;
      if (!canFall(o.size, demo.holeR)) continue;
      const d = Math.hypot(o.x - demo.holeX, o.z - demo.holeZ);
      if (d < bd) { bd = d; best = o; }
    }
  }
  let wx = 0, wz = 0;
  if (best) {
    demo.wait = 0;
    const dx = best.x - demo.holeX, dz = best.z - demo.holeZ;
    const d = Math.hypot(dx, dz) || 1;
    wx = (dx / d) * DEMO_SPEED;
    wz = (dz / d) * DEMO_SPEED;
  } else {
    // 落とせる物が無くなるか、穴がある大きさまで育ったら町を作り直して最初から
    demo.wait += dt;
    if (demo.wait > 2.5 || demo.holeR >= 4.5) rebuildDemoTown();
  }
  // 回57: 目標の向きへ 滑らかに 曲がる (その場で 逆向き にならない)
  const k = Math.min(1, dt * 2.6);
  demo.vx += (wx - demo.vx) * k;
  demo.vz += (wz - demo.vz) * k;
  demo.holeX = THREE.MathUtils.clamp(demo.holeX + demo.vx * dt, -42, 42);
  demo.holeZ = THREE.MathUtils.clamp(demo.holeZ + demo.vz * dt, -42, 42);
  updateObjects(dt, clock.elapsedTime);
}

const hudEl = document.getElementById('hud');
const titleEl = document.getElementById('title');
const overEl = document.getElementById('over');
const overtitleEl = document.getElementById('overtitle');
const overinfoEl = document.getElementById('overinfo');
const clearEl = document.getElementById('clear');
const clearTitleEl = document.getElementById('clearTitle');
const clearStarsEl = document.getElementById('clearStars');
const clearInfoEl = document.getElementById('clearInfo');
const clearSubEl = document.getElementById('clearSub'); // 全部の面が終わった画面の 2 行目 (回35)
const clearBestEl = document.getElementById('clearBest'); // ベスト記録 (回35・localStorage)
const clearStageListEl = document.getElementById('clearStageList'); // 面の星の内訳 (回70)
const clearBigRowEl = document.getElementById('clearBigRow'); // 一番大きかった物の行 (回104)
const clearBigIconEl = document.getElementById('clearBigIcon'); // 一番大きかった物の絵 (回104)
const clearBigTextEl = document.getElementById('clearBigText'); // 一番大きかった物の文 (回104)
const clearNewBestEl = document.getElementById('clearNewBest'); // 新記録の札 (回70)
const clearNextEl = document.getElementById('clearNext');
const clearTimeEl = document.getElementById('clearTime'); // のこり時間の一行 (回58)
const clearCoinsIconEl = document.getElementById('clearCoinsIcon'); // くりあのコインの絵 (回58)
const clearCoinsNumEl = document.getElementById('clearCoinsNum'); // くりあのコインの大きい数字 (回58)
const clearGainEl = document.getElementById('clearGain'); // 増えたコインの札 +N◎ (回92)
const timeEl = document.getElementById('time');
const timebarFillEl = document.getElementById('timebarfill'); // 残りの時間のバー (回40)
// 回109 (I04 4 周目): 時間のバーの 星の境目の目盛りと いまの星の段の札。
// 目盛りの位置は rules.js の starTickFracs (STAR3_F/STAR2_F と 1 か所)。
const timebarEl = document.getElementById('timebar');
const starRowEl = document.getElementById('starrow');
let lastStarTier = -1; // 境目を跨いだ時だけ 札を書き換える (明滅ではない)
for (const f of starTickFracs()) {
  const tk = document.createElement('div');
  tk.className = 'ttick';
  tk.style.left = (f * 100).toFixed(1) + '%';
  timebarEl.appendChild(tk);
}
function updateStarRow() {
  const tier = starsFor(S.timeLeft, S.stageTime);
  if (tier === lastStarTier) return; // 変わかった時だけ DOM を触る
  lastStarTier = tier;
  starRowEl.textContent = '★'.repeat(tier) + '☆'.repeat(3 - tier);
}
// 回144 (I04 5 周目): 星の段が 下がるまで あと 何秒か の札 (#starnext)。
// 文は rules.js の starNextText (段は stars と 同じ 源)。文が 変わった時
// だけ 書く (0.1 秒の 目 granularity — 明滅ではない)。★1 は 空文。
const starNextEl = document.getElementById('starnext');
let lastStarNextText = null;
function updateStarNext() {
  const txt = starNextText(S.timeLeft, S.stageTime);
  if (txt === lastStarNextText) return;
  lastStarNextText = txt;
  starNextEl.textContent = txt;
}
const eatenEl = document.getElementById('eaten');
const goalEl = document.getElementById('goal');
const goalLeftEl = document.getElementById('goalleft'); // 残りの数の大きい札 (回56)
const goalBarFillEl = document.getElementById('goalbarfill'); // 目標の進みのバー (回124)
const goalIconEl = document.getElementById('goalIcon');
const bandIconEl = document.getElementById('bandIcon');
const bandNextIconEl = document.getElementById('bandnexticon'); // 次の帯の絵 (回56)
const coinIconEl = document.getElementById('coinicon'); // コインの絵 (回56)
const coinsEl = document.getElementById('coins');
const barEl = document.getElementById('barfill');
const barWrap = document.getElementById('bar');
const barNeedleEl = document.getElementById('barneedle'); // 帯のバーの 白い針 (回90)
const barThreshEl = document.getElementById('barthresh'); // 次の帯の境目の 数値 (回143)
const timeWrapEl = document.getElementById('timewrap'); // 時間の札 (回90: 残り 10 秒で ふちが 橙)
const bandLabelEl = document.getElementById('bandlabel');
const bandNumEl = document.getElementById('bandnum'); // 穴の大きさの数字 (回39)
const bandNextEl = document.getElementById('bandnext'); // 次の帯の一行 (回39)
const bandNeedEl = document.getElementById('bandneed'); // あと育つ量の札 (回74)
const introEl = document.getElementById('intro');
const introStageEl = document.getElementById('introStage');
const introGoalEl = document.getElementById('introGoal');
const introWarnEl = document.getElementById('introWarn'); // 面 3〜5 の 競う相手の 注意 (回51)
const introHintEl = document.getElementById('introHint'); // 面 5 の ひらめき (回87)
const introBadgeEl = document.getElementById('introBadge'); // めん N の 札 (回58)
const introDotsEl = document.getElementById('introDots'); // 面の進み方の丸 (回92)
const introGoalIconEl = document.getElementById('introGoalIcon'); // 目標の絵 (回58)
const introGoalCountEl = document.getElementById('introGoalCount'); // 目標の数の札 ×N (回92)
const introTimeEl = document.getElementById('introTime'); // 時間かぎりの一行 (回58)
const growMsgEl = document.getElementById('growmsg');
const multEl = document.getElementById('mult'); // 連続の倍率 (回30)
const multBarEl = document.getElementById('multbar'); // 連続の窓のバー (回99)
const multBarFillEl = document.getElementById('multbarfill');
const goldMsgEl = document.getElementById('goldmsg'); // 金の箱の字 (回30)
let lastMult = 1; // 倍率の変化だけで pop を出す用
let lastMultText = ''; // 札の文 (倍率・連鎖の数) の変化だけで書き直す用 (回99)
// 金の箱の字 (回30): growmsg と同じ要領で 1 回だけ見せる
function showGoldMsg() {
  goldMsgEl.textContent = '金の箱！ 時間 +5 秒！';
  goldMsgEl.classList.remove('show');
  void goldMsgEl.offsetWidth; // アニメーションをやり直す
  goldMsgEl.classList.add('show');
}
const shopEl = document.getElementById('shop');
const shopCoinsEl = document.getElementById('shopCoins');
const shopCoinsIconEl = document.getElementById('shopCoinsIcon'); // 残高の コインの絵 (回92)
const shopRowsEl = document.getElementById('shopRows');
const shopMsgEl = document.getElementById('shopMsg');
const shopTipEl = document.getElementById('shoptip'); // 面の始まりの効き目のヒント (回54)
const shopChipsEl = document.getElementById('shopchips'); // HUD の効き目の札 (回88)
const shopHaveEl = document.getElementById('shopHave'); // かいもの パネルの「いまの効き目」 (回88)
const logoEl = document.getElementById('logo');
const titleTextEl = document.getElementById('titleText');
const pauseEl = document.getElementById('pause'); // 一時停止の面 (回31)
// 一時停止の 面の中身 (回66): この面の 状況と 音の 状態を 出す
const pauseStatsEl = document.getElementById('pauseStats');
const pauseSoundEl = document.getElementById('pauseSound');
// 回100: 目標の 進み方と 競う相手 の 行 (居ない面は hidden)
const pauseGoalEl = document.getElementById('pauseGoal');
const pauseRivalsEl = document.getElementById('pauseRivals');
// 回135: つづける よびの 数字と カードの ボタン (マウスと指でも 選べる)
const resumeCdEl = document.getElementById('resumeCd');
const pauseBtnResume = document.getElementById('pauseBtnResume');
const pauseBtnTitle = document.getElementById('pauseBtnTitle');

// タイトルのロゴ (回22): 描えれば DOM の題の代わりに出す。
// 描けなければ DOM の題のまま (ゲームは壊さない)。
// 回57: 描けたら タイトル中に 絵を 动画する (コーンが 沈む・粉むれが 立つ)。
let logoShown = false;
let titleLogoT = 0;
function showTitleLogo() {
  try {
    if (drawLogo(logoEl)) {
      logoShown = true;
      logoEl.classList.remove('hidden');
      titleTextEl.classList.add('hidden');
    }
  } catch (e) { /* DOM の題を残す */ }
}
showTitleLogo();

// ---------- 買い物 (回18・2 周目は回54・4 周目は回122) ----------
// 面の間 (stageClear) と負けの画面 (gameOver) で 1/2/3 を押して買う。
// 行の情報は rules.js の shopRowInfo (node で試せる): キー・名前・level の丸・
// 「今の効き目 → 買ったあとの効き目」・値段 (足りない時は「あと N コイン」)。
// 回122: 効き目を 具体的な gameplay の数値 (shopDetailText) の 2 段目を 行と
// 買ったあとの札に 出す (おとせる大きさ / m/びょう / 面1 の秒数)。
function shopSpan(cls, text) {
  const s = document.createElement('span');
  s.className = cls;
  s.textContent = text;
  return s;
}
function updateShop() {
  const prices = pricesFor(S.up, S.coins);
  shopCoinsEl.textContent = '◎ コイン ' + S.coins;
  drawHudIcon(shopCoinsIconEl, 'coin'); // 残高の絵 (回92・面のたびに描き直す)
  // いまの効き目の 1 行 (回88): 買ってある物だけ・何もなければ「まだ ない」
  const have = appliedEffects(S.up);
  shopHaveEl.textContent = have.length ? 'いま の 効き目: ' + have.join(' ・ ') : 'まだ かいもの は ない';
  shopRowsEl.textContent = '';
  for (const k of SHOP_KEYS) {
    const info = shopRowInfo(k, S.up[k], S.coins);
    const div = document.createElement('div');
    // 回92: MAX の行は 金の縁 (cant とは別の 見た目)
    div.className = 'maru shoprow' + (info.maxed ? ' maxed' : prices[k] === null ? ' cant' : ' buyable');
    div.dataset.key = k; // クリックで買う (回23)
    // 行の絵 (回58): 始めの大きさ=穴 / 速さ=ブーツ / 時間=とけい (icons.js の SHOP_ICON)
    const ic = document.createElement('canvas');
    ic.width = 96; ic.height = 96;
    ic.className = 'shopicon';
    div.appendChild(ic);
    drawHudIcon(ic, SHOP_ICON[k] || 'coin');
    div.appendChild(shopSpan('skey', '[' + info.key + ']'));
    div.appendChild(shopSpan('sname', info.name));
    const pips = document.createElement('span');
    pips.className = 'pips';
    for (let i = 0; i < SHOP[k].max; i++) {
      pips.appendChild(shopSpan(i < info.level ? 'pip on' : 'pip off', i < info.level ? '●' : '○'));
    }
    div.appendChild(pips);
    const eff = document.createElement('span');
    eff.className = 'eff';
    eff.textContent = info.effectNow;
    div.appendChild(eff);
    if (!info.maxed) {
      div.appendChild(shopSpan('next', ' → ' + info.effectNext));
    }
    if (info.maxed) {
      div.appendChild(shopSpan('price maxed', '— MAX'));
    } else if (info.canBuy) {
      div.appendChild(shopSpan('price', '◎' + info.price));
    } else {
      div.appendChild(shopSpan('price need', '◎' + info.price + ' (あと ' + info.needMore + ' コイン)'));
    }
    // 回122: 2 段目 — 効き目の あらたな数値 (今の → 買ったあとの)
    const det = document.createElement('span');
    det.className = 'detail';
    det.textContent = info.maxed
      ? info.detail
      : 'かったら: ' + info.detailNext;
    div.appendChild(det);
    shopRowsEl.appendChild(div);
  }
}
// 買い物のクリック (回23): 行だけ受け付けて、窓のクリック (次の面へ) は起こさない。
// 1/2/3 キーは従来どおり (buy() は同じ経路なので効き目も同じ)。
shopRowsEl.addEventListener('pointerdown', (e) => {
  const row = e.target.closest ? e.target.closest('.shoprow') : null;
  if (!row || !row.dataset.key) return;
  e.stopPropagation(); // 窓の pointerdown (advance) を止める
  e.preventDefault();
  audio.ensure();
  buy(row.dataset.key);
});
function showShop() {
  shopMsgEl.textContent = '';
  shopMsgEl.classList.remove('show');
  updateShop();
  shopEl.classList.remove('hidden');
}
function hideShop() {
  shopEl.classList.add('hidden');
}
function buy(key) {
  if (S.phase !== 'stageClear' && S.phase !== 'gameOver') return;
  const info = shopRowInfo(key, S.up[key], S.coins);
  if (!info || info.maxed) return;
  if (!info.canBuy) {
    // 買えなかった時 (回54): 行が少し揺れて・きしみ音・「あと N コイン」の字。
    // 前は黙って何も起きなかった (クリックの反応が無いように見えた)。
    const row = shopRowsEl.querySelector('[data-key="' + key + '"]');
    if (row) {
      row.classList.remove('deny');
      void row.offsetWidth; // アニメーションをやり直す
      row.classList.add('deny');
    }
    shopMsgEl.textContent = 'コインが 足りない (' + info.needMore + ' コイン あれば かったね)';
    shopMsgEl.classList.remove('show');
    void shopMsgEl.offsetWidth;
    shopMsgEl.classList.add('show');
    audio.play('wobble');
    return;
  }
  const p = info.price;
  S.coins -= p;
  S.up[key]++;
  audio.play('grow', { step: S.up[key] }); // 育つ音と同じ、level が上がるほど高い
  const it = SHOP[key];
  // 回122: 買ったあとの札に あらたな数値 ( shopDetailText) を 足す
  shopMsgEl.textContent = it.name + ' Lv.' + S.up[key] + ' に あがった！ ('
    + it.effectText(S.up[key]) + '・' + shopDetailText(key, S.up[key]) + ')';
  shopMsgEl.classList.remove('show');
  void shopMsgEl.offsetWidth; // アニメーションをやり直す
  shopMsgEl.classList.add('show');
  updateShop();
  // 回126 (I21 4 周目): 買った行に はねる 一発 (明滅ではない)。
  // updateShop が 行を つくり直すので、新しい行に 付ける。
  const boughtRow = shopRowsEl.querySelector('[data-key="' + key + '"]');
  if (boughtRow) {
    boughtRow.classList.remove('bought');
    void boughtRow.offsetWidth;
    boughtRow.classList.add('bought');
  }
  // 回126: 残高の 数字も 弾む (買った 量が 一目で 分かる)
  bumpEl(shopCoinsEl, 1.2);
  // 回126: くりあの画面の コイン表示を 残高と 揃える。
  // かさ上げ (countUpCoins) の 最中に 買った 時は rAF を 止めてから 書く
  // (さもないと 次のフレームで かさ上げ前の 値に 上書され 古い 数字が 残る)。
  if (flowRaf) { cancelAnimationFrame(flowRaf); flowRaf = 0; }
  if (clearCoinsText) {
    clearInfoEl.textContent = clearCoinsText(S.coins);
    clearCoinsNumEl.textContent = String(S.coins);
    bumpEl(clearCoinsNumEl, 1.25);
  }
}

// 面の始まりの効き目ヒント (回54): 買い物の効き目が有効な時だけ 1 行見せる。
// startPlay から呼ぶ (intro のうしろ・2.6 秒で消える)。何も買っていなければ出さない。
let shopTipTimer = 0;
function showShopTip() {
  clearTimeout(shopTipTimer);
  shopTipEl.classList.remove('show');
  const eff = appliedEffects(S.up);
  if (!eff.length) { shopTipEl.textContent = ''; return; }
  shopTipEl.textContent = 'かいもの の 効き目: ' + eff.join(' ・ ');
  void shopTipEl.offsetWidth; // アニメーションをやり直す
  shopTipEl.classList.add('show');
  shopTipTimer = setTimeout(() => shopTipEl.classList.remove('show'), 2600);
}

// HUD の効き目の札 (回88): 買った level ごとに 1 枚 (面のあいだ中 見えたまま)。
// shoptip (2.6 秒) とは別に、遊びのあいだ 効き目が 画面から 消えない。
// beginIntro から呼ぶ (面のたびに S.up から つくり直す・何も買っていなければ hidden)。
function updateShopChips() {
  const chips = shopChips(S.up);
  shopChipsEl.textContent = '';
  if (!chips.length) { shopChipsEl.classList.add('hidden'); return; }
  shopChipsEl.classList.remove('hidden');
  chips.forEach((c, i) => {
    const s = document.createElement('span');
    s.className = 'chip pop';
    s.style.animationDelay = (0.12 + i * 0.12) + 's'; // intro の 札と 続けて はねる
    s.textContent = c.text;
    shopChipsEl.appendChild(s);
  });
}

// ---------- 面の流れの時間軸 (回23) ----------
// 面のくりあの画面: 星が順にはねて出る → コインが増える (count-up)。
// 画面が変わる (次の面・やり直し・タイトル) ときは全部取り消す。
let flowTimers = [];
let flowRaf = 0;
// 回126 (I21 4 周目): くりあの画面の コインの文 つくり (infoText / victoryText)。
// 買い物で 残高が 動いても くりあの画面の 数字を 同じ 文で 書直せるように 持つ。
// clearFlow で 必ず null に alsoどす (次の面や タイトルに 持ち越さない)。
let clearCoinsText = null;
function afterFlow(sec, fn) { flowTimers.push(setTimeout(fn, sec * 1000)); }
function clearFlow() {
  for (const t of flowTimers) clearTimeout(t);
  flowTimers = [];
  if (flowRaf) { cancelAnimationFrame(flowRaf); flowRaf = 0; }
  clearCoinsText = null;
}
// コインが増える: from → to まで 0.7 秒でかさ上げして見せる (makeText(coins) が文を作る)。
// 回58: くりあの大きい数字 (#clearCoinsNum) も 同じ数で かさ上げし、
// 着いた時に 1 回だけ 弾む (明滅ではない)。
function countUpCoins(from, to, makeText) {
  const t0 = performance.now();
  const dur = 700;
  const step = (now) => {
    const k = Math.min(1, (now - t0) / dur);
    const e = 1 - Math.pow(1 - k, 3); // easing: 早い → ゆっくり着く
    const v = Math.round(from + (to - from) * e);
    clearInfoEl.textContent = makeText(v);
    clearCoinsNumEl.textContent = String(v);
    if (k < 1) {
      flowRaf = requestAnimationFrame(step);
    } else {
      flowRaf = 0;
      bumpEl(clearCoinsNumEl, 1.3); // 着地の弾み (回58)
    }
  };
  flowRaf = requestAnimationFrame(step);
}

// 数字の弾み (強さは --bump で CSS に渡す)
function bumpEl(el, strength, wobble = false) {
  el.style.setProperty('--bump', strength.toFixed(2));
  el.classList.remove('bump');
  el.classList.remove('bumpw'); // 回149: 连续が 長いときは 揺れながら 弾む 方へ
  void el.offsetWidth; // アニメーションをやり直す
  el.classList.add(wobble ? 'bumpw' : 'bump');
}
function showGrowMsg(comboN, grew) {
  // 回108: 札に 実際の育つ量も 出す (growMsgText は rules.js — 文の形を 1 か所に)
  // 回114: 一字ずつ ずらして 出す — 字が おもちゃの ように 次々に 弾む
  // (.gch の growchar・CSS は index.html。文は growMsgText のまま)
  const text = growMsgText(comboN, grew);
  growMsgEl.textContent = '';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    const sp = document.createElement('span');
    sp.className = 'gch';
    // 回149: 数字と × + ! . は深い琥珀の アクセント (连续の札 #mult と 同じ色)。
    // 残りの字は 温かい黄のまま — 白く光らせない。
    if (/[0-9×+!.]/.test(chars[i])) sp.classList.add('gnum');
    sp.textContent = chars[i];
    sp.style.animationDelay = (i * 0.04).toFixed(3) + 's'; // 一字 0.04 秒ずつ
    growMsgEl.appendChild(sp);
  }
  // 連続の数が多いほど大きく (回45): 最大 ×1.36。白く光らせない (CSS の色はそのまま)
  growMsgEl.style.setProperty('--gpop', (1 + Math.min(comboN, 8) * 0.045).toFixed(3));
  growMsgEl.classList.remove('show');
  void growMsgEl.offsetWidth;
  growMsgEl.classList.add('show');
}

// ---------- HUD の穴の大きさの帯 ----------
// 帯の色と境目は TIERS (rules.js) から 1 か所でつくる。
{
  const stops = [];
  // 最初の帯の境目までは「まだ何も落とせない」の砂色
  stops.push('#cfc4b0 0 ' + pct(tierThreshold(TIERS[0])));
  const bandColors = ['#8fbf6f', '#7fb8cf', '#eec25a', '#e0906a', '#b48fd4'];
  for (let k = 0; k < TIERS.length; k++) {
    // 帯 k は [この帯の境目, 次の帯の境目) を色で示す
    const from = tierThreshold(TIERS[k]);
    const to = k === TIERS.length - 1 ? HOLE_MAX : tierThreshold(TIERS[k + 1]);
    stops.push(bandColors[k] + ' ' + pct(from) + ' ' + pct(to));
  }
  barWrap.style.background = 'linear-gradient(90deg,' + stops.join(',') + ')';
  // 境目の目盛り
  for (const t of TIERS) {
    const tick = document.createElement('div');
    tick.className = 'tick';
    tick.style.left = pct(tierThreshold(t));
    barWrap.appendChild(tick);
  }
}
function pct(holeR) {
  return Math.min(100, (holeR / HOLE_MAX) * 100).toFixed(2) + '%';
}
let lastBand = -2;
let lastBandNum = ''; // 穴の数字の表示 (回39): 表示が変わった時だけ DOM を触る
let lastBandNext = ''; // 次の帯の一行 (回108): 進みの % が 変わったらだけ 書き直す
let lastBandThresh = null; // 帯のバーの 境目の数値 (回143): 文と 位置が 変わったらだけ 書く
let lastGoalLeft = ''; // 残りの数の札 (回56): 減った時だけ 弾む
let shownCoins = 0; // コインの 表示の数字 (回90): S.coins を 追いかけて かさ上げ
// HUD の絵は try/catch 囲い: 絵がどんな理由で失敗してもゲームは止まらない (回20 の教訓)
function drawHudIcon(el, kind) {
  try { drawIcon(el, kind); } catch (e) { /* 絵だけ諦める */ }
}
// 目標の札の文 (回56): 「車 4/9」と 残りの数は別の大きい札 (#goalleft) に出す。
// 残りの数は 減った時だけ 弾む (frame の lastGoalLeft で見分ける)。
function goalText() {
  const st = STAGES[S.stage - 1];
  return st.label + ' ' + S.goalHave + '/' + S.goalNeed;
}
function goalLeftText() {
  return 'のこり ' + Math.max(0, S.goalNeed - S.goalHave);
}
// 目標の 進みの バー (回124・I19 4 周目): のこりの 札の 下の 細い バー。
// 幅は rules.js の goalProgress (have/need の 1 か所)。表示の 変化だけで
// style を 書く (明滅ではない)。transition は CSS 側 (0.25 秒)。
let lastGoalBar = -1;
function updateGoalBar() {
  const w = Math.round(goalProgress(S.goalHave, S.goalNeed) * 1000) / 10; // 0.1% 刻み
  if (w !== lastGoalBar) {
    lastGoalBar = w;
    goalBarFillEl.style.width = w + '%';
  }
}
function updateBandHUD() {
  barEl.style.width = pct(S.holeR);
  barNeedleEl.style.left = pct(S.holeR); // 回90: 針も 穴の 大きさへ つく
  // 穴の大きさの数字 (回39): 育つたびに上がる。表示が変わった時だけ更新
  const numTxt = '穴 ' + S.holeR.toFixed(2);
  if (numTxt !== lastBandNum) {
    lastBandNum = numTxt;
    bandNumEl.textContent = numTxt;
  }
  const b = bandFor(S.holeR);
  if (b !== lastBand) {
    lastBand = b;
    bandLabelEl.textContent = b >= 0 ? 'おとせる物: ' + TIERS[b].name : 'おとせる物: —';
    drawHudIcon(bandIconEl, b >= 0 ? BAND_ICON[b] : BAND_NONE_ICON); // 帯の絵 (次に落とせる物の絵)
    // 次の帯の一行 (回39): どの物の境目まで育てば次の帯かを示す。
    // 回56: 前に 次の帯の 絵も 出す (すべて おとせる 時は 隠す)
    const next = nextBandFor(S.holeR);
    bandNextIconEl.classList.toggle('hidden', next < 0);
    if (next >= 0) drawHudIcon(bandNextIconEl, BAND_ICON[next]);
    bandLabelEl.classList.remove('pop');
    void bandLabelEl.offsetWidth; // アニメーションをやり直す
    bandLabelEl.classList.add('pop');
  }
  // 次の帯の一行 (回39): 回108 で 次の境目までの 進みを パーセントで 出す。
  // 文は rules.js の bandNextText (progress は bandProgress — 帯の境目で 0 にもどる)。
  // 表示が変わった時だけ DOM を触る (育つたびに % 上がる・明滅ではない)。
  const nextB = nextBandFor(S.holeR);
  // 回143: bandRemain (次の境目までの 絶対量) を 一緒に 出す (% の 補完)。
  const nextTxt = bandNextText(nextB >= 0 ? TIERS[nextB].name : null, bandProgress(S.holeR), bandRemain(S.holeR));
  if (nextTxt !== lastBandNext) {
    lastBandNext = nextTxt;
    bandNextEl.textContent = nextTxt;
  }
  // 回143: 帯のバーの 中の 境目の 目盛の そばに 次の境目の 数値を 置く。
  // 文は rules.js の bandThresholdText (次の帯が 開く holeR・小数1桁)。
  // 全部 おとせる 時は 隠す。表示の 変化だけで DOM を 触る (明滅なし)。
  const thTxt = bandThresholdText(S.holeR);
  if (thTxt !== lastBandThresh) {
    lastBandThresh = thTxt;
    barThreshEl.textContent = thTxt;
    barThreshEl.classList.toggle('hidden', thTxt === '');
    if (nextB >= 0) barThreshEl.style.left = pct(tierThreshold(TIERS[nextB]));
  }
}

// あと育つ量の札 (回74): 縁で大きすぎる物を揺らしている間、
// その物を落とせるのに足りない holeR を出す (複数揺れていたら一番近い物)。
// 文が変わった時だけ DOM を触る (明滅なし)。揺れていなければ隠す。
// 計算は rules.js の growthNeeded (canFall ⇔ 0) と同じ式なので HUD と判定がずれない。
let lastWobbleHint = '';
function updateWobbleHint() {
  let need = -1;
  if (S.phase === 'play' && driver === S) {
    for (const o of wobbling) {
      const g = growthNeeded(o.size, S.holeR);
      if (g > 0 && (need < 0 || g < need)) need = g;
    }
  }
  const txt = need >= 0 ? 'この物には あと ' + need.toFixed(2) + ' 育つと おとせる' : '';
  if (txt !== lastWobbleHint) {
    lastWobbleHint = txt;
    bandNeedEl.textContent = txt;
    bandNeedEl.classList.toggle('hidden', txt === '');
  }
}

let introT = 0;

// ---------- 音 (回12) ----------
// 全部 WebAudio で合成 (audio.js)。最初のユーザー操作で AudioContext をつくる。
const audio = createAudio();
const muteIndEl = document.getElementById('muteind');
let warned10 = false; // 残り 10 秒の警告は面のうち 1 回だけ
let lastHurry = false; // 残り 10 秒の札の色 (回40): 切り替わった時だけ DOM を触る (明滅させない)
function setMuteInd(announce) {
  clearTimeout(muteToastT);
  muteIndEl.classList.remove('toast');
  if (audio.isMuted()) {
    muteIndEl.textContent = 'おと off (M で戻る)';
    muteIndEl.classList.remove('hidden');
  } else if (announce) {
    // 回100: おとを 戻した 時だけ 一瞬 札を 出す (1.4 秒で 1 回 フェードアウト)
    muteIndEl.textContent = 'おと on';
    muteIndEl.classList.remove('hidden');
    void muteIndEl.offsetWidth; // 动画を やり直す
    muteIndEl.classList.add('toast');
    muteToastT = setTimeout(() => muteIndEl.classList.add('hidden'), 1400);
  } else {
    muteIndEl.classList.add('hidden');
  }
}
let muteToastT = 0;

// 音の 設定の 思い出し (回66):ミュート 状態を localStorage に 残す。
// storage が 無い環境 (node・ privacy 設定) では 何もしない (投げない)。
const MUTE_KEY = 'pokkari.muted';
function loadMutedPref() {
  try {
    return !!(window.localStorage && window.localStorage.getItem(MUTE_KEY) === '1');
  } catch (e) { return false; }
}
function saveMutedPref() {
  try {
    if (window.localStorage) window.localStorage.setItem(MUTE_KEY, audio.isMuted() ? '1' : '0');
  } catch (e) { /* 残せなくても ゲームは 動く */ }
}
if (loadMutedPref()) audio.setMuted(true); // 前の回の 設定を 思い出す (回66)
setMuteInd();

// 一時停止の 面の 中身 (回66): 止まった 瞬間の 状況と 音の 状態を 出す。
// pauseGame が 呼ぶ (M で 変えた 時も 音の 行だけ 更新する)。
function updatePauseSound() {
  pauseSoundEl.textContent = audio.isMuted()
    ? 'おと: off (M で 戻る)' : 'おと: on (M で 消せる)';
}
function updatePauseInfo() {
  pauseStatsEl.textContent = 'のこり ' + Math.ceil(S.timeLeft) + ' びょう'
    + ' ・ おとした物 ' + S.eaten + ' 個'
    + ' ・ コイン ' + S.coins
    + ' ・ あなの おおきさ ' + S.holeR.toFixed(1) + ' m';
  // 回100: 目標の 進み方と 競う相手 の 状況 (居ない面は 行を 隠す)
  pauseGoalEl.textContent = 'もくひょう: ' + kindLabel(S.goalKind) + ' ' + S.goalHave + '/' + S.goalNeed;
  const aliveRivals = rivals.filter((r) => r.alive).length;
  if (rivals.length) {
    pauseRivalsEl.textContent = 'きょうそうの あな ' + rivals.length + ' こ'
      + (aliveRivals < rivals.length ? ' ・ のこり ' + aliveRivals : '');
    pauseRivalsEl.classList.remove('hidden');
  } else {
    pauseRivalsEl.classList.add('hidden');
  }
  updatePauseSound();
}

function reset() {
  hideResumeCd(); // 回135: 面のたびに よびの 数字は 消す
  for (const o of objects) scene.remove(o.group);
  // 面の地形も掃除する (keep の付いた物 = 地面・光・穴の見た目だけ残す)。
  // 前は物の group だけ消していて、面 2〜5 の地形が前の面の町に積み上がっていた。
  for (const c of scene.children.slice()) {
    if (!c.userData.keep) scene.remove(c);
  }
  const st = STAGES[S.stage - 1];
  town = makeTown(S.stage);
  objects = town.objects;
  benchKinds = BENCH_BY_STAGE[S.stage] || BENCH_KINDS;
  townAnim = town.anim || []; // 動く町 (回32)
  collectWavers();
  rebuildGrid(); // 面の物と「動いている物」のリストを作り直す (回24)
  rebuildContacts(); // 面の物の接地の影を作り直す (回28)
  buildRowMarkers(); // 列の頭の目印 (回133) — 面のたびに作り直す
  shadowsDirty(); // 影のマップを 1 回だけ描き直す
  // 買い物の効き目を面の是有効にする (始めの大きさ・面の時間)
  S.timeLeft = stageTimeFor(st.time, S.up);
  S.stageTime = S.timeLeft;
  S.goalKind = st.goal.kind;
  S.goalNeed = st.goal.need;
  S.goalHave = 0;
  S.holeR = startHoleR(S.up);
  S.holeX = 0; S.holeZ = 16;
  S.eaten = 0;
  S.stageBig[S.stage - 1] = null; // 面の一番大きかった物も面のたびに (回104・負けのやり直しで古い値が残らない)
  S.loseReason = null;
  S.eatLog = [];
  // 競う相手 (回27): 面 3 から 2〜3 個現れる (面 1〜2 は空)
  rivals = makeRivals(S.stage);
  rivalVis = rivals.map((rv, i) => makeRivalVisual(i, RIVAL_COLORS[i % RIVAL_COLORS.length]));
  rivalTargets = objects.filter((o) => o.kind !== S.goalKind); // 目標の物は食べさせない
  layoutRivals();
  camScale = 1;
  benchPull = 1;
  vx = 0; vz = 0;
  aimVx = 0; aimVz = 0; // 回113: 先読みの なめしも 面のたびに 0 に
  drag.active = false;
  dragSm.x = 0; dragSm.z = 0; // 回79: スティックの なめしも 面のたびに 0 に
  pulseT = 1; ringT = 1; ring2T = 1; ring3T = 1; growT = 1; pulseAmp = 0.16;
  pulseRing3.visible = false; // 回114: 第三輪も面のたびに おさまって 描かない
  if (rimPivot) { rimPivot.rotation.y = 0; rimPivot.scale.set(1, 1, 1); }
  ringDirX = 0; ringDirZ = 0; // 回149: 輪の 向きも 面のたびに おさまる
  if (rimMesh) rimMesh.material.emissiveIntensity = 1; // 回149: 縁の 暖かい 光も おさまる
  combo = 0; comboT = 0;
  chain = { rowId: -1, n: 0 }; // 列の連鎖 (回99): 面のたびにリセット
  gold = null; goldT = GOLD_FIRST; // 金の箱 (回30): 面のたびに片づける (group は上の掃除で消える)
  lastMult = 1;
  lastMultText = '';
  multEl.classList.add('hidden');
  multEl.textContent = '×1';
  if (multBarEl) { multBarEl.classList.remove('on'); multBarFillEl.style.transform = 'scaleX(0)'; }
  warned10 = false;
  // 残り時間のバーも面のたびに最初にもどす (回40)
  lastHurry = false;
  lastStarTier = -1; // 回109: 星の段の札も面のたびに (startStage で ★★★ に)
  lastStarNextText = null; // 回144: 星の段が 下がるまでの札も面のたびに
  starNextEl.textContent = '';
  timeEl.classList.remove('hurry');
  timebarFillEl.classList.remove('hurry');
  timebarFillEl.style.width = '100%';
  // 大きい物のエフェクトも面のたびに片づける (回25)
  shakeT = 1; shakeAmp = 0; zoomT = 1; zoomAmp = 0.065; shake2T = 1; // 回128: 余震も
  for (const d of dustPool) { d.t = 1; d.sp.visible = false; }
  for (const p of debrisPool) { p.t = 1; p.m.visible = false; }
  for (const s of shockPool) { s.t = 1; s.m.visible = false; }
  audio.resetVoices();
  audio.stopMusic(); // 面の切り替えで前の面の曲を止める (play で始まる)
  growMsgEl.classList.remove('show');
  clearTimeout(shopTipTimer); // 前の面の効き目ヒントは面が変わったら消す (回54)
  shopTipEl.classList.remove('show');
  shopTipEl.textContent = '';
  camTarget.set(S.holeX, 0, S.holeZ);
  applyLook(S.stage);
  setGround(S.stage);
}

function beginIntro() {
  clearFlow(); // くりあの画面の星・コインの時間軸は面が変わったら止める
  reset();
  S.phase = 'intro';
  introT = 2.0;
  hideShop();
  pauseEl.classList.add('hidden'); // 一時停止の面は面が変わったら消える (回31)
  const st = STAGES[S.stage - 1];
  // 面の始まり (回23/58/92): 札・丸 → 名前 → 目標 → 時間 → 注意
  introBadgeEl.textContent = 'めん ' + S.stage;
  introStageEl.textContent = st.name;
  introGoalEl.textContent = st.goalText;
  introTimeEl.textContent = 'じかんかぎり ' + Math.ceil(S.timeLeft) + ' びょう';
  const hasRivals = rivalCountForStage(S.stage) > 0;
  introWarnEl.classList.toggle('hidden', !hasRivals);
  // 面 5 だけ「ビルと塔まで おとせる育ち方」の 一行 (回87)
  introHintEl.textContent = 'ビルと とうまで おとせる！';
  introHintEl.classList.toggle('hidden', S.stage !== 5);
  introBadgeEl.classList.remove('pop');
  introDotsEl.classList.remove('pop');
  introStageEl.classList.remove('pop');
  introGoalEl.classList.remove('pop');
  introGoalIconEl.classList.remove('pop'); // 回126: 目標の絵も はねる
  introGoalCountEl.classList.remove('pop');
  introTimeEl.classList.remove('pop');
  introWarnEl.classList.remove('pop');
  introHintEl.classList.remove('pop');
  void introEl.offsetWidth; // pop を やり直す
  introGoalEl.classList.add('pop');
  introGoalIconEl.classList.add('pop'); // 回126: 文と 同じ 0.7 秒で 出る
  introBadgeEl.classList.add('pop');
  introDotsEl.classList.add('pop');
  introStageEl.classList.add('pop');
  introGoalCountEl.classList.add('pop');
  introTimeEl.classList.add('pop');
  if (hasRivals) introWarnEl.classList.add('pop');
  if (S.stage === 5) introHintEl.classList.add('pop');
  drawHudIcon(introGoalIconEl, GOAL_ICON[st.goal.kind] || 'car'); // 目標の絵 (回58)
  // 面の進み方の丸 (回92): 5 つ。いまの面は金色・過ぎた面は若草 (札と 同時に 出る)
  introDotsEl.textContent = '';
  for (let i = 1; i <= STAGES.length; i++) {
    const d = document.createElement('span');
    d.className = 'dot' + (i === S.stage ? ' now' : i < S.stage ? ' past' : '');
    introDotsEl.appendChild(d);
  }
  // 目標の数の札 (回92): 「×9」を 大きく (目標の文と 同じ 0.7 秒で 出る)
  introGoalCountEl.textContent = '×' + st.goal.need;
  titleEl.classList.add('hidden');
  overEl.classList.add('hidden');
  clearEl.classList.add('hidden');
  introEl.classList.remove('hidden');
  hudEl.classList.remove('hidden');
  timeEl.textContent = Math.ceil(S.timeLeft);
  updateStarRow(); // 回109: 星の段の札も 面の始まりに ★★★ へ
  updateStarNext(); // 回144: 面の始まりは 「★2 まで ○○.○ 秒」から
  eatenEl.textContent = 'おとした物 ' + S.eaten;
  goalEl.textContent = goalText();
  goalLeftEl.textContent = goalLeftText();
  lastGoalLeft = goalLeftText();
  updateGoalBar(); // 回124: 面の始まりは 0% から (札と バーを 一緒に)
  drawHudIcon(goalIconEl, GOAL_ICON[st.goal.kind] || 'car'); // 目標の絵 (面ごとに差し替わる)
  drawHudIcon(coinIconEl, 'coin'); // コインの絵 (回56・面のたびに描き直す)
  coinsEl.textContent = String(S.coins);
  shownCoins = S.coins; // 回90: かさ上げの 出発点
  lastBand = -2;
  lastBandNum = '';
  lastBandNext = '';
  lastBandThresh = null; // 回143: 境目の数値も 面のたびに つくり直す
  updateBandHUD();
  updateShopChips(); // 買った効き目の札 (回88・面のあいだ中 見えたまま)
  updateWobbleHint(); // 面の始まりは隠れたまま (回74)
}

function startPlay() {
  S.phase = 'play';
  hideResumeCd(); // 回135: よびは 面の 始まりでは 出ない (防御的に 消す)
  introEl.classList.add('hidden');
  drag.active = false; // intro 中のクリックで始まったドラッグは遊びに持ち越さない
  dragSm.x = 0; dragSm.z = 0; // 回79: スティックの なめしも 遊びの 始まりに 0 に
  audio.startMusic(S.stage); // 面の曲 (回29)。intro では鳴らさない
  showShopTip(); // 買い物の効き目が有効なら 1 行だけ (回54)
}

function stageClear() {
  audio.stopMusic(); // 面の曲はくりあで止める (回29)
  const stars = starsFor(S.timeLeft, S.stageTime);
  const coinsBefore = S.coins;
  S.stars += stars;
  S.stageStars[S.stage - 1] = stars; // 面の星の内訳 (回70・victory で出す)
  S.stageEaten[S.stage - 1] = S.eaten; // 面のおとした物の数 (回104・内訳の行にも出す)
  S.coins += stars * 5;
  hudEl.classList.add('hidden');
  clearFlow(); // 前の画面の時間軸を止めてからつくる
  // 星 1〜3 が順にはねて出る (回23): いただいた星は金色の ★、
  // 星枠は灰色の ☆。0.25 秒おきに 1 つずつ (音は育つ音と同じ、星の順で上がる)。
  clearStarsEl.textContent = '';
  for (let i = 0; i < 3; i++) {
    const earned = i < stars;
    const sp = document.createElement('span');
    sp.className = 'star ' + (earned ? 'earned' : 'empty');
    sp.textContent = earned ? '★' : '☆';
    sp.style.animationDelay = (0.25 + i * 0.4).toFixed(2) + 's';
    clearStarsEl.appendChild(sp);
    if (earned) afterFlow(0.25 + i * 0.4, () => audio.play('grow', { step: i + 1 }));
  }
  const infoText = (coins) => 'この面の星 ' + stars + ' (+' + (stars * 5) + '◎) ・ 合計の星 ' + S.stars + ' ・ コイン ' + coins;
  // のこり時間の一行 (回58): 星 (0.25〜1.05 秒) のうしろに 1.25 秒で 出る。
  // 星の しきい値は 残り時間の割合なので、その 数を 見せる。
  // 回109: 文は rules.js の clearTimeText — いただいた星の段の 境目 (秒)
  // を 後ろに 添える (「なぜ その星なのか」を 文で 読める)
  clearTimeEl.textContent = clearTimeText(S.timeLeft, S.stageTime, stars);
  clearTimeEl.classList.remove('pop');
  void clearTimeEl.offsetWidth; // アニメーションをやり直す
  clearTimeEl.classList.add('pop');
  // コインの絵と 大きい数字 (回58): かさ上げは 星のうしろ (1.6 秒) から
  drawHudIcon(clearCoinsIconEl, 'coin');
  clearCoinsNumEl.textContent = String(coinsBefore);
  if (S.stage >= STAGES.length) {
    // 全部の面が終わった画面 (回35): 合計の星・落とした物の数・
    // 一番大きかった物・もう一度。記録は localStorage に残す。
    S.phase = 'victory';
    clearEl.classList.add('victory'); // 暖色の面 (回70)
    clearTitleEl.textContent = '全部の面 くりあ！';
    clearGainEl.classList.add('hidden'); // 増えた札は face ごとに だけ (回92)
    // 回58: 全部の面が終わった画面も コインを 数え上げる (文は従来どおり)
    const victoryText = (coins) => '合計の星 ' + S.stars + ' ・ コイン ' + coins;
    clearInfoEl.textContent = victoryText(coinsBefore);
    // 面の星の内訳 (回70・回104 で 3 周目): 面ごとの名前と いただいた星と
    // おとした物の数と 一番大きかった物。コイン (1.6 秒) の うしろから
    // 1 面ずつ はねて出る (星 0.25〜1.05 → 時間 1.25 → コイン 1.6 → 内訳 1.9)
    if (clearStageListEl) {
      clearStageListEl.textContent = '';
      for (let i = 0; i < STAGES.length; i++) {
        const got = S.stageStars[i] || 0;
        const row = document.createElement('div');
        row.className = 'srow';
        row.style.animationDelay = (1.9 + i * 0.18).toFixed(2) + 's';
        const nm = document.createElement('span');
        nm.className = 'sname';
        nm.textContent = 'めん ' + (i + 1) + ' ' + STAGES[i].name;
        const stt = document.createElement('span');
        stt.className = 'sstars';
        stt.textContent = '★'.repeat(got) + '☆'.repeat(3 - got);
        // 回104: おとした物の数と 面の一番大きかった物 (落とした物の数と
        // 一番大きかった物を 面ごとに 読めるように)
        const seat = document.createElement('span');
        seat.className = 'seated';
        const sbig = S.stageBig[i];
        seat.textContent = (S.stageEaten[i] || 0) + 'こ'
          + (sbig ? ' ・ ' + biggestText(sbig) : '');
        row.appendChild(nm);
        row.appendChild(stt);
        row.appendChild(seat);
        clearStageListEl.appendChild(row);
      }
      // 合計の行 (回70): 5 面の星が 合計に なる所を 1 行で 示す。
      // 回104: おとした物の数も 合計に (面をまたいだ 累計)
      const total = document.createElement('div');
      total.className = 'srow stotal';
      total.style.animationDelay = (1.9 + STAGES.length * 0.18).toFixed(2) + 's';
      const tn = document.createElement('span');
      tn.className = 'sname';
      tn.textContent = '合計の星';
      const ts = document.createElement('span');
      ts.className = 'sstars';
      ts.textContent = String(S.stars) + ' / ' + (STAGES.length * 3);
      const tst = document.createElement('span');
      tst.className = 'seated';
      tst.textContent = 'おとした物 ' + S.totalEaten + ' こ';
      total.appendChild(tn);
      total.appendChild(ts);
      total.appendChild(tst);
      clearStageListEl.appendChild(total);
      clearStageListEl.classList.remove('hidden');
    }
    // 一番大きかった物の行 (回104): 絵と 文。絵が無い kind は 文だけ
    // (drawIcon が false を返しても ゲームは止まらない — 回20 の教訓)
    if (clearBigRowEl) {
      const bk = S.biggest ? S.biggest.kind : null;
      const hasIcon = !!bk && ICON_KINDS.indexOf(bk) >= 0;
      clearBigRowEl.classList.toggle('hidden', !hasIcon);
      if (hasIcon) drawHudIcon(clearBigIconEl, bk);
    }
    if (clearBigTextEl) {
      clearBigTextEl.textContent = '一番おおきかった物: ' + biggestText(S.biggest);
    }
    if (clearSubEl) {
      clearSubEl.textContent = 'おとした物 ' + S.totalEaten + ' 個';
      clearSubEl.classList.remove('hidden');
    }
    // 記録を残す (storage が無くてもゲームは続く — records.js が守る)
    let rec = emptyRecords();
    let prev = emptyRecords();
    try {
      prev = loadRecords(window.localStorage);
      rec = mergeRecord(prev, {
        stars: S.stars, eaten: S.totalEaten, coins: S.coins, biggest: S.biggest,
      });
      saveRecords(window.localStorage, rec);
    } catch (e) { rec = emptyRecords(); }
    // 回139 (4 周目): ベスト記録を 比べる表に — 1 項目 1 行「この回 → ベスト」。
    // 過去の記録を 上回った項目に ✦ を付ける (新記録の札と 同じ条件 —
    // prev.plays > 0 の時だけ)。項目ごとに 進みが 読める
    if (clearBestEl) {
      clearBestEl.textContent = '';
      const head = document.createElement('div');
      head.className = 'bhead';
      head.textContent = 'ベスト記録 (' + rec.plays + ' めい くりあ)';
      clearBestEl.appendChild(head);
      const newStars = prev.plays > 0 && rec.bestStars > prev.bestStars;
      const newEaten = prev.plays > 0 && rec.bestEaten > prev.bestEaten;
      const newCoins = prev.plays > 0 && rec.bestCoins > prev.bestCoins;
      const newBig = !!prev.plays && !!rec.biggest && (!prev.biggest || rec.biggest.size > prev.biggest.size);
      const rows = [
        ['星', String(S.stars), String(rec.bestStars), newStars],
        ['おとした物', S.totalEaten + ' 個', rec.bestEaten + ' 個', newEaten],
        ['コイン', String(S.coins), String(rec.bestCoins), newCoins],
        ['一番おおきかった物', biggestText(S.biggest), biggestText(rec.biggest), newBig],
      ];
      for (const [label, mine, bestv, isNew] of rows) {
        const l = document.createElement('span');
        l.className = 'bl';
        l.textContent = label;
        const m = document.createElement('span');
        m.className = 'bm';
        m.textContent = mine;
        const b = document.createElement('span');
        b.className = 'bb';
        b.textContent = bestv;
        const mk = document.createElement('span');
        mk.className = 'bmark';
        mk.textContent = isNew ? '✦' : '';
        clearBestEl.appendChild(l);
        clearBestEl.appendChild(m);
        clearBestEl.appendChild(b);
        clearBestEl.appendChild(mk); // 無い行も 列を あわせる (空の span)
      }
      clearBestEl.classList.remove('hidden');
    }
    // 新記録の札 (回70・回104 で 内訳つき): 過去の記録が あって この回が
    // 上回った時だけ。どの記録を 上回ったのかを 札に 書く
    if (clearNewBestEl) {
      const beaten = [];
      if (rec.bestStars > prev.bestStars) beaten.push('星');
      if (rec.bestEaten > prev.bestEaten) beaten.push('おとした物');
      if (rec.bestCoins > prev.bestCoins) beaten.push('コイン');
      if (rec.biggest && (!prev.biggest || rec.biggest.size > prev.biggest.size)) beaten.push('一番おおきかった物');
      const beat = prev.plays > 0 && beaten.length > 0;
      clearNewBestEl.textContent = 'しんきろく！ ' + beaten.join(' ・ ');
      clearNewBestEl.classList.toggle('hidden', !beat);
    }
    clearNextEl.textContent = 'Enter か クリックで もう一度 ・ T で タイトルにもどる';
    clearCoinsText = victoryText; // 回126: 買い物でも 書けるように
    afterFlow(1.6, () => countUpCoins(coinsBefore, S.coins, victoryText)); // コインは星のあとにかさ上げ
  } else {
    S.phase = 'stageClear';
    clearEl.classList.remove('victory'); // 暖色の面は victory だけ (回70)
    // 面の名前を 題に 入れる (回92): 「めん 1 町と広場 くりあ！」
    clearTitleEl.textContent = 'めん ' + S.stage + ' ' + STAGES[S.stage - 1].name + ' くりあ！';
    clearInfoEl.textContent = infoText(coinsBefore); // コインは星のあとにかさ上げされる
    // 増えたコインの札 (回92): かさ上げの着地 (1.6 + 0.7 = 2.3 秒) で
    // 「+15◎」が はねて出る (着地の弾みと 同じ瞬間 — 明滅ではない)
    clearGainEl.textContent = '+' + (stars * 5) + '◎';
    clearGainEl.classList.add('hidden');
    clearGainEl.classList.remove('pop');
    afterFlow(2.3, () => {
      clearGainEl.classList.remove('hidden');
      void clearGainEl.offsetWidth; // アニメーションをやり直す
      clearGainEl.classList.add('pop');
    });
    // 2 行目とベスト記録は全部の面が終わった画面だけ (回35)。要素が無い環境でも
    // くりあ画面が壊れないように null を見ない (回45 の壊れ方の再発防止)
    if (clearSubEl) clearSubEl.classList.add('hidden');
    if (clearBestEl) clearBestEl.classList.add('hidden');
    if (clearStageListEl) clearStageListEl.classList.add('hidden'); // 面の星の内訳も (回70)
    if (clearBigRowEl) clearBigRowEl.classList.add('hidden'); // 一番大きかった物の行も (回104)
    if (clearNewBestEl) clearNewBestEl.classList.add('hidden'); // 新記録の札も (回70)
    clearNextEl.textContent = 'Enter か クリックで 次のめんへ ・ 1/2/3 か クリックで かいもの';
    clearCoinsText = infoText; // 回126: 買い物でも 書けるように
    // 星が出おわってから (約 1.6 秒) コインが増える (回23)
    afterFlow(1.6, () => countUpCoins(coinsBefore, S.coins, infoText));
    showShop(); // 面の間の買い物 (回18・クリックでも買える)
  }
  clearEl.classList.remove('hidden');
  audio.play('goal'); // 目標達成
}

function toTitle() {
  clearFlow(); // くりあの画面の時間軸を止める
  hideResumeCd(); // 回135: よびの 数字は タイトルでは 出ない
  clearTimeout(shopTipTimer); // 効き目ヒントも止める (回54)
  shopTipEl.classList.remove('show');
  shopTipEl.textContent = '';
  audio.stopMusic(); // タイトルでは曲を鳴らさない (実演は静か)
  pauseEl.classList.add('hidden'); // 一時停止の面も消す (回31)
  S.stage = 1;
  S.stars = 0;
  S.coins = 0;
  S.up.size = 0; S.up.speed = 0; S.up.time = 0; // 買い物も最初にもどす
  S.totalEaten = 0; S.biggest = null; // 面をまたぐ累計も最初にもどす (回35)
  S.stageStars = []; // 面の星の内訳も (回70)
  S.stageEaten = []; S.stageBig = []; // 面の内訳も (回104)
  hideShop();
  clearEl.classList.add('hidden');
  overEl.classList.add('hidden');
  introEl.classList.add('hidden');
  hudEl.classList.add('hidden');
  titleEl.classList.remove('hidden');
  S.phase = 'title';
  rebuildDemoTown(); // タイトルの実演: 面 1 の町でもう一度最初から
}

function gameOver(reason) {
  clearFlow(); // 前の面の時間軸 (如果有れば) を止める
  audio.stopMusic(); // 負けでは曲を止める (回29)
  S.phase = 'gameOver';
  S.loseReason = reason;
  // 負けの題と進み方は rules.js の純関数 (回75): 飲まれた負けにも
  // 時間切れの文と出ない。目標の進み方で買い物の判断ができる。
  overtitleEl.textContent = loseText(reason);
  overinfoEl.textContent = loseInfoText(S.goalHave, S.goalNeed, S.eaten);
  hudEl.classList.add('hidden');
  overEl.classList.remove('hidden');
  showShop(); // 負けの画面でも買い物できる (回18)
  audio.play('lose'); // 負け
}

// ---------- 入力 ----------
const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  audio.ensure(); // 最初の操作で AudioContext を起こす
  if (e.code === 'KeyM') {
    audio.toggleMute(); // M で音の消し/戻し (回66: なめらかな ramp)
    saveMutedPref(); // 設定を 思い出す (回66)
    setMuteInd(true); // 戻した 時だけ 一瞬 札を 出す (回100)
    updatePauseSound(); // 一時停止の 面を 見ている 時だけ 見える 行も 更新
  }
  // Esc: 一時停止とつづける (回31)。T は一時停止中だけ タイトルにもどる。
  if (e.code === 'Escape') {
    if (S.phase === 'play') pauseGame();
    else if (S.phase === 'paused') resumeGame();
    return; // Escape は動きのキーではない (keys に入れない)
  }
  if (e.code === 'KeyT' && S.phase === 'paused') { pauseToTitle(); return; }
  if (e.code === 'KeyT' && S.phase === 'victory') { toTitle(); return; } // 全部の面が終わった画面でもタイトルへ (回35)
  // 回135: 一時停止の ボタンや 音の 行に 焦点が ある時、Enter / Space は
  // ボタンの click に 任せる (窓の advance() が先に つづけてしまうと
  // 「タイトルへ」が 効かなくなる)。他の 所では 従来どおり。
  if ((e.code === 'Enter' || e.code === 'Space') && e.target && e.target.closest &&
      e.target.closest('#pauseBtns, #pauseSound')) return;
  keys.add(e.code);
  // 回141: Space も Enter と 同じ advance() (点検の始める操作は Space を 最後 の より に 使う)。
  // 上の 焦点ガード (一時停止の ボタンに 焦点が ある時) は Enter/Space 両方に かかる。
  if (e.code === 'Enter' || e.code === 'Space') advance();
  // 面の間と負けの画面で 1/2/3 = 始めの大きさ・速さ・時間 (回18)
  else if (e.code === 'Digit1' || e.code === 'Numpad1') buy('size');
  else if (e.code === 'Digit2' || e.code === 'Numpad2') buy('speed');
  else if (e.code === 'Digit3' || e.code === 'Numpad3') buy('time');
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('pointerdown', () => { audio.ensure(); advance(); });
// 窓の外へ行った時 (タブ転送・别アプリ): 押したままのキーとドラッグを離す
// (回44: 戻った時に「勝手に動き続ける」をなくす)
window.addEventListener('blur', () => { keys.clear(); drag.active = false; vx = 0; vz = 0; aimVx = 0; aimVz = 0; dragSm.x = 0; dragSm.z = 0; });
// 回100: タブや 窓が 隠れたら 遊んでいれば 自動的に 止まる (時間も相手も)。
// 戻った時は 止まったまま — Esc / Enter / クリックで つづける (自動では 再開しない)。
document.addEventListener('visibilitychange', () => {
  if (document.hidden && S.phase === 'play') pauseGame();
});

// マウスと指のドラッグ: 押した場所から動かした向きへ動く (仮想スティック)。
// 画面の右 = +x・画面の手前 (+z) = 下へのドラッグ (カメラは +z 側から -z 側を見る)。
const DRAG_PX = 70; // このピクセル動かしたら満速
const DRAG_DEAD = 6; // しきい値 (px): 押したすぐの微小な動きで震えない
const DRAG_SMOOTH_K = 16; // 回79: スティックのローパス (pointer の 揺れを ならす・離したときも ゆるやかに 0 へ)
const DRAG_CURVE = 1.35; // 回113: 応答曲線 — 真ん中よりの 細かい動きは ゆっくり
                         // (半分の 動いた量で 約 0.34)・端 (DRAG_PX) は 従来どおり 満速
const drag = { active: false, id: -1, sx: 0, sy: 0, x: 0, y: 0 };
const dragSm = { x: 0, z: 0 }; // 回79: なめした スティックの 値 (reset / startPlay / blur で 0 に)
const dragRaw = { x: 0, z: 0 }; // 回79: なめす 前の スティック (毎フレーム 組み立てる)
canvas.addEventListener('pointerdown', (e) => {
  if (drag.active) return; // 2 本目の指は無視 (1 本の指のスティックを維持)
  drag.active = true; drag.id = e.pointerId;
  drag.sx = drag.x = e.clientX; drag.sy = drag.y = e.clientY;
});
window.addEventListener('pointermove', (e) => {
  if (drag.active && e.pointerId === drag.id) { drag.x = e.clientX; drag.y = e.clientY; }
});
function endDrag(e) { if (drag.id === e.pointerId) drag.active = false; }
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// 動きの机械: 加速と止まりは rules.js の stepMove (回44・フレームレートに依存しない指数)。
// ACCEL_K 18 で 0 → 満速の 95% まで 約 0.17 秒 (回9 と同じ手ごたえ)・
// DECEL_K 9 ですべるような止まり・町の端では壁に沿って滑る。
let vx = 0, vz = 0;
// 回113: カメラの先読み用 なめした速度 (τ ≈ 0.22 秒)。U ターンで 向きが
// 変わっても 先読みが 跳ねず、カメラが なめらかに 振り向く。vx/vz が
// 0 になる所 (reset/blur/pause/resume) では 一緒に 0 に 戻す。
let aimVx = 0, aimVz = 0;

// 始める・次の面へ・やり直し (Enter とクリックで同じ)。
// 動きの表は rules.js の advanceAction (回40・純粋関数なので node で試せる)。
function advance() {
  const act = advanceAction(S.phase);
  if (act === 'intro' || act === 'retry') beginIntro(); // 負けても同じ面のやり直し
  else if (act === 'play') startPlay();
  else if (act === 'resume') resumeGame(); // 一時停止中クリック/Enter = つづける (回31)
  else if (act === 'next') { const nx = nextStageAfterClear(S.stage); if (nx) { S.stage = nx; beginIntro(); } } // 次の面 (面 5 は null = victory・回75)
  else if (act === 'newGame') newGame(); // もう一度 (回35): 面 1 から最初から
}

// もう一度 (回35): 全部の面が終わった画面から面 1 に戻る。
// 星・コイン・買い物・累計はすべて 0 になる (新しいゲーム)。
function newGame() {
  S.stage = 1;
  S.stars = 0;
  S.coins = 0;
  S.up.size = 0; S.up.speed = 0; S.up.time = 0;
  S.totalEaten = 0;
  S.biggest = null;
  S.stageStars = []; // 面の星の内訳も (回70)
  S.stageEaten = []; S.stageBig = []; // 面の内訳も (回104)
  beginIntro();
}

// 一番大きかった物の文 (回35)。無い時は「まだ ない」。
function biggestText(b) {
  return b ? kindLabel(b.kind) + ' (' + b.size + 'm)' : 'まだ ない';
}

// ---------- 一時停止 (回31・回66 で 2 周目・回135 で 4 周目・画面 I29) ----------
// Esc で止まる: 時間も相手も止まる (frame の play 更新は paused では走らない)。
// つづける: Esc / Enter / クリック / カードの ボタン。タイトルへ: T / カードの ボタン。
// 回66: 曲は 位置を 持ち越して フェードで 止め、つづけたら 同じ 所から
// フェードインで 戻る (B 句の 途中でも)。面の 状況と 音の 状態を 面に出す。
// 押したままのキーは 持ち越さない (つづけた 瞬間に 勝手に 動かない)。
// 回135: つづけた 時も 突然 動かしださない — よび (3・2・1) の あいだ
// 「止まったまま」(frame は 早期 return で 描画だけ)。時間も相手も
// よびの 間に 進まない。数字は 切り替わりだけ pop と 音 (明滅させない)。
const RESUME_STEP = 0.7; // 1 番の 数字の 秒数
const RESUME_NUMS = 3;   // 3 → 2 → 1 の 3 回
let resumeCd = 0;        // よびの 残り秒 (0 = よびの 最中ではない)
let resumeCdShown = -1;  // いま 出している 数字 (-1 = まだ)
function showResumeNum(n) {
  resumeCdEl.textContent = String(n);
  resumeCdEl.classList.remove('hidden');
  resumeCdEl.classList.remove('pop');
  void resumeCdEl.offsetWidth; // pop を やり直す (切り替わりだけ・1 回)
  resumeCdEl.classList.add('pop');
  audio.play('count', { step: RESUME_NUMS - n }); // 数字が 進むほど 高い 音 (0→1→2)
}
function hideResumeCd() {
  resumeCd = 0;
  resumeCdShown = -1;
  resumeCdEl.classList.add('hidden');
  resumeCdEl.classList.remove('pop');
}
function pauseGame() {
  if (S.phase !== 'play') return;
  S.phase = 'paused';
  hideResumeCd(); // よびの 途中でも 止まる (数字は 消えて また つづけたら 3 から)
  audio.pauseMusic(); // 曲は 位置を 残して 止める (回66)
  drag.active = false; vx = 0; vz = 0; aimVx = 0; aimVz = 0; // 動きとドラッグはつづめに持ち越さない
  dragSm.x = 0; dragSm.z = 0; // 回79: スティックの なめしも 離す
  keys.clear(); // 押したままのキーも 持ち越さない (回66)
  updatePauseInfo(); // この面の 状況と 音の 状態を 出す (回66)
  pauseEl.classList.remove('hidden');
  pauseEl.classList.remove('show'); // 回100: カードの pop を やり直す (1 回だけ)
  void pauseEl.offsetWidth;
  pauseEl.classList.add('show');
}
function resumeGame() {
  if (S.phase !== 'paused') return;
  S.phase = 'play'; // よびの 間も phase は 'play' のまま (getState の 決まりは 変えない)
  pauseEl.classList.add('hidden');
  drag.active = false; vx = 0; vz = 0; aimVx = 0; aimVz = 0;
  dragSm.x = 0; dragSm.z = 0; // 回79: スティックの なめしも 0 に
  keys.clear(); // 一時停止中に 押したキーも 持ち越さない (回66)
  resumeCd = RESUME_STEP * RESUME_NUMS; // 回135: よび (3・2・1) から 再開
  resumeCdShown = -1;
  if (!audio.resumeMusic()) audio.startMusic(S.stage); // 持ち越しが 無ければ 最初から
}
function pauseToTitle() {
  if (S.phase !== 'paused') return;
  pauseEl.classList.add('hidden');
  toTitle(); // タイトルにもどる (星とコインは 0 になる決まりは従来どおり)
}

// 回135: 一時停止の カードの ボタン (マウスと指でも 選べる)。
// pointerdown は 窓の advance() に 渡さない (stopPropagation) —
// 渡したら 「タイトルへ」を 選んだ 瞬間に つづけてしまう。
// click で 動くので キーボード (Tab + Enter) でも 選べる。
for (const btn of [pauseBtnResume, pauseBtnTitle]) {
  btn.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });
}
pauseBtnResume.addEventListener('click', () => { resumeGame(); });
pauseBtnTitle.addEventListener('click', () => { pauseToTitle(); });
// 音の 行も クリックで 消せる/戻せる (M と 同じ 道: toggleMute +
// saveMutedPref + setMuteInd + updatePauseSound)。pointer-events は
// CSS で この 行だけ auto (#pause は pointer-events:none のまま)。
pauseSoundEl.addEventListener('pointerdown', (ev) => { ev.stopPropagation(); });
pauseSoundEl.addEventListener('click', () => {
  audio.toggleMute();
  saveMutedPref();
  setMuteInd(true);
  updatePauseSound();
});

// ---------- 物の更新 ----------
const UP = new THREE.Vector3(0, 1, 0);
const qSpin = new THREE.Quaternion();
const qTilt = new THREE.Quaternion();
const wobbleAxis = new THREE.Vector3(1, 0, 0);

// 落下中は「穴の壁より手前に物ははみ出さない」ように clip する。
// 地面より下 (y<0) で穴の壁の外側にある画素を捨てる (壁は上 1・下 0.72 にしぼむ)。
// material の差し込みは clipMaterial() に分けてあり、面5 (city.js) の落下用
// InstancedMesh も同じ clip を共有する。
function clipMaterial(mat) {
  if (mat.userData.__fallClip) return mat;
  mat.userData.__fallClip = true;
  mat.onBeforeCompile = (s) => {
      s.uniforms.uHolePos = holeU.pos;
      s.uniforms.uHoleR = holeU.r;
      s.vertexShader = 'varying vec3 vWPos;\n' + s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n  vWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;'
      );
      s.fragmentShader = 'varying vec3 vWPos;\nuniform vec2 uHolePos;\nuniform float uHoleR;\n' +
        s.fragmentShader.replace(
          '#include <clipping_planes_fragment>',
          '#include <clipping_planes_fragment>\n' +
          '  vec2 dH = vWPos.xz - uHolePos;\n' +
          '  if (vWPos.y < 0.0 && length(dH) > uHoleR * (1.0 - 0.28 * (-vWPos.y) / ' + HOLE_DEPTH.toFixed(1) + ')) discard;'
        );
    };
  mat.needsUpdate = true;
  return mat;
}

function fallClip(o) {
  o.group.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = false; // 穴の中の落下物の影が横の地面に出るのを止める
    clipMaterial(m.material);
  });
}

// ---------- InstancedMesh の物 (面5) の行列 synchronization ----------
// o.group は scene に入れないダミー。状態に応じて solid/fall 側の instance へ
// 行列を書き写す (落下中・消えた物は fall 側へ移し、もう一方は 0 スケールに)
const ZERO_MAT = new THREE.Matrix4().makeScale(0, 0, 0);
function instSync(o) {
  const inst = o.inst;
  if (!inst) return;
  o.group.updateMatrix();
  const toFall = o.state === 'falling' || o.state === 'gone';
  const m = toFall ? inst.fall : inst.solid;
  const other = toFall ? inst.solid : inst.fall;
  m.setMatrixAt(inst.id, o.state === 'gone' ? ZERO_MAT : o.group.matrix);
  m.instanceMatrix.needsUpdate = true;
  other.setMatrixAt(inst.id, ZERO_MAT);
  other.instanceMatrix.needsUpdate = true;
}

function startFall(o) {
  const dx = driver.holeX - o.x, dz = driver.holeZ - o.z;
  const d = Math.hypot(dx, dz) || 1;
  o.dx = dx / d; o.dz = dz / d;
  o.axis.set(o.dz, 0, -o.dx); // 穴の方向 (支えを失った側) へ傾く軸
  o.dirA = Math.atan2(o.dz, o.dx); // 回110: 傾きの向き (毎フレーム 穴の縁へ 追う)
  o.spiralAcc = 0; // 回りながら落ちる螺旋の角度 (回41・毎フレーム累積)
  o.spiralA0 = Math.atan2(-o.dz, -o.dx); // 螺旋の始め角 = 物が落ちた側 (回41)
  o.state = 'falling';
  o.t = 0;
  fallingList.push(o); // 回24: 落下中の物だけを毎フレーム追いかける
  wobbling.delete(o);
  instSync(o); // 面5: solid 側から fall 側へ移す
  o.fallDur = Math.min(0.5 + o.size * 0.12, 1.15); // 大きいほどゆっくり・RULES の 1.2 秒以内
  o.big = o.size >= BIG_FALL_SIZE; // いえと みせ の帯以上 = 土けむり・破片・揺れ・寄り (回25)
  o.pivotR = o.size * 0.75; // 回76: 縁の支点 — 傾きは 穴の側の 下の縁を 軸にする
  o.sweep = Math.min(0.5 + o.size * 0.15, 1.0); // 回76: 縁をこする弧の 寄り角 (rad)
  if (o.big) {
    // 土と破片は穴の縁の外へ (落ちる所 = 穴の真ん中は隠さない)。影の育つ前の holeR を使う。
    spawnDust(driver.holeX, driver.holeZ, o.size, driver.holeR);
    spawnDebris(driver.holeX, driver.holeZ, o.size, driver.holeR);
    spawnShock(driver.holeX, driver.holeZ, o.size, driver.holeR); // 地面の揺れを 地面にも 見せる (回60)
    shakeT = 0;
    shakeAmp = Math.min(0.07 + o.size * 0.03, 0.2); // 塔 4.5 で 0.2m まで (控えめ)
    shake2T = -0.34; // 回128: 余震 — 0.34 秒 遅れて 第二の揺れ (重い物の 沈み)
    zoomT = 0; // カメラが少し寄って戻る
    // 回94: 寄りの量は 大きさ連動 — 家 2.8 で 7.2%・塔 4.5 で 8.5% まで
    zoomAmp = Math.min(0.05 + o.size * 0.008, 0.085);
    // 回128: 傾く前の 沈み — 縁で ためらう うちに 地面が 崩れて 少し 沈む
    // (傾きの 重さになる。0 → 峰 → 0 で t1 の 境界は 連続)
    o.sinkAmp = Math.min(0.04 + o.size * 0.015, 0.1);
  }
  fallClip(o);
  shadowsDirty(); // 落下物は影を落とさない → 影のマップを 1 回だけ描き直す
  const isPlay = driver === S;
  if (isPlay) {
    // 落ちる音: 小物はぽとん・大きい物はどすん (size が大きいほど低い・回48 で音程も size 連動)
    // 回116: 落ちる 場所 (穴からの ずれ) を 左右の 位置へ (pan)
    audio.play(fallKindFor(o.size, SMALL_MAX), { size: o.size, pan: panFor(o.x - driver.holeX) });
    // 落とす → 数える (holeR は育つ前の値)
    S.eaten++;
    S.eatLog.push(eatEntry(o, driver.holeR)); // エントリの形は rules.js の eatEntry (回107)
    // 面をまたぐ累計 (回35): 落とした物の数と一番大きかった物
    S.totalEaten++;
    if (!S.biggest || o.size > S.biggest.size) S.biggest = { kind: o.kind, size: o.size };
    // 面の一番大きかった物 (回104・内訳の行にも出す)
    const sb = S.stageBig[S.stage - 1];
    if (!sb || o.size > sb.size) S.stageBig[S.stage - 1] = { kind: o.kind, size: o.size };
  }
  // 穴が育つ (育つ量は rules.js の GROWTH — タイトルの実演も同じ式で育つ)
  const holeBefore = driver.holeR;
  driver.holeR = Math.min(driver.holeR + o.size * GROWTH, HOLE_MAX);
  const grew = driver.holeR - holeBefore; // 回108: 札に出す 実際の育つ量 (上限では 0)
  if (isPlay) {
    if (o.kind === S.goalKind) S.goalHave++;
    // 連続 (回30): 連続の数を先に更新してからコインに倍率を掛ける。
    // 小さな物を連続で落とすと倍率が上がる (comboMult: 3 連続ごとに +1・上限 ×5)。
    // 回99: 窓の 開き方は 更新前 の comboT で 決める (列の 連鎖も 同じ 窓を使う)。
    const chainInWindow = comboT > 0;
    if (o.size <= SMALL_MAX) {
      combo = comboT > 0 ? combo + 1 : 1;
      comboT = COMBO_WINDOW;
    } else {
      combo = 0; comboT = 0;
    }
    S.coins += coinsFor(o.size) * comboMult(combo);
    // 列の連鎖 (回99): 同じ 列の 仲間を 連続で 落とすと おまけの コイン。
    // 散らしの 物や 金の箱は 連鎖を 壊さない (chainStep が prevを 保つ)。
    chain = chainStep(chain, o.rowId, chainInWindow);
    if (chain.bonus > 0) S.coins += chain.bonus;
    // 金の箱 (回30): 時間 +5 秒
    if (o.kind === 'goldbox') {
      S.timeLeft += 5;
      showGoldMsg();
      audio.play('goal'); // 明るい三音 (目標達成と同じ)
    }
  }
  pulseT = 0; // 縁が弾んで広がる + 輪が走る (実演でも見た目は出る)
  ringT = 0;
  ring2T = -0.29; // 従う輪は 0.18 秒ほど遅れて走る (0.18 × 1.6 = 0.29)
  // 回114: 大きい物は第三輪も (0.4 秒遅れて・ゆっくり遠くまで走る)
  ring3T = o.size >= BIG_FALL_SIZE ? -0.5 : 1;
  pulseRing3.visible = ring3T < 1;
  pulseRing3.position.set(driver.holeX, 0.06, driver.holeZ);
  // 回114: 縁は 落ちた側 (穴から物への向き) へ広がる — 軸の向きをここで決める。
  // scale は osc が 0 のうちは 1 なので、向きが 変わっても 見えない (スナップなし)。
  if (rimPivot) {
    const pdx = o.x - driver.holeX, pdz = o.z - driver.holeZ;
    if (Math.hypot(pdx, pdz) > 1e-4) rimPivot.rotation.y = Math.atan2(-pdz, pdx);
  }
  // 回149: 輪も 少し 落ちた側から 走る — 縁の 向きの 弾みと 同じ 向きで、
  // 波が 落ちた所で 生まれて 広がる間に 同心円へ 収まる (向きは 単位ベクトル)。
  {
    const rdx = o.x - driver.holeX, rdz = o.z - driver.holeZ;
    const rdLen = Math.hypot(rdx, rdz);
    if (rdLen > 1e-4) { ringDirX = rdx / rdLen; ringDirZ = rdz / rdLen; }
    else { ringDirX = 0; ringDirZ = 0; }
  }
  // 振幅は大きさ比例 (回45) + 回114: 小さな物の連続で もう少し 強く弾む (上限 0.28)
  pulseAmp = Math.min(0.135 + o.size * 0.028 + Math.min(combo, 8) * 0.004, 0.28);
  growT = 0; // カメラが少し引いて戻る (回45・実演のカメラは zoom を使わないので無害)
  pulseRing.position.set(driver.holeX, 0.08, driver.holeZ);
  pulseRing2.position.set(driver.holeX, 0.07, driver.holeZ);
  if (!isPlay) return; // タイトルの実演: 点数・音・画面は変えない
  // 回80: 連続が 長いほど 数字の 弾みが 強くなる (上限 combo 8 で 1.86 まで)
  const strength = combo >= 2 ? 1.26 + Math.min(combo, 8) * 0.075 : 1.22;
  const wobble = combo >= 4; // 回149: 连续 4 以上で 数字が 揺れながら 弾む (おもちゃの ように)
  bumpEl(eatenEl, strength, wobble);
  bumpEl(coinsEl, strength, wobble);
  bumpEl(bandNumEl, strength * 0.8); // 穴の大きさの数字も弾む (回45)
  showGrowMsg(combo, grew);
}

function updateObjects(dt, time) {
  // 1) 落下中の物: 動きの計算はここだけ (通常 1〜2 個だけ。回24)
  for (let i = fallingList.length - 1; i >= 0; i--) {
    const o = fallingList[i];
    // 3 段階: 傾く → 縁から穴の真ん中へ滑る → 回りながら下へ加速
    o.t += dt;
    const dur = o.fallDur;
    const k = Math.min(o.t / dur, 1);
    // 大きい物は傾く時間と縁を滑る時間を長く取る (ゆっくり重い傾き・回25)。
    // 落ち始める t2 は最大 0.72×1.15 = 0.83 秒で、RULES の 1.2 秒以内。
    const t1 = dur * (o.big ? 0.45 : 0.3), t2 = dur * (o.big ? 0.72 : 0.55);
    // 回110: 傾きの向きは 穴の 現在の縁へ 追う — 「支えを失った側」は
    // 落ちている 間に 穴が 動くと 変わる。向きは 每フレーム 3 rad までしか
    // 変えない (穴が 物のすぐ横を 通り過ぎても 反転しない)。
    if (o.t <= t2) {
      const wdx = driver.holeX - o.x, wdz = driver.holeZ - o.z;
      const want = Math.atan2(wdz, wdx);
      let da = want - o.dirA;
      while (da > Math.PI) da -= 2 * Math.PI;
      while (da < -Math.PI) da += 2 * Math.PI;
      const lim = 3.0 * dt;
      if (da > lim) da = lim; else if (da < -lim) da = -lim;
      o.dirA += da;
      o.dx = Math.cos(o.dirA); o.dz = Math.sin(o.dirA);
      o.axis.set(o.dz, 0, -o.dx);
    }
    // 傾き (先に計算 — 回76 の縁の支点偏移がこれを使う)
    let tilt;
    const tilt1 = o.big ? 0.62 : 0.5; // 大きい物ほど深く傾く (重さ)
    if (o.t <= t1) {
      const e = o.t / t1;
      // 支えを失った側へゆっくり傾く (回41): 最初だけ反対側へ小さな
      // 反動 (wind-up 0.08 rad) を入れてから倒れ込む — 倒れる方向が読みやすくなる。
      const w = e < 0.35 ? Math.sin((e / 0.35) * Math.PI) : 0;
      // 回60: 大きい物は 「重い」 傾き — ゆっくり 始まって から 追いつく (slow-start)
      // 回94: 大きい物は 縁で 一瞬 ためらう (最初の 14% は eh = 0 — ごく缓慢な
      // 静止から) でから slow-start (0.4/0.6・指数 1.8)。ためらいは 単調なので
      // 反動の 後 の 単調増加は 壊れない。t2 は 従来どおり 0.828 秒 ≤ 1.2 秒。
      const eh = o.big ? Math.max(0, (e - 0.14) / 0.86) : e;
      const es = o.big
        ? eh * eh * (3 - 2 * eh) * 0.4 + Math.pow(eh, 1.8) * 0.6
        : e * e * (3 - 2 * e);
      tilt = es * tilt1 - w * 0.08;
    } else if (o.t <= t2) {
      const e = (o.t - t1) / (t2 - t1);
      tilt = tilt1 + e * e * (3 - 2 * e) * (o.big ? 0.33 : 0.35); // 縁を滑ってさらに傾く
    } else {
      // 回りながら倒れ込む (回110: 落ちる うちに ようす を 足す) —
      // 螺旋の角度と 同期して 傾きが 少しくねる。落ち始めほど 大きく、
      // 深くなるほど おさまる (spiralAcc=0 の 始まりは sin=0 で 連続)。
      const ft3f = Math.min((o.t - t2) / Math.max(dur - t2, 1e-6), 1);
      tilt = (o.big ? 0.95 : 0.85) + Math.min((o.t - t2) / (dur - t2), 1) * (o.big ? 0.35 : 0.4)
        + Math.sin(o.spiralAcc * 1.5) * 0.06 * (1 - ft3f);
    }
    // 横と縦の動き: 縁の支点で傾く → 縁をこする極座標の弧 → 回りながら下へ (螺旋)。
    // 回76: 傾きは 穴の側の 下の縁 (支点) を 軸にする — 支点の縁は 場に 残り、
    // 遠い側が 持ち上がり、重心が 穴の側へ ずれる (中心のまわりで ぐにゃっと 傾ける のでは ない)。
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    let px, pz, y = 0;
    if (o.t <= t1) {
      // 縁の支点で傾く (回76): 支点 = 中心の 穴の側から pivotR った 下の縁。
      // 支点はその場に 残り・中心は 穴の側へ pivotR×(1-cos)・上へ pivotR×sin 動く。
      px = o.x + o.dx * o.pivotR * (1 - cosT);
      pz = o.z + o.dz * o.pivotR * (1 - cosT);
      y = o.pivotR * sinT;
      // 回128: 傾く前の 沈み — 大きい物は 地面が 崩れて 少し 沈む
      // (sin(πe) で e=0 と e=1 の 両端 0 — 支点の 持ち上がりは 壊れない)。
      // 回135: e は このブロックで 宣言した 進行 (o.t/t1) を 使う。
      // 前は 上の 傾きの if の e を 指して いて、大きい物が 落ちる
      // と e is not defined になる 隠れた バグだった (点検では 大きい物が
      // 落ちないので 出ない)。名前を 分けて はっきり する。
      const sinkE = Math.min(1, Math.max(0, o.t / t1));
      if (o.big) y -= (o.sinkAmp || 0) * Math.sin(Math.PI * sinkE);
    } else if (o.t <= t2) {
      // 縁を滑る (回76): 穴のまわりの 極座標の弧。角度は 螺旋の向き (減る) へ
      // sweep 分 寄り・半径は 0 へ 縮む。両端は 連続 (e=0 は 元の位置+支点偏移、
      // e=1 は 穴の中心)。支点偏移は (1-e) で 消えて 落下の 始まりに continuous。
      const s = Math.min((o.t - t1) / (t2 - t1), 1);
      const e = s * s * (3 - 2 * s); // smoothstep: ゆっくり離れてなめらかに着く
      const a0 = Math.atan2(o.z - driver.holeZ, o.x - driver.holeX);
      const r0 = Math.hypot(o.x - driver.holeX, o.z - driver.holeZ);
      const ang = a0 - o.sweep * e;
      // 回145: 半径は e² — 前半は 縁のそば (半径が r0 の近くに 残る) で
      // こすって 回り、後半に 穴の 中へ 吸い込まれる。「縁をこすって滑る」が
      // 直線ではなく 弧の 読み方になる。両端は 連続 (e=0 で r0・e=1 で 0)。
      const rad = r0 * (1 - e * e);
      px = driver.holeX + Math.cos(ang) * rad;
      pz = driver.holeZ + Math.sin(ang) * rad;
      const keep = 1 - e;
      px += o.dx * o.pivotR * (1 - cosT) * keep;
      pz += o.dz * o.pivotR * (1 - cosT) * keep;
      y = o.pivotR * sinT * keep;
    } else {
      // 回りながら下へ (回41): 落ちている間、穴の中心のまわりを一周する。
      // 向きは物の回転 (UP まわりの + と同じ向きに角度が減る)。半径は 0 から
      // すぐ増える (滑りの終わりは穴の中心)。累積角度は物の側に持つ
      // (土台の位置は毎フレーム組み直されるため)。
      const ft3 = Math.min((o.t - t2) / Math.max(dur - t2, 1e-6), 1);
      o.spiralAcc += dt * 2.4 * (1 - ft3 * 0.55); // 落ち始めほど大きく描く
      // 回145: 螺旋は 落ちるほど 開く (0.08 → 0.32 × holeR) — 深いところほど
      // 大きい円を 描いて「回りながら 下へ 落ちる」に 重さが出る。
      // 始まりは 0 (滑りの 終わり = 穴の 中心 と 連続)・clamp (0.45) は
      // 従来どおり なので 壁より手前に はみ出さない。
      const rad = driver.holeR * (0.08 + 0.24 * ft3) * Math.min(1, ft3 * 4);
      const aa = o.spiralA0 - o.spiralAcc;
      px = driver.holeX + Math.cos(aa) * rad;
      pz = driver.holeZ + Math.sin(aa) * rad;
      // 穴の内側に収める (壁より手前へはみ出さない)
      const rdx = px - driver.holeX, rdz = pz - driver.holeZ;
      const rd = Math.hypot(rdx, rdz);
      const maxR = driver.holeR * 0.45;
      if (rd > maxR && rd > 0) {
        px = driver.holeX + (rdx / rd) * maxR;
        pz = driver.holeZ + (rdz / rd) * maxR;
      }
      // 縦の動き: 滑りの終わり (y=0) から 下へ加速。支点の持ち上がりは 滑りの
      // うちに 0 へ 戻っているので 段差がない (回76)。
      const ft = Math.max(0, o.t - t2);
      y = -14 * ft * ft;
    }
    o.group.position.set(px, y, pz);
    // 傾きと回り (回76: 回転は 加速 — k² なので 傾いている間は ゆっくり、
    // 落ちている間だけ 速く。「回りながら 下へ 加速」が 読みやすくなる)
    qTilt.setFromAxisAngle(o.axis, tilt);
    qSpin.setFromAxisAngle(UP, o.baseRotY + k * k * 2.8);
    o.group.quaternion.copy(qTilt).multiply(qSpin);
    instSync(o); // 面5: 落下中の行列を instance へ
    // 接地の影は物について縮んでいく (地面から離れるほど薄い・回28)
    setContactAt(o, o.group.position.x, o.group.position.z,
      contactRadius(o.size) * (1 - Math.min(1, o.t / dur) * 0.9));
    if (o.t >= dur && o.group.position.y < -2.5) {
      o.state = 'gone';
      scene.remove(o.group);
      instSync(o); // 面5: instance を 0 スケールにして消す
      grid.remove(o); // 回24: 格子からも外す (近い物の調べに入れない)
      setContactAt(o, o.group.position.x, o.group.position.z, 0); // 接地の影も消す (回28)
      fallingList.splice(i, 1);
      shadowsDirty(); // 物が消えた → 影のマップを 1 回だけ描き直す
      // 穴へ沈んで育つ音 (ART: 音が 1 段上がる — 連続の段で音程が上がる)
      if (driver === S) audio.play('grow', { step: combo, size: o.size }); // 回151: 育った物の size (低い 体が 乗る)
    }
  }

  // 2) 止まっている物と揺れている物: 穴の近くだけ格子から取り出す (回24)。
  //    遠い物は judge の結果が 'none' 決めなので、計算を省いてよい。
  //    範囲 = holeR + 一番大きい物の半分 + よし (揺れの届く範囲より広く取る)。
  const reach = driver.holeR + maxHalf + 0.5;
  const near = grid.query(driver.holeX, driver.holeZ, reach, nearScratch);
  for (const o of near) {
    if (o.state !== 'idle' && o.state !== 'wobble') continue;
    const dist = Math.hypot(o.x - driver.holeX, o.z - driver.holeZ);
    const j = judge(o.size, driver.holeR, dist);
    if (j === 'fall') { startFall(o); continue; }
    if (j === 'wobble') {
      if (o.state !== 'wobble') {
        if (driver === S) audio.play('wobble', { size: o.size, pan: panFor(o.x - driver.holeX) }); // 揺れ始めた瞬間のきしみ (連打しない・回116: 大きさときしみの低音と位置)
        wobbling.add(o);
        o.wobStart = time; // 揺れ始めた時刻 (回41: ramp-in の基準)
      }
      o.state = 'wobble';
      // 大きすぎる物は縁でぐらぐら (回41): 穴の側へ少し傾いたまま
      // (支えを失った側 0.05 rad) + 2 つの周波数の揺れが 0.35 秒かけて増える。
      // 平均が穴の側を向くので「縁に引っかかっている」が読みやすい。
      const ramp = Math.min((time - (o.wobStart || 0)) / 0.35, 1);
      // 回110: 揺れに 遅い 呼吸 (2.1 rad/s) を 足す — 一定の ぐらつきでは なく
      // 「よたよた」と バランスを 取り直す 感じになる。平均は 穴の側 のまま。
      const breath = 1 + 0.22 * Math.sin(time * 2.1 + o.id * 0.9);
      const a = ramp * breath * (0.05 + Math.sin(time * 13 + o.id) * 0.075 + Math.sin(time * 7.3 + o.id * 1.7) * 0.025);
      // 物→穴の方向へ傾く軸 (軸 = up × dir)
      const dx = driver.holeX - o.x, dz = driver.holeZ - o.z;
      const d = Math.hypot(dx, dz) || 1;
      qTilt.setFromAxisAngle(wobbleAxis.set(dz / d, 0, -dx / d), a);
      qSpin.setFromAxisAngle(UP, o.baseRotY);
      o.group.quaternion.copy(qTilt).multiply(qSpin);
      // 縁でのがたつき (回76): 傾きと同じ位相で 穴の側へ 少し ずらす —
      // 「縁に 引っかかって ぐらぐら」が 傾きだけでなく 位置でも 読める。
      // 振幅は 大きさ比例 (上限 0.09 m)。離れる時にもどす (Exit 経路 2 か所)。
      const rock = ramp * breath * Math.min(0.02 + o.size * 0.02, 0.09) * Math.sin(time * 13 + o.id);
      // 回145: 縁での すべり — 穴の 方向だけでなく 縁に 沿う 接線方向にも
      // 少し 滑る。「縁に 引っかかって ぐらぐら」が 傾きと がたつきに 加えて
      // 滑りでも 読める。周波数 (9.1) は 2 つの 揺れ (7.3/13) の 間で
      // 位相を id ずらす — 傾き・がたつき・すべりが 同期して 見えない。
      // 離れる時 (Exit 経路 2 か所) は x/z が 元のに もどるので すべりも 消える。
      const slip = ramp * breath * Math.min(0.015 + o.size * 0.012, 0.05) * Math.sin(time * 9.1 + o.id * 2.3);
      o.group.position.x = o.x + (dx / d) * rock + (-dz / d) * slip;
      o.group.position.z = o.z + (dz / d) * rock + (dx / d) * slip;
      instSync(o); // 面5: 揺れの行列を instance へ
    } else if (o.state === 'wobble') {
      //  judge が 'none' (揺れの範囲外) になった → 元の向きへ戻す
      o.state = 'idle';
      qSpin.setFromAxisAngle(UP, o.baseRotY);
      o.group.quaternion.copy(qSpin);
      o.group.position.x = o.x; o.group.position.z = o.z; // 縁でのがたつきも戻す (回76)
      instSync(o); // 面5: 向きを戻した行列を instance へ
      wobbling.delete(o);
    }
  }

  // 3) 揺れているのに調べる範囲外へ行った物: 元の向きへ戻す (回24)
  // 回59: Set を 直接 回す (Array.from の 写しが 無い — 毎フレームの
  // 配列の 取り合いを 省く)。回しながら Set から delete するのは
  // JS で 安全 (取り除いた 物は 飛ばされる)。
  if (wobbling.size > 0) {
    for (const o of wobbling) {
      if (o.state !== 'wobble') continue; // startFall で先に片付いている
      const d = Math.hypot(o.x - driver.holeX, o.z - driver.holeZ);
      if (d > reach) {
        o.state = 'idle';
        qSpin.setFromAxisAngle(UP, o.baseRotY);
        o.group.quaternion.copy(qSpin);
        o.group.position.x = o.x; o.group.position.z = o.z; // 縁でのがたつきも戻す (回76)
        instSync(o);
        wobbling.delete(o);
      }
    }
  }
}

// ---------- 画面に写っている物の数 ----------
const projV = new THREE.Vector3();
function onScreen(o) {
  projV.set(o.x, o.size, o.z).project(camera);
  return projV.x > -1 && projV.x < 1 && projV.y > -1 && projV.y < 1 && projV.z < 1;
}
function countOnScreen() {
  let n = 0;
  for (const o of objects) if (o.state !== 'gone' && onScreen(o)) n++;
  return n;
}
function allOnScreen() {
  for (const o of objects) if (o.state !== 'gone' && !onScreen(o)) return false;
  return true;
}

// ---------- メインループ ----------
const clock = new THREE.Clock();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  // 一時停止 (回31): 時間も相手も止まる。画面は凍って描画だけ続ける。
  // (clock は回し続けるので dt が積み上がらず、つづけた瞬間に大きく進まない)
  if (S.phase === 'paused') {
    renderer.render(scene, camera);
    return;
  }

  // つづける よび (回135): 3・2・1 — あいだも「止まったまま」(描画だけ)。
  // 時間も相手も updateObjects / updateRivals は 走らない。おわった
  // フレームから 遊びが 続く (phase は 'play' のまま)。
  if (resumeCd > 0) {
    resumeCd -= dt;
    const n = Math.max(1, Math.ceil(resumeCd / RESUME_STEP));
    if (n !== resumeCdShown) {
      resumeCdShown = n;
      showResumeNum(n);
    }
    if (resumeCd <= 0) hideResumeCd();
    renderer.render(scene, camera);
    return;
  }

  // 動く町 (回32): 風車・観覧車・回る乗り物・水面・ゆれる木・はためく旗・
  // 流れる雲の影。どの場面でも進む (タイトルの実演・くりあ・負けのうしろでも)。
  for (const f of townAnim) f(time, dt);
  // 旗のはためき (回67: 2 次の 重なりを 足して しなる 感じに)。
  // 基準の 向き (baseRot) の まわりに だけ 揺らす (面の 向きを 壊さない)。
  // 回136 (動く町 4 周目): はためきの 大きさを 風の 息で ゆるく 変える —
  // 風車の ギストと 同じ 信号 (sin(0.2t))。風が 弱い時は 旗も 大人しく
  // 強い時は 大きく ためらう (町中の 旗と 煙と 木が 一本の 風で 吹える)。
  // 競う相手の 旗は 遊びの 信号なので ここでは 揺らさない (従来どおり)。
  const wind = 0.72 + 0.28 * Math.sin(time * 0.2);
  for (const w of wavers) {
    const ph = w.userData.wave;
    const bz = w.userData.baseRotZ || 0, by = w.userData.baseRotY || 0;
    w.rotation.z = bz + (Math.sin(time * 3.4 + ph) * 0.22 + Math.sin(time * 6.3 + ph * 2.3) * 0.05) * wind;
    w.rotation.y = by + Math.sin(time * 2.6 + ph * 1.4) * 0.09 * wind;
  }
  cloudMat.map.offset.x = time * 0.006; // 雲の影はゆっくり流れる
  cloudMat.map.offset.y = time * 0.002;
  // 回67: 下の層は 違う 速さ・逆向き (2 枚の 雲が 重なる 視差)
  cloudMat2.map.offset.x = -time * 0.0038;
  cloudMat2.map.offset.y = time * 0.0013;
  // 回101: 下の層の 雲が ゆっくり 形を 変える (repeatが 呼吸して
  // 模様が 伸びて 戻る — 1 周 約 140 秒。明滅ではなく 遅い 変化)
  cloudMat2.map.repeat.set(3 + 0.12 * Math.sin(time * 0.045), 3);
  for (let i = 0; i < rivalVis.length; i++) {
    const vis = rivalVis[i];
    if (!vis || !vis.pennant) continue;
    // はため (回62): 逃げている時は 大きく 速く (逃げるのが 目に見える)。
    // 回119: 追っている時 (自分が 大きい 相手) も 同じく 大きく 速く。
    const rv = rivals[i];
    const flee = !!(rv && (rv.fleeing || rv.hunting));
    vis.pennant.rotation.z = Math.sin(time * (flee ? 7.0 : 4.2) + i * 1.7) * (flee ? 0.3 : 0.15);
  }

  if (S.phase === 'intro') {
    introT -= dt;
    if (introT <= 0) startPlay();
  }

  // タイトルの実演 (回22): 穴がひとりでに落とせる物へ向かって片づける
  driver = S.phase === 'title' ? demo : S;
  if (S.phase === 'title') updateDemo(dt);

  if (S.phase === 'play') {
    // 動く: キー + ドラッグを合成して目標速度へ滑らかに
    let mx = 0, mz = 0;
    if (keys.has('ArrowRight') || keys.has('KeyD')) mx += 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) mx -= 1;
    if (keys.has('ArrowDown') || keys.has('KeyS')) mz += 1;
    if (keys.has('ArrowUp') || keys.has('KeyW')) mz -= 1;
    if (drag.active) {
      // 回148: アンカー追従 (フローティングスティック) — 指がスティックの半径を
      // 超えたらアンカーを一緒に動かす。どこまで引いてもスティックは半径の端に
      // 残り、逆向きへの切り替えが すぐ 効く (引いた分だけ 引き戻す 必要が 無い)。
      let ax = drag.x - drag.sx, az = drag.y - drag.sy;
      const al = Math.hypot(ax, az);
      if (al > DRAG_PX) {
        drag.sx = drag.x - (ax / al) * DRAG_PX;
        drag.sy = drag.y - (az / al) * DRAG_PX;
        ax = drag.x - drag.sx; az = drag.y - drag.sy;
      }
      // 動かした量を仮想スティックにする (満速は DRAG_PX ぶん・しきい値 DRAG_DEAD ぶんは空転)
      let dx = ax / DRAG_PX;
      let dz = az / DRAG_PX;
      const dl = Math.hypot(dx, dz);
      const dead = DRAG_DEAD / DRAG_PX;
      if (dl < dead) { dx = 0; dz = 0; }
      else if (dl > 1) { dx /= dl; dz /= dl; }
      else { const s = Math.pow((dl - dead) / (1 - dead), DRAG_CURVE); dx *= s / dl; dz *= s / dl; } // 回113: 応答曲線 (細かい 動きは ゆっくり)
      dragRaw.x = dx; dragRaw.z = dz;
    } else { dragRaw.x = 0; dragRaw.z = 0; }
    // スティックを ローパス (回79): 指の 微小な 揺れを ならし・離すと ゆるやかに 0 へ
    const dsk = 1 - Math.exp(-DRAG_SMOOTH_K * dt);
    dragSm.x += (dragRaw.x - dragSm.x) * dsk;
    dragSm.z += (dragRaw.z - dragSm.z) * dsk;
    mx += dragSm.x; mz += dragSm.z;
    // 一歩ずつ: 加速と止まりと町の端の滑りは rules.js の stepMove (回44)
    const maxSpeed = speedFor(MOVE.MAX_SPEED, S.up); // 速さの買い物の効き目 (回18)
    const mv = stepMove(S.holeX, S.holeZ, vx, vz, mx, mz, maxSpeed, dt);
    S.holeX = mv.x; S.holeZ = mv.z; vx = mv.vx; vz = mv.vz;
    // 時間と目標
    S.timeLeft -= dt;
    audio.setMusicRate(musicRateFor(S.timeLeft)); // 残り 10 秒で速くなる (回29)
    if (!warned10 && S.timeLeft <= 10 && S.timeLeft > 0) {
      warned10 = true;
      audio.play('tick10'); // 残り 10 秒 (面のうち 1 回だけ)
    }
    if (comboT > 0) { comboT -= dt; if (comboT <= 0) combo = 0; }
    updateObjects(dt, time);
    updateGoldBox(dt); // 金の箱 (回30): 出る・浮く・消える
    updateRowMarkers(); // 列の頭の目印 (回133): 頭の物が idle の間だけ 見える
    updateRivals(dt, time); // 競う相手 (回27・回51): 動く・食べる・逃げる・飲み判定
    if (S.phase !== 'play') {
      // 飲まれて負けになった → 目標と時間の判定は止める (描画は下の通り続ける)
    } else {
      // 勝ち負けの判定は rules.js の stageOutcome (回40): 目標達成が時間切れより優先
      const outcome = stageOutcome(S.timeLeft, S.goalHave, S.goalNeed);
      if (outcome === 'clear') {
        stageClear(); // 目標に届いたら面の終わり
      } else if (outcome === 'time') {
        S.timeLeft = 0;
        gameOver('time');
      }
    }
  }

  // 穴の見た目 (弾みは見た目だけ。判定は S.holeR のまま)
  pulseT = Math.min(1, pulseT + dt / PULSE_DUR);
  const s = driver.holeR * bounceScale(pulseT, pulseAmp);
  // 縁は弾みの間に一時的に縦につぶす (ジェリーのように。回45)。
  // 広がる時 (+) はつぶし・縮む時 (−) は少し背を高く。
  if (rimMesh) {
    const osc = bounceScale(pulseT, pulseAmp) - 1;
    rimMesh.scale.z = THREE.MathUtils.clamp(0.72 * (1 - 0.85 * osc), 0.5, 0.9);
    // 回80: 縁は 広がる間に 少し 持ち上がる (ゼリーの pop)。縮む時は 沈む。
    rimMesh.position.y = 0.07 + THREE.MathUtils.clamp(osc, -0.12, 0.3) * 0.45;
    // 回114: 向きの 弾み — 落ちた側へ 広がり、縦方向は 少し 絞れる。
    // 地面の穴は 円のまま (holeU.r は 従来どおり) — 縁の tube (0.11) が
    // |osc × 0.3| ≤ 0.11 の間は 穴のふちを 常に 覆う (grow5.test で 証明)。
    if (rimPivot) {
      rimPivot.scale.set(1 + osc * 0.3, 1, 1 - osc * 0.12);
    }
    // 回149: 弾みの間に 縁が 一瞬 暖かく 光る — emissive は 温かい 茶 (白く光らせない)。
    // osc が 0にもどれば 光も おさまる (明滅ではない・1 回の 減衰)。osc の 最大は
    // 約 0.160 (振幅 0.28 × 弾みの ピーク 0.572) なので clamp 0.17 では 触らずに
    // 光が osc に 完全に 従う (最大でも 約 1.54 倍 — grow6.test で 証明)。
    rimMesh.material.emissiveIntensity = 1 + THREE.MathUtils.clamp(osc, 0, 0.17) * 3.2;
  }
  holeU.pos.value.set(driver.holeX, driver.holeZ);
  holeU.r.value = s; // 地面の穴も縁と同じく弾んで広がる
  holeGroup.position.set(driver.holeX, 0, driver.holeZ);
  holeGroup.scale.set(s, 1, s);
  // 薄い輪は穴と同じ大きさで追従 (タイトルでは見せない)
  const showGhost = S.phase !== 'title';
  ghostRing.visible = showGhost;
  ghostRing2.visible = showGhost;
  ghostRingEdge.visible = showGhost;
  ghostRing.position.set(driver.holeX, 0.1, driver.holeZ);
  ghostRing2.position.set(driver.holeX, 0.09, driver.holeZ);
  ghostRingEdge.position.set(driver.holeX, 0.095, driver.holeZ);
  ghostRing.scale.setScalar(s);
  ghostRing2.scale.setScalar(s);
  ghostRingEdge.scale.setScalar(s);
  // 輪が走る (回45): 広がり方は ease-out (先に進むほど遅くなる)・
  // 薄く消え方も (1-t)^1.5。基準は弾みの後の s ではなく holeR (縁とずれて走らない)
  if (ringT < 1) {
    ringT = Math.min(1, ringT + dt * 1.6);
    const re = 1 - Math.pow(1 - ringT, 2.2);
    pulseRing.scale.setScalar(driver.holeR * (1 + re * 1.5));
    pulseRing.position.y = 0.08 + re * 0.16; // 回80: 走る間に 少し 浮く (光の波)
    // 回149: 落ちた側から 少し ずれて 走る — 広がる間に 0 へ 収束する (同心円へ)
    pulseRing.position.x = driver.holeX + ringDirX * driver.holeR * 0.22 * (1 - re);
    pulseRing.position.z = driver.holeZ + ringDirZ * driver.holeR * 0.22 * (1 - re);
    pulseRing.material.opacity = Math.pow(1 - ringT, 1.5) * 0.8;
  } else {
    pulseRing.material.opacity = 0;
  }
  // 従う輪 (回45): 主の輪に 0.18 秒ほど遅れて・もう少し遠くまで走る
  if (ring2T < 1) {
    ring2T = Math.min(1, ring2T + dt * 1.6);
    if (ring2T >= 0) {
      const re2 = 1 - Math.pow(1 - ring2T, 2.2);
      pulseRing2.scale.setScalar(driver.holeR * (1 + re2 * 2.0));
      pulseRing2.position.y = 0.07 + re2 * 0.12; // 回80: 主より 少し 低く 浮く
      // 回149: 従う輪も 同じ 向きへ (主より 少し 控えめに)
      pulseRing2.position.x = driver.holeX + ringDirX * driver.holeR * 0.16 * (1 - re2);
      pulseRing2.position.z = driver.holeZ + ringDirZ * driver.holeR * 0.16 * (1 - re2);
      pulseRing2.material.opacity = Math.pow(1 - ring2T, 1.5) * 0.5;
    } else {
      pulseRing2.material.opacity = 0;
    }
  } else {
    pulseRing2.material.opacity = 0;
  }
  // 第三輪 (回114): 大きい物だけ。0.4 秒遅れて・遠く (2.8 倍) まで・
  // ゆっくり (1.25/秒)・薄く (0.35)。走らない時は visible = false (描かない)。
  if (ring3T < 1) {
    ring3T = Math.min(1, ring3T + dt * 1.25);
    if (ring3T >= 0) {
      const re3 = 1 - Math.pow(1 - ring3T, 2.2);
      pulseRing3.scale.setScalar(driver.holeR * (1 + re3 * 2.8));
      pulseRing3.position.y = 0.06 + re3 * 0.1; // 主より 低く 浮く
      // 回149: 第三輪も 同じ 向きへ (いちばん 控えめに — 遠くまで 走るぶん 薄く)
      pulseRing3.position.x = driver.holeX + ringDirX * driver.holeR * 0.11 * (1 - re3);
      pulseRing3.position.z = driver.holeZ + ringDirZ * driver.holeR * 0.11 * (1 - re3);
      pulseRing3.material.opacity = Math.pow(1 - ring3T, 1.5) * 0.35;
    } else {
      pulseRing3.material.opacity = 0;
    }
  } else if (pulseRing3.visible) {
    pulseRing3.visible = false;
    pulseRing3.material.opacity = 0;
  }

  // 土と破片と揺れ (回25): どの場面でも進む (タイトルの実演でも出る)
  updateEffects(dt);
  updateShakeZoom(dt);

  // カメラ
  if (camScale !== appliedCamScale) {
    appliedCamScale = camScale;
    camera.far = 400 * camScale;
    camera.updateProjectionMatrix();
    scene.fog.near = 100 * camScale;
    scene.fog.far = 220 * camScale;
  }
  if (S.phase === 'title') {
    // 実演する穴のまわりをゆっくり一周 (穴の半分まで追う・急には動かない)
    // 回57: 少し 寄って 低い 視点 (おもちゃの町が 大きく 見える)
    titleAngle += dt * TITLE_CAM.spin;
    titleFocus.lerp(titleTmp.set(demo.holeX, 0, demo.holeZ), 1 - Math.pow(0.25, dt));
    camera.position.set(
      Math.sin(titleAngle) * TITLE_CAM.dist + titleFocus.x * TITLE_CAM.follow,
      TITLE_CAM.height,
      Math.cos(titleAngle) * TITLE_CAM.dist + titleFocus.z * TITLE_CAM.follow
    );
    applyShake(time); // 実演でも大きい物の揺れは出る
    // 回125: 見点を 上げる (lift) — 実演の穴を 画面の 下側 (約 66%) に 置き、
    // 上側に ロゴが 座る (3 周目は 穴が ロゴの canvas の 中に 隠れていた)
    camera.lookAt(titleFocus.x, TITLE_CAM.lift, titleFocus.z);
    // ロゴの 絵を 动画する (回57): 約 10 回/秒 だけ 描き直す (fps を 食わない)
    if (logoShown) {
      titleLogoT -= dt;
      if (titleLogoT <= 0) {
        titleLogoT = 0.1;
        try { drawLogo(logoEl, time); } catch (e) { /* 前の 絵を 残す */ }
      }
    }
  } else {
    const f = 1 - Math.pow(0.001, dt);
    // 回113: 先読みする 速度を まず なめす (τ ≈ 0.22 秒) — 向きが 急に
    // 変わっても 先読みが 跳ねず、カメラが 滑らかに 動く
    const avf = 1 - Math.pow(0.01, dt);
    aimVx += (vx - aimVx) * avf;
    aimVz += (vz - aimVz) * avf;
    // 動きの方向へ少し先読みして狙う (回44 → 回113: 先読みは 速さに 応じて 増える)
    const aim = camAim(S.holeX, S.holeZ, aimVx, aimVz);
    camTarget.lerp(camAimTmp.set(aim.x, 0, aim.z), f);
    // 穴が育つとカメラがゆっくり引く (bench が引いた分とは大きい方をとる)
    const growPull = 1 + Math.max(0, S.holeR - 1.0) * 0.06; // holeR 6 で 1.30 まで
    // 回148: 走っている間も 少し 引く (満速で +5% まで) — 視界が 動きを 迎える。
    // 止まると もとにもどる (camScale の ゆっくり lerp が その 変化を なめらかに)
    const spNow = Math.hypot(vx, vz);
    const speedPull = 1 + 0.05 * Math.min(1, spNow / speedFor(MOVE.MAX_SPEED, S.up));
    const wantPull = Math.max(benchPull, growPull * speedPull);
    camScale += (wantPull - camScale) * (1 - Math.pow(0.5, dt)); // 約 1.4 秒の时间定数 (回79: より ゆっくり)
    // 大きい物が落ちると少し寄って戻る (回25 → 回60 → 回94):
    // 素早く 寄って (0.26) のんびり 戻る (1.05 秒)。量は 大きさ連動 (zoomAmp)。
    // 寄っている間、落ちた所 (穴) のほうへ 少し 寄せる
    const zoom = zoomT < 1 ? 1 - zoomAmp * zoomHump(zoomT) : 1;
    // 物を落とすと少し引いて戻る (回45): 0.55 秒の山なみで +3% まで。
    // camScale の追従 (約 1 秒) とは独立なので、連打でも毎回同じ形の山なみ
    const growZoom = growT < 1 ? 1 + 0.03 * Math.sin(Math.PI * growT) : 1;
    camera.position.set(camTarget.x, 26 * camScale * zoom * growZoom, camTarget.z + 18 * camScale * zoom * growZoom);
    if (zoomT < 1) {
      // 回60: 寄っている間、視点を 落ちた所 (穴) のほうへ 少し づらす
      // (回94: 山なみの形を zoomHump に — 素早く寄って ゆっくり戻る)
      const hump = zoomHump(zoomT);
      camera.position.x += (S.holeX - camTarget.x) * 0.05 * hump;
      camera.position.z += (S.holeZ - camTarget.z) * 0.05 * hump;
    }
    applyShake(time); // 地面の揺れ
    camera.lookAt(camTarget.x, 0, camTarget.z);
  }

  // HUD
  if (S.phase === 'play') {
    timeEl.textContent = Math.ceil(S.timeLeft);
    updateStarRow(); // 回109: 境目を跨いだら 星の段の札が 1 段ずつ 下がる
    updateStarNext(); // 回144: 星の段が 下がるまで あと 何秒か (文が 変わった時だけ)
    // 残りの時間のバー (回40): 面の時間の割合でしめる。残り 10 秒で温かい橙に
    // (切り替わった時だけクラスを付け外し — 明滅ではない)
    const tf = Math.max(0, Math.min(1, S.timeLeft / S.stageTime));
    timebarFillEl.style.width = (tf * 100).toFixed(1) + '%';
    const hurry = S.timeLeft <= 10;
    if (hurry !== lastHurry) {
      lastHurry = hurry;
      timeEl.classList.toggle('hurry', hurry);
      timebarFillEl.classList.toggle('hurry', hurry);
      timeWrapEl.classList.toggle('hurry', hurry); // 回90: 札の ふちも
    }
    eatenEl.textContent = 'おとした物 ' + S.eaten;
    goalEl.textContent = goalText();
    // 残りの数 (回56): 減った時だけ 大きい札が 弾む (明滅ではない)
    const lt = goalLeftText();
    if (lt !== lastGoalLeft) {
      lastGoalLeft = lt;
      goalLeftEl.textContent = lt;
      bumpEl(goalLeftEl, 1.3);
    }
    updateGoalBar(); // 回124: 目標の 進みの バー (表示の 変化だけで 書く)
    // 回90: コインの かさ上げ — 数字が S.coins を 追いかけて 上がる (約 0.3 秒)。
    // 減る時 (やり直し・タイトル) は 即着地。明滅ではない (数字の 動きだけ)。
    if (shownCoins !== S.coins) {
      const diff = S.coins - shownCoins;
      shownCoins = diff < 0 ? S.coins : shownCoins + Math.max(1, Math.ceil(diff * 0.22));
      if (shownCoins > S.coins) shownCoins = S.coins;
      coinsEl.textContent = String(shownCoins);
    }
    // 倍率の札 (回30 → 回99): ×2 以上の時だけ出す。上がったら pop。
    // 連鎖が 2 以上の時だけ 「· 列 N」を 添える (回99)。
    const m = comboMult(combo);
    const mtext = '×' + m + (chain.n >= 2 ? ' · 列 ' + chain.n : '');
    if (mtext !== lastMultText) {
      lastMultText = mtext;
      multEl.textContent = mtext;
      multEl.classList.toggle('hidden', m < 2);
      if (m !== lastMult) {
        lastMult = m;
        if (m >= 2) {
          multEl.classList.remove('pop');
          void multEl.offsetWidth;
          multEl.classList.add('pop');
        }
      }
    }
    // 連続の窓のバー (回99): 残り窓をしめる (表示の切り替わりだけ・明滅ではない)
    if (combo > 0 && comboT > 0) {
      multBarEl.classList.add('on');
      multBarFillEl.style.transform =
        'scaleX(' + Math.max(0, Math.min(1, comboT / COMBO_WINDOW)).toFixed(3) + ')';
    } else if (multBarEl.classList.contains('on')) {
      multBarEl.classList.remove('on');
      multBarFillEl.style.transform = 'scaleX(0)';
    }
    updateBandHUD();
    updateWobbleHint(); // 縁で揺れている物の「あと育つ」 (回74)
  }

  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);

// ---------- 点検用の口 ----------
function getState() {
  // 回127 (I22 4 周目): 配列を 写さずに 数える (旧来は filter で 全部の物の
  // 参照を 1 回ごとに 写していた — 物 800 個のとき 点検が 毎フレーム 呼ぶ)
  let aliveN = 0;
  for (const o of objects) if (o.state !== 'gone') aliveN++;
  // near / targets / goals / eatLog は rules.js の stateLists が 1 か所で作る
  // (まだ落ちていない物だけ・targets は canFall = judge と同じ判定 — 回38 で純関数にしてnode で試せるようにした)
  const lists = stateLists(objects, S.holeX, S.holeZ, S.holeR, S.goalKind, S.eatLog);
  return {
    phase: S.phase,
    stage: S.stage,
    timeLeft: S.timeLeft,
    holeX: S.holeX,
    holeZ: S.holeZ,
    holeR: S.holeR,
    eaten: S.eaten,
    stars: S.stars,
    coins: S.coins,
    loseReason: S.loseReason,
    goal: { kind: S.goalKind, have: S.goalHave, need: S.goalNeed },
    objectsAlive: aliveN,
    objectsOnScreen: countOnScreen(),
    near: lists.near,
    targets: lists.targets,
    goals: lists.goals,
    eatLog: lists.eatLog,
    totalEaten: S.totalEaten, // 面をまたぐ累計 (回35)
    biggest: S.biggest ? Object.assign({}, S.biggest) : null,
    rivals: rivals.map((r) => ({ x: r.x, z: r.z, r: r.r, alive: r.alive })),
    prices: pricesFor(S.up, S.coins), // 買えない (max・コイン不足) は null (回18)
  };
}

function bench(n) {
  if (S.phase !== 'play') return;
  // 穴のまわりに絞って置く (画面に写りやすい所へ)
  // 回127 (I22 4 周目): 画面の数を 増分として 数える。旧来は 1 個 足すたびに
  // countOnScreen() で 全部の物を 数え直していた (物 800 個のとき 約 350 回
  // × 800 個の 投影)。ループの 中に 物は 消えない (落下も 消えも 無い)
  // ので 数は 足した物 1 個だけで 変わり、旧来と 同じ 判定になる
  // (perf.test の 一致チェックと contract.test の 配線チェックで 固定)。
  let guard = 0;
  let vis = countOnScreen();
  while (vis < n && guard < 700) {
    guard++;
    const kind = benchKinds[Math.floor(Math.random() * benchKinds.length)];
    const a = Math.random() * Math.PI * 2;
    const r = 5 + Math.random() * 27;
    const x = THREE.MathUtils.clamp(S.holeX + Math.cos(a) * r, -44, 44);
    const z = THREE.MathUtils.clamp(S.holeZ + Math.sin(a) * r, -44, 44);
    const o = town.spawn(kind, x, z); // town.objects (= objects) に追加される
    if (o) {
      o.bench = true; // 回93: trim の対象になる印 (面の物は 付かない)
      if (onScreen(o)) vis++; // 回127: 数を 変えるのは 足した物 1 個だけ
    }
  }
  // 全部写るまで少しだけカメラを引く (遠すぎると霧と far で消えるので上限)
  let s = camScale;
  for (let i = 0; i < 12 && !allOnScreen(); i++) s *= 1.1;
  benchPull = Math.min(s, 2.4);
  grid.rebuild(objects); // 増えた物を格子に入れる (回24)
  rebuildContacts(); // 増えた物も接地の影を持つ (回28)
  benchTrim(n); // 回93: 画面に n+余白 まで写るよう 遠い bench の物を 外す
  rivalTargets = objects.filter((o) => o.kind !== S.goalKind && o.kind !== 'goldbox'); // 増えた物も相手の対象に (回27)・金の箱は食べさせない (回30)
  shadowsDirty(); // 影のマップを 1 回だけ描き直す
}

// ---------- bench の trim (回93) ----------
// bench(500) は 700 個まで 足して 画面に 700 個超 が写り、draw call 3500 超で
// fps が 60 を 割れていた (回93 点検 58.5)。引き上げ後の カメラの位置で
// 数えて、n + 余白 を 超える分を 遠い bench の物から 外す
// (外す並びは rules.js の benchTrimOrder — 面の物・目標・金の箱は 残す)。
// 消す経路は 競う相手に 飲まれた物と同じ (回27)。
const BENCH_TRIM_MARGIN = 24;
function benchTrim(n) {
  const keep = n + BENCH_TRIM_MARGIN;
  // カメラを bench の 最終位置 (benchPull) に 置いて 数える。
  // frame の ループが 毎フレーム 位置と 向を 決め直すので、here の 復元は
  // 念のため (投影の 取り合いは camera.updateMatrixWorld が する)。
  const p0 = camera.position.clone();
  const q0 = camera.quaternion.clone();
  const far0 = camera.far;
  camera.far = 400 * benchPull;
  camera.updateProjectionMatrix();
  camera.position.set(camTarget.x, 26 * benchPull, camTarget.z + 18 * benchPull);
  camera.lookAt(camTarget.x, 0, camTarget.z);
  camera.updateMatrixWorld(true);
  let count = 0;
  for (const o of objects) if (o.state !== 'gone' && onScreen(o)) count++;
  if (count > keep) {
    // 画面に 写っている bench の物だけを 遠い順に 外す
    // (写っていない物を 外しても 数えは 減らない)
    const order = benchTrimOrder(objects, S.holeX, S.holeZ, S.goalKind)
      .filter((c) => onScreen(c.o));
    for (const c of order) {
      if (count <= keep) break;
      const o = c.o;
      o.state = 'gone';
      scene.remove(o.group);
      instSync(o); // 面5: instance を 0 スケールにして消す
      grid.remove(o); // 格子からも外す (近い物の調べに入れない)
      setContactAt(o, o.x, o.z, 0); // 接地の影も消す (回28)
      count--;
    }
  }
  camera.position.copy(p0);
  camera.quaternion.copy(q0);
  camera.far = far0;
  camera.updateProjectionMatrix();
}

window.__game = { renderer, scene, camera, getState, debug: { bench } };
