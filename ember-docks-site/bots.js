// bots.js — 箱と球のオリジナルロボット (頭・胴・腕・脚 / 赤橙の光る目)
import * as THREE from 'three';
import { makeEntity, moveEntity, slowFactorAt } from './physics.js';
import { glowColor } from './textures.js';
import { buildBotModel, EYE_GLOW } from './botmodel.js';
import * as audio from './audio.js';

// _shoot の銃口位置用の一時ベクトル (撃つごとの生成を避ける。回 15 の方針)
const _muzzleTmp = new THREE.Vector3();
// _shoot の一時ベクトル/行列 (回 83 / I14): 撃つごとの clone をやめる。
// effects (spark / tracer / smoke) は同期的に読み切る使い回しで、
// raycaster.set も方向を copy するので安全 (Raycaster.set の source で確認)。
const _shootTarget = new THREE.Vector3();
const _shootDir = new THREE.Vector3();
const _shootToP = new THREE.Vector3();
const _shootEnd = new THREE.Vector3();
const _shootNormal = new THREE.Vector3();
const _shootNeg = new THREE.Vector3();
const _shootIM = new THREE.Matrix4();
// 挟み地点用の一時ベクトル (毎フレームの生成を避ける。回 41)
const _flankTarget = new THREE.Vector3();
// 挟み側の障害物検査用の一時ベクトル (回 57 / I39 2 周目。割当ごとの生成を避ける)
const _rayStart = new THREE.Vector3();
const _rayDir = new THREE.Vector3();
// 着地火花用の一時ベクトル (回 52 / I10 2 周目)。spark は position を同期的に読むので使い回し安全
const _landTmp = new THREE.Vector3();
// 上り口経由の一時ベクトル (回 88 / G24 2 周目)。target は 同じフレームで 読み切られるので使い回し安全
const _climbTmp = new THREE.Vector3();
const _upTmp = new THREE.Vector3(0, 1, 0);

const BOT_HP = 100;
const PATROL_SPEED = 2.6;
const CHASE_SPEED = 3.8;
const SIGHT_RANGE = 42;
const FIRE_RANGE = 34;
const SHOT_DAMAGE = 9;
// ---- ラウンド難易度 (回 26 / I24、回 66 で 2 周目) ----
// ラウンドが進むとボットの反応が速くなり、当たる率が上がる。
// ラウンド 1 は "初めての人でも勝てる" 強さ: 視認後の反応が遅く、弾の広がりが高く、
// 撃つ間隔が長く、敵に向きを変えるのが遅く、予測照準はほぼなし。
// f は 0 (ラウンド 1) → 1 (ラウンド 5) で上がる。5 ラウンドで上限 (先に 5 勝で
// ゲームが終わるので、ラウンド 6 以降はラウンド 5 と同じ強さ)。
// 動かすのは "反応と当たる率" だけ。体力・ダメージ・視認距離・FIRE_RANGE・移動速度は不変。
//
// 2 周目 (回 66) で足したもの (1 周目より一段ずつ良い方へ):
//   - 狙いの収束 (aimFloor / aimTau): 視認を "維持している間" だけ弾の広がりが
//     収束値まで下がる。視認を失うと aimT が 0 へ戻る (update でリセット)。
//     "のぞくのは安全、見つかり続けるのは危険" が読める決まりになる。
//     ラウンド 1 は収束値 0.80 (ほぼ収束しない = 初心者が逃げる余地)、
//     ラウンド 5 は 0.45 (見つかり続けたら危険)。
//   - 追尾 (track): 動くプレイヤーに対して后面的ラウンドほど spread が縮む
//     (ボットが "動きを追う")。hitscan なので "先読みしてねらう" は
//     現在位置との判定ズレになるため、当たる率側で表現する。
//     ラウンド 1 は追尾なし (走っていても従来どおり守られる)、
//     ラウンド 5 は走っても守れない。
//   - ラウンド 1 は 1 周目より一段やさしく (react 1.0 / spread 0.090 /
//     firstShot 3.0s / 間隔 1.05-2.0s / turn 5 / 収束下限 0.85 / 追尾なし)、
//     ラウンド 5 は一段強く (react 0.22 / spread 0.032 × 収束 ≥0.45 /
//     追尾 0.55 / 間隔 0.55-0.9s / turn 12)。
const DIFF_MAX_ROUND = 5;
export function diffParams(round){
  const f = Math.min(1, Math.max(0, (Math.round(round || 1) - 1) / (DIFF_MAX_ROUND - 1)));
  return {
    f,
    fireMin: 1.05 - 0.50 * f,  // 撃つ間隔の下限: 1.05s → 0.55s (1 周目は 1.0 → 0.55)
    fireMax: 2.00 - 1.10 * f,  // 撃つ間隔の上限: 2.00s → 0.90s (1 周目は 1.9 → 0.90)
    spread: 0.090 - 0.058 * f, // 弾の広がり: 0.090 → 0.032 (1 周目は 0.075 → 0.030。
                               //   ラウンド 1 はさらに広げ、ラウンド 5 は収束で締める)
    react: 1.00 - 0.78 * f,    // 視認を初めて得てから撃つまでの反応時間: 1.0s → 0.22s
    firstShot: 3.0 - 2.2 * f,  // ラウンド開始から最初の撃ちまでの遅れ: 3.0s → 0.8s
    turn: 5 + 7 * f,           // 戦闘中 (見えていて隠れていない) の敵への転換速度: 5 → 12
    aimFloor: 0.85 - 0.40 * f, // 狙い収束の下限: 0.85 → 0.45 (広がりが何倍まで締まるか)
    aimTau: 2.6 - 1.6 * f,     // 収束の時定数 (秒): 2.6s → 1.0s (どれだけ速く締まるか)
    track: 0.55 * f,           // 追尾: 動くプレイヤーへの spread 縮小量 0 → 0.55
                               //   (プレイヤー速度 8 m/s で spread × (1 - track))
  };
}
// 狙い収束の係数 (1 = 構えていない、aimFloor = 完全に収束)。純関数なので node で検査できる。
// aimT (視認を維持している秒数) が長いほど係数は 1 → aimFloor へ減衰する。
export function aimSettleFactor(diff, aimT){
  const t = Math.max(0, aimT || 0);
  return diff.aimFloor + (1 - diff.aimFloor) * Math.exp(-t / diff.aimTau);
}
const FLASH_PEAK = 4.0;  // 被弾フラッシュのピーク (赤橙の linear 輝度 0.235 × 4.0 = 0.94 > 0.82)
const FLASH_TIME = 0.28; // フラッシュが消える時間 (秒)。連射 (0.115s/発) では重なるが "当たっている間光る" になる
// ---- 回 52 / I10 2 周目: 致命撃のフラッシュは明るく長引かせる ----
// 崩れとはじめから "光ってから崩れる" が一続きに読める。赤橙 0.235 × 5.6 = 1.31 > 0.82
const FLASH_PEAK_KILL = 5.6;
const FLASH_TIME_KILL = 0.55;
// 被弾のひるみ: 当たった時、体が少し後方に跳ねる (回 52)。致命撃は崩れアニメが担う
const FLINCH_TIME = 0.16;  // 秒: ひるみが消える時間
const FLINCH_PITCH = 0.09; // rad (~5°): 視界を乱れない小さな角度
// 死亡時のノックバック滑り: 弾の進行方向へ体が少し滑る (回 52)。見た目のみ
const DEATH_SLIDE = 0.42;  // m:滑る距離 (ease-out で 0.5s かけて)
const COVER_SPEED = 4.4;   // 遮蔽物へ走る速さ
const COVER_TIME = 3.2;    // 撃たれた後に隠れる秒数 (+ランダム)
// ---- 回 18 (N12): ボットも "リロードする" — バースト + 陰から 覗く ----
// ボットには 弾数の カウントが 無いが、"バーストを 撃ったら 1.5 秒
// リロード (プレイヤーと 同じ 長さ)" を 持つ。リロードの 時に プレイヤーに
// 見えていたら 近くの 遮蔽物の 陰へ 走る (撃たれた時と 同じ 道)。陰では
// 時々 陰から 少し 出て (PEEK_DIST) 撃ち、また 戻る ("陰から 少し 出て 撃ち、
// また 戻る")。遮蔽物の 一覧は マップの データ (world.cover) から 読む。
const BOT_RELOAD_TIME = 1.5;  // 秒: プレイヤーの RELOAD_TIME と 同じ (遊びの 決まり)
const BURST_MIN = 5;          // 1 バーストの 撃つ 数の 下限
const BURST_MAX = 8;          // 1 バーストの 撃つ 数の 上限
const COVER_HIDE_MIN = 4.0;   // 秒: 陰に 着いてから 隠れる 時間の 下限
const COVER_HIDE_VAR = 2.5;   // 秒: 隠れる 時間の ランダム 加算
const PEEK_DIST = 1.4;        // m: 陰から 覗く時に 出る 距離 (少し だけ)
const PEEK_TIME_MIN = 1.0;    // 秒: 覗いている 時間の 下限
const PEEK_TIME_VAR = 0.5;    // 秒: 覗く 時間の ランダム 加算
const PEEK_FIRST_MIN = 1.0;   // 秒: 陰に 着いてから 最初の 覗きまで
const PEEK_FIRST_VAR = 1.2;   // 秒: 最初の 覗き までの ランダム 加算
const PEEK_GAP_MIN = 2.0;     // 秒: 覗きと 覗きの 間隔の 下限
const PEEK_GAP_VAR = 1.5;     // 秒: 間隔の ランダム 加算
const COVER_GIVEUP = 4.0;     // 秒: 遮蔽物が 見つからなかったら 諦める 時間 (回 18)
const FOV_COS = Math.cos(75 * Math.PI / 180); // 視野 ±75° (背後は反応しない)

