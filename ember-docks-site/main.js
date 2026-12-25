// main.js — EMBER DOCKS の本体
import * as THREE from 'three';
import { createPostFX, resizePostFX, effectivePixelRatio, logicalSize } from './postfx.js';
import { createViewportSync } from './viewport.js';
import { createEnvironment } from './envmap.js';
import { createTitleCam, TITLE_ORBIT } from './titlecam.js';
import { letterPlan } from './titletext.js';

import { createMapManager, MAP_TITLE_ORBITS, MAP_BUILDERS } from './maps/index.js';
import { slopeHeightAt } from './physics.js';
import { Player } from './player.js';
import { createBots, createSquad } from './bots.js';
import { Effects } from './effects.js';
import { Hud, relAngleRad } from './hud.js';
import { createFlow, ROUND_END_DELAY, WINS_NEEDED } from './flow.js';
import { createPickups, HEAL_AMOUNT } from './pickups.js';
import { createStats, formatAccuracy, roundChipText, killGlyphPlan, matchSummary, accuracyRank } from './stats.js';
import { readState } from './state.js';
import { MAP_DEFS, isAvailable } from './maps.js';
import { drawThumb } from './thumbs.js';
import * as audio from './audio.js';

// ---- DOM ----
const $ = (id) => document.getElementById(id);
const holder = $('canvas-holder');
const titleScreen = $('title-screen');
const roundendScreen = $('roundend-screen');
const gameoverScreen = $('gameover-screen');
const pauseScreen = $('pause-screen');
const mapselectScreen = $('mapselect-screen');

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
//   (環境の効き = environmentIntensity × envMapIntensity。数値は maps/harbor.js 等にコメント付き)
// 回 64 (I22 2 周目): 環境そのものを夕方の色に染めるのは envmap.js
//   (RoomEnvironment の殻=青灰 / 箱=砂色 / パネルと主の明かり=夕日側の橙・反対側の青灰)。
//   染めた環境を PMREM して scene.environment に設定する (台数は 0.5 のまま)。
// 回 40 (I22 3 周目): 殻を 縦のグラデーションの頂点色 (上=紺 → 地平線=橙 → 下=砂色) にし、
//   夕日の方位に テカリのパネル (glint) を 1 枚追加した (envmap.js)。
// 回 61 (G24 2 周目): 戻り値を覚えておく — マップが替わる時に "日の向きを合わせた
// 環境" を 作り直すのに使う (envmap.js の sunDir 引数)。
let envInfo = createEnvironment(renderer, scene);

// ---- 後処理: Render → GTAO → Bloom → Output → Grade → SMAA → FXAA ----
// チェーン・パラメータ・リサイズは postfx.js (回 27 で切り出し、node で検査できる形にした)。
// GTAO (回 40 / I38) は Render の直後: 物の接する所の暗さ (作業サイズ 1/2・
// blendIntensity 0.75 の "軽い" 設定)。Bloom の threshold は "linear 輝度 0.82":
// 光る物 (emissive / additiv) だけがこれを超えて光り、光らない物 (コンクリ・金属・床・空) は
// 一番明るい夕日下面でも閾値未満 (回 8)。AA は Output の後の sRGB 画像で効く
// (回 67 / I25 2 周目: SMAA を加え、FXAA は最後の 1 回として残す)。
const postfx = createPostFX(renderer, scene, camera, window.innerWidth, window.innerHeight);

