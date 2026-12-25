// わたげ大行進 — 入口: ループ・入力・状態機械・点検用の口。
import * as THREE from 'three';
import { createWorld } from './js/world.js';
import { createSquad, createEnemies, createBullets } from './js/units.js';
import { createGateManager, OPS } from './js/gates.js';
import { createBoss, bossName } from './js/boss.js';
import { createGiants } from './js/giants.js';
import { recordGate, isGoodOp } from './js/gatemath.js';
import { createSteer, resetSteer, steerUpdate, SIDE_SPEED } from './js/move.js';
import { createSound } from './js/sound.js';
import { stageDef, MARCH_SPEED, waveCount, waveGap } from './js/stages.js';
import { createFx } from './js/fx.js';
import { createUI } from './js/ui.js';
import * as shop from './js/shop.js';
import { createGameApi } from './js/gameapi.js';
import { createInput } from './js/input.js';
import { runEnd, bossEnd } from './js/phaseflow.js';

const canvas = document.getElementById('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.1, 900);

const state = {
  phase: 'title',          // title | intro | run | boss | stageClear | gameOver | victory | paused
  stage: 1,
  stages: 5,
  soldiers: 10,
  squadX: 0,
  distance: 0,
  stageLength: stageDef(1).length,   // 面 1 の長さは表の所へ (唯一の源・4 周目)
  kills: 0,
  totalKills: 0,        // 通算の倒した数 (勝ちの画面の表示用・I24)
  stageKills: 0,        // この面の倒した数 (面の終わりの表示用・I24)
  stageCoins: 0,        // この面でもらったコイン (面の終わりの表示用・I24)
  giantsKilled: 0,
  coins: 0,
  startLevel: 0,
  powerLevel: 0,
  priceStart: shop.priceStart(0),
  pricePower: shop.pricePower(0),
  timeSec: 0,
  invincible: false,
  gateLog: [],
};

const world = createWorld(scene);
const squad = createSquad(scene);
const fx = createFx(scene);
// 効果音 (WebAudio・js/sound.js)。最初の Enter かクリックで unlock、M で消す。
const sound = createSound();
// 敵が倒れたら光って実と葉が散る (fx へ繋ぐ) + コインが入る + 小さい倒す音
const enemies = createEnemies(scene, (x, z) => {
  fx.hitFlash(x, 0.35, z);   // 当たった敵の光り
  fx.enemyBurst(x, z);
  state.coins += shop.COIN_PER_ENEMY;
  state.stageCoins += shop.COIN_PER_ENEMY;
  state.stageKills++;
  state.totalKills++;
  sound.kill(x, Math.abs(z - squadZ()));   // 倒れた位置 (x) へ回す (stereo)・遠い程小さい
});
const bullets = createBullets(scene);
const gates = createGateManager(scene);
const boss = createBoss(scene);
// 巨人が崩れると実と葉が散る (fx へ繋ぐ。大きな音の代わりに粒を多めに)
const giants = createGiants(scene, {
  onStep(g) {
    sound.step(g.x, Math.abs(g.z - squadZ()));   // 巨人の足音 (位置へ回す・遠い程小さい)
    fx.dust(g.x, g.z, 6);   // 足元の土の埃 (重い歩み・4 周目)
  },
  onHit(x, y, z) { fx.hitFlash(x, y, z, 1.7); },   // 巨人の被弾の光り (回 44)
  onStomp(x, z) { fx.ringBurst(x, z, false, 0x8a6a45); sound.bossStomp(x, Math.abs(z - squadZ())); },   // 踏みつけの茶の輪 (回 44) と重い着地の音 (回 117)
  onDeath(x, z) {
    state.giantsKilled++;
    state.coins += shop.COIN_PER_GIANT;
    state.stageCoins += shop.COIN_PER_GIANT;
    state.stageKills++;
    state.totalKills++;
    fx.enemyBurst(x, z);
    fx.enemyBurst(x + 1.2, z + 0.6);
    fx.enemyBurst(x - 1.0, z - 0.6);
  },
});
const ui = createUI(scene);

// 進む速さは js/stages.js の MARCH_SPEED (面の所要時間の計算もここから)。
// 左右の動かし方 (← → / A D / マウス / タッチ) は js/move.js (I18)。
// 面ごとの数 (門の並び・敵の数・巨人の数・大ボスの体力) は js/stages.js の
// 1 つの表から読む (同じ数字をここには置かない)。巨人の出現計画は表の giants。
let giantIdx = 0;
let giantSchedule = [];
const keys = { left: false, right: false };
const steer = createSteer();   // 左右の操縦の状態 (x/v/dir)。1 度だけ作って使い回す

// 動いている向きへの傾き (-1〜1)。群れがその方へ寄って「応え」を見せる (回 50)。
function leanOf() {
  return Math.max(-1, Math.min(1, steer.v / SIDE_SPEED));
}
let fireTimer = 0;
let waveTimer = 0;
let bossZoomT = 0;   // 大ボス出現からの秒数 (出現の寄るカメラ場面の計測)
let bossShakeT = 0;  // 着地の揺れの残り秒数 (出現の着地で 1 回)
let camPull = 0;     // 人数に合わせて引くカメラの量 (0〜7.2。滑らかに追いつける)
// 寄りの強さのイージング (smoothstep): 線形より「寄って → はやめに止まる」が伝わる
const easeZoom = (x) => x * x * (3 - 2 * x);

const squadZ = () => -state.distance;

function resetStage() {
  // 店で買った始めの人数 (startLevel) から始まる
  state.soldiers = shop.startSoldiers(state.startLevel);
  state.squadX = 0;
  state.distance = 0;
  state.stageLength = stageDef(state.stage).length;
  world.reset(state.stage);   // 景色を面の始め (z=0) の帯に置き直す + 面の景色のテーマ (I28)
  enemies.clear();
  bullets.clear();
  boss.clear();
  giants.clear();
  gates.reset(state.stage);
  giantIdx = 0;
  giantSchedule = stageDef(state.stage).giants;
  resetSteer(steer);
  squad.setCount(state.soldiers, true);
  fx.clear();
  fireTimer = 0;
  waveTimer = 1.2;
  bossZoomT = 0;
  bossShakeT = 0;
  camPull = 0;
  state.stageKills = 0;   // 面の終わり・負けの表示はこの面の数だけ (I24)
  state.stageCoins = 0;
  camera.fov = 55;   // ボス戦の寄りを戻す (負けてからの再挑戦でも)
  camera.updateProjectionMatrix();
  ui.countSprite.set(state.soldiers);
  ui.setStageName(stageDef(state.stage).name);
  ui.setBossVisible(false);
}

let introTimer = 0;

function showIntro() {
  state.phase = 'intro';
  ui.countSprite.setVisible(true);   // 面の始めから数字は出す (4 周目)
  ui.showOverlay('intro');
  ui.setIntroStage(state.stage, stageDef(state.stage).name);
  ui.setIntroShop(shop.startSoldiers(state.startLevel), state.powerLevel);   // 買った強さ (I11 2 周目)
  ui.setHudVisible(false);
  introTimer = 2.2;   // 待っても 2 秒余 auto で遊ぶ画面へ (Enter/クリックでも進める)
}

function startRun() {
  resetStage();
  state.phase = 'run';
  ui.showOverlay(null);
  ui.setHudVisible(true);
}

function gameOver() {
  state.phase = 'gameOver';
  sound.lose();
  ui.showOverlay('over');
  ui.setOverStats({ kills: state.stageKills, coins: state.stageCoins,
    stage: state.stage, name: stageDef(state.stage).name });
  ui.setHudVisible(false);
  ui.setBossVisible(false);
}

function stageClear() {
  state.phase = 'stageClear';
  sound.clear();   // 面の終わりの短いジングル (店の画面では曲が止まる・回 117)
  state.coins += shop.COIN_PER_BOSS;   // 大ボスを倒したコイン
  state.stageCoins += shop.COIN_PER_BOSS;
  state.stageKills++;
  state.totalKills++;
  ui.showOverlay('clear');
  ui.setClearStage(state.stage);
  ui.setClearStats({
    stage: state.stage,
    name: stageDef(state.stage).name,
    kills: state.stageKills,
    soldiers: state.soldiers,
    coins: state.stageCoins,
  });
  ui.setShop(state);
  ui.setHudVisible(false);
  ui.setBossVisible(false);
}

// 店: 1 = 始めの人数 / 2 = 弾の強さ (値段は上がる・コインと強さは負けても残る)
function buyStart() {
  if (state.phase !== 'stageClear') return;
  const r = shop.buyStart(state.coins, state.startLevel);
  if (!r) return;
  state.coins = r.coins;
  state.startLevel = r.startLevel;
  state.priceStart = r.priceStart;
  sound.buy();
  ui.setShop(state, 'start');   // 買ったボタンとコイン札がはねる
}
function buyPower() {
  if (state.phase !== 'stageClear') return;
  const r = shop.buyPower(state.coins, state.powerLevel);
  if (!r) return;
  state.coins = r.coins;
  state.powerLevel = r.powerLevel;
  state.pricePower = r.pricePower;
  sound.buy();
  ui.setShop(state, 'power');   // 買ったボタンとコイン札がはねる
}

function victory() {
  state.phase = 'victory';
  sound.win();
  ui.showOverlay('victory');
  ui.setVictoryStats({ kills: state.totalKills, soldiers: state.soldiers, coins: state.coins,
    stage: state.stage, name: stageDef(state.stage).name });
  ui.setHudVisible(false);
  ui.setBossVisible(false);
}

function toTitle() {
  // 勝ちのあと: 面は 1 めにもどるが、コインと買った強さは残る
  state.phase = 'title';
  state.stage = 1;
  state.soldiers = shop.startSoldiers(state.startLevel);   // コインと強さは残る
  state.squadX = 0;
  state.distance = 0;
  resetSteer(steer);
  world.reset(1);
  enemies.clear();
  bullets.clear();
  boss.clear();
  giants.clear();
  gates.reset(1);
  state.giantsKilled = 0;
  state.totalKills = 0;   // 勝ちのあとの通算はリセット (コインと強さは残る)
  squad.setCount(state.soldiers, true);
  fx.clear();
  camPull = 0;
  bossShakeT = 0;
  camera.fov = 55;   // ボス戦の寄りを戻す
  camera.updateProjectionMatrix();
  ui.countSprite.set(state.soldiers);
  ui.countSprite.setVisible(false);   // タイトルは題字と行進だけ (4 周目)
  ui.showOverlay('title');
  ui.setHudVisible(false);
  ui.setBossVisible(false);
}

function startBoss() {
  state.phase = 'boss';
  state.distance = state.stageLength;
  bossZoomT = 0;   // 出現の寄る場面から始める
  bossShakeT = 0;
  sound.bossRoar();
  giants.clear();   // ボス戦は巨人なしですっきり
  boss.spawn(state.stage, squadZ(), state.squadX, state.soldiers);
  ui.setBossVisible(true);
  ui.setBossName(bossName(state.stage));
  ui.setBossHp(1);
}

function onGatePass(pair, side) {
  const spec = pair[side];
  // 計算の道は recordGate に 1 つ (node の試しもここを通す・回 36)
  const e = recordGate(state, pair, side);
  const after = e.after;
  // 増える瞬間: 兵がわっと涌んで弾む + 数字が大きくはねる + 字が飛ぶ + 綿毛が舞う
  // 減る時は赤い字としぼむ兵 (units.js の setCount がしぼみを作る)
  const good = isGoodOp(spec.op);
  // 音も通った側 (left/right) へ回り、増えた大きさで音の数が変わる (2 周目)
  if (good) sound.gateUp(side, after - e.before); else sound.gateDown(side);
  fx.gateBurst(side === 'left' ? -3 : 3, pair.z, OPS[spec.op] + spec.v, good, after - e.before);
  squad.setCount(after);
  ui.countSprite.set(after, good ? 'up' : 'down');
}

function blobRadius() {
  return 0.36 * Math.sqrt(Math.max(state.soldiers, 1));
}

// --- 毎コマの引数は作り直さず中身だけ書き換える (毎コマの新しい物の確保を無くす・I15) ---
function giantDrain(n) {
  if (state.invincible || state.soldiers <= 0) return;
  state.soldiers = Math.max(0, state.soldiers - n);
  ui.countSprite.set(state.soldiers, 'down');
}
const giantCtx = { squadX: 0, squadZ: 0, soldiers: 0, squadR: 1, onDrain: giantDrain };

function bossDrain(n) {
  if (state.invincible || state.soldiers <= 0) return;
  state.soldiers = Math.max(0, state.soldiers - n);
  ui.countSprite.set(state.soldiers);
}
// 5 めのボスが小さないがを呼ぶ: 前触れ (若草色の円) の位置から固まりが涌ぶ (I21/I19)
function bossSummon(n, x, z) {
  enemies.spawnWave(x, n, z);
}
// 5 めの倒す見せ場: 崩れる途中で実と葉が散り、綿毛が舞い上がる (I21・回 87)
function bossBoom(x, z) {
  fx.enemyBurst(x, z);
  fx.spawnFluff(x, 1.4, z, 8);   // 綿毛は「わたげ大行進」の象徴 — 見せ場のしめ
  sound.kill(x, Math.abs(z - squadZ()));
}
function bossRoar() { sound.bossRoar(); }
// 5 めが体力半分以下になった瞬間: 衝撃の輪と粒と綿毛 (うなりは onRoar が鳴らす)
function bossEnrage() {
  fx.ringBurst(boss.x, boss.z, false, 0xffe97a);
  fx.enemyBurst(boss.x, boss.z);
  fx.enemyBurst(boss.x + 1.5, boss.z - 1.0);
  fx.spawnFluff(boss.x, 1.6, boss.z, 24);   // 激しくなったのが綿毛でも分かる (回 87)
}
// 出現のかたち (回 38): 地面から浮き上がる間に土埃が舞い、上がったら重い着地音
function bossDust(x, z) { fx.enemyBurst(x, z); }
function bossRise() {
  sound.step(boss.x, Math.abs(boss.z - squadZ()));
  bossShakeT = 0.4;   // 重い着地 — カメラが短く揺れる (3 周目)
  fx.enemyBurst(boss.x, boss.z);
  fx.enemyBurst(boss.x + 1.6, boss.z - 1.0);
}
function bossDead() {
  state.kills++;
  if (state.stage >= state.stages) {
    state.coins += shop.COIN_PER_BOSS;
    state.stageCoins += shop.COIN_PER_BOSS;
    state.stageKills++;
    state.totalKills++;
    victory();
  } else stageClear();
}
const bossCtx = { squadX: 0, squadZ: 0, soldiers: 0, onDrain: bossDrain, onDead: bossDead,
  onSummon: bossSummon, onBoom: bossBoom, onRoar: bossRoar, onEnrage: bossEnrage,
  onDust: bossDust, onRise: bossRise, onDown: () => sound.bossDown() };
// 大ボスも使い回す的对象 (毎コマの確保なし)。当たった位置に被弾の光り (回 56)。
const bossTarget = {
  x: 0, z: 0, r: 2, dmg: 1,
  onHit: (d, x, z) => {
    boss.damage(d);
    if (x !== undefined) fx.hitFlash(x, 1.0, z, 1.0);   // 当たった大ボスの光り
  },
};

// 触れたら 1 対 1 で消える (升目から近くの敵だけ探す。run/boss で共用)
function updateContact(sz) {
  const r = blobRadius();
  let trades = 0;
  while (trades < 6 && state.soldiers > 0) {
    const e = enemies.nearestIn(state.squadX, sz, r + 0.4);
    if (!e) break;
    enemies.kill(e);
    trades++;
    if (!state.invincible) state.soldiers--;
  }
  if (trades > 0) ui.countSprite.set(state.soldiers);
}

function updateRun(dt) {
  state.timeSec += dt;

  // 左右入力 (キーは押している間すぐ反応・離すと滑らかに止まる)
  steer.dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  state.squadX = steerUpdate(steer, dt);
  state.distance += MARCH_SPEED * dt;
  const sz = squadZ();

  squad.setCount(state.soldiers);
  squad.update(state.timeSec, state.squadX, sz, leanOf());
  gates.update(sz, state.squadX, onGatePass, state.timeSec);
  fx.update(dt, state.timeSec);

  // 敵の固まりが奥から迫る (面が進むほど大きく・密に)
  waveTimer -= dt;
  if (waveTimer <= 0) {
    // 涌ぶ数と间隔は js/stages.js の表の式 (唯一の源・回 47)
    waveTimer = waveGap(state.stage);
    const count = waveCount(state.stage, state.distance);
    enemies.spawnWave(Math.random() * 6 - 3, count, sz - 58 - Math.random() * 24);
  }
  enemies.update(dt, state.timeSec, sz, state.squadX);

  // 巨人が途中に現れる (計画の進み具合で出現)
  if (giantIdx < giantSchedule.length && state.distance >= giantSchedule[giantIdx]) {
    giantIdx++;
    giants.spawn(Math.random() * 6 - 3, sz - 75, state.soldiers, state.stage);
  }
  giantCtx.squadX = state.squadX;
  giantCtx.squadZ = sz;
  giantCtx.soldiers = state.soldiers;
  giantCtx.squadR = blobRadius();
  giants.update(dt, state.timeSec, giantCtx);

  // 自動で種を撃つ: 手前に巨人があれば狙い、いなければ一番手前の敵を狙う
  fireTimer -= dt;
  if (fireTimer <= 0) {
    fireTimer = 0.15;
    const r = blobRadius();
    const volley = 1 + Math.min(7, Math.floor(state.soldiers / 60));
    const gFront = giants.front(sz);
    const target = gFront || enemies.nearest(sz);
    const fz = sz - r - 0.3;
    for (let i = 0; i < volley; i++) {
      const sx = state.squadX + (Math.random() * 2 - 1) * r;
      if (target) {
        const tx = target.x + (Math.random() * 2 - 1) * 0.4;
        const tt = Math.max(0.08, (fz - target.z) / 45);
        bullets.fire(sx, 0.6, fz, (tx - sx) / tt);
      } else {
        bullets.fire(sx, 0.6, fz, 0);
      }
      fx.muzzle(sx, 0.62, fz);   // 撃つ時の小さな光
    }
    sound.shot(volley);   // 撃つ音は volley ごとに 1 回 (まとめて小さく・大きい volley は厚い)
  }
  state.kills += bullets.update(dt, enemies, sz, null, giants.targets(), state.powerLevel);

  // 触れたら 1 対 1 で消える (升目から探す)
  updateContact(sz);

  // カメラ: 群れの後ろ上から。人数が多いほど引いて、広く深くなった大群と
  // 道の奥の門を同時に収める (I26・4 周目: 引く量と視点の高さをさらに一段
  // 強めて、味方の wall の上から奥の 4 段の敵の壁を見渡せるようにした)
  camPull += (Math.min(7.2, squad.drawn() / 185) - camPull) * Math.min(1, dt * 1.6);
  camera.position.set(state.squadX * 0.55, 6.5 + camPull * 0.46, sz + 9.5 + camPull * 1.4);
  camera.lookAt(state.squadX * 0.4, 1.2 + camPull * 0.10, sz - 9 - camPull * 1.0);
  world.follow(state.squadX, sz);
  ui.updateHUD(state);
  ui.countSprite.update(dt, state.squadX, sz);

  // コマの終わりの判定 (js/phaseflow.js: 純関数・node で検査できる)
  const end = runEnd(state.soldiers, state.distance, state.stageLength);
  if (end === 'gameOver') gameOver();
  else if (end === 'boss') startBoss();
}

// 大ボスとの戦い: 群れは止まって、種を打ちまくる
function updateBoss(dt) {
  state.timeSec += dt;

  steer.dir = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
  state.squadX = steerUpdate(steer, dt);
  const sz = squadZ();

  squad.setCount(state.soldiers);
  squad.update(state.timeSec, state.squadX, sz, leanOf());
  fx.update(dt, state.timeSec);

  // 残りの敵の固まりはそのまま迫る (涌ぶのはやめる)
  enemies.update(dt, state.timeSec, sz, state.squadX);

  // 自動で種を撃つ: 大ボスを狙い、人数が多い時は一斉に。弾 1 発の強さは人数で上がる
  fireTimer -= dt;
  if (fireTimer <= 0) {
    fireTimer = 0.15;
    const volley = 1 + Math.min(7, Math.floor(state.soldiers / 60));
    const r = blobRadius();
    for (let i = 0; i < volley; i++) {
      const sx = state.squadX + (Math.random() * 2 - 1) * Math.min(r, 3);
      // 群れの真ん中から打つ: 群れが大きくてもボス (まえ 9) を通り抜けないように
      const fz = sz;
      const tx = boss.x + (Math.random() * 2 - 1) * 0.6;
      const tt = Math.max(0.08, (sz - boss.z) / 45);
      bullets.fire(sx, 0.9, fz, (tx - sx) / tt);
      fx.muzzle(sx, 0.92, fz);   // 撃つ時の小さな光
    }
    sound.shot(volley);   // 撃つ音は volley ごとに 1 回 (まとめて小さく・大きい volley は厚い)
  }
  // 大ボスも使い回す的对象 (毎コマの確保なし)
  bossTarget.x = boss.x;
  bossTarget.z = boss.z;
  bossTarget.r = boss.radius;
  bossTarget.dmg = 1 + Math.floor(state.soldiers / 300) + state.powerLevel;
  state.kills += bullets.update(dt, enemies, sz, bossTarget);

  // 残りの敵との触れ合い (1 対 1・升目から探す)
  updateContact(sz);

  // ボスの動きと技
  bossCtx.squadX = state.squadX;
  bossCtx.squadZ = sz;
  bossCtx.soldiers = state.soldiers;
  boss.update(dt, state.timeSec, bossCtx);
  ui.setBossHp(boss.hpMax > 0 ? boss.hp / boss.hpMax : 0);

  // カメラ: 出現は約 0.7 秒かけて大きく寄せて (FOV が 좁まり camera が近づく)、
  // 2.6 秒後に戦いの視点へもどす。群れとボスの両方を収める。
  bossZoomT += dt;
  const zin = Math.min(1, bossZoomT / 0.7);
  const zout = bossZoomT < 2.6 ? 0 : Math.min(1, (bossZoomT - 2.6) / 1.4);
  const zk = easeZoom(zin) * (1 - easeZoom(zout));
  camPull += (Math.min(4.2, squad.drawn() / 300) - camPull) * Math.min(1, dt * 1.6);
  camera.fov = 55 - 12 * zk;
  camera.updateProjectionMatrix();
  // 群れが広い時は少し引いたまま (寄りは zk が上乗せ)
  camera.position.set(state.squadX * 0.55, 5.9 - 1.3 * zk + camPull * 0.15, sz + 8.4 - 2.4 * zk + camPull * 0.5);
  // 5 めの崩れ見せ場: カメラが軽く揺れる (振幅は崩れの進み方で衰える)
  if (state.stage >= 5 && boss.dying) {
    const a = 0.3 * Math.max(0, 1 - boss.dyingT / 3);
    camera.position.x += Math.sin(state.timeSec * 47) * a;
    camera.position.y += Math.cos(state.timeSec * 39) * a * 0.6;
  }
  // 出現の着地: 重い着地の揺れ (0.4 秒で衰える)
  if (bossShakeT > 0) {
    bossShakeT = Math.max(0, bossShakeT - dt);
    const a = 0.16 * (bossShakeT / 0.4);
    camera.position.x += Math.sin(state.timeSec * 53) * a;
    camera.position.y += Math.cos(state.timeSec * 47) * a * 0.6;
  }
  // 視線は大王側へ寄せて上へ (回 136): 真ん中だと大王が群れと数字の間に隠れる
  camera.lookAt((state.squadX + boss.x) / 2, 2.3 + 0.5 * zk, sz * 0.42 + boss.z * 0.58);
  world.follow(state.squadX, sz);
  ui.updateHUD(state);
  ui.countSprite.update(dt, state.squadX, sz);

  // ボスの崩れと同じコマに人数 0 になっても勝ちを負けで上書きしない
  // (bossEnd は state.phase を見る: ボスが倒れていれば 'stageClear'/'victory')
  if (bossEnd(state.soldiers, state.phase)) gameOver();
}

let titleFluffT = 0.5;   // タイトルの綿毛の舞の間 (4 周目)
function updateTitle(t, dt = 0.016) {
  squad.update(t, 0, 0);
  // カメラは群れの手前ややや低めて: 行進する兵が画面下の 3 分の 1 にはいり、
  // 道と門の奥行きも同時に見える (札は上に寄せてある・4 周目)
  camera.position.set(Math.sin(t * 0.2) * 1.1, 4.3, 7.6);
  camera.lookAt(0, 1.35, -11);
  world.follow(0, 0);   // 雲を流し、光の位置もそろえておく
  // 題字のまわりを綿毛がゆらゆら舞う (「わたげ大行進」の象徴・4 周目)
  titleFluffT -= dt;
  if (titleFluffT <= 0) {
    titleFluffT = 0.7 + Math.random() * 0.9;
    const side = Math.random() < 0.5 ? -1 : 1;
    fx.spawnFluff(side * (3 + Math.random() * 6), 1.0 + Math.random() * 2.4,
      -2 - Math.random() * 9, 3);
  }
  fx.update(dt, t);
  ui.countSprite.update(dt, 0, 0);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  const t = now / 1000;

  if (state.phase === 'run') updateRun(dt);
  else if (state.phase === 'boss') updateBoss(dt);
  else if (state.phase === 'title') updateTitle(t, dt);
  else if (state.phase === 'intro') {
    updateTitle(t, dt);
    introTimer -= dt;
    if (introTimer <= 0) startRun();
  }
  // paused / gameOver / stageClear: 最後の絵を描き続ける (曲は止まる)
  // BGM: phase から曲を選んで予約する (title/intro/run = 明るい曲・boss = 別の曲)。
  // 大ボスが激しいなら曲も激しくなる (回 93)。面ごとに調と速さが変わる (回 117)。
  // 群れが厚いほど行進の太鼓が乗る (fullness = 人数/1500・回 125)
  sound.bgmTick(state.phase, boss.enraged, state.stage,
    state.phase === 'run' ? Math.min(1, state.soldiers / 1500) : 0);

  renderer.render(scene, camera);
}

// 入力 (キー・マウス・タッチ・店のボタン) は js/input.js (回 34)。onResume は frame の時間をリセット (戻りで dt が跳ねない)。
createInput({
  state, keys, steer, canvas, sound, ui,
  showIntro, startRun, toTitle, buyStart, buyPower,
  onResume: () => { last = performance.now(); },
});

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// 最初に門と群れを置いておく (タイトル画面の後ろ)
gates.reset(state.stage);
squad.setCount(state.soldiers);
ui.countSprite.set(state.soldiers);
ui.countSprite.setVisible(false);   // タイトルでは数字を隠す (4 周目)
requestAnimationFrame(frame);

// 点検用の口 (RULES.md): getState / debug は js/gameapi.js (回 34 で切り出し)。
// renderer / scene / camera はここ (RULES の形そのまま)。
window.__game = {
  renderer,
  scene,
  camera,
  ...createGameApi({ state, gates, enemies, giants, boss, squad, ui, squadZ }),
};