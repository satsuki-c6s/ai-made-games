// 蛍火艇と霧の環礁 - メイン
import * as THREE from 'three';
import { createPostFX, markBloom, BLOOM_LAYER } from './postfx.js';
import { buildWorld, PLAY_R, SPAWN_R } from './world.js';
import { createBoat, createBoatGhost } from './boat.js';
import { Jelly, Turret, Bird, Shell, Boss } from './enemies.js';
import { Bullets, Particles, Rings, Ghosts, EnemyBullets, OilDrops } from './fx.js';
import { Sfx } from './audio.js';
import { COLORS } from './palette.js';
import { buildWave, WAVE_INFO } from './waves.js';

// --- 基本 ---
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.22;   // 回 34: 月を強くしたので少し戻す (白飛び防止・明るさの平均 45〜200 の内)
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, innerWidth / innerHeight, 0.1, 600);
const CAM_OFFSET = new THREE.Vector3(0, 26, 17);
// タイトルの回り込みカメラの初期位置 (回 17): 環礁の上をゆっくり回る軌道の始まりに置く。
// (0,0,0) から入ると最初の一瞬カメラが潜り込むので、起動時から軌道上に置いておく
const TITLE_CAM_R = 72;      // 軌道の半径 (島リング r60 を外側から上に見る)
const TITLE_CAM_Y = 44;      // 高さ (環礁全体が収まる)
const TITLE_CAM_A0 = 2.4;    // 開始角 (ラジアン)
camera.position.set(Math.sin(TITLE_CAM_A0) * TITLE_CAM_R, TITLE_CAM_Y, Math.cos(TITLE_CAM_A0) * TITLE_CAM_R);
camera.lookAt(0, 1, 0);

// 後処理 (回 11): RenderPass → UnrealBloomPass (弾・灯り・灯油の滴だけ) → OutputPass → SMAA
// 影は 1 フレーム 1 回に絞る (postfx が 2 回 renderer.render するため。needsUpdate を毎フレーム立てる)
renderer.shadowMap.autoUpdate = false;
const postfx = createPostFX(renderer, scene, camera, { strength: 0.85, radius: 0.55, threshold: 0.4 });

const world = buildWorld(scene);
const boat = createBoat();
scene.add(boat.group);
const bullets = new Bullets(scene);
const particles = new Particles(scene);
// gl_PointSize の透视係数 (描画バッファ高さ/2)。リサイズ時も呼ぶ。
particles.setViewportScale(renderer.domElement.height * 0.5);
const rings = new Rings(scene);
const ghosts = new Ghosts(scene, createBoatGhost);
const sfx = new Sfx();
const enemyBullets = new EnemyBullets(scene);   // 敵の弾 (灯りの輪の消し対象)
const drops = new OilDrops(scene);              // 灯油の滴 (回 12)

// bloom レイヤー (回 11): 光る物だけを Bloom に掛ける。
//   弾 (自分のもの・敵のもの)・舟の灯芯玉と口火の閃光・灯りの輪。
//   (灯油の滴は実装したとき markBloom を呼ぶ。月・水面の kirakira・灯台は掛けない)
//   回 23: 弾は InstancedMesh にまとめたので、layers も InstancedMesh 側へ付ける。
bullets.mesh.layers.enable(BLOOM_LAYER);
for (const kind of Object.keys(enemyBullets.meshes)) enemyBullets.meshes[kind].layers.enable(BLOOM_LAYER);
for (const r of rings.items) r.mesh.layers.enable(BLOOM_LAYER);
for (const d of drops.items) d.mesh.layers.enable(BLOOM_LAYER);   // 灯油の滴も光る (ART)
markBloom(boat.lantern);
markBloom(boat.muzzle);

// --- 状態 ---
const S = {
  phase: 'title',        // title | play | waveClear | boss | gameOver | victory
  wave: 1,
  waves: 8,
  hp: 5,
  maxHp: 5,
  score: 0,
  streak: 0,   // 続けて倒した数 (点の倍率・回 27)
  mult: 1,     // 点の倍率 (回 27)
  defeated: 0,
  oil: 0,
  power: 1,
  bursts: 3,
  shotsFired: 0,
  spawnQueue: [],   // この波に出現させる敵の種類
  spawnTimer: 0,
  waveTimer: 0,
  invincible: 0,
  fireCooldown: 0,
  lampFlash: 0,
  shake: 0,
  wakeTimer: 0,
  ghostTimer: 0,
  recoil: 0,      // 撃つ時の反動 (回 6)
  muzzleT: 0,     // 口火の閃光の残り時間
  hurtT: 0,       // 被弾の船体フラッシュ
  rowPhase: 0,    // 櫂の漕ぐ位相
  rowAmt: 0,      // 櫂が動く割合 (漕いでいる間 1)
  boss: null,     // 大霧貝 (回 14)
  bossPending: 0, // ボス出現までの待ち (4 波と 8 波の後)
  bossTier: 1,
  bossPhase2Shown: false,   // 千年貝の第 2 形態の表示を一度だけ (回 16)
  winSeq: null,       // クリアの場面 (回 16): 霧が晴れて灯台に火がともる演出
  victoryCam: false,  // 勝敗画面でもカメラを灯台に留める (回 16)
};
const enemies = [];
// 敵の ctx: 大霧貝が霧の粒と小さなくらげを出すために particles と生成口を渡す (回 14)
const enemyCtx = { eb: enemyBullets, sfx, particles };
// 強い当たりでのカメラの揺れ (回 20): 大霧貝の着地などがこれを呼ぶ
enemyCtx.shake = (s) => { S.shake = Math.max(S.shake, s); };
enemyCtx.spawnSmallJelly = (x, z) => {
  if (enemies.length < 30) {
    enemies.push(new Jelly(scene, x, z, 3.2 + S.wave * 0.15, true));
  }
};
const playerPos = new THREE.Vector3(0, 0, 8);
const aimDir = new THREE.Vector3(0, 0, 1);
const playerVel = new THREE.Vector3();

// --- 灯油の滴と弾の段階 (回 12) ---
// 集めた滴の数が POWER_AT を超えると弾が強くなる (数・広がり・光)。3 段階まで。
const POWER_AT = [6, 15];
function powerFor(oil) { return oil >= POWER_AT[1] ? 3 : oil >= POWER_AT[0] ? 2 : 1; }
const POWER_ANGLES = [[0], [-0.05, 0.05], [-0.11, 0, 0.11]];   // 広がり (ラジアン)
const POWER_SCALE = [1, 1.08, 1.22];                            // 弾の大きさ (光)

// --- 点の倍率 (回 27・I26) ---
// 続けて倒すと倍率が上がる: 3/6/10/15 連続で ×2/×3/×4/×5 (上限 ×5)。
// 当たると (damagePlayer) ×1 に戻る。時間では下がらない (当たると戻るだけが仕掛け)。
const MULT_AT = [3, 6, 10, 15];
function multFor(streak) {
  let m = 1;
  for (let i = 0; i < MULT_AT.length; i++) if (streak >= MULT_AT[i]) m = i + 2;
  return m;
}

