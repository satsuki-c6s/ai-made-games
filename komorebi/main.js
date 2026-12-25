// こもれび村のごちそう牧場 - 第1回 (土台)
// 昼の草地・光と影・追従カメラ・歩く主人公・切る木・木材置き場・柵 pad・タイトル・step(dt)・window.__game
import * as THREE from 'three';

// ================= 設定 =================
const CFG = {
  playerSpeed: 4.2,
  carryMax: 10,
  chopTime: 1.1,        // 1 本切る秒数
  treeRegrow: 20,       // 切り株が生え直す秒数
  saplingGrow: 3.5,     // 芽が育つ秒数
  depositInterval: 0.1, // 置き場への降ろし間隔
  buildInterval: 0.28,  // 建てる場所への運搬間隔
  worldRadius: 50,
  fenceNeedWood: 8,
  meatInterval: 6,     // 出口に肉が出る間隔 (秒)
  meatCap: 6,          // 出口にたまる肉の上限
  animalsPerHut: 2,    // 小屋 1 軒で増える動物
  collectInterval: 0.3,// 肉を背中に積む間隔
  cookInterval: 3,     // 加工場で 1 品料理になる秒数
  kitchenDeposit: 0.25,// 加工場に肉を置く間隔
  kitchenPickup: 0.3,  // できた料理を背中に積む間隔
  shopDeposit: 0.3,    // 店の棚に料理を置く間隔
  sellInterval: 3,     // 列の客に 1 品売る秒数
  dishPrice: 6,        // 1 品の値段
  customerInterval: 4, // 客が 1 人来て列を作る間隔
  queueCap: 5,         // 列の上限
  customerCap: 10,     // 画面にいる客の上限
  // 雇う
  hireBase: 15,        // 1 人目の値段
  hireStep: 10,        // 雇うたびに上がる値段
  hireMax: 3,          // 同じ仕事を雇える人数
  workerSpeed: 3.2,    // 雇った人の歩く速さ
  lumberCarry: 6,      // 木を切る人が背中に積める数
  workerCarry: 6,      // 世話 / 加工する人が背中に積める数
  payInterval: 0.2,    // 雇う場所にお金を払う間隔
};

const COLORS = {
  sky: 0xaee1f9, grass: 0x7cbf4e, dirt: 0xc49a6c,
  trunk: 0x8a5a33, leaf: [0x4faf5a, 0x5cbf63, 0x67c96b, 0x8fd977, 0x3f9e57],
  wood: 0xb07a42, fence: 0xc89b62,
  houseWall: 0xf5e6c8, houseRoof: 0xe0654a, door: 0x8a5a33,
  mark: 0xffd76e, markRing: 0xe8a33d,
  hat: 0x3fa14f, body: 0xf2e3c1, blade: 0xc9ccd1, scarf: 0xe0654a,
  wool: 0xf6eeda, face: 0xf0d8b8, ear: 0xf0b0bc,
  meat: 0xe08a72, meatLight: 0xf6d3c2, hutRoof: 0xd98f3e,
  kitchenRoof: 0xcf7a45, plate: 0xf7f3ea, food: 0xe8963c,
};

// 付き影の 色 (I10)。建てる時 (モジュール評価の 途中も 含む) に
// 記録する 配列と 一緒に 先に 置いて おく (TDZ を 避けるため)。
// I10 3周目: 付き影を すこし だけ 濃く (地面に 座って 見える 輪を ちゃんと 読む)。
const TINT_BUILD = new THREE.Color(0x162113); // 建物 (いちばん 濃い)
const TINT_TREE = new THREE.Color(0x263920);  // 木 (中)
const TINT_MOVE = new THREE.Color(0x324429);  // 動く物 (うすい)
const TINT_SEAT = new THREE.Color(0x1a2715);  // 足元の 座る核 (I29 3周目: 動く物の 真下)
const fencePostSpots = []; // 柵の 支柱の 場所
const muraPropSpots = [];  // 村の 装飾の 小さい 立つ物 { x, z, r, tint }

// ================= 状態 =================
const S = {
  phase: 'title', // title | play | paused
  time: 0,
  wood: 0, money: 0, animals: 0,
  penOut: 0, // 柵の出口にたまっている肉
  kitchenIn: 0, // 加工場で待っている肉
  kitchenOut: 0, // 加工場でできて置いてある料理
  shelf: 0, // 店の棚に置いてある料理
  carry: { wood: 0, meat: 0, dish: 0 },
  totals: { wood: 0, meat: 0, dish: 0, sold: 0, earned: 0 },
  workers: { lumber: 0, rancher: 0, cook: 0, seller: 0 },
};
// M で切り替え (音のオン/オフ)。I30 3周目: 開き直しても 覚える
// (別の 小さい 蔵に 書く。保存の 本体とは 別なので 検査値の 仕組みに 影響しない)。
const SOUND_KEY = 'komorebi-mura-sound-v1';
let soundOn = true;
try { if (localStorage.getItem(SOUND_KEY) === '0') soundOn = false; } catch (e) { /* 読めなくても オン */ }

// ================= 音 (WebAudio) =================
// 音は 全部 合成する (外部の音ファイルは 使わない・RULES どおり)。
// - 同時に鳴らす数に 上限 (MAX_VOICES) を 付ける。
// - 種類ごとに 最小間隔を 設けて、 storm を 避ける。
// - AudioContext は 初めの 操作 (Enter/クリック/M) で 作る (自動再生の 決まり)。
// - window.AudioContext が 無い環境 (node の 試し など) では 何もしない。
// I15 2周目 (第51回):
// - **場所ごとの 音**: 鳴らす 場所 (木・柵・加工場…) と 主人公の 距離で
//   音量と パン (左右) を 変える。遠い 木が 倒れると 小さく・倒れる 方へ 寄る。
// - **やわらかい 収束と 広がり**: master の 前に コンプレッサーを 1 個
//   (重なる音が 割れない)。効果音は 小さな 残響 (delay 0.11 秒・
//   フィードバック 0.22・wet 0.12) を 通って「森の 外」の 広がりが出る。
//   うたは 残響なし (musicGain → ローパス → master へ 直結。I25 2周目)。
// - **同じ音が robot に ならない**: 効果音は 毎回 ごく很小さな 高さの
//   揺れ (±2%・雑音は ±8%) を 受ける (うたは 揺らさない・旋律が ぶれない)。
// - **同時上限は 「音の 出来事」 単位**: 1 回の sXxx が 1 件 (最大 3 音)。
//   MAX_VOICES = 8 件 = osc は 最大 24 個 (従来の 音数上限と 同じ数)。
const MAX_VOICES = 8;
let audioCtx = null, masterGain = null, noiseBuf = null;
let sfxBus = null, compNode = null, delayNode = null;
const voiceEnds = [];  // 鳴っている音の 出来事 (終わり時刻)
const soundLast = {};  // 種類ごとの 最後 の 鳴った時刻
const sfxLog = [];     // 直近の 効果音 (試し用: 名前と パンと 音量・直近 400 件)

function ensureAudio() {
  if (audioCtx) return audioCtx;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
    masterGain = audioCtx.createGain();
    masterGain.gain.value = 0.4;
    // やわらかい 収束 (重なる音が 割れない)。無い環境は そのまま 繋ぐ。
    if (typeof audioCtx.createDynamicsCompressor === 'function') {
      compNode = audioCtx.createDynamicsCompressor();
      if (compNode.threshold) compNode.threshold.value = -20;
      if (compNode.knee) compNode.knee.value = 18;
      if (compNode.ratio) compNode.ratio.value = 3;
      if (compNode.attack) compNode.attack.value = 0.004;
      if (compNode.release) compNode.release.value = 0.16;
      masterGain.connect(compNode); compNode.connect(audioCtx.destination);
    } else {
      masterGain.connect(audioCtx.destination);
    }
    // 効果音の バス (残響の 送りに 使う)。うたは musicGain から master へ 直結。
    sfxBus = audioCtx.createGain();
    sfxBus.gain.value = 1;
    sfxBus.connect(masterGain);
    if (typeof audioCtx.createDelay === 'function') {
      delayNode = audioCtx.createDelay(0.5);
      delayNode.delayTime.value = 0.11;
      const fb = audioCtx.createGain();
      fb.gain.value = 0.22;
      const wet = audioCtx.createGain();
      wet.gain.value = 0.12;
      sfxBus.connect(delayNode);
      delayNode.connect(fb); fb.connect(delayNode);
      delayNode.connect(wet); wet.connect(masterGain);
    }
  } catch (e) { audioCtx = null; }
  return audioCtx;
}

function unlockAudio() {
  const ctx = ensureAudio();
  // I30 2周目: 一時停止の 間 (paused) は 起こさない。止まった 音を
  // 再生する 操作 (M) で 村が 蘇らない ように (つづける 時だけ setPhase が 起こす)。
  if (ctx && ctx.state === 'suspended' && S.phase !== 'paused') {
    try { ctx.resume(); } catch (e) { /* 次まで 待つ */ }
  }
}

// 鳴らしてよいか: 音オフ / 同時上限 (出来事 単位) / 種類ごとの間隔。
// 通ったら voiceEnds に 1 件 (この 出来事・dur 秒) を 足す。
function soundGate(name, gap, dur) {
  if (!soundOn) return false;
  const ctx = ensureAudio();
  if (!ctx) return false;
  if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) { /* 次まで 待つ */ } }
  const now = ctx.currentTime;
  for (let i = voiceEnds.length - 1; i >= 0; i--) if (voiceEnds[i] <= now) voiceEnds.splice(i, 1);
  if (voiceEnds.length >= MAX_VOICES) return false;
  if (soundLast[name] !== undefined && now - soundLast[name] < gap) return false;
  soundLast[name] = now;
  voiceEnds.push(now + dur);
  return true;
}

// 鳴らした 出来事 を 記録する (試しと 点検の 手で 追える。直近 400 件)
function sfxNote(name, pan, gain, big) {
  sfxLog.push({ name, pan: +pan.toFixed(3), gain: +gain.toFixed(3), big: !!big });
  if (sfxLog.length > 400) sfxLog.shift();
}

// 場所ごとの 音 (I15 2周目): 音の 場所 (x,z) と 主人公の 距離で
// パン (左右・画面の 右が +) と 音量 (遠いほど 小さい) を 決める。
// 座標が 無ければ 真ん中・フル音量 (主人公の 足もと)。
function sfxSpatial(x, z) {
  if (x === undefined || x === null) return { pan: 0, gain: 1 };
  const dx = x - player.x, dz = z - player.z;
  const d = Math.hypot(dx, dz);
  const pan = Math.max(-0.65, Math.min(0.65, dx / 14));
  const gain = d <= 6 ? 1 : Math.max(0.25, 1 - (d - 6) / 30);
  return { pan, gain };
}

// ごく很小さな 揺れ (同じ音が robot に ならない用。うたは 使わない)
function jit(v, amt = 0.02) { return v * (1 + (Math.random() * 2 - 1) * amt); }

// 1音 (osc + 環境)。at は 今から 何秒後か。
// dest/counted は うた 用: うた は musicGain へ 繋ぎ、voiceEnds に 数えない
// (効果音の 同時上限 MAX_VOICES を うたが 塞がないため)。
// pan は 左右 (I15 2周目)。StereoPanner が 無い環境では 無視される。
function playTone(freq, freqEnd, dur, type, peak, at = 0, dest = null, counted = true, pan = 0) {
  const ctx = audioCtx;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd && freqEnd !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqEnd), t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + Math.min(0.02, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  const out = dest || masterGain;
  if (pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(out);
  } else {
    g.connect(out);
  }
  osc.start(t0); osc.stop(t0 + dur + 0.02);
  if (counted) voiceEnds.push(t0 + dur);
}

// 雑音 (木くず・土の ドスン に)
function playNoise(dur, filterType, freq, q, peak, at = 0, pan = 0, counted = true) {
  const ctx = audioCtx;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = filterType; f.frequency.value = freq; f.Q.value = q || 1;
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g);
  const out = sfxBus || masterGain;
  if (pan && typeof ctx.createStereoPanner === 'function') {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p); p.connect(out);
  } else {
    g.connect(out);
  }
  src.start(t0); src.stop(t0 + dur + 0.02);
  if (counted) voiceEnds.push(t0 + dur);
}

// 効果音用の 包み (sfxBus へ・很小さな 揺れ付き・pan 付き)
function sfxTone(freq, freqEnd, dur, type, peak, at = 0, pan = 0) {
  playTone(jit(freq), freqEnd ? jit(freqEnd) : freqEnd, dur, type, peak, at, sfxBus || masterGain, false, pan);
}
function sfxNoise(dur, filterType, freq, q, peak, at = 0, pan = 0) {
  playNoise(dur, filterType, jit(freq, 0.08), q, peak, at, pan, false);
}

// --- 8 つの 音 (I15 2周目: 場所つき・1 件 最大 3 音) ---
function sChop(x, z, combo = 0) { // 切る: 木の「トク」(きしみ + 高い 弾け + 低い 打つ音)
  // I24 2周目: 続けて切ると 音が slightly 高く 明瞭に (リズムが 耳でも 伝わる)
  if (!soundGate('chop', 0.22, 0.14)) return;
  const k = 1 + Math.min(combo, 5) * 0.045;
  const { pan, gain } = sfxSpatial(x, z);
  sfxNoise(0.05, 'bandpass', 950 * k, 1.3, 0.5 * gain, 0, pan);
  sfxNoise(0.028, 'highpass', 2800 * k, 1, 0.15 * gain, 0.005, pan);
  sfxTone(150 * k, 88 * k, 0.09, 'triangle', 0.34 * gain, 0, pan);
  sfxNote('chop', pan, gain);
}
function sTreeFall(x, z) { // 木が倒れる: キイ → 葉の 沙 → ドスン
  if (!soundGate('fall', 0.3, 0.62)) return;
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(250, 68, 0.3, 'sawtooth', 0.09 * gain, 0, pan);
  sfxNoise(0.2, 'lowpass', 240, 0.8, 0.5 * gain, 0.3, pan);
  sfxTone(100, 42, 0.3, 'sine', 0.5 * gain, 0.3, pan);
  sfxNote('fall', pan, gain);
}
function sLoad() { // 積む: 高い「ぷよん」(上へ 軽やかに・倍音の きらり)
  if (!soundGate('load', 0.14, 0.12)) return;
  sfxTone(520, 790, 0.09, 'sine', 0.22);
  sfxTone(1040, 1580, 0.07, 'sine', 0.06, 0.012);
  sfxNote('load', 0, 1);
}
function sDrop(amp = 1, x, z) { // 降ろす: 低い「ぽとん」+ おさまる 小さな 反動
  if (!soundGate('drop', 0.14, 0.16)) return;
  const a = Math.min(amp, 1.8);
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(400, 235, 0.09, 'sine', 0.22 * a * gain, 0, pan);
  sfxNoise(0.04, 'lowpass', 500, 1, 0.12 * a * gain, 0, pan);
  sfxTone(300, 260, 0.05, 'sine', 0.06 * a * gain, 0.06, pan);
  // I24 2周目: 大批量的な 降ろし (4 品以上) は 低い 温かい 一打が 足されて
  // 「音が上がる」が 厚みまで 伝わる
  if (a >= 1.35) sfxTone(196, 147, 0.14, 'sine', 0.09 * a * gain, 0.02, pan);
  // I24 3周目: とても 大批量的な 降ろし (7 品以上)には やわらかい 「とん・ぽん」
  // (音が 上がるのが 厚みだけじゃなく 高さでも 伝わる)
  if (a >= 1.55) {
    sfxTone(262, 262, 0.07, 'sine', 0.05 * a * gain, 0.05, pan);
    sfxTone(330, 330, 0.09, 'sine', 0.05 * a * gain, 0.11, pan);
  }
  sfxNote('drop', pan, gain, a >= 1.35);
}
// まとめて降ろすほど 音が上がる (8 品で 約 1.7 倍)
function burstAmp(n) { return 1 + Math.min(n, 8) * 0.09; }
// I24 2周目: 大批量的な 降ろしの 時だけ 砂埃が 立つ (音の 可視の 伴い物)
// I24 3周目: とても 多い時 (6 品以上)は 砂埃が 輪になって 立つ
// (音の 重たさが 目にも 伝わる。粉の 数も 1 つ 足す)
function burstStartFx(n, x, z) {
  if (n >= 4) spawnPuff(x, 0.3, z);
  if (n >= 6) { spawnDustRing(x, z, 6); spawnPuff(x, 0.35, z); }
}
function sPop(x, z) { // 建つ「ぽん」(肉が 出る ぽんにも): 上 → 下 + 低い だん
  if (!soundGate('pop', 0.15, 0.26)) return;
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(170, 540, 0.07, 'sine', 0.4 * gain, 0, pan);
  sfxTone(540, 300, 0.16, 'sine', 0.25 * gain, 0.07, pan);
  sfxTone(120, 62, 0.13, 'sine', 0.16 * gain, 0.02, pan);
  sfxNote('pop', pan, gain);
}
function sDish(x, z) { // 品物が出る: 高い「ピン」(3 倍音まで)
  if (!soundGate('dish', 0.2, 0.34)) return;
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(1318, 1318, 0.3, 'sine', 0.15 * gain, 0, pan);
  sfxTone(1975, 1975, 0.22, 'sine', 0.08 * gain, 0.03, pan);
  sfxTone(2637, 2637, 0.16, 'sine', 0.035 * gain, 0.05, pan);
  sfxNote('dish', pan, gain);
}
function sCoin() { // 売れる: コインの「チャリン」(やさしい 3 音・角波ではなく 三角波)
  if (!soundGate('coin', 0.15, 0.26)) return;
  sfxTone(1568, 1560, 0.09, 'triangle', 0.12);
  sfxTone(2093, 2080, 0.15, 'triangle', 0.11, 0.075);
  sfxTone(4186, 4186, 0.06, 'sine', 0.03, 0.075);
  sfxNote('coin', 0, 1);
}
function sGold(x, z) { // 金色の木: 明るい「キュルン」
  if (!soundGate('gold', 0.3, 0.24)) return;
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(880, 1318, 0.12, 'sine', 0.13 * gain, 0, pan);
  sfxTone(1318, 1760, 0.16, 'sine', 0.09 * gain, 0.06, pan);
  // I24 3周目: 高い 音が 1 つ 足されて 「キュルン」が きらりと 鳴る
  sfxTone(1760, 2093, 0.18, 'sine', 0.06 * gain, 0.12, pan);
  sfxNote('gold', pan, gain);
}
function sHire(x, z) { // 雇う: 小さい 3 音の fanfare
  if (!soundGate('hire', 0.5, 0.42)) return;
  const { pan, gain } = sfxSpatial(x, z);
  sfxTone(523, 523, 0.13, 'triangle', 0.2 * gain, 0, pan);
  sfxTone(659, 659, 0.13, 'triangle', 0.2 * gain, 0.1, pan);
  sfxTone(784, 784, 0.2, 'triangle', 0.22 * gain, 0.2, pan);
  sfxNote('hire', pan, gain);
}

// 試し用 (test/sound2.mjs など): 直近の 効果音と 音の 状態。
// debug は 6 キー 規約の まま (named export)。
export function sfxEvents() { return sfxLog.slice(); }
export function audioState() {
  return {
    on: soundOn,
    ctx: !!audioCtx,
    running: audioCtx ? audioCtx.state : null,
    bus: !!sfxBus,
    compressor: !!compNode,
    delaySend: !!delayNode,
    maxVoices: MAX_VOICES,
    activeVoices: voiceEnds.length,
  };
}
export { sfxSpatial };

// ================= うた (短い のどかな 曲・I25) =================
// I25 2周目 (第61回):
// - **曲が 2 段 (A/B) に なった**: 16 拍 (約 10 秒) だっ のを 32 拍 (約 20 秒) に。
//   A 段 (上へ 昇って 高い 处以で 休む) の あとの B 段 (低い 所から 始め
//   着地して 休む) で、ぐるり 一周 する と 話の ように 上下する。
//   10 秒で 頭打ち だった のが 20 秒に 延び、同じ 4 小節の 繰り返しでは ない。
// - **句の 強弱**: 小節の 頭 (8 拍ごと) を slightly 強めに (peak 0.5)、
//   うしろは 0.44。のどかな 呼吸が 出る (明滅では ない)。
// - **あたたかい 低域**: うた の バスに やわらかい ローパス (2600 Hz) を 掛けた。
//   「村の 遠く」の 広がり になり、効果音 (こもる 残響つき) と の 差も 出る。
// - **根音が 動く**: 小節の 頭 (根音) と 真ん中 (5 度) の 2 歩。前の回は
//   1 小節に 1 音 だっ のが 半々 に。
// - **琴が 上行下落**: 裏拍の 分散が [0,1,2,1] の 山なりに (前は 3 音の 巡回)。
// - **鈴が 2 種**: G6 (小節の 頭) と やわらかい C7 (小節の 真ん中より 後ろ)。
// - **かなる 声は やわらかく** (peak 0.2 → 0.16): 旋律に 混ざって 厚く なるだけ。
// - 村が 広がる (expand の pad が 建つ) ほど 楽器が 増える:
//     0: うた (三角波) / 1+: 低い 根音 / 2+: 琴の やすらぎ / 3+:高い 鈴 / 4+: かなる 声
// - 効果音より 小さい: musicGain (0.5) × masterGain (0.4) に ローパス まで。
//   うた の peak は 0.05〜0.5 で、効果音 (peak 0.4〜0.55 が master へ 直結) より
//   常に 小さい。
// - M で 消せる (soundOn を 共用)。オフに した 瞬間 は musicGain が 0 になり、
//   予約済みの 音も すぐ 消える。
// - 予約は 0.6 秒の lookahead を step の中で行う。早送り (advance) では
//   AudioContext の 時間が 進まないため storm が 起きない。
// - paused や 効果音オフの 間 は 予約しない (再開時に  now へ 同期し直す)。
// I25 3周目 (第95回) — 前の周より一段良く:
// - **曲が 展開する**: 2 周目ループの B 段が B' (続き) に 差し替わる。
//   一段 上がって (G5 まで) から B4 (493.88・A/B に 無い音) を 経て 静かに
//   降りる。同じ 20 秒の 丸め 繰り返しでは なく、2 周で 「話の 続き」になる。
// - **B 段の 進行が 違う**: 和音は 8 小節 (A: C-Am-F-G / B: C-G-Am-C)。
//   B は 着地して A の 頭へ 戻る (前の周は A と 同じ 4 小節の 巡りだった)。
// - ** pad の 楽器が 足わる (2 段目)**: 小節の 頭に やわらかい 3 音の pad
//   (長い 立ち上がり・很小的さ)。歌の 下に 厚みだけが 乗る。
// - **さらさらの 沙 (4 段目)**: 裏拍に ごく 很小的さの highpass 雑音。
//   琴と 一緒に 揺れが 乗って、村が にぎしい 形象に なる。
// - **句の 呼吸が 深くなった**: 小節の 後ろ (6 拍め) を さらに やわらかく
//   (0.44 → 0.40)。强弱が 「頭 strong・後ろ soft・最後 breath」に。
// - 音量は 无変更 (musicGain 0.5 × ローパス 2600 Hz)。pad/沙は
//   musicGain 経由なので 効果音より 常に 小さい。M で 消せる (无変更)。
const MUSIC_BEAT = 0.62;
const MUSIC_LEVEL = 0.5;
let musicGain = null, musicFilter = null, musicNext = 0, musicBeat = 0, musicLoop = 0;
// A 段: E5 G5 A5 G5 | E5 D5 C5 D5 | E5 G5 A5 C6 | A5 G5 E5 (休)
// B 段: C5 D5 E5 D5 | C5 A4 G4 (休) | A4 C5 D5 E5 | G5 E5 C5 (休)
// (B は 低い 所から 始まって 着地し、A の 頭 (E5) へ 自然に 戻る)
const MELODY_A = [659.25, 783.99, 880, 783.99, 659.25, 587.33, 523.25, 587.33,
                  659.25, 783.99, 880, 1046.5, 880, 783.99, 659.25, 0];
const MELODY_B = [523.25, 587.33, 659.25, 587.33, 523.25, 440, 392, 0,
                  440, 523.25, 587.33, 659.25, 783.99, 659.25, 523.25, 0];
// B' (2 周目ループの 続き): 一段 上がって (G5) から B4 を 経て 降りる。
// B4 (493.88) は A/B に 無い音 (続きの しるし)。最后は 休して A の 頭へ。
const MELODY_B2 = [523.25, 587.33, 659.25, 783.99, 880, 0, 783.99, 659.25,
                   587.33, 523.25, 493.88, 523.25, 587.33, 659.25, 0, 0];
// 8 小節の 進行。A 段 (0-3): C - Am - F - G。B 段 (4-7): C - G - Am - C
// (G から Am へ 離れて から C へ 着地し、A の 頭 (E5) へ 戻る)。
const CHORD_BASS = [130.81, 110.0, 174.61, 196.0, 130.81, 98.0, 110.0, 130.81];
const CHORD_FIFTH = [196.0, 164.81, 130.81, 146.83, 196.0, 146.83, 164.81, 196.0];
const CHORD_TONES = [
  [261.63, 329.63, 392.0], // C
  [220.0, 261.63, 329.63], // Am
  [261.63, 349.23, 440.0], // F
  [246.94, 293.66, 392.0], // G
  [261.63, 329.63, 392.0], // C
  [246.94, 293.66, 392.0], // G
  [220.0, 261.63, 329.63], // Am
  [261.63, 329.63, 392.0], // C
];
// pad の 3 音 (2 段目): 小節の 頭で やわらかく 鳴って 歌の 下に 厚みを 乗せる。
const CHORD_PAD = [
  [261.63, 329.63, 392.0],
  [220.0, 261.63, 329.63],
  [349.23, 440.0, 523.25],
  [246.94, 293.66, 392.0],
  [261.63, 329.63, 392.0],
  [246.94, 293.66, 392.0],
  [220.0, 261.63, 329.63],
  [261.63, 329.63, 392.0],
];
// 旋律の 音 (段ごとの 差し替え含む)。b は 0..31。
function melodyAt(b) {
  if (b < 16) return MELODY_A[b];
  return (musicLoop % 2 === 0 ? MELODY_B : MELODY_B2)[b - 16];
}
// 楽器の 段数 (1〜5)。広げる pad が 建つ ほど 増える。
function musicLayers() {
  let n = 0;
  for (const s of spots) if (s.kind === 'pad' && s.group === 'expand' && s.done) n++;
  return 1 + Math.min(n, 4);
}
function musicTone(freq, dur, type, peak, at) {
  if (!audioCtx || !musicGain) return;
  playTone(freq, freq, dur, type, peak, at, musicGain, false);
}
// pad の 1 音 (I25 3周目): 長い 立ち上がり (0.5 秒の linear) で
// 歌の 下に やわらかく 重なる。musicGain 経由 (効果音より 小さい)。
function musicPad(freq, dur, peak, at) {
  if (!audioCtx || !musicGain) return;
  const ctx = audioCtx;
  const t0 = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(peak, t0 + Math.min(0.5, dur * 0.4));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g); g.connect(musicGain);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}
// 沙の 1 打 (I25 3周目): ごく 很小的さの highpass 雑音 (裏拍の さらさら)。
function musicShaker(dur, peak, at) {
  if (!audioCtx || !musicGain) return;
  const ctx = audioCtx;
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t0 = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = 'highpass'; f.frequency.value = 5200; f.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(g); g.connect(musicGain);
  src.start(t0); src.stop(t0 + dur + 0.02);
}
function scheduleMusicBeat(b, at) {
  const layers = musicLayers();
  const bar = b >> 2; // 8 小節 (A: 0-3 / B: 4-7)
  const f = melodyAt(b);
  if (f > 0) {
    // 句の 呼吸: 小節の 頭 strong・真ん中 普通・後ろ (6 拍め) breath
    const peak = (b % 8 === 0) ? 0.5 : ((b % 8 === 6) ? 0.40 : 0.44);
    musicTone(f, MUSIC_BEAT * 0.92, 'triangle', peak, at); // うた
    if (layers >= 5) musicTone(f / 1.5, MUSIC_BEAT * 0.9, 'sine', 0.16, at); // かなる 声 (5 度下・やわらかく)
  }
  if (layers >= 2 && b % 4 === 0) {
    musicTone(CHORD_BASS[bar], MUSIC_BEAT * 3.6, 'sine', 0.4, at); // 低い 根音
    // pad の 3 音 (I25 3周目): 歌の 下に 厚みを 乗せる (很小的さ)
    for (const pf of CHORD_PAD[bar]) musicPad(pf, MUSIC_BEAT * 3.9, 0.05, at);
  }
  if (layers >= 2 && b % 4 === 2) musicTone(CHORD_FIFTH[bar], MUSIC_BEAT * 1.7, 'sine', 0.2, at); // 真ん中の 5 歩
  if (layers >= 3 && b % 2 === 1) { // 琴の やすらぎ (裏拍に 上行下落 の 山なり)
    const t = CHORD_TONES[bar];
    musicTone(t[[0, 1, 2, 1][(b >> 1) % 4]], 0.2, 'triangle', 0.15, at);
  }
  if (layers >= 4 && b % 8 === 0) musicTone(1567.98, 0.5, 'sine', 0.09, at); // 高い 鈴 (G6・8 拍ごと)
  if (layers >= 4 && (b === 12 || b === 28)) musicTone(2093.0, 0.4, 'sine', 0.05, at); // やわらかい 鈴 (C7)
  // 沙 (I25 3周目): 裏拍に さらさら (琴と 一緒に 揺れが 乗る)
  if (layers >= 4 && b % 2 === 1) musicShaker(0.05, 0.028, at);
}
function updateMusic() {
  if (!soundOn) return;
  const ctx = ensureAudio();
  if (!ctx || ctx.state !== 'running') return;
  if (!musicGain) {
    musicGain = ctx.createGain();
    musicGain.gain.value = MUSIC_LEVEL;
    // あたたかい 低域 (I25 2周目): 「村の 遠く」の うた に する。
    // 無い環境 (古い WebAudio) は そのまま master へ。
    if (typeof ctx.createBiquadFilter === 'function') {
      musicFilter = ctx.createBiquadFilter();
      musicFilter.type = 'lowpass';
      musicFilter.frequency.value = 2600;
      musicFilter.Q.value = 0.4;
      musicGain.connect(musicFilter);
      musicFilter.connect(masterGain);
    } else {
      musicGain.connect(masterGain);
    }
  }
  const now = ctx.currentTime;
  // 初回 / 止まった後 (paused・オフ・タブが 隠れた後) は now へ 同期し直す
  if (musicNext === 0 || musicNext < now - MUSIC_BEAT * 2) musicNext = now + 0.1;
  while (musicNext < now + 0.6) {
    scheduleMusicBeat(musicBeat, musicNext - now);
    musicBeat = (musicBeat + 1) % 32;
    if (musicBeat === 0) musicLoop++; // 2 周目で B 段が B' (続き) に なる
    musicNext += MUSIC_BEAT;
  }
}

// ================= three.js 基本 =================
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(COLORS.sky);
scene.fog = new THREE.Fog(COLORS.sky, 55, 130);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 14, 12);

// 光: 太陽の平行光 + 半球光 (+ 抜きの 補助光)
// I10 2周目: 太陽を slightly 強めて 半球光を slightly 弱めた (影の 側を 暗くして
// 陽の 側との 差で 奥行きを 出す。明るさの 平均は 目標の 真ん中のまま)。
// I29 2周目: 半球光を slightly 下げて 影の 側を もう一段 暗く (陽の 側との 差で
// 接地と 奥行きが 出る)。平均の 明るさは 目標 (80〜190) の 真ん中のまま。
// I10 3周目: 太陽を もう一段 暖かく 強く (#ffedc9・2.45)、半球光を 0.5 まで 下げて
// 陽の 側と 影の 側の 差を 出す。影の 側は 冷色の 補助光 (fill) で 形だけ 付ける
// (陽は 暖・影は 冷 の 色の組み。影を 真っ暗に しない ための 弱い 光)。
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x7ec850, 0.5);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffedc9, 2.45);
sun.position.set(18, 30, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -34; sun.shadow.camera.right = 34;
sun.shadow.camera.top = 34; sun.shadow.camera.bottom = -34;
sun.shadow.camera.near = 5; sun.shadow.camera.far = 90;
sun.shadow.bias = -0.0004;
// I29 2周目: normalBias で 影の ささくれ (主人公が 動くと 地面の 影の 輪が
// ざわざわ する ちらつき) を 止める。曲がった 面 (木・動物) の 影が 安定する。
sun.shadow.normalBias = 0.03;
sun.shadow.radius = 4;
scene.add(sun);
scene.add(sun.target);
// I10 3周目: 太陽の 反対側から 当たる 冷色の 補助光 (影は 付けない)。影の 側が
// 単調に 暗く ならずに 青みで 形を 見せる (強度 0.25 と 弱く、陽の 影を 消さない)。
// 方向は 一定 (平行光)。主人公が 動いても 向きは 変わらない。
const fill = new THREE.DirectionalLight(0xbcd8f2, 0.25);
fill.position.set(-16, 20, -12);
scene.add(fill);

// 空の  dome: 天顶から 地平へ Gradient (I10 2周目)。前の 一色 (#aee1f9) は
// 地平が 単調だった。地平は 霧と 同じ色で 継ぎ目を 消し、天顶は 少し 深い 青。
// fog は 掛けない (dome が 霧に 溶けて 一色に なるため)。
let skyMesh = null;
{
  const c = document.createElement('canvas');
  c.width = 4; c.height = 512;
  const g = c.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#6cb5e4');    // 天顶
  grad.addColorStop(0.35, '#8fcbf0');
  grad.addColorStop(0.52, '#aee1f9'); // 地平 ( fog と 同じ色)
  grad.addColorStop(0.62, '#cdeafb');
  grad.addColorStop(1, '#e6f6ff');    // 地平より した ( also 霞)
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(160, 32, 16),
    new THREE.MeshBasicMaterial({ map: tex, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -1; // 一番 最初に 描いて、うしろの 壁に する
  scene.add(sky);
  skyMesh = sky;
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ================= canvas 模様 =================
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeGroundTexture(base, speckles, size = 256, opts = {}) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, size, size);
  const rng = mulberry32(77);
  // 大きな 柔らかな 斑 (のっぺりした 面を 減らす・第24回)
  for (let i = 0; i < 34; i++) {
    g.globalAlpha = 0.05 + rng() * 0.07;
    g.fillStyle = speckles[(rng() * speckles.length) | 0];
    g.beginPath();
    g.ellipse(rng() * size, rng() * size, 10 + rng() * 30, 8 + rng() * 22, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // 大きな 色違いの 斑 (I23 2周目: 草/土の 地を 一色に しない)
  // I23 3周目: 斑を 大きく はっきり (遠くから 見ても のっぺり しない)
  if (opts.tones) {
    for (let i = 0; i < 22; i++) {
      g.globalAlpha = 0.06 + rng() * 0.07;
      g.fillStyle = opts.tones[(rng() * opts.tones.length) | 0];
      g.beginPath();
      g.ellipse(rng() * size, rng() * size, 20 + rng() * 52, 14 + rng() * 38, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // tire の 轍と ふちの やわら (道の ときだけ。I23 3周目: 道を のっぺり から 出す)
  if (opts.ruts) {
    for (const ry of [0.34, 0.66]) {
      const y0 = ry * size;
      g.globalAlpha = 0.05;
      g.fillStyle = '#8f6f4a';
      g.fillRect(0, y0 - size * 0.06, size, size * 0.12);
      g.globalAlpha = 0.10;
      g.fillStyle = '#7c6248';
      g.fillRect(0, y0 - 1.5, size, 3);
      g.globalAlpha = 0.06;
      g.fillStyle = '#e0cba8';
      g.fillRect(0, y0 + size * 0.06, size, 2);
    }
    g.globalAlpha = 1;
  }
  if (opts.edge) {
    // v=0/1 の ふちを 暗く 溶かして、道が 草に のっけた 帯に 見えないように (I23 3周目)
    const gr = g.createLinearGradient(0, 0, 0, size);
    gr.addColorStop(0, 'rgba(96,70,44,0.22)');
    gr.addColorStop(0.14, 'rgba(96,70,44,0)');
    gr.addColorStop(0.86, 'rgba(96,70,44,0)');
    gr.addColorStop(1, 'rgba(96,70,44,0.22)');
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
  }
  // 草の 葉 (短い 線。草の ときだけ)
  if (opts.blades) {
    // I23 3周目: 葉を 長く やや 濃く (草の 手ざわりを 出す)
    for (let i = 0; i < 900; i++) {
      g.strokeStyle = speckles[(rng() * speckles.length) | 0];
      g.globalAlpha = 0.32 + rng() * 0.33;
      g.lineWidth = 1;
      const x = rng() * size, y = rng() * size, l = 3 + rng() * 4;
      const a = -Math.PI / 2 + (rng() - 0.5) * 0.9;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // 小さい 花の 点 (草の ときだけ。クローバーの 花。I23 2周目)
  if (opts.flowers) {
    const fcols = ['#fdf6d8', '#f7e28a', '#f2c9d4'];
    // I23 3周目: 花の 点を 増やす (草に 色違いを 散らす)
    for (let i = 0; i < 44; i++) {
      const x = rng() * size, y = rng() * size, r = 0.9 + rng() * 0.8;
      g.globalAlpha = 0.5;
      g.fillStyle = fcols[(rng() * fcols.length) | 0];
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 0.35;
      g.fillStyle = '#5f9e42';
      g.fillRect(x - 0.5, y + r, 1, 1.5 + rng());
    }
    g.globalAlpha = 1;
  }
  // 土の 固まり (土の ときだけ。暗い 三日月 + うすい 光。I23 2周目)
  if (opts.clumps) {
    for (let i = 0; i < 22; i++) {
      const x = rng() * size, y = rng() * size, r = 3 + rng() * 4.5;
      g.globalAlpha = 0.10 + rng() * 0.08;
      g.strokeStyle = '#8f6f4a';
      g.lineWidth = 1.2 + rng();
      g.beginPath();
      g.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.95);
      g.stroke();
      g.globalAlpha = 0.08 + rng() * 0.06;
      g.strokeStyle = '#e0cba8';
      g.beginPath();
      g.arc(x, y + 1, r, Math.PI * 1.15, Math.PI * 1.85);
      g.stroke();
    }
    g.globalAlpha = 1;
  }
  // 小石 (土の ときだけ)
  if (opts.pebbles) {
    for (let i = 0; i < 85; i++) {
      const x = rng() * size, y = rng() * size, r = 1.2 + rng() * 2.2;
      g.fillStyle = opts.pebbles[(rng() * opts.pebbles.length) | 0];
      g.beginPath();
      g.ellipse(x, y, r, r * 0.75, rng() * Math.PI, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.25)';
      g.beginPath();
      g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.4, r * 0.3, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  for (let i = 0; i < 2400; i++) {
    g.fillStyle = speckles[(rng() * speckles.length) | 0];
    const x = rng() * size, y = rng() * size, s = 1 + rng() * 2.4;
    g.fillRect(x, y, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// ---------- 模様 の 引擎 (第24回 I23: 木目・布・屋根・壁・石など) ----------
// 模様は 全部 canvasに 描く (RULES: 外の 画像は 使わない)。
// 地色は テクスチャに 焼き、material の colorは 白のまま (二重に 暗くならない)。
// instanceColorの ある InstancedMeshには 白い 近い 模様を 使う (色は instanceColorが 持つ)。
function makeTex(size, seed, draw) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size, mulberry32(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function speckle(g, s, rng, n) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    g.fillRect(rng() * s, rng() * s, 1 + rng(), 1 + rng());
  }
}

// 木目: horizontal=false → 縦の 木目 (幹・支柱・ドア)、true → 長手方向 (柵の 横木・丸木・板)
function woodDraw(horizontal) {
  return (g, s, rng, base, grains) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    // 広い 柔らかな 色帯 (I23 2周目: のっぺりした 面を 減らす)
    for (let i = 0; i < 6; i++) {
      const p = rng() * s, w = 6 + rng() * 14;
      g.globalAlpha = 0.05 + rng() * 0.05;
      g.fillStyle = grains[(rng() * grains.length) | 0];
      if (horizontal) g.fillRect(0, p, s, w); else g.fillRect(p, 0, w, s);
    }
    g.globalAlpha = 1;
    // 細かい 木目 (薄い 線。I23 2周目)
    for (let i = 0; i < 26; i++) {
      const p = rng() * s;
      g.strokeStyle = grains[(rng() * grains.length) | 0];
      g.globalAlpha = 0.07 + rng() * 0.09;
      g.lineWidth = 0.5 + rng() * 0.5;
      g.beginPath();
      if (horizontal) g.moveTo(-4, p); else g.moveTo(p, -4);
      const amp2 = 1 + rng() * 2.5;
      for (let t = 0; t <= s + 16; t += 16) {
        const w = Math.sin(t * 0.15 + i * 2.3) * amp2;
        if (horizontal) g.lineTo(t, p + w); else g.lineTo(p + w, t);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    for (let i = 0; i < 15; i++) {
      const p = (i / 15) * s + rng() * 5;
      g.strokeStyle = grains[(rng() * grains.length) | 0];
      g.globalAlpha = 0.16 + rng() * 0.22;
      g.lineWidth = 0.8 + rng() * 2.4;
      g.beginPath();
      if (horizontal) g.moveTo(-4, p); else g.moveTo(p, -4);
      const amp = 1.5 + rng() * 3.5;
      for (let t = 0; t <= s + 16; t += 16) {
        const w = Math.sin(t * 0.12 + i * 1.7) * amp;
        if (horizontal) g.lineTo(t, p + w); else g.lineTo(p + w, t);
      }
      g.stroke();
    }
    // ひび (I23 3周目: 木目に 年轮を 足す)
    for (let k = 0; k < 3; k++) {
      const p = rng() * s;
      g.strokeStyle = grains[0];
      g.globalAlpha = 0.20 + rng() * 0.14;
      g.lineWidth = 0.7 + rng() * 0.6;
      g.beginPath();
      if (horizontal) g.moveTo(-4, p); else g.moveTo(p, -4);
      for (let t2 = 0; t2 <= s + 8; t2 += 8) {
        const w = Math.sin(t2 * 0.35 + k * 2.1) * 1.2;
        if (horizontal) g.lineTo(t2, p + w); else g.lineTo(p + w, t2);
      }
      g.stroke();
    }
    g.globalAlpha = 1;
    // こぶ (節)
    g.globalAlpha = 0.4;
    g.strokeStyle = grains[0];
    g.lineWidth = 0.9;
    for (let k = 0; k < 3; k++) {
      const x = 12 + rng() * (s - 24), y = 12 + rng() * (s - 24);
      for (let r = 5; r >= 1.5; r -= 1.8) {
        g.beginPath();
        g.ellipse(x, y, horizontal ? r * 1.6 : r, horizontal ? r : r * 1.6, 0, 0, Math.PI * 2);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    speckle(g, s, rng, 400);
  };
}
const woodV = woodDraw(false), woodH = woodDraw(true);
const GRAIN_DARK = ['#6b4527', '#7c5230', '#5c3a20'];
const GRAIN_LIGHT = ['#d9b071', '#caa06a', '#e8c96a'];

// 屋根: ずらし葺き (1枚ごとに 色を 少し変える・暗い 継ぎ目・うすい 光)
function roofDraw(g, s, rng, base, dark, light) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const rows = 5, cols = 4;
  const rh = s / rows, cw = s / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * cw / 2;
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + off, y = r * rh;
      // I23 3周目: 1枚ごとの 明暗の ばらつきを 少し 強める
      g.globalAlpha = 0.07 + rng() * 0.20;
      g.fillStyle = rng() < 0.5 ? light : dark;
      g.fillRect(x + 1, y + 1, cw - 2, rh - 2);
      g.globalAlpha = 1;
      // 1枚ごとの 陰影 (上が 明・下が 暗。I23 2周目)
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(x + 1, y + 1, cw - 2, (rh - 2) * 0.35);
      g.fillStyle = 'rgba(0,0,0,0.08)';
      g.fillRect(x + 1, y + rh - 1 - (rh - 2) * 0.3, cw - 2, (rh - 2) * 0.3);
      // occasional な 苔 (色違いを 増やす。I23 2周目)
      if (rng() < 0.14) {
        g.globalAlpha = 0.10 + rng() * 0.08;
        g.fillStyle = '#7a9a4e';
        g.beginPath();
        g.ellipse(x + cw * (0.3 + rng() * 0.4), y + rh * (0.3 + rng() * 0.4), cw * 0.22, rh * 0.18, 0, 0, Math.PI * 2);
        g.fill();
        g.globalAlpha = 1;
      }
      g.strokeStyle = 'rgba(60,30,20,0.22)';
      g.lineWidth = 1.4;
      g.strokeRect(x + 0.7, y + 0.7, cw - 1.4, rh - 1.4);
      g.strokeStyle = 'rgba(255,255,255,0.14)';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x + 2, y + 2.4);
      g.lineTo(x + cw - 2, y + 2.4);
      g.stroke();
    }
  }
  // 風雨の すじ (I23 3周目: 屋根に 色違いと 年轮を)
  for (let i = 0; i < 5; i++) {
    const x = rng() * s;
    g.globalAlpha = 0.04 + rng() * 0.04;
    g.fillStyle = rng() < 0.5 ? '#ffffff' : '#5c2a1c';
    g.fillRect(x, 0, 2 + rng() * 3, s);
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 300);
}

// 壁: 漆喰 (大きな 柔らかな 斑 + 細かい 噪点)
function wallDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) {
    g.globalAlpha = 0.05 + rng() * 0.06;
    g.fillStyle = rng() < 0.5 ? '#ffffff' : '#8a6a42';
    g.beginPath();
    g.ellipse(rng() * s, rng() * s, 8 + rng() * 22, 6 + rng() * 16, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 700);
}

// 布: 細かい 織り (横 + 縦の うすい 線)。accent が あれば 刺繍の やすりを 足す (I23 3周目)
function clothDraw(g, s, rng, base, accent) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  // 柔らかな 斑 (I23 2周目)
  for (let i = 0; i < 6; i++) {
    g.globalAlpha = 0.03 + rng() * 0.03;
    g.fillStyle = rng() < 0.5 ? '#ffffff' : '#000000';
    g.beginPath();
    g.ellipse(rng() * s, rng() * s, 7 + rng() * 16, 5 + rng() * 12, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  for (let y = 0; y < s; y += 3) {
    g.fillStyle = 'rgba(0,0,0,0.055)'; g.fillRect(0, y, s, 1);
    g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(0, y + 1, s, 1);
  }
  for (let x = 0; x < s; x += 3) {
    g.fillStyle = 'rgba(0,0,0,0.04)'; g.fillRect(x, 0, 1, s);
    g.fillStyle = 'rgba(255,255,255,0.035)'; g.fillRect(x + 1, 0, 1, s);
  }
  // 糸の 太さの 偏り (短い 横の dash。I23 2周目)
  for (let i = 0; i < 14; i++) {
    g.fillStyle = rng() < 0.5 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.05)';
    g.fillRect(rng() * s, rng() * s, 3 + rng() * 5, 1);
  }
  // 縫い目の 破線 (布の しるし。I23 2周目)
  g.fillStyle = 'rgba(0,0,0,0.07)';
  for (let y = 8; y < s; y += 16) {
    for (let x = ((y / 16) % 2) * 4; x < s; x += 8) g.fillRect(x, y, 3, 1);
  }
  // 刺繍の やすり (色違いを 足す。I23 3周目)
  if (accent) {
    for (let i = 0; i < 12; i++) {
      g.fillStyle = accent;
      g.globalAlpha = 0.10 + rng() * 0.08;
      g.fillRect(rng() * s, rng() * s, 2 + rng() * 4, 1);
    }
    g.globalAlpha = 1;
  }
  speckle(g, s, rng, 500);
}

// ギンガム .check (布の 色違い。I23 3周目)
function checkDraw(g, s, rng, base, accent) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const b = s / 8;
  g.fillStyle = accent;
  g.globalAlpha = 0.12;
  for (let i = 0; i < 8; i += 2) { g.fillRect(i * b, 0, b, s); g.fillRect(0, i * b, s, b); }
  g.globalAlpha = 1;
  for (let y = 0; y < s; y += 3) {
    g.fillStyle = 'rgba(0,0,0,0.05)'; g.fillRect(0, y, s, 1);
    g.fillStyle = 'rgba(255,255,255,0.045)'; g.fillRect(0, y + 1, s, 1);
  }
  speckle(g, s, rng, 400);
}

// 白い 近い 織り (instanceColor用: 色は instanceColorが 持つ。模様は 織りだけ)
function whiteWeaveDraw(g, s, rng) {
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, s, s);
  for (let y = 0; y < s; y += 3) {
    g.fillStyle = 'rgba(0,0,0,0.06)'; g.fillRect(0, y, s, 1);
    g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(0, y + 1, s, 1);
  }
  for (let x = 0; x < s; x += 3) {
    g.fillStyle = 'rgba(0,0,0,0.045)'; g.fillRect(x, 0, 1, s);
    g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(x + 1, 0, 1, s);
  }
  // 縫い目の 破線 (うすく。I23 2周目)
  g.fillStyle = 'rgba(0,0,0,0.05)';
  for (let y = 8; y < s; y += 16) {
    for (let x = ((y / 16) % 2) * 4; x < s; x += 8) g.fillRect(x, y, 3, 1);
  }
  speckle(g, s, rng, 400);
}

// 白い 近い 柔らかな 斑 (instanceColor用: 葉・動物・客・雇った人 の からだ)
function mottleDraw(g, s, rng, base = '#ffffff') {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  // I23 3周目: 斑の コントラストを 少し 上げる (のっぺりした 面を 減らす)
  for (let i = 0; i < 30; i++) {
    g.globalAlpha = 0.05 + rng() * 0.07;
    g.fillStyle = rng() < 0.6 ? '#8fa08f' : '#ffffff';
    g.beginPath();
    g.ellipse(rng() * s, rng() * s, 8 + rng() * 20, 6 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 600);
}

// わら (干草の 丸): 横の わらの 線
function strawDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const cols = ['#d9b45a', '#f4dc8a', '#c8a04a', '#e8c96a'];
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = cols[(rng() * cols.length) | 0];
    g.globalAlpha = 0.4 + rng() * 0.4;
    g.lineWidth = 0.8 + rng() * 1.4;
    const y = rng() * s;
    g.beginPath();
    g.moveTo(-2, y);
    g.quadraticCurveTo(s / 2, y + (rng() - 0.5) * 6, s + 2, y + (rng() - 0.5) * 4);
    g.stroke();
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 300);
}

// 石: 斑の 灰色 + ひび
function stoneDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const cols = ['#a8a89e', '#8b8b82', '#b5b5ab', '#7e7e76'];
  for (let i = 0; i < 40; i++) {
    g.globalAlpha = 0.25 + rng() * 0.3;
    g.fillStyle = cols[(rng() * cols.length) | 0];
    g.beginPath();
    g.ellipse(rng() * s, rng() * s, 4 + rng() * 12, 3 + rng() * 9, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 0.35;
  g.strokeStyle = '#5f5f58';
  g.lineWidth = 0.8;
  for (let i = 0; i < 10; i++) {
    const x = rng() * s, y = rng() * s;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (rng() - 0.5) * 20, y + (rng() - 0.5) * 20);
    g.stroke();
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 500);
}

// レンガ (煙突): 横の 継ぎ目 + ずれ た 縦の 継ぎ目
function brickDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  const rows = 6;
  const rh = s / rows;
  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    g.globalAlpha = 0.1 + rng() * 0.1;
    g.fillStyle = rng() < 0.5 ? '#8a6a4a' : '#c8a880';
    g.fillRect(0, y, s, rh);
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(0,0,0,0.10)'; g.fillRect(0, y + rh - 1.5, s, 1.5);
    g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, y + 1, s, 1);
    const off = (r % 2) * (s / 4);
    for (let x = off; x < s; x += s / 2) {
      g.fillStyle = 'rgba(0,0,0,0.10)';
      g.fillRect(x, y, 1.5, rh);
    }
  }
  speckle(g, s, rng, 300);
}

// 水: うすい 波の 弧
function rippleDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 26; i++) {
    g.strokeStyle = rng() < 0.7 ? 'rgba(255,255,255,0.35)' : 'rgba(40,90,120,0.25)';
    g.lineWidth = 1 + rng() * 1.5;
    const x = rng() * s, y = rng() * s, r = 4 + rng() * 10;
    g.beginPath();
    g.arc(x, y, r, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  }
  speckle(g, s, rng, 200);
}

// 雲: 柔らかな 白 + ごくうすい 灰色の 斑 (純白に せず 白く飛ばさない)
function cloudDraw(g, s, rng) {
  g.fillStyle = '#f5f9fc'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 22; i++) {
    g.globalAlpha = 0.05 + rng() * 0.06;
    g.fillStyle = rng() < 0.7 ? '#c9d8e4' : '#ffffff';
    g.beginPath();
    g.ellipse(rng() * s, rng() * s, 10 + rng() * 24, 7 + rng() * 14, rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}

// 切り株の 切り口: 成長輪 + 放射の ひび
function ringsDraw(g, s, rng, base) {
  g.fillStyle = base; g.fillRect(0, 0, s, s);
  g.strokeStyle = '#a87c46';
  g.lineWidth = 1.3;
  for (let r = s * 0.47; r > 3; r -= 4.2) {
    g.globalAlpha = 0.35 + rng() * 0.25;
    g.beginPath();
    g.arc(s / 2 + (rng() - 0.5) * 2.5, s / 2 + (rng() - 0.5) * 2.5, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.globalAlpha = 0.3;
  g.strokeStyle = '#8a6238';
  for (let i = 0; i < 5; i++) {
    const a = rng() * Math.PI * 2;
    g.beginPath();
    g.moveTo(s / 2 + Math.cos(a) * s * 0.1, s / 2 + Math.sin(a) * s * 0.1);
    g.lineTo(s / 2 + Math.cos(a) * s * 0.48, s / 2 + Math.sin(a) * s * 0.48);
    g.stroke();
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 250);
}

// ---------- テクスチャの 実例 ----------
const texTrunk = makeTex(128, 101, (g, s, rng) => woodV(g, s, rng, '#8a5a33', GRAIN_DARK));
const texPoplar = makeTex(128, 102, (g, s, rng) => woodV(g, s, rng, '#c79a5f', ['#a87c46', '#b98a5a', '#8a6238']));
// 花の木の幹: 薄い 乳色の 肌 + 横の 暗い 傷 (シラカバの ような 絵。自分で 考えた 模様)
const texBirch = makeTex(128, 132, (g, s, rng) => {
  g.fillStyle = '#e9e0c9'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 7; i++) {
    const p = (i / 7) * s + rng() * 6;
    g.strokeStyle = '#cfc3a4';
    g.globalAlpha = 0.2 + rng() * 0.2;
    g.lineWidth = 0.8 + rng() * 1.6;
    g.beginPath(); g.moveTo(p, -4); g.lineTo(p + (rng() - 0.5) * 6, s + 4); g.stroke();
  }
  for (let i = 0; i < 13; i++) {
    const y = rng() * s, x = rng() * s, w = 5 + rng() * 16, h = 1.4 + rng() * 2.4;
    g.fillStyle = 'rgba(72,56,40,' + (0.3 + rng() * 0.32).toFixed(2) + ')';
    g.fillRect(x, y, w, h);
  }
  g.globalAlpha = 1;
  speckle(g, s, rng, 300);
});
const texStump = makeTex(128, 103, (g, s, rng) => woodV(g, s, rng, '#9a6a3d', GRAIN_DARK));
const texStumpFace = makeTex(128, 104, (g, s, rng) => ringsDraw(g, s, rng, '#d9b071'));
const texFencePost = makeTex(128, 105, (g, s, rng) => woodV(g, s, rng, '#c89b62', GRAIN_LIGHT));
const texFenceRail = makeTex(128, 106, (g, s, rng) => woodH(g, s, rng, '#c89b62', GRAIN_LIGHT));
const texDoor = makeTex(128, 107, (g, s, rng) => woodV(g, s, rng, '#8a5a33', GRAIN_DARK));
const texPlank = makeTex(128, 108, (g, s, rng) => woodH(g, s, rng, '#a9825a', GRAIN_LIGHT));
texPlank.repeat.set(2, 1);
const texSignPost = makeTex(128, 109, (g, s, rng) => woodV(g, s, rng, '#aa8256', GRAIN_LIGHT));
// 木材の 山は 3色の 違い (色違いを 増やす)
const texLogA = makeTex(128, 110, (g, s, rng) => woodH(g, s, rng, '#b07a42', GRAIN_LIGHT));
const texLogB = makeTex(128, 111, (g, s, rng) => woodH(g, s, rng, '#a5713c', GRAIN_DARK));
const texLogC = makeTex(128, 112, (g, s, rng) => woodH(g, s, rng, '#bd8a50', GRAIN_LIGHT));
const texWall = makeTex(128, 113, (g, s, rng) => wallDraw(g, s, rng, '#f5e6c8'));
texWall.repeat.set(2, 1);
const texRoofHouse = makeTex(128, 114, (g, s, rng) => roofDraw(g, s, rng, '#e0654a', '#a8402e', '#f08a6a'));
texRoofHouse.repeat.set(2, 2);
const texRoofHut = makeTex(128, 115, (g, s, rng) => roofDraw(g, s, rng, '#d98f3e', '#a86a28', '#eeb060'));
texRoofHut.repeat.set(2, 1);
const texRoofKitchen = makeTex(128, 116, (g, s, rng) => roofDraw(g, s, rng, '#cf7a45', '#9c5528', '#e89a62'));
texRoofKitchen.repeat.set(2, 1);
const texRoofShop = makeTex(128, 117, (g, s, rng) => roofDraw(g, s, rng, '#e8734f', '#b04e30', '#f49a76'));
texRoofShop.repeat.set(2, 1);
const texClothBody = makeTex(64, 118, (g, s, rng) => clothDraw(g, s, rng, '#f2e3c1'));
texClothBody.repeat.set(2, 2);
const texClothHat = makeTex(64, 119, (g, s, rng) => clothDraw(g, s, rng, '#3fa14f', '#2c7a3a'));
texClothHat.repeat.set(2, 2);
const texClothScarf = makeTex(64, 120, (g, s, rng) => clothDraw(g, s, rng, '#e0654a', '#a8402e'));
texClothScarf.repeat.set(2, 2);
const texAwningRed = makeTex(64, 121, (g, s, rng) => clothDraw(g, s, rng, '#e0654a', '#f7f3ea'));
texAwningRed.repeat.set(2, 1);
const texAwningCream = makeTex(64, 122, (g, s, rng) => clothDraw(g, s, rng, '#f7f3ea', '#e0654a'));
texAwningCream.repeat.set(2, 1);
const texStraw = makeTex(64, 123, (g, s, rng) => strawDraw(g, s, rng, '#e8c96a'));
texStraw.repeat.set(2, 1);
const texStone = makeTex(128, 124, (g, s, rng) => stoneDraw(g, s, rng, '#9a9a90'));
const texBrick = makeTex(64, 125, (g, s, rng) => brickDraw(g, s, rng, '#b08968'));
const texRipple = makeTex(128, 126, (g, s, rng) => rippleDraw(g, s, rng, '#7fc4e8'));
texRipple.repeat.set(2, 2);
const texCloud = makeTex(128, 127, cloudDraw);
const texMottle = makeTex(128, 128, mottleDraw);
texMottle.repeat.set(2, 2);
const texWeave = makeTex(64, 129, whiteWeaveDraw);
texWeave.repeat.set(2, 2);
const texMillRim = makeTex(128, 130, (g, s, rng) => woodV(g, s, rng, '#9a6b3f', GRAIN_DARK));
const texMillPaddle = makeTex(128, 131, (g, s, rng) => woodH(g, s, rng, '#7a5230', GRAIN_DARK));
// I23 2周目: 色違いと flat 対策の new 模様
const texLogD = makeTex(128, 133, (g, s, rng) => woodH(g, s, rng, '#96683a', GRAIN_DARK));
// 古びた 灰色の 木材 (色違いを 増やす。I23 3周目)
const texLogE = makeTex(128, 138, (g, s, rng) => woodH(g, s, rng, '#8d7a5e', ['#6b5a42', '#7c6a50', '#a5906c']));
const texAwningBlue = makeTex(64, 134, (g, s, rng) => clothDraw(g, s, rng, '#6fa8cf'));
texAwningBlue.repeat.set(2, 1);
const texSail = makeTex(64, 135, (g, s, rng) => clothDraw(g, s, rng, '#f7f0dc', '#d9c9a8'));
texSail.repeat.set(2, 2);
// 粉の 袋は ギンガム 布に (布の 色違い。I23 3周目)
const texSack = makeTex(64, 136, (g, s, rng) => checkDraw(g, s, rng, '#f6eeda', '#c9a76a'));
texSack.repeat.set(2, 2);
// 茂み・門の葉などの 緑の 斑 (地色を 焼き込む。instanceColor では ない)
const texBush = makeTex(64, 137, (g, s, rng) => mottleDraw(g, s, rng, '#4f9f45'));
texBush.repeat.set(2, 2);

// ---------- 共通の 模様 付き material (複数の 建物が 使い回す) ----------
const wallMat = new THREE.MeshStandardMaterial({ map: texWall, roughness: 0.95 });
const doorMat = new THREE.MeshStandardMaterial({ map: texDoor, roughness: 1 });
const brickMat = new THREE.MeshStandardMaterial({ map: texBrick, roughness: 1 });
const plankMat = new THREE.MeshStandardMaterial({ map: texPlank, roughness: 1 });
const signPostMat = new THREE.MeshStandardMaterial({ map: texSignPost, roughness: 1 });
const strawMat = new THREE.MeshStandardMaterial({ map: texStraw, roughness: 1 });
const stoneMat = new THREE.MeshStandardMaterial({ map: texStone, roughness: 1, flatShading: true });
const awningRedMat = new THREE.MeshStandardMaterial({ map: texAwningRed, roughness: 0.9 });
const awningCreamMat = new THREE.MeshStandardMaterial({ map: texAwningCream, roughness: 0.9 });
const clothBodyMat = new THREE.MeshStandardMaterial({ map: texClothBody, roughness: 0.9 });
const clothHatMat = new THREE.MeshStandardMaterial({ map: texClothHat, roughness: 0.85 });
const clothScarfMat = new THREE.MeshStandardMaterial({ map: texClothScarf, roughness: 0.95 });
const roofHouseMat = new THREE.MeshStandardMaterial({ map: texRoofHouse, roughness: 0.85, flatShading: true });
const roofHutMat = new THREE.MeshStandardMaterial({ map: texRoofHut, roughness: 0.85, flatShading: true });
const roofKitchenMat = new THREE.MeshStandardMaterial({ map: texRoofKitchen, roughness: 0.85, flatShading: true });
const roofShopMat = new THREE.MeshStandardMaterial({ map: texRoofShop, roughness: 0.85, flatShading: true });
const fenceRailMat = new THREE.MeshStandardMaterial({ map: texFenceRail, roughness: 1 });
const millRimMat = new THREE.MeshStandardMaterial({ map: texMillRim, roughness: 1 });
const millPaddleMat = new THREE.MeshStandardMaterial({ map: texMillPaddle, roughness: 1 });
const pondMat = new THREE.MeshStandardMaterial({ map: texRipple, roughness: 0.35, metalness: 0.1 });
const PILE_LOG_MATS = [
  new THREE.MeshStandardMaterial({ map: texLogA, roughness: 1 }),
  new THREE.MeshStandardMaterial({ map: texLogB, roughness: 1 }),
  new THREE.MeshStandardMaterial({ map: texLogC, roughness: 1 }),
  new THREE.MeshStandardMaterial({ map: texLogD, roughness: 1 }), // I23 2周目: 4色目
  new THREE.MeshStandardMaterial({ map: texLogE, roughness: 1 }), // I23 3周目: 5色目 (古びた 灰)
];
// I23 2周目: flat だった 面を 布の 模様付きに (水車の羽・粉の袋・茂み)
const awningBlueMat = new THREE.MeshStandardMaterial({ map: texAwningBlue, roughness: 0.9 });
const sailMat = new THREE.MeshStandardMaterial({ map: texSail, roughness: 1 });
const sackMat = new THREE.MeshStandardMaterial({ map: texSack, roughness: 0.95 });
const bushMat = new THREE.MeshStandardMaterial({ map: texBush, roughness: 0.95 });

// 少し 明るく/暗く (色違い用。hex を 掛率して 返す)
function tintHex(hex, f) {
  const r = Math.min(255, Math.round(((hex >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((hex >> 8) & 255) * f));
  const b = Math.min(255, Math.round((hex & 255) * f));
  return (r << 16) | (g << 8) | b;
}

// ================= 地面 =================
// I10 3周目: 草の 地を すこし 深い 緑に (陽の 暖かさと 対になる 冷やかな 緑)。
const grassTex = makeGroundTexture('#77b94b', ['#7fc252', '#6faf45', '#8aca5b', '#6aa943', '#8cc966', '#61a241'], 256,
  { blades: true, flowers: true, // I23 3周目: 色違いの 斑を 増やす (黄緑の 乾いた 草と 深い 緑)
    tones: ['#93d16a', '#5f9e42', '#86c258', '#a9cf62', '#579a3c', '#b9c86a'] });
grassTex.repeat.set(26, 26);
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(60, 48),
  new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const dirtTex = makeGroundTexture('#c49a6c', ['#b98a5a', '#cfa878', '#ad7f52', '#b2855a', '#d2ab7c'], 256,
  { pebbles: ['#a58a6a', '#8f7355', '#d8c3a0', '#7c6248', '#e0cba8'], tones: ['#b2855a', '#d2ab7c'], clumps: true }); // I23 2周目: 固まり + 色違い
dirtTex.repeat.set(6, 6);
// 道の 模様 (I23 3周目): 轍と ふちの 溶かしを 付けた 専用 の 土。広場は dirtTex のまま。
const roadTex = makeGroundTexture('#c49a6c', ['#b98a5a', '#cfa878', '#ad7f52', '#b2855a', '#d2ab7c'], 256,
  { pebbles: ['#a58a6a', '#8f7355', '#d8c3a0', '#7c6248', '#e0cba8'], tones: ['#b2855a', '#d2ab7c', '#a5825a'], clumps: true, ruts: true, edge: true });
const dirt = new THREE.Mesh(
  new THREE.CircleGeometry(9, 36),
  new THREE.MeshStandardMaterial({ map: dirtTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 })
);
dirt.rotation.x = -Math.PI / 2;
dirt.position.set(1.5, 0.02, -1);
dirt.receiveShadow = true;
scene.add(dirt);

// ================= もれび (I10 2周目) =================
// 草の 上に 静かな 陽だまりと 影の 斑。村の なまえが「こもれび」なので、
// 森の 輪の 周りに 陽だまりを 集めて 草地に ばらばらに 散らす。
// 動きは 無い ( ART: 明滅させない)。シード固定で いつも 同じ 斑。
// 土の 広場 (0.02) と 道 (0.024) は 不透明で この 上にあるので、
// 斑は 草の 上だけに 載る (深度テストで 自然に 隠れる)。
const dappleTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 1024;
  const g = c.getContext('2d');
  const rng = mulberry32(20261218);
  const S = 1024 / 120; // 1 m あたりの px (平面は 半径 60 を 覆う)
  // I23 3周目: 陽だまりを 白く ではなく 黄金色に (白く 飛ばない)
  const WARM = 'rgba(255,235,160,A)';
  const COOL = 'rgba(52,86,58,A)';
  const patch = (x, z, r, col, a) => {
    const px = (x + 60) * S, pz = (z + 60) * S, pr = r * S;
    const grad = g.createRadialGradient(px, pz, pr * 0.15, px, pz, pr);
    grad.addColorStop(0, col.replace('A', a.toFixed(3)));
    grad.addColorStop(0.55, col.replace('A', (a * 0.55).toFixed(3)));
    grad.addColorStop(1, col.replace('A', '0'));
    g.fillStyle = grad;
    g.beginPath();
    g.ellipse(px, pz, pr, pr * (0.72 + rng() * 0.5), rng() * Math.PI, 0, Math.PI * 2);
    g.fill();
  };
  //macro の 変化: うすい 大きい 斑を 数こ (草地が 一面に 単調に ならない用)
  for (let i = 0; i < 8; i++) {
    const a = rng() * Math.PI * 2, rad = rng() * 40;
    patch(Math.cos(a) * rad, Math.sin(a) * rad, 9 + rng() * 8, rng() < 0.5 ? WARM : COOL, 0.08);
  }
  // もれび: 森の 輪 (半径 14〜30) に 集めて、草地にも 散らす
  // I10 3周目: 陽だまりを もう一段 強く (村の なまえが「こもれび」なので、
  // 草の 上に 暖色の 光の 斑が はっきり 読めるように)。半数には さらに 小さい
  // 明るい 核を 重ねて、光の 中心が 見えるようにする (動きは 無い)。
  for (let i = 0; i < 46; i++) {
    const a = rng() * Math.PI * 2;
    const rad = i % 5 < 3 ? 14 + rng() * 16 : rng() * 40;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    const r = 2.2 + rng() * 3.4;
    patch(x, z, r, WARM, 0.30 + rng() * 0.16);
    if (i % 2 === 0) patch(x, z, r * 0.45, WARM, 0.10);
  }
  // 森の 奥に うすい 影を 数こ (木の 影は 動的なので、少々と うすく)
  for (let i = 0; i < 10; i++) {
    const a = rng() * Math.PI * 2, rad = 18 + rng() * 14;
    patch(Math.cos(a) * rad, Math.sin(a) * rad, 3 + rng() * 3.5, COOL, 0.14 + rng() * 0.09);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
let dappleMesh = null;
{
  const geo = new THREE.CircleGeometry(60, 48);
  geo.rotateX(-Math.PI / 2);
  const dapple = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
    map: dappleTex, transparent: true, depthWrite: false,
  }));
  dapple.position.y = 0.015;
  dapple.renderOrder = 0;
  scene.add(dapple);
  dappleMesh = dapple;
}

// ================= 花と石 (装飾) =================
{
  const rng = mulberry32(4242);
  const flowerColors = [0xff8fb0, 0xffd76e, 0x9ecbff, 0xffffff, 0xffb35c];
  // 花は draw call を減らすため InstancedMesh 2 つ (茎 + 頭。頭は instance ごとに色)
  const stemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.26, 5);
  const headGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f9f45, roughness: 1 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, 24);
  const heads = new THREE.InstancedMesh(headGeo, headMat, 24);
  stems.frustumCulled = false;
  heads.frustumCulled = false;
  heads.castShadow = true;
  const fm = new THREE.Matrix4();
  const fc = new THREE.Color();
  for (let i = 0; i < 24; i++) {
    const a = rng() * Math.PI * 2, r = 3.5 + rng() * 10;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    fm.makeTranslation(x, 0.13, z); stems.setMatrixAt(i, fm);
    fm.makeTranslation(x, 0.3, z); heads.setMatrixAt(i, fm);
    heads.setColorAt(i, fc.setHex(flowerColors[(rng() * flowerColors.length) | 0]));
  }
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  scene.add(stems, heads);
  // 石は 第23回 (I22) のInstancedMesh (広がる村) に 移した。
}

// ================= 雲 =================
const clouds = [];
{
  const cloudMat = new THREE.MeshLambertMaterial({ map: texCloud });
  const rng = mulberry32(99);
  for (let i = 0; i < 4; i++) {
    const g = new THREE.Group();
    for (let j = 0; j < 3; j++) {
      const s = new THREE.Mesh(new THREE.SphereGeometry(1.6 + rng() * 1.4, 10, 8), cloudMat);
      s.position.set(j * 2.2 - 2.2 + rng(), rng() * 0.8, rng() * 1.5);
      s.scale.y = 0.6;
      g.add(s);
    }
    g.position.set(-30 + i * 18 + rng() * 6, 17 + rng() * 4, -20 + rng() * 40);
    scene.add(g);
    clouds.push(g);
  }
}

// 雲の影: 地面を 流れる 柔らかな 暗い だ円 (InstancedMesh 1 個で 1 draw call)。
// 雲と 一緒に 流れる (ずれは 太陽の 角度の 半分ほど。影が 雲から 離れすぎない)
const cloudShadowTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(36, 50, 64, 0.30)');
  grad.addColorStop(0.6, 'rgba(36, 50, 64, 0.16)');
  grad.addColorStop(1, 'rgba(36, 50, 64, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const cloudShadows = [];
let cloudShadowIM = null;
{
  const csGeo = new THREE.CircleGeometry(1, 18);
  csGeo.rotateX(-Math.PI / 2);
  const csMat = new THREE.MeshBasicMaterial({ map: cloudShadowTex, transparent: true, depthWrite: false, opacity: 0.85 });
  cloudShadowIM = new THREE.InstancedMesh(csGeo, csMat, clouds.length);
  cloudShadowIM.frustumCulled = false;
  cloudShadowIM.renderOrder = 1;
  scene.add(cloudShadowIM);
  const rng = mulberry32(1234);
  for (let i = 0; i < clouds.length; i++) {
    cloudShadows.push({ sx: 4.6 + rng() * 2.2, sz: 3.0 + rng() * 1.4 });
  }
}

// ================= 木 =================
const trees = [];
let treeId = 0;
const trunkMat = new THREE.MeshStandardMaterial({ map: texTrunk, roughness: 1 });
// 森の木 4 種 (形と色が違う): まるこ葉 / まつ / 背の高的なポプラ / 花の木 (I11 2周目: 3 種 → 4 種)。
// 描画は全部 InstancedMesh (木ごとに Object3D を持たない)。
// まい frame、updateTreeMeshes が 状態 (位置・回転・縮尺) から 行列を 組んで instance に 書き込む。
const TRUNK_GEOS = [
  new THREE.CylinderGeometry(0.17, 0.25, 1.2, 7),  // まるこ葉: 太い幹
  new THREE.CylinderGeometry(0.14, 0.22, 1.0, 7),  // まつ
  new THREE.CylinderGeometry(0.1, 0.16, 1.9, 7),   // ポプラ: 細い幹
  new THREE.CylinderGeometry(0.12, 0.2, 1.5, 7),   // 花の木: 中くらいの幹
];
const TRUNK_MATS = [trunkMat, trunkMat, new THREE.MeshStandardMaterial({ map: texPoplar, roughness: 1 }),
  new THREE.MeshStandardMaterial({ map: texBirch, roughness: 1 })];
const TRUNK_Y = [0.6, 0.5, 0.95, 0.75];
const ROUND_BLOBS = [ // まるこ葉: 葉の房 4 こ [x, y, z, 半径]
  [0, 1.75, 0, 0.95], [0.55, 1.35, 0.25, 0.62], [-0.5, 1.45, -0.2, 0.58], [0.1, 2.35, -0.1, 0.55],
];
const PINE_CONES = [ // まつ: 三角の雲 3 段 [半径, 高さ, y, 色の番号]
  [0.95, 1.15, 1.35, 0], [0.75, 1.0, 1.95, 1], [0.52, 0.85, 2.5, 0],
];
const POP_BLOBS = [ // ポプラ: 縦に 3 個の葉 [x, y, z, 半径] (縦 1.25 倍)
  [0, 1.7, 0, 0.55], [0.12, 2.25, 0.05, 0.45], [-0.08, 2.7, 0, 0.34],
];
const BLOOM_BLOBS = [ // 花の木: 花の房 4 こ [x, y, z, 半径] (まるこ葉より やや 小ぶり)
  [0, 1.95, 0, 0.85], [0.55, 1.55, 0.25, 0.55], [-0.5, 1.6, -0.2, 0.52], [0.08, 2.5, -0.05, 0.5],
];
const LEAF_COLORS = COLORS.leaf.map(c => new THREE.Color(c));
// 色を 少し 暗く/明るく (個体差用。I23 3周目)
function shadeColor(c, f) { return new THREE.Color(c.getHex()).multiplyScalar(f); }
const PINE_COLORS = [new THREE.Color(0x3e9153), new THREE.Color(0x4da75f)];
const BLOOM_COLORS = [0xf6c9d8, 0xfadde6, 0xf3b8cd, 0xfde8ee].map(c => new THREE.Color(c));
const SAP_TRUNK_COLORS = [new THREE.Color(COLORS.trunk), new THREE.Color(COLORS.trunk), new THREE.Color(0xc79a5f), new THREE.Color(0xd8cbb2)];
const SAP_LEAF_COLORS = [LEAF_COLORS[1], PINE_COLORS[0], new THREE.Color(0x9ad05e), new THREE.Color(0xf2b8c8)];
// 芽の 2 枚目の葉 (育つと 外に 開く。I11 2周目)
const SAP_LEAF2_COLORS = [0x7ccf78, 0x5cbf63, 0xb8e07a, 0xfadde6].map(c => new THREE.Color(c));
const stumpMat = new THREE.MeshStandardMaterial({ map: texStump, roughness: 1 });
const stumpGeo = new THREE.CylinderGeometry(0.3, 0.38, 0.3, 9);
const stumpFaceGeo = new THREE.CircleGeometry(0.27, 9);
const stumpFaceMat = new THREE.MeshStandardMaterial({ map: texStumpFace, roughness: 1 });
const sapTrunkGeo = new THREE.CylinderGeometry(0.05, 0.07, 0.5, 6);
const sapLeafGeo = new THREE.SphereGeometry(0.3, 8, 6);

// 木の instance capacity: 46 + 10 (森の奥) = 56 本 → 一種 約 14 本。ゆとりをもつ。
const TREE_CAP = 40;
const STUMP_CAP = 128;
const whiteFlatMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texMottle, roughness: 0.9, flatShading: true });
const trunkIMs = TRUNK_GEOS.map((g, i) => {
  const im = new THREE.InstancedMesh(g, TRUNK_MATS[i], TREE_CAP);
  im.castShadow = true; im.frustumCulled = false; im.count = 0;
  scene.add(im); return im;
});
const leafRoundIM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), whiteFlatMat, TREE_CAP * 4);
leafRoundIM.castShadow = true; leafRoundIM.frustumCulled = false; leafRoundIM.count = 0; scene.add(leafRoundIM);
const conePineIM = new THREE.InstancedMesh(new THREE.ConeGeometry(1, 1, 8), whiteFlatMat, TREE_CAP * 3);
conePineIM.castShadow = true; conePineIM.frustumCulled = false; conePineIM.count = 0; scene.add(conePineIM);
// ポプラの葉: 色は instanceColor で持つ (金色に 差し替えられるため)。地は 白。
const leafPoplarIM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 8, 6),
  new THREE.MeshStandardMaterial({ color: 0xffffff, map: texMottle, roughness: 0.9, flatShading: true }), TREE_CAP * 3);
leafPoplarIM.castShadow = true; leafPoplarIM.frustumCulled = false; leafPoplarIM.count = 0; scene.add(leafPoplarIM);
// 花の木の 花 (ピンクの 房。金色に 差し替えられるため 色は instanceColor)
const leafBloomIM = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 9, 7), whiteFlatMat, TREE_CAP * 4);
leafBloomIM.castShadow = true; leafBloomIM.frustumCulled = false; leafBloomIM.count = 0; scene.add(leafBloomIM);
const stumpIM = new THREE.InstancedMesh(stumpGeo, stumpMat, STUMP_CAP);
stumpIM.castShadow = true; stumpIM.receiveShadow = true; stumpIM.frustumCulled = false; stumpIM.count = 0; scene.add(stumpIM);
const stumpFaceIM = new THREE.InstancedMesh(stumpFaceGeo, stumpFaceMat, STUMP_CAP);
stumpFaceIM.frustumCulled = false; stumpFaceIM.count = 0; scene.add(stumpFaceIM);
const sapTrunkIM = new THREE.InstancedMesh(sapTrunkGeo, whiteFlatMat, STUMP_CAP);
sapTrunkIM.frustumCulled = false; sapTrunkIM.count = 0; scene.add(sapTrunkIM);
const sapLeafIM = new THREE.InstancedMesh(sapLeafGeo, whiteFlatMat, STUMP_CAP);
sapLeafIM.castShadow = true; sapLeafIM.frustumCulled = false; sapLeafIM.count = 0; scene.add(sapLeafIM);
// 芽の 2 枚目の葉 (育つと 外に 開く。I11 2周目)
const sapLeaf2IM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 5), whiteFlatMat, STUMP_CAP);
sapLeaf2IM.castShadow = true; sapLeaf2IM.frustumCulled = false; sapLeaf2IM.count = 0; scene.add(sapLeaf2IM);
// 切り株のまわりの おが (切り株の間だけ 見える 平たい 円。I11 2周目)
const sawGeo = new THREE.CircleGeometry(0.55, 12);
sawGeo.rotateX(-Math.PI / 2);
const sawIM = new THREE.InstancedMesh(sawGeo,
  new THREE.MeshStandardMaterial({ color: 0xe8cd9a, map: texMottle, roughness: 1, transparent: true, opacity: 0.95, depthWrite: false }), STUMP_CAP);
sawIM.frustumCulled = false; sawIM.count = 0; scene.add(sawIM);
// 切る 幹の 切りこみ (I11 3周目): 切る人側の 幹に 暗い 楔が 現れ、
// 振る ごとに 深くなって いく (切り方progressが 一目で 分かる)。
// slot は stumpSlot を 共有する (切る間と 切り株の間は 同時に 見えない)。
const notchGeo = new THREE.BoxGeometry(0.17, 0.17, 0.17);
const notchIM = new THREE.InstancedMesh(notchGeo,
  new THREE.MeshStandardMaterial({ color: 0x54331c, map: texMottle, roughness: 1 }), STUMP_CAP);
notchIM.castShadow = false; notchIM.frustumCulled = false; notchIM.count = 0; scene.add(notchIM);
// 種ごとの 幹の 半径と こみの 高さ (local。TRUNK_GEOS の 下端に 合わせる)
const NOTCH_R = [0.2, 0.17, 0.12, 0.15];
const NOTCH_Y = [0.34, 0.3, 0.46, 0.38];

const variantCount = [0, 0, 0, 0]; // 種ごとの木の数 (instance slot)
let stumpCount = 0;             // 切り株・芽 の slot 数

function addTree(x, z, scale) {
  const variant = treeId % 4; // 順番に まるこ葉 → まつ → ポプラ → 花の木 (シードと無関係に 4 種混ざる)
  const nLeaf = (variant === 0 || variant === 3) ? 4 : 3;
  const trunkSlot = variantCount[variant]++;
  const leafSlot = (trunkSlot) * nLeaf;
  const t = {
    id: treeId++, x, z, scale, variant,
    r: 0.5 * scale,          // 幹の半径 ( getState 用 )
    reach: 1.9,              // 切れる距離
    state: 'ready',          // ready | chop | falling | land | stump | sap
    t: 0, chipT: 0,
    workerBusy: null,        // 雇った きる人 がかかっている木
    fallAxis: new THREE.Vector3(1, 0, 0),
    fallDir: { x: 1, z: 0 }, // 倒れる 向き (unit)
    rotQ: new THREE.Quaternion(), // 木全体 の 回転 (揺れ・倒れ)
    leafRot: [],             // 葉ごとの {x, z} (そよぎ)
    squashX: 1, squashY: 1,  // 地面に ついたときの つぶれ
    bounce: null,            // {t} 準備が できた ぽん
    stumpPop: -1,            // 切り株の ぽん タイマー (-1 は 再生していない)
    trunkSlot, leafSlot,
    stumpSlot: stumpCount, sapSlot: stumpCount,
    noRender: trunkSlot >= TREE_CAP || stumpCount >= STUMP_CAP,
  };
  stumpCount++;
  for (let i = 0; i < nLeaf; i++) t.leafRot.push({ x: 0, z: 0 });
  // 木ごとの 葉の 色かぶり (I23 3周目: 同種でも 1 本ずつ 色が 違う)
  {
    const jr = mulberry32(5000 + t.id);
    t.leafCols = [];
    for (let i = 0; i < nLeaf; i++) {
      const baseC = variant === 0 ? LEAF_COLORS[i % LEAF_COLORS.length]
        : variant === 1 ? PINE_COLORS[PINE_CONES[i][3]]
        : variant === 2 ? POP_COLOR
        : BLOOM_COLORS[i % BLOOM_COLORS.length];
      t.leafCols.push(shadeColor(baseC, 0.88 + jr() * 0.24));
    }
  }
  if (!t.noRender) {
    if (variant === 0) {
      for (let i = 0; i < 4; i++) leafRoundIM.setColorAt(leafSlot + i, t.leafCols[i]);
      leafRoundIM.instanceColor.needsUpdate = true;
      leafRoundIM.count = Math.max(leafRoundIM.count, leafSlot + 4);
    } else if (variant === 1) {
      for (let i = 0; i < 3; i++) conePineIM.setColorAt(leafSlot + i, t.leafCols[i]);
      conePineIM.instanceColor.needsUpdate = true;
      conePineIM.count = Math.max(conePineIM.count, leafSlot + 3);
    } else if (variant === 2) {
      for (let i = 0; i < 3; i++) leafPoplarIM.setColorAt(leafSlot + i, t.leafCols[i]);
      leafPoplarIM.instanceColor.needsUpdate = true;
      leafPoplarIM.count = Math.max(leafPoplarIM.count, leafSlot + 3);
    } else {
      for (let i = 0; i < 4; i++) leafBloomIM.setColorAt(leafSlot + i, t.leafCols[i]);
      leafBloomIM.instanceColor.needsUpdate = true;
      leafBloomIM.count = Math.max(leafBloomIM.count, leafSlot + 4);
    }
    trunkIMs[variant].count = Math.max(trunkIMs[variant].count, trunkSlot + 1);
    sapTrunkIM.setColorAt(t.sapSlot, SAP_TRUNK_COLORS[variant]);
    sapLeafIM.setColorAt(t.sapSlot, SAP_LEAF_COLORS[variant]);
    sapLeaf2IM.setColorAt(t.sapSlot, SAP_LEAF2_COLORS[variant]);
    sapTrunkIM.instanceColor.needsUpdate = true;
    sapLeafIM.instanceColor.needsUpdate = true;
    sapLeaf2IM.instanceColor.needsUpdate = true;
    sapTrunkIM.count = Math.max(sapTrunkIM.count, t.sapSlot + 1);
    sapLeafIM.count = Math.max(sapLeafIM.count, t.sapSlot + 1);
    sapLeaf2IM.count = Math.max(sapLeaf2IM.count, t.sapSlot + 1);
    stumpIM.count = Math.max(stumpIM.count, t.stumpSlot + 1);
    stumpFaceIM.count = Math.max(stumpFaceIM.count, t.stumpSlot + 1);
    sawIM.count = Math.max(sawIM.count, t.stumpSlot + 1);
    notchIM.count = Math.max(notchIM.count, t.stumpSlot + 1);
  }
  trees.push(t);
}

// 切る人から 遠ざかる 向きに 倒れ始める
function startTreeFall(t, cx, cz) {
  let fx = t.x - cx, fz = t.z - cz;
  const fl = Math.hypot(fx, fz) || 1;
  fx /= fl; fz /= fl;
  t.fallAxis.set(fz, 0, -fx); // 倒れる回転軸
  t.fallDir.x = fx; t.fallDir.z = fz;
  t.leafDrop = false; // 倒れる 途中の 散り葉 の 目印 (I11 3周目)
  t.state = 'falling'; t.t = 0;
}

const _swayAxis = new THREE.Vector3();
const _breezeAxis = new THREE.Vector3(0, 0, 1); // I28 2周目: 木全体 の そよぎ 軸 (風は +x 方向)
// 切る人の方に 揺れる (葉は 少し遅れて 震える)
function treeShake(t, cx, cz, tt, amp) {
  const dx = cx - t.x, dz = cz - t.z;
  const fl = Math.hypot(dx, dz) || 1;
  _swayAxis.set(dz / fl, 0, -dx / fl);
  t.rotQ.setFromAxisAngle(_swayAxis, Math.sin(tt * 26) * amp * Math.min(1, tt * 2));
  for (let i = 0; i < t.leafRot.length; i++) {
    t.leafRot[i].z = Math.sin(tt * 26 - 0.6 - i * 0.5) * amp * 0.9;
    t.leafRot[i].x = Math.sin(tt * 22 - 0.4 - i * 0.4) * amp * 0.6;
  }
}
function treeResetShake(t) {
  t.rotQ.identity();
  for (const r of t.leafRot) { r.x = 0; r.z = 0; }
}

// 金色の木: 葉が 金色 になり、切ると 木材が 3 本 取れる。
// 生え直し のとき (sap → ready) に 時々 金色で 戻る (goldRng は シード 固定)。
const goldRng = mulberry32(90210);
const GOLD_ROUND = [0xf7c948, 0xffd76e, 0xf0b429, 0xffe08a].map(c => new THREE.Color(c));
const GOLD_PINE = [new THREE.Color(0xe8b93a), new THREE.Color(0xf7d154)];
const GOLD_POP = new THREE.Color(0xf2c14e);
const POP_COLOR = new THREE.Color(0x9ad05e);
function setTreeGold(t, on) {
  t.golden = !!on;
  if (t.noRender) return;
  if (t.variant === 0) {
    for (let i = 0; i < 4; i++) leafRoundIM.setColorAt(t.leafSlot + i, on ? GOLD_ROUND[i % GOLD_ROUND.length] : t.leafCols[i]);
    leafRoundIM.instanceColor.needsUpdate = true;
  } else if (t.variant === 1) {
    for (let i = 0; i < 3; i++) conePineIM.setColorAt(t.leafSlot + i, on ? GOLD_PINE[PINE_CONES[i][3]] : t.leafCols[i]);
    conePineIM.instanceColor.needsUpdate = true;
  } else if (t.variant === 2) {
    for (let i = 0; i < 3; i++) leafPoplarIM.setColorAt(t.leafSlot + i, on ? GOLD_POP : t.leafCols[i]);
    leafPoplarIM.instanceColor.needsUpdate = true;
  } else {
    for (let i = 0; i < 4; i++) leafBloomIM.setColorAt(t.leafSlot + i, on ? GOLD_ROUND[i % GOLD_ROUND.length] : t.leafCols[i]);
    leafBloomIM.instanceColor.needsUpdate = true;
  }
}

// 木の描画: 状態から まい frame 行列を 組んで instance に 書き込む。
// 見えない 木は 縮尺 0 の 行列 (描画は するが 三角形が 潰れて 見えない)。
const _tmBase = new THREE.Matrix4(), _tmTmp = new THREE.Matrix4(), _tmOut = new THREE.Matrix4(), _tmTmp2 = new THREE.Matrix4(), _tmTmp3 = new THREE.Matrix4();
const _tq = new THREE.Quaternion(), _te = new THREE.Euler(), _tv = new THREE.Vector3(), _tv2 = new THREE.Vector3();
const _zeroM = new THREE.Matrix4(); _zeroM.elements.fill(0); // 見えない 用の 潰れた 行列
const _identQ = new THREE.Quaternion();
const _rotFaceX = new THREE.Matrix4().makeRotationX(-Math.PI / 2);
function updateTreeMeshes(dt) {
  for (const t of trees) {
    if (t.noRender) continue;
    const vis = t.state === 'ready' || t.state === 'chop' || t.state === 'falling' || t.state === 'land';
    // 準備ができた ぽん (縦に 弾む)
    let bounceS = 1;
    if (t.bounce) {
      t.bounce.t += dt;
      const k = Math.min(1, t.bounce.t / 0.5);
      bounceS = k < 0.6 ? 0.5 + (k / 0.6) * 0.65 : 1.15 - ((k - 0.6) / 0.4) * 0.15;
      if (k >= 1) t.bounce = null;
    }
    let sx = t.scale, sy = t.scale, sz = t.scale;
    if (!vis) { sx = 0; sy = 0; sz = 0; }
    else {
      sy *= bounceS;
      sy *= t.squashY; sx *= t.squashX; sz *= t.squashX;
    }
    _tmBase.compose(_tv.set(t.x, 0, t.z), t.rotQ, _tv2.set(sx, sy, sz));
    // 幹
    _tmTmp.makeTranslation(0, TRUNK_Y[t.variant], 0);
    trunkIMs[t.variant].setMatrixAt(t.trunkSlot, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    // 葉 (まるこ葉と 花の木は 房 4 こ。描く IMだけ 違う)
    if (t.variant === 0 || t.variant === 3) {
      const im = t.variant === 0 ? leafRoundIM : leafBloomIM;
      const blobs = t.variant === 0 ? ROUND_BLOBS : BLOOM_BLOBS;
      for (let i = 0; i < 4; i++) {
        const b = blobs[i], r = t.leafRot[i];
        _te.set(r.x, 0, r.z); _tq.setFromEuler(_te);
        _tmTmp.compose(_tv.set(b[0], b[1], b[2]), _tq, _tv2.set(b[3], b[3], b[3]));
        im.setMatrixAt(t.leafSlot + i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      }
    } else if (t.variant === 1) {
      for (let i = 0; i < 3; i++) {
        const c = PINE_CONES[i], r = t.leafRot[i];
        _te.set(r.x, 0, r.z); _tq.setFromEuler(_te);
        _tmTmp.compose(_tv.set(0, c[2], 0), _tq, _tv2.set(c[0], c[1], c[0]));
        conePineIM.setMatrixAt(t.leafSlot + i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      }
    } else {
      for (let i = 0; i < 3; i++) {
        const b = POP_BLOBS[i], r = t.leafRot[i];
        _te.set(r.x, 0, r.z); _tq.setFromEuler(_te);
        _tmTmp.compose(_tv.set(b[0], b[1], b[2]), _tq, _tv2.set(b[3], b[3] * 1.25, b[3]));
        leafPoplarIM.setMatrixAt(t.leafSlot + i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      }
    }
    // 切りこみ (I11 3周目): 切る人側の 幹に 暗い 楔が 深くなる。
    // 主人公: 進み (t.t / 切る時間) で 深く + 振り下ろし (おのの 周期と 同じ
    // chipT) の 直後 に ひと押し 深くなる。雇った きる人: かかっている 時間で 深く。
    let notchS = 0, notchYaw = 0;
    if (t.state === 'chop') {
      const prog = Math.min(1, t.t / chopTimeNow());
      const period = 1 / (2.2 + Math.min(chopCombo, 5) * 0.16);
      const u = Math.max(0, Math.min(1, t.chipT / period)); // 当たる 直後 1 → 次まで 0
      notchS = (0.55 + prog * 0.8) * (1 + 0.2 * u * u);
      notchYaw = Math.atan2(-(player.z - t.z), player.x - t.x);
    } else if (t.workerBusy && t.workerBusy.target === t && t.workerBusy.chopT > 0) {
      const w = t.workerBusy;
      notchS = 0.55 + Math.min(1, w.chopT / CFG.chopTime) * 0.8;
      notchYaw = Math.atan2(-(w.z - t.z), w.x - t.x);
    }
    if (notchS > 0) {
      // local: +x 方向が 切る人を 向く。楔は 45° 回して ひしめ の 断面 (Vの こみ)。
      _te.set(Math.PI / 4, 0, 0); _tq.setFromEuler(_te);
      _tmTmp.compose(_tv.set(NOTCH_R[t.variant], NOTCH_Y[t.variant], 0), _tq, _tv2.set(notchS, notchS, notchS));
      _tmTmp2.makeRotationY(notchYaw);
      _tmTmp3.multiplyMatrices(_tmBase, _tmTmp2);
      notchIM.setMatrixAt(t.stumpSlot, _tmOut.multiplyMatrices(_tmTmp3, _tmTmp));
    } else {
      notchIM.setMatrixAt(t.stumpSlot, _zeroM);
    }
    // 切り株 (切れたときに ぽん と 出る)
    let stumpS = 0;
    if (t.state === 'stump') {
      if (t.stumpPop >= 0) {
        t.stumpPop += dt;
        const k = Math.min(1, t.stumpPop / 0.4);
        stumpS = k < 0.6 ? (k / 0.6) * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2;
        if (k >= 1) t.stumpPop = -1;
      } else stumpS = 1;
    }
    if (stumpS > 0) {
      _tmBase.compose(_tv.set(t.x, 0.15, t.z), _identQ, _tv2.set(stumpS, stumpS, stumpS));
      stumpIM.setMatrixAt(t.stumpSlot, _tmOut);
      _tmTmp.makeTranslation(0, 0.151, 0);
      _tmTmp2.multiplyMatrices(_tmTmp, _rotFaceX);
      stumpFaceIM.setMatrixAt(t.stumpSlot, _tmOut.multiplyMatrices(_tmBase, _tmTmp2));
      // まわりの おが (切り株の ぽんと 一緒に 出る)
      _tmBase.compose(_tv.set(t.x, 0.028, t.z), _identQ, _tv2.set(stumpS, 1, stumpS));
      sawIM.setMatrixAt(t.stumpSlot, _tmOut);
    } else {
      stumpIM.setMatrixAt(t.stumpSlot, _zeroM);
      stumpFaceIM.setMatrixAt(t.stumpSlot, _zeroM);
      sawIM.setMatrixAt(t.stumpSlot, _zeroM);
    }
    // 芽 (育ちながら ゆらゆら)
    let sapS = 0;
    if (t.state === 'sap') sapS = t.scale * (0.01 + Math.min(1, t.t / CFG.saplingGrow) * 0.99);
    if (sapS > 0) {
      const k = Math.min(1, t.t / CFG.saplingGrow);
      const sway = Math.sin(animT * 3 + t.id) * 0.09 * k; // 育ちながら ゆらゆら
      _te.set(0, 0, sway); _tq.setFromEuler(_te);
      _tmBase.compose(_tv.set(t.x, 0, t.z), _tq, _tv2.set(sapS, sapS, sapS));
      _tmTmp.makeTranslation(0, 0.25, 0);
      sapTrunkIM.setMatrixAt(t.sapSlot, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      _tmTmp.makeTranslation(0, 0.6, 0);
      sapLeafIM.setMatrixAt(t.sapSlot, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      // 2 枚目の葉: 育つと 外に 開く (开いた 芽が 2 枚の葉に 見える)
      _te.set(0, 0, 0.35 + k * 0.85 + sway * 0.5); _tq.setFromEuler(_te);
      const ls = 0.4 + k * 0.6;
      _tmTmp.compose(_tv.set(0.16, 0.42 + k * 0.2, 0), _tq, _tv2.set(ls, ls, ls));
      sapLeaf2IM.setMatrixAt(t.sapSlot, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    } else {
      sapTrunkIM.setMatrixAt(t.sapSlot, _zeroM);
      sapLeafIM.setMatrixAt(t.sapSlot, _zeroM);
      sapLeaf2IM.setMatrixAt(t.sapSlot, _zeroM);
    }
  }
  for (const im of trunkIMs) im.instanceMatrix.needsUpdate = true;
  leafRoundIM.instanceMatrix.needsUpdate = true;
  conePineIM.instanceMatrix.needsUpdate = true;
  leafPoplarIM.instanceMatrix.needsUpdate = true;
  leafBloomIM.instanceMatrix.needsUpdate = true;
  stumpIM.instanceMatrix.needsUpdate = true;
  stumpFaceIM.instanceMatrix.needsUpdate = true;
  sawIM.instanceMatrix.needsUpdate = true;
  notchIM.instanceMatrix.needsUpdate = true;
  sapTrunkIM.instanceMatrix.needsUpdate = true;
  sapLeafIM.instanceMatrix.needsUpdate = true;
  sapLeaf2IM.instanceMatrix.needsUpdate = true;
}

{
  const rng = mulberry32(20261217);
  let placed = 0;
  for (let i = 0; i < 200 && placed < 46; i++) {
    const a = rng() * Math.PI * 2;
    const rad = 15.5 + rng() * 13;
    addTree(Math.cos(a) * rad, Math.sin(a) * rad, 0.85 + rng() * 0.5);
    placed++;
  }
  // はじめから 時々 金色の木 (シード 固定なので 毎回 同じ 本数・同じ 場所)
  for (const t of trees) if (goldRng() < 0.07) setTreeGold(t, true);
}

// ================= 家 =================
const HOUSE = { x: 0, z: -6.5 };
{
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.2, 2.8), wallMat);
  wall.position.y = 1.1; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.85, 1.7, 4), roofHouseMat);
  roof.position.y = 3.0; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.3, 0.1), doorMat);
  door.position.set(0, 0.65, 1.42);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x9ecbff, roughness: 0.4 }));
  win.position.set(-1.0, 1.3, 1.42);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.9, 0.4), brickMat);
  chim.position.set(1.0, 3.1, -0.5); chim.castShadow = true;
  g.add(wall, roof, door, win, chim);
  g.position.set(HOUSE.x, 0, HOUSE.z);
  scene.add(g);
}

// ================= 木材置き場 =================
const DEPOT = { x: 3.2, z: -4.2, r: 2.0 };
const woodPile = new THREE.Group();
{
  const g = new THREE.Group();
  const plat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.16, 1.7), plankMat);
  plat.position.y = 0.08; plat.castShadow = true; plat.receiveShadow = true;
  g.add(plat);
  const postGeo = new THREE.CylinderGeometry(0.07, 0.09, 1.7, 6);
  [[-1.05, -0.7], [1.05, -0.7]].forEach(p => {
    const post = new THREE.Mesh(postGeo, trunkMat);
    post.position.set(p[0], 0.85, p[1]); post.castShadow = true;
    g.add(post);
  });
  const awn = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 1.2), awningRedMat);
  awn.position.set(0, 1.75, -0.35); awn.rotation.x = 0.25; awn.castShadow = true;
  g.add(awn);
  g.position.set(DEPOT.x, 0, DEPOT.z);
  scene.add(g);
  woodPile.position.set(DEPOT.x, 0.16, DEPOT.z);
  scene.add(woodPile);
}
const pileLogGeo = new THREE.BoxGeometry(0.62, 0.16, 0.16);
const pileLogMat = PILE_LOG_MATS[0];
function updateWoodPile(popNew) {
  const show = Math.min(S.wood, 18);
  while (woodPile.children.length < show) {
    const i = woodPile.children.length;
    const m = new THREE.Mesh(pileLogGeo, PILE_LOG_MATS[i % PILE_LOG_MATS.length]);
    const layer = i % 6, row = ((i / 6) | 0);
    m.position.set((layer % 3 - 1) * 0.66, 0.08 + row * 0.17 + (layer > 2 ? 0.0 : 0), (layer > 2 ? 0.2 : -0.1));
    m.rotation.y = (i * 0.37) % 0.5 - 0.25;
    m.castShadow = true;
    woodPile.add(m);
    // 飛んで着いた時は「ぽん」(開き直しの 再構築 時は 出さない)
    if (popNew) { m.scale.setScalar(0.01); popAnims.push({ mesh: m, t: 0 }); }
  }
  while (woodPile.children.length > show) woodPile.remove(woodPile.children[woodPile.children.length - 1]);
}

// ================= 建てる場所 (pad) =================
const WHAT_LABEL = {
  fence: '柵', hut: 'どうぶつの小屋', kitchen: '加工場', shop: '店',
  'hire:lumber': 'きを きる 人', 'hire:rancher': '世話を する 人',
  'hire:cook': '加工する 人', 'hire:seller': '売る 人',
  'land:2': '森の奥の土地', 'pen:2': '2 つ目の柵', 'hearth': '大きなかまど',
  'shop2': '店の 2 つ目の棚', 'kitchen:2': '2 つ目の加工場', 'mill': '水車',
  flower: '花畑の道', 'dish:2': '新しい料理', 'fence:3': '3 つ目の柵', 'shop:3': '大きな店',
  'up:basket': 'おおかご', 'up:shoes': 'すぐはしる くつ', 'up:axe': 'よいおの',
};

function makeSignTexture(what) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 88;
  const g = c.getContext('2d');
  g.fillStyle = '#caa06a'; g.fillRect(0, 0, 128, 88);
  g.strokeStyle = '#5c3d22'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath();
  if (what === 'fence') {
    g.moveTo(24, 62); g.lineTo(24, 26); g.moveTo(64, 62); g.lineTo(64, 26); g.moveTo(104, 62); g.lineTo(104, 26);
    g.moveTo(14, 40); g.lineTo(114, 40); g.moveTo(14, 54); g.lineTo(114, 54);
  } else if (what === 'hut') {
    g.moveTo(20, 62); g.lineTo(64, 24); g.lineTo(108, 62); g.closePath();
    g.moveTo(56, 62); g.lineTo(56, 44); g.lineTo(72, 44); g.lineTo(72, 62);
  } else if (what === 'kitchen') {
    g.moveTo(30, 44); g.lineTo(98, 44); g.lineTo(88, 64); g.lineTo(40, 64); g.closePath();
    g.moveTo(52, 34); g.quadraticCurveTo(46, 26, 52, 18); g.moveTo(76, 34); g.quadraticCurveTo(70, 26, 76, 18);
  } else if (what === 'hire:lumber') {
    // おの
    g.moveTo(42, 64); g.lineTo(84, 26);
    g.moveTo(66, 18); g.lineTo(96, 30); g.lineTo(84, 50); g.closePath();
  } else if (what === 'hire:rancher') {
    // くし (せわ の ホウキ)
    g.moveTo(64, 64); g.lineTo(64, 26);
    g.moveTo(48, 26); g.lineTo(48, 42); g.moveTo(64, 26); g.lineTo(64, 42); g.moveTo(80, 26); g.lineTo(80, 42);
    g.moveTo(48, 42); g.lineTo(80, 42);
  } else if (what === 'hire:cook') {
    // なべ と けむり
    g.moveTo(36, 42); g.lineTo(92, 42); g.lineTo(84, 64); g.lineTo(44, 64); g.closePath();
    g.moveTo(56, 32); g.quadraticCurveTo(50, 24, 56, 16); g.moveTo(74, 32); g.quadraticCurveTo(68, 24, 74, 16);
  } else if (what === 'hire:seller') {
    // コイン
    g.moveTo(84, 42); g.arc(64, 42, 20, 0, Math.PI * 2);
    g.moveTo(58, 42); g.lineTo(70, 42); g.moveTo(64, 34); g.lineTo(64, 50);
  } else if (what === 'land:2') {
    // き (森の奥)
    g.moveTo(64, 64); g.lineTo(64, 42);
    g.moveTo(86, 32); g.arc(64, 32, 22, 0, Math.PI * 2);
  } else if (what === 'pen:2') {
    // 柵 (1 つ目と同じ絵)
    g.moveTo(24, 62); g.lineTo(24, 26); g.moveTo(64, 62); g.lineTo(64, 26); g.moveTo(104, 62); g.lineTo(104, 26);
    g.moveTo(14, 40); g.lineTo(114, 40); g.moveTo(14, 54); g.lineTo(114, 54);
  } else if (what === 'hearth') {
    // 大きな なべ
    g.moveTo(32, 40); g.lineTo(96, 40); g.lineTo(86, 64); g.lineTo(42, 64); g.closePath();
    g.moveTo(40, 32); g.lineTo(88, 32);
    g.moveTo(56, 24); g.quadraticCurveTo(50, 16, 56, 10); g.moveTo(74, 24); g.quadraticCurveTo(68, 16, 74, 10);
  } else if (what === 'kitchen:2') {
    // なべ と けむり (加工場と同じ絵)
    g.moveTo(30, 44); g.lineTo(98, 44); g.lineTo(88, 64); g.lineTo(40, 64); g.closePath();
    g.moveTo(52, 34); g.quadraticCurveTo(46, 26, 52, 18); g.moveTo(76, 34); g.quadraticCurveTo(70, 26, 76, 18);
  } else if (what === 'mill') {
    // 水車 (丸と 8 本の  spokes)
    g.moveTo(88, 42); g.arc(64, 42, 24, 0, Math.PI * 2);
    g.moveTo(64, 18); g.lineTo(64, 66); g.moveTo(40, 42); g.lineTo(88, 42);
    g.moveTo(47, 25); g.lineTo(81, 59); g.moveTo(81, 25); g.lineTo(47, 59);
  } else if (what === 'flower') {
    // 花 (茎と 5 枚の花びら)
    g.moveTo(64, 38); g.lineTo(64, 64);
    g.moveTo(70, 26); g.arc(64, 26, 6, 0, Math.PI * 2);
    g.moveTo(73, 20); g.arc(68, 20, 5, 0, Math.PI * 2);
    g.moveTo(73, 32); g.arc(68, 32, 5, 0, Math.PI * 2);
    g.moveTo(65, 20); g.arc(60, 20, 5, 0, Math.PI * 2);
    g.moveTo(65, 32); g.arc(60, 32, 5, 0, Math.PI * 2);
  } else if (what === 'dish:2') {
    // 皿 と けむり
    g.moveTo(36, 46); g.lineTo(92, 46); g.lineTo(84, 60); g.lineTo(44, 60); g.closePath();
    g.moveTo(56, 36); g.quadraticCurveTo(50, 28, 56, 20); g.moveTo(74, 36); g.quadraticCurveTo(68, 28, 74, 20);
  } else if (what === 'fence:3') {
    // 柵 と まちの 動物 (3 つ目の柵)
    g.moveTo(20, 26); g.lineTo(20, 62); g.moveTo(64, 26); g.lineTo(64, 62); g.moveTo(108, 26); g.lineTo(108, 62);
    g.moveTo(12, 36); g.lineTo(116, 36);
    g.moveTo(71, 54); g.arc(60, 54, 11, 0, Math.PI * 2);
    g.moveTo(85, 46); g.arc(79, 46, 6, 0, Math.PI * 2);
  } else if (what === 'shop:3') {
    // 大きな店 (建物と 屋根と 小旗)
    g.moveTo(30, 64); g.lineTo(30, 40); g.lineTo(98, 40); g.lineTo(98, 64); g.closePath();
    g.moveTo(24, 40); g.lineTo(64, 18); g.lineTo(104, 40); g.closePath();
    g.moveTo(64, 18); g.lineTo(64, 8); g.moveTo(64, 8); g.lineTo(76, 12); g.lineTo(64, 16);
    g.moveTo(56, 64); g.lineTo(56, 50); g.lineTo(72, 50); g.lineTo(72, 64);
  } else if (what === 'up:basket') {
    // かご (台形 + 持ち手 + 織りの線)
    g.moveTo(38, 36); g.lineTo(90, 36); g.lineTo(82, 64); g.lineTo(46, 64); g.closePath();
    g.moveTo(46, 36); g.arc(64, 36, 18, Math.PI, 0);
    g.moveTo(42, 47); g.lineTo(86, 47); g.moveTo(44, 56); g.lineTo(84, 56);
  } else if (what === 'up:shoes') {
    // くつ (つまさきが 上を向いた 1 足)
    g.moveTo(30, 58); g.lineTo(30, 38); g.lineTo(48, 38);
    g.quadraticCurveTo(70, 40, 92, 52); g.quadraticCurveTo(98, 55, 98, 58); g.closePath();
    g.moveTo(30, 58); g.lineTo(98, 58);
  } else if (what === 'up:axe') {
    // おの (きる人より 大きい。柄に 銀の バンド)
    g.moveTo(40, 64); g.lineTo(80, 26);
    g.moveTo(62, 16); g.lineTo(94, 28); g.lineTo(82, 50); g.closePath();
    g.moveTo(66, 24); g.lineTo(58, 34);
  } else if (what === 'meat') {
    // 肉 (丸い 塊と 明るい 結び目。I02 3周目)
    g.moveTo(84, 46); g.arc(62, 46, 22, 0, Math.PI * 2);
    g.moveTo(79, 28); g.arc(72, 28, 7, 0, Math.PI * 2);
  } else {
    // 店 (ひよりの絵)
    g.moveTo(22, 40); g.lineTo(106, 40); g.lineTo(98, 64); g.lineTo(30, 64); g.closePath();
    g.moveTo(22, 40); g.lineTo(30, 22); g.lineTo(98, 22); g.lineTo(106, 40);
  }
  g.stroke();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// しま模様の 布 (肉の台の よこ幕。I02 3周目)
function makeStripeTexture(c1, c2) {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = c1; g.fillRect(0, 0, 64, 64);
  g.fillStyle = c2;
  for (let i = 0; i < 4; i++) g.fillRect(i * 16 + 4, 0, 8, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

const spots = []; // { def, haveWood, haveMoney, done, count, mark, ring, sign, buildT }
// I05 4周目: 雇う場所の 進み 旗 (柱 + 小さい 旗 3 枚)。雇うたびしごとの
// からだの色 (WORKER_DEFS.body と 同じ) の 旗が 「ぽん」で 立つ。3 枚で 満員。
// 旗は 立て札の グループの 外に 置くので、3/3 で 立て札が 隠れても 残る。
const HIRE_FLAG_COLORS = { lumber: 0xe08a3c, rancher: 0x5fb85f, cook: 0xe05f5f, seller: 0xf4c445 };
function addHireFlags(s) {
  const grp = new THREE.Group();
  const px = s.r * 0.7 + 0.55, pz = -s.r * 0.55 + 0.45; // 立て札のそば・広場の方へ
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 1.4, 6), trunkMat);
  pole.position.set(px, 0.7, pz); pole.castShadow = true;
  grp.add(pole);
  const color = HIRE_FLAG_COLORS[s.what.slice('hire:'.length)] || 0xffffff;
  const pennants = [];
  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    holder.position.set(px + 0.16, 1.24 - i * 0.2, pz);
    // 小さい よこ旗 (柱から +x へ 広がる)。コーンに すると 屋根と 間違えられるため
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.15, 0.03),
      new THREE.MeshStandardMaterial({ color: tintHex(color, [1, 0.93, 1.07][i]), roughness: 0.9 }));
    flag.castShadow = true;
    holder.add(flag);
    holder.visible = false; // 雇うまで 見えない
    grp.add(holder);
    pennants.push(holder);
  }
  grp.position.set(s.x, 0, s.z);
  grp.visible = !!s.open;
  scene.add(grp);
  return { grp, pennants };
}

function addSpot(def) {
  const s = Object.assign({ haveWood: 0, haveMoney: 0, done: false, count: 0, buildT: 0, pending: 0, pendingMoney: 0, payT: 0, mark: null, sign: null }, def);
  if (s.kind === 'pad') {
    const grp = new THREE.Group();
    const mark = new THREE.Mesh(new THREE.CircleGeometry(s.r, 26),
      new THREE.MeshBasicMaterial({ color: COLORS.mark, transparent: true, opacity: 0.5, depthWrite: false }));
    mark.rotation.x = -Math.PI / 2; mark.position.y = 0.03;
    const ring = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.13, s.r, 26),
      new THREE.MeshBasicMaterial({ color: COLORS.markRing, transparent: true, opacity: 0.9, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.035;
    // I12 3周目: 進み弧 (金)。払いくらい (飛んでいる物も 含む) で 輪が
    // 埋まって いく。geometry は 作り直さず drawRange で 一部分だけ 描く。
    const prog = new THREE.Mesh(new THREE.RingGeometry(s.r - 0.13, s.r, 40, 1),
      new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0.95, depthWrite: false }));
    prog.rotation.x = -Math.PI / 2; prog.position.y = 0.038;
    prog.visible = false;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.15, 6), trunkMat);
    post.position.set(s.r * 0.7, 0.57, -s.r * 0.55); post.castShadow = true;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.54, 0.06),
      [0, 1, 2, 3, 4, 5].map(i => i === 4
        ? new THREE.MeshStandardMaterial({ map: makeSignTexture(s.what), roughness: 1 })
        : signPostMat));
    board.position.set(s.r * 0.7, 1.15, -s.r * 0.55);
    board.rotation.y = -0.4;
    board.castShadow = true;
    grp.add(mark, ring, prog, post, board);
    grp.position.set(s.x, 0, s.z);
    grp.visible = !!s.open;
    scene.add(grp);
    s.mark = mark; s.ring = ring; s.prog = prog; s.sign = grp;
    if (s.group === 'hire') s.flags = addHireFlags(s); // I05 4周目: 進み 旗
  }
  spots.push(s);
}

// core (順番に開く)
addSpot({ id: 'fence1', kind: 'pad', what: 'fence', group: 'core', x: 8.5, z: 2.5, r: 1.7, open: true, needWood: CFG.fenceNeedWood, needMoney: 0 });
addSpot({ id: 'hut1', kind: 'pad', what: 'hut', group: 'core', x: 12.5, z: 10.5, r: 1.7, open: false, needWood: 12, needMoney: 0 });
addSpot({ id: 'kitchen1', kind: 'pad', what: 'kitchen', group: 'core', x: -8, z: 4.5, r: 1.7, open: false, needWood: 15, needMoney: 0 });
addSpot({ id: 'shop1', kind: 'pad', what: 'shop', group: 'core', x: -8.5, z: -2.5, r: 1.7, open: false, needWood: 20, needMoney: 0 });
// hire (1 人売れたら開く。払うと雇える。3 人まで・雇うたびに値段が上がる)
['lumber', 'rancher', 'cook', 'seller'].forEach((w, i) => {
  addSpot({ id: 'hire:' + w, kind: 'pad', what: 'hire:' + w, group: 'hire', x: -11.5, z: -0.5 - i * 2, r: 1.3, open: false, needWood: 0, needMoney: CFG.hireBase });
});
// expand (10 個)。店の建成後、この順に 1 つずつ開く (refreshSpotOpen)。
// 広げるほど 値段が上がる 並び (後半は 30 分では 終わらない)。効果は buildXxx と
// cookIntervalNow / customerIntervalNow / queueCapNow / regrowNow / dishPriceNow を見る。
[
  { id: 'land:2', what: 'land:2', x: 19, z: -7, needWood: 10, needMoney: 80 },
  { id: 'pen:2', what: 'pen:2', x: 21.5, z: 12.5, needWood: 18, needMoney: 170 },
  { id: 'hearth', what: 'hearth', x: 4.5, z: 7.5, needWood: 16, needMoney: 280 },
  { id: 'shop2', what: 'shop2', x: -14, z: -7, needWood: 22, needMoney: 420 },
  { id: 'kitchen:2', what: 'kitchen:2', x: -14, z: 9, needWood: 26, needMoney: 580 },
  { id: 'mill', what: 'mill', x: 4.5, z: -13.5, needWood: 30, needMoney: 760 },
  { id: 'flower', what: 'flower', x: 0, z: 11, needWood: 12, needMoney: 960 },
  { id: 'dish:2', what: 'dish:2', x: -4.5, z: 12.5, needWood: 16, needMoney: 1200 },
  // 第90回 (I20 3周目): 後半の 広げる物 2 つ (最後に 足すので 30 分の 序盤は 変わらない)。
  // 北の 牧場 (動物が 2 匹 増える) と 大きな店 (客の 列が 2 人 延びて 値段が 上がる)。
  { id: 'fence:3', what: 'fence:3', x: -5, z: 24, needWood: 20, needMoney: 1500 },
  { id: 'shop:3', what: 'shop:3', x: -16, z: -13, needWood: 24, needMoney: 1900 },
].forEach(e => addSpot({ id: e.id, kind: 'pad', what: e.what, group: 'expand', x: e.x, z: e.z, r: 1.5, open: false, needWood: e.needWood, needMoney: e.needMoney }));
// upgrade (3 つ)。店の建成後に開く。お金だけで 上げる (木材は 使わない)。
// 効果: かご carryMax 10→16 / くつ playerSpeed 4.2→5.2 / おの chopTime 1.1→0.8。
// 上げると 見た目も 少し変わる (背中に かご・青い くつ・金の おの)。
// 場所は 広げる場所へ 歩く道 (特に mill へ の 南の道) から 外して 置く。
[
  { id: 'up:basket', what: 'up:basket', x: -4.5, z: -8.5, needMoney: 90 },
  { id: 'up:shoes', what: 'up:shoes', x: 0, z: -10.5, needMoney: 130 },
  { id: 'up:axe', what: 'up:axe', x: 5.6, z: -9.5, needMoney: 170 },
].forEach(e => addSpot({ id: e.id, kind: 'pad', what: e.what, group: 'upgrade', x: e.x, z: e.z, r: 1.4, open: false, needWood: 0, needMoney: e.needMoney }));

// depot spot (表示なし・用は state にだけ)
const depotSpot = { id: 'depot', kind: 'depot', x: DEPOT.x, z: DEPOT.z, r: DEPOT.r, open: true };

// ================= 柵を建てる =================
const fenceLogsMat = new THREE.MeshStandardMaterial({ map: texFencePost, roughness: 1 });
const bounceAnims = []; // { group, t }
// 柵のかんたんな組 (門は西側の中央 1.6 あき)。中心 (cx, cz)・幅 w・奥 d。
function fenceGroup(cx, cz, w, d) {
  const g = new THREE.Group();
  // 支柱は丸いカプセル (上端がまっすぐ切れない、やわらかい形)
  const postGeo = new THREE.CapsuleGeometry(0.09, 0.72, 3, 7);
  function post(x, z) {
    const p = new THREE.Mesh(postGeo, fenceLogsMat);
    p.position.set(x, 0.45, z); p.castShadow = true;
    g.add(p);
    fencePostSpots.push([x, z]); // 付き影の 記録 (I10 2周目)
  }
  function rail(x1, z1, x2, z2, y) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.07), fenceRailMat);
    r.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
    r.rotation.y = -Math.atan2(z2 - z1, x2 - x1);
    r.castShadow = true;
    g.add(r);
  }
  const x0 = cx - w / 2, x1 = cx + w / 2, z0 = cz - d / 2, z1 = cz + d / 2;
  // 北・南・東は continuous、西は門 (中央 1.6 あき)
  for (let x = x0; x <= x1 + 0.01; x += 1.5) { post(x, z0); post(x, z1); }
  for (let z = z0 + 1.25; z <= z1 - 1.2; z += 1.25) { post(x1, z); }
  post(x0, z0 + 0.9); post(x0, z1 - 0.9);
  rail(x0, z0, x1, z0, 0.42); rail(x0, z0, x1, z0, 0.72);
  rail(x0, z1, x1, z1, 0.42); rail(x0, z1, x1, z1, 0.72);
  rail(x1, z0, x1, z1, 0.42); rail(x1, z0, x1, z1, 0.72);
  rail(x0, z0, x0, z0 + 0.9, 0.42); rail(x0, z0, x0, z0 + 0.9, 0.72);
  rail(x0, z1 - 0.9, x0, z1, 0.42); rail(x0, z1 - 0.9, x0, z1, 0.72);
  return g;
}

function buildFence() {
  const cx = 12.5, cz = 3.2;
  fenceBuilt = true;
  const g = fenceGroup(cx, cz, 6, 5);
  // 門のアーチ (I13 2周目): いく 支柱 2 本 + 渡板 + 小さい 切妻屋根
  const gatePostGeo = new THREE.CapsuleGeometry(0.11, 1.15, 3, 7);
  for (const gz of [1.6, 4.8]) {
    const gp = new THREE.Mesh(gatePostGeo, fenceLogsMat);
    gp.position.set(9.5, 0.68, gz); gp.castShadow = true;
    g.add(gp);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 3.5), fenceLogsMat);
  lintel.position.set(9.5, 1.36, 3.2); lintel.castShadow = true;
  const slopeL = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 3.62), roofHutMat);
  slopeL.position.set(9.28, 1.52, 3.2); slopeL.rotation.z = 0.5; slopeL.castShadow = true;
  const slopeR = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 3.62), roofHutMat);
  slopeR.position.set(9.72, 1.52, 3.2); slopeR.rotation.z = -0.5; slopeR.castShadow = true;
  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.1, 3.66), fenceLogsMat);
  ridge.position.set(9.5, 1.63, 3.2); ridge.castShadow = true;
  g.add(lintel, slopeL, slopeR, ridge);
  // えさだる (I13 2周目): 箱 + 藁。柵の南側の壁ぎわ (動物は 寄らない 位置)
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.3, 0.5), fenceLogsMat);
  tb.position.set(TROUGH.x, 0.33, TROUGH.z); tb.castShadow = true; tb.receiveShadow = true;
  const tlegGeo = new THREE.BoxGeometry(0.12, 0.2, 0.44);
  const tleg1 = new THREE.Mesh(tlegGeo, fenceLogsMat);
  tleg1.position.set(TROUGH.x - 0.5, 0.1, TROUGH.z);
  const tleg2 = new THREE.Mesh(tlegGeo, fenceLogsMat);
  tleg2.position.set(TROUGH.x + 0.5, 0.1, TROUGH.z);
  const thay = new THREE.Mesh(new THREE.SphereGeometry(0.42, 9, 7), strawMat);
  thay.scale.set(1.35, 0.42, 0.5); thay.position.set(TROUGH.x, 0.5, TROUGH.z); thay.castShadow = true;
  g.add(tb, tleg1, tleg2, thay);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(cx, cz);
  plantTufts(FENCE_IN, 8);
  buildMeatStand();
}

// ================= 動物の小屋・動物・肉 =================
// 柵: 中心 (12.5, 3.2) 幅 6 × 奥 5 → 門は西側 (x = 9.5) の中央
const PEN = { x: 8.7, z: 3.2, r: 2.0 };          // 柵の出口 (肉の台のそば)
const FENCE_IN = { x0: 10.2, x1: 14.8, z0: 1.3, z1: 5.1 }; // 動物が歩く範囲
const HUT = { x: 14.2, z: 1.7, r: 1.35 };        // 小屋 (柵の北東のすみ)
const TROUGH = { x: 11.8, z: 5.2, r: 0.62 };     // えさだる (柵の中。装飾。I13 2周目)
let fenceBuilt = false;

let hutBuilt = false;
function buildHutAt(x, z) {
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 1.6), wallMat);
  wall.position.y = 0.62; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.62, 1.0, 4), roofHutMat);
  roof.position.y = 1.72; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.8, 0.08), doorMat);
  door.position.set(0, 0.4, 0.82);
  const hay = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.5, 9), strawMat);
  hay.rotation.z = Math.PI / 2;
  hay.position.set(-1.25, 0.28, 0.55); hay.castShadow = true;
  g.add(wall, roof, door, hay);
  g.position.set(x, 0, z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(x, z);
}
function buildHut() {
  hutBuilt = true;
  buildHutAt(HUT.x, HUT.z);
}

// 動物 (もふこ): 丸っこくて愛らしい。柵の中を歩き、草を食べ、ときどき跳ねる。
const animals = [];
const animalRng = mulberry32(55501);
// 動物は 2 色 (しろ / 2 つ目の柵のはちみついろ)。品物は state の上では同じ肉。
const faceMat = new THREE.MeshStandardMaterial({ color: COLORS.face, roughness: 0.9 });
const earMat = new THREE.MeshStandardMaterial({ color: COLORS.ear, roughness: 0.9 });
const aEyeMat = new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.6 });
const aEyeGeo = new THREE.SphereGeometry(0.035, 6, 6);
const aLegGeo = new THREE.CylinderGeometry(0.045, 0.055, 0.2, 6);
const hoofMat = new THREE.MeshStandardMaterial({ color: 0xa8815c, roughness: 1 });
const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf2a3ae, roughness: 0.9 });
const muzzleMat = new THREE.MeshStandardMaterial({ color: 0xfbf3e2, roughness: 0.9 });
const aBumpGeo = new THREE.SphereGeometry(0.14, 8, 6);
const aTuftGeo = new THREE.SphereGeometry(0.085, 7, 6);
const aCheekGeo = new THREE.SphereGeometry(0.05, 6, 5);
// もふこ: 丸い体 + ふさふさのこぶ + てっぺんの毛房 + まるい鼻とほっぺ。
// 苦しむ表現や血は無い。足は短い、しっぽはふわふわの玉 2 つ。
// 動物の描画 (InstancedMesh): 動物ごとに Object3D を持たない。
// 毛色 (しろ / はちみつ) だけ instanceColor で 変える。
const ANIMAL_CAP = 8;
// 毛色: しろ / はちみつ / きりかすみ (3 つ目の柵。第90回)
const ANIMAL_WOOL_COLORS = [new THREE.Color(COLORS.wool), new THREE.Color(0xf0b45a), new THREE.Color(0xa9bcc9)];
const ANIMAL_BUMPS = [[0.24, 0.52, 0.1], [-0.24, 0.52, 0.1], [0.18, 0.34, -0.2], [-0.18, 0.34, -0.2]];
const ANIMAL_LEGS = [[-0.13, 0.1], [0.13, 0.1], [-0.13, -0.12], [0.13, -0.12]];
function animalIM(geo, mat, count, castShadow) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.castShadow = castShadow; im.frustumCulled = false; im.count = 0;
  scene.add(im); return im;
}
const aBodyIM = animalIM(new THREE.SphereGeometry(0.32, 11, 9), whiteFlatMat, ANIMAL_CAP, true);
const aBumpIM = animalIM(aBumpGeo, whiteFlatMat, ANIMAL_CAP * 4, true);
const aTuftIM = animalIM(aTuftGeo, whiteFlatMat, ANIMAL_CAP * 2, false);
const aHeadIM = animalIM(new THREE.SphereGeometry(0.2, 10, 8), faceMat, ANIMAL_CAP, true);
const aMuzzleIM = animalIM(new THREE.SphereGeometry(0.09, 8, 6), muzzleMat, ANIMAL_CAP, false);
const aNoseIM = animalIM(new THREE.SphereGeometry(0.028, 6, 5), earMat, ANIMAL_CAP, false);
const aEyeIM = animalIM(aEyeGeo, aEyeMat, ANIMAL_CAP * 2, false);
const aCheekIM = animalIM(aCheekGeo, cheekMat, ANIMAL_CAP * 2, false);
const aEarIM = animalIM(new THREE.SphereGeometry(0.075, 7, 6), earMat, ANIMAL_CAP * 2, false);
const aTailIM = animalIM(new THREE.SphereGeometry(1, 7, 6), whiteFlatMat, ANIMAL_CAP * 2, false);
const aLegIM = animalIM(aLegGeo, hoofMat, ANIMAL_CAP * 4, false);
// 赤い 首輪と 金の 鈴・はちみつ色の 子の 耳の 花 (I13 2周目)
const collarMat = new THREE.MeshStandardMaterial({ color: 0xd95f4b, roughness: 0.85 });
const bellMat = new THREE.MeshStandardMaterial({ color: 0xf7c948, roughness: 0.35, metalness: 0.5 });
const flowerMat = new THREE.MeshStandardMaterial({ color: 0xf3a6bd, roughness: 0.9 });
const aCollarIM = animalIM(new THREE.TorusGeometry(0.14, 0.03, 6, 14), collarMat, ANIMAL_CAP, false);
const aBellIM = animalIM(new THREE.SphereGeometry(0.05, 7, 6), bellMat, ANIMAL_CAP, false);
const aFlowerIM = animalIM(new THREE.SphereGeometry(0.055, 6, 5), flowerMat, ANIMAL_CAP, false);
const _tmHead = new THREE.Matrix4();
// 動物の 行列を まい frame 組む (歩くとずむ・跳ね・しっぽ・耳・かじかじ)
function updateAnimalMeshes() {
  const n = Math.min(animals.length, ANIMAL_CAP);
  for (let i = 0; i < n; i++) {
    const a = animals[i];
    const sq = a.sq;
    // 跳ねの 間 (0〜1): 耳が ぴくっと 上へ・しっぽが 上がる (I13 2周目)
    const hopK = a.hop ? Math.sin(Math.PI * Math.min(1, a.hop.t / 0.32)) : 0;
    _te.set(0, a.rotY, 0); _tq.setFromEuler(_te);
    _tmBase.compose(_tv.set(a.x, a.y, a.z), _tq, _tv2.set(1 + 0.1 * sq, 1 - 0.14 * sq, 1 + 0.1 * sq));
    const wool = a.woolCol || (a.woolCol = shadeColor(ANIMAL_WOOL_COLORS[a.variant], a.jit || 1));
    // からだ と ふさふさのこぶ
    _tmTmp.makeTranslation(0, 0.44, 0);
    aBodyIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    aBodyIM.setColorAt(i, wool);
    for (let k = 0; k < 4; k++) {
      _tmTmp.makeTranslation(ANIMAL_BUMPS[k][0], ANIMAL_BUMPS[k][1], ANIMAL_BUMPS[k][2]);
      aBumpIM.setMatrixAt(i * 4 + k, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      aBumpIM.setColorAt(i * 4 + k, wool);
    }
    // あたま (かじかじで 首を さげる)
    _te.set(a.headTilt, 0, 0); _tq.setFromEuler(_te);
    _tmTmp.compose(_tv.set(0, 0.68, 0.24), _tq, _tv2.set(1, 1, 1));
    _tmHead.multiplyMatrices(_tmBase, _tmTmp);
    aHeadIM.setMatrixAt(i, _tmHead);
    // 毛房 (てっぺん)
    _tmTmp.makeTranslation(-0.05, 0.2, 0.02);
    aTuftIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    aTuftIM.setColorAt(i * 2, wool);
    _tmTmp.makeTranslation(0.06, 0.21, -0.01);
    aTuftIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    aTuftIM.setColorAt(i * 2 + 1, wool);
    // まるい鼻と ひとみ
    _tmTmp.compose(_tv.set(0, -0.05, 0.15), _identQ, _tv2.set(1.15, 0.85, 0.9));
    aMuzzleIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    _tmTmp.makeTranslation(0, 0, 0.235);
    aNoseIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    // まばたき (I13 2周目): ひとみに なって すぐ 開く
    const blinkK = a.blink > 0 ? 0.12 : 1;
    _tmTmp.compose(_tv.set(-0.08, 0.06, 0.16), _identQ, _tv2.set(1, blinkK, 1));
    aEyeIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    _tmTmp.compose(_tv.set(0.08, 0.06, 0.16), _identQ, _tv2.set(1, blinkK, 1));
    aEyeIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    // ほっぺ
    _tmTmp.compose(_tv.set(-0.135, -0.03, 0.12), _identQ, _tv2.set(1, 0.75, 0.5));
    aCheekIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    _tmTmp.compose(_tv.set(0.135, -0.03, 0.12), _identQ, _tv2.set(1, 0.75, 0.5));
    aCheekIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    // 垂れた耳 (ゆらゆら + ときどきぴくぴく)
    const sway = Math.sin(animT * 2.2 + a.phase) * 0.05;
    const tw = a.twitch > 0 ? Math.sin(animT * 26) * 0.25 * a.twitch : 0;
    _te.set(0, 0, 0.35 + sway + tw - hopK * 0.5); _tq.setFromEuler(_te);
    _tmTmp.compose(_tv.set(-0.19, 0.08, -0.01), _tq, _tv2.set(0.5, 1.15, 0.75));
    aEarIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    _te.set(0, 0, -0.35 - sway - tw + hopK * 0.5); _tq.setFromEuler(_te);
    _tmTmp.compose(_tv.set(0.19, 0.08, -0.01), _tq, _tv2.set(0.5, 1.15, 0.75));
    aEarIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    // 耳の うしろの 花 (はちみつ色の 子だけ。しろい 子は 隠す。I13 2周目)
    if (a.variant === 1) {
      _tmTmp.compose(_tv.set(0.17, 0.12, 0.02), _identQ, _tv2.set(1, 0.55, 1));
      aFlowerIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmHead, _tmTmp));
    } else {
      _tmTmp.makeTranslation(0, -50, 0);
      aFlowerIM.setMatrixAt(i, _tmTmp);
    }
    // 赤い 首輪と 金の 鈴 (歩くとき 鈴が 揺れる。I13 2周目)
    _te.set(Math.PI / 2 - 0.5, 0, 0); _tq.setFromEuler(_te);
    _tmTmp.compose(_tv.set(0, 0.47, 0.24), _tq, _tv2.set(1, 1, 1));
    aCollarIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    const bellSwing = a.walking ? Math.sin(animT * 8 + a.phase) * 0.03 : Math.sin(animT * 1.6 + a.phase) * 0.008;
    _tmTmp.compose(_tv.set(bellSwing, 0.4 + hopK * 0.03, 0.3), _identQ, _tv2.set(1, 1.15, 1));
    aBellIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    // しっぽ (ふわふわの玉 2 つ・歩くときふる・跳ねると 上がる)
    _te.set(-hopK * 0.55, a.tailWag, 0); _tq.setFromEuler(_te);
    _tmTmp.compose(_tv.set(0, 0.46 + hopK * 0.06, -0.3), _tq, _tv2.set(1, 1, 1));
    _tmTmp2.multiplyMatrices(_tmBase, _tmTmp);
    _tmTmp.compose(_tv.set(0, 0, 0), _identQ, _tv2.set(0.08, 0.08, 0.08));
    aTailIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmTmp2, _tmTmp));
    aTailIM.setColorAt(i * 2, wool);
    _tmTmp.compose(_tv.set(0, 0.07, -0.04), _identQ, _tv2.set(0.055, 0.055, 0.055));
    aTailIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmTmp2, _tmTmp));
    aTailIM.setColorAt(i * 2 + 1, wool);
    // 足: 歩くとき交互に少し上げる
    for (let k = 0; k < 4; k++) {
      const ph = a.hopT + (k % 2) * Math.PI + (k > 1 ? 0.6 : 0);
      const ly = 0.1 + (a.walking ? Math.max(0, Math.sin(ph)) * 0.04 : 0);
      _tmTmp.makeTranslation(ANIMAL_LEGS[k][0], ly, ANIMAL_LEGS[k][1]);
      aLegIM.setMatrixAt(i * 4 + k, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    }
  }
  aBodyIM.count = aHeadIM.count = aMuzzleIM.count = aNoseIM.count = n;
  aCollarIM.count = aBellIM.count = aFlowerIM.count = n;
  aBumpIM.count = aLegIM.count = n * 4;
  aTuftIM.count = aEyeIM.count = aCheekIM.count = aEarIM.count = aTailIM.count = n * 2;
  for (const im of [aBodyIM, aBumpIM, aTuftIM, aHeadIM, aMuzzleIM, aNoseIM, aEyeIM, aCheekIM, aEarIM, aTailIM, aLegIM, aCollarIM, aBellIM, aFlowerIM]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}
// 小屋をよける (どの小屋でも)
function avoidHuts(x, z) {
  if (Math.hypot(x - HUT.x, z - HUT.z) <= HUT.r + 0.6) return false;
  if (pen2Built && Math.hypot(x - HUT2.x, z - HUT2.z) <= HUT2.r + 0.6) return false;
  if (fence3Built && Math.hypot(x - HUT3.x, z - HUT3.z) <= HUT3.r + 0.6) return false;
  if (fenceBuilt && Math.hypot(x - TROUGH.x, z - TROUGH.z) <= TROUGH.r + 0.4) return false;
  return true;
}
function spawnAnimal(area, variant) {
  if (animals.length >= ANIMAL_CAP) return;
  const area2 = area || FENCE_IN;
  const variant2 = variant || 0;
  let x = 0, z = 0;
  for (let tries = 0; tries < 10; tries++) {
    x = area2.x0 + animalRng() * (area2.x1 - area2.x0);
    z = area2.z0 + animalRng() * (area2.z1 - area2.z0);
    if (avoidHuts(x, z)) break;
  }
  animals.push({
    variant: variant2, area: area2, x, z, tx: x, tz: z,
    t: animalRng() * 2, hopT: animalRng() * 6,
    facing: animalRng() * Math.PI * 2, rotY: 0, headTilt: 0,
    graze: false, phase: animalRng() * 6, lift: 0, y: 0, sq: 0, walking: false,
    tailWag: 0, hop: null, hopCd: 2 + animalRng() * 6, earT: 1 + animalRng() * 3, twitch: 0,
    gateT: 0, gx: 0, gz: 0, // 門への用事 (肉が出た時に見にいく)
    giveCd: 0, // 門の動物が 肉を 渡した時に 喜ぶ 跳ねの クールダウン (I02 4周目)
    blinkT: 2 + animalRng() * 4, blink: 0, biteT: 0.5, tuft: -1, // I13 2周目
    jit: 0.9 + animalRng() * 0.2, woolCol: null, // 毛色の 個体差 (I23 3周目)
  });
  S.animals = animals.length;
}
// 柵の中の草の房 (InstancedMesh 1 つ)。動物はここを食べに寄る。
const tuftGeo = new THREE.ConeGeometry(0.13, 0.32, 5);
const tuftMat = new THREE.MeshStandardMaterial({ color: 0x69b748, map: texMottle, roughness: 1, flatShading: true });
const tuftMesh = new THREE.InstancedMesh(tuftGeo, tuftMat, 24);
const tuftM4 = new THREE.Matrix4();
const tuftSpots = []; // 草の房の BaseUrl (かじかじの 揺れを 戻す用。I13 2周目)
let tuftCount = 0;
tuftMesh.count = 0;
tuftMesh.receiveShadow = true;
scene.add(tuftMesh);
function plantTufts(area, n) {
  if (area.tufts) return;
  const list = [];
  area.tufts = list;
  for (let i = 0; i < n; i++) {
    for (let tries = 0; tries < 8; tries++) {
      const x = area.x0 + 0.3 + animalRng() * (area.x1 - area.x0 - 0.6);
      const z = area.z0 + 0.3 + animalRng() * (area.z1 - area.z0 - 0.6);
      if (!avoidHuts(x, z)) {
        const idx = tuftCount;
        tuftM4.makeTranslation(x, 0.16, z);
        tuftMesh.setMatrixAt(idx, tuftM4);
        tuftSpots.push({ x, z });
        tuftCount++;
        list.push({ x, z, idx });
        break;
      }
    }
  }
  tuftMesh.count = tuftCount;
  tuftMesh.instanceMatrix.needsUpdate = true;
}
function updateAnimals(dt) {
  for (const a of animals) {
    // 門への用事: 肉が出た時、いちばん近い 1 匹が門のそばへ 歩いて 立つ。
    // 用事が 終わったら また のどかに 歩き回る (目標の 選び直しに 戻す)。
    if (a.gateT > 0) {
      a.gateT -= dt;
      a.graze = false;
      a.tx = a.gx; a.tz = a.gz;
      if (a.gateT <= 0) a.t = 0;
    }
    a.t -= dt;
    if (a.t <= 0 && a.gateT <= 0) {
      a.graze = animalRng() < 0.4;
      a.tuft = -1;
      // 食べる時は草の房のそばへ (房が無ければ wherever)
      if (a.graze && a.area.tufts && a.area.tufts.length) {
        const tf = a.area.tufts[(animalRng() * a.area.tufts.length) | 0];
        a.tx = tf.x + (animalRng() - 0.5) * 0.6;
        a.tz = tf.z + (animalRng() - 0.5) * 0.6;
        a.tuft = tf.idx;
      } else {
        // 新しい目標地点 (小屋をよける)
        for (let tries = 0; tries < 8; tries++) {
          const x = a.area.x0 + animalRng() * (a.area.x1 - a.area.x0);
          const z = a.area.z0 + animalRng() * (a.area.z1 - a.area.z0);
          if (avoidHuts(x, z)) { a.tx = x; a.tz = z; break; }
        }
      }
      a.t = 2 + animalRng() * 3;
    }
    const dx = a.tx - a.x, dz = a.tz - a.z;
    const d = Math.hypot(dx, dz);
    const walking = d > 0.1 && !a.graze;
    if (walking) {
      a.x += (dx / d) * 0.9 * dt;
      a.z += (dz / d) * 0.9 * dt;
      a.facing = Math.atan2(dx, dz);
      a.hopT += dt * 11;
    }
    // 門に 着いたら 出口 (門の 方) を 向く
    if (a.gateT > 0 && d < 0.3) a.facing = -Math.PI / 2;
    // ときどき跳ねる: 2〜3 回の小さなジャンプ (つぶれて伸びる + 土の粉)
    a.hopCd -= dt;
    if (!a.hop && a.hopCd <= 0) a.hop = { t: 0, n: 2 + ((animalRng() * 2) | 0) };
    let hopY = 0, sq = 0;
    if (a.hop) {
      a.hop.t += dt;
      const k = Math.min(1, a.hop.t / 0.32);
      hopY = Math.sin(Math.PI * k) * 0.22;
      sq = Math.max(0, Math.abs(k - 0.5) * 2 - 0.55) / 0.45; // 着地と踏み込みだけ
      if (k >= 1) {
        spawnPuff(a.x, 0.1, a.z);
        a.hop.n--; a.hop.t = 0;
        if (a.hop.n <= 0) { a.hop = null; a.hopCd = 4 + animalRng() * 6; }
      }
    }
    // 上下: 歩くとはずむ + 跳ね。止まるとおだやかに地面へ
    const bob = walking ? Math.abs(Math.sin(a.hopT)) * 0.05 : 0;
    a.lift = a.hop ? hopY : Math.max(0, a.lift - dt * 0.8);
    a.y = bob + a.lift;
    a.sq = sq;
    a.walking = walking;
    let dy = a.facing - a.rotY;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    a.rotY += dy * Math.min(1, dt * 8);
    // しっぽ: 歩くときふる
    const wag = walking ? Math.sin(animT * 9 + a.phase) * 0.3 : 0;
    a.tailWag += (wag - a.tailWag) * Math.min(1, dt * 8);
    // 耳: ときどきぴくぴく (ゆらゆらは updateAnimalMeshes で)
    a.earT -= dt;
    if (a.earT <= 0) { a.earT = 2 + animalRng() * 4; a.twitch = 0.45; }
    a.twitch = Math.max(0, a.twitch - dt);
    a.giveCd = Math.max(0, a.giveCd - dt); // I02 4周目
    // 草を食べる: 首をさげてかじかじ (苦しむ表現は無い)
    const tilt = (!walking && a.graze) ? 0.55 + Math.sin(animT * 7 + a.phase) * 0.06 : 0;
    a.headTilt += (tilt - a.headTilt) * Math.min(1, dt * 6);
    // まばたき (I13 2周目): 数秒ごとに ひとみだけ 閉じて すぐ 開く
    a.blinkT -= dt;
    if (a.blinkT <= 0) { a.blink = 0.13; a.blinkT = 2.5 + animalRng() * 4; }
    a.blink = Math.max(0, a.blink - dt);
    // かじかじの 時に ちいさな 草のかけらが はねる (I13 2周目)
    if (!a.walking && a.graze && a.tuft >= 0) {
      a.biteT -= dt;
      if (a.biteT <= 0) {
        a.biteT = 0.4 + animalRng() * 0.5;
        spawnParticle('bite', a.x + Math.sin(a.facing) * 0.3, 0.32, a.z + Math.cos(a.facing) * 0.3, prng, 0, 0, 0x8fd05f);
      }
    }
  }
}
// かじかじの 草の房が 揺れる (I13 2周目)。食べ終わると もとの 形に 戻る。
const tuftActive = new Set();
function updateTuftChew() {
  const active = new Set();
  for (const a of animals) {
    if (a.tuft >= 0 && !a.walking && a.graze && a.area.tufts) {
      const tf = a.area.tufts[a.tuft];
      if (tf && tf.idx < tuftSpots.length) {
        active.add(tf.idx);
        const k = 1 + Math.sin(animT * 9 + a.phase) * 0.14;
        _te.set(Math.sin(animT * 7 + a.phase) * 0.1, 0, Math.sin(animT * 11 + a.phase) * 0.12);
        _tq.setFromEuler(_te);
        _tmTmp.compose(_tv.set(tf.x, 0.16, tf.z), _tq, _tv2.set(1 / Math.sqrt(k), k, 1 / Math.sqrt(k)));
        tuftMesh.setMatrixAt(tf.idx, _tmTmp);
      }
    }
  }
  for (const idx of tuftActive) {
    if (!active.has(idx)) {
      const s = tuftSpots[idx];
      tuftM4.makeTranslation(s.x, 0.16, s.z);
      tuftMesh.setMatrixAt(idx, tuftM4);
    }
  }
  if (active.size > 0 || tuftActive.size > 0) {
    tuftActive.clear();
    for (const idx of active) tuftActive.add(idx);
    tuftMesh.instanceMatrix.needsUpdate = true;
  }
}
// 試し用の口: 動物 (I13 2周目) の 状態。debug は 6 キー 規約の まま (named export)。
export function animalVisualState() {
  return {
    count: animals.length,
    blink: animals.some(a => a.blink > 0),
    collar: aCollarIM.count, bell: aBellIM.count, flower: aFlowerIM.count,
    variant1: animals.filter(a => a.variant === 1).length,
    tuftChewing: tuftActive.size,
    biteActive: particles.filter(p => p.kind === 'bite' && p.life > 0).length,
    arch: fenceBuilt, trough: fenceBuilt,
    hopping: animals.some(a => a.hop),
    grazing: animals.filter(a => a.graze && !a.walking).length,
    popWobble: popAnims.length ? Math.max(...popAnims.map(p => Math.abs(p.mesh.rotation.z))) : 0,
  };
}

// 肉の台 (柵の門の外) と、台にたまる肉
const meatStack = new THREE.Group();
const popAnims = []; // { mesh, t } 「ぽん」のアニメ (肉の台・加工場のできあがり共有)
let meatStandBuilt = false;
function buildStandMesh(x, z, meat) {
  const g = new THREE.Group();
  const plat = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.16, 0.85), plankMat);
  plat.position.y = 0.26; plat.castShadow = true; plat.receiveShadow = true;
  g.add(plat);
  const legGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.26, 6);
  const legMat = trunkMat;
  [[-0.45, -0.3], [0.45, -0.3], [-0.45, 0.3], [0.45, 0.3]].forEach(p => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(p[0], 0.13, p[1]); leg.castShadow = true;
    g.add(leg);
  });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.3, 6), legMat);
  post.position.set(0, 0.65, -0.5); post.castShadow = true;
  const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.04),
    new THREE.MeshStandardMaterial({ color: COLORS.mark, roughness: 0.9 }));
  flag.position.set(0.2, 1.2, -0.5);
  g.add(post, flag);
  if (meat) {
    // 肉の台の 装い (I02 3周目): よこ幕の 支柱 + しま模様の よこ幕 + 肉の 立て札。
    // 出口が 一目で 分かる 小さい 店の 姿に なる (旗は 札に 差し替える)。
    const awnPostGeo = new THREE.CylinderGeometry(0.045, 0.055, 1.0, 6);
    for (const px of [-0.5, 0.5]) {
      const ap = new THREE.Mesh(awnPostGeo, trunkMat);
      ap.position.set(px, 0.5, 0.3); ap.castShadow = true;
      g.add(ap);
    }
    const awn = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.06, 0.82),
      new THREE.MeshStandardMaterial({ map: makeStripeTexture('#f6d3c2', '#e08a72'), roughness: 0.9 }));
    awn.position.set(0, 1.06, 0.1);
    awn.rotation.x = 0.22;
    awn.castShadow = true;
    g.add(awn);
    flag.visible = false;
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.44, 0.05),
      [0, 1, 2, 3, 4, 5].map(i => i === 4
        ? new THREE.MeshStandardMaterial({ map: makeSignTexture('meat'), roughness: 1 })
        : signPostMat));
    board.position.set(0.2, 1.12, -0.5);
    board.rotation.y = -0.35;
    board.castShadow = true;
    g.add(board);
  }
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
function buildMeatStand() {
  if (meatStandBuilt) return;
  meatStandBuilt = true;
  buildStandMesh(PEN.x, PEN.z, true);
  meatStack.position.set(PEN.x, 0.34, PEN.z);
  scene.add(meatStack);
}
const meatGeo = new THREE.SphereGeometry(0.16, 9, 7);
const meatMat = new THREE.MeshStandardMaterial({ color: COLORS.meat, roughness: 0.75 });
const meatKnotGeo = new THREE.SphereGeometry(0.06, 7, 6);
const meatKnotMat = new THREE.MeshStandardMaterial({ color: COLORS.meatLight, roughness: 0.8 });
// だまごとの ばらつき (シードの 乱数を 動かさない 決定的な 揺らぎ)
function meatJit(n) { const v = Math.sin(n * 12.9898) * 43758.5453; return v - Math.floor(v); }
function updateMeatStack() {
  const show = Math.min(S.penOut, CFG.meatCap);
  while (meatStack.children.length < show) {
    const i = meatStack.children.length;
    const j1 = meatJit(i + 1), j2 = meatJit(i + 7.3), j3 = meatJit(i + 3.1);
    const g = new THREE.Group();
    const m = new THREE.Mesh(meatGeo, meatMat);
    // だまごとに 大きさの 揺らぎ (同じ 型が 並んで 見える のを 避ける)
    m.scale.set(0.9 + j1 * 0.22, 0.64 + j2 * 0.16, 0.78 + j3 * 0.16);
    m.castShadow = true;
    const knot = new THREE.Mesh(meatKnotGeo, meatKnotMat);
    knot.position.set((j2 - 0.5) * 0.08, 0.1 + j3 * 0.03, (j1 - 0.5) * 0.08);
    g.add(m, knot);
    g.position.set((i % 3 - 1) * 0.32 + (j1 - 0.5) * 0.1, 0.12 + ((i / 3) | 0) * 0.2, (i % 2 ? 0.14 : -0.12) + (j2 - 0.5) * 0.1);
    g.rotation.y = (i * 0.8) % 1.2 - 0.6 + (j3 - 0.5) * 0.9;
    g.scale.setScalar(0.01);
    meatStack.add(g);
    popAnims.push({ mesh: g, t: 0 });
  }
  while (meatStack.children.length > show) {
    const last = meatStack.children[meatStack.children.length - 1];
    meatStack.remove(last);
    for (let i = popAnims.length - 1; i >= 0; i--) if (popAnims[i].mesh === last) popAnims.splice(i, 1);
  }
}
function updatePopAnims(dt) {
  for (let i = popAnims.length - 1; i >= 0; i--) {
    const p = popAnims[i];
    p.t += dt;
    const k = Math.min(1, p.t / 0.4);
    // ぽん: 少し大きくなってから戻る
    const s = k < 0.6 ? (p.t / 0.4) * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2;
    p.mesh.scale.setScalar(Math.max(0.01, s));
    // ぽん と 出る 時に のどかに 揺れる (I13 2周目)
    p.mesh.rotation.z = Math.sin(k * Math.PI * 2) * 0.09 * (1 - k);
    if (k >= 1) { p.mesh.scale.setScalar(1); popAnims.splice(i, 1); }
  }
}

// 肉の生産と、主人公が出口で肉を積む
let meatT = 0, collectT = 0;
// 台で 積んで、背中に 着いていない 肉の数 (I02 3周目)。
// 肉は 台から 弧を描いて 飛ぶので、背中の 積み上がりは 着いた瞬間に 描く。
let meatVisPending = 0;
// 作業台で 積んで、背中に 着いていない 料理の数 (I03 4周目)。
// 料理は 作業台から 弧を描いて 飛ぶので、背中の 積み上がりは 着いた瞬間に 描く。
let dishVisPending = 0;
// 門の 中の 方 (動物が 肉の 台を 見る 場所)。門は 西 (x の 小さい 方)。
const GATE_IN = { x: 10.55, z: 3.2 };
let gateSide = 0;
function sendAnimalToGate() {
  // 本の 柵の 動物で、門に 居ない いちばん 近い 1 匹を 送る。
  let best = null, bestD = Infinity;
  for (const a of animals) {
    if (a.area !== FENCE_IN || a.gateT > 0) continue;
    const d = Math.hypot(a.x - GATE_IN.x, a.z - GATE_IN.z);
    if (d < bestD) { bestD = d; best = a; }
  }
  if (!best) return;
  gateSide = 1 - gateSide;
  // 歩く時間 (いちばん遠いすみから 門まで 約 5 秒) を 含めて 門で 立つ 時間
  best.gateT = 6 + animalRng() * 3;
  best.gx = GATE_IN.x;
  best.gz = GATE_IN.z + (gateSide ? 0.42 : -0.42);
}
function carryTotal() { return S.carry.wood + S.carry.meat + S.carry.dish; }
function updatePen(dt) {
  if (S.phase !== 'play') return;
  const fenceDone = spots.some(s => s.id === 'fence1' && s.done);
  if (!fenceDone) return;
  // 動物の数に応じて、時間がたつと出口にぽん (動物は減らない・血は出さない)。
  // 動物が増える (2 つ目の柵) と 肉の出方が 上がる。
  if (S.animals > 0 && S.penOut < CFG.meatCap) {
    const interval = Math.max(1.5, (CFG.meatInterval * 2) / S.animals);
    meatT -= dt;
    while (meatT <= 0 && S.animals > 0 && S.penOut < CFG.meatCap) {
      meatT += interval;
      S.penOut++;
      markSaveDirty(); // I06 3周目: 肉が 出たら 合図
      updateMeatStack();
      spawnPuff(PEN.x, 0.5, PEN.z); // 「ぽん」の小さな粉
      sPop(PEN.x, PEN.z);
      sendAnimalToGate(); // 動物の 1 匹が 門へ 見に いく
    }
  }
  // 上限のとき (または 動物が 居ないとき) は 時計を 止める。
  // 集めて 空いた 瞬間に 即 出ない (RULES: 時間がたつと 出る)。
  // 次の 肉は 残りの 間隔が 経て 「ぽん」 と 出る。
  // 主人公が出口に近づくと、背中に積む
  const d = Math.hypot(player.x - PEN.x, player.z - PEN.z);
  if (d < PEN.r && S.penOut > 0 && carryTotal() < CFG.carryMax) {
    collectT -= dt;
    while (collectT <= 0 && S.penOut > 0 && carryTotal() < CFG.carryMax) {
      collectT += CFG.collectInterval;
      S.penOut--;
      S.carry.meat++;
      S.totals.meat++;
      markSaveDirty(); // I06 3周目
      updateMeatStack();
      // 肉が 台から 背中に 弧を描いて 飛ぶ (I02 3周目)。着いた瞬間に 背中に「ぽん」。
      meatVisPending++;
      const flyFrom = new THREE.Vector3(PEN.x, 0.62, PEN.z);
      const flyTo = new THREE.Vector3(player.x, 1.0, player.z);
      spawnFlyMeat(flyFrom, flyTo, () => { meatVisPending--; updateCarryStack(); }, 0.5, 1.1);
      // 門の 動物が 耳を ぴくりと (I02 3周目)。
      // I02 4周目: 渡した 側の 動物が 喜んで ひとつ 跳ねる (2 秒 クールダウン)。
      // 肉を 集める 出来事と 動物の 繋がりが 目に見える。
      for (const a of animals) if (a.gateT > 0) {
        a.twitch = 0.45;
        if (a.giveCd <= 0 && !a.hop) { a.hop = { t: 0, n: 1 }; a.giveCd = 2.0; }
      }
      sLoad();
    }
  } else {
    collectT = 0;
  }
}

// ================= 加工場 =================
// 建てる場所は小屋の後に開く (refreshSpotOpen)。建つと spots の kitchen が open になる。
// 近づくと背中の肉を置き (in)、主人公か雇った加工する人がいる間だけ
// 肉が 1 つずつ料理になる (totals.dish)。できた料理 (out) は近づくと背中に積む。
const KITCHEN = { x: -8, z: 4.5, r: 2.0 };          // spot の点 (pad と同じ場所)
const KITCHEN_BUILD = { x: -9.6, z: 3.2, r: 1.7 }; // 建物 (押し出し円)
const KITCHEN_COUNTER = { x: -8.6, z: 3.8 };       // 作業台 (建物の手前)
let kitchenBuilt = false;
let kitchenInStack = null, kitchenOutStack = null;
let kitchenSmoke = { x: -9.5, y: 2.9, z: 2.4 };
let cookT = 0, kitchenDropT = 0, kitchenPickT = 0, kitchenSmokeT = 0, kitchenBurst = 0;
// なべの 見た目と 動き (第38回): 炊事中は ふたが ゆらゆら・湯気が 立つ・
// できた時 ふたが ぽんと 跳ねる。kitchenCooking は 炊事中の 合図 (見た目用)。
let kitchenPotLid = null, kitchenPotLidBaseY = 1.09, kitchenSteam = null;
let kitchenCooking = false, kitchenSteamT = 0, kitchenPotPop = 0;
// 加工場の 装い (I03 4周目): よこ幕の 下に 吊るす 看板 (なべの絵) と 灯 (ゆらゆら)。
let kitchenHangSign = null, kitchenLantern = null;
const potMat = new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.55 });
const lidMat = new THREE.MeshStandardMaterial({ color: 0x9aa1ad, roughness: 0.5 });

const plateGeo = new THREE.CylinderGeometry(0.17, 0.13, 0.05, 10);
const plateMat = new THREE.MeshStandardMaterial({ color: COLORS.plate, roughness: 0.6 });
const foodGeo = new THREE.SphereGeometry(0.1, 8, 6);
const foodMat = new THREE.MeshStandardMaterial({ color: COLORS.food, roughness: 0.8 });
// 料理の 添え物 (小さい 緑の葉)。 taste が 上がる 見た目 (第38回)
const garnishGeo = new THREE.SphereGeometry(0.035, 6, 5);
const garnishMat = new THREE.MeshStandardMaterial({ color: 0x6fbf5f, roughness: 0.9 });
function makeDishMesh() {
  const g = new THREE.Group();
  const plate = new THREE.Mesh(plateGeo, plateMat);
  plate.castShadow = true;
  const food = new THREE.Mesh(foodGeo, foodMat);
  food.position.y = 0.06; food.scale.set(1, 0.7, 1); food.castShadow = true;
  const garn = new THREE.Mesh(garnishGeo, garnishMat);
  garn.position.set(0.055, 0.1, 0.03);
  g.add(plate, food, garn);
  return g;
}

function buildKitchen() {
  kitchenBuilt = true;
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.5, 2.0), wallMat);
  wall.position.y = 0.75; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.05, 1.15, 4), roofKitchenMat);
  roof.position.y = 2.05; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.08), doorMat);
  door.position.set(0, 0.5, 1.02);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.5, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x9ecbff, roughness: 0.4 }));
  win.position.set(-0.75, 0.95, 1.02);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.36), brickMat);
  chim.position.set(0.7, 2.2, -0.45); chim.castShadow = true;
  g.add(wall, roof, door, win, chim);
  // 料理の 店 の 装い (I03 4周目): 戸の 上に しま模様の よこ幕 + 窓の したの
  // 花だん + よこ幕の 下から 吊るす 看板 (なべの絵) と 灯。一目で
  // 「料理が できる 所」だと 分かる 姿に なる (絵だけ。字は 書かない)。
  const awn = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.06, 0.6),
    new THREE.MeshStandardMaterial({ map: makeStripeTexture('#f6e7cd', '#cf7a45'), roughness: 0.9 }));
  awn.position.set(0, 1.3, 1.22);
  awn.rotation.x = 0.3;
  awn.castShadow = true;
  g.add(awn);
  const fbox = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.15, 0.17), plankMat);
  fbox.position.set(-0.75, 0.66, 1.12); fbox.castShadow = true;
  g.add(fbox);
  const fboxCols = [0xff8fb0, 0xffd76e, 0xffffff];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.055, 6, 5),
      new THREE.MeshStandardMaterial({ color: fboxCols[i], roughness: 0.9 }));
    f.position.set(-0.92 + i * 0.17, 0.79, 1.14);
    g.add(f);
  }
  // よこ幕の 右すみから 吊るした 小さい 看板 (ゆらゆら。なべの絵だけ)
  kitchenHangSign = new THREE.Group();
  kitchenHangSign.position.set(0.62, 1.24, 1.4);
  const kRopeMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  for (const rx of [-0.12, 0.12]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 4), kRopeMat);
    rope.position.set(rx, -0.08, 0);
    kitchenHangSign.add(rope);
  }
  const kBoard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.3, 0.05),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('kitchen'), roughness: 1 })
      : signPostMat));
  kBoard.position.y = -0.3;
  kBoard.castShadow = true;
  kitchenHangSign.add(kBoard);
  g.add(kitchenHangSign);
  // よこ幕の 左すみの 灯 (ゆらゆら。戸の 隣の 窓の 前で ぬくもりを 出す)
  kitchenLantern = new THREE.Group();
  kitchenLantern.position.set(-0.62, 1.24, 1.4);
  const klCord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 4), kRopeMat);
  klCord.position.y = -0.09;
  const klBody = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd76e, emissive: 0xff9a3d, emissiveIntensity: 0.6, roughness: 0.5 }));
  klBody.position.y = -0.25;
  const klCap = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.08, 8), trunkMat);
  klCap.position.y = -0.15;
  kitchenLantern.add(klCord, klBody, klCap);
  g.add(kitchenLantern);
  g.position.set(KITCHEN_BUILD.x, 0, KITCHEN_BUILD.z);
  // ドアを spot の点的方向に向ける
  g.rotation.y = Math.atan2(KITCHEN.x - KITCHEN_BUILD.x, KITCHEN.z - KITCHEN_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(KITCHEN_BUILD.x, KITCHEN_BUILD.z);
  // 煙の出口 (煙突の先のおおよそのworld座標)
  const ang = g.rotation.y;
  kitchenSmoke = {
    x: KITCHEN_BUILD.x + 0.7 * Math.cos(ang) - 0.45 * Math.sin(ang),
    y: 2.9,
    z: KITCHEN_BUILD.z - 0.7 * Math.sin(ang) - 0.45 * Math.cos(ang),
  };
  buildKitchenCounter();
}

function buildKitchenCounter() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.12, 0.75), plankMat);
  top.position.y = 0.62; top.castShadow = true; top.receiveShadow = true;
  g.add(top);
  const legGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.62, 6);
  const legMat = trunkMat;
  [[-0.72, -0.26], [0.72, -0.26], [-0.72, 0.26], [0.72, 0.26]].forEach(p => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(p[0], 0.31, p[1]); leg.castShadow = true;
    g.add(leg);
  });
  // 中央の ろと なべ (炊事中は ふたが ゆらゆら・湯気が 立つ)
  const stove = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.34, 0.16, 10), stoneMat);
  stove.position.y = 0.76; stove.castShadow = true; stove.receiveShadow = true;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.22, 10), potMat);
  pot.position.y = 0.95; pot.castShadow = true;
  const lid = new THREE.Group();
  const lidDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.05, 10), lidMat);
  lidDisc.castShadow = true;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5), lidMat);
  knob.position.y = 0.06;
  lid.add(lidDisc, knob);
  lid.position.y = kitchenPotLidBaseY;
  g.add(stove, pot, lid);
  kitchenPotLid = lid;
  kitchenSteam = { x: KITCHEN_COUNTER.x, y: 1.2, z: KITCHEN_COUNTER.z };
  g.position.set(KITCHEN_COUNTER.x, 0, KITCHEN_COUNTER.z);
  scene.add(g);
  // 肉 (左) と 料理 (右) の 山は なべの 両わき
  kitchenInStack = new THREE.Group();
  kitchenInStack.position.set(KITCHEN_COUNTER.x - 0.55, 0.68, KITCHEN_COUNTER.z);
  kitchenOutStack = new THREE.Group();
  kitchenOutStack.position.set(KITCHEN_COUNTER.x + 0.55, 0.68, KITCHEN_COUNTER.z);
  scene.add(kitchenInStack, kitchenOutStack);
}

// 作業台に並ぶ: 左 待っている肉 (in)・右 できて置いてある料理 (out)
function updateKitchenStacks() {
  if (!kitchenInStack) return;
  const showIn = Math.min(S.kitchenIn, 8);
  while (kitchenInStack.children.length < showIn) {
    const i = kitchenInStack.children.length;
    const g = new THREE.Group();
    const m = new THREE.Mesh(meatGeo, meatMat);
    m.scale.set(1, 0.72, 0.85);
    m.castShadow = true;
    const knot = new THREE.Mesh(meatKnotGeo, meatKnotMat);
    knot.position.y = 0.11;
    g.add(m, knot);
    g.position.set((i % 2 - 0.5) * 0.36, 0.1 + ((i / 2) | 0) * 0.2, ((i % 3) - 1) * 0.16);
    g.rotation.y = (i * 0.8) % 1.2 - 0.6;
    g.scale.setScalar(0.01);
    kitchenInStack.add(g);
    popAnims.push({ mesh: g, t: 0 });
  }
  while (kitchenInStack.children.length > showIn) {
    const last = kitchenInStack.children[kitchenInStack.children.length - 1];
    kitchenInStack.remove(last);
    for (let i = popAnims.length - 1; i >= 0; i--) if (popAnims[i].mesh === last) popAnims.splice(i, 1);
  }
  const showOut = Math.min(S.kitchenOut, 8);
  while (kitchenOutStack.children.length < showOut) {
    const i = kitchenOutStack.children.length;
    const g = makeDishMesh();
    g.position.set((i % 2 - 0.5) * 0.36, 0.03 + ((i / 2) | 0) * 0.16, ((i % 3) - 1) * 0.16);
    g.scale.setScalar(0.01);
    kitchenOutStack.add(g);
    popAnims.push({ mesh: g, t: 0 });
  }
  while (kitchenOutStack.children.length > showOut) {
    const last = kitchenOutStack.children[kitchenOutStack.children.length - 1];
    kitchenOutStack.remove(last);
    for (let i = popAnims.length - 1; i >= 0; i--) if (popAnims[i].mesh === last) popAnims.splice(i, 1);
  }
}

function updateKitchen(dt) {
  if (S.phase !== 'play' || !kitchenBuilt) return;
  const d = Math.hypot(player.x - KITCHEN.x, player.z - KITCHEN.z);
  const there = d < KITCHEN.r;
  // 主人公が近づくと、背中の肉を置く
  if (there && S.carry.meat > 0) {
    if (kitchenBurst === 0) { kitchenBurst = S.carry.meat; burstStartFx(kitchenBurst, KITCHEN.x, KITCHEN.z); } // 今回は 何品 降ろすか
    kitchenDropT -= dt;
    while (kitchenDropT <= 0 && S.carry.meat > 0) {
      kitchenDropT += CFG.kitchenDeposit;
      S.carry.meat--;
      S.kitchenIn++;
      markSaveDirty(); // I06 3周目
      // 肉が届いた瞬間 (in が 0→1) は 3 秒から数え直す。
      // すでに進みがある時はそのまま続ける (即料理にならない)
      if (S.kitchenIn === 1 || cookT <= 0) cookT = cookIntervalNow();
      updateCarryStack();
      sDrop(burstAmp(kitchenBurst), KITCHEN.x, KITCHEN.z);
      // 背中の肉が 1 品 弧を描いて 作業台へ飛ぶ (着いた時 台に積む)
      if (kitchenInStack) {
        const from = new THREE.Vector3(player.x, 1.05, player.z);
        const to = kitchenInStack.position.clone();
        spawnFlyMeat(from, to, () => { updateKitchenStacks(); spawnStepPuff(to.x, to.y + 0.15, to.z, 2); });
      } else {
        updateKitchenStacks();
      }
    }
  } else {
    kitchenDropT = 0;
    kitchenBurst = 0;
  }
  // だれか (主人公か 雇った加工する人 がそばにいる間) だけ、肉が 1 つずつ料理になる
  const working = there || workerNear('cook', KITCHEN.x, KITCHEN.z, KITCHEN.r);
  kitchenCooking = working && S.kitchenIn > 0;
  if (kitchenCooking) {
    cookT -= dt;
    while (cookT <= 0 && S.kitchenIn > 0) {
      cookT += cookIntervalNow();
      S.kitchenIn--;
      S.kitchenOut++;
      S.totals.dish++;
      markSaveDirty(); // I06 3周目
      updateKitchenStacks();
      sDish(KITCHEN.x, KITCHEN.z);
      // できた瞬間: ふたが ぽんと 跳ねて 湯気が 立つ
      kitchenPotPop = 0.4;
      if (kitchenSteam) {
        spawnSteam(kitchenSteam.x, kitchenSteam.y, kitchenSteam.z);
        spawnSteam(kitchenSteam.x, kitchenSteam.y, kitchenSteam.z);
      }
    }
    // なべから 湯気が 立ちのぼる (炊事中だけ)
    kitchenSteamT -= dt;
    if (kitchenSteamT <= 0) {
      kitchenSteamT = 0.45;
      if (kitchenSteam) spawnSteam(kitchenSteam.x, kitchenSteam.y, kitchenSteam.z);
    }
    // 炊事中は煙突からけむり (せせらぐ程度に)
    kitchenSmokeT -= dt;
    if (kitchenSmokeT <= 0) {
      kitchenSmokeT = 0.9;
      spawnSmoke(kitchenSmoke.x, kitchenSmoke.y, kitchenSmoke.z);
    }
    // 炊事中は 大きなかまどの なべからも 湯気が 立つ (かまどの 助けが 見える)
    if (hearthBuilt) {
      hearthSteamT -= dt;
      if (hearthSteamT <= 0) {
        hearthSteamT = 0.7;
        spawnSteam(HEARTH_BUILD.x, 1.55, HEARTH_BUILD.z);
      }
    }
  } else {
    // だれもいない間も「半分進んだ分」はそのまま残す (0 に戻さない)。
    // 点検の手のように「肉を置いてすぐ離れる」形でも、戻ってきた時に
    // 続きから調理が進む。だれもいない間には 1 品も増えない (RULES)。
    kitchenSmokeT = 0;
  }
  // できた料理は、主人公が近づくと背中に積む
  if (there && S.kitchenOut > 0 && carryTotal() < CFG.carryMax) {
    kitchenPickT -= dt;
    while (kitchenPickT <= 0 && S.kitchenOut > 0 && carryTotal() < CFG.carryMax) {
      kitchenPickT += CFG.kitchenPickup;
      S.kitchenOut--;
      S.carry.dish++;
      markSaveDirty(); // I06 3周目
      updateKitchenStacks();
      // できた料理が 作業台から 主人公の 背へ 弧を描いて 飛ぶ (I03 4周目)。
      // 台からの 肉 (I02 3周目) と 同じ 形。着いた瞬間に 背中に「ぽん」。
      dishVisPending++;
      const flyFrom = kitchenOutStack
        ? kitchenOutStack.position.clone()
        : new THREE.Vector3(KITCHEN_COUNTER.x + 0.55, 0.8, KITCHEN_COUNTER.z);
      if (kitchenOutStack) flyFrom.y += 0.12;
      const flyTo = new THREE.Vector3(player.x, 1.0, player.z);
      spawnFlyDish(flyFrom, flyTo, () => { dishVisPending--; updateCarryStack(); }, 0.5, 1.1);
      updateCarryStack();
      sLoad();
    }
  } else {
    kitchenPickT = 0;
  }
  // なべの ふたの 動き: 炊事中は ゆらゆら (近づくほど 速く)・
  // できた時 (kitchenPotPop) は ぽんと 跳ねる・だれも いない間は しずかに 戻る
  if (kitchenPotLid) {
    const prog = kitchenCooking ? 1 - Math.max(0, cookT) / cookIntervalNow() : 0;
    const f = 7 + 5 * prog;
    if (kitchenCooking) {
      kitchenPotLid.rotation.z = Math.sin(animT * f) * 0.07;
      kitchenPotLid.rotation.x = Math.cos(animT * f * 0.9) * 0.05;
      kitchenPotLid.position.y = kitchenPotLidBaseY + Math.abs(Math.sin(animT * f)) * 0.02;
    } else {
      const ease = Math.min(1, dt * 6);
      kitchenPotLid.rotation.z -= kitchenPotLid.rotation.z * ease;
      kitchenPotLid.rotation.x -= kitchenPotLid.rotation.x * ease;
      kitchenPotLid.position.y += (kitchenPotLidBaseY - kitchenPotLid.position.y) * Math.min(1, dt * 8);
    }
    if (kitchenPotPop > 0) {
      kitchenPotPop -= dt;
      const hop = Math.sin(Math.PI * Math.max(0, kitchenPotPop) / 0.4);
      kitchenPotLid.position.y += hop * 0.13;
      kitchenPotLid.rotation.z += hop * 0.22;
    }
  }
  // 吊るした 看板と 灯が ゆらゆら (I03 4周目。店の ものと 同じ くらいの ゆるり)
  if (kitchenHangSign) kitchenHangSign.rotation.x = Math.sin(animT * 1.6 + 0.7) * 0.09;
  if (kitchenLantern) {
    kitchenLantern.rotation.z = Math.sin(animT * 1.25) * 0.1;
    kitchenLantern.rotation.x = Math.sin(animT * 1.05 + 0.5) * 0.07;
  }
}

// 試し用: なべの 見た目と 炊事中の 状態 (named export。debug の 規約は 崩さない)
export function kitchenVisualState() {
  let steamActive = 0;
  for (const p of particles) if (p.kind === 'steam' && p.life > 0) steamActive++;
  return {
    built: kitchenBuilt,
    cooking: kitchenCooking,
    potLid: !!kitchenPotLid,
    lidRotZ: kitchenPotLid ? kitchenPotLid.rotation.z : 0,
    lidY: kitchenPotLid ? kitchenPotLid.position.y : 0,
    steamActive,
    hangSign: !!kitchenHangSign, // I03 4周目: 吊るした 看板と 灯
    hangSignRotX: kitchenHangSign ? kitchenHangSign.rotation.x : 0,
    lantern: !!kitchenLantern,
    lanternRotZ: kitchenLantern ? kitchenLantern.rotation.z : 0,
    dishVisPending,
  };
}

// ================= 店 =================
// 建てる場所は加工場の後に開く (refreshSpotOpen)。建つと spots の shop が open になる。
// 近づくと背中の料理を棚に置く (shelf)。棚に料理があると客が歩いて来て列を作る。
// だれか (主人公か雇った売る人) がいる間だけ、列の先頭に 1 つずつ売る。
// 売れるとコインが主人公へ飛び、着いた時にお金 (money) が増える。

// ================= 土の道 =================
// 東南の森のふちから 店の前へ ぬける 道。客は この道を 歩いて 来て 列を作り、
// 買ったあと 同じ道を 歩いて 帰る。test/check-road.mjs で 木・柵・小屋・建物と
// 重ならないことを 確かめてある。
const ROAD = [
  [20, 9.5], [12, 10], [4, 10.5], [0, 8.5], [-4, 8],
  [-6.5, 2.5], [-9.2, 0.2], [-8.4, -1.2], [-8.0, -2.2],
];
const ROAD_BACK = ROAD.slice().reverse();
function buildRoad() {
  const hw = 0.9; // 道の 半幅
  // 各Point に 直角の オフセット (曲がる ところは 角の 二等分線で なめらかに)
  const pts = [];
  for (let i = 0; i < ROAD.length; i++) {
    const p = ROAD[i];
    const a = ROAD[Math.max(0, i - 1)], b = ROAD[Math.min(ROAD.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const px = -dz, pz = dx;
    pts.push([p[0] + px * hw, p[1] + pz * hw, p[0] - px * hw, p[1] - pz * hw]);
  }
  const pos = [], uv = [], nor = [], idx = [];
  let dist = 0;
  for (let i = 0; i < pts.length; i++) {
    if (i > 0) dist += Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]);
    const [ax, az, bx, bz] = pts[i];
    pos.push(ax, 0.026, az, bx, 0.026, bz);
    nor.push(0, 1, 0, 0, 1, 0);
    uv.push(dist / 3, 0, dist / 3, 1);
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  // 道の 両端 (森のふちと 店のそば) を 扇の ふたで まるく する。
  // まっすぐな 切り口が 草の 上ではぎとれた 帯に 見える のを 防ぎ ため。
  let total = 0;
  for (let i = 1; i < ROAD.length; i++) {
    total += Math.hypot(ROAD[i][0] - ROAD[i - 1][0], ROAD[i][1] - ROAD[i - 1][1]);
  }
  const capFan = (ei, distEnd, outwardSign, flip) => {
    const E = ROAD[ei];
    const other = ROAD[ei === 0 ? 1 : ROAD.length - 2];
    let ix = other[0] - E[0], iz = other[1] - E[1]; // 道の 内側 へ の 向き
    const IL = Math.hypot(ix, iz) || 1; ix /= IL; iz /= IL;
    const px = -iz, pz = ix;              // 帯の v=0 の ふち と 同じ 横方向
    const dx = ix * outwardSign, dz = iz * outwardSign; // 外へ 突き出す 向き
    const K = 10;
    const cIdx = pos.length / 3;
    pos.push(E[0], 0.026, E[1]);
    nor.push(0, 1, 0);
    uv.push(distEnd / 3, 0.5);
    const ring = [];
    for (let k = 0; k <= K; k++) {
      const ph = (k / K) * Math.PI;
      const cx = Math.cos(ph), sx2 = Math.sin(ph);
      ring.push(pos.length / 3);
      pos.push(E[0] + (px * cx + dx * sx2) * hw, 0.026, E[1] + (pz * cx + dz * sx2) * hw);
      nor.push(0, 1, 0);
      uv.push((distEnd + outwardSign * sx2 * hw) / 3, ph / Math.PI);
    }
    for (let k = 0; k < K; k++) {
      if (flip) idx.push(cIdx, ring[k + 1], ring[k]);
      else idx.push(cIdx, ring[k], ring[k + 1]);
    }
  };
  capFan(0, 0, -1, true);                  // 森のふちの 端 (切り口が v=0/1 の 帯に 続く)
  capFan(ROAD.length - 1, total, 1, false); // 店のそばの 端
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  const mat = new THREE.MeshStandardMaterial({
    map: roadTex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1,
  });
  const m = new THREE.Mesh(geo, mat);
  m.receiveShadow = true;
  scene.add(m);
}
buildRoad();
const SHOP = { x: -8.5, z: -2.5, r: 2.0 };           // spot の点 (pad と同じ場所)
const SHOP_BUILD = { x: -10.4, z: -3.6, r: 1.55 };  // 建物 (押し出し円)
const SHOP_COUNTER = { x: -9.2, z: -2.75 };         // 棚の台 (建物の手前)
let shopBuilt = false;
let shelfStack = null;
let shopHangSign = null; // 戸の 上の ちいさい 看板 (ゆらゆら)
let shopLantern = null;  // I14 2周目: よこ幕の すみの 灯 (ゆらゆら)
let shopFringe = null;   // I14 2周目: よこ幕の ふちの さんかく 布 (IM)
let shopDropT = 0, sellT = 0, customerT = 0, shopBurst = 0;
let shopSignSwing = 0, shelfSteamT = 1.2; // I04 4周目: 看板のゆり と 棚の湯気の 计时

// 列の位置: 店の前から空き地の方へ 1 人ぶんおき
function queueSlot(i) { return { x: -8.0 + i * 0.68, z: -2.3 + i * 0.3 }; }

// 客は 4 種類 (色と形の違う丸い客)
const CUSTOMER_TYPES = [
  { body: 0xff9d7a, head: 0xffe8d8, acc: 0x8a5a33, kind: 'bun' },
  { body: 0x8fd0ff, head: 0xeaf6ff, acc: 0xf4c445, kind: 'hat' },
  { body: 0xffe08a, head: 0xfff6dd, acc: 0xf0b0bc, kind: 'ears' },
  { body: 0xc9a7f0, head: 0xf1e8ff, acc: 0xe0654a, kind: 'scarf' },
];
const custBodyGeo = new THREE.SphereGeometry(0.3, 10, 8);
const custHeadGeo = new THREE.SphereGeometry(0.21, 10, 8);
const custEyeGeo = new THREE.SphereGeometry(0.032, 6, 6);
const custEyeMat = new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.6 });
// 客は InstancedMesh (客ごとに Object3D を持たない)。色は instanceColor で 種類ごとに 変える。
const CUST_CAP = 32;
const CUST_BODY_COLORS = CUSTOMER_TYPES.map(t => new THREE.Color(t.body));
const CUST_HEAD_COLORS = CUSTOMER_TYPES.map(t => new THREE.Color(t.head));
const CUST_ACC_COLORS = CUSTOMER_TYPES.map(t => new THREE.Color(t.acc));
const CUST_BIG_ACC = new THREE.Color(0xf4c445); // 大口の客は 金の かざり
function custIM(geo, castShadow) {
  const im = new THREE.InstancedMesh(geo, whiteFlatMat, CUST_CAP);
  im.castShadow = castShadow; im.frustumCulled = false; im.count = 0;
  scene.add(im); return im;
}
const custBodyIM = custIM(custBodyGeo, true);
const custHeadIM = custIM(custHeadGeo, true);
const custEyeIM = new THREE.InstancedMesh(custEyeGeo, custEyeMat, CUST_CAP * 2);
custEyeIM.frustumCulled = false; custEyeIM.count = 0; scene.add(custEyeIM);
const custBunIM = custIM(new THREE.SphereGeometry(0.09, 7, 6), true);
const custHatIM = custIM(new THREE.ConeGeometry(0.17, 0.16, 8), true);
const custEarIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 7, 6), whiteFlatMat, CUST_CAP * 2);
custEarIM.frustumCulled = false; custEarIM.count = 0; scene.add(custEarIM);
const custScarfIM = custIM(new THREE.CylinderGeometry(0.17, 0.19, 0.08, 9), false);
// あし (客ごとに 2本。歩く時 交互に 出す。列では 止まる)
const custLegGeo = new THREE.SphereGeometry(0.075, 7, 6);
const custLegIM = new THREE.InstancedMesh(custLegGeo, whiteFlatMat, CUST_CAP * 2);
custLegIM.frustumCulled = false; custLegIM.count = 0; scene.add(custLegIM);
const CUST_LEG_COLORS = CUSTOMER_TYPES.map(t => new THREE.Color(t.body).multiplyScalar(0.7));
// 買った料理 (買った客は 手のまえに 小さい皿を 持って 帰る)
const custBuyPlateIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.09, 0.03, 9), plateMat, CUST_CAP);
custBuyPlateIM.frustumCulled = false; custBuyPlateIM.count = 0; scene.add(custBuyPlateIM);
const custBuyFoodIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 7, 6), foodMat, CUST_CAP);
custBuyFoodIM.frustumCulled = false; custBuyFoodIM.count = 0; scene.add(custBuyFoodIM);
// I14 2周目: ほっぺと 腕 (ほっぺは うすい ピンク。腕は あしと 逆向きに 振れ、
// 帰る時は 手のまえで 皿を はこぶ)
const custCheekIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.045, 6, 5), whiteFlatMat, CUST_CAP * 2);
custCheekIM.frustumCulled = false; custCheekIM.count = 0; scene.add(custCheekIM);
const CUST_CHEEK_COLOR = new THREE.Color(0xffa8b8);
const custArmIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 7, 6), whiteFlatMat, CUST_CAP * 2);
custArmIM.frustumCulled = false; custArmIM.count = 0; scene.add(custArmIM);
const CUST_ARM_COLORS = CUSTOMER_TYPES.map(t => new THREE.Color(t.body).multiplyScalar(0.85));
// 大口の客の 小金袋 (I24 2周目): 腰に ぶら下がる 金の 小さい 袋。
// 大口の客だけ 持つ (他は y=-50に 隠す。draw call は +1 だけ)。
const custBagIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 7, 6), whiteFlatMat, CUST_CAP);
custBagIM.frustumCulled = false; custBagIM.count = 0; scene.add(custBagIM);
const CUST_BAG_COLOR = new THREE.Color(0xf4c445);

const customers = []; // { variant, x, z, state: 'in'|'queue'|'leaving', slot, arrived, path, ... }
function spawnCustomer() {
  if (customers.length >= CUST_CAP) return;
  const variant = (Math.random() * CUSTOMER_TYPES.length) | 0;
  // 時々 大口の客 (まとめ買い: 2〜3 品 買って 帰る)。見た目は 少し 大きく 金の かざり。
  const big = Math.random() < 0.12;
  const want = big ? 2 + ((Math.random() * 2) | 0) : 1;
  // 道の 始点 (森の ふち) で 「ぽん」 と 現れて、道を 歩いて くる
  const j = () => (Math.random() - 0.5) * 0.5;
  const x = ROAD[0][0] + j(), z = ROAD[0][1] + j();
  // 道を 通る 経路 (各Point に ばらつき)。しっぽは 道の 始点なので 除く。
  const path = ROAD.map(p => [p[0] + j(), p[1] + j()]);
  path.shift();
  customers.push({
    variant, x, z, state: 'in', slot: 0, arrived: false, path,
    speed: 1.7 + Math.random() * 0.5,
    facing: 0, rotY: 0, walkT: Math.random() * 6, phase: Math.random() * 6,
    t: 0, dirx: 0, dirz: 0, y: 0, sq: 0, popT: 0,
    big, want, joyT: 0.25, celebT: 0,
    moteT: 1.2 + Math.random() * 2, // I24 3周目: 大口の客の 光の 粉の 間隔
    // I04 3周目: 受け渡し (棚 → 客)。皿は 飛んできた 料理が 着いた時 出る。
    // 列に 着いた 瞬間の 小さい ぽん (arriveT) も 持つ。
    hasPlate: false, plateT: 0, arriveT: 0,
  });
}

// 客の 描画: 状態から まい frame 行列を 組んで instance に 書き込む。
function updateCustomerMeshes(dt) {
  const n = Math.min(customers.length, CUST_CAP);
  for (let i = 0; i < n; i++) {
    const c = customers[i];
    // ぽん と 現れる (少し大きくなって から もどる)
    let popS = 1;
    if (c.popT >= 0) {
      c.popT += dt;
      const k = Math.min(1, c.popT / 0.4);
      popS = Math.max(0.01, k < 0.6 ? k * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2);
      if (k >= 1) c.popT = -1;
    }
    const sq = c.sq;
    let bs = c.big ? 1.22 : 1; // 大口の客は 少し 大きい
    if (c.celebT > 0) {
      // まとめ買いが 済んだ 直後の 嬉しいうち (小さく 背が 伸びる。I24 2周目)
      c.celebT -= dt;
      bs *= 1 + Math.sin(Math.max(0, c.celebT / 0.5) * Math.PI) * 0.09;
    }
    _te.set(0, c.rotY, 0); _tq.setFromEuler(_te);
    _tmBase.compose(_tv.set(c.x, c.y, c.z), _tq,
      _tv2.set(popS * bs * (1 - sq * 0.6), popS * bs * (1 + sq), popS * bs * (1 - sq * 0.6)));
    const kind = CUSTOMER_TYPES[c.variant].kind;
    // からだ・あたま
    _tmTmp.makeTranslation(0, 0.38, 0);
    custBodyIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    custBodyIM.setColorAt(i, CUST_BODY_COLORS[c.variant]);
    // I14 2周目: 歩くと あたまが slightly 上下に ずれる (列では 止まる)
    const bob = c.state === 'queue' ? 0 : Math.abs(Math.sin(c.walkT)) * 0.02;
    _tmTmp.makeTranslation(0, 0.82 + bob, 0);
    custHeadIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    custHeadIM.setColorAt(i, CUST_HEAD_COLORS[c.variant]);
    // め
    _tmTmp.makeTranslation(-0.07, 0.86 + bob, 0.18);
    custEyeIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    _tmTmp.makeTranslation(0.07, 0.86 + bob, 0.18);
    custEyeIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    // ほっぺ (I14 2周目)
    _tmTmp.makeTranslation(-0.1, 0.78 + bob, 0.16);
    custCheekIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    _tmTmp.makeTranslation(0.1, 0.78 + bob, 0.16);
    custCheekIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    custCheekIM.setColorAt(i * 2, CUST_CHEEK_COLOR);
    custCheekIM.setColorAt(i * 2 + 1, CUST_CHEEK_COLOR);
    // かざりの 一種類 (種類ごとに 別の IM)。大口の客は 金の かざり。
    const acc = c.big ? CUST_BIG_ACC : CUST_ACC_COLORS[c.variant];
    if (kind === 'bun') {
      _tmTmp.makeTranslation(0, 1.02, 0);
      custBunIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      custBunIM.setColorAt(i, acc);
    } else if (kind === 'hat') {
      _tmTmp.makeTranslation(0, 1.02, 0);
      custHatIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      custHatIM.setColorAt(i, acc);
    } else if (kind === 'ears') {
      _tmTmp.makeTranslation(-0.16, 0.98, 0);
      custEarIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      _tmTmp.makeTranslation(0.16, 0.98, 0);
      custEarIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      custEarIM.setColorAt(i * 2, acc); custEarIM.setColorAt(i * 2 + 1, acc);
    } else {
      _tmTmp.makeTranslation(0, 0.66, 0);
      custScarfIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      custScarfIM.setColorAt(i, acc);
    }
    // あし: 歩く時 交互に 出す (列では 止まる)
    const step = c.state === 'queue' ? 0 : Math.sin(c.walkT);
    _tmTmp.makeTranslation(-0.1, 0.1 + Math.max(0, step) * 0.035, step * 0.09);
    custLegIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    _tmTmp.makeTranslation(0.1, 0.1 + Math.max(0, -step) * 0.035, -step * 0.09);
    custLegIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    custLegIM.setColorAt(i * 2, CUST_LEG_COLORS[c.variant]);
    custLegIM.setColorAt(i * 2 + 1, CUST_LEG_COLORS[c.variant]);
    // 腕 (I14 2周目): 歩く時 あしと 逆向きに 振る。列では ゆらゆら。
    // 帰る時は 両手を まえに だして 皿を はこぶ。
    let armX = 0.27, armY = 0.45, armZ = 0, armSwing = -step;
    if (c.state === 'leaving') { armX = 0.15; armY = 0.52; armZ = 0.2; armSwing = 0; }
    else if (c.state === 'queue') { armSwing = Math.sin(S.time * 2.5 + c.phase) * 0.12; }
    _tmTmp.makeTranslation(-armX, armY + Math.max(0, armSwing) * 0.03, armSwing * 0.09 + armZ);
    custArmIM.setMatrixAt(i * 2, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    _tmTmp.makeTranslation(armX, armY + Math.max(0, -armSwing) * 0.03, -armSwing * 0.09 + armZ);
    custArmIM.setMatrixAt(i * 2 + 1, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    custArmIM.setColorAt(i * 2, CUST_ARM_COLORS[c.variant]);
    custArmIM.setColorAt(i * 2 + 1, CUST_ARM_COLORS[c.variant]);
    // 小金袋 (大口の客だけ): 腰の右。歩くと slight に 揺れる (I24 2周目)
    if (c.big) {
      const bsway = c.state === 'queue' ? Math.sin(S.time * 2.5 + c.phase) * 0.02 : Math.sin(c.walkT + 1.5) * 0.03;
      _tmTmp.makeTranslation(0.25, 0.44 + Math.abs(bsway), 0.05);
      custBagIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      custBagIM.setColorAt(i, CUST_BAG_COLOR);
      // I24 3周目: 歩いて いる間、時々 小金袋から やわらかい 金の 光の 粉が
      // 1 こ 立つ (大口の客が 一目で 分かる。列では 出さない)
      c.moteT -= dt;
      if (c.moteT <= 0) {
        c.moteT = 2.4 + Math.random() * 2.2;
        if (c.state !== 'leaving') spawnGoldMote(c.x, 0.55, c.z);
      }
    } else {
      _tmTmp.makeTranslation(0, -50, 0);
      custBagIM.setMatrixAt(i, _tmTmp);
    }
    // 買った料理: 棚から 飛んできた 料理が 着いた時 (hasPlate) に 手のまえへ
    // 「ぽん」と 出て 歩く (I04 3周目: 受け渡し。前は 帰った瞬間に 出ていた)
    if (c.state === 'leaving' && c.hasPlate) {
      c.plateT += dt;
      const k = Math.min(1, c.plateT / 0.22);
      const ps = Math.max(0.01, k < 0.6 ? k * 1.25 : 1.25 - ((k - 0.6) / 0.4) * 0.25);
      _tmTmp.makeScale(ps, ps, ps);
      _tmTmp.setPosition(0, 0.5, 0.3);
      custBuyPlateIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
      _tmTmp.makeScale(ps, ps, ps);
      _tmTmp.setPosition(0, 0.57, 0.3);
      custBuyFoodIM.setMatrixAt(i, _tmOut.multiplyMatrices(_tmBase, _tmTmp));
    } else {
      _tmTmp.makeTranslation(0, -50, 0);
      custBuyPlateIM.setMatrixAt(i, _tmTmp);
      custBuyFoodIM.setMatrixAt(i, _tmTmp);
    }
  }
  custBodyIM.count = custHeadIM.count = custBunIM.count = custHatIM.count = custScarfIM.count = n;
  custEyeIM.count = custEarIM.count = n * 2;
  custLegIM.count = n * 2;
  custCheekIM.count = custArmIM.count = n * 2;
  custBuyPlateIM.count = custBuyFoodIM.count = custBagIM.count = n;
  for (const im of [custBodyIM, custHeadIM, custEyeIM, custBunIM, custHatIM, custEarIM, custScarfIM, custLegIM, custCheekIM, custArmIM, custBuyPlateIM, custBuyFoodIM, custBagIM]) {
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
  }
}

// コイン (売れた時、主人公へ弧を描いて飛ぶ。I21 2周目: InstancedMesh 1 個)
const coins = [];
const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10);
const coinMat = new THREE.MeshStandardMaterial({ color: 0xf4c445, roughness: 0.35, metalness: 0.35 });
const COIN_CAP = 16;
const saleCoinIM = new THREE.InstancedMesh(coinGeo, coinMat, COIN_CAP);
saleCoinIM.castShadow = true;
saleCoinIM.frustumCulled = false;
saleCoinIM.count = 0;
saleCoinIM.visible = false;
scene.add(saleCoinIM);
const _coinmM = new THREE.Matrix4(), _coinmQ = new THREE.Quaternion(), _coinmE = new THREE.Euler();
const _coinmP = new THREE.Vector3(), _coinmOne = new THREE.Vector3(1, 1, 1);
function spawnCoin(x, y, z, price) {
  coins.push({
    from: new THREE.Vector3(x, y, z),
    to: new THREE.Vector3(player.x, 0.9, player.z),
    t: 0, dur: 0.55, price, rx: 0, scale: 0.35,
    trailT: 0.02, // I04 4周目: 光の しっぽを 残す 计时
  });
}

function buildShop() {
  shopBuilt = true;
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.6, 2.2), wallMat);
  wall.position.y = 0.8; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.25, 1.15, 4), roofShopMat);
  roof.position.y = 2.15; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.05, 0.08), doorMat);
  door.position.set(0, 0.52, 1.12);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.08),
    new THREE.MeshStandardMaterial({ color: 0x9ecbff, roughness: 0.4 }));
  win.position.set(-0.8, 1.0, 1.12);
  g.add(wall, roof, door, win);
  // 前のよこ幕 (しま模样。布の模様)
  const awnMats = [awningRedMat, awningCreamMat];
  for (let i = 0; i < 4; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.07, 0.95), awnMats[i % 2]);
    s.position.set((i - 1.5) * 0.62, 1.66, 1.5);
    s.rotation.x = 0.3;
    s.castShadow = true;
    g.add(s);
  }
  // I14 2周目: よこ幕の ふちに さんかくの ふち布 (IM 1 個。しまの 色と 交互)
  {
    const fringeIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.1, 7, 5), whiteFlatMat, 8);
    fringeIM.frustumCulled = false;
    const fm = new THREE.Matrix4();
    const fq = new THREE.Quaternion();
    const fv = new THREE.Vector3();
    const fs = new THREE.Vector3(1, 0.72, 0.5);
    const fcols = [new THREE.Color(0xd95f43), new THREE.Color(0xf6ecd8)];
    let fi = 0;
    for (let i = 0; i < 4; i++) {
      for (const off of [-0.16, 0.16]) {
        fv.set((i - 1.5) * 0.62 + off, 1.49, 1.9);
        fm.compose(fv, fq, fs);
        fringeIM.setMatrixAt(fi, fm);
        fringeIM.setColorAt(fi, fcols[i % 2]);
        fi++;
      }
    }
    g.add(fringeIM);
    shopFringe = fringeIM;
  }
  // I14 2周目: 戸の 上の まるい 差額窓 (ぬくもりの 光) と 木縁
  const transomRim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.06, 12), trunkMat);
  transomRim.rotation.x = Math.PI / 2;
  transomRim.position.set(0, 1.3, 1.12);
  const transom = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 12),
    new THREE.MeshStandardMaterial({ color: 0xffe9a8, emissive: 0xffb45e, emissiveIntensity: 0.5, roughness: 0.4 }));
  transom.rotation.x = Math.PI / 2;
  transom.position.set(0, 1.3, 1.13);
  g.add(transomRim, transom);
  // I14 2周目: よこ幕の すみに 吊るした 灯 (ゆらゆら)
  shopLantern = new THREE.Group();
  shopLantern.position.set(1.12, 1.6, 1.66);
  const lropeMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  const lcord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4), lropeMat);
  lcord.position.y = -0.11;
  const lbody = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd76e, emissive: 0xff9a3d, emissiveIntensity: 0.65, roughness: 0.5 }));
  lbody.position.y = -0.28;
  const lcap = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.09, 8), trunkMat);
  lcap.position.y = -0.17;
  shopLantern.add(lcord, lbody, lcap);
  g.add(shopLantern);
  // 窓の 花だん (小さい 花 3本)
  const fbox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 0.18), plankMat);
  fbox.position.set(-0.8, 0.66, 1.2); fbox.castShadow = true;
  g.add(fbox);
  const fboxCols = [0xff8fb0, 0xffd76e, 0xffffff];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 5),
      new THREE.MeshStandardMaterial({ color: fboxCols[i], roughness: 0.9 }));
    f.position.set(-0.97 + i * 0.17, 0.8, 1.22);
    g.add(f);
  }
  // 戸の 上に 吊るした 小さい 看板 (ゆらゆら。絵だけ)
  shopHangSign = new THREE.Group();
  shopHangSign.position.set(0, 1.56, 1.18);
  const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.22, 4);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  for (const rx of [-0.16, 0.16]) {
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    rope.position.set(rx, -0.11, 0);
    shopHangSign.add(rope);
  }
  const hangBoard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.34, 0.05),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('shop'), roughness: 1 })
      : signPostMat));
  hangBoard.position.set(0, -0.38, 0);
  hangBoard.castShadow = true;
  shopHangSign.add(hangBoard);
  g.add(shopHangSign);
  // 建物の うしろがわに たると 木だん (道も 店 の spot も 塞がない)
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.55, 9), trunkMat);
  barrel.position.set(-1.15, 0.27, -0.95); barrel.castShadow = true;
  const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.15, 0.42, 9), trunkMat);
  barrel2.position.set(-1.45, 0.21, -0.6); barrel2.castShadow = true;
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), plankMat);
  crate.position.set(-0.78, 0.21, -1.2); crate.rotation.y = 0.4; crate.castShadow = true;
  g.add(barrel, barrel2, crate);
  // 立て札 (絵だけ)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.2, 6), trunkMat);
  post.position.set(1.5, 0.6, 0.6); post.castShadow = true;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.54, 0.06),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('shop'), roughness: 1 })
      : signPostMat));
  board.position.set(1.5, 1.2, 0.6);
  board.rotation.y = -0.4;
  board.castShadow = true;
  g.add(post, board);
  g.position.set(SHOP_BUILD.x, 0, SHOP_BUILD.z);
  // ドアを spot の点的方向に向ける
  g.rotation.y = Math.atan2(SHOP.x - SHOP_BUILD.x, SHOP.z - SHOP_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(SHOP_BUILD.x, SHOP_BUILD.z);
  buildShopCounter();
}

function buildShopCounter() {
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.7), plankMat);
  top.position.y = 0.62; top.castShadow = true; top.receiveShadow = true;
  g.add(top);
  const legGeo = new THREE.CylinderGeometry(0.06, 0.07, 0.62, 6);
  const legMat = trunkMat;
  [[-0.68, -0.24], [0.68, -0.24], [-0.68, 0.24], [0.68, 0.24]].forEach(p => {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(p[0], 0.31, p[1]); leg.castShadow = true;
    g.add(leg);
  });
  // I14 2周目: 2 だんの 陳列棚 (中板・そばの てすり・卓布)。料理が 2 段に 並ぶ。
  const mid = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.07, 0.5), plankMat);
  mid.position.y = 0.34; mid.castShadow = true; mid.receiveShadow = true;
  const railGeo = new THREE.BoxGeometry(0.06, 0.3, 0.5);
  for (const rx of [-0.72, 0.72]) {
    const rail = new THREE.Mesh(railGeo, plankMat);
    rail.position.set(rx, 0.46, 0); rail.castShadow = true;
    g.add(rail);
  }
  const runner = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.02, 0.42), awningCreamMat);
  runner.position.y = 0.69;
  g.add(mid, runner);
  g.position.set(SHOP_COUNTER.x, 0, SHOP_COUNTER.z);
  scene.add(g);
  shelfStack = new THREE.Group();
  shelfStack.position.set(SHOP_COUNTER.x, 0.71, SHOP_COUNTER.z);
  scene.add(shelfStack);
}

// 棚に並ぶ料理 (最大 8 品まで表示)
function updateShelfStacks() {
  if (!shelfStack) return;
  const show = Math.min(S.shelf, 8);
  while (shelfStack.children.length < show) {
    const i = shelfStack.children.length;
    const g = makeDishMesh();
    // I14 2周目: 上段 4 品・下段 4 品 の 2 段に  neatly 並ぶ
    const tier = i < 4 ? 0 : 1;
    const k = i % 4;
    g.position.set((k - 1.5) * 0.34, tier === 0 ? 0.03 : -0.31, tier === 0 ? -0.04 : 0.04);
    g.scale.setScalar(0.01);
    shelfStack.add(g);
    popAnims.push({ mesh: g, t: 0 });
  }
  while (shelfStack.children.length > show) {
    const last = shelfStack.children[shelfStack.children.length - 1];
    shelfStack.remove(last);
    for (let i = popAnims.length - 1; i >= 0; i--) if (popAnims[i].mesh === last) popAnims.splice(i, 1);
  }
}

function updateCustomers(dt) {
  for (let i = customers.length - 1; i >= 0; i--) {
    const c = customers[i];
    if (c.state === 'in') {
      // 道を 経路の point を 通って 進み、しっぽが 空いたら 列の 場所へ
      let tx, tz;
      if (c.path.length) { tx = c.path[0][0]; tz = c.path[0][1]; }
      else { const p = queueSlot(c.slot); tx = p.x; tz = p.z; }
      const dx = tx - c.x, dz = tz - c.z;
      const d = Math.hypot(dx, dz);
      if (c.path.length && d < 0.35) {
        c.path.shift();
      } else if (!c.path.length && d < 0.1) {
        c.state = 'queue'; c.arrived = true;
        c.y = 0;
        c.arriveT = 0.35; // 列に 着いた ぽん (I04 3周目)
        shopSignSwing = 1; // 客が 並んだ ことを 店の 看板が 小さく 揺れて 伝える (I04 4周目)
      } else {
        c.x += (dx / d) * c.speed * dt;
        c.z += (dz / d) * c.speed * dt;
        c.facing = Math.atan2(dx, dz);
        c.walkT += dt * 9;
        c.y = Math.abs(Math.sin(c.walkT)) * 0.06;
      }
    } else if (c.state === 'queue') {
      // 店のほうを向いて、その場で少しはねる
      c.facing = Math.atan2(SHOP_COUNTER.x - c.x, SHOP_COUNTER.z - c.z);
      c.y = Math.abs(Math.sin(S.time * 2.5 + c.phase)) * 0.03;
      // 列に 着いた 瞬間の 小さい ぽん (I04 3周目)
      if (c.arriveT > 0) {
        c.arriveT -= dt;
        const k = 1 - Math.max(0, c.arriveT) / 0.35;
        c.sq = Math.sin(k * Math.PI) * 0.1;
        if (c.arriveT <= 0) c.sq = 0;
      }
    } else {
      // 買ったあと、嬉しそうに 道を 歩いて 帰る (はねる・くるくる・つぶれる)
      c.t += dt;
      c.walkT += dt * 9; // あしも 歩く 歩幅
      if (c.path && c.path.length) {
        const tx = c.path[0][0], tz = c.path[0][1];
        const dx = tx - c.x, dz = tz - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.35) c.path.shift();
        else {
          c.dirx = dx / d; c.dirz = dz / d;
          c.x += c.dirx * 2.2 * dt;
          c.z += c.dirz * 2.2 * dt;
        }
      } else {
        // 道の 始点を 出たら、森の 方へ 歩いて 消える
        const r = Math.hypot(c.x, c.z) || 1;
        c.dirx = c.x / r; c.dirz = c.z / r;
        c.x += c.dirx * 2.2 * dt;
        c.z += c.dirz * 2.2 * dt;
      }
      c.facing = Math.atan2(c.dirx, c.dirz);
      const hop = c.t < 0.9 ? Math.abs(Math.sin(c.t * 12)) : 0;
      c.y = hop * 0.14;
      c.sq = hop * 0.1;
      if (c.t < 0.6) c.rotY += dt * 10; // 嬉しくて くるくる
      // 嬉しいうえに 頭上へ ぴかっと 光る (I14 2周目)
      c.joyT -= dt;
      if (c.t < 2.4 && c.joyT <= 0) { c.joyT = 0.5; spawnJoy(c.x, c.y + 1.12, c.z); }
      if (Math.hypot(c.x, c.z) > 30) {
        customers.splice(i, 1);
        continue;
      }
    }
    let dy = c.facing - c.rotY;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    c.rotY += dy * Math.min(1, dt * 8);
  }
}

function updateShop(dt) {
  const playing = S.phase === 'play';
  // 吊るした 看板は のどかに ゆらゆら (paused では animT が 止まるので 止まる)。
  // 客が 列に 並ぶと ぷに と 揺れて なおよむ (I04 4周目)
  if (shopHangSign) {
    shopSignSwing = Math.max(0, shopSignSwing - dt * 1.4);
    shopHangSign.rotation.x = Math.sin(animT * 1.7) * 0.09 + Math.sin(animT * 12.5) * 0.24 * shopSignSwing;
  }
  // 灯も ゆらゆら (I14 2周目)
  if (shopLantern) {
    shopLantern.rotation.z = Math.sin(animT * 1.3 + 1.2) * 0.1;
    shopLantern.rotation.x = Math.sin(animT * 1.1) * 0.07;
  }
  const d = Math.hypot(player.x - SHOP.x, player.z - SHOP.z);
  const there = shopBuilt && d < SHOP.r;
  // 主人公が近づくと、背中の料理を棚に置く
  if (playing && there && S.carry.dish > 0) {
    if (shopBurst === 0) { shopBurst = S.carry.dish; burstStartFx(shopBurst, SHOP.x, SHOP.z); } // 今回は 何品 降ろすか
    shopDropT -= dt;
    while (shopDropT <= 0 && S.carry.dish > 0) {
      shopDropT += CFG.shopDeposit;
      S.carry.dish--;
      S.shelf++;
      markSaveDirty(); // I06 3周目
      updateCarryStack();
      sDrop(burstAmp(shopBurst), SHOP.x, SHOP.z);
      // 背中の料理が 1 品 弧を描いて 棚へ飛ぶ (着いた時 棚に積む)
      if (shelfStack) {
        const from = new THREE.Vector3(player.x, 1.05, player.z);
        const to = shelfStack.position.clone();
        spawnFlyDish(from, to, () => { updateShelfStacks(); spawnStepPuff(to.x, to.y + 0.15, to.z, 2); });
      } else {
        updateShelfStacks();
      }
    }
  } else {
    shopDropT = 0;
    shopBurst = 0;
  }
  // 棚に料理があると、客が歩いて来て列を作る
  const active = customers.filter(c => c.state !== 'leaving');
  const cap = queueCapNow();
  if (playing && shopBuilt && S.shelf > 0 && active.length < cap) {
    customerT -= dt;
    while (customerT <= 0 && S.shelf > 0 && customers.filter(c => c.state !== 'leaving').length < cap) {
      customerT += customerIntervalNow();
      spawnCustomer();
    }
  } else {
    customerT = 0;
  }
  // I04 4周目: 棚に 料理が ある間、いちばん 上の 皿から のどかに 湯気が 立つ
  // (できたての あったかい 料理に見える。既存の 湯気プールを 共用)
  if (playing && shopBuilt && S.shelf > 0 && shelfStack && shelfStack.children.length > 0) {
    shelfSteamT -= dt;
    if (shelfSteamT <= 0) {
      shelfSteamT = 1.0 + prng() * 0.8;
      const top = shelfStack.children[shelfStack.children.length - 1];
      spawnSteam(
        shelfStack.position.x + top.position.x,
        shelfStack.position.y + top.position.y + 0.2,
        shelfStack.position.z + top.position.z, 'shelf');
    }
  } else {
    shelfSteamT = 0.6;
  }
  // 列の位置を割り直す (先頭が売れたら前へずれる)
  let slot = 0;
  for (const c of customers) {
    if (c.state !== 'leaving') c.slot = slot++;
  }
  updateCustomers(dt);
  // だれか (主人公か 雇った売る人 がそばにいる間) だけ、列の客に 1 つずつ売る
  const worker = shopBuilt && (there || workerNear('seller', SHOP.x, SHOP.z, SHOP.r));
  if (playing && worker && S.shelf > 0) {
    sellT -= dt;
    while (sellT <= 0) {
      const f = customers.find(c => c.state !== 'leaving');
      // 列の先頭が来ていない・棚が空なら、今は売れない (来た時から数え直す)
      if (!f || !f.arrived || S.shelf <= 0) { sellT = 0; break; }
      sellT += CFG.sellInterval;
      S.shelf--;
      S.totals.sold++;
      S.totals.earned += dishPriceNow();
      markSaveDirty(); // I06 3周目
      // 料理が 棚から 客の 手へ 弧描いて 飛ぶ (I04 3周目: 受け渡し)。
      // 着いた時 (0.5 秒) に 客の 皿が 「ぽん」と 出る。状態は 上のまま。
      if (shelfStack) {
        spawnFlyDishTo(
          new THREE.Vector3(SHOP_COUNTER.x, 0.85, SHOP_COUNTER.z),
          new THREE.Vector3(f.x, f.y + 0.5, f.z),
          () => { f.hasPlate = true; f.plateT = 0; },
          f);
      }
      spawnCoin(f.x, 0.9, f.z, dishPriceNow());
      spawnSparkle(f.x, 1.05, f.z); // 売れた そのばでも 金の きらめき (I14 2周目)
      updateShelfStacks();
      refreshSpotOpen(); // 1 人売れたら雇う場所が開く
      // 大口の客は まとめ買い ( want 品 売るまで 列に 並ぶ)
      f.want--;
      if (f.want <= 0) {
        // 買ったあと、嬉しそうに 道を 歩いて 帰る
        f.state = 'leaving'; f.t = 0;
        f.path = ROAD_BACK.map(p => [p[0], p[1]]);
        const ox = f.x - SHOP.x, oz = f.z - SHOP.z;
        const ol = Math.hypot(ox, oz) || 1;
        f.dirx = ox / ol; f.dirz = oz / ol;
        if (f.big) {
          // I24 2周目: まとめ買いが 済んだ 祝いに 金の きらめきと 嬉しさが 立つ
          // I24 3周目: きらめきが 3 所・嬉しさが 3 こに 増える (祝いが にぎやかに)
          spawnSparkle(f.x, 1.15, f.z);
          spawnSparkle(f.x + 0.15, 1.3, f.z - 0.1);
          spawnSparkle(f.x - 0.15, 1.0, f.z + 0.1);
          spawnJoy(f.x, f.y + 1.25, f.z);
          spawnJoy(f.x + 0.2, f.y + 1.1, f.z);
          spawnJoy(f.x - 0.18, f.y + 1.15, f.z + 0.1);
          f.celebT = 0.5;
        }
      }
    }
  } else {
    sellT = 0;
  }
  // コインが主人公へ飛ぶ (着いた時にお金が増える。行列は InstancedMesh へ。I21 2周目)
  let coinN = 0;
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt;
    const k = Math.min(1, c.t / c.dur);
    c.to.set(player.x, 0.9, player.z);
    _coinmP.lerpVectors(c.from, c.to, k);
    _coinmP.y += Math.sin(k * Math.PI) * 1.5;
    // I04 4周目: 飞行の 道すじに 光の しっぽを 残す (0.07 秒に 1 こ)
    c.trailT -= dt;
    if (c.trailT <= 0 && k < 1) { c.trailT = 0.07; spawnCoinTrail(_coinmP.x, _coinmP.y, _coinmP.z); }
    c.rx += dt * 9;
    // 出る時 ちいさく 現れて すぐ 本物の 大きさへ
    const popK = Math.min(1, c.t / 0.12);
    c.scale = 0.35 + popK * 0.65;
    if (k >= 1) {
      S.money += c.price;
      markSaveDirty(); // I06 3周目: お金が 届いた
      sCoin();
      spawnSparkle(player.x, 0.55, player.z); // 着いた時金の きらめき
      playerJoyT = 0.4; // お金が 届いた 嬉しさ (I04 3周目: 小さい 跳ね)
      coins.splice(i, 1);
      continue;
    }
    if (coinN < COIN_CAP) {
      _coinmQ.setFromEuler(_coinmE.set(c.rx, 0, 0));
      _coinmOne.setScalar(c.scale);
      _coinmM.compose(_coinmP, _coinmQ, _coinmOne);
      saleCoinIM.setMatrixAt(coinN, _coinmM);
      coinN++;
    }
  }
  saleCoinIM.count = coinN;
  saleCoinIM.visible = coinN > 0;
  if (coinN > 0) saleCoinIM.instanceMatrix.needsUpdate = true;
}

// 試し用: 店と客とお金の 見た目の 状態 (test/shop-visual.mjs)
export function shopVisualState() {
  let sparkleActive = 0;
  for (const p of particles) if (p.kind === 'sparkle' && p.life > 0) sparkleActive++;
  const leaving = customers.filter(c => c.state === 'leaving').length;
  return {
    built: shopBuilt,
    counter: !!shelfStack,
    shelfShown: shelfStack ? shelfStack.children.length : 0,
    customers: customers.length,
    leaving,
    legsShown: custLegIM.count,
    buyPlatesShown: custBuyPlateIM.count,
    hangSign: !!shopHangSign,
    hangSignRotX: shopHangSign ? shopHangSign.rotation.x : 0,
    // I14 2周目
    fringe: !!shopFringe,
    lantern: !!shopLantern,
    lanternRotZ: shopLantern ? shopLantern.rotation.z : 0,
    rackTiers: 2,
    shelfRowYs: shelfStack
      ? [...new Set(shelfStack.children.map(c => Math.round(c.position.y * 100) / 100))]
      : [],
    cheekShown: custCheekIM.count,
    armShown: custArmIM.count,
    joyActive: particles.filter(p => p.kind === 'joy' && p.life > 0).length,
    sparkleActive,
    coins: coins.length,
    // I04 3周目: 受け渡し の 状態 (棚 → 客 → 主人公)
    handoffFlights: flyers.filter(f => f.kind === 'dish' && f.follow).length,
    platesHeld: customers.filter(c => c.hasPlate).length,
    arrivePulse: customers.filter(c => c.arriveT > 0).length,
    playerJoy: playerJoyT > 0 ? 1 : 0,
    // I04 4周目: 光の しっぽ・看板のゆり・棚の湯気
    coinTrail: particles.filter(p => p.kind === 'cointrail' && p.life > 0).length,
    signSwing: shopSignSwing,
    shelfSteam: particles.filter(p => p.kind === 'steam' && p.life > 0 && p.src === 'shelf').length,
  };
}

// 試し用: 広げる物 (前半 4 つ) の 見た目と 状態 (named export。debug の 規約は 崩さない)
export function expandVisualState() {
  let emberActive = 0, hearthSteamNear = 0;
  for (const p of particles) {
    if (p.life <= 0) continue;
    if (p.kind === 'ember') emberActive++;
    if (p.kind === 'steam' && Math.hypot(p.mesh.position.x - HEARTH_BUILD.x, p.mesh.position.z - HEARTH_BUILD.z) < 2) hearthSteamNear++;
  }
  return {
    land: { built: landBuilt, arch: !!groveArch, bushes: landBushCount, mushrooms: landMushroomCount },
    pen2: { built: pen2Built, trough: !!pen2Trough },
    hearth: {
      built: hearthBuilt, stones: hearthStoneCount, flame: !!hearthFlame,
      flameScaleY: hearthFlame ? hearthFlame.scale.y : 0,
      emberActive, steamNear: hearthSteamNear,
      fireK: hearthFireK, // I07 3周目: 炊事中は 大きく なる
    },
    shop2: { built: shop2Built, board: !!shop2Board, barrel: !!shop2Barrel, pennant: !!shop2Pennant },
    // 第90回: 3 つ目の柵と 大きな店 (試し用)
    fence3: { built: fence3Built, trough: !!fence3Trough },
    shop3: { built: shop3Built },
    // I07 3周目: 広げる物の 効果の 数 (試し用。state の 形は 崩さない)
    effects: {
      cookInterval: cookIntervalNow(),
      customerInterval: customerIntervalNow(),
      queueCap: queueCapNow(),
      dishPrice: dishPriceNow(),
      regrow: regrowNow(),
    },
  };
}

// 試し用: 広げる物 (後半 4 つ) の 見た目と 状態 (named export。debug の 規約は 崩さない)
export function expand2VisualState() {
  let steamNear = 0;
  if (dish2SteamPos) {
    for (const p of particles) {
      if (p.kind === 'steam' && p.life > 0 &&
        Math.hypot(p.mesh.position.x - dish2SteamPos.x, p.mesh.position.z - dish2SteamPos.z) < 1.2) steamNear++;
    }
  }
  return {
    kitchen2: {
      built: kitchen2Built, sign: !!kitchen2HangSign,
      signRotX: kitchen2HangSign ? kitchen2HangSign.rotation.x : 0,
      bench: !!kitchen2Bench, woodpile: kitchen2Woodpile,
    },
    mill: { built: millBuilt, stones: millStoneCount, channel: !!millChannel, sacks: millSackCount },
    flower: { built: flowerBuilt, arch: !!flowerArch, stones: flowerStoneCount, tallFlowers: flowerTallCount, sign: !!flowerSign },
    dish2: { built: dish2Built, awning: !!dish2Awning, bush: !!dish2Bush, steamNear },
  };
}

// I23 2周目 (質感): 模様付き material と 色違いの 数を 試し用に 返す (named export)
export function texture2VisualState() {
  return {
    leafColors: COLORS.leaf.length,
    logMats: PILE_LOG_MATS.length,
    carryLogIMs: carryLogIMs.length,
    sailHasMap: !!sailMat.map,
    sackHasMap: !!sackMat.map,
    bushHasMap: !!bushMat.map,
    awningBlueHasMap: !!awningBlueMat.map,
    groundHasMap: !!ground.material.map,
    dirtHasMap: !!dirt.material.map,
  };
}

// 試し用: ある 点が 置け ない 理由 (named export。装飾の 位置を 直す時に 使う)
export function muraWhy(x, z, r) {
  for (const c of MURA_CIRCLES) {
    if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return 'circle:' + c[0] + ',' + c[1] + ',' + c[2];
  }
  for (let i = 0; i < ROAD.length - 1; i++) {
    if (distSeg(x, z, ROAD[i][0], ROAD[i][1], ROAD[i + 1][0], ROAD[i + 1][1]) < 1.0 + r) return 'road';
  }
  if (x > -2.3 - r && x < 2.3 + r && z > 8.6 - r && z < 14.0 + r) return 'flowerpath';
  for (const t of trees) {
    if (Math.hypot(x - t.x, z - t.z) < 0.8 + r) return 'tree';
  }
  for (const p of decoPlaced) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + r) return 'deco';
  }
  return 'free';
}

// 試し用: 広がる村 (I22 2周目) の 見た目 (named export。debug の 規約は 崩さない)
export function village2VisualState() {
  return {
    wildTufts: wildTuftCount,
    pebbles: pebbleCount,
    patches: patchCount,
    rocks: rockCount,
    decoStumps: decoStumpCount,
    lanterns: lanternCount,
    flags: flagCount,
    flowers: xFlowerCount,
    crops: cropCount,
    paths: muraPaths.length,
    props: { logPile: logPileCount, hayBale: hayBaleCount, bench: benchCount, crate: crateCount, fenceRun: fenceRunCount },
    bushes: landBushCount, mushrooms: landMushroomCount,
    scatterBush: scatterBushCount, scatterMush: scatterMushCount,
  };
}

// ================= 広げる =================
// 広げる場所は 店の建成後、 spots の順に 1 つずつ開く (refreshSpotOpen)。
// 広げる物 8 つすべてに 見た目と効果 を付ける。
//   land:2 (木が増える) / pen:2 (柵+新しい動物) / hearth (加工が速い) /
//   shop2 (客が増える) / kitchen:2 (加工がさらに速い) / mill (木的生え直し)
//   flower (客がさらに増える) / dish:2 (値段が上がる)。
const FENCE2 = { cx: 25, cz: 14, w: 6, d: 5 };
const FENCE2_IN = { x0: 22.7, x1: 27.3, z0: 12.1, z1: 15.9 }; // 動物が歩く範囲
const HUT2 = { x: 26.7, z: 12.5, r: 1.35 };
const STAND2 = { x: 21.2, z: 14 }; // 2 つ目の柵の門の外 (見ため。肉は 本の台に 集める)
const HEARTH_BUILD = { x: 4.5, z: 7.5, r: 1.25 };
const SHOP2_BUILD = { x: -14, z: -7, r: 1.35 };
// 第90回 (I20 3周目): 3 つ目の柵 (北の牧場) と 大きな店。
const FENCE3 = { cx: -5, cz: 24, w: 6, d: 5 };
const FENCE3_IN = { x0: -7.3, x1: -2.7, z0: 22.1, z1: 25.9 }; // 動物が歩く範囲
const HUT3 = { x: -3.3, z: 22.5, r: 1.35 };
const STAND3 = { x: -8.8, z: 24 }; // 3 つ目の柵の門の外 (見ため)
const SHOP3_BUILD = { x: -16, z: -13, r: 1.55 };
let landBuilt = false, pen2Built = false, hearthBuilt = false, shop2Built = false;
let kitchen2Built = false, millBuilt = false, flowerBuilt = false, dish2Built = false;
let fence3Built = false, shop3Built = false;
let fence3Trough = null;
// I20 2周目: 後半 4 つの 広げる物 の 見た目 (試し用にも 出す)
let kitchen2HangSign = null, kitchen2Bench = null, kitchen2Woodpile = 0;
let millStoneCount = 0, millChannel = null, millSackCount = 0;
let flowerArch = null, flowerStoneCount = 0, flowerTallCount = 0, flowerSign = null;
let dish2Awning = null, dish2Bush = null, dish2SteamPos = null, dish2SteamT = 1.0;
// 見た目 (I07 2周目): 広げる物の しかけと 装飾の 参照と 数 (試し用)
let groveArch = null, pen2Trough = null;
let shop2Board = null, shop2Barrel = null, shop2Pennant = null;
let hearthFlame = null, hearthEmberT = 0, hearthSteamT = 0;
let hearthFireK = 0; // I07 3周目: 焚き火が 炊事に 反応する 強さ (0..1へ ゆるやかに)
let landBushCount = 0, landMushroomCount = 0, hearthStoneCount = 0;
const HEARTH_FIRE = { x: 5.45, z: 6.15 }; // かまどのそばの焚き火 (世界座標)

// --- 森の奥の 装飾 (buildLand2 から 呼ぶ。function 宣言なので 何处でも 定義 できる) ---
// 森の入り口の 木門: 2本の 柱 + 2本の 横木 + 上の 葉 (道に 渡して 立つ)
function buildGroveArch(cx, cz, ry) {
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.09, 0.12, 1.75, 7);
  for (const s of [-0.8, 0.8]) {
    const post = new THREE.Mesh(postGeo, signPostMat);
    post.position.set(s, 0.87, 0);
    post.castShadow = true;
    g.add(post);
  }
  const bar = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.15, 0.17), doorMat);
  bar.position.y = 1.78; bar.castShadow = true;
  const bar2 = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.1, 0.13), doorMat);
  bar2.position.y = 1.5;
  g.add(bar, bar2);
  // 横木に のっかった 葉 (森が 門を 覆っている 見せ方)
  for (const [lx, ly, lr] of [[-0.55, 1.95, 0.22], [0.1, 2.02, 0.26], [0.62, 1.92, 0.2]]) {
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(lr, 7, 6), bushMat); // 共有の 緑斑 (I23 2周目)
    leaf.position.set(lx, ly, 0);
    leaf.scale.set(1.2, 0.8, 1);
    leaf.castShadow = true;
    g.add(leaf);
  }
  g.position.set(cx, 0, cz);
  g.rotation.y = ry;
  scene.add(g);
  groveArch = g;
  bounceAnims.push({ group: g, t: 0, rise: 0.8 });
}
// 低木の 茂み (2つの 球。新しい森の 周りに 置く)
function addBush(x, z, rng, countLand = true) {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: rng() < 0.5 ? 0x5fae52 : 0x6fbf5f, roughness: 1, flatShading: true });
  const s1 = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), mat);
  s1.position.y = 0.24; s1.scale.set(1.15, 0.8, 1); s1.castShadow = true;
  const s2 = new THREE.Mesh(new THREE.SphereGeometry(0.22, 7, 6), mat);
  s2.position.set(0.26, 0.18, 0.1); s2.castShadow = true;
  g.add(s1, s2);
  g.position.set(x, 0, z);
  g.rotation.y = rng() * Math.PI * 2;
  scene.add(g);
  if (countLand) landBushCount++;
  muraPropSpots.push({ x, z, r: 0.42, tint: TINT_TREE });
}
// きのこ (茎 + かさ + 白い ぶつ。森の 奥の しるし)
function addMushroom(x, z, rng, countLand = true) {
  const g = new THREE.Group();
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.16, 6),
    new THREE.MeshStandardMaterial({ color: 0xf2e3c1, roughness: 1 }));
  stem.position.y = 0.08;
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6),
    new THREE.MeshStandardMaterial({ color: 0xd95f43, roughness: 0.8 }));
  cap.position.y = 0.17; cap.scale.set(1, 0.62, 1); cap.castShadow = true;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.03, 5, 4),
    new THREE.MeshStandardMaterial({ color: 0xf8f3e3, roughness: 1 }));
  dot.position.set(0.05, 0.22, 0.05);
  g.add(stem, cap, dot);
  g.position.set(x, 0, z);
  g.scale.setScalar(0.8 + rng() * 0.5);
  scene.add(g);
  if (countLand) landMushroomCount++;
  muraPropSpots.push({ x, z, r: 0.2, tint: TINT_MOVE });
}

// 森の奥の土地: 右奥 ( land:2 の pad の周り) に 新しい木が 増える。
// 既存の木と 2.2 以上離し、pad の周り 3 は 空ける (シード固定で いつも 同じ形)。
function buildLand2() {
  if (landBuilt) return;
  landBuilt = true;
  const rng = mulberry32(810817);
  let placed = 0;
  for (let i = 0; i < 500 && placed < 10; i++) {
    const a = (-60 + rng() * 55) * Math.PI / 180;
    const rad = 22 + rng() * 10;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (Math.hypot(x - 19, z + 7) < 3) continue; // land:2 の pad
    let clear = true;
    for (const t of trees) { if (Math.hypot(t.x - x, t.z - z) < 2.2) { clear = false; break; } }
    if (!clear) continue;
    addTree(x, z, 0.9 + rng() * 0.45);
    placed++; 
  }
  // 森の入り口の 木門: 道に 渡して 立つ (pad の 周り 3 は 空ける 決まりなので
  // 道の 手前側で 入る 場所を 探す。シード固定で いつも 同じ場所)
  const archRy = Math.atan2(-0.9845, 0.1758); // 道の 向きに 垂直 (柱が 道を 渡る)
  for (const t of [0.45, 0.3, 0.6, 0.15]) {
    const ax = 12.6 + (18.2 - 12.6) * t, az = -6.0 + (-7.0 + 6.0) * t;
    if (muraTry(ax, az, 1.0, (x, z) => buildGroveArch(x, z, archRy), rng)) break;
  }
  const rng2 = mulberry32(515151);
  for (let i = 0; i < 90 && (landBushCount < 3 || landMushroomCount < 4); i++) {
    const a = rng2() * Math.PI * 2, rad = 2.6 + rng2() * 4.4;
    const x = 19 + Math.cos(a) * rad, z = -7 + Math.sin(a) * rad;
    if (landBushCount < 3 && rng2() < 0.45) {
      muraTry(x, z, 0.55, (px, pz) => addBush(px, pz, rng2), rng2);
    } else if (landMushroomCount < 4) {
      muraTry(x, z, 0.3, (px, pz) => addMushroom(px, pz, rng2), rng2);
    }
  }
  spawnDust(19, -7);
  dressPad('land:2');
}

// 2 つ目の柵: 柵 + 小屋 + 新しい動物 2 匹 + 門の外に 見ための台。
function buildPen2() {
  if (pen2Built) return;
  pen2Built = true;
  const g = fenceGroup(FENCE2.cx, FENCE2.cz, FENCE2.w, FENCE2.d);
  plantTufts(FENCE2_IN, 8);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  buildHutAt(HUT2.x, HUT2.z);
  buildStandMesh(STAND2.x, STAND2.z);
  // えさだる (柵の 中。干草が 盛って ある。動物の 世話が できる 見せ方)
  const trough = new THREE.Group();
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 0.44), plankMat);
  tb.position.y = 0.3; tb.castShadow = true; tb.receiveShadow = true;
  const hay = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.13, 0.32), strawMat);
  hay.position.y = 0.45;
  const legGeo = new THREE.BoxGeometry(0.08, 0.32, 0.08);
  for (const lx of [-0.48, 0.48]) for (const lz of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(legGeo, doorMat);
    leg.position.set(lx, 0.16, lz);
    trough.add(leg);
  }
  trough.add(tb, hay);
  trough.position.set(23.9, 0, 14.5);
  trough.rotation.y = 0.35;
  scene.add(trough);
  pen2Trough = trough;
  bounceAnims.push({ group: trough, t: 0, rise: 0.5 });
  for (let i = 0; i < CFG.animalsPerHut; i++) spawnAnimal(FENCE2_IN, 1);
  spawnDust(FENCE2.cx, FENCE2.cz);
  dressPad('pen:2');
}

// 3 つ目の柵 (第90回): 北の牧場。柵 + 小屋 + きりかはいろの動物 2 匹 + 門の外に 見ための台。
// 建つと 動物が 2 匹 増えるので 肉の 出方が 上がる。
function buildFence3() {
  if (fence3Built) return;
  fence3Built = true;
  const g = fenceGroup(FENCE3.cx, FENCE3.cz, FENCE3.w, FENCE3.d);
  plantTufts(FENCE3_IN, 8);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  buildHutAt(HUT3.x, HUT3.z);
  buildStandMesh(STAND3.x, STAND3.z);
  // えさだる (柵の 中。干草が 盛って ある)
  const trough = new THREE.Group();
  const tb = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.24, 0.44), plankMat);
  tb.position.y = 0.3; tb.castShadow = true; tb.receiveShadow = true;
  const hay = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.13, 0.32), strawMat);
  hay.position.y = 0.45;
  const legGeo = new THREE.BoxGeometry(0.08, 0.32, 0.08);
  for (const lx of [-0.48, 0.48]) for (const lz of [-0.15, 0.15]) {
    const leg = new THREE.Mesh(legGeo, doorMat);
    leg.position.set(lx, 0.16, lz);
    trough.add(leg);
  }
  trough.add(tb, hay);
  trough.position.set(-6.1, 0, 24.6);
  trough.rotation.y = -0.35;
  scene.add(trough);
  fence3Trough = trough;
  bounceAnims.push({ group: trough, t: 0, rise: 0.5 });
  for (let i = 0; i < CFG.animalsPerHut; i++) spawnAnimal(FENCE3_IN, 2);
  spawnDust(FENCE3.cx, FENCE3.cz);
  dressPad('fence:3');
}

// 大きなかまど: 石の囲炉裏と 大きななべ。建つと 加工が 速くなる。
function buildHearth() {
  if (hearthBuilt) return;
  hearthBuilt = true;
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.1, 0.7, 12), stoneMat);
  base.position.y = 0.35; base.castShadow = true; base.receiveShadow = true;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.48, 0.48, 12),
    new THREE.MeshStandardMaterial({ color: 0x4a4a52, roughness: 0.5, metalness: 0.3 }));
  pot.position.y = 0.92; pot.castShadow = true;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.52, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0x5a5a62, roughness: 0.5, metalness: 0.3 }));
  lid.position.y = 1.16; lid.scale.set(1, 0.45, 1); lid.castShadow = true;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), doorMat);
  knob.position.y = 1.4;
  // かまどのそばに 焚き木
  const logGeo = new THREE.BoxGeometry(0.55, 0.14, 0.14);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(logGeo, pileLogMat);
    m.position.set(1.0, 0.09 + (i % 2) * 0.13, 0.5 - i * 0.2);
    m.rotation.y = 0.4 + i * 0.5;
    m.castShadow = true;
    g.add(m);
  }
  g.add(base, pot, lid, knob);
  // だいの 周りの 石 (7コの 小さな石。本物の かまど の ように)
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + 0.4;
    const st = new THREE.Mesh(new THREE.SphereGeometry(0.17, 7, 5), stoneMat);
    st.position.set(Math.cos(a) * 1.32, 0.09, Math.sin(a) * 1.32);
    st.scale.set(1.15, 0.62, 0.95);
    st.rotation.y = a * 1.7;
    st.castShadow = true;
    g.add(st);
    hearthStoneCount++;
  }
  // そばの 焚き火 (焚き木 + 炎2段)。炎は のどかに 揺れ、火の粉が 昇る
  const fire = new THREE.Group();
  const flogGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.5, 5);
  for (let i = 0; i < 3; i++) {
    const fl = new THREE.Mesh(flogGeo, pileLogMat);
    const a = (i / 3) * Math.PI * 2;
    fl.position.set(Math.cos(a) * 0.13, 0.1, Math.sin(a) * 0.13);
    fl.rotation.z = Math.PI / 2 - 0.55;
    fl.rotation.y = -a;
    fl.castShadow = true;
    fire.add(fl);
  }
  g.add(fire);
  const flame = new THREE.Group();
  const flameO = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 6),
    new THREE.MeshStandardMaterial({ color: 0xff7a2d, emissive: 0xff5a1d, emissiveIntensity: 0.85, roughness: 0.6 }));
  flameO.position.y = 0.42;
  const flameI = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.3, 6),
    new THREE.MeshStandardMaterial({ color: 0xffd76e, emissive: 0xffb03f, emissiveIntensity: 1, roughness: 0.6 }));
  flameI.position.y = 0.36;
  flame.add(flameO, flameI);
  flame.position.set(0.95, 0, -1.35);
  g.add(flame);
  hearthFlame = flame;
  g.position.set(HEARTH_BUILD.x, 0, HEARTH_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(HEARTH_BUILD.x, HEARTH_BUILD.z);
  dressPad('hearth');
}

// 店の 2 つ目の棚: 小さい 2 つ目の店。建つと 客が 早く 来て 列が 長くなる。
// 黒板の 絵 (お皿と 湯気。字は 書かない — ART: 絵だけ)
const texShopBoard = makeTex(128, 909, (g, s) => {
  g.fillStyle = '#33443a';
  g.fillRect(0, 0, s, s);
  g.strokeStyle = '#f5f2ec';
  g.lineWidth = 5;
  g.beginPath(); g.arc(s / 2, s * 0.62, s * 0.22, 0, Math.PI * 2); g.stroke();
  g.beginPath(); g.arc(s / 2, s * 0.62, s * 0.12, 0, Math.PI * 2); g.stroke();
  g.lineWidth = 4;
  for (const dx of [-14, 0, 14]) {
    g.beginPath();
    g.moveTo(s / 2 + dx, s * 0.36);
    g.quadraticCurveTo(s / 2 + dx + 6, s * 0.28, s / 2 + dx, s * 0.2);
    g.stroke();
  }
});
const shopBoardMat = new THREE.MeshStandardMaterial({ map: texShopBoard, roughness: 0.9 });
function buildShop2() {
  if (shop2Built) return;
  shop2Built = true;
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.3, 1.8), wallMat);
  wall.position.y = 0.65; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.75, 0.95, 4), roofShopMat);
  roof.position.y = 1.78; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.9, 0.08), doorMat);
  door.position.set(0, 0.45, 0.92);
  g.add(wall, roof, door);
  // よこ幕 (しま模样。布の模様)
  const awnMats = [awningRedMat, awningCreamMat];
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.8), awnMats[i % 2]);
    s.position.set((i - 1) * 0.6, 1.35, 1.2);
    s.rotation.x = 0.3;
    s.castShadow = true;
    g.add(s);
  }
  // 小さい 黒板 (A型。戸の そばに 立てる)
  const board = new THREE.Group();
  const boardFace = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.05), shopBoardMat);
  boardFace.position.set(0, 0.42, 0.09);
  boardFace.rotation.x = 0.24;
  boardFace.castShadow = true;
  const boardBack = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.62, 0.05), plankMat);
  boardBack.position.set(0, 0.42, -0.09);
  boardBack.rotation.x = -0.24;
  boardBack.castShadow = true;
  board.add(boardFace, boardBack);
  board.position.set(0.85, 0, 1.05);
  board.rotation.y = -0.3;
  g.add(board);
  shop2Board = board;
  // たる (戸の そば。金の 輪2本)
  const barrel = new THREE.Group();
  const bbody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.55, 10), plankMat);
  bbody.position.y = 0.28; bbody.castShadow = true;
  const hoopMat = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 });
  for (const hy of [0.14, 0.42]) {
    const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.245, 0.245, 0.05, 10), hoopMat);
    hoop.position.y = hy;
    barrel.add(hoop);
  }
  barrel.add(bbody);
  barrel.position.set(-1.0, 0, 0.7);
  g.add(barrel);
  shop2Barrel = barrel;
  // 屋根の 上の 小旗 (峰に 立つ)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.55, 5), trunkMat);
  pole.position.set(0, 2.45, 0);
  const penn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.26, 3),
    new THREE.MeshStandardMaterial({ color: 0xf4c445, roughness: 0.8 }));
  penn.rotation.z = -Math.PI / 2;
  penn.position.set(0.14, 2.62, 0);
  g.add(pole, penn);
  shop2Pennant = penn;
  g.position.set(SHOP2_BUILD.x, 0, SHOP2_BUILD.z);
  // 村の中心のほうを向く
  g.rotation.y = Math.atan2(-SHOP2_BUILD.x, -SHOP2_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(SHOP2_BUILD.x, SHOP2_BUILD.z);
  dressPad('shop2');
}

// 大きな店 (第90回・3 つ目の店): 店より 一回り大きい 建物。
// 建つと 客の列が 2 人 延びて、値段が 1 円 上がる (広げるほど 値段が上がる)。
function buildShop3() {
  if (shop3Built) return;
  shop3Built = true;
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.8, 2.4), wallMat);
  wall.position.y = 0.9; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.55, 1.35, 4), roofShopMat);
  roof.position.y = 2.45; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.2, 0.08), doorMat);
  door.position.set(0, 0.6, 1.22);
  g.add(wall, roof, door);
  // 窓 2 つ (青い硝子)
  const winMat = new THREE.MeshStandardMaterial({ color: 0x9ecbff, roughness: 0.4 });
  for (const wx of [-0.95, 0.95]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.08), winMat);
    win.position.set(wx, 1.05, 1.22);
    g.add(win);
  }
  // よこ幕 2 段 (しま模样。大きい店なので 2 列)
  const awnMats = [awningRedMat, awningCreamMat];
  for (let row = 0; row < 2; row++) {
    for (let i = 0; i < 5; i++) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.9), awnMats[(i + row) % 2]);
      s.position.set((i - 2) * 0.58, 1.72 - row * 0.42, 1.55 + row * 0.18);
      s.rotation.x = 0.3;
      s.castShadow = true;
      g.add(s);
    }
  }
  // 屋根の 上の 大的な 小旗 (峰に 立つ)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.75, 5), trunkMat);
  pole.position.set(0, 3.35, 0);
  const penn = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 3),
    new THREE.MeshStandardMaterial({ color: 0xf4c445, roughness: 0.8 }));
  penn.rotation.z = -Math.PI / 2;
  penn.position.set(0.18, 3.56, 0);
  g.add(pole, penn);
  // 戸の 上に 吊るした 大きい 看板 (shop:3 の絵。ゆらゆら)
  const hang = new THREE.Group();
  hang.position.set(0, 1.95, 1.3);
  const ropeMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  const ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.24, 4);
  for (const rx of [-0.2, 0.2]) {
    const rope = new THREE.Mesh(ropeGeo, ropeMat);
    rope.position.set(rx, -0.12, 0);
    hang.add(rope);
  }
  const hangBoard = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.44, 0.05),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('shop:3'), roughness: 1 })
      : signPostMat));
  hangBoard.position.set(0, -0.44, 0);
  hangBoard.castShadow = true;
  hang.add(hangBoard);
  g.add(hang);
  // うしろがわに たる と 木だん (道も 店 の spot も 塞がない)
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.22, 0.6, 9), trunkMat);
  barrel.position.set(-1.4, 0.3, -1.0); barrel.castShadow = true;
  const barrel2 = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.17, 0.46, 9), trunkMat);
  barrel2.position.set(-1.72, 0.23, -0.6); barrel2.castShadow = true;
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), plankMat);
  crate.position.set(-0.9, 0.23, -1.35); crate.rotation.y = 0.4; crate.castShadow = true;
  g.add(barrel, barrel2, crate);
  // 立て札 (shop:3 の絵)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.25, 6), trunkMat);
  post.position.set(1.85, 0.62, 0.7); post.castShadow = true;
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.58, 0.06),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('shop:3'), roughness: 1 })
      : signPostMat));
  board.position.set(1.85, 1.25, 0.7);
  board.rotation.y = -0.4;
  board.castShadow = true;
  g.add(post, board);
  g.position.set(SHOP3_BUILD.x, 0, SHOP3_BUILD.z);
  // 村の中心のほうを向く
  g.rotation.y = Math.atan2(-SHOP3_BUILD.x, -SHOP3_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(SHOP3_BUILD.x, SHOP3_BUILD.z);
  dressPad('shop:3');
}

// 2 つ目の加工場: 小さい 加工場の 建物。建つと 加工が さらに速くなる。
const KITCHEN2_BUILD = { x: -13.3, z: 7.2, r: 1.35 };
function buildKitchen2() {
  if (kitchen2Built) return;
  kitchen2Built = true;
  const g = new THREE.Group();
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.25, 1.6), wallMat);
  wall.position.y = 0.62; wall.castShadow = true; wall.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.7, 0.95, 4), roofKitchenMat);
  roof.position.y = 1.72; roof.rotation.y = Math.PI / 4; roof.castShadow = true;
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.85, 0.08), doorMat);
  door.position.set(0, 0.42, 0.82);
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.8, 0.3), brickMat);
  chim.position.set(0.55, 1.85, -0.35); chim.castShadow = true;
  g.add(wall, roof, door, chim);
  // I20 2周目: 戸の 上に 吊るした 小さい 看板 (ゆらゆら。絵だけ。店のものと 同じ見せ方)
  kitchen2HangSign = new THREE.Group();
  kitchen2HangSign.position.set(0, 1.28, 0.88);
  const k2ropeGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.2, 4);
  const k2ropeMat = new THREE.MeshStandardMaterial({ color: 0x5c3d22, roughness: 1 });
  for (const rx of [-0.15, 0.15]) {
    const rope = new THREE.Mesh(k2ropeGeo, k2ropeMat);
    rope.position.set(rx, -0.1, 0);
    kitchen2HangSign.add(rope);
  }
  const k2board = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.32, 0.05),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('kitchen:2'), roughness: 1 })
      : signPostMat));
  k2board.position.set(0, -0.36, 0);
  k2board.castShadow = true;
  kitchen2HangSign.add(k2board);
  g.add(kitchen2HangSign);
  // I20 2周目: そとの 小さい 作業台と なべ (銀の ふた付き。2 つ目の 加工場の しるし)
  const bench = new THREE.Group();
  const btop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.52), plankMat);
  btop.position.y = 0.52; btop.castShadow = true; btop.receiveShadow = true;
  const blegGeo = new THREE.BoxGeometry(0.09, 0.52, 0.09);
  const b1 = new THREE.Mesh(blegGeo, trunkMat); b1.position.set(-0.38, 0.26, 0); b1.castShadow = true;
  const b2 = new THREE.Mesh(blegGeo, trunkMat); b2.position.set(0.38, 0.26, 0); b2.castShadow = true;
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.15, 0.18, 10),
    new THREE.MeshStandardMaterial({ color: 0x3a3a40, roughness: 0.6 }));
  pot.position.y = 0.65; pot.castShadow = true;
  const lid = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6),
    new THREE.MeshStandardMaterial({ color: 0xc9ccd1, roughness: 0.4 }));
  lid.position.y = 0.74; lid.scale.y = 0.45;
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 5), trunkMat);
  knob.position.y = 0.81;
  bench.add(btop, b1, b2, pot, lid, knob);
  bench.position.set(-1.5, 0, 0.3);
  g.add(bench);
  kitchen2Bench = bench;
  // I20 2周目: 焚き木 (たば 2+1。煙突のそば)
  const logGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.72, 7);
  const wl1 = new THREE.Mesh(logGeo, trunkMat); wl1.rotation.z = Math.PI / 2; wl1.position.set(1.32, 0.09, -0.5); wl1.castShadow = true;
  const wl2 = new THREE.Mesh(logGeo, trunkMat); wl2.rotation.z = Math.PI / 2; wl2.position.set(1.32, 0.09, -0.28); wl2.castShadow = true;
  const wl3 = new THREE.Mesh(logGeo, trunkMat); wl3.rotation.z = Math.PI / 2; wl3.position.set(1.32, 0.25, -0.39); wl3.castShadow = true;
  g.add(wl1, wl2, wl3);
  kitchen2Woodpile = 3;
  g.position.set(KITCHEN2_BUILD.x, 0, KITCHEN2_BUILD.z);
  // ドアを pad の点 (主人公が払う場所) の方向に向ける
  g.rotation.y = Math.atan2(-14 - KITCHEN2_BUILD.x, 9 - KITCHEN2_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(KITCHEN2_BUILD.x, KITCHEN2_BUILD.z);
  // 煙の出口 (煙突の先のおおよそのworld座標)
  const ang2 = g.rotation.y;
  kitchen2Smoke = {
    x: KITCHEN2_BUILD.x + 0.55 * Math.cos(ang2) - 0.35 * Math.sin(ang2),
    y: 2.45,
    z: KITCHEN2_BUILD.z - 0.55 * Math.sin(ang2) - 0.35 * Math.cos(ang2),
  };
  dressPad('kitchen:2');
}

// 水車: 支柱と 回す車 (spoke 3 本 = 6 本腕・ paddles 6 枚)。建つと 木が生え直し
// が速くなる (木材が 取りやすい)。車は animT で のどかに 回り続ける。
const MILL_BUILD = { x: 5.8, z: -12.6, r: 1.15 };
let millWheel = null;
let millSplash = null; // I28 3周目: 車の 下端 (水はねの 場所。建った時に 計算)
function buildMill() {
  if (millBuilt) return;
  millBuilt = true;
  const g = new THREE.Group();
  const postMat = trunkMat;
  const postGeo = new THREE.BoxGeometry(0.16, 1.6, 0.16);
  const p1 = new THREE.Mesh(postGeo, postMat); p1.position.set(-0.62, 0.8, 0); p1.castShadow = true;
  const p2 = new THREE.Mesh(postGeo, postMat); p2.position.set(0.62, 0.8, 0); p2.castShadow = true;
  const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.5, 8), postMat);
  axle.rotation.z = Math.PI / 2; axle.position.set(0, 1.2, 0.21); axle.castShadow = true;
  // 車 (面の向きは +z。回転は z 軸の周り)
  const wheel = new THREE.Group();
  const rimMat = millRimMat;
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 24), rimMat);
  rim.castShadow = true;
  wheel.add(rim);
  const spokeGeo = new THREE.BoxGeometry(0.08, 1.9, 0.08);
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(spokeGeo, rimMat);
    s.rotation.z = i * Math.PI / 3;
    s.castShadow = true;
    wheel.add(s);
  }
  const paddleGeo = new THREE.BoxGeometry(0.34, 0.1, 0.3);
  const paddleMat = millPaddleMat;
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3 + Math.PI / 6;
    const m = new THREE.Mesh(paddleGeo, paddleMat);
    m.position.set(Math.cos(a) * 0.95, Math.sin(a) * 0.95, 0);
    m.rotation.z = a;
    m.castShadow = true;
    wheel.add(m);
  }
  wheel.position.set(0, 1.2, 0.42);
  g.add(p1, p2, axle, wheel);
  millWheel = wheel;
  // 水たまり (車の下。 flatな 青い円)
  const pond = new THREE.Mesh(new THREE.CircleGeometry(1.0, 20), pondMat);
  pond.rotation.x = -Math.PI / 2;
  pond.position.set(0, 0.035, 0.42);
  g.add(pond);
  // I20 2周目: 水たまりの 石のふち (7 コ。シード固定で いつも 同じ 形)
  millStoneCount = 0;
  const stoneGeo = new THREE.SphereGeometry(0.13, 7, 5);
  const stoneRng = mulberry32(4177);
  for (let i = 0; i < 7; i++) {
    const a = i * Math.PI * 2 / 7 + 0.4;
    const st = new THREE.Mesh(stoneGeo, stoneMat);
    st.position.set(Math.cos(a) * 1.08, 0.06, 0.42 + Math.sin(a) * 1.08);
    st.scale.set(1 + stoneRng() * 0.5, 0.6, 1 + stoneRng() * 0.5);
    st.rotation.y = stoneRng() * 3;
    st.castShadow = true;
    g.add(st);
    millStoneCount++;
  }
  // I20 2周目: 水みち (北から 水たまりへ 流れる。車の下を 通る)
  const chan = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 1.6), pondMat);
  chan.rotation.x = -Math.PI / 2;
  chan.position.set(0, 0.032, -1.35);
  g.add(chan);
  millChannel = chan;
  for (const sx of [-0.26, 0.26]) {
    const cs = new THREE.Mesh(stoneGeo, stoneMat);
    cs.position.set(sx, 0.05, -1.5);
    cs.scale.set(1.2, 0.55, 1.2);
    g.add(cs);
    millStoneCount++;
  }
  // I20 2周目: 粉の 袋 2 杯 (車の うしろがわ。木でんんの そば)
  // 粉の袋の material は 共有の sackMat (布の 模様。I23 2周目)
  millSackCount = 0;
  for (const [sx, sz, ss] of [[1.05, -0.55, 1], [1.35, -0.2, 0.85]]) {
    const sack = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 7), sackMat);
    sack.position.set(sx, 0.17 * ss, sz);
    sack.scale.set(ss, 0.75 * ss, ss);
    sack.castShadow = true;
    const knot = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), sackMat);
    knot.position.set(sx, 0.36 * ss, sz);
    g.add(sack, knot);
    millSackCount++;
  }
  g.position.set(MILL_BUILD.x, 0, MILL_BUILD.z);
  // 村の中心のほうを向く (車の面が 村から 正面に 見える)
  g.rotation.y = Math.atan2(-MILL_BUILD.x, -MILL_BUILD.z);
  // I28 3周目: 車の 下端の 世界位置 (水はねは ここから はねる)
  const mth = g.rotation.y;
  millSplash = { x: MILL_BUILD.x + Math.sin(mth) * 0.42, z: MILL_BUILD.z + Math.cos(mth) * 0.42 };
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(MILL_BUILD.x, MILL_BUILD.z);
  dressPad('mill');
}

// ================= 風車 (村の目印。はじめから あり・羽根は のどかに 回る) =================
const WINDMILL = { x: 10.5, z: -10.5, r: 0.85 }; // (押し出し円)
let windmillBlades = null;
let windmillFlag = null; // I28 3周目: 頂上的 風見旗 (風に 翻る)
let windmillFlagYaw = 0;
{
  const g = new THREE.Group();
  const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.82, 3.0, 10), wallMat);
  tower.position.y = 1.5; tower.castShadow = true; tower.receiveShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.82, 0.9, 10), roofHouseMat);
  roof.position.y = 3.42; roof.castShadow = true;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.42, 8), trunkMat);
  hub.rotation.x = Math.PI / 2; hub.position.set(0, 2.8, 0.62);
  // 羽根 4 枚 (cross に 並べ、z 軸の周りで 回る)
  const blades = new THREE.Group();
  const sailGeo = new THREE.BoxGeometry(0.24, 1.5, 0.05);
  // I32 3周目: 長軸 (y) の 回りに ひねりを 幾何に 焼き付ける (デュアル・ヘドラル)。
  // 羽根の 面が カメラに 横から 見えると 4枚が 1本の 細い 線に つぶれて、
  // 塔に 差した 棒の ように 読めて いた (later.png の 風車)。ひねりで どの
  // 角度からでも 十字の 羽根として 読める。影と 回転 (updateAmbient) は そのまま。
  sailGeo.rotateY(0.38);
  for (let i = 0; i < 4; i++) { // sailMat は 共有 (布の 模様付き。I23 2周目)
    const a = i * Math.PI / 2;
    const sail = new THREE.Mesh(sailGeo, sailMat);
    sail.position.set(-Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0);
    sail.rotation.z = a;
    sail.castShadow = true;
    blades.add(sail);
  }
  blades.position.set(0, 2.8, 0.8);
  g.add(tower, roof, hub, blades);
  g.position.set(WINDMILL.x, 0, WINDMILL.z);
  // 村の中心のほうを向く (羽根の面が 村から 正面に 見える)
  g.rotation.y = Math.atan2(-WINDMILL.x, -WINDMILL.z);
  scene.add(g);
  windmillBlades = blades;
  // I28 3周目: 頂上に 小さな 風見旗 (風に 翻る。羽根・雲・煙と 同じ 風)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.55, 5), trunkMat);
  pole.position.set(0, 4.05, 0);
  const flagGeo = new THREE.PlaneGeometry(0.42, 0.2);
  const flagMat = new THREE.MeshLambertMaterial({ color: 0xe4573d, side: THREE.DoubleSide });
  const flagPivot = new THREE.Group();
  flagPivot.position.set(0.02, 4.22, 0);
  const flag = new THREE.Mesh(flagGeo, flagMat);
  flag.position.x = 0.21; // 柄の 側を 軸に (回転の 中心)
  flagPivot.add(flag);
  g.add(pole, flagPivot);
  windmillFlag = flagPivot;
  // 風は +x 方向。旗は 常に 下風を 向くように 组み直す (翻りは updateAmbient)
  windmillFlagYaw = -g.rotation.y;
}

// 花畑の道: 広場の北から 森の方向へ ぬける 花の並ぶ道。建つと 客が さらに
// 早く来て 列が 長くなる (shop2 と 合わせて)。
const FLOWER_PATH = { x0: -1.9, x1: 1.9, z0: 8.8, z1: 13.8 };
function buildFlowerPath() {
  if (flowerBuilt) return;
  flowerBuilt = true;
  // 土の道 (road と 同じ 高さ。 polygonOffset で 草より 上に)
  const tex = dirtTex.clone();
  tex.needsUpdate = true;
  const path = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 5.0),
    new THREE.MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.028, 11.3);
  path.receiveShadow = true;
  scene.add(path);
  // 花は InstancedMesh 2 つ (茎 + 頭。頭は instance ごとに色)。道の 両わきに 2 列。
  const rng = mulberry32(512512);
  const n = 32;
  const stemGeo = new THREE.CylinderGeometry(0.02, 0.02, 0.26, 5);
  const headGeo = new THREE.SphereGeometry(0.075, 8, 6);
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x4f9f45, roughness: 1 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });
  const stems = new THREE.InstancedMesh(stemGeo, stemMat, n);
  const heads = new THREE.InstancedMesh(headGeo, headMat, n);
  stems.frustumCulled = false;
  heads.frustumCulled = false;
  heads.castShadow = true;
  const fm = new THREE.Matrix4();
  const fc = new THREE.Color();
  const flowerColors = [0xff8fb0, 0xffd76e, 0x9ecbff, 0xffffff, 0xffb35c];
  for (let i = 0; i < n; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * (1.15 + rng() * 0.45);
    const z = 8.9 + (i / n) * 4.7 + rng() * 0.25;
    fm.makeTranslation(x, 0.13, z); stems.setMatrixAt(i, fm);
    fm.makeTranslation(x, 0.3, z); heads.setMatrixAt(i, fm);
    heads.setColorAt(i, fc.setHex(flowerColors[(rng() * flowerColors.length) | 0]));
  }
  stems.instanceMatrix.needsUpdate = true;
  heads.instanceMatrix.needsUpdate = true;
  if (heads.instanceColor) heads.instanceColor.needsUpdate = true;
  scene.add(stems, heads);
  // I20 2周目: 外側の いちばん 背の 高い 花の列 (既存の列の さらに外。IM 2 つ)
  {
    const rng2 = mulberry32(512513);
    const n2 = 14;
    const stem2 = new THREE.CylinderGeometry(0.024, 0.024, 0.44, 5);
    const head2 = new THREE.SphereGeometry(0.09, 8, 6);
    const stems2 = new THREE.InstancedMesh(stem2, stemMat, n2);
    const heads2 = new THREE.InstancedMesh(head2, headMat, n2);
    stems2.frustumCulled = false;
    heads2.frustumCulled = false;
    heads2.castShadow = true;
    const fm2 = new THREE.Matrix4();
    for (let i = 0; i < n2; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const x = side * (1.8 + rng2() * 0.4);
      const z = 9.0 + (i / n2) * 4.5 + rng2() * 0.3;
      fm2.makeTranslation(x, 0.22, z); stems2.setMatrixAt(i, fm2);
      fm2.makeTranslation(x, 0.48, z); heads2.setMatrixAt(i, fm2);
      heads2.setColorAt(i, fc.setHex(flowerColors[(rng2() * flowerColors.length) | 0]));
    }
    stems2.instanceMatrix.needsUpdate = true;
    heads2.instanceMatrix.needsUpdate = true;
    if (heads2.instanceColor) heads2.instanceColor.needsUpdate = true;
    scene.add(stems2, heads2);
    flowerTallCount = n2;
  }
  // I20 2周目: 入口の 木門 (柱 2 + 横木 + 花 3 こ。道くぐりの しるし)
  const arch = new THREE.Group();
  const apGeo = new THREE.BoxGeometry(0.13, 1.55, 0.13);
  const ap1 = new THREE.Mesh(apGeo, trunkMat); ap1.position.set(-1.35, 0.78, 0); ap1.castShadow = true;
  const ap2 = new THREE.Mesh(apGeo, trunkMat); ap2.position.set(1.35, 0.78, 0); ap2.castShadow = true;
  const beam = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.15, 0.17), trunkMat);
  beam.position.set(0, 1.6, 0); beam.castShadow = true;
  arch.add(ap1, ap2, beam);
  const archCols = [0xff8fb0, 0xffd76e, 0x9ecbff];
  for (let i = 0; i < 3; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 7, 6),
      new THREE.MeshStandardMaterial({ color: archCols[i], roughness: 0.8 }));
    f.position.set((i - 1) * 0.62, 1.7, 0);
    arch.add(f);
  }
  arch.position.set(0, 0, 8.7);
  scene.add(arch);
  flowerArch = arch;
  // I20 2周目: 道の 上を 通る 飛び石 3 枚
  flowerStoneCount = 0;
  const stepGeo = new THREE.CylinderGeometry(0.24, 0.26, 0.06, 9);
  for (const [sx, sz] of [[0.18, 9.9], [-0.14, 11.2], [0.12, 12.6]]) {
    const st = new THREE.Mesh(stepGeo, stoneMat);
    st.position.set(sx, 0.05, sz);
    st.rotation.y = sx * 4;
    st.receiveShadow = true;
    scene.add(st);
    flowerStoneCount++;
  }
  // I20 2周目: 入口の 小さい 立て札 (花の絵だけ)
  flowerSign = new THREE.Group();
  const spost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.95, 0.09), trunkMat);
  spost.position.y = 0.48; spost.castShadow = true;
  const sboard = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.05),
    [0, 1, 2, 3, 4, 5].map(i => i === 4
      ? new THREE.MeshStandardMaterial({ map: makeSignTexture('flower'), roughness: 1 })
      : signPostMat));
  sboard.position.set(0, 0.98, 0);
  sboard.rotation.y = 0.35;
  sboard.castShadow = true;
  flowerSign.add(spost, sboard);
  flowerSign.position.set(-1.75, 0, 9.05);
  scene.add(flowerSign);
  plantTufts(FLOWER_PATH, 5);
  spawnDust(0, 11.3);
  dressPad('flower');
}

// 新しい料理: まるい 台に のった ベリータルト (白い皿 + ピンクの生地 + 3 つの 実)。
// 建つと 料理の 値段が 上がる。
const DISH2_BUILD = { x: -5.3, z: 11.7, r: 0.8 };
function buildDish2() {
  if (dish2Built) return;
  dish2Built = true;
  const g = new THREE.Group();
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.09, 14), plankMat);
  top.position.y = 0.62; top.castShadow = true; top.receiveShadow = true;
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.62, 8), trunkMat);
  leg.position.y = 0.31; leg.castShadow = true;
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.3, 0.05, 14),
    new THREE.MeshStandardMaterial({ color: COLORS.plate, roughness: 0.6 }));
  plate.position.y = 0.69;
  const tart = new THREE.Mesh(new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: 0xff8fb0, roughness: 0.8 }));
  tart.position.y = 0.71; tart.scale.y = 0.6; tart.castShadow = true;
  const berryGeo = new THREE.SphereGeometry(0.05, 8, 6);
  const berryCols = [0xffd76e, 0x9ecbff, 0xffffff];
  g.add(top, leg, plate, tart);
  for (let i = 0; i < 3; i++) {
    const b = new THREE.Mesh(berryGeo, new THREE.MeshStandardMaterial({ color: berryCols[i], roughness: 0.5 }));
    const a = i * Math.PI * 2 / 3 + 0.5;
    b.position.set(Math.cos(a) * 0.12, 0.85, Math.sin(a) * 0.12);
    g.add(b);
  }
  // I20 2周目: しま模样の よこ幕 (4 本の柱 + 3 枚の幕。店の よこ幕の 小さい版)
  const awn = new THREE.Group();
  const apostGeo = new THREE.BoxGeometry(0.07, 1.55, 0.07);
  for (const [px, pz] of [[-0.68, -0.55], [0.68, -0.55], [-0.68, 0.55], [0.68, 0.55]]) {
    const p = new THREE.Mesh(apostGeo, trunkMat);
    p.position.set(px, 0.78, pz); p.castShadow = true;
    awn.add(p);
  }
  const awnMats2 = [awningBlueMat, awningCreamMat]; // I23 2周目: 青い よこ幕 (色違い)
  for (let i = 0; i < 3; i++) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.06, 1.3), awnMats2[i % 2]);
    s.position.set((i - 1) * 0.6, 1.58, 0);
    s.castShadow = true;
    awn.add(s);
  }
  g.add(awn);
  dish2Awning = awn;
  // I20 2周目: うしろの 実の 茂み (緑の 玉 2 + 実 3。タルトの 実の 出どころ)
  const bush = new THREE.Group();
  const bA = new THREE.Mesh(new THREE.SphereGeometry(0.3, 9, 7), bushMat); // I23 2周目: 共有の 緑斑 material
  bA.position.set(0, 0.24, 0); bA.scale.y = 0.8; bA.castShadow = true;
  const bB = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6), bushMat);
  bB.position.set(0.3, 0.18, 0.1); bB.scale.y = 0.8; bB.castShadow = true;
  bush.add(bA, bB);
  for (let i = 0; i < 3; i++) {
    const bb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 5),
      new THREE.MeshStandardMaterial({ color: berryCols[i], roughness: 0.5 }));
    bb.position.set(-0.12 + i * 0.14, 0.34 + (i % 2) * 0.06, 0.16);
    bush.add(bb);
  }
  bush.position.set(0.72, 0, -0.6);
  g.add(bush);
  dish2Bush = bush;
  // 湯気の 場所 (タルトの 上。建った後 updateAmbient で のどかに 立つ)
  dish2SteamPos = { x: DISH2_BUILD.x, y: 1.0, z: DISH2_BUILD.z };
  g.position.set(DISH2_BUILD.x, 0, DISH2_BUILD.z);
  scene.add(g);
  bounceAnims.push({ group: g, t: 0, rise: 1.3 });
  spawnDust(DISH2_BUILD.x, DISH2_BUILD.z);
  dressPad('dish:2');
}

// 広げる物の効果 (state の数に反映)
function cookIntervalNow() { return hearthBuilt ? (kitchen2Built ? 1.5 : 2) : CFG.cookInterval; } // かまど+2つ目加工場で 速い
function customerIntervalNow() { return shop2Built ? (flowerBuilt ? 1.8 : 2.5) : CFG.customerInterval; } // 店の棚+花畑の道で 客が増える
function queueCapNow() { return (shop2Built ? (flowerBuilt ? 9 : 7) : CFG.queueCap) + (shop3Built ? 2 : 0); } // 大きな店: 列が 2 人 延びる
function regrowNow() { return millBuilt ? 13 : CFG.treeRegrow; } // 水車: 木が生え直しが速くなる
// 広げる物の 数 (値段の 上がり方に 使う。第90回)
function expandDoneCount() {
  let n = 0;
  for (const s of spots) if (s.kind === 'pad' && s.group === 'expand' && s.done) n++;
  return n;
}
// 値段: 新しい料理 (+2) と 大きな店 (+1) と 広げるほど 上がる (3 個ごとに +1。第90回)
function dishPriceNow() { return CFG.dishPrice + (dish2Built ? 2 : 0) + (shop3Built ? 1 : 0) + Math.floor(expandDoneCount() / 3); }

// ================= 広がる村 (I22) =================
// 広げるたびに 道・灯・旗・花・畑 が増えて、最初の空き地が 村らしくなる。
// 地面には 土の道・草の色むら・切り株・石を 置いて、格子に並べただけにしない。
// 描画は 全部 InstancedMesh (色むら 1・道 1・石 1・切り株 2・灯 2・旗 2・花 2・畑 1)。

// --- ここに 置いても 大丈夫か (建物・印・道・広場・置いた 装飾と 木) ---
const MURA_CIRCLES = [
  [HOUSE.x, HOUSE.z, 2.6], [DEPOT.x, DEPOT.z, 2.1],
  [KITCHEN_BUILD.x, KITCHEN_BUILD.z, 2.5], [-8, 4.5, 2.0], [KITCHEN_COUNTER.x, KITCHEN_COUNTER.z, 1.2],
  [SHOP_BUILD.x, SHOP_BUILD.z, 2.3], [-8.5, -2.5, 2.0], [SHOP_COUNTER.x, SHOP_COUNTER.z, 1.3],
  [HUT.x, HUT.z, 1.8], [12.5, 3.2, 4.3], [PEN.x, PEN.z, 1.1],
  [HUT2.x, HUT2.z, 1.8], [25, 14, 4.3], [STAND2.x, STAND2.z, 0.9],
  [KITCHEN2_BUILD.x, KITCHEN2_BUILD.z, 2.0], [MILL_BUILD.x, MILL_BUILD.z, 2.0],
  [HEARTH_BUILD.x, HEARTH_BUILD.z, 1.6], [SHOP2_BUILD.x, SHOP2_BUILD.z, 2.2],
  [DISH2_BUILD.x, DISH2_BUILD.z, 1.2],
  // 第90回: 3 つ目の柵 (北の牧場) と 大きな店
  [-5, 24, 4.3], [HUT3.x, HUT3.z, 1.8], [STAND3.x, STAND3.z, 0.9],
  [-16, -13, 1.9], [SHOP3_BUILD.x, SHOP3_BUILD.z, 2.2],
  [-11.5, -0.5, 1.6], [-11.5, -2.5, 1.6], [-11.5, -4.5, 1.6], [-11.5, -6.5, 1.6],
  [19, -7, 1.9], [21.5, 12.5, 1.9], [4.5, 7.5, 1.9], [-14, -7, 1.9],
  [-14, 9, 1.9], [4.5, -13.5, 1.9], [0, 11, 1.9], [-4.5, 12.5, 1.9],
  [1.5, -1, 8.2], // 土の広場
];
const decoPlaced = []; // 置いた 装飾 { x, z, r } (重ならない)
function distSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const L2 = dx * dx + dz * dz;
  let t = L2 ? ((px - ax) * dx + (pz - az) * dz) / L2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + dx * t), pz - (az + dz * t));
}
function muraFree(x, z, r, opts) {
  opts = opts || {};
  const useTrees = opts.trees !== false;
  const useRoad = opts.road !== false;
  for (const c of MURA_CIRCLES) {
    if (Math.hypot(x - c[0], z - c[1]) < c[2] + r) return false;
  }
  if (useRoad) {
    for (let i = 0; i < ROAD.length - 1; i++) {
      if (distSeg(x, z, ROAD[i][0], ROAD[i][1], ROAD[i + 1][0], ROAD[i + 1][1]) < 1.0 + r) return false;
    }
  }
  if (x > -2.3 - r && x < 2.3 + r && z > 8.6 - r && z < 14.0 + r) return false; // 花畑の道
  if (useTrees) {
    for (const t of trees) {
      if (Math.hypot(x - t.x, z - t.z) < 0.8 + r) return false;
    }
  }
  for (const p of decoPlaced) {
    if (Math.hypot(x - p.x, z - p.z) < p.r + r) return false;
  }
  return true;
}
// 入らなければ 揺らして 何度か tries する。それでも 入らなければ 諦める (無理に 重ねない)。
function muraTry(x, z, r, fn, rng) {
  for (let i = 0; i < 7; i++) {
    const jx = i === 0 ? 0 : (rng() - 0.5) * 1.6;
    const jz = i === 0 ? 0 : (rng() - 0.5) * 1.6;
    if (muraFree(x + jx, z + jz, r)) {
      decoPlaced.push({ x: x + jx, z: z + jz, r });
      fn(x + jx, z + jz);
      return true;
    }
  }
  return false;
}

// --- 柔らかな 色むら (草の 斑・土の 擦れ・畑の 土)。radial gradient で ふちが 溶ける ---
const patchTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 8, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0.75)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
const PATCH_CAP = 170;
const patchGeo = new THREE.CircleGeometry(1, 22);
patchGeo.rotateX(-Math.PI / 2);
const patchIM = new THREE.InstancedMesh(patchGeo,
  new THREE.MeshStandardMaterial({ map: patchTex, transparent: true, opacity: 0.62, depthWrite: false, roughness: 1 }),
  PATCH_CAP);
patchIM.frustumCulled = false;
patchIM.count = 0;
patchIM.renderOrder = -1; // 建てる印 の まわりでは 印が 上に見える
scene.add(patchIM);
const GRASS_PATCHES = [0x84c957, 0x74b64a, 0x8fd05f, 0x6faf46, 0x93d465, 0x6aa844];
const DIRT_PATCHES = [0xb98a5a, 0xcfa878, 0xad7f52];
const _pm4 = new THREE.Matrix4();
const _pv3 = new THREE.Vector3();
const _pv3b = new THREE.Vector3();
const _pc = new THREE.Color();
const _mq = new THREE.Quaternion();
const _me = new THREE.Euler();
let patchCount = 0;
function addPatch(x, z, r, hex) {
  if (patchCount >= PATCH_CAP) return;
  _pm4.makeTranslation(x, 0.015, z);
  _pm4.scale(_pv3.set(r, 1, r));
  patchIM.setMatrixAt(patchCount, _pm4);
  patchIM.setColorAt(patchCount, _pc.setHex(hex));
  patchCount++;
  patchIM.count = patchCount;
  patchIM.instanceMatrix.needsUpdate = true;
  if (patchIM.instanceColor) patchIM.instanceColor.needsUpdate = true;
}

// --- 石 (InstancedMesh。固まりで 置く。旧 8 個の mesh を 差し替える) ---
const rocksIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.4, 8, 6),
  new THREE.MeshStandardMaterial({ color: 0xa8a89a, map: texMottle, roughness: 1, flatShading: true }), 24);
rocksIM.castShadow = true; rocksIM.receiveShadow = true;
rocksIM.frustumCulled = false; rocksIM.count = 0;
scene.add(rocksIM);
let rockCount = 0;
function addRock(x, z, rng) {
  if (rockCount >= 24) return;
  _me.set(0, rng() * Math.PI * 2, 0);
  _mq.setFromEuler(_me);
  _pm4.compose(_pv3.set(x, 0.12, z), _mq,
    _pv3b.set(0.6 + rng() * 0.8, 0.4 + rng() * 0.4, 0.6 + rng() * 0.8));
  rocksIM.setMatrixAt(rockCount++, _pm4);
  rocksIM.count = rockCount;
  rocksIM.instanceMatrix.needsUpdate = true;
}

// --- 見ための 切り株 (切った 木と は 別の 飾り) ---
const decoStumpIM = new THREE.InstancedMesh(stumpGeo, stumpMat, 10);
decoStumpIM.castShadow = true; decoStumpIM.receiveShadow = true;
decoStumpIM.frustumCulled = false; decoStumpIM.count = 0;
scene.add(decoStumpIM);
const decoFaceGeo = new THREE.CircleGeometry(0.27, 9);
decoFaceGeo.rotateX(-Math.PI / 2);
const decoStumpFaceIM = new THREE.InstancedMesh(decoFaceGeo, stumpFaceMat, 10);
decoStumpFaceIM.frustumCulled = false; decoStumpFaceIM.count = 0;
scene.add(decoStumpFaceIM);
let decoStumpCount = 0;
function addDecoStump(x, z, s) {
  if (decoStumpCount >= 10) return;
  const i = decoStumpCount++;
  _pm4.makeTranslation(x, 0.15 * s, z);
  _pm4.scale(_pv3.set(s, s, s));
  decoStumpIM.setMatrixAt(i, _pm4);
  _pm4.makeTranslation(x, 0.302 * s, z);
  _pm4.scale(_pv3.set(s, s, s));
  decoStumpFaceIM.setMatrixAt(i, _pm4);
  decoStumpIM.count = decoStumpFaceIM.count = decoStumpCount;
  decoStumpIM.instanceMatrix.needsUpdate = true;
  decoStumpFaceIM.instanceMatrix.needsUpdate = true;
  muraPropSpots.push({ x, z, r: 0.45 * s, tint: TINT_TREE });
}

// --- 灯 (支柱 + 暖かい 色あたま。 emissive だけで 本物の 光は 置かない) ---
const lanternPostIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.045, 0.06, 0.85, 6), trunkMat, 24);
lanternPostIM.castShadow = true; lanternPostIM.frustumCulled = false; lanternPostIM.count = 0;
scene.add(lanternPostIM);
const lanternHeadIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 8, 6),
  new THREE.MeshStandardMaterial({ color: 0xffd76e, emissive: 0xffa63f, emissiveIntensity: 0.5, roughness: 0.6 }), 24);
lanternHeadIM.frustumCulled = false; lanternHeadIM.count = 0;
scene.add(lanternHeadIM);
let lanternCount = 0;
function addLantern(x, z) {
  if (lanternCount >= 24) return;
  const i = lanternCount++;
  _pm4.makeTranslation(x, 0.42, z); lanternPostIM.setMatrixAt(i, _pm4);
  _pm4.makeTranslation(x, 0.92, z); lanternHeadIM.setMatrixAt(i, _pm4);
  lanternPostIM.count = lanternHeadIM.count = lanternCount;
  lanternPostIM.instanceMatrix.needsUpdate = true;
  lanternHeadIM.instanceMatrix.needsUpdate = true;
  muraPropSpots.push({ x, z, r: 0.26, tint: TINT_MOVE });
}

// --- 旗 (支柱 + 三角の 旗。色は instance ごとに 変える) ---
const flagPoleIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.03, 0.035, 1.0, 6), trunkMat, 16);
flagPoleIM.castShadow = true; flagPoleIM.frustumCulled = false; flagPoleIM.count = 0;
scene.add(flagPoleIM);
const flagGeo = new THREE.ConeGeometry(0.16, 0.44, 3);
flagGeo.rotateZ(-Math.PI / 2); // 峰を +x へ (横を向く 三角旗)
const flagClothIM = new THREE.InstancedMesh(flagGeo, whiteFlatMat, 16);
flagClothIM.castShadow = true; flagClothIM.frustumCulled = false; flagClothIM.count = 0;
scene.add(flagClothIM);
const FLAG_COLORS = [0xe0654a, 0xf4c445, 0x8fd0ff, 0xff8fb0, 0x9ad05e, 0xc9a7f0];
let flagCount = 0;
function addFlag(x, z, colorHex, ry) {
  if (flagCount >= 16) return;
  const i = flagCount++;
  _pm4.makeTranslation(x, 0.5, z); flagPoleIM.setMatrixAt(i, _pm4);
  _me.set(0, ry, 0); _mq.setFromEuler(_me);
  _pm4.compose(_pv3.set(x + Math.cos(ry) * 0.2, 0.92, z - Math.sin(ry) * 0.2), _mq, _pv3b.set(1, 1, 1));
  flagClothIM.setMatrixAt(i, _pm4);
  flagClothIM.setColorAt(i, _pc.setHex(colorHex));
  flagPoleIM.count = flagClothIM.count = flagCount;
  flagPoleIM.instanceMatrix.needsUpdate = true;
  flagClothIM.instanceMatrix.needsUpdate = true;
  if (flagClothIM.instanceColor) flagClothIM.instanceColor.needsUpdate = true;
  muraPropSpots.push({ x, z, r: 0.24, tint: TINT_MOVE });
}

// --- 花 (広げる物のそばに 足す 花。茎 + 頭の InstancedMesh) ---
const xStemIM = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.26, 5),
  new THREE.MeshStandardMaterial({ color: 0x4f9f45, roughness: 1 }), 56);
xStemIM.frustumCulled = false; xStemIM.count = 0;
scene.add(xStemIM);
const xHeadIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 8, 6), whiteFlatMat, 56);
xHeadIM.castShadow = true; xHeadIM.frustumCulled = false; xHeadIM.count = 0;
scene.add(xHeadIM);
const XFLOWER_COLORS = [0xff8fb0, 0xffd76e, 0x9ecbff, 0xffffff, 0xffb35c];
let xFlowerCount = 0;
function addXFlower(x, z, rng) {
  if (xFlowerCount >= 56) return;
  const i = xFlowerCount++;
  _pm4.makeTranslation(x, 0.13, z); xStemIM.setMatrixAt(i, _pm4);
  _pm4.makeTranslation(x, 0.3, z); xHeadIM.setMatrixAt(i, _pm4);
  xHeadIM.setColorAt(i, _pc.setHex(XFLOWER_COLORS[(rng() * XFLOWER_COLORS.length) | 0]));
  xStemIM.count = xHeadIM.count = xFlowerCount;
  xStemIM.instanceMatrix.needsUpdate = true;
  xHeadIM.instanceMatrix.needsUpdate = true;
  if (xHeadIM.instanceColor) xHeadIM.instanceColor.needsUpdate = true;
}

// --- 畑 (土の 色むら + 縦に ならんだ 作物の cone) ---
const cropIM = new THREE.InstancedMesh(new THREE.ConeGeometry(0.14, 0.34, 5), whiteFlatMat, 80);
cropIM.castShadow = true; cropIM.frustumCulled = false; cropIM.count = 0;
scene.add(cropIM);
const CROP_COLORS = [0x8fd05f, 0x6faf46, 0xa8cf6a, 0x7cc24f];
let cropCount = 0;
function addField(cx, cz, rows, cols, rng) {
  addPatch(cx, cz, 2.0, DIRT_PATCHES[0]);
  for (let i = 0; i < rows; i++) {
    for (let j = 0; j < cols; j++) {
      if (cropCount >= 80) return;
      const x = cx + (j - (cols - 1) / 2) * 0.52 + (rng() - 0.5) * 0.12;
      const z = cz + (i - (rows - 1) / 2) * 0.55 + (rng() - 0.5) * 0.12;
      _pm4.makeTranslation(x, 0.17, z);
      cropIM.setMatrixAt(cropCount, _pm4);
      cropIM.setColorAt(cropCount, _pc.setHex(CROP_COLORS[(rng() * CROP_COLORS.length) | 0]));
      cropCount++;
    }
  }
  cropIM.count = cropCount;
  cropIM.instanceMatrix.needsUpdate = true;
  if (cropIM.instanceColor) cropIM.instanceColor.needsUpdate = true;
}

// --- 野の草の房 (I22 2周目。空き地 全体に ばらばら。柵の 中の房とは 別) ---
const wildTuftGeo = new THREE.ConeGeometry(0.09, 0.26, 4);
const wildTuftMat = new THREE.MeshStandardMaterial({ color: 0xffffff, map: texMottle, roughness: 1, flatShading: true });
const wildTuftIM = new THREE.InstancedMesh(wildTuftGeo, wildTuftMat, 280); // 第68回: 道のふちと 東の 房まで 入れて 220 と 足りなく なった
wildTuftIM.receiveShadow = true;
wildTuftIM.frustumCulled = false;
wildTuftIM.count = 0;
scene.add(wildTuftIM);
const WILD_TUFT_COLORS = [0x6fbf4f, 0x7cc957, 0x5fae46, 0x8fd05f, 0x69b748, 0x84c957];
let wildTuftCount = 0;
function addWildTuft(x, z, rng) {
  if (wildTuftCount >= 280) return;
  const i = wildTuftCount++;
  const s = 0.7 + rng() * 0.8;
  _me.set((rng() - 0.5) * 0.3, rng() * Math.PI * 2, (rng() - 0.5) * 0.3);
  _mq.setFromEuler(_me);
  _pm4.compose(_pv3.set(x, 0.12 * s, z), _mq, _pv3b.set(s, s, s));
  wildTuftIM.setMatrixAt(i, _pm4);
  wildTuftIM.setColorAt(i, _pc.setHex(WILD_TUFT_COLORS[(rng() * WILD_TUFT_COLORS.length) | 0]));
  wildTuftIM.count = wildTuftCount;
  wildTuftIM.instanceMatrix.needsUpdate = true;
  if (wildTuftIM.instanceColor) wildTuftIM.instanceColor.needsUpdate = true;
}
// ひとつの 場所に 草の房を 散らす (シード固定)
function scatterTufts(cx, cz, rad, n, rng) {
  for (let k = 0; k < n; k++) {
    const a = rng() * Math.PI * 2, rr = rng() * rad;
    const x = cx + Math.cos(a) * rr, z = cz + Math.sin(a) * rr;
    muraTry(x, z, 0.16, (px, pz) => addWildTuft(px, pz, rng), rng);
  }
}
// 道のふちに 草の房を ばらまく (道に 沿って 両側)
function pathTufts(pts, rng, n) {
  for (let k = 0; k < n; k++) {
    const si = Math.min(pts.length - 2, (rng() * (pts.length - 1)) | 0);
    const t = rng();
    const ax = pts[si][0] + (pts[si + 1][0] - pts[si][0]) * t;
    const az = pts[si][1] + (pts[si + 1][1] - pts[si][1]) * t;
    let dx = pts[si + 1][0] - pts[si][0], dz = pts[si + 1][1] - pts[si][1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const side = rng() < 0.5 ? -1 : 1;
    const off = 0.85 + rng() * 0.8;
    const x = ax - dz * side * off, z = az + dx * side * off;
    muraTry(x, z, 0.16, (px, pz) => addWildTuft(px, pz, rng), rng);
  }
}

// --- 道のふちの 小石 (土の道に 沿って ばらばら。InstancedMesh 1 つ) ---
const pebbleIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.07, 6, 5), stoneMat, 64);
pebbleIM.receiveShadow = true;
pebbleIM.frustumCulled = false;
pebbleIM.count = 0;
scene.add(pebbleIM);
let pebbleCount = 0;
function addPebble(x, z, rng) {
  if (pebbleCount >= 64) return;
  const i = pebbleCount++;
  const s = 0.55 + rng() * 0.9;
  _me.set(0, rng() * Math.PI * 2, 0);
  _mq.setFromEuler(_me);
  _pm4.compose(_pv3.set(x, 0.05, z), _mq, _pv3b.set(s, s * 0.6, s));
  pebbleIM.setMatrixAt(i, _pm4);
  pebbleIM.count = pebbleCount;
  pebbleIM.instanceMatrix.needsUpdate = true;
}
function pathPebbles(pts, rng, n) {
  for (let k = 0; k < n; k++) {
    const si = Math.min(pts.length - 2, (rng() * (pts.length - 1)) | 0);
    const t = rng();
    const ax = pts[si][0] + (pts[si + 1][0] - pts[si][0]) * t;
    const az = pts[si][1] + (pts[si + 1][1] - pts[si][1]) * t;
    let dx = pts[si + 1][0] - pts[si][0], dz = pts[si + 1][1] - pts[si][1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const side = rng() < 0.5 ? -1 : 1;
    const off = 0.72 + rng() * 0.4;
    const x = ax - dz * side * off, z = az + dx * side * off;
    muraTry(x, z, 0.12, (px, pz) => addPebble(px, pz, rng), rng);
  }
}

// --- 広げる物のそばの 小さい 物 (I22 2周目。だんご・わらだま・いす・おさつ・小さい柵) ---
let logPileCount = 0, hayBaleCount = 0, benchCount = 0, crateCount = 0, fenceRunCount = 0;
let scatterBushCount = 0, scatterMushCount = 0;
// だんご (丸太 3 本。 land:2 の森の入り口のそば)
function addLogPile(x, z, rng) {
  const g = new THREE.Group();
  const logGeo = new THREE.CylinderGeometry(0.11, 0.12, 0.72, 7);
  logGeo.rotateZ(Math.PI / 2);
  const spots = [[0, 0.12, 0, 0.2], [0.24, 0.12, 0.1, -0.3], [0.12, 0.32, 0.05, 0.1]];
  for (const sp of spots) {
    const m = new THREE.Mesh(logGeo, pileLogMat);
    m.position.set(sp[0], sp[1], sp[2]);
    m.rotation.y = sp[3] + rng() * 0.3;
    m.castShadow = true; m.receiveShadow = true;
    g.add(m);
  }
  g.position.set(x, 0, z);
  g.rotation.y = rng() * Math.PI * 2;
  scene.add(g);
  logPileCount++;
  muraPropSpots.push({ x, z, r: 0.45, tint: TINT_TREE });
}
// 干草のわらだま (pen:2 の門のそば。横に 寝かした 円柱)
function addHayBale(x, z, rng) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.44, 9), strawMat);
  m.position.set(x, 0.28, z);
  m.rotation.set(0, rng() * Math.PI, Math.PI / 2);
  m.castShadow = true; m.receiveShadow = true;
  scene.add(m);
  hayBaleCount++;
  muraPropSpots.push({ x, z, r: 0.38, tint: TINT_TREE });
}
// いす (丸太の足 2 + 板の座面。かまどのそば)
function addBench(x, z, ry) {
  const g = new THREE.Group();
  const legGeo = new THREE.CylinderGeometry(0.07, 0.08, 0.3, 6);
  for (const lx of [-0.42, 0.42]) {
    const leg = new THREE.Mesh(legGeo, pileLogMat);
    leg.position.set(lx, 0.15, 0);
    leg.castShadow = true;
    g.add(leg);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.34), plankMat);
  seat.position.y = 0.33;
  seat.castShadow = true; seat.receiveShadow = true;
  g.add(seat);
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  scene.add(g);
  benchCount++;
  muraPropSpots.push({ x, z, r: 0.5, tint: TINT_TREE });
}
// おさつ (店2 のそば。 bigger + 乗せた smaller)
function addCrate(x, z, rng) {
  const g = new THREE.Group();
  const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.4, 0.44), plankMat);
  b1.position.y = 0.2; b1.castShadow = true; b1.receiveShadow = true;
  const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.26, 0.3), plankMat);
  b2.position.set(0.05, 0.52, -0.03);
  b2.rotation.y = 0.4 + rng() * 0.3;
  b2.castShadow = true;
  g.add(b1, b2);
  g.position.set(x, 0, z);
  g.rotation.y = rng() * Math.PI * 2;
  scene.add(g);
  crateCount++;
  muraPropSpots.push({ x, z, r: 0.36, tint: TINT_TREE });
}
// 小さい 柵の区画 (mill の畑の南。支柱 + 横木 2 段)
function addFenceRun(x, z, ry, n) {
  const g = new THREE.Group();
  const postGeo = new THREE.BoxGeometry(0.09, 0.55, 0.09);
  const railGeo = new THREE.BoxGeometry(0.86, 0.06, 0.05);
  for (let i = 0; i < n; i++) {
    const p = new THREE.Mesh(postGeo, doorMat);
    p.position.set(i * 0.86, 0.27, 0);
    p.castShadow = true;
    g.add(p);
  }
  for (let i = 0; i < n - 1; i++) {
    for (const hy of [0.2, 0.4]) {
      const r = new THREE.Mesh(railGeo, plankMat);
      r.position.set(i * 0.86 + 0.43, hy, 0);
      r.castShadow = true;
      g.add(r);
    }
  }
  g.position.set(x, 0, z);
  g.rotation.y = ry;
  scene.add(g);
  fenceRunCount++;
  for (let i = 0; i < n; i++) {
    const px = x + Math.cos(ry) * i * 0.86, pz = z - Math.sin(ry) * i * 0.86;
    muraPropSpots.push({ x: px, z: pz, r: 0.16, tint: TINT_TREE });
  }
}

// --- 村の道 (広げるたびに 増える 土の道。1 つの mesh に まとめる) ---
const muraPaths = [];
let muraPathMesh = null;
const muraPathMat = (() => {
  const tex = dirtTex.clone();
  tex.needsUpdate = true;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 });
})();
function rebuildMuraPaths() {
  const pos = [], uv = [], nor = [], idx = [];
  let off = 0;
  for (let pi = 0; pi < muraPaths.length; pi++) {
    const pts = muraPaths[pi];
    const left = [], right = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      // 道の幅を 場所ごとに かすかに 変える (格子に ならべただけに 見せない)
      const hw = 0.56 + 0.08 * (1 + Math.sin(i * 2.3 + pi * 1.9)) + 0.03 * Math.sin(i * 5.7 + pi * 3.1);
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)];
      let dx = b[0] - a[0], dz = b[1] - a[1];
      const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
      left.push([p[0] - dz * hw, p[1] + dx * hw]);
      right.push([p[0] + dz * hw, p[1] - dx * hw]);
    }
    let dist = 0;
    for (let i = 0; i < pts.length; i++) {
      if (i > 0) dist += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      pos.push(left[i][0], 0.024, left[i][1], right[i][0], 0.024, right[i][1]);
      nor.push(0, 1, 0, 0, 1, 0);
      uv.push(dist / 3, 0, dist / 3, 1);
    }
    for (let i = 0; i < pts.length - 1; i++) {
      const a = off + i * 2;
      idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
    }
    off += pts.length * 2;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  if (muraPathMesh) {
    muraPathMesh.geometry.dispose();
    muraPathMesh.geometry = geo;
  } else {
    muraPathMesh = new THREE.Mesh(geo, muraPathMat);
    muraPathMesh.receiveShadow = true;
    scene.add(muraPathMesh);
  }
}

// --- 広げる物のそばの 装飾 (道・灯・旗・花・畑)。buildXxx の 中から 呼ぶ ---
function dressPad(what) {
  const rng = mulberry32(7000 + what.length * 131 + what.charCodeAt(0) * 7);
  const put = (x, z, r, fn) => muraTry(x, z, r, fn, rng);
  const flowers = (cx, cz, rad, n) => {
    for (let k = 0; k < n; k++) {
      const x = cx + (rng() - 0.5) * rad * 2, z = cz + (rng() - 0.5) * rad * 2;
      put(x, z, 0.25, (px, pz) => addXFlower(px, pz, rng));
    }
  };
  if (what === 'land:2') {
    const lp = [[7.8, -4.6], [12.6, -6.0], [18.2, -7.0]];
    muraPaths.push(lp);
    pathTufts(lp, rng, 12);
    pathPebbles(lp, rng, 7);
    put(10.5, -5.2, 0.4, (x, z) => addLantern(x, z));
    put(15.5, -6.4, 0.4, (x, z) => addLantern(x, z));
    put(16.8, -4.6, 0.6, (x, z) => addDecoStump(x, z, 0.9 + rng() * 0.3));
    put(13.8, -4.9, 0.5, (x, z) => addLogPile(x, z, rng));
    flowers(18.6, -7.6, 1.7, 4);
  } else if (what === 'pen:2') {
    put(20.6, 9.8, 0.4, (x, z) => addLantern(x, z));
    put(22.4, 10.6, 0.4, (x, z) => addLantern(x, z));
    put(20.2, 11.6, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[0], rng() * Math.PI * 2));
    put(23.0, 13.4, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[1], rng() * Math.PI * 2));
    put(18.9, 12.0, 0.45, (x, z) => addHayBale(x, z, rng));
    put(18.6, 13.4, 0.45, (x, z) => addHayBale(x, z, rng));
    scatterTufts(19.8, 11.0, 1.8, 6, rng);
    flowers(21.0, 12.0, 1.6, 4);
  } else if (what === 'hearth') {
    put(3.2, 6.6, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[2], rng() * Math.PI * 2));
    put(5.8, 6.8, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[0], rng() * Math.PI * 2));
    put(3.0, 8.4, 0.4, (x, z) => addLantern(x, z));
    put(6.0, 8.6, 0.4, (x, z) => addLantern(x, z));
    put(7.0, 8.2, 0.55, (x, z) => addBench(x, z, -0.27));
    scatterTufts(6.2, 9.6, 1.4, 5, rng);
    flowers(4.5, 9.2, 1.5, 6);
  } else if (what === 'shop2') {
    const sp = [[-8.6, -1.6], [-11.2, -4.2], [-13.8, -6.6]];
    muraPaths.push(sp);
    pathTufts(sp, rng, 12);
    pathPebbles(sp, rng, 7);
    put(-10.0, -2.9, 0.4, (x, z) => addLantern(x, z));
    put(-12.6, -5.6, 0.4, (x, z) => addLantern(x, z));
    put(-12.6, -8.2, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[3], rng() * Math.PI * 2));
    put(-9.6, -5.6, 0.45, (x, z) => addCrate(x, z, rng));
    flowers(-13.0, -5.0, 1.5, 3);
  } else if (what === 'kitchen:2') {
    put(-11.6, 8.8, 2.1, (x, z) => addField(x, z, 3, 5, rng));
    put(-12.4, 6.4, 0.4, (x, z) => addLantern(x, z));
    scatterTufts(-12.2, 7.6, 2.0, 8, rng);
    flowers(-12.8, 9.8, 1.4, 2);
  } else if (what === 'mill') {
    const mp = [[1.6, -6.2], [3.2, -9.8], [4.4, -13.2]];
    muraPaths.push(mp);
    pathTufts(mp, rng, 12);
    pathPebbles(mp, rng, 7);
    put(8.2, -11.4, 2.1, (x, z) => addField(x, z, 3, 5, rng));
    put(6.8, -11.2, 0.4, (x, z) => addLantern(x, z));
    put(3.2, -11.6, 0.4, (x, z) => addLantern(x, z));
    addFenceRun(6.9, -10.2, 0, 4);
    scatterTufts(5.6, -12.2, 1.8, 6, rng);
    flowers(6.4, -13.4, 1.4, 2);
  } else if (what === 'flower') {
    put(-2.6, 9.4, 0.4, (x, z) => addLantern(x, z));
    put(2.6, 9.4, 0.4, (x, z) => addLantern(x, z));
    put(-2.4, 13.6, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[4], rng() * Math.PI * 2));
    put(2.4, 13.6, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[5], rng() * Math.PI * 2));
    scatterTufts(-3.6, 11.5, 1.6, 5, rng);
    scatterTufts(3.6, 11.5, 1.6, 5, rng);
  } else if (what === 'dish:2') {
    put(-6.4, 11.0, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[1], rng() * Math.PI * 2));
    put(-4.0, 10.8, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[2], rng() * Math.PI * 2));
    put(-6.2, 12.6, 0.4, (x, z) => addLantern(x, z));
    scatterTufts(-6.6, 11.4, 1.8, 6, rng);
    flowers(-5.3, 10.6, 1.5, 4);
  } else if (what === 'fence:3') {
    // 村の北へ 抜ける 道と 牧場のまわりの 装飾 (第90回)
    const fp = [[-5.0, 14.0], [-6.2, 16.8], [-7.6, 19.8], [-8.5, 22.4]];
    muraPaths.push(fp);
    pathTufts(fp, rng, 14);
    pathPebbles(fp, rng, 8);
    put(-7.4, 19.2, 0.4, (x, z) => addLantern(x, z));
    put(-9.6, 21.8, 0.4, (x, z) => addLantern(x, z));
    put(-2.2, 19.8, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[0], rng() * Math.PI * 2));
    put(-8.6, 27.2, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[3], rng() * Math.PI * 2));
    put(-9.8, 25.4, 0.45, (x, z) => addHayBale(x, z, rng));
    put(0.2, 26.2, 0.45, (x, z) => addHayBale(x, z, rng));
    scatterTufts(-5.0, 20.8, 2.2, 7, rng);
    flowers(-6.8, 26.2, 1.6, 4);
  } else if (what === 'shop:3') {
    // 店2 から 大きな店へ 抜ける 道と 南西の 装飾 (第90回)
    const sp = [[-14.4, -8.4], [-15.1, -10.1], [-15.7, -11.7]];
    muraPaths.push(sp);
    pathTufts(sp, rng, 10);
    pathPebbles(sp, rng, 6);
    put(-14.2, -10.2, 0.4, (x, z) => addLantern(x, z));
    put(-17.6, -11.0, 0.4, (x, z) => addLantern(x, z));
    put(-13.5, -11.5, 0.4, (x, z) => addFlag(x, z, FLAG_COLORS[2], rng() * Math.PI * 2));
    put(-17.8, -14.6, 0.45, (x, z) => addCrate(x, z, rng));
    scatterTufts(-15.4, -11.0, 1.8, 6, rng);
    flowers(-18.0, -11.8, 1.4, 3);
  } else {
    return;
  }
  rebuildMuraPaths();
}

// --- 最初の 空き地を 村らしく (色むら・土の擦れ・石・見ための切り株・土の道) ---
{
  const rng = mulberry32(220117);
  // 草の色むら (重なるのは ごく一部。むらとして 見える)
  let n = 0;
  for (let i = 0; i < 500 && n < 46; i++) {
    const a = rng() * Math.PI * 2, rad = 2.5 + rng() * 15;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    if (!muraFree(x, z, 0.3, { trees: false })) continue;
    addPatch(x, z, 1.1 + rng() * 2.3, GRASS_PATCHES[(rng() * GRASS_PATCHES.length) | 0]);
    n++;
  }
  // 土の擦れ (本の道の ふち。道の上には 置かない)
  n = 0;
  for (let i = 0; i < 300 && n < 12; i++) {
    const si = (rng() * (ROAD.length - 1)) | 0;
    const t = rng();
    const ax = ROAD[si][0] + (ROAD[si + 1][0] - ROAD[si][0]) * t;
    const az = ROAD[si][1] + (ROAD[si + 1][1] - ROAD[si][1]) * t;
    let dx = ROAD[si + 1][0] - ROAD[si][0], dz = ROAD[si + 1][1] - ROAD[si][1];
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const side = rng() < 0.5 ? -1 : 1;
    const off = 1.0 + rng() * 1.1;
    const x = ax - dz * side * off, z = az + dx * side * off;
    // road: false を 渡すと 道の 除外まで 消えて 道の上に 擦れが 載り、
    // 暗い シミの ように 見える (第68回)。道は 避けて ふちに だけ 置く。
    if (!muraFree(x, z, 0.4, { trees: false })) continue;
    addPatch(x, z, 0.6 + rng() * 0.9, DIRT_PATCHES[(rng() * DIRT_PATCHES.length) | 0]);
    n++;
  }
  // 森のふちの 端の まわり: 土の 盛りと 草の房で 切り口を にごして 道が 森から 生えて いる みに
  addPatch(20.9, 9.9, 1.7, DIRT_PATCHES[0]);
  addPatch(20.4, 8.6, 1.2, DIRT_PATCHES[1]);
  addPatch(20.6, 10.9, 1.3, DIRT_PATCHES[2]);
  scatterTufts(20.9, 9.7, 2.4, 7, rng);
  // 本の道の ふちの 草の房と 小石 (帯の まっすぐな ふちを やわらげる)
  pathTufts(ROAD, rng, 14);
  pathPebbles(ROAD, rng, 8);
  // 東の 広い 草 (進んだ場面の 右下が 一様な 緑に ならない よう 色むらと 草の房)
  const eastP = [[24.5, 13.5, 2.2], [27.5, 10.5, 1.8], [23.0, 16.5, 2.0],
    [26.0, 15.5, 1.6], [21.5, 16.8, 1.7], [28.5, 13.0, 1.5]];
  let eastN = 0;
  for (const ep of eastP) {
    if (!muraFree(ep[0], ep[1], 0.3, { trees: false })) continue;
    addPatch(ep[0], ep[1], ep[2], GRASS_PATCHES[(rng() * GRASS_PATCHES.length) | 0]);
    eastN++;
  }
  if (eastN > 0) {
    scatterTufts(25.0, 13.5, 3.0, 8, rng);
    scatterTufts(23.0, 16.5, 2.5, 5, rng);
  }
  // 石 (固まり + ばらばら)
  for (let c = 0; c < 5 && rockCount < 24; c++) {
    const a = rng() * Math.PI * 2, rad = 11 + rng() * 9;
    const cx = Math.cos(a) * rad, cz = Math.sin(a) * rad;
    const cnt = 2 + ((rng() * 2) | 0);
    for (let j = 0; j < cnt; j++) {
      const x = cx + (rng() - 0.5) * 1.6, z = cz + (rng() - 0.5) * 1.6;
      muraTry(x, z, 0.5, (px, pz) => addRock(px, pz, rng), rng);
    }
  }
  for (let i = 0; i < 8 && rockCount < 24; i++) {
    const a = rng() * Math.PI * 2, rad = 5 + rng() * 9;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    muraTry(x, z, 0.5, (px, pz) => addRock(px, pz, rng), rng);
  }
  // 見ための切り株 (森のふちと 空き地の 端)
  for (let i = 0; i < 6 && decoStumpCount < 10; i++) {
    const a = rng() * Math.PI * 2, rad = 8 + rng() * 10;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    muraTry(x, z, 0.6, (px, pz) => addDecoStump(px, pz, 0.8 + rng() * 0.4), rng);
  }
  // 野の草の房 (空き地 全体に ばらばら。道や 建物・広場は muraTry が避ける)
  for (let i = 0; i < 500 && wildTuftCount < 96; i++) {
    const a = rng() * Math.PI * 2, rad = 3 + rng() * 17;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    muraTry(x, z, 0.16, (px, pz) => addWildTuft(px, pz, rng), rng);
  }
  // 通いやすい 所の 土の擦れ (門・加工場・店・雇う場所・家のそば)
  const trample = [[9.6, 7.6], [-13.4, -3.5], [-12.5, -5.5], [-3.4, 9.6],
    [3.2, -9.8], [-6.0, 6.4], [-6.6, -4.6], [10.6, -3.4]];
  for (const tp of trample) {
    muraTry(tp[0] + (rng() - 0.5) * 1.4, tp[1] + (rng() - 0.5) * 1.4, 0.5,
      (px, pz) => addPatch(px, pz, 0.7 + rng() * 0.8, DIRT_PATCHES[(rng() * DIRT_PATCHES.length) | 0]), rng);
  }
  // 茂みと きのこ (空き地のふちと 森のふち。land:2 の数には 入めない)
  for (let i = 0; i < 80 && scatterBushCount < 6; i++) {
    const a = rng() * Math.PI * 2, rad = 10 + rng() * 4;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    muraTry(x, z, 0.55, (px, pz) => { addBush(px, pz, rng, false); scatterBushCount++; }, rng);
  }
  for (let i = 0; i < 80 && scatterMushCount < 5; i++) {
    const a = rng() * Math.PI * 2, rad = 13 + rng() * 6;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    muraTry(x, z, 0.3, (px, pz) => { addMushroom(px, pz, rng, false); scatterMushCount++; }, rng);
  }
  // 最初の 土の道 (置き場 → 柵の門 / 広場 → 加工場 / 広場 → 店のそば)
  const ip0 = [[2.6, -3.4], [5.2, -0.6], [7.6, 1.6], [8.5, 2.5]];
  const ip1 = [[0.2, -2.6], [-3.2, 0.4], [-6.2, 2.6], [-8, 4.5]];
  const ip2 = [[6.4, 2.9], [9.4, 3.2]];
  muraPaths.push(ip0, ip1, ip2);
  pathTufts(ip0, rng, 12); pathTufts(ip1, rng, 12); pathTufts(ip2, rng, 6);
  pathPebbles(ip0, rng, 7); pathPebbles(ip1, rng, 7); pathPebbles(ip2, rng, 4);
  rebuildMuraPaths();
}

// ================= 雇った人 =================
// 雇う: 最初の 1 つが売れたら 4 つの場所が開く (refreshSpotOpen)。
// 印の上に立つと お金が弧を描いて飛び、届いた分だけ haveMoney が増える。
// 必要額に届くと雇える (workers が増え、実際に歩く人が現れる)。3 人まで・値段は上がる。
// 雇った人の仕事 (RULES どおり):
//   lumber: 木を切って木材置き場へ運ぶ
//   rancher: 柵の出口の肉を集めて加工場へ運ぶ
//   cook: 加工場で料理になり、できた料理を店の棚へ運ぶ
//   seller: 店で客に売る (お金はひとりでに入る)
// 雇う前は、その仕事は主人公がやらない限り進まない。
const WORKER_DEFS = {
  lumber:  { body: 0xe08a3c, hat: 0x7a4a26, carry: 'wood', carryColor: 0xb07a42 },
  rancher: { body: 0x5fb85f, hat: 0xcfa14f, carry: 'meat', carryColor: 0xe08a72 }, // I16 3周目: 麦わらの帽子
  cook:    { body: 0xe05f5f, hat: 0x8a2f2f, carry: 'dish', carryColor: 0xf7f3ea },
  seller:  { body: 0xf4c445, hat: 0xa8791e, carry: null,   carryColor: 0xf4c445 },
};
const workers = []; // { type, def, x, z, tx, tz, facing, walkT, bounce, moving, carry, ... }
const W_MAX = CFG.hireMax * 4;

// 雇った人は InstancedMesh で描く (からだ/あたま/ぼうし/め/あし/荷物 + しごとごとの 道具)。
// 道具は しごとごとに 形と色が違う: きる人=おの・世話をする人=フォーク・加工する人=なべ・売る人=盆。
const wBodyGeo = new THREE.SphereGeometry(0.4, 12, 10);
const wHeadGeo = new THREE.SphereGeometry(0.25, 10, 8);
const wHatGeo = new THREE.ConeGeometry(0.23, 0.24, 8);
const wEyeGeo = new THREE.SphereGeometry(0.045, 6, 5);
const wFootGeo = new THREE.SphereGeometry(0.1, 7, 5);
const wCarryGeo = new THREE.BoxGeometry(0.3, 0.12, 0.12);
const W_CARRY_MAX = Math.max(CFG.lumberCarry, CFG.workerCarry); // 背中に積める数
function wMat() { return new THREE.MeshStandardMaterial({ color: 0xffffff, map: texWeave, roughness: 0.9 }); }
function wIM(geo, mat, count) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.frustumCulled = false; im.count = 0; scene.add(im);
  return im;
}
const wBodyIM = wIM(wBodyGeo, wMat(), W_MAX);
const wHeadIM = wIM(wHeadGeo, new THREE.MeshStandardMaterial({ color: 0xf0d8b8, roughness: 0.9 }), W_MAX);
const wHatIM = wIM(wHatGeo, wMat(), W_MAX);
const wEyeIM = wIM(wEyeGeo, new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.6 }), W_MAX * 2);
const wFootIM = wIM(wFootGeo, new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 }), W_MAX * 2);
const wCarryIM = wIM(wCarryGeo, wMat(), W_MAX * W_CARRY_MAX);
// 荷物の形は しごとごと (I16 2周目): 木材=短冊・肉=丸い塊・料理=薄い皿。
// 形の 違う 荷物で 背中に 何を 積んでるか 一目で 分かる (主人公の 背中の 荷物と 同じ 発想)。
const wCarryMeatGeo = new THREE.SphereGeometry(0.13, 8, 6);
const wCarryDishGeo = new THREE.CylinderGeometry(0.14, 0.14, 0.045, 10);
const wCarryMeatIM = wIM(wCarryMeatGeo, new THREE.MeshStandardMaterial({ color: 0xe08a72, roughness: 0.9 }), W_MAX * W_CARRY_MAX);
const wCarryDishIM = wIM(wCarryDishGeo, new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.8 }), W_MAX * W_CARRY_MAX);
// 腕 (からだの 暗い色。歩く時 足と 逆に 振れ、働く時 道具の 元に 伸びる)
const wArmGeo = new THREE.CapsuleGeometry(0.05, 0.16, 3, 6);
const wArmIM = wIM(wArmGeo, wMat(), W_MAX * 2);
// ぼうしの つば (農夫の 帽子)。主人公の 丸帽+マフラーと 見分ける 形に する
const wBrimGeo = new THREE.TorusGeometry(0.19, 0.05, 6, 14);
const wBrimIM = wIM(wBrimGeo, wMat(), W_MAX);
// しごとごとの 帽子の 形 4 種 (I16 3周目): 加工する人=白いchef帽・売る人=ぺったこな 帽子。
// きる人は すいコーン帽+つばのまま・世話をする人は つばが 広くて 平たい 麦わら帽子
// (同じコーン帽を 平たく して つばを 広げる)。合わない帽子は y=-50 に 隠す。
const wHatToppeGeo = new THREE.CylinderGeometry(0.17, 0.2, 0.24, 10);
const wHatToppeIM = wIM(wHatToppeGeo, wMat(), W_MAX);
const wHatCapGeo = new THREE.SphereGeometry(0.21, 10, 6);
const wHatCapIM = wIM(wHatCapGeo, wMat(), W_MAX);
wBodyIM.castShadow = true;
wHeadIM.castShadow = true;
// 道具 (しごとごと: 柄 + あたまの 2 種。合わない 仕事の 人は 隠す)
const W_TOOLS = {
  lumber:  { handle: new THREE.BoxGeometry(0.05, 0.5, 0.05),   handleColor: 0x8a5a33, head: new THREE.BoxGeometry(0.06, 0.17, 0.2),    headColor: 0xc9ccd1, headOff: 0.26, metal: true },
  rancher: { handle: new THREE.BoxGeometry(0.05, 0.46, 0.05),  handleColor: 0x8a5a33, head: new THREE.BoxGeometry(0.05, 0.2, 0.16),    headColor: 0xb9c0c8, headOff: 0.24, metal: true },
  cook:    { handle: new THREE.BoxGeometry(0.045, 0.42, 0.045), handleColor: 0x9aa0a8, head: new THREE.CylinderGeometry(0.11, 0.08, 0.07, 10), headColor: 0x4a4f57, headOff: 0.22, metal: true },
  seller:  { handle: new THREE.BoxGeometry(0.05, 0.12, 0.05),  handleColor: 0x8a5a33, head: new THREE.CylinderGeometry(0.15, 0.15, 0.035, 12), headColor: 0xd9a520, headOff: 0.09, metal: false },
};
const wToolIMs = {}; // type -> { handle, head }
for (const t of Object.keys(W_TOOLS)) {
  const d = W_TOOLS[t];
  const hm = new THREE.MeshStandardMaterial({ color: d.handleColor, roughness: 1 });
  const dm = new THREE.MeshStandardMaterial({ color: d.headColor, roughness: d.metal ? 0.4 : 0.7, metalness: d.metal ? 0.4 : 0 });
  wToolIMs[t] = { handle: wIM(d.handle, hm, W_MAX), head: wIM(d.head, dm, W_MAX) };
}
const wIMs = [wBodyIM, wHeadIM, wHatIM, wEyeIM, wFootIM, wCarryIM, wCarryMeatIM, wCarryDishIM, wArmIM, wBrimIM, wHatToppeIM, wHatCapIM];
const _wm4 = new THREE.Matrix4();
const _wcol = new THREE.Color();
const _wq = new THREE.Quaternion();
const _we = new THREE.Euler();
const _wp = new THREE.Vector3();
const _wsc = new THREE.Vector3(1, 1, 1);
// instanced 1 個の 行列を set する (位置 + 回転 (order 付き) + スケール)
function wSet(im, i, x, y, z, rx, ry, rz, order, sx, sy, sz) {
  _we.set(rx || 0, ry || 0, rz || 0, order || 'XYZ');
  _wq.setFromEuler(_we);
  _wp.set(x, y, z);
  _wsc.set(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz);
  _wm4.compose(_wp, _wq, _wsc);
  im.setMatrixAt(i, _wm4);
}

// 雇った時の「ぽん」出現 (建つ瞬間と 同じ 手応え。0.45 秒で 0 →  slightly 大きく → 1)
const W_POP = 0.45;
// I05 4周目: 雇ったての 嬉しさ (小さく 3 回 跳ねて 1 回 回る。1.1 秒で 収まる)
const W_CELEB = 1.1;
function wPopScale(t) {
  if (t >= W_POP) return 1;
  const k = Math.max(0, t) / W_POP;
  const c1 = 1.70158, c3 = c1 + 1;
  const s = 1 + c3 * Math.pow(k - 1, 3) + c1 * Math.pow(k - 1, 2);
  return Math.max(0.01, s);
}

function spawnWorker(type, quiet, atX, atZ) {
  if (workers.length >= W_MAX) return;
  const def = WORKER_DEFS[type];
  const i = workers.length;
  const a = Math.random() * Math.PI * 2;
  // 雇った 印の上に 現れる (開き直しの時は 村の真ん中・ぽんなし)
  const sx = atX === undefined ? Math.cos(a) * 2.5 : atX;
  const sz = atZ === undefined ? 1.5 + Math.sin(a) * 2.5 : atZ;
  const w = {
    type, def,
    x: sx, z: sz,
    tx: 0, tz: 0,
    facing: Math.random() * Math.PI * 2,
    walkT: Math.random() * 6, bounce: 0, moving: false,
    gaitK: 0, breath: Math.random() * 6, lastStepSin: 0,
    carry: 0, chopT: 0, depositT: 0, pickT: 0, collectT: 0,
    work: null, workT: 0,
    spawnT: quiet ? W_POP : 0,
    celebT: 0, // I05 4周目: 雇ったての 祝い (跳ねと 回転。開き直しでは 出ない)
    target: null,
    spin: 0, // 建物の 円で 滑る 向き (最初に 触れたとき 決め、出るまで 固定)
  };
  w.tx = w.x; w.tz = w.z;
  // 待ち場所の ずらし (同じ仕事の 人が 一点に 重ならない。I05 3周目)
  const seatA = workers.length * 2.3999632;
  w.seatX = Math.cos(seatA) * 0.5;
  w.seatZ = Math.sin(seatA) * 0.5;
  workers.push(w);
  wBodyIM.setColorAt(i, _wcol.setHex(tintHex(def.body, [1, 0.93, 1.07, 0.96, 1.04][i % 5])));
  wHatIM.setColorAt(i, _wcol.setHex(tintHex(def.hat, [1, 1.05, 0.94, 1, 0.97][i % 5])));
  // 腕は からだの 暗い版・つばは ぼうしの 暗い版 (I16 2周目)
  wArmIM.setColorAt(i * 2, _wcol.setHex(tintHex(def.body, 0.82)));
  wArmIM.setColorAt(i * 2 + 1, _wcol.setHex(tintHex(def.body, 0.82)));
  wBrimIM.setColorAt(i, _wcol.setHex(tintHex(def.hat, 0.86)));
  // 帽子の 形ごとの 色 (I16 3周目): chef帽は 白・ぺったこ帽子は ぼうしの 色
  if (type === 'cook') wHatToppeIM.setColorAt(i, _wcol.setHex(tintHex(0xf5f2ea, [1, 0.97, 1.03, 1, 0.98][i % 5])));
  if (type === 'seller') wHatCapIM.setColorAt(i, _wcol.setHex(tintHex(def.hat, 1.05)));
  for (const im of [wBodyIM, wHatIM, wArmIM, wBrimIM, wHatToppeIM, wHatCapIM]) if (im.instanceColor) im.instanceColor.needsUpdate = true;
  return w; // I05 4周目: 雇ったての 祝い (celebT) を 外から 立てる
}

// 雇った人がその場のしごとにいるか (加工場・店の worker 判定に使う)
function workerNear(type, x, z, r) {
  for (const w of workers) {
    if (w.type !== type) continue;
    if (Math.hypot(w.x - x, w.z - z) < r) return true;
  }
  return false;
}

function nearestReadyTree(x, z) {
  let best = null, bd = Infinity;
  for (const t of trees) {
    if (t.state !== 'ready' || t.workerBusy) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < bd) { bd = d; best = t; }
  }
  return best;
}

// 木を切る人: 木へ行き、切り、背中に積み、いっぱいになったら木材置き場へ運ぶ
function lumberJob(w, dt) {
  // かかっている木が切れない状態になったら やり直す
  if (w.target && (w.target.state !== 'ready' || w.target.workerBusy !== w)) {
    if (w.target.workerBusy === w) w.target.workerBusy = null;
    w.target = null;
  }
  if (!w.target && w.carry < CFG.lumberCarry) {
    const t = nearestReadyTree(w.x, w.z);
    if (t) { t.workerBusy = w; w.target = t; w.chopT = 0; }
  }
  if (!w.target) {
    // 木材置き場へ運ぶ (または 待つ)
    w.tx = DEPOT.x; w.tz = DEPOT.z;
    const d = Math.hypot(w.x - DEPOT.x, w.z - DEPOT.z);
    if (d < DEPOT.r && w.carry > 0) {
      w.work = 'deposit';
      w.depositT -= dt;
      while (w.depositT <= 0 && w.carry > 0) {
        w.depositT += 0.15;
        w.carry--;
        S.wood++;
        markSaveDirty(); // I06 3周目
        // 背中の木材が 1 本 弧を描いて 山へ飛ぶ (着いた時 山に積む。主人公と 同じ)
        const from = new THREE.Vector3(w.x, 1.0, w.z);
        const to = new THREE.Vector3(DEPOT.x, 0.45, DEPOT.z);
        spawnFlyLog(from, to, () => { updateWoodPile(true); spawnStepPuff(DEPOT.x, 0.5, DEPOT.z, 2); });
      }
    } else {
      w.depositT = 0;
      if (w.carry === 0) { w.tx = DEPOT.x + 1.6 + w.seatX; w.tz = DEPOT.z + 0.8 + w.seatZ; } // 切る木が無い時は 置き場のそばで待つ
    }
    return;
  }
  // 木へ歩いて 切る
  const t = w.target;
  w.tx = t.x; w.tz = t.z;
  const d = Math.hypot(w.x - t.x, w.z - t.z);
  if (d < 1.5) {
    w.work = 'chop';
    w.chopT += dt;
    if (Math.random() < dt * 5) {
      // 木くずは 切る人から 遠ざかる 方へ 飛ぶ (金色の 木は 金色の くず)
      let fx = t.x - w.x, fz = t.z - w.z;
      const fl = Math.hypot(fx, fz) || 1;
      spawnChips(t.x - (fx / fl) * 0.22, 0.5 * t.scale, t.z - (fz / fl) * 0.22, fx / fl, fz / fl, t.golden ? 0xf7c948 : null);
      if (Math.random() < 0.5) spawnLeaf(t.x + (Math.random() - 0.5), (1.5 + Math.random() * 0.9) * t.scale, t.z + (Math.random() - 0.5), leafColorOf(t));
      sChop(t.x, t.z);
    }
    if (w.chopT >= CFG.chopTime) {
      // 倒れる (主人公と同じ: 切る人から遠ざかる)
      startTreeFall(t, w.x, w.z);
      for (let i = 0; i < 5; i++) {
        spawnLeaf(t.x + (prng() - 0.5) * 1.4, (1.4 + prng() * 1.2) * t.scale, t.z + (prng() - 0.5) * 1.4, leafColorOf(t));
      }
      t.workerBusy = null;
      w.target = null; w.chopT = 0;
      // 金色の 木は 木材が 3 本 (背中に 収まる分だけ)
      const gain = t.golden ? 3 : 1;
      const add = Math.min(gain, CFG.lumberCarry - w.carry);
      w.carry += add;
      S.totals.wood += add;
      markSaveDirty(); // I06 3周目
      if (t.golden) {
        sGold(t.x, t.z); spawnChips(t.x, 1.2 * t.scale, t.z, 0, 0, 0xffd76e);
        for (let i = 0; i < 5; i++) spawnGoldMote(t.x, (1.1 + prng()) * t.scale, t.z); // I24 2周目
      }
    }
  } else {
    w.chopT = 0;
  }
}

// 世話をする人: 柵の出口の肉を集めて加工場へ運ぶ
function rancherJob(w, dt) {
  const kitchenDone = spots.some(s => s.id === 'kitchen1' && s.done);
  if (w.carry > 0) {
    if (!kitchenDone) { w.tx = PEN.x + 1.2; w.tz = PEN.z + 1.0; return; } // 加工場が尚无ければ 出口のそばで待つ
    w.tx = KITCHEN.x; w.tz = KITCHEN.z;
    const d = Math.hypot(w.x - KITCHEN.x, w.z - KITCHEN.z);
    if (d < KITCHEN.r) {
      w.work = 'deposit';
      w.depositT -= dt;
      while (w.depositT <= 0 && w.carry > 0) {
        w.depositT += 0.2;
        w.carry--;
        S.kitchenIn++;
        markSaveDirty(); // I06 3周目
        // 背中の肉が 1 品 弧を描いて 作業台へ飛ぶ (着いた時 台に積む)
        if (kitchenInStack) {
          const from = new THREE.Vector3(w.x, 0.95, w.z);
          const to = kitchenInStack.position.clone();
          spawnFlyMeat(from, to, () => { updateKitchenStacks(); spawnStepPuff(to.x, to.y + 0.15, to.z, 2); });
        } else {
          updateKitchenStacks();
        }
      }
    } else w.depositT = 0;
    return;
  }
  if (S.penOut > 0) {
    w.tx = PEN.x; w.tz = PEN.z;
    const d = Math.hypot(w.x - PEN.x, w.z - PEN.z);
    if (d < PEN.r) {
      w.work = 'collect';
      w.collectT -= dt;
      while (w.collectT <= 0 && w.carry < CFG.workerCarry && S.penOut > 0) {
        w.collectT += 0.3;
        S.penOut--;
        w.carry++;
        S.totals.meat++;
        markSaveDirty(); // I06 3周目
        updateMeatStack();
      }
    } else w.collectT = 0;
    return;
  }
  // 集める肉が無い時は 出口のそばで待つ
  w.tx = PEN.x + 1.4 + w.seatX; w.tz = PEN.z + 1.2 + w.seatZ;
}

// 加工する人: 加工場で料理になり (そばにいる間だけ)、できた料理を店の棚へ運ぶ
function cookJob(w, dt) {
  const shopDone = spots.some(s => s.id === 'shop1' && s.done);
  if (w.carry > 0 && shopDone) {
    w.tx = SHOP.x; w.tz = SHOP.z;
    const d = Math.hypot(w.x - SHOP.x, w.z - SHOP.z);
    if (d < SHOP.r) {
      w.work = 'deposit';
      w.depositT -= dt;
      while (w.depositT <= 0 && w.carry > 0) {
        w.depositT += 0.25;
        w.carry--;
        S.shelf++;
        markSaveDirty(); // I06 3周目
        // 背中の料理が 1 品 弧を描いて 棚へ飛ぶ (着いた時 棚に積む)
        if (shelfStack) {
          const from = new THREE.Vector3(w.x, 0.95, w.z);
          const to = shelfStack.position.clone();
          spawnFlyDish(from, to, () => { updateShelfStacks(); spawnStepPuff(to.x, to.y + 0.15, to.z, 2); });
        } else {
          updateShelfStacks();
        }
      }
    } else w.depositT = 0;
    return;
  }
  if (S.kitchenOut > 0) {
    // できた料理を積む
    w.tx = KITCHEN.x; w.tz = KITCHEN.z;
    const d = Math.hypot(w.x - KITCHEN.x, w.z - KITCHEN.z);
    if (d < KITCHEN.r) {
      w.work = 'collect';
      w.pickT -= dt;
      while (w.pickT <= 0 && w.carry < CFG.workerCarry && S.kitchenOut > 0) {
        w.pickT += 0.3;
        S.kitchenOut--;
        w.carry++;
        updateKitchenStacks();
      }
    } else w.pickT = 0;
    return;
  }
  // 肉が待っている間、加工場にいて調理する (そばにいる間だけ worker になる)
  if (S.kitchenIn > 0) { w.work = 'cook'; w.tx = KITCHEN.x; w.tz = KITCHEN.z; return; }
  w.tx = KITCHEN.x + 1.5 + w.seatX; w.tz = KITCHEN.z + 1.2 + w.seatZ;
}

// 売る人: 店で売る (そばにいる間だけ 列の客に売る)
function sellerJob(w) {
  w.work = 'sell';
  w.tx = SHOP.x + 0.6 + w.seatX; w.tz = SHOP.z + 0.9 + w.seatZ;
}

// 雇った人 の 障害物 (主人公の pushOutCircle と 同じ 円。木は 除く:
// きる人は 木に 寄って 切るため)。建つ/建たないで 変わる。
const W_SOLIDS = [];
function refreshWorkerSolids() {
  const L = W_SOLIDS;
  L.length = 0;
  const add = (x, z, r) => L.push({ x, z, r });
  add(HOUSE.x, HOUSE.z, 2.3);
  add(WINDMILL.x, WINDMILL.z, WINDMILL.r + 0.3);
  if (hutBuilt) add(HUT.x, HUT.z, HUT.r + 0.3);
  if (kitchenBuilt) add(KITCHEN_BUILD.x, KITCHEN_BUILD.z, KITCHEN_BUILD.r + 0.3);
  if (shopBuilt) add(SHOP_BUILD.x, SHOP_BUILD.z, SHOP_BUILD.r + 0.3);
  if (pen2Built) add(HUT2.x, HUT2.z, HUT2.r + 0.3);
  if (hearthBuilt) {
    add(HEARTH_BUILD.x, HEARTH_BUILD.z, HEARTH_BUILD.r + 0.3);
    add(HEARTH_FIRE.x, HEARTH_FIRE.z, 0.55); // 焚き火は 通り抜けない
  }
  if (shop2Built) add(SHOP2_BUILD.x, SHOP2_BUILD.z, SHOP2_BUILD.r + 0.3);
  if (kitchen2Built) add(KITCHEN2_BUILD.x, KITCHEN2_BUILD.z, KITCHEN2_BUILD.r + 0.3);
  if (millBuilt) add(MILL_BUILD.x, MILL_BUILD.z, MILL_BUILD.r + 0.3);
  if (dish2Built) add(DISH2_BUILD.x, DISH2_BUILD.z, DISH2_BUILD.r + 0.3);
}

// 雇った人は お互いを 通り抜けない ( softly 押し分ける。I05 3周目)。
// 同じ場所で 働く人たちが 重ならずに 集まる。
function workerSeparate() {
  const n = workers.length;
  const MIN = 0.62;
  for (let i = 0; i < n; i++) {
    const a = workers[i];
    for (let j = i + 1; j < n; j++) {
      const b = workers[j];
      let dx = b.x - a.x, dz = b.z - a.z;
      let d = Math.hypot(dx, dz);
      if (d >= MIN) continue;
      if (d < 0.001) {
        // 完全に 重なっている時: index から 決まる 固定の 向きへ 出す
        const ang = (i * 2.3999632 + j * 0.7) % (Math.PI * 2);
        dx = Math.cos(ang); dz = Math.sin(ang); d = 1;
      }
      const push = (MIN - d) / 2;
      a.x -= (dx / d) * push; a.z -= (dz / d) * push;
      b.x += (dx / d) * push; b.z += (dz / d) * push;
    }
  }
}

// 建物の 円を 通り抜けない (主人公と 同じ 回り込み。目標へ 近づく 側へ 滑り、
// 出るまで 向きを 固定して 揺り返しない)。I05 3周目。
function workerAvoidSolids(dt) {
  for (const w of workers) {
    let touched = false;
    for (const c of W_SOLIDS) {
      const ox = w.x - c.x, oz = w.z - c.z;
      const d = Math.hypot(ox, oz);
      if (d >= c.r || d <= 0.001) continue;
      touched = true;
      const nx = ox / d, nz = oz / d;
      if (w.spin === 0) {
        // 最初に 触れた時: 目標へ 近づく 側 (遠ざかる 側へ 滑らない) を 決める
        const ax = w.tx - c.x, az = w.tz - c.z;
        const cross = nx * az - nz * ax;
        w.spin = cross >= 0 ? -1 : 1;
      }
      const ang = w.spin * (2.4 / c.r) * dt;
      const cos = Math.cos(ang), sin = Math.sin(ang);
      w.x = c.x + (nx * cos - nz * sin) * c.r;
      w.z = c.z + (nx * sin + nz * cos) * c.r;
    }
    if (!touched) w.spin = 0;
  }
}

function updateWorkers(dt) {
  if (S.phase !== 'play') return;
  for (const w of workers) {
    w.spawnT += dt;
    if (w.celebT > 0) w.celebT -= dt; // I05 4周目: 雇ったての 祝い が 収まる
    w.moving = false;
    w.work = null;
    if (w.type === 'lumber') lumberJob(w, dt);
    else if (w.type === 'rancher') rancherJob(w, dt);
    else if (w.type === 'cook') cookJob(w, dt);
    else sellerJob(w, dt);
    if (w.work) w.workT += dt; else w.workT = 0;
    // 目標地点へ歩く
    const dx = w.tx - w.x, dz = w.tz - w.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.08) {
      const sp = CFG.workerSpeed * dt;
      if (sp >= d) { w.x = w.tx; w.z = w.tz; }
      else { w.x += (dx / d) * sp; w.z += (dz / d) * sp; }
      w.facing = Math.atan2(dx, dz);
      w.walkT += dt * 9;
      w.moving = true;
    }
    w.bounce = w.moving ? Math.abs(Math.sin(w.walkT)) * 0.07 : 0;
    // 歩きの 強さを なめらかに (とまると すぐ カット せず 0 へ。主人公の gaitK と 同じ)
    w.gaitK += ((w.moving ? 1 : 0) - w.gaitK) * Math.min(1, dt * 9);
    if (!w.moving && w.gaitK < 0.002) w.gaitK = 0;
  }
  // 歩いた後: 重なりを 分けて、建物の 上を 通らない (I05 3周目)
  refreshWorkerSolids();
  workerSeparate();
  workerAvoidSolids(dt);
}

// 雇った人の描画 (InstancedMesh の行列を更新)。
// 立ち止まって働く動き: 切る (おを 振る)・集める/降ろす (かがむ)・かまどの前 (かき混ぜる)・店の台 (盆を 差し出す)。
function updateWorkerMeshes() {
  const n = workers.length;
  let carryW = 0, carryM = 0, carryD = 0;
  for (let i = 0; i < n; i++) {
    const w = workers[i];
    // I05 4周目: 雇ったての 嬉しさ — 3 回 小さい 跳ね + 1 回 回り (1.1 秒で のろのろ 収まる)
    const cel = w.celebT > 0 ? Math.min(1, w.celebT / W_CELEB) : 0;
    const hop = cel > 0 ? Math.abs(Math.sin((1 - cel) * Math.PI * 3)) * 0.17 * cel : 0;
    const g = w.gaitK; // 歩きの 強さ (0〜1)。しごとの 動きにも 合わせる
    const b = Math.abs(Math.sin(w.walkT)) * 0.07 * g + hop;
    const f = w.facing + (cel > 0 ? (1 - cel) * Math.PI * 2 : 0);
    const cf = Math.cos(f), sf = Math.sin(f); // まえ = (sf, cf)・みぎ = (cf, -sf)
    const work = w.work, wt = w.workT;
    // 働く時の かがみ (集める/降ろす) と ゆれ (かき混ぜる/差し出す)
    let bend = 0, sway = 0;
    if (work === 'collect' || work === 'deposit') bend = 0.5 + 0.5 * Math.sin(wt * 6);
    else if (work === 'cook') sway = Math.sin(wt * 7);
    else if (work === 'sell') sway = Math.sin(wt * 5);
    // 切る: おのが 下りた 直後 (ph 0.62〜0.8) に からだも ぐっと 沈む
    // (おのと 木くずと 同期した「ガツン」が からだまで 読める。I16 3周目)
    let chopHit = 0;
    if (work === 'chop') {
      const ph = (wt * 2.2) % 1;
      if (ph >= 0.62 && ph < 0.8) chopHit = 1 - (ph - 0.62) / 0.18;
    }
    // 立ち止まって 働かない間の 呼吸 (很小さな 上下。明滅ではなく のどかな ゆらぎ)
    const idle = !w.moving && !work;
    const br = idle ? (Math.sin(animT * 2.1 + w.breath) + 1) * 0.5 : 0;
    // 雇った 0.45 秒は 「ぽん」 (足を 中心に 全体が 縮んで 戻る)
    const pop = wPopScale(w.spawnT);
    const PX = x => w.x + (x - w.x) * pop;
    const PY = y => y * pop;
    const PZ = z => w.z + (z - w.z) * pop;
    // からだ: つぶれと びのび (着地で 少し つぶれる。主人公と 同じ) + 歩く向きへ 前傾
    const sq = (Math.abs(Math.sin(w.walkT)) - 0.5) * g;
    const bodyY = 0.52 + b - bend * 0.1 + br * 0.012 - chopHit * 0.03;
    const bodySY = 1 - bend * 0.12 - sq * 0.035 + br * 0.025 - chopHit * 0.05;
    const bodySX = 1 + sq * 0.025 + chopHit * 0.03;
    const lean = 0.06 * g + (work === 'cook' ? 0.1 : 0) + bend * 0.12 + chopHit * 0.1;
    wSet(wBodyIM, i, w.x, PY(bodyY), w.z, lean, f, 0, 'YXZ', bodySX * pop, bodySY * pop, pop);
    // あたま: 歩くと こざっくり 上下 + 働く時 前にかがめる/うなずく
    const headY = bodyY + 0.46 * bodySY + br * 0.012 + Math.sin(w.walkT * 2) * 0.018 * g;
    let headRX = lean * 0.5;
    if (work === 'sell') headRX = 0.08 + sway * 0.16;
    else if (work === 'cook') headRX = 0.18 + sway * 0.04;
    else if (work === 'chop') headRX = 0.06 + chopHit * 0.25; // おのと 一緒に 首も 沈む
    else if (work === 'collect' || work === 'deposit') headRX = lean * 0.5 + bend * 0.35; // かがみ込みで 深く うなずく
    // 立ち止まって 働かない時は のろのろ 見回す (少しの 生命感。I16 3周目)
    const headRY = idle ? f + Math.sin(animT * 0.6 + w.breath) * 0.45 : f;
    wSet(wHeadIM, i, w.x, PY(headY), w.z, headRX, headRY, 0, 'YXZ', pop, pop, pop);
    // め (あたまの まえ。主人公と 見分けがつく 目)
    wSet(wEyeIM, i * 2, PX(w.x + sf * 0.24 + cf * 0.1), PY(headY + 0.06), PZ(w.z + cf * 0.24 - sf * 0.1), 0, 0, 0, 'XYZ', pop, pop, pop);
    wSet(wEyeIM, i * 2 + 1, PX(w.x + sf * 0.24 - cf * 0.1), PY(headY + 0.06), PZ(w.z + cf * 0.24 + sf * 0.1), 0, 0, 0, 'XYZ', pop, pop, pop);
    // 帽子 (しごとごとに 形が 4 種。主人公の 丸帽+マフラーと 見分ける。I16 3周目)
    // きる人=すいコーン帽+つば・世話=広平たい 麦わら帽子・加工=白いchef帽・売る=ぺったこな 帽子
    if (w.type === 'cook') {
      wSet(wHatToppeIM, i, w.x, PY(headY + 0.27), w.z, 0, f, 0, 'YXZ', pop, pop, pop);
      wSet(wHatIM, i, w.x, -50, w.z);
      wSet(wBrimIM, i, w.x, -50, w.z);
      wSet(wHatCapIM, i, w.x, -50, w.z);
    } else if (w.type === 'seller') {
      wSet(wHatCapIM, i, w.x, PY(headY + 0.16), w.z, 0, f, 0, 'YXZ', pop, pop * 0.5, pop);
      wSet(wBrimIM, i, w.x, PY(headY + 0.09), w.z, Math.PI / 2, f, 0, 'YXZ', pop * 0.85, pop * 0.85, pop);
      wSet(wHatIM, i, w.x, -50, w.z);
      wSet(wHatToppeIM, i, w.x, -50, w.z);
    } else {
      const brimS = w.type === 'rancher' ? 1.3 : 1.05;
      const hatSY = w.type === 'rancher' ? 0.75 : 1;
      wSet(wHatIM, i, w.x, PY(headY + 0.2), w.z, 0, f, 0, 'YXZ', pop, pop * hatSY, pop);
      wSet(wBrimIM, i, w.x, PY(headY + 0.1), w.z, Math.PI / 2, f, 0, 'YXZ', pop * brimS, pop * brimS, pop);
      wSet(wHatToppeIM, i, w.x, -50, w.z);
      wSet(wHatCapIM, i, w.x, -50, w.z);
    }
    // あし (あるくと 交互に 前に 出す。歩きの 強さに 合わせて)
    const stride = Math.sin(w.walkT) * 0.14 * g;
    const liftL = Math.max(0, Math.sin(w.walkT)) * 0.06 * g;
    const liftR = Math.max(0, -Math.sin(w.walkT)) * 0.06 * g;
    wSet(wFootIM, i * 2, PX(w.x - cf * 0.15 + sf * (0.05 + stride)), PY(0.1 + liftL + hop), PZ(w.z + sf * 0.15 + cf * (0.05 + stride)), 0, 0, 0, 'XYZ', pop, pop, pop);
    wSet(wFootIM, i * 2 + 1, PX(w.x + cf * 0.15 + sf * (0.05 - stride)), PY(0.1 + liftR + hop), PZ(w.z - sf * 0.15 + cf * (0.05 - stride)), 0, 0, 0, 'XYZ', pop, pop, pop);
    // 足元の 埃: 片足が 地面に つく時 ちいさな 粉が 立つ (歩みの 重さ。主人公と 同じ。I16 3周目)
    const sinWt = Math.sin(w.walkT);
    if (g > 0.5 && w.lastStepSin * sinWt < 0 && Math.random() < 0.45) {
      spawnStepPuff(w.x, 0.06, w.z, 1);
    }
    w.lastStepSin = sinWt;
    // 道具 (しごとごとに 違う。手元から 働く形に 動く)
    const handX = w.x + cf * 0.44 + sf * 0.12, handZ = w.z - sf * 0.44 + cf * 0.12;
    let toolX = handX, toolY = 0.55 + b, toolZ = handZ, a = -0.15;
    if (work === 'chop') {
      // おを振る (ゆっくり 上げ → 速く 下ろす。主人公と 同じ振り)
      const ph = (wt * 2.2) % 1;
      a = ph < 0.62 ? -0.3 - (ph / 0.62) * 1.25 : -1.55 + ((ph - 0.62) / 0.38) * 2.15;
      const shX = w.x + cf * 0.36 + sf * 0.05, shZ = w.z - sf * 0.36 + cf * 0.05;
      const L = 0.28;
      toolX = shX + sf * Math.sin(a) * L; toolZ = shZ + cf * Math.sin(a) * L;
      toolY = 0.78 + b + Math.cos(a) * L;
    } else if (work === 'collect' || work === 'deposit') {
      // かがんで 集める/降ろす (道具を 地面の 方に)
      a = 0.7 + bend * 0.5;
      const L = 0.22;
      toolX = handX + sf * Math.sin(a) * L; toolZ = handZ + cf * Math.sin(a) * L;
      toolY = 0.5 + b - bend * 0.08 + Math.cos(a) * L;
    } else if (work === 'cook') {
      // かまどの前で かき混ぜる (先が 円で 動く)
      a = 0.3;
      toolX = handX + sf * 0.16 + cf * Math.cos(wt * 7) * 0.1;
      toolZ = handZ + cf * 0.16 - sf * Math.cos(wt * 7) * 0.1;
      toolY = 0.6 + b + sway * 0.02;
    } else if (work === 'sell') {
      // 店の台で 盆を 差し出す (上下に)
      a = -0.25;
      toolX = handX + sf * 0.16; toolZ = handZ + cf * 0.16;
      toolY = 0.62 + b + sway * 0.05;
    } else if (w.moving) {
      toolY = 0.55 + b + Math.sin(w.walkT) * 0.03;
    }
    const dirY = Math.cos(a), dirF = Math.sin(a); // 道具の 上 direction
    const tools = wToolIMs[w.type];
    wSet(tools.handle, i, PX(toolX), PY(toolY), PZ(toolZ), a, f, 0, 'YXZ', pop, pop, pop);
    const ho = W_TOOLS[w.type].headOff;
    wSet(tools.head, i, PX(toolX + sf * dirF * ho), PY(toolY + dirY * ho), PZ(toolZ + cf * dirF * ho), a, f, 0, 'YXZ', pop, pop, pop);
    // 他の 仕事の 道具は 隠す
    for (const t in wToolIMs) {
      if (t === w.type) continue;
      wSet(wToolIMs[t].handle, i, w.x, -50, w.z);
      wSet(wToolIMs[t].head, i, w.x, -50, w.z);
    }
    // 腕 (歩く時 足と 逆に 振れる。働く時 道具の 元に 伸びる。
    // 立ち止まりは からだの 横に 下げて 呼吸と 一緒に ゆらり)
    const armSw = Math.sin(w.walkT + Math.PI) * 0.4 * g;
    for (let s = 0; s < 2; s++) {
      const side = s === 0 ? -1 : 1;
      let ax, ay, az, arx;
      if (work) {
        // 道具を 持つ (道具の 手元がわに 寄せて 同じ 傾き)
        ax = toolX + cf * 0.09 * side; az = toolZ - sf * 0.09 * side;
        ay = toolY + 0.1; arx = a;
      } else {
        ax = w.x + cf * 0.36 * side; az = w.z - sf * 0.36 * side;
        ay = 0.6 + b + br * 0.01;
        arx = armSw * side + (idle ? Math.sin(animT * 2.1 + w.breath + s * 1.3) * 0.05 : 0);
      }
      wSet(wArmIM, i * 2 + s, PX(ax), PY(ay), PZ(az), arx, f, 0, 'YXZ', pop, pop, pop);
    }
    // 荷物 (背中に 積んで歩く。しごとごとに 形と色が違う: 木材=短冊・肉=塊・料理=皿)
    const cn = Math.min(w.carry, W_CARRY_MAX);
    for (let k = 0; k < cn; k++) {
      const swayK = Math.sin(w.walkT * 0.9 - k * 0.3) * 0.06 * g;
      const bx = PX(w.x - sf * 0.44), bz = PZ(w.z - cf * 0.44);
      const by = PY(0.55 + b * 0.8 + k * 0.13);
      if (w.def.carry === 'meat') {
        wSet(wCarryMeatIM, carryM, bx, by, bz, 0, f, swayK, 'YXZ', pop, pop * 0.72, pop);
        carryM++;
      } else if (w.def.carry === 'dish') {
        wSet(wCarryDishIM, carryD, bx, by, bz, 0, f, swayK, 'YXZ', pop, pop, pop);
        carryD++;
      } else {
        wSet(wCarryIM, carryW, bx, by, bz, 0, f, swayK, 'YXZ', pop, pop, pop);
        wCarryIM.setColorAt(carryW, _wcol.setHex(w.def.carryColor));
        carryW++;
      }
    }
  }
  wBodyIM.count = n; wHeadIM.count = n; wHatIM.count = n; wBrimIM.count = n;
  wHatToppeIM.count = n; wHatCapIM.count = n;
  wEyeIM.count = n * 2; wFootIM.count = n * 2; wArmIM.count = n * 2;
  wCarryIM.count = carryW; wCarryMeatIM.count = carryM; wCarryDishIM.count = carryD;
  for (const im of wIMs) im.instanceMatrix.needsUpdate = true;
  if (wCarryIM.instanceColor) wCarryIM.instanceColor.needsUpdate = true;
  for (const t in wToolIMs) {
    wToolIMs[t].handle.count = n;
    wToolIMs[t].head.count = n;
    wToolIMs[t].handle.instanceMatrix.needsUpdate = true;
    wToolIMs[t].head.instanceMatrix.needsUpdate = true;
  }
}

// 雇う場所への支払い: 上に立つと お金が弧を描いて飛び、届いた分だけ 雇える
function spawnFlyCoin(from, to, onArrive) {
  spawnFly('coin', from, to, onArrive, 0.5);
  flyers[flyers.length - 1].spinX = 15; // コインは ひっくり返りながら (I12 2周目)
}

function updateHire(dt) {
  if (S.phase !== 'play') return;
  for (const s of spots) {
    if (s.kind !== 'pad' || s.group !== 'hire' || !s.open || s.done) continue;
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (d > s.r || S.money <= 0 || s.haveMoney >= s.needMoney) { s.payT = 0; continue; }
    s.payT -= dt;
    // 飛んでいるコインも数えて、必要な額より多く払わない (広げる物と同じ)
    while (s.payT <= 0 && S.money > 0 && s.haveMoney + (s.pendingCoins || 0) < s.needMoney) {
      s.payT += CFG.payInterval;
      S.money--;
      s.pendingCoins = (s.pendingCoins || 0) + 1;
      const from = new THREE.Vector3(player.x, 1.0, player.z);
      const to = new THREE.Vector3(s.x, 0.5, s.z);
      flyPadCoin(from, to, () => {
        s.pendingCoins = Math.max(0, (s.pendingCoins || 1) - 1);
        s.haveMoney++;
        padLanded(s);
        if (s.haveMoney >= s.needMoney && !s.done) completeHire(s);
      });
    }
  }
}

// 雇った人の 見た目 (I16 2周目) の 試し用の 状態。debug は 6 キー 規約の まま (named export)。
export function workerVisualState() {
  return {
    n: workers.length,
    gaitK: workers.map(w => w.gaitK),
    pos: workers.map(w => [Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100]),
    arms: wArmIM.count,
    brim: wBrimIM.count,
    toppe: wHatToppeIM.count,
    cap: wHatCapIM.count,
    works: workers.map(w => w.work),
    carryWood: wCarryIM.count,
    carryMeat: wCarryMeatIM.count,
    carryDish: wCarryDishIM.count,
  };
}

// 雇った人の 試し用の 状態 (debug の 6 キー 規約の まま。named export)
export function hireVisualState() {
  return {
    workers: workers.length,
    popping: workers.reduce((n, w) => n + (w.spawnT < W_POP ? 1 : 0), 0),
    celeb: workers.reduce((n, w) => n + (w.celebT > 0 ? 1 : 0), 0), // I05 4周目: 祝いの 最中
    // I05 4周目: 雇う場所ごとの 旗の 数 (立つ 旗 / 3) と 柱の 見え方
    hireFlags: spots.filter(s => s.group === 'hire' && s.flags)
      .map(s => s.flags.pennants.reduce((n, p) => n + (p.visible ? 1 : 0), 0)),
    flagsVisible: spots.filter(s => s.group === 'hire' && s.flags && s.flags.grp.visible).length,
    first: workers.length ? { x: workers[0].x, z: workers[0].z, spawnT: workers[0].spawnT } : null,
    flyers: flyers.length,
    woodPileShown: woodPile.children.length,
  };
}

function completeHire(s) {
  if (s.done) return; // 飛んでいる コインが 届いても 雇えすぎない
  const type = s.what.slice('hire:'.length);
  s.count++;
  S.workers[type]++;
  const w = spawnWorker(type, false, s.x, s.z); // 印の上に 「ぽん」で 現れる
  if (w) w.celebT = W_CELEB; // I05 4周目: 雇ったては 跳ねて 回る (嬉しさ)
  spawnDust(s.x, s.z);
  spawnExpandSparkles(s.x, s.z); // I05 4周目: 雇ったのを 祝う 金の きらめき (広げるの と 同じ プール)
  // I05 4周目: 進みの 旗が 1 枚 「ぽん」で 立つ (雇った人 と 同じ色)
  if (s.flags && s.flags.pennants[s.count - 1]) {
    const pen = s.flags.pennants[s.count - 1];
    pen.visible = true;
    pen.scale.setScalar(0.01);
    popAnims.push({ mesh: pen, t: 0 });
  }
  sHire(s.x, s.z);
  if (s.count >= CFG.hireMax) {
    s.done = true;
    if (s.sign) s.sign.visible = false;
  } else {
    // 2 人目からは高い
    s.needMoney = CFG.hireBase + s.count * CFG.hireStep;
    s.haveMoney = 0;
  }
  saveGame(); // 雇った時に保存
}

// ================= 主人公トト =================
const player = { x: 0, z: 3, moving: false, walkPhase: 0, facing: 0 };
const pv = { x: 0, z: 0 }; // いまの 速さ (加速と 止まりは このなめらかな 値で)
const playerGroup = new THREE.Group();
const bodyGroup = new THREE.Group();
const carryStack = new THREE.Group();
let axeGroup = null;
let choppingNow = false;
let chopSwingT = 0;
// 続けて切ると少し速くなる (_combo: 直近 3 秒の 間に 切った 本数。最大 25% 速い)
let chopCombo = 0, chopComboT = 0;
function chopTimeNow() { return CFG.chopTime * (1 - Math.min(chopCombo, 5) * 0.05); }
// 試し用 (I24 2周目): 「続けて切ると速く」の リズムの状態。
export function comboState() { return { combo: chopCombo, comboT: chopComboT, chopTime: chopTimeNow() }; }
// 試し用 (I24 2周目): 気持ちよさ 4 つ (リズム/大批量的 降ろし/金色の 木/大口の 客) の 状態。
export function funVisualState() {
  return {
    combo: chopCombo,
    chopTime: chopTimeNow(),
    ring: comboRingIM.count, // I24 3周目: 連切の リズムの 輪
    sparkles: particles.filter(p => p.kind === 'sparkle' && p.life > 0).length, // I24 3周目: 金の きらめき
    goldmotes: particles.filter(p => p.kind === 'goldmote' && p.life > 0).length,
    goldGlow: goldGlowIM.count,
    bags: custBagIM.count,
    bigCustomers: customers.filter(c => c.big && c.state !== 'leaving').length,
    celeb: customers.filter(c => c.celebT > 0).length,
    dust: particles.filter(p => p.kind === 'dust' && p.life > 0).length,
  };
}
let footL = null, footR = null, armL = null, armR = null;
let footMat = null, axeBlade = null, axeBladeMat = null; // 上げの 見た目用 (I27)
let scarfTail = null, cheekL = null, cheekR = null, noseM = null, hatLeafM = null; // かおの  parts (I09 2周目)
let browL = null, browR = null; // まゆげ (I09 3周目)
let backGear = null; // 背中の あつめっぺと ひも (I09 2周目)
let gaitK = 0; // 歩きの 強さ (0〜1)。とまると なめらかに 0 へ (I09 2周目)
let breathT = 0; // とまった時の 呼吸の 時間 (I09 3周目)
let lastStepSin = 0; // 足元の 埃: 前のコマの sin(歩幅) (I09 3周目)
let shoeDashT = 0; // はしる くつ: 走ると 足後ろへ 埃が 流れる 間隔 (I27 3周目)
let carryStackTilt = 0; // 荷物の かたまり 全体の 傾き (I09 3周目)
let playerJoyT = 0; // コインが 着いた時 小さい 跳ね (I04 3周目)
{
  const bodyMat = clothBodyMat;
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.45, 14, 12), bodyMat);
  body.position.y = 0.55; body.castShadow = true;
  const hatMat = clothHatMat;
  const hatTop = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), hatMat);
  hatTop.position.y = 0.88; hatTop.castShadow = true;
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.05, 14), hatMat);
  brim.position.y = 0.88;
  // 帽子の 葉 (こもれび村の しるし。I09 2周目)
  hatLeafM = new THREE.Mesh(new THREE.SphereGeometry(0.09, 7, 6),
    new THREE.MeshStandardMaterial({ color: 0x5cbf63, roughness: 0.85 }));
  hatLeafM.position.set(0.24, 1.1, 0.03);
  hatLeafM.scale.set(0.5, 0.22, 1);
  hatLeafM.rotation.set(0.3, 0.4, -0.5);
  hatLeafM.castShadow = true;
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x33261a, roughness: 0.6 });
  const eyeGeo = new THREE.SphereGeometry(0.05, 6, 6);
  const e1 = new THREE.Mesh(eyeGeo, eyeMat); e1.position.set(-0.14, 0.62, 0.4);
  const e2 = new THREE.Mesh(eyeGeo, eyeMat); e2.position.set(0.14, 0.62, 0.4);
  // ほっぺと はな (一目で 主人公と分かる かお。I09 2周目)
  const cheekMat = new THREE.MeshStandardMaterial({ color: 0xf2a08c, roughness: 0.9 });
  const cheekGeo = new THREE.SphereGeometry(0.06, 7, 6);
  cheekL = new THREE.Mesh(cheekGeo, cheekMat);
  cheekL.position.set(-0.22, 0.52, 0.37); cheekL.scale.set(1, 0.62, 0.55);
  cheekR = new THREE.Mesh(cheekGeo, cheekMat);
  cheekR.position.set(0.22, 0.52, 0.37); cheekR.scale.set(1, 0.62, 0.55);
  noseM = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6),
    new THREE.MeshStandardMaterial({ color: 0xe8a86e, roughness: 0.8 }));
  noseM.position.set(0, 0.56, 0.44);
  // まゆげ (かおの 表情を はっきり。I09 3周目)
  const browMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2b, roughness: 0.9 });
  const browGeo = new THREE.BoxGeometry(0.09, 0.024, 0.03);
  browL = new THREE.Mesh(browGeo, browMat);
  browL.position.set(-0.14, 0.73, 0.39); browL.rotation.z = 0.18;
  browR = new THREE.Mesh(browGeo, browMat);
  browR.position.set(0.14, 0.73, 0.39); browR.rotation.z = -0.18;
  footMat = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 });
  const footGeo = new THREE.SphereGeometry(0.12, 8, 6);
  footL = new THREE.Mesh(footGeo, footMat); footL.position.set(-0.16, 0.12, 0.05);
  footR = new THREE.Mesh(footGeo, footMat); footR.position.set(0.16, 0.12, 0.05);
  // 腕 (歩くとき 交互に振れる)
  const armMat = new THREE.MeshStandardMaterial({ color: 0xe8d2a8, roughness: 0.9 });
  const armGeo = new THREE.SphereGeometry(0.1, 8, 6);
  armL = new THREE.Mesh(armGeo, armMat); armL.position.set(-0.42, 0.5, 0.1);
  armR = new THREE.Mesh(armGeo, armMat); armR.position.set(0.4, 0.46, 0.12);
  // マフラー (一目で主人公と分かる赤)
  const scarfMat = clothScarfMat;
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.085, 8, 14), scarfMat);
  scarf.position.y = 0.84; scarf.rotation.x = Math.PI / 2; scarf.castShadow = true;
  scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.3, 0.05), scarfMat);
  scarfTail.position.set(0.15, 0.64, -0.28);
  scarfTail.rotation.set(0.25, 0, 0.2);
  scarfTail.castShadow = true;
  // おの (右手)
  axeGroup = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 6), trunkMat);
  handle.position.y = 0.1;
  axeBladeMat = new THREE.MeshStandardMaterial({ color: COLORS.blade, roughness: 0.4, metalness: 0.4 });
  const blade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.16, 0.2), axeBladeMat);
  axeBlade = blade;
  blade.position.set(0, 0.36, 0.08);
  axeGroup.add(handle, blade);
  axeGroup.position.set(0.42, 0.5, 0.1);
  axeGroup.rotation.z = -0.3;
  // 背中の あつめっぺと ひも (荷物を のせる 板。かごの 上げで 隠れる。I09 2周目)
  backGear = new THREE.Group();
  const backMat = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.46, 0.045),
    new THREE.MeshStandardMaterial({ color: 0xc89b62, map: texWeave, roughness: 1 }));
  backMat.position.set(0, 0.62, -0.52);
  backMat.rotation.x = 0.12;
  backMat.castShadow = true;
  const strapMat2 = new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 });
  const strapGeo2 = new THREE.BoxGeometry(0.045, 0.26, 0.03);
  const strapL2 = new THREE.Mesh(strapGeo2, strapMat2); strapL2.position.set(-0.21, 0.62, -0.5);
  const strapR2 = new THREE.Mesh(strapGeo2, strapMat2); strapR2.position.set(0.21, 0.62, -0.5);
  backGear.add(backMat, strapL2, strapR2);
  // 背中の荷物
  carryStack.position.set(0, 0.62, -0.4);
  bodyGroup.add(body, hatTop, brim, hatLeafM, e1, e2, cheekL, cheekR, noseM, browL, browR,
    footL, footR, armL, armR, scarf, scarfTail, axeGroup, backGear, carryStack);
  playerGroup.add(bodyGroup);
  playerGroup.position.set(player.x, 0, player.z);
  scene.add(playerGroup);
}

// ================= 上げ (I27): かご・くつ・おの =================
// 上げる場所で お金を払うと 上がる (group: 'upgrade'・completePad から 呼ばれる)。
// 効果: carryMax 10→16 / playerSpeed 4.2→5.2 / chopTime 1.1→0.8。
// 見た目も 少し変わる: 背中に かご・青い くつ (白い 靴底)・金の おの。
// 開き直した時は pop=false (建ち上がる ぽんを 見せない)。
let basketGrp = null, shoesDone = false, axeDone = false;
function applyBasket(pop) {
  CFG.carryMax = 16;
  if (basketGrp) return;
  basketGrp = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.2, 0.34, 12),
    new THREE.MeshStandardMaterial({ color: 0xc89b62, map: texWeave, roughness: 1 }));
  b.castShadow = true;
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 12),
    new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 }));
  rim.position.y = 0.17;
  // 织りの バンド (中ほどに 1 周。かごらしい 形に。I27 2周目)
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.028, 6, 14),
    new THREE.MeshStandardMaterial({ color: 0x8a5a33, roughness: 1 }));
  band.position.y = -0.02; band.rotation.x = Math.PI / 2;
  basketGrp.add(b, rim, band);
  basketGrp.position.set(0, 0.5, -0.42);
  bodyGroup.add(basketGrp);
  if (backGear) backGear.visible = false; // かごが 背中の いちになる (I09 2周目)
  carryStack.position.y = 0.74; // 荷物は かごの ふちに 座る (I09 2周目)
  if (pop) { basketGrp.scale.setScalar(0.01); popAnims.push({ mesh: basketGrp, t: 0 }); }
}
function applyShoes(pop) {
  CFG.playerSpeed = 5.2;
  if (shoesDone) return;
  shoesDone = true;
  setMatColor(footMat, 0x4a7fd0); // 青い くつ
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xf7f3ea, roughness: 0.9 });
  for (const f of [footL, footR]) {
    if (!f) continue;
    f.scale.setScalar(1.15);
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.3), soleMat);
    sole.position.y = -0.09;
    // くつひも (クリーム色。靴底とは 少し 色が違う。I27 2周目)
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.035, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfdf3dd, roughness: 0.9 }));
    lace.position.set(0, 0.06, 0.09);
    f.add(sole, lace);
    if (pop) {
      sole.scale.setScalar(0.01); popAnims.push({ mesh: sole, t: 0 });
      lace.scale.setScalar(0.01); popAnims.push({ mesh: lace, t: 0 });
    }
  }
}
function applyAxe(pop) {
  CFG.chopTime = 0.8;
  if (axeDone) return;
  axeDone = true;
  if (axeBladeMat) { setMatColor(axeBladeMat, 0xf4c445); axeBladeMat.roughness = 0.3; axeBladeMat.metalness = 0.55; }
  if (axeBlade) axeBlade.scale.set(1.3, 1.2, 1.25);
  if (axeGroup) {
    // 柄の 継ぎめに 金の バンド (よいおのの しるし。I27 2周目)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 8),
      new THREE.MeshStandardMaterial({ color: 0xf4c445, roughness: 0.35, metalness: 0.5 }));
    band.position.y = 0.27;
    axeGroup.add(band);
    if (pop) { band.scale.setScalar(0.01); popAnims.push({ mesh: band, t: 0 }); }
  }
  if (pop && axeGroup) { axeGroup.scale.setScalar(0.01); popAnims.push({ mesh: axeGroup, t: 0 }); }
}
const carryLogGeo = new THREE.BoxGeometry(0.36, 0.12, 0.12);
const carryLogMat = new THREE.MeshStandardMaterial({ map: texLogA, roughness: 1 });
// 背中の荷物は InstancedMesh (I21 2周目): 品物ごとの Object3D は 持たない。
// 木材は 山と同じ 3色の 木目 (材料ごとに IM を 1 つずつ)、肉は 塊+結び目、
// 料理は 皿+具+添え物。行列は updateCarryMatrices が 毎フレーム 書く
// (updatePlayer から 呼ばれる。揺れと ぽん も ここで 計算する)。
const CARRY_CAP = 16;
const carryLogIMs = PILE_LOG_MATS.map(m => new THREE.InstancedMesh(carryLogGeo, m, CARRY_CAP));
const carryMeatIM = new THREE.InstancedMesh(meatGeo, meatMat, CARRY_CAP);
const carryMeatKnotIM = new THREE.InstancedMesh(meatKnotGeo, meatKnotMat, CARRY_CAP);
const carryPlateIM = new THREE.InstancedMesh(plateGeo, plateMat, CARRY_CAP);
const carryFoodIM = new THREE.InstancedMesh(foodGeo, foodMat, CARRY_CAP);
const carryGarnIM = new THREE.InstancedMesh(garnishGeo, garnishMat, CARRY_CAP);
const carryIMs = [...carryLogIMs, carryMeatIM, carryMeatKnotIM, carryPlateIM, carryFoodIM, carryGarnIM];
for (const im of carryIMs) {
  im.castShadow = true;
  im.frustumCulled = false;
  im.count = 0;
  im.visible = false;
  scene.add(im);
}
const carryItems = []; // { type, sub, ry, popT, y, rx, rz }
let carryKey = '';
function updateCarryStack() {
  // 木材 → 肉 → 料理 の順に 1 つずつ積み上がる (形で色が違う)。
  // 増えた分は 「ぽん」で 現れる (popT が 0 から 数え上がる)。
  // 台で 積んだ 肉は 飛んで 着くまで 背中に 見せない (meatVisPending。I02 3周目)。
  const mVis = Math.max(0, S.carry.meat - meatVisPending);
  // 作業台で 積んだ 料理は 飛んで 着くまで 背中に 見せない (dishVisPending。I03 4周目)。
  const dVis = Math.max(0, S.carry.dish - dishVisPending);
  const key = S.carry.wood + ',' + mVis + ',' + dVis;
  if (key === carryKey) return;
  const prev = carryItems.length; // 前に見えていた数 (この index 以降は 新しく増えた分)
  carryKey = key;
  carryItems.length = 0;
  let i = 0;
  const put = (type, sub) => {
    carryItems.push({ type, sub, ry: (i * 0.61) % 0.6 - 0.3, popT: i >= prev ? 0 : 1, y: i * 0.13, rx: 0, rz: 0 });
    i++;
  };
  for (let w = 0; w < S.carry.wood; w++) put('log', w % PILE_LOG_MATS.length);
  for (let w = 0; w < mVis; w++) put('meat', 0);
  for (let w = 0; w < dVis; w++) put('dish', 0);
}

// 背中の荷物の 行列を 書く (updatePlayer から 毎フレーム。I21 2周目)。
// world = playerGroup × bodyGroup × carryStack の ずれ × 品物の local
// (local = T(0,y,0) × Ry × Rx × Rz × S)。揺れと ぽん も ここで 計算する。
const _csmP = new THREE.Matrix4(), _csmB = new THREE.Matrix4(), _csmS = new THREE.Matrix4();
const _csmBase = new THREE.Matrix4(), _csmItem = new THREE.Matrix4(), _csmG = new THREE.Matrix4();
const _csmT = new THREE.Matrix4(), _csmW = new THREE.Matrix4();
const _csmPos = new THREE.Vector3(), _csmOne = new THREE.Vector3(1, 1, 1);
const _csmQ = new THREE.Quaternion(), _csmE = new THREE.Euler();
function updateCarryMatrices(dt, wp, swayAmp) {
  _csmPos.set(player.x, 0, player.z);
  _csmQ.setFromEuler(_csmE.set(0, playerGroup.rotation.y, 0));
  _csmP.compose(_csmPos, _csmQ, _csmOne);
  _csmPos.set(0, bodyGroup.position.y, 0);
  _csmQ.setFromEuler(_csmE.set(bodyGroup.rotation.x, 0, bodyGroup.rotation.z));
  _csmB.compose(_csmPos, _csmQ, bodyGroup.scale);
  _csmBase.multiplyMatrices(_csmP, _csmB);
  _csmS.makeTranslation(0, carryStack.position.y, -0.4);
  // かたまり 全体が からだの 重さで 少し遅れて 揺れる (I09 3周目):
  // 全体が 傾いて 横に ずれ、その 上で 品物 1 つずつが 揺れる
  carryStackTilt = Math.sin(wp * 0.9 - 1.1) * 0.055 * swayAmp;
  const stackShift = Math.sin(wp * 0.9 - 1.3) * 0.03 * swayAmp;
  _csmT.makeRotationZ(carryStackTilt);
  _csmS.multiplyMatrices(_csmS, _csmT);
  _csmT.makeTranslation(stackShift, 0, 0);
  _csmS.multiplyMatrices(_csmS, _csmT);
  _csmBase.multiplyMatrices(_csmBase, _csmS);
  const nLog = carryLogIMs.map(() => 0); // 木材は material ごとに 1 つずつ数える (I23 2周目: 4色)
  let nMeat = 0, nDish = 0;
  for (let i = 0; i < carryItems.length; i++) {
    const it = carryItems[i];
    const ph = wp * 0.9 - 0.7 - i * 0.3;
    let s = 1, wob = 0;
    if (it.popT < 1) {
      it.popT = Math.min(1, it.popT + dt);
      const k = it.popT;
      s = k < 0.6 ? k * 1.2 : 1.2 - ((k - 0.6) / 0.4) * 0.2;
      s = Math.max(0.01, s);
      wob = Math.sin(k * Math.PI * 2) * 0.09 * (1 - k); // ぽん の 揺れ (updatePopAnims と 同じ)
    }
    const rz = Math.sin(ph) * (0.05 + i * 0.014) * swayAmp + wob;
    const rx = Math.sin(ph + 0.9) * (0.03 + i * 0.01) * swayAmp;
    const y = i * 0.13 + Math.max(0, Math.sin(ph + 1.6)) * 0.024 * swayAmp;
    it.y = y; it.rx = rx; it.rz = rz;
    const sc = it.type === 'dish' ? s * 0.85 : s; // 料理は 元から 0.85 倍
    _csmItem.makeTranslation(0, y, 0);
    _csmT.makeRotationY(it.ry); _csmItem.multiplyMatrices(_csmItem, _csmT);
    _csmT.makeRotationX(rx); _csmItem.multiplyMatrices(_csmItem, _csmT);
    _csmT.makeRotationZ(rz); _csmItem.multiplyMatrices(_csmItem, _csmT);
    _csmT.makeScale(sc, sc, sc); _csmItem.multiplyMatrices(_csmItem, _csmT);
    _csmG.multiplyMatrices(_csmBase, _csmItem); // 品物の 世界行列
    if (it.type === 'log') {
      const idx = nLog[it.sub]++;
      if (idx < CARRY_CAP) carryLogIMs[it.sub].setMatrixAt(idx, _csmG);
    } else if (it.type === 'meat') {
      const idx = nMeat++;
      if (idx < CARRY_CAP) {
        _csmT.makeScale(1, 0.72, 0.85); _csmW.multiplyMatrices(_csmG, _csmT);
        carryMeatIM.setMatrixAt(idx, _csmW);
        _csmT.makeTranslation(0, 0.1, 0); _csmW.multiplyMatrices(_csmG, _csmT);
        carryMeatKnotIM.setMatrixAt(idx, _csmW);
      }
    } else {
      const idx = nDish++;
      if (idx < CARRY_CAP) {
        carryPlateIM.setMatrixAt(idx, _csmG);
        _csmT.makeTranslation(0, 0.06, 0); _csmW.multiplyMatrices(_csmG, _csmT);
        _csmS.makeScale(1, 0.7, 1); _csmW.multiplyMatrices(_csmW, _csmS);
        carryFoodIM.setMatrixAt(idx, _csmW);
        _csmT.makeTranslation(0.055, 0.1, 0.03); _csmW.multiplyMatrices(_csmG, _csmT);
        carryGarnIM.setMatrixAt(idx, _csmW);
      }
    }
  }
  carryLogIMs.forEach((im, k) => { im.count = Math.min(nLog[k], CARRY_CAP); });
  carryMeatIM.count = Math.min(nMeat, CARRY_CAP);
  carryMeatKnotIM.count = carryMeatIM.count;
  carryPlateIM.count = Math.min(nDish, CARRY_CAP);
  carryFoodIM.count = carryPlateIM.count;
  carryGarnIM.count = carryPlateIM.count;
  for (const im of carryIMs) {
    im.visible = im.count > 0; // 空の IMは 描かない (draw call に ならなくする)
    if (im.visible) im.instanceMatrix.needsUpdate = true;
  }
}

// ================= 村の life: 蝶と 鳥 (InstancedMesh が 1 個ずつで 1 draw call) =================
// 蝶: 空き地の 花と 花畑の道の上を ゆらゆら 飛ぶ。鳥: 空を 一直線に 滑って 渡る。
const butterflies = [];
let butterflyIM = null;
const birds = [];
let birdIM = null;
{
  const rng = mulberry32(777);
  const wingGeo = new THREE.PlaneGeometry(0.17, 0.12);
  wingGeo.rotateX(-Math.PI / 2);
  const wingMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const N = 10;
  butterflyIM = new THREE.InstancedMesh(wingGeo, wingMat, N * 2);
  butterflyIM.frustumCulled = false;
  const bc = new THREE.Color();
  const bColors = [0xffe08a, 0xffffff, 0xffa64d, 0xff9fb8, 0x9ecbff];
  for (let i = 0; i < N; i++) {
    let ax, az;
    if (i < 6) { const a = rng() * Math.PI * 2, r = 4 + rng() * 8; ax = Math.cos(a) * r; az = Math.sin(a) * r; }
    else { ax = -1.5 + rng() * 3; az = 9 + rng() * 4.5; } // 花畑の道の上
    butterflies.push({ ax, az, ph: rng() * 10, sp: 0.8 + rng() * 0.5, yaw: rng() * Math.PI * 2 });
    bc.setHex(bColors[i % bColors.length]);
    butterflyIM.setColorAt(i * 2, bc);
    butterflyIM.setColorAt(i * 2 + 1, bc);
  }
  if (butterflyIM.instanceColor) butterflyIM.instanceColor.needsUpdate = true;
  scene.add(butterflyIM);

  const bwingGeo = new THREE.PlaneGeometry(0.34, 0.13);
  bwingGeo.rotateX(-Math.PI / 2);
  const bwingMat = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  const BN = 3;
  birdIM = new THREE.InstancedMesh(bwingGeo, bwingMat, BN * 2);
  birdIM.frustumCulled = false;
  const birdColors = [0xf5f2ea, 0x8f959d, 0xf5f2ea];
  for (let i = 0; i < BN; i++) {
    birds.push({
      z: -16 + i * 13 + rng() * 5, y: 10.5 + rng() * 2.5,
      sp: 2.2 + rng() * 1.4, dir: i % 2 === 0 ? 1 : -1,
      x0: rng() * 96 - 48, ph: rng() * 10,
    });
    bc.setHex(birdColors[i]);
    birdIM.setColorAt(i * 2, bc);
    birdIM.setColorAt(i * 2 + 1, bc);
  }
  if (birdIM.instanceColor) birdIM.instanceColor.needsUpdate = true;
  scene.add(birdIM);
}

// 羽の 行列: T(位置)・Ry(向き)・Rz(はためき)・T(体の ずらし)
const _wlRy = new THREE.Matrix4(), _wlRz = new THREE.Matrix4(), _wlT = new THREE.Matrix4();
const _wlA = new THREE.Matrix4(), _wlB = new THREE.Matrix4(), _wlP = new THREE.Matrix4();
function setWingMatrix(im, i, x, y, z, yaw, flap, side, off) {
  _wlRy.makeRotationY(yaw);
  _wlRz.makeRotationZ(side * flap);
  _wlT.makeTranslation(side * off, 0, 0);
  _wlA.multiplyMatrices(_wlRy, _wlRz);
  _wlB.multiplyMatrices(_wlA, _wlT);
  _wlP.makeTranslation(x, y, z);
  _wlA.multiplyMatrices(_wlP, _wlB);
  im.setMatrixAt(i, _wlA);
}

const _bfP0 = { x: 0, y: 0, z: 0 }, _bfP1 = { x: 0, y: 0, z: 0 };
// I28 2周目: 時々 花に 止まる (uが 高い間 = 着地。smoothstepで なめらかに 切り替わる)
function butterflyLandK(b, t) {
  const u = Math.sin(t * 0.16 * b.sp + b.ph * 1.7);
  let k = (u - 0.55) / 0.3;
  k = k < 0 ? 0 : k > 1 ? 1 : k;
  return k * k * (3 - 2 * k);
}
function butterflyAt(b, t, o) {
  const k = butterflyLandK(b, t);
  const mv = 1 - k * 0.9; // 止まっている間は almost 動かない
  o.x = b.ax + (Math.sin(t * 0.7 * b.sp + b.ph) * 1.5 + Math.sin(t * 1.9 * b.sp + b.ph * 2.1) * 0.45) * mv;
  o.z = b.az + (Math.cos(t * 0.55 * b.sp + b.ph * 1.3) * 1.5 + Math.cos(t * 1.6 * b.sp + b.ph) * 0.45) * mv;
  const fly = 0.55 + Math.sin(t * 2.3 + b.ph) * 0.16;
  o.y = fly + (0.24 - fly) * k; // 止まると 花の 上 (低く) へ
}
function updateButterflies(dt) {
  for (let i = 0; i < butterflies.length; i++) {
    const b = butterflies[i];
    butterflyAt(b, animT, _bfP0);
    butterflyAt(b, animT + 0.06, _bfP1);
    let k = butterflyLandK(b, animT);
    // I28 3周目: 主人公が 近づくと 驚いて 远ざかる (少し 高く・速く 羽を 打つ)
    const dxp = _bfP0.x - player.x, dzp = _bfP0.z - player.z;
    const d2 = dxp * dxp + dzp * dzp;
    const target = d2 < 1.7 ? 1 : 0;
    b.flee = (b.flee || 0) + (target - (b.flee || 0)) * Math.min(1, dt * 2.2);
    if (b.flee > 0.02) {
      const d = Math.sqrt(d2) || 0.001;
      const push = b.flee * (1.35 - Math.min(d, 1.35)) * 1.4 + b.flee * 0.2;
      _bfP0.x += (dxp / d) * push;
      _bfP0.z += (dzp / d) * push;
      _bfP0.y += b.flee * 0.3;
      k *= 1 - b.flee; // 驚いている間は 着地しない
    }
    // 止まっている間は 向きを 変えない (その場で くるくと 見えたため)
    const dx = _bfP1.x - _bfP0.x, dz = _bfP1.z - _bfP0.z;
    if (k < 0.6 && b.flee < 0.4 && dx * dx + dz * dz > 1e-8) b.yaw = Math.atan2(-dz, dx);
    // I28 2周目: 止まると 羽は のどかに 小刻みに (飛ぶ時より ゆっくり・小さく)
    // I28 3周目: 驚いている間だけ 羽うちが 速くなる
    const flap = (0.25 + Math.sin(animT * (16 - k * 10 + b.flee * 10) + b.ph) * 0.75) * (1 - k * 0.88);
    setWingMatrix(butterflyIM, i * 2, _bfP0.x, _bfP0.y, _bfP0.z, b.yaw, flap, 1, 0.085);
    setWingMatrix(butterflyIM, i * 2 + 1, _bfP0.x, _bfP0.y, _bfP0.z, b.yaw, flap, -1, 0.085);
  }
  butterflyIM.instanceMatrix.needsUpdate = true;
}

function updateBirds() {
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    let x = b.x0 + b.dir * b.sp * animT;
    x = (((x + 48) % 96) + 96) % 96 - 48; // 世界の 端で 反対側へ
    const y = b.y + Math.sin(animT * 1.3 + b.ph) * 0.55;
    // I28 3周目: 通る 道が のろのろ 蛇行する (真正線では ない)
    const zz = b.z + Math.sin(animT * 0.18 + b.ph) * 1.4;
    // I28 2周目: 進行方向へのごく小的な  よれ (真正線では ない)
    const yaw = (b.dir > 0 ? Math.PI / 2 : -Math.PI / 2) + Math.sin(animT * 0.9 + b.ph) * 0.12;
    // I28 2周目: はためく⇔滑空の 巡り (少しはためいて、羽を 広げたまま 滑空する)
    const g = 0.5 + 0.5 * Math.sin(animT * 0.45 + b.ph * 2.0);
    const flap = (0.18 + Math.sin(animT * 7 + b.ph) * 0.5) * (0.2 + g * 0.8);
    setWingMatrix(birdIM, i * 2, x, y, zz, yaw, flap, 1, 0.17);
    setWingMatrix(birdIM, i * 2 + 1, x, y, zz, yaw, flap, -1, 0.17);
  }
  birdIM.instanceMatrix.needsUpdate = true;
}

// ================= 粒子 (木くず・土けむり) =================
const particles = [];
{
  const chipGeo = new THREE.BoxGeometry(0.07, 0.05, 0.05);
  const dustGeo = new THREE.SphereGeometry(0.12, 7, 6);
  for (let i = 0; i < 48; i++) {
    const chip = new THREE.Mesh(chipGeo, new THREE.MeshStandardMaterial({ color: 0xd9b071, roughness: 1, transparent: true }));
    chip.visible = false;
    scene.add(chip);
    particles.push({ mesh: chip, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'chip' });
  }
  for (let i = 0; i < 24; i++) {
    const d = new THREE.Mesh(dustGeo, new THREE.MeshStandardMaterial({ color: 0xcbb59a, roughness: 1, transparent: true }));
    d.visible = false;
    scene.add(d);
    particles.push({ mesh: d, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'dust' });
  }
  // 煙突の けむり (ゆっくり 昇って 広がり 消える。風に 流れる)
  const smokeGeo = new THREE.SphereGeometry(0.16, 7, 6);
  for (let i = 0; i < 14; i++) {
    const s = new THREE.Mesh(smokeGeo, new THREE.MeshStandardMaterial({ color: 0xe9e5df, roughness: 1, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'smoke' });
  }
  // なべの 湯気 (ちいさくて 白っぽく。早く 昇って すぐ 消える)
  const steamGeo = new THREE.SphereGeometry(0.07, 6, 5);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(steamGeo, new THREE.MeshStandardMaterial({ color: 0xf5f2ec, roughness: 1, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'steam' });
  }
  // コインが着いた時の きらめき (金の 小さい玉。上がって すぐ 消える)
  const sparkGeo = new THREE.SphereGeometry(0.05, 6, 5);
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(sparkGeo, new THREE.MeshStandardMaterial({ color: 0xffd76e, roughness: 0.4, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'sparkle' });
  }
  // かまどの 焚き火の 火の粉 (橙の 小さい玉。ゆっくり 昇って 消える)
  const emberGeo = new THREE.SphereGeometry(0.045, 6, 5);
  for (let i = 0; i < 8; i++) {
    const s = new THREE.Mesh(emberGeo, new THREE.MeshStandardMaterial({ color: 0xff9a4d, roughness: 0.6, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'ember' });
  }
  // 帰る客の 嬉しいうえに (うすい ピンクの 小さい玉。ゆらゆら 昇って 消える。I14 2周目)
  const joyGeo = new THREE.SphereGeometry(0.055, 6, 5);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(joyGeo, new THREE.MeshStandardMaterial({ color: 0xff9db8, roughness: 0.6, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'joy', seed: 0 });
  }
  // かじかじの 草のかけら (緑の 小さい玉。はねて 落ちて 消える。I13 2周目)
  const biteGeo = new THREE.SphereGeometry(0.045, 6, 5);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(biteGeo, new THREE.MeshStandardMaterial({ color: 0x8fd05f, roughness: 1, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'bite' });
  }
  // 落ち葉 (平たい 小さい玉。揺れながら 降りて 回る。I11 2周目)
  const fallLeafGeo = new THREE.SphereGeometry(0.06, 6, 5);
  for (let i = 0; i < 16; i++) {
    const s = new THREE.Mesh(fallLeafGeo, new THREE.MeshStandardMaterial({ color: 0x5cbf63, roughness: 1, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'leaf', seed: 0 });
  }
  // 金色の 木の 光の 粉 (金の 小さい玉。ゆらゆら 昇って 消える。I24 2周目)
  const moteGeo = new THREE.SphereGeometry(0.045, 6, 5);
  for (let i = 0; i < 12; i++) {
    const s = new THREE.Mesh(moteGeo, new THREE.MeshStandardMaterial({ color: 0xffd76e, roughness: 0.5, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'goldmote', seed: 0 });
  }
  // 水車の 水はね (うすい 青の 小さい玉。はねて 落ちて 消える。I28 3周目)
  const dropGeo = new THREE.SphereGeometry(0.05, 6, 5);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(dropGeo, new THREE.MeshStandardMaterial({ color: 0xcfe8ff, roughness: 0.3, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'drop', seed: 0 });
  }
  // コインの 光の しっぽ (飞行の 道すじに 並んで 消える 金の 小さい玉。I04 4周目)
  const trailGeo = new THREE.SphereGeometry(0.04, 6, 5);
  for (let i = 0; i < 10; i++) {
    const s = new THREE.Mesh(trailGeo, new THREE.MeshStandardMaterial({ color: 0xffd76e, roughness: 0.4, transparent: true }));
    s.visible = false;
    scene.add(s);
    particles.push({ mesh: s, vel: new THREE.Vector3(), life: 0, max: 1, kind: 'cointrail', seed: 0 });
  }
}
function setParticleColor(p, color) {
  // 本物の three では material.color は Color (setHex)。node の スタブでは 数値のままでよい。
  const c = p.mesh.material.color;
  if (c && typeof c.setHex === 'function') c.setHex(color);
  else p.mesh.material.color = color;
}
// material の 色を 変える (setParticleColor と 同じ 両用 引擎。上げの 見た目用)
function setMatColor(mat, hex) {
  if (!mat) return;
  const c = mat.color;
  if (c && typeof c.setHex === 'function') c.setHex(hex);
  else mat.color = hex;
}
function spawnParticle(kind, x, y, z, rng, bx, bz, color) {
  const p = particles.find(p => p.kind === kind && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x, y, z);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 1;
  setParticleColor(p, color !== undefined && color !== null ? color : (kind === 'chip' ? 0xd9b071 : 0xcbb59a));
  const a = rng() * Math.PI * 2, sp = kind === 'chip' ? 1.5 + rng() * 2 : 0.6 + rng() * 0.8;
  p.vel.set(Math.cos(a) * sp, kind === 'chip' ? 2 + rng() * 2 : 1 + rng(), Math.sin(a) * sp);
  if (bx || bz) { p.vel.x += (bx || 0) * 1.4; p.vel.z += (bz || 0) * 1.4; } // 振った 方へ 飛ぶ 偏り
  p.max = kind === 'chip' ? 0.55 : 0.8;
  p.life = p.max;
  p.baseS = 1; p.baseO = 1; // spawnStepPuff の 設定を リセット (I09 3周目)
}
const prng = mulberry32(31337);
function spawnChips(x, y, z, bx, bz, color) { for (let i = 0; i < 5; i++) spawnParticle('chip', x, y, z, prng, bx, bz, color); }
// 落ち葉 1 枚 (揺れながら 降りる。色は 木の種と 金色に 合わせる。I11 2周目)
function spawnLeaf(x, y, z, color) {
  const p = particles.find(p => p.kind === 'leaf' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x, y, z);
  p.mesh.scale.set(1, 0.4, 0.75);
  p.mesh.rotation.set(prng() * 3, prng() * 3, prng() * 3);
  p.mesh.material.opacity = 1;
  setParticleColor(p, color !== undefined && color !== null ? color : 0x5cbf63);
  p.vel.set((prng() - 0.5) * 0.8, 0.2 + prng() * 0.4, (prng() - 0.5) * 0.8);
  p.seed = prng() * 10;
  p.max = 1.6 + prng() * 0.8;
  p.life = p.max;
}
// 水車の 水はね 2 滴 (車の 下端から はねる。I28 3周目)
function spawnSplash(x, z) {
  for (let i = 0; i < 2; i++) {
    const p = particles.find(p => p.kind === 'drop' && p.life <= 0);
    if (!p) return;
    p.mesh.visible = true;
    p.mesh.position.set(x + (prng() - 0.5) * 0.3, 0.12, z + (prng() - 0.5) * 0.3);
    p.mesh.scale.setScalar(1);
    p.mesh.material.opacity = 1;
    setParticleColor(p, 0xcfe8ff);
    const a = prng() * Math.PI * 2;
    p.vel.set(Math.cos(a) * (0.3 + prng() * 0.5), 0.9 + prng() * 0.6, Math.sin(a) * (0.3 + prng() * 0.5));
    p.seed = prng() * 10;
    p.max = 0.45 + prng() * 0.2;
    p.life = p.max;
  }
}
// 木の種ごとの 葉の色 (落ち葉用。金色の 木は 金色)
function leafColorOf(t) {
  if (t.golden) return 0xf7c948;
  if (t.variant === 0) return COLORS.leaf[t.id % COLORS.leaf.length];
  if (t.variant === 1) return t.id % 2 ? 0x3e9153 : 0x4da75f;
  if (t.variant === 2) return 0x9ad05e;
  return t.id % 2 ? 0xf3b8cd : 0xfadde6;
}
function spawnDust(x, z) { for (let i = 0; i < 7; i++) spawnParticle('dust', x + (prng() - 0.5) * 1.5, 0.15, z + (prng() - 0.5) * 1.5, prng); }
// 建つ瞬間の 土けむり: 輪の 上で 外へ 広がる (I12 2周目)
function spawnDustRing(x, z, n) {
  for (let i = 0; i < n; i++) {
    const p = particles.find(p => p.kind === 'dust' && p.life <= 0);
    if (!p) return;
    const a = (i / n) * Math.PI * 2 + prng() * 0.5;
    p.mesh.visible = true;
    p.mesh.position.set(x + Math.cos(a) * 0.5, 0.12, z + Math.sin(a) * 0.5);
    p.mesh.scale.setScalar(0.8);
    p.mesh.material.opacity = 1;
    setParticleColor(p, 0xcbb59a);
    const sp = 1.5 + prng() * 0.9;
    p.vel.set(Math.cos(a) * sp, 0.7 + prng() * 0.5, Math.sin(a) * sp);
    p.max = 0.55 + prng() * 0.2;
    p.life = p.max;
  }
}
// 建つ瞬間の 地面の 波輪: 金の 輪が 広がって 消える (プール 4 個。I12 2周目)
const waveRings = [];
{
  const wg = new THREE.RingGeometry(0.82, 1, 30);
  for (let i = 0; i < 4; i++) {
    const m = new THREE.Mesh(wg, new THREE.MeshBasicMaterial({ color: 0xffe9a8, transparent: true, opacity: 0, depthWrite: false }));
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.042;
    m.visible = false;
    scene.add(m);
    waveRings.push({ mesh: m, t: 0, r0: 1, active: false });
  }
}
function spawnWaveRing(x, z, r0) {
  const w = waveRings.find(w => !w.active) || waveRings[0];
  w.active = true; w.t = 0; w.r0 = r0;
  w.mesh.visible = true;
  w.mesh.position.set(x, 0.042, z);
  w.mesh.scale.setScalar(r0);
  w.mesh.material.opacity = 0.55;
}
function updateWaveRings(dt) {
  for (const w of waveRings) {
    if (!w.active) continue;
    w.t += dt;
    const k = Math.min(1, w.t / 0.5);
    const e = 1 - (1 - k) * (1 - k); // ease-out
    w.mesh.scale.setScalar(w.r0 * (1 + e * 1.5));
    w.mesh.material.opacity = 0.55 * (1 - k);
    if (k >= 1) { w.active = false; w.mesh.visible = false; }
  }
}
// 煙突の けむり (1 個ずつ。gravity せず ゆっくり 昇る)
function spawnSmoke(x, y, z) {
  const p = particles.find(p => p.kind === 'smoke' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x, y, z);
  // I28 2周目: 粒ごとに 大きさが わずかに 違う (連なる 玉の ように 見えない)
  p.baseS = 0.8 + prng() * 0.5;
  p.mesh.scale.setScalar(p.baseS);
  p.mesh.material.opacity = 0.5;
  p.vel.set(0.18 + prng() * 0.22, 0.5 + prng() * 0.28, (prng() - 0.5) * 0.22);
  p.max = 2.6 + prng() * 0.8;
  p.life = p.max;
  p.seed = prng() * 10; // I28 2周目: 渦の 位相
  p.y0 = y;             // I28 2周目: 生まれた 高さ (試しの 「昇ったか」 用)
}
// 小さい粉 (動物の跳ね着地・肉の「ぽん」)
function spawnPuff(x, y, z) { for (let i = 0; i < 3; i++) spawnParticle('dust', x + (prng() - 0.5) * 0.35, y + (prng() - 0.5) * 0.1, z + (prng() - 0.5) * 0.35, prng); }
// ちいさな 土の 粉 (足元の 歩みと 着地の 埃。spawnPuff より ちいさく 短命。I09 3周目)
function spawnStepPuff(x, y, z, n) {
  for (let i = 0; i < (n || 1); i++) {
    const p = particles.find(q => q.kind === 'dust' && q.life <= 0);
    if (!p) return;
    p.mesh.visible = true;
    p.mesh.position.set(x + (prng() - 0.5) * 0.22, y + (prng() - 0.5) * 0.08, z + (prng() - 0.5) * 0.22);
    p.mesh.scale.setScalar(0.55);
    p.mesh.material.opacity = 0.55;
    setParticleColor(p, 0xcbb59a);
    const a = prng() * Math.PI * 2;
    p.vel.set(Math.cos(a) * 0.5, 0.5 + prng() * 0.35, Math.sin(a) * 0.5);
    p.max = 0.4 + prng() * 0.15;
    p.life = p.max;
    p.baseS = 0.55; // ちいさく 始める (updateParticles の dust 分岐が 使う)
    p.baseO = 0.55;
  }
}
// なべの 湯気 (ちいさく 白っぽく。すぐ 消えるので 多すぎない)
// src: 'kitchen' (既定) か 'shelf' (棚の 料理。I04 4周目。試しが 区別する)
function spawnSteam(x, y, z, src) {
  const p = particles.find(p => p.kind === 'steam' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x + (prng() - 0.5) * 0.08, y, z + (prng() - 0.5) * 0.08);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 0.55;
  p.vel.set((prng() - 0.5) * 0.1, 0.6 + prng() * 0.3, (prng() - 0.5) * 0.1);
  p.max = 0.8 + prng() * 0.3;
  p.life = p.max;
  p.src = src || 'kitchen';
}
// コインの 光の しっぽ: 飞行の 道すじに 1 こ 残す (少し 流れて 縮んで 消える。I04 4周目)
function spawnCoinTrail(x, y, z) {
  const p = particles.find(p => p.kind === 'cointrail' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x, y, z);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 0.85;
  p.vel.set((prng() - 0.5) * 0.16, 0.1 + prng() * 0.12, (prng() - 0.5) * 0.16);
  p.seed = prng() * 10;
  p.max = 0.38 + prng() * 0.2;
  p.life = p.max;
}
// コインが着いた時の 金の きらめき (3こ。少し 上がって 縮んで 消える)
function spawnSparkle(x, y, z) {
  for (let i = 0; i < 3; i++) {
    const p = particles.find(p => p.kind === 'sparkle' && p.life <= 0);
    if (!p) return;
    p.mesh.visible = true;
    p.mesh.position.set(x + (prng() - 0.5) * 0.34, y + (prng() - 0.5) * 0.16, z + (prng() - 0.5) * 0.34);
    p.mesh.scale.setScalar(1);
    p.mesh.material.opacity = 0.95;
    p.vel.set((prng() - 0.5) * 0.5, 0.9 + prng() * 0.7, (prng() - 0.5) * 0.5);
    p.max = 0.45 + prng() * 0.25;
    p.life = p.max;
  }
}

// I07 3周目: 広げる物が 建つと 立つ 金の きらめき (6こ・シード固定)。
// spawnSparkle と 違って 全局の prng を 消費しない (村の 乱数の 順を 崩さない)。
function spawnExpandSparkles(x, z) {
  const sr = mulberry32(77123 + Math.round(x * 31 + z * 57));
  for (let i = 0; i < 6; i++) {
    const p = particles.find(p => p.kind === 'sparkle' && p.life <= 0);
    if (!p) return;
    p.mesh.visible = true;
    p.mesh.position.set(x + (sr() - 0.5) * 1.9, 0.45 + sr() * 1.0, z + (sr() - 0.5) * 1.9);
    p.mesh.scale.setScalar(1);
    p.mesh.material.opacity = 0.95;
    p.vel.set((sr() - 0.5) * 0.5, 0.85 + sr() * 0.7, (sr() - 0.5) * 0.5);
    p.max = 0.5 + sr() * 0.3;
    p.life = p.max;
  }
}

// 帰る客の 嬉しさ (うすい ピンク。頭上から ゆらゆら 昇る。I14 2周目)
function spawnJoy(x, y, z) {
  const p = particles.find(p => p.kind === 'joy' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x + (prng() - 0.5) * 0.2, y, z + (prng() - 0.5) * 0.2);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 0.9;
  p.vel.set(0, 0.75 + prng() * 0.3, 0);
  p.seed = prng() * 10;
  p.max = 0.8 + prng() * 0.3;
  p.life = p.max;
  setParticleColor(p, 0xff9db8);
}

// かまどの 焚き火の 火の粉 (1こ。ゆっくり 昇る)
function spawnEmber(x, y, z) {
  const p = particles.find(p => p.kind === 'ember' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x + (prng() - 0.5) * 0.2, y, z + (prng() - 0.5) * 0.2);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 0.9;
  p.vel.set((prng() - 0.5) * 0.25, 0.7 + prng() * 0.5, (prng() - 0.5) * 0.25);
  p.max = 0.9 + prng() * 0.5;
  p.life = p.max;
}

// 金色の 木の 光の 粉 (1こ。ゆらゆら 昇って 縮んで 消える。I24 2周目)
function spawnGoldMote(x, y, z) {
  const p = particles.find(p => p.kind === 'goldmote' && p.life <= 0);
  if (!p) return;
  p.mesh.visible = true;
  p.mesh.position.set(x + (prng() - 0.5) * 0.8, y + (prng() - 0.5) * 0.5, z + (prng() - 0.5) * 0.8);
  p.mesh.scale.setScalar(1);
  p.mesh.material.opacity = 0.9;
  p.vel.set(0, 0.35 + prng() * 0.25, 0);
  p.seed = prng() * 10;
  p.max = 1.1 + prng() * 0.5;
  p.life = p.max;
}

// ================= 飛ぶ物 (InstancedMesh: 木材・肉・料理・コイン) =================
// I21 2周目: 飛ぶ物ごとの Object3D は 持たない。種類ごとに InstancedMesh を
// プールして、updateFlying が 毎フレーム 行列を 書く (count = 飛んでいる数)。
const flyers = [];
const flyLogGeo = new THREE.BoxGeometry(0.3, 0.12, 0.12);
const FLY_CAP = { log: 24, meat: 12, dish: 12, coin: 24 };
const flyLogIM = new THREE.InstancedMesh(flyLogGeo, carryLogMat, FLY_CAP.log);
const flyMeatIM = new THREE.InstancedMesh(meatGeo, meatMat, FLY_CAP.meat);
const flyMeatKnotIM = new THREE.InstancedMesh(meatKnotGeo, meatKnotMat, FLY_CAP.meat);
const flyPlateIM = new THREE.InstancedMesh(plateGeo, plateMat, FLY_CAP.dish);
const flyFoodIM = new THREE.InstancedMesh(foodGeo, foodMat, FLY_CAP.dish);
const flyGarnIM = new THREE.InstancedMesh(garnishGeo, garnishMat, FLY_CAP.dish);
const flyCoinIM = new THREE.InstancedMesh(coinGeo, coinMat, FLY_CAP.coin);
const flyIMs = [flyLogIM, flyMeatIM, flyMeatKnotIM, flyPlateIM, flyFoodIM, flyGarnIM, flyCoinIM];
for (const im of flyIMs) {
  im.castShadow = true;
  im.frustumCulled = false;
  im.count = 0;
  im.visible = false;
  scene.add(im);
}
function spawnFly(kind, from, to, onArrive, dur) {
  // 背から 外れる とき ちいさく 見えて 育つ (1 つずつ 外れる 手応え。I09 2周目)
  const base = kind === 'dish' ? 0.85 : 1;
  flyers.push({ kind, base, from: from.clone(), to: to.clone(), t: 0, dur: dur || 0.55, onArrive, scale: base * 0.7, rx: 0, rz: 0 });
}
function spawnFlyLog(from, to, onArrive) {
  spawnFly('log', from, to, onArrive);
  flyers[flyers.length - 1].spinZ = 3.2; // くるくる 転びながら 飛ぶ (I12 2周目)
}
// I12 3周目: 建てる場所へ 向かう 飛ぶ物。背后に ちいさな 土の 粉の しっぽが
// 残る (updateFlying の trail 分岐が 出す)。払いの 道が 見える。
function flyPadLog(from, to, onArrive) {
  spawnFlyLog(from, to, onArrive);
  const f = flyers[flyers.length - 1];
  f.trail = true; f.trailT = 0;
}
function flyPadCoin(from, to, onArrive) {
  spawnFlyCoin(from, to, onArrive);
  const f = flyers[flyers.length - 1];
  f.trail = true; f.trailT = 0;
}
// 背から 飛ぶ 肉と料理 (降ろす時 1 つずつ)
function spawnFlyMeat(from, to, onArrive, dur, arc) {
  spawnFly('meat', from, to, onArrive, dur);
  if (arc !== undefined) flyers[flyers.length - 1].arc = arc;
}
function spawnFlyDish(from, to, onArrive, dur, arc) {
  spawnFly('dish', from, to, onArrive, dur);
  if (arc !== undefined) flyers[flyers.length - 1].arc = arc;
}
// I04 3周目: 棚から 客の 手へ (客へ 追いかける)。受け渡し の 見せ方。
function spawnFlyDishTo(from, to, onArrive, follow) {
  spawnFly('dish', from, to, onArrive);
  const f = flyers[flyers.length - 1];
  f.follow = follow; // 客の 現在地へ 毎フレーム 追う (coins と 同じ 考え方)
  f.arc = 0.9;
  f.dur = 0.5;
}

// ================= bench 用の仮の動く物 (InstancedMesh で 1 draw call) =================
const benchActors = []; // { x, z, tx, tz, t, color }
const benchGeo = new THREE.CapsuleGeometry(0.28, 0.4, 4, 8);
const benchMat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
const benchColors = [0xff9d7a, 0x8fd0ff, 0xffe08a, 0xc9a7f0, 0x9fe6b0];
let benchMesh = null;
const benchMat4 = new THREE.Matrix4();
const benchColor = new THREE.Color();

function rebuildBenchMesh() {
  if (benchMesh) {
    scene.remove(benchMesh);
    if (benchMesh.dispose) benchMesh.dispose();
    benchMesh = null;
  }
  if (benchActors.length === 0) return;
  benchMesh = new THREE.InstancedMesh(benchGeo, benchMat, benchActors.length);
  benchMesh.castShadow = true;
  benchMesh.frustumCulled = false;
  for (let i = 0; i < benchActors.length; i++) {
    const a = benchActors[i];
    benchMat4.makeTranslation(a.x, 0.5, a.z);
    benchMesh.setMatrixAt(i, benchMat4);
    benchMesh.setColorAt(i, benchColor.setHex(a.color));
  }
  benchMesh.instanceMatrix.needsUpdate = true;
  if (benchMesh.instanceColor) benchMesh.instanceColor.needsUpdate = true;
  scene.add(benchMesh);
}

function spawnBenchActor() {
  const a = Math.random() * Math.PI * 2, r = 3 + Math.random() * 9;
  benchActors.push({
    x: Math.cos(a) * r, z: Math.sin(a) * r,
    tx: 0, tz: 0, t: Math.random() * 2,
    color: benchColors[(Math.random() * benchColors.length) | 0],
  });
}
function updateBench(dt) {
  if (!benchMesh || benchActors.length === 0) return;
  let dirty = false;
  for (let i = 0; i < benchActors.length; i++) {
    const a = benchActors[i];
    a.t -= dt;
    if (a.t <= 0) {
      const ang = Math.random() * Math.PI * 2, r = 2 + Math.random() * 10;
      a.tx = Math.cos(ang) * r; a.tz = Math.sin(ang) * r;
      a.t = 2 + Math.random() * 3;
    }
    const dx = a.tx - a.x, dz = a.tz - a.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) {
      a.x += (dx / d) * 1.6 * dt;
      a.z += (dz / d) * 1.6 * dt;
      dirty = true;
    }
  }
  if (dirty) {
    for (let i = 0; i < benchActors.length; i++) {
      benchMat4.makeTranslation(benchActors[i].x, 0.5, benchActors[i].z);
      benchMesh.setMatrixAt(i, benchMat4);
    }
    benchMesh.instanceMatrix.needsUpdate = true;
  }
}

// ================= 保存 (localStorage) =================
// 進み具合 (お金・木材・累計・建った物・雇った人・動物・場所の進み) を保存する。
// 実時間で 5 秒ごとと、建った時 (completePad / completeHire) に保存。
// タブを閉じる時 (pagehide) と 裏に回る時 (visibilitychange) にも 保存。
// 開き直して Enter で続きから。タイトルのはじめから で消して全新しい村から。
// time は step (遊んでいる間) だけで進むので、閉じていた間の分は足らない。
// 移動中の物 (飛んでいる木材/コイン・雇った人の 背中の物) は 保存の時に
//  corresponding な 蔵に 返して 書く (生の状態は 変えない)。開き直しても
// 木材・お金・肉・料理が 1 品も 減らない。
//
// I06 4周目: 控えの 蔵 (bak)。保存のたびに 前の 本体 保存を 控えへ 移す
// (検査の 通った物だけ)。本体が 壊れていたら 控えを 読んで 続きから
// (だめなら 全新しい村)。控えを 読んだら 本体を その場で repair する。
const SAVE_KEY = 'komorebi-mura-save-v1';
const SAVE_BAK_KEY = 'komorebi-mura-save-v1.bak';
let saveLoaded = false;

// I06 3周目: 値が変わった瞬間に 合図 を立てて 1 秒に 1 回まで 書き直す
// (5 秒ごとの 合と 建った時の 保存は そのまま。ここは
//  「その 間」の 分を 取りこぼさない ための 保険)。
let saveDirty = false;
let lastSaveMs = 0;
function markSaveDirty() { saveDirty = true; }
function flushDirtySave() {
  if (!saveDirty) return;
  if (S.phase !== 'play' && S.phase !== 'paused') return;
  const now = Date.now();
  if (now - lastSaveMs < 1000) return;
  saveGame();
}

function num(v, def) { return (typeof v === 'number' && isFinite(v)) ? v : def; }

// 検査値 (djb2)。保存が 壊れていたら 続きから に せず 全新しい村から (I06 3周目)。
function saveHash(str) {
  let h = 5381;
  for (let i = 0; i < str.length; i++) h = (((h << 5) + h) ^ str.charCodeAt(i)) >>> 0;
  return h;
}

// 生の JSON → 検査した 保存データ。壊れていたり 形式が 違ったら null。
// (sum の 無い 古い 保存は そのまま 通す: 後方互換・I06 3周目)
function parseSaveRaw(raw) {
  if (!raw) return null;
  let data;
  try { data = JSON.parse(raw); } catch (e) { return null; }
  if (!data || data.v !== 1) return null;
  if (data.sum !== undefined) {
    const { sum, ...rest } = data;
    if (saveHash(JSON.stringify(rest)) !== sum) return null;
  }
  return data;
}

// I06 4周目: 本体の 保存を 控えへ 移す (書き直す 直前)。検査の 通った
// 物だけ 移す (壊れた 本体を 控えに しない)。移せなくても 本体は 書く。
function rotateSaveToBackup() {
  try {
    const prev = localStorage.getItem(SAVE_KEY);
    if (!prev) return;
    if (!parseSaveRaw(prev)) return;
    localStorage.setItem(SAVE_BAK_KEY, prev);
  } catch (e) { /* 回せなくても 本体の 保存は 続ける */ }
}

// I06 4周目: 読み取りの 順 = 本体 → 控え → (だめなら null = 全新しい村)。
// 控えを 読んだ時は 本体を その場で 書き直す (repair: 毎回 控えに ならい
// になる)。return は 検査の 通った データ (または null)。
function readSaveData() {
  let mainRaw = null, bakRaw = null;
  try { mainRaw = localStorage.getItem(SAVE_KEY); } catch (e) { /* 読めなければ 無いもの */ }
  try { bakRaw = localStorage.getItem(SAVE_BAK_KEY); } catch (e) { /* 同上 */ }
  const main = parseSaveRaw(mainRaw);
  if (main) return main;
  const bak = parseSaveRaw(bakRaw);
  if (bak) {
    try { localStorage.setItem(SAVE_KEY, bakRaw); } catch (e) { /* 直せなくても 遊べる */ }
  }
  return bak;
}

// 移動中の物 (飛んでいる/運んでいる 分) を 蔵ごとの 返金数として 数える。
// 保存のスナップショットにだけ 足す (生の S.wood などは 変えない)。
function inFlightRefund() {
  let wood = 0, meat = 0, dish = 0, money = 0;
  for (const s of spots) {
    if (s.kind !== 'pad') continue;
    wood += s.pending || 0;                       // 建てる場所へ 飛んでいる木材
    money += (s.pendingMoney || 0) + (s.pendingCoins || 0); // 飛んでいる コイン (広げる/上げる/雇う)
  }
  for (const c of coins) money += c.price;       // 売れた Coin (主人公へ 飛んでいる)
  for (const w of workers) {
    if (w.carry <= 0) continue;
    if (w.type === 'lumber') wood += w.carry;        // きる人の 背中の木材
    else if (w.type === 'rancher') meat += w.carry; // 世話の人の 背中の肉
    else if (w.type === 'cook') dish += w.carry;    // 加工する人の 背中の料理
  }
  return { wood, meat, dish, money };
}

function saveGame() {
  try {
    const r = inFlightRefund();
    const data = {
      v: 1,
      time: S.time,
      wood: S.wood + r.wood, money: S.money + r.money,
      penOut: S.penOut, kitchenIn: S.kitchenIn + r.meat, kitchenOut: S.kitchenOut, shelf: S.shelf + r.dish,
      carry: { wood: S.carry.wood, meat: S.carry.meat, dish: S.carry.dish },
      totals: { wood: S.totals.wood, meat: S.totals.meat, dish: S.totals.dish, sold: S.totals.sold, earned: S.totals.earned },
      workers: { lumber: S.workers.lumber, rancher: S.workers.rancher, cook: S.workers.cook, seller: S.workers.seller },
      workersList: workers.map(w => [w.type, Math.round(w.x * 100) / 100, Math.round(w.z * 100) / 100]),
      player: { x: player.x, z: player.z },
      pads: {},
      trees: trees.map(t => [t.state === 'chop' || t.state === 'falling' || t.state === 'land' ? 'ready' : t.state, Math.round(t.t * 100) / 100, t.golden ? 1 : 0]),
    };
    for (const s of spots) {
      if (s.kind !== 'pad') continue;
      data.pads[s.id] = {
        open: !!s.open, done: !!s.done, count: s.count,
        haveWood: s.haveWood, haveMoney: s.haveMoney, needMoney: s.needMoney,
      };
    }
    // I06 3周目: 検査値を 付けて 書く (sum は 本文の ハッシュ)。
    // I06 4周目: 書く前に 前の 本体を 控えへ 移す (壊れたら 助かる 一段古い 保存)。
    const json = JSON.stringify(data);
    data.sum = saveHash(json);
    rotateSaveToBackup();
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    lastSaveMs = Date.now();
    saveDirty = false;
  } catch (e) { /* localStorage が無い環境でも游戏は止めない */ }
}

function loadGame() {
  // I06 4周目: 本体 → 控え → 全新しい村 の順に 読む (readSaveData が
  // 検査も 一緒に やる。repair も ここから 行われる)。
  const data = readSaveData();
  if (!data) return false;
  try {
    S.time = Math.max(0, num(data.time, 0));
    S.wood = Math.max(0, Math.round(num(data.wood, 0)));
    S.money = Math.max(0, Math.round(num(data.money, 0)));
    S.penOut = Math.max(0, Math.round(num(data.penOut, 0)));
    S.kitchenIn = Math.max(0, Math.round(num(data.kitchenIn, 0)));
    S.kitchenOut = Math.max(0, Math.round(num(data.kitchenOut, 0)));
    S.shelf = Math.max(0, Math.round(num(data.shelf, 0)));
    if (data.carry) for (const k of ['wood', 'meat', 'dish']) S.carry[k] = Math.max(0, Math.round(num(data.carry[k], 0)));
    if (data.totals) for (const k of ['wood', 'meat', 'dish', 'sold', 'earned']) S.totals[k] = Math.max(0, Math.round(num(data.totals[k], 0)));
    if (data.workers) for (const k of ['lumber', 'rancher', 'cook', 'seller']) {
      S.workers[k] = Math.max(0, Math.min(CFG.hireMax, Math.round(num(data.workers[k], 0))));
    }
    if (data.player) {
      player.x = num(data.player.x, player.x);
      player.z = num(data.player.z, player.z);
      playerGroup.position.set(player.x, 0, player.z);
    }
    // 建てる場所の進み (建った物・雇った人・広げる物・払った分)
    if (data.pads) {
      for (const s of spots) {
        if (s.kind !== 'pad') continue;
        const p = data.pads[s.id];
        if (!p) continue;
        s.open = !!p.open; s.done = !!p.done;
        s.count = Math.max(0, Math.round(num(p.count, 0)));
        s.haveWood = Math.max(0, Math.round(num(p.haveWood, 0)));
        s.haveMoney = Math.max(0, Math.round(num(p.haveMoney, 0)));
        s.needMoney = Math.max(0, Math.round(num(p.needMoney, s.needMoney)));
        // I05 4周目: 雇う場所の 旗は 雇った 人々の 数だけ 立つ (ぽんなし)
        if (s.group === 'hire' && s.flags) {
          s.flags.grp.visible = s.open;
          s.flags.pennants.forEach((p, i) => { p.visible = i < s.count; p.scale.setScalar(1); });
        }
        if (s.done) {
          if (s.group === 'upgrade') { if (s.sign) s.sign.visible = true; s.mark.visible = false; s.ring.visible = false; } // 立て札は 記念に 残す (I27 2周目)
          else if (s.sign) s.sign.visible = false;
          if (s.what === 'fence') buildFence();
          if (s.what === 'hut') buildHut();
          if (s.what === 'kitchen') buildKitchen();
          if (s.what === 'shop') buildShop();
          if (s.what === 'land:2') buildLand2();
          if (s.what === 'pen:2') buildPen2();
          if (s.what === 'hearth') buildHearth();
          if (s.what === 'shop2') buildShop2();
          if (s.what === 'kitchen:2') buildKitchen2();
          if (s.what === 'mill') buildMill();
          if (s.what === 'flower') buildFlowerPath();
          if (s.what === 'dish:2') buildDish2();
          if (s.what === 'fence:3') buildFence3();
          if (s.what === 'shop:3') buildShop3();
          if (s.what === 'up:basket') applyBasket(false);
          if (s.what === 'up:shoes') applyShoes(false);
          if (s.what === 'up:axe') applyAxe(false);
        }
      }
    }
    // 動物 (建った小屋の分だけ現れる。数は小屋から決まる)
    for (const s of spots) {
      if (s.kind === 'pad' && s.what === 'hut' && s.done) {
        for (let i = 0; i < CFG.animalsPerHut; i++) spawnAnimal();
      }
    }
    // 木 (切り株・芽の進み具合)
    if (Array.isArray(data.trees)) {
      data.trees.forEach((rec, i) => {
        const t = trees[i];
        if (!t || !Array.isArray(rec)) return;
        const state = rec[0], tv = Math.max(0, num(rec[1], 0));
        // 金色の木 (古い 保存に 無い時は そのまま)
        if (rec[2] !== undefined) setTreeGold(t, !!rec[2]);
        if (state === 'stump') {
          t.state = 'stump'; t.t = tv;
        } else if (state === 'sap') {
          t.state = 'sap'; t.t = tv;
        }
      });
    }
    // 雇った人 (現れて すぐ仕事を回す)。位置が 保存されていれば その位置に 現れる。
    const wl = Array.isArray(data.workersList) ? data.workersList : null;
    const wtotal = S.workers.lumber + S.workers.rancher + S.workers.cook + S.workers.seller;
    if (wl && wl.length === wtotal) {
      for (const rec of wl) {
        if (!Array.isArray(rec)) continue;
        const type = rec[0];
        if (type !== 'lumber' && type !== 'rancher' && type !== 'cook' && type !== 'seller') continue;
        spawnWorker(type, true, num(rec[1], undefined), num(rec[2], undefined));
      }
    } else {
      for (const k of ['lumber', 'rancher', 'cook', 'seller']) {
        for (let i = 0; i < S.workers[k]; i++) spawnWorker(k, true); // 開き直しは ぽんなし
      }
    }
    refreshSpotOpen();
    updateWoodPile();
    meatVisPending = 0; // 飛んでいる 肉は 保存しない。開き直せば 全部 背中に 着いたもの
    dishVisPending = 0; // 飛んでいる 料理も 同じ (I03 4周目)
    updateCarryStack();
    // 開き直した 背中の荷物も ぽん を見せない (行列も ここで 書いておく。
    // タイトルの間も 荷物の 姿が 見えるように。I21 2周目)
    for (const it of carryItems) it.popT = 1;
    updateCarryMatrices(0, player.walkPhase || 0, 0.12);
    // 開き直した瞬間は 建ち上がる ぽん を見せない (村は できたままの姿で)
    for (const b of bounceAnims) {
      b.group.scale.setScalar(b.base || 1);
      if (b.rise) b.group.position.y = b.baseY || 0;
    }
    bounceAnims.length = 0;
    return true;
  } catch (e) { return false; }
}

// ================= 入力 =================
// (柵は 主人公を 止めない: RULES どおり すり抜ける。
//  低い 柵なので 「またいで 通る」 見え方。押し出しにすると
//  点検の 手 (まっすぐ 歩く) が レールに 沿って 迷って 動けなく
// なることが node の 試しで 分かったため、すり抜けに した。)

const keys = new Set();
window.addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
  keys.add(k);
  // I19 2周目: Enter だけでなく Space でも すぐ 始められる
  // (点検の 操作の 最後の 手段にも なる)
  if ((e.key === 'Enter' || e.key === ' ') && S.phase === 'title') startGame();
  // I30 3周目: 止まった 間も Enter/Space で つづける (Esc と 同じ 道)
  if ((e.key === 'Enter' || e.key === ' ') && S.phase === 'paused') setPhase('play');
  if (e.key === 'Escape') {
    if (S.phase === 'play') setPhase('paused');
    else if (S.phase === 'paused') setPhase('play');
  }
  // I30 2周目: M は 一時停止の ボタン (おと) と 同じ toggleSound() を 使う
  if (k === 'm') toggleSound();
});
window.addEventListener('keyup', e => keys.delete(e.key.toLowerCase()));

// マウスと 指の ドラッグ: 押した 所から 動かした 向きへ 動く (仮想 スティック)。
// 動く 量は ドラッグの 長さに 比例 (小さい ドラッグは ゆっくり)。
// I18 2周目: 押した 場所に 環と つまみを 出す (どこから 動かして いるか
// 画面で 分かる。字は 無いので 「字の四角」の 数も 変わらない)。
const drag = { active: false, id: -1, x0: 0, y0: 0, dx: 0, dz: 0, ox: 0, oy: 0 };
const dragSm = { x: 0, z: 0 }; // なめらかに 寄せる ドラッグの 向きと 量 (I18 3周目)
const DRAG_DEAD = 12, DRAG_FULL = 60; // px: この 間 無視 / ここまで で full
const dragStickEl = document.getElementById('dragStick');
const dragKnobEl = document.getElementById('dragKnob');
function updateDragStick() {
  if (!dragStickEl) return;
  if (drag.active && S.phase === 'play') {
    dragStickEl.classList.remove('hidden');
    dragStickEl.style.left = drag.x0 + 'px';
    dragStickEl.style.top = drag.y0 + 'px';
    const ox = drag.ox || 0, oy = drag.oy || 0;
    const len = Math.hypot(ox, oy);
    const cl = Math.min(len, DRAG_FULL); // つまみは 環の ふちまで
    const ux = len > 0.001 ? ox / len : 0, uy = len > 0.001 ? oy / len : 0;
    if (dragKnobEl) {
      dragKnobEl.style.transform = 'translate(' + (ux * cl).toFixed(1) + 'px,' + (uy * cl).toFixed(1) + 'px)';
    }
  } else {
    dragStickEl.classList.add('hidden');
  }
}
window.addEventListener('pointerdown', e => {
  if (S.phase !== 'play' || drag.active) return;
  drag.active = true; drag.id = e.pointerId;
  drag.x0 = e.clientX; drag.y0 = e.clientY; drag.dx = 0; drag.dz = 0;
  drag.ox = 0; drag.oy = 0;
  updateDragStick();
});
window.addEventListener('pointermove', e => {
  if (!drag.active || e.pointerId !== drag.id) return;
  const ox = e.clientX - drag.x0, oy = e.clientY - drag.y0;
  drag.ox = ox; drag.oy = oy;
  updateDragStick();
  const len = Math.hypot(ox, oy);
  if (len <= DRAG_DEAD) { drag.dx = 0; drag.dz = 0; return; }
  const m = Math.min(1, (len - DRAG_DEAD) / (DRAG_FULL - DRAG_DEAD));
  drag.dx = (ox / len) * m; // 画面の 右が +x・手前が +z (カメラの 向きどおり)
  drag.dz = (oy / len) * m;
});
function endDrag(e) {
  if (drag.active && e.pointerId === drag.id) {
    drag.active = false; drag.dx = 0; drag.dz = 0; drag.ox = 0; drag.oy = 0;
    updateDragStick();
  }
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);

// 試し用の口: ドラッグの 環と つまみの 状態 (I18 2周目)。
// debug は 6 キー 規約の まま (named export)。
export function dragStickState() {
  return {
    visible: dragStickEl ? !dragStickEl.classList.contains('hidden') : false,
    x: drag.x0, y: drag.y0,
    knobX: drag.ox || 0, knobY: drag.oy || 0,
    dx: drag.dx, dz: drag.dz,
  };
}

// 試し用の口: 手ざわりの 状態 (I18 3周目)。debug は 6 キー 規約の まま。
export function movementFeelState() {
  return {
    dragSmX: dragSm.x, dragSmZ: dragSm.z,
    leanFwd: leanF.v, leanSide: leanF.s,
    slideSpin, slideHold,
    pvX: pv.x, pvZ: pv.z,
    camY: camera.position.y,
  };
}

const titleEl = document.getElementById('title');
const pauseEl = document.getElementById('pauseOverlay');
// I30 3周目: 一時停止の だぬに 載せる 村の まとめ (小さい 2 行)
const pauseSum1El = document.getElementById('pauseSum1');
const pauseSum2El = document.getElementById('pauseSum2');
const hudEl = document.getElementById('hud');
const startHintEl = document.getElementById('startHint');
const newGameBtn = document.getElementById('newGameBtn');
const continueBtn = document.getElementById('continueBtn');
titleEl.addEventListener('click', () => { if (S.phase === 'title') startGame(); });
pauseEl.addEventListener('click', () => { if (S.phase === 'paused') setPhase('play'); });
// 一時停止の ボタン: つづける / タイトルへ (だぬの click では 抜けないよう
// stopPropagation。タイトルへは 先に 保存 してから)。
const resumeBtn = document.getElementById('resumeBtn');
const toTitleBtn = document.getElementById('toTitleBtn');
resumeBtn.addEventListener('click', e => {
  e.stopPropagation();
  if (S.phase === 'paused') setPhase('play');
});
toTitleBtn.addEventListener('click', e => {
  e.stopPropagation();
  if (S.phase === 'paused') goTitle();
});
// 音の 入切 (I30 2周目): M キー と 一時停止の ボタンで 共用。
// だぬの 表示 (おと: オン/オフ) が 常に 今の 状態を 示す。
const soundBtn = document.getElementById('soundBtn');
function updateSoundBtn() {
  if (!soundBtn) return;
  soundBtn.textContent = soundOn ? 'おと: オン' : 'おと: オフ';
  soundBtn.classList.toggle('off', !soundOn);
}
function toggleSound() {
  soundOn = !soundOn;
  if (soundOn) unlockAudio();
  // うた も 一緒に 消す (予約済みの 音も musicGain が 0 になり すぐ 止まる)
  if (musicGain) musicGain.gain.value = soundOn ? MUSIC_LEVEL : 0;
  // I30 3周目: 開き直しても 同じ 入切に なるよう 小さい 蔵に 書く
  try { localStorage.setItem(SOUND_KEY, soundOn ? '1' : '0'); } catch (e) { /* 書けなくても 遊べる */ }
  updateSoundBtn();
}
soundBtn.addEventListener('click', e => {
  e.stopPropagation();
  toggleSound();
});
// 開いた 瞬間から 蔵の 状態を 表示に 合わせる (I30 3周目)
updateSoundBtn();
// はじめから: 保存を消して 全新しい村から (読み込み直し)
// I06 4周目: 控え (bak) も 一緒に 消す (残っていると 続きからに なる)
newGameBtn.addEventListener('click', e => {
  e.stopPropagation();
  try { localStorage.removeItem(SAVE_KEY); localStorage.removeItem(SAVE_BAK_KEY); } catch (err) { /* 消せなくても 読み直しで全新しい村 */ }
  location.reload();
});

function setPhase(p) {
  const prevPhase = S.phase;
  S.phase = p;
  if (p !== 'play') { drag.active = false; drag.dx = 0; drag.dz = 0; drag.ox = 0; drag.oy = 0; dragSm.x = 0; dragSm.z = 0; }
  updateDragStick();
  titleEl.classList.toggle('hidden', p !== 'title');
  pauseEl.classList.toggle('hidden', p !== 'paused');
  hudEl.classList.toggle('hidden', p === 'title');
  // HUD の 入り (I17 3周目): タイトル/一時停止 から 遊ぶに 戻った時だけ
  // だぬが 上から やわらかく 入る (translate+opacity。bump の scale と 別物)。
  if (p === 'play' && prevPhase !== 'play') {
    hudEl.classList.remove('in');
    void hudEl.offsetWidth;
    hudEl.classList.add('in');
  }
  // 音の 入切 (I30 2周目): 止まった 瞬間は AudioContext を 止めて
  // 鳴っている 音と 予約を 即 停止 (前は 予約済みの 最大 0.6 秒が 鳴り続けていた)。
  // つづける 時だけ 起こす (musicNext は 凍った now から 続くので 一拍も 戻らない)。
  // suspend/resume の 無い 環境 (古い WebAudio・node の 試し) は 何もしない。
  if (audioCtx && typeof audioCtx.suspend === 'function' && typeof audioCtx.resume === 'function') {
    try {
      if (p === 'paused' && audioCtx.state === 'running') audioCtx.suspend();
      else if (p === 'play' && audioCtx.state === 'suspended') audioCtx.resume();
    } catch (e) { /* 次まで 待つ */ }
  }
  // 止まった 瞬間は だぬの 表示を 今の 状態に 合わせ、保存も する (I06 3周目)。
  if (p === 'paused') { updateSoundBtn(); updatePauseSum(); saveGame(); }
  // I30 3周目: 止まった 間は 画面を ごく くすませる 「冻结」の 感じ
  // (CSS の filter。つづけると やわらかく 戻る。明滅では ない)
  const cv = renderer.domElement;
  if (cv && cv.classList) cv.classList.toggle('frozen', p === 'paused');
}
// I30 3周目: 一時停止の だぬに 村の まとめを 載せる (止まった 瞬間の 姿)。
function updatePauseSum() {
  if (!pauseSum1El || !pauseSum2El) return;
  const t = Math.floor(S.time);
  const mm = Math.floor(t / 60), ss = t % 60;
  const w = S.workers.lumber + S.workers.rancher + S.workers.cook + S.workers.seller;
  pauseSum1El.textContent =
    'むら ' + mm + '分' + ss + '秒・木材 ' + S.wood + '・お金 ' + S.money;
  pauseSum2El.textContent =
    '雇った人 ' + w + '人・動物 ' + S.animals + '匹・売れた ' + S.totals.sold + '品';
}
function startGame() { unlockAudio(); setPhase('play'); }
// 一時停止から タイトルへ: 先に 保存 してから 題の 画面へ。
// 記憶の 中は そのまま なので、Enter か クリックで そのまま つづきから
// (読み直しでは ない)。保存が あるので 開き直しても 続きから。
function goTitle() {
  saveGame();
  startHintEl.textContent = 'Enter か クリックで つづきから';
  continueBtn.classList.remove('hidden');
  newGameBtn.classList.remove('hidden');
  enterTitleCam(); // I19 2周目: camera を 周回へ なめらかに 戻す
  setPhase('title');
}

// ================= step =================
// 押し出し: 円の外へ出す。真正面を押し続けても前に進めないので、
// 円の上を滑らせて回り込ませる。回りる向きは最初に触れたとき決め、
// 出るまで固定する (入力が行き来しても揺り返してその場で震えないように)。
let moveDirX = 0, moveDirZ = 0;
let moveLen = 1; // 入力の 強さ (0〜1)。滑りの 速さに 合わせる (I18 2周目)
let slideSpin = 0; // +1 / -1: 円の上を回る向き。0 = 滑っていない
let slideHold = 0; // 触ってからの 猶予 (秒)。円を 離れても 回り向きを 保つ (I18 3周目)
// 加速の よりそり (I18 3周目): 前に 出す时は 前へ・引く时は 後ろへ・
// 横に 出す时は 外へ からだが よりそる (很小さ・止まると ぴったり 0)。
const leanF = { v: 0, s: 0 };
let prevPvx = 0, prevPvz = 0;
function pushOutCircle(cx, cz, min, dt) {
  const ox = player.x - cx, oz = player.z - cz;
  const d = Math.hypot(ox, oz);
  if (d >= min || d <= 0.001) return false; // 触っていない
  const nx = ox / d, nz = oz / d;
  const rn = moveDirX * nx + moveDirZ * nz;
  if (rn >= 0) {
    // 円を突いていない: 端へ出すだけ
    player.x = cx + nx * min;
    player.z = cz + nz * min;
    return true;
  }
  // 円を突いている: 回る向きを決めて (未決なら入力の接線方向、真正面は +1)、滑らせる
  if (slideSpin === 0) {
    const tx = moveDirX - rn * nx, tz = moveDirZ - rn * nz;
    const cross = nx * tz - nz * tx;
    slideSpin = cross >= 0 ? 1 : -1;
  }
  const ang = slideSpin * (2.6 / min) * dt * (0.5 + 0.5 * moveLen);
  const cos = Math.cos(ang), sin = Math.sin(ang);
  const nx2 = nx * cos - nz * sin;
  const nz2 = nx * sin + nz * cos;
  player.x = cx + nx2 * min;
  player.z = cz + nz2 * min;
  return true;
}

function updatePlayer(dt) {
  // ドラッグの なめらかに 寄り (I18 3周目): 生の ドラッグ目标是 指の 動くのに
  // 即 変わるので、向きと 量を すこし 遅らせて glide させる (カクッと 向かない)。
  // 離したら 0 へ 寄るので つる つる 引く 見えには ならない (0.2 秒 ほどで 収まる)。
  const dtx = drag.active ? drag.dx : 0, dtz = drag.active ? drag.dz : 0;
  const dgk = 1 - Math.exp(-12 * dt);
  dragSm.x += (dtx - dragSm.x) * dgk;
  dragSm.z += (dtz - dragSm.z) * dgk;
  if (Math.abs(dtx) < 0.001 && Math.abs(dragSm.x) < 0.001) dragSm.x = 0;
  if (Math.abs(dtz) < 0.001 && Math.abs(dragSm.z) < 0.001) dragSm.z = 0;
  // 入力: 矢印/WASD が 先。無ければ ドラッグの 向きと 量。
  let dx = 0, dz = 0;
  if (keys.has('arrowup') || keys.has('w')) dz -= 1;
  if (keys.has('arrowdown') || keys.has('s')) dz += 1;
  if (keys.has('arrowleft') || keys.has('a')) dx -= 1;
  if (keys.has('arrowright') || keys.has('d')) dx += 1;
  let len = Math.hypot(dx, dz);
  if (len > 0) {
    dx /= len; dz /= len;
  } else if (drag.active) {
    dx = dragSm.x; dz = dragSm.z;
    len = Math.hypot(dx, dz);
    if (len < 0.02) { dx = 0; dz = 0; len = 0; } // かすかな 残り を 消す
  }
  // 加速と 止まり: いまの 速さを 目標へ なめらかに 寄せる (I18 2周目)。
  // 止まりから/同じ向き への 加速は のどか (10)、離したら 素早く 静か (14)、
  // 引き返し (入力が いまの 速さと 逆向き) は きびきび (18) で
  // 方向を 変える 時に 重く 感じない。
  let rate = 14;
  if (len > 0) {
    const dot = (dx * pv.x + dz * pv.z) / (CFG.playerSpeed * CFG.playerSpeed);
    rate = dot < -0.25 ? 18 : 10;
  }
  const k = 1 - Math.exp(-rate * dt);
  pv.x += (dx * CFG.playerSpeed - pv.x) * k;
  pv.z += (dz * CFG.playerSpeed - pv.z) * k;
  const sp = Math.hypot(pv.x, pv.z);
  if (sp < 0.02) { pv.x = 0; pv.z = 0; } // かすかな 残り 速さを 消す
  // 加速の よりそり (I18 3周目): 加速度を 主人公の 向きへ 分解して
  // からだに のせる。等速では 0 に 戻り・止まると ぴったり 0 になる。
  if (dt > 0) {
    const ax = (pv.x - prevPvx) / dt, az = (pv.z - prevPvz) / dt;
    prevPvx = pv.x; prevPvz = pv.z;
    const fs = Math.sin(player.facing), fc = Math.cos(player.facing);
    const aF = ax * fs + az * fc; // 前方向の 加速度
    const aR = ax * fc - az * fs; // 右方向の 加速度
    const tf = Math.max(-0.045, Math.min(0.07, aF * 0.002));
    const ts = Math.max(-0.04, Math.min(0.04, aR * 0.0012));
    const lk = Math.min(1, dt * 8);
    leanF.v += (tf - leanF.v) * lk;
    leanF.s += (ts - leanF.s) * lk;
    if (Math.abs(tf) < 0.0005 && Math.abs(leanF.v) < 0.0005) leanF.v = 0;
    if (Math.abs(ts) < 0.0005 && Math.abs(leanF.s) < 0.0005) leanF.s = 0;
  }
  player.moving = Math.hypot(pv.x, pv.z) > CFG.playerSpeed * 0.08;
  const px0 = player.x, pz0 = player.z;
  player.x += pv.x * dt;
  player.z += pv.z * dt;
  player.walkPhase += dt * 9 * Math.min(1, sp / CFG.playerSpeed);
  // 世界の外側には行かない
  const rr = Math.hypot(player.x, player.z);
  if (rr > CFG.worldRadius) {
    player.x *= CFG.worldRadius / rr;
    player.z *= CFG.worldRadius / rr;
  }
  // 木と家は押し出す (引っかからない)
  moveDirX = dx; moveDirZ = dz; moveLen = len;
  let touched = false;
  for (const t of trees) {
    if (t.state !== 'ready' && t.state !== 'chop') continue;
    if (pushOutCircle(t.x, t.z, 0.45 * t.scale + 0.35, dt)) touched = true;
  }
  if (pushOutCircle(HOUSE.x, HOUSE.z, 2.3, dt)) touched = true;
  if (pushOutCircle(WINDMILL.x, WINDMILL.z, WINDMILL.r + 0.3, dt)) touched = true;
  if (hutBuilt && pushOutCircle(HUT.x, HUT.z, HUT.r + 0.3, dt)) touched = true;
  if (fenceBuilt && pushOutCircle(TROUGH.x, TROUGH.z, 0.6, dt)) touched = true; // えさだるは 通り抜けない
  if (kitchenBuilt && pushOutCircle(KITCHEN_BUILD.x, KITCHEN_BUILD.z, KITCHEN_BUILD.r + 0.3, dt)) touched = true;
  if (shopBuilt && pushOutCircle(SHOP_BUILD.x, SHOP_BUILD.z, SHOP_BUILD.r + 0.3, dt)) touched = true;
  if (pen2Built && pushOutCircle(HUT2.x, HUT2.z, HUT2.r + 0.3, dt)) touched = true;
  if (fence3Built && pushOutCircle(HUT3.x, HUT3.z, HUT3.r + 0.3, dt)) touched = true;
  if (hearthBuilt && pushOutCircle(HEARTH_BUILD.x, HEARTH_BUILD.z, HEARTH_BUILD.r + 0.3, dt)) touched = true;
  if (hearthBuilt && pushOutCircle(HEARTH_FIRE.x, HEARTH_FIRE.z, 0.55, dt)) touched = true; // 焚き火は 通り抜けない
  if (shop2Built && pushOutCircle(SHOP2_BUILD.x, SHOP2_BUILD.z, SHOP2_BUILD.r + 0.3, dt)) touched = true;
  if (kitchen2Built && pushOutCircle(KITCHEN2_BUILD.x, KITCHEN2_BUILD.z, KITCHEN2_BUILD.r + 0.3, dt)) touched = true;
  if (millBuilt && pushOutCircle(MILL_BUILD.x, MILL_BUILD.z, MILL_BUILD.r + 0.3, dt)) touched = true;
  if (dish2Built && pushOutCircle(DISH2_BUILD.x, DISH2_BUILD.z, DISH2_BUILD.r + 0.3, dt)) touched = true;
  if (shop3Built && pushOutCircle(SHOP3_BUILD.x, SHOP3_BUILD.z, SHOP3_BUILD.r + 0.3, dt)) touched = true;
  // 回り向きの 猶予 (I18 3周目): 円から 離れても 0.18 秒は 同じ向きを 保つ。
  // 二つの 円の 境目 (木と 建物の すき間 など) で 滑りの向きが 即 反転して
  // びくっと 震えるのを 防ぐ。
  if (touched) slideHold = 0.18;
  else if (slideHold > 0) { slideHold -= dt; if (slideHold <= 0) slideSpin = 0; }
  // 向きは 実際に 動いた 方向へ (I18 2周目): 木や建物の 上を 滑る時、
  // 突っ込む 向きではなく 進行方向を 向く。障害物に 押さえつけられて
  // 動いていない間は 前の向きを 保つ (壁に 向かいっ放しに ならない)。
  const adx = player.x - px0, adz = player.z - pz0;
  if (adx * adx + adz * adz > 2.25e-6) player.facing = Math.atan2(adx, adz); // > 0.0015 m
  playerGroup.position.set(player.x, 0, player.z);
  // なめらかな向き
  let dy = player.facing - playerGroup.rotation.y;
  while (dy > Math.PI) dy -= Math.PI * 2;
  while (dy < -Math.PI) dy += Math.PI * 2;
  playerGroup.rotation.y += dy * Math.min(1, dt * 12);
  // 歩くと体がはずむ (足と腕も 交互に振れる。I09 2周目: はじまりと 止まりを なめらかに)
  const wp = player.walkPhase;
  gaitK += ((player.moving ? 1 : 0) - gaitK) * Math.min(1, dt * 9);
  if (!player.moving && gaitK < 0.002) gaitK = 0;
  const bounce = Math.abs(Math.sin(wp)) * gaitK;
  bodyGroup.position.y = bounce * 0.1;
  // お金が 届いた 嬉しさ: 小さい 跳ね (I04 3周目。歩みには 乗せない)
  if (playerJoyT > 0) {
    playerJoyT -= dt;
    const jk = Math.max(0, playerJoyT / 0.4);
    bodyGroup.position.y += Math.sin(jk * Math.PI) * 0.13;
  }
  // はずみで からだが つぶれて びのび (着地の 瞬間 つぶ・上がるとき びの。I09 2周目)
  // とまった時は 呼吸: からだが のどかに 膨らんで 縮む (I09 3周目)
  breathT += dt;
  const br = Math.sin(breathT * 2.3) * 0.014 * (1 - gaitK);
  const sq = (Math.abs(Math.sin(wp)) - 0.5) * gaitK;
  bodyGroup.scale.set((1 - sq * 0.05) * (1 - br * 0.6), (1 + sq * 0.07) * (1 + br), (1 - sq * 0.05) * (1 - br * 0.6));
  // あるく 向きへ 少し 前傾 (I09 2周目)
  bodyGroup.rotation.x = 0.07 * gaitK + leanF.v;
  bodyGroup.rotation.z = Math.sin(wp) * 0.05 * gaitK + leanF.s;
  if (footL && footR) {
    const sw = Math.sin(wp) * 0.16 * gaitK;
    footL.position.z = 0.05 + sw;
    footR.position.z = 0.05 - sw;
    footL.position.y = 0.12 + Math.max(0, Math.sin(wp)) * 0.07 * gaitK;
    footR.position.y = 0.12 + Math.max(0, -Math.sin(wp)) * 0.07 * gaitK;
  }
  // 足元の 埃: 片足が 地面に つく时 ちいさな 粉が 立つ (歩みの 重さ。I09 3周目)
  // I27 3周目: はしる くつ では 埃が 2 こ (速さが 一歩ごとに 見える)
  const sinWp = Math.sin(wp);
  if (gaitK > 0.5 && lastStepSin * sinWp < 0) {
    const ry = playerGroup.rotation.y;
    const lx = sinWp < 0 ? -0.16 : 0.16; // sin +→− は footL・−→+ は footR が 着地
    const lz = 0.08;
    spawnStepPuff(
      player.x + lx * Math.cos(ry) + lz * Math.sin(ry),
      0.06,
      player.z - lx * Math.sin(ry) + lz * Math.cos(ry),
      shoesDone ? 2 : 1);
  }
  lastStepSin = sinWp;
  // I27 3周目: はしる くつ では 走ると 足後ろへ 薄い 埃が 流れる (速さが 目にも 乗る)
  if (shoesDone && player.moving && gaitK > 0.5) {
    shoeDashT -= dt;
    if (shoeDashT <= 0) {
      shoeDashT = 0.34;
      const ry = playerGroup.rotation.y;
      spawnStepPuff(player.x - Math.sin(ry) * 0.34, 0.07, player.z - Math.cos(ry) * 0.34, 1);
    }
  } else shoeDashT = 0;
  if (armL && armR) {
    const sw = Math.sin(wp) * 0.12 * gaitK;
    armL.position.z = 0.1 + sw;
    armR.position.z = 0.12 - sw;
  }
  // マフラーの 尾が 歩くと はためる (I09 2周目)。とまった時は 呼吸で のどかに 揺れる (I09 3周目)
  if (scarfTail) {
    const idle = 1 - gaitK;
    scarfTail.rotation.x = 0.25 + Math.sin(wp * 1.15 + 0.6) * 0.3 * gaitK + Math.sin(breathT * 1.9) * 0.07 * idle;
    scarfTail.rotation.z = 0.2 + Math.sin(wp * 1.15) * 0.12 * gaitK + Math.sin(breathT * 1.6 + 1.2) * 0.05 * idle;
  }
  // 帽子の 葉が とまった時に のどかに 揺れる (I09 3周目)
  if (hatLeafM) hatLeafM.rotation.z = -0.5 + Math.sin(breathT * 1.7 + 0.4) * 0.09 * (1 - gaitK);
  // I27 3周目: おおかごは 歩くと少し 遅れて 揺れる (荷物の 揺れに 合わせて
  // かごらしい 重さが出る。とまると のどかに 戻る)
  if (basketGrp) {
    basketGrp.rotation.z = Math.sin(wp * 0.9 - 0.55) * 0.055 * (0.25 + 0.75 * gaitK);
    basketGrp.rotation.x = Math.sin(wp * 0.9 - 0.85) * 0.035 * gaitK;
  }
  // 背中の荷物は 1 つずつ 少し遅れて揺れる (高いほど 遅れて 大きく。
  // 上下にも おくれる 揺れが 足されて しなる。I09 2周目。
  // I21 2周目: InstancedMesh 化 — 揺れと ぽん を 計算して 行列を 書く)
  const swayAmp = 0.12 + 0.88 * gaitK;
  updateCarryMatrices(dt, wp, swayAmp);
  // おのを振る (ゆっくり 上げ → 速く 下ろす)
  if (axeGroup) {
    let target;
    if (choppingNow) {
      chopSwingT += dt;
      const ph = (chopSwingT * (2.2 + Math.min(chopCombo, 5) * 0.16)) % 1; // 続けて切ると 振りも 少し速く
      target = ph < 0.62 ? -0.3 - (ph / 0.62) * 1.25 : -1.55 + ((ph - 0.62) / 0.38) * 2.15;
    } else {
      chopSwingT = 0;
      target = -0.3;
    }
    axeGroup.rotation.x += (target - axeGroup.rotation.x) * Math.min(1, dt * 16);
    if (armR) armR.rotation.x = choppingNow ? (axeGroup.rotation.x + 0.3) * 0.45 : 0;
  }
}

// 金色の 木の 地面の 光 (I24 2周目): 今切れる 金色の 木の 下にだけ
// やわらかい 金の 輪が 現れる (遠くから でも「あそこは 得」が 分かる)。
// 主人公に 近い 順に 最大 4 本。のどかに 呼吸する (明滅ではない)。
const goldGlowGeo = new THREE.CircleGeometry(1, 20);
goldGlowGeo.rotateX(-Math.PI / 2);
const goldGlowTex = (() => {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 3, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,221,128,0.5)');
  grad.addColorStop(0.55, 'rgba(255,215,110,0.22)');
  grad.addColorStop(1, 'rgba(255,215,110,0)');
  g.fillStyle = grad; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(cv);
})();
const goldGlowIM = new THREE.InstancedMesh(goldGlowGeo,
  new THREE.MeshBasicMaterial({ map: goldGlowTex, transparent: true, depthWrite: false }), 4);
goldGlowIM.frustumCulled = false; goldGlowIM.count = 0; goldGlowIM.renderOrder = 1;
scene.add(goldGlowIM);
const _ggM = new THREE.Matrix4();
const _ggV = new THREE.Vector3();
function updateGoldGlow() {
  const goldens = [];
  for (const t of trees) {
    if (t.state === 'ready' && t.golden) {
      goldens.push({ t, d: Math.hypot(player.x - t.x, player.z - t.z) });
    }
  }
  goldens.sort((a, b) => a.d - b.d);
  const n = Math.min(4, goldens.length);
  for (let i = 0; i < n; i++) {
    const t = goldens[i].t;
    const s = (1.1 + t.scale * 0.3) * (1 + Math.sin(animT * 1.8 + t.id) * 0.06);
    _ggM.makeTranslation(t.x, 0.035, t.z);
    _ggM.scale(_ggV.set(s, 1, s));
    goldGlowIM.setMatrixAt(i, _ggM);
  }
  goldGlowIM.count = n;
  goldGlowIM.instanceMatrix.needsUpdate = true;
}

// 続けて切ると少し速くなる の リズムの 輪 (I24 3周目): 2 本以上 続けて切ると
// 主人公の 足元に やわらかい 金の 輪が 現れ、連切と ともに 大きく 振り子に
// 合わせて 脈打つ (速さが 耳だけでなく 目でも 伝わる)。IM は 1 個で
// 切っている間だけ描かれる (draw call は +1 だけ)。
const comboRingIM = new THREE.InstancedMesh(goldGlowGeo,
  new THREE.MeshBasicMaterial({ map: goldGlowTex, color: 0xffdf8a, transparent: true, depthWrite: false, opacity: 0 }), 1);
comboRingIM.frustumCulled = false; comboRingIM.count = 0; comboRingIM.renderOrder = 2;
scene.add(comboRingIM);
function updateComboRing() {
  const on = S.phase === 'play' && chopCombo >= 2;
  if (!on) { comboRingIM.count = 0; return; }
  const k = Math.min(chopCombo, 5);
  // 振り下ろしに 合わせた 脈打ち (リズムが 乗ると 速く)。切っていない
  // 間も のどかに 呼吸する (明滅ではない)。
  const rate = 2.2 + k * 0.16;
  const pulse = choppingNow
    ? Math.abs(Math.sin(chopSwingT * rate * Math.PI))
    : 0.5 + 0.5 * Math.sin(animT * 3);
  const s = 0.7 + k * 0.075 + pulse * 0.08;
  _ggM.makeTranslation(player.x, 0.04, player.z);
  _ggM.scale(_ggV.set(s, 1, s));
  comboRingIM.setMatrixAt(0, _ggM);
  comboRingIM.material.opacity = Math.min(0.55, 0.16 + k * 0.07) * (0.75 + pulse * 0.25);
  comboRingIM.count = 1;
  comboRingIM.instanceMatrix.needsUpdate = true;
}

function updateTrees(dt) {
  choppingNow = false;
  if (S.phase === 'play') {
    chopComboT += dt;
    if (chopComboT > 3) chopCombo = 0; // 少し 何も切らないと 続かない
  }
  for (const t of trees) {
    if (t.state === 'ready') {
      // 風に うすく 揺れる (常にもどりの やわらかい 動き。タイトルでも 村が 動く)
      // I28 3周目: 突風が 強いと 葉が 大きく 揺れる (木全体の 傾きは
      // ±0.02 の まま。葉の 方で 「風が 強まった」 の 感じに)
      const gn = 0.5 + 0.5 * Math.sin(animT * 0.23 + 1.0);
      const leafK = 1 + gn * 0.8;
      for (let i = 0; i < t.leafRot.length; i++) {
        t.leafRot[i].z = Math.sin(animT * 1.1 + t.id * 1.7 + i * 0.9) * 0.02 * leafK;
        t.leafRot[i].x = Math.sin(animT * 0.9 + t.id * 1.3 + i * 0.7) * 0.012 * leafK;
      }
      // I28 2周目: 木全体も そよ風に 揺れる (葉が 揺れるのに 幹が 动かないと
      // 「動いた 絵」の ように 見える。很小的な 傾き。雇った人が 揺する時は それが 勝つ)
      // I28 3周目: 振幅が 突風と 一緒に 呼吸する (同じ 風の 位相)
      t.rotQ.setFromAxisAngle(_breezeAxis,
        (Math.sin(animT * 0.8 + t.id * 2.3) * 0.011 + Math.sin(animT * 0.53 + t.id * 0.7) * 0.005) * (0.75 + gn * 0.45));
      if (S.phase === 'play') {
        const d = Math.hypot(player.x - t.x, player.z - t.z);
        if (d < t.reach && S.carry.wood < CFG.carryMax) {
          t.state = 'chop'; t.t = 0; t.chipT = 0;
          sChop(t.x, t.z, chopCombo);
        } else if (t.workerBusy) {
          // 雇った きる人 が かかっている 木も 少し 揺れる
          const w = t.workerBusy;
          if (Math.hypot(w.x - t.x, w.z - t.z) < 1.6) {
            treeShake(t, w.x, w.z, S.time + t.id, 0.03);
          }
        }
      }
    } else if (t.state === 'chop') {
      choppingNow = true;
      const d = Math.hypot(player.x - t.x, player.z - t.z);
      if (d > t.reach + 0.6 || S.carry.wood >= CFG.carryMax) {
        t.state = 'ready'; t.t = 0;
        treeResetShake(t);
        continue;
      }
      t.t += dt;
      // 切る人の方に 揺れる (葉も 震える)
      treeShake(t, player.x, player.z, t.t, 0.05);
      t.chipT -= dt;
      if (t.chipT <= 0) {
        // おのの 振り下ろしに 合わせた 間隔 (スイングの 周期)。くずは 当たる 場所から。
        t.chipT = 1 / (2.2 + Math.min(chopCombo, 5) * 0.16);
        // 木くずは 主人公から 遠ざかる 方へ 飛ぶ (金色の 木は 金色の くず)
        let fx = t.x - player.x, fz = t.z - player.z;
        const fl = Math.hypot(fx, fz) || 1;
        fx /= fl; fz /= fl;
        spawnChips(t.x - fx * 0.22, 0.5 * t.scale, t.z - fz * 0.22, fx, fz, t.golden ? 0xf7c948 : null);
        // I27 3周目: よいおのでは 当たる時 に 金の 光の 粉が 1 こ 立つ
        // (おのが 鋭いのが 振るごとに 見える。金色の 木は 既に 金粉が 立つので 除く)
        if (axeDone && !t.golden && prng() < 0.38) {
          spawnGoldMote(t.x - fx * 0.3, 0.55 * t.scale, t.z - fz * 0.3);
        }
        // 振りおとに 合わせて 葉が 1 枚 落ちる (種の 色に 合わせる)
        spawnLeaf(t.x + (prng() - 0.5) * 1.0, (1.5 + prng() * 0.9) * t.scale, t.z + (prng() - 0.5) * 1.0, leafColorOf(t));
        // I24 2周目: リズムが 乗ったら (3 連続いたら) 葉が もう 1 枚 (木が 揺れて いる 見せ方)
        if (chopCombo >= 3) spawnLeaf(t.x + (prng() - 0.5) * 1.0, (1.5 + prng() * 0.9) * t.scale, t.z + (prng() - 0.5) * 1.0, leafColorOf(t));
        sChop(t.x, t.z, chopCombo);
      }
      if (t.t >= chopTimeNow()) {
        // 倒れる方向: 主人公から遠ざかる
        startTreeFall(t, player.x, player.z);
        // 倒れると き 葉が 散る (種の 色に 合わせて)
        for (let i = 0; i < 5; i++) {
          spawnLeaf(t.x + (prng() - 0.5) * 1.4, (1.4 + prng() * 1.2) * t.scale, t.z + (prng() - 0.5) * 1.4, leafColorOf(t));
        }
        // 金色の 木は 木材が 3 本 (背中に 収まる分だけ)
        const gain = t.golden ? 3 : 1;
        const add = Math.min(gain, CFG.carryMax - S.carry.wood);
        S.carry.wood += add; S.totals.wood += add;
        markSaveDirty(); // I06 3周目
        if (t.golden) {
          sGold(t.x, t.z);
          spawnChips(t.x, 1.2 * t.scale, t.z, 0, 0, 0xffd76e);
          // I24 2周目: 金の 木は 金の 光の 粉が 散る (とれた のを 祝う)
          // I24 3周目: 光の 粉が 増えて きらめきが 2 所 (祝いが にぎやかになる)
          for (let i = 0; i < 9; i++) spawnGoldMote(t.x, (1.1 + prng()) * t.scale, t.z);
          spawnSparkle(t.x, 1.3 * t.scale, t.z);
          spawnSparkle(t.x, 0.9 * t.scale, t.z);
        }
        // 続けて 切ると 速くなる
        chopCombo = Math.min(chopCombo + 1, 8);
        chopComboT = 0;
        // I24 2周目: リズムが 乗ったら 足元に 砂埃が 立つ (手応えの 可視化)
        if (chopCombo >= 3) spawnPuff(t.x, 0.25, t.z);
        // I24 3周目: リズムが 全速 (5 連)に なった 瞬間、主人公と 木の
        // 周りへ 金の きらめきが 立つ (速さが 目でも 分かる)
        if (chopCombo === 5) {
          spawnSparkle(player.x, 0.5, player.z);
          spawnSparkle(t.x, 0.35, t.z);
        }
        updateCarryStack();
      }
    } else if (t.state === 'falling') {
      t.t += dt;
      const k = Math.min(1, t.t / 0.45);
      const ang = k * k * Math.PI * 0.5;
      t.rotQ.setFromAxisAngle(t.fallAxis, ang);
      // 倒れる 途中で 葉が 2 枚 散る (I11 3周目。風より 重りで 降りる)
      if (k >= 0.45 && !t.leafDrop) {
        t.leafDrop = true;
        for (let i = 0; i < 2; i++) {
          spawnLeaf(t.x + (prng() - 0.5) * 1.2, (1.6 + prng() * 0.8) * t.scale,
            t.z + (prng() - 0.5) * 1.2, leafColorOf(t));
        }
      }
      if (k >= 1) {
        // 地面に ついた: 土けむり が 立って から 少し 弾む
        spawnDust(t.x + t.fallDir.x * 1.4 * t.scale, t.z + t.fallDir.z * 1.4 * t.scale);
        // 着地の 土けむりが 輪になって 広がる (I11 3周目。「どすん」が 地面に 伝わる)
        spawnDustRing(t.x + t.fallDir.x * 1.1 * t.scale, t.z + t.fallDir.z * 1.1 * t.scale, 5);
        // 着地した方に くずが 散る (倒れた 手応え。I11 2周目)
        for (let i = 0; i < 4; i++) {
          spawnParticle('chip', t.x + t.fallDir.x * (1.1 + prng() * 0.9) * t.scale, 0.25,
            t.z + t.fallDir.z * (1.1 + prng() * 0.9) * t.scale, prng, t.fallDir.x * 0.4, t.fallDir.z * 0.4);
        }
        sTreeFall(t.x, t.z);
        if (t.golden) setTreeGold(t, false); // 倒れたら 金色は おしまい (生え直しで 改めて)
        t.state = 'land'; t.t = 0;
      }
    } else if (t.state === 'land') {
      // ついた後の 小さな 弾み (つぶれて 戻る)
      t.t += dt;
      const k = Math.min(1, t.t / 0.22);
      const sq = 1 - Math.sin(k * Math.PI) * 0.14;
      t.squashY = sq; t.squashX = 1 + (1 - sq) * 0.5;
      if (k >= 1) {
        t.squashX = 1; t.squashY = 1;
        t.state = 'stump'; t.t = 0;
        t.stumpPop = 0; // 切り株が ぽん と 出る
      }
    } else if (t.state === 'stump') {
      t.t += dt;
      if (t.t >= regrowNow()) {
        t.state = 'sap'; t.t = 0;
      }
    } else if (t.state === 'sap') {
      t.t += dt;
      if (t.t / CFG.saplingGrow >= 1) {
        t.state = 'ready';
        t.bounce = { t: 0 }; // 木が ぽん と 伸びる
        treeResetShake(t);
        // 時々 金色で 生え直す
        setTreeGold(t, goldRng() < 0.08);
      }
    }
  }
}

let depositT = 0;
let depotBurst = 0; // 今回は 何本 降ろすか (音が 上がる)
function updateDepot(dt) {
  const d = Math.hypot(player.x - DEPOT.x, player.z - DEPOT.z);
  if (S.phase === 'play' && d < DEPOT.r && S.carry.wood > 0) {
    if (depotBurst === 0) { depotBurst = S.carry.wood; burstStartFx(depotBurst, DEPOT.x, DEPOT.z); }
    depositT -= dt;
    while (depositT <= 0 && S.carry.wood > 0) {
      depositT += CFG.depositInterval;
      S.carry.wood--;
      S.wood++;
      markSaveDirty(); // I06 3周目
      updateCarryStack();
      // 背中の木材が 1 本 弧を描いて 山へ飛ぶ (着いた時 山に積む)
      const from = new THREE.Vector3(player.x, 1.05, player.z);
      const to = new THREE.Vector3(DEPOT.x, 0.45, DEPOT.z);
      spawnFlyLog(from, to, () => { updateWoodPile(true); spawnStepPuff(DEPOT.x, 0.5, DEPOT.z, 2); });
      sDrop(burstAmp(depotBurst), DEPOT.x, DEPOT.z);
    }
  } else {
    depositT = 0;
    depotBurst = 0;
  }
}

// 建てる物が 木材とお金 どちらとも 足りないか (core は お金 0)
function padResourcesDone(s) {
  return s.haveWood >= s.needWood && s.haveMoney >= s.needMoney;
}

// 建てる場所へ 1 品が 着いた時: ちいさな 土けむり と 印の ぱるす (I12 2周目)。
// 「飛んで 着いた」が 印の 鼓動で 見える と 払いの 応えが 出る。
const markPulses = []; // { s, t }
function pulseMark(s) {
  if (!s.mark) return;
  const old = markPulses.find(p => p.s === s);
  if (old) old.t = 0; // 同じ 印は 一拍前に リセット
  else markPulses.push({ s, t: 0 });
}
function padLanded(s) {
  markSaveDirty(); // I06 3周目: 払いの 進み (haveWood/haveMoney) が 増えた
  spawnPuff(s.x, 0.25, s.z);
  pulseMark(s);
}
function updateMarkPulses(dt) {
  for (let i = markPulses.length - 1; i >= 0; i--) {
    const p = markPulses[i];
    p.t += dt;
    const k = Math.min(1, p.t / 0.32);
    const bump = Math.sin(k * Math.PI); // 0 → 1 → 0
    if (p.s.mark) {
      p.s.mark.scale.setScalar(1 + bump * 0.09);
      p.s.mark.material.opacity = 0.5 + bump * 0.3;
    }
    if (k >= 1) {
      if (p.s.mark) { p.s.mark.scale.setScalar(1); p.s.mark.material.opacity = 0.5; }
      markPulses.splice(i, 1);
    }
  }
}

function updatePads(dt) {
  for (const s of spots) {
    if (s.kind !== 'pad' || !s.open || s.done) continue;
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (S.phase !== 'play' || d > s.r) continue;
    if (s.what === 'fence' || s.what === 'hut' || s.what === 'kitchen' || s.what === 'shop') {
      // 木材だけを飛ばこして建てる。飛んでいる本数も数えて、必要な数より多く送らない。
      if (S.wood > 0 && s.haveWood + s.pending < s.needWood) {
        s.buildT -= dt;
        while (s.buildT <= 0 && S.wood > 0 && s.haveWood + s.pending < s.needWood) {
          s.buildT += CFG.buildInterval;
          S.wood--;
          s.pending++;
          const from = new THREE.Vector3(player.x, 1.0, player.z);
          const to = new THREE.Vector3(s.x, 0.4, s.z);
          flyPadLog(from, to, () => {
            s.pending--;
            s.haveWood++;
            padLanded(s);
            if (padResourcesDone(s)) completePad(s);
          });
        }
      }
    } else if (s.group === 'expand') {
      // 広げる物: 木材と お金 どちらとも 足りないと 建らない。
      // 飛んでいる数も数えて、必要な数より多く送らない。
      if (S.wood > 0 && s.haveWood + s.pending < s.needWood) {
        s.buildT -= dt;
        while (s.buildT <= 0 && S.wood > 0 && s.haveWood + s.pending < s.needWood) {
          s.buildT += CFG.buildInterval;
          S.wood--;
          s.pending++;
          const from = new THREE.Vector3(player.x, 1.0, player.z);
          const to = new THREE.Vector3(s.x, 0.4, s.z);
          flyPadLog(from, to, () => {
            s.pending--;
            s.haveWood++;
            padLanded(s);
            if (padResourcesDone(s)) completePad(s);
          });
        }
      }
      if (S.money > 0 && s.haveMoney + s.pendingMoney < s.needMoney) {
        s.payT -= dt;
        while (s.payT <= 0 && S.money > 0 && s.haveMoney + s.pendingMoney < s.needMoney) {
          s.payT += CFG.payInterval;
          S.money--;
          s.pendingMoney++;
          const from = new THREE.Vector3(player.x, 1.0, player.z);
          const to = new THREE.Vector3(s.x, 0.5, s.z);
          flyPadCoin(from, to, () => {
            s.pendingMoney--;
            s.haveMoney++;
            padLanded(s);
            if (padResourcesDone(s)) completePad(s);
          });
        }
      }
    } else if (s.group === 'upgrade') {
      // 上げる場所 (かご・くつ・おの): お金だけで 払う。木材は 使わない。
      // 飛んでいるコインも数えて、必要な額より多く送らない (雇うのと同じ)。
      if (S.money > 0 && s.haveMoney + s.pendingMoney < s.needMoney) {
        s.payT -= dt;
        while (s.payT <= 0 && S.money > 0 && s.haveMoney + s.pendingMoney < s.needMoney) {
          s.payT += CFG.payInterval;
          S.money--;
          s.pendingMoney++;
          const from = new THREE.Vector3(player.x, 1.0, player.z);
          const to = new THREE.Vector3(s.x, 0.5, s.z);
          flyPadCoin(from, to, () => {
            s.pendingMoney--;
            s.haveMoney++;
            padLanded(s);
            if (padResourcesDone(s)) completePad(s);
          });
        }
      }
    }
  }
}

// I12 3周目: 建てる場所の 進み (0〜1)。飛んでいる物 (pending) も 含む。
// core は 木材だけ・expand は 木材+お金・upgrade/hire は お金だけ。
function padProgress(s) {
  if (s.group === 'hire') {
    return s.needMoney > 0 ? Math.min(1, (s.haveMoney + (s.pendingCoins || 0)) / s.needMoney) : 0;
  }
  if (s.needMoney > 0) {
    const need = s.needWood + s.needMoney;
    return need > 0 ? Math.min(1, (s.haveWood + s.pending + s.haveMoney + (s.pendingMoney || 0)) / need) : 0;
  }
  return s.needWood > 0 ? Math.min(1, (s.haveWood + s.pending) / s.needWood) : 0;
}
// 印の 上の 進み弧 を 更新する (毎フレーム・step の中に 置くので 早送りでも 動く)。
// 弧は drawRange で 一部分だけ 描く (geometry の 作り直しは 無い)。
function updatePadProgress() {
  for (const s of spots) {
    if (s.kind !== 'pad' || !s.prog) continue;
    if (!s.open || s.done) { s.prog.visible = false; continue; }
    const frac = padProgress(s);
    if (frac <= 0.001) { s.prog.visible = false; continue; }
    s.prog.visible = true;
    const segs = 40, per = 6; // RingGeometry(r, r, 40, 1) は 40 分割 × 6 index
    const n = Math.max(1, Math.round(frac * segs)) * per;
    const max = s.prog.geometry.index ? s.prog.geometry.index.count : n;
    s.prog.geometry.setDrawRange(0, Math.min(n, max));
  }
}

// I27 3周目: 上げた 物ごとに 違う 祝い方 (主人公の 周りに 立つ)。
// かご=金の 光の 粉と わら埃・くつ=足元の 土けむりの 輪・おの=金の 粉の 塊。
// 印の 真ん中ではなく 主人公の 位置に 立つ (上げた 物が 主人公の 上を 通る)。
function upgradeCelebration(what) {
  if (what === 'up:basket') {
    for (let i = 0; i < 3; i++) spawnGoldMote(player.x + (prng() - 0.5) * 0.8, 0.6 + prng() * 0.5, player.z + (prng() - 0.5) * 0.8);
    spawnPuff(player.x, 0.3, player.z);
  } else if (what === 'up:shoes') {
    spawnDustRing(player.x, player.z, 7);
    for (let i = 0; i < 2; i++) spawnSparkle(player.x + (prng() - 0.5) * 0.6, 0.3 + prng() * 0.4, player.z + (prng() - 0.5) * 0.6);
  } else if (what === 'up:axe') {
    for (let i = 0; i < 5; i++) spawnGoldMote(player.x + (prng() - 0.5) * 0.9, 0.5 + prng() * 0.7, player.z + (prng() - 0.5) * 0.9);
    for (let i = 0; i < 2; i++) spawnSparkle(player.x + (prng() - 0.5) * 0.7, 0.6 + prng() * 0.5, player.z + (prng() - 0.5) * 0.7);
  }
}

function completePad(s) {
  if (s.done) return; // 木材とお金が 同じコマに 届いても 2 回 建てない
  s.done = true;
  s.count = 1;
  sPop(s.x, s.z); // 建つ「ぽん」の音
  spawnDustRing(s.x, s.z, 9); // 土けむりが 輪になって 広がる (I12 2周目)
  spawnWaveRing(s.x, s.z, s.r); // 金の 波輪が 地面を 広がる (I12 2周目)
  if (s.group === 'upgrade') {
    // 上げる場所 (I27 2周目): 立て札は 記念に 残す (印と 輪だけ 隠す)。
    // 村に「上がった しるし」が 立つ。
    s.mark.visible = false; s.ring.visible = false;
  } else if (s.sign) s.sign.visible = false;
  if (s.what === 'fence') buildFence();
  if (s.what === 'hut') {
    buildHut();
    for (let i = 0; i < CFG.animalsPerHut; i++) spawnAnimal();
  }
  if (s.what === 'kitchen') buildKitchen();
  if (s.what === 'shop') buildShop();
  if (s.what === 'land:2') buildLand2();
  if (s.what === 'pen:2') buildPen2();
  if (s.what === 'hearth') buildHearth();
  if (s.what === 'shop2') buildShop2();
  if (s.what === 'kitchen:2') buildKitchen2();
  if (s.what === 'mill') buildMill();
  if (s.what === 'flower') buildFlowerPath();
  if (s.what === 'dish:2') buildDish2();
  if (s.what === 'fence:3') buildFence3();
  if (s.what === 'shop:3') buildShop3();
  if (s.what === 'up:basket') { applyBasket(true); spawnDust(s.x, s.z); }
  if (s.what === 'up:shoes') { applyShoes(true); spawnDust(s.x, s.z); }
  if (s.what === 'up:axe') { applyAxe(true); spawnDust(s.x, s.z); }
  if (s.group === 'expand') {
    // I07 3周目: 村が 広がるのを 祝う 金の きらめき (雇うの fanfare は 付けない。
    // 建つ「ぽん」と 土けむり・波輪は そのまま)。
    spawnExpandSparkles(s.x, s.z);
  }
  if (s.group === 'upgrade') {
    // 金の きらめきが 立つ (上がった のを 祝う。コインの きらめきと 同じ プール)
    // と 小さい fanfare (建つ「ぽん」とは 違う 音。雇うの fanfare を 使い回す)。
    for (let i = 0; i < 5; i++) {
      spawnSparkle(s.x + (prng() - 0.5) * 1.6, 0.5 + prng() * 0.9, s.z + (prng() - 0.5) * 1.6);
    }
    sHire(s.x, s.z);
    // I27 3周目: 上げた 物ごとに 違う 祝い方 (主人公の 周りに 立つ)。
    upgradeCelebration(s.what);
    // 主人公も 小さい 跳ねで 喜ぶ (コインが 着いた時と 同じ 嬉しさ。I04 3周目)
    playerJoyT = 0.4;
  }
  refreshSpotOpen();
  saveGame(); // 建った時に保存
}

function refreshSpotOpen() {
  const byId = id => spots.find(s => s.id === id);
  if (byId('fence1').done && !byId('hut1').open) { byId('hut1').open = true; if (byId('hut1').sign) byId('hut1').sign.visible = true; }
  if (byId('hut1').done && !byId('kitchen1').open) { byId('kitchen1').open = true; if (byId('kitchen1').sign) byId('kitchen1').sign.visible = true; }
  if (byId('kitchen1').done && !byId('shop1').open) { byId('shop1').open = true; if (byId('shop1').sign) byId('shop1').sign.visible = true; }
  if (S.totals.sold >= 1) {
    for (const s of spots) {
      if (s.group === 'hire' && !s.open) { s.open = true; if (s.sign) s.sign.visible = true; if (s.flags) s.flags.grp.visible = true; }
    }
  }
  // 広げる場所: 店の建成後、spots の順に 1 つずつ開く (前の 建つと 次が開く)
  if (byId('shop1').done) {
    const list = spots.filter(s => s.group === 'expand');
    for (let i = 0; i < list.length; i++) {
      if (list[i].open) continue;
      if (i === 0 || list[i - 1].done) {
        list[i].open = true;
        if (list[i].sign) list[i].sign.visible = true;
      }
      break;
    }
    // 上げる場所: 店の建成後に 3 つとも 開く (お金だけで 払える)
    for (const s of spots) {
      if (s.group === 'upgrade' && !s.open) { s.open = true; if (s.sign) s.sign.visible = true; }
    }
  }
}

const _flymP = new THREE.Vector3();
const _flymG = new THREE.Matrix4(), _flymT = new THREE.Matrix4(), _flymS = new THREE.Matrix4(), _flymW = new THREE.Matrix4();
function updateFlying(dt) {
  const cnt = { log: 0, meat: 0, dish: 0, coin: 0 };
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.t += dt;
    // 客の 手へ 届く 料理 (I04 3周目): 着くまで 客の 現在地へ 追いかける
    if (f.follow) f.to.set(f.follow.x, f.follow.y + 0.5, f.follow.z);
    const k = Math.min(1, f.t / f.dur);
    _flymP.lerpVectors(f.from, f.to, k);
    _flymP.y += Math.sin(k * Math.PI) * (f.arc !== undefined ? f.arc : 2.2);
    // I12 3周目: 建てる場所へ 向かう 飛ぶ物の しっぽ (ちいさな 土の 粉)。
    // 0.09 秒ごとに 1 こ (飛ぶ 間 4〜6 こ ほど)。particle プールを 使うので
    // 新しい mesh は 無い。
    if (f.trail) {
      f.trailT += dt;
      if (f.trailT >= 0.09) { f.trailT = 0; spawnStepPuff(_flymP.x, _flymP.y, _flymP.z, 1); }
    }
    f.rx += dt * (f.spinX !== undefined ? f.spinX : 8);
    if (f.spinZ) f.rz += dt * f.spinZ; // 木材は くるくる 転ぶ (I12 2周目)
    // 出る時 ちいさく → 0.12 秒で 本物の 大きさへ (I09 2周目)
    const g2 = Math.min(1, f.t / 0.12);
    f.scale = f.base * (0.7 + 0.3 * g2);
    if (k >= 1) {
      flyers.splice(i, 1);
      if (f.onArrive) f.onArrive();
      continue;
    }
    if (cnt[f.kind] >= FLY_CAP[f.kind]) continue; // プールが 満ちたら そのコマは 描かない (論理は 進む)
    const idx = cnt[f.kind]++;
    _flymG.makeTranslation(_flymP.x, _flymP.y, _flymP.z);
    _flymT.makeRotationX(f.rx); _flymG.multiplyMatrices(_flymG, _flymT);
    if (f.rz) { _flymT.makeRotationZ(f.rz); _flymG.multiplyMatrices(_flymG, _flymT); }
    _flymT.makeScale(f.scale, f.scale, f.scale); _flymG.multiplyMatrices(_flymG, _flymT);
    if (f.kind === 'log') {
      flyLogIM.setMatrixAt(idx, _flymG);
    } else if (f.kind === 'coin') {
      flyCoinIM.setMatrixAt(idx, _flymG);
    } else if (f.kind === 'meat') {
      _flymT.makeScale(1, 0.72, 0.85); _flymW.multiplyMatrices(_flymG, _flymT);
      flyMeatIM.setMatrixAt(idx, _flymW);
      _flymT.makeTranslation(0, 0.11, 0); _flymW.multiplyMatrices(_flymG, _flymT);
      flyMeatKnotIM.setMatrixAt(idx, _flymW);
    } else { // dish
      flyPlateIM.setMatrixAt(idx, _flymG);
      _flymT.makeTranslation(0, 0.06, 0); _flymW.multiplyMatrices(_flymG, _flymT);
      _flymS.makeScale(1, 0.7, 1); _flymW.multiplyMatrices(_flymW, _flymS);
      flyFoodIM.setMatrixAt(idx, _flymW);
      _flymT.makeTranslation(0.055, 0.1, 0.03); _flymW.multiplyMatrices(_flymG, _flymT);
      flyGarnIM.setMatrixAt(idx, _flymW);
    }
  }
  flyLogIM.count = cnt.log;
  flyMeatIM.count = cnt.meat;
  flyMeatKnotIM.count = cnt.meat;
  flyPlateIM.count = cnt.dish;
  flyFoodIM.count = cnt.dish;
  flyGarnIM.count = cnt.dish;
  flyCoinIM.count = cnt.coin;
  for (const im of flyIMs) {
    im.visible = im.count > 0; // 空の IMは 描かない (draw call に ならなくする)
    if (im.visible) im.instanceMatrix.needsUpdate = true;
  }
}

function updateParticles(dt) {
  for (const p of particles) {
    if (p.life <= 0) continue;
    p.life -= dt;
    if (p.kind === 'smoke') {
      // けむり: 重力なし。ゆっくり 昇り、ゆらめき、広がり、消え、風に 流れる
      // I28 2周目: 実際に 昇る ように した (前は 横に 流れるだけだった)。
      // 渦と 突風は 風車の羽・雲の影と 同じ 位相 (村中で 「風が 吹いている」 感じに)
      const gust = Math.sin(animT * 0.23 + 1.0) * 0.12;
      p.mesh.position.x += dt * (p.vel.x + gust + Math.sin(p.life * 2.1 + p.seed) * 0.1);
      p.mesh.position.y += dt * p.vel.y * (0.5 + 0.5 * (p.life / p.max)); // 上がるほど ゆっくり
      p.mesh.position.z += dt * (p.vel.z + Math.cos(p.life * 1.7 + p.seed) * 0.08);
      const k = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = k * 0.5;
      // I28 3周目: 突風が 強いと 風下 (+x) へ のびる (一直線の 柱では ない)
      const s0 = (p.baseS || 1) * (1 + (1 - k) * 2.3);
      const stretch = 1 + Math.max(0, gust / 0.12) * 0.3;
      p.mesh.scale.set(s0 * stretch, s0, s0);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'steam') {
      // 湯気: ちいさく 早く 昇り、少し 広がり、すぐ 消える
      p.mesh.position.y += dt * p.vel.y;
      p.mesh.position.x += dt * 0.12;
      const k = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = k * 0.55;
      p.mesh.scale.setScalar(1 + (1 - k) * 1.5);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'sparkle') {
      // きらめき: 少し 上がって から 落ち、縮んで 消える
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 2.2 * dt;
      const k = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = k * 0.95;
      p.mesh.scale.setScalar(0.4 + k * 0.6);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'joy') {
      // 嬉しさ: ゆらゆら 昇って 縮んで 消える (I14 2周目)
      p.mesh.position.y += dt * p.vel.y;
      p.mesh.position.x += Math.sin(p.life * 7 + p.seed) * dt * 0.3;
      const kj = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = Math.min(1, kj * 1.6) * 0.9;
      p.mesh.scale.setScalar(0.5 + kj * 0.5);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'cointrail') {
      // 光の しっぽ: 少し 流れて 縮んで 消える (I04 4周目)
      p.mesh.position.addScaledVector(p.vel, dt);
      const kt = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = kt * 0.85;
      p.mesh.scale.setScalar(0.3 + kt * 0.7);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'goldmote') {
      // 光の 粉: ゆらゆら 昇って 縮んで 消える (I24 2周目)
      p.mesh.position.y += dt * p.vel.y;
      p.mesh.position.x += Math.sin(p.life * 4.5 + p.seed) * dt * 0.25;
      p.mesh.position.z += Math.cos(p.life * 3.8 + p.seed) * dt * 0.2;
      const km = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = Math.min(1, km * 1.8) * 0.9;
      p.mesh.scale.setScalar(0.5 + km * 0.5);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'ember') {
      // 火の粉: ゆっくり 昇りながら よこに 揺れ、縮んで 消える
      p.mesh.position.x += dt * (0.15 + Math.sin(p.life * 6) * 0.1);
      p.mesh.position.y += dt * p.vel.y;
      p.mesh.position.z += dt * p.vel.z * 0.4;
      const k = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = k * 0.9;
      p.mesh.scale.setScalar(0.5 + k * 0.5);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'drop') {
      // 水はね: はねて から 落ち、水面に ついたら すぐ 消える (I28 3周目)
      p.vel.y -= 4.5 * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      const kd = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = kd * 0.85;
      p.mesh.scale.setScalar(0.5 + kd * 0.5);
      if (p.mesh.position.y < 0.05) p.life = Math.min(p.life, 0.1);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    if (p.kind === 'leaf') {
      // 落ち葉: 揺れながら 降り、回って から 消える (地面に ついたら すぐ 消える)
      p.vel.y -= 1.6 * dt;
      if (p.vel.y < -0.85) p.vel.y = -0.85;
      // I28 3周目: 突風で 風下へ 流される (同じ 風の 位相)
      const gustL = Math.sin(animT * 0.23 + 1.0) * 0.12;
      p.mesh.position.x += (p.vel.x + gustL * 1.6 + Math.sin(p.life * 6.5 + p.seed) * 0.45) * dt;
      p.mesh.position.z += (p.vel.z + Math.cos(p.life * 5.5 + p.seed) * 0.35) * dt;
      p.mesh.position.y += p.vel.y * dt;
      p.mesh.rotation.z += dt * 4.5;
      p.mesh.rotation.x += dt * 2.5;
      if (p.mesh.position.y < 0.05) { p.mesh.position.y = 0.05; p.vel.y = 0; p.life = Math.min(p.life, 0.3); }
      const kl = Math.max(0, p.life / p.max);
      p.mesh.material.opacity = Math.min(1, kl * 2.5);
      if (p.life <= 0) p.mesh.visible = false;
      continue;
    }
    p.vel.y -= 9.8 * dt;
    p.mesh.position.addScaledVector(p.vel, dt);
    if (p.mesh.position.y < 0.03) { p.mesh.position.y = 0.03; p.vel.set(0, 0, 0); }
    const k = Math.max(0, p.life / p.max);
    p.mesh.material.opacity = k;
    if (p.kind === 'dust') {
      // baseS/baseO は spawnStepPuff が 下げる (足元の 埃は ちいさく。I09 3周目)
      p.mesh.scale.setScalar((p.baseS || 1) * (1 + (1 - k) * 1.6));
      p.mesh.material.opacity = k * (p.baseO || 1);
    }
    if (p.life <= 0) p.mesh.visible = false;
  }
}

const _csM = new THREE.Matrix4();
const _csV = new THREE.Vector3();
function updateClouds(dt) {
  // I28 2周目: 風に 突何が ある (風車の羽と 煙の 渦と 同じ 位相)
  const gust = Math.sin(animT * 0.23 + 1.0) * 0.12;
  for (let i = 0; i < clouds.length; i++) {
    const c = clouds[i];
    c.position.x += dt * (0.35 + gust);
    if (c.position.x > 45) c.position.x = -45;
    // 影は 雲と 一緒に 流れる (ずれは 太陽の 角度の 半分ほど)。
    // I28 2周目: 影が のろのろ 蛇行し、形が 「呼吸する」 (一直線に 並んで 流れない)
    const s = cloudShadows[i];
    const zx = c.position.z - c.position.y * 0.12 + Math.sin(animT * 0.07 + i * 2.1) * 0.9;
    _csM.makeRotationY(Math.sin(animT * 0.05 + i * 1.3) * 0.35);
    _csM.scale(_csV.set(
      s.sx * (1 + Math.sin(animT * 0.11 + i * 1.7) * 0.07), 1,
      s.sz * (1 + Math.sin(animT * 0.09 + i) * 0.07)));
    _csM.setPosition(c.position.x - c.position.y * 0.18, 0.025, zx);
    cloudShadowIM.setMatrixAt(i, _csM);
  }
  cloudShadowIM.instanceMatrix.needsUpdate = true;
}

function updateBounce(dt) {
  for (let i = bounceAnims.length - 1; i >= 0; i--) {
    const b = bounceAnims[i];
    const base = b.base || 1; // 木など スケールを持つ物も 対応する
    if (b.baseY === undefined) b.baseY = b.group.position.y; // 建つてからの高さ
    b.t += dt;
    const k = Math.min(1, b.t / 0.5);
    if (b.rise && b.rise >= 1) {
      // 建つ 建物: 伸びて 立ち上がる → 着地して つぶれる → 戻る (I12 2周目)
      let sx, sy;
      // I12 3周目: つぶれて 着地する 瞬間 (k 0.6) に 足元に ちいさな
      // 土けむり (建つ時の 輪の 埃に 続いて 「どすん」が 二段に なる)。
      if (b.rise >= 1 && !b.settled && b.t >= 0.3) {
        b.settled = true;
        spawnDustRing(b.group.position.x, b.group.position.z, 5);
      }
      if (k < 0.6) { const u = k / 0.6; sy = 0.45 + u * 0.73; sx = 0.6 + u * 0.35; }
      else if (k < 0.78) { const u = (k - 0.6) / 0.18; sy = 1.18 - u * 0.36; sx = 0.95 + u * 0.19; }
      else { const u = (k - 0.78) / 0.22; sy = 0.82 + u * 0.18; sx = 1.14 - u * 0.14; }
      b.group.scale.set(sx * base, Math.max(0.05, sy) * base, sx * base);
    } else {
      // 下から ぽん: 少し大きくなってから戻る
      const s = k < 0.6 ? 0.5 + (k / 0.6) * 0.65 : 1.15 - ((k - 0.6) / 0.4) * 0.15;
      b.group.scale.set(base, Math.max(0.05, s) * base, base);
    }
    // 下から 持ち上がる (rise のある 建物だけ。地面より 下から 現れる)
    if (b.rise) {
      const rk = Math.min(1, b.t / 0.3);
      const e = 1 - (1 - rk) * (1 - rk); // ease-out
      b.group.position.y = b.baseY - b.rise * (1 - e);
    }
    if (k >= 1) {
      b.group.scale.set(base, base, base);
      if (b.rise) b.group.position.y = b.baseY;
      bounceAnims.splice(i, 1);
    }
  }
}

// 環境の ゆらぎ 用の 時計。step の 中でだけ 進む (タイトルでも 村が 動く)。
// 遊ぶ 間 は S.time と 同じ 動き方 (S.time は 丸めが 直るので そちらを 使う所も ある)。
let animT = 0;
function step(dt) {
  flushDirtySave(); // I06 3周目: 直前の 1 秒の 変化を 書き直す (1 秒に 1 回まで)
  if (S.phase === 'paused') return;
  animT += dt;
  if (S.phase === 'play') {
    S.time += dt;
    updatePlayer(dt);
    updateMusic();
  }
  updateTrees(dt);
  updateTreeMeshes(dt);
  updateGoldGlow();
  updateComboRing(); // I24 3周目: 連切の リズムの 輪
  updateDepot(dt);
  updatePads(dt);
  updatePadProgress(); // I12 3周目: 印の 進み弧 (払いの 進みで 埋まる)
  updatePen(dt);
  updateKitchen(dt);
  updateShop(dt);
  updateHire(dt);
  updateWorkers(dt);
  updateWorkerMeshes();
  updateCustomerMeshes(dt);
  updateAnimals(dt);
  updateAnimalMeshes();
  updateTuftChew();
  updateFlying(dt);
  updateParticles(dt);
  updateBounce(dt);
  updateMarkPulses(dt);
  updateWaveRings(dt);
  updatePopAnims(dt);
  updateBench(dt);
  updateClouds(dt);
  updateAmbient(dt);
  // 水車の車は のどかに 回り続ける (paused では 止まる)
  // I28 2周目: 風に のどかに 揺れる (水に 押される 感じ。風車の羽と 同じ 突風)
  if (millWheel) millWheel.rotation.z = animT * 0.9 + Math.sin(animT * 0.23 + 1.0) * 0.1;
  // 太陽の つきまといと 付き影は 毎フレーム (I10 2周目: step の中に 置いて
  // node の 試しでも 更新されるように。paused では 止まるが 物は 動かないので 同じ)
  updateSun();
  updateContactShadows();
  // カメラも 一緒に (I18 2周目: 早送りでも 主人公の 後ろへ 追いつく。
  // paused では 物は 動かないので 止まったままで 同じ)
  updateCamera(dt);
  // 進み具合の 表示 (I26 2周目: step の中に 置いて 早送りでも
  // 目標の 字と 小さい 印が 更新されるように。paused では 止まるが
  // 物は 動かないので 同じ。animate からの 呼び出しは 不要に なった)
  updateGoalHint();
}

// 村の life: 風車の回転・煙突のけむり・蝶・鳥。
// タイトルでも 動く (step の中でだけ 進む。paused では 止まる)
let houseSmokeT = 1.2, kitchenIdleSmokeT = 3.0, kitchen2IdleSmokeT = 4.0;
let hearthSmokeT = 2.0; // I28 2周目: 焚き火の からり煙 (煙のプールは 共用)
let millSplashT = 1.0; // I28 3周目: 水車の 水はねの 間隔
let windLeafT = 1.0;   // I28 3周目: 突風が 強いと 散る 葉の 間隔
let goldMoteT = 0.6; // 金色の 木の 光の 粉の 間隔 (I24 2周目)
const HOUSE_CHIM = { x: 1.0, y: 3.7, z: -7.0 }; // 家の煙突の先
let kitchen2Smoke = null; // 2 つ目の加工場の煙突の先 (建った時に 計算)
function updateAmbient(dt) {
  // I28 2周目: 突風で のどかに 加速・減速 (雲の影と 煙と 同じ 位相の 風)
  if (windmillBlades) windmillBlades.rotation.z = animT * 0.75 + Math.sin(animT * 0.23 + 1.0) * 0.14;
  // I28 3周目: 風見旗が 翻る (常に 下風を 向き、突風で 大きく 翻る)
  if (windmillFlag) {
    const gn = 0.5 + 0.5 * Math.sin(animT * 0.23 + 1.0);
    windmillFlag.rotation.y = windmillFlagYaw + Math.sin(animT * 5.3) * 0.3 * (0.4 + 0.6 * gn);
    windmillFlag.rotation.z = -0.06 + Math.sin(animT * 6.1 + 1.0) * 0.09;
    windmillFlag.scale.x = 0.72 + 0.28 * gn + Math.sin(animT * 8.7) * 0.06;
  }
  updateButterflies(dt);
  updateBirds();
  // 家の煙突: いつも のどかに けむる (I28 3周目: 突風が 強いと 出方が slightly 上がる)
  houseSmokeT -= dt;
  if (houseSmokeT <= 0) {
    const gn = 0.5 + 0.5 * Math.sin(animT * 0.23 + 1.0);
    houseSmokeT = 2.1 + (1 - gn) * 0.7;
    spawnSmoke(HOUSE_CHIM.x, HOUSE_CHIM.y, HOUSE_CHIM.z);
  }
  // 加工場の煙突: 炊事中は updateKitchen が 速く けむりを 出す (火が 入っている 合図)。
  // だれも いない間も のろのろ けむる (村に 火が 入っている 見せ方)
  if (kitchenBuilt) {
    kitchenIdleSmokeT -= dt;
    if (kitchenIdleSmokeT <= 0) { kitchenIdleSmokeT = 3.5; spawnSmoke(kitchenSmoke.x, kitchenSmoke.y, kitchenSmoke.z); }
  }
  if (kitchen2Built && kitchen2Smoke) {
    kitchen2IdleSmokeT -= dt;
    if (kitchen2IdleSmokeT <= 0) { kitchen2IdleSmokeT = 4.5; spawnSmoke(kitchen2Smoke.x, kitchen2Smoke.y, kitchen2Smoke.z); }
  }
  // I20 2周目: 2 つ目の加工場の 吊るした 看板は ゆらゆら (店のものと 同じ見せ方)
  if (kitchen2HangSign) kitchen2HangSign.rotation.x = Math.sin(animT * 1.7 + 1.1) * 0.09;
  // I20 2周目: 新しい料理の 台は のどかに 湯立つ (出来たての 見せ方。湯気のプールは 共用)
  if (dish2Built && dish2SteamPos) {
    dish2SteamT -= dt;
    if (dish2SteamT <= 0) { dish2SteamT = 1.15; spawnSteam(dish2SteamPos.x, dish2SteamPos.y, dish2SteamPos.z); }
  }
  // I24 2周目: 今切れる 金色の 木から 時々 光の 粉が 昇る
  // («あそこに いい物が ある»の 合図。遠くからでも 見つかる)
  goldMoteT -= dt;
  if (goldMoteT <= 0) {
    goldMoteT = 0.75;
    const goldens = trees.filter(t => t.state === 'ready' && t.golden);
    if (goldens.length) {
      const gt = goldens[(prng() * goldens.length) | 0];
      spawnGoldMote(gt.x, (1.3 + prng() * 0.9) * gt.scale, gt.z);
    }
  }
  // かまどの 焚き火: 炎が のどかに 揺れ、火の粉が 時々 昇る
  // (炊事と は 関係なく のろのろ 出る。明滅ではなく 小さな 揺らぎ)
  if (hearthBuilt && hearthFlame) {
    // I07 3周目: 焚き火が 炊事に 反応する (かまどの「助け」が 見える)。
    // 炊事中は 炎が 少し 大きく 火の粉が 速く 昇り、止まる と ゆるやかに 戻る。
    hearthFireK += ((kitchenCooking ? 1 : 0) - hearthFireK) * Math.min(1, dt * 2.2);
    const fk = 1 + hearthFireK * 0.26;
    const fy = (1 + Math.sin(animT * 9.3) * 0.1 + Math.sin(animT * 15.7 + 1.3) * 0.06) * (1 + hearthFireK * 0.3);
    hearthFlame.scale.set((1 + Math.sin(animT * 7.1) * 0.07) * fk, fy, (1 + Math.cos(animT * 8.3) * 0.07) * fk);
    hearthFlame.rotation.y = animT * 1.1;
    hearthEmberT -= dt;
    if (hearthEmberT <= 0) {
      hearthEmberT = 0.55 - hearthFireK * 0.25;
      spawnEmber(HEARTH_FIRE.x, 0.6, HEARTH_FIRE.z);
    }
    // I28 2周目: 焚き火からも うすい けむりが 立つ (村に 火が 入っている 見せ方)
    hearthSmokeT -= dt;
    if (hearthSmokeT <= 0) {
      hearthSmokeT = 3.2;
      spawnSmoke(HEARTH_FIRE.x, 1.15, HEARTH_FIRE.z);
    }
  }
  // I28 3周目: 水車の 下端から 水はねが はねる (車が 水かきで 回す 見せ方)
  if (millBuilt && millSplash) {
    millSplashT -= dt;
    if (millSplashT <= 0) {
      millSplashT = 0.5 + prng() * 0.35;
      spawnSplash(millSplash.x, millSplash.z);
    }
  }
  // I28 3周目: 突風が 強いと 木から 葉が 1 枚 2 枚 散る (同じ 風の 位相)
  windLeafT -= dt;
  if (windLeafT <= 0) {
    const gn = 0.5 + 0.5 * Math.sin(animT * 0.23 + 1.0);
    if (gn > 0.82) {
      windLeafT = 0.55 + prng() * 0.7;
      const ready = trees.filter(t => t.state === 'ready' && !t.noRender);
      if (ready.length) {
        const t = ready[(prng() * ready.length) | 0];
        spawnLeaf(t.x + (prng() - 0.5) * 1.2 + 0.5, (1.6 + prng() * 1.0) * t.scale, t.z + (prng() - 0.5) * 1.2, leafColorOf(t));
      }
    } else {
      windLeafT = 0.35;
    }
  }
}

// I28 2周目: 動く村の 見た目 の 状態 (試し用。named export — debug は 6 キー 規約)
export function villageLifeState() {
  let landed = 0;
  for (const b of butterflies) if (butterflyLandK(b, animT) > 0.6) landed++;
  let gliding = 0;
  for (const b of birds) {
    const g = 0.5 + 0.5 * Math.sin(animT * 0.45 + b.ph * 2.0);
    if (g < 0.3) gliding++;
  }
  let smokeAlive = 0, smokeRisen = 0;
  for (const p of particles) {
    if (p.kind === 'smoke' && p.life > 0) {
      smokeAlive++;
      if (p.mesh.position.y > (p.y0 || 0) + 0.05) smokeRisen++;
    }
  }
  // I28 3周目: 散る葉・水はね・驚いた蝶の 数 (試し用)
  let leaves = 0, drops = 0, fleeMax = 0;
  for (const p of particles) {
    if (p.life <= 0) continue;
    if (p.kind === 'leaf') leaves++;
    else if (p.kind === 'drop') drops++;
  }
  for (const b of butterflies) fleeMax = Math.max(fleeMax, b.flee || 0);
  const rt = trees.find(t => t.state === 'ready');
  let treeTilt = null;
  if (rt) {
    const q = rt.rotQ;
    const qz = q.z !== undefined ? q.z : q._z;
    const qw = q.w !== undefined ? q.w : q._w;
    treeTilt = +(2 * Math.atan2(qz || 0, qw === undefined ? 1 : qw)).toFixed(4);
  }
  return {
    windmillRot: windmillBlades ? +windmillBlades.rotation.z.toFixed(4) : null,
    millRot: millWheel ? +millWheel.rotation.z.toFixed(4) : null,
    gust: +Math.sin(animT * 0.23 + 1.0).toFixed(4),
    landed, gliding, smokeAlive, smokeRisen, treeTilt,
    flagYaw: windmillFlag ? +windmillFlag.rotation.y.toFixed(4) : null,
    flagSx: windmillFlag ? +windmillFlag.scale.x.toFixed(4) : null,
    leaves, splash: drops, fleeMax: +fleeMax.toFixed(3),
  };
}

// I28 3周目: 試し用 — 主人公の 位置を 置く (蝶の 驚き等を 試す用。debug は 6 キー のまま)
export function placePlayerNow(x, z) { player.x = x; player.z = z; }

// I28 2周目: 試し用 — 水車を 直接 建てる (通常遊びでは 広げる pad から)。debug は 6 キー のまま。
export function buildMillNow() { buildMill(); }

// ================= カメラ =================
let titleAngle = 0;
// I19 2周目: 周回が 「呼吸する」 (半径と 高さが のどかに 変わり・
// 見る 点も ごく slightly ずれる)。遊ぶ 場面から タイトルへ 戻ると
// camera が 約 1 秒で 周回へ滑り込む (カクッと 切れない)。
let titleBlend = 1;
const titleFrom = { x: 0, y: 14, z: 12, lx: 0, ly: 1, lz: 2.5 };
const _to = { x: 0, y: 0, z: 0, lx: 0, lz: 0 };
function enterTitleCam() {
  titleFrom.x = camera.position.x; titleFrom.y = camera.position.y; titleFrom.z = camera.position.z;
  titleFrom.lx = camera.position.x; titleFrom.ly = 1; titleFrom.lz = camera.position.z - 9.5;
  titleBlend = 0;
}
function titleOrbit() {
  const r = 15.6 + Math.sin(titleAngle * 0.43) * 1.7;
  _to.x = Math.cos(titleAngle) * r + 2;
  _to.y = 8.6 + Math.sin(titleAngle * 0.31 + 1.2) * 0.9;
  _to.z = Math.sin(titleAngle) * r - 1;
  _to.lx = 2 + Math.sin(titleAngle * 0.27) * 0.9;
  _to.lz = -1 + Math.cos(titleAngle * 0.23) * 0.9;
}
const camLook = { x: 0, z: 0 }; // なめらかな 見込み点 (I18 2周目)
function updateCamera(dt) {
  if (S.phase === 'title') {
    titleAngle += dt * 0.12;
    titleOrbit();
    if (titleBlend < 1) {
      titleBlend = Math.min(1, titleBlend + dt * 1.1);
      const k = titleBlend * titleBlend * (3 - 2 * titleBlend); // smoothstep
      camera.position.set(
        titleFrom.x + (_to.x - titleFrom.x) * k,
        titleFrom.y + (_to.y - titleFrom.y) * k,
        titleFrom.z + (_to.z - titleFrom.z) * k);
      camera.lookAt(
        titleFrom.lx + (_to.lx - titleFrom.lx) * k,
        titleFrom.ly + (_to.ly - titleFrom.ly) * k,
        titleFrom.lz + (_to.lz - titleFrom.lz) * k);
    } else {
      camera.position.set(_to.x, _to.y, _to.z);
      camera.lookAt(_to.lx, 1, _to.lz);
    }
  } else {
    // 主人公を なめらかに 追う (I18 2周目): 動く向きへ 少しだけ 先を 見る。
    // 見込み点 自身も なめらかに 動くので、向きを 変えた 瞬間に
    // カメラが ぷらっと 振れない。目標から 遠い時 (始めた 直後・
    // 大きな 移動の 直後) は 速く 追いつく。
    let lx = pv.x * 0.22, lz = pv.z * 0.22;
    const ll = Math.hypot(lx, lz);
    if (ll > 1.2) { lx *= 1.2 / ll; lz *= 1.2 / ll; }
    const lk = 1 - Math.exp(-4.5 * dt);
    camLook.x += (lx - camLook.x) * lk;
    camLook.z += (lz - camLook.z) * lk;
    const tx = player.x + camLook.x, tz = player.z + camLook.z;
    const dist = Math.hypot(tx - camera.position.x, (tz + 9.5) - camera.position.z);
    const k = 1 - Math.exp(-(6 + Math.min(7, dist * 0.9)) * dt);
    // 速い时に ごく slightly 引く (I18 3周目): 走る时だけ 视野が 広く なって
    // 手ざわりが 轻い。最大 +1.0 なので 明るさや 影の 範囲には 影響しない。
    const spc = Math.hypot(pv.x, pv.z);
    const yT = 13.5 + Math.min(1.0, spc * 0.22);
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (yT - camera.position.y) * k;
    camera.position.z += (tz + 9.5 - camera.position.z) * k;
    camera.lookAt(camera.position.x, 1, camera.position.z - 9.5);
  }
}

// ================= HUD =================
const hudWood = document.getElementById('hudWood');
const hudMoney = document.getElementById('hudMoney');
const hudCarry = document.getElementById('hudCarry');
const hudGain = document.getElementById('hudGain'); // +N の 飛び出し (I17 3周目)
const padLabel = document.getElementById('padLabel');
let lastHud = '';
let lastPadKey = ''; // padLabel の 数表示の 前回の値 (変わった時 ぱんとはねる。I12 2周目)
// padLabel の 置き場所を 決める 純粋な 関数 (I33・node の 試し test/hud-place.mjs 用)。
// 候補 cands ([[x,y],...]) の 順で、最初に通る 場所の 中心 [x,y] を 返す。
// 通らない = 主人公 (player: [x,y] or null)・客 (custs)・建物 (buildCircles:
// [x,y,半径])・HUD (hudR)・goalHint (goalR) の いずれかと 重なる。
// 主人公は 体+荷物+影を 含めて 十分あけて 避ける (点検の 重なり 判定の 余裕)。
function padLabelSpot(cands, lw, lh, W, H, player, custs, hudR, goalR, buildCircles) {
  const hit = (x, y) => {
    if (player && Math.abs(x - player[0]) < lw / 2 + 80 && Math.abs(y - player[1]) < lh / 2 + 70) return true;
    for (const [qx, qy] of custs)
      if (Math.abs(x - qx) < lw / 2 + 30 && Math.abs(y - qy) < lh / 2 + 30) return true;
    for (const [bx, by, br] of buildCircles) {
      const dx = Math.max(Math.abs(x - bx) - lw / 2, 0);
      const dy = Math.max(Math.abs(y - by) - lh / 2, 0);
      if (Math.hypot(dx, dy) < br + 6) return true;
    }
    if (hudR && x + lw / 2 > hudR.left - 4 && x - lw / 2 < hudR.right + 4 &&
        y + lh / 2 > hudR.top - 4 && y - lh / 2 < hudR.bottom + 4) return true;
    if (goalR && x + lw / 2 > goalR.left - 4 && x - lw / 2 < goalR.right + 4 &&
        y + lh / 2 > goalR.top - 4 && y - lh / 2 < goalR.bottom + 4) return true;
    return false;
  };
  for (const [bx, by] of cands) {
    const lx = Math.max(lw / 2 + 4, Math.min(W - lw / 2 - 4, bx));
    const ly = Math.max(lh / 2 + 4, Math.min(H - lh / 2 - 4, by));
    if (hit(lx, ly)) continue;
    return [lx, ly];
  }
  return null;
}
export { padLabelSpot }; // 試し用 (test/hud-place.mjs)。ブラウザでは 使わない。

// 主人公と背中の荷物 (I09 2周目) の 見た目状態 (test/player-visual.mjs 用)。
export function playerVisualState() {
  return {
    hasFace: !!(cheekL && cheekR && noseM && hatLeafM && scarfTail),
    hasBrows: !!(browL && browR),
    carryStackTilt,
    backGearVisible: backGear ? backGear.visible : false,
    backGearCount: backGear ? backGear.children.length : 0,
    gaitK,
    moving: player.moving,
    bodyY: bodyGroup.position.y,
    bodyScaleY: bodyGroup.scale.y,
    bodyScaleX: bodyGroup.scale.x,
    leanX: bodyGroup.rotation.x,
    scarfTailRotX: scarfTail ? scarfTail.rotation.x : 0,
    carryCount: carryItems.length,
    carryY: carryItems.map(c => c.y),
    carryRotZ: carryItems.map(c => c.rz),
    carryStackY: carryStack.position.y,
    flyers: flyers.length,
    flyScales: flyers.map(f => f.scale),
    dustAlive: particles.filter(p => p.kind === 'dust' && p.life > 0).length,
    // I27 3周目: 上げの 見た目 (かごの 揺れ・くつの 埃・おのの 金粉)
    hasBasket: !!basketGrp,
    basketRotZ: basketGrp ? basketGrp.rotation.z : 0,
    basketRotX: basketGrp ? basketGrp.rotation.x : 0,
    shoesDone,
    axeDone,
    shoeDashT,
    goldMoteAlive: particles.filter(p => p.kind === 'goldmote' && p.life > 0).length,
  };
}
// 試し用: 木の状態ごとの 本数 (test/hand-sim.mjs など)。ブラウザでは 使わない。
export function treeStateCounts() {
  const v = { ready: 0, chop: 0, falling: 0, land: 0, stump: 0, sap: 0 };
  for (const t of trees) v[t.state]++;
  return v;
}
// 試し用の 調査口 (一時的): 主人公の 近い 木を 生で 出す
export function debugTreeDump(x, z, n) {
  const list = trees.map(t => ({ id: t.id, x: +t.x.toFixed(2), z: +t.z.toFixed(2), st: t.state, t: +t.t.toFixed(2), reach: t.reach, d: +Math.hypot(x - t.x, z - t.z).toFixed(2) }))
    .sort((a, b) => a.d - b.d);
  return { near: list.slice(0, n), combo: chopCombo, chopTime: chopTimeNow(), carry: S.carry.wood, carryMax: CFG.carryMax };
}
// 試し用: 木を切る 見た目の 写し (I11 2周目)。ブラウザでは 使わない。
function countVisibleIM(im) {
  if (!im || !Array.isArray(im.matrices)) return -1; // node の スタブだけで 数えられる
  let n = 0;
  for (const m of im.matrices) if (m && m.some(v => v !== 0)) n++;
  return n;
}
export function treeChopVisualState() {
  const v = [0, 0, 0, 0];
  for (const t of trees) v[t.variant]++;
  let chips = 0, leaves = 0;
  for (const p of particles) {
    if (p.life <= 0) continue;
    if (p.kind === 'chip') chips++;
    else if (p.kind === 'leaf') leaves++;
  }
  let saw = 0, sap2 = 0;
  for (const t of trees) {
    if (t.state === 'stump') saw++;
    if (t.state === 'sap') sap2++;
  }
  const sap2First = (sapLeaf2IM && Array.isArray(sapLeaf2IM.matrices))
    ? (sapLeaf2IM.matrices.find(m => m && m.some(x => x !== 0)) || null)
    : null;
  return {
    variants: v, chips, leaves, saw, sap2,
    bloomIM: leafBloomIM.count, sawIM: sawIM.count, sap2IM: sapLeaf2IM.count,
    sawVisible: countVisibleIM(sawIM), sap2Visible: countVisibleIM(sapLeaf2IM), sap2First,
    // I11 3周目: 切りこみ (切る間に だけ 見える 暗い 楔)
    notchIM: notchIM.count, notchVisible: countVisibleIM(notchIM),
    notchFirst: (notchIM && Array.isArray(notchIM.matrices))
      ? (notchIM.matrices.find(m => m && m.some(x => x !== 0)) || null)
      : null,
  };
}
// 試し用: 建つ瞬間の 見た目の 写し (I12 2周目)。ブラウザでは 使わない。
export function buildFxState() {
  const act = waveRings.find(w => w.active);
  return {
    pulses: markPulses.length,
    pulseScale: markPulses.length ? markPulses[0].s.mark.scale.x : 0,
    pulseOpacity: markPulses.length ? markPulses[0].s.mark.material.opacity : 0,
    waves: waveRings.filter(w => w.active).length,
    waveScale: act ? act.mesh.scale.x : 0,
    waveOpacity: act ? act.mesh.material.opacity : 0,
    dust: particles.filter(p => p.kind === 'dust' && p.life > 0).length,
    flyerSpins: flyers.map(f => [f.spinX !== undefined ? f.spinX : 8, f.spinZ || 0]),
    bounceScales: bounceAnims.map(b => [b.group.scale.x, b.group.scale.y]),
  };
}
// 試し用: 建つ瞬間 I12 3周目 の 写し (印の 進み弧・しっぽ・着地の 土けむり)。
// ブラウザでは 使わない。
export function buildI12_3State() {
  return {
    pads: spots.filter(s => s.kind === 'pad').map(s => ({
      id: s.id,
      frac: padProgress(s),
      visible: !!(s.prog && s.prog.visible),
      drawCount: (s.prog && s.prog.geometry.drawRange) ? s.prog.geometry.drawRange.count : -1,
    })),
    trailFlyers: flyers.filter(f => f.trail).length,
    dust: particles.filter(p => p.kind === 'dust' && p.life > 0).length,
    settled: bounceAnims.filter(b => b.settled).length,
  };
}
// 試し用: 動物の状態の 写し (test/meat-life.mjs など)。ブラウザでは 使わない。
export function animalStates() {
  return animals.map(a => ({
    x: a.x, z: a.z, tx: a.tx, tz: a.tz, gateT: a.gateT, gx: a.gx, gz: a.gz,
    facing: a.facing, variant: a.variant, walking: a.walking,
  }));
}

// HUD の 数表示 (I17 2周目)。値が 変わった span だけ ちいさく はねる。
// 連続で 変わる時 (降ろし中など) は 0.45 秒に 1回まで おさえて
// びくびく しないように する (明滅ではない)。updateHud から 毎フレーム 呼ばれる。
// named export は 試し用 (test/hud-visual.mjs)。
let lastHudWoodV = -1, lastHudMoneyV = -1, lastHudCarryV = -1, lastCarryMaxV = -1;
const lastHudBumpT = { wood: -9, money: -9, carry: -9 };
// +N の 飛び出し (I17 3周目): 増えた分を 0.5 秒に 1回まで 集めて 出す。
let hudGainPending = 0, lastHudGainT = -9, hudGainTimer = 0;
function showHudGain(n) {
  hudGain.classList.add('hidden');
  void hudGain.offsetWidth; // animation を やり直す
  hudGain.textContent = '+' + Math.min(999, n);
  hudGain.classList.remove('hidden');
  clearTimeout(hudGainTimer);
  hudGainTimer = setTimeout(() => hudGain.classList.add('hidden'), 1000);
}
function bumpHud(el, which) {
  if (S.time - lastHudBumpT[which] < 0.45) return;
  lastHudBumpT[which] = S.time;
  el.classList.remove('bump');
  void el.offsetWidth;
  el.classList.add('bump');
}
export function updateHudValues() {
  if (S.wood !== lastHudWoodV) {
    hudWood.textContent = '木材 ' + S.wood;
    bumpHud(hudWood, 'wood');
    lastHudWoodV = S.wood;
  }
  if (S.money !== lastHudMoneyV) {
    hudMoney.textContent = 'お金 ' + S.money;
    bumpHud(hudMoney, 'money');
    // 増えた分を 蓄えて おく (読み込み直後の 初回では 出さない)
    const d = S.money - lastHudMoneyV;
    if (lastHudMoneyV >= 0 && d > 0) hudGainPending += d;
    lastHudMoneyV = S.money;
  }
  // +N を 0.5 秒に 1回まで 出す (コインが 連続で 着いても びくびく しない)
  if (hudGainPending > 0 && S.time - lastHudGainT >= 0.5) {
    showHudGain(hudGainPending);
    hudGainPending = 0;
    lastHudGainT = S.time;
  }
  const ct = carryTotal();
  if (ct !== lastHudCarryV || CFG.carryMax !== lastCarryMaxV) {
    hudCarry.textContent = '荷物 ' + ct + '/' + CFG.carryMax;
    bumpHud(hudCarry, 'carry');
    lastHudCarryV = ct;
    lastCarryMaxV = CFG.carryMax;
    // 入りの バー (背中に 何割 積んだか)。setProperty の 無い 環境 (node の
    // 試しの一部) では 何も しない (CSS の --fill は 0% が 初期値)。
    if (typeof hudCarry.style.setProperty === 'function') {
      const pct = Math.max(0, Math.min(100, Math.round(ct / CFG.carryMax * 100)));
      hudCarry.style.setProperty('--fill', pct + '%');
    }
  }
  // 背中に いっぱい 積めた時だけ だぬの ふちと 字が 暖色に (静的な 色。明滅ではない)
  hudCarry.classList.toggle('full', ct >= CFG.carryMax);
}

function updateHud() {
  const key = S.wood + '|' + S.money + '|' + carryTotal() + '|' + CFG.carryMax;
  if (key !== lastHud) {
    lastHud = key;
    updateHudValues();
  }
  // 建てる場所の表示: 一番近い開いた pad の 「印のそば」 に小さく。
  // 主人公に 重ねない: 印の右側に 収まらなければ 左側へ、それでも
  // 重なるなら 隠す (ART: 主人公の上に 字を 重ねない)。
  let best = null, bestD = 14;
  for (const s of spots) {
    if (s.kind !== 'pad' || !s.open || s.done) continue;
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (best && S.phase !== 'title') {
    const W = window.innerWidth, H = window.innerHeight;
    const c = new THREE.Vector3(best.x, 1.0, best.z).project(camera);
    const c2 = new THREE.Vector3(best.x + 1, 1.0, best.z).project(camera);
    const pxPerUnit = Math.abs((c2.x - c.x) * 0.5 * W); // 1 m あたりの px
    if (c.z < 1 && pxPerUnit > 4) {
      // 要る数/今の数。足りた 資源は 緑がかる (I12 2周目)。
      // だぬの したに 細い 金の 進みバー (I12 3周目。飛んでいる物も 含む)。
      const fracPct = Math.round(padProgress(best) * 100);
      let need = '';
      if (best.needWood > 0) need += ' <span class="' + (best.haveWood >= best.needWood ? 'ok' : '') + '">木' + best.haveWood + '/' + best.needWood + '</span>';
      if (best.needMoney > 0) need += ' <span class="' + (best.haveMoney >= best.needMoney ? 'ok' : '') + '">金' + best.haveMoney + '/' + best.needMoney + '</span>';
      if (best.group === 'hire') need += ' ' + best.count + '/3';
      need += ' <span class="pbar"><i style="width:' + fracPct + '%"></i></span>';
      const labelKey = best.id + '|' + best.haveWood + '|' + best.haveMoney + '|' + best.count + '|' + fracPct;
      if (labelKey !== lastPadKey) {
        lastPadKey = labelKey;
        padLabel.innerHTML = (WHAT_LABEL[best.what] || best.what) + need;
        padLabel.classList.remove('pop'); // 数が 変わった時 ちいさく はねる (I12 2周目)
        void padLabel.offsetWidth;
        padLabel.classList.add('pop');
      }
      padLabel.classList.remove('hidden'); // 測るため 先に 出す
      const lw = padLabel.offsetWidth || 110;
      const lh = padLabel.offsetHeight || 20;
      const pv = new THREE.Vector3(player.x, 1.0, player.z).project(camera);
      const psx = (pv.x * 0.5 + 0.5) * W, psy = (-pv.y * 0.5 + 0.5) * H;
      const cx0 = (c.x * 0.5 + 0.5) * W, cy0 = (-c.y * 0.5 + 0.5) * H;
      // 候補の 場所: 印の 右そば → 左そば → 上 → 下。上の順で 最初に通るもの。
      const off = (best.r + 0.5) * pxPerUnit + lw / 2; // 印の そば (中心から)
      const up = best.r * pxPerUnit + lh / 2 + 26;    // 印の 上/下 (中心から)
      const cands = [[cx0 + off, cy0], [cx0 - off, cy0], [cx0, cy0 - up], [cx0, cy0 + up]];
      // 客の 画面位置 (重なりを 避けるため。多い時は 16 人まで)
      const custs = [];
      for (const cu of customers) {
        if (custs.length >= 16) break;
        const cp = new THREE.Vector3(cu.x, 0.9, cu.z).project(camera);
        if (cp.z < 1) custs.push([(cp.x * 0.5 + 0.5) * W, (-cp.y * 0.5 + 0.5) * H]);
      }
      // 建物の 画面の 円 (ART: 建物の上に 字を 重ねない)。建っている物だけ。
      const builds = [{ x: HOUSE.x, z: HOUSE.z, r: 2.2 }, WINDMILL];
      if (hutBuilt) builds.push(HUT);
      if (kitchenBuilt) builds.push(KITCHEN_BUILD);
      if (shopBuilt) builds.push(SHOP_BUILD);
      if (pen2Built) builds.push(HUT2);
      if (hearthBuilt) builds.push(HEARTH_BUILD);
      if (shop2Built) builds.push(SHOP2_BUILD);
      if (kitchen2Built) builds.push(KITCHEN2_BUILD);
      if (millBuilt) builds.push(MILL_BUILD);
      if (dish2Built) builds.push(DISH2_BUILD);
      const buildCircles = [];
      for (const b of builds) {
        const bp = new THREE.Vector3(b.x, 1.2, b.z).project(camera);
        if (bp.z < 1) buildCircles.push([(bp.x * 0.5 + 0.5) * W, (-bp.y * 0.5 + 0.5) * H, b.r * pxPerUnit]);
      }
      const hudR = hudEl.classList.contains('hidden') ? null : hudEl.getBoundingClientRect();
      const goalR = goalHintEl.classList.contains('hidden') ? null : goalHintEl.getBoundingClientRect();
      const placed = padLabelSpot(cands, lw, lh, W, H,
        pv.z < 1 ? [psx, psy] : null, custs, hudR, goalR, buildCircles);
      if (!placed) { padLabel.classList.add('hidden'); lastPadKey = ''; return; }
      padLabel.style.left = placed[0] + 'px';
      padLabel.style.top = placed[1] + 'px';
      return;
    }
  }
  padLabel.classList.add('hidden');
  lastPadKey = '';
}

// ================= 進み具合の表示 (I26): 次の 目標の 矢印 =================
// 「次に やればよいこと」を 小さな 矢印と 光る 輪で 示す。
// 優先: 待っている 客 → たまった 肉 → できた 料理 → 次の 建てる 場所。
// 字は 画面 下中央の 小さい だぬ (主人公・客に 重ねない)。矢印は
// 3D の 村の上に 浮く (建てる 印と 同じ 金の 色)。明滅ではなく のどかな 上下と 呼吸。
// I26 2周目: 主の 目標の あとは 「まだ できること」の 小さい 光る 印を 2 つ
// (柵の 出口の 肉 = ピンク・加工場の できた 料理 = 白)。主の 目標が
// 客の 時は 矢印が 店を 指すので 客の 印は 要らない (だぬに 数も 足した)。
// 印は 目標の 上に 立つと 隠れる (矢印と 同じ 決まり)。現れる 時だけ
// 小さな「ぽん」(明滅ではない)。draw call は +4。
const goalHintEl = document.getElementById('goalHint');
const goalGrp = new THREE.Group();
const goalMat = new THREE.MeshBasicMaterial({ color: 0xffd76e });
const goalCone = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.52, 12), goalMat);
goalCone.rotation.x = Math.PI; // 下を 指す
goalCone.position.y = 1.62;
const goalBall = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), goalMat);
goalBall.position.y = 1.98;
const goalRing = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.74, 26),
  new THREE.MeshBasicMaterial({ color: COLORS.markRing, transparent: true, opacity: 0.5, depthWrite: false }));
goalRing.rotation.x = -Math.PI / 2;
goalRing.position.y = 0.06;
goalGrp.add(goalCone, goalBall, goalRing);
goalGrp.visible = false;
scene.add(goalGrp);

// I26 2周目: 小さい 光る 印 (輪 + 浮く 点)。主の 目標では 無い
// 「まだ できること」の 場所に 出す。明滅ではなく のどかな 呼吸と 上下。
function makeMiniMark(color, name) {
  const g = new THREE.Group();
  g.name = name;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.46, 22),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.5, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.06;
  const dot = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8),
    new THREE.MeshBasicMaterial({ color }));
  dot.position.y = 0.8;
  g.add(ring, dot);
  g.visible = false;
  scene.add(g);
  return { g, ring, dot, appearT: -9 };
}
const meatMark = makeMiniMark(0xef9fb0, 'meatMark'); // 肉は ピンク
const dishMark = makeMiniMark(0xf7f3ea, 'dishMark'); // 料理は 白い皿の 色

function pickGoal() {
  if (S.phase === 'title') return null;
  // 1) 店で 待っている 客 (いちばん いそがしい)
  if (shopBuilt) {
    const q = customers.filter(c => c.state !== 'leaving').length;
    if (q > 0) return { x: SHOP.x, z: SHOP.z, r: SHOP.r, kind: 'shop', label: '客が 待ってる ×' + q };
  }
  // 2) 柵の 出口に たまった 肉 (背中に 肉が 無い時だけ)
  const fenceDone = spots.some(s => s.id === 'fence1' && s.done);
  if (fenceDone && S.penOut > 0 && S.carry.meat === 0) {
    return { x: PEN.x, z: PEN.z, r: PEN.r, kind: 'pen', label: '肉が でてる ×' + S.penOut };
  }
  // 3) 加工場で できた 料理 (背中に 料理が 無い時だけ)
  if (kitchenBuilt && S.kitchenOut > 0 && S.carry.dish === 0) {
    return { x: KITCHEN.x, z: KITCHEN.z, r: KITCHEN.r, kind: 'kitchen', label: '料理が できた ×' + S.kitchenOut };
  }
  // 4) 次の 建てる 場所 (開いて いる 印のうち 一番近い 未完成の もの)
  let best = null, bestD = Infinity;
  for (const s of spots) {
    if (s.kind !== 'pad' || !s.open || s.done) continue;
    const d = Math.hypot(player.x - s.x, player.z - s.z);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (best) return { x: best.x, z: best.z, r: best.r, kind: 'pad', label: 'つぎは ' + (WHAT_LABEL[best.what] || best.what) };
  // I33 (詰まらないか): 建てる物が 無い 後半でも 「手が 見える」 ように する。
  // 背中に 積んだ 物を 届けに 行く 手 → 何も 積んで 無ければ 一番近い 切れる木。
  // 木は 生え直して 尽きない ので、いつでも 品物を 増やせる (詰まり感なく 続ける)。
  if (S.carry.meat > 0 && kitchenBuilt) {
    return { x: KITCHEN.x, z: KITCHEN.z, r: KITCHEN.r, kind: 'kitchen', label: '肉を 加工場へ' };
  }
  if (S.carry.dish > 0 && shopBuilt) {
    return { x: SHOP.x, z: SHOP.z, r: SHOP.r, kind: 'shop', label: '料理を 棚へ' };
  }
  if (S.carry.wood > 0) {
    return { x: DEPOT.x, z: DEPOT.z, r: DEPOT.r, kind: 'depot', label: '木材を 置き場へ' };
  }
  let bestT = null, bestTd = Infinity;
  for (const t of trees) {
    if (t.state !== 'ready') continue;
    const d = Math.hypot(player.x - t.x, player.z - t.z);
    if (d < bestTd) { bestTd = d; bestT = t; }
  }
  if (bestT) return { x: bestT.x, z: bestT.z, r: bestT.r + 0.8, kind: 'tree', y: 2.5, label: '木を 切る' };
  return null;
}

// I26 2周目: 小さい 印の 更新。現れる時だけ 小さな「ぽん」(0.25 秒)。
function updateMiniMark(m, show, x, z, phase) {
  if (!show) { m.g.visible = false; return; }
  if (!m.g.visible) { m.g.visible = true; m.appearT = animT; }
  m.g.position.set(x, 0, z);
  const bob = Math.sin(animT * 2.2 + phase) * 0.08; // のどかな 上下
  m.dot.position.y = 0.8 + bob;
  const pulse = 1 + Math.sin(animT * 1.6 + phase) * 0.06; // 輪が 呼吸する
  m.ring.scale.set(pulse, pulse, 1);
  const p = (animT - m.appearT) / 0.25;
  const s = p < 1 ? 0.5 + 0.5 * (1 - (1 - p) * (1 - p)) : 1; // 小さな ぽん
  m.g.scale.set(s, s, s);
}

let lastGoalLabel = '';
let goalPopStart = -9; // I26 2周目: 目標が 替わった 瞬間 (小さな「ぽん」)
function updateGoalHint() {
  const g = pickGoal();
  if (!g) {
    goalHintEl.classList.add('hidden');
    goalGrp.visible = false;
    meatMark.g.visible = false;
    dishMark.g.visible = false;
    return;
  }
  if (g.label !== lastGoalLabel) {
    lastGoalLabel = g.label;
    goalHintEl.textContent = g.label;
    goalPopStart = animT; // I26 2周目
  }
  goalHintEl.classList.remove('hidden');
  // 主人公が 目標の 上に いる時だけ 矢印を 隠す (下の 字は 残す)
  const near = Math.hypot(player.x - g.x, player.z - g.z) < g.r + 0.3;
  goalGrp.visible = !near;
  if (!near) {
    goalGrp.position.set(g.x, 0, g.z);
    const bob = Math.sin(animT * 2.4) * 0.12; // のどかな 上下 (明滅ではない)
    // I33: 目標が 木 の時は 矢印を 葉の 上へ (木に 埋もれない)
    const gy = g.y || 0;
    goalCone.position.y = 1.62 + gy + bob;
    goalBall.position.y = 1.98 + gy + bob;
    const pulse = 1 + Math.sin(animT * 1.8) * 0.07; // 輪が のんびり 呼吸する
    goalRing.scale.set(pulse, pulse, 1);
    // I26 2周目: 目標が 替わった 後 0.3 秒だけ 小さく 膨らんで 戻る
    const pp = (animT - goalPopStart) / 0.3;
    const gs = pp < 1 ? 1 + 0.22 * (1 - pp) * (1 - pp) : 1;
    goalGrp.scale.set(gs, gs, gs);
  } else {
    goalGrp.scale.set(1, 1, 1);
  }
  // I26 2周目: 主の 目標では 無い「まだ できること」の 小さい 印。
  // 肉 (柵の 出口) と 料理 (加工場)。立つ 所には 出さない (矢印と 同じ)。
  const fenceDone = spots.some(s => s.id === 'fence1' && s.done);
  const meatShow = fenceDone && S.penOut > 0 && g.kind !== 'pen' &&
    Math.hypot(player.x - PEN.x, player.z - PEN.z) >= PEN.r + 0.3;
  updateMiniMark(meatMark, meatShow, PEN.x, PEN.z, 1.3);
  const dishShow = kitchenBuilt && S.kitchenOut > 0 && S.carry.dish === 0 && g.kind !== 'kitchen' &&
    Math.hypot(player.x - KITCHEN.x, player.z - KITCHEN.z) >= KITCHEN.r + 0.3;
  updateMiniMark(dishMark, dishShow, KITCHEN.x, KITCHEN.z, 2.6);
}

// ================= window.__game =================
function getState() {
  const nearTrees = trees
    .filter(t => t.state === 'ready' || t.state === 'chop')
    .map(t => ({ t, d: Math.hypot(player.x - t.x, player.z - t.z) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 12)
    .map(({ t }) => ({ id: t.id, x: t.x, z: t.z, r: +t.r.toFixed(2), ready: t.state === 'ready', gold: !!t.golden }));

  const fenceDone = spots.some(s => s.id === 'fence1' && s.done);
  // depotSpot は 共有オブジェクトなので、 getState では コピーを 返す
  // (点検の 手が spots を 書き換えても 本体の depot が 壊れないように)
  const spotList = [{ ...depotSpot }];
  spotList.push({
    id: 'pen1', kind: 'pen', x: PEN.x, z: PEN.z, r: PEN.r,
    open: fenceDone, animals: S.animals, out: S.penOut,
  });
  const kitchenDone = spots.some(s => s.id === 'kitchen1' && s.done);
  const kitchenNear = Math.hypot(player.x - KITCHEN.x, player.z - KITCHEN.z) < KITCHEN.r;
  spotList.push({
    id: 'kitchen', kind: 'kitchen', x: KITCHEN.x, z: KITCHEN.z, r: KITCHEN.r,
    open: kitchenDone, in: S.kitchenIn, out: S.kitchenOut,
    worker: (kitchenDone && kitchenNear) || workerNear('cook', KITCHEN.x, KITCHEN.z, KITCHEN.r),
  });
  const shopDone = spots.some(s => s.id === 'shop1' && s.done);
  const shopNear = Math.hypot(player.x - SHOP.x, player.z - SHOP.z) < SHOP.r;
  spotList.push({
    id: 'shop', kind: 'shop', x: SHOP.x, z: SHOP.z, r: SHOP.r,
    open: shopDone, shelf: S.shelf,
    queue: customers.filter(c => c.state !== 'leaving').length,
    worker: (shopDone && shopNear) || workerNear('seller', SHOP.x, SHOP.z, SHOP.r),
  });
  for (const s of spots) {
    if (s.kind === 'pad') {
      spotList.push({
        id: s.id, kind: 'pad', x: s.x, z: s.z, r: s.r, open: !!s.open,
        what: s.what, group: s.group,
        needWood: s.needWood, haveWood: s.haveWood,
        needMoney: s.needMoney, haveMoney: s.haveMoney,
        done: !!s.done, count: s.count,
      });
    }
  }

  let moving = 0;
  if (player.moving) moving++;
  moving += flyers.length;
  moving += animals.length;
  moving += benchActors.length;
  moving += customers.length;
  moving += coins.length;
  for (const w of workers) if (w.moving) moving++;

  return {
    phase: S.phase,
    time: S.time,
    player: { x: player.x, z: player.z },
    carry: { wood: S.carry.wood, meat: S.carry.meat, dish: S.carry.dish },
    carryMax: CFG.carryMax,
    wood: S.wood,
    money: S.money,
    animals: S.animals,
    totals: { wood: S.totals.wood, meat: S.totals.meat, dish: S.totals.dish, sold: S.totals.sold, earned: S.totals.earned },
    workers: { lumber: S.workers.lumber, rancher: S.workers.rancher, cook: S.workers.cook, seller: S.workers.seller },
    trees: nearTrees,
    spots: spotList,
    customers: customers.slice(0, 40).map(c => ({ x: c.x, z: c.z, big: !!c.big })),
    moving,
  };
}

const debug = {
  advance(sec) {
    const n = Math.round(sec * 30);
    const t0 = S.time;
    for (let i = 0; i < n; i++) step(1 / 30);
    // time はちょうど sec 進むように丸めの誤差を直す (RULES)
    if (S.phase === 'play') S.time = t0 + sec;
  },
  bench(n) {
    const before = benchActors.length;
    while (benchActors.length < n) spawnBenchActor();
    if (benchActors.length !== before) rebuildBenchMesh();
  },
  treeStats() {
    const v = [0, 0, 0, 0];
    for (const t of trees) v[t.variant]++;
    return { total: trees.length, variants: v };
  },
  music() {
    return { on: soundOn, layers: musicLayers(), beat: musicBeat, loop: musicLoop };
  },
  // 試し用: 最初の n 個の expand pad を 「建った」 に する (見た目や 効果は 付けない)
  expandDone(n) {
    let c = 0;
    for (const s of spots) {
      if (s.kind === 'pad' && s.group === 'expand' && c < n) { s.done = true; c++; }
    }
  },
  // 進み具合の 表示 (I26): 今の 目標 { x, z, label } (無ければ null)
  goal() {
    const g = pickGoal();
    return g ? { x: g.x, z: g.z, label: g.label } : null;
  },
};

window.__game = { renderer, scene, camera, getState, debug };

// ================= 昼の光 (I10・I29): 接地の影と 太陽の つきまとい =================
// 物の 足元に やわらかい 暗い 付き影 (InstancedMesh 1 で draw call は +1 だけ)。
// 太陽の やわらかい 影 (PCFSoft) と 合わせて、物が 地面から 浮いて 見えないようにする。
// I29: 形 (太陽の 影の 向きへ 延びた だ円)・濃さ (種類ごとに 変える)・
// 広さ (立つ 木すべてに 付ける) を 見直した。
// I29 2周目: 形を 直した。中心 (足元) に 濃い 核と、太陽の 影の 向き (+u) へ
// 延びる やわらかい しっぽ の 1 枚の グラデーション。核が 足元に 座って
// しっぽが 太陽の 影と 同じ 方向を 指す (だ円より 「接地+影」の 形に 近い)。
// 中心を (58,64) に 寄せて 半径 58 なので、円の ふち (半径 64) は すべて
// アルファ 0 で 終わる (輪の 硬い 縁が 出ない)。
const blobTex = (() => {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  // 白の グラデーション (濃さは instanceColor が 持つので、種類ごとに 変えられる)
  // I29 3周目: 核の 暗い 部分を 広くした (2周目は 半径の 4% しか 濃く なく
  // 明るい 地面では ほぼ 見えず 「浮いて」見えた)。半径 32% まで 0.66 を 保ち、
  // しっぽ (0.58 → 0.12 → 0) は やや 長めで 太陽の 影と 繋げる。
  const grad = g.createRadialGradient(58, 64, 2, 58, 64, 58);
  grad.addColorStop(0, 'rgba(255,255,255,0.92)');   // 核 (足元)
  grad.addColorStop(0.32, 'rgba(255,255,255,0.66)'); // 核の ふちまで 暗い
  grad.addColorStop(0.58, 'rgba(255,255,255,0.34)');
  grad.addColorStop(0.8, 'rgba(255,255,255,0.12)');  // しっぽ
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
})();
// I10 2周目: 柵の 支柱・立て札・灯・旗・茂み・きのこ・木門 まで 付けるので
// 上限を 256 に。I29 2周目: 飛んでいる物 (木材・肉・料理・コイン) の 地面の影も
// 付けるので 320 に (1 個の InstancedMesh なので 描き込みは 変わらない)。
// I29 3周目: 動く物の 足元に 座る核を 1 個 足す ので 384 に。
// (1 個の InstancedMesh の まま なので 描き込みは 変わらない)
const CS_MAX = 384;
const blobGeo = new THREE.CircleGeometry(1, 20);
blobGeo.rotateX(-Math.PI / 2);
const contactIM = new THREE.InstancedMesh(blobGeo,
  new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }),
  CS_MAX);
contactIM.frustumCulled = false;
contactIM.count = 0;
contactIM.renderOrder = 1;
scene.add(contactIM);
// 影の 向き: 太陽は +x,+z の 方にあるので 影は -x,-z へ 落ちる。
// 付き影も 同じ 向きへ やや 延びた だ円に して、太陽の 影と 接地の 暗さが
// 同じ 方向を 指すようにする (丸い 印の ように 見えない)。
const SH_DIR_X = -0.832, SH_DIR_Z = -0.5557;
const SH_ANG = Math.atan2(-SH_DIR_Z, SH_DIR_X);
// I29 2周目: しっぽの 延びを 種類ごとに (建物は 長く・動く物は 丸く 近い)。
// I29 3周目: 建物の しっぽを 1.45 → 1.55 (接地と 太陽の 影をより遠く 繋げる)。
const ST_BUILD = 1.55, ST_TREE = 1.35, ST_MOVE = 1.22;
const _cm4 = new THREE.Matrix4();
const _cv3 = new THREE.Vector3();
const _cv3b = new THREE.Vector3();
const _cq = new THREE.Quaternion();
const _ce = new THREE.Euler();
function setBlob(i, x, z, r, tint, stretch) {
  const st = stretch || 1.3;
  _ce.set(0, SH_ANG, 0);
  _cq.setFromEuler(_ce);
  // I29 2周目: 核 (グラデーションの 中心) が 足元に 座るよう、だぬの 中心の
  // ずれを 0.26 → 0.12 に (核は テクスチャ内で しっぽの 側に 寄っている)。
  _cm4.compose(
    _cv3.set(x + SH_DIR_X * r * 0.12, 0.045, z + SH_DIR_Z * r * 0.12),
    _cq,
    _cv3b.set(r * st, 1, r * 0.98));
  contactIM.setMatrixAt(i, _cm4);
  contactIM.setColorAt(i, tint);
}
// 試し用の口 (shadowGroundState) が 読む 値。
let _dbgFlyBlobs = 0;
let _dbgSeatBlobs = 0;
let _dbgStumpBlobs = 0;
const _dbgPlayerBlob = { x: 0, z: 0 };
function updateContactShadows() {
  let n = 0;
  const put = (x, z, r, tint, stretch) => { if (n < CS_MAX) setBlob(n++, x, z, r, tint, stretch); };
  // 建物 (建った物だけ)。しっぽを 長め (ST_BUILD) で 太陽の 影と 接地が 繋がる。
  put(HOUSE.x, HOUSE.z, 2.5, TINT_BUILD, ST_BUILD);
  put(DEPOT.x, DEPOT.z, 1.8, TINT_BUILD, ST_BUILD);
  if (hutBuilt) put(HUT.x, HUT.z, 1.6, TINT_BUILD, ST_BUILD);
  if (meatStandBuilt) put(PEN.x, PEN.z, 0.85, TINT_BUILD, ST_BUILD);
  if (fenceBuilt) put(TROUGH.x, TROUGH.z, 0.72, TINT_BUILD, ST_BUILD); // えさだる (I13 2周目)
  if (kitchenBuilt) {
    put(KITCHEN_BUILD.x, KITCHEN_BUILD.z, 2.0, TINT_BUILD, ST_BUILD);
    put(KITCHEN_COUNTER.x, KITCHEN_COUNTER.z, 1.1, TINT_BUILD, ST_BUILD);
  }
  if (shopBuilt) {
    put(SHOP_BUILD.x, SHOP_BUILD.z, 2.1, TINT_BUILD, ST_BUILD);
    put(SHOP_COUNTER.x, SHOP_COUNTER.z, 1.1, TINT_BUILD, ST_BUILD);
  }
  if (pen2Built) put(HUT2.x, HUT2.z, 1.6, TINT_BUILD, ST_BUILD);
  if (fence3Built) put(HUT3.x, HUT3.z, 1.6, TINT_BUILD, ST_BUILD);
  if (hearthBuilt) put(HEARTH_BUILD.x, HEARTH_BUILD.z, 1.5, TINT_BUILD, ST_BUILD);
  if (hearthBuilt) put(HEARTH_FIRE.x, HEARTH_FIRE.z, 0.5, TINT_BUILD, ST_BUILD); // 焚き火の 足元
  if (shop2Built) put(SHOP2_BUILD.x, SHOP2_BUILD.z, 1.7, TINT_BUILD, ST_BUILD);
  if (kitchen2Built) put(KITCHEN2_BUILD.x, KITCHEN2_BUILD.z, 1.8, TINT_BUILD, ST_BUILD);
  if (millBuilt) put(MILL_BUILD.x, MILL_BUILD.z, 1.5, TINT_BUILD, ST_BUILD);
  if (dish2Built) put(DISH2_BUILD.x, DISH2_BUILD.z, 0.9, TINT_BUILD, ST_BUILD);
  if (shop3Built) put(SHOP3_BUILD.x, SHOP3_BUILD.z, 2.1, TINT_BUILD, ST_BUILD); // 大きな店
  if (pen2Built) put(STAND2.x, STAND2.z, 0.85, TINT_BUILD, ST_BUILD); // 2 つ目の 台
  if (pen2Trough) put(23.9, 14.5, 0.7, TINT_BUILD, ST_BUILD);         // えさだる
  if (fence3Built) put(STAND3.x, STAND3.z, 0.85, TINT_BUILD, ST_BUILD); // 3 つ目の 台
  if (fence3Trough) put(-6.1, 24.6, 0.7, TINT_BUILD, ST_BUILD);         // 3 つ目の えさだる
  put(WINDMILL.x, WINDMILL.z, 1.05, TINT_BUILD, ST_BUILD); // 風車は はじめから ある
  // 柵の 支柱 (細いので 小さい 付き影。太陽の 影と 合わせて 接地を 見せる)
  for (const fp of fencePostSpots) put(fp[0], fp[1], 0.2, TINT_TREE);
  // 建てる場所の 立て札 (見える間だけ。建ったら 隠れるので 付けない)
  for (const s of spots) {
    if (s.kind === 'pad' && s.sign && s.sign.visible) {
      put(s.x + s.r * 0.7, s.z - s.r * 0.55, 0.3, TINT_MOVE);
    }
  }
  // 村の 装飾 (灯・旗・茂み・きのこ・木門)
  for (const p of muraPropSpots) put(p.x, p.z, p.r, p.tint);
  if (groveArch) {
    const ry = groveArch.rotation.y;
    const ca = Math.cos(ry) * 0.8, sa = Math.sin(ry) * 0.8;
    put(groveArch.position.x + ca, groveArch.position.z - sa, 0.28, TINT_TREE);
    put(groveArch.position.x - ca, groveArch.position.z + sa, 0.28, TINT_TREE);
  }
  // 立つ 木と 切り株 (芽は 小さい 付き影だけ)。切り株も I29 3周目から
  // 小さい 付き影を 付けて 地面に 座る (低いので 太陽の 影だけだと 弱い)。
  let stumpN = 0;
  for (const t of trees) {
    if (t.state === 'ready' || t.state === 'chop') put(t.x, t.z, 0.6, TINT_TREE, ST_TREE);
    else if (t.state === 'stump') { put(t.x, t.z, 0.42, TINT_TREE, ST_TREE); stumpN++; }
    else if (t.state === 'sap') put(t.x, t.z, 0.3, TINT_TREE, ST_TREE);
  }
  _dbgStumpBlobs = stumpN;
  // 動く物 (主人公・動物・客・雇った人)。しっぽは 短め (ST_MOVE) で
  // 「動く物の 接地」は 足元の 核が 主役になる。
  // I29 3周目: 動く物の 真下に うすい 座る核を 1 個 重ねる (TINT_SEAT)。
  // だ円より 「その 場に 座って」いる 感じを 出す (浮いて 見えない)。
  let seatN = 0;
  const seat = (x, z, r) => { put(x, z, r * 0.52, TINT_SEAT, 1.0); seatN++; };
  put(player.x, player.z, 0.62, TINT_MOVE, ST_MOVE);
  seat(player.x, player.z, 0.62);
  _dbgPlayerBlob.x = player.x; _dbgPlayerBlob.z = player.z;
  for (const a of animals) { put(a.x, a.z, 0.5, TINT_MOVE, ST_MOVE); seat(a.x, a.z, 0.5); }
  for (const c of customers) { put(c.x, c.z, 0.45, TINT_MOVE, ST_MOVE); seat(c.x, c.z, 0.45); }
  for (const w of workers) { put(w.x, w.z, 0.5, TINT_MOVE, ST_MOVE); seat(w.x, w.z, 0.5); }
  _dbgSeatBlobs = seatN;
  // I29 2周目: 飛んでいる物 (木材・肉・料理・コイン) の 地面の影。
  // 弧の 頂上ほど 很小く 薄く (高さが あるほど 地面から 離れる 見せ方)。
  // これで 飛んでいる 間も 物が 「地面と 繋がって」見える。
  let flyN = 0;
  for (const f of flyers) {
    const k = Math.min(1, f.t / f.dur);
    const h = Math.sin(k * Math.PI) * 2.2;
    const px = f.from.x + (f.to.x - f.from.x) * k;
    const pz = f.from.z + (f.to.z - f.from.z) * k;
    const s = 0.3 * (1 - Math.min(0.55, h / 4));
    put(px, pz, s, TINT_MOVE, 1.1);
    flyN++;
  }
  _dbgFlyBlobs = flyN;
  contactIM.count = n;
  contactIM.instanceMatrix.needsUpdate = true;
  if (contactIM.instanceColor) contactIM.instanceColor.needsUpdate = true;
}

// 試し用の口: 昼の光 (I10) の 状態。debug は 6 キー 規約の まま (named export)。
export function lightVisualState() {
  return {
    hemiIntensity: hemi.intensity,
    hemiSky: hemi.color ? hemi.color.getHex() : null,
    hemiGround: hemi.groundColor ? hemi.groundColor.getHex() : null,
    sunIntensity: sun.intensity,
    sunColor: sun.color ? sun.color.getHex() : null,
    fillIntensity: fill.intensity,
    fillColor: fill.color ? fill.color.getHex() : null,
    sky: skyMesh
      ? { exists: true, fog: skyMesh.material.fog, backSide: skyMesh.material.side === THREE.BackSide, renderOrder: skyMesh.renderOrder }
      : { exists: false },
    dapple: dappleMesh
      ? { exists: true, y: dappleMesh.position.y, renderOrder: dappleMesh.renderOrder, transparent: dappleMesh.material.transparent, depthWrite: dappleMesh.material.depthWrite }
      : { exists: false },
    contact: { max: CS_MAX, count: contactIM.count, posts: fencePostSpots.length, props: muraPropSpots.length },
  };
}

// 試し用の口: 影と 接地 (I29) の 状態。debug は 6 キー 規約の まま (named export)。
export function shadowGroundState() {
  return {
    sunBias: sun.shadow.bias,
    sunNormalBias: sun.shadow.normalBias || 0,
    sunIntensity: sun.intensity,
    hemiIntensity: hemi.intensity,
    blobMax: CS_MAX,
    blobCount: contactIM.count,
    flyerBlobs: _dbgFlyBlobs,
    seatBlobs: _dbgSeatBlobs,
    stumpBlobs: _dbgStumpBlobs,
    playerBlob: { x: _dbgPlayerBlob.x, z: _dbgPlayerBlob.z },
  };
}

// 太陽の 影の 範囲が 主人公の 周りへ つきまとう (世界の 端でも 影が 切れない)。
// 光の 向きは 変わらない (位置と 目標が 一緒に 動くので 影の 投影は そのまま)。
function updateSun() {
  const sx = Math.round(player.x * 4) / 4;
  const sz = Math.round(player.z * 4) / 4;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx + 18, 30, sz + 12);
}

// ================= main loop =================
const clock = new THREE.Clock();
function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), 0.05);
  step(dt);
  updateHud();
  renderer.render(scene, camera);
}
// ================= 続きから (開き直した時) =================
saveLoaded = loadGame();
if (saveLoaded) {
  startHintEl.textContent = 'Enter か クリックで つづきから';
  continueBtn.classList.remove('hidden');
  newGameBtn.classList.remove('hidden');
}

// 実時間で 5 秒ごとに保存 (遊んでいる間だけ。閉じていた間の分は time に足らない)
setInterval(() => {
  if (S.phase === 'play' || S.phase === 'paused') saveGame();
}, 5000);
// タブを閉じる時にも 一度保存
window.addEventListener('pagehide', () => {
  if (S.phase === 'play' || S.phase === 'paused') saveGame();
});
// 裏の タブや 画面に 変わった時にも 保存 (閉じる前に 確実に 残す)。
// document.addEventListener が 無い環境 (node の 試し など) では 呼ばない。
if (typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && (S.phase === 'play' || S.phase === 'paused')) saveGame();
  });
}

setPhase('title');
animate();