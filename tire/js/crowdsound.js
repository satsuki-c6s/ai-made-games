// 大勢の足音 (A09・RULES 9「足音は人の数で厚くなる」)。sound.js から分けた
// (RULES 11 の 400 行制限・drums.js と同じ分け方)。音の核 (ac・noise・master・
// muted) は sound.js が initCrowd で渡す。
// 床 = ぐるぐるの雑音、gain (n/30)^0.75 (30 人で頭打ち)。粒 = 個々の足音、
// n × 3.3 歩/秒 (10/秒 まで)、左右に散らす。nearHint (0..1、七周目: 近くに
// 走る人の割合) で床と粒が厚い — 近い群れほど手前で聞こえる。
// 八周目: game.js が nearHint を本当に渡すように配線した (七周目から死んだ
// 引数だった。遊びの game.js の setCrowdSteps の呼び直しを参照)。
// 九周目: 床 2 層 (低いうなり + (n/30)^1.5 で増えるザワザワ。少ない時は遠い
// うなりだけ、大勢で厚み)・負けの時の低いあ〜 (awwSound。歓声の裏返えし)。
// 十二周目: 床がなだれの波で呼吸する (setCrowdSteps の wave。群れを渡る脈
// (gamemotion の surgeWave) のてっぺんで床とザワザワが膨らむ — 「なだれの
// 勢い」が耳でも読める。node は増やさない・うるさくしない)。
// 十三周目: 粒と床が群れの速さで重くなる (setCrowdSteps の speed。自分の足音の
// 速さの重み (十一周目) と同じ読み方 — 速い群れは土を強くかつく。粒は filter と
// 強みが上がり・床は少しだけ膨らむ。speed 0 (既定) は従来どおり)。
let dep = null; // { ac, noise, master, isMuted }
export function initCrowd(d) { dep = d; }

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
let crowdSrc = null, crowdGain = null, crowdPan = null, crowdAcc = 0;
let crowdSrc2 = null, crowdGain2 = null;

export function crowdStepRate(n) { return Math.min(n * 3.3, 10); }

function crowdTick(panHint, nearHint, k = 0) {
  if (dep.isMuted()) return;
  const c = dep.ac();
  const buf = dep.noise();
  if (!c || !buf) return;
  const dur = 0.05 + Math.random() * 0.03;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = 360 + Math.random() * 220 + 140 * k; // 十三周目: 速いほど高い
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime((0.014 + Math.random() * 0.012) * (0.75 + 0.55 * nearHint) * (1 + 0.3 * k), t0 + 0.01); // 十三周目: 速いほど強い
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  // 三周目: 粒は群れの平均の位置 (panHint = 横のずれの平均, m) の方へ散る。
  // 乱数はその上に乗せるので、右で走る群れは右から聞こえる (絵と同じ方)
  const base = clamp(panHint / 9, -1, 1) * 0.55;
  const pan = c.createStereoPanner ? c.createStereoPanner() : null;
  if (pan) { pan.pan.value = clamp(base + (Math.random() * 2 - 1) * 0.3, -0.85, 0.85); f.connect(pan); pan.connect(g); }
  else f.connect(g);
  src.connect(f); g.connect(dep.master());
  src.start(t0); src.stop(t0 + dur + 0.05);
}

