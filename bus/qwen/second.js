/* 霧のバス : 2 人目が 来る 停留所の 番の 流れ。
   1 人目を 閉め出した時 : 戸が 閉まる → knock 秒 外から 小さい「とん」とん
   が して (phase は 'knock'。押しても 何も 起きない) → 戸が もう 1 度 ひらく
   → 2 人目の 番。
   1 人目が 乗った時 (押さない / 間に合わない) : 戸は 閉まらず、そのまま
   2 人目の 番が 始まります (1 人目は 0.4 秒で 手前へ 大きくなり 車内へ)。
   2 人目の 番の 後の 決まりは 1 人の時と 同じです。
   たたく音のあいだ、とじた 戸は 音に合わせて ほんの少し ゆれます。
   時間は rAF の 差だけで 進めます。 */
'use strict';

/* 戸を たたく 音の 走り (knock 秒の うち) と、その 強さ。
   強さは 戸の ゆれにも 使います (secondSide と 合わせて 必ず 出ます)。 */
var KNOCK_TAPS = [0.12, 0.40, 0.70];
var KNOCK_HIT = [1.00, 0.84, 0.68];

/* たたく 音に あわせて、とじた 戸が ほんの少し ゆれる 変位 (px)。
   st.knockT の 差だけで 決めるので、30 / 60 / 120 回でも 同じ形に ゆれます。 */
function knockShake() {
  if (st.phase !== 'knock') return 0;
  var d = 0, i;
  for (i = 0; i < KNOCK_TAPS.length; i++) {
    var age = st.knockT - KNOCK_TAPS[i];
    if (age < 0 || age > 0.34) continue;
    d += KNOCK_HIT[i] * Math.exp(-age * 10.5) * Math.sin(age * 44);
  }
  return d * Math.max(2, view.w * 0.0048);
}

/* 1 人目を 閉め出した : 戸が 閉まり、外から たたかれる */
function beginKnock() {
  st.knockT = 0;
  st.knockIdx = 0;
  st.figH = 0;
  setPhase('knock');
}

function updateKnock(dt) {
  st.knockT += dt;
  var t = st.knockT;
  while (st.knockIdx < KNOCK_TAPS.length && t >= KNOCK_TAPS[st.knockIdx]) {
    SND.knock(1 - 0.15 * st.knockIdx);
    st.knockIdx++;
  }
  if (t >= TIME.knock) startTurn2('knock');
}

/* 2 人目の 番を 始めます。mode = 'board' か 'knock' */
function startTurn2(mode) {
  var sec = secondAt(st.stop);
  if (!sec) { depart(); return; }
  var tm = turnTimes(2, mode);
  st.turn = 2;
  st.pmode = mode;
  st.S = tm.S;
  st.clearAt = tm.clearAt;
  st.deadline = tm.deadline;
  st.person = sec;
  st.pkey = sec.id;
  st.t = 0;
  st.resolved = false;
  st.outcome = null;
  st.segT = 0;
  st.departAt = 0;
  st.doorFrom = 1;
  st.reopen = (mode === 'knock') ? REOPEN : 0;
  st.speed = 0;
  st.bob = 0;
  st.figH = 0;
  st.stepIdx = -1;
  st.stepIdx2 = -1;
  setPhase('stop');
  if (mode === 'knock') SND.door(true);
}

/* 1 人目が 乗った 時 : 0.4 秒の 乗りこみと 一緒に 番を 替えます */
function boardThenSecond() {
  st.enter = { key: st.pkey, tag: (st.person && st.person.tag) || null, t: 0 };
  boardGuest();
  startTurn2('board');
}
