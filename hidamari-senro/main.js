// main.js - ひだまり線路の画面・入力・描画。判定は core.js の judge() 一箇所に任せる。
import { LEVELS } from './levels.js';
import { judge, PALETTE, MARK_INK, lineColor, lineDark, mixHex, key } from './core.js';

const canvas = document.getElementById('scene');
let ctx = canvas.getContext('2d');

// ---- 画面サイズ ----
let W = 0, H = 0, DPR = 1;
let hudFloor = 0;    // この面で帯が しかった 一番高い高さ (I16 2 周目: 字の 変化で 盤が 跳ねない)
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  canvas.width = Math.round(W * DPR); canvas.height = Math.round(H * DPR);
  canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  hudFloor = 0;   // 画面が 変わったら 帯は 新しくはかり直す (盤は 画面に ついていく)
}
window.addEventListener('resize', resize);
resize();

// ---- 状態 ----
let phase = 'title';          // title | select | play | clear
let levelIndex = 0;
let level = LEVELS[0];
let lines = {};               // { [color]: [[r,c],...] }
let moves = 0;
let currentStars = 0;
let lastPrevBest = 0;         // クリア前のベスト星 (クリア画面の 記録 comparison 用・I08 2 周目)
let clearAt = 0;              // クリア画面を開いた時刻 (星を 1 つずつ出すための基準)
let starsRevealed = 0;        // クリア画面ですでに出した星の数
let undoStack = [];
let redoStack = [];           // 戻した手を すすめる (Y) ための山 (I09 2 周目)
let drawing = null;           // { color }
let progress = loadProgress();
let particles = [];           // 煙・紙吹雪
let bounce = {};              // { [color]: 0..1 はねていない量 }
let grow = {};                // { [color]: 一番最後に敷いたマスの時刻 } — 「とん」の伸長アニメ
let trainSmoke = {};          // { [color]: 汽車が最後に煙を出した位置 (弧の長さ) }
let trainWhistled = false;    // クリアの汽笛を 1 回だけ鳴らしたか
let townPuffed = {};          // { [家の番地]: 1 } — クリアで窓がともった家の煙突の煙 (1 回だけ)
let trackCache = {};          // { [color]: 線路の幾何 (I17: 線か盤の大きさが 変わった時だけ 作り直す) }
let t = 0;                    // 時刻 (ms)
const GROW_MS = 130;          // 1 マス「とん」の時間

function loadProgress() {
  // 面の数が増えたあとも開けるように、今の面の数に合わせて揃える (無い物は 0 = まだ)。
  const fresh = LEVELS.map(() => 0);
  try {
    const raw = localStorage.getItem('hidamari.progress');
    if (raw) {
      const arr = JSON.parse(raw);
      if (Array.isArray(arr)) {
        for (let i = 0; i < fresh.length; i++) {
          const v = arr[i];
          fresh[i] = (typeof v === 'number' && isFinite(v) && v > 0) ? Math.min(3, Math.floor(v)) : 0;
        }
        return fresh;
      }
    }
  } catch (e) { /* 保存できない環境でも動く */ }
  return fresh;
}
function saveProgress() {
  try { localStorage.setItem('hidamari.progress', JSON.stringify(progress)); } catch (e) {}
}

// ---- 盤の几何 (真上から見た正方形。getState().board にも使う) ----
// 上の帯 (HUD) のぶんは 実測の高さ であける: 帯が 折り返して 高くなっても
// 盤が 帯の字の下に 隠れないように (I16: 字と数は盤のまわりに、盤の上に重ねない)。
let hudSpace = 64;   // 帯の高さの 見積り (実測できるまでの 既定値)
function measureHud() {
  if (phase !== 'play') return;   // 帯が 見えている時だけ 測る
  const h = elHud.offsetHeight;
  if (typeof h === 'number' && h > 0) {
    hudSpace = h;
    // 狭い画面では 字の 長さで 帯の 折り返し方が 変わる (手数 9→10 など)。
    // 面で しかった 一番高い 高さまで 盤を 下げたままにして、遊びの 途中で 盤が 上下に 跳ねないように する (I16 2 周目)。
    if (h > hudFloor) hudFloor = h;
  }
}
function boardGeom() {
  const n = level.size;
  measureHud();
  const topPad = Math.max(hudSpace, hudFloor) + 16;   // 帯の実測 + すきま (下端のすきまと同じ)
  const margin = 16;
  const bottomPad = 16;
  const availW = W - margin * 2;
  const availH = H - topPad - bottomPad;
  let cell = Math.floor(Math.min(availW, availH) / n);
  if (cell < 8) {
    // はみ出しそうな很小的り: ふちを つめてから、もっと 小さい マス (4 まで) を 許して
    // 盤が 画面に 収まるように する (正方形は そのまま)。
    cell = Math.max(4, Math.floor(Math.min(W, H - topPad) / n));
  }
  const bw = cell * n;
  // 盤は 正方形のまま・帯と下端の間の真ん中に (画面の 大きさが 変わっても 同じ式)。
  const x = Math.round((W - bw) / 2);
  // はみ出すほど 小さい 画面でも 盤の 上ふちは 帯の 下に 保つ (字が 盤に 重ならない)。
  const y = Math.round(topPad + Math.max(0, (availH - bw) / 2));
  return { x, y, cell };
}
function cellCenter(g, r, c) {
  return [g.x + (c + 0.5) * g.cell, g.y + (r + 0.5) * g.cell];
}
function cellAtPoint(g, px, py) {
  const c = Math.floor((px - g.x) / g.cell);
  const r = Math.floor((py - g.y) / g.cell);
  if (r < 0 || c < 0 || r >= level.size || c >= level.size) return null;
  return [r, c];
}

// ---- 面ひらく ----
function openLevel(i) {
  levelIndex = i;
  level = LEVELS[i];
  hudFloor = 0;   // 新しい面では 帯の 高さを 新しくはかる (I16 2 周目)
  lines = {};
  moves = 0;
  currentStars = 0;
  lastPrevBest = 0;
  undoStack = [];
  redoStack = [];
  drawing = null;
  particles = [];
  bounce = {};
  grow = {};
  trainSmoke = {};
  trainWhistled = false;
  townPuffed = {};
  trackCache = {};
}

// ---- 判定 (画面の線も debug.judge も同じ judge を使う) ----
function evalLines() { return judge(lines, level); }

function calcStars(mv, numColors) {
  if (mv <= numColors) return 3;
  if (mv <= numColors + Math.ceil(numColors / 2)) return 2;
  return 1;
}
function starStr(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }
// 星のしきい (クリア画面の「しきり」表示と updateHUD の「ほしい」で同じ式を使う)
function starGoal(numColors) {
  const two = numColors + Math.ceil(numColors / 2);
  return `3 つ星: 手数 ${numColors} まで・2 つ星: 手数 ${two} まで`;
}

// ---- 入力 ----
function stationColorAt(r, c) {
  for (const d of level.dots) {
    if ((d.a[0] === r && d.a[1] === c) || (d.b[0] === r && d.b[1] === c)) return d.color;
  }
  return null;
}
function isStationOf(color, r, c) {
  return level.dots.some(d => d.color === color &&
    ((d.a[0] === r && d.a[1] === c) || (d.b[0] === r && d.b[1] === c)));
}
function canEnter(color, r, c) {
  if (r < 0 || c < 0 || r >= level.size || c >= level.size) return false;
  // ほかの色の駅の上は入れない
  for (const d of level.dots) {
    if (d.color !== color && ((d.a[0] === r && d.a[1] === c) || (d.b[0] === r && d.b[1] === c))) return false;
  }
  // ほかの色の線の上は入れない
  for (const cStr of Object.keys(lines)) {
    const cc = Number(cStr);
    if (cc === color) continue;
    if (lines[cStr].some(p => p[0] === r && p[1] === c)) return false;
  }
  return true;
}

function pushUndo() {
  redoStack = [];   // 新しい手を打ったら やり取り消しは 無効 (I09 2 周目)
  undoStack.push({ lines: JSON.parse(JSON.stringify(lines)), moves });
  if (undoStack.length > 300) undoStack.shift();
}
function undo() {
  if (undoStack.length === 0) return;
  // 今の状態を やり取り消しの山へ (写し物なので之后的な変更の影響を 受けない)
  redoStack.push({ lines: JSON.parse(JSON.stringify(lines)), moves });
  if (redoStack.length > 300) redoStack.shift();
  const s = undoStack.pop();
  lines = s.lines; moves = s.moves;
  drawing = null;
  afterChange();
}
function redo() {
  if (redoStack.length === 0) return;
  undoStack.push({ lines: JSON.parse(JSON.stringify(lines)), moves });
  const s = redoStack.pop();
  lines = s.lines; moves = s.moves;
  drawing = null;
  afterChange();
}
function resetLevel() {
  lines = {}; moves = 0; undoStack = []; redoStack = []; drawing = null; particles = []; bounce = {};
  grow = {}; trainSmoke = {}; trainWhistled = false; townPuffed = {}; trackCache = {};
  afterChange();
}
function afterChange() {
  updateHUD();
  checkClear();
}

function startStroke(color, r, c) {
  pushUndo();
  lines[color] = [[r, c]];
  moves++;
  drawing = { color };
  delete grow[color]; // 1 マスの物はアニメしない (枕木だけ)
  sfx('start');
  afterChange();
}

function extendOrShrink(r, c) {
  if (!drawing) return;
  const color = drawing.color;
  const path = lines[color];
  const tip = path[path.length - 1];
  // 先が「相手の駅」(つながり済み) ならこれ以上伸ばさない。始点の駅は伸ばしてよい。
  if (path.length > 1 && isStationOf(color, tip[0], tip[1])) { drawing = null; return; }

  const idx = path.findIndex(p => p[0] === r && p[1] === c);
  if (idx >= 0) {
    if (idx < path.length - 1) {
      lines[color] = path.slice(0, idx + 1); // 戻して縮める
      delete grow[color]; // 縮みはアニメしない (すぐ-full に描く)
      sfx('shrink', Math.max(0, path.length - 2)); // 伸びた音の 下り (回 40)
      afterChange();
    }
    return;
  }
  if (Math.abs(tip[0] - r) + Math.abs(tip[1] - c) !== 1) return; // となりでない
  if (!canEnter(color, r, c)) return; // ほかの色の線・駅の前で止まる
  path.push([r, c]);
  grow[color] = t; // 「とん」: このマスを敷く動きを今フレームから始める
  spawnLayDust(r, c, color); // 「とん」: 先頭が マスに 届く 頃に 砂利の ちり が 立つ (回 33)
  sfx('extend', path.length - 2); // 0 から 長音階を 駆け上がる (回 40)
  if (isStationOf(color, r, c)) {
    // 相手の駅に入ったらつながって止まる
    drawing = null;
    bounce[color] = 1;
    // つながった駅 (両方の駅) が ぽんとはねて、煙突から小さな煙が出る (ART.md)
    for (const d of level.dots) {
      if (d.color !== color) continue;
      spawnSmoke(d.a[0], d.a[1]);
      spawnSmoke(d.b[0], d.b[1]);
    }
    sfx('connect', color);
  }
  afterChange();
}

function checkClear() {
  const res = evalLines();
  if (res.solved && phase === 'play') {
    lastPrevBest = progress[levelIndex] || 0; // クリア前のベスト星 (記録 comparison 用)
    currentStars = calcStars(moves, level.dots.length);
    progress[levelIndex] = Math.max(progress[levelIndex] || 0, currentStars);
    saveProgress();
    phase = 'clear';
    spawnConfetti();
    showClear();
    sfx('clear');
  }
}

