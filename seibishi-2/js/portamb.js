// 港の、まわりの音 (045): 波とかもめ。曲とは別・小さく。M キーで一緒に止まる。
// createPortAmbient(ctx, out) → { update(now, info), setMuted(b) }
//   info = { on, playerX } — on: 港の遊びの画面の時だけ鳴らす。
// 波: 雑音に lowpass 500〜900 (6 秒でゆっくり上下)・大きさ 0.03。
//   海に近い (主人公の x が大きい) ほど、少し大きく。
// かもめ: 9〜16 秒に 1 回、「ミャア」(sine 1500 → 1100Hz に少しふるえ・
//   0.35 秒を 2〜3 回・大きさ 0.02)。
export function createPortAmbient(ctx, out) {
  const amb = ctx.createGain(); amb.gain.value = 0; amb.connect(out);

  // --- 波 ---
  // 2 秒の雑音 looping。lowpass は 700 の中心で 500〜900 を 6 秒かけて上下 (LFO)。
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / 6;
  const lg = ctx.createGain(); lg.gain.value = 200;
  lfo.connect(lg); lg.connect(lp.frequency);
  const waveGain = ctx.createGain(); waveGain.gain.value = 0.03;
  src.connect(lp); lp.connect(waveGain); waveGain.connect(amb);
  src.start(); lfo.start();

  let muted = false;
  let on = false;
  let curVol = 0.03;
  let nextGull = 0;

  // かもめの「ミャア」: sine 1500 → 1100Hz に少しふるえ・0.35 秒を 2〜3 回。
  function gullCry(t) {
    const n = 2 + Math.floor(Math.random() * 2);   // 2〜3 回
    for (let i = 0; i < n; i++) {
      const t0 = t + i * 0.45;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(1500, t0);
      o.frequency.exponentialRampToValueAtTime(1100, t0 + 0.35);
      const vib = ctx.createOscillator(); vib.frequency.value = 22;
      const vg = ctx.createGain(); vg.gain.value = 45;
      vib.connect(vg); vg.connect(o.frequency);
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(0.0001, t0);
      eg.gain.linearRampToValueAtTime(0.02, t0 + 0.04);
      eg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      o.connect(eg); eg.connect(amb);
      o.start(t0); o.stop(t0 + 0.4);
      vib.start(t0); vib.stop(t0 + 0.4);
    }
  }

  function update(now, info) {
    const want = !!info.on && !muted;
    if (want !== on) {
      on = want;
      const t = ctx.currentTime;
      amb.gain.cancelScheduledValues(t);
      amb.gain.setValueAtTime(amb.gain.value, t);
      amb.gain.linearRampToValueAtTime(want ? 1 : 0, t + (want ? 1.2 : 0.4));
      if (want) nextGull = now + 9 + Math.random() * 7;
    }
    if (!on) return;
    // 波の大きさ: 基本 0.03。海に近い (x が大きい) ほど少し大きく。
    const x = info.playerX || 0;
    const sea = Math.max(0, Math.min(1, (x - 20) / 80));
    const v = 0.03 * (1 + sea * 1.2);
    if (Math.abs(v - curVol) > 0.0005) {
      curVol = v;
      const t = ctx.currentTime;
      waveGain.gain.cancelScheduledValues(t);
      waveGain.gain.setValueAtTime(waveGain.gain.value, t);
      waveGain.gain.linearRampToValueAtTime(v, t + 0.5);
    }
    // かもめ: 9〜16 秒に 1 回。
    if (now >= nextGull) {
      gullCry(now + 0.1);
      nextGull = now + 9 + Math.random() * 7;
    }
  }

  // M キーで一緒に止まる (曲の setMuted と同じ)。
  function setMuted(b) {
    muted = b;
    const t = ctx.currentTime;
    amb.gain.cancelScheduledValues(t);
    amb.gain.setValueAtTime(amb.gain.value, t);
    amb.gain.linearRampToValueAtTime(muted || !on ? 0 : 1, t + 0.06);
  }

  return { update, setMuted };
}