// --- 漕ぎの手応え (回 4) ---
const ACCEL = 38;          // 漕ぐ力 (加速度)
const MAX_SPEED = 9.5;     // 最高速度
const DRAG_MOVING = 1.4;   // 漕いでいる間の水の抵抗
const DRAG_IDLE = 3.2;     // 手を離すと水でゆっくり止まる (慣性で流れる)
let shoreSfx = 0;          // 岸への衝突音の間引き

// --- 滑り (K) と灯りの輪 (L) (回 5) ---
const SLIDE_SPEED = 26;    // 滑り中の速さ
const SLIDE_TIME = 0.3;    // 滑っている間 (無敵)
const SLIDE_CD = 1.0;      // 次の滑りまでの待ち
const RING_R = 9;          // 灯りの輪の半径
const LAMP_BASE = 135;     // 舟の灯りの基準の強さ (回 34: 110 → 135。夜の暗さの中で灯りのPOOL を主役にする)
let slideT = 0;
let slideCd = 0;

// --- 入力 ---
const keys = new Set();
const mouseNDC = new THREE.Vector2();
let mouseDown = false;
let mouseOnPlane = new THREE.Vector3();
let mouseActive = false;
const raycaster = new THREE.Raycaster();
const waterPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

addEventListener('keydown', (e) => {
  if (e.repeat) return;
  const k = e.key.toLowerCase();
  keys.add(k);
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  if (k === 'enter' || k === ' ') {
    // Enter・クリック・Space で始める/やり直す。クリアの場面中は Enter/Space でスキップ (回 16)
    if (S.winSeq) S.winSeq.t = 99;
    else advance();
  }
  if (k === 'k') trySlide();
  if (k === 'l') tryRing();
  sfx.ensure();
});
addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
addEventListener('mousemove', (e) => {
  mouseNDC.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  mouseActive = true;
});
addEventListener('mousedown', () => { mouseDown = true; sfx.ensure(); advance(); });
addEventListener('mouseup', () => { mouseDown = false; });
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
  postfx.setSize(innerWidth, innerHeight);
  particles.setViewportScale(renderer.domElement.height * 0.5);
});

let overLock = 0;   // やられてから少し間はやり直しの入力を受け付けない (誤クリック防止)

function advance() {
  if (overLock > 0) return;
  if (S.phase === 'title' || S.phase === 'gameOver' || S.phase === 'victory') startGame();
}

// --- HUD ---
const $ = (id) => document.getElementById(id);
const hudEl = $('hud'), titleEl = $('title'), overEl = $('over'), bannerEl = $('banner');
const bannerMainEl = $('banner-main'), bannerSubEl = $('banner-sub');
let bannerTimer = 0;

function showBanner(text, sub = '', dur = 1.8) {
  bannerMainEl.textContent = text;
  bannerSubEl.textContent = sub;
  bannerEl.style.opacity = 1;
  bannerTimer = dur;
  // 表示のたびに小さい入り直しアニメを再生する (element の reflow で Animation を再トリガ)
  bannerMainEl.style.animation = 'none';
  void bannerMainEl.offsetWidth;
  bannerMainEl.style.animation = '';
}

// --- 短い知らせ (回 28・I27) ---
// 灯芯が減った・弾の段階が上がった・大きな敵の段が変わったを短い文字で出す。
// 札は 1 つずつ (queue 所以し重ならない)。短く見せてすぐ消える (表示 ~1.15 秒 + フェード)。
// 波の始まり・波越え・ボス出現・クリアの場面の big banner (上・32%) とは別の場所
// (下中央) なので、両方が同時に出ても重ならない。
// --- 短い知らせの-begin --- (test-notice.mjs がこのブロックを取り出す)
const noticeEl = $('notice'), noticeTextEl = $('notice-text');
const NOTICE_SHOW = 1.15;   // 表示する秒数 (すぐ消える)
const NOTICE_FADE = 0.3;    // 消えてから次を出すまでの待ち (CSS のフェード 0.22 秒 + 余白)
const NOTICE_MAX = 3;       // 待ちの上限 (超えたら古い物を捨てて新しい方を優先)
const noticeQueue = [];
let noticeCur = null;       // { t } 表示中の残り時間 (null なら非表示)
let noticeGap = 0;          // フェード待ち

function notify(text, kind = 'info', dur = NOTICE_SHOW) {
  if (!text) return;
  if (noticeQueue.length >= NOTICE_MAX) noticeQueue.shift();   // 古い物を捨てる
  noticeQueue.push({ text: String(text), kind, dur });
}

function clearNotices() {
  noticeQueue.length = 0;
  noticeCur = null;
  noticeGap = 0;
  noticeEl.classList.remove('show');
  noticeEl.classList.remove('hurt');
  noticeEl.classList.remove('power');
  noticeEl.classList.remove('boss');
}

function updateNotices(dt) {
  if (noticeCur) {
    noticeCur.t -= dt;
    if (noticeCur.t <= 0) {
      noticeEl.classList.remove('show');   // CSS がフェードアウトする
      noticeCur = null;
      noticeGap = NOTICE_FADE;             // 消え切ってから次を出す (重ならない)
    }
    return;
  }
  if (noticeGap > 0) { noticeGap -= dt; return; }
  const n = noticeQueue.shift();
  if (!n) return;
  noticeCur = { t: n.dur };
  noticeTextEl.textContent = n.text;
  for (const k of ['hurt', 'power', 'boss']) noticeEl.classList.remove(k);
  if (n.kind !== 'info') noticeEl.classList.add(n.kind);
  // 入り直しアニメの再トリガ (banner と同じ reflow 手技)
  noticeEl.classList.remove('show');
  void noticeEl.offsetWidth;
  noticeEl.classList.add('show');
}
// --- 短い知らせの-end ---

// HUD のアイコン (回 10): 炎 (灯芯)・pip (弾の段階)・輪 (灯りの輪) を先に作っておき、
// 更新ではクラスと数字だけ変える (毎フレーム createElement しない)
const wickFlames = [], powerPips = [], ringIcons = [];
for (let i = 0; i < S.maxHp; i++) {
  const s = document.createElement('span');
  s.className = 'flame';
  $('h-wick').appendChild(s);
  wickFlames.push(s);
}
for (let i = 0; i < 3; i++) {
  const s = document.createElement('span');
  s.className = 'pip';
  $('h-power').appendChild(s);
  powerPips.push(s);
}
for (let i = 0; i < 3; i++) {
  const s = document.createElement('span');
  s.className = 'ring';
  $('h-bursts').appendChild(s);
  ringIcons.push(s);
}

