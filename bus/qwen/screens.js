/* 霧のバス : 始めの画面・終わりの画面。
   始めの画面は、夜明け前の山道を 明かりを付けた バスが 霧の 中から 走ってくる絵と、
   決まり (BUS.rules) を 書いた 紙の 3 枚。客の 絵と 名前は 出しません。
   終わりは 町の 朝日 (colors.morning) か、霧の 中に 止まった バスと 客です。
   札は、町で 並ぶ 人にも 付けます。
   並ぶ人は、客が 16 人でも 大きく 重ならず、画面の 外へ はみ出しません。
   始めと終わりの 紙の 文は 言葉の 切れ目で 行きを 分け、
   注記と 押す の 案内は 画面の 高さの 3.2% 以上の 字で 出します。 */
'use strict';

/* ============================================================
   バスの 絵 (図形) と、山道を走る 絵
   ============================================================ */
function busShape(cx, groundY, H, o) {
  o = o || {};
  var W = H * 1.40;
  var top = groundY - H;
  var lamps = (o.lamps == null) ? 1 : o.lamps;
  var q, k;

  ctx.save();

  /* 地面の影 */
  ctx.fillStyle = 'rgba(120,112,92,0.22)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY + H * 0.015, W * 0.54, Math.max(2, H * 0.055), 0, 0, TAU);
  ctx.fill();

  /* 霧に にじむ ライトの光 */
  if (lamps > 0.02) {
    for (q = -1; q <= 1; q += 2) {
      var lx = cx + q * W * 0.32, ly = groundY - H * 0.30;
      var R = H * (0.50 + 0.40 * lamps);
      var lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, R);
      lg.addColorStop(0, rgba(COL.morning, 0.36 * lamps));
      lg.addColorStop(0.5, rgba(COL.morning, 0.12 * lamps));
      lg.addColorStop(1, rgba(COL.morning, 0));
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.arc(lx, ly, R, 0, TAU); ctx.fill();
    }
  }

  /* タイヤ */
  ctx.fillStyle = 'rgba(86,78,66,0.82)';
  rr(ctx, cx - W * 0.51, groundY - H * 0.10, W * 0.11, H * 0.10, H * 0.02); ctx.fill();
  rr(ctx, cx + W * 0.40, groundY - H * 0.10, W * 0.11, H * 0.10, H * 0.02); ctx.fill();

  /* 車体 */
  var bg = ctx.createLinearGradient(0, top, 0, groundY);
  bg.addColorStop(0, tone(COL.wall, 0.34));
  bg.addColorStop(0.52, tone(COL.wall, 0.12));
  bg.addColorStop(1, tone(COL.wall, -0.16));
  ctx.fillStyle = bg;
  rr(ctx, cx - W / 2, top + H * 0.05, W, H * 0.95, H * 0.10); ctx.fill();

  /* 屋根 */
  ctx.fillStyle = tone(COL.wall, -0.08);
  rr(ctx, cx - W * 0.47, top, W * 0.94, H * 0.09, H * 0.045); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.32)';
  ctx.fillRect(cx - W * 0.44, top + H * 0.016, W * 0.88, Math.max(1, H * 0.016));

  /* 行先板 */
  ctx.fillStyle = 'rgba(72,62,46,0.78)';
  rr(ctx, cx - W * 0.19, top + H * 0.105, W * 0.38, H * 0.105, H * 0.028); ctx.fill();
  ctx.fillStyle = rgba(COL.morning, 0.85);
  rr(ctx, cx - W * 0.15, top + H * 0.128, W * 0.30, H * 0.058, H * 0.018); ctx.fill();

  /* フロントガラス */
  var wy = top + H * 0.25, wh = H * 0.34;
  var wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
  wg.addColorStop(0, '#e9f1f1');
  wg.addColorStop(1, '#c9d6d7');
  ctx.fillStyle = wg;
  rr(ctx, cx - W * 0.41, wy, W * 0.82, wh, H * 0.05); ctx.fill();
  ctx.save();
  rr(ctx, cx - W * 0.41, wy, W * 0.82, wh, H * 0.05); ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.42)';
  ctx.beginPath();
  ctx.moveTo(cx - W * 0.30, wy + wh); ctx.lineTo(cx - W * 0.05, wy);
  ctx.lineTo(cx + W * 0.08, wy); ctx.lineTo(cx - W * 0.17, wy + wh);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(120,100,62,0.38)';
  ctx.lineWidth = Math.max(1, H * 0.012);
  rr(ctx, cx - W * 0.41, wy, W * 0.82, wh, H * 0.05); ctx.stroke();

  /* ドア (右) */
  ctx.strokeStyle = 'rgba(120,100,62,0.32)';
  ctx.lineWidth = Math.max(1, H * 0.010);
  ctx.beginPath();
  ctx.moveTo(cx + W * 0.33, wy + wh + H * 0.03);
  ctx.lineTo(cx + W * 0.33, groundY - H * 0.10);
  ctx.stroke();

  /* ライト */
  for (q = -1; q <= 1; q += 2) {
    ctx.fillStyle = rgba(COL.morning, 0.55 + 0.40 * lamps);
    ctx.beginPath();
    ctx.ellipse(cx + q * W * 0.32, groundY - H * 0.30, W * 0.055, H * 0.045, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(150,120,60,0.40)';
    ctx.lineWidth = Math.max(1, H * 0.010);
    ctx.stroke();
  }

  /* バンパー と 黄色い帯 */
  ctx.fillStyle = tone(COL.floor, -0.06);
  rr(ctx, cx - W * 0.46, groundY - H * 0.17, W * 0.92, H * 0.13, H * 0.03); ctx.fill();
  ctx.fillStyle = rgba(COL.rail, 0.92);
  ctx.fillRect(cx - W * 0.44, groundY - H * 0.130, W * 0.88, Math.max(2, H * 0.030));

  /* ミラー */
  ctx.strokeStyle = 'rgba(110,92,60,0.45)';
  ctx.lineWidth = Math.max(1.4, H * 0.014);
  for (q = -1; q <= 1; q += 2) {
    ctx.beginPath();
    ctx.moveTo(cx + q * W * 0.46, wy + wh * 0.12);
    ctx.lineTo(cx + q * W * 0.57, wy - H * 0.015);
    ctx.stroke();
    ctx.fillStyle = 'rgba(206,216,214,0.88)';
    rr(ctx, cx + q * W * 0.57 - W * 0.03, wy - H * 0.060, W * 0.06, H * 0.080, H * 0.012);
    ctx.fill();
  }

  ctx.restore();
}

