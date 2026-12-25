// 風車谷ドリフト杯 - 土台 (コース 1 本・8 台・3 周)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createWorld, SKY_HORIZON } from './world.js';
import { createTrack, COURSES } from './track.js';
import { buildKart, Kart, KART_DEFS, updatePassLook, FACE_NORMAL, FACE_DIZZY } from './kart.js';
import { createUI } from './ui.js';
import { rankKarts } from './rank.js';
import { createFx } from './fx.js';
import { createItems } from './items.js';
import { disposeObject } from './dispose.js';
import { createAudio } from './audio.js';
import { createCameraRig } from './camera.js';

const canvas = document.getElementById('scene');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
// r187 で PCFSoftShadowMap は廃止 (設定すると警告が出て PCFShadowMap になる)。
// PCFShadowMap がそのままの影。柔らかくしたい時は VSMShadowMap の選択肢がある。
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
// 霧は空の地平の色 (I25: world.js の SKY_HORIZON) に合わせて、遠景が溶けるようにする
// I02: 遠端を 620→700 へ。中段の山 (≈570) が霞んで読めるようにする。
scene.fog = new THREE.Fog(SKY_HORIZON, 160, 700);

const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2000);
camera.position.set(0, 30, 90);

// 金属の映り込み (RoomEnvironment + PMREM)
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
// 環境光は弱めて、太陽と半球光で影のコントラストを出す
// I02: 0.45→0.36 (半球光も 0.55→0.44)。影が読める濃さまで下げる。
scene.environmentIntensity = 0.36;

// コース (I16): タイトルで選べる 3 本。切り替えると道と世界と道具を作り直す。
let track = createTrack(scene, 0);
let world = createWorld(scene, track);
const ui = createUI(track, {
  onPickCourse: i => {
    selectCourse(i);
    // 結果画面 (I24): コースのカードのクリックは「選んで、そのコースで再戦」
    if (state.phase === 'result') startRace();
  },
});
const fx = createFx(scene);
// 音 (I17): WebAudio で合成。最初のクリックか Enter で起こす (unlock)。
const audio = createAudio();
// カメラ (I19): 滑らかに追う・速さで画角を広げる・加速で少し引く・
// ぶつかると揺れる・ゴールでカートの前に回り込む。
const camRig = createCameraRig(camera);

// --- カート 8 台 ---
const karts = [];
const kartMeshes = [];
KART_DEFS.forEach((def, i) => {
  const mesh = buildKart(def);
  scene.add(mesh.root);
  kartMeshes.push(mesh);
  // ボットの上手さ差 (I07 で少し広げた。I29: 上限を 0.96 まで下げて、
  // 上手く走ればプレイヤーが 1 位になれるようにした)
  const skill = i === 0 ? 1.0 : 0.84 + (i - 1) * 0.02;
  const k = new Kart(def, track, i === 0, skill);
  k._grid = i; // スタート順 (I11 深化: 順位の同点割りに使う)
  karts.push(k);
});

// 当たった (I32) の知らせの言葉: 道具ごとの短い一文
const HIT_TOASTS = {
  block: 'はね返した！',
  whirl: 'つむじ風に当たった！',
  fluff: '綿毛に当たった！',
  gust: '突風に押された！',
  hay: '干し草にぶつかった！',
};

// 種の鞘と道具 (I06)。順位は「そのカート」の順位 (I18: 後ろほど強い道具は
// 各ボット自身の順位で引く。定義より後でも関数は hoist される)。
// 道具に当たったら粒を散らす (I12)。つむじ風の土・突風の風の筋も fx へ (I13)。
// プレイヤーが当たったら音も鳴らす (I17)。盾ではね返した時は金の粒とチリン (I18)。
// I06 深化 (回 39): pickup / respawn (鞘の粒) と sail (帆の風の筋) も fx へ。
function makeItems() {
  return createItems(scene, track, karts, kartMeshes, ui,
    k => rankedKarts().indexOf(k) + 1,
    (k, kind) => {
      fx.emitHit(k, kind);
      if (k.isPlayer) {
        if (kind === 'block') audio.block(); else audio.hit();
        camRig.shakeCamera(kind === 'block' ? 0.18 : 0.34); // 当たった時の揺れ (I19)
        // 当たった (はね返した) の知らせ (I32)
        ui.toast(HIT_TOASTS[kind] || '当たった！');
      }
    },
    (kind, x, y, z, dt, k) => {
      if (kind === 'vortex') fx.emitVortex(x, y, z, dt);
      else if (kind === 'gust') fx.emitGust(x, y, z, dt);
      else if (kind === 'pickup') fx.emitPickup(x, y, z);
      else if (kind === 'respawn') fx.emitPickup(x, y, z, 8);
      else if (kind === 'sail') fx.emitSailWind(k, dt);
    });
}
let items = makeItems();

