// main.js - 風車谷ドリフト杯: 状態の管理・入力・カメラ・HUD
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld, C } from './world.js';
import { Kart, ROSTER, launchKindFromPress, rollBotLaunch, progressOf, overtakePairs } from './kart.js';
import { snapshot, itemUseEdge, emptySnapshot } from './state.js';
import { makeLoopGuard } from './safety.js';
import { Particles, DRIFT_SPARK_COLORS } from './fx.js';
import { ItemSystem, drawItemIcon, ITEM_NAMES } from './items.js';
import { makePersona, botInput, botItemDecision, kartCollisions, rubberBandMul } from './bots.js';
import { computeMapTransform, drawMapBase, drawMapDots, drawSpeedGauge, finalLapFlash, ToastFeed } from './hud.js';
import { PostFX } from './postfx.js';
import { COURSE_META, MINI_POINTS, drawTitleLogo, drawCourseMini, selectCourseIndex } from './title.js';
import { buildResultRows, drawRiderFace, MOOD_LABEL } from './results.js';
import { GameAudio, panFor, volFor } from './audio.js';
import { ChaseCamera } from './camera.js';

const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // 影は 1 回だけ更新する (後処理で 2 回描画しても影は 1 回)
renderer.info.autoReset = false; // 点検の三角形・draw call は 1 コマの合計 (frame でリセット)
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// 環境の映り込み (I22): RoomEnvironment を PMREM にして scene.environment へ。
// environmentIntensity は控えめ (全体の明るさは従来どおり・カートの金属だけ envMapIntensity で強める)。
{
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.3;
  pmrem.dispose();
}
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2200);
camera.position.set(5, 70, -160);
const postfx = new PostFX(renderer, scene, camera); // 後処理 (I10): 火花・鞘だけが光る bloom + FXAA
const audio = new GameAudio(); // WebAudio の音の全部入り (I17・最初のクリックか Enter で始まる)
const toasts = new ToastFeed(); // 画面の知らせ (I32): 拾った・使った・当たった・抜いた・抜かれた・ゴール

const world = createWorld(scene);
// 3 本分のコース (I20): 1 本目「風車谷」と 3 本目「風車の並ぶ尾根」。2 本目は造りかけのまま。
const courses = [world.course, null, world.course3];
let course = courses[0]; // 今の走っているコース (タイトルで選ぶと変わる)
const fx = new Particles(scene); // 粒の全部入り (火花・風の筋・土ぼこり・粒・紙吹雪・Points 1 個・I12)
fx.setPointScale(renderer.getSize(new THREE.Vector2()).y * renderer.getPixelRatio(), camera.fov);
const items = new ItemSystem(scene, fx); // 種の鞘と道具 (I06・fx を渡して道具の粒をまわせる・I13)
items.spawnPods(course);

// ---- カート 8 台 ----
const karts = [];
for (let i = 0; i < 8; i++) {
  const r = ROSTER[i];
  const skill = i === 0 ? 1.0 : 0.86 + (i % 7) * 0.018; // ボットの上手さの差
  const k = new Kart({ color: r.color, hat: r.hat, isPlayer: i === 0, skill, index: i });
  k.lateral = ((i % 3) - 1) * 1.6;
  k.persona = i === 0 ? null : makePersona(i); // ボットの上手さの差 (I07)
  scene.add(k.mesh.group);
  karts.push(k);
}
const player = karts[0];

// ---- 状態 ----
const state = {
  phase: 'title', // title | countdown | race | result
  course: 1,
  laps: 3,
  raceTime: 0,
  countdown: 0,
  resultDelay: 0,
  finished: 0,
  titleS: 0.0,   // タイトルのカメラがコースの上を飛ぶ位置 (0..1・I16)
  selCourse: 0,  // タイトルで選ばれているコース (1 本目が既定・I16)
  item: null,      // 持っている道具の名前 (無ければ null)
  itemsUsed: 0,
  boosts: 0,
  falls: 0,
  drifting: false, // 今滑っているか (getState().drifting)
};

