// main.js — 風車谷ドリフト杯 (土台: コース1本・8台・3周・タイトル/カウント/結果)
import * as THREE from 'three';
import { buildWorld, HALF_WIDTH } from './track.js';
import { createPostFX } from './postfx.js';
import { createSoftParticles } from './fx.js';
import { buildKart } from './kart.js';
import { createPhysics, driftTier, FALL_DELAY } from './physics.js';
import { createProgressSystem } from './progress.js';
import { createItemSystem, pickItem, canUseItem, ITEM_IDS, ITEM_NAMES } from './items.js';
import { computeCurvature, createBotAI } from './bot.js';
import { drawMinimap, drawSpeedGauge } from './hud.js';
import { createAudio } from './audio.js';
import { createChaseCamera } from './camera.js';

// --- 8 台のOffsetTable (NOTES.md の設計どおり) ---
const ROSTER = [
  { name: 'あなた', color: 0xE9A63B, hat: 3, skill: 1.0 },
  { name: 'しお', color: 0x4E8FA6, hat: 0, skill: 0.95 },
  { name: 'こめ', color: 0xB0603F, hat: 1, skill: 0.90 },
  { name: 'はな', color: 0x6B8F4E, hat: 2, skill: 0.86 },
  { name: 'かぜ', color: 0xF2C063, hat: 4, skill: 0.93 },
  { name: 'すな', color: 0x3A3F44, hat: 0, skill: 0.88 },
  { name: 'くも', color: 0x3B6E80, hat: 3, skill: 0.97 },
  { name: 'たけ', color: 0x8C4A30, hat: 2, skill: 0.84 },
];
const LAPS = 3;

// --- renderer / scene ---
const canvas = document.getElementById('scene');
// antialias は canvas の MSAA 用。描画は全部 composer 経由なのでここでは使わない
// (シーンの AA は postfx.js の composer バッファの MSAA が担当する)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 2000);

const world = buildWorld(scene);
const N = world.N;
const samples = world.samples;
const tangents = world.tangents;
const segLen = world.curve.getLength() / N;

// 符号付き曲率 (bot.js のレーシングラインが読む。+ = 左カーブ)
const curv = computeCurvature(tangents, N, segLen);

// 後処理 (RenderPass → UnrealBloomPass → OutputPass → FXAA・postfx.js)
const { composer } = createPostFX(renderer, scene, camera, window.innerWidth, window.innerHeight);

// やわらかな粒 (土ぼこり・紙吹雪・衝突の埃) — fx.js の Points 1 つにまとめる
// (加算合成の火花 sparks とは別に、通常合成の粒用。draw call +1)
const soft = createSoftParticles(scene, { max: 800 });
soft.setViewport(renderer.domElement.height);

// --- 音 (audio.js: WebAudio 合成。最初のクリックか Enter で始まる) ---
const audio = createAudio();

// --- カートたち ---
const GRID_ORDER = [1, 2, 3, 4, 5, 6, 7, 0]; // スタート順 (プレイヤーは最後尾)
const karts = [];
{
  ROSTER.forEach((r, ri) => {
    const mesh = buildKart(r.color, r.hat);
    mesh.rotation.order = 'YXZ'; // yaw の後に pitch が効くように (起伏への傾き)
    scene.add(mesh);
    const slot = GRID_ORDER.indexOf(ri);
    karts.push({
      id: ri, name: r.name, color: r.color, skill: r.skill, isPlayer: ri === 0,
      slot,
      mesh, parts: mesh.userData.parts,
      pos: new THREE.Vector3(), heading: 0, moveAngle: 0, speed: 0,
      idx: 0, s: 0, cpPassed: -1, cp: 0, cpFrac: 0, lap: 1, finished: false, finishTime: 0,
      steerVis: 0, drifting: false, pitch: 0, vibPhase: 0,
      driftTime: 0, boostTime: 0,
      // 道具・効果の状態 (items.js / physics.js が読む)
      item: null, itemPending: false, itemDelay: 0,
      sailTime: 0, slowTime: 0, spinTime: 0, shieldTime: 0,
      wanderPhase: Math.random() * 10,
      baseLane: (slot % 2 ? 1 : -1) * 2.0, laneOffset: (slot % 2 ? 1 : -1) * 2.0,
      prefSide: slot % 2 ? 1 : -1, // 抜ける時の好みの側
      // 上手さごとの差 (bot.js が読む): 切り込みの深さ・ぶれ・道具の考え方の速さ
      lineSkill: THREE.MathUtils.clamp(0.45 + (r.skill - 0.8) * 4, 0.5, 1.05),
      wanderAmp: 0.05 + (1 - r.skill) * 0.5,
      overtakeT: 0, overtakeLat: 0, bumpT: 0,
      itemHold: 0, itemThink: 0, thinkGap: 0.4, maxHold: 7,
      // 落ちた後の状態 (回 15): fallT = 走り直しまでの残り秒数 / dropPending = 着地埃の予約
      fallT: 0, dropPending: false,
    });
  });
}

function placeOnGrid() {
  for (const k of karts) {
    const slot = k.slot;
    const back = 0.006 + slot * 0.0035; // ゴールラインより後ろ
    const u = (1 - back) % 1;
    const i = Math.round(u * N) % N;
    const p = samples[i];
    const t = tangents[i];
    const side = new THREE.Vector3(-t.z, 0, t.x);
    k.pos.set(p.x + side.x * k.laneOffset, p.y, p.z + side.z * k.laneOffset);
    k.heading = k.moveAngle = Math.atan2(t.x, t.z);
    k.speed = 0;
    k.idx = i;
    progress.resetKart(k, back); // 区切り・周・ゴールの状態をリセット
    k.steerVis = 0;
    k.drifting = false;
    k.pitch = 0;
    k.driftTime = 0;
    k.boostTime = 0;
    k.item = null;
    k.itemPending = false;
    k.itemDelay = 0;
    k.sailTime = 0;
    k.slowTime = 0;
    k.spinTime = 0;
    k.shieldTime = 0;
    k.laneOffset = k.baseLane;
    k.overtakeT = 0;
    k.overtakeLat = 0;
    k.bumpT = 0;
    k.itemHold = 0;
    k.itemThink = 0;
    k.fallT = 0;
    k.dropPending = false;
    k.mesh.visible = true;
    k.mesh.rotation.z = 0;
    syncMesh(k, 0);
  }
}

