// 雲間の灯台 - メイン (土台の回)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildWorld } from './world.js';
import { C } from './palette.js';
import { walkerGeometry, birdGeometry, slimeGeometry, golemGeometry, bossGeometry, gearGeometry, springGeometry, featherGeometry, mergeGeos } from './geo.js';
import { buildTowerMesh, buildGhostMesh, stoneTexture, glowBreath } from './towers.js';
import { normalFromTexture, roughNoiseTexture, canvasTex } from './textures.js';
import { initAudio, sfx, setListener, setFalls, toggleMute } from './audio.js';
import { updateMusic } from './music.js';

// ---- 状態 ----
const S = {
  phase: 'title', prevPhase: 'build',
  stage: 1, wave: 0, wavesInStage: 8,
  lives: 20, livesMax: 20, money: 150,
  selectedSlot: -1,
  armedType: 0, // 塔の板でマウスがかかえている塔の種目 (0 = かかえていない)
  kills: 0, leaked: 0, timeSec: 0, speed: 1,
  waveMoney: 0, waveKills: 0, // この波で稼いだお金と倒した数 (波くりあの知らせに使う・I05 4周目)
  lowWarned: false, // 命がわずか (25% 以下) になった時の一度だけの知らせ (I05 4周目)
  buildTimer: 0, introT: 0, tickSec: 0,
  toSpawn: 0, toSpawnBig: 0, toSpawnBird: 0, toSpawnSlime: 0, spawnedCount: 0, spawnT: 0, spawnGap: 0.75, waveHp: 30, waveSpeed: 2.1,
  invincible: false,
  enemyKinds: ['walker'],
};
// 塔 (type → 能力)。連針 (1) は安くて速く 1 体ずつ。爆発 (2) は遅くて強く、当たった所の周りにまとめて傷 (地上だけ)。
// 霜 (3) はまわりに霜の輪を放つ: 範囲内の地上の敵に小さい傷 + 足を遅くする (離れると戻る)。
// 雷導 (4) は光的な筋で 1 体から近くの敵へ次々に跳ねる (跳ねる数と距離は cfg)。硬い敵 (big) に強い (hardBonus)。
const TOWERS = {
  1: { name: '連針塔', cost: 50, range: 11, rate: 3.5, dmg: 12 },
  2: { name: '爆破塔', cost: 90, range: 13, rate: 0.55, dmg: 30, splash: 3.4, splashDmg: 18 },
  3: { name: '霜塔', cost: 70, range: 10, rate: 0.8, dmg: 3, slow: 0.5, slowTime: 1.6 },
  4: { name: '雷導塔', cost: 110, range: 12, rate: 0.9, dmg: 16, jumps: 3, jumpRange: 4.5, falloff: 0.75, hardBonus: 2.5 },
};
const KILL_MONEY = 10;
const WAVE_MONEY = 20;

// ---- ステージと波の表 (データ) ----
// 各ステージの波の構成を配列で持つ。startWave は表を読んで toSpawn / toSpawnSlime / toSpawnBird / toSpawnBig に入れる。
// 出現時の混ぜ方は spawnedCount で決める (4 体ごとに 1 体スライム・3 体ごとに 1 匹鳥・ゴーレムは最後に間隔 2 倍)。
// 体力と速さはステージごとの基準値から波ごとに上がる (hp = hpBase + wave × hpPer など)。
// 各波は note (波の名前) を持てる (I21 3周目): 予告パネルと波の始めの表示に出す。
// 数と出現の間隔は変えない (点検の «決まった入力» の計算 = 波 1〜2 の歩き手 7/10 は契約)。
// title は intro 画面の大きな表示名。ステージ 2 は別の舞台 (島 7・分岐道・空の道・置き場 13) が
// world.js で作られ、ステージが変わったら main.js の rebuildWorld が作り替える。
const STAGES = [
  {
    name: 'ステージ 1', title: '最初の光への道', wavesInStage: 8,
    hpBase: 22, hpPer: 7, speedBase: 2.0, speedPer: 0.12,
    // 前半 (波 1〜4) は歩き手のみ。後半 (波 5〜7) に鳥とスライムが混ざる。最後の波 (8) にゴーレム 1 体。
    // note は波の名前 (予告パネルと波の始めの表示に出す・数と出現の間隔には影響しない)。
    waves: [
      { walker: 7, note: 'はじめての歯車' },
      { walker: 10, note: '道の足音がふえる' },
      { walker: 13, note: '雲の門からの風' },
      { walker: 16, note: '道のほぼ満ち' },
      { walker: 19, slime: 6, bird: 2, note: '羽と雲の粒' },
      { walker: 22, slime: 8, bird: 4, note: '空の群れが育つ' },
      { walker: 25, slime: 10, bird: 6, note: '雲の海におおいかげ' },
      { walker: 28, slime: 12, bird: 8, golem: 1, note: '大地が動く' },
    ],
  },
  {
    name: 'ステージ 2', title: '分岐の雲の道', wavesInStage: 10,
    introSub: '道の真ん中で道が 2 つに分かれる ・ 両方の道を守れ',
    hpBase: 30, hpPer: 8, speedBase: 2.2, speedPer: 0.12,
    // ステージ 1 よりスライムとゴーレムが多い: スライムは波 1 から、ゴーレムは波 5 から
    // (1 波あたりの上限は SLIME_MAX / GOLEM_MAX の範囲に収める)。
    waves: [
      { walker: 10, slime: 2, note: '道が二つに分かれる' },
      { walker: 12, slime: 5, note: '両方の道が満ちる' },
      { walker: 14, slime: 8, bird: 2, note: '分岐の上を羽' },
      { walker: 16, slime: 10, bird: 3, note: '群れは遠回りをえらぶ' },
      { walker: 18, slime: 12, bird: 4, golem: 1, note: '大地も橋を渡る' },
      { walker: 20, slime: 14, bird: 5, golem: 1, note: '二つの道 ひとつの波' },
      { walker: 22, slime: 16, bird: 6, golem: 1, note: '雲がうすくなる' },
      { walker: 24, slime: 18, bird: 8, golem: 2, note: '重い物が連れる' },
      { walker: 26, slime: 20, bird: 10, golem: 2, note: '群れの最後' },
      { walker: 30, slime: 22, bird: 12, golem: 3, note: '灯台への道が満ちる' },
    ],
  },
  {
    name: 'ステージ 3', title: '雲の果ての灯台', wavesInStage: 10,
    hpBase: 44, hpPer: 14, speedBase: 2.45, speedPer: 0.15,
    bossHp: 12000, // ボスの波 (波 10 の後) の体力: ゼンマイの巨像
    // 島 8・長い道・空の道 2 本 (world.js の STAGE3)。空の色は夜明けの青と金。
    // 波 1 から敵が増え、ゴーレムは波 4 から (1 波の上限は SLIME_MAX / GOLEM_MAX の範囲に収める)。
    waves: [
      { walker: 14, slime: 4, bird: 2, note: '長い道のはじめ' },
      { walker: 16, slime: 6, bird: 3, note: '風が速くなる' },
      { walker: 18, slime: 8, bird: 4, note: '空と地が同時に' },
      { walker: 20, slime: 10, bird: 5, golem: 1, note: '大地が目ざめる' },
      { walker: 22, slime: 12, bird: 6, golem: 1, note: '長い道が満ちる' },
      { walker: 24, slime: 14, bird: 7, golem: 2, note: '空がおおわれる' },
      { walker: 26, slime: 16, bird: 8, golem: 2, note: '重い波' },
      { walker: 28, slime: 18, bird: 9, golem: 2, note: '群れの最後' },
      { walker: 30, slime: 20, bird: 10, golem: 3, note: 'すべてが同時に' },
      { walker: 34, slime: 22, bird: 12, golem: 3, note: '道は灯台でおわる' },
    ],
  },
];
function stageDef() { return STAGES[S.stage - 1]; }

// 段ごとの能力 (U で level 2〜3 へ)。範囲・強さ・撃つ速さが段ごとに上がる。
// cfg は塔ごとに持つ (共有の TOWERS は変えない)。雷導塔は段ごとに跳ねる数も +1。
function towerStats(type, level) {
  const c = TOWERS[type];
  const k = level - 1;
  const s = {
    ...c,
    range: c.range * (1 + 0.15 * k),
    rate: c.rate * (1 + 0.25 * k),
    dmg: c.dmg * (1 + 0.5 * k),
  };
  if (c.splash) { s.splash = c.splash * (1 + 0.12 * k); s.splashDmg = c.splashDmg * (1 + 0.5 * k); }
  if (c.jumps) s.jumps = c.jumps + k;
  // 霜の遅くする効果も段ごとに強くなる (I10 2周目): 速さはさらに下がり・持続も伸びる。
  // Lv1 0.50/1.6秒 → Lv2 0.44/1.9秒 → Lv3 0.38/2.2秒 (U する意味を霜塔にも持つ)。
  if (c.slow) { s.slow = c.slow - 0.06 * k; s.slowTime = c.slowTime + 0.3 * k; }
  return s;
}
// 強くする値段は段ごとに上がる (Lv2 = 塔の値段・Lv3 = 塔の値段 × 1.6)
function upgradeCost(t) { return Math.round(TOWERS[t.type].cost * (t.level === 1 ? 1 : 1.6)); }
// 準備の時間 (秒)。build へ戻る 3 経路と HUD の残り時間の帯で同じ数を読む。
const BUILD_TIME = 20;

// ---- three の準備 ----
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
// 影の種類 (回 141): この vendor の three (r187 系) では PCFSoftShadowMap は 廃止済みで
// (WebGLShadowMap が warn して PCFShadowMap に 落とす。vendor/three/three.module.js の
// 8944 行付近を確認)。PCFShadowMap の 方が shadow.radius ( vogel disk 5 tap の 広がり)
// が 効く ので、柔らかい 影は world.js の sunLight.shadow.radius で 出す (回 141)。
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();

// ---- 金属の映り込み (ART「質感」): RoomEnvironment → PMREM の環境 map ----
// environmentIntensity は低く (0.1): 夕焼けの雰囲気を保ちつつ、主に金属の映り込み用。
// 真鍮系の material は envMapIntensity を上げる (2.2〜2.8) で映り込みを読ませる。
// 照られた地面の輝度 (~0.6) はブルーム閾値 0.82 のまま残す (追加は ~0.1 程度)。
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const room = new RoomEnvironment();
  scene.environment = pmrem.fromScene(room, 0.04).texture;
  room.dispose();
  pmrem.dispose();
}
scene.environmentIntensity = 0.1;

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 1600);
const camTarget = new THREE.Vector3(-4, 1, -1);
// タイトル画面のカメラ (I35): 遊びより低い角度でゆっくり回る (島々・灯台・雲の海を後ろに見せる)。
// 遊びは camPitch 0.72 / camDist 52 (PLAY_CAM)。タイトルから始めるとなめらかに戻る。
const PLAY_CAM = { yaw: 0.4, pitch: 0.72, dist: 52 };
let camYaw = 0.4, camPitch = 0.42, camDist = 60;
// ホイールの目標距離 (I45 3周目): ホイールは camDistGoal を変え、camDist がなめらかに
// 近付ける (即ジャンプがなくなる)。いーずとボスの寄のあいだは goal を現在値に同期して
// 競合せせない (updateCamera 参照)。
let camDistGoal = 60;
let camEaseT = 0, camEaseDur = 1.6, camEaseFrom = null, camEaseTo = null;
// カメラのいーず (I45): camEaseDur 秒の smoothstep で yaw/pitch/dist/target を camEaseTo へ戻す。
// タイトルから遊びへの戻り (beginGame) と、ステージ替わり時の全体が見える位置への戻り
// (rebuildWorld) の両方から呼ぶ。いーず中もユーザーのホイールは効くが、いーずが終わると自由になる。
function startCamEase(to, dur) {
  camEaseFrom = { yaw: camYaw, pitch: camPitch, dist: camDist, target: camTarget.clone() };
  camEaseTo = to;
  camEaseDur = dur;
  camEaseT = dur;
}
// 「全体が見える」距離 (I45): 遊びの距離 (52) 以上を下限に、ステージの広さ (extent) から決める。
// ステージ 1 は従来通り 52・ステージ 3 (長い道) は ~75 まで寄る。ホイールの範囲 (18..95) に収める。
function fitCamDist() {
  return Math.max(PLAY_CAM.dist, Math.min(95, world.extent * 1.25));
}

let world = buildWorld(scene); // ステージが変わったら rebuildWorld が作り替える (空・海は共有)
setFalls(world.falls); // 滝の位置を audio.js へ (I29 3周目: 滝の環境音の駆動)

// I07 3 周目: composer のバッファに MSAA 4x を掛ける (WebGL2 のハードウェア resolve・
// 追加のシェーダーパス 0)。FXAA だけだと輪郭を «ぼかす» だけだが、MSAA は島・橋・塔の
// geometry の縁を正しく anti-alias する。SMAA (3 回の全画面パス) は fps の守り (55 以上)
// のため採らない。もし点検の fps が 55 を割ったら samples を 0 に戻す経路 (この 1 箇所)。
const composerSize = renderer.getDrawingBufferSize(new THREE.Vector2());
const composerRT = new THREE.WebGLRenderTarget(composerSize.x, composerSize.y, { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, composerRT);
composer.addPass(new RenderPass(scene, camera));
// 閾値 0.82 (リニア輝度): 照られた地面・空は ~0.6 以下に残し、光る物 (灯・灯室・輪・弾) だけ通す。
// I07 4 周目: 強さ 1.0→1.15・radius 0.75→0.85 (halo を一段広く明るいへ。 play のもやに
// 埋もれていた道の灯と塔の帯の光を読ませる)。閾値は据え置きで「光る物だけが光る」の線は
// 変えない。白飛び (235 以上 10% 未満) と明るさの平均 40 以上は点検で確認
// (直前の点検: play 白飛び 0.33%・平均 147.5 なので余裕は大きい)。
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 1.15, 0.85, 0.82);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// AA は MSAA (上のバッファ) + FXAA の 2 種 (ART は SMAA か FXAA)。FXAA は OutputPass の
// 後 = sRGB で効かせて残った階段をならす (1 パス)。SMAA は 3 パスで fps の守りが危ういため据え置き。
const fxaa = new FXAAPass();
composer.addPass(fxaa);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---- ゼンマイの歩き手 (InstancedMesh)。形は geo.js (歯車・ばね・板金・リベット) ----
const MAX_ENEMIES = 240;
const enemyGeo = walkerGeometry();
const enemyMat = new THREE.MeshStandardMaterial({ color: C.brass, metalness: 0.75, roughness: 0.35, envMapIntensity: 2.4 });
const enemyMesh = new THREE.InstancedMesh(enemyGeo, enemyMat, MAX_ENEMIES);
enemyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
enemyMesh.castShadow = true;
enemyMesh.count = 0;
for (let i = 0; i < MAX_ENEMIES; i++) enemyMesh.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(enemyMesh);

// ---- ゼンマイの鳥 (InstancedMesh)。道の上を高い所 flies。羽ばたきは頂点シェーダー (aWing + aPhase)。形は geo.js ----
const birdUniforms = { uTime: { value: 0 } };
const BIRD_MAX = 120;
const birdGeo = birdGeometry();
const birdPhase = new THREE.InstancedBufferAttribute(new Float32Array(BIRD_MAX), 1);
birdPhase.setUsage(THREE.DynamicDrawUsage);
birdGeo.setAttribute('aPhase', birdPhase);
const birdMat = new THREE.MeshStandardMaterial({ color: 0xd8a35c, metalness: 0.75, roughness: 0.35, envMapIntensity: 2.4 });
// 羽ばたき: aWing != 0 の頂点だけ、羽の根元を軸に z 軸 (進行軸) のまわりに回す。
// 左右は aWing の符号で逆向きに回る (両羽同時に上下する)。位相 aPhase はインスタンスごと (毎フレーム書き直す)。
birdMat.onBeforeCompile = (sh) => {
  sh.uniforms.uTime = birdUniforms.uTime;
  sh.vertexShader = 'attribute float aWing;\nattribute float aPhase;\nuniform float uTime;\n' + sh.vertexShader;
  sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>',
    `#include <beginnormal_vertex>
	if (aWing != 0.0) {
		float ang = sin(uTime * 13.0 + aPhase) * 0.85 * aWing;
		float cA = cos(ang), sA = sin(ang);
		float nx = objectNormal.x, ny = objectNormal.y;
		objectNormal.x = nx * cA - ny * sA;
		objectNormal.y = nx * sA + ny * cA;
	}`);
  sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>',
    `#include <begin_vertex>
	if (aWing != 0.0) {
		float ang = sin(uTime * 13.0 + aPhase) * 0.85 * aWing;
		float cA = cos(ang), sA = sin(ang);
		vec3 pivot = vec3(aWing * 0.13, 0.06, 0.0);
		vec3 rel = transformed - pivot;
		transformed.x = pivot.x + rel.x * cA - rel.y * sA;
		transformed.y = pivot.y + rel.x * sA + rel.y * cA;
	}`);
};
const birdMesh = new THREE.InstancedMesh(birdGeo, birdMat, BIRD_MAX);
birdMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
birdMesh.castShadow = false; // 影を落とす物を絞る (回 31): 鳥は高く飛ぶため影は道の小さな点で
// 読めず、影パスの描画ぶんだけ重い。歩き手・スライム・ゴーレム・ボスの影は残す。
birdMesh.count = 0;
for (let i = 0; i < BIRD_MAX; i++) birdMesh.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(birdMesh);

// ---- 雲のスライム (InstancedMesh)。雲の粒の集まりの形 (顔は付けない)。跳ねて進む・倒すと小さなスライム 2 つに分かれる。形は geo.js ----
const SLIME_MAX = 140;
const slimeGeo = slimeGeometry();
// 雲色 (桃雲を明るくした物) は頂点色で持つ (geo.js)。material の色は白のままにする。
// 金属ではなく柔らかな布雲の質感 (metalness 0・roughness 高い)。
const slimeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0, roughness: 0.85 });
const slimeMesh = new THREE.InstancedMesh(slimeGeo, slimeMat, SLIME_MAX);
slimeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
slimeMesh.castShadow = true;
slimeMesh.count = 0;
for (let i = 0; i < SLIME_MAX; i++) slimeMesh.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(slimeMesh);

// ---- 石のゴーレム (InstancedMesh)。鉄岩の岩片を積み上げた重い塊 (顔は付けない)。
// 遅い・硬い (速く撃つ塔の傷を減らす)・体力が多い。重く歩く + 頭の上に体力の帯。灯台に着くと命 -3。形は geo.js ----
const GOLEM_MAX = 12;
const golemGeo = golemGeometry();
// I31 3 周目: 石の法線模様 + roughness の揺らぎ (岩片の割れ目が光で読める)
const golemStoneTex = stoneTexture();
const golemMat = new THREE.MeshStandardMaterial({ vertexColors: true, map: golemStoneTex, normalMap: normalFromTexture(golemStoneTex, 0.8), normalScale: new THREE.Vector2(0.5, 0.5), roughnessMap: roughNoiseTexture(), roughness: 0.95, metalness: 0.02 });
const golemMesh = new THREE.InstancedMesh(golemGeo, golemMat, GOLEM_MAX);
golemMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
golemMesh.castShadow = true;
golemMesh.count = 0;
for (let i = 0; i < GOLEM_MAX; i++) golemMesh.setColorAt(i, new THREE.Color(1, 1, 1));
scene.add(golemMesh);

// ---- ゼンマイの巨像 (ステージ 3 ボスの波)。単一の大きい Mesh (インスタンスではない)。
// 形は geo.js (ばねの脚・肩の歯車・背のゼンマイの鍵)。胸の歯車は別の emissive mesh
// (炉橙 0.405 × 2.6 ≈ 1.05 > ブルーム閾値 0.82)。被弾は emissive で全体が明るく点滅する。----
const bossGeo = bossGeometry();
const bossMat = new THREE.MeshStandardMaterial({
  vertexColors: true, metalness: 0.75, roughness: 0.35, envMapIntensity: 2.4,
  emissive: new THREE.Color(0xff8a4a), emissiveIntensity: 0,
});
const bossMesh = new THREE.Mesh(bossGeo, bossMat);
bossMesh.castShadow = true;
bossMesh.visible = false;
scene.add(bossMesh);
const bossCoreMat = new THREE.MeshStandardMaterial({ color: 0x2a1c10, emissive: new THREE.Color(0xff8a4a), emissiveIntensity: 2.6 });
const bossCore = new THREE.Mesh(gearGeometry(0.26, 8, 0.09), bossCoreMat);
bossCore.rotation.x = Math.PI / 2; // 歯車の軸 (元は y) を z (胸の面) へ倒す
bossCore.position.set(0, 1.66, 0.62);
bossMesh.add(bossCore);
let boss = null; // ボスの敵参照 (居ない時 null)。体力の帯と勝利判定が読む。
// ボスの型 (回 26・回 72 で 3 つに): 蒸気 (塔をしばらく止める) ・ 呼び集め (小さな歩き手を呼ぶ)
// ・ 突進 (溜めてから道を走って速く進む) をくり返しで使う。
// towerStopT > 0 の間、塔は撃たない (見た目とメッセージは bossSteam が出す)。
let towerStopT = 0;
// ボスの技の光の包絡 (I42): steamGlowT / rageGlowT / chargeGlowT は 0 から 1.8 秒まで数え上がる
// (-1 = 非表示)。glowEnv は 0.4 秒で立ち → 1.4 秒かけて消す (点滅の決まりを守る)。
let steamGlowT = -1, rageGlowT = -1, chargeGlowT = -1;
function bossGlowEnv(t) {
  if (t < 0) return 0;
  const el = Math.min(t, 1.8);
  const rise = Math.min(1, el / 0.4);
  const fall = Math.max(0, Math.min(1, (1.8 - el) / 1.4));
  return rise * rise * (3 - 2 * rise) * fall * fall * (3 - 2 * fall);
}
// ボス出現時のカメラ (ART「ボスが出る時に寄る」): camZoomDur 秒かけて camDist を camZoomTo へ寄める。
// (I42 3周目: 長さを可変にした。ボスの出現 2 秒・勝ちの灯台 3 秒で共用する)
let camZoomT = 0, camZoomFrom = 0, camZoomTo = 0, camZoomDur = 2;
// カメラの注視 (I42): camTarget を滑らかに注視点へ動かす (ボスの門・勝時の灯台)。
let camFocusT = 0, camFocusDur = 1;
const camFocusFrom = new THREE.Vector3(), camFocusTo = new THREE.Vector3();
function focusCamera(to, dur) {
  camFocusFrom.copy(camTarget);
  camFocusTo.copy(to);
  camFocusT = dur;
  camFocusDur = dur;
}

// ---- 時間ずらしの効果 (I42 3周目): 衝撃の輪や花火を 0.3〜0.5 秒おきにずらして発火する ----
// 队列は { t, fn } の配列だけ (毎フレームの新しい object は作らない)。fn はプール
// (輪・火花・柱・煙) を使い回すので draw call は増えない。frame の pdt で進める
// (ポーズ中は止まる・F 2 倍と同じ速さ)。resetGame / rebuildWorld / startBossWave で消す。
const fxQueue = [];
function queueFx(delay, fn) { fxQueue.push({ t: delay, fn }); }
function updateFxQueue(dt) {
  for (let i = fxQueue.length - 1; i >= 0; i--) {
    const q = fxQueue[i];
    q.t -= dt;
    if (q.t <= 0) { fxQueue.splice(i, 1); q.fn(); }
  }
}
function clearFxQueue() { fxQueue.length = 0; }

// ---- 体力の帯 (ゴーレムの頭の上)。ビルボードの面 2 枚 (暗い地 + 左端を軸に減る充填)。
// 充填の色は体力比で 炉橙 (低い) → 苔緑 (多い)。depthTest を外して常に読めるようにする ----
const HPBAR_MAX = 12;
const hpBarBgGeo = new THREE.PlaneGeometry(1.16, 0.17);
const hpBarFillGeo = new THREE.PlaneGeometry(1.0, 0.09);
hpBarFillGeo.translate(0.5, 0, 0); // 左端を軸に scale.x で減らす
const hpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x241d18, transparent: true, opacity: 0.55, depthTest: false });
const HP_FULL = new THREE.Color(0x7fa860), HP_LOW = new THREE.Color(0xff8a4a);
const hpBars = [];
for (let i = 0; i < HPBAR_MAX; i++) {
  const group = new THREE.Group();
  const bg = new THREE.Mesh(hpBarBgGeo, hpBarBgMat);
  const fillMat = new THREE.MeshBasicMaterial({ color: 0x7fa860, depthTest: false });
  const fill = new THREE.Mesh(hpBarFillGeo, fillMat);
  fill.position.x = -0.5;
  fill.position.z = 0.01;
  bg.renderOrder = 20;
  fill.renderOrder = 21;
  group.add(bg, fill);
  group.visible = false;
  scene.add(group);
  hpBars.push({ group, fill, fillMat });
}

const enemies = []; // { d, hp, maxHp, speed, phase, flash, pos:Vector3, route }
const _p = new THREE.Vector3(), _dir = new THREE.Vector3();

// 敵の通る枝を選ぶ (ステージ 2 は分岐道 2 本・ステージ 1 は 1 本だけ)
function pickRoute() { return world.routeCount > 1 ? (Math.random() < 0.5 ? 0 : 1) : 0; }

// big: 大きいゼンマイの歩き手 (最後の波の大きい敵は回 17 から石のゴーレム spawnGolem に差し替え。この関数はそのまま残す)
// small: 小さな歩き手 (回 26 のボスの呼び集め用)。背が低い・速い・安い。
function spawnWalker(d = 0, hp = null, speed = null, big = false, small = false) {
  if (enemies.length >= MAX_ENEMIES) return;
  const baseHp = hp ?? S.waveHp;
  const baseSpeed = speed ?? S.waveSpeed;
  enemies.push({
    d,
    hp: big ? baseHp * 8 : baseHp,
    maxHp: big ? baseHp * 8 : baseHp,
    speed: big ? baseSpeed * 0.5 : baseSpeed,
    reward: big ? 30 : (small ? 8 : KILL_MONEY),
    leakDamage: big ? 3 : 1,
    scale: big ? 2.0 : (small ? 0.72 : 1),
    tint: big ? 0.7 : (small ? 0.92 : 1),
    big,
    air: false,
    route: pickRoute(), // 分岐道: どちらの枝を通るか (ステージ 1 は常に 0)
    slowT: 0, slowF: 1, // 霜塔の遅くする効果 (slowT > 0 の間 speed × slowF)
    phase: Math.random() * 7, flash: 0, dead: false,
    pos: new THREE.Vector3(),
  });
}

// bird: ゼンマイの鳥 (stage 1 の後半の波から)。道の上を高い所を飛ぶ・速い・体力は少ない。
// 爆破塔と霜塔は e.air を撃てない (連針塔と雷導塔は撃てる)。灯台に着くと命 -1。
function spawnBird(d = 0) {
  if (enemies.length >= MAX_ENEMIES) return;
  let birds = 0;
  for (const e of enemies) if (e.air) birds++;
  if (birds >= BIRD_MAX) return;
  enemies.push({
    d,
    hp: S.waveHp * 0.45,
    maxHp: S.waveHp * 0.45,
    speed: S.waveSpeed * 1.8,
    reward: 15,
    leakDamage: 1,
    scale: 1,
    tint: 1.15,
    big: false,
    air: true,
    route: 0,
    airPath: !!world.birdPath, // ステージ 2/3: 空の道 (高い曲線) を飛ぶ。ステージ 1: 道の上を flyH だけ高く
    airPathIdx: world.birdPaths ? Math.floor(Math.random() * world.birdPaths.length) : 0, // ステージ 3: 2 本のどちらか
    flyH: 4.2 + Math.random() * 1.3, // 道より高い所を飛ぶ (島の上を越える高さ)
    yaw: 0,
    slowT: 0, slowF: 1,
    phase: Math.random() * 7, flash: 0, dead: false,
    pos: new THREE.Vector3(),
  });
  if (!S.enemyKinds.includes('bird')) S.enemyKinds.push('bird');
}

// slime: 雲のスライム (stage 1 の波 3 から)。跳ねて進む。大きいのは倒すと小さなスライム 2 つに分かれる
// (小さいのは分れない)。雲の粒の集まりの形・顔は付けない。灯台に着くと命 -1 (分かれては出ない)。
function spawnSlime(d = 0, small = false, hp = null, route = null) {
  if (enemies.length >= MAX_ENEMIES) return;
  let slimes = 0;
  for (const e of enemies) if (e.slime) slimes++;
  if (slimes >= SLIME_MAX) return;
  const baseHp = hp ?? S.waveHp * (small ? 0.45 : 1.25);
  enemies.push({
    d,
    hp: baseHp,
    maxHp: baseHp,
    speed: S.waveSpeed * (small ? 1.15 : 0.8),
    reward: small ? 4 : 12,
    leakDamage: 1,
    scale: small ? 0.55 : 1,
    tint: 0.93 + Math.random() * 0.14, // 個体ごとの色の微差 (雲は同じ粒でない・見た目のみ)
    born: 0,   // 出現のポップイン (0→1 ・ 0.25 秒でスケールが育つ・見た目のみ)
    side: Math.random() < 0.5 ? -1 : 1, // 空中の傾き (roll) の向き (個体ごと・見た目のみ)
    big: false,
    air: false,
    slime: true,
    route: route ?? pickRoute(), // 分かれた小的なスライムは親と同じ枝を通る (route が渡された時)
    split: !small, // 大きいスライムは倒すと 2 つに分かれる (小さいのは分れない)
    hopT: Math.random(), // 跳ねの位相 (0〜1・updateGame で進む)
    hopRate: small ? 2.3 : 1.5, // 1 秒あたりの跳ねの数
    hopH: small ? 0.5 : 0.9,   // 跳ねの高さ
    slowT: 0, slowF: 1,
    phase: Math.random() * 7, flash: 0, dead: false,
    pos: new THREE.Vector3(),
  });
  if (!S.enemyKinds.includes('slime')) S.enemyKinds.push('slime');
}

// golem: 石のゴーレム (ステージ 1 の最後の波に 1 体 = 大きい敵の正体)。
// 遅い・硬い (速く撃つ塔 = 連針塔の直撃傷を半減)・体力が多い。灯台に着くと命 -3。雷導塔の hardBonus も効く (big)。
function spawnGolem(d = 0) {
  if (enemies.length >= MAX_ENEMIES) return;
  let golems = 0;
  for (const e of enemies) if (e.golem) golems++;
  if (golems >= GOLEM_MAX) return;
  enemies.push({
    d,
    hp: S.waveHp * 12,
    maxHp: S.waveHp * 12,
    speed: S.waveSpeed * 0.42,
    reward: 40,
    leakDamage: 3,
    scale: 1.7,
    tint: 1,
    big: true,   // 雷導塔の hardBonus が効く (硬い敵)
    hard: true,  // 速く撃つ塔 (連針塔) の傷を減らす
    golem: true,
    air: false,
    route: pickRoute(), // 分岐道: どちらの枝を通るか
    slowT: 0, slowF: 1,
    phase: Math.random() * 7, flash: 0, dead: false,
    pos: new THREE.Vector3(),
  });
  if (!S.enemyKinds.includes('golem')) S.enemyKinds.push('golem');
}

// boss: ゼンマイの巨像 (ステージ 3・波 10 の後)。道をゆっくり歩く板金と歯車の大きな塊。
// 硬い (速く撃つ塔の傷を半減)・体力が多い・雷導塔の hardBonus も効く (big)。
// 灯台に着くと命は全部なくなる (RULES)。倒すと勝利。
function spawnBoss() {
  const st = stageDef();
  const hp = st.bossHp || 12000;
  boss = {
    d: 0,
    hp, maxHp: hp,
    speed: 1.15,
    reward: 300,
    leakDamage: 0, // ボスの漏れは命が全部 (着地判定で別処理)
    scale: 1.35,
    tint: 1,
    big: true,
    hard: true,
    boss: true,
    air: false,
    route: 0,
    slowT: 0, slowF: 1,
    phase: Math.random() * 7, flash: 0, dead: false,
    pos: new THREE.Vector3(),
    // 型の状態 (回 26): patternT が 0 になると次の型を使う (蒸気 → 呼び集め → 突進の 3 巡・回 72)。
    // rage は体力半分未満で true になり、型が速く・強くなる (見えた目も変わる)。
    patternT: 3.0, patternIdx: 0, rage: false,
    // 体力残量による段階的な強さ (回 118): 体力 75% を切ると 1 度だけ過圧 (蒸気が太くなる)。
    // そのあとも锅炉が傷ついて蒸気が永続的に +0.5 秒太くなる (bossSteam が surge75 を読む)。
    surge75: false,
    // 突進の状態 (回 72): windT = 溜め (停止してかがむ) ・ chargeT = 突進の残り秒数
    // ・ dashT = 溜めの後に走る秒数 ・ chargeMul = 突進中の速さ倍率。
    windT: 0, chargeT: 0, dashT: 0, chargeMul: 1,
    // 出現 (I42): 門からゆっくり育つ (0 → 1.1 秒で 1)。見た目のスケールにだけ使う。
    appearT: 0,
    // 着地の衝撃 (I42 3周目): 出現 (育ち) が終わった瞬間に 1 回だけ出す。
    stepDone: false,
  };
  enemies.push(boss);
  if (!S.enemyKinds.includes('boss')) S.enemyKinds.push('boss');
}

