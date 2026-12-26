// 港の大波の音 (034): js/audio.js から分けた file。WebAudio の合成だけ。
//   wavewarn … カランカランと鳴る鐘 (高いラ 2 回・0.25 秒おき) と、低い「ごごご」が 2 秒かけて大きくなる
//   wave     … ざあっという水の音 (白い雑音を低い所だけ通して、1.6 秒で大きくなって小さくなる)
//   splash   … ドボン (低い音がすばやく下がる 0.12 秒 + 短い水の雑音)。落ちた数が多いほど少し大きく。1 秒に 8 回まで
// api は audio.js の play の中から渡す ({ ctx, noiseBuf, tone, noise, mkBus, takeVoice })。
const splashTimes = [];   // 直近 1 秒の splash の時刻 (1 秒に 8 回まで)

export function playSea(api, k, n, now, dx, dz) {
  const ctx = api.ctx;
  if (k === 'wavewarn') {
    if (!api.takeVoice('wavewarn', 2.2)) return;
    const out = api.mkBus('wavewarn', 2.2, dx, dz);
    // カランカラン: 高いラ (A6) の鐘 2 回 (倍音 1 本重ね)。0.25 秒おき。
    api.tone('triangle', 1760, 1760, now, 0.22, 0.13, 0, out);
    api.tone('triangle', 3520, 3520, now, 0.13, 0.04, 0, out);
    api.tone('triangle', 1760, 1760, now + 0.25, 0.22, 0.13, 0, out);
    api.tone('triangle', 3520, 3520, now + 0.25, 0.13, 0.04, 0, out);
    // 低い「ごごご」: のこぎり波 52 → 70Hz を 2 秒かけて大きく (低域だけ通す)。
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(52, now);
    o.frequency.linearRampToValueAtTime(70, now + 1.9);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.20, now + 1.7);
    g.gain.exponentialRampToValueAtTime(0.001, now + 2.1);
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 200;
    o.connect(f); f.connect(g); g.connect(out);
    o.start(now); o.stop(now + 2.15);
  } else if (k === 'wave') {
    // ざあっ: 白い雑音を低域のフィルターへ。1.6 秒で大きくなって小さくなる。
    if (!api.takeVoice('wave', 1.7)) return;
    const out = api.mkBus('wave', 1.7, dx, dz);
    const src = ctx.createBufferSource();
    src.buffer = api.noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(260, now);
    f.frequency.exponentialRampToValueAtTime(1500, now + 0.55);
    f.frequency.exponentialRampToValueAtTime(220, now + 1.6);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.30, now + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 1.65);
  } else if (k === 'splash') {
    // ドボン: 1 秒に 8 回まで。落ちた数 (n) がが多いほど少し大きい。
    while (splashTimes.length && splashTimes[0] < now - 1) splashTimes.shift();
    if (splashTimes.length >= 8) return;
    splashTimes.push(now);
    if (!api.takeVoice('splash', 0.45)) return;
    const out = api.mkBus('splash', 0.45, dx, dz);
    const v = 0.55 + 0.45 * Math.min(1, (n || 1) / 8);
    api.tone('sine', 160, 38, now, 0.12, 0.42 * v, 0, out);
    api.noise(now + 0.01, 0.24, 0.15 * v, 'bandpass', 1700, 480, out);
  }
}