// ---- 連携 (回 41 / I39): 2 体で挟み + 撃つ音へ向かう ----
// "誰が戦っているか" と "どこで音がしたか" はボット個別でなく
// 共有の状態 (createSquad) が持つ。ボットの update はその状態を読み、
// 命令された側 (挟みをする側) が自分の移動で実現する。
const HEAR_RADIUS = 40;    // 撃つ音が聞こえる範囲 (m)。マップ (70m) の大半をカバー
const HEAR_TIME = 8;       // 音を聞いてから "向かう" 間隔 (秒)。新しい音で上書きされる
const FLANK_RANGE = 30;    // 挟みの相方として探せる距離 (m)
const FLANK_TIME = 12;     // 挟み作戦の制限時間 (秒)。到达/視認/死亡で早く終わる
const FLANK_DIST = 7;      // 挟み地点とプレイヤーの距離 (m)
const FLANK_DELAY = 0.6;   // 接触から挟み割当までの遅れ (秒)。"即座に散る" ではなく "連携" の読み
const FLANK_FACE = 14;     // 挟み中にプレイヤーへ向きを直す距離 (m)。"見つけにいく" の読み
const ENGAGE_GRACE = 3;    // 接触者が視認を失ってから接触解除までの猶予 (秒)
// ---- 回 57 / I39 2 周目: "本当に左右から" 挟むための 3 つの值 ----
const STUCK_MOVE_FRAC = 0.3;   // 実際の移動が期待 (speed*dt) の 30% 未満を "動けていない" と数える
const FLANK_STUCK_TIME = 1.2;  // 秒: 挟みボットがこれだけ動けなかったら 反対側へ 1 回切り替える
const HEAR_STUCK_TIME = 2.0;   // 秒: 音を追いかけてこれだけ動けなかったら その音を諦める
// ---- 汎用の回り込み (回 88 / G24 2 周目 / M13): どのモードでも 詰まったら 逃げる ----
// 上の 2 つは "挟み" と "音の追従" だけの 対処だった。巡回や 遮蔽物へ 走る時に
// 壁に 押しつけられる 経路が どのマップにでも ありうる (node の 60 秒検査で
// 実測: 港/遺跡/公園 で 詰まりが 出た)。そこで "動けていない" が 全モードで
// STUCK_ESCAPE_TIME 続いたら、マップの データ (colliders / rayTargets / half)から
// 空いている 方向を 1 つ 選んで DETOUR_TIME だけ 那里へ 歩く。
// これで "5 秒以上 同じ所に 引っかかる" を どのマップでも 防げる。
const STUCK_ESCAPE_TIME = 1.5; // 秒: 全モード共通の 発動しきい値
const DETOUR_TIME = 1.8;       // 秒: 回り込みを 歩く 時間 (着いたら 早く 抜ける)
const DETOUR_DIST = 6;         // m: 回り込み先の 距離

let raycaster = null;

export class Bot {
  constructor(index, x, z, waypoints){
    this.index = index;
    // 表示名 (回 32 / I30): "どのボットに倒されたか" の roundEnd の理由に使う。
    // HUD の "敵ロボット N" と同じ呼び方で、識別しやすくする。
    this.label = '敵ロボット #' + (index + 1);
    this.entity = makeEntity(x, z, 0.45, 1.8);
    this.waypoints = waypoints;
    this.wpIndex = 0;
    this.hp = BOT_HP;
    this.alive = true;
    this.deadT = 0;
    this.yaw = Math.random() * Math.PI * 2;
    this.diff = diffParams(1); // ラウンド難易度 (回 26)。reset(x, z, round) で更新される
    this.fireT = this.diff.firstShot + Math.random() * 0.8;
    this.reactT = 0;           // 視認後の反応タイマー (>0 のあいだ撃たない)
    this.aimT = 0;             // 視認を維持している秒数 (狙い収束。回 66 / I24 2 周目)
    this.lastSees = false;     // 前のフレームで視認していたか (反応の検出用)
    this.flashT = 0;
    this.flashPeak = 0;        // 現在のフラッシュのピーク (回 52: 致命撃は明るい)
    this.flashMax = 0;         // 現在のフラッシュの長さ (回 52: 致命撃は長い)
    this.flinchT = 0;          // 被弾ひるみの残り時間 (回 52 / I10)
    this._fallSlide = null;    // 死亡ノックバックの滑り {x, z} (回 52 / I10)
    this._landed = false;      // 着地火花を出したか (回 52 / I10)
    this.walkT = Math.random() * 10;
    this.idleT = 0;             // 胸のライトの "呼吸" の時刻 (回 35。update で進める)
    this.lastSeenPlayer = null; // Vector3 | null
    this.seeTimer = 0;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 0;
    this.threatPos = null;      // 撃った相手の位置 (Vector3 | null)
    this.pendingCover = false; // 次の update で遮蔽物を探す
    this.coverPos = null;      // 走っている遮蔽物の地点
    this.coverT = 0;
    // ---- 回 18 (N12): 陰での 生活 (着いて 隠れる → 覗く → 戻る) と リロード ----
    this._coverSettled = false; // 陰に 着いて "定着" したか (着いた時に 隠れる時間を 決める)
    this.burstShots = 0;        // 今のバーストで 撃った 数
    this.burstSize = BURST_MIN + Math.floor(Math.random() * (BURST_MAX - BURST_MIN + 1));
    this.reloadT = 0;           // リロードの 残り時間 (>0 のあいだ 撃たない)
    this.peekT = 0;             // 覗いている 残り時間 (>0 なら 陰から 出ている)
    this.peekIn = 0;            // 次の 覗きまで の カウントダウン (陰に 着いている時)
    this.peekPoint = null;      // 覗く時に 出る 地点 (Vector3 | null)
    this._coverSeekT = 0;       // 遮蔽物探しを 始めてからの 秒数 (回 18)
    this._coverNextT = 0;       // 次の 探し (再挑戦) までの 秒数 (回 18)
    this.fallDir = null;       // 倒れる方向 (撃たれた弾の進行方向)
    this._fallYaw = null;      // 倒れる時の向きの補間用
    this._aiming = false;      // 戦闘中 (右手の銃が前を向く。update で設定)
    this._squad = null;        // 連携の共有状態 (createSquad。update で設定。無ければ単独行動)
    this._heardId = 0;         // 追いかけていますます音の ID (squad.heardId と比べる。回 41)
    this._flankFacing = false; // 挟み中にプレイヤーへ向いているか (このフレーム)
    // ---- 詰まり検査 (回 57 / I39 2 周目) ----
    this._stuckT = 0;          // "動けていない" が続いた秒数
    this._mstuckMode = 0;      // 0=通常 1=挟み中 2=音を追いかけ中 (このフレームの移動モード)
    this._mstartX = 0;         // このフレームの移動開始位置 (moveEntity の前)
    this._mstartZ = 0;
    this._detourT = 0;         // 回り込みの 残り時間 (回 88)
    this._detourTarget = null; // 回り込み先の 地点 (Vector3 | null)
    // ---- via -commit (回 93): 上り口へ 着いたら 頂上へ 固める ----
    this._viaCommit = false;   // 上り口 (via) に 着いて "頂上へ 直行" を 決めたか
    this._viaCommitT = 0;      // commit 後の 経緯 (秒)。10 秒で 諦める
    // トレイサー色 (赤橙 ×4.5 = opacity 0.9 込みで linear 輝度 0.95 > 閾値 0.82。回 8)。
    // 撃つごとに glowColor() で new THREE.Color を作っていたので、1 回だけ作って使い回す (回 15)。
    this._tracerColor = glowColor('redorange', 4.5);
    this._build();
  }

  _build(){
    // 外見の組み立ては botmodel.js に 切り出した (回 55 / I37 コード整理)。
    // ここでは 返った parts を Bot の field に 移すだけ (動きは 従来と同一)。
    const M = buildBotModel(this);
    this.group = M.group;
    this.torsoMesh = M.torsoMesh;
    this.bodyMat = M.bodyMat;
    this.darkMat = M.darkMat;
    this.eyeMat = M.eyeMat;
    this.chestMat = M.chestMat;
    this.legL = M.legL; this.kneeL = M.kneeL;
    this.legR = M.legR; this.kneeR = M.kneeR;
    this.armL = M.armL; this.elbowL = M.elbowL;
    this.armR = M.armR; this.elbowR = M.elbowR;
    this.muzzle = M.muzzle;
  }

  get position(){ return this.entity.pos; }

  eyePos(out){
    return out.set(this.entity.pos.x, this.entity.pos.y + 1.66, this.entity.pos.z);
  }

