/* 霧のバス : 近づいてくる人・影・霧のとけ方・明かりの輪・札。
   影から 足 → 手 → 顔 の順にはっきりえる 人の かたちと、
   絵を 1 枚 加工して 出す 道具 (buildFigure など) だけを ここに 置きます。
   影と まわりの 霧の 差は t = 1.0 秒で 18 以上 / S の 半分で 35 以上 /
   S の 直前で 60 以上。輪にはいったあとは 足 → 手 → 顔 の順に 色が 出ます。
   clearAt (S + time.face) には 絵の 上まで 全部、本当の 色ではっきり えます。
   とけていない所は、S の 直前と同じ 濃さの 暗い 影のまま (白くは しません)。
   足もとの 高さは t = 0 で 戸の口の 上から 62% より 下に あり、
   deadline で 戸の口の下の端に 着きます。1 度も 止まらずに 近づき続けます。
   1 人目が 乗ったあとの 2 人目の 番は、番の 始めに F の 60% から 始まります。
   2 人目が 来る 停留所では、1 人目の S から 後ろに 前ぶれの 影が 見え、
   1 人目の 番が 終わるまで 消えません (説明の 3-2)。
   札 (BUS.tags) と glow も、体と いっしょに 絵の 上からの 割合で 動かします。 */
'use strict';
var sA = document.createElement('canvas'); var sctx = sA.getContext('2d');
var sB = document.createElement('canvas'); var sctxB = sB.getContext('2d');
sA.width = 8; sA.height = 8;
sB.width = 8; sB.height = 8;
var MASKS = {};
var figW = 0, figH = 0, figPad = 0;

function ensureScratch(w, h) {
  if (sA.width < w || sA.height < h) {
    sA.width = Math.max(sA.width, w);
    sA.height = Math.max(sA.height, h);
  }
  if (sB.width < w || sB.height < h) {
    sB.width = Math.max(sB.width, w);
    sB.height = Math.max(sB.height, h);
  }
}

function maskOf(id) {
  if (MASKS[id]) return MASKS[id];
  var rec = IMGS[id];
  if (!rec || !rec.ok) return null;
  var c = document.createElement('canvas');
  c.width = rec.img.naturalWidth || 1;
  c.height = rec.img.naturalHeight || 1;
  var x = c.getContext('2d');
  x.drawImage(rec.img, 0, 0);
  x.globalCompositeOperation = 'source-in';
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, c.width, c.height);
  MASKS[id] = c;
  return c;
}

/* 絵の 高さ (戸の口の 高さの 割合)。一番近い時 F = min(0.92 × height, 0.96) */
function figRatio(c, four) {
  var hh = four ? (c.height4 || 0.72) : (c.height || 1);
  return Math.min(0.92 * hh, 0.96);
}

/* 札 (BUS.tags)。影の 時間には 見えず、S + time.hands から 見え始めます。
   高さは 絵の 高さの BUS.tagSize 倍。鏡と 終わりの 町でも 付けます。 */
Object.keys(BUS.tags || {}).forEach(function (k) {
  var tg = BUS.tags[k];
  if (tg && tg.img) addImg('tag_' + k, tg.img);
});

function tagImgOf(tag) {
  if (!tag) return null;
  var rec = IMGS['tag_' + tag];
  if (!rec || !rec.ok) return null;
  return rec.img;
}

/* 札を 1 枚 描く。原点が 足もと・本体は 上 の 変換の 中に 入れます。
   dw / dh = 絵の 幅と 高さ。tagAt は 絵の中の 割合 (上から)。 */
function paintTagAt(key, tag, dw, dh, alpha) {
  if (!tag || alpha <= 0.02 || dh <= 0 || dw <= 0) return;
  var c = CAST[key];
  if (!c || !c.tagAt) return;
  var img = tagImgOf(tag);
  if (!img) return;
  var th = Math.max(6, dh * BUS.tagSize);
  var x = (c.tagAt[0] - 0.5) * dw;
  var y = -dh + c.tagAt[1] * dh;
  ctx.save();
  ctx.globalAlpha = ctx.globalAlpha * clamp(alpha, 0, 1);
  ctx.drawImage(img, x - th / 2, y - th / 2, th, th);
  ctx.strokeStyle = 'rgba(255,252,244,0.34)';
  ctx.lineWidth = Math.max(1, th * 0.045);
  ctx.strokeRect(x - th / 2, y - th / 2, th, th);
  ctx.restore();
}

/* 絵を 1 枚 加工して 出す。kind:'mask' (color, tintHead, blur) = 影 /
   kind:'color' (reveal = 下から とけた 割合) = 姿。 */
