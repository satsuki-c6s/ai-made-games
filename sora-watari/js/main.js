// ソラワタリ — 本体: 組み立て・状態機械・物理・カメラ・ループ
// (I37 2周目: 障害物の 当たりは js/obstacles.js・ボットの 頭は js/bots.js に
//  役割ごとに 分割した。コース=course.js・走り手=runner.js・HUD=ui.js・
//  音=audio.js・後処理=post.js/grade.js。動きは 変えない)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { makeGradeShader } from './grade.js';
import { PAL, D } from './palette.js';
import { makeGapLabelTexture, pruneGapLabelTextures, gapLabelCacheSize, disposeGapLabelTextures } from './textures.js';   // I30 2周目: 距離ラベル
import { buildStage, KILL_Y, CLOUD_Y } from './stage.js';
import { buildCourses, disposeCourseMaterials, WALL_H, GLOW_GOLD, GLOW_VIOLET, GLOW_PULSE } from './course.js';
import { RunnerVisuals, makeRunnerColors } from './runner.js';
import { FX } from './fx.js';
import { makeCelebration, cheerHop } from './celebration.js';
import { AudioSys } from './audio.js';
import { UI } from './ui.js';
import { camBlocked, camSafeFraction, camPathFraction, shakeSample,
  camPushOutCyl, pickCamOrbitRadius } from './camera.js';
import { makeGameState, ROUND_INTRO_TIME } from './gamstate.js';
import { checkFall, checkCheckpoint } from './flow.js';
import { rankOf, aheadOf, makeRankWatch } from './rank.js';
import { makeRoundStats } from './results.js';
import { paradePose, paradeHop, PARADE } from './parade.js';
import { applyViewport, bindViewportResize, MAX_DPR, FpsGovernor } from './viewport.js';
// I37 2周目: 役割ごとの 分割 — 障害物の 当たり (js/obstacles.js) と
// ボットの 頭 (js/bots.js)。論理は 切り出し前の main.js と 同じ。
import { makeObstacleHits, RUNNER_R } from './obstacles.js';
import { makeBotAI, assignPersonalities, applyPersona } from './bots.js';

// ---- 定数
const G = 22;
const JUMP_V = 9.0;
const PLAYER_SPEED = 7.0;
// 走りの手応え (I03): 地面は「加速は快晴・手放すと素早く止まる」、空中は「少しだけ向きを変えられる」
const ACCEL_RUN = 30;
const DECEL_RUN = 36;
const ACCEL_AIR = 5.5;
// I03 2周目: 手応えの 一段上げ。
//  - TURN_BREAK: ブレーキ/ターン — 今の 速度と 逆向きの 入力では もっと 強く 止める
//    (方向の 転換が カクつかずに 決まる。DECEL_RUN の 1.45 倍)
//  - COYOTE_T: コヨーテ — 縁から 出た 後 0.12 s は ジャンプが 生きている
//    (「跳んだ はず」が 抜ける のを 防ぐ)
//  - JUMP_BUF_T: ジャンプ バッファ — 着地の 直前に 押した 押しを 覚える
//  - LAND_REC_T: 強い 着地の 後 0.22 s 加速が 半分 (重たい 起き上がり)
const TURN_BREAK = 52;
const COYOTE_T = 0.12;
const JUMP_BUF_T = 0.16;
const LAND_REC_T = 0.22;
// I03 3周目: 手応えの もう一段。
//  - RAMP: 加速の 立ちのぼり — 同じ 方向の 入力を 押し続けている 間、
//    加速が 60% → 100% へ 0.3 s で 増える (「踏み込み →  momentum が 乗る」)。
//    逆向き・手放し・空中では リセット (TURN_BREAK は そのまま 強い 方へ)。
//  - DIVE_AIR: 飛び込み 中の 空中制御は 弱い (運動量が 保たれる = 突っ込みは
//    コミットした 動き。普通の ジャンプは ACCEL_AIR の「少しだけ」のまま)。
//  - GETUP_FRICTION: 飛び込み着地後の 起き上がり中、摩擦が 弱い
//    (着地 → すべって → 起き上がる。はじかれた後の 着地にも 同じ 流儀)。
//  - STEP_DOWN: 足下に 床が 現れた とき 0.35 m まで .snap (段差の  descent が
//    なめらか — 階段を 降りるときの 引っかかり・微小ジャンプ・足元の 埃が 無い)。
const RAMP_T = 0.30;
const RAMP_MIN = 0.6;
const DIVE_AIR = 1.6;
const GETUP_FRICTION = 16;
const STEP_DOWN = 0.35;
// ラウンドの 数 (QUALIFY/ROUND_TIME/countdown/roundEnd) は js/gamstate.js が 持つ (I21)

// ---- 基盤
const holder = document.getElementById('canvas-holder');
// 回 69: preserveDrawingBuffer — headless の 点検 capture で canvas が
//   空 (ページの 松青の 地だけ) に 写る 問題への 対策。drawing buffer を
//   保持して screenshot が 常に 最終コマを 拾えるようにする (コストは
//   三角形 30k/500k・fps 60 の 余裕で 無視できる)。見た目は 無変更。
const renderer = new THREE.WebGLRenderer({
  antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true,
});
// サイズと DPR は viewport.js が 1 本の経路で 扱う (I28):
// composer 作りの直後に applyViewport() を 1回 + resize で bindViewportResize()。
// (EffectComposer は 構築時の pixel ratio を 覚えるので、後から変えるなら
//  composer.setPixelRatio も 呼ぶ必要が ある — viewport.js の 中身)
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// ACES + sRGB は OutputPass が 1 回だけ行う (vendor three: レンダーターゲットへ描く時
// マテリアル側は tone mapping をスキップする — three.module.js の getParameters を確認済み)。
renderer.toneMapping = THREE.ACESFilmicToneMapping;
// 露出 (回 29: 1.0 → 0.94・回 32: 0.94 → 0.86・回 47: 0.86 → 0.80):
// 回 47 (I02 2周目): 点検写真の 明るさ平均 170-183/255・道が 白一色。
// 霧 (near 85) と 道の 地を 暗くした うえで さらに 7% 下げて
// ハイライトの 転がりを 詰める (黄昏の 雰囲気は 空と fog が 担う)。
// 回 88 (I02 3周目): 0.80 → 0.77。stage.js の 陰影 変更 (半球光 0.46・
// 地色 暗め・太陽 2.85) と 一组で 点検写真の 明るさ平均 157-160 を
// 黄昏の 明るさ (≈135-145) へ 下げ、影の 散らばりを 出す。
renderer.toneMappingExposure = 0.77;
renderer.outputColorSpace = THREE.SRGBColorSpace;
holder.appendChild(renderer.domElement);

// 回 70: context-lost 診断 — headless の 点検写真が 回 53 から 全部
//   「ページの 松青の 地」 になる 問題の 原因を 確定させる ための 手。three の
//   'Context Lost.' は console.log なので 点検の 「console エラー」に かからず
//   気づけない。ここで console.error を 1回 出すので、次回の 点検で
//   「エラー 1件 (context lost)」 なら = context lost が 原因確定。
//   0件のまま 写真が 松青の 地のままなら = 合成側の 問題 (cause elsewhere)。
renderer.domElement.addEventListener('webglcontextlost', () => {
  console.error('game: WebGL context lost — canvas は 空白になる (回 70 診断)');
});

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, window.innerWidth / window.innerHeight, 0.1, 900);
camera.position.set(0, 6, 14);

const stage = buildStage(scene, renderer);
const courses = buildCourses();
for (const c of courses) scene.add(c.group);
const fx = new FX(scene);
const celebration = makeCelebration(scene, fx);   // I34: ゴールの演出 (紙吹雪・光・優勝の台)
const audio = new AudioSys();
const ui = new UI();

// postprocessing: Render (4× MSAA) → GTAO → Bloom → SMAA → Output → Grade
// (SMAA は linear space で動くので OutputPass の前に置く — vendor の SMAAPass.js の doc に明記)
// (I25 2周目・回 71: composer の バッファに 4× MSAA — 細い線や 柵の エイリアス
//  は 几何の 端が 標本化不足の 物なので、post の SMAA/FXAA より MSAA が 直接効く。
//  SMAA は その上の 2 枚目 (光る物の 輪郭や テクスチャの 端の なめし) として 据え置き。
//  renderer の antialias:false は 正解のまま — 既定FB は チェーンを 通らないので
//  MSAA は composer の レンダーターゲット (WebGL2 の multisample RT) に 乗せる。
//  viewport.js の setSize は samples を 保持する (WebGLRenderTarget.setSize は
//  samples を 触らない) なので resize の 経路は 無変更。)
//
// bloom の選び方 (I07): 閾値 0.85 は「光る物だけが光る強さ」の線。
//   光らない物の最大輝度: 道の上面 ~0.31 / 太陽向き垂直面 ~0.43 / 雲・空のすないろ ~0.81
//   (合成後はもっと下がる) → 全部 0.85 未満で bloom にかからない。
//   光る物の輝度: きんいろ emissive 2.6 → 1.57 / すみれ emissive 6.5 → 0.98 /
//   頭頂の光球 (basic ×2.2) → 1.33 / 太陽の光盤 (×1.5) → ~1.0 → 全部阈値 above。
//   (すみれは青寄りなので輝度重みが 0.072 しかなく、intensity を 6.5 まで上げる必要がある)
// I25 2周目 (回 71): 4× MSAA を composer の バッファに (細い線・柵の ちらつき対策)。
// 寸法は 初期の 窓サイズ (pixel ratio は ここで 1 のまま — applyViewport が
// 後から setSize で 窓サイズ × DPR に し直し、samples は 保持される)。
const MSAA_SAMPLES = 4;
const composerRT = new THREE.WebGLRenderTarget(
  Math.max(2, Math.round(window.innerWidth)),
  Math.max(2, Math.round(window.innerHeight)),
  { type: THREE.HalfFloatType, samples: MSAA_SAMPLES });
composerRT.texture.name = 'EffectComposer.rt1';
const composer = new EffectComposer(renderer, composerRT);
composer.addPass(new RenderPass(scene, camera));
// I38: GTAO — 物の接する所 (走者の足の下・柱の根・棒と床の挟間・タイルの継ぎ目)
// に やわらかい 環境遮蔽 (接する陰) を 入れる。RenderPass の 直後・Bloom の 前に
// 置く のが 順序の 意図: AO で 暗くなった 所は bloom が 拾わない
// (Bloom の 後に 置くと 光の halo まで 暗く なって 変になる)。
// 「軽く」の 配分 (fps ≥ 30 を 守る ため):
//  - samples 16 (既定) — 3 方向 × 6 step × 2 tap。ノイズは poisson denoise が ならす。
//    (回 84 でも 据え置き — samples を 上げると 全面パスの コストが 比例で 上がる)
//  - setSize を 半解像度に  intercept (下) — GTAO + denoise の 画素コストが 1/4。
//    接する陰は 低周波なので 半解像でも ぼやけは 許容 範囲 (blend は bilinear で
//    upsample される)。ソフトウェア描画でも fps を 守る ための 取り分。
// 回 84 (I38 2周目): 接する陰を 「一段 良く」 — 画素コストを 増やさずに
//  陰の 見える 量だけ を 上げた (半径と 遮蔽曲線と 合成の 3 つ):
//  - radius 0.5 → 0.8 m — 接する 規模の 遮蔽は そのままで、足の下・柱の根・
//    棒と床の 挟間が ちゃんと 沈む 範囲 だけ 少し 広げた (tap の 数は 変らない)。
//  - distanceExponent 1 → 1.2 — tap を 面の 近くに 寄せて 接する 陰を 締める
//    (offset = pow((j+1)/STEPS, exp) — exp を 上げると 中心 側の tap が 増える)。
//  - scale 1 → 1.3 — ao = pow(ao, scale) の 曲線が 深くなる = 遮蔽が 濃く 出る。
//    全面 暗転ではなく 接する 所だけ が 沈む 形は そのまま。
//  - blendIntensity 0.8 → 0.9 — 合成を 少し 強く。0.8 の ままだと 霞んだ 画面で
//    陰が 読みにくかった (回 84 の 点検写真)。1.0 まで 上げないのは 全面を
//    暗くしすぎない ため (1周目と 同じ やさしさを 保つ)。
const gtao = new GTAOPass(scene, camera, window.innerWidth, window.innerHeight,
  undefined, { radius: 0.8, distanceExponent: 1.2, thickness: 1, scale: 1.3, samples: 16 });