// 型の 1: 蒸気放出 — 全塔をしばらく止める (RULES「塔をしばらく止める」)。
// 薄い蒸気の輪 + 煙 + メッセージ + 体力の帯下の表示 (updateHUD の bossnote)。
function bossSteam() {
  // 回 118: 過圧 (体力 75% 以下) あとは锅炉が傷ついて蒸気が少し太い (+0.5 秒)
  towerStopT = (boss.rage ? 3.5 : 2.5) + (boss.surge75 ? 0.5 : 0);
  steamGlowT = 0; // 胸の歯車と地がゆっくり明るくなる (0.4 秒で立ち・I42)
  _tv.copy(boss.pos); _tv.y += 1.2;
  ringSpawn(_tv, 9, 1.35, 1.45, 1.55); // 薄い蒸気の輪 (白桃寄り・ブルーム閾値を超えない量)
  ringSpawn(_tv, 13, 1.3, 1.4, 1.5);   // もう一圈、広い蒸気の輪 (I42)
  smokeSpawn(_tv, 8);                  // 蒸気を多く (I42)
  pillarSpawn(_tv, 1.5, 1.25, 1.15);  // 蒸気の柔らかな光の柱 (プール使い回し・I42)
  fxSparks(_tv, 10);
  // ずれた第二波 (I42 3周目): 0.45 秒後にもう一圈広い蒸気の輪が追いつく
  // (「蒸気が広がって去る」が 2 段で読める・プール使い回し)
  queueFx(0.45, () => {
    if (!boss || boss.dead) return;
    _tv.copy(boss.pos); _tv.y += 1.2;
    ringSpawn(_tv, 16, 1.3, 1.4, 1.5); // 一番広い蒸気の輪
    smokeSpawn(_tv, 6);
  });
  showMsg('巨像が蒸気を放出！ 塔はしばらく止まる…');
}
// 型の 1b: 锅炉過圧 (回 118・体力残量による段階的な強さ) — 体力 75% 未満で 1 度だけ使う。
// 普段より太い蒸気が 1 度だけ爆ぜる (塔止め +1.5 秒・広い輪・多い煙・光の柱)。
// 通常と暴走 (体力半分) の途中に一段挟み、「だんだん強くなる」を読めるようにする。
// あとは锅炉が傷ついて以降の蒸気が永続的に +0.5 秒太くなる (bossSteam の surge75)。
function bossSurge() {
  towerStopT += 1.5;
  steamGlowT = 0; // 胸の歯車と地がゆっくり明るくなる (蒸気と同じ包絡)
  _tv.copy(boss.pos); _tv.y += 1.2;
  ringSpawn(_tv, 16, 1.35, 1.45, 1.55); // 太い蒸気の輪 (白桃寄り・普段より広い)
  ringSpawn(_tv, 11, 1.3, 1.4, 1.5);   // もう一圈
  ringSpawn(_tv, 7, 2.2, 1.15, 0.6);   // 内側の炉橙の輪 (過圧の核が読める・ブルーム閾値を超える)
  smokeSpawn(_tv, 14);                 // 蒸気を多く
  pillarSpawn(_tv, 1.5, 1.25, 1.15);   // 蒸気の柔らかな光の柱 (プール使い回し)
  fxSparks(_tv, 16);
  sfx.bossSurge(); // 蒸気が爆ぜる低いドスン + 蒸気の音 (audio.js・声数の上限を無視)
  showMsg('巨像の锅炉が過圧！ 蒸気が爆ぜる！');
}
// 型の 2: 呼び集め — ボスのまわりに小さなゼンマイの歩き手を呼ぶ (RULES「小さな敵を呼ぶ」)。
// 暴走中 (rage) は 3 匹 → 5 匹。体力は waveHp の 55%・速い・安い (reward 8)。
function bossSummon() {
  const n = boss.rage ? 5 : 3;
  for (let i = 0; i < n; i++) {
    const d = Math.max(0.5, boss.d - 1.5 - i * 1.2); // ボスの少し後ろに出る (前に出ると灯台へ直行)
    spawnWalker(d, S.waveHp * 0.55, S.waveSpeed * 1.1, false, true);
    // 出現の光 (I42 3周目): 呼ばれた 1 体ごとに薄い炉橙の輪と小さな火花
    // (「どこから呼ばれたか」が 1体ずつ読める・プール使い回し)
    world.sample(d, _tv, _bv, 0);
    _tv.y += 0.3;
    ringSpawn(_tv, 1.5, 1.6, 1.0, 0.6, 0.45);
    fxSparks(_tv, 3);
  }
  _tv.copy(boss.pos); _tv.y += 1.0;
  fxSparks(_tv, 14);
  ringSpawn(_tv, 4, 2.2, 1.15, 0.6); // 炉橙の輪 (ブルーム閾値 0.82 を超える)
  ringSpawn(_tv, 7, 2.0, 1.05, 0.55); // もう一圈の炉橙の輪 (I42)
  pillarSpawn(_tv, 2.2, 1.15, 0.6);   // 炉橙の光の柱 (プール使い回し・I42)
  showMsg(`巨像が仲間を呼んだ！ (小さな歩き手 ×${n})`);
}
// 型の 3: 突進 (回 72) — 短い溜めのあと、道を走って灯台へ近づく。
// 溜め (0.55 秒): 止まってかがみ、胸の歯車が光る («次は突進» が読める)。移動は ×0。
// 突進: 速さ ×3.0 (暴走中は ×3.4・dashT も長い)。足元の埃と煙が後ろに散る。
function bossCharge() {
  boss.windT = 0.55;
  boss.dashT = boss.rage ? 2.0 : 1.5;
  boss.chargeMul = boss.rage ? 3.4 : 3.0;
  chargeGlowT = 0; // 胸の歯車の包絡 (蒸気と同じ流儀・I42)
  _tv.copy(boss.pos); _tv.y += 0.5;
  ringSpawn(_tv, 5, 1.5, 1.15, 0.5);  // 溜めの埃の輪 (薄い・ブルーム閾値を超えない量)
  fxSparks(_tv, 6);
  // 突進の進路警告 (I42 3周目): 道の先のほうへ薄い炉橙の輪の連鎖が灯る
  // (「どこへ突進するか」が 溜めの 0.55 秒のあいだ読める・道の上なので外れない)
  for (let i = 1; i <= 3; i++) {
    world.sample(Math.min(world.pathLenFor(boss.route) - 0.5, boss.d + i * 3.2), _tv, _bv, boss.route);
    _tv.y += 0.15;
    ringSpawn(_tv, 1.2 + i * 0.5, 1.4, 0.9, 0.5, 0.55);
  }
  showMsg('巨像が力を溜めている…');
}
// 突進の状態進め (updateGame のボスのブロックから毎フレーム呼ぶ): 溜め → 突進 → 足元の埃。
function updateBossCharge(dt) {
  if (boss.windT > 0) {
    boss.windT -= dt;
    if (boss.windT <= 0) {
      boss.windT = 0;
      boss.chargeT = boss.dashT; // 突進の開始
      _tv.copy(boss.pos); _tv.y += 0.4;
      ringSpawn(_tv, 6, 2.0, 1.2, 0.55); // 炉橙の輪 (ブルーム閾値 0.82 を超える)
      smokeSpawn(_tv, 5);
      fxSparks(_tv, 10);
      sfx.bossCharge(); // 突進の低いドスン (audio.js・声数の上限を無視)
      showMsg('巨像が突進した！');
    }
  } else if (boss.chargeT > 0) {
    boss.chargeT -= dt;
    // 足元の埃と煙 (プールの使い回し・道と敵を隠さない量)
    if (Math.random() < dt * 7) {
      _tv.copy(boss.pos); _tv.y += 0.25;
      smokeSpawn(_tv, 2);
      if (Math.random() < 0.4) ringSpawn(_tv, 3.2, 1.2, 1.0, 0.4);
    }
  }
}

// ---- ボスの撃破列 (回 118): 連鎖爆発を 2.4 秒かけて分散して見せる ----
// 勝利のオーバーレイは半透明 (radial-gradient の alpha 0.25〜0.55) なので背景の場面が見え、
// 粒 (updateFx など) は勝利フェーズでも動き続ける (frame の pdt)。爆発をずらして並べると
// 「倒れた瞬間」が派手になる (NOTES「倒れ方の更なる派手さ」)。
// プールは全部使い回し (爆発・輪・柱・歯車・ばね)。resetGame / rebuildWorld / startBossWave で消す。
let bossDeathFx = null;
const BOSS_DEATH_STAGES = [0, 0.4, 0.8, 1.2, 1.6, 2.0];
function startBossDeathFx(pos) {
  bossDeathFx = { t: 0, stage: 0, pos: pos.clone() };
}
function updateBossDeathFx(dt) {
  const f = bossDeathFx;
  if (!f) return;
  f.t += dt;
  while (f.stage < BOSS_DEATH_STAGES.length && f.t >= BOSS_DEATH_STAGES[f.stage]) {
    const k = f.stage;
    _tv.copy(f.pos); _tv.y += 0.6 + k * 0.3; // 段ごとに上へ (胴から頭へ爆発が這い上がる)
    if (k === 0) {
      fxExplosion(f.pos, 3.2);
      ringSpawn(_tv, 9, 2.2, 1.15, 0.6); // 炉橙の衝撃波の輪 (ブルーム閾値を超える)
      fxSparks(_tv, 14);
    } else if (k === 1) {
      fxExplosion(_tv, 2.6);
      burst(f.pos, 10); // 歯車が散り始める
    } else if (k === 2) {
      fxExplosion(f.pos, 3.0);
      ringSpawn(_tv, 12, 1.5, 0.7, 0.36, 0.62); // 広い暗い外輪
      smokeSpawn(_tv, 6);
    } else if (k === 3) {
      fxExplosion(_tv, 2.4);
      burstSprings(f.pos, 8); // ばねが散る
      fxSparks(_tv, 10);
    } else if (k === 4) {
      fxExplosion(f.pos, 3.4);
      ringSpawn(_tv, 10, 2.2, 1.15, 0.6);
      pillarSpawn(_tv, 2.2, 1.15, 0.6); // 炉橙の光の柱
    } else {
      // 締め: 一番大きい爆発 + 輪 2 つ + 光の柱 + 残りの歯車
      fxExplosion(f.pos, 4.2);
      ringSpawn(_tv, 14, 2.2, 1.15, 0.6);
      ringSpawn(_tv, 18, 1.5, 0.7, 0.36, 0.62);
      pillarSpawn(_tv, 2.6, 1.2, 0.65);
      burst(f.pos, 14);
      fxSparks(_tv, 18);
    }
    f.stage++;
  }
  if (f.stage >= BOSS_DEATH_STAGES.length) bossDeathFx = null;
}

// 跳ねの形: 周期 k (0〜1) の SLIME_AIR までが空中 (sin の弧 + 伸び)、残りが接地 (着地のつぶれ)。
const SLIME_AIR = 0.62;
function slimeHop(e) {
  const k = e.hopT - Math.floor(e.hopT);
  if (k < SLIME_AIR) {
    const p = k / SLIME_AIR;
    const s = Math.sin(Math.PI * p);
    return { y: s * e.hopH, sy: 1 + 0.2 * s, sxz: 1 - 0.1 * s, air: true, p };
  }
  const p = (k - SLIME_AIR) / (1 - SLIME_AIR);
  const sq = p < 0.5 ? Math.sin(Math.PI * p * 2) : 0; // 着地の瞬間だけつぶれる
  // 跳ねる前の予備 (anticipation): 接地の最後の 30% で少しつぶして溜める
  const ant = p > 0.7 ? (p - 0.7) / 0.3 : 0;
  return { y: 0, sy: 1 - 0.24 * sq - 0.12 * ant * ant, sxz: 1 + 0.16 * sq + 0.08 * ant * ant, air: false, p };
}

// ---- 散り物 (歯車・ばね・羽・石のかけら) を数を決めて使い回す ----
// ゼンマイの敵は歯車とばね、鳥は羽と歯車、ゴーレムは石のかけらが散る (ART「倒した時」)。
// 4 種とも固定容量の InstancedMesh 1 個ずつ + 共有のプール 1 つ (使い回し・新しい物を作らない)。
const partGeo = new THREE.TorusGeometry(0.12, 0.045, 6, 10); // 歯車 (輪)
const springGeo = springGeometry(0.055, 0.22, 3, 0.018);     // ばね (小型)
const featherGeo = featherGeometry(0.34, 0.12, 0.022);       // 薄い板金の羽
const stoneGeo = new THREE.DodecahedronGeometry(0.11, 0);    // 石のかけら (多面体)
const partMat = new THREE.MeshStandardMaterial({ color: C.brass, metalness: 0.7, roughness: 0.4, envMapIntensity: 2.2 });
const featherMat = new THREE.MeshStandardMaterial({ color: 0xe9c9a2, metalness: 0.45, roughness: 0.5, side: THREE.DoubleSide, envMapIntensity: 1.6 });
const stoneMat = new THREE.MeshStandardMaterial({ color: 0x8a7a6a, metalness: 0.02, roughness: 0.95, flatShading: true });
const PART_MAX = 240;
function makePartMesh(geo, mat, shadow) {
  const m = new THREE.InstancedMesh(geo, mat, PART_MAX);
  m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  m.castShadow = shadow;
  m.frustumCulled = false;
  m.count = 0;
  scene.add(m);
  return m;
}
const partMesh = makePartMesh(partGeo, partMat, false);        // 歯車 (影は付けない: 散り物は短く小さな物)
const springMesh = makePartMesh(springGeo, partMat, false);    // ばね (真鍮を共有・影は付けない)
const featherMesh = makePartMesh(featherGeo, featherMat, false); // 羽 (薄いので影は付けない)
const stoneMesh = makePartMesh(stoneGeo, stoneMat, false);     // 石のかけら (影は付けない: 散りの影は読めない)
const parts = []; // { alive, life, maxLife, kind, size, rx..rz, sx..sz, sway, phase, gy, pos, vel }
for (let i = 0; i < PART_MAX; i++) {
  parts.push({ alive: false, life: 0, maxLife: 1, kind: 'gear', size: 1, rx: 0, ry: 0, rz: 0, sx: 0, sy: 0, sz: 0, sway: 0, phase: 0, gy: -Infinity, rest: false, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
}
let partCursor = 0;
function partSpawn(kind, pos, setup) {
  const p = parts[partCursor];
  partCursor = (partCursor + 1) % PART_MAX; // プールがいっぱいでも古い物から上書き
  p.alive = true;
  p.kind = kind;
  p.pos.copy(pos);
  p.vel.set(0, 0, 0);
  p.rx = Math.random() * 6.28; p.ry = Math.random() * 6.28; p.rz = Math.random() * 6.28;
  p.sx = 0; p.sy = 0; p.sz = 0;
  p.sway = 0; p.phase = Math.random() * 6.28;
  p.gy = -Infinity; p.size = 1; p.rest = false;
  setup(p);
  p.life = p.maxLife;
}
// 歯車 (ゼンマイの敵の散り物)。gy (地面の高さ) を渡すと道の上に一度はねて座る
// (I26 3周目: 前は地面を突き抜けて消えていた。「散る」が「道に散る」になる)。
// up: 上への初速の倍率 (鳥の歯車は高く飛ばない — 落ちる先が道なので)
function burst(pos, n = 6, gy = null, life = 0.7, up = 1) {
  for (let i = 0; i < n; i++) partSpawn('gear', pos, p => {
    p.maxLife = life;
    p.vel.set((Math.random() - 0.5) * 4, (2.5 + Math.random() * 3) * up, (Math.random() - 0.5) * 4);
    p.sx = (Math.random() - 0.5) * 10; p.sy = (Math.random() - 0.5) * 10; p.sz = (Math.random() - 0.5) * 12;
    if (gy !== null) p.gy = gy;
  });
}
// ばね (ゼンマイの敵は歯車とばねが散る)。gy / life は burst と同じ (I26 3周目)
function burstSprings(pos, n = 3, gy = null, life = 0.85) {
  for (let i = 0; i < n; i++) partSpawn('spring', pos, p => {
    p.maxLife = life;
    p.vel.set((Math.random() - 0.5) * 3.4, 2.8 + Math.random() * 3, (Math.random() - 0.5) * 3.4);
    p.sx = (Math.random() - 0.5) * 16; p.sy = (Math.random() - 0.5) * 16; p.sz = (Math.random() - 0.5) * 16;
    if (gy !== null) p.gy = gy;
  });
}
// 羽 (ゼンマイの鳥は羽根と歯車が落ちる)。ゆっくり落ち + 横に揺れる (舞い降りる)
function burstFeathers(pos, n = 6) {
  for (let i = 0; i < n; i++) partSpawn('feather', pos, p => {
    p.maxLife = 1.9;
    p.size = 0.8 + Math.random() * 0.5;
    p.vel.set((Math.random() - 0.5) * 2.2, 0.6 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2);
    p.sx = (Math.random() - 0.5) * 2.4; p.sy = 0.8 + Math.random() * 1.6; p.sz = (Math.random() - 0.5) * 2.4;
  });
}
// 石のかけら (ゴーレムは石が割れて落ちる)。重力で落下し、地面 (gy) で一度はねる
function burstStones(pos, n = 10, gy = null, scale = 1) {
  for (let i = 0; i < n; i++) partSpawn('stone', pos, p => {
    p.maxLife = 1.15;
    p.size = (0.7 + Math.random() * 0.7) * scale;
    const a = Math.random() * Math.PI * 2, sp = 1.2 + Math.random() * 2.6;
    p.vel.set(Math.cos(a) * sp, 1.6 + Math.random() * 2.8, Math.sin(a) * sp);
    p.sx = (Math.random() - 0.5) * 9; p.sy = (Math.random() - 0.5) * 9; p.sz = (Math.random() - 0.5) * 9;
    if (gy !== null) p.gy = gy;
  });
}
// 金属の散り物 (歯車・ばね) は地面 (gy) で一度はねて座る (I26 3周目)。
// 石は updateParts の stone 分岐が自分のはね方を持つ (重さの違いを読ませるため分ける)。
function partBounce(p, rest) {
  if (p.gy > -Infinity && p.pos.y <= p.gy && p.vel.y < 0) {
    p.pos.y = p.gy;
    p.vel.y = -p.vel.y * rest;
    p.vel.x *= 0.65; p.vel.z *= 0.65;
    p.sx *= 0.55; p.sy *= 0.55; p.sz *= 0.55;
    if (p.vel.y < 1.2) {
      p.vel.set(0, 0, 0);
      p.sx = 0; p.sy = 0; p.sz = 0;
      p.pos.y = p.gy + 0.03 * p.size; // 地面に座る (半埋まりにしない)
      p.rest = true;
    }
  }
}
function updateParts(dt) {
  let ng = 0, ns = 0, nf = 0, nst = 0;
  for (const p of parts) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    const k = p.life / p.maxLife;
    if (p.kind === 'feather') {
      // 羽: 終端速度までゆっくり落下 + 横に揺れる (舞い降りる)
      p.vel.y = Math.max(p.vel.y - 2.4 * dt, -1.05);
      p.sway += dt;
      p.pos.x += Math.sin(p.sway * 3.1 + p.phase) * 0.6 * dt;
      p.pos.z += Math.cos(p.sway * 2.3 + p.phase) * 0.45 * dt;
    } else if (p.kind === 'stone') {
      p.vel.y -= 9.8 * dt;
    } else if (p.kind === 'spring') {
      p.vel.y -= 5.6 * dt;
    } else {
      p.vel.y -= 9.8 * dt * 0.7; // 歯車 (従来と同じ重力)
    }
    p.pos.addScaledVector(p.vel, dt);
    // 地面: 金属は一度はねて座る (partBounce)・石は自分のはね方。
    // 位置を進めた«後»で見る (1 フレーム地面を突き抜けない・I26 3周目)。
    if (p.kind === 'stone') {
      if (p.gy > -Infinity && p.pos.y <= p.gy && p.vel.y < 0) {
        p.pos.y = p.gy;
        p.vel.y = -p.vel.y * 0.36; // 一度はねる
        p.vel.x *= 0.6; p.vel.z *= 0.6;
        p.sx *= 0.5; p.sy *= 0.5; p.sz *= 0.5;
        if (p.vel.y < 1.0) { p.vel.y = 0; p.vel.x *= 0.75; p.vel.z *= 0.75; p.sx = 0; p.sy = 0; p.sz = 0; p.rest = true; } // 座って止まる
      }
    } else if (p.kind === 'spring') partBounce(p, 0.5); // ばねはよくはねる
    else if (p.kind === 'gear') partBounce(p, 0.42);
    p.rx += p.sx * dt; p.ry += p.sy * dt; p.rz += p.sz * dt;
    // 寿命の終わりに小さくなって消える。地面に座った物 (rest) は最後までそのまま座って
    // 最後の 35% で溶ける (座ったまま消えると「落ちた」が読める)。空中の物は従来通り。
    let fade;
    if (p.rest) fade = Math.min(1, k / 0.35);
    else if (p.kind === 'gear' || p.kind === 'spring') fade = Math.max(0.05, k);
    else fade = Math.min(1, k / 0.3);
    _e.set(p.rx, p.ry, p.rz);
    _q.setFromEuler(_e);
    _s.setScalar(Math.max(0.001, p.size * fade));
    _m.compose(p.pos, _q, _s);
    if (p.kind === 'gear') partMesh.setMatrixAt(ng++, _m);
    else if (p.kind === 'spring') springMesh.setMatrixAt(ns++, _m);
    else if (p.kind === 'feather') featherMesh.setMatrixAt(nf++, _m);
    else stoneMesh.setMatrixAt(nst++, _m);
  }
  partMesh.count = ng; springMesh.count = ns; featherMesh.count = nf; stoneMesh.count = nst;
  partMesh.instanceMatrix.needsUpdate = true;
  springMesh.instanceMatrix.needsUpdate = true;
  featherMesh.instanceMatrix.needsUpdate = true;
  stoneMesh.instanceMatrix.needsUpdate = true;
}

// ---- 光の粒 (口の光・弾の軌跡・火花) を数を決めて使い回す ----
const FX_MAX = 512;
function makeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.4, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const fxMat = new THREE.MeshBasicMaterial({
  map: makeGlowTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide,
});
const fxMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), fxMat, FX_MAX);
fxMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
fxMesh.frustumCulled = false;
fxMesh.renderOrder = 5;
fxMesh.count = 0;
for (let i = 0; i < FX_MAX; i++) fxMesh.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(fxMesh);
const fxPool = []; // { alive, life, maxLife, size0, size1, grav, r,g,b, pos, vel }
for (let i = 0; i < FX_MAX; i++) {
  fxPool.push({ alive: false, life: 0, maxLife: 1, size0: 1, size1: 0, grav: 0, r: 1, g: 1, b: 1, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
}
// ---- 霜の雾のオーラ (I10 4 周目): 遅くなった敵に «残り続ける» 印 ----
// fxFrostMark / 足跡 / 霧の粒は 一瞬の物 だが、オーラは slowT > 0 の間 敵に 跟着する
// (ビルボードの 淡い青の 面)。遠くから «この 敵は 遅くなっている» が 読める。
// 固定容量 (64) の InstancedMesh を 使い回す。超えた 分は 粒と 色で 示す (新しい object は 作らない)。
const AURA_MAX = 64;
const auraMat = new THREE.MeshBasicMaterial({
  map: makeGlowTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide,
});
const auraMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), auraMat, AURA_MAX);
auraMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
auraMesh.frustumCulled = false;
auraMesh.renderOrder = 4;
auraMesh.count = 0;
for (let i = 0; i < AURA_MAX; i++) auraMesh.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(auraMesh);
let fxCursor = 0;
const _tv = new THREE.Vector3();
const _tv2 = new THREE.Vector3();
const _bv = new THREE.Vector3(); // ボスの爆発用 (killEnemy と共用の一時変数を壊さないように分ける)
function fxSpawn(o) {
  const p = fxPool[fxCursor];
  fxCursor = (fxCursor + 1) % FX_MAX;
  p.alive = true;
  p.life = p.maxLife = o.life;
  p.size0 = o.size0;
  p.size1 = o.size1 ?? 0;
  p.grav = o.grav ?? 0;
  p.r = o.r; p.g = o.g; p.b = o.b;
  p.pos.copy(o.pos);
  if (o.vel) p.vel.copy(o.vel); else p.vel.set(0, 0, 0);
}
// 当たった所の火花 (はねて落ちて消える)。
// dir (進む向き) を渡すと主にその方向へはねる (「当たった」と読める)。渡さないと全方向。
// 最初に当たり面の明るい核 (很短い 1 粒) を置く (I06 2周目)。
function fxSparks(pos, n = 8, dir) {
  fxSpawn({ life: 0.09, size0: 0.85, size1: 0.2, r: 1, g: 0.92, b: 0.72, pos });
  for (let i = 0; i < n; i++) {
    // pos と別の一時ベクトルを使う (pos を書き換えると位置と速度が同じ物になる)
    _tv2.set((Math.random() - 0.5) * 6, 1.5 + Math.random() * 4, (Math.random() - 0.5) * 6);
    if (dir) _tv2.addScaledVector(dir, 2.5 + Math.random() * 3.5);
    const warm = Math.random();
    fxSpawn({ life: 0.3 + Math.random() * 0.2, size0: 0.4, size1: 0.02, grav: 9, r: 1, g: 0.6 + warm * 0.3, b: 0.3 + warm * 0.4, pos, vel: _tv2 });
  }
}
// お金が増える時の小さな光の印: 倒した所 (或将た所) から小さな炉橙の光が 2 つ立ちのぼる。
// FX プールの使い回し (新しい物を作らない)。小さいので道や敵は隠さない。
// I26 3周目: 四角の星のフラッシュ (口の星と同じ flash プールの使い回し) を 1 つ足して
// 「光る」だけでなく「はじける」を読ませる。reward が大きい物ほど星も少し大きい。
function fxMoneyMark(pos, reward = 10) {
  const s = 0.7 + Math.min(0.5, (reward || 10) / 80);
  flashSpawn({ life: 0.13, size0: s, size1: 0.12, r: 1, g: 0.8, b: 0.45, pos });
  for (let i = 0; i < 2; i++) {
    _tv2.set((Math.random() - 0.5) * 0.7, 1.0 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7);
    fxSpawn({ life: 0.45 + i * 0.15, size0: 0.4, size1: 0.04, r: 1, g: 0.8, b: 0.42, pos, vel: _tv2 });
  }
}
// スライムが倒れた時: 雲の粒になって散る (ART「スライムは雲の粒になって散る」)。白桃の粒 + 薄い桃の輪。
// I26 3周目: 粒は «落ちて消える» でなく «立ちのぼって広がる» (雲は重て落ちない)。
// grav を負 (上へ)・size1 を size0 より大きく (広がる)・寿命を少し延ばす。
// 上にさらにゆっくり立ちのぼる粒 3 つを足して «雲» の余韻を読ませる。
function fxCloudBurst(pos, scale = 1) {
  const n = Math.round(8 * scale) + 4;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.9 + Math.random() * 1.6;
    _tv2.set(Math.cos(a) * sp, 0.7 + Math.random() * 1.1, Math.sin(a) * sp);
    const s0 = (0.4 + Math.random() * 0.28) * scale;
    fxSpawn({ life: 0.7 + Math.random() * 0.45, size0: s0, size1: s0 * 2.1, grav: -1.1, r: 1.0, g: 0.87, b: 0.9, pos, vel: _tv2 });
  }
  for (let i = 0; i < 3; i++) {
    _tv2.set((Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 0.8, (Math.random() - 0.5) * 0.8);
    const s0 = (0.5 + Math.random() * 0.3) * scale;
    fxSpawn({ life: 1.0 + Math.random() * 0.4, size0: s0, size1: s0 * 2.4, grav: -0.7, r: 1.0, g: 0.9, b: 0.92, pos, vel: _tv2 });
  }
  _tv.copy(pos); _tv.y += 0.12;
  ringSpawn(_tv, 1.5 * scale, 1.25, 1.0, 1.1);
}
// ゴーレムが倒れた時: 石が割れて落ちる (ART「ゴーレムは石が割れて落ちる」)。灰茶の石の粒 + 鉄岩の暗い輪。
// I26 3周目: 埃がゆっくり立ちのぼって広がる (石が «割れた» 直後の埃が空中に残る)。
// 落ちる埃 (grav 10) と座る石 (burstStones) はそのまま — 重さの読みは変えない。
function fxStoneBurst(pos, scale = 1) {
  const n = Math.round(10 * scale) + 6;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.0 + Math.random() * 2.4;
    _tv2.set(Math.cos(a) * sp, 2.0 + Math.random() * 3.2, Math.sin(a) * sp);
    const v = 0.5 + Math.random() * 0.28;
    fxSpawn({ life: 0.5 + Math.random() * 0.3, size0: (0.3 + Math.random() * 0.25) * scale, size1: 0.06, grav: 10, r: v, g: v * 0.9, b: v * 0.8, pos, vel: _tv2 });
  }
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    _tv2.set(Math.cos(a) * (0.5 + Math.random() * 0.7), 0.5 + Math.random() * 0.5, Math.sin(a) * (0.5 + Math.random() * 0.7));
    const s0 = (0.45 + Math.random() * 0.3) * scale;
    fxSpawn({ life: 0.8 + Math.random() * 0.4, size0: s0, size1: s0 * 2.2, grav: -0.5, r: 0.62, g: 0.56, b: 0.5, pos, vel: _tv2 });
  }
  _tv.copy(pos); _tv.y += 0.12;
  ringSpawn(_tv, 1.8 * scale, 0.9, 0.75, 0.6);
}
// 霜が付いた時 (I10): 敵の体から小さな淡い青の霜の粒が立つ (霜の印の一段目)。
// FX プールの使い回し (新しい object を作らない)。小さいので道や敵は隠さない。
// (I10 3周目: 回 2 のセッションで呼び出しだけが残って定義が無かったのをここで直す =
//  霜塔が最初に発射した瞬間に ReferenceError になる潜在バグの修正)
function fxFrostMark(e) {
  for (let i = 0; i < 3; i++) {
    _tv.copy(e.pos);
    _tv.y += (0.35 + Math.random() * 0.5) * e.scale;
    _tv2.set((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8);
    // I20 3周目: 青を 1.35 → 1.3 に下げて 輝度を 閾値 0.82 の下へ (0.822 → 0.819)。
    // 霜の粒は «光る» でなく «付く» (test_i10 の検査)。違いは 目に見えない 量なので 見た目は unchanged。
    fxSpawn({ life: 0.4 + Math.random() * 0.2, size0: (0.26 + Math.random() * 0.12) * e.scale, size1: 0.03, r: 0.55, g: 0.85, b: 1.3, pos: _tv, vel: _tv2 });
  }
}
// 霜が溶ける時 (I10 3周目): 遅くする効果が切れた所から小さな霧の粒が 2 つ立ちのぼって消える。
// 「離れると戻る」が溶ける一粒で読める。FX プールの使い回し。
function fxFrostMelt(e) {
  for (let i = 0; i < 2; i++) {
    _tv.copy(e.pos);
    _tv.y += (0.3 + Math.random() * 0.4) * e.scale;
    _tv2.set((Math.random() - 0.5) * 0.5, 0.3 + Math.random() * 0.25, (Math.random() - 0.5) * 0.5);
    fxSpawn({ life: 0.5, size0: (0.3 + Math.random() * 0.15) * e.scale, size1: 0.05, r: 0.6, g: 0.85, b: 1.3, pos: _tv, vel: _tv2 });
  }
}
// 塔の口の光 (短く光って消える: 核 + ハロー + 撃つ向きへはねる小さな粒 3 つ + 四角の星のフラッシュ)。
// dir (撃つ向き) を渡すと粒がその方向へ吐かれる (I06 2周目)。FX プールの使い回し。
// I06 3周目: 星のフラッシュ (flashSpawn・一瞬だけ現れて消える) を足して「光る」だけでなく「はじける」を読ませる。
// I06 4周目: heavy (爆破塔) で核を大きく・深い炉橙へ・星を少し長くと変えた —
//   「速い針」と「重い砲」の口の光が違うので、どの塔が撃ったかが一目で分かる。
function fxMuzzle(pos, dir, heavy = false) {
  if (heavy) {
    fxSpawn({ life: 0.11, size0: 2.0, size1: 0.6, r: 1, g: 0.6, b: 0.3, pos });
    fxSpawn({ life: 0.15, size0: 1.1, size1: 0.3, r: 1, g: 0.8, b: 0.5, pos });
    flashSpawn({ life: 0.11, size0: 2.0, size1: 0.55, r: 1, g: 0.7, b: 0.38, pos });
  } else {
    fxSpawn({ life: 0.1, size0: 1.6, size1: 0.5, r: 1, g: 0.75, b: 0.45, pos });
    fxSpawn({ life: 0.14, size0: 0.9, size1: 0.25, r: 1, g: 0.95, b: 0.8, pos });
    flashSpawn({ life: 0.09, size0: 1.7, size1: 0.5, r: 1, g: 0.82, b: 0.5, pos });
  }
  if (dir) {
    for (let i = 0; i < 3; i++) {
      _tv2.copy(dir).multiplyScalar(3.5 + Math.random() * 4.5);
      _tv2.x += (Math.random() - 0.5) * 1.4;
      _tv2.y += (Math.random() - 0.5) * 1.4;
      _tv2.z += (Math.random() - 0.5) * 1.4;
      fxSpawn({ life: 0.07 + Math.random() * 0.06, size0: 0.28, size1: 0.02, r: 1, g: 0.85, b: 0.55, pos, vel: _tv2 });
    }
  }
}
// 当たった敵が少し光る (ART「当たった時: 火花・敵が光る」・I06 2周目)。
// 敵の位置に柔らかな光の粒を 1 つ (FX プールの使い回し・很小なので道や敵は隠さない)。
// glow: 0 = 暖色 (針弾・砲弾) / 1 = 淡い青 (霜・雷導)。インスタンス色の flash とは別に読む。
function fxHitGlow(e, glow) {
  _tg.copy(e.pos); _tg.y += 0.55 * e.scale;
  const size = Math.min(2.4, 0.5 + 0.7 * e.scale);
  if (glow === 1) fxSpawn({ life: 0.18, size0: size, size1: 0.3, r: 0.62, g: 0.85, b: 1.45, pos: _tg });
  else fxSpawn({ life: 0.16, size0: size, size1: 0.3, r: 1, g: 0.82, b: 0.58, pos: _tg });
}
function updateFx(dt) {
  let n = 0;
  for (const p of fxPool) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    p.vel.y -= p.grav * dt;
    p.pos.addScaledVector(p.vel, dt);
    const k = p.life / p.maxLife;
    const s = p.size1 + (p.size0 - p.size1) * k;
    _q.copy(camera.quaternion); // カメラに向ける (光の粒)
    _s.setScalar(Math.max(0.001, s));
    _m.compose(p.pos, _q, _s);
    fxMesh.setMatrixAt(n, _m);
    fxMesh.setColorAt(n, _col.setRGB(p.r * k, p.g * k, p.b * k));
    n++;
  }
  fxMesh.count = n;
  fxMesh.instanceMatrix.needsUpdate = true;
  if (fxMesh.instanceColor) fxMesh.instanceColor.needsUpdate = true;
}
// 霜のオーラ更新 (I10 4 周目): 毎フレーム 呼ぶ (ポーズ中も 呼ぶ = 敵が 動かないので オーラも 動かない)。
// 付いてから 0.25 秒で 立ち・切れの 0.5 秒で 消す。遅さが 強いほど (slowF が 小さいほど) オーラは 少し 大きい。
// 輝度は ブルーム閾値 0.82 の 下 (霜は «光る» でなく «付く» = 霜の粒の 粒と同じ 決まり)。
function updateAura() {
  let n = 0;
  const t = S.timeSec;
  for (const e of enemies) {
    if (n >= AURA_MAX) break;
    if (e.slowT <= 0) continue;
    const sm = e.slowMax || 1.6;
    const k = Math.min(1, (sm - e.slowT) / 0.25) * Math.min(1, e.slowT / 0.5);
    if (k <= 0.01) continue;
    const pulse = 0.85 + 0.15 * Math.sin(t * 3.1 + e.d * 0.7);
    const size = (1.0 + (0.5 - e.slowF) * 1.6) * e.scale * pulse;
    _tv.copy(e.pos); _tv.y += 0.55 * e.scale;
    _q.copy(camera.quaternion);
    _s.setScalar(Math.max(0.001, size));
    _m.compose(_tv, _q, _s);
    auraMesh.setMatrixAt(n, _m);
    const b = 0.9 * k * pulse;
    auraMesh.setColorAt(n, _col.setRGB(0.35 * b, 0.55 * b, 0.85 * b));
    n++;
  }
  auraMesh.count = n;
  auraMesh.instanceMatrix.needsUpdate = true;
  if (auraMesh.instanceColor) auraMesh.instanceColor.needsUpdate = true;
}