let bossBarOn = false;   // 体力の棒の表示状態のキャッシュ (回 14)
let multShown = 1;       // 倍率の表示のキャッシュ (回 27・はじみの再トリガ用)
function updateHud() {
  $('h-wave').textContent = S.wave;
  $('h-kills').textContent = S.defeated;
  $('h-score').textContent = S.score;
  // 倍率 (回 27): 続けて倒すと上がる。替わった時だけ小さいはじみを再生する
  $('h-mult').textContent = '×' + S.mult;
  $('h-streak').textContent = S.streak > 0 ? `連続 ${S.streak}` : '';
  $('h-mult').classList.toggle('hot', S.mult > 1);
  if (S.mult !== multShown) {
    multShown = S.mult;
    const m = $('h-mult');
    m.classList.toggle('pop', false);
    void m.offsetWidth;
    m.classList.toggle('pop', true);
  }
  for (let i = 0; i < wickFlames.length; i++) wickFlames[i].classList.toggle('off', i >= S.hp);
  // 無敵の間 (I24): 灯芯の炎を速くまたたかせて「今守られている」を読ませる (CSS の #h-wick.hurt)
  $('h-wick').classList.toggle('hurt', S.invincible > 0);
  $('h-oil').textContent = S.oil;
  for (let i = 0; i < powerPips.length; i++) powerPips[i].classList.toggle('on', i < S.power);
  $('h-power-lv').textContent = `${S.power} 段`;
  for (let i = 0; i < ringIcons.length; i++) ringIcons[i].classList.toggle('off', i >= S.bursts);
  // 大霧貝の体力の棒 (回 14): ボスがいる間だけ上中央に出す
  const bossOn = S.phase === 'boss' && S.boss !== null && S.boss.state === 'alive';
  if (bossOn !== bossBarOn) {
    bossBarOn = bossOn;
    $('hud-boss').style.display = bossOn ? 'block' : 'none';
  }
  if (bossOn) $('h-bossfill').style.width = (100 * S.boss.hp / S.boss.maxHp).toFixed(1) + '%';
}

// --- 流れ ---
function startGame() {
  S.phase = 'play';
  S.wave = 1; S.hp = S.maxHp; S.score = 0; S.defeated = 0;
  S.streak = 0; S.mult = 1;   // 倍率もリセット (回 27)
  S.oil = 0; S.power = 1; S.bursts = 3; S.shotsFired = 0;
  S.invincible = 0; S.shake = 0;
  S.boss = null; S.bossPending = 0; S.bossTier = 1;
  S.bossPhase2Shown = false; S.winSeq = null; S.victoryCam = false;   // クリアの場面も戻す (回 16)
  // 前の遊びの残りをリセット (回 31 の通し確かめの発見): 速さ・滑り・撃ち待ち・櫂などを
  // 次の遊びに持ち越さない (負け/クリアの瞬間にキーを押していたり滑っていたりしても、
  // 新しい舟は静止した所から出られる)
  playerVel.set(0, 0, 0);
  slideT = 0; slideCd = 0;
  keys.clear();
  S.fireCooldown = 0; S.hurtT = 0; S.muzzleT = 0; S.recoil = 0;
  S.lampFlash = 0; S.rowAmt = 0; S.rowPhase = 0;
  S.wakeTimer = 0; S.ghostTimer = 0;
  bullets.clearAll();   // 前の遊びの弾を次の遊びへ持ち越さない (回 31)
  world.resetLighthouse();
  world.setFogClear(1);
  world.setFogDensity(fogDensityForWave(1), true);   // 霧の濃さも 1 波目に戻る (回 21)
  playerPos.set(0, 0, 8);
  // カメラの目線もリセット (回 20): 前の回の灯台の絵や引いた倍率を残さない
  camLook.set(playerPos.x, 0, playerPos.z);
  aimLead.set(0, 0, 0);
  camPull = 1;
  for (const e of enemies) e.dispose();
  enemies.length = 0;
  enemyBullets.clearAll();
  drops.clearAll();
  clearNotices();   // 知らせの札と待ちを空にする (回 28)
  bullets.mat.emissiveIntensity = 4.5;   // 弾の光を 1 段目に戻す
  titleEl.style.display = 'none';
  overEl.style.display = 'none';
  hudEl.style.display = 'block';
  sfx.startMusic();   // 曲「霧夜の航路」(回 18)。プレイ中はループ
  startWave();
}

// 霧の濃さ (回 21): 波が進むほど濃くなる (1 波 0.7 → 8 波 1.6)。
// world.setFogDensity がなめらかに追うので、波の変わり目に霧がゆっくり浓くなる。
function fogDensityForWave(w) {
  return 0.7 + (Math.min(w, S.waves) - 1) / (S.waves - 1) * 0.9;
}

function startWave() {
  S.spawnQueue = buildWave(S.wave);
  S.spawnTimer = 0.9;   // 表示を読んでから最初の敵が現れる
  S.bursts = Math.min(3, S.bursts + 1);   // 波ごとに灯りの輪が 1 回戻る
  world.setFogDensity(fogDensityForWave(S.wave));
  const info = WAVE_INFO[S.wave] || {};
  showBanner(`第 ${S.wave} 波・${info.name || ''}`, info.sub || '', 2.0);
  sfx.wave();
}

// クリアの場面 (回 16): 最後の大きな敵が倒れたあとの演出。
// 霧が晴れ、沖の灯台に火がともり、カメラが灯台へ向く。終わると勝敗画面へ。
// phase は 'boss' のままでよい (RULES の phase の種類を変えない)。Enter/Space でスキップ。
function startVictory() {
  S.winSeq = { t: 0, lit: false };
  showBanner('霧が晴れていく…', '沖で、何かが光りはじめる', 2.8);
}

function updateVictory(dt) {
  const w = S.winSeq;
  w.t += dt;
  if (!w.lit && w.t >= 1.6) {
    w.lit = true;
    world.igniteLighthouse();
    sfx.lighthouse();
    showBanner('灯台に火がともった', '環礁にもう一度、灯がもどった', 2.6);
  }
  if (w.lit) world.setFogClear(Math.max(0, 1 - (w.t - 1.6) / 3.5));   // 4 秒かけて霧が晴れる
  if (w.t >= 7.5) {
    S.winSeq = null;
    S.victoryCam = true;   // 勝敗画面でも灯台の絵を続ける
    endGame(true);
  }
}

function endGame(win) {
  S.phase = win ? 'victory' : 'gameOver';
  overLock = 0.6;
  clearNotices();   // 札は勝敗画面では出さない (回 28)
  sfx.stopMusic();   // 曲を静かに止めてから勝敗の音 (回 18)
  // 札の表示 (回 17): 題字・一行・灯芯・成績。負けは霧蘇・全部灰、クリアは蛍火・残った灯芯だけ灯る
  $('over-title').textContent = win ? '環礁に灯がもどった' : '灯芯が消えた';
  $('over-flavor').textContent = win
    ? '灯台の光が、環礁の霧を晴らした。'
    : '霧が、舟の小さな灯りを吞んだ…';
  $('over-score').textContent = S.score;
  $('over-kills').textContent = S.defeated;
  $('over-wave').textContent = `${S.wave} / ${S.waves}`;
  const fl = $('over-flames').children;
  for (let i = 0; i < fl.length; i++) fl[i].classList.toggle('off', win ? i >= S.hp : true);
  overEl.classList.toggle('win', win);
  overEl.classList.toggle('lose', !win);
  overEl.style.display = 'flex';
  if (win) sfx.clear(); else sfx.over();
}

