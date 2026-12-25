// main.js — EMBER DOCKS の本体
import * as THREE from 'three';
import { createPostFX, resizePostFX, effectivePixelRatio, logicalSize } from './postfx.js';
import { createViewportSync } from './viewport.js';
import { createEnvironment } from './envmap.js';
import { createTitleCam } from './titlecam.js';

import { buildWorld } from './world.js';
import { Player } from './player.js';
import { createBots, createSquad } from './bots.js';
import { Effects } from './effects.js';
import { Hud, relAngleRad } from './hud.js';
import { createFlow, ROUND_END_DELAY, WINS_NEEDED } from './flow.js';
import { createPickups, HEAL_AMOUNT } from './pickups.js';
import { createStats, formatAccuracy, roundChipText, killGlyphPlan } from './stats.js';
import { readState } from './state.js';
import * as audio from './audio.js';

// ---- DOM ----
const $ = (id) => document.getElementById(id);
const holder = $('canvas-holder');
const titleScreen = $('title-screen');
const roundendScreen = $('roundend-screen');
const gameoverScreen = $('gameover-screen');
const pauseScreen = $('pause-screen');

// ---- renderer / scene ----
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
// devicePixelRatio は effectivePixelRatio (postfx.js) が 2 まで抑える (回 30 / I28)。
// リサイズ経路も同じ関数を通るので、初期比と変更後の比の規則が必ず一致する。
// サイズも logicalSize (postfx.js) を通る: 初期化とリサイズで「同じ窓の大きさなら
// 同じ状態」になる (回 71 / I28 2 周目)。
const [initW, initH] = logicalSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(effectivePixelRatio(window.devicePixelRatio));
renderer.setSize(initW, initH);
renderer.shadowMap.enabled = true;
// 回 44 (I02 2 周目): PCFShadowMap = r186 以降の "柔らかい影" の算法
// (5 タップの Vogel disk + shadow.radius で penumbra の幅を変えられる)。
// PCFSoftShadowMap は r186 で削除された定数: 使うと console の警告が出て
// PCFShadowMap に強制変換される (vendor の three.module.js ~8944 行を確認)。
// 支持される定数を直接使う (警告なし・算法は同じ)。
renderer.shadowMap.type = THREE.PCFShadowMap;
// 影は毎フレーム "1 回だけ" 更新する (回 40 / I38): GTAOPass の GBuffer パスが
// renderer.render をもう 1 回呼ぶので、既定 (autoUpdate=true) だと影パスが
// フレームあたり 2 回走って fps が落ちる。needsUpdate をループの先頭で立てると
// 最初の render (RenderPass) で影が更新されて auto で消え、GBuffer パスは影を
// 再描画しない (normal マテリアルは影を使わないので必要ない)。
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(75, initW / initH, 0.05, 500);
scene.add(camera);

// 金属の環境映り込み (RoomEnvironment + PMREM) — 回 22 (I22) で作り直した
// scene.environmentIntensity は "台数"。材質ごとの envMapIntensity が "映り込み量":
//   金属 (コンテナ・鉄柱・銃・ボット・薬莢) は 1 以上 → 夕方の映り込みが読める
//   コンクリ・床・道路・遠景は 0.3〜0.5 → 中間のスタジオ環境の白い回りを抑える
//   (環境の効き = environmentIntensity × envMapIntensity。数値は world.js 等にコメント付き)
// 回 64 (I22 2 周目): 環境そのものを夕方の色に染めるのは envmap.js
//   (RoomEnvironment の殻=青灰 / 箱=砂色 / パネルと主の明かり=夕日側の橙・反対側の青灰)。
//   染めた環境を PMREM して scene.environment に設定する (台数は 0.5 のまま)。
createEnvironment(renderer, scene);

