// 051i: js/main.js の frame() の、画面の字と札の所を、動きを変えずにそのまま引っことした。
// まん中の大きな字・HUD・効いているアイテムの札・港の字・連鎖の字・案内・名前の帯。
// 遊びの計算 (js/sim/) は変えない。
import { updateHud } from './hud.js';
import { createCombo, resetComboBest } from './combo.js';
import { createBigText } from './bigtext.js';   // 039b: まん中の大きな字は 1 つだけ
import { createBlastText } from './blasttext.js';   // 039: 連鎖の字
import { createPortText } from './porttext.js';   // 034: 港の大波の字
import { createBanner } from './banner.js';       // 041: 出来事の名前の帯
import { createLiftFlyText } from './liftflytext.js';   // 053b: はね飛ばしの大きな字
import { createEffectBar } from './effectbar.js';  // 051d: 効いているアイテムの札
import { createGuide } from './startguide.js';   // 022: 始めの 10 秒の案内 (097 まで js/guide.js)
import { createHintGuide } from './guide.js';   // 097: 案内の字の取りまとめ (1 度に 1 つだけ)
import { createTankText } from './tanktext.js';   // 061: 空気ボンベの案内の字
import { createBeltGuide } from './beltguide.js';   // 064: 動く床の案内の字
import { createFanGuide } from './fanguide.js';   // 069: 送風口の案内の字
import { createTateGuide } from './tateguide.js';   // 076: タテの盾の案内の字
import { createNaoGuide } from './naoguide.js';   // 078: ナオの緑の線の案内の字
import { createRainText } from './raintext.js';   // 084: 部品の雨の大きな字
import { createKinText } from './kintext.js';   // 084a: 金のゴツ 直った! の大きな字
import { createKinMark } from './kinmark.js';   // 084a: 金のゴツの画面の外の印
import { createMaigoText, createMaigoMark } from './maigotext.js';   // 088: 迷子のロボの字と札
import { createTorokkoText } from './torokkotext.js';   // 088b: 暴走トロッコの大きな字
import { recordRun, loadSave, TOTAL_GOAL } from './save.js';   // 091a: 遊びが終わったら直した数を覚える
import { goalTick, goalEnd, goalNews, resetGoals } from './goals.js';   // 093: 目標の判定 (数を読むだけ)
import { createGoalToast } from './goaltoast.js';   // 093a: 目標たっせいの札 (右下からすべって出る)
import { createGoalsUi } from './goalsui.js';   // 093b: 勲章の板 (右下のボタンと 12 個の札)
import { createSettingsUi } from './settingsui.js';   // 093g: 設定の板 (曲と効果音の大きさ)
import { bookTick, bookEnd, bookReset } from './book.js';   // 095/095b: ロボ帳の記録 (会った物と直した数)
import { createBookUi } from './bookui.js';   // 095: ロボ帳の板 (右上の丸いボタン «ロボ帳 B»)
import { createGoldEnd } from './goldend.js';   // 091b: 10,000 体 たっせい の金の帯と紙ふぶき
import { refreshGoalPanel } from './report.js';   // 098: goalEnd の後に日報の «つぎの目標» の札を作り直す

