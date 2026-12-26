// 064: 動く床の案内。主人公が初めて動く床に乗った時、1 回だけ
// 「敵をさそって、修理機へ はこぼう!」を js/guide.js の showGuide に頼む (097)。
// 出すきっかけの決まり (1 回だけ) はそのまま。字の場所・重なり・待ちは js/guide.js が 1 か所で見る。
// DOM の物だけ。遊びの計算 (js/sim/) は変えない。js/textframe.js から毎コマ呼ぶ。
const TEXT = 'ロボをさそって、修理機へ はこぼう!';
const DUR = 2.5;    // 出す秒

export function createBeltGuide({ guide }) {
  let shown = false;   // この回ですでに出したか

  function update(S, screen) {
    if (screen !== 'play' || S == null || S.belts == null) return;
    if (shown) return;
    // 最初に動く床に乗った刻み (1 回だけ)。
    const p = S.player;
    const bs = S.belts;
    for (let i = 0; i < bs.length; i++) {
      const b = bs[i];
      if (Math.abs(p.z - b.z) < b.w / 2 &&
          p.x >= Math.min(b.x0, b.x1) && p.x <= Math.max(b.x0, b.x1)) {
        shown = true;
        guide.showGuide(TEXT, DUR);
        break;
      }
    }
  }

  function reset() { shown = false; }

  return { update, reset };
}