// ---- 弾の軌跡 (光の帯) (I06 2周目) ----
// 弾は通った道に沿って途切れない光の帯を残す (stretched billboard: 長軸 = 道の向き・
// 短軸 = カメラに向いた垂直・加算合成で life 中に暗くなる)。数を決めて使い回す
// (trailSpawn は常にプールから取る・満杯の時は古い物から上書き・新しい object は作らない)。
// I06 3周目: 模様の先頭 (u=1 = 弾の今いる端) が明るくしっぽ (u=0) へ消える傾きに変えた。
// 帯は trailFrom → pos の連鎖なので、先頭が明るい帯が連なると弾の後ろに 1 本の
// 流れ星のしっぽとして読める (前の周は丸い粒の帯で「点の列」に見えていた)。
// 容量の目安: 針弾 worst case (塔 9 本 Lv3・在 flight 57 発 × 60 帯/秒 × 0.16 秒) ≈ 545 +
// 砲弾 ≈ 50 → 768。超えても古い帯の上書きで壊れない (test_i06.mjs で数を確認)。
// I06 4周目: 針の帯が太く長くなった (life 0.16 秒) ぶん の余裕を 640 → 768 に。
// 超えても古い帯の上書きで壊れない (test_i06.mjs で worst case を確認)。
const TRAIL_MAX = 768;
// 軌跡の模様 (I06 3周目): 横方向 (u) しっぽ 0 → 先頭 1 で明るさが上がる + 縦は柔らかなふち。
// PlaneGeometry の uv は X 軸方向なので、帯の長軸 (道の向き) にそのまま乗る。
function makeTrailTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.35)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 32);
  // 縦のふちを柔らかく (horizontal の模様だけが残る)
  const v = g.createLinearGradient(0, 0, 0, 32);
  v.addColorStop(0, 'rgba(0,0,0,0)');
  v.addColorStop(0.5, 'rgba(0,0,0,1)');
  v.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = v;
  g.fillRect(0, 0, 128, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const trailMat = new THREE.MeshBasicMaterial({
  map: makeTrailTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide,
});
const trailMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), trailMat, TRAIL_MAX);
trailMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
trailMesh.frustumCulled = false;
trailMesh.renderOrder = 5;
trailMesh.count = 0;
for (let i = 0; i < TRAIL_MAX; i++) trailMesh.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(trailMesh);
const trails = []; // { alive, life, maxLife, ax,ay,az, bx,by,bz, w, r,g,b }
for (let i = 0; i < TRAIL_MAX; i++) {
  trails.push({ alive: false, life: 0, maxLife: 1, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, w: 0.15, r: 1, g: 0.55, b: 0.28 });
}
let trailCursor = 0;
const _ta = new THREE.Vector3(), _tb = new THREE.Vector3(), _tc = new THREE.Vector3(),
  _td = new THREE.Vector3(), _te = new THREE.Vector3(), _tm = new THREE.Vector3(),
  _tg = new THREE.Vector3(), _mdir = new THREE.Vector3();
// a から b への帯 1 本 (幅 w・色 r,g,b・life 秒で消える)。弾の更新ループから 1 フレーム 1 回呼ぶ。
function trailSpawn(a, b, w, r, g, bl, life) {
  const s = trails[trailCursor];
  trailCursor = (trailCursor + 1) % TRAIL_MAX;
  s.alive = true;
  s.life = s.maxLife = life;
  s.ax = a.x; s.ay = a.y; s.az = a.z;
  s.bx = b.x; s.by = b.y; s.bz = b.z;
  s.w = w; s.r = r; s.g = g; s.b = bl;
}
function updateTrails(dt) {
  let n = 0;
  for (const s of trails) {
    if (!s.alive) continue;
    s.life -= dt;
    if (s.life <= 0) { s.alive = false; continue; }
    _ta.set(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
    const len = _ta.length();
    if (len < 1e-4) continue; // 長さ 0 の帯は描かない (スロットを無駄にしない)
    _ta.divideScalar(len); // 道の向き (帯の長軸)
    _tm.set((s.ax + s.bx) * 0.5, (s.ay + s.by) * 0.5, (s.az + s.bz) * 0.5);
    _tb.copy(camera.position).sub(_tm); // カメラへの方角
    _tc.crossVectors(_ta, _tb);
    if (_tc.lengthSq() < 1e-8) _tc.set(0, 1, 0).cross(_ta); // 真正面から見た時の退化対策
    _tc.normalize(); // 帯の短軸 (カメラに垂直)
    const k = s.life / s.maxLife;
    const w = s.w * (0.35 + 0.65 * k); // 消えるにつれて細くなる
    _td.copy(_ta).multiplyScalar(len);   // X = 向き × 長さ
    _te.copy(_tc).multiplyScalar(w);    // Y = 短軸 × 幅
    _tb.crossVectors(_td, _te).normalize(); // Z = 面どうし (DoubleSide なので向きは問わない)
    _m.makeBasis(_td, _te, _tb);
    _m.setPosition(_tm);
    trailMesh.setMatrixAt(n, _m);
    trailMesh.setColorAt(n, _col.setRGB(s.r * k, s.g * k, s.b * k));
    n++;
  }
  trailMesh.count = n;
  trailMesh.instanceMatrix.needsUpdate = true;
  if (trailMesh.instanceColor) trailMesh.instanceColor.needsUpdate = true;
}
function clearTrails() {
  for (const s of trails) s.alive = false;
  trailMesh.count = 0;
}

// ---- 口のフラッシュ (四角の星・I06 3周目) ----
// 口の光は「光る」(粒) だけでなく「はじける」(星) を一瞬だけ見せる。数を決めて使い回す
// (FLASH_MAX・満杯の時は古い物から上書き・新しい object は作らない)。必要数の目安:
// 塔 9 本 Lv3 の連針 (5.25/秒) + 爆破 (0.8/秒) で 秒あたり 48 発 × 0.09 秒 ≈ 5 個 + 当たり の分。
const FLASH_MAX = 64;
function makeFlashTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // 真ん中の明るい核
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(64, 64, 30, 0, Math.PI * 2); g.fill();
  // 四角の星: 横と縦の薄いひし形 2 本 (真ん中は明るく・先端は透明)
  const h = g.createLinearGradient(2, 64, 126, 64);
  h.addColorStop(0, 'rgba(255,255,255,0)');
  h.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  h.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = h;
  g.beginPath();
  g.moveTo(2, 64); g.lineTo(64, 58); g.lineTo(126, 64); g.lineTo(64, 70);
  g.closePath(); g.fill();
  const v = g.createLinearGradient(64, 2, 64, 126);
  v.addColorStop(0, 'rgba(255,255,255,0)');
  v.addColorStop(0.5, 'rgba(255,255,255,0.9)');
  v.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = v;
  g.beginPath();
  g.moveTo(64, 2); g.lineTo(58, 64); g.lineTo(64, 126); g.lineTo(70, 64);
  g.closePath(); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const flashMat = new THREE.MeshBasicMaterial({
  map: makeFlashTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide,
});
const flashIM = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), flashMat, FLASH_MAX);
flashIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
flashIM.frustumCulled = false;
flashIM.renderOrder = 6;
flashIM.count = 0;
for (let i = 0; i < FLASH_MAX; i++) flashIM.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(flashIM);
const flashes = []; // { alive, life, maxLife, size0, size1, roll, r,g,b, pos }
for (let i = 0; i < FLASH_MAX; i++) {
  flashes.push({ alive: false, life: 0, maxLife: 1, size0: 1, size1: 0, roll: 0, r: 1, g: 1, b: 1, pos: new THREE.Vector3() });
}
let flashCursor = 0;
function flashSpawn(o) {
  const p = flashes[flashCursor];
  flashCursor = (flashCursor + 1) % FLASH_MAX;
  p.alive = true;
  p.life = p.maxLife = o.life;
  p.size0 = o.size0;
  p.size1 = o.size1 ?? 0;
  p.roll = o.roll ?? Math.random() * Math.PI; // 毎回違う角度 (同じ向きの星が並んで見えない)
  p.r = o.r; p.g = o.g; p.b = o.b;
  p.pos.copy(o.pos);
}
const _qf = new THREE.Quaternion();
const _qf2 = new THREE.Quaternion();
const _zax = new THREE.Vector3(0, 0, 1);
function updateFlashes(dt) {
  let n = 0;
  for (const p of flashes) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    const k = p.life / p.maxLife;
    const s = Math.max(0.001, p.size1 + (p.size0 - p.size1) * k);
    _qf.copy(camera.quaternion); // カメラに向ける
    _qf.multiply(_qf2.setFromAxisAngle(_zax, p.roll)); // 視線の軸のまわりに回す (roll は毎回違う)
    _s.setScalar(s);
    _m.compose(p.pos, _qf, _s);
    flashIM.setMatrixAt(n, _m);
    flashIM.setColorAt(n, _col.setRGB(p.r * k, p.g * k, p.b * k));
    n++;
  }
  flashIM.count = n;
  flashIM.instanceMatrix.needsUpdate = true;
  if (flashIM.instanceColor) flashIM.instanceColor.needsUpdate = true;
}
function clearFlashes() {
  for (const p of flashes) p.alive = false;
  flashIM.count = 0;
}

// ---- 爆ぜる輪 (地面を走る広がる光の輪。数を決めて使い回し・加算合成で暗くして消す) ----
// I08 2 周目: 爆発は輪 2 圈 (内は速く・外は広くゆっくり) になったので容量を 10 → 20 に。
// あふれた時は古い輪から上書きするだけ (新しい物を作らない)。
const RING_MAX = 24; // I08 4 周目: 爆発が輪 3 圈になったので 20 → 24 ( worst case 爆破 9 本 × 3 圈 × 寿命 ≈ 14 + 他効果の余裕)
const ringGeo = new THREE.RingGeometry(0.72, 1, 40);
ringGeo.rotateX(-Math.PI / 2);
const ringMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const ringMesh = new THREE.InstancedMesh(ringGeo, ringMat, RING_MAX);
ringMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
ringMesh.frustumCulled = false;
ringMesh.renderOrder = 4;
ringMesh.count = 0;
for (let i = 0; i < RING_MAX; i++) ringMesh.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(ringMesh);
const rings = []; // { alive, life, maxLife, radius, cr,cg,cb, pos }
for (let i = 0; i < RING_MAX; i++) rings.push({ alive: false, life: 0, maxLife: 1, radius: 1, cr: 2.2, cg: 1.15, cb: 0.6, pos: new THREE.Vector3() });
let ringCursor = 0;
const _qi = new THREE.Quaternion(); // 輪は回さない (identity)
function ringSpawn(pos, radius, cr = 2.2, cg = 1.15, cb = 0.6, life = 0.4) {
  const r = rings[ringCursor];
  ringCursor = (ringCursor + 1) % RING_MAX;
  r.alive = true;
  r.life = r.maxLife = life;
  r.radius = radius;
  r.cr = cr; r.cg = cg; r.cb = cb;
  r.pos.copy(pos);
}
function updateRings(dt) {
  let n = 0;
  for (const r of rings) {
    if (!r.alive) continue;
    r.life -= dt;
    if (r.life <= 0) { r.alive = false; continue; }
    const k = r.life / r.maxLife;         // 1 → 0
    const s = 0.3 + (1 - k) * r.radius;   // 中心から外へ広がる
    _s.setScalar(s);
    _m.compose(r.pos, _qi, _s);
    ringMesh.setMatrixAt(n, _m);
    ringMesh.setColorAt(n, _col.setRGB(r.cr * k, r.cg * k, r.cb * k)); // 色は呼び出し側 (炉橙 or 霜の淡い青・加算で消える)
    n++;
  }
  ringMesh.count = n;
  ringMesh.instanceMatrix.needsUpdate = true;
  if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
}

// ---- 煙 (通常合成 + インスタンスごとの aFade で消す。数を決めて使い回す) ----
// I08 2 周目: 爆破塔 9 本の爆発 + 銃身の煙でもあふれないように 48 → 72。
const SMOKE_MAX = 72;
const smokeGeo = new THREE.PlaneGeometry(1, 1);
const smokeFade = new THREE.InstancedBufferAttribute(new Float32Array(SMOKE_MAX), 1);
smokeFade.setUsage(THREE.DynamicDrawUsage);
smokeGeo.setAttribute('aFade', smokeFade);
const smokeMat = new THREE.MeshBasicMaterial({ map: makeGlowTexture(), color: 0xb9aca0, transparent: true, depthWrite: false });
// MeshBasicMaterial の alpha にインスタンスごとの aFade を掛ける (煙だけフェードできる)
smokeMat.onBeforeCompile = (sh) => {
  sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
    sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
  sh.fragmentShader = 'varying float vFade;\n' +
    sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
      'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
};
const smokeMesh = new THREE.InstancedMesh(smokeGeo, smokeMat, SMOKE_MAX);
smokeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
smokeMesh.frustumCulled = false;
smokeMesh.renderOrder = 3;
smokeMesh.count = 0;
scene.add(smokeMesh);
const smokes = []; // { alive, life, maxLife, size0, size1, pos, vel }
for (let i = 0; i < SMOKE_MAX; i++) smokes.push({ alive: false, life: 0, maxLife: 1, size0: 1, size1: 2, pos: new THREE.Vector3(), vel: new THREE.Vector3() });
let smokeCursor = 0;
// scale: 煙のかたまりの大きさ (銃身の小さな煙などに使う。既定 1 は従来通り)
function smokeSpawn(pos, radius, scale = 1) {
  const p = smokes[smokeCursor];
  smokeCursor = (smokeCursor + 1) % SMOKE_MAX;
  p.alive = true;
  p.life = p.maxLife = (0.7 + Math.random() * 0.3) * (0.55 + 0.45 * scale);
  p.size0 = (0.4 + Math.random() * 0.3) * scale;
  p.size1 = (1.3 + Math.random() * 0.7) * scale;
  const a = Math.random() * Math.PI * 2, rr = Math.random() * radius * 0.5;
  p.pos.set(pos.x + Math.cos(a) * rr, pos.y + 0.15 * scale, pos.z + Math.sin(a) * rr);
  p.vel.set(Math.cos(a) * 0.5 * scale, (0.9 + Math.random() * 0.6) * scale, Math.sin(a) * 0.5 * scale); // ゆっくり立ちのぼる
}
// ---- 雷の光の筋 (雷導塔)。数を決めて使い回す (I11 2周目: 細い線 → 幅のあるリボン + 枝分かれ + 順次出現) ----
// (点滅の決まり: 画面全体のフラッシュはせず、很小的な局所光だけを 0.3 秒フェードで出す)
// カメラに向けるリボン (幅のある光の帯) なので遠くからでも読める。帯は canvas の縦グラデ
// (真ん中は明るい核・ふちは柔らかい halo)。加算合成 + 輝度 > 0.82 でブルームが出る。
const ARC_MAX = 16;
const ARC_PTS = 12;        // 主弧の点数
const ARC_FPTS = 6;        // 枝 (フォーク) の点数
const ARC_FORKS = 2;       // 1 本の弧につける枝の最大数
const ARC_VERTS = ARC_PTS * 2 + ARC_FORKS * ARC_FPTS * 2;
const ARC_STAGGER = 0.055; // 跳ね 1 回ごとの出現ずらし (秒)。跳ねが順に読める。

