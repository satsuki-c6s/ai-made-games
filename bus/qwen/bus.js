/* 霧のバス : 車内の壁・戸・手すり・レバー・行き先の板・湯のみ・札。
   乗っている間の 1 画面 (drawBus) を まとめる 所も ここです。
   6 か所目を 発車したあとは、閉じた戸の前に 車内放送の 大きな白い帯を 出し、
   7 か所目からは 左下に 札の 小さな 見本を 出しっぱなしに します。
   外から 戸を たたいている間、とじた 戸は 音に合わせて ほんの少し ゆれます。
   夜明け前なので、車内は 薄暗く 描きます。 */
'use strict';

var LEVER = { x0: 0, y0: 0, x1: 0, y1: 0 };

/* 字を、おさまる幅まで 行に 分けます (車内放送と 始めの 紙の ために 使います) */
function wrapLines(text, maxW, fs, weight) {
  ctx.font = (weight || '700') + ' ' + Math.max(9, Math.round(fs)) + 'px ' + FONT;
  var words = String(text == null ? '' : text).split(' ');
  var lines = [], cur = '', i, test;
  for (i = 0; i < words.length; i++) {
    test = cur ? (cur + ' ' + words[i]) : words[i];
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = words[i]; }
  }
  if (cur) lines.push(cur);
  var out = [], ln, s2, j, t2;
  for (i = 0; i < lines.length; i++) {
    ln = lines[i];
    if (ctx.measureText(ln).width <= maxW) { out.push(ln); continue; }
    s2 = '';
    for (j = 0; j < ln.length; j++) {
      t2 = s2 + ln.charAt(j);
      if (ctx.measureText(t2).width > maxW && s2) { out.push(s2); s2 = ln.charAt(j); }
      else s2 = t2;
    }
    if (s2) out.push(s2);
  }
  return out;
}

/* 言葉の 切れ目 (空白) だけで 行を 分けます。語の 途中で 切りません。
   始めの 画面の 紙の 文 (決まり) の ために 使います。 */
function wrapWords(text, maxW, fs, weight) {
  ctx.font = (weight || '700') + ' ' + Math.max(9, Math.round(fs)) + 'px ' + FONT;
  var parts = String(text == null ? '' : text).split(' ');
  var lines = [], cur = '', i, test;
  for (i = 0; i < parts.length; i++) {
    test = cur ? (cur + ' ' + parts[i]) : parts[i];
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = parts[i]; }
  }
  if (cur) lines.push(cur);
  return lines;
}

/* 戸口の 光が、車内の 床と 壁に 差す 温かさ (calm と 明かりの輪で 変わる) */
function spillK() {
  var calm = clamp(st.calm, BUS.calm.min, BUS.calm.max);
  var k = 0.10 + 0.030 * calm;
  if (st.person && (st.phase === 'stop' || st.phase === 'closing' ||
                    st.phase === 'caught' || st.phase === 'board')) {
    k += 0.05 * warmK();
  }
  if (st.phase === 'ride') k *= 0.55;
  return k;
}

