// 風車谷ドリフト杯 — 第 1 回の土台
// 昼の谷・閉じたコース 1 本・8 台で 3 周・タイトル→カウント→レース→結果
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { buildTrack, SAMPLES, TRACK_WIDTH, CHECKPOINTS } from './track.js';
import { buildWorld } from './world.js';
import { makeKart, poseKart, poseReaction, KART_DEFS } from './kart.js';
import { ITEM_NAMES, pickItemName, createPods, createItemFx } from './items.js';
import { itemCollisions, canUseItem } from './itemcollide.js';
import { kartCollisions, fenceCollide, rockCollide } from './vehiclecollide.js';
import { createParticles } from './particles.js';
import { drawItemIcon, drawGauge, drawMinimap } from './hud.js';
import { COURSES, drawTitleLogo, drawCourseThumb } from './title.js';
import { createAudio } from './audio.js';
import { classifyPress, botLaunchOutcome } from './launch.js'; // 始まりの加速 (第 25 回)
import { moodForRank, resultMessage, buildResultRows } from './result.js'; // 結果の画面 (第 26 回)

// ---- 描画の支度 ----
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 3000);

// 環境光の映り込み (カートの金属・門の柱へ RoomEnvironment を映し込む)
// 第 24 回: カートの metalness/clearcoat を上げたので 0.35 → 0.40。
// 白い面の線形値は ~1.05 のまま (余裕 0.15 は保たれる見込み。点検で白飛びを確認)。
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.4;
  pmrem.dispose();
}

const rt = new THREE.WebGLRenderTarget(window.innerWidth, window.innerHeight, {
  samples: 4, type: THREE.HalfFloatType,
});
const composer = new EffectComposer(renderer, rt);
composer.addPass(new RenderPass(scene, camera));
// 閾値 1.2: 白い路面・縁石・ヘルメット (線形で ~1.0 まで) は光らせず、
// HDR の光の元 (火花 1.6〜3.0・加速の炎・種の鞘) だけを光らせる (第 12 回)。
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.32, 0.6, 1.2);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// 出力 (sRGB) のあとに FXAA: 輪じみだけならす (MSAA 4x のあとでも安価に効く)
const fxaa = new FXAAPass();
composer.addPass(fxaa);

// ---- 世界とコースとカート ----
const track = buildTrack(scene);
const world = buildWorld(scene, track);
const rocks = world.rocks; // 岩の当たり円 [{x, z, r}] (第 23 回)
const L = track.length;
// ---- 粒の特效 (第 14 回): すべて 1 つの Points にまとめる (js/particles.js) ----
// 第 15 回: 道具の見せ物 (つむじ風の土と葉・綿毛の種・輪の粒) もここから出すため、
// fx より先に作る。draw call は +1。三角形は増やさない。
const particles = createParticles(scene, 1400);
const fx = createItemFx(scene, particles);
const pods = createPods(scene, track);
// ---- 音 (第 19 回): WebAudio でその場で合成する (js/audio.js) ----
// AudioContext は最初のクリック/Enter (unlock) まで作らない。すべての呼び出しは
// audio.js の中で守られているので、音でゲームが止まることはない。
const audio = createAudio();

const racers = KART_DEFS.map((def, i) => {
  const kart = makeKart(def);
  kart.root.rotation.order = 'YXZ'; // 先に曲がり (Y)、そのあと道沿いの俯き (X)
  scene.add(kart.root);
  return {
    def, kart, isPlayer: i === 0,
    total: 0, prevT: 0, finished: false, finishTime: 0,
    // 区切りによる進捗 (第 13 回): cpn = 通過した区切りの純数、raceProgress = 周単位の進捗
    cpn: 0, raceProgress: 0,
    heading: 0, speed: 0, pitch: 0, moveHeading: 0, wheelAngle: 0,
    drifting: false, driftTime: 0, boostTimer: 0, boosts: 0,
    // 道具 (第 7 回)
    item: null, sailT: 0, slowT: 0, spinT: 0, shieldT: 0,
    pushLat: 0, pushVel: new THREE.Vector3(), sailMesh: null, shieldMesh: null,
    latX: 0, latZ: 0,
    pos: new THREE.Vector3(),
    // 上手さ (第 8 回): 0.2〜0.95。曲がりの減速・追い越し・道具のタイミング・ぶれ幅に影響
    skill: Math.max(0.2, Math.min(0.95, 0.3 + i * 0.085 + (Math.random() - 0.5) * 0.12)),
    base: 22.1 + i * 0.425 + Math.random() * 0.5, // 速さの基準 (上手さとほぼ連動)
    lat: 0, latPrev: 0, passLat: null, blockedT: 0, recoverT: 0,
    itemHoldT: 0, itemWaitT: 0,
    dustT: 0, collCd: 0, // 第 14 回: 土ぼこりの間隔・接触の粒の再発射防止
    fenceCd: 0, rockCd: 0, // 第 23 回: 柵・岩の粒と音の再発射防止
    spinOutT: 0, // 第 25 回: 始まりで早く押した時の空回り (残り秒)
    launchBoostT: 0, launchFxT: 0, // 第 25 回: ボットの出だし加速 (残り秒・粒の間隔)
    mood: null, moodT: 0, // 第 26 回: 順位に合わせた乗り手の動き ('win'/'happy'/'sad'・ゴール後の秒数)
    wobblePhase: Math.random() * 10,
  };
});

// ---- 補助 ----
const mod1 = (x) => ((x % 1) + 1) % 1;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));

function nearestSampleIndex(v) {
  let best = 0, bd = Infinity;
  for (let i = 0; i < SAMPLES; i++) {
    const dx = track.samples[i].x - v.x, dz = track.samples[i].z - v.z;
    const d = dx * dx + dz * dz;
    if (d < bd) { bd = d; best = i; }
  }
  return best;
}

function gridSlot(i) {
  const row = Math.floor(i / 2), side = i % 2;
  return { d: 5 + row * 5.5, lat: side === 0 ? -2.6 : 2.6 };
}

// ---- 区切りによる進捗 (第 13 回・RULES「順位はコースを進んだ量で毎コマ決める」) ----
// コースを CHECKPOINTS 個の区切りに分け、cart ごとに「通過した区切りの純数 cpn」を持つ。
// 進捗 (周単位) = (cpn - 1 + f) / CHECKPOINTS。f は「最後の区切りから次の区切りまでの
// 割合 (0〜1)」。つまり 周 + 区切りの番地 + 次の区切りまでの距離 で順位を出す。
// - 逆走: 区切りを 1 つ戻ると cpn が減り、進捗も下がる → 逆走は周に数えない。
// - 近道: 次の区切りを飛ばすと cpn が増えない (f は 1 で頭打ち) → 近道は周に数えない。
// 1 コマの移動が PROGRESS_MAX_STEP (周) を超えると「テレポート/近道」と見なし、通過とは数えない。
const PROGRESS_MAX_STEP = 0.02; // 1 コマに counted する移動の上限 (周)。正常移動は ~0.002 未満

function updateRaceProgress(r, t) {
  const N = CHECKPOINTS;
  const prevT = r.prevT;
  let fd = t - prevT;
  if (fd > 0.5) fd -= 1; else if (fd < -0.5) fd += 1; // 最短の符号付き移動 (周)
  if (fd > 0 && fd < PROGRESS_MAX_STEP) {
    // 順走: 次の区切り (k = cpn mod N) を越えたか。1 コマで高々 1 区切りだが保険でループ
    let guard = 0;
    while (guard++ < 4) {
      const k = ((r.cpn % N) + N) % N;
      let dCp = k / N - prevT;
      if (dCp > 0.5) dCp -= 1; else if (dCp < -0.5) dCp += 1;
      if (dCp >= 0 && dCp <= fd) r.cpn++;
      else break;
    }
  } else if (fd < 0 && -fd < PROGRESS_MAX_STEP) {
    // 逆走: 通過したばかりの区切り (k = (cpn-1) mod N) を戻ったか → cpn を減らす
    const k = (((r.cpn - 1) % N) + N) % N;
    let dCp = prevT - k / N;
    if (dCp > 0.5) dCp -= 1; else if (dCp < -0.5) dCp += 1;
    if (dCp >= 0 && dCp <= -fd) r.cpn--;
  }
  // f: 最後の区切りから今の位置までの割合 (0〜1 ではさむ。近道で飛び超えても 1 まで)
  const lp = (((r.cpn - 1) % N) + N) % N;
  let wd = t - lp / N;
  if (wd < 0) wd += 1;
  const f = Math.max(0, Math.min(1, wd * N));
  r.raceProgress = (r.cpn - 1 + f) / N;
  r.prevT = t;
}

