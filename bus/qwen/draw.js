/* 霧のバス : 絵を描く時の 共通の道具 と、1 画面をまとめる所。
   夜明け前の 薄暗い 車内と、画面で いちばん 明るい 戸口の 霧の 色を ここに 決めます。
   共通の数と色、絵の 読み込み (旅人の 2 枚・4 本足・停留所・町)、
   色と字の道具、明るさを 測る 道具、画面の並び (geo)、
   最後に 1 度を まとめて 描く render だけを ここに 置きます。

   平均の 明るさ (0〜255) の あんてい :
     走っている時と 影の時間   85〜120
     人が 明かりの輪にはいって 顔まで 見えた時  110〜140
     始めの画面  110 以上 / 終わりの 町  150〜190                       */
'use strict';

var BUS  = window.BUS;
var TIME = BUS.time;
var COL  = BUS.colors;
var CAST = BUS.cast;
var FONT = 'system-ui, -apple-system, "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
var TAU  = Math.PI * 2;
var PUT_OFF  = 1.6;   /* 降りてもらう時の長さ (秒) */
var AWAY_DUR = 1.0;   /* 置いてきた人が、窓の外で遠ざかる長さ (秒) */
var SCROLL_V = 320;   /* 走っている時の、景色の流れる速さ (px / 秒) */
var MG = 34;          /* 上下のゆれのための、はみ出し代 */

/* --- 夜明け前の 色 ---------------------------------------------------
   戸口の 霧 (FOGP) が 画面で いちばん 明るく、窓の外 (FOGW) は
   それより すこし 暗く、車内はさらに 暗く します。
   黄色い 手すり (COL.rail)・レバー・戸口の 明かり・湯気は、
   暗い 中でも 温かくえる だけ、そのままの bright を 残します。 */
var FOGP = { top: '#dbe7ea', mid: '#c7d6da', bot: '#aebec3' };
var FOGW = { top: '#c2d1d6', bot: '#9db0b6' };

var canvas = document.getElementById('screen');
var ctx = canvas.getContext('2d');
var view = { w: 360, h: 640 };
var hasFilter = (typeof ctx.filter === 'string');

/* ============================================================
   1. 絵の読み込み (new Image → drawImage)
      旅人は 「動いた時の絵」alt が 有れば 2 枚、4 本足の絵 img4 も 読みます。
   ============================================================ */
var IMGS = {};
var imgNeed = 0, imgDone = 0;

function addImg(id, src) {
  imgNeed++;
  var im = new Image();
  var rec = { img: im, ok: false, done: false, lum: null };
  IMGS[id] = rec;
  im.onload = function () { rec.ok = true; rec.done = true; imgDone++; rec.lum = null; };
  im.onerror = function () { rec.done = true; imgDone++; };
  im.src = src;
}

Object.keys(CAST).forEach(function (k) {
  addImg(k, CAST[k].img);
  if (CAST[k].img4) addImg(k + '_4', CAST[k].img4);
  if (CAST[k].alt && CAST[k].alt.img) addImg(k + '_alt', CAST[k].alt.img);
});
BUS.stops.forEach(function (s, i) { addImg('stop_' + i, s.img); });
if (BUS.town && BUS.town.img) addImg('town', BUS.town.img);

function allReady() { return imgDone >= imgNeed; }

function aspectOf(id) {
  var rec = IMGS[id];
  if (rec && rec.ok) {
    var w = rec.img.naturalWidth || 0, h = rec.img.naturalHeight || 0;
    if (w > 0 && h > 0) return w / h;
  }
  return 0.42;
}

/* 絵の 平均の 明るさ (0〜255)。
   影と まわりの 霧の 差を decide する時に 使います (小さい 絵で 1 度だけ 測り、
   その あとは 同じ 数を 使います)。 */
var LUMC = null;
function imgLum(id) {
  var rec = IMGS[id];
  if (!rec) return 150;
  if (rec.lum != null) return rec.lum;
  if (!rec.ok) return 150;
  try {
    if (!LUMC) { LUMC = document.createElement('canvas'); LUMC.width = 24; LUMC.height = 24; }
    var x = LUMC.getContext('2d');
    x.clearRect(0, 0, 24, 24);
    x.drawImage(rec.img, 0, 0, 24, 24);
    var d = x.getImageData(0, 0, 24, 24).data;
    var s = 0, n = 0;
    for (var i = 0; i < d.length; i += 4) {
      s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      n++;
    }
    rec.lum = n ? (s / n) : 150;
  } catch (e) { rec.lum = 150; }
  return rec.lum;
}

/* ============================================================
   2. こまかい手伝い
   ============================================================ */
function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function lerp(a, b, f) { return a + (b - a) * f; }
function smooth(f) { f = clamp(f, 0, 1); return f * f * (3 - 2 * f); }
function DEG(d) { return d * Math.PI / 180; }

function rr(c, x, y, w, h, r) {
  r = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}

