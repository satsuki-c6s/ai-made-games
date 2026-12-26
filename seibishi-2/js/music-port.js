// 港だけの音色 (045): 手風琴の和音と、船の鐘。js/music.js から分けた (400 行の決まり)。
// makePortInstruments(ctx, mix, env, hz) → { accordionHit, shipBell }
//   env(g, t, a, peak, dur) と hz(midi) は js/music.js の物を使う。
export function makePortInstruments(ctx, mix, env, hz) {
  // 手風琴 (アコーディオン) のような和音: sawtooth 1 本 + square 1 本を
  // 6 セントずらす・lowpass 2200・立ち上がり 0.04 秒・少し長く。
  function accordionHit(t, notes, mul) {
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200;
    const g = ctx.createGain();
    env(g, t, 0.04, 0.15 * mul, 0.30);
    f.connect(g); g.connect(mix);
    for (const m of notes) {
      const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = hz(m);
      const o2 = ctx.createOscillator(); o2.type = 'square';
      o2.frequency.value = hz(m); o2.detune.value = 6;
      o1.connect(f); o2.connect(f);
      o1.start(t); o2.start(t); o1.stop(t + 0.34); o2.stop(t + 0.34);
    }
  }
  // 船の鐘 (かねの代わり): sine 1180Hz + 弱い 2 倍・余韻 0.8 秒。
  function shipBell(t) {
    const g1 = ctx.createGain(); env(g1, t, 0.003, 0.12, 0.8); g1.connect(mix);
    const o1 = ctx.createOscillator(); o1.type = 'sine'; o1.frequency.value = 1180;
    o1.connect(g1); o1.start(t); o1.stop(t + 0.85);
    const g2 = ctx.createGain(); env(g2, t, 0.003, 0.04, 0.5); g2.connect(mix);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 2360;
    o2.connect(g2); o2.start(t); o2.stop(t + 0.55);
  }
  return { accordionHit, shipBell };
}