function resetRace() {
  racers.forEach((r, i) => {
    const { d, lat } = gridSlot(i);
    r.total = -d / L;
    r.cpn = 0;
    r.raceProgress = r.total; // スタートはグリッド位置 (門の手前 d メートル)
    r.finished = false;
    r.finishTime = 0;
    r.speed = 0;
    r.pitch = 0;
    const t = mod1(r.total);
    const p = track.curve.getPointAt(t);
    const tan = track.curve.getTangentAt(t); tan.y = 0; tan.normalize();
    const nx = tan.z, nz = -tan.x;
    r.pos.set(p.x + nx * lat, track.heightAt(t), p.z + nz * lat);
    r.heading = Math.atan2(tan.x, tan.z);
    r.moveHeading = r.heading;
    r.drifting = false; r.driftTime = 0; r.boostTimer = 0; r.boosts = 0;
    r.wheelAngle = 0;
    r.prevT = t;
    // 走りの状態を戻す (第 8 回)
    r.lat = lat; r.latPrev = lat; r.passLat = null; r.blockedT = 0; r.recoverT = 0;
    r.itemHoldT = 0; r.itemWaitT = 0;
    r.dustT = 0; r.collCd = 0; // 第 14 回
    r.fenceCd = 0; r.rockCd = 0; // 第 23 回
    r.spinOutT = 0; // 第 25 回
    r.launchBoostT = 0; r.launchFxT = 0;
    r.mood = null; r.moodT = 0; // 第 26 回: 前のレースの乗り手の反応を残さない
    // 道具の状態を戻す (見せ物も外して消す)
    r.item = null; r.sailT = 0; r.slowT = 0; r.spinT = 0; r.shieldT = 0;
    r.pushLat = 0; r.pushVel.set(0, 0, 0);
    if (r.sailMesh) { r.kart.root.remove(r.sailMesh); r.sailMesh = null; }
    if (r.shieldMesh) { r.kart.root.remove(r.shieldMesh); r.shieldMesh = null; }
  });
  fx.clearAll();
  particles.clear(); // 第 14 回: 前のレースの粒 (火花・紙吹雪など) を消す
  // 始まりの加速 (第 25 回): 押した瞬間の記録と知らせを戻す
  launchPressT = null;
  clearTimeout(launchMsgTimer);
  elLaunchMsg.classList.add('hidden');
  rouletteT = 0;
  itemsUsed = 0;
  resultTimer = 0;
  // カメラの状態も戻す (第 21 回): 前のレースの揺れ・引き・ゴール回り込みを残さない
  camShake = 0; camPull = 0; goalSwing = 0; goalDir = 1; goalSpin = 0;
}

function computeOrder() {
  return [...racers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.raceProgress - a.raceProgress; // 区切りによる進捗 (周+区切り+次の区切りまで)
  });
}

// ---- 画面の要素 ----
const elTitle = document.getElementById('title');
const elCount = document.getElementById('count');
const elResult = document.getElementById('result');
const elResultBody = document.getElementById('resultBody');
const elResultMsg = document.getElementById('resultMsg'); // 第 26 回: 自分の順位とひとこと
const elHud = document.getElementById('hud');
const elHint = document.getElementById('hint');
const elLap = document.getElementById('hLap');
const elPos = document.getElementById('hPos');
const elTime = document.getElementById('hTime');
const elItemFrame = document.getElementById('hItemFrame');
const itemCtx = document.getElementById('hItemCv').getContext('2d');
const gaugeCtx = document.getElementById('hGaugeCv').getContext('2d');
const elFinalLap = document.getElementById('finalLap');
const elLaunchMsg = document.getElementById('launchMsg'); // 第 25 回: 始まりの知らせ
const elSpeed = document.getElementById('hSpeed');
const elDrift = document.getElementById('hDrift');

// ---- 状態 ----
let phase = 'title'; // 'title' | 'countdown' | 'race' | 'result'
let countdownT = 0;
let raceStart = 0;
let resultTimer = 0;
let titleT = 0;          // タイトルカメラ: コースの上を飛ぶ位置 (0〜1 の周)
let selectedCourse = 0;  // タイトルで選ばれているコース (今は 1 本目だけ playable)
let lastCountShown = -1;
let goHideTimer = 0;
let rouletteT = 0;   // 道具が HUD の枠で回っている間 (秒)
let itemsUsed = 0;   // プレイヤーが使った道具の数 (getState)
let itemTime = 0;    // 風見の盾の周回などに使う通し時間
let finalLapShown = false; // 最後の周の知らせを既に出したか
let finalLapTimer = 0;     // 知らせを隠す予約 (再戦時に消す)
let launchPressT = null;   // 第 25 回: カウント中にアクセルを最初に押した瞬間の countdownT
let launchMsgTimer = 0;    // 第 25 回: 始まりの知らせを隠す予約 (再戦時に消す)
let hudBroken = false;     // HUD 更新が例外を続けたら true (描画ループは止めない)

// ---- タイトル/結果画面の配線 (第 16 回・第 26 回): 題字・コースの選び方・始め方 ----
// 題字とカードの小さな形は js/title.js (純 canvas 2D) が描く。
// 第 26 回: コースの選び方をタイトルと結果画面の両方に置いた (同じ選び方を 2 行で更新)。
drawTitleLogo(document.getElementById('titleLogo'));
function buildCourseRow(prefix) {
  const cards = [0, 1, 2].map((i) => document.getElementById(prefix + i));
  return { cards, states: cards.map((c) => c.querySelector('.cstate')) };
}
const courseRows = [buildCourseRow('courseCard'), buildCourseRow('courseCardR')];
function refreshCourseCards() {
  for (const row of courseRows) {
    row.cards.forEach((card, i) => {
      drawCourseThumb(card.querySelector('canvas'), i, i === 0 ? track.samples : null);
      card.classList.toggle('selected', i === selectedCourse);
      card.classList.toggle('locked', !COURSES[i].playable);
      row.states[i].textContent = COURSES[i].playable
        ? (i === selectedCourse ? 'えらばれています' : 'えらべる')
        : 'じゅんびちゅう';
    });
  }
}
refreshCourseCards();
for (const row of courseRows) {
  row.cards.forEach((card, i) => {
    card.addEventListener('pointerdown', (e) => {
      e.stopPropagation(); // カードのクリックは開始操作 (advance) を発動させない
      if (phase !== 'title' && phase !== 'result') return;
      if (!COURSES[i].playable) {
        // 作っている途中のコース: 震わせて「じゅんびちゅう」だと伝える
        card.classList.remove('shake');
        void card.offsetWidth; // アニメーションをやり直す
        card.classList.add('shake');
        return;
      }
      selectedCourse = i;
      refreshCourseCards();
    });
  });
}
// ← → (または A D) で選べるコースを 循環 する。選べるのが 1 本の間は何も起これない。
function selectCourseByKeys(dir) {
  const playable = COURSES.map((c, i) => (c.playable ? i : -1)).filter((i) => i >= 0);
  if (playable.length < 2) return;
  const at = playable.indexOf(selectedCourse);
  selectedCourse = playable[(at + dir + playable.length) % playable.length];
  refreshCourseCards();
}


function timeMs() {
  const p = racers[0];
  if (p.finished) return p.finishTime;
  if (phase === 'race' || phase === 'result') return performance.now() - raceStart;
  return 0;
}

