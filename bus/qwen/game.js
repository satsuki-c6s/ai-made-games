/* 霧のバス : 時間の進み方と 決まり・押す所・window.__bus()。
   旅は 12 か所。trips[n].stops[i] は BUS.stops の番号で、最後に着くのは BUS.town。
   乗せてよい客かどうかは guests[i].ok でだけ 決めます (cast の monster は 使わない)。
   trips[n].second[i] が 有れば、1 人目の 番 (turn 1) の あとに 2 人目の 番 (turn 2) が 来ます。
   客の 表と 番ごとの 数は guest.js、2 人目の 番の 流れは second.js に あります。
   落ち着き calm は 2 人分を たして、発車の時に 1 度だけ 範囲におさめます。
   時間は requestAnimationFrame の 差だけで 進めます。音は sound.js の 5 つだけです。
   2 人目が 来る 停留所では、前ぶれの 影が 見えはじめてから 足音が 2 人分に なります。 */
'use strict';

var SND = window.BUS_SOUND || {
  unlock: function () {}, door: function () {}, step: function () {},
  chime: function () {}, knock: function () {},
  engine: function () {}, setMuted: function () {}, isMuted: function () { return false; }
};

var NOTICE_STOP = 5;   /* 6 か所目を 発車したあとだけ、長く 走る */
var END_LOCK = 1.0;    /* 終わりの画面は、出てから 1 秒は 押しても 何も 起きない */
var REOPEN = 0.50;     /* 戸が もう 1 度 ひらく 長さ (2 人目の 番の 前) */

/* ============================================================
   0. 旅の表 (trips.js) が 無い时也に 壊れない 守り
   ============================================================ */
function trips() {
  if (!window.BUS) return [];
  if (!BUS.trips || !BUS.trips.length) return [];
  return BUS.trips;
}
function tripCount() { return trips().length; }

/* ============================================================
   1. 状態
   ============================================================ */
var st = {
  phase: 'title', seed: 0, trip: null, stop: 0,
  turn: 1,             /* 1 = 1 人目の 番、2 = 2 人目の 番 */
  pmode: null,         /* 2 人目の 番の 来方 : 'board' | 'knock' */
  S: 3, clearAt: 0, deadline: 0, t: 0, pt: 0, clock: 0,
  person: null, pkey: null, resolved: false, outcome: null,
  segT: 0, departAt: 0, doorFrom: 1,
  reopen: 0, knockT: 0, knockIdx: 0, enter: null,
  calmDelta: 0, calmApplied: false,
  onboard: [], left: [], putOff: null, putOffUsed: false,
  ro: false, roT: 0, roKey: null, roTag: null, roClosed: false, roAway: false, away: null,
  rideT: 0, rideDur: 0, notice: false, chimeLeft: 0, chimeNext: 0,
  mirrorKey: null, result: null, calm: BUS.calm.start,
  lever: 0, scroll: 0, speed: 0, bob: 0, stepIdx: -1, stepIdx2: -1, engT: 0,
  doorVisNow: 1, figH: 0
};

function tripIndex() {
  var n = tripCount();
  if (n <= 0) return 0;
  return ((st.seed % n) + n) % n;
}
function pickSeed() {
  var n = tripCount();
  if (n <= 0) return 0;
  var s = null;
  try { s = new URLSearchParams(window.location.search).get('seed'); } catch (e) { s = null; }
  var v = (s !== null && s !== '') ? parseInt(s, 10) : NaN;
  return isNaN(v) ? Math.floor(Math.random() * n) : v;
}

function calmClamp(v) { return clamp(v, BUS.calm.min, BUS.calm.max); }
function stopCount() {
  if (!st.trip) return 0;
  return st.trip.guests ? st.trip.guests.length : 0;
}
/* 顔まで 見えてから、間に合う 最後まで : windowBase + windowPerCalm × calm (0.8 秒以上) */
function windowSpan() { return TIME.windowBase + TIME.windowPerCalm * calmClamp(st.calm); }
function clearAt() { return (st.clearAt > 0) ? st.clearAt : (st.S + TIME.face); }
function deadline() { return (st.deadline > 0) ? st.deadline : (st.S + TIME.face + windowSpan()); }
function isRunning() { return !!(st.trip && st.trip.runner && st.trip.runner[st.stop]); }
function guestId(i) { var gu = guestAt(i); return gu ? gu.id : null; }
function guestTag(i) { var gu = guestAt(i); return gu ? (gu.tag || null) : null; }
function guestOk(i) { var gu = guestAt(i); return !!(gu && gu.ok); }
function setPhase(p) { st.phase = p; st.pt = 0; st.stepIdx = -1; st.stepIdx2 = -1; }