// ---- ゲームの内容 ----
// M02 (回 79): マップは MapManager が作る。load() は前のマップを dispose して
//   から新しいマップを作る (仕組みは常に "替えても安全な形")。
//   今のところ選べるマップは harbor だけなので、遊びの中でマップは替わらない。
const mapMgr = createMapManager(scene);
// 回 61: マップは 替わる (switchMap)。world / bots / squad / pickups は let にした。
let world = mapMgr.load('harbor');
const effects = new Effects(scene);
const hud = new Hud();
const player = new Player(camera, renderer.domElement);
let bots = createBots(world.botSpawns, world.botWaypoints);
for (const b of bots) scene.add(b.group);
// 連携 (回 41 / I39): "誰が接触しているか" と "どこで音がしたか" の共有状態。
// 毎フレーム squad.update(dt) → 各 bot.update(..., squad) の順で呼ぶ。
let squad = createSquad(bots);
// 体力の箱 (回 29 / I27 → 回 80 / M16): 2 つ。拾うと回復し、少し経つとまた出る
// (小さな地図にも出す)。出る所はマップデータ (world.pickups) — どのマップも同じ遊び。
// collider / rayTargets には入れないので hit スキャンと視認は不変。
// 地面の 高さは マップの 坂の データ (world.slopes) から 計算する (回 90 / M16 2 周目)。
let pickups = createPickups(scene, world.pickups, world.slopes);

// 成績 (回 38 / I36): 倒した数・当てた率・ラウンドごとの勝ち負け。
// 記録は stats.js (純粋モジュール) が持ち、ここでの仕事は
//   ① 撃つ/当たる/倒すの 3 か所を record する
//   ② ゲームの終わりに画面へ出す
// flow.js には deps として渡し、ラウンドの結果 (endRound) を積ませる。
const stats = createStats();

// ---- 状態 (ラウンドの流れは flow.js の状態機械。回 14) ----
// phase は 'title' | 'play' | 'roundEnd' | 'gameOver' の 4 値 (RULES)。
// 開始前の 3・2・1 は phase 'play' のまま countdownT で数える。
const SCREENS = { title: titleScreen, mapselect: mapselectScreen, roundend: roundendScreen, gameover: gameoverScreen, pause: pauseScreen };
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
    // 回 48 (I30 の 3 周目): 発数だけでなく "受けたダメージ" も出す
    // (damage は flow.js が player.dmgFromBot から渡す。記録が無い時は 0 →
    // 発数だけの表示に落ちる。0 発の時は従来どおり空文字)。
    const dmg = Number.isFinite(info.damage) ? info.damage : 0;
    $('roundend-killer-sub').textContent = info.hits > 0
      ? 'このボットから ' + info.hits + ' 発あたった' + (dmg > 0 ? ' · ' + dmg + ' ダメージ' : '')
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
  // 成績のまとめ 1 行 (3 周目): "3 勝 2 敗 · ベストは R3 · 6 倒した" を
  // スコアの下に出す。計算は stats.js の matchSummary (別計算しない)。
  const sum = matchSummary(stats);
  $('go-summary').textContent = sum.bestText ? `${sum.text} · ${sum.bestText}` : sum.text;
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
  // 命中率の位 (3 周目): S/A/B/C の札を命中率の横に出す。
  // 1 発も撃たない (null) のは従来どおり空 ("—" の横に位は見せない)。
  const rank = accuracyRank(stats.accuracy());
  $('go-acc-rank').textContent = rank === null ? '' : rank;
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
    // ベストラウンド (3 周目): 倒した数が最多のチップに ★ と光を付ける。
    // 判定は matchSummary.bestIndex (stats.js の純粋関数。同点は早い方)。
    if (i === sum.bestIndex) chip.classList.add('best');
    chip.style.setProperty('--i', String(i));
    chip.textContent = (i === sum.bestIndex ? '★ ' : '') + roundChipText(r, i);
    roundsEl.appendChild(chip);
  });
  // 音は flow.js の finishRoundEnd が鳴らす (sfxGameWin / sfxGameLose)
}

// 回 61 (G24 2 周目): flow の deps を "変数" として持つ。マップが替わる時に
//   world / bots / squad / pickups を 差し替える (flow.js は これを 呼び出し時に読む)。
const flowDeps = {
  player, bots, world, effects, hud, audio, pickups, stats, squad,
  setScreen, onRoundEnd, onGameOver,
};
const flow = createFlow(flowDeps);
const game = flow.game;