// 光の帯の模様: 真ん中が明るい核・ふちへ行くほど柔らかく消える (canvas・8×64)
function makeArcTex() {
  const cv = document.createElement('canvas');
  cv.width = 8; cv.height = 64;
  const g = cv.getContext('2d');
  const img = g.createImageData(8, 64);
  for (let y = 0; y < 64; y++) {
    const d = Math.abs(y - 31.5) / 31.5;      // 0 = 真ん中 → 1 = ふち
    const core = Math.exp(-d * d * 9);         // 明るい核
    const glow = Math.pow(1 - d, 1.6) * 0.3;  // 柔らかな halo
    const a = Math.min(1, core + glow);
    for (let x = 0; x < 8; x++) {
      const i = (y * 8 + x) * 4;
      img.data[i] = 235; img.data[i + 1] = 245; img.data[i + 2] = 255;
      img.data[i + 3] = Math.round(a * 255);
    }
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const arcTex = makeArcTex();
// index の表 (全弧で同じ): 主弧の四角形 + 枝の四角形
const ARC_IDX = (() => {
  const idx = [];
  const quad = (base, n) => {
    for (let i = 0; i < n - 1; i++) {
      const a = base + i * 2;
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  quad(0, ARC_PTS);
  for (let f = 0; f < ARC_FORKS; f++) quad(ARC_PTS * 2 + f * ARC_FPTS * 2, ARC_FPTS);
  return new Uint16Array(idx);
})();

const arcs = []; // { alive, life, maxLife, mesh, mat, geo, pos, segs, nseg }
for (let i = 0; i < ARC_MAX; i++) {
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(ARC_VERTS * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  // uv: u = 進行方向・v = 幅方向 (模様のグラデは v 方向)。spawn では変えないのでここで一度だけ。
  const uv = new Float32Array(ARC_VERTS * 2);
  for (let v = 0; v < ARC_PTS; v++) {
    const b = v * 4;
    uv[b] = v / (ARC_PTS - 1); uv[b + 1] = 0;
    uv[b + 2] = v / (ARC_PTS - 1); uv[b + 3] = 1;
  }
  for (let f = 0; f < ARC_FORKS; f++) {
    for (let v = 0; v < ARC_FPTS; v++) {
      const b = (ARC_PTS + f * ARC_FPTS + v) * 4;
      uv[b] = v / (ARC_FPTS - 1); uv[b + 1] = 0;
      uv[b + 2] = v / (ARC_FPTS - 1); uv[b + 3] = 1;
    }
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(new THREE.BufferAttribute(ARC_IDX.slice(), 1));
  const mat = new THREE.MeshBasicMaterial({
    map: arcTex, transparent: true, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  mat.color.setRGB(0.85, 1.05, 1.45); // 淡い青白 (リニア輝度 ~1.0 > ブルーム閾値 0.82)
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.visible = false;
  scene.add(mesh);
  // 区間の点を前確保 (主弧 1 + 枝 2)。Vector3 は作り直さない (GC を増やさない)。
  const segs = [{ n: ARC_PTS, w: 0.17, pts: Array.from({ length: ARC_PTS }, () => new THREE.Vector3()) }];
  for (let f = 0; f < ARC_FORKS; f++) segs.push({ n: ARC_FPTS, w: 0.085, pts: Array.from({ length: ARC_FPTS }, () => new THREE.Vector3()) });
  // I11 4周目: 端点 (またち):: 筋の寿命のあいだギザギザを作り直すために覚える。
  // peak (この筋の明るさの上限・跳ねが進むほど低い) と jitterT (次の作り直しまでの秒)。
  arcs.push({ alive: false, life: 0, maxLife: 0.3, mesh, mat, geo, pos, segs, nseg: 1,
    a: new THREE.Vector3(), b: new THREE.Vector3(), peak: 1, jitterT: 0 });
}
let arcCursor = 0;
const _ad = new THREE.Vector3(), _ap = new THREE.Vector3(), _ar = new THREE.Vector3();
const _at = new THREE.Vector3(), _ac = new THREE.Vector3(), _as = new THREE.Vector3();

// a → b のギザギザの点を pts に書く (端は sin で 0 に収束)。長さを返す。
function arcPath(a, b, pts, n, amp) {
  _ad.subVectors(b, a);
  const len = _ad.length() || 0.001;
  _ad.divideScalar(len);
  // 垂直な 2 方向で 3 元のギザギザにする
  _ar.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
  _ap.crossVectors(_ad, _ar).normalize();
  _ar.crossVectors(_ad, _ap).normalize();
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const env = Math.sin(Math.PI * k) * amp;
    const o1 = (Math.random() - 0.5) * 2 * env;
    const o2 = (Math.random() - 0.5) * 2 * env;
    pts[i].set(
      a.x + (b.x - a.x) * k + _ap.x * o1 + _ar.x * o2,
      a.y + (b.y - a.y) * k + _ap.y * o1 + _ar.y * o2,
      a.z + (b.z - a.z) * k + _ap.z * o1 + _ar.z * o2);
  }
  return len;
}

// 1 区間をカメラに向けるリボンとして頂点に書く (左右 = 接線 × 視点方向)
function arcFillSeg(arc, seg, off) {
  const pos = arc.pos.array;
  const n = seg.n, pts = seg.pts;
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    if (i === 0) _at.subVectors(pts[1], pts[0]);
    else if (i === n - 1) _at.subVectors(pts[n - 1], pts[n - 2]);
    else _at.subVectors(pts[i + 1], pts[i - 1]);
    if (_at.lengthSq() < 1e-10) _at.set(0, 1, 0);
    _at.normalize();
    _ac.subVectors(camera.position, p);
    _as.crossVectors(_at, _ac);
    if (_as.lengthSq() < 1e-8) _as.crossVectors(_at, camera.up); // 接線が視点と平行のときの逃げ
    _as.normalize();
    const k = i / (n - 1);
    const w = seg.w * (0.3 + 0.7 * Math.pow(Math.sin(Math.PI * k), 0.65)); // 端は細くして切り口を見せない
    const vi = (off + i * 2) * 3;
    pos[vi] = p.x - _as.x * w; pos[vi + 1] = p.y - _as.y * w; pos[vi + 2] = p.z - _as.z * w;
    pos[vi + 3] = p.x + _as.x * w; pos[vi + 4] = p.y + _as.y * w; pos[vi + 5] = p.z + _as.z * w;
  }
}
function arcRebuild(arc) {
  for (let s = 0; s < arc.nseg; s++) {
    arcFillSeg(arc, arc.segs[s], s === 0 ? 0 : ARC_PTS * 2 + (s - 1) * ARC_FPTS * 2);
  }
  arc.pos.needsUpdate = true;
}

// 主弧 + 枝の geometry を a→b の間で作り直す (spawn と寿命中の jitter 作り直しの両方から呼ぶ)。
function arcGeom(arc, a, b) {
  const main = arc.segs[0];
  const len = arcPath(a, b, main.pts, main.n, Math.min(0.5, a.distanceTo(b) * 0.14));
  // 枝分かれ: 主弧の途中から 1〜2 本の短い側枝 (雷が読める形)
  const nf = Math.random() < 0.5 ? 2 : 1;
  arc.nseg = 1;
  for (let f = 0; f < nf; f++) {
    const seg = arc.segs[1 + f];
    const i0 = 3 + Math.floor(Math.random() * (ARC_PTS - 6)); // 端以外の途中
    const p0 = main.pts[i0];
    _at.subVectors(main.pts[Math.min(i0 + 1, ARC_PTS - 1)], main.pts[Math.max(i0 - 1, 0)]);
    if (_at.lengthSq() < 1e-10) _at.set(0, 1, 0);
    _at.normalize();
    _ar.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5);
    _ap.crossVectors(_at, _ar).normalize();
    const th = 0.6 + Math.random() * 0.5; // 主弧から斜めに外れる角
    _ad.copy(_at).multiplyScalar(Math.cos(th)).addScaledVector(_ap, Math.sin(th)).normalize();
    const flen = len * (0.26 + Math.random() * 0.18);
    _ac.copy(p0).addScaledVector(_ad, flen);
    arcPath(p0, _ac, seg.pts, seg.n, Math.min(0.3, flen * 0.2));
    arc.nseg = 2 + f;
  }
  arc.geo.setDrawRange(0, (ARC_PTS - 1) * 6 + (arc.nseg - 1) * (ARC_FPTS - 1) * 6);
  arcRebuild(arc);
}

// I11 4周目: j = 何回目の跳ねか (0 = 塔→最初の敵)。跳ねが進むほど 細く暗く
// (傷の falloff と同じ «雷が弱って行く» を 読み合わせる)。端点を 覚えて おき、
// 寿命のあいだ ARC_JITTER 秒ごとに ギザギザを 作り直す (はじける 電気として 読める)。
const ARC_JITTER = 0.065;
function arcSpawn(a, b, j = 0) {
  const arc = arcs[arcCursor];
  arcCursor = (arcCursor + 1) % ARC_MAX;
  arc.alive = true;
  arc.life = arc.maxLife = 0.3;
  const wScale = Math.max(0.55, 1 - 0.1 * j);
  arc.peak = Math.max(0.5, 1 - 0.12 * j);
  arc.segs[0].w = 0.17 * wScale;
  for (let f = 0; f < ARC_FORKS; f++) arc.segs[1 + f].w = 0.085 * wScale;
  arc.a.copy(a); arc.b.copy(b);
  arc.jitterT = ARC_JITTER;
  arcGeom(arc, a, b);
  arc.mat.opacity = arc.peak;
  arc.mesh.visible = true;
}

// 順次出現の待ち行列 (fireChain が積む)。傷は既に即時なので、ここは見た目だけ。
const arcQueue = []; // { t, a, b, hit, big }
function updateArcs(dt) {
  // 待ち行列: 時間が来たら筋を出す (跳ねが順に読める。damage は fireChain で即時済み)
  for (let i = arcQueue.length - 1; i >= 0; i--) {
    const q = arcQueue[i];
    q.t -= dt;
    if (q.t > 0) continue;
    arcQueue.splice(i, 1);
    arcSpawn(q.a, q.b, q.j || 0);
    if (q.hit) {
      // I11 4周目: 跳ねた所に «残像» (淡い青の 薄い 光・0.4 秒で ゆっくり 消える)。
      // 輝度 0.68 < 0.82 で ブルームには 入らない («光る» でなく «残る» 印・霜の オーラ と 同じ 決まり)。
      fxSpawn({ life: 0.4, size0: q.big ? 0.85 : 0.62, size1: 0.08, r: 0.5, g: 0.7, b: 1.05, pos: q.hit });
      // 当たった所の火花 (淡い青)。硬い敵 (big) は extra + 大きい flash (hardBonus が読める)
      const n = q.big ? 8 : 5;
      for (let s = 0; s < n; s++) {
        _tv2.set((Math.random() - 0.5) * 4, 1 + Math.random() * 3, (Math.random() - 0.5) * 4);
        fxSpawn({ life: 0.25 + Math.random() * 0.15, size0: 0.32, size1: 0.02, grav: 7, r: 0.6, g: 0.85, b: 1.4, pos: q.hit, vel: _tv2 });
      }
      if (q.big) fxSpawn({ life: 0.22, size0: 1.1, size1: 0.3, r: 0.8, g: 1.0, b: 1.6, pos: q.hit });
      // I06 4周目: 筋の終点 (当たった所) に小さな淡い青の星。「跳ねた所」が一目で分かる
      // (hardBonus の大きい敵は少し大きい星)。flash プールの使い回し。
      flashSpawn({ life: 0.07, size0: q.big ? 1.15 : 0.85, size1: 0.25, r: 0.72, g: 0.92, b: 1.5, pos: q.hit });
    }
  }
  for (const arc of arcs) {
    if (!arc.alive) continue;
    arc.life -= dt;
    if (arc.life <= 0) { arc.alive = false; arc.mesh.visible = false; continue; }
    const k = arc.life / arc.maxLife;
    arc.mat.opacity = arc.peak * k * k; // 明るく立ってゆっくり消える (点滅の決まり)
    // I11 4周目: 寿命のあいだ ARC_JITTER 秒ごとに ギザギザを 作り直す (はじける 電気)。
    // 局所的な 小さな 面だけで 画面全体の 点滅は しない (点滅の 決まり)。
    arc.jitterT -= dt;
    if (arc.jitterT <= 0) { arc.jitterT = ARC_JITTER; arcGeom(arc, arc.a, arc.b); }
    else arcRebuild(arc); // カメラが動いてもリボンが向くように毎フレーム作り直す
  }
}

// ---- 強くした時の光の柱 (加算合成の開いた円柱。数を決めて使い回す) ----
const PILLAR_MAX = 8;
const pillarGeo = new THREE.CylinderGeometry(0.5, 0.75, 5.5, 14, 1, true);
const pillars = [];
for (let i = 0; i < PILLAR_MAX; i++) {
  const mat = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(pillarGeo, mat);
  mesh.visible = false;
  mesh.renderOrder = 5;
  scene.add(mesh);
  pillars.push({ alive: false, life: 0, maxLife: 0.8, mesh, mat });
}
let pillarCursor = 0;
// I12 3周目: sc (段ごとの育ち)。Lv3 の強くする程柱が太く背が高い (見えた瞬間の «育つ» 量)。
function pillarSpawn(pos, r, g, b, sc = 1) {
  const p = pillars[pillarCursor];
  pillarCursor = (pillarCursor + 1) % PILLAR_MAX;
  p.alive = true;
  p.life = p.maxLife = 0.8;
  p.sc = sc;
  p.mat.color.setRGB(r, g, b);
  p.mesh.position.copy(pos);
  p.mesh.position.y += 2.4;
  p.mesh.rotation.y = Math.random() * 3;
  p.mesh.scale.set(0.5 * sc, 0.3 * sc, 0.5 * sc);
  p.mesh.visible = true;
}
function updatePillars(dt) {
  for (const p of pillars) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; p.mesh.visible = false; continue; }
    const k = p.life / p.maxLife;   // 1 → 0
    const grow = 1 - k;
    const sc = p.sc || 1;
    p.mesh.scale.set((0.5 + grow * 0.6) * sc, (0.3 + grow * 0.95) * sc, (0.5 + grow * 0.6) * sc);
    p.mat.opacity = k * k * 0.8;    // 明るく立ってゆっくり消える (点滅の決まり)
    p.mesh.rotation.y += dt * 1.6;
  }
}

function updateSmoke(dt) {
  let n = 0;
  for (const p of smokes) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    p.vel.y *= 1 - dt * 0.5;
    p.pos.addScaledVector(p.vel, dt);
    const k = p.life / p.maxLife;
    const s = p.size0 + (1 - k) * (p.size1 - p.size0); // 広がる
    _q.copy(camera.quaternion);
    _s.setScalar(Math.max(0.001, s));
    _m.compose(p.pos, _q, _s);
    smokeMesh.setMatrixAt(n, _m);
    smokeFade.setX(n, k * 0.5); // 道と敵を隠さない量 (最大 alpha 0.5)
    n++;
  }
  smokeMesh.count = n;
  smokeMesh.instanceMatrix.needsUpdate = true;
  smokeFade.needsUpdate = true;
}

// 焼け跡 (I08 3 周目): 爆発した所に一時的な焦げの筋が残って消える。「どこが爆ぜたか」が
// 爆発の後もしばらく道に読める。暗い色 + 通常合成なのでブルームに入らない (光る物だけが光る)。
// 数は決めて使い回し (煙と同じ流儀・aFade でフェード)。新しい object は作らない。
const SCORCH_MAX = 24;
function makeScorchTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // 重なる暗い团 5 つ (ふちが不揃いな焦げ)。真ん中は濃く・外は薄い (道と敵を隠さない量)。
  const blobs = [[64, 64, 40, 0.38]];
  for (let i = 0; i < 4; i++) {
    const a = Math.random() * Math.PI * 2, rr = 16 + Math.random() * 20;
    blobs.push([64 + Math.cos(a) * rr, 64 + Math.sin(a) * rr, 18 + Math.random() * 14, 0.22]);
  }
  for (const [x, y, rad, al] of blobs) {
    const grad = g.createRadialGradient(x, y, 0, x, y, rad);
    grad.addColorStop(0, `rgba(30,20,14,${al})`);
    grad.addColorStop(0.55, `rgba(40,28,19,${al * 0.6})`);
    grad.addColorStop(1, 'rgba(40,28,19,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const scorchGeo = new THREE.PlaneGeometry(1, 1);
scorchGeo.rotateX(-Math.PI / 2); // 地面に平行な面
const scorchFade = new THREE.InstancedBufferAttribute(new Float32Array(SCORCH_MAX), 1);
scorchFade.setUsage(THREE.DynamicDrawUsage);
scorchGeo.setAttribute('aFade', scorchFade);
const scorchMat = new THREE.MeshBasicMaterial({ map: makeScorchTexture(), transparent: true, depthWrite: false });
// 煙と同じ: alpha にインスタンスごとの aFade を掛ける (焼け跡だけフェードできる)
scorchMat.onBeforeCompile = (sh) => {
  sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
    sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
  sh.fragmentShader = 'varying float vFade;\n' +
    sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
      'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
};
const scorchMesh = new THREE.InstancedMesh(scorchGeo, scorchMat, SCORCH_MAX);
scorchMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scorchMesh.frustumCulled = false;
scorchMesh.renderOrder = 2; // 煙 (3) のした・道の上
scorchMesh.count = 0;
scene.add(scorchMesh);
const scorches = []; // { alive, life, maxLife, size, rot, pos }
for (let i = 0; i < SCORCH_MAX; i++) scorches.push({ alive: false, life: 0, maxLife: 1, size: 1, rot: 0, pos: new THREE.Vector3() });
let scorchCursor = 0;
const _sv = new THREE.Vector3(); // 焼け跡の地面の高さ用时 (explodeAt が world.sample の結果を受け取る)
function scorchSpawn(pos, radius, gy) {
  const p = scorches[scorchCursor];
  scorchCursor = (scorchCursor + 1) % SCORCH_MAX;
  p.alive = true;
  p.life = p.maxLife = 1.5 + Math.random() * 0.4;
  p.size = radius * 2.2 * (0.9 + Math.random() * 0.25); // 扫射の範囲より少しだけ広い焦げ
  p.rot = Math.random() * Math.PI * 2;
  p.pos.set(pos.x, (gy ?? pos.y) + 0.045, pos.z);
}
function updateScorches(dt) {
  let n = 0;
  for (const p of scorches) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    const k = p.life / p.maxLife; // 1 → 0。前半は保って、後半でゆっくり消す (点滅の決まり)
    const fade = k > 0.45 ? 1 : k / 0.45;
    _m.makeRotationY(p.rot);
    _m.scale(_s.setScalar(p.size));
    _m.setPosition(p.pos);
    scorchMesh.setMatrixAt(n, _m);
    scorchFade.setX(n, fade);
    n++;
  }
  scorchMesh.count = n;
  scorchMesh.instanceMatrix.needsUpdate = true;
  scorchFade.needsUpdate = true;
}

// 火の光 (I08 4 周目): 爆発のまわりの地面を 一瞬 火が 照らす。加算合成の 暖色の 団 (gy = 地面の高さ)。
// 輝度 0.40 < 0.82 なので ブルームには 入らない («光る» でなく «照らす» — 光る物だけが光るの 線を 崩さない)。
// 数は 決めて 使い回し (焼け跡と 同じ流儀・aFade で フェード)。新しい object は 作らない。
const FIRE_MAX = 16;
const fireGeo = new THREE.PlaneGeometry(1, 1);
fireGeo.rotateX(-Math.PI / 2); // 地面に 平行な 面
const fireFade = new THREE.InstancedBufferAttribute(new Float32Array(FIRE_MAX), 1);
fireFade.setUsage(THREE.DynamicDrawUsage);
fireGeo.setAttribute('aFade', fireFade);
const fireMat = new THREE.MeshBasicMaterial({ map: makeGlowTexture(), color: 0xff8c47, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
// 焼け跡/煙 と 同じ: alpha に インスタンスごとの aFade を 掛ける
fireMat.onBeforeCompile = (sh) => {
  sh.vertexShader = 'attribute float aFade;\nvarying float vFade;\n' +
    sh.vertexShader.replace('void main() {', 'void main() {\n\tvFade = aFade;');
  sh.fragmentShader = 'varying float vFade;\n' +
    sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );',
      'vec4 diffuseColor = vec4( diffuse, opacity );\n\tdiffuseColor.a *= vFade;');
};
const fireMesh = new THREE.InstancedMesh(fireGeo, fireMat, FIRE_MAX);
fireMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
fireMesh.frustumCulled = false;
fireMesh.renderOrder = 2; // 焼け跡 (2) と 同じ 地面の 面・道の上
fireMesh.count = 0;
scene.add(fireMesh);
const fireLights = []; // { alive, life, maxLife, size0, size1, rot, pos }
for (let i = 0; i < FIRE_MAX; i++) fireLights.push({ alive: false, life: 0, maxLife: 1, size0: 1, size1: 2, rot: 0, pos: new THREE.Vector3() });
let fireCursor = 0;
function fireSpawn(pos, radius, gy) {
  const p = fireLights[fireCursor];
  fireCursor = (fireCursor + 1) % FIRE_MAX;
  p.alive = true;
  p.life = p.maxLife = 0.32 + Math.random() * 0.08; // 一瞬 (点滅の 決まり: 0.3 秒 以上で ゆっくり 戻る)
  p.size0 = radius * 1.1;
  p.size1 = radius * 2.0; // 広がる (爆発の 光が 地面へ 走って 消える)
  p.rot = Math.random() * Math.PI * 2;
  p.pos.set(pos.x, (gy ?? pos.y) + 0.05, pos.z);
}
function updateFireLights(dt) {
  let n = 0;
  for (const p of fireLights) {
    if (!p.alive) continue;
    p.life -= dt;
    if (p.life <= 0) { p.alive = false; continue; }
    const k = p.life / p.maxLife; // 1 → 0
    const s = p.size0 + (1 - k) * (p.size1 - p.size0);
    _m.makeRotationY(p.rot);
    _m.scale(_s.setScalar(Math.max(0.001, s)));
    _m.setPosition(p.pos);
    fireMesh.setMatrixAt(n, _m);
    fireFade.setX(n, k * k * 0.85); // 立ちが 明るく 後ろで ゆっくり 消す (点滅の 決まり)
    n++;
  }
  fireMesh.count = n;
  fireMesh.instanceMatrix.needsUpdate = true;
  fireFade.needsUpdate = true;
}

// 爆発の効果: 光の flash + 広い halo + 火花 + 爆ぜる輪 3 圈 + 火の粉 + 立ちのぼる火の粉 + 残り火 + 煙 + 焼け跡 + 火の光
// (I08 2 周目: 内輪は速く広がる炉橙・外輪は広くゆっくり暗い炉橙。火の粉は重力で落ちて散る)
// (I08 3 周目: flash の上に広く薄い halo (奥行き)・上へ立ちのぼる火の粉 (火の読みの質)・
//  地面に残る焼け跡 (gy = 地面の高さ・無ければ爆発の所)。遊びの計算は unchanged)
// (I08 4 周目: 地面を照らす火の光 (fireSpawn)・衝撃波の第三輪 (速く wider・暗い)・
//  焼け跡と 長さを 揃えた 残り火の火の粉 3 個 («地面が 温かい» が 焼け跡と 一緒に 読める)。遊びの計算は unchanged)
function fxExplosion(pos, radius, gy) {
  fxSpawn({ life: 0.16, size0: radius * 1.15, size1: radius * 0.5, r: 1, g: 0.78, b: 0.45, pos });
  fxSpawn({ life: 0.3, size0: radius * 1.5, size1: radius * 2.1, r: 0.5, g: 0.3, b: 0.15, pos }); // 広い薄い halo (輝度 ~0.33 < 0.82・ブルームに入らない)
  fxSparks(pos, 10);
  ringSpawn(pos, radius);
  ringSpawn(pos, radius * 1.6, 1.5, 0.7, 0.36, 0.62); // 外輪: 広く・ゆっくり・暗い
  ringSpawn(pos, radius * 2.1, 1.1, 0.55, 0.3, 0.28); // 衝撃波 (I08 4 周目): 一番速く・一番広く・暗い (輝度 0.65 < 0.82)
  for (let i = 0; i < 6; i++) {
    // 火の粉: ゆっくりはねて重力で落ちる (火花より寿命が長くて「爆ぜた」が残る)
    _tv2.set((Math.random() - 0.5) * 3.2, 2.2 + Math.random() * 2.4, (Math.random() - 0.5) * 3.2);
    const warm = Math.random();
    fxSpawn({ life: 0.5 + Math.random() * 0.35, size0: 0.24, size1: 0.02, grav: 5.5, r: 1, g: 0.55 + warm * 0.3, b: 0.25 + warm * 0.3, pos, vel: _tv2 });
  }
  for (let i = 0; i < 4; i++) {
    // 立ちのぼる火の粉: ゆっくり上へ昇って消える (火の粉が落ちるのと対で「火」が読める)
    _tv2.set((Math.random() - 0.5) * 1.6, 1.3 + Math.random() * 1.1, (Math.random() - 0.5) * 1.6);
    const warm = Math.random();
    fxSpawn({ life: 0.6 + Math.random() * 0.3, size0: 0.2, size1: 0.02, grav: 1.1, r: 1, g: 0.5 + warm * 0.25, b: 0.18 + warm * 0.2, pos, vel: _tv2 });
  }
  for (let i = 0; i < 3; i++) {
    // 残り火 (I08 4 周目): 焼け跡と 長い寿命 (1.05〜1.5 秒) の 小さな火の粉が ゆっくり 立ちのぼる。
    // «地面が 温かい» が 焼け跡が 消える まで 一緒に 読める (立ちのぼる火の粉 4 個の 残り版)。
    _tv2.set((Math.random() - 0.5) * 1.2, 0.55 + Math.random() * 0.5, (Math.random() - 0.5) * 1.2);
    const warm = Math.random();
    fxSpawn({ life: 1.05 + Math.random() * 0.45, size0: 0.15, size1: 0.02, grav: 0.35, r: 1, g: 0.5 + warm * 0.2, b: 0.2 + warm * 0.15, pos, vel: _tv2 });
  }
  const n = 5 + Math.floor(radius);
  for (let i = 0; i < n; i++) smokeSpawn(pos, radius);
  scorchSpawn(pos, radius, gy); // 焼け跡 (地面に残って 1.5〜1.9 秒で消える)
  fireSpawn(pos, radius, gy); // 火の光 (地面が 一瞬 照らされる・I08 4 周目)
}
// ---- 塔 ----
const towers = []; // { slot, type, level, cfg, group, head, tip, cool, pos, rangeRing }
function placeTower(type = 1) {
  const base = TOWERS[type];
  if (!base) { showMsg('この塔はまだいない'); return; }
  const i = S.selectedSlot;
  if (i < 0 || i >= world.slots.length) return;
  if (towers.some(t => t.slot === i)) return;
  if (S.money < base.cost) { flashMoney(); flashTowerBtn(type); showMsg(`お金が足りない (${base.name} ${base.cost} ・ ${base.cost - S.money} 足りない)`); return; }
  S.money -= base.cost;
  const slot = world.slots[i];
  const group = buildTowerMesh(1, type);
  group.position.copy(slot.pos);
  scene.add(group);
  const cfg = towerStats(type, 1);
  const rangeRing = new THREE.Mesh(new THREE.RingGeometry(cfg.range - 0.08, cfg.range, 48),
    new THREE.MeshBasicMaterial({ color: C.peach, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false }));
  rangeRing.rotation.x = -Math.PI / 2;
  rangeRing.position.copy(slot.pos).y += 0.15;
  rangeRing.visible = false;
  scene.add(rangeRing);
  towers.push({ slot: i, type, level: 1, cfg, group, head: group.userData.head, tip: group.userData.tip, cool: 0, pos: slot.pos.clone(), rangeRing, invested: base.cost, recoil: 0, headBase: group.userData.head.position.clone(), headPitch: 0, aimMode: 0 });
  sfx.place(); // 置く音 (石の台に座る「トッ」)
  showMsg(`${base.name} を置いた`);
}

// ---- 塔の板 (マウスで選ぶ) ----
// クリックでかかえて、選んだあきの置き場へ置く (RULES「マウスでは画面の塔の板から選ぶ」)。
// 置き場が先に選ばれていれば、その場で置く。もう一度クリックするとやめる。
function towerPick(type) {
  if (!playing()) return;
  const base = TOWERS[type];
  if (!base) return;
  if (S.money < base.cost) { flashMoney(); flashTowerBtn(type); showMsg(`お金が足りない (${base.name} ${base.cost} ・ ${base.cost - S.money} 足りない)`); return; }
  const i = S.selectedSlot;
  if (i >= 0 && !towers.some(t => t.slot === i)) { placeTower(type); S.armedType = 0; return; }
  S.armedType = (S.armedType === type) ? 0 : type;
  if (S.armedType) showMsg(`${base.name} をかかえた ・ あきの置き場をクリック ・ 右クリックでやめる`);
}

// かかえている (または指している) 塔の範囲の予備輪。1 枚使い回し (draw call +0〜1)。
const armRing = new THREE.Mesh(
  new THREE.RingGeometry(0.99, 1, 96),
  new THREE.MeshBasicMaterial({ color: C.peach, transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false }));
armRing.rotation.x = -Math.PI / 2;
armRing.visible = false;
armRing.renderOrder = 2;
scene.add(armRing);

// 幽霊の予覧の入れ物 (I20 3周目): 種目ごとに 1 度だけ buildGhostMesh で作り、
// かかえている (または指している) 間だけ 選んだあきの置き場 に出して 使い回す。
// 毎フレーム 新作は 作らない (塔の板の hover と armed の両方から 見る)。
const ghosts = {};

// U: 選んだ置き場の塔を強くする (最大 Lv3)。値段は段ごとに上がる。形は育ち (部品が増える・光る輪)。
function upgradeSelected() {
  const i = S.selectedSlot;
  if (i < 0) { showMsg('Tab で置き場を選んでください'); return; }
  const t = towers.find(t => t.slot === i);
  if (!t) { showMsg('この置き場には塔がありません'); return; }
  if (t.level >= 3) { showMsg(`${TOWERS[t.type].name} は最大 Lv3 です`); return; }
  const cost = upgradeCost(t);
  if (S.money < cost) { flashMoney(); showMsg(`お金が足りない (強くする ${cost} ・ ${cost - S.money} 足りない)`); return; }
  S.money -= cost;
  t.invested += cost; // 売るときの戻り額 (投資した額の半分) のために持つ
  t.level++;
  // 範囲の輪は新しい範囲に作り直す。I12 3周目: 古い範囲から新しい範囲へ広げる動きを付けて
  // «範囲が伸びた» を見せる (0.55 秒・イーズアウト)。輪の材料は塔ごとに新作なので安全。
  const oldRange = t.cfg.range;
  t.cfg = towerStats(t.type, t.level);
  // mesh を作り直す (段ごとの形: 部品が増え・光る輪が出る)
  scene.remove(t.group);
  const group = buildTowerMesh(t.level, t.type);
  group.position.copy(t.pos);
  scene.add(group);
  t.group = group;
  t.head = group.userData.head;
  t.tip = group.userData.tip;
  t.headBase = group.userData.head.position.clone();
  t.recoil = 0;
  t.headPitch = 0; // I18 3周目: 仰角は mesh の作り直しに合わせて 0 からやり直す
  // 範囲の輪は新しい範囲に作り直す
  t.rangeRing.geometry.dispose();
  t.rangeRing.geometry = new THREE.RingGeometry(t.cfg.range - 0.08, t.cfg.range, 48);
  t.ringAnim = 0.55;
  t.ringFrom = oldRange / t.cfg.range;
  t.rangeRing.scale.setScalar(t.ringFrom);
  // 効果: 光の柱と輪 + 火花
  fxUpgrade(t);
  sfx.upgrade(); // 強くする音 (3 音が上がる)
  showMsg(`${TOWERS[t.type].name} を Lv${t.level} に強くした`);
}

// 強くした時の効果: 塔の上に光の柱 + 地面を走る輪 + 頂上の火花と flash。
// I12 3周目: 段ごとに «育つ» — Lv3 の程柱が太く背が高く (sc)、輪が三圈目、柱に沿って
// 立ちのぼる光の粒 8 個 (FX プールの使い回し)。粒は新しい object を作らない。
function fxUpgrade(t) {
  const icy = t.type >= 3; // 霜・雷導は淡い青。連針・爆破は炉橙。
  const cr = icy ? 0.8 : 2.2, cg = icy ? 1.4 : 1.15, cb = icy ? 2.4 : 0.6;
  _tv.copy(t.pos); _tv.y += 0.15;
  ringSpawn(_tv, 2.6, cr, cg, cb);
  ringSpawn(_tv, 4.6, cr * 0.8, cg * 0.8, cb * 0.8);
  if (t.level >= 3) ringSpawn(_tv, 6.4, cr * 0.65, cg * 0.65, cb * 0.65, 0.55); // Lv3: 三圈目 (広く・ゆっくり)
  pillarSpawn(t.pos, cr, cg, cb, t.level === 3 ? 1.35 : 1.1); // 柱も段ごとに育つ
  for (let i = 0; i < 8; i++) {
    // 柱に沿って立ちのぼる光の粒 (grav は上向き速度をゆっくり消すだけ)
    const a = Math.random() * Math.PI * 2, rr = 0.3 + Math.random() * 0.35;
    _tv.set(t.pos.x + Math.cos(a) * rr, t.pos.y + 0.2, t.pos.z + Math.sin(a) * rr);
    _tv2.set((Math.random() - 0.5) * 0.4, 2.0 + Math.random() * 1.2, (Math.random() - 0.5) * 0.4);
    fxSpawn({ life: 0.55 + Math.random() * 0.3, size0: 0.16, size1: 0.02, grav: 1.2,
      r: cr * 0.9, g: cg * 0.9, b: cb * 0.9, pos: _tv, vel: _tv2 });
  }
  _tv.copy(t.pos); _tv.y += 2.2;
  fxSparks(_tv, 12);
  fxSpawn({ life: 0.35, size0: 2.2, size1: 0.6, r: cr * 0.7, g: cg * 0.7, b: cb * 0.7, pos: _tv });
}

// T: 選んだ置き場の塔の狙い方を切り替える (先頭 → 一番強い → 一番近い → 先頭)。塔ごとに持つ。
function cycleAim() {
  const i = S.selectedSlot;
  if (i < 0) { showMsg('Tab か クリックで置き場を選んでください'); return; }
  const t = towers.find(t => t.slot === i);
  if (!t) { showMsg('この置き場には塔がありません'); return; }
  t.aimMode = ((t.aimMode || 0) + 1) % AIM_MODES.length;
  // 切り替えの合図 (I40 3周目): 地面に狙い方の色の小さな光の輪 (既存プールの使い回し・draw call +0)。
  const ac = AIM_RGB[t.aimMode];
  _tv.copy(t.pos); _tv.y += 0.15;
  ringSpawn(_tv, 2.0, ac[0], ac[1], ac[2]);
  sfx.aimSwitch(); // 歯車が掛かる小さな機械音
  showMsg(`${TOWERS[t.type].name} の狙い方: ${AIM_MODES[t.aimMode]}`);
}

// X: 選んだ置き場の塔を売る (投資した額の半分ほど戻る)。塔と範囲の輪を消して、小さな光の輪と火花。
function sellSelected() {
  const i = S.selectedSlot;
  if (i < 0) { showMsg('Tab か クリックで置き場を選んでください'); return; }
  const idx = towers.findIndex(t => t.slot === i);
  if (idx < 0) { showMsg('この置き場には塔がありません'); return; }
  const t = towers[idx];
  const refund = Math.round(t.invested / 2);
  S.money += refund;
  pulseMoney(); // お金が増える時の小さな光の印 (HUD)
  scene.remove(t.group);
  scene.remove(t.rangeRing);
  // geometry だけ破棄する (enemyMat などは共有なので触らない)
  t.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  t.rangeRing.geometry.dispose();
  towers.splice(idx, 1);
  // 売った所の合図: 地面を走る淡い桃の輪 + 塔の上に小さな火花
  _tv.copy(t.pos); _tv.y += 0.15;
  ringSpawn(_tv, 2.2, 1.5, 1.1, 1.2);
  _tv.copy(t.pos); _tv.y += 1.2;
  fxSparks(_tv, 8);
  _tv.copy(t.pos); _tv.y += 1.0;
  fxMoneyMark(_tv, refund); // 売った所から小さな光が立ちのぼる (お金が増える・I26 3周目で星も戻った額に合わせる)
  sfx.sell(); // 売る音 (2 音が下がり + 金貨)
  showMsg(`${TOWERS[t.type].name} を売った (+${refund}金)`);
}

// お金が足りない時の知らせ (I05 3周目): 金の表示が朱く震える (warn + deny・0.45 秒)。
// 局所的な表示だけで、画面全体の点滅はしない (点滅の決まり)。
function flashMoney() {
  const el = document.getElementById('money');
  el.classList.remove('deny');
  void el.offsetWidth; // リフローを強制してアニメーションをやり直す
  el.classList.add('warn', 'deny');
  setTimeout(() => el.classList.remove('warn', 'deny'), 450);
}
// 塔の板の赤い合図 (I05 3周目): お金が足りない時に押した板が朱く震う (0.45 秒)。
// 「どの塔の値段が足りないか」が板の位置まで読める (メッセージ + 金の震えと合わせて 3 種)。
function flashTowerBtn(type) {
  const el = document.getElementById('towerbtn' + type);
  if (!el) return;
  el.classList.remove('deny');
  void el.offsetWidth;
  el.classList.add('deny');
  setTimeout(() => el.classList.remove('deny'), 450);
}
// お金が増える時の小さな光の印 (HUD): 金の表示の右で小さな光の火花が立ちのぼって消える。
// 0.7 秒の局所的な表示だけで、画面全体の点滅はしない (点滅の決まり)。
// I05 3周目: 金の表示の数字自身も少しだけ大きく温かく弾む (増えた量が数字で読める)。
function pulseMoney() {
  const el = $('moneyfx');
  if (el) {
    el.classList.remove('gain');
    el.getBoundingClientRect(); // リフローを強制してアニメーションをやり直す
    el.classList.add('gain');
  }
  const m = $('money');
  if (m) {
    m.classList.remove('pop');
    void m.offsetWidth;
    m.classList.add('pop');
  }
}
// 命が減る時の知らせ: 命の表示が朱く (warn・0.6 秒) + 命の帯が朱く光る (hurt・0.65 秒)。
// 帯の光は局所的 (点滅の決まり)。灯台の赤いふち (world.flicker) と -N の浮き文字はそのまま。
function flashLives() {
  const el = document.getElementById('lives');
  el.classList.add('warn');
  const bar = document.getElementById('livesbar');
  if (bar) {
    bar.classList.remove('hurt');
    void bar.offsetWidth;
    bar.classList.add('hurt');
    setTimeout(() => bar.classList.remove('hurt'), 650);
  }
  setTimeout(() => el.classList.remove('warn'), 600);
}

// ---- お金と命の浮き文字 (I05 2周目) ----
// 倒した時に「+N」(敵ごとに違うお金が読める)・灯台に着かれた時に「-N」(ふつう 1・大きい 3)・
// 波くりあ時に「+20」(金の表示の上)。DOM のプール 14 個 + CSS animation だけを使う
// (毎フレームの計算も新しい object も作らない・pool が満杯の時は古い物から上書き)。
// #floats は pointer-events:none なのでクリックは素通りする (回 14 の置き場選択を塞がない)。
const FLOAT_MAX = 14;
const floatPool = []; // { el, until } (until = performance.now の ms)
const _fv = new THREE.Vector3();
const _fpos = { x: 0, y: 0 };
// 3D の位置を画面の px に写す。カメラの後ろや画面外なら null (浮き文字を出さない)
function projectToScreen(pos) {
  _fv.copy(pos).project(camera);
  if (_fv.z > 1 || _fv.z < -1) return null;
  _fpos.x = (_fv.x * 0.5 + 0.5) * window.innerWidth;
  _fpos.y = (-_fv.y * 0.5 + 0.5) * window.innerHeight;
  if (_fpos.x < -60 || _fpos.x > window.innerWidth + 60 ||
      _fpos.y < -60 || _fpos.y > window.innerHeight + 60) return null;
  return _fpos;
}
function spawnFloatScreen(x, y, text, cls) {
  const host = $('floats');
  if (!host) return;
  const now = performance.now();
  let f = null;
  for (const p of floatPool) if (p.until <= now) { f = p; break; } // 空きから使う
  if (!f) {
    if (floatPool.length < FLOAT_MAX) {
      const el = document.createElement('span');
      el.className = 'float';
      host.appendChild(el);
      f = { el, until: 0 };
      floatPool.push(f);
    } else {
      f = floatPool[0];
      for (const p of floatPool) if (p.until < f.until) f = p; // 一番古い物の上書き
    }
  }
  f.el.textContent = text;
  f.el.className = 'float ' + cls;
  f.el.style.left = Math.round(x) + 'px';
  f.el.style.top = Math.round(y) + 'px';
  void f.el.offsetWidth; // リフローを強制して animation を最初から走らせる
  f.el.classList.add('run');
  f.until = now + 950;
}
function spawnFloatWorld(pos, text, cls) {
  const p = projectToScreen(pos);
  if (!p) return;
  spawnFloatScreen(p.x, p.y, text, cls);
}
function clearFloats() {
  for (const p of floatPool) { p.until = 0; p.el.classList.remove('run'); }
}

// ---- 弾 (InstancedMesh + 使い回し・回 31) ----
// 針と砲弾はそれぞれ固定容量の InstancedMesh 1 個ずつ (撃つたびに mesh を作らない・
// draw call は弾の数が増えない)。弾はデータ (pos ベクトル) で持ち、更新ループの後に
// writeProjInstances で matrix を一度に書き直す。見た目は従来通り (同じ geometry/material)。
const projGeo = new THREE.SphereGeometry(0.09, 8, 8);
const projMat = new THREE.MeshStandardMaterial({ color: 0xffd9b0, emissive: C.ember, emissiveIntensity: 3.5 });
// 爆破塔の弾 (砲弾): 暗い鉄の玉 + 炉橙の光帯 (I07 2 周目: 2.2→2.6 で輝度 0.88→1.04、閾値 0.82 の上で余裕を持つ)
const shellGeo = new THREE.SphereGeometry(0.16, 10, 10);
const shellMat = new THREE.MeshStandardMaterial({ color: 0x5a3a28, emissive: C.ember, emissiveIntensity: 2.6 });
// 容量の目安: 連針塔 9 本 Lv3 (5.25 発/秒 × 寿命 1.2 秒) ≈ 57 発・爆破塔 9 本 ≈ 11 発 (test_proj.mjs)。
// 点検の「飛んでいる弾」は mesh 名では数えられないので、弾の数は getState().projectiles が正。
const NEEDLE_MAX = 160;
const SHELL_MAX = 48;
const needleIM = new THREE.InstancedMesh(projGeo, projMat, NEEDLE_MAX);
needleIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
needleIM.frustumCulled = false;
needleIM.count = 0;
scene.add(needleIM);
const shellIM = new THREE.InstancedMesh(shellGeo, shellMat, SHELL_MAX);
shellIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
shellIM.frustumCulled = false;
shellIM.count = 0;
scene.add(shellIM);
// 着弾点の薄い印 (I08 2 周目): 砲弾が飛んでいる間、着弾予定の所に扫射の半径の薄い輪を出す。
// 「どこに落ちるか」が読みやすくなり、扫射の半径もその場で読める。固定容量の使い回し (弾と同じ流儀)。
const MARK_MAX = 48;
// I08 3 周目: 外輪 (扫射の半径) + 内の核の点 (正確な着弾点) の二重輪に合わせた。
// 「どの位の広さで・どこに」が 1 枚で読める。draw call は unchanged (同じ InstancedMesh)。
const markGeo = mergeGeos([
  (() => { const g = new THREE.RingGeometry(0.86, 1, 36); g.rotateX(-Math.PI / 2); return g; })(),
  (() => { const g = new THREE.RingGeometry(0.26, 0.36, 20); g.rotateX(-Math.PI / 2); return g; })(),
]);
const markMat = new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const markIM = new THREE.InstancedMesh(markGeo, markMat, MARK_MAX);
markIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
markIM.frustumCulled = false;
markIM.renderOrder = 3;
markIM.count = 0;
for (let i = 0; i < MARK_MAX; i++) markIM.setColorAt(i, new THREE.Color(0, 0, 0));
scene.add(markIM);
const projectiles = []; // { kind:'needle'|'shell', pos, target, dmg, life, ... } (mesh は持たない)
const _pm = new THREE.Matrix4();
function writeProjInstances() {
  let n = 0, s = 0;
  for (const p of projectiles) {
    _pm.makeTranslation(p.pos.x, p.pos.y, p.pos.z);
    if (p.kind === 'shell') { if (s < SHELL_MAX) shellIM.setMatrixAt(s++, _pm); }
    else if (n < NEEDLE_MAX) needleIM.setMatrixAt(n++, _pm);
  }
  needleIM.count = n;
  shellIM.count = s;
  needleIM.instanceMatrix.needsUpdate = true;
  shellIM.instanceMatrix.needsUpdate = true;
}
function clearProjectiles() {
  projectiles.length = 0;
  // phase が変わると updateGame が止まるので、ここで隠す (空に弾が残って見えないように)
  needleIM.count = 0;
  shellIM.count = 0;
  markIM.count = 0; // 着弾点の印も一緒に隠す
}
function fire(tower, target) {
  const cfg = tower.cfg;
  if (tower.type === 2) {
    // 砲弾: 着弾点へ放物線 (弧の高さは距離に比例)
    // プールがいっぱいの時は一番古い砲弾を外す (実際には満たない: 塔 1 本 ≈ 1〜2 発在 flight)
    let shells = 0;
    for (const p of projectiles) if (p.kind === 'shell') shells++;
    if (shells >= SHELL_MAX) {
      const oi = projectiles.findIndex((p) => p.kind === 'shell');
      if (oi >= 0) projectiles.splice(oi, 1);
    }
    const pos = new THREE.Vector3().copy(tower.pos);
    pos.y += 2.1;
    const dist = pos.distanceTo(target.pos);
    projectiles.push({
      kind: 'shell', pos, target, dmg: cfg.dmg, splash: cfg.splash, splashDmg: cfg.splashDmg,
      start: pos.clone(), aim: target.pos.clone(), t: 0,
      T: Math.max(0.3, dist / 12), arcH: 1.6 + dist * 0.14, trailFrom: pos.clone(),
    });
    tower.tip.getWorldPosition(_tv);
    _mdir.copy(target.pos).sub(_tv);
    if (_mdir.lengthSq() < 1e-8) _mdir.set(0, 0, 1); else _mdir.normalize();
    fxMuzzle(_tv, _mdir, true); // 爆破塔の口 (heavy: 深く大きな光・I06 4周目)
    smokeSpawn(_tv, 0.5, 0.5); // 銃身の煙 (小さな塊がひと息。道と敵を隠さない量)
    tower.tip.scale.setScalar(2.6); // 口の光 (少しだけ)
    sfx.shootCannon(tower.pos, tower.level); // 爆破塔の撃つ音 (低い「ドン」・位置音・段ごとに重たくなる)
    return;
  }
  // 針弾: プールがいっぱいの時は一番古い針を外す (実際には満たない)
  let needles = 0;
  for (const p of projectiles) if (p.kind === 'needle') needles++;
  if (needles >= NEEDLE_MAX) {
    const oi = projectiles.findIndex((p) => p.kind === 'needle');
    if (oi >= 0) projectiles.splice(oi, 1);
  }
  const pos = new THREE.Vector3().copy(tower.pos);
  pos.y += 1.9;
  projectiles.push({ kind: 'needle', pos, target, dmg: cfg.dmg, life: 1.2, trailFrom: pos.clone() });
  tower.tip.scale.setScalar(2.2); // 口の光 (少しだけ)
  sfx.shootNeedle(tower.pos, tower.level); // 連針塔の撃つ音 (短い「キッ」・位置音・段ごとに高く)
  // 針の口から光の粒 (muzzle・撃つ向きへ小さな粒がはねる)
  _tv.set(0, 0.02, 1.0);
  tower.head.updateMatrixWorld();
  tower.head.localToWorld(_tv);
  _mdir.copy(target.pos).sub(_tv);
  if (_mdir.lengthSq() < 1e-8) _mdir.set(0, 0, 1); else _mdir.normalize();
  fxMuzzle(_tv, _mdir);
}

// 雷導塔: 玉から最初の敵へ光の筋 → 近くの敵へ次々に跳ねる (jumps 回まで・距離は jumpRange・傷は falloff で減る)。
// 硬い敵 (big = ゴーレムの受け皿) には hardBonus 倍の傷。空の敵も対象 (今の所全員地上)。
// I11 2周目: 傷は即時のまま、光の筋と火花だけ順次出現 (arcQueue) にして「跳ね」を読めるようにした。
const _chainFrom = new THREE.Vector3();
function fireChain(t, first) {
  const cfg = t.cfg;
  sfx.shootChain(t.pos, t.level); // 雷導塔の撃つ音 (はじける電気・位置音)
  t.tip.getWorldPosition(_chainFrom);
  t.tip.scale.setScalar(2.4); // 玉の flash (口の光と同じ控えめな量)
  fxSpawn({ life: 0.18, size0: 1.4, size1: 0.4, r: 0.7, g: 0.9, b: 1.5, pos: _chainFrom });
  const hit = new Set();
  let cur = first;
  let dmg = cfg.dmg;
  _tv2.copy(_chainFrom);
  for (let j = 0; j <= cfg.jumps && cur; j++) {
    _tv.copy(cur.pos); _tv.y += 0.5 * cur.scale;
    // 見た目は j × ARC_STAGGER 秒ずつずらして出現 (跳ねが順に読める)。傷はここで即時。
    arcQueue.push({ t: j * ARC_STAGGER, a: _tv2.clone(), b: _tv.clone(), hit: _tv.clone(), big: !!cur.big, j });
    damageEnemy(cur, dmg * (cur.big ? cfg.hardBonus : 1), false, 1); // 雷の光は淡い青で光る
    hit.add(cur);
    _tv2.copy(_tv);
    dmg *= cfg.falloff;
    // 次は hit 以外で jumpRange 内の最も近い敵へ
    let best = null, bd = cfg.jumpRange * cfg.jumpRange;
    for (const e of enemies) {
      if (hit.has(e) || e.dead) continue;
      const d2 = e.pos.distanceToSquared(cur.pos);
      if (d2 <= bd) { bd = d2; best = e; }
    }
    cur = best;
  }
}

// 敵に傷 (HP 0 で倒して配列から外す)。爆発の掃射でも使う。
// fast = 速く撃つ塔 (連針塔) の直撃。硬い敵 (hard = ゴーレム) は傷を減らす。
function damageEnemy(e, dmg, fast = false, glow = 0) {
  if (fast && e.hard) dmg *= 0.5;
  e.hp -= dmg;
  e.flash = 1;
  fxHitGlow(e, glow); // 当たった敵が少し光る (glow: 0 暖色 / 1 淡い青・霜と雷導)
  if (e.hp <= 0 && !e.dead) {
    e.dead = true;
    const idx = enemies.indexOf(e);
    if (idx >= 0) enemies.splice(idx, 1);
    killEnemy(e);
  }
}

// 砲弾の爆発: 直撃 + 当たった所の周りの地上の敵にまとめて傷 (空の敵は外)
function explodeAt(p) {
  const pos = p.pos;
  sfx.hit(1.5, p.pos); // 当たる音 (砲弾の着弾は大きい「カッ」+ 低いドスン・位置音)
  // 焼け跡の地面の高さ: 標的の道の surface から取る (跳ねている途中でも地面に座る)
  let gy = pos.y;
  if (p.target && !p.target.air) {
    world.sample(p.target.d, _sv, _dir, p.target.route);
    gy = _sv.y;
  }
  fxExplosion(pos, p.splash, gy);
  // I06 4周目: 直撃の合図に小さな星 (扫射の火花と区別できる。「当たった」が直撃か扫射か一目で分かる)。
  // 星は flash プールの使い回し (一瞬で消える・道と敵を隠さない量)。
  const direct = p.target && !p.target.dead && !p.target.air;
  if (direct) {
    flashSpawn({ life: 0.08, size0: 1.15, size1: 0.3, r: 1, g: 0.85, b: 0.55, pos });
    damageEnemy(p.target, p.dmg);
  }
  const r2 = p.splash * p.splash;
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    if (e === p.target || e.air) continue;
    if (e.pos.distanceToSquared(pos) <= r2) damageEnemy(e, p.splashDmg);
  }
}

function killEnemy(e) {
  // 倒す音 (敵ごとに違う・位置音。小さいスライムは高い音)
  if (e.boss) sfx.killBoss(e.pos);
  else if (e.golem) sfx.killGolem(e.pos);
  else if (e.slime) sfx.killSlime(e.scale, e.pos);
  else if (e.air) sfx.killBird(e.pos);
  else sfx.killWalker(e.big, e.pos);
  if (e.boss) {
    // ボス撃破: 連鎖爆発の列 (回 118: 2.4 秒かけて分散・半透明の勝利オーバーレイ越しに見える) → 勝利画面 (RULES「ボスを倒したら勝利」)
    startBossDeathFx(e.pos);
    S.money += e.reward;
    S.kills++;
    boss = null;
    towerStopT = 0; // 勝利したら塔を止めない (次のゲームでも止まったままにならないように)
    S.phase = 'victory';
    sfx.victory(); // 勝ちの音 (明るい 4 音)
    world.victoryBurst(); // 勝ちの光: 灯台の光が大きく広がる (I37・点滅の決まりを守る)
    world.bossMood(false); // 気分光はゆっくり通常へ戻る (1.2 秒・I42)
    // 勝ちの場面 (I42): カメラが 3.2 秒かけて灯台へ寄る (光の輪と合わせて)
    _tv.copy(world.lighthousePos); _tv.y += 7;
    focusCamera(_tv, 3.2);
    showResult('勝利！ 灯台の光は守られた', true);
    return;
  }
  if (e.golem) {
    // 石が割れて散る: 石のかけらが落下 (地面で一度はねる) + 埃の光の粒 + 鉄岩の暗い輪
    fxStoneBurst(e.pos, e.scale);
    burstStones(e.pos, Math.round(7 * e.scale) + 4, e.pos.y + 0.05, e.scale * 0.8);
  } else if (e.slime) {
    // 雲の粒になって散る。大きいのは倒すと小さなスライム 2 つに分かれる (同じ道の上・少しずらして)。
    fxCloudBurst(e.pos, e.scale);
    if (e.split) {
      const lo = Math.max(0.2, e.d - 0.5);
      const hi = Math.min(world.pathLenFor(e.route) - 1.2, e.d + 0.5);
      spawnSlime(lo, true, e.maxHp * 0.35, e.route);
      spawnSlime(hi, true, e.maxHp * 0.35, e.route);
      // 分裂の輪: 子が現れる 2 箇所に柔らかな桃の輪 (輪プール使い回し・ブルーム閾値未満)
      world.sample(lo, _tv, _bv, e.route);
      ringSpawn(_tv, 1.1, 1.15, 0.92, 0.98, 0.5);
      world.sample(hi, _tv, _bv, e.route);
      ringSpawn(_tv, 1.1, 1.15, 0.92, 0.98, 0.5);
    }
  } else if (e.air) {
    // ゼンマイの鳥: 羽根と歯車が落ちる (羽は舞い降りる・歯車は道まで落ちてはねる)。
    // 空の道 (stage 2/3) の鳥は落ちる先が海なので gy を渡さず空中で溶ける (従来通り)。
    let gy = null;
    if (!e.airPath) { world.sample(e.d, _bv, _dir, e.route); gy = _bv.y + 0.05; }
    burst(e.pos, 4, gy, 1.7, gy === null ? 1 : 0.25);
    burstFeathers(e.pos, 6);
  } else {
    // ゼンマイの歩き手: 歯車とばねが散る (道の上に一度はねて座ってから溶ける・I26 3周目)
    const gy = e.pos.y + 0.05;
    burst(e.pos, e.big ? 10 : 6, gy, 1.5);
    burstSprings(e.pos, e.big ? 5 : 3, gy, 1.6);
  }
  S.money += e.reward;
  S.kills++;
  S.waveMoney += e.reward; S.waveKills++; // この波の稼ぎの集計 (波くりあの知らせに使う・I05 4周目)
  // お金が増える時の小さな光の印 (HUD の火花 + 倒した所から立ちのぼる小さな光)
  pulseMoney();
  fxMoneyMark(e.pos, e.reward);
  // 増えたお金の浮き文字 (I05 2周目): 倒した所から「+N」が立ちのぼる。
  // reward は敵ごとに違うので、大きい物 (+30 以上) は大きな文字で差が見える。
  _tv.copy(e.pos); _tv.y += 1.1 * (e.scale || 1);
  spawnFloatWorld(_tv, `+${e.reward}`, e.reward >= 30 ? 'gain big' : 'gain');
}

// ---- 波 ----
function startWave() {
  S.wave++;
  S.phase = 'wave';
  const st = stageDef();
  const w = st.waves[S.wave - 1]; // 波の表からこの波の構成を読む
  S.toSpawn = w.walker || 0;
  S.toSpawnSlime = w.slime || 0;
  S.toSpawnBird = w.bird || 0;
  S.toSpawnBig = w.golem || 0;
  S.spawnedCount = 0;
  S.spawnT = 0;
  S.tickSec = 0; // カウントダウンの音の秒リセット (I03 3周目)
  S.waveMoney = 0; S.waveKills = 0; // この波の稼ぎの集計をやり直す (I05 4周目)
  S.waveHp = st.hpBase + S.wave * st.hpPer;
  S.waveSpeed = st.speedBase + S.wave * st.speedPer;
  const parts = waveParts(w);
  // 波の名前 (I21 3周目): 表の note があれば 構成の前に出す (最後の波も同じ)
  const note = w.note ? `${w.note} ・ ` : '';
  sfx.waveStart(); // 波の始めの音 (門から群れが出る呼び)
  // 波の始めの大きな表示 (I32): 「波 N / 波の数」を大きく・したに構成を出す (滑らかに出て消える)
  // 最後の波 (I42): 「最後の波」と大きく出し、門の光膜が盛り上がる (群れが光る門から出る)。
  if (S.wave === S.wavesInStage) {
    showBanner('最後の波', `波 ${S.wave} ／ ${S.wavesInStage} ・ ${note}${parts.join(' ・ ')}`, true);
    world.gateSurge(0.9);
    // 道の灯が盛上がる (I42 3周目): 道の灯がゆっくり明るくなる (立ち 0.6 秒 → 保ち →
    // 消え 1.6 秒・world.js の pathFlare の包絡)。局所的な小さな面だけで点滅の決まりを守る。
    // 「群れが光る門から 光の道一直線に出てくる」が 画面全体で読める。
    world.pathFlare(0.8);
    // 門の衝撃の輪を 3 圈 ずらして出す (I42 3周目・プール使い回し)。
    // 1 圈目だけ火花を伴う (門が 「pop」と 開く 読み)。
    for (let i = 0; i < 3; i++) {
      queueFx(i * 0.4, () => {
        _tv.copy(world.gatePos); _tv.y += 1.2;
        ringSpawn(_tv, 5 + i * 2.5, 2.2, 1.15, 0.6, 0.5);
        if (i === 0) fxSparks(_tv, 10);
      });
    }
  } else {
    showBanner(`波 ${S.wave} ／ ${S.wavesInStage}`, `${note}${parts.join(' ・ ')}`);
    // 門の応え (I03 4周目): ふつうの波でも門の光膜がゆっくり明るくなる + 門に薄い炉橙の輪
    // が 1 圈立つ («門が開いて 群れが出る» が 毎波 読める)。N/Space で早く呼んだ時の
    // 応えにもなる。最後の波は上の大きな盛り上がりなので、ここは抑えめ (0.35)。
    // 輪はプール使い回し (draw call +0・0.55 秒で消える)。
    world.gateSurge(0.35);
    _tv.copy(world.gatePos); _tv.y += 1.0;
    ringSpawn(_tv, 3.4, 2.2, 1.15, 0.6, 0.55);
  }
}
// 波の構成 (表の 1 行) を「歩き手 ×N + スライム ×N + 鳥 ×N + ゴーレム ×N」の表示 Parts にする
function waveParts(w) {
  const parts = [`歩き手 ×${w.walker || 0}`];
  if (w.slime) parts.push(`スライム ×${w.slime}`);
  if (w.bird) parts.push(`鳥 ×${w.bird}`);
  if (w.golem) parts.push(`ゴーレム ×${w.golem}`);
  return parts;
}
// 波の進み (I03 2周目): 波の間に 場にいる数 / まだ出ていない数 / くり上がった割合を出す。
// 総数は波の表から読む (startWave と同じ表なのでズレない)。スライムの分裂で場にいる数が
// 表の総数を超えうるので、割合は 0..1 に clamp する。
function waveProgress() {
  const st = stageDef();
  const w = st.waves[Math.min(st.waves.length, Math.max(1, S.wave)) - 1];
  const total = (w.walker || 0) + (w.slime || 0) + (w.bird || 0) + (w.golem || 0);
  const pending = S.toSpawn + S.toSpawnSlime + S.toSpawnBird + S.toSpawnBig;
  const done = Math.min(total, Math.max(0, total - pending - enemies.length));
  return { total, pending, done, ratio: total > 0 ? done / total : 0 };
}
// 敵の印 (I34・次の波の予告用小さな SVG)。ART の色の組み (真鍮・桃雲・鉄岩・炉橙・苔緑)
// だけで描く。形の決まり (顔なし・歯車とばねの機械・雲の粒・割れた石) を小さく読みやすくした物。
const ENEMY_MARKS = {
  walker: {
    name: '歩き手',
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">` +
      `<path d="M8.5 19.5 V21.6 M14 19.5 V21.6" stroke="#6e5f55" stroke-width="2" stroke-linecap="round"/>` +
      `<rect x="6" y="11" width="12" height="8.6" rx="2" fill="#c08a4f"/>` +
      `<rect x="8.2" y="7.6" width="5.2" height="3.6" rx="1.2" fill="#a9825b"/>` +
      `<circle cx="16.9" cy="8.5" r="3.1" fill="none" stroke="#e0b184" stroke-width="1.5"/>` +
      `<path d="M16.9 4.1 V5.4 M16.9 11.6 V12.9 M12.5 8.5 H13.8 M20 8.5 H21.3" stroke="#e0b184" stroke-width="1.4" stroke-linecap="round"/>` +
      `<circle cx="16.9" cy="8.5" r="0.9" fill="#6e5f55"/></svg>`,
  },
  slime: {
    name: 'スライム',
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">` +
      `<circle cx="7.1" cy="15.6" r="3.4" fill="#f0b9c3"/>` +
      `<circle cx="16.9" cy="15.6" r="3.4" fill="#f0b9c3"/>` +
      `<circle cx="12" cy="13.8" r="5.2" fill="#f6dce1"/>` +
      `<circle cx="12" cy="7.7" r="2.6" fill="#f6dce1"/>` +
      `<circle cx="9.2" cy="11.2" r="1.1" fill="#fff2e4" opacity="0.8"/></svg>`,
  },
  bird: {
    name: '鳥', air: true,
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">` +
      `<path d="M11 12.5 L3.5 5.5 L11.5 10.5 Z" fill="#e0b184"/>` +
      `<path d="M13 12.5 L20.5 5.5 L12.5 10.5 Z" fill="#e0b184"/>` +
      `<ellipse cx="12" cy="14.2" rx="4.6" ry="3.2" fill="#c08a4f"/>` +
      `<path d="M16.4 13.1 L20.6 14.4 L16.4 15.9 Z" fill="#ff8a4a"/>` +
      `<circle cx="12" cy="14.2" r="1.5" fill="#6e5f55"/>` +
      `<path d="M9.8 17.6 L8.8 20.4 M13.2 17.6 L14.2 20.4" stroke="#a9825b" stroke-width="1.3" stroke-linecap="round"/></svg>`,
  },
  golem: {
    name: 'ゴーレム',
    svg: `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">` +
      `<path d="M6.6 21.6 L5.6 15.6 L10 14.2 L11 21.6 Z" fill="#5a4e45"/>` +
      `<path d="M13 21.6 L14 14.2 L18.4 15.6 L17.4 21.6 Z" fill="#6e5f55"/>` +
      `<path d="M5 15.2 L7 8.6 L17 8.6 L19 15.2 L12 17.2 Z" fill="#8d8073"/>` +
      `<path d="M9 8.2 L10 3.6 L15 4.1 L15.6 8.2 Z" fill="#6e5f55"/>` +
      `<circle cx="8.6" cy="12.2" r="1.1" fill="#7fa860"/>` +
      `<circle cx="15.7" cy="10.6" r="0.9" fill="#7fa860"/></svg>`,
  },
};
// 次の波の予告のパネルの中身 (I34): 敵の印と数。空の敵が来る時は「空から!」行をはっきり出す。
// 波の番号も出す (I03 3周目): 「次の波 3 ／ 8」として何番目の波か一目で分かる。
// 波の名前と初出の印 (I21 3周目): 表に note があれば見出しの下に出す。
// seen (このゲームで既に出た敵の種類) に無い種類には印の上に小さな «初» の印を付けて
// 「次の波に新しい物が出る» を準備の時間に読ませる (数と出現の間隔は変えない)。
function wavePreviewHTML(w, nwi = 0, wavesInStage = 0, seen = null) {
  const rows = [];
  const add = (kind, n) => {
    const m = ENEMY_MARKS[kind];
    const isNew = seen && !seen.includes(kind);
    rows.push(`<span class="wp-e${m.air ? ' air' : ''}">${m.svg}${m.name} <b>×${n}</b>${isNew ? '<i class="wp-new">初</i>' : ''}</span>`);
  };
  if (w.walker) add('walker', w.walker);
  if (w.slime) add('slime', w.slime);
  if (w.bird) add('bird', w.bird);
  if (w.golem) add('golem', w.golem);
  let html = `<div class="wp-t">次の波${nwi ? ` ${nwi} ／ ${wavesInStage}` : ''}</div>`;
  if (w.note) html += `<div class="wp-note">${w.note}</div>`;
  html += `<div class="wp-e-row">${rows.join('')}</div>`;
  if (w.bird) {
    html += `<div class="wp-air">空から ${w.bird} 匹 ・ 鳥は空を飛ぶ (爆破塔と霜塔は撃てない)</div>`;
  }
  return html;
}
// 波の進みの点 (I03 3周目): ステージの波の数ぶんの点を 1 列に並べる。
// i < cur = くり上がり (苔緑) ・ i === cur = 今 (炉橙く光る) ・それ未満 = 薄い。
// 作り直しは「波が変わった時だけ」 (updateHUD の dataset.key とセットで使う)。
function wavePipsHTML(cur, wavesInStage) {
  let h = '';
  for (let i = 1; i <= wavesInStage; i++) {
    h += `<i class="${i < cur ? 'done' : i === cur ? 'cur' : ''}"></i>`;
  }
  return h;
}
function endWave() {
  clearProjectiles(); // 波の終わりに空に残った弾を消す (projectiles の数を正しく保つ)
  S.money += WAVE_MONEY;
  pulseMoney(); // お金が増える時の小さな光の印 (HUD)
  // 波くりあのお金の浮き文字 (I05 2周目): 金の表示の上から「+20」が立ちのぼる
  const mel = $('money');
  if (mel) {
    const mr = mel.getBoundingClientRect();
    spawnFloatScreen(mr.left + mr.width / 2, mr.top - 2, `+${WAVE_MONEY}`, 'gain');
  }
  if (S.wave >= S.wavesInStage) {
    if (S.stage === 3) { startBossWave(); return; } // ステージ 3: 10 波の後 → ボスの波
    S.phase = 'stageClear';
    showOverlay('clear', `ステージ ${S.stage} くりあ！`);
    // ステージの終わり: 残りの命と倒した数を出す (I32・Enter か クリックで次へ)。
    // 2 行に分けて順に滑らかに出す (I32 2周目・#clear .cstat の risein)。
    $('clearstats').innerHTML =
      `<div class="cstat">残りの命 ${S.lives} ／ ${S.livesMax}</div>` +
      `<div class="cstat d2">倒した数 ${S.kills}</div>`;
  } else {
    S.phase = 'build';
    S.buildTimer = BUILD_TIME;
    // 波くりあの知らせ (I05 4周目): この波で倒した数と稼いだお金を一緒に出す
    // (倒した数が 0 の時は出さない。「倒すとお金が増える」が波のくりあごとに読める)。
    showMsg(`波 ${S.wave} くりあ ・ お金 +${WAVE_MONEY}` +
      (S.waveKills > 0 ? ` ・ 倒した ${S.waveKills} で +${S.waveMoney}` : ''));
  }
}
// ステージ 3: 10 波を終えたらボスの波 (門の島からゼンマイの巨像が出る)
function startBossWave() {
  S.phase = 'boss';
  spawnBoss();
  towerStopT = 0;
  bossDeathFx = null; // 前の撃破列を残さない (回 118)
  clearFxQueue(); // 前の波のずらし効果を消す (ボスの出現は 自分で ずらす 列を 作り直す・I42 3周目)
  steamGlowT = -1; rageGlowT = -1; chargeGlowT = -1; // 前のゲームの包絡を残さない (I42・回 72)
  // カメラがボスに寄る (ART「ボスが出る時に寄る」): 2 秒かけて 40 へ寄る +
  // 2.6 秒かけて camTarget を門 (ボスの現れる所) へ注視する (I42)。
  // ユーザーがホイールで変えた距離はそのまま (2 秒後には競合せず自由になる)。
  if (camDist > 40) { camZoomFrom = camDist; camZoomTo = 40; camZoomT = 2; }
  _tv.copy(world.gatePos); _tv.y += 2.0;
  focusCamera(_tv, 2.6);
  // 門が盛り上がる (I42): 光膜がゆっくり明るく (立ち 0.6 秒) + 門に衝撃の輪と火花。
  // I42 3周目: 輪を 3 圈 ずらして 大きく 開く (最後の波と同じ 流儀)。
  // 道の灯も 盛上がる (群れはいないが 「ボスの 波だ」が 道まで 読める)。
  world.gateSurge(1);
  world.pathFlare(1);
  for (let i = 0; i < 3; i++) {
    queueFx(i * 0.4, () => {
      _tv.copy(world.gatePos); _tv.y += 1.2;
      ringSpawn(_tv, 7 + i * 3, 2.2, 1.15, 0.6, 0.55);
      if (i === 0) { fxSparks(_tv, 14); pillarSpawn(_tv, 2.2, 1.15, 0.6); }
    });
  }
  // ボスの波の気分光 (I42): 半球光と平行光が 1.2 秒かけて少し暗くなる (点滅の決まり)。
  world.bossMood(true);
  sfx.bossIncoming(); // ボスが来た音 (低い drones)
  // ボスが来たの大きな表示 (I32): 炉橙寄りの色で「ボスが来た」を大きく出す
  showBanner('ボスが来た', 'ゼンマイの巨像が現れた！', true);
  world.flicker();
}

// ---- 画面 (HUD / overlay) ----
const $ = id => document.getElementById(id);
// overlay を滑らかに隠す (I32 2周目「表示は滑らかに出て消える」の「消える」側)。
// .out を付けると CSS (overlayout) が 0.35 秒で透明度 0 へ。pointer-events は
// none なので消えかけの表示がクリックを塞がない。終わったら hidden へ。
let overlayFadeT = 0;
function cancelOverlayFade() {
  clearTimeout(overlayFadeT);
  for (const o of ['title', 'intro', 'clear', 'over']) $(o).classList.remove('out');
}
function hideOverlaySmooth(id, cb) {
  const el = $(id);
  if (!el || el.classList.contains('hidden')) { if (cb) cb(); return; }
  if (el.classList.contains('out')) return; // fade が走っている途中 (二重に進めない)
  el.classList.add('out');
  overlayFadeT = setTimeout(() => {
    el.classList.add('hidden');
    el.classList.remove('out');
    if (cb) cb();
  }, 360);
}
function showOverlay(id, text) {
  cancelOverlayFade(); // 保留中の fade は取り消す (新しい表示と競合しない)
  for (const o of ['title', 'intro', 'clear', 'over']) $(o).classList.add('hidden');
  if (id) { $(id).classList.remove('hidden'); if (text) $(id).querySelector('.big').textContent = text; }
}
// ステージの終わりから次へ (Enter か クリック・I32 2周目): clear を滑らかに隠してから
// 次のステージへ進む。fade の間 (0.36 秒) は phase が stageClear のままで、
// もう一度押しても hideOverlaySmooth の 'out' ガードで二重には進まない。
function advanceFromClear() {
  if (S.phase !== 'stageClear') return;
  hideOverlaySmooth('clear', () => {
    if (S.phase !== 'stageClear') return; // fade の間に状態が変わっていたら進めない
    // Enter で次のステージへ (表に無い = 最後のステージならやり直しから)
    if (S.stage < STAGES.length) {
      S.stage++;
      S.wavesInStage = stageDef().wavesInStage;
      S.wave = 0;
      rebuildWorld(S.stage); // 新しい舞台の島・道・置き場を作り替える
      showIntro();
    } else {
      resetGame();
    }
  });
}
let msgT = 0;
function showMsg(text) { $('wavemsg').textContent = text; msgT = 2.2; }

// 結果の画面 (I37): 勝ち / 負け + 倒した数・漏らした数・残りの命・かかった時間・置いた塔の数。
// 勝ち・負けの両方からこの 1 つを通すので、表示の型がズレない。
// 2周目: 統計をカード (印 + 数字 + 名前) で順に滑らかに出す (HUD の印の流儀・5 色の明度違いだけ)。
// 勝ちは暖色 (win)・負けは寒色 (lose) で同じパネルの光だけ変える。
const RESULT_MARKS = {
  gear: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<circle cx="12" cy="12" r="5.2" fill="none" stroke="#c08a4f" stroke-width="2.4"/>` +
    `<path d="M12 3.2 V6 M12 18 V20.8 M3.2 12 H6 M18 12 H20.8 M5.8 5.8 L7.8 7.8 M16.2 16.2 L18.2 18.2 M18.2 5.8 L16.2 7.8 M7.8 16.2 L5.8 18.2" stroke="#e0b184" stroke-width="2" stroke-linecap="round"/>` +
    `<circle cx="12" cy="12" r="1.6" fill="#6e5f55"/></svg>`,
  gate: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<path d="M5 21 V10.5 M19 21 V10.5" stroke="#8d8073" stroke-width="2.6" stroke-linecap="round"/>` +
    `<path d="M5 10.5 A7 7 0 0 1 19 10.5" fill="none" stroke="#8d8073" stroke-width="2.2"/>` +
    `<path d="M7.4 21 V12.4 A4.6 4.6 0 0 1 16.6 12.4 V21 Z" fill="#f0b9c3" opacity="0.55"/>` +
    `<path d="M9.5 16.5 H14.5 M10.5 19 H13.5" stroke="#ffd9b0" stroke-width="1.2" stroke-linecap="round" opacity="0.8"/></svg>`,
  lamp: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<path d="M9.4 21 L10.4 12 H13.6 L14.6 21 Z" fill="#8d8073"/>` +
    `<rect x="10" y="8.4" width="4" height="3.6" rx="1" fill="#ff8a4a"/>` +
    `<path d="M12 6.4 V4.6 M7.4 9.8 L5.6 9 M16.6 9.8 L18.4 9" stroke="#ffd9b0" stroke-width="1.5" stroke-linecap="round"/>` +
    `<path d="M8.6 21 H15.4" stroke="#6e5f55" stroke-width="2" stroke-linecap="round"/>` +
    `<circle cx="12" cy="10.2" r="0.9" fill="#fff2e4"/></svg>`,
  glass: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<path d="M7 3.6 H17 M7 20.4 H17" stroke="#c08a4f" stroke-width="2" stroke-linecap="round"/>` +
    `<path d="M8.4 3.6 C8.4 8 11 10.4 12 12 C13 13.6 15.6 16 15.6 20.4 M15.6 3.6 C15.6 8 13 10.4 12 12 C11 13.6 8.4 16 8.4 20.4" fill="none" stroke="#e0b184" stroke-width="1.6"/>` +
    `<path d="M10 18.6 H14 L12 15.4 Z" fill="#f0b9c3" opacity="0.85"/></svg>`,
  coin: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<circle cx="12" cy="12" r="8.6" fill="#c08a4f"/>` +
    `<circle cx="12" cy="12" r="8.6" fill="none" stroke="#8a5f33" stroke-width="1.2"/>` +
    `<circle cx="12" cy="12" r="5.4" fill="none" stroke="#ffd9b0" stroke-width="1.1" opacity="0.85"/>` +
    `<path d="M8.2 8.6 A6.4 6.4 0 0 1 12 6.2" stroke="#fff2e4" stroke-width="1.3" fill="none" stroke-linecap="round" opacity="0.9"/>` +
    `<circle cx="12" cy="12" r="1.5" fill="#ff8a4a"/></svg>`,
  tower: `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">` +
    `<path d="M6.5 20.5 H17.5 L16.2 17.5 H7.8 Z" fill="#8d8073"/>` +
    `<rect x="10.6" y="9" width="2.8" height="8.5" fill="#a9825b"/>` +
    `<rect x="9.3" y="11.4" width="5.4" height="1.3" rx="0.65" fill="#c08a4f"/>` +
    `<rect x="8.5" y="5.5" width="7" height="4" rx="1.2" fill="#c08a4f"/>` +
    `<path d="M15.5 7.5 H19.8" stroke="#ff8a4a" stroke-width="1.7" stroke-linecap="round"/>` +
    `<path d="M21.6 7.5 L18.6 5.8 V9.2 Z" fill="#ff8a4a"/></svg>`,
};
function showResult(bigText, win) {
  const el = $('over');
  el.classList.toggle('win', !!win);
  el.classList.toggle('lose', !win);
  showOverlay('over', bigText);
  const mm = Math.floor(S.timeSec / 60);
  const ss = Math.floor(S.timeSec % 60);
  const time = `${mm}分${String(ss).padStart(2, '0')}秒`;
  const cards = [
    [RESULT_MARKS.gear, S.kills, '倒した数'],
    [RESULT_MARKS.gate, S.leaked, '漏らした数'],
    [RESULT_MARKS.lamp, `${S.lives} / ${S.livesMax}`, '残りの命'],
    [RESULT_MARKS.coin, S.money, '手持ちの金'], // I05 4周目: 残り金も 結果に 出す
    [RESULT_MARKS.glass, time, 'かかった時間'],
    [RESULT_MARKS.tower, towers.length, '置いた塔の数'],
  ];
  $('overstats').innerHTML = cards.map(([ic, v, lab]) =>
    `<div class="ocard"><div class="oicon">${ic}</div><div class="onum">${v}</div><div class="olab">${lab}</div></div>`).join('');
  // どこまで来たかの一行 (負けでは何波までだったかが読める。勝ちならくりあ済み)。
  const wpart = S.wave > 0 ? ` ・ 波 ${S.wave} / ${S.wavesInStage}` : '';
  $('overstage').textContent = win
    ? 'すべてのステージをくりあした ・ 灯台の光は雲の海を見続ける'
    : `ステージ ${S.stage}${wpart} まで`;
}

// 大きな表示 (波の始め・ボスが来た): 立ち → 保 → 消え を CSS animation で滑らかに。
// 同じ表示をやり直す時はクラスを外してリフロー → 付け直すので animation が最初から走る。
function showBanner(main, sub, isBoss) {
  const b = $('banner');
  b.querySelector('.bmain').textContent = main;
  b.querySelector('.bsub').textContent = sub || '';
  b.classList.toggle('boss', !!isBoss);
  b.classList.remove('show');
  void b.offsetWidth;
  b.classList.add('show');
}

// 置き場情報のカードで使う塔の印 (I19 2周目): 塔の板の SVG を init 時に 1 回 clone して
// 文字列として持っておく (毎フレーム outerHTML を読まない・HUD と板の絵がズレない)。
const TOWER_MARK_HTML = {};
for (let t = 1; t <= 4; t++) {
  const mk = $('towerbtn' + t).querySelector('.tmark');
  TOWER_MARK_HTML[t] = mk ? mk.outerHTML : '';
}

// 選んだ置き場と塔の情報 (種類・段・強くする値段・売る値段) をカード形で返す。
// 段は pip (3 つの点) で、強くする値段はお金が足りない時に朱く (poor)、
// 売る値段は桃 (sell)。純粋な文字列生成なので node の抜き出しテストで確かめられる。
function slotInfoHTML() {
  if (S.armedType) {
    // 塔の板でかかえている時: どこに置くかを知らせる
    const base = TOWERS[S.armedType];
    const free = S.selectedSlot >= 0 && !towers.some(t => t.slot === S.selectedSlot);
    return `<div class="si-t">${TOWER_MARK_HTML[S.armedType]}<b>${base.name}</b> をかかえています</div>` +
      `<div class="si-row">${free ? `置き場 ${S.selectedSlot + 1} をクリックで置く` : 'あきの置き場をクリック'} ・ もう一度クリックまたは右クリックでやめる</div>`;
  }
  if (S.selectedSlot < 0) return 'Tab か クリックで置き場を選ぶ';
  const t = towers.find(t => t.slot === S.selectedSlot);
  const head = `置き場 ${S.selectedSlot + 1} / ${world.slots.length}`;
  if (!t) return `<div class="si-t">${head} ・ あき</div><div class="si-row">1〜4 か したの塔の板で塔を置く</div>`;
  const pips = [1, 2, 3].map(i => `<i class="${i <= t.level ? 'on' : ''}"></i>`).join('');
  const base = TOWERS[t.type];
  // 強くする値段とお金が足りない額 (I19 3周目): 足りない時は朱く「N金 足りない」まで出す。
  const cost = upgradeCost(t);
  const poor = S.money < cost;
  const up = t.level < 3
    ? `U で Lv${t.level + 1} へ (<b class="${poor ? 'poor' : ''}">${cost}</b>金${poor ? ` ・ <b class="poor">${cost - S.money}</b>金 足りない` : ''})`
    : '最大段 ・ これ以上強くできない';
  // I12 3周目の «育つ中身» を I19 3周目で «U 後の見通し» にする: 現在 → 次段 の値を
  // 矢印で出す (towerStats の倍率をそのまま読む・U する前に «何が上がるか» が一目で分かる)。
  // 最大段の時は従来通り 現在値だけを出す。
  const f1 = (v) => Math.round(v * 10) / 10;
  const m2 = (v) => Math.round(v * 100) / 100;
  let statRow;
  let slowRow = '';
  if (t.level < 3) {
    const nx = towerStats(t.type, t.level + 1);
    statRow = `<div class="si-row si-up">範囲 ${f1(t.cfg.range)} → <b>${f1(nx.range)}</b> ・ 強さ ×${m2(t.cfg.dmg / base.dmg)} → <b>×${m2(nx.dmg / base.dmg)}</b> ・ 速さ ×${m2(t.cfg.rate / base.rate)} → <b>×${m2(nx.rate / base.rate)}</b></div>`;
    // 霜塔は «次どれほど遅くできるか» も矢印で (I10 3周目の霜の行を一段良く)
    if (t.type === 3) slowRow = `<div class="si-row">霜の輪 ・ 足を <b>${Math.round(t.cfg.slow * 100)}%</b> → <b>${Math.round(nx.slow * 100)}%</b> まで遅くする (${f1(t.cfg.slowTime)} → ${f1(nx.slowTime)}秒) ・ 傷は小さい</div>`;
  } else {
    statRow = `<div class="si-row">範囲 <b>${f1(t.cfg.range)}</b> ・ 強さ ×${m2(t.cfg.dmg / base.dmg)} ・ 撃つ速さ ×${m2(t.cfg.rate / base.rate)}</div>`;
    if (t.type === 3) slowRow = `<div class="si-row">霜の輪 ・ 足を <b>${Math.round(t.cfg.slow * 100)}%</b> まで遅くする (${f1(t.cfg.slowTime)}秒) ・ 傷は小さい</div>`;
  }
  return `<div class="si-t">${TOWER_MARK_HTML[t.type]}<b>${TOWERS[t.type].name}</b> <span class="si-pips">${pips}</span> Lv${t.level}</div>` +
    `<div class="si-row">${head} ・ 狙い方 <b class="aim${t.aimMode || 0}">${AIM_MODES[t.aimMode || 0]}</b> ・ T で切替</div>` +
    statRow +
    slowRow +
    `<div class="si-row">${up}</div>` +
    `<div class="si-row">X で売る (<b class="sell">+${Math.round(t.invested / 2)}</b>金)</div>`;
}

function updateHUD() {
  $('lives').textContent = S.lives;
  $('money').textContent = S.money;
  // 命の最大値 (I19 3周目): 命の数の右の «/ 20» は値が変わった時だけ書く。
  const lmx = $('livesmax');
  if (lmx.dataset.v !== String(S.livesMax)) {
    lmx.dataset.v = String(S.livesMax);
    lmx.textContent = ' / ' + S.livesMax;
  }
  // 命の帯 (I05 2周目): 充填 = 命 / livesMax。割合で色が変わる (苔緑 → 炉橙 → 朱)。
  // 値が変わった時だけ書く (毎フレームの DOM 書きをしない・帯の width は CSS で滑らか)。
  const lf = $('livesfill');
  if (lf) {
    const lr = Math.max(0, S.lives / S.livesMax);
    const lp = Math.round(lr * 1000) / 10;
    if (lf.dataset.pct !== String(lp)) {
      lf.dataset.pct = String(lp);
      lf.style.width = lp + '%';
      lf.className = lr > 0.5 ? '' : (lr > 0.25 ? 'mid' : 'lowf');
    }
    // 命がわずか (25% 以下で 0 より多い): 命の表示の文字だけが朱く脈動 (点滅の決まり)
    $('lives').classList.toggle('low', S.lives > 0 && lr <= 0.25);
    // 命の帯もゆっくり朱く呼吸 (I05 4周目): 帯自身の 2.4 秒の局所的な面だけ
    // (hurt が付いている間は hurt の 0.65 秒が勝つ = 被弾の合図が読める・CSS の並び順で担保)。
    $('livesbar').classList.toggle('lowb', S.lives > 0 && lr <= 0.25);
    // 命がわずかになった瞬間の 一度だけの 知らせ (I05 4周目): 灯台の光は弱まり
    // (setLivesRatio) 帯と文字は朱くなるが、言葉で「危ない」を 一度 伝える。
    // やり直し (resetGame) で lowWarned が 戻る ので 次のゲームでも 出る。
    if (S.lives > 0 && lr <= 0.25 && !S.lowWarned) {
      S.lowWarned = true;
      showMsg('灯台の光が弱ってきた… 命がわずかだ');
    }
  }
  // build の時は「次の波」の番号、wave の時は「今の波」の番号を出す
  const waveShown = S.phase === 'build'
    ? Math.min(S.wavesInStage, S.wave + 1)
    : Math.max(1, S.wave);
  $('wave').textContent = `${waveShown} / ${S.wavesInStage}`;
  $('stage').textContent = `ステージ ${S.stage}`;
  // ステージ名 (I19 3周目): ステージ番号の下に副題を薄く出す (STAGES から読む・変わった時だけ)
  const snm = $('stagenm');
  if (snm.dataset.key !== String(S.stage)) {
    snm.dataset.key = String(S.stage);
    const stg = STAGES[S.stage - 1];
    snm.textContent = stg && stg.title ? stg.title : '';
  }
  // 速さの切り替え (I19 3周目): 1× / 2× の 2 分割ピル。値が変わった時だけセグメントを切り替える。
  const sv = $('speedv');
  if (sv.dataset.spd !== String(S.speed)) {
    const hadSpd = sv.dataset.spd !== undefined; // 初回は弾まない (値が 変わった時だけ)
    sv.dataset.spd = String(S.speed);
    $('spd1').classList.toggle('on', S.speed === 1);
    $('spd2').classList.toggle('on', S.speed === 2);
    sv.classList.toggle('fast', S.speed === 2); // 2倍の時は炉橙く光らせる (I27 2周目)
    // 速さが 変わった時の小さな弾み (I27 3周目): 局所的な 0.35 秒の animation
    // (画面全体の点滅ではない)。CSS の animation のやり直しは remove → リフロー → add。
    if (hadSpd) { sv.classList.remove('pop'); void sv.offsetWidth; sv.classList.add('pop'); }
  }
  // 一時停止の表示 (Esc で入る paused)。毎フレーム phase から切り替えるのでズレない。
  const paused = S.phase === 'paused';
  $('paused').classList.toggle('hidden', !paused);
  // 一時停止のステータス行 (I27 2周目): 途中の状況 (ステージ・波・命・速さ) を一目で。
  // 値が変わった時だけ書く (毎フレームの DOM 書きをしない・回 20 の決まり)。
  if (paused) {
    const ps = $('pausedstats');
    // 波の番号は Esc の前の phase に合わせて出す (build 中に止めた時は「次の波」)。
    const pp = S.prevPhase || S.phase;
    const pWave = pp === 'build' ? Math.min(S.wavesInStage, S.wave + 1) : Math.max(1, S.wave);
    const pkey = `${S.stage}:${pWave}:${S.lives}:${S.speed}`;
    if (ps.dataset.key !== pkey) {
      ps.dataset.key = pkey;
      ps.textContent = `ステージ ${S.stage} ・ 波 ${pWave} / ${S.wavesInStage} ・ 命 ${S.lives} ・ 速さ ${S.speed}×`;
    }
  }
  // 選んだ置き場と塔の情報 (種類・段・強くする値段・売る値段) をカード形に出す (slotInfoHTML)
  $('slotinfo').innerHTML = slotInfoHTML();
  for (let t = 1; t <= 4; t++) {
    const b = $('towerbtn' + t);
    b.classList.toggle('dim', S.money < TOWERS[t].cost);
    b.classList.toggle('armed', S.armedType === t);
    // お金が足りない額を 板の 中にも 出す (I20 3周目): 足りない時だけ 書き、
    // 値が 変わった時だけ DOM に 書く (毎フレームの DOM 書きを しない・回 20 の 決まり)。
    const need = $('towerneed' + t);
    const short = Math.max(0, TOWERS[t].cost - S.money);
    if (need.dataset.n !== String(short)) {
      need.dataset.n = String(short);
      need.textContent = short ? `${short} 足りない` : '';
    }
  }
  // 準備の時間 (build): 残りの秒を HUD に出す (したの大きな表示と上の状態の両方)。
  // 次の波の予告 (I34): 敵の印と数を上中央のパネルに出す (波の表から読む・式での再計算はしない)。
  const bb = $('buildbar');
  const br = $('buildrow');
  const wp = $('wavepreview');
  const wb = $('wavebar');
  if (S.phase === 'build') {
    const left = Math.max(0, Math.ceil(S.buildTimer));
    bb.classList.remove('hidden');
    // 残秒と帯の割合は「変わった時だけ」書く (毎フレームの DOM 書きをしない)
    $('bbleft').textContent = left;
    const pct = Math.round(Math.max(0, Math.min(1, S.buildTimer / BUILD_TIME)) * 1000) / 10;
    const pf = $('buildprogfill');
    if (pf.dataset.pct !== String(pct)) {
      pf.dataset.pct = String(pct);
      pf.style.width = pct + '%';
    }
    // 帯の色を残秒ごとに段階 (I03 4周目): 余裕 (苔緑) → 残り 10 秒 (炉橙) →
    // 残り 5 秒 (朱・urgent の CSS)。数字だけより「残り方」が一目で読める。
    // 書き直しは段が変わった時だけ (毎フレームの DOM 書きをしない)。
    const stageName = left > 10 ? 'calm' : left > 5 ? 'warm' : 'low';
    if (pf.dataset.stage !== stageName) pf.dataset.stage = stageName;
    bb.classList.toggle('urgent', left <= 5);
    br.classList.remove('hidden');
    $('buildleft').textContent = left;
    br.classList.toggle('urgent', left <= 5);
    const st = stageDef();
    const nwi = Math.min(st.wavesInStage, S.wave + 1);
    wp.classList.remove('hidden');
    // パネルの作り直しは「次の波が変わった時」だけ (毎フレーム innerHTML を書かない)
    const key = `${S.stage}:${nwi}`;
    if (wp.dataset.key !== key) {
      wp.dataset.key = key;
      // seen は «このゲームで既に出た敵の種類» (初出の «初» 印に使う・build では増えないので安全)
      wp.innerHTML = wavePreviewHTML(st.waves[nwi - 1], nwi, st.wavesInStage, S.enemyKinds);
    }
    wb.classList.add('hidden');
  } else {
    bb.classList.add('hidden'); br.classList.add('hidden'); wp.classList.add('hidden');
    // 波の進み (I03 2周目): 波の間に 場に出ている数 / まだ出ていない数 と進捗の帯を
    // したの表示に出す (build の buildbar と同じ位置・phase で切り替えるので重ならない)。
    if (S.phase === 'wave') {
      const info = waveProgress();
      wb.classList.remove('hidden');
      const txt = `波 <b>${S.wave}</b> ・ 場 <b>${enemies.length}</b> ・ まだ出ていない <b>${info.pending}</b> ・ 全 <b>${info.total}</b>`;
      const wt = $('wavetext');
      if (wt.dataset.txt !== txt) { wt.dataset.txt = txt; wt.innerHTML = txt; }
      $('waveprogfill').style.width = (info.ratio * 100).toFixed(1) + '%';
    } else wb.classList.add('hidden');
  }
  // 波の進みの点 (I03 3周目): 状態パネルの波の表示の下に ステージの波の数ぶんの点を並べる。
  // build では「次の波」が光り・wave では「今の波」が光る (一時停止は Esc の前の phase に合わせる)。
  // 作り直しは「波が変わった時だけ」 (dataset.key)。build / wave / paused の間だけ表示。
  const wps = $('wavepips');
  const showPips = S.phase === 'build' || S.phase === 'wave' || S.phase === 'paused';
  wps.classList.toggle('hidden', !showPips);
  if (showPips) {
    let cur;
    if (S.phase === 'wave') cur = Math.max(1, S.wave);
    else cur = (S.phase === 'paused' && S.prevPhase !== 'build')
      ? Math.max(1, S.wave)
      : Math.min(S.wavesInStage, S.wave + 1);
    const pkey2 = `${S.stage}:${cur}`;
    if (wps.dataset.key !== pkey2) {
      wps.dataset.key = pkey2;
      wps.innerHTML = wavePipsHTML(cur, S.wavesInStage);
    }
  }
  // ボスの体力の帯 (画面上・RULES): ボスが居る間だけ上中央に出す
  const bb2 = $('bossbar');
  if (boss && (S.phase === 'boss' || S.phase === 'paused')) {
    bb2.classList.remove('hidden');
    const ratio = Math.max(0, boss.hp / boss.maxHp);
    const fill = $('bosshpfill');
    fill.style.width = (ratio * 100).toFixed(1) + '%';
    fill.style.background = ratio > 0.5 ? 'var(--moss)' : ratio > 0.25 ? 'var(--ember)' : '#ff5a3a';
    // 型の表示 (回 26): 蒸気で塔が止まっている間と 暴走中 (rage) を帯の下に出す
    const note = $('bossnote');
    // 突進の表示 (回 72): 溜め «力を溜めている» → 突進 «突進中» を一番先に出す。
    if (boss.windT > 0) {
      note.classList.remove('hidden');
      note.classList.remove('rage');
      note.textContent = '力を溜めている… 次の型は突進';
    } else if (boss.chargeT > 0) {
      note.classList.remove('hidden');
      note.classList.add('rage');
      note.textContent = '突進中！';
    } else if (towerStopT > 0) {
      note.classList.remove('hidden');
      note.classList.remove('rage');
      note.textContent = `蒸気で塔が止まっている ${Math.max(0, towerStopT).toFixed(1)} 秒`;
    } else if (boss.rage) {
      note.classList.remove('hidden');
      note.classList.add('rage');
      note.textContent = '暴走中 ・ 型が変わった';
    } else note.classList.add('hidden');
  } else bb2.classList.add('hidden');
  const wm = $('wavemsg');
  if (msgT > 0) { msgT -= lastDt; wm.style.opacity = 1; }
  // 次の波の予告は #wavepreview パネル (I34) が担当する (同じ情報を二重に出さない)
  else wm.style.opacity = 0;
}

// ---- 入力 ----
const keys = new Set();
// 最初のクリックで音を始める (RULES/ART「最初のクリックか Enter で音を始める」)。
// pointerdown は canvas のクリック・タイトル・塔の板・over 画面のすべてをカバーする。
window.addEventListener('pointerdown', () => initAudio());
window.addEventListener('keydown', (e) => {
  if (e.code === 'Enter') initAudio(); // Enter でも音を始める
  if (e.key === 'Tab') {
    e.preventDefault();
    const n = world.slots.length;
    if (S.phase === 'build' || S.phase === 'wave' || S.phase === 'boss' || S.phase === 'paused') {
      S.selectedSlot = e.shiftKey
        ? (S.selectedSlot <= 0 ? n - 1 : S.selectedSlot - 1)
        : (S.selectedSlot + 1) % n;
    }
    return;
  }
  if (e.code === 'Space') e.preventDefault();
  keys.add(e.code);
  switch (e.code) {
    case 'Digit1': case 'Digit2': case 'Digit3': case 'Digit4':
      if (playing()) placeTower(Number(e.code.slice(-1)));
      break;
    case 'KeyN': case 'Space':
      if (S.phase === 'build') startWave();
      break;
    case 'KeyF':
      // 一時停止中も速さを変えられる (I27 3周目): 再開前に 2倍へ 変えておける。
      // 一時停止のステータス行 (pausedstats) は速さを含むので即座に 新しい値が出る。
      if (playing() || S.phase === 'paused') S.speed = S.speed === 1 ? 2 : 1;
      break;
    case 'KeyU':
      if (playing()) upgradeSelected();
      break;
    case 'KeyX':
      if (playing()) sellSelected();
      break;
    case 'KeyT':
      if (playing()) cycleAim();
      break;
    case 'KeyM': {
      // 音の消し/戻し (I29 2周目)。phase に関わらず効く (タイトルでも消せる)。
      const m = toggleMute();
      showMsg(m ? '音を消した (M で戻す)' : '音を戻した');
      break;
    }
    case 'Escape':
      if (S.phase === 'build' || S.phase === 'wave' || S.phase === 'boss') { S.prevPhase = S.phase; S.phase = 'paused'; }
      else if (S.phase === 'paused') S.phase = S.prevPhase;
      else if (S.phase === 'title' && !$('howto').classList.contains('hidden')) toggleHowto(false);
      break;
    case 'KeyH':
      if (S.phase === 'title') toggleHowto(); // あそびかたのパネル開閉 (I35)
      break;
    case 'Enter':
      if (S.phase === 'title') {
        // パネルを開いている時は Enter はまず閉じる (I41・項目「Enter か Esc で閉じる」)。
        // また Enter で始める (点検の「真ん中をクリック → Enter」の経路はそのまま)。
        if (!$('howto').classList.contains('hidden')) toggleHowto(false);
        else beginGame();
      }
      else if (S.phase === 'intro') startFromIntro(); // ステージの始めの表示は Enter ではじめる (I32)
      else if (S.phase === 'stageClear') advanceFromClear(); // ステージの終わりは Enter か クリックで次へ (I32)
      else if (S.phase === 'gameOver' || S.phase === 'victory') resetGame(true); // やり直しはタイトルへ (I37)
      break;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
// ウィンドウの focus が外れたら押しっぱなしのキーを消す (I45 2周目): W を押したまま
// 別のウィンドウへ移ると keyup が届かず、戻った時にカメラが動き続ける。visibilitychange
// (タブ非表示) でも同じく消す (一時停止は既にあるので、キーの残留だけここで防ぐ)。
window.addEventListener('blur', () => keys.clear());
// タブが隠れたら自動的に一時停止 (I27 2周目・Esc と同じ)。戻っても paused のまま
// (遊びが突然動き出さない。Esc で戻す)。visibilitychange は実際に可視状態が
// 変わった時だけ発火するので、点検や通常遊びには影響しない。
document.addEventListener('visibilitychange', () => {
  if (document.hidden) keys.clear(); // 隠れたら押しっぱなしのキーも消す (I45 2周目)
  if (document.hidden && playing()) { S.prevPhase = S.phase; S.phase = 'paused'; }
});
window.addEventListener('wheel', (e) => {
  // ホイールは目標距離を変える (I45 3周目): camDist は updateCamera がなめらかに追いかける。
  camDistGoal = Math.max(18, Math.min(95, camDistGoal + e.deltaY * 0.03));
}, { passive: true });

const raycaster = new THREE.Raycaster();
const _pickV = new THREE.Vector3();
const _slotPads = () => world.slots.map(s => s.pad);
canvas.addEventListener('click', (e) => {
  if (S.phase === 'title') { beginGame(); return; }
  if (S.phase === 'gameOver' || S.phase === 'victory') { resetGame(true); return; } // やり直しはタイトルへ (I37)
  if (!playing() && S.phase !== 'paused') return; // 遊ぶ時と一時停止中は選べる (Tab と同じ)
  // 置き場をクリックで選ぶ
  const mouse = new THREE.Vector2(
    (e.clientX / window.innerWidth) * 2 - 1,
    -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouse, camera);
  const hits = raycaster.intersectObjects(_slotPads());
  let hit = hits.length ? hits[0].object.userData.slot : -1;
  if (hit < 0) {
    // 台のすぐ近く (画面上で約 5% 以内) なら選ぶ (クリックの当たりを広くする)
    let best = -1, bd = 0.05 * 0.05;
    for (let i = 0; i < world.slots.length; i++) {
      _pickV.copy(world.slots[i].pos).project(camera);
      if (_pickV.z > 1) continue;
      const dx = _pickV.x - mouse.x, dy = _pickV.y - mouse.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bd) { bd = d2; best = i; }
    }
    hit = best;
  }
  if (hit < 0) return;
  // かかえている塔があれば、選んだあきの置き場へ置く (塔の板 → 置き場の流れ)
  if (S.armedType && playing() && !towers.some(t => t.slot === hit)) {
    const type = S.armedType;
    S.armedType = 0;
    S.selectedSlot = hit;
    placeTower(type);
    return;
  }
  S.selectedSlot = hit;
});
$('title').addEventListener('click', beginGame);
$('intro').addEventListener('click', startFromIntro); // クリックでも始められる (RULES)
$('clear').addEventListener('click', advanceFromClear); // ステージの終わりもクリックで次へ (RULES・I32 2周目)
$('over').addEventListener('click', () => resetGame(true)); // クリックでもやり直し (タイトルへ)

// あそびかたへの入り口 (I35): タイトル画面で操作のパネルを開閉する。
// ボタンとパネルのクリックではゲームを始めない (stopPropagation で title の click に上げない)。
function toggleHowto(force) {
  const h = $('howto');
  const show = force === undefined ? h.classList.contains('hidden') : !!force;
  h.classList.toggle('hidden', !show);
  if (show) { h.scrollTop = 0; updateHtMore(); } // 開き直したら上 (めあて) から読めるように
  $('howtobtn').textContent = show ? 'あそびかたを とじる (H)' : 'あそびかた (H)';
}
// パネルのスクロール残りの ▼ (I41 2周目): 下に達したら薄くして「読みおわり」を示す。
// 開いた時 (display の切り替え直後) とスクロール時にだけ測る (毎フレームではない)。
function updateHtMore() {
  const h = $('howto');
  const end = h.scrollTop + h.clientHeight >= h.scrollHeight - 8;
  $('htmore').classList.toggle('end', end);
}
$('howto').addEventListener('scroll', updateHtMore);
// ボタンはクリックあと focus を残さない (Tab で focus が動かない決まりに揃えて、
// クリックのあとの Enter / Space でボタンが二重に発火するのを防ぐ)。
$('howtobtn').addEventListener('click', (e) => { e.stopPropagation(); e.currentTarget.blur(); toggleHowto(); });
$('howto').addEventListener('click', (e) => e.stopPropagation());
// パネル内でスクロールしてもカメラが寄らないように (window のホイールは capture ではなく
// bubble なので、ここで止ければ上の listener に届かない)。
$('howto').addEventListener('wheel', (e) => e.stopPropagation());

// 塔の板: クリックでかかえて、選んだ置き場へ置く。指している間だけ範囲の予備輪を出す。
let hoverType = 0;
for (let t = 1; t <= 4; t++) {
  const el = $('towerbtn' + t);
  el.addEventListener('click', (e) => { e.preventDefault(); e.currentTarget.blur(); towerPick(t); });
  el.addEventListener('mouseenter', () => { hoverType = t; });
  el.addEventListener('mouseleave', () => { if (hoverType === t) hoverType = 0; });
}

// 右クリックでかかえている塔をおろす (I20 3周目): かかえている時だけ preventDefault して
// 「やめる」の動きを 1 つに絞る (他の所ではブラウザの usual の menu を塞がない)。
window.addEventListener('contextmenu', (e) => {
  if (S.armedType && playing()) {
    e.preventDefault();
    S.armedType = 0;
    showMsg('かかえていた塔をおろした');
  }
});

// 速さの表示 (HUD の 1× / 2× ピル・I19 3周目): セグメントのクリックでその速さを直接
// 選び、ふちのクリックは切り替え (F と同じ・playing の間だけ)。クリックあと focus は残さない。
$('speedv').addEventListener('click', (e) => {
  e.preventDefault(); e.stopPropagation(); e.currentTarget.blur();
  if (!playing() && S.phase !== 'paused') return; // 一時停止中でも選べる (F と同じ・I27 3周目)
  const sg = e.target && e.target.closest ? e.target.closest('.sg') : null;
  if (sg && sg.dataset.s) S.speed = Number(sg.dataset.s);
  else S.speed = S.speed === 1 ? 2 : 1;
});

function playing() { return S.phase === 'build' || S.phase === 'wave' || S.phase === 'boss'; }

// intro 画面: 大きくステージ名と波の数を出す (RULES: phase 'intro' でステージ名を表示)。
// Enter か クリックではじめる (hint は index.html)。万が一何も押されなくても 8 秒後にはじめる。
function showIntro() {
  const st = stageDef();
  showOverlay('intro', st.title || st.name);
  // 名前 (ステージ番号 + 題名) と波の数を分けて出す (I32 2周目・行ごとに滑らかに出る)
  $('introstage').textContent = st.name;
  $('introwaves').textContent = `波 ${st.wavesInStage}`;
  $('intro').querySelector('.sub').textContent =
    st.introSub || 'したの道のそばに塔を置いて、群れから灯台を守れ';
  S.phase = 'intro';
  S.introT = 8;
}

// intro を終えて遊びはじめる (Enter・クリック・自動の 3 経路から呼ぶ)
function startFromIntro() {
  if (S.phase !== 'intro') return;
  hideOverlaySmooth('intro'); // 滑らかに消えながら build へ (I32 2周目・phase はすぐ進む)
  S.phase = 'build';
  S.buildTimer = BUILD_TIME;
}

function beginGame() {
  const fromTitle = S.phase === 'title';
  S.wavesInStage = stageDef().wavesInStage; // ステージごとの波の数を表から同期する
  showIntro();
  $('hud').classList.remove('hidden');
  // タイトル画面の回り続けるカメラから、遊びのカメラへなめらかに戻す (I35・I45 で一般化)。
  // (resetGame 経由のやり直しは phase が title ではないので始まらない)
  if (fromTitle) {
    startCamEase({ yaw: PLAY_CAM.yaw, pitch: PLAY_CAM.pitch, dist: PLAY_CAM.dist, target: world.center }, 1.6);
  }
}

// ステージの作り替え: 古い舞台の root を破棄して新しい舞台を作る。
// 塔は新しい舞台の置き場に合わないため全部外して、かけた半分をお金に戻す。
function rebuildWorld(stage) {
  let refund = 0;
  for (const t of towers) {
    refund += Math.round(t.invested / 2);
    scene.remove(t.group); scene.remove(t.rangeRing);
    t.group.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    t.rangeRing.geometry.dispose();
  }
  towers.length = 0;
  if (refund > 0) S.money += refund;
  S.selectedSlot = -1;
  S.armedType = 0;
  clearProjectiles();
  boss = null; // ボスは新しい舞台では出ない (作り替え途中でも帯と mesh を残さない)
  bossDeathFx = null; // 撃破列も消す (次の舞台や遊び直しに持ち越さない・回 118)
  bossMesh.visible = false;
  towerStopT = 0;
  camZoomT = 0;
  camFocusT = 0; // 注視の動きもやめる (I42)
  steamGlowT = -1; rageGlowT = -1; chargeGlowT = -1;
  clearFxQueue(); // 前の舞台のずらし効果を消す (I46)
  world.dispose();
  world = buildWorld(scene, stage);
  setFalls(world.falls); // 新しい舞台の滝の位置へ (I29 3周目)
  // ステージが替わったら全体が見える位置へ滑らかに戻る (I45):
  // 1.8 秒の smoothstep で yaw/pitch/dist/target を新しい舞台の中心と fitCamDist() へ寄せる。
  // (前の舞台の camTarget は clamp で新しい範囲に収まるので、いーずの途中でも道から外れない)
  startCamEase({ yaw: PLAY_CAM.yaw, pitch: PLAY_CAM.pitch, dist: fitCamDist(), target: world.center }, 1.8);
}
// やり直し (I37): toTitle が true ならタイトル画面へ戻る (勝ち・負けの結果の画面から)。
// false (既定) はそのまま遊びへ進む (ステージ くりあ後の Enter 等)。
function resetGame(toTitle = false) {
  enemies.length = 0;
  boss = null;
  bossDeathFx = null; // 撃破列を消す (タイトルへ戻っても持ち越さない・回 118)
  bossMesh.visible = false;
  towerStopT = 0;
  camZoomT = 0;
  camFocusT = 0; // 注視の動きもやめる (I42)
  steamGlowT = -1; rageGlowT = -1; chargeGlowT = -1;
  for (const t of towers) { scene.remove(t.group); scene.remove(t.rangeRing); }
  towers.length = 0;
  clearProjectiles();
  for (const p of parts) p.alive = false;
  for (const p of fxPool) p.alive = false;
  for (const r of rings) r.alive = false;
  for (const p of smokes) p.alive = false;
  for (const p of scorches) p.alive = false; // 焼け跡も消す (やり直し後に前のゲームの焦げが残らない)
  for (const p of fireLights) p.alive = false; // 火の光も消す (I08 4 周目)
  for (const a of arcs) { a.alive = false; a.mesh.visible = false; }
  arcQueue.length = 0; // 順次出現の待ち行列も消す (やり直し後に前のゲームの筋が出ない)
  clearFxQueue(); // 時間ずらしの効果も消す (やり直し後に前のゲームの輪が出ない・I46)
  for (const p of pillars) { p.alive = false; p.mesh.visible = false; }
  partMesh.count = 0;
  springMesh.count = 0;
  featherMesh.count = 0;
  stoneMesh.count = 0;
  fxMesh.count = 0;
  auraMesh.count = 0; // 霜のオーラも消す (I10 4 周目・やり直し後に 前のゲームの 印が 残らない)
  ringMesh.count = 0;
  smokeMesh.count = 0;
  scorchMesh.count = 0;
  fireMesh.count = 0;
  clearTrails(); // 弾の軌跡の帯も消す (やり直し後に前のゲームの帯が残らない)
  clearFlashes(); // 口のフラッシュの星も消す (I06 3周目)
  clearFloats(); // お金と命の浮き文字を消す (やり直し後に前のゲームの文字が残らない)
  Object.assign(S, {
    stage: 1, wave: 0, lives: 20, money: 150, selectedSlot: -1, armedType: 0,
    kills: 0, leaked: 0, timeSec: 0, speed: 1, toSpawn: 0, toSpawnBig: 0,
    toSpawnBird: 0, toSpawnSlime: 0, spawnedCount: 0, tickSec: 0,
    waveMoney: 0, waveKills: 0, lowWarned: false, // 稼ぎの集計と 命の 知らせも やり直しから (I05 4周目)
  });
  // 舞台がステージ 2/3 だったらステージ 1 の舞台へ作り直す (塔は上で外済み)。
  // タイトルへ戻らない時は全体が見える位置へ滑らかに戻る (I45・ステージ替わりと同じ戻り)。
  if (world.stage !== 1) {
    world.dispose();
    world = buildWorld(scene, 1);
    setFalls(world.falls); // ステージ 1 の滝の位置へ戻す (I29 3周目)
    if (toTitle) camTarget.copy(world.center);
    else startCamEase({ yaw: PLAY_CAM.yaw, pitch: PLAY_CAM.pitch, dist: fitCamDist(), target: world.center }, 1.8);
  }
  S.enemyKinds = ['walker']; // 新しいゲームでは出た敵の種類もやり直しから数え直す
  world.endVictory(); // 勝ちの光を消す (タイトルへ戻っても残らない)
  world.bossMood(false); // 気分光を通常へ戻す (ボスの波の途中で負けても残らない・I42)
  if (toTitle) {
    // タイトル画面へ (I37): 題字を出して、カメラはまたゆっくり回り出す
    S.phase = 'title';
    showOverlay('title');
    $('hud').classList.add('hidden');
    camEaseT = 0; // 前のいーずを残さない (タイトル角度を毎フレーム上書きしないため)
    camPitch = 0.42; camDist = 60; camDistGoal = 60; // タイトルの低い角度へ (yaw は回り続ける)
    camTarget.copy(world.center);
    return;
  }
  beginGame();
}

// ---- メインループ ----
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(),
  _s = new THREE.Vector3(1, 1, 1), _s2 = new THREE.Vector3(1, 1, 1), _col = new THREE.Color();
let lastT = performance.now() / 1000;
let lastDt = 0.016;
let birdTime = 0; // 鳥の羽ばたきの時間 (ポーズ中は進めない・遊びの速さと同じ)
let titleT = 0; // タイトル画面の時間 (I35 3 周目: 俯角の呼吸に使う・タイトルでしか進めない)

// updateCamera の移動用一時ベクトル (I45 2周目): 毎フレーム new していたのを共有にする。
const _cf = new THREE.Vector3(), _cr = new THREE.Vector3(), _cd = new THREE.Vector3(),
  _camV = new THREE.Vector3(); // _camV は現在の移動速度 (加速・減速なめらかに)
let camYawV = 0; // Q/E の現在の回転速度 (I45 3周目: 移動と同じ加速・減速)
function updateCamera(dt) {
  // タイトル画面: カメラがゆっくり回る (I35)。約 2 分で 1 周するゆるい速さ。
  // 3 周目: 俯角もゆっくり呼吸させる (±0.055 rad・約 48 秒の周期)。雲の海と空の
  // 関係が ゆっくり 変わり、静止画でも 構図が 一枚の 絵では なくなる。
  if (S.phase === 'title') {
    camYaw += dt * 0.055;
    titleT += dt;
    camPitch = 0.42 + Math.sin(titleT * 0.13) * 0.055;
  }
  // タイトルから始めた時: 遊びのカメラへ 1.6 秒の smoothstep で戻る (yaw は最短角)。
  // ステージ替わりの戻り (rebuildWorld) も同じ仕組み (I45)。
  let camDistDriven = false; // いーずかボスの寄が camDist を動かしている間 true
  if (camEaseT > 0 && camEaseTo) {
    camEaseT -= dt;
    const k = 1 - Math.max(0, camEaseT) / camEaseDur;
    const es = k * k * (3 - 2 * k);
    let dy = camEaseTo.yaw - camEaseFrom.yaw;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    camYaw = camEaseFrom.yaw + dy * es;
    camPitch = camEaseFrom.pitch + (camEaseTo.pitch - camEaseFrom.pitch) * es;
    camDist = camEaseFrom.dist + (camEaseTo.dist - camEaseFrom.dist) * es;
    camTarget.lerpVectors(camEaseFrom.target, camEaseTo.target, es);
    camDistDriven = true;
  }
  // ボス出現時の寄せる動き (startBossWave がセット): 2 秒の smoothstep で camDist を補間する
  if (camZoomT > 0) {
    camZoomT -= dt;
    const k = 1 - Math.max(0, camZoomT) / camZoomDur;
    const es = k * k * (3 - 2 * k);
    camDist = camZoomFrom + (camZoomTo - camZoomFrom) * es;
    camDistDriven = true;
  }
  // ホイールの平滑化 (I45 3周目): camDist は目標 (camDistGoal) へ指数関数的に近付ける
  // (約 0.13 秒で 63%・ホイールの連続入力でなめらかに寄る/離れる)。
  // いーずとボスの寄のあいだは goal を現在値に同期するので、終わった瞬間に引き戻されない。
  if (camDistDriven) camDistGoal = camDist;
  else camDist += (camDistGoal - camDist) * Math.min(1, dt * 8);
  // カメラの注視 (I42): ボスの出現・勝時の灯台へ camTarget をゆっくり動かす。
  // (camEase のあいだは競合せずにスキップ。ユーザーの WASD は従来通り動く)
  if (camFocusT > 0 && camEaseT <= 0) {
    camFocusT -= dt;
    const k = 1 - Math.max(0, camFocusT) / camFocusDur;
    const es = k * k * (3 - 2 * k);
    camTarget.lerpVectors(camFocusFrom, camFocusTo, es);
  }
  // 動き回れる範囲 (I45): ステージごとに world.bounds (島のふち + 余白) から決める。
  // 前の硬い値 (-70..60 / -60..50) はステージ 1 の島より広すぎて、海の上まで行けていた。
  // タイトル画面ではカメラが回り続けるので、キーでの移動は遊んでいる時だけ。
  if (S.phase !== 'title') {
    // 移動の速さは距離に比例 (I45 2周目): 寄っている時は同じ移動量が大きく感じられ、
    // 離れている時は world に対して遅く見えるため、camDist から決める。
    // dist 18 → 約 14.4 / 52 → 約 24.6 (従来の 24 とほぼ同じ) / 95 → 約 37.5。
    const sp = 9 + camDist * 0.3;
    _cf.set(-Math.sin(camYaw), 0, -Math.cos(camYaw));
    _cr.set(-_cf.z, 0, _cf.x);
    _cd.set(0, 0, 0);
    if (keys.has('KeyW') || keys.has('ArrowUp')) _cd.add(_cf);
    if (keys.has('KeyS') || keys.has('ArrowDown')) _cd.sub(_cf);
    if (keys.has('KeyA') || keys.has('ArrowLeft')) _cd.sub(_cr);
    if (keys.has('KeyD') || keys.has('ArrowRight')) _cd.add(_cr);
    if (_cd.lengthSq() > 0) _cd.normalize();
    // 加速と減速をなめらかに (I45 2周目): 即発進・即停止のかたさを変え、
    // 目標速度へ指数関数的に近付ける (約 0.11 秒で 63%・離すと同じ速さで止まる)。
    _camV.lerp(_cd.multiplyScalar(sp), Math.min(1, dt * 9));
    camTarget.addScaledVector(_camV, dt);
    // 回転も加速と減速をなめらかに (I45 3周目): Q/E の yaw 速度を目標 (±1.4 rad/s) へ
    // 指数関数的に近付ける (移動と同じ立ち上がり・約 0.11 秒)。離すと即止まらない。
    const wr = (keys.has('KeyQ') ? 1 : 0) - (keys.has('KeyE') ? 1 : 0);
    camYawV += (wr * 1.4 - camYawV) * Math.min(1, dt * 9);
    camYaw += camYawV * dt;
  } else {
    _camV.set(0, 0, 0); // タイトルでは残った速度を持ち越さない (始めると即止まる)
    camYawV = 0;
  }
  const b = world.bounds;
  // 範囲の端で速度をリセット (I45 3周目): 壁に ついた 時、その方向の速度成分を 0 にする。
  // 壁に沿って 押しっぱなし のまま 方向を変えると、減速を 待たずに すぐ 進める。
  const nx = Math.max(b.minX, Math.min(b.maxX, camTarget.x));
  if (nx !== camTarget.x) _camV.x = 0;
  camTarget.x = nx;
  const nz = Math.max(b.minZ, Math.min(b.maxZ, camTarget.z));
  if (nz !== camTarget.z) _camV.z = 0;
  camTarget.z = nz;
  const cp = Math.cos(camPitch);
  camera.position.set(
    camTarget.x + Math.sin(camYaw) * cp * camDist,
    camTarget.y + Math.sin(camPitch) * camDist,
    camTarget.z + Math.cos(camYaw) * cp * camDist);
  camera.lookAt(camTarget);
}

// 狙く向きへ回す部品 (頭部や風向標): 最短経路でなめらかに回し、残りの角の差を返す。
// (撃つ判定は「回ってから少し待つ」に使う)
function aimAt(t, part, target, dt) {
  const want = Math.atan2(target.pos.x - t.pos.x, target.pos.z - t.pos.z);
  let dy = want - part.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  part.rotation.y += dy * Math.min(1, dt * 10);
  return Math.abs(dy);
}

// 狙い方 (I41): 選んだ塔の狙い方を T で切り替える。塔ごとに持つ (既定は 0 = 先頭)。
//   0 先頭 … 灯台にもっとも近い敵 (e.d が最大。従来通り)
//   1 一番強い … 体力が一番多い敵 (同率は先に見つかった方)
//   2 一番近い … 塔にもっとも近い敵
const AIM_MODES = ['先頭', '一番強い', '一番近い'];

// 範囲 (r2) 内の敵から、狙い方どおりに 1 匹選ぶ。skipAir は空の敵を撃てない塔 (爆破・霜) 用。
// (霜塔は輪で範囲全員に傷つけるが、風向標が指す的と雷導の跳ねの起点はこの選び方を使う)
function pickBest(list, t, r2, mode, skipAir) {
  let best = null;
  for (const e of list) {
    if (skipAir && e.air) continue;
    const d2 = e.pos.distanceToSquared(t.pos);
    if (d2 > r2) continue;
    if (!best) { best = e; continue; }
    if (mode === 1) { if (e.hp > best.hp) best = e; }
    else if (mode === 2) { if (d2 < best.pos.distanceToSquared(t.pos)) best = e; }
    else if (e.d > best.d) best = e;
  }
  return best;
}

// ---- 狙い方の印 (I40 3周目) ----
// 選んだ塔の頭に «今の狙い方» の小さな印 (形 + 色) を出し、その塔が今狙っている敵の頭に
// 小さなdiamondの印を出す。«先頭 / 一番強い / 一番近い» の選び直しループは unchanged のまま、
// «何が起きているか» を見せる表示だけ足す。mesh は 2 個だけ (選んだ塔ぶん) で draw call +2。
const AIM_COLORS = [0xff8a4a, 0xf0b9c3, 0xa9c7e8]; // 炉橙 / 桃雲 / 淡い青 (5 色と明度違い)
const AIM_RGB = [[2.2, 1.15, 0.6], [2.0, 1.5, 1.62], [1.3, 1.6, 2.0]]; // 切り替えの輪 (リニア・閾値 0.82 超)

// 頭の印の模様 (64px・暗い縁取り + 狙い方の色の形)。canvasTex は textures.js の使い回し。
function aimIconTexture(mode) {
  return canvasTex(64, 64, (g) => {
    g.lineJoin = 'round'; g.lineCap = 'round';
    const col = ['#ff8a4a', '#f0b9c3', '#a9c7e8'][mode];
    const stroke2 = (lw, fn) => {
      g.strokeStyle = '#241d18'; g.lineWidth = lw + 6; fn(); // 暗い縁取り (明るい草の上でも読める)
      g.strokeStyle = col; g.lineWidth = lw; fn();
    };
    if (mode === 0) {
      // 先頭: 灯台の方向へ向かう矢印 (行進の先頭を指す)
      stroke2(7, () => { g.beginPath(); g.moveTo(12, 32); g.lineTo(46, 32); g.moveTo(34, 20); g.lineTo(50, 32); g.lineTo(34, 44); g.stroke(); });
    } else if (mode === 1) {
      // 一番強い: 四つの角の星 (いちばん大きい)
      const star = () => { g.beginPath(); g.moveTo(32, 7); g.lineTo(39, 25); g.lineTo(57, 32); g.lineTo(39, 39); g.lineTo(32, 57); g.lineTo(25, 39); g.lineTo(7, 32); g.lineTo(25, 25); g.closePath(); };
      stroke2(5, star);
      g.fillStyle = col; star(); g.fill();
    } else {
      // 一番近い: 照準 (輪と真ん中の点)
      const ring = () => { g.beginPath(); g.arc(32, 32, 17, 0, Math.PI * 2); g.stroke(); };
      stroke2(6, ring);
      g.fillStyle = '#241d18'; g.beginPath(); g.arc(32, 32, 8, 0, Math.PI * 2); g.fill();
      g.fillStyle = col; g.beginPath(); g.arc(32, 32, 5, 0, Math.PI * 2); g.fill();
    }
  });
}

// 的の印の模様 (diamond の輪郭 + 真ん中の点)。白で描いて material.color で狙い方の色に染める。
function aimTargetTexture() {
  return canvasTex(64, 64, (g) => {
    g.lineJoin = 'round';
    const dia = () => { g.beginPath(); g.moveTo(32, 9); g.lineTo(55, 32); g.lineTo(32, 55); g.lineTo(9, 32); g.closePath(); };
    g.strokeStyle = '#241d18'; g.lineWidth = 15; dia(); g.stroke();
    g.strokeStyle = '#ffffff'; g.lineWidth = 7; dia(); g.stroke();
    g.fillStyle = '#241d18'; g.beginPath(); g.arc(32, 32, 8, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff'; g.beginPath(); g.arc(32, 32, 5, 0, Math.PI * 2); g.fill();
  });
}

const aimMarkMats = [0, 1, 2].map(m => new THREE.MeshBasicMaterial({ map: aimIconTexture(m), transparent: true, depthTest: false }));
const aimMark = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), aimMarkMats[0]);
aimMark.renderOrder = 22; aimMark.frustumCulled = false; aimMark.visible = false;
scene.add(aimMark);
const aimTargetMat = new THREE.MeshBasicMaterial({ map: aimTargetTexture(), transparent: true, depthTest: false });
const aimTarget = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), aimTargetMat);
aimTarget.renderOrder = 21; aimTarget.frustumCulled = false; aimTarget.visible = false;
scene.add(aimTarget);
let aimMarkMode = -1;

// 選んだ塔の頭の印と、その塔が狙っている的の印を每フレーム更新する (表示専用・遊びの計算には触れない)。
function updateAimMarks(now) {
  const tw = S.selectedSlot >= 0 ? towers.find(x => x.slot === S.selectedSlot) : null;
  const on = !!tw && (S.phase === 'build' || S.phase === 'wave' || S.phase === 'boss' || S.phase === 'paused');
  if (!on) { aimMark.visible = false; aimTarget.visible = false; return; }
  const mode = tw.aimMode || 0;
  // 頭の印 (塔の頭の上・ゆっくりゆらめく)
  if (aimMarkMode !== mode) { aimMark.material = aimMarkMats[mode]; aimMarkMode = mode; }
  tw.head.getWorldPosition(_tv);
  aimMark.position.set(_tv.x, _tv.y + 0.62 + Math.sin(now * 2.6) * 0.05, _tv.z);
  aimMark.quaternion.copy(camera.quaternion);
  aimMark.visible = true;
  // 的の印 (敵がいる時だけ・選んだ塔の次の的と同じ pickBest を通すので «狙い方» が一目で分かる)
  if (S.phase === 'wave' || S.phase === 'boss' || S.phase === 'paused') {
    const skipAir = tw.type === 2 || tw.type === 3; // 爆破・霜は空の敵を撃てない (塔のループと同じ)
    const best = pickBest(enemies, tw, tw.cfg.range * tw.cfg.range, mode, skipAir);
    if (best) {
      aimTargetMat.color.set(AIM_COLORS[mode]);
      aimTarget.position.set(best.pos.x, best.pos.y + best.scale * 1.15 + 0.28, best.pos.z);
      aimTarget.quaternion.copy(camera.quaternion);
      aimTarget.visible = true;
      return;
    }
  }
  aimTarget.visible = false;
}

function updateGame(dt) {
  // 塔を止める蒸気の残り時間 (ボスの型 1)。0 以下なら塔はいつも通り撃つ。
  if (towerStopT > 0) towerStopT -= dt;
  // 敵
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    // 霜塔の遅くする効果: slowT > 0 の間は speed × slowF (半分の速さ)。切れると戻る。
    // ボスの突進 (回 72): 溜め中は停止 (×0) ・ 突進中は速い (×chargeMul)。
    // 他の敵は windT / chargeT を持たないので (undefined > 0 は false) ×1 で unchanged。
    const chargeMul = e.windT > 0 ? 0 : (e.chargeT > 0 ? e.chargeMul : 1);
    e.d += e.speed * (e.slowT > 0 ? e.slowF : 1) * chargeMul * dt;
    if (e.slowT > 0) {
      e.slowT -= dt;
      if (e.slowT <= 0) {
        // 霜が溶ける (I10 3周目): 効果が切れた瞬間に小さな霧が立つ («離れると戻る» が読める)。
        fxFrostMelt(e);
      } else {
        // 霜の印: 遅くなった敵は小さな霧の粒をまとう
        if (Math.random() < dt * 1.6) {
          _tv.copy(e.pos); _tv.y += 0.55 * e.scale;
          _tv2.set((Math.random() - 0.5) * 0.4, 0.35 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4);
          fxSpawn({ life: 0.55, size0: 0.3 + Math.random() * 0.15, size1: 0.04, r: 0.55, g: 0.8, b: 1.25, pos: _tv, vel: _tv2 });
        }
        // 霜の足跡 (I10 3周目): 足元に小さな霜の粒が落ちる (道に霜の筋が残って «足を遅く» が読める)。
        if (Math.random() < dt * 1.2) {
          _tv.copy(e.pos); _tv.y += 0.06;
          _tv2.set((Math.random() - 0.5) * 0.3, 0.1 + Math.random() * 0.12, (Math.random() - 0.5) * 0.3);
          fxSpawn({ life: 0.4, size0: (0.16 + Math.random() * 0.08) * e.scale, size1: 0.02, r: 0.5, g: 0.78, b: 1.2, pos: _tv, vel: _tv2 });
        }
      }
    }
    // 着地 (灯台): 空の道の鳥は通る空の道の長さ、それ以外は通る枝の長さで見る
    // (ステージ 3 は空の道が 2 本なので、鳥ごとに割り当てられた方 airPathIdx を見る)
    const airP = (e.air && e.airPath) ? (world.birdPaths[e.airPathIdx] || world.birdPath) : null;
    const endD = airP ? airP.len : world.pathLenFor(e.route);
    if (e.d >= endD - 0.5) {
      e.dead = true;
      enemies.splice(i, 1);
      S.leaked++;
      world.flicker();
      if (e.boss) boss = null; // ボスが灯台に着いた (下の命の減らし方で全部なくなる)
      if (!S.invincible) {
        const leakDmg = e.boss ? S.lives : e.leakDamage; // ボスの漏れ = 命が全部 (RULES)
        S.lives -= leakDmg;
        flashLives();
        sfx.lifeLost(); // 命が減る音 (灯台が攻められた)
        // 減った命の浮き文字 (I05 2周目): 灯台の上から「-N」が朱く立ちのぼる
        // (ふつうの敵 1・大きい敵 3 の差が読める。無敵中は命は減らないので出さない)
        _tv.copy(world.lighthousePos); _tv.y += 8.5;
        spawnFloatWorld(_tv, `-${leakDmg}`, 'loss');
        if (S.lives <= 0) {
          S.lives = 0;
          S.phase = 'gameOver';
          clearProjectiles();
          sfx.defeat(); // 負けの音 (低く沈む 4 音)
          showResult('灯台の光が消えた…', false);
        }
      }
      continue;
    }
    if (e.slime) {
      const pk = e.hopT - Math.floor(e.hopT);
      e.hopT += dt * e.hopRate; // 跳ねの位相を進める (ポーズ中と F 2 倍と同じ速さ)
      const k = e.hopT - Math.floor(e.hopT);
      if (pk < SLIME_AIR && k >= SLIME_AIR && Math.random() < 0.55) {
        // 着地の瞬間: 小さな雲の粒がふわりと散る (FX プールの使い回し・道は隠さない量)
        _tv.copy(e.pos); _tv.y += 0.1;
        for (let i = 0; i < 2; i++) {
          _tv2.set((Math.random() - 0.5) * 1.6, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 1.6);
          fxSpawn({ life: 0.3 + Math.random() * 0.15, size0: (0.22 + Math.random() * 0.14) * e.scale, size1: 0.04, grav: 2.2, r: 1.0, g: 0.9, b: 0.93, pos: _tv, vel: _tv2 });
        }
      }
      if (e.born < 1) e.born = Math.min(1, e.born + dt * 4); // 出現のポップイン (0.25 秒)
    }
    if (airP) {
      // 空の道 (ステージ 2/3): 高い曲線に沿って飛ぶ。上下に揺れる + 進行方向に垂直な横揺れ。
      // ステージ 3 は 2 本 so、鳥は出現時にどちらか一方に割り当てられる (airPathIdx)。
      airP.sample(e.d, e.pos, _dir);
      e.pos.y += Math.sin(S.timeSec * 2.4 + e.phase) * 0.35;
      const drift = Math.sin(S.timeSec * 1.6 + e.phase) * 0.7;
      e.pos.x += _dir.z * drift;
      e.pos.z += -_dir.x * drift;
      e.yaw = Math.atan2(_dir.x, _dir.z);
    } else {
      world.sample(e.d, e.pos, _dir, e.route); // 通る枝の道の上を歩く
      if (e.slime) e.pos.y += slimeHop(e).y; // 跳ねの高さ (狙いや霜の粒の位置にも使う)
      if (e.golem && Math.random() < dt * 2.0) {
        // 重い足元の埃 (小さな灰茶の粒がふわりと散る)
        _tv.copy(e.pos); _tv.y += 0.12;
        _tv2.set((Math.random() - 0.5) * 0.9, 0.25 + Math.random() * 0.3, (Math.random() - 0.5) * 0.9);
        fxSpawn({ life: 0.45, size0: 0.28 + Math.random() * 0.2, size1: 0.05, grav: 1.5, r: 0.5, g: 0.44, b: 0.38, pos: _tv, vel: _tv2 });
      }
      if (e.air) {
        // 道の上を高い所を飛ぶ (ステージ 1 の鳥): 高さ +上下に揺れる + 横揺れ。向きは yaw に持つ。
        e.pos.y += e.flyH + Math.sin(S.timeSec * 2.4 + e.phase) * 0.35;
        const drift = Math.sin(S.timeSec * 1.6 + e.phase) * 0.7;
        e.pos.x += _dir.z * drift;
        e.pos.z += -_dir.x * drift;
        e.yaw = Math.atan2(_dir.x, _dir.z);
      }
    }
    e.flash = Math.max(0, e.flash - dt * 4);
  }
  // ボスの型 (回 26・RULES「2 つ以上の型」): 蒸気 (塔を止める) と 呼び集め (小さな敵を呼ぶ) を交替で使う。
  // 体力が半分を切ると型が変わる (rage): 速さが上がり・蒸気が強くなり・呼び集めが増え・目も明るくなる。
  if (boss && !boss.dead) {
    // 出現 (I42): 門からゆっくり育つ (見た目のスケールにだけ使う・遊びの計算は変えない)
    if (boss.appearT < 1) boss.appearT = Math.min(1, boss.appearT + dt / 1.1);
    // 着地の衝撃 (I42 3周目): 育ちが終わった瞬間に 1 回だけ (炉橙の衝撃の輪 + 埃 + 火花)。
    // 「門から現れて 足りが 始まる」が 1 回の出来事として読める (局所的な面だけ)。
    if (boss.appearT >= 1 && !boss.stepDone) {
      boss.stepDone = true;
      _tv.copy(boss.pos); _tv.y += 0.3;
      ringSpawn(_tv, 6, 2.0, 1.2, 0.55); // 炉橙の衝撃の輪 (ブルーム閾値を超える)
      smokeSpawn(_tv, 5);
      fxSparks(_tv, 8);
    }
    // 技の光の包進 (I42): 0 → 1.8 秒で数え上がる
    if (steamGlowT >= 0) { steamGlowT += dt; if (steamGlowT > 1.8) steamGlowT = -1; }
    if (rageGlowT >= 0) { rageGlowT += dt; if (rageGlowT > 1.8) rageGlowT = -1; }
    if (chargeGlowT >= 0) { chargeGlowT += dt; if (chargeGlowT > 1.8) chargeGlowT = -1; }
    // 体力残量による段階的な強さ (回 118): 体力 75% 未満で 1 度だけ過圧 (蒸気が太くなる)
    if (!boss.surge75 && boss.hp < boss.maxHp * 0.75) {
      boss.surge75 = true;
      bossSurge();
    }
    if (!boss.rage && boss.hp < boss.maxHp * 0.5) {
      boss.rage = true;
      boss.speed *= 1.35;
      rageGlowT = 0; // 胸の歯車と地がゆっくり暴走値へ上がる (0.4 秒で立ち・I42)
      _tv.copy(boss.pos); _tv.y += 1.4;
      ringSpawn(_tv, 7, 2.2, 1.15, 0.6); // 炉橙の輪 (ブルーム閾値 0.82 を超える)
      ringSpawn(_tv, 11, 2.0, 1.05, 0.55); // もう一圈の炉橙の輪 (I42)
      pillarSpawn(_tv, 2.2, 1.15, 0.6);    // 炉橙の光の柱 (I42)
      fxSparks(_tv, 16);
      // 暴走の衝撃波 (I42 3周目): 0.35 / 0.7 秒後にずれた 2 圈が追いつく
      // (「型が変わった」が 1 回ではなく 3 段的な衝撃として読める・プール使い回し)
      queueFx(0.35, () => {
        if (!boss || boss.dead) return;
        _tv.copy(boss.pos); _tv.y += 1.4;
        ringSpawn(_tv, 14, 2.0, 1.05, 0.55);
      });
      queueFx(0.7, () => {
        if (!boss || boss.dead) return;
        _tv.copy(boss.pos); _tv.y += 1.0;
        ringSpawn(_tv, 17, 1.5, 0.7, 0.36, 0.62); // 広い暗い外輪
        smokeSpawn(_tv, 8);
      });
      // カメラが 1.6 秒かけて暴走するボスへ寄る (I42 3周目・ART「ボスが出る時に寄る」)。
      // smoothstep の注視なので用户の WASD は従来通り動く (camFocus は上書きするだけ)。
      _tv.copy(boss.pos); _tv.y += 1.6;
      focusCamera(_tv, 1.6);
      showMsg('巨像が暴走！ 型が変わった…');
    }
    // 突進の状態 (回 72): 溜め → 突進 → 足元の埃。溜め・突進の間も他の型は進まない。
    if (boss.windT > 0 || boss.chargeT > 0) updateBossCharge(dt);
    boss.patternT -= dt;
    if (boss.patternT <= 0) {
      // 3 つの型をくり返しで使う (回 72): 蒸気 → 呼び集め → 突進 → 蒸気…
      if (boss.patternIdx === 0) bossSteam();
      else if (boss.patternIdx === 1) bossSummon();
      else bossCharge();
      boss.patternIdx = (boss.patternIdx + 1) % 3;
      boss.patternT = boss.rage ? 5.5 : 7.5;
    }
  }
  // 塔
  for (const t of towers) {
    t.cool -= dt;
    if (t.tip) t.tip.scale.lerp(_s.set(1, 1, 1), Math.min(1, dt * 8));
    const cfg = t.cfg;
    // 反り (撃つ時に少し反ってゆっくり戻る)。rec は早めに戻すために 2 乗する。
    t.recoil = Math.max(0, t.recoil - dt * 4.5);
    const rec = t.recoil * t.recoil;
    if (t.headBase && (t.type === 1 || t.type === 2)) {
      // 頭部を「狙った向きと逆向き」にずらす (針は頭の +z・銃身は斜め上なので、後方 = -aim 方向へ)。
      // yaw は aimAt が設定した照準角。後方ベクトル = (-sin yaw, 0, -cos yaw)。
      const yaw = t.head.rotation.y;
      const back = rec * 0.16;
      t.head.position.x = t.headBase.x - Math.sin(yaw) * back;
      t.head.position.z = t.headBase.z - Math.cos(yaw) * back;
      // I18 3周目: 沈み量と ばねの つぶれ量を 同じにする (頭部 -0.10 = ばね 0.2 × 0.5)。
      t.head.position.y = t.headBase.y - rec * 0.1;
      // 仰角の狙い (best のあるフレームで更新) + 反り
      t.head.rotation.x = (t.headPitch || 0) + rec * 0.1;
      const sp = t.group.userData.spring;
      if (sp) sp.scale.y = 1 - rec * 0.5; // 反りで ばねがつぶれる (I18 3周目)
    }
    if (t.type === 3) {
      // 霜塔: 水晶は回ってゆらぐ (反りで少し沈む)。風向標は範囲内の一番近い地上の敵を指す。
      // 範囲内に地上の敵がいると霜の輪を放つ (小さい傷 + 足を遅く)。
      const cr = t.group.userData.crystal;
      cr.rotation.y += dt * 1.6;
      cr.position.y = t.group.userData.crystalY + Math.sin(S.timeSec * 2.2 + t.slot * 1.7) * 0.08 - rec * 0.12;
      const r2 = cfg.range * cfg.range;
      // 風向標が指す的は狙い方どおり (既定は先頭)。霜の傷は範囲内の地上の敵すべてに届く。
      const bestG = pickBest(enemies, t, r2, t.aimMode || 0, true);
      const vane = t.group.userData.vane;
      if (vane && bestG) aimAt(t, vane, bestG, dt);
      if (towerStopT <= 0 && bestG && t.cool <= 0) {
        t.cool = 1 / cfg.rate;
        t.recoil = 1;
        sfx.shootFrost(t.pos, t.level); // 霜塔の撃つ音 (冷たい「シャー」・位置音)
        _tv.copy(t.pos); _tv.y += 0.15;
        ringSpawn(_tv, cfg.range, 0.75, 1.3, 2.3); // 霜の輪 (暁藍の淡い青・ブルーム閾値 0.82 を超える)
        // 内輪 (I10 2周目): 同じプールからもう一圈。二重の脈動で「霜が広がった」が読める。
        ringSpawn(_tv, cfg.range * 0.55, 0.6, 1.05, 1.9, 0.55);
        cr.getWorldPosition(_tv);
        fxSpawn({ life: 0.25, size0: 1.5, size1: 0.4, r: 0.6, g: 0.85, b: 1.5, pos: _tv });
        // 霜の呼吸 (I10 4 周目): 爪かごから 淡い 霧の 粒が 3 つ 下へ 流れる («霜塔が 霜を 吐いた» と 読める)。
        // FX プールの 使い回し。很小なので 道や 敵を 隠さない。
        for (let i = 0; i < 3; i++) {
          _tv.copy(t.pos); _tv.y += 1.0 + Math.random() * 0.5;
          _tv2.set((Math.random() - 0.5) * 1.1, -0.15 - Math.random() * 0.25, (Math.random() - 0.5) * 1.1);
          fxSpawn({ life: 0.45, size0: 0.32 + Math.random() * 0.1, size1: 0.05, r: 0.5, g: 0.75, b: 1.15, pos: _tv, vel: _tv2 });
        }
        for (let i = enemies.length - 1; i >= 0; i--) {
          const e = enemies[i];
          if (e.air || e.pos.distanceToSquared(t.pos) > r2) continue;
          if (e.slowT <= 0) e.slowF = cfg.slow; else e.slowF = Math.min(e.slowF, cfg.slow);
          e.slowT = cfg.slowTime;
          e.slowMax = cfg.slowTime; // オーラの 立ち上がりに 使う (I10 4 周目)
          fxFrostMark(e); // 霜が付いた所から小さな淡い青の粒が立つ (I10 2周目)
          damageEnemy(e, cfg.dmg, false, 1); // 霜の傷は淡い青で光る
        }
      }
      continue;
    }
    if (t.type === 4) {
      // 雷導塔: 玉は回ってゆらぐ (反りで少し沈む)。風向標は範囲内の一番近い敵を指す。
      // 範囲内の先頭の敵へ光の筋を放ち、近くの敵へ跳ねる (弾は撃たない)。
      const orb = t.group.userData.orb;
      orb.rotation.y += dt * 2.0;
      orb.position.y = t.group.userData.orbY + Math.sin(S.timeSec * 3.1 + t.slot * 2.3) * 0.05 - rec * 0.12;
      const r2 = cfg.range * cfg.range;
      const best = pickBest(enemies, t, r2, t.aimMode || 0, false);
      if (best) {
        const vane = t.group.userData.vane;
        if (vane) aimAt(t, vane, best, dt);
        if (towerStopT <= 0 && t.cool <= 0) {
          t.cool = 1 / cfg.rate;
          t.recoil = 1;
          fireChain(t, best);
        }
      }
      continue;
    }
    // 連針・爆破: 狙い方どおりに 1 匹選び撃つ (爆破塔は空の敵を撃てない)
    const best = pickBest(enemies, t, cfg.range * cfg.range, t.aimMode || 0, t.type === 2);
    if (best) {
      const dy = aimAt(t, t.head, best, dt);
      // I18 3周目: 頭部を 的の 高さへ 上下にも 傾ける (鳥は 高く・地面の 敵は 低く)。
      // rotation.x が 正だと +z (針の向き) が 下を向くので、上を向かせるには 負。
      // 爆破塔は 銃身が 元から 0.65 斜め上なので 傾きの 範囲を 狭くする。
      const hd = Math.max(1, Math.hypot(best.pos.x - t.pos.x, best.pos.z - t.pos.z));
      const dyT = best.pos.y + 0.35 - (t.pos.y + t.headBase.y);
      let want = -Math.atan2(dyT, hd);
      const lo = t.type === 2 ? -0.25 : -0.5, hi = t.type === 2 ? 0.2 : 0.3;
      want = Math.max(lo, Math.min(hi, want));
      t.headPitch = (t.headPitch || 0) + (want - (t.headPitch || 0)) * Math.min(1, dt * 6);
      if (towerStopT <= 0 && t.cool <= 0 && dy < 0.5) {
        fire(t, best);
        t.cool = 1 / cfg.rate;
        t.recoil = 1; // 撃った時の反り
      }
    }
  }
  // 弾
  let marks = 0; // 着弾点の薄い印 (砲弾在 flight のぶんだけ書く)
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    if (p.kind === 'shell') {
      // 着弾点の薄い印: 扫射の半径の輪が着弾予定の所に pulse する (飛んでいる間だけ)
      if (marks < MARK_MAX) {
        const fade = Math.min(1, p.t / 0.12);
        _s.setScalar(p.splash * (0.92 + 0.08 * Math.sin(p.t * 9)));
        _m.makeTranslation(p.aim.x, p.aim.y + 0.06, p.aim.z);
        _m.scale(_s);
        markIM.setMatrixAt(marks, _m);
        markIM.setColorAt(marks, _col.setRGB(0.62 * fade, 0.28 * fade, 0.13 * fade)); // 薄い炉橙 (ブルーム閾値より暗い)
        marks++;
      }
      // 砲弾: 放物線。着弾 (k=1) で爆発。targets が途中で死んでても aim の所で爆発する。
      p.t += dt;
      if (p.target && !p.target.dead) p.aim.copy(p.target.pos);
      const k = Math.min(1, p.t / p.T);
      _p.lerpVectors(p.start, p.aim, k);
      _p.y += p.arcH * 4 * k * (1 - k);
      p.pos.copy(_p);
      // 軌跡: 通った道に沿って途切れない光の帯を残す (0.5 動いたら 1 本・砲弾は針より太く暗い色)
      if (p.pos.distanceToSquared(p.trailFrom) >= 0.25) {
        trailSpawn(p.trailFrom, p.pos, 0.2, 1, 0.5, 0.22, 0.26);
        p.trailFrom.copy(p.pos);
      }
      if (k >= 1) { explodeAt(p); projectiles.splice(i, 1); }
      continue;
    }
    p.life -= dt;
    const tgt = (p.target && !p.target.dead) ? p.target.pos : null;
    if (!tgt || p.life <= 0) {
      projectiles.splice(i, 1);
      continue;
    }
    const to = _p.copy(tgt).sub(p.pos);
    const dist = to.length();
    // 2倍速や低fpsでも当たりが抜けない: 1フレームで目標へ届く距離ならその場で当たり。
    // (これをしないと、速い敵 (鳥は 2倍速 + 低fps で 1 フレーム 0.63 動く) が
    //  針の当たりしきい値 0.45 より多く動く時、針は的に着いても次フレームで
    //  振りほどかれて永久に当たらない)
    if (dist < 0.45 || dist <= 30 * dt) {
      damageEnemy(p.target, p.dmg, true); // 針弾 = 速く撃つ塔の直撃 (硬い敵は傷を減らす)
      sfx.hit(1, tgt); // 当たる音 (小さな「カッ」・位置音)
      _tv.copy(tgt); _tv.y += 0.45 * p.target.scale;
      _mdir.copy(to).normalize(); // 当たった瞬間の進む向き (火花は主にこの方向へはねる)
      fxSparks(_tv, p.target.big ? 14 : 8, _mdir); // 当たった所の火花
      flashSpawn({ life: 0.07, size0: 0.9, size1: 0.25, r: 1, g: 0.88, b: 0.62, pos: _tv }); // 当たった所の小さな星 (I06 3周目)
      projectiles.splice(i, 1);
      continue;
    }
    p.pos.addScaledVector(to.normalize(), Math.min(dist, 30 * dt));
    // 軌跡: 通った道に沿って途切れない光の帯を残す (0.5 動いたら 1 本)
    if (p.pos.distanceToSquared(p.trailFrom) >= 0.25) {
      // I06 4周目: 幅 0.15 → 0.18・life 0.13 → 0.16 (しっぽが太く長くなり静止画でも読める)
      trailSpawn(p.trailFrom, p.pos, 0.18, 1, 0.55, 0.28, 0.16);
      p.trailFrom.copy(p.pos);
    }
  }
  writeProjInstances(); // 弾の matrix を一度に書き直す (draw call は弾の数が増えない)
  // 着弾点の印の matrix を一度に書き直す (砲弾が 1 発もないフレームは count 0)
  markIM.count = marks;
  markIM.instanceMatrix.needsUpdate = true;
  if (markIM.instanceColor) markIM.instanceColor.needsUpdate = true;
  // 出現 (鳥を混ぜながら歩き手を出し、全部出してから大きい敵を出す)
  // (toSpawnSlime も条件に入れる: 歩き手が先になくなった時にスライムが残って出ないのを防ぐ)
  if (S.toSpawn > 0 || S.toSpawnSlime > 0 || S.toSpawnBird > 0 || S.toSpawnBig > 0) {
    S.spawnT -= dt;
    if (S.spawnT <= 0) {
      let big = false;
      if (S.toSpawn > 0 && S.toSpawnSlime > 0 && S.spawnedCount % 4 === 3) {
        spawnSlime(0); // 4体ごとに 1 体スライムを混ぜる
        S.toSpawnSlime--;
      } else if (S.toSpawn > 0 && S.toSpawnBird > 0 && S.spawnedCount % 3 === 2) {
        spawnBird(0); // 3体ごとに 1 匹鳥を混ぜる
        S.toSpawnBird--;
      } else if (S.toSpawn > 0) {
        spawnWalker(0);
        S.toSpawn--;
      } else if (S.toSpawnSlime > 0) {
        spawnSlime(0);
        S.toSpawnSlime--;
      } else if (S.toSpawnBird > 0) {
        spawnBird(0);
        S.toSpawnBird--;
      } else {
        spawnGolem(0); // 最後の波の大きい敵 = 石のゴーレム (遅い・硬い・体力が多い・命 -3)
        S.toSpawnBig--;
        big = true; // ゴーレムは間隔 2 倍で出す
      }
      S.spawnedCount++;
      S.spawnT = big ? S.spawnGap * 2 : S.spawnGap;
      // 最後の波の出現の光 (I42 3周目): 敵が 1 体出るごとに門で薄い炉橙の輪が灯る
      // (群れが «光る門からあふれる» が 1体ずつ読める・輪は 0.4 秒で消えるので
      //  出現間隔 (~0.45 秒) では 同時に 1〜2 圈しか 生きている 形で プールは 溢れない)。
      if (S.wave >= S.wavesInStage) {
        _tv.copy(world.gatePos); _tv.y += 0.8;
        ringSpawn(_tv, 1.6, 1.5, 0.95, 0.55, 0.4);
      }
    }
  } else if ((S.phase === 'wave' || (S.phase === 'boss' && !boss)) && enemies.length === 0) {
    if (S.phase === 'boss') {
      // ボスが倒されずに場からいなくなった (debug の無敵での漏れなど): 波くりあに戻す
      towerStopT = 0;
      world.bossMood(false); // 気分光を戻す (I42)
      S.phase = 'build';
      S.buildTimer = BUILD_TIME;
      showMsg('ボスはしりごみして下がった…');
    } else endWave();
  }
  // 波が終わった後の build タイマー
  if (S.phase === 'build') {
    S.buildTimer -= dt;
    if (S.buildTimer <= 0) startWave();
    else {
      // カウントダウンの音 (I03 3周目): 残り 5 秒から 1 秒ごとの小さな音 (最後の 1 秒は高い)。
      // ゲーム時間 (gdt) で進むので Esc で止まり F 2 倍では速くなる (残秒と同じ速さ)。
      const sec = Math.ceil(S.buildTimer);
      if (sec <= 5 && sec !== S.tickSec) { S.tickSec = sec; sfx.tick(sec <= 1); }
    }
  }
}

