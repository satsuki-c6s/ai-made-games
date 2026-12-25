// WebAudio の音 (回 18 で作り直し・すべてその場で合成。外部の音源・既存の曲は使わない)
//
// 構成:
//   各音 → sfxBus ┐
//                 ├→ コンプレッサー → master → destination
//   曲   → musicBus ┘
//   コンプレッサー (閾 -20・ratio 6) で「同時に鳴った時の大的な差」を詰める。
//   各音のピークは 0.03〜0.16 に収め、bus のゲイン (sfx 0.9 / music 0.5 / master 0.8)
//   で揃える = 音量の統一 (ART・回 18 の決まり)。
//
// 曲「霧夜の航路」: 短い 4 小節 (72 BPM・約 13.3 秒) のループ。
//   ニ短音階 (+6 度) の疏らな旋律 + 低い持続音 (D2+A2) + まれな鈴 + 早い小節だけの低い鼓動。
//   既存の曲に似せないよう、拍と音はすべてこのファイルの中で自分で置いたもの。

const BEAT = 60 / 72;          // 1 拍の秒数 (0.8333)
const BAR = BEAT * 4;          // 1 小節 (3.3333)

// 旋律 [拍, 周波数] (小節ごと)。ニ短音階 D E F A B の中から。
const MELODY = [
  [[0, 440.0], [2.5, 349.23]],            // A4 … F4
  [[1, 329.63], [3.5, 293.66]],           // E4 … D4
  [[0, 349.23], [1.5, 440.0], [3, 493.88]], // F4 … A4 … B4
  [[1.5, 440.0], [3.5, 587.33]],          // A4 … D5
];
// 鈴 [小節, 拍, 周波数] (まばらに)
const BELLS = [[1, 2, 1318.5], [3, 0.5, 987.77]];
// 低い鼓動 [小節, 拍] (1・3 小節の頭と半ばだけ)
const PULSE = [[0, 0], [0, 2], [2, 0], [2, 2]];