gtao.output = GTAOPass.OUTPUT.Default;
gtao.blendIntensity = 0.9;
// 半解像度: EffectComposer.setSize は 全パスに 「窓サイズ × DPR」を 渡すので、
// GTAO だけ を 受けて 半分に する (最小 2 px)。G-buffer (法線/深度の 再描画)
// も 一緒に 半解像に なって 安くなる — 14.6k 三角形の 場面なので 精度は 十分。
const gtaoSetSize = gtao.setSize.bind(gtao);
gtao.setSize = (w, h) => gtaoSetSize(Math.max(2, Math.round(w / 2)), Math.max(2, Math.round(h / 2)));
composer.addPass(gtao);
// 回 29: strength 0.75 → 0.62・radius 0.6 → 0.5。
// 回 32 の 白飛び 見直し: strength 0.62 → 0.48 (後光の 強さを さらに 詰める)。
// 回 47 (I02 2周目): 0.48 → 0.40 (霞みの 三番手)。
// 回 52 (I07 2周目): 0.40 → 0.55・radius 0.5 → 0.6。霞みの 原因は
//   阈値の 低さだった (雲・空の すないろ 0.81 が 阈値 0.82 に かかっていた)
//   ため、阈値 0.85 が 光らない物の 最大輝度 (0.81) より上にある 限り
//   strength を 上げても 霞まない — 上がるのは 光る物の 後光だけ。
//   光る物 (門・輪・道の縁・頭頂の光球) の 後光を 一段 強く するため。
//   阈値 0.85 は 据え置き (光る物だけが 光る) — test-post が 検査している。
// 回 93 (I07 3周目): 後光を 「締めて 強く」 — radius 0.6 → 0.45・strength 0.55 → 0.62。
//   回 92 の 点検写真 (play/start) で 読めた 弱点は 後光の 広さだった:
//   radius 0.6 の ままだと 輪の 後光が 100 px 以上 広がって 道の 上まで 白く 霞み、
//   頭頂の 光球 24 個の 後光が 重なって 画面を 桃色に 包んだ。
//   radius を 締める と 後光は 光る物の 縁に 付く 形になり、霞みは 消える。
//   strength を 少し 上げる のは 締めた 分を 中心の 後光に 戻す ため —
//   「光る物だけが 光る」は 阈値 0.85 が 守る (光らない物の 最大輝度 0.81
//   は 回 88 の 照明でも 据え置き — 道 ~0.30・雲 ~0.80・test-post が 検査)。
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight), 0.62, 0.45, 0.85);
composer.addPass(bloom);
// SMAAPass の コンストラクタは 引数を 取らない (vendor の SMAAPass.js: constructor())。
// 解像度は EffectComposer.setSize が 全パスに 「窓サイズ × pixelRatio」を 渡すので
// (vendor の EffectComposer.js: pass.setSize(width * pixelRatio, ...))、
// ここに 窓サイズを 渡す必要は ない — 古い 呼び方だった ため 消した (I32)。
// UnrealBloomPass の 引数 (初期 resolution) は 構築時のみ 使われ、
// そのあとも setSize で 追従する (bloom の mip は 常に 半解像度から)。
// I25 3周目 (回 111): SMAA の 品質を 一段 上げる (vendor 既定 = medium preset)。
//   vendor SMAAShader.js の 既定: SMAA_THRESHOLD 0.1・SMAA_MAX_SEARCH_STEPS 8。
//   - search 8 → 16: 長い 細い 縁 (柵の 桟・道の 縁の 細い 光の 線・斜め線)
//     は 8 step の 探索では 追いつかず、残りた 段差が 走り中に ちらつく。
//     16 は 元の SMAA high preset の 上限。
//   - threshold 0.1 → 0.08: 低コントラストの 細い 線 (回 8 の 淡い pine の
//     破線導線・縁の 光の 線が bloom の 後光に 埋もれる 中心) を 縁として
//     拾う。0.08 で 止める — high の 0.05 まで 下げると 床の 模様の 粒
//     (回 8 の 2600 粒) を 縁と 誤認して 全面が なめれる。
//   defines は シェーダの コンパイル時 (初回 render) に 読まれるので
//   初回 render の 前で 設定すれば 足りる (needsUpdate は 不要)。
//   コストは weights パス (全面の 小さい 1 パス) の ループ回数だけ。
//   MSAA 4×・bloom・GTAO・grade は 無変更 (8× MSAA は 帯域が 2倍に なるので
//   点検の fps を 見てから — 要約の 「次に 良くしたい所」 参照)。
const smaa = new SMAAPass();
smaa._materialEdges.defines.SMAA_THRESHOLD = '0.08';
smaa._materialWeights.defines.SMAA_MAX_SEARCH_STEPS = '16';
composer.addPass(smaa);
composer.addPass(new OutputPass());
// I35: 仕上げの 1 枚 (周辺減光 + 分割トーン + 軽い彩度) を OutputPass の 後ろに。
// OutputPass が ACES + sRGB を 1回 行ったあとの 値を 読むので、調整量が
// 画面上の 見た目に ほぼそのまま 効く (js/grade.js の 注释)。tint は
// 5 色の組み (すみれ=影・きんいろ=光) から つくる — 新しい色相は 増やさない。
const gradePass = new ShaderPass(makeGradeShader());
gradePass.name = 'GradePass';
composer.addPass(gradePass);

// I14 2周目: 後処理チェーンの 解放経路。composer の 2 枚の フルスクリーン
// ターゲット・bloom の mip・GTAO の G-buffer・SMAA の search/area 模様・
// 各パスの 材質は すべて GPU 資源。パスを 先に 解放してから composer を
// 解放する (composer.dispose は copyPass と 2 ターゲットだけ 見る)。
// 現在の設計では チェーンは 起動時 1 回だけ作り ラウンドまたぎで
// 使い回すので 通常は 呼ばない — teardownGame から 呼ぶ (window.__game.teardown)。
function disposePost() {
  if (disposePost._done) return;
  disposePost._done = true;
  for (const pass of composer.passes) {
    if (pass && pass.dispose) pass.dispose();
  }
  composer.dispose();
}

// ビューポートの 扱い (I28): 初期 1回 + resize/orientationchange で
// applyViewport (viewport.js)。DPR の 上限は MAX_DPR (1.75)。
// 窓の 大きさや DPR が 変わっても camera / renderer / composer の 3つが
// 同じ 経路で 追従するので 絵と HUD が 崩れない。
applyViewport(camera, renderer, composer, window.innerWidth, window.innerHeight, window.devicePixelRatio);
// 回 78 (I32 2周目・fps を 守る): 描画スケールの 番人。点検の fps 60 では
// 発火しない (正常な 機械では scale 1 のまま)。遅い 機械では コマが 持続的に
// 重いときだけ 解像度を 一段 下げる (viewport.js の FpsGovernor の 注释)。
// getScale を 渡すので、そのあとの resize でも スケールが 1に 戻らない。
const fpsGov = new FpsGovernor();
bindViewportResize(camera, renderer, composer, window, () => fpsGov.scale);

// ---- 走り手
const N = 24;
const visuals = new RunnerVisuals(scene, N);
visuals.setColors(makeRunnerColors(N));

const runners = [];
for (let i = 0; i < N; i++) {
  const skill = i === 0 ? 1 : 0.35 + ((i * 37) % 100) / 100 * 0.62;   // 0.35..0.97
  // I39: 上手さからの 基本参数 (個性の 調整の 出生地)。applyPersona が
  //   ラウンドごとに base から 派生参数を 計算し直す (積み上がらない)。
  const base = {
    speed: 5.3 + skill * 2.0,
    missChance: (1 - skill) * 0.22,
    // I16: 上手さの差 — 反応の遅れ / 低い棒を跳び切る成功率 / 跳び始める距離
    react: 0.12 + (1 - skill) * 0.5,        // 障害物を感知する間隔 (秒)。遅いほど腰が重い
    barJump: 0.6 + skill * 0.37,           // 低い棒を cleanliness に跳び切る確率
    jumpLead: 1.0 + skill * 1.1,           // 棒の軸の何 m 手前で跳び出すか
  };
  runners.push({
    id: i,
    isPlayer: i === 0,
    pos: new THREE.Vector3(),
    vel: new THREE.Vector3(),
    yaw: Math.PI,          // -z を向く
    onGround: false,
    groundPlat: null,
    state: 'idle',         // idle|run|hit|getup|finish
    stateT: 0,
    stateDur: 0.5,         // I17: stateT が 数える 状態の 長さ (起き上がり の 進行 用)
    animPhase: Math.random() * 10,
    leanX: 0, leanZ: 0,
    cpIndex: -1,
    lastCP: null,
    finished: false,
    finishTime: 0,
    skill,
    base,
    speed: base.speed,
    missChance: base.missChance,
    // I16: 上手さの差 — 反応の遅れ / 低い棒を跳び切る成功率 / 跳び始める距離
    react: base.react,                     // 障害物を感知する間隔 (秒)。遅いほど腰が重い
    barJump: base.barJump,                // 低い棒を cleanliness に跳び切る確率
    jumpLead: base.jumpLead,              // 棒の軸の何 m 手前で跳び出すか
    // I39: 個性 (startRound で assignPersonalities が ラウンドごとに 配る)。
    //   デフォルトは 何もしない 状態 (基本参数と 同じ 動き)。
    persona: 'steady',
    patience: 1.2,
    stopBias: 1,
    slipAggr: 1,
    _waitT: 0,
    _thinkCd: Math.random() * 0.3,
    _dec: { stop: false, wallShift: 0 },
    _barSeen: [],
    routeIdx: 0,
    wpIdx: 0,
    diveCd: 0,
    hitCd: 0,
    diving: false,
    landT: 0,
    _coyote: 0,        // I03 2周目: 地面を 離れた 後の ジャンプ 猶予
    _jumpBuf: 0,       // I03 2周目: 着地前に 押した ジャンプ 押し
    _landRec: 0,       // I03 2周目: 強い 着地の 後の 重たい 復帰
    _rampT: 0,         // I03 3周目: 加速の 立ちのぼり (同方向入力の 継続時間)
    _lastGap: -1,
    _willMiss: false,
    _slip: 0,          // I27: 群れからの 抜け側 (+1/-1・0 = 列に いる)
    _slipSide: 0,      // I27: 前回选んだ 側 (同数のとき 迷わないための ひステリシス)
    _cheerT: 0,        // I34: ゴール後の 喜ぶ跳び の 次までの 時間
    _winT: 0,          // I34: 優勝の 場面の 経過 (台上の 跳び)
    _celebrating: false, // I34: 優勝の 場面で 台上に 留めている 間
    visible: true,
    scale: 1,
    yOff: 0,
  });
}