// ---- 後処理: Render → GTAO → Bloom → Output → Grade → SMAA → FXAA ----
// チェーン・パラメータ・リサイズは postfx.js (回 27 で切り出し、node で検査できる形にした)。
// GTAO (回 40 / I38) は Render の直後: 物の接する所の暗さ (作業サイズ 1/2・
// blendIntensity 0.75 の "軽い" 設定)。Bloom の threshold は "linear 輝度 0.82":
// 光る物 (emissive / additiv) だけがこれを超えて光り、光らない物 (コンクリ・金属・床・空) は
// 一番明るい夕日下面でも閾値未満 (回 8)。AA は Output の後の sRGB 画像で効く
// (回 67 / I25 2 周目: SMAA を加え、FXAA は最後の 1 回として残す)。
const postfx = createPostFX(renderer, scene, camera, window.innerWidth, window.innerHeight);

// ---- ゲームの内容 ----
const world = buildWorld(scene);
const effects = new Effects(scene);
const hud = new Hud();
const player = new Player(camera, renderer.domElement);
const bots = createBots(world.botSpawns, world.botWaypoints);
for (const b of bots) scene.add(b.group);
// 連携 (回 41 / I39): "誰が接触しているか" と "どこで音がしたか" の共有状態。
// 毎フレーム squad.update(dt) → 各 bot.update(..., squad) の順で呼ぶ。
const squad = createSquad(bots);
// 体力の箱 (回 29 / I27): 2 つ。拾うと回復し、少し経つとまた出る (小さな地図にも出す)。
// collider / rayTargets には入れないので hit スキャンと視認は不変。
const pickups = createPickups(scene);

// 成績 (回 38 / I36): 倒した数・当てた率・ラウンドごとの勝ち負け。
// 記録は stats.js (純粋モジュール) が持ち、ここでの仕事は
//   ① 撃つ/当たる/倒すの 3 か所を record する
//   ② ゲームの終わりに画面へ出す
// flow.js には deps として渡し、ラウンドの結果 (endRound) を積ませる。
const stats = createStats();

// ---- 状態 (ラウンドの流れは flow.js の状態機械。回 14) ----
// phase は 'title' | 'play' | 'roundEnd' | 'gameOver' の 4 値 (RULES)。
// 開始前の 3・2・1 は phase 'play' のまま countdownT で数える。
const SCREENS = { title: titleScreen, roundend: roundendScreen, gameover: gameoverScreen, pause: pauseScreen };
function setScreen(name){ showScreen(name ? SCREENS[name] : null); }

