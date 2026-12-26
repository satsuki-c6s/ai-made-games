// モグの音 (058 → 059): 地面から飛び出す時 (sfx 'popup') の「ぼこっ」と、
// ももり上がりの間 (0.8 秒) の低い「ごごご」。
// 「ぼこっ」= sine 180 → 90Hz (0.10 秒) + 雑音 lowpass 600 (0.12 秒)。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-rivet.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createPopupSfx({ audio }) → { on(s, S), tick(S, dt), reset() } (078a の形)。
// ももり上がりの覚 (moguSeen) はこの file の中 (078a)。
export function createPopupSfx({ audio }) {
  let noiseBuf = null;
  let moguSeen = new WeakSet();  // 059: ももり上がりのモグの目印の覚え
  function getNoise(ctx) {
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  // パン付きの出力 bus を 1 つ作る (遠ければうすく)。
  function bus(r, dx, dz, vol) {
    const { ctx, out } = r;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = ctx.createGain();
    g.gain.value = vol / (1 + dist * 0.10);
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
  // S.sfx の 'popup' を鳴らす (058)。
  function on(s, S) {
    if (s.k !== 'popup') return false;
    play(s.x != null ? s.x - S.player.x : undefined,
      s.z != null ? s.z - S.player.z : undefined);
    return true;
  }

  // 059: モグのももり上がり (st が rise になった刻み) に低い「ごごご」
  //   (とても小さく)。st が rise で無い刻みに覚えを消すので、次回の rise
  //   でもう一度鳴る。
  function tick(S, dt) {
    if (S.phase !== 'play') return;
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (e.kind !== 'mogu') continue;
      if (e.st === 'rise') {
        if (!moguSeen.has(e)) {
          moguSeen.add(e);
          rumble(e.x - S.player.x, e.z - S.player.z);
        }
      } else {
        moguSeen.delete(e);
      }
    }
  }

  function reset() {
    moguSeen = new WeakSet();  // 059: モグのももり上がりの覚えをリセット
  }

  // 「ぼこっ」: sine 180 → 90Hz・0.10 秒 + 雑音 lowpass 600・0.12 秒。
  function play(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx } = r;
      const now = ctx.currentTime;
      const g = bus(r, dx, dz, 0.17);
      // 「ぼこっ」の低い音 (sine 180 → 90Hz)。
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(180, now);
      o.frequency.exponentialRampToValueAtTime(90, now + 0.10);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.0001, now);
      g3.gain.linearRampToValueAtTime(0.7, now + 0.01);
      g3.gain.exponentialRampToValueAtTime(0.001, now + 0.10);
      o.connect(g3); g3.connect(g);
      o.start(now);
      o.stop(now + 0.12);
      // 土のはじけ (雑音 lowpass 600・0.12 秒)。
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 600;
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.linearRampToValueAtTime(0.5, now + 0.01);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      src.connect(f); f.connect(g2); g2.connect(g);
      src.start(now);
      src.stop(now + 0.14);
  }

  // ももり上がりの間 (0.8 秒) の低い「ごごご」(とても小さく)。
  // 65Hz の sine を 13Hz の LFO で上下させる (音のかたちはその場合成だけ)。
  function rumble(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx } = r;
      const now = ctx.currentTime;
      const g = bus(r, dx, dz, 0.05);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 65;
      const lfo = ctx.createOscillator();
      lfo.type = 'sine';
      lfo.frequency.value = 13;
      const lg = ctx.createGain();
      lg.gain.value = 0.03;
      lfo.connect(lg); lg.connect(g.gain);
      const g3 = ctx.createGain();
      g3.gain.setValueAtTime(0.0001, now);
      g3.gain.linearRampToValueAtTime(0.5, now + 0.05);
      g3.gain.setValueAtTime(0.5, now + 0.6);
      g3.gain.exponentialRampToValueAtTime(0.001, now + 0.8);
      o.connect(g3); g3.connect(g);
      o.start(now); o.stop(now + 0.82);
      lfo.start(now); lfo.stop(now + 0.82);
    }

  return { on, tick, reset };
}
