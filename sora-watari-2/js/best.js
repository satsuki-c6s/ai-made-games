// I63 (回 137): 一番の記録 — 「これまでの一番」を localStorage に 残す
// 純粋な論理 (three/DOM/音を知らない — results.js と同じ流儀)。
// localStorage の 触り方 (try/catch・JSON の 検査) だけ loadBest/saveBest に
// 集約してあり、storage は 引数で 受け取る (node の test-best.mjs では
// 偽の storage を 渡して 検証する)。
//
// 記録の 中身 (best):
//   bestRank — 通ったラウンドのうち 一番良い順位 (通った行が 無ければ 0)
//   bestTime — ゴールしたラウンドのうち 一番速い1ラウンドの時間 (秒・
//              ゴールなしなら null)
//   bestTotal — I63 3周目 (回 197): 通った ラウンドの 時間の 合計の
//              一番 (秒・ゴールなしなら null)。古い 記録 (bestTotalの
//              無い もの)は sanitizeBest が null 寄せる ので そのまま
//              読める (storage の 形式は 変えていない)。
//   wins     — 優勝した 回数 (通算)
//   runs     — 遊んだ 回数 (通算・ゲームの終わり に 1 回 数える)

export const BEST_KEY = 'sorawatari.best.v1';

export function emptyBest() {
  return { bestRank: 0, bestTime: null, bestTotal: null, wins: 0, runs: 0 };
}

// 壊れた/不正な best を 空の best に 寄せる (loadBest の 守り)。
// 数値でなければ 0/null に 丸める — 表が 壊れた 値で 壊れないように。
export function sanitizeBest(b) {
  const out = emptyBest();
  if (!b || typeof b !== 'object') return out;
  const rank = b.bestRank;
  out.bestRank = (typeof rank === 'number' && isFinite(rank) && rank >= 1)
    ? Math.floor(rank) : 0;
  const t = b.bestTime;
  out.bestTime = (typeof t === 'number' && isFinite(t) && t >= 0) ? t : null;
  // I63 3周目 (回 197): 合計時間の 一番 — 古い 記録には キーが 無いので
  //   undefined → null (表が 壊れた 値で 壊れない のは 他の 欄と 同じ)。
  const tt = b.bestTotal;
  out.bestTotal = (typeof tt === 'number' && isFinite(tt) && tt >= 0) ? tt : null;
  const w = b.wins;
  out.wins = (typeof w === 'number' && isFinite(w) && w >= 1) ? Math.floor(w) : 0;
  const r = b.runs;
  out.runs = (typeof r === 'number' && isFinite(r) && r >= 1) ? Math.floor(r) : 0;
  return out;
}

// いまの ゲームの 成績 (results.js の list + 優勝したか) から
// 「いまの 一番」を 作る (純粋)。
export function currentFromStats(stats, win) {
  let bestRank = 0, bestTime = null;
  // I63 3周目 (回 197): 合計時間 — ゴールした ラウンドの 時間の 合計
  //   (results.js の summarize().totalTime と 同じ 流儀: 時間の 無い行は
  //   足さない)。ゴールが 1つも 無ければ null。
  let totalTime = 0, hasTime = false;
  for (const s of stats || []) {
    if (s.qualified && s.rank > 0 && (bestRank === 0 || s.rank < bestRank)) bestRank = s.rank;
    if (typeof s.time === 'number' && isFinite(s.time) && s.time >= 0
      && (bestTime === null || s.time < bestTime)) bestTime = s.time;
    if (typeof s.time === 'number' && isFinite(s.time) && s.time >= 0) {
      totalTime += s.time; hasTime = true;
    }
  }
  return { bestRank, bestTime, bestTotal: hasTime ? totalTime : null, win: !!win };
}