function updateEnemiesMesh(t) {
  let n = 0, nb = 0, ns = 0, ng = 0;
  bossMesh.visible = false; // 毎フレーム初期化 (下のボスの分岐で点灯する)
  for (const e of enemies) {
    const f = e.flash;
    let r = e.tint + f * 1.5, g = e.tint + f * 0.8, b = e.tint + f * 0.4;
    // 霜の印: 遅くなった敵は青白く霜がかる (slowT が残り 1 秒で溶ける)
    const icy = e.slowT > 0 ? Math.min(1, e.slowT) : 0;
    if (icy > 0) {
      const k = icy * 0.7;
      r = r * (1 - k) + 0.75 * k;
      g = g * (1 - k) + 1.15 * k;
      b = b * (1 - k) + 2.2 * k;
    }
    if (e.boss) {
      // ボス: 単一の Mesh。道をゆっくり重い足取りで歩き、被弾は emissive で点滅。
      // 胸の歯車はこどもなので一緒に動く (自分の軸のまわりに回すのは rotation.y)。
      world.sample(e.d, _p, _dir, e.route);
      // 突進 (回 72): 突進中は歩きの周期が速く + 前傾・溜め中はかがんで前傾 (windK 0→1)。
      const windK = e.windT > 0 ? 1 - e.windT / 0.55 : 0;
      const w = t * (e.chargeT > 0 ? 6.5 : 2.2) + e.phase; // 重い歩きの周期 (突進中は速い)
      const step = Math.abs(Math.sin(w));
      bossMesh.position.copy(_p);
      bossMesh.rotation.set(0.04 + 0.03 * step + windK * 0.14 + (e.chargeT > 0 ? 0.08 : 0), Math.atan2(_dir.x, _dir.z), Math.sin(w) * 0.05);
      // 出現 (I42): 門から 1.1 秒かけてゆっくり育つ (smoothstep・見た目のみ)
      const ap = e.appearT === undefined ? 1 : e.appearT;
      const apE = ap * ap * (3 - 2 * ap);
      const sc = e.scale * (0.25 + 0.75 * apE);
      bossMesh.scale.set(sc, sc * (1 - 0.08 * windK), sc); // 溜め中は縦に つぶれてかがむ
      bossMesh.visible = true;
      // 被弾は emissive で点滅。暴走中 (rage) は地が少し明るく・胸の歯車も強い。
      // 蒸気を吐いている間 (towerStopT > 0) は胸の歯車が最も明るく光る (型の読み取り)。
      // 暴走と蒸気の光は包絡でゆっくり上がる (0.4 秒で立ち・点滅の決まり・I42)。
      const steamEnv = bossGlowEnv(steamGlowT);
      const rageEnv = bossGlowEnv(rageGlowT);
      const chargeEnv = bossGlowEnv(chargeGlowT); // 溜め・突進中も胸の歯車が光る (回 72)
      bossMat.emissiveIntensity = e.flash * 0.7 + (e.rage ? 0.16 * rageEnv : 0);
      // 出現中は胸の歯車が 25% から 1.1 秒かけてゆっくり点火する (I42 3周目・
      // 光の変化は 0.3 秒以上 = 点滅の決まり)。育つスケール (apE) と同じ包絡。
      const ignite = 0.25 + 0.75 * apE;
      bossCoreMat.emissiveIntensity = (2.6 + (e.rage ? 1.6 * rageEnv : 0)
        + (towerStopT > 0 ? 1.8 : 0) + e.flash * 2 + steamEnv * 1.2 + chargeEnv * 1.4) * ignite;
      bossCore.rotation.y = t * (e.rage ? 2.2 : 1.4);
      continue;
    }
    if (e.slime) {
      // スライム: 道の上を跳ねて進む。空中は弧 + 伸び・接地はつぶれ。向きは進行方向 (少し前傾)。
      if (ns >= SLIME_MAX) continue;
      world.sample(e.d, _p, _dir, e.route);
      const hop = slimeHop(e);
      _p.y += hop.y;
      // 空中は前傾 (pitch) + 横に傾く (roll・side で個体ごとに逆向き)
      const roll = hop.air ? Math.sin(Math.PI * hop.p) * 0.12 * (e.side || 1) : 0;
      _e.set(hop.air ? -0.22 * Math.sin(Math.PI * hop.p) : 0, Math.atan2(_dir.x, _dir.z), roll);
      _q.setFromEuler(_e);
      // 出現のポップイン: born 0→1 でスケールが 0.35 から育つ (smoothstep)
      const b = e.born === undefined ? 1 : e.born;
      const pop = b < 1 ? 0.35 + 0.65 * (b * b * (3 - 2 * b)) : 1;
      _s2.set(e.scale * pop * hop.sxz, e.scale * pop * hop.sy, e.scale * pop * hop.sxz);
      _m.compose(_p, _q, _s2);
      slimeMesh.setMatrixAt(ns, _m);
      _col.setRGB(r, g, b);
      slimeMesh.setColorAt(ns, _col);
      ns++;
      continue;
    }
    if (e.golem) {
      // ゴーレム: 重く歩く。ゆっくりした周期で体を沈めて前後・横に揺らし、少し前傾する。
      if (ng >= GOLEM_MAX) continue;
      world.sample(e.d, _p, _dir, e.route);
      const w = t * 3.1 + e.phase; // 重い歩きの周期 (歩き手の 9 よりゆっくり)
      const step = Math.abs(Math.sin(w));
      _e.set(0.05 + 0.05 * step, Math.atan2(_dir.x, _dir.z), Math.sin(w) * 0.075);
      _q.setFromEuler(_e);
      _p.y += step * 0.08; // 足を踏み込む沈み込み
      _s2.setScalar(e.scale);
      _m.compose(_p, _q, _s2);
      golemMesh.setMatrixAt(ng, _m);
      _col.setRGB(r, g, b);
      golemMesh.setColorAt(ng, _col);
      ng++;
      continue;
    }
    if (e.air) {
      // 鳥: 位置は updateGame で計算済み (高さ + 横揺れ)。向きは yaw + 軽い傾き。羽ばたきはシェーダー。
      if (nb >= BIRD_MAX) continue;
      _e.set(Math.sin(t * 2.4 + e.phase) * 0.06, e.yaw, Math.sin(t * 1.6 + e.phase) * 0.14);
      _q.setFromEuler(_e);
      _p.copy(e.pos);
      _s2.setScalar(e.scale);
      _m.compose(_p, _q, _s2);
      birdMesh.setMatrixAt(nb, _m);
      birdPhase.setX(nb, e.phase);
      _col.setRGB(r, g, b);
      birdMesh.setColorAt(nb, _col);
      nb++;
      continue;
    }
    if (n >= MAX_ENEMIES) continue;
    world.sample(e.d, _p, _dir, e.route);
    const wob = e.big ? 4.5 : 9; // 大きい敵はゆっくり重い揺れ
    _e.set(0, Math.atan2(_dir.x, _dir.z), Math.sin(t * wob + e.phase) * (e.big ? 0.04 : 0.06));
    _q.setFromEuler(_e);
    _p.y += Math.abs(Math.sin(t * wob + e.phase)) * (e.big ? 0.05 : 0.06);
    _s2.setScalar(e.scale);
    _m.compose(_p, _q, _s2);
    enemyMesh.setMatrixAt(n, _m);
    _col.setRGB(r, g, b);
    enemyMesh.setColorAt(n, _col);
    n++;
  }
  enemyMesh.count = n;
  enemyMesh.instanceMatrix.needsUpdate = true;
  if (enemyMesh.instanceColor) enemyMesh.instanceColor.needsUpdate = true;
  birdMesh.count = nb;
  birdMesh.instanceMatrix.needsUpdate = true;
  birdPhase.needsUpdate = true;
  if (birdMesh.instanceColor) birdMesh.instanceColor.needsUpdate = true;
  slimeMesh.count = ns;
  slimeMesh.instanceMatrix.needsUpdate = true;
  if (slimeMesh.instanceColor) slimeMesh.instanceColor.needsUpdate = true;
  golemMesh.count = ng;
  golemMesh.instanceMatrix.needsUpdate = true;
  if (golemMesh.instanceColor) golemMesh.instanceColor.needsUpdate = true;
  // 体力の帯 (ゴーレムの頭の上): カメラに向ける + 体力比で左端から減らす + 色は 炉橙 → 苔緑
  let nh = 0;
  for (const e of enemies) {
    if (!e.golem || nh >= HPBAR_MAX) continue;
    const bar = hpBars[nh++];
    bar.group.visible = true;
    bar.group.position.set(e.pos.x, e.pos.y + e.scale * 1.66 + 0.3, e.pos.z);
    bar.group.quaternion.copy(camera.quaternion);
    const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
    bar.fill.scale.x = Math.max(0.001, ratio);
    bar.fillMat.color.lerpColors(HP_LOW, HP_FULL, ratio);
  }
  for (let i = nh; i < HPBAR_MAX; i++) hpBars[i].group.visible = false;
}