// ---- G24: マップを選ぶ画面 ----
// 枠は index.html に 4 つある (data-map)。絵は thumbs.js が canvas に描く (load 時 1 回)。
// まだ無いマップは .soon (薄く) + "準備中" の札を出す。選択の枠 (.sel) は
// game.mapSel に合わせて refreshMapSelectUI が付ける (変わった時だけ DOM を触る)。
const mapCards = [];
for (const def of MAP_DEFS){
  const el = $('map-card-' + def.id);
  if (!el) continue;
  const cv = el.querySelector('canvas');
  const ctx = cv && cv.getContext ? cv.getContext('2d') : null;
  if (ctx) drawThumb(ctx, def.id, 0);
  // 回 24: 絵を 動かす (phase 'mapSelect' の 間だけ メインループが 描き直す)。
  // ctx を 覚えておく (毎フレーム query しない)。canvas が 無い 環境でも
  // 枠の 付け外しは 動くように ctx 無しで 登録する。
  if (!def.available){
    el.classList.add('soon');
    const soon = el.querySelector('.map-soon');
    if (soon) soon.classList.remove('hidden');
  }
  // 回 83: hover で 詳細の 1 行を その枠の 物に 差し替える。離れたら
  // 選択の 枠に 戻る (選択そのものは 変えない: 選べるのは クリックと 数字キーだけ)。
  el.addEventListener('mouseenter', () => setMapDetail(def.id));
  el.addEventListener('mouseleave', () => setMapDetail(game.mapSel));
  mapCards.push({ id: def.id, el, ctx });
}
// 回 24: 枠の 絵の animation。mapSelect の 間だけ 約 12 fps で 描き直す
// (遊ぶ画面では 絵は 動かない — 毎フレームの 絵と 二重に 動かさない)。
// 位相は 連続の 時刻 (thClock)。1 枚の 絵は 240×140 の canvas 2D だけ。
const THUMB_FPS = 12;
let thClock = 0, thAcc = 0;
function updateThumbAnim(dt){
  thClock += dt;
  thAcc += dt;
  if (thAcc < 1 / THUMB_FPS) return;
  thAcc = 0;
  for (const c of mapCards){
    if (c.ctx) drawThumb(c.ctx, c.id, thClock);
  }
}
let lastMapSel = null;
// 回 83 (G24 2 周目): 詳細の 1 行 (#mapselect-detail)。選んでいる マップ または
// 载っている マップ の 名前 + 状態の札 を 書く。準備中の 枠は 薄くて
// 名前が 読みにくいので、ここに 大きく 出す (RULES の "4 つの枠に名前を 出す" を 1 歩 補う)。
const mapDetailName = $('mapselect-detail-name');
const mapDetailState = $('mapselect-detail-state');
function setMapDetail(id){
  const def = MAP_DEFS.find(d => d.id === id);
  if (!def || !mapDetailName || !mapDetailState) return;
  mapDetailName.textContent = def.name + ' — ' + def.sub;
  mapDetailState.textContent = def.available ? '選べる' : '準備中';
  mapDetailState.className = 'detail-state ' + (def.available ? 'open' : 'soon');
}
function refreshMapSelectUI(){
  if (lastMapSel === game.mapSel) return;
  lastMapSel = game.mapSel;
  for (const c of mapCards) c.el.classList.toggle('sel', c.id === game.mapSel);
  setMapDetail(game.mapSel);
}

// タイトル画面のカメラ (回 28): マップの上をゆっくり一周する (titlecam.js)。
// 軌道の検査は tools/title-check.mjs が node でやる。
// 回 44 (3 周目): 軌道は "マップごとの台帳" (maps/index.js の MAP_TITLE_ORBITS) から
// 選ぶ。今のところ選べるマップは harbor だけなので港の軌道が入るが、
// マップが足された瞬間から "そのマップの軌道" で回る (検査も台帳駆動)。
const titleCam = createTitleCam(MAP_TITLE_ORBITS[mapMgr.currentId] || TITLE_ORBIT);