function roadShape(g, hz, botY, cx, off) {
  var topHalf = Math.max(3, g.w * 0.026);
  var botHalf = Math.max(24, g.w * 0.46);
  var rg = ctx.createLinearGradient(0, hz, 0, botY);
  rg.addColorStop(0, 'rgba(158,166,160,0.28)');
  rg.addColorStop(1, 'rgba(126,134,129,0.56)');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(cx - topHalf, hz);
  ctx.lineTo(cx + topHalf, hz);
  ctx.lineTo(cx + botHalf, botY);
  ctx.lineTo(cx - botHalf, botY);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = 'rgba(255,250,235,0.50)';
  for (var k = 0; k < 7; k++) {
    var t0 = (k / 7 + off) % 1;
    var t1 = t0 + 0.034;
    if (t1 > 1) continue;
    var e0 = t0 * t0, e1 = t1 * t1;
    var y0 = hz + (botY - hz) * e0;
    var y1 = hz + (botY - hz) * e1;
    var w0 = Math.max(0.8, topHalf * 0.30 + (botHalf - topHalf) * e0 * 0.06);
    var w1 = Math.max(1.2, topHalf * 0.30 + (botHalf - topHalf) * e1 * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx - w0, y0);
    ctx.lineTo(cx + w0, y0);
    ctx.lineTo(cx + w1, y1);
    ctx.lineTo(cx - w1, y1);
    ctx.closePath();
    ctx.fill();
  }
}

function roadsideTrees(g, hz, botY, off) {
  var cx = g.w * 0.5;
  for (var k = 0; k < 12; k++) {
    var t = ((k / 12) + off) % 1;
    var e = t * t;
    var y = hz + (botY - hz) * e;
    var spread = g.w * (0.08 + 0.52 * e) + Math.sin(k * 3.1) * g.w * 0.012;
    var th = (botY - hz) * (0.06 + 0.44 * e);
    for (var s = -1; s <= 1; s += 2) {
      var x = cx + s * spread;
      ctx.fillStyle = (s < 0) ? 'rgba(108,124,108,0.40)' : 'rgba(100,117,102,0.44)';
      ctx.beginPath();
      ctx.moveTo(x, y - th);
      ctx.lineTo(x + th * 0.26, y);
      ctx.lineTo(x - th * 0.26, y);
      ctx.closePath();
      ctx.fill();
    }
  }
}

