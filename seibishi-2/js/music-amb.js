// 部品倉庫と発電所の屋上の、まわりの音 (072): 曲とは別・小さく。
// M キーで一緒に止まる (曲の setMuted と同じ。js/portamb.js と同じ作り)。
// createStageAmbient(ctx, out) → { update(now, info), setMuted(b) }
//   info = { screen, stage } — その場所の遊びの画面の時だけ鳴らす。
// soko: 遠くのベルトの「ごとん」(sine 90Hz・0.08 秒・大きさ 0.03) を 5〜8 秒に 1 回、
//   空気の「ぷしゅう」(雑音 highpass 3000・0.3 秒・大きさ 0.015) を 10〜16 秒に 1 回。
// okujo: 風 (雑音 bandpass 500〜800 を 7 秒でゆっくり・大きさ 0.02)。
export function createStageAmbient(ctx, out) {
  const amb = ctx.createGain(); amb.gain.value = 0; amb.connect(out);

  // 風と「ぷしゅう」用の雑音 (2 秒 looping)。
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  // 風: bandpass の中心 650 を 500〜800 を 7 秒かけてゆっくり上下 (LFO)。
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 650;
  const lfo = ctx.createOscillator(); lfo.frequency.value = 1 / 7;
  const lg = ctx.createGain(); lg.gain.value = 150;
  lfo.connect(lg); lg.connect(bp.frequency);
  const windGain = ctx.createGain(); windGain.gain.value = 0;
  src.connect(bp); bp.connect(windGain); windGain.connect(amb);
  src.start(); lfo.start();

  let muted = false;
  let stage = null;          // 鳴らしている場所の id (null = 鳴らさない)
  let nextGoron = 0, nextPshu = 0;

  // 「ごとん」: sine 90Hz・0.08 秒・大きさ 0.03。
  function goron(t) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 90;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.03, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
    o.connect(g); g.connect(amb);
    o.start(t); o.stop(t + 0.1);
  }
  // 「ぷしゅう」: 雑音 highpass 3000・0.3 秒・大きさ 0.015。
  function pshu(t) {
    const s = ctx.createBufferSource(); s.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 3000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.015, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
    s.connect(f); f.connect(g); g.connect(amb);
    s.start(t); s.stop(t + 0.32);
  }

  function update(now, info) {
    const playing = !!info && info.screen === 'play';
    const want = playing && (info.stage === 'soko' || info.stage === 'okujo') ? info.stage : null;
    if (want !== stage) {
      stage = want;
      const t = ctx.currentTime;
      amb.gain.cancelScheduledValues(t);
      amb.gain.setValueAtTime(amb.gain.value, t);
      amb.gain.linearRampToValueAtTime(want ? 1 : 0, t + (want ? 1.2 : 0.4));
      // 風は okujo の時だけ。
      windGain.gain.cancelScheduledValues(t);
      windGain.gain.setValueAtTime(windGain.gain.value, t);
      windGain.gain.linearRampToValueAtTime(want === 'okujo' ? 0.02 : 0, t + 1.2);
      if (want === 'soko') {
        nextGoron = now + 5 + Math.random() * 3;
        nextPshu = now + 10 + Math.random() * 6;
      }
    }
    if (!stage || muted) return;
    if (stage === 'soko') {
      if (now >= nextGoron) { goron(now + 0.05); nextGoron = now + 5 + Math.random() * 3; }
      if (now >= nextPshu) { pshu(now + 0.05); nextPshu = now + 10 + Math.random() * 6; }
    }
  }

  // M キーで一緒に止まる (曲の setMuted と同じ)。
  function setMuted(b) {
    muted = b;
    const t = ctx.currentTime;
    amb.gain.cancelScheduledValues(t);
    amb.gain.setValueAtTime(amb.gain.value, t);
    amb.gain.linearRampToValueAtTime(muted || !stage ? 0 : 1, t + 0.06);
  }

  return { update, setMuted };
}