// ---- ポインタ ----
let pointerDown = false;
let activePointerId = null;   // 線を引いている finger/mouse (ストローク中の 2 番目の指で線をリセットしない)
let lastPointer = null;       // 前の pointermove の位置 (速い動きでマスを飛ばしても間のマスをたどるため)
canvas.addEventListener('pointerdown', (e) => {
  if (phase !== 'play') return;
  if (pointerDown) return; // ストローク中の 2 番目の finger は 無視 (線の引き直し・色の切り替え 防止)
  pointerDown = true;
  activePointerId = e.pointerId;
  lastPointer = { x: e.clientX, y: e.clientY };
  canvas.setPointerCapture(e.pointerId);
  const g = boardGeom();
  const cell = cellAtPoint(g, e.clientX, e.clientY);
  if (!cell) return;
  const [r, c] = cell;
  const sc = stationColorAt(r, c);
  if (sc !== null) {
    // 駅を押したら、その色の線を消してそこから引き直し
    startStroke(sc, r, c);
    return;
  }
  // 引きかけの線の「先」を押したら続きを引く
  for (const cStr of Object.keys(lines)) {
    const path = lines[cStr];
    if (path.length === 0) continue;
    const tip = path[path.length - 1];
    if (tip[0] === r && tip[1] === c && !isStationOf(Number(cStr), r, c)) {
      pushUndo();
      drawing = { color: Number(cStr) };
      moves++;
      sfx('start');
      afterChange();
      return;
    }
  }
});
canvas.addEventListener('pointermove', (e) => {
  if (!pointerDown || phase !== 'play') return;
  if (e.pointerId !== activePointerId) return; // 引いていない finger の動きは 無視
  feedPointerMove(e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', (e) => {
  if (e.pointerId !== activePointerId) return; // 2 番目の finger が 離れても ストロークは 終わらない
  pointerDown = false;
  activePointerId = null;
  drawing = null;
  lastPointer = null;
});
canvas.addEventListener('pointercancel', (e) => {
  if (e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
  pointerDown = false;
  activePointerId = null;
  drawing = null;
  lastPointer = null;
});

// マウスが速く動いてマスを飛ばしても、前の位置から今の位置まで通ったマスを
// 1 マスずつ順に extendOrShrink へ流す (通った順に伸びる・戻れば縮む)。
function feedPointerMove(px, py) {
  const g = boardGeom();
  const prev = lastPointer;
  lastPointer = { x: px, y: py };
  const cellNow = cellAtPoint(g, px, py);
  if (!prev) {
    if (cellNow) extendOrShrink(cellNow[0], cellNow[1]);
    return;
  }
  // 前の位置から今の位置への線分を細かくサンプリングして、通ったマスを順に取り出す
  const dx = px - prev.x, dy = py - prev.y;
  const dist = Math.hypot(dx, dy);
  const step = Math.max(3, g.cell * 0.3);
  const n = Math.max(1, Math.ceil(dist / step));
  let cur = cellAtPoint(g, prev.x, prev.y);
  let lastSample = { x: prev.x, y: prev.y }; // 前のサンプリング点 (局の動き = このサンプルのtinyな線分)
  for (let i = 1; i <= n; i++) {
    const sx = prev.x + dx * i / n, sy = prev.y + dy * i / n;
    const ldx = sx - lastSample.x, ldy = sy - lastSample.y;
    const fromX = lastSample.x, fromY = lastSample.y;
    lastSample = { x: sx, y: sy };
    const cl = cellAtPoint(g, sx, sy);
    if (!cl) continue; // 盤の外はたどらない
    if (cur && cur[0] === cl[0] && cur[1] === cl[1]) continue;
    if (!cur) { cur = cl; continue; }
    const dr = cl[0] - cur[0], dc = cl[1] - cur[1];
    const man = Math.abs(dr) + Math.abs(dc);
    if (man === 1) {
      extendOrShrink(cl[0], cl[1]);
      cur = cl;
    } else if (man === 2) {
      // 2 マス飛び: 通った順たどれるように通りのマスをはさんでから進む。
      // はさむマスがほかの色の線・駅でふさがっている時は、開いている方を優先する。
      // どちらも開いて (or どちらもふさがって) いる時は「境目の越えた順」で選ぶ:
      //   cur と cl の間の 行の境目 (横線) と 列の境目 (縦線) のどちらを
      //   先に越えたか = ポインタが実際に通った角。セルのどこから動き始めたか
      //   (開始位置のオフセット) も 加味されるので、主轴 (dx と dy の比べ物)
      //   よりも「通った順」に忠実。同じ強さ (ちょうど角を通る) の時は
      //   従来どおり 主轴 → 2 マスの真ん中からの距離 (決定的で繰り返し可能)。
      let mid;
      if (dr === 0 || dc === 0) {
        // まっすぐ 2 マス飛び: まっさきのマスを通る ( safety net)。
        mid = [(cur[0] + cl[0]) / 2, (cur[1] + cl[1]) / 2];
      } else {
        const [mx, my] = cellCenter(g, cl[0], cl[1]);
        const [cx0, cy0] = cellCenter(g, cur[0], cur[1]);
        const midX = (mx + cx0) / 2, midY = (my + cy0) / 2;
        const optA = [cur[0], cl[1]]; //よこに先へ
        const optB = [cl[0], cur[1]]; // たてに先へ
        const color = drawing ? drawing.color : null;
        const openA = color !== null && canEnter(color, optA[0], optA[1]);
        const openB = color !== null && canEnter(color, optB[0], optB[1]);
        if (openA && !openB) mid = optA;
        else if (openB && !openA) mid = optB;
        else {
          // 境目の越えた順: 行の境目を先に越えた → たてから (角 cl[0],cur[1]) /
          // 列の境目を先に越えた → よこから (角 cur[0],cl[1])。
          const yb = g.y + (dr > 0 ? cur[0] + 1 : cur[0]) * g.cell;
          const xb = g.x + (dc > 0 ? cur[1] + 1 : cur[1]) * g.cell;
          const tRow = ldy !== 0 ? (yb - fromY) / ldy : Infinity;
          const tCol = ldx !== 0 ? (xb - fromX) / ldx : Infinity;
          if (tRow < tCol) mid = optB;        // 行の境目が先 → たてから通る
          else if (tCol < tRow) mid = optA;   // 列の境目が先 → よこから通る
          else {
            // 同じ強さ (ちょうど角を通る): 従来どおり 主轴 → 真ん中からの距離。
            const adx = Math.abs(ldx), ady = Math.abs(ldy);
            if (adx > ady) mid = optA;       // 横進み → よこから通る
            else if (ady > adx) mid = optB; // たて進み → たてから通る
            else {
              const [ax, ay] = cellCenter(g, optA[0], optA[1]);
              const [bx, by] = cellCenter(g, optB[0], optB[1]);
              mid = Math.hypot(midX - ax, midY - ay) <= Math.hypot(midX - bx, midY - by) ? optA : optB;
            }
          }
        }
      }
      extendOrShrink(mid[0], mid[1]);
      cur = mid;
      extendOrShrink(cl[0], cl[1]);
      cur = cl;
    } else {
      // それより遠い飛び: ひとつずつ通って向かう (動きの主轴のほうを先に)。
      let r = cur[0], c = cur[1];
      const rowFirst = Math.abs(dy) >= Math.abs(dx);
      while (r !== cl[0] || c !== cl[1]) {
        if (rowFirst) {
          if (r !== cl[0]) r += Math.sign(cl[0] - r);
          else c += Math.sign(cl[1] - c);
        } else {
          if (c !== cl[1]) c += Math.sign(cl[1] - c);
          else r += Math.sign(cl[0] - r);
        }
        extendOrShrink(r, c);
      }
      cur = [r, c];
    }
  }
}

// ---- キー ----
window.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    if (phase === 'title') { showSelect(); }
    else if (phase === 'select') { startFirstUncleared(); }
    else if (phase === 'clear') { nextLevel(); }
    e.preventDefault();
  } else if (e.key === 'z' || e.key === 'Z') {
    if (phase === 'play') { undo(); e.preventDefault(); }
  } else if (e.key === 'y' || e.key === 'Y') {
    if (phase === 'play') { redo(); e.preventDefault(); }   // 戻した手を すすめる (I09 2 周目)
  } else if (e.key === 'r' || e.key === 'R') {
    if (phase === 'play') { resetLevel(); e.preventDefault(); }
  } else if (e.key === 'Escape') {
    if (phase === 'play' || phase === 'clear') { showSelect(); e.preventDefault(); }
  } else if (e.key === 'm' || e.key === 'M') {
    toggleMute(); e.preventDefault(); // どの画面でも 音の 消し/戻し ができる
  }
});

// ---- 画面遷移 ----
const elHud = document.getElementById('hud');
const elTitle = document.getElementById('screen-title');
const elSelect = document.getElementById('screen-select');
const elClear = document.getElementById('screen-clear');

function setScreen(which) {
  elTitle.classList.toggle('hidden', which !== 'title');
  elSelect.classList.toggle('hidden', which !== 'select');
  elClear.classList.toggle('hidden', which !== 'clear');
  elHud.classList.toggle('hidden', which !== 'play');
}
function showTitle() { phase = 'title'; setScreen('title'); }
function showSelect() { phase = 'select'; buildLevelGrid(); setScreen('select'); }
function startPlay(i) { openLevel(i); phase = 'play'; setScreen('play'); updateHUD(); }
function startFirstUncleared() {
  for (let i = 0; i < LEVELS.length; i++) {
    if (!progress[i]) { startPlay(i); return; }
  }
  startPlay(0);
}
function nextLevel() {
  const next = levelIndex + 1;
  if (next < LEVELS.length) startPlay(next);
  else showSelect();
}

document.getElementById('btn-start').addEventListener('click', showSelect);
document.getElementById('btn-next').addEventListener('click', nextLevel);
document.getElementById('btn-undo').addEventListener('click', undo);
document.getElementById('btn-redo').addEventListener('click', redo);
document.getElementById('btn-reset').addEventListener('click', resetLevel);
document.getElementById('btn-list').addEventListener('click', showSelect);
document.getElementById('btn-sound').addEventListener('click', toggleMute);

function buildLevelGrid() {
  const grid = document.getElementById('level-grid');
  grid.innerHTML = '';
  // Enter で始める面 = まだクリアしていない一番前の面 (一覧でも分かるように mark する)。
  let nextIdx = -1;
  for (let i = 0; i < LEVELS.length; i++) { if (!progress[i]) { nextIdx = i; break; } }
  // 進み具合のまとめ: 何面クリアしたか・星の合計 (I07 2 周目: 一覧を開いた時に 一目で分かる)。
  let clearedCount = 0, totalStars = 0;
  for (let i = 0; i < LEVELS.length; i++) { if (progress[i]) { clearedCount++; totalStars += progress[i]; } }
  const sumEl = document.getElementById('select-progress');
  if (sumEl) {
    sumEl.textContent = clearedCount === LEVELS.length
      ? `全部 ${LEVELS.length} 面 クリア! ★ ${totalStars}`
      : `クリア ${clearedCount}/${LEVELS.length} ・ ★ ${totalStars}`;
  }
  LEVELS.forEach((lv, i) => {
    const stars = progress[i] || 0;
    const isNext = i === nextIdx;
    const cell = document.createElement('div');
    cell.className = 'level-cell' + (stars ? ' cleared' : '') + (isNext ? ' next' : '');
    const starStr = stars ? '★'.repeat(stars) + '☆'.repeat(3 - stars) : '';
    cell.innerHTML =
      `<div class="num">${i + 1}</div>` +
      `<div class="size">${lv.size}×${lv.size}</div>` +
      (stars ? `<div class="stars">${starStr}</div>` : `<div class="todo">まだ</div>`) +
      (isNext ? `<div class="next-tag">次</div>` : '');
    cell.addEventListener('click', () => startPlay(i));
    grid.appendChild(cell);
  });
  // 「次」の面を 見える所へ (一覧が はみ出す 小さい画面でも Enter の 行き先が 見える。I07 2 周目)。
  if (nextIdx >= 0) {
    const nextCell = grid.children[nextIdx];
    if (nextCell && typeof nextCell.scrollIntoView === 'function') {
      nextCell.scrollIntoView({ block: 'nearest' });
    }
  }
}

function updateHUD() {
  // 判定は core.js の judge() 一箇所 (画面の線も debug.judge も同じ物)。
  const res = evalLines();
  const cells = level.size * level.size;
  const remain = cells - res.filled;
  document.getElementById('hud-level').textContent = `面 ${levelIndex + 1}`;
  document.getElementById('hud-moves').textContent = `手数 ${moves}`;
  // 今クリアしたら もらえる星の数 (手数が増えると減る。I08 2 周目)。
  document.getElementById('hud-stars').textContent =
    `ほしい ${starStr(calcStars(moves, level.dots.length))}`;
  document.getElementById('hud-connected').textContent = `つないだ色 ${res.connected}/${level.dots.length}`;
  const pct = Math.round((res.filled / cells) * 100);
  // つないだだけで空いたマスが残る時も「あと ○ マス」を常に出す (RULES 4)。
  const filledEl = document.getElementById('hud-filled');
  filledEl.textContent = `うまった ${pct}%・あと ${remain} マス`;
  // 戻す/すすめる ボタンの 状態 (山が空の時は 薄くして 押せない。I09 2 周目)。
  const undoBtn = document.getElementById('btn-undo');
  const redoBtn = document.getElementById('btn-redo');
  if (undoBtn) undoBtn.disabled = undoStack.length === 0;
  if (redoBtn) redoBtn.disabled = redoStack.length === 0;
  // 全部の色をつないだのに空マスが残る時は「あと ○ マス」を 目立たせる
  // (つないだだけではクリアにならない、という 合図。文字は 変えない)。
  const stay = res.connected === level.dots.length && remain > 0;
  if (filledEl.classList) {
    if (stay) filledEl.classList.add('stay');
    else filledEl.classList.remove('stay');
  }
}

function showClear() {
  document.getElementById('clear-title').textContent = `めん ${levelIndex + 1} クリア!`;
  const starsEl = document.getElementById('clear-stars');
  starsEl.innerHTML = '';
  // 星は 3 つの位置を先に並べ、もらった星は 1 つずつ「ぽん」と出す (pending → pop)。
  // もらった星は少ない手数でクリアした印 (RULES 7: 3 つまで)。
  for (let i = 0; i < 3; i++) {
    const s = document.createElement('span');
    s.className = i < currentStars ? 'star on pending' : 'star off';
    s.textContent = '★';
    starsEl.appendChild(s);
  }
  document.getElementById('clear-moves').textContent =
    `てすう ${moves} ・ ${starStr(currentStars)}`;
  // 前回のベストとのくらべ (I08 2 周目)。progress は クリア前に 覚えた lastPrevBest と くらべる。
  let record;
  if (lastPrevBest === 0) record = `はじめてのクリア! きろく ${starStr(currentStars)}`;
  else if (currentStars > lastPrevBest) record = `きろく ${starStr(lastPrevBest)} → ${starStr(currentStars)}!`;
  else if (currentStars === lastPrevBest) record = `きろく ${starStr(lastPrevBest)} と同程度`;
  else record = `きろく ${starStr(lastPrevBest)} のまま`;
  document.getElementById('clear-record').textContent = record;
  document.getElementById('clear-goal').textContent = starGoal(level.dots.length);
  starsRevealed = 0;
  clearAt = nowMs();
  setScreen('clear');
}