/* 朝の霧の山道。off は 秒。 */
function drawDriveScene(g, now, topY, botY, off, sunK) {
  var H = Math.max(20, botY - topY);
  var hz = topY + H * 0.40;
  var cx = g.w * 0.5;

  var sky = ctx.createLinearGradient(0, topY, 0, botY);
  sky.addColorStop(0, mixHex(COL.fogTop, COL.morning, 0.10 * sunK));
  sky.addColorStop(0.62, COL.fogTop);
  sky.addColorStop(1, mixHex(COL.fogBottom, '#dee5e1', 0.35));
  ctx.fillStyle = sky;
  ctx.fillRect(0, topY, g.w, H);

  if (sunK > 0.02) {
    var sx = g.w * 0.70, sy = topY + H * 0.14;
    var R = Math.max(g.w, H) * 0.45;
    var sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, R);
    sg.addColorStop(0, rgba(COL.morning, 0.30 * sunK));
    sg.addColorStop(0.5, rgba(COL.morning, 0.10 * sunK));
    sg.addColorStop(1, rgba(COL.morning, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(0, topY, g.w, H);
  }

  hillBand(0, topY, g.w, H, off * 0.05, 0.28, 0.085, 0.030, 0.85, 2.10, rgba('#aab8b2', 0.30));
  hillBand(0, topY, g.w, H, off * 0.10, 0.36, 0.060, 0.026, 1.45, 3.20, rgba('#93a49e', 0.28));

  var gr = ctx.createLinearGradient(0, hz, 0, botY);
  gr.addColorStop(0, mixHex(COL.fogBottom, '#c4ccc7', 0.55));
  gr.addColorStop(1, mixHex(COL.fogBottom, '#aab3ae', 0.75));
  ctx.fillStyle = gr;
  ctx.fillRect(0, hz, g.w, botY - hz);

  roadShape(g, hz, botY, cx, (off * 0.17) % 1);
  roadsideTrees(g, hz, botY, (off * 0.085) % 1);

  fogInRect(FOG_A, 0, topY, g.w, H, now * 3.5, 0.40, 0.05, 0.55);
  fogInRect(FOG_B, 0, topY, g.w, H, now * 6.5, 0.26, 0.36, 0.55);

  return { hz: hz, cx: cx };
}

/* 絵を 1 枚、そのまま 小さく描く。tag が あれば 札も 付けます。 */
function picFigure(key, cx, groundY, h, alpha, rot, tag) {
  var rec = IMGS[key];
  if (!rec || !rec.ok || h < 5) return;
  var hh = h, ww = hh * aspectOf(key);
  var a = (alpha == null) ? 1 : alpha;

  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(120,112,92,0.20)';
  ctx.beginPath();
  ctx.ellipse(cx, groundY, ww * 0.46, Math.max(2, hh * 0.035), 0, 0, TAU);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, groundY);
  if (rot) { ctx.translate(0, -hh * 0.45); ctx.rotate(rot); ctx.translate(0, hh * 0.45); }
  ctx.globalAlpha = a;
  ctx.drawImage(rec.img, -ww / 2, -hh, ww, hh);
  if (tag) paintTagAt(key, tag, ww, hh, a);
  ctx.restore();
}

/* ============================================================
   始めの画面 : 走ってくるバスと、決まりの 紙 3 枚
   (客の 絵や名前は 出しません)
   ============================================================ */
/* 張り紙の 1 枚。文は 言葉の 切れ目で だけ 行を 分けます。 */
function drawPaper(g, box, text, fs, rot) {
  var lines = wrapWords(text, box.w * 0.90, fs, '700');
  var lh = fs * 1.34;
  var r = Math.max(4, fs * 0.22);
  ctx.save();
  ctx.translate(box.x + box.w / 2, box.y + box.h / 2);
  if (rot) ctx.rotate(rot);

  ctx.fillStyle = 'rgba(70,58,38,0.16)';
  rr(ctx, -box.w / 2 + fs * 0.08, -box.h / 2 + fs * 0.16, box.w, box.h, r);
  ctx.fill();

  ctx.fillStyle = 'rgba(255,253,246,0.94)';
  rr(ctx, -box.w / 2, -box.h / 2, box.w, box.h, r);
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,140,100,0.42)';
  ctx.lineWidth = Math.max(1.2, fs * 0.06);
  rr(ctx, -box.w / 2, -box.h / 2, box.w, box.h, r);
  ctx.stroke();

  /* はりの Tape */
  ctx.fillStyle = 'rgba(216,198,152,0.72)';
  rr(ctx, -box.w * 0.11, -box.h / 2 - fs * 0.20, box.w * 0.22, fs * 0.44, fs * 0.10);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
  ctx.fillStyle = '#4a4038';
  var y0 = -lh * (lines.length - 1) / 2;
  for (var i = 0; i < lines.length; i++) ctx.fillText(lines[i], 0, y0 + lh * i);
  ctx.restore();
}