function fmtTime(ms) {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

function startRace() {
  clearTimeout(goHideTimer); // 前のレースの GO! を隠す予約が、今回のカウントを隠さないように
  clearTimeout(finalLapTimer); // 前のレースの「最後の周」の予約も同様に消す
  elFinalLap.classList.add('hidden');
  finalLapShown = false;
  launchPressT = null; // 第 25 回: 前のレースのアクセルの記録を残さない
  resetRace();
  phase = 'countdown';
  countdownT = 3.0;
  lastCountShown = -1;
  elTitle.classList.add('hidden');
  elResult.classList.add('hidden');
  elCount.classList.remove('hidden');
  elHud.classList.remove('hidden');
  elHint.classList.remove('hidden');
}

// 結果の画面 (第 26 回 / I24): 8 台の順位・名前・記録。自分の行は陽向の地で
// 目立たせ、順位に合わせたひとことを上に出す。行の組み立ては js/result.js (純粋)。
function showResult() {
  phase = 'result';
  const order = computeOrder();
  const now = timeMs();
  const rows = buildResultRows(order, now, L, fmtTime);
  const mine = rows.find((row) => row.isPlayer);
  const myRank = mine ? mine.rank : 1;
  elResultMsg.textContent = `あなた ${myRank} 位 ・ ${resultMessage(myRank)}`;
  elResultBody.innerHTML = '';
  rows.forEach((row) => {
    const tr = document.createElement('tr');
    if (row.isPlayer) tr.className = 'me'; // 自分の行を目立たせる (CSS の tr.me)
    const rkCls = row.rank === 1 ? 'p1' : (row.rank <= 3 ? 'p3' : '');
    tr.innerHTML =
      `<td class="rk ${rkCls}">${row.rank}</td>` +
      `<td><span class="chip" style="background:${row.color}"></span>${row.name}` +
      (row.isPlayer ? '<span class="youBadge">あなた</span>' : '') + `</td>` +
      `<td>${row.timeStr}${row.est ? ' (予想)' : ''}</td>`;
    elResultBody.appendChild(tr);
  });
  elResult.classList.remove('hidden');
}

// ---- 入力 ----
const keys = {};
function advance() {
  audio.unlock(); // 最初のクリック/Enter で音を始める (ART「音」)
  if (phase === 'title' || phase === 'result') startRace();
}
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys[e.code] = true;
  audio.unlock(); // キーでも音を開始できる (クリックと同じ扱い)
  // 始まりの加速 (第 25 回): カウント中にアクセルを最初に押した瞬間を記録する
  // (「1」の間 → 出だし加速・それ以前 → 少し空回り。判定は js/launch.js)
  if (phase === 'countdown' && (e.code === 'KeyW' || e.code === 'ArrowUp') && launchPressT === null) {
    launchPressT = countdownT;
  }
  if (e.code === 'Enter' || e.code === 'Space') advance();
  // コースの選び方 (第 26 回): タイトルと結果画面の両方で ← → で選べる
  if (phase === 'title' || phase === 'result') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') selectCourseByKeys(-1);
    if (e.code === 'ArrowRight' || e.code === 'KeyD') selectCourseByKeys(1);
  }
  if (e.code === 'KeyE' && phase === 'race') usePlayerItem();
  if (e.code === 'KeyR' && phase === 'race') {
    const p = racers[0];
    const idx = nearestSampleIndex(p.pos);
    p.pos.set(track.samples[idx].x, track.samples[idx].y, track.samples[idx].z);
    p.heading = Math.atan2(track.tangents[idx].x, track.tangents[idx].z);
    p.moveHeading = p.heading;
    p.speed = 0;
    p.pitch = 0;
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });
window.addEventListener('pointerdown', () => advance());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---- カートとボットの更新 ----
// 走りの手応え (第 4 回): 加速は立ち上がりが強く、速さ越来越高が緩む。
// 草の上は最高速が下がり引かれる。坂は登りで減速・下りで加速。曲がりは速いほど緩く。
const VMAX = 27;        // 道の最高速 (m/s) → HUD で 97 km/h
const VMAX_GRASS = 14;  // 草の上の最高速
const OFFROAD_LAT = TRACK_WIDTH / 2 + 1.0; // 縁石の外側は草
const SLOPE_GAIN = 42;  // 坂の勾配 1 に対して効く加速度 (m/s²)

// ---- ドリフト (第 5 回): Shift を押したまま曲げると滑る ----
const DRIFT_MIN_SPEED = 5;    // この速さ未満では滑り始めない
const DRIFT_TURN_MUL = 1.75;  // ドリフト中の転向率の倍率
const BOOST_TIME = [0.45, 0.9, 1.5]; // 段に合わせた加速の長さ (秒)
const BOOST_MIN_SLIDE = 0.3;  // これより短い滑りは加速にならない
// 滑った時間で火花が 3 段に変わる (秒の境目)
function driftStage(t) { return t < 0.9 ? 0 : t < 1.8 ? 1 : 2; }

// 粒の特效は上の particles (第 14 回)。第 15 回で道具の見せ物より前へ移した。

// 色は線形値で持つ (THREE.Color はカラーマネジメント済みで変換してくれる)
const linC = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const DUST_C = linC(0xd8b45a);    // 砂陽の土ぼこり (道上)
const DUST_DARK = linC(0x8a744a); // 暗い土 (草の上は濃く)
const HIT_C = linC(0xf4efe4);     // 紙色 (道具に当たった時)
const SHIO_C = linC(0x2d7de8);    // 汐 (つむじ風・風の輪)
const CONFETTI = [linC(0xf2c230), linC(0xe8622d), linC(0xf4efe4), linC(0x2d7de8)];

// 3 段の色 (HDR: 輝度 1.6〜3.0 で bloom の閾値 1.2 を越えて光らせる。
// 第 12 回: 閾値 0.95 の時は白い路面も光って白飛びしたため、光の元を持ち上げた)
const SPARK_COLORS = [
  [3.8, 3.0, 0.8],   // Lv1 陽向の黄 (輝度 3.0)
  [4.2, 1.7, 0.45],  // Lv2 橘の橙 (輝度 2.1)
  [4.8, 0.8, 0.35],  // Lv3 深い赤 (輝度 1.6)
];
// 加速の風の筋 (HDR: 輝度 ~2.5 で閾値 1.2 を超えて光る。白っぽい陽向)
const STREAK_C = [3.0, 2.6, 1.4];

function emitDriftFx() {
  const p = racers[0];
  const fx = Math.sin(p.moveHeading), fz = Math.cos(p.moveHeading);
  if (p.drifting) {
    const stage = driftStage(p.driftTime);
    const c = SPARK_COLORS[stage];
    const n = 2 + stage; // 高い段ほど多くの火花
    for (let k = 0; k < n; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      particles.spawn({
        x: p.pos.x - fx * 0.9 + fz * 0.8 * side,
        y: p.pos.y + 0.18,
        z: p.pos.z - fz * 0.9 - fx * 0.8 * side,
        vx: -fx * 2 + (Math.random() - 0.5) * 2.5,
        vy: 1.5 + Math.random() * 2,
        vz: -fz * 2 + (Math.random() - 0.5) * 2.5,
        r: c[0], g: c[1], b: c[2],
        size: 0.17, life: 0.35 + Math.random() * 0.3,
        grav: 6.5, fade: 'linear',
      });
    }
  }
  if (p.spinOutT > 0) {
    // 空回りの土煙 (第 25 回): 後輪の両脇から暗い土と煙
    for (let k = 0; k < 2; k++) {
      const side = k % 2 === 0 ? 1 : -1;
      particles.spawn({
        x: p.pos.x - fx * 0.95 + fz * 0.72 * side,
        y: p.pos.y + 0.15,
        z: p.pos.z - fz * 0.95 - fx * 0.72 * side,
        vx: (Math.random() - 0.5) * 1.2,
        vy: 0.8 + Math.random() * 0.8,
        vz: (Math.random() - 0.5) * 1.2,
        r: DUST_DARK[0], g: DUST_DARK[1], b: DUST_DARK[2],
        size: 0.22 + Math.random() * 0.12, grow: 0.5,
        life: 0.5 + Math.random() * 0.3,
        alpha: 0.5, grav: -0.3, drag: 1.6, fade: 'hold',
      });
    }
  }
  if (p.boostTimer > 0) {
    // 加速の炎: 車体の後ろから黄と橙の粒 (従来どおり。始まりの加速でも同じ炎が出る)
    const fc = Math.random() < 0.5 ? SPARK_COLORS[0] : SPARK_COLORS[1];
    particles.spawn({
      x: p.pos.x - fx * 1.3, y: p.pos.y + 0.45, z: p.pos.z - fz * 1.3,
      vx: -fx * 4 + (Math.random() - 0.5), vy: 0.5 + Math.random(), vz: -fz * 4 + (Math.random() - 0.5),
      r: fc[0], g: fc[1], b: fc[2],
      size: 0.16, life: 0.25 + Math.random() * 0.2,
      grav: 2, fade: 'linear',
    });
    // 加速の風の筋 (第 14 回): 車体の両脇から後ろへ流れる細い光の筋
    for (let k = 0; k < 2; k++) {
      const side = k === 0 ? 1 : -1;
      particles.spawn({
        x: p.pos.x - fx * 1.1 + fz * 0.7 * side,
        y: p.pos.y + 0.3 + Math.random() * 0.35,
        z: p.pos.z - fz * 1.1 - fx * 0.7 * side,
        vx: -fx * 7 + (Math.random() - 0.5),
        vy: 0.2,
        vz: -fz * 7 + (Math.random() - 0.5),
        r: STREAK_C[0], g: STREAK_C[1], b: STREAK_C[2],
        size: 0.1, life: 0.22 + Math.random() * 0.1,
        drag: 1.5, alpha: 0.9, fade: 'linear',
      });
    }
  } else if (p.sailT > 0 && Math.random() < 0.5) {
    // 追い風の帆中也は弱い風の筋 (帆で速い時は後ろから風が抜ける)
    particles.spawn({
      x: p.pos.x - fx * 1.2 + (Math.random() - 0.5),
      y: p.pos.y + 0.4 + Math.random() * 0.3,
      z: p.pos.z - fz * 1.2 + (Math.random() - 0.5),
      vx: -fx * 5, vy: 0.2, vz: -fz * 5,
      r: STREAK_C[0], g: STREAK_C[1], b: STREAK_C[2],
      size: 0.08, life: 0.2,
      drag: 1.5, alpha: 0.55, fade: 'linear',
    });
  }
}

