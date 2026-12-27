// 近づいてくる人の大きさ・位置・動きと、霧のとけ方・明かりの輪。
// 1 人の絵をぬる所は guest.js。
window.BusPeople = (function () {
  'use strict';

  const BUS = window.BUS;
  const T = BUS.time;
  const C = BUS.colors;
  const {
    L, FONT, clamp, lerp, smooth, hash, bump, mix, mixHex, tone
  } = window.BusDraw;
  const Second = window.BusSecond;
  const { PASS_TIME } = Second;
  const Guest = window.BusGuest;
  const { MELT_SOFT, warm, drawFigure } = Guest;

  // 大きさ (一番近い時の高さを 1 とした割合)。t = 0・S・clearAt・deadline の 4 つ。
  const SIZE_FAR = 0.22;
  const SIZE_RING = 0.65;
  const SIZE_CLEAR = 0.8;
  const SIZE_NEAR = 1;
  const SIZE_FOLLOW = 0.6; // 1 人目に続いて来た 2 人目の、番の始めの大きさ
  const HORIZON = 0.55;    // 地平線の高さ (戸の口の高さの割合)
  const STEP_SLOW = 0.45;  // 1 歩ごとに遅くなる強さ (1 より小さいので、止まる事は無い)

  // 乗りこむ時
  const BOARD_SCALE = 1.1;
  const BOARD_FOOT = 1.06;
  const PASS_SCALE = 1.25; // 2 人目が続く時、1 人目が車内へ消えるまでに、さらに大きくなる倍率
  const PASS_FOOT = 0.2;   // 同じく、足もとが下りる分 (戸の口の高さの割合)

  // 体のゆれ
  const SWAY_ROT = 1.5;    // 左右 (度)
  const SWAY_BOB = 0.012;  // 上下 (絵の高さの割合)

  // 特別な歩き方 (gait)
  const HOP_STEP = 0.5;    // 'hop' が 1 度はねる時間 (秒)
  const HOP_UP = 0.08;     // 'hop' がはねる高さ (絵の高さの割合)
  const SLOW_STEP = 1.5;   // 'slow' の 1 歩の長さ (倍)
  const STAND_LEAD = 0.5;  // 'stand' が、S の何秒前に立ち上がり始めるか
  const STAND_UP = 0.4;    // 立ち上がるのにかかる時間 (秒)
  const HEAD_LEAD = 0.8;   // 'head' の頭が、何秒早く濃くなるか

  // 霧のとけ方 (その人の絵の高さを 1 とした割合。足もと = 0)
  const MELT_ALL = 1.02;   // 全部とけた高さ
  const MELT_FEET = 0.14;  // 輪に入ってすぐに見える、足もとの高さ
  const MELT_FEET_TIME = 0.12;
  const WAIST = 0.6;       // 手と腰の高さ (大人の頭のてっぺん = 1)
  const TAG_TIME = 0.3;    // 札が見え始めてから、はっきり見えるまで (秒)
  const GLOW_TIME = 0.3;   // 2 人目の番の始めに、持っている明かりがともるまで (秒)

  // 閉め出した後 (秒)
  const TURN_WAIT = 0.3;   // 押してから、立ち止まっている時間
  const BACK_TIME = 1.5;   // だめな客の影が、霧の中へ帰る時間
  const BACK_ASIDE = 0.24; // 2 人目が来る時に、帰る影が右へよける分 (横はばの割合)
  const COME_TIME = 0.6;   // よい客が、道ばたまで出てくる時間
  const STAND_SIZE = 0.74; // 置いていかれたよい客が立つ所の大きさ
  const STAND_TIME = 1;    // 発車してから、その人がはっきり見えている時間
  const STAND_FADE = 0.4;  // その後、霧に消えるまで
  const RECEDE = 0.4;      // 遠ざかるにつれて小さくなる強さ
  const ASIDE = 0.52;      // 2 人目にゆずる人の、体のはしの所 (戸の口の真ん中から。横はばの割合)

  // 走ってくる人
  const DUST_LIFE = 0.5;   // 土けむりが消えるまで (秒)
  const CALL_FROM = 0.4;   // 「待って」が出る時刻 (秒)
  const CALL_TO = 1.2;     // 「待って」が消え始める時刻 (秒)

  let ctx = null;

  const whoOf = (g) => BUS.cast[g.guest.id];

  // ---------- 大きさと位置 ----------
  // 一番近い時の、絵の高さ (戸の口の高さの割合)
  const fullHeight = (height) => Math.min(0.92 * height, 0.96);

  // 大きさ q の所の、足の高さと近さ (0 = 遠い、1 = 輪の手前)。
  // 横にはずらさない。遠い影も、一番明るい霧の真ん中に見えるようにするため。
  const footAt = (q) => HORIZON + (1 - HORIZON) * q;
  const nearAt = (q) => clamp((q - SIZE_FAR) / (SIZE_RING - SIZE_FAR), 0, 1);

  // 影の時間の中での近さ。影の濃さは、これで決める (S で 1 になり、その後は変わらない)。
  // 続いて来た 2 人目は、始めから近くにいる。
  function nearTime(g, time) {
    const k = clamp(time / g.shadowEnd, 0, 1);
    return g.follow ? lerp(nearAt(SIZE_FOLLOW), 1, k) : k;
  }

  // 明かりの輪の、奥のふちの高さ。S の時に、ちょうど足が入る。
  const RING_EDGE = footAt(SIZE_RING);

  // 1 歩の秒
  function stepOf(g) {
    const gait = whoOf(g).gait;
    if (gait === 'hop') return HOP_STEP;
    if (g.runner) return T.runStep;
    return gait === 'slow' ? T.step * SLOW_STEP : T.step;
  }

  // 1 歩ごとに少し遅くなる時間の進み方
  function walked(t, step) {
    return t - (STEP_SLOW * step * Math.sin((2 * Math.PI * t) / step)) / (2 * Math.PI);
  }

  // その人を見る時刻。閉め出した時は、押した所で立ち止まる。
  function seenTime(g) {
    return g.pressT !== null ? g.pressT : g.t;
  }

  // 輪に入ってからの秒。S から clearAt までが短い番でも、face 秒かかる時の数に直す。
  function ringTime(g, time) {
    return ((time - g.shadowEnd) * T.face) / (g.clearAt - g.shadowEnd);
  }

  // その場の霧の晴れ方を決める時刻 (scene.js が使う)。S で晴れ始め、S + face で晴れる。
  // 2 人目の番に変わる時は、急に霧が出ないように、少しずつ戻す。
  function clearedTime(g) {
    let k = ringTime(g, seenTime(g)) / T.face;
    if (g.phase === 'knock') k = Math.min(k, 1 - (g.t - g.knockT) / T.knock);
    if (g.follow) k = Math.max(k, 1 - g.t / PASS_TIME);
    return g.shadowEnd + k * T.face;
  }

  // その時刻の大きさ。決まった点を、止まらずに増え続けるなめらかな線でつなぐ。
  function sizeAt(g, time) {
    const step = stepOf(g);
    const points = g.follow
      ? [[0, SIZE_FOLLOW]]
      : [[0, SIZE_FAR], [g.shadowEnd, SIZE_RING]];
    points.push([g.clearAt, SIZE_CLEAR], [g.deadline, SIZE_NEAR]);
    const x = points.map((p) => walked(p[0], step));
    const y = points.map((p) => p[1]);
    const last = points.length - 1;
    const at = walked(clamp(time, 0, g.deadline), step);
    const rate = (n) => (y[n + 1] - y[n]) / (x[n + 1] - x[n]);
    const slope = (n) => {
      if (n === 0) return rate(0) * 0.7;
      if (n === last) return rate(last - 1);
      const a = rate(n - 1);
      const b = rate(n);
      return (2 * a * b) / (a + b);
    };
    let i = last - 1;
    while (i > 0 && at < x[i]) i -= 1;
    const len = x[i + 1] - x[i];
    const k = (at - x[i]) / len;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * y[i]
      + (k3 - 2 * k2 + k) * len * slope(i)
      + (3 * k2 - 2 * k3) * y[i + 1]
      + (k3 - k2) * len * slope(i + 1);
  }

  // 霧がとけた高さ (絵の高さの割合)。足 → 手と腰 → 顔 の順に上がり、clearAt で全部とける。
  function meltOf(g) {
    if (g.shadowEnd === null) return -MELT_SOFT;
    const dt = ringTime(g, seenTime(g)) - T.feet;
    if (dt <= 0) return -MELT_SOFT;
    const waist = WAIST / whoOf(g).height;
    const hands = T.hands - T.feet;
    const face = T.face - T.feet;
    if (dt < MELT_FEET_TIME) return lerp(-MELT_SOFT, MELT_FEET, dt / MELT_FEET_TIME);
    if (dt < hands) return lerp(MELT_FEET, waist, (dt - MELT_FEET_TIME) / (hands - MELT_FEET_TIME));
    return lerp(waist, MELT_ALL, clamp((dt - hands) / (face - hands), 0, 1));
  }

  // 手前の霧がとけた所 (戸の口の下からの高さの割合)。lo より下は消え、hi より上は残る。
  function fogCut(g) {
    if (g.phase === 'title' || g.phase === 'end') return { lo: -1, hi: 0 };
    let melt = meltOf(g);
    if (g.phase === 'ride') melt = lerp(melt, -MELT_SOFT, smooth((g.t - g.departT) / 1.2));
    if (g.phase === 'knock') melt = lerp(melt, -MELT_SOFT, smooth((g.t - g.knockT) / T.knock));
    // 1 人目が乗った時にとけていた霧は、少しずつ戻る
    if (g.follow) melt = Math.max(melt, lerp(MELT_ALL, -MELT_SOFT, smooth(g.t / PASS_TIME)));
    const q = sizeAt(g, seenTime(g));
    const tall = fullHeight(whoOf(g).height) * q;
    const base = (1 - footAt(q)) * smooth((melt + MELT_SOFT) / MELT_SOFT);
    return { lo: base + melt * tall, hi: base + (melt + MELT_SOFT) * tall };
  }

  // 乗りこんでくる所か (deadline を過ぎてから、車内へ消えるまで)
  function isEntering(g) {
    if (g.phase === 'caught' || g.phase === 'board' || g.phase === 'pass') return true;
    return g.phase === 'stop' && g.t > g.deadline;
  }

  // 乗りこむために戸口へ進んだ割合 (0〜1)
  function boardingStep(g) {
    if (!isEntering(g)) return 0;
    if (g.catchT === null) return clamp((g.t - g.deadline) / T.board, 0, 1);
    // 手がかかった時は、いったん戸の外へ引き、戸がまた開くのに合わせて進む
    const since = g.t - g.catchT;
    const half = T.catchHold / 2;
    const from = clamp((g.catchT - g.deadline) / T.board, 0, 1);
    if (since < half) return from * (1 - smooth(since / (half * 0.6)));
    return smooth((since - half) / half);
  }

  // いま「動いた時の絵」を出すか
  function altShown(g, alt) {
    if (!alt) return false;
    // 閉め出した後は、はっきり見えているよい客だけが動く
    if (g.pressT !== null && (!g.guest.ok || g.t < g.clearAt)) return false;
    if (g.t < g.shadowEnd) {
      // 2 人目は、影の時間には動かない
      if (!alt.shadow || g.turn === 2) return false;
      const [from, seconds, times] = alt.shadow;
      const n = (g.t - g.shadowEnd * from) / (seconds * 2);
      return n >= 0 && n < times && n - Math.floor(n) < 0.5;
    }
    if (g.t < g.clearAt || !alt.clear) return false;
    const [seconds, gap] = alt.clear;
    return (g.t - g.clearAt) % (seconds + gap) < seconds;
  }

  // 閉め出した後の様子を p に入れる。since: 立ち止まり終わってからの秒
  function shutOut(g, p, since, dist) {
    const who = whoOf(g);
    const from = p.q;
    const age = g.phase === 'ride' ? g.t - g.departT : 0;
    const away = 1 + RECEDE * dist;
    p.shift = (-dist * L.ow) / away;
    if (g.guest.ok) {
      // よい客は、道ばたまで出てきて、立ったまま遠ざかる
      const come = smooth(since / COME_TIME);
      const stand = Math.max(from, STAND_SIZE);
      p.q = lerp(from, stand, come) / away;
      p.near = lerp(p.near, 1, come);
      p.headNear = lerp(p.headNear, 1, come);
      p.lo = lerp(p.lo, MELT_ALL, smooth(age / 0.3));
      p.tagAlpha = lerp(p.tagAlpha, 1, smooth(age / 0.3));
      p.alpha = 1 - smooth((age - STAND_TIME) / STAND_FADE);
      p.sway = Math.sin((Math.PI * since) / T.runStep);
      p.amount = from < STAND_SIZE ? 1 - smooth((come - 0.6) / 0.4) : 0;
      if (g.knockT !== null) {
        // 次の人が来る時は、戸の口の外まで、右へよけて立つ
        const k = clamp((g.t - g.knockT) / T.knock, 0, 1);
        const half = (p.full * stand * L.oh * who.size[0]) / who.size[1] / 2;
        p.shift += ((ASIDE * L.ow + half) * smooth(k)) / away;
        p.amount = Math.max(p.amount, bump(k));
      }
    } else {
      // だめな客は、影に戻って霧の中へ帰る
      const back = smooth(since / BACK_TIME);
      p.q = lerp(from, Math.min(SIZE_FAR, from * 0.6), back);
      p.near = lerp(p.near, 0, back);
      p.headNear = lerp(p.headNear, 0, back);
      p.lo = lerp(p.lo, -MELT_SOFT, smooth(since / (BACK_TIME * 0.5)));
      p.alpha = 1 - smooth((back - 0.6) / 0.4);
      p.sway = Math.sin((Math.PI * since) / (who.gait === 'hop' ? HOP_STEP : T.step));
      p.amount = smooth(since / 0.2);
      // 次の人が来る時は、その人の影とまざらないように、右へよけながら帰る
      if (g.knockT !== null) p.shift += BACK_ASIDE * L.ow * smooth((g.t - g.knockT) / T.knock);
    }
  }

  // いまの絵・大きさ・位置・ゆれを、全部決める。dist は、発車してからバスが走った道のり。
  function poseOf(g, dist) {
    const who = whoOf(g);
    const vt = seenTime(g);
    const step = stepOf(g);
    const p = {
      path: who.img,
      full: fullHeight(who.height),
      q: sizeAt(g, vt),
      rise: 1,        // 立ち上がった割合 (絵の高さの倍率)
      scale: 1,
      lo: meltOf(g),
      near: nearTime(g, vt),
      headNear: nearTime(g, who.gait === 'head' ? vt + HEAD_LEAD : vt),
      tagAlpha: smooth((ringTime(g, vt) - T.hands) / TAG_TIME),
      alpha: 1,
      shift: 0,
      side: Second.sideOf(g),   // 続いて来た 2 人目は、前ぶれの場所から真ん中へ来る
      sway: Math.sin((Math.PI * vt) / step),
      amount: 1,
      glow: g.turn === 2 ? smooth(g.t / GLOW_TIME) : 1
    };

    // どの絵か
    if (who.gait === 'stand') {
      const up = Math.max(0, g.shadowEnd - STAND_LEAD);
      const low = fullHeight(who.height4);
      if (vt < up) {
        p.path = who.img4;
        p.full = low;
      } else {
        p.rise = lerp(low / p.full, 1, smooth((g.t - up) / STAND_UP));
      }
    }
    if (p.path === who.img && altShown(g, who.alt)) p.path = who.alt.img;

    // 閉め出した後
    if (g.pressT !== null) {
      p.amount = 1 - smooth((g.t - g.pressT) / TURN_WAIT);
      const since = g.t - g.pressT - TURN_WAIT;
      if (since > 0) shutOut(g, p, since, dist);
    }

    // 乗りこむ
    p.foot = footAt(p.q);
    const boarding = smooth(boardingStep(g));
    if (boarding > 0) {
      p.scale = lerp(1, BOARD_SCALE, boarding);
      p.foot = lerp(p.foot, BOARD_FOOT, boarding);
    }
    if (g.phase === 'board') {
      const k = clamp((g.t - g.boardT) / T.doorClose, 0, 1);
      p.side = 0.16 * L.ow * smooth(k);
      p.alpha = 1 - smooth(k / 0.75);
    } else if (g.phase === 'pass') {
      // 次の人が続いて来る時は、手前へ大きくなりながら、車内へ消える
      const k = clamp((g.t - g.boardT) / PASS_TIME, 0, 1);
      p.scale *= lerp(1, PASS_SCALE, k);
      p.foot += PASS_FOOT * k;
      p.side = 0.22 * L.ow * smooth(k);
      p.alpha = 1 - smooth((k - 0.25) / 0.75);
    }

    p.height = p.full * p.q * p.scale * p.rise;
    return p;
  }

  // いま描いている絵の高さ (画面の高さを 1 とした割合)
  function heightOf(g) {
    return (poseOf(g, 0).height * L.oh) / L.h;
  }

  // ---------- 人の後ろの霧 ----------
  // 戸の口の真ん中の、明るい霧のかたまり。景色の前・人の後ろに置く。
  // 後ろの景色が暗い停留所でも、影が同じようによく見える。
  function drawFogBank(power) {
    if (power <= 0.003) return;
    const { cx, ow, oh, top } = L;
    const light = mixHex(C.fogTop, '#ffffff', 0.16);
    const r = ow * 0.5;
    ctx.save();
    ctx.translate(cx, top + oh * 0.5);
    ctx.scale(1, (oh * 0.56) / r);
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
    [[0, 1], [0.45, 0.92], [0.75, 0.45], [1, 0]].forEach((s) => {
      g.addColorStop(s[0], tone(light, power * s[1]));
    });
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------- 明かりの輪 ----------
  // 戸口の明かりの輪。落ち着きが多いほど、広くて明るい。
  // 奥のふちの高さは変えず、人が輪に入る時刻と絵が合うようにする。
  function drawLightRing(calm, strength) {
    if (strength <= 0) return;
    const { cx, ow, oh, top } = L;
    const k = clamp(calm / BUS.calm.max, 0, 1);
    const warm2 = mixHex(C.lamp, C.shadowFar, lerp(0.38, 0, k));

    // まわりの空気に広がる、やわらかい明かり
    const gr = ow * lerp(0.2, 0.54, k);
    const ga = lerp(0.12, 0.5, k) * strength;
    ctx.save();
    ctx.translate(cx, top + oh * 0.86);
    ctx.scale(1, (oh * lerp(0.2, 0.5, k)) / gr);
    let g = ctx.createRadialGradient(0, 0, 0, 0, 0, gr);
    g.addColorStop(0, tone(warm2, ga));
    g.addColorStop(0.5, tone(warm2, ga * 0.5));
    g.addColorStop(1, tone(warm2, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, gr, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 地面の輪
    const rx = ow * lerp(0.16, 0.45, k);
    const ry = oh * lerp(0.042, 0.12, k);
    const a = lerp(0.55, 0.96, k) * strength;
    ctx.save();
    ctx.translate(cx, top + oh * RING_EDGE + ry);
    ctx.scale(1, ry / rx);
    g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
    g.addColorStop(0, mix(warm2, '#ffffff', 0.3 * k, a));
    g.addColorStop(0.8, mix(warm2, '#ffffff', 0.08 * k, a * 0.92));
    g.addColorStop(0.92, tone(warm2, a * 0.75));
    g.addColorStop(1, tone(warm2, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // ---------- 走ってくる人 ----------
  // 足もとの、小さな土けむり。1 歩ごとに 1 つ立って、すぐ消える。
  function drawDust(g) {
    const { cx, ow, oh, top } = L;
    const step = stepOf(g);
    const last = Math.min(seenTime(g), g.deadline);
    ctx.save();
    ctx.fillStyle = '#857c6c';
    for (let n = Math.floor(last / step); n >= 1; n--) {
      const k = (g.t - n * step) / DUST_LIFE;
      if (k >= 1) break;
      const q = sizeAt(g, n * step);
      const side = n % 2 ? 1 : -1;
      const x = cx + side * ow * 0.045 * q;
      const y = top + oh * footAt(q);
      ctx.globalAlpha = 0.5 * (1 - k);
      for (let j = 0; j < 4; j++) {
        // 4 つ目だけは、反対がわへ
        const way = j === 3 ? -side * 2.2 : side * j;
        const r = oh * (0.013 + 0.024 * k) * (1 - 0.12 * j) * q;
        const px = x + way * oh * 0.026 * (0.6 + k) * q;
        const py = y - oh * (0.006 + 0.04 * k * (0.4 + 0.6 * hash(n * 5 + j))) * q;
        ctx.beginPath();
        ctx.ellipse(px, py, r, r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 走ってくる人の「待って」。影の時間に 1 度だけ出る。
  function drawCall(g) {
    const alpha = smooth((g.t - CALL_FROM) / 0.2) * (1 - smooth((g.t - CALL_TO) / 0.3));
    if (alpha <= 0.003) return;
    const { cx, u, ow, ox, oh, top } = L;
    const who = whoOf(g);
    const q = sizeAt(g, seenTime(g));
    const ph = oh * fullHeight(who.height) * q;
    const pw = (ph * who.size[0]) / who.size[1];
    const text = '待って';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = 'bold ' + Math.max(13, Math.min(u * 0.36, ow * 0.09)) + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const half = ctx.measureText(text).width / 2;
    const edge = half + ow * 0.09;
    const x = clamp(cx + pw * 0.55 + half + u * 0.08, ox + edge, ox + ow - edge);
    const y = Math.max(top + oh * 0.08, top + oh * footAt(q) - ph * 0.95 - u * 0.1 * smooth(g.t - CALL_FROM));
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(3, u * 0.09);
    ctx.strokeStyle = 'rgba(222,229,233,0.9)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = C.shadowNear;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  // ---------- 停留所にいる人 ----------
  // 持っている明かりの広がりを、power (0〜1) 倍にした人
  function withGlow(who, power) {
    if (!who.glow || power >= 1) return who;
    const glow = Object.assign({}, who.glow, { r: who.glow.r * power });
    return Object.assign({}, who, { glow: glow });
  }

  // 決まった様子 p (poseOf の形) のとおりに、1 人を描く
  function paintPose(guest, p, thick) {
    if (p.alpha <= 0.003) return;
    const { cx, oh, top } = L;
    const who = BUS.cast[guest.id];

    // ういた高さ。頭が戸の口の上へ出ないようにおさえる。
    const hop = who.gait === 'hop';
    const room = Math.max(0, p.foot - p.height);
    const lift = Math.min(Math.abs(p.sway) * p.amount * (hop ? HOP_UP : SWAY_BOB) * p.height, room);

    drawFigure({
      who: withGlow(who, p.glow),
      path: p.path,
      x: cx + p.side + p.shift,
      y: top + oh * p.foot,
      ph: oh * p.full * p.q * p.scale,
      sx: 1 + (1 - p.rise) * 0.3,
      sy: p.rise,
      lift: lift * oh,
      angle: hop ? 0 : (p.sway * p.amount * SWAY_ROT * Math.PI) / 180,
      alpha: p.alpha,
      near: p.near,
      headNear: p.headNear,
      lo: p.lo,
      thick: thick,
      tag: guest.tag,
      tagAlpha: p.tagAlpha
    });
  }

  // dist は、発車してからバスが走った道のり。
  function drawPerson(g, thick, dist) {
    const p = poseOf(g, dist);
    if (p.alpha <= 0.003) return;
    if (g.runner && (g.phase === 'stop' || g.phase === 'closing')) drawDust(g);
    paintPose(g.guest, p, thick);
  }

  function init(context) {
    ctx = context;
    Guest.init(context);
  }

  return {
    HORIZON, SWAY_ROT, SWAY_BOB, MELT_SOFT, STAND_TIME, STAND_FADE, SIZE_FAR,
    init, warm, fullHeight, footAt, nearAt, sizeAt, stepOf, fogCut, isEntering, heightOf,
    seenTime: clearedTime,
    drawFogBank, drawLightRing, drawFigure, drawCall, paintPose, drawPerson
  };
})();
