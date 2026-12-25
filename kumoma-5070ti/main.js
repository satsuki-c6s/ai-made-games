// 雲間の灯台 — main.js (回 1: 土台)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- 色 (NOTES.md の 5 色と明るさ変奏のみ) ----------
const C = {
  blue:   0x35507e,  // 夜明けの青
  pink:   0xf2a7b3,  // 桃色
  gold:   0xffcf87,  // 太陽金
  green:  0x79a86b,  // 島緑
  brass:  0xc98f3d,  // brass
};
const C_DARK_BRASS = 0x8a5f26;
const C_DARK_BLUE  = 0x24365a;
const C_ROCK       = 0x3d5580; // 夜明けの青の明 variant
const C_STONE      = 0x9aa7c4; // 石の道 (青の明るい変奏)
const C_WOOD       = 0xa97c3f; // 橋の板 (brass の暗い変奏に寄せた木)

// ---------- 基本 ----------
const renderer = new THREE.WebGLRenderer({ antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xf0b49a, 70, 220);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 900);

// 環境 (金属の映り込み)
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.35;
}

// 後処理 (回 8: ブルームと AA)
// 順: RenderPass → UnrealBloomPass → SMAAPass → OutputPass
//  - composer のバッファは HalfFloat (HDR)。ブルームのしきい値 0.88 は線形輝度で動く。
//    空 (~0.73)・雲の海 (~0.3)・霧 (0.53) は超えない → 光る物 (emissive >1) だけが光る。
//  - SMAAPass は linear で動く (three r187 の文書: "must be executed before OutputPass")。
//    OutputPass (tone mapping + sRGB) は最後に置いて画面へ出す。
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.6, 0.55, 0.88);
composer.addPass(bloom);
composer.addPass(new SMAAPass());
composer.addPass(new OutputPass());

// ---------- 音 (WebAudio・回 30) ----------
// すべて合成音 (外部の音・ファイルは使わない — RULES)。最初のクリックか Enter で
// AudioContext を作り始める (ブラウザの自動再生の決まり)。壊れてもゲームは止まらない做法
// (ensureAudio と sfx の中に try/catch)。
//
// 音の大きさをそろえる做法 (任務の項目):
//  - master gain (0.45) → DynamicsCompressor (limiter) → destination。同時に重なっても
//    爆音がしないようにする。
//  - 各音のピーク gain を SFX_GAIN でほぼ同じ聞えの大きさ (0.08〜0.20) に揃える。
//  - 同時発声の上限 (VOICE_MAX) と音ごとの最小間隔 (sfx の minGap) で、塔の連射や
//    多数の敵の simultan が音を埋め尽くすのを防ぐ。
//  - 撃つ音は個体ごとに少し高さを変える (乱数 ±6%)。同じ音が機械的に反復するのを避ける。
let actx = null, masterGain = null, noiseBuf = null;
let sfxVoices = 0; // 発声中の声の数 (上限 VOICE_MAX)
const VOICE_MAX = 28;
const sfxLast = Object.create(null); // 音ごとの最後の再生時刻 (throttle 用)

function ensureAudio() {
  if (actx) {
    if (actx.state === 'suspended') actx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    actx = new AC();
    masterGain = actx.createGain();
    masterGain.gain.value = 0.45;
    const comp = actx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 14;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    masterGain.connect(comp);
    comp.connect(actx.destination);
    // ノイズのバッファ (1 秒・すべてのノイズ音で使い回す)
    noiseBuf = actx.createBuffer(1, actx.sampleRate, actx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (actx.state === 'suspended') actx.resume().catch(() => {});
  } catch (e) { actx = null; }
}

// 音が鳴れる時だけ true (running で・throttle 内でない・発声上限の下)
function sfxGate(name, minGap) {
  if (!actx || actx.state !== 'running') return false;
  const now = actx.currentTime;
  const last = sfxLast[name];
  if (last !== undefined && now - last < minGap) return false;
  if (sfxVoices >= VOICE_MAX) return false;
  sfxLast[name] = now;
  return true;
}

// 合成音の部品 2 つ (tone:  Osc / noise: バッファのノイズを filter で通す)。
// いずれも 0.0001 → gain → 0.0001 の指数包絡 (クリックノイズを出さない)。
function playTone(type, f0, f1, dur, gain, when = 0, attack = 0.005) {
  const t = actx.currentTime + when;
  const o = actx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f0), t);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(masterGain);
  o.start(t); o.stop(t + dur + 0.03);
  sfxVoices++;
  o.onended = () => { sfxVoices--; };
}
function playNoise(dur, gain, ftype, f0, f1, when = 0, q = 1) {
  const t = actx.currentTime + when;
  const s = actx.createBufferSource();
  s.buffer = noiseBuf; s.loop = true;
  const f = actx.createBiquadFilter();
  f.type = ftype; f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(20, f0), t);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  const g = actx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + 0.007);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f); f.connect(g); g.connect(masterGain);
  s.start(t); s.stop(t + dur + 0.03);
  sfxVoices++;
  s.onended = () => { sfxVoices--; };
}

// 音の表 (名前 → 鳴らし方)。minGap は音ごとの最小間隔 (秒)。gain は Master 前。
// 塔ごとに違う撃つ音 (任務の項目): fire1 火媒 / fire2 花火 / fire3 霜 / fire4 稲妻。
const SFX = {
  // --- 塔が撃つ音 (4 種それぞれ) ---
  fire1: { gap: 0.07, play() { // 火媒塔: 短いbrightな「ピュ」(速く撃つ塔)
    const v = 0.94 + Math.random() * 0.12;
    playTone('square', 640 * v, 1150 * v, 0.07, 0.13);
    playNoise(0.045, 0.07, 'highpass', 2600, 3200);
  } },
  fire2: { gap: 0.09, play() { // 花火塔: 壺を投げる「ふっ」という低い風切り
    playNoise(0.16, 0.12, 'lowpass', 950, 320);
    playTone('sine', 230, 150, 0.13, 0.10);
  } },
  fire3: { gap: 0.16, play() { // 霜つ切塔: 氷のささやき (高い二重の震え + 冷たい砂)
    const v = 0.96 + Math.random() * 0.08;
    playTone('triangle', 1520 * v, 1230 * v, 0.30, 0.075);
    playTone('triangle', 1568 * v, 1290 * v, 0.30, 0.055); // ほぼ同音でうねり
    playNoise(0.24, 0.045, 'highpass', 4200, 5200);
  } },
  fire4: { gap: 0.10, play() { // 稲妻塔: 「ジザァ」(ノイズの雷 + 下がる角波)
    const v = 0.92 + Math.random() * 0.16;
    playNoise(0.14, 0.15, 'bandpass', 2500 * v, 480, 0, 5);
    playTone('square', 330 * v, 85, 0.12, 0.09);
  } },
  // --- 当たる (bolt が着弾・霜の接触は fire3 が兼ねる) ---
  hit: { gap: 0.05, play() {
    playNoise(0.05, 0.10, 'highpass', 1700, 2200);
    playTone('sine', 520, 300, 0.055, 0.075);
  } },
  // --- 爆ぜる (花火塔の壺が割れる) ---
  potBoom: { gap: 0.06, play() {
    const v = 0.9 + Math.random() * 0.2;
    playNoise(0.30, 0.16, 'lowpass', 1100 * v, 180);
    playTone('sine', 150 * v, 55, 0.26, 0.13);
  } },
  // --- 倒す (敵ごとに違う) ---
  killWalker: { gap: 0.05, play() { // ゼンマイの歩き手: 金属のからん (歯車が壊れる)
    const v = 0.9 + Math.random() * 0.2;
    playTone('square', 245 * v, 232 * v, 0.11, 0.075);
    playTone('square', 367 * v, 340 * v, 0.09, 0.055);
    playNoise(0.07, 0.09, 'bandpass', 1300, 900, 0, 3);
  } },
  killBird: { gap: 0.05, play() { // ゼンマイの鳥: 羽が散る「ふわ」
    playNoise(0.20, 0.11, 'lowpass', 1500, 480);
    playTone('triangle', 880, 520, 0.14, 0.06);
  } },
  killSlime: { gap: 0.05, play() { // 雲のスライム: 雲の粒がはじけるやわらかな音
    const v = 0.9 + Math.random() * 0.2;
    playTone('sine', 430 * v, 140 * v, 0.16, 0.13);
    playNoise(0.10, 0.05, 'lowpass', 800, 400);
  } },
  killGolem: { gap: 0.07, play() { // 石のゴーレム: 重い石が割れるfallen
    playNoise(0.38, 0.17, 'lowpass', 520, 110);
    playTone('sine', 115, 42, 0.34, 0.15);
    playTone('square', 180, 90, 0.10, 0.05);
  } },
  killBoss: { gap: 0.3, play() { // ボス: 大きな塊が崩れる (低い鳴り + 長い砕け)
    playTone('sine', 82, 34, 1.1, 0.20);
    playNoise(0.9, 0.15, 'lowpass', 700, 90);
    playNoise(0.5, 0.09, 'bandpass', 1600, 500, 0.12, 2);
  } },
  // --- 塔を置く / 強くする / 売る ---
  place: { gap: 0.08, play() { // 置く: 石の台に据える「トン」
    playNoise(0.07, 0.13, 'lowpass', 750, 380);
    playTone('sine', 185, 118, 0.10, 0.14);
  } },
  upgrade: { gap: 0.1, play() { // 強くする: 3 音のちいさなアルペジオ (光の柱と同じ系統)
    playTone('sine', 523, 523, 0.10, 0.09, 0);
    playTone('sine', 659, 659, 0.10, 0.09, 0.07);
    playTone('sine', 880, 880, 0.16, 0.10, 0.14);
    playNoise(0.18, 0.035, 'highpass', 3800, 5000, 0.14);
  } },
  sell: { gap: 0.08, play() { // 売る: 下がる 2 音 (お金が戻る)
    playTone('sine', 660, 640, 0.07, 0.09, 0);
    playTone('sine', 440, 415, 0.10, 0.09, 0.075);
  } },
  // --- 命が減る (敵が灯台に着いた) ---
  leak: { gap: 0.35, play() { // 低い二重の「ゴン」(灯台が揺れる)
    playTone('square', 196, 150, 0.28, 0.11);
    playTone('square', 147, 112, 0.34, 0.08, 0.02);
    playNoise(0.22, 0.07, 'lowpass', 420, 160);
  } },
  // --- 波の始め ---
  wave: { gap: 0.3, play() { // 雲の門からの合図: 遠くから聞こえる 2 音の角の音
    playTone('sawtooth', 262, 262, 0.26, 0.085, 0);
    playTone('sawtooth', 392, 392, 0.40, 0.095, 0.20);
    playNoise(0.5, 0.03, 'lowpass', 900, 500, 0.2);
  } },
  // --- ボスが来た ---
  boss: { gap: 1.0, play() { // 低い鳴りが広がり、岩の塊が着地する
    playTone('sine', 68, 40, 1.3, 0.20);
    playTone('sawtooth', 102, 61, 0.9, 0.06, 0.1);
    playNoise(1.0, 0.13, 'lowpass', 300, 70, 0.05);
  } },
  // --- 勝ち / 負け ---
  victory: { gap: 2.0, play() { // 灯台の光が取り戻す: 上昇する 4 音 + 高い残響
    const seq = [523, 659, 784, 1047];
    for (let i = 0; i < seq.length; i++) playTone('sine', seq[i], seq[i], 0.22, 0.10, i * 0.13);
    playTone('triangle', 1568, 1568, 0.7, 0.05, 0.55);
    playNoise(0.6, 0.03, 'highpass', 4000, 6000, 0.55);
  } },
  lose: { gap: 2.0, play() { // 灯台の光が消える: 下がる 3 音
    playTone('sine', 392, 370, 0.30, 0.11, 0);
    playTone('sine', 311, 292, 0.34, 0.11, 0.26);
    playTone('sine', 233, 175, 0.62, 0.12, 0.52);
    playNoise(0.8, 0.05, 'lowpass', 500, 120, 0.5);
  } },
};

// 音を鳴らす (gate を通してから play)。actx が無い・止まっている・連打時は何もしない。
function sfx(name, minGapOverride) {
  const def = SFX[name];
  if (!def) return;
  const gap = minGapOverride !== undefined ? minGapOverride : def.gap;
  if (!sfxGate(name, gap)) return;
  try { def.play(); } catch (e) { /* 音が壊れてもゲームは止まらない */ }
}

// ---------- 空 (canvas グラデーション・ステージごとに変える) ----------
// ステージ 1/2: 夕焼け (上: 夜明けの青 → 紫 (青×桃の変奏) → 地平: 太陽金・橙 → 下: 桃紫)
// ステージ 3 (回 25): 夜明け前 — 深い青と紫が主で、地平に太陽金の細い帯だけ。
//   ほかのステージ (橙の広い帯) とはっきり違う色 (5 色の明度・混ぜ変奏のみ)。
const STAGE_SKIES = [
  // 0: ステージ 1/2 の夕焼け
  [[0.00, '#24365a'], [0.20, '#35507e'], [0.36, '#6d5c8e'], [0.46, '#d98fa0'], [0.50, '#ffd9a0'],
   [0.55, '#f2b39a'], [0.62, '#f0a89a'], [0.70, '#e59aa4'], [0.82, '#a98bb0'], [1.00, '#5c5a86']],
  // 1: ステージ 3 の夜明け前 (青紫・地平は細い金の帯)
  [[0.00, '#1c2b4d'], [0.24, '#35507e'], [0.44, '#6d5c8e'], [0.52, '#ffd9a0'],
   [0.58, '#d9a0a8'], [0.68, '#a98bb0'], [0.82, '#6d5c8e'], [1.00, '#3a4a74']],
];
const STAGE_FOGS = [0xf0b49a, 0x9a86ae]; // 霧の色 (ステージ 3 は紫がかった朝もや)
let skyTex;
{
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 512;
  skyTex = new THREE.CanvasTexture(cv);
  skyTex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(500, 24, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(sky);
}
function drawSky(stageIdx) {
  const cv = skyTex.image;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  for (const [p, c] of STAGE_SKIES[stageIdx] || STAGE_SKIES[0]) grad.addColorStop(p, c);
  g.fillStyle = grad; g.fillRect(0, 0, 64, 512);
  skyTex.needsUpdate = true;
}
// ステージの見た目 (空と霧) を切り替える (buildStageMap から呼ぶ)
function applyStageLook(stageIdx) {
  drawSky(stageIdx);
  scene.fog.color.setHex(STAGE_FOGS[stageIdx] || STAGE_FOGS[0]);
}

// ---------- 光 ----------
// 半球光: 空は紫がかった夕焼け、下は雲の海の桃
const hemi = new THREE.HemisphereLight(0xcab8d6, 0xf2b39a, 0.95);
scene.add(hemi);
// 太陽の平行光: 低い角度 (夕方の光・長い影)・影 2048・柔らかい影
const sun = new THREE.DirectionalLight(0xffd9a0, 2.6);
sun.position.set(-78, 38, -50);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -85; sun.shadow.camera.right = 85;
sun.shadow.camera.top = 85; sun.shadow.camera.bottom = -85;
sun.shadow.camera.far = 320;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun);
// 太陽の光玉 (回 29: 遊ぶカメラの見える帯に下ろした)
// 平行光の位置 (仰角 ~22°) のままだと光玉は画面の上の縁より上に来て、遊ぶ画面では
// 一度も写らなかった (回 28 までの写真で空の帯が空だった)。
// 遊ぶカメラ (pitch 0.55・fov 50) の上縁は水平より 6.5° 下を向いていて、雲の海のふち
// (地平の帯) はその下の ~11.6° 目 → 光玉は仰角 -8.8° (帯の真ん中) に置く做法。
//   平行光の方向 (影の作り方) はそのまま — 光玉と影の向きはstylized にずらす做法
//   (影の向きを合わせると島々の当たりが全部変わるので触らない)。
{
  const s = new THREE.Mesh(
    new THREE.SphereGeometry(16, 16, 12),
    // 色を 1 より大きく (HDR・線形): 輝度 ~1.2 → ブルームのしきい値 0.88 を超えて太陽自身が光る。
    // ACES の後 ~233/255 で白飛び (235) にはかからない。
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 1.16, 0.82), fog: false })
  );
  // 遊ぶカメラ (target 0,1.5,3・yaw -0.25・pitch 0.55・dist 46) の真ん前・仰角 -8.8°・距離 ~455。
  s.position.set(103, -45, -400);
  scene.add(s);
}
// 灯台の点の光 (1 つだけ)
const beaconLight = new THREE.PointLight(0xffcf87, 60, 40, 1.8);

// ---------- 雲の海と雲 ----------
// canvas の模様 (雲の海・雲の面・雲の柱で使い回す)
function makeCanvasTex(size, h, draw) {
  const cv = document.createElement('canvas');
  cv.width = size; cv.height = h || size;
  draw(cv.getContext('2d'), cv.width, cv.height);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const clouds = [];      // 動く雲の粒の集まり
const cloudSheets = []; // ゆっくり回る雲の面
const cloudColumns = []; // 遠景の雲の柱
let seaTex;             // 雲の海の模様 (回 29: ループでゆっくり揺らして動かす)
{
  // 雲の海の模様: 桃金のやわらかなまだら
  seaTex = makeCanvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#f6c8ae'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 10 + Math.random() * 42;
      const c = Math.random() < 0.5 ? '255,217,160' : '242,167,179';
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, `rgba(${c},0.45)`);
      gr.addColorStop(1, `rgba(${c},0)`);
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
  // 雲の面の模様: 白桃のやわらかな粒 (alpha 付き)
  const sheetTex = makeCanvasTex(512, 512, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const x = Math.random() * w, y = Math.random() * h, r = 26 + Math.random() * 92;
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, 'rgba(255,240,228,0.9)');
      gr.addColorStop(0.55, 'rgba(250,214,196,0.5)');
      gr.addColorStop(1, 'rgba(250,214,196,0)');
      g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  });
  // 雲の柱の模様: 上下に溶ける帯
  const colTex = makeCanvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0.0, 'rgba(255,235,220,0)');
    gr.addColorStop(0.3, 'rgba(255,235,220,0.55)');
    gr.addColorStop(0.65, 'rgba(250,214,196,0.4)');
    gr.addColorStop(1.0, 'rgba(250,214,196,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });

  // 雲の海: 島の下の広い面 (光を受ける・影も受ける)
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(170, 48),
    new THREE.MeshStandardMaterial({ color: 0xffffff, map: seaTex, roughness: 1, metalness: 0,
      emissive: 0xf2a7b3, emissiveIntensity: 0.12 })
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -18;
  sea.receiveShadow = true;
  scene.add(sea);

  // 雲の面 2 枚: やわらかな雲のplaneが海の上にゆっくり動く
  const sheetGeo = new THREE.CircleGeometry(160, 40);
  for (const [y, op, spin] of [[-13.5, 0.8, 0.006], [-9.5, 0.55, -0.004]]) {
    const grp = new THREE.Group();
    const m = new THREE.Mesh(sheetGeo, new THREE.MeshStandardMaterial({
      map: sheetTex, transparent: true, depthWrite: false, roughness: 1, metalness: 0,
      emissive: 0xf2a7b3, emissiveIntensity: 0.1, opacity: op,
    }));
    m.rotation.x = -Math.PI / 2;
    grp.add(m);
    grp.position.y = y;
    grp.userData.spin = spin;
    scene.add(grp);
    cloudSheets.push(grp);
  }

  // 雲の粒の集まり (既存・動かす)
  const cloudMat = new THREE.MeshStandardMaterial({ color: 0xf7d3c0, roughness: 1, metalness: 0,
    emissive: 0xf2a7b3, emissiveIntensity: 0.10 });
  const blobGeo = new THREE.SphereGeometry(1, 10, 8);
  for (let i = 0; i < 16; i++) {
    const grp = new THREE.Group();
    const n = 3 + Math.floor(Math.random() * 3);
    for (let j = 0; j < n; j++) {
      const m = new THREE.Mesh(blobGeo, cloudMat);
      const s = 2.5 + Math.random() * 4;
      m.scale.set(s, s * 0.45, s * 0.8);
      m.position.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 1.2, (Math.random() - 0.5) * 5);
      grp.add(m);
    }
    grp.position.set((Math.random() - 0.5) * 220, -12 + Math.random() * 8, (Math.random() - 0.5) * 160);
    grp.userData.speed = 0.4 + Math.random() * 0.7;
    scene.add(grp);
    clouds.push(grp);
  }

  // 雲の柱: 遠景で地平に立ちのぼるやわらかな帯 (霧で溶ける)
  const colGeo = new THREE.CylinderGeometry(5, 8, 26, 10, 1, true);
  const colMat = new THREE.MeshStandardMaterial({
    map: colTex, transparent: true, depthWrite: false, side: THREE.DoubleSide,
    roughness: 1, metalness: 0, emissive: 0xf2a7b3, emissiveIntensity: 0.15,
  });
  // 回 29: 北の空の帯に 2 本足す (遊ぶカメラの真ん前の左右・雲の海から立ちのぼる)
  for (const [x, y, z] of [[-95, -4, -60], [110, -2, -45], [-70, -6, 95], [55, -4, 110], [125, -2, 25],
    [-30, -6, -112], [78, -6, -68]]) {
    const m = new THREE.Mesh(colGeo, colMat);
    m.position.set(x, y, z);
    m.userData.spin = 0.02 + Math.random() * 0.02;
    scene.add(m);
    cloudColumns.push(m);
  }
}

// 遠景の浮かぶ島 (雲の海のふちぎわに、地平の帯にシルエットが出る距離)
// 回 29: 6 個にして (手前に滝つきの 1 個)、草の上面と岩の底をそれぞれ 1 mesh に合成
// (draw call 10 → 2)。半径は固定 (滝の anchors を毎回同じ所に置くため・乱数やめない)。
const FAR_ISLES = [
  { x: -120, y: -4, z: -80, r: 9.5 },
  { x: 135, y: 0, z: -95, r: 11 },
  { x: -85, y: 2, z: 115, r: 8 },
  { x: 140, y: 4, z: 45, r: 10 },
  { x: 15, y: -6, z: -140, r: 12 },
  { x: 30, y: -2, z: -95, r: 8.5 }, // 回 29: 手前 (北の空の帯に写る・滝つき)
];
{
  const rockMat = new THREE.MeshStandardMaterial({ color: C_ROCK, roughness: 0.95 });
  const grassMat = new THREE.MeshStandardMaterial({ color: C.green, roughness: 0.9 });
  const grassParts = [], rockParts = [];
  for (const it of FAR_ISLES) {
    const top = new THREE.CylinderGeometry(it.r, it.r * 0.9, 1.6, 8);
    top.translate(it.x, it.y, it.z);
    grassParts.push(top);
    const bot = new THREE.CylinderGeometry(it.r * 0.9, 0.3, it.r * 1.7, 8);
    bot.translate(it.x, it.y - it.r * 0.85 - 0.8, it.z);
    rockParts.push(bot);
  }
  // 回 29: 手前の島の岩の尖塔 2 本 (地平の帯にシルエットが出る)
  const spire = (x, y, z, r, h) => {
    const g = new THREE.ConeGeometry(r, h, 6);
    g.translate(x, y, z);
    rockParts.push(g);
  };
  spire(32.5, 0.2, -97, 0.9, 3.2);
  spire(27.6, 0.0, -92.6, 0.6, 2.2);
  const grassMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(grassParts, false), grassMat);
  const rockMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(rockParts, false), rockMat);
  scene.add(grassMesh, rockMesh);
}

// ---------- 鳥の群れ (回 29: 飾り — 敵ではない・ゆっくり飛ぶ) ----------
// 16 羽を 3 つの InstancedMesh (胴・左羽・右羽) で描く (draw call 3・三角形 ~830)。
// 夜明けの青の暗い変奏のシルエット (MeshBasicMaterial・光らない・fog で遠くが溶ける)。
// 島より高い y ~10.5 をゆっくり一周する (半径 70・一周 ~300 秒)。羽ばたきは個体ごとに
// 周数と位相をずらす (集団で同期しない)。Zenmai の鳥 (空の道・y ~5) とは高さが違う。
const BIRD_N = 16;
let flockBody, flockWingL, flockWingR;
const flockOff = [];
{
  const mat = new THREE.MeshBasicMaterial({ color: 0x2a3a5e, side: THREE.DoubleSide });
  // 胴 (細長い球)
  const bodyGeo = new THREE.SphereGeometry(0.09, 6, 5);
  bodyGeo.scale(1, 0.85, 2.6);
  // 羽 (原点 = 肩・+x に開く 2 三角形の板。side -1 で左羽に反転)
  const wingGeo = (side) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([
      0, 0, 0.16, side * 1.15, 0.06, -0.08, side * 0.92, 0, -0.26, 0, 0, -0.14,
    ], 3));
    g.setIndex(side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    g.computeVertexNormals();
    return g;
  };
  flockBody = new THREE.InstancedMesh(bodyGeo, mat, BIRD_N);
  flockWingL = new THREE.InstancedMesh(wingGeo(-1), mat, BIRD_N);
  flockWingR = new THREE.InstancedMesh(wingGeo(1), mat, BIRD_N);
  for (const m of [flockBody, flockWingL, flockWingR]) {
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    scene.add(m);
  }
  for (let i = 0; i < BIRD_N; i++) {
    flockOff.push({
      x: (Math.random() - 0.5) * 13, y: (Math.random() - 0.5) * 2.6, z: (Math.random() - 0.5) * 13,
      s: 0.85 + Math.random() * 0.45,
      ff: 5.0 + Math.random() * 1.6, fp: Math.random() * 7, // 羽ばたきの周数と位相
      bf: 0.5 + Math.random() * 0.5, bp: Math.random() * 7, // 上下のゆらぎ
    });
  }
}
// 群れの道: 半径 70 の円・y 10.5 (+ 上下に 1.6 ゆらり)・角速度 0.021 rad/s。
// 位相 3.09: 遊び始めて ~45〜120 秒の間に北の空 (遊ぶカメラの真ん前) を通る做法
// (点検の決まった入力の後の写真に写るように)。
const FLOCK = { R: 70, y: 10.5, w: 0.021, ph: 3.09 };
const _fd = new THREE.Object3D();
const _fm = new THREE.Matrix4();
const _fr = new THREE.Matrix4();
function updateBirdFlock(t) {
  const th = FLOCK.ph + t * FLOCK.w;
  const cx = Math.cos(th) * FLOCK.R, cz = Math.sin(th) * FLOCK.R;
  const cy = FLOCK.y + Math.sin(t * 0.11) * 1.6;
  const yaw = Math.atan2(-Math.sin(th), Math.cos(th)); // 進む向き (円の接線)
  for (let i = 0; i < BIRD_N; i++) {
    const o = flockOff[i];
    const bob = Math.sin(t * o.bf + o.bp) * 0.5;
    _fd.position.set(cx + o.x, cy + o.y + bob, cz + o.z);
    _fd.rotation.set(0, yaw, 0);
    _fd.scale.setScalar(o.s);
    _fd.updateMatrix();
    flockBody.setMatrixAt(i, _fd.matrix);
    // 羽は胴のローカル Z (進む軸) のまわりに上下に振る (左右は逆向き)
    const flap = Math.sin(t * o.ff + o.fp) * 0.85;
    _fr.makeRotationZ(flap);
    _fm.multiplyMatrices(_fd.matrix, _fr);
    flockWingL.setMatrixAt(i, _fm);
    _fr.makeRotationZ(-flap);
    _fm.multiplyMatrices(_fd.matrix, _fr);
    flockWingR.setMatrixAt(i, _fm);
  }
  flockBody.instanceMatrix.needsUpdate = true;
  flockWingL.instanceMatrix.needsUpdate = true;
  flockWingR.instanceMatrix.needsUpdate = true;
}

// ---------- 道 (点の列・ステージごとに変える — 回 25) ----------
// 各ステージの道は STAGE_MAPS (島の作り直しセクション) にデータで持つ。
// PATH / segLens / PATH_LEN は「今できているステージ」の列 (buildStageMap が差し替える)。
let PATH = [], segLens = [0], PATH_LEN = 0;
function setTrack(pts) {
  PATH = pts;
  segLens = [0];
  for (let i = 1; i < PATH.length; i++) segLens.push(segLens[i - 1] + PATH[i].distanceTo(PATH[i - 1]));
  PATH_LEN = segLens[segLens.length - 1];
}