// ---- 入力
const keys = new Set();
let camYaw = 0;            // 0 = プレイヤーの後ろ (+z 側)
let camYawSm = 0;          // I19 2周目: camYaw を なめらかに 追う 実効Yaw (Q/E・ドラッグが silky になる)
let dragging = false, lastMX = 0;
let shakeT = 0;
let camShakeT = 0;         // I19 2周目: 揺れの 位相 (shakeSample の t)
let shakeSeed = 0;         // I19 2周目: はじかれる ごとに 替える 震れの 形
// I19 2周目: 揺れの 設定 — 大きい方だけ 受け取る (弱い 揺れで 強い 揺れが 消えない)
function addShake(v) {
  if (v > shakeT) { shakeT = v; shakeSeed = Math.random() * 100; }
}
// I37 2周目: 障害物の 当たりと ボットの 頭は js/obstacles.js / js/bots.js に
// 切り出した。ここでの 接線だけ — コースは ラウンドごとに 変わり得るので
// getter で 渡す (論理は 変えない)。
const obstacleHits = makeObstacleHits(() => course, {
  fx, audio, addShake, getShakeT: () => shakeT,
  getNow: () => clock.elapsedTime,   // I20 3周目: 壁の 押し出し エフェクトの クールダウン用
});
const botAI = makeBotAI(() => runners, () => course, { fx });
let landDip = 0;           // 着地時にカメラが少し沈む量 (I03)

window.addEventListener('keydown', e => {
  if (e.repeat) return;
  keys.add(e.code);
  audio.ensure();
  if (e.code === 'Enter') {
    if (gs.phase === 'title' || gs.phase === 'gameOver') startGame();
  }
  if (e.code === 'Space') {
    e.preventDefault();
    // I03 2周目: ジャンプ バッファ — 着地の 直前に 押した 押しを 覚えて、
    // 着地した フレームに 発射する (「早く 押した のに 跳ばなかった」を 無くす)
    runners[0]._jumpBuf = JUMP_BUF_T;
  }
});
window.addEventListener('keyup', e => keys.delete(e.code));
renderer.domElement.addEventListener('mousedown', e => { dragging = true; lastMX = e.clientX; audio.ensure(); });
window.addEventListener('mouseup', () => { dragging = false; });
window.addEventListener('mousemove', e => {
  if (!dragging) return;
  camYaw -= (e.clientX - lastMX) * 0.005;
  lastMX = e.clientX;
});
document.getElementById('title').addEventListener('click', () => { audio.ensure(); if (gs.phase === 'title') startGame(); });
document.getElementById('gameover').addEventListener('click', () => { audio.ensure(); if (gs.phase === 'gameOver') startGame(); });

// ---- 状態機械 (I21: js/gamstate.js に 分離した — 純粋な 論理なので
// node から 早回しして 検証できる)。phase/round/timeLeft/roundTime/
// countdownT/roundEndT/countStep/finished/qualifyCount/finishOrder/
// qualifiedIds/playerPool/playerFalls/playerStatus は gsm.gs が 持つ。
// ここには 副作用 (UI・音・物理・コース・走り手) だけ を 残す。
const gsm = makeGameState(N);
const gs = gsm.gs;
let course = courses[0];
let titleCamT = 0;

// I36: 結果の画面 — 各ラウンドの成績 (順位・落ちた回数・かかった時間・
// 通った/脱落) は js/results.js が 記録する。startGame で リセット、
// roundEnd の出来事で 1 行 追加、gameOver で UI に 渡す。
const roundStats = makeRoundStats();
let _roundStartFalls = 0;   // ラウンドの始めの 通算 falls (差分で ラウンドごとの 落下数)

// I24: 落ちた時・チェックポイント通過の 見せ方と 鳴らし方。
// 論理は js/flow.js (node の test-fallflow.mjs で 検証済み)、
// ここには 副作用 (音・表示・粒・カウント) だけ を 置く。
const flowCtx = {
  fx,
  killY: KILL_Y,
  cloudY: CLOUD_Y,
  hooks: {
    onPlayerFall(cp) {
      audio.fall();
      gsm.onPlayerFall();
      // 落ちたことの表示。play の時だけ (ラウンド結末の 表示を 消さない)。
      // I24 2周目: さんごいろの 縁の 明滅 (ui.fallFlash) を 重ねる +
      //   子表示に このラウンドの 落下回数 (2回目以降 だけ)。
      // I24 3周目: 子表示に 「どこから」を 入れる — 通った チェックポイントを
      //   超えた ばかりか スタート直か が 一目で 分かる (cp は flow.js が 渡す)。
      // 走り直しは そのまま (lastCP から 起き上がり 状態で 再スタート)。
      if (gs.phase === 'play') {
        ui.fallFlash();
        const n = gs.playerFalls - _roundStartFalls;
        const total = course.checkpoints.length;
        const idx = course.checkpoints.indexOf(cp) + 1;   // spawn なら 0
        const from = idx > 0 ? `チェックポイント ${idx}/${total} から` : 'スタートから';
        ui.setCenter('おとした…',
          n > 1 ? `${from} もういちど (${n}かいめ)` : `${from} もういちど`,
          1.8, true);
      }
    },
    onPlayerRespawn(cp) {
      // I24 2周目: 走り直し地点に 光の柱 (fx.respawnGlow) +
      //   雲の 膜 (ui.respawnFade — 転送の 一瞬を 隠す) +
      //   やわらかい 音 (audio.respawn)。play の時だけ
      //   (ラウンド結末の 表示を 隠さない)。
      //   起き上がりアニメは runner.js の state 'getup' が 描く。
      if (gs.phase !== 'play') return;
      if (cp) fx.respawnGlow(cp.x, cp.y, cp.z);
      ui.respawnFade();
      audio.respawn();
    },
    onPlayerCheckpoint(cp, passed) {
      // I24 2周目: 通った数に 合わせて 音の 高さ が 上がる +
      //   子表示に 「N/M こ め」 (進みぐあい)。
      // I24 3周目: 子表示に 進みぐあいの 印 (●●○) を 足す — 数字より
      //   速く 「どこまで」が 読める。fx.checkpointPulse は 輪の 衝撃波も 出す。
      const total = course.checkpoints.length;
      const idx = Math.max(1, course.checkpoints.indexOf(cp) + 1);
      audio.checkpoint(idx - 1, total);
      if (gs.phase === 'play') {
        const pips = '●'.repeat(idx) + '○'.repeat(Math.max(0, total - idx));
        ui.setCenter('チェックポイント',
          passed > 1 ? `${passed} こ 通った ${pips}` : `${idx}/${total} こめ ${pips}`, 1.1, true);
        fx.checkpointPulse(cp.x, cp.y, cp.z, total > 1 ? idx / total : 1);
      }
    },
  },
};

function setCourseVisible(idx) {
  courses.forEach((c, i) => { c.group.visible = i === idx; });
  course = courses[idx];
}

function resetRunner(r, slot) {
  const cols = Math.min(8, Math.max(1, gs.playerPool ? gs.playerPool.length : N));
  const row = Math.floor(slot / cols);
  const col = slot % cols;
  r.pos.set((col - (cols - 1) / 2) * 1.05, 0.05, -1.5 - row * 1.3);
  r.vel.set(0, 0, 0);
  r.yaw = Math.PI;
  r.onGround = true;
  r.groundPlat = null;
  r.state = 'run';
  r.stateT = 0;
  r.leanX = 0; r.leanZ = 0;
  r.cpIndex = -1;
  r.lastCP = course.spawn;
  r.finished = false;
  r.finishTime = 0;
  r.wpIdx = 0;
  r.diveCd = 0;
  r.hitCd = 0;
  r.diving = false;
  r.landT = 0;
  r._coyote = 0;
  r._jumpBuf = 0;
  r._landRec = 0;
  r._rampT = 0;
  r._lastGap = -1;
  r._thinkCd = 0;
  r._waitT = 0;          // I39: 待機の 時間 (性格の patience と 対)
  r._dec = { stop: false, wallShift: 0 };
  r._barSeen.length = 0;
  r._cheerT = 0;          // I34: 喜ぶ跳びの 時間
  r._winT = 0;            // I34: 優勝の場面の 経過
  r._celebrating = false; // I34: 台上に 留めない
  r.visible = true;
  r.scale = 1;
}

function startGame() {
  gsm.startGame();   // round 1・pool リセット・beginRound (数は gsm が 持つ)
  roundStats.reset();   // I36: やり直しでは 前の成績を 消す
  celebration.stop();   // I34: 前の 優勝の 場面を 片付ける (台と 紙吹雪)
  _winPanelT = 0;
  ui.hideTitle();
  ui.hideGameOver();
  startRound();
}

// ラウンドの 数 (timeLeft/finished/qualifyCount/finishOrder/qualifiedIds/
// countdownT/playerStatus) は gsm の beginRound が 決める (startGame か
// nextRound の 時)。ここは コース・走り手・UI の リセットだけ。
// I14 3周目: 境目の 後片付け (cleanupRoundResources) を ここで 呼ぶ。
//   startGame (やり直し) も nextRound (次の ラウンド) も startRound に
//   集約される ので、1 箇所 だけで どちらの 経路も covered。
function cleanupRoundResources() {
  // 距離ラベルの キャッシュ: 前のラウンドで たまった 模様は ほぼ
  //   使わなくなった ので 数枚だけ 残して 解放する (必要に なったら
  //   描き直される — canvas の 再描画は 値が 変わったコマだけ)。
  pruneGapLabelTextures(4);
  // 将来 ラウンドごとに 新しい 形・材質・模様を 作るようになれば、
  //   ここで 使わなくなったものを dispose する (現在の設計は 起動時
  //   1 回の 資源を 使い回す — teardownGame の コメント 参照)。
}

function startRound() {
  cleanupRoundResources();   // I14 3周目: ラウンドと やり直しの たびに 後片付け
  setCourseVisible(gs.round - 1);
  course.reset();
  const pool = gs.playerPool || runners.map(r => r.id);
  // I39: ラウンドごとに 個性を 配る (顔ぶれの mix が ラウンドごとに 変わる)。
  //   プレイヤー (id 0) は 自分の 参数のまま — 個性は ボットの 話。
  const kinds = assignPersonalities(pool, gs.round);
  for (const id of pool) {
    const r = runners[id];
    if (!r.isPlayer) applyPersona(r, kinds.get(id));
  }
  pool.forEach((id, slot) => resetRunner(runners[id], slot));
  for (const r of runners) {
    if (!pool.includes(r.id)) { r.visible = false; r.state = 'idle'; }
    else { r.routeIdx = slotOf(r) % Math.max(1, course.routes.length); }
  }
  ui.showHUD(gs.round, gs.qualifyCount);
  ui.hideCenter();
  rankWatch.reset();          // I30: ラウンドの 始めは 順位通知の 基準から
  _roundStartFalls = gs.playerFalls;   // I36: ラウンドごとの 落下数の 基準
  _lastFinished = gs.finished;
  _warn30Shown = false;       // I13 3周目: 予告は ラウンドごとに 出し直す
  _lastSlotShown = false;
  _markTarget = null;         // I30: 前の走り手の 印も リセット
  _gapShown = -1;             // I30 2周目: 距離ラベルの キャッシュ値も
  camYaw = 0;
  camYawSm = 0;    // I19 2周目: なめらかYawも リセット
  cine = 0;        // I19: ラウンドの 始めは 通常追従に リセット
  cineYaw = 0;
  _cineR = 4.5;    // 回 102 (★★): 周回半径も リセット
}

function slotOf(r) {
  const pool = gs.playerPool || runners.map(x => x.id);
  return pool.indexOf(r.id);
}