// ---- G24 2 周目 (回 61): マップの 切り替え ----
// マップを選ぶ画面で 確定した時、まず マップを 替える (MapManager.load は
// 前のマップを dispose して 形の検査を する)。それから:
//   - ボットと 連携を 新しいマップの spawn / 巡回点で 作り直す
//   - 体力の箱を 新しいマップの 場所に 作り直す (pickups.dispose → createPickups。
//     坂の データも そのマップの物に 差し替える = どのマップも 同じ遊び)
//   - flow の deps を 差し替える (flow.js は 呼び出し時に deps.world 等を読む)
//   - 環境の映り込みを 新しいマップの 日の向きで 作り直す (テカリと 影の向きが 一致)
//   - タイトル / マップを選ぶ 画面の 軌道を そのマップの物に 替える
function switchMap(id){
  if (id === mapMgr.currentId) return;
  world = mapMgr.load(id);
  // 回 72 (G24 2 周目 / M14): 前のボットは dispose する (remove だけでは
  // geometry / material が 漏れる — tools/mapcycle-check.mjs が 検査)。
  // b.dispose() は group を parent から 外すのも 含める。
  for (const b of bots) b.dispose();
  bots = createBots(world.botSpawns, world.botWaypoints);
  for (const b of bots) scene.add(b.group);
  squad = createSquad(bots);
  pickups.dispose();
  pickups = createPickups(scene, world.pickups, world.slopes);
  Object.assign(flowDeps, { world, bots, squad, pickups });
  if (envInfo && envInfo.texture) envInfo.texture.dispose();
  envInfo = createEnvironment(renderer, scene, world.sun.position.clone().normalize());
  titleCam.setOrbit(MAP_TITLE_ORBITS[id] || TITLE_ORBIT);
  // 新しいマップの 材质を 先に コンパイル (回 8 の 教訓: 初フレームの コンパイルが
  // 遅い環境で "切り替えた瞬間の コマが 紺" に ならないように)。
  renderer.compile(scene, camera);
}
// 確定 (Enter か クリック): マップを 替えてから ラウンドを 始める。
// flow.confirmMap() の 前に 呼ぶので、startRound は "新しいマップ" で 動く。
function confirmSelectedMap(){
  switchMap(flow.game.mapSel);
  flow.confirmMap();
}

// 回 44 (I26 3 周目): ゲームの名前の "文字のデザイン"。
// 名前の 1 文字ずつを span (.tl) で包み、style.css が 1 文字ずつ遅らせて
// 立ち上がる入りと 光の帯の波 (--i の delay) を掛ける。計画 (何文字・どれが
// 空白か) は titletext.js の letterPlan (純粋モジュール) なので検査が node でできる。
// JS が動かない環境では index.html の地のテキストのまま (フォールバック)。
function buildTitleLetters(id){
  const el = $(id);
  if (!el) return;
  const plan = letterPlan(el.textContent);
  el.textContent = '';
  for (const p of plan){
    const s = document.createElement('span');
    s.className = p.space ? 'tl tl-sp' : 'tl';
    s.textContent = p.space ? '\u00a0' : p.ch;
    s.style.setProperty('--i', String(p.i));
    el.appendChild(s);
  }
}
buildTitleLetters('title-name');
buildTitleLetters('title-echo');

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
// (tools/state-check.mjs が全 phase の値を検証する)。12 キーは RULES で凍結
// (G26 で pos が 加わった)。
// G26: stairSpot / placePlayer / mapInfo も ここに置く (階段と 遮蔽物の 点検用)。

