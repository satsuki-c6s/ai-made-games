// 車内の鏡と、乗った人を描く所。降りてもらう場面もここ。
// 客は番号で引く (0〜11 = 1 人目、12〜23 = 2 人目)。
window.BusMirror = (function () {
  'use strict';

  const BUS = window.BUS;
  const C = BUS.colors;
  const {
    L, clamp, lerp, smooth, bump, mix, loaded, makeCanvas, rr, poly, rideSeconds, tagSpot, pinTag
  } = window.BusDraw;
  const {
    SWAY_ROT, SWAY_BOB, MELT_SOFT, fullHeight, footAt, nearAt, drawFigure
  } = window.BusPeople;

  const SEATS = 8;
  const SEAT_MOVE = 0.6;     // 1 つとなりの席へつめる時間 (秒)
  const SIZE_LEAVE = 0.385;  // 降りた人が、霧に消える所の大きさ (戸口 = 1)

  // 薄暗い鏡の中の色 (上と下)
  const ROOM = ['#5b574c', '#3b382f'];
  const SEAT = ['#4c665c', '#385047'];
  const FRAME = '#3f3930';
  const FRAME_LIGHT = 'rgba(255,226,170,0.28)';
  const PANE_LINE = '#4c4536';
  const DIM = 'rgba(31,42,56,0.2)';   // 乗っている人にも、薄暗さをかける

  let ctx = null;
  const mirrorCache = new Map();  // 鏡に映る人の絵 (画面の大きさが変わったら作り直す)

  // 鏡の中の、左から i 番目の席 (つめている途中は、i が半ぱな数になる)
  function seatOf(i) {
    const m = L.mirror;
    const space = m.w / SEATS;
    const w = Math.min(space * 0.74, m.h * 1.2);
    const h = m.h * 0.62;
    const cx = m.x + space * (i + 0.5);
    return { cx, x: cx - w / 2, y: m.y + m.h - h, w, h, space };
  }

  const mirrorRadius = () => Math.min(L.u * 0.4, L.mirror.h * 0.35);

  // 上から下へ、2 つの色をつなぐ
  function fade(c, y0, y1, colors) {
    const g = c.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, colors[0]);
    g.addColorStop(1, colors[1]);
    return g;
  }

  // ---------- 動かない鏡 ----------
  function paintMirror(c) {
    const { u } = L;
    const m = L.mirror;
    const radius = mirrorRadius();

    // つり金具
    c.fillStyle = '#4a4338';
    [0.2, 0.8].forEach((k) => c.fillRect(m.x + m.w * k - u * 0.06, 0, u * 0.12, m.y + u * 0.1));

    // 影
    rr(c, m.x + u * 0.03, m.y + u * 0.06, m.w, m.h, radius);
    c.fillStyle = 'rgba(18,20,26,0.35)';
    c.fill();

    c.save();
    rr(c, m.x, m.y, m.w, m.h, radius);
    c.clip();

    c.fillStyle = fade(c, m.y, m.y + m.h, ROOM);
    c.fillRect(m.x, m.y, m.w, m.h);

    // 鏡の中の窓。外は、夜明け前の空の色。
    const panes = 5;
    const pw = m.w / panes;
    const sky = [mix(C.sky, C.fogTop, 0.3), mix(C.sky, C.fogBottom, 0.15)];
    for (let i = 0; i < panes; i++) {
      rr(c, m.x + pw * (i + 0.08), m.y + m.h * 0.12, pw * 0.84, m.h * 0.44, u * 0.1);
      c.fillStyle = fade(c, m.y, m.y + m.h * 0.56, sky);
      c.fill();
      c.strokeStyle = PANE_LINE;
      c.lineWidth = Math.max(1, u * 0.04);
      c.stroke();
    }

    // 空の座席
    for (let i = 0; i < SEATS; i++) {
      const s = seatOf(i);
      rr(c, s.x + s.w * 0.03, s.y + s.h * 0.05, s.w, s.h * 1.3, s.w * 0.16);
      c.fillStyle = 'rgba(18,20,24,0.32)';
      c.fill();
      rr(c, s.x, s.y, s.w, s.h * 1.3, s.w * 0.16);
      c.fillStyle = fade(c, s.y, s.y + s.h, SEAT);
      c.fill();
      // 背もたれの白い布
      rr(c, s.x + s.w * 0.12, s.y - s.h * 0.02, s.w * 0.76, s.h * 0.32, s.w * 0.08);
      c.fillStyle = '#928e82';
      c.fill();
      // 座る所
      rr(c, s.x - s.w * 0.03, s.y + s.h * 0.7, s.w * 1.06, s.h * 0.6, s.w * 0.12);
      c.fillStyle = '#435c52';
      c.fill();
      c.strokeStyle = 'rgba(255,240,210,0.14)';
      c.lineWidth = Math.max(1, u * 0.02);
      c.beginPath();
      c.moveTo(s.x + s.w * 0.08, s.y + s.h * 0.75);
      c.lineTo(s.x + s.w * 0.92, s.y + s.h * 0.75);
      c.stroke();
    }
    c.restore();

    rr(c, m.x, m.y, m.w, m.h, radius);
    c.strokeStyle = FRAME;
    c.lineWidth = m.line;
    c.stroke();
    c.strokeStyle = FRAME_LIGHT;
    c.lineWidth = Math.max(1, u * 0.02);
    c.stroke();
  }

  // 鏡のつや。r は鏡の四角。
  function paintGloss(c, r) {
    const slant = Math.min(r.h * 0.7, r.w * 0.3);
    c.fillStyle = 'rgba(214,226,236,0.07)';
    [[0.1, 0.07], [0.2, 0.02], [0.72, 0.05]].forEach((s) => {
      const x = r.x + r.w * s[0];
      const ww = r.w * s[1];
      poly(c, [[x, r.y + r.h], [x + slant, r.y], [x + slant + ww, r.y], [x + ww, r.y + r.h]]);
      c.fill();
    });
  }

  // ---------- 鏡の中のしぐさ ----------
  const GESTURE_FROM = 1;     // 発車してから、最初の人のしぐさまで (秒)
  const GESTURE_GAP = 1.1;    // 次の人のしぐさまでの間 (秒)。人が多い時は、もっと短い
  const GESTURE_REST = 0.5;   // 次の停留所に着く前に、空けておく時間 (秒)
  const NOD_TIME = 0.8;       // 会釈の長さ (秒)
  const TILT_TIME = 1;        // 首をゆっくりかたむける長さ (秒)
  const ALT_MIN = 0.3;        // 「動いた時の絵」を、鏡の中で出す一番短い時間 (秒)

  const STILL = { alt: false, rot: 0, sy: 1 };

  // だめな客のしぐさ。since: 始まってからの秒
  function uneasy(guest, since) {
    if (since < 0) return STILL;
    const alt = BUS.cast[guest.id].alt;
    if (alt) {
      const hold = Math.max(ALT_MIN, alt.clear ? alt.clear[0] : 0);
      return since < hold ? { alt: true, rot: 0, sy: 1 } : STILL;
    }
    const k = since / TILT_TIME;
    return k < 1 ? { alt: false, rot: 9 * bump(k), sy: 1 } : STILL;
  }

  // よい客の会釈
  function nod(since) {
    const k = since / NOD_TIME;
    return k > 0 && k < 1 ? { alt: false, rot: 0, sy: 1 - 0.07 * bump(k) } : STILL;
  }

  // 走っている間のしぐさ。いま乗った人から左へ、1 人ずつ順に 1 度する。
  // 降りてもらえるのは、最後に乗った人だけなので、手がかりを先に見せて、押す時間を残す。
  // だめな客は、みんなが終わった後に、もう 1 度見せる。
  function gesturesOf(g, elapsed) {
    const guests = g.trip.guests;
    // 途中で降りてもらっても、残った人の順番は変えない
    const riders = g.putOffT === null ? g.onboard : g.onboard.concat(g.putOff);
    const seen = Math.min(SEATS, riders.length);
    const turns = seen + (riders.some((n) => !guests[n].ok) ? 1 : 0);
    const room = rideSeconds(g.stop) - GESTURE_FROM - GESTURE_REST;
    const gap = Math.min(GESTURE_GAP, room / Math.max(1, turns));
    const time = elapsed - GESTURE_FROM;
    return (index) => {
      const order = riders.length - 1 - riders.indexOf(index);
      if (order >= seen) return STILL;
      const since = time - order * gap;
      if (guests[index].ok) return nod(since);
      const again = time - seen * gap;
      return uneasy(guests[index], again >= 0 ? again : since);
    };
  }

  // ---------- 鏡に映る人 ----------
  // 鏡の大きさに合わせた、その人の絵。face の範囲が全部、席の所に見える。
  // 札を付けた人は、札も切れずに見えるように、少し小さく映す。
  function mirrorFigure(guest) {
    const key = guest.id + ' ' + guest.tag;
    if (mirrorCache.has(key)) return mirrorCache.get(key);
    const who = BUS.cast[guest.id];
    const img = loaded(who.img);
    if (!img) return null;
    const m = L.mirror;
    const d = L.dpr;
    const space = seatOf(0).space;
    const iw = img.naturalWidth;
    const ih = img.naturalHeight;
    const [x0, y0, x1, faceEnd] = who.face;
    const tagEnd = guest.tag ? tagSpot(who)[1] + BUS.tagSize / 2 + 0.015 : 0;
    const y1 = Math.min(1, Math.max(faceEnd, tagEnd));
    const scale = Math.min((m.h * 0.9) / (ih * (y1 - y0)), (space * 0.9) / (iw * (x1 - x0)));

    // 1 つの席のはばに切り、となりへ出る所は、はしをぼかす
    const sheet = (source) => {
      if (!source) return null;
      const cv = makeCanvas(space * d, ih * scale * d);
      const c = cv.getContext('2d');
      const w = iw * scale * d;
      const x = cv.width / 2 - ((x0 + x1) / 2) * w;
      c.imageSmoothingQuality = 'high';
      c.drawImage(source, x, 0, w, cv.height);
      pinTag(c, who, guest.tag, x, 0, w, cv.height);
      const g = c.createLinearGradient(0, 0, cv.width, 0);
      g.addColorStop(0, 'rgba(0,0,0,' + (x < 0 ? 0 : 1) + ')');
      g.addColorStop(0.05, 'rgba(0,0,0,1)');
      g.addColorStop(0.95, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,' + (x + w > cv.width ? 0 : 1) + ')');
      c.globalCompositeOperation = 'destination-in';
      c.fillStyle = g;
      c.fillRect(0, 0, cv.width, cv.height);
      return cv;
    };

    const fig = {
      main: sheet(img),
      alt: who.alt ? sheet(loaded(who.alt.img)) : null,
      w: space,
      h: ih * scale,
      seen: ih * y1 * scale,            // 絵の上から、鏡に映る所の下のはしまで
      bottom: m.y + Math.min(m.h, m.h * 0.14 + ih * (y1 - y0) * scale)
    };
    mirrorCache.set(key, fig);
    return fig;
  }

  function drawSeated(guest, seat, act, alpha, shake) {
    if (alpha <= 0.003) return;
    const fig = mirrorFigure(guest);
    if (!fig) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(seatOf(seat).cx, fig.bottom + (1 - alpha) * L.mirror.h * 0.06);
    ctx.rotate(((act.rot + shake) * Math.PI) / 180);
    ctx.scale(1, act.sy);
    ctx.drawImage(act.alt && fig.alt ? fig.alt : fig.main, -fig.w / 2, -fig.seen, fig.w, fig.h);
    ctx.restore();
  }

  function drawMirror(g, env, moving) {
    const m = L.mirror;
    const guests = g.trip.guests;
    const riding = g.phase === 'ride';
    const elapsed = riding ? g.t - g.departT : 0;
    const inset = m.line / 2;
    const count = g.onboard.length;
    const hidden = Math.max(0, count - SEATS);   // 奥へ行って、見えない人の数
    // この停留所で最後に乗った人が、席に着き始めてからの秒。
    // 1 人目は、2 人目の番の間に、先に席に着く。
    const newcomer = g.seatT !== null && g.putOffT === null;
    const seatAge = newcomer ? g.t - g.seatT : 0;
    const actOf = riding ? gesturesOf(g, elapsed) : () => STILL;

    // 席をつめる動き。9 人目からが乗ると左へつめ、その人が降りると元へもどる。
    let slide = 0;
    if (newcomer && hidden > 0) slide = 1 - smooth(seatAge / SEAT_MOVE);
    else if (riding && g.putOffT !== null && count >= SEATS) {
      slide = smooth(env.putOffAge / SEAT_MOVE) - 1;
    }

    ctx.save();
    rr(ctx, m.x + inset, m.y + inset, m.w - inset * 2, m.h - inset * 2, mirrorRadius() - inset);
    ctx.clip();

    for (let i = Math.max(0, hidden - 1); i < count; i++) {
      const index = g.onboard[i];
      // いま乗ったばかりの人は、席に着くところから見せる
      const fresh = newcomer && i === count - 1;
      const seat = i - hidden + (fresh ? 0 : slide);
      if (seat <= -1) continue;
      let alpha = clamp(1 + seat, 0, 1);
      if (fresh) alpha = smooth(seatAge / 0.4);
      const shake = 0.6 * moving * Math.sin(env.clock * 1.7 + index * 1.3);
      drawSeated(guests[index], seat, actOf(index), alpha, shake);
    }

    // 降りてもらう人は、席を立つ
    if (riding && env.putOffAge !== null) {
      const seat = Math.min(count, SEATS - 1);
      drawSeated(guests[g.putOff], seat, STILL, 1 - smooth(env.putOffAge / 0.35), 0);
    }

    ctx.fillStyle = DIM;
    ctx.fillRect(m.x, m.y, m.w, m.h);
    paintGloss(ctx, m);
    ctx.restore();
  }

  // ---------- 降りてもらう場面 ----------
  // k = 場面の進み (0〜1)。止まる → 戸が開く → 降りて霧へ帰る → 戸が閉まる → 走り出す。
  const LEAVE_OUTSIDE = 0.42;   // ここから後は、戸の外にいる

  const leavingDoor = (k) => smooth((k - 0.23) / 0.17) * (1 - smooth((k - 0.6) / 0.16));

  function drawLeaving(g, k, shiftPx, thick) {
    const come = smooth((k - 0.28) / 0.1);
    const alpha = come * (1 - smooth((k - 0.72) / 0.23));
    if (alpha <= 0.003) return;

    const guest = g.trip.guests[g.putOff];
    const who = BUS.cast[guest.id];
    const { cx, ow, oh, top } = L;
    const out = smooth((k - 0.3) / 0.12);                          // ステップを降りる
    const q = lerp(1, SIZE_LEAVE, smooth((k - 0.4) / 0.42));       // 霧の奥へ歩く
    const ph = oh * fullHeight(who.height) * q * lerp(1.04, 1, out);
    const sway = Math.sin(Math.PI * k * 5);
    const near = nearAt(q);

    drawFigure({
      who: who,
      path: who.img,
      x: cx + 0.16 * ow * (1 - come) + shiftPx,
      y: top + oh * footAt(q),
      ph: ph,
      sx: 1,
      sy: 1,
      lift: Math.abs(sway) * SWAY_BOB * ph * out,
      angle: (sway * SWAY_ROT * Math.PI) / 180,
      alpha: alpha,
      near: near,
      headNear: near,
      lo: lerp(1.02, -MELT_SOFT, smooth((k - 0.42) / 0.28)),
      thick: thick,
      tag: guest.tag,
      tagAlpha: 1
    });
  }

  function resize() {
    mirrorCache.clear();
  }

  function init(context) {
    ctx = context;
  }

  return {
    LEAVE_OUTSIDE, init, resize,
    paintMirror, drawMirror, leavingDoor, drawLeaving
  };
})();