const keys = new Set();
let prevKeyE = false;
let prevKeyR = false;
// 抜かれた判定 (I27): 前のコマの進み (gridReset で初期化)
const prevProgs = new Array(8).fill(0);
// 始まりの加速 (I23): カウント中にアクセルを押し始めた時の数字と、ボットの Timing
let launchPressNum = null;
let launchPrevThrottle = false;
let botLaunches = [];
window.addEventListener('keydown', (e) => {
  keys.add(e.code);
  if (e.code === 'Enter') advance();
  // 結果の画面からコースの選び方へ戻る (I24)
  if (state.phase === 'result' && e.code === 'Escape') backToTitle();
  // タイトル画面でのコースの選び方 (I16): 1/2/3 と左右の矢印
  if (state.phase === 'title') {
    if (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3') selectCourse(Number(e.code.slice(5)) - 1);
    if (e.code === 'ArrowLeft') selectCourse(state.selCourse - 1);
    if (e.code === 'ArrowRight') selectCourse(state.selCourse + 1);
  }
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
renderer.domElement.addEventListener('pointerdown', advance);
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  postfx.setSize(window.innerWidth, window.innerHeight);
  fx.setPointScale(renderer.getSize(new THREE.Vector2()).y * renderer.getPixelRatio(), camera.fov);
});

function advance() {
  audio.ensure(); // 最初のクリックか Enter で音を始める (I17)
  if (state.phase === 'title' || state.phase === 'result') startCountdown();
}

// 道具の音の位置と大きさ: プレイヤーとの距離でパンと音量を決める (I17)
function soundPos(k) {
  const dx = k.pos.x - player.pos.x;
  const dz = k.pos.z - player.pos.z;
  return { pan: panFor(dx), vol: k.isPlayer ? 1 : volFor(Math.hypot(dx, dz)) * 0.35 };
}

// 鞘を拾った時: プレイヤーは HUD で抽選を回す・ボットは少し待ってから使う (反応は台ごとに違う)
function onPickup(k, name) {
  const sp = soundPos(k);
  audio.pickup(sp.pan, sp.vol); // 道具を拾う音 (I17)
  k.gestureT = 0.55; k.gestureDur = 0.55; // 拾った時の短い手振り (I27)
  if (k.isPlayer) {
    uiSpin = 0.9;
    ui.itemBox.classList.add('spinning'); // 抽選中: 枠が光り形の絵が回る (I06 の 2 周目)
    toasts.push('good', `拾った: ${name}`, 2.2); // 画面の知らせ (I32)
  } else {
    k.itemUseT = k.persona ? k.persona.react : 1;
    k.itemHoldT = 0; // 何秒持っているか (6 秒超で無理に使う)
  }
}

// 道具を使う (音 + 本体の useItem): 名前を先に読んでから消す
function useItemSound(k) {
  const sp = soundPos(k);
  if (k.isPlayer) toasts.push('info', `使った: ${k.item}`, 2.2); // 画面の知らせ (I32)
  audio.useItem(k.item, sp.pan, sp.vol); // 道具を使う音 (I17・道具ごとに違う基の音)
  k.gestureT = 1.0; k.gestureDur = 1.0; // 道具を使う時の手振り (I27)
  items.useItem(k);
}

// 盾ではじかれた時: 薄い麦金の粒をまく
function onBlocked(k) {
  fx.spark(k.pos.x, k.pos.y + 1.2, k.pos.z, 0xF4DE9A, 14, 0, 2.5, 0);
  if (k.isPlayer) toasts.push('good', 'はじいた!', 1.8); // 画面の知らせ (I32)
}

// 道具に当たった時 (I32): プレイヤーが当たれば「やられた」・プレイヤーの道具が当たれば「当たった」
const HIT_ITEM_NAMES = { whirl: 'つむじ風の種', fluff: '綿毛の群れ', hay: '干し草の壁', gust: '突風の輪' };
function onItemHit(k, kind, e) {
  const nm = HIT_ITEM_NAMES[kind] || '道具';
  if (k.isPlayer) {
    toasts.push('bad', `${nm}に当たった!`, 2.0);
  } else if (e && e.owner && e.owner.isPlayer) {
    toasts.push('good', `${nm}が ${kartName(k)} に当たった!`, 2.0);
  }
}

// カートの呼び名 (知らせの文で使う)
function kartName(k) {
  return k && k.isPlayer ? 'あなた' : `カート ${(k && k.index != null ? k.index : 0) + 1}`;
}

function gridReset() {
  items.reset();
  for (let i = 0; i < karts.length; i++) {
    const row = Math.floor(i / 2);
    const col = i % 2;
    const s = 1 - (0.004 + row * 0.007); // 門の少し手前
    karts[i].placeOnCourse(course, s, col === 0 ? -2.2 : 2.2);
  }
  // 抜かれた判定 (I27) の前の進み: 走り出しの位置で初期化
  for (let i = 0; i < karts.length; i++) prevProgs[i] = progressOf(karts[i]);
}

function startCountdown() {
  // 守り (I31): 選ばれているコースが造りかけや壊れた値の時は 1 本目に落とす
  // (state.course と走っているコースが食い違わないように)
  const sel = COURSE_META[state.selCourse] && COURSE_META[state.selCourse].playable ? state.selCourse : 0;
  state.selCourse = sel;
  course = courses[sel] || world.course; // 選んでいるコースで走る (I20)
  state.course = sel + 1;
  gridReset();
  state.raceTime = 0;
  state.finished = 0;
  state.drifting = false;
  state.item = null;
  state.resultDelay = 0; // ゴール → 結果の待ち (I31): 再戦時に前走の値が残ると即結果が出る
  prevKeyR = false; // R のエッジ (I31): 前の走りの押しっぱなしを持ち越さない
  // 数え直し (I18): 道具の使用数・ドリフトの加速・落ちた数は 1 走りの数
  state.itemsUsed = 0;
  state.boosts = 0;
  state.falls = 0;
  uiSpin = 0;
  uiDecideT = 0;
  ui.itemBox.classList.remove('spinning', 'decide'); // 再戦時の抽選の演出は残さない
  uiLastIcon = null;
  state.countdown = 3.0;
  state.phase = 'countdown';
  // カメラ (I19): 走り直しの時は今のカメラ位置から滑らかに降りる
  chase.reset(camera);
  ui.title.classList.add('hidden');
  ui.result.classList.add('hidden');
  ui.count.classList.remove('hidden');
  ui.hud.style.display = 'flex';
  ui.hudRight.style.display = 'flex';
  ui.final.classList.remove('pop');
  ui.lapBox.classList.remove('final');
  uiFinalShown = false;
  uiFinalTimer = 0;
  uiCountLast = null;
  clearToasts(); // 前の走りの知らせは残さない (I32)
  // 始まりの加速 (I23): カウント中のアクセル押しを tracking・ボットの Timing を決める
  launchPressNum = null;
  launchPrevThrottle = false;
  botLaunches = [];
  for (let i = 1; i < karts.length; i++) botLaunches.push(rollBotLaunch(Math.random));
}

function showResult() {
  state.phase = 'result';
  ui.count.classList.add('hidden');
  ui.result.classList.remove('hidden');
  ui.hud.style.display = 'none'; // 結果の間に HUD は隠す (I24)
  ui.hudRight.style.display = 'none';
  clearToasts(); // 結果の画面では知らせを出さない (I32)
  // コースの名前 (選べるコースの選び方へ戻った時に比べる・I24)
  ui.resultCourse.textContent = COURSE_META[state.selCourse] ? COURSE_META[state.selCourse].name : '';
  // 8 台の順位・名前・時間・自分の行を目立たせる (results.js・I24)
  const order = ranking();
  const rows = buildResultRows(order, state.raceTime, fmtTime);
  ui.resultBody.innerHTML = '';
  for (const r of rows) {
    const tr = document.createElement('tr');
    tr.className = (r.isPlayer ? 'me ' : '') + 'r' + r.rank;
    const tdRank = document.createElement('td');
    tdRank.className = 'rank';
    tdRank.textContent = String(r.rank);
    const tdFace = document.createElement('td');
    tdFace.className = 'face';
    const cv = document.createElement('canvas');
    cv.width = 44; cv.height = 44; cv.className = 'face';
    drawRiderFace(cv.getContext('2d'), 44, 44, { colorHex: r.colorHex, hat: r.hat, mood: r.mood });
    tdFace.appendChild(cv);
    const tdName = document.createElement('td');
    tdName.className = 'name';
    tdName.textContent = r.name;
    const tdTime = document.createElement('td');
    tdTime.textContent = r.timeText;
    const tdMood = document.createElement('td');
    tdMood.className = 'mood';
    tdMood.textContent = MOOD_LABEL[r.mood] || '';
    tr.append(tdRank, tdFace, tdName, tdTime, tdMood);
    ui.resultBody.appendChild(tr);
  }
}

// 結果の画面からコースの選び方へ (I24): タイトルへ戻り、別のコースを選べる
function backToTitle() {
  state.phase = 'title';
  ui.result.classList.add('hidden');
  ui.count.classList.add('hidden');
  ui.hud.style.display = 'none';
  ui.hudRight.style.display = 'none';
  clearToasts(); // タイトルでは知らせを出さない (I32)
  ui.title.classList.remove('hidden');
  audio.setEngine(0, false);
  audio.setDrift(false, 0);
}

// ---- 順位 ----
function ranking() {
  return [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    const ka = a.started ? 1e6 + a.lap * 1e3 + a.s : a.s;
    const kb = b.started ? 1e6 + b.lap * 1e3 + b.s : b.s;
    return kb - ka;
  });
}

