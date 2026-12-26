// 大タービンの音 (070 → 071): 吸う「しゅごーーっ」(sfx 'suck')・
// ふき飛ばす「ぶわっ」(sfx 'blow')・こまが走る「ぶいーーん」(sfx 'top')。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-box.js と audio-fan.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createTaabinSfx({ audio }) → { on(s, S) } (078a の形)。
export function createTaabinSfx({ audio }) {
  let noiseBuf = null;
  function getNoise(ctx) {
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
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

  // S.sfx の 'suck'・'blow'・'top' を鳴らす (070)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'suck') { suck(dx, dz); return true; }
    if (s.k === 'blow') { blow(dx, dz); return true; }
    if (s.k === 'top') { top(dx, dz); return true; }
    return false;
  }

  // 吸う「しゅごーーっ」: 雑音の bandpass が 300 → 900Hz へ上がり、だんだん高く (3.0 秒)。
  function suck(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.22 / (1 + dist * 0.08));
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.4;
      f.frequency.setValueAtTime(300, now);
      f.frequency.exponentialRampToValueAtTime(900, now + 3.0);
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(0.10, now);
      eg.gain.exponentialRampToValueAtTime(0.9, now + 2.6);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 3.0);
      src.connect(f); f.connect(eg); eg.connect(g);
      src.start(now); src.stop(now + 3.05);
  }

  // ふき飛ばす「ぶわっ」: 雑音の lowpass 2200Hz (0.8 秒) + 低い sine 60Hz。
  function blow(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.26 / (1 + dist * 0.08));
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 2200;
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(1, now);
      eg.gain.exponentialRampToValueAtTime(0.08, now + 0.7);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      src.connect(f); f.connect(eg); eg.connect(g);
      src.start(now); src.stop(now + 0.85);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 60;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.55, now);
      og.gain.exponentialRampToValueAtTime(0.02, now + 0.45);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.55);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.6);
  }

  // こまが走る「ぶいーーん」: sawtooth が 90 → 180Hz (lowpass 700Hz・2.2 秒)。
  function top(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.18 / (1 + dist * 0.08));
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(90, now);
      o.frequency.linearRampToValueAtTime(180, now + 2.2);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 700;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.55, now);
      og.gain.setValueAtTime(0.55, now + 1.9);
      og.gain.exponentialRampToValueAtTime(0.001, now + 2.2);
      o.connect(f); f.connect(og); og.connect(g);
      o.start(now); o.stop(now + 2.25);
    }

  return { on };
}