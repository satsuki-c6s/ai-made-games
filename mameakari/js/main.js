// main.js - まめあかりと五つの蔵 の絵・入力・画面切り替え・window.__game
// 計算は全部 sim.js。ここは three.js で描くだけ + 刻みを時間分進める。
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { STAGES, DEMO_STAGE } from './stages.js';
import {
  createState, pullPin, stepTick, runUntil, simulate as simSimulate,
  dumpState, stateHash, advanceByTime, DT, TYPES, HOLD_SPEED,
} from './sim.js';
import {
  ensureAudio, setEnabled as setSoundEnabled, setLevels,
  pinPull as sfxPinPull, lavaDrip as sfxLavaDrip, freeze as sfxFreeze,
  goldJingle as sfxGoldJingle, coin as sfxCoin, win as sfxWin, lose as sfxLose,
  poof as sfxPoof, setMusic, tickMusic,
} from './audio.js';

// ---------- 大域的な状態 ----------
let renderer, scene, camera;
let phase = 'title';            // title | select | play | win | lose | allClear | paused
let currentStageId = 1;
let stageDef = null;            // 遊んでいる面のデータ
let st = null;                  // sim の状態
let last = null;                // 直前の結果
let paused = false;
let benchMode = false;
const stars = new Array(20).fill(0);
const attempts = {};            // 面ごとの挑戦回数 (星の計算用)
let soundOn = true;

// I32: 記録の永続化 (localStorage)。読めない時も動く —
// 無ければ (node) / 読み書きが禁止 (プライベートモード) / 壊れたデータ、
// のどれでも try/catch で止まらず、その場はメモリの状態だけで進む。
const SAVE_KEY = 'mameakari-5kura-v1';
function storage() {
  try {
    return (typeof localStorage !== 'undefined' && localStorage) ? localStorage : null;
  } catch { return null; }
}
function saveProgress() {
  const ls = storage();
  if (!ls) return false;
  try {
    ls.setItem(SAVE_KEY, JSON.stringify({ stars: stars.slice(), attempts: { ...attempts } }));
    return true;
  } catch { return false; }
}
function loadProgress() {
  const ls = storage();
  if (!ls) return false;
  try {
    const raw = ls.getItem(SAVE_KEY);
    if (!raw) return false;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object' || !Array.isArray(d.stars)) return false;
    for (let i = 0; i < stars.length; i++) {
      const n = d.stars[i];
      stars[i] = (typeof n === 'number' && isFinite(n) && n >= 0 && n <= 3) ? Math.floor(n) : 0;
    }
    if (d.attempts && typeof d.attempts === 'object') {
      for (const k of Object.keys(attempts)) delete attempts[k];
      for (const k of Object.keys(d.attempts)) {
        const v = d.attempts[k];
        const id = Number(k);
        if (Number.isInteger(id) && id >= 1 && id <= 20 &&
            typeof v === 'number' && isFinite(v) && v >= 0) {
          attempts[k] = Math.floor(v);
        }
      }
    }
    return true;
  } catch { return false; }
}

const clock = new THREE.Clock();
let elapsed = 0;
let tickAccum = 0;
// I30: 画面のキャッチアップの上限。frame() の dt は 0.1 秒 (= 6 刻み)
// で切り上げられるので、8 刻み/帧なら十分取り返せる。切り詰めも
// 同じ 8 刻みにして「maxSteps が食べられる量は切り詰め以上」に揃えた
// (前は 6 / DT*4 で、dt 上限を上げると刻みが飛ばなかった。今は
// dt 上限の下では切り詰めが発火しない = 遅い画面でも刻みが飛ばない)。
const PLAY_MAX_STEPS = 8;
const PLAY_CATCHUP_TICKS = 8;

// ---------- シーンの作り直し ----------
let roomGroup = null;
let pinObjects = [];            // { def, group, handle, screen:{x,y}, visual:{pulling,t} }
let pinHitR = 44;              // I29: ピンの当たり半径 (画素)。updatePinScreens が 44 以上にする
let particleMeshes = {};        // type -> InstancedMesh
let heroGroup = null;
let ambLight = null;           // I21: 蔵ごとの光の色 (buildScene で変える)
let bgPlain = null;            // I21: 既定の背景 gradient の使い回し
let placeLanterns = [];        // I21: ゆれる灯り (面を作り直したら空にする)
let placeGears = [];           // I22: 回る歯車と砂時計 (面を作り直したら空にする)
let placeEmbers = [];          // I22: 蔵5 の赤い光 (呼吸。面を作り直したら空にする)
let placeFireflies = [];       // I21 2周目: 蔵1 の蛍 (ゆらり + ゆっくりな呼吸。面を作り直したら空にする)
let placeDrift = [];           // I22 2周目: 湯気・落ちる砂・立ちのぼる火の粒 (transform + 透明度のループ。面を作り直したら空にする)
let lavaLight = null;
let lavaSoftLight = null;       // I26: 溶岩の橙の「にじみ」 ( wider・やわらかい)
let lavaLightTarget = 0;        // I14: 溶岩の光の目標値 (frame でなめらかに寄せる)
let demoSt = null;              // タイトルの後ろの場面
let demoAccum = 0;
// I18 2周目: タイトルの後ろの流れを切らさない (池の粒と 届いた宝 を上に戻す)
let demoRecycleAcc = 0;
let demoGoldSeen = 0;           // demo の goldAtHero の基準 (届いた刻みを見る)
let demoGoldQueue = [];         // 届いた宝 を上に戻す elapsed の時刻
let demoFxAt = -10;             // 後ろの場面の 届いた演出 の前回 elapsed (間隔を空ける)

// 球で描く粒 (水と溶岩は metaball の液体として描くのでここでは描かない)
const PARTICLE_TYPES = ['gold', 'rock', 'enemy', 'stone'];
const TYPE_SCALE = { gold: 1.0, rock: 1.0, enemy: 1.05, stone: 1.0 };
const TYPE_COLOR = {
  gold: 0xffc93c, rock: 0x8a8a92, enemy: 0xf3e9ff, stone: 0x6b6b70,
};

// ---------- 液体 (metaball) 描画 ----------
// 水と溶岩の粒は「やわらかい加算スプライト」を液体の場 (RT) に足し込み、
// 画面いっぱいのクワッドで閾値切りしてなめらかな液体にする。
// 粒の球は描かないので「玉が並んだ」絵にならない。
// 注意 (回7 の失敗): カスタムの頂点シェーダは書かない。
//   スプライトは three 組み込みの PointsMaterial、合成クワッドの頂点シェーダは
//   three 自身の定形 (projectionMatrix * modelViewMatrix * vec4(position,1.0)) だけ。
// I05 2 周目 (回 41): 場を 5 タップ (中心 + 斜め 4) でなめらかにしてから閾値する。
//   粒同士の間隔が多少空いても面がつながり、「粒の並び」が見えにくい。
//   水: 上面の明るい線を太りすぎない 3 タップで取り、内部にゆっくり動く 2 本の
//   流れ。浅い所は少し透ける (ART: 青緑で少し透ける)。
//   溶岩: 皮を domain warp (ゆがんだ 2 重の sin) でゆっくり動かし、薄い橙の
//   ひび (crack) を足す。どの段階でも白くならない (最大でも橙 1.00/0.52/0.10)。
const OVER_VS = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
}
`;
const OVER_FS = `
uniform sampler2D tField;
uniform float uTime;
uniform vec2 uStep;
varying vec2 vUv;