// 道の位置・向き (点の列と累計长度から。地上の道と空の道で使い回す)
function trackPosAt(pts, lens, d, out) {
  out = out || new THREE.Vector3();
  if (d <= 0) return out.copy(pts[0]);
  if (d >= lens[lens.length - 1]) return out.copy(pts[pts.length - 1]);
  let i = 1;
  while (i < lens.length && lens[i] < d) i++;
  const t = (d - lens[i - 1]) / (lens[i] - lens[i - 1]);
  return out.copy(pts[i - 1]).lerp(pts[i], t);
}
function trackDirAt(pts, lens, d, out) {
  out = out || new THREE.Vector3();
  const dd = Math.min(d, lens[lens.length - 1] - 0.01);
  let i = 1;
  while (i < lens.length && lens[i] < dd) i++;
  return out.copy(pts[i]).sub(pts[i - 1]).setY(0).normalize();
}
function pathPosAt(d, out) { return trackPosAt(PATH, segLens, d, out); }
function pathDirAt(d, out) { return trackDirAt(PATH, segLens, d, out); }

// ---------- 空の道 (ゼンマイの鳥が飛ぶ・回 15) ----------
// 地上の道の上の高い所 (だいたい 4.3 上・少し横にずらす) をなめる別の空の道。
// 鳥は道より速く (3.0〜3.6 対 2.1〜2.6) 体力は少ない (14 対 20)。
// 塔の範囲は高さ差も含むので地上の塔も鳥に届く (birdcheck で確かめた:
// 火媒 9 はほぼ全長を覆う・稲妻 8.5 もほぼ全長・霜 5.5 は置き場のそばの一部)。
// 花火塔 (groundOnly) は鳥を撃てない (爆ぜもかからない・回 9 の構造化どおり)。
// 各ステージの空の道は STAGE_MAPS[].aerials に持つ (回 25: ステージ 3 は 2 本)。
// 鳥は産まれた時にランダムで 1 本を選ぶ (e.route)。
let AERIALS = []; // [{ pts, lens, len }]
function setAerials(list) {
  AERIALS = list.map(pts => {
    const lens = [0];
    for (let i = 1; i < pts.length; i++) lens.push(lens[i - 1] + pts[i].distanceTo(pts[i - 1]));
    return { pts, lens, len: lens[lens.length - 1] };
  });
}
function aerialPosAt(d, out, route = 0) { const a = AERIALS[route] || AERIALS[0]; return trackPosAt(a.pts, a.lens, d, out); }
function aerialDirAt(d, out, route = 0) { const a = AERIALS[route] || AERIALS[0]; return trackDirAt(a.pts, a.lens, d, out); }

// 道の帯の geometry (buildStageMap から呼ぶ — MAP_GROUP に入る)
function buildPathRibbon() {
  const W = 1.5;
  const pos = [], idx = [];
  const dir = new THREE.Vector3();
  for (let i = 0; i < PATH.length; i++) {
    const p = PATH[i];
    if (i === 0) dir.copy(PATH[1]).sub(PATH[0]);
    else if (i === PATH.length - 1) dir.copy(PATH[i]).sub(PATH[i - 1]);
    else dir.copy(PATH[i + 1]).sub(PATH[i - 1]);
    dir.y = 0; dir.normalize();
    const nx = -dir.z, nz = dir.x;
    pos.push(p.x + nx * W / 2, p.y, p.z + nz * W / 2);
    pos.push(p.x - nx * W / 2, p.y, p.z - nz * W / 2);
    if (i < PATH.length - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const ribbon = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: C_STONE, roughness: 0.9, side: THREE.DoubleSide,
  }));
  ribbon.receiveShadow = true;
  MAP_GROUP.add(ribbon);
}

// ---------- 素材と合成の道具 (回 5: 島と橋) ----------
const grassMat = new THREE.MeshStandardMaterial({ color: C.green, roughness: 0.9 });
const rockMat = new THREE.MeshStandardMaterial({ color: C_ROCK, roughness: 0.95 });
const stoneMat = new THREE.MeshStandardMaterial({ color: C_STONE, roughness: 0.85 });
const brassMat = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.35, metalness: 0.85 });
const darkBrassMat = new THREE.MeshStandardMaterial({ color: C_DARK_BRASS, roughness: 0.5, metalness: 0.7 });
const woodMat = new THREE.MeshStandardMaterial({ color: C_WOOD, roughness: 0.8 });
// vertexColors 版 (部品をまとめて 1 mesh にして draw call を抑える)
const woodMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 });
const darkBrassMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.7 });
const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
const edgeStoneMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const C_DIRT = 0x75512a; // 土 (brass の暗い変奏)
// 島のつくり直し用のグループ (回 25): 道・置き場・島・橋・ふちの石・門・滝は全部ここに入る。
// ステージが変わると中身を捨てて作り直す (灯台と雲と塔はそのまま)。
const MAP_GROUP = new THREE.Group();
scene.add(MAP_GROUP);

// 種付き乱数 (島や橋の形を毎回同じにする)
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const _eul = new THREE.Euler();
function xform(geo, x, y, z, ry = 0, sx = 1, sy = 1, sz = 1, rx = 0, rz = 0) {
  _eul.set(rx, ry, rz);
  const m = new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(_eul),
    new THREE.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  return geo;
}
function paint(geo, color, jitter, rnd) {
  const c = (color && color.isColor) ? color : new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const j = jitter ? 1 + (rnd() - 0.5) * jitter : 1;
    arr[i * 3] = Math.min(1, c.r * j);
    arr[i * 3 + 1] = Math.min(1, c.g * j);
    arr[i * 3 + 2] = Math.min(1, c.b * j);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
function mergeParts(parts, mat, cast = true) {
  const geo = BufferGeometryUtils.mergeGeometries(parts, false);
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  MAP_GROUP.add(m);
  return m;
}
const _pv = new THREE.Vector3();
function nearPath(x, z, rad) {
  for (let d = 0; d <= PATH_LEN; d += 1.0) {
    pathPosAt(d, _pv);
    const dx = _pv.x - x, dz = _pv.z - z;
    if (dx * dx + dz * dz < rad * rad) return true;
  }
  return false;
}

// ---------- 置き場 (島の草の房が避けるので島の前に作る) ----------
// 置き場の数はステージごと (STAGE_MAPS[].slotFr — 回 25: ステージ 3 は 13 個)。
const slots = []; // { pos, pad, ring, tower, index }
function buildSlots(fr) {
  const padGeo = new THREE.CylinderGeometry(1.05, 1.15, 0.28, 10);
  const ringGeo = new THREE.TorusGeometry(0.92, 0.05, 6, 24);
  const ringMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 0.7 });
  for (let i = 0; i < fr.length; i++) {
    const d = fr[i] * PATH_LEN;
    const p = pathPosAt(d);
    const dir = pathDirAt(d);
    const side = (i % 2 === 0) ? 1 : -1;
    const pos = new THREE.Vector3(p.x - dir.z * side * 2.3, p.y - 0.1, p.z + dir.x * side * 2.3);
    const pad = new THREE.Mesh(padGeo, stoneMat);
    pad.position.copy(pos);
    pad.receiveShadow = true;
    const ring = new THREE.Mesh(ringGeo, ringMat.clone());
    ring.rotation.x = Math.PI / 2;
    ring.position.copy(pos).add(new THREE.Vector3(0, 0.18, 0));
    MAP_GROUP.add(pad, ring);
    slots.push({ pos, pad, ring, tower: null, index: slots.length });
  }
}

// ---------- 浮かぶ島 (ゆがいた上面 + 土の帯 + 重ねた岩の底) ----------
function makeIsland(x, z, r, seed) {
  const rnd = mulberry32(seed);
  const parts = [];
  // 上面のふちをゆがませる (角度ごとの波)
  const wobble = a => 1 + 0.09 * Math.sin(a * 3 + seed * 1.7) + 0.05 * Math.sin(a * 5 + seed * 0.9) + 0.03 * Math.sin(a * 8 + seed * 2.3);
  const displace = (geo, k) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const px = p.getX(i), pz = p.getZ(i);
      const w = 1 + (wobble(Math.atan2(pz, px)) - 1) * k;
      p.setX(i, px * w); p.setZ(i, pz * w);
    }
    geo.computeVertexNormals();
    return geo;
  };
  // 草の上面 (上面は平ら・道と置き場を壊さない)
  const top = displace(new THREE.CylinderGeometry(r, r * 0.97, 1.0, 14, 1), 1);
  xform(top, 0, 0.2, 0);
  parts.push(paint(top.toNonIndexed(), C.green, 0.16, rnd));
  // 土の帯
  const dirt = displace(new THREE.CylinderGeometry(r * 0.97, r * 0.78, 1.1, 14, 1), 0.9);
  xform(dirt, 0, -0.85, 0);
  parts.push(paint(dirt.toNonIndexed(), C_DIRT, 0.18, rnd));
  // 岩の底: 下へ細って重ねた岩 (箱や円錐ではなく rock の積み重ね)
  let dx = 0, dz = 0;
  let topY = -1.2; // 土の帯の下から、上の岩の底まで重ねていく
  const rockFr = [0.45, 0.36, 0.28, 0.21, 0.15, 0.10];
  for (let i = 0; i < 6; i++) {
    const s = Math.max(0.12, r * rockFr[i]);
    const hy = s * 0.8;
    const cy = topY - hy * 0.55;
    const rock = new THREE.DodecahedronGeometry(1, 0);
    xform(rock, dx, cy, dz, rnd() * 6.28, s, hy, s * (0.85 + rnd() * 0.3), rnd() * 0.5, rnd() * 0.5);
    parts.push(paint(rock, new THREE.Color(C_ROCK).multiplyScalar(0.95 - i * 0.08), 0.14, rnd));
    topY = cy - hy * 0.75;
    dx += (rnd() - 0.5) * r * 0.12;
    dz += (rnd() - 0.5) * r * 0.12;
  }
  // 底から落ちる岩片 (細って消える)
  for (let i = 0; i < 2; i++) {
    const s = Math.max(0.06, r * (0.09 - i * 0.03));
    const rock = new THREE.DodecahedronGeometry(1, 0);
    xform(rock, dx + (rnd() - 0.5) * r * 0.4, topY - 0.5 - i * 1.0, dz + (rnd() - 0.5) * r * 0.4, rnd() * 6.28, s, s, s, rnd(), rnd());
    parts.push(paint(rock, new THREE.Color(C_ROCK).multiplyScalar(0.7), 0.1, rnd));
  }
  // 上面の岩
  for (let i = 0; i < 4; i++) {
    const a = rnd() * 6.28;
    const rr = r * (0.35 + rnd() * 0.45);
    const s = 0.3 + rnd() * 0.4;
    const rock = new THREE.DodecahedronGeometry(1, 0);
    xform(rock, Math.cos(a) * rr, 0.7 + s * 0.25, Math.sin(a) * rr, rnd() * 6.28, s, s * 0.7, s, rnd() * 0.6, rnd() * 0.6);
    parts.push(paint(rock, C_ROCK, 0.15, rnd));
  }
  // 草の房 (道と置き場を避けて)
  let tries = 0, placed = 0;
  while (placed < 6 && tries < 48) {
    tries++;
    const a = rnd() * 6.28;
    const rr = r * (0.3 + rnd() * 0.55);
    const lx = Math.cos(a) * rr, lz = Math.sin(a) * rr;
    if (nearPath(x + lx, z + lz, 1.6)) continue;
    let bad = false;
    for (const s of slots) {
      const ddx = s.pos.x - (x + lx), ddz = s.pos.z - (z + lz);
      if (ddx * ddx + ddz * ddz < 2.6) { bad = true; break; }
    }
    if (bad) continue;
    placed++;
    const tuft = new THREE.ConeGeometry(0.13 + rnd() * 0.09, 0.38 + rnd() * 0.26, 5);
    xform(tuft, lx, 0.82, lz, rnd() * 6.28);
    parts.push(paint(tuft.toNonIndexed(), C.green, 0.25, rnd));
  }
  const geo = BufferGeometryUtils.mergeGeometries(parts, false);
  geo.translate(x, 0, z);
  const m = new THREE.Mesh(geo, islandMat);
  m.castShadow = true;
  m.receiveShadow = true;
  MAP_GROUP.add(m);
  return m;
}

// ---------- 橋 (木の板 + 通し梁 + 紐の手すり・2 mesh に合成) ----------
// 橋の位置はステージごと (STAGE_MAPS[].bridges = PATH の index 対)。
function buildBridges(bridgePairs) {
  const woodParts = [], brassParts = [];
  const rnd = mulberry32(7);
  const plankBase = new THREE.BoxGeometry(1.9, 0.12, 0.55);
  for (const [a, b] of bridgePairs) {
    const pa = PATH[a], pb = PATH[b];
    const len = pa.distanceTo(pb);
    const n = Math.max(4, Math.floor(len / 0.62));
    const dir = pb.clone().sub(pa).normalize();
    const yaw = Math.atan2(dir.x, dir.z);
    const mid = pa.clone().lerp(pb, 0.5);
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const p = pa.clone().lerp(pb, t);
      const plank = plankBase.clone();
      xform(plank, p.x, p.y - 0.12 + (rnd() - 0.5) * 0.04, p.z, yaw + (rnd() - 0.5) * 0.09);
      woodParts.push(paint(plank.toNonIndexed(), C_WOOD, 0.14, rnd));
      if (i % 4 === 0) {
        const side = (i % 8 === 0) ? 1 : -1;
        const nx = -dir.z * side * 0.95, nz = dir.x * side * 0.95;
        const post = new THREE.CylinderGeometry(0.055, 0.075, 0.9, 6);
        xform(post, p.x + nx, p.y + 0.24, p.z + nz);
        brassParts.push(paint(post.toNonIndexed(), C_DARK_BRASS, 0.1, rnd));
      }
    }
    // 通し梁 2 本と紐の手すり 2 段 (両ふち)
    for (const s of [1, -1]) {
      const nx = -dir.z * s * 0.8, nz = dir.x * s * 0.8;
      const str = new THREE.BoxGeometry(0.16, 0.22, len + 0.5);
      str.rotateY(yaw);
      str.translate(mid.x + nx, mid.y - 0.3, mid.z + nz);
      woodParts.push(paint(str.toNonIndexed(), C_WOOD, 0.1, rnd));
      for (const [hy, rad] of [[0.66, 0.035], [0.4, 0.028]]) {
        const rope = new THREE.CylinderGeometry(rad, rad, len + 0.3, 5);
        rope.rotateX(Math.PI / 2);
        rope.rotateY(yaw);
        rope.translate(mid.x + nx, mid.y + hy, mid.z + nz);
        brassParts.push(paint(rope.toNonIndexed(), C_DARK_BRASS, 0.08, rnd));
      }
    }
  }
  mergeParts(woodParts, woodMatV);
  mergeParts(brassParts, darkBrassMatV);
}

// ---------- 道のふちの石と灯 (敵の通る所が一目で分かるように) ----------
function buildEdgeStones() {
  const stoneParts = [];
  const rnd = mulberry32(21);
  const lampPosts = [], lampOrbs = [];
  const lampPostBase = new THREE.CylinderGeometry(0.05, 0.075, 0.85, 5);
  const lampOrbBase = new THREE.SphereGeometry(0.13, 8, 6);
  const lampOrbMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 2.2 });
  // ふちの石 (道の両ふち・約 1.7 ごと)
  for (let d = 1.6; d < PATH_LEN - 2.5; d += 1.7) {
    const p = pathPosAt(d);
    const dir = pathDirAt(d);
    const side = (Math.floor(d / 1.7) % 2 === 0) ? 1 : -1;
    const off = 0.95 + rnd() * 0.3;
    const s = 0.13 + rnd() * 0.15;
    const rock = new THREE.DodecahedronGeometry(1, 0);
    xform(rock, p.x - dir.z * side * off, p.y + 0.02, p.z + dir.x * side * off,
      rnd() * 6.28, s, s * 0.75, s, rnd() * 0.6, rnd() * 0.6);
    stoneParts.push(paint(rock, C_STONE, 0.16, rnd));
  }
  // 道の灯 (6.5 ごとのどちか片側) + 灯の石台
  for (let d = 3; d < PATH_LEN - 3; d += 6.5) {
    const p = pathPosAt(d);
    const dir = pathDirAt(d);
    const side = (Math.floor(d / 6.5) % 2 === 0) ? 1 : -1;
    const lx = p.x - dir.z * side * 1.15, lz = p.z + dir.x * side * 1.15;
    const post = lampPostBase.clone();
    xform(post, lx, p.y + 0.35, lz);
    lampPosts.push(paint(post.toNonIndexed(), C_DARK_BRASS, 0.08, rnd));
    const base = new THREE.DodecahedronGeometry(1, 0);
    xform(base, lx, p.y + 0.05, lz, rnd() * 6.28, 0.22, 0.16, 0.22, rnd(), rnd());
    stoneParts.push(paint(base, C_STONE, 0.12, rnd));
    const orb = lampOrbBase.clone();
    orb.translate(lx, p.y + 0.88, lz);
    lampOrbs.push(orb);
  }
  mergeParts(stoneParts, edgeStoneMat);
  mergeParts(lampPosts, darkBrassMatV);
  mergeParts(lampOrbs, lampOrbMat, false);
}

// ---------- 雲の門 ----------
function buildGate() {
  const gate = new THREE.Group();
  const ring = new THREE.Mesh(new THREE.TorusGeometry(3, 0.55, 10, 22), rockMat);
  ring.position.y = 2.9;
  ring.castShadow = true;
  gate.add(ring);
  // brass の留め金
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const stud = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.28, 0.28), brassMat);
    stud.position.set(Math.cos(a) * 3, 2.9 + Math.sin(a) * 3, 0.5);
    gate.add(stud);
  }
  // もやの光の面
  const mist = new THREE.Mesh(
    new THREE.CircleGeometry(2.6, 24),
    new THREE.MeshBasicMaterial({ color: C.pink, transparent: true, opacity: 0.4, fog: true })
  );
  mist.position.y = 2.9;
  gate.add(mist);
  const dir = pathDirAt(0.1);
  gate.position.copy(PATH[0]).addScaledVector(dir, -1.2);
  gate.rotation.y = Math.atan2(dir.x, dir.z);
  MAP_GROUP.add(gate);
}

// ---------- 空の灯台 (核・回 22 の作り込み) ----------
// 従来より背が高い (水晶の玉の world y ~12.55・従来 9.6) → どの島からでも見える (ART)。
// 石と brass の部品はそれぞれ 1 mesh に合成 (draw call 抑え — 塔の回 19 と同じ做法)。
// 回る光: 光の筋 2 本を少し下向きに傾け、雲の海 (雲の面 y -9.5) まで届かせる +
//   雲の面上に光の粒が筋について回る (additive・辉度 0.17/0.22 → 光らない・bloomcheck)。
// 光る面: 水晶の玉 + 光の輪 (halo) + 軸の窓 4 枚 (gold emissive ×2.0 → 光る)。
// 命が減る時 (leakPulse・敵が着いた時 1 だけ点いて 0.8 秒で戻る): 玉と点の光と筋と
//   光の粒が弱まり、赤いふち (基壇のふちと-gallery のふち) が赤く光る。
//   単発の 0.8 秒パルスなので点滅の決まり (1 秒に 3 回より多く大きく変えない) に反しない。
const lighthouse = new THREE.Group();
let beaconOrb, beamGroup, beamMat, beamSpotMat, haloMat, redRimMat, beaconHalo;
{
  const ORB_Y = 11.95;    // 水晶の玉の高さ (灯台 local・world 12.55)
  const BEAM_TILT = 0.30; // 光の筋の下向き傾き (rad) — 雲の海を照らす
  const SPOT_DIST = 73.3; // 玉から雲の面 (world y -9.1) までの軸上の距離
  const stoneParts = [], brassParts = [];
  // 石: 八角の基壇 2 段 + 细まる軸 + gallery の台 (青の明るさ変奏)
  stoneParts.push(colored(xform(new THREE.CylinderGeometry(3.3, 3.9, 0.7, 8), 0, 0.35, 0), 0x8f9cba));
  stoneParts.push(colored(xform(new THREE.CylinderGeometry(2.5, 3.1, 1.1, 8), 0, 1.25, 0), C_STONE));
  stoneParts.push(colored(xform(new THREE.CylinderGeometry(0.72, 1.55, 8.2, 8), 0, 5.9, 0), 0xa4b0ca));
  stoneParts.push(colored(xform(new THREE.CylinderGeometry(1.85, 1.5, 0.4, 8), 0, 10.2, 0), C_STONE));
  const stoneMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(stoneParts, false), edgeStoneMat);
  stoneMesh.castShadow = true; stoneMesh.receiveShadow = true;
  lighthouse.add(stoneMesh);
  // brass: 軸の環 3 + gallery の手すり (柱 8 + 手すり帯) + 鰭 4 枚 + 尖り屋根と宝珠
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.TorusGeometry(1.5 - i * 0.24, 0.09, 8, 20);
    ring.rotateX(Math.PI / 2); ring.translate(0, 2.9 + i * 2.1, 0);
    brassParts.push(colored(ring, C.brass));
  }
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const post = new THREE.CylinderGeometry(0.05, 0.05, 0.75, 5);
    post.translate(Math.cos(a) * 1.68, 10.75, Math.sin(a) * 1.68);
    brassParts.push(colored(post, C_DARK_BRASS));
  }
  const rail = new THREE.TorusGeometry(1.68, 0.05, 6, 24);
  rail.rotateX(Math.PI / 2); rail.translate(0, 11.1, 0);
  brassParts.push(colored(rail, C.brass));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const fin = new THREE.BoxGeometry(0.16, 2.3, 1.15);
    fin.rotateZ(0.25); fin.rotateY(-a); // 湾曲した板のように傾ける (従来と同じ傾き)
    fin.translate(Math.cos(a) * 1.15, ORB_Y, Math.sin(a) * 1.15);
    brassParts.push(colored(fin, C.brass));
  }
  const cap = new THREE.ConeGeometry(1.0, 1.1, 8);
  cap.translate(0, ORB_Y + 1.55, 0);
  brassParts.push(colored(cap, C_DARK_BRASS));
  const finial = new THREE.SphereGeometry(0.14, 6, 5);
  finial.translate(0, ORB_Y + 2.25, 0);
  brassParts.push(colored(finial, C.brass));
  const brassMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(brassParts, false), darkBrassMatV);
  brassMesh.castShadow = true; brassMesh.receiveShadow = true;
  lighthouse.add(brassMesh);
  // 水晶の玉 (光る)
  beaconOrb = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.0, 1),
    new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: C.gold, emissiveIntensity: 2.6, roughness: 0.2 })
  );
  beaconOrb.position.y = ORB_Y;
  lighthouse.add(beaconOrb);
  // 光の輪 (玉のまわりの光る面・ゆっくり予動する — ループで回す)
  const haloGeo = new THREE.TorusGeometry(1.5, 0.055, 6, 28);
  haloGeo.rotateX(Math.PI / 2);
  haloMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 1.6, roughness: 0.3 });
  beaconHalo = new THREE.Mesh(haloGeo, haloMat);
  beaconHalo.position.y = ORB_Y;
  lighthouse.add(beaconHalo);
  // 軸の窓 4 枚 (光る面・細い縦の slit)
  const winParts = [];
  const winSpots = [[0.4, 4.2], [Math.PI - 0.4, 5.6], [Math.PI / 2 + 0.4, 6.9], [Math.PI * 1.5 + 0.4, 8.3]];
  for (const [a, y] of winSpots) {
    const r = 1.55 - (y - 1.8) * (0.83 / 8.2) + 0.02; // 軸の表面に slightly 出す
    const box = new THREE.BoxGeometry(0.14, 0.9, 0.08);
    box.rotateY(Math.PI / 2 - a); // 外側を向く
    box.translate(Math.cos(a) * r, y, Math.sin(a) * r);
    winParts.push(box);
  }
  const winMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 2.0, roughness: 0.3 });
  const winMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(winParts, false), winMat);
  lighthouse.add(winMesh);
  // 赤いふち (命が減ると光る — 基壇のふちと gallery のふちを 1 mesh に)
  const rim1 = new THREE.TorusGeometry(3.38, 0.07, 6, 28);
  rim1.rotateX(Math.PI / 2); rim1.translate(0, 0.72, 0);
  const rim2 = new THREE.TorusGeometry(1.92, 0.08, 6, 24);
  rim2.rotateX(Math.PI / 2); rim2.translate(0, 10.42, 0);
  redRimMat = new THREE.MeshStandardMaterial({ color: 0x4a2530, emissive: 0xe2606e, emissiveIntensity: 0.12, roughness: 0.5, metalness: 0.3 });
  const rimMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries([rim1, rim2], false), redRimMat);
  lighthouse.add(rimMesh);
  beaconLight.position.set(0, ORB_Y, 0);
  lighthouse.add(beaconLight);
  // 回る光の筋 (2 向き・少し下向きに傾けて雲の海まで届かせる)
  beamGroup = new THREE.Group();
  beamGroup.position.y = ORB_Y;
  beamMat = new THREE.MeshBasicMaterial({
    color: C.gold, transparent: true, opacity: 0.16,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const cosT = Math.cos(BEAM_TILT), sinT = Math.sin(BEAM_TILT);
  const beamParts = [], spotParts = [];
  for (const s of [1, -1]) {
    // 錘の軸 (+Y) を (s*cosT, -sinT, 0) に向ける: rotateZ(-s*(π/2+TILT))
    const cone = new THREE.ConeGeometry(2.8, SPOT_DIST + 1.7, 12, 1, true);
    cone.rotateZ(-s * (Math.PI / 2 + BEAM_TILT));
    const ax = s * cosT, ay = -sinT;
    // 頂点を玉の中心から 1.4 離す (玉が見えるように)
    cone.translate(ax * (1.4 - (SPOT_DIST + 1.7) / 2), ay * (1.4 - (SPOT_DIST + 1.7) / 2), 0);
    beamParts.push(cone);
    // 雲の面上の光の粒 (筋の先について回る・world y -9.1)
    const spot = new THREE.CircleGeometry(4.6, 20);
    spot.rotateX(-Math.PI / 2);
    spot.translate(ax * SPOT_DIST, ay * SPOT_DIST, 0);
    spotParts.push(spot);
  }
  const beamMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(beamParts, false), beamMat);
  beamMesh.renderOrder = 2;
  beamGroup.add(beamMesh);
  beamSpotMat = new THREE.MeshBasicMaterial({
    color: C.gold, transparent: true, opacity: 0.22,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const spotMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(spotParts, false), beamSpotMat);
  spotMesh.renderOrder = 2;
  beamGroup.add(spotMesh);
  lighthouse.add(beamGroup);
  lighthouse.position.set(28, 0.6, -2);
  scene.add(lighthouse);
}

// ---------- 塔 ----------
// upCost: [1→2 段, 2→3 段] の値段 (段ごとに上がる・RULES の「値段は段ごとに上がる」)
const TOWER_DEFS = {
  1: { name: '火媒塔', cost: 50, range: 9.0, rate: 0.24, dmg: 6, upCost: [40, 65] },
  // 花火塔: 爆ぜる塔 (地上のみ)。速く撃つ塔 (火媒) と値段と強さを分ける:
  //   火媒 50 金・0.24 秒・単体 6 (連射) / 花火 75 金・1.5 秒・範囲 14 (遅く強い・まとめて)
  2: { name: '花火塔', cost: 75, range: 8.5, rate: 1.5, dmg: 14, splash: 2.6, groundOnly: true, upCost: [60, 95] },
  // 霜つ切塔: 範囲内の敵の足を遅くする (SLOW_FACTOR 0.55 ≈ 半分の速さ・傷は小さい dmg 2)。
  // 1.7 秒ごとの脈動で slow が 2.2 秒続く → 範囲内の敵は連続して遅くなり、
  // 範囲を出ると最大 2.2 秒で通常の速さに戻る (RULES の「遅くする塔」)。
  3: { name: '霜つ切塔', cost: 60, range: 5.5, rate: 1.7, dmg: 2, slowTime: 2.2, upCost: [50, 80] },
  // 稲妻塔: 跳ねる雷。1 体に当たると近くの敵へ次々に跳ねる。
  // 跳ねる数の決まり: jumps 3 = 計 4 ヒット (最初の敵 + 3 回跳ねる)。4 体は
  //   道の混み合う集団をちょうどカバーする量 (更多でも良いが傷が 0.75 ずつ減るのでこのくらい)。
  // 跳ねる距離の決まり: jumpRange 4.5 = 前の敵から 4.5 以内の最も近い敵へ。敵同士の
  //   間隔 (速さ 2.1〜2.6 × 出現間隔 0.4〜0.85 秒) よりやや広めなので集団で跳ねる。
  // 硬い敵 (hard: ゴーレム) に強い: 傷 ×HARD_BONUS。跳ねるごとに傷は ×0.75 減衰。
  4: { name: '稲妻塔', cost: 95, range: 8.5, rate: 1.15, dmg: 9, jumps: 3, jumpRange: 4.5, upCost: [75, 120] },
};

// 段ごとの育ち (回 13): 範囲・強さ・撃つ速さ (rate は短いほど速い)。level-1 を index にする。
//   2 段: 範囲 ×1.15・傷 ×1.6・間隔 ×0.85 / 3 段: 範囲 ×1.3・傷 ×2.4・間隔 ×0.72
//   霜つ切塔は slowTime も延びる (2.2 → 2.6 → 3.0 秒)。稲妻の jumpRange もやや延びる。
//   段 1 の数値は従来どおりなので点検の数字 (お金・倒した数) は再現する。
const LEVEL_MULT = {
  range: [1, 1.15, 1.3],
  dmg:   [1, 1.6, 2.4],
  rate:  [1, 0.85, 0.72],
};
function towerStats(t) {
  const d = TOWER_DEFS[t.type];
  const l = Math.max(0, Math.min(2, t.level - 1));
  const s = {
    range: d.range * LEVEL_MULT.range[l],
    rate: d.rate * LEVEL_MULT.rate[l],
    dmg: d.dmg * LEVEL_MULT.dmg[l],
    groundOnly: d.groundOnly,
  };
  if (d.splash) s.splash = d.splash * (1 + 0.12 * l);   // 爆ぜも少し広がる
  if (d.slowTime) s.slowTime = d.slowTime + 0.4 * l;    // 霜は長く足が止まる
  if (d.jumps) s.jumps = d.jumps;                       // 跳ねる数は変えない (決まりの集団カバー)
  if (d.jumpRange) s.jumpRange = d.jumpRange * (1 + 0.15 * l);
  return s;
}
const SLOW_FACTOR = 0.55; // 遅くなった敵の速さ (半分の速さが目安)
const HARD_BONUS = 2.5;   // 稲妻の傷が硬い敵 (hard) に掛ける倍率 (ゴーレムの重装甲を導く雷)
const towers = []; // { slot, type, level, group, head, cooldown, spin, ringSpin, bobMesh, bobY, recoil, flag, ... }

// 塔の光 (筒の口・水晶・環の留め金): 輝度 ~1.34 → しきい値 0.88 を超えてはっきり光る
const glowMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 2.0 });
const ceramicMat = new THREE.MeshStandardMaterial({ color: 0xe8b7a6, roughness: 0.55 }); // 桃色の明るい変奏 (壺)
const frostMat = new THREE.MeshStandardMaterial({ color: 0xbcd2ee, roughness: 0.25, metalness: 0.1, emissive: 0x9fc0e8, emissiveIntensity: 0.8 }); // 青の明るい変奏
const magnetMat = new THREE.MeshStandardMaterial({ color: C_DARK_BLUE, roughness: 0.5, metalness: 0.45 });
// 塔の部品素材 (vertex colors・回 19 の作り込み): 石・木・brass を 1 mesh に合成して draw call を抑える。
//   島の素材: 石 (C_STONE) / 木 (C_WOOD) / brass (C.brass・暗い変奏 C_DARK_BRASS) /
//   水晶 (glowMat・frostMat) / 帆布 (canvasMat の旗)。色は 5 色と明るさ変奏のみ (ART)。
const towerOrganicMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.05 });
const towerBrassMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.72 });
const canvasMat = new THREE.MeshStandardMaterial({ color: 0xf3d9c6, roughness: 0.9, side: THREE.DoubleSide }); // 帆布 (桃の明るい変奏)