// --- 入力 ---
const keys = new Set();
window.addEventListener('keydown', (e) => {
  audio.unlock(); // 最初の Enter (や他のキー) で音を始める (ART の決まり)
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
  if (e.key === 'Enter') advance();
  if ((e.key === 'e' || e.key === 'E') && !e.repeat) usePlayerItem();
  if ((e.key === 'r' || e.key === 'R') && !e.repeat) playerRespawn(); // 自分からの走り直し
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
});
window.addEventListener('pointerdown', () => { audio.unlock(); advance(); });
// 窓からフォーカスが終わると keyup が来ない。押したままのキーを消して
// アクセルやドリフトが固まらないようにする (安定のため)。
window.addEventListener('blur', () => keys.clear());

function advance() {
  if (game.phase === 'title' || game.phase === 'result') startRace();
}

// --- ゲームの状態 ---
const game = {
  phase: 'title', // title | countdown | race | result
  course: 1,
  raceTime: 0,
  countT: 0,
  falls: 0,
  boosts: 0,
  itemsUsed: 0,
  item: null,
  roulette: null, // { t, result } — 拾った直後の HUD の抽選 (1 秒ほど回ってから決まる)
  itemSettle: 0,  // 決まった直後のポップアニメ (秒)
  finalLapT: 0,   // 「最後の周!」の表示残り秒数
  finalLapShown: false, // このレースで既に見せたか
};

// ドリフトの擦れ音の切り替え用 (前回フレームの滑り状態)
let prevPlayerDrift = false;

const el = {
  hud: document.getElementById('hud'),
  lap: document.getElementById('hud-lap'),
  posNum: document.getElementById('hud-pos-num'),
  time: document.getElementById('hud-time'),
  speedNum: document.getElementById('hud-speed-num'),
  itemName: document.getElementById('hud-item-name'),
  countdown: document.getElementById('countdown'),
  title: document.getElementById('title'),
  result: document.getElementById('result'),
  resultList: document.getElementById('result-list'),
  resultRank: document.getElementById('result-rank'),
  minimap: document.getElementById('minimap'),
  finalLap: document.getElementById('final-lap'),
};
const mmCtx = el.minimap.getContext('2d');

function startRace() {
  const fromResult = game.phase === 'result';
  placeOnGrid();
  if (fromResult) chaseCam.snapBehind(karts[0]); // 回り込み中なら真後ろへ戻す
  audio.beginRace(); // 前のレースの擦れやエンジンの残響を止める
  prevPlayerDrift = false;
  game.phase = 'countdown';
  game.countT = 3.6;
  game.raceTime = 0;
  game.falls = 0;
  game.boosts = 0;
  game.itemsUsed = 0;
  game.item = null;
  game.roulette = null;
  game.itemSettle = 0;
  game.finalLapT = 0;
  game.finalLapShown = false;
  el.finalLap.classList.add('hidden');
  items.reset();
  clearSparks();
  soft.clear();
  el.title.classList.add('hidden');
  el.result.classList.add('hidden');
  el.hud.classList.remove('hidden');
  el.countdown.classList.remove('hidden');
}

function finishRace() {
  game.phase = 'result';
  audio.driftStop(); // ゴールのコマに滑っていても擦れは止める
  renderResults();
  el.result.classList.remove('hidden');
  el.hud.classList.add('hidden');
  el.finalLap.classList.add('hidden');
}

// まだゴールしていないカートのゴール予想時間 (ms)。走っている速さと残りの道のりから。
function estimateFinishMs(k) {
  const remaining = (LAPS * progress.count - k.s) * progress.zoneLen; // 残りの道のり (m)
  const v = Math.max(Math.abs(k.speed), 10); // 予想は最低 10 m/s で走るものとして
  return game.raceTime + (remaining / v) * 1000;
}

// 結果の画面: 8 台の順位と時間。ゴール前の車は予想時間 (≈) で、走り終えると
// 実際の時間に変わる (結果の間もボットは走り続けるので、毎コマ作り直す)。
function renderResults() {
  const ranked = progress.rankKarts(karts);
  const playerRank = ranked.indexOf(karts[0]) + 1;
  el.resultRank.textContent = `あなたは ${playerRank} 位`;
  el.resultList.innerHTML = '';
  ranked.forEach((k, i) => {
    const li = document.createElement('li');
    if (k.isPlayer) li.className = 'me';
    const time = k.finished ? formatTime(k.finishTime) : `≈ ${formatTime(estimateFinishMs(k))}`;
    li.innerHTML =
      `<span>${i + 1}</span>` +
      `<span class="chip" style="background:#${k.color.toString(16).padStart(6, '0')}"></span>` +
      `<span>${k.name}</span><span>${time}</span>`;
    el.resultList.appendChild(li);
  });
}

function formatTime(ms) {
  const m = Math.floor(ms / 60000);
  const s = Math.floor((ms % 60000) / 1000);
  const t = Math.floor(ms % 1000);
  return `${m}:${String(s).padStart(2, '0')}.${String(t).padStart(3, '0')}`;
}

// --- 順位 (progress.js: 区切り地点 24 か所・周・次の区切りまでの距離) ---
const progress = createProgressSystem({ N, laps: LAPS, trackLen: segLen * N });

// --- 物理 (physics.js の共通ステップ。順位は progress が数える) ---
const physics = createPhysics({ samples, tangents, segLen, N, laps: LAPS, progress });

