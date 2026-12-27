/* 霧のバス : 停留所の景色・霧の雲・窓の外。
   戸の口の 向こうが、画面で いちばん 明るい 所になるように 組みます。
   車内より 明るく、でも 白飛びしない 夜明け前の 色です。
   遠ざかる人の姿 (戸の窓に 頭から胸まで 写る) と、
   戸の口の 向こうの 明るさを 測る 道具 (doorLum) も ここに 置きます。
   2 人目の 前ぶれの 影は、近づく 人より いちばん 奥に 描きます。 */
'use strict';

/* ============================================================
   2b. 停留所ごとの 景色と 霧の濃さ (BUS.stops の 8 と、町)
   ============================================================ */
var STOP_LOOK = [
  { fog: 0.86, mix: 0.10, veil: 0.10 },   /* つり橋 : すいた朝の霧 */
  { fog: 0.74, mix: 0.18, veil: 0.05 },   /* 茶畑 : いちばんすかすか */
  { fog: 1.02, mix: 0.05, veil: 0.08 },   /* 古い校舎 */
  { fog: 1.26, mix: 0.14, veil: 0.13 },   /* ダム */
  { fog: 1.12, mix: 0.07, veil: 0.09 },   /* 神社の石段 */
  { fog: 1.46, mix: 0.20, veil: 0.16 },   /* トンネル : いちばん濃い */
  { fog: 1.04, mix: 0.09, veil: 0.08 },   /* 水車小屋 */
  { fog: 0.90, mix: 0.24, veil: 0.05 }    /* 山の駅 */
];
var TOWN_LOOK = { fog: 0.28, mix: 0.82, veil: 0.02 };   /* 町 : 明かりが 差す */

function lookOf(i) {
  var n = STOP_LOOK.length;
  return STOP_LOOK[((i % n) + n) % n];
}
function stopIdx() {
  if (!st.trip || !st.trip.stops) return 0;
  var v = st.trip.stops[st.stop];
  return (v == null) ? 0 : v;
}
function nextIdx() {
  if (!st.trip || !st.trip.stops) return 0;
  var v = st.trip.stops[st.stop + 1];
  return (v == null) ? -1 : v;
}
function rideLook() {
  var i = nextIdx();
  if (i < 0) return TOWN_LOOK;
  return lookOf(i);
}
function rideImgId() {
  var i = nextIdx();
  return (i < 0) ? 'town' : ('stop_' + i);
}

/* 霧の雲 (左右つなげられるよう、3 回描く) */
function makeFogTex(seed) {
  var c = document.createElement('canvas');
  c.width = 640; c.height = 320;
  var x = c.getContext('2d');
  var rnd = mulberry(seed);
  for (var i = 0; i < 30; i++) {
    var bx = rnd() * 640, by = 60 + rnd() * 200, rad = 46 + rnd() * 120;
    for (var k = -1; k <= 1; k++) {
      var g = x.createRadialGradient(bx + k * 640, by, 0, bx + k * 640, by, rad);
      g.addColorStop(0, 'rgba(255,255,255,0.55)');
      g.addColorStop(0.6, 'rgba(255,255,255,0.22)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      x.fillStyle = g;
      x.beginPath(); x.arc(bx + k * 640, by, rad, 0, TAU); x.fill();
    }
  }
  return c;
}
var FOG_A = makeFogTex(7);
var FOG_B = makeFogTex(21);

function fogBand(g, layer, now, speed, alpha, yFrac, hFrac) {
  var x = g.dx0, y = g.doorTop, w = g.doorW, h = g.sillY - g.doorTop;
  var lw = w * 1.5, lh = h * hFrac;
  var ly = y + h * yFrac;
  var off = ((now * speed) % lw + lw) % lw;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (var i = -1; i <= 1; i++) ctx.drawImage(layer, x - off + i * lw, ly, lw, lh);
  ctx.restore();
}

/* 窓の向こうの、遠くの山と木 (景色は横に流れる) */
function hillBand(x, y, w, h, worldOff, base, a1, a2, f1, f2, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y + h);
  var n = 26;
  for (var i = 0; i <= n; i++) {
    var px = x + w * i / n;
    var wx = (px + worldOff) * 0.006;
    var yy = y + h * (base + a1 * Math.sin(wx * f1) + a2 * Math.sin(wx * f2 + 1.7));
    ctx.lineTo(px, yy);
  }
  ctx.lineTo(x + w, y + h);
  ctx.closePath();
  ctx.fill();
}

