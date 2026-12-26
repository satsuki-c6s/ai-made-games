// 空の工事隊の音 (089b → 090c): 長い鉄骨が落ちるときの「どっすーん」(sfx 'bigbeam')。
// js/sounds/index.js の表に 1 行足すだけで鳴る (js/soundframe.js はさわらない)。
//   090c: 「どっすーん」= 低い sine 70Hz (0.25 秒) + 金属の板 (ノイズと高い鉄の鳴り)。
//   WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
export function createBigbeamSfx({ audio }) {
  let noiseBuf = null;   // 金属の板用のノイズ (1 回だけ作って使い回す)

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 「どっすーん」: sine 70Hz が 0.25 秒でしずむ + 金属の板 (帯ノイズ + 高い鉄の鳴り)。
  function dossun(ctx, out) {
    const now = ctx.currentTime;
    // 低い「どっすーん」(sine 70Hz・0.25 秒)。
    const o = ctx.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(70, now);
    o.frequency.exponentialRampToValueAtTime(52, now + 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.16, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
    o.connect(g); g.connect(out);
    o.start(now); o.stop(now + 0.3);

    // 金属の板: 短いノイズが帯域を抜けてさめる (板の「からん」)。
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.3), ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(2400, now);
    bp.Q.value = 1.1;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.0001, now);
    ng.gain.exponentialRampToValueAtTime(0.07, now + 0.015);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
    n.connect(bp); bp.connect(ng); ng.connect(out);
    n.start(now); n.stop(now + 0.25);

    // 鉄の鳴り: 高い 2 音が短く残る (板が鳴った後のすそ)。
    for (const [f, v] of [[1240, 0.03], [1870, 0.02]]) {
      const o2 = ctx.createOscillator();
      o2.type = 'sine';
      o2.frequency.setValueAtTime(f, now);
      const g2 = ctx.createGain();
      g2.gain.setValueAtTime(0.0001, now);
      g2.gain.exponentialRampToValueAtTime(v, now + 0.01);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      o2.connect(g2); g2.connect(out);
      o2.start(now); o2.stop(now + 0.3);
    }
  }

  function on(s, S) {
    if (s.k === 'bigbeam') {
      const r = ready();
      if (r != null) dossun(r.ctx, r.out);
      return true;
    }
    return false;
  }

  return { on };
}