// --- 種の鞘と道具 (items.js) ---
const items = createItemSystem({
  scene, samples, tangents, N, HALF_WIDTH,
  onPickup(k) {
    const rank = progress.rankKarts(karts).indexOf(k) + 1;
    const id = pickItem(rank);
    if (k.isPlayer) {
      audio.pickup(); // 鞘を拾う
      // プレイヤーは HUD の枠で道具が回ってから決まる
      k.itemPending = true;
      game.roulette = { t: 1.1, result: id };
      iconSpin = 0;
      iconIdx = (Math.random() * ITEM_IDS.length) | 0;
    } else {
      k.item = id;
      // ボットは場面を見てから使う (上手いほど早めに判断する。溜め込みはしない)
      k.itemHold = 0;
      k.itemThink = 0.4 + Math.random() * 0.5;
      k.thinkGap = 0.55 - (k.skill - 0.8) * 1.5;
      k.maxHold = 3.5 + k.skill * 4;
    }
  },
  onBlocked(k, kind) {
    // 風見の盾ではね返した — 白い粒を散らす + 金属の音 (プレイヤーの時のみ)
    if (k.isPlayer) audio.blocked();
    for (let j = 0; j < 14; j++) {
      emitSpark(
        k.pos.x + (Math.random() - 0.5) * 1.6, k.pos.y + 0.6 + Math.random(), k.pos.z + (Math.random() - 0.5) * 1.6,
        (Math.random() - 0.5) * 4, 1 + Math.random() * 2.5, (Math.random() - 0.5) * 4,
        [2.2, 2.3, 2.4], 0.3 + Math.random() * 0.2,
      );
    }
  },
  onHit(k, kind) {
    // 道具に実際に当たった (つむじ・綿毛・干し草・突風)。プレイヤーの時のみ音
    if (k.isPlayer) audio.itemHit();
  },
});

// プレイヤーが E で道具を使う (itemsUsed は「実際に使った」コマにだけ 1 を足す。
// 抽選中・レース外・持ちがない時は何もしない — 閾門は items.js の canUseItem)
function usePlayerItem() {
  if (!canUseItem(game.phase, game.item, game.roulette)) return;
  const id = game.item;
  items.useItem(karts[0]);
  audio.useItem(id); // 道具を使う (道具ごとに基音が変わる)
  game.item = null;
  game.itemsUsed += 1;
  game.itemSettle = 0;
}

function syncMesh(k, dt) {
  k.mesh.position.copy(k.pos);
  if (k.bumpT > 0) k.mesh.position.y += Math.sin(k.bumpT * 42) * 0.05 * k.bumpT; // ぶつかった揺れ
  k.mesh.rotation.y = k.heading;
  k.mesh.rotation.x = k.pitch; // 道の起伏へのピッチ (rotation.order は YXZ)
  const parts = k.parts;
  // 車輪: steer (前だけ切れる) → spin (回る) の二段。切ったまま正しい軸で転がる。
  for (const w of parts.wheels) {
    if (w.front) w.steer.rotation.y = k.steerVis * 0.45;
    w.spin.rotation.x += (k.speed * dt) / w.r;
  }
  // 曲がると外側に傾く (左折なら +x 側が上がる)。乗り手は逆に内側へ。
  parts.body.rotation.z = k.steerVis * 0.1 + (k.drifting ? Math.sign(k.steerVis) * 0.06 : 0);
  parts.rider.rotation.z = -k.steerVis * 0.22;
  parts.head.rotation.z = -k.steerVis * 0.12; // 頭も少し追う
  parts.steerWheel.rotation.z = -k.steerVis * 1.1; // ハンドルを切る
  // 走りの揺れ (速さに比例して很小)
  k.vibPhase += dt * (6 + Math.abs(k.speed) * 1.6);
  parts.rider.position.y = Math.sin(k.vibPhase) * 0.012 * Math.min(1, Math.abs(k.speed) / 8);
  if (parts.hat.userData.pin) parts.hat.userData.pin.rotation.z += dt * 4;
}

// --- ボットの頭 (bot.js: レーシングライン・抜き・立て直し・道具の使い分け) ---
const botAI = createBotAI({
  karts, samples, tangents, curv, segLen, N, HALF_WIDTH,
  items,
  onBump(a, b) {
    // ぶつかった時の粒 (ART「ぶつかった時の粒」。控えめな白い粒 + 土ぼこりの房)
    // + 当たる音 (プレイヤーが絡む時だけ。速さの差が強いほど大きい)
    if (a.isPlayer || b.isPlayer) {
      audio.bump(Math.min(1, 0.4 + Math.abs(a.speed - b.speed) / 9));
    }
    const mx = (a.pos.x + b.pos.x) / 2, my = (a.pos.y + b.pos.y) / 2, mz = (a.pos.z + b.pos.z) / 2;
    for (let j = 0; j < 5; j++) {
      emitSpark(
        mx, my + 0.5, mz,
        (Math.random() - 0.5) * 3, 1 + Math.random() * 2, (Math.random() - 0.5) * 3,
        [1.8, 1.8, 1.7], 0.25 + Math.random() * 0.15,
      );
    }
    for (let j = 0; j < 6; j++) {
      soft.emit({
        x: mx + (Math.random() - 0.5) * 1.2, y: my + 0.3 + Math.random() * 0.6, z: mz + (Math.random() - 0.5) * 1.2,
        vx: (Math.random() - 0.5) * 1.6, vy: 0.4 + Math.random() * 0.8, vz: (Math.random() - 0.5) * 1.6,
        color: DUST_BUMP, size0: 0.24, size1: 0.85,
        life: 0.35 + Math.random() * 0.25, alpha: 0.5,
        drag: 2.2, gravity: -0.3, spin: (Math.random() - 0.5) * 2,
      });
    }
  },
});

// --- カメラ (camera.js: 滑らかに追う・速さで画角・加速で引く・揺れ・ゴールで回り込む) ---
const chaseCam = createChaseCamera(camera);