function buildFigure(id, W, H, o) {
  var rec = IMGS[id];
  if (!rec || !rec.ok) return null;
  var pad = Math.max(3, Math.round(Math.max(W, H) * 0.05));
  var sw = W + pad * 2, sh = H + pad * 2;
  var isMask = (o.kind === 'mask');
  var buf = isMask ? sA : sB;
  var s = isMask ? sctx : sctxB;
  ensureScratch(sw, sh);
  s.setTransform(1, 0, 0, 1, 0, 0);
  s.globalAlpha = 1;
  s.globalCompositeOperation = 'source-over';
  s.clearRect(0, 0, sw, sh);
  if (isMask) {
    var m = maskOf(id);
    if (!m) return null;
    s.drawImage(m, 0, 0, m.width, m.height, pad, pad, W, H);
    s.globalCompositeOperation = 'source-in';
    s.fillStyle = o.color || COL.shadowNear;
    s.fillRect(0, 0, sw, sh);
    if (o.tintHead) {                 /* gait 'head' : 上の 45% だけ 先に 濃く */
      s.globalCompositeOperation = 'source-atop';
      s.fillStyle = o.tintHead;
      s.fillRect(0, 0, sw, pad + H * 0.45);
    }
    s.globalCompositeOperation = 'source-over';
  } else {
    s.drawImage(rec.img, 0, 0, rec.img.naturalWidth || 1, rec.img.naturalHeight || 1,
                pad, pad, W, H);
    var rv = (o.reveal == null) ? 1 : o.reveal;
    if (rv < 0.999) {
      rv = clamp(rv, 0, 1);
      var by = pad + H * (1 - rv);            /* ここより 下だけが 色を 出す */
      var soft = Math.max(4, H * 0.07);
      var gr = s.createLinearGradient(0, by - soft, 0, by + soft);
      gr.addColorStop(0, 'rgba(255,255,255,0)');
      gr.addColorStop(1, 'rgba(255,255,255,1)');
      s.globalCompositeOperation = 'destination-in';
      s.fillStyle = gr;
      s.fillRect(0, 0, sw, sh);
      s.globalCompositeOperation = 'source-over';
    }
  }
  figW = sw; figH = sh; figPad = pad;
  return buf;
}

function paintFigure(buf, dw, dh, alpha, blur) {
  if (!buf || alpha <= 0.012) return;
  var base = ctx.globalAlpha;
  var dx = -dw / 2 - figPad, dy = -dh - figPad;
  ctx.globalAlpha = base * alpha;
  if (blur > 0.25 && hasFilter) {
    ctx.filter = 'blur(' + blur.toFixed(2) + 'px)';
    ctx.drawImage(buf, 0, 0, figW, figH, dx, dy, figW, figH);
    ctx.filter = 'none';
  } else if (blur > 0.25) {
    for (var i = 0; i < 3; i++) {
      var o = (i + 1) * blur * 0.5;
      ctx.globalAlpha = base * alpha * 0.30;
      ctx.drawImage(buf, 0, 0, figW, figH, dx - o, dy - o, figW + 2 * o, figH + 2 * o);
    }
    ctx.globalAlpha = base * alpha * 0.60;
    ctx.drawImage(buf, 0, 0, figW, figH, dx, dy, figW, figH);
  } else {
    ctx.drawImage(buf, 0, 0, figW, figH, dx, dy, figW, figH);
  }
  ctx.globalAlpha = base;
}

/* 上 (頭から cropB まで) だけを、だれか見分けられる大きさに切り出して描く (鏡の中) */
function paintCrop(buf, cx, topY, W, H, cropB, alpha, rot, dy) {
  if (!buf || alpha <= 0.02) return;
  var ch = Math.max(2, cropB * H);
  ctx.save();
  ctx.translate(cx, topY + (dy || 0) * H);
  if (rot) ctx.rotate(rot);
  ctx.globalAlpha = ctx.globalAlpha * alpha;
  ctx.drawImage(buf, figPad, figPad, W, ch, -W / 2, 0, W, ch);
  ctx.restore();
}

/* 歩き方ごとの 1 歩の長さ */
function gaitStep(key) {
  var c = CAST[key];
  if (c && c.gait === 'slow') return TIME.step * 1.5;
  return isRunning() ? TIME.runStep : TIME.step;
}

/* alt の 2 枚を ぱっと 入れかえる 時だけ true。
   shadow = [始まり, 秒, 回数] / clear = [秒, 間] */