// K: 素早く横へ滑る (今向いている向き・動いていなければ舟の向きへ)
function trySlide() {
  if ((S.phase !== 'play' && S.phase !== 'boss') || slideCd > 0) return;
  slideCd = SLIDE_CD;
  slideT = SLIDE_TIME;
  let dx = playerVel.x, dz = playerVel.z;
  if (dx * dx + dz * dz < 0.5) {
    dx = Math.sin(boat.group.rotation.y);
    dz = Math.cos(boat.group.rotation.y);
  }
  const l = Math.hypot(dx, dz) || 1;
  playerVel.x = dx / l * SLIDE_SPEED;
  playerVel.z = dz / l * SLIDE_SPEED;
  S.ghostTimer = 0;
  particles.burst(playerPos, 0xcfe0f5, 14, 3, 0.5);
  sfx.slide();
}

// L: 灯りの輪 (周りの敵の弾を消し・近くの敵を押し返す・3 回まで)
function tryRing() {
  if ((S.phase !== 'play' && S.phase !== 'boss') || S.bursts <= 0) return;
  S.bursts--;
  rings.fire(playerPos.x, playerPos.z, RING_R);
  S.lampFlash = 0.3;
  sfx.ring();
  // 敵の弾を消す (半径の中)
  for (const b of enemyBullets.items) {
    if (!b.active) continue;
    const dx = b.mesh.position.x - playerPos.x, dz = b.mesh.position.z - playerPos.z;
    if (dx * dx + dz * dz < RING_R * RING_R) {
      particles.burst(b.mesh.position, COLORS.tsukige, 6, 2.5, 0.4);
      enemyBullets.release(b);
    }
  }
  // 近くの敵を押し返す (近いほど強く)
  for (const e of enemies) {
    if (e.state !== 'alive') continue;
    const dx = e.group.position.x - playerPos.x;
    const dz = e.group.position.z - playerPos.z;
    const d = Math.hypot(dx, dz);
    if (d < RING_R && d > 0.01) {
      e.push(dx / d, dz / d, 15 * (1.2 - d / RING_R));
    }
  }
}

// 出現 (spec: { type, angle?, gap? }・waves.js のパターンが与える)
function spawnEnemy(spec) {
  const a = spec.angle !== undefined ? spec.angle : Math.random() * Math.PI * 2;
  const x = Math.cos(a) * SPAWN_R, z = Math.sin(a) * SPAWN_R;
  if (spec.type === 'jelly') {
    const speed = 2.0 + S.wave * 0.15 + Math.random() * 0.5;
    enemies.push(new Jelly(scene, x, z, speed));
  } else if (spec.type === 'turret') {
    enemies.push(new Turret(scene, x, z));
  } else if (spec.type === 'flock') {
    spawnFlock(a);
  } else if (spec.type === 'shell') {
    enemies.push(new Shell(scene, x, z));
  }
}

// 影ウミツバメの群れ: V 列で礁湖を横切る (5 羽・baseAngle の方角から向こうへ)
function spawnFlock(baseAngle) {
  const a = baseAngle;
  const dirX = Math.cos(a), dirZ = Math.sin(a);
  const perpX = -dirZ, perpZ = dirX;
  const off = (Math.random() * 2 - 1) * 22;   // 中心からの横ズレ (舟の近くを通る sometimes)
  const startR = SPAWN_R + 14;
  const speed = 6.2 + S.wave * 0.25;   // 回 32: 7 + wave*0.3 → 6.2 + wave*0.25 (横切りを少し遅く)
  const total = startR * 2 + 10;
  const n = 5;
  // 回 24: 群れで羽ばたきの位相を共有する (行ごとに少しずらすので V 列を波が走る)
  const flockPhase = Math.random() * Math.PI * 2;
  for (let i = 0; i < n; i++) {
    const row = Math.ceil(i / 2);
    const side = i % 2 === 0 ? -1 : 1;
    const bx = perpX * off - dirX * startR - dirX * row * 2.2 + perpX * side * row * 1.8;
    const bz = perpZ * off - dirZ * startR - dirZ * row * 2.2 + perpZ * side * row * 1.8;
    enemies.push(new Bird(scene, {
      sx: bx, sz: bz, dx: dirX, dz: dirZ, speed,
      total, phase: flockPhase + row * 0.55,
    }));
  }
}

// 倒した時の処理 (点・霧消え・くらげは小さく分かれる)
function onDefeat(e) {
  S.defeated++;
  // 倍率 (回 27): 続けて倒すと上がる。上がった後の倍率で得点する
  S.streak++;
  S.mult = multFor(S.streak);
  S.score += e.score * S.mult;
  sfx.die();
  const jp = e.group.position;
  particles.burst(jp, COLORS.kiri, 16, 4.5, 0.7);
  // 敵が霧になって消える (回 13): 本体の大きさ按比例でやわらかな霧の粒がほどける。
  // 強い敵は他の色も混える (砲台=珊瑚の鉄粉・渦殻=月影の水霧)。
  if (e.kind === 'boss') {
    // 大霧貝 (回 14): 大きな霧と光、滴はたくさん。倒れたら次の波へ (8 波目なら勝利)
    particles.mist(jp, COLORS.kiri, 40, { speed: 2.2, size: 1.4, sizeEnd: 3.2, alpha: 0.4, life: 1.6 });
    particles.burst(jp, COLORS.tsukige, 24, 6.5, 0.9);
    particles.burst(jp, COLORS.hotarubi, 16, 5, 0.8);
    for (let i = 0; i < 8; i++) {
      drops.spawn(jp.x + (Math.random() - 0.5) * 2.4, jp.z + (Math.random() - 0.5) * 2.4);
    }
    S.boss = null;
    if (S.wave >= S.waves) { startVictory(); return; }   // 回 16: すぐ勝敗画面でなく演出へ
    S.wave++;
    S.phase = 'play';
    startWave();
    return;
  }
  const mistN = e.kind === 'jelly' ? (e.small ? 8 : 16)
    : e.kind === 'turret' ? 14 : e.kind === 'shell' ? 16 : 10;
  const mistSize = 0.55 * (e.radius || 1);
  particles.mist(jp, COLORS.kiri, mistN, { speed: 1.4, size: mistSize, sizeEnd: mistSize * 2.2, alpha: 0.4, life: 1.1 });
  if (e.kind === 'turret') particles.burst(jp, COLORS.sango, 8, 3, 0.5);
  if (e.kind === 'shell') particles.burst(jp, COLORS.tsukige, 8, 3, 0.5);
  // 灯油の滴を落とす (回 12): 強い敵ほど多く落とす
  const dropN = e.kind === 'jelly' ? (e.small ? 1 : 2)
    : e.kind === 'turret' ? 3 : e.kind === 'shell' ? 4 : 1;
  for (let i = 0; i < dropN; i++) {
    drops.spawn(jp.x + (Math.random() - 0.5) * 1.2, jp.z + (Math.random() - 0.5) * 1.2);
  }
  if (e.kind === 'jelly' && !e.small && enemies.length < 36) {
    // RULES: 霧くらげは倒すと小さく分かれる (多すぎると draw call が圧迫するので上限)
    for (const s of [-1, 1]) {
      const sj = new Jelly(scene, jp.x + s * 0.9, jp.z + (Math.random() - 0.5) * 0.9,
        e.speed + 1.6, true);
      enemies.push(sj);
    }
  }
}

