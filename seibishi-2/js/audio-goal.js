// 093a: 目標たっせいの札の音。小さい「てれれれーん」(5 音の上のアルペジオ)。
// js/sounds/index.js の表に 1 行足すだけで作られる (js/soundframe.js はさわらない)。
// 札は遊びの DOM なので、音のかたちは playGoalSfx を js/goaltoast.js が直接よぶ
// (S.sfx の目印ではない。かなった刻み)。音は WebAudio の合成だけ。
// 遊びの計算 (js/sim/)・絵・曲は触らない。
let _audio = null;

// js/sounds/index.js が毎回作り直す。audio の参照だけ覚えておく。
export function createGoalSfx({ audio }) {
  _audio = audio;
  return { reset() {} };
}

function ready() {
  if (_audio == null) return null;
  const ctx = _audio.getContext();
  if (ctx == null) return null;
  if (_audio.isMuted && _audio.isMuted()) return null;
  const out = _audio.getOut();
  return out == null ? null : { ctx, out };
}

// 「てれれれーん」: 高い 5 音 (ミ・ソ・ラ・ド・ミ) を短い三角波で上へ。
// 最後の音だけ少し長く残す (小さく。札は遊びの途中に出る為)。
const NOTES = [659.25, 783.99, 880.0, 1046.5, 1318.51];

export function playGoalSfx() {
  const r = ready();
  if (r == null) return;
  const { ctx, out } = r;
  const now = ctx.currentTime;
  for (let i = 0; i < NOTES.length; i++) {
    const last = i === NOTES.length - 1;
    const t0 = now + i * 0.07;
    const dur = last ? 0.3 : 0.09;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.setValueAtTime(NOTES[i], t0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(last ? 0.07 : 0.05, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g); g.connect(out);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }
}
