// ゲームの進み方と決まり・押す所・点検のための口。
// 時間は requestAnimationFrame の時刻の差だけで進める。
(function () {
  'use strict';

  const BUS = window.BUS;
  const T = BUS.time;
  const CALM = BUS.calm;
  const Sound = window.BusSound;
  const Screens = window.BusScreens;
  const People = window.BusPeople;
  const Second = window.BusSecond;
  const { rideSeconds, noticeAge } = window.BusDraw;
  const MAX_DELTA = 0.1;     // 1 回に進める時間の上限 (秒)
  const END_LOCK = 1;        // 終わりの画面で、押しても何も起きない時間 (秒)
  const PUT_OFF_TIME = 1.6;  // バスが止まり、降りてもらって、また走り出すまで (秒)

  // ---------- 絵を読む ----------
  const images = {};
  let ready = false;
  let failed = null;

  function loadImages() {
    const paths = new Set();
    Object.values(BUS.cast).forEach((p) => {
      paths.add(p.img);
      if (p.alt) paths.add(p.alt.img);
      if (p.img4) paths.add(p.img4);
    });
    Object.values(BUS.tags).forEach((tag) => paths.add(tag.img));
    BUS.stops.forEach((s) => paths.add(s.img));
    paths.add(BUS.town.img);

    let rest = paths.size;
    paths.forEach((path) => {
      const img = new Image();
      img.onload = () => {
        rest -= 1;
        if (rest === 0) ready = true;
      };
      img.onerror = () => {
        failed = path;
      };
      images[path] = img;
      img.src = path;
    });
  }

  // ---------- 旅を選ぶ ----------
  function readSeed() {
    const text = new URLSearchParams(window.location.search).get('seed');
    return text !== null && /^\d+$/.test(text) ? Number(text) : null;
  }

  const fixedSeed = readSeed();
  let lastSeed = -1;

  function chooseSeed() {
    if (fixedSeed !== null) return fixedSeed;
    const count = BUS.trips.length;
    let n = Math.floor(Math.random() * count);
    if (n === lastSeed) n = (n + 1) % count;
    lastSeed = n;
    return n;
  }

  // ---------- いまの様子 ----------
  function newGame() {
    const seed = chooseSeed();
    return {
      phase: 'title',
      seed: seed,
      trip: Second.tripOf(BUS.trips[seed % BUS.trips.length]),
      stop: 0,
      turn: 1,         // 1 人目の番か、2 人目の番か
      t: 0,            // いまの番が始まってからの秒
      guest: null,     // いまの番の客 { id, tag, ok }
      runner: false,
      follow: false,   // 1 人目が乗って、戸が開いたまま続いて来た 2 人目か
      first: null,     // 2 人目の番の間、1 人目の番が終わった時の様子
      shadowEnd: null,
      clearAt: null,
      deadline: null,
      calm: CALM.start,
      deeds: 0,        // この停留所でした事の数 (2 人分をたして、発車の時に数える)
      onboard: [],     // 乗っている客の番号 (1 人目は 0〜11、2 人目は 12〜23)
      left: [],        // 置いてきた客の番号
      putOff: null,    // 降りてもらった客の番号
      result: null,
      pressT: null,    // 間に合って押した時刻
      catchT: null,    // 間に合わずに押して、手がかかった時刻
      boardT: null,    // 乗りこみ始めた時刻
      knockT: null,    // 1 人目を閉め出して、2 人目が戸をたたき始めた時刻
      departT: null,   // 発車の時刻
      seatT: null,     // この停留所で最後に乗った客が、席に着き始める時刻 (だれも乗らなければ null)
      putOffT: null,   // この走りの中で、降りてもらうために押した時刻
      titleAge: 0,     // 始めの画面が出てからの秒
      endAge: 0        // 終わりの画面が出てからの秒
    };
  }

  let game = newGame();
  let clock = 0;
  let lastFrame = null;

  // 1 人の番を始める。times: { shadowEnd, clearAt, deadline }。over は、前の場面からはみ出した時間。
  function startTurn(turn, guest, times, over) {
    game.phase = 'stop';
    game.turn = turn;
    game.t = over;
    game.guest = guest;
    game.shadowEnd = times.shadowEnd;
    game.clearAt = times.clearAt;
    game.deadline = times.deadline;
    game.pressT = null;
    game.catchT = null;
    game.boardT = null;
    game.knockT = null;
    game.departT = null;
  }

  // 停留所に着いて、ドアが開く
  function openDoor(index, over) {
    const S = game.trip.shadow[index];
    const clearAt = S + T.face;
    game.stop = index;
    game.runner = game.trip.runner[index];
    game.follow = false;
    game.first = null;
    game.deeds = 0;
    game.seatT = null;
    game.putOffT = null;
    startTurn(1, game.trip.guests[index], {
      shadowEnd: S,
      clearAt: clearAt,
      deadline: clearAt + T.windowBase + T.windowPerCalm * game.calm
    }, over);
  }

  // この後に、2 人目の番が有るか
  function secondWaits() {
    return game.turn === 1 && game.trip.second[game.stop] !== null;
  }

  // 2 人目の番を始める。at: 1 人目の番が終わった時刻。follow: 1 人目が乗ったか
  function openSecond(at, follow) {
    const guest = game.trip.second[game.stop];
    const over = game.t - at;
    game.first = Second.keepFirst(game, at);
    game.follow = follow;
    game.runner = false;
    // 乗った 1 人目は、車内へ消えてから席に着く
    if (follow) game.seatT = Second.PASS_TIME;
    startTurn(2, guest, Second.timesOf(guest, follow), over);
  }

  // ---------- 落ち着き ----------
  function addCalm(amount) {
    game.calm = Math.min(CALM.max, Math.max(CALM.min, game.calm + amount));
  }

  // いまの番でした事の数
  function deedOf(gotOn) {
    const ok = game.guest.ok;
    if (gotOn) return ok ? CALM.boardOk : CALM.boardBad;
    if (ok) return CALM.leaveOk;
    if (game.turn === 2) return CALM.secondCorrect;
    return game.pressT < game.shadowEnd ? CALM.shadowCorrect : CALM.lateCorrect;
  }

  // いまの番の客が、乗ったか、置いてきたかを決める
  function settle(gotOn) {
    const number = game.stop + (game.turn === 2 ? game.trip.stops.length : 0);
    game.deeds += deedOf(gotOn);
    (gotOn ? game.onboard : game.left).push(number);
  }

  function depart(at, gotOn) {
    settle(gotOn);
    addCalm(game.deeds + CALM.depart);
    if (gotOn) game.seatT = at;
    game.phase = 'ride';
    game.departT = at;
  }

  // ---------- 降りてもらう ----------
  function canPutOff() {
    return game.phase === 'ride' && game.seatT !== null && game.putOff === null;
  }

  // いま乗ったばかりの客 (並びの最後の 1 人) に降りてもらう
  function putOffLast() {
    const index = game.onboard.pop();
    game.putOff = index;
    game.putOffT = game.t;
    addCalm(game.trip.guests[index].ok ? CALM.putOffOk : CALM.putOffBad);
  }

  // 降りてもらうために押してからの秒 (この走りで押していなければ null)
  function putOffAge() {
    return game.putOffT === null ? null : game.t - game.putOffT;
  }

  // 走った秒。降りてもらっている間は進まない。
  function rideTime() {
    if (game.phase !== 'ride') return 0;
    const stopped = game.putOffT === null ? 0 : Math.min(putOffAge(), PUT_OFF_TIME);
    return game.t - game.departT - stopped;
  }

  // ---------- 着く・終わる ----------
  function finish(result, over) {
    game.phase = 'end';
    game.result = result;
    game.endAge = over;
  }

  function arrive(over) {
    if (game.onboard.some((n) => !game.trip.guests[n].ok)) finish('monster', over);
    else if (game.stop + 1 < game.trip.stops.length) openDoor(game.stop + 1, over);
    else finish('arrived', over);
  }

  // 客が乗りこむ。2 人目がいれば、戸を閉めずに、そのまま 2 人目の番になる。
  function getOn(at) {
    if (secondWaits()) {
      settle(true);
      openSecond(at, true);
    } else {
      game.phase = 'board';
      game.boardT = at;
    }
  }

  // 戸が閉まって、客を置いていく。2 人目がいれば、外から戸をたたく。
  function shutOut(at) {
    if (secondWaits()) {
      settle(false);
      game.phase = 'knock';
      game.knockT = at;
    } else {
      depart(at, false);
    }
  }

  // 場面を 1 つ進める。進んだら true。
  function nextScene() {
    let at;
    switch (game.phase) {
      case 'stop':
        at = game.deadline + T.board;
        if (game.t < at) return false;
        getOn(at);
        return true;
      case 'closing':
        at = game.pressT + T.doorClose;
        if (game.t < at) return false;
        shutOut(at);
        return true;
      case 'knock':
        at = game.knockT + T.knock;
        if (game.t < at) return false;
        openSecond(at, false);
        return true;
      case 'caught':
        at = game.catchT + T.catchHold;
        if (game.t < at) return false;
        getOn(at);
        return true;
      case 'board':
        at = game.boardT + T.doorClose;
        if (game.t < at) return false;
        depart(at, true);
        return true;
      case 'ride':
        at = game.departT + rideSeconds(game.stop) + (game.putOffT === null ? 0 : PUT_OFF_TIME);
        if (game.t < at) return false;
        arrive(game.t - at);
        return true;
      default:
        return false;
    }
  }

  function advance(dt) {
    if (game.phase === 'title') {
      game.titleAge += dt;
      return;
    }
    if (game.phase === 'end') {
      game.endAge += dt;
      return;
    }
    game.t += dt;
    while (nextScene()) {
      // はみ出した時間を持ちこして、次の場面へ進む
    }
  }

  // ---------- 音 ----------
  const IDLE = 0.3;               // 止まっている時のエンジンの強さ
  const SPEED_UP = 1.4;           // 走り出して、速くなるまで (秒)
  const SLOW_DOWN = 1.6;          // 止まるまで (秒)
  const PUT_OFF_OPEN = 0.23;      // 降りてもらう場面で、戸が開き始める所 (割合)
  const PUT_OFF_CLOSE = 0.6;      // 同じく、戸が閉まり始める所
  const OTHER_STEP = 0.8;         // 後ろにいる 2 人目の足音の、近さの倍率 (少し小さく聞こえる)

  let heardScene = 'title1';      // 前に見た場面 (phase と turn をつないだ字)
  let heardSteps = 0;             // この番で鳴らした足音の数
  let heardOther = null;          // 後ろにいる 2 人目の、前に見た時の歩数 (まだいなければ null)
  let heardDoors = 0;             // この場面で、途中に鳴らした戸の音の数
  let heardNotice = false;        // この走りで、車内放送の音を鳴らしたか

  function engineLevel() {
    if (game.phase === 'title' || game.phase === 'end') return 0;
    if (game.phase !== 'ride') return IDLE;
    const age = putOffAge();
    if (age !== null && age < PUT_OFF_TIME) return IDLE;
    const rt = rideTime();
    const go = Math.min(1, rt / SPEED_UP, (rideSeconds(game.stop) - rt) / SLOW_DOWN);
    return IDLE + (1 - IDLE) * Math.max(0, go);
  }

  // 場面が変わった時の音
  function soundOfScene(phase) {
    if (phase === 'stop') {
      heardSteps = 0;
      heardOther = null;
      // 2 人目が続いて来る時は、戸は開いたまま。1 人目がステップを上がる音だけ。
      if (game.follow) Sound.step(1);
      else Sound.door('open');
    } else if (phase === 'closing') {
      Sound.door('close');
    } else if (phase === 'knock') {
      Sound.knock();
    } else if (phase === 'caught') {
      Sound.door('catch');
    } else if (phase === 'board') {
      Sound.step(1);
      Sound.door('close');
    }
  }

  // 近づいてくる人の足音。1 人目の後ろに 2 人目が見えている間は、少しずれた足音も重なる。
  function soundOfSteps() {
    const steps = Math.floor(Math.min(game.t, game.deadline) / People.stepOf(game));
    if (steps > heardSteps) {
      heardSteps = steps;
      // 続いて来た 2 人目は、始めから近くにいる
      Sound.step(game.follow ? 1 : Math.min(1, game.t / game.shadowEnd));
    }
    const other = Second.stepsOf(game);
    if (other !== null) {
      if (heardOther !== null && other.count > heardOther) Sound.step(OTHER_STEP * other.near);
      heardOther = other.count;
    }
  }

  // いまの様子を見て、変わった所の音を鳴らす。足音は、見えている 1 歩に合わせる。
  function makeSounds() {
    const phase = game.phase;
    const scene = phase + game.turn;
    if (scene !== heardScene) {
      heardScene = scene;
      heardDoors = 0;
      heardNotice = false;
      soundOfScene(phase);
    }

    if (!heardNotice && noticeAge(game) !== null) {
      heardNotice = true;
      Sound.chime();
    }

    if (phase === 'stop') {
      soundOfSteps();
    } else if (phase === 'ride' && game.putOffT !== null) {
      const k = putOffAge() / PUT_OFF_TIME;
      if (heardDoors === 0 && k >= PUT_OFF_OPEN) {
        heardDoors = 1;
        Sound.door('open');
      } else if (heardDoors === 1 && k >= PUT_OFF_CLOSE) {
        heardDoors = 2;
        Sound.door('close');
      }
    } else if (phase === 'end' && game.result === 'arrived' && game.onboard.length) {
      if (heardDoors === 0 && game.endAge >= Screens.DOOR_AT) {
        heardDoors = 1;
        Sound.door('open');
      }
    }

    Sound.engine(engineLevel());
  }

  // ---------- 押す ----------
  // 'closing'・'knock'・'caught'・'board' の間は、押しても何も起きない。
  function press() {
    if (!ready) return;
    Sound.start();
    if (game.phase === 'title') {
      openDoor(0, 0);
    } else if (game.phase === 'stop') {
      if (game.t <= game.deadline) {
        game.phase = 'closing';
        game.pressT = game.t;
      } else {
        game.phase = 'caught';
        game.catchT = game.t;
      }
    } else if (game.phase === 'ride') {
      if (canPutOff()) putOffLast();
    } else if (game.phase === 'end') {
      if (game.endAge >= END_LOCK) game = newGame();
    }
  }

  const muteButton = document.getElementById('mute');

  function toggleMute() {
    muteButton.setAttribute('aria-pressed', String(Sound.toggleMute()));
  }

  window.addEventListener('keydown', (e) => {
    if ((e.key === 'm' || e.key === 'M') && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleMute();
      return;
    }
    if (e.code !== 'Space' && e.key !== ' ' && e.key !== 'Enter') return;
    e.preventDefault();
    if (!e.repeat) press();
  });

  window.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    press();
  });

  // 指で押した時は、離した時に初めて音が許されるブラウザーが有る
  window.addEventListener('pointerup', () => Sound.wake());

  window.addEventListener('contextmenu', (e) => e.preventDefault());

  // 音のボタンは、ゲームの「押す」にしない。
  // 選ばれたままにもしない (後の Space・Enter が、ボタンに取られないように)。
  muteButton.addEventListener('pointerdown', (e) => e.stopPropagation());
  muteButton.addEventListener('mousedown', (e) => e.preventDefault());
  muteButton.addEventListener('click', toggleMute);

  // ---------- 点検のための口 ----------
  window.__bus = function () {
    const here = ['stop', 'closing', 'knock', 'caught', 'board'].includes(game.phase);
    return {
      ready: ready,
      phase: game.phase,
      seed: game.seed,
      stop: game.stop,
      turn: game.turn,
      t: game.departT === null ? game.t : game.departT,
      person: here ? game.guest.id : null,
      tag: here ? game.guest.tag : null,
      ok: here ? game.guest.ok : null,
      height: here ? People.heightOf(game) : null,
      shadowEnd: game.shadowEnd,
      clearAt: game.clearAt,
      deadline: game.deadline,
      calm: game.calm,
      onboard: game.onboard.slice(),
      left: game.left.slice(),
      putOff: game.putOff,
      canPutOff: canPutOff(),
      result: game.result
    };
  };

  // ---------- 動かす ----------
  function drawAll() {
    // 始めと終わりの画面でも先に呼ぶ。canvas の大きさを窓に合わせ、
    // 最初に来る人の影を、始めの画面の間に作っておくため。
    window.BusDraw.render(game, {
      clock: clock,
      ready: ready,
      rideTime: rideTime(),
      putOffAge: putOffAge(),
      putOffTime: PUT_OFF_TIME,
      canPutOff: canPutOff()
    });
    if (game.phase === 'title') {
      Screens.title(game, { ready: ready, failed: failed });
    } else if (game.phase === 'end') {
      const shown = game.endAge - END_LOCK;
      if (game.result === 'arrived') Screens.arrived(game, shown);
      else Screens.mistaken(game, shown);
    }
  }

  function frame(now) {
    const dt = lastFrame === null ? 0 : Math.min(Math.max((now - lastFrame) / 1000, 0), MAX_DELTA);
    lastFrame = now;
    clock += dt;
    advance(dt);
    makeSounds();
    drawAll();
    window.requestAnimationFrame(frame);
  }

  const stage = document.getElementById('stage');
  loadImages();
  window.BusDraw.init(stage, images);
  Screens.init(stage);
  window.requestAnimationFrame(frame);
})();