function altOn(key, t) {
  var c = CAST[key];
  if (!c || !c.alt) return false;
  var a = c.alt, S = st.S;
  if (a.shadow && t < S) {
    var dur = a.shadow[1] || 0.2, n = a.shadow[2] || 1, st0 = S * (a.shadow[0] || 0);
    if (t < st0 || dur <= 0) return false;
    var per = dur * 2;
    var idx = Math.floor((t - st0) / per);
    if (idx >= n) return false;
    return ((t - st0) - idx * per) < dur;
  }
  if (a.clear) {
    var cA = clearAt();
    if (t < cA) return false;
    var d2 = a.clear[0] || 0.2, g2 = a.clear[1] || 0.2;
    if (d2 <= 0) return false;
    var p2 = d2 + g2;
    return (((t - cA) % p2)) < d2;
  }
  return false;
}
function imgOf(key) {
  if (altOn(key, st.t)) return key + '_alt';
  return key;
}

/* 影の 濃さ (説明の 5 の 数)。
   影と まわりの 霧の 差は、1.0 秒で 18 以上 / S の 半分で 35 以上 /
   S の 直前で 60 以上 を、ゆとりを もって 満たします。 */
function shadowDiff(t, S) {
  var u = clamp(t / Math.max(0.05, S), 0, 1);
  return 16 + 88 * Math.pow(u, 0.85);
}
/* 色相 (shadowFar → shadowNear) を 保ったまま、明るさ lum に あわせる */
function shadowColorAt(pe, lum) {
  var f = clamp(pe, 0, 1);
  var a = hex2rgb(COL.shadowFar), b = hex2rgb(COL.shadowNear);
  var rgb = [lerp(a[0], b[0], f), lerp(a[1], b[1], f), lerp(a[2], b[2], f)];
  return tintLumColor(rgb, lum);
}
/* 影の 濃さの進み方 (遠い = ぼけてうすい、近い = くっきり濃い) */
function peOf() {
  return clamp(st.t / Math.max(0.05, st.S), 0, 1);
}
/* 影のまわりの 霧の 明るさ (体の 上から 下まで 5 か所を 平均) */
function bodyLum(g, feetY, dh) {
  var y0 = feetY - dh, s = 0, i;
  for (i = 0; i < 5; i++) s += doorLumY(y0 + dh * ((i + 0.5) / 5), g);
  return s / 5;
}

/* 遠くから歩いてくる進み方。1 人目の 番 : t=0 で 22%、S で 65%、clearAt で 80%、
   deadline で 100%。1 人目が 乗ったあと (番の 始めに 60%)、閉め出したあとは 22% から。
   1 度も 止まらずに、ずっと 近づき続けます。 */
function approachStart() {
  return (st.turn === 2 && st.pmode === 'board') ? 0.60 : 0.22;
}
function softStep(u) { u = clamp(u, 0, 1); return 0.66 * u + 0.34 * (u * u * (3 - 2 * u)); }
function approachFrac(t, S, cA, dL) {
  var f0 = approachStart();
  var f1 = (f0 >= 0.5) ? 0.66 : 0.65;
  if (t <= 0) return f0;
  if (t <= S) return lerp(f0, f1, softStep(t / Math.max(0.05, S)));
  if (t <= cA) return lerp(f1, 0.80, softStep((t - S) / Math.max(0.05, cA - S)));
  return lerp(0.80, 1.00, softStep((t - cA) / Math.max(0.05, dL - cA)));
}
/* 足もとの 高さ (戸の口の 上からの 割合)。t = 0 では 62% より 下の 道を 歩いて
   見える 所から 始め、deadline で 戸の口の下の端 (100%) に 着きます。 */
function footFrac(t, S, cA, dL) {
  var f0 = approachStart();
  var s0 = (f0 >= 0.5) ? 0.740 : 0.632;
  var q = clamp((approachFrac(t, S, cA, dL) - f0) / Math.max(0.001, 1 - f0), 0, 1);
  return s0 + (1 - s0) * (0.78 * q + 0.22 * (q * q * (3 - 2 * q)));
}
function approach(g, t, S, cA, dL) {
  var frac = approachFrac(t, S, cA, dL);
  var fp = footFrac(t, S, cA, dL);
  var hz = g.groundY - g.doorH * 0.56;
  return { frac: frac, fp: fp, hz: hz, feetY: g.doorTop + g.doorH * fp };
}