// gsm.tick() の 出来事を UI・音 に 写す (I21: 数は gsm が 決めて、
// 見せ方と 鳴らし方だけ ここ)。旧 endRound / nextAfterRoundEnd の
// 副作用は すべて ここに 集約される。
function handleStateEvent(ev) {
  if (ev.type === 'roundIntro') {
    // I13 2周目: ラウンドの 紹介 — 「何ラウンド・どのコース・何人 通れるか」を
    // 3・2・1 の 前に 見せる (次のコースへの 切り替えが 読めるように)。
    // 紹介の 終わりに count 出来事が 続いて 中央の 表示は 数字に 差し替わる。
    const c = courses[ev.round - 1];
    const head = ev.round === 3 ? 'けっせん' : `ラウンド ${ev.round}`;
    ui.setCenter(head, `${c.name} ・ ${ev.qualifyCount} にんが とおれる`, ROUND_INTRO_TIME);
    // I13 3周目: 紹介の したに 勝ち残り 構造 (16 → 8 → 1・いまは きんいろ)。
    //   「次のコース」への 切り替えと 一緒に 「どこまで 残されてするか」を 見せる。
    ui.setFlowRound(ev.round);
  } else if (ev.type === 'count') {
    ui.setFlowRound(0);   // I13 3周目: 数字の あいだ は 構造は 隠す
    ui.setCenter(String(ev.n), '', 1.0, false, true);
    audio.count(ev.n);
  } else if (ev.type === 'go') {
    ui.setCenter('GO!', '', 0.8, false, true);
    audio.count(0);
  } else if (ev.type === 'roundEnd') {
    // 通った人は gsm 側で 確定済み (I13): roundEnd 中の ゴールは
    // 結末を 変えない。
    // I36: このラウンドの 成績を 記録する (結果の画面で 使う)。
    //   endRound は tick の中で 先に 済んでいるので、finishOrder /
    //   qualifiedIds は この時点の 確定済みの値。
    //   順位: ゴール済みなら finishOrder の 位置 (ゴールの 順番)、
    //   未ゴールなら 現在地での 順位 (rankOf)。
    {
      const p = runners[0];
      roundStats.record({
        round: gs.round,
        qualified: ev.qualified,
        rank: p.finished ? gs.finishOrder.indexOf(0) + 1 : rankOf(runners, p),
        falls: gs.playerFalls - _roundStartFalls,
        time: p.finished ? p.finishTime : null,
      });
    }
    if (ev.qualified) {
      // I13 2周目: 通った 順位も 添える (ラウンド 3 なら はじめての ゴール)。
      //   I13 3周目: 締切りの 場面の 数も 添える — 「通れたのは 何人か」が
      //   結末の 表示で 読める (決勝は 1 人なので 付けない)。
      const rank = gs.finishOrder.indexOf(0) + 1;
      const qn = gs.qualifiedIds.length;
      ui.setCenter('つうか!',
        gs.round === 3 ? 'はじめて の ゴール!'
          : `ラウンド ${gs.round} clear ・ ${rank} ゴール ・ ${qn} にんが とおった`,
        3.6);
    } else {
      // I13 2周目: 脱落の わけを 区別する — 時間切れ か 締切りか。
      //   I13 3周目: 締切り 時点の 順位も 添える (結果の 画面の びん と 同じ基準)。
      const timeout = gs.timeLeft <= 0;
      const p = runners[0];
      const rank = p.finished ? gs.finishOrder.indexOf(0) + 1 : rankOf(runners, p);
      ui.setCenter('らんだつ...',
        `${timeout ? 'じかん ぎれ…' : `つうれる ${gs.qualifyCount} にんに 達した…`} ・ ${rank} 位`,
        3.6);
      audio.out();
    }
    ui.hideHUD();
  } else if (ev.type === 'nextRound') {
    startRound();
  } else if (ev.type === 'gameOver') {
    if (ev.win) {
      // I34: 優勝の場面 — 先に 場面を 見せる (台上に 立って 跳ねる・
      //   紙吹雪の 雨・カメラの周回)。結果の パネルは 5 秒後 ( panel が
      //   場面を 隠すので 遅く 出す)。Enter は いつでも やり直し できる。
      const p0 = runners[0];
      // 台の 場所: players の 真下 の 平台の 上面に 寄せる (跳ねの 途中でも
      //   台が 浮かないように) + 道の縁から 出ないように 収める。
      let gy = p0.pos.y, gx = p0.pos.x, gz = p0.pos.z;
      let bestTop = -Infinity, bp = null;
      for (const pl of course.platforms) {
        if (pl.tile && (pl.tile.state === 'fall' || pl.tile.state === 'gone')) continue;
        if (p0.pos.x < pl.x0 - 0.12 || p0.pos.x > pl.x1 + 0.12) continue;
        if (p0.pos.z < pl.z0 - 0.12 || p0.pos.z > pl.z1 + 0.12) continue;
        if (pl.topY <= p0.pos.y + 0.45 && pl.topY > bestTop) { bestTop = pl.topY; bp = pl; }
      }
      if (bp) {
        gy = bestTop;
        // 台は 3.0 × 2.2 — 平台の 中へ 収める (みはみ 出し防止)
        gx = Math.max(bp.x0 + 1.5, Math.min(bp.x1 - 1.5, p0.pos.x));
        gz = Math.max(bp.z0 + 1.1, Math.min(bp.z1 - 1.1, p0.pos.z));
      }
      p0._celebrating = true;
      p0._winT = 0;
      p0.pos.z = gz;   // 台の 真下へ (寄り添いの 距離を 短く)
      celebration.startWin(p0, gx, gy);
      audio.win();
      ui.setCenter('ゆうしょう!', '', 5.0);
      _winPanelT = 5.0;
    } else {
      ui.showGameOver(ev.win, `ラウンド ${gs.round} で たおれました。またちょうせんしてね。`, roundStats.list);
    }
  }
}

// ---- 物理 (自分で書く)
function groundLand(r, prevY) {
  const wasOnGround = r.onGround;
  let best = null, bestTop = -Infinity;
  for (const p of course.platforms) {
    if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
    if (r.pos.x < p.x0 - 0.12 || r.pos.x > p.x1 + 0.12) continue;
    if (r.pos.z < p.z0 - 0.12 || r.pos.z > p.z1 + 0.12) continue;
    const top = p.topY;
    if (r.vel.y <= 0 && prevY >= top - 0.09 && r.pos.y <= top + 0.02 && top > bestTop) {
      best = p; bestTop = top;
    }
  }
  if (!best && wasOnGround && r.vel.y <= 0) {
    // 階段のりあげ: 足元の 0.34 m までの床なら stepping up
    for (const p of course.platforms) {
      if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
      if (r.pos.x < p.x0 - 0.12 || r.pos.x > p.x1 + 0.12) continue;
      if (r.pos.z < p.z0 - 0.12 || r.pos.z > p.z1 + 0.12) continue;
      const top = p.topY;
      if (top > r.pos.y + 0.02 && top <= r.pos.y + 0.34 && top > bestTop) {
        best = p; bestTop = top;
      }
    }
  }
  if (!best && wasOnGround && r.vel.y <= 0 && r.vel.y > -6) {
    // I03 3周目: 足下 snap — 足を 離れた 瞬間、足の 下 0.35 m 以内の 床に
    //   つける。階段や 下り段の descent が なめらか になる (引っかかり・
    //   微小ジャンプ・段ごとの 土ぼこりが 無くなる)。速い 落下 (vel.y ≤ -6)
    //   と ジャンプ (vel.y > 0) では 発火しない ので 落ちる 感覚は 変らない。
    for (const p of course.platforms) {
      if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
      if (r.pos.x < p.x0 - 0.12 || r.pos.x > p.x1 + 0.12) continue;
      if (r.pos.z < p.z0 - 0.12 || r.pos.z > p.z1 + 0.12) continue;
      const top = p.topY;
      if (top <= r.pos.y + 0.02 && top >= r.pos.y - STEP_DOWN && top > bestTop) {
        best = p; bestTop = top;
      }
    }
  }
  if (best) {
    const wasAir = !r.onGround;
    const impact = wasAir ? Math.max(0, -r.vel.y) : 0;
    r.pos.y = bestTop;
    r.vel.y = 0;
    r.onGround = true;
    r.groundPlat = best;
    if (wasAir) {
      // 着地の手応え: つぶれ・土ぼこり・(プレイヤーは) カメラの沈み込み
      r.landT = Math.min(0.22, 0.08 + impact * 0.012);
      // I03 2周目: 強い 着地 → 重たい 復帰 (最初 0.22 s 加速が 半分)
      if (impact > 12) r._landRec = LAND_REC_T;
      if (r.isPlayer) {
        audio.land(impact);
        landDip = Math.min(0.5, impact * 0.03);
        if (impact > 11) addShake(0.12);
      }
      // I11: 着地の土ぼこりは impact に 比例して 量と 広がり が 変わる
      fx.landDust(r.pos.x, r.pos.y, r.pos.z, impact);
      // 飛び込みの着地: 一旦 うつ伏せ になってから起き上がる
      if (r.diving) {
        r.diving = false;
        r.state = 'getup';
        r.stateT = 0.55;
        r.stateDur = 0.55;   // I17
        fx.dust(r.pos.x, r.pos.y, r.pos.z, 6);
      }
    }
    if (best.tile && best.tile.state === 'idle') {
      best.tile.state = 'shake';
      best.tile.timer = 0.9;
      if (r.isPlayer) audio.crack();   // I10: 乗ると 揺れ始める (ひびの音)
    }
  } else {
    r.onGround = false;
    r.groundPlat = null;
  }
}

// 床の「側面」当たり (I03): 足より高い床 (step-up できない高さ) に
//  horizontically めり込んだら外へ押し出す。すり抜け・壁の中の歩行を防ぐ。
// 階段 (0.3 m 刻み) や同じ高さの床は壁にならないので走りは変わらない。
function collideSides(r) {
  for (const p of course.platforms) {
    if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
    const dy = p.topY - r.pos.y;
    if (dy <= 0.34) continue;      // またげる高さ (step-up)
    if (dy >= 2.0) continue;       // 頭上を越える (床の下は通り抜ける)
    const ox = Math.min(r.pos.x + RUNNER_R - p.x0, p.x1 - (r.pos.x - RUNNER_R));
    const oz = Math.min(r.pos.z + RUNNER_R - p.z0, p.z1 - (r.pos.z - RUNNER_R));
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) {
      const s = r.pos.x < (p.x0 + p.x1) / 2 ? -1 : 1;
      r.pos.x += s * ox;
      if (s * r.vel.x < 0) r.vel.x = 0;
    } else {
      const s = r.pos.z < (p.z0 + p.z1) / 2 ? -1 : 1;
      r.pos.z += s * oz;
      if (s * r.vel.z < 0) r.vel.z = 0;
    }
  }
}

// checkFall / checkCheckpoint / reselectWaypoint は js/flow.js (I24 で 切り出し)。

function checkGoal(r) {
  if (r.finished || r.pos.z > course.goalZ) return;
  r.finished = true;
  r.finishTime = gs.roundTime;
  r.state = 'finish';
  gsm.onGoal(r.id);
  fx.confetti(r.pos.x, r.pos.y + 1, r.pos.z);
  // I34: ゴールの演出 — 紙吹雪の 打ち上げ + 光の柱 + flash
  celebration.goalBurst(r.pos.x, r.pos.y, r.pos.z);
  if (r.isPlayer) audio.goal();
}

