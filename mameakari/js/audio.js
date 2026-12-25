// audio.js - I09: WebAudio の効果音 (すべて合成音。外部の音源は使わない)。
// 音だけ担当。sim.js の計算も three.js の描画も触らない。
// AudioContext が無い環境 (node の smoke test など) では全部 no-op になる。
//
// 音の一覧:
//   pinPull   … ピンが抜ける「しゅっ」(抜けた瞬間の小さい「こっ」付き)
//   water/lava … 流れている間の環境音 (ループ。setLevels で強さ。
//                ゆっくりうねる LFO 付き = 常に同じノイズに見せない)
//   lavaDrip  … 溶岩がとろっと落ちる「とろっ」(小さい泡の音付き)
//   freeze    … 水と溶岩が固まる「じゅっ」(湯気のしっぽ付き・ART)
//   goldJingle … 宝がじゃらっと積もる (タイミングと音高が少し散らばる)
//   coin      … 宝がまめあかりに届く「ちりん」
//   win / lose … 成功 (やわらかい和音のしっぽ)・失敗 (わーはーのおどけ)
//   music      … I27: 蔵ごとの静かな曲 (setMusic / tickMusic。効果音より小さい)
// 同時に鳴らす数には上限 (MAX_VOICES) を置き、超えた音は黙って捨てる。
// マスターにゆっくりのコンプレッサー (音が多いとき割れない)。
// M キーで main.js が setEnabled(false) を呼ぶ。

let ctx = null;          // AudioContext (なければ null)
let master = null;       // マスターゲイン (M で 0 にする)
let musicGain = null;    // I27: 曲のまとめゲイン (効果音より小さい)
let noiseBuf = null;     // 使い回す 1 秒の白ノイズ
let enabled = true;
let activeVoices = 0;    // いま鳴っている一時的な音の数
const MAX_VOICES = 12;   // 同時に鳴らす数の上限
const lastAt = {};       // 音ごとのレート制限 (ctx の時刻)
let waterLoopGain = null;
let lavaLoopGain = null;

function now() { return ctx ? ctx.currentTime : 0; }

// 最初に人が触った時に呼ぶ (ブラウザの自動再生ポリシー対策)。
export function ensureAudio() {
  if (!ctx) {
    try {
      const AC = (typeof window !== 'undefined') &&
        (window.AudioContext || window.webkitAudioContext);
      if (AC) ctx = new AC();
    } catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') {
    try { ctx.resume(); } catch (e) { /* 無視 */ }
  }
  if (ctx && !master) {
    master = ctx.createGain();
    master.gain.value = enabled ? 1 : 0;
    // ゆっくりのコンプレッサー: 声が重なっても割れない (ART: やわらかい)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 3;
    comp.attack.value = 0.004; comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ctx.destination);
    musicGain = ctx.createGain();
    musicGain.gain.value = 0.8; // 曲は効果音より小さい (ART: 静かに)
    musicGain.connect(master);
    const len = Math.floor(ctx.sampleRate);
    noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1; // 音の種は関係ない (sim と無関係)
    startLoops();
  }
}

// M キー。false で全部黙る (ループの音も次の setLevels で 0 になる)。
export function setEnabled(on) {
  enabled = !!on;
  if (ctx && master) {
    master.gain.setTargetAtTime(enabled ? 1 : 0, now(), 0.02);
  }
}

// ------- 声の管理 (同時上限 + レート制限) -------
function voiceOk(name, minGap) {
  if (!ctx || !enabled || !master) return false;
  const t = now();
  if (minGap > 0 && lastAt[name] !== undefined && t - lastAt[name] < minGap) return false;
  if (activeVoices >= MAX_VOICES) return false;
  lastAt[name] = t;
  activeVoices++;
  return true;
}
function release(src) {
  src.onended = () => { activeVoices = Math.max(0, activeVoices - 1); };
}

// ------- 小さな組み立て道具 -------
// osc: f0 から f1 へ周波数を動かす短い音。
// f2 を渡すと 2 段のベンド (f0 → f1 → f2。おどけの「わーはー」に使う)。
function tone(type, f0, f1, dur, vol, at, f2) {
  if (!ctx) return;
  const t0 = now() + (at || 0);
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(Math.max(1, f0), t0);
  if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur * 0.72);
  if (f2) o.frequency.exponentialRampToValueAtTime(Math.max(1, f2), t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master);
  o.start(t0); o.stop(t0 + dur + 0.03);
  release(o);
}
// noise: フィルタを通したノイズの断片。
// atk > 0 なら「ゆっくり立ち上がって引く」包絡 (湯気に使う)。无ければ即立ち上がり。
function noiseHit(ftype, f0, f1, q, dur, vol, at, atk) {
  if (!ctx || !noiseBuf) return;
  const t0 = now() + (at || 0);
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = ftype; f.Q.value = q;
  f.frequency.setValueAtTime(Math.max(20, f0), t0);
  if (f1 && f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
  const g = ctx.createGain();
  if (atk && atk > 0) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  } else {
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  }
  src.connect(f); f.connect(g); g.connect(master);
  src.start(t0); src.stop(t0 + dur + 0.03);
  release(src);
}
// LFO: o を target (AudioParam) にゆっくり揺らす (流れの環境音を一定に見せない)
function lfo(target, freq, depth) {
  if (!ctx) return;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = 'sine';
  o.frequency.value = freq;
  g.gain.value = depth;
  o.connect(g); g.connect(target);
  o.start();
}

