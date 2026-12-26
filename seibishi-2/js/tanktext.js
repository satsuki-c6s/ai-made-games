// 061: 空気ボンベの案内。遊び始めて最初にボンベが 6 メートルの中に入った時、
// 1 回だけ「赤いボンベに さわって、にげよう!」を js/guide.js の showGuide に頼む (097)。
// 出すきっかけの決まり (1 回だけ) はそのまま。字の場所・重なり・待ちは js/guide.js が 1 か所で見る。
// DOM の物だけ。遊びの計算 (js/sim/) は変えない。js/textframe.js から毎コマ呼ぶ。
const TEXT = '赤いボンベに さわって、にげよう!';
const RANGE = 6;    // この距さより近いボンベが出たら案内する (メートル)
const DUR = 2.5;    // 出す秒

export function createTankText({ guide }) {
  let shown = false;   // この回ですでに出したか

  function update(S, screen) {
    if (screen !== 'play' || S == null || S.tanks == null) return;
    if (shown) return;
    // 最初にボンベが 6 メートルの中に入った刻み (1 回だけ)。
    const ts = S.tanks;
    for (let i = 0; i < ts.length; i++) {
      if (Math.hypot(S.player.x - ts[i].x, S.player.z - ts[i].z) <= RANGE) {
        shown = true;
        guide.showGuide(TEXT, DUR);
        break;
      }
    }
  }

  function reset() { shown = false; }

  return { update, reset };
}
