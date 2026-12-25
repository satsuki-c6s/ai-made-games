// 音 (RULES 9): WebAudio で作る。走る足音・タイヤの転がる音 (速いほど高い)・
// 跳ね返り・鈴・羊・牛・歓声・太鼓 (短いくり返し)・しがみつく時の高まり。
// M で消せる。続きの音は node を 1 回だけ作り、目録の gain で消す。
// 各周目の歴史 (床と粒・遠さ・トレモロ・pan・self の音色・太鼓の埋め・
// fallThud・羊の応え・歓声の 2 波) は NOTES.md。
// A09 七〜九周目: 跳ね返りの遠さ・rollHi・nearHint・歓声の 2 波・鈴 chant・air・
// 3 倍の倍音・grab ドスン・あ〜 (大勢の足音は crowdsound.js へ分けた)。
// A09 十一〜十二周目: animalsound 分け・足音の重さ・歓声の流れ・目盛りきしみ・
// 波の呼吸・曲がりのき (常設 node)。詳しい歴史は NOTES.md。
// A09 十三周目: 跳ね返りの着地音を landsound.js へ分けた (跳ね返りのもう半面 —
// 着地の瞬間は絵に土ぼこりと衝撃の輪があるが音は静かだった。うるさくしない)。
import { initDrums, drumVoice, drumLevels, startDrums, stopDrums, setDrumUrgent, drumStepLen } from './drums.js';
import { initCrowd } from './crowdsound.js';
import { initAnimals } from './animalsound.js';
import { initLand } from './landsound.js';
export { drumVoice, drumLevels, startDrums, stopDrums, setDrumUrgent, drumStepLen };
export { setCrowdSteps, crowdStepRate, awwSound } from './crowdsound.js';
export { bellSound, animalBell, sheepSound, cowSound } from './animalsound.js';
export { landSound } from './landsound.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let ctx = null, master = null, noiseBuf = null, muted = false;
let rollOsc = null, rollGain = null, rollSrc = null, rollNoiseGain = null, rollFilt = null;
let rollPan = null, rollLfo = null, rollLfoDepth = null, rollHiOsc = null, rollHiGain = null;
let rollHi2Osc = null, rollHi2Gain = null;
let rollScrFilt = null, rollScrGain = null; // 十二周目: 曲がりのき
let clingOsc = null, clingGain = null, clingWas = false, clingQ = 0;
let tremOsc = null, tremGain = null, tremDepth = null;
let clingHi = null, clingHiGain = null, clingFilt = null;

function ac() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18; comp.knee.value = 12; comp.ratio.value = 6;
    comp.attack.value = 0.004; comp.release.value = 0.16;
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) {
  muted = m;
  // 三周目: かちを切らずに 15 ms かけてフェード (M の切り替えがパタパタしない)
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.015);
}
export function isMuted() { return muted; }

// 雑音の玉 (足音・跳ね返り・歓声で使い回す。1 回だけ作る)
function noise() {
  const c = ac();
  if (!c) return null;
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

// 1 音: 周波数 freq を dur 秒 (type の波形・開始は from 秒後)。dest は出口 (パン用)
function tone(freq, dur, type = 'sine', gain = 0.1, from = 0, slide = 0, dest = null) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  toneAt(freq, dur, type, gain, c.currentTime + from, slide, dest || master);
}

// 1 音を絶対時刻 t0 に (太鼓の刻み用)
function toneAt(freq, dur, type, gain, t0, slide = 0, dest = null) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g);
  g.connect(dest || master);
  o.start(t0);
  o.stop(t0 + dur + 0.05);
}

// 雑音 1 発 (type の filter を通す)
function noiseHit(dur, gain, type = 'lowpass', freq = 400, from = 0, dest = null) {
  if (muted) return;
  const c = ac();
  const buf = noise();
  if (!c || !buf) return;
  const t0 = c.currentTime + from;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const f = c.createBiquadFilter();
  f.type = type; f.frequency.value = freq;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(dest || master);
  src.start(t0); src.stop(t0 + dur + 0.05);
}

