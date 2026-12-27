// 絵を描く時の共通の道具と、1 画面をまとめる所。車内放送の帯と、札の見本もここ。
// ゲームの進み方は game.js が決め、ここは「いまの様子」を絵にするだけ。
// 道具をほかの file が使うので、data.js・trips.js の次に読む。
window.BusDraw = (function () {
  'use strict';

  const BUS = window.BUS;

  const FONT = '"Hiragino Maru Gothic ProN", "BIZ UDPGothic", "Yu Gothic UI", "Meiryo", sans-serif';
  const INK = '#4a3a28';
  const BUS_BOB = 0.0045;   // バスの上下のゆれ (画面の高さの割合)
  const KNOCK_SWELL = 0.013; // 外からたたかれた戸が、手前へふくらむ割合
  const NOTICE_AFTER = 5;   // この番号の停留所 (6 か所目) を発車した後だけ、長く走り、放送が流れる
  const NOTICE_WAIT = 0.5;  // 発車してから、放送が始まるまで (秒)
  const NOTICE_LETTER = 0.046;  // 放送の字の大きさ (画面の高さの割合)
  const MOUTH_TOP = 0.185;  // 戸の口の上の端 (画面の高さの割合)。鏡のすぐ下
  const MOUTH_HIGH = 0.62;  // 戸の口の高さ (画面の高さの割合)
  const MOUTH_TALL = 1.45;  // 戸の口の高さは、横はばのこの倍まで (大きな人も横にはみ出さない)

  // 画面の並び。中身は layout が入れる。
  const L = {};

  let canvas = null;
  let ctx = null;
  let images = null;

  // 部分ごとの絵を描く所。init でつなぐ。
  let Second = null;
  let People = null;
  let Scene = null;
  let Mirror = null;
  let Cabin = null;

  // ---------- 旅の表を読む道具 ----------
  // その停留所を発車した後に走る秒
  const rideSeconds = (stop) => (stop === NOTICE_AFTER ? BUS.time.rideNotice : BUS.time.ride);

  // 旅の index 番目に着く所。12 か所の後は町。
  const stopAt = (trip, index) => (
    index < trip.stops.length ? BUS.stops[trip.stops[index]] : BUS.town
  );

  // 車内放送が始まってからの秒。流れていない時は null。
  function noticeAge(g) {
    if (g.phase !== 'ride' || g.stop !== NOTICE_AFTER) return null;
    const age = g.t - g.departT - NOTICE_WAIT;
    return age >= 0 ? age : null;
  }

  // ---------- 小さな道具 ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const smooth = (k) => {
    const x = clamp(k, 0, 1);
    return x * x * (3 - 2 * x);
  };
  const hash = (n) => {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  };
  const bump = (k) => Math.sin(Math.PI * k);

  function rgb(hex) {
    const n = parseInt(hex.slice(1), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function mix(a, b, k, alpha) {
    const p = rgb(a);
    const q = rgb(b);
    const v = p.map((x, i) => Math.round(lerp(x, q[i], k)));
    return 'rgba(' + v[0] + ',' + v[1] + ',' + v[2] + ',' + (alpha === undefined ? 1 : alpha) + ')';
  }

  function mixHex(a, b, k) {
    const p = rgb(a);
    const q = rgb(b);
    return '#' + p.map((x, i) => Math.round(lerp(x, q[i], k)).toString(16).padStart(2, '0')).join('');
  }

  const tone = (hex, alpha) => mix(hex, hex, 0, alpha);

  // 読み終わった絵。まだなら null。
  function loaded(path) {
    const img = images[path];
    return img && img.complete && img.naturalWidth ? img : null;
  }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  // 下書き用の canvas を、その大きさの白紙にして返す
  function blank(cv, w, h) {
    const cw = Math.max(1, Math.round(w));
    const ch = Math.max(1, Math.round(h));
    const out = cv || makeCanvas(cw, ch);
    if (out.width !== cw || out.height !== ch) {
      out.width = cw;
      out.height = ch;
    }
    const c = out.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cw, ch);
    return out;
  }

  function rr(c, x, y, w, h, r) {
    const q = Math.max(0, Math.min(r, w / 2, h / 2));
    c.beginPath();
    c.moveTo(x + q, y);
    c.arcTo(x + w, y, x + w, y + h, q);
    c.arcTo(x + w, y + h, x, y + h, q);
    c.arcTo(x, y + h, x, y, q);
    c.arcTo(x, y, x + w, y, q);
    c.closePath();
  }

  // 画面に、角の丸い四角をぬる
  function fillRR(x, y, w, h, r, color) {
    rr(ctx, x, y, w, h, r);
    ctx.fillStyle = color;
    ctx.fill();
  }

  // 画面に、だ円をぬる
  function oval(x, y, rx, ry, color) {
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle = color;
    ctx.fill();
  }

  function poly(c, points) {
    c.beginPath();
    points.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
    c.closePath();
  }

  function fitFont(c, text, maxWidth, size, weight) {
    c.font = weight + ' ' + size + 'px ' + FONT;
    const w = c.measureText(text).width;
    if (w > maxWidth) {
      c.font = weight + ' ' + (size * maxWidth) / w + 'px ' + FONT;
    }
  }

  // 言葉の切れ目。漢字などの後に、ひらがなと「、。」が続く所までを 1 つにする。
  const WORD = /(?:\d+ )?[^ぁ-ん、。) ]*[ぁ-ん、。) ]*/g;

  // いまの字の形で、横はばに入るように行を分ける。行の長さは、なるべくそろえる。
  function wrapText(c, text, maxWidth) {
    const words = text.match(WORD).filter(Boolean);
    const build = (limit) => {
      const lines = [''];
      words.forEach((word) => {
        const last = lines.length - 1;
        const joined = lines[last] + word;
        if (lines[last] && c.measureText(joined.trim()).width > limit) lines.push(word);
        else lines[last] = joined;
      });
      return lines.map((line) => line.trim());
    };
    let best = build(maxWidth);
    const count = best.length;
    for (let k = 0.95; count > 1 && k > 0.4; k -= 0.05) {
      const next = build(maxWidth * k);
      if (next.length > count) break;
      best = next;
    }
    return best;
  }

  // ---------- 札 ----------
  // 絵の中の、札の真ん中 (割合)
  const tagSpot = (who) => who.tagAt || [0.5, 0.42];

  // 人の絵 (左上が x・y、大きさが w × h) の上に、札を付ける
  function pinTag(c, who, tag, x, y, w, h) {
    const img = tag ? loaded(BUS.tags[tag].img) : null;
    if (!img) return;
    const at = tagSpot(who);
    const th = h * BUS.tagSize;
    const tw = (th * img.naturalWidth) / img.naturalHeight;
    c.drawImage(img, x + at[0] * w - tw / 2, y + at[1] * h - th / 2, tw, th);
  }

  // ぼかし。どのブラウザーでも同じに見えるよう、少しずつずらして重ねる。
  function blur(src, sigma) {
    const weights = [];
    let sum = 0;
    for (let k = -4; k <= 4; k++) {
      const w = Math.exp(-((k * 0.6) * (k * 0.6)) / 2);
      weights.push(w);
      sum += w;
    }
    const pass = (from, dx, dy) => {
      const out = makeCanvas(from.width, from.height);
      const c = out.getContext('2d');
      c.globalCompositeOperation = 'lighter';
      for (let k = -4; k <= 4; k++) {
        c.globalAlpha = weights[k + 4] / sum;
        c.drawImage(from, dx * k * 0.6 * sigma, dy * k * 0.6 * sigma);
      }
      return out;
    };
    return pass(pass(src, 1, 0), 0, 1);
  }

  // ---------- 絵の明るさをそろえる ----------
  // すき間の無い絵 cv の、平均の明るさを level (0〜255) にする。色あいは変えない。
  // 画素は読めない事が有る (file を直に開いた時) ので、絵を 1 点にちぢめて平均を作り、
  // 重ね方 (color-dodge = 割り算、multiply = かけ算) だけで直す。
  function evenLight(cv, level) {
    const gray = (v) => 'rgb(' + v + ',' + v + ',' + v + ')';
    const paint = (c, how, what) => {
      c.globalCompositeOperation = how;
      if (typeof what === 'string') {
        c.fillStyle = what;
        c.fillRect(0, 0, c.canvas.width, c.canvas.height);
      } else {
        c.drawImage(what, 0, 0, c.canvas.width, c.canvas.height);
      }
    };
    const dot = () => makeCanvas(1, 1).getContext('2d');

    let small = cv;
    for (let n = 64; n >= 1; n /= 2) {
      const c = makeCanvas(n, n).getContext('2d');
      c.imageSmoothingQuality = 'high';
      paint(c, 'source-over', small);
      small = c.canvas;
    }
    paint(small.getContext('2d'), 'saturation', gray(128));   // 平均の明るさの灰色

    // 暗くする倍率 = level ÷ 平均 (1 まで)
    const inverse = dot();
    paint(inverse, 'source-over', small);
    paint(inverse, 'difference', gray(255));
    const down = dot();
    paint(down, 'source-over', gray(level));
    paint(down, 'color-dodge', inverse.canvas);

    // 明るくする強さ = 1 - 平均 ÷ level (0 から)
    const up = dot();
    paint(up, 'source-over', small);
    paint(up, 'color-dodge', gray(255 - level));
    paint(up, 'difference', gray(255));

    const c = cv.getContext('2d');
    paint(c, 'multiply', down.canvas);
    paint(c, 'color-dodge', up.canvas);
    c.globalCompositeOperation = 'source-over';
  }

  // ---------- 絵から影の形を作る ----------
  const MASK_H = 360;                    // 影の形の、絵の高さ
  const MASK_PAD = Math.round(MASK_H * 0.2);  // ぼかしのための、まわりの余白
  const BLURS = [0.036, 0.022, 0.012, 0.005];
  const CACHE_MAX = 12;                  // いまの 2 人と次の 2 人の絵 (1 人 3 枚まで) が入る数
  const figureCache = new Map();

  // 1 枚の絵から、ぼけ方のちがう影の形を 4 枚作る。
  // 重い仕事は jobs に分けておき、走っている間に 1 つずつ片づける。
  function makeFigure(path) {
    const img = images[path];
    const mw = Math.round((MASK_H * img.naturalWidth) / img.naturalHeight);
    const fig = { width: mw, body: [], jobs: [] };
    let mask = null;

    fig.jobs.push(() => {
      mask = makeCanvas(mw + MASK_PAD * 2, MASK_H + MASK_PAD * 2);
      const c = mask.getContext('2d');
      c.imageSmoothingQuality = 'high';
      c.drawImage(img, MASK_PAD, MASK_PAD, mw, MASK_H);
      c.globalCompositeOperation = 'source-in';
      c.fillStyle = '#000';
      c.fillRect(0, 0, mask.width, mask.height);
    });
    BLURS.forEach((s, i) => {
      fig.jobs.push(() => {
        fig.body[i] = blur(mask, s * MASK_H);
      });
    });
    return fig;
  }

  // 影の形。長く使っていない物から捨てる。
  function figure(path) {
    let fig = figureCache.get(path);
    if (fig) {
      figureCache.delete(path);
    } else {
      if (figureCache.size >= CACHE_MAX) figureCache.delete(figureCache.keys().next().value);
      fig = makeFigure(path);
    }
    figureCache.set(path, fig);
    return fig;
  }

  // ---------- 画面の並び ----------
  function layout() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (L.w === w && L.h === h && L.dpr === dpr) return;

    canvas.width = Math.max(1, Math.round(w * dpr));
    canvas.height = Math.max(1, Math.round(h * dpr));

    const u = Math.min(w, h) / 9;
    // 縦長では、人の横はばが口に入るように、口を少し広げる
    const tall = h * MOUTH_HIGH;
    const ow = w >= h ? w * 0.43 : clamp(tall / MOUTH_TALL, w * 0.46, w * 0.6);
    const oh = Math.min(tall, ow * MOUTH_TALL);
    const ox = (w - ow) / 2;
    const top = h * MOUTH_TOP + (tall - oh) * 0.45;
    const bottom = top + oh;
    const winW = ox * 0.62;
    const winY = top + oh * 0.06;
    const winH = oh * 0.48;

    // レバーは、6 文字が入る大きさ。字の高さは、画面の高さの 3.5% より大きくする。
    const letter = Math.max(u * 0.41, h * 0.037);
    const leverW = letter * 6.25 + u * 1.04;
    const leverH = letter + u * 0.53;
    const leverY = h - u * 0.3 - leverH;
    const side = (w - leverW) / 2;
    // 縦長でレバーの上が空いている時は、板と湯のみを、レバーの 1 段上に置く
    const stacked = leverY - (bottom + u * 0.55) > u * 1.7;
    const signW = stacked ? u * 3.6 : Math.min(u * 3.2, side - u * 0.4);
    const signY = stacked ? leverY - u * 1.4 : h - u * 1.42;
    const shelf = stacked ? u * 2.35 : Math.min(u * 2.35, side - u * 0.08);

    // 札の見本は、湯のみの右どなり。せまくて入らない時は、湯のみの上。
    const room = (stacked ? w - u * 0.2 - signW : side) - shelf - u * 0.2;
    const legend = room >= u * 1.5
      ? { x: shelf + u * 0.1, y: signY, w: Math.min(u * 1.95, room), h: u * 1.14 }
      : { x: u * 0.12, y: signY - u * 1.1, w: u * 1.95, h: u * 1.14 };

    Object.assign(L, {
      w, h, dpr, u, ow, oh, ox, top, bottom, legend,
      cx: w / 2,
      windows: [
        { x: ox * 0.12, y: winY, w: winW, h: winH },
        { x: w - ox * 0.12 - winW, y: winY, w: winW, h: winH }
      ],
      rails: [ox * 0.87, w - ox * 0.87],
      mirror: { x: w * 0.07, y: h * 0.012, w: w * 0.86, h: h * 0.16, line: Math.min(u * 0.13, h * 0.014) },
      lever: { x: side, y: leverY, w: leverW, h: leverH, letter: letter },
      sign: { x: w - u * 0.2 - signW, y: signY, w: signW, h: u * 1.14 },
      cup: {
        x: u * 1.2,
        y: stacked ? leverY - u * 0.98 : h - u * 0.42,
        w: u * 0.84,
        h: u * 0.74,
        shelf: shelf
      }
    });

    // 画面の大きさに合わせて作ってある絵を、作り直す
    Scene.resize();
    Mirror.resize();
    Cabin.resize();
  }

  // ---------- 車内放送と、札の見本 ----------
  // 放送の文の行。横に広ければ 1 文を 1 行に、せまければ「、」でも分ける。
  function noticeLines() {
    const sentences = BUS.notice.match(/[^。]+。?/g);
    if (sentences.every((s) => ctx.measureText(s).width <= L.w * 0.8)) return sentences;
    const lines = [];
    sentences.forEach((s) => {
      s.match(/[^、。]+[、。]?/g).forEach((part) => {
        lines.push(...wrapText(ctx, part, L.w * 0.86));
      });
    });
    return lines;
  }

  // 閉じた戸の前の、大きな白い帯
  function drawNotice(g) {
    const age = noticeAge(g);
    if (age === null) return;
    const { w, h, u, ow, oh, cx, top } = L;
    const size = h * NOTICE_LETTER;
    ctx.save();
    ctx.globalAlpha = smooth(age / 0.3);
    ctx.font = 'bold ' + size + 'px ' + FONT;
    const lines = noticeLines();
    const longest = Math.max(...lines.map((line) => ctx.measureText(line).width));
    const bw = Math.min(w * 0.97, Math.max(longest + size * 1.6, ow * 1.04));
    const step = size * 1.45;
    const bh = step * lines.length + size * 0.9;
    const x = cx - bw / 2;
    const y = Math.max(h * MOUTH_TOP, top + oh * 0.42 - bh / 2);

    fillRR(x + u * 0.04, y + u * 0.08, bw, bh, u * 0.1, 'rgba(20,26,36,0.35)');
    fillRR(x, y, bw, bh, u * 0.1, '#f7f6f0');
    ctx.fillStyle = BUS.tags.green.color;
    ctx.fillRect(x + size * 0.4, y + size * 0.2, bw - size * 0.8, Math.max(2, size * 0.07));
    ctx.fillRect(x + size * 0.4, y + bh - size * 0.27, bw - size * 0.8, Math.max(2, size * 0.07));

    ctx.fillStyle = '#2c2a28';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    lines.forEach((line, i) => {
      ctx.fillText(line, cx, y + size * 0.45 + step * (i + 0.52));
    });
    ctx.restore();
  }

  // 放送の後、旅の終わりまで左下に出しておく、小さな見本
  function drawLegend(g) {
    if (g.stop <= NOTICE_AFTER) return;
    const { u } = L;
    const r = L.legend;
    fillRR(r.x + u * 0.03, r.y + u * 0.05, r.w, r.h, u * 0.1, 'rgba(24,16,10,0.4)');
    fillRR(r.x, r.y, r.w, r.h, u * 0.1, '#d9cfb4');
    const row = (r.h - u * 0.08) / 2;
    const side = row * 0.92;
    const size = Math.min(u * 0.36, (r.w - side - u * 0.3) / 3);
    ctx.font = 'bold ' + size + 'px ' + FONT;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#2c2118';
    [['green', '乗せる'], ['red', 'だめ']].forEach((item, i) => {
      const y = r.y + u * 0.04 + row * (i + 0.5);
      const img = loaded(BUS.tags[item[0]].img);
      if (img) ctx.drawImage(img, r.x + u * 0.1, y - side / 2, side, side);
      ctx.fillText(item[1], r.x + u * 0.2 + side, y + size * 0.04);
    });
  }

  // ---------- 1 枚を描く ----------
  // これから描く物を、戸の口の中だけにする
  function clipMouth() {
    ctx.beginPath();
    ctx.rect(L.ox, L.top, L.ow, L.oh);
    ctx.clip();
  }

  // 折り戸。外からたたかれている時は、音に合わせて、ほんの少し手前へふくらむ。
  // 小さくはしないので、戸と口の間にすき間は出ない。
  function drawShakenDoors(g, open) {
    const swell = 1 + KNOCK_SWELL * Second.knockPush(g);
    const x = L.cx + L.ow * 0.35;
    const y = L.top + L.oh * 0.5;
    ctx.save();
    if (swell > 1) {
      ctx.translate(x, y);
      ctx.scale(swell, swell);
      ctx.translate(-x, -y);
    }
    Cabin.drawDoors(open);
    ctx.restore();
  }

  // 次の停留所に来る人 (2 人来る所は 2 人とも) の影を、先に少しずつ作っておく
  function prepare(g, env, rt) {
    if (!env.ready) return;
    let index = 0;
    if (g.phase === 'ride' && rt > 1.5) index = g.stop + 1;
    else if (g.phase !== 'title') return;
    if (index >= g.trip.stops.length) return;
    const coming = [g.trip.guests[index], g.trip.second[index]].filter(Boolean);
    People.warm(coming.map((guest) => guest.id));
  }

  function render(g, env) {
    layout();
    const riding = g.phase === 'ride';
    const rt = riding ? env.rideTime : 0;
    prepare(g, env, rt);

    // 始めと終わりの画面は、screens.js が画面いっぱいに描く
    if (g.phase === 'title' || g.phase === 'end') return;

    const { h, dpr, ow } = L;
    const { STAND_TIME, STAND_FADE } = People;
    const clock = env.clock;
    const elapsed = riding ? g.t - g.departT : 0;
    const motion = riding ? Scene.busMotion(g, rt, env) : { dist: 0, speed: 0, halt: 0 };
    const dist = motion.dist;
    const moving = clamp(motion.speed / Scene.SPEED, 0, 1);
    const air = Scene.airOf(g, dist);
    const clear = Scene.clearing(g);

    // 2 人目の番の間の、1 人目 (見えない時は null)。passing: 車内へ入っていく所
    const first = Second.firstOf(g);
    const passing = first !== null && first.phase === 'pass';

    // 降りてもらう場面の進み (していない時は null)
    const leaving = riding && env.putOffAge !== null && env.putOffAge < env.putOffTime
      ? env.putOffAge / env.putOffTime
      : null;

    const legs = g.stop;
    const travelPx = (Scene.travelled(legs) + dist) * ow;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // バスの小さな上下のゆれ。速いほど大きく、止まると消える。
    const wave = 0.6 * Math.sin(clock * 8) + 0.4 * Math.sin(clock * 12.7 + 1);
    const bob = Math.round(wave * h * BUS_BOB * smooth(moving) * dpr) / dpr;
    ctx.save();
    ctx.translate(0, bob);

    // 窓と戸の外 (バスとは反対に、少しだけ動いて見える)
    const knocking = g.phase === 'knock';
    const leftBehind = riding && g.pressT !== null && elapsed < STAND_TIME + STAND_FADE;
    ctx.save();
    ctx.translate(0, -bob * 1.5);
    Scene.drawOutside(g, { riding, legs, dist, moving, travelPx, air, clock });
    People.drawFogBank(lerp(0.68, 0.45, clear) * lerp(1, 0.3, smooth(moving)));
    Second.drawMist(g);
    // 閉め出した人は、戸の口の外へよけても、横の窓から見える
    if (first && !passing) People.drawPerson(first, air.thick, dist);
    if (knocking) Second.drawOmen(g, air.thick);
    if (leftBehind || knocking) People.drawPerson(g, air.thick, dist);
    ctx.restore();

    const frontOffset = clock * ow * 0.036 + travelPx * 0.5;
    let frontAlpha = lerp(0.28, 0.44, air.thick);
    Scene.drawWindowFog(frontOffset, frontAlpha);

    // 戸の口
    ctx.save();
    clipMouth();

    const open = leaving !== null ? Mirror.leavingDoor(leaving) : Second.doorOpenness(g);
    People.drawLightRing(g.calm, open);

    // 1 人目の後ろに見える、2 人目の影。1 人目が乗りこむ間も、戸の外に見えている。
    if (!knocking) Second.drawOmen(g, air.thick);

    // entering: 乗りこんでくる所。車内の床より手前に描く。
    const entering = People.isEntering(g);
    const waiting = !entering && (g.phase === 'stop' || g.phase === 'closing');
    if (waiting) People.drawPerson(g, air.thick, 0);
    else if (leaving !== null && leaving >= Mirror.LEAVE_OUTSIDE) {
      Mirror.drawLeaving(g, leaving, (motion.halt - dist) * ow, air.thick);
    }

    // 置いてきたよい客が見えている間は、手前の霧をうすくする
    const leftOk = (leftBehind && g.guest.ok) || (riding && first !== null && first.guest.ok);
    if (leftOk) {
      frontAlpha *= 1 - 0.8 * bump(clamp(elapsed / (STAND_TIME + STAND_FADE), 0, 1));
    }
    // 手前の霧。人が見えてくるのに合わせて、足もとから上へとける。走りだすと、また出てくる。
    const cut = People.fogCut(g);
    Scene.drawFrontFog(frontOffset, frontAlpha, cut.lo, cut.hi);
    if (waiting && g.runner) People.drawCall(g);

    if (g.phase !== 'caught') drawShakenDoors(g, open);
    if (leaving !== null && leaving < Mirror.LEAVE_OUTSIDE) Mirror.drawLeaving(g, leaving, 0, air.thick);
    ctx.restore();

    // 車内。人が輪に入ると、戸口の明かりが車内にもさしこむ。
    Cabin.drawInterior(bob);
    Cabin.drawLight(clear * open * lerp(0.85, 1.1, g.calm / BUS.calm.max));
    if (entering) People.drawPerson(g, air.thick, 0);
    if (passing) People.drawPerson(first, air.thick, 0);
    if (g.phase === 'caught') {
      // 閉まりかけた戸は、その人より手前に見える
      ctx.save();
      clipMouth();
      Cabin.drawDoors(open);
      Cabin.drawCatchHand(g, open);
      ctx.restore();
    }
    Mirror.drawMirror(g, env, moving);
    Cabin.drawSteam(clock);
    Cabin.drawSignText(g, rt);
    drawLegend(g);
    // 2 人目を閉め出した後に、1 人目に降りてもらう事が有る。
    // その時のレバーは、ドアを閉めた時ではなく、いま押した分だけ動かす。
    Cabin.drawLever(g.putOffT === null ? g : Object.assign({}, g, { pressT: null }), env);
    ctx.restore();

    // 放送の帯は、読みやすいように、バスのゆれに合わせない
    drawNotice(g);
  }

  function init(canvasElement, loadedImages) {
    canvas = canvasElement;
    ctx = canvas.getContext('2d');
    images = loadedImages;
    Second = window.BusSecond;
    People = window.BusPeople;
    Scene = window.BusScene;
    Mirror = window.BusMirror;
    Cabin = window.BusCabin;
    [People, Scene, Mirror, Cabin].forEach((part) => part.init(ctx));
  }

  return {
    L, FONT, INK, rideSeconds, stopAt, noticeAge,
    clamp, lerp, smooth, hash, bump, mix, mixHex, tone,
    loaded, makeCanvas, blank, rr, fillRR, oval, poly, fitFont, wrapText, blur, evenLight,
    tagSpot, pinTag,
    MASK_H, MASK_PAD, BLURS, figure,
    init, render
  };
})();