/* 窓の向こうを流れる、霧の雲 */
function fogInRect(layer, x, y, w, h, off, alpha, yFrac, hFrac) {
  if (alpha <= 0.01) return;
  var tw = Math.max(40, w * 1.3);
  var o = ((off % tw) + tw) % tw;
  ctx.save();
  ctx.globalAlpha = alpha;
  for (var i = -1; i <= 1; i++) {
    ctx.drawImage(layer, x - o + i * tw, y + h * yFrac, tw, h * hFrac);
  }
  ctx.restore();
}

/* ============================================================
   2c. 戸の口の 向こうの  brightness (0〜255)
       影と まわりの 霧の 差を decide する 時に 使います。
       drawOutside の 層を、そのまま の数式で 表します。
   ============================================================ */
var BG = {
  imgA: 0.52,                                   /* 停留所の 絵を のせる 割合 */
  veil: '#eef4f3',
  veilTopA: 0.62,
  veilBotA: 0.34,
  groundC: mixHex(COL.floor, FOGP.bot, 0.35),
  groundA: 0.55,
  groundF: 0.72,
  lowVeilC: '#e8edea'
};

/* 明かりの輪の 広さと 明るさは calm で 変わる (0 = せまくて 少し暗い、3 = 広くて 明るい) */
function ringA() {
  var calm = clamp(st.calm, BUS.calm.min, BUS.calm.max);
  return 0.20 + 0.13 * calm;
}
function ringRx(g) {
  var calm = clamp(st.calm, BUS.calm.min, BUS.calm.max);
  return g.doorW * (0.20 + 0.085 * calm);
}

/* 人が 明かりの輪にはいった あとは、戸の口の 向こうが 少し 明るく えます */
function warmK() {
  if (!st.person) return 0;
  return smooth((st.t - st.S) / Math.max(0.05, TIME.hands + TIME.face));
}

/* f = 戸の口の 上 (0) から 下 (1) への 割合 */
function doorLum(f) {
  f = clamp(f, 0, 1);
  var look = lookOf(stopIdx());
  var L = lerp(relLum(FOGP.top), relLum(FOGP.bot), f);
  L = lerp(L, imgLum('stop_' + stopIdx()), BG.imgA);
  if (f > BG.groundF) {
    L = lerp(L, relLum(BG.groundC), BG.groundA * (f - BG.groundF) / (1 - BG.groundF));
  }
  L = lerp(L, relLum(BG.veil), lerp(BG.veilTopA, BG.veilBotA, f));
  if (f > 0.5) {
    L = lerp(L, relLum(BG.lowVeilC), (0.14 + 0.30 * look.veil) * (f - 0.5) / 0.5);
  }
  if (f < 0.60) {
    L = lerp(L, 250, 0.55 * look.fog * 0.30 * (1 - f / 0.60));
  }
  if (f > 0.72) {                                  /* 足もとの 明かりの輪 */
    L = lerp(L, 236, ringA() * 0.55 * (f - 0.72) / 0.28);
  }
  L = lerp(L, 238, 0.12 * warmK());                /* 輪にはいった あとの 明るさ */
  return L;
}
function doorLumY(yAbs, g) {
  var h = Math.max(1, g.sillY - g.doorTop);
  return doorLum((yAbs - g.doorTop) / h);
}

/* ============================================================
   2d. 置いてきた人 (戸の窓に 頭から胸まで 写る)
       「停留所に 立ったまま」景色だけが 遠ざかります。
       1 人目でも 2 人目でも、よい客の 時だけ 出ます。
       だめな客を 閉め出した時は、ここには 出ません
       (影が 霧の 中へ 帰る 動きは people.js の drawPerson)。
   ============================================================ */
var awayState = null;
function computeAway(g) {
  awayState = null;
  if (st.phase !== 'ride' || !st.away || !st.away.ok) return;
  var key = st.away.key;
  var c = CAST[key];
  if (!c || !IMGS[key] || !IMGS[key].ok) return;
  var pw = g.doorW * 0.5;                          /* とじた 戸の 1 枚 */
  awayState = {
    key: key,
    c: c,
    p: clamp(st.away.t / AWAY_DUR, 0, 1),
    x0: g.dx0 + pw * (0.16 + 0.68 * 0.5)
  };
}

