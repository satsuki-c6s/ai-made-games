// 部品の雨の音 (083 → 084): 「かららんっ」と、大きい物の「どんっ」。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-tate.js と同じ流儀: ctx と out を audio からもらう)。
// かららん: triangle 700・950・1250Hz を 0.04 秒ずつ (1 秒に 6 回まで)・大きさ 0.05。
// どんっ: sine 90Hz・0.12 秒。大きい物は S.drops2 の big を x・z で見る
//   (着地の瞬間、その物はまだ S.drops2 に在る: t は 0 を越えたばかり)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createPartfallSfx({ audio }) → { on(s, S), reset() } (078a の形)。
export function createPartfallSfx({ audio }) {
  let last = -1;   // かららんを鳴らした時刻 (ctx.currentTime。1 秒に 6 回まで)
  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }
  // 大きい物か: S.drops2 の、同じ場所の big が t ≈ 0 の物。
  function isBig(S, s) {
    const ds = S.drops2;
    if (ds == null || s.x == null) return false;
    for (let i = 0; i < ds.length; i++) {
      const d = ds[i];
      if (d.big && d.t > -0.25 &&
          Math.abs(d.x - s.x) < 0.05 && Math.abs(d.z - s.z) < 0.05) return true;
    }
    return false;
  }
  // S.sfx の 'partfall' を鳴らす (083 → 084)。
  function on(s, S) {
    if (s.k !== 'partfall') return false;
    const r = ready();
    if (r == null) return true;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const big = isBig(S, s);
    const dx = s.x != null ? s.x - S.player.x : undefined;
    const dz = s.z != null ? s.z - S.player.z : undefined;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = ctx.createGain();
    g.gain.value = 0.05 / (1 + dist * 0.08);
    if (dx != null && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, dx / 14));
      g.connect(p);
      p.connect(out);
    } else {
      g.connect(out);
    }
    // かららん: triangle 700・950・1250Hz を 0.04 秒ずつ (1 秒に 6 回まで)。
    if (now - last >= 1 / 6) {
      last = now;
      const F = [700, 950, 1250];
      for (let i = 0; i < 3; i++) {
        const t0 = now + i * 0.04;
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.setValueAtTime(F[i], t0);
        const og = ctx.createGain();
        og.gain.setValueAtTime(1, t0);
        og.gain.exponentialRampToValueAtTime(0.001, t0 + 0.04);
        o.connect(og); og.connect(g);
        o.start(t0); o.stop(t0 + 0.05);
      }
    }
    // どんっ: 大きい物だけ。sine 90Hz・0.12 秒 (少し大きめ)。
    if (big) {
      const gd = ctx.createGain();
      gd.gain.value = 2.4 / (1 + dist * 0.08);
      if (dx != null && ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = Math.max(-1, Math.min(1, dx / 14));
        gd.connect(p);
        p.connect(out);
      } else {
        gd.connect(out);
      }
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(90, now);
      const og = ctx.createGain();
      og.gain.setValueAtTime(1, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      o.connect(og); og.connect(gd);
      o.start(now); o.stop(now + 0.13);
    }
    return true;
  }
  function reset() { last = -1; }
  return { on, reset };
}