/* はっきりに 読める「押す」の 案内。
   字は 画面の 高さの 3.2% 以上で、客の絵と 重ならない所に 置きます。 */
function drawPress(g, cx, cy, text, ink) {
  var fs = fitFont(text, g.w * 0.86, Math.max(13, g.h * 0.034), '600');
  var pw = ctx.measureText(text).width + fs * 1.30;
  var ph = fs * 1.80;
  ctx.save();
  ctx.fillStyle = 'rgba(255,253,246,0.88)';
  rr(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph * 0.40); ctx.fill();
  ctx.strokeStyle = 'rgba(150,130,95,0.42)';
  ctx.lineWidth = Math.max(1.2, fs * 0.06);
  rr(ctx, cx - pw / 2, cy - ph / 2, pw, ph, ph * 0.40); ctx.stroke();
  ctx.fillStyle = ink || '#3a3227';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '600 ' + Math.round(fs) + 'px ' + FONT;
  ctx.fillText(text, cx, cy + fs * 0.04);
  ctx.restore();
}

function drawTitle(g, now) {
  var i;
  var wide = (g.w / Math.max(1, g.h)) >= 1.12;
  var rw = Math.min(g.w * 0.95, Math.max(1200, g.h * 1.70));
  var rx = (g.w - rw) / 2;
  var bottom = g.h * 0.795;
  var ph = g.h * (wide ? 0.30 : 0.40);
  var py = bottom - ph;
  var sceneBot = Math.max(90, py - g.h * 0.012);

  var sc = drawDriveScene(g, now, 0, sceneBot + 6, now, 0.42);

  /* 走ってくる バス */
  var busH = clamp((sceneBot - sc.hz) * 0.62, 30, 250);
  var sway = Math.sin(now * 2.1) * busH * 0.005;
  var bb = Math.sin(now * 6.2) * busH * 0.007;
  busShape(g.w * 0.5 + sway, sceneBot + bb, busH, { lamps: 0.95 });

  /* 手前の 霧 */
  fogInRect(FOG_A, 0, sceneBot * 0.52, g.w, sceneBot * 0.48, now * 8, 0.26, 0.28, 0.72);

  /* 題 */
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var tf = Math.min(g.w * 0.15, sceneBot * 0.32, 88);
  tf = fitFont('霧のバス', g.w * 0.84, tf, '700');
  ctx.fillStyle = 'rgba(255,253,247,0.55)';
  ctx.fillText('霧のバス', g.w / 2 + tf * 0.04, sceneBot * 0.36 + tf * 0.04);
  ctx.fillStyle = '#4a4038';
  ctx.fillText('霧のバス', g.w / 2, sceneBot * 0.36);

  /* 決まりの 紙 3 枚。言葉の 切れ目で 行きを 分け、字は なるべく 大きく */
  var rules = BUS.rules || ['', '', ''];
  var gap = Math.max(5, g.w * 0.014);
  var boxes = [];
  if (wide) {
    var cw = (rw - gap * 2) / 3;
    for (i = 0; i < 3; i++) boxes.push({ x: rx + i * (cw + gap), y: py, w: cw, h: ph });
  } else {
    var chh = (ph - gap * 2) / 3;
    for (i = 0; i < 3; i++) boxes.push({ x: rx, y: py + i * (chh + gap), w: rw, h: chh });
  }

  var fs = Math.max(g.h * 0.038, 13), fmin = Math.max(g.h * 0.024, 11);
  for (var k = 0; k < 12; k++) {
    var fits = true, i2, j2, ls, lw2, ml;
    for (i2 = 0; i2 < 3; i2++) {
      ls = wrapWords(rules[i2] || '', boxes[i2].w * 0.90, fs, '700');
      lw2 = 0;
      for (j2 = 0; j2 < ls.length; j2++) lw2 = Math.max(lw2, ctx.measureText(ls[j2]).width);
      ml = Math.max(1, Math.floor((boxes[i2].h - fs * 0.46) / (fs * 1.34)));
      if (lw2 > boxes[i2].w * 0.90 || ls.length > ml) { fits = false; break; }
    }
    if (fits || fs <= fmin) break;
    fs = Math.max(fmin, fs * 0.94);
  }
  for (i = 0; i < 3; i++) drawPaper(g, boxes[i], rules[i] || '', fs, DEG((i - 1) * 1.1));

  /* 札の 注記 (字は 画面の 高さの 3.2% 以上。言葉の 切れ目で 行を 分けます) */
  var nf = Math.max(13, g.h * 0.033), nmax = g.w * 0.92, nw = 0;
  var note = wrapWords(BUS.rulesNote || '', nmax, nf, '500');
  for (i = 0; i < note.length; i++) nw = Math.max(nw, ctx.measureText(note[i]).width);
  if (nw > nmax && nw > 0) {
    nf = Math.max(11, Math.floor(nf * nmax / nw));
    note = wrapWords(BUS.rulesNote || '', nmax, nf, '500');
  }
  ctx.font = '500 ' + Math.round(nf) + 'px ' + FONT;
  ctx.fillStyle = '#5b5348';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (i = 0; i < note.length; i++) {
    ctx.fillText(note[i], g.w / 2, bottom + nf * 0.90 + nf * 1.32 * i);
  }

  /* 押すと はじまる (3.2% 以上。紙と 重ならない 一番した) */
  drawPress(g, g.w / 2, g.h * 0.955,
            (allReady() && tripCount() > 0) ? '押すと はじまる' : 'よみこんでいます…', '#4a4038');

  vignette(g);
}