// 車輪の土ぼこり (第 14 回): 速く走る.cart の後ろ車輪から。草の上は多く暗い土。
function emitWheelDust(dt) {
  for (const r of racers) {
    const sp = Math.abs(r.speed);
    if (sp < 6) continue;
    r.dustT -= dt;
    if (r.dustT > 0) continue;
    const off = r.isPlayer && Math.abs(r.lat) > OFFROAD_LAT;
    r.dustT = off ? 0.03 : 0.06 + Math.random() * 0.05;
    const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
    const n = off ? 2 : 1;
    const c = off ? DUST_DARK : DUST_C;
    for (let k = 0; k < n; k++) {
      const side = Math.random() < 0.5 ? 1 : -1;
      particles.spawn({
        x: r.pos.x - fx * 0.95 + fz * 0.72 * side + (Math.random() - 0.5) * 0.2,
        y: r.pos.y + 0.12,
        z: r.pos.z - fz * 0.95 - fx * 0.72 * side + (Math.random() - 0.5) * 0.2,
        vx: (Math.random() - 0.5) * 0.8 - fx * sp * 0.08,
        vy: 0.7 + Math.random() * 0.6,
        vz: (Math.random() - 0.5) * 0.8 - fz * sp * 0.08,
        r: c[0], g: c[1], b: c[2],
        size: 0.2 + Math.random() * 0.12, grow: 0.45,
        life: 0.55 + Math.random() * 0.3,
        alpha: off ? 0.5 : 0.34,
        grav: -0.4, drag: 1.6, fade: 'hold',
      });
    }
  }
}

// ぶつかった時の粒 (第 14 回): 接触点から短く散る粒。collCd で連射を防ぐ。
function spawnHitFx(x, y, z, c, n) {
  for (let k = 0; k < n; k++) {
    particles.spawn({
      x: x + (Math.random() - 0.5) * 0.6,
      y: y + 0.3 + Math.random() * 0.5,
      z: z + (Math.random() - 0.5) * 0.6,
      vx: (Math.random() - 0.5) * 5,
      vy: 1.5 + Math.random() * 2.5,
      vz: (Math.random() - 0.5) * 5,
      r: c[0], g: c[1], b: c[2],
      size: 0.12 + Math.random() * 0.08,
      life: 0.3 + Math.random() * 0.25,
      grav: 7, fade: 'linear',
    });
  }
}

// ゴールの紙吹雪 (第 14 回): 門の上から舞い降りる四角い紙片。
function spawnConfetti(n) {
  const g = track.samples[0];
  for (let k = 0; k < n; k++) {
    const c = CONFETTI[k % CONFETTI.length];
    particles.spawn({
      x: g.x + (Math.random() - 0.5) * 10,
      y: g.y + 6 + Math.random() * 2.5,
      z: g.z + (Math.random() - 0.5) * 10,
      vx: (Math.random() - 0.5) * 3,
      vy: 1 + Math.random() * 2.5,
      vz: (Math.random() - 0.5) * 3,
      r: c[0], g: c[1], b: c[2],
      size: 0.16 + Math.random() * 0.1,
      life: 3 + Math.random() * 2,
      grav: 2.2, drag: 1.1,
      vr: (Math.random() - 0.5) * 10,
      sway: 1.2, swayF: 5 + Math.random() * 4,
      shape: 1, fade: 'hold',
    });
  }
}

function updatePlayer(dt) {
  const p = racers[0];
  // 接触・柵・岩の粒と音の間隔を進める (第 14・23 回)
  if (p.collCd > 0) p.collCd -= dt;
  if (p.fenceCd > 0) p.fenceCd -= dt;
  if (p.rockCd > 0) p.rockCd -= dt;
  const accel = keys['KeyW'] || keys['ArrowUp'];
  const brake = keys['KeyS'] || keys['ArrowDown'];
  const left = keys['KeyA'] || keys['ArrowLeft'];
  const right = keys['KeyD'] || keys['ArrowRight'];
  const driftKey = !!(keys['ShiftLeft'] || keys['ShiftRight']);
  const steer = (left ? 1 : 0) - (right ? 1 : 0);

  if (!p.finished) {
    // 路面の情報: 一番近い標本から 高さ・横ズレ (草か)・坂の勾配 を得る
    const idx = nearestSampleIndex(p.pos);
    const sp = track.samples[idx], tn = track.tangents[idx], nm = track.normals[idx];
    const lat = (p.pos.x - sp.x) * nm.x + (p.pos.z - sp.z) * nm.z;
    p.lat = lat; // ボットの追い越し判定が使う (第 8 回)
    const offroad = Math.abs(lat) > OFFROAD_LAT;
    const segLen = track.length / SAMPLES;
    const slopeTrack = (track.samples[(idx + 2) % SAMPLES].y - track.samples[(idx - 2 + SAMPLES) % SAMPLES].y) / (4 * segLen);
    const slopeAlong = slopeTrack * (Math.sin(p.heading) * tn.x + Math.cos(p.heading) * tn.z);

    // 空回り (第 25 回): 始まりで早く押しすぎた時、少しの間だけ加速がほぼ効かない
    if (p.spinOutT > 0) p.spinOutT -= dt;
    const vmax = (offroad ? VMAX_GRASS : VMAX) * (p.slowT > 0 ? 0.7 : 1); // 綿毛あたりは最高速が落ちる
    const v = p.speed;
    if (accel) {
      // 立ち上がりは強く (21 m/s²)、速さ越来越高は二次で絞られる
      const spinMul = p.spinOutT > 0 ? 0.15 : 1; // 空回り中はほぼ回らない
      p.speed += 21 * (1 - (v / vmax) * (v / vmax)) * (offroad ? 0.55 : 1) * spinMul * dt;
    } else if (brake) {
      // ブレーキは速いほど強く (ただし後退には転びない)
      p.speed -= (24 + Math.abs(v) * 0.35) * dt;
    } else {
      p.speed -= Math.sign(v) * (2.5 + Math.abs(v) * 0.12) * dt;
    }
    // 坂: 登れば減えて、下れば増える (最高速の少し超まで)
    p.speed -= slopeAlong * SLOPE_GAIN * dt;
    // 草の上: 最高速を超えた分を引かれてゆっくりになる
    if (offroad && Math.abs(p.speed) > VMAX_GRASS) {
      p.speed -= Math.sign(p.speed) * (Math.abs(p.speed) - VMAX_GRASS) * 2.2 * dt;
    }
    if (!accel && !brake && Math.abs(p.speed) < 0.3) p.speed = 0;

    // ドリフト: Shift を押したまま曲がっていてある速さ以上 → 滑り始める。
    // 離した (または曲がりが止まった) とき、滑った段に合わせた加速をもらう。
    if (driftKey && steer !== 0 && Math.abs(p.speed) > DRIFT_MIN_SPEED) {
      if (!p.drifting) { p.drifting = true; p.driftTime = 0; }
      p.driftTime += dt;
      p.speed -= p.speed * 0.12 * dt; // 滑っている間は少し減速
    } else if (p.drifting) {
      p.drifting = false;
      if (p.driftTime >= BOOST_MIN_SLIDE) {
        p.boosts++;
        p.boostTimer = BOOST_TIME[driftStage(p.driftTime)];
        audio.boost(); // ドリフトを離した加速の音 (第 19 回)
      }
      p.driftTime = 0;
    }
    // 加速: ドリフトを離した後の短い追い風
    if (p.boostTimer > 0) {
      p.boostTimer -= dt;
      if (p.speed > 0) p.speed += 12 * dt; // 追い風は最高速をやや超えるまで
    }
    // 道具: 追い風の帆 (3 秒間速くなる)
    if (p.sailT > 0) {
      p.sailT -= dt;
      if (p.speed > 0) p.speed += 10 * dt;
    }
    if (p.slowT > 0) p.slowT -= dt;
    if (p.shieldT > 0) p.shieldT -= dt;
    p.speed = clamp(p.speed, -7, vmax * (p.sailT > 0 ? 1.34 : 1.28));

    // つむじ風で回された: 1 回転して遅くなる (入力を奪われるがコースへは戻れる)
    if (p.spinT > 0) {
      p.spinT -= dt;
      p.heading += (Math.PI * 2 / 0.9) * dt;
      p.speed = Math.max(p.speed * (1 - 1.6 * dt), 4);
    }

    // 曲がり: 遅いほどきつく、速いほど緩く (速さの 1.6 乗で絞る)
    // ドリフト中は転向率が上がる (鼻先が先に向いて、横に流れる)
    const av = Math.abs(p.speed);
    const sf = Math.min(1, av / 5) / (1 + Math.pow(av / VMAX, 1.6) * 1.35);
    const turn = 2.3 * dt * sf * (p.speed < 0 ? -1 : 1) * (p.drifting ? DRIFT_TURN_MUL : 1);
    if (left) p.heading += turn;
    if (right) p.heading -= turn;

    // 進行方向は向きの後ろをゆっくり追う。ドリフト中は追いが緩く → 横滑り。
    let dh = p.heading - p.moveHeading;
    while (dh > Math.PI) dh -= Math.PI * 2;
    while (dh < -Math.PI) dh += Math.PI * 2;
    p.moveHeading += dh * Math.min(1, dt * (p.drifting ? 3.2 : 14));

    p.pos.x += Math.sin(p.moveHeading) * p.speed * dt;
    p.pos.z += Math.cos(p.moveHeading) * p.speed * dt;
    // 突風の輪で横に押された余韻 (ゆっくり止まる)
    if (p.pushVel.lengthSq() > 0.0004) {
      p.pos.x += p.pushVel.x * dt;
      p.pos.z += p.pushVel.z * dt;
      p.pushVel.multiplyScalar(Math.max(0, 1 - 3 * dt));
    }
    // 道の起伏に沿って高さと俯きを追う (傾きはなめらかに)
    p.pos.y += (sp.y - p.pos.y) * Math.min(1, dt * 12);
    p.pitch += (Math.atan(slopeAlong) - p.pitch) * Math.min(1, dt * 8);

    // 進んだ量を区切りで数える (第 13 回): 逆走・近道を周に数えない
    const t = idx / SAMPLES;
    updateRaceProgress(p, t);
    p.total = p.raceProgress; // total を進捗に同期 (ボットの追尾・追い越しが o.total を読む)

    if (p.raceProgress >= 3 && !p.finished) {
      p.finished = true;
      p.finishTime = performance.now() - raceStart;
      resultTimer = 1.4;
      spawnConfetti(150); // ゴールの紙吹雪 (第 14 回): 門の上から大きく舞う
      audio.finish(); // ゴールの音 (第 19 回)
      // 第 26 回: 順位に合わせた乗り手の動き (ゴールした瞬間の順位がそのまま最終順位)
      p.mood = moodForRank(computeOrder().indexOf(p) + 1);
      p.moodT = 0;
    }
  }
}