function drawInteriorBase(g) {
  var wg = ctx.createLinearGradient(0, 0, 0, g.h);
  wg.addColorStop(0, tone(COL.wall, -0.34));
  wg.addColorStop(0.55, tone(COL.wall, -0.50));
  wg.addColorStop(1, tone(COL.wall, -0.62));
  ctx.fillStyle = wg;
  ctx.fillRect(-MG, -MG, g.w + MG * 2, g.h + MG * 2);

  ctx.strokeStyle = 'rgba(150,120,70,0.10)';
  ctx.lineWidth = Math.max(1, g.h * 0.0018);
  for (var i = 1; i < 6; i++) {
    var yy = g.mirrorH + (g.floorY - g.mirrorH) * (i / 6);
    ctx.beginPath(); ctx.moveTo(-MG, yy); ctx.lineTo(g.w + MG, yy); ctx.stroke();
  }

  var fg = ctx.createLinearGradient(0, g.floorY, 0, g.h);
  fg.addColorStop(0, tone(COL.floor, -0.28));
  fg.addColorStop(1, tone(COL.floor, -0.52));
  ctx.fillStyle = fg;
  ctx.fillRect(-MG, g.floorY, g.w + MG * 2, g.h - g.floorY + MG);

  ctx.save();
  ctx.beginPath(); ctx.rect(-MG, g.floorY, g.w + MG * 2, g.h - g.floorY + MG); ctx.clip();
  ctx.strokeStyle = 'rgba(90,62,32,0.18)';
  ctx.lineWidth = Math.max(1, g.h * 0.0022);
  for (var k = -5; k <= 5; k++) {
    ctx.beginPath();
    ctx.moveTo(g.w / 2 + k * g.w * 0.022, g.floorY);
    ctx.lineTo(g.w / 2 + k * g.w * 0.24, g.h + MG);
    ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(70,48,24,0.35)';
  ctx.lineWidth = Math.max(1.5, g.h * 0.003);
  ctx.beginPath(); ctx.moveTo(-MG, g.floorY + 0.5); ctx.lineTo(g.w + MG, g.floorY + 0.5); ctx.stroke();
}

/* 戸口の 光の BED (床と 戸の 下で、温かく 差す) */
function drawSpill(g) {
  var k = spillK();
  if (k <= 0.005) return;
  var cx = g.dx0 + g.doorW / 2;
  var gr = ctx.createRadialGradient(cx, g.sillY + g.h * 0.02, 0,
                                    cx, g.sillY + g.h * 0.02, g.doorW * 0.78);
  gr.addColorStop(0, rgba(COL.lamp, k));
  gr.addColorStop(0.55, rgba(COL.lamp, k * 0.42));
  gr.addColorStop(1, rgba(COL.lamp, 0));
  ctx.save();
  ctx.beginPath();
  ctx.rect(-MG, g.floorY, g.w + MG * 2, g.h - g.floorY + MG);
  ctx.clip();
  ctx.translate(cx, g.sillY); ctx.scale(1, 0.42); ctx.translate(-cx, -g.sillY);
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(cx, g.sillY + g.h * 0.02, g.doorW * 0.78, 0, TAU); ctx.fill();
  ctx.restore();

  var w1 = ctx.createLinearGradient(g.dx0 - g.doorW * 0.10, 0, g.dx0 + g.doorW * 0.10, 0);
  w1.addColorStop(0, rgba(COL.lamp, 0));
  w1.addColorStop(1, rgba(COL.lamp, k * 0.30));
  ctx.fillStyle = w1;
  ctx.fillRect(g.dx0 - g.doorW * 0.10, g.doorTop, g.doorW * 0.10, g.sillY - g.doorTop);
  var w2 = ctx.createLinearGradient(g.dx1 + g.doorW * 0.10, 0, g.dx1 - g.doorW * 0.10, 0);
  w2.addColorStop(0, rgba(COL.lamp, 0));
  w2.addColorStop(1, rgba(COL.lamp, k * 0.30));
  ctx.fillStyle = w2;
  ctx.fillRect(g.dx1, g.doorTop, g.doorW * 0.10, g.sillY - g.doorTop);
}

function drawPanel(g, px, pw, isLeft) {
  var y = g.doorTop, h = g.sillY - g.doorTop;
  var open = clamp(st.doorVisNow, 0, 1);
  var folds = open > 0.8 ? 2 : 4;

  var bg = ctx.createLinearGradient(px, 0, px + pw, 0);
  if (isLeft) { bg.addColorStop(0, tone(COL.wall, -0.56)); bg.addColorStop(1, tone(COL.wall, -0.34)); }
  else { bg.addColorStop(0, tone(COL.wall, -0.34)); bg.addColorStop(1, tone(COL.wall, -0.56)); }
  ctx.fillStyle = bg;
  ctx.fillRect(px, y, pw, h);

  for (var i = 0; i < folds; i++) {
    var f0 = px + pw * (i / folds), f1 = px + pw * ((i + 1) / folds);
    ctx.fillStyle = (i % 2) ? 'rgba(255,255,255,0.07)' : 'rgba(60,44,22,0.12)';
    ctx.fillRect(f0, y, f1 - f0, h);
    ctx.strokeStyle = 'rgba(60,44,22,0.28)';
    ctx.lineWidth = Math.max(1, g.h * 0.0016);
    ctx.beginPath(); ctx.moveTo(f1, y); ctx.lineTo(f1, y + h); ctx.stroke();
  }

  /* 戸の窓 (夜明け前の 外) */
  var wx = px + pw * 0.16, ww = pw * 0.68;
  var wy = y + h * 0.09, wh = h * 0.40;
  if (ww > 4) {
    ctx.save();
    rr(ctx, wx, wy, ww, wh, Math.min(pw * 0.12, 10));
    ctx.clip();
    if (st.phase === 'ride') {
      windowScene(wx, wy, ww, wh, st.scroll, rideLook(), isLeft ? 0.85 : 1.15, true);
    } else {
      var wg = ctx.createLinearGradient(0, wy, 0, wy + wh);
      wg.addColorStop(0, mixHex(FOGW.top, '#e9efec', 0.5));
      wg.addColorStop(1, mixHex(FOGW.bot, '#c9d2cf', 0.5));
      ctx.fillStyle = wg; ctx.fillRect(wx, wy, ww, wh);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.moveTo(wx, wy + wh); ctx.lineTo(wx + ww * 0.55, wy);
      ctx.lineTo(wx + ww * 0.8, wy); ctx.lineTo(wx + ww * 0.25, wy + wh);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(90,70,40,0.55)';
    ctx.lineWidth = Math.max(1.2, g.h * 0.002);
    rr(ctx, wx, wy, ww, wh, Math.min(pw * 0.12, 10));
    ctx.stroke();
  }

  /* 戸の 真ん中ばしは、戸口の 光を うけて 温かく える */
  var ex = isLeft ? px + pw - Math.max(2, pw * 0.05) : px;
  ctx.fillStyle = 'rgba(60,44,22,0.55)';
  ctx.fillRect(ex, y, Math.max(2, pw * 0.05), h);
  var eg = ctx.createLinearGradient(isLeft ? px + pw : px, 0,
                                    isLeft ? px + pw - pw * 0.22 : px + pw * 0.22, 0);
  eg.addColorStop(0, rgba(COL.lamp, 0.22 + 0.10 * clamp(st.calm, 0, 3) / 3));
  eg.addColorStop(1, rgba(COL.lamp, 0));
  ctx.fillStyle = eg;
  ctx.fillRect(isLeft ? px + pw * 0.78 : px, y, pw * 0.22, h);

  ctx.strokeStyle = 'rgba(60,44,22,0.32)';
  ctx.lineWidth = Math.max(1, g.h * 0.0018);
  ctx.strokeRect(px + 0.5, y + 0.5, pw - 1, h - 1);
}

function drawDoorPanels(g, dgm) {
  var pw = dgm.pw;
  var sh = (st.phase === 'knock') ? knockShake() : 0;

  /* 戸が ゆれて も、その あkiから 明るい 霧が のぞかないように 下地を 敷きます */
  if (Math.abs(sh) > 0.05) {
    ctx.fillStyle = tone(COL.wall, -0.52);
    ctx.fillRect(g.dx0 - Math.abs(sh) - 1, g.doorTop,
                 g.doorW + Math.abs(sh) * 2 + 2, g.doorH);
  }

  ctx.save();
  if (Math.abs(sh) > 0.05) ctx.translate(sh, 0);
  drawPanel(g, g.dx0, pw, true);
  drawPanel(g, g.dx1 - pw, pw, false);

  var sd = ctx.createLinearGradient(0, g.doorTop, 0, g.doorTop + g.doorH * 0.25);
  sd.addColorStop(0, 'rgba(50,38,20,0.26)');
  sd.addColorStop(1, 'rgba(50,38,20,0)');
  ctx.fillStyle = sd;
  ctx.fillRect(g.dx0, g.doorTop, g.doorW, g.doorH * 0.25);
  ctx.restore();
}

/* 閉まりかけた戸に、手が 1 つかかる (静かに) */
function drawCaughtHand(g, dgm) {
  if (st.phase !== 'caught') return;
  var a = smooth((st.pt - 0.02) / 0.12) *
          (1 - smooth((st.pt - (TIME.catchHold - 0.20)) / 0.20));
  if (a <= 0.02) return;
  var s = Math.min(g.doorW * 0.16, g.doorH * 0.20);
  var x = dgm.gapL + s * 0.06, y = g.doorTop + g.doorH * 0.56;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(x, y);

  ctx.fillStyle = 'rgba(96,106,101,0.92)';
  rr(ctx, -s * 1.55, -s * 0.26, s * 1.05, s * 0.52, s * 0.16); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  rr(ctx, -s * 1.5, -s * 0.22, s * 0.95, s * 0.14, s * 0.07); ctx.fill();

  ctx.fillStyle = '#d8c4ab';
  rr(ctx, -s * 0.62, -s * 0.30, s * 0.88, s * 0.60, s * 0.22); ctx.fill();
  ctx.fillStyle = '#e4d3bd';
  for (var i = 0; i < 3; i++) {
    rr(ctx, s * 0.16, -s * 0.26 + i * s * 0.19, s * 0.50, s * 0.15, s * 0.075); ctx.fill();
  }
  rr(ctx, -s * 0.28, s * 0.20, s * 0.36, s * 0.16, s * 0.075); ctx.fill();
  ctx.strokeStyle = 'rgba(120,96,56,0.28)';
  ctx.lineWidth = Math.max(1, s * 0.03);
  rr(ctx, -s * 0.62, -s * 0.30, s * 0.88, s * 0.60, s * 0.22); ctx.stroke();
  ctx.restore();
}

function drawOpening(g, now) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(g.dx0, g.doorTop, g.doorW, g.sillY - g.doorTop);
  ctx.clip();
  st.doorVisNow = clamp(doorOpen(), 0, 1);
  drawOutside(g, now);
  var dgm = doorGeom(g);
  drawDoorPanels(g, dgm);
  drawCaughtHand(g, dgm);
  ctx.restore();
}

/* 車内放送 : 閉じた戸の 前の、大きな 白い 帯 (字は 画面の 高さの 4% 以上) */
function drawNotice(g) {
  if (!st.notice || st.phase !== 'ride') return;
  var a = smooth((st.rideT - 0.5) / 0.40);
  if (a <= 0.01) return;
  var fs = Math.max(13, g.h * 0.042);
  var maxW = g.w * 0.84;
  var lines = wrapLines(BUS.notice, maxW, fs, '700'), wMax = 0, i, hh;
  for (i = 0; i < lines.length; i++) {
    wMax = Math.max(wMax, ctx.measureText(lines[i]).width);
  }
  hh = lines.length * fs * 1.38 + fs * 1.10;
  if (hh > g.h * 0.34) { fs = Math.max(13, fs * (g.h * 0.34) / hh); }
  lines = wrapLines(BUS.notice, maxW, fs, '700');
  wMax = 0;
  ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
  for (i = 0; i < lines.length; i++) wMax = Math.max(wMax, ctx.measureText(lines[i]).width);

  var lh = fs * 1.38;
  var padX = fs * 0.62, padY = fs * 0.55;
  var bw = Math.min(g.w * 0.94, wMax + padX * 2);
  var bh = lines.length * lh + padY * 2;
  var bx = (g.w - bw) / 2;
  var by = clamp(g.doorTop + g.doorH * 0.50 - bh / 2,
                 g.mirrorH * 0.30, Math.max(g.mirrorH * 0.30, g.h - bh - g.h * 0.14));

  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(40,32,18,0.22)';
  rr(ctx, bx + bw * 0.006, by + bh * 0.10, bw, bh, bh * 0.12); ctx.fill();
  ctx.fillStyle = 'rgba(255,253,246,0.95)';
  rr(ctx, bx, by, bw, bh, bh * 0.12); ctx.fill();
  var inset = Math.max(2, bh * 0.022);
  ctx.strokeStyle = rgba(COL.rail, 0.55);
  ctx.lineWidth = Math.max(2, bh * 0.020);
  rr(ctx, bx + inset, by + inset, bw - inset * 2, bh - inset * 2, bh * 0.10); ctx.stroke();
  ctx.fillStyle = '#4a4038';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
  for (i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], g.w / 2, by + padY + lh * (i + 0.5));
  }
  ctx.restore();
}