// 塔の部品合成の道具 (回 19 の作り込み): 部品に色を付けて 1 mesh に合成する (draw call 抑え)。
function towerPart(list, geo, color, x = 0, y = 0, z = 0) {
  geo.translate(x, y, z);
  list.push(colored(geo, color));
}
function towerMesh(list, mat) {
  const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(list, false), mat);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}
// 帆布の旗 (ART「旗はいつも少し動いている」— update ループでたなびかせる)。左縁が柱の軸に乗る。
function towerFlag(x, y) {
  const fg = new THREE.PlaneGeometry(0.3, 0.17);
  fg.translate(0.15, 0, 0);
  const f = new THREE.Mesh(fg, canvasMat);
  f.position.set(x, y, 0);
  return f;
}

function makeTower(type) {
  const g = new THREE.Group();
  const t = { group: g, head: null, spin: null, ringSpin: null, bobMesh: null, bobY: 0, recoil: 0 };
  if (type === 1) {
    // 火媒塔: 石の三脚 + 木の台面 + brass の回転頭 (撃つ時筒が反る・回 19)
    const org = [], bru = [];
    towerPart(org, new THREE.CylinderGeometry(0.9, 1.0, 0.16, 9), C_STONE, 0, 0.08, 0); // 石の台
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const leg = new THREE.CylinderGeometry(0.08, 0.12, 0.9, 5);
      leg.rotateZ(0.32); leg.rotateY(-a); // 外へ開く (上が柱に寄る)
      leg.translate(Math.cos(a) * 0.4, 0.52, Math.sin(a) * 0.4);
      org.push(colored(leg, C_STONE));
    }
    towerPart(org, new THREE.CylinderGeometry(0.6, 0.66, 0.1, 8), C_WOOD, 0, 1.0, 0); // 木の台面
    towerPart(bru, new THREE.CylinderGeometry(0.3, 0.42, 0.45, 6), C.brass, 0, 1.27, 0); // brass の軸
    const collar = new THREE.TorusGeometry(0.36, 0.045, 5, 12); collar.rotateX(Math.PI / 2);
    towerPart(bru, collar, C.brass, 0, 1.46, 0); // 首の環
    towerPart(bru, new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5), C.brass, 0.5, 1.5, 0); // 旗柱
    g.add(towerMesh(org, towerOrganicMatV), towerMesh(bru, towerBrassMatV));
    const flag = towerFlag(0.5, 1.88);
    g.add(flag);
    t.flag = flag;
    const head = new THREE.Group();
    head.position.y = 1.55;
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.42, 0.62), darkBrassMat);
    body.castShadow = true;
    head.add(body);
    // 筒 2 本 + 筒の環 (1 mesh に合成 — 撃つ時に後ろへ滑る)
    const bl = [];
    for (const s of [1, -1]) {
      const b = new THREE.CylinderGeometry(0.07, 0.09, 0.8, 6);
      b.rotateX(Math.PI / 2);
      b.translate(s * 0.16, 0.05, 0.42);
      bl.push(colored(b, C.brass));
    }
    const bRing = new THREE.TorusGeometry(0.28, 0.035, 5, 12);
    bRing.translate(0, 0.05, 0.28);
    bl.push(colored(bRing, C_DARK_BRASS));
    const barrels = towerMesh(bl, towerBrassMatV);
    head.add(barrels);
    // 口の光 2 つ (1 mesh に合成 — 筒と一緒に反る)
    const tl = [];
    for (const s of [1, -1]) {
      const tip = new THREE.SphereGeometry(0.07, 6, 5);
      tip.translate(s * 0.16, 0.05, 0.84);
      tl.push(tip);
    }
    const tips = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(tl, false), glowMat);
    head.add(tips);
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), glowMat);
    crystal.position.y = 0.36;
    head.add(crystal);
    g.add(head);
    t.head = head;
    t.recoilMeshes = [barrels, tips];
  } else if (type === 2) {
    // 花火塔: 石の鼓 + 木の枠 + 陶の壺投射器 (撃つ時腕が蹴り上がる・回 19)
    const org = [], bru = [];
    towerPart(org, new THREE.CylinderGeometry(0.72, 0.88, 0.62, 9), C_STONE, 0, 0.31, 0); // 石の鼓
    towerPart(org, new THREE.BoxGeometry(0.1, 1.0, 0.1), C_WOOD, -0.55, 1.05, 0); // 枠の柱 2
    towerPart(org, new THREE.BoxGeometry(0.1, 1.0, 0.1), C_WOOD, 0.55, 1.05, 0);
    towerPart(org, new THREE.BoxGeometry(1.3, 0.09, 0.12), C_WOOD, 0, 1.52, 0); // 渡り木
    const band = new THREE.TorusGeometry(0.74, 0.06, 6, 18); band.rotateX(Math.PI / 2);
    towerPart(bru, band, C.brass, 0, 0.62, 0); // 鼓の帯
    towerPart(bru, new THREE.BoxGeometry(0.14, 0.06, 0.14), C.brass, -0.55, 1.58, 0); // 柱の笠 2
    towerPart(bru, new THREE.BoxGeometry(0.14, 0.06, 0.14), C.brass, 0.55, 1.58, 0);
    towerPart(bru, new THREE.CylinderGeometry(0.025, 0.025, 0.55, 5), C.brass, -0.55, 1.86, 0); // 旗柱 (左の柱の上)
    g.add(towerMesh(org, towerOrganicMatV), towerMesh(bru, towerBrassMatV));
    const flag = towerFlag(-0.55, 2.02);
    g.add(flag);
    t.flag = flag;
    // 帯の小さな光 (塔の光: 遠くから塔だと分かる。稲妻塔の留め金と同じ做法)
    const stud = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), glowMat);
    stud.position.set(0, 0.62, 0.74);
    g.add(stud);
    const head = new THREE.Group();
    head.position.y = 0.95;
    const mount = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.2, 6), darkBrassMat); // 回す土台
    mount.position.y = 0.08;
    mount.castShadow = true;
    head.add(mount);
    // 投射腕 (撃つ時蹴り上がる): 腕 + 受け + 壺 + 口
    const arm = new THREE.Group();
    arm.position.y = 0.05;
    const armBaseX = -0.55;
    arm.rotation.x = armBaseX;
    const al = [];
    const shaft = new THREE.BoxGeometry(0.1, 0.1, 0.62); shaft.translate(0, 0, 0.28);
    al.push(colored(shaft, C_WOOD));
    const cradle = new THREE.BoxGeometry(0.3, 0.06, 0.2); cradle.translate(0, 0.0, 0.45);
    al.push(colored(cradle, C_DARK_BRASS));
    arm.add(towerMesh(al, towerOrganicMatV));
    const pot = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), ceramicMat);
    pot.scale.set(1, 1.2, 1);
    pot.position.set(0, 0.1, 0.45);
    pot.castShadow = true;
    arm.add(pot);
    const mouth = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.22, 8), darkBrassMat);
    mouth.position.set(0, 0.42, 0.45);
    mouth.rotation.x = -0.3;
    arm.add(mouth);
    head.add(arm);
    g.add(head);
    t.head = head;
    t.armGroup = arm;
    t.armBaseX = armBaseX;
  } else if (type === 3) {
    // 霜つ切塔: 石の輪台 + brass の三脚 + 浮く霜の水晶 + 狙いの羽根 (最も近い敵へ回る・回 19)
    const org = [], bru = [];
    const ringBase = new THREE.TorusGeometry(0.6, 0.15, 6, 14); ringBase.rotateX(Math.PI / 2);
    towerPart(org, ringBase, C_STONE, 0, 0.12, 0); // 石の輪台
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = new THREE.CylinderGeometry(0.05, 0.07, 1.15, 5);
      leg.rotateZ(0.3); leg.rotateY(-a);
      leg.translate(Math.cos(a) * 0.42, 0.6, Math.sin(a) * 0.42);
      bru.push(colored(leg, C_DARK_BRASS));
    }
    towerPart(bru, new THREE.SphereGeometry(0.22, 8, 6), C.brass, 0, 1.12, 0); // hub
    towerPart(bru, new THREE.BoxGeometry(0.5, 0.05, 0.05), C.brass, 0.3, 1.12, 0); // 旗柱の支え腕
    towerPart(bru, new THREE.CylinderGeometry(0.025, 0.025, 0.85, 5), C.brass, 0.55, 1.55, 0); // 旗柱
    g.add(towerMesh(org, towerOrganicMatV), towerMesh(bru, towerBrassMatV));
    const flag = towerFlag(0.55, 1.86);
    g.add(flag);
    t.flag = flag;
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.42, 0), frostMat);
    crystal.position.y = 1.62;
    crystal.castShadow = true;
    g.add(crystal);
    t.spin = crystal;
    t.bobMesh = crystal;
    t.bobY = 1.62;
    // 狙いの羽根: brass の輪 + 前の刃と後ろの刃 (範囲内の最も近い敵へ yaw が回る)
    const vl = [];
    const vr = new THREE.TorusGeometry(0.4, 0.03, 5, 14); vr.rotateX(Math.PI / 2);
    vl.push(colored(vr, C.brass));
    const fb = new THREE.BoxGeometry(0.05, 0.2, 0.3); fb.translate(0, 0.06, 0.42);
    vl.push(colored(fb, C.brass));
    const tb = new THREE.BoxGeometry(0.05, 0.12, 0.18); tb.translate(0, 0.02, -0.4);
    vl.push(colored(tb, C_DARK_BRASS));
    const vane = towerMesh(vl, towerBrassMatV);
    vane.position.y = 1.22;
    g.add(vane);
    t.aimMesh = vane;
  } else if (type === 4) {
    // 稲妻塔: 石の段台 + 木の支え + 磁石の柱 + 浮く brass の環 (狙いへ傾く・回 19)
    const org = [], bru = [];
    towerPart(org, new THREE.CylinderGeometry(0.78, 0.92, 0.2, 8), C_STONE, 0, 0.1, 0); // 段台 2 段
    towerPart(org, new THREE.CylinderGeometry(0.58, 0.7, 0.18, 8), C_STONE, 0, 0.28, 0);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.4;
      const brace = new THREE.BoxGeometry(0.08, 0.7, 0.08);
      brace.rotateZ(0.4); brace.rotateY(-a);
      brace.translate(Math.cos(a) * 0.42, 0.62, Math.sin(a) * 0.42);
      org.push(colored(brace, C_WOOD));
    }
    towerPart(bru, new THREE.CylinderGeometry(0.34, 0.56, 1.5, 6), C_DARK_BLUE, 0, 0.75, 0); // 磁石の柱
    towerPart(bru, new THREE.BoxGeometry(0.5, 0.16, 0.5), C.brass, 0, 1.56, 0); // 笠
    const collar = new THREE.TorusGeometry(0.4, 0.045, 5, 12); collar.rotateX(Math.PI / 2);
    towerPart(bru, collar, C.brass, 0, 1.18, 0); // 首の環
    towerPart(bru, new THREE.BoxGeometry(0.34, 0.05, 0.05), C.brass, 0.5, 1.2, 0); // 旗柱の支え腕
    towerPart(bru, new THREE.CylinderGeometry(0.025, 0.025, 1.0, 5), C.brass, 0.66, 1.7, 0); // 旗柱
    g.add(towerMesh(org, towerOrganicMatV), towerMesh(bru, towerBrassMatV));
    const flag = towerFlag(0.66, 2.08);
    g.add(flag);
    t.flag = flag;
    // 浮く brass の環: yaw (狙いへ回る) → tilt (狙いへ傾く) → spin (留め金が回る)
    const ringYaw = new THREE.Group();
    ringYaw.position.y = 1.95;
    const tilt = new THREE.Group();
    tilt.rotation.x = 0.3;
    const ring = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 22), brassMat);
    torus.rotation.x = Math.PI / 2;
    torus.castShadow = true;
    ring.add(torus);
    const sl = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const stud = new THREE.SphereGeometry(0.09, 6, 5);
      stud.translate(Math.cos(a) * 0.55, 0, Math.sin(a) * 0.55);
      sl.push(stud);
    }
    const studs = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(sl, false), glowMat);
    ring.add(studs);
    tilt.add(ring);
    ringYaw.add(tilt);
    g.add(ringYaw);
    t.head = ringYaw;  // 狙いへ yaw が回る (既存の狙いコードが回す)
    t.ringSpin = ring; // 留め金が回る (既存)
  }
  return t;
}

// 段ごとの育つ見た目 (回 13・回 19 で作り込み): 部品が増える・光る輪が育つ。
//   2 段: 胴に brass の輪 + 光る留め金 3 つ (1 mesh に合成) + 型の育ち。
//   3 段: もう一段の輪 + 頭上に浮く光の輪 (光は脈動) + 型の育ち。
//   型の育ち (回 19): 火媒は筒の環と水晶の口が増える / 花火は口の襟と壺の肋 /
//     霜は回る破片と傾く環 / 稲妻は第二・第三の環と笠の角。
//   部品は塔の group (または head/arm) に足すので restart で塔ごと消える (片付け不要)。
function applyTowerLevel(t) {
  const g = t.group;
  const rr = (t.type === 3 || t.type === 4) ? 0.6 : 0.82; // 細い塔 (霜・稲妻) は輪を小さく
  // 留め金 3 つを 1 mesh に合成 (draw call 抑え・回 19)
  const studRing = (radius, y, mat, phase = 0.5) => {
    const sl = [];
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + phase;
      const stud = new THREE.SphereGeometry(0.07, 6, 5);
      stud.translate(Math.cos(a) * radius, y, Math.sin(a) * radius);
      sl.push(stud);
    }
    return new THREE.Mesh(BufferGeometryUtils.mergeGeometries(sl, false), mat || glowMat);
  };
  // 霜の破片 (水晶のまわりを回す — update ループで t.shards を回す・回 19)
  const addShards = (n, radius, size, yAmp) => {
    const shl = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const s = new THREE.OctahedronGeometry(size, 0);
      s.translate(Math.cos(a) * radius, yAmp * Math.sin(a * 2 + 1), Math.sin(a) * radius);
      shl.push(s);
    }
    if (!t.shards) {
      t.shards = new THREE.Group();
      t.shards.position.y = 1.62;
      g.add(t.shards);
    }
    t.shards.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(shl, false), frostMat));
  };
  if (t.level === 2) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.055, 6, 22), brassMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.72;
    ring.castShadow = true;
    g.add(ring);
    g.add(studRing(rr, 0.72));
    if (t.type === 1 && t.head) {
      // 筒の環 + 水晶の口 (NOTES:「段ごとに筒の環と水晶の口が増える」)
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 5, 12), brassMat);
      r2.position.set(0, 0.05, 0.62);
      t.head.add(r2);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.09, 0), glowMat);
      c.position.set(0, 0.26, 0.28);
      t.head.add(c);
    } else if (t.type === 2 && t.armGroup) {
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 12), brassMat);
      collar.position.set(0, 0.42, 0.45);
      collar.rotation.x = 0.3;
      t.armGroup.add(collar);
    } else if (t.type === 3) {
      addShards(2, 0.58, 0.1, 0.05);
    } else if (t.type === 4) {
      const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.045, 5, 16), brassMat);
      r2.rotation.x = Math.PI / 2;
      r2.position.y = 1.62;
      r2.castShadow = true;
      g.add(r2);
      g.add(studRing(0.4, 1.62));
    }
  } else if (t.level === 3) {
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(rr * 0.8, 0.05, 6, 20), brassMat);
    ring2.rotation.x = Math.PI / 2;
    ring2.position.y = 1.25;
    g.add(ring2);
    // 頭上の光の輪 (additive・留め金は塔の光 glowMat の明るい複製 → しきい値 0.88 を超えて光る)
    const halo = new THREE.Group();
    halo.position.y = 2.35;
    const hr = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 20),
      new THREE.MeshBasicMaterial({
        // HDR (×1.4): 輝度 ~1.16 → しきい値 0.88 を超えてブルームがかかる
        color: new THREE.Color(0xffe9c4).multiplyScalar(1.4),
        transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false,
      }));
    hr.rotation.x = Math.PI / 2;
    halo.add(hr);
    const gm = glowMat.clone();
    gm.emissiveIntensity = 2.6; // 3 段の塔の光はより明るい (脈動は updateGame で)
    halo.add(studRing(0.42, 0, gm, 0));
    g.add(halo);
    t.halo = halo;
    t.levelMat = gm;
    if (t.type === 1 && t.head) {
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 5, 12), brassMat);
      r3.position.set(0, 0.05, 0.75);
      t.head.add(r3);
      const cl = [];
      for (const s of [1, -1]) {
        const c = new THREE.OctahedronGeometry(0.08, 0);
        c.translate(s * 0.2, 0.26, 0.24);
        cl.push(c);
      }
      t.head.add(new THREE.Mesh(BufferGeometryUtils.mergeGeometries(cl, false), glowMat));
    } else if (t.type === 2 && t.armGroup) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 5, 14), brassMat);
      rib.rotation.x = Math.PI / 2;
      rib.position.set(0, 0.1, 0.45);
      t.armGroup.add(rib);
    } else if (t.type === 3) {
      addShards(3, 0.76, 0.09, 0.12);
      const tr = new THREE.Mesh(new THREE.TorusGeometry(0.56, 0.04, 5, 18), brassMat);
      tr.rotation.x = 0.6;
      tr.position.y = 1.62;
      tr.castShadow = true;
      g.add(tr);
    } else if (t.type === 4) {
      const r3 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 5, 14), brassMat);
      r3.rotation.x = Math.PI / 2;
      r3.position.y = 1.42;
      g.add(r3);
      // 笠の角 2 つ (1 mesh に合成)
      const hl = [];
      for (const s of [1, -1]) {
        const h = new THREE.ConeGeometry(0.07, 0.24, 5);
        h.rotateZ(s * -0.5);
        h.translate(s * 0.2, 1.68, 0);
        hl.push(colored(h, C.brass));
      }
      g.add(towerMesh(hl, towerBrassMatV));
    }
  }
}

// 撃つ時の反り (回 19・ART「撃つ時に少し反る」):
//   火媒: 筒が後ろへ滑る + 上が持ち上がる / 花火: 腕が蹴り上がる / 霜: 水晶が膨らむ / 稲妻: 環が締まる
function applyTowerRecoil(t) {
  const r = t.recoil;
  if (t.type === 1) {
    if (t.recoilMeshes) for (const m of t.recoilMeshes) m.position.z = -r * 0.16;
    if (t.head) t.head.rotation.x = -r * 0.08;
  } else if (t.type === 2) {
    if (t.armGroup) t.armGroup.rotation.x = t.armBaseX + r * 0.35;
  } else if (t.type === 3) {
    if (t.spin) t.spin.scale.setScalar(1 + r * 0.2);
  } else if (t.type === 4) {
    if (t.ringSpin) t.ringSpin.scale.setScalar(1 - r * 0.12);
  }
}

// 強くする (U・回 13): 選んだ置き場の塔を 2 段・3 段へ。値段は段ごとに上がる。
function upgradeTower(slot) {
  const t = slot.tower;
  if (!t) { showMsg('この置き場には塔がない'); return; }
  const def = TOWER_DEFS[t.type];
  if (t.level >= 3) { showMsg(`${def.name} は 3 段まで — これ以上強くできない`); return; }
  const cost = def.upCost[t.level - 1];
  if (G.money < cost) {
    showMsg(`お金が足りない — 強くするには ${cost} 金 (手持ち ${G.money} 金)`);
    return;
  }
  G.money -= cost;
  t.level++;
  t.invested += cost; // 売るときの戻りの計算用 (回 14)
  applyTowerLevel(t);
  _v1.copy(slot.pos); _v1.y += 0.2;
  addUpgradeFx(_v1);
  showMsg(`${def.name} を ${t.level} 段にした (−${cost} 金)`);
  sfx('upgrade'); // 回 30: 強くする音
}

// 売る (X・回 14): 選んだ置き場の塔を消してお金を半分ほど戻す。
// 戻りは「それまでにかけた金 (塔の値段 + アップグレード代) の半分」= 端数は切り上げ。
function sellValue(t) { return Math.ceil(t.invested * 0.5); }
function sellTower(slot) {
  const t = slot.tower;
  if (!t) { showMsg('この置き場には塔がない'); return; }
  const def = TOWER_DEFS[t.type];
  const refund = sellValue(t);
  G.money += refund;
  scene.remove(t.group);
  slot.tower = null;
  const i = towers.indexOf(t);
  if (i >= 0) towers.splice(i, 1);
  _v1.copy(slot.pos); _v1.y += 0.2;
  addFrostRing(_v1, 2.2, C.gold, 0.6, 0.5); // 売る光の輪 (gold・光らない強さ)
  addMoneyGlint(_v1); // お金が増える → 小さな光の印 (回 26)
  showMsg(`${def.name} を売った (+${refund} 金)`);
  sfx('sell'); // 回 30: 売る音
}

function placeTower(slot, type) {
  const def = TOWER_DEFS[type];
  if (!def) return false;
  if (slot.tower) { showMsg('この置き場には塔がある'); return false; }
  if (G.money < def.cost) {
    showMsg(`お金が足りない — ${def.name} は ${def.cost} 金 (手持ち ${G.money} 金)`);
    return false;
  }
  G.money -= def.cost;
  const t = makeTower(type);
  t.slot = slot; t.type = type; t.level = 1; t.cooldown = 0;
  t.invested = def.cost; // 売るときの戻りの計算用 (回 14)
  t.group.position.copy(slot.pos).add(new THREE.Vector3(0, 0.14, 0));
  scene.add(t.group);
  slot.tower = t;
  towers.push(t);
  showMsg(def.name + ' を置いた');
  sfx('place'); // 回 30: 置く音
  return true;
}

