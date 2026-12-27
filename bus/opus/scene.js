// 停留所の景色・霧の雲・窓の外を描く所。始めの画面の山道と、終わりの画面の町もここ。
window.BusScene = (function () {
  'use strict';

  const BUS = window.BUS;
  const T = BUS.time;
  const C = BUS.colors;
  const {
    L, clamp, lerp, smooth, hash, mix, mixHex, tone, loaded, makeCanvas, blank, oval, blur,
    evenLight, rideSeconds, stopAt
  } = window.BusDraw;
  const { HORIZON, seenTime } = window.BusPeople;

  // バスの走り方 (長さは戸の口の横はばを 1 とする)
  const ACC = 2;           // 置いてきた人が 1 秒ほど見えるように、ゆっくり走り出す
  const DEC = 1.6;
  const SPEED = 2.2;
  const OFF_BRAKE = 0.25;  // 降りてもらう場面のうち、止まる・走り出すのに使う割合

  // 夜明け前の色と明るさ (明るさは 0〜255 の平均)
  const CLOUD = '#c6d0d8';
  const DAWN = '#a9b8d0';  // 停留所の絵にかける色
  const SCENE_LIGHT = 148;
  const TOWN_LIGHT = 176;
  const SCENE_OVER = 1.08; // 停留所の絵は少し大きめに置き、走りだした時に絵のはしを見せない
  const PLATE_MAX = 6;     // 作った停留所の絵を取っておく数

  // 停留所 (BUS.stops の番号) ごとの、霧の濃さ (0 = うすい、1 = 一番濃い) と、空気の色
  const PLACE_AIR = [
    { fog: 0.2, color: '#ffe9c8' },
    { fog: 0.3, color: '#dfeacb' },
    { fog: 0.45, color: '#f0e0c6' },
    { fog: 0.6, color: '#cfdce3' },
    { fog: 0.35, color: '#dfe6d2' },
    { fog: 0.6, color: '#d3dbe0' },
    { fog: 0.3, color: '#dfeacb' },
    { fog: 0.4, color: '#f0e0c6' }
  ];
  const TOWN_AIR = { fog: 0, color: '#fbe3bd' };

  let ctx = null;
  let cloudBack = null;
  let cloudFront = null;
  let tree = null;
  let fogWork = null;         // 手前の霧の下書き
  let townPlate = null;       // 終わりの画面の町の絵
  const plates = new Map();   // 夜明け前の色にした停留所の絵 (画面の大きさが変わったら作り直す)

  // ---------- 霧の雲と木 ----------
  function makeCloud(seed) {
    const w = 1024;
    const h = 256;
    const cv = makeCanvas(w, h);
    const c = cv.getContext('2d');
    for (let i = 0; i < 30; i++) {
      const r = 46 + hash(seed + i) * 56;
      const x = hash(seed + i + 100) * w;
      const y = r + hash(seed + i + 200) * (h - r * 2);
      const a = 0.16 + hash(seed + i + 300) * 0.22;
      [-w, 0, w].forEach((shift) => {
        c.save();
        c.translate(x + shift, y);
        c.scale(1.9, 1);
        const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
        [[0, 1], [0.5, 0.55], [1, 0]].forEach((s) => g.addColorStop(s[0], tone(CLOUD, a * s[1])));
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, r, 0, Math.PI * 2);
        c.fill();
        c.restore();
      });
    }
    return cv;
  }

  function makeTree() {
    const cv = makeCanvas(220, 340);
    const c = cv.getContext('2d');
    c.fillStyle = '#56666c';
    c.fillRect(103, 270, 14, 52);
    for (let i = 0; i < 5; i++) {
      const y = 24 + i * 48;
      const half = 26 + i * 13;
      c.beginPath();
      c.moveTo(110, y);
      c.quadraticCurveTo(110 + half * 0.5, y + 52, 110 + half, y + 78);
      c.quadraticCurveTo(110, y + 92, 110 - half, y + 78);
      c.quadraticCurveTo(110 - half * 0.5, y + 52, 110, y);
      c.fill();
    }
    return blur(cv, 5);
  }

  // 雲の絵を、x0 から x1 までいっぱいに並べる
  function tileCloud(c, img, y, h, offset, x0, x1) {
    const d = L.dpr;
    const tile = Math.round(Math.max(L.ow * 1.7, h * 3) * d) / d;
    const shift = ((offset % tile) + tile) % tile;
    let x = Math.round((L.ox - shift) * d) / d;
    while (x > x0) x -= tile;
    for (; x < x1; x += tile) {
      if (x + tile > x0) c.drawImage(img, x, y, tile, h);
    }
  }

  function drawCloud(img, y, h, offset, alpha, x0, x1) {
    if (alpha <= 0.003) return;
    ctx.save();
    ctx.globalAlpha = alpha;
    tileCloud(ctx, img, y, h, offset, x0, x1);
    ctx.restore();
  }

  // 手前の霧。lo より下はとけて消え、hi より上は残る (戸の口の下からの高さの割合)。
  function drawFrontFog(offset, alpha, lo, hi) {
    const { ox, ow, oh, top, dpr } = L;
    const y = top + oh * 0.4;
    const fh = oh * 0.6;
    if (hi <= 0) {
      drawCloud(cloudFront, y, fh, offset, alpha, ox, ox + ow);
      return;
    }
    if (lo >= 0.6) return;

    const px = Math.round(ox * dpr);
    const py = Math.round(y * dpr);
    fogWork = blank(fogWork, Math.ceil(ow * dpr) + 1, Math.ceil(fh * dpr) + 1);
    const c = fogWork.getContext('2d');
    c.setTransform(dpr, 0, 0, dpr, -px, -py);
    tileCloud(c, cloudFront, y, fh, offset, ox, ox + ow);
    c.globalCompositeOperation = 'destination-in';
    const g = c.createLinearGradient(0, top + oh * (1 - lo), 0, top + oh * (1 - hi));
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, 'rgba(0,0,0,1)');
    c.fillStyle = g;
    c.fillRect(ox - 2, y - 2, ow + 6, fh + 6);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.drawImage(fogWork, px / dpr, py / dpr, fogWork.width / dpr, fogWork.height / dpr);
    ctx.restore();
  }

  // 両わきの窓の外を流れる、手前の霧。窓の外は、戸の口より暗い夜明け前の空の色にする。
  function drawWindowFog(offset, alpha) {
    L.windows.forEach((r) => {
      ctx.save();
      ctx.beginPath();
      ctx.rect(r.x, r.y, r.w, r.h);
      ctx.clip();
      drawCloud(cloudFront, r.y - r.h * 0.05, r.h * 1.15, offset, alpha, r.x, r.x + r.w);
      ctx.fillStyle = tone(C.sky, 0.48);
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.restore();
    });
  }

  // 木の並び。size: 木の大きさ、base: 根もとの高さ (戸の口の高さの割合)
  function drawTrees(travelPx, alpha, size, base, seed) {
    const { w, ow, oh, top } = L;
    const sp = ow * 0.62 * size;
    const margin = oh * size;
    const from = Math.floor((travelPx - margin) / sp);
    const to = Math.ceil((travelPx + w + margin) / sp);
    ctx.save();
    for (let k = from; k <= to; k++) {
      const n = k + seed;
      const th = oh * (0.42 + 0.34 * hash(n + 9)) * size;
      const tw = (th * tree.width) / tree.height;
      const x = k * sp + hash(n + 40) * sp * 0.6 - travelPx;
      const y = top + oh * (base + 0.12 * size * hash(n + 70));
      ctx.globalAlpha = clamp(alpha * (0.35 + 0.4 * hash(n + 110)), 0, 1);
      ctx.drawImage(tree, x - tw / 2, y - th, tw, th);
    }
    ctx.restore();
  }

  // 停留所と停留所の間の道ばた (地面・ガードレール・草)。leg は、次の停留所までの道のり。
  // 停留所からの道のりで置くので、着く時は自然に通りすぎている。
  function drawRoadside(dist, leg) {
    const { w, cx, ow, oh, top, bottom } = L;
    const xOf = (s) => cx + (s - dist) * ow;
    const reach = w / 2 / ow + 0.2;

    // 地面
    const g = ctx.createLinearGradient(0, top + oh * 0.6, 0, bottom);
    g.addColorStop(0, 'rgba(122,134,134,0)');
    g.addColorStop(0.3, 'rgba(122,134,134,0.45)');
    g.addColorStop(1, 'rgba(108,118,118,0.65)');
    ctx.fillStyle = g;
    ctx.fillRect(0, top + oh * 0.6, w, oh * 0.45);

    // 道の向こうのガードレール
    const first = 0.8;
    const last = leg - 0.8;
    const from = Math.max(first, dist - reach);
    const to = Math.min(last, dist + reach);
    const gap = 0.36;
    const y = top + oh * 0.71;
    if (to > from) {
      ctx.fillStyle = '#5f6b70';
      for (let n = Math.ceil((from - first) / gap); first + n * gap <= to; n++) {
        ctx.fillRect(xOf(first + n * gap) - ow * 0.006, y - oh * 0.07, ow * 0.012, oh * 0.075);
      }
      ctx.fillStyle = '#a3adb0';
      ctx.fillRect(xOf(from), y - oh * 0.068, (to - from) * ow, oh * 0.026);
      ctx.fillStyle = 'rgba(78,90,94,0.8)';
      ctx.fillRect(xOf(from), y - oh * 0.044, (to - from) * ow, oh * 0.006);
    }

    // 手前の草
    ctx.save();
    ctx.strokeStyle = 'rgba(80,97,90,0.75)';
    ctx.lineCap = 'round';
    ctx.lineWidth = Math.max(1, oh * 0.005);
    const near = 0.7;
    for (let n = Math.floor((dist - near) / 0.2); n <= Math.ceil((dist + near) / 0.2); n++) {
      const s = n * 0.2 + hash(n + 21) * 0.14;
      if (s < 0.65 || s > leg - 0.65) continue;
      const x = xOf(s);
      const gy = top + oh * (0.79 + 0.17 * hash(n + 57));
      const gh = oh * (0.022 + 0.025 * hash(n + 83));
      ctx.beginPath();
      [-0.5, 0, 0.5].forEach((d) => {
        ctx.moveTo(x + d * gh * 0.4, gy);
        ctx.lineTo(x + d * gh * 1.3, gy - gh * (1 - Math.abs(d) * 0.4));
      });
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---------- バスの走り ----------
  // その停留所から、次の停留所までの道のり。長く走る所は、その分だけ遠い。
  const legOf = (stop) => SPEED * (rideSeconds(stop) - ACC / 2 - DEC / 2);

  // 始めの停留所から、index 番目の停留所までの道のり
  function travelled(index) {
    let sum = 0;
    for (let i = 0; i < index; i++) sum += legOf(i);
    return sum;
  }

  // rt 秒走った所。total は、その走りの全部の秒。
  function rideDist(rt, total) {
    const x = clamp(rt, 0, total);
    if (x < ACC) return (SPEED * x * x) / (2 * ACC);
    if (x > total - DEC) {
      const rest = total - x;
      return SPEED * (total - ACC / 2 - DEC / 2) - (SPEED * rest * rest) / (2 * DEC);
    }
    return SPEED * (x - ACC / 2);
  }

  function rideSpeed(rt, total) {
    const x = clamp(rt, 0, total);
    return SPEED * Math.min(1, x / ACC, (total - x) / DEC);
  }

  // いまの走り。dist = 停留所からの道のり、speed = 速さ、halt = 降りてもらうために止まった所。
  // 途中で止まっても、次の停留所までの道のりは変えず、残りの走りを少しだけゆっくりにする。
  function busMotion(g, rt, env) {
    const ride = rideSeconds(g.stop);
    if (env.putOffAge === null) {
      return { dist: rideDist(rt, ride), speed: rideSpeed(rt, ride), halt: 0 };
    }
    const age = env.putOffAge;
    const total = env.putOffTime;
    const r0 = g.putOffT - g.departT;
    const d0 = rideDist(r0, ride);
    const v = rideSpeed(r0, ride);
    const rest = Math.max(legOf(g.stop) - d0, 1e-6);
    // 止まるのにかける秒。着く直前なら、行きすぎないように短くする。
    const b = Math.max(total * OFF_BRAKE * Math.min(1, ride - r0), 1e-3);
    const used = (b * v) / (1 + (b * v) / (2 * rest));
    const keep = 1 - used / rest;
    const halt = d0 + (v * b) / 2;
    if (age >= total) {
      return {
        dist: d0 + used + (rideDist(rt, ride) - d0) * keep,
        speed: rideSpeed(rt, ride) * keep,
        halt
      };
    }
    const x = Math.min(age, b);
    const a = Math.max(0, age - (total - b));
    return {
      dist: d0 + v * (x - (x * x) / (2 * b)) + (v * keep * a * a) / (2 * b),
      speed: age < b ? v * (1 - age / b) : (v * keep * a) / b,
      halt
    };
  }

  // ---------- 外の景色 ----------
  // 人が見えてくるのに合わせて、その場の霧が晴れた割合 (0〜1)。
  // clearAt で 1 になり、どの停留所でも同じ見え方になる。走りだすと、また霧が出る。
  function clearing(g) {
    if (g.phase === 'title' || g.phase === 'end') return 0;
    const k = smooth((seenTime(g) - g.shadowEnd) / T.face);
    return g.phase === 'ride' ? k * (1 - smooth((g.t - g.departT) / 1.2)) : k;
  }

  const airAt = (trip, index) => (
    index < trip.stops.length ? PLACE_AIR[trip.stops[index]] : TOWN_AIR
  );

  // いまの場所の空気。thick: 霧の濃さ (0〜1)、color: 空気の色、tint: その色の強さ
  function airOf(g, dist) {
    const index = g.phase === 'end' ? g.stop + 1 : g.stop;
    const k = g.phase === 'ride' ? smooth(dist / legOf(g.stop)) : 0;
    const a = airAt(g.trip, index);
    const b = airAt(g.trip, index + 1);
    const rest = 1 - clearing(g);
    return {
      thick: lerp(a.fog, b.fog, k) * rest,
      color: mixHex(a.color, b.color, k),
      tint: 0.07 * rest
    };
  }

  function fogGradient(y0, y1) {
    const g = ctx.createLinearGradient(0, y0, 0, y1);
    g.addColorStop(0, C.fogTop);
    g.addColorStop(1, C.fogBottom);
    return g;
  }

  // 絵を、w × h をすき間なくおおう大きさで、真ん中に描く
  function cover(c, img, w, h) {
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const iw = img.naturalWidth * s;
    const ih = img.naturalHeight * s;
    c.imageSmoothingQuality = 'high';
    c.drawImage(img, (w - iw) / 2, (h - ih) / 2, iw, ih);
  }

  // 停留所の絵。夜明け前の色にし、明るさをどこも同じにそろえる。
  // soft なら、両はしを霧にとかす (動いている時に使う)。
  function scenePlate(path, img, soft) {
    const key = path + (soft ? ' soft' : '');
    if (plates.has(key)) return plates.get(key);
    const d = soft ? 1 : L.dpr;
    const cv = makeCanvas(L.ow * SCENE_OVER * d, L.oh * SCENE_OVER * d);
    const c = cv.getContext('2d');
    if (soft) {
      c.drawImage(scenePlate(path, img, false), 0, 0, cv.width, cv.height);
      c.globalCompositeOperation = 'destination-in';
      const g = c.createLinearGradient(0, 0, cv.width, 0);
      [[0, 0], [0.28, 1], [0.72, 1], [1, 0]].forEach((s) => {
        g.addColorStop(s[0], 'rgba(0,0,0,' + s[1] + ')');
      });
      c.fillStyle = g;
      c.fillRect(0, 0, cv.width, cv.height);
    } else {
      cover(c, img, cv.width, cv.height);
      c.globalCompositeOperation = 'multiply';
      c.fillStyle = DAWN;
      c.fillRect(0, 0, cv.width, cv.height);
      evenLight(cv, SCENE_LIGHT);
    }
    if (plates.size >= PLATE_MAX) plates.delete(plates.keys().next().value);
    plates.set(key, cv);
    return cv;
  }

  // place: 停留所か町 (name と img を持つ物)。shift: 横のずれ (戸の口の横はばの割合)
  function drawStopImage(place, shift) {
    const img = loaded(place.img);
    if (!img || Math.abs(shift) > 1.7) return;
    const { ox, ow, oh, top } = L;
    const edge = (SCENE_OVER - 1) / 2;
    const box = [ox + (shift - edge) * ow, top - edge * oh, ow * SCENE_OVER, oh * SCENE_OVER];
    const k = clamp(Math.abs(shift) / 0.04, 0, 1);
    if (k > 0) ctx.drawImage(scenePlate(place.img, img, true), ...box);
    if (k < 1) {
      ctx.save();
      ctx.globalAlpha = 1 - k;
      ctx.drawImage(scenePlate(place.img, img, false), ...box);
      ctx.restore();
    }
  }

  // 景色にかかる霧。amount: 濃さの倍率
  function drawFogVeil(amount) {
    const { w, oh, top } = L;
    const a = (v) => clamp(v * amount, 0, 1);
    const g = ctx.createLinearGradient(0, top, 0, top + oh);
    g.addColorStop(0, tone(C.fogTop, a(0.5)));
    g.addColorStop(HORIZON, mix(C.fogTop, C.fogBottom, 0.35, a(0.62)));
    g.addColorStop(0.8, tone(C.fogBottom, a(0.3)));
    g.addColorStop(1, tone(C.fogBottom, a(0.1)));
    ctx.fillStyle = g;
    ctx.fillRect(0, top - oh * 0.03, w, oh * 1.06);
  }

  // 窓と戸の外に見える景色を、画面の横はばいっぱいに描く。見えない所は、後で車内の絵がかくす。
  function drawOutside(g, view) {
    const { w, h, ow, oh, top, bottom } = L;
    const { riding, legs, dist, moving, travelPx, air, clock } = view;

    ctx.fillStyle = fogGradient(top, bottom);
    ctx.fillRect(0, 0, w, h);
    drawTrees(travelPx * 0.35, 0.8, 0.55, 0.54, 300);
    drawTrees(travelPx, 1.1, 1, 0.6, 0);

    if (riding) {
      const leg = legOf(g.stop);
      drawRoadside(dist, leg);
      drawStopImage(stopAt(g.trip, g.stop), -dist);
      drawStopImage(stopAt(g.trip, g.stop + 1), leg - dist);
    } else {
      drawStopImage(stopAt(g.trip, legs), 0);
    }

    ctx.fillStyle = tone(air.color, air.tint);
    ctx.fillRect(0, top - oh * 0.03, w, oh * 1.06);

    // 走っている間は、流れる景色が見えるように、霧を少しうすくする
    drawFogVeil(lerp(0.84, 1.26, air.thick) * lerp(1, 0.62, smooth(moving)));
    drawCloud(
      cloudBack, top + oh * 0.2, oh * 0.52,
      clock * ow * 0.018 + travelPx * 0.25,
      lerp(0.62, 0.95, air.thick), 0, w
    );
  }

  // ---------- 始めの画面の山道 ----------
  // やわらかい霧のかたまり
  function mist(x, y, rx, ry, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1, ry / rx);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    [[0, 1], [0.5, 0.55], [1, 0]].forEach((s) => g.addColorStop(s[0], tone(C.fogTop, alpha * s[1])));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function hills(horizon) {
    const { w, h } = L;
    let g = ctx.createLinearGradient(0, 0, 0, horizon);
    g.addColorStop(0, '#bccac9');
    g.addColorStop(1, '#ecdcc0');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    const layers = [
      { color: '#b3c1bb', rise: 0.17, waves: 5, shift: 0.6 },
      { color: '#9bafa4', rise: 0.1, waves: 7.5, shift: 2.4 },
      { color: '#849a8b', rise: 0.045, waves: 10, shift: 4.1 }
    ];
    layers.forEach((l) => {
      ctx.beginPath();
      ctx.moveTo(0, h);
      for (let i = 0; i <= 48; i++) {
        const k = i / 48;
        const wave = 0.6 + 0.3 * Math.sin(k * l.waves + l.shift) + 0.1 * Math.sin(k * l.waves * 2.7);
        ctx.lineTo(k * w, horizon - h * l.rise * wave);
      }
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fillStyle = l.color;
      ctx.fill();
      // 山と山の間の霧
      g = ctx.createLinearGradient(0, horizon - h * l.rise, 0, horizon + h * 0.02);
      g.addColorStop(0, tone(C.fogTop, 0));
      g.addColorStop(1, tone(C.fogTop, 0.38));
      ctx.fillStyle = g;
      ctx.fillRect(0, horizon - h * l.rise, w, h * (l.rise + 0.02));
    });

    g = ctx.createLinearGradient(0, horizon, 0, h);
    g.addColorStop(0, '#a5b3a0');
    g.addColorStop(0.35, '#8b9b84');
    g.addColorStop(1, '#74836c');
    ctx.fillStyle = g;
    ctx.fillRect(0, horizon, w, h - horizon);
  }

  function conifer(x, foot, th, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x - th * 0.03, foot - th * 0.16, th * 0.06, th * 0.16);
    for (let i = 0; i < 3; i++) {
      const y = foot - th + th * 0.24 * i;
      const half = th * (0.15 + 0.065 * i);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + half, y + th * 0.38);
      ctx.lineTo(x - half, y + th * 0.38);
      ctx.closePath();
      ctx.fill();
    }
  }

  // s = 1 / 遠さ。o: 道の形
  function roadPoint(o, s) {
    const bend = Math.sin(Math.max(-1.6, (o.busS - s) * 4.5));
    return {
      x: o.cx + o.bend * bend,
      y: o.horizon + (o.base - o.horizon) * s,
      half: o.half * s
    };
  }

  function mountainRoad(o, age) {
    const { h, u } = L;
    const end = (h - o.horizon) / (o.base - o.horizon) + 0.05;

    // 道ばたの木 (道より先に描く)
    for (let i = 0; i < 12; i++) {
      const s = 0.1 + 0.045 * i;
      const p = roadPoint(o, s);
      const side = i % 2 ? 1 : -1;
      const th = u * (0.7 + 3.2 * s) * (0.8 + 0.4 * hash(i + 5));
      const x = p.x + side * (p.half * 1.5 + u * (0.3 + 1.1 * hash(i + 31)));
      ctx.globalAlpha = clamp(0.35 + s, 0, 0.9);
      conifer(x, p.y, th, '#6f8878');
    }
    ctx.globalAlpha = 1;

    const strip = (from, to, count, scale, color) => {
      const left = [];
      const right = [];
      for (let i = 0; i <= count; i++) {
        const p = roadPoint(o, lerp(from, to, i / count));
        left.push([p.x - p.half * scale, p.y]);
        right.unshift([p.x + p.half * scale, p.y]);
      }
      ctx.beginPath();
      left.concat(right).forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
    };
    strip(0.02, end, 60, 1.12, '#c0b89f');
    strip(0.02, end, 60, 1, '#a39c8e');

    // 真ん中の白い線。バスの前を先に進む目で見るので、線は遠くへ流れる。
    const shift = (age * 0.9) % 0.5;
    for (let n = 0; n < 24; n++) {
      const z = 0.25 + n * 0.5 + shift;
      const near = 1 / z;
      const far = 1 / (z + 0.22);
      if (far > end) continue;
      strip(far, Math.min(near, end), 4, 0.035, 'rgba(246,242,228,0.8)');
    }
  }

  // ---------- 終わりの画面の町 ----------
  // day: 霧が晴れて、朝になった割合 (0〜1)。wide: 横長の画面か
  function town(day, wide) {
    const { w, h, dpr } = L;
    const img = loaded(BUS.town.img);
    if (!townPlate && img) {
      townPlate = makeCanvas(w * dpr, h * dpr);
      cover(townPlate.getContext('2d'), img, townPlate.width, townPlate.height);
      evenLight(townPlate, TOWN_LIGHT);
    }
    ctx.fillStyle = C.fogBottom;
    ctx.fillRect(0, 0, w, h);
    if (townPlate) ctx.drawImage(townPlate, 0, 0, w, h);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tone(C.morning, 0.25 + 0.25 * day);
    ctx.fillRect(0, 0, w, h);
    ctx.restore();

    // 朝日
    const sx = wide ? w * 0.4 : w * 0.72;
    const sy = h * lerp(0.34, 0.27, day);
    const sr = Math.max(w, h) * 0.42;
    let g = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
    g.addColorStop(0, 'rgba(255,248,226,' + 0.85 * day + ')');
    g.addColorStop(0.12, tone(C.morning, 0.6 * day));
    g.addColorStop(1, tone(C.morning, 0));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // 足もとの地面
    g = ctx.createLinearGradient(0, h * 0.62, 0, h);
    g.addColorStop(0, 'rgba(190,164,126,0)');
    g.addColorStop(0.4, 'rgba(190,164,126,0.7)');
    g.addColorStop(1, 'rgba(168,142,106,0.92)');
    ctx.fillStyle = g;
    ctx.fillRect(0, h * 0.62, w, h * 0.38);
  }

  // 置いてきた人が待っている、小さな停留所。ids: 客の id の並び
  function smallStop(ids, s) {
    const tall = s.adult * 1.55;
    const top = s.foot - tall;
    mist(s.x + s.w / 2, s.foot - tall * 0.45, s.w * 0.75, tall * 0.75, 0.55);
    oval(s.x + s.w / 2, s.foot, s.w * 0.52, s.adult * 0.09, '#9c8a6b');

    // 屋根と柱
    ctx.fillStyle = 'rgba(188,166,126,0.75)';
    ctx.fillRect(s.x + s.w * 0.08, top + tall * 0.12, s.w * 0.78, tall * 0.6);
    ctx.fillStyle = '#86694a';
    [0.07, 0.84].forEach((k) => {
      ctx.fillRect(s.x + s.w * k, top + tall * 0.08, s.adult * 0.06, tall * 0.92);
    });
    ctx.beginPath();
    ctx.moveTo(s.x, top + tall * 0.13);
    ctx.lineTo(s.x + s.w * 0.1, top);
    ctx.lineTo(s.x + s.w * 0.84, top);
    ctx.lineTo(s.x + s.w * 0.93, top + tall * 0.13);
    ctx.closePath();
    ctx.fillStyle = '#6f8f7e';
    ctx.fill();

    // 丸い印の柱
    const px = s.x + s.w * 0.97;
    ctx.fillStyle = '#7d756a';
    ctx.fillRect(px - s.adult * 0.02, s.foot - tall * 0.95, s.adult * 0.04, tall * 0.95);
    oval(px, s.foot - tall * 0.95, s.adult * 0.15, s.adult * 0.15, C.rail);
    oval(px, s.foot - tall * 0.95, s.adult * 0.095, s.adult * 0.095, '#fbf5e4');

    // 並んで待つ人
    const gap = Math.min(s.adult * 0.55, (s.w * 0.82) / ids.length);
    ids.forEach((id, i) => {
      const who = BUS.cast[id];
      const img = loaded(who.img);
      if (!img) return;
      const ph = s.adult * who.height;
      const pw = (ph * img.naturalWidth) / img.naturalHeight;
      const x = s.x + s.w * 0.47 + (i - (ids.length - 1) / 2) * gap;
      ctx.drawImage(img, x - pw / 2, s.foot + s.adult * 0.02 - ph, pw, ph);
    });
  }

  function resize() {
    plates.clear();
    townPlate = null;
  }

  function init(context) {
    ctx = context;
    cloudBack = makeCloud(11);
    cloudFront = makeCloud(613);
    tree = makeTree();
  }

  return {
    SPEED, init, resize, travelled,
    busMotion, clearing, airOf, fogGradient, drawOutside, drawWindowFog, drawFrontFog,
    mist, hills, roadPoint, mountainRoad, town, smallStop
  };
})();
