// ねじの竜巻の「ひゅるるる」(090a): 竜巻が出るときの音 (sfx 'twister')。
//   雑音 bandpass 600 → 1500Hz・3 秒・大きさ 0.05。
// js/sounds/index.js の表で createTwisterSfx の代わりこの file が 'twister' を拾う。
//   「ひゅるるる」のあと、もとの「ビューッ」(js/audio-twister.js) も鳴らす。
// WebAudio の合成だけ (js/audio-*.js と同じ流儀: ctx と out を audio からもらう)。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
import { createTwisterSfx } from './audio-twister.js';   // 089: 「ビューッ」

export function createTwistringSfx({ audio }) {
  const whoosh = createTwisterSfx({ audio });
  let noiseBuf = null;

  function ready() {
    const ctx = audio.getContext();
    if (ctx == null) return null;
    if (audio.isMuted && audio.isMuted()) return null;
    const out = audio.getOut();
    return out == null ? null : { ctx, out };
  }

  // 1 秒の雑音 (最初に作ったら使い回す。js/audio-tank.js と同じ流儀)。
  function noise(ctx) {
    if (noiseBuf == null) {
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  // 「ひゅるるる」: 雑音 bandpass 600 → 1500Hz・3 秒・大きさ 0.05。
  function whorl(ctx, out) {
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noise(ctx);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(600, now);
    bp.frequency.linearRampToValueAtTime(1500, now + 3);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.05, now + 0.2);   // 大きさは 0.05
    g.gain.setValueAtTime(0.05, now + 2.3);
    g.gain.exponentialRampToValueAtTime(0.001, now + 3);
    src.connect(bp); bp.connect(g); g.connect(out);
    src.start(now); src.stop(now + 3.05);
  }

  function on(s, S) {
    if (s.k === 'twister') {
      const r = ready();
      if (r != null) {
        whorl(r.ctx, r.out);      // 「ひゅるるる」
        whoosh.on(s, S);          // もとの「ビューッ」(089)
      }
      return true;
    }
    return false;
  }

  return { on };
}