// 発電所の屋上の音 (067 → 069):
//   sfx 'fanwarn' = 「ひゅううう」 — 雑音 bandpass 400 → 1200Hz・1.2 秒・だんだん大きく。
//   sfx 'fan'     = 「ぶわあっ」 — 雑音 lowpass 1800・1.6 秒・始めが大きい + 低い音 (sine 70Hz)。
//   落下傘が開く「ぽんっ」 ( lifts(sim) が S.lifts を見て鳴らす。1 秒に 6 回まで)。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-soko.js と audio-tank.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createFanSfx({ audio }) → { on(s, S), tick(S, dt) } (078a の形)。
export function createFanSfx({ audio }) {
  let noiseBuf = null;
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
  // パン付きの出力 bus を 1 つ作る。
  function mkBus(ctx, out, dx, vol) {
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
  const seenChute = new WeakSet();   // 「ぽんっ」を鳴らした S.lifts の目印
  const chuteT = [];                // 「ぽんっ」を鳴らした時刻 (1 秒に 6 回まで)

  // S.sfx の 'fanwarn' と 'fan' を鳴らす (067)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'fanwarn') { warn(dx, dz); return true; }
    if (s.k === 'fan') { blow(dx, dz); return true; }
    return false;
  }

  // 069: S.lifts を見て、落下傘が開く刻み (t が 1.0 を越えた物) だけ「ぽんっ」。
  function tick(S, dt) {
    if (S.phase !== 'play' || S.lifts == null) return;
    const ls = S.lifts;
    const p = S.player;
    for (let i = 0; i < ls.length; i++) {
      const l = ls[i];
      if (l.t < 1 || seenChute.has(l)) continue;
      seenChute.add(l);
      chute(l.x - p.x, l.z - p.z);
    }
  }

  // おそれる音「ひゅううう」: 雑音の bandpass が 400 → 1200Hz へ上がり、
  // だんだん大きく (1.2 秒)。
  function warn(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.15 / (1 + dist * 0.08));
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.Q.value = 1.1;
      f.frequency.setValueAtTime(400, now);
      f.frequency.exponentialRampToValueAtTime(1200, now + 1.2);
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(0.08, now);
      eg.gain.exponentialRampToValueAtTime(1, now + 1.15);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      src.connect(f); f.connect(eg); eg.connect(g);
      src.start(now); src.stop(now + 1.3);
  }

  // ふき上がる音「ぶわあっ」: 雑音の lowpass 1800Hz、始めが大きくしずかになる
  // (1.6 秒) + 低い音 (sine 70Hz)。
  function blow(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.22 / (1 + dist * 0.08));
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 1800;
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(1, now);
      eg.gain.exponentialRampToValueAtTime(0.08, now + 1.4);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      src.connect(f); f.connect(eg); eg.connect(g);
      src.start(now); src.stop(now + 1.65);
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = 70;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.5, now);
      og.gain.exponentialRampToValueAtTime(0.02, now + 1.5);
      og.gain.exponentialRampToValueAtTime(0.001, now + 1.6);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 1.65);
  }

  // 落下傘が開く「ぽんっ」 (1 秒に 6 回まで)。
  function chute(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      while (chuteT.length > 0 && now - chuteT[0] > 1) chuteT.shift();
      if (chuteT.length >= 6) return;
      chuteT.push(now);
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.12 / (1 + dist * 0.10));
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(240, now);
      o.frequency.exponentialRampToValueAtTime(70, now + 0.1);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.9, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      o.connect(og); og.connect(g);
      o.start(now); o.stop(now + 0.16);
      // 開く時の很小的な「ぱち」。
      const src = ctx.createBufferSource();
      src.buffer = getNoise(ctx);
      const f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = 900;
      f.Q.value = 1;
      const eg = ctx.createGain();
      eg.gain.setValueAtTime(0.5, now);
      eg.gain.exponentialRampToValueAtTime(0.001, now + 0.05);
      src.connect(f); f.connect(eg); eg.connect(g);
      src.start(now); src.stop(now + 0.06);
    }

  return { on, tick };
}
