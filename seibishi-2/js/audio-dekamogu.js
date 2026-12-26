// でかモグの音 (081 → 082)。js/sounds/index.js が 1 行足すだけで鳴る。
// 音は 3 つ (js/soundframe.js の SFX と同じ名前)。
//   ごりごりごり … 頭から潜る 0.4 秒前 (sfx 'digwarn')。ノイズを 420 Hz の
//     バンドパスに通し、1.2 秒、18 回/秒のトレモロで、だんだん大きくなる。
//   どばーんっ … 飛び出す瞬間 (sfx 'digpop')。サイン波 110 → 50 Hz の 0.20 秒 +
//     ノイズ 0.12 秒。
//   ぴよぴよ … ひどいめまいの間 (dizzy)。サイン波 1400 ⇄ 1700 Hz を 0.10 秒ずつ
//     6 回、小さい音で。sim は st = 'dizzy' を立てるだけなので、tick で状態を見る。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-dekakoro.js と同じ流儀: ctx と out を audio からもらう)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createDekamoguSfx({ audio }) → { on(s, S), tick(sim), reset() } (078a の形)。
export function createDekamoguSfx({ audio }) {
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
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
  // 雑音のバッファ (dur 秒)。
  function noiseBuf(ctx, dur) {
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ごりごりごり: ノイズ・バンドパス 420 Hz・1.2 秒・トレモロ 18 回/秒・
  //   だんだん大きい (0.05 → 0.55)。
  function digwarn(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const g = mkBus(ctx, out, dx, 0.9);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf(ctx, 1.2);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 420;
    bp.Q.value = 3;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.05, now);
    ng.gain.linearRampToValueAtTime(0.55, now + 1.2);
    // トレモロ 18 回/秒 (サイン波を ng.gain に足す)。
    const lfo = ctx.createOscillator();
    lfo.type = 'sine';
    lfo.frequency.value = 18;
    const lg = ctx.createGain();
    lg.gain.value = 0.3;
    lfo.connect(lg);
    lg.connect(ng.gain);
    lfo.start(now);
    lfo.stop(now + 1.2);
    src.connect(bp); bp.connect(ng); ng.connect(g);
    src.start(now); src.stop(now + 1.2);
    void dz;
  }

  // どばーんっ: サイン波 110 → 50 Hz の 0.20 秒 + ノイズ 0.12 秒。
  function digpop(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const g = mkBus(ctx, out, dx, 0.9);
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(110, now);
    o.frequency.linearRampToValueAtTime(50, now + 0.20);
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.001, now);
    og.gain.linearRampToValueAtTime(0.5, now + 0.005);
    og.gain.linearRampToValueAtTime(0.001, now + 0.20);
    o.connect(og); og.connect(g);
    o.start(now); o.stop(now + 0.20);
    // 土はねる音 (ノイズ 0.12 秒、低い方)。
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf(ctx, 0.12);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.3, now + 0.004);
    ng.gain.linearRampToValueAtTime(0.001, now + 0.12);
    src.connect(lp); lp.connect(ng); ng.connect(g);
    src.start(now); src.stop(now + 0.12);
    void dz;
  }

  // ぴよぴよ: サイン波 1400 ⇄ 1700 Hz を 0.10 秒ずつ 6 回、小さい音で。
  function dizzy(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const g = mkBus(ctx, out, dx, 0.8);
    for (let i = 0; i < 6; i++) {
      const t = now + i * 0.10;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = i % 2 === 0 ? 1400 : 1700;
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.001, t);
      og.gain.linearRampToValueAtTime(0.05, t + 0.008);
      og.gain.linearRampToValueAtTime(0.001, t + 0.09);
      o.connect(og); og.connect(g);
      o.start(t); o.stop(t + 0.09);
    }
    void dz;
  }

  // S.sfx の 'digwarn'・'digpop' を鳴らす (081 → 082)。
  function on(s, S) {
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    if (s.k === 'digwarn') { digwarn(dx, dz); return true; }
    if (s.k === 'digpop') { digpop(dx, dz); return true; }
    return false;
  }

  // ひどいめまいの開始を watch する (sim は st = 'dizzy' を立てるだけ。
  // 082: 状態名を見て、鳴らした id を控える)。
  const seen = new Set();
  function tick(sim) {
    if (!sim || sim.phase !== 'play') return;
    const list = sim.enemies || [];
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.st !== 'dizzy' || seen.has(e.id)) continue;
      seen.add(e.id);
      dizzy(e.x - sim.player.x, e.z - sim.player.z);
    }
  }

  function reset() { seen.clear(); }

  return { on, tick, reset };
}

export default { createDekamoguSfx };