  reset(x, z, round){
    this.entity.pos.set(x, 0, z);
    this.entity.vel.set(0, 0, 0);
    this.entity.vy = 0;
    this.hp = BOT_HP;
    this.alive = true;
    this.deadT = 0;
    this.yaw = Math.random() * Math.PI * 2;
    // ラウンド難易度 (回 26 / I24): flow.js がラウンド数を渡す。引数なし = ラウンド 1 (最弱)
    this.diff = diffParams(round || 1);
    this.fireT = this.diff.firstShot + Math.random() * 0.8;
    this.reactT = 0;
    this.aimT = 0;             // 狙い収束もラウンドごとに戻す (回 66)
    this.lastSees = false;
    this.flashT = 0;
    this.flashPeak = 0;
    this.flashMax = 0;
    this.flinchT = 0;
    this._fallSlide = null;
    this._landed = false;
    this.lastSeenPlayer = null;
    this.seeTimer = 0;
    this.threatPos = null;
    this.pendingCover = false;
    this.coverPos = null;
    this.coverT = 0;
    this._coverSettled = false; // 回 18: 陰での 生活も ラウンドごとに 戻す
    this.burstShots = 0;
    this.burstSize = BURST_MIN + Math.floor(Math.random() * (BURST_MAX - BURST_MIN + 1));
    this.reloadT = 0;
    this.peekT = 0;
    this.peekIn = 0;
    this.peekPoint = null;
    this._coverSeekT = 0;
    this._coverNextT = 0;
    this.fallDir = null;
    this._fallYaw = null;
    this._aiming = false;
    this._heardId = 0;         // 連携 (回 41): 前のラウンドの音の記憶を消す
    this._flankFacing = false;
    this._stuckT = 0;          // 回 57: 詰まり検査もラウンドごとに戻す
    this._mstuckMode = 0;
    this._detourT = 0;         // 回 88: 回り込みもラウンドごとに戻す
    this._detourTarget = null;
    this._viaCommit = false;   // 回 93: via-commit もラウンドごとに戻す
    this._viaCommitT = 0;
    this.group.rotation.set(0, this.yaw, 0);
    this.group.position.copy(this.entity.pos);
    this.group.visible = true;
    this.eyeMat.emissiveIntensity = EYE_GLOW;
    this.chestMat.emissiveIntensity = 2.2;
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
    this.kneeL.rotation.x = 0;  // 回 35: 膝・肘もラウンドごとに戻す
    this.kneeR.rotation.x = 0;
    this.armL.rotation.x = 0;
    this.armR.rotation.x = 0;
    this.elbowL.rotation.x = 0;
    this.elbowR.rotation.x = 0;
    this.armL.rotation.z = 0;
    this.armR.rotation.z = 0;
    this.group.rotation.z = 0;  // 歩き振れ (回 35) も戻す
    this.idleT = 0;
    this.bodyMat.emissiveIntensity = 0; // 色は _build で設定済み (回 15)。強度 0 = 光らない
    this.darkMat.emissiveIntensity = 0; // 同上 (回 52 / I10)
  }

  takeDamage(amount, fromDir, fromPos, shooterYaw){
    if (!this.alive) return false;
    this.hp -= amount;
    // 被弾フラッシュ (回 52 の 2 周目): 赤橙に光って bloom 閾値を超えるピークから減衰。
    // 致命撃はより明るく長引かせる (FLASH_PEAK_KILL / FLASH_TIME_KILL) —
    // "光ってから崩れる" が一続きに読める。色は _build で設定済みなので強度だけ動かす
    const died = this.hp <= 0;
    this.flashPeak = died ? FLASH_PEAK_KILL : FLASH_PEAK;
    this.flashMax = died ? FLASH_TIME_KILL : FLASH_TIME;
    this.flashT = this.flashMax;
    this.bodyMat.emissiveIntensity = this.flashPeak;
    this.darkMat.emissiveIntensity = this.flashPeak * 0.55; // 暗い部分は少し弱く (全体が "赤橙に光る")
    // 被弾のひるみ (回 52): 体が少し後方に跳ねる (rotation.x は update の生存パスが書く)。
    // 致命撃は次のフレームから崩れアニメが rotation.x を書くので、ひるみは競合しない
    this.flinchT = FLINCH_TIME;
    if (this.hp <= 0){
      this.hp = 0;
      this.alive = false;
      this.deadT = 0;
      // 倒れた方向
      this.fallDir = fromDir ? Math.atan2(fromDir.x, fromDir.z) : this.yaw;
      // ノックバックの滑り (回 52): 弾の進行方向へ少しずれる (見た目のみ。
      // entity.pos は動かないので衝突・視認・死亡時の位置は不変)
      if (fromDir){
        const l = Math.hypot(fromDir.x, fromDir.z) || 1;
        this._fallSlide = { x: fromDir.x / l * DEATH_SLIDE, z: fromDir.z / l * DEATH_SLIDE };
      } else {
        this._fallSlide = { x: 0, z: 0 };
      }
      this._landed = false;
      // 倒れる音も距離で音量が下がり (回 20)、撃った人の向き (shooterYaw) が
      // わかれば方角でも回る (2 周目)。撃った位置が分からなければ従来音量・中央。
      if (fromPos){
        const ddx = this.entity.pos.x - fromPos.x;
        const ddz = this.entity.pos.z - fromPos.z;
        audio.sfxBotDown(Math.hypot(ddx, ddz),
          typeof shooterYaw === 'number' ? audio.panFrom(ddx, ddz, shooterYaw) : 0);
      } else {
        audio.sfxBotDown(0);
      }
      return true; // 死亡
    }
    // 生き延びた → 撃った方へ向きを直して、遮蔽物を探す (world は次の update で使う)
    this.threatPos = fromPos
      ? fromPos.clone()
      : this.entity.pos.clone().addScaledVector(fromDir || new THREE.Vector3(0, 0, 1), -25);
    this.pendingCover = true;
    this._coverSeekT = 0; // 回 18: 探しの 時計を リセット
    this._coverNextT = 0;
    const dx = this.threatPos.x - this.entity.pos.x;
    const dz = this.threatPos.z - this.entity.pos.z;
    if (dx * dx + dz * dz > 0.01) this.yaw = Math.atan2(dx, dz);
    return false;
  }

  // 撃たれた相手の視線を遮れる地点を探す (遮蔽物の陰)
  // 回 18 (N12): 遮蔽物の 一覧は マップの データ (world.cover) から 読む。
  //   無い时 (古い スタブなど) は colliders から 同じ 条件で 作る (後方互換)。
  //   絞り出しの 決まり (細い物・高すぎる物の 除外) は maps/coverdata.js と 同じ。
  _findCover(world, threat){
    if (!raycaster) raycaster = new THREE.Raycaster();
    const e = this.entity;
    const tEye = new THREE.Vector3(threat.x, threat.y + 1.5, threat.z);
    const candEye = new THREE.Vector3();
    const toT = new THREE.Vector3();
    let best = null, bestScore = Infinity;

    // 遮蔽物の 一覧: マップの データ (world.cover) が 単一の事実
    let covers;
    if (Array.isArray(world.cover) && world.cover.length){
      covers = world.cover;
    } else {
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      covers = [];
      for (const box of world.colliders){
        box.getSize(size);
        box.getCenter(center);
        if (size.x < 0.5 && size.z < 0.5) continue; // 細い柱は遮蔽にならない
        if (center.y > 3) continue;                 // 高すぎる物 (2階通路) は地面の陰にならない
        covers.push({ x: center.x, z: center.z, w: size.x, d: size.z });
      }
    }

    for (const c of covers){
      if (c.w < 0.5 && c.d < 0.5) continue; // 細い柱は遮蔽にならない (world.cover 側でも 除いているが 二重に)
      if (c.cy !== undefined && c.cy > 3) continue; // 高すぎる物は地面の陰にならない
      let nx = c.x - threat.x, nz = c.z - threat.z;
      const len = Math.hypot(nx, nz);
      if (len < 1) continue;
      nx /= len; nz /= len;
      // 遮蔽物の反対側 (相手から遠い側) の地点
      const hx = c.w / 2, hz = c.d / 2;
      const ext = Math.abs(nx) * hx + Math.abs(nz) * hz;
      const px = c.x + nx * (ext + 0.9);
      const pz = c.z + nz * (ext + 0.9);
      // 回 88 (G24 2 周目): マップの 端は 33 固定ではなく world.half から 読む
      // (港だけの 値を ほかのマップに 当てると 端の 遮蔽物が 使えなくなる)
      const lim = world.half - 2;
      if (Math.abs(px) > lim || Math.abs(pz) > lim) continue; // マップ外は使わない
      const dBot = Math.hypot(px - e.pos.x, pz - e.pos.z);
      if (dBot < 0.8 || dBot > 16) continue;     // 近すぎ/遠すぎは行けない
      // この地点から相手までの視線が遮られているかを実際にレイキャストで確かめる
      candEye.set(px, e.pos.y + 1.66, pz);
      toT.copy(tEye).sub(candEye);
      const dThreat = toT.length();
      if (dThreat < 5) continue;                 // 相手に近すぎると隠れにならない
      raycaster.set(candEye, toT.normalize());
      raycaster.far = dThreat - 0.5;
      if (raycaster.intersectObjects(world.rayTargets, false).length === 0) continue;
      // 近い遮蔽物を優先 (相手からの距離は少しだけ加味)
      const score = dBot + dThreat * 0.2;
      if (score < bestScore){
        bestScore = score;
        best = new THREE.Vector3(px, 0, pz);
      }
    }
    return best;
  }

