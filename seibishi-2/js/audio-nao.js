// ナオの音 (077 → 078): 修理のつなぐ時の「ぴろりん」と、直った時の高い「ぴん」。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (audio-tate.js と同じ流儀: ctx と out を audio からもらう)。
//   link … 「ぴろりん」: sine 880 → 1320Hz・0.12 秒・大きさ 0.03・1 秒に 4 回まで。
//   pin  … 「ぴん」: 直った時 (つないでいる敵の体力が最大になった刻み) に、
//            いつもの音に足す高い 1 音 (sine 1975 → 2637Hz・0.18 秒・大きさ 0.035)。
//   healTick(sim) … 毎コマの tick から呼ぶ (直った時の目印だけを見る)。
// dx・dz は主人公からのずれ (左右のパンと、遠ければうすく)。
export function createNaoSfx({ audio }) {
  const recent = [];   // 直近 1 秒の鳴らした時刻 (1 秒に 4 回まで)
  const seen = new Map();   // つないでいる敵の id → 前に見た体力 (直った時の目印)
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
  // 高い「ぴん」1 音 (直った時。いつもの音に足す)。
  function pin(dx, dz) {
    const r = ready();
    if (r == null) return;
    const { ctx, out } = r;
    const now = ctx.currentTime;
    const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
    const g = mkBus(ctx, out, dx, 0.035 / (1 + dist * 0.08));
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(1975, now);
    o.frequency.exponentialRampToValueAtTime(2637, now + 0.12);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(1, now);
    g1.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    o.connect(g1); g1.connect(g);
    o.start(now); o.stop(now + 0.2);
  }
  // S.sfx の 'link' を鳴らす (077)。
  function on(s, S) {
    if (s.k !== 'link') return false;
    link(s.x != null ? s.x - S.player.x : undefined,
      s.z != null ? s.z - S.player.z : undefined);
    return true;
  }

  // 「ぴろりん」: つなぐ時の小さい、高い方の転がる音。0.12 秒。1 秒に 4 回まで。
  function link(dx, dz) {
      const r = ready();
      if (r == null) return;
      const { ctx, out } = r;
      const now = ctx.currentTime;
      // 1 秒に 4 回まで (超えた分は鳴らさない)。
      while (recent.length > 0 && now - recent[0] > 1) recent.shift();
      if (recent.length >= 4) return;
      recent.push(now);
      const dist = dx != null && dz != null ? Math.hypot(dx, dz) : 0;
      const g = mkBus(ctx, out, dx, 0.03 / (1 + dist * 0.08));
      // sine 880 → 1320Hz (本体。明るく上がる)。
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(880, now);
      o.frequency.exponentialRampToValueAtTime(1320, now + 0.1);
      const g1 = ctx.createGain();
      g1.gain.setValueAtTime(1, now);
      g1.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      o.connect(g1); g1.connect(g);
      o.start(now); o.stop(now + 0.14);
  }

  // 直った時の目印 (毎コマ tick から呼ぶ)。
  // つないでいる敵の体力が、この刻みで最大に達したら高い「ぴん」を 1 つ。
  function healTick(sim) {
      if (sim == null || sim.phase !== 'play') { seen.clear(); return; }
      const es = sim.enemies;
      let n = 0;
      for (let i = 0; i < es.length && n < 8; i++) {
        const e = es[i];
        if (e.kind !== 'nao' || !e.link) continue;
        let t = null;
        for (let j = 0; j < es.length; j++) if (es[j].id === e.link) { t = es[j]; break; }
        if (t == null || t.hp <= 0) continue;
        n++;
        const prev = seen.get(t.id);
        seen.set(t.id, t.hp);
        if (prev != null && prev < t.max && t.hp >= t.max) {
          pin(t.x - sim.player.x, t.z - sim.player.z);
        }
      }
      // 見覚えを片づける (長い回の為。絵と音だけ、無害に)。
      if (seen.size > 32) seen.clear();
    }

  // 078: ナオが直した時の高い「ぴん」の目印 (毎コマ tick から)。
  //   phase が play の時だけ呼ぶ (従来どおり)。
  function tick(S, dt) {
    if (S.phase !== 'play') return;
    healTick(S);
  }

  return { on, tick };
}
