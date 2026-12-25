// player.js — 一人称の操作・銃モデル・撃つ・リロード・ダッシュ
import * as THREE from 'three';
import { makeEntity, moveEntity, overlapsAny, slowFactorAt } from './physics.js';
import { buildGunModel } from './gunmodel.js';
import * as audio from './audio.js';

const EYE = 1.6;
const WALK = 4.2, RUN = 6.4;
// ---- しゃがみ (回 17 / N11 / G26) ----
// C キーでしゃがむ (もう一度 C で立つ)。視点が下がり・動きが少し遅くなり・
// 低い壁 (1.0〜1.2 m) の陰に頭まで隠れる — ボットの视线は entity.height を読む
// (bots.js の _canSee / _shoot) ので しゃがむと 低い壁の 陰で 通らなくなる。
// 体の高さ (entity.height) は 切り替え時に 即座に変える (立ちの guard は update で:
// 天井に 頭が 当たるなら しゃがんだまま)。視点 (カメラ) は crouchK で なめらかに
// 追うので しゃがみ/立ちの 切り替えが "ガクッ" と 跳ねない (G26 の 段差の 決まりと
// 同じ 読み方)。今ある操作 (WASD/Space/Shift/R/Q) は 変えない。
const STAND_HEIGHT = 1.7;     // m: 立ちの 体の高さ (makeEntity の 既定と 同じ)
const CROUCH_HEIGHT = 1.0;    // m: しゃがみの 体の高さ (低い壁 1.0〜1.2 の 陰に 頭が 隠れる)
const CROUCH_EYE = 0.95;      // m: しゃがみの 視点の高さ (EYE 1.6 → 0.65 下がる)
const CROUCH_SPEED = 2.6;     // m/s: しゃがみの 移動速度 (歩き 4.2 より "少し" 遅い)
const CROUCH_K_DECAY = 0.002; // 秒あたり: crouchK の 追従 (1 秒目の 残り 0.2%。
                              // ~0.16s で 80%・~0.3s で 95% = "すばやく だが なめらかに")