// ---------- 敵 (ゼンマイの歩き手・InstancedMesh) ----------
const ENEMY_CAP = 220;
let walkerBody, walkerKey;
// vertex colors (部品を色分けして 1 mesh に合成する。歩き手と鳥で使い回す)
function colored(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}
// 歯車 (円盤 + 歯)。軸は Z (円盤は XY 面)。付ける時に回して動かす (回 18)。
// 遠くから「歯車の付いた機械」だと分かる影の部品。三角形 ~104/個。
function gearGeo(r, teeth, thick, color) {
  const gp = [];
  const disc = new THREE.CylinderGeometry(r, r, thick, 8);
  disc.rotateX(Math.PI / 2); // 軸を Z に
  gp.push(colored(disc, color));
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(r * 0.36, r * 0.36, thick);
    tooth.rotateZ(a);
    tooth.translate(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 0);
    gp.push(colored(tooth, color));
  }
  return BufferGeometryUtils.mergeGeometries(gp);
}
{
  // 身体 (vertex colors で部品を色分けして合成)
  const parts = [];
  const add = (geo, x, y, z, color) => { geo.translate(x, y, z); parts.push(colored(geo, color)); };
  add(new THREE.BoxGeometry(0.62, 0.46, 0.8), 0, 0.62, 0, C.brass);          // 胴
  add(new THREE.BoxGeometry(0.68, 0.12, 0.55), 0, 0.36, 0, C_DARK_BRASS);   // 底板
  add(new THREE.BoxGeometry(0.3, 0.24, 0.34), 0, 0.98, 0.18, C.brass);      // 頭
  add(new THREE.BoxGeometry(0.12, 0.1, 0.16), 0, 0.95, 0.42, C_DARK_BRASS);// 口金
  add(new THREE.BoxGeometry(0.14, 0.42, 0.14), 0.2, 0.21, 0, C_DARK_BRASS);// 脚 R
  add(new THREE.BoxGeometry(0.14, 0.42, 0.14), -0.2, 0.21, 0, C_DARK_BRASS); // 脚 L
  add(new THREE.BoxGeometry(0.2, 0.08, 0.26), 0.2, 0.04, 0.03, C.brass);   // 足 R
  add(new THREE.BoxGeometry(0.2, 0.08, 0.26), -0.2, 0.04, 0.03, C.brass);  // 足 L
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), 0.34, 0.72, 0.2, C_DARK_BLUE); // rivet
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), -0.34, 0.72, 0.2, C_DARK_BLUE);// rivet
  // 回 18: 板金 (胴の側面と前面に重ねる) + 板金のリベット
  add(new THREE.BoxGeometry(0.06, 0.36, 0.58), 0.33, 0.62, 0, C_DARK_BRASS);
  add(new THREE.BoxGeometry(0.06, 0.36, 0.58), -0.33, 0.62, 0, C_DARK_BRASS);
  add(new THREE.BoxGeometry(0.46, 0.32, 0.06), 0, 0.62, 0.42, C_DARK_BRASS);
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), 0.36, 0.76, 0.22, C_DARK_BLUE); // rivet
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), -0.36, 0.76, 0.22, C_DARK_BLUE);
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), 0.36, 0.48, -0.22, C_DARK_BLUE);
  add(new THREE.BoxGeometry(0.1, 0.1, 0.1), -0.36, 0.48, -0.22, C_DARK_BLUE);
  // 回 18: 側面の歯車 (軸 X。横と上から見えるとがった円盤の影)
  const gearR = gearGeo(0.15, 6, 0.06, C.brass);
  gearR.rotateY(Math.PI / 2); gearR.translate(0.37, 0.62, -0.06);
  parts.push(gearR);
  const gearL = gearGeo(0.15, 6, 0.06, C.brass);
  gearL.rotateY(Math.PI / 2); gearL.translate(-0.37, 0.62, -0.06);
  parts.push(gearL);
  // 回 18: 脚のばねコイル (脚ごとに輪 2。開いた円柱 = 薄い)
  for (const sx of [0.2, -0.2]) for (const sy of [0.14, 0.30]) {
    const ring = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 8, 1, true);
    ring.translate(sx, sy, 0);
    parts.push(colored(ring, C_DARK_BRASS));
  }
  const bodyGeo = BufferGeometryUtils.mergeGeometries(parts);
  const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 });
  walkerBody = new THREE.InstancedMesh(bodyGeo, bodyMat, ENEMY_CAP);
  walkerBody.count = 0;
  walkerBody.castShadow = true;
  walkerBody.frustumCulled = false;
  scene.add(walkerBody);

  // ゼンマイの鍵 (軸 + 十字の腕)。軸は -Z (背中に突き出す向き)。
  // 回 18 の直し: 以前は +Z 向きで、原点が身体の後ろ (-0.42) にあるため
  // 十字の腕が身体の箱の中に埋まって見えていなかった。背中に外して見える。
  const kparts = [];
  const shaft = new THREE.CylinderGeometry(0.045, 0.045, 0.34, 6);
  shaft.rotateX(Math.PI / 2); shaft.translate(0, 0, -0.17);
  kparts.push(colored(shaft, C_DARK_BRASS));
  const arm1 = new THREE.BoxGeometry(0.5, 0.09, 0.09); arm1.translate(0, 0, -0.38);
  const arm2 = new THREE.BoxGeometry(0.09, 0.5, 0.09); arm2.translate(0, 0, -0.38);
  kparts.push(colored(arm1, C.gold), colored(arm2, C.gold));
  const keyGeo = BufferGeometryUtils.mergeGeometries(kparts);
  const keyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, metalness: 0.7 });
  walkerKey = new THREE.InstancedMesh(keyGeo, keyMat, ENEMY_CAP);
  walkerKey.count = 0;
  walkerKey.frustumCulled = false;
  scene.add(walkerKey);
}

// ---------- ゼンマイの鳥 (回 15: 空の道を飛ぶ・InstancedMesh) ----------
// 身体 (胴・腹板・頭・くちばし・尾びれ・rivet を合成) + 鋏のような平板の羽 2 枚
// (肩のまわりに小さな角度の薄い板 2 枚・肩の軸で羽ばたく) + 背の小さなゼンマイの鍵。
// 鍵は歩き手の鍵の部品 (walkerKey) を使い回す (小さくして描く・draw call +0)。
// 羽は左右で別の InstancedMesh (geometry 内の部品は独立に動かせないので分ける)。
let birdBody, birdWingL, birdWingR;
{
  const birdMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.6 });
  // 身体 (+Z を進む向きに・鳥の位置は胴の中心)
  const parts = [];
  const add = (geo, x, y, z, color) => { geo.translate(x, y, z); parts.push(colored(geo, color)); };
  add(new THREE.BoxGeometry(0.44, 0.38, 0.72), 0, 0, 0, C.brass);             // 胴
  add(new THREE.BoxGeometry(0.36, 0.10, 0.50), 0, -0.22, 0.04, C_DARK_BRASS); // 腹の板
  add(new THREE.BoxGeometry(0.26, 0.24, 0.30), 0, 0.24, 0.28, C.brass);       // 頭
  add(new THREE.BoxGeometry(0.08, 0.08, 0.28), 0, 0.20, 0.52, C_DARK_BRASS);  // くちばし
  add(new THREE.BoxGeometry(0.06, 0.34, 0.46), 0, 0.12, -0.50, C_DARK_BRASS); // 尾びれ (縦)
  add(new THREE.BoxGeometry(0.50, 0.05, 0.30), 0, -0.02, -0.42, C.brass);     // 尾の横びれ
  add(new THREE.BoxGeometry(0.10, 0.10, 0.10), 0.24, 0.08, 0.10, C_DARK_BLUE);// rivet
  add(new THREE.BoxGeometry(0.10, 0.10, 0.10), -0.24, 0.08, 0.10, C_DARK_BLUE);// rivet
  // 回 18: 背の歯車 (軸 Y。上から見えるとがった円盤) + 腹の板金のリベット
  const bGear = gearGeo(0.13, 6, 0.05, C.brass);
  bGear.rotateX(Math.PI / 2); bGear.translate(0, 0.22, -0.16);
  parts.push(bGear);
  add(new THREE.BoxGeometry(0.10, 0.10, 0.10), 0.24, -0.06, -0.16, C_DARK_BLUE);
  add(new THREE.BoxGeometry(0.10, 0.10, 0.10), -0.24, -0.06, -0.16, C_DARK_BLUE);
  const bodyGeo = BufferGeometryUtils.mergeGeometries(parts);
  birdBody = new THREE.InstancedMesh(bodyGeo, birdMat, ENEMY_CAP);
  birdBody.count = 0;
  birdBody.castShadow = true;
  birdBody.frustumCulled = false;
  scene.add(birdBody);
  // 羽 (鋏のように: 肩のまわりに小さな角度の板 2 枚。内側の縁が原点 = 羽ばたきの軸)
  const wingGeo = side => {
    const a = new THREE.BoxGeometry(0.85, 0.045, 0.34);
    a.translate(side * 0.45, 0, 0.02);
    const b = new THREE.BoxGeometry(0.62, 0.04, 0.26);
    b.rotateZ(side * 0.3); // 2 枚目の板を小さな角度で (鋏のように開く)
    b.translate(side * 0.40, 0.02, -0.16);
    // 回 18: 2 枚目の板の後ろふちに歯 3 つ (機械の羽のギザギザした影)
    const wp = [colored(a, C.brass), colored(b, C_DARK_BRASS)];
    for (let i = 0; i < 3; i++) {
      const t = new THREE.BoxGeometry(0.12, 0.04, 0.14);
      t.translate(side * (0.24 + i * 0.22), 0.02, -0.30);
      wp.push(colored(t, C_DARK_BRASS));
    }
    return BufferGeometryUtils.mergeGeometries(wp);
  };
  birdWingR = new THREE.InstancedMesh(wingGeo(1), birdMat, ENEMY_CAP);
  birdWingL = new THREE.InstancedMesh(wingGeo(-1), birdMat, ENEMY_CAP);
  for (const w of [birdWingL, birdWingR]) {
    w.count = 0;
    w.castShadow = true;
    w.frustumCulled = false;
    scene.add(w);
  }
}

// ---------- 雲のスライム (回 16: 跳ねて進む・雲の粒の集まり・InstancedMesh) ----------
// 形: 桃白の雲の粒 (大小の球) の集まり 3〜7 個 + 中の大きな粒の表面に很小的な
// brass の光る pin (ART: 「ごく小さな印だけ」・大きな目の顔は付けない)。
// 粒ごとにインスタンス 1 個 (大きい物 5〜7・小さい物 3) + pin 1 個。
// 色: 雲の海の粒 (f7d3c0) と同じ系統の桃白。光らない (pin だけが光る)。
const SLIMELET = { hp: 10, speedMin: 2.0, speedMax: 2.5, reward: 3 }; // 分裂した小さいスライム (分れない)
const SLIME_HOP_RATE = 7.0; // 跳ねの速さ (rad/秒・1 回 ~0.9 秒)
const SLIME_HOP_H = 0.55;   // 跳ねの高さ (大きい物・小さいのは 0.36)
const SLIME_BLOB_COLORS = [0xf7d3c0, 0xfbe3d4, 0xf2c0b4, 0xfff0e2]; // 桃白の雲の粒 (大小)
let slimeBlob, slimePin;
{
  const slimeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0,
    emissive: 0xf2a7b3, emissiveIntensity: 0.08 }); // 雲と同じやわらかな光 (しきい値 0.88 を超えない)
  slimeBlob = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6), slimeMat, ENEMY_CAP * 7);
  slimeBlob.count = 0;
  slimeBlob.castShadow = true;
  slimeBlob.frustumCulled = false;
  scene.add(slimeBlob);
  // 小さな brass の pin (光る・ごく小さな印)
  const pinMat = new THREE.MeshStandardMaterial({ color: C.brass, emissive: C.gold, emissiveIntensity: 1.5,
    roughness: 0.4, metalness: 0.6 });
  slimePin = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), pinMat, ENEMY_CAP);
  slimePin.count = 0;
  slimePin.frustumCulled = false;
  scene.add(slimePin);
}
// 雲の粒の集まり (大小の球)。spawn ごとに決める (大小・回り方・色のごく小さい差)。
function makeSlimeBlobs(small) {
  const n = small ? 3 : 5 + Math.floor(Math.random() * 3); // 粒 3〜7 個
  // 回 18: 雲らしく — 横幅を広げて低い積雲の形 (中は大きな粒・周りは大小の粒)
  const blobs = [];
  blobs.push({ x: 0, y: small ? 0.20 : 0.30, z: 0, r: small ? 0.22 : 0.36, c: SLIME_BLOB_COLORS[0] }); // 中の大きな粒
  for (let i = 1; i < n; i++) {
    const a = (i / (n - 1)) * Math.PI * 2 + Math.random() * 0.9;
    const rr = (small ? 0.18 : 0.34) * (0.85 + Math.random() * 0.5);
    blobs.push({
      x: Math.cos(a) * rr,
      y: (small ? 0.12 : 0.18) + Math.random() * (small ? 0.12 : 0.16),
      z: Math.sin(a) * rr,
      r: (small ? 0.11 : 0.16) + Math.random() * (small ? 0.07 : 0.10),
      c: SLIME_BLOB_COLORS[1 + Math.floor(Math.random() * (SLIME_BLOB_COLORS.length - 1))],
    });
  }
  return blobs;
}
// 跳ねの進行 (0=地面・1=最高点) と高さ。enemyPosAt と描画の両方を通す。
function slimeAir(e) { return Math.max(0, Math.sin(e.hopPhase)); }
function slimeHopY(e) { return (e.small ? 0.36 : SLIME_HOP_H) * Math.pow(slimeAir(e), 0.85); }

// ---------- 石のゴーレム (回 17: 重く歩く・岩の塊 + brass の修理帯・InstancedMesh) ----------
// ART: 夜明け青の割れ目が入った岩の塊の積み重ね + brass の修理帯。重い足音で歩く。
// 身体 (岩の塊 3・腕 2・割れ目・修理帯 2) を 1 mesh、脚は腰の軸で振る 2 mesh。
// 頭上の体力の帯: gold の詰め物 / 夜明けの青の暗い地 (MeshBasicMaterial・光らない)。
let golemBody, golemLegL, golemLegR, golemBarBg, golemBarFill;
{
  const ni = g => g.index ? g.toNonIndexed() : g; // merge 用に index なしに揃える
  const rockMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.05 });
  const C_CRACK = 0x6e8cc0; // 夜明け青の明るい変奏 (割れ目)
  const C_ROCK2 = 0x46608c; // 岩 (明るい変奏)
  const parts = [];
  const add = (geo, x, y, z, color, sx = 1, sy = 1, sz = 1, rz = 0) => {
    geo = ni(geo);
    geo.scale(sx, sy, sz);
    if (rz) geo.rotateZ(rz);
    geo.translate(x, y, z);
    parts.push(colored(geo, color));
  };
  // 積み重ねた岩の塊 (+Z を進む向きに・脚の腰は y 0.80)
  add(new THREE.DodecahedronGeometry(0.52, 0), 0, 0.95, 0, C_ROCK, 1.15, 0.95, 1.0);   // 腰の塊
  add(new THREE.DodecahedronGeometry(0.42, 0), 0, 1.52, 0, C_ROCK2, 1.05, 0.9, 1.0);  // 胸の塊
  add(new THREE.DodecahedronGeometry(0.30, 0), 0, 2.02, 0, C_ROCK, 1.0, 0.85, 0.95);  // 頭の塊 (顔なし)
  // 腕 (横に垂れた岩の塊)
  add(new THREE.DodecahedronGeometry(0.20, 0), 0.66, 1.35, 0, C_ROCK, 0.9, 1.7, 0.9);
  add(new THREE.DodecahedronGeometry(0.20, 0), -0.66, 1.35, 0, C_ROCK, 0.9, 1.7, 0.9);
  // 夜明け青の割れ目 (表面に埋め込んだ細い線)
  add(new THREE.BoxGeometry(0.05, 0.50, 0.05), 0.20, 1.50, 0.40, C_CRACK, 1, 1, 1, 0.3);
  add(new THREE.BoxGeometry(0.05, 0.42, 0.05), -0.28, 0.98, 0.44, C_CRACK, 1, 1, 1, -0.5);
  add(new THREE.BoxGeometry(0.05, 0.34, 0.05), 0.05, 2.00, 0.28, C_CRACK, 1, 1, 1, 0.8);
  // 回 18: 割れた石の影 — 肩の岩片・背の割れた岩片・頭の破片・割れ目 2 本
  add(new THREE.DodecahedronGeometry(0.17, 0), 0.60, 1.74, 0, C_ROCK2, 1, 1.25, 1);
  add(new THREE.DodecahedronGeometry(0.17, 0), -0.60, 1.74, 0, C_ROCK2, 1, 1.25, 1);
  add(new THREE.DodecahedronGeometry(0.22, 0), 0, 1.30, -0.44, C_ROCK, 1.1, 1.0, 0.8);
  add(new THREE.BoxGeometry(0.05, 0.40, 0.05), 0.02, 1.32, -0.60, C_CRACK, 1, 1, 1, 0.4);
  add(new THREE.DodecahedronGeometry(0.13, 0), 0.10, 2.26, 0.04, C_ROCK2, 1, 1.2, 1);
  add(new THREE.BoxGeometry(0.05, 0.30, 0.05), -0.10, 1.72, -0.38, C_CRACK, 1, 1, 1, -0.7);
  // brass の修理帯 (腰と胸の塊に巻く)
  const band1 = ni(new THREE.TorusGeometry(0.56, 0.05, 6, 14)); band1.rotateX(Math.PI / 2); band1.translate(0, 1.08, 0);
  parts.push(colored(band1, C.brass));
  const band2 = ni(new THREE.TorusGeometry(0.47, 0.045, 6, 14)); band2.rotateX(Math.PI / 2); band2.translate(0, 1.62, 0);
  parts.push(colored(band2, C.brass));
  const bodyGeo = BufferGeometryUtils.mergeGeometries(parts);
  golemBody = new THREE.InstancedMesh(bodyGeo, rockMatV, ENEMY_CAP);
  golemBody.count = 0;
  golemBody.castShadow = true;
  golemBody.frustumCulled = false;
  scene.add(golemBody);
  // 脚 (原点 = 腰の軸・岩の塊 + 足。重くゆっくり振る)
  const legGeo = () => {
    const lp = [];
    const chunk = new THREE.DodecahedronGeometry(0.26, 0);
    chunk.scale(0.75, 1.5, 0.75);
    chunk.translate(0, -0.38, 0);
    lp.push(colored(ni(chunk), C_ROCK));
    const foot = ni(new THREE.BoxGeometry(0.34, 0.14, 0.46));
    foot.translate(0, -0.72, 0.06);
    lp.push(colored(foot, C_DARK_BRASS));
    return BufferGeometryUtils.mergeGeometries(lp);
  };
  const legMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.05 });
  golemLegR = new THREE.InstancedMesh(legGeo(), legMat, ENEMY_CAP);
  golemLegL = new THREE.InstancedMesh(legGeo(), legMat, ENEMY_CAP);
  for (const l of [golemLegL, golemLegR]) {
    l.count = 0;
    l.castShadow = true;
    l.frustumCulled = false;
    scene.add(l);
  }
  // 頭上の体力の帯: 地は中央・詰め物は左端を原点にして右へ減る (カメラの方を向ける)
  golemBarBg = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.55, 0.22),
    new THREE.MeshBasicMaterial({ color: C_DARK_BLUE, transparent: true, opacity: 0.8, depthWrite: false }), ENEMY_CAP);
  const fillGeo = new THREE.PlaneGeometry(1.43, 0.12);
  fillGeo.translate(0.715, 0, 0);
  golemBarFill = new THREE.InstancedMesh(fillGeo,
    new THREE.MeshBasicMaterial({ color: C.gold, depthWrite: false }), ENEMY_CAP);
  for (const b of [golemBarBg, golemBarFill]) {
    b.count = 0;
    b.frustumCulled = false;
    b.renderOrder = 5;
    scene.add(b);
  }
}

const enemies = []; // { kind, dist, hp, maxHp, speed, seed, alive, slow, small?, blobs?, blobCols?, hopPhase? }
const kindsSeen = []; // このゲームで出た敵の種類
function noteKind(kind) { if (!kindsSeen.includes(kind)) kindsSeen.push(kind); }

// 敵の定義 (種類ごとの体力・速さ・倒した時のお金・灯台に着いた時の命の減り)
// reward は敵ごとに違う。leakCost: ふつうの敵 1・大きい敵 3 (RULES)
const ENEMY_DEFS = {
  walker: { name: 'ゼンマイの歩き手', hp: 20, speedMin: 2.1, speedMax: 2.6, reward: 8,  leakCost: 1, big: false },
  // ゼンマイの鳥 (回 15 で実装): 空の道を飛ぶ・速い・体力は少ない。ステージ 1 の
  // 後半の波 (波 5 以降) から出す。花火塔などの地上の塔は撃てない (flying: true)。
  bird:  { name: 'ゼンマイの鳥',   hp: 14, speedMin: 3.0, speedMax: 3.6, reward: 10, leakCost: 1, big: false, flying: true },
  // 雲のスライム (回 16 で実装): 跳ねて進む。倒すと小さなスライム 2 つに分かれる
  // (split: 大きい物だけ。小さいのは SLIMELET を参照)。雲の粒の集まりの形・顔なし。
  slime: { name: '雲のスライム',  hp: 26, speedMin: 1.5, speedMax: 1.9, reward: 6,  leakCost: 1, big: false, split: true },
  // hard: 硬い敵の印。稲妻塔の傷が HARD_BONUS (×2.5) になる (ゴーレム 160 体力に
  // 稲妻 1 撃で 22.5+16.9+12.7+9.4 = 61.5 → 3 撃弱で倒せる。他の塔の約 2.5 倍の効き)
  // fastArmor: 岩の装甲 (回 17)。速く撃つ塔 (火媒) の bolt の傷 ×0.45 —
  //   「硬い (速く撃つ塔の傷を減らす)」の減衰。花火の爆ぜ・霜・稲妻にはかからない。
  golem: { name: '石のゴーレム',  hp: 160, speedMin: 0.9, speedMax: 1.1, reward: 40, leakCost: 3, big: true, hard: true, fastArmor: 0.45 },
  // ボス (回 25: ステージ 3 の 10 波のあと): 岩の塊の大きな塊。brass の輪で縛られている。
  // 体力半分円で輪が開く (型が変わる) と速くなり、小さな者を呼ぶ間隔も縮まる。
  // 灯台に着いたら命は全部 (leakCost 999)。倒すと勝ち。
  boss:  { name: '岩の塊のボス', hp: 1200, speedMin: 0.75, speedMax: 0.85, reward: 200, leakCost: 999, big: true, hard: true },
};

// 空を飛ぶ種類か (花火塔などの groundOnly の塔は撃てない・爆ぜてもかからない)
function isFlying(kind) {
  const d = ENEMY_DEFS[kind];
  return !!(d && d.flying);
}

// 硬い種類か (ゴーレムなど)。稲妻塔の傷が HARD_BONUS 倍になる (「硬い敵に強い」)
function isHard(kind) {
  const d = ENEMY_DEFS[kind];
  return !!(d && d.hard);
}

// ---------- ボス (回 25: ステージ 3・10 波のあと) ----------
// 岩の塊の大きな塊 + brass の輪。型は 2 つ: 締まった輪 (通常) / 開いた輪 (体力半分以下)。
// 光るのは胸の金の核だけ (他は光らない — bloomcheck)。体力の帯は画面上部 (bossBar)。
let bossEnemy = null;
function makeBossGroup() {
  const g = new THREE.Group();
  const rnd = mulberry32(777);
  const ni = geo => geo.index ? geo.toNonIndexed() : geo;
  const rockMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0.05 });
  const brassMatV = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.7 });
  // 岩の塊 (腰・胸・頭・肩 2・背) — 顔なし
  const C_ROCK2 = 0x46608c; // 岩の明るい変奏 (ゴーレムと同じ)
  const parts = [];
  const add = (geo, x, y, z, color, sx = 1, sy = 1, sz = 1) => {
    geo = ni(geo);
    geo.scale(sx, sy, sz);
    xform(geo, x, y, z, rnd() * 6.28, 1, 1, 1, rnd() * 0.4, rnd() * 0.4);
    parts.push(colored(geo, color));
  };
  add(new THREE.DodecahedronGeometry(1.5, 0), 0, 1.35, 0, C_ROCK, 1.15, 0.95, 1.0);
  add(new THREE.DodecahedronGeometry(1.2, 0), 0, 2.65, 0, C_ROCK2, 1.05, 0.9, 1.0);
  add(new THREE.DodecahedronGeometry(0.85, 0), 0, 3.75, 0, C_ROCK, 1.0, 0.85, 0.95);
  add(new THREE.DodecahedronGeometry(0.55, 0), 1.35, 2.25, 0, C_ROCK2, 0.9, 1.25, 0.9);
  add(new THREE.DodecahedronGeometry(0.55, 0), -1.35, 2.25, 0, C_ROCK, 0.9, 1.25, 0.9);
  add(new THREE.DodecahedronGeometry(0.62, 0), 0, 2.05, -1.15, C_ROCK, 1.1, 1.0, 0.8);
  // 夜明け青の割れ目 (表面に埋め込んだ細い線)
  const crack = (x, y, z, rz) => {
    const b = ni(new THREE.BoxGeometry(0.09, 0.85, 0.09));
    b.rotateZ(rz);
    b.translate(x, y, z);
    parts.push(colored(b, 0x6e8cc0));
  };
  crack(0.5, 2.6, 1.0, 0.35);
  crack(-0.6, 1.5, 1.15, -0.5);
  crack(0.15, 3.7, 0.75, 0.8);
  const bodyMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts, false), rockMatV);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  g.add(bodyMesh);
  // 輪 (型 1: 締まった輪 — 横に 3 本)
  const closed = new THREE.Group();
  const cparts = [];
  for (let i = 0; i < 3; i++) {
    const ring = ni(new THREE.TorusGeometry(2.15 - i * 0.18, 0.14, 6, 22));
    ring.rotateX(Math.PI / 2);
    ring.translate(0, 1.5 + i * 1.05, 0);
    cparts.push(colored(ring, i === 1 ? C.brass : C_DARK_BRASS));
  }
  const closedMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(cparts, false), brassMatV);
  closedMesh.castShadow = true;
  closed.add(closedMesh);
  g.add(closed);
  // 輪 (型 2: 開いた輪 — 外に傾いた 4 本・花開くように)
  const open = new THREE.Group();
  const oparts = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const ring = ni(new THREE.TorusGeometry(2.35, 0.13, 6, 22));
    ring.rotateX(Math.PI / 2);
    ring.rotateZ(0.75);
    ring.rotateY(a);
    ring.translate(Math.cos(a) * 0.95, 2.45, Math.sin(a) * 0.95);
    oparts.push(colored(ring, C.brass));
  }
  const openMesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(oparts, false), brassMatV);
  openMesh.castShadow = true;
  open.add(openMesh);
  open.visible = false;
  g.add(open);
  // 金の核 (輪の中心から光る — ボスで唯一の光る面)
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.55, 1),
    new THREE.MeshStandardMaterial({ color: 0xffe9c4, emissive: C.gold, emissiveIntensity: 1.8, roughness: 0.2 })
  );
  core.position.y = 2.55;
  g.add(core);
  return { group: g, closed, open, core };
}
// ボスの波の始まり (ステージ 3 の 10 波終えから — endWave が呼ぶ)
function startBossWave() {
  G.phase = 'boss';
  clearTransient();
  const e = spawnEnemy(0, 'boss');
  bossEnemy = e;
  if (e) {
    const b = makeBossGroup();
    e.group = b.group; e.ringsClosed = b.closed; e.ringsOpen = b.open; e.core = b.core;
    scene.add(b.group);
    e.swapped = false;
  }
  G.bossSummonT = 6;
  showMsg('ボ스가 来た — 岩の塊の大きな塊', 3.5);
  sfx('boss'); // 回 30: ボスが来た音
  cam.dist = Math.min(cam.dist, 40); // ボスが出たら少し寄る (ART)
}
// ボスの動き (updateGame から毎フレーム): 型の変身と小さな者の召喚
function updateBoss(dt) {
  const e = bossEnemy;
  if (!e || !e.alive) return;
  // 体力半分以下で型が変わる: 輪が開き・速くなり・召喚が縮まる (ART: 型が 2 つ)
  if (!e.swapped && e.hp <= e.maxHp * 0.5) {
    e.swapped = true;
    e.ringsClosed.visible = false;
    e.ringsOpen.visible = true;
    e.speed *= 1.25;
    showMsg('ボ스의 輪が開いた — 小さな者を呼び始めた');
  }
  // 小さな者 (歩き手) を呼ぶ: ボスの後ろから現れる
  G.bossSummonT -= dt;
  if (G.bossSummonT <= 0) {
    G.bossSummonT = e.swapped ? 4.5 : 6.5;
    const n = e.swapped ? 3 : 2;
    enemyPosAt(e, _v1);
    for (let i = 0; i < n; i++) spawnEnemy(Math.max(0, e.dist - 1.5 - i * 0.9), 'walker');
    spawnSparks(_v1, 8, { color: 0x6e8cc0, speed: 2.2, life: 0.5, grav: 6, up: 1.2, raw: true });
  }
}

// 敵のいる位置 (歩き手: 道上 / 鳥: 空の道上 + かすかな上下のゆらぎ)。
// ゆらぎは dist と seed から決定的 → bolt のホーミングと当たり判定が一致する。
function enemyPosAt(e, out) {
  if (isFlying(e.kind)) {
    aerialPosAt(e.dist, out, e.route); // 鳥は選んだ空の道 (ステージ 3 は 2 本)
    out.y += Math.sin(e.dist * 0.9 + e.seed) * 0.28; // 飛んでいるゆらぎ
  } else {
    pathPosAt(e.dist, out);
    if (e.kind === 'slime') out.y += slimeHopY(e); // 跳ねている高さ (塔の狙いと弾の当たりもここを通す)
  }
  return out;
}
// 敵の狙い点 (歩き手: 道の上 / 鳥: 胴の中心 / スライム: 粒の集まりの中心 / ゴーレム: 岩の胸 / ボス: 岩の中心)
function enemyAim(e, out) {
  enemyPosAt(e, out);
  out.y += isFlying(e.kind) ? 0.1 : (e.kind === 'slime' ? 0.35 : (e.kind === 'golem' ? 1.1 : (e.kind === 'boss' ? 2.3 : 0.6)));
  return out;
}
// 敵が歩く道の長さ (終点に着いたら灯台に着いた)
function enemyTrackLen(e) { return isFlying(e.kind) ? (AERIALS[e.route] || AERIALS[0]).len : PATH_LEN; }