// 被弾後の無敵 (I24・RULES「1 秒の無敵」)。灯りはこの間またたき、終わりに近づくほど静まる。
const HURT_INVINCIBLE = 1.0;

function damagePlayer() {
  if (S.winSeq) return;   // クリアの場面は無敵 (演出中に負け画面へ戻らない)
  if (S.invincible > 0 || slideT > 0) return;   // 無敵の間と滑りの間は無敵
  S.hp--;
  // 知らせ (回 28・I27): 灯芯が減ったを短い文字で (最後の 1 本では警告に変える)
  notify(S.hp === 1 ? '灯芯、一本だけ' : '灯芯が一本消えた', 'hurt');
  // 倍率は当たるまで続く (回 27): 当たると ×1 に戻る (無敵中・滑り中は上のガードで通らない)
  S.streak = 0; S.mult = 1;
  S.invincible = HURT_INVINCIBLE;
  S.shake = 0.6;
  S.hurtT = 0.5;           // 船体が珊瑚色にまたたく (回 6)
  sfx.hurt();
  particles.flash(playerPos, COLORS.sango, 2.4, 0.3);   // 被弾の光 (回 13)
  particles.burst(playerPos, COLORS.sango, 22, 5);
  if (S.hp <= 0) endGame(false);
}

// --- 更新 ---
// 時刻 (回 33): THREE.Clock は three r183 で deprecated (生成時に console の警告が出る)。
// performance.now() の差を自分で測るやっすいタイマーに置き換えた。
// dt の clamp (0.05) と elapsed の数え方は従来と同一 (動きと当たりは変えない)。
let lastFrame = performance.now();
let elapsed = 0;

function lerpAngle(a, b, k) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return a + d * k;
}

