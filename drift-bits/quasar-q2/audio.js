// audio.js - 風車谷ドリフト杯: WebAudio の音の全部入り (I17)
//
// 全部その場で合成する (オシレータ + ノイズ)。外部の音・ファイルは使わない。
// 既存の曲や効果音に似せない: 周波数や包絡は freely な設計 (このゲームだけの形)。
//
// 音の当てる場所:
//  - エンジン: 速さで高さと強さが変わる (常時・プレイ中)
//  - ドリフトの擦れ: 滑っている間・段で高さが変わる
//  - 加速: 上昇する sweeps + 風の音
//  - 道具を拾う: 短い 2 音のチャイム
//  - 道具を使う:  pop + 抜ける音 (道具ごとに基の周波数が違う)
//  - 当たる: 低いどっすり + ノイズ
//  - カウント: 3・2・1 と GO のブープ
//  - 最後の周: 2 音の知らせ
//  - ゴール: 上行的なアルペジオ + 薄い残響
//  - 落ちた時 (おまけ): 下がる音 + 土のどす
//
// 音の大きさは master (0.55) + コンプレッサで揃える。エンジン・ドリフトは
// 常時音なので控えめ、一発の音は 0.1〜0.25 の範囲に収める。
//
// node テストから読めるように: AudioContext が無い環境では ensure() が false を
// 返し、他のメソッドは全部何もしない (投げない)。純粋関数は export してある。

const AC = (typeof AudioContext !== 'undefined') ? AudioContext
  : (typeof webkitAudioContext !== 'undefined') ? webkitAudioContext
  : null;

// ---- 純粋関数 (node のテストからそのまま読める) ----

// エンジンの基本周波数 (Hz): アイドル 46 → 最高速 184
export function engineFreq(ratio) {
  const r = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return 46 + 138 * r;
}

// エンジンの音量 (master 前): アイドル 0.035 → 最高速 0.11
export function engineGain(ratio) {
  const r = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
  return 0.035 + 0.075 * r;
}

// カウントのブープの周波数 (3・2・1 で上がる)
export function countFreq(n) {
  const f = { 3: 330, 2: 392, 1: 494 };
  return f[n] !== undefined ? f[n] : 440;
}

// ゴールのアルペジオ (上へ上がる 4 音・C5 E5 G5 C6)
export const GOAL_NOTES = [523.25, 659.25, 783.99, 1046.5];

// 横位置からのパン (dx: プレイヤーとの x 差・m)。±0.8 で収める。
export function panFor(dx, maxDist = 25) {
  if (!Number.isFinite(dx) || !Number.isFinite(maxDist) || maxDist <= 0) return 0;
  return Math.max(-0.8, Math.min(0.8, (dx / maxDist) * 0.8));
}

// 距離からの音量 (遠いほど小さい・0.12〜1)
export function volFor(dist, maxDist = 25) {
  if (!Number.isFinite(dist) || !Number.isFinite(maxDist) || maxDist <= 0) return 0.25;
  return Math.max(0.12, Math.min(1, 1 - (dist / maxDist) * 0.85));
}

// 道具の名前から使う時の基の周波数 (道具ごとに違う音に)
export function useBaseFreq(name) {
  if (typeof name !== 'string' || name.length === 0) return 320;
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) % 997;
  return 280 + (h % 6) * 45; // 280..505 Hz
}

