/* 霧のバス : 客の 表 と、番ごとの 数。
   onboard / left には 停留所の 番号 (0〜11) を 入れます。
   2 人目の 客は 停留所の 番号 + 12 (12〜23) で 表します (来た順)。
   2 人目の 客そのものは trips[n].second[i] に 有ります (null の 停留所は 1 人だけ)。
   番の 大きさと 時間の 数は、ここに 集めます (説明の 3-2)。

   1 人目が 乗ったあとの番 : deadline = second.time、clearAt = deadline − secondClear、
                            S = clearAt − secondFace。大きさは 60% → 80% → 100%。
   1 人目を 閉め出したあとの番 : S = knockShadow、clearAt = S + face、
                            deadline = clearAt + secondClear。大きさは 説明の 5 と同じ。 */
'use strict';

var SECOND_OFF = 12;

/* その 停留所に 2 人目が 来るか */
function hasSecond(i) {
  var s = (st.trip && st.trip.second) ? st.trip.second : null;
  if (!s) return false;
  var v = s[i];
  return !!(v && v.id);
}

/* second[i] を { id, tag, ok, kind, time } の 形に 直します */
function secondAt(i) {
  if (i == null || !hasSecond(i)) return null;
  var v = st.trip.second[i];
  return { id: v.id, tag: v.tag || null, ok: !!v.ok, kind: v.kind || '', time: v.time };
}

/* 客の 表。番の 番号 (0〜23) を 渡すと、どちらの 客かもどします */
function guestAt(i) {
  if (!st.trip) return null;
  if (i == null) return null;
  if (i >= SECOND_OFF) return secondAt(i - SECOND_OFF);
  var gu = st.trip.guests ? st.trip.guests[i] : null;
  return gu ? gu : null;
}

/* onboard / left には この 数を 入れます */
function guestNum(stop, turn) {
  return (turn === 2) ? (stop + SECOND_OFF) : stop;
}

/* 番ごとの 影の 長さ・はっきる 時・間に合う 最後。
   turn = 1 か 2、mode = 'board' (1 人目が 乗った) か 'knock' (1 人目を 閉め出した)。 */
function turnTimes(turn, mode) {
  if (turn !== 2) {
    var S1 = (st.trip && st.trip.shadow && st.trip.shadow[st.stop] != null)
             ? st.trip.shadow[st.stop] : TIME.shadowMin;
    var c1 = S1 + TIME.face;
    return { S: S1, clearAt: c1, deadline: c1 + windowSpan() };
  }
  if (mode === 'knock') {
    var S2 = TIME.knockShadow;
    var c2 = S2 + TIME.face;
    return { S: S2, clearAt: c2, deadline: c2 + TIME.secondClear };
  }
  var sec = secondAt(st.stop) || {};
  var d3 = (sec.time != null) ? sec.time
         : (TIME.shadowMin + TIME.face + TIME.secondClear);
  var c3 = d3 - TIME.secondClear;
  return { S: c3 - TIME.secondFace, clearAt: c3, deadline: d3 };
}

/* 1 人目が 乗りこむ 0.4 秒 : 手前へ 大きく なり、車内へ 消えます。
   2 人目の 番の 始めに、いちばん 手前へ 描きます。 */
function drawEnterFig(g) {
  var e = st.enter;
  if (!e) return;
  var key = e.key;
  var c = CAST[key];
  if (!c) return;
  var q = clamp(e.t / 0.40, 0, 1);
  var alpha = 1 - smooth((q - 0.22) / 0.78);
  if (alpha <= 0.02) return;
  var F = figRatio(c, false);
  var frac = 1.0 + 0.30 * smooth(q);
  var feetY = g.sillY + g.doorH * 0.04 * smooth(q);
  var dh = figDraw(key, F, frac, g, feetY, 0, 0, alpha,
                   { kind: 'color', reveal: 1, blur: 0 });
  if (dh > 0 && e.tag) {
    ctx.save();
    ctx.translate(g.dx0 + g.doorW * 0.5, feetY);
    paintTagAt(key, e.tag, dh * aspectOf(key), dh, alpha);
    ctx.restore();
  }
}