function updatePlay(dt) {
  // 移動 (8 方向)
  let ix = 0, iz = 0;
  if (keys.has('w')) iz -= 1;
  if (keys.has('s')) iz += 1;
  if (keys.has('a')) ix -= 1;
  if (keys.has('d')) ix += 1;
  const moving = ix !== 0 || iz !== 0;
  if (moving) {
    // 慣性: 押すと少しずつ速くなる (即最大速度にならない)
    const l = Math.hypot(ix, iz);
    playerVel.x += (ix / l) * ACCEL * dt;
    playerVel.z += (iz / l) * ACCEL * dt;
    const damp = Math.exp(-DRAG_MOVING * dt);
    playerVel.x *= damp; playerVel.z *= damp;
    const sp = Math.hypot(playerVel.x, playerVel.z);
    if (sp > MAX_SPEED && slideT <= 0) {   // 滑りは最高速度を超えて出る
      playerVel.x *= MAX_SPEED / sp;
      playerVel.z *= MAX_SPEED / sp;
    }
  } else {
    // 手を離しても水抵抗で止まるまで流れる
    const damp = Math.exp(-DRAG_IDLE * dt);
    playerVel.x *= damp; playerVel.z *= damp;
    if (playerVel.lengthSq() < 0.0004) playerVel.set(0, 0, 0);
  }
  playerPos.addScaledVector(playerVel, dt);

  // 岸 (島のリング) で止まる: 外側への成分を消して岸沿いに滑る
  shoreSfx = Math.max(0, shoreSfx - dt);
  const rr = Math.hypot(playerPos.x, playerPos.z);
  if (rr > PLAY_R) {
    const nx = playerPos.x / rr, nz = playerPos.z / rr;
    playerPos.x = nx * PLAY_R;
    playerPos.z = nz * PLAY_R;
    const vr = playerVel.x * nx + playerVel.z * nz;
    if (vr > 0) {
      playerVel.x -= nx * vr;
      playerVel.z -= nz * vr;
      if (vr > 2.5) {
        particles.burst(playerPos, 0xcfe0f5, Math.min(10, Math.round(vr * 2)), 2.2, 0.5);
        if (shoreSfx <= 0) { shoreSfx = 0.4; sfx.bump(); }
      }
    }
  }

  // 狙い
  let hasArrow = false;
  let ax = 0, az = 0;
  if (keys.has('arrowleft')) { ax -= 1; hasArrow = true; }
  if (keys.has('arrowright')) { ax += 1; hasArrow = true; }
  if (keys.has('arrowup')) { az -= 1; hasArrow = true; }
  if (keys.has('arrowdown')) { az += 1; hasArrow = true; }
  if (hasArrow) {
    aimDir.set(ax, 0, az).normalize();
    mouseActive = false;
  } else if (mouseActive) {
    raycaster.setFromCamera(mouseNDC, camera);
    if (raycaster.ray.intersectPlane(waterPlane, mouseOnPlane)) {
      const dx = mouseOnPlane.x - playerPos.x, dz = mouseOnPlane.z - playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d > 0.5) aimDir.set(dx / d, 0, dz / d);
    }
  }

  // 撃つ (J かクリック・押しっぱなし)
  // 弾の段階 (回 12): 数 (1/2/3 発)・広がり・光 (大きさと emissive) が power で変わる。
  // shotsFired は「引いた回数」のまま数える (点検の口径を変えない)。
  S.fireCooldown -= dt;
  if ((keys.has('j') || mouseDown) && S.fireCooldown <= 0) {
    S.fireCooldown = 0.15;
    S.shotsFired++;
    const ox = playerPos.x + aimDir.x * 1.4;
    const oz = playerPos.z + aimDir.z * 1.4;
    const angs = POWER_ANGLES[S.power - 1] || POWER_ANGLES[0];
    const scale = POWER_SCALE[S.power - 1] || 1;
    const perpX = -aimDir.z, perpZ = aimDir.x;
    for (let i = 0; i < angs.length; i++) {
      const a = angs[i];
      const ca = Math.cos(a), sa = Math.sin(a);
      const dx = aimDir.x * ca - aimDir.z * sa;
      const dz = aimDir.x * sa + aimDir.z * ca;
      const off = i - (angs.length - 1) / 2;
      bullets.fire(ox + perpX * off * 0.3, oz + perpZ * off * 0.3, dx, dz, 30, scale);
    }
    S.lampFlash = S.power >= 3 ? 0.16 : 0.12;   // 3 段目は灯りが少し強く
    S.recoil = 1;          // 舟が少し後ろへ引く (回 6)
    S.muzzleT = 0.09;      // 舟首で閃光
    sfx.shoot();
  }

  // 船の向きと揺れ
  let face = null;
  if (keys.has('j') || mouseDown || aimDir.lengthSq() > 0) {
    if (hasArrow || mouseActive) face = Math.atan2(aimDir.x, aimDir.z);
  }
  if (face === null && moving) face = Math.atan2(playerVel.x, playerVel.z);
  if (face !== null) boat.group.rotation.y = lerpAngle(boat.group.rotation.y, face, 1 - Math.exp(-10 * dt));
  boat.group.position.set(playerPos.x, 0.06 * Math.sin(elapsed * 2.1), playerPos.z);
  // 進む向きへ傾く: 速度を「舟の向きから見て前/横」に分けて傾ける
  const hd = boat.group.rotation.y;
  const fwd = playerVel.x * Math.sin(hd) + playerVel.z * Math.cos(hd);
  const lat = playerVel.x * Math.cos(hd) - playerVel.z * Math.sin(hd);
  const tiltK = 1 - Math.exp(-8 * dt);
  boat.inner.rotation.z = THREE.MathUtils.lerp(
    boat.inner.rotation.z,
    THREE.MathUtils.clamp(-lat * 0.035, -0.28, 0.28) + 0.02 * Math.sin(elapsed * 1.3),
    tiltK);
  boat.inner.rotation.x = THREE.MathUtils.lerp(
    boat.inner.rotation.x,
    THREE.MathUtils.clamp(-fwd * 0.02, -0.2, 0.2) + 0.03 * Math.sin(elapsed * 1.7)
      + (slideT > 0 ? -0.14 : 0),   // 滑り中は船首を持ち上げる (回 6)
    tiltK);

  // 櫂を漕ぐ (回 6): 速いほど速く、止まるとゆっくり元の位置へ
  const speed = Math.hypot(playerVel.x, playerVel.z);
  S.rowAmt = THREE.MathUtils.lerp(S.rowAmt, moving ? 1 : 0, 1 - Math.exp(-4 * dt));
  if (moving) S.rowPhase += dt * (4 + speed * 0.7);

  // 航跡の泡 (回 6): 船尾の泡 + 船首から外へ分かれる V の泡
  S.wakeTimer -= dt;
  if (moving && S.wakeTimer <= 0) {
    S.wakeTimer = slideT > 0 ? 0.03 : 0.05;
    const sy = Math.sin(boat.group.rotation.y), cy = Math.cos(boat.group.rotation.y);
    const n = slideT > 0 ? 3 : 1;
    // 船尾の泡 (回 13): 大きくてゆっくり広がりながら消える (前の版は同じ大きさで突然消えた)
    for (let i = 0; i < n; i++) {
      const bx = playerPos.x - sy * 1.9 + (Math.random() - 0.5) * 0.6;
      const bz = playerPos.z - cy * 1.9 + (Math.random() - 0.5) * 0.6;
      particles.spawn(bx, 0.15, bz,
        (Math.random() - 0.5) * 0.6 - sy * 1.2, 0.3, (Math.random() - 0.5) * 0.6 - cy * 1.2,
        0xcfe0f5, slideT > 0 ? 1.0 : 0.85,
        { size: 0.34, sizeEnd: 0.66, alpha: 0.5, drag: 0.9 });
    }
    // 船首から両側へ分かれる V の泡 (回 13): 少し小さめ・長め
    for (const s of [-1, 1]) {
      const px = playerPos.x + sy * 1.6 + cy * 0.5 * s;
      const pz = playerPos.z + cy * 1.6 - sy * 0.5 * s;
      particles.spawn(px, 0.12, pz,
        cy * 0.9 * s - sy * 0.5, 0.25, -sy * 0.9 * s - cy * 0.5, 0xcfe0f5, 0.65,
        { size: 0.26, sizeEnd: 0.52, alpha: 0.45, drag: 0.9 });
    }
  }

  // 滑りの残像と待ち時間
  slideT = Math.max(0, slideT - dt);
  slideCd = Math.max(0, slideCd - dt);
  if (slideT > 0) {
    S.ghostTimer -= dt;
    if (S.ghostTimer <= 0) {
      S.ghostTimer = 0.045;
      ghosts.spawn(boat.group.position, boat.group.rotation.y);
    }
  }

  // 灯りの明滅 (撃つと強くなる・被弾後はまたたく)
  S.lampFlash = Math.max(0, S.lampFlash - dt);
  S.invincible = Math.max(0, S.invincible - dt);
  let lampI = LAMP_BASE;
  if (S.lampFlash > 0) lampI = LAMP_BASE * 1.75;
  if (slideT > 0) lampI *= 1.25;
  if (S.invincible > 0) {
    // 被弾またたき (I24): 当たった直後は強く (0.35/1.2)、無敵 1 秒の終わりに近づくほど 1 へ収束する
    const k = S.invincible / HURT_INVINCIBLE;
    lampI *= (Math.sin(elapsed * 40) > 0 ? 1 - 0.65 * k : 1 + 0.2 * k);
  }
  boat.lanternLight.intensity = lampI;
  boat.lantern.material.emissiveIntensity = lampI / 14;

  // 弾と尾 (回 13): 弾の通ったあとに蛍火色の粒が細りながら残る (comet の尾)。
  // 粒は 1 つの Points に入る (fx.js)。間隔を固定して速さと関係なく均等になる。
  bullets.update(dt);
  for (const b of bullets.items) {
    if (!b.active) continue;
    b.trailT -= dt;
    if (b.trailT <= 0) {
      b.trailT = 0.016;
      const sc = b.mesh.scale.x;
      particles.spawn(
        b.mesh.position.x, 0.55, b.mesh.position.z,
        b.vel.x * 0.05, 0.12, b.vel.z * 0.05, 0xffc878, 0.2,
        { size: 0.3 * sc, sizeEnd: 0.03, alpha: 0.75, drag: 0.88 });
    }
  }

  // 灯油の滴 (回 12): 吸い寄せられて集まる。集めた数が oil に入り、段階が上がれば弾が強くなる。
  const got = drops.update(dt, playerPos);
  if (got > 0) {
    S.oil += got;
    sfx.pickup();
    particles.burst(playerPos, COLORS.hotarubi, 6 + got * 2, 2.6, 0.4);
    const np = powerFor(S.oil);
    if (np > S.power) {
      S.power = np;
      bullets.mat.emissiveIntensity = 4.5 + (np - 1) * 1.1;   // 光も段階で強くなる
      // 知らせ (回 28・I27): 短い札に出す (big banner と取り合わないようにした)
      notify(`弾が ${np} 段に — ${np === 3 ? '蛍火が三つに広がる' : '蛍火が二つに分かれる'}`, 'power');
      S.lampFlash = 0.3;
      sfx.powerUp();
    }
  }

  // 敵の弾 (動く・舟との当たり)
  enemyBullets.update(dt);
  for (const b of enemyBullets.items) {
    if (!b.active) continue;
    const dx = b.mesh.position.x - playerPos.x, dz = b.mesh.position.z - playerPos.z;
    if (dx * dx + dz * dz < 0.85 * 0.85) {
      enemyBullets.release(b);
      damagePlayer();
    }
  }

  // 敵
  S.spawnTimer -= dt;
  if (S.spawnQueue.length > 0 && S.spawnTimer <= 0) {
    const spec = S.spawnQueue.shift();
    S.spawnTimer = spec.gap !== undefined ? spec.gap : 0.8;   // 波ごとの間隔 (回 9)
    spawnEnemy(spec);
  }
  for (let i = enemies.length - 1; i >= 0; i--) {
    const e = enemies[i];
    const alive = e.update(dt, elapsed, playerPos, enemyCtx);
    if (!alive) { e.dispose(); enemies.splice(i, 1); continue; }
    if (e.state !== 'alive') continue;

    // 弾との当たり
    const jp = e.group.position;
    for (const b of bullets.items) {
      if (!b.active) continue;
      const dx = b.mesh.position.x - jp.x, dz = b.mesh.position.z - jp.z;
      if (dx * dx + dz * dz < e.radius * e.radius) {
        bullets.release(b);
        if (e.kind === 'boss' && !e.vulnerable()) {
          // 閉じた殻は弾を弾く (回 14): 火花と音だけ。ダメージは入らない
          sfx.clack();
          e.clackT = 0.18;
          particles.flash(b.mesh.position, 0xdceafc, 1.3, 0.18);
          particles.burst(jp, COLORS.tsukige, 6, 3.2, 0.3);
        } else {
          sfx.hit();
          // 当たった時の粒と光 (回 13): ぱっと広がる光 + 霧の粒が少し舞う
          particles.flash(b.mesh.position, 0xfff0d8, 1.5, 0.2);
          particles.burst(jp, COLORS.kiri, 8, 3.5, 0.4);
          particles.mist(jp, COLORS.kiri, 3, { speed: 0.8, size: 0.5, sizeEnd: 1.1, alpha: 0.3, life: 0.5 });
          if (e.hit()) {
            e.kill();
            onDefeat(e);
          }
        }
        break;
      }
    }

    // 触れると灯芯が減る (鳥は高い空を飛ぶので当たらない)
    if (e.kind !== 'bird') {
      const px = jp.x - playerPos.x, pz = jp.z - playerPos.z;
      const cr = e.radius + 0.85;
      if (px * px + pz * pz < cr * cr) {
        damagePlayer();
        if (e.kind === 'jelly') e.kill();
        else if (e.kind === 'shell') e.push(px, pz, 12);   // 突進した渦殻ははね返す
      }
    }
  }

  // 千年大霧貝の第 2 形態 (回 16): 殻が割れた時に表示と揺れで伝える (音は Boss 自身が鳴らす)
  // 回 28 (I27): 段が変わった知らせは短い札に出す (big banner と取り合わないようにした)
  if (S.boss && S.boss.phase2 && !S.bossPhase2Shown) {
    S.bossPhase2Shown = true;
    notify('殻が割れた — 霧の奔流だ', 'boss', 1.5);
    S.shake = Math.max(S.shake, 0.5);
  }

  // 大霧貝の出現 (回 14): 4 波と 8 波を越えた後の boss フェーズで上がる
  if (S.phase === 'boss' && S.bossPending > 0) {
    S.bossPending -= dt;
    if (S.bossPending <= 0) {
      const a = Math.random() * Math.PI * 2;
      const b = new Boss(scene, Math.cos(a) * 30, Math.sin(a) * 30, S.bossTier);
      enemies.push(b);
      S.boss = b;
      S.bossPhase2Shown = false;
      $('h-bossname').textContent = S.bossTier === 3 ? '千年大霧貝' : '大霧貝';
      sfx.boss();
      particles.mist(b.group.position, COLORS.kiri, 24, {
        speed: 2.4, size: 1.3, sizeEnd: 2.8, alpha: 0.4, life: 1.3,
      });
    }
  }

  // 波の進行
  if (S.phase === 'play' && S.spawnQueue.length === 0 && enemies.length === 0) {
    if (S.wave === 4 || S.wave === S.waves) {
      // RULES: 4 波目と 8 波目の後に大きな敵が出る (回 14)。
      // 8 波目の後は千年大霧貝 (回 16): tier 3。
      S.phase = 'boss';
      S.bossPending = 2.0;
      S.bossTier = S.wave === 4 ? 1 : 3;
      const isFinal = S.wave === S.waves;
      showBanner(isFinal ? '千年大霧貝が霧から上がる' : '大霧貝が霧から上がる',
        isFinal ? '殻が割れた時、霧の心が見える' : '殻を開いた時だけ珠が当たる', 2.6);
      sfx.boss();
    } else if (S.wave >= S.waves) {
      endGame(true);
    } else {
      S.phase = 'waveClear';
      S.waveTimer = 2.4;   // 波の間の短い休み (回 9)
      showBanner(`第 ${S.wave} 波を越えた`, '霧がまた集まる…', 2.0);
      sfx.clear();
    }
  }
  if (S.phase === 'waveClear') {
    S.waveTimer -= dt;
    if (S.waveTimer <= 0) {
      S.wave++;
      S.phase = 'play';
      startWave();
    }
  }
}