function spawnEnemy(dist = 0, kind = 'walker') {
  if (enemies.filter(e => e.alive).length >= ENEMY_CAP) return null;
  const def = ENEMY_DEFS[kind] || ENEMY_DEFS.walker;
  noteKind(kind);
  const e = {
    kind, dist,
    hp: def.hp, maxHp: def.hp,
    speed: def.speedMin + Math.random() * (def.speedMax - def.speedMin),
    seed: Math.random() * 100, alive: true, slow: 0, flash: 0,
    frostT: 0, keyPhase: 0, // 霜の印の粒のタイマー / ゼンマイの鍵の回す位相 (遅くなるとゆっくり回る)
    flapPhase: Math.random() * Math.PI * 2, // 鳥の羽ばたきの位相 (鳥以外でも持つが描かない)
    small: false, // 雲のスライム: 分裂した小さい物か (小さいのは分れない)
    route: (def.flying && AERIALS.length > 1) ? ((Math.random() * AERIALS.length) | 0) : 0, // 鳥の空の道 (回 25)
  };
  if (kind === 'slime') {
    e.hopPhase = Math.random() * Math.PI * 2; // 跳ねの位相
    e.blobs = makeSlimeBlobs(false);          // 雲の粒の集まり (大小の球)
    e.blobCols = e.blobs.map(b => new THREE.Color(b.c));
  }
  enemies.push(e);
  return e; // splitSlime が使う (上限に達していたら null)
}

// ---------- 弾と破片 ----------
const projectiles = []; // { mesh, target, vel, life, dmg, pot?, grav?, splash?, floorY? }
const boltGeo = new THREE.SphereGeometry(0.11, 6, 5);
const boltMat = new THREE.MeshStandardMaterial({ color: C.gold, emissive: C.gold, emissiveIntensity: 2.4 });
// ---------- 破片 (回 26: InstancedMesh のプール — 粒は使い回す) ----------
// ART「倒した時: ゼンマイは歯車とばねが散る・ゴーレムは石が割れて落ちる」。
// 5 種: gear (歯車) / spring (ばね) / plate (板金) / rock (岩片) / feather (羽根)。
// 種ごとに InstancedMesh 1 個 → draw call は多くて +5 (以前の做法は破片ごとに
// new Mesh を作って最大 80 個の draw call だった)。使っていないインスタンスは scale 0 で
// 隠す。プールが満員の時は古い順に上書き (round-robin) — 数には上限がある。
function debrisGearGeo() {
  const gp = [];
  const disc = new THREE.CylinderGeometry(0.13, 0.13, 0.05, 8);
  disc.rotateX(Math.PI / 2); // 軸を Z に (歯車は XY 面)
  gp.push(disc);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const tooth = new THREE.BoxGeometry(0.05, 0.05, 0.05);
    tooth.rotateZ(a);
    tooth.translate(Math.cos(a) * 0.145, Math.sin(a) * 0.145, 0);
    gp.push(tooth);
  }
  return BufferGeometryUtils.mergeGeometries(gp);
}
function debrisSpringGeo() {
  // 薄い輪 3 つを積んだばねコイル (4×8 の torus ×3 = 192 三角形)
  const gp = [];
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.TorusGeometry(0.07, 0.02, 4, 8);
    ring.rotateX(Math.PI / 2); // 軸を Y に (横倒しに積む)
    ring.translate(0, i * 0.055 - 0.055, 0);
    gp.push(ring);
  }
  return BufferGeometryUtils.mergeGeometries(gp);
}
const DEBRIS_KINDS = {
  // 色は 5 色と明るさ変奏のみ (brass・brass の暗い/明るい変奏・岩の青)
  gear:    { cap: 24, geo: debrisGearGeo(),   mat: new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.5, metalness: 0.65 }) },
  spring:  { cap: 12, geo: debrisSpringGeo(), mat: new THREE.MeshStandardMaterial({ color: C_DARK_BRASS, roughness: 0.55, metalness: 0.6 }) },
  plate:   { cap: 20, geo: new THREE.BoxGeometry(0.13, 0.13, 0.04), mat: new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.5, metalness: 0.7 }) },
  rock:    { cap: 16, geo: new THREE.DodecahedronGeometry(0.15, 0), mat: new THREE.MeshStandardMaterial({ color: C_ROCK, roughness: 0.95 }) },
  feather: { cap: 16, geo: new THREE.BoxGeometry(0.09, 0.26, 0.015), mat: new THREE.MeshStandardMaterial({ color: 0xd9a44e, roughness: 0.6, metalness: 0.4 }) }, // brass の明るい変奏
};
{
  const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const k in DEBRIS_KINDS) {
    const d = DEBRIS_KINDS[k];
    d.mesh = new THREE.InstancedMesh(d.geo, d.mat, d.cap);
    d.mesh.frustumCulled = false; // インスタンスが道から外へ飛んでも消えないように
    d.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    d.parts = [];
    for (let i = 0; i < d.cap; i++) {
      d.parts.push({
        life: 0, maxLife: 1,
        pos: new THREE.Vector3(), vel: new THREE.Vector3(),
        rot: new THREE.Vector3(), rv: new THREE.Vector3(),
        scale: 1, grav: 9.8, flutter: 0, seed: 0,
      });
      d.mesh.setMatrixAt(i, hideM);
    }
    d.cursor = 0;
    scene.add(d.mesh);
  }
}
const _debrisDummy = new THREE.Object3D();

// 破片を出す (kind は DEBRIS_KINDS の名前)。opt: spread/up/grav/life/scaleMin/scaleMax/spin/flutter
function spawnDebris(kind, pos, n = 5, opt = {}) {
  const d = DEBRIS_KINDS[kind];
  if (!d) return;
  const spread = opt.spread !== undefined ? opt.spread : 3.6;
  const up = opt.up !== undefined ? opt.up : 2.6;
  const grav = opt.grav !== undefined ? opt.grav : 9.8;
  const life = opt.life !== undefined ? opt.life : 0.85;
  const sMin = opt.scaleMin !== undefined ? opt.scaleMin : 0.8;
  const sMax = opt.scaleMax !== undefined ? opt.scaleMax : 1.25;
  const spin = opt.spin !== undefined ? opt.spin : 7;
  const flutter = opt.flutter || 0;
  for (let i = 0; i < n; i++) {
    const p = d.parts[d.cursor];
    d.cursor = (d.cursor + 1) % d.cap; // 満員なら古いものを上書き (使い回し)
    p.life = p.maxLife = life * (0.75 + Math.random() * 0.5);
    p.pos.set(
      pos.x + (Math.random() - 0.5) * 0.3,
      pos.y + (Math.random() - 0.5) * 0.3,
      pos.z + (Math.random() - 0.5) * 0.3);
    const a = Math.random() * Math.PI * 2;
    const s = spread * (0.35 + Math.random() * 0.75);
    p.vel.set(Math.cos(a) * s, up * (0.5 + Math.random() * 0.8), Math.sin(a) * s);
    p.rot.set(Math.random() * 6.28, Math.random() * 6.28, Math.random() * 6.28);
    p.rv.set((Math.random() - 0.5) * 2 * spin, (Math.random() - 0.5) * 2 * spin, (Math.random() - 0.5) * 2 * spin);
    p.scale = sMin + Math.random() * (sMax - sMin);
    p.grav = grav;
    p.flutter = flutter;
    p.seed = Math.random() * 100;
  }
  d.mesh.visible = true; // 破片がいる間だけ描く (空の時は draw call を消費しない)
}
function updateDebris(dt, t) {
  for (const k in DEBRIS_KINDS) {
    const d = DEBRIS_KINDS[k];
    let any = false;
    for (let i = 0; i < d.cap; i++) {
      const p = d.parts[i];
      if (p.life <= 0) continue;
      any = true;
      p.life -= dt;
      if (p.life <= 0) {
        _debrisDummy.position.copy(p.pos);
        _debrisDummy.scale.setScalar(0);
        _debrisDummy.updateMatrix();
        d.mesh.setMatrixAt(i, _debrisDummy.matrix);
        continue;
      }
      p.vel.y -= p.grav * dt;
      if (p.flutter > 0) {
        // 羽根: ゆらぎながらゆっくり落ちる (重力は低く・終端速度をおさえる)
        p.vel.x += Math.sin(t * 5 + p.seed) * p.flutter * dt;
        p.vel.z += Math.cos(t * 4.2 + p.seed) * p.flutter * dt;
        p.vel.y = Math.max(p.vel.y, -p.flutter * 0.55);
      }
      p.pos.addScaledVector(p.vel, dt);
      p.rot.x += p.rv.x * dt; p.rot.y += p.rv.y * dt; p.rot.z += p.rv.z * dt;
      const fade = Math.min(1, p.life / (p.maxLife * 0.3)); // 寿命の最後の 30% でしぼむ
      _debrisDummy.position.copy(p.pos);
      _debrisDummy.rotation.set(p.rot.x, p.rot.y, p.rot.z);
      _debrisDummy.scale.setScalar(p.scale * fade);
      _debrisDummy.updateMatrix();
      d.mesh.setMatrixAt(i, _debrisDummy.matrix);
    }
    if (any) d.mesh.instanceMatrix.needsUpdate = true;
    else d.mesh.visible = false; // 全部寿命尽きた → 隠す (draw call 0)
  }
}
function resetDebris() {
  const hideM = new THREE.Matrix4().makeScale(0, 0, 0);
  for (const k in DEBRIS_KINDS) {
    const d = DEBRIS_KINDS[k];
    for (let i = 0; i < d.cap; i++) { d.parts[i].life = 0; d.mesh.setMatrixAt(i, hideM); }
    d.mesh.instanceMatrix.needsUpdate = true;
    d.mesh.visible = false;
  }
}

// ---------- 効果 (爆ぜ・霜の輪・稲妻) ----------
// 光は 0.3 秒以上かけて明るくし、ゆっくり戻す (点滅の決まり)
const effects = []; // { mesh, life, maxLife, kind, scale, baseOpacity }
const flashGeo = new THREE.SphereGeometry(1, 10, 8);
const ringFxGeo = new THREE.TorusGeometry(1, 0.045, 6, 40);
const potGeo = new THREE.SphereGeometry(0.24, 8, 6);
const POT_GRAV = 16;

function addFlash(pos, color, life = 0.9, scale = 1, baseOpacity = 0.5) {
  const m = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({
    // HDR (×1.6): 爆ぜの光もしきい値 0.88 を超えてブルームがかかる
    color: new THREE.Color(color).multiplyScalar(1.6),
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.position.copy(pos);
  scene.add(m);
  effects.push({ mesh: m, life, maxLife: life, kind: 'flash', scale, baseOpacity });
}
function addBlastRing(pos, radius) {
  // 爆ぜる輪: 当たった所の周りで着弾半径まで広がる (花火塔の爆ぜ)
  const m = new THREE.Mesh(ringFxGeo, new THREE.MeshBasicMaterial({
    // HDR (×1.3): 輝度 ~1.08 → しきい値 0.88 を超えてブルームがかかる
    color: new THREE.Color(0xffe9c4).multiplyScalar(1.3),
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = Math.PI / 2;
  m.position.set(pos.x, pos.y + 0.15, pos.z);
  scene.add(m);
  effects.push({ mesh: m, life: 0.55, maxLife: 0.55, kind: 'blast', scale: radius, baseOpacity: 0.75 });
}
function addFrostRing(pos, radius, color = 0xbcd2ee, life = 0.7, baseOpacity = 0.55) {
  const m = new THREE.Mesh(ringFxGeo, new THREE.MeshBasicMaterial({
    color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = Math.PI / 2;
  m.position.set(pos.x, pos.y + 0.35, pos.z);
  scene.add(m);
  effects.push({ mesh: m, life, maxLife: life, kind: 'ring', scale: radius, baseOpacity });
}

// 強くした時の光の柱と輪 (回 13・ART「強くした時: 光の柱と輪」)。
// 柱は gold の additive シリンダー (HDR ×1.5 → 辉度 ~1.24 → 光る)。寿命 1.0 秒・
// 0.33 秒かけて明るくしてゆっくり戻る (点滅の決まり: 画面の光は 0.3 秒以上)。
const pillarGeo = new THREE.CylinderGeometry(0.55, 0.8, 4.6, 12, 1, true);
function addUpgradeFx(pos) {
  const m = new THREE.Mesh(pillarGeo, new THREE.MeshBasicMaterial({
    color: new THREE.Color(C.gold).multiplyScalar(1.5),
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
    side: THREE.DoubleSide,
  }));
  m.position.set(pos.x, pos.y + 2.1, pos.z);
  scene.add(m);
  effects.push({ mesh: m, life: 1.0, maxLife: 1.0, kind: 'pillar', scale: 1, baseOpacity: 0.5 });
  // 足元の gold の輪 (塔の根から広がる)
  addFrostRing(pos, 2.4, 0xffe9c4, 0.8, 0.7);
}
function addBolt(points) {
  // 筋をジグザグにする: 各間に random のズレを持つ中継点 2 つを挟む (直線ではなく雷の形)。
  // 点は 4 ヒットで ~13 個と少ないので geometry は軽い。寿命 0.75 秒・立ち上がり 0.3 秒
  // (点滅の決まり: 雷の光は 0.3 秒以上かけて明るくし、ゆっくり戻す)。
  const pts = [];
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i], b = points[i + 1];
    pts.push(a.clone());
    const len = a.distanceTo(b);
    const amp = Math.min(0.3, 0.06 + len * 0.05); // 長い区間ほど大きくジグザグ
    for (let k = 1; k <= 2; k++) {
      const p = new THREE.Vector3().lerpVectors(a, b, k / 3);
      p.x += (Math.random() - 0.5) * 2 * amp;
      p.y += (Math.random() - 0.5) * amp;
      p.z += (Math.random() - 0.5) * 2 * amp;
      pts.push(p);
    }
  }
  pts.push(points[points.length - 1].clone());
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const m = new THREE.Line(geo, new THREE.LineBasicMaterial({
    // HDR (×1.5): 雷の筋もしきい値 0.88 を超えてブルームがかかる
    color: new THREE.Color(0xffe9c4).multiplyScalar(1.5),
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  scene.add(m);
  effects.push({ mesh: m, life: 0.75, maxLife: 0.75, kind: 'bolt', scale: 0, baseOpacity: 0.9 });
}

// ---------- 口の光 (muzzle) と火花の粒 (回 7: 数は決めて使い回す) ----------
// 口の光: 短い球の光 (0.12〜0.25 秒)。很小的な光で、画面全体の点滅ではない。
const MUZZLE_MAX = 12;
const muzzleGeo = new THREE.SphereGeometry(0.14, 8, 6);
const muzzles = []; // { mesh, life, maxLife, scale }
for (let i = 0; i < MUZZLE_MAX; i++) {
  const m = new THREE.Mesh(muzzleGeo, new THREE.MeshBasicMaterial({
    color: C.gold, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.visible = false;
  scene.add(m);
  muzzles.push({ mesh: m, life: 0, maxLife: 0.14, scale: 1 });
}
function addMuzzle(pos, color = C.gold, scale = 1, life = 0.14) {
  for (const mz of muzzles) {
    if (mz.life > 0) continue;
    mz.life = life; mz.maxLife = life; mz.scale = scale;
    // HDR (×1.9): 口の光もしきい値 0.88 を超えてブルームがかかる (霜は青白い光)
    mz.mesh.material.color.setHex(color).multiplyScalar(1.9);
    mz.mesh.position.copy(pos);
    mz.mesh.visible = true;
    return;
  }
}
function updateMuzzles(dt) {
  for (const mz of muzzles) {
    if (mz.life <= 0) continue;
    mz.life -= dt;
    if (mz.life <= 0) { mz.mesh.visible = false; mz.mesh.material.opacity = 0; continue; }
    const u = 1 - mz.life / mz.maxLife; // 0..1
    // 素早く光って素やかに戻る (很小。大きな爆ぜの 0.3 秒の決まりは画面全体の光のもの)
    mz.mesh.material.opacity = 0.85 * (u < 0.25 ? u / 0.25 : 1 - (u - 0.25) / 0.75);
    mz.mesh.scale.setScalar(mz.scale * (0.7 + 0.9 * u));
  }
}

// 火花・軌跡の粒: 1 つの Points (SPARK_MAX 個を使い回す・draw call 1)
const SPARK_MAX = 320;
const sparkPos = new Float32Array(SPARK_MAX * 3);
const sparkCol = new Float32Array(SPARK_MAX * 3);   // 描く色 (寿命とともに暗くなる)
const sparkBase = new Float32Array(SPARK_MAX * 3); // 基本色
const sparkVel = new Float32Array(SPARK_MAX * 3);
const sparkLife = new Float32Array(SPARK_MAX);
const sparkMaxLife = new Float32Array(SPARK_MAX);
const sparkGrav = new Float32Array(SPARK_MAX);
let sparkCursor = 0;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
  size: 0.2, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, sizeAttenuation: true,
}));
sparkPoints.frustumCulled = false;
scene.add(sparkPoints);

// 粒を出す (color は 16 進・speed/up は速さ・grav は下向き加速度・raw は色を明るくしない)
function spawnSparks(pos, n, opt = {}) {
  const color = opt.color !== undefined ? opt.color : C.gold;
  const speed = opt.speed !== undefined ? opt.speed : 3;
  const life = opt.life !== undefined ? opt.life : 0.35;
  const grav = opt.grav !== undefined ? opt.grav : 6;
  const up = opt.up !== undefined ? opt.up : 1.5;
  const cr = ((color >> 16) & 255) / 255, cg = ((color >> 8) & 255) / 255, cb = (color & 255) / 255;
  for (let k = 0; k < n; k++) {
    const i = sparkCursor; sparkCursor = (sparkCursor + 1) % SPARK_MAX;
    const i3 = i * 3;
    sparkPos[i3] = pos.x; sparkPos[i3 + 1] = pos.y; sparkPos[i3 + 2] = pos.z;
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI - Math.PI / 2;
    const s = speed * (0.4 + Math.random() * 0.8);
    sparkVel[i3] = Math.cos(a) * Math.cos(b) * s;
    sparkVel[i3 + 1] = Math.sin(b) * s * 0.6 + up * Math.random();
    sparkVel[i3 + 2] = Math.sin(a) * Math.cos(b) * s;
    const l = life * (0.7 + Math.random() * 0.6);
    sparkLife[i] = l; sparkMaxLife[i] = l; sparkGrav[i] = grav;
    if (opt.raw) {
      // 素の色 (霜の霧など: 輝度 ~0.63 → しきい値 0.88 を超えない = 光らない)
      sparkBase[i3] = cr; sparkBase[i3 + 1] = cg; sparkBase[i3 + 2] = cb;
    } else {
      // 少し白く明るい変奏 (bloom がかすかにかる)
      sparkBase[i3] = Math.min(1.6, cr * 1.2 + 0.25);
      sparkBase[i3 + 1] = Math.min(1.6, cg * 1.2 + 0.2);
      sparkBase[i3 + 2] = Math.min(1.6, cb * 1.2 + 0.15);
    }
  }
}
function updateSparks(dt) {
  let any = false;
  for (let i = 0; i < SPARK_MAX; i++) {
    if (sparkLife[i] <= 0) continue;
    any = true;
    sparkLife[i] -= dt;
    const i3 = i * 3;
    if (sparkLife[i] <= 0) { sparkCol[i3] = 0; sparkCol[i3 + 1] = 0; sparkCol[i3 + 2] = 0; continue; }
    sparkVel[i3 + 1] -= sparkGrav[i] * dt;
    sparkPos[i3] += sparkVel[i3] * dt;
    sparkPos[i3 + 1] += sparkVel[i3 + 1] * dt;
    sparkPos[i3 + 2] += sparkVel[i3 + 2] * dt;
    const f = sparkLife[i] / sparkMaxLife[i];
    sparkCol[i3] = sparkBase[i3] * f;
    sparkCol[i3 + 1] = sparkBase[i3 + 1] * f;
    sparkCol[i3 + 2] = sparkBase[i3 + 2] * f;
  }
  if (any) {
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  }
}
function clearSparks() {
  sparkLife.fill(0);
  sparkCol.fill(0);
  sparkGeo.attributes.color.needsUpdate = true;
}
function explodePot(p) {
  const pos = p.mesh.position;
  sfx('potBoom'); // 回 30: 壺が割れる音 (当たる音も兼ねる)
  addFlash(pos, C.gold, 0.9, p.splash, 0.5);
  addBlastRing(pos, p.splash); // 爆ぜる輪 (着弾半径まで広がる)
  addSmoke(pos, 7);            // 煙 (立ちのぼって消える)
  spawnDebris('plate', pos, 7); // brass の板金片 (回 26: プールの破片)
  spawnSparks(pos, 12, { color: 0xffe9c4, speed: 4, life: 0.4, grav: 7, up: 2 });
  for (const e of enemies) {
    if (!e.alive) continue;
    if (isFlying(e.kind)) continue; // 爆ぜは空の敵にかからない (地上のみ)
    enemyPosAt(e, _v1);
    if (_v1.distanceTo(pos) <= p.splash) {
      e.hp -= p.dmg;
      e.flash = 1; // 当たった敵が少し光る
      if (e.hp <= 0) killEnemy(e);
    }
  }
}

// ---------- 煙 (花火塔の爆ぜ: 立ちのぼって消えるやわらかな煙の粒) ----------
// 粒は数を決めて使い回す (ART)。スプライトのプール (使っていないものから順に借りる)。
const SMOKE_MAX = 28;
const smokeTex = makeCanvasTex(64, 64, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0.0, 'rgba(255,246,238,0.9)');
  gr.addColorStop(0.5, 'rgba(243,222,210,0.5)');
  gr.addColorStop(1.0, 'rgba(243,222,210,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
const smokes = []; // { sprite, life, maxLife, size, vel }
for (let i = 0; i < SMOKE_MAX; i++) {
  const mat = new THREE.SpriteMaterial({
    map: smokeTex, transparent: true, opacity: 0, depthWrite: false,
    color: 0xf3ded2, // 桃色の明るい変奏 (煙は光らない: ブルームのかからないやわらかさ)
  });
  const s = new THREE.Sprite(mat);
  s.visible = false;
  scene.add(s);
  smokes.push({ sprite: s, life: 0, maxLife: 1, size: 1, vel: new THREE.Vector3() });
}
function addSmoke(pos, n = 7) {
  let placed = 0;
  for (const s of smokes) {
    if (placed >= n) break;
    if (s.life > 0) continue;
    placed++;
    s.life = s.maxLife = 1.1 + Math.random() * 0.5;
    s.size = 0.9 + Math.random() * 0.7;
    s.sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.9,
      pos.y + 0.15 + Math.random() * 0.4,
      pos.z + (Math.random() - 0.5) * 0.9);
    s.vel.set((Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7);
    s.sprite.visible = true;
  }
}
function updateSmoke(dt) {
  for (const s of smokes) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.life <= 0) { s.sprite.visible = false; s.sprite.material.opacity = 0; continue; }
    const u = 1 - s.life / s.maxLife; // 0..1
    s.sprite.position.addScaledVector(s.vel, dt);
    s.vel.y *= Math.max(0, 1 - dt * 0.6); // 立ちのぼる速さはゆるむ
    s.sprite.scale.setScalar(s.size * (0.6 + 1.8 * u)); // 広がる
    // 素やかに立ちのぼってゆっくり消える (やわらかい光なので点滅の決まりにはかからない)
    s.sprite.material.opacity = 0.42 * Math.min(1, u / 0.18) * (1 - Math.max(0, u - 0.3) / 0.7);
  }
}

// ---------- 雲の粒 (回 26: スライムは雲の粒になって散る) ----------
// 煙のテクスチャ (やわらかな放射状) を使い回す。桃白 (0xf7d3c0) で光らない
// (輝度 ~0.70 × opacity 0.55 → しきい値 0.88 を超えない = bloomcheck)。
// sprite のプール (使っていないものから順に借りる・ART「粒は数を決めて使い回す」)。
const CLOUD_MAX = 24;
const cloudPuffs = []; // { sprite, life, maxLife, size, vel }
for (let i = 0; i < CLOUD_MAX; i++) {
  const mat = new THREE.SpriteMaterial({
    map: smokeTex, transparent: true, opacity: 0, depthWrite: false,
    color: 0xf7d3c0, // 桃色の明るい変奏 (雲の粒)
  });
  const s = new THREE.Sprite(mat);
  s.visible = false;
  scene.add(s);
  cloudPuffs.push({ sprite: s, life: 0, maxLife: 1, size: 1, vel: new THREE.Vector3() });
}
function addCloudPuffs(pos, n = 6) {
  let placed = 0;
  for (const p of cloudPuffs) {
    if (placed >= n) break;
    if (p.life > 0) continue;
    placed++;
    p.life = p.maxLife = 0.8 + Math.random() * 0.4;
    p.size = 0.5 + Math.random() * 0.45;
    const a = Math.random() * Math.PI * 2;
    const s = 1.1 + Math.random() * 1.3;
    p.sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.5,
      pos.y + 0.2 + Math.random() * 0.3,
      pos.z + (Math.random() - 0.5) * 0.5);
    p.vel.set(Math.cos(a) * s, 0.7 + Math.random() * 0.7, Math.sin(a) * s);
    p.sprite.visible = true;
  }
}
function updateCloudPuffs(dt) {
  for (const p of cloudPuffs) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.life <= 0) { p.sprite.visible = false; p.sprite.material.opacity = 0; continue; }
    const u = 1 - p.life / p.maxLife; // 0..1
    p.sprite.position.addScaledVector(p.vel, dt);
    p.vel.multiplyScalar(Math.max(0, 1 - dt * 1.6)); // 外へ広がる速さはゆるむ
    p.vel.y += dt * 0.35; // ゆるく上へ (雲は軽い)
    p.sprite.scale.setScalar(p.size * (0.55 + 1.5 * u)); // 広がる
    p.sprite.material.opacity = 0.55 * Math.min(1, u / 0.15) * (1 - Math.max(0, u - 0.35) / 0.65);
  }
}
function clearCloudPuffs() {
  for (const p of cloudPuffs) { p.life = 0; p.sprite.visible = false; p.sprite.material.opacity = 0; }
}

// ---------- お金の光の印 (回 26: お金が増える時に小さな光の印) ----------
// 倒した/波のボーナス/塔を売った時、很小的な太陽金の光点が立ちのぼって消える。
// sprite のプール (10 個を使い回し)。additive・opacity ピーク 0.6・HDR ×1.6 →
// 輝度 ~1.08 (しきい値 0.88 を超えてかすかにブルーム)。面積很小・0.75 秒なので
// 画面全体の点滅の決まり (1 秒に 3 回より多く大きく変えない) にはかからない。
const GLINT_MAX = 10;
const glintTex = makeCanvasTex(32, 32, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0.0, 'rgba(255,240,214,1)');
  gr.addColorStop(0.35, 'rgba(255,207,135,0.75)');
  gr.addColorStop(1.0, 'rgba(255,207,135,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // 4 方向の光の筋 (光の印)
  g.strokeStyle = 'rgba(255,236,200,0.9)';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(w / 2, 2); g.lineTo(w / 2, h - 2);
  g.moveTo(2, h / 2); g.lineTo(w - 2, h / 2);
  g.stroke();
});
const glints = []; // { sprite, life, maxLife, vel }
for (let i = 0; i < GLINT_MAX; i++) {
  const mat = new THREE.SpriteMaterial({
    map: glintTex, transparent: true, opacity: 0, depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: new THREE.Color(C.gold).multiplyScalar(1.6),
  });
  const s = new THREE.Sprite(mat);
  s.visible = false;
  scene.add(s);
  glints.push({ sprite: s, life: 0, maxLife: 1, vel: new THREE.Vector3() });
}
function addMoneyGlint(pos, n = 1) {
  let placed = 0;
  for (const gl of glints) {
    if (placed >= n) break;
    if (gl.life > 0) continue;
    placed++;
    gl.life = gl.maxLife = 0.7 + Math.random() * 0.2;
    gl.sprite.position.set(
      pos.x + (Math.random() - 0.5) * 0.5,
      pos.y + 0.35,
      pos.z + (Math.random() - 0.5) * 0.5);
    gl.vel.set((Math.random() - 0.5) * 0.3, 1.15 + Math.random() * 0.4, (Math.random() - 0.5) * 0.3);
    gl.sprite.visible = true;
  }
}
function updateGlints(dt) {
  for (const gl of glints) {
    if (gl.life <= 0) continue;
    gl.life -= dt;
    if (gl.life <= 0) { gl.sprite.visible = false; gl.sprite.material.opacity = 0; continue; }
    const u = 1 - gl.life / gl.maxLife; // 0..1
    gl.sprite.position.addScaledVector(gl.vel, dt);
    gl.vel.y *= Math.max(0, 1 - dt * 1.2); // 立ちのぼる速さはゆるむ
    const tw = 0.85 + 0.15 * Math.sin(u * 14); // かすかな瞬き (很小)
    gl.sprite.material.opacity = 0.6 * Math.min(1, u / 0.12) * (1 - Math.max(0, u - 0.3) / 0.7) * tw;
    gl.sprite.scale.setScalar(0.3 + 0.22 * u);
  }
}
function clearGlints() {
  for (const gl of glints) { gl.life = 0; gl.sprite.visible = false; gl.sprite.material.opacity = 0; }
}

// 倒れた時の効果の表 (ART「倒した時」・回 26)。点検の道具 (tools/debrischeck.mjs)
// がこの表を main.js から取り出して確かめる (ズレを防ぐ)。
// ゼンマイ (歩き手) = 歯車とばねが散る・鳥 = 羽根と歯車が落ちる・
// ゴーレム = 石が割れて落ちる (大きな岩片 + 小さい欠片)・ボス = 岩 + brass。
// スライムは雲の粒 (addCloudPuffs + 火花) なので表には載せない。
const DEATH_FX = {
  walker: [{ kind: 'gear', n: 3 }, { kind: 'spring', n: 2 }, { kind: 'plate', n: 3 }],
  bird: [
    { kind: 'feather', n: 4, flutter: 2.2, grav: 1.6, life: 1.9, spread: 2.4, up: 1.6 }, // 羽根はゆっくり落ちる
    { kind: 'gear', n: 2 },
    { kind: 'plate', n: 1 },
  ],
  golem: [
    { kind: 'rock', n: 9, scaleMin: 1.05, scaleMax: 1.7, spread: 3.0, up: 2.2, life: 1.05 }, // 割れた大きな岩片
    { kind: 'rock', n: 5, scaleMin: 0.45, scaleMax: 0.8, spread: 3.6, up: 2.8, life: 0.9 },  // 小さい欠片
  ],
  boss: [
    { kind: 'rock', n: 12, scaleMin: 0.9, scaleMax: 1.6, spread: 4.2, up: 3.0, life: 1.1 },
    { kind: 'plate', n: 8 },
    { kind: 'gear', n: 4 },
  ],
};

function killEnemy(e) {
  if (!e.alive) return;
  e.alive = false;
  G.kills++;
  sfx('kill' + (ENEMY_DEFS[e.kind] ? e.kind : 'walker')); // 回 30: 倒す音 (敵ごとに違う)
  const def = ENEMY_DEFS[e.kind] || ENEMY_DEFS.walker;
  G.money += e.small ? SLIMELET.reward : def.reward; // 倒すと敵ごとに違うお金 (小さいスライムは少ない)
  enemyAim(e, _v1);
  addMoneyGlint(_v1); // お金が増える → 小さな光の印 (回 26)
  if (e.kind === 'slime') {
    // ART: スライムは雲の粒になって散る (ゼンマイの歯車ではない)。雲の粒の sprite +
    // 光らない火花 (raw)。
    addCloudPuffs(_v1, e.small ? 4 : 7);
    spawnSparks(_v1, e.small ? 6 : 10, { color: 0xf7d3c0, speed: 1.7, life: 0.6, grav: 1.1, up: 1.5, raw: true });
    if (!e.small) splitSlime(e); // 倒すと小さなスライム 2 つに分かれる (小さいのは分れない)
  } else if (e.kind === 'boss') {
    // ボスが倒れた: 岩片と brass の欠片が散って勝ち (回 25 → 回 26 でプールの破片)
    for (const fx of DEATH_FX.boss) spawnDebris(fx.kind, _v1, fx.n, fx);
    spawnSparks(_v1, 16, { color: 0xffe9c4, speed: 4, life: 0.6, grav: 5, up: 2 });
    if (e.group) scene.remove(e.group);
    bossEnemy = null;
    victory();
    return;
  } else {
    // ゼンマイの歩き手/鳥・ゴーレム: 表 (DEATH_FX) どおりに散る (歯車とばね/羽根と歯車/石)
    for (const fx of (DEATH_FX[e.kind] || DEATH_FX.walker)) spawnDebris(fx.kind, _v1, fx.n, fx);
    if (e.kind === 'golem') {
      // ゴーレムの石の粉尘 (光らない)。岩片は割れて落ちる (DEATH_FX.golem)。
      spawnSparks(_v1, 10, { color: 0x6e8cc0, speed: 2.0, life: 0.6, grav: 8, up: 0.6, raw: true });
    }
  }
}
// 分裂: 大きい雲のスライムが倒れた所に小さなスライム 2 つ (道の端でははみ出さない)
function splitSlime(e) {
  for (const off of [-0.55, 0.55]) {
    const d = THREE.MathUtils.clamp(e.dist + off, 0, enemyTrackLen(e) - 1.5);
    const c = spawnEnemy(d, 'slime');
    if (!c) continue; // 敵の上限に達していたら出さない
    c.small = true;
    c.hp = c.maxHp = SLIMELET.hp;
    c.speed = SLIMELET.speedMin + Math.random() * (SLIMELET.speedMax - SLIMELET.speedMin);
    c.blobs = makeSlimeBlobs(true);
    c.blobCols = c.blobs.map(b => new THREE.Color(b.c));
    c.hopPhase = Math.random() * Math.PI * 2;
  }
}

// ---------- 滝 (回 10: 島のふちから雲の海へ落ちる水) ----------
// 3 部品: 流れる模様 (canvas の筋を scroll する水シート) + 落ちる粒 (Points) + 下の霧 (sprite)。
// 重さ (回 9 の点検: bench 三角形 61483・draw call 154・fps 60): 余裕があるので
//   シート 3 を 1 mesh に合成 (draw call 1) + 粒 120 (Points 1・三角形ほぼ 0) + 霧 9 sprite。
//   合計 draw call +11 見込み → 目安 300 の範囲内。粒の数はこの予算から決めた。
// 色: 水は青の明るい変奏 (霜と同じ系統)。輝度 ~0.63 以下 → ブルームのしきい値 0.88 を
//   超えない = 滝は光らない (光る物だけが光る・bloomcheck に追加して確かめた)。
const waterfalls = []; // { cx, cz, r, dirX, dirZ, tanX, tanZ, y0, H, w0 }
const FALL_Y0 = -0.15; // 草のふちの下 (土の帯の上面) からこぼれ始める
const FALL_H = 12.4;   // y=-12.55 まで落ちる (雲の面より上・ここで霧になる)
let fallTex, dropGeo, dropPos, mists = [];
let fallSheet = null, dropPoints = null; // 作り直しの為に持つ (buildWaterfalls)
const DROP_N = 120; // 滝ごとに 40 粒 (使い回し)
const dropT = new Float32Array(DROP_N);
const dropSpd = new Float32Array(DROP_N);
const dropOff = new Float32Array(DROP_N);
const dropWf = new Uint8Array(DROP_N);
// 道の遠い方のふち角を選ぶ (32 方向をsamplingして道から最も遠い所)
function pickFallAngle(x, z, r) {
  let best = 0, bestScore = -1;
  for (let i = 0; i < 32; i++) {
    const a = (i / 32) * Math.PI * 2;
    const px = x + Math.cos(a) * r * 0.94, pz = z + Math.sin(a) * r * 0.94;
    let minD2 = Infinity;
    for (let d = 0; d <= PATH_LEN; d += 2) {
      pathPosAt(d, _pv);
      const dx = _pv.x - px, dz = _pv.z - pz;
      const d2 = dx * dx + dz * dz;
      if (d2 < minD2) minD2 = d2;
    }
    if (minD2 > bestScore) { bestScore = minD2; best = a; }
  }
  return best;
}
// 流れる模様: 縦の筋の canvas (上下にタイルできる・offset.y を動かして流す) — 1 回だけ作る
fallTex = makeCanvasTex(64, 256, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = 'rgba(188,210,238,0.10)'; // かすかな地の wash
  g.fillRect(0, 0, w, h);
  const rnd = mulberry32(99);
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w;
    const len = 40 + rnd() * 130;
    const wd = 1 + rnd() * 2.4;
    const y0 = rnd() * h;
    const al = 0.16 + rnd() * 0.42;
    for (const off of [0, h, -h]) { // 上下にタイルして継ぎ目をなくす
      const gr = g.createLinearGradient(0, y0 + off, 0, y0 + off + len);
      gr.addColorStop(0.0, 'rgba(188,210,238,0)');
      gr.addColorStop(0.18, `rgba(196,216,240,${al})`);
      gr.addColorStop(0.8, `rgba(214,228,246,${al})`);
      gr.addColorStop(1.0, 'rgba(214,228,246,0)');
      g.fillStyle = gr;
      g.fillRect(x - wd / 2, y0 + off, wd, len);
    }
  }
});
fallTex.wrapS = THREE.RepeatWrapping;
fallTex.wrapT = THREE.RepeatWrapping;
const dropDotTex = makeCanvasTex(32, 32, (g, w, h) => {
  const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  gr.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  gr.addColorStop(0.5, 'rgba(255,255,255,0.5)');
  gr.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
});
// 滝を作り直す (buildStageMap から呼ぶ): 島のインデックスのリスト (STAGE_MAPS[].fallIsles)
function buildWaterfalls(fallIsles) {
  waterfalls.length = 0;
  mists.length = 0;
  if (fallSheet) { MAP_GROUP.remove(fallSheet); fallSheet.geometry.dispose(); fallSheet = null; }
  if (dropPoints) { MAP_GROUP.remove(dropPoints); dropPoints.geometry.dispose(); dropPoints = null; }
  // 灯台の島 + 他の 2 つの島 (決まり: 少なくともこの 3 つ)
  for (const idx of fallIsles) {
    const it = STAGE_MAPS[currentStageIdx].isles[idx];
    const a = pickFallAngle(it.x, it.z, it.r);
    waterfalls.push({
      cx: it.x, cz: it.z, r: it.r,
      dirX: Math.cos(a), dirZ: Math.sin(a),
      tanX: -Math.sin(a), tanZ: Math.cos(a),
      y0: FALL_Y0, H: FALL_H,
      w0: 0.3 * it.r + 0.35, // 島の大きさ緒の幅
    });
  }
  // 水シート: 滝を 1 mesh に合成 (draw call 1)。落ちるに従って外へ弧を描き、広がる。
  const fallMat = new THREE.MeshBasicMaterial({
    map: fallTex, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide,
  });
  const sheetParts = [];
  for (const wf of waterfalls) {
    const N = 10;
    const pos = [], uv = [], idx = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const rad = fallRadiusAt(wf, t);
      const w = fallWidthAt(wf, t);
      const cx = wf.cx + wf.dirX * rad, cz = wf.cz + wf.dirZ * rad;
      const y = fallYAt(wf, t);
      pos.push(cx - wf.tanX * w / 2, y, cz - wf.tanZ * w / 2);
      pos.push(cx + wf.tanX * w / 2, y, cz + wf.tanZ * w / 2);
      uv.push(0, t * 3, 1, t * 3); // 縦に 3 回タイル (流れる速さを上げる)
      if (i < N) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    sheetParts.push(geo);
  }
  fallSheet = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(sheetParts, false), fallMat);
  MAP_GROUP.add(fallSheet);
  // 落ちる粒: 固定数の Points (draw call 1)。上ではシートの陰り、下では霧に消える。
  for (let i = 0; i < DROP_N; i++) {
    dropWf[i] = i % waterfalls.length;
    dropT[i] = Math.random();
    dropSpd[i] = 1 / (2.2 + Math.random() * 1.3); // 落下時間 2.2〜3.5 秒
    dropOff[i] = (Math.random() - 0.5) * 0.9;     // 横幅からのずらし (-0.5..0.5)
  }
  dropPos = new Float32Array(DROP_N * 3);
  dropGeo = new THREE.BufferGeometry();
  dropGeo.setAttribute('position', new THREE.BufferAttribute(dropPos, 3));
  dropPoints = new THREE.Points(dropGeo, new THREE.PointsMaterial({
    size: 0.22, map: dropDotTex, color: 0xc4d6ee, // 青の明るい変奏 (光らない)
    transparent: true, opacity: 0.9, depthWrite: false, sizeAttenuation: true,
  }));
  dropPoints.frustumCulled = false;
  MAP_GROUP.add(dropPoints);
  // 下の霧: sprite (各滝 3 個)。立ちのぼって広がり、ゆっくり消えてまた現れる (循環)。
  for (let i = 0; i < waterfalls.length * 3; i++) {
    const mat = new THREE.SpriteMaterial({
      map: smokeTex, transparent: true, opacity: 0, depthWrite: false,
      color: 0xd7e2f2, // 青の明るい変奏 (水 mist)
    });
    const s = new THREE.Sprite(mat);
    MAP_GROUP.add(s);
    mists.push({ sprite: s, wf: i % waterfalls.length, life: 99, maxLife: 3, size: 2, driftX: 0, driftZ: 0 });
  }
}
// 滝の位置の式 (シートと粒で共有)
function fallRadiusAt(wf, t) { return wf.r * 0.94 + 1.1 * t * t; } // 落ちると外へ弧を描く
function fallWidthAt(wf, t) { return wf.w0 * (0.85 + 0.55 * t); }  // 落ちると広がる
function fallYAt(wf, t) { return wf.y0 - t * wf.H; }

function updateWaterfalls(dt, time) {
  fallTex.offset.y -= dt * 0.5; // 模様が下へ流れる (offset を減らすと模様は下へ動く)
  // 粒
  for (let i = 0; i < DROP_N; i++) {
    dropT[i] += dropSpd[i] * dt;
    if (dropT[i] > 1) { dropT[i] -= 1; dropOff[i] = (Math.random() - 0.5) * 0.9; }
    const wf = waterfalls[dropWf[i]];
    const t = dropT[i];
    const rad = fallRadiusAt(wf, t) + 0.12 * Math.sin(time * 1.7 + i); // かすかなゆらぎ
    const w = fallWidthAt(wf, t);
    const i3 = i * 3;
    dropPos[i3] = wf.cx + wf.dirX * rad + wf.tanX * dropOff[i] * w;
    dropPos[i3 + 1] = fallYAt(wf, t);
    dropPos[i3 + 2] = wf.cz + wf.dirZ * rad + wf.tanZ * dropOff[i] * w;
  }
  dropGeo.attributes.position.needsUpdate = true;
  // 霧
  for (const m of mists) {
    m.life += dt;
    if (m.life >= m.maxLife) {
      m.life = 0;
      m.maxLife = 2.6 + Math.random() * 1.6;
      const wf = waterfalls[m.wf];
      const rad = fallRadiusAt(wf, 1) + (Math.random() - 0.3) * 1.4;
      m.sprite.position.set(
        wf.cx + wf.dirX * rad + wf.tanX * (Math.random() - 0.5) * 2.2,
        fallYAt(wf, 1) + 0.6 + Math.random() * 1.2,
        wf.cz + wf.dirZ * rad + wf.tanZ * (Math.random() - 0.5) * 2.2);
      m.driftX = wf.dirX * (0.10 + Math.random() * 0.15) + (Math.random() - 0.5) * 0.1;
      m.driftZ = wf.dirZ * (0.10 + Math.random() * 0.15) + (Math.random() - 0.5) * 0.1;
      m.size = 1.7 + Math.random() * 1.3;
    }
    const u = m.life / m.maxLife;
    m.sprite.position.x += m.driftX * dt;
    m.sprite.position.z += m.driftZ * dt;
    m.sprite.position.y += 0.1 * dt; // ごくわずかに立ちのぼる
    m.sprite.scale.setScalar(m.size * (0.7 + 0.9 * u));
    m.sprite.material.opacity = 0.3 * Math.min(1, u / 0.25) * (1 - Math.max(0, u - 0.45) / 0.55);
  }
}

// ---------- 遠景の滝 (回 29: 手前の島と北の島から雲の海へ) ----------
// 普通の滝と同じ fallTex を使い回す (updateWaterfalls の offset.y がそのまま流す)。
// 2 枚を 1 mesh に合成 (draw call 1)。霧で遠くが溶けるので、筋は明るい暖色 (光の帯) で残す。
// 面は遊ぶカメラの真ん前を向く (DoubleSide なので後ろからでも見える)。
{
  const farFallMat = new THREE.MeshBasicMaterial({
    map: fallTex, transparent: true, opacity: 0.85, depthWrite: false,
    side: THREE.DoubleSide, color: 0xfff0da, // 太陽金の明るい変奏
  });
  const parts = [];
  // sheet: 島のふち (カメラ側) から雲の海へ落ちる面。yaw = 面の向き (カメラの方角)。
  const sheet = (x, y0, H, w, yaw) => {
    const g = new THREE.PlaneGeometry(w, H);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2.5); // 縦にタイル (流れる速さ)
    g.rotateY(yaw);
    g.translate(x, y0 - H / 2, 0);
    parts.push(g);
  };
  // 手前の島 (30,-2,-95・r 8.5): ふち (27.76,-87.34) から y -1.35 まで 15.2 落ちる
  sheet(27.76, -1.35, 15.2, 2.6, -0.285);
  parts[parts.length - 1].translate(0, 0, -87.34);
  // 北の島 (15,-6,-140・r 12): ふち (13.47,-128.82) から 12.6 落ちる (雲の海に消える)
  sheet(13.47, -5.35, 12.6, 2.4, -0.136);
  parts[parts.length - 1].translate(0, 0, -128.82);
  const farFall = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts, false), farFallMat);
  farFall.frustumCulled = false;
  scene.add(farFall);
}