// 道具の場面 (第 8 回): 後ろに置く物は追われている時・前へ投げる物は前にカートがいる時
function botItemWanted(r) {
  let behind = false, ahead = false;
  for (const o of racers) {
    if (o === r || o.finished) continue;
    const d = o.total - r.total;
    if (d < 0 && d > -0.014) behind = true; // 後ろ 約 14 m 以内にカート
    if (d > 0 && d < 0.028) ahead = true;   // 前 約 28 m 以内にカート
  }
  switch (r.item) {
    case '追い風の帆': return true; // 自分速く: 持ったら使う
    case 'つむじ風の種':
    case '干し草の壁': return behind; // 後ろに置く物: 追われている時
    case '綿毛の群れ': return ahead; // 前へ投げる物: 前にカートがいる時
    case '突風の輪': return behind || ahead; // 近くにいるなら
    case '風見の盾': return behind || r.slowT > 0; // 守り: 抜かれそう・遅くなった後
  }
  return true;
}

// 追い越し (第 8 回): 他のカートが前と同じ線にいると、空き側の横へ寄って抜ける。
// 上手いほど積極的 (下手なボットは時々諦めて後ろにつく)。真後ろなら少し減速する。
function botOvertake(r) {
  r.passLat = null;
  if (r.spinT > 0 || r.finished) return;
  let best = null, bestD = 1e9;
  for (const o of racers) {
    if (o === r || o.finished) continue;
    const d = o.total - r.total;
    if (d <= 0.0004 || d > 0.024) continue; // 前 約 25 m 以内
    if (Math.abs(o.lat - r.lat) > 2.8) continue; // 進路を塞いでいない
    if (d < bestD) { bestD = d; best = o; }
  }
  if (!best) return;
  // 下手なボットは時々追い越しを諦める (ぶれ目で決める)
  if (r.skill < 0.45 && Math.sin(r.total * 91 + r.wobblePhase) < 0.2) return;
  const side = r.lat >= best.lat ? 1 : -1;
  let pass = best.lat + side * 3.0;
  if (Math.abs(pass) > 4.7) pass = best.lat - side * 3.0; // その側が端なら反対側へ
  r.passLat = Math.max(-4.7, Math.min(4.7, pass));
  if (bestD < 0.006 && Math.abs(best.lat - r.lat) < 1.5) r.blockedT = 0.35; // 真後ろ: 少し待つ
}

