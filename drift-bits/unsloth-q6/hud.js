// hud.js — HUD の描画 (小さな地図と速さの針)。canvas 2d だけで動くので
// node のテストでも ctx をスタブしてそのまま呼べる。
// 色は ART の 5 色 (山吹 #E9A63B / 苔緑 #6B8F4E / 川青 #4E8FA6 / 赤土 #B0603F / 墨 #3A3F44)
// と、その半透明の地の上に乗る読みやすい文字色。

// --- 小さな地図 ---
// pts: コースの線 (mmPts と同じ [x, y] の配列・閉輪)
// karts: { idx, color, isPlayer } の配列 (idx はコース標本への目次)
export function drawMinimap(ctx, size, pts, karts) {
  ctx.clearRect(0, 0, size, size);
  if (!pts || pts.length < 2) return;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // コースの線: 墨の縁取り + 明るい路面 (道に見えるように 2 本)
  ctx.beginPath();
  for (let i = 0; i < pts.length; i++) {
    if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
    else ctx.lineTo(pts[i][0], pts[i][1]);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(58,63,68,0.85)';
  ctx.lineWidth = 7;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,240,228,0.92)';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  // スタート/ゴールの目印 (山吹の点・墨の縁)
  const [sx, sy] = pts[0];
  ctx.fillStyle = '#E9A63B';
  ctx.beginPath();
  ctx.arc(sx, sy, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(58,63,68,0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // 8 台の点 (自分は大きく・白縁・最後に描いて手前へ)
  const drawDot = (k) => {
    const p = pts[k.idx % pts.length];
    if (!p) return;
    ctx.fillStyle = '#' + k.color.toString(16).padStart(6, '0');
    ctx.beginPath();
    ctx.arc(p[0], p[1], k.isPlayer ? 5.5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(58,63,68,0.6)';
    ctx.lineWidth = k.isPlayer ? 2 : 1;
    ctx.stroke();
  };
  for (const k of karts) if (!k.isPlayer) drawDot(k);
  const me = karts.find((k) => k.isPlayer);
  if (me) drawDot(me);
}

// --- 速さの針 ---
// 下を欠いた 270° の弧。0 → GAUGE_MAX_KMH まで、20 km/h ごとの目盛り。
// 90 km/h 以上は赤土のレッドゾーン。針は山吹、軸は墨。
export const GAUGE_MAX_KMH = 120;

export function drawSpeedGauge(ctx, w, h, kmh) {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  // 270° の弧の端は cy + r×0.707 まで下がる。h の内側に収める。
  const cy = h - 40;
  const r = 48;
  const a0 = Math.PI * 0.75; // 左下から
  const a1 = Math.PI * 2.25; // 右下へ 270° 回って (下は欠ける)
  ctx.lineCap = 'round';
  // 弧の地 (うすい暖かい白)
  ctx.strokeStyle = 'rgba(255,251,240,0.38)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0, a1);
  ctx.stroke();
  // レッドゾーン (90 km/h 以上・赤土)
  ctx.strokeStyle = 'rgba(176,96,63,0.92)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, a0 + (a1 - a0) * 0.75, a1);
  ctx.stroke();
  // 目盛り (20 km/h ごとの短い筋)
  ctx.strokeStyle = 'rgba(255,251,240,0.85)';
  ctx.lineWidth = 2.5;
  for (let v = 0; v <= GAUGE_MAX_KMH; v += 20) {
    const a = a0 + (a1 - a0) * (v / GAUGE_MAX_KMH);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * (r - 8), cy + Math.sin(a) * (r - 8));
    ctx.lineTo(cx + Math.cos(a) * (r - 15), cy + Math.sin(a) * (r - 15));
    ctx.stroke();
  }
  // 針 (山吹)。軸から少し後ろへも延ばして針らしく。
  const f = Math.max(0, Math.min(1, kmh / GAUGE_MAX_KMH));
  const a = a0 + (a1 - a0) * f;
  ctx.strokeStyle = '#E9A63B';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(a) * 8, cy - Math.sin(a) * 8);
  ctx.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
  ctx.stroke();
  // 軸 (墨 + 山吹の玉)
  ctx.fillStyle = '#3A3F44';
  ctx.beginPath();
  ctx.arc(cx, cy, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E9A63B';
  ctx.beginPath();
  ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fill();
}