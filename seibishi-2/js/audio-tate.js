// タテの音 (075 → 076): 盾が工具を受け止めた時の「かいん」(sfx 'guard')。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-box.js と同じ流儀: ctx と out を audio からもらう)。
// 076: triangle 1250Hz + square 1870Hz (小さく)・0.07 秒・1 秒に 5 回まで・大きさ 0.05。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
// createTateSfx({ audio }) → { on(s, S) } (078a の形)。
export function createTateSfx({ audio }) {
  const recent = [];   // 直近 1 秒の鳴らした時刻 (1 秒に 5 回まで)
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
  // S.sfx の 'guard' を鳴らす (075)。
  function on(s, S) {
    if (s.k !== 'guard') return false;
    guard(s.x != null ? s.x - S.player.x : undefined,
      s.z != null ? s.z - S.player.z : undefined);
    return true;
  }

  // 「かいん」: 盾を叩いた時の小さい金属音。0.07 秒。1 秒に 5 回まで。
  function guard(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      // 1 秒に 5 回まで (超えた分は鳴らさない)。
      while (recent.length > 0 && now - recent[0] > 1) recent.shift();
      if (recent.length >= 5) return;
      recent.push(now);
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.05 / (1 + dist * 0.08));
      // triangle 1250Hz (本体)。
      const o1 = ctx.createOscillator();
      o1.type = 'triangle';
      o1.frequency.setValueAtTime(1250, now);
      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(1, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.07);
      o1.connect(g1); g1.connect(g);
      o1.start(now); o1.stop(now + 0.08);
      // square 1870Hz (小さく。上面的なきしずく)。
      const o2 = ctx.createOscillator();
      o2.type = 'square';
      o2.frequency.setValueAtTime(1870, now);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.35, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
      o2.connect(g2); g2.connect(g);
      o2.start(now); o2.stop(now + 0.08);
    }

  return { on };
}
