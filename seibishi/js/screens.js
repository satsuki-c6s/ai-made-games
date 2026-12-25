// 終わり (勝ち・負け) の画面の飾り (A12)。点・倒した数・時間・工具ごとの
// 倒した数を「数え上げ」ながら見せる (RULES 8・9)。計算は sim に残し、
// ここは表示だけ。荷札の工具の絵は cards.js の drawIcon を使い回す。
import { TOOL_NAMES } from './sim/data.js';
import { TOOL_JP, drawIcon } from './cards.js';

const COUNT_MS = 1400;   // 数え上げの長さ (秒)

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

// 1 行: 左に名前・右に数。数は count-up の目印として counters に並ぶ。
function addRow(box, label, target, fmt, cls) {
  const r = document.createElement('div');
  r.className = 'end-row' + (cls ? ' ' + cls : '');
  const l = document.createElement('div');
  l.className = 'end-label';
  l.textContent = label;
  const n = document.createElement('div');
  n.className = 'end-num';
  n.textContent = fmt(0);
  r.appendChild(l);
  r.appendChild(n);
  box.appendChild(r);
  return n;
}

// 終わり画面の箱 (lose-stats / win-stats) を作り直す。
// sim: { score, kills, time, tools, killsBy, hp }。opts.bonus が true の時
// (勝ちの画面) は「残り体力 × 20」の行も載せる (RULES 8 の内訳)。
export function renderEndStats(box, sim, opts) {
  if (box._raf != null) { cancelAnimationFrame(box._raf); box._raf = null; }
  box.innerHTML = '';
  const counters = [];
  const num = (v) => String(v);
  // A12 2 周目: 行は上から順に 90ms ずつ遅れて数え上げが始まり、
  // 目標に着いた時だけ一度はじむ (.land)。数え上げの「段」が読める様に。
  const add = (label, target, fmt) => {
    counters.push({ el: addRow(box, label, target, fmt), target, fmt,
      delay: counters.length * 90, done: false });
  };

  // 点・倒した数・時間 (RULES 8)。勝ちでは残り体力のボーナスも。
  add('点', sim.score, num);
  if (opts && opts.bonus && sim.hp != null) add('残り体力 × 20', Math.round(sim.hp * 20), num);
  add('倒した数', sim.kills, num);
  const secs = Math.floor(sim.time);
  add('時間', secs, fmtTime);

  // 工具ごとの倒した数 (倒した数が有る工具だけ)。絵は荷札と同じ drawIcon。
  const kb = sim.killsBy || {};
  const any = TOOL_NAMES.some((t) => kb[t] > 0);
  if (any) {
    const h = document.createElement('div');
    h.className = 'end-head';
    h.textContent = '工具ごとの倒した数';
    box.appendChild(h);
    for (const t of TOOL_NAMES) {
      if (!(kb[t] > 0)) continue;
      const r = document.createElement('div');
      r.className = 'end-row end-tool';
      const cv = document.createElement('canvas');
      cv.width = 120; cv.height = 92;
      drawIcon(cv.getContext('2d'), t);
      const nm = document.createElement('div');
      nm.className = 'end-label';
      nm.textContent = TOOL_JP[t];
      const n = document.createElement('div');
      n.className = 'end-num';
      n.textContent = '0';
      r.appendChild(cv); r.appendChild(nm); r.appendChild(n);
      box.appendChild(r);
      // A12 5 周目: 行も覚えておく。着いた時に絵もはずませる (css の iconpop)。
      counters.push({ el: n, row: r, target: kb[t], fmt: num,
        delay: counters.length * 90, done: false });
    }
  }

  // 工具の段 (RULES 8「工具の段」)。
  const owned = TOOL_NAMES.filter((x) => sim.tools[x] > 0);
  const tr = document.createElement('div');
  tr.className = 'end-tools';
  tr.textContent = '工具: ' +
    (owned.map((x) => TOOL_JP[x] + ' ' + sim.tools[x]).join(' ・ ') || 'なし');
  box.appendChild(tr);

  // 数え上げ: 0 から目標まで 1.4 秒しだいに速く (ease-out)。行ごとに 90ms ずつ送る。
  const t0 = performance.now();
  const tick = (now) => {
    let alive = false;
    for (const c of counters) {
      const p = Math.min(1, Math.max(0, (now - t0 - c.delay) / COUNT_MS));
      const e = 1 - Math.pow(1 - p, 3);
      c.el.textContent = c.fmt(Math.round(c.target * e));
      if (p >= 1) {
        if (!c.done) {
          c.done = true; c.el.classList.add('land');
          if (c.row) c.row.classList.add('land');
        }
      } else alive = true;
    }
    box._raf = alive ? requestAnimationFrame(tick) : null;
  };
  box._raf = requestAnimationFrame(tick);
}

// 丸 stamp (達成! / またね!) を数え上げの後 (CSS の delay 1.5 秒) に着地させる。
// 作り直しの時は animation をやり直す (remove → reflow → add)。
export function slamStamp(el) {
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}