function updateRunner(r, dt, controllable) {
  if (!r.visible) return;
  r.hitCd = Math.max(0, r.hitCd - dt);
  r.diveCd = Math.max(0, r.diveCd - dt);
  r.landT = Math.max(0, r.landT - dt);
  r._landRec = Math.max(0, r._landRec - dt);
  r._jumpBuf = Math.max(0, r._jumpBuf - dt);
  // I03 2周目: コヨーテ — 地面に いる間 満タン、離れた 後 0.12 s まで 減る
  r._coyote = r.onGround ? COYOTE_T : Math.max(0, r._coyote - dt);

  // 動く床にのっている時は一緒に動く
  if (r.onGround && r.groundPlat && r.groundPlat.move) {
    const m = r.groundPlat.move;
    if (m.axis === 'x') r.pos.x += m.delta;
    else r.pos.z += m.delta;
    // I10 3周目: 運ばれているあいだ 足もとから ちいさな 土ぼこりが 蹴られる
    //   (向きは 床の動きの 逆向き — 「床が 押して 運んでいる」が 読める)
    r._carryT = (r._carryT || 0) - dt;
    const cv = m.vel || 0;
    if (Math.abs(cv) > 0.9 && r._carryT <= 0) {
      r._carryT = 0.3 + (r.id % 3) * 0.06;
      const s = cv > 0 ? 1 : -1;
      const dir = m.axis === 'x' ? { x: -s, z: 0 } : { x: 0, z: -s };
      fx.spawnSoft(r.pos.x, r.pos.y + 0.03, r.pos.z, {
        count: 2, color: D.dust, speed: 0.8, up: 0.35, spread: 0.35,
        life: 0.4, size: 0.32, grow: 1.5, gravity: -0.8, alpha: 0.3,
        drag: 2.4, dir, dirBias: 0.8 });
    }
  }

  const prevY = r.pos.y;
  let wishX = 0, wishZ = 0, wantJump = false;
  let wishMul = 1;   // 回 102 (I16 3周目): ボットの よろめき 減速 (向きは 無変更)
  let accelScale = 1;   // I03 2周目: 起き上がり 後半は 0.5 (半分の 強さで 入力)

  if (r.state === 'hit') {
    r.stateT -= dt;
    // I17 2周目: 回転は 残り 0.3 s で ゆるめる (起き上がる 前に 「力が 抜ける」
    //   間が 読める。leanZ は 見た目の 回転だけ — 物理には 影響しない)。
    r.leanZ += dt * (5 + 9 * Math.min(1, r.stateT / 0.3));
    if (r.stateT <= 0) { r.state = 'getup'; r.stateT = 0.45; r.stateDur = 0.45; r.leanZ = 0; r.leanX = 0; }
  } else if (r.state === 'getup') {
    r.stateT -= dt;
    if (r.stateT <= 0) r.state = 'run';
    // I03 2周目: 起き上がり の 後半 (残り 半分を 切る) から 半分の 強さで 入力可。
    //   「伏せたまま 数える」のでは 無く、立ち上がりと 同時に 走れる 開始に なる。
    //   ジャンプ 押しは 起き上がり を 早める (残り 0.12 s まで 詰める)。
    else if (controllable && r.stateT < r.stateDur * 0.5) {
      accelScale = 0.5;
      const w = readWish(r, dt);
      wishX = w.x; wishZ = w.z; wishMul = w.mul ?? 1;
      if (r.isPlayer && w.jump) r.stateT = Math.min(r.stateT, 0.12);
    }
  } else if (r.state === 'dive') {
    // 飛び込み中: 着地 (groundLand) までは操作できない
  } else if (r.state === 'finish') {
    // ゴール後はゆっくり走って止まる
    wishZ = -1; wishX = 0;
    r.stateT += dt;
    // I34: ゴールから 3.2 m で 止める — 道は ゴールの 4 m 先で 終わるのに
    //   2.5 秒 走り続けると (2.8 m/s × 2.5 = 7 m) 縁の 外へ 落ちる。
    //   喜ぶ跳びも 縁で 跳ぶことになって しまうので ここで 止める。
    if (r.stateT > 2.5 || r.pos.z < course.goalZ - 3.2) { wishX = 0; wishZ = 0; }
    // I34: 喜ぶ動き — 止まったあと 周期的に 跳ねる (腕は runner.js の
    //   finish 状態が 振る)。優勝の 場面で 台上に 留めている 間は 除く。
    if (wishZ === 0 && r.onGround && !r._celebrating) {
      r._cheerT -= dt;
      if (r._cheerT <= 0) {
        r._cheerT = 1.25 + (r.id % 5) * 0.33;
        r.vel.y = 4.3 + (r.id % 3) * 0.45;
        r.onGround = false;
      }
    }
  } else if (controllable) {
    const w = readWish(r, dt);
    wishX = w.x; wishZ = w.z; wantJump = w.jump; wishMul = w.mul ?? 1;
    if (r.isPlayer && w.dive) {
      if (r.onGround && r.diveCd <= 0) {
        r.diveCd = 2.0;
        r.state = 'dive';
        r.diving = true;
        r.vel.y = 3.6;
        const dx = wishX || Math.sin(r.yaw), dz = wishZ || Math.cos(r.yaw);
        const dl = Math.hypot(dx, dz) || 1;
        r.vel.x = (dx / dl) * 10.5;
        r.vel.z = (dz / dl) * 10.5;
        r.onGround = false;
        fx.dust(r.pos.x, r.pos.y, r.pos.z, 4);   // I03 2周目: 踏み込みの 土ぼこり
        if (r.isPlayer) audio.dive();
      }
    }
  }

  // 速度 toward wish
  const maxSp = r.state === 'finish' ? r.speed * 0.5 : (r.isPlayer ? PLAYER_SPEED : r.speed);
  const spMul = maxSp * wishMul;   // 回 102 (I16 3周目): よろめきの 減速だけ 掛ける
  const hasWish = wishX !== 0 || wishZ !== 0;
  // I03 3周目: 加速の 立ちのぼり — 同じ 方向の 入力を 押し続けている 間だけ
  //   ramp が 溜まる (逆向き・手放し・空中では 0 へ)。立ち止まりから 走り出す
  //   時の 蹶み が やわらぐ かわりに、 momentumが 乗る 感じ になる。
  if (hasWish && r.onGround) {
    const vh0 = Math.hypot(r.vel.x, r.vel.z);
    const dot0 = vh0 > 0.5 ? (r.vel.x * wishX + r.vel.z * wishZ) / vh0 : 1;
    r._rampT = dot0 > 0.5 ? Math.min(RAMP_T, (r._rampT || 0) + dt) : 0;
  } else {
    r._rampT = 0;
  }
  // I03 3周目: 空中は 飛び込み中 だけ 運動量が 保たれる (DIVE_AIR)。
  //   起き上がり中 (地面・手放し) は すべる 摩擦 (GETUP_FRICTION)。
  let accel = r.onGround
    ? (hasWish ? ACCEL_RUN : (r.state === 'getup' ? GETUP_FRICTION : DECEL_RUN))
    : (r.state === 'dive' ? DIVE_AIR : ACCEL_AIR);
  // I03 2周目: ブレーキ/ターン — 今の 速度と 逆向きの 入力では 強く 止める
  //   (U ターンや 横へ の 切り替えが カクつかずに 決まる)
  let ramped = false;
  if (r.onGround && hasWish) {
    const vh = Math.hypot(r.vel.x, r.vel.z);
    if (vh > 1.2 && (r.vel.x * wishX + r.vel.z * wishZ) / vh < -0.25) accel = TURN_BREAK;
    else ramped = true;
  }
  // I03 3周目: ramp は 通常の 加速にだけ 掛ける (ブレーキには 掛けない)
  if (ramped) accel *= RAMP_MIN + (1 - RAMP_MIN) * Math.min(1, (r._rampT || 0) / RAMP_T);
  // I03 2周目: 強い 着地の 後の 重たい 復帰 + 起き上がり 後半の 半分の 強さ
  if (r._landRec > 0 && r.onGround) accel *= 0.5;
  accel *= accelScale;
  const targetVx = wishX * spMul, targetVz = wishZ * spMul;
  r.vel.x += clampT(targetVx - r.vel.x, accel * dt);
  r.vel.z += clampT(targetVz - r.vel.z, accel * dt);

  // ジャンプ — I03 2周目: コヨーテ (縁から 出た後 0.12 s) と
  // バッファ (着地 直前の 押し) の どちらかでも 成立すれば 跳ぶ
  if ((wantJump || r._jumpBuf > 0) && (r.onGround || r._coyote > 0) && r.state === 'run') {
    r._jumpBuf = 0;
    r._coyote = 0;
    r.vel.y = JUMP_V;
    // I10: 動く床から跳ぶと、床の動きが少し引継がれる
    //   (乗っている間に一緒に運ばれているのと同じ感覚で 飛び出せる)
    if (r.groundPlat && r.groundPlat.move) {
      const m = r.groundPlat.move;
      const pv = clampT(m.delta / Math.max(dt, 1e-4), 3.0);
      if (m.axis === 'x') r.vel.x += pv;
      else r.vel.z += pv;
    }
    r.onGround = false;
    if (r.isPlayer) audio.jump();
    // I11 2周目: 後ろ向き (yaw の 逆向き) を 渡す — 土ぼこりが 蹴り出される
    fx.jumpDust(r.pos.x, r.pos.y, r.pos.z, -Math.sin(r.yaw), -Math.cos(r.yaw));
  }

  // 重力と移動 — I03 2周目: 速い 時は サブステップに 分けて 進める (すり抜け防止)。
  //   60 fps なら はじき 11.5 m/s で 0.19 m/コマ だが、fps が 落ちた コマ (dt 0.05)
  //   では 0.58 m — 床の 側面や 縁を 1 コマで 越えて しまい得る。1 ステップ ≤ 0.3 m
  //   に 切り、各サブステップで 地面と 側面の 当たりを 行う (引っかかりも 減る)。
  const stepLen = Math.max(Math.abs(r.vel.x), Math.abs(r.vel.y), Math.abs(r.vel.z)) * dt;
  const nSub = Math.min(4, Math.max(1, Math.ceil(stepLen / 0.3)));
  const sdt = dt / nSub;
  let y0 = prevY;
  for (let s = 0; s < nSub; s++) {
    r.vel.y -= G * sdt;
    r.pos.x += r.vel.x * sdt;
    r.pos.y += r.vel.y * sdt;
    r.pos.z += r.vel.z * sdt;
    groundLand(r, y0);
    collideSides(r);
    y0 = r.pos.y;
  }

  if (r.state !== 'hit') {
    obstacleHits.hitSpinBars(r);
    obstacleHits.hitPushWalls(r);
  }
  checkFall(r, course, flowCtx);
  checkCheckpoint(r, course, flowCtx);
  checkGoal(r);

  // 向きとアニメ
  const sp = Math.hypot(r.vel.x, r.vel.z);
  if (sp > 0.4 && r.state !== 'hit') {
    const targetYaw = Math.atan2(r.vel.x, r.vel.z);
    r.yaw = lerpAngle(r.yaw, targetYaw, 1 - Math.exp(-10 * dt));
  }
  r.animPhase += dt * (sp > 0.5 ? 1.6 + sp * 0.55 : 0.4);
}

function clampT(v, m) { return Math.max(-m, Math.min(m, v)); }
function lerpAngle(a, b, t) {
  let d = b - a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return a + d * t;
}

function moveForward() {
  return { x: -Math.sin(camYaw), z: -Math.cos(camYaw) };
}
function moveRight() {
  const f = moveForward();
  return { x: -f.z, z: f.x };
}

// I03 2周目: 入力の 読み取りを 1 箇所に (run と 起き上がり 後半の 両方から 呼ぶ)。
//   プレイヤー = キー (カメラ相対) + ジャンプ/飛び込み、ボット = botThink。
//   戻り値 {x, z, jump, dive} は 正規化済み の方角 と 押し。
function readWish(r, dt) {
  if (r.isPlayer) {
    const f = moveForward();
    const rt = moveRight();
    let ix = 0, iz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) { ix += f.x; iz += f.z; }
    if (keys.has('KeyS') || keys.has('ArrowDown')) { ix -= f.x; iz -= f.z; }
    if (keys.has('KeyD') || keys.has('ArrowRight')) { ix += rt.x; iz += rt.z; }
    if (keys.has('KeyA') || keys.has('ArrowLeft')) { ix -= rt.x; iz -= rt.z; }
    const il = Math.hypot(ix, iz);
    return {
      x: il > 0.01 ? ix / il : 0,
      z: il > 0.01 ? iz / il : 0,
      jump: keys.has('Space'),
      dive: keys.has('ShiftLeft') || keys.has('ShiftRight'),
      mul: 1,
    };
  }
  const ai = botAI.botThink(r, dt);
  return { x: ai.x, z: ai.z, jump: ai.jump, dive: false, mul: ai.mul ?? 1 };
}

