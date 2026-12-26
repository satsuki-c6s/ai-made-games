// 空気ボンベの音 (060 → 061): 「シーッ」(空が抜ける音) と 着地の「とん」。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-rivet.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createTankSfx({ audio }) → { on(s, S), tick(S, dt), reset() } (078a の形)。
// 各ボンベの st の覚え (tankPrev。着地の「とん」の目印) はこの file の中 (078a)。
export function createTankSfx({ audio }) {
  let noiseBuf = null;
  const tankPrev = [];   // 061: 前に見た各ボンベの st (着地の「とん」の目印)
  function getNoise(ctx) {
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  // パン付きの出力 bus を 1 つ作る。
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
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  // S.sfx の 'hiss' を鳴らす (060)。
  function on(s, S) {
    if (s.k !== 'hiss') return false;
    hiss(s.x != null ? s.x - S.player.x : undefined,
      s.z != null ? s.z - S.player.z : undefined);
    return true;
  }

  // 061: 空気ボンベが着いた時 (st が drop → ready になった刻み) に「とん」。
  function tick(S, dt) {
    if (S.phase !== 'play' || S.tanks == null) return;
    const ts = S.tanks;
    for (let i = 0; i < ts.length; i++) {
      if (tankPrev[i] === 'drop' && ts[i].st === 'ready') {
        ton(ts[i].x - S.player.x, ts[i].z - S.player.z);
      }
      tankPrev[i] = ts[i].st;
    }
  }

  function reset() {
    tankPrev.length = 0;   // 061: 空気ボンベの st の覚えをリセット
  }

  // 「シーッ」: 雑音 highpass 3000 → 5000Hz・1.0 秒・だんだん大きく (061)。
  function hiss(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = 0.16 / (1 + dist * 0.10);
      const g = mkBus(ctx, out, dx, 1);
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.Q.value = 0.8;
      f.frequency.setValueAtTime(3000, now);
      f.frequency.exponentialRampToValueAtTime(5000, now + 1.0);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(vol, now + 0.95);
      src.connect(f);
      f.connect(g);
      src.start(now);
      src.stop(now + 1.0);
  }

  // 「とん」: 着地の音 (sine 150Hz・0.06 秒。061)。
  function ton(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = 0.30 / (1 + dist * 0.10);
      const g = mkBus(ctx, out, dx, vol);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(150, now);
      g.gain.setValueAtTime(1, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      o.connect(g);
      o.start(now);
      o.stop(now + 0.07);
    }

  return { on, tick, reset };
}