// 紙吹雪・粒のピクセル換算 (gl_PointSize はデバイスピクセルで動く)
function setFxScale() {
  const px = renderer.domElement.height /
    (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)));
  fx.setScale(px);
  world.setScale(px); // 鳥の群れの gl_PointSize も同じ換算 (I25)
}
setFxScale();
camRig.setOnFov(setFxScale); // 画角が変わっても粒のピクセル換算を合わせる (I19)

function gridReset() {
  karts.forEach((k, i) => {
    const row = Math.floor(i / 2);
    const col = i % 2;
    // 門のすぐ先から。1 周目はラインを 1 回またぐだけで数え終わる。
    const s = 1.5 + row * 2.5;
    const lateral = col === 0 ? -2.2 : 2.2;
    k.reset(s, lateral);
    const m = kartMeshes[i];
    m.root.visible = true;
    k._finFx = false; // 紙吹雪はゴール時に 1 回だけ
    k._fallFx = false; // 落ちた時の土煙も 1 回だけ
  });
  // 結果画面の乗り手の動き (I24) をリセットする (再戦では中立の姿勢から)
  for (const m of kartMeshes) {
    if (m._mood) { m._mood.y = 0; m._mood.x = 0; m._mood.headX = 0; }
    m.rider.rotation.x = -0.02;
    m.head.rotation.x = 0;
  }
}
gridReset();

// --- 状態 ---
const state = {
  phase: 'title',       // title | countdown | race | result
  courseSel: 0,         // 選んでいるコース (0〜2・1 本目が既定)
  raceTimeMs: 0,
  cdTimer: 0,
  goTimer: 0,
  titleAngle: 0,
  itemsUsed: 0,
  prevItem: null,       // 道具の拾音を拾うための前コマの道具名 (I17)
  launchPress: null,    // 始まりの加速 (I23): カウント中にアクセルを
                        // 最初に押したタイミング ('early' | 'ok' | null)
  resultT: 0,           // 結果画面の時間 (I24: 乗り手の動きのアニメ用)
};

// タイトル画面のカメラ: コースの上をゆっくり回るための中心と半径 (I16)
function courseOrbit(tr) {
  const n = tr.samples.length;
  let cx = 0, cz = 0, maxY = 0;
  for (const s of tr.samples) {
    cx += s.p.x; cz += s.p.z;
    if (s.p.y > maxY) maxY = s.p.y;
  }
  cx /= n; cz /= n;
  let r = 0;
  for (const s of tr.samples) {
    r = Math.max(r, Math.hypot(s.p.x - cx, s.p.z - cz));
  }
  return { cx, cz, r: r + 45, h: maxY + 45 };
}
let orbit = courseOrbit(track);

// --- コースの切り替え (I16): 古い世界を片付けて作り直す ---
function buildCourse(idx) {
  idx = ((idx % 3) + 3) % 3;
  if (items) items.dispose();
  if (world) world.dispose();
  if (track) disposeObject(track.group);
  track = createTrack(scene, idx);
  world = createWorld(scene, track);
  ui.setTrack(track);
  items = makeItems();
  for (const k of karts) k.track = track; // カートは新しいコースを走る
  gridReset();
  state.courseSel = idx;
  ui.setSelected(idx);
  orbit = courseOrbit(track);
}

function selectCourse(idx) {
  idx = ((idx % 3) + 3) % 3;
  if (idx === state.courseSel) return;
  buildCourse(idx);
}