function drawAwayIn(x, y, w, h) {
  var a = awayState;
  if (!a) return;
  var p = a.p;
  var ah0 = Math.max(12, h * 1.92);          /* 足は 窓のしたで、頭から胸までが 窓に入る */
  var ah = ah0 * (1 - 0.24 * p);
  var aw = Math.max(6, ah * aspectOf(a.key));
  var fx = a.x0 - st.scroll * 0.55;          /* 景色が 流れる 것과 同じ速さで 遠ざかる */
  var fy = y + h * 0.05 + ah0;
  if (fx + aw * 0.5 < x - 12 || fx - aw * 0.5 > x + w + 12) return;

  var alpha = 1 - smooth((p - 0.52) / 0.36);
  if (alpha <= 0.03) return;

  /* 歩かない。立ったまま、背を 很小的に 重ねるだけ */
  var bob = -ah * 0.004 * Math.sin(TAU * st.away.t / 2.4);
  var rot = DEG(0.7) * Math.sin(TAU * st.away.t / 3.1);

  var W = Math.max(8, Math.round(aw)), H = Math.max(10, Math.round(ah));
  var buf = buildFigure(a.key, W, H, { kind: 'color', reveal: 1 });
  if (buf) {
    ctx.save();
    ctx.translate(fx, fy + bob);
    ctx.rotate(rot);
    paintFigure(buf, W, H, alpha, 0);
    ctx.restore();
  }

  /* 手もとに、小さく光るスマホ (暗い中では 温かい 明かり) */
  var pw = Math.max(3, aw * 0.15);
  var ph = pw * 1.7;
  var hx = fx + aw * 0.32;
  var hy = fy + bob - ah * 0.74;
  var pulse = 0.80 + 0.20 * Math.sin(TAU * st.clock / 1.7);
  var gr = ctx.createRadialGradient(hx, hy, 0, hx, hy, pw * 2.8);
  gr.addColorStop(0, rgba(COL.lamp, 0.80 * alpha * pulse));
  gr.addColorStop(1, rgba(COL.lamp, 0));
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(hx, hy, pw * 2.8, 0, TAU); ctx.fill();
  ctx.fillStyle = rgba('#5f6367', 0.85 * alpha);
  rr(ctx, hx - pw / 2, hy - ph / 2, pw, ph, pw * 0.28); ctx.fill();
  ctx.fillStyle = rgba('#fff7e4', 0.95 * alpha);
  rr(ctx, hx - pw * 0.33, hy - ph * 0.36, pw * 0.66, ph * 0.72, pw * 0.16); ctx.fill();
  ctx.restore();
}

/* 走っている時の、窓の外の景色 (夜明け前。戸の口より すこし 暗く) */
function windowScene(x, y, w, h, off, look, fogK, withFig) {
  look = look || STOP_LOOK[0];
  var top = mixHex(FOGW.top, '#e6ece9', look.mix * 0.5);
  var bot = mixHex(FOGW.bot, '#c3cbc8', look.mix * 0.5);

  var sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, top);
  sky.addColorStop(1, bot);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  hillBand(x, y, w, h, off * 0.34, 0.60, 0.055, 0.020, 1.00, 2.30, rgba('#8fa39d', 0.34));
  hillBand(x, y, w, h, off * 0.60, 0.72, 0.040, 0.026, 1.60, 3.10, rgba('#7d918b', 0.30));

  fogInRect(FOG_A, x, y, w, h, off * 0.50 * fogK, 0.40 * look.fog, 0.06, 0.66);
  fogInRect(FOG_B, x, y, w, h, off * 0.92 * fogK, 0.28 * look.fog, 0.38, 0.58);

  var lg = ctx.createLinearGradient(x, y, x + w, y + h);
  lg.addColorStop(0, rgba(COL.lamp, 0.09));
  lg.addColorStop(1, rgba(COL.lamp, 0));
  ctx.fillStyle = lg;
  ctx.fillRect(x, y, w, h);

  ctx.fillStyle = 'rgba(240,244,241,0.20)';
  ctx.beginPath();
  ctx.moveTo(x + w * 0.06, y + h); ctx.lineTo(x + w * 0.44, y);
  ctx.lineTo(x + w * 0.56, y); ctx.lineTo(x + w * 0.18, y + h);
  ctx.closePath(); ctx.fill();

  var vg = ctx.createLinearGradient(0, y + h * 0.55, 0, y + h);
  vg.addColorStop(0, 'rgba(196,204,201,0)');
  vg.addColorStop(1, 'rgba(188,197,194,' + (0.20 + 0.26 * look.veil).toFixed(3) + ')');
  ctx.fillStyle = vg;
  ctx.fillRect(x, y + h * 0.55, w, h * 0.45);

  /* 遠ざかる人は、硝子の ひかりの 上に はっきり 描く */
  if (withFig) drawAwayIn(x, y, w, h);
}

/* ============================================================
   2e. 戸の 向こう : 停留所の 景色と 霧 (画面で いちばん 明るい 所)
   ============================================================ */