export function setCrowdSteps(n, dt, panHint = 0, nearHint = 0, wave = 0, speed = 0) {
  const nh = clamp(nearHint, 0, 1);
  const w = clamp(wave, -1, 1); // 十二周目: なだれの波のてっぺん/へこみ
  const k = clamp(speed / 9.8, 0, 1); // 十三周目: 群れの走りの速さ (走り 7.2・飛びつき 10)
  const c = dep.ac();
  if (!c) return;
  if (!crowdGain) {
    crowdSrc = c.createBufferSource();
    crowdSrc.buffer = dep.noise(); crowdSrc.loop = true;
    const f = c.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 420;
    crowdGain = c.createGain();
    crowdGain.gain.value = 0;
    crowdSrc.connect(f); f.connect(crowdGain);
    // 三周目: 床も群れの方へパンする (常設の panner)
    crowdPan = c.createStereoPanner ? c.createStereoPanner() : null;
    if (crowdPan) { crowdGain.connect(crowdPan); crowdPan.connect(dep.master()); }
    else crowdGain.connect(dep.master());
    crowdSrc.start();
    // 九周目: ザワザワの 2 層 (760 Hz の帯域)。人数の急な曲線で増えるので
    // 「少ない群れ = 遠いうなり・大勢 = 厚み」が耳でも読める。パンは 1 層目と共用
    crowdSrc2 = c.createBufferSource();
    crowdSrc2.buffer = dep.noise(); crowdSrc2.loop = true;
    const f2 = c.createBiquadFilter();
    f2.type = 'bandpass'; f2.frequency.value = 760; f2.Q.value = 0.6;
    crowdGain2 = c.createGain();
    crowdGain2.gain.value = 0;
    crowdSrc2.connect(f2); f2.connect(crowdGain2);
    crowdGain2.connect(crowdPan || dep.master());
    crowdSrc2.start();
  }
  // 十二周目: 波のてっぺんで床 +22%・ザワザワ +30% (ザワザワほど急な曲線なので
  // 波の crest で厚みが「波として」渡る)。十三周目: 速さで少しだけ膨らむ
  // (+10% / +18%)。speed 0 (既定) は従来どおり
  const bed = Math.pow(Math.min(n, 30) / 30, 0.75) * 0.055 * (1 + 0.3 * nh) * (1 + 0.22 * w) * (1 + 0.10 * k);
  crowdGain.gain.setTargetAtTime(bed, c.currentTime, 0.3);
  const bed2 = Math.pow(Math.min(n, 30) / 30, 1.5) * 0.035 * (1 + 0.3 * nh) * (1 + 0.30 * w) * (1 + 0.18 * k);
  crowdGain2.gain.setTargetAtTime(bed2, c.currentTime, 0.3);
  if (crowdPan) crowdPan.pan.setTargetAtTime(clamp(panHint / 9, -1, 1) * 0.5, c.currentTime, 0.3);
  crowdAcc += dt * crowdStepRate(n);
  while (crowdAcc >= 1) { crowdAcc -= 1; crowdTick(panHint, nh, k); }
}

// 負けの時の低いあ〜 (九周目): 帯域雑音が下へたがって息み + 下がる声 2 声。
// 歓声の裏返えしで、強みは歓声より小さい (うるさくしない)。game.js は
// 終わり (負け) で 1 回だけ呼ぶ
export function awwSound() {
  if (dep.isMuted()) return;
  const c = dep.ac();
  const buf = dep.noise();
  if (!c || !buf) return;
  const t0 = c.currentTime;
  const src = c.createBufferSource();
  src.buffer = buf; src.loop = true;
  const f = c.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = 520; f.Q.value = 0.7;
  f.frequency.setValueAtTime(520, t0);
  f.frequency.exponentialRampToValueAtTime(300, t0 + 1.1); // 下へたがって息む
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.038, t0 + 0.28);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.4);
  src.connect(f); f.connect(g); g.connect(dep.master());
  src.start(t0); src.stop(t0 + 1.5);
  for (let i = 0; i < 2; i++) { // 下がる声 2 声 (村の人の息)
    const o = c.createOscillator();
    const og = c.createGain();
    const f0 = 300 + Math.random() * 80;
    const at = t0 + 0.1 + i * 0.25;
    o.type = 'triangle';
    o.frequency.setValueAtTime(f0, at);
    o.frequency.exponentialRampToValueAtTime(f0 * 0.72, at + 0.6);
    og.gain.setValueAtTime(0.0001, at);
    og.gain.exponentialRampToValueAtTime(0.012, at + 0.1);
    og.gain.exponentialRampToValueAtTime(0.0001, at + 0.7);
    o.connect(og); og.connect(dep.master());
    o.start(at); o.stop(at + 0.8);
  }
}
