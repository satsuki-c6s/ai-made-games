// audio.js — 風車谷ドリフト杯 の音 (回 18・WebAudio 合成)
//
// 音はすべて OscillatorNode とノイズバッファからその場で合成する
// (外部の音源・ファイルは使わない。既存の曲や効果音のまねもしない)。
//
// 大きさは揃える方針:
//   - マスターゲイン 0.85 + ダイヤナミックコンプレッサー (閾 -20dB・比 3.5)
//     で、短い音程の音もエンジンループも同じ「面の大きさ」に寄せる。
//   - 各音のゲインは下の定数表 (LEVELS) で管理する。ピークはどれもしっかり
//     0.3 を超えない (火花の粒より音が目立つ程でもなく、聞き取りやすい程度)。
//
// 使い方:
//   const audio = createAudio();
//   最初のクリックか Enter で audio.unlock();  (ART「最初のクリックか Enter で音を始める」)
//   毎フレーム audio.engine(speed01, throttle, active);
//   出来事ごとに audio.count / go / boost / pickup / useItem / bump /
//   itemHit / blocked / finalLap / goal / driftStart / driftSet / driftStop。
//
// window や AudioContext が無い環境 (node のテストなど) では全部無音の
// 何もしない関数になり、例外は出ない。

// 各音のピークゲイン (大きさの揃え方 here)。値は compressor の前。
const LEVELS = {
  engineIdle: 0.05, // エンジン: アイドル
  engineMax: 0.175, // エンジン: 最高速 + スロットル
  windMax: 0.055,   // 風の音 (速さの二乗で増える)
  drift: 0.095,     // ドリフトの擦れ (段ごとに +0.02)
  boost: 0.22,      // 加速の風切り
  pickup: 0.18,     // 鞘を拾う
  use: 0.16,        // 道具を使う
  bump: 0.26,       // 当たる (強さ 0..1 にかける)
  blocked: 0.12,    // 盾ではね返す
  count: 0.17,      // カウントの音
  go: 0.16,         // はじめの合図
  finalLap: 0.17,   // 最後の周
  goal: 0.15,       // ゴール
};

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);