function updateBot(r, dt) {
  // 道具の状態を進める (帆=速く・綿毛/つむじ=遅く・回転は見た目だけ)
  if (r.collCd > 0) r.collCd -= dt;
  if (r.sailT > 0) r.sailT -= dt;
  if (r.slowT > 0) r.slowT -= dt;
  if (r.spinT > 0) r.spinT -= dt;
  if (r.shieldT > 0) r.shieldT -= dt;
  if (r.recoverT > 0) r.recoverT -= dt;
  r.pushLat *= Math.max(0, 1 - 1.2 * dt);
  if (r.item && !r.finished) {
    // 反応時間 (上手いほど速い) が過ぎてから、場面のどおりなら使う (第 8 回)
    if (r.itemHoldT > 0) r.itemHoldT -= dt;
    else if (botItemWanted(r)) useItem(r);
    else {
      r.itemWaitT += dt;
      if (r.itemWaitT > 9) useItem(r); // 長持ちしたら結局使う
    }
  }
  const t = mod1(r.total);
  const idx = Math.floor(t * SAMPLES) % SAMPLES;
  if (!r.finished) {
    // 目の前の曲がりで減速 (上手いほど少なくて済む)
    let curvAhead = 0;
    for (let k = 4; k < 44; k += 5) {
      const c = Math.abs(track.curv[(idx + k) % SAMPLES]);
      if (c > curvAhead) curvAhead = c;
    }
    const cornerPen = Math.min(0.38, curvAhead * 16) * (1.15 - 0.55 * r.skill);
    let target = r.base * (1 + 0.05 * Math.sin(r.total * 37 + r.wobblePhase)) * (1 - cornerPen);
    // 始まりの加速 (第 25 回): 成功したボットは短い間、目標速さが上がる
    if (r.launchBoostT > 0) { r.launchBoostT -= dt; target *= 1.24; }
    if (r.sailT > 0) target *= 1.3;
    if (r.slowT > 0) target *= 0.55;
    if (r.spinT > 0 || r.recoverT > 0) target *= 0.72; // ぶかったら立て直すまで遅い
    botOvertake(r);
    if (r.blockedT > 0) { r.blockedT -= dt; target *= 0.88; } // 前のカートの真後ろ
    r.speed += (target - r.speed) * Math.min(1, dt * (1.2 + r.skill * 1.2));
    r.total += (r.speed * dt) / L;
    if (r.total >= 3) {
      r.finished = true;
      r.finishTime = performance.now() - raceStart;
      spawnConfetti(40); // ゴールの紙吹雪 (第 14 回): ボットも門の上から舞う
      // 第 26 回: 順位に合わせた乗り手の動き (1〜3 位は喜ぶ・4 位以降はがっかり)
      r.mood = moodForRank(computeOrder().indexOf(r) + 1);
      r.moodT = 0;
    }
  } else {
    r.speed = Math.max(0, r.speed - 12 * dt);
    r.total += (r.speed * dt) / L; // ゴール後もゆっくり流れる
    r.passLat = null; r.blockedT = 0;
  }
  // 区切りによる進捗 (第 13 回): 順位用。ボットはコース上を走るため逆走・近道は無し
  updateRaceProgress(r, mod1(r.total));
  const pt = track.curve.getPointAt(t);
  const tan = track.curve.getTangentAt(t); tan.y = 0; tan.normalize();
  const nx = tan.z, nz = -tan.x;
  r.latX = nx; r.latZ = nz; // 横きめ (突風の輪の推力の向きに使う)
  // 横の目標: レースライン (内側) + 追い越し + 小さいぶれ + 立て直しのぶれ + 突風の輪の余韻
  const wob = Math.sin(r.total * 53 + r.wobblePhase) * (0.55 - 0.35 * r.skill);
  const rec = r.recoverT > 0 ? Math.sin(r.recoverT * 11) * 1.5 * Math.min(1, r.recoverT) : 0;
  let latWant = track.raceLat[idx] * (0.55 + 0.45 * r.skill) + wob + rec + r.pushLat;
  if (r.passLat !== null) latWant = r.passLat + wob * 0.4 + r.pushLat; // 追い越し中の絶対横位置
  latWant = Math.max(-4.7, Math.min(4.7, latWant));
  r.latPrev = r.lat;
  r.lat += (latWant - r.lat) * Math.min(1, dt * (1.6 + 2.2 * r.skill)); // 上手いほど素早く切り替わる
  r.pos.set(pt.x + nx * r.lat, track.heightAt(t), pt.z + nz * r.lat);
  // 始まりの加速の粒 (第 25 回): 成功したボット的背后から風の筋 (プレイヤーと同じ色)
  if (r.launchBoostT > 0) {
    r.launchFxT -= dt;
    if (r.launchFxT <= 0) {
      r.launchFxT = 0.05;
      const fx = Math.sin(r.heading), fz = Math.cos(r.heading);
      particles.spawn({
        x: r.pos.x - fx * 1.2 + (Math.random() - 0.5) * 0.8,
        y: r.pos.y + 0.3 + Math.random() * 0.3,
        z: r.pos.z - fz * 1.2 + (Math.random() - 0.5) * 0.8,
        vx: -fx * 6, vy: 0.2, vz: -fz * 6,
        r: STREAK_C[0], g: STREAK_C[1], b: STREAK_C[2],
        size: 0.09, life: 0.22, drag: 1.5, alpha: 0.7, fade: 'linear',
      });
    }
  }
  // つむじ風で回された見た目は、進行方向に 1 回転足す
  r.heading = Math.atan2(tan.x, tan.z) + (r.spinT > 0 ? (1 - r.spinT) * Math.PI * 2 : 0);
  // 道の坂に合わせた俯き (進行方向の勾配)
  const h1 = track.heightAt(mod1(t - 0.004)), h2 = track.heightAt(mod1(t + 0.004));
  r.pitch = (h2 - h1) / (0.008 * L);
}

function updateKartTransforms(dt) {
  const p = racers[0];
  const left = keys['KeyA'] || keys['ArrowLeft'];
  const right = keys['KeyD'] || keys['ArrowRight'];
  for (const r of racers) {
    // ドリフト中は傾きを強めて横に流れる様子を見せる
    r.kart.root.position.copy(r.pos);
    r.kart.root.rotation.y = r.heading;
    r.kart.root.rotation.x = -r.pitch; // 坂に沿って鼻を上げる (YXZ 順でローカル俯き)
    // ボットの前輪: 横の切り替わり (レースライン・追い越し) に合わせて切る (第 8 回)
    const steerVis = r.isPlayer
      ? ((left ? 1 : 0) - (right ? 1 : 0)) * (p.drifting ? 1.5 : 1)
      : Math.max(-1, Math.min(1, (r.lat - r.latPrev) / Math.max(dt, 1e-4) * 0.22));
    // 車輪の回転 (見栄えよく: 実回転の 0.35 倍にする。速すぎるとコマ送りで逆回りに見える)
    r.wheelAngle += r.speed * dt * 0.35;
    poseKart(r.kart, steerVis, Math.min(1, Math.abs(r.speed) / 10), r.wheelAngle);
    // 第 26 回: ゴールした卡ートの乗り手は順位に合わせた動きをする
    // (喜ぶ: 跳ねる / がっかり: 前かがみに沈む。poseKart のあとに載せ替える)
    if (r.mood) { r.moodT += dt; poseReaction(r.kart, r.mood, r.moodT); }
  }
}

// ---- 道具 (第 7 回): 鞘を拾う → HUD の枠で回って決まる → E で使う ----

function onPodPickup(pod, r) {
  if (r.isPlayer) {
    // 持っている (または回っている間) は鞘は残る
    if (r.item || rouletteT > 0) return false;
    rouletteT = 1.3; // 枠で道具が回る
    audio.pickup(); // 種の鞘を拾う音 (第 19 回)
    return true;
  }
  if (r.item || r.finished) return false;
  r.item = pickItemName(computeOrder().indexOf(r) + 1);
  // 反応時間: 上手いほど早く使う判断を始める (第 8 回)
  r.itemHoldT = 0.5 + Math.random() * (2.2 - r.skill * 1.6);
  r.itemWaitT = 0;
  return true;
}

function usePlayerItem() {
  const p = racers[0];
  // 番人は js/itemcollide.js (node でテストできる。第 20 回)
  if (!canUseItem(p, rouletteT, p.finished)) return;
  useItem(p);
  itemsUsed++; // 使えた時だけ数える (E 1 回 = 1)
  audio.use(); // 道具を使う音 (第 19 回)
}

function useItem(r) {
  const name = r.item;
  r.item = null;
  const heading = r.isPlayer ? r.moveHeading : r.heading;
  const fx0 = Math.sin(heading), fz0 = Math.cos(heading);
  switch (name) {
    case '追い風の帆':
      r.sailT = 3;
      if (!r.sailMesh) {
        r.sailMesh = fx.makeSail();
        r.sailMesh.userData.born = itemTime; // 帆が立って開く anim の基準時刻 (第 15 回)
        r.kart.root.add(r.sailMesh);
      }
      break;
    case 'つむじ風の種':
      // 後ろに落とす。8 秒間その場で回り、触れたカートは 1 回転して遅くなる
      fx.spawnWhirl(r.pos.x - fx0 * 3, r.pos.y, r.pos.z - fz0 * 3, r);
      break;
    case '綿毛の群れ':
      // 前へゆっくり漂う。当たったカートは 2 秒間最高速が下がる
      fx.spawnFluff(r.pos.x + fx0 * 2.5, r.pos.y + 1.0, r.pos.z + fz0 * 2.5, heading, r);
      break;
    case '風見の盾':
      r.shieldT = 6;
      if (!r.shieldMesh) {
        r.shieldMesh = fx.makeShield();
        r.kart.root.add(r.shieldMesh);
      }
      break;
    case '干し草の壁':
      fx.spawnHay(r.pos.x, r.pos.y, r.pos.z, heading, r);
      break;
    case '突風の輪':
      fx.spawnRing(r.pos.x, r.pos.y, r.pos.z, r);
      break;
  }
}

// 道具の当たり (第 20 回): 計算は js/itemcollide.js (node でテストできる純粋なモジュール)。
// ここでは 粒・当たる音・色 だけを渡す。盾ではじき返すのは 4 種すべて (干し草の直しもここ)。
const collideHooks = {
  hitFx: spawnHitFx,
  // 当たる音 + カメラの揺れ (第 21 回)。はね返された時も揺れる (当たったのと同様に伝える)
  playerHit: () => { audio.hit(); addCamShake(0.3); },
  HIT_C, SHIO_C, DUST_C,
};