// 走る足音: 土を踏む低い音 (RULES 9)。発想ごとに少し高さを変えて機械的にしない。
// 自分の足音は真ん中。群れの粒は crowdTick で左右に散らす。
// 十一周目: speed (走りの速さ) で重さが出る — 速いほど少し強くと高い
// (土を強くかつく読み方)。speed 0 (歩き・既定) は従来どおり
export function stepSound(speed = 0) {
  const k = clamp(speed / 9.8, 0, 1);
  noiseHit(0.06 + Math.random() * 0.025, 0.035 + Math.random() * 0.02 + 0.008 * k,
    'lowpass', 420 + Math.random() * 160 + 180 * k);
}

// 大勢の足音は crowdsound.js (setCrowdSteps / crowdStepRate は上で再 export)。

// 跳ね返り (RULES 4): 低いドスン 2 層と小石 3 粒。tire のずれでパン、遠さで減衰
// (七周目)。九周目: tire が速い時だけドスンが少し高く明るい (跳ねの勢いが
// 速さで読める)。node の数は変えない (うるさくしない)
export function bounceSound(pan = 0, dist = 0, v = 0) {
  if (muted) return;
  const c = ac();
  const near = dist > 0 ? clamp(1.3 - dist / 24, 0.3, 1) : 1;
  const k = clamp(v / 9.8, 0, 1); // 九周目: 速さのかけら
  let dest = master;
  if (c && c.createStereoPanner) {
    dest = c.createStereoPanner();
    dest.pan.value = clamp(pan / 9, -1, 1) * 0.8;
    dest.connect(master);
  }
  tone(120 + 26 * k, 0.18, 'sine', 0.12 * near, 0, -80, dest);
  tone(70 + 18 * k, 0.22, 'sine', 0.07 * near, 0.01, -25, dest);
  noiseHit(0.06, 0.04 * near, 'highpass', 900 + 300 * k, 0.01, dest);
  for (let i = 0; i < 3; i++) {
    noiseHit(0.03, (0.016 + Math.random() * 0.01) * near, 'highpass',
      1600 + Math.random() * 800, 0.03 + i * 0.03 + Math.random() * 0.02, dest);
  }
}

// 転ぶドスン (六周目): やわかい遠いドスン。小さい強み・0.15 秒の制限・遠さで
// 減衰・左右へパン — 群れが同時に転んでも壁にならない (うるさくしない)。
let lastThud = -1;
export function fallThud(pan = 0, dist = 0) {
  if (muted) return;
  const c = ac();
  if (!c) return;
  if (c.currentTime - lastThud < 0.15) return;
  lastThud = c.currentTime;
  const near = dist > 0 ? clamp(1.25 - dist / 16, 0.15, 1) : 1;
  let dest = master;
  if (c.createStereoPanner) {
    dest = c.createStereoPanner();
    dest.pan.value = clamp(pan / 9, -1, 1) * 0.8;
    dest.connect(master);
  }
  tone(95, 0.14, 'sine', 0.026 * near, 0, -40, dest);
  noiseHit(0.09, 0.03 * near, 'lowpass', 300, 0, dest);
}

// 鈴・羊・牛は animalsound.js (十一周目で分け、上で再 export)。

// 歓声 (RULES 9): 勝ちの時、村の大勢。2 波ずつ膨らむ (六周目)。低いどよめき +
// 左右に散らす random 3 声。七周目: 2 波目で帯域が明るい方へ上がる (叫びが
// 高ぶって開く読み方)。声の総強みは従来どおり程度。
// 十一周目: 帯域を左右へ流す (panner を -0.55 から +0.55 へゆっくり —
// 村じゅうを波が渡る読み方)。声の総強みは変えない (うるさくしない)
export function cheerSound() {
  if (muted) return;
  const c = ac();
  const buf = noise();
  if (!c || !buf) return;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 1100; f.Q.value = 0.5;
  f.frequency.setValueAtTime(1100, t0);
  f.frequency.exponentialRampToValueAtTime(1500, t0 + 0.9); // 七周目: 2 波目で開く
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.075, t0 + 0.22);
  g.gain.exponentialRampToValueAtTime(0.03, t0 + 0.55); // 2 波の間のくぼみ
  g.gain.exponentialRampToValueAtTime(0.09, t0 + 0.9);  // 2 波目は大きい
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.9);
  let out = master;
  if (c.createStereoPanner) { // 十一周目: 波 (左から右へ流れる)
    out = c.createStereoPanner();
    out.pan.setValueAtTime(-0.55, t0);
    out.pan.setTargetAtTime(0.55, t0, 0.5);
    out.connect(master);
  }
  src.connect(f); f.connect(g); g.connect(out);
  src.start(t0); src.stop(t0 + 2.0);
  // 低いどよめき (帯域より下。大勢の腹の声)
  noiseHit(1.4, 0.045, 'lowpass', 320, 0.05);
  // 高い歓声の数声 (帯域より上。毎回ちがう 3 声)。三周目: 声を散らす
  // (村じゅうに人がいる。pan は乱数 ±0.8)
  for (let i = 0; i < 3; i++) {
    let dest = master;
    if (c.createStereoPanner) {
      dest = c.createStereoPanner();
      dest.pan.value = (Math.random() * 2 - 1) * 0.8;
      dest.connect(master);
    }
    tone(1400 + Math.random() * 700, 0.4 + Math.random() * 0.2, 'triangle',
      0.014 + Math.random() * 0.008, 0.1 + i * 0.22 + Math.random() * 0.1,
      180 + Math.random() * 120, dest);
  }
}