// ラウンドの終わりの表示 (どちらが取ったか + 理由) とゲームの終わりの表示は
// flow.js からコールバックで受け取る (flow は DOM を触らない)。
function onRoundEnd(playerWon, reason, pw, bw, info){
  const result = $('roundend-result');
  result.textContent = playerWon ? 'ラウンド勝ち！' : 'ラウンド負けた';
  result.className = playerWon ? 'win' : 'lose';
  // 倒された表示 (回 72 / I30 の 2 周目): ボットに倒された時は "誰に倒されたか" を
  // 章つきで出す (info は flow.js が player.killerLabel / hitsFromBot から作る)。
  // info が無い時は従来どおり #roundend-reason の文言だけ (時間切れなど)。
  const killerEl = $('roundend-killer');
  const reasonEl = $('roundend-reason');
  if (info && info.label){
    reasonEl.classList.add('hidden');
    killerEl.classList.remove('hidden');
    $('roundend-killer-main').textContent = info.label + ' に倒された';
    $('roundend-killer-sub').textContent = info.hits > 0
      ? 'このボットから ' + info.hits + ' 発あたった'
      : '';
  } else {
    killerEl.classList.add('hidden');
    reasonEl.classList.remove('hidden');
    reasonEl.textContent = reason;
  }
  $('roundend-score').textContent = `YOU ${pw} — ${bw} BOTS`;
  // 次ラウンドまでの表示 (回 55 / I13 2 周目): 5 勝に届くラウンドは "次のラウンド"
  // ではなくゲームの終わりへ向かうので、文言を変える (帯の長さは同じ ROUND_END_DELAY)。
  $('roundend-next-label').textContent =
    (pw >= WINS_NEEDED || bw >= WINS_NEEDED) ? 'ゲームの終わりへ' : '次のラウンドまで';
}
function onGameOver(won, pw, bw){
  const result = $('gameover-result');
  result.textContent = won ? 'ゲームの勝ち！' : 'ゲームの負け…';
  result.className = won ? 'win' : 'lose';
  $('gameover-score').textContent = `YOU ${pw} — ${bw} BOTS`;
  // 成績 (回 38 / I36 → 回 78 の 2 周目): 倒した数・命中率・ラウンドごとの勝ち負け。
  // 値はすべて stats.js から読む (別計算をしない = 回 2 の教訓)。
  // 文言の組み立て (formatAccuracy / roundChipText / killGlyphPlan) も stats.js の
  // 純粋関数なので、検査 (stats-check) は node でそのまま確かめられる。
  $('go-kills').textContent = String(stats.kills);

  // 倒した数の章 (2 周目): 数字だけでなく "章の並び" で読ませる。
  // 章は roundend の "誰に倒されたか" の章と同じ "箱" の読み (赤橙 = 敵)。
  // 上限を超えると "+N" にまとめる (36 倒してもパネルが伸びすぎない)。
  const glyphsEl = $('go-kills-glyphs');
  glyphsEl.textContent = '';
  const plan = killGlyphPlan(stats.kills);
  for (let i = 0; i < plan.shown; i++){
    const g = document.createElement('span');
    g.className = 'go-kill';
    g.style.setProperty('--i', String(i));
    const head = document.createElement('span');
    head.className = 'gk-head';
    const body = document.createElement('span');
    body.className = 'gk-body';
    g.appendChild(head); g.appendChild(body);
    glyphsEl.appendChild(g);
  }
  if (plan.overflow > 0){
    const more = document.createElement('span');
    more.className = 'go-kill-more';
    more.style.setProperty('--i', String(plan.shown));
    more.textContent = `+${plan.overflow}`;
    glyphsEl.appendChild(more);
  }

  // 命中率 (2 周目): 百分率 + 帯の長さ + 内訳。帯は "0% から目標の長さへ" と
  // 伸びる (width のトランジション)。hidden → 表示の直後なので、一旦 0% を書いて
  // リフローを強制してから目標値を書く (同じフレームだとトランジションしない)。
  const accInfo = formatAccuracy(stats);
  $('go-accuracy').textContent = accInfo.text;
  $('go-acc-sub').textContent = accInfo.detail === null ? '' : accInfo.detail;
  const bar = $('go-acc-bar');
  const pct = stats.accuracy() === null ? 0 : Math.round(stats.accuracy() * 100);
  bar.style.width = '0%';
  void bar.offsetWidth; // リフロー強制 (transition の起点を確定させる)
  bar.style.width = pct + '%';

  // ラウンドごとの勝ち負け: R1 勝 · 4 倒した … のチップを並べる (2 周目:
  // 倒した数も乗る)。中身は "R+数字" と "勝/負" と "数 倒した" だけなので
  // innerHTML ではなく createElement + textContent (外部由来の文字列ではない)。
  // 現れるのは riseIn を index ごとに遅らせて "左から順に並ぶ" (1 周目は全部同時)。
  const roundsEl = $('gameover-rounds');
  roundsEl.textContent = '';
  stats.rounds.forEach((r, i) => {
    const chip = document.createElement('span');
    chip.className = 'go-round ' + (r.won ? 'win' : 'lose');
    chip.style.setProperty('--i', String(i));
    chip.textContent = roundChipText(r, i);
    roundsEl.appendChild(chip);
  });
  // 音は flow.js の finishRoundEnd が鳴らす (sfxGameWin / sfxGameLose)
}

const flow = createFlow({
  player, bots, world, effects, hud, audio, pickups, stats, squad,
  setScreen, onRoundEnd, onGameOver,
});
const game = flow.game;
// タイトル画面のカメラ (回 28): マップの上をゆっくり一周する (titlecam.js)。
// 軌道の検査は tools/title-check.mjs が node でやる。
const titleCam = createTitleCam();

