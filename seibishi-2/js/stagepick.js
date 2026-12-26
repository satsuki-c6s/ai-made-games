// 035: 始めの画面の場所の札 (js/stagepick.js)。091: 札が 4 枚 (庭・港・倉庫・屋上) になり、
// 右上にむずかしさの星と、4 枚の時の名前 19px を足した。計算は変えない。
// 091a: 一番下の «これまでに直したロボ» の字と棒 (js/titlesum.js)、
// 札の下の «一番多く直した数» の行と、金の歯車の印 (js/save.js の数)。
// 091c: 札の下の説明と記録を 1 行にまとめた («広い場所。はじめての人に ・
// はじめての場所» / 遊んだ後は «… ・ 一番多く直した数 1,234»、20px)。
// 場所の表 (js/sim/stages) と一言の表 (BLURBS) から札を作る。
// 札 1 枚: 上は canvas の絵 (はば × 110 を 2 倍の細かさで描く)、下はクリーム色の名前。
// 選ぶと「ピッ」と鳴って、後ろの場面 (js/titlescene.js) も変わる。
// 選んだ場所は localStorage の 'horde2-stage' に覚える (?stage= が先。無ければ庭)。
import { STAGES } from './sim/stages/index.js';
import { loadSave, onSaveChange, fmtNum } from './save.js';   // 091a: 覚える所
import { createTitleSum } from './titlesum.js';   // 091a: 一番下の直した数の字と棒

// 札の下の一言 (場所ごとの表)。
const BLURBS = {
  yard: '広い場所。はじめての人に',
  port: 'ロボを海へ落とせる。大波に注意',
  soko: '棚のかげと、動く床を使おう',
  okujo: '下からの風で、ロボを空へ',
};

// 札の右上のむずかしさの星 (黄色い星の数)。
const STARS = { yard: 1, port: 2, soko: 3, okujo: 3 };

const LS_KEY = 'horde2-stage';
const ROW_W = 630;      // 札のかたまりのはば (px)
const GAP = 12;         // 札の間 (px)
const MAX_CARD = 230;   // 1 枚のはばの上限 (px)
const ART_H = 110;      // 札の上の絵の高さ (CSS px。canvas は 2 倍の細かさ)
const INK = '#2a2230';

// --- 覚える所 (使えない時は庭) ---
function savedStage() {
  try {
    const v = localStorage.getItem(LS_KEY);
    return STAGES[v] ? v : 'yard';
  } catch (e) { return 'yard'; }
}
function saveStage(id) {
  try { localStorage.setItem(LS_KEY, id); } catch (e) { /* 覚えられなくても遊ぶ */ }
}
function urlStage() {
  try {
    const v = new URLSearchParams(location.search).get('stage');
    return STAGES[v] ? v : null;
  } catch (e) { return null; }
}

// --- 札の絵 (絵本のような平らな絵。ふちの線 4px) ---
function cloud(g, x, y, r) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.arc(x + r * 0.9, y + r * 0.2, r * 0.7, 0, Math.PI * 2);
  g.arc(x - r * 0.9, y + r * 0.25, r * 0.65, 0, Math.PI * 2);
  g.fill();
}
function waveLine(g, x, y, w) {
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + w * 0.25, y - 4, x + w * 0.5, y);
  g.quadraticCurveTo(x + w * 0.75, y + 4, x + w, y);
  g.stroke();
}

