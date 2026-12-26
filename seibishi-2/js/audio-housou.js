// 場内放送の音 (088a): 放送の始めの「ピンポンパンポーン」。
// sine 523・659・784・1047Hz を 0.22 秒ずつ、やわらかく。
// S.event が housou で phase 'on' になった刻みを tick が見て 1 回だけ鳴らす
// (js/sounds/index.js の表に 1 行足すだけで鳴る。js/soundframe.js はさわらない)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createHousouSfx({ audio }) {
  let seen = false;   // この回で鳴らしたか

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ピンポンパンポーン」: 4 つの音が 0.22 秒ずつ (やわらかく。大きさは小さい)。
  const NOTES = [523.25, 659.25, 783.99, 1046.5];
  function chime(ctx, out) {
    const now = ctx.currentTime;
    for (let i = 0; i < NOTES.length; i++) {
      const t0 = now + i * 0.22;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = NOTES[i];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.045, t0 + 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      o.connect(g); g.connect(out);
      o.start(t0); o.stop(t0 + 0.24);
    }
  }

  function tick(S, dt) {
    const ev = S.event;
    if (ev == null || ev.id !== 'housou') return;
    if (ev.phase !== 'on' || seen) return;
    seen = true;
    const r = ready();
    if (r != null) chime(r.ctx, r.out);
  }

  function reset() { seen = false; }

  return { tick, reset };
}