const raycaster = new THREE.Raycaster();
raycaster.far = 200;

// ヒット面の法線を世界向けにする。InstancedMesh の場合は instanceMatrix を通してから
// object.matrixWorld を通す (単位 box をスケールしているので軸方向は変わらないが、
// 変換を飛ばすと面ごとの向きが狂う)。
const _imM4 = new THREE.Matrix4();
function hitNormal(h, fallback){
  if (!h.face) return fallback;
  const n = h.face.normal.clone();
  if (h.object.isInstancedMesh && h.instanceId !== undefined){
    h.object.getMatrixAt(h.instanceId, _imM4);
    n.transformDirection(_imM4);
  }
  n.transformDirection(h.object.matrixWorld);
  return n;
}

// ---- 点検用の口 ----
// getState() の中身は state.js の readState (純粋モジュール)。
// 回 23: 遊びの決まりを描画から分けて node で試せるようにした
// (tools/state-check.mjs が全 phase の値を検証する)。9 キーは RULES で凍結。
window.__game = {
  renderer, scene, camera,
  getState(){
    return readState(game, player, bots);
  },
};

// ---- プレイヤーの撃つ (ヒットスキャン) ----
// 撃つごとの object 生成をなくすための一時ベクトル (回 15)。
// onFire は同期的に使い切り、effects.shell は pos / rightDir を内部で clone するので
// 一時ベクトルの使い回しで安全。
const _up = new THREE.Vector3(0, 1, 0);
const _fireRight = new THREE.Vector3();
const _fireEject = new THREE.Vector3();
const _dashDust = new THREE.Vector3();
// 回 76 (I34 2 周目): 粒の演出の一時ベクトル (回 15 の形。effects は同期的に読む)
const _stepPos = new THREE.Vector3();
const _stepBack = new THREE.Vector3();
const _zeroDir = new THREE.Vector3(0, 0, 0);
const _smokePos = new THREE.Vector3();
// ダッシュ開始 (回 22 → 62): 足元に火花 + 砂埃。演出で "飛び出す" を強調する。
// spark / dust は同期的に position / normal / backDir を読むので一時ベクトルの
// 使い回しで安全 (回 15 の形)。
player.onDash = () => {
  _dashDust.copy(player.entity.pos);
  _dashDust.y += 0.1;
  effects.spark(_dashDust, _up, 10);
  // 回 62 (I20 2 周目): 地面が "蹴れる" 砂埃。進行方向の逆向きに流れる。
  _dashDust.addScaledVector(player.dashDir, -0.35);
  effects.dust(_dashDust, player.dashDir, 14);
};
// 走る時の足元の土ぼこり (回 76 / I34 2 周目): 歩みの接地ごとに "少し蹴る"。
// 走っている時だけ粒が多い (4 vs 2)。backDir は移動方向 (埃は逆向きに流れる)。
player.onStep = (hspeed, run) => {
  _stepPos.copy(player.entity.pos);
  _stepPos.y += 0.06;
  const vx = player.entity.vel.x, vz = player.entity.vel.z;
  const hl = Math.hypot(vx, vz);
  if (hl > 0.01) _stepBack.set(vx / hl, 0, vz / hl);
  else _stepBack.set(0, 0, 0);
  effects.footDust(_stepPos, _stepBack, run ? 4 : 2);
};
// 着地 (回 76): 着地速度に比例して埃が蹴り上がる (ジャンプ着地 ~7.6 m/s で
// ~13 粒、段差の步き上りは onLand が呼ばれないので従来どおり無埃)。
player.onLand = (impact) => {
  _stepPos.copy(player.entity.pos);
  _stepPos.y += 0.08;
  const n = Math.round(6 + Math.min(8, impact));
  effects.dust(_stepPos, _zeroDir, n);
};
// 撃たれた (回 32 / I30 → 回 72 の 2 周目): 被弾ビネット + 攻撃者の方角を画面の端の
// 赤橙の弧で示す。角度は "今向いている方" からの相対 (右が正 → 弧は時計回りに回る)。
// fromPos はボットの体の中心 (bots.js が渡す)。居ない時は真上の弧にフォールバック。
// 2 周目: 撃った方の座標を hud へ渡す → 弧が毎フレーム "撃った方" へ追従する
// (視点回しや移動でも指し続ける。追従できない時は被弾時の角度で固定)。
player.onDamage = (fromPos, fromBot) => {
  let ang = 0;
  let src = null;
  if (fromPos){
    ang = relAngleRad(player.yaw, fromPos.x, fromPos.z,
      player.entity.pos.x, player.entity.pos.z);
    src = { fx: fromPos.x, fz: fromPos.z };
  }
  hud.flashDamage(ang, src);
};
// 体力の箱を拾った (回 29): 箱の位置に火花 + 上昇音 + HUD の "+40"。
// pickups.js は player.hp を先に直しているので、ここでは演出だけ。
const _pickupPos = new THREE.Vector3();
const onPickup = (it) => {
  _pickupPos.set(it.x, 0.7, it.z);
  effects.spark(_pickupPos, _up, 14);
  audio.sfxPickup();
  hud.flashHeal(HEAL_AMOUNT);
};
player.onFire = (origin, dir) => {
  // 成績 (回 38): 実際に出た弾を 1 発数える (onFire は弾が出て初めて呼ばれる)。
  stats.recordShot();
  // 連携 (回 41): プレイヤーの撃つ音をボットへ "聞いた" として伝える。
  // shooterIndex -1 = プレイヤー (ボットの index は 0..3 なので衝突しない)。
  squad.onShot(player.entity.pos, -1);
  raycaster.set(origin, dir);
  raycaster.far = 200;

  // 敵と壁のどちらが近いか
  const aliveGroups = bots.filter(b => b.alive).map(b => b.group);
  const botHits = raycaster.intersectObjects(aliveGroups, true);
  const worldHits = raycaster.intersectObjects(world.rayTargets, false);

  const botDist = botHits.length ? botHits[0].distance : Infinity;
  const worldDist = worldHits.length ? worldHits[0].distance : Infinity;

  // 火花・弾痕・薬莢 (撃った方)。effects.shell は pos / rightDir を内部で clone する
  _fireRight.crossVectors(dir, _up).normalize();
  _fireEject.copy(origin).addScaledVector(dir, 0.6).addScaledVector(_fireRight, 0.25);
  _fireEject.y -= 0.1;
  effects.shell(_fireEject, _fireRight);

  // 銃口の煙 (回 76 / I34 2 周目): 1 発ごとに 2 粒。閃光が "光" なら煙は "物" —
  // ゆっくり昇って溶ける。銃口は銃の揺れに跟着するので、まず world matrix を
  // 更新してから読む (getWorldPosition は親の matrixWorld を読む)
  player.muzzle.updateWorldMatrix(true, false);
  player.muzzle.getWorldPosition(_smokePos);
  effects.smoke(_smokePos, dir, 2);

  if (botDist < worldDist){
    const h = botHits[0];
    const bot = h.object.userData.bot;
    const normal = hitNormal(h, dir.clone().negate());
    effects.spark(h.point, normal, 12);
    // 成績 (回 38): 敵に当たった弾は recordHit。壁に当たった弾は数えない。
    stats.recordHit();
    const died = bot.takeDamage(25, dir, player.entity.pos, player.yaw);
    hud.flashHit(died); // 倒した時は大きい当たり印
    audio.sfxHit();
    if (died){
      stats.recordKill(); // 倒した数 (回 38)
      effects.spark(h.point, normal, 20); // 撃破時の火花の burst
      flow.checkRoundEnd();
    }
  } else if (worldHits.length){
    const h = worldHits[0];
    const normal = hitNormal(h, dir.clone().negate());
    effects.spark(h.point, normal, 8);
    effects.decal(h.point, normal);
  }
};

