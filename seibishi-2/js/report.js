// 092a: 整備日報 (終わり = 勝ち・負けの 1 枚の紙)。js/screens.js の
// renderEndStats から呼ばれる。紙のかたちは index.html と css/screens.css、
// 音は js/audio-report.js。ここは左の列 (数) を作り、092b: 右の列
// (report-right = 棒グラフ) は js/reportchart.js の renderChart に任せる。
// 遊びの計算 (js/sim/) は変えない。数は sim のまま読むだけ。
import { getStage } from './sim/stages/index.js';
import { playReportSfx } from './audio-report.js';
import { renderChart, addRecordBand } from './reportchart.js';   // 092b: 右の列 (棒グラフ)・092d: 金の帯
import { GOALS, goalProgress } from './goals.js';   // 093a: 「つぎの目標」の表と進み (計算は変えない)
import { loadSave } from './save.js';   // 093a: かなった目標の覚え (読み取るだけ)
import { comboBest } from './combo.js';   // 098: この遊びで一番多かった «まとめて» の数

const COUNT_MS = 1000;   // 「直したロボ」の 0 から上げ (1.0 秒)

// 時間と数の形 (screens.js の fmtTime と同じ形。ここだけ self-contained に)。
function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function fmtNum(n) {
  return String(Math.floor(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 1 行: 左に名前・右に数。
function addRow(box, label, value, cls) {
  const r = document.createElement('div');
  r.className = 'report-row' + (cls ? ' ' + cls : '');
  const l = document.createElement('div');
  l.className = 'report-label';
  l.textContent = label;
  const n = document.createElement('div');
  n.className = 'report-num';
  n.textContent = value;
  r.appendChild(l);
  r.appendChild(n);
  box.appendChild(r);
  return n;
}

// 093a: 「つぎの目標」の札。左の列の「新しい記録!」の帯の場所の 12px 下
// (帯が無い時も同じ場所: 帯の余白 14 + 高さ 44 + 12 = 70px) に出す。
// はばは左の列いっぱい・高さ 48px。下のふちに、進んだ分だけのびる細い棒。
// まだの物の中で、一番近い物 (now ÷ need が一番大きい物) を 1 つ選ぶ。
// 全部かなった時は «目標は ぜんぶ達成!»。下のボタンとの間は 10px より広く
// (左の列の一番長い時も、ボタンより上におさまる。右の列は棒グラフの所)。
function buildGoalPanel(box, s) {
  // 帯が入ったか (HTMLCollection でも動く様に、for で見る)。
  let hasBand = false;
  const ch = box.children;
  if (ch && typeof ch.length === 'number') {
    for (let i = 0; i < ch.length; i++) {
      if (ch[i].className === 'rc-band') { hasBand = true; break; }
    }
  }
  let save = null;
  try { save = loadSave(); } catch (e) { save = null; }
  let best = null, bestR = -1;
  for (const g of GOALS) {
    if (save && save.goals && save.goals[g.id]) continue;
    const p = goalProgress(g.id, s, save);
    const r = Math.min(1, (p.now || 0) / (p.need || 1));
    if (r > bestR) { bestR = r; best = { g, p, r }; }
  }
  const panel = document.createElement('div');
  panel.className = 'rg-panel';
  if (panel.style) panel.style.marginTop = (hasBand ? 12 : 70) + 'px';
  const title = document.createElement('div');
  title.className = 'rg-title';
  title.textContent = 'つぎの目標';
  panel.appendChild(title);
  const row = document.createElement('div');
  row.className = 'rg-row';
  const name = document.createElement('div');
  name.className = 'rg-name';
  const num = document.createElement('div');
  num.className = 'rg-num';
  // 093c: 1 回だけの目標 (need === 1) は、右の数と棒を出さない。
  const oneShot = !!best && best.p.need === 1;
  if (best) {
    name.textContent = best.g.label;
    if (!oneShot) num.textContent = Math.floor(best.p.now) + ' / ' + best.p.need;
  } else {
    name.textContent = '目標は ぜんぶ達成!';
  }
  row.appendChild(name);
  row.appendChild(num);
  panel.appendChild(row);
  const track = document.createElement('div');
  track.className = 'rg-track';
  const bar = document.createElement('div');
  bar.className = 'rg-bar';
  if (oneShot) {
    // 1 回だけの目標: 右の数と下の棒は出さない (札の高さは 48px のまま)。
    if (num.style) num.style.display = 'none';
    if (track.style) track.style.display = 'none';
  } else if (bar.style) bar.style.width = Math.round((best ? bestR : 1) * 100) + '%';
  track.appendChild(bar);
  panel.appendChild(track);
  return panel;
}

function addGoalPanel(box, s) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
  box.appendChild(buildGoalPanel(box, s));
}

// 098: いま出ている紙の «つぎの目標» の札だけを、記録を読み直して作り直す。
// 日報 (renderReport) は goalEnd (js/textframe.js の noteEnd) より先に描かれるため、
// 札がかなえたばかりの目標を出していた。noteEnd が goalEnd のすぐ後にこれを呼ぶ。
export function refreshGoalPanel(sim) {
  if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
  const s = sim || {};
  for (const id of ['win-stats', 'lose-stats']) {
    const box = document.getElementById(id);
    if (!box || !box.children) continue;
    // いま出ている紙だけ作り直す (.hidden の画面はとばす)。
    const screen = typeof box.closest === 'function' ? box.closest('.screen') : null;
    if (screen && screen.classList && screen.classList.contains('hidden')) continue;
    let old = null;
    for (let i = 0; i < box.children.length; i++) {
      if (box.children[i].className === 'rg-panel') { old = box.children[i]; break; }
    }
    if (!old) continue;
    const fresh = buildGoalPanel(box, s);
    if (typeof old.remove === 'function') old.remove();
    box.appendChild(fresh);
  }
}

// 左の列 (box = #lose-stats / #win-stats) を作り直す。
// sim: { stage, time, kills, bestChain, seaKills, windKills, beltKills, score }。
// 全部 0 でも同じ形で作る (行の無い物は無いだけ)。
export function renderReport(box, sim) {
  if (box._raf != null) { cancelAnimationFrame(box._raf); box._raf = null; }
  box.innerHTML = '';
  const s = sim || {};
  // 時間 (RULES 8 の数はそのまま)。092c: 場所の名前は左の列の行をやめ、
  // 橙の帯の右のはし (20px の白い字) に出す (下の report-place が入れる)。
  addRow(box, '時間', fmtTime(s.time));
  // 直したロボ: この行だけ 44px・0 から 1.0 秒で数が上がる。
  const killsEl = addRow(box, '直したロボ', '0', 'report-big');
  // まとめて直した一番多い数 (098: この遊びで一番多かった «まとめて» の数。
  // js/combo.js の comboBest()。港のバクの連なり (S.bestChain) は読まない)。
  addRow(box, 'まとめて直した一番多い数', fmtNum(comboBest()));
  // その場所だけの数 (海・風・ベルト)。有る物だけ 1 行ずつ。
  const sea = s.seaKills || 0;
  const wind = s.windKills || 0;
  const belt = s.beltKills || 0;
  if (sea > 0) addRow(box, '海で', fmtNum(sea));
  if (wind > 0) addRow(box, '風で', fmtNum(wind));
  if (belt > 0) addRow(box, 'ベルトで', fmtNum(belt));
  // 点。
  addRow(box, '点', fmtNum(s.score));

  // 数え上げ: 0 から目標まで 1.0 秒 (ease-out)。
  const target = s.kills || 0;
  const t0 = performance.now();
  const tick = (now) => {
    const p = Math.min(1, Math.max(0, (now - t0) / COUNT_MS));
    const e = 1 - Math.pow(1 - p, 3);
    killsEl.textContent = fmtNum(Math.round(target * e));
    box._raf = p < 1 ? requestAnimationFrame(tick) : null;
  };
  box._raf = requestAnimationFrame(tick);

  // 092b: 右の列 (index.html の report-right) があれば、棒グラフを作る。
  // 左の箱と同じ .report-body の中から探す (無い所は左の列だけ)。
  const parent = box.parentElement;
  const chart = parent && typeof parent.querySelector === 'function'
    ? parent.querySelector('.report-right') : null;
  if (chart) renderChart(chart, s);

  // 092d: 「新しい記録!」の金の帯は左の列の «点» の行の下 (14px あき) に出す
  // (右の列の一番下だと 7 本の時の下のボタンに隠れる為)。棒の数は関係ない。
  addRecordBand(box, s);

  // 093a: 「つぎの目標」の札 (帯の場所の 12px 下。帯が無い時も同じ場所)。
  addGoalPanel(box, s);

  // 092c: 場所の名前は帯の右のはし (.report-place) に入れる。
  // closest が無い所 (node の点検など) では何も起らない。
  const paper = typeof box.closest === 'function' ? box.closest('.report-paper') : null;
  const place = paper && typeof paper.querySelector === 'function'
    ? paper.querySelector('.report-place') : null;
  if (place) place.textContent = getStage(s.stage).name;

  // 音: 紙が下りる「しゅっ」と、はんこ着地 (0.5 秒後) の「ぺたん」。
  playReportSfx('drop');
  if (typeof setTimeout === 'function') {
    setTimeout(() => playReportSfx('stamp'), 500);
  }
}