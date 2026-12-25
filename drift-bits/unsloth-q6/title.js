// title.js — タイトル画面の描画 (回 17)
// 題字「風車谷ドリフト杯」(canvas の字・影と縁取り・小さな風車) と
// コース選びの小さな形 (道の輪郭) を canvas 2d だけで描く。
// three も DOM も読まない (document.createElement('canvas') だけ) ので node でテストできる。

const TEXT = '風車谷ドリフト杯';
const FONT = "'Hiragino Kaku Gothic ProN', 'Yu Gothic', 'Noto Sans JP', sans-serif";

// 風車の羽 (题字の上の小さな風車。帽子の風車と同じ柄)
function drawPinwheel(ctx, x, y, s, angle) {
  ctx.save();
  ctx.translate(x, y);
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.rotate(angle);
  for (let k = 0; k < 4; k++) {
    ctx.save();
    ctx.rotate((k * Math.PI) / 2);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-s * 0.2, -s * 0.95);
    ctx.lineTo(s * 0.2, -s * 0.95);
    ctx.closePath();
    ctx.fillStyle = k % 2 ? '#F2C063' : '#E9A63B'; // 山吹の明度変調
    ctx.fill();
    ctx.strokeStyle = '#3A3F44'; // 墨の縁取り
    ctx.lineWidth = s * 0.09;
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  // 軸 (墨の玉)
  ctx.beginPath();
  ctx.arc(0, 0, s * 0.16, 0, Math.PI * 2);
  ctx.fillStyle = '#3A3F44';
  ctx.fill();
  ctx.restore();
}

// 題字: 影 → 墨の縁取り → 山吹から赤土へのグラデーション。一文字ずつ少し弾ませる。
export function drawTitleLogo(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);

  // --- 上の小さな風車 ---
  drawPinwheel(ctx, W / 2, H * 0.22, H * 0.16, 0.45);

  // --- 字の大きさ (幅に合わせる) ---
  let size = Math.floor(H * 0.52);
  const font = (s) => `900 ${s}px ${FONT}`;
  ctx.font = font(size);
  let w = ctx.measureText(TEXT).width;
  const maxW = W - 90;
  if (w > maxW) {
    size = Math.max(24, Math.floor((size * maxW) / w));
    ctx.font = font(size);
    w = ctx.measureText(TEXT).width;
  }
  const baseY = H - Math.floor(H * 0.1);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.lineJoin = 'round';
  ctx.miterLimit = 2;

  // 一文字ごとの位置と、 slight な弾み (上下と傾き)
  const chars = [];
  let cx = (W - w) / 2;
  for (let i = 0; i < TEXT.length; i++) {
    const cw = ctx.measureText(TEXT[i]).width;
    chars.push({ ch: TEXT[i], x: cx, dy: Math.sin(i * 1.9 + 0.6) * size * 0.05, rot: Math.sin(i * 2.7) * 0.03 });
    cx += cw;
  }

  // 1) 影 (墨・右下へずらす)
  ctx.fillStyle = 'rgba(58,63,68,0.5)';
  for (const c of chars) {
    ctx.save();
    ctx.translate(c.x + size * 0.045, baseY + c.dy + size * 0.06);
    ctx.rotate(c.rot);
    ctx.fillText(c.ch, 0, 0);
    ctx.restore();
  }
  // 2) 縁取り (墨・太い)
  ctx.strokeStyle = '#3A3F44';
  ctx.lineWidth = Math.max(5, size * 0.09);
  for (const c of chars) {
    ctx.save();
    ctx.translate(c.x, baseY + c.dy);
    ctx.rotate(c.rot);
    ctx.strokeText(c.ch, 0, 0);
    ctx.restore();
  }
  // 3) 塗り (山吹の明 → 山吹 → 赤土の縦グラデーション。字のローカル座標で選ぶ)
  const grad = ctx.createLinearGradient(0, -size * 0.95, 0, size * 0.15);
  grad.addColorStop(0, '#f6cd7d'); // 山吹の明るい変調
  grad.addColorStop(0.55, '#E9A63B'); // 山吹
  grad.addColorStop(1, '#B0603F'); // 赤土
  ctx.fillStyle = grad;
  for (const c of chars) {
    ctx.save();
    ctx.translate(c.x, baseY + c.dy);
    ctx.rotate(c.rot);
    ctx.fillText(c.ch, 0, 0);
    ctx.restore();
  }
}

// コースの小さな形: 道の輪郭 (墨の縁取り + 暖かい白の路面 + スタートの山吹の点)
export function drawCourseThumb(canvas, pts) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const [x, z] of pts) {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  const pad = Math.round(Math.min(W, H) * 0.14);
  const s = Math.min((W - pad * 2) / (maxX - minX), (H - pad * 2) / (maxZ - minZ));
  const ox = (W - (maxX - minX) * s) / 2 - minX * s;
  const oz = (H - (maxZ - minZ) * s) / 2 - minZ * s;
  const px = (x) => ox + x * s;
  const pz = (z) => oz + z * s;

  ctx.beginPath();
  pts.forEach(([x, z], i) => {
    const X = px(x), Z = pz(z);
    if (i === 0) ctx.moveTo(X, Z); else ctx.lineTo(X, Z);
  });
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(58,63,68,0.9)'; // 墨の縁取り
  ctx.lineWidth = Math.max(8, W * 0.035);
  ctx.stroke();
  ctx.strokeStyle = '#e8e4cf'; // 暖かい白の路面
  ctx.lineWidth = Math.max(4, W * 0.017);
  ctx.stroke();

  // スタート地点 (山吹の点・墨の縁)
  const [sx, sz] = pts[0];
  ctx.beginPath();
  ctx.arc(px(sx), pz(sz), Math.max(6, W * 0.022), 0, Math.PI * 2);
  ctx.fillStyle = '#E9A63B';
  ctx.fill();
  ctx.strokeStyle = '#3A3F44';
  ctx.lineWidth = Math.max(2.5, W * 0.009);
  ctx.stroke();
}