// ---- 画面の切り替え ----
function showScreen(el){
  for (const s of [titleScreen, roundendScreen, gameoverScreen, pauseScreen]) s.classList.add('hidden');
  if (el) el.classList.remove('hidden');
}

// ---- 入力 (開始・再開: Enter かクリックでやり直し) ----
function userStart(){
  audio.initAudio();
  audio.resumeAudio();
  if (game.phase === 'title' || game.phase === 'gameOver'){
    flow.startGame();
  }
}

document.addEventListener('keydown', (e) => {
  if (e.code === 'Enter'){
    if (game.phase === 'title' || game.phase === 'gameOver') userStart();
  }
});
document.addEventListener('click', (e) => {
  if (game.phase === 'title' || game.phase === 'gameOver'){
    userStart();
  } else if (game.phase === 'play' && !player.locked){
    // 一時停止中 → クリックで再開
    audio.resumeAudio();
    player.lock();
  }
});

player.onLockChange = (locked) => {
  if (game.phase === 'play'){
    game.paused = !locked;
    game.lockGraceT = 0;
    showScreen(locked ? null : pauseScreen);
  }
};

// ---- リサイズ (回 71 / I28 2 周目: viewport.js) ----
// 回 30 は「renderer と composer の比が一致する」を構造化した
// (effectivePixelRatio + resizePostFX)。この回は「いつ適用するか」を足す:
//   - resize イベントを rAF でまとめる (ドラッグリサイズ中はイベントが
//     連続して、1 回ごとに全 RT を作り直とかくつく → 1 フレーム 1 回だけ
//     最新のサイズを適用。最後の状態は必ず適用する)
//   - dpr の変化は resize イベントを伴わないことがある (違う DPI の画面へ
//     の移動など) → matchMedia の監視 + メインループの viewport.check() の
//     二重の保険 (論理は viewport.js の純モジュール、node で検査済み)
const viewport = createViewportSync({
  getLogicalSize: () => [window.innerWidth, window.innerHeight],
  getDevicePixelRatio: () => window.devicePixelRatio,
  effectiveRatio: effectivePixelRatio,
  apply: (w, h, pr) => {
    resizePostFX(postfx, renderer, camera, w, h, pr);
    // 新しい比で matchMedia の監視を再 arm する (古い query は古い比の
    // 変化しか見ない)
    watchDevicePixelRatio();
  },
  schedule: (fn) => requestAnimationFrame(fn),
});
window.addEventListener('resize', viewport.request);
window.addEventListener('orientationchange', viewport.request);

