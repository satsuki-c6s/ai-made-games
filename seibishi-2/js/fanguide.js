// 069: 送風口の案内。発電所の屋上で初めて warn が出た時、1 回だけ
// 「オレンジの輪に、ロボを さそいこもう!」を js/guide.js の showGuide に頼む (097)。
// 097: bigtext の 'wind' は案内では使わない (数の «風で 8 体» はそのまま)。
// 大物がいる間の待ちや出来事の帯との重なりは js/guide.js の待つ決まりが見る。
// DOM の物だけ。遊びの計算 (js/sim/) は変えない。js/textframe.js から毎コマ呼ぶ。
const TEXT = 'オレンジの輪に、ロボを さそいこもう!';
const DUR = 2.5;    // 出す秒

export function createFanGuide({ guide }) {
  let shown = false;   // この回ですでに出したか

  function update(S, screen) {
    if (screen !== 'play' || S == null || S.fans == null) return;
    if (shown) return;
    // 初めて warn が出た刻み (1 回だけ)。
    const fs = S.fans;
    for (let i = 0; i < fs.length; i++) {
      if (fs[i].st !== 'warn') continue;
      shown = true;
      guide.showGuide(TEXT, DUR);
      break;
    }
  }

  function reset() { shown = false; }

  return { update, reset };
}
