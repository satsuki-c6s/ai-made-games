// 092a: 整備日報の音。紙が下りる時の「しゅっ」と、はんこの「ぺたん」。
// js/sounds/index.js の表に 1 行足すだけで作られる (js/soundframe.js はさわらない)。
// 終わり画面は遊びの外なので、音のかたちは playReportSfx を js/report.js が
// 直接よぶ (S.sfx の目印ではなく、紙が降りた刻みとはんこ着地の刻み)。
// 音は WebAudio の合成だけ。遊びの計算 (js/sim/)・絵・曲は触らない。
let _audio = null;

// js/sounds/index.js が毎回作り直す。audio の参照だけ覚えておく。
export function createReportSfx({ audio }) {
  _audio = audio;
  return { reset() {} };
}

function ready() {
  if (_audio == null) return null;
  const ctx = _audio.getContext();
  if (ctx == null) return null;
  if (_audio.isMuted && _audio.isMuted()) return null;
  const out = _audio.getOut();
  return out == null ? null : { ctx, out };
}

// 短い雑音 (おそれそれ) を 1 度だけ作る。
function noise(ctx, dur) {
  const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * dur)), ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buf;
  return src;
}

// 「しゅっ」: 紙が下りる音。白い雑音を低域通過で上から下へ sweeping (0.3 秒)。
function drop(ctx, out) {
  const now = ctx.currentTime;
  const src = noise(ctx, 0.32);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(2400, now);
  f.frequency.exponentialRampToValueAtTime(320, now + 0.28);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.10, now + 0.05);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.30);
  src.connect(f); f.connect(g); g.connect(out);
  src.start(now); src.stop(now + 0.32);
}

// 「ぺたん」: はんこ着地。低い drum (sine 170→55Hz・0.12 秒) に小さな カッチャン。
function stamp(ctx, out) {
  const now = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.setValueAtTime(170, now);
  o.frequency.exponentialRampToValueAtTime(55, now + 0.10);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.16, now + 0.012);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
  o.connect(g); g.connect(out);
  o.start(now); o.stop(now + 0.14);
  const src = noise(ctx, 0.03);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.05, now);
  g2.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
  src.connect(g2); g2.connect(out);
  src.start(now); src.stop(now + 0.03);
}

// kind: 'drop' (紙が下りる) か 'stamp' (はんこ)。音がない時 (node の点検など)
// は何もしない。
export function playReportSfx(kind) {
  const r = ready();
  if (r == null) return;
  if (kind === 'stamp') stamp(r.ctx, r.out);
  else drop(r.ctx, r.out);
}