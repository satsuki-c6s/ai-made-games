/* 霧のバス : 車内の鏡と、乗った人。
   夜明け前なので、鏡も 中も 薄暗く 描きます (戸の口の 霧が
   画面で いちばん 明るくなるように)。
   席は 8 つ。来た順に 左から 座り、face の 範囲が 映ります。
   9 人目からは、一番前に 乗った人が 奥へ 行って 見えなく なり、つめて 座ります。
   客が 16 人でも、人どうしが 大きく 重ならず、鏡の 外へ はみ出しません。
   走っている間は、だめな客は alt の動きを 1〜2 度、
   良い客は 小さく 会釈を 1 度。走り始めて 1 秒くらいから 1 人ずつ 順に。 */
'use strict';

var SEATS = 8;

/* 鏡の内部と、座席 8 つの位置 */
function seatLayout(g) {
  var m = Math.max(5, Math.min(g.w, g.h) * 0.011);
  var x = g.w * 0.045, y = g.h * 0.020;
  var w = g.w * 0.91, h = g.mirrorH - g.h * 0.040;
  var sw = (w * 0.94) / SEATS;
  var seats = [];
  for (var i = 0; i < SEATS; i++) {
    var sx = x + w * 0.03 + i * ((w * 0.94 - sw) / (SEATS - 1));
    seats.push({ x: sx, cx: sx + sw / 2, w: sw, y: y + h * 0.30, h: h * 0.60 });
  }
  return { x: x, y: y, w: w, h: h, m: m, seats: seats };
}

/* 鏡の中のしぐさ。gt = 走り始めてからの 秒。
   だめな客 (ok false) は alt の 絵を 1〜2 度 見せる。
   alt が 無ければ、首を ゆっくり かたむけます。
   良い客は 1 度だけ 小さく 会釈します (札の 怪物も、おとなしく 会釈)。 */
function mirrorPose(key, ok, gt, idx) {
  var c = CAST[key], o = idx || 0;
  var out = { alt: false, rot: 0, dy: 0 };
  var e = gt - (1.00 + o * 0.55);
  out.dy = 0.004 * Math.sin(TAU * gt / 3.4 + o * 1.3);

  if (ok) {
    if (e > 0 && e < 0.95) {
      var p = Math.sin(Math.PI * e / 0.95);
      out.dy += 0.030 * p;
      out.rot += DEG(1.4) * p;
    }
    return out;
  }

  var has = !!(c && c.alt);
  var d = 0.36, gap = 0.62;
  for (var k = 0; k < 2; k++) {
    var t0 = e - k * (d + gap);
    if (t0 < 0 || t0 > d) continue;
    var q = Math.sin(Math.PI * t0 / d);
    out.rot += DEG(2.4) * q * (k ? -1 : 1);
    out.dy += 0.010 * q;
    if (has) out.alt = (t0 < d * 0.74);
  }
  if (!has) {
    out.rot += DEG(5.5) * (0.35 + 0.65 * Math.sin(TAU * gt / 3.6 + o * 0.9));
  }
  return out;
}

/* --- 車内の鏡 : 座席と、乗った人 (薄暗い) --- */
function drawMirrorBack(g, L) {
  var gg = ctx.createLinearGradient(0, L.y, 0, L.y + L.h);
  gg.addColorStop(0, '#525f66');
  gg.addColorStop(1, '#333c43');
  ctx.fillStyle = gg; ctx.fillRect(L.x, L.y, L.w, L.h);
  ctx.fillStyle = rgba('#241a10', 0.34);
  ctx.fillRect(L.x, L.y + L.h * 0.88, L.w, L.h * 0.12);
}

/* 奥に つまった人たちの、うすい 形 (9 人目から) */
function drawBackRow(g, L, n) {
  if (n <= 0) return;
  var a = Math.min(0.34, 0.12 + n * 0.055);
  ctx.save();
  ctx.fillStyle = 'rgba(22,26,26,' + a.toFixed(3) + ')';
  for (var i = 0; i < Math.min(n, 6); i++) {
    var cx = L.x + L.w * (0.14 + 0.14 * i);
    var r = L.h * 0.13;
    var cy = L.y + L.h * (0.40 + (i % 2) * 0.06);
    cx = clamp(cx, L.x + r, L.x + L.w - r);
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    rr(ctx, cx - r * 1.25, cy + r * 0.7, r * 2.5, r * 1.5, r * 0.7); ctx.fill();
  }
  ctx.restore();
}

function drawSeatBack(g, L, s) {
  ctx.fillStyle = '#4d5a56';
  rr(ctx, s.x, s.y, s.w, s.h, s.w * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.10)';
  rr(ctx, s.x + s.w * 0.16, s.y + s.h * 0.10, s.w * 0.68, s.h * 0.16, s.w * 0.08);
  ctx.fill();
  ctx.strokeStyle = 'rgba(18,24,22,0.42)';
  ctx.lineWidth = Math.max(1, L.h * 0.008);
  rr(ctx, s.x, s.y, s.w, s.h, s.w * 0.3);
  ctx.stroke();
}

function drawSeatFront(g, L, s) {
  var fy = s.y + s.h * 0.66;
  var fh = s.y + s.h - fy;
  if (fh <= 1) return;
  ctx.fillStyle = '#445049';
  rr(ctx, s.x - s.w * 0.05, fy, s.w * 1.10, fh, s.w * 0.14);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.fillRect(s.x, fy + fh * 0.14, s.w, Math.max(1, fh * 0.14));
  ctx.strokeStyle = 'rgba(16,22,20,0.40)';
  ctx.lineWidth = Math.max(1, L.h * 0.008);
  rr(ctx, s.x - s.w * 0.05, fy, s.w * 1.10, fh, s.w * 0.14);
  ctx.stroke();
}