// ---- カメラ (I19 2周目: 滑らかに追う・壁に埋まらない・はじかれた時揺れる・寄る)
const camTarget = new THREE.Vector3();
const camPos = new THREE.Vector3();
const lookAt = new THREE.Vector3();
let cine = 0;        // 0 = 通常追従、1 = ゴール/ラウンド終わりの クローズアップ
let cineYaw = 0;     // クローズアップ中の ゆっくりな 周回角度
let _cineR = 4.5;    // 回 102 (★★): クローズアップの 周回半径。
//   固定 4.5 だと ゴール門の 柱 (±4.45, ゴールz) の 軸から 0.04〜0.3 m
//   通って いて、周回の 最中に 柱の 中に 入って いた (画面が 柱の面だけ
//   になる)。候補から 柱に 触れない 半径を 選んで なめらかに 寄せる。
// 回 104 (★★): 候補に 2.8 を 足した — 古い 列表 [5.8..3.4] は
//   ゴール門の 真前 (x≈±0.5〜0.75) で 全部の 半径が 柱に 触れ、
//   フォールバックの 最小値 3.4 も クリアでは なかった (番人 test-camera が
//   検出)。2.8 なら 門の geometry では どの xでも クリアな 円が ある。
//   (test-camera.mjs の ORBIT と 同じ 列表に 保つ。)
const CAM_ORBIT_R = [5.8, 5.2, 4.6, 4.0, 3.4, 2.8];   // 大きい順に 選ぶ
const lookLead = new THREE.Vector2();   // I19 2周目: 走り手の 速度で 見る先を 前に 出す量 (なめらかに)
const FOV_BASE = 62, FOV_CINE = 54;     // I19 2周目: 寄るとき FOV を 絞って  cine らしく

function updateCamera(dt) {
  if (gs.phase === 'title') {
    // I26: 行進 (スタートまわりを 巡る 走り手) を 真ん中に 収める 周遊。
    // I26 2周目: 呼吸 — 半径・高さ・見る先が ゆっくり 膨らんで 縮む
    // (周回の 速さは 据え置き。52 秒の 一周の 中に 2〜3 回の 呼吸)。
    titleCamT += dt * 0.12;
    // I26 3周目: 周遊を 寄けて 低くする (13.5/5.8 → 9.8/3.5) —
    //   行進の 24 人を 「ちいさな点」ではなく 「走っている 姿」として
    //   画面の 真ん中に 収める。門の 柱 (±4.7・z=2) は 軌道中心 (0,-5)
    //   から 8.43 m 離れているので、半径 9.8 (呼吸 ±0.5 → 最小 9.3) で
    //   柱まで 0.87 m 以上 空く (camBlocker r 0.55 より 十分 外)。
    //   梁 (y=5) と 垂れ幕 (y 3.05〜4.15) は 画の 上縁で 門を 額縁に する。
    const rad = 9.8 + Math.sin(titleCamT * 2.7) * 0.5;
    const cx = Math.sin(titleCamT) * rad;
    const cz = -5 + Math.cos(titleCamT) * rad;
    const cy = 3.5 + Math.sin(titleCamT * 1.9) * 0.4;
    camera.position.lerp(camTarget.set(cx, cy, cz), 1 - Math.exp(-2 * dt));
    lookAt.set(0, 1.15 + Math.sin(titleCamT * 2.3) * 0.15, -5.2);
    camera.lookAt(lookAt);
    return;
  }
  const p = runners[0].pos;
  // I19: ゴール して いる 間 (play の 残り) と roundEnd / gameOver で 寄る。
  //   cine は 0↔1 を ゆっくり 補間するので ズンと 寄って ズンと 戻れる。
  const wantCine = (gs.phase === 'roundEnd' || gs.phase === 'gameOver' ||
    (gs.phase === 'play' && runners[0].finished)) ? 1 : 0;
  // 回 102 (★★): 優勝の 場面 (表彰台が 出ている) は やや 高めて 広めに 撮って
  //   優勝した 走り手と 周り (門・道・客席) が 画面に 入るように する。
  const winScene = gs.phase === 'gameOver' && celebration.active;
  cine += (wantCine - cine) * (1 - Math.exp(-2.2 * dt));
  cineYaw += dt * 0.22 * cine;   // I19 2周目: 周回を ゆっくりに (0.28 → 0.22)

  // I19 2周目: Q/E・ドラッグ の camYaw を なめらかに 追う (入力の カクつきを 消す)
  camYawSm += (camYaw - camYawSm) * (1 - Math.exp(-14 * dt));
  const yaw = camYawSm + cineYaw;

  // I19 2周目: 寄るともに FOV を 絞る (62 → 54)。背景が slightly 圧縮されて
  //   走り手が 前に 出た ように 見える。cine と 同じ 補間なので ズンと 寄らない。
  const fovCine = winScene ? 56 : FOV_CINE;
  const fov = FOV_BASE + (fovCine - FOV_BASE) * cine;
  if (Math.abs(camera.fov - fov) > 0.01) {
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }

  // 回 102 (★★): 周回半径 — 門の柱 (camBlockers) に 触れない 候補を 選び、
  //   なめらかに 寄せる (半径が ポンと 変わらない)。cineが 離れれば 4.5 へ。
  if (cine > 0.02) {
    const cyWant = p.y + (winScene ? 3.0 : 2.2);
    const targetR = pickCamOrbitRadius(course.camBlockers, p.x, p.z, cyWant, CAM_ORBIT_R, 0.35);
    _cineR += (targetR - _cineR) * (1 - Math.exp(-2.5 * dt));
  } else {
    _cineR = 4.5;
  }
  const dist = 6.8 + (_cineR - 6.8) * cine;
  const height = 3.6 + ((winScene ? 3.0 : 2.2) - 3.6) * cine;
  const ahead = 3 + (1.1 - 3) * cine;

  landDip = Math.max(0, landDip - dt * 1.6);
  // 見ている点 (走り手の 頭) から 欲しいカメラ位置への 線分上で
  // 「床に 埋まらない 一番 desired に 近い 点」の 割合を 探す
  // (I19: 床や 壁に 埋まらない。埋まる 所が あれば 手前へ 詰める)
  const hx = p.x, hy = p.y + 1.4, hz = p.z;
  let cx = p.x + Math.sin(yaw) * dist;
  let cy = p.y + height - landDip;
  let cz = p.z + Math.cos(yaw) * dist;
  // 回 102 (★★): 欲しい位置を まず 柱の 外へ (半径の 候補が 収まらない
  //   稀な 場合の 受け)。床の 検査 (camSafeFraction) は この 後の 座標で。
  {
    const pu = camPushOutCyl(course.camBlockers, cx, cy, cz, 0.3);
    cx = pu[0]; cy = pu[1]; cz = pu[2];
  }
  const f = camSafeFraction(course, hx, hy, hz, cx, cy, cz);
  if (f < 1) {
    cx = hx + (cx - hx) * f;
    cy = hy + (cy - hy) * f;
    cz = hz + (cz - hz) * f;
  }
  camPos.set(cx, cy, cz);
  const k = 1 - Math.exp(-7 * dt);
  // I19 2周目: 現在位置 → camPos の 経路に 床が あれば 経路内で 止める。
  //   camSafeFraction は 終点側の 検査なので、速い 移動や 急な 旋回で
  //   補間 の 途中が 床を 通り抜ける ことが ある → lerp 係数を clamp する。
  const pf = camPathFraction(course,
    camera.position.x, camera.position.y, camera.position.z, cx, cy, cz);
  camera.position.lerp(camPos, Math.min(k, pf));
  // lerp の 途中でも 床の 中に 入ることが ある (走り手が 動いた) →
  //   入って いたら safeな desired 位置に はめ直す (埋まる のは 一瞬たりとも 許さない)
  if (camBlocked(course, camera.position.x, camera.position.y, camera.position.z)) {
    camera.position.copy(camPos);
  }
  // 回 102 (★★): lerp の 後でも 柱の 中に ならない (水平に 押し出す)。
  //   揺れは この あとの 加算なので 揺れだけで 柱に 触る ことは ない (振幅 0.2 未満)。
  {
    const pu = camPushOutCyl(course.camBlockers,
      camera.position.x, camera.position.y, camera.position.z, 0.25);
    if (pu[0] !== camera.position.x || pu[2] !== camera.position.z) {
      camera.position.x = pu[0];
      camera.position.z = pu[2];
    }
  }
  // I19 2周目: 揺れ — 白い ノイズ の 代わりに 決定的な サイン波の 重ね。
  //   shakeT が 線形に 減衰する ので 振幅が しなやかに 収束する。
  //   位置 xy だけでなく 小小的な roll (傾き) も 加えて「はじかれた 感じ」を 出す。
  let shakeRoll = 0;
  if (shakeT > 0) {
    shakeT -= dt;
    camShakeT += dt;
    const [sx, sy, sr] = shakeSample(camShakeT, Math.max(0, shakeT) * 0.5, shakeSeed);
    camera.position.x += sx;
    camera.position.y += sy;
    shakeRoll = sr;
  }
  // I19 2周目: 見る先を 走り手の 速度方向へ slightly 前出し (なめらかに)。
  //   走っている 間、カメラが 一歩先を 見て 曲がりが 読める。
  const pv = runners[0].vel;
  const sp = Math.hypot(pv.x, pv.z);
  const lead = Math.min(2.2, sp * 0.18);
  const kl = 1 - Math.exp(-4 * dt);
  lookLead.x += ((sp > 0.01 ? pv.x / sp * lead : 0) - lookLead.x) * kl;
  lookLead.y += ((sp > 0.01 ? pv.z / sp * lead : 0) - lookLead.y) * kl;
  lookAt.set(p.x - Math.sin(yaw) * ahead + lookLead.x,
    p.y + (winScene ? 1.0 : 1.3),   // 回 102 (★★): 優勝の 場面は 胸の 高さを見て 全身と 周り入る
    p.z - Math.cos(yaw) * ahead + lookLead.y);
  camera.lookAt(lookAt);
  if (shakeRoll) camera.rotateZ(shakeRoll);
}

// Q/E でカメラ回転
function updateCamKeys(dt) {
  if (keys.has('KeyQ')) camYaw += 2.0 * dt;
  if (keys.has('KeyE')) camYaw -= 2.0 * dt;
}

// ---- 順位 (I30: js/rank.js の 純粋な 論理 — node の test-rank.mjs で 検証済み)
function computeRank() {
  return rankOf(runners, runners[0]);
}
const rankWatch = makeRankWatch();   // 順位の変化 通知 (Debounce 付き)
let _lastFinished = 0;               // ゴール数 の 脈打ち (goalPulse) 検出用
let _warn30Shown = false;            // I13 3周目: 30 秒の 予告 (ラウンドごとに 1回)
let _lastSlotShown = false;          // I13 3周目: さいごの 1 席の 予告 (同)
let _winPanelT = 0;                  // I34: 優勝の場面の あとの 結果パネル までの 時間