/* 走っている時だけ、いま乗ったばかりの客を 降りてもらえる (旅で 1 度だけ)。
   1 か所で 2 人乗った時は、2 人目だけ が 対象です。 */
function canPutOff() {
  return st.phase === 'ride' && !st.ro && !st.putOffUsed && st.onboard.length > 0;
}

function resetRunState() {
  st.onboard = []; st.left = []; st.putOff = null; st.putOffUsed = false;
  st.ro = false; st.roT = 0; st.roKey = null; st.roTag = null;
  st.roClosed = false; st.roAway = false; st.away = null;
  st.rideT = 0; st.rideDur = TIME.ride; st.notice = false;
  st.chimeLeft = 0; st.chimeNext = 0; st.mirrorKey = null; st.result = null;
  st.calm = calmClamp(BUS.calm.start); st.calmDelta = 0; st.calmApplied = false;
  st.turn = 1; st.pmode = null; st.enter = null;
  st.reopen = 0; st.knockT = 0; st.knockIdx = 0;
  st.clearAt = 0; st.deadline = 0;
  st.scroll = 0; st.speed = 0; st.bob = 0; st.figH = 0;
  st.stepIdx = -1; st.stepIdx2 = -1; st.engT = 0;
}

function startTrip() {
  if (tripCount() <= 0) return;
  st.trip = trips()[tripIndex()];
  st.stop = 0;
  resetRunState();
  openStop();
}

function toTitle() {
  st.phase = 'title'; st.pt = 0; st.trip = null; st.stop = 0; st.t = 0;
  st.person = null; st.pkey = null; st.resolved = false; st.outcome = null;
  st.segT = 0; st.departAt = 0; st.doorFrom = 1;
  resetRunState();
  st.doorVisNow = 1;
  SND.engine(0);
}

function openStop() {
  var n = stopCount();
  if (st.stop >= n) { finishTrip(); return; }
  st.turn = 1; st.pmode = null; st.enter = null;
  st.reopen = 0; st.knockT = 0; st.knockIdx = 0;
  var tm = turnTimes(1, null);
  st.S = tm.S; st.clearAt = tm.clearAt; st.deadline = tm.deadline;
  st.t = 0;
  st.person = st.trip.guests[st.stop] || null;
  st.pkey = st.person ? st.person.id : null;
  st.resolved = false; st.outcome = null; st.segT = 0; st.departAt = 0; st.doorFrom = 1;
  st.calmDelta = 0;
  st.rideT = 0; st.notice = false; st.chimeLeft = 0; st.chimeNext = 0;
  st.ro = false; st.roKey = null; st.roTag = null;
  st.roClosed = false; st.roAway = false; st.away = null;
  st.mirrorKey = null; st.speed = 0; st.bob = 0; st.figH = 0;
  setPhase('stop');
  SND.door(true);
}

/* 乗せた客 (のこりの客)。2 人目は 停留所の 番号 + 12 として 並べます。 */
function boardGuest() {
  st.onboard.push(guestNum(st.stop, st.turn));
  st.calmDelta += eventDelta('board');
}

function depart() {
  /* その停留所で 置いていった 良い客は、発車のあと 戸の窓に 写る */
  var leftOk = !!(st.outcome === 'left' && st.person && st.person.ok);
  var leftKey = (st.outcome === 'left' && st.person) ? st.person.id : null;
  /* 発車の時に 1 度だけ、2 人分を たした calm を 範囲におさめる */
  st.calm = calmClamp(st.calm + (st.calmDelta || 0) + BUS.calm.depart);
  st.calmDelta = 0; st.calmApplied = true;
  st.person = null; st.pkey = null; st.outcome = null; st.resolved = false; st.enter = null;
  st.scroll = 0; st.rideT = 0;
  /* 6 か所目を 発車したあとだけ、長く 走る (車内放送の 間) */
  st.rideDur = (st.stop === NOTICE_STOP) ? TIME.rideNotice : TIME.ride;
  st.notice = (st.stop === NOTICE_STOP);
  st.chimeLeft = st.notice ? 2 : 0;
  st.chimeNext = 0.50;
  st.ro = false; st.roKey = null; st.roTag = null;
  st.roClosed = false; st.roAway = false;
  st.away = leftKey ? { key: leftKey, t: 0, ok: leftOk } : null;
  st.speed = 0; st.figH = 0;
  setPhase('ride');
}