/* 2 人目の 前ぶれ (説明の 3-2)。
   1 人目の S から、戸の口の 真ん中から 右か 左へ 幅の 3 割ほど ずれた 所に、
   大きさが S で F の 45%、1 人目の deadline で 60% の 影が 見える (色は 出さず、
   霧との 差は 30 以上)。1 人目の 番が 終わるまで 消えません。
   kind が '影が重なる' の時は、影の時間の 始めから 1 人目の 影と 少し 重なって
   いっしょに 歩きます (横に 体の幅の 5.8 割、大きさは 9 割)。頭が 2 つ あり、
   2 人だと 分かります。1 人目の S から 0.4 秒で、上の 前ぶれの 場所へ 分かれます。
   2 人目の 番になると、影は いた 場所から 真ん中へ とぎれずに 動いて 近づきます。 */
var PRE_OFF = 0.30;        /* 戸の口の 中心から ずらす 幅の 割合 */
var PRE_S0 = 0.45, PRE_S1 = 0.60;
var PRE_SPLIT = 0.40;      /* 重なる 影が 分かれる 長さ (秒) */
var PRE_FOOT0 = 0.60, PRE_FOOT1 = 0.70;
var PRE_MOVE = 0.55;       /* 番の 始めに 真ん中へ 来る 長さ (秒) */
var PRE_GAP = 0.58;        /* 重なる時、横に ずらす 体の幅の 割合 */

function secondKind() {
  var s = (st.trip && hasSecond(st.stop)) ? secondAt(st.stop) : null;
  return s ? (s.kind || '') : '';
}
/* ずらす 側 : 停留所の 番号で 決めます (同じ 旅なら いつも 同じ側) */
function secondSide() {
  return ((st.stop % 2) === 0) ? 1 : -1;
}
/* 戸の口の 中心だけが 動く 一時的な g。figDraw は dx0 / doorW / doorH だけを 使います。 */
function doorShift(g, off) {
  if (!off) return g;
  var q = Object.create(g);
  q.dx0 = g.dx0 + off;
  q.dx1 = g.dx1 + off;
  return q;
}
/* 2 人目の 番のあいだ : 影の x ずらし (いた 場所から 真ん中へ、とぎれずに) */
function preX(g) {
  if (st.pmode === 'knock') return 0;      /* 閉じた戸のあと : 霧の奥から 真ん中へ 来る */
  var off = secondSide() * g.doorW * PRE_OFF;
  var k = smooth(clamp(st.t / PRE_MOVE, 0, 1));
  return off * (1 - k);
}

/* 前ぶれの 影の 今の 形。1 人目の 番のあいだだけ { key, F, frac, x, feetF, dh, u, over } */
function preState(g) {
  if (st.turn !== 1 || !st.person) return null;
  if (st.phase === 'title' || st.phase === 'end') return null;
  if (!hasSecond(st.stop)) return null;
  var sec = secondAt(st.stop);
  if (!sec || !sec.id) return null;
  var c = CAST[sec.id];
  var rec = IMGS[sec.id];
  if (!c || !rec || !rec.ok) return null;
  var S = st.S, t = st.t, cA = clearAt(), dL = deadline();
  var over = (sec.kind === '影が重なる');
  if (t < S && !over) return null;
  var side = secondSide();
  var F = figRatio(c, false);
  var F1 = 1.0;
  if (CAST[st.pkey]) F1 = figRatio(CAST[st.pkey], false);
  var ach = approach(g, t, S, cA, dL);
  var u = clamp(t / Math.max(0.05, S), 0, 1);
  var offX = side * g.doorW * PRE_OFF;
  var asp1 = aspectOf(st.pkey);
  var h, x, feetF;
  if (over && t < S) {
    /* 1 人目の 影に 少し 重なって、いっしょに 歩く (頭が 2 つ 見える 幅に ずらす) */
    h = 0.90 * F1 * ach.frac;
    x = side * (h * g.doorH * asp1) * PRE_GAP;
    feetF = ach.fp;
  } else {
    var k = softStep(clamp((t - S) / Math.max(0.05, dL - S), 0, 1));
    var hPre = F * lerp(PRE_S0, PRE_S1, k);
    var feetB = lerp(PRE_FOOT0, PRE_FOOT1, k);
    if (over) {
      var e = smooth(clamp((t - S) / PRE_SPLIT, 0, 1));
      var achS = approach(g, S, S, cA, dL);
      var hS = 0.90 * F1 * achS.frac;
      h = lerp(hS, hPre, e);
      x = lerp(side * (hS * g.doorH * asp1) * PRE_GAP, offX, e);
      feetF = lerp(achS.fp, feetB, e);
    } else {
      h = hPre; x = offX; feetF = feetB;
    }
  }
  if (!(h > 0.001)) return null;
  return { key: sec.id, F: F, frac: h / F, x: x, feetF: feetF, dh: h * g.doorH, u: u, over: over };
}