// ---- HUD ----
const ui = {
  title: document.getElementById('title'),
  count: document.getElementById('count'),
  result: document.getElementById('result'),
  resultTable: document.getElementById('resultTable'),
  hud: document.getElementById('hud'),
  hudRight: document.getElementById('hudRight'),
  lap: document.getElementById('hudLap'),
  lapBox: document.getElementById('hudLapBox'),
  posNum: document.getElementById('hudPosNum'),
  time: document.getElementById('hudTime'),
  itemBox: document.getElementById('hudItemBox'),
  itemIcon: document.getElementById('hudItemIcon'),
  itemName: document.getElementById('hudItemName'),
  gauge: document.getElementById('hudGauge'),
  map: document.getElementById('hudMap'),
  final: document.getElementById('hudFinal'),
  toasts: document.getElementById('hudToasts'),
  logo: document.getElementById('titleLogo'),
  resultCourse: document.getElementById('resultCourse'),
  resultBody: document.getElementById('resultBody'),
  resultAgain: document.getElementById('resultAgain'),
  resultBack: document.getElementById('resultBack'),
};

// ---- 地図の下地 (コースが変わった時に描き直す・毎フレームは下地 + 点だけ) ----
let mapTr = null;
const mapBaseCanvas = document.createElement('canvas');
function rebuildMapBase() {
  mapTr = computeMapTransform(course);
  mapBaseCanvas.width = mapTr ? mapTr.size : 150;
  mapBaseCanvas.height = mapTr ? mapTr.size : 150;
  if (mapTr) drawMapBase(mapBaseCanvas.getContext('2d'), mapTr, course);
}
rebuildMapBase();