// 舟の部品ごとの動き (回 6): 櫂・小旗・反動・閃光・被弾フラッシュ
function updateBoatVisual(dt) {
  const row = Math.sin(S.rowPhase) * 0.38 * S.rowAmt;
  boat.oarR.rotation.y = -0.3 + row;
  boat.oarL.rotation.y = Math.PI + 0.3 - row;

  boat.flagPivot.rotation.y = 0.25 + Math.sin(elapsed * 6.5) * 0.35 + Math.sin(elapsed * 11.3) * 0.12;

  S.recoil *= Math.exp(-9 * dt);
  boat.inner.position.z = -0.12 * S.recoil;

  if (S.muzzleT > 0) {
    S.muzzleT -= dt;
    const k = Math.max(0, S.muzzleT / 0.09);
    boat.muzzle.visible = true;
    boat.muzzle.material.opacity = k * 0.85;
    boat.muzzle.scale.setScalar(0.6 + (1 - k) * 1.1);
  } else {
    boat.muzzle.visible = false;
  }

  if (S.hurtT > 0) {
    S.hurtT -= dt;
    boat.hullMat.emissiveIntensity = Math.max(0, S.hurtT) * 1.6;
  } else {
    boat.hullMat.emissiveIntensity = 0;
  }
}

// --- カメラ (回 20) ---
// 舟を滑らかに追う (ART)。狙きの向きの先を少し多く見せ、大きな敵では引く。
// 強い当たりでは少し揺らす (揺れの入口は enemyCtx.shake と damagePlayer)。
const AIM_LEAD = 3.4;    // 狙きの向きの先をどれだけ多く見せるか
const camLook = new THREE.Vector3(0, 0, 8);   // なめらかな目線の点 (舟の初期位置から)
const aimLead = new THREE.Vector3();           // なめらかな狙い先方面 (aimDir を追う)
let camPull = 1;         // 大きな敵で引く倍率 (なめらかに)