// dpr 監視: matchMedia('(resolution: Xdppx)') は比が変わると発火する。
// 再 arm は apply の中で行う (上のコメント)。matchMedia が発火しない環境は
// メインループの viewport.check() が拾う。
let dprQuery = null;
function onDprQueryChange(){ viewport.request(); }
function watchDevicePixelRatio(){
  if (dprQuery) dprQuery.removeEventListener('change', onDprQueryChange);
  const dpr = Number(window.devicePixelRatio) || 1;
  dprQuery = window.matchMedia(`(resolution: ${dpr}dppx)`);
  dprQuery.addEventListener('change', onDprQueryChange);
}
watchDevicePixelRatio();
// 初期化時のサイズを記録する (createPostFX が同じサイズを既に設定しているので
// 最初の flush は no-op になる)
viewport.markApplied();

// ---- メインループ ----
const clock = new THREE.Clock();

renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  // dpr の保険 (回 71 / I28 2 周目): 実効比が変わっていたら (違う DPI の
  // 画面への移動など、resize イベントを伴わない変化) 再構築を要求する。
  // 比較だけなら每フレーム安い。上限をまたぐ変化 (2.5→3 など) では
  // 要求されない (viewport.js が実効比を比べる)。
  viewport.check();
  // 影は毎フレーム 1 回だけ更新 (autoUpdate=false。上のコメント参照)
  renderer.shadowMap.needsUpdate = true;

  // pointer lock が取れなかったら一時停止画面へ (猶付後)
  if (game.phase === 'play' && !player.locked && !game.paused){
    game.lockGraceT -= dt;
    if (game.lockGraceT <= 0){
      game.paused = true;
      showScreen(pauseScreen);
    }
  }

  if (game.phase === 'title'){
    titleCam.update(dt, camera);
  } else if (game.phase === 'play' && !game.paused){
    if (game.countdownT > 0){
      // 開始前の 3・2・1 (回 14): タイマーは進まない。プレイヤーは動かない・撃たない
      // (player.frozen)。ボットも動かない。視点だけ動かせる。
      flow.stepCountdown(dt);
      player.update(dt, world.colliders, world.slopes);
    } else {
      flow.stepPlay(dt);
      player.update(dt, world.colliders, world.slopes);
      squad.update(dt);
      for (const b of bots) b.update(dt, world, player, effects, squad);
      pickups.update(dt, player, onPickup);
      if (!player.alive) flow.checkRoundEnd();
      else if (game.timeLeft <= 0) flow.endRound(false, '時間切れ');
      else flow.checkRoundEnd();
    }
    effects.update(dt, player.entity.pos);
    hud.update(dt, {
      hp: player.hp,
      ammo: player.ammo,
      reserve: player.reserve,
      reloading: player.reloading,
      reloadProgress: player.reloading ? player.reloadT / 1.5 : 0,
      dashCd: player.dashCd,
      dashFx: player.dashFx,
      spread: player.crossSpread01,
      timeLeft: game.timeLeft,
      playerWins: game.playerWins,
      botWins: game.botWins,
      botsAlive: bots.filter(b => b.alive).length,
      // 方角の弧の "追従" 用 (回 72 / I30 の 2 周目): 視点の向きと自分の位置。
      // hud.js は毎フレーム "撃った方" の相対角を計算し直して弧を指し続ける。
      yaw: player.yaw,
      px: player.entity.pos.x,
      pz: player.entity.pos.z,
    });
    hud.drawMinimap(world, player, bots, pickups, dt);
  } else if (game.phase === 'roundEnd'){
    flow.stepRoundEnd(dt);
    effects.update(dt, player.entity.pos);
    // 死んだボットのアニメは続け、プレイヤーは動かない
    for (const b of bots) if (!b.alive) b.update(dt, world, player, effects);
  } else if (game.phase === 'gameOver'){
    effects.update(dt, player.entity.pos);
  }

  postfx.composer.render();
});