// --- 太陽をプレイヤーの近くに (影の範囲はカートを取り囲む) ---
const SUN_SNAP = 0.5; // 影の基準を 0.5 m ごとにとがめる (影の揺れ減らす)
function updateSun() {
  const p = karts[0].pos;
  const tx = Math.round(p.x / SUN_SNAP) * SUN_SNAP;
  const tz = Math.round(p.z / SUN_SNAP) * SUN_SNAP;
  const o = world.sunOffset;
  world.sun.position.set(tx + o.x, p.y + o.y, tz + o.z);
  world.sun.target.position.set(tx, p.y, tz);
  // 光の玉はカートに伴って遠くに置き、並行光のように見せる
  // (空の球 半径 900 より手前 700 に固定すると、どの位置でも球に隠れない)
  if (world.sunSprite) {
    const d = 700 / o.length();
    world.sunSprite.position.set(p.x + o.x * d, p.y + o.y * d, p.z + o.z * d);
  }
}

// --- HUD ---
const mmPts = (() => {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of samples) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const pad = 14;
  const sx = (150 - pad * 2) / (maxX - minX);
  const sz = (150 - pad * 2) / (maxZ - minZ);
  const s = Math.min(sx, sz);
  const ox = pad + ((150 - pad * 2) - (maxX - minX) * s) / 2;
  const oz = pad + ((150 - pad * 2) - (maxZ - minZ) * s) / 2;
  return samples.map((p) => [ox + (p.x - minX) * s, oz + (p.z - minZ) * s]);
})();

function updateHUD(ranked) {
  const player = karts[0];
  el.lap.textContent = `周 ${player.lap}/${LAPS}`;
  el.posNum.textContent = String(ranked.indexOf(player) + 1);
  el.time.textContent = formatTime(game.raceTime);
  const kmh = Math.round(Math.abs(player.speed) * 3.6);
  el.speedNum.firstChild.textContent = String(kmh);
  drawSpeedGauge(gaugeCtx, 150, 100, kmh);
  el.itemName.textContent = game.roulette ? '…' : (game.item ? ITEM_NAMES[game.item] : '—');
  drawMinimap(mmCtx, 150, mmPts, karts);
}

const gaugeCtx = document.getElementById('speed-gauge').getContext('2d');

// --- HUD の道具枠 (形の絵 + 拾った時の抽選アニメ) ---
const iconCtx = document.getElementById('hud-item-icon').getContext('2d');
let iconSpin = 0, iconIdx = 0, iconRot = 0;