function updateCamera(dt) {
  // クリアの場面 (回 16): 舟の後ろから沖の灯台へ寄る。灯台の灯り (y 12.6) を見る。
  // 勝敗画面でも同じ絵を続ける (victoryCam)
  if (S.winSeq || S.victoryCam) {
    const bp = boat.group.position;
    let dx = -bp.x, dz = -105 - bp.z;
    const l = Math.hypot(dx, dz) || 1;
    dx /= l; dz /= l;
    const dest = new THREE.Vector3(bp.x - dx * 16, 15, bp.z - dz * 16);
    camera.position.lerp(dest, 1 - Math.exp(-1.1 * dt));
    camera.lookAt(0, 11.5, -105);
    return;
  }
  const target = new THREE.Vector3(playerPos.x, 0, playerPos.z);
  let desired, look;
  if (S.phase === 'title') {
    // タイトル (回 17): カメラが環礁の上をゆっくり回る。島リングと礁湖と沖の灯台を見る。
    // 一周 約 2.3 分 (0.045 rad/s)。高さはゆっくり上下して絵が動かしすぎない。
    const a = elapsed * 0.045 + TITLE_CAM_A0;
    desired = new THREE.Vector3(
      Math.sin(a) * TITLE_CAM_R,
      TITLE_CAM_Y + Math.sin(elapsed * 0.11) * 2.5,
      Math.cos(a) * TITLE_CAM_R);
    look = new THREE.Vector3(0, 1, 0);
    camLook.copy(look);   // 同期しておく (回 20): タイトルからプレイへ戻るときの目線の振れを防ぐ
  } else {
    // 大きな敵では引く (ART・回 14 → 回 20 なめらかに):
    // 千年貝はもっと大きいので少し多めに引く。倍率をなめらかにして、
    // ボスの出現/消滅のとき画面がパタンと跳ねないようにする。
    const bossPull = (S.phase === 'boss' && S.boss) ? (S.boss.tier === 3 ? 1.42 : 1.32) : 1;
    camPull += (bossPull - camPull) * (1 - Math.exp(-2.5 * dt));
    // 狙い先方面 (回 20): 狙きの向きをなめらかに追って、その先を少し多く見せる。
    // 舟の位置にも少し足すので、画面全体が狙う方へ寄る (撃つと前が見える)。
    const lk = 1 - Math.exp(-5 * dt);
    aimLead.x += (aimDir.x * AIM_LEAD - aimLead.x) * lk;
    aimLead.z += (aimDir.z * AIM_LEAD - aimLead.z) * lk;
    // 進み方向へ少し先を見て、速さの感じを出す (回 4 から)
    desired = target.clone().add(CAM_OFFSET.clone().multiplyScalar(camPull));
    desired.x += playerVel.x * 0.22 + aimLead.x * 0.4;
    desired.z += playerVel.z * 0.22 + aimLead.z * 0.4;
    look = new THREE.Vector3(
      playerPos.x + aimLead.x, 0, playerPos.z + aimLead.z);
    // 目線もなめらかに追う (回 20): 狙いが急に替わっても視点がパタンと飛ばない
    camLook.lerp(look, 1 - Math.exp(-7 * dt));
  }
  // 滑らかに追尾 (回 20): 位置の追従を少しだけ締める (滑り中の遅れを減らす)
  const k = 1 - Math.exp(-5 * dt);
  camera.position.lerp(desired, S.phase === 'title' ? 0.03 : k);
  // 強い当たりでの揺れ (ART・回 20): 視点が揺れ、カメラ位置も少しだけ揺れる
  S.shake = Math.max(0, S.shake - dt * 1.8);
  const sh = S.shake * S.shake * 0.9;
  camera.lookAt(
    camLook.x + (Math.random() - 0.5) * sh,
    camLook.y + 0.5 + (Math.random() - 0.5) * sh * 0.5,
    camLook.z + (Math.random() - 0.5) * sh);
  if (sh > 0.002) {
    camera.position.x += (Math.random() - 0.5) * sh * 0.35;
    camera.position.y += (Math.random() - 0.5) * sh * 0.25;
  }
}

function loop() {
  requestAnimationFrame(loop);
  const now = performance.now();
  const dt = Math.min((now - lastFrame) / 1000, 0.05);
  lastFrame = now;
  elapsed += dt;
  overLock = Math.max(0, overLock - dt);

  world.update(elapsed, dt);
  updateBoatVisual(dt);
  particles.update(dt);
  rings.update(dt);
  ghosts.update(dt);

  if (S.phase === 'play' || S.phase === 'waveClear' || S.phase === 'boss') {
    updatePlay(dt);
  } else if (S.phase === 'title') {
    // 待機中の舟: その場で揺れる
    boat.group.position.set(playerPos.x, 0.06 * Math.sin(elapsed * 2.1), playerPos.z);
    boat.lanternLight.intensity = LAMP_BASE + Math.sin(elapsed * 3) * 16;
  }
  // クリアの場面 (回 16): 霧が晴れ、灯台に火がともる。終わると勝敗画面へ
  if (S.winSeq) updateVictory(dt);

  // 水面の灯りの映り込みを舟の灯りに合わせる (回 8)
  world.setLamp(boat.group.position, boat.lanternLight.intensity / LAMP_BASE);

  updateCamera(dt);

  if (bannerTimer > 0) {
    bannerTimer -= dt;
    if (bannerTimer <= 0) bannerEl.style.opacity = 0;
  }
  updateNotices(dt);   // 短い知らせの札 (回 28)
  updateHud();
  renderer.shadowMap.needsUpdate = true;   // 影はこのフレームの 1 回目 (bloom 側) で更新
  postfx.render();
}

// --- 点検用の口 ---
window.__game = {
  renderer, scene, camera,
  // 通し確かめの口 (回 31): test-flow.mjs (node) が title → 8 波 → ボス → クリア →
  // もう一度 を回すために内部状態へ触る。遊ぶ時は触らない (遊びと見た目には影響しない)。
  __test: { S, enemies, playerPos, playerVel, keys, onDefeat, damagePlayer, startGame, advance, trySlide, tryRing },
  getState: () => ({
    phase: S.phase,
    wave: S.wave,
    waves: S.waves,
    hp: S.hp,
    maxHp: S.maxHp,
    score: S.score,
    defeated: S.defeated,
    enemiesAlive: enemies.filter(e => e.state === 'alive').length,
    // 大霧貝の体力の割合 (1 → 0)。いない時・死に始めは 0 (回 14)
    bossHp: (S.boss && S.boss.state === 'alive') ? S.boss.hp / S.boss.maxHp : 0,
    oil: S.oil,
    power: S.power,
    bursts: S.bursts,
    shotsFired: S.shotsFired,
    playerPos: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
  }),
};

updateHud();
loop();