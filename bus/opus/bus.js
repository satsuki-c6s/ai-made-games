// 車内の壁・戸・手すり・レバー・行き先の板・湯のみを描く所。
window.BusCabin = (function () {
  'use strict';

  const BUS = window.BUS;
  const T = BUS.time;
  const C = BUS.colors;
  const {
    L, clamp, lerp, smooth, hash, mix, mixHex, tone, makeCanvas, rr, poly, fitFont,
    rideSeconds, stopAt
  } = window.BusDraw;
  const { paintMirror } = window.BusMirror;

  const NIGHT = '#1f2a38';   // 薄暗い車内にまぜる色
  const DARK_INK = '#2c2118'; // 板とレバーの字

  // 行き先の板
  const SIGN_LEAD = 1.4;   // 着く何秒前に変わるか
  const SIGN_FLIP = 0.4;   // 板がくるりと変わる時間

  const DOOR_OPEN_TIME = 0.45;
  const FOLDED = 0.075;

  // 戸口から車内にさしこむ明かりの強さ (真ん中と、はし)
  const LIGHT_NEAR = 0.4;
  const LIGHT_FAR = 0.24;

  let ctx = null;
  let interior = null;     // 動かない車内の絵

  // ---------- 動かない車内 ----------
  function paintInterior(c) {
    const { w, h, u, ox, ow, oh, top, bottom } = L;
    let g;

    // 壁
    g = c.createLinearGradient(0, 0, 0, bottom);
    g.addColorStop(0, mix(C.wall, NIGHT, 0.5));
    g.addColorStop(0.5, mix(C.wall, NIGHT, 0.4));
    g.addColorStop(1, mix(C.wall, NIGHT, 0.46));
    c.fillStyle = g;
    c.fillRect(0, 0, w, bottom + 1);

    // 腰板
    const panelY = bottom - oh * 0.36;
    g = c.createLinearGradient(0, panelY, 0, bottom);
    g.addColorStop(0, '#4b5a55');
    g.addColorStop(1, '#3e4b48');
    c.fillStyle = g;
    c.fillRect(0, panelY, w, bottom - panelY);
    c.fillStyle = '#7c6a4c';
    c.fillRect(0, panelY - u * 0.05, w, u * 0.1);
    c.strokeStyle = 'rgba(24,34,34,0.4)';
    c.lineWidth = Math.max(1, u * 0.018);
    const gap = u * 0.42;
    for (let x = (w / 2) % gap; x < w; x += gap) {
      c.beginPath();
      c.moveTo(x, panelY + u * 0.08);
      c.lineTo(x, bottom - u * 0.14);
      c.stroke();
    }
    c.fillStyle = '#4a3d2e';
    c.fillRect(0, bottom - u * 0.12, w, u * 0.13);

    // 床
    g = c.createLinearGradient(0, bottom, 0, h);
    g.addColorStop(0, mix(C.floor, NIGHT, 0.12));
    g.addColorStop(1, mix(C.floor, NIGHT, 0.25));
    c.fillStyle = g;
    c.fillRect(0, bottom, w, h - bottom);
    const vy = bottom - oh * 0.9;
    c.strokeStyle = 'rgba(34,24,16,0.4)';
    c.lineWidth = Math.max(1, u * 0.022);
    for (let i = -14; i <= 14; i++) {
      const xb = w / 2 + i * w * 0.085;
      const xt = w / 2 + ((xb - w / 2) * (bottom - vy)) / (h - vy);
      c.beginPath();
      c.moveTo(xt, bottom);
      c.lineTo(xb, h);
      c.stroke();
    }

    // 筆のあと
    c.lineCap = 'round';
    for (let i = 0; i < 280; i++) {
      const x = hash(i) * w;
      const y = hash(i + 500) * h;
      const len = u * (0.3 + hash(i + 900) * 0.9);
      c.strokeStyle = i % 2 ? 'rgba(226,218,196,0.045)' : 'rgba(18,22,30,0.07)';
      c.lineWidth = u * (0.05 + hash(i + 1300) * 0.12);
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + len * 0.5, y + u * 0.06, x + len, y + u * 0.02);
      c.stroke();
    }

    paintStep(c);

    // 窓と戸の口をくりぬく
    c.save();
    c.globalCompositeOperation = 'destination-out';
    c.fillStyle = '#000';
    c.fillRect(ox, top, ow, oh);
    L.windows.forEach((r) => {
      rr(c, r.x, r.y, r.w, r.h, u * 0.28);
      c.fill();
    });
    c.restore();

    L.windows.forEach((r) => paintWindowFrame(c, r));
    paintDoorFrame(c);

    // すみを少しだけ暗くして、戸の口の明るさを引き立てる
    c.save();
    c.globalCompositeOperation = 'source-atop';
    g = c.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.3, w / 2, h * 0.5, Math.hypot(w, h) * 0.55);
    g.addColorStop(0, 'rgba(20,26,36,0)');
    g.addColorStop(1, 'rgba(20,26,36,0.34)');
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
    c.restore();

    // 暗い中でも温かく見える物は、すみを暗くした後に描く
    L.rails.forEach((x, i) => paintRail(c, x, i === 0 ? -1 : 1));
    paintShelfAndCup(c);
    paintSignBoard(c);
    paintMirror(c);
  }

  function paintStep(c) {
    const { u, ox, ow, bottom } = L;
    const y1 = bottom + u * 0.2;
    const y2 = y1 + u * 0.08;
    const y3 = bottom + u * 0.5;
    const a = u * 0.16;
    const b = u * 0.26;

    // 戸の口の明るさを受ける所
    poly(c, [[ox, bottom], [ox + ow, bottom], [ox + ow + a, y1], [ox - a, y1]]);
    c.fillStyle = '#8d8069';
    c.fill();
    c.strokeStyle = 'rgba(50,42,32,0.4)';
    c.lineWidth = Math.max(1, u * 0.02);
    for (let i = 1; i <= 3; i++) {
      const k = i / 4;
      c.beginPath();
      c.moveTo(ox - a * k, lerp(bottom, y1, k));
      c.lineTo(ox + ow + a * k, lerp(bottom, y1, k));
      c.stroke();
    }

    c.fillStyle = C.rail;
    c.fillRect(ox - a, y1, ow + a * 2, y2 - y1);
    c.fillStyle = tone(C.lamp, 0.35);
    c.fillRect(ox - a, y1, ow + a * 2, (y2 - y1) * 0.35);

    poly(c, [[ox - a, y2], [ox + ow + a, y2], [ox + ow + b, y3], [ox - b, y3]]);
    c.fillStyle = '#5b452f';
    c.fill();
    c.fillStyle = tone(C.lamp, 0.2);
    c.fillRect(ox - b, y3, ow + b * 2, Math.max(1, u * 0.04));
  }

  function paintWindowFrame(c, r) {
    const u = L.u;
    const line = Math.min(u * 0.14, r.w * 0.1);
    rr(c, r.x, r.y, r.w, r.h, u * 0.28);
    c.strokeStyle = '#5a4a37';
    c.lineWidth = line;
    c.stroke();
    rr(c, r.x - line * 0.3, r.y - line * 0.3, r.w + line * 0.6, r.h + line * 0.6, u * 0.3);
    c.strokeStyle = 'rgba(214,196,160,0.3)';
    c.lineWidth = Math.max(1, line * 0.18);
    c.stroke();
    // 上下に分かれた窓の桟
    c.fillStyle = '#5a4a37';
    c.fillRect(r.x, r.y + r.h * 0.36, r.w, line * 0.55);
    // 窓の下の棚
    rr(c, r.x - line, r.y + r.h + line * 0.4, r.w + line * 2, line * 0.9, line * 0.4);
    c.fillStyle = '#6d5a41';
    c.fill();
    // ガラスの光
    c.save();
    rr(c, r.x, r.y, r.w, r.h, u * 0.28);
    c.clip();
    c.fillStyle = 'rgba(210,222,232,0.09)';
    poly(c, [
      [r.x + r.w * 0.12, r.y + r.h], [r.x + r.w * 0.42, r.y],
      [r.x + r.w * 0.6, r.y], [r.x + r.w * 0.3, r.y + r.h]
    ]);
    c.fill();
    c.restore();
  }

  function paintDoorFrame(c) {
    const { u, ox, ow, oh, top, bottom } = L;
    const f = Math.min(u * 0.18, ox * 0.06);
    c.fillStyle = '#544a3c';
    c.fillRect(ox - f, top - f * 1.5, f, oh + f * 1.5);
    c.fillRect(ox + ow, top - f * 1.5, f, oh + f * 1.5);
    c.fillRect(ox - f, top - f * 1.5, ow + f * 2, f * 1.5);
    // 外の明るさが当たる、内がわのふち
    const edge = Math.max(1, f * 0.22);
    c.fillStyle = tone(C.lamp, 0.4);
    c.fillRect(ox - edge, top - edge, edge, oh + edge);
    c.fillRect(ox + ow, top - edge, edge, oh + edge);
    c.fillRect(ox, top - edge, ow, edge);
    // 敷居
    c.fillStyle = '#5a4e3d';
    c.fillRect(ox - f, bottom - u * 0.02, ow + f * 2, u * 0.06);
  }

  function paintRail(c, x, outward) {
    const { u, h, oh, top, bottom, ox } = L;
    const r = Math.min(u * 0.17, ox * 0.075);
    const y0 = h * 0.17;
    const y1 = bottom + u * 0.12;

    const tube = (draw) => {
      c.lineCap = 'round';
      c.lineJoin = 'round';
      // まわりにもれる、温かい明るさ
      c.strokeStyle = tone(C.lamp, 0.08);
      c.lineWidth = r * 2.4;
      draw();
      c.strokeStyle = mix(C.rail, '#6a430c', 0.6);
      c.lineWidth = r;
      draw();
      c.strokeStyle = C.rail;
      c.lineWidth = r * 0.72;
      draw();
      c.save();
      c.translate(-r * 0.14, -r * 0.1);
      c.strokeStyle = tone(C.lamp, 0.75);
      c.lineWidth = r * 0.17;
      draw();
      c.restore();
    };

    // 横の手すり
    const barY = top + oh * 0.66;
    const barEnd = x + outward * ox * 0.6;
    tube(() => {
      c.beginPath();
      c.moveTo(x, barY);
      c.lineTo(barEnd - outward * r, barY);
      c.quadraticCurveTo(barEnd, barY, barEnd, barY + r * 1.6);
      c.stroke();
    });
    // 縦の手すり
    tube(() => {
      c.beginPath();
      c.moveTo(x, y0);
      c.lineTo(x, y1);
      c.stroke();
    });

    // 留め具
    [[x, y0 + r], [x, barY], [x, y1 - r * 0.4]].forEach((p) => {
      rr(c, p[0] - r * 0.8, p[1] - r * 0.5, r * 1.6, r, r * 0.3);
      c.fillStyle = '#655e51';
      c.fill();
      c.fillStyle = 'rgba(255,240,205,0.22)';
      c.fillRect(p[0] - r * 0.6, p[1] - r * 0.38, r * 1.2, r * 0.2);
    });
  }

  function paintShelfAndCup(c) {
    const { u } = L;
    const p = L.cup;
    const x = p.x;
    const y = p.y;
    const a = p.w / 2;

    rr(c, -u * 0.3, y - u * 0.06, p.shelf + u * 0.3, u * 0.8, u * 0.12);
    c.fillStyle = '#63492f';
    c.fill();
    c.fillStyle = tone(C.lamp, 0.25);
    c.fillRect(0, y - u * 0.04, p.shelf - u * 0.09, u * 0.05);
    c.strokeStyle = 'rgba(34,22,12,0.4)';
    c.lineWidth = Math.max(1, u * 0.02);
    c.beginPath();
    c.moveTo(0, y + u * 0.26);
    c.quadraticCurveTo(u, y + u * 0.2, p.shelf - u * 0.15, y + u * 0.27);
    c.stroke();

    // 影
    c.fillStyle = 'rgba(24,16,10,0.4)';
    c.beginPath();
    c.ellipse(x + a * 0.2, y + u * 0.02, a * 1.05, u * 0.09, 0, 0, Math.PI * 2);
    c.fill();
    // 湯のみ
    const g = c.createLinearGradient(x - a, 0, x + a, 0);
    g.addColorStop(0, '#6f8a98');
    g.addColorStop(0.4, '#7b98a6');
    g.addColorStop(1, '#486475');
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(x - a, y - p.h);
    c.bezierCurveTo(x - a, y - p.h * 0.3, x - a * 0.86, y, x - a * 0.6, y);
    c.lineTo(x + a * 0.6, y);
    c.bezierCurveTo(x + a * 0.86, y, x + a, y - p.h * 0.3, x + a, y - p.h);
    c.closePath();
    c.fill();
    c.strokeStyle = 'rgba(226,214,186,0.6)';
    c.lineWidth = u * 0.045;
    c.beginPath();
    c.moveTo(x - a * 0.97, y - p.h * 0.56);
    c.quadraticCurveTo(x, y - p.h * 0.42, x + a * 0.97, y - p.h * 0.56);
    c.stroke();
    // 口とお茶
    c.fillStyle = '#a5b1b2';
    c.beginPath();
    c.ellipse(x, y - p.h, a, a * 0.26, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#8f8c4e';
    c.beginPath();
    c.ellipse(x, y - p.h + a * 0.03, a * 0.84, a * 0.18, 0, 0, Math.PI * 2);
    c.fill();
  }

  function paintSignBoard(c) {
    const { u, h } = L;
    const s = L.sign;
    c.fillStyle = '#463524';
    [0.2, 0.8].forEach((k) => c.fillRect(s.x + s.w * k - u * 0.06, s.y + s.h * 0.9, u * 0.12, h - s.y));
    rr(c, s.x + u * 0.04, s.y + u * 0.06, s.w, s.h, u * 0.14);
    c.fillStyle = 'rgba(24,16,10,0.4)';
    c.fill();
    rr(c, s.x, s.y, s.w, s.h, u * 0.14);
    c.fillStyle = '#5e4730';
    c.fill();
    rr(c, s.x + u * 0.08, s.y + u * 0.08, s.w - u * 0.16, s.h - u * 0.16, u * 0.08);
    c.fillStyle = '#b0a282';
    c.fill();
  }

  // 車内の絵。バスがゆれてずれた分は、絵のはしの 1 列をのばして埋める。
  function drawInterior(bob) {
    const { w, h } = L;
    const iw = interior.width;
    const ih = interior.height;
    if (bob > 0) ctx.drawImage(interior, 0, 0, iw, 1, 0, -bob, w, bob);
    if (bob < 0) ctx.drawImage(interior, 0, ih - 1, iw, 1, 0, h, w, -bob);
    ctx.drawImage(interior, 0, 0, w, h);
  }

  // 戸口の明かりが、車内にさしこむ。power: 0 = 無い、1 = ふつう。
  // color-dodge (割り算) で重ねるので、白くかすまず、物の色のまま温かく明るくなる。
  function drawLight(power) {
    if (power <= 0.003) return;
    const { w, h, cx, ox, ow, oh, top, bottom } = L;
    const y = bottom - oh * 0.15;
    ctx.save();
    ctx.beginPath();
    ctx.rect(-4, -h * 0.05, w + 8, h * 1.1);
    ctx.rect(ox, top, ow, oh);
    ctx.clip('evenodd');
    ctx.globalCompositeOperation = 'color-dodge';
    const g = ctx.createRadialGradient(cx, y, 0, cx, y, Math.hypot(w, h) * 0.55);
    g.addColorStop(0, mix('#000000', C.lamp, LIGHT_NEAR * power));
    g.addColorStop(1, mix('#000000', C.lamp, LIGHT_FAR * power));
    ctx.fillStyle = g;
    ctx.fillRect(-4, -h * 0.05, w + 8, h * 1.1);
    ctx.restore();
  }

  // ---------- 折り戸 ----------
  function doorOpenness(g) {
    if (g.phase === 'stop') return smooth(g.t / DOOR_OPEN_TIME);
    if (g.phase === 'closing') {
      return smooth(g.pressT / DOOR_OPEN_TIME) * (1 - smooth((g.t - g.pressT) / T.doorClose));
    }
    if (g.phase === 'caught') {
      // すき間を残して止まり、またゆっくり開く
      const k = (g.t - g.catchT) / T.catchHold;
      return 1 - 0.82 * smooth(k / 0.42) * (1 - smooth((k - 0.6) / 0.4));
    }
    if (g.phase === 'board') return 1 - smooth((g.t - g.boardT) / T.doorClose);
    return 0;
  }

  // 戸 1 枚が口をふさぐ横はば
  const doorCover = (open) => lerp(L.ow / 2, L.ow * FOLDED, open);

  function drawDoorPanel(xa, xb, insetA, insetB, shade, leading) {
    const { top, bottom, u } = L;
    const P = (a, v) => {
      const inset = lerp(insetA, insetB, a);
      return [lerp(xa, xb, a), lerp(top + inset, bottom - inset, v)];
    };
    const quad = (a0, v0, a1, v1) => [P(a0, v0), P(a1, v0), P(a1, v1), P(a0, v1)];
    const trace = (pts) => {
      pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
    };
    // ガラスは大きくして、置いてきた人や帰る影が、戸ごしに見えるようにする
    const outer = quad(0, 0, 1, 1);
    const glass = quad(0.11, 0.05, 0.89, 0.8);
    const lower = quad(0.15, 0.85, 0.85, 0.95);

    // ガラス
    ctx.beginPath();
    trace(glass);
    ctx.fillStyle = 'rgba(214,226,232,0.08)';
    ctx.fill();
    ctx.beginPath();
    trace([P(0.25, 0.8), P(0.55, 0.05), P(0.7, 0.05), P(0.4, 0.8)]);
    ctx.fillStyle = 'rgba(224,234,240,0.1)';
    ctx.fill();

    // わく
    ctx.beginPath();
    trace(outer);
    trace(glass);
    ctx.fillStyle = mix('#64796f', '#41524b', shade);
    ctx.fill('evenodd');
    ctx.strokeStyle = 'rgba(28,40,38,0.55)';
    ctx.lineWidth = Math.max(1, u * 0.025);
    ctx.stroke();

    // 下のかざり板
    ctx.beginPath();
    trace(lower);
    ctx.fillStyle = mix('#74897e', '#4b5d55', shade);
    ctx.fill();
    ctx.stroke();

    if (leading) {
      // 合わせ目のゴムと、黄色い取っ手
      const a = P(1, 0);
      const b = P(1, 1);
      ctx.strokeStyle = '#343d3b';
      ctx.lineWidth = Math.max(1.5, u * 0.05);
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
      const c0 = P(0.94, 0.4);
      const c1 = P(0.94, 0.62);
      ctx.strokeStyle = C.rail;
      ctx.lineCap = 'round';
      ctx.lineWidth = Math.min(u * 0.07, Math.abs(xb - xa) * 0.1);
      ctx.beginPath();
      ctx.moveTo(c0[0], c0[1]);
      ctx.lineTo(c1[0], c1[1]);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
  }

  function drawDoors(open) {
    const { ox, ow, oh } = L;
    const cover = doorCover(open);
    const inset = oh * 0.035 * Math.sin((Math.PI / 2) * open);
    [[ox, 1], [ox + ow, -1]].forEach((d) => {
      const hinge = d[0];
      const middle = hinge + (d[1] * cover) / 2;
      const edge = hinge + d[1] * cover;
      drawDoorPanel(hinge, middle, 0, inset, 0.15 + 0.45 * open, false);
      drawDoorPanel(middle, edge, inset, 0, 0.05 + 0.1 * open, true);
    });
  }

  // 閉まりかけた戸のふちに、そっとかかる手。だれの手でも、同じ形で見せる。
  function drawCatchHand(g, open) {
    const { ox, ow, oh, top } = L;
    const k = (g.t - g.catchT) / T.catchHold;
    const come = smooth((k - 0.2) / 0.24);
    const alpha = come * (1 - smooth((k - 0.74) / 0.22));
    if (alpha <= 0.003) return;

    const edge = ox + ow - doorCover(open);
    const s = Math.min(oh * 0.027, ow * 0.045);       // 指の太さ
    const len = Math.min(oh * 0.07, ow * 0.1);        // 指の長さ
    const y = top + oh * 0.5;
    const skin = mixHex(C.shadowNear, C.wall, 0.3);
    const line = mix(C.shadowNear, C.wall, 0.05, 0.6);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(-(1 - come) * len * 0.8, 0);

    // 霧の中へ消えていく腕
    const armX = edge - len * 1.7;
    const g1 = ctx.createLinearGradient(armX, 0, edge - len * 0.35, 0);
    g1.addColorStop(0, tone(skin, 0));
    g1.addColorStop(1, tone(skin, 1));
    poly(ctx, [
      [armX, y + s * 1.6], [edge - len * 0.3, y - s * 1.3],
      [edge - len * 0.3, y + s * 1.5], [armX, y + s * 4]
    ]);
    ctx.fillStyle = g1;
    ctx.fill();

    // 手のこう
    rr(ctx, edge - len * 0.62, y - s * 1.95, len * 0.8, s * 3.9, s * 1.2);
    ctx.fillStyle = skin;
    ctx.fill();

    // 戸のふちにかけた 4 本の指
    [0.78, 1, 0.94, 0.7].forEach((r, i) => {
      const fy = y + (i - 1.5) * s * 1.02;
      const fx = edge - len * 0.2;
      const fl = len * (r + 0.2);
      rr(ctx, fx + s * 0.1, fy - s * 0.3, fl, s * 0.92, s * 0.46);
      ctx.fillStyle = 'rgba(24,30,32,0.25)';
      ctx.fill();
      rr(ctx, fx, fy - s * 0.46, fl, s * 0.92, s * 0.46);
      ctx.fillStyle = skin;
      ctx.fill();
      ctx.strokeStyle = line;
      ctx.lineWidth = Math.max(0.75, s * 0.07);
      ctx.stroke();
    });
    ctx.restore();
  }

  // ---------- 動く車内の物 ----------
  function drawLever(g, env) {
    const { u } = L;
    const v = L.lever;
    const riding = g.phase === 'ride';
    const active = g.phase === 'stop' || g.phase === 'caught';
    let pressed = 0;
    if (g.phase === 'closing') {
      pressed = smooth((g.t - g.pressT) / 0.1);
    } else if (g.phase === 'caught') {
      const ct = g.t - g.catchT;
      pressed = smooth(ct / 0.1) * (1 - smooth((ct - T.catchHold * 0.6) / (T.catchHold * 0.35)));
    } else if (riding && g.pressT !== null) {
      pressed = 1 - smooth((g.t - g.departT) / 0.3);
    } else if (riding && env.putOffAge !== null) {
      pressed = smooth(env.putOffAge / 0.1) * (1 - smooth((env.putOffAge - 0.3) / 0.25));
    }
    const bright = riding ? env.canPutOff : active || pressed > 0;

    // まわりの床にもれる、温かい明るさ
    if (bright) {
      [0.2, 0.1].forEach((d) => {
        rr(ctx, v.x - u * d, v.y - u * d * 0.5, v.w + u * d * 2, v.h + u * d * 1.5, u * (0.24 + d));
        ctx.fillStyle = tone(C.lamp, 0.09);
        ctx.fill();
      });
    }

    // 台
    rr(ctx, v.x + u * 0.03, v.y + u * 0.12, v.w, v.h, u * 0.24);
    ctx.fillStyle = 'rgba(24,16,10,0.4)';
    ctx.fill();
    rr(ctx, v.x, v.y + u * 0.04, v.w, v.h, u * 0.24);
    ctx.fillStyle = '#463f35';
    ctx.fill();
    ctx.strokeStyle = tone(C.lamp, 0.28);
    ctx.lineWidth = Math.max(1, u * 0.025);
    ctx.stroke();

    // 黄色いレバー。押しても何も起きない時は、くすんだ色にする。
    const fade = bright ? 0 : 0.5;
    const dull = '#85784f';
    const bx = v.x + u * 0.12;
    const bw = v.w - u * 0.24;
    const bh = v.h - u * 0.26;
    const by = v.y + u * 0.02 + u * 0.11 * pressed;
    rr(ctx, bx, by + u * 0.13 * (1 - pressed * 0.8), bw, bh, u * 0.2);
    ctx.fillStyle = mix(C.rail, '#5a3f0e', 0.65);
    ctx.fill();
    rr(ctx, bx, by, bw, bh, u * 0.2);
    const grad = ctx.createLinearGradient(0, by, 0, by + bh);
    grad.addColorStop(0, mix(mixHex(C.rail, C.lamp, 0.35), dull, fade));
    grad.addColorStop(0.5, mix(C.rail, dull, fade));
    grad.addColorStop(1, mix(mixHex(C.rail, '#b87a0c', 0.45), dull, fade));
    ctx.fillStyle = grad;
    ctx.fill();
    rr(ctx, bx + u * 0.12, by + u * 0.05, bw - u * 0.24, u * 0.06, u * 0.03);
    ctx.fillStyle = tone(C.lamp, bright ? 0.6 : 0.25);
    ctx.fill();

    // 両はしのねじ
    [bx + u * 0.22, bx + bw - u * 0.22].forEach((x) => {
      ctx.beginPath();
      ctx.arc(x, by + bh * 0.54, u * 0.07, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(84,58,18,0.6)';
      ctx.fill();
    });

    const text = riding ? '降りてもらう' : 'ドアを閉める';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tone(DARK_INK, fade ? 0.8 : 1);
    fitFont(ctx, text, bw - u * 0.7, v.letter, 'bold');
    ctx.fillText(text, v.x + v.w / 2, by + bh * 0.55);
  }

  // 行き先の板。止まっている間は、いまの停留所。着く少し前に、くるりと「次は …」に変わる。
  function drawSignText(g, rt) {
    const { u } = L;
    const s = L.sign;
    let index = g.stop;
    let coming = false;
    let flip = 1;
    if (g.phase === 'end') {
      index = g.stop + 1;
    } else if (g.phase === 'ride') {
      const at = rideSeconds(g.stop) - SIGN_LEAD;
      // 板が変わり始めた後に降りてもらう場面になっても、板は途中で止まらない
      const late = g.putOffT !== null && g.putOffT - g.departT > at;
      const k = clamp(((late ? g.t - g.departT : rt) - at) / SIGN_FLIP, 0, 1);
      if (k >= 0.5) {
        index = g.stop + 1;
        coming = true;
      }
      flip = Math.max(0.02, Math.abs(Math.cos(Math.PI * k)));
    }
    const rest = Math.max(0, g.trip.stops.length - (g.stop + 1));
    const name = (coming ? '次は ' : '') + stopAt(g.trip, index).name;
    const left = 'のこり ' + rest + ' か所';

    ctx.save();
    ctx.translate(s.x + s.w / 2, s.y + s.h * 0.38);
    ctx.scale(1, flip);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = DARK_INK;
    fitFont(ctx, name, s.w - u * 0.34, u * 0.4, 'bold');
    ctx.fillText(name, 0, 0);
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = tone(DARK_INK, 0.88);
    fitFont(ctx, left, s.w - u * 0.4, u * 0.27, 'normal');
    ctx.fillText(left, s.x + s.w / 2, s.y + s.h * 0.73);
  }

  function drawSteam(clock) {
    const { u } = L;
    const p = L.cup;
    const y0 = p.y - p.h - u * 0.04;
    const rise = u * 1.05;
    const parts = 12;
    ctx.save();
    ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const x0 = p.x + (i - 1) * p.w * 0.24;
      const at = (k) => [
        x0 + Math.sin(k * 5 - clock * 1.1 + i * 2.1) * u * 0.11 * (0.3 + k),
        y0 - k * rise * (0.82 + 0.18 * Math.sin(clock * 0.5 + i))
      ];
      for (let j = 0; j < parts; j++) {
        const k = j / parts;
        const a = at(k);
        const b = at((j + 1) / parts);
        ctx.strokeStyle = 'rgba(255,230,190,' + 0.36 * Math.sin(Math.PI * (k * 0.9 + 0.08)) + ')';
        ctx.lineWidth = u * (0.06 + 0.07 * k);
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // 画面の大きさに合わせて、動かない車内の絵を作り直す
  function resize() {
    interior = makeCanvas(ctx.canvas.width, ctx.canvas.height);
    const c = interior.getContext('2d');
    c.scale(L.dpr, L.dpr);
    paintInterior(c);
  }

  function init(context) {
    ctx = context;
  }

  return {
    init, resize, drawInterior, drawLight, doorOpenness, drawDoors, drawCatchHand,
    drawLever, drawSignText, drawSteam
  };
})();
