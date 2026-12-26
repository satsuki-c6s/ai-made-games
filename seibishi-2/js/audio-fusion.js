// 090: 金の合体札の音 (js/audio-fusion.js)。
// 金の札が出た時「きらきらりーん」: sine 1047・1319・1568・2093Hz を 0.09 秒ずつ。
// 選んだ時は、いつもの音 («ぴっ») の後に「がっしゃん・ぴかーん」:
//   がっしゃん = 金属の打ち当たる音 (雑音 + 低いドスン)、
//   ぴかーん = 高い sine が上へすべる音 (0.18 秒後)。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createFusionSfx({ audio }) {
  let lastChoices = null;   // 前に見た S.choices (参照で比べる。新しい表の時だけ鳴らす)
  const seen = {};          // 「がっしゃん」を鳴らした合体の id

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「きらきらりーん」: sine 4 音 (1047・1319・1568・2093Hz) を 0.09 秒ずつ。
  function sparkle(ctx, out) {
    const now = ctx.currentTime;
    const F = [1047, 1319, 1568, 2093];
    for (let i = 0; i < 4; i++) {
      const t0 = now + i * 0.09;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(F[i], t0);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, t0);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.12);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + 0.14);
    }
  }

  // 「がっしゃん」: 金属の打ち当たる音 (雑音 0.22 秒 + 低いドスン)。
  function crash(ctx, out) {
    const now = ctx.currentTime;
    const len = Math.floor(ctx.sampleRate * 0.22);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 2400;
    f.Q.value = 1.2;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.22, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.24);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, now);
    o.frequency.exponentialRampToValueAtTime(55, now + 0.2);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.2, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.22);
  }

  // 「ぴかーん」: 高い sine (2093 → 3136Hz) が上へすべる + 高いきらきら 2 音。
  function ping(ctx, out, t0) {
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(2093, t0);
    o.frequency.exponentialRampToValueAtTime(3136, t0 + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.1, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.3);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + 0.32);
    for (let i = 0; i < 2; i++) {
      const t1 = t0 + 0.05 + i * 0.08;
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(2637 + i * 527, t1);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.06, t1);
      g2.gain.exponentialRampToValueAtTime(0.001, t1 + 0.1);
      o2.connect(g2); g2.connect(out);
      o2.start(t1); o2.stop(t1 + 0.12);
    }
  }

  function tick(S, dt) {
    if (S == null) return;
    // 金の札が出た時: S.choices が新しい表で、中に { fusion: … } がある刻み。
    const ch = S.choices;
    if (ch !== lastChoices) {
      lastChoices = ch;
      if (ch != null) {
        for (let i = 0; i < ch.length; i++) {
          const c = ch[i];
          if (c != null && typeof c === 'object' && c.fusion) {
            const r = ready();
            if (r) sparkle(r.ctx, r.out);
            break;
          }
        }
      }
    }
    // 選んだ時: S.fusions に見た事の無い id が出た刻み (いつもの «ぴっ» の後)。
    const f = S.fusions;
    if (f != null) {
      for (const id in f) {
        if (!f[id] || seen[id]) continue;
        seen[id] = true;
        const r = ready();
        if (r == null) continue;
        crash(r.ctx, r.out);
        ping(r.ctx, r.out, r.ctx.currentTime + 0.18);
      }
    }
  }

  function reset() {
    lastChoices = null;
    for (const id in seen) delete seen[id];
  }

  return { tick, reset };
}