const JUMP_V = 7.6;
// 回 58 (I16 2 周目): ジャンプの "猶予" 2 つ。ジャンプの高さ・速度は変えない。
//   COYOTE: 地面から出た後 (端から落ちた直後) も、少し経つまでジャンプできる。
//   BUFFER: 着地より少し前に Space を押しても、着地した瞬間にジャンプする。
const COYOTE_TIME = 0.12;
const JUMP_BUFFER_TIME = 0.15;
// 撃つ間隔 (回 9 で "手応え" の側から再確認): 0.115s/発 (自動・約 8.7 発/秒)。
// 銃口の閃光 (0.06s) はこの間隔より短いので、1 発ごとに光が別々に読める。
// 空弾のクールダウン 0.3s は、カチャッという乾いた音が煮詰めすぎないための間隔。
const FIRE_INTERVAL = 0.115;
// 回 50 (I08 2 周目): 間隔に ±10% の jitter (平均は 0.115 のまま)。完全に規則的な
// 8.7 発/秒は "機械" に読める。わずかに揺らすと連射のリズムが "人" の手になる。
// DPS と getState() の弾数は平均として変わらない (検査で平均と範囲を固定)。
const FIRE_INTERVAL_JITTER = 0.1;
const MUZZLE_FLASH_TIME = 0.06;   // 秒: 閃光のフェード時間 (FIRE_INTERVAL より短い)
// ---- 回 26 (I08 3 周目): 閃光の "核" と "熱" ----
// 星型の面 (外側) のほかに、小さく明るい核の面を 1 枚重ねる。核は外側より
// 速く消える (0.035s) ので、「付いて → 核が先に消えて → 星が溶ける」という
// 2 段の読みになる。面の加算は外側の星の形を生かしたまま "強い一瞬" を作る。
const MUZZLE_CORE_TIME = 0.035;  // 秒: 核のフェード時間 (外側の 0.06 より短い)
// 連射の熱で閃光も少し大きくなる (最大 +12%)。「連射している銃は hotter」の読み。
// 熱 0 の最初の 1 発は従来どおりの大きさなので、単発の見た目は変らない。
const MUZZLE_HEAT_GROW = 0.12;
// ---- 反動の "横転 kick" (カメラ) ----
// 銃は gunRollKick で横転するが、カメラは従来どおりだった。撃つごとにカメラの
// rotation.z にも tiny な kick を足す (±0.012 rad 未満 = ~0.7° 未満)。
// roll は照準の向き (yaw/pitch) を変えないので射撃の正確さは不変。
// 減衰は pow(0.001, dt) (~0.1s で 90%) — 「跳ねてすぐ収まる」速さ。
const RECOIL_ROLL_MAX = 0.012;   // rad: カメラの横転 kick の上限
const RECOIL_ROLL_KICK = 0.014;  // rad: 1 発ごとの kick の振幅 (random ±)
// ---- 空を引いた時の "銃のひきつり" ----
// 弾 0 でトリガーを引くと、閃光も音もない小さなひきつり (銃が少し後ろに + 鼻が下)。
// dryT が 1 → pow(0.0004, dt) (~0.13s で 90%) で減衰。照準 (pitch/yaw) は動かない。
const DRY_TWITCH_DECAY = 0.0004;
const RECOIL_PITCH_MAX = 0.05;    // rad (~2.9°): 連射で視点が空へ飛び続ける上限
const RECOIL_YAW_MAX = 0.018;     // rad: 横の kick の上限
// ---- 反動の "戻り方" (回 50): 指数減衰から減衰バネへ ----
// 従来 (回 9)は pow(0.006, dt) の指数減衰で "すべるように戻る" だけだった。
// バネは "上がる → 戻る → 少し潜って収まる" と "収まる" まで読める。
// ω=30 rad/s (周期 ~0.21s) / ζ=0.5 (最初のオーバーシュート ~16% = 小さな沈み) /
// 収束 ~0.27s。kick (rad) を速度インパルスにして peak ≈ kick になるよう換算。
const RECOIL_SPRING_K = 900;      // ω² (ω = 30)
const RECOIL_SPRING_C = 30;       // 2ζω (ζ = 0.5)
const RECOIL_IMPULSE = 48;        // kick (rad) → バネの速度インパルス
const RECOIL_PITCH_MIN = -0.012;  // rad: バネの沈み込みの下限 (視点が潜りすぎない)
// ---- 連射の "熱" (回 50): 撃つ間隔と kick の関係をここで作る ----
// 連続して撃つほど熱が積さり kick が最大 +35% まで増える。間を置くと減衰して
// 最初の 1 発の kick に戻る (半減期 ~0.17s)。間隔そのものは変えない。
const RECOIL_HEAT_STEP = 0.22;    // 1 発ごとの熱の加算 (4 発で満タン)
const RECOIL_HEAT_GAIN = 0.35;    // 満タン時の kick の増加倍率
const RELOAD_TIME = 1.5;
const MAG_SIZE = 30, RESERVE_MAX = 90;
const DASH_TIME = 0.22, DASH_SPEED = 14, DASH_CD = 20;
// ---- 特技 (ダッシュ) の演出 (回 22) ----
// 中身は "一気に飛び出す" なので、演出も "突き抜け" を読む物にする:
//   FOV キック (走る +6° より大きい +10°、ダッシュ中だけ速く着く)
//   寄った方向への傾き (バイクのコーナリング_like、横成分に比例)
//   画面の速度線 (hud.js の #dash-lines。dashFx が量を driving する)
//   足元の火花 (main.js の onDash コールバック)
const DASH_FOV_BONUS = 10;   // °: ダッシュ中の FOV キック (走る +6° より少し強め)
const DASH_ROLL = 0.05;      // rad (~2.9°): 横成分からの傾きの最大
// ---- ダッシュ終わりの "着地" (回 38 / I20 3 周目) ----
// 速さは 14 m/s から歩きへ "瞬間" に落ちる。この突然の止まりを "体が少し沈む"
// で読み上げる: 着地の沈みバネ (回 85) に小さな速度インパルスを与える。
// peak ~0.025m (cam-check で実測。着地の沈み 0.073m+ の半分以下 = "軽い着地")、
// 収束 ~0.4s でバネのオーバーシュートも同じ写法。沈みはカメラと銃にだけ乗る
// (衝突には影響しない = 遊びは不変)。ダッシュ中に着地すると landDip が
// 上書きされるので、空ダッシュの着地沈みは従来どおりの量になる。
// 注意: サブステップ積分 (dt ≤ 0.02s) の数値減衰で実 peak は解析値より低い
// (0.55 だと 0.011 しか出なかった)。値は実測で決める。
const DASH_SETTLE_V = 1.1;   // m/s: ダッシュ終わり に landDipVel へ与える下向きインパルス
// ---- カメラの高さを なめらかに追う (回 93 / N04 / G26) ----
// 段差の步き上 (physics.js の STEP_HEIGHT 0.5 m) は pos.y が 1 フレームで
// 上がる。カメラが pos.y を 直接読むと 視点が "ガクッと" 跳ねる (G26 の
// 禁止)。足もとの高さ camY を 別々に持ち、onGround の間は この時定数で
// 追う: 1-pow(1e-5, dt) ≈ 0.17/フレーム @60fps (τ ~0.1s)。
//   0.5 m の段 → 95% まで ~0.3s の なめらかな上昇 (歩行速度 4.2 m/s なら
//   ~1.2m 進むあいだに収まる = "段を登っている" 読み)。
// 空中 (ジャンプ/落下) は 体に ぴったり 追う (空中で カメラが 遅れると
// 着地が 読めない)。差が 2 m を超えるのは teleport (placePlayer/reset) なので
// その時 即座に 合わせる。
const CAM_Y_GROUND_K = 1e-5; // 秒あたり: onGround の追従の速さ (上のコメント)
const CAM_Y_SNAP_DY = 2.0;   // m: これより大きい差は teleport として 即座に 合わせる
// ---- 視点の動き (回 21 → 回 85 / I19 2 周目: 揺れの形・沈みのバネ・速度連動 FOV) ----
const BASE_FOV = 75;        // main.js のカメラの fov と同じ値 (ずらすと初フレームで飛ぶ)
const RUN_FOV_BONUS = 6;    // 走る時に視野が少し広がる ("少し" なので +6°)
// 回 85: FOV は "走るか否か" の 2 値ではなく、実際の速さに比例して連続的に広げる。
//   歩く 4.2 m/s → 0° / 走る 6.4 m/s → 満杯 +6°。視野はフラグでなく運動量を読む。
//   (今の物理では横速度は 0 / WALK / RUN / ダッシュの離散値なので定常状態は
//    従来と同じ。ただし視野は "フラグ" でなく "速度" に追従する —
//    速さが変われば視野もそのぶん変わる — 追従の形を正しくした。)
const LAND_DIP_MAX = 0.10;  // m: 着地の沈みの上限 (2.6m の上からの落下でも 0.10m)
const LAND_DIP_PER_VY = 0.011; // m / (m/s): 着地時の縦速度から沈み量を作る
// 回 85: 着地の沈みは減衰バネで戻る (従来は指数減衰 = 単調な "沈んで戻る" だけ)。
//   ω=18 rad/s (周期 ~0.35s) / ζ=0.55 → 最初のオーバーシュートは上へ ~12%
//   ("膝が弾けて少し浮いて収まる")。収束 ~0.4s。反動のバネと同じサブステップ積分。
const LAND_DIP_SPRING_K = 324;   // ω² (ω = 18)
const LAND_DIP_SPRING_C = 19.8;  // 2ζω (ζ = 0.55)
// 回 85: 歩きの縦 bob に "落ちる方が速い" 形を足す (フットストライクの読み)。
//   sin(x) - 0.22・sin(2x) は 昇り 0.56 / 降り 1.44 の傾き (x=0 と x=π の零cross)。
//   peak は基本波の ~1.06 倍なので振幅を 0.028 にすると peak ~0.030 = 従来と同じ大きさ。
const BOB_SHAPED_AMP = 0.028;
const BOB_SHAPE_HARMONIC = 0.22;
const MOUSE_SENS = 0.0022;
const ARROW_YAW_RATE = 2.2, ARROW_PITCH_RATE = 1.6; // ラップ/秒
const NO_KEYS = {}; // frozen のあいだの "入力なし" (回 14)
const AXIS_Y = new THREE.Vector3(0, 1, 0); // 共有の軸 (回 15: 毎回の new をなくす)

