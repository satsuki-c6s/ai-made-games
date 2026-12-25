// タイトル画面の題字の飾り (ART「ロゴ・字の飾りは草・花・木・布から自分で考える」)。
// 純 canvas 2d (three 依存なし・node でテストできる)。タイトル表示時に 1 回だけ描く。
// 飾り: つるのガーランド (門の枠と同じ発想) + 花 (当たり青/外れ赤) + 綿毛の玉 3 つ
//       + 布の垂れ幕 (4 周目: ART「布」の語彙。白い字をのせる板)。
// 字: 丸みのある太い字・白い字・2 重の濃いふち・字ごとの傾きと弾み。

export const TITLE_TEXT = 'わたげ大行進';

const INK = '#12233c';    // 濃いふち (門の字と同じ)
const BLUE = '#3f7fe0';   // 内ふち = 当たり青
const VINE = '#4f7d33';   // つる
const LEAF = '#6f9e46';   // 葉
const PETAL_A = '#3f7fe0';
const PETAL_B = '#d94f4f';
const CORE = '#ffe97a';   // 花の中心・種の黄
const CREAM = '#f7f4ea';  // 綿毛の白

// 2 次ベジェの値 (a 始点・b 制御点・c 終点・t 進行)
function quad(a, b, c, t) {
  const u = 1 - t;
  return u * u * a + 2 * u * t * b + t * t * c;
}

// 布の垂れ幕 (4 周目): 字の背后的なやわらかい空色のリボン。
// 折り返しの端 (旗のように切りくぼませた濃い布) + ふっくらした幕 + 白いステッチ。
// 白い字と青い内ふちがどの 3D の背景でもはみ出さない板にする。
function banner(g, W, H) {
  const cy = H * 0.58;
  const bw = W * 0.84;
  const bh = 196;
  const x0 = W / 2 - bw / 2;
  const x1 = W / 2 + bw / 2;
  const y0 = cy - bh / 2;
  g.lineJoin = 'round';
  // 折り返しの端 (幕のうしろ・濃い布)
  g.fillStyle = '#86aed8';
  g.strokeStyle = INK;
  g.lineWidth = 5;
  for (const dir of [-1, 1]) {
    const ex = dir < 0 ? x0 : x1;
    g.beginPath();
    g.moveTo(ex + dir * 6, y0 + 34);
    g.lineTo(ex + dir * 62, y0 + 20);
    g.lineTo(ex + dir * 42, cy + 4);
    g.lineTo(ex + dir * 62, y0 + bh - 6);
    g.lineTo(ex + dir * 6, y0 + bh - 20);
    g.closePath();
    g.fill();
    g.stroke();
  }
  // 幕 (上ふちが上へ・下ふちが下へのふっくらした布)
  const grad = g.createLinearGradient(0, y0, 0, y0 + bh);
  grad.addColorStop(0, '#e6f2ff');
  grad.addColorStop(1, '#a9cdf2');
  g.fillStyle = grad;
  g.strokeStyle = INK;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(x0, y0 + 12);
  g.quadraticCurveTo(W / 2, y0 - 12, x1, y0 + 12);
  g.lineTo(x1, y0 + bh - 12);
  g.quadraticCurveTo(W / 2, y0 + bh + 12, x0, y0 + bh - 12);
  g.closePath();
  g.fill();
  g.stroke();
  // 布のステッチ (内側の細い白い線)
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(x0 + 14, y0 + 24);
  g.quadraticCurveTo(W / 2, y0 + 2, x1 - 14, y0 + 24);
  g.lineTo(x1 - 14, y0 + bh - 24);
  g.quadraticCurveTo(W / 2, y0 + bh - 2, x0 + 14, y0 + bh - 24);
  g.closePath();
  g.stroke();
}