// createTextFrame({ audio, view, body }) → { bigText, combo, update(sim, screen, dtReal), reset() }
export function createTextFrame({ audio, view, body }) {
  // まとめて倒し (017): 毎コマ update して止まり (freeze) とゆれ (shake) をもらう。
  // 039b: まん中の大きな字 («まとめて» «連鎖» «海で»…) は js/bigtext.js が 1 つだけ出す。
  const bigText = createBigText();
  const combo = createCombo({ play: (k, n) => audio.play(k, n), big: bigText });
  // 097: 案内の字の取りまとめ (js/guide.js)。画面の «どう遊ぶか» の案内の字は
  // 1 度に 1 つだけ、ここから出す (大物・出来事の帯・体力の棒に重ならない)。
  const hintGuide = createHintGuide(body);
  const portText = createPortText({ big: bigText, guide: hintGuide });   // 034: 港の大波の字 (js/porttext.js)
  const blastText = createBlastText({ big: bigText });   // 039: 連鎖の字 (js/blasttext.js)
  const banner = createBanner(body);       // 041: 出来事の名前の帯 (js/banner.js)
  // 053b: はね飛ばしの大きな字 «はね飛ばし N!» (js/liftflytext.js)。
  const liftflyText = createLiftFlyText({ big: bigText });
  // 022: 始めの 10 秒の案内 (js/startguide.js)。毎コマ update して、始める時に reset する。
  const guide = createGuide(body);
  // 061: 空気ボンベの案内 (js/tanktext.js)。最初にボンベが 6 メートルの中に入った時 1 回だけ。
  const tankText = createTankText({ guide: hintGuide });
  // 064: 動く床の案内 (js/beltguide.js)。初めて動く床に乗った時 1 回だけ。
  const beltGuide = createBeltGuide({ guide: hintGuide });
  // 069: 送風口の案内 (js/fanguide.js)。初めて warn が出た時 1 回だけ。
  const fanGuide = createFanGuide({ guide: hintGuide });
  // 076: タテの案内 (js/tateguide.js)。S.blocks が初めて 6 をこえた時 1 回だけ。
  const tateGuide = createTateGuide({ guide: hintGuide });
  // 078: ナオの案内 (js/naoguide.js)。緑の線が初めて画面の中に出た時 1 回だけ。
  const naoGuide = createNaoGuide(body);
  // 084: 部品の雨の大きな字 (js/raintext.js)。出来事が rain で始まった時 1 回だけ。
  const rainText = createRainText({ big: bigText });
  // 084a: 金のゴツ 直った! の大きな字と、画面の外の印 (js/kintext.js・js/kinmark.js)。
  const kinText = createKinText({ big: bigText });
  const kinMark = createKinMark(body);
  // 088: 迷子のロボの大きな字 («ただいま! +1000») と、画面の外の印 2 つ。
  const maigoText = createMaigoText({ big: bigText });
  const maigoMark = createMaigoMark(body);
  // 088b: 暴走トロッコの大きな字 «暴走トロッコ!» (js/torokkotext.js)。
  const torokkoText = createTorokkoText({ big: bigText });
  // 051d: 効いているアイテムの札 (左上の工具の列の下)。遊びの計算は変えない。
  const effectBar = createEffectBar(document.getElementById('hud'), document.getElementById('hud-tools'));

  // 091a: 遊びの終わり (勝ち・負け・やめた時) に 1 回だけ recordRun する。
  // 091b: その回で 10,000 に届いた時、終わり (勝ち・負け) の画面に金の帯と紙ふぶき。
  const goldEnd = createGoldEnd(document.body);
  // 093a: 目標たっせいの札 (画面の右下)。goalNews() の id を札にして出す。
  const goalToast = createGoalToast(body);
  // 093b: 勲章の板 (右下の丸いボタン・キー Q)。選んだ服と始めの工具は goalsui が覚える。
  const goalsUi = createGoalsUi(body);
  // 093g: 設定の板 (右上の丸いボタン «設定 O»・キー O)。曲と効果音の大きさは audio へすぐ効かせる。
  const settingsUi = createSettingsUi(body, audio);
  // 095: ロボ帳の板 (右上の丸いボタン «ロボ帳 3 / 19»・キー B)。記録は js/book.js。
  const bookUi = createBookUi(body);
  // 095: 「画面に出たロボ」の見分け (view.toScreen で画面の中かを見る)。
  const onScreen = (e) => {
    const p = view.toScreen(e.x, e.r || 0.5, e.z);
    return p.ok && p.x >= 0 && p.x <= window.innerWidth && p.y >= 0 && p.y <= window.innerHeight;
  };
  let endSeen = false;
  let prevScreen = '';
  let goalAcc = 0;   // 093: goalTick は 1 秒に 5 回 (0.2 秒ごと)
  function noteEnd(sim, screen) {
    if (screen === prevScreen) return;
    prevScreen = screen;
    if (endSeen || !sim) return;
    if (screen === 'win' || screen === 'lose' || screen === 'title') {
      endSeen = true;
      const before = loadSave().total;
      const d = recordRun({ stage: sim.stage, kills: sim.kills, win: screen === 'win' });
      bookEnd();   // 095b: ロボ帳の直した数を記録へ書く (js/book.js)
      goldEnd.noteEnd(before < TOTAL_GOAL && d.total >= TOTAL_GOAL, screen);
      goalEnd(sim, d, { win: screen === 'win' });   // 093: 目標の終わり (1 回だけ)
      // 098: 日報は goalEnd より先に描かれる為、札がかなえたばかりの目標を出していた。
      // 記録を読み直して、いま出ている紙の札だけを作り直す。
      refreshGoalPanel(sim);
    }
  }

  function update(sim, screen, dtReal) {
    noteEnd(sim, screen);   // 091a: 終わりの数を覚える (js/save.js)。計算は変えない。
    // 039b: まん中の大きな字 (いつも 1 つだけ)。はね・うすく・消えを刻む。
    bigText.update(dtReal);
    // 093a: 目標たっせいの札の動き (すべって出る・待つ・引っこむ)。
    goalToast.update(dtReal);
    if (!sim) return;
    updateHud(sim, view.toScreen, bigText);
    // 051d: 効いているアイテムの札 (js/effectbar.js)。遊びの計算は変えない。
    if (effectBar) effectBar.update(sim);
    // 034: 港の大波の字 (js/porttext.js)。遊びの計算は変えない。
    portText.update(sim, dtReal, screen);
    // 039: 連鎖の字 (js/blasttext.js)。遊びの計算は変えない。
    blastText.update(sim, screen, dtReal, view.toScreen);
    // 053b: はね飛ばしの大きな字 (js/liftflytext.js)。遊びの計算は変えない。
    liftflyText.update(sim, screen);
    // 022: 案内 (js/startguide.js)。遊びの計算は変えない。床の点は view.toScreen が出す。
    guide.update(sim, screen, dtReal, view.toScreen);
    // 061: 空気ボンベの案内 (js/tanktext.js)。遊びの計算は変えない。
    tankText.update(sim, screen, dtReal, view.toScreen);
    // 064: 動く床の案内 (js/beltguide.js)。遊びの計算は変えない。
    beltGuide.update(sim, screen, dtReal, view.toScreen);
    // 069: 送風口の案内 (js/fanguide.js)。遊びの計算は変えない。
    fanGuide.update(sim, screen);
    // 076: タテの盾の案内 (js/tateguide.js)。遊びの計算は変えない。
    tateGuide.update(sim, screen, dtReal);
    // 078: ナオの緑の線の案内 (js/naoguide.js)。遊びの計算は変えない。
    naoGuide.update(sim, screen, dtReal, view.toScreen);
    // 097: 案内の字の取りまとめ (js/guide.js)。1 度に 1 つだけ。待つ決まりもここ。
    hintGuide.update(sim, screen, dtReal);
    // 084: 部品の雨の大きな字 (js/raintext.js)。遊びの計算は変えない。
    rainText.update(sim);
    // 084a: 金のゴツ 直った! の字と、画面の外の印。遊びの計算は変えない。
    kinText.update(sim);
    kinMark.update(sim, view.toScreen);
    // 088: 迷子のロボの字と、画面の外の印。遊びの計算は変えない。
    maigoText.update(sim);
    maigoMark.update(sim, view.toScreen);
    // 088b: 暴走トロッコの大きな字 (js/torokkotext.js)。遊びの計算は変えない。
    torokkoText.update(sim);
    // 041: 出来事の名前の帯 (js/banner.js)。遊びの計算は変えない。
    banner.update(sim, screen, dtReal);
    // 093: 目標 (js/goals.js)。遊びの間に 1 秒に 5 回、数を読むだけ。
    if (screen === 'play') {
      goalAcc += dtReal;
      if (goalAcc >= 0.2) { goalAcc = 0; goalTick(sim, loadSave()); bookTick(sim, onScreen); }
      // 093a: 新しくかなった目標の札を、画面の右下に出す。
      const ids = goalNews();
      if (ids.length > 0) goalToast.note(ids);
    }
  }

  function reset() {
    endSeen = false;        // 091a: 次の回の終わりにもう 1 回覚えられる様に
    goldEnd.reset();        // 091b: 金の帯と紙ふぶきを消す
    bigText.reset();      // 039b: まん中の大きな字を消す
    banner.reset();       // 041: 出来事の名前の帯を消す
    liftflyText.reset();  // 053b: はね飛ばしの字の数えをリセット
    guide.reset();   // 022: 始めの 10 秒の案内を、この回の始まりに立て直す。
    hintGuide.reset(); // 097: 案内の字の取りまとめを、この回の始まりに立て直す。
    tankText.reset();   // 061: 空気ボンベの案内の字を、この回の始まりに立て直す。
    beltGuide.reset();  // 064: 動く床の案内の字を、この回の始まりに立て直す。
    fanGuide.reset();   // 069: 送風口の案内の字を、この回の始まりに立て直す。
    tateGuide.reset(); // 076: タテの盾の案内の字を、この回の始まりに立て直す。
    naoGuide.reset(); // 078: ナオの緑の線の案内の字を、この回の始まりに立て直す。
    rainText.reset(); // 084: 部品の雨の大きな字を、この回の始まりに立て直す。
    kinText.reset(); // 084a: 金のゴツの字を、この回の始まりに立て直す。
    kinMark.reset(); // 084a: 金のゴツの画面の外の印を消す。
    maigoText.reset(); // 088: 迷子のロボの字を、この回の始まりに立て直す。
    maigoMark.reset(); // 088: 迷子のロボの画面の外の印を消す。
    torokkoText.reset(); // 088b: 暴走トロッコの字を、この回の始まりに立て直す。
    goalToast.reset(); // 093a: 目標たっせいの札を消す。
    goalsUi.reset();   // 093b: 勲章の板を閉じる (次の回の始まりに備える)。
    settingsUi.reset(); // 093g: 設定の板を閉じる (次の回の始まりに備える)。
    bookUi.reset();     // 095: ロボ帳の板を閉じる (次の回の始まりに備える)。
    bookReset();        // 095b: ロボ帳のこの回の直した数を立て直す。
    resetGoals(); goalAcc = 0; // 093: 目標の番地を、この回の始まりに立て直す。
    resetComboBest();  // 098: この回の «まとめて» の一番多い数を 0 に (日報が comboBest() を読む)。
  }

  return { bigText, combo, update, reset };
}