// logo.js - タイトルの題ロゴ (回 19)。
// 題「かぞえ丸と五つの塔」を canvas に描く。純 canvas 2D
// (three も DOM の出来事も 外部の画像も 使わない)。
//
// 形の決まり (自分で考えた):
//   1 行目: 「かぞえ」+ かぞえ丸の顔 (「丸」の代わりに) + 「と」
//   2 行目: 「五つの塔」を 土地ごとの色で、少し かがって はねかせて
//   したに: 五つの土地の色 の 小さな塔が 5 本 (五つの塔の しるし)

const OUTLINE = '#3a2413';
const CREAM = '#fff6e0';
// 土地ごとの色 (ART「土地ごとの色」: 草原緑・砂・きのこ深緑・雪山青・雲の桃)
const LAND = ['#5aa860', '#d8b060', '#3f7a4f', '#7a9cc0', '#e8927c'];

function fontOf(px) {
  return `900 ${px}px "Hiragino Maru Gothic ProN", "BIZ UDMaru", "Yu Gothic UI", "Noto Sans JP", sans-serif`;
}

// 大きく丸い字 + 濃い縁取り (ART「文字」そのままの画法)。
// halo: クリーム色の やわらかい 外側 縁取り (ステッカー の ように)。
// 塔の 暗い 色 の うしろでも 字が 読めるように (回 52)。
function drawWord(g, text, x, y, px, fill, halo) {
  g.font = fontOf(px);
  g.textAlign = 'left';
  g.textBaseline = 'alphabetic';
  g.lineJoin = 'round';
  g.miterLimit = 2;
  if (halo) {
    g.lineWidth = px * 0.34;
    g.strokeStyle = 'rgba(255, 246, 224, 0.92)';
    g.strokeText(text, x, y);
  }
  g.lineWidth = px * 0.17;
  g.strokeStyle = OUTLINE;
  g.strokeText(text, x, y);
  g.fillStyle = fill;
  g.fillText(text, x, y);
}

// 小さな きらっと (4 つの 角の 星)。ロゴの まわりの きらきら用 (回 52)。
function drawSpark(g, cx, cy, r, color) {
  g.beginPath();
  g.moveTo(cx, cy - r);
  g.quadraticCurveTo(cx + r * 0.22, cy - r * 0.22, cx + r, cy);
  g.quadraticCurveTo(cx + r * 0.22, cy + r * 0.22, cx, cy + r);
  g.quadraticCurveTo(cx - r * 0.22, cy + r * 0.22, cx - r, cy);
  g.quadraticCurveTo(cx - r * 0.22, cy - r * 0.22, cx, cy - r);
  g.closePath();
  g.fillStyle = color;
  g.fill();
}

// かぞえ丸の顔 (「かぞえ丸」の「丸」の代わり)。クリーム色の丸い顔・大きな目・にっこり。
function drawKazoeface(g, cx, cy, r) {
  g.lineJoin = 'round';
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fillStyle = '#ffe3a6';
  g.fill();
  g.lineWidth = r * 0.16;
  g.strokeStyle = OUTLINE;
  g.stroke();
  // 大きな目
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.arc(cx + sx * r * 0.38, cy - r * 0.12, r * 0.26, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.lineWidth = r * 0.07;
    g.strokeStyle = OUTLINE;
    g.stroke();
    g.beginPath();
    g.arc(cx + sx * r * 0.38, cy - r * 0.10, r * 0.12, 0, Math.PI * 2);
    g.fillStyle = '#2a2320';
    g.fill();
  }
  // にっこり
  g.beginPath();
  g.arc(cx, cy + r * 0.20, r * 0.34, Math.PI * 0.15, Math.PI * 0.85);
  g.lineWidth = r * 0.12;
  g.lineCap = 'round';
  g.strokeStyle = '#7a4a30';
  g.stroke();
}