/* ============================================================
   終わりの画面 : 町で、霧が 晴れる
   ============================================================ */
/* onboard / left / putOff は 何 か所目の客か (0〜23)。id と 札に 直します。 */
function endRoster() {
  var out = [], i, gu;
  for (i = 0; i < st.onboard.length; i++) {
    gu = guestAt(st.onboard[i]);
    if (gu) out.push({ key: gu.id, tag: gu.tag || null });
  }
  return out;
}
/* 置いていった 良い客だけ (降りてもらった良い客も 含む) */
function waitRoster() {
  var out = [], i, gu;
  for (i = 0; i < st.left.length; i++) {
    gu = guestAt(st.left[i]);
    if (gu && gu.ok) out.push({ key: gu.id, tag: gu.tag || null });
  }
  if (st.putOff != null) {
    gu = guestAt(st.putOff);
    if (gu && gu.ok) out.push({ key: gu.id, tag: gu.tag || null });
  }
  return out;
}

/* 端の 小さな 停留所と、そこで 待っている 人 (lim の 左に 収めます) */
function drawWaiting(g, list, groundY, lim) {
  var i, n = Math.min(list.length, 4);
  lim = lim || g.w * 0.30;
  var px = Math.max(g.w * 0.012, 5);
  var fh = Math.max(g.h * 0.055, Math.min(g.h * 0.125, g.w * 0.135, (lim - px) / 3.4));
  var pw = Math.min(Math.max(g.w * 0.062, fh * 1.30), (lim - px) * 0.66);
  var ph = pw * 0.32;
  var py = groundY - fh * 1.45 - ph;

  ctx.fillStyle = 'rgba(150,124,86,0.55)';
  ctx.fillRect(px + pw * 0.46, py + ph, Math.max(3, pw * 0.05), Math.max(2, groundY - (py + ph)));

  ctx.fillStyle = 'rgba(248,240,220,0.95)';
  rr(ctx, px, py, pw, ph, ph * 0.18); ctx.fill();
  ctx.strokeStyle = 'rgba(160,132,84,0.75)';
  ctx.lineWidth = Math.max(1.5, pw * 0.012);
  rr(ctx, px, py, pw, ph, ph * 0.18); ctx.stroke();

  var rec = IMGS['town'];
  if (rec && rec.ok) {
    var iw = pw * 0.30, ih = ph * 0.70;
    ctx.save();
    rr(ctx, px + pw * 0.06, py + ph * 0.15, iw, ih, ph * 0.08); ctx.clip();
    coverDraw(rec.img, px + pw * 0.06, py + ph * 0.15, iw, ih);
    ctx.restore();
  }

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  fitFont(BUS.town.name, pw * 0.50, Math.round(ph * 0.50), '700');
  ctx.fillStyle = '#5b4a2e';
  ctx.fillText(BUS.town.name, px + pw * 0.44, py + ph * 0.52);

  for (i = 0; i < n; i++) {
    var kk = list[i].key;
    var asp = aspectOf(kk) || 0.5;
    var gx = px + pw * 0.20 + i * fh * 0.62;
    if (gx + fh * asp * 0.5 > lim) break;
    picFigure(kk, gx, groundY, fh, 0.95, 0, list[i].tag);
  }
}