// タイヤの転がる音 (RULES 9): 速いほど高い。続きの音 1 組を常設で回す + 低いうなり。
// dist が遠いほど小さい (20 m 超で 0.25 の床)。回る周波数で脈打つ。pan でパン。
// 七周目: 速い時 (4.5 を超えて) に基音の 2 倍の高い倍音が現れる — 「速いほど
// 高い」が tire の一番速い速さ (7.2) で聴こえる。
// 八周目: air (tire が空中) の時、接地していないので転がる音が 0.3 倍に下がる
// — 跳ね返り (RULES 4) が耳でも読める (着地の bounceSound と噛み合う)。
// 九周目: 3 倍の倍音 (6.5 を超えて現れる。基音 2 倍の rollHi と合わせて
// 「一番速いほど高い」が tire の最高速 (9.8) で聴こえる)。
// 十二周目: turn (|tire.a|) が大きい時 (岩で横に弾かれた後など) に土を滑る
// き (バンドパス雑音)。強いほど・速いほど高い。常設 node・強みは小さい。
export function setRoll(speed, on, dist = 0, pan = 0, air = false, turn = 0) {
  const c = ac();
  if (!c) return;
  if (!rollOsc) {
    rollOsc = c.createOscillator();
    rollOsc.type = 'triangle';
    rollGain = c.createGain();
    rollGain.gain.value = 0;
    rollSrc = c.createBufferSource();
    rollSrc.buffer = noise(); rollSrc.loop = true;
    rollFilt = c.createBiquadFilter();
    rollFilt.type = 'lowpass'; rollFilt.frequency.value = 150;
    rollNoiseGain = c.createGain();
    rollNoiseGain.gain.value = 0;
    // 三周目: パンと脈打ち (LFO) も常設。毎コマ新しい物を作らない
    rollPan = c.createStereoPanner ? c.createStereoPanner() : null;
    const out = rollPan || master;
    if (rollPan) rollPan.connect(master);
    rollSrc.connect(rollFilt); rollFilt.connect(rollNoiseGain); rollNoiseGain.connect(out);
    rollLfo = c.createOscillator();
    rollLfo.type = 'sine';
    rollLfoDepth = c.createGain();
    rollLfoDepth.gain.value = 0;
    rollLfo.connect(rollLfoDepth);
    rollLfoDepth.connect(rollGain.gain);
    rollOsc.connect(rollGain);
    rollGain.connect(out);
    // 七周目: 高い倍音 (常設。gain 0 の間は無音)。最後に作るので点検の番地は変らない
    rollHiOsc = c.createOscillator();
    rollHiOsc.type = 'sine';
    rollHiGain = c.createGain();
    rollHiGain.gain.value = 0;
    rollHiOsc.connect(rollHiGain);
    rollHiGain.connect(out);
    // 九周目: 3 倍の倍音 (常設。一番速い時だけ現れる。最後に作るので番地は変らない)
    rollHi2Osc = c.createOscillator();
    rollHi2Osc.type = 'sine';
    rollHi2Gain = c.createGain();
    rollHi2Gain.gain.value = 0;
    rollHi2Osc.connect(rollHi2Gain);
    rollHi2Gain.connect(out);
    // 十二周目: 曲がりのき (常設。rollSrc の雑音を別のバンドパスへ。最後に
    // 作るので点検の番地は変らない)
    rollScrFilt = c.createBiquadFilter();
    rollScrFilt.type = 'bandpass';
    rollScrFilt.frequency.value = 900;
    rollScrFilt.Q.value = 1.1;
    rollScrGain = c.createGain();
    rollScrGain.gain.value = 0;
    rollSrc.connect(rollScrFilt);
    rollScrFilt.connect(rollScrGain);
    rollScrGain.connect(out);
    rollOsc.start();
    rollSrc.start();
    rollLfo.start();
    rollHiOsc.start();
    rollHi2Osc.start();
  }
  const t = c.currentTime;
  const on2 = on && speed > 0.5;
  const near = dist > 0 ? Math.min(1, Math.max(0.25, 1.35 - dist / 20)) : 1;
  const airK = air ? 0.3 : 1;
  rollGain.gain.setTargetAtTime(on2 ? 0.035 * near * airK : 0, t, 0.08);
  rollNoiseGain.gain.setTargetAtTime(on2 ? Math.min(speed, 12) / 12 * 0.02 * near * airK : 0, t, 0.08);
  rollOsc.frequency.setTargetAtTime(40 + speed * 9, t, 0.1);
  rollFilt.frequency.setTargetAtTime(110 + Math.min(speed, 12) * 14, t, 0.1);
  rollLfo.frequency.setTargetAtTime(speed / 3.7699, t, 0.1); // 回る周波数 (r = 0.6)
  rollLfoDepth.gain.setTargetAtTime(on2 ? 0.3 * 0.035 * near * airK : 0, t, 0.08);
  rollHiOsc.frequency.setTargetAtTime(2 * (40 + speed * 9), t, 0.1);
  rollHiGain.gain.setTargetAtTime(on2 ? clamp((speed - 4.5) / 2.7, 0, 1) * 0.013 * near * airK : 0, t, 0.08);
  rollHi2Osc.frequency.setTargetAtTime(3 * (40 + speed * 9), t, 0.1);
  rollHi2Gain.gain.setTargetAtTime(on2 ? clamp((speed - 6.5) / 3.3, 0, 1) * 0.007 * near * airK : 0, t, 0.08);
  // 十二周目: 曲がりのき。|a| 1.5 (岩当たりの最大) でてっぺん・速さに比例
  const tk = clamp(Math.abs(turn), 0, 1.5) / 1.5;
  rollScrFilt.frequency.setTargetAtTime(620 + Math.min(speed, 12) * 55, t, 0.1);
  rollScrGain.gain.setTargetAtTime(on2 ? tk * Math.min(speed, 12) / 12 * 0.012 * near * airK : 0, t, 0.08);
  if (rollPan) rollPan.pan.setTargetAtTime(clamp(pan / 9, -1, 1) * 0.7, t, 0.1);
}