/* 前ぶれの 影を 描く (1 人目より 奥。色は 出しません) */
function drawPreShadow(g) {
  var s = preState(g);
  if (!s) return;
  var gh = doorShift(g, s.x);
  var feetY = g.doorTop + g.doorH * s.feetF;
  var bg = bodyLum(gh, feetY, s.dh);
  var need = 46 + 12 * s.u;                     /* 前ぶれは 30 以上 */
  var pe = clamp(0.34 + 0.34 * s.u, 0, 1);
  var col = shadowColorAt(pe, clamp(bg - need, 6, 250));
  var blur = Math.max(0.8, s.dh * lerp(0.048, 0.020, s.u));
  var stp = gaitStep(s.key);
  var bob = -s.dh * 0.004 * Math.sin(TAU * st.clock / 2.6 + s.x * 0.02);
  var rot = 0;
  if (s.over && st.t < st.S) {
    var osc = Math.sin(Math.PI * ((st.t + stp * 0.44) / Math.max(0.05, stp)));
    bob += -0.010 * s.dh * Math.abs(osc);
    rot = DEG(1.5) * osc;
  }
  figDraw(s.key, s.F, s.frac, gh, feetY, bob, rot, 1,
          { kind: 'mask', color: col, blur: blur });
}

/* 足もとの、あたたかい 明かりの 輪 (calm で 広さと 明るさが 変わる) */
function lightRing(g) {
  var cx = g.dx0 + g.doorW / 2, gy = g.groundY;
  var calm = clamp(st.calm, BUS.calm.min, BUS.calm.max);
  var rx = g.doorW * (0.20 + 0.085 * calm);   /* 0 : せまくて 少し暗い / 3 : 広くて 明るい */
  var ry = rx * 0.32;
  var a = 0.20 + 0.13 * calm;
  var wk = warmK();
  var gr = ctx.createRadialGradient(cx, gy, 0, cx, gy, rx);
  gr.addColorStop(0, rgba(COL.lamp, Math.min(0.85, a + 0.16 + 0.10 * wk)));
  gr.addColorStop(0.55, rgba(COL.morning, a * 0.62));
  gr.addColorStop(1, rgba(COL.morning, 0));
  ctx.save();
  ctx.translate(cx, gy); ctx.scale(1, ry / rx); ctx.translate(-cx, -gy);
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(cx, gy, rx, 0, TAU); ctx.fill();
  ctx.restore();
  var wash = ctx.createLinearGradient(0, gy - g.doorH * 0.55, 0, gy);
  wash.addColorStop(0, rgba(COL.lamp, 0));
  wash.addColorStop(1, rgba(COL.lamp, 0.05 + 0.035 * calm + 0.05 * wk));
  ctx.fillStyle = wash;
  ctx.fillRect(g.dx0, gy - g.doorH * 0.55, g.doorW, g.doorH * 0.55);
}

/* 足もとに小さな土けむり (走ってくる人のあいだだけ) */
function drawDust(g, ach, step) {
  var t = st.t;
  var u = t / step;
  var n = Math.floor(u);
  var life = step * 2.0;
  ctx.save();
  for (var k = n; k > n - 3; k--) {
    if (k < 0) break;
    var age = t - k * step;
    if (age < 0 || age > life) continue;
    var q = age / life;
    var a = 0.26 * (1 - q) * (1 - q);
    if (a <= 0.012) continue;
    var r = g.doorH * (0.011 + 0.030 * q) * ach.frac;
    var side = (k % 2) ? 1 : -1;
    var ox = side * g.doorH * 0.028 * ach.frac + Math.sin(k * 2.3) * g.doorH * 0.010 * ach.frac;
    var cx = g.dx0 + g.doorW * 0.5 + ox;
    var cy = ach.feetY - r * 0.4 - q * g.doorH * 0.016 * ach.frac;
    ctx.globalAlpha = a;
    ctx.fillStyle = '#b9ae97';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, TAU); ctx.fill();
    ctx.globalAlpha = a * 0.65;
    ctx.beginPath(); ctx.arc(cx + side * r * 0.8, cy - r * 0.35, r * 0.72, 0, TAU); ctx.fill();
  }
  ctx.restore();
}