/* 降って 並ぶ 場所。足もとは 手前の 道 (画面の 高さの 78%〜94%)。
   6 人より 多い時は 2 列にし、うしろの列を 半分 ずらして 立てます。
   どの 人とどうしが 重なっても 体の 4 割を 越えない 大きさまで おさえます。
   人の 高さ は いまの 8 割より 小さく せず、絵の 左右の 端から
   はみ出さない 所に 収めます。うしろの列は 頭から 体の上まで、
   前の 列の 頭より 上にはっきり 見えます。 */
function lineupLayout(g, roster, x0f, x1f, sx, sy) {
  var out = [], n = roster.length, i, r, k;
  if (n <= 0) return out;
  var fh = Math.max(g.h * 0.26, Math.min(g.h * 0.30, g.w * 0.20));
  var xa = g.w * x0f, span = Math.max(90, g.w * (x1f - x0f));
  var asp = 0.34;
  for (i = 0; i < n; i++) asp = Math.max(asp, aspectOf(roster[i].key) || 0.4);
  var R = (n > 6) ? 2 : 1, per = Math.ceil(n / R), cell = span / per;
  var hh = Math.min(fh, (R > 1 ? cell * 0.5 : cell) / (0.62 * asp));
  var yB = g.h * 0.780, yF = g.h * 0.940;
  var base = Math.floor(n / R), ex = n % R, at = 0;
  for (r = 0; r < R; r++) {
    var c = base + (r >= R - ex ? 1 : 0);
    if (c <= 0) continue;
    var y = (R > 1) ? (yB + (yF - yB) * (r / (R - 1))) : yF;
    var ox = (R > 1 && (r % 2 === 0)) ? cell * 0.5 : 0;
    var ww = hh * asp;
    var s = (c > 1) ? Math.min(cell, (span - ww) / (c - 1)) : 0;
    var x0 = xa + (span - ww - s * (c - 1)) / 2 + ww / 2 + ox;
    for (k = 0; k < c; k++) {
      var gu = roster[at + k];
      var x = clamp(x0 + k * s, ww / 2 + g.w * 0.004, g.w - ww / 2 - g.w * 0.004);
      out.push({
        key: gu.key, tag: gu.tag,
        x: x, gy: y, h: hh,
        sx: sx, sy: sy,
        d0: 0.45 + (at + k) * 0.10,
        ph: at + k
      });
    }
    at += c;
  }
  return out;
}