// ------- 流れの環境音 (ループ 2 本。強さは setLevels で) -------
function startLoops() {
  // 水: さらさらの bandpass ノイズ + ゆっくりうねる LFO (一定のノイズに見せない)
  waterLoopGain = ctx.createGain();
  waterLoopGain.gain.value = 0;
  const wsrc = ctx.createBufferSource();
  wsrc.buffer = noiseBuf; wsrc.loop = true;
  const wf = ctx.createBiquadFilter();
  wf.type = 'bandpass'; wf.frequency.value = 1300; wf.Q.value = 0.5;
  lfo(wf.frequency, 0.33, 420);   // 3 秒前後で高低がゆらぐ
  wsrc.connect(wf); wf.connect(waterLoopGain); waterLoopGain.connect(master);
  wsrc.start();
  // 溶岩: とろっと低い lowpass ノイズ + おそいうねり (とろっとした鼓膜)
  lavaLoopGain = ctx.createGain();
  lavaLoopGain.gain.value = 0;
  const lsrc = ctx.createBufferSource();
  lsrc.buffer = noiseBuf; lsrc.loop = true;
  const lf = ctx.createBiquadFilter();
  lf.type = 'lowpass'; lf.frequency.value = 170; lf.Q.value = 0.8;
  lfo(lf.frequency, 0.21, 55);    // 5 秒前後で低さがゆらぐ
  lsrc.connect(lf); lf.connect(lavaLoopGain); lavaLoopGain.connect(master);
  lsrc.start();
}

// 流れている水の粒と溶岩の粒の数 (0〜1 程度) を毎フレーム呼ぶ。
// 止まったら自然に 0 へ下がる (setTargetAtTime でなめらかに)。
export function setLevels(water, lava) {
  if (!ctx || !waterLoopGain || !lavaLoopGain) return;
  const t = now();
  const w = enabled ? Math.min(1, Math.max(0, water)) * 0.14 : 0;
  const l = enabled ? Math.min(1, Math.max(0, lava)) * 0.11 : 0;
  waterLoopGain.gain.setTargetAtTime(w, t, 0.15);
  lavaLoopGain.gain.setTargetAtTime(l, t, 0.15);
}

// ------- 一時的な効果音 -------

// ピンが抜ける: 「しゅっ」(高いノイズが下へ滑って出る)。
// 2 周目: 抜けた瞬間の小さい「こっ」(低い短い音) を足して、
// 棒が抜ける手応えを分かりやすくした (声は 3。暴れない)。
// I31: step = 続けて抜いた数 (1.6 秒以内なら増える)。連続するほど
// 「しゅっ」が 1 全音ずつ上に上がる (最大 6 段 = 1 オクターブ)。
// 続けて抜くと音階のように上がって、楽しくなる。step があっても声は 4 声まで。
export function pinPull(step = 0) {
  if (!voiceOk('pin', 0.05)) return;
  const n = Math.min(6, Math.max(0, step | 0));
  const m = Math.pow(2, n * 2 / 12); // 1 全音ずつ
  tone('sine', 300, 170, 0.045, 0.055, 0); // 「こっ」(抜けた瞬間の手応え)
  noiseHit('highpass', 3800 * m, 700 * m, 0.8, 0.13, 0.16, 0);
  tone('square', 620 * m, 260 * m, 0.07, 0.05, 0);
  // I31: 連続のときだけ、小さく上がる「ちりん」のしっぽ (静かに)
  if (n > 0) tone('sine', 1240 * m, 1240 * m, 0.05, 0.03 + Math.min(4, n) * 0.008, 0.05);
}

// 溶岩がとろっと落ちる: 「とろっ」(低い音がゆっくり沈む + 小さいplop)
// 2 周目: とろっと落ちたあとの小さい「ぷこ」(泡) を足す。声は 3。
export function lavaDrip() {
  if (!voiceOk('drip', 0.30)) return;
  tone('sine', 240, 65, 0.24, 0.13, 0);
  noiseHit('lowpass', 500, 120, 1.0, 0.12, 0.07, 0.02);
  const f = 120 + Math.random() * 70; // 泡は毎回少し違う高さ (音の種だけ)
  tone('sine', f, f * 1.6, 0.08, 0.05, 0.13);
}