// クリアの星を 1 つずつ出す (描画ループから呼ぶ。setTimeout を使わないので
// headless でも同じ時系列で動く)。最初の星 250ms、あと 400ms ごと。
function revealStars(now) {
  if (!clearAt) return;
  const elapsed = now - clearAt;
  while (starsRevealed < currentStars && elapsed >= 250 + starsRevealed * 400) {
    const el = document.getElementById('clear-stars').children[starsRevealed];
    if (el && el.classList) {
      el.classList.remove('pending');
      el.classList.add('pop');
    }
    sfx('star', starsRevealed);
    starsRevealed++;
  }
}
function nowMs() {
  return (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
}

// ---- 音 (WebAudio。外部素材は使わない) ----
// 大きさの予算: 1 音のピークゲインは全部 ≤ 0.07 (大きすぎない)。
// extend/shrink は 50ms に 1 回まで (速いドラッグで音が重なりすぎない)。
//   回 40: しきいを 分けた (伸びた直後の 縮みが 抑えられない)。
// M キー (帯の「音」ボタンも) で 消し/戻し。状態は localStorage に 保存する。
//   回 40: 消した時、鳴っている 音を すぐ フェードアウト (曲の 途中でも 即停止)。
// 回 40: 伸びる音は ストロークの 長さ ごとに 長音階を 駆け上がる (進み方が 聞こえる)。
//   つながった音 (回 33 の ペンタトニック) と 同じ 音階なので つながりが 自然。
let audioCtx = null;
let muted = loadMuted();
let lastExtendMs = -1e9;
let lastShrinkMs = -1e9;
let activeVoices = []; // 鳴っている 音 { g, endMs } — M 消しで フェードに 使う
const PENT = [0, 2, 4, 7, 9, 12, 14, 16]; // メジャーペンタトニック (半音)
function stepFreq(base, step) {
  const i = ((step % 8) + 8) % 8;
  return base * Math.pow(2, PENT[i] / 12);
}
function loadMuted() {
  try { return localStorage.getItem('hidamari.muted') === '1'; } catch (e) { return false; }
}
function saveMuted() {
  try { localStorage.setItem('hidamari.muted', muted ? '1' : '0'); } catch (e) {}
}
function toggleMute() {
  muted = !muted;
  saveMuted();
  updateSoundBtn();
  if (muted) fadeActiveVoices(); // 鳴っている 音を すぐ しずかに (回 40)
  else sfx('start'); // 音が戻ったことの確認音
}
function fadeActiveVoices() {
  if (!audioCtx) return;
  const now = audioCtx.currentTime;
  for (const v of activeVoices) {
    try { v.g.gain.exponentialRampToValueAtTime(0.0001, now + 0.05); } catch (e) { /* 無視 */ }
  }
  activeVoices = [];
}
function updateSoundBtn() {
  const btn = document.getElementById('btn-sound');
  if (btn) btn.textContent = muted ? '音 消し (M)' : '音 (M)';
}
function sfx(kind, arg) {
  if (muted) return;
  if (kind === 'extend' || kind === 'shrink') {
    const ms = nowMs();
    const last = kind === 'extend' ? lastExtendMs : lastShrinkMs;
    if (ms - last < 50) return;
    if (kind === 'extend') lastExtendMs = ms; else lastShrinkMs = ms;
  }
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const now = audioCtx.currentTime;
    const play = (freq, dur, type, gain, when) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = type || 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, now + when);
      g.gain.exponentialRampToValueAtTime(gain || 0.07, now + when + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + when + dur);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(now + when); o.stop(now + when + dur + 0.05);
      // 鳴っている 音の 一覧 (M 消しで フェードする)。古い物は 捨てる (回 40)。
      const endMs = nowMs() + (when + dur + 0.05) * 1000;
      activeVoices = activeVoices.filter(v => v.endMs > nowMs());
      activeVoices.push({ g, endMs });
      if (activeVoices.length > 64) activeVoices.shift();
    };
    if (kind === 'extend') play(stepFreq(660, arg || 0), 0.06, 'triangle', 0.045, 0); // 線が 1 マス 伸びる小さな音 (長さ ごとに 駆け上がる)
    else if (kind === 'shrink') play(stepFreq(440, arg || 0), 0.05, 'triangle', 0.04, 0);
    else if (kind === 'start') play(520, 0.07, 'sine', 0.05, 0);
    else if (kind === 'star') play(740 + (arg || 0) * 160, 0.16, 'sine', 0.06, 0);
    else if (kind === 'connect') { // つながった音: 低い方から 小さなチャイム (880Hz で 終る)
      // 回 33: 色ごとに 長音階 (メジャーペンタトニック) で 1 音ずつ上げる。
      // 色 0 は従来どおり 587→740→880。低い 体 の音 (293.66) が やわらかく 支える。
      const SCALE = [0, 2, 4, 7, 9, 12];
      const m = Math.pow(2, SCALE[(arg || 0) % SCALE.length] / 12);
      play(293.66 * m, 0.22, 'sine', 0.030, 0);
      play(587 * m, 0.09, 'sine', 0.06, 0);
      play(740 * m, 0.09, 'sine', 0.055, 0.06);
      play(880 * m, 0.14, 'sine', 0.06, 0.12);
    }
    else if (kind === 'whistle') { play(988, 0.20, 'sine', 0.045, 0); play(1319, 0.16, 'sine', 0.035, 0.09); }
    else if (kind === 'clear') {
      // クリアの 短い曲 (約 1.3 秒): ド-ミ-ソ-ド↑-ソ-ド↑
      const mel = [
        [523.25, 0.16, 0.00], [659.25, 0.16, 0.14], [783.99, 0.16, 0.28],
        [1046.5, 0.30, 0.42], [783.99, 0.12, 0.78], [1046.5, 0.40, 0.90],
      ];
      for (const [f, d, w] of mel) play(f, d, 'sine', 0.06, w);
      // 回 40: やわらかな 低音の 伴奏 (ハ-ド-ハ の 終止感)。メロディは 変えない。
      const bass = [
        [130.81, 0.42, 0.00], [196.00, 0.36, 0.42], [130.81, 0.45, 0.90],
      ];
      for (const [f, d, w] of bass) play(f, d, 'sine', 0.03, w);
    }
  } catch (e) { /* 音が鳴れなくても続行 */ }
}

// ---- パーティクル ----
function spawnSmoke(r, c) {
  const g = boardGeom();
  const [x, y] = cellCenter(g, r, c);
  // 煙は駅の煙突 (屋根の右上) の上から出す
  const s = g.cell * 0.62;
  const cx = x + s * 0.235, cy = y - s * 0.8;
  // 粒を 55ms ずつ ずらして 出す (同時に 膨らむ でなく ぷかぷかと 立ちのぼる。回 32)
  for (let i = 0; i < 6; i++) {
    particles.push({
      kind: 'smoke', x: cx, y: cy,
      vx: (Math.random() - 0.5) * 0.4, vy: -0.5 - Math.random() * 0.5,
      life: 1, size: g.cell * (0.12 + Math.random() * 0.1),
      delay: i * 55, seed: Math.random() * Math.PI * 2,
    });
  }
}
function spawnConfetti() {
  // 小さな紙吹雪 (ART.md)。白く光らせない: パレットの温かい色だけ。
  const colors = PALETTE.slice(0, Math.max(3, level.dots.length)).map(p => p.color);
  for (let i = 0; i < 60; i++) {
    particles.push({
      kind: 'confetti',
      x: Math.random() * W, y: -20 - Math.random() * H * 0.5,
      vx: (Math.random() - 0.5) * 1.2, vy: 1.5 + Math.random() * 2,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 0.2,
      life: 1, size: 5 + Math.random() * 4,
      seed: Math.random() * Math.PI * 2, // 回 33: ひらひら (粒ごとの 揺れ方)
      color: colors[i % colors.length],
    });
  }
}
function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function spawnLayDust(r, c, color) {
  // 「とん」の ちり (回 33): マスが敷かれると、路盤の砂利の ちり が 3 粒 立つ。
  // delay を GROW_MS×0.7 にして、伸びている 先頭が マスに 届く moment に 出す。
  // 色は 路盤と同じ (温かい 茶)。白く 光らない (ART.md)。
  const g = boardGeom();
  const [x, y] = cellCenter(g, r, c);
  const rgb = hexRgb(mixHex(lineDark(color), '#b9a58c', 0.5));
  for (let i = 0; i < 3; i++) {
    particles.push({
      kind: 'dust',
      x: x + (Math.random() - 0.5) * g.cell * 0.24,
      y: y + (Math.random() - 0.5) * g.cell * 0.12,
      vx: (Math.random() - 0.5) * 1.6, vy: -0.4 - Math.random() * 0.5,
      life: 1, size: g.cell * (0.04 + Math.random() * 0.035),
      delay: GROW_MS * 0.7, rgb,
    });
  }
}
function spawnHouseSmoke(x, y, s, variant) {
  // 回 33: クリアで 窓の明かりがともると、煙突から 小さな 煙が 1 房 (町に  life が 宿る)。
  // 回 34: 煙突の位置は drawHouse と 同じ式 (houseChimney) から — 2 階建てでも 煙は 煙突から。
  const [chx, chy, chw] = houseChimney(x, y, s, variant);
  const cx = chx + chw / 2, cy = chy - s * 0.02;
  for (let i = 0; i < 2; i++) {
    particles.push({
      kind: 'smoke', x: cx, y: cy,
      vx: (Math.random() - 0.5) * 0.25, vy: -0.3 - Math.random() * 0.25,
      life: 0.7, size: s * (0.06 + Math.random() * 0.04),
      delay: i * 90, seed: Math.random() * Math.PI * 2,
    });
  }
}
// クリアの汽車 (ART.md「全部の色の汽車が線路を走り」)。
// 各色の線路の中心線を走る小さな汽車。250ms 目から 色ごとに 200ms ずつ出発ち、
// 1.5 秒かけて走って 駅で少し休む。回 33: 片道ずつ「ぽんぽん」走る
// (行き → 休み → 帰り → 休み)。始点へ テレポートしない。走る間に煙突から小さな煙。
// 後ろから 小さな 貨車 1 両が ついてくる (駅から 出ると 現れ、遠い 駅に 近づくと 消える)。
function drawTrains(g, now) {
  if (!clearAt) return;
  const cStrs = Object.keys(lines);
  if (cStrs.length === 0) return;
  if (!trainWhistled && now - clearAt >= 250) {
    trainWhistled = true;
    sfx('whistle');
  }
  const RUN = 1500, PAUSE = 700;
  cStrs.forEach((cStr, ci) => {
    const color = Number(cStr);
    const path = lines[cStr];
    if (!path || path.length < 2) return;
    // 汽車も 線路の cache を使う (毎フレーム smoothCenterline を 作り直さない)
    const dense = trackGeom(color, path, g).dense;
    const cum = [0];
    let total = 0;
    for (let i = 1; i < dense.length; i++) {
      total += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
      cum.push(total);
    }
    const elapsed = now - clearAt - (250 + ci * 200);
    if (elapsed < 0) return;
    // ぽんぽん: 行き (0 → 終点) → 休み → 帰り (終点 → 0) → 休み → …
    const cyc = elapsed % (2 * (RUN + PAUSE));
    const back = cyc >= RUN + PAUSE;
    const u = Math.min(1, (back ? cyc - RUN - PAUSE : cyc) / RUN);
    const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // easeInOut
    const s = back ? total * (1 - e) : total * e;
    const dir = back ? -1 : 1;
    const pos = posAt(dense, cum, s);
    if (!pos) return;
    const ang = pos.ang + (back ? Math.PI : 0); // 帰りは 逆向き (先頭が 走る方向)
    if (u < 1) {
      const lastS = trainSmoke[cStr];
      if (lastS === undefined || Math.abs(s - lastS) > g.cell * 0.45) {
        trainSmoke[cStr] = s;
        spawnTrainSmoke(pos.x, pos.y, ang, g.cell);
      }
    } else {
      delete trainSmoke[cStr]; // 休みのあと次の周りでまた煙を出す
    }
    // 貨車: 汽車のうしろ (走る方向の逆向き) に 1 両。線路の 外 (駅よりうしろ) なら 描かない。
    const gap = g.cell * 0.55;
    const sCar = s - dir * gap;
    if (sCar >= 0 && sCar <= total) {
      const posCar = posAt(dense, cum, sCar);
      if (posCar) drawWagon(posCar.x, posCar.y, posCar.ang + (back ? Math.PI : 0), g.cell, color);
    }
    drawTrain(pos.x, pos.y, ang, g.cell, color);
  });
}
// 密な中心線上の 弧の長さ s の 位置と 進行方向の角 (範囲外なら null)
function posAt(dense, cum, s) {
  if (s < 0 || s > cum[cum.length - 1]) return null;
  let i = 1;
  while (i < cum.length - 1 && cum[i] < s) i++;
  const span = cum[i] - cum[i - 1] || 1;
  const tt = (s - cum[i - 1]) / span;
  return {
    x: dense[i - 1][0] + (dense[i][0] - dense[i - 1][0]) * tt,
    y: dense[i - 1][1] + (dense[i][1] - dense[i - 1][1]) * tt,
    ang: Math.atan2(dense[i][1] - dense[i - 1][1], dense[i][0] - dense[i - 1][0]),
  };
}
function drawWagon(x, y, ang, cell, color) {
  // 小さな貨車: 低い 箱 + 車輪 2 個 + 薄い 屋根 (汽車の 色を もっと 茶に 混ぜた物)
  const p = PALETTE[color % PALETTE.length];
  const body = mixHex(p.color, '#4a3a2a', 0.55);
  const roof = mixHex(body, '#2e241a', 0.40);
  const L = cell * 0.26, H = cell * 0.16;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // 車輪
  ctx.fillStyle = '#3d2f22';
  for (const wx of [-L * 0.3, L * 0.3]) {
    ctx.beginPath(); ctx.arc(wx, H * 0.45, H * 0.24, 0, Math.PI * 2); ctx.fill();
  }
  // 箱
  ctx.fillStyle = body;
  roundRect(-L / 2, -H / 2, L, H, H * 0.2);
  ctx.fill();
  // 薄い 屋根
  ctx.fillStyle = roof;
  ctx.fillRect(-L * 0.5, -H * 0.62, L, H * 0.16);
  ctx.restore();
}
function spawnTrainSmoke(x, y, ang, cell) {
  // 汽車の煙突 (前の方向に lx、上 ly) の位置から小さな 1 粒
  const lx = cell * 0.30, ly = -cell * 0.17;
  const px = x + Math.cos(ang) * lx - Math.sin(ang) * ly;
  const py = y + Math.sin(ang) * lx + Math.cos(ang) * ly;
  particles.push({
    kind: 'smoke', x: px, y: py,
    vx: (Math.random() - 0.5) * 0.3, vy: -0.4 - Math.random() * 0.3,
    life: 0.8, size: cell * (0.07 + Math.random() * 0.05),
  });
}
function drawTrain(x, y, ang, cell, color) {
  const p = PALETTE[color % PALETTE.length];
  const body = mixHex(p.color, '#4a3a2a', 0.40);
  const roof = mixHex(body, '#2e241a', 0.45);
  const L = cell * 0.36, H = cell * 0.20;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(ang);
  // 車輪
  ctx.fillStyle = '#3d2f22';
  for (const wx of [-L * 0.28, 0, L * 0.28]) {
    ctx.beginPath(); ctx.arc(wx, H * 0.42, H * 0.26, 0, Math.PI * 2); ctx.fill();
  }
  // 本体 (駅の色を茶に混ぜた物)
  ctx.fillStyle = body;
  roundRect(-L / 2, -H / 2, L, H, H * 0.28);
  ctx.fill();
  // 屋根
  ctx.fillStyle = roof;
  roundRect(-L * 0.46, -H * 0.62, L * 0.92, H * 0.22, H * 0.1);
  ctx.fill();
  // 窓 (温かい明かり)
  ctx.fillStyle = '#ffd98a';
  ctx.fillRect(-L * 0.34, -H * 0.28, L * 0.2, H * 0.34);
  // 煙突 (前)
  ctx.fillStyle = '#3d2f22';
  ctx.fillRect(L * 0.24, -H * 0.86, L * 0.12, H * 0.4);
  ctx.restore();
}

