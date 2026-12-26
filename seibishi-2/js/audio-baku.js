// バクの音 (039): js/audio.js から分けた file (1 file 400 行の決まり)。
// WebAudio の合成だけ。
//   boom     …「ぽんっ」(軽い低音 160 → 60Hz・0.16 秒 + 短い雑音)。
//              続くほど半音ずつ高くなる (12 まで)。1 秒に 10 回まで
//   chainend … 連鎖の終わりに、明るい 3 つの音 (ソ・シ・ミ)
//   shuu     … fuse の始めの小さい「しゅーっ」(空気の漏れ。0.9 秒)
//   pyuru    … hot の後の「ぴゅるるる」(しぼむ風船。sine 900 → 300Hz を
//              細かくふるわせる。0.7 秒)
// api は audio.js の play の中から渡す ({ ctx, noiseBuf, tone, noise, mkBus, takeVoice })。
const boomTimes = [];   // 直近 1 秒のはじけた時刻 (039: ぽんっを高くする)

export function playBaku(api, k, now, dx, dz) {
  const ctx = api.ctx;
  if (k === 'boom') {
    while (boomTimes.length && boomTimes[0] < now - 1) boomTimes.shift();
    if (boomTimes.length >= 10) return;
    const step = Math.min(boomTimes.length, 12);
    boomTimes.push(now);
    if (!api.takeVoice('boom', 0.2)) return;
    const out = api.mkBus('boom', 0.2, dx, dz);
    const mul = Math.pow(2, step / 12);
    api.tone('sine', 160 * mul, 60 * mul, now, 0.16, 0.42, 0, out);
    api.noise(now, 0.05, 0.16, 'lowpass', 900, 200, out);
  } else if (k === 'chainend') {
    if (!api.takeVoice('chainend', 0.4)) return;
    const out = api.mkBus('chainend', 0.4, dx, dz);
    const notes = [783.99, 987.77, 1318.5];
    for (let i = 0; i < 3; i++) {
      api.tone('triangle', notes[i], notes[i], now + i * 0.06, 0.14, 0.12, 0, out);
      api.tone('sine', notes[i] * 2, notes[i] * 2, now + i * 0.06, 0.08, 0.04, 0, out);
    }
  } else if (k === 'shuu') {
    if (!api.takeVoice('shuu', 1.0)) return;
    const out = api.mkBus('shuu', 1.0, dx, dz);
    api.noise(now, 0.9, 0.05, 'bandpass', 900, 3200, out);
  } else if (k === 'pyuru') {
    if (!api.takeVoice('pyuru', 0.75)) return;
    const out = api.mkBus('pyuru', 0.75, dx, dz);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(900, now);
    o.frequency.exponentialRampToValueAtTime(300, now + 0.7);
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 22;
    const lg = ctx.createGain();
    lg.gain.value = 70;
    lfo.connect(lg); lg.connect(o.frequency);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.07, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    o.connect(g); g.connect(out);
    o.start(now); o.stop(now + 0.72);
    lfo.start(now); lfo.stop(now + 0.72);
  }
}