// 固まる: 「じゅっ」(ノイズが上から下へ素早く + 低いすい)
// 2 周目: ART の「湯気が上がる」に合わせて、高い湯気のしっぽを足した
// (ゆっくり立ち上がって静かに引く)。声は 3。
export function freeze() {
  if (!voiceOk('freeze', 0.12)) return;
  noiseHit('lowpass', 2200, 140, 0.7, 0.26, 0.12, 0);
  tone('sine', 480, 110, 0.2, 0.08, 0.01);
  noiseHit('highpass', 5200, 7600, 0.5, 0.55, 0.045, 0.07, 0.2); // 湯気 (swell)
}

// 宝がじゃらっと積もる: 高い短い音が 3 回、少しずれて散らばる。
// 2 周目: タイミングにも小さいばらつきを足して「じゃらっと」を散らした。
export function goldJingle() {
  if (!voiceOk('jingle', 0.10)) return;
  const base = 1900 + Math.random() * 500;
  const j = () => Math.max(0, (Math.random() - 0.5) * 0.03); // ±15 ms の散らばり
  tone('triangle', base, base * 0.98, 0.07, 0.055, j());
  tone('sine', base * 1.31, base * 1.29, 0.06, 0.045, 0.035 + j());
  tone('sine', base * 1.62, base * 1.60, 0.05, 0.04, 0.07 + j());
}

// 宝がまめあかりに届く: 「ちりん」
export function coin() {
  if (!voiceOk('coin', 0.06)) return;
  tone('sine', 1250, 1250, 0.07, 0.10, 0);
  tone('sine', 1870, 1870, 0.05, 0.05, 0.02);
}

// 成功: 明るい 3 音 (arpeggio)。setTimeout ではなく ctx の時刻でずらす。
// 2 周目: 最後の音の上にやわらかい和音 (A メジャー) を長く重ねた。
// 声は 5 (上限 12 のうち 4 割。成功は 1 面に 1 回だけなので余裕がある)。
export function win() {
  if (!voiceOk('win', 0.5)) return;
  tone('sine', 660, 660, 0.12, 0.13, 0);
  tone('sine', 880, 880, 0.12, 0.13, 0.11);
  tone('sine', 1320, 1320, 0.26, 0.13, 0.22);
  tone('sine', 880, 880, 0.75, 0.05, 0.30);  // 和音のしっぽ (静かに長く)
  tone('sine', 1100, 1100, 0.75, 0.04, 0.30);
}

// I25: いたずら者が消える: 「ぽん」(やわらかいノイズの puff + 小さい下降音)。
// 爆発ではなく「ふっ」で消える感じ (ART: こわくしない)。
export function poof() {
  if (!voiceOk('poof', 0.12)) return;
  noiseHit('lowpass', 900, 180, 0.6, 0.22, 0.10, 0);
  tone('sine', 300, 140, 0.16, 0.06, 0);
}

// 失敗: おどけた音 (ART: けがではなく「おっとん」の感じ)。
// 2 周目: 2 音目を「わーはー」の 2 段ベンド (下って少しはねる) にし、
// 低い「ぶぉ〜」のしっぽ (最後はねる) を足した。声は 3。
export function lose() {
  if (!voiceOk('lose', 0.5)) return;
  tone('triangle', 330, 300, 0.2, 0.11, 0);
  tone('triangle', 220, 150, 0.34, 0.11, 0.16, 178); // わーはー
  tone('sine', 110, 92, 0.55, 0.055, 0.22, 104);     // 低いしっぽ (はね付き)
}