// --- 入力 ---
const keys = new Set();
window.addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  audio.unlock(); // 最初のキーで AudioContext を起こす (I17)
  keys.add(e.code);
  // 始まりの加速 (I23): カウント中に最初にアクセルを押したタイミングを記録する。
  // 「1」の間 (cdTimer <= 1) なら成功、それより早ければ空回り。
  if (state.phase === 'countdown' && state.launchPress === null &&
      (e.code === 'KeyW' || e.code === 'ArrowUp')) {
    state.launchPress = state.cdTimer > 1.0 ? 'early' : 'ok';
  }
  // タイトル画面では ← → (または A D・1 2 3) でコースを選ぶ (I16)
  if (state.phase === 'title') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { selectCourse(state.courseSel - 1); return; }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { selectCourse(state.courseSel + 1); return; }
    if (e.code === 'Digit1' || e.code === 'Numpad1') { selectCourse(0); return; }
    if (e.code === 'Digit2' || e.code === 'Numpad2') { selectCourse(1); return; }
    if (e.code === 'Digit3' || e.code === 'Numpad3') { selectCourse(2); return; }
  }
  // 結果画面 (I24): ← → (または A D・1 2 3) で別のコースを選び、
  // Enter かクリック (またはカードのクリック) でそのコースでもう一度
  if (state.phase === 'result') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { selectCourse(state.courseSel - 1); return; }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { selectCourse(state.courseSel + 1); return; }
    if (e.code === 'Digit1' || e.code === 'Numpad1') { selectCourse(0); return; }
    if (e.code === 'Digit2' || e.code === 'Numpad2') { selectCourse(1); return; }
    if (e.code === 'Digit3' || e.code === 'Numpad3') { selectCourse(2); return; }
  }
  if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') onConfirm();
  if (e.code === 'KeyE' && state.phase === 'race') {
    const itemName = karts[0].item ? karts[0].item.name : null;
    if (items.use(karts[0])) {
      state.itemsUsed++; audio.itemUse(); // E で道具を使う (I17)
      if (itemName) ui.toast(`使った: ${itemName}`); // 使った知らせ (I32)
    }
  }
  // R で自分から走り直す (I14)。知らせは落ちた時と同じ場所で出す
  if (e.code === 'KeyR' && state.phase === 'race' && !karts[0].finished) {
    karts[0].restart();
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
window.addEventListener('pointerdown', e => {
  // コースのカードのクリックは「選ぶだけ」で、スタートにはしない (I16)。
  // (ui.js のカードでも stopPropagation しているが、二重の安全)
  if (state.phase === 'title' && e.target && e.target.closest &&
      e.target.closest('.course-card')) return;
  audio.unlock(); // 最初のクリックで AudioContext を起こす (I17)
  onConfirm();
});

function onConfirm() {
  if (state.phase === 'title' || state.phase === 'result') startRace();
}

function startRace() {
  gridReset();
  items.reset();
  state.raceTimeMs = 0;
  state.itemsUsed = 0;
  state.lastLap = 1;
  state.cdTimer = 3.0;
  state.phase = 'countdown';
  state.prevItem = null;
  state.launchPress = null;
  state.resultT = 0; // 結果画面の動き (I24) を次用にリセット
  // ボットの発進計画 (I23): 時々成功する (上手いほど成功しやすい)。
  // 'ok' は「1」の間、'fail' は「3」「2」の間に押す計画。
  for (let i = 1; i < karts.length; i++) {
    const k = karts[i];
    const p = 0.3 + 0.45 * k.skill;
    const r = Math.random();
    k._launchPlan = r < p ? 'ok' : (r < p + (1 - p) * 0.5 ? 'fail' : null);
  }
  ui.setPhase('countdown');
  ui.countdown(3);
  audio.countTick(3); // カウントの音 (I17)
}

// --- 順位 ---
// 並べ方は js/rank.js (I11 深化で独立させた): ゴール済み → finishTime 順・
// 未ゴール → progress 順・同点はスタート順 (_grid) で割る。
function rankedKarts() {
  return rankKarts(karts);
}

function playerRank() {
  return rankedKarts().indexOf(karts[0]) + 1;
}

// --- メッシュ更新 ---
function syncKartMesh(i, dt) {
  const k = karts[i], m = kartMeshes[i];
  m.root.position.copy(k.pos);
  m.root.position.y += k.dropY; // 落ち直しは少し上から下ろす (I14)
  m.root.rotation.y = k.yaw;
  m.bodyGroup.rotation.z = -k.steer * 0.10 - k.latVel * 0.015;
  // 坂の傾きに合わせて車体を傾ける (上りなら鼻が上を向く) + 加速時の前傾。
  // 平滑値 (gradeSm) を使うので、坂の切り替わりがなめらか (I03)。
  // ブレーキを踏むと鼻が沈む (I05・回 38: 荷重が前へ寄る手応え)
  const pitch = -Math.atan(k.gradeSm || 0) * 0.85 + (k.braking ? 0.035 : 0);
  m.bodyGroup.rotation.x = pitch + (k.speed > 0.5 ? -0.02 : 0.02);
  const spin = k.speed * dt / 0.28;
  for (const w of m.wheels) {
    w.mesh.rotation.x += spin;
    if (w.front) w.pivot.rotation.y = k.steer * 0.35;
  }
  // 乗り手: 腰を pivot に内側へ傾き、顔は曲がる方へ向く。ハンドルも切る。
  m.rider.rotation.z = k.steer * 0.28 - k.latVel * 0.02;
  // 加速中は前傾・ブレーキ中は体を前に倒す (I05・回 38)
  m.rider.rotation.x = k.boostTimer > 0 ? -0.12 : (k.braking ? 0.05 : -0.02);
  // 道具を使う時の手振り (I27): 右腕を上げて小さく振る (players にもボットにも効く)
  if (m.armRPivot) {
    if (k.gestureTimer > 0) {
      k.gestureTimer -= dt;
      const p = 1 - Math.max(0, k.gestureTimer) / 0.9; // 0..1
      const e = Math.sin(Math.PI * Math.min(1, p * 1.2)); // 上げてから下ろす
      m.armRPivot.rotation.x = -2.0 * e;
      m.armRPivot.rotation.z = Math.sin(p * Math.PI * 7) * 0.35 * e; // 手を振る
    } else {
      m.armRPivot.rotation.x = 0;
      m.armRPivot.rotation.z = 0;
    }
  }
  // 抜いた時の振り向き (I27) + つむじ風に当たった時のめまい (I27)
  let headY = -k.steer * 0.4;
  if (k._lookBack > 0) {
    k._lookBack -= dt;
    const u = 1 - Math.max(0, k._lookBack) / 1.1; // 0..1
    headY += k._lookSide * 2.1 * Math.sin(Math.PI * u); // 振り返ってから元へ
  }
  m.head.rotation.y = headY;
  const dizzy = k.spinTimer > 0;
  if (m.face && dizzy !== m._dizzy) {
    m._dizzy = dizzy;
    m.face.material.map = dizzy ? FACE_DIZZY : FACE_NORMAL;
  }
  m.head.rotation.z = dizzy ? Math.sin(state.raceTimeMs * 0.014) * 0.15 : 0; // めまいで首をグラグラ
  m.sw.rotation.z = k.steer * 1.1;
  m.root.visible = k.fallTimer <= 0;
}

// --- 結果画面 (I24): 順位に合わせた乗り手の動き (喜ぶ・がっかり) ---
// 1 位は跳ねて腕を上げて上を向く (体を後ろに反らす)、2〜3 位は小さな弾み、
// 4 位以下は前かがみで頭を垂れる。syncKartMesh の後に上書きする。
function updateRiderMood(dt) {
  state.resultT += dt;
  const t = state.resultT;
  const ranked = rankedKarts();
  for (let i = 0; i < karts.length; i++) {
    const k = karts[i], m = kartMeshes[i];
    if (!m._mood) {
      m._mood = { y: 0, x: 0, headX: 0 };
      m._riderBaseY = m.rider.position.y;
    }
    const rank = ranked.indexOf(k) + 1;
    let ty = 0, tx = 0, hx = 0;
    if (rank === 1) {            // 優勝: 跳ねる・体を反らして腕を上げる・上を向く
      ty = Math.abs(Math.sin(t * 6.5)) * 0.22;
      tx = -0.16;
      hx = -0.18;
    } else if (rank <= 3) {      // 2〜3 位: 小さな弾み (喜ぶ)
      ty = Math.abs(Math.sin(t * 4.5 + i)) * 0.10;
      tx = -0.06;
      hx = -0.06;
    } else {                     // 4 位以下: 前かがみ・頭を垂れる (がっかり)
      tx = 0.30;
      hx = 0.38;
    }
    const f = Math.min(1, dt * 6); // 姿勢はなめらかに寄せる
    m._mood.y += (ty - m._mood.y) * f;
    m._mood.x += (tx - m._mood.x) * f;
    m._mood.headX += (hx - m._mood.headX) * f;
    m.rider.position.y = m._riderBaseY + m._mood.y;
    m.rider.rotation.x = -0.02 + m._mood.x;
    m.head.rotation.x = m._mood.headX;
  }
}

// --- カメラ ---
const titlePos = new THREE.Vector3(0, 30, 90);
const titleLook = new THREE.Vector3();
function updateCamera(dt) {
  if (state.phase === 'title') {
    // コースの上をゆっくり回る (I16): 選んでいるコースの真ん中と大きさを見る
    state.titleAngle += dt * 0.10;
    const o = orbit;
    titlePos.set(o.cx + Math.cos(state.titleAngle) * o.r, o.h, o.cz + Math.sin(state.titleAngle) * o.r);
    titleLook.set(o.cx, 4, o.cz);
    camera.position.lerp(titlePos, 1 - Math.exp(-dt * 3));
    camera.lookAt(titleLook);
    return;
  }
  // 遊ぶ・カウント・ゴールのカメラは camera.js の rig が動かす (I19)
  camRig.update(dt, karts[0], state.phase);
}

// --- メインループ ---
let last = performance.now();
let hudAccum = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.05) dt = 0.05;

  const p = karts[0];

  if (state.phase === 'countdown') {
    state.cdTimer -= dt;
    const n = Math.ceil(state.cdTimer);
    if (n !== state.cdShown) {
      state.cdShown = n;
      ui.countdown(Math.max(0, n));
      if (n >= 1) audio.countTick(n); // 3・2・1 の音 (I17)
    }
    // ボットは計画のタイミングでアクセルを「押す」 (I23)
    for (let i = 1; i < karts.length; i++) {
      const k = karts[i];
      if (k._launchPlan === 'ok' && state.cdTimer <= 1.0) k.armLaunch('ok');
      else if (k._launchPlan === 'fail' && state.cdTimer <= 2.0) k.armLaunch('fail');
    }
    if (state.cdTimer <= 0) {
      // 始まりの加速 (I23): プレイヤーはカウント中の記録から、
      // ボットは自分の計画から決める
      if (state.launchPress === 'early') karts[0].armLaunch('fail');
      else if (state.launchPress === 'ok') karts[0].armLaunch('ok');
      for (const k of karts) k.applyLaunch();
      state.phase = 'race';
      ui.setPhase('race');
      // GO! と発進の結果を 1 本の知らせにまとめる (message は上書きされるため)
      const launchMsg = karts[0].boostTimer > 0 ? 'GO! いい発進！'
        : (karts[0].wheelspinTimer > 0 ? 'GO! 空回り…' : 'GO!');
      ui.message(launchMsg, 1.2);
      audio.go(); // GO! の音 (I17)
    }
    audio.setEngine(0, 0, true); // カウントはアイドリングの音 (I17)
    audio.setDrift(0);
    for (let i = 0; i < karts.length; i++) syncKartMesh(i, dt);
  } else if (state.phase === 'race') {
    state.raceTimeMs += dt * 1000;
    // プレイヤー入力
    const input = {
      accel: keys.has('KeyW') || keys.has('ArrowUp'),
      brake: keys.has('KeyS') || keys.has('ArrowDown'),
      steer: (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0),
      drift: keys.has('ShiftLeft') || keys.has('ShiftRight'),
    };
    p.update(dt, input, state.raceTimeMs);
    for (let i = 1; i < karts.length; i++) {
      karts[i].update(dt, karts[i].aiInput(dt, state.raceTimeMs / 1000, karts), state.raceTimeMs);
    }
    updatePassLook(karts, track); // 抜いた時の振り向き (I27)
    // 区切りをまたいだ (I11 深化): 順位の刻みが聴こえる小さな音
    if (p.cpJust) { p.cpJust = false; audio.cpTick(); }
    // 抜いた / 抜かれた の知らせ (I32): プレイヤーのフラグだけ consume する
    if (p._passJust) { p._passJust = false; ui.toast('抜いた！'); }
    if (p._passedJust) { p._passedJust = false; ui.toast('抜かれた…'); }
    for (const k of karts) { k._passJust = false; k._passedJust = false; }
    for (let i = 0; i < karts.length; i++) syncKartMesh(i, dt);

    // エンジンとドリフトの擦れ (I17): 速さとアクセルで高さ・強さが変わる
    audio.setEngine(p.speed, input.accel ? 1 : (input.brake ? 0.3 : 0), true);
    audio.setDrift(p.drifting ? Math.min(1, 0.35 + p.speed / 30) : 0);

    // ドリフトの火花と加速の風 (プレイヤーのみ)
    if (p.drifting) fx.emitDrift(p, dt);
    if (p.driftStageJust) { p.driftStageJust = false; fx.emitStageUp(p); } // 段が上がった時の閃光 (I04)
    if (p.boostTimer > 0) fx.emitBoost(p, dt);
    if (p.boostJustGranted) {
      p.boostJustGranted = false;
      audio.boost(); // 加速の音 (I17)
      if (p.boostStage >= 2) {
        ui.message(p.boostStage === 3 ? 'いいドリフト！' : 'ドリフト加速！', 0.8);
      }
    }

    // 草のガタつき (I03): 路肩の外を速く走ると、カメラが小さく揺れる
    if (p.fallTimer <= 0 && p.offroad && p.speed > 5) {
      camRig.shakeCamera(0.04 + p.speed * 0.0015);
    }

    // 種の鞘と道具 (拾う・効く・ボットが使う)
    items.update(dt);
    // 鞘を拾った時の音と知らせ (I17・I32): 道具が null から変わったコマだけ
    if (p.item && !state.prevItem) {
      audio.pickup();
      ui.toast(`拾った: ${p.item.name}`);
    }
    state.prevItem = p.item ? p.item.name : null;

    // 車輪の土ぼこり (I12): 草の上やドリフト中に後輪から舞う。
    // 空回り (I23) の間も後輪から舞う (速さが低くても)
    for (let i = 0; i < karts.length; i++) {
      const k = karts[i];
      if (k.fallTimer <= 0 &&
          (k.wheelspinTimer > 0 || (k.speed > 2 && (k.offroad || k.drifting)))) {
        fx.emitDust(k, dt);
      }
    }

    // ゴールの紙吹雪 (I12): プレイヤーは門の上から大、ボットは自分の上から小
    if (p.finished && !p._finFx) {
      p._finFx = true;
      fx.emitConfetti(track.start.p, 240);
    }
    for (let i = 1; i < karts.length; i++) {
      const k = karts[i];
      if (k.finished && !k._finFx) {
        k._finFx = true;
        fx.emitConfetti(k.pos, 80);
      }
    }

    // 落ちた時の粒 (I12・I14): 落ちる境界を越えた地点から。
    // 川の上なら水しぶき、それ以外 (崖・草) は土煙。
    for (const k of karts) {
      if (k.fallTimer > 0 && !k._fallFx) {
        k._fallFx = true;
        if (k.isPlayer) camRig.shakeCamera(0.5); // 落ちた時の揺れ (I19)
        const fp = k._fallPos || k.pos;
        if (k._fallWater) {
          fx.emitSplash(fp.x, fp.y + 0.1, fp.z);
          if (k.isPlayer) audio.splash(); // 川への水しぶきの音 (I17)
        } else {
          fx.emitBurst(fp.x, fp.y + 0.3, fp.z, [0.45, 0.33, 0.22], 24, 2.6,
            { life: 0.6, size: 0.5, grow: 1.6, alpha: 0.4, grav: 2.0, drag: 2.0 });
        }
      } else if (k.fallTimer <= 0 && k._fallFx) {
        k._fallFx = false;
      }
    }
    // 落ちた (崖・草) のは土煙のどしん (I17)
    if (p.fallTimer > 0 && p._fallWater === false && !p._fallSfx) {
      p._fallSfx = true;
      audio.thud(0.9);
    } else if (p.fallTimer <= 0) {
      p._fallSfx = false;
    }

    // 落ち直しの着地 (I14): 少し上から下ろして着地した時に土煙
    for (const k of karts) {
      if (k._landed) {
        k._landed = false;
        if (k.isPlayer) { audio.thud(0.5); camRig.shakeCamera(0.16); } // 着地の音と小さな揺れ (I17・I19)
        fx.emitBurst(k.pos.x, k.pos.y + 0.1, k.pos.z, [0.45, 0.33, 0.22], 10, 1.5,
          { life: 0.45, size: 0.4, grow: 1.4, alpha: 0.35, grav: 2.5, drag: 2.2 });
      }
    }

    // 周が変わった時の知らせ (最後の周は特に)
    if (p.lap !== state.lastLap) {
      state.lastLap = p.lap;
      if (p.lap === 3) { ui.message('最後の周！', 2.2); audio.lapFinal(); } // 最後の周の音 (I17)
      else if (p.lap === 2) ui.message('2 周目', 1.4);
    }

    // 落ちた時の知らせ (I14: 川と R での走り直しを区別する)
    if (p.fallTimer > 1.9 && !p._fallShown) {
      p._fallShown = true;
      ui.message(p._restart ? '走り直し' : (p._fallWater ? '川に落ちた！' : 'おとした！'), 1.8);
    }
    if (p.fallTimer <= 0) p._fallShown = false;

    // ゴール → 結果
    if (p.finished) {
      camRig.beginGoalOrbit(p); // ゴールでカートの前に回り込む (I19)
      ui.toast(`ゴール！ ${playerRank()} 位`); // ゴールの知らせ (I32・結果画面の上にも残る)
      state.phase = 'result';
      ui.setPhase('result');
      // 結果の画面 (I11 深化): 未ゴールの台は推定時間を出すので、
      // 経過時間とコースの長さも渡す
      ui.results(rankedKarts(), {
        courseName: COURSES[state.courseSel].name,
        raceTimeMs: state.raceTimeMs,
        trackLength: track.length,
      });
      audio.goal(); // ゴールの音 (I17)
      audio.setEngine(0, 0, false);
      audio.setDrift(0);
    }

    // HUD (毎フレームでよいが、時間表示の更新を少し間引く)
    hudAccum += dt;
    if (hudAccum > 0.1) {
      hudAccum = 0;
      ui.hud({
        lap: p.lap, position: playerRank(), timeMs: state.raceTimeMs,
        speed: p.speed, item: p.item ? p.item.name : null,
        driftStage: p.driftStage, // ドリフトの段のランプ (I04)
        // 効いている時間の道具 (I09): 帆 3 秒・盾 6 秒の残りを道具枠に出す
        effect: p.sailTimer > 0 ? { kind: 'sail', t: p.sailTimer, tMax: 3 }
          : p.shieldTimer > 0 ? { kind: 'shield', t: p.shieldTimer, tMax: 6 }
          : null,
        progress: p.progress, // ミニマップの「走った所の弧」 (I09)
      }, karts);
    }
  } else {
    // title / result: カートは置いたまま。エンジンは静かに (I17)
    audio.setEngine(0, 0, false);
    audio.setDrift(0);
    for (let i = 0; i < karts.length; i++) syncKartMesh(i, dt);
    if (state.phase === 'result') updateRiderMood(dt); // 順位に合わせた乗り手の動き (I24)
  }

  ui.tick(dt);
  fx.update(dt);
  world.update(dt, state.phase === 'race' || state.phase === 'countdown' ? p.pos : new THREE.Vector3(0, 0, 0));
  updateCamera(dt);
  composer.render();
}