/* 戸の外に「待って」の小さな字を 1 度だけ */
function drawWaitWord(g, ach) {
  var S = st.S, t = st.t;
  var t0 = S * 0.06, t1 = S * 0.86;
  if (t < t0 || t > t1) return;
  var a = smooth((t - t0) / 0.30) * (1 - smooth((t - (t1 - 0.42)) / 0.42));
  if (a <= 0.03) return;
  var fs = Math.max(10, Math.min(g.doorH * 0.070, g.doorW * 0.11));
  var dh = g.doorH * 0.94 * ach.frac;
  var cy = ach.feetY - dh - fs * 0.95;
  cy = Math.max(g.doorTop + fs * 0.95, cy);
  ctx.save();
  ctx.globalAlpha = a;
  ctx.font = '600 ' + Math.round(fs) + 'px ' + FONT;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  var tw = ctx.measureText('待って').width;
  var hw = tw / 2 + fs * 0.42;
  var cx = clamp(g.dx0 + g.doorW * 0.5, g.dx0 + hw + 2, g.dx1 - hw - 2);
  ctx.fillStyle = 'rgba(255,252,244,0.80)';
  rr(ctx, cx - hw, cy - fs * 0.74, hw * 2, fs * 1.48, fs * 0.44);
  ctx.fill();
  ctx.strokeStyle = 'rgba(150,130,95,0.30)';
  ctx.lineWidth = Math.max(1, fs * 0.06);
  rr(ctx, cx - hw, cy - fs * 0.74, hw * 2, fs * 1.48, fs * 0.44);
  ctx.stroke();
  ctx.fillStyle = '#6d5c48';
  ctx.fillText('待って', cx, cy);
  ctx.restore();
}

/* glow : 影の時間から、霧ごしに ぼんやり 明かりが 見える。
   絵の 中の glow.at (上からの 割合) の 所に 重なり、体と いっしょに 動きます。
   原点は 足もと (cx, feetY)。 rot は 体と 同じ 揺れです。 */
function drawGlowAt(key, cx, feetY, dw, dh, alpha, rot) {
  var c = CAST[key];
  if (!c || !c.glow || alpha <= 0.02 || dh <= 0 || dw <= 0) return;
  var gl = c.glow, at = gl.at || [0.5, 0.2];
  var x = (at[0] - 0.5) * dw;
  var y = -dh + at[1] * dh;                 /* 足もとを 0 とした 絵の 中の 位置 */
  var col = gl.color || COL.lamp;
  var a = alpha * 0.46;
  var r = Math.max(5, (gl.r || 0.12) * dh * 1.45);
  ctx.save();
  ctx.translate(cx, feetY);
  if (rot) ctx.rotate(rot);
  var gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, rgba(col, Math.min(0.80, a)));
  gr.addColorStop(0.45, rgba(col, a * 0.36));
  gr.addColorStop(1, rgba(col, 0));
  ctx.fillStyle = gr;
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
  var r2 = Math.max(2.5, r * 0.30);          /* ちょうちんの 真ん中の つよい 明かり */
  var gr2 = ctx.createRadialGradient(x, y, 0, x, y, r2);
  gr2.addColorStop(0, rgba('#fff3e2', Math.min(0.72, a * 1.05)));
  gr2.addColorStop(1, rgba('#fff3e2', 0));
  ctx.fillStyle = gr2;
  ctx.beginPath(); ctx.arc(x, y, r2, 0, TAU); ctx.fill();
  ctx.restore();
}

/* 1 人を描く。opt = { kind, color, tintHead, reveal, blur } */
function figDraw(id, F, frac, g, feetY, bob, rot, alpha, opt) {
  if (!id || alpha <= 0.012) return 0;
  var rec = IMGS[id];
  if (!rec || !rec.ok) return 0;
  var dh = g.doorH * F * frac;
  var dw = dh * aspectOf(id);
  var maxW = g.doorW * 0.99;                 /* 戸の口の 外へは み出しません */
  if (dw > maxW) { dw = maxW; dh = dw / aspectOf(id); }
  var W = Math.max(6, Math.round(dw)), H = Math.max(6, Math.round(dh));
  var buf = buildFigure(id, W, H, opt);
  if (!buf) return 0;
  ctx.save();
  ctx.translate(g.dx0 + g.doorW * 0.5, feetY + (bob || 0));
  if (rot) ctx.rotate(rot);
  paintFigure(buf, dw, dh, alpha, opt.blur || 0);
  ctx.restore();
  return dh;
}

/* 輪にはいってから、足 → 手 → 顔 の順に とけて いく 割合 (下からの 割合)。
   S から clearAt までの あいだで、同じ 割合で 進みます。
   S で 足もと、S + time.hands までで 手と腰まで、clearAt には 1.0 になります。 */