export function createAudio() {
  let ctx = null;
  let enabled = true;
  let master = null;
  let noiseBuf = null;
  let eng = null; // エンジンループ { o1, o2, lp, gain, wind, bp, wg }
  let drift = null; // ドリフトの擦れループ { src, bp, gain }

  // --- 下請け: 白ノイズ 2 秒 (ループ用) ---
  function makeNoiseBuffer() {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // --- 一度だけ組み立てる (最初のクリック/Enter のとき) ---
  function ensure() {
    if (ctx || !enabled) return ctx;
    try {
      if (typeof window === 'undefined') { enabled = false; return null; }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) { enabled = false; return null; }
      ctx = new AC();
      // 大きさを揃える: コンプレッサー → マスターゲイン → 出力
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.knee.value = 8;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.16;
      master = ctx.createGain();
      master.gain.value = 0.85;
      master.connect(comp);
      comp.connect(ctx.destination);
      noiseBuf = makeNoiseBuffer();
      buildEngine();
      buildDrift();
    } catch (e) {
      enabled = false;
      ctx = null;
    }
    return ctx;
  }

  // --- エンジン: のこぎりのような二重の音 + 速さでの風の音 ---
  // (速さが上がると高さと強さが上がる。速さ 0 で小さいアイドル音)
  function buildEngine() {
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth';
    const o2 = ctx.createOscillator(); o2.type = 'square';
    const g1 = ctx.createGain(); g1.gain.value = 0.5;
    const g2 = ctx.createGain(); g2.gain.value = 0.32;
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
    lp.frequency.value = 280; lp.Q.value = 0.8;
    const gain = ctx.createGain(); gain.gain.value = 0;
    o1.connect(g1); g1.connect(lp);
    o2.connect(g2); g2.connect(lp);
    lp.connect(gain); gain.connect(master);
    // 風 (ノイズをバンドパスで抜いて速さの二乗で増やす)
    const wind = ctx.createBufferSource(); wind.buffer = noiseBuf; wind.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 520; bp.Q.value = 0.6;
    const wg = ctx.createGain(); wg.gain.value = 0;
    wind.connect(bp); bp.connect(wg); wg.connect(master);
    o1.start(); o2.start(); wind.start();
    eng = { o1, o2, lp, gain, wind, bp, wg };
  }

  // --- ドリフトの擦れ: 帯域を絞ったノイズ (段が上がると細く高くなる) ---
  function buildDrift() {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
    bp.frequency.value = 700; bp.Q.value = 1.7;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(bp); bp.connect(gain); gain.connect(master);
    src.start();
    drift = { src, bp, gain };
  }

  // --- 一時的な音の道具 ---
  // 短い音 (オシレータ)。f0 → f1 へ周波数を変える (f1 無しなら一定)。
  function tone({ type = 'sine', f0 = 440, f1 = 0, t0 = 0, dur = 0.2, gain = 0.15 }) {
    const t = ctx.currentTime + t0;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 > 0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.015, dur * 0.2));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.06);
  }

  // ノイズの断片 (風切り・土の音・キラキラ)。フィルタの中心を f0 → f1 へ動かす。
  function noiseBurst({ t0 = 0, dur = 0.3, gain = 0.15, type = 'bandpass', f0 = 800, f1 = 0, q = 1 }) {
    const t = ctx.currentTime + t0;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(10, f0), t);
    if (f1 > 0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), t + Math.min(0.02, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(t); src.stop(t + dur + 0.06);
  }

  const api = {
    // 最初のクリックか Enter で一度だけ呼ぶ (ART の決まり)
    unlock() {
      const c = ensure();
      if (c && c.state === 'suspended' && c.resume) {
        try { c.resume().catch(() => {}); } catch (e) { /* 無視 */ }
      }
    },

    // エンジン (毎フレーム)。speed01: 0..1 (最高速比)・throttle: 0..1・active: 鳴らすか
    engine(speed01, throttle = 0, active = true) {
      if (!ctx || !eng) return;
      const t = ctx.currentTime;
      const s = clamp01(speed01);
      const th = clamp01(throttle);
      const f = 44 + 155 * s + 9 * th; // 速さで高さが上がる
      eng.o1.frequency.setTargetAtTime(f, t, 0.06);
      eng.o2.frequency.setTargetAtTime(f * 0.5 + 1.5, t, 0.06);
      eng.lp.frequency.setTargetAtTime(260 + 1600 * s, t, 0.08);
      const lvl = active ? LEVELS.engineIdle + (LEVELS.engineMax - LEVELS.engineIdle) * s + 0.02 * th : 0;
      eng.gain.gain.setTargetAtTime(lvl, t, 0.09);
      eng.bp.frequency.setTargetAtTime(500 + 1100 * s, t, 0.1);
      eng.wg.gain.setTargetAtTime(active ? LEVELS.windMax * s * s : 0, t, 0.12);
    },

    // ドリフトの擦れ (滑り始め / 段の変化 / 終わり)
    driftStart(tier = 0) {
      if (!ctx || !drift) return;
      const t = ctx.currentTime;
      drift.gain.gain.cancelScheduledValues(t);
      drift.gain.gain.setTargetAtTime(LEVELS.drift + 0.02 * clamp01(tier), t, 0.03);
      api.driftSet(tier);
    },
    driftSet(tier = 0) {
      if (!ctx || !drift) return;
      const tr = clamp01(tier);
      drift.bp.frequency.setTargetAtTime(650 + 260 * tr, ctx.currentTime, 0.08);
      drift.gain.gain.setTargetAtTime(LEVELS.drift + 0.02 * tr, ctx.currentTime, 0.08);
    },
    driftStop() {
      if (!ctx || !drift) return;
      drift.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.07);
    },

    // カウント 3・2・1 (一段ずつ高い、木のたたンという細い音)
    count(n) {
      if (!ctx) return;
      const f = n >= 3 ? 330 : n === 2 ? 392 : 494;
      tone({ type: 'triangle', f0: f, dur: 0.13, gain: LEVELS.count });
      noiseBurst({ dur: 0.04, gain: 0.05, type: 'highpass', f0: 2500 }); // 打点の細い音
    },
    // はじめの合図 (二つの音が開いて上がる)
    go() {
      if (!ctx) return;
      tone({ type: 'triangle', f0: 659, dur: 0.4, gain: LEVELS.go });
      tone({ type: 'triangle', f0: 988, t0: 0.02, dur: 0.42, gain: LEVELS.go * 0.8 });
      noiseBurst({ dur: 0.3, gain: 0.05, type: 'highpass', f0: 3200 });
    },

    // 加速 (後ろへ抜ける風の音 + 低い立ち上がり)
    boost() {
      if (!ctx) return;
      noiseBurst({ dur: 0.5, gain: LEVELS.boost, type: 'bandpass', f0: 350, f1: 2600, q: 1.1 });
      tone({ type: 'sine', f0: 160, f1: 540, dur: 0.4, gain: 0.12 });
    },

    // 種の鞘を拾う (二つの高い音 + 小さな打点)
    pickup() {
      if (!ctx) return;
      tone({ type: 'triangle', f0: 740, dur: 0.09, gain: LEVELS.pickup });
      tone({ type: 'triangle', f0: 1108, t0: 0.07, dur: 0.16, gain: LEVELS.pickup });
      noiseBurst({ dur: 0.05, gain: 0.06, type: 'highpass', f0: 3000 });
    },

    // 道具を使う (道具ごとに低い基音を変える + 風のような puff)
    useItem(id) {
      if (!ctx) return;
      const base = { sail: 523, tornado: 349, fluff: 659, shield: 440, hay: 294, gust: 587 }[id] || 440;
      noiseBurst({ dur: 0.24, gain: 0.12, type: 'lowpass', f0: 900, f1: 300 });
      tone({ type: 'triangle', f0: base, dur: 0.28, gain: LEVELS.use });
      tone({ type: 'triangle', f0: base * 1.5, t0: 0.09, dur: 0.22, gain: LEVELS.use * 0.65 });
    },

    // 当たる (低いどすん + 土の音)。strength: 0..1
    bump(strength = 0.7) {
      if (!ctx) return;
      const s = clamp01(strength);
      tone({ type: 'sine', f0: 140, f1: 48, dur: 0.22, gain: LEVELS.bump * s });
      noiseBurst({ dur: 0.12, gain: LEVELS.bump * 0.75 * s, type: 'lowpass', f0: 300 });
    },

    // 道具が当たった (つむじ・綿毛・干し草・突風)。当たるより細い音
    itemHit() {
      if (!ctx) return;
      tone({ type: 'sine', f0: 190, f1: 70, dur: 0.18, gain: 0.16 });
      noiseBurst({ dur: 0.16, gain: 0.1, type: 'bandpass', f0: 900, f1: 400, q: 0.8 });
    },

    // 盾ではね返した (金属がチリンと鳴る二重音)
    blocked() {
      if (!ctx) return;
      tone({ type: 'sine', f0: 1245, dur: 0.16, gain: LEVELS.blocked });
      tone({ type: 'sine', f0: 1660, t0: 0.02, dur: 0.24, gain: LEVELS.blocked * 0.6 });
    },

    // 最後の周 (二音が駆け上がる + 小さなキラキラ)
    finalLap() {
      if (!ctx) return;
      tone({ type: 'triangle', f0: 494, dur: 0.14, gain: LEVELS.finalLap });
      tone({ type: 'triangle', f0: 740, t0: 0.16, dur: 0.3, gain: LEVELS.finalLap });
      noiseBurst({ dur: 0.5, gain: 0.045, type: 'highpass', f0: 3400 });
    },

    // ゴール (五声の駆け上がり + 開いた和音 + 紙吹雪のキラキラ)
    goal() {
      if (!ctx) return;
      const seq = [587, 740, 880, 1174];
      seq.forEach((f, i) => tone({ type: 'triangle', f0: f, t0: i * 0.13, dur: 0.3, gain: LEVELS.goal }));
      tone({ type: 'triangle', f0: 1174, t0: 0.55, dur: 0.7, gain: LEVELS.goal * 0.8 });
      tone({ type: 'sine', f0: 1760, t0: 0.57, dur: 0.65, gain: LEVELS.goal * 0.4 });
      noiseBurst({ dur: 0.8, gain: 0.05, type: 'highpass', f0: 4200 });
    },

    // レースのやり直し: 擦れを止めてエンジンもアイドルへ
    beginRace() {
      api.driftStop();
      if (ctx && eng) eng.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
    },
  };

  return api;
}