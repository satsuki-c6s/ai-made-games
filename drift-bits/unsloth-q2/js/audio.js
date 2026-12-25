// 風車谷ドリフト杯 - 音 (I17)。WebAudio でその場で合成する (外部の音源は使わない)。
//
// 構成: すべての音 → コンプレッサー → マスターゲージ (0.5) → 出力。
//   コンプレッサーでピークを揃え、マスターゲージ 1 本で全体の大きさを決める
//   (「音の大きさを揃える」の仕組み)。各音のピークは 0.1〜0.33 に収める。
//
// 音はすべてオリジナルの合成 (正弦/三角/ノイズの简单的なうねり)。
// 既存のゲームや曲のメロディ・効果音はまねない。
//
// AudioContext は最初のクリックか Enter (unlock) で作る (ブラウザの自動再生ポリシー)。
// node テストでは createAudio({ AudioContext: FakeCtx }) で差し込める。

const MASTER = 0.5;          // マスターゲージ (1 本だけ)
const COUNT_FREQ = [0, 392.0, 493.9, 587.3]; // 3・2・1 の音 (G4・B4・D5)

export function createAudio(opts = {}) {
  const AC = opts.AudioContext ||
    (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext)) ||
    null;

  let ctx = null;
  let comp = null, master = null;
  let noiseBuf = null;
  // 常時音 (エンジン・ドリフト)
  let engOsc = null, engSub = null, engFilter = null, engGain = null;
  let driftSrc = null, driftFilter = null, driftGain = null;

  function unlock() {
    if (!AC) return false;
    if (!ctx) {
      ctx = new AC();
      // 音の大きさを揃える土台: コンプレッサー → マスターゲージ
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.knee.value = 24;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.18;
      master = ctx.createGain();
      master.gain.value = MASTER;
      comp.connect(master);
      master.connect(ctx.destination);
      // 白ノイズ 1 秒 (ドリフトの擦れと各种の「すり」に使う)
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      buildEngine();
      buildDrift();
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }

  const ready = () => !!ctx;

  // --- エンジン (速さとアクセルで高さ・強さが変わる) ---
  function buildEngine() {
    engOsc = ctx.createOscillator(); engOsc.type = 'sawtooth';
    engSub = ctx.createOscillator(); engSub.type = 'square';
    engFilter = ctx.createBiquadFilter();
    engFilter.type = 'lowpass'; engFilter.frequency.value = 600; engFilter.Q.value = 0.9;
    engGain = ctx.createGain(); engGain.gain.value = 0;
    engOsc.connect(engFilter); engSub.connect(engFilter);
    engFilter.connect(engGain); engGain.connect(comp);
    engOsc.frequency.value = 46; engSub.frequency.value = 23;
    engOsc.start(); engSub.start();
  }

  function setEngine(speed, throttle = 0, active = true) {
    if (!ready()) return;
    const t = ctx.currentTime;
    const s = Math.min(32, Math.max(0, speed || 0));
    const f = 46 + s * 7.0; // 0 m/s で 46 Hz・30 m/s で 256 Hz
    engOsc.frequency.setTargetAtTime(f, t, 0.09);
    engSub.frequency.setTargetAtTime(f * 0.5, t, 0.09);
    engFilter.frequency.setTargetAtTime(480 + s * 55 + throttle * 320, t, 0.12);
    const vol = active
      ? 0.045 + 0.11 * Math.min(1, s / 24) + throttle * 0.035
      : 0;
    engGain.gain.setTargetAtTime(vol, t, 0.1);
  }

  // --- ドリフトの擦れ (ループのノイズを帯域で絞る) ---
  function buildDrift() {
    driftSrc = ctx.createBufferSource();
    driftSrc.buffer = noiseBuf; driftSrc.loop = true;
    driftFilter = ctx.createBiquadFilter();
    driftFilter.type = 'bandpass'; driftFilter.frequency.value = 700; driftFilter.Q.value = 1.1;
    driftGain = ctx.createGain(); driftGain.gain.value = 0;
    driftSrc.connect(driftFilter); driftFilter.connect(driftGain); driftGain.connect(comp);
    driftSrc.start();
  }

  function setDrift(level = 0) {
    if (!ready()) return;
    const l = Math.min(1, Math.max(0, level || 0));
    const t = ctx.currentTime;
    driftGain.gain.setTargetAtTime(0.16 * l, t, 0.06);
    driftFilter.frequency.setTargetAtTime(620 + l * 520, t, 0.1);
  }

  // --- 小道具 ---
  function tone(type, f0, f1, t0, dur, peak) {
    const o = ctx.createOscillator();
    o.type = type;
    const g = ctx.createGain();
    o.connect(g); g.connect(comp);
    o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  function noise(t0, dur, peak, filterType, f0, f1, q = 1) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    s.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    const g = ctx.createGain();
    s.connect(f); f.connect(g); g.connect(comp);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.start(t0, Math.random()); s.stop(t0 + dur + 0.05);
  }

  // --- カウント (3・2・1 と GO) ---
  function countTick(n) {
    if (!ready()) return;
    const f = COUNT_FREQ[Math.min(3, Math.max(1, n | 0))];
    const t = ctx.currentTime;
    tone('triangle', f, f, t, 0.16, 0.22);
    tone('sine', f * 2, f * 2, t, 0.1, 0.07);
  }
  function go() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('triangle', 784, 1174.7, t, 0.38, 0.26);
    noise(t, 0.3, 0.1, 'highpass', 900, 2600);
  }

  // --- 種の鞘を拾う (短い二音) ---
  function pickup() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('sine', 659.3, 659.3, t, 0.09, 0.16);
    tone('sine', 987.8, 987.8, t + 0.08, 0.12, 0.16);
    noise(t, 0.06, 0.05, 'highpass', 3000, 5000);
  }

  // --- 道具を使う (のぼせる音 + すりけす) ---
  function itemUse() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('triangle', 280, 860, t, 0.2, 0.19);
    noise(t + 0.02, 0.14, 0.08, 'bandpass', 1100, 2400, 1.4);
  }

  // --- 当たる (低いどしん + パチン) ---
  function hit() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('sine', 140, 46, t, 0.28, 0.3);
    noise(t, 0.16, 0.16, 'lowpass', 500, 180);
  }

  // --- 盾ではね返した (金属的な短いチリン。当たる音より高く軽く) ---
  function block() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('triangle', 1568, 1568, t, 0.07, 0.14);
    tone('sine', 2093, 2093, t + 0.04, 0.12, 0.12);
    noise(t, 0.05, 0.05, 'highpass', 4000, 7000);
  }

  // --- 水しぶき (川に落ちた時) ---
  function splash() {
    if (!ready()) return;
    const t = ctx.currentTime;
    noise(t, 0.55, 0.22, 'lowpass', 1900, 240, 0.7);
    noise(t + 0.04, 0.3, 0.1, 'bandpass', 900, 400, 1.2);
  }

  // --- 着地・落ちた時のどしん (volume で強さを変える) ---
  function thud(volume = 1) {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('sine', 110, 52, t, 0.2, 0.2 * volume);
    noise(t, 0.12, 0.1 * volume, 'lowpass', 420, 160);
  }

  // --- ドリフト加速 (はける音) ---
  function boost() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('sawtooth', 180, 560, t, 0.24, 0.15);
    noise(t, 0.3, 0.09, 'bandpass', 600, 2400, 1.6);
  }

  // --- 区切りをまたいだ (I11 深化): 很短い「ツッ」。
  // 1 周に 16 回鳴るので、他の音より小さく短く (刻みの確認だけ)。
  function cpTick() {
    if (!ready()) return;
    const t = ctx.currentTime;
    tone('sine', 1174.7, 1174.7, t, 0.05, 0.07);
    tone('sine', 2349.3, 2349.3, t, 0.03, 0.03);
  }

  // --- 最後の周の知らせ (三つのぼん) ---
  function lapFinal() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [523.3, 659.3, 784.0].forEach((f, i) => {
      tone('triangle', f, f, t + i * 0.14, 0.13, 0.2);
    });
  }

  // --- ゴール (四つのぼん + 紙吹雪のはじけ) ---
  function goal() {
    if (!ready()) return;
    const t = ctx.currentTime;
    [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
      tone('triangle', f, f, t + i * 0.13, 0.16, 0.21);
      tone('sine', f * 2, f * 2, t + i * 0.13, 0.08, 0.06);
    });
    for (let i = 0; i < 3; i++) {
      noise(t + 0.5 + i * 0.12, 0.08, 0.09, 'highpass', 2000, 4200);
    }
  }

  return {
    unlock, setEngine, setDrift,
    countTick, go, pickup, itemUse, hit, block, splash, thud, boost, cpTick, lapFinal, goal,
    get context() { return ctx; },
  };
}