// ------- I27: 蔵ごとの静かな曲 -------
// 短い曲を蔵ごとに少し変える (根音・音階・速さ・波形・響き)。効果音より小さい。
// 鳴らし方は「先書きスケジューラ」: main.js の frame から毎フレーム tickMusic()
// を呼び、ctx の時刻の 0.8 秒先まで音符を積む。setInterval は使わない
// (node の検査でも currentTime を進めるだけで検査できる形にする)。
// 曲は MAX_VOICES の数に入れない (静かで、鳴り足りないことがない方がよい)。
const MUSIC_THEMES = {
  // 蔵1 苔の蔵: のんびりした 5 音音階 (メジャー pentatonic)。すずしい正弦波。
  1: { root: 220.0,  scale: [0, 2, 4, 7, 9],     step: 0.55, wave: 'sine',     decay: 1.7, vol: 0.040, drone: 110.0,  rest: 0.16 },
  // 蔵2 氷室の蔵: 高く疏らな 5 音音階 (マイナー pentatonic)。長い残響の三角波。
  2: { root: 329.6,  scale: [0, 3, 5, 7, 10],    step: 0.74, wave: 'triangle', decay: 2.3, vol: 0.032, drone: 164.8,  rest: 0.30 },
  // 蔵3 からくりの蔵: 機械のようにはっきり (很小的音階)。短く硬い音。
  3: { root: 246.9,  scale: [0, 2, 5, 7, 10],    step: 0.33, wave: 'square',   decay: 1.0, vol: 0.018, drone: 123.5,  rest: 0.10 },
  // 蔵4 砂時計の蔵: 6 音音階、中速。さあさらな正弦波。
  4: { root: 261.6,  scale: [0, 2, 4, 5, 7, 9],  step: 0.44, wave: 'sine',     decay: 1.9, vol: 0.036, drone: 130.8,  rest: 0.20 },
  // 蔵5 火の山の蔵: 低くおそい (マイナー的)。深い正弦波と低い響き。
  5: { root: 146.8,  scale: [0, 1, 5, 7, 8],     step: 0.88, wave: 'sine',     decay: 2.5, vol: 0.042, drone: 73.4,   rest: 0.26 },
};

let music = null; // { place, theme, nextAt, phrase, idx, rng, phraseNo }

// 曲の種 (sim の乱数とは別。音なので結果に影響しない)
function musicRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// 一小節分の旋律を作る (-1 = 休み)。ランダムウォークで、上がりすぎない。
function makePhrase(theme, rng) {
  const n = 8;
  const out = [];
  let cur = 2 + Math.floor(rng() * 3); // 中間のあたりから
  const span = theme.scale.length * 2; // 2 オクターブまで
  for (let i = 0; i < n; i++) {
    if (rng() < theme.rest) { out.push(-1); continue; }
    const d = [-2, -1, -1, 0, 1, 1, 2][Math.floor(rng() * 7)];
    cur = Math.max(0, Math.min(span - 1, cur + d));
    out.push(cur);
  }
  return out;
}

function musicNote(freq, at, dur, vol, wave) {
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = wave;
  o.frequency.setValueAtTime(freq, at);
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(vol, at + 0.025);
  g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(g); g.connect(musicGain);
  o.start(at); o.stop(at + dur + 0.05);
}

function scheduleMusicNote(at) {
  const th = music.theme;
  if (music.idx >= music.phrase.length) {
    // 一小節おわったら、少し休んで次の一小節へ (種は面ごとに同じ順で)
    music.phraseNo++;
    music.phrase = makePhrase(th, music.rng);
    music.idx = 0;
    music.nextAt = at + th.step * (2 + music.rng() * 2);
    return;
  }
  const k = music.phrase[music.idx];
  music.idx++;
  if (k >= 0) {
    const oct = Math.floor(k / th.scale.length);
    const semi = th.scale[k % th.scale.length] + oct * 12;
    const freq = th.root * Math.pow(2, semi / 12);
    musicNote(freq, at, th.step * th.decay, th.vol, th.wave);
    // 一小節の頭には低い響きを 1 回 (静かに)
    if (music.idx === 1) {
      musicNote(th.drone, at, th.step * th.decay * 2.2, th.vol * 0.55, 'sine');
    }
  }
  music.nextAt = at + th.step;
}

// 曲の切り替え。place 0 (または無い蔵) で止まる。同じ蔵なら鳴り続ける。
export function setMusic(place) {
  if (!place || !MUSIC_THEMES[place]) { music = null; return; }
  if (music && music.place === place) return;
  const th = MUSIC_THEMES[place];
  music = {
    place, theme: th,
    nextAt: 0,
    phrase: makePhrase(th, musicRng(place * 7919 + 13)),
    idx: 0, phraseNo: 0,
    rng: musicRng(place * 104729 + 7),
  };
}

// 毎フレーム呼ぶ (main.js の frame)。ctx が無ければ何もしない。
export function tickMusic() {
  if (!ctx || !musicGain || !music || !enabled) return;
  const t = now();
  if (music.nextAt === 0) music.nextAt = t + 0.25;
  // 遅れ (タブが隠れていた・M で止めていた) なら now に合わせ直す
  if (music.nextAt < t - 1.0) music.nextAt = t + 0.1;
  let guard = 0;
  while (music.nextAt < t + 0.8 && guard++ < 32) {
    scheduleMusicNote(music.nextAt);
  }
}

// 検査用 (browser では使わない)。node の smoke/audio 検査から見る。
export const __i27Test = {
  themes: MUSIC_THEMES,
  state: () => (music ? { place: music.place, phraseNo: music.phraseNo, idx: music.idx } : null),
  gain: () => (musicGain ? musicGain.gain.value : 0),
};
