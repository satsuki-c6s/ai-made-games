// 041: 大行進の音 (js/audio-march.js): 笛と足音。js/audio.js から分けた file
//   (1 file 400 行の決まり)。WebAudio の合成だけ。外の file は使わない。
// 'march' … 笛「ピッ、ピッ、ピッピッピッ」。1,900 Hz の丸い音 (sine) + 小さなふるえ
//   (26 Hz の LFO)。1.2 秒で 1 回り、行進の間にくり返す (main.js が鳴らす間隔を決める)。
//   mkBus の距離減衰で、遠くなると小さくなる。
// 'step' … 足音「ザッ」。低い短い雑音 1 つ (0.24 秒ごとの目印を 1 回に 1 つだけ鳴らす)。
export function playMarch(t, k, now, dx, dz) {
  const { ctx, tone, noise, mkBus, takeVoice } = t;
  if (k === 'march') {
    if (!takeVoice('march', 1.2)) return;
    const out = mkBus('march', 1.2, dx, dz);
    // 「ピッ、ピッ、ピッピッピッ」の 5 拍 (最後の拍だけ少し長く)。
    const beats = [0, 0.25, 0.55, 0.68, 0.81];
    for (let i = 0; i < beats.length; i++) {
      const t0 = now + beats[i];
      const dur = i === beats.length - 1 ? 0.22 : 0.09;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 1900;
      // 小さなふるえ (26 Hz・±22 Hz くらい)。
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 26;
      const lg = ctx.createGain();
      lg.gain.value = 22;
      lfo.connect(lg);
      lg.connect(o.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.085, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      o.connect(g);
      g.connect(out);
      o.start(t0); o.stop(t0 + dur + 0.03);
      lfo.start(t0); lfo.stop(t0 + dur + 0.03);
    }
  } else if (k === 'step') {
    if (!takeVoice('step', 0.1)) return;
    const out = mkBus('step', 0.1, dx, dz);
    // 「ザッ」: 低い短い雑音 + 低い玉の重さ 1 つ。
    noise(now, 0.06, 0.09, 'lowpass', 260, 70, out);
    tone('sine', 90, 55, now, 0.05, 0.05, 0, out);
  }
}