// カートどうし・柵・岩の当たり (第 23 回 / I21): 計算は js/vehiclecollide.js
// (node でテストできる純粋モジュール)。ここでは粒・音・揺れだけを渡す。
const kartHooks = {
  hitFx: spawnHitFx,
  // プレイヤーが絡んだ接触だけ 音と揺れ (strength は接近の速さで変わる)
  kartHit: (s) => { audio.hit(); addCamShake(0.12 + 0.2 * s); },
  HIT_C, SUN_C: SPARK_COLORS[0],
};
const fenceHooks = {
  // 柵にこすれた/当たった: 暗い土の粒 + 鈍い音 + 弱い揺れ
  fenceHit: (x, y, z, s) => {
    spawnHitFx(x, y + 0.3, z, DUST_DARK, 6);
    audio.hit(); addCamShake(0.1 + 0.15 * s);
  },
};
const rockHooks = {
  // 岩に当たった: 紙色の粒 + 音 + 揺れ
  rockHit: (x, y, z, s) => {
    spawnHitFx(x, y + 0.4, z, HIT_C, 6);
    audio.hit(); addCamShake(0.15 + 0.2 * s);
  },
};

// 帆と盾の見せ物の寿命と、盾の周回
function updateItemVisuals(dt) {
  itemTime += dt;
  for (const r of racers) {
    if (r.sailMesh) {
      if (r.sailT <= 0) { r.kart.root.remove(r.sailMesh); r.sailMesh = null; }
      else {
        // 帆が立って開き、風で膨らむ (第 15 回)。age は使いはじめてからの秒
        const age = itemTime - (r.sailMesh.userData.born || 0);
        r.sailMesh.userData.tick?.(itemTime, age);
      }
    }
    if (r.shieldMesh) {
      if (r.shieldT <= 0) { r.kart.root.remove(r.shieldMesh); r.shieldMesh = null; }
      else {
        const a = itemTime * 4;
        r.shieldMesh.position.set(Math.cos(a) * 1.5, 1.05, Math.sin(a) * 1.5);
        r.shieldMesh.rotation.y = -a;
        r.shieldMesh.userData.tick?.(itemTime); // 風見が回り、矢じりが光る (第 15 回)
      }
    }
  }
}

// ---- カメラ (第 21 回に作り直し) ----
// 滑らかに追う: カートの位置と見どころ (向き) を別の速さで遅らせて追う。
// 速さで画角を少し広げ、加速 (ドリフト解放・帆) では少し引く。
// 道具に当たったりはね返したりすると少し揺れる (camShake)。
// ゴール後はカートの前に回り込む (ゴール回り込みカメラ)。
const camDesired = new THREE.Vector3();
const lookTarget = new THREE.Vector3(0, 0, 0);
const tmpV = new THREE.Vector3();
const fwdV = new THREE.Vector3();
let camShake = 0;  // 揺れの量 (毎コマ減衰する)
let camPull = 0;   // 加速で引く量 0〜1 (なめらかに)
let goalSwing = 0; // ゴール回り込みの進み 0〜1
let goalDir = 1;   // 回り込む側 (+1/-1・カメラが今いる側から決める)
let goalSpin = 0;  // 前の着いた後のゆっくりした周回角 (rad)

function normAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// 当たった時の揺れを開始する (既存の揺れが強い時は stronger に上書きしない)
function addCamShake(v) { camShake = Math.max(camShake, v); }

// 揺れ: lookAt の後に位置へ小さなランダムなズレを足す (向きはそのまま・減衰する)
function applyCamShake(dt) {
  if (camShake > 0.002) {
    camera.position.x += (Math.random() - 0.5) * camShake;
    camera.position.y += (Math.random() - 0.5) * camShake * 0.7;
    camera.position.z += (Math.random() - 0.5) * camShake;
    camShake *= Math.max(0, 1 - 5.5 * dt);
  } else {
    camShake = 0;
  }
}

function updateFollowCamera(dt) {
  const p = racers[0];
  const boosting = p.boostTimer > 0 || p.sailT > 0;
  camPull += ((boosting ? 1 : 0) - camPull) * Math.min(1, dt * 4);

  if (p.finished) {
    // ゴール回り込み (第 21 回): 後ろから、カメラが今いる側へ回ってカートの前へ
    // (1.6 秒・smoothstep)。着いたあとはゆっくり周回り続ける。カートの前を向く。
    if (goalSwing === 0) {
      const camAng = Math.atan2(camera.position.x - p.pos.x, camera.position.z - p.pos.z);
      const rel = normAngle(camAng - (p.moveHeading + Math.PI)); // 0 = 真後ろ
      goalDir = rel >= 0 ? 1 : -1;
    }
    goalSwing = Math.min(1, goalSwing + dt / 1.6);
    const e = goalSwing * goalSwing * (3 - 2 * goalSwing);
    if (goalSwing >= 1) goalSpin += dt * 0.45; // 前のあとはゆっくり周る (1 周 約 14 秒)
    const theta = p.moveHeading + Math.PI + goalDir * (Math.PI * e + goalSpin);
    const radius = 8.5 - 2.6 * e;  // 後ろ 8.5 m → 前 5.9 m
    const height = 4.2 - 1.9 * e;  // 高い後ろ視点 → カートと目線の高さ
    camDesired.set(
      p.pos.x + Math.sin(theta) * radius,
      p.pos.y + height,
      p.pos.z + Math.cos(theta) * radius,
    );
    camera.position.lerp(camDesired, 1 - Math.exp(-dt * 5));
    tmpV.copy(p.pos); tmpV.y += 1.0; // カートの中心を見る
    lookTarget.lerp(tmpV, 1 - Math.exp(-dt * 6));
    camera.lookAt(lookTarget);
    camera.fov += (62 - camera.fov) * Math.min(1, dt * 3);
    camera.updateProjectionMatrix();
    applyCamShake(dt);
    return;
  }

  // 通常の追従: 進行方向 (滑りの方向) に合わせて追う → ドリフト中も視界が暴れない
  fwdV.set(Math.sin(p.moveHeading), 0, Math.cos(p.moveHeading));
  // 遅れて追うため、定常ではカメラは目標のさらに後ろに回る (遅れ ≈ 速さ/6)。
  // 基本距離を少し詰めて、最高速での実質距離 (約 13 m) を前の回の約 12 m に近づける。
  const back = 7.0 + Math.abs(p.speed) * 0.07 + camPull * 1.8; // 加速中は少し引く
  camDesired.copy(p.pos).addScaledVector(fwdV, -back);
  camDesired.y = p.pos.y + 4.2 + Math.abs(p.speed) * 0.025 + camPull * 0.3;
  // 位置と向きを別々に遅らせて追う: 位置は 6.0/秒 (時定数 0.17 秒)・見どころは 8.0/秒。
  // 前の回 (9.2/秒でほぼ即時) より遅くして「追われている」感じを出す。
  camera.position.lerp(camDesired, 1 - Math.exp(-dt * 6.0));
  tmpV.copy(p.pos).addScaledVector(fwdV, 5);
  tmpV.y = p.pos.y + 1.3;
  lookTarget.lerp(tmpV, 1 - Math.exp(-dt * 8.0));
  camera.lookAt(lookTarget);
  // 画角は速さで少し広げ、加速中はさらに少し (第 21 回)
  const targetFov = 62 + Math.abs(p.speed) * 0.35 + camPull * 4;
  camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
  applyCamShake(dt);
}

// タイトルカメラ (第 16 回): コースの上をゆっくり飛ぶ (1 周 約 83 秒)。
// 鼻先はコースの少し先・内側を見て、道と果樹園の両方が画面に入る。
function updateTitleCamera(dt) {
  titleT = mod1(titleT + dt * 0.012);
  const i = Math.floor(titleT * SAMPLES) % SAMPLES;
  const j = (i + Math.floor(SAMPLES * 0.07)) % SAMPLES;
  const p = track.samples[i], q = track.samples[j], n = track.normals[i];
  camera.position.set(p.x - n.x * 10, p.y + 15, p.z - n.z * 10);
  lookTarget.set(q.x + n.x * 4, q.y + 1.2, q.z + n.z * 4);
  camera.lookAt(lookTarget);
  camera.fov += (62 - camera.fov) * Math.min(1, dt * 3);
  camera.updateProjectionMatrix();
}

// ---- 明かりの追従 ----
function updateSun() {
  const p = racers[0];
  world.sun.position.copy(p.pos).add(world.SUN_OFF);
  world.sun.target.position.copy(p.pos);
}