function stepParticles(dt) {
  for (const p of particles) {
    if (p.delay > 0) { p.delay -= dt; continue; } // まだ 立ちのぼっていない粒
    p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06;
    if (p.kind === 'smoke') {
      p.life -= dt * 0.001; p.size += dt * 0.004;
      // 立ちのぼりながら ゆらゆら (粒ごとの seed で 決定的に 違う 揺れ方)
      p.x += Math.sin(p.life * 6 + (p.seed || 0)) * dt * 0.02;
    }
    else if (p.kind === 'dust') {
      // ちり: 立って から 落下 (重力)。約 450ms で 消える。
      p.vy += dt * 0.004;
      p.life -= dt * 0.0022;
    }
    else {
      // 紙吹雪: ひらひら — 回りに 回りながら、横に 揺れながら 落ちる
      // (揺れは 時刻 t で oscillate する。粒ごとの seed で 位相が 違う)
      p.rot += p.vr * dt * 0.06;
      p.x += Math.sin(t * 0.005 + (p.seed || 0)) * dt * 0.05;
      if (p.y > H + 20) p.life = 0;
    }
  }
  particles = particles.filter(p => p.life > 0);
}

// ---- 描画 ----
function drawWood() {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, '#c59a67');
  grad.addColorStop(1, '#a97e4f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  // 板: 1 枚ごとにわずかに明暗を変え、目地と光の縁取りを入れる。
  // 目地は 色ごとに まとめた 1 stroke にする (I17: 描画回数を 減らす)。
  const plank = 90;
  for (let y = plank, i = 0; y < H; y += plank, i++) {
    const tone = ((i * 37) % 5 - 2) * 0.02; // -0.04..0.04 (決定的)
    ctx.fillStyle = tone >= 0
      ? `rgba(255, 235, 200, ${tone.toFixed(3)})`
      : `rgba(90, 60, 30, ${(-tone).toFixed(3)})`;
    ctx.fillRect(0, y - plank, W, plank);
  }
  ctx.strokeStyle = 'rgba(120, 84, 50, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = plank; y < H; y += plank) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 240, 210, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let y = plank; y < H; y += plank) { ctx.moveTo(0, y + 2); ctx.lineTo(W, y + 2); }
  ctx.stroke();
  // 木目 (40 本を 1 stroke に まとめる)
  ctx.strokeStyle = 'rgba(120, 84, 50, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 40; i++) {
    const y = (i * 97 + levelIndex * 31) % H;
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.3, y + 8, W * 0.6, y - 8, W, y + 4);
  }
  ctx.stroke();
  // ふくれ (板のこぶ。2 重の小さな ellipse)
  for (let i = 0; i < 7; i++) {
    const kx = (i * 211 + 97) % W;
    const ky = (i * 173 + 61) % H;
    ctx.strokeStyle = 'rgba(110, 76, 44, 0.30)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(kx, ky, 7, 4.5, 0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(kx, ky, 3.5, 2, 0.3, 0, Math.PI * 2); ctx.stroke();
  }
}

