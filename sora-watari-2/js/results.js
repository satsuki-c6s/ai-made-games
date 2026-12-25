// I36: 結果の画面 — 各ラウンドの成績 (順位・落ちた回数・かかった時間・
// 通った/脱落) を 記録する 純粋な論理。
// gamstate.js / flow.js / rank.js と同じ流儀 (three/DOM/音を知らない) なので
// node から 早回しして 検証できる (tools/test-results.mjs)。
//
// 記録のタイミング (main.js の handleStateEvent):
//   - 'roundEnd' の出来事時点で そのラウンドの 1 行を record する。
//     endRound は tick の中で 先に 済んでいるので、この時点の
//     qualifiedIds / finishOrder は 確定済みの値。
//   - ラウンドごとの 落ちた回数 = gs.playerFalls (通算) の 差分
//     (ラウンドの始めに 基準を取る)。
//   - かかった時間 = ゴール済みなら finishTime (ラウンドの 経過時間)。
//     ゴールしなかったら null (結果画面では 「—」と 表示する)。

// 秒 → "m:ss.t" (小数 1 桁)。null/未定義/負は 「—」。
export function fmtTime(t) {
  if (typeof t !== 'number' || !isFinite(t) || t < 0) return '—';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// I59 3周目 (回 193): リーダーとの差 — "+x.x" (秒・小数 1 桁)。
//   ラウンド終わりの成績表の 時間栏の うしろに 出す (2位 以降)。
//   null/未定義/非有限/負 と 0.05 秒 未満 (リーダー自身 や
//   丸めると 0 になる 差) は '' (出さない)。
export function fmtGap(gap) {
  if (typeof gap !== 'number' || !isFinite(gap) || gap < 0.05) return '';
  return `+${gap.toFixed(1)}`;
}

// I36 2周目: 成績の まとめ (純粋な論理)。結果の画面の 「ごうけい」行が 使う。
//   totalFalls    — 全ラウンドの 落ちた回数の 合計 (負は 0 として 足す)
//   totalTime     — ゴールした ラウンドの 時間の 合計 (秒)。
//                   ゴールしなかった ラウンド (time null)は 足さない。
//   roundsCleared — 通った ラウンドの 数
//   bestRank      — 通った ラウンドの うち 一番良い 順位 (通った 行が
//                   無ければ 0)
export function summarize(stats) {
  let totalFalls = 0, totalTime = 0, roundsCleared = 0, bestRank = 0;
  for (const s of stats || []) {
    totalFalls += Math.max(0, Math.floor(s.falls || 0));
    if (typeof s.time === 'number' && isFinite(s.time) && s.time >= 0) totalTime += s.time;
    if (s.qualified) {
      roundsCleared++;
      if (s.rank > 0 && (bestRank === 0 || s.rank < bestRank)) bestRank = s.rank;
    }
  }
  return { totalFalls, totalTime, roundsCleared, bestRank };
}

export function makeRoundStats() {
  const list = [];
  return {
    list,
    reset() { list.length = 0; },
    // entry: { round, qualified, rank, falls, time, course }
    //   rank 0 以下 = 順位不明 ('-')・falls は 0 未満を 0 に・
    //   time が 有限の 数でなければ null・
    //   I63 2周目 (回 167): course = その ラウンドの コース名
    //   (文字列でなければ '' — 表の コース名列で 使う)。
    record(entry) {
      list.push({
        round: entry.round,
        course: (typeof entry.course === 'string' && entry.course.trim() !== '')
          ? entry.course.trim() : '',
        qualified: !!entry.qualified,
        rank: entry.rank > 0 ? Math.floor(entry.rank) : 0,
        falls: Math.max(0, Math.floor(entry.falls || 0)),
        time: (typeof entry.time === 'number' && isFinite(entry.time) && entry.time >= 0)
          ? entry.time : null,
      });
    },
  };
}