// ---- HUD と小さな地図 (描き物は js/hud.js・第 11 回に作り直し) ----
const mmCtx = document.getElementById('minimap').getContext('2d');

function updateHud() {
  const p = racers[0];
  const order = computeOrder();
  const lap = clamp(Math.floor(p.raceProgress) + 1, 1, 3);
  elLap.textContent = `${lap}/3`;
  elPos.textContent = String(order.indexOf(p) + 1);
  elTime.textContent = fmtTime(timeMs());
  // 道具の枠: 拾った直後は 90 ms ごとに絵が回って決まる。決め後はその絵 (無ければ — の筋)
  if (rouletteT > 0) {
    drawItemIcon(itemCtx, ITEM_NAMES[Math.floor(performance.now() / 90) % ITEM_NAMES.length], 70);
    elItemFrame.classList.add('rolling');
  } else {
    drawItemIcon(itemCtx, p.item, 70);
    elItemFrame.classList.remove('rolling');
  }
  // 速さの針ゲージ (110 km/h を超えると橘) と数値
  const kmh = Math.round(Math.abs(p.speed) * 3.6);
  elSpeed.textContent = String(kmh);
  drawGauge(gaugeCtx, kmh, 150, 88);
  // ドリフトの段 (火花と同じ色): 滑っていない時は —
  if (p.drifting) {
    const st = driftStage(p.driftTime);
    elDrift.textContent = `Lv${st + 1}`;
    elDrift.style.color = ['#f2c230', '#f0925e', '#ff5a3c'][st];
  } else {
    elDrift.textContent = '—';
    elDrift.style.color = '';
  }
  // 小さな地図: コースの線 + 8 台の点 (自分は大きく・鼻先の目印付き)
  drawMinimap(mmCtx, track.samples, racers, 170, 0);
  // 最後の周の知らせ: 3 周目に入った瞬間に出して 3 秒後に隠す (再戦時は startRace が消す)
  if (lap === 3 && !finalLapShown && !p.finished) {
    finalLapShown = true;
    elFinalLap.classList.remove('hidden');
    finalLapTimer = setTimeout(() => elFinalLap.classList.add('hidden'), 3000);
    audio.finalLap(); // 最後の周の合図 (第 19 回)
  }
}

// ---- 始まりの加速 (第 25 回 / I23) ----
// GO! の瞬間に 1 回だけ呼ぶ。判定は js/launch.js (node でテストできる純粋モジュール)。
function showLaunchMsg(text, cls) {
  elLaunchMsg.textContent = text;
  elLaunchMsg.className = cls; // 'good' / 'bad' (hidden を外す)
  clearTimeout(launchMsgTimer);
  launchMsgTimer = setTimeout(() => elLaunchMsg.classList.add('hidden'), 1600);
}

function applyPlayerLaunch() {
  const p = racers[0];
  const kind = classifyPress(launchPressT);
  if (kind === 'perfect') {
    // 「1」の間に押し始めた: 出だしで短く加速 (ドリフト解放の加速と同じ仕組みを借りる)
    p.boostTimer = 1.2;
    audio.launch();
    showLaunchMsg('いい出だし!', 'good');
  } else if (kind === 'early') {
    // 早すぎた: 少し空回り — 0.75 秒間、加速がほぼ効かない (粒と音と揺れで見せる)
    p.spinOutT = 0.75;
    addCamShake(0.16);
    audio.spinout();
    showLaunchMsg('空回り…', 'bad');
  }
  // 'none' (GO までに押していない): 通常スタート
}

function applyBotLaunches() {
  // ボットも時々成功する (上手いほど高い確率)。成功した台だけ短い出だし加速。
  for (let i = 1; i < racers.length; i++) {
    const r = racers[i];
    if (botLaunchOutcome(r.skill) === 'boost') {
      r.launchBoostT = 1.3;
      r.launchFxT = 0;
    }
  }
}

// ---- 本編のループ ----
resetRace();
updateTitleCamera(0); // タイトルカメラの初期位置 (コースの上)

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  world.update(dt);

  // 音の常時音 (エンジンと擦れ) を毎フレーム動かす (第 19 回)。
  // タイトルと結果では active=false で静かになる。
  {
    const p0 = racers[0];
    audio.update({
      active: phase === 'race' || phase === 'countdown',
      speed: Math.abs(p0.speed),
      throttle: (keys['KeyW'] || keys['ArrowUp']) ? 1 : 0,
      drifting: p0.drifting,
      boost: p0.boostTimer > 0 || p0.sailT > 0,
    });
  }

  if (phase === 'title') {
    updateTitleCamera(dt);
  } else {
    if (phase === 'countdown') {
      countdownT -= dt;
      const n = Math.ceil(countdownT);
      if (n !== lastCountShown && n > 0) {
        lastCountShown = n;
        elCount.textContent = String(n);
        audio.count(n); // カウント 3・2・1 の拍子 (第 19 回)
      }
      if (countdownT <= 0) {
        phase = 'race';
        raceStart = performance.now();
        elCount.textContent = 'GO!';
        audio.go(); // GO! の音
        goHideTimer = setTimeout(() => elCount.classList.add('hidden'), 700);
        // 始まりの加速 (第 25 回): プレイヤーとボットの出だしをここで決める
        applyPlayerLaunch();
        applyBotLaunches();
      }
    }
    if (phase === 'race') {
      updatePlayer(dt);
      emitDriftFx();
      emitWheelDust(dt);
      for (let i = 1; i < racers.length; i++) updateBot(racers[i], dt);
      itemCollisions(racers, fx, collideHooks);
      // ぶつかり (第 23 回 / I21): カートどうし (プレイヤーを含む) → 柵 → 岩 の順。
      // 柵と岩はプレイヤーだけ (ボットはコース上 ±4.7 m を外れない)。最後にresolve して
      // 位置が常に 柵の内側・岩の外側になる (刺さって止まらない)。
      kartCollisions(racers, kartHooks);
      {
        const p0 = racers[0];
        const idx0 = nearestSampleIndex(p0.pos);
        fenceCollide(p0, track.samples[idx0], track.normals[idx0], fenceHooks);
        rockCollide(p0, rocks, rockHooks);
      }
      if (resultTimer > 0) {
        resultTimer -= dt;
        if (resultTimer <= 0) showResult();
      }
    }
    updateKartTransforms(dt);
    updateItemVisuals(dt);
    updateFollowCamera(dt);
    // HUD の更新は守る: ここで例外が出ても描画ループを止めない (第 10 回の
    // 「HUD 変更で no-frames になる」失敗を再発させないため)。異常時は HUD だけ隠す。
    if (!hudBroken) {
      try { updateHud(); } catch (err) {
        hudBroken = true;
        console.warn('HUD の更新を止めました (ゲームは続行):', err);
        elHud.classList.add('hidden');
      }
    }
  }
  // 種の鞘: どの画面でも回り続ける。拾えるのはレース中だけ
  if (rouletteT > 0) {
    rouletteT -= dt;
    if (rouletteT <= 0) {
      rouletteT = 0;
      const p = racers[0];
      p.item = pickItemName(computeOrder().indexOf(p) + 1);
    }
  }
  pods.update(dt, racers, onPodPickup, phase === 'race');
  fx.update(dt); // 道具の見せ物もどの画面でも自然に消えるまで進める
  // 粒 (火花・風の筋・土ぼこり・接触の粒・紙吹雪) はどの画面でも自然に消えるまで進める
  particles.setScale(renderer.domElement.height);
  particles.update(dt);
  updateSun(); // タイトル中も影の範囲をプレイヤーの近くに保つ

  composer.render();
}
requestAnimationFrame(frame);

// ---- 点検用の口 (RULES.md) ----
window.__game = {
  renderer,
  scene,
  camera,
  getState() {
    const p = racers[0];
    const order = computeOrder();
    return {
      phase,
      course: selectedCourse + 1,
      lap: clamp(Math.floor(p.raceProgress) + 1, 1, 3),
      laps: 3,
      position: order.indexOf(p) + 1,
      racers: 8,
      finished: racers.filter((r) => r.finished).length,
      timeMs: timeMs(),
      speed: Math.abs(p.speed) * 3.6,
      item: p.item,
      itemsUsed,
      drifting: p.drifting,
      boosts: p.boosts,
      falls: 0,
      playerPos: { x: p.pos.x, y: p.pos.y, z: p.pos.z },
    };
  },
};