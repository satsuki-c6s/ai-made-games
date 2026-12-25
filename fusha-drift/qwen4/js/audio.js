// 風車谷ドリフト杯 — 音 (第 19 回・WebAudio)
// すべてその場で合成する音 (外部の音源・ファイルは使わない)。既存の曲や効果音に
// 似せないため、周波数と包絡は自由に選んだオリジナルの組み合わせ。
//
// 構成:
//   常時音 2 本 (エンジン + ドリフトの擦れ) は unlock() 後に生成して常時接続し、
//   毎フレーム update() でゲージと周波数をなめらかに動かす。
//   一時的な音 (カウント・道具・当たる・ゴールなど) はその場で作ってすぐ捨てる。
//
// 音量の揃え:
//   出力は masterGain → コンプレッサー → destination の 1 本にまとめ、
//   各音は同じ包絡の形 (短い attack + 指数 decay) と決まったピーク値を持つ。
//   エンジンはいちばん静かに (0.02〜0.09)、一時的な音は 0.12〜0.26 の間に収める。
//
// 守り:
//   AudioContext は最初のクリック/Enter (unlock) まで作らない (autoplay 政策の
//   警告を出さないため)。すべての外から呼ぶメソッドは try/catch で包み、
//   音でゲームが止まったり console エラーが出たりしないようにする。

