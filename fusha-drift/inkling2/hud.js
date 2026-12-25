// HUD の絵と計算 (道具のアイコン・速さの割合・順位の文字・最後の周の判定)
// 純粋な部分は node でテストできる (test/hud.test.js)。

// 速さの棒の上限 (km/h)。最高速は約 137 km/h・加速と帆で約 190 km/h まで伸びる。
export const MAX_SPEED_KMH = 200;

// 速さ (km/h) を 0〜1 の割合にする (棒の長さ用)
export function speedFraction(kmh, maxKmh = MAX_SPEED_KMH) {
  const v = Number(kmh);
  const m = Number(maxKmh);
  if (!Number.isFinite(v) || !Number.isFinite(m) || m <= 0) return 0;
  if (v <= 0) return 0;
  return Math.min(1, v / m);
}

// 順位の文字 (「3位」の形)
export function positionText(position) {
  const n = Math.round(Number(position));
  if (!Number.isFinite(n) || n < 1) return '—位';
  return `${n}位`;
}

// 最後の周かどうか
export function isFinalLap(lap, laps) {
  const l = Math.round(Number(lap));
  const m = Math.round(Number(laps));
  if (!Number.isFinite(l) || !Number.isFinite(m) || m < 1) return false;
  return l >= m;
}

// ---- 道具のアイコン (canvas に描く) ----
// 5 色の組み (風車青 #3E7CB1・果実紅 #C94F4F・干し草金 #E0B23E・谷緑 #5B9A4E・石灰 #CFC8B8) と
// 白・茶色を使う。絵は 64x64 の正方形に描く。

function drawSailIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  // ポール
  ctx.strokeStyle = '#8a6b3a';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(20, 8);
  ctx.lineTo(20, 56);
  ctx.stroke();
  // 膨らんだ帆 (曲線の生地)
  ctx.beginPath();
  ctx.moveTo(24, 10);
  ctx.quadraticCurveTo(48, 18, 50, 46);
  ctx.lineTo(24, 50);
  ctx.closePath();
  ctx.fillStyle = '#f5f0e0';
  ctx.fill();
  ctx.strokeStyle = '#cfc8b8';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 生地の縞
  ctx.strokeStyle = 'rgba(207, 200, 184, 0.6)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(30, 12);
  ctx.quadraticCurveTo(44, 20, 46, 42);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(36, 12);
  ctx.quadraticCurveTo(46, 22, 47, 40);
  ctx.stroke();
  // 下の縁 (金)
  ctx.strokeStyle = '#e0b23e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(24, 50);
  ctx.lineTo(50, 46);
  ctx.stroke();
  ctx.restore();
}

function drawWhirlwindIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  // 金色の輪の塔 (下から上へ小さく)
  const rings = [
    { y: 48, rx: 26 },
    { y: 38, rx: 20 },
    { y: 28, rx: 14 },
    { y: 19, rx: 8 },
  ];
  ctx.strokeStyle = '#e0b23e';
  ctx.lineWidth = 3.5;
  for (const r of rings) {
    ctx.beginPath();
    ctx.ellipse(32, r.y, r.rx, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  // 白い芯
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.lineTo(26, 24);
  ctx.lineTo(38, 24);
  ctx.closePath();
  ctx.fillStyle = '#f5f0e0';
  ctx.fill();
  // 土と葉が巻く点
  const dots = [
    { x: 12, y: 44, c: '#8a6b3a' },
    { x: 50, y: 42, c: '#5b9a4e' },
    { x: 16, y: 30, c: '#e0b23e' },
    { x: 48, y: 28, c: '#6fae4e' },
    { x: 32, y: 54, c: '#8a6b3a' },
  ];
  for (const d of dots) {
    ctx.beginPath();
    ctx.arc(d.x, d.y, 2.2, 0, Math.PI * 2);
    ctx.fillStyle = d.c;
    ctx.fill();
  }
  ctx.restore();
}

function drawCottonIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#d8d4c8';
  ctx.lineWidth = 2;
  const puffs = [
    { x: 22, y: 40, r: 10 },
    { x: 34, y: 30, r: 12 },
    { x: 46, y: 40, r: 9 },
    { x: 28, y: 47, r: 8 },
    { x: 42, y: 47, r: 8 },
  ];
  // 白い柔らかいハロー
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.beginPath();
  ctx.ellipse(33, 38, 26, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const p of puffs) {
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawShieldIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  // 青い輪
  ctx.strokeStyle = '#3e7cb1';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(32, 36, 17, 0, Math.PI * 2);
  ctx.stroke();
  // 金色の光のハロー
  ctx.fillStyle = 'rgba(224, 178, 62, 0.3)';
  ctx.beginPath();
  ctx.arc(32, 15, 11, 0, Math.PI * 2);
  ctx.fill();
  // 金の風見 (上に三角 + 尾)
  ctx.beginPath();
  ctx.moveTo(32, 8);
  ctx.lineTo(24, 22);
  ctx.lineTo(40, 22);
  ctx.closePath();
  ctx.fillStyle = '#e0b23e';
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = '#e0b23e';
  ctx.fillRect(28, 20, 8, 3);
  ctx.restore();
}

function drawHayIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  // 金色の束 (丸みのある箱)
  ctx.beginPath();
  ctx.moveTo(24, 20);
  ctx.lineTo(40, 20);
  ctx.quadraticCurveTo(48, 20, 48, 28);
  ctx.lineTo(48, 38);
  ctx.quadraticCurveTo(48, 46, 40, 46);
  ctx.lineTo(24, 46);
  ctx.quadraticCurveTo(16, 46, 16, 38);
  ctx.lineTo(16, 28);
  ctx.quadraticCurveTo(16, 20, 24, 20);
  ctx.closePath();
  ctx.fillStyle = '#e0b23e';
  ctx.fill();
  ctx.strokeStyle = '#b8860b';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 草の線
  ctx.strokeStyle = 'rgba(160, 120, 40, 0.6)';
  ctx.lineWidth = 1.5;
  for (const y of [24, 27, 36, 39]) {
    ctx.beginPath();
    ctx.moveTo(17, y);
    ctx.quadraticCurveTo(32, y + 2, 47, y);
    ctx.stroke();
  }
  // 上からはみ出す草の棒
  ctx.strokeStyle = '#e8c25a';
  ctx.lineWidth = 2;
  for (const x of [24, 32, 40]) {
    ctx.beginPath();
    ctx.moveTo(x, 20);
    ctx.lineTo(x + (x % 2 === 0 ? 2 : -2), 13);
    ctx.stroke();
  }
  // 茶色の帯
  ctx.fillStyle = '#8a6b3a';
  ctx.fillRect(16, 30, 32, 7);
  ctx.restore();
}

function drawGustIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  // 後ろの輪 (薄い)
  ctx.strokeStyle = 'rgba(191, 227, 255, 0.35)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(32, 32, 10, 0, Math.PI * 2);
  ctx.stroke();
  // 青白い光る輪
  ctx.strokeStyle = '#bfe3ff';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(191, 227, 255, 0.4)';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawEmptyIcon(ctx, size) {
  const s = size / 64;
  ctx.save();
  ctx.scale(s, s);
  ctx.strokeStyle = 'rgba(207, 200, 184, 0.4)';
  ctx.lineWidth = 3;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.arc(32, 32, 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

const ICON_DRAWERS = {
  '追い風の帆': drawSailIcon,
  'つむじ風の種': drawWhirlwindIcon,
  '綿毛の群れ': drawCottonIcon,
  '風見の盾': drawShieldIcon,
  '干し草の壁': drawHayIcon,
  '突風の輪': drawGustIcon,
};

export function hasItemIcon(name) {
  return typeof name === 'string' && name in ICON_DRAWERS;
}

export function itemIconNames() {
  return Object.keys(ICON_DRAWERS);
}

// 道具の名前の絵を canvas に描く (名前が無ければ空の枠)
export function drawItemIcon(canvas, name) {
  if (!canvas || typeof canvas.getContext !== 'function') return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const size = Math.min(canvas.width, canvas.height);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  const draw = ICON_DRAWERS[name];
  if (draw) draw(ctx, size);
  else drawEmptyIcon(ctx, size);
}