// 工場の庭: 水色の空・白い雲・緑の草・三角屋根の工場 (赤い屋根)・
// 橙と青のコンテナ・手前に黄と黒のしま。
function drawYard(g, W, H) {
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK;
  g.fillStyle = '#9fd3f2'; g.fillRect(0, 0, W, H);          // 空
  g.fillStyle = '#ffffff';                                    // 雲 (ふちなし)
  cloud(g, W * 0.16, 20, 11);
  cloud(g, W * 0.66, 14, 9);
  g.fillStyle = '#79c44f'; g.fillRect(0, 70, W, H - 70);     // 草
  g.beginPath(); g.moveTo(0, 70); g.lineTo(W, 70); g.stroke();
  // 工場 (右): クリーム色の体 + 三角の赤い屋根 + 戸
  const fx = W * 0.56, fw = W * 0.34, fy = 34, fh = 36;
  g.fillStyle = '#f4e9d0'; g.fillRect(fx, fy, fw, fh); g.strokeRect(fx, fy, fw, fh);
  g.fillStyle = '#e04a3a';
  g.beginPath();
  g.moveTo(fx - 6, fy); g.lineTo(fx + fw / 2, fy - 19); g.lineTo(fx + fw + 6, fy);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#8a7f9a';
  g.fillRect(fx + fw / 2 - 8, fy + fh - 15, 16, 15); g.strokeRect(fx + fw / 2 - 8, fy + fh - 15, 16, 15);
  // コンテナ (左): 橙と青
  g.fillStyle = '#ff8a1f'; g.fillRect(W * 0.07, 46, 44, 24); g.strokeRect(W * 0.07, 46, 44, 24);
  g.fillStyle = '#2f7fe0'; g.fillRect(W * 0.07 + 48, 46, 44, 24); g.strokeRect(W * 0.07 + 48, 46, 44, 24);
  // 手前の黄と黒のしま
  g.fillStyle = '#ffc21f'; g.fillRect(0, H - 15, W, 15);
  g.save();
  g.beginPath(); g.rect(0, H - 15, W, 15); g.clip();
  g.lineWidth = 7;
  for (let x = -15; x < W + 15; x += 22) {
    g.beginPath(); g.moveTo(x, H); g.lineTo(x + 15, H - 15); g.stroke();
  }
  g.restore();
  g.lineWidth = 4; g.strokeRect(0, H - 15, W, 15);
}

// 港の岸壁: 上が金色で下が水色の空・青い海に白い波の線 3 本・
// 赤と白のしまの灯台・橙の船・手前に黄色いクレーンの足。
function drawPort(g, W, H) {
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK;
  const grad = g.createLinearGradient(0, 0, 0, 64);          // 空 (金色 → 水色)
  grad.addColorStop(0, '#ffd98a'); grad.addColorStop(1, '#9fd3f2');
  g.fillStyle = grad; g.fillRect(0, 0, W, 64);
  g.fillStyle = '#2f9fd0'; g.fillRect(0, 62, W, H - 62);     // 海
  g.beginPath(); g.moveTo(0, 62); g.lineTo(W, 62); g.stroke();
  // 灯台 (右): 赤と白のしま + 上の光の部屋
  const lx = W * 0.72, lw = 24, ly = 16, lh = 46;
  g.fillStyle = '#ffffff';
  g.beginPath();
  g.moveTo(lx, ly + lh); g.lineTo(lx + 4, ly); g.lineTo(lx + lw - 4, ly); g.lineTo(lx + lw, ly + lh);
  g.closePath(); g.fill();
  g.save(); g.clip();
  g.fillStyle = '#e04a3a';
  g.fillRect(lx, ly + 8, lw, 9); g.fillRect(lx, ly + 26, lw, 9); g.fillRect(lx, ly + 44 - 17, lw, 9);
  g.restore();
  g.beginPath();
  g.moveTo(lx, ly + lh); g.lineTo(lx + 4, ly); g.lineTo(lx + lw - 4, ly); g.lineTo(lx + lw, ly + lh);
  g.closePath(); g.stroke();
  g.fillStyle = '#ffc21f'; g.fillRect(lx + 5, ly - 9, lw - 10, 9); g.strokeRect(lx + 5, ly - 9, lw - 10, 9);
  // 船 (左): 橙の体 + 白い部屋
  g.fillStyle = '#ff8a1f';
  g.beginPath();
  g.moveTo(W * 0.10, 52); g.lineTo(W * 0.44, 52); g.lineTo(W * 0.38, 66); g.lineTo(W * 0.16, 66);
  g.closePath(); g.fill(); g.stroke();
  g.fillStyle = '#fff6df'; g.fillRect(W * 0.30, 42, 16, 10); g.strokeRect(W * 0.30, 42, 16, 10);
  // 白い波の線 3 本
  g.strokeStyle = '#ffffff'; g.lineWidth = 3; g.lineCap = 'round';
  waveLine(g, W * 0.08, 78, 34);
  waveLine(g, W * 0.52, 88, 40);
  waveLine(g, W * 0.22, 98, 30);
  g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'butt';
  // 手前の黄色いクレーンの足 (左右の A 型)
  g.fillStyle = '#ffc21f';
  g.beginPath();
  g.moveTo(8, H); g.lineTo(24, H); g.lineTo(40, 76); g.lineTo(30, 76);
  g.closePath(); g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(W - 24, H); g.lineTo(W - 8, H); g.lineTo(W - 30, 76); g.lineTo(W - 40, 76);
  g.closePath(); g.fill(); g.stroke();
}

