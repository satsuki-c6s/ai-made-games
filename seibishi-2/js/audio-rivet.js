// びょうの音 (056 → 057): ビスが飛ばすリベット。
// 'rivet' = 「ぷっ」(sine 240 → 420Hz・0.07 秒)。
// 'clink' = 「カチン」(square 1900Hz・0.03 秒 + sine 2600Hz・余韻 0.10 秒・小さく)。
// inhale = ねらい始めの息をすう「すうっ」(雑音 highpass 2500・0.5 秒・とても小さく)。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-bara.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createRivetSfx({ audio }) → { on(s, S), tick(S, dt), reset() } (078a の形)。
// ビスがねらい始めた時 (st が aim になった刻み) の「すうっ」の覚え
// (aimSeen)はこの file の中 (078a)。
export function createRivetSfx({ audio }) {
  let noiseBuf = null;
  let aimSeen = new WeakSet();   // 057: ねらい始めたビスの目印の覚え
  function getNoise(ctx) {
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  // パン付きの出力 bus を 1 つ作る (無ければ null)。
  function mkBus(ctx, out, dx, vol, now) {
    const g = ctx.createGain();
    g.gain.value = vol;
    if (dx != null && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, dx / 14));
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    return g;
  }
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  // S.sfx の 'rivet' と 'clink' を鳴らす (056)。
  function on(s, S) {
    if (s.k !== 'rivet' && s.k !== 'clink') return false;
    play(s.k,
      s.x != null ? s.x - S.player.x : undefined,
      s.z != null ? s.z - S.player.z : undefined);
    return true;
  }

  // 057: ビスがねらい始めた時 (st が aim になった刻み) に「すうっ」。
  //   st が aim で無い刻みに覚えを消すので、次回の aimでもう一度鳴る。
  function tick(S, dt) {
    if (S.phase !== 'play') return;
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.kind !== 'bis') continue;
      if (e.st === 'aim') {
        if (!aimSeen.has(e)) {
          aimSeen.add(e);
          inhale(e.x - S.player.x, e.z - S.player.z);
        }
      } else {
        aimSeen.delete(e);
      }
    }
  }

  function reset() {
    aimSeen = new WeakSet();   // 057: ビスのねらい始めの覚えをリセット
  }

  function play(k, dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = (k === 'rivet' ? 0.13 : 0.10) / (1 + dist * 0.10);
      const g = mkBus(ctx, out, dx, 1, now);
      if (k === 'rivet') {
        // 「ぷっ": sine 240 → 420Hz の 0.07 秒。
        const o = ctx.createOscillator();
        o.type = 'sine';
        o.frequency.setValueAtTime(240, now);
        o.frequency.exponentialRampToValueAtTime(420, now + 0.07);
        g.gain.setValueAtTime(vol, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
        o.connect(g);
        o.start(now);
        o.stop(now + 0.1);
      } else {
        // 「カチン": square 1900Hz・0.03 秒 + sine 2600Hz・余韻 0.10 秒・小さく。
        const o1 = ctx.createOscillator();
        o1.type = 'square';
        o1.frequency.value = 1900;
        const g1 = ctx.createGain();
        g1.gain.setValueAtTime(vol * 0.5, now);
        g1.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
        o1.connect(g1);
        g1.connect(g);
        o1.start(now);
        o1.stop(now + 0.04);
        const o2 = ctx.createOscillator();
        o2.type = 'sine';
        o2.frequency.value = 2600;
        const g2 = ctx.createGain();
        g2.gain.setValueAtTime(0.0001, now);
        g2.gain.linearRampToValueAtTime(vol * 0.35, now + 0.005);
        g2.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
        o2.connect(g2);
        g2.connect(g);
        o2.start(now);
        o2.stop(now + 0.12);
      }
  }

  // ねらい始めの「すうっ」(雑音 highpass 2500・0.5 秒・とても小さく)。
  function inhale(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const vol = 0.028 / (1 + dist * 0.10);
      const g = mkBus(ctx, out, dx, 1, now);
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'highpass';
      f.frequency.value = 2500;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + 0.12);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      src.connect(f);
      f.connect(g);
      src.start(now);
      src.stop(now + 0.55);
    }

  return { on, tick, reset };
}