export function createAudio() {
  let ctx = null;        // AudioContext (unlock まで null)
  let master = null;     // マスターゲージ
  let comp = null;       // コンプレッサー (音量を揃える)
  let engine = null;     // エンジン { o1, o2, filt, gain }
  let scrape = null;     // ドリフトの擦れ { src, filt, gain }
  let noiseBuf = null;   // 白ノイズのバッファ (擦れ・風・_click 用)
  let enabled = false;   // unlock に成功したか
  let lastUpdate = 0;

  // ---- 支度 ----
  function makeNoise() {
    const len = Math.floor(ctx.sampleRate * 1.5);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  function unlock() {
    try {
      if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ctx = new AC();
        comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -22;
        comp.knee.value = 18;
        comp.ratio.value = 5;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;
        master = ctx.createGain();
        master.gain.value = 0.5; // マスターは控えめに (点検の環境でも割れない)
        master.connect(comp);
        comp.connect(ctx.destination);
        noiseBuf = makeNoise();
        buildEngine();
        buildScrape();
      }
      if (ctx.state === 'suspended') ctx.resume();
      enabled = true;
    } catch (e) { enabled = false; }
  }

  // ---- エンジン: 速さで高さと強さが変わる ----
  // 低いノコギリ 1 + 1 オクターブ下の四角 1 を低域通過して出す。周波数は
  // 42 Hz + 速さ × 3.4 (最高速 ~35 m/s で ~160 Hz)。ごわつきは速さで開く。
  function buildEngine() {
    const o1 = ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 42;
    const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 21;
    const g2 = ctx.createGain(); g2.gain.value = 0.5;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass';
    filt.frequency.value = 240; filt.Q.value = 1.1;
    const gain = ctx.createGain(); gain.gain.value = 0;
    // ゆらぎ (引擎の鼓動): 9 Hz の小さな振幅変調
    const lfo = ctx.createOscillator(); lfo.type = 'sine'; lfo.frequency.value = 9;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0;
    o1.connect(filt); o2.connect(g2); g2.connect(filt);
    filt.connect(gain); gain.connect(master);
    lfo.connect(lfoG); lfoG.connect(gain.gain);
    o1.start(); o2.start(); lfo.start();
    engine = { o1, o2, filt, gain, lfoG };
  }

  // ---- ドリフトの擦れ: タイヤが滑る乾いた音 ----
  // 白ノイズを狭い帯域通過 (中心 820 Hz・Q 7) に通し、滑っている間だけゲージを上げる。
  // 帯域の中心は滑りの強さ (速さ) で少し動く。
  function buildScrape() {
    const src = ctx.createBufferSource(); src.buffer = noiseBuf; src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = 'bandpass';
    filt.frequency.value = 820; filt.Q.value = 7;
    const gain = ctx.createGain(); gain.gain.value = 0;
    src.connect(filt); filt.connect(gain); gain.connect(master);
    src.start();
    scrape = { filt, gain };
  }

  // ---- 一時的な音の道具 ----
  // tone: 1 音 (周波数 f0→f1・波形 type・長さ dur・ピーク v・遅れ at)
  function tone(type, f0, f1, dur, v, at = 0) {
    const t0 = ctx.currentTime + at;
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.012);        // 短い attack
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);     // 指数 decay
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  // noiseBurst: 風や.click 用のノイズ (低域/高域で色を変える)
  function noiseBurst(dur, v, filterType, f0, f1, at = 0) {
    const t0 = ctx.currentTime + at;
    const src = ctx.createBufferSource(); src.buffer = noiseBuf;
    src.loop = true;
    const filt = ctx.createBiquadFilter(); filt.type = filterType;
    filt.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    filt.Q.value = 1.0;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(v, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filt); filt.connect(g); g.connect(master);
    src.start(t0); src.stop(t0 + dur + 0.03);
  }

  // ---- 毎フレームの更新 (エンジンと擦れ) ----
  // s = { active, speed (m/s), throttle (0/1), drifting, boost }
  function update(s) {
    if (!enabled) return;
    try {
      const now = ctx.currentTime;
      if (now === lastUpdate) return;
      lastUpdate = now;
      const sp = Math.max(0, s.speed || 0);
      const k = 0.08; // なめらかさ (秒見かけ)
      if (s.active) {
        // エンジン: 速さとアクセルで高さと強さ。加速は少し背の高い声になる
        const f = 42 + sp * 3.4 + (s.throttle ? 6 : 0);
        engine.o1.frequency.setTargetAtTime(f, now, k);
        engine.o2.frequency.setTargetAtTime(f * 0.5, now, k);
        engine.filt.frequency.setTargetAtTime(240 + sp * 26 + (s.throttle ? 160 : 0), now, k);
        const vol = 0.02 + Math.min(1, sp / 30) * 0.05 + (s.throttle ? 0.02 : 0)
          + (s.boost ? 0.02 : 0);
        engine.gain.gain.setTargetAtTime(vol, now, k);
        engine.lfoG.gain.setTargetAtTime(vol * 0.3, now, k);
      } else {
        engine.gain.gain.setTargetAtTime(0, now, 0.15);
        engine.lfoG.gain.setTargetAtTime(0, now, 0.15);
      }
      // 擦れ: ドリフト中だけ。速いほど強く、帯域も少し上がる
      if (s.active && s.drifting) {
        scrape.gain.gain.setTargetAtTime(0.05 + Math.min(1, sp / 27) * 0.06, now, 0.05);
        scrape.filt.frequency.setTargetAtTime(760 + sp * 9, now, 0.1);
      } else {
        scrape.gain.gain.setTargetAtTime(0, now, 0.09);
      }
    } catch (e) { /* 音でゲームは止めない */ }
  }

  // ---- 一時的な音 ----
  // カウント 3・2・1 (同じ低い拍子) と GO! (高い長い音)
  function count(n) {
    if (!enabled) return;
    try {
      tone('square', 392, 392, 0.13, 0.13);
      tone('sine', 196, 196, 0.13, 0.09); // 低い裏声で厚みを足す
    } catch (e) { /* noop */ }
  }
  function go() {
    if (!enabled) return;
    try {
      tone('square', 784, 784, 0.34, 0.16);
      tone('sine', 1176, 1176, 0.34, 0.10);
      noiseBurst(0.25, 0.06, 'highpass', 2400, 4200); // 走り出す風
    } catch (e) { /* noop */ }
  }

  // 始まりの加速 (第 25 回): 明るい上昇の風 + 低い推送 (ドリフト解放より明るい)
  function launch() {
    if (!enabled) return;
    try {
      noiseBurst(0.45, 0.15, 'lowpass', 600, 3600);
      tone('sine', 220, 520, 0.35, 0.11);
      tone('triangle', 660, 880, 0.2, 0.07, 0.05);
    } catch (e) { /* noop */ }
  }

  // 空回り (第 25 回): エンジンが吹け上がって滑る — 低い唸りが 2 回 + 滑る音
  function spinout() {
    if (!enabled) return;
    try {
      tone('sawtooth', 120, 260, 0.3, 0.08);  // 吹け上がる
      tone('sawtooth', 260, 90, 0.25, 0.07, 0.3); // 落ちて止まる
      noiseBurst(0.3, 0.09, 'bandpass', 900, 400, 0.05); // 車輪が滑る音
    } catch (e) { /* noop */ }
  }

  // 種の鞘を拾う: 短い上昇の 2 音 (乾いた木の実、というより風鈴の粒)
  function pickup() {
    if (!enabled) return;
    try {
      tone('sine', 740, 740, 0.09, 0.15);
      tone('sine', 1108, 1108, 0.12, 0.13, 0.08);
    } catch (e) { /* noop */ }
  }

  // 道具を使う: やわらかい下降 + 抜ける風 (道具ごとの差は見た目で見せる)
  function use() {
    if (!enabled) return;
    try {
      tone('triangle', 520, 262, 0.2, 0.14);
      noiseBurst(0.22, 0.07, 'bandpass', 1400, 500);
    } catch (e) { /* noop */ }
  }

  // ドリフトを離した加速: 風が抜けるような上昇の Noise + 低い推送
  function boost() {
    if (!enabled) return;
    try {
      noiseBurst(0.5, 0.16, 'lowpass', 500, 3200);
      tone('sine', 180, 420, 0.4, 0.11);
    } catch (e) { /* noop */ }
  }

  // 当たる: 鈍い低音と小さな_click (道具に当たった・カートが触れた)
  function hit() {
    if (!enabled) return;
    try {
      tone('sine', 150, 58, 0.24, 0.22);
      noiseBurst(0.07, 0.10, 'lowpass', 900, 300);
    } catch (e) { /* noop */ }
  }

  // 最後の周: 3 音の上昇 (短い合図)
  function finalLap() {
    if (!enabled) return;
    try {
      tone('triangle', 523, 523, 0.12, 0.13);
      tone('triangle', 659, 659, 0.12, 0.13, 0.13);
      tone('triangle', 784, 784, 0.2, 0.14, 0.26);
    } catch (e) { /* noop */ }
  }

  // ゴール: 4 音のアルペジオ + 紙吹雪のきらめき (高い Noise)
  function finish() {
    if (!enabled) return;
    try {
      tone('triangle', 523, 523, 0.14, 0.15);
      tone('triangle', 659, 659, 0.14, 0.15, 0.14);
      tone('triangle', 784, 784, 0.14, 0.15, 0.28);
      tone('triangle', 1046, 1046, 0.4, 0.16, 0.42);
      tone('sine', 261, 261, 0.6, 0.08, 0.42); // 低い支え
      noiseBurst(0.7, 0.05, 'highpass', 3000, 6000, 0.42); // きらめき
    } catch (e) { /* noop */ }
  }

  return { unlock, update, count, go, launch, spinout, pickup, use, boost, hit, finalLap, finish };
}