/* 12 か所目を 降りたあと : だめな客を 乗せたままなら end (monster) */
function finishRide() {
  var bad = null;
  for (var i = 0; i < st.onboard.length; i++) {
    if (!guestOk(st.onboard[i])) { bad = guestId(st.onboard[i]); break; }
  }
  if (bad) { finishTrip(bad); return; }
  if (st.stop + 1 >= stopCount()) { finishTrip(); return; }
  st.stop++;
  openStop();
}

function finishTrip(badKey) {
  st.person = null; st.pkey = null; st.away = null;
  st.notice = false; st.chimeLeft = 0;
  st.speed = 0; st.bob = 0;
  if (badKey) { st.mirrorKey = badKey; st.result = 'monster'; }
  else { st.result = 'arrived'; }
  setPhase('end');
  SND.engine(0);
}

/* その停留所で した事 (calm の増減)。よい客かだめな客かは ok でだけ 決める。
   2 人目のだめな客を 閉め出した時は、いつでも secondCorrect です。 */
function eventDelta(kind) {
  var C = BUS.calm;
  var ok = !!(st.person && st.person.ok);
  if (kind === 'board') return ok ? C.boardOk : C.boardBad;
  if (!ok) {
    if (st.turn === 2) return C.secondCorrect;
    return (st.t < st.S) ? C.shadowCorrect : C.lateCorrect;
  }
  return C.leaveOk;
}

/* 走りの速さ : 発車と停車は、なめらかに速さが変わる */
function rideSpeed(p) {
  return clamp(Math.min(smooth(p / 0.24), smooth((1 - p) / 0.30)), 0, 1);
}
function rideFrac() {
  return clamp(st.rideT / Math.max(0.1, st.rideDur || TIME.ride), 0, 1);
}
/* 行き先の板 : 着く少し前で、次の停留所に変わる */
function signAdv() {
  if (st.phase !== 'ride' || !st.trip) return 0;
  return (rideFrac() >= 0.66) ? 1 : 0;
}
function signFade() {
  if (st.phase !== 'ride' || !st.trip) return 1;
  var q = (rideFrac() - 0.58) / 0.18;
  if (q <= 0 || q >= 1) return 1;
  return 1 - 0.5 * Math.sin(Math.PI * q);
}

/* 戸のあき (0 = 閉, 1 = 開) */
function doorOpen() {
  if (st.phase === 'stop' && st.reopen > 0) {
    return smooth(clamp(1 - st.reopen / REOPEN, 0, 1));
  }
  switch (st.phase) {
    case 'stop': return 1;
    case 'closing': return 1 - smooth(st.pt / TIME.doorClose);
    case 'knock': return 0;
    case 'caught': {
      var half = 0.13, reopen = 0.20;
      var hold = Math.max(0.18, TIME.catchHold - reopen);
      if (st.pt < half) return 1 - 0.5 * smooth(st.pt / half);
      if (st.pt < hold) return 0.5;
      return 0.5 + 0.5 * smooth((st.pt - hold) / reopen);
    }
    case 'board': {
      var d = TIME.doorClose;
      return st.doorFrom * (1 - smooth((st.pt - d * 0.30) / (d * 0.70)));
    }
    case 'ride': {
      if (!st.ro) return 0;
      var q = st.roT;
      if (q < 0.45) return smooth(q / 0.45);
      if (q < 1.24) return 1;
      return 1 - smooth((q - 1.24) / 0.36);
    }
    case 'end': return 0;
    default: return 1;
  }
}
function doorGeom(g) {
  var open = clamp(doorOpen(), 0, 1);
  var stub = g.doorW * 0.035;
  var pw = stub + (g.doorW / 2 - stub) * (1 - open);
  return { open: open, pw: pw, gapL: g.dx0 + pw, gapR: g.dx1 - pw };
}

/* ============================================================
   2. 入力 (Space / Enter / クリック / タップ) と 音のボタン
   ============================================================ */