export class Player {
  constructor(camera, dom){
    this.camera = camera;
    this.dom = dom;
    this.entity = makeEntity(0, 30, 0.4, STAND_HEIGHT);
    // しゃがみ (回 17 / N11): crouch = 状態 (C で 切替) / crouchK = 視点の 追従量
    // (0 = 立ち・1 = しゃがみ) / _crouchToggle = キー要求 (update で 処理する:
    // 立ちの guard に colliders が 要るため イベントの 中で 切り替えられない)
    this.crouch = false;
    this.crouchK = 0;
    this._crouchToggle = false;
    this.yaw = 0; this.pitch = 0;
    this.hp = 100;
    this.alive = true;

    this.ammo = MAG_SIZE;
    this.reserve = RESERVE_MAX;
    this.reloading = false;
    this.reloadT = 0;
    this.fireT = 0;
    this.triggerHeld = false;

    this.dashT = 0;
    this.dashCd = 0;
    this.dashFx = 0;   // 0..1: ダッシュ演出の量 (開始で 1、ダッシュ中は直線減衰、以降しっぽ減衰)
    this.dashDir = new THREE.Vector3();

    this.recoilPitch = 0;
    this.recoilYaw = 0;
    this.recoilGun = 0;
    // 回 50: 反動のバネと連射の熱
    this.recoilPitchVel = 0;   // rad/s: 縦バネの速度
    this.recoilYawVel = 0;     // rad/s: 横バネの速度
    this.recoilHeat = 0;       // 0..1: 連射の熱 (撃つごとに加算、間を置くと減衰)
    this.gunRollKick = 0;      // 銃の横転 kick (撃つごとに符号も random)
    // 回 26: カメラの横転 kick と 空を引いた時のひきつり
    this.recoilRoll = 0;       // rad: カメラの rotation.z に足す kick
    this.dryT = 0;             // 0..1: 空を引いた時の銃のひきつり (減衰して 0 へ)
    // 回 51: 止まっている時の "呼吸" の揺れ。idleK が 0→1 で入り、動くと 0 へ抜ける
    this.breathT = 0;
    this.idleK = 0;
    // 回 81 (I09 3 周目): 走る時の "抱え姿势"。runPose が 0→1 で入り、止まると 0 へ抜ける
    this.runPose = 0;
    this.flashBaseScale = 1;   // 閃光の基準スケール (フェード中に広がる)
    this.bobT = 0;
    this.stepDist = 0;
    this.lookDX = 0; this.lookDY = 0; // 銃の揺れ用
    // 視点の動き (回 21 → 85): 着地の沈み と 走る時の FOV
    this.landDip = 0;        // m: 着地沈みの現在値 (正 = 沈み。バネで 0 へ戻る)
    this.landDipVel = 0;     // m/s: 沈みのバネの速度 (回 85)
    // 回 93 (N04): カメラの 足もと追従 (CAM_Y_GROUND_K のコメント)。reset で 0 へ。
    this.camY = 0;
    this._wasOnGround = true;
    this._prevVy = 0;
    // 回 58: ジャンプの猶予 (コヨーテと着地予備入力)
    this.coyoteT = 0;
    this.jumpBufferT = 0;
    this._spacePrev = false;
    this.fov = BASE_FOV;     // 現在の視野 (main.js の camera.fov と同期させる)

    this.keys = {};
    this.frozen = false; // 回 14: ラウンド開始前の数えの間 true (動かない・撃たない。視点だけ可)
    // 毎フレーム / 毎撃つの一時ベクトル (回 15: 生成と GC の圧をなくす)。
    // onFire は同期的に使い切り、effects 側は clone するので使い回しで安全。
    this._move = new THREE.Vector3();
    this._swayTarget = new THREE.Vector2();
    this._fireOrigin = new THREE.Vector3();
    this._fireDir = new THREE.Vector3();
    this.locked = false;
    this.onLockChange = null;
    this.onFire = null;     // (origin, direction) => 呼ばれる
    this.onEmpty = null;
    this.onDash = null;     // () => ダッシュ開始時に 1 回呼ばれる (足元の火花など、回 22)
    // 回 38 (I20 3 周目): ダッシュが終わった瞬間 (速さが落ちる瞬間) に 1 回呼ばれる
    // (main.js が足元の "滑り埃" に繋ぐ)。開始の onDash とは別の出来事。
    this.onDashEnd = null;
    // 回 76 (I34 2 周目): 粒の演出の口。player は effects を持たない (回 1 の
    // 設計のまま) ので、"起きた出来事" をコールバックで外へ出す。
    this.onStep = null;     // (hspeed, run) => 歩みの接地ごとに呼ばれる (足元の土ぼこり)
    this.onLand = null;     // (impact) => 着地した瞬間 (縦速度 m/s) に呼ばれる (蹴り上げる埃)
    // ---- 撃たれた時の記録 (回 32 / I30) ----
    // どのボットに倒されたか (roundEnd の理由文言) と、方角の赤橙の弧の表示に使う。
    this.onDamage = null;   // (fromPos, fromBot) => 撃たれるたびに呼ばれる (main.js が hud に繋ぐ)
    this.killerBot = null;  // 直前に撃ったボット (Bot | null)
    this.killerLabel = null; // 倒されたボットの表示名 (roundEnd の理由に使う)
    // 回 72 (I30 の 2 周目): ボットごとの あたった発数 (index 順)。倒された表示の
    // "このボットから N 発あたった" に使う。ラウンドごとに 0 へ戻す (reset)。
    this.hitsFromBot = [0, 0, 0, 0];
    // 回 48 (I30 の 3 周目): ボットごとの あたった ダメージ (index 順)。
    // 発数とセットで "このボットから N 発・M ダメージ" の表示に使う。
    this.dmgFromBot = [0, 0, 0, 0];

    this._buildGun();
    this._bindEvents();
  }

  // ---- 一人称の銃 (箱と円柱のオリジナル) ----
  // 回 10: "銃として読める" 形に作り直した。材料は箱と円柱だけ:
  //   本体 (matBody): レシーバー + ハンドガード + 空弾口 + 充電ノブ + 頬置き + butt パッド
  //   暗い部分 (matDark): 銃身 (円柱) + マズル (円柱) + ブレーキのリング 2 + グリップ +
  //     ストック + サイト 2 種 (翼つき) + 引き金 + 触れ金
  //   弾倉 (matDark・別 mesh): 回 51 で分離。リロードで "抜けて → 入る" を動かす
  //   橙 (matAccent): レシーバー上面的ストライプ + 銃身の根のリング (銃で唯一の光る部分)
  //   砂色の縁 (matTrim): 回 81 で追加。空弾口のふたの枠 + ハンドガードの側板 2 +
  //     butt パッドの帯。"暗い塊" を砂色で割って 部品を 読ませる (光らない)
  // 材質ごとに merge して 5 mesh (回 51: 弾倉の分離で +1、回 81: 縁で +1)。
  // 銃はカメラの子なので影は落とさず、frustum culling も切っている (画面から消えないため)。
  _buildGun(){
    // モデルの組み立ては gunmodel.js に 切り出した (回 55 / I37 コード整理)。
    // ここでは 返った parts を Player の field に 移し、camera に 足すだけ (動きは 従来と同一)。
    const M = buildGunModel();
    this.gun = M.group;
    this.mag = M.mag;
    this.magBase = M.magBase;
    this.magBaseRot = M.magBaseRot;
    this.muzzle = M.muzzle;
    this.muzzleLight = M.muzzleLight;
    this.muzzleFlash = M.muzzleFlash;
    this.muzzleCore = M.muzzleCore;
    this.gunTrimMat = M.trimMat;
    this.gunAccentMat = M.accentMat;
    // 画面右下に出す位置 (回 10: 銃が長くなったので少し手前に)
    this.gunBase = new THREE.Vector3(0.23, -0.22, -0.48);
    this.gun.position.copy(this.gunBase);
    this.gunSway = new THREE.Vector2();
    this.muzzleFlashT = 0;
    this.muzzleCoreT = 0;
    this.camera.add(this.gun);
  }