function drawItemIcon(ctx, id, s) {
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.lineCap = 'round';
  if (id === 'sail') {
    // 帆柱と三角の帆
    ctx.strokeStyle = '#3A3F44'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-9, 20); ctx.lineTo(-9, -21); ctx.stroke();
    ctx.fillStyle = '#E9A63B';
    ctx.beginPath(); ctx.moveTo(-6, -19); ctx.lineTo(17, 15); ctx.lineTo(-6, 15); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#3A3F44'; ctx.lineWidth = 2; ctx.stroke();
  } else if (id === 'tornado') {
    // 回るじまのつむじ
    ctx.strokeStyle = '#4E8FA6'; ctx.lineWidth = 4.5;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, -12 + i * 11, 15 - i * 4.5, 0.4 + i * 0.8, Math.PI * 1.7 + i * 0.8);
      ctx.stroke();
    }
  } else if (id === 'fluff') {
    // 綿毛の群れ
    ctx.fillStyle = '#fdfdf6';
    for (const [x, y, r] of [[-9, -3, 7.5], [9, -9, 6], [5, 9, 7]]) {
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(58,63,68,0.5)'; ctx.lineWidth = 1.5;
    for (const [x, y] of [[-9, -3], [9, -9], [5, 9]]) {
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 3, y + 9); ctx.stroke();
    }
  } else if (id === 'shield') {
    // 盾と風見の矢
    ctx.fillStyle = 'rgba(78,143,166,0.85)';
    ctx.beginPath();
    ctx.moveTo(0, -14); ctx.lineTo(15, -8); ctx.lineTo(15, 4);
    ctx.quadraticCurveTo(15, 14, 0, 20);
    ctx.quadraticCurveTo(-15, 14, -15, 4);
    ctx.lineTo(-15, -8); ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#E9A63B'; ctx.lineWidth = 3.5;
    ctx.beginPath(); ctx.moveTo(-10, -2); ctx.lineTo(10, -2); ctx.stroke();
    ctx.fillStyle = '#E9A63B';
    ctx.beginPath(); ctx.moveTo(14, -2); ctx.lineTo(6, -7); ctx.lineTo(6, 3); ctx.closePath(); ctx.fill();
  } else if (id === 'hay') {
    // 干し草の束 3 つ
    ctx.fillStyle = '#d9b95c';
    for (const [x, y] of [[-16, 0], [2, 0], [-7, -13]]) {
      ctx.fillRect(x, y, 15, 12);
      ctx.beginPath();
      ctx.arc(x + 7.5, y, 7.5, Math.PI, 0);
      ctx.fill();
    }
    ctx.strokeStyle = '#a3823a'; ctx.lineWidth = 1.5;
    for (const [x, y] of [[-16, 0], [2, 0], [-7, -13]]) {
      ctx.strokeRect(x + 2, y + 3, 11, 1.6);
      ctx.strokeRect(x + 2, y + 7.5, 11, 1.6);
    }
  } else if (id === 'gust') {
    // 広がる風の輪
    ctx.strokeStyle = '#4E8FA6'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(0, 2, 12, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#E9A63B'; ctx.lineWidth = 3;
    for (const a of [-0.5, 0.6, 1.7]) {
      ctx.beginPath(); ctx.arc(0, 2, 19, a, a + 0.7); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEmptySlot(ctx, s) {
  // 何もない時の薄いどんぐり (鞘のかたち)
  ctx.save();
  ctx.translate(s / 2, s / 2);
  ctx.fillStyle = 'rgba(58,63,68,0.28)';
  ctx.beginPath(); ctx.ellipse(0, 4, 10, 13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(0, -8, 12, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-1.5, -17, 3, 5);
  ctx.restore();
}

function updateItemIcon(dt) {
  const s = 56;
  iconCtx.clearRect(0, 0, s, s);
  if (game.roulette) {
    // 抽選: 絵が回って止まる
    iconSpin -= dt;
    if (iconSpin <= 0) { iconSpin = 0.09; iconIdx = (iconIdx + 1) % ITEM_IDS.length; }
    iconRot += dt * 7;
    iconCtx.save();
    iconCtx.translate(s / 2, s / 2);
    iconCtx.rotate(Math.sin(iconRot) * 0.35);
    iconCtx.translate(-s / 2, -s / 2);
    drawItemIcon(iconCtx, ITEM_IDS[iconIdx], s);
    iconCtx.restore();
  } else if (game.item) {
    // 決まったて: ぽっと大きくなってから定まる
    const pop = game.itemSettle > 0 ? 1 + 0.35 * (game.itemSettle / 0.3) : 1;
    iconCtx.save();
    iconCtx.translate(s / 2, s / 2);
    iconCtx.scale(pop, pop);
    iconCtx.translate(-s / 2, -s / 2);
    drawItemIcon(iconCtx, game.item, s);
    iconCtx.restore();
  } else {
    drawEmptySlot(iconCtx, s);
  }
}

// --- ドリフト火花・加速の筋 (Points + 加算合成。火花と加速の光だけが bloom で光る) ---
const SPARK_MAX = 400;
const sparkPos = new Float32Array(SPARK_MAX * 3);
const sparkCol = new Float32Array(SPARK_MAX * 3);
const sparkBase = new Float32Array(SPARK_MAX * 3); // 衰え前の色 (毎フレーム f 倍して再設定)
const sparkVel = new Float32Array(SPARK_MAX * 3);
const sparkLife = new Float32Array(SPARK_MAX);
const sparkMaxLife = new Float32Array(SPARK_MAX);
let sparkCursor = 0;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3));
const sparkMat = new THREE.PointsMaterial({
  size: 0.22, vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false,
});
const sparks = new THREE.Points(sparkGeo, sparkMat);
sparks.frustumCulled = false;
scene.add(sparks);
for (let i = 0; i < SPARK_MAX; i++) sparkPos[i * 3 + 1] = -100; // 死んだ粒は画面外へ

// 段ごとの火花の色 (山吹→橙→赤の明るい変調。値は 1 を超えて bloom を発火させる)
const SPARK_COLORS = [
  [1.7, 1.3, 0.55], // 段 1: やわらかな山吹
  [2.0, 0.95, 0.38], // 段 2: 橙
  [2.3, 0.55, 0.4], // 段 3: 赤 (赤土の明るい変調)
];
const BOOST_COLOR = [2.5, 2.1, 1.5]; // 加速: 明るい山吹が白っぽく

// --- 土ぼこりと紙吹雪 (fx.js の soft へ出す。色は 5 色の変調) ---
// シェーダーへの色はリニア空間 (OutputPass が ACES + sRGB 変換する) のため
// パレットの sRGB 値をリニア化して入れる。
const DUST_DRIFT = [0.64, 0.45, 0.23]; // 砂/路面の土ぼこり (山吹の明るい変調)
const DUST_GRASS = [0.34, 0.18, 0.09]; // 草の上の赤土の土ぼこり
const DUST_BUMP = [0.73, 0.71, 0.65]; // 衝突の埃 (灰白)
const SPLASH_WATER = [0.08, 0.27, 0.38]; // 水しぶき (川青のリニア)
const SPLASH_FOAM = [0.72, 0.78, 0.76]; // 水しぶきの泡 (暖かい白)
const DIRT_SMOKE = [0.42, 0.22, 0.12]; // 崖の土煙 (赤土の明るい変調)
const CONFETTI_COLORS = [
  [0.81, 0.38, 0.04], // 山吹
  [0.15, 0.27, 0.08], // 苔緑
  [0.08, 0.27, 0.38], // 川青
  [0.60, 0.17, 0.07], // 赤土 (明るい)
  [0.91, 0.85, 0.69], // 暖かい白
];

// 車輪からの土ぼこり (ドリフト中・草の上)。後輪 2 本から出す
function wheelDust(k, color, n, spread) {
  for (let j = 0; j < n; j++) {
    const side = (j % 2 ? 1 : -1) * (0.55 + Math.random() * 0.2);
    const [x, y, z, fx, fz] = rearPoint(k, 0.75 + Math.random() * 0.3, side);
    soft.emit({
      x, y: y + 0.05, z,
      vx: -fx * (0.6 + Math.random()) + (Math.random() - 0.5) * spread,
      vy: 0.5 + Math.random() * 0.9,
      vz: -fz * (0.6 + Math.random()) + (Math.random() - 0.5) * spread,
      color,
      size0: 0.22, size1: 0.75 + Math.random() * 0.4, // 出たあと広がる
      life: 0.45 + Math.random() * 0.35,
      alpha: 0.34,
      drag: 1.6, gravity: -0.25, // ゆっくり立ち上って衰える
      spin: (Math.random() - 0.5) * 2,
    });
  }
}

// --- 落ちた時と走り直し (回 15) ---
// 川側 (東の谷・砂州側) で落ちたら水しぶき、それ以外 (崖側) は土煙。
function emitSplash(p) {
  for (let j = 0; j < 26; j++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 1.1;
    soft.emit({
      x: p.x + Math.cos(a) * r, y: p.y + 0.1, z: p.z + Math.sin(a) * r,
      vx: Math.cos(a) * (0.6 + Math.random() * 2.2),
      vy: 3.2 + Math.random() * 3.6,
      vz: Math.sin(a) * (0.6 + Math.random() * 2.2),
      color: Math.random() < 0.3 ? SPLASH_FOAM : SPLASH_WATER,
      size0: 0.16, size1: 0.42 + Math.random() * 0.3,
      life: 0.55 + Math.random() * 0.5, alpha: 0.85,
      gravity: 8.5, drag: 0.4, // 上へ抜けてから重力で落ちる
      spin: (Math.random() - 0.5) * 3,
    });
  }
  for (let j = 0; j < 8; j++) { // 水面の泡の輪 (大きくてゆっくり)
    const a = (j / 8) * Math.PI * 2;
    soft.emit({
      x: p.x + Math.cos(a) * 0.6, y: p.y + 0.05, z: p.z + Math.sin(a) * 0.6,
      vx: Math.cos(a) * (1.2 + Math.random() * 0.8),
      vy: 0.5 + Math.random() * 0.6,
      vz: Math.sin(a) * (1.2 + Math.random() * 0.8),
      color: SPLASH_FOAM,
      size0: 0.3, size1: 1.0 + Math.random() * 0.4,
      life: 0.6 + Math.random() * 0.3, alpha: 0.5,
      drag: 2.0, gravity: -0.15,
    });
  }
}

function emitDirtSmoke(p, n = 20) {
  for (let j = 0; j < n; j++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 1.4;
    soft.emit({
      x: p.x + Math.cos(a) * r, y: p.y + 0.2 + Math.random() * 0.5, z: p.z + Math.sin(a) * r,
      vx: Math.cos(a) * (0.4 + Math.random() * 1.2),
      vy: 0.8 + Math.random() * 1.6,
      vz: Math.sin(a) * (0.4 + Math.random() * 1.2),
      color: DIRT_SMOKE,
      size0: 0.5, size1: 1.5 + Math.random() * 0.8, // 出たあと広がる
      life: 0.9 + Math.random() * 0.6, alpha: 0.5,
      drag: 1.7, gravity: -0.35, // ゆっくり立ち上って衰える
      spin: (Math.random() - 0.5) * 1.5,
    });
  }
}

// 走り直しの着地: 道の面に着いた時に土ぼこりの輪
function emitLandDust(k) {
  const p = samples[k.idx];
  for (let j = 0; j < 14; j++) {
    const a = (j / 14) * Math.PI * 2;
    soft.emit({
      x: k.pos.x + Math.cos(a) * 0.5, y: p.y + 0.1, z: k.pos.z + Math.sin(a) * 0.5,
      vx: Math.cos(a) * (1.6 + Math.random()),
      vy: 0.4 + Math.random() * 0.5,
      vz: Math.sin(a) * (1.6 + Math.random()),
      color: DUST_DRIFT,
      size0: 0.25, size1: 0.8 + Math.random() * 0.3,
      life: 0.4 + Math.random() * 0.25, alpha: 0.4,
      drag: 2.0, gravity: -0.2,
      spin: (Math.random() - 0.5) * 2,
    });
  }
}

// 落ちたコマ: falls を数え (プレイヤーだけ)、その場でしぶきか土煙
function onKartFall(k) {
  if (k.isPlayer) game.falls += 1;
  k.mesh.visible = true;
  if (k.pos.x > 168) emitSplash(k.pos); // 東側は川の谷 (道から落ちた所が川沿いの崖下に見える所)
  else emitDirtSmoke(k.pos);
}

// 走り直したコマ: カートを再表示し、着地埃を予約 (プレイヤーはカメラも戻す)
function onKartRespawn(k) {
  k.mesh.visible = true;
  k.mesh.rotation.z = 0;
  k.dropPending = true;
  if (k.isPlayer) snapCameraBehind();
}

// 落ちている間 (見た目だけ。物理は frozen): 少し沈んで傾き、0.8 秒で隠れる
function updateFallVisual(k, dt) {
  if (k.fallT <= 0) return;
  const elapsed = FALL_DELAY - k.fallT;
  if (elapsed < 0.8) {
    k.pos.y -= (2.0 + elapsed * 8.0) * dt; // 沈む (落ちていく感じ)
    k.mesh.rotation.z = Math.sin(elapsed * 5.2) * 0.16; // slight に傾く
  } else {
    k.mesh.visible = false;
  }
}

// 下ろされた後の着地検出: 道の面に近づいたら土ぼこりの輪
function updateDropVisual(k) {
  if (!k.dropPending || k.fallT > 0) return;
  if (k.pos.y - samples[k.idx].y < 0.7) {
    k.dropPending = false;
    emitLandDust(k);
  }
}

// カートを真後ろに瞬間移動 (走り直しの時、カメラが遠くから飛んでくるのを防ぐ)
function snapCameraBehind() {
  chaseCam.snapBehind(karts[0]);
}

// R: 自分からの走り直し (最後の区切りの地点へ。落ちたことには数えない)
function playerRespawn() {
  if (game.phase !== 'race') return;
  const k = karts[0];
  if (k.finished || k.fallT > 0) return;
  emitDirtSmoke(k.pos, 10); // 立ち去る合図の土煙
  physics.respawn(k);
  onKartRespawn(k);
}

// ゴールの紙吹雪 (ART「ゴールの紙吹雪」。5 色の紙片がひらひら降りる)
function emitConfetti(k, n) {
  for (let j = 0; j < n; j++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 1.6;
    soft.emit({
      x: k.pos.x + Math.cos(a) * r,
      y: k.pos.y + 2.2 + Math.random() * 1.6,
      z: k.pos.z + Math.sin(a) * r,
      vx: Math.cos(a) * (0.5 + Math.random() * 1.6),
      vy: 1.6 + Math.random() * 2.2,
      vz: Math.sin(a) * (0.5 + Math.random() * 1.6),
      color: CONFETTI_COLORS[(Math.random() * CONFETTI_COLORS.length) | 0],
      size0: 0.17, size1: 0.17,
      life: 2.2 + Math.random() * 1.8,
      alpha: 0.95,
      gravity: 2.6, drag: 1.1, // ゆっくり舞い落ちる
      spin: (Math.random() - 0.5) * 14,
      sway: 2.2, shape: 1,
    });
  }
}

function emitSpark(x, y, z, vx, vy, vz, c, life) {
  const i = sparkCursor;
  sparkCursor = (sparkCursor + 1) % SPARK_MAX;
  sparkPos[i * 3] = x; sparkPos[i * 3 + 1] = y; sparkPos[i * 3 + 2] = z;
  sparkVel[i * 3] = vx; sparkVel[i * 3 + 1] = vy; sparkVel[i * 3 + 2] = vz;
  sparkBase[i * 3] = c[0]; sparkBase[i * 3 + 1] = c[1]; sparkBase[i * 3 + 2] = c[2];
  sparkCol[i * 3] = c[0]; sparkCol[i * 3 + 1] = c[1]; sparkCol[i * 3 + 2] = c[2];
  sparkLife[i] = life; sparkMaxLife[i] = life;
}

function clearSparks() {
  for (let i = 0; i < SPARK_MAX; i++) {
    sparkLife[i] = 0;
    sparkPos[i * 3 + 1] = -100;
    sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}

// カートの後ろ (進行方向の逆) と左右のオフセットから出す
function rearPoint(k, back, side) {
  const fx = Math.sin(k.moveAngle), fz = Math.cos(k.moveAngle);
  return [
    k.pos.x - fx * back - fz * side,
    k.pos.y + 0.14,
    k.pos.z - fz * back + fx * side,
    fx, fz,
  ];
}

function emitDriftSparks(k) {
  const tier = driftTier(k.driftTime);
  const c = SPARK_COLORS[Math.max(0, tier - 1)];
  const n = 1 + (tier >= 2 ? 1 : 0) + (Math.random() < 0.5 ? 1 : 0); // 段が上がると増える
  for (let j = 0; j < n; j++) {
    const [x, y, z, fx, fz] = rearPoint(k, 0.55, (Math.random() - 0.5) * 0.9);
    emitSpark(
      x, y, z,
      -fx * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.6,
      0.8 + Math.random() * 1.8,
      -fz * (1.5 + Math.random() * 2) + (Math.random() - 0.5) * 1.6,
      c, 0.3 + Math.random() * 0.2,
    );
  }
}

function emitBoostBurst(k) {
  for (let j = 0; j < 22; j++) {
    const [x, y, z, fx, fz] = rearPoint(k, 0.7, (Math.random() - 0.5) * 1.2);
    const s = 5 + Math.random() * 4;
    emitSpark(
      x, y, z,
      -fx * s + (Math.random() - 0.5) * 2,
      Math.random() * 1.6,
      -fz * s + (Math.random() - 0.5) * 2,
      BOOST_COLOR, 0.22 + Math.random() * 0.16,
    );
  }
}

function emitBoostTrail(k) {
  if (Math.random() > 0.75) return; // 毎フレーム出しっぱなしにしない
  const [x, y, z, fx, fz] = rearPoint(k, 0.6, (Math.random() - 0.5) * 0.8);
  emitSpark(
    x, y, z,
    -fx * (3 + Math.random() * 2), (Math.random() - 0.3) * 1.2, -fz * (3 + Math.random() * 2),
    BOOST_COLOR, 0.18 + Math.random() * 0.12,
  );
}

function updateSparks(dt) {
  let any = false;
  for (let i = 0; i < SPARK_MAX; i++) {
    if (sparkLife[i] <= 0) continue;
    any = true;
    sparkLife[i] -= dt;
    if (sparkLife[i] <= 0) {
      sparkPos[i * 3 + 1] = -100;
      sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0;
      continue;
    }
    sparkVel[i * 3 + 1] -= 9 * dt; // 重力
    sparkPos[i * 3] += sparkVel[i * 3] * dt;
    sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
    sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    const f = sparkLife[i] / sparkMaxLife[i]; // 残りで衰えさせる (加算なので 0 で見えなくなる)
    sparkCol[i * 3] = sparkBase[i * 3] * f;
    sparkCol[i * 3 + 1] = sparkBase[i * 3 + 1] * f;
    sparkCol[i * 3 + 2] = sparkBase[i * 3 + 2] * f;
  }
  if (any) {
    sparkGeo.attributes.position.needsUpdate = true;
    sparkGeo.attributes.color.needsUpdate = true;
  }
}

// --- 点検用の口 ---
window.__game = {
  renderer, scene, camera,
  getState() {
    const player = karts[0];
    const ranked = progress.rankKarts(karts);
    return {
      phase: game.phase,
      course: game.course,
      lap: player.lap,
      laps: LAPS,
      position: ranked.indexOf(player) + 1, // progress.rankKarts (区切り地点ベース)
      racers: karts.length,
      finished: karts.filter((k) => k.finished).length,
      timeMs: Math.round(game.raceTime),
      speed: player.speed,
      item: game.item ? ITEM_NAMES[game.item] : null,
      itemsUsed: game.itemsUsed,
      drifting: player.drifting,
      boosts: game.boosts,
      falls: game.falls,
      playerPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
    };
  },
};

// --- 初期配置とループ ---
placeOnGrid();
camera.position.set(0, 55, 190);
camera.lookAt(0, 5, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  soft.setViewport(renderer.domElement.height);
});

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.05);
  const time = clock.elapsedTime;

  world.update(dt);

  if (game.phase === 'countdown') {
    game.countT -= dt;
    const n = Math.ceil(game.countT - 0.6);
    const label = n > 0 ? String(n) : 'GO!';
    if (label !== el.countdown.textContent) {
      // 表示が変わったコマで音 (3・2・1 と GO! の合図)
      el.countdown.textContent = label;
      if (n > 0) audio.count(n); else audio.go();
    }
    audio.engine(0, 0, false); // カウント中はエンジンはアイドル
    if (game.countT <= 0) {
      game.phase = 'race';
      el.countdown.classList.add('hidden');
    }
  } else if (game.phase === 'title') {
    audio.engine(0, 0, false);
  }

  // ゴール (結果の画面) の後も、走り終えていないボット的实际の時間が出るよう
  // カートは走り続け、結果の表を更新する (プレイヤーはゆっくり止まる)
  const racing = game.phase === 'race';
  if (racing || game.phase === 'result') {
    game.raceTime += dt * 1000;
    const player = karts[0];
    const input = racing ? {
      throttle: keys.has('w') || keys.has('ArrowUp') ? 1 : 0,
      brake: keys.has('s') || keys.has('ArrowDown') ? 1 : 0,
      // 進行方向 (sin h, cos h) で、h が増えると kart の左 (+x) 方面を向く
      steer: (keys.has('a') || keys.has('ArrowLeft') ? 1 : 0) - (keys.has('d') || keys.has('ArrowRight') ? 1 : 0),
      drift: keys.has('Shift'),
    } : { throttle: 0, brake: 0, steer: 0, drift: false }; // ゴール後はただ滑って止まる
    const wasFin = player.finished;
    const ev = physics.stepKart(player, dt, input, null, game.raceTime);
    if (ev.fell) onKartFall(player); // 落ちた: falls を数え、しぶきか土煙
    if (ev.respawned) onKartRespawn(player); // 走り直し: 再表示と着地埃の予約
    if (player.fallT > 0) updateFallVisual(player, dt);
    updateDropVisual(player);
    // エンジン (速さで高さと強さが変わる)。落ちている間とゴール後は静か
    audio.engine(
      Math.min(Math.abs(player.speed) / 26, 1), input.throttle,
      racing && player.fallT <= 0,
    );
    // ドリフトの擦れ (滑り始め/段の変化/終わり)
    const pTier = driftTier(player.driftTime);
    if (player.drifting && player.fallT <= 0) {
      if (!prevPlayerDrift) audio.driftStart(pTier); else audio.driftSet(pTier);
    } else if (prevPlayerDrift) {
      audio.driftStop();
    }
    prevPlayerDrift = player.drifting && player.fallT <= 0;
    if (ev.boosted > 0) { game.boosts += 1; emitBoostBurst(player); audio.boost(); }
    if (!wasFin && player.finished) { emitConfetti(player, 110); audio.goal(); } // ゴールの紙吹雪 + 音
    syncMesh(player, dt);
    for (let i = 1; i < karts.length; i++) {
      const b = karts[i];
      if (b.bumpT > 0) b.bumpT = Math.max(0, b.bumpT - dt);
      // 自分好みのレーンをゆっくり揺らす (いつも同じ線ではない)
      b.laneOffset = b.baseLane + Math.sin(time * 0.13 + b.wanderPhase) * 0.8;
      botAI.updateOvertake(b, dt);
      const bWasFin = b.finished;
      const bev = physics.stepKart(b, dt, botAI.botInput(b, time), null, game.raceTime); // ゴール後も走り続ける
      if (bev.fell) onKartFall(b);
      if (bev.respawned) onKartRespawn(b);
      if (b.fallT > 0) updateFallVisual(b, dt);
      updateDropVisual(b);
      if (bev.boosted > 0) emitBoostBurst(b);
      if (!bWasFin && b.finished) emitConfetti(b, 55); // ゴールの紙吹雪 (ボットも)
      // つむじ風にからまれたら 1 回転して遅くなる (落ちている間は止まる)
      if (b.fallT <= 0 && b.spinTime > 0) {
        b.spinTime -= dt;
        b.heading += 10 * dt;
        b.speed *= Math.max(0, 1 - 2.0 * dt);
      }
      if (b.fallT <= 0) botAI.botItemThink(b, dt); // 道具は場面を見てから使う (落ちている間は考えない)
      syncMesh(b, dt);
    }
    botAI.collideKarts(); // カート同士のやわらかな接触
    // プレイヤーも つむじ風で回される (落ちている間は止まる)
    if (player.bumpT > 0) player.bumpT = Math.max(0, player.bumpT - dt);
    if (player.fallT <= 0 && player.spinTime > 0) {
      player.spinTime -= dt;
      player.heading += 10 * dt;
      player.speed *= Math.max(0, 1 - 2.0 * dt);
    }
    // 鞘の拾得と道具の効果 (当たりもここ)
    items.update(dt, karts);
    // 拾った道具の抽選 (HUD が回している間 → 決まる)
    if (game.roulette) {
      game.roulette.t -= dt;
      if (game.roulette.t <= 0) {
        player.item = game.roulette.result;
        player.itemPending = false;
        game.item = player.item;
        game.itemSettle = 0.3;
        game.roulette = null;
      }
    } else if (game.itemSettle > 0) {
      game.itemSettle = Math.max(0, game.itemSettle - dt);
    }
    // ドリフト火花と加速の筋 (滑り/加速/帆を上げているカートから出す)
    // + 車輪の土ぼこり (ドリフト中と草の上)
    for (const k of karts) {
      if (k.drifting) {
        emitDriftSparks(k);
        if (Math.random() < 0.75) wheelDust(k, DUST_DRIFT, 2, 1.2);
      }
      if (k.boostTime > 0 || k.sailTime > 0) emitBoostTrail(k);
      const sp = samples[k.idx];
      const lat = Math.hypot(k.pos.x - sp.x, k.pos.z - sp.z);
      if (lat > HALF_WIDTH && Math.abs(k.speed) > 3.5 && Math.random() < 0.5) {
        wheelDust(k, DUST_GRASS, 2, 1.6);
      }
    }
    if (racing && player.finished) finishRace();
    // 最後の周の知らせ (3 周目に入った時に一度だけ・約 2.8 秒)
    // (ゴールしたコマは lap が LAPS のままなので、結果画面に重ならないよう除外)
    if (racing && !game.finalLapShown && player.lap === LAPS && !player.finished) {
      game.finalLapShown = true;
      game.finalLapT = 2.8;
      el.finalLap.classList.remove('hidden');
      audio.finalLap(); // 最後の周的な知らせ
    }
    if (game.finalLapT > 0) {
      game.finalLapT -= dt;
      if (game.finalLapT <= 0) el.finalLap.classList.add('hidden');
    }
    if (!racing) renderResults(); // 結果の表 (8 台の順位と時間) を毎コマ更新
  }

  const ranked = progress.rankKarts(karts);
  if (game.phase === 'race' || game.phase === 'countdown') { updateHUD(ranked); updateItemIcon(dt); }
  updateSparks(dt);
  soft.update(dt);
  chaseCam.update(dt, time, game.phase, karts[0]);
  updateSun();
  composer.render();
}
frame();