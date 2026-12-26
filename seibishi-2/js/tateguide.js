// 076: タテの案内。S.blocks が初めて 6 をこえた時、1 回だけ
// 「盾の後ろへ まわりこもう」を js/guide.js の showGuide に頼む (097)。
// 出すきっかけの決まり (1 回だけ) はそのまま。字の場所・重なり・待ちは js/guide.js が 1 か所で見る。
// DOM の物だけ。遊びの計算 (js/sim/) は変えない。js/textframe.js から毎コマ呼ぶ。
const TEXT = '盾の後ろへ まわりこもう';
const DUR = 2.5;    // 出す秒

export function createTateGuide({ guide }) {
  let shown = false;   // この回ですでに出したか

  function update(S, screen) {
    if (screen !== 'play' || S == null) return;
    // 始めて S.blocks が 6 をこえた刻み (1 回だけ)。
    if (!shown && S.blocks != null && S.blocks > 6) {
      shown = true;
      guide.showGuide(TEXT, DUR);
    }
  }

  function reset() { shown = false; }

  return { update, reset };
}
