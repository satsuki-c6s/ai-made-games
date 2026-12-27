// 1 つの停留所に 2 人来る時の、2 人目の番。時刻の決まりと、その間の 1 人目の様子、
// 1 人目の後ろに見える 2 人目の影 (前ぶれ)、戸をたたく時のゆれ。
// 2 人ずつ来ると 16 人まで乗るので、町に着いた時の並び方もここ。
window.BusSecond = (function () {
  'use strict';

  const BUS = window.BUS;
  const T = BUS.time;
  const { L, clamp, lerp, smooth } = window.BusDraw;

  const PASS_TIME = 0.4;   // 2 人目の番の始めに、乗った 1 人目が車内へ消えるまで (秒)

  // 前ぶれ。大きさは、その人の一番近い時の高さを 1 とした割合。
  const OMEN_FROM = 0.45;  // 1 人目が輪に入った時の大きさ
  const OMEN_TO = 0.6;     // 1 人目の deadline での大きさ (2 人目の番の始めと同じ)
  const OMEN_ASIDE = [0.3, 0.36]; // 戸の口の真ん中から左へのずれ (横はばの割合。一番小さい時と大きい時)
  const OMEN_SHOW = 0.12;  // 見え始めてから、はっきりするまで (秒)
  const OMEN_STILL = 0.4;  // 1 人目の deadline の後、足ぶみが止まるまで (秒)
  const OMEN_MIST = 0.6;   // 後ろに置く明るい霧の濃さ。暗い景色の前でも、影が見えるようにする
  const MIST_END = 0.4;    // 2 人目の番になってから、その霧が消えるまで (秒)
  const HEAD_AHEAD = 0.12; // 'head' の人の、頭の濃さの進み
  const STEP_LAG = 0.2;    // 2 人目の歩みの、1 人目からのおくれ (秒)
  const MOVE_MIN = 0.35;   // 真ん中へ来るのにかける、一番短い時間 (秒)

  // 'kind' が「影が重なる」の時
  const PAIR = '影が重なる';
  const PAIR_SIZE = 0.9;   // 1 人目の大きさの何倍か
  const PAIR_SHIFT = 0.58; // 横のずれ (体の幅の割合)
  const PAIR_NEAR = 0.92;  // 影の濃さの進み (1 人目の何倍か)
  const SPLIT_TIME = 0.4;  // 1 人目の S から、2 人に分かれるまで (秒)

  // 戸をたたく時刻 (秒)。sound.js の KNOCK と同じ数にする。
  const KNOCKS = [0.18, 0.52];

  // 客を番号で引ける旅。guests の 0〜11 は 1 人目、12〜23 は 2 人目 (来ない所は null)。
  function tripOf(trip) {
    return Object.assign({}, trip, { guests: trip.guests.concat(trip.second) });
  }

  // 2 人目の番の時刻。follow: 1 人目が乗って、そのまま続いて来たか
  function timesOf(second, follow) {
    if (follow) {
      const clearAt = second.time - T.secondClear;
      return { shadowEnd: clearAt - T.secondFace, clearAt: clearAt, deadline: second.time };
    }
    const clearAt = T.knockShadow + T.face;
    return { shadowEnd: T.knockShadow, clearAt: clearAt, deadline: clearAt + T.secondClear };
  }

  // 1 人目の番が終わった時の様子を取っておく。at: 終わった時刻
  function keepFirst(g, at) {
    return Object.assign({}, g, { t: at, boardT: at });
  }

  // 2 人目の番の間の、1 人目の様子 (いまの様子と同じ形)。見えない時は null。
  // phase は 'pass' (車内へ入っていく)・'aside' (外でよけて立つか、霧へ帰る)・'ride'。
  function firstOf(g) {
    if (!g.first || (g.follow && g.t >= PASS_TIME)) return null;
    let phase = 'aside';
    if (g.follow) phase = 'pass';
    else if (g.phase === 'ride') phase = 'ride';
    return Object.assign({}, g.first, {
      phase: phase,
      t: g.first.t + g.t,
      departT: g.departT === null ? null : g.first.t + g.departT
    });
  }

  // 戸の開き (0〜1)。続いて来た 2 人目の時は、始めから開いている。
  function doorOpenness(g) {
    if (g.follow && g.phase === 'stop') return 1;
    if (g.follow && g.phase === 'closing') return 1 - smooth((g.t - g.pressT) / T.doorClose);
    return window.BusCabin.doorOpenness(g);
  }

  // 外からたたかれて、閉じた戸が手前へおされる強さ (0〜1)。1 回ごとに、すぐ小さくなる。
  function knockPush(g) {
    if (g.phase !== 'knock') return 0;
    const t = g.t - g.knockT;
    return KNOCKS.reduce((sum, at) => {
      const since = t - at;
      if (since <= 0) return sum;
      const wave = Math.sin(Math.PI * 10 * since);
      return sum + Math.exp(-9 * since) * wave * wave;
    }, 0);
  }

  // ---------- 前ぶれ ----------
  // 1 人目の番の間に、後ろで待っている 2 人目。いなければ null。
  function waitingGuest(g) {
    if (g.turn !== 1 || !['stop', 'closing', 'caught', 'knock'].includes(g.phase)) return null;
    return g.trip.second[g.stop];
  }

  // 来る時の絵と、一番近い時の高さ。立ち上がる犬は、4 本足の絵で待つ。
  function comingLook(who) {
    const { fullHeight } = window.BusPeople;
    return who.gait === 'stand'
      ? { path: who.img4, full: fullHeight(who.height4) }
      : { path: who.img, full: fullHeight(who.height) };
  }

  // 前ぶれの立つ所 (真ん中からのずれ。左なので負の数)。
  // 1 人目が大きい時は、かくれないように少し外へ寄る。1 人目は右へ動くので、いつも左に立つ。
  function omenSide(firstGuest) {
    const who = BUS.cast[firstGuest.id];
    const tall = L.oh * window.BusPeople.fullHeight(who.height);
    const half = (tall * who.size[0]) / who.size[1] / 2 / L.ow;
    return -L.ow * clamp(half + 0.05, OMEN_ASIDE[0], OMEN_ASIDE[1]);
  }

  // 体の幅。持ち物で横に広い絵も、ふつうの体の幅におさめる。
  function bodyWidth(guest, q) {
    const who = BUS.cast[guest.id];
    const tall = L.oh * window.BusPeople.fullHeight(who.height) * q;
    const adult = tall / who.height;
    return clamp((tall * who.size[0]) / who.size[1], adult * 0.4, adult * 0.56);
  }

  // 前ぶれの影の、いまの絵・大きさ・位置。見えない時は null。
  // 形は people.js の poseOf と同じで、mist (後ろの霧の強さ) と step (1 歩の秒) が加わる。
  function omenOf(g) {
    const guest = waitingGuest(g);
    if (!guest) return null;
    const S = g.shadowEnd;
    const pair = guest.kind === PAIR;
    // 1 人目を、輪に入る前に閉め出したか
    const early = g.pressT !== null && g.pressT < S;
    if (!pair && (early || g.t < S)) return null;

    const People = window.BusPeople;
    const who = BUS.cast[guest.id];
    const look = comingLook(who);
    const t = early ? g.pressT : g.t;
    const step = People.stepOf({ guest: guest, runner: false });
    const still = early ? (g.t - g.pressT) / 0.3 : (g.t - g.deadline) / OMEN_STILL;
    const p = {
      path: look.path,
      full: look.full,
      q: lerp(OMEN_FROM, OMEN_TO, clamp((t - S) / (g.deadline - S), 0, 1)),
      rise: 1,
      scale: 1,
      lo: -People.MELT_SOFT,
      near: 0,
      headNear: 0,
      tagAlpha: 0,
      alpha: pair ? 1 : smooth((t - S) / OMEN_SHOW),
      shift: 0,
      side: omenSide(g.guest),
      sway: Math.sin((Math.PI * (t - STEP_LAG)) / step),
      amount: 1 - smooth(still),
      glow: 0,
      mist: 1,
      step: step
    };
    p.near = People.nearAt(p.q);

    if (pair) {
      // 1 人目に少し重なって歩き、1 人目が輪に入ると、前ぶれの場所へ分かれる
      const split = smooth((t - S) / SPLIT_TIME);
      const at = Math.min(t, S);
      const firstQ = People.sizeAt(g, at);
      const q = firstQ * PAIR_SIZE;
      const width = (bodyWidth(g.guest, firstQ) + bodyWidth(guest, q)) / 2;
      p.q = lerp(q, p.q, split);
      p.near = lerp(clamp(at / S, 0, 1) * PAIR_NEAR, p.near, split);
      p.side = lerp(-PAIR_SHIFT * width, p.side, split);
      p.mist = split;
    }

    if (g.phase === 'knock') {
      // 閉じた戸の向こうで霧の奥へさがり、次に戸が開いた時の所へつながる
      const k = smooth((g.t - g.knockT) / T.knock);
      p.q = lerp(p.q, People.SIZE_FAR, k);
      p.near = lerp(p.near, 0, k);
      p.side = lerp(p.side, 0, k);
      p.amount *= 1 - k;
      p.mist *= 1 - k;
    }

    p.headNear = who.gait === 'head' ? clamp(p.near + HEAD_AHEAD, 0, 1) : p.near;
    p.foot = People.footAt(p.q);
    p.height = p.full * p.q;
    return p;
  }

  function paintMist(p, power) {
    if (power <= 0.003) return;
    const tall = L.oh * p.full * p.q;
    const foot = L.top + L.oh * window.BusPeople.footAt(p.q);
    window.BusScene.mist(L.cx + p.side, foot - tall * 0.5, L.ow * 0.25, tall * 0.8, OMEN_MIST * power);
  }

  // 前ぶれの後ろの、明るい霧。2 人目の番になったら、少しずつ消す。
  function drawMist(g) {
    const omen = omenOf(g);
    if (omen) {
      paintMist(omen, omen.alpha * omen.mist);
    } else if (g.follow && g.t < MIST_END) {
      const look = comingLook(BUS.cast[g.guest.id]);
      const place = { full: look.full, q: OMEN_TO, side: omenSide(g.first.guest) };
      paintMist(place, 1 - smooth(g.t / MIST_END));
    }
  }

  // 前ぶれの影。1 人目より先に描く。
  function drawOmen(g, thick) {
    const omen = omenOf(g);
    if (omen) window.BusPeople.paintPose(waitingGuest(g), omen, thick);
  }

  // 続いて来た 2 人目の、真ん中からのずれ。前ぶれの場所から始まり、輪に入る時に真ん中へ来る。
  function sideOf(g) {
    if (!g.follow) return 0;
    const t = g.pressT !== null ? g.pressT : g.t;
    const time = Math.max(MOVE_MIN, g.shadowEnd);
    return omenSide(g.first.guest) * (1 - smooth(t / time));
  }

  // 前ぶれの人の足音。count: ここまでの歩数、near: 近さ。いなければ null。
  function stepsOf(g) {
    if (g.phase !== 'stop') return null;
    const omen = omenOf(g);
    if (!omen) return null;
    return {
      count: Math.floor((Math.min(g.t, g.deadline) - STEP_LAG) / omen.step),
      near: omen.near
    };
  }

  // ---------- 町に着いた時の並び方 ----------
  const ROWS_MAX = 4;
  const ROW_STEP = 0.7;    // 前の列との間 (大人の背の高さの割合)
  const ROW_STEP_MIN = 0.5;
  const HEAD_ROOM = 1.55;  // 一番高い絵と、手をふる印が入る高さ (同じ割合)

  // count 人を、重なりすぎず、なるべく大きく見えるように、1〜4 列に並べる。
  // area: { h: 画面の高さ, left, right, mid: 横のはんい, foot: 一番前の足もと,
  //         back: 一番後ろの足もと, top: 頭の上のはし }
  // 返す物は、大人の背の高さ adult と、i 番目の人の場所 slot(i) (後ろの列から順)。
  function townRows(count, area) {
    const { h, left, right, mid, foot, back, top } = area;
    let best = null;
    for (let n = 1; n <= clamp(count, 1, ROWS_MAX); n++) {
      const cols = Math.max(1, Math.ceil(count / n));
      const spread = cols + (n > 1 ? 0.5 : 0);   // 列をたがいちがいにする分だけ広い
      const gap = Math.min(h * 0.2, (right - left) / spread);
      const adult = Math.min(
        h * 0.3,
        gap * (n > 1 ? 1.5 : 1.55),
        (foot - top) / (HEAD_ROOM + ROW_STEP * (n - 1)),
        n > 1 ? (foot - back) / (ROW_STEP_MIN * (n - 1)) : Infinity
      );
      // 列をふやすのは、はっきり大きくなる時だけ
      if (!best || adult > best.adult * 1.15) best = { n, gap, adult, half: (spread * gap) / 2 };
    }

    const { n, gap, adult, half } = best;
    const center = clamp(mid, left + half, right - half);
    const rowStep = n > 1 ? Math.min(adult * ROW_STEP, (foot - back) / (n - 1)) : 0;
    const sizes = [];
    for (let r = 0; r < n; r++) sizes.push(Math.floor((count + r) / n));
    return {
      adult: adult,
      slot: (i) => {
        let r = 0;
        let j = i;
        while (r < n - 1 && j >= sizes[r]) {
          j -= sizes[r];
          r += 1;
        }
        // となりの列とは、いつも半分ずれるようにして、後ろの人の顔を見せる
        let lean = 0;
        if (n > 1) lean = (r + sizes[r]) % 2 === 0 ? 0.25 : -0.25;
        return {
          x: center + (j - (sizes[r] - 1) / 2 + lean) * gap,
          foot: foot - (n - 1 - r) * rowStep
        };
      }
    };
  }

  return {
    PASS_TIME, tripOf, timesOf, keepFirst, firstOf, doorOpenness, knockPush,
    drawMist, drawOmen, sideOf, stepsOf, townRows
  };
})();
