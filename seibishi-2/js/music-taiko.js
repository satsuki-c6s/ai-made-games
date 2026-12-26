// 041: 大行進の小太鼓「タンタカタン」(072: js/music.js を 400 行の決まりで分けた)。
// タン = 低い丸い音、カ = 高い短い打つ音。曲の速さに合わせてこまごとに鳴らす。
// makeMarchTaiko(ctx, mix, env, noiseBuf) → { tan, ka }
export function makeMarchTaiko(ctx, mix, env, noiseBuf) {
  function taikoTan(t) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(160, t);
    o.frequency.exponentialRampToValueAtTime(62, t + 0.09);
    const g = ctx.createGain();
    env(g, t, 0.004, 0.20, 0.11);
    o.connect(g); g.connect(mix);
    o.start(t); o.stop(t + 0.14);
  }
  function taikoKa(t) {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1600;
    const g = ctx.createGain();
    env(g, t, 0.002, 0.10, 0.04);
    src.connect(f); f.connect(g); g.connect(mix);
    src.start(t); src.stop(t + 0.06);
  }
  return { tan: taikoTan, ka: taikoKa };
}