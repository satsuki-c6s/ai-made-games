// 部品倉庫 (soko) だけの音色 (072): 木琴の主の節・短い「ちゃ」の和音・時計の「ちかちか」。
// js/music.js から 400 行の決まりで分けた。
// makeSokoInstruments(ctx, mix, env, hz, noiseBuf) → { melodyNote, chordCha, clockTick }
export function makeSokoInstruments(ctx, mix, env, hz, noiseBuf) {
  // 主の節: 木琴。triangle は 0.16 秒で消え、始めの 0.01 秒に 4 倍の高さを少し。
  function melodyNote(t, m) {
    const f0 = hz(m);
    const g = ctx.createGain(); env(g, t, 0.004, 0.30, 0.16); g.connect(mix);
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f0;
    o.connect(g); o.start(t); o.stop(t + 0.2);
    const g2 = ctx.createGain(); env(g2, t, 0.002, 0.12, 0.01); g2.connect(mix);
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = f0 * 4;
    o2.connect(g2); o2.start(t); o2.stop(t + 0.03);
  }
  // 和音: 1・3 拍目の裏の短い「ちゃ」(雑音 highpass 6000・0.05 秒)。
  function chordCha(t, notes, mul) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = ctx.createGain();
    env(g, t, 0.002, 0.09 * mul, 0.05);
    src.connect(f); f.connect(g); g.connect(mix);
    src.start(t); src.stop(t + 0.07);
  }
  // 時計: 「ち・か・ち・か」(sine 1900 と 1500Hz を交互・0.03 秒・大きさ 0.03)。
  //   step は 8 分音符の間隔 (曲の速さに合わせる)。
  function clockTick(t, step) {
    for (let i = 0; i < 4; i++) {
      const t0 = t + i * step;
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.value = i % 2 === 0 ? 1900 : 1500;
      const g = ctx.createGain();
      env(g, t0, 0.002, 0.03, 0.03);
      o.connect(g); g.connect(mix);
      o.start(t0); o.stop(t0 + 0.05);
    }
  }
  return { melodyNote, chordCha, clockTick };
}