// 坂の "下から 2 m 手前 + 上りの向き" を マップ自身の データ (world.slopes)
// から 導く — 別計算を しない (回 2 の 教訓)。yaw 0 = -z (playerSpawn と 同じ)。
// 低い端は y が 小さい 側。上りは 低い端 → 高い端 の 向き。
// 回 95 (N06): マップが stairSpot を 自分で 返す 場合 (遺跡の 高い通路の
//   階段など) は その値を 優先する。値は マップの 階段の 定義から 導いて
//   ある (ruins.js の PASS / PASS_STAIR) — ここでも 別計算を しない。
function stairSpotOf(w){
  if (w && w.stairSpot && Number.isFinite(w.stairSpot.x) &&
      Number.isFinite(w.stairSpot.z) && Number.isFinite(w.stairSpot.yaw)){
    return { x: w.stairSpot.x, z: w.stairSpot.z, yaw: w.stairSpot.yaw };
  }
  const s = w && w.slopes && w.slopes[0];
  if (!s) return null;
  const HALF_PI = Math.PI / 2;
  if (s.axis === 'x'){
    const low = s.y0 <= s.y1 ? s.x0 : s.x1;
    const high = s.y0 <= s.y1 ? s.x1 : s.x0;
    const dir = Math.sign(high - low); // +1 = +x 方面へ 上がる
    return { x: low - dir * 2, z: (s.z0 + s.z1) / 2, yaw: dir > 0 ? -HALF_PI : HALF_PI };
  }
  const low = s.y0 <= s.y1 ? s.z0 : s.z1;
  const high = s.y0 <= s.y1 ? s.z1 : s.z0;
  const dir = Math.sign(high - low); // +1 = +z 方面へ 上がる
  return { x: (s.x0 + s.x1) / 2, z: low - dir * 2, yaw: dir > 0 ? Math.PI : 0 };
}

window.__game = {
  renderer, scene, camera,
  getState(){
    return readState(game, player, bots);
  },
  // G26: stairSpot(mapId) → { x, z, yaw } か null。
  // 今ロード中の マップなら その world から 読む。違う マップなら 仮の scene に
  // 一回 作って 読んで dispose する (同じ ビルダー = 別計算を しない)。
  stairSpot(mapId){
    if (world && mapId === mapMgr.currentId) return stairSpotOf(world);
    const build = MAP_BUILDERS[mapId];
    if (!build) return null;
    const tmp = new THREE.Scene();
    let w = null;
    try {
      w = build(tmp);
      return stairSpotOf(w);
    } catch (e){
      return null;
    } finally {
      if (w){ try { w.dispose(); } catch (e){ /* 戻り値の失敗を 隠さない */ } }
    }
  },
  // G26: placePlayer(x, z, yaw) — 点検だけ。遊んでいる 間に プレイヤーを
  // その位置の 地面の上に 置く。地面の 高さ = 坂 (slopeHeightAt) +
  // その位置に 乗る collider が あれば その 上面 (箱の 上にも 置ける)。
  placePlayer(x, z, yaw){
    if (!world) return;
    let gy = slopeHeightAt(world.slopes, x, z);
    for (const b of world.colliders){
      if (x > b.min.x && x < b.max.x && z > b.min.z && z < b.max.z && b.max.y > gy) gy = b.max.y;
    }
    player.entity.pos.set(x, gy, z);
    player.entity.vel.set(0, 0, 0);
    player.entity.vy = 0;
    player.entity.onGround = true;
    player.yaw = yaw;
    player.pitch = 0;
    // 回 93 (N04): カメラの足もと追従も teleport 先に 合わせる
    // (なめらかに 追うと "置き直した" が 視点上でも 読めて 点検が 乱れる)。
    player.camY = gy;
  },
  // G26: mapInfo() → { map, cover, stairs, props }。
  //   cover = collider の 数 (弾と 视线を 止める 物は 全部 ここにある)
  //   stairs = 坂の 数 + 階段の 数 (マップの stairCount。無ければ 0)
  //   props = 小物の 数 (マップの propCount。港 18 / 現場 30 (回 22) / 遺跡 52 (回 98)
  //   / 公園 10 (回 24 で 足した — 前は 抜けていて 0 だった))
  mapInfo(){
    if (!world) return null;
    return {
      map: world.id,
      cover: world.colliders.length,
      stairs: world.slopes.length + (world.stairCount || 0),
      props: world.propCount || 0,
    };
  },
};