function drawDecorations(g, now) {
  // 盤のまわりの紙と木の小さな町 (盤の上には置かない)。位置は決定的で、
  // 面ごとにわずかに違う。クリアすると 1 軒ずつ 窓の明かりがともる。
  const bw = g.cell * level.size;
  const right = g.x + bw, bottom = g.y + bw;
  const spots = [
    // 左の列 (盤にいちばん近い列)
    [g.x - 30, g.y + bw * 0.04, 'tree', 1, 22],
    [g.x - 52, g.y + bw * 0.22, 'tree', 0, 26],
    [g.x - 66, g.y + bw * 0.52, 'house', 0, 26],
    [g.x - 44, g.y + bw * 0.82, 'flowers', 1, 11],
    // 左の 2 列目 (回 34: まっさらだった机のを 埋める。はみ出せば fitsTown が 消す)
    [g.x - 118, g.y + bw * 0.30, 'tree', 2, 30],
    [g.x - 148, g.y + bw * 0.66, 'house', 3, 28],
    [g.x - 108, g.y + bw * 0.94, 'flowers', 2, 12],
    // 右の列
    [right + 58, g.y + bw * 0.16, 'house', 1, 27],
    [right + 44, g.y + bw * 0.48, 'tree', 0, 28],
    [right + 64, g.y + bw * 0.80, 'house', 2, 25],
    [right + 36, g.y + bw * 0.97, 'flowers', 2, 11],
    // 右の 2 列目 (回 34)
    [right + 120, g.y + bw * 0.60, 'tree', 2, 30],
    [right + 148, g.y + bw * 0.24, 'house', 3, 28],
    [right + 110, g.y + bw * 0.92, 'flowers', 1, 12],
    // 上 (帯の下に収まる時だけ)
    [g.x + bw * 0.18, g.y - 34, 'house', 2, 24],
    [g.x + bw * 0.52, g.y - 30, 'tree', 1, 22],
    [g.x + bw * 0.84, g.y - 30, 'flowers', 0, 10],
    // 下 (収まる時だけ)
    [g.x + bw * 0.22, bottom + 34, 'flowers', 3, 11],
    [g.x + bw * 0.55, bottom + 40, 'tree', 0, 26],
    [g.x + bw * 0.86, bottom + 34, 'house', 0, 26],
  ];
  let houseIdx = 0;
  for (const [x, y, kind, variant, s] of spots) {
    if (!fitsTown(x, y, kind, s, g)) continue;
    if (kind === 'tree') drawTree(x, y, s, variant);
    else if (kind === 'house') {
      let lit = 0;
      if (phase === 'clear' && clearAt) {
        lit = Math.max(0, Math.min(1, (now - clearAt - 350 - houseIdx * 220) / 350));
        // 回 33: 明かりがともる時、煙突から 小さな 煙が 1 房 (町に life が 宿る。1 回だけ)
        if (lit > 0.55 && !townPuffed[houseIdx]) {
          townPuffed[houseIdx] = 1;
          spawnHouseSmoke(x, y, s, variant);
        }
      }
      drawHouse(x, y, s, lit, variant);
      houseIdx++;
    } else drawFlowerCluster(x, y, s, variant);
  }
}
function fitsTown(x, y, kind, s, g) {
  // 物全体が 画面の中・帯の下・盤から離れている所だけ置く
  // (g は 呼び出し側の フレームごとの 盤の位置を使う: boardGeom を spot ごとに
  //  測り直さない — I17「描かなくてよい所は描かない」)
  let hw, top, bottom;
  if (kind === 'house') { hw = s * 0.7; top = y - s * 0.95; bottom = y + s * 0.5; }
  else if (kind === 'tree') { hw = s * 0.62; top = y - s * 0.9; bottom = y + s * 0.8; }
  else { hw = s * 2.2; top = y - s * 1.4; bottom = y + s * 1.2; }
  if (x - hw < 8 || x + hw > W - 8 || top < 64 || bottom > H - 8) return false;
  const bw = g.cell * level.size;
  const m = 10;
  if (x + hw > g.x - m && x - hw < g.x + bw + m &&
      bottom > g.y - m && top < g.y + bw + m) return false;
  return true;
}
function drawTree(x, y, s, variant) {
  // 幹
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - s * 0.10, y - s * 0.05, s * 0.20, s * 0.75);
  const shape = (variant || 0) % 3;
  if (shape === 1) {
    // まつ: 3 段の三角
    const greens = ['#3f8f3f', '#4f9d3f', '#5fae49'];
    for (let i = 0; i < 3; i++) {
      const w = s * (0.62 - i * 0.14);
      const ty = y - s * (0.15 + i * 0.32);
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(x - w, ty);
      ctx.lineTo(x, ty - s * 0.5);
      ctx.lineTo(x + w, ty);
      ctx.closePath(); ctx.fill();
    }
  } else if (shape === 2) {
    // 実のなる木 (回 34): 丸木より 背が低く、赤い 実が 4 つ 実る
    ctx.fillStyle = '#4f9d3f';
    ctx.beginPath(); ctx.arc(x, y - s * 0.20, s * 0.52, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5fae49';
    ctx.beginPath(); ctx.arc(x + s * 0.24, y - s * 0.08, s * 0.36, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7cc25e';
    ctx.beginPath(); ctx.arc(x - s * 0.16, y - s * 0.32, s * 0.22, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e0533d';
    // 実 4 個を 1 つの fill に まとめる (回 34・I17)
    ctx.beginPath();
    for (const [fx, fy] of [[-0.30, -0.14], [0.14, -0.38], [0.30, -0.04], [-0.04, 0.02]]) {
      const px = x + s * fx, py = y + s * fy;
      ctx.moveTo(px + s * 0.09, py);
      ctx.arc(px, py, s * 0.09, 0, Math.PI * 2);
    }
    ctx.fill();
  } else {
    // 丸木: 下の影 + 中 + てんてんした明かり
    ctx.fillStyle = '#4f9d3f';
    ctx.beginPath(); ctx.arc(x, y - s * 0.25, s * 0.55, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#63b04b';
    ctx.beginPath(); ctx.arc(x - s * 0.25, y - s * 0.05, s * 0.40, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(x + s * 0.25, y - s * 0.10, s * 0.40, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7cc25e';
    ctx.beginPath(); ctx.arc(x - s * 0.12, y - s * 0.38, s * 0.22, 0, Math.PI * 2); ctx.fill();
  }
}
function drawFlower(x, y, s, seed) {
  // 茎 + 2 枚の葉
  ctx.fillStyle = '#5aa447';
  ctx.fillRect(x - 1.5, y, 3, s);
  ctx.beginPath(); ctx.ellipse(x - s * 0.28, y + s * 0.45, s * 0.22, s * 0.10, -0.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(x + s * 0.28, y + s * 0.55, s * 0.22, s * 0.10, 0.5, 0, Math.PI * 2); ctx.fill();
  const petals = ['#f2a93b', '#ef476f', '#f15bb5', '#ffd166'];
  ctx.fillStyle = petals[(seed || 0) % petals.length];
  // 花びら 5 枚を 1 つの fill に まとめる (moveTo で 子パスを 分ける — I17)
  ctx.beginPath();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const px = x + Math.cos(a) * s * 0.4, py = y + Math.sin(a) * s * 0.4;
    ctx.moveTo(px + s * 0.3, py);
    ctx.arc(px, py, s * 0.3, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.fillStyle = '#fff3d6';
  ctx.beginPath(); ctx.arc(x, y, s * 0.25, 0, Math.PI * 2); ctx.fill();
}
function drawFlowerCluster(x, y, s, seed, sway) {
  // 小さな花の群れ: 花 3 本 + 草の葉 2 枚。
  // sway (ラジアン) があれば 根元を中心に ゆれる (タイトルだけ。遊ぶ画面は 0)。
  ctx.save();
  if (sway) {
    ctx.translate(x, y + s * 0.8);
    ctx.rotate(sway);
    ctx.translate(-x, -(y + s * 0.8));
  }
  drawFlower(x - s * 1.1, y + s * 0.3, s * 0.85, seed);
  drawFlower(x + s * 0.2, y - s * 0.4, s, seed + 1);
  drawFlower(x + s * 1.3, y + s * 0.4, s * 0.8, seed + 2);
  drawFlower(x - s * 0.35, y + s * 0.55, s * 0.7, seed + 3); // 回 34: 4 本目 (群れが 密に)
  ctx.strokeStyle = '#5aa447';
  ctx.lineWidth = 1.5;
  // 草の葉を 1 stroke に まとめる (回 34・I17)
  ctx.beginPath();
  for (const gx of [x - s * 0.4, x + s * 0.8, x + s * 0.45]) {
    ctx.moveTo(gx, y + s * 0.8); ctx.lineTo(gx + 2, y + s * 0.8 - s * 0.7);
  }
  ctx.stroke();
  ctx.restore();
}
// 煙突の位置 (drawHouse と spawnHouseSmoke が 同じ式を使う — 回 34)
function houseChimney(x, y, s, variant) {
  const v = (variant || 0) % 4;
  const wallTop = y + s * 0.4 - (v === 3 ? s * 1.02 : s * 0.7);
  return [x + s * 0.24, wallTop - s * 0.34, s * 0.12, s * 0.24];
}
function drawHouse(x, y, s, lit, variant) {
  const v = (variant || 0) % 4;
  const two = v === 3; // 2 階建て (回 34)
  const wallW = two ? s * 0.92 : s;
  const wallH = two ? s * 1.02 : s * 0.7;
  const wallTop = y + s * 0.4 - wallH;
  const winC = lit > 0 ? mixHex('#6b4a2c', '#ffcf6e', lit) : '#6b4a2c';
  // 影
  ctx.fillStyle = 'rgba(90, 60, 30, 0.15)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.44, s * 0.62, s * 0.15, 0, 0, Math.PI * 2); ctx.fill();
  // 紙の壁 (白くしすぎない)
  ctx.fillStyle = '#f4e6cd';
  ctx.fillRect(x - wallW / 2, wallTop, wallW, wallH);
  // 木の骨組み: corner 2 本 + 横の梁 (1 階 1 本・2 階 2 本)
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - wallW / 2, wallTop, s * 0.09, wallH);
  ctx.fillRect(x + wallW / 2 - s * 0.09, wallTop, s * 0.09, wallH);
  const beams = two ? [0.44, 0.86] : [0.62];
  for (const b of beams) ctx.fillRect(x - wallW / 2, wallTop + wallH * b, wallW, s * 0.08);
  // 窓 (1 階 2 つ・2 階 4 つ) + 窓の下に 花の箱 (回 34)
  const winYs = two ? [wallTop + s * 0.12, wallTop + s * 0.62] : [y - s * 0.16];
  ctx.fillStyle = winC;
  for (const wy of winYs) {
    ctx.fillRect(x - s * 0.38, wy, s * 0.18, s * 0.18);
    ctx.fillRect(x + s * 0.20, wy, s * 0.18, s * 0.18);
  }
  for (const wy of winYs) {
    ctx.fillStyle = '#7a4f2c';
    ctx.fillRect(x - s * 0.40, wy + s * 0.18, s * 0.22, s * 0.07);
    ctx.fillRect(x + s * 0.18, wy + s * 0.18, s * 0.22, s * 0.07);
  }
  // 花の 実りを 色ごとに 1 つの fill に まとめる (回 34・I17)
  for (const [pc, offs] of [['#ef476f', [-0.34, 0.24]], ['#ffd166', [-0.24, 0.34]]]) {
    ctx.fillStyle = pc;
    ctx.beginPath();
    for (const wy of winYs) {
      for (const ox of offs) {
        const px = x + s * ox, py = wy + s * 0.16;
        ctx.moveTo(px + s * 0.05, py);
        ctx.arc(px, py, s * 0.05, 0, Math.PI * 2);
      }
    }
    ctx.fill();
  }
  // 戸
  ctx.fillStyle = '#7a4f2c';
  ctx.fillRect(x - s * 0.11, y + s * 0.12, s * 0.22, s * 0.38);
  // 屋根 (4 形) + 煙突
  const roofC = ['#d9772b', '#c05b3c', '#8a6f4d', '#b3552e'][v];
  ctx.fillStyle = roofC;
  ctx.beginPath();
  if (v === 0 || v === 3) { // 切妻 (2 階建ては 張り出しがwide)
    const ov = v === 3 ? 0.68 : 0.62;
    ctx.moveTo(x - s * ov, wallTop); ctx.lineTo(x, wallTop - s * 0.54); ctx.lineTo(x + s * ov, wallTop);
  } else if (v === 1) { // 寄棟 (台形)
    ctx.moveTo(x - s * 0.62, wallTop); ctx.lineTo(x - s * 0.34, wallTop - s * 0.38);
    ctx.lineTo(x + s * 0.34, wallTop - s * 0.38); ctx.lineTo(x + s * 0.62, wallTop);
  } else { // 平屋根
    ctx.moveTo(x - s * 0.62, wallTop); ctx.lineTo(x - s * 0.62, wallTop - s * 0.16);
    ctx.lineTo(x + s * 0.62, wallTop - s * 0.16); ctx.lineTo(x + s * 0.62, wallTop);
  }
  ctx.closePath(); ctx.fill();
  if (v === 2) {
    // 平屋根の上に 紙の妻
    ctx.fillStyle = '#f4e6cd';
    ctx.beginPath();
    ctx.moveTo(x - s * 0.3, wallTop - s * 0.16); ctx.lineTo(x, wallTop - s * 0.44); ctx.lineTo(x + s * 0.3, wallTop - s * 0.16);
    ctx.closePath(); ctx.fill();
  }
  const [chx, chy, chw, chh] = houseChimney(x, y, s, v);
  ctx.fillStyle = mixHex(roofC, '#5b4632', 0.4);
  ctx.fillRect(chx, chy, chw, chh);
}

function drawBoard(g) {
  const n = level.size;
  const bw = g.cell * n;
  // ふち (木のだんご)
  ctx.fillStyle = '#9a6f45';
  roundRect(g.x - 10, g.y - 10, bw + 20, bw + 20, 14);
  ctx.fill();
  // 芝生 (回 34: 明るい芝生 — #8fc45f → #9bd364。白にはしない: 平均 155/255)
  ctx.fillStyle = '#9bd364';
  roundRect(g.x, g.y, bw, bw, 8);
  ctx.fill();
  // checkerboard (ごく僅かな明暗)
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillStyle = 'rgba(255,255,255,0.09)';
        ctx.fillRect(g.x + c * g.cell, g.y + r * g.cell, g.cell, g.cell);
      }
    }
  }
  // マスの境 (薄く。全部の線を 1 stroke に まとめる — I17)
  ctx.strokeStyle = 'rgba(86, 130, 55, 0.32)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i <= n; i++) {
    ctx.moveTo(g.x + i * g.cell, g.y);
    ctx.lineTo(g.x + i * g.cell, g.y + bw);
    ctx.moveTo(g.x, g.y + i * g.cell);
    ctx.lineTo(g.x + bw, g.y + i * g.cell);
  }
  ctx.stroke();
  // 芝のささくれ (2n² 本の小線を 1 stroke に まとめる — I17。回 34: 明るい芝に 合わせて 明るく)
  ctx.strokeStyle = 'rgba(102, 164, 66, 0.35)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < n * n * 2; i++) {
    const rx = g.x + ((i * 73) % bw);
    const ry = g.y + ((i * 149 + 37) % bw);
    ctx.moveTo(rx, ry); ctx.lineTo(rx + 2, ry - 4);
  }
  ctx.stroke();
}

function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// 線路 (枕木とレール): マスの真ん中をつなぐ折れ線を、まず曲がり角を
// なめらかなカーブにした密な中心線にする (直線とは接線がつながる)。
// その沿りに 路盤 → 枕木 → レール 2 本 の順に敷く。
function drawTracks(g) {
  for (const cStr of Object.keys(lines)) {
    const color = Number(cStr);
    const path = lines[cStr];
    if (path.length < 1) continue;
    // 「とん」: 一番最後に敷いたマスは GROW_MS かけて伸びる (ART.md「1 マスずつ敷かれる」)。
    // grow に無い物 (縮んだ・開始したばかり) は常にもう全長で描く。
    let reveal = 1;
    if (grow[cStr] !== undefined && path.length >= 2) {
      const u = (t - grow[cStr]) / GROW_MS;
      reveal = u >= 1 ? 1 : Math.max(0, u);
    }
    drawTrack(color, path, g, reveal);
  }
}
// 線路の幾何の 書き込み cache (I17): 密な中心線・枕木・レールは
// 「線のマス列」と「1 マスの大きさ」が 変わらない限り 同じ物。
// 12×12 で全部の線を引いた時、毎フレーム 作り直すと 重くなるので
// 色ごとに 覚えておき、変わった物 (伸びている線) だけ 作り直す。
function trackGeom(color, path, g) {
  const cell = g.cell;
  const old = trackCache[color];
  if (old && old.cell === cell && old.path.length === path.length) {
    let same = true;
    for (let i = 0; i < path.length; i++) {
      if (old.path[i][0] !== path[i][0] || old.path[i][1] !== path[i][1]) { same = false; break; }
    }
    if (same) return old;
  }
  const pts = path.map(p => cellCenter(g, p[0], p[1]));
  const dense = smoothCenterline(pts, cell);
  const e = {
    cell,
    path: path.map(p => [p[0], p[1]]),
    dense,
    sleepers: computeSleepers(dense, cell),
    left: offsetDense(dense, cell * 0.13),
    right: offsetDense(dense, -cell * 0.13),
  };
  trackCache[color] = e;
  return e;
}
function drawTrack(color, path, g, reveal) {
  if (path.length === 0) return;
  if (reveal === undefined) reveal = 1;
  const cell = g.cell;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (path.length === 1) {
    // ONE マスだけの物は枕木だけ
    const [px, py] = cellCenter(g, path[0][0], path[0][1]);
    ctx.strokeStyle = '#8a6f4d';
    ctx.lineWidth = Math.max(2, cell * 0.10);
    const L = cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(px, py - L);
    ctx.lineTo(px, py + L);
    ctx.stroke();
    return;
  }
  const e = trackGeom(color, path, g);
  let shown = e.dense;
  let sleepSegs = e.sleepers;
  let left = e.left, right = e.right;
  let bulge = 1;
  if (reveal < 1) {
    // 伸びている色だけ 毎回 作り直す (GROW_MS 間)。最後の一区区間を e まで描く。
    const pts = path.map(p => cellCenter(g, p[0], p[1]));
    const eu = 1 - Math.pow(1 - reveal, 3);
    shown = revealDense(e.dense, pts, eu);
    if (!shown || shown.length < 2) return; // まだ何も敷かれていない
    bulge = 1 + 0.10 * Math.sin(reveal * Math.PI);
    sleepSegs = computeSleepers(shown, cell);
    left = offsetDense(shown, cell * 0.13);
    right = offsetDense(shown, -cell * 0.13);
  }
  // 路盤 (駅の色を薄く・茶の砂利を混ぜた帯)
  ctx.strokeStyle = mixHex(lineDark(color), '#b9a58c', 0.5);
  ctx.lineWidth = cell * 0.46 * bulge;
  strokePolyline(shown);
  // 枕木 (cache か 作り直した物。1 つのパスに まとめて描く)
  drawSleepersSegs(sleepSegs, cell);
  // レール (2 本の並行線。色はその駅の色を薄く混ぜた物。薄い縁取りで引き立てる)
  const railW = Math.max(2, cell * 0.055);
  ctx.strokeStyle = lineDark(color);
  ctx.lineWidth = railW + Math.max(1.5, cell * 0.028);
  strokePolyline(left);
  strokePolyline(right);
  ctx.strokeStyle = lineColor(color);
  ctx.lineWidth = railW;
  strokePolyline(left);
  strokePolyline(right);
  // 回 31: レールの てん (つや)。レールの真ん中に 細い 明るい 1 本を 重ねて
  // 金属の レール らしく 見せる (光る 線ではなく 静的な つや。ART.md)。
  ctx.strokeStyle = mixHex(lineColor(color), '#fff6e8', 0.5);
  ctx.lineWidth = Math.max(1, railW * 0.38);
  strokePolyline(left);
  strokePolyline(right);
}

// 密な中心線から「最後の一区間を e まで」切り出す (伸びるアニメ用)。
// e=1 なら全体。前のマスの真ん中までが残りの骨格。
function revealDense(dense, pts, e) {
  const target = pts[pts.length - 2]; // 最後から 2 番目のマスの真ん中
  let bi = 0, bd = Infinity;
  for (let i = 0; i < dense.length; i++) {
    const d = Math.hypot(dense[i][0] - target[0], dense[i][1] - target[1]);
    if (d < bd) { bd = d; bi = i; }
  }
  const head = dense.slice(0, bi + 1);
  let total = 0;
  for (let i = bi + 1; i < dense.length; i++) {
    total += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
  }
  const want = total * e;
  if (want <= 0) return head.length >= 2 ? head : null;
  let acc = 0;
  for (let i = bi + 1; i < dense.length; i++) {
    const d = Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
    if (acc + d >= want) {
      const tt = (want - acc) / (d || 1);
      return head.concat([[
        dense[i - 1][0] + (dense[i][0] - dense[i - 1][0]) * tt,
        dense[i - 1][1] + (dense[i][1] - dense[i - 1][1]) * tt,
      ]]);
    }
    acc += d;
  }
  return dense;
}
function strokePolyline(pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.stroke();
}

// マスの真ん中をつなぐ折れ線を、曲がり角をなめらかなカーブにした密な折れ線に
// する。まっすぐな所はそのまま、角は二次ベジェ (入る方向と出る方向の両方に
// 接する) で丸め、弧の長さが均等になるようにサンプリングし直す。
// これで「まっすぐな所とカーブがきれいにつながる」 (ART.md)。
function smoothCenterline(pts, cell) {
  const rr = cell * 0.30; // 角の丸め半径 (隣り合う角と重ならない範囲: 2rr < 1 マス)
  const raw = [[pts[0][0], pts[0][1]]];
  for (let i = 1; i < pts.length - 1; i++) {
    const [dx1, dy1] = norm(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    const [dx2, dy2] = norm(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (dx1 === dx2 && dy1 === dy2) {
      raw.push([pts[i][0], pts[i][1]]); // まっすぐな所はそのまま
    } else {
      const a = [pts[i][0] - dx1 * rr, pts[i][1] - dy1 * rr];
      const b = [pts[i][0] + dx2 * rr, pts[i][1] + dy2 * rr];
      raw.push(a);
      // 回 31: 二次ベジェでなく **円弧** (一定の曲がり)。中心は a から
      // 出る方向 d2 に垂直・距離 rr の所 (b からも距離 rr)。入る方向と
      // 出る方向の両方に接したまま、曲がり方が 途中も 最後まで 一定なので
      // 「なめらかなカーブ」が ベジェより きれいにつながる。
      const cx = a[0] + dx2 * rr, cy = a[1] + dy2 * rr;
      const a0 = Math.atan2(a[1] - cy, a[0] - cx);
      const a1 = Math.atan2(b[1] - cy, b[0] - cx);
      let sweep = a1 - a0;
      while (sweep > Math.PI) sweep -= 2 * Math.PI;
      while (sweep < -Math.PI) sweep += 2 * Math.PI;
      const n = 12; // カーブは細かくサンプリング (のちの均等サンプリングのため)
      for (let k = 1; k <= n; k++) {
        const ang = a0 + sweep * (k / n);
        raw.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr]);
      }
    }
  }
  raw.push([pts[pts.length - 1][0], pts[pts.length - 1][1]]);
  return resamplePolyline(raw, cell * 0.1);
}

// 折れ線を弧の長さで均等サンプリングする (先頭と末尾は必ず含む)
function resamplePolyline(pts, step) {
  if (pts.length < 2) return pts.map(p => [p[0], p[1]]);
  const lens = [0];
  for (let i = 1; i < pts.length; i++) {
    lens.push(lens[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  }
  const total = lens[lens.length - 1];
  if (total === 0) return [[pts[0][0], pts[0][1]], [pts[0][0], pts[0][1]]];
  const n = Math.max(2, Math.round(total / step));
  const out = [];
  let seg = 1;
  for (let k = 0; k <= n; k++) {
    const s = (total * k) / n;
    while (seg < lens.length - 1 && lens[seg] < s) seg++;
    const span = lens[seg] - lens[seg - 1] || 1;
    const tt = (s - lens[seg - 1]) / span;
    out.push([
      pts[seg - 1][0] + (pts[seg][0] - pts[seg - 1][0]) * tt,
      pts[seg - 1][1] + (pts[seg][1] - pts[seg - 1][1]) * tt,
    ]);
  }
  return out;
}

// 密な中心線に沿って枕木を等間隔に置く (進行方向に垂直な短い横木)。
// 位置の組を 返す (trackGeom が cache する。描きは drawSleepersSegs)。
function computeSleepers(dense, cell) {
  const last = dense.length - 1;
  if (last < 1) return [];
  let sum = 0;
  for (let i = 1; i <= last; i++) {
    sum += Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]);
  }
  const avg = sum / last;
  const m = Math.max(1, Math.round((cell * 0.34) / avg)); // 枕木の間隔 ≈ 0.34 マス
  const L = cell * 0.26; // 路盤 (幅 0.46 マス) より少し出っ張る
  const segs = [];
  for (let i = 0; i <= last; i += m) {
    const a = dense[Math.max(0, i - 1)];
    const b = dense[Math.min(last, i + 1)];
    const [dx, dy] = norm(b[0] - a[0], b[1] - a[1]);
    segs.push([dense[i][0] + dy * L, dense[i][1] - dx * L, dense[i][0] - dy * L, dense[i][1] + dx * L]);
  }
  return segs;
}
function drawSleepersSegs(segs, cell) {
  if (segs.length === 0) return;
  ctx.strokeStyle = '#8a6f4d';
  ctx.lineWidth = Math.max(2, cell * 0.10);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of segs) {
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
  }
  ctx.stroke();
  // 回 31: 枕木の 木目。枕木の 真ん中を 通る 明るい 細い 線 (木でできた
  // 枕木 らしく)。長さは 枕木より 短い (端が 出ない)。
  ctx.strokeStyle = mixHex('#8a6f4d', '#d9b98c', 0.45);
  ctx.lineWidth = Math.max(1, cell * 0.045);
  ctx.beginPath();
  for (const [x1, y1, x2, y2] of segs) {
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    const hx = (x2 - x1) * 0.28, hy = (y2 - y1) * 0.28;
    ctx.moveTo(mx - hx, my - hy);
    ctx.lineTo(mx + hx, my + hy);
  }
  ctx.stroke();
}