// ---- タイトル画面 (I16): 題字とコースの選び方 ----
// 題字は canvas で描く (影と縁取り)。コースのカードの小さな形は 1 本目が本物のコース、
// 2・3 本目は造作物の予告の形 (MINI_POINTS)。
drawTitleLogo(ui.logo.getContext('2d'), ui.logo.width, ui.logo.height);
const courseCards = [...document.querySelectorAll('#courseRow .courseCard')];
courseCards.forEach((card, i) => {
  // 出来ているコースは本物のサンプルの形・造りかけは MINI_POINTS の予告の形 (I20)
  const c = courses[i];
  drawCourseMini(card.querySelector('.mini').getContext('2d'), 116, 84,
    c && c.samples ? c.samples : MINI_POINTS[i]);
  card.addEventListener('pointerdown', () => selectCourse(i));
});
// 結果の画面のボタン (I24): もう一度 / コースを選ぶ
ui.resultAgain.addEventListener('pointerdown', (e) => { e.stopPropagation(); startCountdown(); });
ui.resultBack.addEventListener('pointerdown', (e) => { e.stopPropagation(); backToTitle(); });
// 選び方: 造りかけ (playable=false) のコースは選べない (札が震えるだけ)。
function selectCourse(i) {
  if (state.phase !== 'title') return;
  const idx = selectCourseIndex(state.selCourse, i, COURSE_META);
  if (!COURSE_META[i] || !COURSE_META[i].playable) {
    const card = courseCards[i];
    if (card) { card.classList.remove('flash'); void card.offsetWidth; card.classList.add('flash'); }
    return;
  }
  state.selCourse = idx;
  courseCards.forEach((c, j) => c.classList.toggle('sel', j === idx));
  // コースの切り替え (I20): 道・鞘・地図・タイトル背后の飛び都在えるコースを選ぶ
  course = courses[idx];
  state.course = idx + 1;
  items.spawnPods(course); // 鞘を新しいコースに置き直す
  rebuildMapBase();
}

// ---- 最後の周の知らせの状態 (startCountdown でリセット) ----
let uiFinalShown = false; // 1 度知らせたら出さない
let uiFinalTimer = 0;     // 帯が消えるまでの残り時間 (s)
let uiCountLast = null;   // カウントで鳴らした数字の直前 (3・2・1 のブープ用・I17)

// ---- 画面の知らせの DOM (I32): feed の item ごとに要素を 1 回だけ作り直す ----
const toastEls = new Map();
let toastVersion = -1;
function clearToasts() {
  toasts.clear();
  for (const [, el] of toastEls) el.remove();
  toastEls.clear();
  toastVersion = -1;
}
function renderToasts() {
  if (toasts.version === toastVersion) return; // 変わらなければ触らない
  toastVersion = toasts.version;
  const seen = new Set();
  for (const it of toasts.items) {
    seen.add(it);
    const label = it.text + (it.count > 1 ? ` ×${it.count}` : '');
    let el = toastEls.get(it);
    if (!el) {
      el = document.createElement('div');
      el.className = 'toast ' + it.kind + (it.big ? ' big' : '');
      el.textContent = label;
      ui.toasts.appendChild(el);
      toastEls.set(it, el);
    } else if (el.textContent !== label) {
      el.textContent = label; // まとめられた時の ×2
    }
    el.classList.toggle('out', it.out); // 寿命の終わりでフェードアウト
  }
  for (const [it, el] of toastEls) {
    if (!seen.has(it)) { el.remove(); toastEls.delete(it); }
  }
}

// ---- 道具の HUD (拾うと枠で回って決まる) ----
let uiSpin = 0;        // 抽選の残り時間 (s)
let uiDecideT = 0;     // 決まった後の光りの残り時間 (s・I06 の 2 周目)
let uiLastIcon = null; // 直近に描いた形の絵 (変った時だけ canvas を描き直す)
function updateItemHud(dt) {
  let name = player.item;
  if (uiSpin > 0) {
    uiSpin -= dt;
    name = ITEM_NAMES[(Math.random() * ITEM_NAMES.length) | 0];
    ui.itemName.textContent = '…';
    if (uiSpin <= 0) {
      // 決まった: 枠が光り形の絵が弾む + tick の音 (I06 の 2 周目)
      ui.itemBox.classList.remove('spinning');
      ui.itemBox.classList.add('decide');
      uiDecideT = 0.55;
      audio.decide();
    }
  } else {
    ui.itemName.textContent = player.item || '道具なし';
  }
  if (uiDecideT > 0) {
    uiDecideT -= dt;
    if (uiDecideT <= 0) ui.itemBox.classList.remove('decide');
  }
  if (name !== uiLastIcon) {
    uiLastIcon = name;
    drawItemIcon(ui.itemIcon.getContext('2d'), 44, name);
  }
}