  // 回り込み先 (回 88 / G24 2 周目): 無作為の 方向から DETOUR_DIST の 所を 探す。
  // 条件: マップの 内側 (half から) / 障害物の 中に 入らない /
  // 胸の 高さの 直線が rayTargets に 遮られない。見つからなければ
  // "来た道へ 戻る" (今の 速度の 逆向き) に フォールバックする。
  _pickDetourTarget(world){
    const e = this.entity;
    const lim = world.half - 2;
    for (let i = 0; i < 14; i++){
      const a = Math.random() * Math.PI * 2;
      const dx = Math.sin(a), dz = Math.cos(a);
      const px = e.pos.x + dx * DETOUR_DIST;
      const pz = e.pos.z + dz * DETOUR_DIST;
      if (Math.abs(px) > lim || Math.abs(pz) > lim) continue;
      // 行き先の 近くに 障害物が ないか (体の 半径 + 少しの 余裕)
      let blocked = false;
      for (const b of world.colliders){
        if (px + 0.55 > b.min.x && px - 0.55 < b.max.x &&
            pz + 0.55 > b.min.z && pz - 0.55 < b.max.z &&
            e.pos.y + 1.5 > b.min.y && e.pos.y + 0.3 < b.max.y){
          blocked = true; break;
        }
      }
      if (blocked) continue;
      // 通る 道が 遮られていないか (胸の 高さの 水平レイ)
      if (!raycaster) raycaster = new THREE.Raycaster();
      raycaster.set(_rayStart.set(e.pos.x, e.pos.y + 1.0, e.pos.z),
                    _rayDir.set(dx, 0, dz));
      raycaster.far = DETOUR_DIST - 0.4;
      if (raycaster.intersectObjects(world.rayTargets, false).length) continue;
      return new THREE.Vector3(px, 0, pz);
    }
    // フォールバック: 来た道へ 戻る (速度の 逆向き)。速度が 無ければ その場から 2 m
    const sp = Math.hypot(e.vel.x, e.vel.z);
    if (sp > 0.1){
      return new THREE.Vector3(
        Math.max(-lim, Math.min(lim, e.pos.x - e.vel.x / sp * DETOUR_DIST)), 0,
        Math.max(-lim, Math.min(lim, e.pos.z - e.vel.z / sp * DETOUR_DIST)));
    }
    return new THREE.Vector3(
      Math.max(-lim, Math.min(lim, e.pos.x + 2)), 0,
      Math.max(-lim, Math.min(lim, e.pos.z)));
  }

  // 視認チェック (視野の中 + 壁に遮られないか)
  // 回 17 (N11): playerHeight (体の高さ) を 読む。的は "頭まで" ではなく
  //   体の高さに 比例した 所を見る: 立ち (1.7) → 足もと +1.4 (従来と 同じ)、
  //   しゃがみ (1.0) → 足もと +0.85。これで しゃがんで 低い壁 (1.0〜1.2 m)
  //   の 陰に いる 相手は 视线が 通らなくなる (G26 の 決まり)。
  //   引数が 無い時は 従来どおり 1.4 (cover-check の 既存の 呼び出しが 動く)。
  _canSee(playerPos, world, playerHeight){
    if (!raycaster) raycaster = new THREE.Raycaster();
    const e = this.entity;
    // 視野角 ±75° (背後は反応しない。ただし 4m 以内は周辺視野として見る)
    const dx = playerPos.x - e.pos.x, dz = playerPos.z - e.pos.z;
    const dl = Math.hypot(dx, dz);
    if (dl > 4){
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      const dot = (dx * fx + dz * fz) / dl;
      if (dot < FOV_COS) return false;
    }
    const eye = this.eyePos(new THREE.Vector3());
    const tyOff = playerHeight === undefined ? 1.4 : Math.min(1.4, playerHeight * 0.85);
    const target = new THREE.Vector3(playerPos.x, playerPos.y + tyOff, playerPos.z);
    const dir = target.clone().sub(eye);
    const dist = dir.length();
    if (dist > SIGHT_RANGE) return false;
    dir.normalize();
    raycaster.set(eye, dir);
    raycaster.far = dist - 0.3;
    const hits = raycaster.intersectObjects(world.rayTargets, false);
    return hits.length === 0;
  }