// 密な折れ線を法線方向に d だけずらした並行折れ線 (レール用)。
// 法線は前後の点の方向に垂直 (カーブでも滑らかにつながる)。
function offsetDense(pts, d) {
  const out = [];
  const last = pts.length - 1;
  for (let i = 0; i <= last; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(last, i + 1)];
    const [dx, dy] = norm(b[0] - a[0], b[1] - a[1]);
    out.push([pts[i][0] - dy * d, pts[i][1] + dx * d]);
  }
  return out;
}
function norm(x, y) {
  const len = Math.hypot(x, y) || 1;
  return [x / len, y / len];
}

// 駅 (色ごとに屋根の形・印が異なる小さな建物)
function drawStations(g) {
  // つながった状態 (窓の明かり用): 色の線の 両端が その色の 2 駅か
  const conn = {};
  for (const d of level.dots) {
    let lit = false;
    const path = lines[d.color];
    if (path && path.length >= 2) {
      const a = key(d.a), b = key(d.b);
      const k0 = key(path[0]), k1 = key(path[path.length - 1]);
      lit = (k0 === a && k1 === b) || (k0 === b && k1 === a);
    }
    conn[d.color] = lit;
  }
  for (const d of level.dots) {
    const [x, y] = cellCenter(g, d.a[0], d.a[1]);
    drawStation(x, y, g.cell, d.color, conn[d.color]);
    const [x2, y2] = cellCenter(g, d.b[0], d.b[1]);
    drawStation(x2, y2, g.cell, d.color, conn[d.color]);
  }
}
function drawStation(x, y, cell, color, lit) {
  const p = PALETTE[color % PALETTE.length];
  const b = bounce[color] || 0;
  // 「ぽん」はね: つぶれて 伸びる 減衰振動 (横に広がる → 縦に伸びる → おさまる)。
  // 横と縦を 別々に 動かすので ぷにん とはねになる (回 32: 前の回の 等方スケールより 一段 良く)。
  const w = b > 0 ? Math.sin(b * Math.PI * 2.5) * b : 0;
  const sx = 1 + 0.22 * w, sy = 1 - 0.14 * w;
  const s = cell * 0.62;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(sx, sy);
  // 台座
  ctx.fillStyle = 'rgba(90, 60, 30, 0.18)';
  ctx.beginPath(); ctx.ellipse(0, s * 0.5, s * 0.55, s * 0.18, 0, 0, Math.PI * 2); ctx.fill();
  // 建物本体
  ctx.fillStyle = '#fff6e8';
  ctx.strokeStyle = mixHex(p.color, '#5b4632', 0.3);
  ctx.lineWidth = Math.max(2, s * 0.06);
  roundRect(-s * 0.42, -s * 0.3, s * 0.84, s * 0.72, s * 0.12);
  ctx.fill(); ctx.stroke();
  // 戸 (真ん中の下) と 窓 (左右)。つながった 色の 窓は 温かい 明かりがともる
  ctx.fillStyle = '#7d5f3c';
  ctx.beginPath();
  ctx.moveTo(-s * 0.09, s * 0.42);
  ctx.lineTo(-s * 0.09, s * 0.28);
  ctx.quadraticCurveTo(0, s * 0.18, s * 0.09, s * 0.28);
  ctx.lineTo(s * 0.09, s * 0.42);
  ctx.closePath();
  ctx.fill();
  // 回 39: 窓を 少し 外と下へ (±0.29・0.14 → ±0.30・0.24、半径 0.075 → 0.07)。
  // 大きくなった 印 (s*0.40) と 重ならない 余白を 空けるため (很小的りでも 空く)。
  ctx.fillStyle = lit ? '#ffd98a' : mixHex('#fff6e8', '#5b4632', 0.35);
  for (const wx of [-0.30, 0.30]) {
    ctx.beginPath(); ctx.arc(s * wx, s * 0.24, s * 0.07, 0, Math.PI * 2); ctx.fill();
  }
  // 屋根 (色ごとに形を変える: 16 形。印 (16 形) と合わせて 色だけに頼らず見分けられる)
  ctx.fillStyle = p.color;
  const roof = color % 16;
  ctx.beginPath();
  if (roof === 0) { // 三角破風
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.lineTo(0, -s * 0.72); ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 1) { // 台形 (寄棟)
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.lineTo(-s * 0.28, -s * 0.62); ctx.lineTo(s * 0.28, -s * 0.62); ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 2) { // 丸屋根
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.quadraticCurveTo(0, -s * 0.85, s * 0.5, -s * 0.3);
  } else if (roof === 3) { // 切妻 (二重)
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.lineTo(-s * 0.2, -s * 0.55); ctx.lineTo(0, -s * 0.4); ctx.lineTo(s * 0.2, -s * 0.55); ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 4) { // 尖塔 (高い塔の屋根 + 頂の玉)
    ctx.moveTo(-s * 0.42, -s * 0.3); ctx.lineTo(0, -s * 0.95); ctx.lineTo(s * 0.42, -s * 0.3);
    ctx.closePath();
    ctx.moveTo(s * 0.07, -s * 0.98); ctx.arc(0, -s * 0.98, s * 0.07, 0, Math.PI * 2);
  } else if (roof === 5) { // 平屋根 (うぶし + 縁)
    ctx.moveTo(-s * 0.55, -s * 0.3);
    ctx.lineTo(-s * 0.55, -s * 0.5); ctx.lineTo(-s * 0.45, -s * 0.5);
    ctx.lineTo(-s * 0.45, -s * 0.56); ctx.lineTo(s * 0.45, -s * 0.56);
    ctx.lineTo(s * 0.45, -s * 0.5); ctx.lineTo(s * 0.55, -s * 0.5);
    ctx.lineTo(s * 0.55, -s * 0.3);
  } else if (roof === 6) { // 玉ねぎ穹窿
    ctx.moveTo(-s * 0.45, -s * 0.3);
    ctx.bezierCurveTo(-s * 0.6, -s * 0.62, -s * 0.18, -s * 0.68, 0, -s * 0.9);
    ctx.bezierCurveTo(s * 0.18, -s * 0.68, s * 0.6, -s * 0.62, s * 0.45, -s * 0.3);
  } else if (roof === 7) { // 階段妻
    ctx.moveTo(-s * 0.5, -s * 0.3);
    ctx.lineTo(-s * 0.5, -s * 0.46); ctx.lineTo(-s * 0.32, -s * 0.46);
    ctx.lineTo(-s * 0.32, -s * 0.62); ctx.lineTo(-s * 0.14, -s * 0.62);
    ctx.lineTo(-s * 0.14, -s * 0.78); ctx.lineTo(s * 0.14, -s * 0.78);
    ctx.lineTo(s * 0.14, -s * 0.62); ctx.lineTo(s * 0.32, -s * 0.62);
    ctx.lineTo(s * 0.32, -s * 0.46); ctx.lineTo(s * 0.5, -s * 0.46);
    ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 8) { // 鐘型 (裾が広がる)
    ctx.moveTo(-s * 0.5, -s * 0.3);
    ctx.quadraticCurveTo(-s * 0.35, -s * 0.55, -s * 0.12, -s * 0.62);
    ctx.quadraticCurveTo(0, -s * 0.66, s * 0.12, -s * 0.62);
    ctx.quadraticCurveTo(s * 0.35, -s * 0.55, s * 0.5, -s * 0.3);
  } else if (roof === 9) { // pagoda 様 (反り檐 + 小さな上檐)
    ctx.moveTo(-s * 0.55, -s * 0.3);
    ctx.quadraticCurveTo(-s * 0.3, -s * 0.32, -s * 0.22, -s * 0.48);
    ctx.lineTo(-s * 0.14, -s * 0.48);
    ctx.quadraticCurveTo(-s * 0.1, -s * 0.62, 0, -s * 0.66);
    ctx.quadraticCurveTo(s * 0.1, -s * 0.62, s * 0.14, -s * 0.48);
    ctx.lineTo(s * 0.22, -s * 0.48);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.32, s * 0.55, -s * 0.3);
  } else if (roof === 10) { // 茅葺 (ふくらむ台形)
    ctx.moveTo(-s * 0.52, -s * 0.3);
    ctx.quadraticCurveTo(-s * 0.44, -s * 0.66, 0, -s * 0.7);
    ctx.quadraticCurveTo(s * 0.44, -s * 0.66, s * 0.52, -s * 0.3);
  } else if (roof === 11) { // 六角尖 (平らな頂)
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.lineTo(-s * 0.34, -s * 0.5);
    ctx.lineTo(-s * 0.14, -s * 0.6); ctx.lineTo(s * 0.14, -s * 0.6);
    ctx.lineTo(s * 0.34, -s * 0.5); ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 12) { // 锯牙 (3 本の歯)
    ctx.moveTo(-s * 0.5, -s * 0.3);
    ctx.lineTo(-s * 0.5, -s * 0.55); ctx.lineTo(-s * 0.25, -s * 0.3);
    ctx.lineTo(-s * 0.25, -s * 0.55); ctx.lineTo(0, -s * 0.3);
    ctx.lineTo(0, -s * 0.55); ctx.lineTo(s * 0.25, -s * 0.3);
    ctx.lineTo(s * 0.25, -s * 0.55); ctx.lineTo(s * 0.5, -s * 0.3);
  } else if (roof === 13) { // 穹窿 + 背 (玉付き)
    ctx.moveTo(-s * 0.44, -s * 0.3);
    ctx.quadraticCurveTo(0, -s * 0.78, s * 0.44, -s * 0.3);
    ctx.closePath();
    ctx.moveTo(s * 0.08, -s * 0.72); ctx.arc(0, -s * 0.72, s * 0.08, 0, Math.PI * 2);
  } else if (roof === 14) { // 交差破風 (2 枚の三角)
    ctx.moveTo(-s * 0.5, -s * 0.3); ctx.lineTo(0, -s * 0.62); ctx.lineTo(s * 0.5, -s * 0.3);
    ctx.closePath();
    ctx.moveTo(-s * 0.26, -s * 0.52); ctx.lineTo(0, -s * 0.86); ctx.lineTo(s * 0.26, -s * 0.52);
    ctx.closePath();
  } else { // 茸笠 (下をくう肩)
    ctx.moveTo(-s * 0.52, -s * 0.3);
    ctx.quadraticCurveTo(-s * 0.52, -s * 0.58, -s * 0.2, -s * 0.64);
    ctx.lineTo(s * 0.2, -s * 0.64);
    ctx.quadraticCurveTo(s * 0.52, -s * 0.58, s * 0.52, -s * 0.3);
  }
  ctx.closePath(); ctx.fill();
  // 屋根のふち (濃い色。屋根が 背景に 融けなくて はっきりする)
  ctx.strokeStyle = mixHex(p.color, '#5b4632', 0.4);
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.stroke();
  // 煙突 (つながった時、ここから煙が出る)
  ctx.fillStyle = mixHex(p.color, '#5b4632', 0.45);
  ctx.fillRect(s * 0.16, -s * 0.8, s * 0.15, s * 0.36);
  // 印 (常に 濃い 茶インク。色の弱い人にも 読める コントラスト 11.2:1)。
  // 回 39: 印を 大きくした (s*0.34 → s*0.40)。10×10 の面で マスが 小さい時でも
  // 印の形が 見える。窓 (±0.30・0.24・半径 0.07) と 戸 (上ふち s*0.23) の
  // 手前に 収まる (很小的りでも 重ならない)。
  ctx.fillStyle = MARK_INK;
  drawMark(0, -s * 0.05, s * 0.40, p.mark, MARK_INK);
  ctx.restore();
}
function drawMark(x, y, s, mark, stroke) {
  ctx.save();
  ctx.translate(x, y);
  // 回 39: 線の 最小太さを 2px に (很小的りでも 印の 線が 消えない)
  ctx.lineWidth = Math.max(2, s * 0.16);
  ctx.strokeStyle = stroke;
  ctx.fillStyle = stroke;
  switch (mark) {
    case 'circle': ctx.beginPath(); ctx.arc(0, 0, s * 0.5, 0, Math.PI * 2); ctx.stroke(); break;
    // 回 39: 三角を 少し 細く (±0.5 → ±0.45)。窓との 余白を 空ける。
    case 'triangle': ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(s * 0.45, s * 0.4); ctx.lineTo(-s * 0.45, s * 0.4); ctx.closePath(); ctx.stroke(); break;
    case 'square': ctx.strokeRect(-s * 0.4, -s * 0.4, s * 0.8, s * 0.8); break;
    case 'star': drawStarPath(0, 0, s * 0.55, s * 0.24, 5); ctx.fill(); break;
    case 'diamond': ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.lineTo(s * 0.4, 0); ctx.lineTo(0, s * 0.5); ctx.lineTo(-s * 0.4, 0); ctx.closePath(); ctx.stroke(); break;
    case 'heart': drawHeart(s); ctx.fill(); break;
    case 'ring': ctx.beginPath(); ctx.arc(0, 0, s * 0.42, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill(); break;
    case 'bars': for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * s * 0.3, -s * 0.4); ctx.lineTo(i * s * 0.3, s * 0.4); ctx.stroke(); } break;
    case 'moon': ctx.beginPath(); ctx.arc(0, 0, s * 0.45, 0.25 * Math.PI, 1.75 * Math.PI); ctx.arc(s * 0.18, 0, s * 0.3, 1.75 * Math.PI, 0.25 * Math.PI, true); ctx.fill(); break;
    case 'drop': ctx.beginPath(); ctx.moveTo(0, -s * 0.5); ctx.quadraticCurveTo(s * 0.45, s * 0.1, 0, s * 0.45); ctx.quadraticCurveTo(-s * 0.45, s * 0.1, 0, -s * 0.5); ctx.fill(); break;
    case 'leaf': ctx.beginPath(); ctx.ellipse(0, 0, s * 0.28, s * 0.5, Math.PI / 4, 0, Math.PI * 2); ctx.fill(); break;
    case 'bolt': ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 0.5); ctx.lineTo(-s * 0.25, s * 0.05); ctx.lineTo(0, s * 0.05); ctx.lineTo(-s * 0.1, s * 0.5); ctx.lineTo(s * 0.3, -s * 0.1); ctx.lineTo(0.02 * s, -s * 0.1); ctx.closePath(); ctx.fill(); break;
    case 'flower': for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 - Math.PI / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.3, Math.sin(a) * s * 0.3, s * 0.2, 0, Math.PI * 2); ctx.fill(); } ctx.beginPath(); ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2); ctx.fill(); break;
    case 'clover': for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 - Math.PI / 2; ctx.beginPath(); ctx.arc(Math.cos(a) * s * 0.25, Math.sin(a) * s * 0.25, s * 0.22, 0, Math.PI * 2); ctx.fill(); } break;
    case 'sun': ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.fill(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.38, Math.sin(a) * s * 0.38); ctx.lineTo(Math.cos(a) * s * 0.55, Math.sin(a) * s * 0.55); ctx.stroke(); } break;
    case 'gem': ctx.beginPath(); ctx.moveTo(-s * 0.4, -s * 0.15); ctx.lineTo(-s * 0.2, -s * 0.45); ctx.lineTo(s * 0.2, -s * 0.45); ctx.lineTo(s * 0.4, -s * 0.15); ctx.lineTo(0, s * 0.5); ctx.closePath(); ctx.fill(); break;
    default: ctx.beginPath(); ctx.arc(0, 0, s * 0.4, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}
