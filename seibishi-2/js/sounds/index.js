// 音の種ごとの表 (078a): 1 行 = 1 file。
// **音を足す時は、file を 1 つ作って、この表に 1 行足す。**
// js/soundframe.js はこの表を for で回すだけで、新しい音を足す時に
// soundframe.js をさわらない (作る・毎コマ tick する・やり直しの時に
// reset する)。
// 各 file は create…Sfx({ audio }) が { on(s, S), tick(S, dt), reset() } を返す:
//   on(s, S) — S.sfx の 1 つ { k, n, x, z } を受け取り、自分の音なら鳴らして
//              true (x・z は出来事の場所。主人公からのずれは file の中で)。
//              鳴らさないなら false。
//   tick(S, dt) — 毎コマの目印 (S の状態から鳴らす物。無ければ無くてよい)。
//   reset() — やり直しの時に覚えを消す (無ければ無くてよい)。
// 音のかたちは WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を
// audio からもらう)。遊びの計算 (js/sim/)・絵・曲は触らない。
import { createBakuSfx } from '../bakusfx.js';        // 039: バクの音の目印
import { createBaraSfx } from '../audio-bara.js';     // 055: バラが分かれる音
import { createRivetSfx } from '../audio-rivet.js';   // 056: ビスのびょうの音
import { createPopupSfx } from '../audio-popup.js';   // 058: モグのもり上がりの音
import { createTankSfx } from '../audio-tank.js';     // 060: 空気ボンベの音
import { createSokoSfx } from '../audio-soko.js';     // 062: 部品倉庫の音
import { createBoxSfx } from '../audio-box.js';       // 065: コンテナ大将の箱の音
import { createFanSfx } from '../audio-fan.js';       // 067: 送風口の音
import { createTaabinSfx } from '../audio-taabin.js'; // 070: 大タービンの音
import { createDekakoroSfx } from '../audio-dekakoro.js'; // 073: でかコロの音
import { createDekatateSfx } from '../audio-dekatate.js'; // 080: でかタテの音 (タテの前に。'guard' を 0.7 倍で拾う)
import { createTateSfx } from '../audio-tate.js';     // 075: タテの盾の音
import { createNaoSfx } from '../audio-nao.js';       // 077: ナオの修理の音
import { createDekamoguSfx } from '../audio-dekamogu.js'; // 081: でかモグの音
import { createPartfallSfx } from '../audio-partfall.js'; // 083: 部品の雨の音
import { createKinSfx } from '../audio-kin.js';     // 084a: 金のゴツの音
import { createRollerSfx } from '../audio-roller.js'; // 085: 地ならし機の音
import { createFenceSfx } from '../audio-fence.js';   // 085a: 電気の柵の音
import { createTorokkoSfx } from '../audio-torokko.js'; // 087b: 暴走トロッコの音
import { createMaigoSfx } from '../audio-maigo.js';   // 088: 迷子のロボの音
import { createHousouSfx } from '../audio-housou.js'; // 088a: 場内放送の音
import { createTwistringSfx } from '../audio-twistring.js'; // 090a: ねじの竜巻の「ひゅるるる」('twister' を拾い、089 の「ビューッ」も鳴らす)
import { createBigbeamSfx } from '../audio-bigbeam.js'; // 089b: 空の工事隊の鉄骨の音
import { createFusionSfx } from '../audio-fusion.js';   // 090: 金の合体札の音
import { createKaminariSfx } from '../audio-kaminari.js'; // 090b: 雷スパナの電気の「ぱちっ」
import { createReportSfx } from '../audio-report.js';   // 092a: 整備日報の音 (紙「しゅっ」とはんこ「ぺたん」)
import { createChartSfx } from '../audio-chart.js';     // 092b: 日報の棒グラフの音 (「とととと」と「ぴろりろりーん」)
import { createGoalSfx } from '../audio-goal.js';       // 093a: 目標たっせいの札の音 (「てれれれーん」は goaltoast が直接よぶ)

export const SOUNDS = [
  createBakuSfx,
  createBaraSfx,
  createRivetSfx,
  createPopupSfx,
  createTankSfx,
  createSokoSfx,
  createBoxSfx,
  createFanSfx,
  createTaabinSfx,
  createDekakoroSfx,
  createDekatateSfx,
  createTateSfx,
  createNaoSfx,
  createDekamoguSfx,
  createPartfallSfx,
  createKinSfx,
  createRollerSfx,
  createFenceSfx,
  createTorokkoSfx,
  createMaigoSfx,
  createHousouSfx,
  createTwistringSfx,
  createBigbeamSfx,
  createFusionSfx,
  createKaminariSfx,
  createReportSfx,
  createChartSfx,
  createGoalSfx,
];