  update(dt, world, player, effects, squad){
    this._squad = squad || null;
    this._flankFacing = false;
    // ---- 被弾フラッシュの減衰 (生死に関わらず回す。死亡時は光が崩れと一起に消える) ----
    if (this.flashT > 0){
      this.flashT -= dt;
      const v = this.flashT > 0 ? this.flashPeak * (this.flashT / this.flashMax) : 0;
      this.bodyMat.emissiveIntensity = v;
      this.darkMat.emissiveIntensity = v * 0.55; // 暗い部分は少し弱く (回 52)
    }
    // 被弾ひるみの減衰 (回 52)。pitch は生存パスの末尾で書く
    if (this.flinchT > 0) this.flinchT -= dt;

    // ---- 死亡アニメ (崩れる) ----
    if (!this.alive){
      this.deadT += dt;
      const t = this.deadT;
      // 崩れの 3 段:
      //   脚が抜ける (0〜0.18s) → 後方へ倒れる (0.10〜0.65s, 加速) → 着地後の小さな跳ね
      // 倒れる方向は撃たれた弾の進行方向 (fallDir) へ。相手を向いたまま後方へ吹っ飛ぶ読み
      const buckle = Math.min(1, t / 0.18);
      const ft = Math.min(1, Math.max(0, (t - 0.10) / 0.55));
      const fall = ft * ft; // 加速して倒れる (ease-in)
      let angle = fall * (Math.PI / 2) * 0.96;
      if (ft >= 1){
        const bt = t - 0.65;
        angle += Math.sin(bt * 20) * 0.045 * Math.exp(-bt * 7); // 着地の小さな跳ね (減衰)
      }
      // 撃たれた方向へ素早く相手を向ける (yaw は fallDir + π。倒れる向き = 弾の進行方向)
      if (this._fallYaw === null) this._fallYaw = this.yaw;
      const want = (this.fallDir === null ? this.yaw : this.fallDir) + Math.PI;
      let dy = want - this._fallYaw;
      while (dy > Math.PI) dy -= Math.PI * 2;
      while (dy < -Math.PI) dy += Math.PI * 2;
      this._fallYaw += dy * Math.min(1, dt * 14);
      this.group.rotation.y = this._fallYaw;
      this.group.rotation.x = -angle;
      this.group.position.y = this.entity.pos.y - buckle * 0.10 - fall * 0.12;
      // ノックバックの滑り (回 52): 弾の進行方向へ ease-out でずれる。
      // 見た目のみ — entity.pos は動かないので衝突・視認は不変
      if (this._fallSlide){
        const sl = 1 - Math.pow(1 - Math.min(1, t / 0.5), 3);
        this.group.position.x = this.entity.pos.x + this._fallSlide.x * sl;
        this.group.position.z = this.entity.pos.z + this._fallSlide.z * sl;
      }
      // 脚が抜けて折れる (膝が曲がって座る読み)。腕も抜けて垂れ、外側に開く。
      // 回 35: 膝と肘も折れる — "関節から脱力した" のが読める (負 = 手足が前へ)
      this.legL.rotation.x = buckle * 1.0;
      this.legR.rotation.x = buckle * 0.7;
      this.kneeL.rotation.x = -buckle * 0.9;
      this.kneeR.rotation.x = -buckle * 0.6;
      this.armL.rotation.x = buckle * 1.1;
      this.armR.rotation.x = buckle * 0.8;
      this.elbowL.rotation.x = -buckle * 0.6;
      this.elbowR.rotation.x = -buckle * 0.5;
      this.armL.rotation.z = -buckle * 0.5; // 外側へ開く (左腕は -x 側。回 52)
      this.armR.rotation.z = buckle * 0.5;
      // 着地火花 (回 52): 崩れが終わる瞬間に足元で火花が散る (1 回だけ)。
      // effects が渡されない呼び方もあるので guarding
      if (ft >= 1 && !this._landed){
        this._landed = true;
        if (effects){
          _landTmp.set(this.entity.pos.x, this.entity.pos.y + 0.12, this.entity.pos.z);
          effects.spark(_landTmp, _upTmp, 8);
        }
      }
      // 目と胸のライト: 一瞬ちらつきながら消える
      const lightFade = Math.max(0, 1 - t / 1.2);
      const flick = t < 0.5 ? (Math.sin(t * 60) > -0.2 ? 1 : 0.3) : 1;
      this.eyeMat.emissiveIntensity = EYE_GLOW * lightFade * flick;
      this.chestMat.emissiveIntensity = 2.2 * lightFade * flick;
      if (this.deadT > 2.5) this.group.visible = false;
      return;
    }

    const e = this.entity;
    const pPos = player.entity.pos;
    const dist = Math.hypot(pPos.x - e.pos.x, pPos.z - e.pos.z);
    const sees = player.alive && this._canSee(pPos, world, player.entity.height || 1.7);

    // 反応 (回 26): 視認を "初めて" 得てから react 秒間は撃たない。
    // ラウンドが進むと速くなる (0.9s → 0.25s)。見失って再視認でも反応が挟まる。
    // "反応が速くなる" はこの値と転換速度 (diff.turn) で表す。
    if (sees && !this.lastSees) this.reactT = this.diff.react;
    this.lastSees = sees;
    if (this.reactT > 0) this.reactT -= dt;

    if (sees){
      this.lastSeenPlayer = pPos.clone();
      this.seeTimer = 3;
    } else if (this.seeTimer > 0){
      this.seeTimer -= dt;
    }

    // ---- 撃たれたら遮蔽物へ (回 18 / N12: 覗いている時に 撃たれたら 陰へ 戻る) ----
    // 回 18: 見つからなかった時 諦めず 0.5 秒ごとに 再挑戦する (その間に
    // ボットは 動くので 別の 遮蔽物が 見つけることが ある)。4 秒 経っても
    // 見つからなければ 諦めて 通常の 行動へ (永久に pendingCover を 持たない)。
    if (this.pendingCover){
      if (!this.coverPos || this.coverT <= 0){
        this._coverSeekT += dt;
        this._coverNextT -= dt;
        if (this._coverNextT <= 0){
          this._coverNextT = 0.5;
          const c = this._findCover(world, this.threatPos || pPos);
          if (c){
            this.pendingCover = false;
            this.coverPos = c;
            this.coverT = COVER_TIME + Math.random() * 1.3;
            this._coverSettled = false;
            this.peekT = 0;
            this.peekPoint = null;
          } else if (this._coverSeekT > COVER_GIVEUP){
            this.pendingCover = false; // 4 秒 見つからなければ 諦める
          }
        }
      } else if (this.peekT > 0){
        // 既に 陰に いるが 覗いていたら 陰へ 戻る (撃たれた 時 = 隠れる 決まり)
        this.pendingCover = false;
        this.peekT = 0;
        this.peekPoint = null;
        this.peekIn = PEEK_FIRST_MIN + Math.random() * PEEK_FIRST_VAR;
      } else {
        this.pendingCover = false;
      }
    }

    // ---- 移動目標 ----
    // 優先順位: 遮蔽物 > 攻撃 (視認) > 挟み (連携) > 最後に見た場所 > 撃つ音 > 巡回
    let target = null;
    let speed = PATROL_SPEED;
    let inCover = false;
    this._mstuckMode = 0; // 回 57: 毎フレームリセット (詰まり検査は挟みと音の追従だけ)
    if (this.coverPos && this.coverT > 0){
      // ---- 遮蔽物 (回 18 / N12: 走る → 陰に 隠れる → 陰から 少し 出て 撃つ → 戻る) ----
      // coverT は "今の段階の 残り時間"。走っている間に 切れたら 諦めて 通常行動へ。
      // 陰に 着いた時 (0.7m 以内) に 隠れる時間 (COVER_HIDE) を 測り直す —
      // "走って 着く" だけでなく "陰で 生活する" 時間が できる。
      this.coverT -= dt;
      if (this.coverT <= 0){
        // 時間が 切れれば 陰を 出る (走っていても 隠れていても)
        this.coverPos = null;
        this.coverT = 0;
        this._coverSettled = false;
        this.peekT = 0;
        this.peekPoint = null;
      } else if (!this._coverSettled){
        // 遮蔽物へ走る (動いている間は撃たない)
        inCover = true;
        speed = COVER_SPEED;
        target = this.coverPos;
        if (Math.hypot(target.x - e.pos.x, target.z - e.pos.z) < 0.7){
          this._coverSettled = true;
          this.coverT = COVER_HIDE_MIN + Math.random() * COVER_HIDE_VAR;
          this.peekIn = PEEK_FIRST_MIN + Math.random() * PEEK_FIRST_VAR;
        }
      } else if (this.peekT > 0){
        // 陰から 少し 出ている: 撃ってよい (inCover = false)。出ている時間は 限定的
        speed = PATROL_SPEED;
        target = this.peekPoint;
        this.peekT -= dt;
        if (this.peekT <= 0){
          this.peekPoint = null; // 陰へ 戻る (次のフレームは 隠れる分支)
          this.peekIn = PEEK_GAP_MIN + Math.random() * PEEK_GAP_VAR;
        }
      } else {
        // 陰に 隠れている (撃たない)。 Peek まで カウントダウン
        inCover = true;
        speed = PATROL_SPEED;
        target = this.coverPos;
        this.peekIn -= dt;
        if (this.peekIn <= 0 && this.coverT > PEEK_TIME_MIN + 0.3){
          if (this._startPeek(world, player)){
            this.peekT = PEEK_TIME_MIN + Math.random() * PEEK_TIME_VAR;
          } else {
            this.peekIn = 0.5; // 有効な 覗き地点が 无ければ 後で 再挑戦
          }
        }
      }
      // 挟みを命じられていたら取消す (隠れる間に挟みは成立しない。回 41)
      if (squad && squad.flankIndex === this.index) squad.flankIndex = -1;
    } else if (sees && dist < FIRE_RANGE){
      // 攻撃:  player に向かって横に動きながら撃つ
      speed = CHASE_SPEED * 0.6;
      this.strafeT -= dt;
      if (this.strafeT <= 0){
        this.strafeT = 1.2 + Math.random() * 1.5;
        this.strafeDir = Math.random() < 0.5 ? 1 : -1;
      }
      const toP = new THREE.Vector3(pPos.x - e.pos.x, 0, pPos.z - e.pos.z).normalize();
      // 回 57 / I39 2 周目: 挟みの命令があるあいだ、接触ボットは "挟み側と反対側"
      // へ動く — 本当の "左右から" の挟み。垂直軸の式は挟み地点と同じ
      // (-toP.z, toP.x) なので符号だけ -flankSide。挟みが終わればランダム横歩みへ戻る。
      // (従来は接触ボットもランダム横歩みで、挟み側と同じ側に寄ることがあった)
      const flankBusy = squad && squad.engagedIndex === this.index &&
                        squad.flankIndex >= 0 && squad.flankT > 0;
      const strafeDir = flankBusy ? -squad.flankSide : this.strafeDir;
      const side = new THREE.Vector3(-toP.z, 0, toP.x).multiplyScalar(strafeDir);
      // 近い距離では下がる
      const away = dist < 8 ? toP.clone().multiplyScalar(-1) : new THREE.Vector3();
      target = e.pos.clone().addScaledVector(toP, dist < 10 ? -2 : 1.5).addScaledVector(side, 3).add(away);
      // 視認して攻撃に転じたら挟みの命令は終わり (回 41)
      if (squad && squad.flankIndex === this.index) squad.flankIndex = -1;
    } else if (squad && squad.flankIndex === this.index && squad.flankT > 0){
      // ---- 挟み (回 41 / I39): 接触している味方と "反対側" へ回って行く ----
      // 地点はプレイヤーの今位置から、接触ボット → プレイヤーの軸に垂直な
      // flankSide 側へ FLANK_DIST の所。プレイヤーが動けば地点も跟着する。
      speed = CHASE_SPEED;
      const eng = squad.engagedIndex >= 0 ? squad.bots[squad.engagedIndex] : null;
      const bx = eng ? eng.entity.pos.x : pPos.x;
      const bz = eng ? eng.entity.pos.z : pPos.z;
      let ax = pPos.x - bx, az = pPos.z - bz;
      const al = Math.hypot(ax, az);
      if (al < 0.001){ ax = 1; az = 0; } else { ax /= al; az /= al; }
      const sx = -az * squad.flankSide, sz = ax * squad.flankSide;
      target = _flankTarget.set(pPos.x + sx * FLANK_DIST, 0, pPos.z + sz * FLANK_DIST);
      this._mstuckMode = 1; // 回 57: 詰んだら反対側へ切り替える検査の対象
      // 近づいたらプレイヤーへ向く ("見つけにいく")。見つけたら次のフレームで攻撃分支へ
      if (dist < FLANK_FACE) this._flankFacing = true;
    } else if (this.lastSeenPlayer && this.seeTimer > 0){
      // 最後に見た方向へ
      target = this.lastSeenPlayer;
      speed = CHASE_SPEED;
      if (target.distanceTo(e.pos) < 2) this.lastSeenPlayer = null;
    } else if (squad && squad.heardT > 0 && squad.heardFrom !== this.index && this._heardId !== squad.heardId &&
               Math.hypot(squad.heardPos.x - e.pos.x, squad.heardPos.z - e.pos.z) <= HEAR_RADIUS){
      // ---- 撃つ音を聞いた (回 41 / I39): 聞いた場所へ向かう ----
      // 音は "聞いた瞬間の位置" (squad.heardPos)。自分の撃つ音は聞かない
      // (heardFrom = 自分)。着いたら (1.6m 以内) この音の追従をやめる。
      // 新しい音が鳴れば heardId が増えるので、また向かう。
      // 回 92: 範囲 (HEAR_RADIUS) を 分支の 条件に 入れた。従来は "音を聞いた
      // が 範囲外" の 時 この 分支を 通って target が 空のまま 立ち尽くし
      // (heardT が 切れる まで 最大 8 秒 動けない)。範囲外の 音は "聞かない
      // のと 同じ" — 巡回へ 戻る のが 正解 (botnav の "5 秒 同じ所" 検査を
      // 潜り抜けていた 潜在バグ。回 92 の 小物で レイが ずれて 表面化した)。
      const hd = Math.hypot(squad.heardPos.x - e.pos.x, squad.heardPos.z - e.pos.z);
      speed = CHASE_SPEED;
      target = squad.heardPos;
      this._mstuckMode = 2; // 回 57: 壁に詰んだらこの音を諦める検査の対象
      if (hd < 1.6) this._heardId = squad.heardId;
    } else {
      // 巡回
      // 回 69 (G24 2 周目): 巡回点は [x, z] か [x, z, y] の 3 形。
      //   y が ある点 (2 階の 床・梁・3 階の 床) は "その階に 着いてから" 到达と する。
      //   水平だけ 見ると "下の 階から 上の 階の 点を 通り抜けて" 巡回が 壊れるので、
      //   到達の 判定に 高さの 差を 入れる (階段で 上がる / 降りる は moveEntity が する)。
      const wp = this.waypoints[this.wpIndex];
      const wpY = wp.length > 2 ? wp[2] : 0;
      target = new THREE.Vector3(wp[0], 0, wp[1]);
      // 回 88 (G24 2 周目 / M13): 目標が 高い所 (3 形の点) で まだ 地面に いる時、
      // マップの データ (botClimbs) に 書かれた "上り口" (via) を 経由してから
      // 頂上へ 向かう。これがないと 戦闘で 中断された 後に 一直線へ 戻した時、
      // 構造物の 側面に 真っ直ぐ 歩いて 詰まる (坂・階段の 位置は マップの 仕事)。
      // 回 93: `e.pos.y < 0.5` を 外した。2 階 (y=3.0) から 3 階へ 上がる
      //   巡回でも climb 分支が 発火するように (高い方の 階でも "上の階の
      //   点" は via 経由で 上がる)。港/遺跡/公園の 高い巡回点は その階に
      //   着くと wpY > pos.y + 1.0 が 偽りになる ので 影響なし。
      if (wpY > e.pos.y + 1.0 && world.botClimbs){
        const climb = world.botClimbs.find(c =>
          Math.abs(c.top[0] - wp[0]) < 0.5 &&
          Math.abs(c.top[1] - wp[1]) < 0.5 &&
          Math.abs(c.top[2] - wpY) < 0.5);
        if (climb && climb.via && climb.via.length){
          let via = climb.via[0], bestD = Infinity;
          for (const v of climb.via){
            const d = Math.hypot(v[0] - e.pos.x, v[1] - e.pos.z);
            if (d < bestD){ bestD = d; via = v; }
          }
          // 回 93: via-commit (限界サークルの 修正)。従来は "via から 1.5 m
          //   超なら via へ / 1.5 m 以内なら 頂上へ" で、ボットが via のaround
          //   1.5 m 円を 毎フレーム 方向転換して 震えるだけ (限界循環)。
          //   いちど via に 触れたら (≤1.5 m) 頂上へ 固める。解除は
          //   到達 (wpIndex 変化) / 回り込み / 10 秒のタイムアウト。
          if (bestD <= 1.5){ this._viaCommit = true; this._viaCommitT = 0; }
          else if (this._viaCommit){
            this._viaCommitT += dt;
            if (this._viaCommitT > 10) this._viaCommit = false;
          }
          if (!this._viaCommit) target = _climbTmp.set(via[0], 0, via[1]);
        }
      }
    }

    // 回 93: 到達検査を 戦闘状態と 独立にした。従来は 巡回分支の中にあり、
    //   プレイヤーと 交戦している間 (点検の 動くプレイヤーでは 時間の 9 割)
    //   wpIndex が 進まず、高い所の 巡回点に 一生 辿り着けなかった
    //   (botnav-check の 高所到達 FAIL)。今では 戦闘中でも 今の巡回点の
    //   すぐ近く (水平 1.5 m・階の高さ 1.2 m) に来たら 進む。高い点は
    //   高さの検査で 防ぐ (床上では 進まない = 実際 に 登って初めて 次へ)。
    {
      const wpA = this.waypoints[this.wpIndex];
      const wpAy = wpA.length > 2 ? wpA[2] : 0;
      if (Math.hypot(wpA[0] - e.pos.x, wpA[1] - e.pos.z) < 1.5 &&
          Math.abs(e.pos.y - wpAy) < 1.2){
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
        this._viaCommit = false; // 到達で commit を 解除
      }
    }

    // ---- 連携 (回 41 / I39): 接触の報告と挟みの割当 ----
    // "接触者" (戦っているボット) が 1 人だけ決まり、その人が相方を探す。
    // 相方が見つけられない or 視認を失えば接触は解除され、誰かが接触者になる。
    if (squad){
      const engaged = sees && !inCover && dist < FIRE_RANGE;
      if (squad.engagedIndex === this.index){
        squad.engagedLive = engaged;
        if (engaged && squad.flankIndex < 0 && squad.flankT <= 0 && squad.engagedT >= FLANK_DELAY){
          const p = squad.findFlankPartner(this.index, FLANK_RANGE);
          if (p >= 0){
            squad.flankIndex = p;
            squad.flankT = FLANK_TIME;
            squad.flankFlipped = false; // 回 57: 新しい命令で "反対側へ切り替え" の札を戻す
            // 側は "相方がすでにいる側" を選ぶ (近い側 = 早く挟まれる)。
            // 軸 = 接触ボット → プレイヤー。垂直側 (-az, ax) とその符号反転の 2 種。
            const partner = squad.bots[p];
            const ax2 = pPos.x - e.pos.x, az2 = pPos.z - e.pos.z;
            const al2 = Math.hypot(ax2, az2) || 1;
            const sx2 = -az2 / al2, sz2 = ax2 / al2;
            const rx = partner.entity.pos.x - pPos.x, rz = partner.entity.pos.z - pPos.z;
            const preferred = (rx * sx2 + rz * sz2) >= 0 ? 1 : -1;
            squad.flankSide = preferred;
            // 回 57 / I39 2 周目: 選んだ側が "相方が実際にたどり着けそうか" を
            // 確かめる。相方の胸の高さから挟み地点への水平レイを world.rayTargets
            // に当てて、遮られていれば反対側へ。どちらも遮られていれば preferred のまま
            // (後の詰まり検査が反対側へ切り替える)。マップ非依存 (world 経由)。
            const clearSide = (side) => {
              const px = pPos.x + sx2 * side * FLANK_DIST;
              const pz = pPos.z + sz2 * side * FLANK_DIST;
              const ox = partner.entity.pos.x, oz = partner.entity.pos.z;
              const oy = partner.entity.pos.y + 1.2;
              const dx = px - ox, dz = pz - oz;
              const len = Math.hypot(dx, dz);
              if (len < 0.5) return true;
              if (!raycaster) raycaster = new THREE.Raycaster();
              raycaster.set(_rayStart.set(ox, oy, oz), _rayDir.set(dx / len, 0, dz / len));
              raycaster.far = len - 0.3;
              return raycaster.intersectObjects(world.rayTargets, false).length === 0;
            };
            if (!clearSide(preferred) && clearSide(-preferred)){
              squad.flankSide = -preferred;
            }
          }
        }
      } else if (squad.engagedIndex < 0 && engaged){
        // 接触者が空 ->自分が接触者になる (前の挟みは終わり)
        squad.engagedIndex = this.index;
        squad.engagedT = 0;
        squad.engagedLive = true;
        squad.flankIndex = -1;
        squad.flankT = 0;
      }
    }

    // ---- 回り込み (回 88 / G24 2 周目): 詰まり検査が 立てた 逃げる段階では
    // すべての 移動目標を 上書きする (遮蔽物へ 走っていても 戦闘中でも)。
    // 着いたら (1 m 以内) 早く 抜け、時間が 過ぎれば 普通の 行動へ 戻る。
    if (this._detourT > 0){
      this._detourT -= dt;
      const dd = Math.hypot(this._detourTarget.x - e.pos.x,
                            this._detourTarget.z - e.pos.z);
      if (dd < 1.0) this._detourT = 0;
      if (this._detourT > 0){
        target = this._detourTarget;
        speed = Math.max(speed, PATROL_SPEED);
      }
    }

    // ---- 移動 ----
    // 回 30 (M08): 遅い所 (浅い水など) では speed を 掛率で 縮める。
    //   speed ごと 縮めるので 詰まり検査の 期待値 (speed*dt)も 一緒に 縮み、
    //   "水の中で 遅い" が "詰まった" と 誤認されない。
    speed *= slowFactorAt(world.slowZones, e.pos.x, e.pos.z);
    this._mstartX = e.pos.x; // 回 57: このフレームの移動開始位置 (詰まり検査)
    this._mstartZ = e.pos.z;
    if (target){
      const dir = new THREE.Vector3(target.x - e.pos.x, 0, target.z - e.pos.z);
      if (dir.lengthSq() > 0.04){
        dir.normalize();
        e.vel.x = dir.x * speed;
        e.vel.z = dir.z * speed;
        // 向く: 戦闘中 (見えていて隠れていない) は敵の方を向いて横歩みし、
        //        挟み中で近づいた時も敵の方を向く ("見つけにいく")、
        //        それ以外は移動方向へ滑らかに向きを変える
        const facePlayer = (!inCover && (sees || this._flankFacing));
        const wantYaw = facePlayer
          ? Math.atan2(pPos.x - e.pos.x, pPos.z - e.pos.z)
          : Math.atan2(dir.x, dir.z);
        let dy = wantYaw - this.yaw;
        while (dy > Math.PI) dy -= Math.PI * 2;
        while (dy < -Math.PI) dy += Math.PI * 2;
        // 戦闘中の敵への転換はラウンド難易度で速く (6 → 12、従来は固定 8)。
        // それ以外 (巡回など) は従来どおりの 8
        const turnRate = facePlayer ? this.diff.turn : 8;
        this.yaw += dy * Math.min(1, dt * turnRate);
      } else {
        e.vel.x = 0; e.vel.z = 0;
      }
    } else {
      e.vel.x = 0; e.vel.z = 0;
    }
    moveEntity(e, world.colliders, dt, world.slopes, world.half);

    // ---- 詰まり検査 (回 57 / I39 2 周目) ----
    // 実際の移動が期待 (speed*dt) の STUCK_MOVE_FRAC 未満が続いたら "動けていない"。
    //   挟み (mode 1): FLANK_STUCK_TIME で反対側へ 1 回切り替える (flankFlipped が
    //     同じ命令の再反転を防ぐ)。"壁に押し続ける" ではなく "回り込む" 読み。
    //   音の追従 (mode 2): HEAR_STUCK_TIME でその音を諦める (_heardId を印付け)。
    //     壁の向こうの音を永久に追いかけ続けない。
    //   移動できないのは "壁に塞がれている" 時だけなので、開けた所では発動しない。
    {
      const moved = Math.hypot(e.pos.x - this._mstartX, e.pos.z - this._mstartZ);
      const expect = speed * dt;
      // 回 88: "動けていない" を 全モードで 数える (従来は 挟みと 音の追従だけ)。
      // ただし "動こうとしていない" (vel が ほぼ 0 = 目標に 着いて 止まり)
      // は 詰まりでは ない ので 数えない。
      const wantsMove = Math.hypot(e.vel.x, e.vel.z) > 0.5;
      if (wantsMove && expect > 1e-4 && moved < expect * STUCK_MOVE_FRAC){
        this._stuckT += dt;
      } else {
        this._stuckT = 0;
      }
      if (squad){
        if (this._mstuckMode === 1 && this._stuckT >= FLANK_STUCK_TIME){
          if (!squad.flankFlipped && squad.flankIndex === this.index){
            squad.flankSide = -squad.flankSide;
            squad.flankFlipped = true;
          }
          this._stuckT = 0;
        } else if (this._mstuckMode === 2 && this._stuckT >= HEAR_STUCK_TIME){
          this._heardId = squad.heardId; // この音は諦める (巡回など usual な行動へ戻る)
          this._stuckT = 0;
        }
      }
      // 回 88: 汎用の 回り込み。どのモードでも STUCK_ESCAPE_TIME 動けなかったら
      // マップの データから 空いている 方向を 選んで 逃げる。
      if (this._detourT <= 0 && this._stuckT >= STUCK_ESCAPE_TIME){
        this._stuckT = 0;
        this._detourT = DETOUR_TIME;
        this._detourTarget = this._pickDetourTarget(world);
        this._viaCommit = false; // 回 93: 回り込みたら via から 組み直す
      }
    }

    // ---- 狙い収束 (回 66 / I24 2 周目) ----
    // 視認を維持している間 (遮蔽物へ走っている間は除く) だけ aimT が積み、
    // 弾の広がりが aimSettleFactor 分だけ収束する。視認を失うと 0 へ戻る。
    // "のぞくのは安全、見つかり続けたら危険" — ラウンド 1 で初心者が生き残る
    // 決まり方で、後半のラウンドが危険になる理由。
    if (sees && !inCover) this.aimT += dt;
    else this.aimT = 0;

    // ---- 撃つ (見えていて、遮蔽物へ走っている/隠れている时だけで、リロード中は 撃たない) ----
    if (this.reloadT > 0) this.reloadT -= dt; // 回 18: リロードの減衰
    this.fireT -= dt;
    if (sees && !inCover && this.reactT <= 0 && dist < FIRE_RANGE && this.fireT <= 0 && this.reloadT <= 0){
      // 撃つ間隔もラウンドが進むと短くなる (回 26)
      this.fireT = this.diff.fireMin + Math.random() * (this.diff.fireMax - this.diff.fireMin);
      this._shoot(player, world, effects);
    }

    // ---- 見た目 (回 35 / I17 2 周目: 歩き = 脚の振り + 膝の曲がり + 腕の振り +
    //   肘の曲がり + 体の上下・振れ・前傾。戦闘中は右手の銃が前を向く) ----
    const moveF = Math.min(1, Math.hypot(e.vel.x, e.vel.z));
    this.walkT += dt * Math.hypot(e.vel.x, e.vel.z) * 2.2;
    const swing = Math.sin(this.walkT) * 0.45 * moveF;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    // 膝の曲がり (回 35): 脚が前に振れる間 (足が地面から離れて前へ出る間) だけ
    // 曲がる。位相は脚の極端より少し後ろ (+0.5) — "振り切ってから曲がる" 読み。
    // 負の rotation.x = 足が前 (+z) へ。振幅は moveF 比例なので止まると必ず 0
    this.kneeL.rotation.x = -(0.06 + 0.62 * Math.max(0, -Math.sin(this.walkT + 0.5))) * moveF;
    this.kneeR.rotation.x = -(0.06 + 0.62 * Math.max(0, Math.sin(this.walkT + 0.5))) * moveF;
    // 腕は脚と逆位相で振れる (左腕は常に歩く動き)
    const armSwing = Math.sin(this.walkT) * 0.38 * moveF;
    this.armL.rotation.x = -armSwing;
    // 肘の曲がり (回 35): 腕が前に振れる間だけ曲がる (手が前 = 負の rotation.x)。
    // 左腕は sin>0 の間 (armL.rotation.x = -armSwing で前に振れる)
    this.elbowL.rotation.x = -(0.12 + 0.4 * Math.max(0, Math.sin(this.walkT + 0.4))) * moveF;
    // 戦闘中 (見えていて隠れていない) は右腕で銃を構える (横歩みしながら撃つ読み)。
    // 構えは lerp で滑らかに (dt*10 で ~0.1s で着く)。肘も少し曲げたまま (銃を保持)
    this._aiming = sees && !inCover && dist < FIRE_RANGE;
    if (this._aiming){
      this.armR.rotation.x += (-1.35 - this.armR.rotation.x) * Math.min(1, dt * 10);
      this.elbowR.rotation.x += (-0.18 - this.elbowR.rotation.x) * Math.min(1, dt * 10);
    } else {
      this.armR.rotation.x = armSwing;
      this.elbowR.rotation.x = -(0.12 + 0.4 * Math.max(0, -Math.sin(this.walkT + 0.4))) * moveF;
    }
    // 体の動き (回 35): 上下の bob (1 stride に 2 歩所以ど 2 回) + 横振れ + 前傾。
    // 全部 moveF 比例なので止まると base 姿勢に戻る (entity.pos は動かさない =
    // 衝突・視認・ミニマップは不変。見た目のみ)
    this.group.position.set(e.pos.x, e.pos.y + Math.abs(Math.sin(this.walkT)) * 0.03 * moveF, e.pos.z);
    this.group.rotation.y = this.yaw;
    this.group.rotation.z = Math.sin(this.walkT) * 0.035 * moveF;
    // 被弾ひるみ (回 52): 当たった時、体が少し後方に跳ねて戻る (倒れるのと同じ向き)。
    // 歩きの中の前傾 (正 = 前) が其上に足し合わさる。ひるみが無ければ前傾だけ
    this.group.rotation.x = (this.flinchT > 0
      ? -FLINCH_PITCH * (this.flinchT / FLINCH_TIME)
      : 0) + 0.03 * moveF;
    // 胸のライトの "呼吸" (回 35): 生き延びているあいだゆっくり脈打つ
    // (止まっている時ほど大きく)。死亡経路は自分のフェード (2.2 * lightFade * flick)
    // を書くので競合しない (死亡パスはここで return する)
    this.idleT += dt;
    this.chestMat.emissiveIntensity = 2.2 + Math.sin(this.idleT * 2.2) * (0.35 - 0.2 * moveF);
  }