// ---------- ステージの島と道 (回 25: ステージごとに作り直す) ----------
// 各ステージのデータ: 道の点の列・空の道 (ステージ 3 は 2 本)・島・橋の index 対・
// 置き場の割合・滝を落とす島・灯台の位置・視点の中心・空と霧。
// ステージ 1/2 は同じ島の並び (分岐の道は後の回)。ステージ 3: 島 7・長い道 (約 104)
// ・鳥の空の道 2 本・置き場 13・空は夜明け前 (ほかのステージと違う色)。
const STAGE_MAPS = [
  { // ステージ 1: 島 4・短い道・空の道 1 本・置き場 8 (従来どおり)
    path: [[-32, 0.75, 8], [-27, 0.75, 6.5], [-21, 0.75, 4], [-16, 0.75, 1], [-12, 0.75, -2],
      [-7, 0.75, -1.5], [-1, 0.75, 1.5], [4, 0.75, 4.5], [8, 0.75, 6], [14, 0.75, 4],
      [20, 0.75, 1], [25, 0.75, -1], [28, 0.75, -2]],
    aerials: [[[-32.5, 5.0, 9.2], [-27, 5.2, 7.7], [-21, 5.4, 5.2], [-16, 5.5, 2.2], [-12, 5.6, -0.8],
      [-7, 5.4, -0.3], [-1, 5.2, 2.7], [4, 5.0, 5.7], [8, 4.9, 7.2], [14, 4.8, 5.2],
      [20, 4.6, 2.2], [25, 4.4, 0.2], [28, 4.2, -2]]],
    isles: [{ x: -32, z: 8, r: 6, seed: 11 }, { x: -12, z: -2, r: 5, seed: 27 },
      { x: 8, z: 6, r: 5.5, seed: 43 }, { x: 28, z: -2, r: 7, seed: 61 }],
    bridges: [[1, 3], [5, 7], [9, 11]],
    slotFr: [0.10, 0.22, 0.34, 0.46, 0.58, 0.70, 0.82, 0.92],
    fallIsles: [3, 0, 2],
    lighthouse: [28, 0.6, -2],
    camTarget: [0, 1.5, 3],
    sky: 0,
  },
  { // ステージ 2: 今はステージ 1 と同じ島 (道の分岐は後の回)
    path: [[-32, 0.75, 8], [-27, 0.75, 6.5], [-21, 0.75, 4], [-16, 0.75, 1], [-12, 0.75, -2],
      [-7, 0.75, -1.5], [-1, 0.75, 1.5], [4, 0.75, 4.5], [8, 0.75, 6], [14, 0.75, 4],
      [20, 0.75, 1], [25, 0.75, -1], [28, 0.75, -2]],
    aerials: [[[-32.5, 5.0, 9.2], [-27, 5.2, 7.7], [-21, 5.4, 5.2], [-16, 5.5, 2.2], [-12, 5.6, -0.8],
      [-7, 5.4, -0.3], [-1, 5.2, 2.7], [4, 5.0, 5.7], [8, 4.9, 7.2], [14, 4.8, 5.2],
      [20, 4.6, 2.2], [25, 4.4, 0.2], [28, 4.2, -2]]],
    isles: [{ x: -32, z: 8, r: 6, seed: 11 }, { x: -12, z: -2, r: 5, seed: 27 },
      { x: 8, z: 6, r: 5.5, seed: 43 }, { x: 28, z: -2, r: 7, seed: 61 }],
    bridges: [[1, 3], [5, 7], [9, 11]],
    slotFr: [0.10, 0.22, 0.34, 0.46, 0.58, 0.70, 0.82, 0.92],
    fallIsles: [3, 0, 2],
    lighthouse: [28, 0.6, -2],
    camTarget: [0, 1.5, 3],
    sky: 0,
  },
  { // ステージ 3: 島 7・長い道 (約 104)・空の道 2 本・置き場 13・夜明け前の空
    path: [[-46, 0.75, -17], [-42, 0.75, -16], [-38, 0.75, -13.5], [-31, 0.75, -12.5],
      [-27, 0.75, -10.5], [-23.5, 0.75, -12], [-16.5, 0.75, -14], [-12, 0.75, -15.5],
      [-8, 0.75, -13.5], [-1.5, 0.75, -10.5], [3, 0.75, -8.5], [7, 0.75, -10.5],
      [13.5, 0.75, -12.5], [18, 0.75, -13.5], [22, 0.75, -11], [28.5, 0.75, -6],
      [32, 0.75, -2.5], [35.5, 0.75, -0.5], [41, 0.75, 3], [45, 0.75, 4.5], [48, 0.75, 5.5]],
    aerials: [
      // 空の道 1: 道の上をなめる低い道 (だいたい 4.4 上)
      [[-46.5, 5.0, -18.2], [-42, 5.2, -17.0], [-38, 5.3, -14.6], [-31, 5.4, -13.4],
       [-27, 5.5, -11.8], [-23.5, 5.4, -13.0], [-16.5, 5.3, -15.0], [-12, 5.4, -16.5],
       [-8, 5.2, -14.4], [-1.5, 5.1, -11.4], [3, 5.2, -9.8], [7, 5.1, -11.4],
       [13.5, 5.2, -13.4], [18, 5.3, -14.4], [22, 5.1, -12.0], [28.5, 5.0, -7.0],
       [32, 5.1, -3.8], [35.5, 4.9, -1.6], [41, 4.8, 2.0], [45, 4.6, 3.6], [48, 4.4, 5.5]],
      // 空の道 2: 北側をずれて通る高い道 (だいたい 6.5〜7.3・道から 4 ほど横にずらす)
      [[-46.5, 6.9, -21.5], [-42, 7.0, -20.2], [-38, 7.1, -18.0], [-31, 7.2, -16.8],
       [-27, 7.3, -15.0], [-23.5, 7.2, -16.3], [-16.5, 7.1, -18.3], [-12, 7.2, -19.8],
       [-8, 7.0, -17.8], [-1.5, 6.9, -14.8], [3, 7.0, -12.8], [7, 6.9, -14.8],
       [13.5, 7.0, -16.8], [18, 7.1, -17.8], [22, 6.9, -15.3], [28.5, 6.8, -10.3],
       [32, 6.9, -6.8], [35.5, 6.7, -4.5], [41, 6.4, -1.2], [45, 5.6, 1.8], [48, 4.6, 5.5]],
    ],
    isles: [{ x: -42, z: -16, r: 6, seed: 13 },   // 雲の門の島
      { x: -27, z: -10.5, r: 5, seed: 29 },
      { x: -12, z: -15.5, r: 5.5, seed: 47 },
      { x: 3, z: -8.5, r: 5, seed: 67 },
      { x: 18, z: -13.5, r: 5.5, seed: 83 },
      { x: 32, z: -2.5, r: 5, seed: 101 },
      { x: 46, z: 5, r: 7, seed: 113 }],          // 灯台の島
    bridges: [[2, 3], [5, 6], [8, 9], [11, 12], [14, 15], [17, 18]],
    slotFr: [0.053, 0.120, 0.187, 0.254, 0.321, 0.445, 0.507, 0.574, 0.641, 0.713, 0.794, 0.880, 0.950],
    fallIsles: [6, 0, 3],
    lighthouse: [48, 0.6, 5.5],
    camTarget: [1, 1.5, -6],
    sky: 1,
  },
];
let currentStageIdx = 0; // 今できているステージ (STAGE_MAPS の index)