// 最初のフレームはタイトル画面
// シェーダのコンパイルをここで済ませる (回 8): 初フレームのコンパイルが
// 遅い環境 (headless の SwiftShader など) では、タイトル画面のスクリーンショットが
// "まだ一度も描かれていない canvas" (地色の紺) になり、重ねた暗い画面になる。
// load 時にコンパイルを集約して初フレームを速くする。
renderer.compile(scene, camera);
// 回 28: 最初の 1 コマをここで同期して描く。setAnimationLoop の最初の間 (rAF が
// 走る前) でも canvas に絵が入るようにする — タイトル画面の背景 (マップの上を
// 回るカメラ) が "まだ描かれていない canvas" にならない保険。
titleCam.update(0, camera);
// 回 55 (I13 2 周目): ラウンド終了画面の "次ラウンドまで" の帯の長さ。
// CSS の既定 (3.2s) と同じ値だが、source of truth は flow.js の ROUND_END_DELAY。
// 帯のアニメは #roundend-screen の hidden → 表示で毎回再開する (style.css 参照)。
$('roundend-next-bar').style.animationDuration = ROUND_END_DELAY + 's';
renderer.shadowMap.needsUpdate = true;
postfx.composer.render();
// 回 68 (I26 2 周目): 3D の 1 コマ目が canvas に入った合図。
// タイトルの背景の足場 (#title-bg、index.html の 2D canvas) はここで
// フェードアウトする (style.css の body.gl-ready)。足場が消える前に
// "描かれた canvas" が必ず存在するので、タイトルが紺一色になる瞬間がない。
document.body.classList.add('gl-ready');
showScreen(titleScreen);
hud.hide();