  // 陰から 少し 出る 地点を 探す (回 18 / N12): 陰の地点から プレイヤーの 方面へ
  // PEEK_DIST だけ 出た所。入ってはいけない的是 collider の内側と マップ外。
  // 正面が 通らなければ 両側の 垂直方向を 順に 試す。無ければ false (隠れ続ける)。
  _startPeek(world, player){
    const e = this.entity;
    const pPos = player.entity.pos;
    let dx = pPos.x - this.coverPos.x, dz = pPos.z - this.coverPos.z;
    const len = Math.hypot(dx, dz);
    if (len < 0.001) return false;
    dx /= len; dz /= len;
    const lim = world.half - 2;
    const tries = [[dx, dz], [-dz, dx], [dz, -dx]];
    for (const [tx, tz] of tries){
      const px = this.coverPos.x + tx * PEEK_DIST;
      const pz = this.coverPos.z + tz * PEEK_DIST;
      if (Math.abs(px) > lim || Math.abs(pz) > lim) continue;
      let blocked = false;
      for (const b of world.colliders){
        if (px + 0.45 > b.min.x && px - 0.45 < b.max.x &&
            pz + 0.45 > b.min.z && pz - 0.45 < b.max.z &&
            e.pos.y + 1.5 > b.min.y && e.pos.y + 0.3 < b.max.y){ blocked = true; break; }
      }
      if (blocked) continue;
      this.peekPoint = new THREE.Vector3(px, 0, pz);
      return true;
    }
    return false;
  }