function countOnScreen() {
  let c = 0;
  const v = new THREE.Vector3();
  for (const e of enemies) {
    v.copy(e.pos).project(camera);
    if (v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1 && v.z < 1) c++;
  }
  return c;
}

function frame() {
  requestAnimationFrame(frame);
  const now = performance.now() / 1000;
  let dt = Math.min(0.05, now - lastT);
  lastT = now;
  lastDt = dt;
  const t = now;

  updateCamera(dt);
  // 位置音 (I29 2周目): カメラの位置と右方向 (camYaw から: 右 = (cos yaw, 0, -sin yaw))
  // を audio.js へ渡す。撃つ・当たる・倒すのパンと距離減衰がこの向きで決まる。
  setListener(camera.position.x, camera.position.y, camera.position.z, Math.cos(camYaw), -Math.sin(camYaw));
  world.setLivesRatio(S.lives / S.livesMax); // 灯台の光の弱さ (命が減ると光が弱まる)
  // 門の緊張 (I03 4周目): build の残り 5 秒間で門の光膜の脈動を速く明るく
  // («門が開こうとしている» がカウントダウンと一緒に読める)。一時停止や波の
  // 間には phase が 'build' でないので 0 になり、盛り上がり (gateSurge) と重ならない。
  world.gateTension(S.phase === 'build' && S.buildTimer <= 5 ? 1 : 0);
  world.animate(dt, t, camera);
  // I07 4 周目: 塔の光る部品 (帯・水晶・玉・口) をゆっくり呼吸させる (halo が脈動する)。
  // 振幅 6% で最低値も閾値 0.82 の上 (towers.js の glowBreath)。実時間の t なのでポーズ中も続ける
  // (灯台のアニメと同じ clock)。遊びの計算には手 を伸ばさない。
  glowBreath(t);
  if (S.phase !== 'paused') birdTime += dt * (playing() ? S.speed : 1);
  birdUniforms.uTime.value = birdTime;
  // 音楽 (I38 2周目): phase と stage に加え、緊迫の段 (0/1/2) を渡す。
  //   ステージの曲: 波の途中で 1 (柔らかい鼓動)・最後の波で 2 (鈴のアクセント)。
  //   ボスの曲: 暴走 (体力半分未満) で 2 (外れの太鼓と帽子と余分な半音のぶつかり)。
  //   同じ曲の間は層の出し入れだけで曲は再起動しない (music.js 側)。
  const musicTense = S.phase === 'boss' ? (boss && boss.rage ? 2 : 0)
    : (S.phase === 'wave' && S.wave >= S.wavesInStage ? 2
      : (S.phase === 'wave' && S.wave >= Math.ceil(S.wavesInStage / 2) ? 1 : 0));
  updateMusic(S.phase, S.stage, musicTense);

  if (S.phase === 'intro') {
    S.introT -= dt;
    if (S.introT <= 0) startFromIntro(); // 何も押されなくても 8 秒後にはじめる (fallback)
  }
  if (playing()) {
    const gdt = dt * S.speed;
    S.timeSec += dt;
    // 固定ステップの細分化 (I27 3周目): 1 サブステップ ≤ 1/30 秒に分けて進める。
    // 60fps + 2倍速なら gdt = 0.033 秒 → 1 サブステップ (変化なし・点検の計算はそのまま)。
    // fps が 30 を割った時だけ分割される。低 fps でも 1 サブステップの進みと
    // 当たりしきい値 (30 × dt) の小ささが保たれるので «敵が道からはみ出さず、
    // 当たりが抜けない» が構造として成り立つ (test_speed のセクション (6) で検査)。
    const nsub = Math.max(1, Math.ceil(gdt * 30 - 1e-6));
    const sdt = gdt / nsub;
    for (let k = 0; k < nsub; k++) {
      updateGame(sdt);
      if (!playing()) break; // 途中で phase が変わった (波終わり / ゲームオーバー) 時は続けない
    }
  }
  // 粒 (火花・軌跡・散り物・輪・煙) はポーズ中以外で動かして最後まで消す (遊びの速さと同じ速さで)
  if (S.phase !== 'paused') {
    const pdt = playing() ? dt * S.speed : dt;
    updateParts(pdt);
    updateFx(pdt);
    updateTrails(pdt);
    updateFlashes(pdt);
    updateRings(pdt);
    updateSmoke(pdt);
    updateScorches(pdt);
    updateFireLights(pdt); // 火の光 (I08 4 周目・ポーズ中は止まって最後まで消える)
    updateArcs(pdt);
    updatePillars(pdt);
    updateFxQueue(pdt); // 時間ずらしの効果 (I42 3周目・門の輪・蒸気の第二波・暴走の衝撃波)
    updateBossDeathFx(pdt); // ボスの撃破列 (回 118・勝利中超も進む: 粒と同じ速さ)
  }
  updateAura(); // 霜のオーラ (I10 4 周目・ポーズ中も 呼ぶ = 敵が 動かないので オーラも 動かない)
  updateEnemiesMesh(t);
  // 置き場の輪
  world.slots.forEach((s, i) => {
    const sel = i === S.selectedSlot;
    // かかえている塔の時は あき の置き場を やや 明るく (「どこに 置けるか」が 一目で・I20 3周目)。
    // 桃雲の輪の輝度 0.8 は ブルーム閾値 0.82 の下なので 「光る物だけが光る」の線は 动かない。
    const free = S.armedType !== 0 && !towers.some(tw => tw.slot === i);
    s.ring.material.emissiveIntensity = sel ? 1.6 + Math.sin(t * 6) * 0.5 : (free ? 0.8 + Math.sin(t * 4 + i * 1.3) * 0.15 : 0.35);
    s.ring.material.opacity = sel ? 1 : (free ? 0.8 : 0.55);
  });
  // かかえている (または指している) 塔の範囲の予備輪あきの置き場に薄く出す
  const pvType = S.armedType || hoverType;
  const pvSlot = S.selectedSlot;
  if (pvType && pvSlot >= 0 && !towers.some(tw => tw.slot === pvSlot) && (S.phase === 'build' || S.phase === 'wave')) {
    const s = world.slots[pvSlot];
    armRing.position.set(s.pos.x, s.pos.y + 0.12, s.pos.z);
    armRing.scale.setScalar(TOWERS[pvType].range);
    armRing.material.color.set(pvType >= 3 ? 0xa9c7e8 : 0xffb27a);
    armRing.material.opacity = 0.24 + Math.sin(t * 4) * 0.07;
    armRing.visible = true;
  } else armRing.visible = false;
  // 幽霊の予覧 (I20 3周目): かかえている (または指している) 塔を 選んだあきの置き場 に
  // 半透明で 見せる (towers.js の buildGhostMesh = 2 周目の 残り物を ここで 繋ぐ)。
  // 範囲の予備輪 (armRing) と 同じ 条件で 出すので 「届く範囲」と「置く物」が 同時に 読める。
  let ghostOn = 0;
  if (pvType && pvSlot >= 0 && !towers.some(tw => tw.slot === pvSlot) && (S.phase === 'build' || S.phase === 'wave')) {
    ghostOn = pvType;
    let gh = ghosts[pvType];
    if (!gh) {
      gh = buildGhostMesh(1, pvType);
      const mats = [];
      gh.traverse((o) => { if (o.isMesh) mats.push(o.material); });
      gh.userData.ghostMats = mats;
      gh.visible = false;
      ghosts[pvType] = gh;
      scene.add(gh);
    }
    const gs = world.slots[pvSlot];
    gh.position.set(gs.pos.x, gs.pos.y, gs.pos.z);
    gh.visible = true;
    // 呼吸するように ゆっくり 脈動 (0.33〜0.43・画面全体の 点滅ではない・点滅の決まり)
    const op = 0.38 + Math.sin(t * 3.2) * 0.05;
    for (const m of gh.userData.ghostMats) m.opacity = op;
  }
  for (let ty = 1; ty <= 4; ty++) {
    const gh = ghosts[ty];
    if (gh && ty !== ghostOn) gh.visible = false;
  }
  for (const tw of towers) {
    tw.rangeRing.visible = tw.slot === S.selectedSlot;
    // I12 3周目: 強くした時の範囲の輪は古い範囲から新しい範囲へ広がる (0.55 秒・イーズアウト)。
    // 始まりは明るく (0.65) 定位の 0.35 へ沈む (点滅の決まり: 画面全体ではなく局所的な面だけ)。
    if (tw.ringAnim > 0) {
      tw.ringAnim -= dt;
      const k = Math.max(0, tw.ringAnim / 0.55);
      const p = 1 - k;
      const e = 1 - (1 - p) * (1 - p);
      tw.rangeRing.scale.setScalar(tw.ringFrom + (1 - tw.ringFrom) * e);
      tw.rangeRing.material.opacity = 0.35 + 0.3 * k;
      if (tw.ringAnim <= 0) { tw.rangeRing.scale.setScalar(1); tw.rangeRing.material.opacity = 0.35; }
    }
    const halo = tw.group.userData.halo; // 強くした塔の光る輪はゆっくり回す
    if (halo) halo.rotation.y += dt * 1.4;
    // I12 3周目: 光る輪は段ごとに脈動する (Lv2 ゆっくり・Lv3 速く明るい)。閾値 0.82 の下へは
    // 沈めない (最低 2.05 × 色の輝度でブルームの線は超えたまま)。
    const hm = tw.group.userData.haloMat;
    if (hm) {
      const lv3 = tw.level >= 3;
      hm.emissiveIntensity = (lv3 ? 2.6 : 2.3) + Math.sin(t * (lv3 ? 3.0 : 2.0) + tw.slot * 1.7) * (lv3 ? 0.5 : 0.25);
    }
    const pen = tw.group.userData.pennant; // 帆布の旗はいつも少したわませる (ART「旗は少し動く」)
    if (pen) pen.rotation.y = (pen.userData.baseYaw || 0) + Math.sin(t * 2.1 + tw.slot * 1.3) * 0.22;
  }
  // 狙い方の印 (I40 3周目): 選んだ塔の頭と、その塔が狙っている的の上の小さな印
  updateAimMarks(t);

  updateHUD();
  composer.render();
}