// ---- プレイヤーの撃つ (ヒットスキャン) ----
// 撃つごとの object 生成をなくすための一時ベクトル (回 15)。
// onFire は同期的に使い切り、effects.shell は pos / rightDir を内部で clone するので
// 一時ベクトルの使い回しで安全。
const _up = new THREE.Vector3(0, 1, 0);
const _fireRight = new THREE.Vector3();
const _fireEject = new THREE.Vector3();
const _fireNeg = new THREE.Vector3(); // 撃った方向の逆向き (回 83 / I14: clone をやめる)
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
// ダッシュ終わり (回 38 / I20 3 周目): 速さが落ちる瞬間に足元で "滑って止まる"。
// 開始 (14 粒) より少なめの 6 粒。沈み (player.js の landDipVel インパルス) と
// 同じ瞬間に起こるので "勢いが着地する" 読みになる。
player.onDashEnd = () => {
  _dashDust.copy(player.entity.pos);
  _dashDust.y += 0.08;
  _dashDust.addScaledVector(player.dashDir, -0.2);
  effects.dust(_dashDust, player.dashDir, 6);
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
// 撃たれた (回 32 / I30 → 回 72 の 2 周目 → 回 48 の 3 周目): 被弾ビネット + 攻撃者の方角を
// 画面の端の赤橙の弧で示す。角度は "今向いている方" からの相対 (右が正 → 弧は時計回りに回る)。
// fromPos はボットの体の中心 (bots.js が渡す)。居ない時は真上の弧にフォールバック。
// 2 周目: 撃った方の座標を hud へ渡す → 弧が毎フレーム "撃った方" へ追従する。
// 3 周目 (回 48): ① ビネットの強さを距離で変える (近い撃ち手ほど強い: 6m 以下 1.0、
// 40m 以上 0.6) ② 弧に "撃った人" の札 (#N) を付ける (方向と "誰" がつながる)。
player.onDamage = (fromPos, fromBot) => {
  let ang = 0;
  let src = null;
  let strength = 1;
  if (fromPos){
    ang = relAngleRad(player.yaw, fromPos.x, fromPos.z,
      player.entity.pos.x, player.entity.pos.z);
    src = { fx: fromPos.x, fz: fromPos.z };
    // 距離 → 強さ (回 48): 6m 以下で 1.0、40m 以上で 0.6、間は直線。
    // "至近から撃たれた" と "遠くから撃たれた" の緊迫さが変わる。
    const dist = Math.hypot(fromPos.x - player.entity.pos.x,
      fromPos.z - player.entity.pos.z);
    strength = Math.max(0.6, Math.min(1, 1 - (dist - 6) / 85));
  }
  hud.flashDamage(ang, src, {
    strength,
    tag: fromBot && Number.isInteger(fromBot.index) ? '#' + (fromBot.index + 1) : null,
  });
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
    const normal = hitNormal(h, _fireNeg.copy(dir).negate());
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
    const normal = hitNormal(h, _fireNeg.copy(dir).negate());
    effects.spark(h.point, normal, 8);
    effects.decal(h.point, normal);
  }
};

// ---- 画面の切り替え ----
function showScreen(el){
  for (const s of [titleScreen, mapselectScreen, roundendScreen, gameoverScreen, pauseScreen]) s.classList.add('hidden');
  if (el) el.classList.remove('hidden');
}

// ---- 入力 (開始・再開: Enter かクリックでやり直し) ----
function userStart(){
  audio.initAudio();
  audio.resumeAudio();
  if (game.phase === 'title' || game.phase === 'gameOver'){
    // G24: タイトル / ゲームの終わり → マップを選ぶ画面へ
    // (そこで Enter か クリックでもう一度 → 選んだマップで始まる)
    // 回 44: 遊びの視点 (ゲームの終わり) から戻る時は 軌道へ "寄る" (つなぎ目なし)。
    // タイトル画面の時はカメラは既に軌道上なので 寄らない (そのまま回し続ける)。
    if (game.phase !== 'title') titleCam.beginSettle(camera);
    flow.openMapSelect();
    audio.sfxUiSelect();
  }
}

