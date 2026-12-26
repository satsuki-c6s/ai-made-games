// ねじの竜巻の音 (089): 竜巻が出るときの「ビューッ」と高い旋回の音 (sfx 'twister')。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createTwisterSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ビューッ」: triangle 220 → 660Hz の上げ音 + 上に一个の高い旋回 (sine 1320Hz)。
  function whoosh(ctx, out) {
    const now = ctx.currentTime;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(220, now);
    o.frequency.exponentialRampToValueAtTime(660, now + 0.35);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.06, now + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    o.connect(g); g.connect(out);
    o.start(now); o.stop(now + 0.5);

    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(1320, now + 0.05);
    o2.frequency.exponentialRampToValueAtTime(1760, now + 0.4);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, now + 0.05);
    g2.gain.exponentialRampToValueAtTime(0.03, now + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.001, now + 0.4);
    o2.connect(g2); g2.connect(out);
    o2.start(now + 0.05); o2.stop(now + 0.45);
  }

  function on(s, S) {
    if (s.k === 'twister') {
      const r = ready();
      if (r != null) whoosh(r.ctx, r.out);
      return true;
    }
    return false;
  }

  return { on };
}