// 始めの画面と、終わりの画面 (町に着いた時・だめな客を乗せたままだった時)。
// 画面の大きさは draw.js が決め、同じ canvas を使って描く。
window.BusScreens = (function () {
  'use strict';

  const BUS = window.BUS;
  const C = BUS.colors;
  const {
    L, FONT, INK, clamp, lerp, smooth, hash, tone, loaded, rr, fillRR, oval, wrapText, pinTag
  } = window.BusDraw;
  const {
    mist, hills, roadPoint, mountainRoad, town, smallStop, fogGradient
  } = window.BusScene;
  const { townRows } = window.BusSecond;
  const HUMAN = '#2f7350';
  const PAPER = '#efe5cc';
  const PANEL = 'rgba(246,238,218,0.96)';
  const DUSK = '#93a3c0';   // 始めの画面の山道にかける、夜明け前の色
  const LINE = 1.3;         // 行の高さ (字の大きさの倍)

  // 終わりの画面の時間 (秒)
  const FOG_CLEAR = 2.2;    // 霧が晴れるまで
  const DOOR_AT = 0.4;      // バスの戸が開き始める
  const FIRST_OFF = 0.9;    // 1 人目が降りる
  const NEXT_OFF = 1.1;     // 次の人が降りるまでの間 (人が多い時は、もっと短い)
  const ALL_OFF = 6;        // 全部の人が降り始めるまでの、長くてもこの時間
  const WALK_TIME = 1.6;    // 並ぶ所まで歩く時間

  let canvas = null;
  let ctx = null;
  let w = 0;
  let h = 0;
  let u = 0;
  let wide = true;

  // ---------- 小さな道具 ----------
  // 画面の大きさは、先に呼ばれた draw.js が L に入れている。
  function begin() {
    w = L.w;
    h = L.h;
    u = L.u;
    wide = w >= h * 1.3;
    ctx.save();
    ctx.setTransform(canvas.width / w, 0, 0, canvas.height / h, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
  }

  function plate(r, color) {
    fillRR(r.x + u * 0.04, r.y + u * 0.08, r.w, r.h, u * 0.26, 'rgba(70,52,32,0.28)');
    fillRR(r.x, r.y, r.w, r.h, u * 0.26, color);
    rr(ctx, r.x + u * 0.08, r.y + u * 0.08, r.w - u * 0.16, r.h - u * 0.16, u * 0.2);
    ctx.strokeStyle = 'rgba(160,126,80,0.5)';
    ctx.lineWidth = Math.max(1, u * 0.025);
    ctx.stroke();
  }

  function setFont(size) {
    ctx.font = 'bold ' + size + 'px ' + FONT;
  }

  function widthOf(text, size) {
    setFont(size);
    return ctx.measureText(text).width;
  }

  // 横はばに入る字の大きさ
  function fitSize(text, size, maxWidth) {
    const width = widthOf(text, size);
    return width > maxWidth ? (size * maxWidth) / width : size;
  }

  const plain = (parts) => parts.map((p) => p[0]).join('');

  // 色のちがう字を 1 行に並べる。x は真ん中。parts: [字, 色] の並び
  function textLine(parts, x, y, size) {
    setFont(size);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const widths = parts.map((p) => ctx.measureText(p[0]).width);
    let at = x - widths.reduce((a, b) => a + b, 0) / 2;
    parts.forEach((p, i) => {
      ctx.fillStyle = p[1];
      ctx.fillText(p[0], at, y);
      at += widths[i];
    });
  }

  // 何行かを、同じ大きさの字で並べる。x・y は、全部の行の真ん中。
  function textBlock(lines, x, y, size, maxWidth) {
    const fit = Math.min(...lines.map((l) => fitSize(plain(l), size, maxWidth)));
    lines.forEach((l, i) => {
      textLine(l, x, y + fit * LINE * (i - (lines.length - 1) / 2), fit);
    });
  }

  // 黄色いボタン。バスのレバーと同じ所・同じ色。
  const buttonRect = (width) => ({ x: (w - width) / 2, y: h - 1.24 * u, w: width, h: 0.94 * u });

  function button(r, text, alpha) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    fillRR(r.x, r.y + u * 0.1, r.w, r.h, u * 0.24, '#8a651c');
    const g = ctx.createLinearGradient(0, r.y, 0, r.y + r.h);
    g.addColorStop(0, '#f8d869');
    g.addColorStop(0.5, C.rail);
    g.addColorStop(1, '#dfa317');
    fillRR(r.x, r.y, r.w, r.h, u * 0.24, g);
    fillRR(r.x + u * 0.16, r.y + u * 0.08, r.w - u * 0.32, u * 0.09, u * 0.05, 'rgba(255,255,255,0.42)');
    const size = fitSize(text, u * 0.48, r.w - u * 0.5);
    textLine([[text, INK]], r.x + r.w / 2, r.y + r.h * 0.55, size);
    ctx.restore();
  }

  function againButton(shown) {
    button(buttonRect(u * 3.6), 'もう 1 度', smooth(shown / 0.25));
  }

  // やわらかい、丸い明かり
  function glow(x, y, r, color, power) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, tone(color, power));
    g.addColorStop(0.4, tone(color, power * 0.4));
    g.addColorStop(1, tone(color, 0));
    oval(x, y, r, r, g);
  }

  // 札を付けた 1 人の絵。x は真ん中、foot は足もと。
  function drawGuest(guest, img, x, foot, ph) {
    const pw = (ph * img.naturalWidth) / img.naturalHeight;
    ctx.drawImage(img, x - pw / 2, foot - ph, pw, ph);
    pinTag(ctx, BUS.cast[guest.id], guest.tag, x - pw / 2, foot - ph, pw, ph);
  }

  // ---------- 始めの画面: 山道とバス ----------
  // 前から見たバス。x は真ん中、foot は車輪の下、bh は高さ。
  function frontBus(x, foot, bh, alpha) {
    const bw = bh * 0.86;
    const left = x - bw / 2;
    const top = foot - bh * 0.97;
    ctx.save();
    ctx.globalAlpha = alpha;

    oval(x, foot - bh * 0.01, bw * 0.6, bh * 0.05, 'rgba(36,40,48,0.4)');
    [-1, 1].forEach((s) => {
      fillRR(x + s * bw * 0.34 - bh * 0.07, foot - bh * 0.17, bh * 0.14, bh * 0.17, bh * 0.03, '#3f4144');
      // 横の鏡
      fillRR(x + s * bw * 0.555 - bh * 0.03, foot - bh * 0.74, bh * 0.06, bh * 0.16, bh * 0.02, '#544e46');
    });

    // 車体
    ctx.save();
    rr(ctx, left, top, bw, bh * 0.87, bh * 0.15);
    ctx.clip();
    ctx.fillStyle = '#a39c8c';
    ctx.fillRect(left, top, bw, bh);
    ctx.fillStyle = '#5f8272';
    ctx.fillRect(left, foot - bh * 0.42, bw, bh * 0.42);
    ctx.fillStyle = '#486657';
    ctx.fillRect(left, foot - bh * 0.42, bw, bh * 0.025);
    ctx.restore();
    rr(ctx, left, top, bw, bh * 0.87, bh * 0.15);
    ctx.strokeStyle = 'rgba(56,54,50,0.6)';
    ctx.lineWidth = Math.max(1, bh * 0.014);
    ctx.stroke();

    // 行き先
    fillRR(x - bw * 0.27, foot - bh * 0.915, bw * 0.54, bh * 0.115, bh * 0.025, C.shadowNear);
    textLine([[BUS.town.name, '#fff1c9']], x, foot - bh * 0.853, bh * 0.085);

    // 前の窓。車内の明かりがついている。
    [-1, 1].forEach((s) => {
      const gx = x + s * bw * 0.225 - bw * 0.2;
      const g = ctx.createLinearGradient(0, foot - bh * 0.77, 0, foot - bh * 0.46);
      g.addColorStop(0, '#ffe9b8');
      g.addColorStop(1, '#d9b77c');
      fillRR(gx, foot - bh * 0.77, bw * 0.4, bh * 0.31, bh * 0.045, g);
      ctx.strokeStyle = '#4f5d55';
      ctx.lineWidth = Math.max(1, bh * 0.016);
      ctx.stroke();
    });

    // 息ぬきの穴と、前のあて板
    ctx.strokeStyle = 'rgba(44,66,56,0.7)';
    ctx.lineWidth = Math.max(1, bh * 0.013);
    for (let i = 0; i < 3; i++) {
      const y = foot - bh * (0.34 - 0.045 * i);
      ctx.beginPath();
      ctx.moveTo(x - bw * 0.15, y);
      ctx.lineTo(x + bw * 0.15, y);
      ctx.stroke();
    }
    fillRR(x - bw * 0.5, foot - bh * 0.18, bw, bh * 0.065, bh * 0.03, '#8f8877');
    ctx.restore();
  }

  // バスの前の明かり。車体より先に、霧の中から見えてくる。
  function headlights(x, foot, bh, power) {
    const bw = bh * 0.86;
    ctx.save();
    ctx.globalAlpha = power;
    oval(x, foot + bh * 0.09, bw * 0.78, bh * 0.1, tone(C.lamp, 0.2));
    oval(x, foot + bh * 0.07, bw * 0.52, bh * 0.065, tone(C.lamp, 0.25));
    [-1, 1].forEach((s) => {
      const lx = x + s * bw * 0.32;
      const ly = foot - bh * 0.295;
      glow(lx, ly, bh * 0.45, C.lamp, 0.85);
      oval(lx, ly, bh * 0.06, bh * 0.06, '#fffbe8');
    });
    ctx.restore();
  }

  function titleScene(o, age) {
    hills(o.horizon);
    mountainRoad(o, age);

    // 夜明け前の色にして、空の低い所だけを、ほんのり明るくする
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = DUSK;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
    glow(o.cx + u * 2.2, o.horizon - u * 0.2, u * 4.5, C.morning, 0.4);

    // 霧の中から走ってくるバス
    const k = clamp(age / 6, 0, 1);
    const z = lerp(9, 1 / o.busS, 1 - (1 - k) * (1 - k));
    const s = 1 / z;
    const p = roadPoint(o, s);
    const size = (o.busH * s) / o.busS;
    const bob = Math.sin(age * 7) * size * 0.006;
    const near = smooth(s / o.busS);
    frontBus(p.x, p.y + bob, size, lerp(0.25, 1, near));
    headlights(p.x, p.y + bob, size, lerp(0.8, 1, near));

    // 流れる霧
    for (let i = 0; i < 6; i++) {
      const rx = u * (3 + 2 * hash(i + 60));
      const span = w + rx * 2;
      const x = ((hash(i + 80) * span + age * u * (0.1 + 0.07 * i)) % span) - rx;
      const y = o.horizon + (o.base - o.horizon) * (0.02 + 0.09 * i);
      mist(x, y, rx, u * (0.5 + 0.12 * i), 0.4 - 0.035 * i);
    }
  }

  // ---------- 始めの画面: 決まりの張り紙 ----------
  // 最後の言葉 (怪物・人間) だけ、色を変える
  function colorLast(lines, text, color) {
    const key = text.slice(text.lastIndexOf(' ') + 1);
    return lines.map((line, i) => (
      i === lines.length - 1 && line.endsWith(key)
        ? [[line.slice(0, -key.length), INK], [key, color]]
        : [[line, INK]]
    ));
  }

  // テープでとめた 1 枚の紙。angle: かたむき (度)
  function pinned(r, angle, text, color, size) {
    const x = -r.w / 2;
    const y = -r.h / 2;
    ctx.save();
    ctx.translate(r.x + r.w / 2, r.y + r.h / 2);
    ctx.rotate((angle * Math.PI) / 180);
    fillRR(x + u * 0.05, y + u * 0.08, r.w, r.h, u * 0.05, 'rgba(28,34,46,0.35)');
    fillRR(x, y, r.w, r.h, u * 0.05, PAPER);
    [-1, 1].forEach((s) => {
      ctx.save();
      ctx.translate(s * (r.w / 2 - u * 0.12), y + u * 0.1);
      ctx.rotate(s * 0.7);
      ctx.fillStyle = 'rgba(214,190,128,0.85)';
      ctx.fillRect(-u * 0.3, -u * 0.08, u * 0.6, u * 0.16);
      ctx.restore();
    });

    const room = r.w - u * 0.6;
    setFont(size);
    const lines = wrapText(ctx, text, room);
    const fit = Math.min(size, (r.h - u * 0.12) / (LINE * lines.length));
    textBlock(colorLast(lines, text, color), 0, 0, fit, room);
    ctx.restore();
  }

  function papers(limit) {
    const x0 = wide ? w * 0.425 : w * 0.035;
    const x1 = wide ? w * 0.93 : w * 0.965;
    const y0 = wide ? h * 0.08 : h * 0.36;
    const y1 = wide ? h * 0.8 : limit;
    const gap = h * (wide ? 0.028 : 0.014);
    const ph = (y1 - y0 - gap * 3) / 3.85;
    const size = h * (wide ? 0.047 : 0.04);
    const tilt = wide ? [-0.8, 0.6, -0.5] : [-0.6, 0.5, -0.4];
    BUS.rules.forEach((rule, i) => {
      const r = { x: x0, y: y0 + (ph + gap) * i, w: x1 - x0, h: ph };
      pinned(r, tilt[i % tilt.length], rule, C.here, size);
    });
    const nw = (x1 - x0) * (wide ? 0.72 : 1);
    const note = { x: (x0 + x1 - nw) / 2, y: y1 - ph * 0.85, w: nw, h: ph * 0.85 };
    pinned(note, 0.4, BUS.rulesNote, HUMAN, h * (wide ? 0.042 : 0.037));
  }

  // status: { ready, failed }
  function title(g, status) {
    begin();
    const cx = wide ? w * 0.215 : w / 2;
    const nameY = wide ? u * 1.3 : h * 0.07;
    const nameSize = fitSize('霧のバス', wide ? u * 1.35 : Math.min(u * 1.4, h * 0.1), wide ? w * 0.38 : w * 0.8);
    const o = wide
      ? { cx: cx, horizon: h * 0.42, base: h, busS: 0.7 }
      : { cx: cx, horizon: h * 0.17, base: h * 0.4, busS: 0.77 };
    const foot = o.horizon + (o.base - o.horizon) * o.busS;
    o.busH = Math.min(u * 3.3, (foot - nameY - nameSize * 0.6) * 0.92, wide ? w * 0.36 : w);
    o.half = (o.busH * 0.86 * 0.85) / o.busS;
    o.bend = u * 1.2;
    titleScene(o, g.titleAge);

    // 題
    setFont(nameSize);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(244,240,226,0.88)';
    ctx.lineWidth = nameSize * 0.16;
    ctx.strokeText('霧のバス', cx, nameY);
    ctx.fillStyle = INK;
    ctx.fillText('霧のバス', cx, nameY);

    const start = buttonRect(Math.min(u * 3.8, w * 0.8));
    papers(start.y - h * 0.014);

    let text = '押すと始まる';
    if (status.failed) text = '絵が読めません';
    else if (!status.ready) text = '読みこみ中';
    button(start, text, status.ready ? 1 : 0.75);
    ctx.restore();
  }

  // ---------- 終わりの画面: 町 ----------
  // 横から見たバス。左が前で、前の方に戸が有る。open: 戸の開き (0〜1)
  function sideBus(b, open) {
    const { x, foot, bw, bh } = b;
    const top = foot - bh * 0.97;
    const body = bh * 0.85;
    oval(x + bw / 2, foot, bw * 0.53, bh * 0.05, 'rgba(70,52,34,0.32)');

    ctx.save();
    rr(ctx, x, top, bw, body, bh * 0.13);
    ctx.clip();
    ctx.fillStyle = '#c2b89f';
    ctx.fillRect(x, top, bw, body);
    ctx.fillStyle = '#7fa390';
    ctx.fillRect(x, top + body * 0.6, bw, body * 0.4);
    ctx.fillStyle = '#5f8371';
    ctx.fillRect(x, top + body * 0.6, bw, body * 0.03);
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    ctx.fillRect(x, top, bw, body * 0.04);
    ctx.restore();
    rr(ctx, x, top, bw, body, bh * 0.13);
    ctx.strokeStyle = 'rgba(86,70,48,0.6)';
    ctx.lineWidth = Math.max(1, bh * 0.012);
    ctx.stroke();

    // 窓。温かい光が映り、中の座席が見える。
    const wy = top + body * 0.17;
    const wh = body * 0.34;
    const pane = (px, pw, seat) => {
      const g = ctx.createLinearGradient(px, wy, px + pw, wy + wh);
      g.addColorStop(0, '#fbe8c4');
      g.addColorStop(1, '#b9cbc4');
      fillRR(px, wy, pw, wh, bh * 0.03, g);
      if (seat) fillRR(px + pw * 0.3, wy + wh * 0.6, pw * 0.42, wh * 0.4, bh * 0.02, '#769485');
      rr(ctx, px, wy, pw, wh, bh * 0.03);
      ctx.strokeStyle = '#7a725c';
      ctx.lineWidth = Math.max(1, bh * 0.013);
      ctx.stroke();
    };
    pane(x + bw * 0.022, bw * 0.075, false);
    for (let i = 0; i < 5; i++) pane(x + bw * (0.265 + 0.14 * i), bw * 0.122, true);

    // 行き先
    fillRR(x + bw * 0.27, top + body * 0.035, bw * 0.16, body * 0.105, bh * 0.015, C.shadowNear);
    textLine([[BUS.town.name, '#fff1c9']], x + bw * 0.35, top + body * 0.092, body * 0.08);

    // 戸
    const dx = x + bw * 0.115;
    const dw = bw * 0.125;
    const dy = top + body * 0.13;
    const dh = body * 0.86;
    ctx.fillStyle = '#f0d9a6';
    ctx.fillRect(dx, dy, dw, dh);
    ctx.fillStyle = '#b98a58';
    ctx.fillRect(dx, dy + dh * 0.9, dw, dh * 0.1);
    const leaf = (dw / 2) * (1 - 0.8 * open);
    [dx, dx + dw - leaf].forEach((px) => {
      ctx.fillStyle = '#93b2a2';
      ctx.fillRect(px, dy, leaf, dh);
      ctx.fillStyle = '#e3ece4';
      ctx.fillRect(px + leaf * 0.2, dy + dh * 0.07, leaf * 0.6, dh * 0.55);
    });
    ctx.strokeStyle = '#6b7f73';
    ctx.lineWidth = Math.max(1, bh * 0.014);
    ctx.strokeRect(dx, dy, dw, dh);

    // 前の明かりと車輪
    oval(x + bw * 0.018, top + body * 0.76, bh * 0.03, bh * 0.045, '#fff3cf');
    [0.34, 0.81].forEach((k) => {
      oval(x + bw * k, foot - bh * 0.13, bh * 0.135, bh * 0.135, '#4f4c45');
      oval(x + bw * k, foot - bh * 0.13, bh * 0.065, bh * 0.065, '#b7ad98');
    });
  }

  // 手をふる印のふきだし
  function waveMark(x, y, r, angle, alpha) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(253,249,238,0.95)';
    ctx.beginPath();
    ctx.moveTo(x - r * 0.35, y + r * 0.8);
    ctx.lineTo(x - r * 0.1, y + r * 1.4);
    ctx.lineTo(x + r * 0.3, y + r * 0.85);
    ctx.closePath();
    ctx.fill();
    oval(x, y, r, r, 'rgba(253,249,238,0.95)');
    ctx.translate(x, y + r * 0.5);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.strokeStyle = '#d99b6c';
    ctx.lineWidth = r * 0.19;
    [-0.3, -0.1, 0.1, 0.3].forEach((k, i) => {
      ctx.beginPath();
      ctx.moveTo(k * r, -r * 0.5);
      ctx.lineTo(k * r * 1.3, -r * (i === 0 || i === 3 ? 0.95 : 1.1));
      ctx.stroke();
    });
    ctx.beginPath();
    ctx.moveTo(r * 0.25, -r * 0.2);
    ctx.lineTo(r * 0.55, -r * 0.5);
    ctx.stroke();
    fillRR(-r * 0.4, -r * 0.62, r * 0.8, r * 0.68, r * 0.25, '#d99b6c');
    ctx.restore();
  }

  // 並んだ後に出す絵。人間は 2 枚をぱっと入れ替える。怪物は、おとなしく立っている。
  function pictureOf(who, rest) {
    if (rest > 0 && !who.monster && who.alt && who.alt.clear) {
      const [seconds, gap] = who.alt.clear;
      if (rest % (seconds + gap) < seconds) return loaded(who.alt.img);
    }
    return loaded(who.img);
  }

  // 降りた人が並ぶ所。人数に合わせた列の数と大きさは、second.js の townRows が決める。
  function arrangeTown(count) {
    const foot = buttonRect(0).y - h * 0.02;
    if (wide) {
      const bw = Math.min(w * 0.42, h * 0.76);
      return {
        bus: { x: count ? w * 0.52 : (w - bw) / 2, foot: h * 0.7, bw: bw, bh: bw * 0.5 },
        rows: townRows(count, {
          h: h, left: w * 0.2, right: w * 0.97, mid: w * 0.42, foot: foot, back: h * 0.71, top: h * 0.3
        }),
        stop: { x: w * 0.012, w: w * 0.15, foot: h * 0.72, adult: Math.min(u * 1.3, w * 0.085) }
      };
    }
    const bh = Math.min(w * 0.45, h * 0.24);
    return {
      bus: { x: w / 2 - bh, foot: h * 0.58, bw: bh * 2, bh: bh },
      rows: townRows(count, {
        h: h, left: w * 0.02, right: w * 0.98, mid: w * 0.5, foot: foot, back: h * 0.59, top: h * 0.36
      }),
      stop: { x: w * 0.02, w: w * 0.4, foot: h * 0.34, adult: Math.min(u * 1.5, h * 0.085) }
    };
  }

  // 1 人ずつ降りてきて、並んで手をふる人たち。後ろの列から順に並ぶ。
  function passengers(guests, a, age) {
    const doorX = a.bus.x + a.bus.bw * 0.178;
    const doorY = a.bus.foot - a.bus.bh * 0.1;
    const adult = a.rows.adult;
    const wait = Math.min(NEXT_OFF, ALL_OFF / Math.max(1, guests.length));
    const marks = [];
    guests.forEach((guest, i) => {
      const since = age - FIRST_OFF - i * wait;
      if (since <= 0) return;
      const who = BUS.cast[guest.id];
      const rest = since - WALK_TIME;
      const img = pictureOf(who, rest);
      if (!img) return;
      const k = clamp(since / WALK_TIME, 0, 1);
      const go = smooth(k);
      const slot = a.rows.slot(i);
      const x = lerp(doorX, slot.x, go);
      const y = lerp(doorY, slot.foot, smooth(k * 1.6));
      const ph = adult * who.height * lerp(0.9, 1, go);
      const pw = (ph * img.naturalWidth) / img.naturalHeight;
      const walking = k < 1 ? Math.sin(since * 10) * (1 - smooth((k - 0.8) / 0.2)) : 0;

      ctx.save();
      ctx.globalAlpha = smooth(since / 0.25);
      oval(x, y, pw * 0.42, ph * 0.02, 'rgba(70,52,34,0.28)');
      ctx.translate(x, y - Math.abs(walking) * ph * 0.012);
      ctx.rotate((walking * 1.5 * Math.PI) / 180);
      drawGuest(guest, img, 0, 0, ph);
      ctx.restore();

      // 「手をふる人」だけは、絵が自分で手をふる
      if (rest > 0 && who !== BUS.cast.H_h) marks.push({ x: x, top: y - ph, rest: rest });
    });

    const r = adult * 0.11;
    marks.forEach((m) => {
      const show = smooth(m.rest / 0.3);
      waveMark(m.x, m.top - r * 1.3, r, Math.sin(m.rest * 5.5) * show * 16, show);
    });
  }

  // 置いてきたよい客が、小さな停留所に並んで待っている
  function waitingStop(guests, s) {
    smallStop([], s);
    const cols = guests.length > 4 ? Math.ceil(guests.length / 2) : guests.length;
    const back = guests.length - cols;
    const gap = Math.min(s.adult * 0.55, (s.w * 0.8) / cols);
    guests.forEach((guest, i) => {
      const who = BUS.cast[guest.id];
      const img = loaded(who.img);
      if (!img) return;
      const behind = i < back;
      const place = behind ? i - (back - 1) / 2 : i - back - (cols - 1) / 2;
      const x = s.x + s.w * 0.47 + (place + (behind && back === cols ? 0.5 : 0)) * gap;
      const foot = s.foot + s.adult * (behind ? -0.2 : 0.02);
      drawGuest(guest, img, x, foot, s.adult * who.height);
    });
  }

  function tally(sent, left, age) {
    const alpha = smooth((age - 0.4) / 0.4);
    if (alpha <= 0.003) return;
    const a = [['送った客 ', INK], [sent + ' 人', HUMAN]];
    const b = [['置いてきた客 ', INK], [left + ' 人', left > 0 ? C.here : INK]];
    const lines = h > w * 1.4 ? [a, b] : [a.concat([['・', INK]], b)];
    const pw = lines.length > 1 ? u * 6.4 : Math.min(u * 11.5, w * 0.8);
    const ph = lines.length > 1 ? u * 2.1 : u * 1.15;
    const r = { x: (w - pw) / 2, y: h * 0.03, w: pw, h: ph };
    ctx.save();
    ctx.globalAlpha = alpha;
    plate(r, PANEL);
    textBlock(lines, w / 2, r.y + ph * 0.52, u * 0.62, pw - u * 0.6);
    ctx.restore();
  }

  // 町に着いた。shown: 「もう 1 度」が押せるようになってからの秒
  function arrived(g, shown) {
    begin();
    const age = g.endAge;
    // 番号の並びから、乗せてよい客だけを取り出す
    const okGuests = (list) => list.map((n) => g.trip.guests[n]).filter((p) => p.ok);
    const sent = okGuests(g.onboard);
    const left = okGuests(g.left);
    const a = arrangeTown(sent.length);

    town(smooth(age / FOG_CLEAR), wide);
    if (left.length) waitingStop(left, a.stop);
    sideBus(a.bus, sent.length ? smooth((age - DOOR_AT) / 0.5) : 0);

    // 晴れていく霧
    const fog = 0.75 * (1 - smooth(age / FOG_CLEAR));
    if (fog > 0.003) {
      ctx.fillStyle = tone(C.fogBottom, fog);
      ctx.fillRect(0, 0, w, h);
    }

    passengers(sent, a, age);
    tally(sent.length, left.length, age);
    againButton(shown);
    ctx.restore();
  }

  // ---------- 終わりの画面: だめな客を乗せたままだった ----------
  // 画面の上の札。head: 大きな字、name: その客の名前
  function caption(head, name, alpha) {
    if (alpha <= 0.003) return;
    const headSize = h * (wide ? 0.056 : 0.042);
    const nameSize = h * (wide ? 0.044 : 0.037);
    // 縦長では、右の音のボタンに字が重ならない横はばにする
    const room = wide ? w * 0.8 : w - 112;
    setFont(headSize);
    const heads = wrapText(ctx, head, room);
    setFont(nameSize);
    const names = wrapText(ctx, name, room);
    const longest = Math.max(
      ...heads.map((l) => widthOf(l, headSize)),
      ...names.map((l) => widthOf(l, nameSize))
    );
    const headH = headSize * LINE * heads.length;
    const nameH = nameSize * LINE * names.length;
    const pw = Math.min(room, longest) + u * 0.9;
    const r = { x: (w - pw) / 2, y: h * 0.03, w: pw, h: headH + nameH + u * 0.36 };
    ctx.save();
    ctx.globalAlpha = alpha;
    plate(r, PANEL);
    textBlock(heads.map((l) => [[l, INK]]), w / 2, r.y + u * 0.18 + headH / 2, headSize, room);
    textBlock(
      names.map((l) => [[l, '#a23c32']]), w / 2, r.y + u * 0.18 + headH + nameH / 2, nameSize, room
    );
    ctx.restore();
  }

  // 霧の中に止まったバスと、その前に静かに立つ客
  function mistaken(g, shown) {
    begin();
    const age = g.endAge;
    const guest = g.onboard.map((n) => g.trip.guests[n]).find((p) => !p.ok);
    const who = BUS.cast[guest.id];
    const img = loaded(who.img);
    const foot = buttonRect(0).y - h * 0.02;
    const bw = wide ? Math.min(w * 0.5, h * 0.88) : Math.min(w * 0.9, h * 0.6);
    const bus = {
      x: wide ? w * 0.44 : (w - bw) / 2,
      foot: wide ? h * 0.74 : h * 0.66,
      bw: bw,
      bh: bw * 0.5
    };

    // 霧と地面
    ctx.fillStyle = fogGradient(0, h);
    ctx.fillRect(0, 0, w, h);
    const ground = ctx.createLinearGradient(0, bus.foot - h * 0.14, 0, h);
    ground.addColorStop(0, 'rgba(98,108,110,0)');
    ground.addColorStop(0.4, 'rgba(98,108,110,0.6)');
    ground.addColorStop(1, 'rgba(82,90,92,0.8)');
    ctx.fillStyle = ground;
    ctx.fillRect(0, bus.foot - h * 0.14, w, h);

    // 霧にかすむバス。明かりは、霧ごしに見える。
    sideBus(bus, 0);
    ctx.fillStyle = tone(C.fogTop, 0.42);
    ctx.fillRect(0, 0, w, h);
    const lampY = bus.foot - bus.bh * 0.97 + bus.bh * 0.85 * 0.76;
    glow(bus.x + bw * 0.018, lampY, bus.bh * 0.5, C.lamp, 0.7);
    for (let i = 0; i < 4; i++) {
      const rx = u * (3.4 + 2 * hash(i + 20));
      const span = w + rx * 2;
      const x = ((hash(i + 45) * span + age * u * (0.12 + 0.05 * i)) % span) - rx;
      mist(x, bus.foot - h * (0.16 - 0.06 * i), rx, u * (0.7 + 0.1 * i), 0.45);
    }

    // 霧の中から、ゆっくり見えてくる
    const veil = 1 - smooth(age / 1.2);
    if (veil > 0.003) {
      ctx.save();
      ctx.globalAlpha = veil;
      ctx.fillStyle = fogGradient(0, h);
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (img) {
      const ph = clamp(h * 0.5 * who.height, h * 0.47, h * 0.6);
      const pw = (ph * img.naturalWidth) / img.naturalHeight;
      const x = wide ? w * 0.3 : w / 2;
      ctx.save();
      ctx.globalAlpha = smooth((age - 0.2) / 1.2);
      oval(x, foot, pw * 0.42, ph * 0.02, tone(C.shadowNear, 0.3));
      drawGuest(guest, img, x, foot, ph);
      ctx.restore();
    }

    caption('乗せてはいけない客でした', who.name, smooth((age - 0.5) / 0.5));
    againButton(shown);
    ctx.restore();
  }

  function init(canvasElement) {
    canvas = canvasElement;
    ctx = canvas.getContext('2d');
  }

  return { init, title, arrived, mistaken, DOOR_AT };
})();