function drawEndArrived(g, now) {
  var i;
  var cl = smooth(st.pt / 2.2);
  var rec = IMGS['town'];
  var roster = endRoster();
  var wait = waitRoster();
  var big = roster.length > 6;
  var n = roster.length;

  /* 空 */
  var sky = ctx.createLinearGradient(0, 0, 0, g.h);
  sky.addColorStop(0, mixHex(COL.fogTop, COL.morning, 0.16 + 0.34 * cl));
  sky.addColorStop(0.55, mixHex(COL.fogTop, '#f0f2ec', 0.55));
  sky.addColorStop(1, mixHex(COL.fogBottom, '#dbe1da', 0.55));
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, g.w, g.h);

  /* 町の 絵 */
  if (rec && rec.ok) {
    ctx.save();
    ctx.globalAlpha = 0.94;
    coverDraw(rec.img, 0, 0, g.w, g.h * 0.84);
    ctx.restore();
  }

  /* 地面 */
  var groundY = Math.round(g.h * 0.76);
  var gg = ctx.createLinearGradient(0, groundY, 0, g.h);
  gg.addColorStop(0, tone(COL.floor, 0.26));
  gg.addColorStop(1, tone(COL.floor, -0.18));
  ctx.fillStyle = gg;
  ctx.fillRect(0, groundY, g.w, g.h - groundY);
  ctx.fillStyle = 'rgba(255,246,224,0.30)';
  ctx.fillRect(0, groundY, g.w, Math.max(2, g.h * 0.006));

  /* 朝日 */
  var sx = g.w * 0.74, sy = g.h * 0.16;
  var RR = Math.max(g.w, g.h) * (0.30 + 0.40 * cl);
  var sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, RR);
  sg.addColorStop(0, rgba(COL.morning, 0.28 + 0.42 * cl));
  sg.addColorStop(0.40, rgba(COL.morning, 0.10 + 0.16 * cl));
  sg.addColorStop(1, rgba(COL.morning, 0));
  ctx.fillStyle = sg;
  ctx.fillRect(0, 0, g.w, g.h);
  ctx.fillStyle = rgba('#fff8e8', 0.28 + 0.45 * cl);
  ctx.beginPath();
  ctx.arc(sx, sy, Math.min(g.w, g.h) * 0.05, 0, TAU);
  ctx.fill();

  /* 晴れていく 霧 */
  if (cl < 0.995) {
    ctx.fillStyle = rgba('#eef1ee', 0.60 * (1 - cl));
    ctx.fillRect(0, 0, g.w, g.h);
    fogInRect(FOG_A, 0, 0, g.w, g.h, now * 8, 0.32 * (1 - cl), 0.05, 0.55);
    fogInRect(FOG_B, 0, 0, g.w, g.h, now * 14, 0.24 * (1 - cl), 0.42, 0.55);
  }

  /* 端の 小さな 停留所 (客が 多い時は せま目に 描いて、並ぶ 場所を あけます) */
  if (wait.length) drawWaiting(g, wait, g.h * 0.795, g.w * (big ? 0.128 : 0.30));

  /* 止まった バス */
  var busH = Math.min(g.h * 0.30, g.w * 0.44, 320);
  var busGY = g.h * 0.755;
  busShape(g.w * 0.5, busGY, busH, { lamps: 0.24 });

  /* バスから 1 人ずつ 降りて、並んで 手を ふる */
  var lay = lineupLayout(g, roster, big ? 0.140 : (wait.length ? 0.32 : 0.06), 0.975,
                         g.w * 0.5 + busH * 0.30, busGY + g.h * 0.02);
  for (i = 0; i < lay.length; i++) {
    var p = lay[i];
    var e = smooth((st.pt - p.d0) / 0.95);
    if (e <= 0.004) continue;
    var x = lerp(p.sx, p.x, e);
    var yy = lerp(p.sy, p.gy, e);
    var sc2 = lerp(0.86, 1, e);
    var wt = st.pt - p.d0 - 0.95;
    var osc = (wt > 0) ? Math.sin(TAU * wt / 1.20 + p.ph * 0.7) * smooth(wt / 0.5) : 0;
    picFigure(p.key, x, yy, p.h * sc2, Math.min(1, e * 2.2), DEG(2.0) * osc, p.tag);
  }

  /* 短い 字 */
  var bits = ['送った客 ' + n + ' 人'];
  if (wait.length) bits.push('置いてきた客 ' + wait.length + ' 人');
  var txt = bits.join('・');
  var fs = fitFont(txt, g.w * 0.88, Math.min(g.h * 0.042, 30), '700');
  var tw = ctx.measureText(txt).width;
  var ty = g.h * 0.075;
  ctx.fillStyle = 'rgba(255,252,244,0.78)';
  rr(ctx, g.w / 2 - tw / 2 - fs * 0.55, ty - fs * 0.88, tw + fs * 1.1, fs * 1.76, fs * 0.5);
  ctx.fill();
  ctx.fillStyle = '#4d4235';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
  ctx.fillText(txt, g.w / 2, ty);

  /* もう1度 押す : 客の絵と 重ならない 上の方にはっきり 出します */
  if (st.pt >= 1) {
    ctx.save();
    ctx.globalAlpha = smooth((st.pt - 1) / 0.4);
    drawPress(g, g.w / 2, g.h * 0.175, 'もう1度 押す', '#3a3227');
    ctx.restore();
  }

  vignette(g);
}

/* だめな客を 乗せたまま 着いた : 霧の 中に バスが 止まり、
   その客が こちらを 向いて 立つ。静かに、名前で 伝えます。 */
