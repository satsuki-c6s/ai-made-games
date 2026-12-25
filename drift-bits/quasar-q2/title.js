// title.js - タイトル画面の字とコースの選び方 (I16)
// 純粋関数だけにしてある (DOM の game 本体に依存しない・node のテストから読める)。
// 色は NOTES.md の 5 色組み (朱赤・空青・麦金・草緑・岩灰 とその明度変化) のみ。

// ---- コースの選び方 (3 本) ----
// 1 本目が既定で選べる。2・3 本目は造作物 (次の回) なので「造りかけ」の札が出る。
export const COURSE_META = [
  { name: '風車谷', sub: '坂と川と果樹園。 Race の舞台そのもの。', playable: true },
  { name: '果樹園の丘', sub: '果樹園の丘を登るくねった道。', playable: false },
  { name: '風車の並ぶ尾根', sub: '大きな風車の間を抜ける高い尾根の道。登り下りで跳ねる。', playable: true },
];

// 選び方の守り: 造作物 (playable=false) は選べない (今の所そのまま戻る)。
export function selectCourseIndex(current, next, meta) {
  const i = Math.max(0, Math.min(meta.length - 1, next | 0));
  return meta[i] && meta[i].playable ? i : current;
}

// ---- 2・3 本目の小さな形の点 (造作物の予告の形・x/z 平面の閉じた輪) ----
// 果樹園の丘: 3 つの膨らみ (丘) の丸い輪。
// 川沿いの崖: 細長い S 字の輪 (川に沿って走った形)。
function blob(n, fn) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    pts.push(fn(a));
  }
  return pts;
}
export const MINI_POINTS = [
  null, // 0: 風車谷は world.course.samples を使う (main.js が渡す)
  blob(48, (a) => ({ x: Math.cos(a) * (1 + 0.22 * Math.cos(3 * a)), z: Math.sin(a) * (1 + 0.22 * Math.cos(3 * a)) })),
  blob(48, (a) => ({ x: Math.cos(a) * 1.35, z: Math.sin(a) * 0.72 + 0.34 * Math.sin(2 * a) })),
];

// ---- 題字 (canvas で作る字・影と縁取り) ----
// 1 段目「風車谷」(96px)・2 段目「ドリフト杯」(62px)。
// 影 (暗い岩灰のずらし) → 縁取り (暗い岩灰の太い線) → 塗り (麦金→薄麦金のグラデーション)
// の順で重ねる。下に朱赤の短い帯を引く (旗の差し色)。
export function drawTitleLogo(ctx, w, h) {
  if (!ctx) return;
  ctx.clearRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const font = (px) => `900 ${px}px system-ui, "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif`;
  const cx = w / 2;
  const y1 = h * 0.46, y2 = h * 0.82;

  // 朱赤の帯 (2 段目の下に・丸い端)
  ctx.fillStyle = '#D95B43';
  const bandW = w * 0.52, bandH = Math.max(6, h * 0.035);
  roundRect(ctx, cx - bandW / 2, y2 + h * 0.06, bandW, bandH, bandH / 2);
  ctx.fill();

  for (const [text, px, y] of [['風車谷', Math.round(h * 0.46), y1], ['ドリフト杯', Math.round(h * 0.30), y2]]) {
    ctx.font = font(px);
    // 影: 暗い岩灰を右下へずらして重ねる
    ctx.fillStyle = 'rgba(46, 42, 38, 0.85)';
    ctx.fillText(text, cx + px * 0.045, y + px * 0.055);
    // 縁取り: 暗い岩灰の太い線
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#55514c';
    ctx.lineWidth = px * 0.16;
    ctx.strokeText(text, cx, y);
    // 塗り: 麦金 → 薄麦金のグラデーション
    const grad = ctx.createLinearGradient(0, y - px, 0, y + px * 0.2);
    grad.addColorStop(0, '#F4DE9A');
    grad.addColorStop(0.55, '#E8C15A');
    grad.addColorStop(1, '#D95B43');
    ctx.fillStyle = grad;
    ctx.fillText(text, cx, y);
  }
}

// ---- コースの小さな形 (カードの予備の絵) ----
// 点列 (x/z) を箱に収めて閉じた輪として描く: 暗い下書きの線 + 岩灰明の主線 + 門の麦金の点。
export function drawCourseMini(ctx, w, h, pts) {
  if (!ctx || !pts || pts.length < 3) return;
  ctx.clearRect(0, 0, w, h);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const p of pts) {
    if (!Number.isFinite(p.x) || !Number.isFinite(p.z)) return;
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.z < minZ) minZ = p.z;
    if (p.z > maxZ) maxZ = p.z;
  }
  const pad = Math.max(6, Math.min(w, h) * 0.12);
  const sx = (w - pad * 2) / Math.max(1e-6, maxX - minX);
  const sz = (h - pad * 2) / Math.max(1e-6, maxZ - minZ);
  const s = Math.min(sx, sz);
  const ox = w / 2 - ((minX + maxX) / 2) * s;
  const oz = h / 2 - ((minZ + maxZ) / 2) * s;
  const X = (p) => ox + p.x * s;
  const Z = (p) => oz + p.z * s;

  // 閉じた滑らかな輪 (中点を通る 2 次曲線) を 2 回なでる (下書き → 主線)
  const n = pts.length;
  const trace = () => {
    ctx.beginPath();
    ctx.moveTo((X(pts[0]) + X(pts[n - 1])) / 2, (Z(pts[0]) + Z(pts[n - 1])) / 2);
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      ctx.quadraticCurveTo(X(a), Z(a), (X(a) + X(b)) / 2, (Z(a) + Z(b)) / 2);
    }
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // 暗い下書き
  ctx.strokeStyle = 'rgba(46, 42, 38, 0.75)';
  ctx.lineWidth = 7;
  trace();
  ctx.stroke();
  // 主線: 岩灰明
  ctx.strokeStyle = '#9B968F';
  ctx.lineWidth = 3.5;
  trace();
  ctx.stroke();
  // 門の印: スタートの所 (点 0) に麦金の点
  ctx.fillStyle = '#E8C15A';
  ctx.beginPath();
  ctx.arc(X(pts[0]), Z(pts[0]), 4, 0, Math.PI * 2);
  ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}