function drawStarPath(cx, cy, outer, inner, points) {
  ctx.beginPath();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath();
}
function drawHeart(s) {
  ctx.beginPath();
  ctx.moveTo(0, s * 0.35);
  ctx.bezierCurveTo(s * 0.5, -s * 0.05, s * 0.3, -s * 0.5, 0, -s * 0.2);
  ctx.bezierCurveTo(-s * 0.3, -s * 0.5, -s * 0.5, -s * 0.05, 0, s * 0.35);
  ctx.closePath();
}

function drawParticles() {
  for (const p of particles) {
    // 画面の外の物は 描かない (I17: 描かなくてよい所は描かない)
    if (p.delay > 0) continue; // まだ 立ちのぼっていない粒
    if (p.x < -60 || p.x > W + 60 || p.y < -60 || p.y > H + 60) continue;
    if (p.kind === 'smoke') {
      ctx.fillStyle = `rgba(255, 250, 240, ${Math.max(0, p.life) * 0.5})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'dust') {
      // ちり (路盤の砂利と同じ 温かい 茶)。 lifeが 無くなるに つれて 薄くなる。
      ctx.fillStyle = `rgba(${p.rgb[0]}, ${p.rgb[1]}, ${p.rgb[2]}, ${Math.max(0, p.life) * 0.7})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    } else {
      // 紙吹雪: ひらひら — 回りに 回ると 幅が 見えなくなる (ひるがえり)。
      const fw = p.size * (0.45 + 0.55 * Math.abs(Math.cos(p.rot * 1.7)));
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-fw / 2, -p.size * 0.3, fw, p.size * 0.6);
      ctx.restore();
    }
  }
}

// ---- 静的レイヤーの cache (I17 2 周目: 描かなくてよい所は描かない) ----
// 机 (木目・目地・ふくれ)・盤のまわりの町・盤 (芝生・checker・境・ささくれ) は、
// 画面・面・盤の位置・帯の 高さが 変わらない限り まったく 同じ物。毎フレーム
// 作り直すと 12×12 で ささくれ 2n² 本などの 幾何を 毎回 組み直すことになる。
// 1 枚の canvas に 1 回だけ 描いて 覚え、毎フレームは drawImage で 貼る。
// 動く物 (線路・駅・煙・汽車・紙吹雪・クリアの 窓の明かり) は 従来どおり
// 毎フレーム 描く。cache の かぎ (画面・面・盤の位置) が 変わったら 作り直す。
const layers = {};   // { [名前]: { cv, key } }
function ensureLayer(name, key, drawFn) {
  const L = layers[name];
  if (L && L.key === key) return L.cv;
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.round(W * DPR));
  cv.height = Math.max(1, Math.round(H * DPR));
  const lctx = cv.getContext('2d');
  const old = ctx;
  ctx = lctx;
  try {
    if (lctx && lctx.setTransform) lctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    drawFn();
  } finally {
    ctx = old;
  }
  layers[name] = { cv, key };
  return cv;
}
function blitLayer(cv) {
  ctx.drawImage(cv, 0, 0, W, H);
}
function geomKey(g) {
  return `${W}x${H}x${DPR}|${levelIndex}|${g.x},${g.y},${g.cell}|${level.size}`;
}

// ---- メインループ ----
let last = performance.now();
function frame(now) {
  const dt = Math.max(0, Math.min(50, now - last));
  last = now;
  t = now;
  // はねの減衰 (約 400ms かけて 1 → 0。減衰振動の「ぽん」の時間)
  for (const cStr of Object.keys(bounce)) {
    bounce[cStr] = Math.max(0, bounce[cStr] - dt * 0.0025);
  }
  stepParticles(dt);
  if (phase === 'clear') revealStars(now);

  const g = boardGeom();
  // 机は どの画面でも 背景 (I17 2 周目: cache から 貼る)
  blitLayer(ensureLayer('wood', `${W}x${H}x${DPR}|${levelIndex}`, drawWood));
  if (phase === 'play' || phase === 'clear') {
    if (phase === 'clear') {
      drawDecorations(g, now);   // 窓の明かりが 1 軒ずつともる (動的なので 毎フレーム)
    } else {
      blitLayer(ensureLayer('town', geomKey(g), () => drawDecorations(g, t)));
    }
    blitLayer(ensureLayer('board', geomKey(g), () => drawBoard(g)));
    drawTracks(g);
    drawStations(g);
    if (phase === 'clear') drawTrains(g, now);
    drawParticles();
  } else {
    // タイトル・一覧のときは、動く小さな町の模型を背景に
    drawTitleScene(now);
  }
  requestAnimationFrame(frame);
}

