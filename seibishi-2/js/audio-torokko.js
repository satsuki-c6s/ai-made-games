// 暴走トロッコの音 (087b → 088b): 3 つ。
//   「ゴロゴロン」(sfx 'torokko'): 線路の上を走る音。0.4 秒ごとに 1 回鳴る
//     (js/sim/events/torokko.js が sfx を並べる)。
//   「がたんごとん」: 走っている間、1 秒に 3 回。低い板の音 2 つずつ (大きさ 0.05)。
//     tick(S, dt) で刻む (S.torokko.on の間だけ)。
//   「ぽっぽー」: 走り始めた時 1 回。笛 (triangle 440Hz と 554Hz)。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createTorokkoSfx({ audio }) {
  let wasOn = false;   // 今のコマで走っているか (ぽっぽーは替わった時に 1 回)
  let acc = 0;         // がたんごとんの刻み (秒)

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ゴロゴロン」: 低い雑音 (lowpass) のうなり + 低い square のぐらつき。0.18 秒。
  function rumble(ctx, out) {
    const now = ctx.currentTime;
    // 雑音 0.18 秒 (lowpass 240Hz)。車輪のころがる音の本体。
    const len = Math.floor(ctx.sampleRate * 0.18);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 240;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.2);
    // 低い square。「ゴロ」のつっけんどうした所。
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.setValueAtTime(95, now);
    o.frequency.exponentialRampToValueAtTime(60, now + 0.15);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.18);
  }

  // 「がたんごとん」の板 1 枚: 低い triangle が すぐ消える (大きさ 0.05)。
  function plank(ctx, out, when, freq) {
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(freq, when);
    o.frequency.exponentialRampToValueAtTime(freq * 0.6, when + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.05, when);
    g.gain.exponentialRampToValueAtTime(0.001, when + 0.1);
    o.connect(g); g.connect(out);
    o.start(when); o.stop(when + 0.11);
  }

  // がたんごとん 1 回: 低い板の音 2 つずつ (0.11 秒あけて。「がたん」「ごとん」)。
  function gatanGoton(ctx, out) {
    const now = ctx.currentTime;
    plank(ctx, out, now, 130);
    plank(ctx, out, now + 0.11, 95);
  }

  // 「ぽっぽー」: 走り始めの笛。triangle 440Hz と 554Hz を 0.6 秒。
  function poppo(ctx, out) {
    const now = ctx.currentTime;
    for (const f of [440, 554]) {
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(f, now);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.exponentialRampToValueAtTime(0.06, now + 0.06);
      g.gain.setValueAtTime(0.06, now + 0.4);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.6);
      o.connect(g); g.connect(out);
      o.start(now); o.stop(now + 0.62);
    }
  }

  // S.sfx の 'torokko' だけを拾って鳴らす。
  function on(s, S) {
    if (s.k !== 'torokko') return false;
    const r = ready();
    if (r != null) rumble(r.ctx, r.out);
    return true;
  }

  // 毎コマ: 走っている間、がたんごとん (1 秒に 3 回)。走り始めに ぽっぽー。
  function tick(S, dt) {
    const T = S.torokko;
    const run = T != null && T.on === true;
    if (run && !wasOn) {
      const r = ready();
      if (r != null) poppo(r.ctx, r.out);
    }
    wasOn = run;
    if (!run) { acc = 0; return; }
    acc += dt;
    const STEP = 1 / 3;
    while (acc >= STEP) {
      acc -= STEP;
      const r = ready();
      if (r != null) gatanGoton(r.ctx, r.out);
    }
  }

  function reset() { wasOn = false; acc = 0; }

  return { on, tick, reset };
}