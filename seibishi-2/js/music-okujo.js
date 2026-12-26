// 発電所の屋上 (okujo) だけの音色 (072): 笛の主の節・やわらかいのばした和音・下りるきらきら。
// js/music.js から 400 行の決まりで分けた。
// makeOkujoInstruments(ctx, mix, env, hz) → { melodyNote, chordPad, sparkles }
export function makeOkujoInstruments(ctx, mix, env, hz) {
  // 主の節: 笛。triangle + 2 倍の高さの sine (0.25)。0.25 秒より長い音は 5Hz で少しゆらす。
  function melodyNote(t, m, durSec) {
    const f0 = hz(m);
    const g = ctx.createGain(); env(g, t, 0.03, 0.26, durSec); g.connect(mix);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f0;
    if (durSec > 0.25) {
      const lfo = ctx.createOscillator(); lfo.frequency.value = 5;
      const lg = ctx.createGain(); lg.gain.value = f0 * 0.004;
      lfo.connect(lg); lg.connect(o.frequency);
      lfo.start(t); lfo.stop(t + durSec + 0.05);
    }
    o.connect(g); o.start(t); o.stop(t + durSec + 0.05);
    const g2 = ctx.createGain(); env(g2, t, 0.03, 0.10, durSec); g2.connect(mix);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f0 * 2;
    o2.connect(g2); o2.start(t); o2.stop(t + durSec + 0.05);
  }
  // 和音: やわらかいのばした音 (sawtooth 2 本を 8 セントずらす・lowpass 1600・
  //   立ち上がり 0.10 秒)。
  function chordPad(t, notes, mul) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600;
    const g = ctx.createGain();
    env(g, t, 0.10, 0.15 * mul, 0.34);
    f.connect(g); g.connect(mix);
    for (const m of notes) {
      for (const det of [-8, 8]) {
        const o = ctx.createOscillator(); o.type = 'sawtooth';
        o.frequency.value = hz(m); o.detune.value = det;
        o.connect(f); o.start(t); o.stop(t + 0.4);
      }
    }
  }
  // きらきら: 高い所から下りる 4 つ (sine・1 つ 0.12 秒)。4 小節に 1 回。
  function sparkles(t) {
    const DOWN = [96, 93, 90, 87];
    for (let i = 0; i < 4; i++) {
      const t0 = t + i * 0.10;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = hz(DOWN[i]);
      const g = ctx.createGain();
      env(g, t0, 0.004, 0.07, 0.12);
      o.connect(g); g.connect(mix);
      o.start(t0); o.stop(t0 + 0.15);
    }
  }
  return { melodyNote, chordPad, sparkles };
}