  _shoot(player, world, effects){
    // 銃口は右腕の動きに跟着する (armR の子)。getWorldPosition は親の world
    // matrix を更新してから読むので、腕の振れもそのままトレイサーの始点に出る
    const muzzleWorld = this.muzzle.getWorldPosition(_muzzleTmp);
    // 的はプレイヤーの胴の中心 (ヒット球の中心。回 66 修正): 従来は y+1.35 だった
    // が、ヒット球は y+1.0 中心・半径 0.42 なので、高く照準すると球の中心から
    // 0.35m ずれたままになる (余裕が 0.07m しか残らない)。
    // 回 17 (N11): 的の 高さを 体の高さに 合わせる。立ち (1.7) → 足もと +1.0
    // (従来と 同じ)、しゃがみ (1.0) → 足もと +0.6。しゃがんだ 相手を "頭の上"
    // で 照準する のを 防ぐ (体は 0〜1.0 m に 収まるので 0.6 が 中心)。
    // height の 読みは 既定 1.7 (検査の スタブなど 高さの 無い 玩家でも
    // 従来どおりに 動く。NaN に ならないこと)。
    const pH = player.entity.height || 1.7;
    const pTargetY = player.entity.pos.y + Math.min(1.0, pH * 0.6);
    const target = _shootTarget.set(
      player.entity.pos.x,
      pTargetY,
      player.entity.pos.z
    );
    // 向きは "銃口から" 計算する (回 66 修正): 従来は目の位置から計算していた
    // が、銃口は腕が前に出るので目から ~0.8m ずれている。レイと視線が並行のまま
    // ずれるため、ヒット球 (半径 0.42m) から距離によらず ~0.4m 系統的に外れ、
    // ボットの命中率が极低かった真因だった。
    const dir = _shootDir.copy(target).sub(muzzleWorld).normalize();
    // 広がり — 止まっている時は少し精密に、動いている時は粗く (少しずらす)
    const moveSpeed = Math.hypot(this.entity.vel.x, this.entity.vel.z);
    // 当たる率はラウンドが進むと上がる (広がり 0.090 → 0.032、回 26/66)。
    // さらに狙い収束 (回 66): 視認を維持している時間が長いほど spread が
    // aimFloor まで締まる (aimSettleFactor)。"見つかり続けるほど当たる" の本体。
    // さらに追尾 (回 66): 后面的ラウンドは動くプレイヤーの spread も縮む。
    // hitscan は "今位置" と判定されるので、先読みではなく当たる率で表現する。
    const settle = aimSettleFactor(this.diff, this.aimT);
    const pSpeed = Math.hypot(player.entity.vel.x, player.entity.vel.z);
    const track = 1 - Math.min(1, pSpeed / 8) * this.diff.track;
    const spread = this.diff.spread * settle * track * (0.7 + 0.6 * Math.min(1, moveSpeed / CHASE_SPEED));
    dir.x += (Math.random()-0.5) * spread;
    dir.y += (Math.random()-0.5) * spread;
    dir.z += (Math.random()-0.5) * spread;
    dir.normalize();

    // 撃つ音 (回 20 + 2 周目): 音量は距離で下がり、方角はプレイヤーの向き基準の
    // 左右で回る。耳の位置と体の中心の差 (1m 弱) は距離の読み方に影響しないので、
    // 体の中心同士の距離でよい。pan は "ボット - プレイヤー" の差を listener の
    // 右方向で割ったもの (audio.panFrom)。右から撃たれたらは右から聞こえる。
    const sdx = this.entity.pos.x - player.entity.pos.x;
    const sdz = this.entity.pos.z - player.entity.pos.z;
    audio.sfxBotShoot(Math.hypot(sdx, sdz), audio.panFrom(sdx, sdz, player.yaw));
    // 連携 (回 41): 自分の撃つ音を他のボットへ "聞いた" として伝える。
    // 撃つ音の位置 = 撃った人の位置 (聞かれた側はそこへ向かう)。
    if (this._squad) this._squad.onShot(this.entity.pos, this.index);

    if (!raycaster) raycaster = new THREE.Raycaster();
    raycaster.set(muzzleWorld, dir);
    raycaster.far = 80;
    const worldHits = raycaster.intersectObjects(world.rayTargets, false);
    const worldDist = worldHits.length ? worldHits[0].distance : Infinity;

    // プレイヤーまでの距離 (球で代用: 胴体の中心まで。回 17: 中心は 的と 同じ)
    const toPlayer = _shootToP.set(player.entity.pos.x, pTargetY, player.entity.pos.z).sub(muzzleWorld);
    const playerDist = toPlayer.length();
    const tca = toPlayer.dot(dir);
    const d2 = toPlayer.lengthSq() - tca * tca;
    const playerHit = tca > 0 && d2 < 0.42 * 0.42 && playerDist < worldDist;

    const end = _shootEnd.copy(muzzleWorld).addScaledVector(dir, Math.min(worldDist, playerDist, 80));
    // 銃口の煙 (回 76 / I34 2 周目): 1 撃ごとに 1 粒 (プレイヤーは 2 粒)。
    // muzzleWorld は共有の一時ベクトルだが smoke は同期的に読み切るで安全
    effects.smoke(muzzleWorld, dir, 1);
    // トレイサーは additiv なので "色 × opacity" が画面に乗る。opacity 0.9 を込めて
    // 閾値超えにする: 赤橙 0.235 × 4.5 × 0.9 = 0.95 > 0.82 (回 8)
    effects.tracer(muzzleWorld, end, this._tracerColor);

    if (playerHit){
      // 整数ダメージにしておく (HUD の表示と getState() の値を一致させるため)。
      // 撃った方の位置とボット自身を渡す (回 32): 方角の赤橙の弧と "倒された表示" のため
      player.damage(SHOT_DAMAGE + Math.floor(Math.random() * 5), this.entity.pos, this);
      effects.spark(end, _shootNeg.copy(dir).negate(), 6);
    } else if (worldHits.length){
      const h = worldHits[0];
      // InstancedMesh の場合は instanceMatrix を通してから matrixWorld を通す
      let normal;
      if (h.face){
        normal = _shootNormal.copy(h.face.normal);
        if (h.object.isInstancedMesh && h.instanceId !== undefined){
          h.object.getMatrixAt(h.instanceId, _shootIM);
          normal.transformDirection(_shootIM);
        }
        normal.transformDirection(h.object.matrixWorld);
      } else {
        normal = _shootNeg.copy(dir).negate();
      }
      effects.spark(h.point, normal, 6);
    }

    // ---- バーストと リロード (回 18 / N12) ----
    // 1 バースト (5〜8 発) を 撃ったら 1.5 秒 リロード (プレイヤーと 同じ 長さ)。
    // リロードの 時に プレイヤーに 見えていたら (lastSees = このフレームの sees)
    // 近くの 遮蔽物の 陰へ 走る — "撃たれた時と リロードの時に 陰に入る" の 片方。
    this.burstShots++;
    if (this.burstShots >= this.burstSize){
      this.burstShots = 0;
      this.burstSize = BURST_MIN + Math.floor(Math.random() * (BURST_MAX - BURST_MIN + 1));
      this.reloadT = BOT_RELOAD_TIME;
      if (this.lastSees && !this.coverPos && this.peekT <= 0){
        this.threatPos = player.entity.pos.clone();
        this.pendingCover = true;
        this._coverSeekT = 0; // 回 18: 探しの 時計を リセット
        this._coverNextT = 0;
      }
    }
  }