function drawFrame(g) {
  var fr = Math.max(6, Math.min(g.w, g.h) * 0.015);
  ctx.fillStyle = tone(COL.wall, -0.52);
  ctx.fillRect(g.dx0 - fr, g.doorTop - fr, g.doorW + fr * 2, fr);
  ctx.fillRect(g.dx0 - fr, g.doorTop, fr, g.sillY - g.doorTop + fr);
  ctx.fillRect(g.dx1, g.doorTop, fr, g.sillY - g.doorTop + fr);
  ctx.strokeStyle = 'rgba(50,38,20,0.40)';
  ctx.lineWidth = 2;
  ctx.strokeRect(g.dx0 - 0.5, g.doorTop - 0.5, g.doorW + 1, g.sillY - g.doorTop + 1);

  ctx.fillStyle = tone(COL.wall, -0.68);
  ctx.fillRect(g.dx0 - fr, g.doorTop - fr * 1.8, g.doorW + fr * 2, fr * 0.65);
  ctx.fillStyle = rgba(COL.lamp, 0.20);
  ctx.fillRect(g.dx0 - fr, g.doorTop - fr * 1.8, g.doorW + fr * 2, Math.max(1, fr * 0.14));
}

function sideWindow(g, x0, w, dir) {
  var h = g.sillY - g.doorTop;
  var ww = w * 0.68, wh = h * 0.40;
  var x = x0 + (w - ww) / 2, y = g.doorTop + h * 0.10;

  ctx.fillStyle = tone(COL.wall, -0.50);
  rr(ctx, x - w * 0.05, y - wh * 0.10, ww + w * 0.10, wh * 1.20, w * 0.06);
  ctx.fill();

  ctx.save();
  rr(ctx, x, y, ww, wh, w * 0.05);
  ctx.clip();
  if (st.phase === 'ride') {
    windowScene(x, y, ww, wh, st.scroll, rideLook(), dir ? 1.30 : 0.70, true);
  } else {
    var gg = ctx.createLinearGradient(0, y, 0, y + wh);
    gg.addColorStop(0, mixHex(FOGW.top, '#eef3f0', 0.55));
    gg.addColorStop(1, mixHex(FOGW.bot, '#cdd6d3', 0.55));
    ctx.fillStyle = gg; ctx.fillRect(x, y, ww, wh);
    ctx.fillStyle = 'rgba(110,124,120,0.40)';
    ctx.beginPath();
    ctx.moveTo(x, y + wh * 0.74);
    for (var i = 0; i <= 6; i++) {
      var f = i / 6;
      ctx.lineTo(x + ww * f, y + wh * (0.74 - 0.15 * Math.sin(f * 3.1 + dir)));
    }
    ctx.lineTo(x + ww, y + wh); ctx.lineTo(x, y + wh);
    ctx.closePath(); ctx.fill();
    var fg = ctx.createLinearGradient(0, y, 0, y + wh);
    fg.addColorStop(0, 'rgba(214,222,219,0.30)');
    fg.addColorStop(1, 'rgba(214,222,219,0.06)');
    ctx.fillStyle = fg; ctx.fillRect(x, y, ww, wh);
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.beginPath();
    ctx.moveTo(x + ww * 0.08, y + wh); ctx.lineTo(x + ww * 0.42, y);
    ctx.lineTo(x + ww * 0.58, y); ctx.lineTo(x + ww * 0.24, y + wh);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  ctx.strokeStyle = 'rgba(70,54,28,0.55)';
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  rr(ctx, x, y, ww, wh, w * 0.05);
  ctx.stroke();
}

/* 黄色い 手すり : 暗い 車内で いちばん 温かく える 所 */
function railPole(g, x) {
  var top = g.mirrorH * 0.55;
  var bot = g.floorY + (g.h - g.floorY) * 0.12;
  var w = Math.max(5, g.h * 0.011);
  var gg = ctx.createLinearGradient(x - w, 0, x + w, 0);
  gg.addColorStop(0, tone(COL.rail, -0.34));
  gg.addColorStop(0.35, COL.rail);
  gg.addColorStop(0.55, tone(COL.rail, 0.52));
  gg.addColorStop(1, tone(COL.rail, -0.34));
  ctx.fillStyle = gg;
  rr(ctx, x - w / 2, top, w, bot - top, w / 2);
  ctx.fill();
  ctx.fillStyle = COL.rail;
  ctx.beginPath(); ctx.arc(x, top, w * 0.7, 0, TAU); ctx.fill();
  ctx.beginPath(); ctx.arc(x, bot, w * 0.7, 0, TAU); ctx.fill();
}

function drawSides(g) {
  var lw = g.dx0, rw = g.w - g.dx1;
  if (lw > 30) sideWindow(g, 0, lw, 0);
  if (rw > 30) sideWindow(g, g.dx1, rw, 1);

  var ry = g.mirrorH + (g.doorTop - g.mirrorH) * 0.45;
  ctx.fillStyle = rgba(COL.rail, 0.90);
  if (lw > 20) ctx.fillRect(0, ry, lw - g.doorW * 0.02, Math.max(3, g.h * 0.006));
  if (rw > 20) ctx.fillRect(g.dx1 + g.doorW * 0.02, ry, rw, Math.max(3, g.h * 0.006));

  railPole(g, Math.max(10, g.dx0 - Math.max(10, lw * 0.10)));
  railPole(g, Math.min(g.w - 10, g.dx1 + Math.max(10, rw * 0.10)));
}

function drawStep(g) {
  var w = g.doorW + g.doorW * 0.10;
  var x = g.dx0 - g.doorW * 0.05;
  var y = g.sillY, h = g.h * 0.030;
  ctx.fillStyle = tone(COL.wall, -0.52);
  rr(ctx, x, y, w, h, h * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x + w * 0.03, y + h * 0.12, w * 0.94, h * 0.18);
  ctx.fillStyle = rgba(COL.rail, 0.95);
  ctx.fillRect(x + w * 0.02, y + h * 0.62, w * 0.96, Math.max(2, h * 0.12));

  var y2 = y + h;
  var h2 = g.h * 0.020;
  ctx.fillStyle = tone(COL.wall, -0.64);
  rr(ctx, x - w * 0.04, y2, w * 1.08, h2, h2 * 0.3);
  ctx.fill();
  ctx.fillStyle = 'rgba(60,40,20,0.22)';
  ctx.fillRect(x - w * 0.04, y2 + h2, w * 1.08, Math.max(2, g.h * 0.004));
}

/* 黄色い 大きなレバー (戸の口のした、画面の下の 18% の中) */
function drawLever(g) {
  var riding = (st.phase === 'ride');
  var label = 'ドアを閉める', dim = false;
  if (riding) {
    if (canPutOff()) label = '降りてもらう';
    else { label = '走っています'; dim = true; }
  }
  var bw = Math.min(g.w * 0.62, g.h * 0.60, 340);
  var bh = Math.min(bw * 0.26, g.h * 0.090);
  var cx = g.w / 2, cy = g.h - bh * 0.62 - g.h * 0.022;
  var push = (st.lever > 0) ? Math.sin(clamp(st.lever / 0.32, 0, 1) * Math.PI) : 0;
  var dy = push * bh * 0.14;

  LEVER.x0 = cx - bw / 2; LEVER.x1 = cx + bw / 2;
  LEVER.y0 = cy - bh / 2 + dy; LEVER.y1 = cy + bh / 2 + dy;

  /* 暗い 中でも 温かくえる ために、レバーのまわりに やわらかい 光を 置く */
  var halo = ctx.createRadialGradient(cx, cy + dy, 0, cx, cy + dy, bw * 0.72);
  halo.addColorStop(0, rgba(COL.rail, dim ? 0.08 : 0.16));
  halo.addColorStop(1, rgba(COL.rail, 0));
  ctx.fillStyle = halo;
  ctx.fillRect(cx - bw * 0.72, cy + dy - bw * 0.72, bw * 1.44, bw * 1.44);

  ctx.fillStyle = 'rgba(40,30,14,0.34)';
  rr(ctx, cx - bw / 2 + bw * 0.015, cy - bh / 2 + bh * 0.16 + dy, bw, bh, bh * 0.4);
  ctx.fill();

  var gg = ctx.createLinearGradient(0, cy - bh / 2, 0, cy + bh / 2 + dy);
  if (dim) {
    gg.addColorStop(0, tone(COL.rail, 0.52));
    gg.addColorStop(1, tone(COL.rail, 0.16));
  } else {
    gg.addColorStop(0, tone(COL.rail, 0.46));
    gg.addColorStop(1, COL.rail);
  }
  ctx.fillStyle = gg;
  rr(ctx, cx - bw / 2, cy - bh / 2 + dy, bw, bh, bh * 0.4);
  ctx.fill();
  ctx.strokeStyle = dim ? 'rgba(120,100,44,0.45)' : 'rgba(150,110,10,0.60)';
  ctx.lineWidth = Math.max(2, bh * 0.06);
  rr(ctx, cx - bw / 2, cy - bh / 2 + dy, bw, bh, bh * 0.4);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.34)';
  ctx.fillRect(cx - bw / 2 + bh * 0.22, cy - bh / 2 + bh * 0.16 + dy, bw - bh * 0.44, bh * 0.18);

  /* 字の高さは 画面の高さの 3.5% 以上 */
  var fs = Math.max(g.h * 0.038, bh * 0.34);
  fs = fitFont(label, bw * 0.90, Math.round(fs), '700');
  ctx.fillStyle = dim ? '#8d7a3d' : '#5a430d';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
  ctx.fillText(label, cx, cy + dy + bh * 0.03);
}

