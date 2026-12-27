/* 霧のバス : 音は 5 つだけ。ドア・足音・エンジン・車内放送の pon・戸を たたく とん。
   ぜんぶ Web Audio で作ります。最初の押しのあとから鳴らし、
   静かに、急に大きくならないように、なめらかな ramp だけで動かします。
   「とん」は 木の戸を 小さく たたく 音で、他の音より 大きく しません。 */
(function () {
'use strict';

var AC = window.AudioContext || window.webkitAudioContext;
var MASTER = 0.55;                 /* 全体は、つねに小さく */

var S = {
  ctx: null, out: null, noise: null,
  muted: false, live: false, eng: null
};

function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }
function now() { return S.ctx ? S.ctx.currentTime : 0; }

/* やわらかい 雑音 (足音・ドア・エンジンの土) */
function makeNoise() {
  var c = S.ctx;
  var len = Math.floor(c.sampleRate * 1.5);
  var b = c.createBuffer(1, len, c.sampleRate);
  var d = b.getChannelData(0);
  var v = 0;
  for (var i = 0; i < len; i++) {
    var w = Math.random() * 2 - 1;
    v = v * 0.78 + w * 0.22;
    d[i] = v * 0.9;
  }
  return b;
}

/* 最初の押しのあとで、だけ つくる */
function ensure() {
  if (!AC) return false;
  if (S.ctx) {
    if (S.ctx.state === 'suspended' && S.ctx.resume) {
      try { S.ctx.resume(); } catch (e) {}
    }
    return true;
  }
  try { S.ctx = new AC(); } catch (e) { S.ctx = null; return false; }
  S.out = S.ctx.createGain();
  S.out.gain.value = 0.0001;
  S.out.connect(S.ctx.destination);
  S.noise = makeNoise();
  S.live = true;
  var t = now();
  S.out.gain.setValueAtTime(0.0001, t);
  S.out.gain.linearRampToValueAtTime(S.muted ? 0.0001 : MASTER, t + 1.1);
  return true;
}

function setMuted(m) {
  S.muted = !!m;
  if (!S.live) return;
  var t = now();
  try { S.out.gain.cancelScheduledValues(t); } catch (e) {}
  S.out.gain.setValueAtTime(S.out.gain.value, t);
  S.out.gain.linearRampToValueAtTime(S.muted ? 0.0001 : MASTER, t + 0.25);
}

/* 低い コン (とじる・ふむ) */
function thump(t, f, amp) {
  if (!S.live || S.muted || amp <= 0.0005) return;
  var c = S.ctx;
  var o = c.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  var lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 220;
  var g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.30);
  o.connect(lp); lp.connect(g); g.connect(S.out);
  o.start(t); o.stop(t + 0.34);
}

/* ドア : ひらいたら 長い しゅう、とじたら 短い しゅう と コン */
function door(open) {
  if (!S.live || S.muted) return;
  var c = S.ctx, t = now() + 0.002;
  var src = c.createBufferSource();
  src.buffer = S.noise;
  src.loop = true;
  src.playbackRate.value = open ? 1.0 : 0.8;
  var bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = open ? 1400 : 950;
  bp.Q.value = 0.8;
  var g = c.createGain();
  var peak = open ? 0.040 : 0.048;
  var dur = open ? 0.90 : 0.62;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + (open ? 0.22 : 0.10));
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  src.connect(bp); bp.connect(g); g.connect(S.out);
  src.start(t); src.stop(t + dur + 0.06);
  thump(t + (open ? 0.06 : 0.0), open ? 88 : 70, open ? 0.030 : 0.042);
}

/* 足音 : 小さい、やわらかい 1 歩 */
function step(k) {
  if (!S.live || S.muted) return;
  var c = S.ctx, t = now() + 0.002;
  var amp = 0.030 * clamp(k == null ? 1 : k, 0.15, 1.2);
  var src = c.createBufferSource();
  src.buffer = S.noise;
  src.playbackRate.value = 0.88 + Math.random() * 0.26;
  var lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 620 + Math.random() * 240;
  var g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(amp, t + 0.010);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.15);
  src.connect(lp); lp.connect(g); g.connect(S.out);
  try { src.start(t, Math.random() * 1.0); } catch (e) { src.start(t); }
  src.stop(t + 0.20);
  thump(t, 92 + Math.random() * 14, amp * 0.45);
}