export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.comp = null;
    this.sfxBus = null;
    this.musicBus = null;
    this.noiseBuf = null;
    this._musicOn = false;
    this._musicTimer = null;
    this._nextBar = 0;
    this._barIdx = 0;
  }

  ensure() {
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = this.ctx = new AC();
        // 音量を揃えるコンプレッサー → 全体のゲイン
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -20;
        comp.knee.value = 12;
        comp.ratio.value = 6;
        comp.attack.value = 0.004;
        comp.release.value = 0.18;
        const master = ctx.createGain();
        master.gain.value = 0.8;
        comp.connect(master);
        master.connect(ctx.destination);
        const sfxBus = ctx.createGain();
        sfxBus.gain.value = 0.9;
        sfxBus.connect(comp);
        const musicBus = ctx.createGain();
        musicBus.gain.value = 0.5;
        musicBus.connect(comp);
        this.comp = comp;
        this.master = master;
        this.sfxBus = sfxBus;
        this.musicBus = musicBus;
        // 白雑音 1 秒 (滑り・当たる・はじけるの素材)
        const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
        this.noiseBuf = buf;
      }
      if (this.ctx.state === 'suspended') this.ctx.resume();
      // 音が使えるようになってから曲の要求が来ていた場合に開始し直す
      // (_beginMusic は ensure を呼ばないので再帰しない)
      if (this._musicOn && !this._musicTimer) this._beginMusic();
    } catch (e) {
      this.ctx = null;   // 音が使えなくてもゲームは動く
    }
  }

  // --- 合成の土台 ---------------------------------------------------------

  // o: {f0, f1?, dur, type?, vol, delay?, at?, attack?, bus?}
  //   at がある場合は ctx.currentTime からの相対でなく絶対時刻に鳴らす (曲のスケジューラ用)
  tone(o) {
    if (!this.ctx) return;
    try {
      const ctx = this.ctx;
      const t0 = (o.at != null) ? o.at : ctx.currentTime + (o.delay || 0);
      const osc = ctx.createOscillator();
      osc.type = o.type || 'sine';
      osc.frequency.setValueAtTime(Math.max(o.f0, 1), t0);
      if (o.f1 && o.f1 !== o.f0) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(o.f1, 1), t0 + o.dur);
      }
      const g = ctx.createGain();
      const a = o.attack != null ? o.attack : 0.005;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(o.vol, 0.0002), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      osc.connect(g);
      g.connect(o.bus || this.sfxBus);
      osc.start(t0);
      osc.stop(t0 + o.dur + 0.03);
    } catch (e) { /* 音が鳴せなくても無視 */ }
  }

  // o: {dur, vol, f0, f1?, q?, type?, delay?, attack?, bus?}  (白雑音をフィルタして鳴らす)
  noise(o) {
    if (!this.ctx || !this.noiseBuf) return;
    try {
      const ctx = this.ctx;
      const t0 = ctx.currentTime + (o.delay || 0);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuf;
      src.loop = true;
      const f = ctx.createBiquadFilter();
      f.type = o.type || 'bandpass';
      f.frequency.setValueAtTime(Math.max(o.f0 || 800, 10), t0);
      if (o.f1) f.frequency.exponentialRampToValueAtTime(Math.max(o.f1, 10), t0 + o.dur);
      f.Q.value = o.q != null ? o.q : 1;
      const g = ctx.createGain();
      const a = o.attack != null ? o.attack : 0.008;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(Math.max(o.vol, 0.0002), t0 + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
      src.connect(f);
      f.connect(g);
      g.connect(o.bus || this.sfxBus);
      src.start(t0);
      src.stop(t0 + o.dur + 0.03);
    } catch (e) { /* 無視 */ }
  }

  // 前の回との互換用の薄い包み (外部からは使っていないが念のため)
  blip(f0, f1, dur, type = 'triangle', vol = 0.12, delay = 0) {
    this.tone({ f0, f1, dur, type, vol: Math.min(vol, 0.16), delay });
  }

  // --- 效果图 (ART の 8 種 +_existing_の続き) ----------------------------
  // ピークはすべて 0.03〜0.16 (音量の統一)。重要な出来事 (やられる・大きな敵) だけ強め。

  shoot() {   // 撃つ: 短い「ピュ」。三角波の落下 + 紙細工のような_click
    this.tone({ f0: 760, f1: 290, dur: 0.09, type: 'triangle', vol: 0.075 });
    this.noise({ f0: 3200, dur: 0.03, vol: 0.028, type: 'highpass' });
  }
  hit() {     // 当たる: 弾がはじける。帯域雑音の打撃 + 低い床音
    this.noise({ f0: 950, f1: 320, dur: 0.07, vol: 0.09, q: 1.2 });
    this.tone({ f0: 210, f1: 85, dur: 0.08, type: 'square', vol: 0.05 });
  }
  pickup() {  // 取る: 灯油の滴。澄んだ二つの音 + 小さなきらめき
    this.tone({ f0: 880, dur: 0.12, type: 'sine', vol: 0.07 });
    this.tone({ f0: 1318.5, dur: 0.14, type: 'sine', vol: 0.05, delay: 0.06 });
    this.noise({ f0: 6000, dur: 0.05, vol: 0.02, type: 'highpass', delay: 0.06 });
  }
  slide() {   // 滑る: 水にかき分ける音。雑音が下から上へ掃けて、低いうねりが支える
    this.noise({ f0: 340, f1: 1300, dur: 0.32, vol: 0.09, q: 0.8, attack: 0.05 });
    this.tone({ f0: 140, f1: 320, dur: 0.26, type: 'sine', vol: 0.05, attack: 0.03 });
  }
  ring() {    // 灯りの輪: 高い bells。倍音 1.5/2 + 風のきらめき
    this.tone({ f0: 622.3, dur: 0.55, type: 'sine', vol: 0.09 });
    this.tone({ f0: 933.5, dur: 0.40, type: 'sine', vol: 0.045 });
    this.tone({ f0: 1244.6, dur: 0.30, type: 'sine', vol: 0.03 });
    this.noise({ f0: 5200, dur: 0.25, vol: 0.025, type: 'highpass' });
  }
  hurt() {    // やられる: 灯りがまたたいて消えかかる。低く太い落下 + ずっしり
    this.tone({ f0: 170, f1: 48, dur: 0.40, type: 'sawtooth', vol: 0.14 });
    this.tone({ f0: 62, f1: 40, dur: 0.35, type: 'sine', vol: 0.11, delay: 0.02 });
    this.noise({ f0: 520, f1: 120, dur: 0.30, vol: 0.09, type: 'lowpass' });
  }
  boss() {    // 大きな敵: 霧から上がるうなり。ずれた二つの低音が積み上がって開く
    this.tone({ f0: 54, f1: 108, dur: 0.90, type: 'sawtooth', vol: 0.06, attack: 0.25 });
    this.tone({ f0: 57, f1: 113, dur: 0.90, type: 'sawtooth', vol: 0.06, attack: 0.25 });
    this.tone({ f0: 40, f1: 80, dur: 0.95, type: 'sine', vol: 0.12, attack: 0.20 });
    this.noise({ f0: 220, f1: 90, dur: 0.80, vol: 0.05, type: 'lowpass', attack: 0.2 });
  }
  clear() {   // クリア: 灯台へ向かって五音が上へ開く (灯台の和音 lighthouse とは別の形)
    [587.3, 740.0, 880.0, 1174.7, 1480.0].forEach((f, i) => {
      this.tone({ f0: f, f1: f * 1.01, dur: 0.18, type: 'triangle', vol: 0.075, delay: i * 0.11 });
    });
    this.tone({ f0: 880.0, dur: 0.9, type: 'sine', vol: 0.045, delay: 0.60, attack: 0.05 });
    this.tone({ f0: 1318.5, dur: 0.9, type: 'sine', vol: 0.03, delay: 0.60, attack: 0.05 });
  }

  // --- 続きの效果图 (従来からある物。新しい土台に載せ替えて音量を揃えた) ---

  bump()      { this.tone({ f0: 180, f1: 90, dur: 0.12, type: 'sine', vol: 0.07 });
                this.noise({ f0: 420, dur: 0.08, vol: 0.035, type: 'lowpass' }); }   // 岸にふれる
  efire()     { this.tone({ f0: 330, f1: 165, dur: 0.13, type: 'sine', vol: 0.045 }); }   // 敵が吐く/撃つ
  splash()    { this.noise({ f0: 1200, f1: 400, dur: 0.18, vol: 0.06, q: 0.9 });
                this.tone({ f0: 500, f1: 220, dur: 0.14, type: 'triangle', vol: 0.04 }); }   // 渦殻の水鉄砲
  powerUp()   { [523.3, 659.3, 784.0, 1046.5].forEach((f, i) => {
                  this.tone({ f0: f, f1: f * 1.03, dur: 0.12, type: 'triangle', vol: 0.08, delay: i * 0.07 });
                });
                this.noise({ f0: 5000, dur: 0.12, vol: 0.02, type: 'highpass', delay: 0.28 }); }   // 弾の段階が上がる
  tele()      { this.tone({ f0: 180, f1: 440, dur: 0.5, type: 'sine', vol: 0.055, attack: 0.1 }); }   // 攻撃の前触れ
  clack()     { this.tone({ f0: 240, f1: 90, dur: 0.08, type: 'square', vol: 0.05 });
                this.noise({ f0: 2100, dur: 0.03, vol: 0.03 }); }   // 殻が閉じる/弾を弾く
  die()       { this.tone({ f0: 500, f1: 80, dur: 0.28, type: 'sawtooth', vol: 0.09 });
                this.noise({ f0: 1500, f1: 500, dur: 0.2, vol: 0.04 }); }   // 敵が倒れる
  over()      { this.tone({ f0: 330, f1: 55, dur: 0.8, type: 'sawtooth', vol: 0.13 });
                this.tone({ f0: 165, f1: 40, dur: 1.0, type: 'triangle', vol: 0.11, delay: 0.15 }); }   // 負け
  wave()      { this.tone({ f0: 392.0, f1: 396.0, dur: 0.20, type: 'triangle', vol: 0.09 });
                this.tone({ f0: 587.3, f1: 591.0, dur: 0.25, type: 'triangle', vol: 0.09, delay: 0.12 }); }   // 波の始まり
  lighthouse() {   // 灯台に火がともる (回 16): 低い三和音が上へ開き、高いきらめきが重なる
    [196.0, 293.7, 392.0, 587.3].forEach((f, i) => {
      this.tone({ f0: f, f1: f * 1.01, dur: 0.7, type: 'sine', vol: 0.08, delay: i * 0.16 });
    });
    this.tone({ f0: 1174.7, f1: 1760.0, dur: 1.1, type: 'sine', vol: 0.035, delay: 0.7 });
    this.tone({ f0: 1568.0, f1: 2349.0, dur: 0.9, type: 'sine', vol: 0.025, delay: 1.1 });
  }

  // --- 曲「霧夜の航路」(回 18) --------------------------------------------
  // 4 小節のループ。lookahead スケジューラ (120ms 間隔・0.6 秒先まで予約) で
  // フレームレートに依存せず正確な時刻に鳴らす。

  startMusic() {
    this._musicOn = true;
    this.ensure();
    this._beginMusic();
  }

  _beginMusic() {
    if (!this.ctx || this._musicTimer || !this._musicOn) return;
    this._barIdx = 0;
    this._nextBar = this.ctx.currentTime + 0.15;
    // フェードイン (前の回の残り響きが clean に消えてから始まる)
    try {
      const t = this.ctx.currentTime;
      const g = this.musicBus.gain;
      g.cancelScheduledValues(t);
      g.setValueAtTime(Math.max(g.value, 0.0001), t);
      g.linearRampToValueAtTime(0.5, t + 0.8);
    } catch (e) { /* 無視 */ }
    this._musicTimer = setInterval(() => this._pump(), 120);
    this._pump();
  }

  stopMusic() {
    this._musicOn = false;
    if (this._musicTimer) {
      clearInterval(this._musicTimer);
      this._musicTimer = null;
    }
    if (this.ctx && this.musicBus) {
      try {
        const t = this.ctx.currentTime;
        const g = this.musicBus.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        g.linearRampToValueAtTime(0.0001, t + 0.4);   // 0.4 秒で静かに消える
      } catch (e) { /* 無視 */ }
    }
  }

  _pump() {
    if (!this.ctx || !this._musicOn) return;
    while (this._nextBar < this.ctx.currentTime + 0.6) {
      this._scheduleBar(this._barIdx % 4, this._nextBar);
      this._barIdx++;
      this._nextBar += BAR;
    }
  }

  _scheduleBar(i, t) {
    const bus = this.musicBus;
    // 低い持続音 (D2 + A2)。小節ごとに やわらかく出入り
    this.tone({ f0: 73.42, dur: BAR * 1.02, type: 'sine', vol: 0.045, attack: 0.6, at: t, bus });
    this.tone({ f0: 110.0, dur: BAR * 1.02, type: 'sine', vol: 0.028, attack: 0.7, at: t, bus });
    // 旋律 (つんではじける三角波。次の音と少し重なる長さ)
    for (const [beat, f] of MELODY[i]) {
      this.tone({ f0: f, f1: f * 1.01, dur: 1.0, type: 'triangle', vol: 0.062, attack: 0.006, at: t + beat * BEAT, bus });
    }
    // 鈴 (まばらな高いきらめき)
    for (const [bar, beat, f] of BELLS) {
      if (bar === i) {
        this.tone({ f0: f, dur: 1.4, type: 'sine', vol: 0.026, attack: 0.01, at: t + beat * BEAT, bus });
        this.tone({ f0: f * 2.76, dur: 0.5, type: 'sine', vol: 0.008, attack: 0.01, at: t + beat * BEAT, bus });
      }
    }
    // 低い鼓動 (1・3 小節だけ。舟の漕ぎのような拍)
    for (const [bar, beat] of PULSE) {
      if (bar === i) {
        this.tone({ f0: 55.0, f1: 50.0, dur: 0.3, type: 'sine', vol: 0.05, attack: 0.012, at: t + beat * BEAT, bus });
      }
    }
  }
}