// ---- 点検用の口 ----
window.__game = {
  renderer, scene, camera,
  getState() {
    return {
      phase: S.phase, stage: S.stage, wave: S.wave, wavesInStage: S.wavesInStage,
      lives: S.lives, livesMax: S.livesMax, money: S.money,
      routeCount: world.routeCount, airPath: !!world.birdPath,
      airPaths: (world.birdPaths || []).length,
      towers: towers.map(t => ({ slot: t.slot, type: t.type, level: t.level })),
      towerCount: towers.length,
      slotCount: world.slots.length,
      selectedSlot: S.selectedSlot,
      enemiesAlive: enemies.length,
      enemiesOnScreen: countOnScreen(),
      enemyKinds: [...S.enemyKinds],
      kills: S.kills, leaked: S.leaked,
      projectiles: projectiles.length,
      bossHp: boss ? boss.hp : null, bossHpMax: boss ? boss.maxHp : null,
      speed: S.speed, timeSec: S.timeSec,
    };
  },
  debug: {
    invincible(on) { S.invincible = !!on; },
    bench(n) {
      for (let i = 0; i < n; i++) {
        spawnWalker((i / Math.max(1, n)) * world.pathLen * 0.85, 30, 2.1);
      }
    },
    // ここに他を置かない (RULES: debug は invincible と bench だけ・
    // お金を増やす / 波やステージを飛ばす / 敵を消すなどの近道は __game に置かない)。
  },
};

frame();