function fmtTime(ms) {
  const t = Math.max(0, ms);
  const m = Math.floor(t / 60000);
  const s = Math.floor((t % 60000) / 1000);
  const d = Math.floor((t % 1000) / 100);
  return `${m}:${String(s).padStart(2, '0')}.${d}`;
}

function updateHud(dt) {
  // 周 (最後の周は箱が朱赤に)
  ui.lap.textContent = `${Math.min(player.lap, state.laps)}/${state.laps}`;
  if (player.lap >= state.laps && state.laps >= 2) ui.lapBox.classList.add('final');
  // 順位 (大きな数と「位」)
  const order = ranking();
  const rank = order.indexOf(player) + 1;
  ui.posNum.textContent = String(rank);
  // 時間
  ui.time.textContent = fmtTime(state.raceTime);
  // 最後の周の知らせ (1 度だけ・3.5 秒で消える)
  if (finalLapFlash(player.lap, state.laps, uiFinalShown)) {
    uiFinalShown = true;
    uiFinalTimer = 3.5;
    audio.finalLap(); // 最後の周の知らせの音 (I17)
    ui.final.classList.remove('pop');
    void ui.final.offsetWidth; // animation を再スタート
    ui.final.classList.add('pop');
  }
  if (uiFinalTimer > 0) {
    uiFinalTimer -= dt;
    if (uiFinalTimer <= 0) ui.final.classList.remove('pop');
  }
  // 速さの針 (終止は下りの上限 maxSpeed×1.15)
  drawSpeedGauge(ui.gauge.getContext('2d'), ui.gauge.width, player.speed, player.maxSpeed * 1.15);
  // 小さな地図 (下地 + 8 台の点)
  const mg = ui.map.getContext('2d');
  mg.clearRect(0, 0, ui.map.width, ui.map.height);
  if (mapTr) {
    mg.drawImage(mapBaseCanvas, 0, 0);
    drawMapDots(mg, mapTr, karts, 0);
  }
  // 画面の知らせ (I32): 寿命を進めてから DOM を作り直す
  toasts.update(dt);
  renderToasts();
  updateItemHud(dt);
}

// ---- カメラ ----
// 追走カメラ (I19): camera.js の ChaseCamera (滑らかに追う・速さで画角・加速で引く・
// ぶつかりの揺れ・ゴールで前のへ回り込む)。タイトルは従来どおりコースの上を飛ぶ。
const chase = new ChaseCamera();
const _sizeV2 = new THREE.Vector2();
function updateCamera(dt) {
  if (state.phase === 'title') {
    // カメラがコースの上をゆっくり飛ぶ (I16): 1 周 about 130 秒。
    // 道の少し後ろ・上から見て、先へ向かって進む (門や風車のそばを過ぎる)。
    state.titleS = (state.titleS || 0) + dt * 0.0077;
    const t = state.titleS % 1;
    const p = course.pointAt(t);
    const a = course.pointAt((t + 0.05) % 1);
    const tan = course.tangentAt(t);
    camera.position.set(
      p.x - tan.x * 15,
      p.y + 30 + Math.sin(t * Math.PI * 6) * 3,
      p.z - tan.z * 15
    );
    camera.lookAt(a.x, a.y + 2, a.z);
    return;
  }
  const fovChanged = chase.update(dt, player);
  chase.apply(camera);
  if (fovChanged) {
    // 画角が変わった時: 射影行列と粒のピクセルの大きさを更新 (fx.js)
    camera.updateProjectionMatrix();
    fx.setPointScale(renderer.getSize(_sizeV2).y * renderer.getPixelRatio(), camera.fov);
  }
}

// ---- 点検用の口 ----
window.__game = {
  renderer, scene, camera, postfx, fx, audio,
  getState() {
    try {
      return snapshot(state, player, karts, ranking());
    } catch (err) {
      // 安全ネット (回 35・I01): ranking/snapshot の計算が壊れても
      // 点検には RULES の 15 キーを正しい型で満たす object が返る (例外は外に出さない)。
      return emptySnapshot();
    }
  },
};

// ---- 本編のループ ----
const _tmpV = new THREE.Vector3(); // 毎フレームの向き計算の使い回し
const clock = new THREE.Clock();
gridReset();

// ループの安全ネット (回 35・I01): 計算・描画を subsystem ごとに守る。
// どちらで例外が出ても console.warn だけ (回数制限付き) で、rAF は再スケジュールされ、
// canvas は描き続ける (回 10 の no-frames の再発防止)。
const loopGuard = makeLoopGuard();

function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  renderer.info.reset(); // 点検の三角形・draw call はこの 1 コマの合計
  renderer.shadowMap.needsUpdate = true; // 影を 1 回だけ更新
  loopGuard('simulation', () => simulate(dt));
  loopGuard('rendering', () => { updateCamera(dt); postfx.render(); });
  requestAnimationFrame(frame);
}

