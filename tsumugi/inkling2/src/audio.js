// WebAudio sounds (no external assets)
export class Audio {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.35;
    this.master.connect(this.ctx.destination);
  }

  _osc(type, f0, f1, dur, vol = 0.5, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(f0, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  _noise(dur, vol = 0.4, freq = 1200, q = 1.2, delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.floor(this.ctx.sampleRate * dur);
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(freq, t0);
    bp.frequency.exponentialRampToValueAtTime(Math.max(40, freq * 0.3), t0 + dur);
    bp.Q.value = q;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(bp).connect(gain).connect(this.master);
    src.start(t0);
    src.stop(t0 + dur + 0.05);
  }

  jump() { this._osc('square', 320, 620, 0.14, 0.25); }
  doubleJump() { this._osc('square', 420, 780, 0.16, 0.25); this._osc('sine', 840, 1200, 0.12, 0.12, 0.05); }
  whip(strong = false) {
    this._noise(0.22, 0.5, 2400, 1.5);
    this._osc('sawtooth', 900, 300, 0.12, 0.12);
    if (strong) {
      this._osc('sine', 180, 60, 0.25, 0.4);
      this._osc('sine', 1320, 1320, 0.18, 0.2, 0.1);
    }
  }
  slide() { this._noise(0.3, 0.35, 900, 0.8); this._osc('sine', 300, 120, 0.25, 0.15); }
  shoot() { this._osc('sine', 1200, 500, 0.08, 0.12); }
  hit() { this._osc('sine', 160, 55, 0.18, 0.5); this._noise(0.1, 0.35, 700, 1); }
  hurt() { this._osc('sawtooth', 220, 70, 0.32, 0.4); }
  defeat() {
    this._osc('sine', 660, 660, 0.1, 0.25);
    this._osc('sine', 880, 880, 0.1, 0.25, 0.08);
    this._osc('sine', 1320, 1320, 0.16, 0.22, 0.16);
  }
  start() {
    this._osc('sine', 440, 440, 0.12, 0.22);
    this._osc('sine', 660, 660, 0.12, 0.22, 0.1);
    this._osc('sine', 880, 880, 0.2, 0.22, 0.2);
  }
  checkpoint() {
    this._osc('sine', 660, 660, 0.12, 0.22);
    this._osc('sine', 990, 990, 0.14, 0.22, 0.1);
    this._osc('sine', 1320, 1320, 0.22, 0.2, 0.2);
  }
  spool() {
    this._osc('sine', 880, 880, 0.08, 0.22);
    this._osc('sine', 1320, 1320, 0.12, 0.2, 0.06);
  }
  stageClear() {
    this._osc('sine', 523, 523, 0.18, 0.25);
    this._osc('sine', 659, 659, 0.18, 0.25, 0.15);
    this._osc('sine', 784, 784, 0.18, 0.25, 0.3);
    this._osc('sine', 1047, 1047, 0.35, 0.25, 0.45);
  }
  gameOver() {
    this._osc('sawtooth', 330, 110, 0.5, 0.3);
    this._osc('sine', 220, 70, 0.7, 0.3, 0.15);
  }
}