// 部品倉庫: クリーム色の壁に大きな丸窓・色とりどりの箱の棚・流れる黄色いベルト。
function drawSoko(g, W, H) {
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK;
  g.fillStyle = '#f6ead2'; g.fillRect(0, 0, W, H);          // 壁
  // 大きな丸窓 (右上)
  const wx = W * 0.66, wy = 30, wr = 19;
  g.fillStyle = '#9fd3f2'; g.beginPath(); g.arc(wx, wy, wr, 0, Math.PI * 2); g.fill(); g.stroke();
  g.beginPath();
  g.moveTo(wx - wr, wy); g.lineTo(wx + wr, wy);
  g.moveTo(wx, wy - wr); g.lineTo(wx, wy + wr);
  g.lineWidth = 3; g.stroke(); g.lineWidth = 4;
  // 色とりどりの箱の棚 (左)
  const sx = 6, sy = 46, sw = 54, sh = 50;
  g.fillStyle = '#e8d5ae'; g.fillRect(sx, sy, sw, sh); g.strokeRect(sx, sy, sw, sh);
  g.beginPath(); g.moveTo(sx, sy + sh / 2); g.lineTo(sx + sw, sy + sh / 2); g.stroke();
  const boxes = [
    [sx + 4, sy + 4, 13, 15, '#e04a3a'], [sx + 20, sy + 4, 13, 15, '#2f7fe0'], [sx + 36, sy + 4, 13, 15, '#58b84a'],
    [sx + 4, sy + sh / 2 + 4, 20, 15, '#ffc21f'], [sx + 28, sy + sh / 2 + 4, 20, 15, '#9a6fd0']];
  for (const [bx, by, bw, bh, c] of boxes) {
    g.fillStyle = c; g.fillRect(bx, by, bw, bh); g.strokeRect(bx, by, bw, bh);
  }
  // 流れる黄色いベルト (右下): 黄色い帯と、動く方向の黒い山形 3 つ
  const bx0 = 66, by0 = 66, bw0 = W - 72, bh0 = 20;
  g.fillStyle = '#ffc21f'; g.fillRect(bx0, by0, bw0, bh0); g.strokeRect(bx0, by0, bw0, bh0);
  g.strokeStyle = '#5a5148'; g.lineWidth = 3; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) {
    const cx = bx0 + 12 + i * ((bw0 - 20) / 2);
    g.beginPath();
    g.moveTo(cx, by0 + 4); g.lineTo(cx + 7, by0 + bh0 / 2); g.lineTo(cx, by0 + bh0 - 4);
    g.stroke();
  }
  g.strokeStyle = INK; g.lineWidth = 4; g.lineCap = 'butt';
}