function revealSpan() {
  return Math.max(0.05, clearAt() - st.S);
}
function revealHandSpan() {
  return revealSpan() * clamp(TIME.hands / Math.max(0.05, TIME.face), 0.2, 0.9);
}
function revealFrac(t, S, cA) {
  var span = Math.max(0.05, (cA == null) ? (S + TIME.face) : (cA - S));
  var h = clamp(TIME.hands / Math.max(0.05, TIME.face), 0.2, 0.9);
  var u = clamp((t - S) / span, 0, 1);
  var a = smooth(u / h);
  var b = smooth((u - h) / Math.max(0.05, 1 - h));
  var v = 0.05 + 0.95 * (0.46 * a + 0.54 * b);
  return (v >= 0.9995) ? 1 : clamp(v, 0, 1);
}
/* 手前の 霧が ひく 割合 (clearAt では 頭の 上まで はっきり) */
function fogClearK() {
  if (!st.person) return 0;
  var span = revealSpan();
  var h = revealHandSpan();
  return smooth((st.t - (st.S + h)) / Math.max(0.05, span - h));
}

/* いま 近づいてくる 1 人 */
function drawPerson(g) {
  var key = st.pkey;
  if (!key) return;
  if (st.phase === 'knock') return;         /* 戸が とじたままの 間 */
  var c = CAST[key];
  if (!c) return;
  /* 2 人目の 番 : 前ぶれの 影が いた 場所から 真ん中へ、とぎれずに 動きます */
  if (st.turn === 2) g = doorShift(g, preX(g));
  var S = st.S, t = st.t;
  var step = gaitStep(key);
  var ach = approach(g, t, S, clearAt(), deadline());
  var pe = peOf();
  var walk = 1 - smooth((t - S) / 0.32);
  var runK = isRunning() ? 1 : 0;
  var u = t / Math.max(0.05, step);
  var osc = Math.sin(Math.PI * u);
  var F = figRatio(c, false);
  var frac = ach.frac, feetY = ach.feetY, mul = 1, onlyShadow = false;
  var dh = g.doorH * F * frac;
  var bob = -0.012 * dh * Math.abs(osc) * walk * (1 + 0.9 * runK);
  var rot = DEG(1.5 + 1.1 * runK) * osc * walk;
  if (c.gait === 'hop') {                     /* 0.5 秒ごとに、背の 8% だけ はねる */
    var hp = (t % 0.5) / 0.5;
    bob -= dh * 0.08 * 4 * hp * (1 - hp);
  }
  if (st.phase === 'closing') {
    if (st.outcome === 'left' && st.person && !st.person.ok) {
      /* だめな客を 閉め出した : 影が、霧の 中へ 帰る */
      var e2 = smooth(st.pt / (TIME.doorClose * 1.15));
      var k2 = lerp(1, 0.46, e2);
      frac = ach.frac * k2;
      feetY = ach.hz + (ach.feetY - ach.hz) * k2;
      mul = 1 - smooth((e2 - 0.28) / 0.72);
      onlyShadow = true;
      dh = g.doorH * F * frac;
      bob = -0.010 * dh * Math.abs(osc);
      rot = DEG(1.5) * osc;
    } else {
      var q = smooth(st.pt / TIME.doorClose);
      var k3 = lerp(1, 0.94, q);
      frac = ach.frac * k3;
      feetY = ach.hz + (ach.feetY - ach.hz) * k3;
      dh = g.doorH * F * frac;
    }
  } else if (st.phase === 'caught') {
    feetY += g.doorH * 0.01 * smooth(st.pt / TIME.catchHold);
  } else if (st.phase === 'board') {
    var q2 = smooth(st.pt / TIME.doorClose);
    frac = ach.frac * (1 + 0.20 * q2);
    feetY = ach.feetY + g.doorH * 0.05 * q2;
    dh = g.doorH * F * frac;
    if (q2 > 0.45) mul *= 1 - smooth((q2 - 0.45) / 0.55);
  }
  if (mul <= 0.02) return;
  var id = imgOf(key);
  var rev = onlyShadow ? 0 : revealFrac(t, S, clearAt());
  var showColor = onlyShadow ? 0 : smooth((t - S) / 0.26);
  /* 影の 濃さ : 影と 霧の 差を 説明の 数で 決める */
  var dNeed = shadowDiff(Math.min(t, S), S);
  var aBase = lerp(0.72, 1.00, pe);                 /* 遠い = うすく、近い = くっきり */
  var bgL = bodyLum(g, feetY, dh);
  var Lt = clamp(bgL - dNeed / aBase, 8, 250);
  var tintCol = shadowColorAt(pe, Lt);
  var blur = dh * lerp(0.055, 0.005, pe);
  /* gait 'head' : 絵の 上の 45% の影が、下より 0.8 秒 早く 濃く なる */
  var tintHead = null;
  if (c.gait === 'head' && t <= S) {
    var pe2 = clamp((t + 0.8) / Math.max(0.05, S), 0, 1);
    if (pe2 > pe + 0.01) {
      tintHead = shadowColorAt(pe2, clamp(bgL - shadowDiff(pe2 * S, S) / aBase, 6, 250));
    }
  }
  /* gait 'stand' : S − 0.5 秒までは 4 本足 (img4)、そこで 立ち上がる */
  var fourMul = 0, standMul = 1, F4 = F;
  if (c.gait === 'stand' && c.img4) {
    var r0 = Math.max(0.2, S - 0.5);
    var rise = smooth((t - r0) / 0.5);
    fourMul = 1 - rise;
    standMul = rise;
    F4 = figRatio(c, true);
  }
  var dhMain = 0;
  var shOpt = { kind: 'mask', color: tintCol, tintHead: tintHead, blur: blur };
  if (fourMul > 0.01) {
    dhMain = figDraw(key + '_4', F4, frac, g, feetY, bob, rot, mul * fourMul, shOpt) || dhMain;
  }
  if (standMul > 0.01) {
    dhMain = figDraw(id, F, frac, g, feetY, bob, rot, mul * standMul, shOpt) || dhMain;
  }
  if (showColor > 0.02) {
    /* とけた 所だけが 本音を 出す。とけていない 所は 上の 暗い 影のまま。 */
    dhMain = figDraw(id, F, frac, g, feetY, bob, rot, mul * showColor,
                     { kind: 'color', reveal: rev, blur: 0 }) || dhMain;
  }
  if (!dhMain) dhMain = g.doorH * F * frac;
  /* 札 : 影の 時間には 見えず、S + hands の 所から 見えてくる 所から 出ます */
  var gu = st.person;
  var tagA = 0;
  var tTag = st.S + revealHandSpan();
  if (!onlyShadow && gu && gu.tag && t >= tTag) {
    var atTop = (c.tagAt) ? c.tagAt[1] : 0.5;
    var fadeT = Math.max(0.12, revealSpan() * 0.40);
    tagA = smooth((t - tTag) / fadeT) *
           clamp((rev - (1 - atTop) + 0.22) / 0.22, 0, 1) *
           clamp(mul + 0.15, 0, 1);
  }
  if (tagA > 0.02) {
    var dwM = dhMain * aspectOf(id);
    ctx.save();
    ctx.translate(g.dx0 + g.doorW * 0.5, feetY + (bob || 0));
    if (rot) ctx.rotate(rot);
    paintTagAt(key, gu.tag, dwM, dhMain, tagA);
    ctx.restore();
  }
  var gl = (onlyShadow || t < S) ? (0.55 + 0.45 * pe) : 0.35;
  drawGlowAt(key, g.dx0 + g.doorW * 0.5, feetY + (bob || 0),
             dhMain * aspectOf(id), dhMain, gl * Math.min(1, mul + 0.2), rot);
  st.figH = dhMain / Math.max(1, view.h);
}

