// 終わり (勝ち・負け) の画面の飾り (A12 → 092a)。
// 092a: 勝ちと負けの画面は 1 枚の紙の「整備日報」になった (js/report.js が
// 左の列を作り、紙とかんは index.html と css/screens.css)。計算は変えない:
// 数は sim のまま、ここは表示だけ。荷札の工具の絵は cards.js の drawIcon を
// 使い回す (日報の右の列 = 棒グラフは次の頼み)。
import { killParts } from './killparts.js';   // 092: 直した数の内わけ (日報の棒グラフの元)
import { renderReport } from './report.js';   // 092a: 整備日報の紙

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// 終わり画面の箱 (lose-stats / win-stats = 日報の左の列) を作り直す。
// sim: { score, kills, time, tools, killsBy, hp, stage, bestChain, ... }。
// 中身は js/report.js の renderReport (092a)。計算は sim に残したまま。
export function renderEndStats(box, sim, opts) {
  // 092: 内わけを 1 度だけ作って window.__partsに入れておく (絵は次の頼み)。
  if (typeof window !== 'undefined') window.__parts = killParts(sim);
  renderReport(box, sim, opts);
}

// 丸 stamp (整備ずみ / また明日) を紙之上 (0.5 秒後) に着地させる。
// 作り直しの時は animation をやり直す (remove → reflow → add)。
export function slamStamp(el) {
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}