// 092b: 整備日報の右の列 (棒グラフ) の音。js/audio-report.js と同じ流儀:
// js/sounds/index.js の表に 1 行足すだけで作られる (js/soundframe.js は
// さわらない)。終わり画面は遊びの外なので、音のかたちは playChartSfx を
// js/reportchart.js が直接よぶ。音は WebAudio の合成だけ。
let _audio = null;

// js/sounds/index.js が毎回作り直す。audio の参照だけ覚えておく。
export function createChartSfx({ audio }) {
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

// 「と」: 棒が 1 本伸びる時の小さな音。短い三角波のチップ (很小・高い)。
// step: 0, 1, 2, … で少し高くする (とととと)。
function grow(ctx, out, step) {
  const now = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  const f = 620 + Math.min(8, step || 0) * 55;
  o.frequency.setValueAtTime(f, now);
  o.frequency.exponentialRampToValueAtTime(f * 1.25, now + 0.05);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
  g.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
  o.connect(g); g.connect(out);
  o.start(now); o.stop(now + 0.08);
}

// 「ぴろりろりーん」: 新しい記録。高い方の 4 音的上がりのチャイム。
// 最後の音は少し長く、ゆるく上がる (ぴろーりーん)。
function record(ctx, out) {
  const now = ctx.currentTime;
  const notes = [
    { f: 784, t: 0.00, d: 0.10 },
    { f: 988, t: 0.09, d: 0.10 },
    { f: 1175, t: 0.18, d: 0.10 },
    { f: 1568, t: 0.27, d: 0.45 },
  ];
  for (const n of notes) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(n.f, now + n.t);
    if (n.d > 0.2) {
      // 最後の音だけ「ーりーん」: 少し震わせる。
      const l = ctx.createOscillator();
      l.type = 'sine';
      l.frequency.value = 9;
      const lg = ctx.createGain();
      lg.gain.value = 14;
      l.connect(lg); lg.connect(o.frequency);
      l.start(now + n.t); l.stop(now + n.t + n.d);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now + n.t);
    g.gain.exponentialRampToValueAtTime(0.09, now + n.t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.001, now + n.t + n.d);
    o.connect(g); g.connect(out);
    o.start(now + n.t); o.stop(now + n.t + n.d + 0.02);
  }
}

// kind: 'grow' (棒が伸びる「と」。step は 0 から) か 'record' (新しい記録)。
// 音がない時 (node の点検など) は何もしない。
export function playChartSfx(kind, step) {
  const r = ready();
  if (r == null) return;
  if (kind === 'record') record(r.ctx, r.out);
  else grow(r.ctx, r.out, step);
}
