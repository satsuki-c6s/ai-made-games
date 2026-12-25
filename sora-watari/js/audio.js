// 音: WebAudio でその場でつくる (外部音源なし)。最初の操作で始める。
export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this._lastLand = 0;
    this._lastJump = -1;   // I18 2周目: ジャンプの throttle (初回は必ず鳴らす)
    this._lastHit = -1;
    this._lastFall = -1;
    this._lastCrack = 0;
    this._lastRumble = 0;
    this._lastReform = 0;
    this._lastWallWarn = 0;
    this._lastWallOut = 0;
    this._lastWallPush = 0;   // I20 3周目
    this._lastWallTick = 0;   // I20 3周目
    this._lastCp = 0;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.22;
    // I18: リミッタ — 優勝の和音など 何音も 重なっても 割れない (しきい -18dB・比 12)。
    // master 0.22 は 「大きすぎない」 のが 第一目標 なので、上限を 硬件で 締める。
    this.limiter = this.ctx.createDynamicsCompressor();
    this.limiter.threshold.value = -18;
    this.limiter.knee.value = 8;
    this.limiter.ratio.value = 12;
    this.limiter.attack.value = 0.003;
    this.limiter.release.value = 0.12;
    this.master.connect(this.limiter);
    this.limiter.connect(this.ctx.destination);
  }

  _env(gain, t0, a, d, peak = 1) {
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(peak, t0 + a);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  _tone(freq, t0, dur, type = 'sine', peak = 0.5, slideTo = null) {
    if (!this.ctx) return;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    this._env(g, t0, 0.01, dur, peak);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }

  // filterTo を 渡すと filterFreq から filterTo へ 掃引する (風の 音など)
  _noise(t0, dur, peak = 0.4, filterFreq = 1200, filterTo = null) {
    if (!this.ctx) return;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    if (filterTo) f.frequency.exponentialRampToValueAtTime(filterTo, t0 + dur);
    const g = this.ctx.createGain();
    g.gain.value = peak;
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0);
  }

  jump() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastJump < 0.07) return;   // I18 2周目: 連打 throttle
    this._lastJump = now;
    // I18 2周目: 回数の多い音なので 少し 高さを変えて 単調さを 消す +
    // 軽い 風切り (whoosh) を 重ねて 「跳んだ」が 読めるように。
    const d = 1 + (Math.random() - 0.5) * 0.06;
    this._tone(340 * d, now, 0.16, 'sine', 0.3, 620 * d);
    this._noise(now, 0.12, 0.08, 700, 2600);
  }
  land(impact = 8) {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastLand < 0.09) return;
    this._lastLand = now;
    // 着地の強さで音の太さと高さを変える (I03)
    const peak = Math.min(0.5, 0.16 + impact * 0.02);
    this._noise(now, 0.08 + Math.min(0.07, impact * 0.005), peak, 480 + impact * 45);
    // I18 2周目: 低い  drum を 重ねる — 着地の 「重さ」が 出ます。
    // impact が 強いほど 太く低く (ノイズの 側と 同じ 強さの 式)。
    this._tone(100 + impact * 2, now, 0.12, 'sine', Math.min(0.28, 0.08 + impact * 0.012), 46);
  }
  dive() { if (!this.ctx) return; this._tone(500, this.ctx.currentTime, 0.22, 'triangle', 0.3, 180); }
  crack() {   // I10: 落ちる床が揺れ始める (石の ひび)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCrack < 0.15) return;
    this._lastCrack = now;
    this._noise(now, 0.1, 0.3, 900);
    this._tone(150, now, 0.14, 'square', 0.16, 75);
  }
  rumble() {  // I10: 落ちる床が落ちるとき (低い  rumble)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastRumble < 0.2) return;
    this._lastRumble = now;
    this._noise(now, 0.3, 0.35, 300);
    this._tone(90, now, 0.35, 'sine', 0.25, 45);
  }
  reform() {  // I10: 落ちる床が戻るとき (やわらかい 光の音)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastReform < 0.25) return;
    this._lastReform = now;
    this._tone(620, now, 0.28, 'sine', 0.1, 930);
  }
  wallWarn() { // I20: 押し出す壁が 出始める (2 回の 短い 警告ビープ)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallWarn < 0.2) return;
    this._lastWallWarn = now;
    this._tone(520, now, 0.06, 'square', 0.09);
    this._tone(520, now + 0.11, 0.06, 'square', 0.09);
  }
  wallOut() { // I20 2周目: 壁が 出た (低い ドスン + 短い 摩擦ノイズ)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallOut < 0.25) return;
    this._lastWallOut = now;
    this._noise(now, 0.16, 0.3, 500);
    this._tone(130, now, 0.22, 'sine', 0.22, 55);
  }
  wallPush() { // I20 3周目: 壁が 走り手を 押し出した (短い 低い 押し 音)
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallPush < 0.2) return;
    this._lastWallPush = now;
    this._noise(now, 0.1, 0.2, 420);
    this._tone(95, now, 0.14, 'sine', 0.16, 60);
  }
  wallTick() { // I20 3周目: 警告が 後半 (warnK 2) に入った — 高い 機械の tick 一発
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastWallTick < 0.15) return;
    this._lastWallTick = now;
    this._tone(880, now, 0.045, 'square', 0.07);
  }
  checkpoint(step = 0, total = 3) { // I24: チェックポイントを 通った (明るく 短い 2音の chime)
    // I24 2周目: 通った 数に 合わせて 高さ が 上がる (0 → 1 で 4度分)。
    //   ゴールに 近づくほど 明るく — 進みぐあいが 音でも 読める。
    //   低い 土台 (1オクターブ下) を 重ねて 薄く ならないように。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastCp < 0.25) return;
    this._lastCp = now;
    const k = total > 1 ? Math.min(1, Math.max(0, step / (total - 1))) : 0;
    const mul = Math.pow(2, k * 5 / 12);
    this._tone(784 * mul, now, 0.12, 'sine', 0.2);
    this._tone(1174.7 * mul, now + 0.09, 0.2, 'sine', 0.18);
    this._tone(392 * mul, now, 0.24, 'sine', 0.09);
    // I24 3周目: 通しすぎた 感じの 風の sweep (上に 掃引する 薄い 音)。
    //   chime の 前に 重なる と 雑音に なるので 少し 遅らせて 出す。
    this._noise(now + 0.05, 0.18, 0.045, 800, 2600);
  }
  respawn() { // I24 2周目: チェックポイントから 走り直し (やわらかい 上昇の 光の音)。
    //   落ちた音 (fall: 下へ 掃引する 風) と 逆の 形で 「もういちど」を 鳴らす。
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this._tone(392, now, 0.22, 'sine', 0.1, 523.3);
    this._tone(784, now + 0.1, 0.26, 'sine', 0.08);
    this._noise(now, 0.3, 0.05, 900, 2400);   // 雲が 晴れる やわらかい 風
  }
  hit() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastHit < 0.12) return;   // I18 2周目: 棒に 連続して 触れても 割れない
    this._lastHit = now;
    const t = now;
    this._noise(t, 0.14, 0.42, 2200);
    this._tone(190, t, 0.2, 'square', 0.22, 85);
    // I18 2周目: twang (はじき飛ばされる 時の 残響) を 1 本 足す。
    this._tone(330, t + 0.02, 0.3, 'triangle', 0.16, 105);
  }
  fall() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (now - this._lastFall < 0.35) return;  // I18 2周目: 連鎖落下でも 重ならない
    this._lastFall = now;
    const t = now;
    this._tone(600, t, 0.7, 'sine', 0.26, 90);
    // I18 2周目: 下へ 掃引する 風 (雲の海へ 落ちる 感じ)。
    this._noise(t, 0.85, 0.14, 1500, 180);
  }
  count(n) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (n > 0) {
      this._tone(440, t, 0.15, 'sine', 0.35);
      this._tone(220, t, 0.15, 'sine', 0.12);   // I18 2周目: 低い 层 (数字の 重さ)
    } else {
      // I18 2周目: GO は 3 音の 和音 (A メジャー) — 「始まり」が 数字と 違う物に なる。
      [880, 1108.7, 1318.5].forEach((f, i) => this._tone(f, t + i * 0.015, 0.45, 'sine', 0.2));
      this._tone(440, t, 0.45, 'sine', 0.15);
    }
  }
  goal() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047].forEach((f, i) => this._tone(f, t + i * 0.09, 0.25, 'triangle', 0.3));
    // I18 2周目: 低い 土台 + 高い きらめき — アルペジオの 前後を 埋める。
    this._tone(261.6, t, 0.6, 'sine', 0.14);
    this._tone(2093, t + 0.38, 0.3, 'sine', 0.07);
  }
  out() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [392, 330, 262].forEach((f, i) => this._tone(f, t + i * 0.13, 0.3, 'sine', 0.26));
    // I18 2周目: 低い パッド (脱落の 沈む 感じ) を UNDER に 引く。
    this._tone(130.8, t, 0.8, 'sine', 0.1, 98);
  }
  win() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    [523, 659, 784, 1047, 1319].forEach((f, i) => this._tone(f, t + i * 0.12, 0.5, 'triangle', 0.32));
    [523, 659, 784].forEach(f => this._tone(f, t + 0.65, 0.9, 'sine', 0.2));
    // I18 2周目: 高い きらめき ×2 (紙ふぶきの 華やかし)。
    this._tone(1568, t + 0.65, 0.4, 'sine', 0.07);
    this._tone(2093, t + 0.78, 0.5, 'sine', 0.06);
  }
}