// つるにまとわりつく葉 (門の枠の葉と同じかたち)
function leaf(g, x, y, ang, len, color) {
  g.save();
  g.translate(x, y);
  g.rotate(ang);
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(len * 0.5, 0, len * 0.5, len * 0.2, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = VINE;
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

// 花びら 5 枚 + 黄の中心 (門の花と同じかたち)
function flower(g, x, y, r, petal) {
  g.save();
  g.translate(x, y);
  for (let k = 0; k < 5; k++) {
    const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
    g.save();
    g.rotate(a);
    g.fillStyle = petal;
    g.beginPath();
    g.ellipse(0, -r * 0.72, r * 0.34, r * 0.62, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.5;
    g.stroke();
    g.restore();
  }
  g.fillStyle = CORE;
  g.beginPath();
  g.arc(0, 0, r * 0.34, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2.5;
  g.stroke();
  g.restore();
}

// 綿毛の玉: 中心から放射する細い丝と先の粒 (兵の帽子と同じ発想)
function seed(g, x, y, r, tilt) {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  // 先の粒のしたに薄い濃いふち (白い光の中に消えないように)
  for (let pass = 0; pass < 2; pass++) {
    g.strokeStyle = pass === 0 ? 'rgba(18,35,60,0.30)' : 'rgba(255,255,255,0.95)';
    g.lineWidth = pass === 0 ? 4.5 : 2.2;
    g.beginPath();
    for (let k = 0; k < 12; k++) {
      const a = (k / 12) * Math.PI * 2;
      g.moveTo(0, 0);
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
  }
  g.fillStyle = CREAM;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    g.beginPath();
    g.arc(Math.cos(a) * r, Math.sin(a) * r, r * 0.1, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#e6dfc8';
  g.beginPath();
  g.arc(0, 0, r * 0.16, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 2;
  g.stroke();
  g.restore();
}

export function drawTitleLogo(canvas) {
  const g = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  g.clearRect(0, 0, W, H);

  // 1) 字の背后的なやわらかい白い光 (どの 3D の背景でも読めるように)
  const glow = g.createRadialGradient(W / 2, H * 0.58, 40, W / 2, H * 0.58, W * 0.46);
  glow.addColorStop(0, 'rgba(255,255,255,0.60)');
  glow.addColorStop(0.7, 'rgba(255,255,255,0.26)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, W, H);

  // 1.5) 布の垂れ幕 (字の背后的な板・4 周目)
  banner(g, W, H);

  // 2) つるのガーランド (字の上の arch) + 葉 + 花
  const x0 = 100, x1 = W - 100, cx = W / 2, cy = 140, ccy = 16;
  g.strokeStyle = VINE;
  g.lineWidth = 9;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x0, cy);
  g.quadraticCurveTo(cx, ccy, x1, cy);
  g.stroke();
  for (let i = 1; i < 10; i++) {
    const t = i / 10;
    const lx = quad(x0, cx, x1, t);
    const ly = quad(cy, ccy, cy, t);
    const side = i % 2 ? 1 : -1;
    leaf(g, lx, ly + side * 4, side * (0.7 + (i % 3) * 0.2), 30, i % 3 ? LEAF : VINE);
  }
  // 花: つるの両端 + 上のかたわら 2 輪 (青と赤を混ぜる)
  flower(g, x0, cy, 26, PETAL_A);
  flower(g, x1, cy, 26, PETAL_B);
  flower(g, quad(x0, cx, x1, 0.3), quad(cy, ccy, cy, 0.3) - 6, 20, PETAL_B);
  flower(g, quad(x0, cx, x1, 0.7), quad(cy, ccy, cy, 0.7) - 6, 20, PETAL_A);

  // 3) 綿毛の玉 3 つ (字の左右下と上)
  seed(g, 150, H - 90, 40, 0.4);
  seed(g, W - 150, H - 100, 36, -0.3);
  seed(g, W / 2, 66, 26, 0.9);

  // 4) 題字: 丸みのある太い字・白い字・2 重の濃いふち・字ごとの傾きと弾み
  const font = 'bold 150px "Hiragino Maru Gothic ProN", "Yu Gothic UI", "Noto Sans JP", sans-serif';
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const chars = Array.from(TITLE_TEXT);
  const widths = chars.map((c) => g.measureText(c).width);
  const gap = 12;
  let total = gap * (chars.length - 1);
  for (const w of widths) total += w;
  let x = W / 2 - total / 2;
  chars.forEach((c, i) => {
    const px = x + widths[i] / 2;
    x += widths[i] + gap;
    const rot = Math.sin(i * 1.7 + 0.6) * 0.07;
    const y = H * 0.58 + Math.sin(i * 1.15) * 12;
    g.save();
    g.translate(px, y);
    g.rotate(rot);
    // 影と外ふち
    g.shadowColor = 'rgba(40,70,110,0.5)';
    g.shadowBlur = 14;
    g.shadowOffsetY = 8;
    g.strokeStyle = INK;
    g.lineWidth = 30;
    g.strokeText(c, 0, 0);
    g.shadowColor = 'transparent';
    g.shadowBlur = 0;
    g.shadowOffsetY = 0;
    // 内ふち (青) と白い字
    g.strokeStyle = BLUE;
    g.lineWidth = 14;
    g.strokeText(c, 0, 0);
    g.fillStyle = '#ffffff';
    g.fillText(c, 0, 0);
    g.restore();
  });
}