// ---- 本体 ----

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.engine = null; // { osc, osc2, filt, gain, nGain, nFilter }
    this.drift = null;  // { filt, gain }
  }

  // 最初のクリックか Enter で呼ぶ (ユーザーの操作の中だけで context を作る)
  ensure() {
    if (!AC) return false;
    if (!this.ctx) {
      try {
        this.ctx = new AC();
      } catch (e) {
        return false;
      }
      this._build();
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  _build() {
    const ctx = this.ctx;
    // 全体: master → コンプレッサ → 出力 (音の大きさを揃える)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.2;
    this.master = ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(comp);
    comp.connect(ctx.destination);

    // ノイズ用の 1 秒のバッファ (ドリフト・風・土・チャイムの土台)
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    // エンジン: のこぎりのような 2  osc + 風のノイズ。速さで全部動く。
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.value = engineFreq(0);
    const osc2 = ctx.createOscillator();
    osc2.type = 'square';
    osc2.frequency.value = engineFreq(0) * 1.503; // 完全 5 度 rather than 8 度 (乾いた響き)
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.value = 280;
    filt.Q.value = 1.2;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const osc2g = ctx.createGain();
    osc2g.gain.value = 0.35;
    osc.connect(filt);
    osc2.connect(osc2g);
    osc2g.connect(filt);
    filt.connect(gain);
    gain.connect(this.master);
    osc.start();
    osc2.start();

    const nFilter = ctx.createBiquadFilter();
    nFilter.type = 'bandpass';
    nFilter.frequency.value = 500;
    nFilter.Q.value = 0.8;
    const nGain = ctx.createGain();
    nGain.gain.value = 0;
    const nSrc = ctx.createBufferSource();
    nSrc.buffer = buf;
    nSrc.loop = true;
    nSrc.connect(nFilter);
    nFilter.connect(nGain);
    nGain.connect(this.master);
    nSrc.start();

    this.engine = { osc, osc2, filt, gain, nGain, nFilter };

    // ドリフトの擦れ: bandpass のノイズ (段で周波数が上がる)
    const dFilt = ctx.createBiquadFilter();
    dFilt.type = 'bandpass';
    dFilt.frequency.value = 750;
    dFilt.Q.value = 5;
    const dGain = ctx.createGain();
    dGain.gain.value = 0;
    const dSrc = ctx.createBufferSource();
    dSrc.buffer = buf;
    dSrc.loop = true;
    dSrc.connect(dFilt);
    dFilt.connect(dGain);
    dGain.connect(this.master);
    dSrc.start();
    this.drift = { filt: dFilt, gain: dGain };
  }

  // ---- 常時の音 (毎フレーム) ----

  // エンジン: ratio = speed / (maxSpeed*1.15)・active が false なら止める
  setEngine(ratio, active) {
    if (!this.ctx || !this.engine) return;
    const r = Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0));
    const t = this.ctx.currentTime;
    const f = engineFreq(r);
    this.engine.osc.frequency.setTargetAtTime(f, t, 0.06);
    this.engine.osc2.frequency.setTargetAtTime(f * 1.503, t, 0.06);
    this.engine.filt.frequency.setTargetAtTime(280 + 1500 * r, t, 0.08);
    this.engine.gain.gain.setTargetAtTime(active ? engineGain(r) : 0, t, 0.1);
    this.engine.nGain.gain.setTargetAtTime(active ? 0.008 + 0.03 * r : 0, t, 0.12);
    this.engine.nFilter.frequency.setTargetAtTime(420 + 900 * r, t, 0.1);
  }

  // ドリフトの擦れ: on/off と段 (0..2)
  setDrift(on, stage) {
    if (!this.ctx || !this.drift) return;
    const s = Math.min(2, Math.max(0, Number.isFinite(stage) ? stage : 0));
    const t = this.ctx.currentTime;
    this.drift.filt.frequency.setTargetAtTime(750 + s * 350, t, 0.08);
    this.drift.gain.gain.setTargetAtTime(on ? 0.05 + 0.02 * s : 0, t, 0.06);
  }

  // ドリフトの段が上がった (I04 2 周目): 短い上昇の blip (段で基の周波数が上がる)
  stageUp(stage = 0) {
    if (!this.ctx) return;
    const s = Math.min(2, Math.max(0, stage | 0));
    const t = this.ctx.currentTime;
    const out = this._out(0);
    const f0 = 520 + s * 170;
    this._osc('triangle', f0, t, 0.07, 0.1, f0 * 1.5, out);
    this._noise(t, 0.05, 'highpass', 3000, 5200, 0.035, 1, out);
  }

  // ---- 一発の音 ----

  // 出力先: パンのある master への道 (位置のない音は pan=0)
  _out(pan) {
    const g = this.ctx.createGain();
    if (pan && this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      g.connect(p);
      p.connect(this.master);
    } else {
      g.connect(this.master);
    }
    return g;
  }

  // 短いオシレータ (包絡: 速い立ち上がり → 指数decay)
  _osc(type, freq, t0, dur, vol, slideTo, dest) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(Math.max(20, freq), t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g);
    g.connect(dest || this.master);
    o.start(t0);
    o.stop(t0 + dur + 0.05);
  }

  // ノイズの断片 (filter を掃引できる)
  _noise(t0, dur, type, f0, f1, vol, q, dest) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.frequency.setValueAtTime(Math.max(20, f0), t0);
    if (f1) filt.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    filt.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t0 + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt);
    filt.connect(g);
    g.connect(dest || this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  // 加速 (段で強さと基の周波数が違う): 上昇する sweeps + 風の音 + 低いどす
  boost(stage = 0, pan = 0, vol = 1) {
    if (!this.ctx) return;
    const s = Math.min(2, Math.max(0, stage | 0));
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    this._osc('sawtooth', 180 + s * 40, t, 0.4, g(0.16), 720 + s * 160, out);
    this._osc('sine', 90, t, 0.12, g(0.18), 60, out);
    this._noise(t, 0.45, 'bandpass', 400, 2400, g(0.12), 1.4, out);
  }

  // 道具を拾う: 上がる 2 音のチャイム + 薄いsparkle
  pickup(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    this._osc('triangle', 660, t, 0.09, g(0.14));
    this._osc('triangle', 880, t + 0.07, 0.1, g(0.14));
    this._noise(t, 0.06, 'highpass', 3000, 5000, g(0.05), 1, out);
  }

  // 抽選が決まった時: 短い上向きの tick 2 つ (道具の枠の演出・I06 の 2 周目)
  decide(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    this._osc('triangle', 1040, t, 0.05, g(0.1), null, out);
    this._osc('triangle', 1560, t + 0.055, 0.07, g(0.1), null, out);
    this._noise(t, 0.04, 'highpass', 4000, 6000, g(0.03), 1, out);
  }

  // 道具を使う: pop + 抜ける音 (道具ごとに基の周波数が違う)
  useItem(name, pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    const base = useBaseFreq(name);
    this._osc('sine', base, t, 0.12, g(0.16), base * 0.6, out);
    this._noise(t, 0.08, 'lowpass', 1200, 500, g(0.1), 1, out);
  }

  // 当たる: 低いどっすり + 土のノイズ
  collide(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    this._osc('sine', 110, t, 0.14, g(0.22), 55, out);
    this._noise(t, 0.1, 'lowpass', 900, 300, g(0.14), 1, out);
  }

  // カウント: 3・2・1 のブープ (上がる)
  count(n) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._osc('triangle', countFreq(n), t, 0.12, 0.2);
  }

  // GO: 2 音で開いた合図
  go() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._osc('triangle', 660, t, 0.3, 0.22);
    this._osc('triangle', 990, t + 0.02, 0.3, 0.12);
  }

  // 最後の周の知らせ: 2 音のmotif (離して)
  finalLap() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this._osc('triangle', 587.33, t, 0.14, 0.2);
    this._osc('triangle', 880, t + 0.16, 0.2, 0.2);
  }

  // ゴール: 上へ上がるアルペジオ + 薄い和音の残響 + 紙の sparkle
  goal(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    GOAL_NOTES.forEach((f, i) => {
      this._osc('triangle', f, t + i * 0.12, 0.16, g(0.18));
    });
    // 薄い和音の pad (上へ抜けていく)
    this._osc('sine', 261.63, t, 0.9, g(0.05));
    this._osc('sine', 329.63, t, 0.9, g(0.04));
    this._osc('sine', 392.0, t, 0.9, g(0.03));
    this._noise(t + 0.1, 0.6, 'highpass', 4000, 6000, g(0.04), 1, out);
  }

  // 落ちた時 (おまけ): 下がる音 + 土のどす
  fall(pan = 0, vol = 1) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const out = this._out(pan);
    const g = (v) => v * vol;
    this._osc('sine', 300, t, 0.5, g(0.12), 80, out);
    this._noise(t + 0.35, 0.2, 'lowpass', 700, 200, g(0.12), 1, out);
  }
}