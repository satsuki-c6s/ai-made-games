// 小さな WebAudio 合成 (既存の音に似せない)
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
    return true;
  }

  tone(freq, dur, type = 'sine', vol = 0.2, slideTo = null, delay = 0) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(vol, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  }

  noise(dur = 0.18, vol = 0.25, filterFreq = 1200, delay = 0) {
    if (!this.ensure()) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = this.ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t0);
  }

  shoot() { this.tone(760, 0.1, 'square', 0.10, 320); }
  bump() { this.noise(0.14, 0.16, 320); this.tone(110, 0.16, 'sine', 0.15, 55); }
  hit() { this.noise(0.12, 0.22, 1600); this.tone(420, 0.1, 'triangle', 0.12, 180); }
  die() { this.tone(520, 0.28, 'sine', 0.16, 120); this.noise(0.2, 0.1, 900); }
  hurt() { this.tone(150, 0.3, 'sawtooth', 0.2, 60); this.noise(0.22, 0.2, 500); }
  start() { this.tone(340, 0.12, 'triangle', 0.16, 520); this.tone(520, 0.16, 'triangle', 0.16, 780, 0.1); }
  gameOver() { this.tone(300, 0.5, 'sine', 0.2, 90); this.tone(200, 0.7, 'sine', 0.16, 60, 0.25); }
  wave() { this.tone(440, 0.14, 'triangle', 0.14, 660); this.tone(660, 0.2, 'triangle', 0.14, 880, 0.12); }
  slip() { this.noise(0.16, 0.16, 2600); this.tone(420, 0.14, 'sine', 0.12, 940); }
  burst() { this.tone(180, 0.42, 'sine', 0.24, 55); this.tone(760, 0.32, 'triangle', 0.15, 1520, 0.03); this.noise(0.28, 0.12, 3400); }
  cannon() { this.noise(0.18, 0.2, 420); this.tone(95, 0.22, 'sine', 0.2, 45); }
  birdShot() { this.tone(1150, 0.09, 'square', 0.07, 620); }
  vortexShot() { this.noise(0.2, 0.12, 1500); this.tone(320, 0.24, 'sine', 0.1, 640); }
  pickup() { this.tone(880, 0.09, 'sine', 0.12, 1320); this.tone(1320, 0.12, 'sine', 0.08, 1760, 0.05); }
  powerUp() { this.tone(520, 0.14, 'triangle', 0.16, 780); this.tone(780, 0.18, 'triangle', 0.16, 1170, 0.1); this.tone(1170, 0.24, 'sine', 0.12, 1560, 0.2); }
  bossWarn() { this.tone(140, 0.5, 'sawtooth', 0.13, 90); this.tone(70, 0.6, 'sine', 0.17, 45, 0.05); }
  bossRing() { this.noise(0.2, 0.18, 800); this.tone(240, 0.3, 'sine', 0.16, 120); }
  bossCharge() { this.noise(0.45, 0.22, 500); this.tone(90, 0.5, 'sawtooth', 0.2, 40); }
  bossSpit() { this.noise(0.25, 0.16, 1500); this.tone(520, 0.2, 'sine', 0.1, 260); }
  bossStage() { this.tone(180, 0.35, 'sawtooth', 0.15, 90); this.tone(360, 0.4, 'triangle', 0.12, 720, 0.15); }
  bossDie() { this.tone(160, 0.7, 'sine', 0.24, 40); this.noise(0.6, 0.2, 600); this.tone(520, 0.5, 'triangle', 0.14, 1040, 0.2); }
  clank() { this.tone(220, 0.08, 'square', 0.08, 160); }
  victory() {
    this.tone(392, 0.24, 'triangle', 0.18, 523);
    this.tone(523, 0.24, 'triangle', 0.18, 659, 0.18);
    this.tone(659, 0.32, 'triangle', 0.18, 784, 0.36);
    this.tone(784, 0.55, 'sine', 0.16, 1046, 0.56);
    this.tone(1046, 0.7, 'sine', 0.12, 1318, 0.8);
  }
}
