// core.js - ひだまり線路の「頭」。判定と色のパレットだけを持つ (画面は触らない)。
// クリア判定は judge() 一箇所にまとめ、画面の線も debug.judge もここを通す。

// 色と印 (色の弱い人にも分かるよう、色ごとに印の形も変える)
// 回 19: 16 色すべて 明るく (L* 44〜89・C* 39〜90)、となりどうしでも
// 見分けやすい CIEDE2000 ≥ 11 に整えた (前の版は 最接近 8.0 だった)。
// 回 39 (2 周目): さらに 明るく (L* 50〜90) 鮮やかに (C* 55〜107)、
// 全 120 組の 最小 CIEDE2000 を 11.0 → 18.5 に上げた (道具: tools/palette-opt39.mjs)。
// 面の色が 8〜16 色まで 増えたので、接頭辞すべての 下界になる 全体最小を
// 重視した。並び順は「先頭 k 色の 最小距離 が最大」になる 最遠点順
// (面の色が 0..k-1 で使われるので、色の少ない面でも はっきり分かれる)。
// 接頭辞ごとの 最小: k≤7 は 20.3・k=16 も 18.5 (回 19 は k≤7 で 23.3・k=16 で 11.0)。
export const PALETTE = [
  { color: '#b281df', mark: 'circle' },   // 紫
  { color: '#9cb70d', mark: 'triangle' }, // 黄緑
  { color: '#cb5004', mark: 'square' },   // 朱
  { color: '#4afdd2', mark: 'star' },     // 水色
  { color: '#2b9af7', mark: 'diamond' },  // 空色
  { color: '#eb0c43', mark: 'heart' },    // 紅
  { color: '#fd7bae', mark: 'ring' },     // 桃
  { color: '#9b6f0c', mark: 'bars' },     // 琥珀
  { color: '#f79331', mark: 'moon' },     // 橙
  { color: '#06b178', mark: 'drop' },     // エメラルド
  { color: '#fc836e', mark: 'leaf' },     // サーモン
  { color: '#d528a6', mark: 'bolt' },     // マゼンタ
  { color: '#eec129', mark: 'flower' },   // 黄
  { color: '#668016', mark: 'clover' },   // 苔
  { color: '#69fb25', mark: 'sun' },      // 若草
  { color: '#4e69f8', mark: 'gem' },      // 藍
];

// 駅の印の インク (本体 #fff6e8 との コントラスト 11.2:1)。
// 色ごとの 薄色でなく 常に 濃い 茶インク: 色の弱い人の人也読める。
export const MARK_INK = '#463322';

export function key(p) { return p[0] + ',' + p[1]; }

// 比較に使える マスの key (不正な形なら null)。
// judge() は 外の口 (debug.judge) なので、どんな入力でも 投げない。
// 回 44: path[0] や 最後のマスが null だと key() が 投げていた のを 塞いだ
// (回 24 は lines 全体の 堅牢化だけで、path の 中の がら物は 未処理だった)。
function safeKey(p) {
  return (Array.isArray(p) && p.length === 2 &&
    Number.isInteger(p[0]) && Number.isInteger(p[1])) ? key(p) : null;
}

// 線の色 (駅の色を薄く混ぜる)
export function lineColor(colorIndex) {
  const base = PALETTE[colorIndex % PALETTE.length].color;
  return mixHex(base, '#fff6e8', 0.45);
}
export function lineDark(colorIndex) {
  const base = PALETTE[colorIndex % PALETTE.length].color;
  return mixHex(base, '#5b4632', 0.35);
}

function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHex(r, g, b) {
  const c = (v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return '#' + c(r) + c(g) + c(b);
}
export function mixHex(a, b, t) {
  const [r1, g1, b1] = hexToRgb(a);
  const [r2, g2, b2] = hexToRgb(b);
  return rgbToHex(r1 + (r2 - r1) * t, g1 + (g2 - g1) * t, b1 + (b2 - b1) * t);
}

// クリア判定。lines は getState と同じ形 { [color]: [[row,col],...] }。
// 返り物 { ok, connected, filled, solved }。画面は変えない。
export function judge(lines, level) {
  const size = level.size;
  const stationAt = {}; // "r,c" -> color
  for (const d of level.dots) {
    stationAt[key(d.a)] = d.color;
    stationAt[key(d.b)] = d.color;
  }
  const owner = {}; // "r,c" -> 線を引いた色
  const filledSet = new Set();
  for (const k in stationAt) filledSet.add(k); // 駅のあるマスはうまった

  let ok = true;
  let connected = 0;

  // 不正な lines (null・配列・文字列など) は「線なし」として扱う。
  // debug.judge は外の口なので、投げずに solved=false を返す (回 24)。
  const src = (lines && typeof lines === 'object' && !Array.isArray(lines)) ? lines : {};

  for (const colorStr of Object.keys(src)) {
    const color = Number(colorStr);
    const path = src[colorStr];
    if (!Array.isArray(path)) { ok = false; continue; } // 不正な形は 無効
    if (path.length === 0) continue;

    // 始点は自分の色の駅でなければならない (不正な形は 駅でない として ok=false)
    const startK = safeKey(path[0]);
    if (startK === null || stationAt[startK] !== color) ok = false;

    const seen = new Set();
    for (let i = 0; i < path.length; i++) {
      const p = path[i];
      if (!Array.isArray(p) || p.length !== 2) { ok = false; continue; }
      const r = p[0], c = p[1];
      // 座標は 整数でなければならない (盤にのらない物は filled にも 入めない)
      if (!Number.isInteger(r) || !Number.isInteger(c)) { ok = false; continue; }
      if (r < 0 || c < 0 || r >= size || c >= size) { ok = false; continue; }
      const k = key(p);
      if (seen.has(k)) ok = false; // 同じマスをたどる
      seen.add(k);
      if (i > 0) {
        // 前の マスが 不正な形 (null など) なら 投げず ok=false (回 44)
        const q = safeKey(path[i - 1]);
        if (q === null || Math.abs(path[i - 1][0] - r) + Math.abs(path[i - 1][1] - c) !== 1) ok = false; // となりでない
      }
      // ほかの色の线与り・駅の上は通らない
      if (owner[k] !== undefined && owner[k] !== color) ok = false;
      owner[k] = color;
      if (stationAt[k] !== undefined && stationAt[k] !== color) ok = false;
      // 自分の駅の真ん中を通過 (始点と終点以外) は変
      if (stationAt[k] === color && i !== 0 && i !== path.length - 1) ok = false;
      filledSet.add(k);
    }

    // つながり: 両端が自分の色の 2 つの駅 (端が 不正な形なら つながらない)
    const endK = safeKey(path[path.length - 1]);
    if (startK !== null && endK !== null &&
        stationAt[startK] === color && stationAt[endK] === color && startK !== endK) {
      connected++;
    }
  }

  const filled = filledSet.size;
  const cells = size * size;
  const solved = ok && connected === level.dots.length && filled === cells;
  return { ok, connected, filled, solved };
}