  _bindEvents(){
    document.addEventListener('keydown', (e) => {
      this.keys[e.code] = true;
      if (e.code === 'KeyR') this.startReload();
      if (e.code === 'KeyQ') this.tryDash();
      // しゃがみ (回 17 / N11): "押した瞬間" を 覚えて おき update で 処理する
      if (e.code === 'KeyC') this._crouchToggle = true;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    });
    document.addEventListener('keyup', (e) => { this.keys[e.code] = false; });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      const mx = e.movementX || 0, my = e.movementY || 0;
      this.yaw -= mx * MOUSE_SENS;
      this.pitch -= my * MOUSE_SENS;
      this.pitch = Math.max(-1.45, Math.min(1.45, this.pitch));
      this.lookDX += mx; this.lookDY += my;
    });
    document.addEventListener('mousedown', (e) => {
      if (this.locked && e.button === 0) this.triggerHeld = true;
    });
    document.addEventListener('mouseup', (e) => {
      if (e.button === 0) this.triggerHeld = false;
    });
    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === this.dom;
      if (!this.locked) this.triggerHeld = false;
      if (this.onLockChange) this.onLockChange(this.locked);
    });
  }

  lock(){
    try {
      const p = this.dom.requestPointerLock();
      if (p && p.catch) p.catch(() => {}); // ロック失敗は無視 (一時停止画面で対応)
    } catch(e){ /* 無視 */ }
  }
  unlock(){
    if (document.pointerLockElement) document.exitPointerLock();
  }

  // delay (秒): リロードのクリックを遅らせる (回 50: 空弾の乾いた音と重ねない)。
  // 手動の R は 0 (従来どおり)。空弾の自動リロードは 0.12 ずらす。
  startReload(delay = 0){
    if (this.reloading || this.ammo >= MAG_SIZE || this.reserve <= 0 || !this.alive || this.frozen) return;
    this.reloading = true;
    this.reloadT = 0;
    audio.sfxReload(delay);
  }

  tryDash(){
    if (!this.alive || this.dashCd > 0 || this.dashT > 0 || this.frozen) return;
    // 移動方向、入力がなければ進行方向
    const dir = new THREE.Vector3();
    if (this.keys['KeyW']) dir.z -= 1;
    if (this.keys['KeyS']) dir.z += 1;
    if (this.keys['KeyA']) dir.x -= 1;
    if (this.keys['KeyD']) dir.x += 1;
    if (dir.lengthSq() === 0) dir.z = -1;
    dir.applyAxisAngle(AXIS_Y, this.yaw);
    this.dashDir.copy(dir).normalize();
    this.dashT = DASH_TIME;
    this.dashCd = DASH_CD;
    this.dashFx = 1;
    audio.sfxDash();
    if (this.onDash) this.onDash();
  }

  reset(x, z, yaw){
    this.entity.pos.set(x, 0, z);
    this.entity.vel.set(0, 0, 0);
    this.entity.vy = 0;
    this.yaw = yaw; this.pitch = 0;
    this.hp = 100; this.alive = true;
    this.ammo = MAG_SIZE; this.reserve = RESERVE_MAX;
    this.reloading = false; this.reloadT = 0;
    this.fireT = 0; this.triggerHeld = false;
    this.dashT = 0; this.dashCd = 0; this.dashFx = 0;
    this.recoilPitch = 0; this.recoilYaw = 0; this.recoilGun = 0;
    this.recoilPitchVel = 0; this.recoilYawVel = 0; this.recoilHeat = 0; this.gunRollKick = 0;
    this.recoilRoll = 0; this.dryT = 0;
    this.muzzleFlashT = 0; this.muzzleCoreT = 0;
    this.muzzleFlash.visible = false; this.muzzleCore.visible = false;
    this.breathT = 0; this.idleK = 0;
    this.runPose = 0; // 回 81: 走る抱え姿势もラウンドごとに戻す
    // しゃがみもラウンドごとに戻す (回 17 / N11)
    this.crouch = false; this.crouchK = 0; this._crouchToggle = false;
    this.entity.height = STAND_HEIGHT;
    // 撃たれた記録はラウンドごとに消す (回 32): 前のラウンドの "倒されたボット" を残さない
    this.killerBot = null; this.killerLabel = null;
    this.hitsFromBot = [0, 0, 0, 0]; // 回 72: あたった発数もラウンドごとに消す
    this.dmgFromBot = [0, 0, 0, 0];  // 回 48: ダメージもラウンドごとに消す
    // 視点の動きもラウンドごとに戻す (回 21 → 85): 前のラウンドの FOV と沈みを残さない
    this.landDip = 0;
    this.landDipVel = 0;
    this.camY = this.entity.pos.y; // 回 93 (N04): カメラの足もと追従も ラウンドごとに 合わせる
    this.coyoteT = 0; this.jumpBufferT = 0; this._spacePrev = false;
    this.fov = BASE_FOV;
    this.camera.fov = BASE_FOV;
    this.camera.updateProjectionMatrix();
  }

  // amount: ダメージ。fromPos: 撃った方の位置 (Vector3 | null)。
  // fromBot: 撃ったボット (Bot | null)。回 32: "どのボットに倒されたか" と
  // "撃たれた向き" (画面の端の赤橙の弧) のために受け取る。呼び出しは bots.js のみ。
  damage(amount, fromPos, fromBot){
    if (!this.alive) return false;
    this.hp -= amount;
    if (fromBot){
      this.killerBot = fromBot;
      this.killerLabel = fromBot.label || null;
      // 回 72: "このボットから N 発あたった" の数え。index が範囲外でも壊れない。
      // 回 48: ダメージも同じ index で積む (発数と同じ guard を通すので範囲外でも安全)。
      const bi = fromBot.index;
      if (Number.isInteger(bi) && bi >= 0 && bi < this.hitsFromBot.length){
        this.hitsFromBot[bi]++;
        this.dmgFromBot[bi] += amount;
      }
    }
    // 被弾の演出 (ビネット + 方角の弧) は main.js の onDamage が hud に繋ぐ。
    // 致命撃でも呼んでから死亡判定する (最後の一撃の方角も示す)。
    if (this.onDamage) this.onDamage(fromPos || null, fromBot || null);
    audio.sfxHurt();
    if (this.hp <= 0){
      this.hp = 0;
      this.alive = false;
      return true; // 死亡
    }
    return false;
  }

  // 回 54 (I12 2 周目): 照準の広がり量 0..1。表示だけ (hit スキャンには影響しない)。
  // 三つの源を足して 1 で clamp: 反動 (縦 0.55 + 横 0.2) / 移動速度 (0.45) / ダッシュ (0.35)。
  // hud.js の照準がこの量で開き、撃つのをやめて止まると元の隙間に戻る。
  get crossSpread01(){
    const e = this.entity;
    const hspeed = Math.hypot(e.vel.x, e.vel.z);
    const recoil = Math.min(1, Math.abs(this.recoilPitch) / RECOIL_PITCH_MAX) * 0.55
      + Math.min(1, Math.abs(this.recoilYaw) / RECOIL_YAW_MAX) * 0.2;
    const move = Math.min(1, hspeed / RUN) * 0.45;
    return Math.min(1, recoil + move + this.dashFx * 0.35);
  }

  // slowZones (回 30 / M08): "遅い所" (浅い水など) の 配列 (任意)。
  //   無い マップは slowFactorAt が 常に 1 を 返すので 遊びは 不変。
  //   ダッシュ (特技) は 遅くしない — "逃げる" 道具なので。
  update(dt, colliders, slopes, half, slowZones){
    const e = this.entity;
    // 数えの間 (frozen) は移動・撃つ・ジャンプの入力を読まない。矢印の視点だけ動かせる。
    const keys = this.frozen ? NO_KEYS : this.keys;

    // ---- 矢印キーでの視点 (frozen でも動く: 数えの間に周りを見渡せる) ----
    if (this.keys['ArrowLeft'])  this.yaw += ARROW_YAW_RATE * dt;
    if (this.keys['ArrowRight']) this.yaw -= ARROW_YAW_RATE * dt;
    if (this.keys['ArrowUp'])    this.pitch = Math.min(1.45, this.pitch + ARROW_PITCH_RATE * dt);
    if (this.keys['ArrowDown'])  this.pitch = Math.max(-1.45, this.pitch - ARROW_PITCH_RATE * dt);

    // ---- しゃがみ (回 17 / N11) ----
    // C の 切り替えは ここで 処理する (立ちの guard に colliders が 要る)。
    //   立ち → しゃがみ: 常に 許可 (体が 縮む だけなので 詰まない)
    //   しゃがみ → 立ち: 立ちの 高さで 重なる collider が なければ 立つ。
    //     頭を 天井に ぶつけるなら しゃがんだまま (はさみ込み防止)
    // 体の高さは 即座に 切り替え、視点 (カメラ) は crouchK が なめらかに 追う。
    if (this._crouchToggle){
      this._crouchToggle = false;
      if (this.crouch){
        const oldH = e.height;
        e.height = STAND_HEIGHT;
        if (overlapsAny(e, colliders)){
          e.height = oldH; // 天井に 当たる → しゃがんだまま
        } else {
          this.crouch = false;
        }
      } else {
        this.crouch = true;
        e.height = CROUCH_HEIGHT;
      }
    }
    this.crouchK += ((this.crouch ? 1 : 0) - this.crouchK) * (1 - Math.pow(CROUCH_K_DECAY, dt));
    if (this.crouchK > 0.999) this.crouchK = 1;
    if (this.crouchK < 0.001 && !this.crouch) this.crouchK = 0;

    // ---- 移動 ----
    // しゃがみ中は 走る (Shift) を 無視して CROUCH_SPEED (回 17 / N11)
    const run = (keys['ShiftLeft'] || keys['ShiftRight']) && !this.crouch;
    // 回 30 (M08): 遅い所 (浅い水) では 歩くと 遅くなる (掛率 0.55 など)。
    //   (speedK は FOV の 側に 既にあるので 別名)
    const slowK = slowFactorAt(slowZones, e.pos.x, e.pos.z);
    const speed = (this.crouch ? CROUCH_SPEED : (run ? RUN : WALK)) * slowK;
    let ix = 0, iz = 0;
    if (keys['KeyW']) iz -= 1;
    if (keys['KeyS']) iz += 1;
    if (keys['KeyA']) ix -= 1;
    if (keys['KeyD']) ix += 1;
    const move = this._move.set(ix, 0, iz);
    if (move.lengthSq() > 0){
      move.normalize().applyAxisAngle(AXIS_Y, this.yaw);
    }

    if (this.dashT > 0){
      this.dashT -= dt;
      e.vel.x = this.dashDir.x * DASH_SPEED;
      e.vel.z = this.dashDir.z * DASH_SPEED;
      if (this.dashT <= 0){
        // 回 38: ダッシュ終わり = "着地"。体が少し沈んで (バネで) 収まり、
        // 足元の埃は main.js の onDashEnd が蹴り上げる。
        this.landDipVel += DASH_SETTLE_V;
        if (this.onDashEnd) this.onDashEnd();
      }
    } else if (!this.alive){
      e.vel.x = 0; e.vel.z = 0;
    } else {
      e.vel.x = move.x * speed;
      e.vel.z = move.z * speed;
    }
    if (this.dashCd > 0) this.dashCd -= dt;

    // ---- ダッシュ演出の減衰 (回 22) ----
    // ダッシュ中は直線 (1 → 0、0.22s)。終わったら速いしっぽ減衰で 0 へ。
    // この値が FOV・傾き・銃・画面の速度線 (hud) を全部 driving する。
    if (this.dashT > 0) this.dashFx = Math.max(0, this.dashT / DASH_TIME);
    else {
      this.dashFx *= Math.pow(0.0001, dt);
      if (this.dashFx < 0.01) this.dashFx = 0;
    }

    // ---- ジャンプ (回 58: コヨーテ + 着地予備入力を足す。高さは従来どおり) ----
    // Space を "押した瞬間" を覚えておき、空中のあいだ BUFFER ぶん保持する。
    // 着地より早く押しても、着地と同時に飛べる ("0.15 秒前の入力が無駄" になるのをなくす)。
    const spaceNow = !!keys['Space'];
    if (spaceNow && !this._spacePrev) this.jumpBufferT = JUMP_BUFFER_TIME;
    this._spacePrev = spaceNow;
    if (this.jumpBufferT > 0) this.jumpBufferT -= dt;

    if ((keys['Space'] || this.jumpBufferT > 0) && (e.onGround || this.coyoteT > 0) && this.alive){
      e.vy = JUMP_V;
      e.onGround = false;
      this.coyoteT = 0;      // 飛んだら猶予は消える (二段ジャンプ防止)
      this.jumpBufferT = 0;
    }

    const wasOnGround = e.onGround;
    const prevVy = e.vy;
    moveEntity(e, colliders, dt, slopes, half);
    // 着地していたらコヨーテを満タンに (端から落ちた後にだけ猶予が残る)
    this.coyoteT = e.onGround ? COYOTE_TIME : Math.max(0, this.coyoteT - dt);

    // ---- 着地の沈み (回 21 → 85): 空中から着地すると視点が沈んで "膝が弾けて" 戻る ----
    // 沈み量は着地時の縦速度に比例 (ジャンプ着地 ~7.6 m/s で 0.08m、
    // 2.6m の上からの落下 ~10.7 m/s で上限 0.10m)。
    // 戻り方は減衰バネ (回 85): 0 へ戻るときに上へ ~12% オーバーシュートして
    // 収まる — "沈んで → 弾けて → 収まる" が 0.4 秒前後で読める。
    // 反動のバネと同じサブステップ積分 (dt ≤ 0.02s で安定、30fps でも同じ動き)。
    if (!wasOnGround && e.onGround && prevVy < -2){
      this.landDip = Math.min(LAND_DIP_MAX, -prevVy * LAND_DIP_PER_VY);
      this.landDipVel = 0;
      // 回 76: 着地の "埃" は沈みと同じ条件で起こる (段差の步き上りは -2 m/s
      // 未満なので埃は出ない)。impact は着地時の縦速度 (正の値)。
      if (this.onLand) this.onLand(-prevVy);
    }
    if (this.landDip !== 0 || this.landDipVel !== 0){
      const dsteps = Math.max(1, Math.ceil(dt / 0.02));
      const dsh = dt / dsteps;
      for (let i = 0; i < dsteps; i++){
        this.landDipVel += (-LAND_DIP_SPRING_K * this.landDip - LAND_DIP_SPRING_C * this.landDipVel) * dsh;
        this.landDip += this.landDipVel * dsh;
      }
      if (Math.abs(this.landDip) < 0.0005 && Math.abs(this.landDipVel) < 0.005){
        this.landDip = 0; this.landDipVel = 0;
      }
    }

    // ---- 足音と視点の揺れ ----
    const hspeed = Math.hypot(e.vel.x, e.vel.z);
    if (e.onGround && hspeed > 0.5 && this.alive){
      this.stepDist += hspeed * dt;
      this.bobT += dt * hspeed * 1.6;
      const stepEvery = run ? 2.6 : 2.0;
      if (this.stepDist > stepEvery){
        this.stepDist = 0;
        audio.sfxStep();
        // 回 76: 足元の土ぼこりの口 (走りの方が強い — 呼び出し側が run を読む)
        if (this.onStep) this.onStep(hspeed, run);
      }
    } else {
      this.bobT += dt * 0.4;
    }

    // ---- 撃つ ----
    this.fireT -= dt;
    if (this.triggerHeld && this.alive && !this.reloading && !this.frozen && this.fireT <= 0){
      if (this.ammo > 0){
        this.ammo--;
        // 間隔 (回 50): ±10% jitter。平均 FIRE_INTERVAL のまま。
        // 回 26: jitter を "熱" に連動させる。連射が続く (熱が高い) ほど
        // jitter が縮んで (最大 -45%) リズムが "揃う"。止まって撃つ 1 発目は
        // 従来どおりの ±10% = 「人による初発」の読み。平均は熱によらず
        // FIRE_INTERVAL (jitter は対称なので期待値は変わらない = DPS 不変)。
        const jit = FIRE_INTERVAL_JITTER * (1 - 0.45 * this.recoilHeat);
        this.fireT = FIRE_INTERVAL * (1 - jit + Math.random() * jit * 2);
        // 反動 (回 9 → 50): 視点が少し上がり (縦) + わずかに横にも kick する。
        // 連射の熱で kick が伸びる (最初の 1 発は基本の kick)。
        // 上限は従来どおり (RECOIL_PITCH_MAX / RECOIL_YAW_MAX) で視点は逃れない。
        const heatK = 1 + RECOIL_HEAT_GAIN * this.recoilHeat;
        const kick = (0.012 + Math.random() * 0.005) * heatK;
        this.recoilHeat = Math.min(1, this.recoilHeat + RECOIL_HEAT_STEP);
        this.recoilPitchVel += kick * RECOIL_IMPULSE;
        this.recoilYawVel += (Math.random() - 0.5) * 0.008 * RECOIL_IMPULSE;
        // 回 26: カメラの横転 kick (銃の gunRollKick とは別物。照準は不変)。
        this.recoilRoll = THREE.MathUtils.clamp(
          this.recoilRoll + (Math.random() - 0.5) * RECOIL_ROLL_KICK,
          -RECOIL_ROLL_MAX, RECOIL_ROLL_MAX);
        this.recoilGun = 1;
        this.gunRollKick = (Math.random() - 0.5) * 0.09;
        this.muzzleFlashT = MUZZLE_FLASH_TIME;
        this.muzzleFlash.visible = true;
        this.muzzleFlash.material.opacity = 0.95;
        this.muzzleFlash.rotation.z = Math.random() * Math.PI;
        // 回 26: 熱高的に少し大きい閃光 (連射 = hotter の読み)。
        const fs = (0.8 + Math.random() * 0.5) * (1 + MUZZLE_HEAT_GROW * this.recoilHeat);
        this.flashBaseScale = fs;
        // 閃光は "小さく付いて広げて溶ける" (回 50): 開始は 0.8×、フェード中に 1.25× へ
        this.muzzleFlash.scale.set(fs * 0.8, fs * 0.8, 1);
        // 回 26: 核の面も同時に点ける (rotation は外側と別々に random)。
        this.muzzleCoreT = MUZZLE_CORE_TIME;
        this.muzzleCore.visible = true;
        this.muzzleCore.material.opacity = 0.9;
        this.muzzleCore.rotation.z = Math.random() * Math.PI;
        this.muzzleCore.scale.set(fs * 0.9, fs * 0.9, 1);
        audio.sfxShoot();
        // レイの始点と方向 (一時ベクトルの使い回し。onFire は同期的に使い切る)
        const origin = this._fireOrigin;
        this.camera.getWorldPosition(origin);
        const dir = this._fireDir;
        this.camera.getWorldDirection(dir);
        // 広がり (走る時など少しずらす)
        const spread = 0.006 + (hspeed > WALK + 0.5 ? 0.012 : 0);
        dir.x += (Math.random()-0.5) * spread;
        dir.y += (Math.random()-0.5) * spread;
        dir.z += (Math.random()-0.5) * spread;
        dir.normalize();
        if (this.onFire) this.onFire(origin, dir);
      } else {
        this.fireT = 0.3;
        // 回 26: 空を引いた時の銃のひきつり (音と表示は従来どおり)。
        this.dryT = 1;
        // 回 50: "予備がある空" と "予備のない弾なし" を音で分ける。
        // 表示 (hud の "空"/"弾なし") は従来どおり、音だけが詰みの状態を伝える。
        const hasReserve = this.reserve > 0;
        if (this.onEmpty) this.onEmpty(hasReserve);
        audio.sfxEmpty(hasReserve);
        // 空なら自動リロード。クリックは 0.12s ずらして乾いた音と重ねない
        // (予備 0 の時は startReload が何もしないので "弾なし" のまま)。
        this.startReload(0.12);
      }
    }

    // ---- リロード ----
    if (this.reloading){
      this.reloadT += dt;
      if (this.reloadT >= RELOAD_TIME){
        const need = MAG_SIZE - this.ammo;
        const take = Math.min(need, this.reserve);
        this.ammo += take;
        this.reserve -= take;
        this.reloading = false;
      }
    }

    // ---- 反動の回復 (回 9 → 50: 減衰バネ) ----
    // "上がる → 戻る → 少し潜って収まる"。ζ=0.5 なので最初の沈みはピークの ~16%
    // (縦 ~0.002 rad: 照準は読める小さな沈み)。RECOIL_PITCH_MIN / _MAX で挟むので
    // 連射でも視点は逃れない。semi-implicit Euler を dt ≤ 0.02s のサブステップで
    // 積分 (30fps でも安定)。recoilGun (銃の kick) は従来どおりの指数減衰。
    this.recoilHeat *= Math.pow(0.02, dt);
    if (this.recoilHeat < 0.01) this.recoilHeat = 0;
    const steps = Math.max(1, Math.ceil(dt / 0.02));
    const sh = dt / steps;
    for (let i = 0; i < steps; i++){
      this.recoilPitchVel += (-RECOIL_SPRING_K * this.recoilPitch - RECOIL_SPRING_C * this.recoilPitchVel) * sh;
      this.recoilPitch += this.recoilPitchVel * sh;
      this.recoilYawVel += (-RECOIL_SPRING_K * this.recoilYaw - RECOIL_SPRING_C * this.recoilYawVel) * sh;
      this.recoilYaw += this.recoilYawVel * sh;
    }
    this.recoilPitch = THREE.MathUtils.clamp(this.recoilPitch, RECOIL_PITCH_MIN, RECOIL_PITCH_MAX);
    this.recoilYaw = THREE.MathUtils.clamp(this.recoilYaw, -RECOIL_YAW_MAX, RECOIL_YAW_MAX);
    this.recoilGun *= Math.pow(0.002, dt);
    // 回 26: カメラの横転 kick と ひきつりの減衰 (~0.1s で 90%)。
    this.recoilRoll *= Math.pow(0.001, dt);
    if (this.recoilRoll > -0.0002 && this.recoilRoll < 0.0002) this.recoilRoll = 0;
    this.dryT *= Math.pow(DRY_TWITCH_DECAY, dt);
    if (this.dryT < 0.002) this.dryT = 0;
    // 閃光は 0.06s でフェード (回 50: 光は星型より先に消す)。
    // PointLight は fk² (半分の時間で半分の光)、面は fk (線形) + スケールが
    // 0.8× → 1.25× に広がる: "付いてはじけて溶ける" 一瞬の明かりとして読ませる。
    // 面の peak 輝度 (橙 ×3.0 × opacity 0.95 = ~1.32) は従来どおり bloom 閾値 0.82 を超える。
    this.muzzleFlashT -= dt;
    const fk = Math.max(0, this.muzzleFlashT / MUZZLE_FLASH_TIME);
    // 回 26: 光に tiny な flicker を足す (±14%)。0.06s = 3〜4 フレームのあいだ
    // だけなので "ちらつき" ではなく "燃える感じ"。fk=0 では必ず 0。
    this.muzzleLight.intensity = 16 * fk * fk * (0.86 + 0.28 * Math.random());
    this.muzzleFlash.material.opacity = 0.95 * fk;
    const fs = this.flashBaseScale * (0.8 + 0.45 * (1 - fk));
    this.muzzleFlash.scale.set(fs, fs, 1);
    if (this.muzzleFlashT <= 0) this.muzzleFlash.visible = false;
    // 回 26: 核は外側より速く (0.035s)・小さく (0.9× → 0.55×) 消える。
    // 「核が先に消えて星が溶ける」の 2 段。opacity は fk (線形) で外側と同じ写法。
    this.muzzleCoreT -= dt;
    const ck = Math.max(0, this.muzzleCoreT / MUZZLE_CORE_TIME);
    this.muzzleCore.material.opacity = 0.9 * ck;
    const cs = this.flashBaseScale * (0.9 - 0.35 * (1 - ck));
    this.muzzleCore.scale.set(cs, cs, 1);
    if (this.muzzleCoreT <= 0) this.muzzleCore.visible = false;

    // ---- カメラ ----
    // 回 93 (N04): 足もとの高さ camY を 計算する (CAM_Y_GROUND_K のコメント)。
    //   空中 or 差が 2 m を超える (teleport) → 即座に 合わせる。
    //   それ以外 (onGround の 歩行/段差の步き上) → なめらかに 追う。
    //   段差の 步き上は ここで "1 フレームの 0.5 m" が ~0.3s の 上昇になる。
    const camDy = e.pos.y - this.camY;
    if (!e.onGround || Math.abs(camDy) > CAM_Y_SNAP_DY){
      this.camY = e.pos.y;
    } else {
      this.camY += camDy * (1 - Math.pow(CAM_Y_GROUND_K, dt));
      if (Math.abs(e.pos.y - this.camY) < 0.0005) this.camY = e.pos.y;
    }
    // 歩きの揺れ (回 1 から。回 21 で走る時の振幅を 1.2 倍に): 縦 8 の字 + 転がし。
    // bobAmp は "動いている量" (speed に比例) × 走っている時の倍率。
    // 回 85: 縦の bob に "落ちる方が速い" 形を足す (BOB_SHAPED_AMP のコメント)。
    //   peak は従来とほぼ同じ (~0.030m) なので "揺れの大きさ" は変えない。
    const bobAmp = Math.min(1, hspeed / WALK) * (run && e.onGround ? 1.2 : 1);
    const bobY = e.onGround ? (Math.sin(this.bobT * 2) - BOB_SHAPE_HARMONIC * Math.sin(this.bobT * 4)) * BOB_SHAPED_AMP * bobAmp : 0;
    const bobX = e.onGround ? Math.cos(this.bobT) * 0.02 * bobAmp : 0;
    const camRoll = e.onGround ? Math.sin(this.bobT) * 0.008 * bobAmp : 0;
    // ダッシュの傾き (回 22): dashDir の "視点の右" 方向の横成分に比例して寄せる。
    // 真正面 (横成分 0) なら傾かない。右 D ダッシュで rotation.z が負 = 右に寄る。
    let dashRoll = 0;
    if (this.dashT > 0){
      const rightX = Math.cos(this.yaw), rightZ = -Math.sin(this.yaw);
      const lateral = this.dashDir.x * rightX + this.dashDir.z * rightZ;
      dashRoll = -lateral * DASH_ROLL * this.dashFx;
    }
    // 視点の 高さ: 立ち EYE (1.6) → しゃがみ CROUCH_EYE (0.95) を crouchK で
    // なめらかに 下げる (回 17 / N11)。段差の 步き上 (camY) とは 別々の 追従で
    // 干渉しない (crouchK は 時間ベース、camY は 足もとベース)。
    const eyeY = EYE - (EYE - CROUCH_EYE) * this.crouchK;
    this.camera.position.set(
      e.pos.x + bobX * 0.4,
      this.camY + eyeY + bobY - this.landDip - (this.alive ? 0 : 0.9), // 死んだら視点が下がる
      e.pos.z
    );
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw + this.recoilYaw;
    this.camera.rotation.x = this.pitch + this.recoilPitch;
    // 歩くと少し転がる (回 21) + ダッシュで寄る (回 22) + 撃った時の kick (回 26)
    this.camera.rotation.z = camRoll + dashRoll + this.recoilRoll;

    // ---- 視野 (回 21 → 22 → 85): 速さに比例して広がる / ダッシュ中 +10° (速く着く) ----
    // 回 85: "走るか否か" の 2 値をやめ、実際の横速度から連続の目標を作る。
    //   speedK = (hspeed - WALK) / (RUN - WALK) を 0..1 に clamp:
    //   歩き (4.2) → 0° / 走り (6.4) → 満杯 +6°。視野は "フラグ" ではなく
    //   "運動量" を読む — 速さが変わるなら視野もそのぶん変わる (将来の
    //   速度変化にもそのまま追従する)。空中は横速度が保たれるので跳びの視野も保たれる。
    //   ダッシュは従来どおり +10° の上書き (突き抜けの演出)。
    // lerp は 1-pow(0.00001, dt) (~0.3s で 97% 着く): "突然広がらない" ような速度。
    // 差分が 0.02° 未満になったら正確に着地させて、毎フレームの
    // updateProjectionMatrix を止める (無変更時のコストゼロ)。
    const dashing = this.dashT > 0;
    const speedK = this.alive ? THREE.MathUtils.clamp((hspeed - WALK) / (RUN - WALK), 0, 1) : 0;
    const fovTarget = dashing ? BASE_FOV + DASH_FOV_BONUS : BASE_FOV + RUN_FOV_BONUS * speedK;
    if (this.fov !== fovTarget){
      // ダッシュ中は "突き抜け" を読むので速く着く (pow(1e-7, dt) ≈ 0.1s で 97%)。
      // 普段は回 21 の走る FOV の速さ (pow(0.00001, dt) ≈ 0.3s) のまま。
      const k = dashing ? 1 - Math.pow(1e-7, dt) : 1 - Math.pow(0.00001, dt);
      this.fov += (fovTarget - this.fov) * k;
      if (Math.abs(this.fov - fovTarget) < 0.02) this.fov = fovTarget;
      this.camera.fov = this.fov;
      this.camera.updateProjectionMatrix();
    }

    // ---- 銃の揺れ (回 10): 歩いた揺れ + 視点の遅れ + 反動で後ろに + リロードで下がって戻る ----
    // 視点の遅れ: マウスの動きを少し遅れて追う (銃が "重い" 読みになる)
    const targetSway = this._swayTarget.set(
      THREE.MathUtils.clamp(-this.lookDX * 0.0006, -0.03, 0.03),
      THREE.MathUtils.clamp(this.lookDY * 0.0006, -0.03, 0.03),
    );
    this.gunSway.lerp(targetSway, 1 - Math.pow(0.0001, dt));
    this.lookDX *= Math.pow(0.0001, dt);
    this.lookDY *= Math.pow(0.0001, dt);
    // 歩いた揺れ: 視点の揺れ (bobT) と同期しつつ位相をずらす (銃が体より少し遅れて振れる)。
    // 横 8 の字 + 縦 + 転がし (roll) + 向き (yaw)。走る時は振幅を少し上げる。
    const walkK = (e.onGround && this.alive) ? Math.min(1, hspeed / WALK) : 0;
    const runK = (run && walkK > 0.1) ? 1.25 : 1;
    const walkX = Math.sin(this.bobT) * 0.012 * walkK * runK;
    const walkY = -Math.cos(this.bobT * 2) * 0.009 * walkK * runK;
    const walkRoll = Math.sin(this.bobT) * 0.02 * walkK * runK;
    const walkYaw = Math.cos(this.bobT) * 0.012 * walkK * runK;
    // 前後の 揺れ (回 81): 横・縦・転がし・向き に 加えて 前後も 8 の 字に。
    //   縦 (bobT*2) と 位相を ずらすので "上下に 揺れながら 体へ 寄り進む" 読み。
    const walkZ = -Math.cos(this.bobT) * 0.005 * walkK * runK;
    // リロード: "下がって戻る" を sin で 0→1→0 (1.5s)。下 (y-) + 後ろ (z+) + 銃口が下を向く + 横に傾く。
    // sin の両端が 0 なので、リロード開始前と終了後は必ず base の位置に戻る。
    const rt = this.reloading ? Math.min(1, this.reloadT / RELOAD_TIME) : 0;
    const dip = Math.sin(rt * Math.PI);
    // ダッシュ (回 22): 銃が少し後ろに流れて銃口が上がる ("飛び出される" 読み)。
    // dashFx は 0.22s で 0 になるので、終了後は必ず base に戻る。
    const dashK = this.dashFx;
    // 回 62 (I20 2 周目): 銃の橙の帯がダッシュ中に "チャージ" する。
    // emissiveIntensity 2.4 → 最大 4.6 (linear 輝度 1.11 → 2.13、bloom 閾値 0.82 を
    // 超えたままさらに強く = "銃が勢いを受ける" 読み)。dashFx が 0 になれば
    // 必ず 2.4 に戻るので、ダッシュ後の見た目は従来どおり。
    this.gunAccentMat.emissiveIntensity = 2.4 + dashK * 2.2;
    // 呼吸 (回 51): 止まっていて撃っていない・リロードしていない・ダッシュしていない時だけ。
    // 振幅は 3〜5 mm で "生きている" 読み。動くと idleK が抜けて必ず base へ戻る。
    const idleTarget = (walkK === 0 && !this.reloading && this.dashFx < 0.01 && this.alive) ? 1 : 0;
    this.idleK += (idleTarget - this.idleK) * (1 - Math.pow(0.02, dt));
    // 走る抱え姿势 (回 81): 走っている間だけ 銃を 少し 内に 傾け・体へ 寄せる。
    //   runPose は ~0.25s で 入り抜けるので 走りはじめ・終わりに 跳ねない。
    //   walkK と 同時に 0 になるので 停止後は 必ず base へ 戻る。
    const runPoseTarget = (run && walkK > 0.1 && this.alive) ? 1 : 0;
    this.runPose += (runPoseTarget - this.runPose) * (1 - Math.pow(0.02, dt));
    // 弾倉が "座る" 音の 銃の 応え (回 81): 入れ終わり (rt 0.80) の 前後 0.07 に
    //   三角の spike。銃が 少し 前に・銃口が 少し 下。spike の 両端は 0 なので
    //   リロードの 前後は 必ず base 姿勢 (rt=0 と rt=1 の 両方で 0 になる)。
    const seat = Math.max(0, 1 - Math.abs(rt - 0.80) / 0.07);
    this.breathT += dt;
    const brY = Math.sin(this.breathT * 2.1) * 0.0035 * this.idleK;
    const brX = Math.sin(this.breathT * 1.05) * 0.0025 * this.idleK;
    const brRoll = Math.sin(this.breathT * 1.05) * 0.005 * this.idleK;
    const brPitch = Math.sin(this.breathT * 2.1 + 1.3) * 0.004 * this.idleK;
    // 弾倉の "抜けて → 入る" (回 51): リロード 1.5s のうち
    //   0.18〜0.48: 抜ける (下 0.45m + 前 0.06m + 回転 1.1 rad、下に落ちる加速読み)
    //   0.48〜0.55: 見えない ("抜けた後" の間)
    //   0.55〜0.80: 入る (下から base へ、回転も戻る)
    //   0.80〜1.00: base のまま (銃の dip が戻るのと重なる)
    // 両端で必ず base 姿勢になるので、リロード前後は従来どおりの銃。
    if (this.reloading){
      if (rt < 0.48){
        const t1 = THREE.MathUtils.clamp((rt - 0.18) / 0.30, 0, 1);
        this.mag.visible = true;
        this.mag.position.set(this.magBase.x, this.magBase.y - 0.45 * t1, this.magBase.z + 0.06 * t1);
        this.mag.rotation.x = this.magBaseRot + 1.1 * t1;
      } else if (rt < 0.55){
        this.mag.visible = false;
      } else {
        const t2 = THREE.MathUtils.clamp((rt - 0.55) / 0.25, 0, 1);
        const k = 1 - t2;
        this.mag.visible = true;
        this.mag.position.set(this.magBase.x, this.magBase.y - 0.45 * k, this.magBase.z + 0.06 * k);
        this.mag.rotation.x = this.magBaseRot + 1.1 * k;
      }
    } else {
      this.mag.visible = true;
      this.mag.position.copy(this.magBase);
      this.mag.rotation.x = this.magBaseRot;
    }
    this.gun.position.set(
      this.gunBase.x + this.gunSway.x + walkX + brX,
      this.gunBase.y + this.gunSway.y + walkY - dip * 0.15 - this.landDip * 0.5 - dashK * 0.02 - this.runPose * 0.015 + brY,
      this.gunBase.z + this.recoilGun * 0.10 + dip * 0.09 + dashK * 0.06 + this.dryT * 0.025 + walkZ - seat * 0.02 + this.runPose * 0.02
    );
    this.gun.rotation.set(
      this.recoilGun * 0.16 - dip * 0.9 + dashK * 0.10 + brPitch + this.dryT * 0.09 - seat * 0.05 + this.runPose * 0.04,
      this.gunSway.x * 2 + walkYaw + this.gunRollKick * this.recoilGun * 0.6,
      this.gunSway.y * 2 + walkRoll + dip * 0.45 + this.gunRollKick * this.recoilGun + this.runPose * 0.05 + brRoll
    );
  }
}
