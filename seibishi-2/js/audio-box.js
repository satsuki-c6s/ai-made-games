// コンテナ大将の音 (065): 投げた箱が落ちる時の「どすん」(sfx 'boxland') と、
// 箱が床の上をすべる時の「ガーッ」(sfx 'slide')。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-soko.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createBoxSfx({ audio }) → { on(s, S) } (078a の形)。
export function createBoxSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  function mkBus(ctx, out, dx, vol) {
    const g = ctx.createGain();
    g.gain.value = vol;
    if (dx != null && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, dx / 14));
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    return g;
  }

  // S.sfx の 'boxland' と 'slide' を鳴らす (065)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'boxland') { boxland(s.n, dx, dz); return true; }
    if (s.k === 'slide') { slide(dx, dz); return true; }
    return false;
  }

  // 「どすん」: sine 90 → 45Hz の低いドスン + square 160Hz のかたい打撃。0.25 秒。
  function boxland(n, dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = Math.min(0.34, 0.22 + 0.03 * Math.min(3, n || 1)) / (1 + dist * 0.08);
      const g = mkBus(ctx, out, dx, vol);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, now);
      o.frequency.exponentialRampToValueAtTime(45, now + 0.22);
      const og = ctx.createGain();
      og.gain.setValueAtTime(1, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.27);
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.setValueAtTime(160, now);
      o2.frequency.exponentialRampToValueAtTime(70, now + 0.06);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.35, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      o2.connect(g2); g2.connect(g);
      o2.start(now); o2.stop(now + 0.09);
  }

  // 「ガーッ」: triangle 55Hz + 雑音のすれ音。0.5 秒、だんだんうすくなる。
  function slide(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.22 / (1 + dist * 0.08));
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(55, now);
      o.frequency.linearRampToValueAtTime(42, now + 0.5);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.8, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.52);
      // すれる雑音 (bandpass 400Hz)。
      const len = Math.floor(ctx.sampleRate * 0.5);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 400;
      f.Q.value = 0.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.5, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      src.connect(f); f.connect(ng); ng.connect(g);
      src.start(now); src.stop(now + 0.5);
    }

  return { on };
}