// しがみつく時の高まり (RULES 9): 音程 = 180 + 160×満ち度 (輪の held÷need に
// 追従 — 音と輪が必ず同じ量で上がる。「満ちたか」が耳でも読める)。トレモロ
// 4 + 6×満ち度 Hz (満ちたほど速い鼓動)・強み 0.045→0.065・2 倍の倍音
// 0.006→0.020 (満ちるほど輝く)。五周目: self (tire.by === 0) は開いた音色
// (filter 2600・倍音強め)、ほかの人はこもる (900) — 輪が緑か赤かと同じ読み方。
// 九周目: しがみついた瞬間 (on の入り切り) に低い grab ドスンと布の擦れを
// 1 回 — つかまった瞬間が耳でも読める (game.js の配线は変らない)。
// 十一周目: 満ちかけの目盛り (0.25/0.5/0.75) を上がる時に小さいきしみ 1 発 —
// 輪の目盛りと耳の目盛りが揃う。下がる時は鳴らさない (うるさくしない)。
export function setCling(on, progress = 0, self = false) {
  const c = ac();
  if (!c) return;
  if (!clingOsc) {
    clingOsc = c.createOscillator();
    clingOsc.type = 'sine';
    clingOsc.frequency.value = 180;
    clingGain = c.createGain();
    clingGain.gain.value = 0;
    tremGain = c.createGain();
    tremGain.gain.value = 0.7;
    tremOsc = c.createOscillator();
    tremOsc.type = 'sine';
    tremOsc.frequency.value = 4;
    tremDepth = c.createGain();
    tremDepth.gain.value = 0.3;
    clingOsc.connect(clingGain);
    clingGain.connect(tremGain);
    // 五周目: tremGain は filter 経由だけ (直結だと filter を通り抜けて二重になる)
    tremOsc.connect(tremDepth);
    tremDepth.connect(tremGain.gain);
    clingHi = c.createOscillator();
    clingHi.type = 'sine';
    clingHi.frequency.value = 360;
    clingHiGain = c.createGain();
    clingHiGain.gain.value = 0;
    clingHi.connect(clingHiGain);
    // 五周目: トレモロのあとに音色の filter (自分=開く・ほかの人=こもる)
    clingFilt = c.createBiquadFilter();
    clingFilt.type = 'lowpass';
    clingFilt.frequency.value = 900;
    clingHiGain.connect(master);
    tremGain.connect(clingFilt);
    clingFilt.connect(master);
    clingOsc.start();
    tremOsc.start();
    clingHi.start();
  }
  const t = c.currentTime;
  if (on && !clingWas) { // 九周目: しがみついた瞬間の grab ドスン (低い 2 層 + 布)
    tone(95, 0.1, 'sine', 0.026, 0, -35);
    tone(63, 0.13, 'sine', 0.017, 0.005, -20);
    noiseHit(0.07, 0.015, 'lowpass', 380, 0.01);
  }
  clingWas = on;
  if (on) {
    const p = Math.min(1, Math.max(0, progress));
    // 十一周目: 目盛りを上がったらきしみ (低い擦れ + のびる音)。1 目盛り 1 回
    const q = p >= 0.75 ? 3 : p >= 0.5 ? 2 : p >= 0.25 ? 1 : 0;
    if (q > clingQ) {
      for (let i = clingQ + 1; i <= q; i++) {
        noiseHit(0.05, 0.009, 'bandpass', 1100 + i * 250, 0);
        tone(220 + i * 45, 0.08, 'sine', 0.007, 0, -40);
      }
      clingQ = q;
    }
    clingGain.gain.setTargetAtTime(0.045 + 0.02 * p, t, 0.15);
    clingOsc.frequency.setTargetAtTime(180 + 160 * p, t, 0.2);
    tremOsc.frequency.setTargetAtTime(4 + 6 * p, t, 0.2);
    // 五周目: 自分は倍音が強み開いた音色 (满ちるとより輝く)
    clingHiGain.gain.setTargetAtTime(self ? 0.010 + 0.024 * p : 0.006 + 0.014 * p, t, 0.15);
    clingHi.frequency.setTargetAtTime(2 * (180 + 160 * p), t, 0.2);
    if (clingFilt) clingFilt.frequency.setTargetAtTime(self ? 2600 : 900, t, 0.2);
  } else {
    clingQ = 0; // 十一周目: 離れたら目盛りは頭から (次のしがみつきの為)
    clingGain.gain.setTargetAtTime(0, t, 0.1);
    clingOsc.frequency.setTargetAtTime(180, t, 0.1);
    tremOsc.frequency.setTargetAtTime(4, t, 0.1);
    clingHiGain.gain.setTargetAtTime(0, t, 0.1);
    clingHi.frequency.setTargetAtTime(360, t, 0.1);
    if (clingFilt) clingFilt.frequency.setTargetAtTime(900, t, 0.1);
  }
}

// 太鼓は drums.js (RULES 11 の 400 行制限のため分け、五周目で配線した)。
// 音の核 (ac・master・toneAt) を渡す。拍の形と刻みは drums.js の点検 see check-sound。
initDrums({ ac, toneAt, master: () => master });
// 大勢の足音は crowdsound.js (八周目で分け、また配線した)。
initCrowd({ ac, noise, master: () => master, isMuted: () => muted });
// 動物の音 (鈴・羊・牛) は animalsound.js (十一周目で分け、また配線した)。
initAnimals({ ac, tone, noiseHit, master: () => master, isMuted: () => muted });
// 跳ね返りの着地音は landsound.js (十三周目で分け、また配線した)。
initLand({ ac, tone, noiseHit, master: () => master, isMuted: () => muted });