function drawGlint(cx, topY, W, H, cropB, gl, alpha) {
  if (!gl || alpha <= 0.02 || gl.y > cropB) return;
  var gx = cx - W / 2 + gl.x * W;
  var gy = topY + gl.y * H;
  var r = Math.max(3, gl.r * W);
  var gr = ctx.createRadialGradient(gx, gy, 0, gx, gy, r);
  gr.addColorStop(0, rgba(COL.lamp, (0.80 * alpha).toFixed(3)));
  gr.addColorStop(0.5, rgba(COL.lamp, (0.30 * alpha).toFixed(3)));
  gr.addColorStop(1, rgba(COL.lamp, 0));
  ctx.save();
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(gx, gy, r, 0, TAU); ctx.fill();
  ctx.restore();
}

/* 座っている人 : 頭から face の 範囲までが、だれか見分けられる大きさで映る。
   gi は 何 か所目の客か (0〜23)。札も 体と いっしょに 映ります。
   幅は 隣の席と 重ならない 大きさまで おさえます (客が 16 人でも 同じ)。 */
function drawSeated(g, L, s, gi, i, gt) {
  var gu = guestAt(gi);
  if (!gu) return null;
  var key = gu.id, ok = !!gu.ok;
  var c = CAST[key], rec = IMGS[key];
  if (!c || !rec || !rec.ok) return null;
  var ps = mirrorPose(key, ok, gt, i);
  var id = (ps.alt && c.alt) ? (key + '_alt') : key;
  var recA = IMGS[id];
  if (!recA || !recA.ok) id = key;

  var sp = (L.seats.length > 1) ? (L.seats[1].cx - L.seats[0].cx) : L.w * 0.12;
  var face = c.face || [0.2, 0, 0.8, 0.35];
  var cropB = clamp(Math.max(face[3] + 0.06, 0.30), 0.34, 1);
  var visH = L.h * 0.68;
  var fh = visH / cropB;
  var W = fh * aspectOf(id);
  var maxW = Math.min(sp * 0.94, s.w * 1.75);
  if (W > maxW) { W = maxW; fh = W / aspectOf(id); }
  W = Math.max(8, Math.round(W)); fh = Math.max(8, Math.round(fh));
  var cx = clamp(s.cx, L.x + W * 0.5 + 2, L.x + L.w - W * 0.5 - 2);
  var topY = L.y + L.h * 0.04;

  var buf = buildFigure(id, W, fh, { kind: 'color', reveal: 1 });
  if (!buf) return null;
  paintCrop(buf, cx, topY, W, fh, cropB, 1, ps.rot, ps.dy);

  if (gu.tag) {
    ctx.save();
    ctx.translate(cx, topY + (ps.dy || 0) * fh);
    if (ps.rot) ctx.rotate(ps.rot);
    ctx.translate(0, fh);                 /* 原点を 足もとへ */
    paintTagAt(key, gu.tag, W, fh, 1);
    ctx.restore();
  }
  if (c.glow) {
    drawGlint(cx, topY, W, fh, cropB,
              { x: (c.glow.at ? c.glow.at[0] : 0.5), y: (c.glow.at ? c.glow.at[1] : 0.4),
                r: (c.glow.r || 0.12) * 0.9 }, 0.55);
  }
  return { cx: cx, topY: topY, W: W, H: fh, cropB: cropB };
}

function drawMirror(g) {
  var L = seatLayout(g);
  var m = L.m;
  if (L.h < 12) return;
  var gt = st.rideT || 0;               /* しぐさは 走っている間だけ */

  ctx.fillStyle = tone(COL.wall, -0.62);
  rr(ctx, L.x - m, L.y - m, L.w + m * 2, L.h + m * 2, m * 1.2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,30,16,0.45)';
  ctx.lineWidth = Math.max(1.5, m * 0.25);
  rr(ctx, L.x - m, L.y - m, L.w + m * 2, L.h + m * 2, m * 1.2);
  ctx.stroke();

  ctx.save();
  rr(ctx, L.x, L.y, L.w, L.h, m * 0.6);
  ctx.clip();

  drawMirrorBack(g, L);

  var n = st.onboard.length;
  var hidden = Math.max(0, n - SEATS);         /* 9 人目からは 奥へ */
  var from = hidden;

  var i;
  for (i = 0; i < L.seats.length; i++) drawSeatBack(g, L, L.seats[i]);
  drawBackRow(g, L, hidden);
  for (i = 0; i < SEATS; i++) {
    var idx = from + i;
    if (idx >= n) break;
    drawSeated(g, L, L.seats[i], st.onboard[idx], i, gt);
  }
  for (i = 0; i < L.seats.length; i++) drawSeatFront(g, L, L.seats[i]);

  ctx.fillStyle = 'rgba(255,255,255,0.09)';
  ctx.beginPath();
  ctx.moveTo(L.x + L.w * 0.05, L.y + L.h); ctx.lineTo(L.x + L.w * 0.30, L.y);
  ctx.lineTo(L.x + L.w * 0.40, L.y); ctx.lineTo(L.x + L.w * 0.15, L.y + L.h);
  ctx.closePath(); ctx.fill();

  var sh2 = ctx.createLinearGradient(0, L.y, 0, L.y + L.h * 0.3);
  sh2.addColorStop(0, 'rgba(20,16,8,0.28)');
  sh2.addColorStop(1, 'rgba(20,16,8,0)');
  ctx.fillStyle = sh2; ctx.fillRect(L.x, L.y, L.w, L.h * 0.3);
  ctx.restore();
}