// タイトルの動く町の模型 (I14)。すべて now から決定的 (乱数なし):
// 題のまわりを 小さな汽車が 1 周ずつ走る (煙の筋つき)、家の煙突から煙が立ち、
// 花は風にゆれる。明滅させない (ART.md)。
const TITLE_TRAIN_PERIOD = 9000; // 汽車が 1 周する時間 (ms)
function titleLoopGeom() {
  return {
    cx: W * 0.5, cy: H * 0.56,
    rx: Math.min(W * 0.33, 430), ry: Math.min(H * 0.30, 235),
    cell: Math.max(16, Math.min(W, H) * 0.06),
  };
}
function drawTitleLoop(g) {
  // 路盤 (土色の帯)
  ctx.strokeStyle = '#b39877';
  ctx.lineWidth = g.cell * 0.40;
  ctx.beginPath(); ctx.ellipse(g.cx, g.cy, g.rx, g.ry, 0, 0, Math.PI * 2); ctx.stroke();
  // 枕木 (ルールの外側へ垂直に)
  ctx.strokeStyle = '#8a5a33';
  ctx.lineWidth = Math.max(1.5, g.cell * 0.09);
  const N = 44;
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2;
    const px = g.cx + Math.cos(a) * g.rx, py = g.cy + Math.sin(a) * g.ry;
    let nx = Math.cos(a) * g.ry, ny = Math.sin(a) * g.rx;
    const nl = Math.hypot(nx, ny) || 1; nx /= nl; ny /= nl;
    const L = g.cell * 0.26;
    ctx.beginPath();
    ctx.moveTo(px - nx * L, py - ny * L);
    ctx.lineTo(px + nx * L, py + ny * L);
    ctx.stroke();
  }
  // レール 2 本 (内と外。楕円の半軸を少しずつずらした近似)
  const off = g.cell * 0.13;
  ctx.strokeStyle = '#f0e2c8';
  ctx.lineWidth = Math.max(1.2, g.cell * 0.05);
  for (const d of [-off, off]) {
    ctx.beginPath();
    ctx.ellipse(g.cx, g.cy, Math.max(4, g.rx + d), Math.max(4, g.ry + d), 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}
// 回 35 (I14 2 周目): 汽車が 輪の したの 小さい 駅で ゆっくり 止まり、また 出発する。
// 位置は now の 純関数 (乱数なし) なので、headless の 点検でも 止まる 時刻を 確かめられる。
const TITLE_STOP = { pA: 0.66, pB: 0.72, pC: 0.86, pD: 0.92 }; // 減速 → 停車 → 加速 (周期の 割合)
const TITLE_LOSS = (TITLE_STOP.pB - TITLE_STOP.pA) / 2 + (TITLE_STOP.pD - TITLE_STOP.pC) / 2;
const TITLE_Q_STOP = (TITLE_STOP.pA + (TITLE_STOP.pB - TITLE_STOP.pA) / 2) / (1 - TITLE_LOSS);
// 周期の 割合 p → 輪を 進んだ 割合 (0〜1)。停車の 間は 進まない。
function titleProgress(p) {
  const { pA, pB, pC, pD } = TITLE_STOP;
  let F;
  if (p <= pA) F = p;
  else if (p <= pB) { const u = p - pA; F = pA + u - (u * u) / (2 * (pB - pA)); }
  else if (p <= pC) F = pA + (pB - pA) / 2;
  else if (p <= pD) { const u = p - pC; F = pA + (pB - pA) / 2 + (u * u) / (2 * (pD - pC)); }
  else F = pA + (pB - pA) / 2 + (pD - pC) / 2 + (p - pD);
  return F / (1 - TITLE_LOSS);
}
function titleTrainPose(now, g) {
  const p = ((((now % TITLE_TRAIN_PERIOD) + TITLE_TRAIN_PERIOD) % TITLE_TRAIN_PERIOD)) / TITLE_TRAIN_PERIOD;
  // 停車の 真ん中 (p の 中央) が 輪の 下端 (a = π/2) に 来るように ずらす
  const a = (titleProgress(p) - TITLE_Q_STOP) * Math.PI * 2 + Math.PI / 2;
  return { p, a, x: g.cx + Math.cos(a) * g.rx, y: g.cy + Math.sin(a) * g.ry };
}
// 駅の 窓の 明かり: 汽車が 近づいて いる 間 点り、出発すると 消える
function titleStationLit(p) {
  const { pB, pC } = TITLE_STOP;
  const w = 0.06;
  if (p >= pB && p <= pC) return 1;
  if (p > pC && p < pC + w) return 1 - (p - pC) / w;
  if (p > pB - w && p < pB) return (p - (pB - w)) / w;
  return 0;
}
function drawTitleStation(x, y, s, lit) {
  // 小さい 駅: 紙の壁 + 煉瓦色の 切妻 + 看板 (絵だけ) + 窓 (汽車が いる時 明かり)
  ctx.fillStyle = 'rgba(90, 60, 30, 0.15)';
  ctx.beginPath(); ctx.ellipse(x, y + s * 0.42, s * 0.70, s * 0.14, 0, 0, Math.PI * 2); ctx.fill();
  const wallW = s * 1.1, wallH = s * 0.60;
  const wallTop = y + s * 0.36 - wallH;
  ctx.fillStyle = '#f4e6cd';
  ctx.fillRect(x - wallW / 2, wallTop, wallW, wallH);
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x - wallW / 2, wallTop, s * 0.08, wallH);
  ctx.fillRect(x + wallW / 2 - s * 0.08, wallTop, s * 0.08, wallH);
  ctx.fillStyle = lit > 0 ? mixHex('#6b4a2c', '#ffcf6e', lit) : '#6b4a2c';
  ctx.fillRect(x - s * 0.40, wallTop + s * 0.13, s * 0.20, s * 0.20);
  ctx.fillRect(x + s * 0.20, wallTop + s * 0.13, s * 0.20, s * 0.20);
  ctx.fillStyle = '#7a4f2c';
  ctx.fillRect(x - s * 0.10, y + s * 0.36 - s * 0.30, s * 0.20, s * 0.30);
  ctx.fillStyle = '#c05b3c';
  ctx.beginPath();
  ctx.moveTo(x - s * 0.70, wallTop); ctx.lineTo(x, wallTop - s * 0.40); ctx.lineTo(x + s * 0.70, wallTop);
  ctx.closePath(); ctx.fill();
  // 看板: 柱 + 小さな 板 + 赤い 丸 (絵だけ。ART: 看板の字は 絵だけ)
  ctx.fillStyle = '#8a5a33';
  ctx.fillRect(x + s * 0.66, y - s * 0.06, s * 0.07, s * 0.42);
  ctx.fillStyle = '#fff6e8';
  ctx.fillRect(x + s * 0.50, y - s * 0.30, s * 0.40, s * 0.26);
  ctx.fillStyle = '#d94f3d';
  ctx.beginPath(); ctx.arc(x + s * 0.70, y - s * 0.17, s * 0.08, 0, Math.PI * 2); ctx.fill();
}
function drawChimneySmoke(x, y, s, seed, now) {
  // 煙突の上から 3 粒が 上へ 立ちのぼって 消える (now から決定的)
  for (let k = 0; k < 3; k++) {
    const ph = ((now * 0.00022) + seed * 0.37 + k / 3) % 1;
    const px = x + s * 0.30 + Math.sin((ph + seed * 0.21) * Math.PI * 2) * s * 0.08;
    const py = y - s * 0.66 - ph * s * 1.15;
    ctx.fillStyle = `rgba(255, 250, 240, ${(0.30 * (1 - ph)).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(px, py, s * (0.07 + ph * 0.14), 0, Math.PI * 2); ctx.fill();
  }
}
function drawTitleScene(now) {
  // 盤の代わりに、動く小さな町の模型 (木・家・花の群れ + 一周する汽車)
  const g = titleLoopGeom();
  drawTitleLoop(g);

  drawTree(W * 0.08, H * 0.44, 26, 1);
  drawTree(W * 0.92, H * 0.42, 24, 0);
  drawTree(W * 0.14, H * 0.80, 38, 0);
  drawTree(W * 0.86, H * 0.78, 34, 1);
  drawHouse(W * 0.20, H * 0.30, 30, 0, 0);
  drawHouse(W * 0.80, H * 0.32, 26, 0, 1);
  drawHouse(W * 0.33, H * 0.62, 22, 0, 2);
  drawHouse(W * 0.67, H * 0.64, 22, 0, 0);
  drawFlowerCluster(W * 0.50, H * 0.14, 12, 2, Math.sin(now * 0.0011) * 0.05);
  drawFlowerCluster(W * 0.30, H * 0.86, 13, 0, Math.sin(now * 0.0013 + 1.7) * 0.06);
  drawFlowerCluster(W * 0.70, H * 0.87, 13, 1, Math.sin(now * 0.0012 + 3.1) * 0.06);

  // 家の煙突から 煙が 立ちのぼる
  drawChimneySmoke(W * 0.20, H * 0.30, 30, 0, now);
  drawChimneySmoke(W * 0.80, H * 0.32, 26, 1, now);
  drawChimneySmoke(W * 0.33, H * 0.62, 22, 2, now);
  drawChimneySmoke(W * 0.67, H * 0.64, 22, 3, now);

  // 汽車が 輪を 1 周ずつ走る。したの 小さい 駅で ゆっくり 止まり、また 出発する (回 35)
  const pose = titleTrainPose(now, g);
  const lit = titleStationLit(pose.p);
  drawTitleStation(g.cx, g.cy + g.ry + g.cell * 0.95, g.cell * 0.95, lit);

  // 背后の 煙の筋: 過去の 位置から サンプリング (止まる 間は 伸ばせず、その 場で 立つ)
  for (let j = 5; j >= 1; j--) {
    const past = titleTrainPose(now - j * 140, g);
    const px = past.x;
    const py = past.y - g.cell * (0.30 + j * 0.10);
    ctx.fillStyle = `rgba(255, 250, 240, ${(0.26 - j * 0.04).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(px, py, g.cell * (0.09 + j * 0.045), 0, Math.PI * 2); ctx.fill();
  }
  // 止まっている 間、煙突から 煙の 粒が 立ちのぼる
  if (pose.p >= TITLE_STOP.pB - 0.02 && pose.p <= TITLE_STOP.pC + 0.06) {
    for (let k = 0; k < 3; k++) {
      const ph = ((now * 0.00045) + k / 3) % 1;
      const px = pose.x - g.cell * 0.10 + Math.sin((ph + k * 0.31) * Math.PI * 2) * g.cell * 0.06;
      const py = pose.y - g.cell * (0.26 + ph * 0.62);
      ctx.fillStyle = `rgba(255, 250, 240, ${(0.30 * (1 - ph)).toFixed(3)})`;
      ctx.beginPath(); ctx.arc(px, py, g.cell * (0.08 + ph * 0.12), 0, Math.PI * 2); ctx.fill();
    }
  }
  // 汽車は つねに 垂直に (横顔の 模型は 逆さまに ならない)。進行方向的な 方を 前に、
  // 手前 (輪の 下半分) は わずかに 大きく (遠近の 手かり)。
  const ahead = titleTrainPose(now + 8, g);
  const faceLeft = ahead.x < pose.x;
  const depth = 1 + 0.10 * Math.sin(pose.a);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.scale(faceLeft ? -depth : depth, depth);
  drawTrain(0, 0, 0, g.cell, 0);
  ctx.restore();
}

// ---- 点検用の口 ----
window.__game = {
  getState() {
    const g = boardGeom();
    const res = evalLines();
    return {
      phase,
      level: levelIndex,
      levelCount: LEVELS.length,
      size: level.size,
      dots: level.dots.map(d => ({ color: d.color, a: [...d.a], b: [...d.b] })),
      lines: JSON.parse(JSON.stringify(lines)),
      connected: res.connected,
      filled: res.filled,
      cells: level.size * level.size,
      solved: res.solved,
      moves,
      stars: currentStars,
      cleared: LEVELS.map((_, i) => progress[i] || 0),
      board: { x: g.x, y: g.y, cell: g.cell },
    };
  },
  debug: {
    levels() {
      return LEVELS.map(l => ({ id: l.id, size: l.size, dots: l.dots.map(d => ({ color: d.color, a: [...d.a], b: [...d.b] })) }));
    },
    load(i) {
      if (i < 0 || i >= LEVELS.length) return;
      startPlay(i);
    },
    judge(linesArg) {
      return judge(linesArg, level);
    },
  },
};

// 最初にタイトルへ
updateSoundBtn(); // 保存された 消し状態を ラベルに 反映 (宣言の 後なので 安全)
showTitle();
requestAnimationFrame(frame);