  // dispose (回 83 / I14): このボットを scene から外して geometry / material を
  // dispose する。ボットはラウンドごとに作り直さない (reset() で使い回す) ので
  // 遊びのあいだは呼ばれない — "scene を丸ごと壊す時" の出口。
  // material はボット内の部品で共有される (胴+腕 など) が、dispose は多重安全。
  dispose(){
    if (this.group.parent) this.group.parent.remove(this.group);
    this.group.traverse((o) => {
      if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
      if (o.material && typeof o.material.dispose === 'function') o.material.dispose();
    });
  }
}

export function createBots(spawns, waypointsList){
  return spawns.map((s, i) => new Bot(i, s.x, s.z, waypointsList[i] || [[s.x, s.z]]));
}

// ---- 連携の共有状態 (回 41 / I39) ----
// ボット個別の状態ではなく "チーム" の状態。main.js が 1 つ作り、
// 毎フレーム squad.update(dt) → 各 bot.update(..., squad) の順で呼ぶ。
// squad が無い (undefined) 呼び出しは従来どおりの単独行動 (後方互換)。
export function createSquad(bots){
  return {
    bots,
    engagedIndex: -1,   // 接触者 (プレイヤーと戦っているボット) の index
    engagedT: 0,        // 接触してからの秒数 (挟みの遅延検査に使う)
    engagedLive: false, // 接触者が "今フレームも接触している" の報告
    flankIndex: -1,     // 挟みを命じられたボットの index
    flankSide: 1,       // 挟む側 (接触ボット → プレイヤー軸に対する垂直側の符号)
    flankT: 0,          // 挟み作戦の残り時間
    flankFlipped: false, // 回 57: この命令で "反対側へ切り替え" を已に使ったか (1 回だけ)
    heardPos: new THREE.Vector3(), // 聞いた撃つ音の位置
    heardT: 0,          // 音が "まだ聞こえている" 間隔
    heardFrom: -1,      // 音を鳴らした index (-1 = プレイヤー。ボットの index は 0..3)
    heardId: 0,         // 音が鳴るたびに増える (ボットは "聞いた音" を 1 つだけ追う)

    update(dt){
      if (this.heardT > 0) this.heardT -= dt;
      if (this.flankT > 0) this.flankT -= dt;
      if (this.engagedIndex >= 0){
        const b = this.bots[this.engagedIndex];
        if (!b || !b.alive){
          // 接触者が倒れた → 接触も挟みも終わり
          this.engagedIndex = -1;
          this.engagedLive = false;
          this.flankIndex = -1;
        } else {
          this.engagedT += dt;
          if (!this.engagedLive && this.engagedT > ENGAGE_GRACE){
            // 接触者が視認を失って猶予も過ぎた → 接触解除
            this.engagedIndex = -1;
            this.flankIndex = -1;
          }
        }
      }
      if (this.flankIndex >= 0){
        const b = this.bots[this.flankIndex];
        if (!b || !b.alive) this.flankIndex = -1;
      }
    },

    onShot(pos, shooterIndex){
      this.heardPos.set(pos.x, 0, pos.z);
      this.heardT = HEAR_TIME;
      this.heardFrom = shooterIndex;
      this.heardId++;
    },

    // 挟みの相方として最も近い生存ボットを探す (自分以外。range 内)
    findFlankPartner(fromIndex, range){
      const me = this.bots[fromIndex];
      if (!me) return -1;
      let best = -1, bestD = Infinity;
      for (const b of this.bots){
        if (!b.alive || b.index === fromIndex) continue;
        const d = Math.hypot(b.entity.pos.x - me.entity.pos.x,
                             b.entity.pos.z - me.entity.pos.z);
        if (d < range && d < bestD){ best = b.index; bestD = d; }
      }
      return best;
    },

    reset(){
      this.engagedIndex = -1;
      this.engagedT = 0;
      this.engagedLive = false;
      this.flankIndex = -1;
      this.flankSide = 1;
      this.flankT = 0;
      this.flankFlipped = false; // 回 57
      this.heardT = 0;
      this.heardFrom = -1;
      this.heardId = 0;
    },
  };
}
