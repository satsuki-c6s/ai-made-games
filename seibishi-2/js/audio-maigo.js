// 迷子のロボの音 (088): ついて来る時の「ぴよっ」(sfx 'maigo') と、
// おうちの印に着いた時の「ただいま」の明るい 5 つの音 (sfx 'home')。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createMaigoSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ぴよっ」: sine 880 → 1320Hz。0.1 秒の短い上げ音。
  function piyo(ctx, out) {
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(880, now);
    o.frequency.exponentialRampToValueAtTime(1320, now + 0.1);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.07, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    o.connect(g); g.connect(out);
    o.start(now); o.stop(now + 0.14);
  }

  // 「ただいま」: 明るい 5 つの音 (ドミソドミ。すこしずつ高く、はじけるように)。
  const NOTES = [523.25, 659.25, 783.99, 1046.50, 1318.51];
  function tadaima(ctx, out) {
    const now = ctx.currentTime;
    for (let i = 0; i < NOTES.length; i++) {
      const t0 = now + i * 0.09;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.value = NOTES[i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.06, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + 0.25);
    }
  }

  function on(s, S) {
    if (s.k === 'maigo') {
      const r = ready();
      if (r != null) piyo(r.ctx, r.out);
      return true;
    }
    if (s.k === 'home') {
      const r = ready();
      if (r != null) tadaima(r.ctx, r.out);
      return true;
    }
    return false;
  }

  return { on };
}
