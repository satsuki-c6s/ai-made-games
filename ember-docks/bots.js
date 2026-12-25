// bots.js — 箱と球のオリジナルロボット (頭・胴・腕・脚 / 赤橙の光る目)
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeEntity, moveEntity } from './physics.js';
import { PALETTE, tone, glowColor } from './textures.js';
import * as audio from './audio.js';

// _shoot の銃口位置用の一時ベクトル (撃つごとの生成を避ける。回 15 の方針)
const _muzzleTmp = new THREE.Vector3();
// 挟み地点用の一時ベクトル (毎フレームの生成を避ける。回 41)
const _flankTarget = new THREE.Vector3();
// 着地火花用の一時ベクトル (回 52 / I10 2 周目)。spark は position を同期的に読むので使い回し安全
const _landTmp = new THREE.Vector3();
const _upTmp = new THREE.Vector3(0, 1, 0);

// geometry に位置・回転を焼き込んでからマージする (draw call 減用)。
// 動かない parts だけまとめる (脚は振れるので別、胴体・腕・頭・銃は固定)。
function bakedGeo(geo, x, y, z, rotX = 0){
  const g = geo.clone();
  const m = new THREE.Matrix4().makeRotationX(rotX);
  m.setPosition(x, y, z);
  g.applyMatrix4(m);
  return g;
}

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
const EYE_GLOW = 4.2; // 目の emissive 強度 (bloom 閾値 0.82 を超える強さ。回 8)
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
    this.lastSeenPlayer = null; // Vector3 | null
    this.seeTimer = 0;
    this.strafeDir = Math.random() < 0.5 ? 1 : -1;
    this.strafeT = 0;
    this.threatPos = null;      // 撃った相手の位置 (Vector3 | null)
    this.pendingCover = false; // 次の update で遮蔽物を探す
    this.coverPos = null;      // 走っている遮蔽物の地点
    this.coverT = 0;
    this.fallDir = null;       // 倒れる方向 (撃たれた弾の進行方向)
    this._fallYaw = null;      // 倒れる時の向きの補間用
    this._aiming = false;      // 戦闘中 (右手の銃が前を向く。update で設定)
    this._squad = null;        // 連携の共有状態 (createSquad。update で設定。無ければ単独行動)
    this._heardId = 0;         // 追いかけていますます音の ID (squad.heardId と比べる。回 41)
    this._flankFacing = false; // 挟み中にプレイヤーへ向いているか (このフレーム)
    // トレイサー色 (赤橙 ×4.5 = opacity 0.9 込みで linear 輝度 0.95 > 閾値 0.82。回 8)。
    // 撃つごとに glowColor() で new THREE.Color を作っていたので、1 回だけ作って使い回す (回 15)。
    this._tracerColor = glowColor('redorange', 4.5);
    this._build();
  }

  _build(){
    const g = new THREE.Group();
    // 回 22: ボットの体も金属なので環境の映り込みを少し強めに (効き 0.55)。
    //   metalness 0.6→0.7 / roughness 0.5→0.45: "箱のロボット" ではなく "鉄のロボット" の読み
    // 体の彩度は青灰そのもの (I04 2 周目): 0.63 だと灰色に見え "敵" の読みが弱い
    // 回 64 (I22 2 周目): metalness 0.7 → 0.75 / roughness 0.45 → 0.42 /
    //   envMapIntensity 1.1 → 1.2 — "箱のロボット" でなく "鉄のロボット" の映り込み
    const matBody = new THREE.MeshStandardMaterial({ color: tone('bluegrey', 0.8, 0.95), roughness: 0.42, metalness: 0.75, envMapIntensity: 1.2 });
    // 被弾フラッシュの色 (赤橙) は一定なので、 emissive はここで一度だけ設定する (回 15)。
    // 従来は takeDamage / reset のたびに new THREE.Color を作って代入していた
    // (被弾ごとの object 生成)。強度だけ動かせば同じ見た目で生成はゼロ。
    matBody.emissive = new THREE.Color(PALETTE.redorange);
    matBody.emissiveIntensity = 0;
    // 暗い部分 (頭・脚・銃) も被弾/撃破で赤橙に光らせる (回 52 / I10):
    //   従来は胴 (matBody) だけが光って "体が赤橙に光る" が成立しなかった。
    //   強度は update で matBody と一緒に制御する (既定 0 = 光らない)
    const matDark = new THREE.MeshStandardMaterial({ color: tone('navy', 1.2, 0.9), roughness: 0.52, metalness: 0.65, envMapIntensity: 0.8 });
    matDark.emissive = new THREE.Color(PALETTE.redorange);
    matDark.emissiveIntensity = 0;
    this.darkMat = matDark;
    // 目の光: 赤橙の linear 輝度は ~0.235 と低いので、閾値 0.82 を超える 4.2 まで上げる
    // (回 8: 3.0 では 0.71 で閾値割れ → bloom されず "光って見えていなかった")
    this.eyeMat = new THREE.MeshStandardMaterial({
      color: tone('redorange', 0.24, 0.85), emissive: PALETTE.redorange, emissiveIntensity: EYE_GLOW, roughness: 0.4, envMapIntensity: 0.25 });
    this.bodyMat = matBody;

    // ---- 胴 (matBody: 被弾フラッシュが掛かる。胸のライトも橙のまま) ----
    // 胴 + 腰 + 肩当てを 1 mesh にマージ (固定 parts)。腕は別 group (振れる)
    const bodyGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.58, 0.6, 0.36), 0, 1.14, 0),   // 胴
      bakedGeo(new THREE.BoxGeometry(0.4, 0.16, 0.28), 0, 0.78, 0),   // 腰
      bakedGeo(new THREE.BoxGeometry(0.16, 0.14, 0.24), -0.36, 1.4, 0), // 肩当て L
      bakedGeo(new THREE.BoxGeometry(0.16, 0.14, 0.24), 0.36, 1.4, 0),  // 肩当て R
    ]);
    const torso = new THREE.Mesh(bodyGeo, matBody);
    g.add(torso);
    // 胸のライト (橙)
    this.chestMat = new THREE.MeshStandardMaterial({ color: tone('orange', 0.2, 0.85), emissive: PALETTE.orange, emissiveIntensity: 2.2, envMapIntensity: 0.25 });
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.06, 0.05), this.chestMat);
    chest.position.set(0, 1.25, 0.19);
    g.add(chest);

    // ---- 頭 (matDark: 首 + 頭の箱 + sensor の球を 1 mesh にマージ) ----
    const headGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.12, 0.1, 0.12), 0, 1.49, 0),        // 首
      bakedGeo(new THREE.BoxGeometry(0.3, 0.26, 0.28), 0, 1.66, 0),        // 頭
      bakedGeo(new THREE.BoxGeometry(0.26, 0.09, 0.03), 0, 1.67, 0.145),   // 額のバイザー帯 (目の地)
      bakedGeo(new THREE.SphereGeometry(0.055, 8, 6), 0, 1.83, 0),         // sensor の球
    ]);
    const head = new THREE.Mesh(headGeo, matDark);
    g.add(head);
    // 目 (赤橙に光る 2 個。1 mesh にマージ。EYE_GLOW は bloom 閾値 0.82 の上)
    const eyeGeo = mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.065, 0.04, 0.025), -0.07, 1.67, 0.155),
      bakedGeo(new THREE.BoxGeometry(0.065, 0.04, 0.025), 0.07, 1.67, 0.155),
    ]);
    const eyes = new THREE.Mesh(eyeGeo, this.eyeMat);
    g.add(eyes);

    // ---- 脚 (matDark: 太もも + 足を 1 mesh、股関節の group で振れる) ----
    const legGeo = () => mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.15, 0.6, 0.17), 0, -0.32, 0),   // 太もも
      bakedGeo(new THREE.BoxGeometry(0.17, 0.09, 0.26), 0, -0.655, 0.04), // 足
    ]);
    this.legL = new THREE.Group();
    this.legL.position.set(-0.17, 0.72, 0);
    this.legL.add(new THREE.Mesh(legGeo(), matDark));
    g.add(this.legL);
    this.legR = new THREE.Group();
    this.legR.position.set(0.17, 0.72, 0);
    this.legR.add(new THREE.Mesh(legGeo(), matDark));
    g.add(this.legR);

    // ---- 腕 (matBody: 上腕 + 前腕 + 手を 1 mesh、肩の group で振れる) ----
    // 右腕には銃を持つ (銃は matDark で別 mesh、armR の子)
    const armGeo = () => mergeGeometries([
      bakedGeo(new THREE.BoxGeometry(0.11, 0.3, 0.12), 0, -0.18, 0),    // 上腕
      bakedGeo(new THREE.BoxGeometry(0.1, 0.26, 0.11), 0, -0.45, 0.02), // 前腕
      bakedGeo(new THREE.BoxGeometry(0.09, 0.09, 0.11), 0, -0.61, 0.03), // 手
    ]);
    this.armL = new THREE.Group();
    this.armL.position.set(-0.4, 1.38, 0);
    this.armL.add(new THREE.Mesh(armGeo(), matBody));
    g.add(this.armL);
    this.armR = new THREE.Group();
    this.armR.position.set(0.4, 1.38, 0);
    this.armR.add(new THREE.Mesh(armGeo(), matBody));
    g.add(this.armR);
    // 銃 (armR の子なので腕の動きについてくる)
    const gun = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.09, 0.34), matDark);
    gun.position.set(0, -0.62, 0.18);
    this.armR.add(gun);
    // 銃口 (トレイサーの始点。armR の動き跟着)
    this.muzzle = new THREE.Object3D();
    this.muzzle.position.set(0, -0.62, 0.37);
    this.armR.add(this.muzzle);

    g.traverse(o => { if (o.isMesh){ o.castShadow = true; o.receiveShadow = true; o.userData.bot = this; } });
    // 倒れる向きを "撃たれた方向" で制御するため、yaw → pitch の順で回す (YXZ)。
    // 既定の XYZ だと pitch が世界 X 軸回りになり、倒れる方向が yaw に関係なく固定される
    g.rotation.order = 'YXZ';
    this.group = g;
    this.torsoMesh = torso;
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
    this.fallDir = null;
    this._fallYaw = null;
    this._aiming = false;
    this._heardId = 0;         // 連携 (回 41): 前のラウンドの音の記憶を消す
    this._flankFacing = false;
    this.group.rotation.set(0, this.yaw, 0);
    this.group.position.copy(this.entity.pos);
    this.group.visible = true;
    this.eyeMat.emissiveIntensity = EYE_GLOW;
    this.chestMat.emissiveIntensity = 2.2;
    this.legL.rotation.x = 0;
    this.legR.rotation.x = 0;
    this.armL.rotation.x = 0;
    this.armR.rotation.x = 0;
    this.armL.rotation.z = 0;
    this.armR.rotation.z = 0;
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
    const dx = this.threatPos.x - this.entity.pos.x;
    const dz = this.threatPos.z - this.entity.pos.z;
    if (dx * dx + dz * dz > 0.01) this.yaw = Math.atan2(dx, dz);
    return false;
  }

  // 撃たれた相手の視線を遮れる地点を探す (遮蔽物の陰)
  _findCover(world, threat){
    if (!raycaster) raycaster = new THREE.Raycaster();
    const e = this.entity;
    const tEye = new THREE.Vector3(threat.x, threat.y + 1.5, threat.z);
    const candEye = new THREE.Vector3();
    const toT = new THREE.Vector3();
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    let best = null, bestScore = Infinity;

    for (const box of world.colliders){
      box.getSize(size);
      box.getCenter(center);
      if (size.x < 0.5 && size.z < 0.5) continue; // 細い柱は遮蔽にならない
      if (center.y > 3) continue;                 // 高すぎる物 (2階通路) は地面の陰にならない
      let nx = center.x - threat.x, nz = center.z - threat.z;
      const len = Math.hypot(nx, nz);
      if (len < 1) continue;
      nx /= len; nz /= len;
      // 遮蔽物の反対側 (相手から遠い側) の地点
      const hx = size.x / 2, hz = size.z / 2;
      const ext = Math.abs(nx) * hx + Math.abs(nz) * hz;
      const px = center.x + nx * (ext + 0.9);
      const pz = center.z + nz * (ext + 0.9);
      if (Math.abs(px) > 33 || Math.abs(pz) > 33) continue; // マップ外は使わない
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

  // 視認チェック (視野の中 + 壁に遮られないか)
  _canSee(playerPos, world){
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
    const target = new THREE.Vector3(playerPos.x, playerPos.y + 1.4, playerPos.z);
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
      // 脚が抜けて折れる (膝が曲がって座る読み)。腕も抜けて垂れ、外側に開く
      this.legL.rotation.x = buckle * 1.0;
      this.legR.rotation.x = buckle * 0.7;
      this.armL.rotation.x = buckle * 1.1;
      this.armR.rotation.x = buckle * 0.8;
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
    const sees = player.alive && this._canSee(pPos, world);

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

    // ---- 撃たれたら遮蔽物へ ----
    if (this.pendingCover){
      this.pendingCover = false;
      if (!this.coverPos || this.coverT <= 0){
        const c = this._findCover(world, this.threatPos || pPos);
        if (c){
          this.coverPos = c;
          this.coverT = COVER_TIME + Math.random() * 1.3;
        }
      }
    }

    // ---- 移動目標 ----
    // 優先順位: 遮蔽物 > 攻撃 (視認) > 挟み (連携) > 最後に見た場所 > 撃つ音 > 巡回
    let target = null;
    let speed = PATROL_SPEED;
    let inCover = false;
    if (this.coverPos && this.coverT > 0){
      // 遮蔽物へ走る (動いている間は撃たない)
      inCover = true;
      speed = COVER_SPEED;
      this.coverT -= dt;
      target = this.coverPos;
      if (this.coverT <= 0 ||
          Math.hypot(target.x - e.pos.x, target.z - e.pos.z) < 0.7){
        this.coverPos = null;
        this.coverT = 0;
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
      const side = new THREE.Vector3(-toP.z, 0, toP.x).multiplyScalar(this.strafeDir);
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
      // 近づいたらプレイヤーへ向く ("見つけにいく")。見つけたら次のフレームで攻撃分支へ
      if (dist < FLANK_FACE) this._flankFacing = true;
    } else if (this.lastSeenPlayer && this.seeTimer > 0){
      // 最後に見た方向へ
      target = this.lastSeenPlayer;
      speed = CHASE_SPEED;
      if (target.distanceTo(e.pos) < 2) this.lastSeenPlayer = null;
    } else if (squad && squad.heardT > 0 && squad.heardFrom !== this.index && this._heardId !== squad.heardId){
      // ---- 撃つ音を聞いた (回 41 / I39): 聞いた場所へ向かう ----
      // 音は "聞いた瞬間の位置" (squad.heardPos)。自分の撃つ音は聞かない
      // (heardFrom = 自分)。着いたら (1.6m 以内) この音の追従をやめる。
      // 新しい音が鳴れば heardId が増えるので、また向かう。
      const hd = Math.hypot(squad.heardPos.x - e.pos.x, squad.heardPos.z - e.pos.z);
      if (hd <= HEAR_RADIUS){
        speed = CHASE_SPEED;
        target = squad.heardPos;
        if (hd < 1.6) this._heardId = squad.heardId;
      }
    } else {
      // 巡回
      const wp = this.waypoints[this.wpIndex];
      target = new THREE.Vector3(wp[0], 0, wp[1]);
      if (Math.hypot(target.x - e.pos.x, target.z - e.pos.z) < 1.5){
        this.wpIndex = (this.wpIndex + 1) % this.waypoints.length;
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
            // 側は "相方がすでにいる側" を選ぶ (近い側 = 早く挟まれる)。
            // 軸 = 接触ボット → プレイヤー。垂直側 (-az, ax) とその符号反転の 2 種。
            const partner = squad.bots[p];
            const ax2 = pPos.x - e.pos.x, az2 = pPos.z - e.pos.z;
            const al2 = Math.hypot(ax2, az2) || 1;
            const sx2 = -az2 / al2, sz2 = ax2 / al2;
            const rx = partner.entity.pos.x - pPos.x, rz = partner.entity.pos.z - pPos.z;
            squad.flankSide = (rx * sx2 + rz * sz2) >= 0 ? 1 : -1;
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

    // ---- 移動 ----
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
    moveEntity(e, world.colliders, dt, world.slopes);

    // ---- 狙い収束 (回 66 / I24 2 周目) ----
    // 視認を維持している間 (遮蔽物へ走っている間は除く) だけ aimT が積み、
    // 弾の広がりが aimSettleFactor 分だけ収束する。視認を失うと 0 へ戻る。
    // "のぞくのは安全、見つかり続けたら危険" — ラウンド 1 で初心者が生き残る
    // 決まり方で、後半のラウンドが危険になる理由。
    if (sees && !inCover) this.aimT += dt;
    else this.aimT = 0;

    // ---- 撃つ (見えていて、遮蔽物へ走っていないときだけ) ----
    this.fireT -= dt;
    if (sees && !inCover && this.reactT <= 0 && dist < FIRE_RANGE && this.fireT <= 0){
      // 撃つ間隔もラウンドが進むと短くなる (回 26)
      this.fireT = this.diff.fireMin + Math.random() * (this.diff.fireMax - this.diff.fireMin);
      this._shoot(player, world, effects);
    }

    // ---- 見た目 (歩く: 脚と腕が振れる。戦闘中は右手の銃が前を向く) ----
    const moveF = Math.min(1, Math.hypot(e.vel.x, e.vel.z));
    this.walkT += dt * Math.hypot(e.vel.x, e.vel.z) * 2.2;
    const swing = Math.sin(this.walkT) * 0.45 * moveF;
    this.legL.rotation.x = swing;
    this.legR.rotation.x = -swing;
    // 腕は脚と逆位相で振れる (左腕は常に歩く動き)
    const armSwing = Math.sin(this.walkT) * 0.38 * moveF;
    this.armL.rotation.x = -armSwing;
    // 戦闘中 (見えていて隠れていない) は右腕で銃を構える (横歩みしながら撃つ読み)。
    // 構えは lerp で滑らかに (dt*10 で ~0.1s で着く)
    this._aiming = sees && !inCover && dist < FIRE_RANGE;
    if (this._aiming){
      this.armR.rotation.x += (-1.35 - this.armR.rotation.x) * Math.min(1, dt * 10);
    } else {
      this.armR.rotation.x = armSwing;
    }
    this.group.position.set(e.pos.x, e.pos.y, e.pos.z);
    this.group.rotation.y = this.yaw;
    // 被弾ひるみ (回 52): 当たった時、体が少し後方に跳ねて戻る (倒れるのと同じ向き)。
    // ひるみが無ければ従来どおり 0
    this.group.rotation.x = this.flinchT > 0
      ? -FLINCH_PITCH * (this.flinchT / FLINCH_TIME)
      : 0;
  }

  _shoot(player, world, effects){
    // 銃口は右腕の動きに跟着する (armR の子)。getWorldPosition は親の world
    // matrix を更新してから読むので、腕の振れもそのままトレイサーの始点に出る
    const muzzleWorld = this.muzzle.getWorldPosition(_muzzleTmp);
    // 的はプレイヤーの胴の中心 (ヒット球の中心。回 66 修正): 従来は y+1.35 だった
    // が、ヒット球は y+1.0 中心・半径 0.42 なので、高く照準すると球の中心から
    // 0.35m ずれたままになる (余裕が 0.07m しか残らない)。
    const target = new THREE.Vector3(
      player.entity.pos.x,
      player.entity.pos.y + 1.0,
      player.entity.pos.z
    );
    // 向きは "銃口から" 計算する (回 66 修正): 従来は目の位置から計算していた
    // が、銃口は腕が前に出るので目から ~0.8m ずれている。レイと視線が並行のまま
    // ずれるため、ヒット球 (半径 0.42m) から距離によらず ~0.4m 系統的に外れ、
    // ボットの命中率が极低かった真因だった。
    const dir = target.sub(muzzleWorld).normalize();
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

    // プレイヤーまでの距離 (球で代用: 胴体の中心まで)
    const toPlayer = new THREE.Vector3(player.entity.pos.x, player.entity.pos.y + 1.0, player.entity.pos.z).sub(muzzleWorld);
    const playerDist = toPlayer.length();
    const tca = toPlayer.dot(dir);
    const d2 = toPlayer.lengthSq() - tca * tca;
    const playerHit = tca > 0 && d2 < 0.42 * 0.42 && playerDist < worldDist;

    const end = muzzleWorld.clone().addScaledVector(dir, Math.min(worldDist, playerDist, 80));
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
      effects.spark(end, dir.clone().negate(), 6);
    } else if (worldHits.length){
      const h = worldHits[0];
      // InstancedMesh の場合は instanceMatrix を通してから matrixWorld を通す
      let normal;
      if (h.face){
        normal = h.face.normal.clone();
        if (h.object.isInstancedMesh && h.instanceId !== undefined){
          const im = new THREE.Matrix4();
          h.object.getMatrixAt(h.instanceId, im);
          normal.transformDirection(im);
        }
        normal.transformDirection(h.object.matrixWorld);
      } else {
        normal = dir.clone().negate();
      }
      effects.spark(h.point, normal, 6);
    }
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
      this.heardT = 0;
      this.heardFrom = -1;
      this.heardId = 0;
    },
  };
}