function simulate(dt) {
  world.update(dt, camera); // 空の球をカメラに跟随させる (I02 2 周目)

  if (state.phase === 'countdown') {
    state.countdown -= dt;
    const n = Math.ceil(state.countdown);
    if (n !== uiCountLast && n >= 1 && n <= 3) {
      uiCountLast = n;
      audio.count(n); // カウント 3・2・1 のブープ (I17)
    }
    ui.count.textContent = String(Math.max(1, n));
    // 始まりの加速 (I23): カウント中にアクセルを押し始めた時の数字を記録する
    const thrNow = keys.has('KeyW') || keys.has('ArrowUp');
    if (thrNow && !launchPrevThrottle) launchPressNum = Math.max(1, Math.ceil(state.countdown));
    launchPrevThrottle = thrNow;
    if (state.countdown <= 0) {
      state.phase = 'race';
      ui.count.classList.add('hidden');
      audio.go(); // GO の合図 (I17)
      // 始まりの加速 (I23): GO のコマにアクセルが押されていれば
      //   「1」の間に押した → 短い加速・早すぎ (「3」「2」) → 空回り
      if (launchPressNum != null && (keys.has('KeyW') || keys.has('ArrowUp'))) {
        player.applyLaunch(launchKindFromPress(launchPressNum));
      }
      for (let i = 1; i < karts.length; i++) {
        if (botLaunches[i - 1]) karts[i].applyLaunch(botLaunches[i - 1]);
      }
      launchPressNum = null;
    }
    for (const k of karts) {
      k.update(dt, { throttle: false, brake: false, steer: 0, locked: true }, course, state.raceTime);
      k.syncMesh(dt);
    }
    // カウント中も E の状態を追う (race 開始コマに「押しっぱなし」で使われないように)
    prevKeyE = keys.has('KeyE');
  } else if (state.phase === 'race') {
    state.raceTime += dt * 1000;
    const pInput = {
      throttle: keys.has('KeyW') || keys.has('ArrowUp'),
      brake: keys.has('KeyS') || keys.has('ArrowDown'),
      steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0),
      drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      locked: false,
    };
    player.update(dt, pInput, course, state.raceTime);
    player.syncMesh(dt);
    // 始まりの加速 (I23): GO の瞬間の粒と音・継続中の粒
    if (player.launchTriggered) {
      player.launchTriggered = false;
      const lf = _tmpV.set(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      if (player.launch === 'boost') {
        audio.boost(0); // 始まりの加速の音 (段 0 と同じ)
        fx.spark(player.pos.x - lf.x * 1.2, player.pos.y + 0.4, player.pos.z - lf.z * 1.2,
          DRIFT_SPARK_COLORS[0], 18, -lf.x * 3, 1, -lf.z * 3);
        fx.wind(player.pos.x - lf.x * 1.3, player.pos.y + 0.5, player.pos.z - lf.z * 1.3, -lf.x, -lf.z, 10);
      } else {
        fx.dust(player.pos.x - lf.x * 1.0, player.pos.y + 0.2, player.pos.z - lf.z * 1.0, 14, 1.2);
      }
    }
    if (player.launch === 'boost' && player.launchT > 0) {
      const lf = _tmpV.set(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      fx.wind(player.pos.x - lf.x * 1.3, player.pos.y + 0.5, player.pos.z - lf.z * 1.3, -lf.x, -lf.z, 2);
    }
    if (player.launch === 'spin' && player.launchT > 0) {
      const lf = _tmpV.set(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      fx.dust(player.pos.x - lf.x * 1.0, player.pos.y + 0.2, player.pos.z - lf.z * 1.0, 1, 0.8);
    }
    // ドリフトの state 反映と火花
    state.drifting = player.drifting;
    audio.setDrift(player.drifting, Math.max(0, player.driftStage)); // ドリフトの擦れ (I17・段で高さ)
    // 段が上がった時の演出 (I04 2 周目): 火花の burst + 短い音 (段が変わったのが見て分かる)
    if (player.driftStageUp) {
      player.driftStageUp = false;
      const st = Math.min(2, Math.max(0, player.driftStage));
      audio.stageUp(st);
      const f = _tmpV.set(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      fx.spark(player.pos.x - f.x * 0.8, player.pos.y + 0.3, player.pos.z - f.z * 0.8,
        DRIFT_SPARK_COLORS[st], 8 + st * 4, -f.x * 2.5, 1, -f.z * 2.5, 0.34 + st * 0.05);
    }
    // 道具: E で使う (1 回押した時だけ)・ボットは拾ってから少し待って使う
    state.item = player.item;
    // E の数え方 (I18): 押したコマと持った時にだけ数える (state.js の itemUseEdge)
    const eEdge = itemUseEdge(state, player, keys.has('KeyE'), prevKeyE);
    if (eEdge.used) useItemSound(player); // 道具を使う (音 + 本体・item はここで消える)
    prevKeyE = eEdge.prevE;
    // R で自分から走り直し (I14): 最後の区切りへ戻る (落ちた数には入れない)
    const rNow = keys.has('KeyR');
    if (rNow && !prevKeyR && !player.falling && !player.finished) {
      player.respawn(course);
    }
    prevKeyR = rNow;
    // ボットの道具: 場面に合わせて使う (I07)・反応は台ごとに違う・6 秒以上持っていたら使う
    for (let i = 1; i < karts.length; i++) {
      const k = karts[i];
      if (!k.item) continue;
      k.itemHoldT = (k.itemHoldT || 0) + dt;
      k.itemUseT -= dt;
      if (k.itemUseT > 0) continue;
      if (botItemDecision(k, karts, course) || k.itemHoldT > 6) useItemSound(k);
    }
    const orderNow = ranking();
    const rankOf = new Map();
    for (let i = 0; i < orderNow.length; i++) rankOf.set(orderNow[i], i + 1);
    items.update(dt, karts, rankOf, onPickup, onBlocked, onItemHit);
    // 道具の HUD は updateHud の中で 1 回だけ更新する (I31: 二重呼びで抽選の時間が 2 倍速く減っていた)
    if (player.boostTriggered) {
      player.boostTriggered = false;
      state.boosts += 1;
      audio.boost(player.boostStage); // 加速の音 (I17・段で強さが違う)
      // 加速の初速に段に合わせた火花の burst + 風の筋
      const f = new THREE.Vector3(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      fx.spark(player.pos.x - f.x * 1.2, player.pos.y + 0.4, player.pos.z - f.z * 1.2,
        DRIFT_SPARK_COLORS[Math.min(player.boostStage, 2)], 26, -f.x * 4, 1, -f.z * 4,
        0.3 + Math.min(player.boostStage, 2) * 0.05); // 段が上ほど大きい burst (I04 2 周目)
      fx.wind(player.pos.x - f.x * 1.3, player.pos.y + 0.5, player.pos.z - f.z * 1.3, -f.x, -f.z, 12);
    }
    // 加速中の風の筋 (I12): boost が続いている間、後方へ光る筋を流し続ける
    if (player.boostTime > 0) {
      const f = _tmpV.set(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      fx.wind(player.pos.x - f.x * 1.3, player.pos.y + 0.5, player.pos.z - f.z * 1.3, -f.x, -f.z, 2);
    }
    if (player.drifting && player.driftStage >= 0) {
      // 滑っている間の火花 (後輪 2 か所から・段に合わせた色・段が上ほど多く大きい・I04 2 周目)
      const st = Math.min(2, player.driftStage);
      const f = new THREE.Vector3(Math.sin(player.moveHeading), 0, Math.cos(player.moveHeading));
      const rx = f.z, rz = -f.x; // 右方向
      const color = DRIFT_SPARK_COLORS[st];
      const n = [2, 3, 4][st];
      const size = [0.3, 0.36, 0.42][st];
      for (const side of [-0.62, 0.62]) {
        fx.spark(player.pos.x - f.x * 0.8 + rx * side, player.pos.y + 0.25,
          player.pos.z - f.z * 0.8 + rz * side, color, n, -f.x * 2, 0.5, -f.z * 2, size);
      }
    }
    for (let i = 1; i < karts.length; i++) {
      const k = karts[i];
      // ゴム紐 (I29): 大きく離れたボットは少し速く・先頭は少し遅く (最後の周は競り合い)
      k.rubberMul = rubberBandMul(k, player, course, state.laps);
      k.update(dt, botInput(k, dt, karts, course), course, state.raceTime);
      k.syncMesh(dt);
    }
    // 抜かれた時の振り向き (I27): progress が追い抜かれた台に lookBackT を付ける
    // 画面の知らせ (I32): プレイヤーが抜いた/抜かれた时也に短い文を出す
    const overtakePairsNow = overtakePairs(karts, prevProgs);
    for (const p of overtakePairsNow) p.passed.lookBackT = 1.4;
    for (const p of overtakePairsNow) {
      if (p.by === player) toasts.push('good', `${kartName(p.passed)}を抜いた`, 2.0);
      else if (p.passed === player) toasts.push('bad', `${kartName(p.by)}に抜かれた`, 2.0);
    }
    for (let i = 0; i < karts.length; i++) prevProgs[i] = progressOf(karts[i]);
    kartCollisions(karts, (a, b) => {
      // ぶつかった時の粒 (I12): 1 台あたり 0.4 秒のクールダウンで連打しない
      if (a.hitT > 0 || b.hitT > 0) return;
      a.hitT = 0.4; b.hitT = 0.4;
      // ぶつかりの揺れ (I19): プレイヤーが絡んだ時だけ camera に伝える
      if (a.isPlayer || b.isPlayer) {
        chase.shake(0.35);
        toasts.push('bad', 'ぶつかった!', 1.6); // 画面の知らせ (I32)
      }
      const mx = (a.pos.x + b.pos.x) / 2, mz = (a.pos.z + b.pos.z) / 2;
      const my = (a.pos.y + b.pos.y) / 2 + 0.6;
      fx.hit(mx, my, mz, 10);
      fx.dust(mx, a.pos.y + 0.2, mz, 6, 1.2);
      const sp = soundPos(a.isPlayer || b.isPlayer ? (a.isPlayer ? a : b) : a);
      audio.collide(sp.pan, sp.vol); // 当たる音 (I17)
    });
    // 落ち・走り直しの粒と falls の数 (I14): カートのフラグを消费する
    for (const k of karts) {
      if (k.fallStarted) {
        k.fallStarted = false;
        // 落ちた瞬間: 川なら水しぶき・崖の下なら土煙
        if (k.fallKind === 'water') fx.splash(k.pos.x, 0.1, k.pos.z, 26);
        else fx.dust(k.pos.x, k.pos.y + 0.3, k.pos.z, 18, 1.6);
        const sp = soundPos(k);
        audio.fall(sp.pan, sp.vol); // 落ちた時の音 (I17)
        if (k.isPlayer) state.falls += 1;
      }
      if (k.fallImpact) {
        k.fallImpact = false;
        // 地面/水面に撞いた時: より大きな burst
        if (k.fallKind === 'water') fx.splash(k.pos.x, 0.1, k.pos.z, 40);
        else fx.dust(k.pos.x, k.pos.y + 0.1, k.pos.z, 26, 2.0);
      }
      if (k.dropLand) {
        k.dropLand = false;
        // 区切りへ上から下りた時の着地の土煙
        fx.dust(k.pos.x, k.pos.y + 0.1, k.pos.z, 10, 1.2);
      }
      if (k.hopLand) {
        k.hopLand = false;
        // 跳ねる所から着地した時の土煙 (I20)
        fx.dust(k.pos.x, k.pos.y + 0.1, k.pos.z, 6, 0.9);
      }
    }
    // 車輪の土ぼこり (I12): 速い時・草の上・ドリフト中に後輪の後ろから出す
    // I28: 粒の上限 — プレイヤーから 60m 離れているカートの土ぼこりは出さない
    // (画面の小さい部分なので見えない・ring buffer の圧迫を避ける)
    const dustFar2 = 60 * 60;
    for (const k of karts) {
      if (k.speed < 7) continue;
      const kdx = k.pos.x - player.pos.x, kdz = k.pos.z - player.pos.z;
      if (kdx * kdx + kdz * kdz > dustFar2) continue;
      const rate = Math.min(1, k.speed / 22) * (k.offRoad ? 2.0 : 1.0) * (k.drifting ? 1.5 : 1.0);
      if (Math.random() < rate * dt * 40) {
        const f = _tmpV.set(Math.sin(k.moveHeading), 0, Math.cos(k.moveHeading));
        const rx = f.z, rz = -f.x;
        const side = Math.random() < 0.5 ? -0.62 : 0.62;
        fx.dust(k.pos.x - f.x * 0.8 + rx * side, k.pos.y + 0.12,
          k.pos.z - f.z * 0.8 + rz * side,
          1 + (Math.random() < rate * 0.5 ? 1 : 0), k.offRoad ? 1.4 : 1.0);
      }
    }
    // ゴールの紙吹雪 (I12): カートがゴールした時に 1 回だけ (プレイヤーは多め)
    // I28: 粒の上限 — ボットの紙吹雪を 110 → 80 に (8 台同時ゴールでも ring buffer 1400 の半分以下)
    for (const k of karts) {
      if (k.finished && !k.confettiDone) {
        k.confettiDone = true;
        fx.confetti(k.pos.x, k.pos.y + 2.2, k.pos.z, k.isPlayer ? 200 : 80);
        if (k.isPlayer) {
          audio.goal(); // ゴールの音 (I17)
          toasts.push('good', 'ゴール!', 3.0, true); // 画面の知らせ (I32・大きな文)
        } else {
          toasts.push('info', `${kartName(k)}がゴール`, 2.2);
        }
      }
    }
    state.finished = karts.filter((k) => k.finished).length;
    if (player.finished) {
      state.resultDelay += dt;
      if (state.resultDelay > 1.5) showResult();
    }
    // HUD のバグでゲームループが止まらないようにする (回 10 の no-frames の再発防止)
    try {
      updateHud(dt);
    } catch (err) {
      console.warn('HUD 更新に失敗 (ゲームは続く)', err);
    }
    world.sunFollow(player.pos);
    // エンジン (I17): 速さで高さと強さが変わる (点検の speed は m/s)
    audio.setEngine(player.speed / (player.maxSpeed * 1.15), true);
  }
  if (state.phase !== 'race') {
    // タイトル・カウント・結果の間はエンジンを止める (ドリフトの擦れも)
    audio.setEngine(0, false);
    audio.setDrift(false, 0);
  }
  if (state.phase === 'result') {
    // ゴール後の喜び (I24): 結果の画面の間も乗り手を跳ねさせる (カメラは前のを回り込む)
    player.syncMesh(dt);
  }
  fx.update(dt);
}
frame();