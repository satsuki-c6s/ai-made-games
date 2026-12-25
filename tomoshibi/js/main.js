// 灯守の剣 — 第1回 土台
// 夜の城下町と灯台の塔。剣士一人が、鎧の魔物の兵の大軍を斬り進む。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import * as BufferGeometryUtils from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------- 5 色 (NOTES.md の決定) ----------
const C_YOMIKON = 0x10182e; // 読 Kon: 夜空・霧・地面の暗部
const C_SUMIKON = 0x2a3352; // 墨 Kon: 家・城壁
const C_TOUKA   = 0xff9440; // 灯花: 炎・剣の火・火花
const C_YAEKIN  = 0xffd98a; // 八重金: 窓・提灯・HUD
const C_ROEN    = 0x7fe8d8; // 路縁: 剣士の襟・剣の芯
const C_EYE     = 0xff2418; // 敵の兜の細い横長の切れ目 (赤く光る・I59)

// ---------- 定数 ----------
const PLAYER = { speed: 6.5, accel: 26, decel: 32, hpMax: 100, radius: 0.5 }; // accel: 最高速まで約 0.25 秒・decel: 止まり約 0.2 秒 (I03)
const TOWER = { hpMax: 500 };
// I101 (3 周目): 大軍 — 实例 480・開始 280 体。ステージが始まってすぐ
// 100 体以上が同時にいる (RULES)。bench(150) でも空き实例が足りるよう
// capacity を 400 から 480 に上げた (ふつうの遊びの上限は 300 のまま)。
const ENEMY = { capacity: 480, start: 280, speedMin: 1.9, speedMax: 2.7,
                touchDist: 1.5, touchDamage: 4, touchCd: 0.9,
                // I09: 一部の兵は塔を狙う (塔の台座で取り付いて間隔を置いて塔を傷つける)
                // I101: 兵が増えたので割合を 0.15 → 0.09 に下げた — 塔を削られる
                // 速さは 160 体のときと同じくらいに保つ (280 × 0.09 ≈ 24 体)。
                towerRatio: 0.09, towerDamage: 2, towerHitCd: 1.5, towerStopR: 9.5,
                // I42 (2 周目): 兵に体力 — 1 振りで倒れない (通常 1 / 強い当たり 2 の傷)。
                // なぎ払い (K) と光の解放 (L) は従来どおり 1 振りで倒す (大きな技の価値を残す)。
                hp: 3, dmgStrong: 2 };
// 大軍の波 (I11): 兵は門や通りの奥の「闇の口」から波になって出てくる。
// 生きている敵が minAlive を下回ったら、次の波 (size 体) が闇の口からやってくる。
// I60 (2 周目): 波は 1 回に全部出さず、列 (column 体) ごとに colGap 秒の間隔で
// 門と通りの奥を交替で出してくる — 「波になってやってくる」を列のかたまりで見せる。
// 後の波は一段強くなる (waveBias / spawnColumn の速さ): 弓兵と盾兵の割合が増え、
// 少し速く歩く (上限 +25%)。将は出るとき護衛の列 (escort 体) を従える。
const WAVE = { size: 70, minAlive: 100,
               column: 24, colGap: 1.15, escort: 14 };
// I11 (3 周目): 列が出る前 (この秒数から) に闇の口が蠢く — 口から火の粉が立ちのぼり、
// 「次の列はここから来る」が見える (既存の粒プールだけ・draw call 増えない)。
const WAVE_TELE = 0.55;
// I11 (3 周目): 後の波は一段大きくなる — 波の番が増えると size が少し増える
// (上限 +28・波 8 で 98 体) で、列の間隔も少し詰まる (下限 0.85 秒)。
// minAlive 100 のまま — 倒すと次が来て、いつも 100 体以上は従来どおり。
function waveSize() { return WAVE.size + Math.min(28, Math.max(0, waveNo - 1) * 4); }
function waveGap() { return Math.max(0.85, WAVE.colGap - Math.max(0, waveNo - 1) * 0.03); }
// I11 (4 周目): 波の形 — 波の番で 3 種類を巡る。
//   0 くさび (従来どおり・門と通りの奥を交替で 1 列ずつ) /
//   1 挟撃 (列を 2 つに分けて門と通りの奥が同時に 나오는) /
//   2 箭の雨 (細くて長い列・弓兵の割合が多い)。
// 1 波目はなじみのくさびのまま。護衛の列は常にくさび (門から)。
let waveType = 0;
// 将 (I11): ステージ 1 で 200 体倒すと出る、兵より大きく強い兵。倒すとステージの終わり。
// I23: 2 つの攻撃 — 前への突進 (遠い時に) と周りへの薙ぎ払い (近い時に)。
// どちらも「構えを見せてから」出す (ART「攻撃の前に構えを見せる」)。
const CAP = { hp: 40, scale: 2.4, speed: 1.7, stopR: 2.8, strikeR: 4.4,
              damage: 12, windup: 0.7, recover: 0.7, kbScale: 0.12,
              atkCd: 1.2,          // 攻撃と攻撃の間隔 (秒・囲まれても剣士が動ける)
              charge: { minD: 6.0, windup: 0.85, speed: 13, damage: 14,
                        r: 2.1, recover: 0.8, cancelD: 22 }, // 走る時間は距離に合わせる (0.3〜0.9 秒)
              sweep:  { windup: 0.7, dur: 0.42, radius: 5.6, damage: 12, recover: 0.8 },
              impactShake: 0.09, impactShakeDur: 0.22 }; // I71 (2 周目): 突進の着地の揺れ (小さく短く)
// I11 (3 周目): 将の仕上げ — 名乗りカード / 帯の上の名札 / 帯の金の枠 / 着地の残光。
// CAP の骨格 (hp・scale・2 つの攻撃) は 1 字も変えていない。
const CAP3 = {
  cardDur: 2.8,        // 名乗りカードの表示時間 (秒・0.4 秒の出し入れの transition)
  plateW: 2.0, plateH: 0.5, plateY: 0.56, // 帯の上の名札 (鬼角) の大きさと高さ
  frameOpacity: 0.3,   // 帯の枠 (八重金・地より一回り大きい面)
  landGlowR: 3.0,      // 着地の残光の半径 (固定 — 衝撃波の輪と違い広がらない)
  landGlowPeak: 0.3,   // 残光の峰の不透明度
  landGlowRise: 0.15,  // 峰まで立ちのぼる時間 (秒)
  landGlowDur: 0.9,    // 残光の全長 (秒・ゆっくり消える)
};
// ステージ (I28): 3 つのステージ。goal 体倒すとボスが出る。
//   1「町の通り」 200 体 → 将 1 体
//   2「城外の壁と橋」 250 体 → 将 2 体 (城の壁と橋の環境は次の回・今は同じ町を使う)
//   3「夜の王の城」 200 体 → 夜の王 (倒すと勝ち)
const STAGES = {
  1: { name: '町の通り', goal: 200, captains: 1, king: false },
  2: { name: '城外の壁と橋', goal: 250, captains: 2, king: false },
  3: { name: '夜の王の城', goal: 200, captains: 0, king: true },
};
// ステージの始まりの表示 (I35): 名前と目当てを 2 秒ほど大きく出す。
// 表示のあいだ遊びは止まる (dt=0) が、カメラは動き続ける (視点の飛び移りなし)。
// Enter かクリックか他のキーで飛ばせる。getState() の phase は 'intro' を映す。
const INTRO = { dur: 2.0 };
// 夜の王 (I28・I29): ステージ 3 のボス。将より大きく強い。冠と光る玉を頭に載せる。
// 攻撃の型は 3 つ (I29): どの型も前に構えか印を見せる。
//   0 闇の衝撃 (薙ぎ払い): 構えの間に範囲の輪が広がり、出し終わったら周り全体が当たる。
//   1 黒い火の玉: 構えの間に頭に火の玉が溜まり、剣士めがけて飛ぶ玉を放つ (回避で避けられる)。
//   2 素早い踏み込み: 構えの間に地面に踏み込みの筋印が出り、剣士へ素早く突進する。
// 体力が半分を切ると型が変わる (速くなる・赤く光る・兵を呼ぶ) — RULES「夜の王」の要求。
const KING = {
  hp: 150, scale: 3.4, speed: 1.5, stopR: 3.8, kbScale: 0.05,
  windup: 1.1,          // 構えの見せ方 (闇の衝撃: 橙に光る・範囲の輪が広がる)
  sweepDur: 0.55,       // 薙ぎ払いの旋回の時間
  sweepR: 8.5,          // 薙ぎ払いの範囲 (回避か範囲外で避けられる)
  damage: 18, recover: 1.0, cd: 2.0,
  // I29: 黒い火の玉 (型 1)
  ballWindup: 0.95,     // 構え (頭に玉が溜まる)
  ballCount: 3,         // 放つ玉の数 (間に合えば横にずらして避けられる)
  ballSpread: 0.34,     // 玉の広がり (ラジアン・真ん中の玉は剣士めがける)
  ballFollow: 0.5,      // 放ったあとの収めの時間
  // I29: 素早い踏み込み (型 2)
  dashWindup: 0.75,     // 構え (地面に筋印が出る)
  dashDur: 0.42,        // 踏み込みの時間
  dashSpeed: 16,        // 踏み込みの速さ (m/s・約 6.7 m 進む)
  dashR: 2.4,           // 通りかかった時の当たり (1 回だけ)
  dashDamage: 14,
  dashRecover: 0.8,
  // I29: 体力が半分を切ったあとの変化
  halfCd: 1.1,          // 次の攻撃までの間隔 (前は 2.0 + random)
  summonOnHalf: 16,     // 半分を切った moment に呼ぶ兵の数
  summonEvery: 12,      // 後半の定期的な呼び兵の間隔 (秒)
  summonN: 6,           // 定期的に呼ぶ兵の数
  dmgNormal: 2, dmgStrong: 5, dmgHeavy: 6, dmgSpecial: 20, // 剣の振り・強攻撃・必殺での傷
};
// I28 (3 周目): 夜の王戦いの仕上げ — 遊びは変えない (粒・輪・灯は既存のプール使い回し)。
//   オーラ: 王が生きているあいだまわりに暗い火の粉がゆっくり立ちのぼる (後半は熱い赤・少し密に)。
//   怒りの moment: 体力半分以下で暗い赤の輪 + 出来事の灯 + 立ちのぼる粒 (バナーと叫びの上に乗せる)。
//   勝ちのカウントダウン: 王の倒れた所から粒がゆっくり立ちのぼる (光の柱の上に乗せる)。
const KING3 = {
  auraEvery: 0.22,     // 前半のオーラ粒の間隔 (秒)
  auraHalfEvery: 0.15, // 後半のオーラ粒の間隔 (秒・少し密に)
  auraR: 2.6,          // まわりで立ちのぼる半径 (王の体のまわり)
  auraLife: 1.1,       // 粒の寿命 (秒)
  enrageRingR: 11.0,   // 怒りの moment の輪の広がり (外側)
  winMoteEvery: 0.24,  // 勝ちのカウントダウンの粒の間隔 (秒)
  // I29 (3 周目): 攻撃の型の仕上げ — 玉の溜まりへの粒 / 薙ぎ払いの火花 / 着地の残光
  chargeEvery: 0.07,    // 火の玉の構えで玉へ集まる粒の間隔 (秒)
  chargeR: 1.9,         // 集まる粒の半径 (頭のまわり)
  chargeLife: 0.34,     // 集まる粒の寿命 (秒) — まさに頭に届く速さ
  spinSparkEvery: 0.09, // 薙ぎ払いの旋回中に散る火花の間隔 (秒)
  landGlowR: 3.0,       // 踏み込みの着地の残光の輪の半径 (固定)
};
const _cKingAura = new THREE.Color(0x8a2f1a);  // 前半のオーラ (暗い赤の残り火)
const _cKingAura2 = new THREE.Color(0xd84a20); // 後半のオーラ (熱い赤 — _kingTint2 と同じ読み方)
// 大きな魔物 (I26): ステージ 2 の波の途中で出てくるとても大きな敵。
// 地面を叩く範囲攻撃 — 叩く前に地面に範囲の印を約 1 秒出す (外か印の外で避けられる)。
// 体力が多く、強攻撃 (K) でひるむ。出現と倒れ方は将の枠 (DIE_BIG) をそのまま使う。
const BRUTE = {
  hp: 60,            // 体力が多い (兵 3・将 40)
  scale: 3.0,        // とても大きい (将 2.4・夜の王 3.4 のあいだ)
  speed: 1.35,       // 歩く速さ (兵よりゆっくり — 重い)
  stopR: 4.6,        // この距離まで来たら止めて叩く構えに入る
  atkCd: 2.4,        // 叩く間隔 (秒)
  markDur: 1.0,      // 地面の範囲の印が出る時間 (約 1 秒)
  markR: 4.8,        // 叩く範囲の半径 (印の外側は避けられる)
  slamDamage: 14,    // 叩きを受けた傷 (回避・無敵・光の解放で防げる)
  recover: 1.2,      // 叩いた後の収め (隙が生まれる)
  kbScale: 0.05,     // 吹き飛ばし (重い — ほとんど動かない)
  heavyDamage: 6,    // 強攻撃 (K) の傷
  heavyStun: 0.9,    // 強攻撃でひるむ時間 (構えを中断する)
  specialDamage: 15, // 光の解放 (L) の傷
  count: 2,          // ステージ 2 で波の途中で出す数
};
// I29: 黒い火の玉の粒 (数を決めて使い回し — ART「粒は数を決めて使い回す」)
const KBALL = {
  cap: 6, speed: 11, dmg: 12, life: 3.4, hitR: 0.75, r: 0.4, trailGap: 0.06,
};
// 戦っている状態か (play と boss は同じように遊ぶ — I28)
function isFighting() { return S.phase === 'play' || S.phase === 'boss'; }
// 囲みと斬りかかり (I12): 兵は剣士を囲む輪に分散し、近くの数体だけが順に構えて斬る。
// 他の兵は少し離れた輪を回る。剣士が動けなくならない数が上限。
// I61 (2 周目): 輪を 2 段にした — 攻撃に加わらない兵は外の輪 (ringMin〜ringMax) を
// 回って少し離れて囲み、呼ばれた数体だけが中へ駆け寄って順に構える。昇格は間隔ごとに
// promotePerTick 体ずつ (攻撃は 2 体ずつ、間隔をはさんで — 「順に」のリズム)。
// 剣士が動けなくならない: 同時に斬れるのは maxAttackers まで・駆け寄りは全速だが
// 剣士 (6.5 m/s) には追いつけない・逃げられたら取り消して輪へ戻る。
const SIEGE = {
  engageR: 9.5,       // この距離の兵から攻撃に参加させる (外の輪から呼び出す)
  maxAttackers: 4,    // 同時に斬りかかる兵の数 (囲まれても動ける)
  promotePerTick: 2,  // 間隔ごとに呼び出す最大数 (I61・攻撃は 2 体ずつのリズム)
  queueInterval: 0.45, // 順に構える間隔 (秒)
  windup: 0.5,        // 構えを見せる時間 (ART「攻撃の前に構えを見せる」)
  strikeR: 2.8,       // 斬る届く距離
  recover: 0.55,      // 斬ったあと動かない時間 (秒)
  ringMin: 5.5,       // 攻撃に加わらない兵の輪の半径の最小 (I61・少し離れて回る)
  ringMax: 8.5,       // 攻撃に加わらない兵の輪の半径の最大
  // I12 (3 周目): 順に斬りかかりの仕上げ — 1 組の 2 体は同時にではなく
  // stagger 秒はさんで斬る (2 体目が待って斬る)。輪は呼吸する (brAmp/brW)。
  stagger: 0.22,      // 組の 2 体目の斬りかかりまでの待ち (秒)
  breathAmp: 0.7,     // 輪の呼吸の振幅 (m・内側は 4.8 m で斬る届く範囲の外)
  breathW: 0.65,      // 輪の呼吸の角速度 (rad/s・周期 約 9.7 秒)
  // I12 (4 周目): 轮换の仕上げ — 斬り終えた兵は reCdMin〜reCdMax 秒、再び呼び出せない
  // (攻撃の組が輪の上を交代で回る —「順に」のリズムが読みやすく、剣士に息継ぎの隙が生まれる)。
  // angleMem: 直近に呼び出した方面をこの秒数だけ覚えておき、次の呼び出しは違う方面を
  // 優先する (囲みが回転する — 同じ方面からいつも来ない)。
  reCdMin: 1.6,       // 再昇格までの最小の待ち (秒)
  reCdMax: 2.8,       // 再昇格までの最大の待ち (秒)
  angleMem: 1.3,      // 呼び出しの方面を覚える秒数
};
// 弓兵 (I20): 離れた所から矢を撃つ兵。撃つ前に構えて光らせ (ART「攻撃の前に構えを見せる」)、
// 矢は見える速さで飛ぶ (火の矢)。回避 (Space) や移動でよけられる。輪には加わらない。
const ARCH = {
  ratio: 0.10,        // 生まれる兵のうち弓兵の割合
  standoffMin: 8,     // これより近かったら下がる
  standoffMax: 14,    // これより遠かったら近づく
  range: 20,          // 撃つ届く距離
  windup: 0.85,       // 撃つ前に構えて光る時間 (目印)
  recover: 0.5,       // 撃ったあと動かない時間
  cdMin: 2.4, cdMax: 3.6, // 撃つ間隔 (秒)
  arrowSpeed: 13,     // 矢の速さ (m/s・見える速さ)
  arrowDmg: 6,        // 矢の傷
  arrowLife: 2.6,     // 矢の寿命 (秒)
  arrowCap: 48,       // 矢の粒のプール (使い回し)
  arrowHitR: 0.55,    // 剣士への当たり (水平距離)
};
// 弓兵 3 周目 (I20): 構えと火の矢の仕上げ — 掛けた光の矢 / 火の矢の残光の粒 /
// 剣で矢を打ち落とす。骨格 (ARCH の間隔・構え・火の矢・回避の無敵枠) は 1 字も変えない。
const ARCH3 = {
  nockScale: 0.62,     // 掛けた光の矢の大きさ (飛ぶ矢の geometry に対し)
  trailEvery: 0.085,   // 飛ぶ矢の残光の粒を散らす間隔 (秒)
  trailLife: 0.26,     // 粒の寿命 (秒)
  deflectR: 2.6,       // 剣で矢を打ち落とす半径 (m)
  deflectArcCos: 0.25, // 打ち落とす前の弧 (cos しきい値 ≈ 前方 ±75°)
  deflectGain: 0.02,   // 打ち落とした時の必殺ゲージ (少しだけ溜まる)
};
// 盾兵 (I22): 前からの通常攻撃を盾で防ぐ兵。強攻撃 (4 段目・なぎ払い) か
// 横・後ろからで盾が崩れてひるむ (ひるんでいる間は通常攻撃で倒せる)。
const SHLD = {
  ratio: 0.12,        // 生まれる兵のうち盾兵の割合
  blockArcDeg: 110,   // 正面 ±blockArcDeg/2 (計 110°) からの通常攻撃を防ぐ
  turn: 2.0,          // 歩きながらの旋回速度 (rad/s・剣士が r≈3 m で回ると 2.2 → 回り込めば横・後ろから当たる)
  breakStun: 1.8,     // 盾が崩れてからひるむ時間 (秒)
  blockPush: 0.35,    // 防いだ時盾兵が少し後ずさる距離 (m)
  // I70 (2 周目): 防いだ・崩した時の手応えと、盾の上げ下げ
  flashTime: 0.18,    // 盾が光る時間 (秒・防いだ時と崩した時)
  upSpeed: 5.0,       // 盾の上げ下げの速さ (0→1 で 0.2 秒・崩れたら落ち、直ったら上がる)
  blockHitstop: 0.02, // 防いだ時の tinyStop (金属が当たる手応え・強い当たりより小さい)
  blockShakeAmp: 0.045, blockShakeDur: 0.1, // 防いだ時の小さな揺れ (強い揺れは上書きしない)
  speedScale: 0.85,   // 盾兵は少し遅い (盾を持つ・回り込めば横・後ろから当たる)
};
// 盾兵 (I22) 3 周目: 防ぎの手応えと盾の状態の読み方の仕上げ。
// SHLD の骨格 (正面 ±55° の防ぎ・強攻撃か横・後ろで崩れる・盾の上げ下げ I70)
// はそのまま乗せる — ここの定数だけが今回の足し物。
const SHLD3 = {
  dustAt: 0.22,       // 盾が地面に落ちる時の埃の立ち方 (shldUp の しきい値・0 = 地面)
  dustN: 7,           // 盾が落ちた moment の埃の粒の数 (既存の粒プール)
  glintN: 3,          // 防いだ時の金の煌めきの粒の数 (盾の面に残る「金属の鳴り」)
  crackR: 0.52, crackG: 0.45, crackB: 0.40, // ひるんでいる間の盾の割れた色 (暗い錆)
  backCos: -0.3,      // 後ろからの通常攻撃の しきい値 (cos ≈ 107° より後ろ)
  backStagger: 0.28,  // 後ろからの通常攻撃でのよろめきの時間 (秒・hitT の枠)
};
// 通常攻撃の 4 段: 段ごとに振り方と当たる範囲が違う。4 段目は強く前へ出る。
// I03 4 周目: arcOff = 当たり扇の偏向 (度) — 当たる範囲が振る向きについていく
// (2 段目は右へ振り切る → 右へ・3 段目は左へ → 左へ。扇の中心だけ回すので
//  振りアニメ (animateArm) の振る向きと当たる向きが一致する)。lungePush = 振り
//  のあいだ足される前への加速度 (m/s²) + lungeHold (秒) — 4 段目の踏み込みが
//  当たり (t 0.45) まで運ばれる (単発の impuls だけだと当たり前に減衰する)。
const ATTACKS = [
  { dur: 0.30, range: 3.2, arcDeg: 100, lunge: 0 },   // 1 段目: 斬り下ろし
  { dur: 0.30, range: 3.4, arcDeg: 120, lunge: 0, arcOff: 22 },   // 2 段目: 左から右へ横斬り (当たりは振る方へ)
  { dur: 0.32, range: 3.5, arcDeg: 130, lunge: 8, arcOff: -22 },  // 3 段目: 右から左へ逆らう (当たりは左へ)
  { dur: 0.44, range: 4.2, arcDeg: 150, lunge: 16, strong: true, lungePush: 26, lungeHold: 0.24 }, // 4 段目: 大きな振り下ろし (強い当たり + 強い踏み込み)
];
const CHAIN_WINDOW = 0.5; // 振り終えてから次を押せる時間 (遅いと 1 段目に戻る)
const CHAIN_HIT_BONUS = 0.18; // I03: 当たった振り Extra の窓 (4 段の流れを続けやすく)
const LUNGE_DECAY = 6;    // 前転びの速度の減衰 (1 秒で消える速さ)
// 回避 (I13): 短く素早く移動し、その間は傷を受けない。終了から 0.6 秒後に再び使える。
// I62 (2 周目): 残像を密に (0.04 秒ごと・寿命 0.42 秒) + 道しるしの光の粒 (0.03 秒ごと)
// I13 (3 周目): バースト曲線 (速さ hi → lo・平均は 1.0 で総距離は従来と同じ 3.6 m) +
// 回避の途中で少し方向を変えられる (steer: 每秒の上限ラジアン)。
// I13 (4 周目): ghostDrift — 残像が後方へ流れる速さ (m/s・帯のように溶ける)
const DODGE = { dur: 0.28, speed: 13, cd: 0.6, hi: 1.45, lo: 0.55, steer: 2.6, ghostEvery: 0.04, ghostLife: 0.42, trailEvery: 0.03, ghostDrift: 0.5 };
// 強攻撃 (I14): K か右クリックで周りをなぎ払う。振る前に少し構える (0.2 秒)。
// 通常攻撃の途中から続けて出せる。当たった兵は外へ大きく飛ばす。
// 盾兵 (I22) はなぎ払いで盾が崩れる (resolveHeavyHits 参照)。
// I63 (2 周目): 地面の衝撃波の輪 (なぎ払いの範囲とタイミングを見せる・表示中だけ draw call +1)
// と、回避で構えを取り消す (囲まれた中の出し方) と、将の構えの中断を追加。
const HEAVY = { windup: 0.2, dur: 0.42, range: 4.6, kb: 13, capDamage: 4, lunge: 5,
                hitstop: 0.06, shakeAmp: 0.18, shakeDur: 0.18, ringDur: 0.3 };
// I14 (3 周目): 強攻撃の仕上げ — 構えの集光の粒 + 振りの音 + 当たり数に比例する止めと揺れ
// + 盾崩しでもゲージが少し溜まる。HEAVY の骨格 (windup 0.2 / dur 0.42 / range / kb 13 /
// 衝撃波の輪 I63 / 回避での構え取り消し / 通常攻撃からの連結) はそのまま乗せる。
const HEAVY3 = { chargeN: 14, chargeR: 1.7, chargeLife: 0.24,
                 hsPerHit: 0.07, hsMax: 0.6, shakePerHit: 0.06, shakeMax: 0.5 };
// 必殺 (I15): 光の解放 — ゲージが満ちている時だけ L で周りの広い範囲の敵をまとめて倒す。
// 剣士から広がる光の輪と柱。画面は 0.3 秒以上かけて明るく、ゆっくり戻す (明滅させない)。
// I64 (2 周目): 光の加護 (解放の最中は傷を受けない) + 地面の光の残光 (ゆっくり戻す) +
// 地面から立ちのぼる光の粒 + ゲージが満ちた時のやわらかな知らせの音。
const SPECIAL = {
  gainKill: 0.02,    // 敵 1 体を倒した時のゲージ増 (50 体で満ちる)
  gainWounded: 0.007, // I42: 倒さなかった当たりでも少し溜まる (兵に体力が上がった分)
  gainCapHit: 0.12,  // 将に当てた時のゲージ増
  radius: 14,        // 解放の範囲 (周りの広い範囲)
  capDamage: 15,     // 将への傷 (兵は 1 発で倒れる)
  kb: 7,             // 吹き飛ばしの速さ (外へ)
  charge: 0.45,      // 構えの時間 (画面はこの時間かけて明るくなる)
  release: 0.55,     // 解放 (振り下ろし) の時間
  fade: 1.3,         // 画面がゆっくり戻す時間
  glowIn: 0.2,       // I64: 残光が明るくなる時間 (明滅させない)
  glowHold: 0.5,     // I64: 残光が峰を保つ時間
  glowOut: 2.0,      // I64: 残光がゆっくり戻す時間
  glowPeak: 0.5,     // I64: 残光の峰の不透明度 (光のたまりより柔らかく)
  motes: 34,         // I64: 地面から立ちのぼる光の粒の数 (既存の粒プール) — I45 2周目: 22 → 34
};
// I16 (3 周目): 剣士の形と動きの仕上げ — 首のグループ (頭が独立して動く) +
// 走る時の腰の揺れ + 肩当てが腕に跟着 + なぎ払いの続き (振りの終りを滑らかに戻す)。
// 部品の骨格と前の週の姿勢 (脚・胴・腕・襟裾・提灯・よろめき・回避姿勢) はそのまま乗せる。
const POSE3 = {
  headRunLean: 0.09,  // 走る時に頭が前へ傾く量 (ラジアン)
  headBob: 0.035,     // 走る時の頭の上下の揺れ (ラジアン)
  headIdleW: 0.8,     // 止まっている時の頭のゆるい揺れの速さ (rad/s)
  hipSway: 0.05,      // 走る時の腰の横揺れ (ラジアン)
  sodeSwing: 0.12,    // 走る時の肩当ての跟着の振幅 (ラジアン)
  settleStart: 0.6,   // なぎ払いの続きの始まり (振りの割合 t)
};
// I15 (3 周目): 光の解放の仕上げ — 構えの収縮の輪 (解放は広がる・構えは集まる — 鏡の文法)
// + 構えの刃へ集まる光の粒 + 解放の 2 本目の柱 (灯花・細い・少し遅れて立ちのぼる)。
// SPECIAL の骨格 (radius 14 / charge 0.45 / release 0.55 / fade 1.3 / 残光の枠) はそのまま乗せる。
const SPECIAL3 = {
  ringR: 5.5,        // 収縮の輪の始まる半径 (m)
  ringR2: 4.0,       // 2 本目 (灯花) の始まる半径
  ringMin: 0.6,      // 収縮の終わり (刃の所)
  ringPeak: 0.55,    // 収縮の輪の峰の不透明度 (k² で立ちのぼる)
  ringPeak2: 0.4,
  ringDelay2: 0.12,  // 2 本目は少し遅れて始まる (灯花は路縁を追う)
  motes: 20,         // 構えの刃へ集まる粒の数 (既存の粒プール)
  moteR: 2.8,        // 集まる粒の始まる半径
  moteLife: 0.42,    // 粒の寿命 (約 0.45 秒の構えに届く速さ)
  pillar2Delay: 0.1, // 2 本目の柱の遅れ
  pillar2Peak: 0.5,  // 2 本目の柱の峰の不透明度
  // I45 (3 周目): 2 本目の粒の波 — 解放の少し後に地面沿いに光の粒の輪が広がる
  //   (既存の粒プールの使い回し — draw call は増えない。1 回の出来事・明滅しない)。
  //   (名前は secondWaveAt / secondWaveCount — 「wav」で始まる名前にしない: 音の file
  //    検査 (test_i90/test_i139 の拡張子の正規表現) に引っかかるため。)
  secondWaveAt: 0.38,     // 2 本目の波の遅れ (秒)
  secondWaveCount: 26,    // 2 本目の波の粒の数
};
// ---------- 武器の育ち (I18) ----------
// 武器はゲームの通しの倒した数で育つ: 剣 (0) → 大剣 (150) → 槍 (350) → 炎の大鎌 (550)。
// 替わる時は光の輪・大きな表示・音で知らせる。武器ごとに振り方・届く範囲・技が違う。
// 大剣の 4 段: 振りが遅く (dur が長い)、届く範囲が広く、4 段目は叩きつけ (slam)。
const GS_ATTACKS = [
  { dur: 0.44, range: 4.3, arcDeg: 110, lunge: 0 },                    // 1 段目: 重い振り下ろし
  { dur: 0.44, range: 4.5, arcDeg: 130, lunge: 0 },                    // 2 段目: 横に払う
  { dur: 0.48, range: 4.7, arcDeg: 140, lunge: 9 },                    // 3 段目: 逆らう (少し前へ)
  { dur: 0.66, range: 5.8, arcDeg: 160, lunge: 15, strong: true, slam: true }, // 4 段目: 叩きつけ
];
// 槍の 4 段 (I24): 長く前へ届く突き + 回して周りを払う技。
// thrust = 突き (細長い範囲・前へ出る)・spin = 旋回払い (arcDeg 360 = 全方向)。
// hitAt = 当たりの判定を行う振りの割合 (無ければ 0.45)。
const SP_ATTACKS = [
  { dur: 0.34, range: 5.6, arcDeg: 42,  lunge: 5,  thrust: true, hitAt: 0.5 },                 // 1 段目: 素早い突き
  { dur: 0.38, range: 4.8, arcDeg: 150, lunge: 0 },                                            // 2 段目: 横に払う
  { dur: 0.44, range: 6.4, arcDeg: 36,  lunge: 12, thrust: true, strong: true, hitAt: 0.52 }, // 3 段目: 強い突き (吹き飛ばし)
  { dur: 0.56, range: 5.2, arcDeg: 360, lunge: 6,  spin: true, strong: true, hitAt: 0.4 },   // 4 段目: 旋回払い (全方向)
];
// I24 (2 周目): 突きは通路判定 — 前の一直線に長く届き、まっすぐ並んだ兵を刺し通す。
// 扇 (arcDeg) ではなく「前への距離 × 横の広さ」で当たる所を決める (槍の形そのもの)。
const SP_THRUST_WIDTH = 1.2; // 突き通路の半幅 (m・囲みの輪 2.2〜4.8 m の中に収まる幅)
const SP_THRUST_BEHIND = 0.6; // 剣士の少し後ろまで刺せる (通り過ぎた兵も届く)
// 炎の大鎌の 4 段 (I30): 大きく回して周りを焼く技 + 振りに炎の帯。
// burn = 旋回の当たり時に剣士のまわりに炎の粒の輪が立ちのぼる (既存の粒プール・draw call 増えない)。
// trailHot = 軌跡の帯が炎色になる (剣と路縁の帯と区別する)。
const SC_ATTACKS = [
  { dur: 0.36, range: 4.6, arcDeg: 150, lunge: 0 },                                            // 1 段目: 大きく払う
  { dur: 0.38, range: 4.8, arcDeg: 160, lunge: 0 },                                            // 2 段目: 逆らって払う
  { dur: 0.46, range: 5.2, arcDeg: 170, lunge: 10, strong: true },                             // 3 段目: 強い薙ぎ (吹き飛ばし)
  { dur: 0.62, range: 5.8, arcDeg: 360, lunge: 6, spin: true, strong: true,                    // 4 段目: 大旋回 (周りを焼く)
    burn: true, hitAt: 0.4 },
];
// I30 (2 周目): 燃焼 — 大鎌の大旋回 (def.burn) が将と夜の王に火を付ける。
// 体から炎の粒が立ちのぼり、少し後に燃焼ダメージ (兵は 1 振りで倒れるので必要ない)。
// 「大きく回して周りを焼く技」を数字でも出す (前の周は粒の目印だけだった)。
const BURN = { dur: 1.2, dmgAt: 0.55, dmg: 2, sparkEvery: 0.055 };
// I67 (2 周目): heavySwing = 重い振り (ゆっくり持ち上げて速く振る・大剣だけ)。
// ring1 / ring2 = 替えの光の輪と柱の色 (武器ごとに灯の色を変える)。
const WEAPONS = {
  sword:      { name: '剣',       attacks: ATTACKS,    heavyRange: HEAVY.range, tipY: 1.375, baseY: 0.18, flameScale: 1,    ring1: C_YAEKIN, ring2: C_ROEN },
  greatsword: { name: '大剣',     attacks: GS_ATTACKS, heavyRange: 5.4,         tipY: 2.3,   baseY: 0.35, flameScale: 1.4,  ring1: C_YAEKIN, ring2: C_ROEN, heavySwing: true },
  spear:      { name: '槍',       attacks: SP_ATTACKS, heavyRange: 5.2,         tipY: 2.7,   baseY: 0.6,  flameScale: 1.15, ring1: C_ROEN,   ring2: C_YAEKIN },
  scythe:     { name: '炎の大鎌', attacks: SC_ATTACKS, heavyRange: 5.6,         tipY: 2.6,   baseY: 0.55, flameScale: 1.6,  ring1: C_TOUKA,  ring2: C_YAEKIN, trailHot: true, trailLife: 0.34 }, // I30 (2 周目: 炎の帯は長く残る)
};
const WEAPON_PATH = [
  { kind: 'sword',      at: 0 },
  { kind: 'greatsword', at: 150 },
  { kind: 'spear',      at: 350 },
  { kind: 'scythe',     at: 550 },
];
function weaponForKills(kills) {
  let kind = 'sword';
  for (const w of WEAPON_PATH) if (kills >= w.at && WEAPONS[w.kind]) kind = w.kind;
  return kind;
}
function nextWeaponInfo(kills) {
  for (const w of WEAPON_PATH) {
    if (w.at > kills && WEAPONS[w.kind]) return { kind: w.kind, at: w.at, name: WEAPONS[w.kind].name };
  }
  return null;
}
function curWeapon() { return WEAPONS[S.weapon]; }
function curAttacks() { return WEAPONS[S.weapon].attacks; }
// I18 (3 周目): 大剣の「重さ」の仕上げ — 叩きつけの 2 本目の輪 (路縁) と地面の残光の輪
// (八重金・ゆっくり消える — I64 の残光と同じ文法) + 替えの重い火の粉 + 帯の残り時間。
// WEAPONS / GS_ATTACKS / WEAPON_PATH の骨格 (test_i67 の静的検査) は 1 字も変えない。
// 槍 (350) と炎の大鎌 (550) は WEAPON_PATH と WEAPONS にそのまま足せる作り (前の周的まま)。
const GS3 = {
  ring2Delay: 0.12,  // 2 本目の輪の遅れ (秒)
  ring2R: 2.6,       // 2 本目の輪の終わり radius (m・主輪は 4.6)
  ring2Peak: 0.5,    // 2 本目の輪の峰の不透明度 (主輪 0.85 より柔らかく)
  glowR: 2.4,        // 残光の輪の radius (m・広がらない — 地面に残る絵)
  afterGlow: 1.1,    // 残光の輪の消える時間 (秒・ゆっくり戻す)
  afterPeak: 0.3,    // 残光の輪の峰の不透明度
  embers: 20,        // 替えの重い火の粉の数 (既存の粒プール・draw call 増えない)
  trailLife: 0.32,   // 大剣の帯の残り時間 (剣 0.28 より少し長く — 重い帯)
  slamStop: 0.05,    // 叩きつけの一瞬止め (秒・HITSTOP_STRONG と同じ枠)
};
// I24 (3 周目): 槍の仕上げ — 突き光の筋 (前へ伸びて引かれる細い光の線) +
// 旋回払いの残光の輪 (当たった moment に路縁の輪が地面に残る) +
// 替えの地面の残光の輪 + 上昇の 2 音 (替えの音)。
// SP_ATTACKS / SP_THRUST_* / WEAPONS の骨格 (test_i67 の静的検査) は 1 字も変えない。
const SP3 = {
  streakW: 0.34,     // 突き光の筋の幅 (m)
  streakY: 1.32,     // 突き光の筋の高さ (刃の高さ)
  streakPeak: 0.5,   // 突き光の筋の峰の不透明度
  spinGlowR: 5.2,    // 旋回払いの残光の輪の radius (m = 払いの届く範囲・広がらない)
  spinGlowDur: 0.85, // 旋回払いの残光の輪の消える時間 (秒)
  spinGlowPeak: 0.32,// 旋回払いの残光の輪の峰の不透明度
  swapGlowR: 3.2,    // 替えの地面の残光の輪の radius (m・広がらない)
  swapGlowDur: 1.0,  // 替えの地面の残光の輪の消える時間 (秒)
  swapGlowPeak: 0.3, // 替えの地面の残光の輪の峰の不透明度
};
// I30 (3 周目): 炎の大鎌の仕上げ — 大旋回の残光の輪 (当たりの moment に地面に
// 灯花の固定半径の輪 + 少し遅れて八重金の 2 本目) + 振りに炎の帯の粒 (刃先から
// 炎の粒が立ちのぼる — trailHot の炎色の帯の上に乗る) + 替えの地面の残光の輪
// (灯花の固定半径 + 少し遅れて八重金の 2 本目 — 「点火」の moment)。
// SC_ATTACKS / BURN / WEAPONS の骨格 (test_i67 の静的検査) は 1 字も変えない。
const SC3 = {
  spinGlowR: 5.8,     // 大旋回の残光の輪の radius (m = 旋回の届く範囲・広がらない)
  spinGlowDur: 0.9,   // 残光の輪の消える時間 (秒)
  spinGlowPeak: 0.34, // 残光の輪の峰の不透明度
  ring2Delay: 0.14,   // 2 本目 (八重金) の遅れ (秒)
  ring2Peak: 0.22,    // 2 本目の峰の不透明度 (主輪より柔らかく)
  sparkEvery: 0.05,   // 振りに炎の帯の粒の間隔 (秒・既存の粒プール)
  swapGlowR: 3.4,     // 替えの地面の残光の輪の radius (m・広がらない)
  swapGlowDur: 1.0,   // 替えの地面の残光の輪の消える時間 (秒)
  swapGlowPeak: 0.3,  // 替えの地面の残光の輪の峰の不透明度
};
let scTrailT = 0; // 振りに炎の帯の粒の間隔計 (I30 3 周目)

// ---------- 音 (WebAudio・ART「音」) ----------
// 音はすべて合成 (外部の素材は使わない)。最初のクリックか Enter で作る (ブラウザの決まり)。
// 同じ音は重ねない (名前ごとの間隔) — 多くの敵が同時に倒れても音が詰まらない。
// I31: 同時に鳴らす声 (オシレータ/雑音) の数にも上限を付けた。戦音が溢れたら
//       戦闘系の音を捨て、知らせる音 (勝ち・負け・武器・将・王・光の解放) は必ず鳴らす。
//       M キーで音を丸ごと消せる (audioMuted・マスタージェ고를 0 へ)。
// I31 2 周目: 世界之音を「距離と左右」付けた (sfx の px/pz — 遠い音は小さく、
//       聞いた向きによって左右に寄る・遠すぎれば鳴らさない)。マスタージェゴの後に
//       コンプレッサーを足し、大量倒れの音が詰まった時も割れない。夜の風の環境音
//       (とても很小的なループ) を加え、静かな夜的空気を出す。倒す音は高低をずらす。
// I31 3 周目: 仕上げ 4 つ — ① 夜の残響 (合成のインパルス応答のコンボルバーを
//       sfx バスから少しだけ足す — 町の夜の小さな響。曲は通さない・乾いたまま)。
//       ② 倒す音はコンボで高く (上限まで — 次々に倒すほど音が上がっていく)。
//       ③ 知らせる音 (王・将・武器・光の解放・勝ち・負け等) の moment に曲を
//       短く下げる (大きな出来事が耳でも読める)。④ 振る音は武器で高低が変わる
//       (大剣は重く低く・槍は軽く高く・大鎌は低く重い)。声数の上限・間隔・
//       M 消し・位置音・コンプレッサー・環境音は 2 周目のまま (1 字も変えていない)。
let audioCtx = null, audioMaster = null, noiseBuf = null;
let sfxBus = null;        // 効果音のまとめ出力 (master へ・夜の残響もここから — I31 3 周目)
let audioMuted = false;    // M キーで切り替える (I31)
let activeVoices = 0;      // いま鳴っている声の数 (I31・onended で減る)
let sfxOut = null;         // いまの音の出力先 (位置音は gain+panner・無ければ master)
let ambience = null;       // 夜の風の環境音 (I31 2 周目・声数の上限には入れない)
const SFX_MAX_VOICES = 16; // 同時の上限 (1 音 1〜3 声なので 6〜8 音くらい同時)
const SFX_FAR = 55;        // 位置音がこの距離を超えたら鳴らさない (町の半径 50 と合う)
const SFX_IMPORTANT = { win: 1, lose: 1, weapon: 1, weaponfire: 1, spearswap: 1,
                        captain: 1, king: 1, special: 1, spfill: 1, stage: 1,
                        pickup: 1, lantern: 1, bruteroar: 1 }; // 上限に達しても鳴らす音 (I38: 玉の音も知らせる音・I26: 大きな魔物の叫び)
// I31 (3 周目): 仕上げの定数 (2 周目の枠は変えない)。
const SFX3 = {
  reverbMix: 0.15,      // 夜の残響の wet の量 (小さい — 戦音を隠さない)
  reverbDur: 1.3,       // 残響の尾の長さ (秒)
  reverbDecay: 2.8,     // 減衰の強さ (大きいほど尾が短い)
  killComboStep: 0.014, // 倒す音の高低が 1 コンボで上がる量
  killComboMax: 16,     // 倒す音のコンボ上限 (ここまでは上がる)
  dipDepth: 0.55,       // 知らせる音の時に曲が下がる量 (0.9 → 0.495)
  dipDown: 0.07,        // 下がる時間 (秒)
  dipUp: 0.8,           // 戻る時間 (秒)
  swingVar: 0.07,       // 振る音の高低のランダムずらし
};
// 振る音の武器ごとの高低 (剣 = 基準・大剣は重く低く・槍は軽く高く・大鎌は低く重い)。
const SFX3_SWING = { sword: 1, greatsword: 0.8, spear: 1.12, scythe: 0.7 };
// 曲を短く下げる知らせる音 (大きな出来事の moment が耳でも読める — I31 3 周目)。
const SFX3_DUCK = { win: 1, lose: 1, king: 1, captain: 1, special: 1, weapon: 1,
                    weaponfire: 1, spearswap: 1, bruteroar: 1, kingroar: 1, caproar: 1 };
const sfxAt = {};
const SFX_GAP = { swing: 0.09, thrust: 0.09, spin: 0.14, heavy: 0.12, hit: 0.07, kill: 0.07, hurt: 0.25, tower: 0.35, dodge: 0.25, slam: 0.2, burn: 0.25, stage: 1.0,
                  pause: 0.3, resume: 0.3, // I41: 一時停止とつづけるの音
                  pickup: 0.12, lantern: 0.15,
                  special: 0.6, spfill: 1.0, weapon: 1.0, weaponfire: 1.0, spearswap: 1.0, captain: 1.0, win: 2.0, lose: 2.0,
                  bow: 0.12, block: 0.08, shieldbreak: 0.15,
                  archwind: 0.35, deflect: 0.06, // I20 (3 周目): 弓兵の構えと矢を打ち落とす音
                  capwind: 0.5, capcharge: 0.4, capsweep: 0.4, capfall: 0.4, capimpact: 0.3,
                  king: 1.0, kingwind: 0.5, kingsweep: 0.4,
                  kingball: 0.3, kingdash: 0.4, kingroar: 1.5,
                  bruteroar: 1.0, brutewind: 0.5, bruteslam: 0.3 }; // I26: 大きな魔物 (叫び・構え・叩きつけ)
const muteEl = document.getElementById('muteTag'); // 音消しの表示 (I31)
function ensureAudio() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    audioCtx = new AC();
    audioMaster = audioCtx.createGain();
    audioMaster.gain.value = audioMuted ? 0 : 0.4; // M で消したまま作られても無音 (I31)
    // I31 2 周目: マスターの後にコンプレッサー — 大量倒れで声が増えても割れない。
    // 無い環境はそのまま master へ繋ぐ (音が壊れても遊びを止めない)。
    try {
      const comp = audioCtx.createDynamicsCompressor();
      comp.threshold.value = -16; comp.knee.value = 18; comp.ratio.value = 5;
      comp.attack.value = 0.004; comp.release.value = 0.22;
      audioMaster.connect(comp);
      comp.connect(audioCtx.destination);
    } catch (e) { audioMaster.connect(audioCtx.destination); }
    // I31 (3 周目): 効果音のバス — すべての sfx はここを通る (master へ・夜の残響も
    // ここから少し足す)。曲 (musicBus) はここを通さない — 乾いたまま。
    // 残響が作れなくても乾いた音で遊びを止めない。
    try {
      sfxBus = audioCtx.createGain();
      sfxBus.gain.value = 1;
      sfxBus.connect(audioMaster);
      const conv = audioCtx.createConvolver();
      conv.buffer = makeReverbIR();
      const wet = audioCtx.createGain();
      wet.gain.value = SFX3.reverbMix;
      sfxBus.connect(conv); conv.connect(wet); wet.connect(audioMaster);
    } catch (e) { sfxBus = audioMaster; }
    // 白色雑音を 1 秒分作って使い回す (振る・当たる・回避の音)
    noiseBuf = audioCtx.createBuffer(1, audioCtx.sampleRate, audioCtx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    startAmbience(); // 夜の風 (I31 2 周目)
    musicStartForPhase(); // いまの phase の曲を始める (I40 2 周目)
  } catch (e) { audioCtx = null; }
}
// 夜の残響のインパルス応答 (I31 3 周目): 減衰する雑音 (ステレオ 2 チャンネル)。
// 町の夜の「很小的な響」— 1 回作って使い回す (壊れたら残響なしの乾いた音)。
function makeReverbIR() {
  const len = Math.max(1, Math.floor(audioCtx.sampleRate * SFX3.reverbDur));
  const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      const t = i / len;
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, SFX3.reverbDecay);
    }
  }
  return buf;
}
// 夜の風の環境音 (I31 2 周目): 低い通過雑音をゆっくりうねらせる (約 17 秒ごとの 1 回)。
// とても小さい (戦音を隠さない)・声数の上限には入れない・M で master が 0 になるので無音。
function startAmbience() {
  if (!audioCtx || ambience) return;
  try {
    const src = audioCtx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = audioCtx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 300;
    f.Q.value = 0.5;
    const g = audioCtx.createGain();
    g.gain.value = 0.018;
    const lfo = audioCtx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoG = audioCtx.createGain();
    lfoG.gain.value = 0.009;
    lfo.connect(lfoG);
    lfoG.connect(g.gain);
    src.connect(f); f.connect(g); g.connect(audioMaster);
    src.start(); lfo.start();
    ambience = { src, lfo };
  } catch (e) { ambience = null; }
}
function _tone(type, f0, f1, dur, peak, delay) {
  const t0 = audioCtx.currentTime + (delay || 0);
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.03, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(sfxOut || sfxBus || audioMaster); // I31 3 周目: sfx バスへ (夜の残響)
  o.start(t0); o.stop(t0 + dur + 0.05);
  activeVoices++; // I31: 鳴っている声の数を数える
  o.onended = () => { activeVoices--; };
}
function _noise(dur, f0, f1, peak, delay, ftype) {
  const t0 = audioCtx.currentTime + (delay || 0);
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = audioCtx.createBiquadFilter();
  f.type = ftype || 'bandpass';
  f.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  f.Q.value = 1.0;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(sfxOut || sfxBus || audioMaster); // I31 3 周目: sfx バスへ (夜の残響)
  src.start(t0); src.stop(t0 + dur + 0.05);
  activeVoices++; // I31: 鳴っている声の数を数える
  src.onended = () => { activeVoices--; };
}
// M キー: 音を消す / 戻す (I31)。マスタージェ고를 0.1 秒かけて動かす (カクつかない)。
function toggleMute() {
  audioMuted = !audioMuted;
  ensureAudio(); // まだ作られていない時用に (keydown では既に呼ばれている)
  if (audioCtx && audioMaster) {
    const t = audioCtx.currentTime;
    const g = audioMaster.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(audioMuted ? 0 : 0.4, t + 0.1);
  }
  if (muteEl) muteEl.classList.toggle('hidden', !audioMuted);
  // I36 (3 周目): タイトル menu の「音」の項目の札も同じ状態で書き換える
  //   (M キーでも menu でも toggleMute ひとつ — 札が状態からずれない)。
  const tsEl = document.getElementById('titleSound');
  if (tsEl) tsEl.textContent = audioMuted ? '音 — 切' : '音 — 入';
}
// I31 2 周目: 位置音の向き (カメラの右ベクトル — 水平面)。使い回す。
const _sfxRight = { x: 1, z: 0 };
const _sfxDir = new THREE.Vector3();
function sfx(name, px, pz) {
  if (!audioCtx || audioCtx.state !== 'running' || audioMuted) return; // 音消しの間は鳴らさない (I31)
  const t = audioCtx.currentTime;
  const gap = SFX_GAP[name] || 0.05;
  if (sfxAt[name] !== undefined && t - sfxAt[name] < gap) return;
  // I31: 同時の上限。戦い音が溢れたら戦闘系は捨てる (知らせる音は必ず鳴らす)。
  if (activeVoices >= SFX_MAX_VOICES && !SFX_IMPORTANT[name]) return;
  sfxAt[name] = t;
  // I31 2 周目: 位置音 — 世界から出る音 (倒す・塔・矢・将の倒れ等) は px/pz が
  // 渡されると距離で小さくし、聞いた向きによって左右に寄せる。遠すぎれば鳴らさない。
  let out = sfxBus || audioMaster; // I31 3 周目: 鳴らさない音の出力先もバスへ (変数としての初期値)
  if (px !== undefined && pz !== undefined && typeof player !== 'undefined' && player) {
    const dx = px - player.position.x, dz = pz - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d > SFX_FAR) { sfxOut = null; return; }
    const vol = Math.max(0.06, 1 - d / SFX_FAR);
    const g = audioCtx.createGain();
    g.gain.value = vol;
    if (audioCtx.createStereoPanner) {
      // カメラの向き (水平) の右ベクトル: forward × up = (-fz, 0, fx)
      camera.getWorldDirection(_sfxDir);
      const rl = Math.hypot(_sfxDir.x, _sfxDir.z) || 1;
      _sfxRight.x = -_sfxDir.z / rl; _sfxRight.z = _sfxDir.x / rl;
      const pan = Math.max(-1, Math.min(1, (dx * _sfxRight.x + dz * _sfxRight.z) / (d || 1))) * 0.75;
      const p = audioCtx.createStereoPanner();
      p.pan.value = pan;
      g.connect(p); p.connect(sfxBus || audioMaster); // I31 3 周目: sfx バスへ (夜の残響)
    } else {
      g.connect(sfxBus || audioMaster);
    }
    out = g;
  }
  sfxOut = out;
  try {
    switch (name) {
      case 'swing': {
        // I31 (3 周目): 武器ごとに高低が変わる + 少しランダムにずらす
        // (剣と大鎌と槍の振りが音でも違う — 大剣は重く低く・槍は軽く高く)。
        const wv = (SFX3_SWING[S.weapon] || 1) *
                   (1 + (Math.random() - 0.5) * 2 * SFX3.swingVar);
        _noise(0.13, 1300 * wv, 350 * wv, 0.09);
        break;
      }
      case 'thrust': // 槍の突き (I24・2 周目): 短く鋭い風切り + 高い抜き音
        _noise(0.11, 700, 3600, 0.10); _tone('triangle', 340, 190, 0.09, 0.05); break;
      case 'spin': // 旋回払い (I24・2 周目): 広く長い払いの風 + 低いうなり
        _noise(0.2, 500, 2400, 0.09); _tone('sine', 220, 130, 0.16, 0.05); break;
      case 'heavy': // 強攻撃のなぎ払い (I14・3 周目): 低く広い払いの風 + 低い響き
        _noise(0.3, 380, 2100, 0.11); _tone('sine', 150, 62, 0.24, 0.08); break;
      case 'hit': {
        // I31 2 周目: 高低を少しずらす (同時に多方が当たっても機械的にならない)
        const v = 0.92 + Math.random() * 0.16;
        _noise(0.06, 2600 * v, 1400 * v, 0.13);
        _tone('triangle', 190 * v, 90 * v, 0.09, 0.16);
        break;
      }
      case 'kill': { // 敵が倒れる (I31): 短い沈む音 + 消える風の音 (高低を少しずらす)
        // I31 (3 周目): コンボで高低が上がる (上限まで) — 次々に倒すほど音が上がっていく。
        const cb = 1 + Math.min(S.combo || 0, SFX3.killComboMax) * SFX3.killComboStep;
        _tone('sine', (470 + Math.random() * 130) * cb, 165 * cb, 0.13, 0.07);
        _noise(0.09, 1900 * cb, 480 * cb, 0.045);
        break;
      }
      case 'hurt':
        _tone('sawtooth', 210, 90, 0.26, 0.18);
        _noise(0.12, 900, 300, 0.08);
        break;
      case 'tower': _tone('sine', 95, 58, 0.18, 0.18); break;
      case 'slam': // 大剣の叩きつけ (I67・2 周目): 低い着地の響きと散る砂の音
        _tone('sine', 118, 34, 0.3, 0.3);
        _noise(0.24, 320, 90, 0.12, 0, 'lowpass');
        break;
      case 'burn': // 炎の大鎌の旋回の炎 (I30・2 周目): 低い炎のうなりと薪の弾ける音
        _noise(0.3, 420, 160, 0.10, 0, 'lowpass');
        _tone('sine', 90, 55, 0.28, 0.10);
        _noise(0.18, 1800, 700, 0.05, 0.05);
        break;
      case 'bow': // 矢を撃つ (I20): 短い解放音と風
        _noise(0.09, 2400, 900, 0.07);
        _tone('triangle', 700, 240, 0.1, 0.05);
        break;
      case 'archwind': // 弓兵の構え (I20・3 周目): やわらかな弦を引く音 (位置音)
        _noise(0.16, 900, 2300, 0.04);
        _tone('sine', 290, 430, 0.2, 0.028);
        break;
      case 'deflect': // 剣で矢を打ち落とす (I20・3 周目): 短く鋭い金属音
        _noise(0.05, 3200, 1300, 0.09);
        _tone('triangle', 950, 520, 0.06, 0.05);
        break;
      case 'block': // 盾が受ける (I22): 金属の当たり (八重金の音)
        _noise(0.07, 3400, 1500, 0.12);
        _tone('square', 640, 470, 0.07, 0.05);
        break;
      case 'shieldbreak': // 盾が崩れる (I22): 低い金属音と散る音
        _noise(0.2, 2200, 380, 0.15);
        _tone('sawtooth', 320, 85, 0.24, 0.1);
        _tone('square', 900, 500, 0.1, 0.05, 0.03);
        break;
      case 'dodge': _noise(0.18, 500, 2300, 0.08); break;
      case 'special':
        _tone('sine', 320, 980, 0.5, 0.14);
        _tone('sine', 480, 1500, 0.5, 0.09, 0.06);
        _noise(0.45, 1800, 6500, 0.05);
        break;
      case 'spfill': // 必殺のゲージが満ちた (I64・2 周目): やわらかな上昇の 2 音 (知らせる音)
        _tone('triangle', 523.25, 523.25, 0.35, 0.07);
        _tone('triangle', 784, 784, 0.5, 0.08, 0.12);
        break;
      case 'weapon': // 武器が替わる: 上升する 3 音 + 光の走り (今回の項目の音)
        _tone('triangle', 392, 392, 0.5, 0.14);
        _tone('triangle', 523.25, 523.25, 0.55, 0.14, 0.1);
        _tone('triangle', 784, 784, 0.75, 0.16, 0.2);
        _noise(0.55, 500, 3200, 0.05, 0.1);
        break;
      case 'weaponfire': // 炎の大鎌が替わる (I30): 低い炎のうなり + 火の走り
        _tone('sawtooth', 82, 164, 0.7, 0.12);
        _tone('sine', 55, 41, 0.8, 0.14, 0.05);
        _noise(0.7, 300, 1400, 0.07, 0.12);
        break;
      case 'spearswap': // 槍が替わる (I24・3 周目): 上昇する 2 音 + 細い風 (槍の寒色の光)
        _tone('triangle', 660, 990, 0.3, 0.09);
        _tone('sine', 1320, 1760, 0.4, 0.06, 0.12);
        _noise(0.3, 900, 3600, 0.04, 0.05);
        break;
      case 'captain':
        _tone('sawtooth', 140, 100, 0.8, 0.16);
        _tone('sawtooth', 70, 52, 0.8, 0.12);
        break;
      case 'caproar': // 将の第二相 (I11・3 周目): 低い叫びと引き千切るような音
        _tone('sawtooth', 110, 62, 0.9, 0.15);
        _tone('sawtooth', 55, 33, 1.0, 0.11, 0.04);
        _noise(0.6, 500, 140, 0.07, 0.05);
        break;
      case 'wave': // 波の太鼓 (I60): 低い一拍と多くの足の風
        _tone('sine', 76, 48, 0.45, 0.15);
        _tone('sine', 52, 38, 0.5, 0.1, 0.06);
        _noise(0.3, 700, 250, 0.05);
        break;
      case 'king': // 夜の王が出た (I28): 将より低い、深い響き
        _tone('sawtooth', 98, 62, 1.1, 0.18);
        _tone('sawtooth', 49, 36, 1.1, 0.14);
        _tone('sine', 196, 130, 0.9, 0.08, 0.1);
        break;
      case 'kingwind': // 夜の王の構え (I28): 低い上昇音と太鼓の一拍 (将より重く)
        _tone('sawtooth', 60, 120, 0.7, 0.11);
        _tone('sine', 44, 40, 0.4, 0.16, 0.05);
        break;
      case 'kingsweep': // 夜の王の薙ぎ払い (I28): 払いの風と地面の響き
        _noise(0.4, 1200, 260, 0.15);
        _tone('sawtooth', 220, 70, 0.4, 0.12);
        _tone('sine', 55, 42, 0.35, 0.14);
        break;
      case 'kingball': // 夜の王の黒い火の玉 (I29): 玉を放つ解放音と低い風
        _noise(0.22, 1000, 240, 0.12);
        _tone('sawtooth', 170, 55, 0.3, 0.1);
        break;
      case 'kingdash': // 夜の王の踏み込み (I29): 低い突進音と地面の響き
        _noise(0.3, 420, 1900, 0.1);
        _tone('sawtooth', 90, 140, 0.3, 0.09);
        break;
      case 'kingroar': // 夜の王の叫び (I29・兵を呼ぶ): 低い重なり
        _tone('sawtooth', 72, 40, 1.2, 0.2);
        _tone('sawtooth', 108, 56, 1.0, 0.12, 0.05);
        _noise(0.8, 300, 90, 0.08, 0.05);
        break;
      case 'capwind': // 将の構え (I23): 低い上昇音と太鼓の一拍
        _tone('sawtooth', 85, 150, 0.55, 0.1);
        _tone('sine', 62, 55, 0.3, 0.14, 0.05);
        break;
      case 'capcharge': // 将の突進 (I23): 走りの音と地面の響き
        _noise(0.32, 700, 160, 0.13);
        _tone('sawtooth', 130, 55, 0.34, 0.13);
        break;
      case 'capsweep': // 将の薙ぎ払い (I23): 払いの風
        _noise(0.3, 1600, 380, 0.12);
        _tone('triangle', 320, 110, 0.26, 0.08);
        break;
      case 'capfall': // 将が倒れる (I27): 重い着地の響きと散る音
        _tone('sine', 75, 38, 0.5, 0.2);
        _tone('sawtooth', 110, 50, 0.3, 0.08);
        _noise(0.3, 900, 250, 0.12);
        break;
      case 'capimpact': // 将の突進の着地 (I71・2 周目): 低い着地の響きと散る音
        _tone('sine', 96, 34, 0.4, 0.17);
        _noise(0.35, 260, 100, 0.09, 0.02);
        break;
      case 'bruteroar': // 大きな魔物が出た (I26): 将より低い、重い叫びの重なり (知らせる音)
        _tone('sawtooth', 78, 44, 1.0, 0.17);
        _tone('sawtooth', 55, 33, 1.1, 0.12, 0.05);
        _noise(0.7, 280, 100, 0.09, 0.04);
        break;
      case 'brutewind': // 大きな魔物の構え (I26): 低い上昇音と太鼓の一拍 (地面に印が出る)
        _tone('sawtooth', 68, 128, 0.6, 0.1);
        _tone('sine', 48, 42, 0.45, 0.15, 0.05);
        break;
      case 'bruteslam': // 大きな魔物の叩きつけ (I26): 重い着地の響きと散る土の音
        _tone('sine', 104, 30, 0.45, 0.28);
        _noise(0.4, 300, 90, 0.14, 0.02, 'lowpass');
        _tone('sawtooth', 140, 60, 0.25, 0.08);
        break;
      case 'stage': // ステージの始まり (I35): やわらかな鐘の 2 音 (灯のような音)
        _tone('triangle', 659.25, 659.25, 0.5, 0.09);
        _tone('triangle', 987.77, 987.77, 0.7, 0.07, 0.14);
        break;
      case 'win':
        _tone('triangle', 523.25, 523.25, 0.22, 0.12);
        _tone('triangle', 659.25, 659.25, 0.22, 0.12, 0.13);
        _tone('triangle', 784, 784, 0.22, 0.12, 0.26);
        _tone('triangle', 1046.5, 1046.5, 0.5, 0.14, 0.39);
        break;
      case 'lose':
        _tone('sawtooth', 220, 55, 1.2, 0.16);
        _tone('sine', 110, 40, 1.3, 0.12, 0.05);
        break;
      case 'pickup': // 玉を拾った (I38): 軽く立ちのぼる 2 音
        _tone('triangle', 660, 660, 0.12, 0.06);
        _tone('triangle', 990, 990, 0.16, 0.05, 0.07);
        break;
      case 'lantern': // 灯の玉が塔へ帰った (I38): 暖かい鐘の 2 音 + 光の走り
        _tone('sine', 523.25, 523.25, 0.4, 0.08);
        _tone('sine', 784, 784, 0.5, 0.06, 0.1);
        _noise(0.3, 900, 3200, 0.03, 0.04);
        break;
      case 'pause': // 一時停止 (I41): 静かに沈む 2 音 (夜が止まる感じ)
        _tone('sine', 392, 392, 0.18, 0.06);
        _tone('sine', 261.63, 261.63, 0.3, 0.05, 0.09);
        break;
      case 'resume': // つづける (I41): 静かに立ちのぼる 2 音
        _tone('sine', 261.63, 261.63, 0.16, 0.05);
        _tone('sine', 392, 392, 0.22, 0.06, 0.08);
        break;
    }
  } catch (e) { /* 音が壊れても遊びを止めない */ }
  if (SFX3_DUCK[name]) musicDip(); // I31 (3 周目): 知らせる音の moment に曲を短く下げる
  sfxOut = null;
}

// ---------- 音楽 (I40 3 周目) ----------
// WebAudio で合成した短い曲 (外の音の file は使わない)。タイトル / ステージ /
// 夜の王で曲を変える。勝ち・負けでも曲が変わる (stageClear には短いジングル)。
// 効果音より小さく: musicBus (0.9) × 曲の音量 (0.5〜0.65) × 音の頂点
// (0.04〜0.08) — 当たりの音 (頂点 0.16) ははっきり上で鳴る。
// I40 3 周目 (曲を一段良く): タイトルは鐘の下にとても很小的な低いパッド
// (五度 — 夜の呼吸)・ステージは A/B の 2 段 (B は高い五音で少し焦る +
// 低的な太鼓の足し) が巡り続ける・夜の王は体力が半分を切った後 (S.kingHalf)
// 薄い不協和 (高い Eb) と拍の後の脈拍が足わる (眼が朱に変わるのと同じ
// moment)。スケジューラ・クロスフェード・音量の枠はそのまま。
// 見送りスケジューラ (80ms ごとの検査・0.35 秒先まで予約) — コマを落としても
// 途切れない。曲の声は SFX_MAX_VOICES に数えない (戦音の声を奪わない)。
// M キーで全部消える (master ゲインが 0 になる)。曲が壊れても遊びは止めない。
let musicBus = null;  // 曲のまとめ音量 (master へ繋ぐ — M とコンプレッサーがそのまま効く)
let musicCur = null;  // いまの曲 { name, song, gain, step, nextT, timer }
const midiHz = (m) => 440 * Math.pow(2, (m - 69) / 12);
// 曲の 1 音 (鐘・パッド・ベース)。曲のゲインへ繋ぐ (sfxOut は通さない)。
function mNote(out, t0, freq, dur, peak, type, attack) {
  const o = audioCtx.createOscillator();
  const g = audioCtx.createGain();
  o.type = type || 'triangle';
  o.frequency.value = freq;
  const atk = Math.min(attack === undefined ? 0.015 : attack, dur * 0.4);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(out);
  o.start(t0); o.stop(t0 + dur + 0.05);
}
// 曲の太鼓 (低い通過雑音の一拍)。tick には cutoff を上げて使う。
function mDrum(out, t0, peak, cutoff, dur) {
  const src = audioCtx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = audioCtx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = cutoff || 150;
  const g = audioCtx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + (dur || 0.2));
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t0); src.stop(t0 + (dur || 0.2) + 0.05);
}
// 曲の種 (bpm は 8 分音符 = 60/bpm/2 秒)。play(i, t, out) は i 番目の 8 分音符を
// 時刻 t に予約する。oneshot の曲は steps 本目で終わってフェードアウトする。
const SONGS = {
  // タイトル「灯の光」 — 遅く静か (In 音階・鐘と低いパッド・とても很小的な脈拍)
  title: {
    level: 0.55, bpm: 60, oneshot: false, steps: 32,
    mel:  [62,0,0,0, 69,0,0,67, 0,0,64,0, 62,0,0,0,
           64,0,0,0, 67,0,0,69, 0,0,71,0, 69,0,0,0],
    bass: [38,0,0,0,0,0,0,0, 38,0,0,0,0,0,0,0, 45,0,0,0,0,0,0,0, 43,0,0,0,0,0,0,0],
    play(i, t, out) {
      const l = i % 32;
      const m = this.mel[l];
      if (m) mNote(out, t, midiHz(m), 1.5, 0.06, 'triangle', 0.02);
      const b = this.bass[l];
      if (b) mNote(out, t, midiHz(b), 3.8, 0.05, 'sine', 0.6);
      if (l % 8 === 0) mDrum(out, t, 0.015, 110, 0.25); // とても很小的な脈拍
      if (l % 16 === 0) { // I40 3 周目: 鐘の下に很小的な低いパッド (D3 + A3 の五度)
        mNote(out, t, midiHz(50), 7.0, 0.026, 'sine', 2.2);
        mNote(out, t, midiHz(57), 7.0, 0.02, 'sine', 2.6);
      }
    },
  },
  // ステージ「町戦の歌」 — 走って斬る曲 (A マイナー五音・8 分音符のベースと太鼓)
  stage: {
    level: 0.6, bpm: 116, oneshot: false, steps: 32,
    mel:  [69,0,67,0, 64,0,62,0, 64,0,62,0, 60,0,62,64,
           69,0,67,0, 64,0,67,0, 62,0,64,67, 64,0,62,0],
    mel2: [69,0,72,0, 74,0,72,0, 69,0,67,0, 64,0,67,69, // I40 3 周目: B 段 (高い五音)
           72,0,74,0, 76,0,74,0, 72,0,69,67, 64,0,62,0],
    bassRoot: [45, 45, 43, 45], // 小節ごとの根 (A2・A2・G2・A2)
    play(i, t, out) {
      const l = i % 32;
      const b = ((i / 32) | 0) % 2 === 1; // I40 3 周目: A/B が巡り続ける (B は少し焦る)
      const m = (b ? this.mel2 : this.mel)[l];
      if (m) mNote(out, t, midiHz(m), 0.42, 0.055, 'triangle', 0.015);
      const root = this.bassRoot[(l >> 3) & 3];
      mNote(out, t, midiHz(root), 0.2, l % 4 === 0 ? 0.062 : 0.05, 'sine', 0.01);
      if (l % 2 === 0) mDrum(out, t, l % 8 === 0 ? 0.06 : 0.045, 150, 0.18); // 拍ごとの太鼓
      else mDrum(out, t, 0.008, 5200, 0.05); // 裏の很小的な刻み
      if (b && l % 8 === 6) mDrum(out, t, 0.028, 240, 0.14); // I40 3 周目: B 段の太鼓の足し
    },
  },
  // 夜の王「闇の王」 — 遅く重い (低いドローン + 二短の不協和・重い太鼓)
  king: {
    level: 0.55, bpm: 84, oneshot: false, steps: 32,
    mel:  [62,0,0,0, 0,0,63,0, 0,0,62,0, 0,0,0,0,
           67,0,0,0, 0,0,63,0, 0,0,62,0, 58,0,0,0],
    play(i, t, out) {
      const l = i % 32;
      const half = !!S.kingHalf; // I40 3 周目: 体力半分以下 (眼が朱に変わる) と足わる層
      const m = this.mel[l];
      if (m) mNote(out, t, midiHz(m), 1.2, 0.05, 'triangle', 0.03);
      if (l % 16 === 0) { // 低いドローン (D2 + 五度)
        mNote(out, t, midiHz(38), 5.4, 0.045, 'sine', 1.2);
        mNote(out, t, midiHz(45), 5.4, 0.022, 'sine', 1.6);
        if (half) mNote(out, t, midiHz(75), 1.0, 0.024, 'triangle', 0.06); // 薄い不協和 (Eb6)
      }
      if (l === 0) mDrum(out, t, 0.06, 105, 0.3);
      else if (l === 16) mDrum(out, t, 0.05, 105, 0.28);
      else if (l === 8 || l === 24) mDrum(out, t, 0.035, 120, 0.22);
      if (half && l % 8 === 4) mDrum(out, t, 0.03, 135, 0.15); // I40 3 周目: 拍の後の脈拍
    },
  },
  // 勝ち「灯の勝利」 — 一段ずつ立ちのぼるジングル (約 3.6 秒で終わる)
  win: {
    level: 0.65, bpm: 100, oneshot: true, steps: 12,
    play(i, t, out) {
      if (i === 0) { mNote(out, t, midiHz(62), 0.55, 0.07, 'triangle', 0.02); mNote(out, t, midiHz(38), 2.6, 0.05, 'sine', 0.04); mDrum(out, t, 0.055, 140, 0.2); }
      else if (i === 2) mNote(out, t, midiHz(64), 0.55, 0.07, 'triangle', 0.02);
      else if (i === 4) { mNote(out, t, midiHz(69), 0.55, 0.07, 'triangle', 0.02); mDrum(out, t, 0.045, 140, 0.18); }
      else if (i === 6) mNote(out, t, midiHz(71), 0.55, 0.07, 'triangle', 0.02);
      else if (i === 8) { // 高い D5 で留まる (五度を重ねて明るい)
        mNote(out, t, midiHz(74), 2.4, 0.08, 'triangle', 0.02);
        mNote(out, t, midiHz(69), 2.4, 0.05, 'triangle', 0.02);
        mNote(out, t, midiHz(45), 2.6, 0.05, 'sine', 0.04);
        mDrum(out, t, 0.065, 150, 0.25);
      }
    },
  },
  // 負け「灯は消えた」 — 低く沈むジングル (約 7 秒で終わる)
  lose: {
    level: 0.55, bpm: 60, oneshot: true, steps: 14,
    play(i, t, out) {
      if (i === 0) { mNote(out, t, midiHz(69), 1.8, 0.06, 'triangle', 0.04); mNote(out, t, midiHz(38), 5.5, 0.045, 'sine', 0.9); }
      else if (i === 4) mNote(out, t, midiHz(67), 1.8, 0.055, 'triangle', 0.04);
      else if (i === 8) { mNote(out, t, midiHz(62), 3.2, 0.06, 'triangle', 0.04); mNote(out, t, midiHz(38), 4.0, 0.04, 'sine', 0.9); }
    },
  },
  // ステージ終わり — 短い勝ち寄りのジングル (約 3 秒で終わる)
  clear: {
    level: 0.6, bpm: 92, oneshot: true, steps: 10,
    play(i, t, out) {
      if (i === 0) { mNote(out, t, midiHz(62), 0.5, 0.065, 'triangle', 0.02); mDrum(out, t, 0.05, 140, 0.18); }
      else if (i === 2) mNote(out, t, midiHz(67), 0.5, 0.065, 'triangle', 0.02);
      else if (i === 4) { mNote(out, t, midiHz(69), 0.5, 0.065, 'triangle', 0.02); mDrum(out, t, 0.04, 140, 0.16); }
      else if (i === 6) {
        mNote(out, t, midiHz(74), 1.8, 0.075, 'triangle', 0.02);
        mNote(out, t, midiHz(62), 1.8, 0.045, 'triangle', 0.02);
        mNote(out, t, midiHz(38), 2.2, 0.045, 'sine', 0.04);
        mDrum(out, t, 0.055, 150, 0.2);
      }
    },
  },
};
// 見送りスケジューラ: 0.35 秒先まで予約する (80ms ごとの検査で足りる)。
function musicTick() {
  if (!audioCtx || !musicCur) return;
  try {
    const song = musicCur.song;
    const stepDur = 60 / song.bpm / 2; // 8 分音符
    const ahead = audioCtx.currentTime + 0.35;
    while (musicCur.nextT < ahead) {
      if (song.oneshot && musicCur.step >= song.steps) {
        // 一曲終わり: ゲインをフェードアウトして止める (環境音は残り静かな夜)
        clearInterval(musicCur.timer);
        musicCur.timer = null;
        const dead = musicCur;
        musicCur = null;
        const t = audioCtx.currentTime;
        dead.gain.gain.cancelScheduledValues(t);
        dead.gain.gain.setValueAtTime(dead.gain.gain.value, t);
        dead.gain.gain.linearRampToValueAtTime(0.0001, t + 1.2);
        setTimeout(() => { try { dead.gain.disconnect(); } catch (e) { /* 片付け失敗は無視 */ } }, 1500);
        return;
      }
      song.play(musicCur.step, musicCur.nextT, musicCur.gain);
      musicCur.step++;
      musicCur.nextT += stepDur;
    }
  } catch (e) { /* 曲が壊れても遊びを止めない */ }
}
// 曲の切り替え (0.5 秒のクロスフェード)。同じ曲の要求は無視する。
function musicSetSong(name) {
  if (!audioCtx || !SONGS[name]) return;
  if (musicCur && musicCur.name === name) return;
  try {
    if (!musicBus) {
      musicBus = audioCtx.createGain();
      musicBus.gain.value = 0.9;
      musicBus.connect(audioMaster);
    }
    const old = musicCur;
    if (old) {
      if (old.timer) clearInterval(old.timer);
      const t = audioCtx.currentTime;
      old.gain.gain.cancelScheduledValues(t);
      old.gain.gain.setValueAtTime(old.gain.gain.value, t);
      old.gain.gain.linearRampToValueAtTime(0.0001, t + 0.5);
      setTimeout(() => { try { old.gain.disconnect(); } catch (e) { /* 片付け失敗は無視 */ } }, 800);
    }
    const song = SONGS[name];
    const g = audioCtx.createGain();
    g.gain.value = 0.0001;
    g.connect(musicBus);
    const t = audioCtx.currentTime;
    g.gain.linearRampToValueAtTime(song.level, t + 0.6); // ゆっくりフェードイン
    musicCur = { name, song, gain: g, step: 0, nextT: t + 0.15, timer: setInterval(musicTick, 80) };
    musicTick();
  } catch (e) { musicCur = null; /* 曲が壊れても遊びを止めない */ }
}
// いまの phase に合う曲を始める (最初のクリックか Enter の時 — ensureAudio から)。
function musicStartForPhase() {
  if (!audioCtx) return;
  if (S.phase === 'boss') musicSetSong('king');
  else if (S.phase === 'intro' || S.phase === 'play') musicSetSong('stage');
  else musicSetSong('title'); // title / gameOver / victory / stageClear
}

// 当たりの手応え (I08): 当たった敵を後ろへ飛ばす・強い当たりで止める・画面を揺らす
const KB_DECAY = 5;       // 吹き飛ばしの速度の減衰 (倒れるアニメの間に滑らかに止まる)
const KB_NORMAL = 4.5;    // ふつうの当たりの吹き飛ばし (m/s)
const KB_STRONG = 8.0;    // 強い当たり (4 段目) の吹き飛ばし (m/s)
const HITSTOP_STRONG = 0.05; // 強い当たりのヒットストップ (秒・ART「ほんの一瞬止める」)
const HITSTOP_NORMAL = 0.02; // I08 (3 周目): ふつうの当たり (倒した時) の微小停止 (1〜2 コマ)
const STAGGER_T = 0.15;      // I08 (3 周目): 倒れなかった当たりのよろめき (kb で後ろへ + 動かない)
const STAGGER_STRONG = 0.22; // I08 (4 周目): 強い当たり (4 段目) のよろめき (長い — 一撃が重い)
const SHAKE_STRONG = { amp: 0.13, dur: 0.15 }; // 画面揺れ (小さく短く・ART「少し揺らす」)
const SHAKE_NORMAL = { amp: 0.04, dur: 0.09 }; // I08 (3 周目): ふつうの倒しの小さな揺れ (小さく短く)
const SHAKE_WOUND = { amp: 0.08, dur: 0.12 };  // I08 (4 周目): 強い当たりが倒れなかった時の很小的な揺れ (停止とセット)
// 倒れる時の効果 (I27): 飛ばされて回る → 地面に倒れる → 灰と光の粒になって消える。
// 粒は数を決めて使い回す (HITFX プール)ので、たくさん倒しても重くならない。
const DIE = {
  vy: 2.7,        // 打ち上げの速さ (m/s)
  g: 11.5,        // 飛行中の重力 (m/s²) — 着地まで 2*vy/g ≈ 0.47 秒
  tumbleMin: 7.0, tumbleMax: 10.5, // 前転の速さ (rad/s・着地前に約 1 回り+)
  spinMin: 2.5,   spinMax: 5.5,    // 自分の軸の回りの回転 (rad/s・向きは random)
  // I27 (3 周目): 0.85 → 1.0 — 着地の後の軽い 1 回跳ね (DIE3.bounceV) が収まる長さ。
  // 跳ね終わる moment (restT ≈ 0.74 秒) より縮み開始 (0.74 秒) を少し後ろへ。
  dur: 1.0,       // 消えるまでの合計時間 (秒)
  shrink: 0.26,   // 最後の縮む時間 (秒)
};
// 大きな倒れ方 (将・今後の大きな魔物もこの枠): 遅く重い落下と、着地時の大きな burst。
const DIE_BIG = {
  vy: 2.0, g: 6.2, tumbleMin: 2.6, tumbleMax: 3.6, spinMin: 0.8, spinMax: 1.6,
  dur: 1.5, shrink: 0.42,
};
// I27 (3 周目): 倒れる効果の仕上げ — すべて粒の数は決まって HITFX プールで使い回す。
//   ① 飛行中の残光の欠片 (実体ごと 2 粒・暗い赤・落下 — 転がる軌道が見える)
//   ② 着地のフラッシュの核 (1 粒・很短い — 着く moment がはつきる)
//   ③ 兵の二次跳ね (軽い 1 回跳ね・二次着地で土埃が舞う)
//   ④ 降り注ぐ灰 (雪のようにゆっくり降る 2 粒)
//   ⑤ 大きな倒れの着地の残光の輪 (固定半径で広がらない・fxRings プール — 将/魔物/王)
const DIE3 = {
  bounceV: 1.7,      // 兵の二次跳ねの速さ (m/s・高く上がりすぎない・空中 ~0.3 秒)
  bounceJit: 0.15,   // 跳ねの randomness (×0.85〜1.15)
  emberN: 2,         // 飛行中の残光の欠片の数 (実体ごと)
  emberGrav: 4.2,    // 欠片の重力 (灰より速く落ちる)
  coreLife: 0.12,    // 着地のフラッシュの核の寿命 (秒)
  fallAshN: 2,       // 降り注ぐ灰の粒の数
  bounceDustN: 3,    // 二次着地の土埃の粒の数
  bigRingR: 3.4,     // 将の倒れの残光の輪の半径 (固定)
  bruteRingR: 4.6,   // 大きな魔物の残光の輪の半径 (固定)
  kingRingR: 6.4,    // 夜の王の外側の残光の輪の半径 (固定)
  ringDur: 0.95,     // 残光の輪の寿命 (秒・ゆっくり消える)
  ringPeak: 0.3,     // 残光の輪の峰の不透明度
};
// I76 (2 周目): 倒れの強さは当たりで変わる — 強い当たり (4 段目・なぎ払い・光の解放)
// は高く打ち上げ強く転がる (吹き飛ばしと手応えが合う)。将と魔物は使わない (固定の枠)。
const DIE_POW = { normal: 1.0, strong: 1.35, heavy: 1.6, special: 1.5 };
const WORLD_R = 50; // 剣士の動ける範囲 (直径 100 m)

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
// 影は 1 フレームに 1 回だけ更新する (ブルーム用と本描きの 2 回分の描きで影を二重に作らない)
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// I37 3周目: 周辺減光を軽く — 開始を遠くへ・色は空の地平 (#27365c) に寄せて
//   遠景の家並みが黒く潰れない (夜の青みはそのまま)
scene.fog = new THREE.Fog(0x212e52, 70, 238);

const camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 600);
camera.position.set(0, 12, 30);

// ---------- postprocessing (I06: 選択的ブルーム) ----------
// 光る物 (剣・塔の灯・町の灯・敵の目) だけが光る強さになるようにする。
//   bloomComposer: 光る物を BLOOM_LAYER に集め、他は黒くして別々に描いてブルームする (半解像)
//   composer:      普通の描き → bloom の結果を足す (mixPass) → SMAA → OutputPass
// I106 (3 周目): bloom を一段良く — 幅の広い柔らかい後光 (radius 0.72)・
//   mixPass の bloomStrength (swordGlow が少し足す + 光の解放が膨らむ)・
//   soft shoulder (1.0 を超える分だけ圧縮 — 白く飛ばさない)。
// I06 4 周目 (第148回): bloom をもう一段良く —
//   (1) 2 本目の UnrealBloomPass (bloomPassWide): 1 本目の後光をもう一度
//       広げて very 柔らかい skirt を足す (灯が「光る」絵の背が長い)。
//       1 本目と同じ解像 (bloomComposer = 画面の半分・mip は画面の 1/4 から)
//       — 重さは bloom チェーンが 2 本になるだけ (画面再描きなし・軽い)。
//       threshold 0.0: 黒 (光らない物) は 0 のままなので光る物と 1 本目の
//       後光だけを再ブルームする (光る物だけが光る強さの枠はそのまま)。
//   (2) mixPass の vignette: 画面の四隅を柔らかく暗く (灯の中心へ視線が寄る)。
//       明るさの平均は床 40 を保ったまま (遊ぶ 75 → 70 程度のはず)。
const BLOOM_LAYER = 1;
const bloomLayer = new THREE.Layers();
bloomLayer.set(BLOOM_LAYER);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));

const bloomComposer = new EffectComposer(renderer);
bloomComposer.renderToScreen = false;
bloomComposer.addPass(new RenderPass(scene, camera));
// I106: radius 0.55 → 0.72 (後光が広く柔らかくなる — 灯が「光る」絵になる)
// I37 3周目: にじみを絞る — strength 0.8 → 0.68・radius 0.72 → 0.6。
//   敵の目の赤と窓の金が画面全体に染みて夜の青が紫がかる (mauve) のと
//   広場の白飛びをおさえる。後光の形 (灯が「光る」絵) はそのまま。
const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(Math.ceil(window.innerWidth / 2), Math.ceil(window.innerHeight / 2)),
  0.68, 0.6, 0.2);
bloomComposer.addPass(bloomPass);
// I06 4 周目: 2 本目 — 1 本目の後光 (black 以外の灯) を再ブルームして
//    very 柔らかい広い skirt を足す。radius 0.9 で大きい mip を寄せる。
//   threshold 0.0 (smoothWidth 0.01): 黒は通さない・灯と後光だけを通す。
//   解像は 1 本目と同じ (bloomComposer.setSize が同じ値を渡す) — 軽い。
const bloomPassWide = new UnrealBloomPass(
  new THREE.Vector2(256, 256),
  0.34, 0.9, 0.0);
bloomComposer.addPass(bloomPassWide);
bloomComposer.setSize(Math.ceil(window.innerWidth / 2), Math.ceil(window.innerHeight / 2));

// 普通の描き (baseTexture) + ブルーム (bloomTexture) を足し合わせる
const mixPass = new ShaderPass(new THREE.ShaderMaterial({
  uniforms: {
    baseTexture: { value: null },
    bloomTexture: { value: bloomComposer.renderTarget2.texture },
    bloomStrength: { value: 1 }, // I106: 毎フレーム更新 (剣の光 + 光の解放の膨らみ)
    vignette: { value: 0.32 }, // I06 4 周目: 四隅を柔らかく暗く (灯の中心へ寄せる)
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
    }`,
  fragmentShader: /* glsl */`
    uniform sampler2D baseTexture;
    uniform sampler2D bloomTexture;
    uniform float bloomStrength;
    uniform float vignette;
    varying vec2 vUv;
    void main() {
      vec3 base = texture2D( baseTexture, vUv ).rgb;
      vec3 bloom = texture2D( bloomTexture, vUv ).rgb * bloomStrength;
      vec3 c = base + bloom;
      // I06 4 周目: vignette — 中心から遠ざかるほど柔らかく暗く (四隅だけ)。
      //   smoothstep(0.12, 0.55) で真ん中は 1 のまま・縁は 1-vignette まで。
      vec2 q = vUv - vec2( 0.5 );
      float vr = dot( q, q );
      c *= 1.0 - vignette * smoothstep( 0.12, 0.55, vr );
      // I106: soft shoulder — 1.0 を超える分だけ圧縮する (暗い所は加算のまま)。
      // 明るい所 (刃の核・炎・光の輪) が白く飛ばない (235 以上の画素 10% 未満の枠)。
      vec3 over = max( c - 1.0, vec3( 0.0 ) );
      c -= over * over / ( over + 3.0 );
      gl_FragColor = vec4( c, 1.0 );
    }`,
}), 'baseTexture');
mixPass.needsSwap = true;
composer.addPass(mixPass);
composer.addPass(new SMAAPass());
composer.addPass(new OutputPass());

// 光らない物はブルームの描きで黒くする (最後に戻す)
const darkMaterial = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false });
function darkenNonBloom(obj) {
  if (bloomLayer.test(obj.layers)) return;
  if (obj.isMesh) {
    obj.userData._bloomSavedMat = obj.material;
    obj.material = darkMaterial;
  } else if (obj.isPoints || obj.isSprite) {
    // 光らない粒やスプライトは今の所ない (出来たら隠して光らないようにする)
    obj.userData._bloomWasHidden = obj.visible;
    obj.visible = false;
  }
}
function restoreMaterial(obj) {
  if (obj.userData._bloomSavedMat !== undefined) {
    obj.material = obj.userData._bloomSavedMat;
    obj.userData._bloomSavedMat = undefined;
  }
  if (obj.userData._bloomWasHidden !== undefined) {
    obj.visible = obj.userData._bloomWasHidden;
    obj.userData._bloomWasHidden = undefined;
  }
}

// ---------- canvas テクスチャ ----------
function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const cobbleTex = makeCanvas(256, 256, (g, w, h) => {
  // 地は墨 Kon の明度を変えた色 (夜の石畳でも灯が乗って見える明るさ)
  // I37 3周目: 地を青み寄せる (mauve 染めを抜く)
  g.fillStyle = '#313a5e'; g.fillRect(0, 0, w, h);
  const cell = 32;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const off = (y / cell) % 2 ? cell / 2 : 0;
      const v = 0.88 + Math.random() * 0.5;
      // I23 2周目: 石ごとの色傾け (暖い石 / 寒い石) — 均一な絵にならない
      const warm = Math.random() < 0.3 ? 10 : 0;
      const cool = Math.random() < 0.3 ? 10 : 0;
      // I37 3周目: 石を青み寄せる — 緑を減らし青を増やす (夜の青と灯の金の対比)
      const r = Math.round(66 * v + warm), gg = Math.round(76 * v), b = Math.round(118 * v + cool);
      g.fillStyle = `rgb(${r},${gg},${b})`;
      g.beginPath();
      const px = x + off + 2, py = y + 2, pw = cell - 4, ph = cell - 4, rad = 7;
      g.roundRect(px, py, pw, ph, rad);
      g.fill();
      // I23 2周目: 石面のすりへり (暗い点と明るい点のささくれ)
      for (let k = 0; k < 5; k++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(16,24,46,0.18)' : 'rgba(150,160,196,0.12)';
        g.fillRect(px + 2 + Math.random() * (pw - 4), py + 2 + Math.random() * (ph - 4), 2, 2);
      }
      // 灯の照り返しを少しだけ乗せる
      if (Math.random() < 0.12) {
        g.fillStyle = 'rgba(255,148,64,0.10)';
        g.beginPath(); g.roundRect(px, py, pw, ph, rad); g.fill();
      }
    }
  }
});
cobbleTex.wrapS = cobbleTex.wrapT = THREE.RepeatWrapping;
cobbleTex.repeat.set(70, 70);

const wallTex = makeCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#3a4468'; g.fillRect(0, 0, w, h);
  g.strokeStyle = '#252e4e'; g.lineWidth = 5;
  for (let i = 0; i <= 4; i++) { // 木骨
    g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
  }
  g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.03)';
  for (let i = 0; i < 60; i++) g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
});
wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping;

// ---------- I33: 質感の模様 (canvas) と 環境の映り込み ----------
// ART「質感」: 石畳・家の壁と屋根・城壁 (石)・橋 (木)・鎧と盾 (金属)。
// 色の模様は sRGB・roughness/bump の模様は data (色変えない) を使う。
function makeDataCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  return new THREE.CanvasTexture(c); // colorSpace は NoColorSpace のまま
}

// 石畳の roughness: 石の面は灯が映って滑らか (暗い)・継ぎ目は粗い (白い)
const cobbleRoughTex = makeDataCanvas(256, 256, (g, w, h) => {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, w, h);
  const cell = 32;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const off = (y / cell) % 2 ? cell / 2 : 0;
      const v = Math.round(112 + Math.random() * 78);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.roundRect(x + off + 2, y + 2, cell - 4, cell - 4, 7);
      g.fill();
    }
  }
});
cobbleRoughTex.wrapS = cobbleRoughTex.wrapT = THREE.RepeatWrapping;
cobbleRoughTex.repeat.set(70, 70);

// 石畳の bump: 継ぎ目が低い (暗い)・石が高い (明るい)
const cobbleBumpTex = makeDataCanvas(256, 256, (g, w, h) => {
  g.fillStyle = '#161616'; g.fillRect(0, 0, w, h);
  const cell = 32;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const off = (y / cell) % 2 ? cell / 2 : 0;
      const v = Math.round(150 + Math.random() * 80);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath();
      g.roundRect(x + off + 2, y + 2, cell - 4, cell - 4, 7);
      g.fill();
    }
  }
});
cobbleBumpTex.wrapS = cobbleBumpTex.wrapT = THREE.RepeatWrapping;
cobbleBumpTex.repeat.set(70, 70);

// I33 2周目: 石畳の法線マップ — 石の四辺をベベル (継ぎ目が低く・石が高い) で描く。
// bumpMap は継ぎ目を暗くするだけだが、法線マップだと灯の光がベベルに映る
// (塔の spotlight と街灯の灯が石の縁 catch する — 「灯の光が質感に映える」)。
// 向きは法線マップの決まりどおり: 緑 = +v (canvas の上)・赤 = +u (canvas の右)。
const cobbleNormalTex = makeDataCanvas(256, 256, (g, w, h) => {
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, w, h); // 継ぎ目と平面
  const cell = 32, bev = 4;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const off = (y / cell) % 2 ? cell / 2 : 0;
      const px = x + off + 2, py = y + 2, pw = cell - 4, ph = cell - 4;
      // 上辺: 石面が上の継ぎ目へ下がる → 法線は -v 寄り (緑が低い)
      let grad = g.createLinearGradient(0, py, 0, py + bev);
      grad.addColorStop(0, 'rgb(128,72,255)'); grad.addColorStop(1, 'rgb(128,128,255)');
      g.fillStyle = grad; g.fillRect(px, py, pw, bev);
      // 下辺: 下の継ぎ目へ下がる → 法線は +v 寄り (緑が高い)
      grad = g.createLinearGradient(0, py + ph - bev, 0, py + ph);
      grad.addColorStop(0, 'rgb(128,128,255)'); grad.addColorStop(1, 'rgb(128,186,255)');
      g.fillStyle = grad; g.fillRect(px, py + ph - bev, pw, bev);
      // 左辺: 左の継ぎ目へ下がる → 法線は +u 寄り (赤が高い)
      grad = g.createLinearGradient(px, 0, px + bev, 0);
      grad.addColorStop(0, 'rgb(186,128,255)'); grad.addColorStop(1, 'rgb(128,128,255)');
      g.fillStyle = grad; g.fillRect(px, py, bev, ph);
      // 右辺: 右の継ぎ目へ下がる → 法線は -u 寄り (赤が低い)
      grad = g.createLinearGradient(px + pw - bev, 0, px + pw, 0);
      grad.addColorStop(0, 'rgb(128,128,255)'); grad.addColorStop(1, 'rgb(72,128,255)');
      g.fillStyle = grad; g.fillRect(px + pw - bev, py, bev, ph);
      // 石面のすりへり (法線の小さな凸凹 — 灯が均一に映らない)
      for (let k = 0; k < 4; k++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(112,112,250,0.5)' : 'rgba(144,144,255,0.5)';
        g.fillRect(px + 4 + Math.random() * (pw - 8), py + 4 + Math.random() * (ph - 8), 2, 2);
      }
    }
  }
});
cobbleNormalTex.wrapS = cobbleNormalTex.wrapT = THREE.RepeatWrapping;
cobbleNormalTex.repeat.set(70, 70);

// 家の壁の roughness: 漆喰のざらつき (強い変化はつけない)
const wallRoughTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#e4e4e4'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 500; i++) {
    const v = Math.round(195 + Math.random() * 60);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
});

// I33 2周目: 壁の bump — 漆喰が盛り・木骨が凹む (灯が壁面を擦めて見える)。
const wallBumpTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, w, h); // 漆喰 (盛る)
  g.strokeStyle = '#4a4a4a'; g.lineWidth = 5;
  for (let i = 0; i <= 4; i++) { // 木骨 (凹む)
    g.beginPath(); g.moveTo(i * w / 4, 0); g.lineTo(i * w / 4, h); g.stroke();
  }
  g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
  for (let i = 0; i < 400; i++) {
    const v = Math.round(120 + Math.random() * 90);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }
});
wallBumpTex.wrapS = wallBumpTex.wrapT = THREE.RepeatWrapping;

// 屋根の瓦 (色の模様): 横の段 + 段ごとにずれた縦の目地 + 瓦の重なり影。
// 中間の灰色なので material の色 (墨藍) が色を決定する。
const roofTex = makeCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#c7cbdc'; g.fillRect(0, 0, w, h); // 目地
  const tw = 16, th = 16;
  for (let y = 0; y < h; y += th) {
    const off = (y / th) % 2 ? tw / 2 : 0;
    for (let x = -tw; x < w; x += tw) {
      const v = 202 + Math.round(Math.random() * 42);
      g.fillStyle = `rgb(${v},${v + 4},${v + 14})`;
      g.fillRect(x + off + 1, y + 1, tw - 2, th - 2);
      // 瓦の下の影 (重なり)
      g.fillStyle = 'rgba(30,36,64,0.30)';
      g.fillRect(x + off + 1, y + th - 4, tw - 2, 3);
    }
  }
});
roofTex.wrapS = roofTex.wrapT = THREE.RepeatWrapping;
roofTex.repeat.set(3, 2);

// I33 2周目: 瓦の roughness — 瓦の面は少し滑らか (月と灯が映る)・
// 目地と重なり影は粗い (灯が瓦の縁 catch する)。
const roofRoughTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#f0f0f0'; g.fillRect(0, 0, w, h); // 目地 (粗い)
  const tw = 16, th = 16;
  for (let y = 0; y < h; y += th) {
    const off = (y / th) % 2 ? tw / 2 : 0;
    for (let x = -tw; x < w; x += tw) {
      const v = Math.round(140 + Math.random() * 60);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + off + 1, y + 1, tw - 2, th - 2);
      g.fillStyle = 'rgba(240,240,240,0.8)'; // 重なり影 (粗い)
      g.fillRect(x + off + 1, y + th - 4, tw - 2, 3);
    }
  }
});
roofRoughTex.wrapS = roofRoughTex.wrapT = THREE.RepeatWrapping;
roofRoughTex.repeat.set(3, 2);

// 窓の灯 (I23 2周目): 八重金の障子 — 紙が光り、格子だけが暗い。
// emissiveMap として使うので、窓の面ごとに格子が 1 枚分の絵になる (UV は 0〜1 のまま)。
const winTex = makeCanvas(64, 64, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#fff3d8');
  grad.addColorStop(0.55, '#ffd98a');
  grad.addColorStop(1, '#f2ae5c');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // 格子 (暗い木)
  g.fillStyle = '#241a10';
  g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
  g.fillRect(0, 0, 3, h); g.fillRect(w - 3, 0, 3, h);
  for (let i = 1; i < 3; i++) g.fillRect(Math.round(i * w / 3) - 1, 0, 2, h);
  g.fillRect(0, Math.round(h / 2) - 1, w, 2);
});

// 城壁の石 (I33): 大きな石積み + 継ぎ目 +  weathering のささくれ。
// 中間の灰色なので material の色 (墨藍の石) が色を決定する。
function drawCastleStone(g, w, h) {
  g.fillStyle = '#2c3452'; g.fillRect(0, 0, w, h); // 継ぎ目 (低い)
  const bh = 42, bw = 64;
  let row = 0;
  for (let y = 0; y < h; y += bh) {
    const off = (row % 2) ? bw / 2 : 0;
    for (let x = -bw; x < w; x += bw) {
      const v = 168 + Math.round(Math.random() * 52);
      g.fillStyle = `rgb(${v},${v + 6},${v + 20})`;
      g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      for (let k = 0; k < 26; k++) {
        g.fillStyle = Math.random() < 0.5 ? 'rgba(16,24,46,0.20)' : 'rgba(150,160,196,0.16)';
        g.fillRect(x + off + 2 + Math.random() * (bw - 4), y + 2 + Math.random() * (bh - 4), 2, 2);
      }
    }
    row++;
  }
}
const castleStoneTex = makeCanvas(256, 256, drawCastleStone);
castleStoneTex.wrapS = castleStoneTex.wrapT = THREE.RepeatWrapping;
castleStoneTex.repeat.set(2, 2);
const towerStoneTex = makeCanvas(256, 256, drawCastleStone);
towerStoneTex.wrapS = towerStoneTex.wrapT = THREE.RepeatWrapping;
towerStoneTex.repeat.set(4, 3);

// I33 2周目: 城壁と塔の石の roughness — 石の面にばらつき・継ぎ目は粗い (白い)。
// 灯が石の面を擦って映る (城壁 (石) の質感)。
function drawCastleRough(g, w, h) {
  g.fillStyle = '#f2f2f2'; g.fillRect(0, 0, w, h); // 継ぎ目 (粗い)
  const bh = 42, bw = 64;
  let row = 0;
  for (let y = 0; y < h; y += bh) {
    const off = (row % 2) ? bw / 2 : 0;
    for (let x = -bw; x < w; x += bw) {
      const v = Math.round(150 + Math.random() * 70);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      for (let k = 0; k < 10; k++) {
        const v2 = Math.round(120 + Math.random() * 110);
        g.fillStyle = `rgb(${v2},${v2},${v2})`;
        g.fillRect(x + off + 2 + Math.random() * (bw - 4), y + 2 + Math.random() * (bh - 4), 3, 3);
      }
    }
    row++;
  }
}
const castleRoughTex = makeDataCanvas(256, 256, drawCastleRough);
castleRoughTex.wrapS = castleRoughTex.wrapT = THREE.RepeatWrapping;
castleRoughTex.repeat.set(2, 2);
const towerRoughTex = makeDataCanvas(256, 256, drawCastleRough);
towerRoughTex.wrapS = towerRoughTex.wrapT = THREE.RepeatWrapping;
towerRoughTex.repeat.set(4, 3);

// 木 (I33): 縦の木目 (cylinder の軸方向 = v) + 節。中間の灰色なので色は material が決定する。
// 橋 (ステージ 2) の材料にもこの模様を使う (ART「橋 (木)」)。
const woodTex = makeCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#d6d2c8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * w;
    const v = Math.round(150 + Math.random() * 70);
    g.strokeStyle = `rgba(${v},${v},${v + 8},${0.25 + Math.random() * 0.3})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.08 + i) * 3, y);
    g.stroke();
  }
  for (let k = 0; k < 3; k++) {
    g.strokeStyle = 'rgba(120,116,110,0.5)';
    g.lineWidth = 2;
    g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 4 + Math.random() * 4, 0, 7); g.stroke();
  }
});
woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping;

// I33 2周目: 木の roughness — 木目は少し粗く・節の間は滑らか (灯が筋に映える)。
const woodRoughTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = 'rgb(200,200,200)'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * w;
    const v = Math.round(140 + Math.random() * 90);
    g.strokeStyle = `rgba(${v},${v},${v},${0.3 + Math.random() * 0.4})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.08 + i) * 3, y);
    g.stroke();
  }
});
woodRoughTex.wrapS = woodRoughTex.wrapT = THREE.RepeatWrapping;

// 金属 (I33): 磨かれた金属 — 横の細かい筋 + 傷 + 明るい点。ほぼ白色なので色は material が決定する。
const metalTex = makeCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#e9e9f2'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const v = 205 + Math.round(Math.random() * 50);
    g.fillStyle = `rgba(${v},${v},${v + 6},0.5)`;
    g.fillRect(0, y, w, 1);
  }
  for (let i = 0; i < 26; i++) {
    const y = Math.random() * h;
    g.strokeStyle = Math.random() < 0.5 ? 'rgba(90,96,120,0.35)' : 'rgba(255,255,255,0.4)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.random() * w, y);
    g.lineTo(Math.random() * w, y + (Math.random() - 0.5) * 6);
    g.stroke();
  }
});
metalTex.wrapS = metalTex.wrapT = THREE.RepeatWrapping;

// I33 2周目: 金属の roughness — 横の磨き目 + 傷 (磨かれた筋は滑らか・深い傷は粗い)。
// roughness が筋ごとに違うので、envMap と灯の光が鎧と盾に**均一に映らない** —
// 「灯の光が質感に映える」を金属で作る (brushed metal の映り込み)。
const metalRoughTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = 'rgb(188,188,188)'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 2) {
    const v = Math.round(120 + Math.random() * 110);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(0, y, w, 1 + (Math.random() < 0.3 ? 1 : 0));
  }
  for (let i = 0; i < 22; i++) {
    const y = Math.random() * h;
    const v = Math.random() < 0.5 ? 96 : 236; // 磨かれた傷 (滑らか) / 深い傷 (粗い)
    g.strokeStyle = `rgba(${v},${v},${v},0.6)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.random() * w, y);
    g.lineTo(Math.random() * w, y + (Math.random() - 0.5) * 6);
    g.stroke();
  }
});
metalRoughTex.wrapS = metalRoughTex.wrapT = THREE.RepeatWrapping;

// I33 3周目: 瓦の bump — 瓦の面が盛り (上端が明るく・重なり影は凹む)・目地は凹む。
// bumpMap で月の光と灯が瓦の縁を擦って映る (屋根の質感に灯が映える)。
const roofBumpTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#3c3c3c'; g.fillRect(0, 0, w, h); // 目地 (凹む)
  const tw = 16, th = 16;
  for (let y = 0; y < h; y += th) {
    const off = (y / th) % 2 ? tw / 2 : 0;
    for (let x = -tw; x < w; x += tw) {
      const grad = g.createLinearGradient(0, y + 1, 0, y + th - 1);
      grad.addColorStop(0, '#d8d8d8');   // 瓦の上端 (盛る)
      grad.addColorStop(0.72, '#9a9a9a');
      grad.addColorStop(1, '#4a4a4a');   // 重なり影 (凹む)
      g.fillStyle = grad;
      g.fillRect(x + off + 1, y + 1, tw - 2, th - 2);
    }
  }
});
roofBumpTex.wrapS = roofBumpTex.wrapT = THREE.RepeatWrapping;
roofBumpTex.repeat.set(3, 2);

// I33 3周目: 城壁と塔の石の bump — 石の面が盛り (中心が一段高い)・継ぎ目は凹む。
// 灯が石の面と継ぎ目を擦って映る (城壁 (石) の質感に灯が映える)。
function drawCastleBump(g, w, h) {
  g.fillStyle = '#303030'; g.fillRect(0, 0, w, h); // 継ぎ目 (凹む)
  const bh = 42, bw = 64;
  let row = 0;
  for (let y = 0; y < h; y += bh) {
    const off = (row % 2) ? bw / 2 : 0;
    for (let x = -bw; x < w; x += bw) {
      const v = 150 + Math.round(Math.random() * 60);
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x + off + 2, y + 2, bw - 4, bh - 4);
      // 石の面は中心が一段高い ( dom のかたち — 灯が面の中心に集まる)
      const v2 = v + 34;
      g.fillStyle = `rgba(${v2},${v2},${v2},0.55)`;
      g.fillRect(x + off + 7, y + 7, bw - 14, bh - 14);
      for (let k = 0; k < 12; k++) {
        const v3 = Math.round(110 + Math.random() * 110);
        g.fillStyle = `rgb(${v3},${v3},${v3})`;
        g.fillRect(x + off + 2 + Math.random() * (bw - 4), y + 2 + Math.random() * (bh - 4), 3, 3);
      }
    }
    row++;
  }
}
const castleBumpTex = makeDataCanvas(256, 256, drawCastleBump);
castleBumpTex.wrapS = castleBumpTex.wrapT = THREE.RepeatWrapping;
castleBumpTex.repeat.set(2, 2);
const towerBumpTex = makeDataCanvas(256, 256, drawCastleBump);
towerBumpTex.wrapS = towerBumpTex.wrapT = THREE.RepeatWrapping;
towerBumpTex.repeat.set(4, 3);

// I33 3周目: 木の bump — 木目が凹む (筋は暗い)・木目の間は盛る。
// 灯が木目に沿って映る (橋 (木) の質感に灯が映える)。
const woodBumpTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) {
    const x = Math.random() * w;
    const v = Math.round(70 + Math.random() * 50);
    g.strokeStyle = `rgba(${v},${v},${v},${0.35 + Math.random() * 0.35})`;
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= h; y += 16) g.lineTo(x + Math.sin(y * 0.08 + i) * 3, y);
    g.stroke();
  }
});
woodBumpTex.wrapS = woodBumpTex.wrapT = THREE.RepeatWrapping;

// I33 3周目: 金属の法線マップ — 横の磨き目 + 傷 (法線の細かい凸凹)。
// roughnessMap だけでは映り込みが均一だが、法線マップだと灯の光が
// 磨き目に沿って**かたよりなく**映る (brushed metal — 鎧と盾が灯を catch する)。
const metalNormalTex = makeDataCanvas(128, 128, (g, w, h) => {
  g.fillStyle = 'rgb(128,128,255)'; g.fillRect(0, 0, w, h);
  // 横の磨き目: 行ごとに緑 (v 方向の法線) を少し振る — 灯が筋で映る
  for (let y = 0; y < h; y += 2) {
    const gv = 116 + Math.round(Math.random() * 24); // 116..140 (128 のまわり)
    g.fillStyle = `rgb(128,${gv},255)`;
    g.fillRect(0, y, w, 1 + (Math.random() < 0.3 ? 1 : 0));
  }
  // 傷: u 方向の長い筋 (赤が高い/低い — 傷の縁が灯を catch する)
  for (let i = 0; i < 22; i++) {
    const y = Math.random() * h;
    const rv = Math.random() < 0.5 ? 106 : 150;
    g.strokeStyle = `rgba(${rv},128,255,0.55)`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(Math.random() * w, y);
    g.lineTo(Math.random() * w, y + (Math.random() - 0.5) * 6);
    g.stroke();
  }
});
metalNormalTex.wrapS = metalNormalTex.wrapT = THREE.RepeatWrapping;

// 金属の環境の映り込み (ART「金属には RoomEnvironment と PMREM」)。
// scene.environment は全局に入れない (夜全体が明るくなって 5 色の気配が壊れる) —
// 金属の material だけ envMap として当て、envMapIntensity で強さを絞る。
const envTex = (() => {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const t = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  return t;
})();

const skyTex = makeCanvas(1024, 512, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#0a0f22');
  grad.addColorStop(0.55, '#131c38');
  grad.addColorStop(0.8, '#1d2a4e');
  grad.addColorStop(1, '#27365c');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
  // 星
  for (let i = 0; i < 420; i++) {
    const y = Math.random() * h * 0.7;
    const a = 0.25 + Math.random() * 0.6 * (1 - y / (h * 0.75));
    g.fillStyle = `rgba(207,216,255,${a})`;
    const s = Math.random() < 0.08 ? 2 : 1;
    g.fillRect(Math.random() * w, y, s, s);
  }
  // 月
  const mx = w * 0.72, my = h * 0.24;
  const halo = g.createRadialGradient(mx, my, 6, mx, my, 70);
  halo.addColorStop(0, 'rgba(207,216,255,0.55)');
  halo.addColorStop(1, 'rgba(207,216,255,0)');
  g.fillStyle = halo; g.beginPath(); g.arc(mx, my, 70, 0, 7); g.fill();
  g.fillStyle = '#dfe6ff'; g.beginPath(); g.arc(mx, my, 22, 0, 7); g.fill();
  g.fillStyle = 'rgba(150,165,220,0.5)';
  g.beginPath(); g.arc(mx - 7, my - 4, 5, 0, 7); g.fill();
  g.beginPath(); g.arc(mx + 6, my + 7, 3.5, 0, 7); g.fill();
  // I46: 空の雲 — 月の手前を横切る薄い筋と、地平に寄れた雲の帯。
  // (動く雲の帯は後の cloudBand — ここは動かない筋)
  const wisp = (x, y, rx, ry, a, col) => {
    g.save();
    g.translate(x, y); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 1, 0, 0, rx);
    gr.addColorStop(0, `rgba(${col},${a})`);
    gr.addColorStop(0.55, `rgba(${col},${a * 0.5})`);
    gr.addColorStop(1, `rgba(${col},0)`);
    g.fillStyle = gr; g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill();
    g.restore();
  };
  // 月の光をすこし散らす薄い雲 (月のまわり)
  wisp(mx - 34, my + 12, 95, 16, 0.15, '96,110,164');
  wisp(mx + 44, my - 20, 72, 12, 0.11, '96,110,164');
  wisp(mx + 6, my + 34, 120, 14, 0.09, '86,100,152');
  // 地平に寄れた雲の帯 (sky の下端 = 地平の附近)
  for (let i = 0; i < 7; i++) {
    const x = (i + 0.5) / 7 * w + (Math.random() - 0.5) * 70;
    wisp(x, h * (0.6 + Math.random() * 0.17), 90 + Math.random() * 80, 11 + Math.random() * 9,
         0.09 + Math.random() * 0.07, '72,88,142');
  }
  // I99: 地平に町の灯が溶ける — 灯花の薄い暖色の帯 (很低い・明暗は夜のまま)。
  // 街の光が低い雲に反射したように空と町の光をつなぐ。
  wisp(w * 0.5, h * 0.58, w * 0.52, h * 0.085, 0.10, '255,148,64');
  wisp(w * 0.22, h * 0.62, w * 0.2, h * 0.05, 0.06, '255,148,64');
  wisp(w * 0.8, h * 0.61, w * 0.22, h * 0.05, 0.06, '255,148,64');
  // I99: 明るい星の数本 (十字の小さな光芒つき — 月のまわり以外に)
  for (let i = 0; i < 9; i++) {
    const sx = Math.random() * w, sy = Math.random() * h * 0.5;
    if (Math.abs(sx - mx) < 90 && Math.abs(sy - my) < 90) continue; // 月のまわりは空ける
    g.fillStyle = 'rgba(224,231,255,0.9)';
    g.fillRect(sx - 1, sy - 1, 2, 2);
    g.fillStyle = 'rgba(207,216,255,0.35)';
    g.fillRect(sx - 4, sy, 9, 1);
    g.fillRect(sx, sy - 4, 1, 9);
  }
});

// I33 2周目: 異方性フィルタ — 石畳の地面は斜めから見る角度が浅く、灯の光が
// 筋になって残る。無いと遠景の模様が滲んで灯が質感に映えない (上限 8 は重さ対策)。
const ANISO = (renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
  ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
for (const t of [
  cobbleTex, cobbleRoughTex, cobbleBumpTex, cobbleNormalTex,
  wallTex, wallRoughTex, wallBumpTex, roofTex, roofRoughTex,
  castleStoneTex, towerStoneTex, castleRoughTex, towerRoughTex,
  woodTex, woodRoughTex, metalTex, metalRoughTex,
  // I33 3周目: 新しい模様も同じ枠 (斜めから見る角度が浅い面でも灯が映る)
  roofBumpTex, castleBumpTex, towerBumpTex, woodBumpTex, metalNormalTex,
]) t.anisotropy = ANISO;

// ---------- 空 ----------
{
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(420, 32, 20),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false })
  );
  scene.add(sky);
}

// ---------- 明かり ----------
// I37 3周目: 夜の青を澄ませる — 空は青を濃く・地面のねは紫を抜いて青み
//   (石畳の mauve 染みの原因的一半)。強度 1.35 のまま (明るさの床 40 の枠)。
const hemi = new THREE.HemisphereLight(0x43599c, 0x252d4d, 1.35);
scene.add(hemi);

const moon = new THREE.DirectionalLight(0x93a7ff, 1.5);
moon.position.set(-60, 80, -40);
moon.castShadow = true;
moon.shadow.mapSize.set(2048, 2048);
moon.shadow.camera.left = -75; moon.shadow.camera.right = 75;
moon.shadow.camera.top = 75; moon.shadow.camera.bottom = -75;
moon.shadow.camera.near = 10; moon.shadow.camera.far = 260;
moon.shadow.bias = -0.0006;
// I99: normalBias — 影の面ノイズ (acne) を取って柔らかい影を clean にする
moon.shadow.normalBias = 0.03;
moon.shadow.radius = 4;
scene.add(moon);
// I99: 月の反対側からの薄い寒色のフィル光 (影なし) — 影の側が真っ黒にならず、
// 夜の立体感が深まる (月の光と寒暖で分ける・ART「半球光+平行光」の枠の中)。
// I37 3周目: 0.45 → 0.6 — 影の側と暗い敵の体が黒く潰れない (夜の青みはそのまま)
const moonFill = new THREE.DirectionalLight(0x43589a, 0.6);
moonFill.position.set(55, 38, 62);
scene.add(moonFill);

// ---------- 地面 ----------
{
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(150, 48),
    new THREE.MeshStandardMaterial({
      map: cobbleTex,
      roughnessMap: cobbleRoughTex,
      // I33 2周目: bumpMap → normalMap (石のベベルに灯が映る — 光が質感に映える)
      normalMap: cobbleNormalTex, normalScale: new THREE.Vector2(0.8, 0.8),
      // I33 3周目: roughness を少し下げて薄い envMap — 塔の spotlight と街灯の
      // 灯が石畳に筋になって映る (夜の道のつや — 灯の光が質感に映える)。
      roughness: 0.78, metalness: 0.0,
      envMap: envTex, envMapIntensity: 0.15,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);
}

// ---------- 光のたまり (地面に灯の光を落とす面・あとで合一する) ----------
const lightPools = []; // { x, z, r, s }

// ---------- 灯台の塔 ----------
let towerFlame = null; // 塔の炎 (I09: 塔が傷つけられた時に少し光らせる)
const towerLight = new THREE.PointLight(C_TOUKA, 160, 220, 1.5);
towerLight.position.set(0, 25, 0);
scene.add(towerLight);
// 塔の強い灯: 火室から下へ落とす spotlight (影は月の平行光が持ち・たまりは光の面で)
// I37 3周目: 広場の白飛びをおさえて少し弱く・彩度を金の側へ
const towerSpot = new THREE.SpotLight(0xff9e42, 215, 130, 0.52, 0.85, 1.5);
towerSpot.position.set(0, 25.2, 0);
towerSpot.target.position.set(0, 0, 0);
scene.add(towerSpot, towerSpot.target);
{
  lightPools.push({ x: 0, z: 0, r: 19, s: 0.34 }); // 塔のまわりの大きな光のたまり (I37 3周目: 広場の白飛びをおさえて少し弱く)
  // I23 2周目: 塔の形を作り込む —
  //  - 石の部品を 2 つの合一メッシュ (明るい胴 / 暗い石) にまとめる (draw call 12 → 4)
  //  - 2 段的な台座・胴の石帯 3 段・軒_under の欄間輪・屋根の包みと頂の包みと尖り
  //  - 炎は火室の内 (前は隠れていた) から屋根の先の上へ — かざりの炎が見える
  const tower = new THREE.Group();
  // I33 3周目: 石の bump — 灯が塔の胴と台座の石を擦って映る
  const stone = new THREE.MeshStandardMaterial({ color: 0x465178, map: towerStoneTex, roughnessMap: towerRoughTex, bumpMap: towerBumpTex, bumpScale: 0.12, roughness: 0.9 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x354066, map: towerStoneTex, roughnessMap: towerRoughTex, bumpMap: towerBumpTex, bumpScale: 0.12, roughness: 0.9 });
  const stoneGeos = [], darkGeos = [];
  const put = (geos, geo, y) => { geo.translate(0, y, 0); geos.push(geo); return geo; };
  // 2 段的な台座
  put(darkGeos, new THREE.CylinderGeometry(8.0, 8.6, 0.9, 24), 0.45);
  put(darkGeos, new THREE.CylinderGeometry(6.8, 7.6, 1.3, 24), 1.55);
  // 胴 (下太の上細い)
  put(stoneGeos, new THREE.CylinderGeometry(3.0, 4.6, 21, 20), 12.85);
  // 胴の石帯 3 段 (胴のすぼまりについて出す)
  put(darkGeos, new THREE.CylinderGeometry(4.25, 4.35, 0.4, 20), 8);
  put(darkGeos, new THREE.CylinderGeometry(3.78, 3.88, 0.4, 20), 14);
  put(darkGeos, new THREE.CylinderGeometry(3.4, 3.5, 0.4, 20), 19);
  // 胴の門 (大通り +x 向き・暗い板の扉)
  const door = new THREE.BoxGeometry(1.5, 2.6, 0.35);
  door.rotateY(Math.PI / 2);
  door.translate(4.3, 3.6, 0);
  darkGeos.push(door);
  // 軒_under の欄間輪と軒・火室・火室の輪・屋根・頂の包みと尖り
  put(darkGeos, new THREE.CylinderGeometry(4.3, 3.1, 1.0, 20), 23.85);
  put(darkGeos, new THREE.CylinderGeometry(4.9, 3.9, 0.7, 20), 24.7);
  put(stoneGeos, new THREE.CylinderGeometry(2.7, 2.7, 3.2, 12), 26.6);
  put(darkGeos, new THREE.CylinderGeometry(3.2, 2.8, 0.45, 12), 28.4);
  put(darkGeos, new THREE.ConeGeometry(3.5, 2.4, 12), 29.8);
  put(darkGeos, new THREE.SphereGeometry(0.26, 10, 8), 31.1);
  put(darkGeos, new THREE.CylinderGeometry(0.05, 0.1, 0.9, 6), 31.7);
  // I23 3周目: 塔の作り込み 3 —
  //  - 胴の根に支え石 6 本 (暗い石・門 (+x) を避けて)
  //  - 台座の上段に女墙 12 個 (夜の王の城の女墙と同じ文法)
  //  - 軒の上に見張り床の欄間 (支柱 12 + 手すり帯) — 火室を囲む
  for (let k = 0; k < 6; k++) {
    const a = k / 6 * Math.PI * 2 + Math.PI / 6;
    const pier = new THREE.BoxGeometry(1.4, 6.4, 1.2);
    pier.applyMatrix4(new THREE.Matrix4().makeRotationY(a));
    pier.translate(Math.sin(a) * 4.2, 3.5, Math.cos(a) * 4.2);
    darkGeos.push(pier);
  }
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2 + 0.26;
    const merlon = new THREE.BoxGeometry(0.8, 0.8, 0.5);
    merlon.applyMatrix4(new THREE.Matrix4().makeRotationY(a));
    merlon.translate(Math.sin(a) * 6.05, 2.55, Math.cos(a) * 6.05);
    darkGeos.push(merlon);
  }
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2;
    const rp = new THREE.BoxGeometry(0.09, 0.55, 0.09);
    rp.translate(Math.sin(a) * 4.55, 25.32, Math.cos(a) * 4.55);
    darkGeos.push(rp);
  }
  put(darkGeos, new THREE.CylinderGeometry(4.62, 4.62, 0.09, 20), 25.62);
  const towerStone = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(stoneGeos), stone);
  const towerDark = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(darkGeos), stoneDark);
  towerStone.castShadow = true; towerStone.receiveShadow = true;
  towerDark.castShadow = true; towerDark.receiveShadow = true;
  tower.add(towerStone, towerDark);

  // 光る窓 (光る面・障子の格子模様): 火室 6 + 胴の細い窓 3
  const winMat = new THREE.MeshStandardMaterial({
    color: 0x1a1208, emissive: C_YAEKIN, emissiveIntensity: 2.4,
    emissiveMap: winTex, side: THREE.DoubleSide
  });
  const towerWinGeos = [];
  const tw = new THREE.Object3D();
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * Math.PI * 2;
    const win = new THREE.PlaneGeometry(1.1, 1.9);
    tw.position.set(Math.sin(a) * 2.72, 26.6, Math.cos(a) * 2.72);
    tw.rotation.set(0, a, 0);
    tw.updateMatrix();
    win.applyMatrix4(tw.matrix);
    towerWinGeos.push(win);
  }
  const slits = [[0.6, 9, 4.12], [2.7, 14, 3.74], [4.8, 18, 3.44]];
  for (const [a, y, r] of slits) {
    const win = new THREE.PlaneGeometry(0.5, 1.1);
    tw.position.set(Math.sin(a) * r, y, Math.cos(a) * r);
    tw.rotation.set(0, a, 0);
    tw.updateMatrix();
    win.applyMatrix4(tw.matrix);
    towerWinGeos.push(win);
  }
  // 門の上に小さな灯 (戸の灯 — 火室の窓と同じ光る面・I23 3周目)
  const doorWin = new THREE.PlaneGeometry(0.5, 0.5);
  tw.position.set(4.42, 5.25, 0);
  tw.rotation.set(0, Math.PI / 2, 0);
  tw.updateMatrix();
  doorWin.applyMatrix4(tw.matrix);
  towerWinGeos.push(doorWin);
  const towerWins = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(towerWinGeos), winMat);
  towerWins.layers.enable(BLOOM_LAYER); // 塔の窓は光る物
  tower.add(towerWins);

  // 炎 (屋根の先の上 — かざりの炎)
  const flame = new THREE.Mesh(
    new THREE.SphereGeometry(1.0, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0x000000, emissive: C_TOUKA, emissiveIntensity: 3.2 })
  );
  flame.position.y = 32.4;
  flame.name = 'towerFlame';
  flame.layers.enable(BLOOM_LAYER);
  towerFlame = flame;
  tower.add(flame);
  scene.add(tower);
}

// ---------- 家並み (合一して draw call を減らす) ----------
// I23 3周目: 町の作り込み —
//  - 家ごとの色傾け (壁と屋根の vertexColors) で均一な並みにならない
//  - 軒の板・隅柱・戸・戸の頂の飾り・街灯の蓋を townTrim・戸の段石と路縁石を
//    townStoneTrim に合一 (draw call は +2 のみ)
//  - 屋根は家の平面に合わせてのばす (max(w,d) の一辺ではなく w/2+ov と d/2+ov)
//  - 外の 2 列目 (r 76〜86・暗い家 12 軒) で町に奥行き (同じメッシュに合一)
//  - 窓は壁面に置く (前の周は ly が家の中心基準で、高い家は屋根より上
//    宙に浮いていた — 直した) + 障子の格子 (winTex の emissiveMap・塔の窓と同じ文法)
const townTrimGeos = []      // 町の木の飾り (軒・隅柱・戸・頂の飾り・街灯の蓋など) — あとで合一
const townStoneTrimGeos = [] // 町の石の飾り (戸の段石・路縁石など) — あとで合一
{
  const wallGeos = [], roofGeos = [], winGeos = [];
  const dummy = new THREE.Object3D();
  // 家ごとの色傾け (明度 + 暖寒の少し) — vertexColors の面に加える
  const tint = (geo, v, wc) => {
    const n = geo.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = v * (1 + wc); col[i * 3 + 1] = v; col[i * 3 + 2] = v * (1 - wc);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  };
  const houseCount = 26;
  for (let i = 0; i < houseCount; i++) {
    const a = (i / houseCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.12;
    // 大通り (南・+z 方向) の両脇は空ける
    const deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
    if (deg > 78 && deg < 102) continue;
    // 城への道 (北・-z 方向) も空ける (I28・城が見えるように)
    if (deg > 168 && deg < 192) continue;
    const r = 62 + Math.random() * 10;
    const w = 7 + Math.random() * 5, d = 6 + Math.random() * 4, hgt = 5 + Math.random() * 4;
    const hx = Math.sin(a) * r, hz = Math.cos(a) * r;
    const wc = (Math.random() - 0.5) * 0.08;
    // 壁 (家ごとの色傾け)
    dummy.position.set(hx, hgt / 2, hz);
    dummy.rotation.set(0, a + Math.PI, 0); // 中心Facing
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const wall = new THREE.BoxGeometry(w, hgt, d);
    wall.applyMatrix4(dummy.matrix);
    tint(wall, 0.82 + Math.random() * 0.3, wc);
    wallGeos.push(wall);

    // 軒の板 (壁より一回り大きい・屋根の縁)
    dummy.position.y = hgt - 0.07;
    dummy.updateMatrix();
    const eave = new THREE.BoxGeometry(w + 1.15, 0.24, d + 1.15);
    eave.applyMatrix4(dummy.matrix);
    townTrimGeos.push(eave);

    // 隅柱 4 本 (暗い木・壁の隅)
    dummy.position.y = hgt / 2;
    dummy.updateMatrix();
    for (const cx of [-1, 1]) {
      for (const cz of [-1, 1]) {
        const post = new THREE.BoxGeometry(0.26, hgt + 0.06, 0.26);
        post.translate(cx * (w / 2 - 0.05), 0, cz * (d / 2 - 0.05));
        post.applyMatrix4(dummy.matrix);
        townTrimGeos.push(post);
      }
    }

    // 屋根 (平面に合わせてのばす・四隅は家の隅と揃う)
    const roofH = 2.3 + Math.random() * 1.3;
    dummy.position.y = hgt + roofH / 2 - 0.12;
    dummy.rotation.y = a + Math.PI + Math.PI / 4;
    dummy.scale.set(w / 2 + 0.6, roofH, d / 2 + 0.6);
    dummy.updateMatrix();
    const roof = new THREE.ConeGeometry(1, 1, 4);
    roof.applyMatrix4(dummy.matrix);
    tint(roof, 0.85 + Math.random() * 0.25, wc * 0.5);
    roofGeos.push(roof);
    dummy.scale.set(1, 1, 1);

    // 頂の飾り (背の高い家・ apex の小さな飾り)
    if (hgt > 7.5) {
      const fin = new THREE.BoxGeometry(0.2, 0.6, 0.2);
      fin.translate(hx, hgt + roofH + 0.05, hz);
      townTrimGeos.push(fin);
    }

    // 戸 (中心側の壁・central からずれた所) + 戸の段石
    const doorX = (Math.random() < 0.5 ? -1 : 1) * (w / 2 - 1.45);
    dummy.position.set(hx, hgt / 2, hz);
    dummy.rotation.set(0, a + Math.PI, 0);
    dummy.updateMatrix();
    const door = new THREE.BoxGeometry(1.15, 2.3, 0.16);
    door.translate(doorX, 1.15 - hgt / 2, d / 2 + 0.06);
    door.applyMatrix4(dummy.matrix);
    townTrimGeos.push(door);
    const step = new THREE.BoxGeometry(1.65, 0.16, 0.8);
    step.translate(doorX, 0.08 - hgt / 2, d / 2 + 0.5);
    step.applyMatrix4(dummy.matrix);
    townStoneTrimGeos.push(step);

    // 中心側の壁に光る窓 2〜4 個 (壁面に・戸と重ならせない)
    const nWin = 2 + Math.floor(Math.random() * 3);
    for (let k = 0; k < nWin; k++) {
      const win = new THREE.PlaneGeometry(0.9, 1.2);
      const lx = (Math.random() - 0.5) * (w - 2);
      const wy = 1.5 + Math.random() * Math.max(0.6, hgt - 2.7); // 世界の高さ (壁の上)
      if (Math.abs(lx - doorX) < 1.35 && wy < 3.1) continue; // 戸と重ならない
      const wm = new THREE.Matrix4().makeTranslation(lx, wy - hgt / 2, d / 2 + 0.03).premultiply(dummy.matrix);
      win.applyMatrix4(wm);
      winGeos.push(win);
    }
    // 家の前の小さな光のたまり (窓の灯が地面に落ちる)
    // I99: 少し強く (町の灯のたまりを実感しやすく)
    // I146 (4 周目): 窓の灯のたまりを一段強く (家の前の暖さが道まで届く)
    lightPools.push({
      x: Math.sin(a) * (r - d / 2 - 2.5), z: Math.cos(a) * (r - d / 2 - 2.5),
      r: 4.5, s: 0.52,
    });
  }

  // 外の 2 列目 (r 76〜86・暗い背の高い家) — 町に奥行き (同じメッシュに合一)
  const row2 = 12;
  for (let i = 0; i < row2; i++) {
    const a = (i / row2) * Math.PI * 2 + 0.26 + (Math.random() - 0.5) * 0.1;
    const deg = ((a * 180 / Math.PI) % 360 + 360) % 360;
    if (deg > 70 && deg < 110) continue;  // 大通りの缺口
    if (deg > 160 && deg < 200) continue; // 城への道
    const r = 76 + Math.random() * 10;
    const w = 8 + Math.random() * 5, d = 7 + Math.random() * 4, hgt = 6 + Math.random() * 5;
    dummy.position.set(Math.sin(a) * r, hgt / 2, Math.cos(a) * r);
    dummy.rotation.set(0, a + Math.PI, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    const wall = new THREE.BoxGeometry(w, hgt, d);
    wall.applyMatrix4(dummy.matrix);
    tint(wall, 0.6 + Math.random() * 0.18, 0);
    wallGeos.push(wall);
    // 軒の板
    dummy.position.y = hgt - 0.06;
    dummy.updateMatrix();
    const eave = new THREE.BoxGeometry(w + 0.9, 0.2, d + 0.9);
    eave.applyMatrix4(dummy.matrix);
    townTrimGeos.push(eave);
    // 屋根
    const roofH = 2.4 + Math.random() * 1.4;
    dummy.position.y = hgt + roofH / 2 - 0.1;
    dummy.rotation.y = a + Math.PI + Math.PI / 4;
    dummy.scale.set(w / 2 + 0.5, roofH, d / 2 + 0.5);
    dummy.updateMatrix();
    const roof = new THREE.ConeGeometry(1, 1, 4);
    roof.applyMatrix4(dummy.matrix);
    tint(roof, 0.55 + Math.random() * 0.15, 0);
    roofGeos.push(roof);
    dummy.scale.set(1, 1, 1);
    // 疏かな光る窓 1〜2 (遠くの灯・町に奥行き)
    const nWin = 1 + Math.floor(Math.random() * 2);
    dummy.rotation.set(0, a + Math.PI, 0);
    dummy.updateMatrix();
    for (let k = 0; k < nWin; k++) {
      const win = new THREE.PlaneGeometry(0.8, 1.1);
      const lx = (Math.random() - 0.5) * (w - 2.5);
      const wy = 2 + Math.random() * Math.max(0.6, hgt - 3.4);
      const wm = new THREE.Matrix4().makeTranslation(lx, wy - hgt / 2, d / 2 + 0.03).premultiply(dummy.matrix);
      win.applyMatrix4(wm);
      winGeos.push(win);
    }
  }

  const walls = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(wallGeos),
    new THREE.MeshStandardMaterial({ map: wallTex, roughnessMap: wallRoughTex, bumpMap: wallBumpTex, bumpScale: 0.12, color: 0xc2cbe4, roughness: 0.95, vertexColors: true })
  );
  walls.castShadow = true; walls.receiveShadow = true;
  const roofs = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(roofGeos),
    new THREE.MeshStandardMaterial({ color: 0x2f3a68, map: roofTex, roughnessMap: roofRoughTex, bumpMap: roofBumpTex, bumpScale: 0.15, roughness: 0.8, metalness: 0.05, vertexColors: true })
  );
  roofs.castShadow = true;
  const wins = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(winGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_YAEKIN, emissiveIntensity: 1.6, emissiveMap: winTex, side: THREE.DoubleSide })
  );
  wins.layers.enable(BLOOM_LAYER); // 家の窓は光る物
  scene.add(walls, roofs, wins);
}

// ---------- 紋章 (I46: 灯守の紋 — 輪の中のつり提げの灯籠と炎・自分で考えた紋) ----------
// 既存の的家紋に似せない: 外輪 + 細い内輪 + つり革 + 灯籠 (蓋・ふくらんだ胴・骨・中の炎・台) + 両側の点。
// 金の絵 (透明の地) — emissiveMap として幟旗と城壁の幟に使う (鍍金の紋章が光る)。
const crestTex = makeCanvas(256, 256, (g, w, h) => {
  const cx = w / 2, cy = h / 2;
  g.strokeStyle = '#ffd98a'; g.fillStyle = '#ffd98a';
  // 外輪と内の細い輪
  g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, 106, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cy, 92, 0, Math.PI * 2); g.stroke();
  // つり革 (上の小さな輪)
  g.lineWidth = 4; g.beginPath(); g.arc(cx, cy - 62, 7, 0, Math.PI * 2); g.stroke();
  // 灯籠の蓋 (台形)
  g.beginPath();
  g.moveTo(cx - 26, cy - 44); g.lineTo(cx + 26, cy - 44);
  g.lineTo(cx + 16, cy - 54); g.lineTo(cx - 16, cy - 54);
  g.closePath(); g.fill();
  // 灯籠の胴 (ふくらんだ四角)
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(cx - 22, cy - 40);
  g.quadraticCurveTo(cx - 34, cy - 4, cx - 22, cy + 30);
  g.lineTo(cx + 22, cy + 30);
  g.quadraticCurveTo(cx + 34, cy - 4, cx + 22, cy - 40);
  g.closePath(); g.stroke();
  // 骨 (横の筋 3 本)
  g.lineWidth = 2.5;
  for (const yy of [-22, -4, 14]) {
    g.beginPath(); g.moveTo(cx - 27, cy + yy); g.lineTo(cx + 27, cy + yy); g.stroke();
  }
  // 中の炎 (しずく)
  g.beginPath();
  g.moveTo(cx, cy - 14);
  g.quadraticCurveTo(cx + 10, cy - 2, cx, cy + 8);
  g.quadraticCurveTo(cx - 10, cy - 2, cx, cy - 14);
  g.fill();
  // 台 (下の小さな箱)
  g.fillRect(cx - 14, cy + 32, 28, 8);
  // 両側の点
  g.beginPath(); g.arc(cx - 58, cy - 2, 5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx + 58, cy - 2, 5, 0, Math.PI * 2); g.fill();
});

// ---------- 城 (I28): ステージ 3「夜の王の城」 ----------
// I77 (2 周目): 焚き口の火の位置 (スプライトは glowTex の後に足す — brazierTops を使う)。
const brazierTops = [];
// 北 (-z) の大きな城。町の中どこからでも見えて、霧に溶けていく (ART「遠景」)。
// 夜の王は門から出てくる。城の前の広場は丸い舗地 (八重金の輪のインレイ)。
// 全ステージ同じ町の地図を使う (ステージ 2 の城の壁と橋の環境は次の回で足す)。
{
  const stoneGeos = [], roofGeos = [], winGeos = [];
  const box = (w, h, d, x, y, z) => {
    const g = new THREE.BoxGeometry(w, h, d);
    g.translate(x, y, z);
    return g;
  };
  const cyl = (rt, rb, h, seg, x, y, z) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    g.translate(x, y, z);
    return g;
  };
  const cone = (r, h, seg, x, y, z) => {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(x, y, z);
    return g;
  };
  // 門 (z=-58): 太い柱 2 本 + 大きな横木。夜の王はここから出てくる。
  stoneGeos.push(box(3.2, 9, 3.2, -5.5, 4.5, -58), box(3.2, 9, 3.2, 5.5, 4.5, -58));
  stoneGeos.push(box(15, 2.6, 3.6, 0, 9.6, -58));    // 横木
  stoneGeos.push(box(16.5, 1.0, 4.4, 0, 11.3, -58)); // 上の石
  roofGeos.push(cone(2.6, 3.4, 4, -5.5, 10.9, -58), cone(2.6, 3.4, 4, 5.5, 10.9, -58));
  // 門の両側に延びる壁
  stoneGeos.push(box(16, 5.5, 2.2, -15.5, 2.75, -60), box(16, 5.5, 2.2, 15.5, 2.75, -60));
  // 天守 (z=-82): 高い真ん中の塔 + 脇の塔 2 つ
  stoneGeos.push(cyl(6.5, 8, 26, 10, 0, 13, -82));
  roofGeos.push(cone(7.6, 8, 10, 0, 30, -82));
  stoneGeos.push(cyl(2.6, 3.2, 16, 8, -11, 8, -78), cyl(2.6, 3.2, 16, 8, 11, 8, -78));
  roofGeos.push(cone(3.4, 4.5, 8, -11, 18.2, -78), cone(3.4, 4.5, 8, 11, 18.2, -78));
  // 門の両側の焚き口 (盃が光る)
  stoneGeos.push(cyl(0.5, 0.7, 3, 6, -5.5, 1.5, -54), cyl(0.5, 0.7, 3, 6, 5.5, 1.5, -54));
  winGeos.push(cyl(0.9, 0.5, 0.8, 8, -5.5, 3.4, -54), cyl(0.9, 0.5, 0.8, 8, 5.5, 3.4, -54));
  // 光る窓 (八重金): 天守のまわり 7 つ + 門の柱 2 つ
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.4;
    const g = new THREE.BoxGeometry(0.7, 1.3, 0.25);
    g.rotateY(a);
    g.translate(Math.sin(a) * 6.9, 8 + (k % 3) * 6, -82 + Math.cos(a) * 6.9);
    winGeos.push(g);
  }
  winGeos.push(box(1.0, 1.8, 0.25, -5.5, 6.5, -56.3), box(1.0, 1.8, 0.25, 5.5, 6.5, -56.3));
  const castleStone = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(stoneGeos),
    new THREE.MeshStandardMaterial({ color: 0x465178, map: castleStoneTex, roughnessMap: castleRoughTex, bumpMap: castleBumpTex, bumpScale: 0.12, roughness: 0.88 }));
  castleStone.castShadow = true; castleStone.receiveShadow = true;
  scene.add(castleStone);
  const castleRoof = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(roofGeos),
    new THREE.MeshStandardMaterial({ color: 0x2f3a68, map: roofTex, roughnessMap: roofRoughTex, bumpMap: roofBumpTex, bumpScale: 0.15, roughness: 0.8, metalness: 0.05 }));
  castleRoof.castShadow = true;
  scene.add(castleRoof);
  const castleWin = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(winGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_YAEKIN, emissiveIntensity: 1.6 }));
  castleWin.layers.enable(BLOOM_LAYER); // 城の窓と焚き口は光る物
  scene.add(castleWin);
  // 城の前の広場: 丸い舗地 (石畳より少し明るい地 + 八重金の輪のインレイ)
  const plazaTex = makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#3a4260';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(18,24,44,0.85)';
    g.lineWidth = 2;
    for (let r = 22; r < 130; r += 22) {
      g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke();
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * 22, h / 2 + Math.sin(a) * 22);
      g.lineTo(w / 2 + Math.cos(a) * 130, h / 2 + Math.sin(a) * 130);
      g.stroke();
    }
    // 八重金の輪のインレイ (広場の家紋)
    g.strokeStyle = 'rgba(255,217,138,0.5)';
    g.lineWidth = 3;
    g.beginPath(); g.arc(w / 2, h / 2, 46, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 12, 0, Math.PI * 2); g.stroke();
    for (let k = 0; k < 600; k++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(16,24,46,0.22)' : 'rgba(122,132,168,0.16)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  plazaTex.anisotropy = ANISO; // I33 2周目: 広場も斜めから見る (灯が映える)
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(20, 40),
    // I33 3周目: roughness を下げて薄い envMap — 焚き口の火と灯が広場の舗地に映る
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.8, envMap: envTex, envMapIntensity: 0.15 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0.03, -50);
  plaza.receiveShadow = true;
  scene.add(plaza);
  // I77 (2 周目): 広場と王前の道の仕上げ — 立石の輪・焚き口 4 つ・幟旗 4 本。
  // 石の部品は 1 つのメッシュに合一 (draw call +1)、幟旗は布と鍍金 (光る物) で +2。
  // 焚き口の火はスプライト (glowTex の後に brazierTops から作る)。
  const propGeos = [], clothGeos = [], crestGeos = [];
  // 広場を取り囲む立石の輪 (r 19・低く広い・夜の王の広場の境)
  for (let k = 0; k < 10; k++) {
    const a = (k / 10) * Math.PI * 2 + 0.31;
    const g = new THREE.BoxGeometry(1.1, 2.2 + (k % 3) * 0.5, 0.8);
    g.rotateY(a + 0.4);
    g.translate(Math.sin(a) * 19, 1.1 + (k % 3) * 0.25, -50 + Math.cos(a) * 19);
    propGeos.push(g);
  }
  // 焚き口: 石の台 + 盃 (火は後でスプライトを載せる)
  const braziers = [[-5, -42], [5, -42], [-9.5, -52], [9.5, -52]];
  for (const [bx, bz] of braziers) {
    propGeos.push(cyl(0.34, 0.5, 1.15, 8, bx, 0.575, bz)); // 台
    propGeos.push(cyl(0.72, 0.4, 0.42, 10, bx, 1.32, bz)); // 盃
    brazierTops.push({ x: bx, y: 1.62, z: bz });
  }
  // 幟旗の柱 (王前の道の両側): 柱 + 横木 + 墨の布 + 金の家紋 (光る)
  const poles = [[-6.5, -36], [6.5, -36], [-6.5, -47], [6.5, -47]];
  for (const [px2, pz2] of poles) {
    propGeos.push(cyl(0.09, 0.12, 5.4, 6, px2, 2.7, pz2));
    propGeos.push(box(1.5, 0.09, 0.09, px2, 5.15, pz2));
    const cg = new THREE.PlaneGeometry(1.25, 3.1);
    cg.translate(px2, 3.5, pz2);
    clothGeos.push(cg);
    const kg = new THREE.CircleGeometry(0.34, 12);
    kg.translate(px2, 4.1, pz2 + 0.02);
    crestGeos.push(kg);
  }
  const plazaProps = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(propGeos),
    new THREE.MeshStandardMaterial({ color: 0x3c466e, map: castleStoneTex, roughnessMap: castleRoughTex, bumpMap: castleBumpTex, bumpScale: 0.1, roughness: 0.9 }));
  // I32 3 周目: 影を落とす物を絞る — 焚き口と幟旗の柱は細いので影を落とさない
  // (月の影のパスから外れる。広場の灯と光のたまりが在処を作るので看不破)。
  plazaProps.castShadow = false; plazaProps.receiveShadow = true;
  scene.add(plazaProps);
  const plazaCloth = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(clothGeos),
    new THREE.MeshStandardMaterial({ color: 0x2a3352, roughness: 0.95, side: THREE.DoubleSide }));
  scene.add(plazaCloth);
  const plazaCrest = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(crestGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_YAEKIN, emissiveIntensity: 1.4,
      emissiveMap: crestTex, side: THREE.DoubleSide })); // I46: 丸ではなく灯守の紋 (自分で考えた紋章)
  plazaCrest.layers.enable(BLOOM_LAYER); // 鍍金の家紋は光る物
  scene.add(plazaCrest);
  // 光のたまり: 門の前と焚き口の下
  lightPools.push({ x: 0, z: -52, r: 9, s: 0.42 });
  lightPools.push({ x: -5.5, z: -54, r: 3.5, s: 0.5 });
  lightPools.push({ x: 5.5, z: -54, r: 3.5, s: 0.5 });
  // I77: 焚き口の下にも光のたまり (点の光を足さずに火の気配を出す)
  for (const [bx, bz] of braziers) lightPools.push({ x: bx, z: bz, r: 4.5, s: 0.5 });
}

// ---------- 王前の石灯籠 (I28 3 周目): 王前の道の両側に 1 対 ----------
// 石の部品は 1 つのメッシュに合一 (draw call +1)、光る火室はもう 1 つ (+1・BLOOM_LAYER)。
// 光のたまりは既存の lightPools メッシュに合一される (新しい draw call は無い)。
// 幟旗 (r 36/47) の手前 — 広場への入口を示す目印にもなる。
{
  const stoneGeos = [], winGeos = [];
  const cyl = (rt, rb, h, seg, x, y, z) => {
    const g = new THREE.CylinderGeometry(rt, rb, h, seg);
    g.translate(x, y, z);
    return g;
  };
  const cone = (r, h, seg, x, y, z) => {
    const g = new THREE.ConeGeometry(r, h, seg);
    g.translate(x, y, z);
    return g;
  };
  for (const sx of [-9.5, 9.5]) {
    const sz = -30;
    stoneGeos.push(cyl(0.5, 0.72, 0.5, 8, sx, 0.25, sz));   // 台座
    stoneGeos.push(cyl(0.26, 0.34, 2.6, 8, sx, 1.8, sz));   // 柱
    stoneGeos.push(cyl(0.62, 0.48, 0.34, 8, sx, 3.27, sz)); // 火室の台
    stoneGeos.push(cone(0.85, 0.7, 6, sx, 4.3, sz));        // 笠
    const jewel = new THREE.SphereGeometry(0.16, 8, 6);
    jewel.translate(sx, 4.78, sz);
    stoneGeos.push(jewel);                                  // 頂の宝珠
    winGeos.push(cyl(0.42, 0.42, 0.62, 6, sx, 3.75, sz));  // 光る火室 (灯花)
  }
  const lanternStone = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(stoneGeos),
    new THREE.MeshStandardMaterial({ color: 0x3c466e, map: castleStoneTex, roughnessMap: castleRoughTex, bumpMap: castleBumpTex, bumpScale: 0.1, roughness: 0.9 }));
  // I32 3 周目: 影を落とす物を絞る — 石灯籠は很小的な飾りなので影のパスから外す
  lanternStone.castShadow = false; lanternStone.receiveShadow = true;
  scene.add(lanternStone);
  const lanternWin = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(winGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_TOUKA, emissiveIntensity: 1.5 }));
  lanternWin.layers.enable(BLOOM_LAYER); // 灯籠の火は光る物
  scene.add(lanternWin);
  // 光のたまり (合一メッシュへ — 点の光は増やさない)
  lightPools.push({ x: -9.5, z: -30, r: 4.5, s: 0.45 });
  lightPools.push({ x: 9.5, z: -30, r: 4.5, s: 0.45 });
}

// ---------- 城壁・橋と城の飾り (I46: ステージ 2「城外の壁と橋」の景色と城の飾り) ----------
// 剣士の動ける範囲 (r 50) の外に置く — 遊びを壊さずに、門と天守のまわりに
// 城壁の続き (女墙と角の櫓)・堀と橋・紋章の幟旗を足す (draw call +4)。
{
  const stoneGeos = [], woodGeos = [], clothGeos = [];
  const box = (w2, h2, d2, x, y, z) => { const g2 = new THREE.BoxGeometry(w2, h2, d2); g2.translate(x, y, z); return g2; };
  const cyl = (rt, rb, h2, seg, x, y, z) => { const g2 = new THREE.CylinderGeometry(rt, rb, h2, seg); g2.translate(x, y, z); return g2; };
  const cone = (r2, h2, seg, x, y, z) => { const g2 = new THREE.ConeGeometry(r2, h2, seg); g2.translate(x, y, z); return g2; };
  // 城壁の続き: 門の両側の壁 (x ±23.5) をさらに外へ延ばす + 女墙 (城壁の上の歯) + 角の櫓
  for (const s of [-1, 1]) {
    stoneGeos.push(box(21, 5.5, 2.2, s * 34, 2.75, -60));        // 壁の続き (x 23.5..44.5)
    for (let k = 0; k < 8; k++) {                                 // 女墙
      stoneGeos.push(box(1.1, 0.9, 2.4, s * (25 + k * 2.5), 5.95, -60));
    }
    stoneGeos.push(cyl(2.7, 3.1, 9, 10, s * 46, 4.5, -60));      // 角の櫓
    stoneGeos.push(cone(3.4, 3.2, 10, s * 46, 10.6, -60));       // 櫓の屋根
  }
  // 旗の柱 (木): 門の上 2 本 + 天守の先 1 本
  woodGeos.push(cyl(0.09, 0.12, 5.2, 6, -5.5, 14.4, -58), cyl(0.09, 0.12, 5.2, 6, 5.5, 14.4, -58));
  woodGeos.push(cyl(0.12, 0.16, 7.5, 6, 0, 37.5, -82));
  // 橋 (木・ART「橋 (木)」): 堀の上 (x 0 の道) — 床・手すり・支え
  woodGeos.push(box(3.6, 0.28, 9.5, 0, 0.45, -74.5));            // 床
  for (const s of [-1, 1]) {
    for (let k = 0; k < 5; k++) {                                 // 手すり支柱
      woodGeos.push(box(0.14, 1.0, 0.14, s * 1.7, 1.0, -70.6 - k * 1.95));
    }
    woodGeos.push(box(0.16, 0.12, 9.5, s * 1.7, 1.52, -74.5));   // 手すり
  }
  for (const zz of [-71.5, -77.5]) {
    woodGeos.push(box(3.2, 0.5, 0.7, 0, 0.2, zz));               // 支え (堀の中)
  }
  const wallExt = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(stoneGeos),
    new THREE.MeshStandardMaterial({ color: 0x465178, map: castleStoneTex, roughnessMap: castleRoughTex, bumpMap: castleBumpTex, bumpScale: 0.12, roughness: 0.88 }));
  wallExt.castShadow = false; wallExt.receiveShadow = true; // 町の外 (影のパスから外す — I32 の枠)
  scene.add(wallExt);
  const bridge = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(woodGeos),
    new THREE.MeshStandardMaterial({ color: 0x6a5138, map: woodTex, roughnessMap: woodRoughTex, bumpMap: woodBumpTex, bumpScale: 0.1, roughness: 0.9 }));
  bridge.castShadow = false; bridge.receiveShadow = true;
  scene.add(bridge);
  // 堀の水: 暗い面 — 月の光と環境がすこし映る (roughness を低めてつやを出す)
  const moat = new THREE.Mesh(new THREE.PlaneGeometry(64, 6.5),
    new THREE.MeshStandardMaterial({ color: 0x101a38, roughness: 0.18, metalness: 0.25,
      envMap: envTex, envMapIntensity: 0.35 }));
  moat.rotation.x = -Math.PI / 2;
  moat.position.set(0, 0.05, -74.5);
  scene.add(moat);
  // 幟旗 (紋章つき): 城壁に 4 枚 + 門の上 2 枚 + 天守の先 1 枚 (布は墨の地・紋は鍍金の光)
  const banner = (x, y, z, w2, h2) => {
    const g2 = new THREE.PlaneGeometry(w2, h2);
    g2.translate(x, y, z);
    clothGeos.push(g2);
  };
  for (const s of [-1, 1]) {
    banner(s * 10.5, 3.4, -58.75, 1.5, 4.4);   // 城壁の幟 (門の両側)
    banner(s * 16.5, 3.4, -58.75, 1.5, 4.4);
    banner(s * 5.5, 14.2, -58, 1.7, 3.6);      // 門の上の旗
  }
  banner(0, 37.2, -82, 2.4, 5.2);              // 天守の旗
  const banners = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(clothGeos),
    new THREE.MeshStandardMaterial({
      color: 0x2a3352, roughness: 0.95, side: THREE.DoubleSide,
      emissive: C_YAEKIN, emissiveIntensity: 1.15, emissiveMap: crestTex,
    }));
  banners.layers.enable(BLOOM_LAYER); // 鍍金の紋章は光る物 (光る物だけが光る強さ — I06 の枠)
  scene.add(banners);
}

// ---------- 街灯 ----------
{
  const postGeos = [], lampGeos = [];
  const spots = [
    [5, 18], [-5, 34], [5, 50], [-5, -22], [5, -40], [-5, -56],
    // I23 3周目: 広場の灯 4 本 (塔のまわり r 13.5 — 大通りと城への道を避けて)
    [6.75, 11.69], [6.75, -11.69], [-6.75, -11.69], [-6.75, 11.69]
  ];
  // I32: 点の光を絞る — 街灯の点光は塔のそばの 2 本だけにする
  // (ART「点の光は数を絞り、遠い灯は光る面とブルームで見せる」。
  // 残りの街灯は光る提灯 (emissive + ブルーム) と地面の光のたまりで見せる)。
  // I32 2 周目: さらに 1 本にする (塔の光と大通りの提灯の面・光のたまりで足りる)。
  // I99: 2 本に戻す (塔のそばと大通りの真ん中 — 地面の光のたまりを実光でも作る)。
  const LAMP_LIGHTS = 2;
  for (let li = 0; li < spots.length; li++) {
    const [x, z] = spots[li];
    const post = new THREE.CylinderGeometry(0.09, 0.13, 3.4, 8);
    post.translate(x, 1.7, z);
    postGeos.push(post);
    const lamp = new THREE.SphereGeometry(0.32, 10, 8);
    lamp.scale(1, 0.78, 1); // 提灯の形 (縦に短い球)
    lamp.translate(x, 3.55, z);
    lampGeos.push(lamp);
    // 提灯の蓋と台 (木の飾り — 合一メッシュへ・I23 3周目)
    const capTop = new THREE.CylinderGeometry(0.13, 0.18, 0.1, 8);
    capTop.translate(x, 3.83, z);
    townTrimGeos.push(capTop);
    const capBot = new THREE.CylinderGeometry(0.18, 0.13, 0.09, 8);
    capBot.translate(x, 3.27, z);
    townTrimGeos.push(capBot);
    if (li < LAMP_LIGHTS) {
      const pl = new THREE.PointLight(0xffb066, 20, 34, 1.5);
      pl.position.set(x, 3.55, z);
      scene.add(pl);
    }
    // 街灯の下の光のたまり (I99: 少し強く) — 広場の灯は少し弱く (I23 3周目)
    // I146 (4 周目): 大通りの 6 本を一段強く + 道沿いに伸びる光の筋を足す
    //   (灯が大通りに沿って地面へ流れる — 町の光のたまりを実感しやすく)
    lightPools.push(li < 6 ? { x, z, r: 6.5, s: 1.08 } : { x, z, r: 5.5, s: 0.9 });
    if (li < 6) lightPools.push({ x: x * 0.55, z, r: 2.4, s: 0.4, sx: 0.9, sz: 2.6 });
  }
  const posts = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(postGeos),
    new THREE.MeshStandardMaterial({ color: 0x232a44, roughness: 0.8, metalness: 0.3 }));
  // I32 2 周目: 影を落とす物を絞る — 街灯の柱は細いので影を落とさない
  // (月の影のパスから外れる。夜の細い影は看不破な量)。
  posts.castShadow = false;
  const lamps = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(lampGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_TOUKA, emissiveIntensity: 2.6 }));
  lamps.layers.enable(BLOOM_LAYER); // 街灯の提灯は光る物
  scene.add(posts, lamps);
}

// ---------- 門と通りの奥の目印 (I11: 敵の出发口「闇の口」) ----------
// 波はここからやってくる。家並みの缺口 (門) と、その反対側の暗い側 (通りの奥)。
const MOUTHS = [
  { a: Math.PI / 2,  spread: 0.24, rMin: 44, rMax: 58, w: 0.6 }, // 門 (家並みの缺口)
  { a: -Math.PI / 2, spread: 0.28, rMin: 46, rMax: 60, w: 0.4 }, // 通りの奥 (暗い側)
];
{
  const gateGeos = [], lanternGeos = [];
  for (const m of MOUTHS) {
    const r = 56;
    const sx = Math.sin(m.a), sz = Math.cos(m.a);   // 中心からの向き
    const lx = Math.cos(m.a), lz = -Math.sin(m.a); // 横向き
    const gx = sx * r, gz = sz * r;
    for (const side of [-1, 1]) {
      const post = new THREE.CylinderGeometry(0.32, 0.42, 6, 8);
      post.translate(gx + lx * 3 * side, 3, gz + lz * 3 * side);
      gateGeos.push(post);
    }
    const lintel = new THREE.BoxGeometry(7.8, 0.55, 0.9);
    lintel.rotateY(m.a); // 中心-facing
    lintel.translate(gx, 6.2, gz);
    gateGeos.push(lintel);
    const cap = new THREE.BoxGeometry(8.6, 0.3, 1.2);
    cap.rotateY(m.a);
    cap.translate(gx, 6.65, gz);
    gateGeos.push(cap);
    // 門の提灯 (闇の口の目印・光る物)
    const lantern = new THREE.SphereGeometry(0.42, 10, 8);
    lantern.translate(gx, 5.1, gz);
    lanternGeos.push(lantern);
    // 門の下の小さな光のたまり
    lightPools.push({ x: gx * 0.9, z: gz * 0.9, r: 5.5, s: 0.3 });
  }
  const gates = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(gateGeos),
    new THREE.MeshStandardMaterial({ color: 0x232a44, roughness: 0.85, metalness: 0.2 }));
  // I32 2 周目: 影を落とす物を絞る — 門は町の外 (r 56) の暗がりにあり、
  // 影のパスから外す (光る提灯と光のたまりの目印はそのまま)。
  gates.castShadow = false;
  const gateLanterns = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(lanternGeos),
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_TOUKA, emissiveIntensity: 2.2 }));
  gateLanterns.layers.enable(BLOOM_LAYER); // 門の提灯は光る物
  scene.add(gates, gateLanterns);
}

// ---------- 大通り と 広場 (I23 3周目) ----------
// 大通り (塔から門へ +x・塔から通りの奥へ -x) と塔のまわりの広場を別の舗地で作る —
// 石畳の地より一段明るく、縁に路縁石と八重金のインレイ。draw call +2。
{
  const streetTex = makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#3c4566'; g.fillRect(0, 0, w, h); // 地 (石畳より明るい)
    const cell = 64; // 大きな石畳 (大通りは町の道より広い)
    for (let y = 0; y < h; y += cell) {
      for (let x = 0; x < w; x += cell) {
        const off = (y / cell) % 2 ? cell / 2 : 0;
        const v = 0.9 + Math.random() * 0.35;
        const warm = Math.random() < 0.35 ? 12 : 0;
        g.fillStyle = `rgb(${Math.round(84 * v + warm)},${Math.round(92 * v)},${Math.round(122 * v)})`;
        g.beginPath();
        g.roundRect(x + off + 3, y + 3, cell - 6, cell - 6, 8);
        g.fill();
        for (let k = 0; k < 6; k++) {
          g.fillStyle = Math.random() < 0.5 ? 'rgba(16,24,46,0.16)' : 'rgba(160,170,204,0.12)';
          g.fillRect(x + off + 5 + Math.random() * (cell - 12), y + 5 + Math.random() * (cell - 12), 2, 2);
        }
      }
    }
    // 道の両縁の暗い縁取り (canvas の上下 = 道の両側)
    g.fillStyle = 'rgba(16,24,46,0.5)';
    g.fillRect(0, 0, w, 10); g.fillRect(0, h - 10, w, 10);
    // 道の真ん中の八重金の薄いインレイの筋
    g.fillStyle = 'rgba(255,217,138,0.26)';
    g.fillRect(0, h / 2 - 2, w, 4);
  });
  streetTex.wrapS = streetTex.wrapT = THREE.RepeatWrapping;
  streetTex.repeat.set(6, 1);
  streetTex.anisotropy = ANISO;
  // I33 3周目: 大通りの roughness と法線 — 石畳の模様を共用する (repeat を道の
  // 縦横の比に替えるだけ)。灯が道にも筋になって映る (敷地が明るい分よく見える)。
  const streetRoughTex = cobbleRoughTex.clone();
  streetRoughTex.repeat.set(12, 2);
  streetRoughTex.needsUpdate = true;
  const streetNormalTex = cobbleNormalTex.clone();
  streetNormalTex.repeat.set(12, 2);
  streetNormalTex.needsUpdate = true;
  // 道は 2 本: 塔から門へ (+x) と塔から通りの奥へ (-x・闇の側の目印の道)
  const streetGeos = [];
  const south = new THREE.PlaneGeometry(46, 8); // x 11〜57
  south.rotateX(-Math.PI / 2);
  south.translate(34, 0.02, 0);
  streetGeos.push(south);
  const north = new THREE.PlaneGeometry(41, 8); // x -15〜-56
  north.rotateX(-Math.PI / 2);
  north.translate(-35.5, 0.02, 0);
  streetGeos.push(north);
  const street = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(streetGeos),
    new THREE.MeshStandardMaterial({
      map: streetTex,
      roughnessMap: streetRoughTex,
      normalMap: streetNormalTex, normalScale: new THREE.Vector2(0.7, 0.7),
      // I33 3周目: roughness を下げて薄い envMap — 灯が道に筋になって映る
      roughness: 0.72, envMap: envTex, envMapIntensity: 0.15,
    }));
  street.receiveShadow = true;
  scene.add(street);
  // 道の両縁の路縁石 (石の飾り・合一メッシュへ)
  for (const x0 of [16, -19]) {
    const dir = x0 > 0 ? 1 : -1;
    for (let k = 0; k < 12; k++) {
      for (const s of [-1, 1]) {
        const curb = new THREE.BoxGeometry(2.6, 0.34, 0.55);
        curb.translate(x0 + dir * k * 3.4 + (Math.random() - 0.5) * 0.3, 0.17, s * 4.45);
        townStoneTrimGeos.push(curb);
      }
    }
  }

  // 塔のまわりの広場 (r 15・同心の目地 + 八重金のひし形の輪のインレイ)
  const plazaTex = makeCanvas(256, 256, (g, w, h) => {
    g.fillStyle = '#3a4364'; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(18,24,44,0.7)';
    g.lineWidth = 2;
    for (let r = 26; r < 132; r += 18) {
      g.beginPath(); g.arc(w / 2, h / 2, r, 0, Math.PI * 2); g.stroke();
    }
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2;
      g.beginPath();
      g.moveTo(w / 2 + Math.cos(a) * 26, h / 2 + Math.sin(a) * 26);
      g.lineTo(w / 2 + Math.cos(a) * 132, h / 2 + Math.sin(a) * 132);
      g.stroke();
    }
    // 八重金の輪 2 つ + ひし形のインレイの輪 12 個
    g.strokeStyle = 'rgba(255,217,138,0.35)';
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(w / 2, h / 2, 60, 0, Math.PI * 2); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 118, 0, Math.PI * 2); g.stroke();
    g.fillStyle = 'rgba(255,217,138,0.4)';
    for (let k = 0; k < 12; k++) {
      const a = k / 12 * Math.PI * 2 + 0.26;
      g.save();
      g.translate(w / 2 + Math.cos(a) * 100, h / 2 + Math.sin(a) * 100);
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, -5); g.lineTo(3.5, 0); g.lineTo(0, 5); g.lineTo(-3.5, 0);
      g.closePath(); g.fill();
      g.restore();
    }
    for (let k = 0; k < 500; k++) {
      g.fillStyle = Math.random() < 0.5 ? 'rgba(16,24,46,0.2)' : 'rgba(130,140,176,0.14)';
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
  });
  plazaTex.anisotropy = ANISO;
  const plaza = new THREE.Mesh(new THREE.CircleGeometry(15, 40),
    // I33 3周目: roughness を下げて薄い envMap — 塔の灯が広場の舗地に映る
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.78, envMap: envTex, envMapIntensity: 0.15 }));
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = 0.025;
  plaza.receiveShadow = true;
  scene.add(plaza);
  // 広場のうん色の光のたまり (塔の灯が広場の舗地に乗る)
  lightPools.push({ x: 0, z: 0, r: 16, s: 0.13 }); // I37 3周目: 同上 (少し弱く)
}

// ---------- 町の木の飾り・石の飾り (合一・draw call +2) ----------
// 軒の板・隅柱・戸・頂の飾り・街灯の蓋 (木) と 戸の段石・路縁石 (石) を
// それぞれ 1 つのメッシュに合一 (家並みと同じ文法・I23 3周目)。
{
  const trim = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(townTrimGeos),
    new THREE.MeshStandardMaterial({ color: 0x2b2338, roughness: 0.9, metalness: 0.05 }));
  // I32 3 周目: 影を落とす物を絞る — 軒の板・隅柱・戸は薄い飾りなので影のパスから
  // 外す (家並みの壁と屋根の影はそのまま。夜の薄い影は看不破な量)。
  trim.castShadow = false; trim.receiveShadow = true;
  scene.add(trim);
  const stoneTrim = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(townStoneTrimGeos),
    new THREE.MeshStandardMaterial({ color: 0x39415f, roughness: 0.95 }));
  stoneTrim.castShadow = false; stoneTrim.receiveShadow = true; // 低い石・影のパスから外す
  scene.add(stoneTrim);
}

// ---------- 光のたまりの合一メッシュ (draw call 1 つ) ----------
{
  const glowTex = makeCanvas(128, 128, (g, w, h) => {
    const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
    grad.addColorStop(0, 'rgba(255,255,255,0.9)');
    grad.addColorStop(0.35, 'rgba(255,255,255,0.4)');
    grad.addColorStop(0.7, 'rgba(255,255,255,0.12)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad; g.fillRect(0, 0, w, h);
  });
  const geos = [];
  // I37 3周目: たまりを金の彩度高く (加算で白く飛ばない — 夜の青との対比)
  const warm = new THREE.Color(0xff9e42);
  for (const p of lightPools) {
    // I146: sx / sz でelongated にできる (大通りの灯の光の筋)
    const g = new THREE.PlaneGeometry(p.r * 2 * (p.sx || 1), p.r * 2 * (p.sz || 1));
    g.rotateX(-Math.PI / 2);
    g.translate(p.x, 0.04, p.z);
    const n = g.attributes.position.count;
    const col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      col[i * 3] = warm.r * p.s;
      col[i * 3 + 1] = warm.g * p.s;
      col[i * 3 + 2] = warm.b * p.s;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geos.push(g);
  }
  const poolMesh = new THREE.Mesh(
    BufferGeometryUtils.mergeGeometries(geos),
    new THREE.MeshBasicMaterial({
      map: glowTex, vertexColors: true, transparent: true,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
    })
  );
  poolMesh.renderOrder = 2;
  scene.add(poolMesh);
}

// ---------- 遠景の山 (I46: 手前の山は霧に溶かしたまま・遠くの山は地平に重ねる) ----------
{
  const geos = [];
  for (let i = 0; i < 7; i++) {
    const a = i / 7 * Math.PI * 2 + 0.4;
    const r = 170 + Math.random() * 60;
    const h = 40 + Math.random() * 45;
    const m = new THREE.ConeGeometry(35 + Math.random() * 30, h, 5);
    m.translate(Math.sin(a) * r, h / 2 - 6, Math.cos(a) * r);
    geos.push(m);
  }
  const mountains = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos),
    new THREE.MeshStandardMaterial({ color: 0x1a2240, roughness: 1, fog: true }));
  scene.add(mountains);
  // I46: 遠くの山並み — 霧の向こう (fog の距離 210 を超えるので fog:false で
  // 地平の sky (#27365c) より少し暗い色に混ぜて「溶けた山」に見せる)。
  const farGeos = [];
  for (let i = 0; i < 9; i++) {
    const a = i / 9 * Math.PI * 2 + 1.1;
    const r = 265 + Math.random() * 55;
    const h = 60 + Math.random() * 50;
    const m = new THREE.ConeGeometry(45 + Math.random() * 35, h, 4);
    m.translate(Math.sin(a) * r, h / 2 - 8, Math.cos(a) * r);
    farGeos.push(m);
  }
  const farMountains = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(farGeos),
    new THREE.MeshBasicMaterial({ color: 0x212c50, fog: false }));
  scene.add(farMountains);
}

// ---------- 遠景 3 (I46: 灯台の塔の光の筋・遠い火・動く雲の帯) ----------
// 3 周目: 遠くの景色に「動き」を足す —
//  - 灯台の塔の光の筋: 火室の炎から向かいの 2 本の光の筋がゆっくり夜空を掃く
//    (灯台の灯の絵。炎の上に薄い縦の光の柱も)。
//  - 遠い火: 町の外 (闇の側)・山の裾に遠い番所と村の火がゆらめく (霧に溶けるが見える)。
//  - 動く雲の帯: 地平沿いに薄い雲がゆっくり流れる (skyTex の動かない筋 + この動く帯)。
// draw call +4 (光の筋 1 + 遠い火 2 + 雲の帯 1)。遊びのロジックは変えない。

// 灯台の塔の光の筋: 向かいの 2 本の筋 + 炎上の薄い縦の光の柱。
// I146 (4 周目): コーンから**交差するグラデの面**へ — 前のコーンは横から
//   見ると硬いシルエットの縁が出て、タイトルでは空の隅の橙のくさびに見えた。
//   面の長辺を alpha 0 へ溶かすグラデの面 2 枚 (直交) を向きごとに重ねる:
//   どの角度でも 1 枚は正面向き (縁が柔らかい)・もう 1 枚は縦縞になる。
//   加算合成 (先が明るく・先へ向かって消える)。BLOOM_LAYER には載せない
//   (炎自身はブルームする — 筋を白く飛ばさない)。
const beamGroup = new THREE.Group();
beamGroup.position.set(0, 32.4, 0); // 塔の炎の位置 (flame.position.y と同じ)
{
  const LEN = 78, WID = 11;
  // 筋のグラデ (canvas): u = 長さ方向 (先 u=0 が明るく → 先へ向かって消える)・
  //   v = 幅方向 (中央が峰のガウス — 長辺の硬い縁を消す)
  const beamTex = makeCanvas(128, 128, (g, w, h) => {
    // u: 長さ方向 (先 u=0 が明るく → 先へ向かって消える・前のコーンの pow(1-t,1.7))
    const along = g.createLinearGradient(0, 0, w, 0);
    along.addColorStop(0, 'rgba(255,158,66,1)');
    along.addColorStop(0.35, 'rgba(255,158,66,0.48)');
    along.addColorStop(0.7, 'rgba(255,158,66,0.12)');
    along.addColorStop(1, 'rgba(255,158,66,0)');
    g.fillStyle = along; g.fillRect(0, 0, w, h);
    // v: 幅方向 — 縁を消す (destination-in で中央だけ残す・硬いシルエット縁対策)
    const across = g.createLinearGradient(0, 0, 0, h);
    across.addColorStop(0, 'rgba(0,0,0,0)');
    across.addColorStop(0.25, 'rgba(0,0,0,0.55)');
    across.addColorStop(0.5, 'rgba(0,0,0,1)');
    across.addColorStop(0.75, 'rgba(0,0,0,0.55)');
    across.addColorStop(1, 'rgba(0,0,0,0)');
    g.globalCompositeOperation = 'destination-in';
    g.fillStyle = across; g.fillRect(0, 0, w, h);
    g.globalCompositeOperation = 'source-over';
  });
  // 先を原点へ・+x へ伸びる面 (u=0 が先)
  const plane = (len, wid) => {
    const g2 = new THREE.PlaneGeometry(len, wid);
    g2.translate(len / 2, 0, 0);
    return g2;
  };
  const geos = [];
  for (const dir of [1, -1]) {
    const horiz = plane(LEN, WID);
    horiz.rotateX(-Math.PI / 2);   // 水平の面 (x と z を含む)
    const vert = plane(LEN, WID);  // 垂直の面 (x と y を含む)
    for (const g2 of [horiz, vert]) {
      if (dir < 0) g2.rotateY(Math.PI); // -x へ向ける
      geos.push(g2);
    }
  }
  // 炎の上の薄い縦の光の柱 (灯が夜空へ立ちのぼる) — 同じく交差する面で作る
  const SH = 16, PW = 4.6;
  for (const rot of [0, Math.PI / 2]) {
    const g2 = plane(SH, PW);
    g2.rotateZ(Math.PI / 2);  // 長さを +y へ (先 = 炎の側が下)
    g2.rotateY(rot);
    g2.translate(0, 0.4, 0);
    geos.push(g2);
  }
  const towerBeams = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos),
    new THREE.MeshBasicMaterial({
      map: beamTex, transparent: true, opacity: 0.62,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    }));
  towerBeams.renderOrder = 2;
  beamGroup.add(towerBeams);
  scene.add(beamGroup);
}

// 遠い火: 町の外 (闇の側) の遠い番所と村の火 — 霧に溶けるが見える (ART「遠い火」)。
// 2 组が互いに位相をずらしてゆっくりゆらめく (振幅 ≤18%・≤0.3Hz — 強い明滅ではない)。
const farFireMats = [];
{
  const mk = (off, colHex) => {
    const geos = [];
    for (let i = 0; i < 6; i++) {
      const a = i / 6 * Math.PI * 2 + off;
      const r = 100 + (i * 37) % 35;       // r 100〜130 (家並みの外・山の手前)
      const x = Math.sin(a) * r, z = Math.cos(a) * r;
      const s = new THREE.SphereGeometry(0.8 + (i % 2) * 0.3, 6, 5);
      s.translate(x, 1.2 + (i % 3) * 0.8, z);
      geos.push(s);
    }
    const mat = new THREE.MeshBasicMaterial({ color: colHex, fog: true });
    mat.userData.base = new THREE.Color(colHex);
    const m = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(geos), mat);
    m.layers.enable(BLOOM_LAYER); // 遠い火は光る物 (かすかな後光)
    scene.add(m);
    farFireMats.push(mat);
  };
  mk(0.35, C_TOUKA);
  mk(1.95, C_YAEKIN);
}

// 動く雲の帯: 地平沿いに薄い雲がゆっくり流れる (空の雲の 3 周目 — 動く絵)。
// 帯は r 330 (遠くの山 r 265〜320 の後ろ)・超スローの流し (1 周 約 11 分)。
const cloudTex = makeCanvas(1024, 128, (g, w, h) => {
  // 透明の地に薄い筋 (skyTex の wisp と同じ絵の具)
  for (let i = 0; i < 16; i++) {
    const x = Math.random() * w;
    const y = h * (0.3 + Math.random() * 0.45);
    const rx = 70 + Math.random() * 130;
    const ry = 9 + Math.random() * 13;
    const a = 0.10 + Math.random() * 0.10;
    g.save();
    g.translate(x, y); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 1, 0, 0, rx);
    gr.addColorStop(0, `rgba(116,132,186,${a})`);
    gr.addColorStop(0.6, `rgba(116,132,186,${a * 0.5})`);
    gr.addColorStop(1, 'rgba(116,132,186,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, rx, 0, 7); g.fill();
    g.restore();
  }
});
cloudTex.wrapS = THREE.RepeatWrapping;
const cloudBand = new THREE.Mesh(
  new THREE.CylinderGeometry(330, 330, 64, 40, 1, true),
  new THREE.MeshBasicMaterial({
    map: cloudTex, transparent: true, opacity: 0.6,
    side: THREE.BackSide, fog: false, depthWrite: false,
  })
);
cloudBand.position.y = 46;
cloudBand.renderOrder = 1;
scene.add(cloudBand);

// ---------- 剣士 ----------
// I16: 部品 — 頭・笠 (縁に路縁の光)・体 (帯付き)・襟とはためく襟裾・肩当て・
//      両腕 (肩がpivotのグループ)・脚 (太腿 + 脛 + 足のグループ・膝が曲がる)・
//      灯の剣・腰の提灯。胴のグループ (腰がpivot) で走り・斬り・回避・傷の姿勢を作る。
const player = new THREE.Group();
const playerParts = {};
const TORSO_Y = 0.86; // 胴の付け根 (腰) の高さ
{
  // I33: 鎧は金属 — 磨きの模様 + 環境の映り込み (灯が鎧に映える)
  const armor = new THREE.MeshStandardMaterial({
    color: 0x27305a, map: metalTex, roughnessMap: metalRoughTex, roughness: 0.42, metalness: 0.72,
    // I33 3周目: 磨き目の法線 — 灯が鎧の筋に沿って映る (brushed metal)
    normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.45, 0.45),
    envMap: envTex, envMapIntensity: 0.75,
  });
  // 傷を受けた時に一瞬だけ赤く光らせる用 (普段は emissiveIntensity 0)
  armor.emissive.setHex(0xff4a26);
  armor.emissiveIntensity = 0;
  const cloth = new THREE.MeshStandardMaterial({ color: 0x364066, roughness: 0.9 });
  const roenMat = new THREE.MeshStandardMaterial({
    color: 0x0c2a26, emissive: C_ROEN, emissiveIntensity: 1.6, roughness: 0.6
  });
  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0x332211, emissive: C_TOUKA, emissiveIntensity: 2.2,
    roughness: 0.3, metalness: 0.65, envMap: envTex, envMapIntensity: 1.1,
  });

  // 脚 (太腿のグループ + 脛のグループ + 足 — 走る時に膝が曲がる)
  const thighGeo = new THREE.CylinderGeometry(0.11, 0.09, 0.4, 8);
  thighGeo.translate(0, -0.2, 0); // 付け根 (腰) を原点に
  const shinGeo = new THREE.CylinderGeometry(0.075, 0.095, 0.36, 8);
  shinGeo.translate(0, -0.18, 0); // 膝を原点に
  const footGeo = new THREE.BoxGeometry(0.13, 0.09, 0.26);
  footGeo.translate(0, -0.045, 0.05);
  // I16 2周目: 脛当て (脛の前の板 — 膝の曲がりがシルエットで読める)
  const kneeGeo = new THREE.BoxGeometry(0.11, 0.17, 0.05);
  kneeGeo.translate(0, -0.14, 0.075);
  function makeLeg(side) {
    const leg = new THREE.Group();
    leg.position.set(0.14 * side, TORSO_Y, 0);
    leg.add(new THREE.Mesh(thighGeo, cloth));
    const shin = new THREE.Group();
    shin.position.y = -0.4;
    const foot = new THREE.Mesh(footGeo, armor);
    shin.add(new THREE.Mesh(shinGeo, cloth), foot, new THREE.Mesh(kneeGeo, armor));
    leg.add(shin);
    return { leg, shin, foot };
  }
  const legLo = makeLeg(-1), legRo = makeLeg(1);

  // 胴のグループ (腰がpivot — 走る時に前傾・斬りでひねる・傷で反る)
  const torso = new THREE.Group();
  torso.position.y = TORSO_Y;
  // 体
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.3, 0.5, 6, 12), armor);
  body.position.y = 0.39;
  // 帯 (八重金の弱い地色 — 暗い胴の腰の位置が見える)
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.33, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0x4a3d22, roughness: 0.7, metalness: 0.3, envMap: envTex, envMapIntensity: 0.8 }));
  belt.position.y = 0.06;
  // 襟 (路縁の光)
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.09, 8, 16), roenMat);
  scarf.position.y = 0.76; scarf.rotation.x = Math.PI / 2;
  // 襟裾 (うしろでなびく — 後ろからのカメラで一番見える路縁の光)
  // 付け根は胴のうしろ側 (z -0.26) に置いて、止まっていても胴に隠れないようにする
  // I16 2周目: 襟裾を 2 節にする (下の節が上の節を遅れて追う — 先が波打ってたなびく)
  const scarfTail = new THREE.Group();
  scarfTail.position.set(0, 0.7, -0.26);
  const tailGeo = new THREE.BoxGeometry(0.16, 0.34, 0.03);
  tailGeo.translate(0, -0.17, 0); // 首の付け根を原点に
  const tail1 = new THREE.Mesh(tailGeo, roenMat);
  const scarfTail2 = new THREE.Group();
  scarfTail2.position.y = -0.34; // 上の節の先を原点に
  const tail2Geo = new THREE.BoxGeometry(0.13, 0.36, 0.03);
  tail2Geo.translate(0, -0.18, 0);
  const tail2 = new THREE.Mesh(tail2Geo, roenMat);
  scarfTail2.add(tail2);
  scarfTail.add(tail1, scarfTail2);
  // 頭 + 笠 + 笠の縁の路縁の光 (上と後ろから見える)
  // I16 3周目: 首のグループ — 頭・笠・ふちの輪を首 (0.82) のグループの子にする。
  // 前は胴の直下で頭が動かなかったが、これで頭が独立して動く
  // (斬りで見る・構えで上を向く・回避で掩う・傷で弾ける — 部品で見せる)
  const headGroup = new THREE.Group();
  headGroup.position.y = 0.82;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), cloth);
  head.position.y = 0.14; // 0.96 - 0.82 (グループの付け根を原点に)
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.22, 12), cloth);
  hat.position.y = 0.3; // 1.12 - 0.82
  const hatRing = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 20), roenMat);
  hatRing.position.y = 0.18; hatRing.rotation.x = Math.PI / 2; // 笠のふちのすぐ下 (どの方向からも見える)
  headGroup.add(head, hat, hatRing);
  // 肩当て (袖)
  const sodeGeo = new THREE.ConeGeometry(0.14, 0.3, 6);
  const sodeL = new THREE.Mesh(sodeGeo, armor);
  sodeL.position.set(-0.44, 0.66, 0); sodeL.rotation.z = 0.5;
  const sodeR = new THREE.Mesh(sodeGeo, armor);
  sodeR.position.set(0.44, 0.66, 0); sodeR.rotation.z = -0.5;
  // 左腕 (肩がpivotのグループ — 走る時に脚と逆へ振る)
  const armGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.62, 8);
  armGeo.translate(0, -0.31, 0);
  // I16 2周目: 握りこぶし (腕の先の小さな球 — 振り時に握りが見える)
  const fistGeo = new THREE.SphereGeometry(0.075, 6, 5);
  fistGeo.translate(0, -0.62, 0);
  const armLGroup = new THREE.Group();
  armLGroup.position.set(-0.4, 0.69, 0);
  armLGroup.rotation.z = 0.18;
  armLGroup.add(new THREE.Mesh(armGeo, armor), new THREE.Mesh(fistGeo, cloth));
  // 右腕のグループ (肩がpivot・剣を持つ)
  const armRGroup = new THREE.Group();
  armRGroup.position.set(0.4, 0.69, 0);
  const armR = new THREE.Mesh(armGeo, armor);
  armRGroup.add(armR, new THREE.Mesh(fistGeo, cloth));
  // 武器の入れ物 (I18: 剣と大剣を中に持ち、通しの倒した数で切り替える)
  const sword = new THREE.Group();
  // 剣 (刃・鍔・柄)
  const wSword = new THREE.Group();
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.25, 0.2), bladeMat);
  blade.position.y = 0.75;
  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.3),
    new THREE.MeshStandardMaterial({ color: 0x3a3226, roughness: 0.5, metalness: 0.6, envMap: envTex, envMapIntensity: 0.8 }));
  guard.position.y = 0.12;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.26, 8), cloth);
  wSword.add(blade, guard, grip);
  // 大剣 (I18): より大きく重い — 長い柄・広い鍔・厚い刃と尖った軸。最初は隠している。
  const wGreat = new THREE.Group();
  const gGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.5, 8), cloth);
  gGrip.position.y = 0.02;
  const gGuard = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.09, 0.42),
    new THREE.MeshStandardMaterial({ color: 0x4a3d22, roughness: 0.45, metalness:0.65, envMap: envTex, envMapIntensity: 0.8 }));
  gGuard.position.y = 0.3;
  const gBlade = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.62, 0.34), bladeMat);
  gBlade.position.y = 1.16;
  const gTip = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.4, 4), bladeMat);
  gTip.position.y = 2.15; gTip.rotation.y = Math.PI / 4;
  wGreat.add(gGrip, gGuard, gBlade, gTip);
  wGreat.visible = false;
  // 槍 (I24): 長い軸 + 光る槍先 + 路縁の房。最初は隠している。
  const wSpear = new THREE.Group();
  const spearShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 2.55, 8),
    new THREE.MeshStandardMaterial({ color: 0x232a44, map: woodTex, roughnessMap: woodRoughTex, bumpMap: woodBumpTex, bumpScale: 0.08, roughness: 0.6, metalness: 0.25 }));
  spearShaft.position.y = 0.95; // -0.32〜2.22 (持ち手から上の長い軸)
  const spearHead = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.55, 4), bladeMat);
  spearHead.position.y = 2.45; spearHead.rotation.y = Math.PI / 4;
  const spearTassel = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.028, 6, 12), roenMat);
  spearTassel.position.y = 2.12; spearTassel.rotation.x = Math.PI / 2; // 槍先の下の路縁の房
  const spearButt = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.045, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a3d22, roughness: 0.5, metalness: 0.55, envMap: envTex, envMapIntensity: 0.8 }));
  spearButt.position.y = -0.3;
  wSpear.add(spearShaft, spearHead, spearTassel, spearButt);
  wSpear.visible = false;
  // 炎の大鎌 (I30): 長い軸 + 湾曲した炎の刃 + 路縁の輪。最初は隠している。
  const wScythe = new THREE.Group();
  const scytheShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 2.3, 8),
    new THREE.MeshStandardMaterial({ color: 0x2a2118, map: woodTex, roughnessMap: woodRoughTex, bumpMap: woodBumpTex, bumpScale: 0.08, roughness: 0.6, metalness: 0.3 }));
  scytheShaft.position.y = 0.85; // -0.3〜2.0 (持ち手から上の長い軸)
  // 湾曲した刃 (torus の弧 — bladeMat なので「倒すほど光る」の規則そのまま)
  const scytheBlade = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.05, 6, 22, 2.3), bladeMat);
  scytheBlade.position.set(0.02, 1.98, 0);
  scytheBlade.rotation.z = -0.55; // 刃の始点を軸の右へ・上へ湾曲する
  const scytheRing = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.026, 6, 12), roenMat);
  scytheRing.position.y = 1.72; scytheRing.rotation.x = Math.PI / 2; // 刃の付け根の路縁の輪
  const scytheButt = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8),
    new THREE.MeshStandardMaterial({ color: 0x4a3d22, roughness: 0.5, metalness: 0.55, envMap: envTex, envMapIntensity: 0.8 }));
  scytheButt.position.y = -0.32;
  wScythe.add(scytheShaft, scytheBlade, scytheRing, scytheButt);
  wScythe.visible = false;
  sword.add(wSword, wGreat, wSpear, wScythe);
  sword.position.set(0, -0.62, 0.05);
  sword.rotation.x = -0.2;
  armRGroup.add(sword);
  // 剣の光
  const swordLight = new THREE.PointLight(C_TOUKA, 7, 12, 1.5);
  swordLight.position.set(0, 0.8, 0);
  sword.add(swordLight);
  // 腰の提灯 (I16 2周目: 腰のpivotから吊る — 走り・斬り・傷で振り子が揺れる)
  const lanternPivot = new THREE.Group();
  lanternPivot.position.set(-0.34, 0.2, 0.12); // 腰の付け根
  const lantern = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.16),
    // I32 3 周目: 点の光を絞る — 腰の提灯の PointLight (距離 9) を外して
    // emissive を少し上げる (2.2 → 2.5)。提灯の光の核 (emissive + ブルーム +
    // lanternGlow/lanternCore の脈動) はそのまま — 近くの面の暖色は少し減るが
    // 剣の光 (swordLight) と塔の灯がそのままだので看不破。
    new THREE.MeshStandardMaterial({ color: 0x1a1208, emissive: C_YAEKIN, emissiveIntensity: 2.5 }));
  lantern.position.set(0, -0.13, 0); // pivot の下に吊る (前の周とほぼ同じ高さ)
  lanternPivot.add(lantern);

  torso.add(body, belt, scarf, scarfTail, headGroup, sodeL, sodeR,
    armLGroup, armRGroup, lanternPivot);
  player.add(legLo.leg, legRo.leg, torso);
  blade.layers.enable(BLOOM_LAYER);   // 剣の刃は光る物
  gBlade.layers.enable(BLOOM_LAYER);  // 大剣の刃も光る物 (I18)
  gTip.layers.enable(BLOOM_LAYER);    // 大剣の軸も光る物 (I18)
  spearHead.layers.enable(BLOOM_LAYER); // 槍先も光る物 (I24)
  spearTassel.layers.enable(BLOOM_LAYER); // 路縁の房も光る (I24)
  scytheBlade.layers.enable(BLOOM_LAYER); // 炎の刃も光る物 (I30)
  scytheRing.layers.enable(BLOOM_LAYER);  // 路縁の輪も光る (I30)
  scarf.layers.enable(BLOOM_LAYER);   // 路縁の襟も光る
  // I16 2周目: 襟裾はメッシュに有効化する (グループのレイヤーは子に伝わらない —
  // 前の周はここで錯って襟裾がブルームの描きに届いていなかった)
  tail1.layers.enable(BLOOM_LAYER);
  tail2.layers.enable(BLOOM_LAYER);
  hatRing.layers.enable(BLOOM_LAYER);   // 笠の縁も光る
  lantern.layers.enable(BLOOM_LAYER); // 腰の提灯も光る
  player.traverse(o => { if (o.isMesh) o.castShadow = true; });
  player.position.set(0, 0, 12);
  scene.add(player);
  playerParts.torso = torso;
  playerParts.legL = legLo.leg; playerParts.legR = legRo.leg;
  playerParts.shinL = legLo.shin; playerParts.shinR = legRo.shin;
  playerParts.armL = armLGroup;
  playerParts.armR = armRGroup; playerParts.swordLight = swordLight;
  playerParts.sword = sword; playerParts.bladeMat = bladeMat;
  playerParts.weaponSword = wSword; playerParts.weaponGreat = wGreat; // I18: 武器の切り替え
  playerParts.weaponSpear = wSpear; // I24: 槍の切り替え
  playerParts.weaponScythe = wScythe; // I30: 炎の大鎌の切り替え
  playerParts.scarfTail = scarfTail;
  playerParts.scarfTail2 = scarfTail2; // I16 2周目
  playerParts.footL = legLo.foot; playerParts.footR = legRo.foot; // I16 2周目
  playerParts.head = headGroup; // I16 3周目: 首のグループ (頭・笠・ふちの輪)
  playerParts.sodeL = sodeL; playerParts.sodeR = sodeR; // I16 3周目: 肩当て (走る時に跟着)
  playerParts.lanternPivot = lanternPivot; // I16 2周目
  playerParts.lantern = lantern; // I32 3 周目: lanternLight は外した (点の光を絞る)
  playerParts.armorMat = armor;
}

// ---------- 剣の軌跡と刃の火 (I05: 光る剣) ----------
// 剣の振りに帯の形の軌跡 (時間で薄れる)・刃先の灯の火・倒すほど強くなる光・腰の提灯の灯。
// I05 4 周目: 帯の内側に白金の「芯の帯」 (細く・先に薄れる — 帯に光の背骨ができる)・
// 刃の火は縦に長い炎の形・刃の途中にも灯がともる (倒すほど刃全体が燃える)・
// 腰の提灯は swordGlow と一緒に明るくなる (剣の灯が提灯を照らす)。
const glowTex = makeCanvas(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.3, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.65, 'rgba(255,255,255,0.15)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});

// I16 2周目: 灯守の灯 — 剣士の足元に薄い路縁色の光のたまり (群れの中で一目で分かる)。
// 光のたまりと同じ扱い (加算合成 — BLOOM_LAYER には入れない・地面が白く飛ぶため)。
const playerGlow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 2.0),
  new THREE.MeshBasicMaterial({
    map: glowTex, color: C_ROEN, transparent: true, opacity: 0.15,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  }));
playerGlow.rotation.x = -Math.PI / 2;
playerGlow.position.y = 0.05;
playerGlow.renderOrder = 2;
player.add(playerGlow);

// swordGlow の目標: 倒した数に合わせて 0〜1 (150 体で満ちる・武器の交代の目当てとも合う)
function swordGlowTarget() { return Math.min(1, S.kills / 150); }

// --- 軌跡 (帯): 振りの中に刃の付け根と刃先の位置を記録し、時間で薄れる帯を作る ---
const TRAIL_MAX = 30;     // 帯の頂点列の上限 (1 コマ 1 sample)
const TRAIL_LIFE = 0.28;  // sample が薄れる時間 (秒)
const trailSamples = [];  // { tx,ty,tz, bx,by,bz, t }
const trailTip = new THREE.Object3D(); trailTip.position.set(0, 1.375, 0);
const trailBase = new THREE.Object3D(); trailBase.position.set(0, 0.18, 0);
playerParts.sword.add(trailTip, trailBase);
const trailGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(TRAIL_MAX * 2 * 3);
  const col = new Float32Array(TRAIL_MAX * 2 * 3);
  const idx = [];
  for (let i = 0; i < TRAIL_MAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  trailGeo.setIndex(idx);
  trailGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  trailGeo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
}
const trailMesh = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({
  vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
trailMesh.frustumCulled = false;
trailMesh.renderOrder = 3;
trailMesh.visible = false;
trailMesh.layers.enable(BLOOM_LAYER); // 軌跡は光る物
scene.add(trailMesh);

// I05 4 周目: 芯の帯 — 帯の内側の細い白金の帯 (同じ sample を使う・ draw call +1)。
// 帯より先に薄れる (寿命 0.72 倍)ので、外側の帯は柔らかい残光として残る。
const coreGeo = new THREE.BufferGeometry();
{
  const pos = new Float32Array(TRAIL_MAX * 2 * 3);
  const col = new Float32Array(TRAIL_MAX * 2 * 3);
  const idx = [];
  for (let i = 0; i < TRAIL_MAX - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  coreGeo.setIndex(idx);
  coreGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  coreGeo.setAttribute('color', new THREE.BufferAttribute(col, 3).setUsage(THREE.DynamicDrawUsage));
}
const trailCoreMesh = new THREE.Mesh(coreGeo, new THREE.MeshBasicMaterial({
  vertexColors: true, blending: THREE.AdditiveBlending, transparent: true,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
trailCoreMesh.frustumCulled = false;
trailCoreMesh.renderOrder = 4;
trailCoreMesh.visible = false;
trailCoreMesh.layers.enable(BLOOM_LAYER); // 芯の帯も光る物
scene.add(trailCoreMesh);

// I18 (3 周目): 帯の残り時間は武器ごとに違う —
// 剣 0.28 (TRAIL_LIFE)・大剣 0.32 (GS3・重い帯は少し長く残る)・
// 炎の大鎌 0.34 (WEAPONS の trailLife — 2 周目の設定を 3 周目で実際に使う)。
function weaponTrailLife() {
  const w = curWeapon();
  if (w.trailLife) return w.trailLife;
  if (S.weapon === 'greatsword') return GS3.trailLife;
  return TRAIL_LIFE;
}
const _tipW = new THREE.Vector3(), _baseW = new THREE.Vector3();
// I10 4 周目: 刃先の速さ (火の粉が振りの向きへ放物される — spawnSwordEmber が使う)
const _tipPrevW = new THREE.Vector3();
const _tipVelW = new THREE.Vector3();
let _tipVelInit = false;
const _cTip = new THREE.Color(C_TOUKA), _cBase = new THREE.Color(C_ROEN);
// I05 4 周目: 芯の帯の色 (白金の灯 — 刃の火の核と同じ色)
const _cCore = new THREE.Color(0xfff2cf);
// I102: 刃先は swordGlow が強いほど白熱に寄る (帯の先が hotter になる)
const _cWhite = new THREE.Color(0xffffff), _cTipHot = new THREE.Color();
function pushTrailSample() {
  playerParts.sword.updateWorldMatrix(true, false);
  trailTip.getWorldPosition(_tipW);
  trailBase.getWorldPosition(_baseW);
  trailSamples.push({ tx: _tipW.x, ty: _tipW.y, tz: _tipW.z,
                      bx: _baseW.x, by: _baseW.y, bz: _baseW.z, t: S.timeSec });
  if (trailSamples.length > TRAIL_MAX) trailSamples.shift();
}
function updateTrail() {
  const life = weaponTrailLife(); // I18 (3 周目): 武器ごとに帯の残り時間が違う
  // 古い sample を捨てて、残りで帯を作り直す (加算合成なので黒は透明に見える)
  while (trailSamples.length && S.timeSec - trailSamples[0].t > life) trailSamples.shift();
  const n = trailSamples.length;
  if (n < 2) { trailMesh.visible = false; trailCoreMesh.visible = false; return; }
  trailMesh.visible = true;
  trailCoreMesh.visible = true;
  const pos = trailGeo.attributes.position.array;
  const col = trailGeo.attributes.color.array;
  const cpos = coreGeo.attributes.position.array;
  const ccol = coreGeo.attributes.color.array;
  const glowK = 0.55 + 0.45 * S.swordGlow; // 倒すほど帯も明るく
  // I05 4 周目: 芯の帯は先に薄れる (外側の帯は残光として残る)
  const coreLife = life * 0.72;
  const coreK = 0.65 + 0.55 * S.swordGlow;
  // I102: 帯の先 (刃先側) は swordGlow に合わせて白熱へ寄せる
  _cTipHot.copy(_cTip).lerp(_cWhite, 0.15 + S.swordGlow * 0.4);
  const hot = curWeapon().trailHot; // 炎の大鎌 (I30): 帯の付け根も炎色 (振りに炎の帯)
  for (let i = 0; i < n; i++) {
    const s = trailSamples[i];
    const fade = 1 - (S.timeSec - s.t) / life;
    const k = fade * fade * glowK;
    // I102: 帯のしっぽを細める — 古い sample ほど刃の付け根を刃先へ寄せる
    // (帯が先が太い三日月形になる: 前の周は先も尾も同じ幅だった)
    const taper = (1 - fade) * 0.8;
    const o = i * 6;
    pos[o] = s.tx; pos[o + 1] = s.ty; pos[o + 2] = s.tz;
    pos[o + 3] = s.bx + (s.tx - s.bx) * taper;
    pos[o + 4] = s.by + (s.ty - s.by) * taper;
    pos[o + 5] = s.bz + (s.tz - s.bz) * taper;
    col[o] = _cTipHot.r * k; col[o + 1] = _cTipHot.g * k; col[o + 2] = _cTipHot.b * k;
    if (hot) {
      col[o + 3] = _cTipHot.r * k * 0.7; col[o + 4] = _cTipHot.g * k * 0.7; col[o + 5] = _cTipHot.b * k * 0.7;
    } else {
      col[o + 3] = _cBase.r * k * 0.55; col[o + 4] = _cBase.g * k * 0.55; col[o + 5] = _cBase.b * k * 0.55;
    }
    // I05 4 周目: 芯の帯 — 刃先から帯の幅の 45% だけの細い帯 (白金・先に薄れる)
    const fadeC = Math.max(0, 1 - (S.timeSec - s.t) / coreLife);
    const kc = fadeC * fadeC * coreK;
    const cw = (1 - taper) * 0.45; // 芯の幅 (外側の帯より常に細い)
    cpos[o] = s.tx; cpos[o + 1] = s.ty; cpos[o + 2] = s.tz;
    cpos[o + 3] = s.bx + (s.tx - s.bx) * (1 - cw);
    cpos[o + 4] = s.by + (s.ty - s.by) * (1 - cw);
    cpos[o + 5] = s.bz + (s.tz - s.bz) * (1 - cw);
    ccol[o] = _cCore.r * kc; ccol[o + 1] = _cCore.g * kc; ccol[o + 2] = _cCore.b * kc;
    ccol[o + 3] = _cCore.r * kc * 0.6; ccol[o + 4] = _cCore.g * kc * 0.6; ccol[o + 5] = _cCore.b * kc * 0.6;
  }
  // I05 4 周目: 使わない頂点 (draw range の外) の色を 0 に — 前のコマの
  // 明るい色が残らないように (加算合成なので見えないが、配列をきれいに保つ)。
  for (let i = n * 6; i < col.length; i++) { col[i] = 0; ccol[i] = 0; }
  trailGeo.setDrawRange(0, (n - 1) * 6);
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
  coreGeo.setDrawRange(0, (n - 1) * 6);
  coreGeo.attributes.position.needsUpdate = true;
  coreGeo.attributes.color.needsUpdate = true;
}

// --- 刃の火: 刃先の灯の火 (glow が強いほど大きく光る・ゆらめきは大きくしない) ---
function makeFlameSprite(color, scale) {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: glowTex, color, blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, fog: false,
  }));
  sp.scale.setScalar(scale);
  return sp;
}
const bladeFlameOuter = makeFlameSprite(C_TOUKA, 0.55);
const bladeFlameInner = makeFlameSprite(C_YAEKIN, 0.28);
bladeFlameOuter.position.set(0, 1.375, 0);
bladeFlameInner.position.set(0, 1.375, 0);
bladeFlameOuter.layers.enable(BLOOM_LAYER);
bladeFlameInner.layers.enable(BLOOM_LAYER);
playerParts.sword.add(bladeFlameOuter, bladeFlameInner);
// I05 4 周目: 刃の途中の火 — 倒すほど刃の途中にも灯がともる (刃先だけでなく刃全体が燃える絵)。
// 位置は武器ごとに setWeaponModel で刃先の 55% の高さへ合わせる。
const bladeEmber = makeFlameSprite(C_TOUKA, 0.3);
bladeEmber.position.set(0, 0.76, 0);
bladeEmber.visible = false;
bladeEmber.layers.enable(BLOOM_LAYER);
playerParts.sword.add(bladeEmber);
// I102: 刃の火の慣性 — 火は刃先を少し遅れて追う (速い振りで火が後ろに引く)
const _flameW = new THREE.Vector3(), _flameL = new THREE.Vector3();
let _flameInit = false;

// --- I77 (2 周目): 焚き口の火 (城の前の広場) — 外は灯花・内は八重金。
// ゆるいゆらめき (強い明滅はしない)。スプライトは BLOOM_LAYER (光る物だけが光る強さ)。
const brazierFlames = [];
for (let bi = 0; bi < brazierTops.length; bi++) {
  const b = brazierTops[bi];
  const outer = makeFlameSprite(C_TOUKA, 1.15);
  const inner = makeFlameSprite(C_YAEKIN, 0.5);
  outer.position.set(b.x, b.y + 0.25, b.z);
  inner.position.set(b.x, b.y + 0.15, b.z);
  outer.layers.enable(BLOOM_LAYER);
  inner.layers.enable(BLOOM_LAYER);
  scene.add(outer, inner);
  brazierFlames.push({ outer, inner, phase: bi * 1.7 + Math.random() * 0.8 });
}

// --- 火の粒: 刃先から舞う火の粉 (倒すほど増える・粒は使い回す) ---
const SPARK_MAX = 36;
const sparkPos = new Float32Array(SPARK_MAX * 3);
const sparkCol = new Float32Array(SPARK_MAX * 3);
const sparkVel = new Float32Array(SPARK_MAX * 3);
const sparkLife = new Float32Array(SPARK_MAX); // 0 = 死んでいて使い回せる
const sparkSpan = new Float32Array(SPARK_MAX);
for (let i = 0; i < SPARK_MAX; i++) sparkPos[i * 3 + 1] = -100;
const sparkGeo = new THREE.BufferGeometry();
sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3).setUsage(THREE.DynamicDrawUsage));
sparkGeo.setAttribute('color', new THREE.BufferAttribute(sparkCol, 3).setUsage(THREE.DynamicDrawUsage));
const sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({
  size: 0.14, map: glowTex, vertexColors: true, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false,
}));
sparkPoints.frustumCulled = false;
sparkPoints.layers.enable(BLOOM_LAYER); // 火の粒は光る物
scene.add(sparkPoints);
let sparkAcc = 0;
const _cSpark = new THREE.Color(C_TOUKA);
function resetSparks() {
  sparkAcc = 0;
  for (let i = 0; i < SPARK_MAX; i++) {
    sparkLife[i] = 0;
    sparkPos[i * 3 + 1] = -100;
    sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}
function updateSparks(dt) {
  // 出現: glow が強いほど many (満杯なら生まない・粒の数は決まって使い回す)
  // 炎の大鎌 (I30): 振りの中に限らず炎の粒を多く — 振りに炎の帯が乗る
  let sparkRate = 4 + S.swordGlow * 16;
  if (S.weapon === 'scythe' && (S.atk.t >= 0 || S.heavy.phase === 2 || S.sp.phase > 0)) sparkRate *= 2.2;
  sparkAcc += dt * sparkRate;
  if (sparkAcc > 4) sparkAcc = 4; // 粒が満杯の間に溜め込みすぎない
  playerParts.sword.updateWorldMatrix(true, false);
  trailTip.getWorldPosition(_tipW);
  for (let i = 0; i < SPARK_MAX; i++) {
    if (sparkLife[i] <= 0) {
      if (sparkAcc < 1) continue;
      sparkAcc -= 1;
      sparkLife[i] = sparkSpan[i] = 0.45 + Math.random() * 0.4;
      sparkPos[i * 3] = _tipW.x + (Math.random() - 0.5) * 0.1;
      sparkPos[i * 3 + 1] = _tipW.y + (Math.random() - 0.5) * 0.1;
      sparkPos[i * 3 + 2] = _tipW.z + (Math.random() - 0.5) * 0.1;
      sparkVel[i * 3] = (Math.random() - 0.5) * 0.9;
      sparkVel[i * 3 + 1] = 0.7 + Math.random() * 0.9;
      sparkVel[i * 3 + 2] = (Math.random() - 0.5) * 0.9;
    }
    sparkLife[i] -= dt;
    if (sparkLife[i] <= 0) {
      sparkLife[i] = 0;
      sparkCol[i * 3] = sparkCol[i * 3 + 1] = sparkCol[i * 3 + 2] = 0;
      sparkPos[i * 3 + 1] = -100;
      continue;
    }
    sparkVel[i * 3 + 1] += 0.5 * dt; // 火の粉は舞い上がる
    sparkPos[i * 3] += sparkVel[i * 3] * dt;
    sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
    sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt;
    const f = sparkLife[i] / sparkSpan[i];
    sparkCol[i * 3] = _cSpark.r * f;
    sparkCol[i * 3 + 1] = _cSpark.g * f;
    sparkCol[i * 3 + 2] = _cSpark.b * f;
  }
  sparkGeo.attributes.position.needsUpdate = true;
  sparkGeo.attributes.color.needsUpdate = true;
}

// --- 腰の提灯の灯り (ゆっくりゆらめく・強い明滅はしない) ---
const lanternGlow = makeFlameSprite(C_YAEKIN, 0.85);
lanternGlow.layers.enable(BLOOM_LAYER);
playerParts.lantern.add(lanternGlow); // 提灯の子 (腰の動きについてくる・I16)
// I102: 提灯の炎の核 — 提灯の中に小さな白金の火 (光る面ではなく「火がともっている」絵)
const lanternCore = makeFlameSprite(0xfff2cf, 0.3);
lanternCore.layers.enable(BLOOM_LAYER);
playerParts.lantern.add(lanternCore);

// ---------- 当たりの光 (I07: 火花・灰と光の粒) ----------
// 数を決めて使い回す粒 (加算合成 + 頂点色・黒は透明)。粒は小さいので群れと剣士を隠さない。
// I27: 倒れる時の burst (兵 7 粒・将は約 35 粒) もこのプールを使うので少しだけ増やした。
const HITFX_MAX = 256; // I76: 192 → 256 (着地の土埃と夜の王の大きな burst の余地)
const hitfxPos = new Float32Array(HITFX_MAX * 3);
const hitfxCol = new Float32Array(HITFX_MAX * 3);
const hitfxVel = new Float32Array(HITFX_MAX * 3);
const hitfxBase = new Float32Array(HITFX_MAX * 3); // 基本色 (寿命に応じて減衰)
const hitfxGrav = new Float32Array(HITFX_MAX);     // 重力 (負なら舞い上がる)
const hitfxLife = new Float32Array(HITFX_MAX);     // 0 = 死んでいて使い回せる
const hitfxSpan = new Float32Array(HITFX_MAX);
for (let i = 0; i < HITFX_MAX; i++) hitfxPos[i * 3 + 1] = -100;
const hitfxGeo = new THREE.BufferGeometry();
hitfxGeo.setAttribute('position', new THREE.BufferAttribute(hitfxPos, 3).setUsage(THREE.DynamicDrawUsage));
hitfxGeo.setAttribute('color', new THREE.BufferAttribute(hitfxCol, 3).setUsage(THREE.DynamicDrawUsage));
const hitfxPoints = new THREE.Points(hitfxGeo, new THREE.PointsMaterial({
  size: 0.16, map: glowTex, vertexColors: true, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false,
}));
hitfxPoints.frustumCulled = false;
hitfxPoints.renderOrder = 3;
hitfxPoints.layers.enable(BLOOM_LAYER); // 火花と光の粒は光る物
scene.add(hitfxPoints);

const _cHitSpark = new THREE.Color(C_TOUKA);   // 灯花の火花
const _cStaggerDust = new THREE.Color(C_TOUKA).multiplyScalar(0.45); // I08 (4 周目): よろめきの足元の土埃 (灯花を暗く — かすかに光る埃)
const _cStepDust = new THREE.Color(C_TOUKA).multiplyScalar(0.32); // I12 (4 周目): 構えの踏み込みの土埃 (よろめきの埃よりさらにかすか)
const _cHitSpark2 = new THREE.Color(C_YAEKIN); // 八重金の火花
const _cAsh = new THREE.Color(0x8f96ad).multiplyScalar(0.45); // 灰: 暗い灰青の残り火
const _cDieEmber = new THREE.Color(0xc04818); // I27 (3 周目): 飛行中の残光の欠片 (暗い赤・敵側の色)
const _cDieRing = new THREE.Color(0xb03a1a); // I27 (3 周目): 大きな倒れの着地の残光の輪 (暗い赤)
const _cDeathLight = new THREE.Color(C_TOUKA); // 倒した時の光の粒
const _cDust = new THREE.Color(0x7a7f94).multiplyScalar(0.42);   // I76: 着地の土埃 (灰より暗く・地面沿い)
const _cAshFade = new THREE.Color(0x23242e); // I76: 光が抜けていく時の体の色 (灰への fade)
const _fadeCol = new THREE.Color();          // I76: fade の仮色
const _cDodge = new THREE.Color(C_ROEN);       // 回避の光の粒 (I13)
const _cHitCore = new THREE.Color(0xfff3d8);   // I107 (3 周目): 衝突の核 (白く近い・很短い)
const _cHitStreak = new THREE.Color(0xffd9a8); // I07 (4 周目): 筋の火花 (暖の白・打ち上げた向きへ速く散る)
const _cShldDust = new THREE.Color(0x9a6a3e).multiplyScalar(0.55); // I22 (3 周目): 盾が落ちた時の埃 (暗い錆・地面沿い)
const _cMouthEmber = new THREE.Color(0xc03818); // I11 (3 周目): 闇の口の予知の火の粉 (暗い赤の残り火)
const _cTowerRust = new THREE.Color(0x7c4526); // I09 (4 周目): 塔の傷の欠片 (錆色 — 敵の胸当てと同じ色)
const _cTowerDark = new THREE.Color(0x8a3a20); // I09 (4 周目): 塔の傷の欠片 (暗い赤の残り火)
const _cWisp = new THREE.Color(C_TOUKA).lerp(new THREE.Color(C_YAEKIN), 0.35); // I107: 魂の粒 (灯花寄り・ゆっくり舞い上がる)
let hitfxCursor = 0;
function spawnHitFx(x, y, z, vx, vy, vz, grav, life, color) {
  // 空きslotを探す (なければcursorのslotを再利用)。粒の数は決まって使い回す。
  let idx = -1;
  for (let n = 0; n < HITFX_MAX; n++) {
    const i = (hitfxCursor + n) % HITFX_MAX;
    if (hitfxLife[i] <= 0) { idx = i; break; }
  }
  if (idx < 0) idx = hitfxCursor;
  hitfxCursor = (idx + 1) % HITFX_MAX;
  hitfxLife[idx] = hitfxSpan[idx] = life;
  hitfxPos[idx * 3] = x; hitfxPos[idx * 3 + 1] = y; hitfxPos[idx * 3 + 2] = z;
  hitfxVel[idx * 3] = vx; hitfxVel[idx * 3 + 1] = vy; hitfxVel[idx * 3 + 2] = vz;
  hitfxGrav[idx] = grav;
  hitfxBase[idx * 3] = color.r; hitfxBase[idx * 3 + 1] = color.g; hitfxBase[idx * 3 + 2] = color.b;
  hitfxCol[idx * 3] = color.r; hitfxCol[idx * 3 + 1] = color.g; hitfxCol[idx * 3 + 2] = color.b;
}
// 当たった所の火花: 斬った向きへ散って舞い上がる (通常 5 粒・強い当たり 7 粒)。
// I107 (3 周目): 当たりの moment に「衝突の核」(白く近い・很短い粒 1 粒) を足す —
// 打った所の光が 1 瞬はっきりする。粒の総数は pool (HITFX_MAX) の中で使い回すので
// 群れと剣士を隠す量にはならない (小さい粒・加算合成・寿命が短い)。
function spawnHitBurst(x, z, awayX, awayZ, strong) {
  const n = strong ? 7 : 5;
  for (let m = 0; m < n; m++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 2.2;
    const c = Math.random() < 0.5 ? _cHitSpark : _cHitSpark2;
    spawnHitFx(x, 0.9 + Math.random() * 0.6, z,
      awayX * sp * 0.6 + Math.cos(a) * 1.1,
      1.4 + Math.random() * 1.8,
      awayZ * sp * 0.6 + Math.sin(a) * 1.1,
      6.0, 0.25 + Math.random() * 0.2, c);
  }
  // 衝突の核: 当たった所に止まるように光る (速度は小さい・寿命 ~0.1 秒)
  spawnHitFx(x, 0.95 + Math.random() * 0.4, z,
    (Math.random() - 0.5) * 0.3, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.3,
    1.0, 0.09 + Math.random() * 0.05, _cHitCore);
  // I07 (4 周目): 筋の火花 — 打ち上げた向きへ散る細く速い粒 (強い当たり 2 粒・
  // 通常 1 粒)。打った向きが火花で読める。寿命が短く小さいので群れと剣士を隠さない。
  const streaks = strong ? 2 : 1;
  for (let m = 0; m < streaks; m++) {
    const sp = 5.0 + Math.random() * 2.6;
    spawnHitFx(x, 0.9 + Math.random() * 0.5, z,
      awayX * sp + (Math.random() - 0.5) * 0.7,
      0.3 + Math.random() * 0.5,
      awayZ * sp + (Math.random() - 0.5) * 0.7,
      3.0, 0.12 + Math.random() * 0.08, _cHitStreak);
  }
}
// 盾が受けた時の火花 (I22): 八重金メインの金属の火花 (当たりの火花と区別する)
function spawnBlockFx(x, z, awayX, awayZ) {
  for (let n = 0; n < 6; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.4 + Math.random() * 2.4;
    const c = Math.random() < 0.7 ? _cHitSpark2 : _cHitSpark;
    spawnHitFx(x, 1.0 + Math.random() * 0.5, z,
      awayX * sp * 0.5 + Math.cos(a) * 1.2,
      1.5 + Math.random() * 1.8,
      awayZ * sp * 0.5 + Math.sin(a) * 1.2,
      6.0, 0.22 + Math.random() * 0.18, c);
  }
  // I22 (3 周目): 金の煌めき — 盾の面に沿ってゆっくり立ちのぼる 3 粒
  // (八重金・火花より長い寿命。「金属が鳴った」が盾の面の前で残る)
  for (let n = 0; n < SHLD3.glintN; n++) {
    const a = Math.random() * Math.PI * 2;
    spawnHitFx(x + Math.cos(a) * 0.25, 1.05 + Math.random() * 0.4, z + Math.sin(a) * 0.25,
      awayX * 0.4 + Math.cos(a) * 0.5, 1.5 + Math.random() * 0.9, awayZ * 0.4 + Math.sin(a) * 0.5,
      1.6, 0.42 + Math.random() * 0.16, _cHitSpark2);
  }
}
// 盾が崩れる (I22): ひるんで盾が地面に落ちる (行列の側・I70)。ひるんでいる間は
// 通常攻撃で倒せる。金の火花が散って低い金属音が鳴る。
// I70 (2 周目): 盾が光って (shldFlashT) 火花は 8 → 12 粒 (崩れたのがはつきる)。
function breakShield(i, awayX, awayZ) {
  enemies.stunT[i] = SHLD.breakStun;
  enemies.mode[i] = 0; enemies.atkT[i] = 0; // 構えと斬りかかりは取消し
  enemies.shldFlashT[i] = SHLD.flashTime; // I70: 崩れた moment に盾が光る
  for (let n = 0; n < 12; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.6 + Math.random() * 2.6;
    const c = Math.random() < 0.5 ? _cHitSpark2 : _cHitSpark;
    spawnHitFx(enemies.x[i], 1.0 + Math.random() * 0.5, enemies.z[i],
      awayX * sp * 0.5 + Math.cos(a) * 1.4,
      1.6 + Math.random() * 2.0,
      awayZ * sp * 0.5 + Math.sin(a) * 1.4,
      6.0, 0.3 + Math.random() * 0.2, c);
  }
  sfx('shieldbreak', enemies.x[i], enemies.z[i]); // I31 2 周目: 崩れた所の位置から
}
// 倒した敵が着地する時 (I27): 灰 (暗く・ゆっくり舞い上がる) と光の粒 (灯花・小さい)。
// 倒れた瞬間ではなく地面に着いた moment に出す (倒れる → 灰と光の粒になって消える)。
function spawnDeathFx(x, z) {
  for (let n = 0; n < 4; n++) {
    spawnHitFx(x + (Math.random() - 0.5) * 0.5, 0.4 + Math.random() * 0.8,
      z + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.7,
      -0.35, 0.8 + Math.random() * 0.5, _cAsh);
  }
  for (let n = 0; n < 3; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.5 + Math.random() * 1.0;
    spawnHitFx(x + (Math.random() - 0.5) * 0.3, 0.5 + Math.random() * 0.6,
      z + (Math.random() - 0.5) * 0.3,
      Math.sin(a) * sp, 0.9 + Math.random() * 0.9, Math.cos(a) * sp,
      2.0, 0.4 + Math.random() * 0.25, _cDeathLight);
  }
  // I107 (3 周目): 魂の粒 — 1 粒だけゆっくり舞い上がる (寿命 ~0.8 秒・灯花寄りの光)。
  // 倒れた moment の光が「魂が抜ける」絵になる。灰より明るく・土埃より上へ。
  spawnHitFx(x + (Math.random() - 0.5) * 0.2, 0.7 + Math.random() * 0.3,
    z + (Math.random() - 0.5) * 0.2,
    (Math.random() - 0.5) * 0.25, 1.1 + Math.random() * 0.4, (Math.random() - 0.5) * 0.25,
    -0.1, 0.75 + Math.random() * 0.3, _cWisp);
  // I76 (2 周目): 着地の土埃 — 暗い埃が地面沿いに広がる (倒れて着く重さが出る)。
  for (let n = 0; n < 4; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.5 + Math.random() * 1.3;
    spawnHitFx(x + Math.sin(a) * 0.3, 0.12 + Math.random() * 0.2,
      z + Math.cos(a) * 0.3,
      Math.sin(a) * sp, 0.3 + Math.random() * 0.45, Math.cos(a) * sp,
      -0.15, 0.3 + Math.random() * 0.22, _cDust);
  }
  // I27 (3 周目): 降り注ぐ灰 — 上からゆっくり降って消える 2 粒 (灰が舞い上がるのではなく
  // 「灰になる」絵の側)。舞い上がる灰 (_cAsh) と対になって「灰と光の粒」が読める。
  for (let n = 0; n < DIE3.fallAshN; n++) {
    spawnHitFx(x + (Math.random() - 0.5) * 0.7, 1.1 + Math.random() * 0.6,
      z + (Math.random() - 0.5) * 0.7,
      (Math.random() - 0.5) * 0.25, -0.05, (Math.random() - 0.5) * 0.25,
      0.55, 0.9 + Math.random() * 0.4, _cAsh);
  }
}
// 将 (と今後の大きな魔物) の倒れ方 (I27): 灰と光の粒を多め + 地面沿いに広がる光の輪。
// 着地 moment に 1 回だけ呼ぶ (行列の側と合わせて画面揺れと音も鸣らす)。
// I76 (2 周目): isKing — 夜の王はさらに大きな burst (輪 2 段・土埃多め・灰多め)。
function spawnBigDeathFx(x, z, isKing) {
  for (let n = 0; n < (isKing ? 4 : 3); n++) spawnDeathFx(x, z); // 兵より灰も光も多め
  const ringN = isKing ? 20 : 14;
  for (let n = 0; n < ringN; n++) { // 地面沿いに広がる光の輪 (灯花と八重金の交互)
    const a = (n / ringN) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 3.2 + Math.random() * 2.2;
    const c = n % 2 === 0 ? _cHitSpark : _cHitSpark2;
    spawnHitFx(x + Math.sin(a) * 0.5, 0.3 + Math.random() * 0.5, z + Math.cos(a) * 0.5,
      Math.sin(a) * sp, 0.8 + Math.random() * 1.0, Math.cos(a) * sp,
      3.0, 0.45 + Math.random() * 0.3, c);
  }
  if (isKing) { // I76: 夜の王の外側の遅い輪 (広くて低い・2 段の衝撃波)
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 1.8 + Math.random() * 1.2;
      const c = n % 2 === 0 ? _cHitSpark2 : _cHitSpark;
      spawnHitFx(x + Math.sin(a) * 0.8, 0.25 + Math.random() * 0.4,
        z + Math.cos(a) * 0.8,
        Math.sin(a) * sp, 0.5 + Math.random() * 0.7, Math.cos(a) * sp,
        2.2, 0.55 + Math.random() * 0.35, c);
    }
  }
  for (let n = 0; n < (isKing ? 9 : 6); n++) { // 大きな体から舞い上がる灰
    spawnHitFx(x + (Math.random() - 0.5) * 1.6, 0.6 + Math.random() * 1.6,
      z + (Math.random() - 0.5) * 1.6,
      (Math.random() - 0.5) * 1.2, 0.3 + Math.random() * 0.5, (Math.random() - 0.5) * 1.2,
      -0.3, 1.0 + Math.random() * 0.6, _cAsh);
  }
  // I76: 大きな土埃の輪 (将は小さく・夜の王は広く)
  const dustN = isKing ? 10 : 6;
  for (let n = 0; n < dustN; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (isKing ? 2.6 : 1.9) + Math.random() * 1.6;
    spawnHitFx(x + Math.sin(a) * 0.6, 0.15 + Math.random() * 0.3,
      z + Math.cos(a) * 0.6,
      Math.sin(a) * sp, 0.35 + Math.random() * 0.5, Math.cos(a) * sp,
      -0.15, 0.4 + Math.random() * 0.3, _cDust);
  }
}
function updateHitFx(dt) {
  let dirty = false;
  for (let i = 0; i < HITFX_MAX; i++) {
    if (hitfxLife[i] <= 0) continue;
    dirty = true;
    hitfxLife[i] -= dt;
    if (hitfxLife[i] <= 0) {
      hitfxLife[i] = 0;
      hitfxCol[i * 3] = hitfxCol[i * 3 + 1] = hitfxCol[i * 3 + 2] = 0;
      hitfxPos[i * 3 + 1] = -100;
      continue;
    }
    hitfxVel[i * 3 + 1] -= hitfxGrav[i] * dt;
    hitfxPos[i * 3] += hitfxVel[i * 3] * dt;
    hitfxPos[i * 3 + 1] += hitfxVel[i * 3 + 1] * dt;
    hitfxPos[i * 3 + 2] += hitfxVel[i * 3 + 2] * dt;
    const f = hitfxLife[i] / hitfxSpan[i];
    const k = f * f; // 寿命の二乗で薄れる (加算合成なので黒は透明に見える)
    hitfxCol[i * 3] = hitfxBase[i * 3] * k;
    hitfxCol[i * 3 + 1] = hitfxBase[i * 3 + 1] * k;
    hitfxCol[i * 3 + 2] = hitfxBase[i * 3 + 2] * k;
  }
  if (dirty) {
    hitfxGeo.attributes.position.needsUpdate = true;
    hitfxGeo.attributes.color.needsUpdate = true;
  }
}
function resetHitFx() {
  for (let i = 0; i < HITFX_MAX; i++) {
    hitfxLife[i] = 0;
    hitfxPos[i * 3 + 1] = -100;
    hitfxCol[i * 3] = hitfxCol[i * 3 + 1] = hitfxCol[i * 3 + 2] = 0;
  }
  hitfxGeo.attributes.position.needsUpdate = true;
  hitfxGeo.attributes.color.needsUpdate = true;
}

// ---------- 回復と灯の玉 (I38) ----------
// 倒した兵からときどき玉が落ちる (将と夜の王は落ちない)。
// 回復の玉 (路縁) は剣士の体力を戻し、灯の玉 (八重金) は塔の炎へ flies して
// 塔の体力を戻す。玉の数は決まって使い回す (プール 24・満杯なら cursor を再利用)。
// draw call +2 (玉の InstancedMesh + 光のあと Points)・三角形 +約 4000。
// 2 周目 (第88回): DOM への触りは全部 null セーフ (第87回の点検失敗の教訓 —
// #pickupMsg が無い環境で hidePickupMsg が null.style を読んでいた) +
// magnetR の間は玉が剣士へ寄る (拾いやすい) + 塔へ飛ぶ間に金の粒の筋。
// 3 周目 (第136回): 拾いと帰還の「光と表示」を一段上げる —
//   玉の下の地面の光のたまり (町の光のたまりと同じ絵の言葉・ブルームから外す) +
//   拾った所の地面に開く光の輪 (既存の粒プール) +
//   HUD の帯の短い光 (剣士の帯は路縁・塔の帯は八重金) +
//   塔の炎の回復の光を傷の赤い枠から分ける (towerHealT — 灯が帰った時に
//   「攻められている」の赤い枠が点滅していたのは間違いだった)。
const ORB = {
  max: 24,            // 玉のプール
  healRatio: 0.06,    // 回復の玉が落ちる確率 (体力が満ちている時は落ちない)
  lanternRatio: 0.05, // 灯の玉が落ちる確率 (塔が満ちている時は落ちない)
  heal: 15,           // 剣士の回復量
  lantern: 20,        // 塔の回復量
  life: 13,           // 地面で浮いていられる秒数
  pickR: 1.75,        // 拾える半径 (m)
  magnetR: 3.4,       // 2 周目: この間に入ると玉が剣士へ寄る
  flyDur: 0.85,       // 灯の玉が塔の炎へ flies する秒数
};
const orbOn = new Uint8Array(ORB.max);    // 0=無し 1=浮いている 2=塔へflies中
const orbKind = new Uint8Array(ORB.max);  // 0=回復 1=灯
const orbX = new Float32Array(ORB.max);
const orbY = new Float32Array(ORB.max);
const orbZ = new Float32Array(ORB.max);
const orbT = new Float32Array(ORB.max);    // 生まれてからの経過秒
const orbSeed = new Float32Array(ORB.max);
const orbFlyT = new Float32Array(ORB.max);     // flies の進み (0..1)
const orbFlyMark = new Float32Array(ORB.max);  // 筋の粒の数 (重複防止)
const orbFlyFrom = new Float32Array(ORB.max * 3); // flies の出発点
let orbCursor = 0;
const orbGeo = new THREE.SphereGeometry(0.22, 10, 8);
const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const orbMesh = new THREE.InstancedMesh(orbGeo, orbMat, ORB.max);
orbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
orbMesh.frustumCulled = false;
orbMesh.layers.enable(BLOOM_LAYER); // 玉は光る物 (光る物だけが光る強さ)
scene.add(orbMesh);
const _orbDummy = new THREE.Object3D();
const _cOrbHeal = new THREE.Color(C_ROEN);
const _cOrbLantern = new THREE.Color(C_YAEKIN);
for (let i = 0; i < ORB.max; i++) { // 最初は隠す (小さく・地下)
  _orbDummy.position.set(0, -100, 0);
  _orbDummy.scale.setScalar(0.0001);
  _orbDummy.updateMatrix();
  orbMesh.setMatrixAt(i, _orbDummy.matrix);
  orbMesh.setColorAt(i, _cOrbHeal);
}
orbMesh.instanceMatrix.needsUpdate = true;
// 光のあと: 玉を追いかける柔らかい光の輪郭 (加算合成・黒は透明)
const orbGlowPos = new Float32Array(ORB.max * 3);
const orbGlowCol = new Float32Array(ORB.max * 3);
for (let i = 0; i < ORB.max; i++) orbGlowPos[i * 3 + 1] = -100;
const orbGlowGeo = new THREE.BufferGeometry();
orbGlowGeo.setAttribute('position', new THREE.BufferAttribute(orbGlowPos, 3).setUsage(THREE.DynamicDrawUsage));
orbGlowGeo.setAttribute('color', new THREE.BufferAttribute(orbGlowCol, 3).setUsage(THREE.DynamicDrawUsage));
const orbGlowPoints = new THREE.Points(orbGlowGeo, new THREE.PointsMaterial({
  size: 0.85, map: glowTex, vertexColors: true, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false,
}));
orbGlowPoints.frustumCulled = false;
orbGlowPoints.layers.enable(BLOOM_LAYER);
scene.add(orbGlowPoints);
// I39 (3 周目): 玉の下の地面の光のたまり — 町の「光のたまり」と同じ絵の言葉
// (加算合成の面・黒は透明・**ブルームから外す** — 町の光のたまりと同じ枠)。
// 浮いている玉 (state 1) の下だけ出す (塔へ flies 中は隠す)。InstancedMesh 1
// (draw call +1・三角形 +約 500) — 玉の x/z と大きさに追従して薄くなる。
const orbPoolGeo = new THREE.CircleGeometry(1, 20);
orbPoolGeo.rotateX(-Math.PI / 2);
const orbPoolMesh = new THREE.InstancedMesh(orbPoolGeo, new THREE.MeshBasicMaterial({
  map: glowTex, color: 0xffffff, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false,
}), ORB.max);
orbPoolMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
orbPoolMesh.frustumCulled = false;
scene.add(orbPoolMesh);
const _cOrbPool = new THREE.Color();
for (let i = 0; i < ORB.max; i++) { // 最初は隠す (小さく・地下)
  _orbDummy.position.set(0, -100, 0);
  _orbDummy.scale.setScalar(0.0001);
  _orbDummy.updateMatrix();
  orbPoolMesh.setMatrixAt(i, _orbDummy.matrix);
  orbPoolMesh.setColorAt(i, _cOrbHeal);
}
orbPoolMesh.instanceMatrix.needsUpdate = true;
function writeOrb(i, x, y, z, s) {
  _orbDummy.position.set(x, y, z);
  _orbDummy.scale.setScalar(Math.max(0.0001, s));
  _orbDummy.updateMatrix();
  orbMesh.setMatrixAt(i, _orbDummy.matrix);
}
function setOrbGlow(i, x, y, z, c, k) {
  orbGlowPos[i * 3] = x; orbGlowPos[i * 3 + 1] = y; orbGlowPos[i * 3 + 2] = z;
  orbGlowCol[i * 3] = c.r * k; orbGlowCol[i * 3 + 1] = c.g * k; orbGlowCol[i * 3 + 2] = c.b * k;
}
function hideOrb(i) {
  orbOn[i] = 0;
  _orbDummy.position.set(0, -100, 0);
  _orbDummy.scale.setScalar(0.0001);
  _orbDummy.updateMatrix();
  orbMesh.setMatrixAt(i, _orbDummy.matrix);
  orbPoolMesh.setMatrixAt(i, _orbDummy.matrix); // 地面のたまりも隠す (I39 3 周目)
  orbGlowPos[i * 3 + 1] = -100;
  orbGlowCol[i * 3] = orbGlowCol[i * 3 + 1] = orbGlowCol[i * 3 + 2] = 0;
}
function resetOrbs() { // 回復と灯の玉のリセット (I38)
  for (let i = 0; i < ORB.max; i++) if (orbOn[i] !== 0) hideOrb(i);
  orbCursor = 0;
  hidePickupMsg();
}
function maybeDropOrb(x, z) { // beginDeath から呼ぶ (将と夜の王は落ちない)
  const r = Math.random();
  let kind = -1;
  if (r < ORB.healRatio) { if (S.hp < PLAYER.hpMax) kind = 0; }
  else if (r < ORB.healRatio + ORB.lanternRatio) { if (S.towerHp < TOWER.hpMax) kind = 1; }
  if (kind < 0) return;
  // 空きslotを探す (なければcursorのslotを再利用・エラーにならない)
  let idx = -1;
  for (let n = 0; n < ORB.max; n++) {
    const i = (orbCursor + n) % ORB.max;
    if (orbOn[i] === 0) { idx = i; break; }
  }
  if (idx < 0) idx = orbCursor;
  orbCursor = (idx + 1) % ORB.max;
  orbOn[idx] = 1; orbKind[idx] = kind;
  orbX[idx] = x; orbY[idx] = 0.5; orbZ[idx] = z;
  orbT[idx] = 0; orbSeed[idx] = Math.random() * Math.PI * 2;
  orbFlyT[idx] = 0; orbFlyMark[idx] = 0;
  orbMesh.setColorAt(idx, kind === 0 ? _cOrbHeal : _cOrbLantern);
  if (orbMesh.instanceColor) orbMesh.instanceColor.needsUpdate = true;
}
// 拾りの表示 (I38): 画面下の小さな文字。0.35 秒のフェード (CSS・強い明滅ではない)。
// DOM への触りは全部 null セーフ — 第87回の点検は #pickupMsg が無い環境で
// hidePickupMsg が null.style を読んで壊れた (game/ は第86回の良い版へ戻された)。
const pickupMsgEl = document.getElementById('pickupMsg');
let pickupMsgTimer = 0;
function showPickupMsg(text, color) {
  if (!pickupMsgEl) return;
  pickupMsgEl.textContent = text;
  pickupMsgEl.style.color = color;
  pickupMsgEl.style.opacity = '1';
  clearTimeout(pickupMsgTimer);
  pickupMsgTimer = setTimeout(() => { if (pickupMsgEl) pickupMsgEl.style.opacity = '0'; }, 900);
}
function hidePickupMsg() {
  if (!pickupMsgEl) return;
  clearTimeout(pickupMsgTimer);
  pickupMsgEl.style.opacity = '0';
}
function pickOrb(i) {
  const x = orbX[i], y = orbY[i], z = orbZ[i];
  if (orbKind[i] === 0) {
    // 回復の玉: 剣士の体力を戻す + 路縁の粒が立ちのぼる
    const gained = Math.min(ORB.heal, PLAYER.hpMax - S.hp);
    S.hp = Math.min(PLAYER.hpMax, S.hp + ORB.heal);
    for (let n = 0; n < 10; n++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.4 + Math.random() * 0.9;
      spawnHitFx(x + Math.sin(a) * 0.2, y + Math.random() * 0.3, z + Math.cos(a) * 0.2,
        Math.sin(a) * sp * 0.6, 1.1 + Math.random() * 1.3, Math.cos(a) * sp * 0.6,
        -0.5, 0.5 + Math.random() * 0.4, _cOrbHeal);
    }
    // I39 (3 周目): 拾った所の地面に光の輪が開く (既存の粒プール・横に散って沈む)
    for (let n = 0; n < 10; n++) {
      const a = (n / 10) * Math.PI * 2 + Math.random() * 0.25;
      const sp = 1.5 + Math.random() * 0.9;
      spawnHitFx(x + Math.sin(a) * 0.2, 0.1, z + Math.cos(a) * 0.2,
        Math.sin(a) * sp, 0.5 + Math.random() * 0.4, Math.cos(a) * sp,
        1.4, 0.3 + Math.random() * 0.2, _cOrbHeal);
    }
    S.healFlashT = 0.7; // HUD の剣士の帯が路縁色に光る (updateHud が毎コマ付ける/外す)
    sfx('pickup');
    showPickupMsg(`回復 +${Math.max(0, Math.round(gained))}`, '#7fe8d8');
    hideOrb(i);
  } else {
    // 灯の玉: 塔の炎へ flies する (着いた時に塔の体力を戻す)
    orbOn[i] = 2;
    orbFlyT[i] = 0; orbFlyMark[i] = 0;
    orbFlyFrom[i * 3] = x; orbFlyFrom[i * 3 + 1] = y; orbFlyFrom[i * 3 + 2] = z;
    // 地面の光のたまりは flies の始点で消す (塔へ向かう光は空の筋だけが道)
    _orbDummy.position.set(0, -100, 0);
    _orbDummy.scale.setScalar(0.0001);
    _orbDummy.updateMatrix();
    orbPoolMesh.setMatrixAt(i, _orbDummy.matrix);
    showPickupMsg('灯が塔へ 戻る', '#ffd98a');
  }
}
function lanternArrive(i, flameY) {
  // 塔の体力を戻す + 炎が少し光る (傷つけられた時と同じ枠・強い明滅ではない)
  const gained = Math.min(ORB.lantern, TOWER.hpMax - S.towerHp);
  S.towerHp = Math.min(TOWER.hpMax, S.towerHp + ORB.lantern);
  // I39 (3 周目): 回復の光は towerHealT (傷の towerHitT ではない) —
  // 前は towerHitT だったので灯が帰った時に塔の帯の「攻められている」
  // 赤い枠が点滅していた (傷と回復の取り違え)。炎は暖かく光るだけになる。
  S.towerHealT = 0.55;
  for (let n = 0; n < 8; n++) { // 炎のまわりに金の粒が散る
    const a = Math.random() * Math.PI * 2;
    const sp = 0.8 + Math.random() * 1.4;
    spawnHitFx(Math.sin(a) * 0.8, flameY + (Math.random() - 0.5) * 0.6, Math.cos(a) * 0.8,
      Math.sin(a) * sp, 0.5 + Math.random() * 0.9, Math.cos(a) * sp,
      1.6, 0.45 + Math.random() * 0.3, _cOrbLantern);
  }
  sfx('lantern', 0, 0);
  showPickupMsg(`塔の灯 +${Math.max(0, Math.round(gained))}`, '#ffd98a');
  hideOrb(i);
}
function updateOrbs(dt) {
  if (dt <= 0) return; // ヒットストップ・intro は止まる (他の粒と同じ)
  let dirty = false;
  const canPick = isFighting(); // 拾えるのは play / boss の間だけ
  const flameY = towerFlame ? towerFlame.position.y : 32.4;
  for (let i = 0; i < ORB.max; i++) {
    if (orbOn[i] === 0) continue;
    dirty = true;
    orbT[i] += dt;
    if (orbOn[i] === 1) {
      let x = orbX[i], z = orbZ[i];
      // 浮く: 0.5 m から hoverY へ立ちのぼり + ゆるく上下 (1 秒に 3 回より遅い)
      const rise = Math.min(1, orbT[i] / 0.4);
      const y = 0.5 + rise * 0.55 + Math.sin(orbT[i] * 1.3 + orbSeed[i]) * 0.12;
      if (canPick) {
        const dx = player.position.x - x, dz = player.position.z - z;
        const d = Math.hypot(dx, dz);
        if (d < ORB.magnetR && d > 1e-3) { // 2 周目: 剣士へ寄る (拾いやすい)
          const pull = (1 - d / ORB.magnetR) * 2.4 * dt;
          x += dx / d * pull; z += dz / d * pull;
          orbX[i] = x; orbZ[i] = z;
        }
        if (d < ORB.pickR) { pickOrb(i); continue; }
      }
      const remain = ORB.life - orbT[i];
      if (remain <= 0) { hideOrb(i); continue; } // 寿命 ends: 消える
      let scale = 1;
      if (orbT[i] < 0.25) scale = orbT[i] / 0.25; // 生まれる時: 大きくなる
      if (remain < 1.3) scale *= remain / 1.3;    // 最後 1.3 秒: 縮んで消える
      orbY[i] = y;
      writeOrb(i, x, y, z, scale);
      // ゆるい脈動 (強い明滅ではない)
      const pulse = (0.5 + 0.22 * Math.sin(orbT[i] * 2.2 + orbSeed[i])) * scale;
      setOrbGlow(i, x, y, z, orbKind[i] === 0 ? _cOrbHeal : _cOrbLantern, pulse);
      // I39 (3 周目): 玉の下の地面の光のたまり (玉を追って大きさと薄さが連動)
      _orbDummy.position.set(x, 0.06, z);
      _orbDummy.scale.setScalar(Math.max(0.0001, 0.62 * scale));
      _orbDummy.updateMatrix();
      orbPoolMesh.setMatrixAt(i, _orbDummy.matrix);
      _cOrbPool.set(orbKind[i] === 0 ? C_ROEN : C_YAEKIN).multiplyScalar(0.30 * scale);
      orbPoolMesh.setColorAt(i, _cOrbPool);
    } else {
      // 塔へ flies: smoothstep + 弧の軌道 + 金の粒の筋 (2 周目)
      orbFlyT[i] += dt / ORB.flyDur;
      const t = Math.min(1, orbFlyT[i]);
      const s = t * t * (3 - 2 * t);
      const fx = orbFlyFrom[i * 3], fy = orbFlyFrom[i * 3 + 1], fz = orbFlyFrom[i * 3 + 2];
      const x = fx + (0 - fx) * s;
      const z = fz + (0 - fz) * s;
      const y = fy + (flameY - fy) * s + Math.sin(Math.PI * t) * 2.4;
      writeOrb(i, x, y, z, 1 - t * 0.35);
      setOrbGlow(i, x, y, z, _cOrbLantern, 0.75);
      const mark = Math.floor(t * 12);
      if (mark > orbFlyMark[i]) { // 筋の粒 (-flight 中だけ・約 12 粒)
        orbFlyMark[i] = mark;
        if (t < 1) spawnHitFx(x, y, z,
          (Math.random() - 0.5) * 0.5, (Math.random() - 0.2) * 0.5, (Math.random() - 0.5) * 0.5,
          -0.4, 0.35 + Math.random() * 0.25, _cOrbLantern);
      }
      if (t >= 1) lanternArrive(i, flameY);
    }
  }
  if (dirty) {
    orbMesh.instanceMatrix.needsUpdate = true;
    orbGlowGeo.attributes.position.needsUpdate = true;
    orbGlowGeo.attributes.color.needsUpdate = true;
    orbPoolMesh.instanceMatrix.needsUpdate = true; // I39 (3 周目)
    if (orbPoolMesh.instanceColor) orbPoolMesh.instanceColor.needsUpdate = true;
  }
}

// ---------- 回避の残像 (I13) ----------
// 回避の間に剣士の形 (胴 + 頭 + 笠の简略な影) の光の残像を残す。
// 1 つの InstancedMesh (加算合成・頂点色の代わりに実例ごとの色で薄める・draw call +1)。
// 色を黒にすると透明に見えるので、寿命に応じて路縁色を黒へ薄める。
const GHOST_MAX = 14; // I62: 10 → 14 (密にした残像を収める・draw call は +1 のまま)
const ghostGeo = BufferGeometryUtils.mergeGeometries([
  new THREE.CapsuleGeometry(0.3, 0.5, 4, 8).translate(0, 1.25, 0),
  new THREE.SphereGeometry(0.2, 10, 8).translate(0, 1.82, 0),
  new THREE.ConeGeometry(0.42, 0.24, 12).translate(0, 1.99, 0),
]);
const ghostMesh = new THREE.InstancedMesh(ghostGeo, new THREE.MeshBasicMaterial({
  color: 0xffffff, blending: THREE.AdditiveBlending, transparent: true,
  depthWrite: false, fog: false,
}), GHOST_MAX);
ghostMesh.frustumCulled = false;
ghostMesh.renderOrder = 3;
ghostMesh.layers.enable(BLOOM_LAYER); // 残像は光る物 (選択的ブルームそのまま)
scene.add(ghostMesh);
const ghostLife = new Float32Array(GHOST_MAX); // 0 = 死んでいて使い回せる
const ghostSpan = new Float32Array(GHOST_MAX);
// I62: 残像ごとの位置・向き・明るさ (薄的同时に縮めるために毎フレーム行列を作り直す)
const ghostX = new Float32Array(GHOST_MAX);
const ghostZ = new Float32Array(GHOST_MAX);
const ghostYaw = new Float32Array(GHOST_MAX);
const ghostBright = new Float32Array(GHOST_MAX);
// I13 (4 周目): 残像ごとの流れの速さ (向きは spawnGhost で yaw から決める)
const ghostDX = new Float32Array(GHOST_MAX);
const ghostDZ = new Float32Array(GHOST_MAX);
const _ghostDummy = new THREE.Object3D();
_ghostDummy.rotation.order = 'YXZ'; // I13 (3 周目): yaw の後に tilt — 残像が回避の姿勢に寄り身する
const _ghostCol = new THREE.Color();
const _cGhost = new THREE.Color(C_ROEN);
// 最初は全部隠して黒 (色 0 = 透明) にしておく
for (let i = 0; i < GHOST_MAX; i++) {
  _ghostDummy.position.set(0, -100, 0);
  _ghostDummy.scale.set(0.001, 0.001, 0.001);
  _ghostDummy.updateMatrix();
  ghostMesh.setMatrixAt(i, _ghostDummy.matrix);
  ghostMesh.setColorAt(i, _ghostCol.setRGB(0, 0, 0));
}
ghostMesh.instanceMatrix.needsUpdate = true;
ghostMesh.instanceColor.needsUpdate = true;
let ghostCursor = 0;
function spawnGhost(x, z, yaw, bright) {
  // 空きslotを探す (なければcursorのslotを再利用)。数は決まって使い回す。
  let idx = -1;
  for (let n = 0; n < GHOST_MAX; n++) {
    const i = (ghostCursor + n) % GHOST_MAX;
    if (ghostLife[i] <= 0) { idx = i; break; }
  }
  if (idx < 0) idx = ghostCursor;
  ghostCursor = (idx + 1) % GHOST_MAX;
  ghostLife[idx] = ghostSpan[idx] = DODGE.ghostLife;
  ghostX[idx] = x; ghostZ[idx] = z; ghostYaw[idx] = yaw;
  ghostBright[idx] = bright || 1; // I62: 始まりの残像は明るい (出た所の目印)
  // I13 (4 周目): 後方へ流れる (向きの逆向き) — 立ちの影ではなく帯のように溶ける
  ghostDX[idx] = -Math.sin(yaw) * DODGE.ghostDrift;
  ghostDZ[idx] = -Math.cos(yaw) * DODGE.ghostDrift;
  _ghostDummy.position.set(x, 0, z);
  _ghostDummy.rotation.set(0.42, yaw, 0); // I13 (3 周目): 姿勢に合わせて前に傾ける (立つ影ではない)
  _ghostDummy.scale.set(0.94, 1, 1.14); // I62: 進む向きへ少し伸ばす (速さの感じ)
  _ghostDummy.updateMatrix();
  ghostMesh.setMatrixAt(idx, _ghostDummy.matrix);
  _ghostCol.copy(_cGhost).multiplyScalar(0.5 * (bright || 1));
  ghostMesh.setColorAt(idx, _ghostCol);
  ghostMesh.instanceMatrix.needsUpdate = true;
  ghostMesh.instanceColor.needsUpdate = true;
}
function updateGhosts(dt) {
  let dirty = false;
  for (let i = 0; i < GHOST_MAX; i++) {
    if (ghostLife[i] <= 0) continue;
    dirty = true;
    ghostLife[i] -= dt;
    if (ghostLife[i] <= 0) {
      // 消えた残像は隠して黒へ
      _ghostDummy.position.set(0, -100, 0);
      _ghostDummy.scale.set(0.001, 0.001, 0.001);
      _ghostDummy.updateMatrix();
      ghostMesh.setMatrixAt(i, _ghostDummy.matrix);
      ghostMesh.setColorAt(i, _ghostCol.setRGB(0, 0, 0));
      continue;
    }
    // I13 (4 周目): 薄れる同时に後方へ流れる (残像が帯になって溶ける)
    ghostX[i] += ghostDX[i] * dt;
    ghostZ[i] += ghostDZ[i] * dt;
    const f = ghostLife[i] / ghostSpan[i];
    // I62: 薄れる同时に少し縮む (溶けて消える感じ)。減衰は f^1.6 (前は f²)
    const k = Math.pow(f, 1.6) * 0.5 * ghostBright[i];
    _ghostCol.copy(_cGhost).multiplyScalar(k);
    ghostMesh.setColorAt(i, _ghostCol);
    const s = 0.72 + 0.28 * f; // 寿命が無くなるにつれて縮む
    _ghostDummy.position.set(ghostX[i], 0, ghostZ[i]);
    _ghostDummy.rotation.set(0.42, ghostYaw[i], 0); // I13 (3 周目): 傾いたまま薄れる
    _ghostDummy.scale.set(0.94 * s, s, 1.14 * s);
    _ghostDummy.updateMatrix();
    ghostMesh.setMatrixAt(i, _ghostDummy.matrix);
  }
  if (dirty) {
    ghostMesh.instanceMatrix.needsUpdate = true;
    ghostMesh.instanceColor.needsUpdate = true;
  }
}
function resetGhosts() {
  for (let i = 0; i < GHOST_MAX; i++) {
    ghostLife[i] = 0;
    _ghostDummy.position.set(0, -100, 0);
    _ghostDummy.scale.set(0.001, 0.001, 0.001);
    _ghostDummy.updateMatrix();
    ghostMesh.setMatrixAt(i, _ghostDummy.matrix);
    ghostMesh.setColorAt(i, _ghostCol.setRGB(0, 0, 0));
  }
  ghostMesh.instanceMatrix.needsUpdate = true;
  ghostMesh.instanceColor.needsUpdate = true;
}

// ---------- 光の解放の光 (I15: 剣士から広がる光の輪と柱) ----------
// 輪と柱は使い回し (表示中 draw call +3)。粒は既存の粒プールを使う (draw call 増えない)。
const spRingGeo = new THREE.RingGeometry(0.86, 1.0, 64);
spRingGeo.rotateX(-Math.PI / 2);
const spRing = new THREE.Mesh(spRingGeo, new THREE.MeshBasicMaterial({
  color: C_ROEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
const spRing2 = new THREE.Mesh(spRingGeo, new THREE.MeshBasicMaterial({
  color: C_TOUKA, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
for (const m of [spRing, spRing2]) {
  m.renderOrder = 3;
  m.visible = false;
  m.layers.enable(BLOOM_LAYER); // 光の輪は光る物
  scene.add(m);
}
// 柱の光: 縦のグラデーション (下に強く、上へ向かって消える)
const pillarTex = makeCanvas(64, 256, (g, w, h) => {
  const grad = g.createLinearGradient(0, h, 0, 0);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const spPillar = new THREE.Mesh(
  new THREE.CylinderGeometry(1.0, 1.7, 34, 20, 1, true),
  new THREE.MeshBasicMaterial({
    map: pillarTex, color: 0xd9fff6, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
  })
);
spPillar.renderOrder = 3;
spPillar.visible = false;
spPillar.layers.enable(BLOOM_LAYER); // 柱の光も光る物
scene.add(spPillar);
// 光の残光 (I64・2 周目): 解放のあと地面に光が残り、ゆっくり戻す (明滅させない)。
// 柔らかな放射グラデーションの面 (光のたまりと同じ扱い — BLOOM_LAYER には入れない、
// 地面が白く飛ぶため)。表示中だけ draw call +1 (普段は隠す)。
const spGlowTex = makeCanvas(128, 128, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(217,255,246,0.9)');
  grad.addColorStop(0.45, 'rgba(127,232,216,0.38)');
  grad.addColorStop(1, 'rgba(127,232,216,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const spGlowGeo = new THREE.PlaneGeometry(2, 2);
spGlowGeo.rotateX(-Math.PI / 2);
const spGlow = new THREE.Mesh(spGlowGeo, new THREE.MeshBasicMaterial({
  map: spGlowTex, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
spGlow.renderOrder = 2; // 光のたまりと同じ位 (輪の下)
spGlow.visible = false;
scene.add(spGlow);
// I15 (3 周目): 構えの収縮の輪 — 剣士のまわりの光が構えのあいだ刃へ集まる。
// 解放の輪 (広がる) と鏡の文法で「溜めて → 放つ」が読める。表示中 draw call +2 (0.45 秒だけ)。
const spChargeRing = new THREE.Mesh(spRingGeo, new THREE.MeshBasicMaterial({
  color: C_ROEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
const spChargeRing2 = new THREE.Mesh(spRingGeo, new THREE.MeshBasicMaterial({
  color: C_TOUKA, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
for (const m of [spChargeRing, spChargeRing2]) {
  m.renderOrder = 3;
  m.visible = false;
  m.layers.enable(BLOOM_LAYER); // 収縮の輪も光る物
  scene.add(m);
}
// I15 (3 周目): 解放の 2 本目の柱 (灯花) — 細く少し遅れて立ちのぼり、ゆっくり消える。
// 柱の geometry は使い回し (新しい geometry は無い)。表示中 draw call +1。
const spPillar2 = new THREE.Mesh(spPillar.geometry, new THREE.MeshBasicMaterial({
  map: pillarTex, color: C_YAEKIN, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
spPillar2.renderOrder = 3;
spPillar2.visible = false;
spPillar2.layers.enable(BLOOM_LAYER); // 柱の光も光る物
scene.add(spPillar2);
let spFxT = -1; // -1 = 再生していない
let spWave2Done = false; // I45 (3 周目): 2 本目の粒の波を出した目印
let spGlowT = -1;      // I64: 残光の再生 (-1 = していない)
let spGlowX = 0, spGlowZ = 0; // I64: 残光と粒の中心 (解放した所の剣士の位置)
let spMoteAcc = 0;     // I64: 立ちのぼる粒の溜め (0.6 秒かけて SPECIAL.motes 粒)
// I15 (3 周目): 構えの集光 — 剣士のまわり 2.8 m の輪から刃へ集まる光の粒 20 粒
// (既存の粒プールの使い回しなので draw call は増えない)。速さは「約 0.45 秒の構えに
// 届く速さ」(r / charge × 0.9〜1.1)。収縮の輪もこの moment に始まる (位置は毎フレーム追う)。
function spawnSpecialCharge() {
  const px = player.position.x, pz = player.position.z;
  const n = SPECIAL3.motes;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.3;
    const r = SPECIAL3.moteR * (0.85 + Math.random() * 0.3);
    const sp = r / SPECIAL.charge * (0.9 + Math.random() * 0.2);
    const y = 0.5 + Math.random() * 1.2;
    const c = k % 2 === 0 ? _cHitSpark : _cDodge; // 灯花と路縁の交互
    spawnHitFx(px + Math.sin(a) * r, y, pz + Math.cos(a) * r,
      -Math.sin(a) * sp, (1.5 - y) / SPECIAL3.moteLife * 0.9, -Math.cos(a) * sp,
      0, SPECIAL3.moteLife, c);
  }
  spChargeRing.position.set(px, 0.12, pz);
  spChargeRing2.position.set(px, 0.15, pz);
  spChargeRing.scale.set(SPECIAL3.ringR, 1, SPECIAL3.ringR);
  spChargeRing2.scale.set(SPECIAL3.ringR2, 1, SPECIAL3.ringR2);
  spChargeRing.material.opacity = 0;
  spChargeRing2.material.opacity = 0;
  spChargeRing.visible = spChargeRing2.visible = true;
}
function spawnSpecialBurst() {
  const px = player.position.x, pz = player.position.z;
  const n = 42; // I45 (2 周目): 30 → 42 (大きな場面 — 粒は既存のプールを使い回す)
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.2;
    const sp = 6 + Math.random() * 5;
    const c = k % 3 === 0 ? _cHitSpark2 : _cDodge; // 路縁主体に、少し八重金
    spawnHitFx(px + Math.sin(a) * 0.6, 0.4 + Math.random() * 1.4, pz + Math.cos(a) * 0.6,
      Math.sin(a) * sp, 2.0 + Math.random() * 3.0, Math.cos(a) * sp,
      5.0, 0.5 + Math.random() * 0.4, c);
  }
}
function spawnSpecialFx() {
  spFxT = 0;
  const px = player.position.x, pz = player.position.z;
  spRing.position.set(px, 0.12, pz);
  spRing2.position.set(px, 0.16, pz);
  spPillar.position.set(px, 17, pz);
  spPillar2.position.set(px, 17, pz); // I15 (3 周目): 2 本目の柱 (灯花・細い)
  spPillar2.material.opacity = 0;
  spRing.visible = spRing2.visible = spPillar.visible = spPillar2.visible = true;
  // 光の残光 (I64): 範囲より少し狭い面に、解放した所の剣士の位置へ
  spGlowX = px; spGlowZ = pz;
  spGlow.position.set(px, 0.09, pz);
  const gr = SPECIAL.radius * 0.95;
  spGlow.scale.set(gr, 1, gr);
  spGlow.visible = true;
  spGlow.material.opacity = 0;
  spGlowT = 0;
  spMoteAcc = 0;
  spawnSpecialBurst();
  // I45 (2 周目): 遅れた広い輪 + 出来事の灯 + カメラの引き (大きな場面を大きく見せる)
  // I45 (3 周目): 引きに fov を少し狭める (cinematic — pw とともに滑らかに出入り)
  spawnFxRing(px, pz, C_ROEN, 1.0, SPECIAL.radius * 1.5, 1.15, 0.4, 0.14);
  bigLight(px, 2.6, pz, C_ROEN, 90, 0.3, 0.3, 1.0);
  startCamPull(1.7, 2.4, 2.2);
  spWave2Done = false; // I45 (3 周目): 2 本目の粒の波は解放ごとに 1 回
}
function updateSpecialFx(dt) {
  if (spFxT < 0 && spGlowT < 0) return;
  if (spFxT >= 0) {
    spFxT += dt;
    const t = spFxT;
    // 光の輪: 0.5 秒で SPECIAL.radius まで広がる (ease-out・広がるにつれて薄れる)
    const rk = Math.min(1, t / 0.5);
    const re = 1 - (1 - rk) * (1 - rk);
    const rad = 0.5 + re * (SPECIAL.radius - 0.5);
    spRing.scale.set(rad, 1, rad);
    spRing.material.opacity = Math.pow(1 - rk, 1.3) * 0.9;
    // 内の輪 (灯花): 少し遅れて、少し狭く
    const rk2 = Math.min(1, Math.max(0, (t - 0.08) / 0.42));
    const re2 = 1 - (1 - rk2) * (1 - rk2);
    const rad2 = 0.4 + re2 * (SPECIAL.radius * 0.62 - 0.4);
    spRing2.scale.set(rad2, 1, rad2);
    spRing2.material.opacity = Math.pow(1 - rk2, 1.3) * 0.75;
    // 柱の光: 0.12 秒で立ちのぼり、0.88 秒かけてゆっくり消える (明滅させない)
    let po;
    if (t < 0.12) po = (t / 0.12) * 0.8;
    else po = Math.max(0, 1 - (t - 0.12) / 0.88) * 0.8;
    spPillar.material.opacity = po;
    const ps = 0.6 + Math.min(1, t / 0.3) * 0.8;
    spPillar.scale.set(ps, 1, ps);
    // I15 (3 周目): 2 本目の柱 (灯花) — SPECIAL3.pillar2Delay 遅れて立ちのぼり、
    // 同じ形ゆっくり消える (1 回の出来事・明滅させない)
    const t2 = t - SPECIAL3.pillar2Delay;
    let po2 = 0;
    if (t2 >= 0) {
      if (t2 < 0.12) po2 = (t2 / 0.12) * SPECIAL3.pillar2Peak;
      else po2 = Math.max(0, 1 - (t2 - 0.12) / 0.88) * SPECIAL3.pillar2Peak;
    }
    spPillar2.material.opacity = po2;
    const ps2 = 0.5 + Math.min(1, Math.max(0, t2) / 0.3) * 0.7;
    spPillar2.scale.set(ps2, 1, ps2);
    // I45 (3 周目): 2 本目の粒の波 — secondWaveAt 秒後に地面沿いに光の粒の輪が広がる
    //   (既存の粒プール・1 回の出来事・明滅しない。広がりに合わせて gravity で落つ)
    if (!spWave2Done && t >= SPECIAL3.secondWaveAt) {
      spWave2Done = true;
      const n2 = SPECIAL3.secondWaveCount;
      for (let k = 0; k < n2; k++) {
        const a = k / n2 * Math.PI * 2 + Math.random() * 0.2;
        const sp = 5.5 + Math.random() * 3.5;
        const c = k % 2 === 0 ? _cDodge : _cHitSpark;
        spawnHitFx(spGlowX + Math.sin(a) * 0.8, 0.2 + Math.random() * 0.3, spGlowZ + Math.cos(a) * 0.8,
          Math.sin(a) * sp, 0.5 + Math.random() * 0.8, Math.cos(a) * sp,
          1.2, 0.5 + Math.random() * 0.35, c);
      }
    }
    if (t > 1.1) {
      spFxT = -1;
      spRing.visible = spRing2.visible = spPillar.visible = spPillar2.visible = false;
      spRing.material.opacity = spRing2.material.opacity = spPillar.material.opacity = 0;
      spPillar2.material.opacity = 0;
    }
  }
  // 光の残光 (I64): 明るくなる → 峰を保つ → ゆっくり戻す (1 回の出来事・明滅させない)。
  // 0.6 秒かけて範囲内に光の粒が立ちのぼる (既存の粒プール・draw call 増えない)。
  if (spGlowT >= 0) {
    spGlowT += dt;
    const gt = spGlowT;
    let op;
    if (gt < SPECIAL.glowIn) op = (gt / SPECIAL.glowIn) * SPECIAL.glowPeak;
    else if (gt < SPECIAL.glowIn + SPECIAL.glowHold) op = SPECIAL.glowPeak;
    else {
      const fk = Math.min(1, (gt - SPECIAL.glowIn - SPECIAL.glowHold) / SPECIAL.glowOut);
      op = (1 - fk) * (1 - fk) * SPECIAL.glowPeak; // 二乗でゆっくり戻す (明滅させない)
    }
    spGlow.material.opacity = op;
    if (gt < 1.0) { // I45 (2 周目): 0.6 → 1.0 秒 (粒をゆっくり多く立ちのぼらせる)
      spMoteAcc += dt * (SPECIAL.motes / 1.0);
      while (spMoteAcc >= 1) {
        spMoteAcc -= 1;
        const a = Math.random() * Math.PI * 2;
        const rr = Math.sqrt(Math.random()) * SPECIAL.radius * 0.85;
        spawnHitFx(spGlowX + Math.sin(a) * rr, 0.15 + Math.random() * 0.3,
          spGlowZ + Math.cos(a) * rr,
          (Math.random() - 0.5) * 0.6, 1.4 + Math.random() * 1.6, (Math.random() - 0.5) * 0.6,
          0.5, 0.9 + Math.random() * 0.6,
          Math.random() < 0.75 ? _cDodge : _cHitSpark2);
      }
    }
    if (gt > SPECIAL.glowIn + SPECIAL.glowHold + SPECIAL.glowOut + 0.1) {
      spGlowT = -1;
      spGlow.visible = false;
      spGlow.material.opacity = 0;
    }
  }
}

// I106: 光の解放のブルームの膨らみ (0〜1)。spGlowT (残光の寿命 2.8 秒) で動かす —
// 0.35 秒かけて smoothstep で立ちのぼり (0.3 秒以上の枠)・あとは二乗でゆっくり戻る
// (1 回の出来事・明滅ではない)。ステージの始まりとリセットで spGlowT = -1 になるので
// 一緒に戻る。hitstop の間は dt=0 なので膨らみも止まる (従来どおり)。
function spBloomK() {
  if (spGlowT < 0) return 0;
  const t = spGlowT;
  if (t < 0.35) { const r = t / 0.35; return r * r * (3 - 2 * r); }
  const fk = Math.min(1, (t - 0.35) / 2.45);
  return (1 - fk) * (1 - fk);
}

// ---------- なぎ払いの衝撃波の輪 (I14・2 周目 I63) ----------
// なぎ払いの始まる時に剣士のまわりを地面沿いに広げる輪 (灯花・加算合成・BLOOM_LAYER)。
// 表示中だけ draw call +1 (普段は隠す)。粒は既存の粒プール (spawnHeavyRing そのまま)。
const hvRingGeo = new THREE.RingGeometry(0.8, 1.0, 48);
hvRingGeo.rotateX(-Math.PI / 2);
const hvRing = new THREE.Mesh(hvRingGeo, new THREE.MeshBasicMaterial({
  color: C_TOUKA, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
hvRing.renderOrder = 3;
hvRing.visible = false;
hvRing.layers.enable(BLOOM_LAYER); // 光の輪は光る物
scene.add(hvRing);
let hvFxT = -1; // -1 = 再生していない
function spawnHeavyFx() {
  hvFxT = 0;
  hvRing.position.set(player.position.x, 0.1, player.position.z);
  hvRing.visible = true;
}
function updateHeavyFx(dt) {
  if (hvFxT < 0) return;
  hvFxT += dt;
  const k = Math.min(1, hvFxT / HEAVY.ringDur);
  const e = 1 - (1 - k) * (1 - k); // ease-out (広がる速さが落ちる)
  const rad = 0.5 + e * (curWeapon().heavyRange + 0.9 - 0.5);
  hvRing.scale.set(rad, 1, rad);
  hvRing.material.opacity = Math.pow(1 - k, 1.4) * 0.8; // 広がるにつれて薄れる (明滅させない)
  if (k >= 1) {
    hvFxT = -1;
    hvRing.visible = false;
    hvRing.material.opacity = 0;
  }
}

// ---------- 叩きつけの衝撃波 (I67・2 周目: 大剣の 4 段目) ----------
// 着弾点から広がる地面の輪 (普段は隠している)。
// I18 (3 周目): 輪が 3 つになる — 主輪 (灯花・広がる) の少し後に 2 本目 (路縁・窄く・
// 少し遅れて) と 地面の残光の輪 (八重金・広がらない・GS3.afterGlow 秒でゆっくり消える)。
// 「地面を叩いた」絵に厚みが出る (光の解放の 2 本目の柱と同じ「主役と従」の文法)。
// geometry は slamRingGeo の使い回し (新しい geometry は無い・表示中 draw call +3・普段 0)。
const slamRingGeo = new THREE.RingGeometry(0.8, 1.0, 48);
slamRingGeo.rotateX(-Math.PI / 2);
const slamRing = new THREE.Mesh(slamRingGeo, new THREE.MeshBasicMaterial({
  color: C_TOUKA, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
slamRing.renderOrder = 3;
slamRing.visible = false;
slamRing.layers.enable(BLOOM_LAYER); // 衝撃波の輪は光る物
scene.add(slamRing);
// 3 周目: 2 本目の輪 (路縁) と残光の輪 (八重金)
const slamRing2 = new THREE.Mesh(slamRingGeo, new THREE.MeshBasicMaterial({
  color: C_ROEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
slamRing2.renderOrder = 3;
slamRing2.visible = false;
slamRing2.layers.enable(BLOOM_LAYER);
scene.add(slamRing2);
const slamGlow = new THREE.Mesh(slamRingGeo, new THREE.MeshBasicMaterial({
  color: C_YAEKIN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
slamGlow.renderOrder = 3;
slamGlow.visible = false;
slamGlow.layers.enable(BLOOM_LAYER);
scene.add(slamGlow);
let slamFxT = -1; // -1 = 再生していない (主輪)
let slam2T = -1;  // 2 本目の輪 (GS3.ring2Delay 遅れて始まる)
let slamGT = -1;  // 残光の輪 (GS3.afterGlow 秒かけてゆっくり消える)
function spawnSlamFx(x, z) {
  slamFxT = 0;
  slam2T = 0;
  slamGT = 0;
  slamRing.position.set(x, 0.1, z);
  slamRing2.position.set(x, 0.12, z);
  slamGlow.position.set(x, 0.08, z);
  slamRing.visible = true;
  slamRing2.visible = true;
  slamGlow.visible = true;
}
function updateSlamFx(dt) {
  // 主輪 (灯花): 0.45 秒で広がる (2 周目のまま)
  if (slamFxT >= 0) {
    slamFxT += dt;
    const k = Math.min(1, slamFxT / 0.45);
    const e = 1 - (1 - k) * (1 - k); // ease-out (広がる速さが落ちる)
    const rad = 0.6 + e * 4.0;
    slamRing.scale.set(rad, 1, rad);
    slamRing.material.opacity = Math.pow(1 - k, 1.4) * 0.85; // 広がるにつれて薄れる (明滅させない)
    if (k >= 1) {
      slamFxT = -1;
      slamRing.visible = false;
      slamRing.material.opacity = 0;
    }
  }
  // 2 本目の輪 (路縁): 少し遅れて・窄く・峰は主輪より柔らかい (主役は灯花の輪のまま)
  if (slam2T >= 0) {
    slam2T += dt;
    const k2 = Math.min(1, Math.max(0, (slam2T - GS3.ring2Delay) / 0.5));
    const e2 = 1 - (1 - k2) * (1 - k2);
    const rad2 = 0.4 + e2 * GS3.ring2R;
    slamRing2.scale.set(rad2, 1, rad2);
    // 遅れのあいだは不透明度 0 (遅れの始まりで急に点かない — 0 秒で峰へ立ちのぼる)
    slamRing2.material.opacity = slam2T < GS3.ring2Delay ? 0 : Math.pow(1 - k2, 1.4) * GS3.ring2Peak;
    if (slam2T > GS3.ring2Delay + 0.5) {
      slam2T = -1;
      slamRing2.visible = false;
      slamRing2.material.opacity = 0;
    }
  }
  // 残光の輪 (八重金): 0.15 秒で峰 → GS3.afterGlow 秒かけてゆっくり消える
  // (I64 の残光と同じ文法 — 明滅させない。広がらないので「叩いた所」に残る絵)
  if (slamGT >= 0) {
    slamGT += dt;
    const gk = Math.min(1, slamGT / GS3.afterGlow);
    const rise = Math.min(1, slamGT / 0.15);
    slamGlow.scale.set(GS3.glowR, 1, GS3.glowR);
    slamGlow.material.opacity = rise * (1 - gk) * GS3.afterPeak;
    if (gk >= 1) {
      slamGT = -1;
      slamGlow.visible = false;
      slamGlow.material.opacity = 0;
    }
  }
}
function resetSlamFx() {
  slamFxT = -1;
  slam2T = -1;
  slamGT = -1;
  slamRing.visible = false;
  slamRing2.visible = false;
  slamGlow.visible = false;
  slamRing.material.opacity = 0;
  slamRing2.material.opacity = 0;
  slamGlow.material.opacity = 0;
}

// ---------- 突き光の筋 (I24・3 周目: 槍の突き) ----------
// 突きの中に前へ伸びて引かれる細い光の線 (専用のメッシュ・表示中 draw call +1・普段は隠している)。
// geometry は伏せた平面 — 長さは +Z 方向 (付け根が原点) なので scale.z が届く量を決める。
// 包絡は突き出しと同じ形 (t 0.3〜0.55 で伸びる → 峰を保ち → 引かれる) — 明滅させない。
const spStreakGeo = new THREE.PlaneGeometry(1, 1);
spStreakGeo.rotateX(-Math.PI / 2);
spStreakGeo.translate(0, 0, 0.5); // 付け根を原点に (長さは 0〜1)
const spStreak = new THREE.Mesh(spStreakGeo, new THREE.MeshBasicMaterial({
  color: C_ROEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
spStreak.renderOrder = 3;
spStreak.visible = false;
spStreak.layers.enable(BLOOM_LAYER); // 光の筋は光る物
scene.add(spStreak);
function hideSpStreak() { spStreak.visible = false; spStreak.material.opacity = 0; }

// ---------- 武器の替えの光 (I18: 武器が替わる時の光の輪) ----------
// 輪は専用のメッシュ 2 つ (表示中 draw call +2・普段は隠している)。
// 粒は既存の粒プールを使う (draw call 増えない)。
const wpRingGeo = new THREE.RingGeometry(0.86, 1.0, 64);
wpRingGeo.rotateX(-Math.PI / 2);
const wpRing = new THREE.Mesh(wpRingGeo, new THREE.MeshBasicMaterial({
  color: C_YAEKIN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
const wpRing2 = new THREE.Mesh(wpRingGeo, new THREE.MeshBasicMaterial({
  color: C_ROEN, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
}));
for (const m of [wpRing, wpRing2]) {
  m.renderOrder = 3;
  m.visible = false;
  m.layers.enable(BLOOM_LAYER); // 光の輪は光る物
  scene.add(m);
}
// 柱の光 (I67・2 周目): 替えの瞬間に剣士から立ちのぼる柱 (専用のメッシュ・
// 表示中 draw call +1・普段は隠している)。色は武器ごとの ring1。
const wpPillar = new THREE.Mesh(
  new THREE.CylinderGeometry(0.85, 1.45, 20, 16, 1, true),
  new THREE.MeshBasicMaterial({
    map: pillarTex, color: C_YAEKIN, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
  })
);
wpPillar.renderOrder = 3;
wpPillar.visible = false;
wpPillar.layers.enable(BLOOM_LAYER); // 柱の光も光る物
scene.add(wpPillar);
let wpFxT = -1; // -1 = 再生していない
// I45 (2 周目): 立ちのぼる粒の溜めと中心 (1.0 秒かけて剣士のまわりに舞わせる)
let wpMoteAcc = 0, wpMoteX = 0, wpMoteZ = 0;
function spawnWeaponFx() {
  wpFxT = 0;
  const px = player.position.x, pz = player.position.z;
  const w = curWeapon(); // I67: 輪と柱の色を武器に合わせる (剣・大剣 = 金、槍 = 路縁、大鎌 = 灯花)
  wpRing.material.color.set(w.ring1);
  wpRing2.material.color.set(w.ring2);
  wpPillar.material.color.set(w.ring1);
  wpRing.position.set(px, 0.14, pz);
  wpRing2.position.set(px, 0.18, pz);
  wpPillar.position.set(px, 10, pz);
  wpPillar.scale.set(1, 0.25, 1); // 低い所から立ちのぼる (updateWeaponFx で伸びる)
  wpRing.visible = wpRing2.visible = wpPillar.visible = true;
  // I45 (2 周目): 遅れた第二の輪 + 出来事の灯 + 立ちのぼる粒 (1.0 秒かけて)
  // I45 (3 周目): 3 本目の遅れた輪 + 反響の灯 (少し後に同じ峰でもう一度) +
  //   剣士のまわりの光の渦 (spiralMotes) — すべて既存のプールの使い回し
  spawnFxRing(px, pz, w.ring1, 0.8, 11.5, 0.95, 0.5, 0.2);
  spawnFxRing(px, pz, w.ring2, 0.5, 6.5, 0.85, 0.4, 0.34);
  bigLight(px, 2.2, pz, w.ring1, 60, 0.3, 0.25, 0.8);
  bigLightDelayed(0.9, px, 2.0, pz, w.ring2, 60, 0.3, 0.2, 0.8);
  spiralMotes(px, pz, 12, 1.9, _cHitSpark2, _cDodge, 2.4);
  wpMoteX = px; wpMoteZ = pz; wpMoteAcc = 0;
  // 光の輪の粒 (八重金と路縁の交互・既存の粒プール)
  const n = 26;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.2;
    const sp = 4.5 + Math.random() * 3;
    const c = k % 2 === 0 ? _cDodge : _cHitSpark2;
    spawnHitFx(px + Math.sin(a) * 0.5, 0.4 + Math.random() * 1.2, pz + Math.cos(a) * 0.5,
      Math.sin(a) * sp, 1.6 + Math.random() * 2.4, Math.cos(a) * sp,
      4.5, 0.45 + Math.random() * 0.35, c);
  }
}
function updateWeaponFx(dt) {
  if (wpFxT < 0) return;
  wpFxT += dt;
  const t = wpFxT;
  // 外の輪 (八重金): 0.7 秒で広がる (ease-out・広がるにつれて薄れる)
  const rk = Math.min(1, t / 0.7);
  const re = 1 - (1 - rk) * (1 - rk);
  const rad = 0.5 + re * 7.5;
  wpRing.scale.set(rad, 1, rad);
  wpRing.material.opacity = Math.pow(1 - rk, 1.3) * 0.9;
  // 内の輪 (路縁): 少し遅れて、少し狭く
  const rk2 = Math.min(1, Math.max(0, (t - 0.1) / 0.6));
  const re2 = 1 - (1 - rk2) * (1 - rk2);
  const rad2 = 0.4 + re2 * 5.0;
  wpRing2.scale.set(rad2, 1, rad2);
  wpRing2.material.opacity = Math.pow(1 - rk2, 1.3) * 0.7;
  // 柱の光 (I67): 0.25 秒かけて立ちのぼり → 峰を保ち → 1.0 秒で消える (明滅させない)
  const rise = Math.min(1, t / 0.25);
  wpPillar.scale.y = 0.25 + 0.75 * (1 - (1 - rise) * (1 - rise));
  wpPillar.material.opacity = (t < 0.25 ? t / 0.25 : Math.max(0, 1 - (t - 0.25) / 0.75)) * 0.5;
  // I45 (2 周目): 剣士のまわりに粒が立ちのぼる (1.0 秒かけて — 既存の粒プール)
  if (t < 1.0) {
    wpMoteAcc += dt * 26;
    while (wpMoteAcc >= 1) {
      wpMoteAcc -= 1;
      const a = Math.random() * Math.PI * 2;
      const rr = 0.5 + Math.random() * 2.4;
      spawnHitFx(wpMoteX + Math.sin(a) * rr, 0.25 + Math.random() * 0.5, wpMoteZ + Math.cos(a) * rr,
        (Math.random() - 0.5) * 0.5, 1.8 + Math.random() * 1.8, (Math.random() - 0.5) * 0.5,
        0.3, 0.6 + Math.random() * 0.5,
        Math.random() < 0.5 ? _cHitSpark2 : _cDodge);
    }
  }
  if (t > 1.05) {
    wpFxT = -1;
    wpRing.visible = wpRing2.visible = wpPillar.visible = false;
    wpRing.material.opacity = wpRing2.material.opacity = wpPillar.material.opacity = 0;
  }
}
function resetWeaponFx() {
  wpFxT = -1;
  wpRing.visible = wpRing2.visible = wpPillar.visible = false;
  wpRing.material.opacity = wpRing2.material.opacity = wpPillar.material.opacity = 0;
  hideSpStreak(); // I24 (3 周目): 突き光の筋も隠す (ステージの始まりに残らない)
}

// ---------- 大きな場面の演出 (I45・2 周目: 光の解放・武器が替わる時・将と夜の王の出没と倒れ) ----------
// カメラ・光・粒で大きな場面を大きく見せる。明滅させない (0.3 秒以上かけて明るく・ゆっくり戻す)。
// 白く飛ばしすぎない (輪は細い・灯は局所的 — 画面のフラッシュは既存の光の解放以外に足さない)。

// 出来事の灯: 使い回しの PointLight 1 つ (最初に一度だけ作る — draw call 増えない・
// 遊びの途中でのシェーダーの作り直しもない)。包絡は rise 秒かけて明るく → 保ち → fall 秒かけて戻す。
// 1 回の出来事に峰は 1 つ (明滅させない)。強い灯がある間に弱い灯来ても上書きしない。
const eventLight = new THREE.PointLight(0xffffff, 0, 26, 1.5);
scene.add(eventLight);
const evL = { t: -1, rise: 0.3, hold: 0.2, fall: 0.8, peak: 0 };
function bigLight(x, y, z, color, peak, rise, hold, fall) {
  if (evL.t >= 0 && evL.peak > peak) return; // 強い灯は弱い灯で消さない
  evL.t = 0; evL.rise = rise; evL.hold = hold; evL.fall = fall; evL.peak = peak;
  eventLight.color.set(color);
  eventLight.position.set(x, y, z);
}
// I45 (3 周目): 遅れた反響の灯 — delay 秒後に bigLight と同じ枠で光る
//   (包絡は bigLight と同じ — rise 0.3 秒以上・峰は 1 つ・明滅させない)。
//   強い灯のあいだに弱い反響が来ても bigLight の枠で上書きしない。
//   待ちは最大 2 つ (溜め込みすぎない — 超えたら古い物から捨てる)。
const evLPending = [];
function bigLightDelayed(delay, x, y, z, color, peak, rise, hold, fall) {
  if (evLPending.length >= 2) evLPending.shift();
  evLPending.push({ t: delay, x, y, z, color, peak, rise, hold, fall });
}
function updateEventLight(dt) {
  // I45 (3 周目): 待ちの反響の灯を進める (dt=0 のあいだは止まる — 遊び全体と同じ)
  for (let i = evLPending.length - 1; i >= 0; i--) {
    const p = evLPending[i];
    p.t -= dt;
    if (p.t <= 0) {
      bigLight(p.x, p.y, p.z, p.color, p.peak, p.rise, p.hold, p.fall);
      evLPending.splice(i, 1);
    }
  }
  if (evL.t < 0) return;
  evL.t += dt;
  const t = evL.t;
  let k;
  if (t < evL.rise) { const p = t / evL.rise; k = p * p * (3 - 2 * p); } // smoothstep (明滅させない)
  else if (t < evL.rise + evL.hold) k = 1;
  else {
    const p = Math.min(1, (t - evL.rise - evL.hold) / evL.fall);
    k = (1 - p) * (1 - p); // 二乗でゆっくり戻す (明滅させない)
  }
  eventLight.intensity = evL.peak * k;
  if (t > evL.rise + evL.hold + evL.fall) { evL.t = -1; eventLight.intensity = 0; }
}
function resetEventLight() { evL.t = -1; eventLight.intensity = 0; evLPending.length = 0; }

// 大きな場面の光の輪: 使い回しの輪 4 つのプール (表示中だけ draw call +1 ずつ)。
// spawnFxRing(x, z, color, r0, r1, dur, peak, delay) — ease-out で広がり、広がるにつれて薄れる。
const fxRingGeo = new THREE.RingGeometry(0.86, 1.0, 64);
fxRingGeo.rotateX(-Math.PI / 2);
const fxRings = [];
for (let i = 0; i < 4; i++) {
  const m = new THREE.Mesh(fxRingGeo, new THREE.MeshBasicMaterial({
    color: 0xffffff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, fog: false, side: THREE.DoubleSide,
  }));
  m.renderOrder = 3;
  m.visible = false;
  m.layers.enable(BLOOM_LAYER); // 光の輪は光る物
  scene.add(m);
  fxRings.push({ mesh: m, t: -1, dur: 1, r0: 0.5, r1: 5, peak: 0.5 });
}
function spawnFxRing(x, z, color, r0, r1, dur, peak, delay) {
  let s = null;
  // 空きスロット = 再生していない物 (待ちの輪は mesh.visible なので空きではない)
  for (const r of fxRings) if (r.t < 0 && !r.mesh.visible) { s = r; break; }
  if (!s) { s = fxRings[0]; for (const r of fxRings) if (r.t > s.t) s = r; } // 満杯なら最も古い物を再利用
  s.t = -(delay || 0);
  s.dur = dur; s.r0 = r0; s.r1 = r1; s.peak = peak;
  s.mesh.material.color.set(color);
  s.mesh.position.set(x, 0.12, z);
  s.mesh.scale.set(r0, 1, r0);
  s.mesh.material.opacity = 0;
  s.mesh.visible = true;
}
function updateFxRings(dt) {
  for (const r of fxRings) {
    if (r.t < 0 && !r.mesh.visible) continue;
    r.t += dt;
    if (r.t < 0) continue; // 待ち (opacity 0 — 見えない)
    const k = Math.min(1, r.t / r.dur);
    const e = 1 - (1 - k) * (1 - k); // ease-out (広がる速さが落ちる)
    const rad = r.r0 + e * (r.r1 - r.r0);
    r.mesh.scale.set(rad, 1, rad);
    r.mesh.material.opacity = Math.pow(1 - k, 1.3) * r.peak; // 広がるにつれて薄れる (明滅させない)
    if (k >= 1) { r.t = -1; r.mesh.visible = false; r.mesh.material.opacity = 0; }
  }
}
function resetFxRings() {
  for (const r of fxRings) { r.t = -1; r.mesh.visible = false; r.mesh.material.opacity = 0; }
}

// カメラの引き (I45・2 周目): 光の解放と夜の王の倒れの時だけ、滑らかに少し引く。
// 0 → 峰 → 0 (サイン) — 明滅させない。遊びは止めない (カメラの距離と高さだけ)。
// I45 (3 周目): fovDrop を足せる — 引きのあいだ fov を少し狭める (cinematic な
//   寄りの感じ。pw とともに滑らかに出入り — 明滅させない)。武器が替わる時と
//   将の倒れにも gentle な引きを足した (カメラだけ — 遊びの距離と時間は不変)。
let camPullT = 0, camPullDur = 1, camPullAmp = 0, camPullFov = 0;
function startCamPull(dur, amp, fovDrop) {
  camPullT = dur; camPullDur = dur; camPullAmp = amp; camPullFov = fovDrop || 0;
}
function resetCamPull() { camPullT = 0; camPullAmp = 0; camPullFov = 0; }

// 大きな場面の立ちのぼり粒 (既存の粒プールを使う — draw call 増えない)。
function riseMotes(x, z, n, rMax, cA, cB) {
  for (let k = 0; k < n; k++) {
    const a = Math.random() * Math.PI * 2;
    const rr = Math.sqrt(Math.random()) * rMax;
    spawnHitFx(x + Math.sin(a) * rr, 0.2 + Math.random() * 0.5, z + Math.cos(a) * rr,
      (Math.random() - 0.5) * 0.7, 1.6 + Math.random() * 2.0, (Math.random() - 0.5) * 0.7,
      0.4, 0.7 + Math.random() * 0.5, k % 2 === 0 ? cA : cB);
  }
}
// I45 (3 周目): 渦を巻く粒 — 接線方向の速さを持つので立ちのぼりながら渦を巻く
//   (riseMotes の「舞い上がる」に対し「巻き上がる」絵。既存の粒プール — draw call 増えない)。
//   spin > 0 で反時計回り (上から見た)。grav は少し負 (舞い上がる)。
function spiralMotes(x, z, n, rMax, cA, cB, spin) {
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.4;
    const rr = rMax * (0.55 + Math.random() * 0.45);
    const ts = (spin || 2.2) * (0.8 + Math.random() * 0.4);
    spawnHitFx(x + Math.sin(a) * rr, 0.25 + Math.random() * 0.7, z + Math.cos(a) * rr,
      Math.cos(a) * ts, 1.8 + Math.random() * 1.8, -Math.sin(a) * ts,
      -0.35, 0.6 + Math.random() * 0.5, k % 2 === 0 ? cA : cB);
  }
}

// 将の倒れ (I45・2 周目): 光の輪・出来事の灯・立ちのぼる粒 — 倒れも大きく見せる。
// (I76 の着地の大きな burst はそのままの上に重ねる。強い揺れは上書きしない。)
// I45 (3 周目): gentle なカメラの引き + 反響の灯 (少し後に灯花でもう一度) +
//   渦を巻く粒 (舞い上がる粒の上に「巻き上がる」粒を足す)。
function captainFallFx(x, z) {
  spawnFxRing(x, z, C_YAEKIN, 0.7, 7.5, 0.85, 0.55, 0);
  spawnFxRing(x, z, C_TOUKA, 0.5, 10.5, 1.05, 0.35, 0.14);
  bigLight(x, 2.4, z, C_YAEKIN, 70, 0.3, 0.3, 1.0);
  bigLightDelayed(1.1, x, 2.0, z, C_TOUKA, 70, 0.3, 0.25, 0.9);
  riseMotes(x, z, 18, 2.6, _cHitSpark2, _cDodge);
  spiralMotes(x, z, 12, 2.4, _cHitSpark2, _cDodge, 2.4);
  startCamPull(1.3, 1.5, 2.0);
  startShake(0.08, 0.3); // 小さな揺れ (前の揺れが強いなら上書きしない)
}

// ---------- 武器の替え (I18: 通しの倒した数で剣 → 大剣 → …) ----------
let flameScaleK = 1; // 刃の火の大きさの乗数 (大剣は少し大きい)
function setWeaponModel(kind) {
  const w = WEAPONS[kind];
  playerParts.weaponSword.visible = kind === 'sword';
  playerParts.weaponGreat.visible = kind === 'greatsword';
  playerParts.weaponSpear.visible = kind === 'spear'; // I24
  playerParts.weaponScythe.visible = kind === 'scythe'; // I30
  // 軌跡の帯と刃の火の取り付け高さを武器に合わせる (刃の先と付け根)
  trailTip.position.y = w.tipY;
  trailBase.position.y = w.baseY;
  bladeFlameOuter.position.y = w.tipY;
  bladeFlameInner.position.y = w.tipY;
  bladeEmber.position.y = w.tipY * 0.55; // I05 4 周目: 刃の途中の火
  flameScaleK = w.flameScale;
}
function checkWeaponUpgrade() {
  if (!isFighting()) return;
  const kind = weaponForKills(S.kills);
  if (kind === S.weapon) return;
  // 振りの中に替わらない (振り終えてから — 振りの途中で範囲が変わらないように)
  if (S.atk.t >= 0 || S.heavy.phase !== 0 || S.sp.phase !== 0) return;
  S.weapon = kind;
  setWeaponModel(kind);
  spawnWeaponFx();                        // 光の輪
  S.hitstop = 0.05;                      // I45 (2 周目): 替えの瞬間ほんの一瞬止める (強い当たりと同じ枠)
  startShake(0.07, 0.3);                 // I45 (2 周目): 小さな揺れ (強い当たりより小さい)
  startCamPull(1.15, 1.1, 1.8);          // I45 (3 周目): 替えの moment に gentle な引き (カメラだけ・遊びは止めない)
  showBanner(`${WEAPONS[kind].name} を 得た`); // 大きな表示
  sfx('weapon');                          // 音
  if (kind === 'scythe') {               // 炎の大鎌 (I30): 替えの光に炎の粒を足す
    sfx('weaponfire');
    const px = player.position.x, pz = player.position.z;
    for (let k = 0; k < 24; k++) { // 剣士のまわりに舞い上がる炎の粒 (既存の粒プール)
      const a = Math.random() * Math.PI * 2;
      const r = 0.6 + Math.random() * 2.2;
      const c = k % 3 === 0 ? _cHitSpark2 : _cHitSpark;
      spawnHitFx(px + Math.sin(a) * r, 0.3 + Math.random() * 0.6, pz + Math.cos(a) * r,
        Math.sin(a) * 0.4, 2.2 + Math.random() * 2.6, Math.cos(a) * 0.4,
        -1.2, 0.5 + Math.random() * 0.35, c);
    }
    // I30 (3 周目): 替えの光 — 地面に灯花の残光の輪が残る (固定半径・広がらない・
    // fxRings のプール使い回し — 新しい draw call は無い) + 少し遅れて八重金の
    // 2 本目 (「点火」の moment — 槍の替えの残光 (SP3) と同じ文法)。
    spawnFxRing(px, pz, C_TOUKA, SC3.swapGlowR, SC3.swapGlowR, SC3.swapGlowDur, SC3.swapGlowPeak, 0);
    spawnFxRing(px, pz, C_YAEKIN, SC3.swapGlowR * 0.6, SC3.swapGlowR * 0.6,
      SC3.swapGlowDur, SC3.swapGlowPeak * 0.7, 0.16);
  }
  if (kind === 'spear') {                // 槍 (I24・2 周目): 替えの光に路縁の筋の粒を足す
    // (大鎌の炎の粒と同じ枠だが路縁主体 — 槍の寒色の光の絵になる)
    const px = player.position.x, pz = player.position.z;
    for (let k = 0; k < 18; k++) {
      const a = k / 18 * Math.PI * 2 + Math.random() * 0.3;
      const r = 0.5 + Math.random() * 1.6;
      const c = k % 3 === 0 ? _cHitSpark2 : _cDodge;
      spawnHitFx(px + Math.sin(a) * r, 0.3 + Math.random() * 0.5, pz + Math.cos(a) * r,
        Math.sin(a) * 0.5, 2.0 + Math.random() * 2.2, Math.cos(a) * 0.5,
        -1.2, 0.45 + Math.random() * 0.3, c);
    }
    // I24 (3 周目): 替えの光 — 地面に路縁の残光の輪が残る (固定半径・広がらない・
    // fxRings のプール使い回し — 新しい draw call は無い) + 上昇する 2 音 (替えの音)。
    spawnFxRing(px, pz, C_ROEN, SP3.swapGlowR, SP3.swapGlowR, SP3.swapGlowDur, SP3.swapGlowPeak, 0.15);
    sfx('spearswap');
  }
  if (kind === 'greatsword') {           // 大剣 (I18・3 周目): 替えの光に重い火の粉を足す
    // (槍の粒が立ちのぼり・大鎌の粒が舞い上がるのに対し、大剣の粒は「重い」 —
    //  高い所からゆっくり落ちて positive grav で炉の火の粉のように降る。
    //  色は八重金と灯花の交互。既存の粒プールなので draw call は増えない。)
    const px = player.position.x, pz = player.position.z;
    for (let k = 0; k < GS3.embers; k++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.5 + Math.random() * 1.8;
      const c = k % 2 === 0 ? _cHitSpark2 : _cHitSpark;
      spawnHitFx(px + Math.sin(a) * r, 1.4 + Math.random() * 1.4, pz + Math.cos(a) * r,
        Math.sin(a) * 0.4, 0.3 + Math.random() * 0.7, Math.cos(a) * 0.4,
        2.6, 0.8 + Math.random() * 0.4, c);
    }
  }
}

// ---------- 火の粉 (I10: 剣と塔のまわりに舞う火の粒) ----------
// 数を決めて使い回す粒のプール (1 つの Points・draw call +1)。
// 塔の炎のまわり 96 粒 (常時めぐらせる) と剣の刃先のまわり 80 粒 (一定の速さで生まれる)。
// I10 3 周目: 塔の火の粉は炎の軸 (Y) のまわりに粒ごとの角速度で渦を巻く +
// 粒ごとに金と橙を混ぜる。剣の火の粉は振りの中に速く立ちのぼる。
// I10 4 周目: 塔 72 → 96・剣 64 → 80 (振り 24 → 32 粒/秒・立ち 9 → 12)。
// 塔の渦は立ちのぼるとともに外へ広がる (炎が「放れる」絵)・
// 剣の火の粉は刃先の速さを 0.3 受け継ぐ (振りの向きへ放物される)。
const EMBER_TOWER = 96;
const EMBER_SWORD = 80;
const EMBER_MAX = EMBER_TOWER + EMBER_SWORD;
const emberPos = new Float32Array(EMBER_MAX * 3);
const emberCol = new Float32Array(EMBER_MAX * 3);
const emberVel = new Float32Array(EMBER_MAX * 3);
const emberLife = new Float32Array(EMBER_MAX); // 0 = 死んでいて使い回せる
const emberSpan = new Float32Array(EMBER_MAX);
const emberSeed = new Float32Array(EMBER_MAX);
for (let i = 0; i < EMBER_MAX; i++) { emberPos[i * 3 + 1] = -100; emberSeed[i] = Math.random() * Math.PI * 2; }
// I10 3 周目: 塔の火の粉の軸のまわりの角速度 (rad/s・85% 同じ向き・15% 逆向き)
const emberSpin = new Float32Array(EMBER_MAX);
for (let i = 0; i < EMBER_MAX; i++) {
  const dir = Math.random() < 0.85 ? 1 : -1;
  emberSpin[i] = dir * (0.55 + Math.random() * 0.75);
}
const emberGeo = new THREE.BufferGeometry();
emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPos, 3).setUsage(THREE.DynamicDrawUsage));
emberGeo.setAttribute('color', new THREE.BufferAttribute(emberCol, 3).setUsage(THREE.DynamicDrawUsage));
const emberPoints = new THREE.Points(emberGeo, new THREE.PointsMaterial({
  size: 0.16, map: glowTex, vertexColors: true, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false,
}));
emberPoints.frustumCulled = false;
emberPoints.renderOrder = 3;
emberPoints.layers.enable(BLOOM_LAYER); // 火の粉は光る物
scene.add(emberPoints);
const _cEmberTower = new THREE.Color(C_YAEKIN); // 塔の火の粉: 八重金
const _cEmberSword = new THREE.Color(C_TOUKA);  // 剣の火の粉: 灯花
let emberSwordAcc = 0;
function spawnTowerEmber(i) {
  const a = Math.random() * Math.PI * 2;
  const r = 1.2 + Math.random() * 1.9;
  const o = i * 3;
  emberPos[o] = Math.sin(a) * r;
  emberPos[o + 1] = 25.0 + Math.random() * 1.6;
  emberPos[o + 2] = Math.cos(a) * r;
  // I10 3 周目: 接線方向は emberSpin (軸のまわりの回転) が持つ —
  // spawn では少し外への流れ + 舞い上がりだけ (炎は「放れる」のではなく「舞う」)
  const w = 0.05 + Math.random() * 0.15;
  emberVel[o] = Math.sin(a) * w;
  emberVel[o + 1] = 0.5 + Math.random() * 0.9;
  emberVel[o + 2] = Math.cos(a) * w;
  emberLife[i] = emberSpan[i] = 1.2 + Math.random() * 1.3;
}
function spawnSwordEmber(i, fast) {
  playerParts.sword.updateWorldMatrix(true, false);
  trailTip.getWorldPosition(_tipW);
  const o = i * 3;
  emberPos[o] = _tipW.x + (Math.random() - 0.5) * 0.25;
  emberPos[o + 1] = _tipW.y + (Math.random() - 0.5) * 0.25;
  emberPos[o + 2] = _tipW.z + (Math.random() - 0.5) * 0.25;
  // I10 4 周目: 刃先の速さを 0.3 受け継ぐ (振りの向きへ火が放物される)
  emberVel[o] = (Math.random() - 0.5) * 0.5 + _tipVelW.x * 0.3;
  // I10 3 周目: 振りの中に生まれた火の粉は速く立ちのぼる
  emberVel[o + 1] = (fast ? 0.9 + Math.random() * 1.2 : 0.4 + Math.random() * 0.7) + _tipVelW.y * 0.3;
  emberVel[o + 2] = (Math.random() - 0.5) * 0.5 + _tipVelW.z * 0.3;
  emberLife[i] = emberSpan[i] = 0.5 + Math.random() * 0.5;
}
function updateEmbers(dt, t) {
  // 剣のまわり: 一定の速さで生まれる (溜め込みすぎない・満杯なら生まない)
  // I10 3 周目: 振り・なぎ払い・光の解放の間は速く (24 粒/秒) + swordGlow で少し増える
  const atkNow = S.atk.t >= 0 || S.heavy.phase !== 0 || S.sp.phase !== 0;
  const rate = (atkNow ? 32 : 12) + S.swordGlow * 8; // I10 4 周目: 24/9 → 32/12・glow 6 → 8
  emberSwordAcc += dt * rate;
  if (emberSwordAcc > 3) emberSwordAcc = 3;
  for (let i = 0; i < EMBER_MAX; i++) {
    const o = i * 3;
    if (emberLife[i] <= 0) {
      if (i < EMBER_TOWER) {
        spawnTowerEmber(i); // 塔の火の粉は常時めぐらせる
      } else {
        if (emberSwordAcc < 1) continue;
        emberSwordAcc -= 1;
        spawnSwordEmber(i, atkNow);
      }
    }
    emberLife[i] -= dt;
    if (emberLife[i] <= 0) {
      emberLife[i] = 0;
      emberCol[o] = emberCol[o + 1] = emberCol[o + 2] = 0;
      emberPos[o + 1] = -100;
      continue;
    }
    emberVel[o + 1] += 0.3 * dt; // 火の粉は舞い上がる
    if (i < EMBER_TOWER) {
      // I10 3 周目: 炎の軸 (Y) のまわりに回転 (粒ごとの角速度) + ゆるい揺れ —
      // 炎のまわりを「舞う」絵 (直線運動ではない)
      const ang = emberSpin[i] * dt;
      const ca = Math.cos(ang), sa = Math.sin(ang);
      const x = emberPos[o], z = emberPos[o + 2];
      emberPos[o] = x * ca - z * sa;
      emberPos[o + 2] = x * sa + z * ca;
      // I10 4 周目: 立ちのぼるとともにゆっくり外へ流れる (渦が広がる — 炎が放れる)
      const rr = Math.hypot(emberPos[o], emberPos[o + 2]) || 1;
      emberVel[o] += (emberPos[o] / rr) * 0.22 * dt;
      emberVel[o + 2] += (emberPos[o + 2] / rr) * 0.22 * dt;
      emberVel[o] += Math.sin(t * 1.7 + emberSeed[i]) * 0.14 * dt;
      emberVel[o + 2] += Math.cos(t * 1.3 + emberSeed[i] * 1.7) * 0.14 * dt;
    }
    emberPos[o] += emberVel[o] * dt;
    emberPos[o + 1] += emberVel[o + 1] * dt;
    emberPos[o + 2] += emberVel[o + 2] * dt;
    const f = emberLife[i] / emberSpan[i]; // 1 → 0
    let k;
    if (i < EMBER_TOWER) {
      // 塔: 生まれる時と消える時に薄くなる (sin でなめらかに) + ゆるいゆらめき
      k = Math.sin(Math.PI * (1 - f)) * (0.75 + 0.25 * Math.sin(t * 9 + emberSeed[i]));
      // I09 (4 周目): 塔の火の粉も塔の体力に合わせて少し暗くなる (炎と同じ枠)
      k *= 0.55 + 0.45 * S.towerDim;
      // I10 3 周目: 粒ごとに金と橙を混ぜる (seed から 0〜0.4 の割合で lerp)
      const mk = (emberSeed[i] / (Math.PI * 2)) * 0.4;
      emberCol[o] = (_cEmberTower.r + (_cEmberSword.r - _cEmberTower.r) * mk) * k;
      emberCol[o + 1] = (_cEmberTower.g + (_cEmberSword.g - _cEmberTower.g) * mk) * k;
      emberCol[o + 2] = (_cEmberTower.b + (_cEmberSword.b - _cEmberTower.b) * mk) * k;
    } else {
      k = f * f; // 剣: 寿命に応じて減衰
      const c = _cEmberSword;
      emberCol[o] = c.r * k; emberCol[o + 1] = c.g * k; emberCol[o + 2] = c.b * k;
    }
  }
  emberGeo.attributes.position.needsUpdate = true;
  emberGeo.attributes.color.needsUpdate = true;
}

// --- まとめ: 毎フレーム剣の光と軌跡を更新する ---
function updateSwordFx(dt, fxT) {
  // swordGlow: 倒した数の目標に滑らかに追いつく ( getState 0〜1 と同じ値)
  S.swordGlow += (swordGlowTarget() - S.swordGlow) * Math.min(1, dt * 2.5);
  const glow = S.swordGlow;
  // 強攻撃 (I14): 構えとなぎ払いの間、刃の光を少しだけ強める (強い明滅はしない)
  let heavyBoost = 0;
  if (S.heavy.phase === 1) heavyBoost = Math.min(1, S.heavy.t / HEAVY.windup) * 1.6;
  else if (S.heavy.phase === 2) heavyBoost = 1.2;
  // I24 (2 周目): 突きと旋回払い — 突き出し (lunge) と旋回中に刃の光が強くなる。
  // 包絡はアニメの形 (突き 0.3→0.55 で出て消える・旋回 0.25 で出てゆっくり消す)。
  // 強い明滅ではない (1 振り 1 回のなめらかな山)。
  let atkBoost = 0;
  if (S.atk.t >= 0 && S.atk.stage >= 1) {
    const d = curAttacks()[S.atk.stage - 1];
    const t = S.atk.t / d.dur;
    if (d.thrust) {
      atkBoost = t < 0.3 ? 0 : t < 0.55 ? (t - 0.3) / 0.25 : Math.max(0, 1 - (t - 0.55) / 0.45);
    } else if (d.spin) {
      atkBoost = t < 0.6 ? Math.min(1, t / 0.25) : Math.max(0, 1 - (t - 0.6) / 0.4);
    }
  }
  // 刃の光と剣の点灯 (倒すほど強い)
  playerParts.bladeMat.emissiveIntensity = 2.2 + glow * 2.0 + heavyBoost + atkBoost * 1.2 + Math.sin(fxT * 7.1) * 0.2;
  playerParts.swordLight.intensity = 7 + glow * 9 + atkBoost * 5;
  // I102: 刃の火の慣性 — 火は刃先を少し遅れて追う (速い振りで火が後ろに引く・
  // 遅れは振りの速さに比例する。hitstop の間は dt=0 なので火も止まる)
  playerParts.sword.updateWorldMatrix(true, false);
  trailTip.getWorldPosition(_tipW);
  // I10 4 周目: 刃先の速さ (火の粉の放物用) — 前のコマから差分・上限 7 m/s
  if (_tipVelInit && dt > 0) {
    _tipVelW.set((_tipW.x - _tipPrevW.x) / dt, (_tipW.y - _tipPrevW.y) / dt, (_tipW.z - _tipPrevW.z) / dt);
    const vl = _tipVelW.length();
    if (vl > 7) _tipVelW.multiplyScalar(7 / vl);
  }
  _tipPrevW.copy(_tipW);
  _tipVelInit = true;
  if (!_flameInit) { _flameW.copy(_tipW); _flameInit = true; }
  else _flameW.lerp(_tipW, 1 - Math.exp(-dt * 16));
  _flameL.copy(_flameW);
  playerParts.sword.worldToLocal(_flameL);
  bladeFlameOuter.position.copy(_flameL);
  bladeFlameInner.position.lerp(_flameL, 0.45); // 内の火はもう少し密に追う
  // 刃の火 (ゆらめきは小さく・glow で大きさと明るさ)
  const fs = 1 + Math.sin(fxT * 8.3) * 0.10 + Math.sin(fxT * 13.7) * 0.05;
  // 大剣の刃火は少し大きい (flameScaleK は武器の替えで変わる・I18)
  // I24 (2 周目): 突き/旋回中は刃の火も少し大きく明るく (atkBoost)
  const fbK = 1 + atkBoost * 0.45;
  // I05 4 周目: 炎の形 — 縦に長い炎 (横 0.85・縦 1.7)。前の周は丸い玉だった。
  const fso = (0.5 + glow * 0.35) * flameScaleK * fbK;
  bladeFlameOuter.scale.set(fso * fs * 0.85, fso * fs * 1.7, 1);
  const fsi = (0.24 + glow * 0.18) * flameScaleK * fbK;
  bladeFlameInner.scale.set(fsi * (2 - fs) * 0.9, fsi * (2 - fs) * 1.3, 1);
  bladeFlameOuter.material.opacity = 0.4 + glow * 0.35 + atkBoost * 0.15;
  bladeFlameInner.material.opacity = 0.5 + glow * 0.3 + atkBoost * 0.12;
  // I05 4 周目: 刃の途中の火 — 数体の倒れのあと灯がともり、倒すほど強くなる
  // (ゆらめきは小さい・強い明滅はしない)
  const emberK = Math.max(0, glow - 0.04) / 0.96;
  bladeEmber.visible = emberK > 0.01;
  if (bladeEmber.visible) {
    const ef = 1 + Math.sin(fxT * 5.7 + 1.3) * 0.10 + Math.sin(fxT * 9.1) * 0.05;
    const es = (0.16 + emberK * 0.22) * flameScaleK * ef;
    bladeEmber.scale.set(es * 0.85, es * 1.5, 1);
    bladeEmber.material.opacity = (0.10 + emberK * 0.30) * (1 + Math.sin(fxT * 5.7) * 0.10);
  }
  // 提灯の灯り (ゆっくり・1 秒に数回より大きく変えない)
  const lp = 1 + Math.sin(fxT * 2.3) * 0.10;
  lanternGlow.scale.setScalar(0.85 * lp);
  // I05 4 周目: 提灯は swordGlow と一緒に明るくなる (剣の灯が提灯を照らす)
  lanternGlow.material.opacity = 0.45 + Math.sin(fxT * 2.3) * 0.06 + glow * 0.14;
  // I32 3 周目: lanternLight の脈動は外した (点の光を絞る) — 提灯の本体の
  // emissive と lanternGlow/lanternCore の脈動 (下の行) が同じ位相で残る。
  // I102: 炎の核と提灯の本体も同じ位相でゆるく揺れる (0.37Hz・振幅は小さい)
  lanternCore.scale.setScalar(0.3 * (1 + glow * 0.22) * (1 + Math.sin(fxT * 2.3 + 0.9) * 0.14));
  lanternCore.material.opacity = 0.55 + Math.sin(fxT * 2.3 + 0.9) * 0.1 + glow * 0.12;
  playerParts.lantern.material.emissiveIntensity = 2.5 + Math.sin(fxT * 2.3) * 0.4 + glow * 0.9;
  // 軌跡と火の粒
  updateTrail();
  updateSparks(dt);
}

// ---------- 敵 (InstancedMesh) ----------
const ENEMY_CAP = ENEMY.capacity;
const enemies = {
  x: new Float32Array(ENEMY_CAP), z: new Float32Array(ENEMY_CAP),
  yaw: new Float32Array(ENEMY_CAP), speed: new Float32Array(ENEMY_CAP),
  phase: new Float32Array(ENEMY_CAP), atkCd: new Float32Array(ENEMY_CAP),
  ox: new Float32Array(ENEMY_CAP), oz: new Float32Array(ENEMY_CAP),
  state: new Uint8Array(ENEMY_CAP), // 0=alive 1=dying 2=dead(hidden)
  hp: new Uint8Array(ENEMY_CAP), // I42: 兵の体力 (通常 1 / 強い当たり 2 の傷・0 で倒れる)
  dieT: new Float32Array(ENEMY_CAP),
  flashT: new Float32Array(ENEMY_CAP), // 当たって白く光る残り時間 (I07)
  kbX: new Float32Array(ENEMY_CAP), // 吹き飛ばしの速度 (I08・当たった moment に剣士から遠ざかる向き)
  kbZ: new Float32Array(ENEMY_CAP),
  // 倒れる時の効果 (I27): 飛ばされて回るためのパラメータ (倒れる瞬間に setting・使い回し)
  dieSpinV: new Float32Array(ENEMY_CAP),   // 自分の軸の回りの回転速度 (rad/s・±)
  dieTumbleV: new Float32Array(ENEMY_CAP), // 前転の速度 (rad/s)
  dieVy: new Float32Array(ENEMY_CAP),      // 打ち上げの速さ (m/s)
  dieAxX: new Float32Array(ENEMY_CAP),     // 前転の軸 (XZ・-flight 向きに垂直)
  dieAxZ: new Float32Array(ENEMY_CAP),
  dieLanded: new Uint8Array(ENEMY_CAP),   // 着地 burst (灰と光の粒) を出したか
  dieBig: new Uint8Array(ENEMY_CAP),      // 大きな倒れ方か (将・今後の大きな魔物)
  dieKing: new Uint8Array(ENEMY_CAP),     // I76: 夜の王か (さらに大きな倒れ方)
  dieG: new Float32Array(ENEMY_CAP),      // I76: 落下中の重力 (夜の王は重い)
  dieDur: new Float32Array(ENEMY_CAP),    // I76: 消えるまでの合計時間 (実体ごとに保存)
  dieShrink: new Float32Array(ENEMY_CAP), // I76: 最後の縮む時間
  dieVy2: new Float32Array(ENEMY_CAP),    // I27 (3 周目): 二次跳ねの速さ (兵だけ・0 = 跳ねない)
  dieBounceDone: new Uint8Array(ENEMY_CAP), // I27 (3 周目): 二次着地の土埃を出した目印
  dieEmber: new Uint8Array(ENEMY_CAP),    // I27 (3 周目): 飛行中に出した残光の欠片の数
  target: new Uint8Array(ENEMY_CAP), // 0=剣士へ向かう 1=塔へ向かう (I09)
  kind: new Uint8Array(ENEMY_CAP),  // 0=兵 1=弓兵 2=盾兵 (I20・I22)
  stunT: new Float32Array(ENEMY_CAP), // 盾が崩れてひるむ残り時間 (I22)
  hitT: new Float32Array(ENEMY_CAP), // I08 (3 周目): 当たってよろめむ残り時間 (生き残った当たり)
  shldFlashT: new Float32Array(ENEMY_CAP), // I70: 盾が光る残り時間 (防いだ・崩した時)
  shldUp: new Float32Array(ENEMY_CAP).fill(1), // I70: 盾の上げ下げ (1 = 手の中・0 = 地面)
  shldDust: new Uint8Array(ENEMY_CAP),  // I22 (3 周目): 盾が落ちた時の埃を出した目印 (落ちごとに 1 回)
  shldColS: new Uint8Array(ENEMY_CAP),  // I22 (3 周目): 盾の色の状態 (0 = 白・1 = 割れて暗い・2 = 光っている)
  // 大きな魔物 (I26): 段階 (0=接近 1=構え・地面に印 2=叩き 3=収め)・タイマー・
  // 叩くまでの間隔・叩き当てた目印・地面の印の位置
  bPhase: new Uint8Array(ENEMY_CAP), bT: new Float32Array(ENEMY_CAP),
  bCd: new Float32Array(ENEMY_CAP), bHit: new Uint8Array(ENEMY_CAP),
  bMarkX: new Float32Array(ENEMY_CAP), bMarkZ: new Float32Array(ENEMY_CAP),
  // 囲みと順に斬りかかり (I12)
  mode: new Uint8Array(ENEMY_CAP),  // 0=接近/巡回 1=構え 2=斬って収める
  atkT: new Float32Array(ENEMY_CAP), // 構え/収めの残り時間
  slot: new Float32Array(ENEMY_CAP), // 囲みの輪の点の角 (剣士を基準にした世界角)
  orbit: new Float32Array(ENEMY_CAP), // 巡回の向き (±1)
  ringR: new Float32Array(ENEMY_CAP), // 個人の輪の半径
  staggerT: new Float32Array(ENEMY_CAP), // I12 (3 周目): 順番待ちの残り時間 (組の 2 体目だけ)
  reCd: new Float32Array(ENEMY_CAP), // I12 (4 周目): 再昇格までの待ちの残り (轮换)
  tinted: new Uint8Array(ENEMY_CAP),  // 構えの色を乗せた (I12・戻すため)
  variant: new Uint8Array(ENEMY_CAP), // 色の違い (I17/I59・錆の明度違い 3 種)
  lodAcc: new Float32Array(ENEMY_CAP), // I32: 間引いたコマにたまった時間 (秒)
  lodSkip: new Uint8Array(ENEMY_CAP),  // I32: このコマは間引かれた (行列の書き込みも飛ばす)
  alive: 0,
};
// I32: 遠い敵の動きを間引く — 剣士から LOD.r を超えた兵は LOD.div コマに 1 回だけ
// 動きを計算する (たまった dt をまとめて渡すので速さは変わらない)。
// 40 m 先は霧と暗さの中で小さく、20 コマ分の動きでも違いは看不破。
// I32 2 周目: 2 段の間引き — 中距離 (>40 m) は 3 コマに 1 回、
// 遠距離 (>65 m) は 6 コマに 1 回 (さらに間引く)。たまった dt をまとめて
// 渡すので歩みの速さは変わらない。将と夜の王は常に更新 (攻撃のタイミング)。
// I32 3 周目: 3 段目 — ごく遠い (>90 m) は 10 コマに 1 回。町の半径 (r 50)
// を超えて外周の暗がりにいる兵はさらに小さく、10 コマ分の動きでも看不破。
const LOD = { r: 40, div: 3, r2: 65, div2: 6, r3: 90, div3: 10 };
const LOD_R2 = LOD.r * LOD.r;
const LOD_R2_2 = LOD.r2 * LOD.r2;
const LOD_R3_2 = LOD.r3 * LOD.r3;
let frameNo = 0; // I32: コマの番地 (間引きの位相ずらしに使う)
// 将 (I11): 1 体だけ。实例番号と状態を separate に持つ。
let captainIdx = -1; // 将の实例番号 (-1 = 出ていない)
// 波のキュー (I60・2 周目): 波は列ごとに順に出す。left = 残りの体数・
// nextT = 次の列までの秒・col = 番目 (門と通りの奥を交替で使う)。
// I11 (3 周目): tel = この列の予知 (闇の口の火の粉) を出したか — 列ごとに 1 回。
const waveQ = { left: 0, nextT: 0, col: 0 };
const escortQ = { left: 0, nextT: 0, col: 0 }; // 将の護衛 (将が出ると従えてくる列)
let waveNo = 0; // このステージの波の番目 (後の波が強くなる段階に使う)
let brutesSpawned = 0; // I26: ステージ 2 で大きな魔物を出したか (波の途中で 1 回だけ)
let capHp = 0;
let capPhase = 0;    // 0=近づく 1=構え 2=攻撃 (突進か薙ぎ払い) 3=収め (I23)
let capT = 0;
let capAtk = 0;      // I23: 出す攻撃 (0=突進 1=薙ぎ払い)
let capCd = 0;       // I23: 次の攻撃までの間隔
let capHit = false;  // I23: 今の攻撃が剣士に当たったか (1 回だけ)
let capSpin = 0;     // I23: 薙ぎ払いの旋回の角度
// I11 (3 周目): 将の第二相 — 体力が半分を切ると角が朱に変わる (速く・間隔が縮む)。
let capEnraged = 0;
// I71 (2 周目): 将の作り込み — 幽霊帯 / 衝撃波の輪 / 突進の土埃 / 筋印
let capGhostHp = 0;   // 頭上の帯の幽霊帯の割合 (傷のあと少し残ってゆっくり戻る)
let capGhostHold = 0; // 幽霊帯がその場に留まる残り時間
let capLastHp = -1;   // 前のコマの体力の割合 (-1 = 出ていない / に出たばかり)
let capRingFlash = 0; // 衝撃波の輪の残り時間 (薙ぎ払いの出し / 突進の着地)
let capRingDur = 0.4; // 衝撃波の輪の全長
let capRingR = 3.4;   // 衝撃波の輪の目標半径
let capRingX = 0, capRingZ = 0; // 衝撃波の輪の中心
let capDustAcc = 0;   // 突進の走りの土埃のだめ
let capDirX = 0, capDirZ = 0; // I23: 突進の向き (構え終えた時の剣士の向き)
let siegeT = 0;      // 攻撃キューの間隔タイマー (I12・順に構える)
// I12 (4 周目): 直近に呼び出した方面 { a: 角, t: 時間 } (古い順・angleMem 秒で忘れる)。
// 次の呼び出しは違う方面を優先する — 囲みが回転して「囲むように近づく」が読める。
const promoAng = [];
// 夜の王 (I28): ステージ 3 のボス。将と同じく 1 体だけ、实例番号と状態を separate に持つ。
let kingIdx = -1;    // 夜の王の实例番号 (-1 = 出ていない)
let kingHp = 0;
let kingPhase = 0;   // 0=近づく 1=構え 2=薙ぎ払い 3=収め
let kingT = 0;
let kingCd = 0;      // 次の攻撃までの間隔
let kingHit = false; // 今の薙ぎ払いが剣士に当たったか (1 回だけ)
let kingSpin = 0;    // 薙ぎ払いの旋回の角度
let kingRingFlash = -1; // 薙ぎ払いの輪が広がって消えるまでの時間 (-1 = 使っていない)
// I29: 攻撃の型と後半の状態
let kingAtk = 0;       // 今の攻撃の型 (0=闇の衝撃 1=黒い火の玉 2=素早い踏み込み)
let kingWindDur = 1.1; // 今の型の構えの長さ (型ごとに違う)
let kingLastAtk = -1;  // 前の型 (同じ型が 3 回続かないように)
let kingHalf = 0;      // 体力が半分を切ったか (型が変わり・赤く光り・兵を呼ぶ)
let kingSummonT = 0;   // 後半の定期的な呼び兵までの時間
let kingDirX = 0, kingDirZ = 0; // I29: 踏み込みの向き (構えの終わりに固定)
let kingDashHit = false;        // I29: 今の踏み込みが剣士に当たったか (1 回だけ)
let kingAuraT = 0;              // I28 (3 周目): 次のオーラ粒までの時間 (秒)
let kingChargeT = 0;            // I29 (3 周目): 火の玉の構えで玉へ集まる粒の間隔
let kingSpinFxT = 0;            // I29 (3 周目): 薙ぎ払いの旋回中の火花の間隔
let victoryT = -1;   // 王を倒してから勝ちの画面までのカウントダウン (-1 = 使っていない)
// I77 (2 周目): 将や夜の王が出るときカメラが寄る (ART「将や夜の王が出る時に寄る」)。
// 遊びは止めない — 滑らかに寄って滑らかに戻る (who: 0 = 将・1 = 夜の王・-1 = 寄っていない)。
let camFocusT = 0, camFocusDur = 1.6, camFocusWho = -1;
const _focusLook = new THREE.Vector3();
function startCamFocus(who, dur) { camFocusWho = who; camFocusDur = dur; camFocusT = dur; }
function stopCamFocus() { camFocusT = 0; camFocusWho = -1; }
const _capTint = new THREE.Color(2.3, 1.95, 1.5); // 兵より明るい金紅 (I59・群れの中で将を分ける)
const _capTint2 = new THREE.Color(3.0, 1.45, 1.05); // I11 (3 周目): 第二相の将 — 熱い赤 (夜の王の _kingTint2 と同じ読み方)
const _kingTint = new THREE.Color(2.9, 2.6, 2.1); // 夜の王: 将より明るい (冠と合わせて分ける)
const _kingTint2 = new THREE.Color(3.6, 1.9, 1.25); // I29: 後半の夜の王 — 熱い赤 (型が変わった目印)
const _archTint = new THREE.Color(0.82, 0.94, 1.06); // 弓兵: 少し寒色の錆 (兵とシルエット以外で分ける・I59)
const _bruteTint = new THREE.Color(1.5, 0.72, 0.55); // 大きな魔物 (I26): 兵より暗く赤い錆色 (とても大きい + 赤で分ける)
const _shieldTint = new THREE.Color(1.22, 1.02, 0.78); // 盾兵: 少し明るい錆色 (盾のシルエットと合わせて分ける・I59)
let enemyMesh, enemyEyeMesh, enemyEyeMat;
// I101: 使っている实例の最大番地 — 隠れた实例 (三角形 400〜480 文) を
// 描かないよう 4 つの InstancedMesh の count をここまでに絞る。
let enemyHigh = 0;
function updateEnemyCounts() {
  const n = enemyHigh + 1;
  enemyMesh.count = n;
  enemyEyeMesh.count = n;
  bowMesh.count = n;
  nockMesh.count = n; // I20 (3 周目): 掛けた矢も同じ枠で絞る
  shieldMesh.count = n;
}
// 当たった敵を白く光らせるための色 (I07・作成ブロックより前で宣言する)
const FLASH_TIME = 0.16; // 白く光る時間 (秒)
const _flashCol = new THREE.Color();
const _windCol = new THREE.Color(); // 構えの時の色 (I12・橙に寄せて目覚めさせる)
// I17/I59: 兵の色違い — 錆と暗い赤の明度違い 3 種 (頂点色の上に instanceColor が乗算される)
// I66 (2 周目): 3 種の差をはっきりさせた — 明るい種は暖かみのある錆、暗い種は寒色の影。
// I17 (3 周目): 3 種の差をはっきりさせた — 明るい種は暖かみのある錆、
// 暗い種はもっと寒色の影 (群れの中で明度の帯が読みやすい)。
const VARIANT_COLS = [
  new THREE.Color(1.0, 1.0, 1.0),      // ふつうの錆色
  new THREE.Color(1.34, 1.24, 1.04),  // 明るい (月の側)
  new THREE.Color(0.68, 0.77, 0.94),  // 暗い寒色 (影の側)
];
const _baseCol = new THREE.Color();
// 实例の「 usual の色」(将と夜の王は明るい金紅・兵は色違いの乗数)
function baseColOf(i, out) {
  const c = out.copy(i === kingIdx ? (kingHalf ? _kingTint2 : _kingTint)
    : i === captainIdx ? (capEnraged ? _capTint2 : _capTint) : VARIANT_COLS[enemies.variant[i]]);
  if (i !== captainIdx && i !== kingIdx && enemies.kind[i] === 1) c.multiply(_archTint); // 弓兵は少し紫がかる (I20)
  else if (i !== captainIdx && i !== kingIdx && enemies.kind[i] === 2) c.multiply(_shieldTint); // 盾兵は少し暖色 (I22)
  else if (enemies.kind[i] === 3) c.multiply(_bruteTint); // 大きな魔物は暗く赤い錆 (I26)
  return c;
}
// I17: 歩きの揺れ (GPU の頂点揺れ) の時刻 uniform と実例ごとの位相
// I66: 実例ごとの「歩いている量」(aMove) も加える — 脚と腕の振り (GPU) の強さ。
const enemySwayU = { value: 0 };
let enemySeedAttr = null;
let enemyMoveAttr = null;
{
  // 敵の形 (I59 作り直し): 鎧を着た魔物の兵 — 角の付いた兜 + 骨の仮面 + 錆色の鎧。
  // とがったフード・頭巾・ローブは使わない。顔に丸く光る目は置かない —
  // 光らせるのは兜の細い横長の切れ目 (赤・enemyEyeMesh) だけ。
  // 色は頂点色として焼き込む (暗い赤・錆色・骨の白) —
  // instanceColor (色違い・白く光り・構え・将・王) はその上に乗算される。
  // I66: 部品に「歩きの振り」のタグを焼く — leg (-1=左脚 / 1=右脚)・arm (-1=左腕 / 1=右腕)。
  // タグの付いた頂点だけ GPU が振る (脚は脚だけ・腕と刀は腕跟着)。無ければ 0 (振れない)。
  const paint = (g, hex, leg, arm) => {
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    const c = new THREE.Color(hex);
    for (let j = 0; j < n; j++) { arr[j * 3] = c.r; arr[j * 3 + 1] = c.g; arr[j * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    g.setAttribute('aLeg', new THREE.BufferAttribute(new Float32Array(n).fill(leg || 0), 1));
    g.setAttribute('aArm', new THREE.BufferAttribute(new Float32Array(n).fill(arm || 0), 1));
    return g;
  };
  const C_BODY  = 0x4a1a14, // 暗い赤: 胴・肩
        C_DARK  = 0x33120e, // 暗い赤 (影側): 脚・腕
        C_RUST  = 0x7c4526, // 錆色: 胸当て・肩当て・兜
        C_BONE  = 0xd6cab0, // 骨の白: 仮面・角
        C_OBI   = 0x5a3a20, // 錆の暗色: 帯
        C_GRIP  = 0x241109, C_TSUBA = 0x6e4526, C_BLADE = 0x8a7a62; // 錆びた鋼の刃
  const parts = [];
  // 脚 (小さな箱 2 つ — 体が上下するとき足は地面に残る)
  // I66: 脚のタグを付ける (GPU の振り動きは脚だけ・足首ほど大きく)
  const legL = new THREE.BoxGeometry(0.13, 0.36, 0.15); legL.translate(-0.14, 0.18, 0.02);
  const legR = new THREE.BoxGeometry(0.13, 0.36, 0.15); legR.translate(0.14, 0.18, 0.02);
  parts.push(paint(legL, C_DARK, -1), paint(legR, C_DARK, 1));
  // I66: 脛の当て (錆色の小さな面 — 脚が鎧の脚に見える)
  const shinL = new THREE.BoxGeometry(0.145, 0.15, 0.05); shinL.translate(-0.14, 0.13, 0.105);
  const shinR = new THREE.BoxGeometry(0.145, 0.15, 0.05); shinR.translate(0.14, 0.13, 0.105);
  parts.push(paint(shinL, C_RUST, -1), paint(shinR, C_RUST, 1));
  // I66: 足 (前のへ出た暗い赤の足 — 歩いた向きが読める)
  const footL = new THREE.BoxGeometry(0.15, 0.07, 0.22); footL.translate(-0.14, 0.035, 0.07);
  const footR = new THREE.BoxGeometry(0.15, 0.07, 0.22); footR.translate(0.14, 0.035, 0.07);
  parts.push(paint(footL, C_DARK, -1), paint(footR, C_DARK, 1));
  // 胴 (前かがみ)
  const body = new THREE.CylinderGeometry(0.26, 0.44, 1.05, 7);
  body.rotateX(0.12);
  body.translate(0, 0.72, 0.05);
  parts.push(paint(body, C_BODY));
  // I66: 背中のまとい (暗い赤の薄い布 2 枚 — 肩から垂れて後ろのシルエットを作る)
  const capeL = new THREE.BoxGeometry(0.22, 0.75, 0.045);
  capeL.rotateX(-0.12); capeL.rotateY(0.1); capeL.translate(-0.15, 0.78, -0.3);
  const capeR = new THREE.BoxGeometry(0.22, 0.75, 0.045);
  capeR.rotateX(-0.12); capeR.rotateY(-0.1); capeR.translate(0.15, 0.78, -0.3);
  parts.push(paint(capeL, C_DARK), paint(capeR, C_DARK));
  // 胸当て (錆色の鎧の前面)
  const chest = new THREE.BoxGeometry(0.4, 0.46, 0.14);
  chest.rotateX(0.12);
  chest.translate(0, 0.98, 0.36); // 胴の前の面に重なる位置 (埋もれないように前へ)
  parts.push(paint(chest, C_RUST));
  // I66: 胸当ての骨の留め具 2 つ (飾り — 錆色の鎧に骨の白の点が出る)
  const studL = new THREE.BoxGeometry(0.055, 0.055, 0.04); studL.translate(-0.1, 1.06, 0.44);
  const studR = new THREE.BoxGeometry(0.055, 0.055, 0.04); studR.translate(0.1, 1.06, 0.44);
  parts.push(paint(studL, C_BONE), paint(studR, C_BONE));
  // I17 (3 周目): 胸の帯掛け (錆の暗色の細い帯 — 胸当てを斜めに渡って
  // 「鎧の軍装」の筋が入る。左肩から右腰へ)
  const strap = new THREE.BoxGeometry(0.085, 0.66, 0.045);
  strap.rotateZ(0.62); strap.rotateX(0.12); strap.translate(-0.03, 1.0, 0.45);
  parts.push(paint(strap, C_OBI));
  // 肩 (肩の幅を見せる)
  const shoulders = new THREE.BoxGeometry(0.56, 0.17, 0.3);
  shoulders.rotateX(0.12);
  shoulders.translate(0, 1.17, 0.07);
  parts.push(paint(shoulders, C_BODY));
  // 肩当て (2・魔物のいばら — 錆色の尖り)
  const padL = new THREE.ConeGeometry(0.14, 0.26, 5);
  padL.rotateZ(0.55); padL.translate(-0.32, 1.28, 0.07);
  const padR = new THREE.ConeGeometry(0.14, 0.26, 5);
  padR.rotateZ(-0.55); padR.translate(0.32, 1.28, 0.07);
  parts.push(paint(padL, C_RUST), paint(padR, C_RUST));
  // 腕 (2・右手が刀を持つ) — I66: 腕のタグを付ける (脚と逆向きに振れる)
  const armL = new THREE.BoxGeometry(0.1, 0.3, 0.1);
  armL.rotateX(-0.2); armL.translate(-0.33, 1.02, 0.1);
  const armR = new THREE.BoxGeometry(0.1, 0.3, 0.1);
  armR.rotateX(-0.2); armR.translate(0.33, 1.02, 0.1);
  parts.push(paint(armL, C_DARK, 0, -1), paint(armR, C_DARK, 0, 1));
  // I66: 前腕の当て (錆色の小さな面 — 腕が鎧の腕に見える)
  const farmL = new THREE.BoxGeometry(0.115, 0.11, 0.115); farmL.translate(-0.33, 0.9, 0.135);
  const farmR = new THREE.BoxGeometry(0.115, 0.11, 0.115); farmR.translate(0.33, 0.9, 0.135);
  parts.push(paint(farmL, C_RUST, 0, -1), paint(farmR, C_RUST, 0, 1));
  // 兜 (錆色の dome — 角の付いた鎧の兜。上向きの尖り兜ではない)
  const helm = new THREE.SphereGeometry(0.24, 7, 4, 0, Math.PI * 2, 0, Math.PI * 0.58);
  helm.translate(0, 1.42, 0.1);
  parts.push(paint(helm, C_RUST));
  // I66: 兜の前の峰 (錆色の薄い板 — 兜に縦の筋が入って「魔物の兜」に見える)
  const fin = new THREE.BoxGeometry(0.05, 0.15, 0.34);
  fin.translate(0, 1.6, 0.08);
  parts.push(paint(fin, C_RUST));
  // I66: 眉の庇 (暗い赤の薄い面 — 切れ目の上に被さって、光る目が「目」に見える)
  const brow = new THREE.BoxGeometry(0.3, 0.05, 0.06);
  brow.rotateX(0.25); brow.translate(0, 1.53, 0.27);
  parts.push(paint(brow, C_DARK));
  // I17 (3 周目): 吹返 (兜の両側の反り返る当 — 暗い赤の薄い板。
  // 兜のシルエットが横に広がり、「鎧の兜」の横からの形ができる)
  const fgL = new THREE.BoxGeometry(0.045, 0.2, 0.2);
  fgL.rotateZ(0.35); fgL.translate(-0.26, 1.4, 0.12);
  const fgR = new THREE.BoxGeometry(0.045, 0.2, 0.2);
  fgR.rotateZ(-0.35); fgR.translate(0.26, 1.4, 0.12);
  parts.push(paint(fgL, C_DARK), paint(fgR, C_DARK));
  // 骨の仮面 (顔の下半 — 骨の白)
  const mask = new THREE.BoxGeometry(0.22, 0.16, 0.12);
  mask.translate(0, 1.32, 0.24); // 兜の下から顔の下半として見える位置
  parts.push(paint(mask, C_BONE));
  // I66: 仮面の下の歯 2 つ (骨の白の很小的が — 仮面の下端が歯のかたちで終わる)
  const toothL = new THREE.BoxGeometry(0.045, 0.05, 0.035); toothL.translate(-0.055, 1.225, 0.27);
  const toothR = new THREE.BoxGeometry(0.045, 0.05, 0.035); toothR.translate(0.055, 1.225, 0.27);
  parts.push(paint(toothL, C_BONE), paint(toothR, C_BONE));
  // 角 (2・骨の白 — 外へ上へ少し後ろへそる)
  const hornL = new THREE.ConeGeometry(0.055, 0.36, 4);
  hornL.rotateZ(0.65); hornL.rotateX(-0.2); hornL.translate(-0.19, 1.58, 0.06);
  const hornR = new THREE.ConeGeometry(0.055, 0.36, 4);
  hornR.rotateZ(-0.65); hornR.rotateX(-0.2); hornR.translate(0.19, 1.58, 0.06);
  parts.push(paint(hornL, C_BONE), paint(hornR, C_BONE));
  // 帯 (錆の暗色)
  const obi = new THREE.CylinderGeometry(0.36, 0.38, 0.1, 7);
  obi.rotateX(0.12);
  obi.translate(0, 0.98, 0.06);
  parts.push(paint(obi, C_OBI));
  // I66: 帯の骨の留め具 (前面の很小的が — 帯の位置が前に読める)
  const buckle = new THREE.BoxGeometry(0.1, 0.085, 0.05);
  buckle.translate(0, 0.98, 0.43);
  parts.push(paint(buckle, C_BONE));
  // I17 (3 周目): 草摺 (帯から垂れる暗い赤の板 3 枚 — 腰のシルエットに裾の広がりが出る。
  // 前 2 枚は左右に開き、1 枚は背中に (まといの間の隙間から見える))
  const kuzL = new THREE.BoxGeometry(0.17, 0.22, 0.04);
  kuzL.rotateX(0.15); kuzL.rotateY(0.45); kuzL.translate(-0.25, 0.85, 0.22);
  const kuzR = new THREE.BoxGeometry(0.17, 0.22, 0.04);
  kuzR.rotateX(0.15); kuzR.rotateY(-0.45); kuzR.translate(0.25, 0.85, 0.22);
  const kuzB = new THREE.BoxGeometry(0.16, 0.22, 0.04);
  kuzB.rotateX(-0.15); kuzB.translate(0, 0.85, -0.38);
  parts.push(paint(kuzL, C_BODY), paint(kuzR, C_BODY), paint(kuzB, C_BODY));
  // 刀 (右手・下を向いて前へ — 柄 + 鍔 + 錆びた刃)
  // I66: 刀も右腕のタグを付ける (腕の振りに跟着して振れる)
  const grip = new THREE.BoxGeometry(0.045, 0.16, 0.045);
  grip.rotateX(-0.3); grip.translate(0.36, 1.0, 0.13);
  const tsuba = new THREE.BoxGeometry(0.14, 0.035, 0.055);
  tsuba.rotateX(-0.3); tsuba.translate(0.36, 0.9, 0.16);
  const blade = new THREE.BoxGeometry(0.05, 0.44, 0.02);
  blade.rotateX(-0.3); blade.translate(0.36, 0.66, 0.23);
  parts.push(paint(grip, C_GRIP, 0, 1), paint(tsuba, C_TSUBA, 0, 1), paint(blade, C_BLADE, 0, 1));
  // I17 (3 周目): 剣の飾り — 柄頭の骨の小的が (pommel) と暗い赤の房 (tassel)。
  // 右腕のタグを付けて刀と一緒に振れる (腕の跟着のまま)。
  const pommel = new THREE.BoxGeometry(0.06, 0.05, 0.06);
  pommel.rotateX(-0.3); pommel.translate(0.36, 1.085, 0.1);
  const tassel = new THREE.BoxGeometry(0.035, 0.1, 0.035);
  tassel.rotateX(-0.3); tassel.translate(0.36, 1.02, 0.065);
  parts.push(paint(pommel, C_BONE, 0, 1), paint(tassel, C_DARK, 0, 1));
  const geo = BufferGeometryUtils.mergeGeometries(parts);
  // 魔物の兵の体: 頂点色 (暗い赤・錆色・骨の白) × instanceColor (色違い・光り・構え・将)
  // I33 2周目: 鎧は金属 — 磨きの模様 + roughness の筋 (灯が鎧に擦けて映る)。
  // I33 3周目: 鎧は金属 — 磨きの模様 + roughness の筋 + 磨き目の法線
  // (灯が鎧に擦って映る — 群れの中でも鎧の面が灯を catch する)。
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, map: metalTex, roughnessMap: metalRoughTex, normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.35, 0.35), roughness: 0.9 });
  // I17: 歩きの揺れ — GPU の頂点揺れ (上半身ほど強く・体の上下と同じ位相)。
  // CPU の行列は変えないので 100 体以上でも重くならない。
  // I66 (2 周目): 脚と腕の振りも GPU で — 部品のタグ (aLeg/aArm) と実例ごとの
  // 歩いている量 (aMove) だけで動く。CPU は毎フレーム配列を 1 個書くだけ。
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uSwayTime = enemySwayU;
    shader.vertexShader = 'attribute float aSeed;\nattribute float aLeg;\nattribute float aArm;\nattribute float aMove;\nuniform float uSwayTime;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      // I17 (3 周目): 歩きの速さを実例ごとに少し変える (aSeed から — 群れが
      // 同期して摇れない) + 揺れに第 2 倍音を足す (純粋なサイン波ではない)。
      float spd = 6.2 + fract(aSeed * 0.6180339887) * 1.6;
      float ph = uSwayTime * spd + aSeed;
      float swayW = clamp(transformed.y / 1.9, 0.0, 1.0);
      swayW *= swayW;
      transformed.x += (sin(ph) * 0.05 + sin(ph * 2.0 + aSeed * 1.3) * 0.013) * swayW;
      transformed.z += sin(uSwayTime * 3.5 + aSeed * 1.7) * 0.028 * swayW;
      // I66: 脚の振り — 左脚と右脚は逆向き。足首ほど大きく振れ、aMove で止まる。
      float isLeg = step(0.5, abs(aLeg));
      float legPh = ph + (aLeg > 0.0 ? 3.14159265 : 0.0);
      float legW = clamp((0.42 - transformed.y) / 0.42, 0.0, 1.0);
      transformed.z += sin(legPh) * 0.16 * legW * isLeg * aMove;
      transformed.y += max(0.0, cos(legPh)) * 0.02 * legW * isLeg * aMove;
      // I66: 腕の振り — 脚と逆向き (右腕は刀跟着)。手首ほど大きく振れる。
      float isArm = step(0.5, abs(aArm));
      float armPh = ph + (aArm > 0.0 ? 3.14159265 : 0.0);
      float armW = clamp((1.22 - transformed.y) / 0.4, 0.0, 1.0);
      transformed.z -= sin(armPh) * 0.09 * armW * isArm * aMove;`);
  };
  enemyMesh = new THREE.InstancedMesh(geo, mat, ENEMY_CAP);
  enemyMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  enemyMesh.castShadow = true;
  enemyMesh.count = ENEMY_CAP;
  // 実例ごとの色 (普段は色違いの乗数・当たった時だけ白く光らせる)
  for (let i = 0; i < ENEMY_CAP; i++) enemyMesh.setColorAt(i, VARIANT_COLS[0]);
  enemyMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  enemyMesh.instanceColor.needsUpdate = true;
  // 歩きの揺れの位相 (initEnemy で实例ごとにセット)
  enemySeedAttr = new THREE.InstancedBufferAttribute(new Float32Array(ENEMY_CAP), 1);
  enemySeedAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aSeed', enemySeedAttr);
  // I66: 歩いている量 (0〜1) — updateEnemies が毎フレーム書く (構え/ひるみでは 0.25)。
  enemyMoveAttr = new THREE.InstancedBufferAttribute(new Float32Array(ENEMY_CAP), 1);
  enemyMoveAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('aMove', enemyMoveAttr);
  scene.add(enemyMesh);

  // 眼: 兜の細い横長の切れ目 (赤く光る・I59)。丸い目ではない。
  const slit = new THREE.BoxGeometry(0.26, 0.032, 0.05);
  const eyeGeo = slit;
  enemyEyeMat = new THREE.MeshStandardMaterial({
    // I37 3周目: 2.8 → 2.2 — 群れが多いと赤い後光が画面を染める (にじみ対策)。
    //   切れ目が「光る目」である形と色はそのまま。
    color: 0x000000, emissive: C_EYE, emissiveIntensity: 2.2
  });
  enemyEyeMesh = new THREE.InstancedMesh(eyeGeo, enemyEyeMat, ENEMY_CAP);
  enemyEyeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  enemyEyeMesh.layers.enable(BLOOM_LAYER); // 敵の目は光る物
  scene.add(enemyEyeMesh);
}

// ---------- 弓兵の弓と矢 (I20) ----------
// 弓: 弧 + 弦 (ART「弓兵 = 弓の弧」のシルエット)。弓兵しか表示しない (他は隠す)。
// 矢: 火の矢 (灯花の軸 + 八重金の穂)。InstancedMesh + 使い回しプール・BLOOM_LAYER。
let bowMesh, arrowMesh, nockMesh;
// I20 (3 周目): 掛けた光の矢を表示している实例の目印 (隠す時だけ書く)
const nockShown = new Uint8Array(ENEMY_CAP);
{
  const arc = new THREE.TorusGeometry(0.3, 0.024, 5, 12, Math.PI);
  arc.rotateZ(-Math.PI / 2); // 半円: 上へ膨らむ → 膨らみが +X、両端が上下
  arc.rotateY(-Math.PI / 2); // → 膨らみが +Z (前を向く)、両端は上下のまま
  const str = new THREE.BoxGeometry(0.014, 0.58, 0.014); // 弦 (両端を結ぶ)
  const bowGeo = BufferGeometryUtils.mergeGeometries([arc, str]);
  bowMesh = new THREE.InstancedMesh(bowGeo,
    new THREE.MeshStandardMaterial({ color: 0x6e4526, map: woodTex, roughnessMap: woodRoughTex, roughness: 0.8, envMap: envTex, envMapIntensity: 0.25 }), ENEMY_CAP); // 錆色の弓 (I59)
  bowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  bowMesh.frustumCulled = false;
  scene.add(bowMesh);

  const shaft = new THREE.CylinderGeometry(0.02, 0.02, 0.6, 4);
  shaft.rotateX(Math.PI / 2); // +Z 方向へ
  const tip = new THREE.ConeGeometry(0.05, 0.16, 5);
  tip.rotateX(Math.PI / 2);   // 穂も +Z 方向へ
  tip.translate(0, 0, 0.36);
  const arrowGeo = BufferGeometryUtils.mergeGeometries([shaft, tip]);
  arrowMesh = new THREE.InstancedMesh(arrowGeo,
    new THREE.MeshBasicMaterial({ color: C_TOUKA }), ARCH.arrowCap);
  arrowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  arrowMesh.layers.enable(BLOOM_LAYER); // 火の矢は光る物
  arrowMesh.frustumCulled = false;
  scene.add(arrowMesh);

  // 弓兵 3 周目 (I20): 構えのあいだ弦に掛かる光の矢 — arrowGeo を使い回し
  // (新しい geometry は無い)。構えている弓兵だけ表示 (draw call は弓と同じ枠)。
  nockMesh = new THREE.InstancedMesh(arrowGeo,
    new THREE.MeshBasicMaterial({ color: C_YAEKIN }), ENEMY_CAP);
  nockMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  nockMesh.layers.enable(BLOOM_LAYER); // 光る物 (八重金の穂)
  nockMesh.frustumCulled = false;
  scene.add(nockMesh);
  // 読み込み時は全部隠す (_dummy より前で呼べるようにここで直接書く)
  const nd = new THREE.Object3D();
  nd.position.set(0, -50, 0);
  nd.scale.set(0.0001, 0.0001, 0.0001);
  nd.updateMatrix();
  for (let i = 0; i < ENEMY_CAP; i++) nockMesh.setMatrixAt(i, nd.matrix);
}

// ---------- 盾兵の盾 (I22) ----------
// 盾: 面の盾 + 錆色の帯 + 骨の白の鍇 (ART「盾兵 = 面の盾」のシルエット・色は I59)。
// 盾兵だけを表示する (InstancedMesh・draw call +1・三角形は小さい)。
let shieldMesh;
{
  const paintG = (g, hex) => {
    const n = g.attributes.position.count;
    const arr = new Float32Array(n * 3);
    const c = new THREE.Color(hex);
    for (let j = 0; j < n; j++) { arr[j * 3] = c.r; arr[j * 3 + 1] = c.g; arr[j * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return g;
  };
  const plate = new THREE.BoxGeometry(0.6, 0.92, 0.06);
  const band = new THREE.BoxGeometry(0.64, 0.14, 0.075); // 錆色の帯 (横に 1 本)
  const boss = new THREE.SphereGeometry(0.09, 6, 5);
  boss.translate(0, 0, 0.05); // 中央の鍇 (面の前へ)
  const shieldGeo = BufferGeometryUtils.mergeGeometries([
    paintG(plate, 0x4a1a14), // 暗い赤の盾面 (I59・魔物の兵の色の組み)
    paintG(band, 0x7c4526),  // 錆色の帯
    paintG(boss, 0xd6cab0),  // 骨の白の鍇
  ]);
  shieldMesh = new THREE.InstancedMesh(shieldGeo,
    // I33: 盾は金属 — 磨きの模様 + 環境の映り込み (帯と鍇が灯に映える)
    new THREE.MeshStandardMaterial({ vertexColors: true, map: metalTex, roughnessMap: metalRoughTex, normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.4, 0.4), roughness: 0.5, metalness: 0.5, envMap: envTex, envMapIntensity: 0.6 }),
    ENEMY_CAP);
  shieldMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  shieldMesh.frustumCulled = false;
  scene.add(shieldMesh);
  // I70: 実例ごとの色 (普段は白 = 見た目は変えない・防いだ時と崩した時だけ光る)
  {
    const w = new THREE.Color(1, 1, 1);
    for (let i = 0; i < ENEMY_CAP; i++) shieldMesh.setColorAt(i, w);
    shieldMesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
  }
}
// 盾の向き (yaw → その後のローカル X の傾き) のための別のダミー (YXZ 順)
const _shieldDummy = new THREE.Object3D();
_shieldDummy.rotation.order = 'YXZ';
// I70: 盾の光 (防いだ時・崩した時) の色と.dirty フラグ
const _shieldCol = new THREE.Color();
const _shieldWhite = new THREE.Color(1, 1, 1);
let shieldColorDirty = false;
// 盾を隠す (兵・死んだ兵・使い回し用)
function hideShield(i) {
  _dummy.position.set(0, -50, 0);
  _dummy.rotation.set(0, 0, 0);
  _dummy.scale.set(0.0001, 0.0001, 0.0001);
  _dummy.updateMatrix();
  shieldMesh.setMatrixAt(i, _dummy.matrix);
}
// 矢の粒の状態 (使い回し)
const arrows = {
  x: new Float32Array(ARCH.arrowCap), y: new Float32Array(ARCH.arrowCap),
  z: new Float32Array(ARCH.arrowCap),
  vx: new Float32Array(ARCH.arrowCap), vy: new Float32Array(ARCH.arrowCap),
  vz: new Float32Array(ARCH.arrowCap),
  life: new Float32Array(ARCH.arrowCap),
  on: new Uint8Array(ARCH.arrowCap),
  trailT: new Float32Array(ARCH.arrowCap), // I20 (3 周目): 残光の粒を散らすまでの時間
};
let arrowNext = 0;
const _arrowDummy = new THREE.Object3D();
_arrowDummy.rotation.order = 'YXZ'; // 進行方向 (yaw → pitch) の向きに使う
function hideArrow(i) {
  _arrowDummy.position.set(0, -50, 0);
  _arrowDummy.rotation.set(0, 0, 0);
  _arrowDummy.scale.set(0.0001, 0.0001, 0.0001);
  _arrowDummy.updateMatrix();
  arrowMesh.setMatrixAt(i, _arrowDummy.matrix);
}
for (let i = 0; i < ARCH.arrowCap; i++) hideArrow(i);
// 弓を隠す (兵・死んだ兵・使い回し用)
function hideBow(i) {
  _dummy.position.set(0, -50, 0);
  _dummy.rotation.set(0, 0, 0);
  _dummy.scale.set(0.0001, 0.0001, 0.0001);
  _dummy.updateMatrix();
  bowMesh.setMatrixAt(i, _dummy.matrix);
}
// 掛けた光の矢を隠す (構えていない・倒れた・使い回し用・I20 3 周目)
function hideNock(i) {
  _dummy.position.set(0, -50, 0);
  _dummy.rotation.set(0, 0, 0);
  _dummy.scale.set(0.0001, 0.0001, 0.0001);
  _dummy.updateMatrix();
  nockMesh.setMatrixAt(i, _dummy.matrix);
}
// 矢を 1 本放つ (x,y,z から tx,tz の方向へ・少しspread)
function spawnArrow(x, y, z, tx, tz) {
  let idx = -1;
  for (let n = 0; n < ARCH.arrowCap; n++) {
    const j = (arrowNext + n) % ARCH.arrowCap;
    if (!arrows.on[j]) { idx = j; break; }
  }
  if (idx < 0) idx = arrowNext; // 満杯なら次のslotを再利用 (エラーにしない)
  arrowNext = (idx + 1) % ARCH.arrowCap;
  const dx = tx - x, dz = tz - z;
  const d = Math.hypot(dx, dz) || 0.001;
  const spread = (Math.random() - 0.5) * 0.07; // ±0.035 ラジアン (動けば外れる)
  const ca = Math.cos(spread), sa = Math.sin(spread);
  arrows.x[idx] = x; arrows.y[idx] = y; arrows.z[idx] = z;
  arrows.vx[idx] = ((dx / d) * ca - (dz / d) * sa) * ARCH.arrowSpeed;
  arrows.vy[idx] = 0;
  arrows.vz[idx] = ((dx / d) * sa + (dz / d) * ca) * ARCH.arrowSpeed;
  arrows.life[idx] = ARCH.arrowLife;
  arrows.on[idx] = 1;
  arrows.trailT[idx] = Math.random() * ARCH3.trailEvery; // I20 (3 周目): 位相をずらす
}
// 矢の更新: 飛ぶ・寿命・剣士への当たり (回避中 (S.dodgeT) は当たらない)
function updateArrows(dt) {
  const px = player.position.x, pz = player.position.z;
  let dirty = false;
  for (let i = 0; i < ARCH.arrowCap; i++) {
    if (!arrows.on[i]) continue;
    arrows.life[i] -= dt;
    arrows.x[i] += arrows.vx[i] * dt;
    arrows.y[i] += arrows.vy[i] * dt;
    arrows.z[i] += arrows.vz[i] * dt;
    let out = arrows.life[i] <= 0 || Math.hypot(arrows.x[i], arrows.z[i]) > WORLD_R + 8;
    if (!out && isFighting()) {
      // I20 (3 周目): 剣で矢を打ち落とす — 振りの中に前にある矢を斬り落とす
      // (火花とゲージ少し)。光の解放の最中 (S.sp.phase) は光が既に止めるので重ねない。
      if (S.sp.phase === 0 && (S.atk.t >= 0 || S.heavy.phase !== 0)) {
        const ddx = arrows.x[i] - px, ddz = arrows.z[i] - pz;
        const dd2 = ddx * ddx + ddz * ddz;
        if (dd2 < ARCH3.deflectR * ARCH3.deflectR) {
          const dd = Math.sqrt(dd2) || 0.001;
          const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
          if ((ddx * fx + ddz * fz) / dd > ARCH3.deflectArcCos) {
            out = true;
            addSpecial(ARCH3.deflectGain);
            for (let m = 0; m < 4; m++) {
              const a = Math.random() * Math.PI * 2;
              const sp = 1.0 + Math.random() * 1.6;
              spawnHitFx(arrows.x[i], arrows.y[i], arrows.z[i],
                Math.cos(a) * sp, 0.8 + Math.random() * 1.2, Math.sin(a) * sp,
                5.0, 0.2 + Math.random() * 0.15,
                m % 2 === 0 ? _cHitSpark : _cHitSpark2);
            }
            sfx('deflect', arrows.x[i], arrows.z[i]);
          }
        }
      }
    }
    if (!out && isFighting()) {
      // 当たり: 剣士との水平距離 (矢は胸の高さを飛ぶ)
      const dx = arrows.x[i] - px, dz = arrows.z[i] - pz;
      if (dx * dx + dz * dz < ARCH.arrowHitR * ARCH.arrowHitR) {
        if (S.sp.phase !== 0) {
          // I64 (2 周目): 光の解放の最中は光が矢を止める (傷は受けない・矢は光に溶けて消える)
          out = true;
          spawnHitFx(arrows.x[i], arrows.y[i], arrows.z[i],
            0, 1.2, 0, 5.0, 0.25, _cDodge);
        } else if (!S.invincible && S.hurtT <= 0 && S.dodgeT <= 0) {
          S.hp -= ARCH.arrowDmg;
          S.hurtT = 0.5;      // 傷の後 0.5 秒無敵 (他の矢も同時には当たらない)
          S.hurtAnimT = 0.35;
          S.lanternSw = 0.55; // I16 2周目: 提灯が揺れる impulse
          spawnHitFx(arrows.x[i], arrows.y[i], arrows.z[i],
            (Math.random() - 0.5) * 2, 1 + Math.random() * 1.5, (Math.random() - 0.5) * 2,
            5.0, 0.25 + Math.random() * 0.15, _cHitSpark);
          hurtFlash(-arrows.vx, -arrows.vz); // I109: 矢を撃った側 (矢の進む向きと逆) から
          sfx('hurt');
          if (S.hp <= 0) { S.hp = 0; S.deathCause = 'player'; gameOver(); }
          out = true;
        }
      }
    }
    // I20 (3 周目): 火の矢の残光 — 飛ぶ矢の背后に小さい粒を散らす
    // (既存の粒プールの使い回しなので draw call は増えない)。
    if (!out) {
      arrows.trailT[i] -= dt;
      if (arrows.trailT[i] <= 0) {
        arrows.trailT[i] = ARCH3.trailEvery;
        spawnHitFx(arrows.x[i], arrows.y[i], arrows.z[i],
          (Math.random() - 0.5) * 0.4, 0.2 + Math.random() * 0.3, (Math.random() - 0.5) * 0.4,
          1.0, ARCH3.trailLife,
          Math.random() < 0.5 ? _cHitSpark : _cHitSpark2);
      }
    }
    if (out) {
      arrows.on[i] = 0;
      hideArrow(i);
      dirty = true;
      continue;
    }
    // 行列を書く (向き = 速度の向き)
    const vx = arrows.vx[i], vy = arrows.vy[i], vz = arrows.vz[i];
    const vl = Math.hypot(vx, vy, vz) || 0.001;
    _arrowDummy.position.set(arrows.x[i], arrows.y[i], arrows.z[i]);
    _arrowDummy.rotation.set(-Math.asin(vy / vl), Math.atan2(vx, vz), 0);
    _arrowDummy.scale.set(1, 1, 1);
    _arrowDummy.updateMatrix();
    arrowMesh.setMatrixAt(i, _arrowDummy.matrix);
    dirty = true;
  }
  if (dirty) arrowMesh.instanceMatrix.needsUpdate = true;
}

// ---------- 夜の王の黒い火の玉 (I29・型 1) ----------
// 暗い核 + 灯花の光る核の球。InstancedMesh で使い回し (draw call +1・玉が出ている間だけ見える)。
//  trail は既存の粒プール (spawnHitFx) を使うので draw call は増えない。
const kballMesh = new THREE.InstancedMesh(
  new THREE.SphereGeometry(KBALL.r, 10, 8),
  new THREE.MeshStandardMaterial({ color: 0x171026, emissive: C_TOUKA,
    emissiveIntensity: 1.6, roughness: 0.55 }),
  KBALL.cap);
kballMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
kballMesh.layers.enable(BLOOM_LAYER); // 火の玉は光る物 (選択的ブルーム)
kballMesh.frustumCulled = false;
scene.add(kballMesh);
const kballs = {
  x: new Float32Array(KBALL.cap), y: new Float32Array(KBALL.cap),
  z: new Float32Array(KBALL.cap), vx: new Float32Array(KBALL.cap),
  vz: new Float32Array(KBALL.cap), life: new Float32Array(KBALL.cap),
  trailT: new Float32Array(KBALL.cap), on: new Uint8Array(KBALL.cap),
};
let kballNext = 0;
function hideKball(i) {
  _arrowDummy.position.set(0, -50, 0);
  _arrowDummy.rotation.set(0, 0, 0);
  _arrowDummy.scale.set(0.0001, 0.0001, 0.0001);
  _arrowDummy.updateMatrix();
  kballMesh.setMatrixAt(i, _arrowDummy.matrix);
}
for (let i = 0; i < KBALL.cap; i++) hideKball(i);
// 火の玉を 1 個放つ (x,y,z から tx,tz の方向へ・spread はラジアン)
function spawnKball(x, y, z, tx, tz, spread) {
  let idx = -1;
  for (let n = 0; n < KBALL.cap; n++) {
    const j = (kballNext + n) % KBALL.cap;
    if (!kballs.on[j]) { idx = j; break; }
  }
  if (idx < 0) idx = kballNext; // 満杯なら次のslotを再利用 (エラーにしない)
  kballNext = (idx + 1) % KBALL.cap;
  const dx = tx - x, dz = tz - z;
  const d = Math.hypot(dx, dz) || 0.001;
  const a = Math.atan2(dx, dz) + (spread || 0);
  kballs.x[idx] = x; kballs.y[idx] = y; kballs.z[idx] = z;
  kballs.vx[idx] = Math.sin(a) * KBALL.speed;
  kballs.vz[idx] = Math.cos(a) * KBALL.speed;
  kballs.life[idx] = KBALL.life;
  kballs.trailT[idx] = 0;
  kballs.on[idx] = 1;
}
// 火の玉の更新: 飛ぶ・寿命・剣士への当たり (回避中 (S.dodgeT) は当たらない・矢と同じ枠)
function updateKballs(dt) {
  const px = player.position.x, pz = player.position.z;
  let dirty = false;
  for (let i = 0; i < KBALL.cap; i++) {
    if (!kballs.on[i]) continue;
    kballs.life[i] -= dt;
    kballs.x[i] += kballs.vx[i] * dt;
    kballs.z[i] += kballs.vz[i] * dt;
    let out = kballs.life[i] <= 0 || Math.hypot(kballs.x[i], kballs.z[i]) > WORLD_R + 8;
    if (!out && isFighting()) {
      const dx = kballs.x[i] - px, dz = kballs.z[i] - pz;
      if (dx * dx + dz * dz < KBALL.hitR * KBALL.hitR) {
        if (S.sp.phase !== 0) {
          // I64 (2 周目): 光の解放の最中は光が火の玉を止める (傷は受けない・玉は光に溶けて消える)
          out = true;
          spawnHitFx(kballs.x[i], kballs.y[i], kballs.z[i],
            0, 1.2, 0, 5.0, 0.25, _cDodge);
        } else if (!S.invincible && S.hurtT <= 0 && S.dodgeT <= 0) {
          kingHurtPlayer(KBALL.dmg, kballs.x[i], kballs.z[i]); // I109: 玉の側から
          // 当たった所の火の粒 (既存の粒プール)
          for (let n = 0; n < 6; n++) {
            const a = Math.random() * Math.PI * 2;
            spawnHitFx(kballs.x[i], 1.2 + Math.random(), kballs.z[i],
              Math.sin(a) * 3, 1 + Math.random() * 2, Math.cos(a) * 3,
              5.0, 0.25 + Math.random() * 0.15, n % 2 === 0 ? _cHitSpark : _cHitSpark2);
          }
          out = true;
        }
      }
    }
    if (out) {
      kballs.on[i] = 0;
      hideKball(i);
      dirty = true;
      continue;
    }
    // 火の粉のしっぽ (短い寿命の粒を 1 粒だけ・プールは使い回し)
    kballs.trailT[i] -= dt;
    if (kballs.trailT[i] <= 0) {
      kballs.trailT[i] = KBALL.trailGap;
      spawnHitFx(kballs.x[i], kballs.y[i], kballs.z[i],
        (Math.random() - 0.5) * 0.6, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6,
        1.5, 0.22 + Math.random() * 0.1, Math.random() < 0.5 ? _cHitSpark : _cHitSpark2);
    }
    // 行列を書く (少し大きくゆらめかせる — 強い明滅はしない)
    const wob = 1 + Math.sin(S.timeSec * 14 + i * 2.1) * 0.12;
    _arrowDummy.position.set(kballs.x[i], kballs.y[i], kballs.z[i]);
    _arrowDummy.rotation.set(0, 0, 0);
    _arrowDummy.scale.set(wob, wob, wob);
    _arrowDummy.updateMatrix();
    kballMesh.setMatrixAt(i, _arrowDummy.matrix);
    dirty = true;
  }
  if (dirty) kballMesh.instanceMatrix.needsUpdate = true;
}

// ---------- 将の体力の帯 (I11: 頭の上に) ----------
// 常にカメラを向く面 2 枚 (地 + 灯花の帯)。帯は左端を軸に減る。
const capBar = new THREE.Group();
{
  const bg = new THREE.Mesh(new THREE.PlaneGeometry(2.7, 0.34),
    new THREE.MeshBasicMaterial({ color: 0x10182e, transparent: true, opacity: 0.75,
                                  depthTest: false, fog: false }));
  bg.renderOrder = 10;
  // I71 (2 周目): 幽霊帯 — 傷のあと薄い帯が残ってゆっくり戻る (HUD の ghost と同じ仕組み)。
  const ghostGeo = new THREE.PlaneGeometry(2.5, 0.2);
  ghostGeo.translate(1.25, 0, 0); // 左端を原点に
  const ghost = new THREE.Mesh(ghostGeo,
    new THREE.MeshBasicMaterial({ color: 0xffeccd, transparent: true, opacity: 0.42,
                                  depthTest: false, fog: false }));
  ghost.position.x = -1.25;
  ghost.renderOrder = 11;
  const fillGeo = new THREE.PlaneGeometry(2.5, 0.2);
  fillGeo.translate(1.25, 0, 0); // 左端を原点に (scale.x で右から減る)
  const fill = new THREE.Mesh(fillGeo,
    new THREE.MeshBasicMaterial({ color: C_TOUKA, depthTest: false, fog: false }));
  fill.position.x = -1.25;
  fill.layers.enable(BLOOM_LAYER); // 帯は光る物
  fill.renderOrder = 12;
  // I11 (3 周目): 帯の枠 — 地より一回り大きい八重金の面 (renderOrder を下に置くと縁だけ見える)。
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(2.86, 0.5),
    new THREE.MeshBasicMaterial({ color: C_YAEKIN, transparent: true,
                                  opacity: CAP3.frameOpacity, depthTest: false, fog: false }));
  frame.renderOrder = 9;
  // I11 (3 周目): 帯の上の名札 — 戦っているあいだも将の名が読める (canvas の文字)。
  const capNameTex = makeCanvas(256, 64, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'bold 40px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.shadowColor = 'rgba(255,148,64,0.85)';
    g.shadowBlur = 10;
    g.fillStyle = '#ffd98a';
    g.fillText('鬼角', w / 2, h / 2 + 2);
  });
  const capNamePlate = new THREE.Mesh(new THREE.PlaneGeometry(CAP3.plateW, CAP3.plateH),
    new THREE.MeshBasicMaterial({ map: capNameTex, transparent: true,
                                  depthTest: false, fog: false }));
  capNamePlate.position.y = CAP3.plateY;
  capNamePlate.renderOrder = 13;
  capBar.add(frame, bg, ghost, fill, capNamePlate);
  capBar.userData.fill = fill;
  capBar.userData.ghost = ghost;
  capBar.visible = false;
  capBar.renderOrder = 10;
  scene.add(capBar);
}

// ---------- 将の大兜の前立 (I23: 群れの中で将のシルエットを分ける) ----------
// ART「将 = 大兜 + 帯」: 兵の角の付いた兜の上に、扇の大前立と金の飾り球を載せる。
// 将 1 体だけなので通常のメッシュ 1 つ (draw call +1・将が出ている間だけ)。
const capCrest = (() => {
  const fan = new THREE.CircleGeometry(0.66, 16, Math.PI * 0.12, Math.PI * 0.76);
  const orb = new THREE.SphereGeometry(0.15, 10, 8);
  orb.translate(0, -0.12, 0.03);
  const geo = BufferGeometryUtils.mergeGeometries([fan, orb]);
  const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
    color: 0x9a7a3e, metalness: 0.75, roughnessMap: metalRoughTex, normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.35, envMap: envTex, envMapIntensity: 0.9,
  }));
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
})();

// 将の薙ぎ払いの始まり (I23): 剣士から広がる光の粒の輪 (既存の粒プール・draw call 増えない)
function spawnCapSweepFx(x, z) {
  for (let n = 0; n < 14; n++) {
    const a = (n / 14) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 3.2 + Math.random() * 1.6;
    const c = n % 2 === 0 ? _cHitSpark : _cHitSpark2;
    spawnHitFx(x + Math.sin(a) * 1.2, 0.7 + Math.random() * 0.5, z + Math.cos(a) * 1.2,
      Math.sin(a) * sp, 1.0 + Math.random() * 1.2, Math.cos(a) * sp,
      4.5, 0.3 + Math.random() * 0.2, c);
  }
  // I71 (2 周目): 衝撃波の輪 — 薙ぎ払いの範囲まで広がって薄れる
  capRingFlash = 0.4; capRingDur = 0.4;
  capRingR = CAP.sweep.radius;
  capRingX = x; capRingZ = z;
}

// I71 (2 周目): 突進の着地 — 衝撃波の輪 + 土埃 + 小さな揺れ + 低い響き。
// 剣士に当たった時か、走り終えて止まる時に 1 回だけ出す。
function capImpactFx(x, z) {
  capRingFlash = 0.32; capRingDur = 0.32;
  capRingR = 3.4;
  capRingX = x; capRingZ = z;
  capLandFlash = CAP3.landGlowDur; capLandX = x; capLandZ = z; // I11 (3 周目): 着地の残光
  for (let n = 0; n < 8; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.6 + Math.random() * 1.8;
    spawnHitFx(x + Math.sin(a) * 0.5, 0.2 + Math.random() * 0.3, z + Math.cos(a) * 0.5,
      Math.sin(a) * sp, 0.7 + Math.random() * 0.7, Math.cos(a) * sp,
      2.2, 0.35 + Math.random() * 0.25, n % 3 === 0 ? _cHitSpark : _cAsh);
  }
  startShake(CAP.impactShake, CAP.impactShakeDur);
  sfx('capimpact', x, z); // I31 2 周目: 着地した所の位置から
}

// I26: 大きな魔物の叩きつけ — 衝撃波の輪が範囲まで広がって薄れる + 散る土埃 +
// 小さな揺れ + 低い響き (印の moment)。粒と輪は既存のプールなので draw call 増えない。
function bruteSlamFx(x, z) {
  spawnFxRing(x, z, C_TOUKA, 0.7, BRUTE.markR * 1.1, 0.5, 0.5, 0);
  for (let n = 0; n < 10; n++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.8 + Math.random() * 2.0;
    spawnHitFx(x + Math.sin(a) * 0.6, 0.2 + Math.random() * 0.4, z + Math.cos(a) * 0.6,
      Math.sin(a) * sp, 0.8 + Math.random() * 0.8, Math.cos(a) * sp,
      2.4, 0.35 + Math.random() * 0.25, n % 3 === 0 ? _cHitSpark : _cDust);
  }
  startShake(0.14, 0.28);
  sfx('bruteslam', x, z);
}

// 夜の王の冠 (I28): 暗い金環 + 6 つの尖り + 浮かぶ光の玉。頭に跟着する。
// 王 1 体だけなので通常のメッシュ 2 つ (draw call +2・王が出ている間だけ)。
const kingCrown = (() => {
  const parts = [];
  const ring = new THREE.TorusGeometry(0.55, 0.1, 6, 16);
  ring.rotateX(Math.PI / 2);
  ring.translate(0, 1.98, 0);
  parts.push(ring);
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const spike = new THREE.ConeGeometry(0.09, 0.44, 4);
    spike.translate(Math.sin(a) * 0.55, 2.24, Math.cos(a) * 0.55);
    parts.push(spike);
  }
  const mesh = new THREE.Mesh(BufferGeometryUtils.mergeGeometries(parts),
    new THREE.MeshStandardMaterial({ color: 0x8a6f38, metalness: 0.75, roughnessMap: metalRoughTex, normalMap: metalNormalTex, normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.35, envMap: envTex, envMapIntensity: 0.9 }));
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
})();
const kingOrb = new THREE.Mesh(
  new THREE.SphereGeometry(0.17, 10, 8),
  new THREE.MeshStandardMaterial({ color: 0x241f14, emissive: C_TOUKA, emissiveIntensity: 2.4 })
);
kingOrb.layers.enable(BLOOM_LAYER); // 冠の玉は光る物
kingOrb.visible = false;
scene.add(kingOrb);

// 夜の王の薙ぎ払いの輪 (I28): 構えの間に範囲を広げて見せ、出し終わったら広がって消える。
// 1 枚の RingGeometry (draw call +1・王が出ている間だけ)。
const kingRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 1, 48),
  new THREE.MeshBasicMaterial({ color: C_TOUKA, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
kingRing.rotation.x = -Math.PI / 2;
kingRing.visible = false;
kingRing.layers.enable(BLOOM_LAYER);
scene.add(kingRing);

// I29: 素早い踏み込みの筋印 — 構えの間に地面に出る帯 (進行方向へ伸びる・加算合成)。
// 端が溶ける模物は canvas で作る (ART「模様は canvas で作る」)。draw call +1 (踏み込みの型だけ)。
const kingDashTex = makeCanvas(64, 128, (g, w, h) => {
  // 横 (幅) のグラデ: 真ん中が明るく端は溶ける
  const gx = g.createLinearGradient(0, 0, w, 0);
  gx.addColorStop(0, 'rgba(255,148,64,0)');
  gx.addColorStop(0.5, 'rgba(255,148,64,0.85)');
  gx.addColorStop(1, 'rgba(255,148,64,0)');
  g.fillStyle = gx; g.fillRect(0, 0, w, h);
  // 縦 (長さ) のグラデ: 手前 (canvas の下・v=1) が明るく、奥 (canvas の上・v=0) は溶ける
  g.globalCompositeOperation = 'destination-in';
  const gy = g.createLinearGradient(0, 0, 0, h);
  gy.addColorStop(0, 'rgba(0,0,0,0)');
  gy.addColorStop(0.35, 'rgba(0,0,0,0.9)');
  gy.addColorStop(1, 'rgba(0,0,0,0.95)');
  g.fillStyle = gy; g.fillRect(0, 0, w, h);
});
const kingDashMark = new THREE.Mesh(
  new THREE.PlaneGeometry(2.6, 1),
  new THREE.MeshBasicMaterial({ map: kingDashTex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
{
  // 手前 (王の足元) を原点に、+Z へ 0〜1 に伸びる面にする (scale.z で長さを取る)
  kingDashTex.flipY = false;
  const g = kingDashMark.geometry;
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
}
kingDashMark.visible = false;
kingDashMark.renderOrder = 2;
kingDashMark.layers.enable(BLOOM_LAYER);
scene.add(kingDashMark);

// I71 (2 周目): 将の突進の筋印 — 構えの間に地面に筋を見せる
// (夜の王の踏み込みの筋印と同じ形・筋印の模物は共用。幅は狭い)。
const capDashMark = new THREE.Mesh(
  new THREE.PlaneGeometry(1.9, 1),
  new THREE.MeshBasicMaterial({ map: kingDashTex, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
{
  // 将の足元を手前に、+Z へ 0〜1 に伸びる面にする (scale.z で長さを取る)
  const g = capDashMark.geometry;
  g.rotateX(-Math.PI / 2);
  g.translate(0, 0, 0.5);
}
capDashMark.visible = false;
capDashMark.renderOrder = 2;
capDashMark.layers.enable(BLOOM_LAYER);
scene.add(capDashMark);

// I26: 大きな魔物の地面の範囲の印 — 叩く前に約 1 秒間、地面に出す。
// 外輪 (灯花・固定) = 叩く範囲、内輪 (八重金・縮む) = 叩くまでの時間。
// 印の外か、縮む内輪より外で待ち受ければ避けられる (明滅ではない — ゆるく明るくなる)。
// プールは BRUTE.count 文 (ステージ 2 は 2 体)。構中の魔物 1 体につき draw call +2。
const bruteMarkGeo = new THREE.RingGeometry(0.9, 1.0, 48);
bruteMarkGeo.rotateX(-Math.PI / 2);
const bruteMarks = [];
for (let k = 0; k < BRUTE.count; k++) {
  const outer = new THREE.Mesh(bruteMarkGeo, new THREE.MeshBasicMaterial({
    color: C_TOUKA, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  const inner = new THREE.Mesh(bruteMarkGeo, new THREE.MeshBasicMaterial({
    color: C_YAEKIN, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  outer.renderOrder = 3; inner.renderOrder = 3;
  outer.visible = false; inner.visible = false;
  outer.layers.enable(BLOOM_LAYER); inner.layers.enable(BLOOM_LAYER);
  scene.add(outer); scene.add(inner);
  bruteMarks.push({ outer, inner });
}

// I71 (2 周目): 将の薙ぎ払いの範囲の輪 + 衝撃波の輪 — 構えの間に範囲を広げて見せ、
// 出し / 着地のとき広がって消える (夜の王の kingRing と同じ仕組み)。
const capRing = new THREE.Mesh(
  new THREE.RingGeometry(0.86, 1, 48),
  new THREE.MeshBasicMaterial({ color: C_TOUKA, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
);
capRing.rotation.x = -Math.PI / 2;
capRing.visible = false;
capRing.layers.enable(BLOOM_LAYER);
scene.add(capRing);

// I11 (3 周目): 着地の残光 — 突進の着地点に残る八重金の輪 (広がらない・ゆっくり消える)。
// capRing の geometry の使い回し (draw call は表示中 +1・0.9 秒だけ)。
const capLandGlow = new THREE.Mesh(capRing.geometry,
  new THREE.MeshBasicMaterial({ color: C_YAEKIN, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
capLandGlow.rotation.x = -Math.PI / 2;
capLandGlow.visible = false;
capLandGlow.layers.enable(BLOOM_LAYER);
scene.add(capLandGlow);
let capLandFlash = 0; // 残光の残り時間 (秒・0 = 使っていない)
let capLandX = 0, capLandZ = 0; // 残光の中心

// I29: 黒い火の玉の溜まり — 構えの間に頭に溜まる玉 (大きくして光らせ、放つと消える)。
const kingBallCharge = new THREE.Mesh(
  new THREE.SphereGeometry(0.3, 10, 8),
  new THREE.MeshStandardMaterial({ color: 0x171026, emissive: C_TOUKA,
    emissiveIntensity: 0.6, roughness: 0.55 })
);
kingBallCharge.layers.enable(BLOOM_LAYER);
kingBallCharge.visible = false;
scene.add(kingBallCharge);

// I77 (2 周目): 夜の王を倒した時の演出 — 王の倒れた所から光の柱と光のたまりが
// 立ち上がる (加算合成・BLOOM_LAYER・勝ちのカウントダウンの間だけ出す)。
const winPillar = new THREE.Mesh(
  new THREE.CylinderGeometry(1.5, 2.6, 30, 12, 1, true),
  new THREE.MeshBasicMaterial({ color: C_YAEKIN, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }));
winPillar.renderOrder = 3;
winPillar.visible = false;
winPillar.layers.enable(BLOOM_LAYER);
scene.add(winPillar);
const winGlow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: glowTex, color: C_YAEKIN, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
winGlow.rotation.x = -Math.PI / 2;
winGlow.renderOrder = 2;
winGlow.visible = false;
winGlow.layers.enable(BLOOM_LAYER);
scene.add(winGlow);
let winFxT = -1; // I77: 勝ちの演出のカウント (-1 = していない)
// I28 (3 周目): 勝ちのカウントダウンの立ちのぼり粒 (王の倒れた所に決まった間隔で出す)
let winMoteT = 0, winFxX = 0, winFxZ = 0;

// 夜の王の薙ぎ払いの粒 (I23 の将の粒と同じ枠・少し多め)
function spawnKingSweepFx(x, z) {
  for (let n = 0; n < 22; n++) {
    const a = (n / 22) * Math.PI * 2 + Math.random() * 0.3;
    const sp = 4.2 + Math.random() * 2.0;
    const c = n % 2 === 0 ? _cHitSpark : _cHitSpark2;
    spawnHitFx(x + Math.sin(a) * 1.6, 0.9 + Math.random() * 0.8, z + Math.cos(a) * 1.6,
      Math.sin(a) * sp, 1.2 + Math.random() * 1.4, Math.cos(a) * sp,
      4.5, 0.32 + Math.random() * 0.2, c);
  }
}

// 将の攻撃が剣士に当たった時 (I23): 兵の斬りかかりと同じ枠 (無敵・回避で防げる)
function capHurtPlayer(dmg, ax, az) {
  S.hp -= dmg;
  S.hurtT = 0.5;
  S.hurtAnimT = 0.35; // 傷を受けた時の体のアニメ (I16)
  S.lanternSw = 0.55; // I16 2周目: 提灯が揺れる impulse
  S.touchGlobalCd = 0.4;
  hurtFlash(ax !== undefined ? ax - player.position.x : undefined,
            az !== undefined ? az - player.position.z : undefined); // I109: 将の側から
  sfx('hurt'); // 傷を受けた音 (I18)
  if (S.hp <= 0) { S.hp = 0; S.deathCause = 'player'; gameOver(); }
}

// ---------- 夜の王 (I28) ----------
// 夜の王の攻撃が剣士に当たった時: 将と同じ枠 (無敵・回避で防げる)。
function kingHurtPlayer(dmg, ax, az) {
  S.hp -= dmg;
  S.hurtT = 0.5;
  S.hurtAnimT = 0.35;
  S.lanternSw = 0.55; // I16 2周目: 提灯が揺れる impulse
  S.touchGlobalCd = 0.4;
  hurtFlash(ax !== undefined ? ax - player.position.x : undefined,
            az !== undefined ? az - player.position.z : undefined); // I109: 王 (または玉) の側から
  sfx('hurt');
  if (S.hp <= 0) { S.hp = 0; S.deathCause = 'player'; gameOver(); }
}

// ボス出现の判定 (I28): 目当てに達したら、ステージごとに将か夜の王を出す。
// 将は倒れると次の将が出る (ステージ 2 は 2 体)。夜の王は 1 体だけ。
function maybeSpawnBoss() {
  if (S.stageKills < S.stageGoal) return;
  const def = STAGES[S.stage];
  if (def.king) {
    if (kingIdx < 0) spawnKing();
  } else if (captainIdx < 0 && S.captainsLeft > 0 && capPendingT <= 0) {
    beginCapPending(); // I11 (4 周目): 予知を挟んでから将出现
  }
}

// 夜の王の出现 (I28): 城の門 (北・-z) から出てきて剣士へ歩く。
// phase は 'boss' になる (RULES)。体力の帯は画面の上に出す。
function spawnKing() {
  let idx = -1;
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] === 2) { idx = i; break; }
  }
  if (idx < 0) return;
  const a = Math.PI + (Math.random() - 0.5) * 0.12; // 城の門の方向 (-z)
  const r = 46;
  initEnemy(idx, Math.sin(a) * r, Math.cos(a) * r, 0); // 王は兵 (弓ではない)
  enemies.target[idx] = 0; // 王は剣士だけを追う
  kingIdx = idx;
  kingHp = KING.hp;
  kingPhase = 0; kingT = 0; kingCd = 1.4; kingHit = false; kingSpin = 0;
  kingRingFlash = -1;
  // I29: 攻撃の型と後半の状態もリセット
  kingAtk = 0; kingWindDur = KING.windup; kingLastAtk = -1;
  kingHalf = 0; kingSummonT = 0; kingDirX = 0; kingDirZ = 0; kingDashHit = false;
  S.kingHalf = 0; // I40 (3 周目): 曲の第二相もリセット (王の生まれつき)
  kingAuraT = 0; // I28 (3 周目): オーラ粒の間隔もリセット
  kingChargeT = 0; kingSpinFxT = 0; // I29 (3 周目): 型の仕上げの間隔もリセット
  kingMarkTint(0); // I29 (3 周目): 型の予知の絵は通常色へ
  enemyMesh.setColorAt(idx, _kingTint);
  enemyMesh.instanceColor.needsUpdate = true;
  if (S.enemyKinds.indexOf('king') < 0) S.enemyKinds.push('king');
  S.phase = 'boss';
  showBanner('夜の王 が 現れた');
  sfx('king'); // 王が出た音 (I28)
  musicSetSong('king'); // I40 2 周目: 夜の王の曲に切り替わる
  startShake(0.12, 0.5);
  startCamFocus(1, 2.6); // I77 (2 周目): 王が出るときカメラが寄る (ART) — I45 2周目: 1.9 → 2.6 (長く重く)
  // I45 (2 周目): 出現を大きく — 城門の光の輪・出来事の灯・立ちのぼる粒 (熱い赤)
  // I45 (3 周目): 反響の灯 (少し後に熱い赤でもう一度) + 城門から巻き上がる粒
  const kx0 = Math.sin(a) * r, kz0 = Math.cos(a) * r;
  spawnFxRing(kx0, kz0, C_TOUKA, 0.8, 8.5, 1.1, 0.55, 0);
  spawnFxRing(kx0, kz0, 0xff5a3c, 0.5, 5.5, 0.85, 0.45, 0.18);
  bigLight(kx0, 3.0, kz0, 0xff8a54, 95, 0.35, 0.35, 1.2);
  bigLightDelayed(1.3, kx0, 3.2, kz0, 0xff5a3c, 95, 0.35, 0.3, 1.1);
  riseMotes(kx0, kz0, 24, 3.0, _cHitSpark, _cHitSpark2);
  spiralMotes(kx0, kz0, 16, 2.8, _cHitSpark, _cKingAura2, 2.6);
}

// 夜の王を倒した (I28): 大きな倒れ方のあと、勝ちの画面へ行く。
function onKingDefeated() {
  victoryT = 2.2; // 倒れ方のアニメと光の柱を見せてから勝ちの画面 (I77: 1.8 → 2.2)
  // I77 (2 周目): 王の倒れた所から光の柱と光のたまりが立ち上がる
  if (kingIdx >= 0) {
    winFxT = 2.2;
    // I28 (3 周目): 粒の位置も覚えておく (カウントダウンのあいだ立ちのぼせる)
    winFxX = enemies.x[kingIdx]; winFxZ = enemies.z[kingIdx]; winMoteT = 0;
    winPillar.position.set(enemies.x[kingIdx], 15 * 0.35, enemies.z[kingIdx]);
    winGlow.position.set(enemies.x[kingIdx], 0.06, enemies.z[kingIdx]);
    winPillar.visible = winGlow.visible = true;
    // I45 (2 周目): 倒れも大きく — 光の輪・出来事の灯・立ちのぼる粒・カメラの引き
    // I45 (3 周目): 反響の灯 (少し後に灯花でもう一度 — 王が溶ける絵) + 巻き上がる粒 +
    //   引きに fov を少し狭める (cinematic — pw とともに滑らか)
    const kx = enemies.x[kingIdx], kz = enemies.z[kingIdx];
    spawnFxRing(kx, kz, C_YAEKIN, 0.8, 9.5, 0.95, 0.55, 0);
    spawnFxRing(kx, kz, C_ROEN, 0.6, 13.0, 1.25, 0.4, 0.2);
    spawnFxRing(kx, kz, C_TOUKA, 0.5, 7.0, 0.8, 0.45, 0.34);
    bigLight(kx, 3.0, kz, C_YAEKIN, 85, 0.35, 0.5, 1.5);
    bigLightDelayed(1.5, kx, 3.4, kz, C_TOUKA, 85, 0.35, 0.3, 1.2);
    riseMotes(kx, kz, 28, 3.4, _cHitSpark2, _cDodge);
    spiralMotes(kx, kz, 16, 3.2, _cHitSpark2, _cDodge, 2.6);
    startCamPull(2.4, 2.6, 2.6);
  }
}

// I29: どの攻撃の型を出すか。後半 (体力半分以下) は型の比率が変わる (型が変わる)。
function kingPickAttack() {
  const r = Math.random();
  let a;
  if (kingHalf) a = r < 0.34 ? 0 : (r < 0.67 ? 1 : 2);
  else a = r < 0.5 ? 0 : (r < 0.8 ? 1 : 2);
  if (a === kingLastAtk) a = (a + 1 + (Math.random() < 0.5 ? 0 : 1)) % 3; // 同じ型が 2 回続かない
  return a;
}

// I29: 兵を呼ぶ (闇の口から)。半分を切った moment と後半の定期的な呼びで使う。
function summonKingMinions(n) {
  let m = 0;
  for (let i = 0; i < ENEMY_CAP && m < n; i++) {
    if (enemies.state[i] !== 2) continue;
    spawnAtMouth(i);
    enemies.alive++;
    m++;
  }
  return m;
}

// I29: 体力が半分を切った moment — 型が変わり、暖色に光り、兵を呼ぶ (RULES「夜の王」)。
// updateEnemies の王のブロックで毎フレーム判定する (傷の受け方を問わず一度だけ)。
// I29 (3 周目): 後半 (体力半分以下) の型の予知の絵は熱い赤になる —
// 範囲の輪 / 踏み込みの筋印 / 玉の溜まりを帯の冠と同じ読み方に (色だけ変える。
// 形・範囲・傷・型は変えない — 遊びはそのまま)。
function kingMarkTint(half) {
  kingRing.material.color.setHex(half ? 0xff5a3c : C_TOUKA);
  kingDashMark.material.color.setHex(half ? 0xff5a3c : 0xffffff);
  kingBallCharge.material.emissive.setHex(half ? 0xff5a3c : C_TOUKA);
}

function kingEnrage() {
  kingHalf = 1;
  S.kingHalf = 1; // I40 (3 周目): 曲の第二相も同じ moment に変わる (夜の王の曲)
  kingMarkTint(1); // I29 (3 周目): 型の予知の絵も熱い赤へ
  kingCd = Math.min(kingCd, 0.5);
  kingSummonT = KING.summonEvery;
  if (kingIdx >= 0 && enemies.state[kingIdx] === 0) {
    enemyMesh.setColorAt(kingIdx, _kingTint2);
    enemyMesh.instanceColor.needsUpdate = true;
    enemies.tinted[kingIdx] = 0;
  }
  showBanner('夜の王 の 眼が 朱に 変わる — 闇の 軍を 呼ぶ');
  sfx('kingroar');
  startShake(0.14, 0.5);
  summonKingMinions(KING.summonOnHalf);
  // I28 (3 周目): 怒りの moment を大きく — 暗い赤の輪 + 灯花の遅れた輪 + 出来事の灯 +
  // 立ちのぼる粒 (すべて既存のプール — 新しい draw call は無い)。バナーと叫びが光になる。
  if (kingIdx >= 0 && enemies.state[kingIdx] === 0) {
    const kx = enemies.x[kingIdx], kz = enemies.z[kingIdx];
    spawnFxRing(kx, kz, 0xff5a3c, 0.6, KING3.enrageRingR, 1.0, 0.5, 0);
    spawnFxRing(kx, kz, C_TOUKA, 0.4, 6.5, 0.8, 0.4, 0.16);
    bigLight(kx, 3.0, kz, 0xff5a3c, 90, 0.35, 0.3, 1.1);
    riseMotes(kx, kz, 22, 3.2, _cHitSpark, _cKingAura2);
  }
}
const _dummy = new THREE.Object3D();
const _eyeDummy = new THREE.Object3D();
// 倒れるアニメ (I27) の回転用 (前転 × 自転をクォータニオンで合成する)
const _dieQ = new THREE.Quaternion();
const _dieYawQ = new THREE.Quaternion();
const _dieAxis = new THREE.Vector3();
const _upY = new THREE.Vector3(0, 1, 0);

// 实例を作る (位置之外的初期化)。spawnEnemy / spawnAtMouth / spawnCaptain から使う。
function initEnemy(i, ex, ez, forceKind, bias) {
  enemies.x[i] = ex;
  enemies.z[i] = ez;
  enemies.speed[i] = ENEMY.speedMin + Math.random() * (ENEMY.speedMax - ENEMY.speedMin);
  enemies.phase[i] = Math.random() * Math.PI * 2;
  enemies.atkCd[i] = 0;
  // 囲みの形: 剣士のまわりに少しspread (体にめり込まない幅)
  enemies.ox[i] = (Math.random() - 0.5) * 6.8;
  enemies.oz[i] = (Math.random() - 0.5) * 6.8;
  enemies.state[i] = 0;
  if (i > enemyHigh) { enemyHigh = i; updateEnemyCounts(); } // I101: 使った实例は描く範囲に含める
  enemies.hp[i] = ENEMY.hp; // I42: 体力は使い回しで引き継がない
  enemies.dieT[i] = 0;
  enemies.flashT[i] = 0;
  enemies.kbX[i] = 0; enemies.kbZ[i] = 0; // 吹き飛ばしは使い回しで引き継がない (I08)
  enemies.hitT[i] = 0; // よろめきも使い回しで引き継がない (I08・3 周目)
  enemies.dieLanded[i] = 0; enemies.dieBig[i] = 0; enemies.dieKing[i] = 0; // 倒れるの効果も使い回しで引き継がない (I27・I76)
  enemies.dieVy2[i] = 0; enemies.dieBounceDone[i] = 0; enemies.dieEmber[i] = 0; // I27 (3 周目): 跳ねと欠片も引き継がない
  // 弓兵 (I20): 一部の兵は弓を持つ。盾兵 (I22) も混ざって生まれる。
  // forceKind があるとそれを使う (将と bench は兵)。bias があると弓兵と盾兵の
  // 割合を変える (I60・後の波は弓兵と盾兵が多い)。
  const kr = Math.random();
  const ar = bias ? bias.arch : ARCH.ratio;
  const sh = bias ? bias.shld : SHLD.ratio;
  const kind = forceKind !== undefined ? forceKind
    : (kr < ar ? 1 : (kr < ar + sh ? 2 : 0));
  enemies.kind[i] = kind;
  enemies.stunT[i] = 0; // ひるみは使い回しで引き継がない (I22)
  enemies.bPhase[i] = 0; enemies.bT[i] = 0; enemies.bCd[i] = 0; enemies.bHit[i] = 0; // I26: 大きな魔物の段階も使い回しで引き継がない
  enemies.shldFlashT[i] = 0; enemies.shldUp[i] = 1; // I70: 盾の光と上げ下げは使い回しで引き継がない
  enemies.shldDust[i] = 0; enemies.shldColS[i] = 0; // I22 (3 周目): 埃の目印と盾の色の状態も引き継がない
  if (kind === 2) {
    enemies.speed[i] *= SHLD.speedScale; // I70: 盾兵は少し遅い (盾を持つ)
    shieldMesh.setColorAt(i, _shieldWhite); // I70: 使い回しの盾の色を白に戻す
  }
  enemies.target[i] = (kind === 1 || kind === 3) ? 0 : (Math.random() < ENEMY.towerRatio ? 1 : 0); // 塔を狙う兵 (I09・大きな魔物は剣士だけを追う I26)
  if (kind === 3) { // 大きな魔物 (I26): 体力が多く、ゆっくり歩く (行列の側も BRUTE.scale)
    enemies.hp[i] = BRUTE.hp;
    enemies.speed[i] = BRUTE.speed * (0.9 + Math.random() * 0.2);
  }
  // 囲みの輪の点 (I12): 实例番号で金角で散らし + 少し random (重ならない分散)
  enemies.mode[i] = 0; enemies.atkT[i] = 0; enemies.tinted[i] = 0;
  enemies.lodAcc[i] = 0; enemies.lodSkip[i] = 0; // I32: 間引きの残りも使い回さない
  enemies.slot[i] = (i * 2.3999632 + Math.random() * 0.9) % (Math.PI * 2);
  enemies.ringR[i] = SIEGE.ringMin + Math.random() * (SIEGE.ringMax - SIEGE.ringMin);
  // I12 (3 周目): 内輪と外輪は逆向きに回る (輪の 2 帯が交差して囲みが生き物に見える) —
  // 内側 (ringMin+ringMax の半分未満) は +1・外側は -1・25% 逆転 (規則的すぎないように)
  enemies.orbit[i] = (enemies.ringR[i] < (SIEGE.ringMin + SIEGE.ringMax) / 2 ? 1 : -1) *
    (Math.random() < 0.25 ? -1 : 1);
  enemies.staggerT[i] = 0; // 順番待ちの残りも使い回さない (I12・3 周目)
  enemies.reCd[i] = 0; // 轮换の待ちも使い回さない (I12・4 周目)
  // I17/I59: 色違い (錆の明度違い 3 種) と歩きの揺れの位相
  // I66: 月の側 (moon の方位 (-60,-40) を正規化) に生まれた兵は明るい錆色が多い —
  // 群れに「月の方で明るい・影の側で暗い」の自然な明度の傾きが出る (ランダムより読みやすい)。
  const vr = Math.random();
  const moonSide = ex * -0.832 + ez * -0.555 > 0;
  enemies.variant[i] = vr < (moonSide ? 0.3 : 0.5) ? 0 : (vr < (moonSide ? 0.92 : 0.78) ? 1 : 2);
  enemySeedAttr.array[i] = enemies.phase[i];
  enemySeedAttr.needsUpdate = true;
  enemyMoveAttr.array[i] = 1; // 生まれたら歩く (I66)
  enemyMoveAttr.needsUpdate = true;
  enemyMesh.setColorAt(i, baseColOf(i, _baseCol)); // 使い回しの兵は色違い (弓兵は紫がかり・盾兵は暖色) に戻す
  hideBow(i); // 弓は行列の書き込みで弓兵だけが持つ (兵は隠す)
  hideNock(i); nockShown[i] = 0; // 掛けた矢も隠す (I20・3 周目)
  hideShield(i); // 盾も盾兵だけが持つ (I22)
}

// 倒れ始め (I27・I76 2 周目): 飛ばされて回るためのパラメータをセットする。
// nx/nz は剣士から遠ざかる向き (吹き飛ばしと同じ向き)。灰と光の粒は着地時に出す。
// power (I76): 倒れの強さ — 強い当たり (4 段目・なぎ払い・光の解放) は高く打ち上げ強く転がる。
function beginDeath(i, nx, nz, power) {
  enemies.state[i] = 1;
  enemies.dieT[i] = 0;
  enemies.alive--;
  const king = i === kingIdx;
  const big = king || i === captainIdx || enemies.kind[i] === 3; // 将と夜の王と大きな魔物は大きな倒れ方 (I27/I28/I26)
  enemies.dieBig[i] = big ? 1 : 0;
  enemies.dieKing[i] = king ? 1 : 0;
  const pw = power || 1;
  if (big) {
    // 将は DIE_BIG の枠のまま。夜の王 (I76) はもっと重く長い —
    // 滞空が遅く・落下が長く・回転も遅い (大きな体がのっぽく転がる)。
    const P = DIE_BIG;
    enemies.dieG[i] = king ? P.g * 0.78 : P.g;
    enemies.dieVy[i] = P.vy * (king ? 0.82 : 1) * (0.9 + Math.random() * 0.2);
    enemies.dieTumbleV[i] = (P.tumbleMin + Math.random() * (P.tumbleMax - P.tumbleMin)) * (king ? 0.8 : 1);
    enemies.dieSpinV[i] = (Math.random() < 0.5 ? -1 : 1) *
      (P.spinMin + Math.random() * (P.spinMax - P.spinMin)) * (king ? 0.75 : 1);
    enemies.dieDur[i] = P.dur * (king ? 1.3 : 1);
    enemies.dieShrink[i] = P.shrink * (king ? 1.2 : 1);
    enemies.dieVy2[i] = 0; // 将と王と大きな魔物は跳ねない (重い落下のまま)
  } else {
    // 兵 (I76): 打ち上げ・前転・自転が power 分だけ強くなる (吹き飛ばしと手応えが合う)。
    // power 1.0 (ふつうの振り) は従来の強さのまま — 強い当たりだけが強くなる。
    const P = DIE;
    const pk = 0.7 + 0.3 * pw; // 1.0 → 1.0・1.35 → 1.105・1.6 → 1.18
    enemies.dieG[i] = P.g;
    enemies.dieVy[i] = P.vy * (0.9 + Math.random() * 0.2) * pk;
    enemies.dieTumbleV[i] = (P.tumbleMin + Math.random() * (P.tumbleMax - P.tumbleMin)) * pk;
    enemies.dieSpinV[i] = (Math.random() < 0.5 ? -1 : 1) *
      (P.spinMin + Math.random() * (P.spinMax - P.spinMin)) * (0.95 + 0.15 * pw);
    enemies.dieDur[i] = P.dur;
    enemies.dieShrink[i] = P.shrink;
    // I27 (3 周目): 二次跳ね — 着地のあとに軽い 1 回跳ねる (強い当たりほど高く)。
    enemies.dieVy2[i] = DIE3.bounceV *
      (1 - DIE3.bounceJit + Math.random() * 2 * DIE3.bounceJit) * (0.8 + 0.2 * pw);
  }
  // 前転の軸: flight 向きに垂直な水平軸 (飛ばされた方向へ転がる)
  let ax = nz, az = -nx;
  const l = Math.hypot(ax, az);
  if (l < 1e-3) { ax = Math.sin(enemies.yaw[i]); az = Math.cos(enemies.yaw[i]); } // 速度が無い時は向きの縦
  else { ax /= l; az /= l; }
  enemies.dieAxX[i] = ax; enemies.dieAxZ[i] = az;
  enemies.dieLanded[i] = 0;
  enemies.dieBounceDone[i] = 0; enemies.dieEmber[i] = 0; // I27 (3 周目): 跳ねと欠片のリセット
  if (!big) sfx('kill', enemies.x[i], enemies.z[i]); // 倒す音 (I31)。将と夜の王は別の音 (capfall / 勝ち) を持つ。
  if (!big) maybeDropOrb(enemies.x[i], enemies.z[i]); // ときどき玉が落ちる (I38・将と夜の王は落ちない)
}

// bias を渡すと、その向き (剣士の正面) の手前 65% を扇形に集め、残りは全方位に散らす。
// 正面寄りにするとカメラに写る兵が増え (点検の目安)、全方位の 35% が囲みの気配を残す。
function spawnEnemy(i, minR, maxR, bias, kind) {
  let a;
  // I101: 正面の扇を広げた (約 ±77°・8 割) — 剣士が動いても前の方向に
  // 兵が残るように (画面上 100 体以上の目安)
  if (bias === undefined) a = Math.random() * Math.PI * 2;
  else a = bias + (Math.random() < 0.8
    ? (Math.random() * 2 - 1) * 1.35
    : (Math.random() * 2 - 1) * Math.PI); // 全方位
  const r = minR + Math.random() * (maxR - minR);
  let ex = player.position.x + Math.sin(a) * r;
  let ez = player.position.z + Math.cos(a) * r;
  // 塔の真中 (台座) に生まれないように外へ押す
  const rr = Math.hypot(ex, ez);
  if (rr < 10) {
    if (rr < 1e-3) { ex = 10; ez = 0; }
    else { ex *= 10 / rr; ez *= 10 / rr; }
  }
  // I101: 家並み (r 57) の内へ — 遠い輪 (20〜46 m) でも家の中に生まれない
  if (rr > 52) { ex *= 52 / rr; ez *= 52 / rr; }
  initEnemy(i, ex, ez, kind);
}

// 闇の口 (門か通りの奥) から生まれる兵 (I11・波のかたまり)
function spawnAtMouth(i) {
  const m = Math.random() < MOUTHS[0].w ? MOUTHS[0] : MOUTHS[1];
  const a = m.a + (Math.random() * 2 - 1) * m.spread;
  const r = m.rMin + Math.random() * (m.rMax - m.rMin);
  let ex = Math.sin(a) * r, ez = Math.cos(a) * r;
  // 剣士のすぐ隣に生まれないよう、近ければ遠ざかる向きへ押し出す
  const dx = ex - player.position.x, dz = ez - player.position.z;
  const d = Math.hypot(dx, dz);
  if (d < 16) {
    if (d < 1e-3) { ex = player.position.x + 16; ez = player.position.z; }
    else { ex = player.position.x + dx / d * 16; ez = player.position.z + dz / d * 16; }
  }
  initEnemy(i, ex, ez);
}

// 次の波 (I11・I60): 門や通りの奥から列ごとにやってくる。
// 波の全体 (size 体) を列 (column 体) に分けて colGap 秒間隔でqueuelから出す —
// 一斉に現れるのではなく「波になってやってくる」を列のかたまりで見せる。
// I11 (3 周目): size は waveSize() (後の波は一段大きい・上限 +28)。
function startWave() {
  waveNo++;
  waveType = (waveNo - 1) % 3; // I11 (4 周目): 波の形を巡る (1 波目はくさび)
  waveQ.left = waveSize();
  waveQ.nextT = 0;
  waveQ.col = 0;
  waveQ.tel = false;
  // I11 (4 周目): 形ごとに名を添える (1 波目の「第 1 波」は従来どおり)
  const form = waveType === 1 ? ' 挟撃' : waveType === 2 ? ' 箭の雨' : '';
  showBanner(`第 ${waveNo} 波${form}`);
  sfx('wave'); // 波の太鼓 (I60)
}

// I11 (3 周目): 闇の口の予知 — 次の列の口から火の粉が少し立ちのぼる。
// 「列が来る」を口の場所で告げる (粒は既存のプールの使い回し・draw call 増えない)。
// I11 (4 周目): 挟撃の波は 2 つの口がともに蠢く・箭の雨は粒が多い・
// 後の波は波の番に合わせて粒が少し増える (6 → 上限 12)。
function mouthTelegraph(q) {
  const pincer = q === waveQ && waveType === 1;
  let n = 6 + Math.min(6, Math.floor(waveNo / 2));
  if (q === waveQ && waveType === 2) n += 2;
  const mouths = pincer ? [0, 1] : [q.col % 2];
  for (const mi of mouths) {
    const m = MOUTHS[mi];
    const r = (m.rMin + m.rMax) / 2;
    riseMotes(Math.sin(m.a) * r, Math.cos(m.a) * r, n, 2.4, _cMouthEmber, _cHitSpark);
  }
}

// 後の波は一段強くなる (I60・2 周目): 波の番が増えると弓兵と盾兵の
// 割合が増える (上限 +14%)。最初の波は従来どおりの割合。
function waveBias() {
  const up = Math.min(0.14, Math.max(0, waveNo - 1) * 0.012);
  const b = { arch: ARCH.ratio + up * 0.6, shld: SHLD.ratio + up * 0.4 };
  // I11 (4 周目): 形の傾け — 箭の雨は弓兵が多く・挟撃は盾兵が多い。
  // くさび (waveType 0) は従来どおりの割合 (1 波目の検査の枠はそのまま)。
  if (waveType === 2) b.arch += 0.10;
  if (waveType === 1) b.shld += 0.08;
  return b;
}

// 列が 1 つ出てくる (I60)。くさびの形 (ファイルに横へ散らし・縦に段を並べる) で、
// 門と通りの奥を交替で使う。剣士のすぐ隣には生まれない (spawnAtMouth と同じ)。
// 出た体数を返す (空き实例がなければ少ない)。q.col で次の列は別の口を使う。
function spawnColumn(q, want) {
  // I11 (4 周目): 挟撃 — 列を 2 つに分けて門と通りの奥が同時に生まれる。
  if (q === waveQ && waveType === 1 && want >= 8) {
    q.col++;
    const half = Math.floor(want / 2);
    return spawnColumnFrom(q, half, 0) + spawnColumnFrom(q, want - half, 1);
  }
  const mi = q.col % 2;
  q.col++;
  return spawnColumnFrom(q, want, mi);
}

// 口 1 つからの列 (I11・4 周度に spawnColumn から分けた)
function spawnColumnFrom(q, want, mi) {
  const m = MOUTHS[mi];
  const bias = waveBias();
  const spd = 1 + Math.min(0.25, Math.max(0, waveNo - 1) * 0.02); // 後の波は少し速く (上限 +25%)
  // I11 (4 周目): 箭の雨は細くて長い列 (横向きに詰めず縦に段を積む)
  const files = (q === waveQ && waveType === 2)
    ? Math.min(4, Math.max(2, Math.round(Math.sqrt(want) * 0.9)))
    : Math.min(7, Math.max(3, Math.round(Math.sqrt(want) * 1.4)));
  let made = 0;
  for (let k = 0; k < want; k++) {
    let idx = -1;
    for (let i = 0; i < ENEMY_CAP; i++) {
      if (enemies.state[i] === 2) { idx = i; break; }
    }
    if (idx < 0) break; // 空き实例がない時は次の列で試す
    const f = k % files, rank = Math.floor(k / files);
    const a = m.a + (f - (files - 1) / 2) * 0.075 + (Math.random() - 0.5) * 0.02;
    const r = Math.min(m.rMax, m.rMin + rank * 1.7 + Math.random() * 0.8);
    let ex = Math.sin(a) * r, ez = Math.cos(a) * r;
    // 剣士のすぐ隣に生まれないよう、近ければ遠ざかる向きへ押し出す
    const dx = ex - player.position.x, dz = ez - player.position.z;
    const d = Math.hypot(dx, dz);
    if (d < 16) {
      if (d < 1e-3) { ex = player.position.x + 16; ez = player.position.z; }
      else { ex = player.position.x + dx / d * 16; ez = player.position.z + dz / d * 16; }
    }
    initEnemy(idx, ex, ez, undefined, bias);
    enemies.speed[idx] *= spd;
    enemies.alive++;
    made++;
  }
  return made;
}

// 波のキューを進める (I60・updateEnemies の終わりで毎フレーム呼ぶ)。
// 将が出ている間は新しい波は来ない (I11 のまま)。護衛の列は将と一緒に出てくる。
function updateWaveQueue(dt) {
  if (!isFighting()) return;
  // I11 (4 周目): 将の予知 — 時間が来なければ将は出ない (予知のあいだも波は従来どおり)。
  if (capPendingT > 0) {
    capPendingT -= dt;
    if (capPendingT <= 0) { capPendingT = 0; spawnCaptain(); return; }
  }
  // 将の護衛 (I60): 将の出現と少し遅れて、同じ口から 1 列出てくる。
  if (escortQ.left > 0) {
    escortQ.nextT -= dt;
    if (escortQ.nextT <= WAVE_TELE && !escortQ.tel) { escortQ.tel = true; mouthTelegraph(escortQ); }
    if (escortQ.nextT <= 0) {
      escortQ.left -= spawnColumn(escortQ, Math.min(WAVE.column, escortQ.left));
      escortQ.nextT = WAVE.colGap;
      escortQ.tel = false;
    }
  }
  if (captainIdx >= 0) return; // 将が出ている間は新しい波は来ない (ステージの締め)
  // I26: ステージ 2 — 波の途中 (2 波目 started か 110 体以上倒した moment)、
  // 闇の口から大きな魔物が 2 体出てくる (1 回だけ)。波は止めない (戦いの中で出る)。
  if (S.stage === 2 && !brutesSpawned && (waveNo >= 2 || S.stageKills >= 110)) {
    brutesSpawned = 1;
    spawnBrutePair();
  }
  if (waveQ.left > 0) {
    waveQ.nextT -= dt;
    // I11 (3 周目): 列が出る前 WAVE_TELE 秒から口が蠢く (列ごとに 1 回)
    if (waveQ.nextT <= WAVE_TELE && !waveQ.tel) { waveQ.tel = true; mouthTelegraph(waveQ); }
    if (waveQ.nextT <= 0) {
      waveQ.left -= spawnColumn(waveQ, Math.min(WAVE.column, waveQ.left));
      waveQ.nextT = waveGap(); // I11 (3 周目): 後の波は列の間隔も少し詰まる
      waveQ.tel = false;
    }
  } else if (enemies.alive < WAVE.minAlive && capPendingT <= 0) {
    startWave(); // 次の波 (I11・将の予知のあいだは新しい波は来ない)
  }
}

// 将の予知 (I11・4 周目): 目当てに達したら、まず「将が来ようとしている」と
// 2 つの口の蠢きで告げ、CAP_PENDING 秒後に将が出る (出現そのものは従来どおり)。
// 2 体目の将 (ステージ 2) も同じ予知を通る。
let capPendingT = 0;
const CAP_PENDING = 1.2;
function beginCapPending() {
  // 注意: 将が倒れたあとも captainIdx はリセットまで >= 0 のままなので、
  // 二重開始の目は capPendingT だけを見る (呼ぶ側で captainIdx < 0 を確かめる)。
  if (capPendingT > 0) return;
  capPendingT = CAP_PENDING;
  showBanner('将が 来ようとしている...');
  sfx('wave'); // 将の太鼓 (波と同じ音 — 「大軍の締め」の告げ)
  for (const m of MOUTHS) {
    const r = (m.rMin + m.rMax) / 2;
    riseMotes(Math.sin(m.a) * r, Math.cos(m.a) * r, 8, 2.6, _cMouthEmber, _cHitSpark);
  }
}

// 将 (I11): 門から出現。兵より大きく強い。波は将がいる間止まる (ステージの締め)。
// 将の第二相 (I11・3 周目): 体力が半分を切った moment — 角が朱に変わる。
// 体が熱い赤になり (夜の王の後半と同じ読み方)、速く動き、攻撃の間隔が縮む。
// 表示・音・揺れで告げる (遊びは止めない — 戦いが少し激しくなるだけ)。
function capEnrage() {
  capEnraged = 1;
  if (captainIdx >= 0) {
    enemyMesh.setColorAt(captainIdx, _capTint2);
    enemyMesh.instanceColor.needsUpdate = true;
    enemies.tinted[captainIdx] = 0;
    riseMotes(enemies.x[captainIdx], enemies.z[captainIdx], 10, 2.4, _cHitSpark, _cMouthEmber);
  }
  capBar.userData.fill.material.color.set(0xff5030); // I11 (3 周目): 帯も朱に (第二相の目印)
  showBanner('将 「鬼角」 の 角が 朱に 変わる');
  sfx('caproar');
  startShake(0.1, 0.45);
}

function spawnCaptain() {
  let idx = -1;
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] === 2) { idx = i; break; }
  }
  if (idx < 0) return;
  const a = MOUTHS[0].a + (Math.random() - 0.5) * 0.12;
  const r = 38;
  initEnemy(idx, Math.sin(a) * r, Math.cos(a) * r, 0); // 将は兵 (弓ではない)
  enemies.target[idx] = 0; // 将は剣士だけを追う
  captainIdx = idx;
  capHp = CAP.hp; capPhase = 0; capT = 0;
  capAtk = 0; capCd = 1.0; capHit = false; capSpin = 0; // I23: 攻撃の状態もリセット
  capGhostHp = 1; capGhostHold = 0; capLastHp = -1; // I71: 幽霊帯もリセット
  capRingFlash = 0; capDustAcc = 0; // I71: 衝撃波の輪と土埃もリセット
  capLandFlash = 0; // I11 (3 周目): 着地の残光もリセット
  capEnraged = 0; // I11 (3 周目): 第二相もリセット
  capBar.userData.fill.material.color.set(C_TOUKA); // I11 (3 周目): 帯は灯花のまま
  enemyMesh.setColorAt(idx, _capTint);
  enemyMesh.instanceColor.needsUpdate = true;
  if (S.enemyKinds.indexOf('captain') < 0) S.enemyKinds.push('captain');
  showBanner('将 「鬼角」 が 現れた'); // I71 (2 周目): 名乗り — 将が名を乗せる
  showCapCard(); // I11 (3 周目): 名乗りカード — 大きな名札 (表示と音は I71 のまま+)
  sfx('captain'); // 将が出た音 (I18)
  startShake(0.1, 0.45); // 将の出現は少し地面が揺れる (I60・2 周目)
  startCamFocus(0, 2.2); // I77 (2 周目): 将が出るときカメラが寄る (ART) — I45 2周目: 1.5 → 2.2 (長くはっきり)
  // I45 (2 周目): 出現を大きく — 門の光の輪・出来事の灯・立ちのぼる粒
  // I45 (3 周目): 反響の灯 (少し後に灯花でもう一度) + 闇の口から巻き上がる粒
  const cx0 = Math.sin(a) * r, cz0 = Math.cos(a) * r;
  spawnFxRing(cx0, cz0, C_YAEKIN, 0.7, 6.5, 0.9, 0.55, 0);
  spawnFxRing(cx0, cz0, C_TOUKA, 0.5, 4.2, 0.75, 0.4, 0.16);
  bigLight(cx0, 2.6, cz0, C_YAEKIN, 75, 0.3, 0.25, 0.9);
  bigLightDelayed(1.0, cx0, 2.4, cz0, C_TOUKA, 75, 0.3, 0.25, 0.9);
  riseMotes(cx0, cz0, 16, 2.2, _cHitSpark2, _cHitSpark);
  spiralMotes(cx0, cz0, 10, 2.0, _cHitSpark2, _cHitSpark, 2.2);
  // 将は護衛を従えて出る (I60・2 周目): 少し遅れて同じ口から 1 列 (escort 体)。
  escortQ.left = WAVE.escort;
  escortQ.nextT = 0.9;
  escortQ.col = 0;
  escortQ.tel = false; // I11 (3 周目): 護衛の列の予知もリセット
}

// 大きな魔物 1 体 (I26): 闇の口から生まれる。兵より大きく (BRUTE.scale)、
// 体力が多く、剣士だけを追う。出現は将と同じ枠 (表示・音・揺れ・光の輪・粒)。
function spawnBrute(idx) {
  const a = MOUTHS[0].a + (Math.random() - 0.5) * 0.12;
  const r = 38;
  initEnemy(idx, Math.sin(a) * r, Math.cos(a) * r, 3); // 大きな魔物 (kind 3・色は baseColOf が錆赤に)
  enemies.alive++;
  enemies.bCd[idx] = 1.5 + Math.random(); // 最初の一叩きまでの少しの猶予 (I26)
  const bx = Math.sin(a) * r, bz = Math.cos(a) * r;
  // 出現を大きく告げる (将と同じ枠: 光の輪・出来事の灯・立ちのぼる粒・揺れ)
  spawnFxRing(bx, bz, C_TOUKA, 0.7, 6.5, 0.9, 0.55, 0);
  spawnFxRing(bx, bz, 0xff5030, 0.5, 4.2, 0.75, 0.4, 0.16);
  bigLight(bx, 2.6, bz, 0xff5030, 80, 0.3, 0.3, 1.0);
  riseMotes(bx, bz, 16, 2.2, _cHitSpark2, _cHitSpark);
}

// 大きな魔物の出現 (I26): ステージ 2 の波の途中で BRUTE.count 体。
// enemyKinds に 'brute' を足し、表示・音・揺れで告げる。
function spawnBrutePair() {
  let n = 0;
  for (let i = 0; i < ENEMY_CAP && n < BRUTE.count; i++) {
    if (enemies.state[i] !== 2) continue;
    spawnBrute(i);
    n++;
  }
  if (n === 0) return;
  if (S.enemyKinds.indexOf('brute') < 0) S.enemyKinds.push('brute');
  showBanner('大きな 魔物が 現れた');
  sfx('bruteroar');
  startShake(0.12, 0.5);
}
function resetEnemies(n) {
  enemies.alive = 0;
  for (let i = 0; i < ENEMY_CAP; i++) {
    // I101: 輪を遠くへ (20〜46 m) — 遠い兵が画面の奥まで広がり、
    // 剣士が動いたあとも画面上に 100 体以上残る (家並みの内へ clamp 付き)
    // I148: 手前を少し詰めた (16〜40 m) — 囲みが形になるのが 2 秒ほど早く、
    // 点検の 5 秒のあいだにも剣士のまわりに均等な囲みが残る (camYaw の直しと合わせて)
    if (i < n) { spawnEnemy(i, 16, 40, player.rotation.y); enemies.alive++; }
    else { enemies.state[i] = 2; hideInstance(i); }
  }
  enemyHigh = n - 1;
  updateEnemyCounts();
}
resetEnemies(ENEMY.start);

function hideInstance(i) {
  _dummy.position.set(0, -50, 0); _dummy.rotation.set(0, 0, 0); _dummy.scale.set(0.0001, 0.0001, 0.0001);
  _dummy.updateMatrix();
  enemyMesh.setMatrixAt(i, _dummy.matrix);
  enemyEyeMesh.setMatrixAt(i, _dummy.matrix);
  bowMesh.setMatrixAt(i, _dummy.matrix);
  shieldMesh.setMatrixAt(i, _dummy.matrix); // 盾も隠す (I22)
  enemyMoveAttr.array[i] = 0; // 隠れた兵は歩かない (I66)
}
for (let i = ENEMY.start; i < ENEMY_CAP; i++) hideInstance(i);

// ---------- 大軍の影 (I10: 剣士の近くの兵だけ地面に影を落とす) ----------
// 月の平行光の影 (全兵・既存) の上に、近くの兵の足元の影を 1 つの InstancedMesh で足す。
// 影を落とす数は重さと相談して決める。
// I32: 影を絞る — 剣士から 22 m 以内 (月の平行光の影はそのまま。
// 丸い影は接地感の仕上げなので数を絞っても形は崩れない)。
// I10 3 周目: (1) 影の向きを月の平行光の地面方向へ揃えて伸ばす (「落ちた影」の形)
// (2) 境界 (外側 4 m) を smoothstep で 0 へ縮める (ポンと現れない)
// (3) 倒れる兵の影は体と一緒に縮む (4) 将と夜の王は大きい影 (5) 48 → 64 体。
// I10 4 周目: 64 → 96 体・半径 22 → 26 m (群れ全体が地面に接地する)・
// 種類ごとの大きさ (弓兵 0.9・盾兵 1.12) + 兵ごとの揺らめき (±8%)。
const SHADOW_MAX = 96;
const SHADOW_R = 26; // 剣士からこの距離の兵だけを影に使う (近くの兵だけ)
const SHADOW_FADE = 5;    // I10 4 周目: 境界の外側この距離で smoothstep 0 へ縮める (3 周目 4)
const SHADOW_OFF = 0.3;   // I10 3 周目: 月の地面方向へずらす (足元の丸ではなく落ちた影)
const SHADOW_STRETCH = 1.32; // I10 3 周目: 月の方向へ伸ばす
const SHADOW_PERP = 0.94;    // I10 3 周目: 月の方向に垂直は少し詰める
const SHADOW_BIG = 1.9;      // I10 3 周目: 将と夜の王の影 (体のおよそ 2.4/3.4 倍の少し控えめ)
// I10 3 周目: 月の平行光の地面方向 (moon (-60,80,-40) → 影は +x/+z 側へ)
const _shDir = new THREE.Vector2(-moon.position.x, -moon.position.z).normalize();
const SHADOW_ANG = Math.atan2(_shDir.x, _shDir.y); // rotation.y で影の長軸をこの向きへ
const blobTex = makeCanvas(64, 64, (g, w, h) => {
  const grad = g.createRadialGradient(w / 2, h / 2, 2, w / 2, h / 2, w / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0.85)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.4)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const shadowGeo = new THREE.CircleGeometry(0.62, 10);
shadowGeo.rotateX(-Math.PI / 2);
const shadowMesh = new THREE.InstancedMesh(shadowGeo,
  // I37 3周目: 影の濃さを見直す — 0.55 → 0.47 (影が黒く沈めすぎない・夜の青みは残る)
  new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, opacity: 0.47, depthWrite: false }),
  SHADOW_MAX);
shadowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
shadowMesh.renderOrder = 1; // 光のたまり (renderOrder 2) の下に描く
shadowMesh.frustumCulled = false;
scene.add(shadowMesh);
const _shadowIdx = new Int32Array(SHADOW_MAX);
function updateShadows() {
  const px = player.position.x, pz = player.position.z;
  const maxD2 = SHADOW_R * SHADOW_R;
  let n = 0;
  for (let i = 0; i < ENEMY_CAP && n < SHADOW_MAX; i++) {
    const st = enemies.state[i];
    // I10 3 周目: 倒れている途中 (state 1) の兵も影に含む — 影は体と一緒に縮む
    if (st !== 0 && st !== 1) continue;
    const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
    if (dx * dx + dz * dz > maxD2) continue;
    _shadowIdx[n++] = i;
  }
  for (let s = 0; s < SHADOW_MAX; s++) {
    if (s < n) {
      const i = _shadowIdx[s];
      const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
      const d = Math.sqrt(dx * dx + dz * dz);
      // I10 3 周目: 境界の外側 SHADOW_FADE で smoothstep 0 へ縮める (ポンと現れない)
      let k = 1;
      const fe = (d - (SHADOW_R - SHADOW_FADE)) / SHADOW_FADE;
      if (fe > 0) { const c = Math.min(1, fe); k = 1 - c * c * (3 - 2 * c); }
      // I10 3 周目: 倒れる兵の影は体と一緒に縮む (dieT/dieDur)
      if (enemies.state[i] === 1) k *= Math.max(0, 1 - enemies.dieT[i] / enemies.dieDur[i]);
      // I10 3 周目: 将と夜の王と大きな魔物は大きい影 (I26)
      if (i === captainIdx || i === kingIdx || enemies.kind[i] === 3) k *= SHADOW_BIG;
      // I10 4 周目: 種類の大きさ (弓兵は小さく・盾兵は広く) + 兵ごとの揺らめき
      // (両軸に同じ数を掛けても影の伸びの比 (STRETCH/PERP) はそのまま)
      let kk = 1;
      if (enemies.kind[i] === 1) kk = 0.9;
      else if (enemies.kind[i] === 2) kk = 1.12;
      k *= kk * (0.92 + ((Math.imul(i, 2654435761) >>> 0) % 1000) / 1000 * 0.16);
      // I10 3 周目: 月の地面方向へずらし・その方向へ伸ばす (rotation.y = SHADOW_ANG)
      _dummy.position.set(enemies.x[i] + _shDir.x * SHADOW_OFF, 0.02, enemies.z[i] + _shDir.y * SHADOW_OFF);
      _dummy.rotation.set(0, SHADOW_ANG, 0);
      _dummy.scale.set(SHADOW_PERP * k, 1, SHADOW_STRETCH * k);
    } else {
      _dummy.position.set(0, -50, 0);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.set(0.0001, 0.0001, 0.0001);
    }
    _dummy.updateMatrix();
    shadowMesh.setMatrixAt(s, _dummy.matrix);
  }
  shadowMesh.instanceMatrix.needsUpdate = true;
}

// ---------- ゲーム状態 ----------
const S = {
  phase: 'title', // title | intro | play | boss | stageClear | gameOver | victory | paused (I28・I35・I41)
  pausedFrom: 'play', // 一時停止の前の phase ('play' | 'boss' | 'intro'・I41)
  pausedSel: 0,       // 一時停止 menu の選択 (0=つづける 1=タイトルにもどる・I41)
  introT: 0,       // 始まりの表示の残り時間 (実時間で数える・I35)
  stage: 1,
  hp: PLAYER.hpMax,
  towerHp: TOWER.hpMax,
  kills: 0, stageKills: 0, stageGoal: 200,
  captainsLeft: 0,          // 残りの将の数 (I11)
  enemyKinds: ['soldier', 'archer', 'shield'], // このステージに出た敵の種類 (I11・弓兵 I20・盾兵 I22)
  combo: 0, comboT: 0, maxCombo: 0,
  swordGlow: 0, // 剣の光の強さ (0〜1・倒した数に合わせて上がる)
  weapon: 'sword', // 今の武器 (I18: 通しの倒した数で育つ 'sword' | 'greatsword' | 'spear' | 'scythe')
  timeSec: 0,
  totalSec: 0, // I39 (3 周目): 通しの遊び時間 (timeSec はステージごとに 0 にもどる)
  kingHalf: 0, // I40 (3 周目): 夜の王の体力が半分以下か (曲の第二相用 — kingEnrage とリセットで同期)
  invincible: false,
  atk: { stage: 0, t: -1, dur: 0, queued: false, heavyQueued: false, hitDone: false }, // 4 段の連続斬りの状態
  heavy: { phase: 0, t: 0, hitDone: false }, // 強攻撃 (I14): 0=無し 1=構え 2=なぎ払い
  special: 0,        // 必殺のゲージ (0〜1・当てた数で満ちる・I15)
  sp: { phase: 0, t: 0 }, // 必殺 (I15): 0=無し 1=構え 2=解放
  chainT: 0,      // 連続斬りの窓 (振り終えてからの猶予)
  chainBonus: 0,  // I03: 当たった振りによって延びる窓の猶予 (窓を開く時に使い切る)
  velX: 0, velZ: 0,   // 移動速度 (滑らかな走り出し・止まり用)
  lungeX: 0, lungeZ: 0, // 前転びの速度 (3・4 段目)
  touchGlobalCd: 0,   // 剣士に触れさせる全局の間隔 (近くの何体かが順に当たる)
  hitstop: 0,         // ヒットストップの残り時間 (I08・強い当たりでほんの一瞬止める)
  shakeT: 0, shakeDur: 1, shakeAmp: 0, // 画面揺れ (I08・小さく短く)
  shakePh: 0,         // I83 (2 周目): 揺れの振動の位相 (回ごとに違う) — 白色ノイズ → 振動
  camKickX: 0, camKickZ: 0, // I34 (3 周目): 向きのついた揺れ (一番近い敵へ少し押す・指数的に減衰)
  hurtT: 0,           // 傷を受けた後の無敵の残り時間 (I09・0.5 秒)
  hurtAnimT: 0,       // 傷を受けた時の体のアニメの残り時間 (I16・0.35 秒)
  lanternSw: 0,       // 腰の提灯の振りの impulse (I16 2周目・指数的に減衰)
  dodgeT: 0, dodgeCd: 0,   // 回避の残り時間と再使用までの時間 (I13)
  dodgeX: 0, dodgeZ: 0, dodgeGhostAcc: 0, // 回避の向きと残像の間隔Acc
  dodgeTrailAcc: 0, // I62: 道しるしの光の粒の間隔Acc
  towerHitT: 0,       // 塔が傷つけられた時の炎の光の残り時間 (I09)
  towerDim: 1,        // I09 (4 周目): 塔の炎と灯が体力に合わせて暗くなる倍率 (1 = 満ち)
  towerWarned: false, // I09 (4 周目): 「塔が攻められている」の知らせを出したか (1 回だけ)
  towerHealT: 0,      // 灯の玉が帰った時の炎の光の残り時間 (I39 3 周目・傷の赤い枠と分ける)
  healFlashT: 0,      // 回復の玉を拾った後の剣士の帯の光の残り時間 (I39 3 周目)
  deathCause: '',     // 'player' | 'tower' (負けの画面の理由)
  camYaw: 0, // 剣士 (南・-z 方面を向く) の真後ろ (+z 側) から撮る
  walkT: 0,
};
const keys = new Set();

// ---------- 入力 ----------
window.addEventListener('keydown', (e) => {
  ensureAudio(); // 最初のクリックか Enter で音を始める (ART「音」)
  if (e.code === 'KeyM') { toggleMute(); return; } // 音を消す / 戻す (I31・どの画面でも)
  // あそびかた (I44・2 周目): 開いている時はとじる操作だけ受け取る (遊びの入りは届けない)
  if (helpOpen) {
    if (e.code === 'Escape' || e.code === 'Enter' || e.code === 'KeyH') {
      e.preventDefault(); closeHelp();
    }
    return;
  }
  if (e.code === 'KeyH' && S.phase === 'title') { openHelp(); return; } // タイトルであそびかたを開く (I44)
  // タイトルの menu (I36 3 周目): W/S か ↑/↓ で えらぶ・Enter で きめる。
  //   既定の選びは「はじめる」 — Enter ですぐ始める (今の動きのまま残す)。
  if (S.phase === 'title') {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { e.preventDefault(); setTitleSel(titleSel - 1); return; }
    if (e.code === 'KeyS' || e.code === 'ArrowDown') { e.preventDefault(); setTitleSel(titleSel + 1); return; }
    if (e.code === 'Enter') { e.preventDefault(); runTitleSel(); return; }
  }
  if (e.code === 'Escape') { // 一時停止 (I41): 止める / つづける
    if (S.phase === 'paused') resumeGame();
    else pauseGame();
    return;
  }
  if (S.phase === 'paused') {
    // I41: 一時停止の menu の操作だけ受け取る (遊びの入りは止める)
    if (e.code === 'KeyW' || e.code === 'ArrowUp') { e.preventDefault(); setPauseSel(0); }
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') { e.preventDefault(); setPauseSel(1); }
    else if (e.code === 'Enter' || e.code === 'Space') { e.preventDefault(); choosePause(); }
    return;
  }
  if (e.code === 'Enter') {
    if (S.phase === 'title' || S.phase === 'gameOver' || S.phase === 'victory') startGame();
    else if (S.phase === 'intro') endIntro(); // 始まりの表示を飛ばしてはじめる (I35)
    else if (S.phase === 'stageClear') nextStage(); // 次のステージへ (I28)
    return;
  }
  // 他のキーでも intro を飛ばせる (キーは遊びに残す・I35)
  if (S.phase === 'intro') endIntro();
  keys.add(e.code);
  if (isFighting()) {
    if (e.code === 'KeyJ') tryAttack();
    else if (e.code === 'KeyK') tryHeavy(); // 強攻撃 (I14)
    else if (e.code === 'KeyL') trySpecial(); // 必殺 (I15)
    else if (e.code === 'Space') { e.preventDefault(); tryDodge(); } // 回避 (I13)
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('mousedown', (e) => {
  ensureAudio(); // 最初のクリックで音を始める (ART「音」)
  // あそびかた (I44・2 周目): 開いていればクリックでとじる。「あそびかた」ボタンは始めない。
  if (helpOpen) { closeHelp(); return; }
  if (e.target && e.target.closest && e.target.closest('#helpBtn') && S.phase === 'title') {
    openHelp(); return;
  }
  if (e.button === 2) { // 右クリック: 強攻撃 (I14)
    if (isFighting()) tryHeavy();
    return;
  }
  if (e.button !== 0) return;
  // タイトルの menu (I36 3 周目): menu の項目のクリックは項目を実行 (始めない)。
  //   ほかの所のクリックはすぐ始める — 今の動きのまま残す。
  if (S.phase === 'title') {
    const t = e.target && e.target.closest ? e.target.closest('.titleOpt') : null;
    if (t) {
      const i = titleOpts.indexOf(t);
      if (i >= 0) { setTitleSel(i); runTitleSel(); }
      return;
    }
    startGame(); return;
  }
  if (S.phase === 'gameOver' || S.phase === 'victory') { startGame(); return; }
  if (S.phase === 'intro') { endIntro(); return; } // クリックでも飛ばせる (I35)
  if (S.phase === 'stageClear') { nextStage(); return; } // 次のステージへ (I28)
  if (isFighting()) tryAttack();
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

function startGame() {
  closeHelp(); // あそびかたを開いたまま始めない (I44・念のため)
  // 最初から (I28): 通しの倒した数と武器をリセットしてステージ 1 へ
  S.kills = 0;
  S.maxCombo = 0;
  S.weapon = 'sword';
  setWeaponModel('sword');
  S.swordGlow = 0;
  S.totalSec = 0; // I39 (3 周目): 通しの時間もリセット (結果の画面は通しの時間を出す)
  beginStage(1);
}

// 次のステージへ (I28): 通しの倒した数と武器の育ちは引き継ぐ。
function nextStage() {
  beginStage(S.stage + 1);
}

// ステージの始め (I28): 体力と塔は各ステージの始めに回復する。
// 将と夜の王の状態もリセットして、目当ての数からやり直す。
function beginStage(n) {
  const def = STAGES[n];
  S.stage = n;
  S.stageGoal = def.goal;
  S.stageKills = 0;
  S.captainsLeft = def.captains; // 倒さなければならない将の数 (I28)
  S.phase = 'intro';
  S.introT = INTRO.dur;
  S.hp = PLAYER.hpMax;
  S.towerHp = TOWER.hpMax;
  S.combo = 0; S.comboT = 0;
  S.timeSec = 0;
  S.atk = { stage: 0, t: -1, dur: 0, queued: false, heavyQueued: false, hitDone: false };
  S.heavy.phase = 0; S.heavy.t = 0; S.heavy.hitDone = false; // 強攻撃 (I14)
  S.special = 0; S.sp.phase = 0; S.sp.t = 0; // 必殺 (I15)
  resetFlash();
  spFxT = -1;
  spRing.visible = spRing2.visible = spPillar.visible = false;
  spChargeRing.visible = spChargeRing2.visible = spPillar2.visible = false; // I15 (3 周目)
  spChargeRing.material.opacity = spChargeRing2.material.opacity = spPillar2.material.opacity = 0;
  spGlowT = -1; // I64: 光の残光もリセット
  spGlow.visible = false;
  spGlow.material.opacity = 0;
  spMoteAcc = 0;
  hvFxT = -1; // なぎ払いの衝撃波の輪もリセット (I63)
  hvRing.visible = false;
  hvRing.material.opacity = 0;
  playerParts.armR.rotation.set(0, 0, 0);
  playerParts.armL.rotation.set(0, 0, 0.18); // 左腕もリセット (I16)
  playerParts.torso.rotation.set(0, 0, 0);   // 胴の姿勢もリセット (I16)
  playerParts.torso.position.y = TORSO_Y;
  playerParts.scarfTail.rotation.set(0, 0, 0);
  playerParts.scarfTail2.rotation.set(0, 0, 0); // I16 2周目
  playerParts.lanternPivot.rotation.set(0, 0, 0); // I16 2周目
  playerParts.legL.rotation.z = 0; playerParts.legR.rotation.z = 0; // I16 2周目
  playerParts.footL.rotation.x = 0; playerParts.footR.rotation.x = 0; // I16 2周目
  S.lanternSw = 0; // I16 2周目
  S.hurtAnimT = 0; // 傷のアニメ (I16)
  S.chainT = 0; S.chainBonus = 0; S.velX = 0; S.velZ = 0; S.lungeX = 0; S.lungeZ = 0;
  S.touchGlobalCd = 0;
  S.hitstop = 0; // I08: ヒットストップと画面揺れは始めにリセット
  S.shakeT = 0; S.shakeAmp = 0;
  S.camKickX = 0; S.camKickZ = 0; // I34 (3 周目): 向きのついた揺れもリセット
  _camLeadX = 0; _camLeadZ = 0; _camRoll = 0; // I34: 見送り点と roll もリセット
  S.hurtT = 0; S.towerHitT = 0; S.deathCause = ''; // I09
  S.towerDim = 1; S.towerWarned = false; // I09 (4 周目): 塔の暗さと知らせもリセット
  S.towerHealT = 0; S.healFlashT = 0; // I39 (3 周目): 回復の光もリセット
  playerParts.armorMat.emissiveIntensity = 0; // 傷の赤い光もリセット (I16)
  S.dodgeT = 0; S.dodgeCd = 0; S.dodgeGhostAcc = 0; S.dodgeTrailAcc = 0; // I13・I62
  resetGhosts();
  // 将と波のリセット (I11)
  captainIdx = -1; capHp = 0; capPhase = 0; capT = 0;
  capPendingT = 0; waveType = 0; // I11 (4 周目): 将の予知と波の形もリセット
  capAtk = 0; capCd = 0; capHit = false; capSpin = 0; capDirX = 0; capDirZ = 0; // I23
  capGhostHp = 0; capGhostHold = 0; capLastHp = -1; // I71: 幽霊帯もリセット
  capRingFlash = 0; capDustAcc = 0; // I71: 衝撃波の輪と土埃もリセット
  capLandFlash = 0; capLandGlow.visible = false; capLandGlow.material.opacity = 0; // I11 (3 周目)
  capEnraged = 0; // I11 (3 周目): 第二相もリセット
  capBar.userData.fill.material.color.set(C_TOUKA); // I11 (3 周目): 帯は灯花のまま
  capDashMark.visible = false; capDashMark.material.opacity = 0; // I71
  capRing.visible = false; capRing.material.opacity = 0; // I71
  capCrest.visible = false;
  siegeT = 0; // 攻撃キューのリセット (I12)
  // 波のキューと波の番のリセット (I60)
  waveQ.left = 0; waveQ.nextT = 0; waveQ.col = 0;
  escortQ.left = 0; escortQ.nextT = 0; escortQ.col = 0;
  waveQ.tel = false; escortQ.tel = false; // I11 (3 周目): 予知の目印もリセット
  waveNo = 0;
  brutesSpawned = 0; // I26: 大きな魔物も Stage の始めにリセット (波の途中でまた出る)
  capBar.visible = false;
  // 夜の王のリセット (I28・I29)
  kingIdx = -1; kingHp = 0; kingPhase = 0; kingT = 0;
  kingCd = 0; kingHit = false; kingSpin = 0; kingRingFlash = -1;
  kingAtk = 0; kingWindDur = KING.windup; kingLastAtk = -1;
  kingHalf = 0; kingSummonT = 0; kingDirX = 0; kingDirZ = 0; kingDashHit = false;
  S.kingHalf = 0; // I40 (3 周目): 曲の第二相もリセット (ステージの始め)
  kingAuraT = 0; // I28 (3 周目): オーラ粒の間隔もリセット
  kingChargeT = 0; kingSpinFxT = 0; // I29 (3 周目): 型の仕上げの間隔もリセット
  scTrailT = 0; // I30 (3 周目): 振りに炎の帯の粒の間隔もリセット
  kingMarkTint(0); // I29 (3 周目): 型の予知の絵は通常色へ
  kingCrown.visible = false; kingOrb.visible = false; kingRing.visible = false;
  kingDashMark.visible = false; kingBallCharge.visible = false;
  for (let i = 0; i < KBALL.cap; i++) { kballs.on[i] = 0; hideKball(i); }
  kballMesh.instanceMatrix.needsUpdate = true;
  kballNext = 0;
  victoryT = -1;
  bossBarEl.classList.add('hidden');
  // I77 (2 周目): 幽霊帯・カメラの寄り・勝ちの演出もリセット
  kingGhostHp = -1; kingGhostHold = 0; kingPrevPct = -1;
  bossGhostEl.style.width = '100%';
  bossTrackEl.classList.remove('half');
  bossBarEl.classList.remove('half'); // I28 (3 周目): 冠の飾りもリセット
  stopCamFocus();
  winFxT = -1;
  winMoteT = 0; // I28 (3 周目): 勝ちの粒もリセット
  winPillar.visible = winGlow.visible = false;
  winPillar.material.opacity = 0;
  winGlow.material.opacity = 0;
  S.enemyKinds = ['soldier', 'archer', 'shield']; // 弓兵と盾兵は最初から混ざって生まれる (I20・I22)
  bannerEl.style.opacity = '0';
  hideCapCard(); // I11 (3 周目): 名乗りカードも Stage の始めに消す
  document.getElementById('stageclear').classList.add('hidden');
  hurtEl.style.transition = 'none'; hurtEl.style.opacity = '0';
  hurtDirEl.style.transition = 'none'; hurtDirEl.style.opacity = '0'; // I109
  hud.lowhp.classList.remove('on'); // I109: 低い体力の知らせも Stage の始めに消す
  // 武器の育ちのリセット (I18・startGame からの時はもう sword になっている)
  resetWeaponFx();
  resetSlamFx(); // 大剣の叩きつけの衝撃波もリセット (I67)
  resetFxRings(); // 大きな場面の光の輪 (I45・2 周目)
  resetEventLight();
  resetCamPull();
  trailSamples.length = 0;
  // HUD の表示キャッシュのリセット (I19・やり直しで表示が古くならないように)
  hud.lastWeapon = '';
  hud.lastStage = 0;
  hud.ghostHp = -1; hud.ghostTower = -1; hud.ghostHold = 0; hud.lastCombo = 0;
  hud.lastHpPct = -1; hud.lastTwPct = -1; // I19 (2 周目)
  resetSparks();
  resetHitFx();
  resetOrbs(); // 回復と灯の玉のリセット (I38)
  // 矢のリセット (I20)
  for (let i = 0; i < ARCH.arrowCap; i++) { arrows.on[i] = 0; hideArrow(i); }
  arrowMesh.instanceMatrix.needsUpdate = true;
  arrowNext = 0;
  player.position.set(0, 0, 12);
  player.rotation.y = Math.PI; // 塔から見て南 (大通り) を向く
  // I148: カメラの_yaw を剣士の向きへ戻す — タイトル画面では camYaw がゆっくり
  // 周回しており (9568 行目)、そのまま遊ぶと「タイトルを長く見ていた時ほど
  // 視点=random」になる。兵の出生扇 (player.rotation.y 基準) とカメラの向きが
  // ずれ、群れが画面の横/後ろに寄って「写っている敵」が減っていた (第148回の点検)。
  // 始まりは剣士の真後ろ (+z 側・yaw 0 = 6571 行目の決まり) から撮る —
  // 出生扇 (正面 ±77°) はカメラの正面に入る。
  S.camYaw = 0;
  resetEnemies(ENEMY.start);
  document.getElementById('title').classList.add('hidden');
  document.getElementById('gameover').classList.add('hidden');
  pauseEl.classList.add('hidden'); // I41: 一時停止の画面も片付ける (安全のため)
  S.pausedSel = 0;
  document.getElementById('hud').style.display = 'block';
  showIntro(n, def); // ステージの始まりの表示 (I35・前の showBanner から置き換えた)
  musicSetSong('stage'); // I40 2 周目: ステージの曲 (始まりの表示のあいだも鳴る)
}

// 剣士の部品を立ちの姿勢に戻す (I16・負け/ステージ終わりの画面で
// 傷や回避の姿勢が残らないように)
function resetPlayerPose() {
  playerParts.torso.rotation.set(0, 0, 0);
  playerParts.torso.position.y = TORSO_Y;
  playerParts.armL.rotation.set(0, 0, 0.18);
  playerParts.armR.rotation.set(0, 0, 0);
  playerParts.legL.rotation.x = 0; playerParts.legR.rotation.x = 0;
  playerParts.shinL.rotation.x = 0; playerParts.shinR.rotation.x = 0;
  playerParts.scarfTail.rotation.set(0, 0, 0);
  playerParts.scarfTail2.rotation.set(0, 0, 0); // I16 2周目
  playerParts.lanternPivot.rotation.set(0, 0, 0); // I16 2周目
  playerParts.legL.rotation.z = 0; playerParts.legR.rotation.z = 0; // I16 2周目
  playerParts.footL.rotation.x = 0; playerParts.footR.rotation.x = 0; // I16 2周目
  playerParts.head.rotation.set(0, 0, 0); // I16 3周目
  playerParts.sodeL.rotation.z = 0.5; playerParts.sodeR.rotation.z = -0.5; // I16 3周目
  playerParts.armorMat.emissiveIntensity = 0;
  S.lanternSw = 0; // I16 2周目
}

// ---------- 結果の画面 (I39・2 周目) ----------
// 勝ちと負けを 1 つの showResult にまとめる: 題名 + 全項目 + 評価 + 一番の記録。
// 評価は自分で決めた基準の印 (runScore の式と RATING の段)。
// 一番の記録は localStorage に残す — try/catch で包んである
// (プライベートモード等で失敗しても遊びは壊れない・記録なしで従来どおりの画面)。
const BEST_KEY = 'himorin-tsru-best-v1';
const RATING = [ // 点数が高い順 (しきい値は自分で決めた基準)
  { min: 1600, name: '大灯', stars: 5 },
  { min: 1200, name: '明灯', stars: 4 },
  { min: 800,  name: '灯',   stars: 3 },
  { min: 450,  name: '小火', stars: 2 },
  { min: 0,    name: '火花', stars: 1 },
];
function ratingFor(score) {
  for (const r of RATING) if (score >= r.min) return r;
  return RATING[RATING.length - 1];
}
// 点数 = 倒した数 + コンボ × 5 + 塔の残り体力。勝ちなら 500 と時間の加点を足す
// (時間の加点は勝ちだけ — 負けの点は実力で決める)。
function runScore(won) {
  const towerLeft = Math.max(0, Math.ceil(S.towerHp));
  // I39 (3 周目): 時間の加点は通しの時間 (S.totalSec — timeSec はステージごとの時間)
  const timeBonus = won ? Math.max(0, Math.round((1800 - Math.floor(S.totalSec || 0)) * 0.25)) : 0;
  const score = Math.round(S.kills + S.maxCombo * 5 + towerLeft + (won ? 500 + timeBonus : 0));
  return { score, towerLeft, timeBonus };
}
function loadBest() {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const b = JSON.parse(raw);
    if (!b || typeof b.score !== 'number') return null;
    return b;
  } catch (e) { return null; }
}
function saveBest(b) {
  try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* 失敗しても遊びは壊れない */ }
}
function showResult(won) {
  const { score, towerLeft, timeBonus } = runScore(won);
  const rank = ratingFor(score);
  const stars = '★'.repeat(rank.stars) + '☆'.repeat(5 - rank.stars);
  // I39 (3 周目): 「かかった時間」は通しの時間 (S.totalSec — timeSec は
  // ステージごとに 0 になる)。60 秒以上は分のつき (stageClear と同じ形)。
  const secs = Math.floor(Math.max(0, S.totalSec || 0));
  const mm = Math.floor(secs / 60), ss = secs % 60;
  const weaponName = (WEAPONS[S.weapon] && WEAPONS[S.weapon].name) || S.weapon;
  const stageName = STAGES[S.stage] ? STAGES[S.stage].name : '';
  const goTitleEl = document.getElementById('goTitle');
  goTitleEl.textContent = won ? '勝ち' : '灯は消えた';
  // I39 (3 周目): 勝ちの題名は金のグラデ (タイトルのロゴと同じ灯の系 — 5 色の枠の内)
  if (won) goTitleEl.classList.add('goWin'); else goTitleEl.classList.remove('goWin');
  // 項目 (RULES と今回の項目のすべて)
  const lines = [];
  if (won) lines.push('夜の王を倒した');
  else if (S.deathCause === 'tower') lines.push('灯台の塔が落ちた');
  else if (S.deathCause === 'player') lines.push('剣士が倒れた'); // I109: 負けの理由のはず
  // I09 (4 周目): 塔で負けた時は剣士の残り体力も出す (同時に倒れたかが読める)
  if (!won && S.deathCause === 'tower')
    lines.push(`剣士の残り体力 ${Math.max(0, Math.ceil(S.hp))} / ${PLAYER.hpMax}`);
  lines.push(`ステージ ${S.stage}「${stageName}」に 到達`);
  lines.push(`倒した数 ${S.kills}`);
  lines.push(`一番長いコンボ ${S.maxCombo}`);
  lines.push(`かかった時間 ${mm > 0 ? `${mm} 分 ` : ''}${ss} 秒`);
  lines.push(`最後の武器 ${weaponName}`);
  // 評価の内訳 (点数がどこから来たか分かるように — 2 周目の一段上げ)
  const breakdown = `点数 ${score} = 倒した数 ${S.kills} + コンボ ${S.maxCombo} × 5 + 塔 ${towerLeft}` +
    (won ? ` + 勝ち 500 + 時間 ${timeBonus}` : '');
  // I39 (3 周目): 行ごとの順出し — goRow + animation-delay (hidden から出るときに
  // アニメーションがまた始まる — 再表示でもまた順番に出る。強い明滅はしない)。
  const rowDelay = (i) => (0.15 + i * 0.12).toFixed(2);
  // 塔の残りの帯 (stageClear と同じ灯の系 — 左から右へ満たされる)
  const towerPct = Math.max(0, Math.min(100, (towerLeft / TOWER.hpMax) * 100)).toFixed(1);
  const towerD = 0.15 + lines.length * 0.12;
  const towerRow = `<div class="goRow" style="animation-delay:${rowDelay(lines.length)}s">` +
    `灯台の塔の残り ${towerLeft} / ${TOWER.hpMax}` +
    `<span class="goTowerWrap"><span class="goTowerFill" style="width:${towerPct}%;` +
    `animation-delay:${(towerD + 0.25).toFixed(2)}s"></span></span></div>`;
  // これまでの一番の記録 (localStorage)
  const best = loadBest();
  const rankD = towerD + 0.25, scoreD = rankD + 0.15, bestD = scoreD + 0.15;
  let bestHtml;
  if (!best || score > best.score) {
    bestHtml = `<div class="goNew" style="animation-delay:${bestD.toFixed(2)}s">新たな 記録!</div>`;
    if (best) {
      // I39 (3 周目): 新たな記録の時は前の一番の記録も下に出す
      const bw = (WEAPONS[best.weapon] && WEAPONS[best.weapon].name) || best.weapon || '—';
      bestHtml += `<div class="goBest" style="animation-delay:${(bestD + 0.15).toFixed(2)}s">` +
        `前の記録 — 点数 ${best.score} · 倒した数 ${best.kills} · コンボ ${best.maxCombo} · ${best.timeSec} 秒 · ${bw}</div>`;
    }
    saveBest({ score, kills: S.kills, maxCombo: S.maxCombo, timeSec: secs, won, weapon: S.weapon });
  } else {
    const bw = (WEAPONS[best.weapon] && WEAPONS[best.weapon].name) || best.weapon || '—';
    bestHtml = `<div class="goBest" style="animation-delay:${bestD.toFixed(2)}s">` +
      `一番の記録 — 点数 ${best.score} · 倒した数 ${best.kills} · コンボ ${best.maxCombo} · ${best.timeSec} 秒 · ${bw}</div>`;
  }
  document.getElementById('goStats').innerHTML =
    lines.map((t, i) => `<div class="goRow" style="animation-delay:${rowDelay(i)}s">${t}</div>`).join('') +
    towerRow +
    `<div class="goRank" style="animation-delay:${rankD.toFixed(2)}s">${rank.name} <span class="goStars">${stars}</span></div>` +
    `<div class="goScore" style="animation-delay:${scoreD.toFixed(2)}s">${breakdown}</div>` +
    bestHtml;
  document.getElementById('gameover').classList.remove('hidden');
  document.getElementById('hud').style.display = 'none';
}

function gameOver() {
  S.phase = 'gameOver';
  sfx('lose'); // 負けの音 (I18)
  musicSetSong('lose'); // I40 2 周目: 負けでは曲が変わる
  resetPlayerPose(); // I16
  showResult(false); // 結果の画面 (I39・2 周目)
}

// 夜の王を倒した (I28): 勝ちの画面。RULES「ゲームオーバー画面 (勝ち・負け)」の勝ち側。
function victory() {
  S.phase = 'victory';
  sfx('win'); // 勝ちの音 (I18)
  musicSetSong('win'); // I40 2 周目: 勝ちでは曲が変わる
  resetPlayerPose(); // I16
  kingIdx = -1; // 帯を隠す (倒れた王の体はそのまま)
  winFxT = -1; // I77: 光の柱もここで片付ける (カウントが先に終わっても二重に出ない)
  winPillar.visible = winGlow.visible = false;
  showResult(true); // 結果の画面 (I39・2 周目)
}

// ステージの終わり (I11・将を倒した)。次のステージがあるなら、
// Enter かクリックで次のステージへ進む (I28)。夜の王のステージは勝ちの画面へ行く。
function stageClear() {
  S.phase = 'stageClear';
  sfx('win'); // ステージの終わりの音 (I18)
  musicSetSong('clear'); // I40 2 周目: ステージ終わりの短いジングル
  resetPlayerPose(); // I16
  document.getElementById('scTitle').textContent =
    `ステージ ${S.stage}「${STAGES[S.stage] ? STAGES[S.stage].name : ''}」 終わり`; // 名前付き (I35 2 周目)
  // 3 周目: 行ごとの表示 (倒した数 / かかった時間 / 塔の残り + 帯 / コンボ)。
  // 行は CSS の scIn で順番に現れる (hidden から出るときにまた始まる)。
  const tSec = Math.max(0, S.timeSec);
  const mm = Math.floor(tSec / 60), ss = Math.floor(tSec % 60);
  document.getElementById('scLine1').textContent = `倒した数 ${S.stageKills} 体`;
  document.getElementById('scLine2').textContent =
    `かかった時間 ${mm > 0 ? `${mm} 分 ` : ''}${ss} 秒`;
  document.getElementById('scTowerText').textContent =
    `灯台の塔 の 残り ${Math.max(0, Math.ceil(S.towerHp))} / ${TOWER.hpMax}`;
  document.getElementById('scTowerFill').style.width =
    `${Math.max(0, Math.min(100, (S.towerHp / TOWER.hpMax) * 100))}%`;
  document.getElementById('scLine4').textContent = `一番長いコンボ ${S.maxCombo}`;
  document.getElementById('scStart').textContent = 'Enter か クリックで 次のステージへ';
  document.getElementById('stageclear').classList.remove('hidden');
  document.getElementById('hud').style.display = 'none';
}

// 大きな表示 (将が出た時など)。0.5 秒かけて出して 0.5 秒かけて消す (強い明滅はしない)。
const bannerEl = document.getElementById('banner');
let bannerTimer = 0;
function showBanner(text) {
  bannerEl.textContent = text;
  bannerEl.style.opacity = '1';
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => { bannerEl.style.opacity = '0'; }, 2200);
}

// 将の名乗りカード (I11・3 周目): 出現時に大きな名札を出す。0.4 秒の transition で
// 出し入れ (強い明滅はしない)。表示の長さは CAP3.cardDur。
const capCardEl = document.getElementById('capCard');
let capCardTimer = 0;
function showCapCard() {
  capCardEl.classList.add('on');
  clearTimeout(capCardTimer);
  capCardTimer = setTimeout(() => capCardEl.classList.remove('on'), CAP3.cardDur * 1000);
}
function hideCapCard() {
  clearTimeout(capCardTimer);
  capCardEl.classList.remove('on');
}

// ステージの始まりの表示 (I35): 名前と目当てを 2 秒ほど大きく出す。
// 3 周目 (I35): 表示の骨格はそのまま — index.html 側の仕上げだけ
// (各行が順番に現れる・名前の下の分け線と提灯の饰り・残り時間の細い線)。
// 表示のあいだ phase は 'intro' (getState() にそのまま出る)・遊びは止まる
// (animate で dt=0) が、カメラは rawDt で動き続ける。Enter かクリックか
// 他のキーで飛ばせる (endIntro)。
const introEl = document.getElementById('intro');
const introStageEl = document.getElementById('introStage');
const introNameEl = document.getElementById('introName');
const introGoalEl = document.getElementById('introGoal');
// 目当ての文字 (STAGES の def から作る): 将の数と夜の王の有無で文面を変える。
function stageGoalText(def) {
  if (def.king) return `夜の王 を 倒す — 兵 ${def.goal} 体 で 現れる`;
  if (def.captains > 0) {
    const n = def.captains === 2 ? '将 2 体' : '将 1 体';
    return `兵 ${def.goal} 体 を 倒す — ${n} が 現れる`;
  }
  return `兵 ${def.goal} 体 を 倒す`;
}
function showIntro(n, def) {
  introStageEl.textContent = `ステージ ${n}`;
  introNameEl.textContent = `「${def.name}」`;
  introGoalEl.textContent = stageGoalText(def);
  introEl.classList.add('on'); // CSS の 0.45 秒フェードで出す (強い明滅はしない)
  sfx('stage'); // 始まりのやわらかな鐘 (I35)
}
function endIntro() {
  S.phase = 'play';
  S.introT = 0;
  introEl.classList.remove('on'); // CSS のフェードで消える
}

// ---------- 一時停止 (I41) ----------
// Esc で止める。止めている間は 時間 (timeSec) も 敵も すべて止まる
// (animate で dt=0・カメラも揺れも歩きの揺れも止める。描きは続ける)。
// getState() の phase は 'paused' (RULES の型どおり)。
// menu は「つづける」「タイトルにもどる」の 2 つ —
// W/S や ↑/↓ で選んで Enter・Esc はいつでもつづける。マウスなら click でも選べる。
// 曲は 0.3 秒かけて低く (つづけたら戻る) — 夜が静かになる感じ (強い明滅はしない)。
// I41 (3 周目): 表示の仕上げ — 行ごとの順出し (CSS) + 題名の下の金の分け線 +
// 塔の残りの金の帯 (stageClear / 結果の画面と同じ型) + 分のつきの時間。
// 遊びのロジック (dt=0・pausedFrom・menu の操作) は 1 字も変えていない。
const pauseEl = document.getElementById('pause');
const pauseStatsEl = document.getElementById('pauseStats');
const pauseTowerTextEl = document.getElementById('pauseTowerText');
const pauseTowerFillEl = document.getElementById('pauseTowerFill');
const pauseOpts = [document.getElementById('pauseResume'), document.getElementById('pauseTitle')];
function setPauseSel(i) {
  S.pausedSel = i;
  pauseOpts.forEach((el, k) => el.classList.toggle('sel', k === i));
}
function choosePause() {
  if (S.pausedSel === 0) resumeGame();
  else backToTitle();
}
function pauseGame() {
  if (S.phase !== 'play' && S.phase !== 'boss' && S.phase !== 'intro') return;
  S.pausedFrom = S.phase; // つづけた時に戻る phase
  S.phase = 'paused';
  setPauseSel(0);
  const nm = STAGES[S.stage] ? STAGES[S.stage].name : '';
  // I41 (3 周目): 分のつきの時間 (60 秒以上は「6 分 12 秒」— stageClear / 結果の画面と同じ書式)
  const secs = Math.floor(Math.max(0, S.timeSec || 0));
  const mm = Math.floor(secs / 60), ss = secs % 60;
  pauseStatsEl.textContent =
    `ステージ ${S.stage}「${nm}」 — 倒した数 ${S.stageKills} / ${S.stageGoal} — ${mm > 0 ? `${mm} 分 ` : ''}${ss} 秒`;
  // I41 (3 周目): 塔の残りの金の帯 (stageClear / 結果の画面と同じ灯の系 — 幅は % を JS が set)
  const towerLeft = Math.max(0, Math.min(TOWER.hpMax, Math.ceil(S.towerHp))); // 表示は 0〜hpMax で挟む
  const towerPct = Math.max(0, Math.min(100, (S.towerHp / TOWER.hpMax) * 100)).toFixed(1);
  pauseTowerTextEl.textContent = `灯台の塔の残り ${towerLeft} / ${TOWER.hpMax}`;
  pauseTowerFillEl.style.width = `${towerPct}%`;
  pauseEl.classList.remove('hidden');
  keys.clear(); // 押しっぱなしのキーでつづけた時に動き出さないように
  sfx('pause');
  musicDuck(true);
}
function resumeGame() {
  if (S.phase !== 'paused') return;
  S.phase = S.pausedFrom;
  pauseEl.classList.add('hidden');
  sfx('resume');
  musicDuck(false);
}
// タイトルにもどる (I41): 町を最初の静かな状態に戻してタイトル画面へ。
// 将・夜の王・波・矢・玉・光の演出はタイトルに持ち越さない。
function backToTitle() {
  if (S.phase !== 'paused') return;
  closeHelp(); // あそびかたはタイトルでしか開かない (I44・念のため)
  S.phase = 'title';
  pauseEl.classList.add('hidden');
  document.getElementById('hud').style.display = 'none';
  document.getElementById('title').classList.remove('hidden');
  setTitleSel(0); // I36 (3 周目): menu の選びは「はじめる」にもどす
  // 剣士と町を最初の状態に戻す (タイトルは塔のまわりを周る静かな絵)
  player.position.set(0, 0, 12);
  player.rotation.y = Math.PI;
  resetPlayerPose();
  resetEnemies(ENEMY.start);
  S.velX = 0; S.velZ = 0; S.lungeX = 0; S.lungeZ = 0;
  S.atk = { stage: 0, t: -1, dur: 0, queued: false, heavyQueued: false, hitDone: false };
  S.heavy.phase = 0; S.heavy.t = 0; S.heavy.hitDone = false;
  S.sp.phase = 0; S.sp.t = 0;
  S.chainT = 0; S.chainBonus = 0; S.combo = 0; S.comboT = 0;
  S.hitstop = 0; S.shakeT = 0; S.shakeAmp = 0;
  S.camKickX = 0; S.camKickZ = 0; // I34 (3 周目): 向きのついた揺れもリセット
  S.dodgeT = 0; S.dodgeCd = 0; S.hurtT = 0; S.hurtAnimT = 0;
  S.towerHitT = 0;
  S.towerDim = 1; S.towerWarned = false; // I09 (4 周目)
  S.towerHealT = 0; S.healFlashT = 0; // I39 (3 周目)
  // 将と夜の王と波のリセット (I11・I28・I60)
  captainIdx = -1; capHp = 0; capPhase = 0; capT = 0; capAtk = 0; capCd = 0;
  capPendingT = 0; waveType = 0; // I11 (4 周目): 将の予知と波の形もリセット
  capGhostHp = 0; capGhostHold = 0; capLastHp = -1;
  capRingFlash = 0; capDustAcc = 0;
  capLandFlash = 0; capLandGlow.visible = false; capLandGlow.material.opacity = 0; // I11 (3 周目)
  capEnraged = 0; // I11 (3 周目): 第二相もリセット
  capBar.userData.fill.material.color.set(C_TOUKA); // I11 (3 周目): 帯は灯花のまま
  capBar.visible = false;
  capDashMark.visible = false; capDashMark.material.opacity = 0;
  capRing.visible = false; capRing.material.opacity = 0;
  capCrest.visible = false;
  waveQ.left = 0; waveQ.nextT = 0; waveQ.col = 0;
  escortQ.left = 0; escortQ.nextT = 0; escortQ.col = 0;
  waveQ.tel = false; escortQ.tel = false; // I11 (3 周目): 予知の目印もリセット
  brutesSpawned = 0; // I26: 大きな魔物の目印もリセット
  kingIdx = -1; kingHp = 0; kingPhase = 0; kingT = 0; kingAtk = 0;
  kingCd = 0; kingHalf = 0; kingSummonT = 0; kingRingFlash = -1;
  S.kingHalf = 0; // I40 (3 周目): 曲の第二相もリセット (タイトルにもどる時)
  kingChargeT = 0; kingSpinFxT = 0; // I29 (3 周目): 型の仕上げの間隔もリセット
  kingMarkTint(0); // I29 (3 周目): 型の予知の絵は通常色へ
  kingCrown.visible = kingOrb.visible = kingRing.visible = false;
  kingDashMark.visible = false; kingBallCharge.visible = false;
  for (let i = 0; i < KBALL.cap; i++) { kballs.on[i] = 0; hideKball(i); }
  kballMesh.instanceMatrix.needsUpdate = true;
  // 矢のリセット (I20)
  for (let i = 0; i < ARCH.arrowCap; i++) { arrows.on[i] = 0; hideArrow(i); }
  arrowMesh.instanceMatrix.needsUpdate = true;
  arrowNext = 0;
  // 光の演出の片付け (勝ちの柱・光の解放・なぎ払いの輪・武器の替えの輪)
  victoryT = -1;
  winMoteT = 0; // I28 (3 周目): 勝ちの粒もリセット
  winFxT = -1; winPillar.visible = winGlow.visible = false;
  spFxT = -1; spRing.visible = spRing2.visible = spPillar.visible = false;
  spChargeRing.visible = spChargeRing2.visible = spPillar2.visible = false; // I15 (3 周目)
  spChargeRing.material.opacity = spChargeRing2.material.opacity = spPillar2.material.opacity = 0;
  spGlowT = -1; spGlow.visible = false; spGlow.material.opacity = 0;
  hvFxT = -1; hvRing.visible = false; hvRing.material.opacity = 0;
  resetFxRings(); resetEventLight(); resetCamPull(); // I45 (2 周目): 大きな場面の演出
  bossBarEl.classList.add('hidden');
  bossTrackEl.classList.remove('half');
  bossBarEl.classList.remove('half'); // I28 (3 周目): 冠の飾りもリセット
  bannerEl.style.opacity = '0';
  hideCapCard(); // I11 (3 周目): 名乗りカードも片付ける
  resetOrbs(); // 回復と灯の玉も片付ける (I38)
  musicSetSong('title');
  musicDuck(false);
}
// 曲を低くする (I41): 一時停止の間は musicBus を 0.9 → 0.25 へ 0.3 秒で下げ、
// つづけたら 0.9 へ戻す (カクつかない)。曲が壊れても遊びを止めない。
function musicDuck(on) {
  try {
    if (!audioCtx || !musicBus) return;
    const t = audioCtx.currentTime;
    const g = musicBus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(on ? 0.25 : 0.9, t + 0.3);
  } catch (e) { /* 音が壊れても遊びを止めない */ }
}
// 知らせる音の時に曲を短く下げる (I31 3 周目): 0.9 → 0.495 → 0.9 へ戻る。
// 大きな出来事 (王が出る・武器が替わる・光の解放・勝ち・負け等) の moment が
// 耳でも読める。一時停止中は musicDuck が引き継ぐ (cancelScheduledValues が
// 下げる ramp を取り消すので競合しない)。曲が壊れても遊びを止めない。
function musicDip() {
  try {
    if (!audioCtx || !musicBus || S.phase === 'paused') return;
    const t = audioCtx.currentTime;
    const g = musicBus.gain;
    g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    g.linearRampToValueAtTime(0.9 * SFX3.dipDepth, t + SFX3.dipDown);
    g.linearRampToValueAtTime(0.9, t + SFX3.dipDown + SFX3.dipUp);
  } catch (e) { /* 音が壊れても遊びを止めない */ }
}
// マウスでも選べる (I41): click で選ぶ。のっかる (hover) で selection が動く。
// window の mousedown は paused では何もしない (phase の検査で外れる) ので競合しない。
pauseOpts[0].addEventListener('click', (e) => { e.stopPropagation(); resumeGame(); });
pauseOpts[1].addEventListener('click', (e) => { e.stopPropagation(); backToTitle(); });
pauseOpts[0].addEventListener('mouseenter', () => setPauseSel(0));
pauseOpts[1].addEventListener('mouseenter', () => setPauseSel(1));

// ---------- あそびかた (I44・2 周目) ----------
// タイトルから開く help 画面 (H キーか「あそびかた」ボタン)。
// phase は 'title' のまま — 後ろで 3D の町と塔が描き続く (RULES「タイトル画面の時から canvas を描き続ける」)。
// Enter / Esc / クリックでとじる。開いている間は遊びの入りを届けない (keys にも残さない)。
const helpEl = document.getElementById('help');
const titleEl = document.getElementById('title');
let helpOpen = false;
function openHelp() {
  if (helpOpen || S.phase !== 'title') return;
  helpOpen = true;
  titleEl.classList.add('hidden');
  helpEl.classList.remove('hidden');
  sfx('pause'); // 止まったのと同じ低い音 (夜が静かになる感じ)
}
function closeHelp() {
  if (!helpOpen) return;
  helpOpen = false;
  helpEl.classList.add('hidden');
  titleEl.classList.remove('hidden');
  sfx('resume');
}

// ---------- タイトルの menu (I36 3 周目) ----------
// 3 つの項目: はじめる / あそびかた / 音 入切。W/S か ↑/↓ で選び・Enter か
// クリックで決める。「あそびかた」の id は helpBtn のまま (クリックではじめない
// 検査 (test_i94) もそのまま乗る)。既定の選びは「はじめる」 — Enter かクリック
// ですぐ始める (今の動きのまま残す)。音の札は toggleMute が状態から書き換える。
const titleOpts = [document.getElementById('titleStart'), document.getElementById('helpBtn'),
                   document.getElementById('titleSound')];
let titleSel = 0;
function setTitleSel(i) {
  titleSel = Math.max(0, Math.min(titleOpts.length - 1, i));
  for (let k = 0; k < titleOpts.length; k++) titleOpts[k].classList.toggle('sel', k === titleSel);
}
function runTitleSel() {
  if (titleSel === 0) startGame();
  else if (titleSel === 1) openHelp();
  else toggleMute();
}
// クリックは window の mousedown が受ける (helpBtn と同じ型) — 項目に click を
// 置くと mousedown と二重に実行される (startGame が二回呼べる)。のっかる (hover)
// だけで selection が動く。
for (let i = 0; i < titleOpts.length; i++) {
  titleOpts[i].addEventListener('mouseenter', () => setTitleSel(i));
}

// ---------- 攻撃 (4 段の連続斬り) ----------
function tryAttack() {
  if (S.heavy.phase !== 0) return; // 強攻撃の最中は通常攻撃を出さない (I14)
  if (S.sp.phase !== 0) return;    // 必殺の最中は出さない (I15)
  const a = S.atk;
  if (a.t >= 0) { a.queued = true; return; } // 振りの中に押したら次の段をためる
  let stage;
  if (S.chainT > 0 && a.stage >= 1 && a.stage < 4) stage = a.stage + 1;
  else stage = 1; // 遅れたら (または 4 段目のあと) 1 段目に戻る
  startAttack(stage);
}
function startAttack(stage) {
  const def = curAttacks()[stage - 1]; // 武器ごとの振り方 (I18)
  const a = S.atk;
  a.stage = stage; a.t = 0; a.dur = def.dur;
  a.queued = false; a.hitDone = false;
  S.chainT = 0;
  S.lanternSw = Math.max(S.lanternSw, 0.22); // I16 2周目: 振りに提灯が揺れる
  sfx(def.thrust ? 'thrust' : def.spin ? 'spin' : 'swing'); // 振る音 (I18・I24 2 周目: 突きと旋回払いには別の音)
  if (def.lunge > 0) {
    // 前へ出る突進: 向いている方向へ速度を足す (update で減衰する)
    S.lungeX += Math.sin(player.rotation.y) * def.lunge;
    S.lungeZ += Math.cos(player.rotation.y) * def.lunge;
    // I03: 踏み込みの始まりに足元の土埃 (既存の粒プールなので draw call 増えない)。
    // 強い前転び (4 段目・突き) ほど多く — 「強く前へ出る」手応えが見える。
    const bx = -Math.sin(player.rotation.y), bz = -Math.cos(player.rotation.y);
    const dn = def.lunge >= 12 ? 8 : 4;
    for (let n = 0; n < dn; n++) {
      const a = Math.random() * Math.PI * 2;
      spawnHitFx(player.position.x + Math.cos(a) * 0.3,
        0.1 + Math.random() * 0.2, player.position.z + Math.sin(a) * 0.3,
        bx * (1.4 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.8,
        0.3 + Math.random() * 0.5, bz * (1.4 + Math.random() * 1.2) + (Math.random() - 0.5) * 0.8,
        1.6, 0.28 + Math.random() * 0.22, _cDust);
    }
  }
  // I24 (2 周目): 旋回払いの始まりに路縁の粒の輪 — 払いの範囲の目印
  // (既存の粒プールなので draw call 増えない・大鎌の大旋回でも使える)
  if (def.spin) spawnSpinRing();
}
// 強攻撃 (I14): K か右クリック。振る前に 0.2 秒構えてから周りを 360° なぎ払う。
// 通常攻撃の振りの中に押すと、振り終えてから続けて出す (heavyQueued)。
function tryHeavy() {
  if (!isFighting()) return;
  if (S.heavy.phase !== 0) return; // 強攻撃の最中はためない
  if (S.sp.phase !== 0) return;    // 必殺の最中はためない (I15)
  if (S.atk.t >= 0) { S.atk.heavyQueued = true; return; } // 振りの中に押したら連結する
  startHeavy();
}
function startHeavy() {
  S.heavy.phase = 1; S.heavy.t = 0; S.heavy.hitDone = false;
  S.chainT = 0; // 連続斬りの窓は閉じる
  S.lanternSw = 0.35; // I16 2周目: 構えで提灯が揺れる
  spawnHeavyCharge(); // I14 (3 周目): 構えのあいだ光が刃へ集まる
}
// I14 (3 周目): 構えの集光の粒 — 剣士のまわり 1.7 m の輪から刃へ集まる光の粒
// (既存の粒プールの使い回しなので draw call は増えない)。0.2 秒の構えが
// 「剣が光を溜めている」として読める。色は spawnHeavyRing と同じ灯花と路縁の交互。
function spawnHeavyCharge() {
  const px = player.position.x, pz = player.position.z;
  const n = HEAVY3.chargeN;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.3;
    const r = HEAVY3.chargeR * (0.85 + Math.random() * 0.3);
    const sp = r / HEAVY3.chargeLife * (0.9 + Math.random() * 0.25); // 約 0.2 秒で刃へ届く速さ
    const c = k % 2 === 0 ? _cHitSpark : _cDodge; // 灯花と路縁の交互
    spawnHitFx(px + Math.sin(a) * r, 0.5 + Math.random() * 1.1, pz + Math.cos(a) * r,
      -Math.sin(a) * sp, 0.25 + Math.random() * 0.5, -Math.cos(a) * sp,
      0, HEAVY3.chargeLife, c);
  }
}
// なぎ払いの始まりの光の輪 (既存の粒プールを使うので draw call 増えない)
function spawnHeavyRing() {
  const px = player.position.x, pz = player.position.z;
  const hr = curWeapon().heavyRange; // 武器ごとの届く範囲 (I18)
  const n = 22;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.25;
    const r = hr * 0.5 + Math.random() * hr * 0.3;
    const sp = 2.2 + Math.random() * 1.6;
    const c = k % 2 === 0 ? _cHitSpark : _cDodge; // 灯花と路縁の交互
    spawnHitFx(px + Math.sin(a) * r, 0.35 + Math.random() * 0.9, pz + Math.cos(a) * r,
      Math.sin(a) * sp, 0.7 + Math.random() * 1.1, Math.cos(a) * sp,
      4.5, 0.28 + Math.random() * 0.2, c);
  }
}
// 旋回払いの始まりの路縁の粒の輪 (I24・2 周目): 払いの範囲 (def.range) の目印。
// spawnHeavyRing (なぎ払い) と同じ枠だが路縁主体 — 槍の旋回払いの絵になる。
function spawnSpinRing() {
  const px = player.position.x, pz = player.position.z;
  const def = curAttacks()[S.atk.stage - 1];
  const r0 = def ? def.range : 5.2;
  const n = 18;
  for (let k = 0; k < n; k++) {
    const a = k / n * Math.PI * 2 + Math.random() * 0.25;
    const r = r0 * (0.45 + Math.random() * 0.35);
    const sp = 1.8 + Math.random() * 1.4;
    const c = k % 3 === 0 ? _cHitSpark2 : _cDodge; // 路縁主体に、少し八重金
    spawnHitFx(px + Math.sin(a) * r, 0.3 + Math.random() * 0.7, pz + Math.cos(a) * r,
      Math.sin(a) * sp, 0.8 + Math.random() * 1.0, Math.cos(a) * sp,
      4.5, 0.26 + Math.random() * 0.18, c);
  }
}
// I24 (3 周目): 旋回払いの残光の輪 — 当たりの moment に払いの届く範囲 (固定半径)
// に路縁の輪が地面に残る (広がらない — fxRings のプール使い回し・新しい draw call も
// geometry も無い)。粒の輪 (spawnSpinRing・払いの始まり) とは別の moment に残る「払った所の痕」。
function spawnSpinGlow() {
  spawnFxRing(player.position.x, player.position.z, C_ROEN,
    SP3.spinGlowR, SP3.spinGlowR, SP3.spinGlowDur, SP3.spinGlowPeak, 0);
}
// I30 (3 周目): 大鎌の大旋回の残光の輪 — 当たりの moment に旋回の届く範囲
// (固定半径・広がらない) に灯花の輪が地面に残る + 少し遅れて八重金の 2 本目
// (fxRings のプール使い回し — 新しい draw call も geometry も無い)。
// 「大きく回して周りを焼く」た所の痕 (I123 の槍の旋回払いと同じ文法・炎色)。
function spawnScytheSpinGlow() {
  spawnFxRing(player.position.x, player.position.z, C_TOUKA,
    SC3.spinGlowR, SC3.spinGlowR, SC3.spinGlowDur, SC3.spinGlowPeak, 0);
  spawnFxRing(player.position.x, player.position.z, C_YAEKIN,
    SC3.spinGlowR * 0.6, SC3.spinGlowR * 0.6, SC3.spinGlowDur, SC3.ring2Peak, SC3.ring2Delay);
}
// 強攻撃の当たり (I14): 全方向 (360°)・範囲は通常より広い。
// 当たった兵は剣士から外へ大きく飛ばされる (通常攻撃の約 3 倍の速さ)。
// 将は強い傷 (兵 4 ダメージ) と小さな吹き飛ばし。
// 盾兵 (I22): なぎ払いで盾が崩れてひるむ (この時だけは倒れない・
// ひるんでいる間に通常攻撃で倒せる)。崩れただけでも手応えを出す。
function resolveHeavyHits() {
  const px = player.position.x, pz = player.position.z;
  const hr = curWeapon().heavyRange; // 武器ごとの届く範囲 (I18)
  const r2 = hr * hr;
  let hit = 0;
  let broke = 0;
  let capKilled = false;
  let kingKilled = false; // 夜の王を倒したか (I28)
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, nz = dz / d; // 剣士から外へ向く向き (なぎ払いの吹き飛ばし)
    // 夜の王 (I28):なぎ払いでも強い傷 (倒れると勝ちの画面へ)
    if (i === kingIdx) {
      kingHp -= KING.dmgHeavy;
      addSpecial(SPECIAL.gainCapHit);
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = HEAVY.kb * KING.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (kingHp <= 0) {
        kingHp = 0;
        kingKilled = true;
        beginDeath(i, nx, nz);
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    if (i === captainIdx) {
      capHp -= HEAVY.capDamage;
      addSpecial(SPECIAL.gainCapHit); // 必殺ゲージは当てた数で満ちる (I15)
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = HEAVY.kb * CAP.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      // I63 (2 周目): なぎ払いは将の構えを中断する (攻撃は出ない・少し隙が生まれる)。
      // 出し抜く当て方になる。突進や薙ぎ払いの最中 (phase 2) は中断しない。
      if (capPhase === 1) { capPhase = 0; capCd = Math.max(capCd, 1.1); }
      if (capHp <= 0) {
        capHp = 0;
        capKilled = true;
        beginDeath(i, nx, nz); // I27: 飛ばされて回る → 着地時に大きな burst
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        S.captainsLeft--; // 残りの将の数 (I28)
        captainFallFx(enemies.x[i], enemies.z[i]); // I45 (2 周目): 倒れの光の輪・灯・粒
      }
      continue;
    }
    // 大きな魔物 (I26): 強攻撃 — 強い傷 + ひるみ (構えを中断して少し間止まる)。
    // 「強攻撃 (K) でひるむ」の枠。倒れなければ吹き飛ばしは小さい (重い)。
    if (enemies.kind[i] === 3) {
      // I42 (3 周目): 傷は 0 で挟まる — hp が Uint8Array なので、引き算が
      // 負になると 255 に巻いてしまう (強い傷で生き残ってほぼ倒せない兵になる)。
      enemies.hp[i] = Math.max(0, enemies.hp[i] - BRUTE.heavyDamage);
      addSpecial(SPECIAL.gainCapHit);
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = HEAVY.kb * BRUTE.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      // ひるみ (I26): 地面の印を中断して止まる (将の薙ぎ払いの中断と同じ読み方)
      if (enemies.bPhase[i] === 1) { enemies.bPhase[i] = 0; enemies.bCd[i] = Math.max(enemies.bCd[i], 1.2); }
      enemies.stunT[i] = Math.max(enemies.stunT[i], BRUTE.heavyStun);
      if (enemies.hp[i] <= 0) {
        enemies.hp[i] = 0;
        beginDeath(i, nx, nz, DIE_POW.heavy);
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    // 盾兵 (I22): 盾が上がっているうちはなぎ払いでも倒れない —
    // 盾が崩れてひるみ、少し後ずさる (ひるんでいる間に通常攻撃で倒せる)。
    if (enemies.kind[i] === 2 && enemies.stunT[i] <= 0) {
      breakShield(i, nx, nz);
      addSpecial(SPECIAL.gainWounded); // I14 (3 周目): 盾を崩しただけでもゲージが少し溜まる (I42 と同じ枠)
      enemies.x[i] += nx * 0.8;
      enemies.z[i] += nz * 0.8;
      broke++;
      continue;
    }
    hit++;
    addSpecial(SPECIAL.gainKill); // 必殺ゲージは当てた数で満ちる (I15)
    enemies.flashT[i] = FLASH_TIME;
    spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
    // 外へ飛ばす (剣士から遠ざかる向き・randomness は小さく輪の形を保つ)
    const ks = HEAVY.kb * (0.85 + Math.random() * 0.3);
    enemies.kbX[i] = nx * ks;
    enemies.kbZ[i] = nz * ks;
    beginDeath(i, nx, nz, DIE_POW.heavy); // I27/I76: なぎ払いは強い倒れ方 → 着地時に灰と光の粒
  }
  if (hit > 0) {
    S.kills += hit; S.stageKills += hit;
    S.combo += hit; S.comboT = 2.0;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    // 強い当たり: 少し止めて (ヒットストップ) 画面を揺らす (通常より大きく)
    // I14 (3 周目): 当たった数が多いほど止めと揺れを強く (上限付き) — 複数体を
    // 薙ぎ払った重さが 1 体と違う。盾だけ崩した場合 (broke) は従来どおりの枠。
    const hsMul = 1 + Math.min(HEAVY3.hsMax, hit * HEAVY3.hsPerHit);
    S.hitstop = HEAVY.hitstop * hsMul;
    startShake(HEAVY.shakeAmp * (1 + Math.min(HEAVY3.shakeMax, hit * HEAVY3.shakePerHit)), HEAVY.shakeDur);
    sfx('hit'); // 当たる音 (I18)
  } else if (broke > 0) {
    // 盾だけ崩した場合も手応えは出す (ヒットストップと揺れ・音は崩れの音)
    S.hitstop = HEAVY.hitstop;
    startShake(HEAVY.shakeAmp * 0.7, HEAVY.shakeDur);
  }
  // 夜の王を倒したら勝ち (I28)。将を倒したら次の将が出るかステージの終わり。
  if (kingKilled) onKingDefeated();
  else if (capKilled) { if (S.captainsLeft > 0) beginCapPending(); else stageClear(); }
  else if (isFighting()) maybeSpawnBoss();
}
// ---------- 必殺 (I15): 光の解放 ----------
// ゲージは当てた数 (倒した数) で満ちる。満ちている時だけ L で使える。
function addSpecial(amount) {
  const was = S.special;
  S.special = Math.min(1, S.special + amount);
  if (was < 1 && S.special >= 1) sfx('spfill'); // I64: 満ちた時のやわらかな知らせ (1 回だけ)
}
function trySpecial() {
  if (!isFighting()) return;
  if (S.special < 1) return;       // ゲージが満ちている時だけ
  if (S.sp.phase !== 0) return;    // 必殺の最中はためない
  if (S.atk.t >= 0 || S.heavy.phase !== 0) return; // 振りの中に割り込ませない
  S.special = 0;
  S.sp.phase = 1; S.sp.t = 0;
  S.chainT = 0; // 連続斬りの窓は閉じる
  spawnSpecialCharge(); // I15 (3 周目): 構えのあいだ光の粒が刃へ集まる (収縮の輪も始まる)
  sfx('special'); // 光の解放の音 (I18)
  startFlash(); // 画面は 0.3 秒以上かけて明るくなる (明滅させない)
}
// 光の解放の当たり: 範囲内的兵はまとめて倒す。将は強い傷と吹き飛ばし。
function resolveSpecialHits() {
  const px = player.position.x, pz = player.position.z;
  const r2 = SPECIAL.radius * SPECIAL.radius;
  let hit = 0;
  let capKilled = false;
  let kingKilled = false; // 夜の王を倒したか (I28)
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const d = Math.sqrt(d2) || 0.001;
    const nx = dx / d, nz = dz / d; // 剣士から外へ向く向き
    // 夜の王 (I28): 光の解放でも強い傷 (倒れると勝ちの画面へ)
    if (i === kingIdx) {
      kingHp -= KING.dmgSpecial;
      addSpecial(SPECIAL.gainCapHit);
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = SPECIAL.kb * KING.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (kingHp <= 0) {
        kingHp = 0;
        kingKilled = true;
        beginDeath(i, nx, nz);
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    if (i === captainIdx) {
      capHp -= SPECIAL.capDamage;
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = SPECIAL.kb * CAP.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (capHp <= 0) {
        capHp = 0;
        capKilled = true;
        beginDeath(i, nx, nz); // I27: 飛ばされて回る → 着地時に大きな burst
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        S.captainsLeft--; // 残りの将の数 (I28)
        captainFallFx(enemies.x[i], enemies.z[i]); // I45 (2 周目): 倒れの光の輪・灯・粒
      }
      continue;
    }
    // 大きな魔物 (I26): 光の解放 — 強い傷 + 吹き飛ばし + ひるみ (1 発では倒れない)
    if (enemies.kind[i] === 3) {
      enemies.hp[i] = Math.max(0, enemies.hp[i] - BRUTE.specialDamage); // I42 (3 周目): 0 で挟まる (巻かない)
      addSpecial(SPECIAL.gainCapHit);
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
      const ks = SPECIAL.kb * BRUTE.kbScale * 2 * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (enemies.bPhase[i] === 1) { enemies.bPhase[i] = 0; enemies.bCd[i] = Math.max(enemies.bCd[i], 1.2); }
      enemies.stunT[i] = Math.max(enemies.stunT[i], 0.6);
      if (enemies.hp[i] <= 0) {
        enemies.hp[i] = 0;
        beginDeath(i, nx, nz, DIE_POW.special);
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    hit++;
    enemies.flashT[i] = FLASH_TIME;
    spawnHitBurst(enemies.x[i], enemies.z[i], nx, nz, true); // I107: 強い当たり (なぎ払い・光の解放)
    // 外へ飛ばす (剣士から遠ざかる向き)
    const ks = SPECIAL.kb * (0.85 + Math.random() * 0.3);
    enemies.kbX[i] = nx * ks;
    enemies.kbZ[i] = nz * ks;
    beginDeath(i, nx, nz, DIE_POW.special); // I27/I76: 光の解放は強い倒れ方 → 着地時に灰と光の粒
  }
  if (hit > 0) {
    S.kills += hit; S.stageKills += hit;
    S.combo += hit; S.comboT = 2.0;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    // 光の解放は強い当たり: 少し止めて画面を揺らす (なぎ払いと同じ枠)
    S.hitstop = HEAVY.hitstop;
    startShake(HEAVY.shakeAmp, HEAVY.shakeDur);
    sfx('hit'); // 当たる音 (I18)
  }
  // 夜の王を倒したら勝ち (I28)。将を倒したら次の将が出るかステージの終わり。
  if (kingKilled) onKingDefeated();
  else if (capKilled) { if (S.captainsLeft > 0) beginCapPending(); else stageClear(); }
  else if (isFighting()) maybeSpawnBoss();
}
// 回避 (I13): 押した方向 (入力なしなら向いている方向) へ短く素早く移動する。
// 回避の間 (S.dodgeT > 0) はどの兵にも傷を受けない。終了から 0.6 秒後に再び使える。
function tryDodge() {
  if (!isFighting() || S.dodgeT > 0 || S.dodgeCd > 0) return;
  if (S.sp.phase !== 0) return; // 必殺の最中は回避しない (I15)
  // I63 (2 周目): 回避は強攻撃の構えを取り消せる (なぎ払いは出ない)。
  // 囲まれた中で 0.2 秒の構えの間に下がれる — 振り (phase 2) は取り消せない。
  if (S.heavy.phase === 1) {
    S.heavy.phase = 0; S.heavy.t = 0; S.heavy.hitDone = false;
    playerParts.armR.rotation.set(0, 0, 0);
    playerParts.torso.rotation.x = 0;
    playerParts.armL.rotation.x = 0;
  }
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix += 1;
  let dx, dz;
  if (ix !== 0 || iz !== 0) {
    const cy = Math.cos(S.camYaw), sy = Math.sin(S.camYaw);
    let mx = (-sy * iz) + (cy * ix);
    let mz = (-cy * iz) + (-sy * ix);
    const l = Math.hypot(mx, mz) || 1;
    dx = mx / l; dz = mz / l;
  } else {
    dx = Math.sin(player.rotation.y); dz = Math.cos(player.rotation.y);
  }
  S.dodgeX = dx; S.dodgeZ = dz;
  S.dodgeT = DODGE.dur;
  S.dodgeCd = DODGE.dur + DODGE.cd; // 回避終了から 0.6 秒後に再び使える
  S.dodgeGhostAcc = 0;
  S.lanternSw = 0.3; // I16 2周目: 回避で提灯が揺れる
  S.dodgeTrailAcc = 0; // I62
  sfx('dodge'); // 回避の音 (I18)
  // I62: 始まりの残像は明るい (出た所の目印) — 次の残像は 0.04 秒後から
  spawnGhost(player.position.x, player.position.z,
    Math.atan2(S.dodgeX, S.dodgeZ), 1.7);
  // 足元に路縁の光の輪 (回避の目印・既存の粒プールなので draw call 増えない)
  // I62: 前の周の 6 粒 → 均等な輪 10 粒 + 舞い上がる 4 粒 (目印が読みやすい)
  for (let n = 0; n < 10; n++) {
    const a = (n / 10) * Math.PI * 2;
    spawnHitFx(player.position.x + Math.cos(a) * 0.35, 0.22 + Math.random() * 0.2,
      player.position.z + Math.sin(a) * 0.35,
      Math.cos(a) * (1.4 + Math.random() * 0.8), 0.4 + Math.random() * 0.5,
      Math.sin(a) * (1.4 + Math.random() * 0.8),
      1.5, 0.3 + Math.random() * 0.18, _cDodge);
  }
  for (let n = 0; n < 4; n++) {
    spawnHitFx(player.position.x + (Math.random() - 0.5) * 0.5,
      0.4 + Math.random() * 0.4, player.position.z + (Math.random() - 0.5) * 0.5,
      (Math.random() - 0.5) * 0.6, 1.0 + Math.random() * 0.8,
      (Math.random() - 0.5) * 0.6,
      1.2, 0.35 + Math.random() * 0.2, _cDodge);
  }
  // I13 (4 周目): 踏み込みの土埃 — 出だしの moment に足元へかすかな粒 2 つ
  // (I12 の構えの土埃と同じ色・HITFX プールの使い回し — 新しい mesh は無い)。
  for (let n = 0; n < 2; n++) {
    spawnHitFx(player.position.x - S.dodgeX * (0.25 + Math.random() * 0.3) + (Math.random() - 0.5) * 0.3,
      0.1 + Math.random() * 0.15,
      player.position.z - S.dodgeZ * (0.25 + Math.random() * 0.3) + (Math.random() - 0.5) * 0.3,
      -S.dodgeX * (0.5 + Math.random() * 0.4), 0.45 + Math.random() * 0.4,
      -S.dodgeZ * (0.5 + Math.random() * 0.4),
      2.2, 0.22 + Math.random() * 0.12, _cStepDust);
  }
}
function startShake(amp, dur) {
  // 画面揺れ (I08): 前の揺れのほうが強いなら上書きしない (小さく短く)
  if (S.shakeT > 0 && S.shakeAmp >= amp) return;
  S.shakeAmp = amp; S.shakeDur = dur; S.shakeT = dur;
  S.shakePh = Math.random() * Math.PI * 2; // I83 (2 周目): 振動の位相 (回ごとに違う)
  // I34 (3 周目): 向きのついた揺れ — 一番近い敵の方向へカメラを少し押す
  //   (amp に比例する速さで kickDecay に減衰 — 変位は amp × kickAmp / kickDecay)
  let nd = Infinity, nx = 0, nz = 0;
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const dx = enemies.x[i] - player.position.x;
    const dz = enemies.z[i] - player.position.z;
    const d2 = dx * dx + dz * dz;
    if (d2 < nd) { nd = d2; nx = dx; nz = dz; }
  }
  if (nd < Infinity) {
    const ndl = Math.sqrt(nd);
    if (ndl > 1e-3) {
      const ka = amp * CAM3.kickAmp / ndl;
      S.camKickX = nx * ka; S.camKickZ = nz * ka;
    }
  }
}
function resolveAttackHits(def) {
  const px = player.position.x, pz = player.position.z;
  const fx = Math.sin(player.rotation.y), fz = Math.cos(player.rotation.y);
  const cosArc = Math.cos(def.arcDeg * Math.PI / 180);
  const r2 = def.range * def.range;
  // I03 4 周目: 段ごとの当たり偏向 (def.arcOff) — 扇の中心を振る向きへ回す。
  // 右 = (-fz, fx) (剣士が向く向き f に対し右手側)。突き (thrust) は通路判定なので
  //  元の前方向のまま (arcOff は扇の段にだけ効く)。
  let hfx = fx, hfz = fz;
  if (def.arcOff) {
    const ao = def.arcOff * Math.PI / 180;
    hfx = fx * Math.cos(ao) - fz * Math.sin(ao);
    hfz = fz * Math.cos(ao) + fx * Math.sin(ao);
  }
  const kb = def.strong ? KB_STRONG : KB_NORMAL;
  let hit = 0;
  let blocked = 0; // 盾が防いだ数 (I22・倒した数にもコンボにも入れない)
  let broke = 0;   // 強い当たりで盾が崩れた数 (I22)
  let wounded = 0; // I42: 当たったが倒れなかった数 (兵の体力)
  let capKilled = false;
  let kingKilled = false; // 夜の王を倒したか (I28)
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 > r2) continue;
    const d = Math.sqrt(d2) || 0.001;
    // I24 (2 周目): 突きは通路判定 — 前への距離 (fwd) と横の距離 (lat) で決める。
    // 扇の判定は使わないので、まっすぐ並んだ兵が一直線に刺さる (槍の形そのもの)。
    if (def.thrust) {
      const fwd = dx * fx + dz * fz;
      if (fwd < -SP_THRUST_BEHIND || fwd > def.range) continue;
      const lat = Math.abs(dx * -fz + dz * fx);
      if (lat > SP_THRUST_WIDTH) continue;
    } else {
      const dot = (dx * hfx + dz * hfz) / d;
      // arcDeg 360 = 全方向 (I24 の旋回払い) — 扇の判定をスキップする
      if (def.arcDeg < 359 && dot < cosArc) continue;
    }
    // 盾兵 (I22): 前からの通常攻撃を盾で防ぐ (火花と金属の音・ダメージなし)。
    // 強い当たり (4 段目) は盾が崩れる。横・後ろからの当たりは盾をかいひて通る。
    if (enemies.kind[i] === 2 && enemies.stunT[i] <= 0) {
      const sdx = px - enemies.x[i], sdz = pz - enemies.z[i];
      const sd = Math.hypot(sdx, sdz) || 0.001;
      const dotF = (sdx * Math.sin(enemies.yaw[i]) + sdz * Math.cos(enemies.yaw[i])) / sd;
      // 正面 ±blockArcDeg/2 のあいだだけ盾が受けられる (横・後ろは通る)
      if (dotF >= Math.cos(SHLD.blockArcDeg * Math.PI / 360)) {
        if (def.strong) {
          // 強い当たり: 盾が崩れてひるむ (この時は倒れない・通常攻撃で仕上げられる)
          breakShield(i, dx / d, dz / d);
          broke++;
        } else {
          // 防いだ: 火花が散って金属音が鳴る (盾兵は少し後ずさるだけ)
          // I70: 盾が光る (行列の側・shldFlashT) — 群れの中でも防いだのが分かる
          blocked++;
          enemies.shldFlashT[i] = SHLD.flashTime;
          spawnBlockFx(enemies.x[i], enemies.z[i], -dx / d, -dz / d);
          enemies.x[i] += dx / d * SHLD.blockPush;
          enemies.z[i] += dz / d * SHLD.blockPush;
        }
        continue;
      }
      // 横・後ろ: 盾が回っていない → 通常の当たりで倒せる
      // I22 (3 周目): 後ろからの通常攻撃ではよろめく (hitT の枠 — 歩かずに止まり
      // 脚が遅く・攻撃も出ない)。回り込む戦いに「背后的な」手応えが生まれる。
      if (dotF < SHLD3.backCos) enemies.hitT[i] = Math.max(enemies.hitT[i], SHLD3.backStagger);
    }
    // 夜の王 (I28): 将と同じく 1 振りで倒れない — 傷つけて白く光らせ、少しだけ吹き飛ぶ
    if (i === kingIdx) {
      kingHp -= def.strong ? KING.dmgStrong : KING.dmgNormal;
      addSpecial(SPECIAL.gainCapHit); // 必殺ゲージは当てた数で満ちる (I15)
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], dx / d, dz / d);
      const spread = (Math.random() - 0.5) * 0.5;
      const ca = Math.cos(spread), sa = Math.sin(spread);
      const nx = (dx / d) * ca - (dz / d) * sa;
      const nz = (dx / d) * sa + (dz / d) * ca;
      const ks = kb * KING.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (kingHp <= 0) {
        kingHp = 0;
        kingKilled = true;
        beginDeath(i, nx, nz); // I27: 飛ばされて回る → 着地時に大きな burst
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    // I11: 将は 1 振りで倒れない — 傷つけて白く光らせ、少しだけ吹き飛ぶ
    if (i === captainIdx) {
      capHp -= def.strong ? 3 : 1;
      addSpecial(SPECIAL.gainCapHit); // 必殺ゲージは当てた数で満ちる (I15)
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], dx / d, dz / d);
      const spread = (Math.random() - 0.5) * 0.5;
      const ca = Math.cos(spread), sa = Math.sin(spread);
      const nx = (dx / d) * ca - (dz / d) * sa;
      const nz = (dx / d) * sa + (dz / d) * ca;
      const ks = kb * CAP.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (capHp <= 0) {
        capHp = 0;
        capKilled = true;
        beginDeath(i, nx, nz); // I27: 飛ばされて回る → 着地時に大きな burst
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
        S.captainsLeft--; // 残りの将の数 (I28・ステージ 2 は 2 体)
        captainFallFx(enemies.x[i], enemies.z[i]); // I45 (2 周目): 倒れの光の輪・灯・粒
      }
      continue;
    }
    // 大きな魔物 (I26): 体力が多い — 通常 1 / 強い当たり 2 の傷。
    // 通常攻撃ではひるまない (ひるむのは強攻撃 K)。重い — ほとんど吹き飛ばない。
    if (enemies.kind[i] === 3) {
      enemies.hp[i] = Math.max(0, enemies.hp[i] - (def.strong ? 2 : 1)); // I42 (3 周目): 0 で挟まる (巻かない)
      addSpecial(SPECIAL.gainCapHit);
      enemies.flashT[i] = FLASH_TIME;
      spawnHitBurst(enemies.x[i], enemies.z[i], dx / d, dz / d);
      const spread = (Math.random() - 0.5) * 0.5;
      const ca = Math.cos(spread), sa = Math.sin(spread);
      const nx = (dx / d) * ca - (dz / d) * sa;
      const nz = (dx / d) * sa + (dz / d) * ca;
      const ks = kb * BRUTE.kbScale * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      if (enemies.hp[i] <= 0) {
        enemies.hp[i] = 0;
        beginDeath(i, nx, nz, def.strong ? DIE_POW.strong : DIE_POW.normal);
        S.kills++; S.stageKills++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      } else {
        wounded++;
        S.combo++; S.comboT = 2.0;
        if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      }
      continue;
    }
    // I42 (2 周目): 兵に体力がある — 通常 1 / 強い当たり 2 の傷。
    // 倒れなくても白く光って吹き飛ばされ、コンボ (続けて当てた数) は増える。
    // I42 (3 周目): 傷は 0 で挟まる — hp が Uint8Array なので、強い当たり (2)
    // が残り 1 の兵に当たると 255 に巻いてしまう (ほぼ倒せない兵になる)。
    enemies.hp[i] = Math.max(0, enemies.hp[i] - (def.strong ? ENEMY.dmgStrong : 1));
    // I07: 当たった敵を白く光らせる + 当たった所の火花
    enemies.flashT[i] = FLASH_TIME;
    spawnHitBurst(enemies.x[i], enemies.z[i], dx / d, dz / d);
    // I08: 当たった敵を後ろへ飛ばす (剣士から遠ざかる向き + 少し randomness)
    const spread = (Math.random() - 0.5) * 0.5;
    const ca = Math.cos(spread), sa = Math.sin(spread);
    const nx = (dx / d) * ca - (dz / d) * sa;
    const nz = (dx / d) * sa + (dz / d) * ca;
    if (enemies.hp[i] > 0) {
      // 生き残った当たり: 倒した数には入れない (ゲージは少しだけ溜まる)。
      // 吹き飛ばしは弱める (よろめくだけ — 群れから押し出されて追いかける戦いにならない)。
      // I08 (3 周目): よろめきを「見える」ものにする — STAGGER_T の間、後ろへ流れ
      // (updateEnemies のよろめきブロックが kb を動かす) かつ歩かずに止まる。
      // I08 (4 周目): 強い当たり (4 段目) はより強く押す (0.55× kb + 長いよろめき) —
      //   4 段目が「重い一撃」として読める。ふつうの当たりは従来どおり (0.35× / 0.15 秒)。
      const ks = kb * (def.strong ? 0.55 : 0.35) * (0.8 + Math.random() * 0.4);
      enemies.kbX[i] = nx * ks;
      enemies.kbZ[i] = nz * ks;
      enemies.hitT[i] = def.strong ? STAGGER_STRONG : STAGGER_T;
      // I08 (4 周目): 後ろへ流される時の足元の土埃 (小さい粒 2 つ — 押し出しが見える)。
      //   HITFX プール (256) の中での使い回し — 群れを隠す量にはならない。
      for (let n = 0; n < 2; n++) {
        spawnHitFx(enemies.x[i] + (Math.random() - 0.5) * 0.3, 0.08 + Math.random() * 0.12,
          enemies.z[i] + (Math.random() - 0.5) * 0.3,
          nx * (0.5 + Math.random() * 0.7), 0.4 + Math.random() * 0.5, nz * (0.5 + Math.random() * 0.7),
          5.5, 0.2 + Math.random() * 0.1, _cStaggerDust);
      }
      wounded++;
      addSpecial(SPECIAL.gainWounded);
      S.combo++; S.comboT = 2.0;
      if (S.combo > S.maxCombo) S.maxCombo = S.combo;
      continue;
    }
    const ks = kb * (0.8 + Math.random() * 0.4);
    enemies.kbX[i] = nx * ks;
    enemies.kbZ[i] = nz * ks;
    hit++;
    addSpecial(SPECIAL.gainKill); // 必殺ゲージは当てた数で満ちる (I15)
    beginDeath(i, nx, nz, def.strong ? DIE_POW.strong : DIE_POW.normal); // I27/I76: 強い当たりは高く转がる → 着地時に灰と光の粒
  }
  if (hit > 0) {
    S.kills += hit; S.stageKills += hit;
    S.combo += hit; S.comboT = 2.0;
    if (S.combo > S.maxCombo) S.maxCombo = S.combo;
    // I08: 強い当たり (4 段目) はほんの一瞬止めて (ヒットストップ) 画面を少し揺らす
    // I08 (3 周目): ふつうの当たりでも微小停止 (0.02 秒・1〜2 コマ) と很小的な揺れが
    // 入る — 強い方の停止・揺れの上書きはしない (startShake と同じ枠)
    if (def.strong) {
      S.hitstop = HITSTOP_STRONG;
      startShake(SHAKE_STRONG.amp, SHAKE_STRONG.dur);
    } else if (S.hitstop <= 0) {
      S.hitstop = HITSTOP_NORMAL;
      startShake(SHAKE_NORMAL.amp, SHAKE_NORMAL.dur);
    }
    sfx('hit'); // 当たる音 (I18)
  } else if (wounded > 0) {
    // I42: 倒れなかった当たりも音は出す。
    // I08 (3 周目): 強い当たりが倒れなかった時も止める (0.05 秒) — 「強い当たり」の
    // 手応えは倒した時だけでない。ふつうの当たりは従来どおり (停止なし)。
    if (def.strong && S.hitstop <= 0) S.hitstop = HITSTOP_STRONG;
    // I08 (4 周目): 強い当たりが倒れなかった時も很小的な揺れを足す (停止とセット —
    //   startShake は強い方を保つので強い揺れは上書きされない)。
    if (def.strong) startShake(SHAKE_WOUND.amp, SHAKE_WOUND.dur);
    sfx('hit');
  }
  // I03: 当たった振りは次の窓が少し延びる (盾で防いだ時は延びない)。
  // 4 段目まで当てた流れが「遅れたら 1 段目に戻る」から抜け出しやすくなる。
  if (hit > 0 || wounded > 0) S.chainBonus = CHAIN_HIT_BONUS;
  // 大剣の 4 段目 (slam・I18・I67 2 周目): 叩きつけ — 当たっても外しても刃は地面へ。
  // 着弾点 (範囲の 60% の手前) に衝撃波の輪と地面の粒と低い響きと揺れが出る。
  // 前の周は当たりの中にあったが、外しても地面を叩く (手応えが振りごとに必ず出る)。
  if (def.slam) {
    const ix = px + fx * def.range * 0.6, iz = pz + fz * def.range * 0.6;
    spawnSlamFx(ix, iz);
    for (let n = 0; n < 14; n++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 3 + Math.random() * 3.5;
      spawnHitFx(ix, 0.2 + Math.random() * 0.4, iz,
        Math.sin(a) * sp, 1.2 + Math.random() * 2.2, Math.cos(a) * sp,
        5.5, 0.3 + Math.random() * 0.25, _cHitSpark);
    }
    // I18 (3 周目): 低く遅い散る砂 (地面の埃 — 上の火花より低く・遅く・短く)
    for (let n = 0; n < 8; n++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.2 + Math.random() * 1.8;
      spawnHitFx(ix, 0.12 + Math.random() * 0.2, iz,
        Math.sin(a) * sp, 0.8 + Math.random() * 1.2, Math.cos(a) * sp,
        6.5, 0.26 + Math.random() * 0.18, _cHitSpark);
    }
    // I18 (3 周目): 叩きつけの一瞬止め (強い当たりと同じ枠 — 手応えが振りごとに出る)
    if (S.hitstop <= 0) S.hitstop = GS3.slamStop;
    startShake(0.16, 0.2);
    sfx('slam');
  }
  // 炎の大鎌の旋回 (burn・I30): 大きく回して周りを焼く — 剣士のまわりに炎の粒の輪が
  // 立ちのぼる (外れでも目印が出る・粒は既存のプールなので draw call 増えない)
  if (def.burn) {
    const nb = 22;
    for (let k = 0; k < nb; k++) {
      const a = k / nb * Math.PI * 2 + Math.random() * 0.3;
      const r = def.range * (0.4 + Math.random() * 0.45);
      const c = k % 3 === 0 ? _cHitSpark2 : _cHitSpark;
      spawnHitFx(px + Math.sin(a) * r, 0.25 + Math.random() * 0.5, pz + Math.cos(a) * r,
        Math.sin(a) * 0.5, 2.0 + Math.random() * 2.4, Math.cos(a) * 0.5,
        -1.5, 0.45 + Math.random() * 0.3, c);
    }
  }
  // 盾が防いだ音 (I22・倒した数にもコンボにも入れない)
  // I70 (2 周目): 防いだ時にも tinyStop と小さな揺れ (金属が当たる手応え・
  // 強い当たりの硬直がある時は上書きしない・揺れも startShake が強い方を保つ)
  if (blocked > 0) {
    sfx('block');
    if (S.hitstop <= 0) S.hitstop = SHLD.blockHitstop;
    startShake(SHLD.blockShakeAmp, SHLD.blockShakeDur);
  }
  // 盾を崩しただけの場合も手応えを出す (ヒットストップと揺れ・音は崩れの音)
  if (broke > 0 && hit === 0) {
    S.hitstop = HITSTOP_STRONG;
    startShake(SHAKE_STRONG.amp, SHAKE_STRONG.dur);
  }
  // 夜の王を倒したら勝ち (I28)。将を倒したら次の将が出るかステージの終わり。
  if (kingKilled) onKingDefeated();
  else if (capKilled) { if (S.captainsLeft > 0) beginCapPending(); else stageClear(); }
  else if (isFighting()) maybeSpawnBoss();
}
// 段ごとの腕の振り (t は 0〜1)。I16: 胴のひねりと左腕の添えも一緒に作る。
// I24: def.thrust = 突き・def.spin = 旋回払い (槍)。無ければ段ごとの振り (剣・大剣)。
// I67 (2 周目): 大剣 (heavySwing) は時間を持ち直して重さを出す —
// ゆっくり持ち上げて (smoothstep の初め) → 速く振って → ゆっくり戻す。
function animateArm(stage, t, def) {
  const arm = playerParts.armR;
  const torso = playerParts.torso;
  arm.rotation.set(0, 0, 0);
  torso.rotation.y = 0; // 段ごとのひねりを毎回作り直す (前の段の残りを消す)
  if (curWeapon().heavySwing) t = t * t * (3 - 2 * t); // 重い振りの時間持ち直し (剣はそのまま)
  if (def && def.thrust) {
    // 突き (I24): 引いて → 前へ突き → 戻す (槍は長く前へ届く)
    let ax; // arm.rotation.x (正 = 後ろへ引く・-1.55 = 前へ突き)
    if (t < 0.3) ax = (t / 0.3) * 0.42;
    else if (t < 0.55) ax = 0.42 - ((t - 0.3) / 0.25) * 1.97;
    else ax = -1.55 + ((t - 0.55) / 0.45) * 1.55;
    arm.rotation.x = ax;
    // 引きの割合 (0.3〜0.55 で徐々に消える・値がジャンプしないように)
    const wind = t < 0.3 ? t / 0.3 : Math.max(0, 1 - (t - 0.3) / 0.25);
    const lunge = t < 0.3 ? 0 : (t < 0.55 ? (t - 0.3) / 0.25 : 1 - (t - 0.55) / 0.45); // 突き出す割合
    torso.rotation.y = 0.42 * wind - 0.5 * lunge; // 引きは後ろへひねり・突きは前で跟着
    torso.rotation.x += 0.16 * lunge;             // 突き出しで胴が前へ (I16 と同じ枠)
    playerParts.armL.rotation.x = -0.25 * wind - 0.75 * lunge; // 左腕は突き出しで前へ導くように
    playerParts.head.rotation.x += 0.1 * lunge;   // I16 3周目: 突きで頭が前へ見る
    playerParts.head.rotation.y += (0.42 * wind - 0.5 * lunge) * 0.4; // I16 3周目: 頭のひねりも跟着
    return;
  }
  if (def && def.spin) {
    // 旋回払い (I24): 槍を水平に保ったまま一周する (360°・軌跡が輪になる)
    const e = t < 0.6 ? t / 0.6 : 1;
    const ang = -2.9 + e * 5.8;
    arm.rotation.set(-1.35, ang, 0.1); // 腕をほぼ水平前へ (槍が前を向く)
    torso.rotation.y = ang * 0.22;     // 胴も旋回に跟着する (I16)
    torso.rotation.x += 0.1;
    playerParts.armL.rotation.x = -0.5; // 左腕は後ろで支える
    playerParts.head.rotation.y += ang * 0.1; // I16 3周目: 旋回で頭も周を見る
    return;
  }
  if (stage === 1) {
    // 頭上から振り下ろす
    const e = t < 0.45 ? (t / 0.45) : 1 - ((t - 0.45) / 0.55) * 0.25;
    arm.rotation.x = -2.3 + e * 3.0;
    torso.rotation.x += 0.2 * e;            // 胴が斬りに添えて前へ (I16)
    playerParts.armL.rotation.x = -0.55 * e; // 左腕は後ろで支える (I16)
    playerParts.head.rotation.x += 0.22 * e; // I16 3周目: 振り下ろしで頭が斬りを見る
  } else if (stage === 2) {
    // 左から右へ水平に払う
    const e = t < 0.4 ? t / 0.4 : 1 - ((t - 0.4) / 0.6) * 0.3;
    arm.rotation.y = 1.1 - e * 2.0;
    arm.rotation.x = -0.5;
    torso.rotation.y = 0.5 - e * 1.0;       // 胴が横斬りに跟着してひねれる (I16)
    playerParts.armL.rotation.x = -0.3;
    playerParts.head.rotation.y += (0.5 - e * 1.0) * 0.5; // I16 3周目: 横斬りで頭も見る
  } else if (stage === 3) {
    // 右から左へ逆らう (2 段目と逆向き)
    const e = t < 0.4 ? t / 0.4 : 1 - ((t - 0.4) / 0.6) * 0.3;
    arm.rotation.y = -1.1 + e * 2.0;
    arm.rotation.x = -0.4;
    torso.rotation.y = -0.5 + e * 1.0;      // 逆向きのひねり (I16)
    playerParts.armL.rotation.x = -0.3;
    playerParts.head.rotation.y += (-0.5 + e * 1.0) * 0.5; // I16 3周目: 逆らう斬りで頭も見る
  } else {
    // 4 段目: 高く挙げてから力の強い振り下ろし
    // I67 (2 周目): 大剣の叩きつけ (slam) はさらに高く挙げて胴を深く前へ (重さを見せる)
    const slam = !!(def && def.slam);
    const e = t < 0.5 ? t / 0.5 : 1 - ((t - 0.5) / 0.5) * 0.2;
    arm.rotation.x = (slam ? -3.0 : -2.7) + e * (slam ? 4.0 : 3.7);
    torso.rotation.x += (slam ? 0.38 : 0.28) * e;  // 強い振り下ろしで胴が大きく前へ (I16)
    playerParts.armL.rotation.x = -0.65 * e;
    playerParts.head.rotation.x += 0.26 * e;       // I16 3周目: 強い振り下ろしで頭が深く見る
  }
}

// ---------- 押し合い (兵どうしが重ならない・近い兵だけを調べる格子) ----------
const SEP_DIST = 0.95;  // 兵と兵の最低の間隔 (体がめり込まない)
const SEP_CELL = 1.0;   // 格子の一辺 (SEP_DIST 以上なら 3×3 のセルを見れば足りる)
const _grid = new Map();
function gridKey(ix, iz) { return (ix + 512) * 1024 + (iz + 512); }
function separateEnemies() {
  // 生きている兵を格子に入れる (1 コマごとに作り直し・400 体なら軽い)
  _grid.clear();
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const k = gridKey(Math.floor(enemies.x[i] / SEP_CELL), Math.floor(enemies.z[i] / SEP_CELL));
    let arr = _grid.get(k);
    if (!arr) { arr = []; _grid.set(k, arr); }
    arr.push(i);
  }
  // 隣接 9 セルの中で j > i の組だけ 1 回ずつ押し合う
  const minD2 = SEP_DIST * SEP_DIST;
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    const cx = Math.floor(enemies.x[i] / SEP_CELL);
    const cz = Math.floor(enemies.z[i] / SEP_CELL);
    for (let gx = cx - 1; gx <= cx + 1; gx++) {
      for (let gz = cz - 1; gz <= cz + 1; gz++) {
        const arr = _grid.get(gridKey(gx, gz));
        if (!arr) continue;
        for (let n = 0; n < arr.length; n++) {
          const j = arr[n];
          if (j <= i) continue;
          let dx = enemies.x[j] - enemies.x[i];
          let dz = enemies.z[j] - enemies.z[i];
          let d2 = dx * dx + dz * dz;
          if (d2 >= minD2) continue;
          if (d2 < 1e-8) { // まれにぴったり重なる: 逆向きで重ならないよう random に押す
            const a = Math.random() * Math.PI * 2;
            dx = Math.cos(a) * 0.01; dz = Math.sin(a) * 0.01; d2 = 1e-4;
          }
          const d = Math.sqrt(d2);
          const push = (SEP_DIST - d) * 0.5; // お互い半分ずつ
          const nx = dx / d, nz = dz / d;
          enemies.x[i] -= nx * push; enemies.z[i] -= nz * push;
          enemies.x[j] += nx * push; enemies.z[j] += nz * push;
        }
      }
    }
  }
}

// ---------- 敵の更新 ----------
function updateEnemies(dt) {
  const px = player.position.x, pz = player.position.z;
  if (S.touchGlobalCd > 0) S.touchGlobalCd -= dt;
  let flashDirty = false;
  // I12: 近くの数体だけが順に構える — 間隔ごとに、剣士から近い順に最大 maxAttackers 体
  siegeT -= dt;
  if (siegeT <= 0 && isFighting()) {
    siegeT = SIEGE.queueInterval;
    let attackers = 0;
    for (let i = 0; i < ENEMY_CAP; i++) {
      if (enemies.state[i] === 0 && enemies.target[i] === 0 && enemies.kind[i] !== 1 &&
          enemies.stunT[i] <= 0 && i !== captainIdx && i !== kingIdx && enemies.mode[i] !== 0) attackers++;
    }
    // I61: 間隔ごとに最大 promotePerTick 体だけ呼び出す — 攻撃は 2 体ずつ、
    // 間隔をはさんでやってくる (前の周より「順に」が伝わる)
    let promoted = 0;
    const tickAngles = []; // I61: 同じ tick では違う方面から呼ぶ (囲む感じ)
    // I12 (4 周目): 古い方面の記憶を捨てる (angleMem 秒より古い物は忘れる)
    while (promoAng.length && S.timeSec - promoAng[0].t > SIEGE.angleMem) promoAng.shift();
    const recentAngles = promoAng.map((p) => p.a);
    while (attackers < SIEGE.maxAttackers && promoted < SIEGE.promotePerTick) {
      let best = -1, bd = SIEGE.engageR * SIEGE.engageR;
      let bestLoose = -1, bdLoose = SIEGE.engageR * SIEGE.engageR;
      for (let i = 0; i < ENEMY_CAP; i++) {
        if (enemies.state[i] !== 0 || enemies.target[i] !== 0) continue;
        if (i === captainIdx || i === kingIdx || enemies.mode[i] !== 0) continue;
        if (enemies.kind[i] === 1 || enemies.stunT[i] > 0) continue; // 弓兵とひるむ盾兵はキューに入れない (I20・I22)
        if (enemies.kind[i] === 3) continue; // 大きな魔物は自分の枠で動く (I26)
        if (enemies.reCd[i] > 0) continue; // I12 (4 周目): 轮换の待ち — 呼び出したばかりの兵は呼ばない
        const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
        const d2 = dx * dx + dz * dz;
        if (d2 >= bdLoose) continue;
        if (d2 < bdLoose) { bdLoose = d2; bestLoose = i; }
        // I61: この tick で既に呼んだ物と違う方面 (±0.6 ラジアン以上) を優先する
        const a = Math.atan2(dx, dz);
        let spread = true;
        for (let k = 0; k < tickAngles.length; k++) {
          let da = Math.abs(a - tickAngles[k]);
          if (da > Math.PI) da = Math.PI * 2 - da;
          if (da < 0.6) { spread = false; break; }
        }
        // I12 (4 周目): 直近の呼び出しの方面ともずらす (閾値は同じ tick より狭い 0.35 —
        // 柔らかい好み。全部だめなら下の bestLoose に近い方から呼ぶ)
        if (spread) {
          for (let k = 0; k < recentAngles.length; k++) {
            let da = Math.abs(a - recentAngles[k]);
            if (da > Math.PI) da = Math.PI * 2 - da;
            if (da < 0.35) { spread = false; break; }
          }
        }
        if (spread && d2 < bd) { bd = d2; best = i; }
      }
      if (best < 0) best = bestLoose; // 方面が 1 つしかなければ近い方から (呼び漏れ防止)
      if (best < 0) break;
      enemies.mode[best] = 1;
      enemies.atkT[best] = SIEGE.windup;
      promoAng.push({ a: Math.atan2(enemies.x[best] - px, enemies.z[best] - pz), t: S.timeSec }); // I12 (4 周目)
      // I12 (3 周目): 組の 2 体目は順番待ち — 着いてから stagger 秒は構えたまま待って
      // から斬る (2 体が同時にではなく「順に」斩りかかる)
      enemies.staggerT[best] = promoted > 0 ? SIEGE.stagger : 0;
      tickAngles.push(Math.atan2(enemies.x[best] - px, enemies.z[best] - pz));
      attackers++;
      promoted++;
    }
  }
  // 1) 歩く・触れる・倒れるアニメ
  for (let i = 0; i < ENEMY_CAP; i++) {
    const st = enemies.state[i];
    if (st === 2) continue;
    // I32: 遠い敵の動きを間引く — LOD.div コマに 1 回だけ更新する。
    // たまった dt (edt) をまとめて渡すので歩みの速さは変わらない。
    // 将と夜の王は常に更新 (攻撃のタイミングが正確である必要がある)。
    // 大きな魔物 (I26) も常に更新 (印と叩きのタイミングが正確である必要がある)。
    if (st === 0 && i !== captainIdx && i !== kingIdx && enemies.kind[i] !== 3) {
      const ldx = enemies.x[i] - px, ldz = enemies.z[i] - pz;
      const ld2 = ldx * ldx + ldz * ldz;
      if (ld2 > LOD_R2) {
        // I32 2 周目: 遠いほど間引く数を増やす (40〜65 m は 1/3・65 m 超は 1/6)
        // I32 3 周目: 90 m 超は 1/10 (3 段目)
        const div = ld2 > LOD_R3_2 ? LOD.div3 : (ld2 > LOD_R2_2 ? LOD.div2 : LOD.div);
        if (((frameNo + i) % div) !== 0) {
          enemies.lodAcc[i] += dt;
          enemies.lodSkip[i] = 1;
          continue;
        }
      }
    }
    enemies.lodSkip[i] = 0;
    const edt = dt + enemies.lodAcc[i];
    enemies.lodAcc[i] = 0;
    if (st === 1) {
      // I07: 当たって間もない敵は白く光る (短い時間だけ・その後は通常の色)
      if (enemies.flashT[i] > 0) {
        enemies.flashT[i] -= edt;
        const fk = Math.max(0, enemies.flashT[i] / FLASH_TIME);
        baseColOf(i, _baseCol);
        // I107 (3 周目): 白熱 → 暖かの残光 → 基本色 の 2 段色相。
        // w = fk^1.4 (初めは速く・しっぽはなめらか)・暖側 (g/b) は fk が下がるほど
        // 強く抜ける (刃の火の灯花寄り)。単調減少なので明滅ではない。
        const w = Math.pow(fk, 1.4);
        const warmK = 1 - fk;
        _flashCol.setRGB(
          _baseCol.r * (1 + 3.2 * w),
          _baseCol.g * (1 + (3.2 - 1.35 * warmK) * w),
          _baseCol.b * (1 + (2.4 - 2.0 * warmK) * w));
        enemyMesh.setColorAt(i, _flashCol);
        flashDirty = true;
        // 終わったら usual の色 (色違い・将は明るい金紅) へ戻す (I11・I17)
        if (enemies.flashT[i] <= 0) { baseColOf(i, _baseCol); enemyMesh.setColorAt(i, _baseCol); }
      }
      // 倒れる (I27・I76 2 周目): 飛ばされて回る → 地面に倒れる → 灰と光の粒になって消える。
      // 将 (dieBig) は遅く重い倒れ方 (DIE_BIG・着地時に大きな burst + 揺れ + 音)。
      // 夜の王 (dieKing) はもっと重く長い (I76)。パラメータは beginDeath が実体ごとに保存する。
      enemies.dieT[i] += edt;
      const t = enemies.dieT[i];
      const big = enemies.dieBig[i] === 1;
      const isKing = enemies.dieKing[i] === 1;
      const dieG = enemies.dieG[i];
      const dieDur = enemies.dieDur[i];
      const dieShrink = enemies.dieShrink[i];
      const landT = 2 * enemies.dieVy[i] / dieG; // 着地までの時間 (放物線)
      const kbd = Math.exp(-KB_DECAY * edt);
      enemies.x[i] += enemies.kbX[i] * edt;
      enemies.z[i] += enemies.kbZ[i] * edt;
      enemies.kbX[i] *= kbd; enemies.kbZ[i] *= kbd;
      // 町の外 (家並みの向こう) へ飛びすぎないよう外周で止める
      const kr = Math.hypot(enemies.x[i], enemies.z[i]);
      if (kr > WORLD_R + 4) {
        enemies.x[i] *= (WORLD_R + 4) / kr;
        enemies.z[i] *= (WORLD_R + 4) / kr;
        enemies.kbX[i] = 0; enemies.kbZ[i] = 0;
      }
      // 高さ: 打ち上げ → 重力で落ちる → 地面に着く (着地 moment に burst)。
      // I27 (3 周目): 兵は着地のあとに軽い 1 回跳ねる (dieVy2・二次着地で土埃)。
      // 跳ねがある時は回転と姿勢の落ち着きも跳ねの終わまで続ける (restT) —
      // 「飛ばされて回る → 跳ねて倒れる」が一つの動きになる。
      const bounceVy = enemies.dieVy2[i];
      const bDur = bounceVy > 0 ? 2 * bounceVy / dieG : 0;
      const restT = landT + bDur;
      let y = 0;
      if (t < landT) {
        y = enemies.dieVy[i] * t - 0.5 * dieG * t * t;
        // I27 (3 周目): 飛行中の残光の欠片 — 決まった 2 回 (暗い赤・落下する)。
        // 転がる軌道に火が散って「飛ばされて回る」が見える (粒はプールで使い回す)。
        if (!big && enemies.dieEmber[i] < DIE3.emberN &&
            t >= landT * (0.22 + 0.3 * enemies.dieEmber[i])) {
          enemies.dieEmber[i]++;
          spawnHitFx(enemies.x[i], Math.max(0.25, y + 0.35), enemies.z[i],
            (Math.random() - 0.5) * 0.9, 0.2 + Math.random() * 0.4, (Math.random() - 0.5) * 0.9,
            DIE3.emberGrav, 0.3 + Math.random() * 0.18, _cDieEmber);
        }
      } else if (!enemies.dieLanded[i]) {
        enemies.dieLanded[i] = 1;
        if (big) {
          spawnBigDeathFx(enemies.x[i], enemies.z[i], isKing);
          // I76: 夜の王の着地はもっと重い (揺れも大きい)
          startShake(isKing ? 0.22 : 0.16, isKing ? 0.3 : 0.22);
          sfx('capfall', enemies.x[i], enemies.z[i]); // I31 2 周目: 倒れた所の位置から
          // I27 (3 周目): 着地の残光の輪 — 固定半径で広がらない (fxRings プール・
          // 新しい draw call は無い)。倒れた所に暗い赤の残光が残る (将/魔物は 1 本・
          // 夜の王は 2 本 — 内側が暗い赤・外側が灯花)。
          if (isKing) {
            spawnFxRing(enemies.x[i], enemies.z[i], _cDieRing,
              DIE3.kingRingR * 0.72, DIE3.kingRingR * 0.72, DIE3.ringDur, DIE3.ringPeak, 0.08);
            spawnFxRing(enemies.x[i], enemies.z[i], C_TOUKA,
              DIE3.kingRingR, DIE3.kingRingR, DIE3.ringDur * 1.15, DIE3.ringPeak * 0.8, 0.22);
          } else {
            const rr = enemies.kind[i] === 3 ? DIE3.bruteRingR : DIE3.bigRingR;
            spawnFxRing(enemies.x[i], enemies.z[i], _cDieRing, rr, rr, DIE3.ringDur, DIE3.ringPeak, 0.08);
          }
        } else {
          spawnDeathFx(enemies.x[i], enemies.z[i]);
          // I27 (3 周目): 着地のフラッシュの核 — 1 粒・很短い (着く moment がはつきる)。
          spawnHitFx(enemies.x[i], 0.3 + Math.random() * 0.2, enemies.z[i],
            0, 0.25, 0, 1.0, DIE3.coreLife + Math.random() * 0.05, _cHitCore);
        }
      }
      // I27 (3 周目): 二次跳ね (兵だけ・dieVy2 > 0) — 一回目の着地のあとに軽い 1 回跳ねる。
      // 二次着地では小さな土埃が舞う (着地の重さが 2 段になる)。将と王は跳ねない。
      if (bounceVy > 0 && t >= landT) {
        const bt = t - landT;
        if (bt < bDur) {
          y = bounceVy * bt - 0.5 * dieG * bt * bt;
        } else if (!enemies.dieBounceDone[i]) {
          enemies.dieBounceDone[i] = 1;
          for (let n = 0; n < DIE3.bounceDustN; n++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 0.9 + Math.random() * 0.8;
            spawnHitFx(enemies.x[i] + Math.sin(a) * 0.25, 0.1 + Math.random() * 0.15,
              enemies.z[i] + Math.cos(a) * 0.25,
              Math.sin(a) * sp, 0.2 + Math.random() * 0.3, Math.cos(a) * sp,
              -0.15, 0.26 + Math.random() * 0.18, _cDust);
          }
        }
      }
      // 回り: 前転 (flight 向きに垂直な軸) + 自分の軸の回転
      // (I27 3 周目: 跳ねがある時は跳ねの終わまで回し続ける — restT)
      let tum = enemies.dieTumbleV[i] * Math.min(t, restT + 0.06);
      const yawNow = enemies.yaw[i] + enemies.dieSpinV[i] * Math.min(t, restT + 0.25);
      // 着地後は一番近い横向きの姿勢 (寝そべる) へ落ち着せて、少しだけ浮かせる (地面へめり込まない)
      let lift = 0;
      if (t > restT) {
        const rest = Math.PI / 2 + Math.round((tum - Math.PI / 2) / Math.PI) * Math.PI;
        const sk = Math.min(1, (t - restT) / 0.18);
        tum += (rest - tum) * sk;
        lift = 0.2 * sk;
      }
      _dieQ.setFromAxisAngle(_dieAxis.set(enemies.dieAxX[i], 0, enemies.dieAxZ[i]), tum);
      _dieQ.multiply(_dieYawQ.setFromAxisAngle(_upY, yawNow));
      // 最後は縮んで消える (少し沈める)
      let k = 1, sink = 0;
      const shrinkT0 = dieDur - dieShrink;
      // I07 (4 周目): 着地のあと体がゆっくり灰になる — 0.35 秒で色を灰 (_cAsh)
      // へ寄せる (最大 0.55)。着地の灰と光の粒が「体が灰になる」絵として読める。
      // 最後の縮み (I76) は灰の色から続いて暗い灰 (_cAshFade) へ (途切れない)。
      let ashA = 0, fadeA = 0;
      if (t > landT) ashA = Math.min(1, (t - landT) / 0.35) * 0.55;
      if (t > shrinkT0) {
        const sk = Math.min(1, (t - shrinkT0) / dieShrink);
        k = 1 - sk;
        sink = sk * 0.25;
        fadeA = Math.min(1, sk * 1.35);
      }
      if (ashA > 0 || fadeA > 0) {
        // I76: 光が体から抜けていく — 色が灰へ減衰する (目は既に消えている)。
        baseColOf(i, _baseCol);
        _fadeCol.copy(_baseCol).lerp(_cAsh, ashA);
        if (fadeA > 0) _fadeCol.lerp(_cAshFade, fadeA);
        enemyMesh.setColorAt(i, _fadeCol);
        flashDirty = true;
      }
      const dsc = big ? (i === kingIdx ? KING.scale : enemies.kind[i] === 3 ? BRUTE.scale : CAP.scale) : 1; // 将と夜の王と大きな魔物は大きいまま (I11・I28・I26)
      _dummy.position.set(enemies.x[i], Math.max(0, y) + lift - sink, enemies.z[i]);
      _dummy.quaternion.copy(_dieQ);
      _dummy.scale.set(k * dsc, k * dsc, k * dsc);
      _dummy.updateMatrix();
      enemyMesh.setMatrixAt(i, _dummy.matrix);
      // 目は倒れると消える (光を失う) — 隠す
      enemyMoveAttr.array[i] = 0; // 倒れた兵は歩かない (I66)
      _eyeDummy.position.set(0, -50, 0);
      _eyeDummy.scale.set(0.0001, 0.0001, 0.0001);
      _eyeDummy.updateMatrix();
      enemyEyeMesh.setMatrixAt(i, _eyeDummy.matrix);
      hideBow(i); // 弓兵が倒れたら弓も消す (I20)
      hideNock(i); nockShown[i] = 0; // 掛けた矢も消す (I20・3 周目)
      hideShield(i); // 盾兵が倒れたら盾も消す (I22)
      if (t > dieDur) { enemies.state[i] = 2; hideInstance(i); }
      continue;
    }
    // I11/I23: 将 — 近づく → 構えを見せる → 突進か薙ぎ払い → 収める (攻撃の前に構えを見せる)
    if (i === captainIdx) {
      // I11 (3 周目): 体力が半分を切った moment — 角が朱に変わる (第二相)
      if (!capEnraged && capHp > 0 && capHp <= CAP.hp / 2) capEnrage();
      // 当たって少しだけ吹き飛ぶ (吹き飛ばしは兵よりずっと小さい)
      const kbd = Math.exp(-KB_DECAY * edt);
      enemies.x[i] += enemies.kbX[i] * edt;
      enemies.z[i] += enemies.kbZ[i] * edt;
      enemies.kbX[i] *= kbd; enemies.kbZ[i] *= kbd;
      const cdx = px - enemies.x[i], cdz = pz - enemies.z[i];
      const cd = Math.hypot(cdx, cdz) || 0.001;
      const face = Math.atan2(cdx, cdz);
      if (capPhase === 0) {
        // 近づく: 剣士へ歩き、間隔が空いたら 2 つの攻撃のどちらかを出す (距離で選ぶ)
        enemies.yaw[i] = face;
        if (cd > CAP.stopR) {
          const sp = CAP.speed * (capEnraged ? 1.3 : 1) * edt; // I11 (3 周目): 第二相は速く歩く
          enemies.x[i] += cdx / cd * sp;
          enemies.z[i] += cdz / cd * sp;
        }
        capCd -= edt;
        if (isFighting() && capCd <= 0 && cd < 24) {
          capAtk = cd >= CAP.charge.minD ? 0 : 1;
          capPhase = 1;
          capT = capAtk === 0 ? CAP.charge.windup : CAP.sweep.windup;
          sfx('capwind'); // 構えの音 (I23)
        }
      } else if (capPhase === 1) {
        // 構え: 動かない (体を橙に光らせるのは行列の側・I23)
        enemies.yaw[i] = face;
        capT -= edt;
        if (capT <= 0) {
          if (capAtk === 0) {
            // 突進: 構え終えた時の剣士の向きへ一直線に走る (剣士が動けば外れる)。
            // 走る時間は距離に合わせて決める (遠くからでも届く・近ければ短い)。
            if (cd > CAP.charge.cancelD) { capPhase = 0; capCd = 0.6; } // 遠すぎたら取り消し
            else {
              capPhase = 2;
              capT = Math.min(0.9, Math.max(0.3, (cd - 1.2) / CAP.charge.speed));
              capHit = false;
              capDirX = cdx / cd; capDirZ = cdz / cd;
              sfx('capcharge');
            }
          } else {
            // 薙ぎ払い: 周り全体が範囲。光の粒の輪と音で出始めることを告げる。
            // 当たりは旋回が始まる瞬間の 1 回 — 回避か範囲外に出時間で避けられる。
            capPhase = 2; capT = CAP.sweep.dur; capHit = false; capSpin = 0;
            spawnCapSweepFx(enemies.x[i], enemies.z[i]);
            sfx('capsweep');
            if (cd < CAP.sweep.radius &&
                !S.invincible && isFighting() && S.hurtT <= 0 && S.dodgeT <= 0 &&
                S.sp.phase === 0) { // I64: 光の解放の最中は傷を受けない
              capHit = true;
              capHurtPlayer(CAP.sweep.damage, enemies.x[i], enemies.z[i]);
            }
          }
        }
      } else if (capPhase === 2) {
        capT -= edt;
        if (capAtk === 0) {
          // 突進中: 一直線に走り、剣士に当たったら 1 回だけ傷 (回避・無敵で防げる)
          const sp = CAP.charge.speed * edt;
          enemies.x[i] += capDirX * sp;
          enemies.z[i] += capDirZ * sp;
          const kr = Math.hypot(enemies.x[i], enemies.z[i]);
          if (kr > WORLD_R + 2) { // 町の外へ出ない
            enemies.x[i] *= (WORLD_R + 2) / kr;
            enemies.z[i] *= (WORLD_R + 2) / kr;
          }
          enemies.yaw[i] = Math.atan2(capDirX, capDirZ);
          // I71 (2 周目): 走っている間に足元から土埃が舞う (既存の粒プール・draw call 増えない)
          capDustAcc += edt;
          if (capDustAcc >= 0.055) {
            capDustAcc = 0;
            for (let n = 0; n < 2; n++) {
              spawnHitFx(enemies.x[i] + (Math.random() - 0.5) * 0.9,
                0.12 + Math.random() * 0.2, enemies.z[i] + (Math.random() - 0.5) * 0.9,
                (Math.random() - 0.5) * 1.2, 0.5 + Math.random() * 0.5,
                (Math.random() - 0.5) * 1.2, 1.6, 0.3 + Math.random() * 0.2, _cAsh);
            }
          }
          if (!capHit && cd < CAP.charge.r &&
              !S.invincible && isFighting() && S.hurtT <= 0 && S.dodgeT <= 0 &&
              S.sp.phase === 0) { // I64: 光の解放の最中は傷を受けない
            capHit = true;
            capHurtPlayer(CAP.charge.damage, enemies.x[i], enemies.z[i]);
            capImpactFx(enemies.x[i], enemies.z[i]); // I71: 着地の衝撃波
          }
        } else {
          // 薙ぎ払い中: 回りながら剣士の方を向く (旋回の見せ方)。当たりは開始時の 1 回。
          capSpin += edt * 15;
          enemies.yaw[i] = face + capSpin;
        }
        if (capT <= 0) {
          capPhase = 3;
          capT = capAtk === 0 ? CAP.charge.recover : CAP.sweep.recover;
          // I71 (2 周目): 突進が外れても止まる時に衝撃波 (地面を響かせる手応え)
          if (capAtk === 0 && !capHit) capImpactFx(enemies.x[i], enemies.z[i]);
        }
      } else {
        // 収め: 動かない (隙間が生まれる)
        enemies.yaw[i] = face;
        capT -= edt;
        if (capT <= 0) { capPhase = 0; capCd = (CAP.atkCd + Math.random() * 0.5) * (capEnraged ? 0.6 : 1); } // I11 (3 周目): 第二相は間隔が縮む
      }
      continue; // 将はふつうの接触ダメージを使わない (上の攻撃が攻撃)
    }
    // 夜の王 (I28・I29): 近づく → 型を選んで構えを見せる → 出す → 収める。
    // 型は 3 つ (闇の衝撃・黒い火の玉・素早い踏み込み)。どの型も構えの間に印を見せる
    // (輪・溜まりの玉・地面の筋印 — 行列と描きの側)。体力が半分を切ると型が変わり兵を呼ぶ。
    if (i === kingIdx) {
      // I29: 体力が半分を切った moment — 型が変わり・暖色に光り・兵を呼ぶ
      if (!kingHalf && kingHp > 0 && kingHp <= KING.hp / 2) kingEnrage();
      // I29: 後半の定期的な呼び (闇の軍が続く)
      if (kingHalf && isFighting()) {
        kingSummonT -= edt;
        if (kingSummonT <= 0) {
          kingSummonT = KING.summonEvery;
          summonKingMinions(KING.summonN);
          sfx('kingroar');
        }
      }
      // I28 (3 周目): オーラ — 王のまわりに暗い火の粉がゆっくり立ちのぼる (既存の粒プール)。
      // 群れの中で王の位置が読める (冠と玉の動き之外的しるし)。後半は熱い赤に。
      kingAuraT -= edt;
      if (kingAuraT <= 0) {
        kingAuraT = kingHalf ? KING3.auraHalfEvery : KING3.auraEvery;
        const aa = Math.random() * Math.PI * 2;
        const ar = 0.8 + Math.random() * KING3.auraR;
        spawnHitFx(enemies.x[i] + Math.sin(aa) * ar, 0.25 + Math.random() * 0.5,
          enemies.z[i] + Math.cos(aa) * ar,
          (Math.random() - 0.5) * 0.3, 0.9 + Math.random() * 0.7, (Math.random() - 0.5) * 0.3,
          -0.2, KING3.auraLife, kingHalf ? _cKingAura2 : _cKingAura);
      }
      const kbd = Math.exp(-KB_DECAY * edt);
      enemies.x[i] += enemies.kbX[i] * edt;
      enemies.z[i] += enemies.kbZ[i] * edt;
      enemies.kbX[i] *= kbd; enemies.kbZ[i] *= kbd;
      const kdx = px - enemies.x[i], kdz = pz - enemies.z[i];
      const kd = Math.hypot(kdx, kdz) || 0.001;
      const face = Math.atan2(kdx, kdz);
      const kSpeed = kingHalf ? KING.speed * 1.35 : KING.speed; // I29: 後半は歩くのも速い
      if (kingPhase === 0) {
        // 近づく: 剣士へゆっくり歩き、間隔が空いたら型を選んで構える
        enemies.yaw[i] = face;
        if (kd > KING.stopR) {
          const sp = kSpeed * edt;
          enemies.x[i] += kdx / kd * sp;
          enemies.z[i] += kdz / kd * sp;
        }
        kingCd -= edt;
        if (isFighting() && kingCd <= 0 && kd < 26) {
          kingAtk = kingPickAttack();
          kingLastAtk = kingAtk;
          kingWindDur = kingAtk === 0 ? KING.windup : (kingAtk === 1 ? KING.ballWindup : KING.dashWindup);
          kingPhase = 1;
          kingT = kingWindDur;
          kingHit = false;
          sfx('kingwind'); // 構えの音 (I28)
        }
      } else if (kingPhase === 1) {
        // 構え: 動かない (体を橙に光らせるのは行列の側)。型の印は描きの側が出る:
        //   闇の衝撃 = 範囲の輪 (kingRing)・火の玉 = 頭に溜まる玉 (kingBallCharge)・
        //   踏み込み = 地面の筋印 (kingDashMark)
        enemies.yaw[i] = face;
        if (kingAtk === 2) {
          // 踏み込み: 構えの間に剣士を追う (筋印も跟着)、終わりに向きを固定する
          kingDirX = kdx / kd; kingDirZ = kdz / kd;
        } else if (kingAtk === 1) {
          // I29 (3 周目): 頭に溜まる玉へ粒が集まる (構えのあいだ玉は動かない —
          // まわりから頭へ届く速さで飛ぶ。溜まりの予知が 2 重になる)
          kingChargeT -= edt;
          if (kingChargeT <= 0) {
            kingChargeT = KING3.chargeEvery;
            const ca = Math.random() * Math.PI * 2;
            const cr = KING3.chargeR * (0.75 + Math.random() * 0.5);
            const hy = 2.9 * KING.scale;
            spawnHitFx(enemies.x[i] + Math.sin(ca) * cr, hy + (Math.random() - 0.5) * 1.2,
              enemies.z[i] + Math.cos(ca) * cr,
              -Math.sin(ca) * cr / KING3.chargeLife, (Math.random() - 0.5) * 0.6,
              -Math.cos(ca) * cr / KING3.chargeLife, 0, KING3.chargeLife,
              kingHalf ? _cKingAura2 : _cHitSpark2);
          }
        }
        kingT -= edt;
        if (kingT <= 0) {
          if (kingAtk === 0) {
            // 闇の衝撃 (薙ぎ払い): 周り全体が範囲。光の粒の輪と音で出始めることを告げる。
            kingPhase = 2; kingT = KING.sweepDur; kingHit = false; kingSpin = 0;
            kingRingFlash = 0.45;
            spawnKingSweepFx(enemies.x[i], enemies.z[i]);
            // I29 (3 周目): 薙ぎ払った所に残光の輪が残る (固定半径 — 広がらない)
            spawnFxRing(enemies.x[i], enemies.z[i], 0xff5a3c,
              KING.sweepR * 0.8, KING.sweepR * 0.8, 0.9, 0.3, 0.06);
            kingSpinFxT = 0; // I29 (3 周目): 旋回の火花はすぐ始まる
            sfx('kingsweep');
            startShake(0.14, 0.3);
            if (kd < KING.sweepR &&
                !S.invincible && isFighting() && S.hurtT <= 0 && S.dodgeT <= 0 &&
                S.sp.phase === 0) { // I64: 光の解放の最中は傷を受けない
              kingHit = true;
              kingHurtPlayer(KING.damage, enemies.x[i], enemies.z[i]);
            }
          } else if (kingAtk === 1) {
            // 黒い火の玉: 剣士めがけて玉を放つ (横にずれると避けられる)
            kingPhase = 2; kingT = KING.ballFollow; kingHit = false;
            const baseA = Math.atan2(kdx, kdz);
            for (let b = 0; b < KING.ballCount; b++) {
              const off = (b - (KING.ballCount - 1) / 2) * KING.ballSpread;
              spawnKball(enemies.x[i] + Math.sin(baseA + off) * 2.0, 1.5,
                enemies.z[i] + Math.cos(baseA + off) * 2.0, px, pz, off);
            }
            // I29 (3 周目): 放つ moment — 足元に輪が開き火花が散る (玉の発射が見える)
            spawnFxRing(enemies.x[i], enemies.z[i], C_TOUKA, 1.0, 4.2, 0.5, 0.4, 0);
            for (let n = 0; n < 6; n++) {
              const la = Math.random() * Math.PI * 2;
              spawnHitFx(enemies.x[i], 1.6 + Math.random(), enemies.z[i],
                Math.sin(la) * 3.4, 1.2 + Math.random() * 1.6, Math.cos(la) * 3.4,
                4.0, 0.28, n % 2 === 0 ? _cHitSpark : _cHitSpark2);
            }
            sfx('kingball');
            startShake(0.08, 0.2);
          } else {
            // 素早い踏み込み: 固定した向きへ素早く突進する (筋印は出し終わるまで残る)
            kingPhase = 2; kingT = KING.dashDur; kingDashHit = false;
            sfx('kingdash');
            startShake(0.1, 0.25);
          }
        }
      } else if (kingPhase === 2) {
        if (kingAtk === 0) {
          // 薙ぎ払い中: 回りながら剣士の方を向く (旋回の見せ方)。当たりは開始時の 1 回。
          kingSpin += edt * 12;
          enemies.yaw[i] = face + kingSpin;
          // I29 (3 周目): 旋回の範囲に沿って闇の火花が散る (既存の粒プール)
          kingSpinFxT -= edt;
          if (kingSpinFxT <= 0) {
            kingSpinFxT = KING3.spinSparkEvery;
            const sa = Math.random() * Math.PI * 2;
            const sr = 2.0 + Math.random() * (KING.sweepR - 2.5);
            spawnHitFx(enemies.x[i] + Math.sin(sa) * sr, 0.5 + Math.random() * 1.2,
              enemies.z[i] + Math.cos(sa) * sr,
              Math.sin(sa) * 2.2, 1.6 + Math.random(), Math.cos(sa) * 2.2,
              3.5, 0.3, Math.random() < 0.5 ? _cHitSpark : _cKingAura);
          }
        } else if (kingAtk === 1) {
          // 火の玉: 動いて向く (短い隙間 — 近付く好機)
          enemies.yaw[i] = face;
        } else {
          // 踏み込み中: 固定した向きへ走る (町の外へ出されない)
          const sp = KING.dashSpeed * edt;
          enemies.x[i] += kingDirX * sp;
          enemies.z[i] += kingDirZ * sp;
          const kr = Math.hypot(enemies.x[i], enemies.z[i]);
          if (kr > WORLD_R + 2) {
            enemies.x[i] *= (WORLD_R + 2) / kr;
            enemies.z[i] *= (WORLD_R + 2) / kr;
          }
          enemies.yaw[i] = Math.atan2(kingDirX, kingDirZ);
          // 足元の土埃 (既存の粒プール・灰の色)
          spawnHitFx(enemies.x[i], 0.3, enemies.z[i],
            (Math.random() - 0.5) * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2,
            4.0, 0.3, _cAsh);
          // 当たり: 剣士を通りかかった時 1 回だけ (回避か範囲外で避けられる)
          if (!kingDashHit && kd < KING.dashR &&
              !S.invincible && isFighting() && S.hurtT <= 0 && S.dodgeT <= 0 &&
              S.sp.phase === 0) { // I64: 光の解放の最中は傷を受けない
            kingDashHit = true;
            kingHurtPlayer(KING.dashDamage, enemies.x[i], enemies.z[i]);
            startShake(0.12, 0.25);
          }
        }
        kingT -= edt;
        if (kingT <= 0) {
          if (kingAtk === 2) {
            // I29 (3 周目): 踏み込みの着地点に残光の輪 (固定半径 — 広がらない) と土埃
            spawnFxRing(enemies.x[i], enemies.z[i], 0xff5a3c,
              KING3.landGlowR, KING3.landGlowR, 0.85, 0.32, 0);
            for (let n = 0; n < 5; n++) {
              const la = Math.random() * Math.PI * 2;
              spawnHitFx(enemies.x[i], 0.35, enemies.z[i],
                Math.sin(la) * (1.6 + Math.random() * 1.6), 0.9 + Math.random(),
                Math.cos(la) * (1.6 + Math.random() * 1.6), 4.0, 0.3, _cAsh);
            }
          }
          kingPhase = 3;
          kingT = kingAtk === 0 ? KING.recover : (kingAtk === 1 ? 0.7 : KING.dashRecover);
        }
      } else {
        // 収め: 動かない (隙間が生まれる)
        enemies.yaw[i] = face;
        kingT -= edt;
        if (kingT <= 0) {
          kingPhase = 0;
          kingCd = (kingHalf ? KING.halfCd : KING.cd) + Math.random() * 0.6;
        }
      }
      continue; // 夜の王もふつうの接触ダメージを使わない
    }
    // 大きな魔物 (I26): 近づく → 地面に範囲の印 (約 1 秒) → 叩く → 収め。
    // 叩く前に剣士の位置へ印を出す — 印の外か、叩く moment までには外に出ていれば
    // 当たらない (回避・無敵・光の解放でも防げる)。強攻撃 (K) でひるむ (stunT)。
    if (enemies.kind[i] === 3) {
      const kbd = Math.exp(-KB_DECAY * edt);
      enemies.x[i] += enemies.kbX[i] * edt;
      enemies.z[i] += enemies.kbZ[i] * edt;
      enemies.kbX[i] *= kbd; enemies.kbZ[i] *= kbd;
      const br = Math.hypot(enemies.x[i], enemies.z[i]);
      if (br > WORLD_R + 4) {
        enemies.x[i] *= (WORLD_R + 4) / br; enemies.z[i] *= (WORLD_R + 4) / br;
        enemies.kbX[i] = 0; enemies.kbZ[i] = 0;
      }
      const bdx = px - enemies.x[i], bdz = pz - enemies.z[i];
      const bd = Math.hypot(bdx, bdz) || 0.001;
      const face = Math.atan2(bdx, bdz);
      if (enemies.stunT[i] > 0) {
        // ひるみ (I26): 強攻撃 — 構えを中断して止まり、剣士の方を向く
        enemies.stunT[i] -= edt;
        if (enemies.bPhase[i] === 1) { enemies.bPhase[i] = 0; enemies.bCd[i] = Math.max(enemies.bCd[i], 1.2); }
        enemies.yaw[i] = face;
        continue;
      }
      if (enemies.bPhase[i] === 0) {
        // 接近: 剣士へ歩いて、届く距离まで来たら構え始める
        enemies.yaw[i] = face;
        if (bd > BRUTE.stopR) {
          const sp = enemies.speed[i] * edt;
          enemies.x[i] += bdx / bd * sp;
          enemies.z[i] += bdz / bd * sp;
        }
        enemies.bCd[i] -= edt;
        if (isFighting() && enemies.bCd[i] <= 0 && bd < 13) {
          // 構え: 剣士の位置へ地面に範囲の印を出す (約 1 秒 — 行列の側が描く)
          enemies.bPhase[i] = 1;
          enemies.bT[i] = BRUTE.markDur;
          enemies.bMarkX[i] = px; enemies.bMarkZ[i] = pz;
          enemies.bHit[i] = 0;
          sfx('brutewind', enemies.x[i], enemies.z[i]);
        }
      } else if (enemies.bPhase[i] === 1) {
        // 印が出ているあいだ: 動かないで剣士の方を向く (身じろぎは行列の側)
        enemies.yaw[i] = face;
        enemies.bT[i] -= edt;
        if (enemies.bT[i] <= 0) {
          // 叩く: 印の範囲内に剣士いれば傷 (回避・無敵・全局の間隔・光の解放で防げる)
          enemies.bPhase[i] = 2;
          enemies.bT[i] = 0.45;
          bruteSlamFx(enemies.bMarkX[i], enemies.bMarkZ[i]);
          const mdx = px - enemies.bMarkX[i], mdz = pz - enemies.bMarkZ[i];
          if (mdx * mdx + mdz * mdz < BRUTE.markR * BRUTE.markR &&
              !S.invincible && isFighting() &&
              S.touchGlobalCd <= 0 && S.hurtT <= 0 && S.dodgeT <= 0 &&
              S.sp.phase === 0) { // I64: 光の解放の最中は傷を受けない
            enemies.bHit[i] = 1;
            capHurtPlayer(BRUTE.slamDamage, enemies.bMarkX[i], enemies.bMarkZ[i]);
          }
        }
      } else if (enemies.bPhase[i] === 2) {
        // 叩きつけのあいだ: 動かない (重い腕の余韻)
        enemies.bT[i] -= edt;
        if (enemies.bT[i] <= 0) { enemies.bPhase[i] = 3; enemies.bT[i] = BRUTE.recover; }
      } else {
        // 収め: 少し隙が生まれる (終わったら接近へ戻る)
        enemies.yaw[i] = face;
        enemies.bT[i] -= edt;
        if (enemies.bT[i] <= 0) {
          enemies.bPhase[i] = 0;
          enemies.bCd[i] = BRUTE.atkCd + Math.random() * 0.8;
        }
      }
      continue; // 大きな魔物もふつうの接触ダメージを使わない
    }
    // 歩く (I12): 剣士を囲む — 近くの数体だけが順に構えて斬りかかり、
    // 他の兵は少し離れた輪を回る。一部の兵 (target=1) は塔へ向かう (I09)。
    const dpx = px - enemies.x[i], dpz = pz - enemies.z[i];
    const dp = Math.hypot(dpx, dpz) || 0.001;
    enemies.atkCd[i] -= edt;
    // 盾兵のひるみ (I22): 盾が崩れていて攻撃も移動もできない (盾は行列の側で垂れる)。
    // ひるんでいる間は通常攻撃で倒せる。終わると盾が戻る。
    if (enemies.stunT[i] > 0) {
      enemies.stunT[i] -= edt;
      enemies.yaw[i] = Math.atan2(dpx, dpz); // 剣士の方を向く (盾は上げられない)
      continue;
    }
    // I08 (3 周目): 当たってよろめき — 後ろへ流され (kb) ながら短いあいだ歩かずに止まる。
    // 剣士の当たりが「敵を後ろへ飛ばす」手応えになる (倒した時の吹き飛ばしと同じ向き)。
    // よろめきのあいだは攻撃も出ない (構えの最中でも中断 — 当たった兵が返してこない)。
    if (enemies.hitT[i] > 0) {
      enemies.hitT[i] -= edt;
      const kbd = Math.exp(-KB_DECAY * edt);
      enemies.x[i] += enemies.kbX[i] * edt;
      enemies.z[i] += enemies.kbZ[i] * edt;
      enemies.kbX[i] *= kbd; enemies.kbZ[i] *= kbd;
      enemies.yaw[i] = Math.atan2(dpx, dpz); // 剣士の方を向く (よろめき)
      continue;
    }
    // 弓兵 (I20): 間隔を保ちながら矢を撃つ。囲みにも塔にも加わらない。
    // 構えて光る (目印) → 火の矢を撃つ (見える速さ・移動や回避でよけられる)。
    if (enemies.kind[i] === 1) {
      enemies.yaw[i] = Math.atan2(dpx, dpz);
      if (enemies.mode[i] === 0) {
        // 動き: 遠い → 近づく、近い → 下がる、あいだ → ゆっくり横へ回る
        let mx, mz;
        if (dp > ARCH.standoffMax) { mx = dpx / dp; mz = dpz / dp; }
        else if (dp < ARCH.standoffMin) { mx = -dpx / dp; mz = -dpz / dp; }
        else {
          enemies.slot[i] += enemies.orbit[i] * edt * 0.5;
          mx = -dpz / dp * enemies.orbit[i];
          mz = dpx / dp * enemies.orbit[i];
        }
        const sp = enemies.speed[i] * edt;
        enemies.x[i] += mx * sp;
        enemies.z[i] += mz * sp;
        // 間隔が空いていて範囲内 → 構え始める (撃つ前に光る)
        if (isFighting() && dp <= ARCH.range && enemies.atkCd[i] <= 0) {
          enemies.mode[i] = 1;
          enemies.atkT[i] = ARCH.windup;
          sfx('archwind', enemies.x[i], enemies.z[i]); // I20 (3 周目): 弦を引くやわらかな音
        }
      } else if (enemies.mode[i] === 1) {
        // 構え: 動かない (体を橙に光らせるのは行列の側の instanceColor)
        enemies.atkT[i] -= edt;
        if (enemies.atkT[i] <= 0) {
          enemies.mode[i] = 2;
          enemies.atkT[i] = ARCH.recover;
          if (isFighting()) {
            // 撃つ: 今の剣士の位置へ (少しspread・動く・回避でよけられる)
            const sy = Math.sin(enemies.yaw[i]), cy = Math.cos(enemies.yaw[i]);
            spawnArrow(enemies.x[i] + sy * 0.45, 1.25, enemies.z[i] + cy * 0.45, px, pz);
            sfx('bow', enemies.x[i], enemies.z[i]); // I31 2 周目: 撃った弓兵の位置から
          }
        }
      } else {
        // 収め: 動かない。終わったら新しい間隔で動き直す
        enemies.atkT[i] -= edt;
        if (enemies.atkT[i] <= 0) {
          enemies.mode[i] = 0;
          enemies.atkCd[i] = ARCH.cdMin + Math.random() * (ARCH.cdMax - ARCH.cdMin);
          if (Math.random() < 0.4) enemies.orbit[i] *= -1;
        }
      }
      continue; // 弓兵はふつうの接触ダメージも塔の取り付きもしない
    }
    if (enemies.target[i] === 1) {
      const dx = -enemies.x[i], dz = -enemies.z[i];
      const d = Math.hypot(dx, dz);
      if (d > ENEMY.towerStopR) {
        // 塔へ歩く
        const sp = enemies.speed[i] * edt;
        enemies.x[i] += dx / d * sp;
        enemies.z[i] += dz / d * sp;
        enemies.yaw[i] = Math.atan2(dx, dz);
      } else {
        // 塔に取り付く: 台定の外で間隔を置いて塔を傷つける (剣士も同時に傷つけられないよう同じ atkCd)
        enemies.yaw[i] = Math.atan2(-enemies.x[i], -enemies.z[i]);
        if (enemies.atkCd[i] <= 0) {
          enemies.atkCd[i] = ENEMY.towerHitCd;
          if (!S.invincible && isFighting()) {
            S.towerHp -= ENEMY.towerDamage;
            S.towerHitT = 0.3; // 炎が少しだけ光る (強い明滅はしない)
            spawnHitFx(enemies.x[i], 1.2 + Math.random() * 1.2, enemies.z[i],
              (Math.random() - 0.5) * 1.5, 1.5 + Math.random() * 1.5, (Math.random() - 0.5) * 1.5,
              5.0, 0.3 + Math.random() * 0.2, _cHitSpark);
            // I09 (4 周目): 塔の傷の欠片 — 胴の沿りを伝わって落ちる錆色の粒 2 つ
            // (HITFX プールの使い回し・新しい mesh は無い)
            for (let m = 0; m < 2; m++) {
              const a = Math.random() * Math.PI * 2;
              const rr = 2.2 + Math.random() * 2.6;
              spawnHitFx(Math.sin(a) * rr, 3.0 + Math.random() * 6.0, Math.cos(a) * rr,
                (Math.random() - 0.5) * 0.7, 0.3 + Math.random() * 0.6, (Math.random() - 0.5) * 0.7,
                7.0, 0.55 + Math.random() * 0.3,
                Math.random() < 0.5 ? _cTowerRust : _cTowerDark);
            }
            // I09 (4 周目): 塔が攻められ始めた时 1 回だけ知らせる (遠くで戦っていても読める)
            if (!S.towerWarned) { S.towerWarned = true; showBanner('塔が 攻められている!'); }
            if (S.towerHp <= 0) { S.towerHp = 0; S.deathCause = 'tower'; gameOver(); }
            sfx('tower', enemies.x[i], enemies.z[i]); // 塔が攻められる音 (I18・I31 2 周目: 取り付いた兵の位置から)
          }
        }
      }
    } else if (enemies.mode[i] === 0) {
      if (enemies.reCd[i] > 0) enemies.reCd[i] -= edt; // I12 (4 周目): 轮换の待ち (輪を回りながら)
      // 囲みの輪の点へ近づく。着いたらゆっくり巡回する (剣士に囲まれ潰れない)
      // I12 (3 周目): 輪は呼吸する — 半径がゆっくり詰まって開く (±breathAmp・周期 約 9.7 秒)。
      // 輪が静止画ではなくなる (剑士には安全: 一番内側でも 4.8 m で斩る届く 2.8 m の外)。
      const brR = enemies.ringR[i] + Math.sin(S.timeSec * SIEGE.breathW + enemies.phase[i]) * SIEGE.breathAmp;
      const gx = px + Math.sin(enemies.slot[i]) * brR;
      const gz = pz + Math.cos(enemies.slot[i]) * brR;
      const gdx = gx - enemies.x[i], gdz = gz - enemies.z[i];
      const gd = Math.hypot(gdx, gdz);
      const sp = enemies.speed[i] * edt;
      if (gd > 0.4) {
        enemies.x[i] += gdx / gd * sp;
        enemies.z[i] += gdz / gd * sp;
      } else {
        // 輪の上を回る (角速度 = 速さ / 半径)
        enemies.slot[i] += enemies.orbit[i] * sp / Math.max(1.5, enemies.ringR[i]);
      }
      if (enemies.kind[i] === 2) {
        // 盾兵 (I22): 旋回が剣士より遅い — 素早く回り込めば横・後ろから当たる。
        // (構え (mode 1) と斬りかかり (mode 2) では従来どおり剣士へ向く)
        const ty = Math.atan2(dpx, dpz);
        let dyaw = ty - enemies.yaw[i];
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const mt = SHLD.turn * edt;
        enemies.yaw[i] += Math.max(-mt, Math.min(mt, dyaw));
      } else {
        enemies.yaw[i] = Math.atan2(dpx, dpz);
      }
    } else if (enemies.mode[i] === 1) {
      // I61 (2 周目): 先に駆け寄り、それから構える。
      // 遠い → 全速で剣士へ走る (構えの時計は進めない — 光は構えの時の目印)。
      // 近い → 止まって 0.5 秒構える (橙に光る・目を大きく — 行列の側)。下がれば斬りは届かない。
      enemies.yaw[i] = Math.atan2(dpx, dpz);
      if (dp > SIEGE.strikeR - 0.3) {
        const sp = enemies.speed[i] * edt;
        enemies.x[i] += dpx / dp * sp;
        enemies.z[i] += dpz / dp * sp;
        if (dp > SIEGE.engageR + 2.5) {
          // 剣士が大きく走ったら追いかけやめて輪へ戻る (剣士が動ける)
          enemies.mode[i] = 0;
        }
      } else {
        // 構え: 0.5 秒、動かないで橙に光らせる (目印)
        // I12 (4 周目): 踏み込みの土埃 — 構いを始めた moment に足元へかすかな粒 2 つ
        // (HITFX プールの使い回し・新しい mesh は無い)。踏み込みが「着いた」絵になる。
        if (enemies.atkT[i] >= SIEGE.windup - 1e-6) {
          for (let m = 0; m < 2; m++) {
            const da = Math.random() * Math.PI * 2;
            spawnHitFx(enemies.x[i] + Math.cos(da) * 0.18, 0.1, enemies.z[i] + Math.sin(da) * 0.18,
              Math.cos(da) * 0.3, 0.5 + Math.random() * 0.4, Math.sin(da) * 0.3,
              2.2, 0.24 + Math.random() * 0.12, _cStepDust);
          }
        }
        enemies.atkT[i] -= edt;
        if (enemies.atkT[i] <= 0) {
          if (enemies.staggerT[i] > 0) {
            // I12 (3 周目): まだ順番待ち — 斬らずに構え続ける (光は最大・windK = 1)。
            // staggerT が尽きたら次のコマで斩る (組の 2 体目は 0.22 秒ずれて着る)。
            enemies.staggerT[i] -= edt;
            enemies.atkT[i] = 0;
          } else {
            enemies.mode[i] = 2;
            enemies.atkT[i] = SIEGE.recover;
            // 斬りかかり: 剣士が範囲内にいて、全局の間隔と無敵時間の内側
            // (回避中 (S.dodgeT > 0) は当たらない・I13)
            if (dp < SIEGE.strikeR && enemies.atkCd[i] <= 0 &&
                S.touchGlobalCd <= 0 && S.hurtT <= 0 && S.dodgeT <= 0 &&
                !S.invincible && isFighting() &&
                S.sp.phase === 0) { // I64: 光の解放の最中は光が剣守る (傷を受けない)
              enemies.atkCd[i] = ENEMY.touchCd;
              S.touchGlobalCd = 0.4;
              S.hurtT = 0.5;
              S.hurtAnimT = 0.35; // 傷を受けた時の体のアニメ (I16)
              S.lanternSw = 0.55; // I16 2周目: 提灯が揺れる impulse
              S.hp -= ENEMY.touchDamage;
              hurtFlash(enemies.x[i] - px, enemies.z[i] - pz); // I109: 斩りかかった兵の側から
              sfx('hurt'); // 傷を受けた音 (I18)
              if (S.hp <= 0) { S.hp = 0; S.deathCause = 'player'; gameOver(); }
            }
          }
        }
      }
    } else {
      // 収め (I12): 一瞬動かない。終わったら新しい輪の点へ戻る
      enemies.atkT[i] -= edt;
      if (enemies.atkT[i] <= 0) {
        enemies.mode[i] = 0;
        // I12 (4 周目): 轮换 — 斬り終えた兵はしばらく再び呼び出せない (組が交代で回る)
        enemies.reCd[i] = SIEGE.reCdMin + Math.random() * (SIEGE.reCdMax - SIEGE.reCdMin);
        enemies.slot[i] = (enemies.slot[i] + 1.7 + Math.random() * 1.2) % (Math.PI * 2);
        enemies.ringR[i] = SIEGE.ringMin + Math.random() * (SIEGE.ringMax - SIEGE.ringMin);
      }
      enemies.yaw[i] = Math.atan2(dpx, dpz);
    }
  }
  // 2) 兵どうしの押し合い (格子で近い兵だけ)
  separateEnemies();
  // 3) 生きている兵の行列を書く (剣士の体にはめり込ませない)
  capCrest.visible = false; // 将の前立は将が生きている間だけ (I23)
  kingCrown.visible = false; kingOrb.visible = false; // 夜の王の冠も同じ (I28)
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    // I32: 間引かれた遠い兵は動いていない — 前のコマの行列のまま (書き込みも飛ばす)
    if (enemies.lodSkip[i]) continue;
    const dx = enemies.x[i] - px, dz = enemies.z[i] - pz;
    const d = Math.hypot(dx, dz);
    if (d < 0.8) {
      if (d > 1e-4) { enemies.x[i] = px + dx / d * 0.8; enemies.z[i] = pz + dz / d * 0.8; }
      else { enemies.x[i] = px + 0.8; enemies.z[i] = pz; }
    }
    // 歩く bob (将と夜の王と大きな魔物は大きくゆっくり)
    const isCap = i === captainIdx;
    const isKing = i === kingIdx;
    const isBrute = enemies.kind[i] === 3; // I26: 大きな魔物
    const bigOne = isCap || isKing || isBrute;
    let sc = isKing ? KING.scale : isCap ? CAP.scale : isBrute ? BRUTE.scale : 1;
    const pulsing = bigOne && (isKing ? kingPhase === 1
      : isBrute ? (enemies.bPhase[i] === 1 || enemies.bPhase[i] === 2) // I26: 構えと叩きのあいだ
      : capPhase === 1);
    const pulse = pulsing ? 1 + Math.sin(S.timeSec * 16) * 0.04 : 1; // 構えの身じろぎ
    // I17 (3 周目): 歩きの速さを実例ごとに少し変える (GPU の spd と同じ式 —
    // 兵の bob が同期しない)。兵は 2 倍の周波数で上下 (cos 2× — 一歩ごとに
    // 2 回体が上下して実際の歩き方に近い)。将と夜の王は前の週のゆっくりした bob のまま。
    const walkSpd = bigOne ? 3.5 : 6.2 + ((enemies.phase[i] * 0.6180339887) % 1) * 1.6;
    const bob = bigOne
      ? Math.sin(S.timeSec * 3.5 + enemies.phase[i]) * 0.03
      : Math.cos(2 * (S.timeSec * walkSpd + enemies.phase[i])) * 0.034;
    // I12: 構えと斬りかかりの目印 — 体を橙に光らせ (強さは構えの進行度)、少し沈む、目を大きく光らせる
    // I23: 将の構え (突進・薙ぎ払い) も同じ仕組みで橙に光る
    let windK = 0;
    if (isKing) {
      // 夜の王の構え (I28・I29): 将と同じ仕組みで橙に光る (長さは型のもの)
      if (kingPhase === 1) windK = 1 - Math.max(0, kingT) / kingWindDur;
      else if (kingPhase === 2) windK = 1;
      else if (kingPhase === 3) windK = Math.max(0, kingT) / KING.recover * 0.5;
    } else if (isCap) {
      if (capPhase === 1) {
        const wDur = capAtk === 0 ? CAP.charge.windup : CAP.sweep.windup;
        windK = 1 - Math.max(0, capT) / wDur; // 0→1 (終りに近いほど明るい)
      } else if (capPhase === 2) windK = 1;   // 攻撃の最中は一番明るい
      else if (capPhase === 3) windK = Math.max(0, capT) / CAP.recover * 0.5; // 収めの中で消える
    } else if (isBrute) {
      // 大きな魔物の構え (I26): 印が出ているあいだ橙に光る (叩きの moment が一番明るい)
      if (enemies.bPhase[i] === 1) windK = 1 - Math.max(0, enemies.bT[i]) / BRUTE.markDur;
      else if (enemies.bPhase[i] === 2) windK = 1;
      else if (enemies.bPhase[i] === 3) windK = Math.max(0, enemies.bT[i]) / BRUTE.recover * 0.5;
    } else if (enemies.mode[i] !== 0) {
      // 弓兵 (I20) は自分の構え/収めの時間で光る
      const wDur = enemies.kind[i] === 1 ? ARCH.windup : SIEGE.windup;
      const rDur = enemies.kind[i] === 1 ? ARCH.recover : SIEGE.recover;
      windK = enemies.mode[i] === 1
        ? 1 - Math.max(0, enemies.atkT[i]) / wDur  // 0→1 (終りに近いほど明るい)
        : Math.max(0, enemies.atkT[i]) / rDur;     // 斬った瞬間 1 → 収めの中で消える
    }
    if (windK > 0) {
      baseColOf(i, _baseCol);
      _windCol.setRGB(_baseCol.r * (1 + 2.4 * windK), _baseCol.g * (1 + 1.0 * windK), _baseCol.b * 0.8);
      enemyMesh.setColorAt(i, _windCol);
      enemies.tinted[i] = 1;
      flashDirty = true;
      sc *= 1 - 0.07 * windK; // 少し沈める (構えを見せる)
    } else if (enemies.tinted[i]) {
      baseColOf(i, _baseCol);
      enemyMesh.setColorAt(i, _baseCol); // 通常の色 (色違い・将は明るい金紅) へ戻す
      enemies.tinted[i] = 0;
      flashDirty = true;
    }
    // I107 (3 周目): 生き残った当たりも白く光らせる — 従来は死に方のコマ
    // (st === 1) だけで、傷つけて生き残った兵 (I42 の hp 2) は光が見えなかった。
    // 同じ 2 段色相 (白熱 → 暖かの残光 → 基本色) をここでも使う。構えの光より
    // 当たりの方が強い (当たった moment はっきり) — 構えの光は次のコマにまた光る。
    if (enemies.flashT[i] > 0) {
      enemies.flashT[i] -= dt; // このループは edt が無いので dt を使う (遠い兵は lodSkip で止まる)
      const fk = Math.max(0, enemies.flashT[i] / FLASH_TIME);
      const w = Math.pow(fk, 1.4);
      const warmK = 1 - fk;
      baseColOf(i, _baseCol);
      _flashCol.setRGB(
        _baseCol.r * (1 + 3.2 * w),
        _baseCol.g * (1 + (3.2 - 1.35 * warmK) * w),
        _baseCol.b * (1 + (2.4 - 2.0 * warmK) * w));
      enemyMesh.setColorAt(i, _flashCol);
      flashDirty = true;
      // I07 (4 周目): 当たりのパンチ — 当たった moment に体が少し膨らむ (最大 +7%)。
      // 白い光と体の動きが一緒に動く (静止画でも当たりが読める)。fk は 1 → 0 なので
      // 一拍で戻り、群れの中でも剣士の振り一発のはつきる。
      sc *= 1 + 0.07 * fk * fk;
      if (enemies.flashT[i] <= 0) {
        baseColOf(i, _baseCol);
        enemyMesh.setColorAt(i, _baseCol);
        enemies.tinted[i] = 0;
        flashDirty = true;
      }
    }
    _dummy.position.set(enemies.x[i], bob, enemies.z[i]);
    // I17 (3 周目): 横の揺りも実例ごとの速さに合わせる (bob と脚の振りと同じ位相)
    _dummy.rotation.set(0, enemies.yaw[i], Math.sin(S.timeSec * walkSpd + enemies.phase[i]) * 0.06);
    _dummy.scale.set(sc * pulse, sc * pulse, sc * pulse);
    _dummy.updateMatrix();
    enemyMesh.setMatrixAt(i, _dummy.matrix);
    // I66: 歩いている量 (GPU の脚と腕の振り) — 構え/ひるみではゆっくり、 usual は full
    enemyMoveAttr.array[i] = (windK > 0 || enemies.stunT[i] > 0 || enemies.hitT[i] > 0) ? 0.25 : 1; // I08 (3 周目): よろめき中也は脚をゆっくり
    // I23: 将の大兜の前立 — 頭に跟着して向きの方向へ向く (薙ぎ払いの旋回も跟着する)
    if (isCap) {
      capCrest.visible = true;
      const csy = Math.sin(enemies.yaw[i]), ccy = Math.cos(enemies.yaw[i]);
      capCrest.position.set(enemies.x[i] + csy * 0.14 * sc, 1.62 * sc + bob, enemies.z[i] + ccy * 0.14 * sc);
      capCrest.rotation.set(0, enemies.yaw[i], 0);
      capCrest.scale.setScalar(sc * pulse);
    }
    // I28: 夜の王の冠 — 頭に跟着して向きの方向へ向く (玉は少し浮かぶ)
    if (isKing) {
      kingCrown.visible = true;
      kingOrb.visible = true;
      kingCrown.position.set(enemies.x[i], bob, enemies.z[i]);
      kingCrown.rotation.set(0, enemies.yaw[i], 0);
      kingCrown.scale.setScalar(sc * pulse);
      kingOrb.position.set(enemies.x[i], 2.72 * sc * pulse + bob, enemies.z[i]);
    }
    // 眼: 兜の細い横長の切れ目 (赤く光る・構え・斬りの時は大きく光る)
    const eyeS = sc * (1 + 0.7 * windK);
    // I59: 切れ目は兜の前の位置 (兜の中心の前の 0.10 + 半径 0.24 から少しはみ出す)
    const ex = enemies.x[i] + Math.sin(enemies.yaw[i]) * 0.33 * sc;
    const ez = enemies.z[i] + Math.cos(enemies.yaw[i]) * 0.33 * sc;
    _eyeDummy.position.set(ex, 1.46 * sc + bob, ez);
    _eyeDummy.rotation.set(0, enemies.yaw[i], 0);
    _eyeDummy.scale.set(eyeS, eyeS, eyeS);
    _eyeDummy.updateMatrix();
    enemyEyeMesh.setMatrixAt(i, _eyeDummy.matrix);
    // 弓 (I20): 弓兵だけ。右手に持ち、膨らみ (腹) を前へ向ける。
    if (enemies.kind[i] === 1) {
      const sy = Math.sin(enemies.yaw[i]), cy = Math.cos(enemies.yaw[i]);
      _dummy.position.set(
        enemies.x[i] + sy * 0.16 + cy * 0.34,
        1.12 + bob,
        enemies.z[i] + cy * 0.16 - sy * 0.34);
      _dummy.rotation.set(0, enemies.yaw[i], 0);
      _dummy.scale.set(sc, sc, sc);
      _dummy.updateMatrix();
      bowMesh.setMatrixAt(i, _dummy.matrix);
      // 弓兵 3 周目 (I20): 構えのあいだ弦に掛かる光の矢 — 構えの進行度 (windK)
      // で 0.3 → 1 に育ち、撃った moment に消える (火の矢が現れる)。
      if (enemies.mode[i] === 1) {
        const ns = ARCH3.nockScale * (0.3 + 0.7 * windK);
        _dummy.position.set(enemies.x[i] + sy * 0.5, 1.16 + bob, enemies.z[i] + cy * 0.5);
        _dummy.rotation.set(0, enemies.yaw[i], 0);
        _dummy.scale.set(ns, ns, ns);
        _dummy.updateMatrix();
        nockMesh.setMatrixAt(i, _dummy.matrix);
        nockShown[i] = 1;
      } else if (nockShown[i]) {
        hideNock(i);
        nockShown[i] = 0;
      }
    } else if (nockShown[i]) {
      hideNock(i);
      nockShown[i] = 0;
    }
    // 盾 (I22): 盾兵だけ。前の左に持ち、面を前へ向ける。
    // I70 (2 周目): 防いだ時と崩した時だけ盾が光る (instanceColor・普段は白)。
    // 盾が崩れている時 (stunT > 0) は盾が地面に落ち (shldUp → 0)、直ったら上がる。
    if (enemies.kind[i] === 2) {
      const sy = Math.sin(enemies.yaw[i]), cy = Math.cos(enemies.yaw[i]);
      // 上げ下げ: ひるんでいる間 0 へ、終わったら 1 へ (0.2 秒くらい)
      const upTarget = enemies.stunT[i] > 0 ? 0 : 1;
      if (enemies.shldUp[i] !== upTarget) {
        const du = SHLD.upSpeed * dt;
        enemies.shldUp[i] += Math.max(-du, Math.min(du, upTarget - enemies.shldUp[i]));
      }
      // I22 (3 周目): 盾が地面に落ちる moment に埃が立つ (落ちごとに 1 回・
      // 盾が手へ戻ったら目印を消す)。既存の粒プールなので draw call は増えない。
      if (upTarget === 0) {
        if (enemies.shldUp[i] <= SHLD3.dustAt && !enemies.shldDust[i]) {
          enemies.shldDust[i] = 1;
          for (let n = 0; n < SHLD3.dustN; n++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 0.7 + Math.random() * 1.2;
            spawnHitFx(enemies.x[i] + Math.cos(a) * 0.3, 0.12 + Math.random() * 0.12,
              enemies.z[i] + Math.sin(a) * 0.3,
              Math.cos(a) * sp, 0.5 + Math.random() * 0.8, Math.sin(a) * sp,
              3.2, 0.3 + Math.random() * 0.16, _cShldDust);
          }
        }
      } else enemies.shldDust[i] = 0;
      // 盾の光 (防いだ・崩した moment から flashTime で消える)
      // I22 (3 周目): 光が収まったあとも ひるんでいる間は盾が暗い (割れた盾) —
      // 「盾が壊れて仕上げ時」が色でも読める。ひるみが終わると地色へ戻る。
      if (enemies.shldFlashT[i] > 0) {
        enemies.shldFlashT[i] -= dt;
        const fk = Math.max(0, enemies.shldFlashT[i] / SHLD.flashTime);
        _shieldCol.setRGB(1 + 2.6 * fk, 1 + 2.0 * fk, 1 + 1.1 * fk); // 金白く (灯の色)
        shieldMesh.setColorAt(i, _shieldCol);
        shieldColorDirty = true;
        enemies.shldColS[i] = 2;
        if (enemies.shldFlashT[i] <= 0) {
          if (enemies.stunT[i] > 0) {
            _shieldCol.setRGB(SHLD3.crackR, SHLD3.crackG, SHLD3.crackB);
            shieldMesh.setColorAt(i, _shieldCol);
            enemies.shldColS[i] = 1;
          } else {
            shieldMesh.setColorAt(i, _shieldWhite);
            enemies.shldColS[i] = 0;
          }
          shieldColorDirty = true;
        }
      } else if (enemies.stunT[i] > 0) {
        if (enemies.shldColS[i] !== 1) {
          _shieldCol.setRGB(SHLD3.crackR, SHLD3.crackG, SHLD3.crackB);
          shieldMesh.setColorAt(i, _shieldCol);
          enemies.shldColS[i] = 1;
          shieldColorDirty = true;
        }
      } else if (enemies.shldColS[i] !== 0) {
        shieldMesh.setColorAt(i, _shieldWhite); // ひるみ終わり → 盾は地色へ戻る
        enemies.shldColS[i] = 0;
        shieldColorDirty = true;
      }
      const up = enemies.shldUp[i];
      const k = 1 - up; // 0 = 手の中・1 = 地面
      _shieldDummy.position.set(
        enemies.x[i] + sy * (0.40 + 0.12 * k) - cy * (0.32 - 0.22 * k),
        (1.0 + bob) * up + 0.14 * k,
        enemies.z[i] + cy * (0.40 + 0.12 * k) + sy * (0.32 - 0.22 * k));
      _shieldDummy.rotation.set(0.08 * up + 1.5 * k, enemies.yaw[i], 0);
      _shieldDummy.scale.set(sc, sc, sc);
      _shieldDummy.updateMatrix();
      shieldMesh.setMatrixAt(i, _shieldDummy.matrix);
    }
  }
  enemyMesh.instanceMatrix.needsUpdate = true;
  enemyEyeMesh.instanceMatrix.needsUpdate = true;
  bowMesh.instanceMatrix.needsUpdate = true;
  nockMesh.instanceMatrix.needsUpdate = true; // I20 (3 周目): 掛けた光の矢
  enemyMoveAttr.needsUpdate = true; // I66: 歩いている量 (400  floats — 重さにならない)
  if (flashDirty) enemyMesh.instanceColor.needsUpdate = true;
  if (shieldColorDirty) { shieldMesh.instanceColor.needsUpdate = true; shieldColorDirty = false; } // I70
  // 波 (I11・I60): 生きている敵が 100 を下回ったら、次の波が列ごとに
  // 門や通りの奥からやってくる。将が出ている間は新しい波は来ない。
  updateWaveQueue(dt);
}

// ---------- 剣士の更新 ----------
function updatePlayer(dt) {
  // 傷を受けた後の無敵 (I09) と 傷のアニメ (I16)
  if (S.hurtT > 0) S.hurtT -= dt;
  if (S.hurtAnimT > 0) S.hurtAnimT -= dt;
  // 移動 (カメラ基準)
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (S.sp.phase > 0) { ix = 0; iz = 0; } // 必殺の最中は立ち止まって見せる (I15)
  const moving = (ix !== 0 || iz !== 0);
  let tvx = 0, tvz = 0;
  if (moving) {
    const cy = Math.cos(S.camYaw), sy = Math.sin(S.camYaw);
    // カメラの注視方向 (画面の奥) = (-sin, -cos)
    let mx = (-sy * iz) + (cy * ix);
    let mz = (-cy * iz) + (-sy * ix);
    const l = Math.hypot(mx, mz);
    mx /= l; mz /= l;
    tvx = mx * PLAYER.speed; tvz = mz * PLAYER.speed;
    const targetYaw = Math.atan2(mx, mz);
    let dy = targetYaw - player.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    player.rotation.y += dy * Math.min(1, dt * 12);
  }
  // 目標速度へ加速度で近づく (走り出し 0.25 秒・止まり 0.2 秒で滑らか — I03)
  const dvx = tvx - S.velX, dvz = tvz - S.velZ;
  const dl = Math.hypot(dvx, dvz);
  const maxDv = (moving ? PLAYER.accel : PLAYER.decel) * dt;
  if (dl <= maxDv || dl === 0) { S.velX = tvx; S.velZ = tvz; }
  else { S.velX += dvx / dl * maxDv; S.velZ += dvz / dl * maxDv; }
  // I03: 加速・減速への slight な胴の傾き (走り出しと止まりの着地が見える)
  const _lfx = Math.sin(player.rotation.y), _lfz = Math.cos(player.rotation.y);
  const leanAcc = Math.max(-1, Math.min(1, (dvx * _lfx + dvz * _lfz) / PLAYER.accel)) * 0.05;
  // 前転びの速度は指数的に減衰
  const ld = Math.exp(-LUNGE_DECAY * dt);
  S.lungeX *= ld; S.lungeZ *= ld;
  player.position.x += (S.velX + S.lungeX) * dt;
  player.position.z += (S.velZ + S.lungeZ) * dt;
  // 回避 (I13): 短く素早く移動し、その間は傷を受けない。光の残像を残す。
  if (S.dodgeCd > 0) S.dodgeCd -= dt;
  if (S.dodgeT > 0) {
    S.dodgeT -= dt;
    // I13 (3 周目): バースト曲線 — 出だしが速く、終りにかけて滑らかに減速する
    // (平均 1.0 なので総距離は従来と同じ。跳ねるように出て、すべるように止まる)
    const dm = DODGE.lo + (DODGE.hi - DODGE.lo) * Math.max(0, S.dodgeT / DODGE.dur);
    player.position.x += S.dodgeX * DODGE.speed * dm * dt;
    player.position.z += S.dodgeZ * DODGE.speed * dm * dt;
    // I13 (3 周目): 回避の途中で少しだけ方向を変えられる (入力がある時だけ・
    // 上限 DODGE.steer rad/s — 0.28 秒で約 42° まで。自由movement にはならない)
    let dix = 0, diz = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) diz += 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) diz -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dix += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dix -= 1;
    if (dix !== 0 || diz !== 0) {
      const dcy = Math.cos(S.camYaw), dsy = Math.sin(S.camYaw);
      let dmx = (-dsy * diz) + (dcy * dix);
      let dmz = (-dcy * diz) + (-dsy * dix);
      const dl2 = Math.hypot(dmx, dmz) || 1;
      dmx /= dl2; dmz /= dl2;
      const curA = Math.atan2(S.dodgeX, S.dodgeZ);
      const tgtA = Math.atan2(dmx, dmz);
      let dda = tgtA - curA;
      while (dda > Math.PI) dda -= Math.PI * 2;
      while (dda < -Math.PI) dda += Math.PI * 2;
      const maxA = DODGE.steer * dt;
      if (Math.abs(dda) <= maxA) { S.dodgeX = dmx; S.dodgeZ = dmz; }
      else {
        const na = curA + Math.sign(dda) * maxA;
        S.dodgeX = Math.sin(na); S.dodgeZ = Math.cos(na);
      }
    }
    // 回避の向きへ素早く向く
    const targetYaw = Math.atan2(S.dodgeX, S.dodgeZ);
    let dyaw = targetYaw - player.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    player.rotation.y += dyaw * Math.min(1, dt * 18);
    // 残像 (路縁の光の影) — I62: 密に (0.04 秒ごと)
    S.dodgeGhostAcc += dt;
    if (S.dodgeGhostAcc >= DODGE.ghostEvery) {
      S.dodgeGhostAcc = 0;
      // I13 (4 周目): 明るさは速さに従う — 出だしの速い残像は明るく、減速の
      // 終りの残像は薄い (バースト曲線が残像にも見える)
      spawnGhost(player.position.x, player.position.z, player.rotation.y, 0.45 + 0.55 * dm / DODGE.hi);
    }
    // I62: 通った道に残る光の粒 (足元の光のしっぽ・既存の粒プール)
    S.dodgeTrailAcc += dt;
    if (S.dodgeTrailAcc >= DODGE.trailEvery) {
      S.dodgeTrailAcc = 0;
      spawnHitFx(player.position.x - S.dodgeX * 0.3 + (Math.random() - 0.5) * 0.4,
        0.2 + Math.random() * 0.5,
        player.position.z - S.dodgeZ * 0.3 + (Math.random() - 0.5) * 0.4,
        -S.dodgeX * (0.4 + Math.random() * 0.5), 0.5 + Math.random() * 0.7,
        -S.dodgeZ * (0.4 + Math.random() * 0.5),
        1.2, 0.26 + Math.random() * 0.14, _cDodge);
    }
    if (S.dodgeT <= 0) {
      // I62: 着地の粒 5 (回避の終わりの目印)
      // I13 (3 周目): 着地点に路縁の光の輪 (既存の輪プール 4 つの使い回し —
      // 表示中の 0.42 秒だけ draw call +1。新しいメッシュは無い)
      spawnFxRing(player.position.x, player.position.z, C_ROEN, 0.45, 2.3, 0.42, 0.3, 0);
      for (let n = 0; n < 5; n++) {
        const a = Math.random() * Math.PI * 2;
        spawnHitFx(player.position.x + Math.cos(a) * 0.25,
          0.2 + Math.random() * 0.3, player.position.z + Math.sin(a) * 0.25,
          Math.cos(a) * (0.8 + Math.random() * 0.8), 0.6 + Math.random() * 0.6,
          Math.sin(a) * (0.8 + Math.random() * 0.8),
          1.6, 0.24 + Math.random() * 0.12, _cDodge);
      }
      // I13 (4 周目): 着地の土埃 — 着いた moment に足元へ蹴られるかすかな粒 2 つ
      for (let n = 0; n < 2; n++) {
        const a = Math.random() * Math.PI * 2;
        spawnHitFx(player.position.x + Math.cos(a) * 0.2, 0.08 + Math.random() * 0.12,
          player.position.z + Math.sin(a) * 0.2,
          Math.cos(a) * 0.4, 0.4 + Math.random() * 0.35, Math.sin(a) * 0.4,
          2.2, 0.2 + Math.random() * 0.12, _cStepDust);
      }
    }
  }
  // 範囲制限 (外周と塔の周り・前転びでも効くように移動のすぐ外)
  const r = Math.hypot(player.position.x, player.position.z);
  if (r > WORLD_R) {
    player.position.x *= WORLD_R / r;
    player.position.z *= WORLD_R / r;
  } else if (r < 8 && r > 0.001) {
    player.position.x *= 8 / r;
    player.position.z *= 8 / r;
  }
  // 部品のアニメ (I16): 脚 (太腿 + 脛)・胴の傾きと上下・襟裾のなびき・腕
  const spd = Math.hypot(S.velX, S.velZ);
  const ratio = Math.min(1, spd / PLAYER.speed);
  if (moving) S.walkT += dt * 10 * (0.5 + 0.5 * ratio);
  const sw = Math.sin(S.walkT);
  // I16 2周目: 立ちの係数 (立って斬っていない時 — 襟裾と提灯の ゆるい揺れに使う)
  const idleK = (!moving && S.atk.t < 0 && S.heavy.phase === 0 && S.sp.phase === 0) ? 1 : 0;
  const et = clock.elapsedTime;
  // 脚: 太腿が振れ、前に振る時に脛が曲がる (走る時に膝が見える)
  // I16 2周目: 足も脛に跟着する (膝が持ち上がる時につま先が下を向く — 足 sabaki が見える)
  playerParts.legL.rotation.x = -sw * 0.55 * ratio;
  playerParts.legR.rotation.x = sw * 0.55 * ratio;
  playerParts.shinL.rotation.x = Math.max(0, -Math.sin(S.walkT - 1.0)) * 0.85 * ratio;
  playerParts.shinR.rotation.x = Math.max(0, Math.sin(S.walkT - 1.0)) * 0.85 * ratio;
  playerParts.footL.rotation.x = -playerParts.shinL.rotation.x * 0.6;
  playerParts.footR.rotation.x = -playerParts.shinR.rotation.x * 0.6;
  // 胴: 走る時に前傾して上下に摇れる。止まっている時はゆっくり呼吸する
  // I16 2周目: 肩が脚と逆へ少し揺れる (走りが生き生きする)
  const T = playerParts.torso;
  T.rotation.x = 0.14 * ratio + leanAcc; // I03: 加速/減速の傾きを足す
  T.rotation.y = sw * 0.06 * ratio;
  T.position.y = TORSO_Y + Math.abs(sw) * 0.045 * ratio;
  if (!moving && S.atk.t < 0 && S.heavy.phase === 0 && S.sp.phase === 0) {
    T.position.y += Math.sin(et * 1.7) * 0.012;
  }
  // 襟裾: うしろでなびく (走っている時はより水平に・止まっている時もゆるく摇れる)
  // I16 2周目: 下の節が上の節を遅れて追う (先が波打つ)
  playerParts.scarfTail.rotation.x = 0.4 + ratio * 0.75 +
    Math.sin(S.walkT * 1.6) * 0.16 * (0.35 + ratio * 0.65) +
    Math.sin(et * 1.1) * 0.06 * idleK;
  playerParts.scarfTail.rotation.z = Math.sin(S.walkT * 2.2 + 1.0) * 0.2 * (0.4 + ratio * 0.6) +
    Math.sin(et * 0.9 + 2.0) * 0.08 * idleK;
  playerParts.scarfTail2.rotation.x = 0.12 +
    Math.sin(S.walkT * 1.6 - 1.2) * 0.24 * (0.3 + ratio * 0.7) +
    Math.sin(et * 1.1 - 0.7) * 0.09 * idleK;
  playerParts.scarfTail2.rotation.z = Math.sin(S.walkT * 2.2 - 0.9) * 0.3 * (0.35 + ratio * 0.65) +
    Math.sin(et * 0.9 + 1.2) * 0.1 * idleK;
  // 腰の提灯 (I16 2周目): 振り子が揺れる (走る時は脚と逆へ・止まっている時もゆるく —
  // S.lanternSw は傷・斬り・回避の impulse で、指数的に減衰する)
  S.lanternSw *= Math.exp(-4.5 * dt);
  if (S.lanternSw < 0.001) S.lanternSw = 0;
  const LP = playerParts.lanternPivot;
  LP.rotation.z = Math.sin(S.walkT) * 0.14 * ratio +
    Math.sin(et * 1.3) * 0.05 * idleK + S.lanternSw * 0.5;
  LP.rotation.x = Math.sin(S.walkT * 0.5 + 1.0) * 0.07 * ratio +
    Math.sin(et * 1.1 + 2.0) * 0.04 * idleK + S.lanternSw * 0.3;
  // 灯守の灯 (I16 2周目): 足元の薄い路縁色の光のたまり — ゆるく呼吸する
  playerGlow.material.opacity = 0.14 + Math.sin(et * 2.1) * 0.025 + ratio * 0.03;
  // I16 3周目: 腰の横揺れ (走る時に胴が脚と左右で摇れる — 走りが生き生きする)
  T.rotation.z = Math.sin(S.walkT) * POSE3.hipSway * ratio;
  // I16 3周目: 肩当てが腕に跟着する (走る時にゆるく摇れる・止まれば基にもどる)
  playerParts.sodeL.rotation.z = 0.5 + Math.sin(S.walkT) * POSE3.sodeSwing * ratio;
  playerParts.sodeR.rotation.z = -0.5 - Math.sin(S.walkT) * POSE3.sodeSwing * ratio;
  // I16 3周目: 頭 (首のグループ) — 走る時は前へ傾いて揺れ、止まっている時はゆるく摇れる。
  // 基は每フレームここで作り、攻撃・傷・回避・なぎ払いのブロックが其上に足す
  const H = playerParts.head;
  H.rotation.x = POSE3.headRunLean * ratio + Math.sin(S.walkT * 0.5) * POSE3.headBob * ratio +
    Math.sin(et * POSE3.headIdleW) * 0.03 * idleK;
  H.rotation.y = Math.sin(S.walkT * 0.25) * 0.05 * ratio + Math.sin(et * 0.5 + 1.3) * 0.04 * idleK;
  H.rotation.z = 0;
  // 傷を受けた時の動き (I16): 胴が反って鎧が一瞬だけ赤く光る (0.35 秒)
  // I16 2周目: よろめき — 剣を持つ腕が後方へ跳ね、脚が踏み込み、襟裾が後方へ流れる
  if (S.hurtAnimT > 0) {
    const e = S.hurtAnimT / 0.35;
    T.rotation.x -= 0.5 * e * e;
    T.rotation.y += 0.18 * e;
    playerParts.armorMat.emissiveIntensity = e * e * 0.9;
    playerParts.armR.rotation.x = -0.85 * e;  // 剣の腕が後方へ跳ねる (よろめき)
    playerParts.armR.rotation.z = -0.35 * e;
    playerParts.legL.rotation.x = 0.3 * e;    // 左脚が後ろへ (よろめきの踏み込み)
    playerParts.legR.rotation.x = -0.22 * e;
    playerParts.head.rotation.x -= 0.3 * e;  // I16 3周目: 頭が後ろへ弾ける (被打った所へ顔が引く)
    playerParts.head.rotation.z += 0.12 * e; // I16 3周目: 首が横にも引く (よろめきの揺れ)
    playerParts.scarfTail.rotation.x += 0.4 * e;
    playerParts.scarfTail2.rotation.x += 0.3 * e;
  } else if (playerParts.armorMat.emissiveIntensity !== 0) {
    playerParts.armorMat.emissiveIntensity = 0;
    T.rotation.y = 0; // 傷のひねりを一度だけ戻す (I16)
    playerParts.armR.rotation.z = 0; // I16 2周目: 跳ねた腕も戻す
  }
  // 回避の姿勢 (I16): 低く構えて前に傾き、脚と左腕をしまう (脚と胴を上書き)
  // I16 2周目: 回避する方へ寄り身 (胴が傾く)・剣の腕も胸の前へしまう・襟裾の下の節も流れる
  if (S.dodgeT > 0) {
    const p = Math.min(1, Math.max(0, 1 - S.dodgeT / DODGE.dur));
    const e = Math.sin(p * Math.PI); // 入って出て消える (真ん中が一番)
    T.rotation.x += 0.5 * e;
    T.rotation.z += 0.16 * e; // I16 2周目: 回避する方へ寄り身
    T.position.y -= 0.15 * e;
    playerParts.legL.rotation.x = -0.7 * e;
    playerParts.legR.rotation.x = 0.45 * e;
    playerParts.shinL.rotation.x = 1.15 * e;
    playerParts.shinR.rotation.x = 0.5 * e;
    playerParts.armL.rotation.x = -0.9 * e;
    playerParts.armR.rotation.x = -1.0 * e; // I16 2周目: 剣の腕を胸の前へ (腰を守る)
    playerParts.armR.rotation.z = 0.4 * e;
    playerParts.head.rotation.x += 0.3 * e; // I16 3周目: 頭を掩う (肩へ突っ込む回避の姿勢)
    playerParts.scarfTail.rotation.x += 0.7 * e;
    playerParts.scarfTail2.rotation.x += 0.5 * e; // I16 2周目: 下の節も後方へ流れる
  }

  // 攻撃アニメ (4 段の連続斬り)
  if (S.chainT > 0) {
    S.chainT -= dt;
    if (S.chainT <= 0) { S.chainT = 0; S.atk.stage = 0; } // 遅れたら 1 段目に戻る
  }
  const a = S.atk;
  if (a.t >= 0) {
    const def = curAttacks()[a.stage - 1]; // 武器ごとの振り方 (I18)
    a.t += dt;
    // I03 4 周目: 4 段目の強い踏み込み — 振りのあいだ前への加速度が足わる
    // (踏み込みが当たり moment まで運ばれる。「強く前へ出る」手応え)
    if (def.lungePush && a.t < def.lungeHold) {
      S.lungeX += Math.sin(player.rotation.y) * def.lungePush * dt;
      S.lungeZ += Math.cos(player.rotation.y) * def.lungePush * dt;
    }
    const t = a.t / def.dur;
    if (!a.hitDone && t >= (def.hitAt || 0.45)) {
      resolveAttackHits(def); a.hitDone = true;
      // I24 (3 周目): 旋回払いの残光の輪 — 当たりの moment に地面に路縁の輪が残る
      // (槍だけ・固定半径・広がらない — fxRings のプール)。
      if (def.spin && S.weapon === 'spear') spawnSpinGlow();
      // I30 (3 周目): 大鎌の大旋回の残光の輪 — 灯花の固定半径 + 八重金の 2 本目
      // (槍の路縁の輪とは別の色 — 炎の大鎌の「焼いた所」の絵)。
      if (def.spin && S.weapon === 'scythe') spawnScytheSpinGlow();
    }
    if (t >= 1) {
      a.t = -1;
      hideSpStreak(); // I24 (3 周目): 突き光の筋も戻す
      playerParts.armR.rotation.set(0, 0, 0);
      playerParts.armL.rotation.x = 0;        // 左腕も戻す (I16)
      playerParts.torso.rotation.y = 0;       // 胴のひねりも戻す (I16)
      if (a.heavyQueued) { a.heavyQueued = false; startHeavy(); } // 振りの中から強攻撃へ連結 (I14)
      else if (a.stage >= 4) { a.stage = 0; S.chainT = 0; } // 4 段目のあとは最初から
      else if (a.queued) startAttack(a.stage + 1);    // ためした押下有り → 次の段へ
      else { S.chainT = CHAIN_WINDOW + S.chainBonus; S.chainBonus = 0; } // 窓を開く (I03: 当たった分だけ延びる)
    } else {
      animateArm(a.stage, t, def);
      // I16 2周目: 足 sabaki — 振りの中に剣側の脚を踏み込む (立っていても一歩が出る)
      const stepEnv = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      playerParts.legR.rotation.x = -0.45 * stepEnv;
      playerParts.legL.rotation.x = 0.3 * stepEnv;
      playerParts.shinR.rotation.x = 0.3 * stepEnv;
      playerParts.shinL.rotation.x = 0.45 * stepEnv;
      playerParts.footL.rotation.x = -0.2 * stepEnv;
      playerParts.footR.rotation.x = 0.15 * stepEnv;
      pushTrailSample(); // 振りの中に軌跡の帯を記録する
      // I30 (3 周目): 振りに炎の帯の粒 — 振りのあいだ刃先から炎の粒が立ちのぼる
      // (大鎌だけ・既存の粒プールなので draw call 増えない)。trailHot の炎色の帯の
      // 上に粒が乗って「振りに炎の帯」が粒子でも読める (突きの中に路縁の粒 (I24)
      // と同じ枠 — 大鎌は「炎が帯を追う」絵)。
      if (S.weapon === 'scythe') {
        scTrailT -= dt;
        if (scTrailT <= 0 && t > 0.12 && t < 0.92) {
          scTrailT = SC3.sparkEvery;
          trailTip.getWorldPosition(_tipW);
          const c = Math.random() < 0.5 ? _cHitSpark : _cHitSpark2;
          spawnHitFx(_tipW.x + (Math.random() - 0.5) * 0.16,
            _tipW.y + (Math.random() - 0.5) * 0.16,
            _tipW.z + (Math.random() - 0.5) * 0.16,
            (Math.random() - 0.5) * 0.7, 0.9 + Math.random() * 1.0, (Math.random() - 0.5) * 0.7,
            -0.6, 0.3 + Math.random() * 0.2, c);
        }
      }
      // I24 (2 周目): 突きの中に刃先から路縁の筋の粒 (既存の粒プール・draw call 増えない)。
      // 突き出しの window (t 0.30〜0.62) でだけ出る — 槍が「前へ刺さる」絵になる。
      if (def.thrust && t > 0.3 && t < 0.62) {
        trailTip.getWorldPosition(_tipW);
        const bx = -Math.sin(player.rotation.y), bz = -Math.cos(player.rotation.y);
        for (let n = 0; n < 2; n++) {
          spawnHitFx(_tipW.x + (Math.random() - 0.5) * 0.2,
            _tipW.y + (Math.random() - 0.5) * 0.2,
            _tipW.z + (Math.random() - 0.5) * 0.2,
            bx * (2.2 + Math.random() * 1.6) + (Math.random() - 0.5),
            0.4 + Math.random() * 0.7,
            bz * (2.2 + Math.random() * 1.6) + (Math.random() - 0.5),
            1.2, 0.22 + Math.random() * 0.16, n % 2 === 0 ? _cDodge : _cHitSpark2);
        }
      }
      // I24 (3 周目): 突き光の筋 — 細い光の線が前へ伸びて引かれる (槍だけ・
      // 表示中 draw call +1・普段は隠している)。包絡は突き出しと同じ形 — 明滅させない。
      if (S.weapon === 'spear' && def.thrust) {
        const env = t < 0.3 ? 0 : t < 0.55 ? (t - 0.3) / 0.25 : Math.max(0, 1 - (t - 0.55) / 0.45);
        if (env > 0.01) {
          const sfx2 = Math.sin(player.rotation.y), sfz = Math.cos(player.rotation.y);
          const len = 0.8 + env * (def.range - 0.8);
          spStreak.position.set(player.position.x + sfx2 * 0.55, SP3.streakY, player.position.z + sfz * 0.55);
          spStreak.rotation.y = player.rotation.y;
          spStreak.scale.set(SP3.streakW, 1, len);
          spStreak.material.opacity = env * SP3.streakPeak;
          spStreak.visible = true;
        } else hideSpStreak();
      }
    }
  } else if (S.heavy.phase === 0 && S.sp.phase === 0 && S.dodgeT <= 0 && S.hurtAnimT <= 0) {
    // 走る時に両腕が脚と逆へ振れる (剣を持つ右腕は小さく・左腕は大きく・I16)
    // I16 2周目: 回避と傷の間の腕の姿勢はここで作らない (あのブロックが腕を作る)
    playerParts.armR.rotation.x = Math.sin(S.walkT) * 0.25 * ratio;
    playerParts.armL.rotation.x = -Math.sin(S.walkT) * 0.45 * ratio;
  }

  // 強攻撃 (I14): 構え (0.2 秒・剣を高く挙げる) → 周りを 360° なぎ払う
  const hv = S.heavy;
  if (hv.phase === 1) {
    hv.t += dt;
    const k = Math.min(1, hv.t / HEAVY.windup);
    // 構え: 剣を頭上へ挙げる (ART「攻撃の前に構えを見せる」)
    playerParts.armR.rotation.set(-2.6 * k, 0, 0.35 * k);
    playerParts.torso.rotation.x = -0.18 * k; // 剣を挙げる時に胴が少し反る (I16)
    playerParts.armL.rotation.x = -0.4 * k;   // 左腕も少し後ろへ (I16)
    playerParts.head.rotation.x -= 0.22 * k;  // I16 3周目: 頭が挙げる剣の上を見る (構えが見える)
    if (hv.t >= HEAVY.windup) {
      hv.phase = 2; hv.t = 0; hv.hitDone = false;
      // 少し前へ出る (なぎ払いの勢い)
      S.lungeX += Math.sin(player.rotation.y) * HEAVY.lunge;
      S.lungeZ += Math.cos(player.rotation.y) * HEAVY.lunge;
      spawnHeavyRing(); // 光の輪の目印
      spawnHeavyFx();   // 地面の衝撃波の輪 (I63・範囲とタイミングを見せる)
      sfx('heavy');     // I14 (3 周目): 振りの音 (低く広い払いの風)
    }
  } else if (hv.phase === 2) {
    hv.t += dt;
    const t = Math.min(1, hv.t / HEAVY.dur);
    // 腕を水平に半回転させて一周分見せる (軌跡が輪になる)
    const e = t < 0.6 ? t / 0.6 : 1;
    const ang = -2.7 + e * 5.4;
    // I16 3周目: 続き (follow-through) — 振りの終り (t 0.6〜1.0) で腕と胴を
    // 滑らかに基へ戻す (smoothstep・振りの終わりばねが跳ねない・軌跡の帯も収束する)
    const stl = Math.max(0, (t - POSE3.settleStart) / (1 - POSE3.settleStart));
    const se = stl * stl * (3 - 2 * stl);
    const ang2 = ang * (1 - se);
    playerParts.armR.rotation.set(-0.35 * (1 - se), ang2, 0.15 * (1 - se));
    playerParts.torso.rotation.y = ang2 * 0.2; // 胴も払いについて回る (I16)
    playerParts.torso.rotation.x = 0.12;
    playerParts.head.rotation.y += ang2 * 0.12; // I16 3周目: 頭も払いについて見る
    // I16 2周目: なぎ払いの足腰 — 脚を開いて膝を曲げ、襟裾が外へ流れる
    playerParts.legL.rotation.x = 0.22 * e;
    playerParts.legR.rotation.x = -0.22 * e;
    playerParts.legL.rotation.z = -0.16 * e;
    playerParts.legR.rotation.z = 0.16 * e;
    playerParts.shinL.rotation.x = 0.3 * e;
    playerParts.shinR.rotation.x = 0.3 * e;
    playerParts.scarfTail.rotation.z += 0.4 * e;
    playerParts.scarfTail2.rotation.z += 0.3 * e;
    if (!hv.hitDone && t >= 0.35) { resolveHeavyHits(); hv.hitDone = true; }
    pushTrailSample(); // 軌跡の帯 (輪) を記録する
    if (t >= 1) {
      hv.phase = 0;
      playerParts.armR.rotation.set(0, 0, 0);
      playerParts.torso.rotation.y = 0; // 胴のひねりを戻す (I16)
      playerParts.legL.rotation.z = 0; playerParts.legR.rotation.z = 0; // I16 2周目: 足腰も戻す
    }
  }

  // 必殺 (I15): 構え (剣を高く挙げる・画面はすでに明るくなっている) → 解放 (振り下ろし・
  // 光の輪と柱・範囲内の敵をまとめて倒す)
  const sp = S.sp;
  if (sp.phase === 1) {
    sp.t += dt;
    const k = Math.min(1, sp.t / SPECIAL.charge);
    playerParts.armR.rotation.set(-2.8 * k, 0, 0.2 * k);
    playerParts.torso.rotation.x = -0.25 * k; // 構えで胴を少し反らせる (I16)
    // I15 (3 周目): 収縮の輪 — 構えの時間かけて半径を刃へ収縮させ、不透明度は k² で
    // 立ちのぼる (溜めているが読める)。剣士の位置へ每フレーム追う (構え中でも動ける)。
    {
      const px = player.position.x, pz = player.position.z;
      spChargeRing.position.set(px, 0.12, pz);
      spChargeRing2.position.set(px, 0.15, pz);
      const cr = SPECIAL3.ringR + (SPECIAL3.ringMin - SPECIAL3.ringR) * Math.pow(k, 1.5);
      spChargeRing.scale.set(cr, 1, cr);
      spChargeRing.material.opacity = k * k * SPECIAL3.ringPeak;
      const k2 = Math.min(1, Math.max(0, (sp.t - SPECIAL3.ringDelay2) / (SPECIAL.charge - SPECIAL3.ringDelay2)));
      const cr2 = SPECIAL3.ringR2 + (SPECIAL3.ringMin - SPECIAL3.ringR2) * Math.pow(k2, 1.5);
      spChargeRing2.scale.set(cr2, 1, cr2);
      spChargeRing2.material.opacity = k2 * k2 * SPECIAL3.ringPeak2;
    }
    if (sp.t >= SPECIAL.charge) {
      sp.phase = 2; sp.t = 0;
      spChargeRing.visible = spChargeRing2.visible = false; // 収縮の輪は解放で終わる (広がりの始まる)
      spChargeRing.material.opacity = spChargeRing2.material.opacity = 0;
      S.lanternSw = 0.35; // I16 2周目: 解放で提灯が揺れる
      spawnSpecialFx();      // 光の輪と柱の光
      resolveSpecialHits();  // 周りの広い範囲の敵をまとめて倒す
    }
  } else if (sp.phase === 2) {
    sp.t += dt;
    const t = Math.min(1, sp.t / SPECIAL.release);
    const k = Math.min(1, t * 2.5);
    playerParts.armR.rotation.set(-2.8 + k * 3.1, 0, 0.2 * (1 - k)); // 振り下ろす
    playerParts.torso.rotation.x = 0.3 * k; // 振り下ろしで胴が前へ出る (I16)
    if (t >= 1) {
      sp.phase = 0;
      playerParts.armR.rotation.set(0, 0, 0);
      playerParts.torso.rotation.y = 0;
    }
  }

  // コンボタイム
  if (S.comboT > 0) {
    S.comboT -= dt;
    if (S.comboT <= 0) S.combo = 0;
  }

  // 武器の育ち (I18): 通しの倒した数で替わる (振りの中に替わらない)
  checkWeaponUpgrade();
}

// ---------- カメラ ----------
// I83 (2 周目): カメラの衝突 — 塔・家並み・地面に埋まらない。
//   塔: 円筒 (r TOWER_CAM_R・y < 24)。剣士の頭 → カメラの線分が円筒の中へ入ったら
//       面の手前に置く (剣士が塔に隠れない・カメラが塔の内に入らない)。
//   家並み: 内の面 (r ~57) を超えないよう半径でクランプ (門の目印 r 56 も外)。
//   地面: CAM_MIN_Y より下げない。
const TOWER_CAM_R = 5.6;  // 塔の胴 (下太 r 4.6・石帯 4.35) + 余裕
const HOUSE_CAM_R = 55;   // 家並みの内の面 (r 62 - 奥行き半分 ~5) の手前
const CAM_MIN_Y = 1.2;    // 地面の下げない
// I34 (3 周目): カメラの仕上げ — CAM3 の定数 (I83 の骨格 — 平滑な追尾・Q/E・
//   衝突・寄り・揺れ — はそのまま乗せる)。定数は新しい欄に分離する。
const CAM3 = {
  leadRate: 6,        // 見送り点の平滑化の速さ (1/s) — 回避でも見送り点飛びしない
  breathAmp: 0.045,   // 立ち止まりの呼吸の振幅 (m) — 很小
  breathHz: 0.28,     // 呼吸の周波数 (Hz) — ごくゆっくり (明滅ではない)
  strafeRoll: 0.012,  // 横走りの roll (rad を m/s ごと) — 上限 ±0.02 rad
  focusStop: 0.28,    // 寄りのとき敵の手前で止まる割合 (0 = 敵の位置へ・1 = 動かない)
  focusLookMix: 0.62, // 寄りのとき lookAt を敵へずらす割合 (前は 0.5)
  focusFovDrop: 3.2,  // 寄りのとき fov を狭める量 (度) — 寄りの感じ (滑らかに出入り)
  kickAmp: 6,         // 向きのついた揺れ (amp 1 あたりの速さ m/s)
  kickDecay: 9,       // 向きのついた揺れの減衰の速さ (1/s)
  fovBase: camera.fov, // 基本の視野 (58)
};
let _camLeadX = 0, _camLeadZ = 0; // I34: 平滑化された見送り点 (オフセット)
let _camRoll = 0;                 // I34: 平滑化された横走りの roll
let _camBreathT = 0;              // I34: 呼吸の位相 (秒)
function resolveCameraCollision() {
  const px = player.position.x, py = player.position.y + 1.6, pz = player.position.z;
  let cx = camera.position.x, cy = camera.position.y, cz = camera.position.z;
  // 塔 (剣士は常に円筒の外 — r ≥ 8)。線分と円筒の出入りの小さい根を求める。
  if (cy < 24) {
    const dx = cx - px, dz = cz - pz;
    const a = dx * dx + dz * dz;
    if (a > 1e-6) {
      const b = 2 * (px * dx + pz * dz);
      const c = px * px + pz * pz - TOWER_CAM_R * TOWER_CAM_R;
      const disc = b * b - 4 * a * c;
      if (disc >= 0) {
        const t = (-b - Math.sqrt(disc)) / (2 * a); // 面への入Point (0 < t < 1 ならカメラは円筒の内)
        if (t > 0 && t < 1) {
          const len = Math.sqrt(a);
          const tt = Math.max(0.05, t - 0.6 / len); // 面の 0.6 m 手前 (余裕)
          cx = px + dx * tt;
          cz = pz + dz * tt;
          cy = py + (cy - py) * tt;
        }
      }
    }
  }
  // 家並み (原点からの半径でクランプ)
  const hr = Math.hypot(cx, cz);
  if (hr > HOUSE_CAM_R) {
    const s = HOUSE_CAM_R / hr;
    cx *= s; cz *= s;
  }
  // 地面
  if (cy < CAM_MIN_Y) cy = CAM_MIN_Y;
  camera.position.set(cx, cy, cz);
}
function updateCamera(dt, rawDt) {
  if (S.phase === 'title') {
    // タイトル: 塔を中心にゆっくり周回。
    // I36 (3 周目): 枠を少し広く — 町と敵の群れが画面に入る (塔は真ん中のまま)。
    //   ごくゆっくりの上下の呼吸 (±0.4 m・約 12.6 秒の 1 回 — 明滅ではない)。
    S.camYaw += dt * 0.12;
    const r = 33;
    const h = 12.5 + Math.sin(clock.elapsedTime * 0.5) * 0.4;
    camera.position.set(Math.sin(S.camYaw) * r, h, Math.cos(S.camYaw) * r);
    camera.lookAt(0, 8.5, 0);
    return;
  }
  if (keys.has('KeyQ')) S.camYaw += dt * 2.2;
  if (keys.has('KeyE')) S.camYaw -= dt * 2.2;
  let dist = 7.5, height = 5.2;
  // I45 (2 周目): 引き — 光の解放と夜の王の倒れの時だけ滑らかに少し引く (0 → 峰 → 0)。
  // I45 (3 周目): 包絡を camPullW に (fov の狭めにも使う — 下の else 分支)。
  let camPullW = 0;
  if (camPullT > 0) {
    camPullT -= rawDt;
    const pp = Math.min(1, Math.max(0, 1 - camPullT / camPullDur));
    camPullW = Math.sin(Math.PI * pp); // 滑らかに出入り (明滅させない)
    dist += camPullAmp * camPullW;
    height += camPullAmp * 0.3 * camPullW;
  }
  // I83 (2 周目): 見送り — 目標点を動きの方向へ少し先へ (滑らかに追う)。
  // 先行的な量は上限 2.2 m (最高速 6.5 × 0.3 程度) で走っていても視点が飛びしない。
  // I34 (3 周目): 見送り点を平滑化 — 速度の変化 (回避の始まり・止まり) でも
  //   見送り点が飛びしない (1 - exp(-rawDt × leadRate) でフレームレートに依らない)。
  let lox = S.velX * 0.3, loz = S.velZ * 0.3;
  const leadLen = Math.hypot(lox, loz);
  if (leadLen > 2.2) {
    const s = 2.2 / leadLen;
    lox *= s; loz *= s;
  }
  const kl = 1 - Math.exp(-rawDt * CAM3.leadRate);
  _camLeadX += (lox - _camLeadX) * kl;
  _camLeadZ += (loz - _camLeadZ) * kl;
  const lx = player.position.x + _camLeadX;
  const lz = player.position.z + _camLeadZ;
  const tx = lx + Math.sin(S.camYaw) * dist;
  const tz = lz + Math.cos(S.camYaw) * dist;
  // I83 (2 周目): フレームレートに依らない平滑化 (1 - exp(-dt * rate)) — 30/60/144 fps で同じ追いかたさ。
  const k = 1 - Math.exp(-dt * 7);
  // I34 (3 周目): 呼吸 — 立ち止まっている時だけカメラがごくゆっくり上下する
  //   (振幅 0.045 m・0.28 Hz — 動くほど消える。明滅ではない — ART の点滅の決まりの内)。
  //   追尾の目標に足す (位置に直接足さない) — 平滑化が約 9 倍に増幅するのを避ける。
  const spd = Math.hypot(S.velX, S.velZ);
  const idle = Math.max(0, Math.min(1, (0.8 - spd) / 0.8));
  _camBreathT += rawDt;
  const breath = Math.sin(_camBreathT * Math.PI * 2 * CAM3.breathHz) * CAM3.breathAmp * idle;
  camera.position.x += (tx - camera.position.x) * k;
  camera.position.y += (player.position.y + height + breath - camera.position.y) * k;
  camera.position.z += (tz - camera.position.z) * k;
  // 見つめる点 (ふつうは剣士の頭・寄りの时将へずらす)
  _focusLook.set(player.position.x, player.position.y + 1.6, player.position.z);
  // I77 (2 周目): 将や夜の王が出るときカメラが寄る — 滑らかに寄って滑らかに戻る。
  // 遊びは止めない。対象が倒れたり居なくなったら早めに終わる。
  // I83 (2 周目): 寄りの速さをフレームレートに依らないように (1 - exp(-rawDt * rate))。
  if (camFocusT > 0 && camFocusWho >= 0) {
    camFocusT -= rawDt;
    const fIdx = camFocusWho === 0 ? captainIdx : kingIdx;
    if (fIdx < 0 || enemies.state[fIdx] !== 0) stopCamFocus();
    else {
      const p = Math.min(1, Math.max(0, 1 - camFocusT / camFocusDur));
      const w = Math.sin(Math.PI * p); // 0 → 1 → 0 (滑らかに出入り)
      const fx = enemies.x[fIdx], fz = enemies.z[fIdx];
      // I34 (3 周目): 寄りは敵の手前で止まる — 剣士と敵の間の点へ寄る
      //   (敵を通り抜けない — 寄ったあとの絵が読める。lookAt は focusLookMix まで敵へ)。
      const fx2 = fx + (player.position.x - fx) * CAM3.focusStop;
      const fz2 = fz + (player.position.z - fz) * CAM3.focusStop;
      const kf = 1 - Math.exp(-rawDt * 9 * w);
      camera.position.x += (fx2 - camera.position.x) * kf;
      camera.position.z += (fz2 - camera.position.z) * kf;
      camera.position.y += (4.4 - camera.position.y) * kf * 1.3;
      _focusLook.set(
        player.position.x + (fx - player.position.x) * CAM3.focusLookMix * w,
        player.position.y + 1.6 + 1.2 * w,
        player.position.z + (fz - player.position.z) * CAM3.focusLookMix * w);
      // I34 (3 周目): 寄りのあいだ fov を少し狭める (寄りの感じ — w とともに滑らか)。
      const fovT = CAM3.fovBase - CAM3.focusFovDrop * w;
      if (camera.fov !== fovT) { camera.fov = fovT; camera.updateProjectionMatrix(); }
      if (camFocusT <= 0) stopCamFocus();
    }
  } else {
    // I34 (3 周目): 寄りが終わったら fov をもどす (基本の 58 へ)。
    // I45 (3 周目): 引きのあいだは fov を少し狭める (camPullFov × camPullW —
    //   滑らかに出入り。寄りと引きが同時に無い時だけ — 寄りは上の枠が持つ)。
    const fovT = CAM3.fovBase - camPullFov * camPullW;
    if (camera.fov !== fovT) { camera.fov = fovT; camera.updateProjectionMatrix(); }
  }
  // I83 (2 周目): 塔・家並み・地面に埋まらない (寄りのあとの衝突 — 寄っても塔に入らない)。
  resolveCameraCollision();
  camera.lookAt(_focusLook.x, _focusLook.y, _focusLook.z);
  // I34 (3 周目): 横走りの roll — 横に走るほど視点が少し傾く (動きの感じ・很小)。
  //   lookAt のあとのので累積しない (毎コマ roll の目標から平滑化して当てる)。
  const cyaw = Math.cos(S.camYaw), syaw = Math.sin(S.camYaw);
  const lateral = S.velX * cyaw - S.velZ * syaw; // 画面の右方向の速度
  const rollT = Math.max(-0.02, Math.min(0.02, -lateral * CAM3.strafeRoll));
  _camRoll += (rollT - _camRoll) * (1 - Math.exp(-rawDt * 5));
  camera.rotateZ(_camRoll);
  // I08: 画面揺れ (強い当たりの時だけ・小さく短く・実時間で減衰所以ヒットストップ中も動く)
  // I83 (2 周目): 白色ノイズ → 減衰振動 (向きのついた当たり感じ) + 少しの roll。
  // 振幅の大きさは従来どおり (amp × 減衰)。二乗減衰でさっぱり終わる。
  if (S.shakeT > 0) {
    S.shakeT -= rawDt;
    const env = Math.max(0, S.shakeT / S.shakeDur);
    const sk = S.shakeAmp * env * env;
    const wv = S.shakeT * 46; // 振動 (rad・約 7.3 Hz)
    // I08 (4 周目): 鋭い高周数の成分 (振幅 0.3×・振動の約 2.7×) — 揺れが「 impact 」
    //   として読める (丸い揺らぎではなく打撃の震え)。振幅の枠 (小さく短く) はそのまま。
    const sk2 = sk * 0.3;
    camera.position.x += Math.sin(wv + S.shakePh) * sk + Math.sin(wv * 2.7 + S.shakePh * 3.1) * sk2;
    camera.position.y += Math.sin(wv * 1.31 + S.shakePh * 1.7) * sk * 0.6;
    camera.position.z += Math.sin(wv * 0.83 + S.shakePh * 2.3) * sk + Math.sin(wv * 2.3 + S.shakePh * 1.3) * sk2;
    camera.rotateZ(Math.sin(wv * 1.13 + S.shakePh * 0.7) * sk * 0.25); // 少しの roll
    if (S.shakeT <= 0) { S.shakeT = 0; S.shakeAmp = 0; }
  }
  // I34 (3 周目): 向きのついた揺れ — 当たった方向 (一番近い敵) へ少し押して減衰。
  //   実時間で減衰 (ヒットストップ中も動く) — 揺れ (振動) とは別に足す。
  if (S.camKickX !== 0 || S.camKickZ !== 0) {
    camera.position.x += S.camKickX * rawDt;
    camera.position.z += S.camKickZ * rawDt;
    const kd = Math.exp(-rawDt * CAM3.kickDecay);
    S.camKickX *= kd; S.camKickZ *= kd;
    if (Math.abs(S.camKickX) < 1e-4) S.camKickX = 0;
    if (Math.abs(S.camKickZ) < 1e-4) S.camKickZ = 0;
  }
}

// ---------- HUD ----------
// ステージの名前は STAGES にある (I28)。夜の王の体力の帯の要素 (王が出ている間だけ出す)。
const bossBarEl = document.getElementById('bossbar');
const bossFillEl = document.getElementById('bossFill');
// I77 (2 周目): 幽霊帯 (傷の残光)・帯の要素 (境目の印は CSS のみ)
const bossGhostEl = document.getElementById('bossGhost');
const bossTrackEl = document.getElementById('bossTrack');
let kingGhostHp = -1;   // 幽霊帯の割合 (-1 = まだ作っていない)
let kingGhostHold = 0;  // 傷検知後の溜まり (この間は幽霊帯が動かない)
let kingPrevPct = -1;   // 前のコマの実際の割合 (新しい傷の検出用)
const hud = {
  hp: document.getElementById('hpbar'),
  tower: document.getElementById('towerbar'),
  special: document.getElementById('specialbar'),
  spready: document.getElementById('spready'),
  kills: document.getElementById('kills'),
  weapon: document.getElementById('weapon'),
  weaponNext: document.getElementById('weaponNext'),
  combo: document.getElementById('combo'),
  chain: document.getElementById('chain'),
  hpNum: document.getElementById('hpNum'),
  towerNum: document.getElementById('towerNum'),
  spNum: document.getElementById('spNum'),
  stageEl: document.getElementById('stage'),
  wicons: Array.from(document.querySelectorAll('.wicon')),
  lastWeapon: '', // 武器の絵の切り替えは変わった時だけ (毎フレーム DOM を触らない)
  lastStage: 0,
  // I19 (2 周目): 傷の後の幽霊帯・倒した数の進み・武器の育ち・コンボの脈動
  hpghost: document.getElementById('hpghost'),
  towerghost: document.getElementById('towerghost'),
  killbar: document.getElementById('killbar'),
  wpbar: document.getElementById('wpbar'),
  towerwrap: document.getElementById('towerwrap'), // I109: 塔が攻められているあいだの赤い枠
  hpwrap: document.getElementById('hpwrap'),       // I39 (3 周目): 回復の玉を拾った時の路縁の光
  lowhp: document.getElementById('lowhp'),         // I109: 低い体力のふちの脈動
  ghostHp: -1, ghostTower: -1, ghostHold: 0, lastCombo: 0,
  lastHpPct: -1, lastTwPct: -1, // I19 (2 周目): 前のコマの実際の割合 (新しい傷の検出用)
};
// 傷を受けた時の赤い光 (I09): 画面のふちが赤く差し、0.45 秒かけて消える (強い明滅はしない)。
// I109: 方向引数 (dx, dz) — 攻撃が来た側の方向 (剣士からの向き) を渡すと、
// その側 (画面の向き) から赤い光が差す。方向が無い時は従来どおりふちのビネットだけ。
const hurtEl = document.getElementById('hurt');
const hurtDirEl = document.getElementById('hurtDir');
function hurtFlash(dx, dz) {
  hurtEl.style.transition = 'none';
  hurtEl.style.opacity = '1';
  requestAnimationFrame(() => {
    hurtEl.style.transition = 'opacity 0.45s ease-out';
    hurtEl.style.opacity = '0';
  });
  if (dx !== undefined && dz !== undefined && (dx !== 0 || dz !== 0)) {
    const len = Math.hypot(dx, dz) || 1;
    const ux = dx / len, uz = dz / len;
    // カメラは剣士の真後ろ (S.camYaw) から撮る:
    // 画面の右 = (cos camYaw, -sin camYaw)・画面の奥 (上) = (-sin camYaw, -cos camYaw)
    const cy = Math.cos(S.camYaw), sy = Math.sin(S.camYaw);
    const sx = ux * cy - uz * sy;
    const fwd = -(ux * sy + uz * cy);
    const gx = 50 + sx * 34, gy = 50 - fwd * 34;
    hurtDirEl.style.background =
      `radial-gradient(circle at ${gx.toFixed(1)}% ${gy.toFixed(1)}%, ` +
      `rgba(255,64,40,0.62) 0%, rgba(255,64,40,0.3) 22%, rgba(255,64,40,0) 55%)`;
    hurtDirEl.style.transition = 'none';
    hurtDirEl.style.opacity = '1';
    requestAnimationFrame(() => {
      hurtDirEl.style.transition = 'opacity 0.5s ease-out';
      hurtDirEl.style.opacity = '0';
    });
  }
}
// 光の解放の画面の明るさ (I15): 0.3 秒以上かけて明るく、ゆっくり戻す。
// 1 回の出来事だけで峰は 1 つ (1 秒に 3 回より大きく明滅させない)。
const flashEl = document.getElementById('flash');
let flashTimers = [];
function startFlash() {
  for (const tm of flashTimers) clearTimeout(tm);
  flashTimers = [];
  flashEl.style.transition = 'none';
  flashEl.style.opacity = '0';
  requestAnimationFrame(() => {
    flashEl.style.transition = `opacity ${SPECIAL.charge}s ease-in`;
    flashEl.style.opacity = '0.55';
    flashTimers.push(setTimeout(() => {
      flashEl.style.transition = `opacity ${SPECIAL.fade}s ease-out`;
      flashEl.style.opacity = '0';
    }, (SPECIAL.charge + 0.15) * 1000));
  });
}
function resetFlash() {
  for (const tm of flashTimers) clearTimeout(tm);
  flashTimers = [];
  flashEl.style.transition = 'none';
  flashEl.style.opacity = '0';
}
function updateHud(dt) {
  const hpPct = Math.max(0, S.hp) / PLAYER.hpMax * 100;
  const twPct = Math.max(0, S.towerHp) / TOWER.hpMax * 100;
  hud.hp.style.width = hpPct + '%';
  hud.hpNum.textContent = `${Math.max(0, Math.ceil(S.hp))} / ${PLAYER.hpMax}`;
  hud.tower.style.width = twPct + '%';
  hud.towerNum.textContent = `${Math.max(0, Math.ceil(S.towerHp))} / ${TOWER.hpMax}`;
  // I19 (2 周目): 傷のあと — 幽霊帯は傷を受けてから少し残り、ゆっくり戻る。
  // 「今どれだけ傷を受けたか」が帯の速さでは読めないため (ART「読みやすい」)。
  if (hud.ghostHp < 0) { hud.ghostHp = hpPct; hud.ghostTower = twPct; }
  else {
    // 新しい傷は「実際の割合が前のコマより下がった時」だけ (幽霊帯が残っている間に
    // 繰り返し直さないとゆっくり戻らないため)
    if (hpPct < hud.lastHpPct || twPct < hud.lastTwPct) hud.ghostHold = 0.35;
    hud.lastHpPct = hpPct; hud.lastTwPct = twPct;
    if (hud.ghostHold > 0) hud.ghostHold -= dt;
    else {
      hud.ghostHp = Math.max(hpPct, hud.ghostHp - PLAYER.hpMax * 0.45 * dt);
      hud.ghostTower = Math.max(twPct, hud.ghostTower - TOWER.hpMax * 0.3 * dt);
    }
  }
  hud.hpghost.style.width = hud.ghostHp + '%';
  hud.towerghost.style.width = hud.ghostTower + '%';
  // 低い体力の知らせ (30% 以下) と必殺のゲージが満ちた時 (CSS の光だけ)
  hud.hp.classList.toggle('low', S.hp / PLAYER.hpMax <= 0.3);
  hud.tower.classList.toggle('low', S.towerHp / TOWER.hpMax <= 0.3);
  // I109: 塔が攻められているあいだ、塔の帯の枠が赤く光る (towerHitT のあいだ・
  // CSS の transition がなめらかに付ける・強い明滅ではない)
  hud.towerwrap.classList.toggle('hit', S.towerHitT > 0);
  // I39 (3 周目): 回復の光 — 剣士の帯は路縁色 (healFlashT)・塔の帯は八重金
  // (towerHealT)。CSS の transition がなめらかに付ける・強い明滅ではない。
  // DOM への触りは null セーフ (第87回の点検失敗の教訓)。
  if (hud.hpwrap) hud.hpwrap.classList.toggle('healp', S.healFlashT > 0);
  if (hud.towerwrap) hud.towerwrap.classList.toggle('healt', S.towerHealT > 0);
  // I109: 低い体力の知らせ — 剣士の体力が 30% 以下のあいだ、画面のふちが
  // 赤くゆっくり脈動 (1.8 秒・遊んでいる間だけ・強い明滅ではない)
  hud.lowhp.classList.toggle('on', S.hp > 0 && S.hp / PLAYER.hpMax <= 0.3 &&
    (S.phase === 'play' || S.phase === 'boss'));
  hud.special.classList.toggle('full', S.special >= 1);
  // 必殺のゲージ (I15・getState の special と同じ値)。満ちたら L の目印。
  hud.special.style.width = (S.special * 100) + '%';
  hud.spNum.textContent = `${Math.floor(S.special * 100)}%`;
  hud.spready.classList.toggle('ready', S.special >= 1 && S.sp.phase === 0);
  hud.kills.textContent = `倒した数 ${S.stageKills} / ${S.stageGoal}`;
  // 今の武器と次の武器までの数 (I18: 武器の育ち)。絵は武器が変わった時だけ切り替える。
  const nw = nextWeaponInfo(S.kills);
  hud.weapon.textContent = curWeapon().name;
  hud.weaponNext.textContent = nw ? `次 ${nw.name} まで ${nw.at - S.kills} 体` : '';
  // 武器の育ちの進み (今の武器の境目から次の武器まで・細い帯)
  let curAt = 0;
  for (const w of WEAPON_PATH) if (w.at <= S.kills && WEAPONS[w.kind]) curAt = w.at;
  hud.wpbar.style.width = ((nw ? Math.min(1, (S.kills - curAt) / (nw.at - curAt)) : 1) * 100) + '%';
  // 倒した数の進み (右のパネルの細い帯)
  hud.killbar.style.width = (Math.min(1, S.stageKills / S.stageGoal) * 100) + '%';
  if (hud.lastWeapon !== S.weapon) {
    const changed = hud.lastWeapon !== ''; // 初回の表示は替えではない (pulse しない)
    hud.lastWeapon = S.weapon;
    for (const el of hud.wicons) {
      const on = el.getAttribute('data-w') === S.weapon;
      el.classList.toggle('on', on);
      // I67 (2 周目): 替えの瞬間に絵が一回脈動する (CSS の animation だけ・JS はここで切り替え)
      el.classList.remove('pulse');
      if (on && changed) el.classList.add('pulse');
    }
  }
  // ステージの表示 (I19)
  if (hud.lastStage !== S.stage) {
    hud.lastStage = S.stage;
    const nm = STAGES[S.stage] ? STAGES[S.stage].name : '';
    hud.stageEl.textContent = nm ? `ステージ ${S.stage}「${nm}」` : `ステージ ${S.stage}`;
  }
  // コンボの数 (続けて当てた数) — I19 (2 周目): 数が増えた時に一回脈動する
  if (S.combo >= 2) {
    if (S.combo !== hud.lastCombo) {
      hud.combo.textContent = `コンボ ${S.combo}`;
      hud.combo.classList.remove('pop');
      void hud.combo.offsetWidth; // animation をやり直す (試験台では何もしない)
      hud.combo.classList.add('pop');
    }
    hud.combo.style.opacity = '1';
  } else {
    hud.combo.style.opacity = '0';
    hud.combo.classList.remove('pop');
  }
  hud.lastCombo = S.combo;
  // 4 段の段数 (連続斬りの間だけ)
  if (S.atk.stage >= 1 && (S.atk.t >= 0 || S.chainT > 0)) {
    hud.chain.textContent = `斬 ${S.atk.stage} / 4`;
    // I03: 振りの中に次段をためしたら路縁色に (次の段が控えている目印)
    hud.chain.classList.toggle('queued', S.atk.queued);
    hud.chain.style.opacity = '1';
  } else {
    hud.chain.style.opacity = '0';
    hud.chain.classList.remove('queued');
  }
}

// ---------- 点検用の口 ----------
const _frustum = new THREE.Frustum();
const _projScreen = new THREE.Matrix4();
const _fsp = new THREE.Vector3();
function countOnScreen() {
  // I148: camera の行列を自分で更新してから射線する — renderer が毎フレーム
  // 更新する本是そのままだが、getState は描きの外から呼べる (node の試験台や
  // 点検の口)。matrixWorldInverse が古いと frustum が世界原点のままになり、
  // 「写っている敵」の数が本物の画面と合わなくなる (第148回の点検のズレ)。
  camera.updateMatrixWorld();
  _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
  _frustum.setFromProjectionMatrix(_projScreen);
  let n = 0;
  const p = _fsp;
  for (let i = 0; i < ENEMY_CAP; i++) {
    if (enemies.state[i] !== 0) continue;
    p.set(enemies.x[i], 1, enemies.z[i]);
    if (_frustum.containsPoint(p)) n++;
  }
  return n;
}

window.__game = {
  renderer, scene, camera,
  getState() {
    let nearest = null, nd = Infinity;
    for (let i = 0; i < ENEMY_CAP; i++) {
      if (enemies.state[i] !== 0) continue;
      const dx = enemies.x[i] - player.position.x;
      const dz = enemies.z[i] - player.position.z;
      const d = Math.hypot(dx, dz);
      if (d < nd) { nd = d; nearest = { x: enemies.x[i], z: enemies.z[i], dist: d }; }
    }
    return {
      phase: S.phase,
      stage: S.stage,
      playerHp: S.hp, playerHpMax: PLAYER.hpMax,
      towerHp: S.towerHp, towerHpMax: TOWER.hpMax,
      special: S.special,
      swordGlow: S.swordGlow,
      weapon: S.weapon, // 'sword' | 'greatsword' | 'spear' | 'scythe' (I18: 通しの倒した数で育つ)
      kills: S.kills, stageKills: S.stageKills, stageGoal: S.stageGoal,
      combo: S.combo, maxCombo: S.maxCombo,
      enemiesAlive: enemies.alive,
      enemiesOnScreen: countOnScreen(),
      enemyKinds: S.enemyKinds.slice(),
      captainsLeft: S.captainsLeft,
      bossHp: kingIdx >= 0 ? kingHp : null,      // 夜の王の体力 (出ていない時は null・I28)
      bossHpMax: kingIdx >= 0 ? KING.hp : null,
      playerPos: { x: player.position.x, y: player.position.y, z: player.position.z },
      nearestEnemy: nearest,
      timeSec: S.timeSec,
    };
  },
  debug: {
    invincible(on) { S.invincible = !!on; },
    // RULES: debug に置いてよいのは invincible と bench だけ。
    // (I28 で置いていた king() は「夜の王まで飛ぶ近道」なので RULES の決まりに従って外した — I29)
    bench(n) {
      let added = 0;
      for (let i = 0; i < ENEMY_CAP && added < n; i++) {
        if (enemies.state[i] !== 2) continue;
        spawnEnemy(i, 8, 20, undefined, 0); // ふつうの兵 (RULES: bench はふつうの兵を足す)
        enemies.alive++;
        added++;
      }
      return added;
    },
  },
};

// ---------- メインループ ----------
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  frameNo++; // I32: 遠い敵の間引きの位相 (updateEnemies の LOD と同じコマ数)
  const rawDt = Math.min(clock.getDelta(), 0.05);
  let dt = rawDt;
  if (S.phase === 'paused') {
    // I41: 一時停止 — 時間も敵もすべて止まる (描きは続ける。曲は低くなる)
    dt = 0;
  } else {
    // I08: ヒットストップ (強い当たりでほんの一瞬だけ遊びを止める・描きとカメラの揺れは続ける)
    if (S.hitstop > 0) {
      S.hitstop -= rawDt;
      dt = 0;
    }
    // I35: ステージの始まりの表示 — 2 秒 (実時間) 遊びを止め、終わったら play へ。
    if (S.phase === 'intro') {
      S.introT -= rawDt;
      dt = 0;
      if (S.introT <= 0) endIntro();
    }
  }
  if (isFighting()) {
    S.timeSec += dt;
    S.totalSec += dt; // I39 (3 周目): 通しの遊び時間 (結果の画面の「かかった時間」はこれ)
    updatePlayer(dt);
  }
  updateEnemies(dt);
  updateArrows(dt); // 火の矢 (I20)
  updateKballs(dt); // 夜の王の黒い火の玉 (I29)
  // I41: 一時停止のあいだカメラも止める (揺れも実時間のまま進めない)
  updateCamera(S.phase === 'paused' ? 0 : (S.phase === 'intro' ? rawDt : dt),
               S.phase === 'paused' ? 0 : rawDt);
  updateSwordFx(dt, clock.elapsedTime);
  updateHitFx(dt); // 火花・灰と光の粒 (I07)
  updateOrbs(dt); // 回復と灯の玉 (I38)
  updateGhosts(dt); // 回避の残像 (I13)
  updateSpecialFx(dt); // 光の解放の輪と柱 (I15)
  updateHeavyFx(dt);   // なぎ払いの衝撃波の輪 (I63)
  updateSlamFx(dt);    // 大剣の叩きつけの衝撃波 (I67・2 周目)
  updateWeaponFx(dt); // 武器の替えの光の輪 (I18)
  updateFxRings(dt);    // 大きな場面の光の輪 (I45・2 周目)
  updateEventLight(dt); // 出来事の灯 (I45・2 周目)
  updateEmbers(dt, clock.elapsedTime); // 火の粉 (I10・剣と塔のまわり)
  updateShadows(); // 大軍の影 (I10・近くの兵の足元)
  // I41: 一時停止のあいだ歩きの揺れも止める (敵は止まっている)
  if (S.phase !== 'paused') {
    enemySwayU.value = clock.elapsedTime; // 歩きの揺れ (I17・GPU の頂点揺れ)
    // I17 (3 周目): 光る目がゆっくり呼吸する (±12%・約 0.5 Hz — 明滅ではない。
    // 暗がりに並ぶ切れ目に弱い生命の兆しが出る)
    enemyEyeMat.emissiveIntensity = 2.2 * (1 + 0.12 * Math.sin(clock.elapsedTime * 3.0)); // I37 3周目: 2.8 → 2.2 (にじみ対策・呼吸の枠はそのまま)
  }
  // 将の体力の帯 (I11・頭の上で常にカメラを向く) + 幽霊帯 (I71・2 周目)
  if (captainIdx >= 0 && enemies.state[captainIdx] === 0) {
    capBar.visible = true;
    capBar.position.set(enemies.x[captainIdx], 5.6, enemies.z[captainIdx]);
    capBar.quaternion.copy(camera.quaternion);
    const capFrac = Math.max(0, capHp / CAP.hp);
    capBar.userData.fill.scale.x = Math.max(0.001, capFrac);
    // I71 (2 周目): 幽霊帯 — 傷を受けてから 0.35 秒留まってゆっくり戻る
    // (HUD の ghostHp と同じ仕組み・明滅させない)。
    if (capLastHp < 0) { capGhostHp = capFrac; capGhostHold = 0; }
    else if (capFrac < capLastHp) capGhostHold = 0.35;
    capLastHp = capFrac;
    if (capGhostHold > 0) capGhostHold -= dt;
    else capGhostHp = Math.max(capFrac, capGhostHp - 0.55 * dt);
    capBar.userData.ghost.scale.x = Math.max(0.001, capGhostHp);
    // I71 (2 周目): 突進の筋印 — 構えの間に剣士へ向けて筋を見せ (跟着)、
    // 出し終わったら向きを固定して残る (夜の王の踏み込みの筋印と同じ読み方)。
    if (capAtk === 0 && (capPhase === 1 || capPhase === 2)) {
      const kx = enemies.x[captainIdx], kz = enemies.z[captainIdx];
      let dirX, dirZ;
      if (capPhase === 1) {
        dirX = player.position.x - kx; dirZ = player.position.z - kz;
      } else {
        dirX = capDirX; dirZ = capDirZ; // 出し終わり: 固定した向き
      }
      const dl = Math.hypot(dirX, dirZ) || 1;
      dirX /= dl; dirZ /= dl;
      const len = capPhase === 1
        ? Math.min(Math.hypot(player.position.x - kx, player.position.z - kz) + 2.5, 12)
        : 1.2 + CAP.charge.speed * Math.max(0, capT); // 走り残りの距離
      capDashMark.visible = true;
      capDashMark.position.set(kx + dirX * 0.8, 0.07, kz + dirZ * 0.8);
      capDashMark.rotation.y = Math.atan2(dirX, dirZ);
      capDashMark.scale.set(1, 1, len);
      const p = 1 - Math.max(0, capT) / CAP.charge.windup;
      // ゆるい明滅 (1 秒に 3 回より遅い・強い明滅ではない)
      capDashMark.material.opacity = (0.16 + 0.3 * p) * (0.8 + 0.2 * Math.sin(S.timeSec * 6));
    } else {
      capDashMark.visible = false;
      capDashMark.material.opacity = 0;
    }
    // I71 (2 周目): 薙ぎ払いの範囲の輪 — 構えの間に範囲を広げて見せ、
    // 出し終わったら衝撃波の輪が広がって消える (夜の王の闇の衝撃と同じ仕組み)。
    if (capRingFlash > 0) {
      capRingFlash -= dt;
      const p = 1 - Math.max(0, capRingFlash) / capRingDur;
      capRing.visible = true;
      capRing.position.set(capRingX, 0.08, capRingZ);
      const rr = capRingR * (0.35 + p * 0.75);
      capRing.scale.set(rr, rr, 1);
      capRing.material.opacity = 0.6 * (1 - p);
      if (capRingFlash <= 0) { capRing.visible = false; capRing.material.opacity = 0; }
    } else if (capPhase === 1 && capAtk === 1) {
      const p = 1 - Math.max(0, capT) / CAP.sweep.windup;
      capRing.visible = true;
      capRing.position.set(enemies.x[captainIdx], 0.08, enemies.z[captainIdx]);
      const rr = Math.max(0.6, CAP.sweep.radius * p);
      capRing.scale.set(rr, rr, 1);
      capRing.material.opacity = 0.1 + 0.28 * p;
    } else {
      capRing.visible = false;
      capRing.material.opacity = 0;
    }
    // I11 (3 周目): 着地の残光 — 峰まで立ちのぼってからゆっくり消える (半径は固定・
    // 衝撃波の輪と違い広がらない。「着いた所」に残る絵)。
    if (capLandFlash > 0) {
      capLandFlash -= dt;
      const lp = 1 - Math.max(0, capLandFlash) / CAP3.landGlowDur;
      const rise = CAP3.landGlowRise / CAP3.landGlowDur;
      capLandGlow.visible = true;
      capLandGlow.position.set(capLandX, 0.06, capLandZ);
      capLandGlow.scale.set(CAP3.landGlowR, CAP3.landGlowR, 1);
      capLandGlow.material.opacity = CAP3.landGlowPeak *
        (lp < rise ? lp / rise : (1 - lp) / (1 - rise));
      if (capLandFlash <= 0) { capLandGlow.visible = false; capLandGlow.material.opacity = 0; }
    }
  } else {
    capBar.visible = false;
    capLastHp = -1; // I71: 次に将出现した時に幽霊帯を作り直す
    capDashMark.visible = false; capDashMark.material.opacity = 0;
    capRing.visible = false; capRing.material.opacity = 0;
    capLandGlow.visible = false; capLandGlow.material.opacity = 0; // I11 (3 周目)
  }
  // I26: 大きな魔物の範囲の印 — 叩く前に約 1 秒間、地面に出す。
  // 外輪 (灯花・固定) = 叩く範囲、内輪 (八重金・縮む) = 叩くまでの時間。
  // 構中の魔物 1 体につき draw call +2 (最大 2 体なので +4 まで)。
  {
    let bslot = 0;
    for (let i = 0; i < ENEMY_CAP && bslot < bruteMarks.length; i++) {
      if (enemies.kind[i] !== 3 || enemies.state[i] !== 0 || enemies.bPhase[i] !== 1) continue;
      const m = bruteMarks[bslot++];
      const p = 1 - Math.max(0, enemies.bT[i]) / BRUTE.markDur; // 0→1 (叩きに近いほど明るい)
      m.outer.visible = true; m.inner.visible = true;
      m.outer.position.set(enemies.bMarkX[i], 0.09, enemies.bMarkZ[i]);
      m.outer.scale.set(BRUTE.markR, 1, BRUTE.markR);
      m.outer.material.opacity = 0.18 + 0.3 * p; // ゆるく明るくなる (明滅ではない)
      const ir = Math.max(0.06, BRUTE.markR * (1 - p * 0.94));
      m.inner.position.set(enemies.bMarkX[i], 0.1, enemies.bMarkZ[i]);
      m.inner.scale.set(ir, 1, ir);
      m.inner.material.opacity = 0.22 + 0.38 * p;
    }
    for (; bslot < bruteMarks.length; bslot++) {
      bruteMarks[bslot].outer.visible = false; bruteMarks[bslot].outer.material.opacity = 0;
      bruteMarks[bslot].inner.visible = false; bruteMarks[bslot].inner.material.opacity = 0;
    }
  }
  // 夜の王の体力の帯 (I28): 王が生きている間、画面の上の真ん中に出す
  if (kingIdx >= 0 && enemies.state[kingIdx] === 0) {
    bossBarEl.classList.remove('hidden');
    const pct = Math.max(0, kingHp) / KING.hp * 100;
    bossFillEl.style.width = pct + '%';
    // I77 (2 周目): 幽霊帯 — 傷を検知してから少し溜めてから実際の帯を追う (傷の残光)
    if (kingGhostHp < 0) { kingGhostHp = pct; kingPrevPct = pct; bossGhostEl.style.width = pct + '%'; }
    if (pct < kingGhostHp - 0.01) {
      if (kingPrevPct >= 0 && pct < kingPrevPct - 0.01) kingGhostHold = 0.35; // 新しい傷
      if (kingGhostHold > 0) kingGhostHold -= rawDt;
      else kingGhostHp = Math.max(pct, kingGhostHp - rawDt * KING.hp * 0.6); // 約 1.7 秒で追いつく
      bossGhostEl.style.width = kingGhostHp + '%';
    }
    kingPrevPct = pct;
    // I77: 体力が半分を切ると帯が熱い赤になる (型が変わるしるし・kingHalf)
    // I28 (3 周目): 帯の冠の飾りも同じしるしで熱い赤になる (#bossbar.half)
    if (kingHalf) { bossTrackEl.classList.add('half'); bossBarEl.classList.add('half'); }
  } else {
    bossBarEl.classList.add('hidden');
    kingGhostHp = -1; kingGhostHold = 0; kingPrevPct = -1;
    bossTrackEl.classList.remove('half');
    bossBarEl.classList.remove('half'); // I28 (3 周目)
  }
  // I77 (2 周目): 王を倒した時の光の柱と光のたまり — 明るく → 保ち → 薄れる (明滅しない)
  if (winFxT > 0) {
    winFxT -= rawDt;
    const p = Math.min(1, Math.max(0, 1 - winFxT / 2.2));
    const fadeIn = Math.min(1, p / 0.18); // 約 0.4 秒かけて明るく
    const fadeOut = winFxT < 0.5 ? Math.max(0, winFxT / 0.5) : 1; // 最後 0.5 秒で薄れる
    const k = fadeIn * fadeOut;
    winPillar.material.opacity = 0.5 * k;
    const sy = 0.35 + 0.7 * Math.min(1, p / 0.5); // 地面から上へ伸びる (最初の約 1.1 秒)
    const ps = 1 + Math.sin(p * Math.PI) * 0.15;
    winPillar.scale.set(ps, sy, ps);
    winPillar.position.y = 15 * sy;
    const gs = 5 + p * 10;
    winGlow.scale.set(gs, gs, 1);
    winGlow.material.opacity = 0.55 * k;
    if (winFxT <= 0) { winFxT = -1; winPillar.visible = winGlow.visible = false; }
  }
  // 王を倒してから勝ちの画面までのカウント (I28・倒れ方のアニメを見せてから)。
  // 戦っている間だけ数える (この間に剣士が倒れたら勝ちにはしない)。
  if (victoryT > 0 && isFighting()) {
    victoryT -= rawDt;
    // I28 (3 周目): 王の倒れた所から粒がゆっくり立ちのぼる (光の柱の上に乗せる・プール使い回し)
    winMoteT -= rawDt;
    if (winMoteT <= 0) {
      winMoteT = KING3.winMoteEvery;
      riseMotes(winFxX, winFxZ, 2, 2.2, _cHitSpark2, _cDodge);
    }
    if (victoryT <= 0) { victoryT = -1; victory(); }
  }
  // 夜の王の薙ぎ払いの輪 (I28): 構えの間に範囲を広げて見せ、出し終わったら広がって消える
  if (kingRingFlash > 0 && kingIdx >= 0) {
    kingRingFlash -= dt;
    const p = 1 - Math.max(0, kingRingFlash) / 0.45;
    kingRing.visible = true;
    kingRing.position.set(enemies.x[kingIdx], 0.08, enemies.z[kingIdx]);
    const rr = KING.sweepR * (1 + p * 0.7);
    kingRing.scale.set(rr, rr, 1);
    kingRing.material.opacity = 0.65 * (1 - p);
    if (kingRingFlash <= 0) { kingRing.visible = false; kingRing.material.opacity = 0; }
  } else if (kingIdx >= 0 && enemies.state[kingIdx] === 0 && kingPhase === 1 && kingAtk === 0) {
    // 闇の衝撃の構え (I29): 範囲の輪は薙ぎ払いの型だけ (他の型は他の印を出す)
    const p = 1 - Math.max(0, kingT) / kingWindDur;
    kingRing.visible = true;
    kingRing.position.set(enemies.x[kingIdx], 0.08, enemies.z[kingIdx]);
    const rr = Math.max(0.6, KING.sweepR * p);
    kingRing.scale.set(rr, rr, 1);
    kingRing.material.opacity = 0.1 + 0.28 * p;
  } else {
    kingRing.visible = false;
    kingRing.material.opacity = 0;
  }
  // I29: 素早い踏み込みの筋印 — 構えの間に剣士へ向けて出し (跟着)、出し終わったら向きを固定して残る
  if (kingIdx >= 0 && enemies.state[kingIdx] === 0 && kingAtk === 2 &&
      (kingPhase === 1 || kingPhase === 2)) {
    const kx = enemies.x[kingIdx], kz = enemies.z[kingIdx];
    let dirX, dirZ;
    if (kingPhase === 1) {
      // 構えの間: 剣士の方を向く (印が跟着する)
      dirX = player.position.x - kx; dirZ = player.position.z - kz;
    } else {
      dirX = kingDirX; dirZ = kingDirZ; // 出し終わり: 固定した向き
    }
    const dl = Math.hypot(dirX, dirZ) || 1;
    dirX /= dl; dirZ /= dl;
    const len = KING.dashSpeed * KING.dashDur + 2.5;
    kingDashMark.visible = true;
    kingDashMark.position.set(kx + dirX * 0.6, 0.07, kz + dirZ * 0.6);
    kingDashMark.rotation.y = Math.atan2(dirX, dirZ);
    kingDashMark.scale.set(1, 1, len);
    const p = kingPhase === 1 ? 1 - Math.max(0, kingT) / kingWindDur : 1;
    // ゆるい明滅 (1 秒に 3 回より遅い・強い明滅ではない)
    kingDashMark.material.opacity = (0.16 + 0.3 * p) * (0.8 + 0.2 * Math.sin(S.timeSec * 6));
  } else {
    kingDashMark.visible = false;
    kingDashMark.material.opacity = 0;
  }
  // I29: 黒い火の玉の溜まり — 構えの間に頭に溜まって大きく光る (放つと消える)
  if (kingIdx >= 0 && enemies.state[kingIdx] === 0 && kingAtk === 1 && kingPhase === 1) {
    const p = 1 - Math.max(0, kingT) / kingWindDur;
    const sc = KING.scale;
    kingBallCharge.visible = true;
    kingBallCharge.position.set(enemies.x[kingIdx], (2.75 + p * 0.3) * sc, enemies.z[kingIdx]);
    const s = 0.5 + p * 1.2;
    kingBallCharge.scale.set(s, s, s);
    kingBallCharge.material.emissiveIntensity = 0.6 + p * 2.4;
  } else {
    kingBallCharge.visible = false;
  }
  // 塔の炎がゆらめく (点滅は大きくしない) + 塔が傷つけられた時少し光る (I09)
  // I77: 焚き口の火もゆるくゆらめかせる (互いに位相をずらす・強い明滅はしない)
  for (const bf of brazierFlames) {
    const t = clock.elapsedTime * 2.3 + bf.phase;
    const s = 1 + Math.sin(t) * 0.09 + Math.sin(t * 2.7) * 0.04;
    bf.outer.scale.set(1.15 * s, 1.15 * (1 + Math.sin(t * 1.3) * 0.12), 1);
    bf.inner.scale.set(0.5 * s, 0.5 * (1 + Math.sin(t * 1.7 + 1) * 0.1), 1);
  }
  if (towerFlame) {
    // I09 (4 周目): 塔の炎は塔の体力に合わせてゆっくり暗くなる (滑らかな変化で
    // 明滅ではない)。体力 0 ではほぼ消える (負けの題名「灯は消えた」と同じ絵)。
    const tr = Math.max(0, Math.min(1, S.towerHp / TOWER.hpMax));
    const dimTarget = tr <= 0 ? 0.25 : 0.62 + 0.38 * Math.pow(tr, 0.6);
    S.towerDim += (dimTarget - S.towerDim) * Math.min(1, rawDt * 0.8);
    const dim = S.towerDim;
    const baseEmber = 3.2 * (0.7 + 0.3 * dim); // 炎の核の明るさ (満ち 3.2 → 0 時 2.46)
    const s = (1 + Math.sin(clock.elapsedTime * 2.1) * 0.06) * (0.86 + 0.14 * dim);
    towerFlame.scale.set(s, (1 + Math.sin(clock.elapsedTime * 1.7) * 0.08) * (0.86 + 0.14 * dim), s);
    // I39 (3 周目): 回復の光の残り時間 (傷の残り時間とは別に減らす)
    if (S.towerHealT > 0) S.towerHealT -= rawDt;
    if (S.healFlashT > 0) S.healFlashT -= rawDt;
    if (S.towerHitT > 0) {
      S.towerHitT -= rawDt;
      const k = Math.max(0, S.towerHitT / 0.3);
      towerFlame.material.emissiveIntensity = baseEmber + k * 1.6;
      towerFlame.scale.multiplyScalar(1 + k * 0.12);
    } else if (S.towerHealT > 0) {
      // I39 (3 周目): 灯の玉が帰った時 — 炎が暖かく光って少しだけ膨らむ
      // (傷の赤い枠ではない・0.55 秒でゆっくり戻る・明滅ではない)
      const k = Math.max(0, S.towerHealT / 0.55);
      towerFlame.material.emissiveIntensity = baseEmber + k * 1.1;
      towerFlame.scale.multiplyScalar(1 + k * 0.08);
    } else if (victoryT > 0 || S.phase === 'victory') {
      // I77 (2 周目): 夜の王を倒すと塔の炎がすっと強く燃える (滑らかに・明滅しない)
      const k = Math.min(1, Math.max(0, (2.2 - victoryT) / 1.2));
      towerFlame.material.emissiveIntensity = 3.2 + k * 2.2;
      towerFlame.scale.multiplyScalar(1 + k * 0.18);
    } else {
      towerFlame.material.emissiveIntensity = baseEmber;
    }
  }
  // I99: 塔の灯 (点光 + spotlight) をゆっくり呼吸させる — 炎のゆらめきと光が连动する。
  // 振幅 ≤5%・周波数 ≤0.6Hz (1 秒に 3 回より遅い・強い明滅ではない)。
  // 塔が傷つけられた時と勝ちの時は炎と同じ枠で少し膨らむ。
  {
    const et = clock.elapsedTime;
    let towerK = 1 + Math.sin(et * 1.9) * 0.03 + Math.sin(et * 3.3 + 1.7) * 0.02;
    if (S.towerHitT > 0) towerK += Math.max(0, S.towerHitT / 0.3) * 0.3;
    else if (S.towerHealT > 0) towerK += Math.max(0, S.towerHealT / 0.55) * 0.12; // I39 (3 周目): 灯が帰った時のやわらかな膨らみ
    else if (victoryT > 0 || S.phase === 'victory') {
      towerK += Math.min(1, Math.max(0, (2.2 - victoryT) / 1.2)) * 0.4;
    }
    // I09 (4 周目): 灯も炎と一緒に少しだけ暗くなる (減光は炎より穏やか —
    // 町の明るさの床 40 を下げる方向の唯一の変更なので絞る)
    const dimF = 0.82 + 0.18 * S.towerDim;
    towerLight.intensity = 160 * towerK * dimF;
    towerSpot.intensity = 215 * towerK * dimF; // I37 3周目: 240 → 215 (広場の白飛びをおさえる・呼吸の枠はそのまま)
  }
  // I46: 灯台の塔の光の筋はゆっくり夜空を掃く (1 周 約 45 秒 — なめらかな動きで
  // 明滅ではない) + 雲の帯は超スローで流れる + 遠い火はゆっくりゆらめく
  // (振幅 ≤18%・≤0.3Hz — 1 秒に 3 回より多く大きく変えない)。
  {
    const et = clock.elapsedTime;
    beamGroup.rotation.y = et * 0.14;
    cloudTex.offset.x = et * 0.0015;
    for (let i = 0; i < farFireMats.length; i++) {
      const m = farFireMats[i];
      const k = 0.82 + 0.18 * Math.sin(et * (1.1 + i * 0.4) + i * 2.1);
      m.color.copy(m.userData.base).multiplyScalar(k);
    }
  }
  updateHud(dt);
  // I106: ブルームの強さ — swordGlow が少し足す (刃の光が全体をゆっくり明るく) +
  // 光の解放が膨らむ (0.35 秒かけて立ちのぼり・ゆっくり戻る・明滅させない)。
  mixPass.uniforms.bloomStrength.value =
    (1 + S.swordGlow * 0.25) * (1 + 0.5 * spBloomK());
  // 選択的ブルーム: 光らない物を黒く → ブルームを別に描く (影はこの 1 回だけ更新) → 戻す → 本描き
  scene.traverse(darkenNonBloom);
  // I32 2 周目: 影のマップは 2 コマに 1 回だけ更新する (影のパスの重さを半分に)。
  // 影は柔らかく夜なので 1 コマの遅れは看不破。最初の 3 コマは必ず更新する
  // (マップが空のまま描かれるのを防ぐ)。
  renderer.shadowMap.needsUpdate = frameNo < 3 || (frameNo & 1) === 0;
  bloomComposer.render();
  scene.traverse(restoreMaterial);
  composer.render();
}
animate();

// ---------- リサイズ ----------
window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  bloomComposer.setSize(Math.ceil(window.innerWidth / 2), Math.ceil(window.innerHeight / 2));
});