// ステージの島と道を作り直す (塔とお金と命はそのまま — 塔は新しい置き場へ移す)
function buildStageMap(stageIdx) {
  currentStageIdx = stageIdx;
  const map = STAGE_MAPS[stageIdx];
  // 前のステージの島を捨てる (geometry だけ破棄 — 素材は使い回す)
  for (const child of [...MAP_GROUP.children]) {
    MAP_GROUP.remove(child);
    child.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  slots.length = 0;
  setTrack(map.path.map(p => new THREE.Vector3(p[0], p[1], p[2])));
  setAerials(map.aerials.map(pts => pts.map(p => new THREE.Vector3(p[0], p[1], p[2]))));
  buildPathRibbon();
  buildSlots(map.slotFr);
  for (const it of map.isles) makeIsland(it.x, it.z, it.r, it.seed);
  buildBridges(map.bridges);
  buildEdgeStones();
  buildGate();
  buildWaterfalls(map.fallIsles);
  lighthouse.position.set(map.lighthouse[0], map.lighthouse[1], map.lighthouse[2]);
  applyStageLook(map.sky);
  // 持ち越した塔を新しい置き場へ移す (置き場の数が足りない時は外す)
  for (const t of towers) {
    const s = slots[t.slot.index];
    if (!s) { scene.remove(t.group); t.slot = null; continue; }
    t.slot = s;
    s.tower = t;
    t.group.position.copy(s.pos).add(new THREE.Vector3(0, 0.14, 0));
  }
  for (let i = towers.length - 1; i >= 0; i--) if (!towers[i].slot) towers.splice(i, 1);
  updateWaterfalls(0, 0);
}

// 最初のステージ (ステージ 1) を作る
buildStageMap(0);

// ---------- ゲーム状態 ----------
const G = {
  phase: 'title',       // title | intro | build | wave | stageClear | paused | gameOver | victory
  prevPhase: 'build',
  stage: 1,
  wave: 1,
  wavesInStage: 8,      // STAGE_WAVES の表から決まる (回 22: ステージごとに違う)
  lives: 20,
  livesMax: 20,
  money: 150,
  kills: 0,
  leaked: 0,
  speed: 1,
  timeSec: 0,
  buildTimer: 20,
  toSpawn: 0,
  spawnTimer: 0,
  spawnGap: 0.8,
  spawnQueue: [],       // この波に出る敵の種類 (波 5 以降は鳥が混ざる・回 15)
  selectedSlot: -1,
  selectedType: 1,
  invincible: false,
  startTime: 0,
};
let leakPulse = 0;      // 敵が灯台に着いた時、灯台の光がゆっくり暗くなる量 (0..1)
let lastLeakMsgAt = -9; // 着いた時の知らせの間隔 (波の中で消息が出すぎないように)

// ---------- HUD ----------
const $ = id => document.getElementById(id);
const hudEl = $('hud'), slotsEl = $('slots'), panelEl = $('panel'), msgEl = $('msg');
// 塔の板のカード (回 21): 構造は index.html に固定 (4 種の印・名前・値段・キー)。
// main.js は選び (sel) と お金が足りない暗さ (dim) の切り替えだけ行う。
const panelCards = [...panelEl.querySelectorAll('.card')];
let msgTimer = 0;
function showMsg(text, sec = 2.2) {
  msgEl.textContent = text;
  msgEl.classList.add('show');
  msgTimer = sec;
}

// HUD の要素 (回 20: index.html の構造を更新するだけ。innerHTML の毎フレーム再構築を避け、
// 命の赤く光る切り替えも CSS の transition に乗せる)
const elV = {
  lives: $('vLives'), livesMax: $('vLivesMax'), money: $('vMoney'),
  wave: $('vWave'), waveMax: $('vWaveMax'), stage: $('vStage'), speed: $('vSpeed'),
  kills: $('vKills'), leaked: $('vLeaked'),
  buildWrap: $('buildWrap'), build: $('vBuild'), buildFill: $('buildFill'),
  slotTitle: $('slotTitle'), slotBody: $('slotBody'), slotNext: $('slotNext'),
};
const stLivesEl = $('stLives');
let prevLivesSeen = 20;      // 命の減りを検えるための前回値 (restart で 20 に戻っても誤発火しない)
let livesHurtUntil = 0;      // 命が赤く光るやむ期限 (performance.now() の ms)

function updateHUD() {
  if (G.phase === 'title' || G.phase === 'intro' || G.phase === 'gameOver' ||
      G.phase === 'stageClear' || G.phase === 'victory') {
    hudEl.classList.add('hidden'); slotsEl.classList.add('hidden'); panelEl.classList.add('hidden');
    return;
  }
  hudEl.classList.remove('hidden'); slotsEl.classList.remove('hidden'); panelEl.classList.remove('hidden');
  // 上の帯: 命 (灯台の印と数)・お金・波/波の数・ステージ・速さ (回 20)
  elV.lives.textContent = G.lives;
  elV.livesMax.textContent = G.livesMax;
  elV.money.textContent = G.money;
  elV.wave.textContent = Math.min(G.wave, G.wavesInStage);
  elV.waveMax.textContent = G.wavesInStage;
  elV.stage.textContent = G.stage;
  elV.speed.textContent = G.speed + '×';
  elV.kills.textContent = G.kills;
  elV.leaked.textContent = G.leaked;
  // 準備の時間の残り (build phase だけ): 数 + 細い帯 (20 秒 → 0 秒)
  if (G.phase === 'build') {
    elV.buildWrap.classList.remove('hidden');
    elV.build.textContent = Math.ceil(G.buildTimer) + ' 秒';
    elV.buildFill.style.width = (Math.max(0, Math.min(1, G.buildTimer / 20)) * 100).toFixed(1) + '%';
  } else {
    elV.buildWrap.classList.add('hidden');
  }
  // 命が減った時、灯台の印と数が赤く光って 0.9 秒かけて戻る (ART: 命の表示が赤く光る・
  // 点滅の決まり: 大きく速く変えない)。灯台の光の leakPulse (0.8 秒) とほぼ同じ長さ。
  const nowMs = performance.now();
  if (G.lives < prevLivesSeen) livesHurtUntil = nowMs + 900;
  prevLivesSeen = G.lives;
  stLivesEl.classList.toggle('hurt', nowMs < livesHurtUntil);
  // 選んだ置き場と塔の情報 (種類・段・強くする値段・売る値段)
  const sel = G.selectedSlot >= 0 ? slots[G.selectedSlot] : null;
  if (!sel) {
    elV.slotTitle.textContent = '置き場: なし';
    elV.slotBody.textContent = 'Tab かクリックで選ぶ';
  } else if (sel.tower) {
    const d = TOWER_DEFS[sel.tower.type];
    const lv = sel.tower.level;
    elV.slotTitle.textContent = `置き場 ${sel.index + 1}: ${d.name}`;
    let html = `段 <b>${lv}</b> / 3`;
    if (lv < 3) {
      const c = d.upCost[lv - 1];
      html += `<br>強くする (U) <span class="${G.money < c ? 'cant' : ''}">${c} 金</span>`;
    } else {
      html += '<br>最大段';
    }
    html += `<br>売る (X) ${sellValue(sel.tower)} 金`;
    elV.slotBody.innerHTML = html;
  } else {
    elV.slotTitle.textContent = `置き場 ${sel.index + 1}: 空`;
    elV.slotBody.textContent = `${G.selectedType} で ${TOWER_DEFS[G.selectedType].name} を置く`;
  }
  // 次の波の予告 (build) / 波の残り (wave)
  let nextInfo = '';
  if (G.phase === 'build') {
    const comp = waveComposition(G.stage, G.wave);
    nextInfo = `次の波: ゼンマイの歩き手 ${comp.walker} 体` +
      (comp.slime ? ` + 雲のスライム ${comp.slime} 体` : '') +
      (comp.bird ? ` + ゼンマイの鳥 ${comp.bird} 羽` : '') +
      (comp.golem ? ` + 石のゴーレム ${comp.golem} 体` : '');
  } else if (G.phase === 'wave') {
    nextInfo = `波 進行中: 残り ${G.toSpawn + enemies.filter(e => e.alive).length} 体`;
  }
  elV.slotNext.textContent = nextInfo;
  elV.slotNext.style.display = nextInfo ? '' : 'none';
  // 塔の板 (回 21): 印・名前・値段・キーは index.html の構造どおり。
  // 毎フレーム行うのは「選んだ種の光るふち」と「お金が足りない塔の暗さ」だけ。
  for (const card of panelCards) {
    const n = Number(card.dataset.type);
    card.classList.toggle('sel', G.selectedType === n);
    card.classList.toggle('dim', G.money < TOWER_DEFS[n].cost);
  }
}

// ---------- カメラ ----------
// 遊ぶ視点は地平線と空の帯が見える角度 (回 3: 空と光)
const cam = { target: new THREE.Vector3(0, 1.5, 3), yaw: -0.25, pitch: 0.55, dist: 46 };
const keys = {};
function updateCamera(dt) {
  const sp = 22 * dt;
  const fwd = new THREE.Vector3(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  const right = new THREE.Vector3(fwd.z, 0, -fwd.x);
  if (keys['w'] || keys['arrowup']) cam.target.addScaledVector(fwd, -sp);
  if (keys['s'] || keys['arrowdown']) cam.target.addScaledVector(fwd, sp);
  if (keys['a'] || keys['arrowleft']) cam.target.addScaledVector(right, -sp);
  if (keys['d'] || keys['arrowright']) cam.target.addScaledVector(right, sp);
  if (keys['q']) cam.yaw += 1.4 * dt;
  if (keys['e']) cam.yaw -= 1.4 * dt;
  cam.target.x = THREE.MathUtils.clamp(cam.target.x, -60, 60);
  cam.target.z = THREE.MathUtils.clamp(cam.target.z, -60, 60);
  if (G.phase === 'title') cam.yaw += 0.045 * dt;
  const cp = Math.cos(cam.pitch), spp = Math.sin(cam.pitch);
  camera.position.set(
    cam.target.x + Math.sin(cam.yaw) * cp * cam.dist,
    cam.target.y + spp * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * cp * cam.dist
  );
  camera.lookAt(cam.target);
}

// ---------- 入力 ----------
window.addEventListener('keydown', e => {
  ensureAudio(); // 回 30: 最初の Enter (かクリック) で音を始める
  const k = e.key.toLowerCase();
  keys[k] = true;
  if (k === 'tab') {
    e.preventDefault();
    if (G.phase === 'build' || G.phase === 'wave') {
      const dir = e.shiftKey ? -1 : 1;
      const n = slots.length;
      G.selectedSlot = G.selectedSlot < 0
        ? (dir > 0 ? 0 : n - 1)
        : (G.selectedSlot + dir + n) % n;
    }
    return;
  }
  if (k === ' ') e.preventDefault();
  if (G.phase === 'title' && (k === 'enter')) { startGame(); return; }
  if (G.phase === 'intro' && k === 'enter') { beginPlay(); return; }
  if (G.phase === 'stageClear' && k === 'enter') { nextStage(); return; }
  if ((G.phase === 'gameOver' || G.phase === 'victory') && k === 'enter') { restart(); return; }
  if (G.phase === 'build' || G.phase === 'wave') {
    if (k >= '1' && k <= '4') {
      const n = Number(k);
      G.selectedType = n;
      if (G.selectedSlot < 0) showMsg('先に Tab で置き場を選ぶ');
      else placeTower(slots[G.selectedSlot], n);
    }
    if ((k === 'n' || k === ' ') && G.phase === 'build') startWave();
    if (k === 'u') {
      if (G.selectedSlot < 0) showMsg('先に Tab で置き場を選ぶ');
      else upgradeTower(slots[G.selectedSlot]);
    }
    if (k === 'x') {
      if (G.selectedSlot < 0) showMsg('先に Tab で置き場を選ぶ');
      else sellTower(slots[G.selectedSlot]);
    }
    if (k === 'f') G.speed = G.speed === 1 ? 2 : 1;
    if (k === 'escape') { G.prevPhase = G.phase; G.phase = 'paused'; $('pause').classList.remove('hidden'); }
  } else if (G.phase === 'paused' && k === 'escape') {
    G.phase = G.prevPhase; $('pause').classList.add('hidden');
  }
});
window.addEventListener('keyup', e => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('wheel', e => {
  cam.dist = THREE.MathUtils.clamp(cam.dist + e.deltaY * 0.03, 18, 90);
}, { passive: true });

// クリック: タイトル/intro/ゲームオーバーでは開始。遊んでいる時は置き場を選ぶ (回 14)。
// RULES: 「置き場を選ぶ: マウスで置き場をクリック」「塔を置く: 1・2・3・4」。
// → 1 回目のクリックは「選ぶ」だけ。もう一度クリックすると選んだ種の塔を置く
//   (マウスだけで置けるように。塔のある置き場のクリックは選ぶだけ)。
const raycaster = new THREE.Raycaster();
renderer.domElement.addEventListener('click', e => {
  ensureAudio(); // 回 30: 最初のクリックで音を始める
  if (G.phase === 'title') { startGame(); return; }
  if (G.phase === 'intro') { beginPlay(); return; }
  if (G.phase === 'stageClear') { nextStage(); return; }
  if (G.phase === 'gameOver' || G.phase === 'victory') { restart(); return; }
  if (G.phase !== 'build' && G.phase !== 'wave') return;
  const mx = (e.clientX / window.innerWidth) * 2 - 1;
  const my = -(e.clientY / window.innerHeight) * 2 + 1;
  raycaster.setFromCamera(new THREE.Vector2(mx, my), camera);
  const hits = raycaster.intersectObjects(slots.map(s => s.pad));
  if (hits.length) {
    const s = slots.find(sl => sl.pad === hits[0].object);
    if (!s) return;
    if (s.index === G.selectedSlot && !s.tower) placeTower(s, G.selectedType);
    else G.selectedSlot = s.index;
  }
});
// 塔の板: クリックで塔の種を選ぶ (選んだ種は光るふち)。選んだ種は空の置き場に 1〜4 か
// もう一度クリックで置ける (RULES: 「塔を置く: 1・2・3・4」「マウスでは画面の塔の板から選ぶ」)。
panelEl.addEventListener('click', e => {
  ensureAudio(); // 回 30: 塔の板のクリックでも音を始める
  const card = e.target.closest('.card');
  if (!card || !card.dataset.type) return;
  G.selectedType = Number(card.dataset.type);
});

// ---------- 波 ----------
// 波の表 (回 22): ステージ × 波の構成をデータ (配列) で持つ。
// 各波の項目:
//   n          … 出す敵の数 (ゴーレムは別に末尾で足す)
//   gap        … 出現間隔 (秒)
//   slimeEvery … N 体ごとに 1 体雲のスライム (周期の終わり i%N==N-1 に出す)
//   birdEvery  … N 羽ごとに 1 羽ゼンマイの鳥 (鳥が優先・スライムは被らない位置)
//   golem      … キューの末尾に足す石のゴーレムの数
// ステージ 1: 前半は歩き手だけ・波 3 からスライム・波 5 から鳥・最後の波に
// 大きなゴーレム 1 体 (RULES)。波 1〜2 の数と間隔は古い手続き式の make と同じ
// (6+4w 体・間隔 0.85-0.05w) なので点検の決まった入力の数字は不変。
// ステージ 2/3 は今は同じ島の並び (道の分岐・置き場の増設は後の回)。
// ステージ 3 のボスの波 (phase 'boss') は後の回でこの表の最後に足す。
const STAGE_WAVES = [
  { waves: [ // ステージ 1: 8 波
    { n: 10, gap: 0.80 },
    { n: 14, gap: 0.75 },
    { n: 18, gap: 0.70, slimeEvery: 5 },
    { n: 22, gap: 0.65, slimeEvery: 5 },
    { n: 26, gap: 0.60, slimeEvery: 5, birdEvery: 4 },
    { n: 30, gap: 0.55, slimeEvery: 5, birdEvery: 4 },
    { n: 34, gap: 0.50, slimeEvery: 5, birdEvery: 4 },
    { n: 38, gap: 0.45, slimeEvery: 5, birdEvery: 4, golem: 1 },
  ] },
  { waves: [ // ステージ 2: 10 波 (鳥が多い)
    { n: 12, gap: 0.75 },
    { n: 16, gap: 0.70 },
    { n: 20, gap: 0.65, slimeEvery: 5 },
    { n: 24, gap: 0.60, slimeEvery: 5, birdEvery: 5 },
    { n: 28, gap: 0.55, slimeEvery: 5, birdEvery: 4 },
    { n: 32, gap: 0.50, slimeEvery: 5, birdEvery: 4 },
    { n: 36, gap: 0.50, slimeEvery: 4, birdEvery: 4 },
    { n: 40, gap: 0.45, slimeEvery: 4, birdEvery: 4 },
    { n: 44, gap: 0.45, slimeEvery: 4, birdEvery: 3 },
    { n: 48, gap: 0.40, slimeEvery: 4, birdEvery: 3, golem: 1 },
  ] },
  { waves: [ // ステージ 3: 10 波 (最後の波はゴーレム 2 体・ボスの波は後の回)
    { n: 16, gap: 0.70 },
    { n: 20, gap: 0.65, slimeEvery: 5 },
    { n: 24, gap: 0.60, slimeEvery: 5, birdEvery: 4 },
    { n: 28, gap: 0.55, slimeEvery: 5, birdEvery: 4 },
    { n: 32, gap: 0.50, slimeEvery: 4, birdEvery: 4 },
    { n: 36, gap: 0.50, slimeEvery: 4, birdEvery: 3 },
    { n: 40, gap: 0.45, slimeEvery: 4, birdEvery: 3 },
    { n: 44, gap: 0.45, slimeEvery: 4, birdEvery: 3 },
    { n: 48, gap: 0.40, slimeEvery: 4, birdEvery: 3 },
    { n: 52, gap: 0.40, slimeEvery: 4, birdEvery: 3, golem: 2 },
  ] },
];
function waveDef(stage, wave) {
  const s = STAGE_WAVES[stage - 1];
  return s ? (s.waves[wave - 1] || null) : null;
}
// 出現キュー (HUD の予告と startWave の実質が同じ関数を通る — 回 4/15 の做法)
function waveQueue(stage, wave) {
  const def = waveDef(stage, wave);
  if (!def) return ['walker'];
  const q = [];
  for (let i = 0; i < def.n; i++) {
    if (def.birdEvery && i % def.birdEvery === def.birdEvery - 1) q.push('bird');
    else if (def.slimeEvery && i % def.slimeEvery === def.slimeEvery - 1) q.push('slime');
    else q.push('walker');
  }
  for (let g = 0; g < (def.golem || 0); g++) q.push('golem'); // 末尾 = 最後に来る
  return q;
}
function waveSpawnGap(stage, wave) {
  const def = waveDef(stage, wave);
  return def ? def.gap : 0.8;
}
function waveComposition(stage, wave) {
  const c = { walker: 0, bird: 0, slime: 0, golem: 0 };
  for (const k of waveQueue(stage, wave)) c[k]++;
  return c;
}

function startWave() {
  G.phase = 'wave';
  G.spawnGap = waveSpawnGap(G.stage, G.wave);
  G.spawnTimer = 0;
  // 出現キュー (waveQueue と同じ做法 — 予告と実質の数が一致する)
  G.spawnQueue.length = 0;
  for (const k of waveQueue(G.stage, G.wave)) G.spawnQueue.push(k);
  G.toSpawn = G.spawnQueue.length; // 最後の波は n よりゴーレムぶん多い
  showMsg(`波 ${G.wave} — 雲の門から群れが出た`);
  sfx('wave'); // 回 30: 波の始めの音
}
function endWave() {
  const bonus = 15 + G.wave * 5;
  G.money += bonus;
  // お金が増える → 灯台のまわりに小さな光の印 (回 26)
  _v1.set(lighthouse.position.x, lighthouse.position.y + 2.4, lighthouse.position.z);
  addMoneyGlint(_v1, 3);
  if (G.wave >= G.wavesInStage) { stageClear(); return; } // ステージの終わりの表示 (回 22)
  G.wave++;
  G.phase = 'build';
  G.buildTimer = 20;
  showMsg(`波をやりぬけた (+${bonus} 金)`);
}

// ---------- ステージの終わり (回 22) ----------
// 最後の波をやりぬけたら phase 'stageClear' → Enter (かクリック) で次のステージ。
// 塔・お金・命は次のステージに持ち越す (置き場と塔はそのまま)。
function clearTransient() {
  // 空中の弾と破片・効果は次のステージに持ち越さない (凍って見えないように)
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  resetDebris();
  clearCloudPuffs();
  clearGlints();
  for (const fx of effects) scene.remove(fx.mesh);
  effects.length = 0;
  clearSparks();
}
function stageClear() {
  G.phase = 'stageClear';
  clearTransient();
  $('clearTitle').textContent = `ステージ ${G.stage} やりぬけた`;
  $('clearStats').innerHTML =
    `波: ${G.wavesInStage} / ${G.wavesInStage}<br>倒した数: ${G.kills}<br>残りの命: ${G.lives} / ${G.livesMax}`;
  $('clearHint').textContent = G.stage < STAGE_WAVES.length
    ? 'Enter か クリックで 次のステージへ'
    : 'Enter か クリックで 結末へ'; // 今のところ最後のステージ (ボスの波は後の回)
  $('clear').classList.remove('hidden');
}
function nextStage() {
  $('clear').classList.add('hidden');
  if (G.stage < STAGE_WAVES.length) {
    G.stage++;
    G.wave = 1;
    G.wavesInStage = STAGE_WAVES[G.stage - 1].waves.length;
    showIntro(); // ステージの始めの表示 (ステージの名前・波の数)
  } else {
    victory(); // 今のところ最後のステージ = 勝ち (ボスの波は後の回で足す)
  }
}
function victory() {
  G.phase = 'victory';
  sfx('victory'); // 回 30: 勝ちの音
  const t = ((performance.now() - G.startTime) / 1000).toFixed(0);
  $('overTitle').textContent = '灯台の光は消えなかった';
  $('overStats').innerHTML =
    `すべてのステージをやりぬけた<br>倒した数: ${G.kills}<br>残りの命: ${G.lives} / ${G.livesMax}<br>かかった時間: ${t} 秒`;
  $('over').classList.remove('hidden');
}

// ---------- 開始・やり直し ----------
function showIntro() {
  $('introTitle').textContent = `ステージ ${G.stage}`;
  $('introSub').textContent = `雲間の灯台・波 ${G.wavesInStage}`;
  $('intro').classList.remove('hidden');
  G.phase = 'intro';
}
function startGame() {
  $('title').classList.add('hidden');
  G.startTime = performance.now();
  showIntro();
}
function beginPlay() {
  $('intro').classList.add('hidden');
  G.phase = 'build';
  G.buildTimer = 20;
  showMsg('準備の時間 — 塔を置いて N で波を呼ぶ', 3);
}
function restart() {
  // 塔と敵と弾を消す
  for (const t of towers) scene.remove(t.group);
  towers.length = 0;
  for (const s of slots) s.tower = null;
  enemies.length = 0;
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  resetDebris();
  clearCloudPuffs();
  clearGlints();
  for (const fx of effects) scene.remove(fx.mesh);
  effects.length = 0;
  clearSparks();
  for (const mz of muzzles) { mz.life = 0; mz.mesh.visible = false; mz.mesh.material.opacity = 0; }
  for (const s of smokes) { s.life = 0; s.sprite.visible = false; s.sprite.material.opacity = 0; }
  Object.assign(G, {
    phase: 'build', stage: 1, wave: 1, wavesInStage: STAGE_WAVES[0].waves.length,
    lives: 20, money: 150, kills: 0, leaked: 0,
    speed: 1, timeSec: 0, buildTimer: 20, toSpawn: 0, spawnTimer: 0, spawnGap: 0.8,
    selectedSlot: -1, selectedType: 1, invincible: false,
  });
  G.spawnQueue.length = 0;
  leakPulse = 0; lastLeakMsgAt = -9;
  kindsSeen.length = 0; // やり直しでは敵の種類も最初から
  msgEl.classList.remove('show'); msgTimer = 0;
  G.startTime = performance.now();
  $('over').classList.add('hidden');
  $('clear').classList.add('hidden');
  showIntro();
}
function gameOver() {
  G.phase = 'gameOver';
  sfx('lose'); // 回 30: 負けの音
  // 飛んでいる弾は消して数も 0 に ( getState().projectiles が実体と一致するように)
  for (const p of projectiles) scene.remove(p.mesh);
  projectiles.length = 0;
  const t = ((performance.now() - G.startTime) / 1000).toFixed(0);
  $('overTitle').textContent = '灯台の光が消えた';
  $('overStats').innerHTML =
    `倒した数: ${G.kills}<br>漏らした数: ${G.leaked}<br>かかった時間: ${t} 秒`;
  $('over').classList.remove('hidden');
}

// ---------- 更新 ----------
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3();
const _boltPrev = new THREE.Vector3(); // 回 28: 弾の前の位置 (swept 当たり検出用)
const _s1 = new THREE.Vector3(), _s2 = new THREE.Vector3();
// 回 28: 点 p から線分 a→b までの最短距離 (swept 当たり検出用)
function segPointDist(a, b, p) {
  _s1.subVectors(b, a); // 線分の向きと長さ
  const len2 = _s1.lengthSq();
  let t = len2 > 0 ? _s2.subVectors(p, a).dot(_s1) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  _s2.copy(a).addScaledVector(_s1, t); // 線分上の最寄り点
  return _s2.distanceTo(p);
}
const _dummy = new THREE.Object3D();
const _qy = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _q = new THREE.Quaternion();
const _YAX = new THREE.Vector3(0, 1, 0), _ZAX = new THREE.Vector3(0, 0, 1), _XAX = new THREE.Vector3(1, 0, 0);
const _frustum = new THREE.Frustum();
const _projM = new THREE.Matrix4();
const _tint = new THREE.Color();
const _tc = new THREE.Color(); // スライムの粒ごとの色 (基本色 × 被弾/霜の tint)
const _barX = new THREE.Vector3(); // 体力の帯のカメラの右方向 (左端から減らすため)

function updateGame(dt) {
  G.timeSec += dt;

  // 準備 → 波
  if (G.phase === 'build') {
    G.buildTimer -= dt;
    if (G.buildTimer <= 0) startWave();
  }
  // 出現
  if (G.phase === 'wave' && G.toSpawn > 0) {
    G.spawnTimer -= dt;
    if (G.spawnTimer <= 0) {
      spawnEnemy(0, G.spawnQueue.length ? G.spawnQueue.shift() : 'walker');
      G.toSpawn--;
      G.spawnTimer = G.spawnGap;
    }
  }

  // 敵の動き
  let aliveCount = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.slow > 0) {
      e.slow -= dt;
      // 霜の印: 遅くなった敵から青白い霧の粒がパラパラと立ちのぼる (raw 色・光らない)
      e.frostT -= dt;
      if (e.frostT <= 0) {
        e.frostT = 0.2 + Math.random() * 0.12;
        enemyPosAt(e, _v1);
        _v1.y += 0.3 + Math.random() * 0.55;
        spawnSparks(_v1, 1, { color: 0xbcd2ee, speed: 0.3, life: 0.55, grav: 0.25, up: 0.12, raw: true });
      }
    }
    e.keyPhase += dt * 7 * (e.slow > 0 ? SLOW_FACTOR : 1); // ゼンマイの鍵も遅くなるとゆっくり回る
    if (e.kind === 'slime') e.hopPhase += dt * SLIME_HOP_RATE * (e.slow > 0 ? SLOW_FACTOR : 1);
    // スライムは跳ねて進む: 空中で進み、地面で止まる (係数の平均 ~1.0 → 平均速さは e.speed のまま)
    const hopMul = e.kind === 'slime' ? 0.56 + 1.38 * slimeAir(e) : 1;
    e.dist += e.speed * (e.slow > 0 ? SLOW_FACTOR : 1) * hopMul * dt;
    if (e.dist >= enemyTrackLen(e)) {
      // 灯台に着いた敵は消える。命は種類ごとに減る (ふつう 1・大きい敵 3)
      e.alive = false;
      G.leaked++;
      const def = ENEMY_DEFS[e.kind] || ENEMY_DEFS.walker;
      if (!G.invincible) { G.lives -= def.leakCost; sfx('leak'); } // 回 30: 命が減る音
      leakPulse = 1;
      if (G.timeSec - lastLeakMsgAt > 1.2) {
        lastLeakMsgAt = G.timeSec;
        showMsg(`${def.name} が灯台に着いた — 命 -${def.leakCost}`);
      }
      if (G.lives <= 0) { G.lives = 0; gameOver(); return; }
      continue;
    }
    aliveCount++;
  }
  // 波の終了判定
  if (G.phase === 'wave' && G.toSpawn === 0 && aliveCount === 0) endWave();

  // 塔の撃ち方
  for (const t of towers) {
    if (t.spin) t.spin.rotation.y += dt * 1.6;
    if (t.ringSpin) t.ringSpin.rotation.y += dt * 2.4;
    if (t.shards) t.shards.rotation.y += dt * 1.1; // 霜の破片が回る (回 19)
    if (t.flag) t.flag.rotation.y = Math.sin(G.timeSec * 2.7 + t.slot.index * 2.1) * 0.5; // 帆布の旗がたなびく
    // 撃つ時の反り (回 19): 減衰させて掛ける
    if (t.recoil > 0) t.recoil = Math.max(0, t.recoil - dt * 3.4);
    applyTowerRecoil(t);
    if (t.bobMesh) t.bobMesh.position.y = t.bobY + Math.sin(G.timeSec * 2.1 + t.slot.index * 1.7) * 0.07;
    // 3 段の光の輪: 回って光る (脈動はゆっくり・很小的な光なので点滅の決まりにはかからない)
    if (t.halo) {
      t.halo.rotation.y += dt * 1.6;
      if (t.levelMat) t.levelMat.emissiveIntensity = 2.4 + Math.sin(G.timeSec * 3 + t.slot.index * 1.3) * 0.5;
    }
    t.cooldown -= dt;
    if (t.cooldown > 0) continue;
    const def = TOWER_DEFS[t.type];
    const st = towerStats(t); // 段ごとの育った数値 (範囲・強さ・撃つ速さ)
    const tp = t.group.position;
    let best = null, bestD = Infinity;
    for (const e of enemies) {
      if (!e.alive) continue;
      if (def.groundOnly && isFlying(e.kind)) continue; // 爆ぜる塔は空の敵を撃てない
      enemyPosAt(e, _v1);
      const d = _v1.distanceTo(tp);
      if (d <= st.range && d < bestD) { best = e; bestD = d; }
    }
    if (t.type === 3) {
      // 霜つ切塔: 範囲内の全員に霧の輪 (遅くする + 小さい傷)
      if (t.aimMesh && best) {
        // 狙いの羽根が最も近い敵へ回る (回 19)
        enemyAim(best, _v1);
        t.aimMesh.rotation.y = Math.atan2(_v1.x - tp.x, _v1.z - tp.z);
      }
      let any = false;
      for (const e of enemies) {
        if (!e.alive) continue;
        enemyPosAt(e, _v1);
        if (_v1.distanceTo(tp) > st.range) continue;
        any = true;
        e.slow = Math.max(e.slow, st.slowTime);
        e.hp -= st.dmg;
        e.flash = Math.max(e.flash, 0.45); // 霜でも少し光る (稲妻より弱く)
        if (e.hp <= 0) killEnemy(e);
      }
      if (any) {
        t.cooldown = st.rate;
        t.recoil = 1; // 水晶が膨らむ (反り・回 19)
        addFrostRing(tp, st.range);
        _v2.set(tp.x, tp.y + 1.62, tp.z);
        addMuzzle(_v2, 0xbcd2ee, 1.5, 0.25); // 霜の水晶が光る
        sfx('fire3'); // 回 30: 霜つ切塔の撃つ音
      }
      continue;
    }
    if (!best) continue;
    enemyAim(best, _v1);
    if (t.head) t.head.rotation.y = Math.atan2(_v1.x - tp.x, _v1.z - tp.z);
    if (t.type === 1) {
      // 火媒塔: ホーミングの bolt
      t.cooldown = st.rate;
      t.recoil = 1; // 筒が反る (回 19)
      if (projectiles.length < 120) {
        const m = new THREE.Mesh(boltGeo, boltMat);
        _v2.set(tp.x, tp.y + 1.6, tp.z);
        m.position.copy(_v2);
        scene.add(m);
        const vel = _v3.copy(_v1).sub(_v2).normalize().multiplyScalar(26);
        projectiles.push({ mesh: m, target: best, vel: vel.clone(), life: 1.5, dmg: st.dmg });
        addMuzzle(_v2, C.gold, 1.0, 0.12); // 筒の口の光
      }
      sfx('fire1'); // 回 30: 火媒塔の撃つ音
    } else if (t.type === 2) {
      // 花火塔: 壺を弧を描いて投げる (着弾の周りで爆ぜる・地上のみ)
      t.cooldown = st.rate;
      t.recoil = 1; // 腕が蹴り上がる (回 19)
      if (projectiles.length < 120) {
        const m = new THREE.Mesh(potGeo, ceramicMat);
        _v2.set(tp.x, tp.y + 1.3, tp.z);
        m.position.copy(_v2);
        scene.add(m);
        const T = 0.85;
        const vel = _v3.copy(_v1).sub(_v2).divideScalar(T);
        vel.y += 0.5 * POT_GRAV * T;
        projectiles.push({ mesh: m, target: null, vel: vel.clone(), life: 2.5, dmg: st.dmg, splash: st.splash, pot: true, grav: POT_GRAV, floorY: 0.95 });
        addMuzzle(_v2, C.gold, 1.2, 0.14); // 壺の口の光
      }
      sfx('fire2'); // 回 30: 花火塔の撃つ音
    } else if (t.type === 4) {
      // 稲妻塔: 近くの敵から次々に跳ねる
      t.cooldown = st.rate;
      t.recoil = 1; // 環が締まる (回 19)
      const pts = [_v2.set(tp.x, tp.y + 1.95, tp.z).clone()];
      const hitSet = new Set();
      let cur = best;
      let dmg = st.dmg;
      while (cur && pts.length <= st.jumps + 1) {
        enemyAim(cur, _v1);
        pts.push(_v1.clone());
        hitSet.add(cur);
        cur.hp -= dmg * (isHard(cur.kind) ? HARD_BONUS : 1); // 硬い敵 (ゴーレム) に強い
        cur.flash = 1; // 当たった敵が少し光る
        if (cur.hp <= 0) killEnemy(cur);
        dmg *= 0.75;
        let nx = null, nd = Infinity;
        for (const e of enemies) {
          if (!e.alive || hitSet.has(e)) continue;
          enemyPosAt(e, _v2);
          const d = _v2.distanceTo(_v1);
          if (d <= st.jumpRange && d < nd) { nx = e; nd = d; }
        }
        cur = nx;
      }
      addBolt(pts);
      addMuzzle(pts[0], 0xffe9c4, 1.1, 0.16); // 環の口の光
      for (let k = 1; k < pts.length; k++) {
        spawnSparks(pts[k], 3, { color: 0xffe9c4, speed: 2.5, life: 0.25, grav: 4, up: 0.5 });
      }
      sfx('fire4'); // 回 30: 稲妻塔の撃つ音
    }
  }

  // 弾の動き
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    if (p.pot) {
      // 壺: 放物線を描いて落ちる
      p.vel.y -= p.grav * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      p.mesh.rotation.x += dt * 5;
      spawnSparks(p.mesh.position, 1, { color: C.gold, speed: 0.25, life: 0.3, grav: 0.4, up: 0 }); // 軌跡
      if (p.mesh.position.y <= p.floorY || p.life <= 0) {
        // 回 28: 2 倍速だと壺が 1 フレームで地面を突き抜けることがある。
        // 爆ぜの中心を地面にクランプする (スプラッシュが地面の下に沈まないように)。
        if (p.mesh.position.y < p.floorY) p.mesh.position.y = p.floorY;
        explodePot(p);
        scene.remove(p.mesh);
        projectiles.splice(i, 1);
      }
      continue;
    }
    if (p.target && p.target.alive) {
      enemyAim(p.target, _v1);
      const want = _v3.copy(_v1).sub(p.mesh.position).normalize().multiplyScalar(26);
      p.vel.lerp(want, Math.min(1, dt * 8));
    }
    _boltPrev.copy(p.mesh.position); // 回 28: 前の位置 (swept 当たり検出用)
    p.mesh.position.addScaledVector(p.vel, dt);
    spawnSparks(p.mesh.position, 1, { color: C.gold, speed: 0.25, life: 0.3, grav: 0.4, up: 0 }); // 軌跡
    let hit = false;
    if (p.target && p.target.alive) {
      enemyAim(p.target, _v1);
      // 回 28: swept 当たり検出。2 倍速だと 1 フレームの移動が最大 ~5.2 単位になり、
      // 点の検査 (distance < 0.5) だと bolt が敵を突き抜いて当たりが抜けることがある。
      // 敵から線分 (前の位置 → 今の位置) までの最短距離で検査する。
      if (segPointDist(_boltPrev, p.mesh.position, _v1) < 0.5) {
        // 硬い敵 (ゴーレム): 岩の装甲 (fastArmor) が速く撃つ塔の傷を減らす
        const tdef = ENEMY_DEFS[p.target.kind];
        const armor = tdef && tdef.fastArmor ? tdef.fastArmor : 1;
        p.target.hp -= p.dmg * armor;
        p.target.flash = 1; // 当たった敵が少し光る
        spawnSparks(p.mesh.position, 7, { color: 0xffe9c4, speed: 3.2, life: 0.3, grav: 7, up: 1 }); // 火花
        if (armor < 1) {
          // 装甲ではじかれた光 (青白い・光らない) — 「速く撃っても傷が浅い」が分かる
          spawnSparks(p.mesh.position, 3, { color: 0x9fb4d8, speed: 1.6, life: 0.3, grav: 5, up: 0.5, raw: true });
        }
        hit = true;
        if (p.target.hp <= 0) killEnemy(p.target);
        sfx('hit'); // 回 30: bolt が当たる音
      }
    }
    if (hit || p.life <= 0) {
      scene.remove(p.mesh);
      projectiles.splice(i, 1);
    }
  }

  // 口の光と火花の粒と煙と破片と雲の粒とお金の光の印
  updateMuzzles(dt);
  updateSparks(dt);
  updateSmoke(dt);
  updateDebris(dt, G.timeSec);
  updateCloudPuffs(dt);
  updateGlints(dt);

  // 効果 (爆ぜの光・霜の輪・稲妻): 明るくしてゆっくり戻す
  for (let i = effects.length - 1; i >= 0; i--) {
    const fx = effects[i];
    fx.life -= dt;
    if (fx.life <= 0) {
      scene.remove(fx.mesh);
      fx.mesh.material.dispose();
      if (fx.kind === 'bolt') fx.mesh.geometry.dispose();
      effects.splice(i, 1);
      continue;
    }
    const u = 1 - fx.life / fx.maxLife; // 0..1
    let env;
    if (fx.kind === 'flash') env = Math.min(1, u / 0.33) * (1 - Math.max(0, u - 0.33) / 0.67);
    else if (fx.kind === 'ring') env = Math.min(1, u / 0.15) * (1 - Math.max(0, u - 0.15) / 0.85);
    else if (fx.kind === 'bolt') env = Math.min(1, u / 0.4) * (1 - Math.max(0, u - 0.4) / 0.6); // 雷: 0.3 秒 (0.4×0.75) で明るくなり、0.45 秒かけて戻る
    else if (fx.kind === 'pillar') env = Math.min(1, u / 0.33) * (1 - Math.max(0, u - 0.33) / 0.67); // 光の柱: 0.33 秒かけて明るく、0.67 秒かけて戻る
    else env = Math.min(1, u / 0.12) * (1 - Math.max(0, u - 0.12) / 0.88); // blast
    fx.mesh.material.opacity = fx.baseOpacity * Math.max(0, env);
    if (fx.kind === 'flash') fx.mesh.scale.setScalar(fx.scale * (0.35 + 0.65 * u));
    else if (fx.kind === 'ring') fx.mesh.scale.setScalar(0.25 + u * fx.scale);
    else if (fx.kind === 'blast') fx.mesh.scale.setScalar(fx.scale * (0.15 + 0.85 * u)); // 着弾半径まで広がる
    else if (fx.kind === 'pillar') fx.mesh.scale.set(0.7 + 0.4 * u, 0.85 + 0.35 * u, 0.7 + 0.4 * u); // 少し伸びて消える
  }

  // 敵の InstancedMesh 更新 (当たった直後は少し明るく光る = instanceColor)
  // 歩き手 → walkerBody / 鳥 → birdBody + 羽 2 枚。ゼンマイの鍵は walkerKey を
  // 使い回す (鳥の鍵は小さくして描く・draw call +0)。
  if (!walkerBody.instanceColor) {
    const w = new THREE.Color(1, 1, 1);
    for (let i = 0; i < ENEMY_CAP; i++) walkerBody.setColorAt(i, w);
  }
  if (!birdBody.instanceColor) {
    const w = new THREE.Color(1, 1, 1);
    for (let i = 0; i < ENEMY_CAP; i++) birdBody.setColorAt(i, w);
  }
  if (!slimeBlob.instanceColor) {
    const w = new THREE.Color(1, 1, 1);
    for (let i = 0; i < slimeBlob.instanceMatrix.count; i++) slimeBlob.setColorAt(i, w);
  }
  if (!golemBody.instanceColor) {
    const w = new THREE.Color(1, 1, 1);
    for (let i = 0; i < ENEMY_CAP; i++) {
      golemBody.setColorAt(i, w);
      golemLegL.setColorAt(i, w);
      golemLegR.setColorAt(i, w);
    }
  }
  let bi = 0, gi = 0, ki = 0, si = 0, pi = 0, hi = 0; // 歩き手 / 鳥 / 鍵 / スライムの粒 / pin / ゴーレム (体力の帯含む) のインスタンス番号
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 4.5); // 約 0.22 秒で戻る
    const f = e.flash;
    // 霜の印: 遅くなっている間、身体が青白い霜の色に寄る (最後の 0.5 秒で抜ける)
    const sf = e.slow > 0 ? Math.min(1, e.slow / 0.5) : 0;
    _tint.setRGB(
      1 - 0.22 * sf + f * 1.6,
      1 + 0.02 * sf + f * 1.05,
      1 + 0.30 * sf + f * 0.45); // 霜 = 冷たい青・被弾 = 金色に寄って明るく
    if (isFlying(e.kind)) {
      // ゼンマイの鳥: 羽をばたばたさせる (遅くなるとゆっくり) + 小さな上下の揺れと倾き
      e.flapPhase += dt * (e.slow > 0 ? 5.0 : 9.0);
      enemyPosAt(e, _v1);
      aerialDirAt(e.dist, _v2);
      const yaw = Math.atan2(_v2.x, _v2.z);
      const flap = Math.sin(e.flapPhase) * 0.85;
      const cy = Math.cos(yaw), sy = Math.sin(yaw);
      _dummy.position.copy(_v1);
      _dummy.rotation.set(Math.sin(e.flapPhase * 2) * 0.05, yaw, Math.sin(e.flapPhase) * 0.12);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      birdBody.setMatrixAt(gi, _dummy.matrix);
      birdBody.setColorAt(gi, _tint);
      // 羽: 肩のまわりに回す (右 +flap / 左 -flap・铎の板は羽について動く)
      _qy.setFromAxisAngle(_YAX, yaw);
      _dummy.position.set(_v1.x + 0.18 * cy + 0.02 * sy, _v1.y + 0.10, _v1.z - 0.18 * sy + 0.02 * cy);
      _qs.setFromAxisAngle(_ZAX, flap);
      _dummy.quaternion.copy(_qy).multiply(_qs);
      _dummy.updateMatrix();
      birdWingR.setMatrixAt(gi, _dummy.matrix);
      _dummy.position.set(_v1.x - 0.18 * cy + 0.02 * sy, _v1.y + 0.10, _v1.z + 0.18 * sy + 0.02 * cy);
      _qs.setFromAxisAngle(_ZAX, -flap);
      _dummy.quaternion.copy(_qy).multiply(_qs);
      _dummy.updateMatrix();
      birdWingL.setMatrixAt(gi, _dummy.matrix);
      // ゼンマイの鍵 (小さい・歩き手の鍵の部品を使い回す・背中で回る)
      // 回 18: 鍵は -Z 向きに直したので、尾びれの後ろに出すように下げる
      _dummy.position.set(_v1.x - 0.62 * sy, _v1.y + 0.28, _v1.z - 0.62 * cy);
      _qs.setFromAxisAngle(_ZAX, e.keyPhase + e.seed);
      _dummy.quaternion.copy(_qy).multiply(_qs);
      _dummy.scale.setScalar(0.55);
      _dummy.updateMatrix();
      walkerKey.setMatrixAt(ki, _dummy.matrix);
      gi++; ki++;
      continue;
    }
    if (e.kind === 'slime') {
      // 雲のスライム: 雲の粒 (大小の球) の集まり + 很小的な brass の光る pin (顔なし)。
      // 跳ねて進む: 地面でつぶれ・空中で少し伸びる (粒ごとにインスタンス 1 個)。
      enemyPosAt(e, _v1); // 跳ねの高さを含む
      pathDirAt(e.dist, _v2);
      const yaw = Math.atan2(_v2.x, _v2.z);
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const air = slimeAir(e);
      const grounded = Math.max(0, -Math.sin(e.hopPhase)); // 地面でつぶれる量
      const sc = e.small ? 0.62 : 1;
      const fy = (1 - 0.26 * grounded + 0.09 * air) * sc;  // 縦
      const fxz = (1 + 0.18 * grounded - 0.05 * air) * sc; // 横 (つぶれると広がる)
      for (let b = 0; b < e.blobs.length; b++) {
        const bl = e.blobs[b];
        _dummy.position.set(
          _v1.x + (bl.x * cyw + bl.z * syw) * fxz,
          _v1.y + bl.y * fy,
          _v1.z + (-bl.x * syw + bl.z * cyw) * fxz);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.set(bl.r * fxz, bl.r * fy, bl.r * fxz);
        _dummy.updateMatrix();
        slimeBlob.setMatrixAt(si, _dummy.matrix);
        _tc.copy(e.blobCols[b]).multiply(_tint); // 被弾の金色・霜の青を粒に掛ける
        slimeBlob.setColorAt(si, _tc);
        si++;
      }
      // pin: 中の大きな粒の表面に很小的な brass の光る印 (ART: ごく小さな印だけ)
      const b0 = e.blobs[0];
      const pz = b0.r * fxz + 0.02;
      _dummy.position.set(_v1.x + pz * syw, _v1.y + b0.y * fy, _v1.z + pz * cyw);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(sc);
      _dummy.updateMatrix();
      slimePin.setMatrixAt(pi, _dummy.matrix);
      pi++;
      continue;
    }
    if (e.kind === 'golem') {
      // 石のゴーレム: 重く歩く — ゆっくり大きな歩み・身体が重く揺れる・足音を踏む所から粉尘。
      // 頭の上に体力の帯 (gold の詰め物・右へ減る)。
      pathPosAt(e.dist, _v1);
      pathDirAt(e.dist, _v2);
      const yaw = Math.atan2(_v2.x, _v2.z);
      const cyw = Math.cos(yaw), syw = Math.sin(yaw);
      const ph = e.dist * 1.9 + e.seed; // 歩みの周期 (歩き手の 2.6 よりゆっくり = 重い)
      const bob = Math.abs(Math.sin(ph)) * 0.09; // 重く上下する
      // 足の粉尘 (半周期ごとに、踏み下ろした方の足から)
      const step = Math.floor(ph / Math.PI);
      if (e.lastStep === undefined) e.lastStep = step;
      if (step !== e.lastStep) {
        e.lastStep = step;
        const lx = (step % 2 === 0) ? 0.26 : -0.26;
        _v3.set(_v1.x + lx * cyw + 0.05 * syw, _v1.y + 0.1, _v1.z - lx * syw + 0.05 * cyw);
        spawnSparks(_v3, 2, { color: 0x8fa3c8, speed: 0.7, life: 0.45, grav: 1.6, up: 0.3, raw: true });
      }
      // 身体 (重く上下 + かすかな-roll と前傾)
      _dummy.position.set(_v1.x, _v1.y + bob, _v1.z);
      _dummy.rotation.set(0.07, yaw, Math.sin(ph) * 0.05);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      golemBody.setMatrixAt(hi, _dummy.matrix);
      golemBody.setColorAt(hi, _tint);
      // 脚: 腰のまわりに振る (右 + / 左 −・重くゆっくり)
      _qy.setFromAxisAngle(_YAX, yaw);
      const swing = Math.sin(ph) * 0.5;
      _dummy.rotation.set(0, 0, 0);
      _dummy.position.set(_v1.x + 0.26 * cyw, _v1.y + 0.80 + bob, _v1.z - 0.26 * syw);
      _qs.setFromAxisAngle(_XAX, swing);
      _dummy.quaternion.copy(_qy).multiply(_qs);
      _dummy.updateMatrix();
      golemLegR.setMatrixAt(hi, _dummy.matrix);
      golemLegR.setColorAt(hi, _tint);
      _dummy.position.set(_v1.x - 0.26 * cyw, _v1.y + 0.80 + bob, _v1.z + 0.26 * syw);
      _qs.setFromAxisAngle(_XAX, -swing);
      _dummy.quaternion.copy(_qy).multiply(_qs);
      _dummy.updateMatrix();
      golemLegL.setMatrixAt(hi, _dummy.matrix);
      golemLegL.setColorAt(hi, _tint);
      // 頭上の体力の帯 (カメラの方を向ける・詰め物は左端をカメラの右方向に 0.715 だけ戻す)
      _barX.set(1, 0, 0).applyQuaternion(camera.quaternion);
      _dummy.quaternion.copy(camera.quaternion);
      _dummy.position.set(_v1.x, _v1.y + 2.62, _v1.z);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      golemBarBg.setMatrixAt(hi, _dummy.matrix);
      _dummy.position.set(
        _v1.x - 0.715 * _barX.x,
        _v1.y + 2.62 - 0.715 * _barX.y,
        _v1.z - 0.715 * _barX.z);
      _dummy.scale.set(Math.max(0, e.hp / e.maxHp), 1, 1);
      _dummy.updateMatrix();
      golemBarFill.setMatrixAt(hi, _dummy.matrix);
      hi++;
      continue;
    }
    // ゼンマイの歩き手 (従来どおり)
    pathPosAt(e.dist, _v1);
    pathDirAt(e.dist, _v2);
    const yaw = Math.atan2(_v2.x, _v2.z);
    const bob = Math.abs(Math.sin(e.dist * 2.6 + e.seed)) * 0.07;
    _dummy.position.set(_v1.x, _v1.y + bob, _v1.z);
    _dummy.rotation.set(Math.sin(e.dist * 2.6 + e.seed) * 0.06, yaw, 0);
    _dummy.scale.setScalar(1);
    _dummy.updateMatrix();
    walkerBody.setMatrixAt(bi, _dummy.matrix);
    walkerBody.setColorAt(bi, _tint);
    // ゼンマイの鍵: 背中に、回す
    _qy.setFromAxisAngle(_YAX, yaw);
    _qs.setFromAxisAngle(_ZAX, e.keyPhase + e.seed); // 鍵の回転も遅くなるとゆっくりになる
    _q.copy(_qy).multiply(_qs);
    const ox = -0.42 * Math.sin(yaw), oz = -0.42 * Math.cos(yaw);
    _dummy.position.set(_v1.x + ox, _v1.y + 0.66 + bob, _v1.z + oz);
    _dummy.quaternion.copy(_q);
    _dummy.updateMatrix();
    walkerKey.setMatrixAt(ki, _dummy.matrix);
    bi++; ki++;
  }
  walkerBody.count = bi;
  birdBody.count = gi;
  birdWingL.count = gi;
  birdWingR.count = gi;
  walkerKey.count = ki;
  slimeBlob.count = si;
  slimePin.count = pi;
  golemBody.count = hi;
  golemLegL.count = hi;
  golemLegR.count = hi;
  golemBarBg.count = hi;
  golemBarFill.count = hi;
  walkerBody.instanceMatrix.needsUpdate = true;
  walkerKey.instanceMatrix.needsUpdate = true;
  birdBody.instanceMatrix.needsUpdate = true;
  birdWingL.instanceMatrix.needsUpdate = true;
  birdWingR.instanceMatrix.needsUpdate = true;
  slimeBlob.instanceMatrix.needsUpdate = true;
  slimePin.instanceMatrix.needsUpdate = true;
  golemBody.instanceMatrix.needsUpdate = true;
  golemLegL.instanceMatrix.needsUpdate = true;
  golemLegR.instanceMatrix.needsUpdate = true;
  golemBarBg.instanceMatrix.needsUpdate = true;
  golemBarFill.instanceMatrix.needsUpdate = true;
  if (walkerBody.instanceColor) walkerBody.instanceColor.needsUpdate = true;
  if (birdBody.instanceColor) birdBody.instanceColor.needsUpdate = true;
  if (slimeBlob.instanceColor) slimeBlob.instanceColor.needsUpdate = true;
  if (golemBody.instanceColor) {
    golemBody.instanceColor.needsUpdate = true;
    golemLegL.instanceColor.needsUpdate = true;
    golemLegR.instanceColor.needsUpdate = true;
  }

  // 死んだ敵を掃除
  if (enemies.length > 400) {
    for (let i = enemies.length - 1; i >= 0; i--) if (!enemies[i].alive) enemies.splice(i, 1);
  }
}