// 発電所の屋上: 水色の空にもこもこの白い雲・白い床・橙の輪・風車。
function drawOkujo(g, W, H) {
  g.lineWidth = 4; g.lineJoin = 'round'; g.strokeStyle = INK;
  g.fillStyle = '#aee0f7'; g.fillRect(0, 0, W, H);          // 空
  g.fillStyle = '#ffffff';                                    // もこもこの雲
  cloud(g, W * 0.22, 24, 10);
  cloud(g, W * 0.62, 16, 8);
  cloud(g, W * 0.88, 34, 7);
  g.fillStyle = '#f2f2ec'; g.fillRect(0, 72, W, H - 72);     // 白い床
  g.beginPath(); g.moveTo(0, 72); g.lineTo(W, 72); g.stroke();
  // 橙の輪 (床の上)
  g.strokeStyle = '#ff8a1f'; g.lineWidth = 5;
  g.beginPath(); g.arc(W * 0.3, 92, 12, 0, Math.PI * 2); g.stroke();
  g.strokeStyle = INK; g.lineWidth = 4;
  // 風車 (右): 灰色の柱と、白いひら 4 枚
  const mx = W * 0.76, my = 34;
  g.fillStyle = '#8a8f96'; g.fillRect(mx - 3, my, 6, 72 - my); g.strokeRect(mx - 3, my, 6, 72 - my);
  g.fillStyle = '#ffffff';
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    g.beginPath(); g.moveTo(mx, my);
    g.lineTo(mx + dx * 15 - dy * 4, my + dy * 15 + dx * 4);
    g.lineTo(mx + dx * 15 + dy * 4, my + dy * 15 - dx * 4);
    g.closePath(); g.fill(); g.stroke();
  }
  g.fillStyle = '#ffc21f'; g.beginPath(); g.arc(mx, my, 4, 0, Math.PI * 2); g.fill(); g.stroke();
}

const DRAW = { yard: drawYard, port: drawPort, soko: drawSoko, okujo: drawOkujo };