/* 降りてもらう : 戸が ひらき、その人が 降りて 霧の 中へ 帰る (1.6 秒の うちの 0.42〜1.32) */
function drawLeaving(g) {
  var key = st.roKey;
  var c = CAST[key];
  if (!c) return;
  var q = (st.roT - 0.42) / 0.90;
  if (q <= 0) return;
  var e = smooth(clamp(q, 0, 1));
  var hz = g.groundY - g.doorH * 0.56;
  var fr = lerp(1, 0.28, e);
  var feetY = hz + (g.sillY - hz) * fr;
  var alpha = 1 - smooth((q - 0.28) / 0.72);
  if (alpha <= 0.02) return;
  var step = TIME.step;
  var osc = Math.sin(Math.PI * st.roT / Math.max(0.05, step));
  var F = figRatio(c, false);
  var dh = g.doorH * F * fr;
  var bob = -0.012 * dh * Math.abs(osc);
  var rot = DEG(1.5) * osc;
  var ax = g.dx0 + g.doorW * 0.5 - g.doorW * (0.05 + 0.18 * e);
  ctx.save();
  ctx.translate(ax, 0);
  ctx.translate(-(g.dx0 + g.doorW * 0.5), 0);
  figDraw(key, F, fr, g, feetY, bob, rot, alpha, { kind: 'color', reveal: 1, blur: 0 });
  ctx.restore();
  if (st.roTag) {
    ctx.save();
    ctx.translate(ax, feetY + bob);
    ctx.rotate(rot);
    paintTagAt(key, st.roTag, dh * aspectOf(key), dh, alpha);
    ctx.restore();
  }
}