function doPutOff() {
  if (!canPutOff()) return;
  var idx = st.onboard.pop();      /* いま乗ったばかりの客 (2 人なら 2 人目) */
  if (idx == null) return;
  st.putOff = idx;                 /* onboard からも 外し、leftには 入れない */
  st.putOffUsed = true;            /* 旅で 1 度だけ */
  st.ro = true; st.roT = 0;
  st.roKey = guestId(idx); st.roTag = guestTag(idx);
  st.roClosed = false; st.roAway = false;
  st.away = null;
  var C = BUS.calm;
  st.calm = calmClamp(st.calm + (guestOk(idx) ? C.putOffOk : C.putOffBad));   /* その場で */
  SND.door(true);
}

function press() {
  st.lever = 0.0001;
  switch (st.phase) {
    case 'title':
      if (allReady() && tripCount() > 0) startTrip();
      break;
    case 'stop':
      /* 2 度押し・押しっぱなしで、同じ事が 2 回 起きない */
      if (st.resolved || !st.person) break;
      if (st.t <= st.deadline) {
        /* 間に合った : 乗せない */
        st.resolved = true; st.outcome = 'left';
        st.left.push(guestNum(st.stop, st.turn));
        st.calmDelta += eventDelta('left');
        st.segT = st.t; st.departAt = st.t + TIME.doorClose; st.doorFrom = 1;
        setPhase('closing');
        SND.door(false);
      } else if (st.t < st.deadline + TIME.board) {
        /* 間に合わない : 閉まりかけた戸に手がかかる */
        st.resolved = true; st.outcome = 'caught';
        st.segT = st.t; st.departAt = st.t + TIME.catchHold + TIME.doorClose;
        setPhase('caught');
        SND.door(false);
      }
      break;
    case 'knock':
      /* 戸を たたかれている間 : 押しても 何も 起きません */
      break;
    case 'ride':
      doPutOff();
      break;
    case 'end':
      if (st.pt >= END_LOCK) toTitle();
      break;
    default:
      break;
  }
}