/* 湯のみと湯気 (飾り)。暗い 中では 湯気が 温かく 光って えます。 */
function teaBox(g) {
  var s = Math.min(g.w * 0.11, g.h * 0.13, 92);
  if (s < 20) s = 20;
  var cx = Math.max(s * 0.8, g.w * 0.085);
  return { s: s, cx: cx, cy: g.h - s * 0.46, right: cx + s * 0.62 };
}

function drawTea(g, now) {
  var tb = teaBox(g);
  var s = tb.s, cx = tb.cx, cy = tb.cy;

  /* 湯気の、やわらかい 温かい 明かり */
  var hg = ctx.createRadialGradient(cx, cy - s * 0.60, 0, cx, cy - s * 0.60, s * 1.05);
  hg.addColorStop(0, rgba(COL.lamp, 0.16));
  hg.addColorStop(1, rgba(COL.lamp, 0));
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(cx, cy - s * 0.60, s * 1.05, 0, TAU); ctx.fill();

  ctx.save();
  ctx.strokeStyle = '#fff3d8';
  ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.lineCap = 'round';
  for (var i = 0; i < 3; i++) {
    var ox = cx + (i - 1) * s * 0.20;
    ctx.beginPath();
    for (var k = 0; k <= 10; k++) {
      var f = k / 10;
      var yy = cy - s * 0.34 - f * s * 0.55;
      var xx = ox + Math.sin(now * 1.5 + f * 4.2 + i * 1.7) * s * 0.10 * f;
      if (k === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
    }
    ctx.globalAlpha = 0.62 - i * 0.08;
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#cfc7b2';
  ctx.beginPath(); ctx.ellipse(cx, cy + s * 0.20, s * 0.54, s * 0.13, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(90,72,42,0.35)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#ded6c0';
  ctx.beginPath();
  ctx.moveTo(cx - s * 0.33, cy - s * 0.30);
  ctx.lineTo(cx + s * 0.33, cy - s * 0.30);
  ctx.quadraticCurveTo(cx + s * 0.29, cy + s * 0.18, cx, cy + s * 0.19);
  ctx.quadraticCurveTo(cx - s * 0.29, cy + s * 0.18, cx - s * 0.33, cy - s * 0.30);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,72,42,0.40)';
  ctx.stroke();

  ctx.fillStyle = '#d8b878';
  ctx.beginPath(); ctx.ellipse(cx, cy - s * 0.29, s * 0.315, s * 0.085, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(90,72,42,0.40)';
  ctx.stroke();
}

/* 札の 小さな 見本 : 7 か所目から、湯のみの となり (画面が せまければ上に) */
function legendOn() {
  return !!(st.trip && st.stop >= 6 && st.phase !== 'title');
}
function drawTagLegend(g) {
  if (!legendOn()) return;
  var rows = [['green', '乗せる'], ['red', 'だめ']];
  var th = Math.max(12, Math.min(g.h * 0.044, g.w * 0.058));
  var fs = Math.max(10, Math.min(g.h * 0.026, th * 0.72));
  var pad = Math.max(4, th * 0.28);
  var plateW = th + fs * 2.9 + pad * 2;
  var plateH = th * 1.34 * 2 + pad * 2;
  var tb = teaBox(g);
  var limit = (LEVER.x0 > 0 ? LEVER.x0 : g.w * 0.32) - g.w * 0.010;
  var px, py;
  if (tb.right + g.w * 0.012 + plateW <= limit) {
    px = tb.right + g.w * 0.012;
    py = g.h - plateH - g.h * 0.030;
  } else {
    px = Math.max(g.w * 0.010, tb.cx - plateW * 0.5);
    py = (tb.cy - tb.s * 0.36) - plateH - g.h * 0.010;
  }

  ctx.save();
  ctx.fillStyle = 'rgba(244,240,230,0.20)';
  rr(ctx, px, py, plateW, plateH, pad * 0.9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,130,95,0.34)';
  ctx.lineWidth = Math.max(1, th * 0.05);
  rr(ctx, px, py, plateW, plateH, pad * 0.9);
  ctx.stroke();

  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  for (var i = 0; i < rows.length; i++) {
    var cy = py + pad + th * 0.67 + i * th * 1.34;
    var img = tagImgOf(rows[i][0]);
    if (img) {
      ctx.drawImage(img, px + pad, cy - th / 2, th, th);
      ctx.strokeStyle = 'rgba(120,104,72,0.40)';
      ctx.lineWidth = Math.max(1, th * 0.045);
      ctx.strokeRect(px + pad, cy - th / 2, th, th);
    }
    ctx.font = '700 ' + Math.round(fs) + 'px ' + FONT;
    ctx.fillStyle = 'rgba(255,252,244,0.90)';
    ctx.fillText(rows[i][1], px + pad + th + fs * 0.36, cy);
  }
  ctx.restore();
}

/* 行き先の板 (右下) : trips[n].stops[i] (BUS.stops の 番号) を 読みます。 */
function drawSign(g) {
  if (!st.trip) return;
  var sw = Math.min(g.w * 0.28, g.h * 0.40, 230);
  var sh = sw * 0.42;
  var x = g.w - sw - g.w * 0.03, y = g.h - sh - g.h * 0.042;
  if (x + sw > LEVER.x0 && x < LEVER.x1 && y + sh > LEVER.y0 && y < LEVER.y1) {
    y = Math.max(g.sillY + g.h * 0.01, LEVER.y0 - sh - g.h * 0.012);
  }

  ctx.fillStyle = 'rgba(40,30,14,0.30)';
  rr(ctx, x + sw * 0.02, y + sh * 0.09, sw, sh, sh * 0.16);
  ctx.fill();
  ctx.fillStyle = '#e9dec2';
  rr(ctx, x, y, sw, sh, sh * 0.16);
  ctx.fill();
  ctx.strokeStyle = '#a2884f';
  ctx.lineWidth = Math.max(2, sw * 0.012);
  rr(ctx, x, y, sw, sh, sh * 0.16);
  ctx.stroke();

  ctx.fillStyle = COL.here;
  rr(ctx, x + sw * 0.055, y + sh * 0.16, sw * 0.045, sh * 0.24, 2);
  ctx.fill();

  var adv = signAdv();
  var fade = signFade();
  var ns = st.stop + adv;
  var nm, town = false;
  if (ns < st.trip.stops.length) {
    var si = st.trip.stops[ns] || 0;
    nm = BUS.stops[si] ? BUS.stops[si].name : '';
  } else {
    nm = BUS.town.name;
    town = true;
  }
  var rm = Math.max(0, st.trip.guests.length - ns);

  ctx.save();
  ctx.globalAlpha = fade;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  var f1 = Math.round(sh * 0.27);
  ctx.font = '600 ' + f1 + 'px ' + FONT;
  ctx.fillStyle = town ? '#7d5f24' : '#3f3120';
  ctx.fillText('次は ' + nm, x + sw * 0.15, y + sh * 0.36);
  var f2 = Math.round(sh * 0.21);
  ctx.font = '500 ' + f2 + 'px ' + FONT;
  ctx.fillStyle = '#65543a';
  ctx.fillText('のこり ' + rm, x + sw * 0.15, y + sh * 0.72);
  ctx.restore();
}

/* 車内 の 1 画面 (走っている間と、同じ 絵の 間) */
function drawBus(g, now) {
  var b = st.bob || 0;
  ctx.save();
  if (Math.abs(b) > 0.04) ctx.translate(0, b);   /* バスは小さく上下にゆれる */
  drawInteriorBase(g);
  drawOpening(g, now);
  drawFrame(g);
  drawNotice(g);
  drawSides(g);
  drawStep(g);
  drawSpill(g);
  drawMirror(g);
  drawLever(g);
  drawTea(g, now);
  drawTagLegend(g);
  ctx.restore();
  drawSign(g);
  vignette(g);
}