// むずかしさの星 1 つ (黄色い、濃いふちの 5 つの角の星)。
function star(g, cx, cy, r) {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(a) * rr, y = cy + Math.sin(a) * rr;
    if (i === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.closePath();
  g.fillStyle = '#ffc21f'; g.fill();
  g.lineWidth = 2; g.strokeStyle = INK; g.stroke();
}

// 札の右上に、むずかしさの星をならべる。
function drawStars(g, W, n) {
  for (let i = 0; i < n; i++) star(g, W - 11 - i * 16, 12, 6.5);
}

// 091a: 金の歯車の印 (札の左上)。その場所で最後の大物を直していた時の目印。
function gearMark() {
  const cv = document.createElement('canvas');
  cv.width = 52; cv.height = 52;
  cv.style.cssText = 'position:absolute;left:6px;top:6px;width:26px;height:26px;pointer-events:none;';
  const g = cv.getContext('2d');
  try {
    if (g) {
    g.setTransform(2, 0, 0, 2, 0, 0);
    g.translate(13, 13);
    g.fillStyle = '#ffc21f'; g.strokeStyle = INK; g.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {   // 歯 8 本
      g.save(); g.rotate((i * Math.PI) / 4);
      g.fillRect(-2.2, -12, 4.4, 5.5); g.strokeRect(-2.2, -12, 4.4, 5.5);
      g.restore();
    }
    g.beginPath(); g.arc(0, 0, 7.6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, 0, 2.8, 0, Math.PI * 2);
    g.fillStyle = '#fff6df'; g.fill(); g.stroke();
    }
  } catch (e) { /* 描けなくても札は動く */ }
  return cv;
}

// --- 札を作る所 ---
// createStagePick(row, caption, opts) → { move(dir), select(id), id }
//   opts.onPick(id)    … 選んだ時 (音など)。opts.onChange(id) … 場所が変わった時 (場面など)。
export function createStagePick(row, caption, opts) {
  const ids = Object.keys(STAGES);
  // 091: 4 枚の時は 1 枚 148px (端数切り捨て)。名前は 19px。
  const w = Math.min(MAX_CARD, Math.floor((ROW_W - GAP * (ids.length - 1)) / ids.length));
  const namePx = ids.length >= 4 ? 19 : 22;
  const cards = [];
  let cur = 'yard';

  function select(id, user) {
    if (!STAGES[id]) return;
    const changed = id !== cur;
    cur = id;
    for (const c of cards) {
      const on = c.id === id;
      c.el.classList.toggle('sel', on);
      if (on && user) {
        // 小さくはねる (同じ札でもう一度選ぶ時も鳴らしてはねる)。
        c.el.classList.remove('bounce');
        void c.el.offsetWidth;
        c.el.classList.add('bounce');
      }
    }
    refreshBest();   // 091a/091c: 札の下の 1 行 (説明 ・ 記録) と金の歯車の印
    if (user) {
      saveStage(id);
      if (opts.onPick) opts.onPick(id);
      if (changed && opts.onChange) opts.onChange(id);
    }
  }

  for (const id of ids) {
    const st = STAGES[id];
    const el = document.createElement('div');
    el.className = 'stage-card';
    el.dataset.stage = id;
    el.style.width = w + 'px';
    const cv = document.createElement('canvas');
    cv.className = 'stage-art';
    cv.width = Math.round(w * 2);            // はば × 112 の 2 倍の細かさ
    cv.height = ART_H * 2;
    const g = cv.getContext('2d');
    if (g) {
      g.setTransform(2, 0, 0, 2, 0, 0);
      (DRAW[id] || drawYard)(g, w, ART_H);
      drawStars(g, w, STARS[id] || 1);
    }
    const name = document.createElement('div');
    name.className = 'stage-name';
    name.style.fontSize = namePx + 'px';
    name.textContent = st.name;
    el.appendChild(cv);
    el.appendChild(name);
    // 091a: 金の歯車の印 (その場所で最後の大物を直していた時だけ見える)。
    const gear = gearMark();
    gear.style.display = 'none';
    el.appendChild(gear);
    el.addEventListener('click', () => select(id, true));
    row.appendChild(el);
    cards.push({ id, el, gear });
  }

  // 091a: 一番下の直した数の字と棒 (js/titlesum.js)。数は js/save.js から。
  // 091c: 札の下の行は #stage-caption 1 本にまとめた (説明 ・ 記録、20px)。
  if (caption && caption.parentElement) createTitleSum(caption.parentElement);

  function refreshBest() {
    const d = loadSave();
    const b = d.best[cur] || 0;
    const rec = b > 0 ? '一番多く直した数 ' + fmtNum(b) : 'はじめての場所';
    if (caption) caption.textContent = (BLURBS[cur] || STAGES[cur].name) + ' ・ ' + rec;
    for (const c of cards) c.gear.style.display = d.clear[c.id] ? 'block' : 'none';
  }
  onSaveChange(refreshBest);   // 遊びが終わるたびに (js/save.js が呼ぶ)

  function move(dir) {
    let i = ids.indexOf(cur);
    if (i < 0) i = 0;
    select(ids[(i + dir + ids.length) % ids.length], true);
  }

  // 035a: 「1」「2」で選ぶ (表の順の番号。0 から)。
  function selectIndex(i) {
    const id = ids[i];
    if (id) select(id, true);
  }

  // 始めから選んでおく (?stage= が先。なければ覚えた場所。無ければ庭)。
  const init = urlStage() || savedStage();
  cur = init;
  for (const c of cards) c.el.classList.toggle('sel', c.id === init);
  refreshBest();   // 091a/091c: 札の下の 1 行と、金の歯車の印
  if (opts.onChange) opts.onChange(init);   // 後ろの場面もその場所の景色に (音は鳴らさない)

  return { move, select, selectIndex, get id() { return cur; } };
}