function drawOutside(g, now) {
  var look = lookOf(stopIdx());
  var x = g.dx0, y = g.doorTop, w = g.doorW, h = g.sillY - g.doorTop;
  var i;

  /* 1) 夜明け前の 空 */
  var sky = ctx.createLinearGradient(0, y, 0, y + h);
  sky.addColorStop(0, FOGP.top);
  sky.addColorStop(0.5, FOGP.mid);
  sky.addColorStop(1, FOGP.bot);
  ctx.fillStyle = sky;
  ctx.fillRect(x, y, w, h);

  /* 2) 停留所の 絵 (うすく のせて、霧を 明るく 保つ) */
  var rec = IMGS['stop_' + stopIdx()];
  if (rec && rec.ok) {
    ctx.save();
    ctx.globalAlpha = BG.imgA;
    coverDraw(rec.img, x, y, w, h);
    ctx.restore();
  }

  /* 3) 地面 */
  var gg = ctx.createLinearGradient(0, y + h * BG.groundF, 0, y + h);
  gg.addColorStop(0, alphaOf(BG.groundC, 0));
  gg.addColorStop(1, alphaOf(BG.groundC, BG.groundA));
  ctx.fillStyle = gg;
  ctx.fillRect(x, y + h * BG.groundF, w, h * (1 - BG.groundF));

  /* 4) 明るい 幕 (ここが 画面で いちばん 明るい ところ) */
  var mg = ctx.createLinearGradient(0, y, 0, y + h);
  mg.addColorStop(0, rgba(BG.veil, BG.veilTopA));
  mg.addColorStop(0.45, rgba(BG.veil, lerp(BG.veilTopA, BG.veilBotA, 0.45)));
  mg.addColorStop(1, rgba(BG.veil, BG.veilBotA));
  ctx.fillStyle = mg;
  ctx.fillRect(x, y, w, h);

  /* 5) 足もとの 霧 */
  var vgl = ctx.createLinearGradient(0, y + h * 0.50, 0, y + h);
  vgl.addColorStop(0, alphaOf(BG.lowVeilC, 0));
  vgl.addColorStop(1, alphaOf(BG.lowVeilC, 0.14 + 0.30 * look.veil));
  ctx.fillStyle = vgl;
  ctx.fillRect(x, y + h * 0.50, w, h * 0.50);

  /* 6) 奥の 霧の 雲 (2 枚を ちがう 速さで) */
  fogBand(g, FOG_A, now, 7, 0.55 * look.fog, 0.05, 0.55);

  /* 7) 足もとの、あたたかい 明かりの 輪 (calm で 広さと 明るさが 変わる) */
  lightRing(g);

  /* 8) 人が 明かりの輪にはいった あとの、やわらかい 暖色 */
  var wk = warmK();
  if (wk > 0.01) {
    var wg2 = ctx.createLinearGradient(0, y + h * 0.25, 0, y + h);
    wg2.addColorStop(0, rgba(COL.lamp, 0));
    wg2.addColorStop(1, rgba(COL.lamp, 0.13 * wk));
    ctx.fillStyle = wg2;
    ctx.fillRect(x, y + h * 0.25, w, h * 0.75);
  }

  /* 9) 近づく 人。2 人目の 前ぶれの 影は、いちばん 奥に 描きます。
        2 人目の 番のあいだは、1 人目が 乗りこむ 絵を 奥に 描き、
        2 人目の 顔と 手がかりを かくさないように します。 */
  if (st.turn === 1) drawPreShadow(g);
  var enterBehind = !!(st.enter && st.turn === 2);
  if (enterBehind) drawEnterFig(g);
  if (st.person) {
    var c = CAST[st.pkey];
    var step = gaitStep(st.pkey);
    var ach = approach(g, st.t, st.S, clearAt(), deadline());
    if (c && isRunning() && st.phase === 'stop' && st.t <= st.S) drawDust(g, ach, step);
    drawPerson(g);
    if (c && isRunning() && st.phase === 'stop') drawWaitWord(g, ach);
  }
  if (st.ro && st.roKey) drawLeaving(g);
  /* 2 人目の 番の 始め : 1 人目が 手前へ 大きくなり、車内へ 消える 0.4 秒 */
  if (!enterBehind) drawEnterFig(g);

  /* 10) 手前の 霧の 雲 (上の 一部分だけ。人の 影の 差を 消さない 範囲)。
        輪にはいってからは だんだん 薄くして、clearAt には 頭の 上まで
        どこが 停留所でも 同じく はっきり 見えるように します。 */
  var clearK = fogClearK();
  fogBand(g, FOG_B, now, 13, 0.26 * (1 - 0.70 * clearK), 0.00, 0.30);

  var tgA = 0.55 * (1 - 0.75 * clearK);
  var tg = ctx.createLinearGradient(0, y, 0, y + h * 0.26);
  tg.addColorStop(0, alphaOf(BG.veil, tgA));
  tg.addColorStop(1, alphaOf(BG.veil, 0));
  ctx.fillStyle = tg;
  ctx.fillRect(x, y, w, h * 0.26);
}
