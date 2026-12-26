// 大いかりの音 (043): くさりの「じゃらじゃら」(chain)・「ぶうん」(swing)・
// 「ガーン」(slam)。js/audio.js から分けた file (1 file 400 行の決まり)。
// WebAudio の合成だけ。ctx・雑音・道具は audio.js からそのまま受け取る。
// 注意: audio.js は (k, now, dx, dz) の 5 引数で呼ぶ (playMarch と同じ)。引数を足さないこと。
export function playIkari({ ctx, tone, noise, mkBus, takeVoice }, k, now, dx, dz) {
  if (k === 'chain') {
    // くさりの「じゃらじゃら」。金属の短い音を 10 回。
    if (!takeVoice('chain', 0.6)) return;
    const out = mkBus('chain', 0.6, dx, dz);
    for (let i = 0; i < 10; i++) {
      const t0 = now + i * 0.045 + (i % 3) * 0.008;
      tone('square', 880 + (i % 4) * 240, 460, t0, 0.05, 0.055, 3200, out);
      noise(t0, 0.03, 0.045, 'highpass', 2600, 0, out);
    }
  } else if (k === 'swing') {
    // 「ぶうん」。低い音が左右へ動く 1.2 秒。
    if (!takeVoice('swing', 1.3)) return;
    const out = mkBus('swing', 1.3, dx, dz);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(88, now);
    o.frequency.exponentialRampToValueAtTime(46, now + 1.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.5, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.2);
    o.connect(g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.setValueAtTime(-0.85, now);
      p.pan.linearRampToValueAtTime(0.85, now + 0.6);
      p.pan.linearRampToValueAtTime(-0.85, now + 1.2);
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    o.start(now);
    o.stop(now + 1.25);
  } else if (k === 'slam') {
    // 「ガーン」+ 低い音。
    if (!takeVoice('slam', 1.0)) return;
    const out = mkBus('slam', 1.0, dx, dz);
    noise(now, 0.12, 0.4, 'lowpass', 900, 120, out);
    tone('sine', 70, 26, now, 0.9, 0.55, 0, out);
    tone('square', 130, 60, now, 0.25, 0.12, 500, out);
  }
}