/* '#rrggbb' でも 'rgb(r,g,b)' でも 読めます (mixHex の 答えも そのまま 入ります) */
function hex2rgb(h) {
  h = String(h).trim();
  if (h.charAt(0) === 'r') {
    var m = h.match(/[\d.]+/g) || ['0', '0', '0'];
    return [parseInt(m[0], 10) | 0, parseInt(m[1], 10) | 0, parseInt(m[2], 10) | 0];
  }
  h = h.replace('#', '');
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgba(hex, a) {
  var c = hex2rgb(hex);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
function alphaOf(col, a) {
  var c = hex2rgb(col);
  return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')';
}
function mixHex(a, b, f) {
  var x = hex2rgb(a), y = hex2rgb(b);
  f = clamp(f, 0, 1);
  return 'rgb(' + Math.round(lerp(x[0], y[0], f)) + ',' +
                  Math.round(lerp(x[1], y[1], f)) + ',' +
                  Math.round(lerp(x[2], y[2], f)) + ')';
}
function tone(hex, f) {
  var c = hex2rgb(hex), t = (f >= 0) ? 255 : 0, k = Math.abs(f);
  return 'rgb(' + Math.round(lerp(c[0], t, k)) + ',' +
                  Math.round(lerp(c[1], t, k)) + ',' +
                  Math.round(lerp(c[2], t, k)) + ')';
}

/* 明るさ (0〜255)。影と 霧の 差を 数える 時に 使います。 */
function relLum(col) {
  var c = hex2rgb(col);
  return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
}
function lumOf(rgb) { return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]; }
/* 色相を 保ったまま、明るさだけ L に あわせる (影の 青みの 残った 灰) */
function tintLumColor(rgb, L) {
  var l = lumOf(rgb);
  var k = (l > 1) ? clamp(L / l, 0, 2.4) : 1;
  return 'rgb(' + Math.round(clamp(rgb[0] * k, 0, 255)) + ',' +
                  Math.round(clamp(rgb[1] * k, 0, 255)) + ',' +
                  Math.round(clamp(rgb[2] * k, 0, 255)) + ')';
}

function mulberry(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* 字を、おさまる大きさまで おさめる */
function fitFont(text, maxW, nominal, weight) {
  var fs = nominal, w = 0;
  weight = weight || '700';
  ctx.font = weight + ' ' + Math.max(8, Math.round(fs)) + 'px ' + FONT;
  w = ctx.measureText(text).width;
  if (w > maxW && w > 0) fs = Math.max(9, Math.floor(fs * maxW / w));
  ctx.font = weight + ' ' + Math.max(9, Math.round(fs)) + 'px ' + FONT;
  return fs;
}

/* 絵を 1 枚、そのまま はめて 描く (町と停留所の 絵の ぶん) */
function coverDraw(img, x, y, w, h) {
  var iw = img.naturalWidth || img.width, ih = img.naturalHeight || img.height;
  if (!iw || !ih) return;
  var s = Math.max(w / iw, h / ih) * 1.06;
  var dw = iw * s, dh = ih * s;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
}

/* ============================================================
   3. 画面の並び
      上 18% が 車内の 鏡、真ん中 62% が 折り戸の 口、
      下の 18% が レバーの 所。両わきは 車内の 壁・窓・黄色い 手すり。
      戸の 幅は 横長では 画面の 44%。縦長の 時は、客の 絵が
      戸の 口から はみ出さない まで ひらきます (並びは 同じ)。
   ============================================================ */
function geo() {
  var w = view.w, h = view.h, g = { w: w, h: h };
  g.mirrorH = Math.round(h * 0.18);
  g.doorH = Math.round(h * 0.62);
  g.doorTop = Math.round(g.mirrorH + h * 0.008);
  g.sillY = g.doorTop + g.doorH;
  var need = g.doorH * 0.66;                 /* いちばん 近い 客の 絵の 幅 */
  g.doorW = Math.round(clamp(need, w * 0.44, w * 0.86));
  g.dx0 = Math.round((w - g.doorW) / 2);
  g.dx1 = g.dx0 + g.doorW;
  g.groundY = Math.round(g.doorTop + g.doorH * 0.80);
  g.floorY = g.sillY;
  return g;
}

function vignette(g) {
  var gr = ctx.createRadialGradient(g.w / 2, g.h * 0.46, Math.min(g.w, g.h) * 0.28,
                                    g.w / 2, g.h * 0.5, Math.max(g.w, g.h) * 0.78);
  gr.addColorStop(0, 'rgba(40,34,20,0)');
  gr.addColorStop(1, 'rgba(40,34,20,0.20)');
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, g.w, g.h);
}

/* 終わりの 町の 平均の 明るさを 150〜190 に おさめます。
   町の 絵が 明るい ほど、静かな 暗い 幕を 厚く します (点滅は 無し)。 */
function endExposure(g) {
  if (st.phase !== 'end' || st.result !== 'arrived') return;
  var L = imgLum('town');
  var a = clamp((L - 172) / Math.max(60, L - 40), 0, 0.32);
  if (a <= 0.01) return;
  ctx.fillStyle = 'rgba(48,56,68,' + a.toFixed(3) + ')';
  ctx.fillRect(0, 0, g.w, g.h);
}

/* ============================================================
   4. 1 度を まとめて 描く
   ============================================================ */
function render(now) {
  var g = geo();
  computeAway(g);
  ctx.clearRect(0, 0, view.w, view.h);
  if (st.phase === 'title') {
    drawTitle(g, now);
  } else if (st.phase === 'end') {
    if (st.result === 'monster') drawEndMonster(g, now);
    else drawEndArrived(g, now);
  } else if (!st.trip) {
    drawTitle(g, now);
  } else {
    drawBus(g, now);
  }
  endExposure(g);
  drawMute(g);
}
