// でかコロの音 (073): ころがる予告の「ゴロゴロ」(sfx 'rollaim')・
// ころがる時の低い rumble (sfx 'roll')・分かれる時の「ぽんっ」(sfx 'split')。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-box.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createDekakoroSfx({ audio }) → { on(s, S) } (078a の形)。
export function createDekakoroSfx({ audio }) {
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
  // 低い雑音の rumble (lowpass)。だんだん大きく だんだん小さく。
  function rumble(ctx, g, dur, f0, f1, vol) {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(f0, now);
    f.frequency.linearRampToValueAtTime(f1, now + dur);
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(vol, now + dur * 0.3);
    ng.gain.linearRampToValueAtTime(0.001, now + dur);
    src.connect(f); f.connect(ng); ng.connect(g);
    src.start(now); src.stop(now + dur);
  }

  // S.sfx の 'rollaim'・'roll'・'split' を鳴らす (073)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'rollaim') { rollaim(dx, dz); return true; }
    if (s.k === 'roll') { roll(dx, dz); return true; }
    if (s.k === 'split') { split(dx, dz); return true; }
    return false;
  }

  // 「ゴロゴロ」: 予告 (0.9 秒)。低い雑音 + 低い sine のうなり。
  function rollaim(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.3 / (1 + dist * 0.08));
      rumble(ctx, g, 0.9, 300, 140, 0.5);
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(58, now);
      o.frequency.linearRampToValueAtTime(44, now + 0.9);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.001, now);
      og.gain.linearRampToValueAtTime(0.4, now + 0.25);
      og.gain.linearRampToValueAtTime(0.001, now + 0.9);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.92);
  }

  // ころがる rumble (1.7 秒): より低い・大きな雑音 + sine 40Hz。
  function roll(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.34 / (1 + dist * 0.08));
      rumble(ctx, g, 1.7, 500, 180, 0.6);
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(44, now);
      o.frequency.linearRampToValueAtTime(34, now + 1.7);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.001, now);
      og.gain.linearRampToValueAtTime(0.45, now + 0.2);
      og.gain.setValueAtTime(0.45, now + 1.4);
      og.gain.linearRampToValueAtTime(0.001, now + 1.7);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 1.72);
  }

  // 「ぽんっ」: 分かれる時。sine 320 → 90Hz の短い丸い音 + つぶ。0.3 秒。
  function split(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.3 / (1 + dist * 0.08));
      const now = ctx.currentTime;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(320, now);
      o.frequency.exponentialRampToValueAtTime(90, now + 0.18);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.8, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.3);
      const len = Math.floor(ctx.sampleRate * 0.06);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.4, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      src.connect(f); f.connect(ng); ng.connect(g);
      src.start(now); src.stop(now + 0.06);
    }

  return { on };
}