function roundRectPath(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// 小さな塔 (しるし用)。まるい台の本体 + 三角の屋根 + 先旗 (I18 3周目)。
function drawMiniTower(g, cx, baseY, w, h, color) {
  g.lineJoin = 'round';
  roundRectPath(g, cx - w / 2, baseY - h, w, h, w * 0.18);
  g.fillStyle = color;
  g.fill();
  g.lineWidth = w * 0.12;
  g.strokeStyle = OUTLINE;
  g.stroke();
  g.beginPath();
  g.moveTo(cx - w * 0.72, baseY - h + 2);
  g.lineTo(cx, baseY - h - w * 0.75);
  g.lineTo(cx + w * 0.72, baseY - h + 2);
  g.closePath();
  g.fillStyle = color;
  g.fill();
  g.stroke();
  // I18 3周目: 屋根の 先から 小さな 旗 (クリーム色の 三角 + 濃い 竿)。
  // 「塔に のぼる しるし」を 5 本 すべてに 付ける (中央だけ 違うのは 変なので 付けない)。
  const topY = baseY - h - w * 0.75;
  g.beginPath();
  g.moveTo(cx, topY);
  g.lineTo(cx, topY - w * 0.62);
  g.lineWidth = w * 0.1;
  g.strokeStyle = OUTLINE;
  g.stroke();
  g.beginPath();
  g.moveTo(cx, topY - w * 0.62);
  g.lineTo(cx + w * 0.62, topY - w * 0.44);
  g.lineTo(cx, topY - w * 0.26);
  g.closePath();
  g.fillStyle = CREAM;
  g.fill();
  g.lineWidth = w * 0.08;
  g.stroke();
}

// canvas (width/height は index.html の <canvas> の属性) に ロゴを描く。
export function drawTitleLogo(canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  g.clearRect(0, 0, W, H);

  // ロゴの うしろの やわらかい 光 (回 52)。塔の 暗い 色が 背后に ある時でも
  // 題が 浮いて 読めるように。空より 白く 飛ばないよう alphaは 抑えめ。
  const rg = g.createRadialGradient(W / 2, H * 0.46, H * 0.08, W / 2, H * 0.46, H * 0.66);
  rg.addColorStop(0, 'rgba(255, 246, 224, 0.42)');
  rg.addColorStop(0.7, 'rgba(255, 246, 224, 0.18)');
  rg.addColorStop(1, 'rgba(255, 246, 224, 0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);

  // --- 1 行目: かぞえ (丸 = 顔) と ---
  const s1 = 148;
  g.font = fontOf(s1);
  const pre = 'かぞえ', to = 'と';
  const wPre = g.measureText(pre).width;
  const wTo = g.measureText(to).width;
  const faceR = s1 * 0.44;
  const gap = s1 * 0.10;
  const total1 = wPre + gap + faceR * 2 + gap + wTo;
  let x = (W - total1) / 2;
  const y1 = H * 0.38;
  drawWord(g, pre, x, y1, s1, CREAM);
  x += wPre + gap;
  drawKazoeface(g, x + faceR, y1 - faceR * 0.82, faceR);
  x += faceR * 2 + gap;
  drawWord(g, to, x, y1, s1 * 0.78, CREAM);

  // --- 2 行目: 五つの塔 (土地ごとの色・かがって はねかせて) ---
  const s2 = 158;
  g.font = fontOf(s2);
  const chars = ['五', 'つ', 'の', '塔'];
  const fills = [LAND[0], LAND[1], LAND[2], LAND[4]];
  const rots = [-0.055, 0.045, -0.04, 0.06];
  const dys = [4, -6, 2, -2];
  const ws = chars.map((c) => g.measureText(c).width);
  const gap2 = s2 * 0.18;
  const total2 = ws.reduce((a, b) => a + b, 0) + gap2 * (chars.length - 1);
  let x2 = (W - total2) / 2;
  const y2 = H * 0.72;
  chars.forEach((c, i) => {
    g.save();
    g.translate(x2 + ws[i] / 2, y2 + dys[i]);
    g.rotate(rots[i]);
    drawWord(g, c, -ws[i] / 2, 0, s2, fills[i], true);
    g.restore();
    x2 += ws[i] + gap2;
  });

  // ロゴの まわりの きらっと (回 52)。土地ごとの色と 合わせて 5 つ。
  const sparks = [
    [W * 0.10, H * 0.20, 26, LAND[0]],
    [W * 0.90, H * 0.16, 22, LAND[4]],
    [W * 0.06, H * 0.62, 18, LAND[1]],
    [W * 0.94, H * 0.58, 24, LAND[3]],
    [W * 0.50, H * 0.06, 18, '#ffd76a'],
  ];
  for (const [sx, sy, sr, sc] of sparks) drawSpark(g, sx, sy, sr, sc);

  // --- したに: 五つの土地の色 の 小さな塔が 5 本 ---
  const hs = [0.62, 0.8, 1.0, 0.8, 0.62];
  const tw = 44, tg = 26, baseY = H - 18;
  const totalT = 5 * tw + 4 * tg;
  let tx = (W - totalT) / 2 + tw / 2;
  for (let i = 0; i < 5; i++) {
    drawMiniTower(g, tx, baseY, tw, 64 * hs[i], LAND[i]);
    tx += tw + tg;
  }
}