/* 外から 戸を たたく 小さい 音 (とん)。
   木の 戸の 低い 残りだけ で、急に 大きく ならないように します。 */
function knock(amp) {
  if (!S.live || S.muted) return;
  var a = clamp(amp == null ? 1 : amp, 0.15, 1);
  var c = S.ctx, t = now() + 0.002;

  /* 戸を 叩いた 時の、短い 木の 雑音 */
  var src = c.createBufferSource();
  src.buffer = S.noise;
  src.playbackRate.value = 0.70 + Math.random() * 0.08;
  var bp = c.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 430 + Math.random() * 40;
  bp.Q.value = 2.6;
  var g1 = c.createGain();
  g1.gain.setValueAtTime(0.0001, t);
  g1.gain.linearRampToValueAtTime(0.028 * a, t + 0.006);
  g1.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);
  src.connect(bp); bp.connect(g1); g1.connect(S.out);
  src.start(t); src.stop(t + 0.16);

  /* 木の 低い 残り (很小的に) */
  var o = c.createOscillator();
  o.type = 'triangle';
  o.frequency.value = 246 + Math.random() * 8;
  var lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  var g2 = c.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(0.010 * a, t + 0.008);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.10);
  o.connect(lp); lp.connect(g2); g2.connect(S.out);
  o.start(t); o.stop(t + 0.12);

  thump(t, 116, 0.018 * a);
}

/* 車内放送の まえの やわらかい 音 (ポン)。小さく、しずかに。 */
function chime() {
  if (!S.live || S.muted) return;
  var c = S.ctx, t = now() + 0.002;
  var lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 1150;
  lp.Q.value = 0.5;
  var g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.046, t + 0.020);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.52);
  var o = c.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(760, t);
  o.frequency.exponentialRampToValueAtTime(640, t + 0.30);
  var o2 = c.createOscillator();
  o2.type = 'triangle';
  o2.frequency.value = 1520;
  var g2 = c.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(0.012, t + 0.012);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  o.connect(lp); o2.connect(g2); g2.connect(lp);
  lp.connect(g); g.connect(S.out);
  o.start(t); o.stop(t + 0.56);
  o2.start(t); o2.stop(t + 0.22);
  thump(t, 90, 0.014);
}

/* エンジン : のこる低い 音。level 0〜1 へ、ゆっくり 寄せます */
function engineOn() {
  if (S.eng || !S.live) return;
  var c = S.ctx;
  var g = c.createGain();
  g.gain.value = 0.0001;
  var lp = c.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 220;
  lp.Q.value = 0.3;

  var o1 = c.createOscillator();
  o1.type = 'sawtooth';
  o1.frequency.value = 44;
  var o2 = c.createOscillator();
  o2.type = 'triangle';
  o2.frequency.value = 66;

  var lfo = c.createOscillator();
  lfo.type = 'sine';
  lfo.frequency.value = 6.1;
  var lg = c.createGain();
  lg.gain.value = 1.3;
  lfo.connect(lg);
  lg.connect(o1.frequency);

  var ns = c.createBufferSource();
  ns.buffer = S.noise;
  ns.loop = true;
  var nf = c.createBiquadFilter();
  nf.type = 'lowpass';
  nf.frequency.value = 300;
  var ng = c.createGain();
  ng.gain.value = 0.34;

  o1.connect(lp); o2.connect(lp);
  ns.connect(nf); nf.connect(ng); ng.connect(lp);
  lp.connect(g); g.connect(S.out);
  o1.start(); o2.start(); lfo.start(); ns.start();
  S.eng = { g: g, o1: o1, o2: o2, lp: lp };
}

function engine(level) {
  if (!S.live) return;
  var l = clamp(level || 0, 0, 1);
  if (l > 0.002) engineOn();
  if (!S.eng) return;
  var t = now();
  S.eng.g.gain.setTargetAtTime(l * 0.070, t, 0.28);
  S.eng.o1.frequency.setTargetAtTime(38 + 18 * l, t, 0.35);
  S.eng.o2.frequency.setTargetAtTime(57 + 26 * l, t, 0.35);
  S.eng.lp.frequency.setTargetAtTime(190 + 380 * l, t, 0.35);
}

window.BUS_SOUND = {
  unlock: function () { ensure(); },
  door: door,
  step: step,
  chime: chime,
  knock: knock,
  engine: engine,
  setMuted: setMuted,
  isMuted: function () { return S.muted; },
  ready: function () { return S.live; }
};

})();