// 選んだ塔の届く範囲の輪 (地面に出す・回 14)。金 1 組の使い回し mesh (draw call +2・塔を選ぶ時だけ見える)。
const rangeRing = new THREE.Group();
{
  const outline = new THREE.Mesh(new THREE.RingGeometry(0.965, 1.0, 72),
    new THREE.MeshBasicMaterial({
      color: C.gold, transparent: true, opacity: 0.5,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
    }));
  const fill = new THREE.Mesh(new THREE.CircleGeometry(0.965, 48),
    new THREE.MeshBasicMaterial({
      color: C.gold, transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide,
    }));
  outline.rotation.x = -Math.PI / 2;
  fill.rotation.x = -Math.PI / 2;
  rangeRing.add(outline, fill);
  rangeRing.visible = false;
  scene.add(rangeRing);
}

// 置き場の輪の光 (選択中を強く) + 選んだ塔の範囲の輪
function updateSlotRings(t) {
  let showRange = false;
  for (const s of slots) {
    const sel = s.index === G.selectedSlot;
    s.ring.material.emissiveIntensity = sel ? 2.2 + Math.sin(t * 5) * 0.6 : 0.55;
    s.ring.visible = !s.tower || sel;
    if (sel && s.tower) {
      // 範囲は段ごとに育つ (towerStats) ので、強くすると輪も広がる
      rangeRing.position.set(s.pos.x, s.pos.y + 0.24, s.pos.z);
      rangeRing.scale.setScalar(towerStats(s.tower).range);
      showRange = true;
    }
  }
  rangeRing.visible = showRange;
  if (showRange) {
    // やさしく脈動 (很小的な変化 — 点滅の決まりにはかからない)
    rangeRing.children[0].material.opacity = 0.42 + Math.sin(t * 3) * 0.08;
  }
}

// ---------- 点検の口 ----------
function enemiesOnScreenCount() {
  _projM.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_projM);
  let n = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    enemyPosAt(e, _v1);
    if (_frustum.containsPoint(_v1)) n++;
  }
  return n;
}

window.__game = {
  renderer, scene, camera,
  getState() {
    return {
      phase: G.phase,
      stage: G.stage,
      wave: G.wave,
      wavesInStage: G.wavesInStage,
      lives: G.lives,
      livesMax: G.livesMax,
      money: G.money,
      towers: towers.map(t => ({ slot: t.slot.index, type: t.type, level: t.level })),
      towerCount: towers.length,
      slotCount: slots.length,
      selectedSlot: G.selectedSlot,
      enemiesAlive: enemies.filter(e => e.alive).length,
      enemiesOnScreen: enemiesOnScreenCount(),
      enemyKinds: kindsSeen.slice(),
      kills: G.kills,
      leaked: G.leaked,
      projectiles: projectiles.length,
      bossHp: null,
      bossHpMax: null,
      speed: G.speed,
      timeSec: G.timeSec,
    };
  },
  debug: {
    invincible(on) { G.invincible = !!on; },
    bench(n) {
      if (G.phase !== 'build' && G.phase !== 'wave') return;
      const cur = enemies.filter(e => e.alive).length;
      for (let i = 0; i < n - cur; i++) {
        spawnEnemy((i / Math.max(1, n)) * PATH_LEN * 0.75);
      }
    },
  },
};

// ---------- ループ ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

const clock = new THREE.Clock();
function loop() {
  requestAnimationFrame(loop);
  const raw = Math.min(clock.getDelta(), 0.1);
  const t = clock.elapsedTime;

  if (G.phase !== 'paused') updateCamera(raw); // 回 28: 一時停止中はカメラも止める (押しっぱなしのキーが漏れないように)

  if (G.phase === 'build' || G.phase === 'wave') {
    updateGame(raw * G.speed);
  }

  // 環境の動き (常に)
  updateWaterfalls(raw, t); // 滝は環境の一部 (タイトルでも動く)
  for (const c of clouds) {
    c.position.x += c.userData.speed * raw;
    if (c.position.x > 140) c.position.x = -140;
  }
  for (const s of cloudSheets) s.rotation.y += s.userData.spin * raw;
  for (const c of cloudColumns) c.rotation.y += c.userData.spin * raw;
  updateBirdFlock(t); // 回 29: 鳥の群れ (飾り・タイトルでも飛ぶ)
  // 回 29: 雲の海が光を受けて動く — 模様がゆっくり揺れる (面は回る・粒は流れる做法に足す)
  seaTex.offset.x = Math.sin(t * 0.05) * 0.03;
  seaTex.offset.y = Math.sin(t * 0.037 + 1.7) * 0.02;
  beamGroup.rotation.y = t * 0.7;
  // 敵が着いた時、灯台の光が 0.8 秒かけてゆっくり戻る (点滅の決まり: 大きく速く変えない)
  leakPulse = Math.max(0, leakPulse - raw / 0.8);
  beaconOrb.material.emissiveIntensity = (2.4 + Math.sin(t * 2.2) * 0.5) * (1 - 0.5 * leakPulse);
  beaconLight.intensity = 60 * (1 - 0.45 * leakPulse);
  // 回 22: 光の筋と雲の海の光の粒も弱まり、赤いふちが赤く光る (単発の 0.8 秒パルス)
  beamMat.opacity = 0.16 * (1 - 0.55 * leakPulse);
  beamSpotMat.opacity = 0.22 * (1 - 0.6 * leakPulse);
  haloMat.emissiveIntensity = 1.6 * (1 - 0.5 * leakPulse);
  redRimMat.emissiveIntensity = 0.12 + 3.4 * leakPulse;
  // 光の輪はゆっくり予動する (很小的な動き — 点滅の決まりにはかからない)
  beaconHalo.rotation.y = t * 0.6;
  beaconHalo.rotation.x = 0.22 * Math.sin(t * 0.5);
  updateSlotRings(t);
  updateHUD();

  if (msgTimer > 0) {
    msgTimer -= raw;
    if (msgTimer <= 0) msgEl.classList.remove('show');
  }

  composer.render();
}
loop();