// --- 後処理 ---
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
// 閾値 2.2 (線形 HDR の輝度) で、光るのは太陽の光輪・火花・加速の光・種の鞘だけ。
// 昼の白い面 (縁石・風車) は線形値 ≈2.0 なので光らない。
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.35, 0.5, 2.2);
composer.addPass(bloom);
// SMAA は linear-srgb で動くので OutputPass の前に置く (FXAA とは逆)
const smaa = new SMAAPass();
smaa.setSize(window.innerWidth, window.innerHeight);
composer.addPass(smaa);
composer.addPass(new OutputPass());

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  smaa.setSize(window.innerWidth, window.innerHeight);
  setFxScale();
});

ui.setPhase('title');

// --- 点検用の口 ---
// どの値も RULES とおりの型で返す (数値は有限数・drifting は真偽値)。
const finite = v => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
window.__game = {
  renderer, scene, camera,
  getState() {
    const p = karts[0];
    return {
      phase: state.phase,
      course: state.courseSel + 1,
      lap: p.lap | 0,
      laps: 3,
      position: (state.phase === 'race' || state.phase === 'result' ? playerRank() : 1) | 0,
      racers: 8,
      finished: karts.filter(k => k.finished).length | 0,
      timeMs: finite(state.raceTimeMs),
      speed: finite(p.speed),
      item: p.item ? p.item.name : null,
      itemsUsed: state.itemsUsed | 0,
      drifting: !!p.drifting,
      boosts: finite(p.boosts) | 0,
      falls: p.falls | 0,
      playerPos: { x: finite(p.pos.x), y: finite(p.pos.y), z: finite(p.pos.z) },
    };
  },
};

requestAnimationFrame(frame);