function drawEndMonster(g, now) {
  var key = st.mirrorKey;
  var c = key ? CAST[key] : null;
  var rec = key ? IMGS[key] : null;
  var i;

  /* 霧の 中の、しずかな 道 */
  var sky = ctx.createLinearGradient(0, 0, 0, g.h);
  sky.addColorStop(0, '#ccd9dd');
  sky.addColorStop(0.52, '#b3c2c7');
  sky.addColorStop(1, '#93a3ab');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, g.w, g.h);

  /* 遠くの バス (霧に にじむ) */
  var busH = Math.min(g.h * 0.26, g.w * 0.30, 250);
  ctx.save();
  ctx.globalAlpha = 0.50;
  busShape(g.w * 0.26, g.h * 0.70, busH, { lamps: 0.55 });
  ctx.restore();

  /* 地面 */
  var gy0 = g.h * 0.70;
  var gg = ctx.createLinearGradient(0, gy0, 0, g.h);
  gg.addColorStop(0, 'rgba(152,160,154,0.34)');
  gg.addColorStop(1, 'rgba(118,126,122,0.56)');
  ctx.fillStyle = gg;
  ctx.fillRect(0, gy0, g.w, g.h - gy0);

  /* 奥の 霧の 雲 */
  fogInRect(FOG_A, 0, 0, g.w, g.h, now * 5, 0.42, 0.06, 0.62);
  fogInRect(FOG_B, 0, 0, g.w, g.h, now * 9, 0.30, 0.34, 0.60);

  /* こちらを 向いて 立つ 客 (絵の 高さ 45% 以上。少し だけ ゆれる) */
  var fh = Math.max(g.h * 0.52, Math.min(g.h * 0.60, g.w * 0.44));
  if (rec && rec.ok) {
    var asp = aspectOf(key);
    var fw = fh * asp;
    if (fw > g.w * 0.90) { fh = (g.w * 0.90) / asp; }
    picFigure(key, g.w * 0.5, g.h * 0.955, fh, 1, DEG(0.7) * Math.sin(now * 0.7), null);
  }

  /* 手前の 薄い 霧 */
  fogInRect(FOG_A, 0, g.h * 0.64, g.w, g.h * 0.36, now * 12, 0.20, 0.30, 0.70);

  /* 字 : 「乗せてはいけない客でした」と 名前 */
  var t1 = '乗せてはいけない客でした';
  var name = c ? (c.name || '') : '';
  var fs1 = fitFont(t1, g.w * 0.88, Math.min(g.h * 0.055, 40), '700');
  var w1 = ctx.measureText(t1).width;
  var fs2 = Math.min(g.h * 0.038, 28);
  var w2 = 0;
  if (name) {
    fs2 = fitFont(name, g.w * 0.88, fs2, '600');
    w2 = ctx.measureText(name).width;
  }
  var pw2 = Math.max(w1, w2) + fs1 * 1.2;
  var ph2 = fs1 * 1.7 + (name ? fs2 * 1.6 : 0);
  var px2 = g.w / 2 - pw2 / 2, py2 = g.h * 0.045;

  ctx.save();
  ctx.fillStyle = 'rgba(255,253,246,0.88)';
  rr(ctx, px2, py2, pw2, ph2, fs1 * 0.34);
  ctx.fill();
  ctx.strokeStyle = rgba(COL.rail, 0.45);
  ctx.lineWidth = Math.max(1.5, fs1 * 0.06);
  rr(ctx, px2, py2, pw2, ph2, fs1 * 0.34);
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs1) + 'px ' + FONT;
  ctx.fillStyle = '#4a4038';
  ctx.fillText(t1, g.w / 2, py2 + fs1 * 1.00);
  if (name) {
    ctx.font = '600 ' + Math.round(fs2) + 'px ' + FONT;
    ctx.fillStyle = '#6b6259';
    ctx.fillText(name, g.w / 2, py2 + fs1 * 1.70 + fs2 * 0.80);
  }
  ctx.restore();

  /* もう1度 押す : 客の絵と 重ならない 上に、はっきりに 出します */
  if (st.pt >= 1) {
    ctx.save();
    ctx.globalAlpha = smooth((st.pt - 1) / 0.4);
    drawPress(g, g.w / 2, g.h * 0.255, 'もう1度 押す', '#33403f');
    ctx.restore();
  }

  vignette(g);
}