// いまの 一番 (cur) と これまでの 一番 (prev・null 可) を 合わせて
// 新しい best を 作る (純粋)。
//   戻り値: { best, isNew, hadPrev }
//   isNew — 「しんきろく」の しるし。hadPrev (過去の記録が 一度でも
//           残っている) の うえで 順位か 時間の どちらかが 伸びた時だけ
//           真。はじめての 記録では false (「いまが 一番」と 表示する)。
export function mergeBest(prev, cur) {
  const p = sanitizeBest(prev);
  const hadPrev = p.bestRank > 0 || p.bestTime !== null || p.runs > 0 || p.wins > 0;
  const c = {
    bestRank: (cur && typeof cur.bestRank === 'number') ? cur.bestRank : 0,
    bestTime: (cur && typeof cur.bestTime === 'number' && isFinite(cur.bestTime)) ? cur.bestTime : null,
    // I63 3周目 (回 197): cur に bestTotal が 無ければ null (古い 呼び出し
    //   や 検査の 値でも 壊れない)。
    bestTotal: (cur && typeof cur.bestTotal === 'number' && isFinite(cur.bestTotal) && cur.bestTotal >= 0)
      ? cur.bestTotal : null,
    win: !!(cur && cur.win),
  };
  const rankImproved = c.bestRank >= 1 && (p.bestRank === 0 || c.bestRank < p.bestRank);
  const timeImproved = c.bestTime !== null && (p.bestTime === null || c.bestTime < p.bestTime);
  // I63 3周目 (回 197): 合計時間の 伸び — 前の 記録に 合計が 無ければ
  //   初記録 として 数える (順位/時間の 伸びと 同じ 約束)。
  const totalImproved = c.bestTotal !== null && (p.bestTotal === null || c.bestTotal < p.bestTotal);
  const best = {
    bestRank: rankImproved ? c.bestRank : p.bestRank,
    bestTime: timeImproved ? c.bestTime : p.bestTime,
    bestTotal: totalImproved ? c.bestTotal : p.bestTotal,
    wins: p.wins + (c.win ? 1 : 0),
    runs: p.runs + 1,
  };
  return { best, isNew: hadPrev && (rankImproved || timeImproved || totalImproved), hadPrev };
}

// I63 2周目 (回 167): 成績の 表の 行ごとの 「しんきろく」 しるし。
//   stats (results.js の list) と 前の 一番 (prev・null 可) と
//   いまの 一番 (cur・currentFromStats の 戻り値) から、
//   行と 同じ 並びの [{ rank, time }, ...] を 返す (純粋)。
//   - rank — その 行の 順位が いまの 一番 かつ 前より 伸びた
//     (前の 一番に 順位が 無ければ 初記録 として 真)。
//   - time — その 行の 時間が いまの さいそく かつ 前より 速い
//     (前の 一番に 時間が 無ければ 初記録 として 真)。
//   はじめての プレイ (hadPrev が 偽 — 比べる 記録が 無い) では
//   全部 false (mergeBest の isNew と 同じ 約束 — しんきろく しるしは
//   「前と 比べて 伸びた」の ときに だけ 付ける)。
export function rowNewFlags(stats, prev, cur) {
  const p = sanitizeBest(prev);
  const hadPrev = p.bestRank > 0 || p.bestTime !== null || p.runs > 0 || p.wins > 0;
  const c = (cur && typeof cur === 'object') ? cur : { bestRank: 0, bestTime: null };
  const out = [];
  for (const s of stats || []) {
    let rank = false, time = false;
    if (hadPrev) {
      if (s && s.qualified && s.rank > 0 && c.bestRank > 0 && s.rank === c.bestRank
        && (p.bestRank === 0 || s.rank < p.bestRank)) rank = true;
      if (s && typeof s.time === 'number' && isFinite(s.time) && s.time >= 0
        && typeof c.bestTime === 'number' && isFinite(c.bestTime) && c.bestTime >= 0
        && s.time === c.bestTime
        && (p.bestTime === null || s.time < p.bestTime)) time = true;
    }
    out.push({ rank, time });
  }
  return out;
}

// storage (localStorage 相当) から 読む。無い/壊れていたら emptyBest()。
export function loadBest(storage) {
  try {
    if (!storage || typeof storage.getItem !== 'function') return emptyBest();
    const raw = storage.getItem(BEST_KEY);
    if (typeof raw !== 'string' || raw === '') return emptyBest();
    return sanitizeBest(JSON.parse(raw));
  } catch {
    return emptyBest();
  }
}

// storage に 書く。書けなくても 例外を 外に 出さない (プライベートモード等)。
export function saveBest(storage, best) {
  try {
    if (!storage || typeof storage.setItem !== 'function') return false;
    storage.setItem(BEST_KEY, JSON.stringify(sanitizeBest(best)));
    return true;
  } catch {
    return false;
  }
}