document.addEventListener('keydown', (e) => {
  if (game.phase === 'mapSelect'){
    // G24: 数字キー 1〜4 か ← → で選び、Enter で始める
    if (e.code === 'Enter'){
      confirmSelectedMap();
    } else if (e.code === 'ArrowLeft'){
      flow.moveMapSel(-1);
      audio.sfxUiSelect();
    } else if (e.code === 'ArrowRight'){
      flow.moveMapSel(1);
      audio.sfxUiSelect();
    } else {
      const m = /^(?:Digit|Numpad)([1-4])$/.exec(e.code);
      if (m){
        if (flow.selectMapByNum(+m[1])){
          audio.sfxUiSelect();
        } else {
          // 回 83 (G24 2 周目): 準備中の 数字キーでも "選べない" を 伝える
          // (従来は 無音で 何も 起这らなかった)。枠を しんませて 低い 2 打。
          const def = MAP_DEFS.find(d => d.num === +m[1]);
          const card = def && $('map-card-' + def.id);
          if (card){
            card.classList.remove('deny');
            void card.offsetWidth; // リフロー強制 (アニメを再スタート)
            card.classList.add('deny');
          }
          audio.sfxUiDeny();
        }
      }
    }
    return;
  }
  if (e.code === 'Enter'){
    if (game.phase === 'title' || game.phase === 'gameOver') userStart();
  }
});
document.addEventListener('click', (e) => {
  if (game.phase === 'mapSelect'){
    // G24: 枠のクリックで選んで始める (選べるマップだけ)。
    // 枠以外のクリックは "今の選択で始める"。準備中の枠はしんで断る。
    const card = (e.target && e.target.closest) ? e.target.closest('.map-card') : null;
    if (card){
      const id = card.dataset ? card.dataset.map : null;
      if (id && isAvailable(id)){
        flow.selectMapById(id);
        confirmSelectedMap();
        return;
      }
      card.classList.remove('deny');
      void card.offsetWidth; // リフロー強制 (アニメを再スタート)
      card.classList.add('deny');
      return;
    }
    confirmSelectedMap();
    return;
  }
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

  // マップの 毎フレームの 動き: 公園の 噴水の 水 (水柱・水面の 揺れ・
  // 水しぶき・街灯の またたき) と 遺跡の 砂ぼこり (G24 2 周目)。
  // world.update は optional (harbor は 無い)。
  // どの phase でも 呼ぶ — タイトル / マップを選ぶ 画面の 背景でも 噴水は 動く。
  if (world.update) world.update(dt);

  // pointer lock が取れなかったら一時停止画面へ (猶付後)
  if (game.phase === 'play' && !player.locked && !game.paused){
    game.lockGraceT -= dt;
    if (game.lockGraceT <= 0){
      game.paused = true;
      showScreen(pauseScreen);
    }
  }

  if (game.phase === 'title' || game.phase === 'mapSelect'){
    // G24: マップを選ぶ画面でも背景のカメラは回し続ける (タイトルと同じ絵)。
    // 選択の枠は game.mapSel を読んで必要時だけ更新する。
    titleCam.update(dt, camera);
    refreshMapSelectUI();
    // 回 24: 枠の 絵は mapSelect の 間だけ 動く (タイトルでは 静かなまま)。
    if (game.phase === 'mapSelect') updateThumbAnim(dt);
  } else if (game.phase === 'play' && !game.paused){
    if (game.countdownT > 0){
      // 開始前の 3・2・1 (回 14): タイマーは進まない。プレイヤーは動かない・撃たない
      // (player.frozen)。ボットも動かない。視点だけ動かせる。
      flow.stepCountdown(dt);
      player.update(dt, world.colliders, world.slopes, world.half, world.slowZones);
    } else {
      flow.stepPlay(dt);
      player.update(dt, world.colliders, world.slopes, world.half, world.slowZones);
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
      // しゃがみの印 (回 17 / N11): HUD の #crouch-mark の 出し分け
      crouch: player.crouch,
      spread: player.crossSpread01,
      timeLeft: game.timeLeft,
      playerWins: game.playerWins,
      botWins: game.botWins,
      botsAlive: bots.filter(b => b.alive).length,
      // ラウンドの番号 (回 82 / I12 3 周目): HUD の "ROUND n" 表示用 (readState と同じ game.round)
      round: game.round,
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