function muteBox(g) {
  var r = clamp(Math.min(g.w, g.h) * 0.024, 11, 19);
  var m = r * 0.8;
  return { cx: g.w - r - m, cy: r + m, r: r };
}
function inMute(g, x, y) {
  var b = muteBox(g), dx = x - b.cx, dy = y - b.cy, rr2 = b.r * 1.4;
  return dx * dx + dy * dy <= rr2 * rr2;
}
function drawMute(g) {
  var b = muteBox(g), off = !!SND.isMuted(), s = b.r * 0.52;
  var x = b.cx - b.r * 0.42, y = b.cy;
  ctx.save();
  ctx.fillStyle = 'rgba(255,252,245,0.74)';
  ctx.beginPath(); ctx.arc(b.cx, b.cy, b.r, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(150,130,95,0.45)';
  ctx.lineWidth = Math.max(1, b.r * 0.10);
  ctx.beginPath(); ctx.arc(b.cx, b.cy, b.r, 0, TAU); ctx.stroke();
  ctx.fillStyle = off ? 'rgba(122,112,98,0.80)' : 'rgba(90,78,58,0.86)';
  ctx.beginPath();
  ctx.moveTo(x, y - s * 0.30);
  ctx.lineTo(x + s * 0.32, y - s * 0.30);
  ctx.lineTo(x + s * 0.70, y - s * 0.76);
  ctx.lineTo(x + s * 0.70, y + s * 0.76);
  ctx.lineTo(x + s * 0.32, y + s * 0.30);
  ctx.lineTo(x, y + s * 0.30);
  ctx.closePath(); ctx.fill();
  ctx.lineCap = 'round';
  if (off) {
    ctx.strokeStyle = COL.here;
    ctx.lineWidth = Math.max(1.6, b.r * 0.15);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.92, y - s * 0.58);
    ctx.lineTo(x + s * 1.52, y + s * 0.58);
    ctx.stroke();
  } else {
    ctx.strokeStyle = 'rgba(90,78,58,0.72)';
    ctx.lineWidth = Math.max(1.1, b.r * 0.10);
    for (var i = 0; i < 2; i++) {
      ctx.beginPath();
      ctx.arc(x + s * 0.74, y, s * (0.42 + i * 0.34), -0.85, 0.85);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function evtPos(e) {
  var r = canvas.getBoundingClientRect();
  return { x: (e.clientX || 0) - r.left, y: (e.clientY || 0) - r.top };
}

window.addEventListener('keydown', function (e) {
  if (e.repeat) return;
  if (e.code === 'Space' || e.code === 'Enter' || e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    SND.unlock();
    press();
  }
}, false);

canvas.addEventListener('pointerdown', function (e) {
  e.preventDefault();
  var p = evtPos(e), g = geo();
  if (inMute(g, p.x, p.y)) {          /* 音のボタン : ゲームの「押す」に しない */
    SND.unlock();
    SND.setMuted(!SND.isMuted());
    return;
  }
  SND.unlock();
  press();
}, false);

/* ============================================================
   3. 進める (rAF の差だけ。30 / 60 / 120 回でも 同じ秒に 同じ事)
   ============================================================ */
function stepSound(time, k) {
  var step = isRunning() ? TIME.runStep : TIME.step;
  var i = Math.floor(time / Math.max(0.05, step));
  if (i >= 0 && i !== st.stepIdx) { st.stepIdx = i; SND.step(k); }
}
/* 2 人目の 足音 : 少し ずれた 歩み (影の 動きと 合せて 0.44 歩ぶん) */
function stepSound2(time, k) {
  var step = isRunning() ? TIME.runStep : TIME.step;
  var i = Math.floor((time + step * 0.44) / Math.max(0.05, step));
  if (i >= 0 && i !== st.stepIdx2) { st.stepIdx2 = i; SND.step(k); }
}

/* 2 人目が いる 停留所で、前ぶれの 影が 見えはじめてから 足音が 2 人分に なる。
   '影が重なる' の時は、影の時間の 始めから 2 人ぶん。
   1 人だけ 来る 停留所と 2 人目の 番は、いまの まま 1 人ぶん。 */
function twoFeetOn() {
  if (st.turn !== 1) return false;
  if (!hasSecond(st.stop)) return false;
  if (secondKind() === '影が重なる') return true;
  return st.t >= st.S;
}

function update(dt) {
  st.clock += dt;
  if (st.lever > 0) { st.lever += dt; if (st.lever > 0.32) st.lever = 0; }
  if (st.reopen > 0) st.reopen = Math.max(0, st.reopen - dt);
  if (st.enter) { st.enter.t += dt; if (st.enter.t >= 0.45) st.enter = null; }
  switch (st.phase) {
    case 'title':
      st.pt += dt;
      break;
    case 'stop':
      st.t += dt; st.pt += dt;
      if (st.t < st.S) {
        var ks = 0.35 + 0.65 * clamp(st.t / Math.max(0.05, st.S), 0, 1);
        if (twoFeetOn()) {
          stepSound(st.t, ks);
          stepSound2(st.t, ks * 0.58);
        } else {
          stepSound(st.t, ks);
        }
      }
      if (st.person && st.t >= st.deadline + TIME.board) {
        /* 押さなければ、乗ってくる。 */
        st.resolved = true; st.outcome = 'board';
        if (st.turn === 1 && hasSecond(st.stop)) {
          /* 戸は 閉まらず、そのまま 2 人目の 番 (1 人目は 0.4 秒で 車内へ) */
          boardThenSecond();
        } else {
          boardGuest();
          st.segT = st.t; st.departAt = st.t + TIME.doorClose; st.doorFrom = 1;
          setPhase('board');
          SND.door(false);
        }
      }
      break;
    case 'closing':
      st.t += dt; st.pt += dt;
      if (st.t >= st.departAt) {
        if (st.turn === 1 && hasSecond(st.stop)) beginKnock();   /* 外から たたかれる */
        else depart();
      }
      break;
    case 'knock':
      st.t += dt; st.pt += dt;
      updateKnock(dt);
      break;
    case 'caught':
      st.t += dt; st.pt += dt;
      if (st.t >= st.segT + TIME.catchHold) {
        if (st.turn === 1 && hasSecond(st.stop)) {
          boardThenSecond();       /* 戸は ひらいたまま、2 人目の 番へ */
        } else {
          st.doorFrom = 0.5;
          boardGuest();
          st.segT = st.t;
          setPhase('board');
          SND.door(false);
        }
      }
      break;
    case 'board':
      st.t += dt; st.pt += dt;
      if (st.pt < TIME.doorClose * 0.9) stepSound(st.pt, 1);
      if (st.t >= st.departAt) depart();
      break;
    case 'ride': {
      st.t += dt; st.pt += dt;
      /* 車内放送の まえの やわらかい音。「ポン・ポン」の 2 回だけ */
      if (st.notice && st.chimeLeft > 0 && st.rideT >= st.chimeNext) {
        st.chimeLeft--;
        st.chimeNext += 0.26;
        if (SND.chime) SND.chime();
      }
      if (st.ro) {
        st.roT += dt;                              /* 降りている間、走りは 進めない */
        if (st.roT >= 1.24 && !st.roClosed) { st.roClosed = true; SND.door(false); }
        if (st.roT >= PUT_OFF) { st.ro = false; st.roKey = null; st.roTag = null; }
      } else {
        st.rideT += dt;
      }
      var sp = rideSpeed(rideFrac());
      if (st.ro) {
        var f = (1 - smooth(st.roT / 0.35)) + smooth((st.roT - 1.28) / 0.32);
        sp *= clamp(f, 0, 1);
      }
      st.speed = sp;
      st.scroll += dt * sp * SCROLL_V;
      if (st.ro && !st.roAway && st.roT >= 1.02 && st.roKey) {
        st.roAway = true;
        st.away = { key: st.roKey, t: 0, ok: guestOk(st.putOff) };
      }
      if (!st.ro && st.rideT >= (st.rideDur || TIME.ride)) finishRide();
      break;
    }
    case 'end':
      st.pt += dt;
      break;
    default:
      break;
  }

  if (st.away) {
    st.away.t += dt;
    if (st.away.t >= AWAY_DUR || st.phase !== 'ride') st.away = null;
  }

  /* バスは、小さく上下にゆれる (速さに比例) */
  if (st.phase === 'ride') {
    var amp = view.h * 0.0055 * st.speed;
    st.bob = (Math.sin(st.clock * 7.1) * 0.62 + Math.sin(st.clock * 3.3 + 1.1) * 0.38) * amp;
  } else {
    st.bob = 0; st.speed = 0;
  }

  /* エンジン : 止まっている時は、小さい 待機音 */
  var lvl = 0;
  if (st.phase === 'ride') lvl = 0.22 + 0.78 * st.speed;
  else if (st.trip && (st.phase === 'stop' || st.phase === 'closing' ||
                       st.phase === 'knock' || st.phase === 'caught' ||
                       st.phase === 'board')) lvl = 0.15;
  st.engT += dt;
  if (st.engT >= 0.12) { st.engT = 0; SND.engine(lvl); }
}

/* ============================================================
   4. 画面の並び (canvas の 大きさ。geo は draw.js)
   ============================================================ */
function resize() {
  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var w = Math.max(240, window.innerWidth);
  var h = Math.max(240, window.innerHeight);
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  view.w = w; view.h = h;
}
window.addEventListener('resize', resize, false);
window.addEventListener('orientationchange', resize, false);
resize();

/* ============================================================
   5. loop と 点検の口
   ============================================================ */
var lastTs = null;
function loop(ts) {
  var now = (ts || 0) / 1000;
  if (lastTs === null) lastTs = now;
  var dt = now - lastTs;
  lastTs = now;
  if (!(dt > 0)) dt = 0;
  if (dt > 0.1) dt = 0.1;
  try {
    update(dt);
    render(now);
  } catch (err) {
    /* 1 度の 描き間違いで 旅が 止まらないように する */
  }
  window.requestAnimationFrame(loop);
}

st.seed = pickSeed();
st.calm = calmClamp(BUS.calm.start);
st.rideDur = TIME.ride;
window.requestAnimationFrame(loop);

window.__bus = function () {
  var has = !!st.trip, gu = st.person;
  return {
    ready: allReady() && tripCount() > 0,
    phase: st.phase,
    seed: st.seed,
    stop: st.stop,
    turn: (st.turn === 2) ? 2 : 1,
    t: st.t,
    person: gu ? gu.id : null,
    tag: gu ? (gu.tag || null) : null,
    ok: gu ? !!gu.ok : null,
    height: (gu && st.figH > 0) ? st.figH : null,
    shadowEnd: has ? st.S : null,
    clearAt: has ? clearAt() : null,
    deadline: has ? deadline() : null,
    calm: st.calm,
    onboard: st.onboard.slice(),
    left: st.left.slice(),
    putOff: (st.putOff == null) ? null : st.putOff,
    canPutOff: canPutOff(),
    result: st.result
  };
};
