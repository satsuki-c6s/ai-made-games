// 金のゴツの音 (084a): 出た時の「きらりーん」と、直った時の短い「ガラガラ」。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
// きらりーん: sine 1319・1568・2093Hz を 0.08 秒ずつ (js/audio-*.js と同じ流儀:
//   ctx と out を audio からもらう)。
// 直った: 大物の「直った」の音 (長い「ガラガラ」) の短い形 — 低い転がる音 0.3 秒 +
//   金属のかけら 4 個。S.event (id 'kin') の phase と perfect から鳴らす (tick)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createKinSfx({ audio }) {
  let seenOn = false;    // この出来事できらりーんを鳴らしたか
  let seenFix = false;   // 直ったの音を鳴らしたか

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「きらりーん」: sine 3 音 (1319・1568・2093Hz) を 0.08 秒ずつ。
  function chime(ctx, out) {
    const now = ctx.currentTime;
    const F = [1319, 1568, 2093];
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.08;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(F[i], t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.08);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + 0.1);
    }
  }

  // 直った: 大物の「ガラガラ」の短い形 (0.3 秒)。
  function fixSound(ctx, out) {
    const now = ctx.currentTime;
    // 低い転がる音 (雑音 0.3 秒 + sine 70 → 35Hz)。
    const len = Math.floor(ctx.sampleRate * 0.3);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 1200;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.3, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.32);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, now);
    o.frequency.exponentialRampToValueAtTime(35, now + 0.3);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.28, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.32);
    // 金属のかけら 4 個。
    for (let i = 0; i < 4; i++) {
      const t0 = now + 0.02 + Math.random() * 0.2;
      const t = ctx.createOscillator();
      t.type = 'square';
      t.frequency.setValueAtTime(180 + Math.random() * 420, t0);
      const tg = ctx.createGain();
      tg.gain.setValueAtTime(0.07, t0);
      tg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.05);
      t.connect(tg); tg.connect(out);
      t.start(t0); t.stop(t0 + 0.06);
    }
  }

  // S.sfx の目印は拾わない (出来事の目印は tick から見る)。
  function on(s, S) { return false; }

  function tick(S, dt) {
    const ev = S.event;
    if (ev == null || ev.id !== 'kin') { seenOn = false; seenFix = false; return; }
    if (ev.phase === 'on' && !seenOn) {
      seenOn = true;
      const r = ready();
      if (r != null) chime(r.ctx, r.out);
    }
    if (ev.perfect && !seenFix) {
      seenFix = true;
      const r = ready();
      if (r != null) fixSound(r.ctx, r.out);
    }
  }

  function reset() { seenOn = false; seenFix = false; }

  return { on, tick, reset };
}