void main() {
  // 5-tap blur of the field (center + 4 diagonal taps): the threshold
  // surface becomes smooth and connected instead of rows of dots.
  vec2 o = uStep * 1.2;
  float water = texture2D( tField, vUv ).r;
  float lava = texture2D( tField, vUv ).g;
  water += texture2D( tField, vUv + vec2( o.x, o.y ) ).r;
  water += texture2D( tField, vUv + vec2( -o.x, o.y ) ).r;
  water += texture2D( tField, vUv + vec2( o.x, -o.y ) ).r;
  water += texture2D( tField, vUv + vec2( -o.x, -o.y ) ).r;
  lava += texture2D( tField, vUv + vec2( o.x, o.y ) ).g;
  lava += texture2D( tField, vUv + vec2( -o.x, o.y ) ).g;
  lava += texture2D( tField, vUv + vec2( o.x, -o.y ) ).g;
  lava += texture2D( tField, vUv + vec2( -o.x, -o.y ) ).g;
  water *= 0.2;
  lava *= 0.2;
  float wa = smoothstep( 0.38, 0.62, water );
  float la = smoothstep( 0.38, 0.62, lava );
  vec3 col = vec3( 0.0 );
  float alpha = 0.0;
  if ( wa > 0.001 ) {
    float depth = clamp( water, 0.0, 1.0 );
    vec3 shallow = vec3( 0.32, 0.78, 0.76 );
    vec3 deep = vec3( 0.09, 0.40, 0.48 );
    vec3 wc = mix( shallow, deep, depth );
    // top surface: blurred field above is below threshold -> bright rim line
    float above = texture2D( tField, vUv + vec2( 0.0, uStep.y * 2.5 ) ).r;
    above += texture2D( tField, vUv + vec2( o.x, uStep.y * 2.5 + o.y ) ).r;
    above += texture2D( tField, vUv + vec2( -o.x, uStep.y * 2.5 - o.y ) ).r;
    above *= 0.3333;
    float edge = wa * ( 1.0 - smoothstep( 0.38, 0.62, above ) );
    wc = mix( wc, vec3( 0.75, 0.90, 0.88 ), edge * 0.9 );
    // slow interior flow: two drifting sine bands (no flicker)
    float flow = sin( vUv.x * 48.0 + uTime * 1.1 + sin( vUv.y * 30.0 - uTime * 0.7 ) * 1.5 );
    wc *= 0.95 + 0.05 * flow;
    col += wc * wa;
    // shallow water is slightly see-through, deep water is opaque
    alpha = wa * mix( 0.80, 0.95, depth );
  }
  if ( la > 0.001 ) {
    float t = clamp( lava, 0.0, 1.0 );
    // rim (thin edge) orange, thick interior deep red - never white
    vec3 cRim = vec3( 1.00, 0.52, 0.10 );
    vec3 cMid = vec3( 0.80, 0.18, 0.03 );
    vec3 cDeep = vec3( 0.45, 0.06, 0.02 );
    vec3 lc = mix( cRim, cMid, smoothstep( 0.45, 0.70, t ) );
    lc = mix( lc, cDeep, smoothstep( 0.70, 1.00, t ) * 0.85 );
    // slow drifting crust with domain warp (never white)
    vec2 w = vUv * 40.0;
    w.x += sin( vUv.y * 26.0 + uTime * 0.4 ) * 2.0;
    w.y += sin( vUv.x * 22.0 - uTime * 0.3 ) * 2.0;
    float crust = 0.86 + 0.14 * sin( w.x + uTime * 0.5 ) * sin( w.y - uTime * 0.33 );
    lc *= crust;
    // faint glowing cracks: thin warm veins, orange - never white
    float vein = sin( w.x * 0.7 - uTime * 0.25 ) * sin( w.y * 0.9 + uTime * 0.2 );
    float crack = smoothstep( 0.82, 0.98, vein ) * ( 1.0 - smoothstep( 0.55, 0.85, t ) );
    lc = mix( lc, vec3( 1.00, 0.45, 0.08 ), crack * 0.8 );
    col = mix( col, lc, la );
    alpha = max( alpha, la );
  }
  gl_FragColor = vec4( col, alpha );
}
`;

let liquidScene = null;
let liquidRT = null;
let waterPoints = null;
let lavaPoints = null;
let overlayScene = null;
let overlayCam = null;
let overlayMat = null;
let blobTex = null;
let frontScene = null;       // I24: 手前パス (ピンの持ち手と指さす手は隠れない)
let frontAmb = null;         // I24: 手前パスの環境光 (蔵ごとの色に追従)

function makeRenderer() {
  const canvas = document.getElementById('game');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.6; // 2026-12-16: 遊ぶ画面が暗すぎた (平均 34.8/255) のを明るくした。
  // I23: 1.4 → 1.5。I33: 1.5 → 1.6。回 35 の点検で遊ぶ画面の平均 59.7/255
  // (目標 60〜170) を slightly 下回った (蔵3 の面が暗い) のを上げる。
  // 235 以上の画素は 0% のまま (目標 12% 未満)。
  // I06: やわらかい影 (ART: 角は丸く、やわらかい影)
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  scene = new THREE.Scene();
  scene.background = makeBackdropTexture(); // のっぺりした単色をやめて、中心が明るい gradient
  camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 100);
  fitCamera();
  // 光 (ART: 遊ぶ画面の平均 60〜170/255)
  const amb = new THREE.AmbientLight(0xa8c0ac, 1.40); // I33: 蔵ごとの環境光と揃えて +0.15
  ambLight = amb; // I21: 蔵ごとの色に差し替える
  scene.add(amb);
  const dir = new THREE.DirectionalLight(0xffeedd, 1.35);
  dir.position.set(6, 14, 10);
  // I06: 影を落とす (壁・縁・ピン・粒が奥の壁や床にやわらかい影)
  dir.castShadow = true;
  dir.shadow.mapSize.set(1024, 1024);
  dir.shadow.camera.left = -11;
  dir.shadow.camera.right = 11;
  dir.shadow.camera.top = 12;
  dir.shadow.camera.bottom = -8;
  dir.shadow.camera.near = 2;
  dir.shadow.camera.far = 45;
  dir.shadow.bias = -0.0004;
  dir.shadow.normalBias = 0.03;
  scene.add(dir);
  const fill = new THREE.DirectionalLight(0x88aacc, 0.4);
  fill.position.set(-6, 4, 8);
  scene.add(fill);
  lavaLight = new THREE.PointLight(0xff5511, 0, 9, 1.6);
  scene.add(lavaLight);
  // I26: 溶岩の光を「壁ににじむ橙」まで広げる。距離は遠く・decay は小さく・色は橙寄り
  // (主の光 0xff5511 とは別の色なので I14 の検査 (0xff5511 を数える) に触れない)。
  // 強さは frame で主の光の半分としてなめらかに寄せる (溶岩が無い時 0 へ収束)。
  lavaSoftLight = new THREE.PointLight(0xff8a3a, 0, 13, 1.25);
  scene.add(lavaSoftLight);
  // I24: 手前パス。液体の場はシーン全体に合成されるので、溶岩と水の光が
  // ピンの持ち手を洗い流すことがある。持ち手 (と同じ大きさ・同じ色の代理)
  // と指さす手を、depthTest を切って最後に 1 回描いて隠れないようにする。
  frontScene = new THREE.Scene();
  frontAmb = new THREE.AmbientLight(0xffffff, 1.25);
  frontScene.add(frontAmb);
  const frontDir = new THREE.DirectionalLight(0xffeedd, 1.35);
  frontDir.position.set(6, 14, 10);
  frontScene.add(frontDir);
  // 液体の場を溜める RT (画面と同じ解像度)
  const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
  liquidRT = new THREE.WebGLRenderTarget(dbs.x, dbs.y);
  renderer.setClearColor(0x000000, 0);
}

const camBase = { x: 0, y: 5, z: 18 }; // I20: 失敗の寄りの基準 (fitCamera が更新)
function fitCamera() {
  const aspect = window.innerWidth / window.innerHeight;
  camera.aspect = aspect;
  const vFov = (camera.fov * Math.PI) / 180;
  const zForHeight = 6.9 / Math.tan(vFov / 2);          // 部屋の高さ 10 + 縁
  // I29: 縦長の画面でも部屋の全体が入るように。隅の模型の角は x ±7.625 まで
  // 出るので、幅の半分は 7.8 (前は 7.1 で縦長画面で角が少し切れていた)。
  const zForWidth = 7.8 / (Math.tan(vFov / 2) * aspect); // 部屋の幅 12 + 縁 + 角
  const z = Math.max(zForHeight, zForWidth) + 1.2;
  camBase.x = 0; camBase.y = 5; camBase.z = z;
  camera.position.set(0, 5, z);
  camera.lookAt(0, 5, 0);
  camera.updateProjectionMatrix();
}

// 奥の壁の模様 (canvas texture)。I06: 石のベベル・目地・苔・ひび・縁の影を付けて
// のっぺりしないようにする。
function makeBackWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // 目地 (暗い緑がね)
  g.fillStyle = '#3a5443';
  g.fillRect(0, 0, 512, 512);
  const rng = mulberry(42);
  // 石の積み重ね (ベベル付き: 上が明るいへり・下が暗いへり)
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const off = (row % 2) * 40;
    for (let col = -1; col < 7; col++) {
      const x = col * 80 + off;
      const shade = 0.85 + rng() * 0.3;
      const r = Math.round(96 * shade), gg = Math.round(132 * shade), b = Math.round(100 * shade);
      // 石の本体
      g.fillStyle = `rgb(${r},${gg},${b})`;
      roundRect(g, x + 4, y + 4, 72, 56, 8);
      g.fill();
      // 上のへり (光)
      g.fillStyle = `rgba(235,255,235,${0.10 + rng() * 0.06})`;
      roundRect(g, x + 7, y + 7, 66, 9, 5);
      g.fill();
      // 下のへり (影)
      g.fillStyle = 'rgba(10,22,14,0.22)';
      roundRect(g, x + 7, y + 46, 66, 10, 5);
      g.fill();
      // 石のぶるす (数個)
      if (rng() < 0.5) {
        g.fillStyle = `rgba(30,44,32,${0.18 + rng() * 0.15})`;
        g.beginPath();
        g.arc(x + 16 + rng() * 48, y + 18 + rng() * 28, 2 + rng() * 4, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // 苔のぶるす (石の上にかぶさる)
  for (let i = 0; i < 46; i++) {
    g.fillStyle = `rgba(125,175,110,${0.14 + rng() * 0.2})`;
    g.beginPath();
    g.arc(rng() * 512, rng() * 512, 3 + rng() * 10, 0, Math.PI * 2);
    g.fill();
  }
  // 苔のしたたり (石のへりから垂れる細い線)
  for (let i = 0; i < 14; i++) {
    const x = rng() * 512, y = rng() * 460;
    g.strokeStyle = `rgba(110,160,98,${0.16 + rng() * 0.14})`;
    g.lineWidth = 2 + rng() * 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 6, y + 14 + rng() * 26);
    g.stroke();
  }
  // ひび (細い暗い線)
  for (let i = 0; i < 6; i++) {
    let x = rng() * 512, y = rng() * 512;
    g.strokeStyle = `rgba(16,28,20,${0.2 + rng() * 0.15})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x, y);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 30;
      y += 8 + rng() * 18;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  // I21 2周目: やわらかい苔の斑 (深い緑。中間の明るさで、画面を暗くしない)
  for (let i = 0; i < 7; i++) {
    const px = rng() * 512, py = 120 + rng() * 380, pr = 22 + rng() * 34;
    const pg = g.createRadialGradient(px, py, 2, px, py, pr);
    pg.addColorStop(0, 'rgba(96,138,84,0.20)');
    pg.addColorStop(0.7, 'rgba(84,124,74,0.10)');
    pg.addColorStop(1, 'rgba(84,124,74,0)');
    g.fillStyle = pg;
    g.beginPath(); g.arc(px, py, pr, 0, Math.PI * 2); g.fill();
  }
  // I21 2周目: 湿った石 (青灰色。じめじめした感じ)
  for (const [wx, wy, wr] of [[96, 300, 26], [330, 180, 22], [430, 420, 24]]) {
    g.fillStyle = 'rgba(96,116,124,0.30)';
    g.beginPath(); g.ellipse(wx, wy, wr, wr * 0.72, 0.3, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(180,200,205,0.10)';
    g.beginPath(); g.ellipse(wx - 4, wy - 5, wr * 0.5, wr * 0.3, 0.3, 0, Math.PI * 2); g.fill();
  }
  // I21 2周目: 目地から生える小さなシダ (緑の線。へりに集める)
  for (let i = 0; i < 5; i++) {
    const fx = 40 + rng() * 430, fy = 200 + rng() * 280;
    g.strokeStyle = `rgba(70,110,66,${0.30 + rng() * 0.16})`;
    g.lineWidth = 2;
    for (let s = -2; s <= 2; s++) {
      g.beginPath();
      g.moveTo(fx, fy);
      g.quadraticCurveTo(fx + s * 8, fy - 16, fx + s * 13, fy - 22 + Math.abs(s) * 4);
      g.stroke();
    }
  }
  // 縁の影 (vignette: へりは暗く、中心は明るい)
  const vg = g.createRadialGradient(256, 240, 90, 256, 256, 380);
  vg.addColorStop(0, 'rgba(8,16,11,0)');
  vg.addColorStop(0.72, 'rgba(8,16,11,0.10)');
  vg.addColorStop(1, 'rgba(8,16,11,0.42)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 部屋の外 (縁の外側) の gradient 背景。I21: 蔵ごとの色で作り直せる。
function makeBackdropTexture(colors) {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 112, 24, 128, 128, 230);
  grad.addColorStop(0, colors ? colors[0] : '#3f5c49');
  grad.addColorStop(0.6, colors ? colors[1] : '#2c4234');
  grad.addColorStop(1, colors ? colors[2] : '#1a2a21');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 手前の縁の木の模様 (canvas texture)
function makeWoodTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#9a744a';
  g.fillRect(0, 0, 128, 128);
  const rng = mulberry(7);
  for (let i = 0; i < 26; i++) {
    const y = rng() * 128;
    const r = Math.round(60 + rng() * 46), gg = Math.round(40 + rng() * 30), b = Math.round(20 + rng() * 16);
    g.strokeStyle = `rgba(${r},${gg},${b},${0.22 + rng() * 0.3})`;
    g.lineWidth = 1 + rng() * 2.5;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 128; x += 16) g.lineTo(x, y + Math.sin(x * 0.09 + i) * 3);
    g.stroke();
  }
  // 木のはし (明るいへり)
  g.fillStyle = 'rgba(255,235,200,0.10)';
  g.fillRect(0, 0, 128, 6);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 内壁の模様 (I06 2 周目): ほぼ白の石積み。素材の色 (蔵ごとの壁) で染める。
// 平均を 1.0 に近づけておく (遊ぶ画面の平均 60〜170 を暗くしないため)。
function makeWallTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 256);
  const rng = mulberry(11);
  // 石の積み重ね (うすい目地 + 明らかなる差 + 上のへり/下の影)
  for (let row = 0; row < 4; row++) {
    const y = row * 64;
    const off = (row % 2) * 32;
    for (let col = -1; col < 5; col++) {
      const x = col * 64 + off;
      const v = 246 + Math.round(rng() * 9); // 246〜255 (ほぼ白)
      g.fillStyle = `rgb(${v},${v},${v})`;
      roundRect(g, x + 2, y + 2, 60, 60, 6);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.5)';
      roundRect(g, x + 4, y + 4, 56, 6, 3);
      g.fill();
      g.fillStyle = 'rgba(0,0,0,0.07)';
      roundRect(g, x + 4, y + 52, 56, 6, 3);
      g.fill();
    }
  }
  // 数個のうすいぶるす (孔)
  for (let i = 0; i < 24; i++) {
    g.fillStyle = `rgba(0,0,0,${0.03 + rng() * 0.04})`;
    g.beginPath();
    g.arc(rng() * 256, rng() * 256, 1 + rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// 色つきの canvas から bump map を作る (I06 2 周目): 明るい所 = 出っ張り、
// 暗い所 = へこみ。directional light の下で模様に立体感が出る。
// node のスタブでは getImageData が無い → null を返して付けない (検査を壊さない)。
function makeBumpTexture(srcCanvas) {
  try {
    if (!srcCanvas || typeof srcCanvas.getContext !== 'function') return null;
    const c = document.createElement('canvas');
    c.width = srcCanvas.width; c.height = srcCanvas.height;
    const g = c.getContext('2d');
    g.drawImage(srcCanvas, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
    g.putImageData(img, 0, 0);
    return new THREE.CanvasTexture(c);
  } catch (e) {
    return null;
  }
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
function mulberry(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const woodTex = makeWoodTexture();
const wallTex = makeWallTexture(); // I06 2 周目: 内壁の模様 (ほぼ白。壁の色で染める)
const wallBump = makeBumpTexture(wallTex.image); // I06 2 周目: 内壁の浮き出し (node では null)
const goldTex = makeGoldTexture(); // I17: 宝の表面 (くぼみとぶるす。転がりが見える)
// I25: いたずら者の見た目 (ふわふわ綿ぼこり。makeEnemy* は下に定義 = 関数宣言は hoisted)
const enemyFuzzTex = makeEnemyFuzzTexture();
const enemyFaceCalmTex = makeEnemyFaceTexture(false);
const enemyFaceSurprisedTex = makeEnemyFaceTexture(true);
const enemyFaceBlinkTex = makeEnemyBlinkTexture(); // I25 2周目: まばたきの顔
const enemyHaloTex = makeFluffHaloTexture();       // I25 2周目: ふわもこのはこ
const exclTex = makeExclTexture();                 // I25 2周目: びっくりの「!」
const smokeTex = makeSmokeTexture();
// I06 2 周目: 壁に模様と浮き出し (のっぺりした板に見せない)
const wallMat = new THREE.MeshStandardMaterial({ color: 0x66906f, roughness: 0.85, metalness: 0.05, map: wallTex, bumpMap: wallBump, bumpScale: 0.4 });
const wallMatDark = new THREE.MeshStandardMaterial({ color: 0x517559, roughness: 0.9, map: wallTex, bumpMap: wallBump, bumpScale: 0.4 });
// I06: 縁は木目 texture + 暗い台座で「厚みのある模型の箱」にする
const frameMat = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xffffff, roughness: 0.8 });
const frameMatDark = new THREE.MeshStandardMaterial({ map: woodTex, color: 0xc4ab90, roughness: 0.85 });
const pinBarMat = new THREE.MeshStandardMaterial({ color: 0xdde3ea, roughness: 0.3, metalness: 0.65 });
const pinBaseMat = new THREE.MeshStandardMaterial({ color: 0x2c352e, roughness: 0.9 }); //  Pins の暗い輪郭
const pinCollarMat = new THREE.MeshStandardMaterial({ color: 0xc98f1e, roughness: 0.45, metalness: 0.4 });
const pinHandleMat = new THREE.MeshStandardMaterial({
  color: 0xffd84a, roughness: 0.28, metalness: 0.2,
  emissive: 0x8a6400, emissiveIntensity: 0.7,
});

// ---------- I21: 蔵ごとの見た目 (蔵1「苔の蔵」/ 蔵2「氷室の蔵」) ----------
// ART: 蔵ごとの色 (苔 = 深い緑と石 / 氷室 = 青と白木・白く飛ばさない)。
// 置き物・明かり・奥の壁の絵を蔵ごとに足す。全部絵の側 (sim.js / stages.js は
// 触らない)。I22: 蔵3「からくりの蔵」(赤銅と動く歯車)・蔵4「砂時計の蔵」
// (砂色と紫の砂時計)・蔵5「火の山の蔵」(黒い岩と赤い光) も同じ枠に載せ替えた。
const PLACE_THEMES = {
  1: { // 苔の蔵: 深い緑と石 (壁は従来どおり。置き物と灯りを足す)
    ambient: 0xa8c0ac, ambientI: 1.40, // I33: +0.15 (点検の暗さ flag)
    backdrop: ['#3f5c49', '#2c4234', '#1a2a21'],
    wall: 0x66906f, wallDark: 0x517559,
    frame: 0xffffff, frameDark: 0xc4ab90,
    lanternBody: 0xf2e0b4, lanternGlow: 0xffc860, lanternLight: 0xffb45e,
    glowMid: 'rgba(255,224,150,0.35)', glowOuter: 'rgba(255,200,96,0)',
  },
  2: { // 氷室の蔵: 青と白木。白く飛ばさない (氷の面は中間の青、雪は小さい量)
    ambient: 0x9fb6ca, ambientI: 1.33, // I33: +0.15
    backdrop: ['#35485c', '#26364a', '#171f2b'],
    wall: 0x7e98ae, wallDark: 0x607a92,
    frame: 0xd7dcdf, frameDark: 0xaeb9c1,
    lanternBody: 0xd8e9f4, lanternGlow: 0x9fd0ee, lanternLight: 0x86bde0,
    glowMid: 'rgba(170,215,245,0.35)', glowOuter: 'rgba(140,195,230,0)',
  },
  3: { // からくりの蔵: 赤銅と歯車 (I22)。壁は赤銅の板 + rivets。灯りは暖かい琥珀
    ambient: 0xc4a88e, ambientI: 1.35, // I33: +0.15
    backdrop: ['#584434', '#3f3126', '#221a13'],
    wall: 0xa87c54, wallDark: 0x86603f,
    frame: 0xd9a878, frameDark: 0xb08058,
    lanternBody: 0xf2d8b0, lanternGlow: 0xffb060, lanternLight: 0xff9a4e,
    glowMid: 'rgba(255,200,130,0.35)', glowOuter: 'rgba(255,160,80,0)',
  },
  4: { // 砂時計の蔵: 砂色と紫 (I22)。壁は砂の地層 + 紫の筋。灯りは紫がかった薄明
    ambient: 0xbcaac8, ambientI: 1.33, // I33: +0.15
    backdrop: ['#4c4058', '#372f44', '#1d1927'],
    wall: 0xc0a478, wallDark: 0xa2885e,
    frame: 0xd2bed8, frameDark: 0xa894b4,
    lanternBody: 0xe9ddf0, lanternGlow: 0xc89ae8, lanternLight: 0xb088d8,
    glowMid: 'rgba(205,170,235,0.33)', glowOuter: 'rgba(180,140,220,0)',
  },
  5: { // 火の山の蔵: 黒い岩と赤い光 (I22)。壁は黒い岩 + 赤いひび。
    // 暗すぎないように環境光をやや強めに (ART: 遊ぶ画面の平均 60〜170)。
    ambient: 0xc49a88, ambientI: 1.27, // I33: +0.15
    backdrop: ['#4a2e26', '#332019', '#190f0c'],
    wall: 0x6a5c56, wallDark: 0x524642,
    frame: 0x9a7a66, frameDark: 0x74594a,
    lanternBody: 0xf0c8a8, lanternGlow: 0xff7040, lanternLight: 0xff5a30,
    glowMid: 'rgba(255,140,90,0.32)', glowOuter: 'rgba(255,90,50,0)',
  },
};

// 壁・縁の素材 (蔵ごとの色)。使い回して作り直しても増やさない。
const placeMatCache = new Map();
function placeMaterials(place) {
  const th = PLACE_THEMES[place];
  if (!th) return { wall: wallMat, wallDark: wallMatDark, frame: frameMat, frameDark: frameMatDark };
  if (!placeMatCache.has(place)) {
    placeMatCache.set(place, {
      // I06 2 周目: 壁に模様と浮き出し (蔵ごとの色で染まる)
      wall: new THREE.MeshStandardMaterial({ color: th.wall, roughness: 0.85, metalness: 0.05, map: wallTex, bumpMap: wallBump, bumpScale: 0.4 }),
      wallDark: new THREE.MeshStandardMaterial({ color: th.wallDark, roughness: 0.9, map: wallTex, bumpMap: wallBump, bumpScale: 0.4 }),
      frame: new THREE.MeshStandardMaterial({ map: woodTex, color: th.frame, roughness: 0.8 }),
      frameDark: new THREE.MeshStandardMaterial({ map: woodTex, color: th.frameDark, roughness: 0.85 }),
    });
  }
  return placeMatCache.get(place);
}

// 置き物の素材 (蔵ごとの色)。使い回し。
const decorMatCache = new Map();
function getDecorMats(place) {
  if (decorMatCache.has(place)) return decorMatCache.get(place);
  const m = place === 2 ? {
    ice: new THREE.MeshStandardMaterial({ color: 0xb9d4e6, roughness: 0.25, metalness: 0.1 }),
    block: new THREE.MeshStandardMaterial({ color: 0x9dbdd4, roughness: 0.35, metalness: 0.08 }),
    crate: new THREE.MeshStandardMaterial({ color: 0xc8ced2, roughness: 0.85 }),
    strip: new THREE.MeshStandardMaterial({ color: 0x8d979e, roughness: 0.9 }),
    snow: new THREE.MeshStandardMaterial({ color: 0xc4d6e0, roughness: 0.9 }),
    // I21 2周目: 深い青の氷と白木の棚 (中間の青。白く飛ばさない)
    iceDeep: new THREE.MeshStandardMaterial({ color: 0x7fa3c4, roughness: 0.3, metalness: 0.06 }),
    shelfWood: new THREE.MeshStandardMaterial({ color: 0xbcc7cd, roughness: 0.85 }),
  } : place === 3 ? {
    // からくりの蔵: 赤銅と真鍮 (I22)
    copper: new THREE.MeshStandardMaterial({ color: 0xb06a3c, roughness: 0.45, metalness: 0.5 }),
    copperDark: new THREE.MeshStandardMaterial({ color: 0x7c4a2a, roughness: 0.55, metalness: 0.45 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xc99a4e, roughness: 0.4, metalness: 0.55 }),
    pipe: new THREE.MeshStandardMaterial({ color: 0x8a5c3a, roughness: 0.5, metalness: 0.5 }),
    ingot: new THREE.MeshStandardMaterial({ color: 0xc07840, roughness: 0.5, metalness: 0.45 }),
  } : place === 4 ? {
    // 砂時計の蔵: 砂色と紫 (I22)
    wood: new THREE.MeshStandardMaterial({ color: 0x6e5478, roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0xcfc4dc, roughness: 0.2, metalness: 0.05, transparent: true, opacity: 0.55 }),
    sand: new THREE.MeshStandardMaterial({ color: 0xd2b078, roughness: 0.95 }),
    sandDark: new THREE.MeshStandardMaterial({ color: 0xb8945e, roughness: 0.95 }),
    crystal: new THREE.MeshStandardMaterial({ color: 0x9a72c0, roughness: 0.3, metalness: 0.15 }),
    drape: new THREE.MeshStandardMaterial({ color: 0x7a5c92, roughness: 0.9 }),
  } : place === 5 ? {
    // 火の山の蔵: 黒い岩と赤い光 (I22)
    rock: new THREE.MeshStandardMaterial({ color: 0x3c3432, roughness: 0.95, flatShading: true }),
    rockDark: new THREE.MeshStandardMaterial({ color: 0x2c2624, roughness: 0.95, flatShading: true }),
    crack: new THREE.MeshStandardMaterial({ color: 0x583028, roughness: 0.8, emissive: 0xd84a20, emissiveIntensity: 0.55 }),
    ember: new THREE.MeshStandardMaterial({ color: 0x8a3820, roughness: 0.6, emissive: 0xff6a30, emissiveIntensity: 0.8 }),
  } : {
    stone: new THREE.MeshStandardMaterial({ color: 0x7c8278, roughness: 0.95, flatShading: true }),
    barrel: new THREE.MeshStandardMaterial({ color: 0x8a6844, roughness: 0.8 }),
    hoop: new THREE.MeshStandardMaterial({ color: 0x4c3a26, roughness: 0.7 }),
    stem: new THREE.MeshStandardMaterial({ color: 0xd8c9a8, roughness: 0.9 }),
    cap: new THREE.MeshStandardMaterial({ color: 0xa8794f, roughness: 0.7 }),
    moss: new THREE.MeshStandardMaterial({ color: 0x5d7d52, roughness: 1 }),
    vine: new THREE.MeshStandardMaterial({ color: 0x4c6b45, roughness: 0.9 }),
    // I21 2周目: シダと光る茸 (かすかな暖かい光)
    fern: new THREE.MeshStandardMaterial({ color: 0x4f7a48, roughness: 0.95 }),
    glowCap: new THREE.MeshStandardMaterial({ color: 0xd8cfa8, roughness: 0.6, emissive: 0x9a8a4a, emissiveIntensity: 0.5 }),
  };
  decorMatCache.set(place, m);
  return m;
}

// 氷室の奥の壁 (I21): 氷の積み重ね + 白木梁。白く飛ばさない
// (面の地は中間の青、へりの光は低く、霜のぶるすは少量)。
function makeIceWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // 目地 (暗い青)
  g.fillStyle = '#41586e';
  g.fillRect(0, 0, 512, 512);
  const rng = mulberry(77);
  // 氷の積み重ね (ベベル付き: 上が明るいへり・下が暗いへり)
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const off = (row % 2) * 40;
    for (let col = -1; col < 7; col++) {
      const x = col * 80 + off;
      const shade = 0.86 + rng() * 0.26;
      const r = Math.round(122 * shade), gg = Math.round(152 * shade), b = Math.round(178 * shade);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      roundRect(g, x + 4, y + 4, 72, 56, 8);
      g.fill();
      g.fillStyle = `rgba(222,238,248,${0.10 + rng() * 0.07})`;
      roundRect(g, x + 7, y + 7, 66, 9, 5);
      g.fill();
      g.fillStyle = 'rgba(14,26,40,0.24)';
      roundRect(g, x + 7, y + 46, 66, 10, 5);
      g.fill();
      // 氷のひび
      if (rng() < 0.55) {
        g.strokeStyle = `rgba(58,84,110,${0.25 + rng() * 0.2})`;
        g.lineWidth = 1.5;
        g.beginPath();
        let cx = x + 14 + rng() * 44, cy = y + 12 + rng() * 30;
        g.moveTo(cx, cy);
        for (let s = 0; s < 3; s++) {
          cx += (rng() - 0.5) * 18; cy += 6 + rng() * 12;
          g.lineTo(cx, cy);
        }
        g.stroke();
      }
    }
  }
  // 白木梁 (横 2 本 + 縦 1 本。薄い木 + 木目)
  for (const [bx, by, bw, bh] of [[0, 148, 512, 26], [0, 404, 512, 26], [238, 0, 26, 512]]) {
    g.fillStyle = '#c3ccd2';
    g.fillRect(bx, by, bw, bh);
    g.fillStyle = 'rgba(240,246,250,0.16)';
    if (bw > bh) g.fillRect(bx, by, bw, 5); else g.fillRect(bx, by, 5, bh);
    g.fillStyle = 'rgba(40,54,66,0.20)';
    if (bw > bh) g.fillRect(bx, by + bh - 6, bw, 6); else g.fillRect(bx + bw - 6, by, 6, bh);
    g.strokeStyle = 'rgba(96,110,122,0.30)';
    g.lineWidth = 1.5;
    for (let i = 0; i < 5; i++) {
      g.beginPath();
      if (bw > bh) {
        const yy = by + 5 + rng() * (bh - 10);
        g.moveTo(bx, yy);
        for (let xx = bx; xx <= bx + bw; xx += 32) g.lineTo(xx, yy + Math.sin(xx * 0.05 + i) * 2.5);
      } else {
        const xx = bx + 5 + rng() * (bw - 10);
        g.moveTo(xx, by);
        for (let yy = by; yy <= by + bh; yy += 32) g.lineTo(xx + Math.sin(yy * 0.05 + i) * 2.5, yy);
      }
      g.stroke();
    }
  }
  // I21 2周目: 梁からさがる氷のしたたり (薄い青・低透明度。白くしない)
  for (let i = 0; i < 10; i++) {
    const bx2 = 20 + rng() * 470;
    const by2 = rng() < 0.5 ? 174 : 430; // 横の梁の下へり
    const dl = 12 + rng() * 22;
    g.fillStyle = `rgba(196,220,236,${0.16 + rng() * 0.10})`;
    g.beginPath();
    g.moveTo(bx2 - 3, by2);
    g.lineTo(bx2 + 3, by2);
    g.lineTo(bx2, by2 + dl);
    g.closePath();
    g.fill();
  }
  // I21 2周目: 氷のブロックの中の斜めの光の筋 (屈折。薄い青)
  for (let i = 0; i < 12; i++) {
    const sx2 = rng() * 512, sy2 = rng() * 512;
    g.strokeStyle = `rgba(190,216,232,${0.10 + rng() * 0.08})`;
    g.lineWidth = 2 + rng() * 3;
    g.beginPath();
    g.moveTo(sx2, sy2);
    g.lineTo(sx2 + 26 + rng() * 30, sy2 - 14 - rng() * 16);
    g.stroke();
  }
  // I21 2周目: 梁の接合の白木くぎ (暗い丸 + 小さな光。白木の仕上がり)
  for (const [px, py] of [[251, 161], [251, 417], [13, 161], [13, 417], [499, 161], [499, 417]]) {
    g.fillStyle = 'rgba(88,102,114,0.55)';
    g.beginPath(); g.arc(px, py, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(226,236,242,0.30)';
    g.beginPath(); g.arc(px - 1.5, py - 1.5, 2, 0, Math.PI * 2); g.fill();
  }
  // 霜のぶるす (少量・低透明度)
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(210,228,240,${0.08 + rng() * 0.12})`;
    g.beginPath();
    g.arc(rng() * 512, rng() * 512, 2 + rng() * 7, 0, Math.PI * 2);
    g.fill();
  }
  // 縁の影 (へりは暗く、中心は明るい)
  const vg = g.createRadialGradient(256, 240, 90, 256, 256, 380);
  vg.addColorStop(0, 'rgba(10,18,28,0)');
  vg.addColorStop(0.72, 'rgba(10,18,28,0.10)');
  vg.addColorStop(1, 'rgba(10,18,28,0.42)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// からくりの蔵の奥の壁 (I22): 赤銅の板 + rivets + 刻んだ歯車の輪郭。
// 面の地は中間の赤銅 (明るさ 60〜170 の中に収める。白くしない)。
function makeGearWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // 地 (暗い赤銅)
  g.fillStyle = '#5c4432';
  g.fillRect(0, 0, 512, 512);
  const rng = mulberry(88);
  // 赤銅の板 (2×2 の大板 + 継ぎ目 + rivets)
  for (let py = 0; py < 2; py++) {
    for (let px = 0; px < 2; px++) {
      const x = px * 256, y = py * 256;
      const shade = 0.88 + rng() * 0.22;
      const r = Math.round(148 * shade), gg = Math.round(104 * shade), b = Math.round(72 * shade);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      roundRect(g, x + 6, y + 6, 244, 244, 10);
      g.fill();
      // 上のへり (光)・下のへり (影)
      g.fillStyle = 'rgba(255,224,180,0.10)';
      roundRect(g, x + 10, y + 10, 236, 10, 5);
      g.fill();
      g.fillStyle = 'rgba(30,18,10,0.24)';
      roundRect(g, x + 10, y + 234, 236, 12, 5);
      g.fill();
      // rivets (四隅と辺の真ん中)
      for (const [rx, ry] of [[20, 20], [236, 20], [20, 236], [236, 236], [128, 18], [128, 238], [18, 128], [238, 128]]) {
        g.fillStyle = 'rgba(60,38,22,0.55)';
        g.beginPath(); g.arc(x + rx, y + ry, 6, 0, Math.PI * 2); g.fill();
        g.fillStyle = 'rgba(230,190,140,0.30)';
        g.beginPath(); g.arc(x + rx - 1.5, y + ry - 1.5, 3, 0, Math.PI * 2); g.fill();
      }
      // 傷 (細い線)
      for (let i = 0; i < 5; i++) {
        g.strokeStyle = `rgba(70,46,28,${0.14 + rng() * 0.12})`;
        g.lineWidth = 1 + rng() * 1.5;
        const sx = x + 20 + rng() * 200, sy = y + 20 + rng() * 200;
        g.beginPath(); g.moveTo(sx, sy);
        g.lineTo(sx + (rng() - 0.5) * 60, sy + (rng() - 0.5) * 20);
        g.stroke();
      }
    }
  }
  // 刻んだ歯車の輪郭 (薄い丸 + 歯のくぼみ。2 か所)
  for (const [gx, gy, gr] of [[128, 384, 74], [400, 128, 58]]) {
    g.strokeStyle = 'rgba(58,38,22,0.30)';
    g.lineWidth = 5;
    g.beginPath(); g.arc(gx, gy, gr, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(230,190,140,0.12)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(gx, gy, gr - 4, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = 'rgba(58,38,22,0.26)';
    g.lineWidth = 4;
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      g.beginPath();
      g.moveTo(gx + Math.cos(a) * gr, gy + Math.sin(a) * gr);
      g.lineTo(gx + Math.cos(a) * (gr + 10), gy + Math.sin(a) * (gr + 10));
      g.stroke();
    }
    g.beginPath(); g.arc(gx, gy, gr * 0.3, 0, Math.PI * 2); g.stroke();
  }
  // 縁の影
  const vg = g.createRadialGradient(256, 240, 90, 256, 256, 380);
  vg.addColorStop(0, 'rgba(20,12,6,0)');
  vg.addColorStop(0.72, 'rgba(20,12,6,0.10)');
  vg.addColorStop(1, 'rgba(20,12,6,0.42)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 砂時計の蔵の奥の壁 (I22): 砂の地層 (横の層) + 紫の筋。
// 面の地は中間の砂色 (白くしない)。
function makeSandWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  const rng = mulberry(99);
  // 地 (砂の暗い色)
  g.fillStyle = '#6e5a40';
  g.fillRect(0, 0, 512, 512);
  // 横の地層 (明暗の違う砂の層。ゆらぎのあるへり)
  let y = 0;
  let li = 0;
  while (y < 512) {
    const h = 26 + rng() * 40;
    const shade = 0.82 + rng() * 0.34;
    const r = Math.round(178 * shade), gg = Math.round(148 * shade), b = Math.round(104 * shade);
    g.fillStyle = `rgb(${r},${gg},${b})`;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.02 + li * 2.1) * 5);
    g.lineTo(512, y + h + 8);
    for (let x = 512; x >= 0; x -= 32) g.lineTo(x, y + h + Math.sin(x * 0.02 + li * 2.1) * 5);
    g.closePath();
    g.fill();
    // 層のへりの影
    g.strokeStyle = 'rgba(52,38,22,0.20)';
    g.lineWidth = 2;
    g.beginPath();
    for (let x = 0; x <= 512; x += 32) {
      const yy = y + h + Math.sin(x * 0.02 + li * 2.1) * 5;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
    // 砂のぶるす (少量)
    if (rng() < 0.6) {
      g.fillStyle = `rgba(90,68,42,${0.16 + rng() * 0.14})`;
      for (let i = 0; i < 6; i++) {
        g.beginPath();
        g.arc(rng() * 512, y + 6 + rng() * (h - 8), 1.5 + rng() * 3, 0, Math.PI * 2);
        g.fill();
      }
    }
    y += h;
    li++;
  }
  // 紫の筋 (斜めの細い線。少量)
  for (let i = 0; i < 7; i++) {
    g.strokeStyle = `rgba(122,92,150,${0.14 + rng() * 0.12})`;
    g.lineWidth = 2 + rng() * 3;
    const sx = rng() * 512, sy = rng() * 460;
    g.beginPath();
    g.moveTo(sx, sy);
    g.lineTo(sx + (rng() - 0.5) * 30, sy + 24 + rng() * 40);
    g.stroke();
  }
  // 縁の影
  const vg = g.createRadialGradient(256, 240, 90, 256, 256, 380);
  vg.addColorStop(0, 'rgba(24,16,10,0)');
  vg.addColorStop(0.72, 'rgba(24,16,10,0.10)');
  vg.addColorStop(1, 'rgba(24,16,10,0.42)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 火の山の蔵の奥の壁 (I22): 黒い岩 + 赤いひび (低透明度。白く光らせない)。
// 岩の地は中間の黒灰色 (ART: 暗すぎず、奥の壁の色が分かる。平均 60〜170)。
function makeBasaltWallTexture() {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 512;
  const g = c.getContext('2d');
  // 地 (暗い灰色がね)
  g.fillStyle = '#3c3634';
  g.fillRect(0, 0, 512, 512);
  const rng = mulberry(123);
  // 岩の積み重ね (ベベル付き。黒灰色の明暗)
  for (let row = 0; row < 8; row++) {
    const y = row * 64;
    const off = (row % 2) * 40;
    for (let col = -1; col < 7; col++) {
      const x = col * 80 + off;
      const shade = 0.84 + rng() * 0.30;
      const r = Math.round(92 * shade), gg = Math.round(82 * shade), b = Math.round(78 * shade);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      roundRect(g, x + 4, y + 4, 72, 56, 8);
      g.fill();
      g.fillStyle = `rgba(210,190,180,${0.08 + rng() * 0.05})`;
      roundRect(g, x + 7, y + 7, 66, 9, 5);
      g.fill();
      g.fillStyle = 'rgba(12,8,8,0.26)';
      roundRect(g, x + 7, y + 46, 66, 10, 5);
      g.fill();
      // 岩のぶるす
      if (rng() < 0.5) {
        g.fillStyle = `rgba(24,18,18,${0.20 + rng() * 0.16})`;
        g.beginPath();
        g.arc(x + 16 + rng() * 48, y + 18 + rng() * 28, 2 + rng() * 5, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  // 赤いひび (低透明度の橙赤。白くしない)
  for (let i = 0; i < 9; i++) {
    g.strokeStyle = `rgba(226,84,40,${0.16 + rng() * 0.14})`;
    g.lineWidth = 1.5 + rng() * 2;
    let x = rng() * 512, y2 = rng() * 480;
    g.beginPath();
    g.moveTo(x, y2);
    for (let s = 0; s < 4; s++) {
      x += (rng() - 0.5) * 26;
      y2 += 10 + rng() * 16;
      g.lineTo(x, y2);
    }
    g.stroke();
    // ひびのまわりのやわらかい赤いじみ
    g.fillStyle = 'rgba(200,70,36,0.05)';
    g.beginPath(); g.arc(x, y2, 10 + rng() * 8, 0, Math.PI * 2); g.fill();
  }
  // 縁の影
  const vg = g.createRadialGradient(256, 240, 90, 256, 256, 380);
  vg.addColorStop(0, 'rgba(10,6,6,0)');
  vg.addColorStop(0.72, 'rgba(10,6,6,0.12)');
  vg.addColorStop(1, 'rgba(10,6,6,0.46)');
  g.fillStyle = vg;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 奥の壁の絵 (I21)。蔵1 = しめ札 (苔の山と小さな灯り)・蔵2 = 白木枠の氷の山。
function makeScrollTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  const rng = mulberry(31);
  // 紙 (古い色。白くしない)
  g.fillStyle = '#c6c8b0';
  g.fillRect(0, 0, 256, 320);
  for (let i = 0; i < 20; i++) {
    g.strokeStyle = `rgba(110,106,84,${0.05 + rng() * 0.07})`;
    g.lineWidth = 1 + rng() * 2;
    const y = rng() * 320;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + (rng() - 0.5) * 6);
    g.stroke();
  }
  // 苔色の山 (三層)
  const layers = [
    { base: 168, amp: 46, col: '#93a88e' },
    { base: 214, amp: 52, col: '#64805f' },
    { base: 262, amp: 56, col: '#41593f' },
  ];
  for (const L of layers) {
    g.fillStyle = L.col;
    g.beginPath();
    g.moveTo(0, 320);
    g.lineTo(0, L.base);
    for (let x = 0; x <= 256; x += 8) {
      const h = Math.abs(Math.sin(x * 0.021 + L.base)) * L.amp * (0.55 + rng() * 0.45);
      g.lineTo(x, L.base - h);
    }
    g.lineTo(256, 320);
    g.closePath();
    g.fill();
  }
  // I21 2周目: 山のはざまでの霧 (横の薄い帯。紙より少しだけ明るい)
  for (const [my, ma] of [[196, 0.16], [240, 0.12]]) {
    g.fillStyle = `rgba(214,220,206,${ma})`;
    g.beginPath();
    g.ellipse(128, my, 120, 10, 0, 0, Math.PI * 2);
    g.fill();
  }
  // I21 2周目: 小さな鳥 2 羽 (「v」の字。墨の線)
  g.strokeStyle = 'rgba(90,96,80,0.5)';
  g.lineWidth = 2;
  for (const [bx, by] of [[84, 84], [104, 72]]) {
    g.beginPath();
    g.moveTo(bx - 7, by);
    g.quadraticCurveTo(bx - 3, by - 5, bx, by);
    g.quadraticCurveTo(bx + 3, by - 5, bx + 7, by);
    g.stroke();
  }
  // 山の中の小さな灯り (暖かい点)
  g.fillStyle = 'rgba(226,176,92,0.9)';
  g.beginPath(); g.arc(198, 128, 8, 0, Math.PI * 2); g.fill();
  g.fillStyle = 'rgba(226,176,92,0.22)';
  g.beginPath(); g.arc(198, 128, 17, 0, Math.PI * 2); g.fill();
  // 落款 (小さい四角)
  g.fillStyle = 'rgba(158,72,52,0.7)';
  g.fillRect(26, 272, 15, 15);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeIcePaintingTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const rng = mulberry(63);
  // 白木の下地
  g.fillStyle = '#c2cbd1';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(70,84,96,0.35)';
  g.lineWidth = 3;
  g.strokeRect(6, 6, 244, 244);
  // 空 (薄い青。白くしない)
  g.fillStyle = '#a3bdd2';
  g.fillRect(20, 20, 216, 216);
  // 青い氷の山 (二つ)
  g.fillStyle = '#7d9db6';
  g.beginPath(); g.moveTo(20, 190); g.lineTo(70, 96); g.lineTo(118, 190); g.closePath(); g.fill();
  g.fillStyle = '#6b8ba6';
  g.beginPath(); g.moveTo(96, 190); g.lineTo(160, 74); g.lineTo(236, 190); g.closePath(); g.fill();
  // I21 2周目: 山の面 (明るい面と暗い面。立体が出る。白くしない)
  g.fillStyle = 'rgba(226,238,246,0.30)';
  g.beginPath(); g.moveTo(70, 96); g.lineTo(88, 130); g.lineTo(60, 148); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(160, 74); g.lineTo(180, 116); g.lineTo(150, 132); g.closePath(); g.fill();
  g.fillStyle = 'rgba(40,60,82,0.22)';
  g.beginPath(); g.moveTo(118, 190); g.lineTo(96, 140); g.lineTo(70, 190); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(236, 190); g.lineTo(204, 128); g.lineTo(176, 190); g.closePath(); g.fill();
  // 山の面のひび
  g.strokeStyle = 'rgba(52,74,96,0.4)';
  g.lineWidth = 2;
  for (let i = 0; i < 4; i++) {
    g.beginPath();
    let x = 60 + rng() * 140, y = 110 + rng() * 60;
    g.moveTo(x, y);
    for (let s = 0; s < 3; s++) { x += (rng() - 0.5) * 16; y += 10 + rng() * 14; g.lineTo(x, y); }
    g.stroke();
  }
  // 雪 (小さい量・青白い。白く飛ばさない)
  g.fillStyle = 'rgba(214,230,240,0.85)';
  g.beginPath(); g.moveTo(160, 74); g.lineTo(176, 102); g.lineTo(144, 102); g.closePath(); g.fill();
  g.beginPath(); g.moveTo(70, 96); g.lineTo(82, 118); g.lineTo(58, 118); g.closePath(); g.fill();
  // 凍った湖
  g.fillStyle = '#8fb0c4';
  g.fillRect(20, 190, 216, 46);
  g.strokeStyle = 'rgba(222,236,244,0.5)';
  g.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const y = 198 + rng() * 30;
    g.beginPath();
    g.moveTo(28 + rng() * 40, y);
    g.lineTo(120 + rng() * 100, y);
    g.stroke();
  }
  // I21 2周目: 湖面の小さなきらめき (低透明度。白く飛ばさない)
  g.fillStyle = 'rgba(226,238,246,0.4)';
  for (let i = 0; i < 6; i++) {
    g.beginPath(); g.arc(30 + rng() * 196, 196 + rng() * 36, 1.5 + rng() * 2, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// からくりの蔵の絵 (I22): 古紙の設計図 (赤銅の歯車と軸の引き物)。
function makeGearBlueprintTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 320;
  const g = c.getContext('2d');
  const rng = mulberry(45);
  // 紙 (古い色。白くしない)
  g.fillStyle = '#c8c2a8';
  g.fillRect(0, 0, 256, 320);
  for (let i = 0; i < 16; i++) {
    g.strokeStyle = `rgba(112,104,80,${0.05 + rng() * 0.06})`;
    g.lineWidth = 1 + rng() * 2;
    const y = rng() * 320;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= 256; x += 32) g.lineTo(x, y + (rng() - 0.5) * 5);
    g.stroke();
  }
  // 枠線 (細い)
  g.strokeStyle = 'rgba(96,70,44,0.5)';
  g.lineWidth = 2;
  g.strokeRect(12, 12, 232, 296);
  // 大きな歯車 (中心 + 歯 + 軸の穴)
  const drawGear = (cx, cy, r, teeth, col) => {
    g.strokeStyle = col;
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(cx, cy, r * 0.82, 0, Math.PI * 2); g.stroke();
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      g.beginPath();
      g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      g.lineTo(cx + Math.cos(a) * (r * 1.14), cy + Math.sin(a) * (r * 1.14));
      g.stroke();
    }
    g.beginPath(); g.arc(cx, cy, r * 0.22, 0, Math.PI * 2); g.stroke();
  };
  drawGear(96, 110, 52, 10, 'rgba(140,84,48,0.85)');
  drawGear(178, 172, 34, 8, 'rgba(140,84,48,0.75)');
  drawGear(70, 220, 24, 6, 'rgba(140,84,48,0.6)');
  // 破線の軸 (歯車をつなぐ)
  g.strokeStyle = 'rgba(96,70,44,0.45)';
  g.lineWidth = 1.5;
  g.setLineDash([5, 4]);
  g.beginPath(); g.moveTo(96, 110); g.lineTo(178, 172); g.stroke();
  g.beginPath(); g.moveTo(96, 110); g.lineTo(70, 220); g.stroke();
  g.setLineDash([]);
  // 注記の線 (文字が読めないだけの細い線)
  g.strokeStyle = 'rgba(96,70,44,0.4)';
  for (let i = 0; i < 4; i++) {
    const y = 262 + i * 10;
    g.beginPath(); g.moveTo(24, y); g.lineTo(24 + 60 + rng() * 120, y); g.stroke();
  }
  // 落款
  g.fillStyle = 'rgba(158,72,52,0.7)';
  g.fillRect(216, 284, 14, 14);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 砂時計の蔵の絵 (I22): 紫枠の砂時計 (砂は落ちている所まで)
function makeHourglassPaintingTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const rng = mulberry(57);
  // 紫の下地 + 枠
  g.fillStyle = '#8a7498';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(58,44,72,0.5)';
  g.lineWidth = 3;
  g.strokeRect(6, 6, 244, 244);
  // 空 (薄い紫。白くしない)
  g.fillStyle = '#a99ab8';
  g.fillRect(20, 20, 216, 216);
  // 砂の小山 (背景)
  g.fillStyle = '#c2a878';
  g.beginPath();
  g.moveTo(20, 200);
  for (let x = 20; x <= 236; x += 16) g.lineTo(x, 196 - Math.abs(Math.sin(x * 0.03)) * 18);
  g.lineTo(236, 236); g.lineTo(20, 236);
  g.closePath(); g.fill();
  // 砂時計 (中央)
  const cx = 128;
  g.strokeStyle = 'rgba(74,56,40,0.9)';
  g.lineWidth = 4;
  // 上の枠と下の枠
  g.beginPath(); g.moveTo(cx - 40, 52); g.lineTo(cx + 40, 52); g.stroke();
  g.beginPath(); g.moveTo(cx - 40, 208); g.lineTo(cx + 40, 208); g.stroke();
  // 支柱
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(cx - 36, 52); g.lineTo(cx - 36, 208); g.stroke();
  g.beginPath(); g.moveTo(cx + 36, 52); g.lineTo(cx + 36, 208); g.stroke();
  // ガラス (二つの三角)
  g.strokeStyle = 'rgba(226,220,236,0.8)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx - 28, 58); g.lineTo(cx + 28, 58); g.lineTo(cx, 130); g.closePath();
  g.stroke();
  g.beginPath();
  g.moveTo(cx, 130); g.lineTo(cx - 28, 202); g.lineTo(cx + 28, 202); g.closePath();
  g.stroke();
  // 砂 (上に残る量 + 落ちる砂の線 + 下の山)
  g.fillStyle = 'rgba(196,160,96,0.9)';
  g.beginPath();
  g.moveTo(cx - 20, 76); g.lineTo(cx + 20, 76); g.lineTo(cx, 122); g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(196,160,96,0.8)';
  g.lineWidth = 2;
  g.beginPath(); g.moveTo(cx, 130); g.lineTo(cx, 196); g.stroke();
  g.fillStyle = 'rgba(196,160,96,0.9)';
  g.beginPath();
  g.moveTo(cx - 24, 202); g.lineTo(cx, 172); g.lineTo(cx + 24, 202); g.closePath();
  g.fill();
  // 舞う砂のぶるす (少量)
  g.fillStyle = 'rgba(214,184,124,0.5)';
  for (let i = 0; i < 8; i++) {
    g.beginPath();
    g.arc(cx - 30 + rng() * 60, 140 + rng() * 56, 1 + rng() * 2, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 火の山の蔵の絵 (I22): 黒い山と赤い頂 (溶岩の湖)。赤は低透明度に抑える。
function makeVolcanoPaintingTexture() {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 256;
  const g = c.getContext('2d');
  const rng = mulberry(71);
  // 空 (暗い赤灰色。白くしない)
  g.fillStyle = '#5c4440';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = 'rgba(30,20,18,0.5)';
  g.lineWidth = 3;
  g.strokeRect(6, 6, 244, 244);
  // 遠い山 (黒い影)
  g.fillStyle = '#3c3230';
  g.beginPath(); g.moveTo(20, 190); g.lineTo(70, 110); g.lineTo(120, 190); g.closePath(); g.fill();
  // 火の山 (黒い岩の山)
  g.fillStyle = '#2e2624';
  g.beginPath(); g.moveTo(70, 200); g.lineTo(150, 66); g.lineTo(236, 200); g.closePath(); g.fill();
  // 頂の赤い光 (やわらかい。白くしない)
  g.fillStyle = 'rgba(226,96,48,0.55)';
  g.beginPath();
  g.moveTo(136, 90); g.lineTo(150, 66); g.lineTo(164, 90); g.lineTo(156, 98); g.lineTo(144, 98);
  g.closePath(); g.fill();
  g.fillStyle = 'rgba(226,96,48,0.18)';
  g.beginPath(); g.arc(150, 84, 26, 0, Math.PI * 2); g.fill();
  // 山を伝って落ちる溶岩の線 (2本)
  g.strokeStyle = 'rgba(210,84,40,0.5)';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(148, 96); g.lineTo(138, 140); g.lineTo(146, 178); g.stroke();
  g.beginPath(); g.moveTo(156, 96); g.lineTo(168, 150); g.lineTo(162, 190); g.stroke();
  // 麓の溶岩の湖 (暗い橙)
  g.fillStyle = 'rgba(178,70,36,0.75)';
  g.beginPath();
  g.ellipse(150, 208, 66, 14, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(226,110,56,0.35)';
  g.beginPath();
  g.ellipse(150, 206, 40, 8, 0, 0, Math.PI * 2);
  g.fill();
  // 舞う火の粒 (少量)
  g.fillStyle = 'rgba(230,120,60,0.5)';
  for (let i = 0; i < 10; i++) {
    g.beginPath();
    g.arc(120 + rng() * 60, 90 + rng() * 100, 1 + rng() * 2, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function addWallPainting(group, place) {
  const th = PLACE_THEMES[place];
  if (!th._paintTex) {
    th._paintTex = place === 2 ? makeIcePaintingTexture()
      : place === 3 ? makeGearBlueprintTexture()
      : place === 4 ? makeHourglassPaintingTexture()
      : place === 5 ? makeVolcanoPaintingTexture()
      : makeScrollTexture();
  }
  const g = new THREE.Group();
  g.name = 'wall-painting';
  if (place === 2) {
    // 白木枠の絵
    const frameMatP = new THREE.MeshStandardMaterial({ color: 0xc2cbd1, roughness: 0.85 });
    const frame = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.5, 0.14, 2, 0.05), frameMatP);
    g.add(frame);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshStandardMaterial({ map: th._paintTex, roughness: 0.9 })
    );
    pic.position.z = 0.09;
    g.add(pic);
    g.position.set(3.7, 7.9, -1.26);
  } else if (place === 3) {
    // 赤銅枠の設計図
    const frameMatP = new THREE.MeshStandardMaterial({ color: 0xa87850, roughness: 0.55, metalness: 0.35 });
    const frame = new THREE.Mesh(new RoundedBoxGeometry(2.1, 2.7, 0.14, 2, 0.05), frameMatP);
    g.add(frame);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(1.8, 2.4),
      new THREE.MeshStandardMaterial({ map: th._paintTex, roughness: 0.9 })
    );
    pic.position.z = 0.09;
    g.add(pic);
    g.position.set(3.7, 7.8, -1.26);
  } else if (place === 4) {
    // 紫枠の絵
    const frameMatP = new THREE.MeshStandardMaterial({ color: 0x7a6488, roughness: 0.8 });
    const frame = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.5, 0.14, 2, 0.05), frameMatP);
    g.add(frame);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshStandardMaterial({ map: th._paintTex, roughness: 0.9 })
    );
    pic.position.z = 0.09;
    g.add(pic);
    g.position.set(3.7, 7.9, -1.26);
  } else if (place === 5) {
    // 黒い岩枠の絵
    const frameMatP = new THREE.MeshStandardMaterial({ color: 0x4a403c, roughness: 0.9 });
    const frame = new THREE.Mesh(new RoundedBoxGeometry(2.5, 2.5, 0.14, 2, 0.05), frameMatP);
    g.add(frame);
    const pic = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshStandardMaterial({ map: th._paintTex, roughness: 0.9 })
    );
    pic.position.z = 0.09;
    g.add(pic);
    g.position.set(3.7, 7.9, -1.26);
  } else {
    // しめ札: 紙 + 上下の軸 + つる
    const paper = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 2.3),
      new THREE.MeshStandardMaterial({ map: th._paintTex, roughness: 0.95 })
    );
    g.add(paper);
    const rodMat = new THREE.MeshStandardMaterial({ color: 0x4a3a28, roughness: 0.8 });
    const rodT = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.95, 8), rodMat);
    rodT.rotation.z = Math.PI / 2;
    rodT.position.y = 1.18;
    g.add(rodT);
    const rodB = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.0, 8), rodMat);
    rodB.rotation.z = Math.PI / 2;
    rodB.position.y = -1.18;
    g.add(rodB);
    const cordMat = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.9 });
    const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.15, 6), cordMat);
    cord.position.y = 1.75;
    g.add(cord);
    g.position.set(-3.9, 7.55, -1.26);
  }
  group.add(g);
}

// 灯り (I21): つるがぶら下げる提灯。ゆれとやわらかい呼吸だけ (明滅させない)。
function addLantern(group, x, th, ph) {
  if (!th._cordMat) th._cordMat = new THREE.MeshStandardMaterial({ color: 0x3a3128, roughness: 0.9 });
  if (!th._capMat) th._capMat = new THREE.MeshStandardMaterial({ color: 0x4a3c2a, roughness: 0.8 });
  if (!th._bodyMat) th._bodyMat = new THREE.MeshStandardMaterial({
    color: th.lanternBody, emissive: th.lanternGlow, emissiveIntensity: 0.85, roughness: 0.6,
  });
  if (!th._glowTex) th._glowTex = makeGlowTexture('rgba(255,255,255,0.9)', th.glowMid, th.glowOuter);
  const g = new THREE.Group();
  g.name = 'lantern';
  g.position.set(x, 10.15, -0.85);
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.05, 6), th._cordMat);
  cord.position.y = -0.52;
  g.add(cord);
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12), th._bodyMat);
  body.scale.set(1, 1.25, 1);
  body.position.y = -1.32;
  body.castShadow = true; // I26: 提灯も影を落とす (奥の壁や粒へ)
  g.add(body);
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.1, 10), th._capMat);
  capT.position.y = -0.98;
  g.add(capT);
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.09, 10), th._capMat);
  capB.position.y = -1.7;
  g.add(capB);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: th._glowTex, color: 0xffffff, transparent: true, opacity: 0.32,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.name = 'lantern-glow'; // I14 の検査 (橙のハロー) と区別する
  glow.scale.set(1.6, 1.6, 1);
  glow.position.set(0, -1.32, 0.3);
  g.add(glow);
  const light = new THREE.PointLight(th.lanternLight, 0.7, 6.0, 1.8); // I26: 提灯の光を少し広めて強く
  light.position.set(0, -1.32, 0.45);
  g.add(light);
  group.add(g);
  placeLanterns.push({ group: g, glow, ph });
}

// 歯車 (I22): 丸い本体 + 真ん中の軸 + 回りの歯。回転は transform だけ
// (ART: 明滅させない)。makeGearMesh は group を返す (rotation.z を回す)。
function makeGearMesh(r, teeth, mat, hubMat) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.22, 20), mat);
  body.rotation.x = Math.PI / 2;
  body.castShadow = true;
  g.add(body);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.28, r * 0.28, 0.3, 10), hubMat);
  hub.rotation.x = Math.PI / 2;
  g.add(hub);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const tooth = new THREE.Mesh(new RoundedBoxGeometry(r * 0.34, r * 0.3, 0.2, 1, 0.04), mat);
    tooth.position.set(Math.cos(a) * (r + r * 0.12), Math.sin(a) * (r + r * 0.12), 0);
    tooth.rotation.z = a;
    g.add(tooth);
  }
  return g;
}

// 置き物 (I21): 奥の壁の手前 (z -1.0 頃) に置く。粒 (z=0) の後ろなので
// 遊びの絵を隠さない。蔵1 = 石の山・樽・きのこ・苔・つる。
// 蔵2 = 氷の鍾乳・氷の積み重ね・白木箱・雪だまり (白く飛ばさない)。
// 蔵3 = 赤銅の歯車 (回る)・管・延べ金 (I22)。蔵4 = 砂時計 (回る)・砂の山・
// 紫の結晶 (I22)。蔵5 = 黒い岩・赤いひび・火の粒 (I22)。
function addPlaceDecor(group, place) {
  const g = new THREE.Group();
  g.name = 'place-decor';
  const rng = mulberry(place === 2 ? 55 : place === 3 ? 66 : place === 4 ? 77 : place === 5 ? 88 : 44);
  const M = getDecorMats(place);
  if (place === 2) {
    // 氷の鍾乳 (上のへりからさがる)
    for (const [ix, ilen] of [[-5.2, 1.5], [-4.5, 0.9], [-1.7, 1.2], [0.7, 0.8], [2.8, 1.35], [4.5, 1.0], [5.3, 0.7]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.15 + rng() * 0.06, ilen, 9), M.ice);
      cone.rotation.x = Math.PI; // 下を向く
      cone.position.set(ix, 10.1 - ilen / 2, -1.0);
      cone.castShadow = true;
      g.add(cone);
    }
    // 氷の積み重ね (両corner)
    for (const [bx, by, bw, bh, rot] of [
      [-4.9, 0.42, 0.95, 0.62, 0.08], [-4.05, 0.36, 0.7, 0.5, -0.22],
      [-4.55, 1.0, 0.6, 0.48, 0.4], [4.95, 0.42, 0.85, 0.6, 0.15],
    ]) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(bw, bh, 0.55, 2, 0.09), M.block);
      b.position.set(bx, by, -1.0);
      b.rotation.z = rot;
      b.castShadow = true;
      b.receiveShadow = true;
      g.add(b);
    }
    // 白木箱 + 木目地
    const crate = new THREE.Mesh(new RoundedBoxGeometry(1.05, 0.82, 0.6, 2, 0.06), M.crate);
    crate.position.set(3.3, 0.42, -1.0);
    crate.rotation.z = -0.05;
    crate.castShadow = true;
    g.add(crate);
    for (const sy of [0.16, 0.66]) {
      const strip = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.1, 0.64, 1, 0.03), M.strip);
      strip.position.set(3.3, sy, -1.0);
      strip.rotation.z = -0.05;
      g.add(strip);
    }
    // I21 2周目: 白木の棚 + 上の氷のブロック (左のへり。奥の壁の手前)
    const shelf = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.12, 0.5, 1, 0.04), M.shelfWood);
    shelf.position.set(-3.0, 3.1, -1.0);
    shelf.castShadow = true;
    g.add(shelf);
    for (const [brx, bry] of [[-3.7, 2.86], [-2.3, 2.86]]) {
      const br = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.36, 0.4, 1, 0.03), M.shelfWood);
      br.position.set(brx, bry, -1.0);
      g.add(br);
    }
    for (const [ibx, ibr, iby] of [[-3.45, 0.24, 3.4], [-2.75, 0.2, 3.36]]) {
      const ib = new THREE.Mesh(new RoundedBoxGeometry(ibr * 1.9, ibr * 1.7, 0.4, 2, 0.06), M.block);
      ib.position.set(ibx, iby, -1.0);
      ib.rotation.z = ibx * 0.1;
      ib.castShadow = true;
      g.add(ib);
    }
    // I21 2周目: 深い青の氷の鍾乳 (既にあるものと混ぜて。深さが出る)
    for (const [ix, ilen] of [[-3.4, 1.0], [1.8, 0.75], [3.9, 0.9]]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.12 + rng() * 0.05, ilen, 8), M.iceDeep);
      cone.rotation.x = Math.PI; // 下を向く
      cone.position.set(ix, 10.1 - ilen / 2, -1.0);
      cone.castShadow = true;
      g.add(cone);
    }
    // I21 2周目: 氷の灯り (背の高い氷 + 中の青い光。明かり)
    const iceLan = new THREE.Mesh(new RoundedBoxGeometry(0.5, 1.0, 0.45, 2, 0.08), M.ice);
    iceLan.position.set(5.55, 0.55, -0.95);
    iceLan.castShadow = true;
    g.add(iceLan);
    if (!PLACE_THEMES[2]._iceLanternTex) {
      PLACE_THEMES[2]._iceLanternTex = makeGlowTexture('rgba(220,238,250,0.85)', 'rgba(160,205,235,0.28)', 'rgba(130,185,225,0)');
    }
    const iceGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: PLACE_THEMES[2]._iceLanternTex, color: 0xbfe0f4, transparent: true, opacity: 0.20,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    iceGlow.name = 'ice-lantern-glow'; // I14 の検査 (橙のハロー) と区別する
    iceGlow.scale.set(1.1, 1.1, 1);
    iceGlow.position.set(5.55, 0.55, -0.7);
    g.add(iceGlow);
    // 雪だまり (小さい量・青白い)
    for (const [sx2, sr] of [[-2.5, 0.5], [1.6, 0.42], [5.5, 0.4]]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(sr, 12, 8), M.snow);
      s.scale.set(1.5, 0.38, 0.75);
      s.position.set(sx2, 0.05, -0.95);
      g.add(s);
    }
  } else if (place === 3) {
    // からくりの蔵: 赤銅の歯車 (回る) + 管 + 延べ金 (I22)
    // 左上の大きな歯車と、とかみ合いそうに逆向きで回る小さい歯車
    const gearA = makeGearMesh(0.95, 8, M.copper, M.brass);
    gearA.position.set(-4.9, 7.3, -1.0);
    g.add(gearA);
    placeGears.push({ group: gearA, speed: 0.3, ph: 0.0 });
    const gearB = makeGearMesh(0.55, 6, M.brass, M.copperDark);
    gearB.position.set(-3.62, 6.22, -1.0);
    g.add(gearB);
    placeGears.push({ group: gearB, speed: -0.52, ph: 0.4 });
    // 右下の歯車 (ゆっくり)
    const gearC = makeGearMesh(0.7, 7, M.copper, M.brass);
    gearC.position.set(5.25, 5.5, -1.0);
    g.add(gearC);
    placeGears.push({ group: gearC, speed: 0.22, ph: 1.1 });
    // 管 (右のへりに沿って) + 曲がり + フランジ
    const pipeV = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.6, 10), M.pipe);
    pipeV.position.set(5.65, 2.2, -1.0);
    pipeV.castShadow = true;
    g.add(pipeV);
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.19, 10, 8), M.pipe);
    elbow.position.set(5.65, 4.0, -1.0);
    g.add(elbow);
    const pipeH = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.5, 10), M.pipe);
    pipeH.rotation.z = Math.PI / 2;
    pipeH.position.set(4.95, 4.0, -1.0);
    g.add(pipeH);
    // 延べ金 (右下に積む。三角柱の延べ金 3 本)
    for (const [ix, iy, rot] of [[3.1, 0.24, 0.0], [3.62, 0.24, 0.0], [3.36, 0.66, 0.0]]) {
      const ingot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.9, 3), M.ingot);
      ingot.rotation.z = Math.PI / 2 + rot;
      ingot.position.set(ix, iy, -1.0);
      ingot.castShadow = true;
      g.add(ingot);
    }
    // I22 2周目: 振り子 (上のへりからさがる。ゆっくり揺れる。transform だけ)
    const pend = new THREE.Group();
    pend.name = 'pendulum';
    pend.position.set(-1.2, 10.05, -1.0);
    const pRod = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.4, 8), M.copperDark);
    pRod.position.y = -1.2;
    pend.add(pRod);
    const pBob = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.12, 14), M.brass);
    pBob.rotation.x = Math.PI / 2;
    pBob.position.y = -2.5;
    pBob.castShadow = true;
    pend.add(pBob);
    g.add(pend);
    placeGears.push({ group: pend, speed: 0.8, ph: 0.4, swing: 0.10 });
    // I22 2周目: 圧力計 (管のそば。針がゆっくり往復)
    const gauge = new THREE.Group();
    gauge.name = 'gauge';
    gauge.position.set(5.3, 3.1, -0.86);
    const gFace = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 16), M.brass);
    gFace.rotation.x = Math.PI / 2;
    gauge.add(gFace);
    const needle = new THREE.Group();
    needle.name = 'gauge-needle';
    needle.position.set(0, 0, 0.08);
    const nMesh = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.2, 0.03, 1, 0.01), M.copperDark);
    nMesh.position.y = 0.08;
    needle.add(nMesh);
    gauge.add(needle);
    g.add(gauge);
    placeGears.push({ group: needle, speed: 0.5, ph: 1.2, swing: 0.55 });
    // I22 2周目: 管の曲がりから立ちのぼる湯気 2 個
    // (transform + 透明度のループ。周期 7 秒以上 — ART: 明滅させない)
    if (!PLACE_THEMES[3]._steamTex) {
      PLACE_THEMES[3]._steamTex = makeGlowTexture('rgba(238,230,220,0.8)', 'rgba(216,204,190,0.26)', 'rgba(196,182,168,0)');
    }
    for (const [stx, sty, st1, sph] of [[5.65, 4.25, 6.6, 0.0], [5.65, 4.25, 6.4, 0.5]]) {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({
        map: PLACE_THEMES[3]._steamTex, color: 0xe8e0d4, transparent: true, opacity: 0,
        blending: THREE.NormalBlending, depthWrite: false,
      }));
      puff.name = 'steam-puff';
      puff.scale.set(0.5, 0.5, 1);
      puff.position.set(stx, sty, -0.9);
      g.add(puff);
      placeDrift.push({ sprite: puff, x0: stx, x1: stx + 0.25, y0: sty, y1: st1, speed: 0.13, ph: sph, op: 0.13 });
    }
  } else if (place === 4) {
    // 砂時計の蔵: 砂時計 (ゆっくり回る) + 砂の山 + 紫の結晶 + 垂れ布 (I22)
    const hg = new THREE.Group();
    hg.name = 'hourglass';
    const hcx = -4.7, hcy = 2.32;
    // I22 2周目: group の原点を砂時計の真ん中に (その場で回る)。
    // 前は原点が部屋の真ん前で、rotation.y により砂時計が部屋の向こうへ
    // 振れる公転になっていた。子の座標を hg の局所に変えた。
    hg.position.set(hcx, 0, -1.0);
    // 台座 + 上下の皿 + 支柱 3 本
    const pedestal = new THREE.Mesh(new RoundedBoxGeometry(1.7, 0.45, 0.8, 2, 0.08), M.wood);
    pedestal.position.set(0, 0.22, 0);
    pedestal.castShadow = true;
    hg.add(pedestal);
    const discB = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.85, 0.16, 16), M.wood);
    discB.position.set(0, 0.52, 0);
    hg.add(discB);
    const discT = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.8, 0.16, 16), M.wood);
    discT.position.set(0, 4.12, 0);
    hg.add(discT);
    for (const pa of [Math.PI / 2, Math.PI / 2 + 2.1, Math.PI / 2 + 4.2]) {
      const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 3.6, 8), M.wood);
      pillar.position.set(Math.cos(pa) * 0.68, 2.32, Math.sin(pa) * 0.3);
      hg.add(pillar);
    }
    // ガラス (tip が下を向く三角柱 2 つ)
    const glassT = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 14), M.glass);
    glassT.rotation.x = Math.PI;
    glassT.position.set(0, hcy + 0.78, 0);
    hg.add(glassT);
    const glassB = new THREE.Mesh(new THREE.ConeGeometry(0.62, 1.5, 14), M.glass);
    glassB.position.set(0, hcy - 0.78, 0);
    hg.add(glassB);
    // 砂 (上に残る砂 + 下の山)
    const sandT = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.85, 12), M.sand);
    sandT.rotation.x = Math.PI;
    sandT.position.set(0, hcy + 0.52, 0);
    hg.add(sandT);
    const sandB = new THREE.Mesh(new THREE.ConeGeometry(0.5, 0.5, 12), M.sandDark);
    sandB.position.set(0, hcy - 1.28, 0);
    hg.add(sandB);
    // I22 2周目: 落ちる砂の筋 (上のこから下の山まで。細い柱)
    const stream = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 8), M.sand);
    stream.name = 'sand-stream';
    stream.position.set(0, hcy - 0.55, 0);
    hg.add(stream);
    // I22 2周目: 落ちる砂の粒 2 粒 (transform + 透明度のループ。周期 3 秒)
    if (!PLACE_THEMES[4]._sandTex) {
      PLACE_THEMES[4]._sandTex = makeGlowTexture('rgba(232,202,142,0.9)', 'rgba(210,176,120,0.30)', 'rgba(190,155,100,0)');
    }
    for (const [sgx, sph] of [[-0.05, 0.0], [0.05, 0.5]]) {
      const grain = new THREE.Sprite(new THREE.SpriteMaterial({
        map: PLACE_THEMES[4]._sandTex, color: 0xd8bc84, transparent: true, opacity: 0,
        blending: THREE.NormalBlending, depthWrite: false,
      }));
      grain.name = 'sand-grain';
      grain.scale.set(0.12, 0.12, 1);
      grain.position.set(sgx, hcy - 0.05, 0.05);
      hg.add(grain);
      placeDrift.push({ sprite: grain, x0: sgx, x1: sgx, y0: hcy - 0.05, y1: hcy - 1.05, speed: 0.35, ph: sph, op: 0.85 });
    }
    g.add(hg);
    placeGears.push({ group: hg, speed: 0.25, ph: 0.0, axis: 'y' });
    // 砂の山 (床に転がる。小さい量)
    for (const [sx2, sr] of [[-2.2, 0.5], [0.9, 0.42], [5.3, 0.46]]) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(sr, 12, 8), M.sand);
      s.scale.set(1.5, 0.34, 0.75);
      s.position.set(sx2, 0.05, -0.95);
      g.add(s);
    }
    // 紫の結晶 (右と左のへり)
    for (const [cx2, ch, tilt] of [[4.6, 0.75, 0.12], [5.05, 0.5, -0.2], [4.85, 0.34, 0.3], [-5.4, 0.55, 0.18]]) {
      const cr = new THREE.Mesh(new THREE.ConeGeometry(0.16, ch, 6), M.crystal);
      cr.position.set(cx2, ch / 2 + 0.05, -0.95);
      cr.rotation.z = tilt;
      cr.castShadow = true;
      g.add(cr);
    }
    // I22 2周目: 一番大きい紫の結晶の光 (かすかな紫。ゆっくり呼吸)
    if (!PLACE_THEMES[4]._crystalTex) {
      PLACE_THEMES[4]._crystalTex = makeGlowTexture('rgba(212,182,242,0.85)', 'rgba(172,128,216,0.28)', 'rgba(150,105,200,0)');
    }
    const crGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: PLACE_THEMES[4]._crystalTex, color: 0xc8a4ec, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    crGlow.name = 'crystal-glow'; // I14 の検査 (橙のハロー) と区別する
    crGlow.scale.set(0.95, 0.95, 1);
    crGlow.position.set(4.6, 0.55, -0.72);
    g.add(crGlow);
    placeEmbers.push({ sprite: crGlow, ph: 0.8, base: 0.14, amp: 0.05 });
    // I22 2周目: 紫の敷物 + 砂色の中心 (床に。低い物なので遊びを隠さない)
    const rug = new THREE.Mesh(new RoundedBoxGeometry(2.4, 0.07, 1.0, 1, 0.03), M.drape);
    rug.name = 'rug';
    rug.position.set(0.9, 0.035, -0.85);
    g.add(rug);
    const rugTrim = new THREE.Mesh(new RoundedBoxGeometry(1.9, 0.06, 0.6, 1, 0.03), M.sand);
    rugTrim.position.set(0.9, 0.05, -0.85);
    g.add(rugTrim);
    // 垂れ布 (上のへりから。紫。明かりの横なので遊びを隠さない)
    for (const [dx2, dh] of [[-0.5, 1.9], [1.4, 1.5]]) {
      const drape = new THREE.Mesh(new RoundedBoxGeometry(0.55, dh, 0.08, 1, 0.03), M.drape);
      drape.position.set(dx2, 10.05 - dh / 2, -1.02);
      g.add(drape);
    }
  } else if (place === 5) {
    // 火の山の蔵: 黒い岩 + 赤いひび + 黒曜の角 + 火の粒 (I22)
    for (const [rx, ry, rr] of [[-5.0, 0.38, 0.46], [-4.3, 0.3, 0.32], [-4.72, 0.86, 0.26],
                                 [4.95, 0.36, 0.42], [5.45, 0.72, 0.26], [0.3, 0.22, 0.26]]) {
      const rk = new THREE.Mesh(new THREE.IcosahedronGeometry(rr, 0), rng() < 0.5 ? M.rock : M.rockDark);
      rk.position.set(rx, ry, -1.0);
      rk.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      rk.scale.set(1.2, 0.85, 0.9);
      rk.castShadow = true;
      g.add(rk);
    }
    // 赤いひび (岩に埋める。emissive は弱め。白く光らせない)
    for (const [kx, ky, kr] of [[-4.85, 0.55, 0.4], [5.1, 0.5, -0.5], [0.32, 0.3, 0.2]]) {
      const crack = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.72, 0.1, 1, 0.03), M.crack);
      crack.position.set(kx, ky, -0.92);
      crack.rotation.z = kr;
      g.add(crack);
    }
    // 黒曜の角 (上を向く。暗い)
    for (const [ox, oh, ot] of [[-5.35, 0.8, 0.25], [-4.15, 0.6, -0.3], [5.6, 0.7, 0.2]]) {
      const shard = new THREE.Mesh(new THREE.ConeGeometry(0.14, oh, 5), M.rockDark);
      shard.position.set(ox, oh / 2 + 0.1, -0.95);
      shard.rotation.z = ot;
      g.add(shard);
    }
    // 火の粒 (岩の上にのる + 呼吸する赤いハロー)
    if (!PLACE_THEMES[5]._emberTex) {
      PLACE_THEMES[5]._emberTex = makeGlowTexture('rgba(255,220,190,0.9)', 'rgba(255,120,60,0.30)', 'rgba(255,80,40,0)');
    }
    for (const [ex, ey] of [[-4.7, 1.12], [5.12, 0.98], [0.32, 0.5], [-5.3, 0.42]]) {
      const emb = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), M.ember);
      emb.position.set(ex, ey, -0.9);
      g.add(emb);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({
        map: PLACE_THEMES[5]._emberTex, color: 0xffaa88, transparent: true, opacity: 0.22,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      glow.name = 'ember-glow'; // I14 の検査 (橙のハロー) と区別する
      glow.scale.set(0.55, 0.55, 1);
      glow.position.set(ex, ey, -0.8);
      g.add(glow);
      placeEmbers.push({ sprite: glow, ph: ex * 1.7 + ey });
    }
    // I22 2周目: 立ちのぼる火の粒 3 個 (transform + 透明度のループ。
    // 周期 6 秒以上 — ART: 明滅させない)
    for (const [em0x, em0y, em1x, em1y, emsp, emph] of [
      [-4.7, 1.3, -4.5, 3.6, 0.15, 0.0],
      [5.1, 1.2, 5.3, 3.4, 0.17, 0.37],
      [0.32, 0.7, 0.2, 3.0, 0.13, 0.71],
    ]) {
      const mote = new THREE.Sprite(new THREE.SpriteMaterial({
        map: PLACE_THEMES[5]._emberTex, color: 0xff9a70, transparent: true, opacity: 0,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      mote.name = 'ember-mote';
      mote.scale.set(0.22, 0.22, 1);
      mote.position.set(em0x, em0y, -0.8);
      g.add(mote);
      placeDrift.push({ sprite: mote, x0: em0x, x1: em1x, y0: em0y, y1: em1y, speed: emsp, ph: emph, op: 0.16 });
    }
    // I22 2周目: 赤いひびの噴き口 (床のひび + かすかな赤い光。ゆっくり呼吸)
    const vent = new THREE.Mesh(new RoundedBoxGeometry(0.55, 0.09, 0.12, 1, 0.03), M.crack);
    vent.position.set(-2.6, 0.07, -0.9);
    vent.rotation.z = 0.1;
    g.add(vent);
    const ventGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: PLACE_THEMES[5]._emberTex, color: 0xff8860, transparent: true, opacity: 0.14,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    ventGlow.name = 'vent-glow'; // I14 の検査 (橙のハロー) と区別する
    ventGlow.scale.set(1.0, 1.0, 1);
    ventGlow.position.set(-2.6, 0.2, -0.75);
    g.add(ventGlow);
    placeEmbers.push({ sprite: ventGlow, ph: 2.2, base: 0.14, amp: 0.05 });
    // I22 2周目: 黒曜の碑 (左のへり。高い角。暗い)
    const obelisk = new THREE.Mesh(new THREE.ConeGeometry(0.2, 1.7, 5), M.rockDark);
    obelisk.name = 'obelisk';
    obelisk.position.set(-5.75, 0.95, -0.95);
    obelisk.rotation.z = 0.06;
    obelisk.castShadow = true;
    g.add(obelisk);
  } else {
    // 石の山 (角の立った石)
    for (const [sx2, sy2, sr] of [[-5.0, 0.34, 0.42], [-4.35, 0.28, 0.3], [-4.7, 0.82, 0.24], [5.15, 0.3, 0.34]]) {
      const s = new THREE.Mesh(new THREE.IcosahedronGeometry(sr, 0), M.stone);
      s.position.set(sx2, sy2, -1.0);
      s.rotation.set(rng() * 3, rng() * 3, rng() * 3);
      s.scale.set(1.2, 0.85, 0.9);
      s.castShadow = true;
      g.add(s);
    }
    // 樽 + 輪
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.34, 0.95, 14), M.barrel);
    barrel.position.set(4.75, 0.48, -1.0);
    barrel.castShadow = true;
    g.add(barrel);
    for (const [hy, hr] of [[0.2, 0.365], [0.76, 0.395]]) {
      const hoop = new THREE.Mesh(new THREE.CylinderGeometry(hr, hr, 0.07, 14), M.hoop);
      hoop.position.set(4.75, hy, -1.0);
      g.add(hoop);
    }
    // きのこ (3 本・茶色の笠)
    for (const [mx, ms] of [[-3.2, 1], [-2.85, 0.68], [3.05, 0.85]]) {
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07 * ms, 0.09 * ms, 0.3 * ms, 8), M.stem);
      stem.position.set(mx, 0.15 * ms, -0.95);
      g.add(stem);
      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.17 * ms, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.cap);
      cap.position.set(mx, 0.27 * ms, -0.95);
      g.add(cap);
    }
    // I21 2周目: 小さな木桶 (石の山のそば)
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.21, 0.42, 12), M.barrel);
    bucket.position.set(-3.7, 0.21, -0.95);
    bucket.castShadow = true;
    g.add(bucket);
    const bucketHoop = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.05, 12), M.hoop);
    bucketHoop.position.set(-3.7, 0.3, -0.95);
    g.add(bucketHoop);
    // I21 2周目: 小さなシダ 2 株 (細い錘の束)
    for (const [fx, fs] of [[-2.2, 1], [2.6, 0.8]]) {
      for (const [fa, fl] of [[-0.4, 0.45], [0.35, 0.58]]) {
        const fr = new THREE.Mesh(new THREE.ConeGeometry(0.05 * fs, fl * fs, 5), M.fern);
        fr.position.set(fx + fa * 0.12, fl * fs / 2 + 0.04, -0.95);
        fr.rotation.z = fa;
        g.add(fr);
      }
    }
    // I21 2周目: 苔むいた石の段 (平たい石 + 上に乗る苔)
    const step = new THREE.Mesh(new RoundedBoxGeometry(1.1, 0.3, 0.55, 2, 0.1), M.stone);
    step.position.set(1.5, 0.15, -0.95);
    step.rotation.y = 0.15;
    step.castShadow = true;
    g.add(step);
    const stepMoss = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), M.moss);
    stepMoss.scale.set(1.5, 0.22, 0.8);
    stepMoss.position.set(1.5, 0.3, -0.95);
    g.add(stepMoss);
    // I21 2周目: 光る茸 (樽のそば。かすかな暖かい光。明かり)
    const shStem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.24, 8), M.stem);
    shStem.position.set(4.15, 0.12, -0.9);
    g.add(shStem);
    const shCap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.55), M.glowCap);
    shCap.position.set(4.15, 0.22, -0.9);
    g.add(shCap);
    if (!PLACE_THEMES[1]._shroomTex) {
      PLACE_THEMES[1]._shroomTex = makeGlowTexture('rgba(240,236,200,0.8)', 'rgba(220,210,140,0.25)', 'rgba(200,190,110,0)');
    }
    const shGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: PLACE_THEMES[1]._shroomTex, color: 0xf0e8b8, transparent: true, opacity: 0.16,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    shGlow.name = 'shroom-glow'; // I14 の検査 (橙のハロー) と区別する
    shGlow.scale.set(0.7, 0.7, 1);
    shGlow.position.set(4.15, 0.24, -0.75);
    g.add(shGlow);
    // 苔のぶるす (へりに沿って)
    for (const [mx2, mr] of [[-5.6, 0.4], [-1.2, 0.3], [0.6, 0.34], [2.2, 0.26], [5.7, 0.36]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(mr, 10, 8), M.moss);
      m.scale.set(1.5, 0.32, 0.8);
      m.position.set(mx2, 0.05, -0.95);
      g.add(m);
    }
    // つる (上のへりからさがって、にじんだ葉つき)
    for (const [vx, vlen] of [[-5.4, 2.2], [-4.9, 1.4], [5.3, 1.8], [4.85, 1.1]]) {
      const v = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, vlen, 6), M.vine);
      v.position.set(vx, 10.1 - vlen / 2, -1.0);
      v.rotation.z = (rng() - 0.5) * 0.16;
      g.add(v);
      for (const ly of [0.35, 0.7]) {
        const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), M.moss);
        leaf.scale.set(1.4, 0.5, 0.6);
        leaf.position.set(vx + (ly > 0.5 ? 0.12 : -0.12), 10.1 - vlen * ly, -0.98);
        g.add(leaf);
      }
    }
    // I21 2周目: 蛍 3 匹 (ゆっくりゆらり + ゆっくりな呼吸。明かり。
    // 色は白くしない — I14 の検査 (橙のハロー) と区別される)
    if (!PLACE_THEMES[1]._fireflyTex) {
      PLACE_THEMES[1]._fireflyTex = makeGlowTexture('rgba(240,248,205,0.9)', 'rgba(214,236,150,0.30)', 'rgba(190,220,120,0)');
    }
    for (const [fx2, fy2, fph] of [[-1.6, 6.8, 0.0], [0.9, 7.6, 2.1], [3.4, 6.2, 4.2]]) {
      const ff = new THREE.Sprite(new THREE.SpriteMaterial({
        map: PLACE_THEMES[1]._fireflyTex, color: 0xe8f4c0, transparent: true, opacity: 0.18,
        blending: THREE.AdditiveBlending, depthWrite: false,
      }));
      ff.name = 'firefly';
      ff.scale.set(0.3, 0.3, 1);
      ff.position.set(fx2, fy2, -0.6);
      g.add(ff);
      placeFireflies.push({ sprite: ff, bx: fx2, by: fy2, ph: fph });
    }
  }
  group.add(g);
  // 灯り 2 本 (蔵ごとの位置)
  const lx = place === 2 ? [-2.6, 2.4] : [-2.3, 2.7];
  addLantern(group, lx[0], PLACE_THEMES[place], 0.0);
  addLantern(group, lx[1], PLACE_THEMES[place], 2.1);
}

// 灯りのゆれと呼吸 (transform と透明度だけ。ART: 明滅させない)
function animatePlaceFx() {
  for (const L of placeLanterns) {
    L.group.rotation.z = Math.sin(elapsed * 0.6 + L.ph) * 0.05;
    if (L.glow.material) {
      L.glow.material.opacity = 0.30 + 0.05 * Math.sin(elapsed * 0.8 + L.ph * 1.7);
    }
  }
  // I22: 歯車と砂時計はゆっくり回る (transform だけ)。蔵5 の赤い光は
  // 呼吸 (透明度 ±0.07・0.9 rad/s)。ART: 明滅させない (1 秒に 3 回より遅く)。
  for (const S of placeGears) {
    if (S.swing !== undefined) S.group.rotation.z = Math.sin(elapsed * S.speed + S.ph) * S.swing; // I22 2周目: 振り子と針 (揺れ)
    else if (S.axis === 'y') S.group.rotation.y = elapsed * S.speed + S.ph;
    else S.group.rotation.z = elapsed * S.speed + S.ph;
  }
  for (const E of placeEmbers) {
    if (E.sprite.material) {
      // I22 2周目: base/amp 付き (結晶の光と噴き口は弱い光)
      E.sprite.material.opacity = (E.base !== undefined ? E.base : 0.20) +
        (E.amp !== undefined ? E.amp : 0.07) * Math.sin(elapsed * 0.9 + E.ph);
    }
  }
  // I22 2周目: 湯気・落ちる砂・立ちのぼる火の粒 (transform + 透明度の
  // ループ。端で透明度 0 にもどるので見えない位置で切り上がる。
  // 周期 3 秒以上 — ART: 明滅させない)
  for (const D of placeDrift) {
    const t = (elapsed * D.speed + D.ph) % 1;
    D.sprite.position.x = D.x0 + (D.x1 - D.x0) * t;
    D.sprite.position.y = D.y0 + (D.y1 - D.y0) * t;
    if (D.sprite.material) D.sprite.material.opacity = D.op * Math.sin(Math.PI * t);
  }
  // I21 2周目: 蛍はゆっくりゆらり (transform + 0.5 rad/s の呼吸。
  // ART: 明滅させない — 1 秒に 3 回よりゆっくり)
  for (const F of placeFireflies) {
    F.sprite.position.x = F.bx + Math.sin(elapsed * 0.30 + F.ph) * 0.45;
    F.sprite.position.y = F.by + Math.sin(elapsed * 0.22 + F.ph * 1.7) * 0.28;
    if (F.sprite.material) {
      F.sprite.material.opacity = 0.15 + 0.06 * Math.sin(elapsed * 0.5 + F.ph * 2.3);
    }
  }
}

// 面ごとのシーンを作る
function buildScene(def) {
  if (roomGroup) {
    scene.remove(roomGroup);
    roomGroup.traverse(o => { if (o.geometry) o.geometry.dispose(); });
  }
  roomGroup = new THREE.Group();
  // I24: 前の面の手前パスの代理は消す (持ち手・手・輪は frontScene に残す)
  if (frontScene) {
    for (const po of pinObjects) if (po.front) frontScene.remove(po.front);
  }
  pinObjects = [];
  particleMeshes = {};
  heroGroup = null;
  placeLanterns.length = 0; // I21: 前の面の灯りは消す
  placeGears.length = 0;    // I22: 前の面の歯車と砂時計は消す
  placeEmbers.length = 0;   // I22: 前の面の火の粒は消す
  placeFireflies.length = 0; // I21 2周目: 前の面の蛍は消す
  placeDrift.length = 0;    // I22 2周目: 前の面の湯気と砂の粒と火の粒は消す

  // I21/I22: 蔵ごとの見た目 (5 蔵全部にテーマがある)
  const theme = PLACE_THEMES[def.place] || null;
  const mats = placeMaterials(def.place);
  if (theme) {
    if (!theme._wallTex) {
      theme._wallTex = def.place === 2 ? makeIceWallTexture()
        : def.place === 3 ? makeGearWallTexture()
        : def.place === 4 ? makeSandWallTexture()
        : def.place === 5 ? makeBasaltWallTexture()
        : makeBackWallTexture();
    }
    if (!theme._backdrop) theme._backdrop = makeBackdropTexture(theme.backdrop);
    scene.background = theme._backdrop;
    if (ambLight) { ambLight.color.set(theme.ambient); ambLight.intensity = theme.ambientI; }
  } else {
    if (!bgPlain) bgPlain = makeBackdropTexture();
    scene.background = bgPlain;
    if (ambLight) { ambLight.color.set(0xa8c0ac); ambLight.intensity = 1.25; }
  }

  // 奥の壁 (I06: 影を受ける。I21: 蔵ごとの模様。2 周目: bump map で浮き出し)
  const backTex = theme ? theme._wallTex : makeBackWallTexture();
  let backBump = null;
  if (theme) {
    if (!theme._wallBump) theme._wallBump = makeBumpTexture(backTex.image);
    backBump = theme._wallBump;
  } else {
    backBump = makeBumpTexture(backTex.image);
  }
  const back = new THREE.Mesh(
    new THREE.PlaneGeometry(13.4, 11.4),
    new THREE.MeshStandardMaterial({ map: backTex, bumpMap: backBump, bumpScale: 0.8, roughness: 1 })
  );
  back.position.set(0, 5, -1.4);
  back.receiveShadow = true;
  roomGroup.add(back);

  // 手前の縁 (模型の箱のふち)。I06: 奥に暗い台座 + 4 隅のブロックで厚みを出す
  const frameDefs = [
    { x: 0, y: -0.75, w: 14.4, h: 1.1 },
    { x: 0, y: 10.75, w: 14.4, h: 1.1 },
    { x: -6.75, y: 5, w: 1.1, h: 12.6 },
    { x: 6.75, y: 5, w: 1.1, h: 12.6 },
  ];
  for (const f of frameDefs) {
    // I06 2 周目: 縁を厚く (奥行き 1.0 → 1.35。模型のふちがしっかり見える)
    const m = new THREE.Mesh(new RoundedBoxGeometry(f.w, f.h, 1.35, 3, 0.3), mats.frame);
    m.position.set(f.x, f.y, 1.1);
    m.castShadow = true;
    m.receiveShadow = true;
    roomGroup.add(m);
    // 暗い台座 (少し大きめ・奥) — 縁に段差をつけて厚みを見せる
    const base = new THREE.Mesh(new RoundedBoxGeometry(f.w + 0.5, f.h + 0.5, 0.85, 2, 0.32), mats.frameDark);
    base.position.set(f.x, f.y, 0.5);
    roomGroup.add(base);
  }
  // 4 隅のブロック (模型の角)
  for (const [cx, cy] of [[-6.75, -0.75], [6.75, -0.75], [-6.75, 10.75], [6.75, 10.75]]) {
    // I06 2 周目: 角のブロックも縁と同じく厚く
    const cb = new THREE.Mesh(new RoundedBoxGeometry(1.85, 1.85, 1.7, 3, 0.34), mats.frameDark);
    cb.position.set(cx, cy, 1.2);
    cb.castShadow = true;
    roomGroup.add(cb);
  }

  // 壁 (線分 -> 丸い箱)。I06: 奥に暗い台座板付けて「厚い壁」に見せる
  for (const w of def.walls) {
    const dx = w.x2 - w.x1, dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy);
    // I06 2 周目: 壁を厚く (奥行き 1.1 → 1.4。断面の模型に見える)
    const m = new THREE.Mesh(new RoundedBoxGeometry(len + w.t, w.t, 1.4, 3, Math.min(0.12, w.t * 0.4)), (w.y1 === 0 && w.y2 === 0) ? mats.wallDark : mats.wall);
    m.position.set((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, 0);
    m.rotation.z = Math.atan2(dy, dx);
    m.castShadow = true;
    m.receiveShadow = true;
    roomGroup.add(m);
    // 暗い台座 (2 周目: もっと大きく・もっと奥へ。やわらかい影の受けに見せる)
    const plate = new THREE.Mesh(new RoundedBoxGeometry(len + w.t + 0.5, w.t + 0.5, 0.65, 2, 0.16), mats.wallDark);
    plate.position.set((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2, -0.48);
    plate.rotation.z = Math.atan2(dy, dx);
    plate.receiveShadow = true;
    roomGroup.add(plate);
  }

  // ピン (I06: 太い棒 + 暗い輪郭 + 大きい明るい持ち手。2 周目: もっと太く)
  for (const p of def.pins) {
    const g = new THREE.Group();
    const dx = p.x2 - p.x1, dy = p.y2 - p.y1;
    const len = Math.hypot(dx, dy);
    const ang = Math.atan2(dy, dx);
    const mx = (p.x1 + p.x2) / 2, my = (p.y1 + p.y2) / 2;
    // 暗い台座 (輪郭) — 壁からピンを浮かせて見せる (2 周目: もっと大きく)
    const base = new THREE.Mesh(new RoundedBoxGeometry(len + p.t + 0.44, p.t + 0.44, 0.4, 2, 0.14), pinBaseMat);
    base.rotation.z = ang;
    base.position.z = -0.24;
    g.add(base);
    // 棒 (物理の太さは変えない = 粒が乗る面はそのまま。見かけは太く・奥行きを深く)
    const bar = new THREE.Mesh(new RoundedBoxGeometry(len + p.t + 0.14, p.t + 0.14, 1.45, 3, 0.12), pinBarMat);
    bar.rotation.z = ang;
    bar.castShadow = true;
    g.add(bar);
    // 首轮 (持ち手との間に暗い金。2 周目: 大きい)
    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.38, 16, 12), pinCollarMat);
    collar.position.set(mx, my, 0.66);
    g.add(collar);
    // 暗い輪 (I06 2 周目): 持ち手の後ろの暗い球。輪郭が出て一目で分かる
    const rim = new THREE.Mesh(new THREE.SphereGeometry(0.72, 18, 14), pinBaseMat);
    rim.position.set(mx, my, 0.88);
    g.add(rim);
    // 大きい明るい持ち手 (クリックの的。2 周目: 0.48 → 0.6)
    const handle = new THREE.Mesh(new THREE.SphereGeometry(0.6, 22, 16), pinHandleMat.clone());
    handle.position.set(mx, my, 1.0);
    handle.castShadow = true;
    g.add(handle);
    g.position.set(0, 0, 0);
    roomGroup.add(g);
    // I24: 手前パスの代理 (同じ大きさ・同じ色。depthTest off で一番手)
    const front = new THREE.Mesh(new THREE.SphereGeometry(0.6, 22, 16), pinHandleMat.clone());
    front.material.depthTest = false;
    front.material.depthWrite = false;
    front.renderOrder = 5;
    frontScene.add(front);
    pinObjects.push({
      def: p, group: g, handle, front,
      screen: { x: -9999, y: -9999 }, // 最初の 1 帧は画面外 (誤クリック防止)
      visual: { pulling: false, t: 0, ph: fxRng() * Math.PI * 2 }, // I31: 揺れの位相
    });
  }

  // 粒 (種類ごとの InstancedMesh。水と溶岩は液体として別経路で描く)
  const sphere = new THREE.SphereGeometry(1, 14, 12);
  // I14: 石は角の立った「不規則な面」の二十面体 (flat shading)。球の並びに見せない。
  const stoneGeo = makeStoneGeometry();
  for (const type of PARTICLE_TYPES) {
    const isStone = type === 'stone';
    const mat = isStone
      ? new THREE.MeshStandardMaterial({
          color: 0xffffff, roughness: 0.95, metalness: 0.02, flatShading: true,
        })
      : new THREE.MeshStandardMaterial({
          color: TYPE_COLOR[type],
          roughness: type === 'gold' ? 0.3 : type === 'enemy' ? 0.95 : 0.7,
          metalness: type === 'gold' ? 0.55 : 0.05,
          transparent: false,
          opacity: 1,
          emissive: type === 'gold' ? 0x332200 : 0x000000,
          emissiveIntensity: type === 'gold' ? 0.25 : 0,
          // I17: 宝は表面のぶるすで転がみえる。I25: いたずら者はふわふわの毛texture
          map: type === 'gold' ? goldTex : type === 'enemy' ? enemyFuzzTex : null,
        });
    // stone は sim が作る (水+溶岩) なので、最悪「全部の水+全部の溶岩」が
    // 石になる場合まで余裕を持つ (以前は 16 個しかなく、面4 であふれた)
    const count = isStone
      ? Math.max(16, def.particles.filter(q => q.type === 'water').length +
                       def.particles.filter(q => q.type === 'lava').length)
      : Math.max(1, def.particles.filter(q => q.type === type).length);
    const mesh = new THREE.InstancedMesh(isStone ? stoneGeo : sphere, mat, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count = count;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    roomGroup.add(mesh);
    particleMeshes[type] = mesh;
  }

  // I25: いたずら者の顔 ( calm / surprised )。体の手前の小さい平面。
  // カメラは正面固定なので平面は +z 向きでそのまま見える。敵がいない面は作らない
  // (draw call を増やさない)。renderParticles が毎フレーム matrices を書く。
  const enemyDefs = def.particles.filter(q => q.type === 'enemy');
  if (enemyDefs.length > 0) {
    const faceGeo = new THREE.PlaneGeometry(1, 1);
    // I25 2周目: 顔が 3 種に (calm / surprised / まばたき)
    for (const key of ['faceCalm', 'faceSurprised', 'faceBlink']) {
      const fmesh = new THREE.InstancedMesh(faceGeo, new THREE.MeshBasicMaterial({
        map: key === 'faceCalm' ? enemyFaceCalmTex
          : key === 'faceSurprised' ? enemyFaceSurprisedTex : enemyFaceBlinkTex,
        transparent: true, depthWrite: false,
      }), enemyDefs.length);
      fmesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      fmesh.count = enemyDefs.length;
      fmesh.renderOrder = 3;
      roomGroup.add(fmesh);
      particleMeshes[key] = fmesh;
    }
    // I25 2周目: ふわもこのはこ — 体のまわりのふわふわしたふち
    // (綿ぼこりの輪郭。中心は透明なので体は隠れない。renderOrder 2 = 顔より奥)
    const haloMesh = new THREE.InstancedMesh(faceGeo, new THREE.MeshBasicMaterial({
      map: enemyHaloTex, transparent: true, depthWrite: false, opacity: 0.8,
    }), enemyDefs.length);
    haloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    haloMesh.count = enemyDefs.length;
    haloMesh.renderOrder = 2;
    roomGroup.add(haloMesh);
    particleMeshes.fluffHalo = haloMesh;
  }

  // I21/I22: 置き物・奥の壁の絵・灯り (蔵ごとのテーマがある面は全部)
  if (theme) {
    addWallPainting(roomGroup, def.place);
    addPlaceDecor(roomGroup, def.place);
  }

  // まめあかり (I07: 面を作り直したら顔も待つに戻る・すすは消える)
  heroGroup = makeHero();
  heroGroup.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  roomGroup.add(heroGroup);
  heroMode = 'wait';
  heroModeStart = elapsed;
  heroSooty = false;

  scene.add(roomGroup);

  // 液体 (metaball) の粒スプライト
  buildLiquidMeshes(def);
}

// やわらかい加算スプライトの texture (中心が強くへりは 0)
function makeBlobTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.85)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function setupLiquidGeometry(points, n) {
  const g = new THREE.BufferGeometry();
  const pa = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  const ca = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  pa.setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('position', pa);
  g.setAttribute('color', ca);
  g.setDrawRange(0, 0);
  if (points.geometry && points.geometry.dispose) points.geometry.dispose();
  points.geometry = g;
}

function buildLiquidMeshes(def) {
  if (!liquidScene) {
    liquidScene = new THREE.Scene();
    blobTex = makeBlobTexture();
    const mkMat = (size) => new THREE.PointsMaterial({
      size, map: blobTex, transparent: true,
      depthTest: false, depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexColors: true, toneMapped: false,
    });
    // 水は物理半径 (0.16) の 1.85 倍、溶岩は 1.7 倍のやわらかい場。
    // I05 2 周目: 5 タップのなめかしと合わせて少し広げた (粒同士がつながりやすい)。
    // three の gl_PointSize = size * scale / -z は fov を割らないので
    // 1/tan(fov/2) で world 単位に直す (camera fov は 42 で固定)。
    const fovFix = 1 / Math.tan((42 * Math.PI) / 360);
    waterPoints = new THREE.Points(new THREE.BufferGeometry(), mkMat(0.16 * 1.85 * 2 * fovFix));
    lavaPoints = new THREE.Points(new THREE.BufferGeometry(), mkMat(0.18 * 1.7 * 2 * fovFix));
    waterPoints.frustumCulled = false;
    lavaPoints.frustumCulled = false;
    liquidScene.add(waterPoints);
    liquidScene.add(lavaPoints);
    // 合成クワッド (頂点シェーダは three の定形だけ)
    overlayCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2);
    overlayMat = new THREE.ShaderMaterial({
      uniforms: {
        tField: { value: liquidRT ? liquidRT.texture : null },
        uTime: { value: 0 },
        uStep: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
      },
      vertexShader: OVER_VS,
      fragmentShader: OVER_FS,
      transparent: true, depthTest: false, depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), overlayMat);
    quad.position.z = -0.5;
    overlayScene = new THREE.Scene();
    overlayScene.add(quad);
  }
  const nw = def.particles.filter(q => q.type === 'water').length + 8;
  // I23: 溶岩は「糸を引く落ち方」の trailed 点用に余裕を持つ。
  // I23 2周目: 1 粒につき最大 3 個 (糸が長くなる) → 64 → 96。
  // 本体の点は必ず収まる数なので、残りしか使われない。
  const nl = def.particles.filter(q => q.type === 'lava').length + 8 + 96;
  setupLiquidGeometry(waterPoints, nw);
  setupLiquidGeometry(lavaPoints, nl);
}

// state の水と溶岩を場スプライトの位置・色 (R=水 / G=溶岩) として書き込む
function updateLiquidField(state) {
  if (!liquidScene) return;
  const wa = waterPoints.geometry.attributes;
  const la = lavaPoints.geometry.attributes;
  let nw = 0, nl = 0;
  if (state) {
    for (const p of state.particles) {
      if (!p.active) continue;
      // I23 2周目: 「ため」の間の呼吸の揺れ (絵だけ・sim は触らない)。
      // 抜いたピンから少し遠い粒は少し後に落ちるので、そのあいだ小さく震える。
      // 振幅 0.018/0.014 world (粒の半径 0.16/0.18 の 1/10 未満 = 位置は実物とほぼ同じ)。
      let ox = 0, oy = 0;
      if (p.holdLeft > 0 && (p.vx * p.vx + p.vy * p.vy) < HOLD_SPEED * HOLD_SPEED) {
        ox = Math.sin(elapsed * 34 + p.id * 2.13) * 0.018;
        oy = Math.cos(elapsed * 29 + p.id * 1.71) * 0.014;
      }
      if (p.type === 'water' && nw * 3 + 2 < wa.position.array.length) {
        wa.position.array[nw * 3] = p.x + ox;
        wa.position.array[nw * 3 + 1] = p.y + oy;
        wa.position.array[nw * 3 + 2] = 0;
        wa.color.array[nw * 3] = 1;
        nw++;
      } else if (p.type === 'lava' && nl * 3 + 2 < la.position.array.length) {
        la.position.array[nl * 3] = p.x + ox;
        la.position.array[nl * 3 + 1] = p.y + oy;
        la.position.array[nl * 3 + 2] = 0;
        la.color.array[nl * 3 + 1] = 1;
        nl++;
        // I23: 糸を引く落ち方 (とろっと)。速く落ちている溶岩の後ろに
        // 引きずる点を足し、metaball の場が縦の糸に延ばす。
        // I23 2周目: 2 個 → 3 個・間隔を k^1.3 で広げる (本体のすぐ上は太く、
        // 上に行くほど細くなる糸)・しきい -1.5 → -1.2 (やや slow な落下でも糸が立つ)。
        // 遅い溶岩では点粒がほぼ重なって糸にならない (速さで長さが決まる)。
        if (p.vy < -1.2) {
          for (let k = 1; k <= 3 && nl * 3 + 2 < la.position.array.length; k++) {
            const f = Math.pow(k, 1.3) * 3.2;
            la.position.array[nl * 3] = p.x - p.vx * DT * f;
            la.position.array[nl * 3 + 1] = p.y - p.vy * DT * f;
            la.position.array[nl * 3 + 2] = 0;
            la.color.array[nl * 3 + 1] = 1;
            nl++;
          }
        }
      }
    }
  }
  waterPoints.geometry.setDrawRange(0, nw);
  lavaPoints.geometry.setDrawRange(0, nl);
  wa.position.needsUpdate = true;
  wa.color.needsUpdate = true;
  la.position.needsUpdate = true;
  la.color.needsUpdate = true;
}

// I07: まめあかりの 4 つの顔と動き (待つ / どきどき / 大喜び / 失敗)。
// 判定とアニメは renderHero のみ。物理 (sim.js) は触らない。
let heroMode = 'wait';        // wait | nervous | joy | fail
let heroModeStart = 0;        // この顔になり始めた elapsed
let heroSooty = false;        // 失敗のすす (面を作り直したら消える)

// 溶岩がまめあかりに近いか (0=遠い .. 1=すぐそば)。どきどきの強さにも使う。
function lavaNearHero(state) {
  if (!state) return 0;
  const h = state.hero;
  let best = 1e9;
  for (const p of state.particles) {
    if (!p.active || p.type !== 'lava') continue;
    const d = Math.hypot(p.x - h.x, p.y - h.y);
    if (d < best) best = d;
  }
  if (best > 2.0) return 0;
  return Math.min(1, (2.0 - best) / 1.6);
}

// 灯りのやわらかな光のハロー (canvas の radial gradient)。I21: 色を指定できる。
function makeGlowTexture(inner, mid, outer) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, inner || 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.4, mid || 'rgba(255,224,150,0.35)');
  grad.addColorStop(1, outer || 'rgba(255,200,96,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}

function makeHero() {
  const g = new THREE.Group();
  const rng = mulberry(11);

  // 豆の形の体: 重なった 2 個の球 (豆の silhouette)。失敗用にすす素材と差し替え可能。
  const bodyGeo = new THREE.SphereGeometry(0.5, 24, 20);
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf5d998, roughness: 0.6 });
  const sootMat = new THREE.MeshStandardMaterial({ color: 0x8f8578, roughness: 0.95 });
  const bodyLow = new THREE.Mesh(bodyGeo, bodyMat);
  bodyLow.scale.set(1.02, 0.92, 0.85);
  bodyLow.position.set(0, -0.2, 0);
  bodyLow.name = 'body';
  g.add(bodyLow);
  const bodyUp = new THREE.Mesh(bodyGeo, bodyMat);
  bodyUp.scale.set(0.86, 1.02, 0.78);
  bodyUp.position.set(0, 0.24, 0);
  bodyUp.name = 'body';
  g.add(bodyUp);

  // 頭の小さな灯り: 軸 + 灯り + 光 + やわらかいハロー (sprite)
  const stem = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.05, 0.16, 8),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 })
  );
  stem.position.set(0, 0.62, 0);
  g.add(stem);
  const lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.14, 14, 12),
    new THREE.MeshStandardMaterial({ color: 0xffe27a, emissive: 0xffb62e, emissiveIntensity: 1.4, roughness: 0.4 })
  );
  lamp.position.set(0, 0.76, 0);
  g.add(lamp);
  const lampLight = new THREE.PointLight(0xffc860, 0.95, 4.4, 1.8); // I26: まめあかりの灯りの光を強く・広く
  lampLight.position.set(0, 0.78, 0.3);
  g.add(lampLight);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeGlowTexture(), color: 0xffc860, transparent: true, opacity: 0.55,
    blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  glow.scale.set(0.85, 0.85, 1);
  glow.position.set(0, 0.76, 0.35);
  g.add(glow);

  // 大きな目 (I07 2周目: もう一段大きく + てん)。瞳とてんは base 位置を userData に持つ。
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x222222, roughness: 0.4 });
  const sparkMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.2, emissive: 0x999999, emissiveIntensity: 0.4,
  });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 12), eyeMat);
    eye.position.set(side * 0.19, 0.16, 0.37);
    eye.scale.set(1, 1.3, 0.55);
    eye.name = 'eye';
    g.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.072, 10, 8), pupilMat);
    pupil.position.set(side * 0.19, 0.15, 0.46);
    pupil.name = 'pupil';
    pupil.userData.bx = side * 0.19;
    pupil.userData.by = 0.15;
    g.add(pupil);
    const spark = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), sparkMat);
    spark.position.set(side * 0.19 + 0.03, 0.19, 0.51);
    spark.name = 'sparkle';
    spark.userData.bx = side * 0.19 + 0.03;
    spark.userData.by = 0.19;
    g.add(spark);
  }

  // 小さな口
  const mouth = new THREE.Mesh(
    new THREE.SphereGeometry(0.05, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x8a5a30, roughness: 0.6 })
  );
  mouth.position.set(0, -0.1, 0.42);
  mouth.scale.set(1.4, 0.7, 0.5);
  mouth.name = 'mouth';
  g.add(mouth);

  // I07 2周目: まめあかりを一段良く — 足・手・眉・ほっぺ・灯りの笠・汗だく・めぐるぐるの星
  const limbMat = new THREE.MeshStandardMaterial({ color: 0xecc983, roughness: 0.65 });
  // 小さな足 (2 個)
  for (const side of [-1, 1]) {
    const foot = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), limbMat);
    foot.position.set(side * 0.24, -0.62, 0.12);
    foot.scale.set(1.0, 0.62, 1.25);
    foot.name = 'foot';
    foot.userData.side = side;   // 回 55: 大喜びの足ばね用
    foot.userData.by = -0.62;
    g.add(foot);
  }
  // 小さな手 (2 個) — 顔ごとの動きは renderHero
  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), bodyMat);
    arm.position.set(side * 0.5, -0.08, 0.14);
    arm.scale.set(0.85, 1.25, 0.85);
    arm.name = 'arm';
    arm.userData.side = side;
    arm.userData.by = -0.08;
    g.add(arm);
  }
  // 眉 (2 本) — 困り/喜び/失敗で角度と高さを変える
  const browMat = new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.7 });
  for (const side of [-1, 1]) {
    const brow = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.035, 0.035, 1, 0.012), browMat);
    brow.position.set(side * 0.19, 0.4, 0.42);
    brow.name = 'brow';
    brow.userData.side = side;
    brow.userData.by = 0.4;
    g.add(brow);
  }
  // ほっぺ (2 枚) — 大喜びの時に強くなる
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf2a3a0, roughness: 0.8, transparent: true, opacity: 0.45 });
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), cheekMat);
    cheek.position.set(side * 0.31, -0.03, 0.36);
    cheek.scale.set(1, 0.62, 0.4);
    cheek.name = 'cheek';
    g.add(cheek);
  }
  // 灯りの笠 (灯りの上の小さな円すい)
  const cap = new THREE.Mesh(
    new THREE.ConeGeometry(0.075, 0.09, 10),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 })
  );
  cap.position.set(0, 0.9, 0);
  cap.name = 'cap';
  g.add(cap);
  // どきどきの汗だく (nervous の時だけ見える)
  const sweat = new THREE.Mesh(
    new THREE.SphereGeometry(0.055, 10, 8),
    new THREE.MeshStandardMaterial({
      color: 0xa8dcff, roughness: 0.25, emissive: 0x3a6a8a, emissiveIntensity: 0.25,
      transparent: true, opacity: 0.9,
    })
  );
  sweat.position.set(0.3, 0.62, 0.3);
  sweat.scale.set(0.8, 1.15, 0.8);
  sweat.name = 'sweat';
  sweat.visible = false;
  g.add(sweat);
  // 失敗のめぐるぐるの星 (2 個・頭のまわりを回る)
  for (let i = 0; i < 2; i++) {
    const star = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.06, 0),
      new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffc832, emissiveIntensity: 0.8, roughness: 0.4 })
    );
    star.name = 'dizzy';
    star.visible = false;
    g.add(star);
  }

  // すすのぶるす (失敗の時にだけ見える)
  const sootGeo = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 7; i++) {
    const s = new THREE.Mesh(sootGeo, new THREE.MeshStandardMaterial({ color: 0x35322c, roughness: 1 }));
    const a = rng() * Math.PI * 2;
    const rr = 0.1 + rng() * 0.24;
    s.position.set(Math.cos(a) * rr, -0.2 + rng() * 0.6, 0.3 + rng() * 0.12);
    const k = 0.05 + rng() * 0.05;
    s.scale.set(k, k * (0.7 + rng() * 0.5), k * 0.5);
    s.name = 'soot';
    s.visible = false;
    g.add(s);
  }

  // くしゃみの粉むれ (失敗のくしゃみ中だけ見える)
  for (let i = 0; i < 8; i++) {
    const p = new THREE.Mesh(
      new THREE.SphereGeometry(0.055, 8, 6),
      new THREE.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 1, transparent: true, opacity: 0.85 })
    );
    p.name = 'puff';
    p.visible = false;
    p.userData.vx = (rng() - 0.5) * 2.4;
    p.userData.vy = 0.4 + rng() * 1.2;
    p.userData.vz = 0.6 + rng() * 0.8;
    g.add(p);
  }

  g.userData.lamp = lamp;
  g.userData.lampLight = lampLight;
  g.userData.glow = glow;
  g.userData.bodyMeshes = [bodyLow, bodyUp];
  g.userData.bodyMat = bodyMat;
  g.userData.sootMat = sootMat;
  g.userData.mouth = mouth;
  g.userData.sweat = sweat;
  return g;
}

// ---------- I14: 固まる瞬間 (湯気・橙の光・石のはじけ) ----------
// 水と溶岩が触れると sim.js ですでに石になる。絵の側で、その刻みに 3 つを足す:
//   1) 石が「触れた所から」広がる: 今フレームに固まった粒の重心 (接触点) を求め、
//      中心から遠い石ほど遅れて育つ (遅れ = 距離 × 0.10 秒・上限 0.30 秒)。
//      育つ間は小さいまま (0.42 倍) なので「所から石が増えていく」に見える。
//   2) 湯気が上がる (接触点に 3〜4 個のぶるす稍稍づらして現れ、1.5 秒ほど
//      上がって・ゆれながら・回りながら・広がって消える)。透明度は低く (≤0.42)。
//   3) 橙の光がすっと消える: 接触点に橙のハローが 1 つ (0.8 秒でフェード)。
//      石 itself にも固まったては薄い橙を残し 0.7 秒で灰色へ冷める。
//      溶岩の PointLight も frame でなめらかに 0 へ寄せる (I26)。
// 石の本体は random な回り・大きさ・色つきの「不規則な面」の二十面体
// (makeStoneGeometry / renderParticles 参照) で、1.45 倍の重なり。
// 「粒の並び」ではなく「ひとかたまりの砕けた石」に見える。
// 全部絵の側。sim の計算には影響しない (hash は変わらない)。
const steamPool = [];
const glowPool = [];
const prevTypes = new Map();       // 粒 id -> 前のフレームの type
const stoneFreezeAt = new Map();  // 粒 id -> 石になったときの elapsed
const fxRng = mulberry(913);      // 演出の乱数 (表示用。sim の rng とは無関係)

function makeSteamTexture() {
  // I14 2 周目: 縁をやわらかく (3 段の gradiente) — 丸い粒ではなく雲のぶるす。
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 68, 4, 64, 64, 60);
  grad.addColorStop(0, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.45, 'rgba(242,248,245,0.30)');
  grad.addColorStop(0.78, 'rgba(236,244,241,0.10)');
  grad.addColorStop(1, 'rgba(232,242,239,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

// I14 2 周目: 不規則な石の面。二十面体の頂点を決定論的にずらす
// (同じ位置の重複頂点は同じ変位 → 割れ目なし)。flat shading と合わせて
// 「砕けた石」の形にする。node のスタブは IcosahedronGeometry に attributes が
// 無いので、その時は変位を skipped (検査を壊さない)。
function makeStoneGeometry() {
  const geo = new THREE.IcosahedronGeometry(1, 0);
  const pos = geo.attributes && geo.attributes.position;
  if (pos && pos.array) {
    const a = pos.array;
    for (let i = 0; i < a.length; i += 3) {
      const x = a[i], y = a[i + 1], z = a[i + 2];
      const h = Math.abs(Math.sin(
        Math.round(x * 97) * 12.9898 + Math.round(y * 97) * 78.233 + Math.round(z * 97) * 37.719
      ) * 43758.5453) % 1;
      const f = 0.74 + h * 0.5; // 0.74〜1.24 倍 (頂点ごとに角の出方を変える)
      a[i] = x * f; a[i + 1] = y * f; a[i + 2] = z * f;
    }
    pos.needsUpdate = true;
    if (geo.computeVertexNormals) geo.computeVertexNormals();
  }
  return geo;
}

function makeOrangeGlowTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 1, 32, 32, 31);
  grad.addColorStop(0, 'rgba(255,176,84,0.9)');
  grad.addColorStop(0.45, 'rgba(255,116,32,0.38)');
  grad.addColorStop(1, 'rgba(255,90,20,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function initFreezeFx() {
  const steamTex = makeSteamTexture();
  const glowTex = makeOrangeGlowTexture();
  // 湯気 (scene 直置き。buildScene の作り直しでは消えない)
  // I14 2 周目: 36 → 44 (固まる出来事が重なっても汤気が途切れにくい)
  for (let i = 0; i < 44; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: steamTex, color: 0xdfe8e4, transparent: true, opacity: 0, depthWrite: false,
    }));
    s.visible = false;
    scene.add(s);
    steamPool.push({ sprite: s, active: false, t: 0, delay: 0, life: 1, x: 0, y: 0, vy: 1, sway: 0, ph: 0, vr: 0, rot: 0, maxOp: 0.4 });
  }
  // 橙のハロー (固まった所の光がすっと消える)。I14 2 周目: life 0.55 → 0.8 秒。
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, color: 0xffffff, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    glowPool.push({ sprite: s, active: false, t: 0, life: 0.8 });
  }
}

function resetFreezeFx() {
  prevTypes.clear();
  stoneFreezeAt.clear();
  for (const p of steamPool) { p.active = false; p.sprite.visible = false; }
  for (const p of glowPool) { p.active = false; p.sprite.visible = false; }
  resetSplashFx(); // I23: 面を変えたら前の面のしずくと vy の記憶も消す
}

function spawnFreezeFx(x, y, n) {
  // I14 2 周目: 湯気は「接触点 (一群の重心)」に 3〜4 個、稍稍づらして上がる。
  // 粒ごとに出していた 1 周目より、所が「ふ〜」と湯気を立てる。
  const puffs = n >= 6 ? 4 : 3;
  for (let i = 0; i < puffs; i++) {
    const p = steamPool.find(q => !q.active);
    if (!p) break;
    p.active = true; p.t = 0;
    p.delay = i * (0.10 + fxRng() * 0.06); // 稍稍づらして上がる
    p.life = 0.95 + fxRng() * 0.45; // 最長 1.4 秒 (delay 最大 0.48 を足しても 2 秒未満)
    p.x = x + (fxRng() - 0.5) * 0.5;
    p.y = y + (fxRng() - 0.5) * 0.3;
    p.vy = 0.55 + fxRng() * 0.45; // ゆっくり上がる (1 周目より遅い)
    p.sway = 0.22 + fxRng() * 0.3;
    p.ph = fxRng() * Math.PI * 2;
    p.vr = (fxRng() - 0.5) * 1.2; // 回転のゆらぎ
    p.rot = fxRng() * Math.PI * 2;
    p.maxOp = 0.30 + fxRng() * 0.12; // 白く光らせない (透明度は低いまま)
    p.sprite.visible = false; // delay の間は隠す (animateFreezeFx が表示)
  }
  // 橙のハロー: 接触点に 1 つ (粒ごとでなく一群につき 1 つ)。広がってすっと消える。
  const g = glowPool.find(q => !q.active);
  if (g) {
    g.active = true; g.t = 0;
    g.sprite.position.set(x, y, 0.5);
    g.sprite.visible = true;
  }
}

function detectFreezes(state) {
  // 今フレームに石になった粒を見る (type の変化で検出)。
  // renderParticles の前に呼ぶ: 石が最初に見える刻みから「はじけ」が始まるように。
  if (!state) return;
  const fresh = [];
  for (const p of state.particles) {
    if (!p.active) continue;
    const prev = prevTypes.get(p.id);
    prevTypes.set(p.id, p.type);
    if (p.type === 'stone' && prev && prev !== 'stone') fresh.push(p);
  }
  if (fresh.length === 0) return;
  // I14 2 周目: 接触点 = 今固まった粒の重心。石はそこを中心に外へ向かって
  // 育つ (遠い石ほど遅れて育つ = 遅れを stoneFreezeAt に焼き込む)。
  let cx = 0, cy = 0;
  for (const p of fresh) { cx += p.x; cy += p.y; }
  cx /= fresh.length; cy /= fresh.length;
  for (const p of fresh) {
    const d = Math.hypot(p.x - cx, p.y - cy);
    stoneFreezeAt.set(p.id, elapsed + Math.min(0.30, d * 0.10));
  }
  spawnFreezeFx(cx, cy, fresh.length);
}

function animateFreezeFx(dt) {
  // 湯気: 遅れて現れ、ゆっくり上がり、ゆれながら回りながら広がり、消える
  for (const p of steamPool) {
    if (!p.active) continue;
    p.t += dt;
    if (p.t < p.delay) continue; // 稍稍づらしのぶるすは まだ隠れたまま
    const k = (p.t - p.delay) / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.y += p.vy * dt * (1 - 0.4 * k); // 上がりがゆっくり (高所ほど遅い)
    p.x += Math.sin(p.t * 2.6 + p.ph) * p.sway * dt;
    p.rot += p.vr * dt;
    const sc = 0.24 + k * 0.75; // 1 周目より大きく広がる (雲のよう)
    p.sprite.position.set(p.x, p.y, 0.6);
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.rotation = p.rot;
    p.sprite.material.opacity = p.maxOp * (k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8);
    p.sprite.visible = true;
  }
  // 橙のハロー: 広がって、すっと消える (0.8 秒・1 周目より少し長い)
  for (const p of glowPool) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    const sc = 0.55 + k * 1.0;
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.opacity = 0.55 * (1 - k) * (1 - k);
  }
}

// ---------- I23: 水しぶき (当たる所からしずくが散る) ----------
// 全部絵の側 (sim.js は触らない)。速く落ちていた水粒が急に減速する
// (床・池・山に当たる) 刻みを検出して、小さいしずくを散らす。
// 透明度は低く (max 0.40・ART: 白く光らせない)、サイズも很小。
const splashPool = [];
const prevWaterVy = new Map();   // 粒 id -> 前のフレームの vy

function makeSplashTexture() {
  const c = document.createElement('canvas');
  c.width = 32; c.height = 32;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(226,246,248,0.85)');
  grad.addColorStop(0.5, 'rgba(158,218,224,0.32)');
  grad.addColorStop(1, 'rgba(120,200,210,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function initSplashFx() {
  const tex = makeSplashTexture();
  for (let i = 0; i < 28; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xcfeef2, transparent: true, opacity: 0, depthWrite: false,
    }));
    s.name = 'splash-droplet'; // 点検の検査が名前で見られるように (I21 の教訓)
    s.visible = false;
    scene.add(s);
    splashPool.push({ sprite: s, active: false, t: 0, life: 0.5, x: 0, y: 0, vx: 0, vy: 0, sc: 0.13 });
  }
}

function resetSplashFx() {
  prevWaterVy.clear();
  for (const p of splashPool) { p.active = false; p.sprite.visible = false; }
}

function detectSplashes(state) {
  // 速く落ちていた (前のフレームの vy < -2.2) が急に減速した (vy > -0.9)
  // 水粒 = 当たった。1 帧 5 回まで。
  // I23 2周目: 衝突の強さ (hard) を見てしずくの数と速さを広げる。
  //   弱い衝突: 2〜3 粒・小さく短い。強い衝突: 3〜4 粒・速く遠く・少し大きい。
  if (!state) return;
  let budget = 5;
  for (const p of state.particles) {
    if (!p.active || p.type !== 'water') continue;
    const prev = prevWaterVy.get(p.id);
    prevWaterVy.set(p.id, p.vy);
    if (prev === undefined) continue;
    if (prev < -2.2 && p.vy > -0.9 && budget > 0) {
      budget--;
      const hard = Math.min(1, (-prev - 2.2) / 2.5); // 強さ 0..1 (速さ 2.2 → 4.7 で最大)
      const n = 2 + (fxRng() < 0.35 + hard * 0.45 ? 1 : 0)
                   + (hard > 0.55 && fxRng() < 0.5 ? 1 : 0);
      for (let i = 0; i < n; i++) {
        const sp = splashPool.find(q => !q.active);
        if (!sp) break;
        sp.active = true; sp.t = 0;
        sp.life = 0.35 + fxRng() * 0.25;
        sp.x = p.x + (fxRng() - 0.5) * 0.2;
        sp.y = p.y + p.r * 0.5;
        const dir = fxRng() < 0.5 ? -1 : 1;
        // I23 2周目: 強い衝突ほど速く遠く散る (ART: 水しぶきの手ざわり)。
        sp.vx = dir * (0.35 + fxRng() * 0.9) * (0.85 + hard * 0.7);
        sp.vy = (0.9 + fxRng() * 1.3) * (0.8 + hard * 0.8);
        sp.sc = 0.11 + fxRng() * 0.05 + hard * 0.04; // しずくの大きさ
        sp.sprite.visible = true;
      }
    }
  }
}

function animateSplashFx(dt) {
  // しずく: 放物線で散って、shrinking して消える (大きさは衝突ごとに違う)
  for (const p of splashPool) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.vy -= 9 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    const sc = p.sc * (1 - k * 0.4);
    p.sprite.position.set(p.x, p.y, 0.55);
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.opacity = 0.4 * (1 - k);
  }
}

// ---------- I17: 宝の粒 (転がって積もる・きらめき・届く・数ではね) ----------
// 全部絵の側 (sim.js は触らない)。hash・早送り・画面遊びの一致は無傷。
//  1) 転がる: 水平移動を蓄積して回り (goldRoll) にする。表面にくぼみと
//     ぶるす (goldTex) なので、回りが「玉の滑動」でなく見える。
//  2) 積もる (2 周目): 着地の衝撃 (前の速さ) を つぶれ方の強さ (goldLandImp)
//     として残し、「つぶれる → はんねる (伸びる) → すわる」の 0.26 秒。
//     強い衝撃ほど大きく。着地の刻みに小さいきらめきが 1〜2 個 (積もる合図)。
//  3) きらめき (2 周目): 転がる宝 + 着地たての宝から小さなきらめき
//     (sparklePool)。sprite ごとに 回り (rot0/vr) と小さなきらめき (tw) と
//     色のごく少しのちがい (金 mostly・薄い金は 28%)。
//  4) 届く (2 周目): 4 粒がまめあかりへ 吸い込まれ (流れ込む) →
//     大きめの光点 → 6 粒のはじけ (少し遅れて順に) + 暖かいハロー 1 個
//     (goldHaloPool・透明度 0.30 以下 = 白く飛ばない)。続けて届くと
//     (0.9 秒以内) 演出が少し強くなる (goldStreak)。
//     まめあかりが少しはねる (heroEatAt) + てんが輝く + ほっぺが赤っぽく。
//     届いた数がはねる (goldCountPopT → HUD の #gold-count・
//     1 → 1.45 → 0.96 → 1 の はね + 浮き + 小さな傾き + 短い明色)。
const goldRoll = new Map();      // 粒 id -> 蓄積した回り角
const prevGoldX = new Map();     // 粒 id -> 前のフレームの x
const prevGoldSpd = new Map();   // 粒 id -> 前のフレームの速さ
const goldLandAt = new Map();    // 粒 id -> 着地したときの elapsed
const goldLandImp = new Map();   // I17 2周目: 粒 id -> 着地の衝撃 (0..1)
const sparklePool = [];          // きらめき sprite (転がり・着地・届いたはじけ)
const goldHaloPool = [];         // I17 2周目: 届いた時の暖かいハロー
let heroEatAt = -10;             // 宝が届いた elapsed (はね演出)
let goldCountPopT = -1;          // 数のはねの経過 (-1 = はねていない)
let goldStreak = 0;              // I17 2周目: 続けて届いた数 (演出が少し强くなる)
let lastGoldArriveAt = -10;      // I17 2周目: 前に届いた elapsed

function makeGoldTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  const rng = mulberry(23);
  // くぼみ (少し暗い) と ぶるす (明るい): 回りが目立つように (控えめに)
  for (let i = 0; i < 9; i++) {
    g.fillStyle = `rgba(150,110,30,${0.10 + rng() * 0.10})`;
    g.beginPath();
    g.arc(rng() * 64, rng() * 64, 3 + rng() * 6, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 7; i++) {
    g.fillStyle = `rgba(255,250,220,${0.35 + rng() * 0.25})`;
    g.beginPath();
    g.arc(rng() * 64, rng() * 64, 1.5 + rng() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSparkleTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  // 中心の光点
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 12);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(255,244,200,0.55)');
  grad.addColorStop(1, 'rgba(255,244,200,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  // 4 本の星 (細い、くびれたひし形)
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.moveTo(32, 5);
  g.quadraticCurveTo(34.5, 29.5, 59, 32);
  g.quadraticCurveTo(34.5, 34.5, 32, 59);
  g.quadraticCurveTo(29.5, 34.5, 5, 32);
  g.quadraticCurveTo(29.5, 29.5, 32, 5);
  g.fill();
  return new THREE.CanvasTexture(c);
}

function initGoldFx() {
  const tex = makeSparkleTexture();
  // scene 直置き (buildScene の作り直しでは消えない)
  for (let i = 0; i < 26; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffe08a, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    sparklePool.push({ sprite: s, active: false, t: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, size: 0.2 });
  }
}

function resetGoldFx() {
  goldRoll.clear(); prevGoldX.clear(); prevGoldSpd.clear(); goldLandAt.clear();
  goldLandImp.clear();
  for (const p of sparklePool) { p.active = false; p.sprite.visible = false; }
  for (const p of goldHaloPool) { p.active = false; p.sprite.visible = false; }
  heroEatAt = -10;
  goldCountPopT = -1;
  goldStreak = 0;
  lastGoldArriveAt = -10;
}

// I17 2周目: 届いた時の暖かいハロー (sparkle とは別のやわらかい光。
// 透明度 0.30 以下 = 白く飛ばない・ART)。加算ブレンディング。
function initGoldHaloFx() {
  const tex = makeGlowTexture('rgba(255,246,220,0.9)', 'rgba(255,214,140,0.38)', 'rgba(255,190,110,0)');
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffd9a0, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    goldHaloPool.push({ sprite: s, active: false, t: 0, life: 1, boost: 1 });
  }
}

function spawnGoldHaloFx(x, y, boost) {
  const p = goldHaloPool.find(q => !q.active);
  if (!p) return;
  p.active = true; p.t = 0; p.life = 0.55; p.boost = boost;
  p.sprite.visible = true;
  p.sprite.position.set(x, y, 0.58);
  p.sprite.scale.set(0.01, 0.01, 1);
  p.sprite.material.opacity = 0;
}

function animateGoldHaloFx(dt) {
  for (const p of goldHaloPool) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    const e = 1 - (1 - k) * (1 - k); // ease-out で広がる
    const s = (0.45 + 1.25 * e) * Math.min(1.4, p.boost);
    p.sprite.scale.set(s, s, 1);
    p.sprite.material.opacity = 0.30 * (1 - k) * (1 - k) * Math.min(1.3, p.boost);
  }
}

// I17 2周目: delay (待ち)・回り (rot0/vr)・きらめきの位相 (tw)・色のちがい。
// delay の間は隠れている (届いた時の「吸い込み → はじけ」の順に使う)。
function spawnGoldSparkle(x, y, size, life, vx, vy, delay) {
  const p = sparklePool.find(q => !q.active);
  if (!p) return;
  const d = delay || 0;
  p.active = true; p.t = -d; p.life = life;
  p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.size = size;
  p.rot0 = fxRng() * Math.PI * 2;
  p.vr = (fxRng() - 0.5) * 5;    // 昇りながらのろのろ回る
  p.tw = fxRng() * Math.PI * 2;  // 小さいきらめきの位相
  p.sprite.visible = d <= 0;
  // 色のごく少しのちがい (金 mostly・薄い金)。stub では数値のまま。
  const col = fxRng() < 0.28 ? 0xfff2c2 : 0xffe08a;
  const c = p.sprite.material.color;
  if (c && typeof c.setHex === 'function') c.setHex(col);
  else p.sprite.material.color = col;
  p.sprite.material.rotation = p.rot0;
}

// 転がっている宝から時々、小さなきらめき rises する (レート制限。同時 12 個まで)。
// I17 2周目: 着地たての宝 (0.4 秒以内) からも少しだけ (積もった合図)。
// それ以外の止まった宝では出さない (win 画面でにぎやかにしない・ART)。
function emitGoldSparkles(state, dt) {
  if (!state) return;
  let activeN = 0;
  for (const p of sparklePool) if (p.active) activeN++;
  if (activeN >= 12) return;
  for (const p of state.particles) {
    if (!p.active || p.type !== 'gold') continue;
    const sp = Math.hypot(p.vx, p.vy);
    const t0 = goldLandAt.get(p.id);
    const fresh = t0 !== undefined && elapsed - t0 < 0.4;
    if ((sp > 0.35 || fresh) && fxRng() < dt * (sp > 0.35 ? 0.9 : 0.45)) {
      spawnGoldSparkle(
        p.x + (fxRng() - 0.5) * 0.2, p.y + (fxRng() - 0.5) * 0.2,
        0.13 + fxRng() * 0.09, 0.4 + fxRng() * 0.25,
        (fxRng() - 0.5) * 0.2, 0.25 + fxRng() * 0.25
      );
    }
  }
}

// 届いた流れ込み (2 周目): まず 4 粒が外からまめあかりへ吸い込まれ
// (流れ込む) → 0.16 秒後に大きめの光点 → 0.18 秒から 6 粒が散る。
// boost は続けて届いた時の強さ (1〜1.45)。最長の寿命は 0.79 秒未満
// (smoke の「1 秒後に消えている」検査の余裕)。
function spawnGoldArriveFx(x, y, boost) {
  const b = Math.min(1.45, boost || 1);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + fxRng() * 0.8;
    const r = 0.75 + fxRng() * 0.3;
    spawnGoldSparkle(x + Math.cos(a) * r, y + 0.25 + Math.sin(a) * r * 0.7,
      0.13 + fxRng() * 0.06, 0.26,
      -Math.cos(a) * r * 3.4, -Math.sin(a) * r * 2.6);
  }
  spawnGoldSparkle(x, y + 0.35, 0.5 * b, 0.38, 0, 0.5, 0.16);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + fxRng() * 0.6;
    const sp = (1.1 + fxRng() * 1.1) * b;
    spawnGoldSparkle(x, y + 0.3, (0.15 + fxRng() * 0.1) * b, 0.4 + fxRng() * 0.15,
      Math.cos(a) * sp, Math.sin(a) * sp * 0.8 + 0.6, 0.18 + i * 0.012);
  }
  spawnGoldHaloFx(x, y + 0.2, b);
}

function animateGoldFx(dt, state, emit) {
  // emit は「刻んでいる間だけ」真 (win/lose/paused では新しいきらめきを出さない)。
  if (emit) emitGoldSparkles(state, dt);
  animateGoldHaloFx(dt);
  for (const p of sparklePool) {
    if (!p.active) continue;
    p.t += dt;
    if (p.t < 0) continue; // delay の待ち (隠れたまま)
    p.sprite.visible = true;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - Math.min(1, dt * 3); // 減速してすわる
    p.vy *= 1 - Math.min(1, dt * 3);
    const sc = p.size * Math.sin(Math.PI * k); // 育ってしぼむ
    p.sprite.position.set(p.x, p.y, 0.6);
    p.sprite.scale.set(sc, sc, 1);
    // I17 2周目: のろのろ回り + 小さいきらめき (明滅ではなくゆらぎ)
    p.sprite.material.rotation = p.rot0 + p.vr * p.t;
    const twk = 0.84 + 0.16 * Math.sin(p.t * 26 + p.tw);
    p.sprite.material.opacity = 0.55 * Math.sin(Math.PI * k) * twk;
  }
}

// ---------- I31: ピンを抜く瞬間 (しゅっと滑る + 小さな揺れ + 穴から光) ----------
// ART: 「ピン: 抜くと、しゅっと滑って出ていく。」抜く瞬間が一番楽しい所。
//  1) 滑り (animatePins): まず少しゆるめて (引き方向へ少し沈む) から
//     ease-out でしゅっと滑って出る。引き方向に垂直な小さな揺れ
//     (減衰。続けて抜くと少し大きくなる)。透明度は後半で薄くなる。
//  2) 穴から光 (spawnHoleGlowFx): ピンが出ていくと、ピンが居た槽
//     (線分) にそって暖かい光が漏れる。やわらかい光 3 個がずれて
//     育って消える (加算・透明度 0.4 以下 = 白く飛ばない。ART)。
//  3) 続けて抜く (onPointerDown): 1.6 秒以内に次を抜くと combo が
//     増え、音が 1 全音ずつ上がる (audio.js の pinPull(step))。
//     揺れと光も少し大きくなる。全部絵の側 (sim.js は触らない)。
const PULL_DUR = 0.3;        // 引きアニメの合計時間 (秒)
const PULL_ANTICIP = 0.055;  // ゆるめる時間 (秒)
const PULL_DIST = 3.3;       // 滑って出る距離 (世界単位)
let pinPullCombo = 0;        // 続けて抜いた数 (音と揺れと光が上がる)
let lastPullAt = -10;        // 前に抜いた elapsed
const holeGlowPool = [];     // 穴から光の sprite (sparklePool と同じ流儀)

function initHoleFx() {
  // scene 直置き (buildScene の作り直しでは消えない。sparklePool と同じ流儀)
  const tex = makeGlowTexture('rgba(255,246,220,0.95)', 'rgba(255,214,140,0.40)', 'rgba(255,190,110,0)');
  for (let i = 0; i < 15; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: tex, color: 0xffd9a0, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    holeGlowPool.push({ sprite: s, active: false, t: 0, life: 1, size: 1, maxOp: 0.3 });
  }
}

function resetHoleFx() {
  for (const p of holeGlowPool) { p.active = false; p.sprite.visible = false; }
  pinPullCombo = 0;
  lastPullAt = -10;
}

// 穴から光: ピンの槽 (x1,y1 → x2,y2) にそって 3 個のやわらかい光。
// 真ん中が最大。続けて抜いている (combo) と少し明るくなる。
function spawnHoleGlowFx(p) {
  const dx = p.x2 - p.x1, dy = p.y2 - p.y1;
  const len = Math.hypot(dx, dy);
  const base = Math.min(1.15, Math.max(0.55, len * 0.34));
  const boost = 1 + Math.min(4, pinPullCombo) * 0.12;
  for (let i = 0; i < 3; i++) {
    const q = holeGlowPool.find(x => !x.active);
    if (!q) break;
    const f = 0.22 + i * 0.28; // 槽の位置 (奥 → 手前)
    q.active = true;
    q.t = -i * 0.045;          // ずらす (槽をなでるように順に灯る)
    q.life = 0.5 + i * 0.05;
    q.size = base * (i === 1 ? 1.15 : 0.85) * boost;
    q.maxOp = (0.3 + Math.min(4, pinPullCombo) * 0.02) * (i === 1 ? 1 : 0.8);
    q.sprite.visible = true;
    q.sprite.position.set(p.x1 + dx * f, p.y1 + dy * f, 0.72);
    q.sprite.scale.set(0.01, 0.01, 1);
    q.sprite.material.opacity = 0;
  }
}

function animateHoleFx(dt) {
  for (const p of holeGlowPool) {
    if (!p.active) continue;
    p.t += dt;
    if (p.t < 0) continue; // ずらしの待ち
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    // 育ってしぼむ。光は出たてがいちばん亮くって、すっと消す (白く飛ばない)
    const sc = p.size * Math.sin(Math.PI * Math.min(1, k * 1.15));
    p.sprite.scale.set(sc, sc, 1);
    const op = k < 0.22 ? k / 0.22 : 1 - (k - 0.22) / 0.78;
    p.sprite.material.opacity = p.maxOp * Math.max(0, op);
  }
}

// ---------- I25: いたずら者の見た目 (ふわふわ綿ぼこりの丸い生き物) ----------
// ART: 「いたずら者: ふわふわした綿ぼこりのような丸い生き物。こわくしない。
//       消える時はぽんっと煙。」全部絵の側 (sim.js / stages.js は触らない):
//  1) 体: 球にやわらかい「毛」texture (白い地に薄い紫がかりのふわぶるす)。
//     2周目 (回 61): + ふわもこのはこ (体のまわりのふわふわしたふちの InstancedMesh)。
//  2) 顔: 体の手前の小さい平面 ( calm / surprised / まばたき の 3 種 )。
//     大きな丸い目 + 小さな口 + 薄いほっぺ。こわくしない。
//     2周目: 待機の時にまばたき (4.6 秒ごと 0.13 秒) + きょろきょろ (face が少しずれる)。
//  3) 動き: 歩く = ぱこぱこ上下 + よろよろ + 進む方へ傾く / 落下中 = すっと伸びる /
//     待機 = のろのろ呼吸 / 着地 = おどろく (つぶれてはねる + ちょっと跳ねる +
//     頭の上に小さい「!» + びっくり顔 0.4 秒)。全部 transform だけ (明滅しない。ART)。
//  4) 消える: 敵が消えた刻み (溶岩/岩に触れた・まめあかりに届いた) を
//     絵の側で見つけて、ぽんっと煙 (灰白の puff 3 個 + 綿ぼこりの散らばり 4 個 + 「ぽん」)。
//     2周目: 綿ぼこりは回ってふわり散る (いたずら者は綿ぼこりの生き物)。
const enemyLandAt = new Map();       // 粒 id -> 着地した elapsed (おどろき)
const prevEnemyFalling = new Map();  // 粒 id -> 前のフレームは落下中だったか
const enemySeen = new Map();         // 粒 id -> {x, y} (消えた時の煙の位置)
const smokePool = [];                // 煙の sprite (scene 直置き。puff + 綿ぼこり)
const exclPool = [];                 // I25 2周目: びっくりの「!」の sprite (scene 直置き)
const _enemySeenNow = new Set();     // この frame の active な敵 id (使い回し)

function makeEnemyFuzzTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 64, 64);
  const rng = mulberry(57);
  // やわらかい毛 (薄い紫がかり) + 明るいぶるす: 丸ふわふわの体がもわっと見える
  for (let i = 0; i < 12; i++) {
    const x = rng() * 64, y = rng() * 64, r = 4 + rng() * 8;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(190,178,214,${(0.16 + rng() * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(190,178,214,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  for (let i = 0; i < 8; i++) {
    const x = rng() * 64, y = rng() * 64, r = 2 + rng() * 4;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(255,255,255,${(0.5 + rng() * 0.3).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeEnemyFaceTexture(surprised) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const ink = '#4a3d5c'; // 濃い紫がかり (黒ではない。こわくしない)
  const er = surprised ? 15 : 12; // 目の半径 (おどろいた時は大きい)
  const ey = 56;
  // 目 (丸い + てん)
  for (const s of [-1, 1]) {
    g.fillStyle = ink;
    g.beginPath(); g.arc(64 + s * 22, ey, er, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(64 + s * 22 + er * 0.32, ey - er * 0.34, er * 0.34, 0, Math.PI * 2);
    g.fill();
  }
  // ほっぺ (薄い)
  g.fillStyle = 'rgba(240,160,170,0.30)';
  for (const s of [-1, 1]) {
    g.beginPath(); g.arc(64 + s * 34, 78, 8, 0, Math.PI * 2); g.fill();
  }
  // 口
  g.strokeStyle = ink;
  g.lineWidth = 4;
  g.lineCap = 'round';
  if (surprised) {
    // 小さい「お」の口
    g.beginPath(); g.arc(64, 86, 7, 0, Math.PI * 2); g.stroke();
  } else {
    // 小さなにこり (2 つの弧 = 猫の口)
    g.beginPath(); g.arc(58, 84, 6, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.beginPath(); g.arc(70, 84, 6, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSmokeTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rng = mulberry(91);
  // 重なり合ったやわらかい塊 (綿ぼこりの煙。濃くしない)
  for (let i = 0; i < 5; i++) {
    const x = 24 + rng() * 16, y = 24 + rng() * 16, r = 11 + rng() * 9;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.5)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.26)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

// I25 2周目: まばたきの顔 (目の代わりに下向きの ∩ の弧 2 本。にこり + ほっぺは calm と同じ)
function makeEnemyBlinkTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const ink = '#4a3d5c'; // 濃い紫がかり (黒ではない。こわくしない)
  g.strokeStyle = ink;
  g.lineCap = 'round';
  // 閉じた目 (きょとんとのまばたき)
  g.lineWidth = 5;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(64 + s * 22, 61, 9, Math.PI * 1.15, Math.PI * 1.85);
    g.stroke();
  }
  // ほっぺ (薄い)
  g.fillStyle = 'rgba(240,160,170,0.30)';
  for (const s of [-1, 1]) {
    g.beginPath(); g.arc(64 + s * 34, 78, 8, 0, Math.PI * 2); g.fill();
  }
  // 口 (小さなにこり)
  g.lineWidth = 4;
  g.beginPath(); g.arc(64, 84, 6, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// I25 2周目: ふわもこのはこ (体のまわりのふわふわした輪郭。中心は透明で体が見える)
function makeFluffHaloTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const rng = mulberry(173);
  // 輪の上におだやかな毛の房 (薄い紫がかり。白くしない)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.3;
    const rr = 19 + rng() * 3;
    const x = 32 + Math.cos(a) * rr, y = 32 + Math.sin(a) * rr;
    const r = 5.5 + rng() * 3;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, `rgba(203,190,226,${(0.30 + rng() * 0.14).toFixed(3)})`);
    grad.addColorStop(1, 'rgba(203,190,226,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  // 内側の薄い環 (房が点々に見えないように)
  const ring = g.createRadialGradient(32, 32, 12, 32, 32, 24);
  ring.addColorStop(0, 'rgba(203,190,226,0)');
  ring.addColorStop(0.7, 'rgba(203,190,226,0.10)');
  ring.addColorStop(1, 'rgba(203,190,226,0)');
  g.fillStyle = ring;
  g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2); g.fill();
  return new THREE.CanvasTexture(c);
}

// I25 2周目: びっくりの「!» (角の丸い紫がかり。暗い壁でも見える薄い縁取り付き)
function makeExclTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.lineCap = 'round';
  for (const [col, lw, dr] of [
    ['rgba(255,250,242,0.5)', 13, 7],  // 薄い縁取り
    ['#4a3d5c', 8, 4.5],               // 紫がかりの「!」
  ]) {
    g.strokeStyle = col; g.fillStyle = col; g.lineWidth = lw;
    g.beginPath(); g.moveTo(32, 12); g.lineTo(32, 36); g.stroke();
    g.beginPath(); g.arc(32, 50, dr, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function initEnemyFx() {
  // scene 直置き (buildScene の作り直しでは消えない。sparklePool と同じ流儀)
  // I25 2周目: 10 → 18 個 (煙 3 + 綿ぼこりの散らばり 4 が 1 匹分。3 匹でも余裕)
  for (let i = 0; i < 18; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: smokeTex, color: 0xd9d3e8, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.NormalBlending,
    }));
    s.visible = false;
    scene.add(s);
    smokePool.push({ sprite: s, active: false, t: 0, life: 1, x: 0, y: 0, vx: 0, vy: 0, size: 0.3, kind: 'puff', spin: 0 });
  }
  // I25 2周目: びっくりの「!» のプール (6 個。見えない時は描かれない)
  for (let i = 0; i < 6; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: exclTex, color: 0xffffff, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.NormalBlending,
    }));
    s.visible = false;
    scene.add(s);
    exclPool.push({ sprite: s, active: false, t: 0, life: 0.55, x: 0, y: 0 });
  }
}

function resetEnemyFx() {
  enemyLandAt.clear(); prevEnemyFalling.clear(); enemySeen.clear(); _enemySeenNow.clear();
  for (const p of smokePool) { p.active = false; p.sprite.visible = false; p.sprite.material.rotation = 0; }
  for (const p of exclPool) { p.active = false; p.sprite.visible = false; p.sprite.material.rotation = 0; }
}

// I25 2周目: 着地した時の小さい「!» (頭の上に ぽこん と出て、ゆっくり上へ)
function spawnExclaim(x, y) {
  const p = exclPool.find(q => !q.active);
  if (!p) return;
  p.active = true; p.t = 0;
  p.x = x + (fxRng() - 0.5) * 0.08; p.y = y;
  p.sprite.visible = true;
  p.sprite.material.rotation = 0;
}

// ぽんっと煙: 大きい puff 1 + 小さい puff 2 が育って上へ流れて消える。
// I25 2周目: + 綿ぼこりの散らばり 4 個 (いたずら者は綿ぼこりの生き物なので、
// 消えるとふわりと綿ぼこりが散る。薄い透明度・回って流れる)
function spawnSmokePuff(x, y) {
  const defs = [
    { size: 0.44, life: 0.70, vx: 0, vy: 0.55 },
    { size: 0.26, life: 0.55, vx: -0.5 - fxRng() * 0.3, vy: 0.40 },
    { size: 0.22, life: 0.55, vx: 0.5 + fxRng() * 0.3, vy: 0.45 },
  ];
  for (const d of defs) {
    const p = smokePool.find(q => !q.active);
    if (!p) break;
    p.active = true; p.t = 0; p.life = d.life;
    p.x = x + (fxRng() - 0.5) * 0.1; p.y = y + (fxRng() - 0.5) * 0.1;
    p.vx = d.vx; p.vy = d.vy; p.size = d.size;
    p.kind = 'puff'; p.spin = 0;
    p.sprite.visible = true;
    p.sprite.material.rotation = 0;
  }
  // I25 2周目: 綿ぼこりの散らばり (上を向いた方向へふわり・のろのろ落下)
  for (let b = 0; b < 4; b++) {
    const p = smokePool.find(q => !q.active);
    if (!p) break;
    const a = fxRng() * Math.PI * 2;
    const sp = 0.45 + fxRng() * 0.5;
    p.active = true; p.t = 0; p.life = 0.5 + fxRng() * 0.2;
    p.x = x + (fxRng() - 0.5) * 0.12; p.y = y + (fxRng() - 0.5) * 0.12;
    p.vx = Math.cos(a) * sp;
    p.vy = Math.abs(Math.sin(a)) * sp * 0.7 + 0.25;
    p.size = 0.10 + fxRng() * 0.07;
    p.spin = (fxRng() - 0.5) * 6;
    p.kind = 'bit';
    p.sprite.visible = true;
    p.sprite.material.rotation = 0;
  }
  sfxPoof();
}

function animateEnemyFx(dt) {
  for (const p of smokePool) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - Math.min(1, dt * 2.5); // 横は止まって上へ流れる
    p.sprite.material.rotation = p.spin * p.t; // I25 2周目: 綿ぼこりは回って流れる
    p.sprite.position.set(p.x, p.y, 0.65);
    if (p.kind === 'bit') {
      // I25 2周目: 綿ぼこり (少しだけ落下してふわり消える。薄く)
      p.vy -= 0.35 * dt;
      const sc = p.size * (0.8 + 0.5 * k);
      p.sprite.scale.set(sc, sc, 1);
      const fadeIn = Math.min(1, k / 0.10);
      p.sprite.material.opacity = 0.34 * fadeIn * (1 - k);
    } else {
      const sc = p.size * (0.5 + 0.8 * k); // 育ちながら消える
      p.sprite.scale.set(sc, sc, 1);
      const fadeIn = Math.min(1, k / 0.12);
      // 灰白のやわらかい煙 (加算ではない。ART: 白く飛ばさない)
      p.sprite.material.opacity = 0.42 * fadeIn * (1 - k);
    }
  }
  // I25 2周目: びっくりの「!» (はねて出て・ゆっくり上へ・しっぽ)
  for (const p of exclPool) {
    if (!p.active) continue;
    p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { p.active = false; p.sprite.visible = false; continue; }
    p.y += 0.30 * dt;
    const pop = easeOutBack(Math.min(1, k * 2.6)); // ぽこん とはねて出る
    const sc = 0.52 * pop;
    p.sprite.position.set(p.x, p.y, 0.7);
    p.sprite.scale.set(sc, sc, 1);
    p.sprite.material.rotation = Math.sin(k * 9) * 0.14 * (1 - k); // ゆらっと揺れる
    const fadeIn = Math.min(1, k / 0.10);
    const fadeOut = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    p.sprite.material.opacity = 0.5 * fadeIn * fadeOut; // ≤0.5 (白く光らない)
  }
}

// ---------- I19: 成功の画面 (星が順にはねて出る + 宝の粒が舞う) ----------
// 全部絵の側 (sim.js は触らない)。win に入ったら:
//  1) 星が順にはねて出る: #win-star-1〜3 が 1 個ずつ easeOutBack ではねて
//     着地する (着地するときに「ちりん」と小さな金の輪が 1 回だけ広がる)。
//     手に入らなかった星は ☆ で暗く — 2 周目 (回 55): 獲得した星が着地したあと
//     にゆっくり現れる (前は隠れたままだった)。
//  2) 宝の粒が舞う: 小さな金の粒 (きらめき + 金の玉の sprite) が
//     まめあかりのまわりを のろのろ 回る。透明度は 0.46 以下
//     (ART: きらめきは小さく・画面を白く光らせない)。
//     2 周目 (回 55): 始めに 1.05 秒だけ「 fountain 」— まめあかりから
//     放物線に散って (重力 4.5)、のろのろ 回る軌道に溶け込む。
//     散らばる速さは win に入るたびに 作り直す。
//  3) まめあかりは大喜び (I07 の joy 顔) + 金のきらめきのはじけ。
//     2 周目 (回 55): はねが「うずくまる → 伸びる → 着地 つぶれる」の
//     1 巡りになり、着地のたびに足もとから小さな金のきらめきが 2 個 rises。
//     宙で足が交互にばねる。
// すぐ次へ進めるのは従来どおり (next ボタン / Enter)。
const winDancers = [];           // まめあかりのまわりに舞う宝の粒の sprite
let winFxT = -1;                 // win 画面に入ってから経った時間 (-1 = win でない)
let winStarN = 0;                // この面で はねて出る星の数
const winStarPlayed = [false, false, false]; // 星ごとの「ちりん」を鳴らしたか
let joyHopU = 0;                 // 回 55: 大喜びのはねの位相 (着地検出用・前帧の u)

function makeGoldBallTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(26, 24, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,246,210,1)');
  grad.addColorStop(0.55, 'rgba(255,201,60,0.95)');
  grad.addColorStop(1, 'rgba(201,143,30,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}

function initWinFx() {
  const ballTex = makeGoldBallTexture();
  const sparkTex = makeSparkleTexture();
  // scene 直置き (buildScene の作り直しでは消えない。sparklePool と同じ流儀)
  // 回 55: 14 → 16 個 (fountain と回りの両ににぎやか。draw call +2 のみ)
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({
      map: i % 2 === 0 ? ballTex : sparkTex,
      color: 0xffd76a, transparent: true, opacity: 0,
      depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    s.visible = false;
    scene.add(s);
    winDancers.push({
      sprite: s,
      a0: fxRng() * Math.PI * 2,
      r: 0.8 + fxRng() * 1.3,
      w: (0.5 + fxRng() * 0.8) * (i % 3 === 0 ? -1 : 1),
      bob: 0.9 + fxRng() * 0.7,
      ph: fxRng() * Math.PI * 2,
      size: 0.12 + fxRng() * 0.1,
      // 回 55: fountain の放物線 (startWinFx で毎回 作り直す)
      bvx: 0, bvy: 0, bd: 0,
    });
  }
}

function hideWinDancers() {
  winFxT = -1;
  for (const d of winDancers) { d.sprite.visible = false; d.sprite.material.opacity = 0; }
}

// easeOutBack: 1 を少し超えてからすわる (星の「はね」)
function easeOutBack(k) {
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
}

// win 画面に入った時に呼ぶ (setPhase の win 分岐)
function startWinFx() {
  winFxT = 0;
  winStarN = stars[currentStageId - 1] || 0;
  winStarPlayed[0] = winStarPlayed[1] = winStarPlayed[2] = false;
  joyHopU = 0; // 回 55: はねの位相を リセット (前の面の着地検出と混ざらない)
  // 読み上げ: 星の数を伝える (role="img" のため ★/☆ は読まれない)
  const wsEl = document.getElementById('win-stars');
  if (wsEl && wsEl.setAttribute) wsEl.setAttribute('aria-label', `星 ${winStarN} / 3`);
  for (let i = 1; i <= 3; i++) {
    const el = document.getElementById('win-star-' + i);
    if (!el) continue;
    const earned = i <= winStarN;
    el.textContent = earned ? '★' : '☆';
    if (earned) el.classList.remove('dim'); else el.classList.add('dim');
    el.classList.remove('pop'); // 回 55: 着地の輪は 1 回だけ (再表示でも 作り直す)
    el.style.transform = 'scale(0)'; // はねるまで隠す (順に出る)
  }
  // 回 55: fountain の放物線を 作り直す (win に入るたびに 違う散らばり)
  for (const d of winDancers) {
    const a = fxRng() * Math.PI * 2;
    const sp = 0.9 + fxRng() * 1.7;
    d.bvx = Math.cos(a) * sp;
    d.bvy = 1.3 + fxRng() * 1.5;
    d.bd = fxRng() * 0.12; //稍稍づらして上がる
  }
  // はじけ: まめあかりから金のきらめきが散る (I17 の「届いた」の拡大版)
  const h = st ? st.hero : null;
  if (h) {
    spawnGoldArriveFx(h.x, h.y);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + fxRng();
      spawnGoldSparkle(h.x, h.y + 0.3, 0.16 + fxRng() * 0.1, 0.5 + fxRng() * 0.2,
        Math.cos(a) * (1.2 + fxRng()), Math.sin(a) * 0.9 + 0.8);
    }
  }
}

// phase === 'win' の間、毎フレーム呼ぶ
function animateWinFx(dt) {
  if (winFxT < 0) return;
  winFxT += dt;
  // 星が順にはねて出る (0.25 秒から 1 個ずつ 0.38 秒間隔ではねる 0.5 秒)
  for (let i = 0; i < winStarN; i++) {
    const el = document.getElementById('win-star-' + (i + 1));
    if (!el) continue;
    const k = (winFxT - (0.25 + i * 0.38)) / 0.5;
    if (k <= 0) { el.style.transform = 'scale(0)'; continue; }
    if (k >= 1) {
      // 着地後: ちいさなゆれだけ (明るさを変えない = 明滅しない)
      const dy = Math.sin(elapsed * 2.2 + i * 1.1) * 2;
      el.style.transform = 'translateY(' + dy.toFixed(2) + 'px) scale(1)';
    } else {
      el.style.transform = 'rotate(' + ((1 - k) * -24).toFixed(1) + 'deg) scale(' +
        easeOutBack(k).toFixed(3) + ')';
      if (k > 0.55 && !winStarPlayed[i]) {
        winStarPlayed[i] = true; sfxCoin();
        el.classList.add('pop'); // 回 55: 着地の前に小さな金の輪が 1 回だけ広がる
      }
    }
  }
  // 回 55: 手に入らなかった ☆ は、獲得した星が着地したあとに ゆっくり現れる
  // (前は scale(0) のまま隠れていた。dim のまま so 目も悪くない)
  for (let i = winStarN; i < 3; i++) {
    const el = document.getElementById('win-star-' + (i + 1));
    if (!el) continue;
    const k = (winFxT - (0.25 + winStarN * 0.38 + 0.15) - (i - winStarN) * 0.14) / 0.4;
    if (k <= 0) { el.style.transform = 'scale(0)'; continue; }
    const s = k >= 1 ? 1 : 0.3 + 0.7 * (k * k * (3 - 2 * k));
    el.style.transform = 'scale(' + s.toFixed(3) + ')';
  }
  // 宝の粒がまめあかりのまわりに舞う
  // 回 55: 始めに 1.05 秒 fountain (まめあかりから放物線に散る) → 回る軌道に溶ける
  const h = st ? st.hero : null;
  if (!h) return;
  const BURST = 1.05;
  for (const d of winDancers) {
    const a = d.a0 + winFxT * d.w;
    const ox = h.x + Math.cos(a) * d.r;
    const oy = h.y + 0.55 + Math.sin(a) * d.r * 0.55 + Math.sin(winFxT * d.bob + d.ph) * 0.22;
    let x = ox, y = oy;
    let op = 0.30 + 0.16 * Math.sin(winFxT * 1.8 + d.ph);
    const bt = winFxT - d.bd;
    if (bt < BURST) {
      const k = Math.max(0, bt);
      const bx = h.x + d.bvx * k;
      const by = h.y + 0.35 + d.bvy * k - 4.5 * k * k; // 重力 4.5 の放物線
      const w = k / BURST;
      const sm = w * w * (3 - 2 * w); // smoothstep で回る軌道へ溶け込ませる
      x = bx + (ox - bx) * sm;
      y = by + (oy - by) * sm;
      op *= Math.min(1, k / 0.12); // ふわっと現れる (ART: 白く光らせない)
    }
    d.sprite.position.set(x, y, 0.6);
    const sc = d.size * (1 + 0.18 * Math.sin(winFxT * 2.4 + d.ph));
    d.sprite.scale.set(sc, sc, 1);
    d.sprite.material.opacity = op;
    d.sprite.visible = true;
  }
}

// 石の形のぶれ (id ごとの決定論的 random)。回り・縦横・色つきの濃淡。
const stoneJitterCache = new Map();
function stoneJitter(id) {
  let j = stoneJitterCache.get(id);
  if (!j) {
    const rng = mulberry(4919 + id * 7919);
    j = {
      rx: rng() * Math.PI, ry: rng() * Math.PI, rz: rng() * Math.PI,
      sx: 0.82 + rng() * 0.5, sy: 0.78 + rng() * 0.5, // I14 2 周目: 縦横のばらつきを广げる
      shade: 0.7 + rng() * 0.55,
      tint: rng(),
    };
    stoneJitterCache.set(id, j);
  }
  return j;
}

// ---------- I20: 失敗の画面 (場所を見せてから + 理由ごとの一言と動き) ----------
// 負けが決まった刻みで、すぐ失敗画面を出さずに:
//  1) 失敗した場所 (まめあかり) へカメラを少し寄せる (1.25 秒)
//  2) その場所にやわらかい金の輪を表示する (ゆっくりゆれ・透明度 0.46 以下)
//  3) まめあかりの失敗の顔 (すす + めがぐるぐる + くしゃみ) が先に見せる
//  のあとで失敗画面を出す。輪は失敗画面の後ろでもゆっくりゆれ続ける。
//  途中でクリック / Enter ならすぐ失敗画面へ (すぐもう一度できる)。
//  R は従来どおり任何の刻みでやり直し。sim.js は触らない (絵の側だけ)。
const LOSE_FOCUS_DUR = 1.25; // 秒 (失敗の場所を見せている時間)
let loseFocusAt = -1;        // 結果が決まった elapsed (-1 = 寄せていない)
let loseFocus = null;        // { x, y } 失敗した場所
let loseRing = null;         // 失敗の場所の輪の sprite

function makeFailRingTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  // やわらかい金の輪 (中心は透明。ART: 画面を白く光らせない)
  const grad = g.createRadialGradient(64, 64, 26, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,224,138,0)');
  grad.addColorStop(0.55, 'rgba(255,224,138,0.5)');
  grad.addColorStop(0.78, 'rgba(255,240,190,0.8)');
  grad.addColorStop(1, 'rgba(255,224,138,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function initLoseFx() {
  loseRing = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeFailRingTexture(), color: 0xffe08a, transparent: true, opacity: 0,
    depthWrite: false, blending: THREE.AdditiveBlending,
  }));
  loseRing.visible = false;
  scene.add(loseRing);
}

function resetLoseFocus() {
  loseFocusAt = -1;
  loseFocus = null;
  if (loseRing) { loseRing.visible = false; loseRing.material.opacity = 0; }
}

// 失敗の写真をすぐ出す (クリック / Enter で飛んだ時)。カメラは次の帧で寄る。
function finishLoseFocus() {
  if (loseFocusAt < 0) return;
  loseFocusAt = elapsed - LOSE_FOCUS_DUR;
  setPhase('lose');
}

// phase === 'play' (寄せている間) と 'lose' (輪のゆれだけ) の間、毎フレーム呼ぶ
function animateLoseFocus(dt) {
  if (loseFocusAt < 0 || !loseFocus) return;
  if (phase !== 'play' && phase !== 'lose') return;
  const k = Math.min(1, (elapsed - loseFocusAt) / LOSE_FOCUS_DUR);
  const e = k * k * (3 - 2 * k); // smoothstep (ゆっくり寄せて、すっと止まる)
  const fx = loseFocus.x, fy = loseFocus.y;
  // カメラ: 失敗した場所へ少し寄せる (部屋の見え方は保つ)
  camera.position.set(
    camBase.x + (fx * 0.45 - camBase.x) * e,
    camBase.y + ((fy - 5) * 0.45) * e,
    camBase.z + (camBase.z * 0.86 - camBase.z) * e
  );
  camera.lookAt(fx * 0.8 * e, 5 + (fy - 5) * 0.8 * e, 0);
  // 輪: 0.3 秒で現れて、のろのろゆれる (明滅ではない。透明度は低く)
  if (loseRing) {
    const fadeIn = Math.min(1, (elapsed - loseFocusAt) / 0.3);
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 3.6);
    loseRing.visible = true;
    loseRing.position.set(fx, fy, 0.55);
    const s = 1.5 + pulse * 0.25;
    loseRing.scale.set(s, s, 1);
    loseRing.material.opacity = fadeIn * (0.30 + 0.16 * pulse);
  }
  if (k >= 1 && phase === 'play') setPhase('lose');
}

// ---------- I24: 分かりやすさ (1 面の指さす手 + 1〜3 面の危ない環) ----------
// 1) 1 面だけ: 抜くピン (p1) を指さす小さな手を出し、ピンを 1 本でも抜いたら消す。
// 2) 1〜3 面: 面が始まってから 5 秒、危ない的 (1・3 面 = まめあかり、2 面 = 宝の山)
//    のまわりに橙のやわらかい環をゆっくり 1 回 (ART: 明滅させない)。
//    並びそのものは変えない (1〜3 面は既に「危ない物が的の真上」の配置)。
//    全部絵の側。sim.js / stages.js は触らない。
// I24 2周目 (回 60): 「何が危ないか」を見ただけで分かる並びにする。
//    a) 的の環だけでなく **危ない物 (溶岩の群れ) の環も同時に** 出す
//       (同じゆらぎ = 2 つの環が「危ない物 → 的」の対として読める)。
//    b) 1 面の手に合わせて、持ち手に「たたいてね」の小さい波紋を 1 回
//       1.6 秒周期で広げる (手は波紋が出るタイミングで持ち手へ少し寄る)。
//    c) 手は持ち手から十分離して置く (重なりで持ち手を隠さない)。
let handSprite = null;     // 指さす手の sprite (1 面だけ)
let tapRipple = null;      // I24 2周目: 持ち手の「たたいてね」の波紋 (1 面だけ)
let dangerRing = null;     // 危ない的を見せる環の sprite (1〜3 面)
let dangerSrcRing = null;  // I24 2周目: 危ない物 (溶岩) を見せる環の sprite (1〜3 面)
let dangerHintAt = -1;     // 環が始まった elapsed (-1 = 無し)
const DANGER_HINT_DUR = 5.0; // 秒

function makeHandTexture() {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  // 左を指す小さな手袋の手 (人差し指)。濃い縁取り + クリーム色の地 + 金の袖口。
  g.lineCap = 'round';
  // 濃い縁取り (先に太い暗い線で)
  g.strokeStyle = '#4a3220';
  g.lineWidth = 26;
  g.beginPath(); g.moveTo(58, 62); g.lineTo(26, 62); g.stroke(); // 人差し指
  g.fillStyle = '#4a3220';
  g.beginPath(); g.arc(78, 70, 26, 0, Math.PI * 2); g.fill();    // 手のひら
  g.beginPath(); g.rect(96, 46, 22, 48); g.fill();               // 袖口
  // クリーム色の地 (縁取りより細く重ねる)
  g.strokeStyle = '#fff6e4';
  g.lineWidth = 17;
  g.beginPath(); g.moveTo(58, 62); g.lineTo(27, 62); g.stroke();
  g.fillStyle = '#fff6e4';
  g.beginPath(); g.arc(78, 70, 20, 0, Math.PI * 2); g.fill();
  // 袖口は金
  g.fillStyle = '#e8b84a';
  g.beginPath(); g.rect(99, 50, 16, 40); g.fill();
  // 指の付け根の折り目 (小さい暗い線)
  g.strokeStyle = '#4a3220';
  g.lineWidth = 4;
  g.beginPath(); g.moveTo(66, 54); g.lineTo(66, 70); g.stroke();
  return new THREE.CanvasTexture(c);
}

function makeDangerRingTexture() {
  // 橙のやわらかい環 (中心は透明。ART: 画面を白く光らせない)
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 28, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,154,74,0)');
  grad.addColorStop(0.55, 'rgba(255,154,74,0.45)');
  grad.addColorStop(0.78, 'rgba(255,190,120,0.7)');
  grad.addColorStop(1, 'rgba(255,154,74,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

function initHintFx() {
  handSprite = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeHandTexture(), transparent: true, depthWrite: false, depthTest: false,
  }));
  handSprite.visible = false;
  handSprite.renderOrder = 6;
  frontScene.add(handSprite);
  // I24 2周目: 「たたいてね」の波紋 (環の texture の小さい物。中心は透明なので
  // 持ち手自身は隠れない)。手の下 (renderOrder 4) = 持ち手の代理 (5) より奥。
  tapRipple = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeDangerRingTexture(), color: 0xffc890, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  tapRipple.visible = false;
  tapRipple.renderOrder = 4;
  frontScene.add(tapRipple);
  dangerRing = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeDangerRingTexture(), color: 0xff9a4a, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  dangerRing.visible = false;
  dangerRing.renderOrder = 4;
  frontScene.add(dangerRing);
  // I24 2周目: 危ない物 (溶岩の群れ) の環。的より少し赤橙で少し小さい。
  dangerSrcRing = new THREE.Sprite(new THREE.SpriteMaterial({
    map: makeDangerRingTexture(), color: 0xff7a4a, transparent: true, opacity: 0,
    depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending,
  }));
  dangerSrcRing.visible = false;
  dangerSrcRing.renderOrder = 4;
  frontScene.add(dangerSrcRing);
}

function resetHintFx() {
  dangerHintAt = -1;
  if (handSprite) handSprite.visible = false;
  if (tapRipple) { tapRipple.visible = false; tapRipple.material.opacity = 0; }
  if (dangerRing) { dangerRing.visible = false; dangerRing.material.opacity = 0; }
  if (dangerSrcRing) { dangerSrcRing.visible = false; dangerSrcRing.material.opacity = 0; }
}

// 1 面の指さす手。ピンを 1 本でも抜いたら (または面が変わったら) 消す。
function updateHintHand() {
  if (!handSprite) return;
  const show = phase === 'play' && !paused && !benchMode &&
    currentStageId === 1 && st && !st.result &&
    st.pins && !st.pins.some(p => p.pulled);
  handSprite.visible = show;
  if (!show) { if (tapRipple) tapRipple.visible = false; return; }
  const po = pinObjects.find(q => q.def.id === 'p1');
  if (!po) { handSprite.visible = false; if (tapRipple) tapRipple.visible = false; return; }
  po.handle.getWorldPosition(_v);
  // I24 2周目: 「たたいてね」の波紋 — 1.6 秒周期で輪が広がって消える
  // (明滅ではない。透明度は低く、中心は透明なので持ち手は隠れない)。
  if (tapRipple) {
    const k = (elapsed * 0.625) % 1; // 周期 1.6 秒
    tapRipple.visible = true;
    tapRipple.position.set(_v.x, _v.y, 1.25);
    const rs = 0.85 + k * 1.35;
    tapRipple.scale.set(rs, rs, 1);
    tapRipple.material.opacity = (1 - k) * (1 - k) * 0.22;
  }
  // 持ち手の右下に置いて、左を指す手で手指が持ち手を指す。ゆっくり上下に。
  // I24 2周目: 波紋が出るタイミング (k が小さい時) に持ち手へ少し寄せる
  // (「たたいてね」と同期する)。オフセット 1.62/0.80 は持ち手 (半径 0.6)
  // と手 (半径 ~0.55) が重ならない十分大きな距離 (持ち手を隠さない)。
  const bob = Math.sin(elapsed * 2.4) * 0.07;
  const k2 = (elapsed * 0.625) % 1;
  const nudge = 0.14 * Math.max(0, 1 - k2 * 2.5);
  handSprite.position.set(_v.x + 1.62 - nudge, _v.y - 0.80 + bob, 1.3);
  const s = 1.05 + Math.sin(elapsed * 2.4) * 0.04;
  handSprite.scale.set(s, s, 1);
}

// 1〜3 面の危ない環。面が始まってから 5 秒 (0.6 秒で現れ、0.8 秒で消える)。
function animateHint(dt) {
  if (!dangerRing || dangerHintAt < 0) return;
  const t = elapsed - dangerHintAt;
  if (t > DANGER_HINT_DUR) {
    dangerHintAt = -1;
    dangerRing.visible = false;
    dangerRing.material.opacity = 0;
    if (dangerSrcRing) { dangerSrcRing.visible = false; dangerSrcRing.material.opacity = 0; }
    return;
  }
  if (phase !== 'play' || !st) {
    dangerRing.visible = false;
    if (dangerSrcRing) dangerSrcRing.visible = false;
    return;
  }
  let tx, ty;
  if (currentStageId === 2) {
    // 2 面: 宝の山の重心 (溶岩の池の真下)
    let gx = 0, gy = 0, n = 0;
    for (const p of st.particles) {
      if (p.active && p.type === 'gold') { gx += p.x; gy += p.y; n++; }
    }
    if (n) { tx = gx / n; ty = gy / n; } else { tx = 3.55; ty = 7.1; }
  } else {
    // 1・3 面: まめあかり (溶岩の池の真下)
    tx = st.hero.x; ty = st.hero.y + 0.35;
  }
  // I24 2周目: 危ない物 = 溶岩の群れの重心 (1〜3 面の負けはすべて溶岩)。
  // 的の環と同じ pulse でゆらぎ、2 つの環が「危ない物 → 的」の対として読める。
  let sx = 0, sy = 0, sn = 0;
  for (const p of st.particles) {
    if (p.active && p.type === 'lava') { sx += p.x; sy += p.y; sn++; }
  }
  const fadeIn = Math.min(1, t / 0.6);
  const fadeOut = Math.min(1, (DANGER_HINT_DUR - t) / 0.8);
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.6); // のろのろ (明滅ではない)
  dangerRing.visible = true;
  dangerRing.position.set(tx, ty, 0.5);
  const s = 2.3 + pulse * 0.2;
  dangerRing.scale.set(s, s, 1);
  dangerRing.material.opacity = fadeIn * fadeOut * (0.16 + 0.10 * pulse);
  if (dangerSrcRing) {
    if (sn) {
      dangerSrcRing.visible = true;
      dangerSrcRing.position.set(sx / sn, sy / sn + 0.3, 0.5);
      const ss = 2.0 + pulse * 0.2; // 的より少し小さい
      dangerSrcRing.scale.set(ss, ss, 1);
      dangerSrcRing.material.opacity = fadeIn * fadeOut * (0.13 + 0.08 * pulse);
    } else {
      dangerSrcRing.visible = false;
      dangerSrcRing.material.opacity = 0;
    }
  }
}

// ---------- 描き更新 ----------
const _dummy = new THREE.Object3D();
const _v = new THREE.Vector3();
const _color = new THREE.Color();
const _colA = new THREE.Color(0x70707a); // 石の地 (gray)
const _colB = new THREE.Color(0x7d7466); // 少し温かい石
const _colWarm = new THREE.Color(0xff8a3a); // I14 2 周目: 固まったての橙 (冷めて消える)
const _colWhite = new THREE.Color(0xffffff); // I17: 宝の粒ごとの明暗 (instanceColor)
// I16: 粒の種類ごとの数 (毎フレーム new {} しない。使い回す)
const _counts = {};

function renderParticles(state) {
  if (!state) return;
  const counts = _counts;
  for (const type of PARTICLE_TYPES) counts[type] = 0;
  counts.faceCalm = 0; counts.faceSurprised = 0; // I25: 顔の数
  counts.faceBlink = 0; counts.fluffHalo = 0;    // I25 2周目: まばたきとはこ
  let lavaX = 0, lavaY = 0, lavaN = 0;
  for (const p of state.particles) {
    if (!p.active) continue;
    const mesh = particleMeshes[p.type];
    if (!mesh) continue;
    const i = counts[p.type]++;
    if (i >= mesh.count) continue;
    _dummy.position.set(p.x, p.y, 0);
    if (p.type === 'stone') {
      // I14 2 周目: 角の立った不規則な石 (random な回り・縦横・色)。
      // 1.45 倍で隣接する石と重なり、「粒の並び」でなく「ひとかたまり」に見える。
      // 固まった刻みは接触点を中心に遅れて育つ (t0 に遅れ焼き込み済み)。
      // 育ってみたては薄い橙を残し 0.7 秒で灰色へ冷める (橙の光が石から消える)。
      const j = stoneJitter(p.id);
      _dummy.rotation.set(j.rx, j.ry, j.rz);
      let k = 1, warm = 0;
      const t0 = stoneFreezeAt.get(p.id);
      if (t0 !== undefined) {
        const e = elapsed - t0;
        const kk = Math.max(0, Math.min(1, e / 0.34)); // 遅れの間は 0 (小さいまま)
        k = 0.42 + 0.58 * (1 - (1 - kk) * (1 - kk)); // ease-out で育つ
        warm = Math.max(0, 1 - Math.max(0, e) / 0.7);
      }
      const s = p.r * 1.45 * k;
      _dummy.scale.set(s * j.sx, s * j.sy, s);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      _color.copy(j.tint > 0.7 ? _colB : _colA).multiplyScalar(j.shade);
      if (warm > 0) {
        _color.lerp(_colWarm, warm * 0.5); // 橙 → 灰 (白くしない)
        _color.multiplyScalar(1 + warm * 0.15);
      }
      if (mesh.setColorAt) mesh.setColorAt(i, _color);
    } else if (p.type === 'gold') {
      // I17: 転がる (水平移動を蓄積して回り) + 着地つぶれ (積もる動き)
      const s = p.r * TYPE_SCALE.gold;
      const px = prevGoldX.get(p.id);
      let roll = goldRoll.get(p.id) || 0;
      if (px !== undefined) roll -= (p.x - px) / p.r; // 右へ転がれば時計回り
      goldRoll.set(p.id, roll);
      prevGoldX.set(p.id, p.x);
      const spd = Math.hypot(p.vx, p.vy);
      const pv = prevGoldSpd.get(p.id);
      if (pv !== undefined && pv > 2.2 && spd < 0.9) {
        goldLandAt.set(p.id, elapsed);
        // I17 2周目: 衝撃 (前の速さ) を つぶれ方の強さとして残す。
        // 着地の刻みに小さいきらめき 1〜2 個 (積もった合図・プール上限を守る)。
        goldLandImp.set(p.id, Math.min(1, Math.max(0, (pv - 2.2) / 3)));
        let actN = 0;
        for (const q of sparklePool) if (q.active) actN++;
        if (actN < 20) {
          const n = fxRng() < 0.5 ? 1 : 2;
          for (let i = 0; i < n; i++) {
            spawnGoldSparkle(p.x + (fxRng() - 0.5) * 0.3, p.y - p.r * 0.4,
              0.1 + fxRng() * 0.06, 0.3 + fxRng() * 0.15,
              (fxRng() - 0.5) * 0.4, 0.3 + fxRng() * 0.3);
          }
        }
      }
      prevGoldSpd.set(p.id, spd);
      let sx = s, sy = s;
      const t0 = goldLandAt.get(p.id);
      if (t0 !== undefined) {
        const kk = (elapsed - t0) / 0.26;
        if (kk < 1) {
          // I17 2周目: つぶれる → はんねる (伸びる) → すわる。
          // cos は 0 → 负 → 0 と通って、衝撃が強いほど大きく。
          const imp = 0.10 + 0.14 * (goldLandImp.get(p.id) || 0);
          const f = imp * (1 - kk) * Math.cos(kk * 2.4 * Math.PI);
          sy = s * (1 - f); sx = s * (1 + 0.6 * f);
        } else { goldLandAt.delete(p.id); goldLandImp.delete(p.id); }
      }
      _dummy.position.set(p.x, p.y, 0);
      _dummy.rotation.set(0, 0, roll);
      _dummy.scale.set(sx, sy, s);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      // 粒ごとに少しだけ明変える (instanceColor は素材色に掛かる)
      if (mesh.setColorAt) {
        _color.copy(_colWhite).multiplyScalar(0.9 + ((p.id * 37) % 17) / 17 * 0.2);
        mesh.setColorAt(i, _color);
      }
    } else if (p.type === 'enemy') {
      // I25: いたずら者 = ふわふわ綿ぼこりの丸い生き物。
      // 歩く = ぱこぱこ上下 + よろよろ + 進む方へ傾く / 落下中 = 伸びる /
      // 待機 = のろのろ呼吸 + まばたき + きょろきょろ /
      // 着地 = おどろく (つぶれてはねる + びっくりの「!」+ びっくり顔 0.4 秒)。
      // 全部 transform だけ (明るさを変えない = 明滅しない。ART)。
      const s = p.r * TYPE_SCALE.enemy;
      const ph = ((p.id * 53) % 17) / 17 * Math.PI * 2;
      // 着地検出 (落下中 → 着地 になった刻みをおどろきとする)
      const wasFalling = prevEnemyFalling.get(p.id);
      prevEnemyFalling.set(p.id, !!p.falling);
      if (p.landed && wasFalling) {
        enemyLandAt.set(p.id, elapsed);
        spawnExclaim(p.x, p.y + s * 1.9); // I25 2周目: 頭の上に小さい「!」
      }
      // 煙の為に今の位置を覚えておく (消えたら最後の位置でぽんっと)
      _enemySeenNow.add(p.id);
      enemySeen.set(p.id, { x: p.x, y: p.y });
      let sx = s, sy = s, dy = 0, rot = 0;
      const t0 = enemyLandAt.get(p.id);
      const startled = t0 !== undefined && elapsed - t0 < 0.4;
      const falling = !p.landed && p.falling;
      const walking = p.landed && Math.abs(p.vx) > 0.02;
      // I25 2周目: 待機 = 歩いていないし落下していない (始めから乗っている敵は
      // sim では landed にならないので !landed も待機と見る)
      const idle = !walking && !falling;
      // I25 2周目: まばたき (待機のときだけ。4.6 秒ごとに 0.13 秒)
      const blink = idle && !startled && ((elapsed + ph) % 4.6) < 0.13;
      if (startled) {
        // おどろく: つぶれてはねる (0.4 秒) + I25 2周目: びっくりしてちょっと跳ねる
        const k = (elapsed - t0) / 0.4;
        const q = Math.sin(Math.PI * Math.min(1, k * 1.7)) * (1 - k);
        sy = s * (1 - 0.26 * q);
        sx = s * (1 + 0.18 * q);
        dy = Math.sin(Math.PI * Math.min(1, k * 1.35)) * 0.10;
      } else if (walking) {
        // 歩く: ぱこぱこ + 進む方へ少しためる + I25 2周目: よろよろの揺れ
        const w = elapsed * 9 + ph;
        dy = Math.abs(Math.sin(w)) * 0.05;
        sy = s * (1 + 0.07 * Math.sin(w * 2));
        sx = s * (1 - 0.06 * Math.sin(w * 2));
        rot = (p.vx > 0 ? -1 : 1) * 0.10 + Math.sin(w * 0.5) * 0.035;
      } else if (falling) {
        // 落下中: すっと伸びる
        sy = s * 1.12; sx = s * 0.92;
      } else {
        // 待機 (棚の上・眠り): のろのろ呼吸
        const b = Math.sin(elapsed * 1.7 + ph);
        sy = s * (1 + 0.035 * b);
        sx = s * (1 - 0.025 * b);
      }
      _dummy.position.set(p.x, p.y + dy, 0);
      _dummy.rotation.set(0, 0, rot);
      _dummy.scale.set(sx, sy, s);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
      // I25 2周目: ふわもこのはこ (体と同じつぶれ延びを追従する)
      const haloMesh = particleMeshes.fluffHalo;
      if (haloMesh) {
        const hi = counts.fluffHalo++;
        if (hi < haloMesh.count) {
          _dummy.position.set(p.x, p.y + dy, 0);
          _dummy.rotation.set(0, 0, rot);
          _dummy.scale.set(sx * 2.9, sy * 2.9, 1);
          _dummy.updateMatrix();
          haloMesh.setMatrixAt(hi, _dummy.matrix);
        }
      }
      // 顔: 落下中 or 着地直後 = おどろいた顔 / まばたき (待機) / calm
      const faceKey = (startled || falling) ? 'faceSurprised'
        : blink ? 'faceBlink' : 'faceCalm';
      const faceMesh = particleMeshes[faceKey];
      if (faceMesh) {
        const fi = counts[faceKey]++;
        if (fi < faceMesh.count) {
          // I25 2周目: 待機时 face が きょろきょろ (左右に少しずれる)
          const look = idle && !blink ? Math.sin(elapsed * 0.55 + ph * 1.7) * 0.09 * s : 0;
          _dummy.position.set(p.x + look, p.y + dy, s * 1.08);
          _dummy.rotation.set(0, 0, rot);
          const fs = s * 1.5;
          _dummy.scale.set(fs, fs, 1);
          _dummy.updateMatrix();
          faceMesh.setMatrixAt(fi, _dummy.matrix);
        }
      }
    } else {
      const s = p.r * TYPE_SCALE[p.type];
      _dummy.scale.set(s, s, s);
      _dummy.rotation.set(0, 0, 0);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (p.type === 'lava') { lavaX += p.x; lavaY += p.y; lavaN++; }
  }
  for (const type of PARTICLE_TYPES) {
    const mesh = particleMeshes[type];
    if (!mesh) continue;
    // 使っていない实例は 0 スケールで隠す
    for (let i = counts[type]; i < mesh.count; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.0001, 0.0001, 0.0001);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  if (particleMeshes.stone && particleMeshes.stone.instanceColor) {
    particleMeshes.stone.instanceColor.needsUpdate = true;
  }
  if (particleMeshes.gold && particleMeshes.gold.instanceColor) {
    particleMeshes.gold.instanceColor.needsUpdate = true;
  }
  // I25: 使っていない顔实例は 0 スケールで隠す (I25 2周目: まばたきとはこも)
  for (const key of ['faceCalm', 'faceSurprised', 'faceBlink', 'fluffHalo']) {
    const mesh = particleMeshes[key];
    if (!mesh) continue;
    for (let i = counts[key]; i < mesh.count; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.scale.set(0.0001, 0.0001, 0.0001);
      _dummy.updateMatrix();
      mesh.setMatrixAt(i, _dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  // I25: 消えたいたずら者 (溶岩/岩に触れた・まめあかりに届いた) → ぽんっと煙
  for (const [id, pos] of enemySeen) {
    if (!_enemySeenNow.has(id)) {
      spawnSmokePuff(pos.x, pos.y);
      enemySeen.delete(id);
    }
  }
  _enemySeenNow.clear();
  // 溶岩の光 (I14: 目標値だけ here で作り、強さは frame でなめらかに寄せる。
  // 溶岩が石になると目標が 0 へ下がり、橙の光が「すっと」消える)
  if (lavaN > 0) {
    // I05 2 周目: 上限 2.6 → 2.8 (まわりの壁を橙に照らす光を一段強く)。
    lavaLightTarget = Math.min(2.8, 0.5 + lavaN * 0.18);
    if (lavaLight) lavaLight.position.set(lavaX / lavaN, lavaY / lavaN, 1.2);
    // I26: にじみの光はもう少し手前 (壁と粒のあいだ) に置いて、壁へ広く橙を落とす
    if (lavaSoftLight) lavaSoftLight.position.set(lavaX / lavaN, lavaY / lavaN, 2.4);
  } else {
    lavaLightTarget = 0;
  }
}

function renderHero(state) {
  if (!heroGroup) return;
  const h = state ? state.hero : { x: 0, y: 2, r: 0.5 };
  const nearLava = lavaNearHero(state);
  // 顔の決定: 勝ち=大喜び / 負け=失敗 / 溶岩が近い=どきどき / その他=待つ
  let mode;
  if (phase === 'win') mode = 'joy';
  else if (phase === 'lose') mode = 'fail';
  // I20: 失敗の場所を見せる間 (phase は play のまま) も失敗の顔にする
  else if (phase === 'play' && loseFocusAt >= 0 && st && st.result) mode = 'fail';
  else mode = nearLava > 0 ? 'nervous' : 'wait';
  if (mode !== heroMode) {
    heroMode = mode;
    heroModeStart = elapsed;
    // 失敗: すすだらけ (体色とぶるす) — けがではなくおどけ
    if (mode === 'fail' && !heroSooty) {
      heroSooty = true;
      for (const b of heroGroup.userData.bodyMeshes) b.material = heroGroup.userData.sootMat;
      for (const c of heroGroup.children) if (c.name === 'soot') c.visible = true;
    }
  }
  const t = elapsed - heroModeStart;
  const ud = heroGroup.userData;

  let x = h.x, y = h.y, rotZ = 0, squash = 1;
  let eyeY = 1.3;            // 目の縦の広さ (まばたきは別に掛ける)
  let pupilS = 1;            // 瞳の大きさ (0 で隠す)
  let sparkS = 1;            // てん の大きさ
  let mouthX = 1.4, mouthY = 0.7;
  let lampI = 1.25, glowO = 0.55, lightI = 0.95; // I26: 灯りの光の基準を 0.7 → 0.95
  let pupilDX = 0;
  let pupilOrbit = false;
  let browLift = 0;             // 眉の高さ (顔ごとの付け足し)
  let browTilt = 0;             // 眉の傾き (正 = 困り眉・内側が上がる)

  // まばたき (約 3.4 秒ごとに 0.24 秒・なめらかに閉じて開く)
  const bc = elapsed % 3.4;
  const blink = (bc > 3.16) ? 1 - Math.sin(((bc - 3.16) / 0.24) * Math.PI) * 0.9 : 1;

  if (mode === 'wait') {
    // 待つ: からだのゆれ + きょろきょろ (瞳が slow に動き、からだも少し付いていく)
    y += Math.sin(elapsed * 2.2) * 0.045;
    rotZ = Math.sin(elapsed * 1.3) * 0.03;
    pupilDX = 0.05 * Math.sin(elapsed * 0.9) * Math.sin(elapsed * 0.37 + 1.2);
    rotZ += pupilDX * 0.6;
    // I07 2周目: 時々「きょとん」— 約 6.5 秒ごとに 0.55 秒、目が少し見開いて小首を傾げる
    const ac = elapsed % 6.5;
    if (ac < 0.55) {
      const k = Math.sin((ac / 0.55) * Math.PI);
      eyeY *= 1 + 0.14 * k;
      y += k * 0.05;
      rotZ += k * 0.09;
    }
  } else if (mode === 'nervous') {
    // どきどき: 溶岩が近いほど強く震える・目が丸い・瞳がすぼまる・灯りがそわそわ
    const near = nearLava;
    x += Math.sin(elapsed * 37) * 0.022 * near;
    y += Math.cos(elapsed * 43) * 0.016 * near;
    rotZ = Math.sin(elapsed * 29) * 0.05 * near;
    eyeY = 1.3 * (1 + 0.25 * near);
    pupilS = 1 - 0.3 * near;
    mouthX = 0.8; mouthY = 1.1; // 「o」の口
    browTilt = 0.3 + 0.35 * near; // 困り眉 (内側が上がる)
    lampI = 1.25 + Math.sin(elapsed * 16) * 0.3 * near;
    glowO = 0.55 + 0.2 * near;
  } else if (mode === 'joy') {
    // 大喜び: ぴょんぴょん + にこにこつのめ + 大口 + 灯りが元気に (I17 のはねは重ねない)
    y += Math.abs(Math.sin(elapsed * 7)) * 0.35;
    rotZ = Math.sin(elapsed * 7) * 0.12;
    eyeY = 0.4;               // 幸せをつぶった目
    pupilS = 0.001; sparkS = 0.001;
    mouthX = 2.3; mouthY = 1.7;
    browLift = 0.05;          // 喜びの眉 (上がる)
    lampI = 1.8 + Math.sin(elapsed * 10) * 0.15;
    glowO = 0.8;
    lightI = 1.25; // I26: 大喜びの灯りも従来比で少し強く
  } else {
    // 失敗: ぐにゃぐにゃ + めがぐるぐる + くしゃみ 2 回 (0.7 秒と 2.0 秒)
    rotZ = Math.sin(elapsed * 3) * 0.25;
    eyeY = 0.55;              // 眠たげな目
    mouthX = 1.7; mouthY = 1.2;
    pupilOrbit = true;
    let puffT = -1;
    for (const s of [0.7, 2.0]) {
      if (t >= s && t < s + 0.45) puffT = t - s;
      if (t >= s - 0.16 && t < s) squash = 0.86; // 吸う (つぶれる)
    }
    if (puffT >= 0) {
      squash = 1.14;          // はんくしゃみ (のびる)
      const k = puffT / 0.45;
      for (const c of heroGroup.children) {
        if (c.name !== 'puff') continue;
        c.visible = true;
        c.position.set(
          c.userData.vx * puffT * 0.9,
          -0.1 + c.userData.vy * puffT,
          0.45 + c.userData.vz * puffT * 0.6
        );
        const ps = 0.6 + k * 1.4;
        c.scale.set(ps, ps, ps);
        c.material.opacity = 0.85 * (1 - k);
      }
    } else {
      for (const c of heroGroup.children) if (c.name === 'puff') c.visible = false;
    }
  }

  // I17: 宝が届いたとき、少しはねて口を開き、灯りが元気に (気持ちよさ)
  // I17 2周目: てんが輝く + 小さな首の傾ぎ + ほっぺが赤っぽく
  const eatK = Math.max(0, 1 - (elapsed - heroEatAt) / 0.45);
  let eatEk = 0;
  if (eatK > 0 && (mode === 'wait' || mode === 'nervous')) {
    const ek = Math.sin((1 - eatK) * Math.PI);
    eatEk = ek;
    y += ek * 0.10;
    squash = 1 + ek * 0.06;
    rotZ += ek * 0.05 * Math.sin((1 - eatK) * Math.PI * 2); // 小さな首の傾ぎ
    mouthY *= 1 + 0.6 * ek;
    sparkS *= 1 + 0.8 * ek; // てんが輝く
    lampI += 0.5 * ek;
    glowO += 0.25 * ek;
  }

  heroGroup.position.set(x, y, 0.15);
  heroGroup.rotation.z = rotZ;
  heroGroup.scale.set(1, squash, 1);

  // 目・瞳・てん・口・眉・手・ほっぺを顔の値で更新
  for (const c of heroGroup.children) {
    const n = c.name;
    const side = c.userData.side || 0;
    if (n === 'eye') {
      c.scale.set(1, eyeY * blink, 0.55);
    } else if (n === 'pupil') {
      let ox = pupilDX, oy = 0;
      if (pupilOrbit) {
        ox = Math.cos(elapsed * 6.5) * 0.035;
        oy = Math.sin(elapsed * 6.5) * 0.035;
      }
      c.position.set(c.userData.bx + ox, c.userData.by + oy, 0.46);
      c.scale.set(pupilS, pupilS, pupilS);
      c.visible = pupilS > 0.01;
    } else if (n === 'sparkle') {
      c.position.set(c.userData.bx + pupilDX * 0.8, c.userData.by, 0.51);
      c.scale.set(sparkS, sparkS, sparkS);
      c.visible = sparkS > 0.01 && blink > 0.5;
    } else if (n === 'brow') {
      // 眉: 困り眉 (内側が上がる) / 喜びの眉 (上がる) / 失敗は左右非対称のおどけ
      if (mode === 'fail') {
        c.rotation.z = side * 0.35;
        c.position.y = c.userData.by + 0.02;
      } else {
        c.rotation.z = -side * browTilt;
        c.position.y = c.userData.by + browLift;
      }
    } else if (n === 'arm') {
      // 手: 待つ=ゆれ / どきどき=震える / 大喜び=上に上げる / 失敗=だらんと下
      let ay = c.userData.by, ar = 0;
      if (mode === 'wait') {
        ay += Math.sin(elapsed * 2.2 + side * 1.5) * 0.03;
        ar = side * 0.12 * Math.sin(elapsed * 1.3);
      } else if (mode === 'nervous') {
        ay += Math.sin(elapsed * 40 + side * 2) * 0.02 * nearLava;
        ar = side * 0.2;
      } else if (mode === 'joy') {
        ay += 0.24 + Math.sin(elapsed * 7 + side) * 0.05;
        ar = -side * 0.7;
      } else {
        ay -= 0.05;
        ar = side * 0.35;
      }
      c.position.y = ay;
      c.rotation.z = ar;
    } else if (n === 'cheek') {
      // ほっぺ: 大喜びで強くなる / 失敗のすすの時は薄く /
      // I17 2周目: 宝が届いた時は少し赤っぽく (eatEk)
      let cs = 1, co = 0.45;
      if (mode === 'joy') { cs = 1.35; co = 0.75; }
      else if (mode === 'fail') { co = 0.18; }
      if (eatEk > 0.01) { cs *= 1 + 0.2 * eatEk; co = Math.min(0.8, co + 0.3 * eatEk); }
      c.scale.set(cs, 0.62 * cs, 0.4);
      c.material.opacity = co;
    }
  }

  // I07 2周目: どきどきの汗だく (溶岩がかなり近い時・頭の右からしたたり落ちる)
  const sweat = ud.sweat;
  if (mode === 'nervous' && nearLava > 0.3) {
    const u = (elapsed % 1.3) / 1.3;
    sweat.visible = true;
    sweat.position.y = 0.66 - u * 0.3;
    let op = 0.9;
    if (u < 0.15) op = 0.9 * (u / 0.15);
    else if (u > 0.7) op = 0.9 * (1 - (u - 0.7) / 0.3);
    sweat.material.opacity = op;
    const pop = u < 0.15 ? 0.6 + (u / 0.15) * 0.55 : 1.15;
    sweat.scale.set(0.8 * pop, 1.15 * pop, 0.8 * pop);
  } else {
    sweat.visible = false;
  }

  // I07 2周目: 失敗のめぐるぐるの星 (頭のまわりを のろのろ 回る)
  let di = 0;
  for (const c of heroGroup.children) {
    if (c.name !== 'dizzy') continue;
    if (mode !== 'fail') { c.visible = false; di++; continue; }
    c.visible = true;
    const a = elapsed * 2.6 + di * Math.PI;
    c.position.set(Math.cos(a) * 0.42, 0.98 + Math.sin(elapsed * 4 + di) * 0.06, 0.25 + Math.sin(a) * 0.18);
    c.rotation.y = elapsed * 5;
    c.rotation.z = elapsed * 3;
    di++;
  }

  ud.mouth.scale.set(mouthX, mouthY, 0.5);

  // 灯りのゆらめき (顔ごとの強さ + 待っている時の小さな呼吸)
  ud.lamp.material.emissiveIntensity = lampI;
  ud.lampLight.intensity = lightI;
  ud.glow.material.opacity = glowO + Math.sin(elapsed * 2.3) * 0.03;
}

function updatePinScreens() {
  scene.updateMatrixWorld(true);
  // I24: 手前パスの環境光を蔵ごとの色に追従させる
  if (frontAmb && ambLight) {
    frontAmb.color.copy(ambLight.color);
    frontAmb.intensity = ambLight.intensity;
  }
  // I29: 持ち手を画面上で 46 画素以上にする (指での操作。縦長の画面でも)
  // 持ち手の球は半径 0.6 (直径 1.2。I06 2 周目で 0.48 から大きく)。距離から
  // 画素/単位 を計算して不足分を拡大。
  const vFov = (camera.fov * Math.PI) / 180;
  const dist = Math.max(1, camera.position.z - 1.0); // 持ち手は z ≈ 1.0
  const pxPerUnit = (window.innerHeight / 2) / (Math.tan(vFov / 2) * dist);
  const hs = Math.min(2.6, Math.max(1, 46 / (1.2 * pxPerUnit)));
  // 当たりは 44 画素以上 (指の先)。持ち手より大きい時は持ち手の少し外まで。
  pinHitR = Math.max(44, 0.6 * hs * pxPerUnit + 8);
  for (const po of pinObjects) {
    po.handle.getWorldPosition(_v);
    po.handle.scale.set(hs, hs, hs);
    // I24: 代理は持ち手を追う (引くアニメーションと visibility も)
    if (po.front) {
      po.front.position.set(_v.x, _v.y, _v.z);
      po.front.scale.set(hs, hs, hs);
      po.front.visible = po.group.visible;
      po.front.material.opacity = po.handle.material.opacity;
      po.front.material.transparent = po.handle.material.transparent;
    }
    _v.project(camera);
    po.screen.x = (_v.x + 1) / 2 * window.innerWidth;
    po.screen.y = (1 - _v.y) / 2 * window.innerHeight;
  }
}

function animatePins(dt) {
  for (const po of pinObjects) {
    if (!po.visual.pulling) continue;
    po.visual.t += dt;
    const k = Math.min(1, po.visual.t / PULL_DUR);
    // I31: しゅっと滑る — まず少しゆるめる (引き方向へ少し沈んで戻る)
    // から、ease-out で素早く滑って出る (前は一定速だった)。
    let d;
    if (po.visual.t < PULL_ANTICIP) {
      d = -0.09 * Math.sin((po.visual.t / PULL_ANTICIP) * Math.PI);
    } else {
      const s = (po.visual.t - PULL_ANTICIP) / (PULL_DUR - PULL_ANTICIP);
      d = 0.09 + PULL_DIST * (1 - (1 - s) * (1 - s));
    }
    // I31: 小さな揺れ — 引き方向に垂直に、減衰しながら振れる。
    // 続けて抜いている (combo) と少し大きくなる (楽しくなる動き)。
    const amp = 0.05 * (1 + Math.min(4, pinPullCombo) * 0.12);
    const wob = amp * Math.exp(-po.visual.t * 7) * Math.sin(po.visual.t * 42 + po.visual.ph);
    const px = -po.def.pullY, py = po.def.pullX;
    po.group.position.set(po.def.pullX * d + px * wob, po.def.pullY * d + py * wob, 0);
    po.group.rotation.z = wob * 0.4;
    // I31: 透明度は滑りの後半で薄くなる (前半は滑っているのが見える)
    const fade = k < 0.55 ? 1 : 1 - (k - 0.55) / 0.45;
    po.handle.material.opacity = fade;
    po.handle.material.transparent = true;
    if (k >= 1) {
      po.visual.pulling = false;
      po.group.visible = false;
    }
  }
}

// ---------- 刻みの進め方 ----------
// I09: 音の聞き耳。sim の状態を毎フレーム見て、落ちた・固まった・届いたを音にする。
// 音は絵の側だけで、sim の計算には影響しない (hash は変わらない)。
let prevStoneN = 0;                 // 前のフレームの石の数 (増えたら「じゅっ」)
const prevGoldVy = new Map();       // 宝粒ごとの前の刻みの vy (積もったを拾う)

function resetSoundListeners() {
  prevStoneN = 0;
  prevGoldVy.clear();
}

function listenSimEvents(state) {
  if (!state) { setLevels(0, 0); return; }
  let waterN = 0, lavaN = 0, lavaFalling = false, stoneN = 0;
  for (const p of state.particles) {
    if (!p.active) continue;
    const sp = Math.hypot(p.vx, p.vy);
    if (p.type === 'water') {
      if (sp > 0.5) waterN++;
    } else if (p.type === 'lava') {
      if (sp > 0.4) lavaN++;
      if (p.vy < -0.8) lavaFalling = true;
    } else if (p.type === 'stone') {
      stoneN++;
    } else if (p.type === 'gold') {
      // 速く落ちていた宝が急に止まった = ぶつかって積もった
      const pv = prevGoldVy.get(p.id);
      if (pv !== undefined && pv < -2.0 && p.vy > -1.0 && sp < 1.2) sfxGoldJingle();
      prevGoldVy.set(p.id, p.vy);
    }
  }
  if (stoneN > prevStoneN) sfxFreeze();
  prevStoneN = stoneN;
  if (lavaFalling) sfxLavaDrip();
  setLevels(Math.min(1, waterN / 10), Math.min(1, lavaN / 10));
}

let sfxGoldSeen = 0; // I30: 宝の音の基準 (openStage で 0 に戻す)

function onPlayStep() {
  if (st.goldAtHero > sfxGoldSeen) {
    sfxGoldSeen = st.goldAtHero;
    sfxCoin(); // 宝どーん
    // I17: 届いた気持ちよさ (流れ込み + まめあかりのはね + 数ではね)
    // I17 2周目: 0.9 秒以内に続けて届くと演出が少し強くなる (streak)
    if (elapsed - lastGoldArriveAt < 0.9) goldStreak = Math.min(5, goldStreak + 1);
    else goldStreak = 0;
    lastGoldArriveAt = elapsed;
    heroEatAt = elapsed;
    spawnGoldArriveFx(st.hero.x, st.hero.y, 1 + goldStreak * 0.09);
    goldCountPopT = 0;
    updateGoldCount();
  }
}

function stepPlay(dt) {
  if (!st) return;
  // I30: 刻みの進め方は早送り (sim.js の simulate/runUntil) と同じ
  // sim.js の関数を通る: createState / pullPin / stepTick / stateHash。
  // settled か結果の時は advanceByTime が何もせず、刻みは進まない。
  const hadResult = !!st.result;
  const r = advanceByTime(st, dt, tickAccum, PLAY_MAX_STEPS, PLAY_CATCHUP_TICKS, onPlayStep);
  tickAccum = r.accum;
  if (!hadResult && st.result) onResult();
}

function onResult() {
  last = {
    result: st.result,
    reason: st.reason,
    pulls: st.pinsPulled,
    ticks: st.tick,
    hash: stateHash(st),
    goldAtHero: st.goldAtHero,
  };
  attempts[currentStageId] = (attempts[currentStageId] || 0) + 1;
  if (st.result === 'win') {
    const a = attempts[currentStageId];
    stars[currentStageId - 1] = a === 1 ? 3 : (a === 2 ? 2 : 1);
    setPhase('win');
    sfxWin();
  } else {
    sfxLose();
    // I20: すぐ失敗画面を出さず、まず失敗した場所を見せてから出す
    const h = st.hero;
    loseFocus = { x: h ? h.x : 0, y: h ? h.y : 2 };
    loseFocusAt = elapsed;
  }
  saveProgress(); // I32: 星と挑戦回数を記録する (読めなくても止まらない)
}

// ---------- 画面の切り替え ----------
const screens = {
  title: document.getElementById('screen-title'),
  select: document.getElementById('screen-select'),
  win: document.getElementById('screen-win'),
  lose: document.getElementById('screen-lose'),
  allClear: document.getElementById('screen-allclear'),
  paused: document.getElementById('screen-paused'),
};
const hud = document.getElementById('hud');
const stageNameEl = document.getElementById('stage-name');
// I17: 届いた宝の数を示す (届くとはねる)
const goldCountEl = document.getElementById('gold-count');
function updateGoldCount() {
  if (!goldCountEl || !st) return;
  goldCountEl.textContent = `宝 ${st.goldAtHero} / ${st.needGold}`;
}

// I11: 面の一覧。蔵ごとに 4 面ずつ、星と「まだの面」を見せる。
// 星が無い実在の面は光る縁 (fresh)、勝った面は done、まだ無い面 (蔵 5) は locked。
// I11 2周目: disabled 属性の同期 (以前は 13〜16 が HTML の disabled のまま
// 開けなかった)・面の名前の同期・次に遊ぶ面の印 (next)・進捗の行と蔵ごとの数。
const STAGE_COUNT = 20;
function renderSelect() {
  // まだ遊んでいない一番前の面 (Enter と同じ target)
  let nextId = 0;
  for (const s of STAGES) { if (stars[s.id - 1] === 0) { nextId = s.id; break; } }
  const placeDone = [0, 0, 0, 0, 0, 0];
  const placeTotal = [0, 0, 0, 0, 0, 0];
  for (let i = 1; i <= STAGE_COUNT; i++) {
    const card = document.getElementById('btn-stage-' + i);
    const starsEl = document.getElementById('sc-stars-' + i);
    const nameEl = document.getElementById('sc-name-' + i);
    if (!card) continue;
    const def = STAGES.find(s => s.id === i);
    const n = stars[i - 1];
    if (def) { placeTotal[def.place]++; if (n > 0) placeDone[def.place]++; }
    if (!def) {
      card.disabled = true; // まだ無い面は押せない (属性とクラスを同時に)
      card.classList.add('locked');
      card.classList.remove('fresh', 'done', 'next');
      if (starsEl) starsEl.textContent = '—';
    } else {
      card.disabled = false;
      card.classList.remove('locked');
      // 名前は stages.js から (「苔の蔵・水と溶岩」→「水と溶岩」)
      const short = def.name.includes('・') ? def.name.split('・').slice(1).join('・') : def.name;
      if (nameEl && nameEl.textContent !== short) nameEl.textContent = short;
      if (n > 0) {
        card.classList.remove('fresh', 'next');
        card.classList.add('done');
        if (starsEl) starsEl.textContent = '★'.repeat(n) + '☆'.repeat(3 - n);
      } else {
        card.classList.remove('done', 'next');
        card.classList.add('fresh');
        if (starsEl) starsEl.textContent = '☆☆☆';
        if (i === nextId) card.classList.add('next'); // 次に遊ぶ面の印
      }
    }
  }
  // 進捗の行: 合計の星と、遊んだ面 / まだの面の数
  const prog = document.getElementById('select-progress');
  if (prog) {
    const totalStars = stars.reduce((a, b) => a + (b || 0), 0);
    const played = STAGES.filter(s => stars[s.id - 1] > 0).length;
    prog.textContent = `★ ${totalStars} / ${STAGES.length * 3} ・ 遊んだ ${played} / ${STAGES.length} 面 ・ まだ ${STAGES.length - played} 面`;
  }
  // 蔵ごとの数 (遊んだ面 / ある面)。面が無い蔵は空。
  for (let p = 1; p <= 5; p++) {
    const el = document.getElementById('place-count-' + p);
    if (el) el.textContent = placeTotal[p] ? `${placeDone[p]} / ${placeTotal[p]}` : '';
  }
}

function setPhase(p) {
  phase = p;
  if (p !== 'win') hideWinDancers(); // I19: win を出たら宝の粒は舞わせない
  // I20: 遊ぶ所から離れたら失敗の寄せと輪を消して、カメラを戻す
  if (p === 'title' || p === 'select' || p === 'allClear') { resetLoseFocus(); fitCamera(); setMusic(0); } // I27: 曲は遊ぶ所だけで鳴らす
  for (const key of Object.keys(screens)) screens[key].classList.add('hidden');
  hud.classList.add('hidden');
  if (p === 'title') screens.title.classList.remove('hidden');
  else if (p === 'select') { screens.select.classList.remove('hidden'); renderSelect(); }
  else if (p === 'play') hud.classList.remove('hidden');
  else if (p === 'win') {
    screens.win.classList.remove('hidden');
    document.getElementById('win-info').textContent =
      `宝 ${last ? last.goldAtHero : 0} 粒とどいた  ${last ? last.ticks : 0} 刻み`;
    const nextBtn = document.getElementById('btn-next');
    nextBtn.textContent = hasNextStage() ? '次の面へ' : '五つの蔵のむこうへ';
    // I04 (2周目): 次の面の名前を見せる (最後の面の後は「むこうへ」)
    const wnEl = document.getElementById('win-next-info');
    if (wnEl) {
      const nextDef = STAGES.find(s => s.id > currentStageId);
      wnEl.textContent = nextDef ? `次は ${nextDef.id} 面・${nextDef.name}` : '五つの蔵のむこうへ…';
    }
    startWinFx(); // I19: 星が順にはねて出る + 宝の粒が舞う + はじけ
  } else if (p === 'lose') {
    screens.lose.classList.remove('hidden');
    const reason = last ? last.reason : '';
    document.getElementById('lose-reason').textContent = loseText(reason);
    // I20: 題とおどけの動きも理由ごとに変える (動きは style.css の fx- クラス)
    document.getElementById('lose-title').textContent = loseTitle(reason);
    for (const r of LOSE_FX_REASONS) screens.lose.classList.remove('fx-' + r);
    if (LOSE_FX_REASONS.includes(reason)) screens.lose.classList.add('fx-' + reason);
  } else if (p === 'allClear') {
    screens.allClear.classList.remove('hidden');
    renderAllClear(); // I32: 題と合計の星と「もう一度」
  } else if (p === 'paused') screens.paused.classList.remove('hidden');
}

// I32: 全部終わった画面の星 (合計の星と、蔵ごとの内訳)
const PLACE_NAMES = ['苔の蔵', '氷室の蔵', 'からくりの蔵', '砂時計の蔵', '火の山の蔵'];
function renderAllClear() {
  const total = stars.reduce((a, b) => a + b, 0);
  const el = document.getElementById('ac-stars');
  if (el) el.textContent = `合計の星 ★ ${total} / ${STAGE_COUNT * 3}`;
  const det = document.getElementById('ac-detail');
  if (det) {
    det.textContent = PLACE_NAMES.map((nm, pi) => {
      let t = 0;
      for (let i = 0; i < 4; i++) t += stars[pi * 4 + i] || 0;
      return `${nm} ★${t}`;
    }).join('  ·  ');
  }
}

function loseText(reason) {
  switch (reason) {
    case 'lava-hero': return 'くしゃみのきせきに すすだらけ…';
    case 'rock-hero': return 'どすん！ めがぐるぐる…';
    case 'lava-gold': return '宝が とーけ とーけ…';
    case 'enemy-hero': return 'いたずら者に ぼくっと ぶつかった…';
    case 'stuck': return '宝が まだまだ こない…';
    default: return 'もういちど やろう';
  }
}

// I20: 失敗の題も理由ごとに変える (動きは #screen-lose の fx- クラス)
const LOSE_FX_REASONS = ['lava-hero', 'rock-hero', 'lava-gold', 'enemy-hero', 'stuck'];
function loseTitle(reason) {
  switch (reason) {
    case 'lava-hero': return 'あっくしん！';
    case 'rock-hero': return 'めがぐるぐる…';
    case 'lava-gold': return 'とーけ とーけ…';
    case 'enemy-hero': return 'どっきり！';
    case 'stuck': return 'とまらない…';
    default: return 'こけちゃった…';
  }
}

function hasNextStage() {
  return STAGES.some(s => s.id > currentStageId);
}

function openStage(id) {
  const def = STAGES.find(s => s.id === id);
  if (!def) return;
  currentStageId = id;
  stageDef = def;
  st = createState(def, 1);
  last = null;
  paused = false;
  benchMode = false;
  tickAccum = 0;
  sfxGoldSeen = 0; // I30: 宝の音の基準を戻す
  resetSoundListeners();
  resetFreezeFx();
  resetGoldFx();
  resetEnemyFx();   // I25: 前の面のいたずら者の追跡と煙を消す
  resetLoseFocus(); // I20: 前の面の失敗の寄せと輪を消す
  resetHintFx();    // I24: 前の面の環を消す
  resetHoleFx();    // I31: 前の面の穴の光と連続の数を消す
  fitCamera();      // I20: 失敗で寄っていたカメラを戻す
  buildScene(def);
  updateGoldCount();
  // I24: 1〜3 面は「危ない的」の環を 5 秒見せる
  if (def.id >= 1 && def.id <= 3) dangerHintAt = elapsed;
  stageNameEl.textContent = `${def.id} 面・${def.name}`;
  setMusic(def.place); // I27: 蔵ごとの静かな曲 (win/lose の間も鳴り続け、次蔵で変わる)
  setPhase('play');
}

function startGame() {
  // まだ勝っていない一番前の面
  let target = 1;
  for (const s of STAGES) {
    if (stars[s.id - 1] === 0) { target = s.id; break; }
    target = s.id;
  }
  openStage(target);
}

function retry() { openStage(currentStageId); }

function goNext() {
  if (hasNextStage()) {
    openStage(currentStageId + 1);
  } else {
    setPhase('allClear');
  }
}

// I32: もう一度。1 面からやり直す (星と挑戦回数もリセットして記録する)
function playAgain() {
  for (let i = 0; i < stars.length; i++) stars[i] = 0;
  for (const k of Object.keys(attempts)) delete attempts[k];
  saveProgress();
  openStage(1);
}

function togglePause() {
  if (phase === 'play') { paused = true; setPhase('paused'); }
  else if (phase === 'paused') { paused = false; setPhase('play'); }
}

// I29: 音の入切 (M キーと HUD のボタンで同じ道を通す)
function toggleSound() {
  soundOn = !soundOn;
  setSoundEnabled(soundOn);
  updateSoundBtn();
}
function updateSoundBtn() {
  const el = document.getElementById('btn-sound-hud');
  if (el) el.textContent = soundOn ? 'おと on' : 'おと off';
}

// ---------- 音 (WebAudio は js/audio.js。I09) ----------
// ensureAudio / setEnabled / setLevels / 各種 sfx は audio.js から import 済み。

// ---------- bench (debug) ----------
function makeBenchStage(n) {
  const particles = [];
  const rng = mulberry(7);
  for (let i = 0; i < n; i++) {
    particles.push({ type: 'water', x: -5 + rng() * 4, y: 1.6 + rng() * 7.5 });
  }
  for (let i = 0; i < n; i++) {
    particles.push({ type: 'lava', x: 1 + rng() * 4, y: 1.6 + rng() * 7.5 });
  }
  return {
    id: 0, place: 1, name: 'bench', needGold: 999,
    // 主人公は床の下 (粒子が絶対に届かない所)。bench にピンが無いと
    // 「全部抜いた=stuck」判定にも掛かるので、確実に触れない所へ置く。
    hero: { x: 0, y: -0.9, r: 0.5 },
    walls: [
      { x1: -6, y1: 0, x2: 6, y2: 0, t: 0.5 },
      { x1: -6, y1: 0, x2: -6, y2: 10, t: 0.5 },
      { x1: 6, y1: 0, x2: 6, y2: 10, t: 0.5 },
      // 真ん中の仕切り (水と溶岩を離す)
      { x1: 0, y1: 0, x2: 0, y2: 6.5, t: 0.4 },
      // 左の池 (水)
      { x1: -5.75, y1: 1.0, x2: -0.4, y2: 1.0, t: 0.3 },
      // 右の池 (溶岩)
      { x1: 0.4, y1: 1.0, x2: 5.75, y2: 1.0, t: 0.3 },
    ],
    pins: [],
    particles,
    solution: [], fail: [],
  };
}

function startBench(n) {
  const def = makeBenchStage(Math.max(1, n | 0));
  currentStageId = currentStageId || 1;
  stageDef = def;
  st = createState(def, 1);
  last = null;
  paused = false;
  benchMode = true;
  tickAccum = 0;
  resetSoundListeners();
  resetFreezeFx();
  resetGoldFx();
  resetEnemyFx();   // I25
  resetLoseFocus(); // I20
  resetHintFx();    // I24
  resetHoleFx();    // I31
  setMusic(0);      // I27: bench は無音 (流れの音だけ)
  fitCamera();      // I20
  buildScene(def);
  setPhase('play');
}

// ---------- I18 2周目: タイトルの後ろの流れを切らさない ----------
// 1 回目の流れは自然に終わるが、そこで redeemo はしない:
// 眠った池の粒を稍稍づらして上へ戻し、届いた宝を滑り台の上へ戻す。
// 池は満ちたまま・流れは途切れないので、「水と溶岩と宝が動く場面」が
// タイトルと一覧の後ろで続いて見える。
function resetDemo() {
  demoSt = createState(DEMO_STAGE, 1);
  resetFreezeFx(); resetGoldFx(); resetEnemyFx();
  demoGoldSeen = 0;
  demoGoldQueue = [];
  demoRecycleAcc = 0;
}

// 池で眠っている 水と溶岩 を上へ戻す (1 回に 2 粒まで。稍稍づらして)。
function demoRecycle(st) {
  if (!st) return;
  const rng = st.rng;
  let woken = 0;
  for (const p of st.particles) {
    if (woken >= 2) break;
    if (!p.active || p.type === 'gold') continue;
    if (p.y >= 2.0 || !p.sleeping) continue;
    if (p.type === 'water') { p.x = -5.3 + rng() * 0.5; p.y = 9.2 + rng() * 0.6; }
    else { p.x = 3.75 + rng() * 0.75; p.y = 9.2 + rng() * 0.6; }
    p.vx = 0; p.vy = 0; p.sleeping = false; p.sleep = 0;
    woken++;
  }
  if (woken > 0 && st.settled) { st.settled = false; st.stillTicks = 0; st.lastMotionTick = st.tick; }
}

// 宝が届いた刻み (後ろの場面): 数を進め、戻す時刻を積む。
// 演出 (はね + きらめきの散り) は 1.6 秒に 1 回まで (窮屈にならないように)。
function demoGoldArrive(st) {
  if (!st || st.goldAtHero <= demoGoldSeen) return;
  demoGoldSeen = st.goldAtHero;
  demoGoldQueue.push(elapsed + 0.9 + fxRng() * 1.3);
  if (elapsed - demoFxAt < 1.6) return;
  demoFxAt = elapsed;
  heroEatAt = elapsed;
  spawnGoldArriveFx(st.hero.x, st.hero.y, 1);
}

// 届いた (または床で眠った) 宝を滑り台の上へ戻す。宝の流れも切らさない。
function demoGoldRespawn(st) {
  if (!st) return;
  for (let i = demoGoldQueue.length - 1; i >= 0; i--) {
    if (demoGoldQueue[i] > elapsed) continue;
    demoGoldQueue.splice(i, 1);
    respawnDemoGold(st);
  }
  for (const p of st.particles) {
    if (p.type === 'gold' && p.active && p.sleeping && p.y < 1.2) { respawnDemoGold(st); break; }
  }
}

function respawnDemoGold(st) {
  const p = st.particles.find(q => q.type === 'gold' && (!q.active || (q.sleeping && q.y < 1.2)));
  if (!p) return;
  p.active = true; p.sleeping = false; p.sleep = 0;
  p.x = -4.3 + fxRng() * 2.0; p.y = 6.4 + fxRng() * 3.0;
  p.vx = 0; p.vy = 0;
}

function recycleBench() {
  // 下まで落ちた粒 (と、山で眠った粒) を上に戻して、流れを切らさない。
  // 眠った粒も戻さないと山が成長して仕切りの上まで溜まり、流れが止まる。
  const rng = st.rng;
  for (const p of st.particles) {
    if (!p.active) continue;
    if (p.y < 1.35 || p.sleeping) {
      if (p.type === 'water') { p.x = -5 + rng() * 4.2; }
      else { p.x = 1 + rng() * 4.2; }
      p.y = 9.2 + rng() * 0.6;
      p.vx = 0; p.vy = 0;
      p.sleeping = false; p.sleep = 0;
    }
  }
}

// ---------- 入力 ----------
function onPointerDown(ev) {
  ensureAudio();
  if (phase === 'title') {
    // 「一覧へ」のクリックは開始にしない (click ハンドラに任せる)
    if (ev.target && ev.target.closest && ev.target.closest('#btn-to-select-title')) return;
    startGame(); return;
  }
  if (phase === 'play' && !paused) {
    // I20: 失敗の場所を見せっている間は、どこでもクリックで失敗画面へすぐ飛ぶ
    if (loseFocusAt >= 0 && st && st.result) { finishLoseFocus(); return; }
    // I29: HUD のボタン (一覧へ・一時停止・おと・やり直し) をタップした時は
    // ピンを抜かない (指での操作。ボタンは click ハンドラが処理する)。
    if (ev.target && ev.target.closest && ev.target.closest('button')) return;
    // ピンの持ち手的近辺で引く。
    // I19: 40px の中は「一番近いピン」を引く。持ち手が近いピン 2 本
    // (面15 の p2/p3 は約 33px 離れている) で、並びの一番最初のピンを
    // 引いてしまうバグがあった (押したピンが抜けない → 早送りと違う結果に)。
    // I29: 半径は pinHitR (44 画素以上)。近い方を選ぶので重なりは無傷。
    const x = ev.clientX, y = ev.clientY;
    let best = null, bestD = pinHitR;
    for (const po of pinObjects) {
      if (po.def.pulled) continue;
      const d = Math.hypot(po.screen.x - x, po.screen.y - y);
      if (d < bestD) { bestD = d; best = po; }
    }
    if (best) {
      pullPin(st, best.def.id);
      best.visual.pulling = true;
      best.visual.t = 0;
      // I31: 続けて抜く (1.6 秒以内) と音が上がる。抜けた穴から光。
      pinPullCombo = (elapsed - lastPullAt < 1.6) ? pinPullCombo + 1 : 0;
      lastPullAt = elapsed;
      sfxPinPull(pinPullCombo);
      spawnHoleGlowFx(best.def);
    }
  }
}

function onKeyDown(ev) {
  ensureAudio();
  const k = ev.key;
  if (k === 'Enter') {
    if (phase === 'title') startGame();
    else if (phase === 'select') startGame(); // I11 2周目: 一覧で Enter → まだの一番前の面
    else if (phase === 'win') goNext();
    else if (phase === 'lose') retry();
    else if (phase === 'allClear') playAgain(); // I32: Enter でもう一度
    else if (phase === 'paused') togglePause();
    // I20: 失敗の場所を見せている間も Enter ですぐ失敗画面へ
    else if (phase === 'play' && loseFocusAt >= 0 && st && st.result) finishLoseFocus();
  } else if (k === 'r' || k === 'R') {
    if (phase === 'play' || phase === 'win' || phase === 'lose' || phase === 'paused') retry();
  } else if (k === 'Escape') {
    if (phase === 'select') setPhase('title');
    // I04 (2周目): win/lose からも Esc で一覧へ (select→title と同じ流儀)
    else if (phase === 'win' || phase === 'lose') setPhase('select');
    else togglePause();
  } else if (k === 'm' || k === 'M') {
    toggleSound();
  }
}

function bindUI() {
  document.getElementById('btn-start').addEventListener('click', () => {
    ensureAudio();
    // pointerdown ですでに始まっていることがある (二重開始防止)
    if (phase === 'title') startGame();
  });
  // I11: 面の一覧への道 (タイトル・遊ぶ画面の HUD)
  document.getElementById('btn-to-select-title').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'title') setPhase('select');
  });
  document.getElementById('btn-to-select-hud').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'play' || phase === 'paused') setPhase('select');
  });
  document.getElementById('btn-select-back').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'select') setPhase('title');
  });
  // I11: 面のカード (クリックで始められる。まだ無い面は開かない)
  for (let i = 1; i <= STAGE_COUNT; i++) {
    const el = document.getElementById('btn-stage-' + i);
    if (!el) continue;
    el.addEventListener('click', () => {
      ensureAudio();
      if (phase !== 'select') return;
      if (!STAGES.some(s => s.id === i)) return; // まだ無い面
      openStage(i);
    });
  }
  document.getElementById('btn-retry-hud').addEventListener('click', () => { ensureAudio(); retry(); });
  // I29: 指での操作。HUD の一時停止とおと、一時停止画面のボタン
  document.getElementById('btn-pause-hud').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'play' && !paused) togglePause();
  });
  document.getElementById('btn-sound-hud').addEventListener('click', () => { ensureAudio(); toggleSound(); });
  document.getElementById('btn-resume').addEventListener('click', () => { ensureAudio(); togglePause(); });
  document.getElementById('btn-retry-paused').addEventListener('click', () => { ensureAudio(); retry(); });
  document.getElementById('btn-to-select-paused').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'paused') setPhase('select');
  });
  updateSoundBtn();
  document.getElementById('btn-next').addEventListener('click', () => { ensureAudio(); goNext(); });
  document.getElementById('btn-retry-win').addEventListener('click', () => { ensureAudio(); retry(); });
  document.getElementById('btn-retry-lose').addEventListener('click', () => { ensureAudio(); retry(); });
  // I04 (2周目): win/lose 画面から面の一覧へ
  document.getElementById('btn-to-select-win').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'win') setPhase('select');
  });
  document.getElementById('btn-to-select-lose').addEventListener('click', () => {
    ensureAudio();
    if (phase === 'lose') setPhase('select');
  });
  // I11: 全部おわりの「一覧へ」は面の一覧画面へ (前はタイトルへ)
  document.getElementById('btn-select').addEventListener('click', () => { ensureAudio(); setPhase('select'); });
  // I32: 全部おわりの「もう一度」 (1 面からやり直す)
  document.getElementById('btn-again').addEventListener('click', () => { ensureAudio(); playAgain(); });
  window.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('resize', () => {
    renderer.setSize(window.innerWidth, window.innerHeight);
    fitCamera();
    const dbs = renderer.getDrawingBufferSize(new THREE.Vector2());
    if (liquidRT) liquidRT.setSize(dbs.x, dbs.y);
    if (overlayMat) overlayMat.uniforms.uStep.value.set(1 / dbs.x, 1 / dbs.y);
  });
}

// ---------- window.__game ----------
function currentButtons() {
  const out = [];
  const add = (id, elId) => {
    const el = document.getElementById(elId);
    if (!el || el.offsetParent === null) return;
    const r = el.getBoundingClientRect();
    out.push({ id, sx: r.left + r.width / 2, sy: r.top + r.height / 2 });
  };
  if (phase === 'title') { add('start', 'btn-start'); add('select', 'btn-to-select-title'); }
  else if (phase === 'select') {
    for (let i = 1; i <= STAGE_COUNT; i++) add('stage-' + i, 'btn-stage-' + i);
    add('title', 'btn-select-back');
  }
  else if (phase === 'play') {
    add('retry', 'btn-retry-hud'); add('select', 'btn-to-select-hud');
    add('pause', 'btn-pause-hud'); add('sound', 'btn-sound-hud'); // I29
  }
  // I04 (2周目): win/lose にも「一覧へ」のボタン (select) を入れる
  else if (phase === 'win') { add('next', 'btn-next'); add('retry', 'btn-retry-win'); add('select', 'btn-to-select-win'); }
  else if (phase === 'lose') { add('retry', 'btn-retry-lose'); add('select', 'btn-to-select-lose'); }
  else if (phase === 'allClear') { add('retry', 'btn-again'); add('select', 'btn-select'); } // I32
  // I29: 一時停止中は HUD が隠れるので、一時停止画面のボタンを返す
  else if (phase === 'paused') {
    add('resume', 'btn-resume'); add('retry', 'btn-retry-paused'); add('select', 'btn-to-select-paused');
  }
  return out;
}

function installGameAPI() {
  window.__game = {
    renderer, scene, camera,
    getState() {
      return {
        phase,
        stage: currentStageId,
        settled: st ? st.settled : false,
        tick: st ? st.tick : 0,
        stars: stars.slice(),
        pins: (stageDef ? stageDef.pins : []).map((p, i) => ({
          id: p.id,
          pulled: st ? st.pins[i].pulled : false,
          sx: pinObjects[i] ? pinObjects[i].screen.x : 0,
          sy: pinObjects[i] ? pinObjects[i].screen.y : 0,
        })),
        buttons: currentButtons(),
        // last もコピーを返す (stars と同じ。外から書き換えても記録が壊れない)
        last: last ? { ...last } : null,
      };
    },
    stages() {
      return STAGES.map(s => ({
        id: s.id, place: s.place, name: s.name,
        pins: s.pins.map(p => p.id),
        solution: s.solution, fail: s.fail,
      }));
    },
    open(id) { openStage(id); },
    simulate(id, order, seed = 1) {
      const def = STAGES.find(s => s.id === id);
      if (!def) return { result: 'lose', reason: 'stuck', pulls: 0, ticks: 0, hash: '00000000', goldAtHero: 0 };
      return simSimulate(def, order, seed);
    },
    dump() {
      if (!st) return [];
      return dumpState(st);
    },
    debug: {
      bench(n) { startBench(n); },
    },
  };
}

// ---------- メインループ ----------
function frame() {
  const dt = Math.min(0.1, clock.getDelta());
  elapsed += dt;
  tickMusic(); // I27: 蔵ごとの静かな曲 (ctx が無ければ no-op)

  if (phase === 'title' || phase === 'select') {
    // 後ろで水と溶岩が流れるおまけの場面 (一覧の後ろでも動く)
    if (!demoSt) resetDemo();
    demoAccum += dt;
    let n = 0;
    while (demoAccum >= DT && n < 6) {
      stepTick(demoSt);
      demoAccum -= DT; n++;
      demoGoldArrive(demoSt);
      if (demoSt.result) { resetDemo(); break; }
    }
    // I18 2周目: 流れを切らさない (眠った池の粒と 届いた宝 を上に戻す)
    demoRecycleAcc += dt;
    if (demoRecycleAcc >= 0.3) { demoRecycleAcc = 0; demoRecycle(demoSt); }
    if (demoSt.settled) resetDemo(); // 落ち (recycle が粒を起こすので普通に起きない)
    demoGoldRespawn(demoSt);
    detectFreezes(demoSt);
    detectSplashes(demoSt); // I23
    renderParticles(demoSt);
    renderHero(demoSt);
    updatePinScreens();
    listenSimEvents(demoSt);
  } else {
    if (phase === 'play' && !paused) {
      if (benchMode) {
        // bench は流れを切らさない: 落ち着いても結果が出ても再び動かす
        if (st.result) { st.result = null; st.reason = null; }
        if (st.settled) { st.settled = false; st.stillTicks = 0; st.lastMotionTick = st.tick; }
        tickAccum += dt;
        let n = 0;
        while (tickAccum >= DT && n < 6) { stepTick(st); recycleBench(); tickAccum -= DT; n++; }
        if (tickAccum > DT * 4) tickAccum = DT * 4;
      } else {
        stepPlay(dt);
      }
    }
    detectFreezes(st);
    detectSplashes(st); // I23
    renderParticles(st);
    renderHero(st);
    animatePins(dt);
    updatePinScreens();
    listenSimEvents(st);
  }

  // I14: 固まる瞬間の演出と、溶岩の光のなめらかな消え方
  animateFreezeFx(dt);
  animateSplashFx(dt); // I23: 水しぶきのしずく
  // I21: 灯りのゆれと呼吸
  animatePlaceFx();
  // I17: 宝のきらめきと、届いた数のはね
  animateGoldFx(dt, phase === 'title' || phase === 'select' ? demoSt : st, phase === 'play');
  // I25: いたずら者の煙 (消えた刻みは renderParticles が検出している)
  animateEnemyFx(dt);
  // I31: ピンを抜いた穴からの光 (育ってしぼむ)
  animateHoleFx(dt);
  // I19: 成功の画面 (星が順にはねて出る + 宝の粒が舞う)
  if (phase === 'win') animateWinFx(dt);
  // I20: 失敗の場所を寄せて見せる (負けの刻みのあと 1.25 秒)
  animateLoseFocus(dt);
  // I24: 1 面の指さす手と 1〜3 面の危ない環
  updateHintHand();
  animateHint(dt);
  if (goldCountEl && goldCountPopT >= 0) {
    goldCountPopT += dt;
    const k = Math.min(1, goldCountPopT / 0.42);
    // I17 2周目: はね方が「1 → 1.45 → 0.96 → 1」+ 浮き + 小さな傾き + 短い明色
    let sc;
    if (k < 0.3) { const u = k / 0.3; sc = 1 + 0.45 * (1 - (1 - u) * (1 - u)); }
    else if (k < 0.65) { sc = 1.45 - 0.49 * ((k - 0.3) / 0.35); }
    else { sc = 0.96 + 0.04 * ((k - 0.65) / 0.35); }
    const ty = -6 * Math.sin(Math.PI * Math.min(1, k * 1.3));
    const rot = 2.5 * Math.sin(2.2 * Math.PI * k) * (1 - k);
    goldCountEl.style.transform =
      'translateY(' + ty.toFixed(1) + 'px) rotate(' + rot.toFixed(2) + 'deg) scale(' + sc.toFixed(3) + ')';
    goldCountEl.style.color = k < 0.45 ? '#fff0a0' : '';
    if (k >= 1) {
      goldCountPopT = -1;
      goldCountEl.style.transform = '';
      goldCountEl.style.color = '';
    }
  }
  if (lavaLight) {
    lavaLight.intensity += (lavaLightTarget - lavaLight.intensity) * Math.min(1, dt * 7);
  }
  // I26: にじみの光も同じなめらかさで (溶岩が無ければ 0 へ収束)
  // I05 2 周目: 主の光の比 0.5 → 0.6 (橙のにじみを一段広める)。収束は同じ。
  if (lavaSoftLight) {
    lavaSoftLight.intensity += (lavaLightTarget * 0.6 - lavaSoftLight.intensity) * Math.min(1, dt * 7);
  }

  // 描画: 1) 液体の場 (RT に加算) 2) 普通のシーン 3) 合成クワッド
  if (overlayMat) overlayMat.uniforms.uTime.value = elapsed;
  updateLiquidField(phase === 'title' || phase === 'select' ? demoSt : st);
  if (liquidRT && liquidScene) {
    renderer.setRenderTarget(liquidRT);
    renderer.render(liquidScene, camera);
  }
  renderer.setRenderTarget(null);
  renderer.render(scene, camera);
  if (overlayScene && overlayMat) {
    renderer.autoClear = false;
    renderer.render(overlayScene, overlayCam);
    renderer.autoClear = true;
  }
  // I24: 手前パス (持ち手・指さす手・危ない環を一番手へ)
  if (frontScene) {
    renderer.autoClear = false;
    renderer.render(frontScene, camera);
    renderer.autoClear = true;
  }
  requestAnimationFrame(frame);
}

// ---------- 始まる ----------
makeRenderer();
initFreezeFx();
initSplashFx(); // I23: 水しぶきのしずく
initGoldFx();
initGoldHaloFx(); // I17 2周目: 届いた時の暖かいハロー
initEnemyFx(); // I25: いたずら者の煙
initWinFx();
initLoseFx(); // I20: 失敗の場所の輪
initHintFx(); // I24: 指さす手と危ない環
initHoleFx(); // I31: ピンを抜いた穴からの光
loadProgress(); // I32: 前のセッションの記録を読む (読めなければメモリのまま)
bindUI();
setPhase('title');
// タイトルの後ろの場面を作る
demoSt = createState(DEMO_STAGE, 1);
buildScene(DEMO_STAGE);
// I18 2周目: 検査の口 (node の smoke だけ使う)。後ろの場面の流れの状態を見る。
export const __i18Test = {
  demoState: () => ({
    tick: demoSt ? demoSt.tick : -1,
    settled: demoSt ? demoSt.settled : null,
    result: demoSt ? demoSt.result : null,
    goldAtHero: demoSt ? demoSt.goldAtHero : -1,
    poolN: demoSt ? demoSt.particles.filter(p => p.active && p.type !== 'gold' && p.y < 2.0).length : -1,
    fallingN: demoSt ? demoSt.particles.filter(p => p.active && p.type !== 'gold' && p.y >= 2.0).length : -1,
    goldActive: demoSt ? demoSt.particles.filter(p => p.active && p.type === 'gold').length : -1,
    queue: demoGoldQueue.length,
  }),
};

// I22: 検査の口 (node の smoke だけ使う)。蔵5 の面 (17〜20) はまだ無いので、
// 置き物と壁の絵をその場で検査できる形にしておく。
export const __i22Test = {
  PLACE_THEMES,
  makeGearWallTexture,
  makeSandWallTexture,
  makeBasaltWallTexture,
  makeGearBlueprintTexture,
  makeHourglassPaintingTexture,
  makeVolcanoPaintingTexture,
  addPlaceDecor,
};
// I24: 検査の口 (node の smoke だけ使う)。手前パスとヒントのVisibilityを見る。
export const __i24Test = {
  hintState: () => {
    // I24 2周目: 手と持ち手の距離 (持ち手を隠さない) も見る。
    let handPos = null, handlePos = null;
    if (handSprite && handSprite.visible) handPos = { x: handSprite.position.x, y: handSprite.position.y };
    const po = pinObjects.find(q => q.def.id === 'p1');
    if (po && po.handle && po.group.visible) {
      po.handle.getWorldPosition(_v);
      handlePos = { x: _v.x, y: _v.y };
    }
    return {
      hand: handSprite ? handSprite.visible : false,
      handPos,
      handlePos,
      ripple: tapRipple ? tapRipple.visible : false,
      rippleOpacity: tapRipple ? tapRipple.material.opacity : 0,
      ring: dangerRing ? dangerRing.visible : false,
      ringOpacity: dangerRing ? dangerRing.material.opacity : 0,
      srcRing: dangerSrcRing ? dangerSrcRing.visible : false,
      srcRingOpacity: dangerSrcRing ? dangerSrcRing.material.opacity : 0,
      frontCount: frontScene ? frontScene.children.length : 0,
    };
  },
};
// I25: 検査の口 (node の smoke だけ使う)。いたずら者の見た目状態を見る。
export const __i25Test = {
  enemyFxState: () => ({
    smokeActive: smokePool.filter(p => p.active).length,
    smokeTotal: smokePool.length,
    faces: {
      calm: particleMeshes.faceCalm ? _counts.faceCalm : -1,
      surprised: particleMeshes.faceSurprised ? _counts.faceSurprised : -1,
      blink: particleMeshes.faceBlink ? _counts.faceBlink : -1, // I25 2周目
    },
    halo: particleMeshes.fluffHalo ? _counts.fluffHalo : -1, // I25 2周目
    exclActive: exclPool.filter(p => p.active).length, // I25 2周目
    exclOpacity: exclPool.reduce((m, p) => p.active ? Math.max(m, p.sprite.material.opacity) : m, 0),
    enemyMeshCount: particleMeshes.enemy ? particleMeshes.enemy.count : 0,
    hasFuzz: !!particleMeshes.enemy && !!particleMeshes.enemy.material.map,
  }),
};
// I26: 検査の口 (node の smoke だけ使う)。光と影の状態を見る。
export const __i26Test = {
  lightState: () => {
    const c = (o) => (o && o.color && typeof o.color === 'object' ? o.color.c : o && o.color);
    let soft = -1, softColor = -1, lamp = -1, lampDist = -1, lanternN = 0, lanternShadow = 0;
    if (scene) scene.traverse(o => {
      if (o.isLight) {
        if (c(o) === 0xff8a3a) { soft = o.intensity; softColor = c(o); }
        if (c(o) === 0xffc860 && o.distance === 4.4) { lamp = o.intensity; lampDist = o.distance; }
      }
      if (o.name === 'lantern') {
        lanternN++;
        if (o.children.some(ch => ch.isMesh && ch.castShadow)) lanternShadow++;
      }
    });
    return { soft, softColor, lamp, lampDist, lanternN, lanternShadow };
  },
};
// I29: 検査の口 (node の smoke だけ使う)。指での操作と画面の大きさを見る。
export const __i29Test = {
  handleState: () => {
    const po = pinObjects[0];
    const vFov = (camera.fov * Math.PI) / 180;
    const dist = Math.max(1, camera.position.z - 1.0);
    const pxPerUnit = (window.innerHeight / 2) / (Math.tan(vFov / 2) * dist);
    const s = po ? po.handle.scale.x : 1;
    return {
      scale: s,
      diameterPx: 1.2 * s * pxPerUnit,
      hitR: pinHitR,
      frontScale: po && po.front ? po.front.scale.x : -1,
      // 部屋の全体 (隅の角 x ±7.625) が入っているか
      visibleHalfWidth: Math.tan(vFov / 2) * camera.position.z * camera.aspect,
      camZ: camera.position.z,
    };
  },
};
// I30: 検査の口 (node の smoke だけ使う)。画面のキャッチアップの定数を見る。
// 刻みの進め方そのものは sim.js の advanceByTime (検査も同じ関数を通る)。
export const __i30Test = {
  PLAY_MAX_STEPS,
  PLAY_CATCHUP_TICKS,
};
// I32: 検査の口 (node の smoke だけ使う)。記録と全部おわりの画面。
export const __i32Test = {
  SAVE_KEY,
  saveProgress,
  loadProgress,
  playAgain,
  renderAllClear,
  setPhase,
  stars,
  attempts,
};
// I31: 検査の口 (node の smoke だけ使う)。ピンを抜く瞬間 (揺れ・穴の光・連続)。
export const __i31Test = {
  PULL_DUR,
  PULL_ANTICIP,
  PULL_DIST,
  pinFxState: () => ({
    combo: pinPullCombo,
    lastPullAt,
    holeActive: holeGlowPool.filter(p => p.active).length,
    holeTotal: holeGlowPool.length,
    pins: pinObjects.map(po => ({
      pulling: po.visual.pulling,
      t: po.visual.t,
      x: po.group.position.x,
      y: po.group.position.y,
      rot: po.group.rotation.z,
      opacity: po.handle.material.opacity,
      visible: po.group.visible,
    })),
  }),
};
installGameAPI();
requestAnimationFrame(frame);