// 092b: 整備日報の右の列 (はば 400 の report-right)。「直した数の中身」の
// 棒グラフ。数は js/killparts.js の killParts(S) を使う (計算は変えない)。
// 工具の絵は cards.js の drawIcon を使い回す。
// 工具でない物の絵は、その物の色の小さな丸 (ここだけの简单的なかたち)。
// js/report.js の renderReport から、右の列が見つかればば呼ばれる。
// 092d: 棒の中に名前 (js/killparts.js の name) を出す。「新しい記録!」の
// 金の帯は左の列の «点» の行の下 (14px あき・はば 400・高さ 44) に出す為、
// addRecordBand を export し、report.js が左の列に呼ぶ (ここは呼ばない)。
import { killParts } from './killparts.js';
import { drawIcon } from './cards.js';
import { loadSave } from './save.js';
import { playChartSfx } from './audio-chart.js';

const MAX_BARS = 7;          // 多い順に 7 本まで。8 本目からは「そのほか」へ。
const OTHER = { id: 'other', name: 'そのほか', color: '#b9ac95' };

function fmtNum(n) {
  return String(Math.floor(n || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

// 棒にする物を作る (多い順 7 本まで)。合計は killParts のまま (S.kills と同じ)。
// 8 本目からは「そのほか」に足す。「そのほか」が 7 本に入らない時は、
// 7 本目を「そのほか」に置き換える (棒は必ず 7 本まで)。
export function chartBars(sim) {
  const list = killParts(sim || {});
  if (list.length <= MAX_BARS) return list;
  const oi = list.findIndex((p) => p.id === 'other');
  const otherIn = oi >= 0 && oi < MAX_BARS;
  const keep = otherIn ? MAX_BARS : MAX_BARS - 1;
  const bars = list.slice(0, keep).map((p) => ({ id: p.id, name: p.name, color: p.color, n: p.n }));
  let rest = 0;
  for (let i = keep; i < list.length; i++) rest += list[i].n;
  if (otherIn) {
    for (const b of bars) if (b.id === 'other') b.n += rest;
  } else {
    bars.push({ id: OTHER.id, name: OTHER.name, color: OTHER.color, n: rest });
  }
  return bars;
}

// 28px の絵。工具は cards.js の drawIcon、工具でなければ色の丸。
// canvas が無い所 (node の点検など) では null (絵なしでも棒は出る)。
function makeIcon(part) {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  if (!cv || typeof cv.getContext !== 'function') return null;
  cv.width = 56; cv.height = 44;
  cv.className = 'rc-icon';
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  if (part.id in { neji: 1, spana: 1, den: 1, drone: 1, jisyaku: 1, tekkotsu: 1 }) {
    ctx.scale(56 / 120, 44 / 92);
    drawIcon(ctx, part.id);
  } else {
    // 工具でない物: その色の丸 + 濃いふち。
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.arc(28, 22, 16, 0, Math.PI * 2);
    ctx.fillStyle = part.color; ctx.fill();
    ctx.strokeStyle = '#2a2230'; ctx.lineWidth = 5; ctx.stroke();
  }
  return cv;
}

// 右の列 (box = #lose-chart / #win-chart) を作り直す。
// sim: { stage, kills, killsBy, seaKills, … } (renderReport と同じ物)。
export function renderChart(box, sim) {
  if (box._raf != null) { cancelAnimationFrame(box._raf); box._raf = null; }
  box.innerHTML = '';
  const s = sim || {};
  const bars = chartBars(s);

  // 見出し「直した数の中身」。
  const title = document.createElement('div');
  title.className = 'rc-title';
  title.textContent = '直した数の中身';
  box.appendChild(title);

  // 棒が無い時 (全部 0) は見出しだけで終わる。
  if (bars.length === 0) return;

  const max = Math.max(1, ...bars.map((b) => b.n));
  const fills = [];
  bars.forEach((b, i) => {
    const row = document.createElement('div');
    row.className = 'rc-row';
    const icon = makeIcon(b);
    if (icon) row.appendChild(icon);
    const track = document.createElement('div');
    track.className = 'rc-track';
    const fill = document.createElement('div');
    fill.className = 'rc-fill';
    fill.style.background = b.color;
    fill.style.width = '0%';
    fill.dataset.n = String(b.n);
    track.appendChild(fill);
    // 092d: 棒の中の左のはし (左から 8px) に名前 (14px の太字・こい茶・
    // 白いふち 2px。css の .rc-name)。名前は killParts の name そのまま。
    const name = document.createElement('div');
    name.className = 'rc-name';
    name.textContent = b.name;
    track.appendChild(name);
    row.appendChild(track);
    const num = document.createElement('div');
    num.className = 'rc-num';
    num.textContent = fmtNum(b.n);
    row.appendChild(num);
    row.title = b.name;
    box.appendChild(row);
    fills.push({ fill, pct: Math.max(4, Math.round((b.n / max) * 100)) });
    // 音: 棒が 1 本ずつ伸びる「とととと」(小さく)。
    if (typeof setTimeout === 'function') {
      setTimeout(() => playChartSfx('grow', i), 120 + i * 90);
    }
  });

  // 0.6 秒で左から伸びる (CSS の width 0.6 秒の切り替えに任せる。少し待って
  // から目標の幅を入れる)。
  const t0 = performance.now();
  const tick = (now) => {
    if (now - t0 >= 30) {
      for (const f of fills) f.fill.style.width = f.pct + '%';
      box._raf = null;
      return;
    }
    box._raf = requestAnimationFrame(tick);
  };
  box._raf = requestAnimationFrame(tick);
}

// 新しい記録 (js/save.js の「一番多く直した数」をこえたら) の金の帯。
// 092d: 左の列 (box = #win-stats / #lose-stats) の «点» の行の下 (14px あき)
// に出す (js/report.js が呼ぶ。右の列の一番下だと下のボタンに隠れる為)。
// 帯は 1 回だけ。
export function addRecordBand(box, s) {
  const kills = Math.floor(s.kills || 0);
  let prev = 0;
  try { prev = loadSave().best[s.stage] || 0; } catch (e) { prev = 0; }
  if (kills <= 0 || kills <= prev) return;
  const band = document.createElement('div');
  band.className = 'rc-band';
  band.textContent = '新しい記録!';
  box.appendChild(band);
  if (typeof setTimeout === 'function') {
    setTimeout(() => playChartSfx('record'), 900);
  }
}
