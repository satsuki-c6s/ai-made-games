// 雷スパナの音 (090b): 電気がとぶ時の「ぱちっ」。
// S.arcs2 (js/sim/fusions/kaminari.js が作る線の物) に、見た事のない物が
// 現れた時 1 回鳴らす。1 秒に 8 回まで・大きさ 0.03。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createKaminariSfx({ audio }) {
  // 見た事がない線を覚える所 (線は 0.15 秒で消える。WeakSet なら減り続けない)。
  let seen = new WeakSet();
  let winStart = -9;   // 「1 秒に 8 回まで」の窓の始め
  let winN = 0;        // 窓の中で鳴らした回数

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「ぱちっ」: 雑音 (highpass) の短い弾け + 高い square の小的な合いことば。
  // 大きさは 0.03 (文の表と同じ)。
  function pachi(ctx, out) {
    const now = ctx.currentTime;
    // 雑音 0.03 秒 (highpass 1800Hz。「ぱち」の弾け)。
    const len = Math.floor(ctx.sampleRate * 0.03);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 1800;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.03, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.03);
    src.connect(f); f.connect(g); g.connect(out);
    src.start(now); src.stop(now + 0.04);
    // square 1500Hz。「ぱちっ」の本体 (0.025 秒)。
    const o = ctx.createOscillator();
    o.type = 'square';
    o.frequency.value = 1500;
    const og = ctx.createGain();
    og.gain.setValueAtTime(0.03, now);
    og.gain.exponentialRampToValueAtTime(0.001, now + 0.025);
    o.connect(og); og.connect(out);
    o.start(now); o.stop(now + 0.03);
  }

  return {
    // S.sfx の 'hit' はほかの工具と同じ物だから、ここでは鳴らさない (false だけ返す)。
    on() { return false; },
    // 毎コマ: S.arcs2 に新しい線があれば鳴らす (1 秒に 8 回まで)。
    tick(S, dt) {
      const arcs = S.arcs2;
      if (arcs == null || arcs.length === 0) return;
      let n = 0;
      for (let i = 0; i < arcs.length; i++) {
        if (!seen.has(arcs[i])) { seen.add(arcs[i]); n++; }
      }
      if (n === 0) return;
      const r = ready();
      if (r == null) return;   // 音が出せ無い時はseen だけ覚えておく
      // 1 秒に 8 回まで。
      const now = r.ctx.currentTime;
      if (now - winStart >= 1) { winStart = now; winN = 0; }
      for (let i = 0; i < n && winN < 8; i++) { winN++; pachi(r.ctx, r.out); }
    },
    reset() {
      seen = new WeakSet();
      winStart = -9;
      winN = 0;
    },
  };
}
