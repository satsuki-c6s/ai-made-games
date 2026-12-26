// 勝ち・負けの付け音 (018 → 045 で js/music.js から分けた。400 行の決まり)。
// makeEndSounds(ctx, mix, env, hz) → { fanfare, loseNotes }
//   env(g, t, a, peak, dur) と hz(midi) は js/music.js の物を使う。
export function makeEndSounds(ctx, mix, env, hz) {
  // 勝ちのファンファーレ: G のメジャーを 1 オクターブ (1.6 秒)。
  function fanfare(t) {
    const notes = [67, 71, 74, 79];
    for (let i = 0; i < notes.length; i++) {
      const dur = i === notes.length - 1 ? 0.7 : 0.4;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3200;
      const g = ctx.createGain(); env(g, t + i * 0.3, 0.008, 0.16, dur);
      f.connect(g); g.connect(mix);
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz(notes[i]);
      o.connect(f); o.start(t + i * 0.3); o.stop(t + i * 0.3 + dur + 0.05);
    }
  }
  // 負けの 4 つの下がる音 (1.2 秒)。
  function loseNotes(t) {
    const notes = [67, 62, 59, 55];
    for (let i = 0; i < notes.length; i++) {
      const dur = i === notes.length - 1 ? 0.5 : 0.35;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1200;
      const g = ctx.createGain(); env(g, t + i * 0.25, 0.01, 0.14, dur);
      f.connect(g); g.connect(mix);
      const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz(notes[i]);
      o.connect(f); o.start(t + i * 0.25); o.stop(t + i * 0.25 + dur + 0.05);
    }
  }
  return { fanfare, loseNotes };
}
