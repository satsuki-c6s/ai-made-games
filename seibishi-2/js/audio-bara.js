// バラの音 (055): 分かれる時の「ぽぽぽんっ」。
// js/audio.js (createAudio) はこの名前を知らない為、直接呼ぶ
// (music.js や portamb.js と同じ流儀: ctx と out を audio からもらう)。
// 形: サイン波 520・660・780 Hz を 0.05 秒おきに、1 音ずつ 0.07 秒。
// createBaraSfx({ audio }) → { on(s, S), tick(S, dt), reset() } (078a の形)。
// S.pops を見て、見た事のないバラの目印だけを鳴らす (覚えは WeakSet。078a)。
export function createBaraSfx({ audio }) {
  let seen = new WeakSet();   // 「ぽぽぽんっ」を鳴らしたバラの目印の覚え

  // バラは S.sfx の名前を持たない (popopon は状態の目印)。常に false。
  function on(s, S) { return false; }

  function tick(S, dt) {
    if (S.phase !== 'play' || S.pops == null) return;
    const ps = S.pops;
    for (let i = 0; i < ps.length; i++) {
      if (ps[i].kind === 'bara' && !seen.has(ps[i])) {
        seen.add(ps[i]);
        popopon();
      }
    }
  }

  function reset() {
    seen = new WeakSet();   // 古いバラの覚えを消す (WeakSet は clear が無い為)。
  }

  function popopon() {
    const ctx = audio.getContext();
    if (ctx == null) return;
    const out = audio.getOut();
    const now = ctx.currentTime;
    const F = [520, 660, 780];
    for (let i = 0; i < 3; i++) {
      const t0 = now + i * 0.05;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = F[i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.12, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07);
      o.connect(g);
      g.connect(out);
      o.start(t0);
      o.stop(t0 + 0.09);
    }
  }

  return { on, tick, reset };
}