// I30: 前の走り手の 頭上の 小さな印。1位の 印 (すみれ) と 一緒に
//   I06 3周目: 1 つの InstancedMesh (instance 2) に まとめた。
//   どちらも MeshBasic の ちいさな 八面体 (大きさだけ違う) なので
//   geometry は 共用 (半径 0.12)。leadMark は 旧半径 0.085 → scale で 揃える。
//   色は instanceColor が もつ (材質は 白):
//     instance 0 = きんいろ ×2.2 (前の走り手の 印・輝度 1.33)
//     instance 1 = すみれ ×6.0 (1位の 印・輝度 ~0.89 > 阈値 0.85)
//   見えない 方は scale 0 の 行列で 隠す (InstancedMesh に per-instance visible は無い)。
//   draw call: 2 → 1 (本描画)。どちらも 元から GTAO の G-buffer 除外済み。
const markGeo = new THREE.OctahedronGeometry(0.12, 0);
const markMat = new THREE.MeshBasicMaterial();
const markMesh = new THREE.InstancedMesh(markGeo, markMat, 2);
markMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
markMesh.frustumCulled = false;
markMesh.setColorAt(0, new THREE.Color(PAL.gold).multiplyScalar(2.2));
markMesh.setColorAt(1, new THREE.Color(PAL.violet).multiplyScalar(6.0));
scene.add(markMesh);
const LEAD_MARK_SCALE = 0.085 / 0.12;   // 旧 leadMark の 半径 ÷ 新しい geometry の 半径
const _markO = new THREE.Object3D();
function setMark(i, x, y, z, rotY, s) {
  _markO.position.set(x, y, z);
  _markO.rotation.set(0, rotY, 0);
  _markO.scale.setScalar(s);
  _markO.updateMatrix();
  markMesh.setMatrixAt(i, _markO.matrix);
}
setMark(0, 0, -1000, 0, 0, 0);   // 初回から 隠す (単位行列のままだと 原点に 見える)
setMark(1, 0, -1000, 0, 0, 0);

// I30 2周目: 前の走り手の 印の 下に 「何 m 先か」 の ラベル。
//   ラベルは sprite (常に カメラを 向く)。模様は textures.js が 文字列ごとに
//   キャッシュする ので、整数 m の 値が 変わったコマだけ canvas を 描き直す。
const gapLabelMat = new THREE.SpriteMaterial({
  map: makeGapLabelTexture('0 m'),
  transparent: true,
  depthWrite: false,
});
const gapLabel = new THREE.Sprite(gapLabelMat);
gapLabel.visible = false;
gapLabel.frustumCulled = false;
gapLabel.scale.set(0.78, 0.39, 1);
scene.add(gapLabel);
let _gapShown = -1;

// I06 2周目: GTAO の G-buffer (法線/深度の 再描画) から「AO に 寄与しない 物」を 除外する。
//   GTAO は 場を 丸ごと 再描画する ので、scene の mesh 数が draw call に 2〜3 倍で 効く。
//   I06 3周目: 除外を 一段 広げた (look は 変えない — 走者の AO は 殻が 担う):
//   - 舞台の 背景 (空・雲・海面・霧・奈落・シルエット・光の粒・浮石・光盤)
//   - 頭上の 印 (markMesh・距離ラベル)・はじかれた時の 一瞬の光 (flash)
//   - 走り手の 核 (殻の 中に 内接している — G-buffer では 殻が 不透明に 描かれ
//     核は 常に 奥 → 深度を 書けず AO に 寄与しない) と 光球・結晶・周る 欠片
//     (殻から 0.3-0.6 m 浮く 小さい 部品 — 走者の 周りの AO は 殻が すでに coverage する)
//   - コースの 残像 (trailMesh・加算合成の 飾り) と 壁の 警告バンド (wallLightsMesh・
//     床に 敷かれた 薄い 帯)。override material は 透明/加算を 見ないので 両方とも
//     G-buffer では 深度を 書いて しまい、実体のない 偽の AO の 縁が 出来ていた —
//     除外すると 削れる だけでなく 修正にも なる。
//   gtao.render の 間だけ 隠して 描画を 削る (GTAOPass._overrideVisibility は
//   Points/Line だけを 隠すので、この 隠しと 衝突しない — finally で 必ず 戻す)。
//   数え方と 予算は tools/test-drawcalls.mjs。
const gtaoSkip = [
  ...stage.bg, markMesh, gapLabel,
  visuals.core, visuals.orb, visuals.crystal, visuals.orbit,
  ...courses.flatMap((c) => [c.trailMesh, c.wallLightsMesh].filter(Boolean)),
  ...fx.flashes.map((f) => f.s),
  ...fx.waves.map((w) => w.m),   // I24 3周目: 輪の 衝撃波も 同様に 除外
];
const gtaoRenderOrig = gtao.render;
gtao.render = function (renderer, writeBuffer, readBuffer, deltaTime, maskActive) {
  const hidden = [];
  for (const o of gtaoSkip) if (o.visible) { o.visible = false; hidden.push(o); }
  try {
    gtaoRenderOrig.call(this, renderer, writeBuffer, readBuffer, deltaTime, maskActive);
  } finally {
    for (const o of hidden) o.visible = true;
  }
};

let _markTarget = null;

function updateAheadMark(dt, t) {
  const player = runners[0];
  let cand = null;
  const playing = gs.phase === 'play' && !player.finished;
  if (playing) cand = aheadOf(runners, player);
  // I06 3周目: 1位の 印 (markMesh の instance 1) — すみれいろ
  //   (光る物 = きんいろ/すみれ の 1色1意味・I04) — 「前に 人が いない = 1位」を 一眼で 伝える。
  let leadOn = false;
  if (playing && !cand) {
    leadOn = true;
    setMark(1, player.pos.x, player.pos.y + 1.95 + Math.sin(t * 2.6 + 1.3) * 0.07,
      player.pos.z, -t * 1.7, LEAD_MARK_SCALE);
  }
  // 2 人が ほぼ同じ位置だと 印が ちかちか 切り替わる ので、
  //   「今の 対象が まだ 前にいる 限り 切り替えない」 ひステリシスを 入れる。
  const keep = cand && _markTarget && _markTarget !== cand &&
    _markTarget.visible && !_markTarget.finished &&
    _markTarget.pos.z < player.pos.z - 0.1 &&      // まだ 前にいる
    _markTarget.pos.z < cand.pos.z + 0.6;          // 新しい対象より 大きく 後ろに 下がっていない
  if (!keep) _markTarget = cand;
  const m = _markTarget;
  let aheadOn = false;
  if (m && m.visible && !m.finished) {
    aheadOn = true;
    const ax = m.pos.x;
    const ay = m.pos.y + 1.95 + Math.sin(t * 2.6) * 0.07;
    const az = m.pos.z;
    setMark(0, ax, ay, az, t * 1.7, 1);
    // I30 2周目: 前の走り手との 水平距離 (整数 m)。値が 変わったコマだけ
    //   模様を 差し替える (cache は textures.js 側 — 描き直しの 回数を 絞る)。
    const gapM = Math.max(0, Math.round(Math.hypot(m.pos.x - player.pos.x, m.pos.z - player.pos.z)));
    if (gapM !== _gapShown) {
      _gapShown = gapM;
      gapLabelMat.map = makeGapLabelTexture(`${gapM} m`);
    }
    gapLabel.visible = true;
    gapLabel.position.set(ax, ay + 0.44, az);
  } else {
    gapLabel.visible = false;
    _gapShown = -1;
  }
  // 見えない 方は scale 0 (InstancedMesh に per-instance visible は無い)
  if (!aheadOn) setMark(0, 0, -1000, 0, 0, 0);
  if (!leadOn) setMark(1, 0, -1000, 0, 0, 0);
  markMesh.instanceMatrix.needsUpdate = true;
}

// I07 2周目: 光の 呼吸 — 光る材質の emissive を ゆるく 揺らす。
//   揺れの 谷は bloom 阈値 (0.85) より上 に 残る ので 光は 「消えない」
//   (きんいろ ×0.92 → 輝度 1.44 / すみれ ×0.92 → 0.90 / 光球 ×0.92 → 1.22。
//   test-post が 谷の 輝度 を 機械で 検査する)。きんいろと すみれは 位相を
//   ずらし、頭頂の 光球は わずかに 違う 速さで 呼吸 させて 場面全体が
//   いっしょに 脈打つのを 避ける。門・チェックポイントの輪・道の縁の線・
//   走り手の 頭頂の 光球 が 黄昏の 空で ちいさく 脈打つ。
function updateGlowPulse(t) {
  const m = courses.mats;
  const w = t * GLOW_PULSE.hz;
  m.gold.emissiveIntensity = GLOW_GOLD * (1 + GLOW_PULSE.amp * Math.sin(w));
  m.violet.emissiveIntensity = GLOW_VIOLET * (1 + GLOW_PULSE.amp * Math.sin(w + 2.4));
  visuals.setOrbGlow(1 + GLOW_PULSE.amp * Math.sin(w * 1.3 + 0.9));
}

// ---- メインループ
const clock = new THREE.Clock();

