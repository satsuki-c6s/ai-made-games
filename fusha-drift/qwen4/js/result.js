// js/result.js — 結果の画面の組み立て (第 26 回 / I24)
// three も DOM も触らない純粋モジュール (itemcollide.js / launch.js と同じ流儀)。
// node でテストできるようにしてある。表示の装飾 (行の目立たせ・色) は main.js が行う。

// 順位に合わせた乗り手の動き (ART「乗り手: 喜ぶ」):
//   1 位 → 'win'   (大きく喜ぶ: 跳ねる・帽子がはねる・背を反らす)
//   2〜3 位 → 'happy' (小さく喜ぶ: やさしく跳ねる)
//   4〜8 位 → 'sad'   (がっかり: 前かがみに沈む・ゆっくり摇れる)
export function moodForRank(rank) {
  if (rank === 1) return 'win';
  if (rank >= 2 && rank <= 3) return 'happy';
  return 'sad';
}

// 結果画面のかんたんなひとこと (自分の順位で変える)
export function resultMessage(rank) {
  if (rank === 1) return '優勝!';
  if (rank >= 2 && rank <= 3) return '惜しい!';
  return 'また挑戦してね!';
}

// 8 台分の行を作る。order は computeOrder() の並び (先頭が 1 位)。
// finished でないカートは「今の進捗からゴールまで走る」と予想した記録を付ける。
// fmtTime(ms) は main.js の書式 (m:ss.d) を渡す。
export function buildResultRows(order, nowMs, L, fmtTime) {
  return order.map((r, i) => {
    const rank = i + 1;
    let timeStr;
    let est = false;
    if (r.finished) {
      timeStr = fmtTime(r.finishTime);
    } else {
      // 予想: 残りの周数を、このカートの基準速さで走った時間として足す
      const remain = Math.max(0, 3 - (r.raceProgress || 0));
      timeStr = fmtTime(nowMs + (remain * L / Math.max(10, r.base || 20)) * 1000);
      est = true;
    }
    return {
      rank,
      name: r.def.name,
      color: '#' + r.def.color.toString(16).padStart(6, '0'),
      timeStr,
      est,
      isPlayer: !!r.isPlayer,
      mood: moodForRank(rank),
    };
  });
}
