// 電気の柵の音 (085a → 086a): 柵に当たった時の「ばちっ」(sfx 'zap') と、
// 柵が立つ時の「じゃきん」4 回 (S.fence が現れた時、tick で鳴らす)。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createFenceSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ばちっ」: square 900Hz + 雑音。0.05 秒・大きさ 0.04。
  function zap(ctx, out) {
    const now = ctx.currentTime;
    // 雑音 0.05 秒。
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.04, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.06);
    // square 900Hz。「ばちっ」の本体。
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 900;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.04, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.06);
  }

  // 「じゃきん」: 金属が立つ小的な音。雑音 (highpass) + 低い square の短い合いことば。
  function jakin(ctx, out, n) {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.05);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.06);
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 170 + n * 25;   // 立つたびに少し高く
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.05, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.08);
  }

  // S.sfx の 'zap' だけを拾って鳴らす。
  function on(s, S) {
    if (s.k !== 'zap') return false;
    const r = ready();
    if (r != null) zap(r.ctx, r.out);
    return true;
  }

  // 柵が立つ時 (S.fence が現れた warn の間) に「じゃきん」4 回。
  // 柱 4 本が 1 本ずつ立ち上がるので、4 回なららす。
  const TIMES = [0.1, 0.55, 1.0, 1.45];   // warn 2 秒の間の 4 つの時刻
  let fenceT = -1;   // -1 = 見ていない。0 以上 = 柵が現れてからの秒
  let jakinN = 0;
  function tick(S, dt) {
    const F = S.fence;
    if (F == null) { fenceT = -1; jakinN = 0; return; }
    if (fenceT < 0) { fenceT = 0; jakinN = 0; }
    fenceT += dt;
    while (jakinN < 4 && fenceT >= TIMES[jakinN]) {
      const r = ready();
      if (r != null) jakin(r.ctx, r.out, jakinN);
      jakinN++;
    }
  }
  function reset() { fenceT = -1; jakinN = 0; }

  return { on, tick, reset };
}