function loop() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;

  // Course の動きは常進 (タイトルでも動いて見せる)
  course.update(dt);
  // I10: 落ちる床のイベント — 落ちるときは 土ぼこり + 低い  rumble、
  //   戻るときは やわらかい 音 (プレイヤーの近くでのみ)
  for (const p of course.tiles) {
    const tl = p.tile;
    if (!tl._ev) continue;
    const near = Math.abs(p.baseZ - runners[0].pos.z) < 28;
    if (tl._ev === 'fell') {
      if (near) { fx.dust(p.baseX, p.baseTopY, p.baseZ, 6); audio.rumble(); }
    } else if (tl._ev === 'dust' && near) {
      // I10 3周目: 揺れているあいだ 継ぎ目から 欠片が 散る (small・下へ 落ちる)
      fx.spawnSoft(
        p.baseX + (Math.random() - 0.5) * p.w * 0.8,
        p.baseTopY - 0.1,
        p.baseZ + (Math.random() - 0.5) * p.d * 0.8,
        { count: 2, color: D.dust, speed: 0.4, up: -0.15, spread: 0.3,
          life: 0.5, size: 0.3, grow: 1.2, gravity: -3.5, alpha: 0.35, drag: 1.0 });
    } else if (tl._ev === 'reform' && near) {
      audio.reform();
      // I10 3周目: 戻るとき すみれの 閃が ちる (近いときは 小さな flash 一つ)
      fx.spawn(p.baseX, p.baseTopY + 0.12, p.baseZ, {
        count: 7, color: PAL.violet, speed: 1.1, up: 1.5, spread: 0.55,
        life: 0.55, gravity: -2.5 });
      if (Math.abs(p.baseZ - runners[0].pos.z) < 14) {
        fx.flash(p.baseX, p.baseTopY + 0.1, p.baseZ, PAL.violet, 1.5, 6);
      }
    }
    tl._ev = null;
  }
  // I20: 壁の 警告音 — プレイヤーの 近くの壁が 出始める 瞬間に 2 回の ビープ。
  //   (_ws は course.reset で リセット。警告ウィンドウに 1 回だけ 鳴らす)
  if (gs.phase === 'play') {
    const pz = runners[0].pos.z;
    for (const o of course.walls) {
      if (o.warnK) {
        if (!o._ws && Math.abs(pz - o.z) < 9) audio.wallWarn();
        o._ws = true;
        // I20 3周目: 警告が 後半 (warnK 2) に入った瞬間 — 高い 機械の tick。
        //   ビープ → tick → ドスン の 3 点セットで 「もうすぐ 出る」が 音で 読める。
        //   (_wt は course.reset で リセット。warnK 2 の 間に 1回 だけ)
        if (o.warnK === 2 && !o._wt && Math.abs(pz - o.z) < 9) audio.wallTick();
        o._wt = true;
      } else {
        o._ws = false;
        o._wt = false;
      }
      // I20 2周目: 壁が 出始めた瞬間 — housing の 口に 埃と 低い 音。
      //   (_ev は course.js が 1 サイクルに 1回 立てる。プレイヤーの 近くだけ)
      if (o._ev === 'launch') {
        if (Math.abs(pz - o.z) < 12) {
          fx.dust(o.side * (o.halfW + 0.5), o.roadY + 0.4, o.z, 5);
          audio.wallOut();
        }
        o._ev = null;
      }
    }
  }
  stage.update(dt, t, gs.phase === 'title' ? camTarget.set(0, 0, -6) : runners[0].pos);

  // I21: 状態機械を 進める (数は gsm が 決める) → 出来事を UI・音に 写す
  for (const ev of gsm.tick(dt)) handleStateEvent(ev);

  if (gs.phase === 'title') {
    // I26: タイトルでは 走り手を スタートまわりで 巡らせる (純粋な 運動学・
    // js/parade.js)。物理も 状態機械も 触らない。始まったら startRound が
    // グリッドに 配置し直す。I26 2周目: ときどき 跳ぶ + 蛍の 光。
    updateTitleParade(dt, t);
    updateTitleFireflies(dt);
  } else if (gs.phase === 'countdown') {
    // カウントダウン中も HUD を getState() と同じ値で更新 (数のズレ防止)
    ui.setHUD({
      round: gs.round, timeLeft: gs.timeLeft,
      rank: computeRank(),
      finished: gs.finished, qualifyCount: gs.qualifyCount,
      alive: runners.filter(r => r.visible && !r.finished).length,
    });
    // I17: カウント中も 立ち figure の 呼吸 揺れが 動くように animPhase を ゆっくり 進める
    for (const r of runners) if (r.visible) r.animPhase += dt * 0.6;
    updateRunnerVisualsOnly();
  } else if (gs.phase === 'play') {
    updateCamKeys(dt);
    for (const r of runners) updateRunner(r, dt, true);
    botAI.resolveRunnerBumps(dt);   // I16: 走り手どうしの 押し合い (I27 2周目: 群れの 圧力と 埃)
    // I30: 順位の変化 (Debounce 済み) と ゴール数の 脈打ち を HUD に 伝える
    const rank = computeRank();
    const rankDelta = rankWatch.update(rank, dt);
    const goalPulse = gs.finished > _lastFinished;
    _lastFinished = gs.finished;
    ui.setHUD({
      round: gs.round, timeLeft: gs.timeLeft,
      rank,
      finished: gs.finished, qualifyCount: gs.qualifyCount,
      alive: runners.filter(r => r.visible && !r.finished).length,
      rankDelta, goalPulse,
    });
    // I13 3周目: しめきり (時間切れ / 通れる数) の 予告 — ラウンドごとに
    //   1回だけ、中央の 小さい 表示。30 秒は さんごいろ (warning の 色・I04)。
    //   表示は setCenter の dur で 自然に 消える (結末の 表示に 上書きされる)。
    if (!_warn30Shown && gs.timeLeft <= 30) {
      _warn30Shown = true;
      ui.setCenter('30 秒', 'おわれば らんだつ…', 1.8, true, false, true);
    }
    if (!_lastSlotShown && gs.qualifyCount > 1 && gs.finished === gs.qualifyCount - 1) {
      _lastSlotShown = true;
      ui.setCenter('さいごの 1 席!', `${gs.finished} / ${gs.qualifyCount} ゴール`, 1.8, true);
    }
  } else if (gs.phase === 'roundEnd') {
    // 残りの走りを見せてから next へ (締め切りは gsm が 決めて済み)
    for (const r of runners) updateRunner(r, dt, !r.finished);
    botAI.resolveRunnerBumps(dt);
  } else if (gs.phase === 'gameOver') {
    if (celebration.active) {
      // I34: 優勝の場面 — 優勝者は 台上に 留めて 跳ねる (物理は 飛ばす)。
      //   残りの 走り手は ゆっくり 走って 止まる (従来どおり)。
      updateWinnerScene(dt);
      for (const r of runners) if (r !== runners[0] && r.visible) updateRunner(r, dt, false);
      botAI.resolveRunnerBumps(dt);
    } else {
      for (const r of runners) updateRunner(r, dt, false);
      botAI.resolveRunnerBumps(dt);
    }
    // I34: 優勝の場面の あとの 結果パネル
    if (_winPanelT > 0) {
      _winPanelT -= dt;
      if (_winPanelT <= 0) {
        ui.showGameOver(true, 'ソラワタリのゆうしょうしゃは あなた!', roundStats.list);
      }
    }
  }

  fx.update(dt);
  celebration.update(dt, t);   // I34: 紙吹雪・台上の 光・優勝の 雨
  updateGlowPulse(t);   // I07 2周目: 光る物の 呼吸
  updateRunnerVisualsOnly();
  updateAheadMark(dt, t);   // I30: 前の走り手の 頭上の 印 (phase に関係なく 可視を 決める)
  updateCamera(dt);
  composer.render();
  // 回 78 (I32 2周目・fps を 守る): 番人に コマの 重さを 伝える。
  //   スケールが 変わったコマだけ 再適用する (レンダーターゲットの
  //   再確保を 伴うので、変らないコマは 何もしない — viewport.js の 契約)。
  const govScale = fpsGov.feed(dt);
  if (govScale !== null) {
    applyViewport(camera, renderer, composer,
      window.innerWidth, window.innerHeight, window.devicePixelRatio, govScale);
  }
}

// I26: タイトル行進 — 円上を 走る 動き (走るアニメ + 接線向き + 速さは 接線速度)。
// 座標と 向きだけ 上書きする。vel を 接線速度に しておくと
// updateRunnerVisualsOnly の sp (速さ → 手足の 振り幅) が 走る 姿になる。
// I26 2周目: ときどき 跳ぶ (paradeHop) — y/vel.y/onGround だけを 上書きし、
// runner の 空中の 姿勢 (tuck/apex/脚) が そのまま 使われる。
function updateTitleParade(dt, t) {
  for (const r of runners) {
    const p = paradePose(r.id, t);
    const hop = paradeHop(r.id, t);
    r.pos.set(p.x, 0.05 + hop.y, p.z);
    r.yaw = p.yaw;
    r.vel.set(p.vx, hop.vy, p.vz);
    r.state = 'run';
    r.onGround = !hop.air;
    r.animPhase += dt * 8.5;   // 走るアニメの 位相 (本走と同じ 流儀)
  }
}

// I26 2周目: タイトルの 蛍 — 行進の 周り を 漂う ちいさな 光 (主役の
// 「ホタルコ」と 同じ 光の 系譜)。fx の sparks プールを 使うので
// 資源は 増えない (draw call も 既にある points 1 つ)。
// 速い方 (きんいろ 3/4) と すみれ (1/4) — 光る物の 2色 (I04)。
// 始まったら (phase が 離れたら) 生成を 止め、粒は 寿命で 自然に 消える。
let fireflyT = 0;
function updateTitleFireflies(dt) {
  fireflyT -= dt;
  if (fireflyT > 0) return;
  fireflyT = 0.13 + Math.random() * 0.11;   // だいたい 5 粒/秒
  const a = Math.random() * Math.PI * 2;
  const r = 2.0 + Math.random() * 5.2;      // 行進の 車線 (3.1〜4.6) の 周り
  fx.spawn(
    PARADE.cx + Math.cos(a) * r,
    0.3 + Math.random() * 1.9,
    PARADE.cz + Math.sin(a) * r,
    {
      count: 1,
      color: Math.random() < 0.75 ? PAL.gold : PAL.violet,
      speed: 0.22, up: 0.22, spread: 0.1,
      life: 2.6, gravity: 0.12,   // 重力が 正 → ゆっくり 立ちのぼる
    },
  );
}

// I34: 優勝の場面 — 優勝者は 台上に 立って 喜ぶ (物理は 飛ばして 直接 留める)。
//   台上の 真ん中へ なめらかに 寄り添い、決まった 周期で 放物線の 跳ねる。
//   状態は 'finish' のまま (runner.js が 腕を 振る・破片が 速く 回る)。
//   カメラは cine モード (updateCamera の gameOver 分岐) が 周回する。
function updateWinnerScene(dt) {
  const p = runners[0];
  const pod = celebration.podium;
  p._winT += dt;
  const hopY = cheerHop(p._winT, 1.6, 0.5);
  const k = Math.min(1, dt * 8);
  p.pos.x += (pod.x - p.pos.x) * k;
  p.pos.z += (pod.z - p.pos.z) * k;
  p.pos.y = pod.topY + hopY;
  p.vel.set(0, 0, 0);
  p.onGround = hopY <= 0.001;
  p.state = 'finish';
  p.animPhase += dt * 7;
  // 周回する カメラの 方を 向く (優勝者は カメラと 向かい合う)
  const dx = camera.position.x - p.pos.x, dz = camera.position.z - p.pos.z;
  if (dx * dx + dz * dz > 0.01) {
    p.yaw = lerpAngle(p.yaw, Math.atan2(dx, dz), 1 - Math.exp(-3 * dt));
  }
}

function updateRunnerVisualsOnly() {
  visuals.update(runners.map(r => ({
    pos: r.pos, yaw: r.yaw, state: r.state, onGround: r.onGround,
    animPhase: r.animPhase, visible: r.visible,
    leanX: r.leanX, leanZ: r.leanZ, landT: r.landT,
    // I17: 手足の振り・ジャンプの構え・起き上がり の 進行 に 要る 数値
    sp: Math.hypot(r.vel.x, r.vel.z),
    velY: r.vel.y,
    stateT: r.stateT,
    stateDur: r.stateDur,
  })));
}

// ---- I14 後片付け: 使わなくなった形・材質・模様を dispose する経路
// 現在の設計では、すべての GPU 資源 (3 コース・共有材質 8 種 + 模様 5 枚・
// 走り手 24 人分・FX プール・舞台) は 起動時 1 回だけ作り、ラウンドと
// やり直しのたびに 使い回す (startRound は 可視の切り替えと状態リセットだけし、
// 新しい THREE オブジェクトを 作らない)。だから やり直しを くり返しても
// 重くならない。この teardown は「資源が 使わくなったとき の 解放経路」で、
// 将来 何かつきごとの 再構築を するようになれば、再構築の 前に これを 呼ぶ。
// 検査用にも window.__game.teardown として 出す (点検は getState しか 呼ばない)。
// I14 3周目: teardown 自体を 冪等に — 2 回目に 呼ばれても 何もしない
//   (部品の dispose は 各自 冪等になったが、markGeo/markMat/gapLabel と
//   scene.remove の 経路を 丸ごと 1回に 固定する)。
let _teardownDone = false;
function teardownGame() {
  if (_teardownDone) return;
  _teardownDone = true;
  for (const c of courses) c.dispose();
  disposeCourseMaterials(courses.mats);
  visuals.dispose();
  fx.dispose();
  celebration.dispose();   // I34: 紙吹雪・優勝の台
  stage.dispose();
  // I14 2周目: 後処理チェーン (レンダーターゲット・パスの 材質と 模様)
  disposePost();
  // I30/I06 3周目: 前の走り手の 印と 1位の 印 (markMesh に まとめた) と 距離ラベル
  scene.remove(markMesh);
  markGeo.dispose();
  markMat.dispose();
  scene.remove(gapLabel);
  gapLabelMat.dispose();
  disposeGapLabelTextures();
}

// ---- 点検用の口
window.__game = {
  renderer, scene, camera,
  teardown: teardownGame,
  // I14 3周目: GPU 資源の 数 (renderer.info.memory + ラベルの キャッシュ)。
  //   「やり直しを くり返しても 重くならない」の 証 — ラウンドまたぎで
  //   この数が 増えっぱなしなら 漏れの 印。点検は getState しか 呼ばない。
  resources() {
    const m = renderer.info.memory;
    return { geometries: m.geometries, textures: m.textures, gapLabels: gapLabelCacheSize() };
  },
  getState() {
    const p = runners[0].pos;
    // I21: 純分 (phase/round/timeLeft/finished/qualifyCount/playerStatus/falls)
    // は gamstate.js の snapshot が 返す (node の test-gamstate.mjs で 検証済み)。
    // 视图分 (playerRank/playerPos/obstacleKinds) と runners は ここから。
    return gsm.snapshot({
      runners,
      playerRank: computeRank(),
      playerPos: { x: p.x, y: p.y, z: p.z },
      obstacleKinds: course.kinds.slice(),
    });
  },
};

// 開始: タイトル
setCourseVisible(0);
for (const r of runners) {
  r.pos.set(((r.id % 8) - 3.5) * 1.05, 0.05, -1.5 - Math.floor(r.id / 8) * 1.3);
  r.state = 'run';
}
ui.showTitle();
renderer.setAnimationLoop(loop);