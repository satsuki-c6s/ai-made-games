import * as THREE from 'three';

// ============================================================
// こもれび村のごちそう牧場
// 草・光・影 / 歩くトト / 木を切って運ぶ / 木材置き場 / 柵 / 小屋と動物と肉 / 加工場 / 店と客とお金
// 全部の計算は step(dt)。点検の口は window.__game。
// ============================================================

// ---------- 設定 (数) ----------
const CFG = {
  walkSpeed: 4.6,        // m/s
  moveAccel: 12,         // 歩く加速 (なめらかにはじまる 1/秒)
  moveDecel: 15,         // 歩く止まり (なめらかにしずまる 1/秒)
  carryMax: 10,
  chopTime: 1.0,         // 1 木切る秒数 (すこしさく。通り抜ける手でも 1 本成立するように)
  treeYield: 5,          // 1 木からの木材 (回 44: 4→5。最初に売れるまで 2〜4 分の目標へ。金色の 2 倍 (10) が 背中の上限 10 に おさまる ため)
  treeRegrow: 25,        // 切り株から生え直し (秒)
  sproutTime: 3,
  unloadRate: 12,        // 置き場への降ろし (本/秒)
  feedRate: 8,           // 建てる場所への供給 (本/秒) (回 44: 6→8。最初に売れるまで 2〜4 分の目標へ)
  fenceNeedWood: 6,       // 柵の木材 (回 44: 8→6。最初に売れるまで 2〜4 分の目標へ)
  hutNeedWood: 10,
  animalsPerHut: 3,      // 小屋が建つと柵の中に来る動物の数
  meatPerAnimal: 26,     // 動物 1 匹あたり、出口に肉が出る秒数 (回 44: 20→26。広い 入金をおさえて 広げの 値段と釣り合わせる)
  meatCap: 6,            // 出口にたまれる肉の上限 (2/3 番目の柵の広げごとに +3)
  meatPickupRate: 3,     // 出口での肉の積み方 (こま/秒)
  cookTime: 2.5,         // 肉 1 つを料理にする秒数 (だれかいる間だけ進む)
  meatDepositRate: 3,    // 加工場への肉の置き方 (こま/秒)
  dishPickupRate: 3,     // 加工場での料理の積み方 (こま/秒)
  kitchenInCap: 8,       // 加工場に置ける肉の上限
  kitchenOutCap: 8,      // 加工場に置ける料理の上限
  shelfCap: 8,           // 店の棚に置ける料理の上限
  shelfDepositRate: 3,   // 棚への料理の置き方 (こま/秒)
  sellTime: 1.2,         // 客に 1 つ売る秒数 (だれかいる間だけ進む)
  dishPriceMin: 10,      // 料理の値段の下限 (回 40: 8→10。売るほど雇えるお金がたまる)
  dishPriceMax: 14,      // 料理の値段の上限 (回 40: 12→14)
  customerSpawnEvery: 3.8, // 客が 1 人来てからの次の人まで (秒) (回 40: 4.5→3.8。店ににぎわいがでる)
  queueMax: 5,           // 列に並べる客の上限
  customerMax: 40,       // 画面の客の上限 (getState もここまで)
  depotR: 2.0,
  padR: 1.7,
  treeHitR: 0.5,
  reachR: 1.15,          // 木に近づくと切る距離
  // 雇った人
  workerMax: 3,          // 同じ仕事に雇える人数の上限
  hirePrices: [50, 60, 120], // 1 人目・2 人目・3 人目の値段 (回 44: 30→50。最初の雇い 4〜7 分の目標。売る手が速くなって 雇いが 240 秒より 早くなる のを おさえる)
  workerSpeed: 3.6,      // 雇った人の歩く速さ
  workerCarryMax: 10,    // 雇った人の背中の上限
  workerChopTime: 1.3,   // 雇った人が 1 木切る秒数
  workerUnloadRate: 6,   // 雇った人の置き場での降ろし (本/秒)
  // 広げる物 (expand)
  expandMoneyRate: 15,   // 広げる場所への お金の供給 (こま/秒)
  cookTime2: 1.4,        // 大きなかまどが建つと 料理にする秒数
  shelfCap2: 12,         // 店の 2 つ目の棚が建つと 棚の上限
  customerEvery2: 3.2,   // 2 つ目の棚が建つと 客が来てからの間隔
  regrow2: 20,           // 水車が建つと 木的生え直し (秒)
  millCookFactor: 0.75,  // 水車が建つと 料理にする秒数を掛ける (加工がさらに速くなる)
  priceBonus2: 2,        // 新しい料理が建つと 値段が上がる
  pricePerExpand: 1,     // 広げる物 1 つ建つごとに 料理の値段が上がる (広げるほど値段が上がる)
  flowerEvery2: 0.72,    // 花畑の道が建つと 客が来てからの間隔を掛ける (客が増える)
  flowerQueueBonus: 2,   // 花畑の道が建つと 列の上限が増える
  carryBonus: 5,         // 大きな背なかご (拡張) で増える数
  bootsSpeed: 5.6,       // 速いブーツ (拡張) の歩く速さ
  axeChopMul: 0.68,      // 鋭いおの (拡張) の切る秒数の掛け算 (だいたい 3 割速くなる)
  // 気持ちよさ (I24)
  chopComboWindow: 6,    // 前の木を切ってからこの秒数内ならコンボが続く
  chopComboStep: 0.04,   // コンボ 1 段ごとの切る速度アップ
  chopComboMax: 5,       // コンボの上限 (5 段で 20% 速くなる)
  goldenChance: 0.05,    // 木が生えるとき 金色になる chance
  goldenYield: 10,       // 金色の木からの木材 (2 倍・背中の上限 いっぱい)
  bigCustChance: 0.15,   // 客が大口 (まとめ買い) になる chance
  bigCustWantMin: 2,     // 大口の客が 1 回に買うおさらの下限
  bigCustWantMax: 3,     // 大口の客が 1 回に買うおさらの上限
};

// ---------- DOM ----------
const canvas = document.getElementById('game');
const hudEl = document.getElementById('hud');
const titleEl = document.getElementById('title');
const pausedEl = document.getElementById('paused');
const moneyEl = document.getElementById('hud-money');
const woodEl = document.getElementById('hud-wood');
const carryEl = document.getElementById('hud-carry');
const titleStartEl = document.getElementById('title-start');
const titleFreshEl = document.getElementById('title-fresh');
const padLabelsEl = document.getElementById('padlabels');
const soundEl = document.getElementById('hud-sound');
const pauseResumeEl = document.getElementById('pause-resume');
const pauseSoundEl = document.getElementById('pause-sound');
const pauseToTitleEl = document.getElementById('pause-to-title');

// ---------- 音 (WebAudio で作る。外部の音源は使わない) ----------
// 切る・木が倒れる・積む・降ろす・建つ「ぽん」・品物が出る・売れる (コイン)・雇う。
// 同時に鳴らす数に上限 (MAX_VOICES) と、kind ごとの間隔 (COOLDOWN) を設けて、
// 早送り (debug.advance) のときも鳴りすぎない。M で消せる (toggleMute)。
// musicBus() は 音楽 (MUSIC) 用の bus (効果音より小さい)。master を通るので
// M で 効果音といっしょに 消える。
// AudioContext が無い環境 (node の試しなど) では何もしない (ゲームは壊れない)。
const SFX = (() => {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let noiseBuf = null;
  let muted = false;
  const ends = [];      // 鳴っている声の終わり時間 (ctx.currentTime)
  const lastAt = {};    // kind ごとに最後に鳴らした実時間 (秒)
  const MAX_VOICES = 8; // 同時に鳴らす数の上限
  const COOLDOWN = { chop: 0.12, fall: 0.3, load: 0.14, unload: 0.16, build: 0.35, pop: 0.12, coin: 0.16, hire: 0.5, sizzle: 0.75 };

  function init() {
    if (ctx) return;
    const AC = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
    if (!AC) return;
    try {
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(ctx.destination);
      // 白雑音 (おのが当たる土の部分・木の倒れる土の部分)
      const len = Math.floor(ctx.sampleRate * 0.5);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; master = null; }
  }
  function resume() {
    if (ctx && ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
  }
  function toggleMute() {
    muted = !muted;
    if (master) master.gain.value = muted ? 0 : 0.5;
    return muted;
  }
  // 鳴らしてよいか (声の上限・kind ごとの間隔)。よければ true を返して、声を 1 こ追加する
  function gate(kind, dur) {
    if (!ctx || muted) return false;
    const now = performance.now() / 1000;
    const cd = COOLDOWN[kind] || 0.15;
    if (lastAt[kind] !== undefined && now - lastAt[kind] < cd) return false;
    const t = ctx.currentTime;
    for (let i = ends.length - 1; i >= 0; i--) if (ends[i] <= t) ends.splice(i, 1);
    if (ends.length >= MAX_VOICES) return false;
    lastAt[kind] = now;
    ends.push(t + dur);
    return true;
  }
  // 1 本の音 ( oscillator )
  function blip(t0, type, f0, f1, dur, vol) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + Math.min(0.02, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  // 1 本の雑音 (filter でととのえる)
  function noise(t0, dur, vol, freq, f1, type, q) {
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type || 'lowpass';
    f.frequency.setValueAtTime(freq, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    f.Q.value = q || 1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.03);
  }
  // kind ごとに 1 度だけ gate を通して、鳴らす (dur は声の長さ)
  function play(kind, dur, build) {
    if (!gate(kind, dur)) return;
    try { build(ctx.currentTime + 0.01); } catch (e) {}
  }

  // 音楽用の bus (効果音の master より小さい 0.14)。master に繋がるので
  // M (toggleMute) で 音楽も 消える。AudioContext が無い時は null。
  function musicBus() {
    init();
    if (!ctx || !master) return null;
    if (!musicGain) {
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.14;
      musicGain.connect(master);
    }
    return musicGain;
  }

  return {
    init, resume, toggleMute,
    isMuted() { return muted; },
    musicBus,
    context() { return ctx; },
    // おのが当たる (木のきり)
    chop() { play('chop', 0.12, (t) => {
      noise(t, 0.09, 0.4, 1300, 320);
      blip(t, 'triangle', 150, 80, 0.09, 0.3);
    }); },
    // 木が倒れる (きしんで、地面にどしん)
    fall() { play('fall', 0.55, (t) => {
      noise(t, 0.42, 0.16, 520, 130);
      blip(t, 'sawtooth', 170, 55, 0.42, 0.14);
      blip(t + 0.4, 'sine', 95, 45, 0.13, 0.4);
    }); },
    // 積む (背上げ。小さいのが 2 回 のぼる)
    load() { play('load', 0.2, (t) => {
      blip(t, 'sine', 520, 700, 0.07, 0.2);
      blip(t + 0.08, 'sine', 660, 880, 0.09, 0.2);
    }); },
    // 降ろす (置く。やわらかい 2 とん。level が大きい (まとめて降ろす) と
    // 大きくなって、低い とん が 1 こ足る。最初の とんの形 (triangle 300) はそのまま)
    unload(level = 0) { play('unload', 0.14 + level * 0.1, (t) => {
      const v = 1 + level * 0.8;
      noise(t, 0.06 + level * 0.04, 0.24 * v, 620, 260, 'bandpass', 2);
      blip(t, 'triangle', 300, 210, 0.08, 0.22 * v);
      if (level > 0.4) blip(t, 'sine', 130, 84, 0.13, 0.2 * level);
    }); },
    // 建つ「ぽん」 (下から弾む音。ART の ぽん とあわせる)
    build() { play('build', 0.35, (t) => {
      blip(t, 'sine', 140, 520, 0.13, 0.45);
      blip(t, 'sine', 280, 1040, 0.13, 0.12);
      blip(t + 0.12, 'sine', 520, 330, 0.16, 0.18);
    }); },
    // 品物が出る (肉・料理の「ぽん」)
    pop() { play('pop', 0.12, (t) => {
      blip(t, 'sine', 620, 900, 0.08, 0.26);
    }); },
    // 煮え立つ (加工場で料理になっている間だけの、とても小さい「ジャー」。雑音だけ)
    sizzle() { play('sizzle', 0.22, (t) => {
      noise(t, 0.2, 0.05, 2600, 1400, 'bandpass', 1.4);
    }); },
    // 売れる (コイン。高い 2 とん)
    coin() { play('coin', 0.26, (t) => {
      blip(t, 'triangle', 988, 988, 0.06, 0.22);
      blip(t + 0.06, 'triangle', 1319, 1319, 0.17, 0.22);
    }); },
    // 雇う (3 とん のぼる)
    hire() { play('hire', 0.45, (t) => {
      blip(t, 'triangle', 392, 392, 0.09, 0.22);
      blip(t + 0.1, 'triangle', 523, 523, 0.09, 0.22);
      blip(t + 0.2, 'triangle', 659, 659, 0.2, 0.26);
    }); },
  };
})();
function updateSoundChip() {
  if (!soundEl) return;
  // おと消しの時だけ小さく出す (HUD の端)。ON の表示はしない
  if (SFX.isMuted()) soundEl.classList.remove('hidden');
  else soundEl.classList.add('hidden');
}

// ---------- 音楽 (WebAudio の短いのどかな曲。村が広がると楽器が増える) ----------
// およそ 10 秒 (32 步)  loop の 曲。C の五音音階のまわりの、おだやかな melody。
// 楽器は 村の広がり (core の建物 + 広げる物 が建った数) で 増える:
//   level 0: melody (やわらかい sine)
//   level 1: + 低音 (低い sine が 小節ごとに 1 こ)
//   level 2: +  アルペジオの弾む音 (短い triangle)
//   level 3: +  しゃかしゃか (とても小さい 高い雑音)
//   level 5: +  はかり (melody の 5度上 の かすかな音)
// 効果音より小さい (musicBus 0.14 → master 0.5)。M で 消せる (master が 0 になり、
// 鳴らすのも 止める。もどすと ところは 合わせ直す)。
// 鳴らす時間 は AudioContext の 実時間なので、早送り (debug.advance) の間は
// ほぼ 鳴らない (実時間が 進まないため)。AudioContext の無い環境では何もしない。
const MUSIC = (() => {
  const STEP = 0.32;   // 1 步 (8分音符) の秒数 (おそよ 96 bpm)
  const LOOP = 32;     // 1 loop の步数 (おそよ 10.2 秒)
  // melody (C の五音音階。0 は 休み)
  const MELODY = [
    330, 0, 392, 0, 440, 0, 392, 0,  // E4 . G4 . A4 . G4 .
    523, 0, 440, 0, 392, 0, 330, 0,  // C5 . A4 . G4 . E4 .
    294, 0, 330, 0, 392, 0, 440, 0,  // D4 . E4 . G4 . A4 .
    392, 0, 330, 0, 294, 0, 262, 0,  // G4 . E4 . D4 . C4 .
  ];
  // 小節 (4 步) ごとの 3 和音 (C G Am F の 2 周) と 低音の根
  const CHORDS = [
    [262, 330, 392], // C
    [196, 247, 294], // G
    [220, 262, 330], // Am
    [175, 220, 262], // F
  ];
  const BASS = [131, 98, 110, 87]; // C3 G2 A2 F2
  let ctx = null, bus = null, noiseBuf = null;
  let nextT = 0, stepIdx = 0, attached = false;

  function attach() {
    if (attached) return;
    attached = true;
    bus = SFX.musicBus();
    if (!bus) return;
    ctx = SFX.context();
    if (!ctx) { bus = null; return; }
    // しゃかしゃか用の 小さい白雑音
    try {
      const len = Math.floor(ctx.sampleRate * 0.2);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { noiseBuf = null; }
  }
  // 1 本の音 (やわらかい attack と しずむ release)
  function tone(t, type, f, dur, vol, attack) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(bus);
    o.start(t); o.stop(t + dur + 0.03);
  }
  // しゃかしゃか (高い方の 雑音)
  function shaker(t) {
    if (!noiseBuf) return;
    const s = ctx.createBufferSource();
    s.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.12, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    s.connect(f); f.connect(g); g.connect(bus);
    s.start(t); s.stop(t + 0.09);
  }
  // 1 步 ぶん 鳴らす instrument を 並べる
  function scheduleStep(i, t, level) {
    const bar = Math.floor(i / 4) % 4;
    const m = MELODY[i % LOOP];
    if (m) {
      tone(t, 'sine', m, 0.34, 0.5, 0.045);
      if (level >= 5) tone(t, 'sine', m * 1.5, 0.3, 0.16, 0.06); // はかり (5度上)
    }
    if (level >= 1 && i % 4 === 0) tone(t, 'sine', BASS[bar], 0.9, 0.4, 0.05);
    if (level >= 2 && i % 2 === 1) {
      const ch = CHORDS[bar];
      tone(t, 'triangle', ch[(i >> 1) % 3], 0.16, 0.18, 0.012);
    }
    if (level >= 3 && i % 2 === 1) shaker(t);
  }
  // 毎コマ (step の中) から呼ぶ。level = 村の広がり (建った数)
  function update(level) {
    if (!bus) {
      attach();
      if (!bus) return;
    }
    if (SFX.isMuted()) { nextT = 0; return; } // 消している間は鳴らさない (もどすと ところは 合わせ直す)
    const now = ctx.currentTime;
    if (nextT === 0 || nextT < now) nextT = now + 0.08; // はじめ・止まった後の ところ合わせ
    const ahead = now + 0.3;
    let guard = 0;
    while (nextT < ahead && guard++ < 16) {
      try { scheduleStep(stepIdx, nextT, level); } catch (e) {}
      stepIdx++;
      nextT += STEP;
    }
  }
  return { update };
})();

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xa8dcff);
scene.fog = new THREE.Fog(0xa8dcff, 55, 110);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(0, 13, 15);
camera.lookAt(0, 1, 0);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- 光 (昼: 太陽の平行光 + 半球光) ----------
// 半球光をやや弱め・太陽をやや強めて、影の付いた物との差をはっきりさせる。
// (明るさの平均 80〜190・白飛び 20% 未満の範囲に収まる調整)
const hemi = new THREE.HemisphereLight(0xbfe3ff, 0x7fae56, 0.85);
scene.add(hemi);

const sun = new THREE.DirectionalLight(0xfff2d8, 1.85);
sun.position.set(18, 32, 14);
sun.castShadow = true;
// 影が地面に落ちる向き (太陽の水平向きの反対)。接地の影をこの方向へずらして
// 太陽の影と並ぶようにする (I29)。毎フレーム変わらない定数なのでちらつかない。
const SHADOW_DIR = (() => {
  const l = Math.hypot(sun.position.x, sun.position.z);
  return { x: -sun.position.x / l, z: -sun.position.z / l };
})();
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.left = -45;
sun.shadow.camera.right = 45;
sun.shadow.camera.top = 45;
sun.shadow.camera.bottom = -45;
sun.shadow.camera.near = 5;
sun.shadow.camera.far = 100;
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.02;
scene.add(sun);
scene.add(sun.target);

// 太陽の反対側からの ぬるまったんかいヒカリ (影は つけない)。I10 2周目:
// 影の側を 青っぽく ぺったんくに せず、色に 深さを 付ける (色の組み)。
// 強さは 低く (平均 80〜190・白飛び 20% 未満の 範囲を こわさない)。
const fill = new THREE.DirectionalLight(0xffd9b0, 0.38);
fill.position.set(-16, 11, -13);
scene.add(fill);

// ---------- 接地の影 (物が浮いて見えないようにする暗い円) ----------
// 太陽の影と別に、物の足元に薄い暗い円を 1 つの InstancedMesh で置く。
// 毎フレーム updateContactShadows() で並べ直す (見た目だけ。state には影響しない)。
function contactShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = typeof g.createRadialGradient === 'function'
    ? g.createRadialGradient(128, 128, 14, 128, 128, 124)
    : null;
  if (grad && typeof grad.addColorStop === 'function') {
    // 中心 (接地点) を狭く暗く・ふちはやわらかく広げる (I29: 形・濃さ・広さ)
    grad.addColorStop(0, 'rgba(23, 37, 13, 0.52)');
    grad.addColorStop(0.38, 'rgba(23, 37, 13, 0.36)');
    grad.addColorStop(0.72, 'rgba(23, 37, 13, 0.15)');
    grad.addColorStop(1, 'rgba(23, 37, 13, 0)');
    g.fillStyle = grad;
  } else {
    g.fillStyle = 'rgba(23, 37, 13, 0.30)'; // 試しの環境 (gradient が無い時)
  }
  g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 木 60 + 動物 12 + 客 40 + 雇った人 12 + 主人公 1 + 建物 6 + 柵の支柱 59 +
// かまど・2つ目の棚 2 + 小動物 (bench 用) 200 + 余白 (I10 2周目で 柵の影を 足した)
const CS_MAX = 430;
const contactInst = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1),
  new THREE.MeshBasicMaterial({ map: contactShadowTexture(), transparent: true, depthWrite: false }),
  CS_MAX);
contactInst.renderOrder = 1;
contactInst.frustumCulled = false;
contactInst.count = 0;
scene.add(contactInst);
const csDummy = new THREE.Object3D();
let csCount = 0;
// opt: off = 影の向きへのずらし (r の比) / sx, sz = 足元の楕円 (建物の平面)
function csAdd(x, z, r, opt) {
  if (csCount >= CS_MAX) return;
  const off = opt && opt.off !== undefined ? opt.off : 0.25;
  const sx = opt && opt.sx ? opt.sx : 1;
  const sz = opt && opt.sz ? opt.sz : 1;
  csDummy.position.set(x + SHADOW_DIR.x * off * r, 0.035, z + SHADOW_DIR.z * off * r);
  csDummy.rotation.set(-Math.PI / 2, 0, 0);
  csDummy.scale.set(r * 2 * sx, r * 2 * sz, 1);
  csDummy.updateMatrix();
  contactInst.setMatrixAt(csCount, csDummy.matrix);
  csCount++;
}

// ---------- かたちづくりの道具 ----------
function grassTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#7cbb57';
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 3 + Math.random() * 14;
    const shade = Math.random();
    g.fillStyle = shade < 0.5
      ? `rgba(104, 168, 74, ${0.10 + Math.random() * 0.12})`
      : `rgba(150, 205, 110, ${0.08 + Math.random() * 0.10})`;
    g.beginPath();
    g.ellipse(x, y, r, r * (0.5 + Math.random() * 0.8), Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // 短い草の葉 (上を向いた細かい線。3 色の濃淡)
  for (let i = 0; i < 1500; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 0.9;
    const len = 3 + Math.random() * 5;
    const v = Math.random();
    g.strokeStyle = v < 0.4 ? 'rgba(88, 148, 62, 0.25)'
      : v < 0.8 ? 'rgba(150, 200, 105, 0.22)'
      : 'rgba(196, 224, 130, 0.18)';
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  // ちいさな花の点 (白と黄色。まばらに)
  for (let i = 0; i < 36; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(255, 250, 220, 0.5)' : 'rgba(255, 214, 120, 0.4)';
    g.beginPath();
    g.arc(Math.random() * 512, Math.random() * 512, 1 + Math.random() * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function dirtTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a06a';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 400; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5
      ? `rgba(160, 120, 74, ${0.1 + Math.random() * 0.15})`
      : `rgba(220, 190, 140, ${0.08 + Math.random() * 0.12})`;
    g.beginPath();
    g.ellipse(x, y, 2 + Math.random() * 9, 2 + Math.random() * 6, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // 小石 (灰色がかった丸と明るいハイライト) と 暗い点
  for (let i = 0; i < 70; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    const r = 1.2 + Math.random() * 2.6;
    g.fillStyle = `rgba(140, 116, 92, ${0.25 + Math.random() * 0.2})`;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(235, 220, 195, 0.35)';
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.35, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 90; i++) {
    g.fillStyle = `rgba(120, 88, 56, ${0.12 + Math.random() * 0.12})`;
    g.beginPath();
    g.arc(Math.random() * 256, Math.random() * 256, 0.8 + Math.random() * 1.4, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ---------- 模様 (canvas でつくる。のっぺりした面を減らす) ----------
// どれも下地は明るい方 (白とばさない)。色の物は material の color で染めるので、
// 模様は淡い濃淡だけにして色違いを生かす。
function woodTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#e7d6b8';
  g.fillRect(0, 0, 256, 256);
  // 縦の木目 (うねった線。濃い方と薄い方を混ぜる)
  for (let i = 0; i < 24; i++) {
    const x = Math.random() * 256;
    const dark = Math.random() < 0.7;
    g.strokeStyle = dark
      ? `rgba(122, 84, 46, ${0.10 + Math.random() * 0.14})`
      : `rgba(255, 240, 214, ${0.10 + Math.random() * 0.10})`;
    g.lineWidth = 1 + Math.random() * 2.4;
    g.beginPath();
    g.moveTo(x, -8);
    let cx = x;
    for (let y = 0; y <= 264; y += 32) {
      const nx = x + Math.sin(y * 0.05 + i) * 5 + (Math.random() - 0.5) * 6;
      g.quadraticCurveTo(cx, y - 16, nx, y);
      cx = nx;
    }
    g.stroke();
  }
  // ふし (輪の丸。まばらに 3 こ)
  for (let i = 0; i < 3; i++) {
    const x = 24 + Math.random() * 208, y = 24 + Math.random() * 208;
    for (let r = 7; r >= 2; r -= 2.5) {
      g.strokeStyle = `rgba(110, 74, 40, ${0.12 + Math.random() * 0.1})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.ellipse(x, y, r, r * 1.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 木材の切り口 (年輪)。背中の木材の両端にはって、
// 遠くから見ても「木材」と一瞬で分かるようにする (模様は淡い方だけ)。
function logEndTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#eed9ae';
  g.fillRect(0, 0, 128, 128);
  // 年輪 (中心から外へ。まばらな太さ。種は 決まっていて 同じ 切り口になる)
  let rs = 20261218;
  const rnd = () => { rs = (rs * 1103515245 + 12345) & 0x7fffffff; return rs / 0x7fffffff; };
  for (let r = 58; r >= 6; r -= 5 + rnd() * 4) {
    g.strokeStyle = `rgba(150, 104, 58, ${0.22 + rnd() * 0.16})`;
    g.lineWidth = 1.4 + rnd() * 1.6;
    g.beginPath();
    g.arc(64 + (rnd() - 0.5) * 4, 64 + (rnd() - 0.5) * 4, r, 0, Math.PI * 2);
    g.stroke();
  }
  // 中心のちいさなしっくび
  g.fillStyle = 'rgba(140, 96, 52, 0.5)';
  g.beginPath();
  g.arc(64, 64, 4, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roofTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#efe4d2';
  g.fillRect(0, 0, 256, 256);
  // 段積みのはら (丸みのある板。1 枚ごとに淡い濃淡が違う)
  const rowH = 32;
  for (let row = 0; row < 8; row++) {
    const y = row * rowH;
    const off = (row % 2) * 21;
    for (let x = -42; x < 256; x += 42) {
      const v = Math.random();
      g.fillStyle = v < 0.33 ? 'rgba(150, 110, 80, 0.10)'
        : v < 0.66 ? 'rgba(255, 246, 228, 0.10)'
        : 'rgba(120, 90, 70, 0.06)';
      g.fillRect(x + off + 1, y + 1, 40, rowH - 2);
      // 板の下のさん (暗いふち)
      g.fillStyle = 'rgba(90, 60, 40, 0.16)';
      g.fillRect(x + off + 1, y + rowH - 4, 40, 3);
    }
    g.fillStyle = 'rgba(90, 60, 40, 0.10)';
    g.fillRect(0, y, 256, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function clothTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f4eee0';
  g.fillRect(0, 0, 128, 128);
  // 織り目 (横と縦の細かい線)
  for (let y = 0; y < 128; y += 4) {
    g.fillStyle = y % 8 === 0 ? 'rgba(120, 100, 80, 0.05)' : 'rgba(255, 252, 244, 0.06)';
    g.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    g.fillStyle = x % 8 === 0 ? 'rgba(120, 100, 80, 0.04)' : 'rgba(255, 252, 244, 0.05)';
    g.fillRect(x, 0, 2, 128);
  }
  // 布のぶつぶつ (稀な太い糸)
  for (let i = 0; i < 40; i++) {
    g.fillStyle = `rgba(110, 90, 70, ${0.04 + Math.random() * 0.05})`;
    g.fillRect(Math.random() * 128, Math.random() * 128, 3 + Math.random() * 8, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function plasterTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#f6eeda';
  g.fillRect(0, 0, 256, 256);
  // 漆喰のぶつ (細かい点)
  for (let i = 0; i < 700; i++) {
    const x = Math.random() * 256, y = Math.random() * 256;
    g.fillStyle = Math.random() < 0.5
      ? `rgba(186, 164, 132, ${0.05 + Math.random() * 0.08})`
      : `rgba(255, 252, 240, ${0.05 + Math.random() * 0.07})`;
    g.beginPath();
    g.ellipse(x, y, 1 + Math.random() * 3, 1 + Math.random() * 2.4, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // 塗りむら (やわらかい大きな斑)
  for (let i = 0; i < 14; i++) {
    g.fillStyle = `rgba(196, 176, 146, ${0.04 + Math.random() * 0.05})`;
    g.beginPath();
    g.ellipse(Math.random() * 256, Math.random() * 256,
      12 + Math.random() * 26, 8 + Math.random() * 18, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function fluffTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#f8f4ea';
  g.fillRect(0, 0, 128, 128);
  // 短い毛の線 (明るい方と暗い方を混ぜてもふもふに見せる)
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    const a = Math.random() * Math.PI;
    const len = 3 + Math.random() * 5;
    g.strokeStyle = Math.random() < 0.5
      ? `rgba(255, 255, 250, ${0.10 + Math.random() * 0.12})`
      : `rgba(140, 120, 100, ${0.05 + Math.random() * 0.07})`;
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function iconTexture(draw) {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 96;
  const g = c.getContext('2d');
  g.fillStyle = '#fff6dd';
  g.fillRect(0, 0, 128, 96);
  g.strokeStyle = '#8a5a30';
  g.lineWidth = 8;
  g.strokeRect(4, 4, 120, 88);
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

const mat = (color, opts = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.95, metalness: 0, ...opts });

// 共有の模様 (1 つの texture を複数の material で共用。texture の追加は draw call を増やさない)
const woodTex = woodTexture();
const roofTex = roofTexture();
const clothTex = clothTexture();
const plasterTex = plasterTexture();
const fluffTex = fluffTexture();

// ---------- 地面・道・花 ----------
const ground = new THREE.Mesh(
  new THREE.CircleGeometry(70, 48),
  mat(0xffffff, { map: grassTexture() })
);
ground.rotation.x = -Math.PI / 2;
ground.receiveShadow = true;
scene.add(ground);

const dirtMat = mat(0xffffff, { map: dirtTexture() });
function dirtPatch(x, z, w, h, rot = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), dirtMat);
  m.rotation.x = -Math.PI / 2;
  m.rotation.z = rot;
  m.position.set(x, 0.02, z);
  m.receiveShadow = true;
  scene.add(m);
}
// 土の道は 「広がる村」 の欄の道 (roadInst: 丸い土の斑をおし overlap させた
// 曲がりくねった道) に差し替えた。直線の四角い patch は並べたよう見えるため使わない。

// 小さな花 (InstancedMesh)
{
  const flowerGeo = new THREE.SphereGeometry(0.09, 6, 5);
  const flowerMat = mat(0xffffff);
  const N = 70;
  const inst = new THREE.InstancedMesh(flowerGeo, flowerMat, N);
  const dummy = new THREE.Object3D();
  const colors = [0xff8fa3, 0xffd166, 0xfffef0, 0xc0a5f0];
  for (let i = 0; i < N; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 6 + Math.random() * 16;
    dummy.position.set(Math.cos(a) * r, 0.12, Math.sin(a) * r);
    dummy.scale.setScalar(0.8 + Math.random() * 0.7);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  scene.add(inst);
}

// ---------- 家 ----------
const house = new THREE.Group();
{
  const wall = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.6, 3.6), mat(0xf6ead0, { map: plasterTex }));
  wall.position.y = 1.3;
  wall.castShadow = wall.receiveShadow = true;
  house.add(wall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(3.6, 1.9, 4), mat(0xe2704d, { map: roofTex }));
  roof.position.y = 3.5;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  house.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.5, 0.1), mat(0x8a5a30, { map: woodTex }));
  door.position.set(0, 0.75, 1.82);
  house.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.8, 0.1), mat(0x9fd8ef));
  win.position.set(-1.3, 1.5, 1.82);
  house.add(win);
  const win2 = win.clone();
  win2.position.x = 1.3;
  house.add(win2);
  // 煙突 (タイトルの村の煙はここから立つ)
  const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.1, 0.5), mat(0x9c6b3c, { map: plasterTex }));
  chimney.position.set(1.2, 3.1, -0.8);
  chimney.castShadow = true;
  house.add(chimney);
}
house.position.set(-7, 0, -9);
scene.add(house);
const houseBox = { x: -7, z: -9, hw: 2.4, hh: 2.0 }; // 当たり (x/z 半幅)

// ---------- 風車 (村の見えるしるべ。はじめからって、ひらぎよにまわっている) ----------
const WINDMILL = { x: -14.5, z: -13 };
const windmillGroup = new THREE.Group();
let windmillBlades = null;
{
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 3.4, 8), mat(0x9c6b3c, { map: woodTex }));
  pole.position.y = 1.7;
  pole.castShadow = true;
  windmillGroup.add(pole);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.5, 8), mat(0xe2704d, { map: roofTex }));
  cap.position.y = 3.6;
  cap.castShadow = true;
  windmillGroup.add(cap);
  // ひらぎ 4 枚 (1 つの InstancedMesh。全体を slow に回す)
  const bladeGeo = new THREE.BoxGeometry(0.14, 1.5, 0.05);
  bladeGeo.translate(0, 0.85, 0); // 中心のくびから外へ
  windmillBlades = new THREE.InstancedMesh(bladeGeo, mat(0xf7f0dd), 4);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 4; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, (i * Math.PI) / 2 + 0.35);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    windmillBlades.setMatrixAt(i, dummy.matrix);
  }
  windmillBlades.instanceMatrix.needsUpdate = true;
  windmillBlades.position.set(0, 3.1, 0.32); // 柱の hand めんがわ
  windmillGroup.add(windmillBlades);
}
windmillGroup.position.set(WINDMILL.x, 0, WINDMILL.z);
windmillGroup.rotation.y = 0.55; // 村のなかむき
scene.add(windmillGroup);

// ---------- 木材置き場 ----------
const DEPOT = { x: -7, z: -4.6 };
{
  const platform = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.22, 2.4), mat(0xb98a55, { map: woodTex }));
  platform.position.set(DEPOT.x, 0.11, DEPOT.z);
  platform.receiveShadow = platform.castShadow = true;
  scene.add(platform);
  // 立て札 (絵だけ)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.2, 8), mat(0x8a5a30, { map: woodTex }));
  post.position.set(DEPOT.x + 2.0, 0.6, DEPOT.z);
  post.castShadow = true;
  scene.add(post);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.66, 0.06),
    mat(0xffffff, { map: iconTexture((g) => {
      g.fillStyle = '#a0713f';
      g.fillRect(20, 34, 88, 14);
      g.fillRect(28, 56, 72, 14);
      g.fillStyle = '#d9b98a';
      g.beginPath(); g.arc(24, 41, 7, 0, Math.PI * 2); g.fill();
    }) })
  );
  board.position.set(DEPOT.x + 2.0, 1.25, DEPOT.z);
  board.castShadow = true;
  scene.add(board);
}
// 木材の山 (村の木材が見える。最大 12 本分)
const pileLogs = [];
{
  const logGeo = new THREE.CylinderGeometry(0.14, 0.14, 1.1, 8);
  const logMat = mat(0xa0713f, { map: woodTex });
  const endMat = mat(0xd9b98a);
  const spots = [
    [-0.9, 0.36, 0], [-0.45, 0.36, 0], [0, 0.36, 0], [0.45, 0.36, 0], [0.9, 0.36, 0],
    [-0.68, 0.62, 0], [-0.23, 0.62, 0], [0.22, 0.62, 0], [0.67, 0.62, 0],
    [-0.45, 0.88, 0], [0, 0.88, 0], [0.45, 0.88, 0],
  ];
  for (const [dx, y, dz] of spots) {
    const log = new THREE.Group();
    const body = new THREE.Mesh(logGeo, logMat);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    log.add(body);
    const end = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.02, 8), endMat);
    end.rotation.z = Math.PI / 2;
    end.position.x = 0.56;
    log.add(end);
    log.position.set(DEPOT.x + dx, y, DEPOT.z + dz);
    log.visible = false;
    scene.add(log);
    pileLogs.push(log);
  }
}
function updatePile() {
  const n = Math.min(state.wood, pileLogs.length);
  for (let i = 0; i < pileLogs.length; i++) pileLogs[i].visible = i < n;
}

// ---------- 木 ----------
const trees = [];
let treeId = 0;
const trunkGeo = new THREE.CylinderGeometry(0.22, 0.3, 1.5, 7);
const trunkMat = mat(0x8a5a30, { map: woodTex });
const trunkMatLight = mat(0xc9b48e, { map: woodTex }); // 桜の木の明るい幹
const trunkMatBirch = mat(0xe9e5da, { map: woodTex }); // 白樺の白い幹
// 葉の形 (共有 geometry。木ごとに scale と色だけ変える → draw call は 1 木 3 mesh のまま)
const leafGeoSphere1 = new THREE.SphereGeometry(1.05, 10, 8);
const leafGeoSphere2 = new THREE.SphereGeometry(0.7, 9, 7);
const leafGeoCone1 = new THREE.ConeGeometry(1.0, 1.8, 8);
const leafGeoCone2 = new THREE.ConeGeometry(0.62, 1.15, 7);
const leafGeoIco1 = new THREE.IcosahedronGeometry(1.0, 0);
const leafGeoIco2 = new THREE.IcosahedronGeometry(0.6, 0);
const leafGeoTall = new THREE.SphereGeometry(0.62, 9, 8);
const leafGeos = {
  sphere1: leafGeoSphere1, sphere2: leafGeoSphere2,
  cone1: leafGeoCone1, cone2: leafGeoCone2,
  ico1: leafGeoIco1, ico2: leafGeoIco2, tall: leafGeoTall,
};
// 木は 6 種 (形と色が 3 種以上になるように。重み付きで選ぶ)
const treeKinds = [
  { name: 'maruba', w: 30, trunks: [trunkMat],
    leaves: [mat(0x4f9e3f), mat(0x5fae4a), mat(0x46913a), mat(0x6cb454)],
    blobs: [
      { geo: 'sphere1', y: 1.9 },
      { geo: 'sphere2', x: 0.45, y: 1.45, z: 0.25 },
    ] },
  { name: 'matsu', w: 20, trunks: [trunkMat],
    leaves: [mat(0x3c7d46), mat(0x2f6e3f), mat(0x478a4a)],
    blobs: [
      { geo: 'cone1', y: 1.7 },
      { geo: 'cone2', y: 2.7 },
    ] },
  { name: 'ke', w: 18, trunks: [trunkMat],
    leaves: [mat(0x7fb544), mat(0x8ab84a), mat(0x6fa843)],
    blobs: [
      { geo: 'ico1', y: 1.85 },
      { geo: 'ico2', x: 0.5, y: 1.4, z: 0.3 },
    ] },
  { name: 'tall', w: 14, trunks: [trunkMat],
    leaves: [mat(0x6fbf59), mat(0x63b450), mat(0x7ac964)],
    blobs: [
      { geo: 'tall', y: 2.05, sy: 1.8 },
      { geo: 'sphere2', x: 0.42, y: 1.35, z: -0.2, r: 0.8 },
    ] },
  { name: 'sakura', w: 10, trunks: [trunkMatLight],
    leaves: [mat(0xf2b8d0), mat(0xeda9c8), mat(0xf6c9dd)],
    blobs: [
      { geo: 'sphere1', y: 1.9, r: 0.95 },
      { geo: 'sphere2', x: -0.45, y: 1.5, z: 0.3, r: 0.85 },
    ] },
  { name: 'birch', w: 8, trunks: [trunkMatBirch],
    leaves: [mat(0xd9c95e), mat(0xcdbd52), mat(0xe2d268)],
    blobs: [
      { geo: 'tall', y: 2.0, sy: 1.7 },
      { geo: 'sphere2', x: -0.4, y: 1.3, z: 0.22, r: 0.75 },
    ] },
];
function pickTreeKind() {
  let r = Math.random() * 100;
  for (const k of treeKinds) { if ((r -= k.w) < 0) return k; }
  return treeKinds[0];
}
const stumpGeo = new THREE.CylinderGeometry(0.26, 0.32, 0.35, 7);
const stumpTopGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.03, 7);
const stumpMat = mat(0x9c6b3c, { map: woodTex });
const stumpTopMat = mat(0xd9b98a);
// 種によって 切り株の 年輪の 色を 少し変える (桜は 桜色・白樺は クリーム。mesh は 増えない)
const stumpTopMatSakura = mat(0xe9c8b6);
const stumpTopMatBirch = mat(0xeadfc4);
const stumpTopMats = { sakura: stumpTopMatSakura, birch: stumpTopMatBirch };
// 芽 (小さな若木: 細い幹 + 小さい葉。伸びるときだけ見える)
const sproutTrunkGeo = new THREE.CylinderGeometry(0.06, 0.09, 0.5, 6);
const sproutLeafGeo = new THREE.SphereGeometry(0.32, 8, 6);
// 金色の木 (たまに出る。木材が多い)。葉だけが金色で、わずかに光る
const goldLeafMats = [
  mat(0xf2b53d, { emissive: 0x6b4a00, roughness: 0.55 }),
  mat(0xf7ca55, { emissive: 0x6b4a00, roughness: 0.55 }),
  mat(0xe9a83a, { emissive: 0x6b4a00, roughness: 0.55 }),
];
// 木を金色にする (または もどす)。葉だけ (幹はそのまま)
function setGolden(t, on) {
  t.golden = on;
  for (let i = 0; i < t.leafMeshes.length; i++) {
    t.leafMeshes[i].material = on ? goldLeafMats[i % goldLeafMats.length] : t.leafMat;
  }
}

function placeTree(x, z) {
  const s = 0.85 + Math.random() * 0.5;
  const kind = pickTreeKind();
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(trunkGeo, kind.trunks[0]);
  trunk.position.y = 0.75 * s;
  trunk.scale.setScalar(s);
  trunk.castShadow = true;
  g.add(trunk);
  const lm = kind.leaves[Math.floor(Math.random() * kind.leaves.length)];
  const leafMeshes = [];
  for (const b of kind.blobs) {
    const m = new THREE.Mesh(leafGeos[b.geo], lm);
    m.position.set((b.x || 0) * s, b.y * s, (b.z || 0) * s);
    m.scale.set(s * (b.r || 1), s * (b.sy || b.r || 1), s * (b.r || 1));
    m.castShadow = true;
    g.add(m);
    leafMeshes.push(m);
  }

  const stump = new THREE.Group();
  const sb = new THREE.Mesh(stumpGeo, stumpMat);
  sb.position.y = 0.17;
  sb.castShadow = true;
  stump.add(sb);
  const st = new THREE.Mesh(stumpTopGeo, stumpTopMats[kind.name] || stumpTopMat);
  st.position.y = 0.36;
  stump.add(st);
  stump.visible = false;

  const sprout = new THREE.Group();
  const sTrunk = new THREE.Mesh(sproutTrunkGeo, kind.trunks[0]);
  sTrunk.position.y = 0.25;
  sTrunk.castShadow = true;
  sprout.add(sTrunk);
  // 芽の葉は なり木と 同じ色と 形 (針葉の木は 小さい 錐。幹も 種の 色)
  const sLeafGeo = kind.blobs[0].geo === 'cone1' ? leafGeoCone2 : sproutLeafGeo;
  const sLeaf = new THREE.Mesh(sLeafGeo, lm);
  if (sLeafGeo !== sproutLeafGeo) sLeaf.scale.setScalar(0.5);
  sLeaf.position.y = 0.6;
  sLeaf.castShadow = true;
  sprout.add(sLeaf);
  sprout.visible = false;

  g.position.set(x, 0, z);
  scene.add(g);
  scene.add(stump);
  stump.position.set(x, 0, z);
  scene.add(sprout);
  sprout.position.set(x, 0, z);

  const t = {
    id: treeId++, x, z, s,
    kind: kind.name, leafMat: lm, leafMeshes,
    golden: false,    // 金色の木 (たまに出る。木材が多い)
    group: g, stump, sprout,
    state: 'grown',   // grown | chopping | falling | stump | sprout | removed
    t: 0, regrowT: 0, shake: 0,
    pulse: 0,         // おのが当たった時の つぶれ (見た目だけ)
    _leaved: false,   // 倒れる途中に 葉を 舞わせたか
    stumpBase: 0.82 + (s - 0.85) * 0.6, // 切り株の 大きさ (木ごとに 少し違う)
    fallDir: Math.random() * Math.PI * 2,
    seed: Math.random() * 10,
    planted: false,   // 広げる物の森に後から植えた木
    landOf: null,     // どの森の土地か ('land:2' / 'land:3')
  };
  trees.push(t);
  // たまに 金色の木 (生え直しのときも たびたび 振り直す)
  if (Math.random() < CFG.goldenChance) setGolden(t, true);
  return t;
}

// 木を取り除く (2 つ目の柵の土地など。切り株も芽も消して trees から外す)
function removeTree(t) {
  const i = trees.indexOf(t);
  if (i < 0) return;
  trees.splice(i, 1);
  t.state = 'removed';
  t.workerBusy = false;
  if (chopTarget === t) chopTarget = null;
  scene.remove(t.group);
  scene.remove(t.stump);
  scene.remove(t.sprout);
}

// はじめの木
{
  // 外輪 (48 本)
  for (let i = 0; i < 48; i++) {
    const a = (i / 48) * Math.PI * 2 + Math.random() * 0.12;
    const r = 24 + Math.random() * 16;
    placeTree(Math.cos(a) * r, Math.sin(a) * r);
  }
  // 内側のばらまき (6 本)
  const inner = [[-16, -14], [17, -12], [-18, 10], [16, 14], [-3, -18], [20, 6]];
  for (const [x, z] of inner) placeTree(x + Math.random(), z + Math.random());
  // 始まりのそばの木 (すぐ切れるように。道のそばにも 1 本ずつ)
  const near = [[5, 9], [-5, 10], [7, 3], [-2, 12], [12, -8], [-13, 4]];
  for (const [x, z] of near) placeTree(x + Math.random(), z + Math.random());
}

// ---------- 建てる場所 (柵) ----------
const FENCE_PAD = { x: 10, z: 0 };
const PEN = { x0: 4, x1: 16, z0: -6, z1: 6 }; // 柵の区画
const PEN_EXIT = { x: 10, z: 6.5 };

function makePadMark(x, z, drawIcon) {
  const g = new THREE.Group();
  const m = mat(0xffcf4d, { emissive: 0x553b00 });
  const t = 0.14, L = 2.6;
  const bar1 = new THREE.Mesh(new THREE.BoxGeometry(L, 0.06, t), m);
  bar1.position.set(0, 0.03, -L / 2);
  const bar2 = bar1.clone(); bar2.position.z = L / 2;
  const bar3 = new THREE.Mesh(new THREE.BoxGeometry(t, 0.06, L), m);
  bar3.position.set(-L / 2, 0.03, 0);
  const bar4 = bar3.clone(); bar4.position.x = L / 2;
  g.add(bar1, bar2, bar3, bar4);
  // 立て札 (柵の絵)
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.1, 8), mat(0x8a5a30, { map: woodTex }));
  post.position.set(L / 2 + 0.35, 0.55, -L / 2 - 0.35);
  post.castShadow = true;
  g.add(post);
  const board = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.62, 0.06),
    mat(0xffffff, { map: iconTexture(drawIcon) })
  );
  board.position.set(L / 2 + 0.35, 1.15, -L / 2 - 0.35);
  board.castShadow = true;
  g.add(board);
  g.position.set(x, 0, z);
  scene.add(g);
  return g;
}
const drawFenceIcon = (gg) => {
  gg.strokeStyle = '#8a5a30';
  gg.lineWidth = 9;
  gg.beginPath();
  gg.moveTo(22, 40); gg.lineTo(106, 40);
  gg.moveTo(22, 62); gg.lineTo(106, 62);
  gg.moveTo(38, 26); gg.lineTo(38, 76);
  gg.moveTo(90, 26); gg.lineTo(90, 76);
  gg.stroke();
};
const drawHutIcon = (gg) => {
  gg.fillStyle = '#a0713f';
  gg.fillRect(34, 46, 60, 34);
  gg.fillStyle = '#e2704d';
  gg.beginPath();
  gg.moveTo(26, 48); gg.lineTo(64, 20); gg.lineTo(102, 48);
  gg.closePath(); gg.fill();
  gg.fillStyle = '#8a5a30';
  gg.fillRect(56, 58, 16, 22);
};
const drawKitchenIcon = (gg) => {
  gg.strokeStyle = '#8a5a30';
  gg.lineWidth = 6;
  gg.beginPath(); // 湯気
  gg.moveTo(52, 12); gg.quadraticCurveTo(45, 22, 52, 32);
  gg.moveTo(76, 12); gg.quadraticCurveTo(69, 22, 76, 32);
  gg.stroke();
  gg.fillStyle = '#5a5f66'; // なべ
  gg.fillRect(36, 42, 56, 36);
  gg.fillStyle = '#3f444a';
  gg.fillRect(30, 38, 68, 8);
  gg.fillStyle = '#8a5a30'; // 取っ手
  gg.fillRect(22, 46, 8, 6);
  gg.fillRect(98, 46, 8, 6);
};
const fencePadMark = makePadMark(FENCE_PAD.x, FENCE_PAD.z, drawFenceIcon);
const hutPadMark = makePadMark(10, -3, drawHutIcon);
hutPadMark.visible = false; // 柵が建つまで見えない
const kitchenPadMark = makePadMark(-2, 9, drawKitchenIcon);
kitchenPadMark.visible = false; // 小屋が建つまで見えない
const drawShopIcon = (gg) => {
  gg.fillStyle = '#e2704d'; // ひよの店:  stripes
  gg.fillRect(24, 20, 80, 13);
  gg.fillStyle = '#fff6dd';
  gg.fillRect(34, 20, 12, 13);
  gg.fillRect(58, 20, 12, 13);
  gg.fillRect(82, 20, 12, 13);
  gg.fillStyle = '#8a5a30'; // 柱と棚
  gg.fillRect(28, 33, 7, 46);
  gg.fillRect(93, 33, 7, 46);
  gg.fillStyle = '#b98a55';
  gg.fillRect(24, 58, 80, 9);
  gg.fillStyle = '#fff6dd'; // おさら
  gg.beginPath(); gg.arc(64, 50, 11, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#e8a25f';
  gg.beginPath(); gg.arc(64, 48, 6, 0, Math.PI * 2); gg.fill();
};
const shopPadMark = makePadMark(5, 12, drawShopIcon);
shopPadMark.visible = false; // 加工場が建つまで見えない

// 広げる物の印 (開くまで見えない。建つと消える)
const drawLandIcon = (gg) => {
  gg.fillStyle = '#8a5a30';
  gg.fillRect(60, 58, 9, 26);
  gg.fillStyle = '#4f9e3f';
  gg.beginPath(); gg.arc(64, 44, 22, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#5fae4a';
  gg.beginPath(); gg.arc(46, 66, 13, 0, Math.PI * 2); gg.fill();
  gg.beginPath(); gg.arc(84, 64, 12, 0, Math.PI * 2); gg.fill();
};
const drawPen2Icon = (gg) => {
  gg.strokeStyle = '#8a5a30';
  gg.lineWidth = 8;
  gg.beginPath();
  gg.moveTo(22, 44); gg.lineTo(106, 44);
  gg.moveTo(22, 64); gg.lineTo(106, 64);
  gg.moveTo(36, 30); gg.lineTo(36, 74);
  gg.moveTo(92, 30); gg.lineTo(92, 74);
  gg.stroke();
  gg.fillStyle = '#f0b0c8'; // 新しい動物
  gg.beginPath(); gg.arc(64, 58, 12, 0, Math.PI * 2); gg.fill();
};
const drawStoveIcon = (gg) => {
  gg.strokeStyle = '#8a5a30';
  gg.lineWidth = 6;
  gg.beginPath(); // 湯気 3 本 (大きなかまど)
  gg.moveTo(44, 10); gg.quadraticCurveTo(37, 20, 44, 30);
  gg.moveTo(64, 8); gg.quadraticCurveTo(57, 18, 64, 28);
  gg.moveTo(84, 10); gg.quadraticCurveTo(77, 20, 84, 30);
  gg.stroke();
  gg.fillStyle = '#5a5f66';
  gg.fillRect(32, 40, 64, 40);
  gg.fillStyle = '#3f444a';
  gg.fillRect(26, 34, 76, 9);
  gg.fillStyle = '#e2704d'; // 火
  gg.fillRect(44, 66, 40, 10);
};
const drawShelf2Icon = (gg) => {
  gg.fillStyle = '#b98a55'; // 棚が 2 段
  gg.fillRect(24, 40, 80, 8);
  gg.fillRect(24, 66, 80, 8);
  gg.fillStyle = '#8a5a30';
  gg.fillRect(26, 30, 7, 52);
  gg.fillRect(95, 30, 7, 52);
  gg.fillStyle = '#fff6dd';
  gg.beginPath(); gg.arc(48, 34, 8, 0, Math.PI * 2); gg.fill();
  gg.beginPath(); gg.arc(80, 60, 8, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#e8a25f';
  gg.beginPath(); gg.arc(48, 32, 4, 0, Math.PI * 2); gg.fill();
  gg.beginPath(); gg.arc(80, 58, 4, 0, Math.PI * 2); gg.fill();
};
const drawMillIcon = (gg) => {
  gg.strokeStyle = '#8a5a30';
  gg.lineWidth = 7;
  gg.beginPath(); gg.arc(64, 52, 26, 0, Math.PI * 2); gg.stroke(); // 水車
  gg.beginPath();
  gg.moveTo(64, 26); gg.lineTo(64, 78);
  gg.moveTo(38, 52); gg.lineTo(90, 52);
  gg.moveTo(46, 34); gg.lineTo(82, 70);
  gg.moveTo(82, 34); gg.lineTo(46, 70);
  gg.stroke();
  gg.fillStyle = '#6fb7d9'; // 水
  gg.fillRect(24, 88, 80, 8);
};
const drawFlowerIcon = (gg) => {
  gg.fillStyle = '#4f9e3f';
  gg.fillRect(62, 56, 5, 28); // 茎
  const petals = ['#ff8fa3', '#ffd166', '#c0a5f0'];
  gg.fillStyle = petals[0];
  gg.beginPath(); gg.arc(64, 34, 10, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = petals[1];
  gg.beginPath(); gg.arc(46, 48, 9, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = petals[2];
  gg.beginPath(); gg.arc(83, 48, 9, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#fffef0';
  gg.beginPath(); gg.arc(64, 44, 7, 0, Math.PI * 2); gg.fill();
};
const drawDish2Icon = (gg) => {
  gg.fillStyle = '#fff6dd'; // おさら
  gg.beginPath(); gg.ellipse(64, 62, 34, 12, 0, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#d95f7e'; // 新しい料理 (ベリー)
  gg.beginPath(); gg.arc(52, 54, 8, 0, Math.PI * 2); gg.fill();
  gg.beginPath(); gg.arc(70, 52, 9, 0, Math.PI * 2); gg.fill();
  gg.beginPath(); gg.arc(62, 60, 7, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#4f9e3f'; // 葉
  gg.beginPath(); gg.ellipse(78, 44, 7, 4, -0.6, 0, Math.PI * 2); gg.fill();
};
const expandIconFor = { 'land:2': drawLandIcon, 'land:3': drawLandIcon, 'pen:2': drawPen2Icon, 'pen:3': drawPen2Icon, 'kitchen:2': drawStoveIcon, 'shop:2': drawShelf2Icon, watermill: drawMillIcon, flowerpath: drawFlowerIcon, 'dish:2': drawDish2Icon };
// expandMarks は expandPads の定義の後で作る (下に置く)

// 柵 (建つまでは隠れている)。支柱の位置は 接地の影 (I10 2周目) のために 集めておく
const FENCE1_POSTS = [];
const fenceGroup = new THREE.Group();
{
  const postGeo = new THREE.CapsuleGeometry(0.09, 0.86, 3, 7); // 回 49: 丸い帽の支柱 (丸み)
  const postMat = mat(0x9c6b3c, { map: woodTex });
  const railMat = mat(0xb98a55, { map: woodTex });
  function post(x, z) {
    const p = new THREE.Mesh(postGeo, postMat);
    p.position.set(x, 0.52, z);
    p.castShadow = true;
    fenceGroup.add(p);
    FENCE1_POSTS.push([x, z]);
  }
  function rail(x0, z0, x1, z1) {
    const dx = x1 - x0, dz = z1 - z0;
    const len = Math.hypot(dx, dz);
    for (const y of [0.42, 0.78]) {
      const r = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.07), railMat);
      r.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      r.rotation.y = -Math.atan2(dz, dx);
      r.castShadow = true;
      fenceGroup.add(r);
    }
  }
  // 北 (z0) 東 (x1) 西 (x0) は通し、南 (z1) は出口の隙間 x 9..11
  for (let x = PEN.x0; x <= PEN.x1; x += 2) post(x, PEN.z0);
  for (let z = PEN.z0; z <= PEN.z1; z += 2) { post(PEN.x0, z); post(PEN.x1, z); }
  for (let x = PEN.x0; x <= 8; x += 2) post(x, PEN.z1);
  for (let x = 12; x <= PEN.x1; x += 2) post(x, PEN.z1);
  post(9, PEN.z1); post(11, PEN.z1);
  rail(PEN.x0, PEN.z0, PEN.x1, PEN.z0);
  rail(PEN.x0, PEN.z0, PEN.x0, PEN.z1);
  rail(PEN.x1, PEN.z0, PEN.x1, PEN.z1);
  rail(PEN.x0, PEN.z1, 9, PEN.z1);
  rail(11, PEN.z1, PEN.x1, PEN.z1);
  // 回 49: 門 (南の隙間) に 小さい鳥居と 支柱の丸い帽
  {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.16), railMat);
    lintel.position.set(10, 1.24, PEN.z1);
    lintel.castShadow = true;
    fenceGroup.add(lintel);
    const capGeo = new THREE.SphereGeometry(0.13, 7, 6);
    const capMat = mat(0x8a5a30);
    for (const gx of [9, 11]) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(gx, 1.1, PEN.z1);
      cap.castShadow = true;
      fenceGroup.add(cap);
    }
  }
  fenceGroup.visible = false;
  scene.add(fenceGroup);
}

// 2 つ目の柵 (広げる物 pen:2 が建つと現れる。支柱と横木は InstancedMesh で 2 回にまとめる)
const PEN2 = { x0: 17, x1: 25, z0: 0, z1: 8, cx: 21, cz: 4 };
const FENCE2_POSTS = [];
const fence2Group = new THREE.Group();
{
  const postPos = [];
  for (let x = PEN2.x0; x <= PEN2.x1; x += 2) postPos.push([x, PEN2.z0]); // 北
  postPos.push([PEN2.x0, PEN2.z0 + 2], [PEN2.x0, PEN2.z0 + 4], [PEN2.x0, PEN2.z0 + 6]); // 西
  postPos.push([PEN2.x1, PEN2.z0 + 2], [PEN2.x1, PEN2.z0 + 4], [PEN2.x1, PEN2.z0 + 6]); // 東
  postPos.push([PEN2.x0, PEN2.z1], [PEN2.x0 + 3, PEN2.z1], [PEN2.x0 + 5, PEN2.z1], [PEN2.x1, PEN2.z1]); // 南 (真ん中は門)
  const postGeo = new THREE.CapsuleGeometry(0.09, 0.86, 3, 7); // 回 49: 丸い帽の支柱
  const postMat = mat(0x9c6b3c, { map: woodTex });
  const posts = new THREE.InstancedMesh(postGeo, postMat, postPos.length);
  const dummy = new THREE.Object3D();
  postPos.forEach(([x, z], i) => {
    dummy.position.set(x, 0.52, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    FENCE2_POSTS.push([x, z]);
  });
  posts.instanceMatrix.needsUpdate = true;
  posts.castShadow = true;
  fence2Group.add(posts);
  // 横木 (2 段)。南は門の左右だけ
  const railSegs = [
    [PEN2.x0, PEN2.z0, PEN2.x1, PEN2.z0],
    [PEN2.x0, PEN2.z0, PEN2.x0, PEN2.z1],
    [PEN2.x1, PEN2.z0, PEN2.x1, PEN2.z1],
    [PEN2.x0, PEN2.z1, PEN2.x0 + 3, PEN2.z1],
    [PEN2.x0 + 5, PEN2.z1, PEN2.x1, PEN2.z1],
  ];
  const railGeo = new THREE.BoxGeometry(1, 0.09, 0.07);
  const railMat = mat(0xb98a55, { map: woodTex });
  const rails = new THREE.InstancedMesh(railGeo, railMat, railSegs.length * 2);
  let ri = 0;
  for (const [ax, az, bx, bz] of railSegs) {
    const len = Math.hypot(bx - ax, bz - az);
    const ang = -Math.atan2(bz - az, bx - ax);
    for (const y of [0.42, 0.78]) {
      dummy.position.set((ax + bx) / 2, y, (az + bz) / 2);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(ri++, dummy.matrix);
    }
  }
  rails.instanceMatrix.needsUpdate = true;
  rails.castShadow = true;
  fence2Group.add(rails);
  // 回 49: 門 (南の真ん中) に 小さい鳥居と 丸い帽
  {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.16), railMat);
    lintel.position.set(PEN2.x0 + 4, 1.24, PEN2.z1);
    lintel.castShadow = true;
    fence2Group.add(lintel);
    const capGeo = new THREE.SphereGeometry(0.13, 7, 6);
    const capMat = mat(0x8a5a30);
    for (const gx of [PEN2.x0 + 3, PEN2.x0 + 5]) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(gx, 1.1, PEN2.z1);
      cap.castShadow = true;
      fence2Group.add(cap);
    }
  }
}
fence2Group.visible = false;
scene.add(fence2Group);

// 3 つ目の柵 (広げる物 pen:3 が建つと現れる。支柱と横木は InstancedMesh で 2 回にまとめる)
const PEN3 = { x0: -26, x1: -18, z0: 9, z1: 17, cx: -22, cz: 13 };
const FENCE3_POSTS = [];
const fence3Group = new THREE.Group();
{
  const postPos = [];
  for (let x = PEN3.x0; x <= PEN3.x1; x += 2) postPos.push([x, PEN3.z0]); // 北
  postPos.push([PEN3.x0, PEN3.z0 + 2], [PEN3.x0, PEN3.z0 + 4], [PEN3.x0, PEN3.z0 + 6]); // 西
  postPos.push([PEN3.x1, PEN3.z0 + 2], [PEN3.x1, PEN3.z0 + 4], [PEN3.x1, PEN3.z0 + 6]); // 東
  postPos.push([PEN3.x0, PEN3.z1], [PEN3.x0 + 3, PEN3.z1], [PEN3.x0 + 5, PEN3.z1], [PEN3.x1, PEN3.z1]); // 南 (真ん中は門)
  const postGeo = new THREE.CapsuleGeometry(0.09, 0.86, 3, 7); // 回 49: 丸い帽の支柱
  const postMat = mat(0x9c6b3c, { map: woodTex });
  const posts = new THREE.InstancedMesh(postGeo, postMat, postPos.length);
  const dummy = new THREE.Object3D();
  postPos.forEach(([x, z], i) => {
    dummy.position.set(x, 0.52, z);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    posts.setMatrixAt(i, dummy.matrix);
    FENCE3_POSTS.push([x, z]);
  });
  posts.instanceMatrix.needsUpdate = true;
  posts.castShadow = true;
  fence3Group.add(posts);
  // 横木 (2 段)。南は門の左右だけ
  const railSegs = [
    [PEN3.x0, PEN3.z0, PEN3.x1, PEN3.z0],
    [PEN3.x0, PEN3.z0, PEN3.x0, PEN3.z1],
    [PEN3.x1, PEN3.z0, PEN3.x1, PEN3.z1],
    [PEN3.x0, PEN3.z1, PEN3.x0 + 3, PEN3.z1],
    [PEN3.x0 + 5, PEN3.z1, PEN3.x1, PEN3.z1],
  ];
  const railGeo = new THREE.BoxGeometry(1, 0.09, 0.07);
  const railMat = mat(0xb98a55, { map: woodTex });
  const rails = new THREE.InstancedMesh(railGeo, railMat, railSegs.length * 2);
  let ri = 0;
  for (const [ax, az, bx, bz] of railSegs) {
    const len = Math.hypot(bx - ax, bz - az);
    const ang = -Math.atan2(bz - az, bx - ax);
    for (const y of [0.42, 0.78]) {
      dummy.position.set((ax + bx) / 2, y, (az + bz) / 2);
      dummy.rotation.set(0, ang, 0);
      dummy.scale.set(len, 1, 1);
      dummy.updateMatrix();
      rails.setMatrixAt(ri++, dummy.matrix);
    }
  }
  rails.instanceMatrix.needsUpdate = true;
  rails.castShadow = true;
  fence3Group.add(rails);
  // 回 49: 門 (南の真ん中) に 小さい鳥居と 丸い帽
  {
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.16), railMat);
    lintel.position.set(PEN3.x0 + 4, 1.24, PEN3.z1);
    lintel.castShadow = true;
    fence3Group.add(lintel);
    const capGeo = new THREE.SphereGeometry(0.13, 7, 6);
    const capMat = mat(0x8a5a30);
    for (const gx of [PEN3.x0 + 3, PEN3.x0 + 5]) {
      const cap = new THREE.Mesh(capGeo, capMat);
      cap.position.set(gx, 1.1, PEN3.z1);
      cap.castShadow = true;
      fence3Group.add(cap);
    }
  }
}
fence3Group.visible = false;
scene.add(fence3Group);

// 柵の当たり (主人公のみ。建った後だけ。南の門は通れる)。
// 押し出して滑らせる。長くはさんで動けなくなったら assist が
// しばらく通り抜ける so 引っかかって止まらない (step の柵の当たり参照)。
const FENCE_R = 0.38;
const FENCE_SEGS = [
  [PEN.x0, PEN.z0, PEN.x0, PEN.z1], // 西
  [PEN.x1, PEN.z0, PEN.x1, PEN.z1], // 東
  [PEN.x0, PEN.z0, PEN.x1, PEN.z0], // 北
  [PEN.x0, PEN.z1, 9, PEN.z1],      // 南 (門 x 9..11)
  [11, PEN.z1, PEN.x1, PEN.z1],
];
const FENCE2_SEGS = [
  [PEN2.x0, PEN2.z0, PEN2.x0, PEN2.z1],
  [PEN2.x1, PEN2.z0, PEN2.x1, PEN2.z1],
  [PEN2.x0, PEN2.z0, PEN2.x1, PEN2.z0],
  [PEN2.x0, PEN2.z1, PEN2.x0 + 3, PEN2.z1], // 南 (門 x 20..22)
  [PEN2.x0 + 5, PEN2.z1, PEN2.x1, PEN2.z1],
];
const FENCE3_SEGS = [
  [PEN3.x0, PEN3.z0, PEN3.x0, PEN3.z1],
  [PEN3.x1, PEN3.z0, PEN3.x1, PEN3.z1],
  [PEN3.x0, PEN3.z0, PEN3.x1, PEN3.z0],
  [PEN3.x0, PEN3.z1, PEN3.x0 + 3, PEN3.z1], // 南 (門 x -23..-21)
  [PEN3.x0 + 5, PEN3.z1, PEN3.x1, PEN3.z1],
];
function segDist(px, pz, ax, az, bx, bz) {
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 0 ? ((px - ax) * abx + (pz - az) * abz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (ax + abx * t), pz - (az + abz * t));
}
// 一本の柵から押し出す。当たったら true。
function pushOutFence(s) {
  const [ax, az, bx, bz] = s;
  const abx = bx - ax, abz = bz - az;
  const len2 = abx * abx + abz * abz;
  let t = len2 > 0 ? ((state.player.x - ax) * abx + (state.player.z - az) * abz) / len2 : 0;
  t = Math.max(0, Math.min(1, t));
  const cx = ax + abx * t, cz = az + abz * t;
  let ox = state.player.x - cx, oz = state.player.z - cz;
  const d = Math.hypot(ox, oz);
  if (d >= FENCE_R) return false;
  if (d < 0.0001) {
    // ちょうど線上: 来た側 (速度の逆向き) へ押し出す
    const len = Math.sqrt(len2) || 1;
    ox = -abz / len; oz = abx / len;
    if (ox * moveVel.x + oz * moveVel.z > 0) { ox = -ox; oz = -oz; }
    state.player.x = cx + ox * FENCE_R;
    state.player.z = cz + oz * FENCE_R;
    return true;
  }
  state.player.x = cx + (ox / d) * FENCE_R;
  state.player.z = cz + (oz / d) * FENCE_R;
  return true;
}
function playerNearFence() {
  const px = state.player.x, pz = state.player.z;
  const nearSegs = (segs) => segs.some((s) => segDist(px, pz, s[0], s[1], s[2], s[3]) < FENCE_R + 0.2);
  if (pads.fence.done && nearSegs(FENCE_SEGS)) return true;
  if (pen2Pad.done && nearSegs(FENCE2_SEGS)) return true;
  if (pen3Pad.done && nearSegs(FENCE3_SEGS)) return true;
  return false;
}

// 料理の色 (dish:2 「新しい料理」が建つと、4 番目からの料理が赤紫に変わる)
const foodMatOrange = mat(0xe8a25f);
const foodMatBerry = mat(0xd95f7e);
// 店の棚の料理は 3 色で交互に並べる (見た目がにぎやかに)
const foodMatGold = mat(0xf2c14e);
const foodMatRed = mat(0xcf6b4a);
const shelfFoodMats = [foodMatOrange, foodMatGold, foodMatRed];

// ---------- 動物の小屋 (柵が建つと建てる場所が開く) ----------
const HUT = { x: 10, z: -3 };
const hutGroup = new THREE.Group();
{
  const walls = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.7, 2.1), mat(0xe9d6b0, { map: plasterTex }));
  walls.position.y = 0.85;
  walls.castShadow = walls.receiveShadow = true;
  hutGroup.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.25, 4), mat(0xd9825f, { map: roofTex }));
  roof.position.y = 2.32;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  hutGroup.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.08), mat(0x8a5a30, { map: woodTex }));
  door.position.set(0, 0.55, 1.07);
  hutGroup.add(door);
}
hutGroup.position.set(HUT.x, 0, HUT.z);
hutGroup.visible = false;
scene.add(hutGroup);

// ---------- 加工場 (小屋が建つと建てる場所が開く) ----------
const KITCHEN = { x: -2, z: 9 };
const KITCHEN_TABLE = { x: -2, z: 10.7 };
const kitchenGroup = new THREE.Group();
{
  const walls = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.6, 2.2), mat(0xf2e3c4, { map: plasterTex }));
  walls.position.y = 0.8;
  walls.castShadow = walls.receiveShadow = true;
  kitchenGroup.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.3, 4), mat(0xc96f4a, { map: roofTex }));
  roof.position.y = 2.25;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  kitchenGroup.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.08), mat(0x8a5a30, { map: woodTex }));
  door.position.set(0, 0.55, 1.12);
  kitchenGroup.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.08), mat(0x9fd8ef));
  win.position.set(-0.9, 1.0, 1.12);
  kitchenGroup.add(win);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.9, 8), mat(0x9c6b3c, { map: plasterTex }));
  chimney.position.set(0.85, 2.55, -0.5);
  chimney.castShadow = true;
  kitchenGroup.add(chimney);
}
kitchenGroup.position.set(KITCHEN.x, 0, KITCHEN.z);
kitchenGroup.visible = false;
scene.add(kitchenGroup);
// できた料理を置く台 (建つまで見えない)
const kitchenTable = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.0), mat(0xb98a55, { map: woodTex }));
kitchenTable.position.set(KITCHEN_TABLE.x, 0.1, KITCHEN_TABLE.z);
kitchenTable.receiveShadow = kitchenTable.castShadow = true;
kitchenTable.visible = false;
scene.add(kitchenTable);
// 大きなかまど (広げる物 kitchen:2 が建つと現れる。料理が速くなる)
const stoveGroup = new THREE.Group();
{
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.8, 1.1), mat(0x8f8a80));
  base.position.y = 0.4;
  base.castShadow = base.receiveShadow = true;
  stoveGroup.add(base);
  const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.42, 0.5, 12), mat(0x5a5f66));
  pot.position.y = 1.0;
  pot.castShadow = true;
  stoveGroup.add(pot);
  const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.17, 1.1, 8), mat(0x9c6b3c, { map: plasterTex }));
  chimney.position.set(0.55, 1.35, -0.35);
  chimney.castShadow = true;
  stoveGroup.add(chimney);
}
stoveGroup.position.set(-4.3, 0, 10.3);
stoveGroup.visible = false;
scene.add(stoveGroup);
const dishItems = [];
{
  const plateGeo = new THREE.CylinderGeometry(0.16, 0.13, 0.05, 10);
  const plateMat = mat(0xfff6dd);
  const foodGeo = new THREE.SphereGeometry(0.1, 8, 6);
  for (let i = 0; i < CFG.kitchenOutCap; i++) {
    const m = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = 0.025;
    plate.castShadow = true;
    m.add(plate);
    const food = new THREE.Mesh(foodGeo, foodMatOrange);
    food.position.y = 0.1;
    food.scale.set(1, 0.7, 1);
    m.add(food);
    m.position.set(
      KITCHEN_TABLE.x - 0.6 + (i % 4) * 0.4,
      0.2,
      KITCHEN_TABLE.z - 0.22 + Math.floor(i / 4) * 0.44
    );
    m.visible = false;
    m.popT = -1;
    scene.add(m);
    dishItems.push(m);
  }
}
function updateDishItems() {
  for (let i = 0; i < dishItems.length; i++) {
    const m = dishItems[i];
    const on = i < state.kitchenOut;
    if (on && !m.visible) { m.visible = true; m.popT = 0; }
    else if (!on) { m.visible = false; m.popT = -1; m.scale.setScalar(1); }
  }
}

// ---------- 店 (加工場が建つと建てる場所が開く) ----------
const SHOP = { x: 5, z: 12 };
const SHOP_SHELF = { x: 6.9, z: 12.6 };
function stripeTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const g = c.getContext('2d');
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 === 0 ? '#e2704d' : '#fff6dd';
    g.fillRect(i * 8, 0, 8, 32);
  }
  // 布の織り目 (細かい縦横の線)
  g.fillStyle = 'rgba(90, 60, 40, 0.07)';
  for (let y = 0; y < 32; y += 3) g.fillRect(0, y, 64, 1);
  for (let x = 0; x < 64; x += 3) g.fillRect(x, 0, 1, 32);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 吊る下の絵 (おさらと料理と湯気の絵だけ。字は書かない)
function signTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 40;
  const g = c.getContext('2d');
  g.fillStyle = '#fff6dd';
  g.fillRect(0, 0, 64, 40);
  g.strokeStyle = '#8a5a30';
  g.lineWidth = 4;
  g.strokeRect(2, 2, 60, 36);
  g.fillStyle = '#e8a25f';
  g.beginPath();
  g.arc(32, 26, 9, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#e8a25f';
  g.lineWidth = 3;
  g.beginPath(); g.moveTo(26, 13); g.quadraticCurveTo(23, 9, 26, 5); g.stroke();
  g.beginPath(); g.moveTo(32, 13); g.quadraticCurveTo(29, 9, 32, 5); g.stroke();
  g.beginPath(); g.moveTo(38, 13); g.quadraticCurveTo(35, 9, 38, 5); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 戸の上の暖簾 (しま模样の布)
function norenTexture() {
  const c = document.createElement('canvas');
  c.width = 64; c.height = 24;
  const g = c.getContext('2d');
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 === 0 ? '#e2704d' : '#fff6dd';
    g.fillRect(i * 16 + 1, 0, 14, 24);
  }
  // 布の織り目 (細かい縦横の線)
  g.fillStyle = 'rgba(90, 60, 40, 0.07)';
  for (let y = 0; y < 24; y += 3) g.fillRect(0, y, 64, 1);
  for (let x = 0; x < 64; x += 3) g.fillRect(x, 0, 1, 24);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const shopGroup = new THREE.Group();
{
  const walls = new THREE.Mesh(new THREE.BoxGeometry(3.0, 1.7, 2.3), mat(0xf8ecd4, { map: plasterTex }));
  walls.position.y = 0.85;
  walls.castShadow = walls.receiveShadow = true;
  shopGroup.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(2.5, 1.3, 4), mat(0x5b8fb0, { map: roofTex }));
  roof.position.y = 2.35;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  shopGroup.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.1, 0.08), mat(0x8a5a30, { map: woodTex }));
  door.position.set(-0.7, 0.55, 1.17);
  shopGroup.add(door);
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.08), mat(0x9fd8ef));
  win.position.set(0.7, 1.05, 1.17);
  shopGroup.add(win);
  // 店のひよ (しま模样)
  const awning = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.08, 0.95), mat(0xffffff, { map: stripeTexture() }));
  awning.position.set(0.2, 1.66, 1.62);
  awning.rotation.x = 0.28;
  awning.castShadow = true;
  shopGroup.add(awning);
  const postL = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.55, 6), mat(0x8a5a30, { map: woodTex }));
  postL.position.set(-0.85, 0.78, 2.0);
  postL.castShadow = true;
  shopGroup.add(postL);
  const postR = postL.clone();
  postR.position.x = 1.25;
  shopGroup.add(postR);
  // 吊る下の絵 (おさらと料理と湯気)
  const sign = new THREE.Mesh(
    new THREE.BoxGeometry(0.85, 0.5, 0.06),
    mat(0xffffff, { map: signTexture() }));
  sign.position.set(0.2, 1.22, 2.0);
  sign.castShadow = true;
  shopGroup.add(sign);
  // 戸の上の暖簾 (しま模样)
  const noren = new THREE.Mesh(
    new THREE.PlaneGeometry(0.92, 0.36),
    mat(0xffffff, { map: norenTexture() }));
  noren.position.set(-0.7, 1.34, 1.24);
  shopGroup.add(noren);
}
shopGroup.position.set(SHOP.x, 0, SHOP.z);
shopGroup.visible = false;
scene.add(shopGroup);
// 棚の台 (背中の料理を置く。店が建つまで見えない)
const shopShelfTable = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.9), mat(0xb98a55, { map: woodTex }));
shopShelfTable.position.set(SHOP_SHELF.x, 0.11, SHOP_SHELF.z);
shopShelfTable.receiveShadow = shopShelfTable.castShadow = true;
shopShelfTable.visible = false;
scene.add(shopShelfTable);
// 2 つ目の棚の台 (広げる物 shop:2 が建つと現れる。棚の上限と客が増える)
const SHOP_SHELF2 = { x: 3.1, z: 12.6 };
const shelf2Table = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.9), mat(0xb98a55, { map: woodTex }));
shelf2Table.position.set(SHOP_SHELF2.x, 0.11, SHOP_SHELF2.z);
shelf2Table.receiveShadow = shelf2Table.castShadow = true;
shelf2Table.visible = false;
scene.add(shelf2Table);
const shelfItems = [];
{
  const plateGeo = new THREE.CylinderGeometry(0.15, 0.12, 0.05, 10);
  const plateMat = mat(0xfff6dd);
  const foodGeo = new THREE.SphereGeometry(0.1, 8, 6);
  for (let i = 0; i < CFG.shelfCap2; i++) {
    const m = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.position.y = 0.025;
    plate.castShadow = true;
    m.add(plate);
    const food = new THREE.Mesh(foodGeo, shelfFoodMats[i % shelfFoodMats.length]);
    food.position.y = 0.1;
    food.scale.set(1, 0.7, 1);
    m.add(food);
    // 8 番目からは 2 つ目の棚に置く
    const onTable2 = i >= CFG.shelfCap;
    const tb = onTable2 ? SHOP_SHELF2 : SHOP_SHELF;
    const j = onTable2 ? i - CFG.shelfCap : i;
    m.position.set(
      tb.x - 0.55 + (j % 4) * 0.37,
      0.22,
      tb.z - 0.2 + Math.floor(j / 4) * 0.4
    );
    m.visible = false;
    m.popT = -1;
    scene.add(m);
    shelfItems.push(m);
  }
}
function updateShelfItems() {
  for (let i = 0; i < shelfItems.length; i++) {
    const m = shelfItems[i];
    const on = i < state.shelf;
    if (on && !m.visible) { m.visible = true; m.popT = 0; }
    else if (!on) { m.visible = false; m.popT = -1; m.scale.setScalar(1); }
  }
}
// dish:2 が建つと 4 番目からの料理が赤紫になる (新しい料理)
function updatePlateColors() {
  const berry = expandPads.some((p) => p.what === 'dish:2' && p.done);
  for (const arr of [dishItems, shelfItems]) {
    for (let i = 0; i < arr.length; i++) {
      const food = arr[i].children[1];
      if (!food) continue;
      if (berry && i >= 4) food.material = foodMatBerry;
      else if (arr === shelfItems) food.material = shelfFoodMats[i % shelfFoodMats.length];
      else food.material = foodMatOrange;
    }
  }
}

// 水車 (広げる物 watermill が建つと現れる。木的生え直しと 加工が速くなる)
const millGroup = new THREE.Group();
let millWheel = null;
{
  const walls = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.5, 1.5), mat(0xe9d6b0, { map: plasterTex }));
  walls.position.y = 0.75;
  walls.castShadow = walls.receiveShadow = true;
  millGroup.add(walls);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.5, 0.9, 4), mat(0x8a5a30, { map: roofTex }));
  roof.position.y = 1.95;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = true;
  millGroup.add(roof);
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.0, 0.08), mat(0x8a5a30, { map: woodTex }));
  door.position.set(-0.3, 0.5, 0.77);
  millGroup.add(door);
  // 水車 (東側に付く。建つと回ります)
  const wheelGroup = new THREE.Group();
  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 12), mat(0x9c6b3c, { map: woodTex }));
  wheel.rotation.x = Math.PI / 2;
  wheel.castShadow = true;
  wheelGroup.add(wheel);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.24, 8), mat(0x8a5a30, { map: woodTex }));
  hub.rotation.x = Math.PI / 2;
  wheelGroup.add(hub);
  wheelGroup.position.set(1.0, 0.75, 0);
  millGroup.add(wheelGroup);
  millWheel = wheelGroup;
}
millGroup.position.set(22, 0, -2);
millGroup.visible = false;
scene.add(millGroup);
// 水車横の池
const millPond = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20), mat(0x6fb7d9, { roughness: 0.4 }));
millPond.rotation.x = -Math.PI / 2;
millPond.position.set(23.4, 0.03, -3.4);
millPond.visible = false;
scene.add(millPond);

// 花畑の道 (広げる物 flowerpath が建つと現れる)
const flowerPathGroup = new THREE.Group();
{
  const path = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.0), dirtMat);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.02, 0);
  path.receiveShadow = true;
  flowerPathGroup.add(path);
  const flowerGeo = new THREE.SphereGeometry(0.1, 6, 5);
  const flowerMat = mat(0xffffff);
  const N = 16;
  const inst = new THREE.InstancedMesh(flowerGeo, flowerMat, N);
  const dummy = new THREE.Object3D();
  const colors = [0xff8fa3, 0xffd166, 0xc0a5f0, 0xfffef0];
  for (let i = 0; i < N; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    dummy.position.set(-2.6 + Math.floor(i / 2) * 0.75, 0.12, side * (0.9 + Math.random() * 0.3));
    dummy.scale.setScalar(0.8 + Math.random() * 0.6);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
    inst.setColorAt(i, new THREE.Color(colors[i % colors.length]));
  }
  inst.instanceMatrix.needsUpdate = true;
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  flowerPathGroup.add(inst);
}
flowerPathGroup.position.set(-18, 0, -8);
flowerPathGroup.rotation.y = 0.5;
flowerPathGroup.visible = false;
scene.add(flowerPathGroup);

// ---------- 客 (道を歩いて来て列を作る。形の 4 種 × 色 6 種) ----------
// 形: まるまる (丸い球) / 背の高い (縦に長い円柱 + とがった帽子) /
//     細い (細い円柱 + ベレー帽) / ふっくら (多面体の丸 + リボン 2 こ)
const customersArr = [];
const customerColors = [0xf2a65a, 0x8fbf6f, 0x7fb2d9, 0xd98fa8, 0xc9b458, 0xb08fd9, 0x6fc2b0, 0xcf5f5f];
const customerHatColors = [0xe2704d, 0x2f9e44, 0x5b8fb0, 0xffd166, 0x9c6b3c, 0xd95f7e, 0x3f8f52, 0x7a5aa8];
const custKinds = [
  { bodyGeo: new THREE.SphereGeometry(0.3, 10, 8),            bodyY: 0.33, bodyScale: [1.0, 0.95, 0.92], headY: 0.68, hat: null },
  { bodyGeo: new THREE.CylinderGeometry(0.19, 0.27, 0.6, 10), bodyY: 0.42, bodyScale: [1, 1, 1], headY: 0.80, hat: 'cone' },
  { bodyGeo: new THREE.CylinderGeometry(0.12, 0.23, 0.64, 8), bodyY: 0.44, bodyScale: [1, 1, 1], headY: 0.84, hat: 'beret' },
  { bodyGeo: new THREE.IcosahedronGeometry(0.31, 1),          bodyY: 0.37, bodyScale: [1.16, 0.94, 1.06], headY: 0.71, hat: 'bow' },
];
const custBodyInsts = custKinds.map((k) =>
  new THREE.InstancedMesh(k.bodyGeo, mat(0xffffff, { map: clothTex }), CFG.customerMax));
const custHeadInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.16, 8, 7), mat(0xffffff, { map: clothTex }), CFG.customerMax);
const custLegInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.05, 0.06, 0.2, 6), mat(0x6b4a2f), CFG.customerMax * 2);
const custArmInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.075, 6, 5), mat(0xffffff), CFG.customerMax * 2);
const custConeInst = new THREE.InstancedMesh(
  new THREE.ConeGeometry(0.15, 0.24, 8), mat(0xffffff, { map: clothTex }), CFG.customerMax);
const custBeretInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.15, 8, 5), mat(0xffffff, { map: clothTex }), CFG.customerMax);
const custBowInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.06, 6, 5), mat(0xffffff, { map: clothTex }), CFG.customerMax * 2);
const custInsts = [...custBodyInsts, custHeadInst, custLegInst, custArmInst,
  custConeInst, custBeretInst, custBowInst];
for (const im of custInsts) {
  im.castShadow = true;
  im.count = 0;
  im.visible = false;
  scene.add(im);
}
// 嬉しそうに帰るときに散る小さなきらきら (飾り。state に影響しない)
const sparkMat = mat(0xffd166, { emissive: 0x7a5200, roughness: 0.6 });
const custDummy = new THREE.Object3D();
const CUST_SPAWN = { x: 2.5, z: 16.5 };  // 道の南の端から歩いて来る
const CUST_WAY = { x: 3.3, z: 15.1 };   // 店の前の道への入口 (道を歩いて来る)
const CUST_LEAVE = { x: 1.5, z: 19.5 }; // 買ったあと帰る方へ
function custSlotPos(i) { return { x: SHOP.x, z: SHOP.z + 2.0 + i * 0.72 }; }
function spawnCustomer() {
  if (customersArr.length >= CFG.customerMax) return;
  const i = customersArr.length;
  customersArr.push({
    x: CUST_SPAWN.x + (Math.random() - 0.5) * 1.6,
    z: CUST_SPAWN.z + (Math.random() - 0.5) * 1.2,
    dir: Math.PI,
    speed: 1.7 + Math.random() * 0.9,
    phase: Math.random() * 6,
    mode: 'walk', // walk | queue | leave
    slot: 0,
    kind: i % custKinds.length,   // 形の 4 種
    ci: i % customerColors.length,
    hi: (i * 2 + 1) % customerHatColors.length,
    wp: 0,        // 道の入口 (0) → 列の番地 (1)
    happyT: -1,   // 売れてからの時間 (嬉しいうえ)
    chipped: false,
    // 大口の客 (たまに。まとめ買いで おさらを 2〜3 枚 同時に買う)
    big: Math.random() < CFG.bigCustChance,
    want: CFG.bigCustWantMin + Math.floor(Math.random() * (CFG.bigCustWantMax - CFG.bigCustWantMin + 1)),
  });
}
function updateCustomers(dt) {
  //  arrived 順に列の番地を配る (帰る人は数えない)
  let slot = 0;
  for (const c of customersArr) if (c.mode !== 'leave') c.slot = slot++;
  const kindN = [0, 0, 0, 0];
  let headN = 0, legN = 0, armN = 0, coneN = 0, beretN = 0, bowN = 0;
  for (let i = customersArr.length - 1; i >= 0; i--) {
    const c = customersArr[i];
    c.phase += dt * 7;
    let hop = 0;       // 体のはね
    let legSwing = 0;  // 足の前後振り子
    let armUp = 0;     // 嬉しいうえで腕を上げる
    if (c.mode === 'leave') {
      if (c.happyT < 0) c.happyT = 0;
      if (c.happyT < 0.85) {
        // 嬉しいうえ: 2 回跳ね + 1 回転 (その場で)
        c.happyT += dt;
        const k = Math.min(c.happyT / 0.85, 1);
        hop = Math.abs(Math.sin(k * Math.PI * 2)) * (c.big ? 0.5 : 0.38);
        armUp = 1;
        c.dir += dt * 8;
      } else {
        if (!c.chipped) {
          // 踊りを終えて帰る瞬間: 小さなきらきら 2 こ
          c.chipped = true;
          spawnChips(c.x, 0.95, c.z, 2, sparkMat, 1.4, 1.8);
        }
        const dx = CUST_LEAVE.x - c.x, dz = CUST_LEAVE.z - c.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.5) { customersArr.splice(i, 1); continue; }
        c.x += (dx / d) * c.speed * 1.25 * dt;
        c.z += (dz / d) * c.speed * 1.25 * dt;
        c.dir = Math.atan2(dx, dz);
        hop = Math.abs(Math.sin(c.phase)) * 0.11;
        legSwing = Math.sin(c.phase) * 0.1;
      }
    } else {
      const t = c.wp === 0 ? CUST_WAY : custSlotPos(c.slot);
      const dx = t.x - c.x, dz = t.z - c.z;
      const d = Math.hypot(dx, dz);
      if (c.mode === 'walk') {
        if (d < (c.wp === 0 ? 0.25 : 0.1)) {
          if (c.wp === 0) c.wp = 1;
          else c.mode = 'queue';
        } else {
          c.x += (dx / d) * c.speed * dt;
          c.z += (dz / d) * c.speed * dt;
          c.dir = Math.atan2(dx, dz);
          hop = Math.abs(Math.sin(c.phase)) * 0.05;
          legSwing = Math.sin(c.phase) * 0.12;
        }
      } else {
        c.dir = Math.PI; // 店の方を向く
        hop = Math.abs(Math.sin(c.phase * 0.4)) * 0.03; // 小さい待機揺れ
      }
    }
    // ---- 描画 (部位ごとの instance) ----
    const K = custKinds[c.kind];
    const bs = c.big ? 1.28 : 1; // 大口の客は ひとまわり大きい (金色の服)
    const col = new THREE.Color(c.big ? 0xe0b054 : customerColors[c.ci]);
    const hatCol = new THREE.Color(customerHatColors[c.hi]);
    const fx = Math.sin(c.dir), fz = Math.cos(c.dir); // 向きの方向
    const rx = -fz, rz = fx;                          // 右側
    // 体 (形の 4 種ごとに instanced)
    const ki = kindN[c.kind]++;
    custDummy.position.set(c.x, (K.bodyY + hop) * bs, c.z);
    custDummy.rotation.set(0, c.dir, 0);
    custDummy.scale.set(K.bodyScale[0] * bs, K.bodyScale[1] * bs, K.bodyScale[2] * bs);
    custDummy.updateMatrix();
    custBodyInsts[c.kind].setMatrixAt(ki, custDummy.matrix);
    custBodyInsts[c.kind].setColorAt(ki, col);
    // 頭
    custDummy.position.set(c.x, (K.headY + hop) * bs, c.z);
    custDummy.rotation.set(0, c.dir, 0);
    custDummy.scale.setScalar(bs);
    custDummy.updateMatrix();
    custHeadInst.setMatrixAt(headN, custDummy.matrix);
    custHeadInst.setColorAt(headN, col);
    headN++;
    // 足 (2 本。歩くと交互に前後へ)
    for (let s = -1; s <= 1; s += 2) {
      const off = s * legSwing;
      custDummy.position.set(
        c.x + (rx * 0.09 * s + fx * off) * bs,
        (0.12 + hop + Math.max(0, Math.abs(off) - 0.05) * 0.6) * bs,
        c.z + (rz * 0.09 * s + fz * off) * bs);
      custDummy.rotation.set(0, 0, 0);
      custDummy.scale.setScalar(bs);
      custDummy.updateMatrix();
      custLegInst.setMatrixAt(legN, custDummy.matrix);
      legN++;
    }
    // 腕 (2 本。足と逆向きに揺れる。嬉しいうえは上に上がる)
    const armBase = (K.bodyY + 0.04 + hop + (armUp ? 0.3 : 0)) * bs;
    const armOut = (K.bodyScale[0] * 0.24 + 0.06 + (armUp ? 0.05 : 0)) * bs;
    for (let s = -1; s <= 1; s += 2) {
      const off = -s * legSwing;
      custDummy.position.set(
        c.x + rx * armOut * s + fx * off * bs,
        armBase + (armUp ? Math.abs(Math.sin(c.phase)) * 0.05 : 0),
        c.z + rz * armOut * s + fz * off * bs);
      custDummy.rotation.set(0, 0, 0);
      custDummy.scale.setScalar(bs);
      custDummy.updateMatrix();
      custArmInst.setMatrixAt(armN, custDummy.matrix);
      custArmInst.setColorAt(armN, col);
      armN++;
    }
    // 帽子 (とがった帽子 / ベレー帽 / リボン 2 こ。まるまるは被らない)
    if (K.hat === 'cone') {
      custDummy.position.set(c.x, (K.headY + 0.21 + hop) * bs, c.z);
      custDummy.rotation.set(0, c.dir, 0);
      custDummy.scale.setScalar(bs);
      custDummy.updateMatrix();
      custConeInst.setMatrixAt(coneN, custDummy.matrix);
      custConeInst.setColorAt(coneN, hatCol);
      coneN++;
    } else if (K.hat === 'beret') {
      custDummy.position.set(c.x + rx * 0.04 * bs, (K.headY + 0.14 + hop) * bs, c.z + rz * 0.04 * bs);
      custDummy.rotation.set(0, c.dir, 0.2);
      custDummy.scale.set(bs, 0.45 * bs, bs);
      custDummy.updateMatrix();
      custBeretInst.setMatrixAt(beretN, custDummy.matrix);
      custBeretInst.setColorAt(beretN, hatCol);
      beretN++;
    } else if (K.hat === 'bow') {
      for (let s = -1; s <= 1; s += 2) {
        custDummy.position.set(c.x + rx * 0.13 * s * bs, (K.headY + 0.15 + hop) * bs, c.z + rz * 0.13 * s * bs);
        custDummy.rotation.set(0, 0, 0);
        custDummy.scale.setScalar(bs);
        custDummy.updateMatrix();
        custBowInst.setMatrixAt(bowN, custDummy.matrix);
        custBowInst.setColorAt(bowN, hatCol);
        bowN++;
      }
    }
  }
  for (let k = 0; k < custBodyInsts.length; k++) {
    const im = custBodyInsts[k];
    im.count = kindN[k];
    im.visible = kindN[k] > 0;
    if (kindN[k] > 0) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
  const n = customersArr.length;
  const rest = [[custHeadInst, headN], [custLegInst, legN], [custArmInst, armN],
    [custConeInst, coneN], [custBeretInst, beretN], [custBowInst, bowN]];
  for (const [im, cnt] of rest) {
    im.count = cnt;
    // 客が居ない・この部位が 0 の時は描画しない (draw call を積まない)
    im.visible = n > 0 && cnt > 0;
    if (cnt > 0) {
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
    }
  }
}

// ---------- 柵の出口: 台と肉 ----------
const MEAT_TABLE = { x: PEN_EXIT.x, z: 7.3 };
{
  const table = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.2, 1.1), mat(0xb98a55, { map: woodTex }));
  table.position.set(MEAT_TABLE.x, 0.1, MEAT_TABLE.z);
  table.receiveShadow = table.castShadow = true;
  scene.add(table);
}
const meatItems = [];
{
  const meatGeo = new THREE.BoxGeometry(0.36, 0.14, 0.28);
  const meatMat = mat(0xf2a0a0);
  const fatMat = mat(0xfdeeee);
  // 最大 12 こまで作っておく (上限は meatCapNow で 6 → 9 → 12 と増える)
  for (let i = 0; i < 12; i++) {
    const m = new THREE.Group();
    const body = new THREE.Mesh(meatGeo, meatMat);
    body.position.y = 0.07;
    body.castShadow = true;
    m.add(body);
    const fat = new THREE.Mesh(new THREE.BoxGeometry(0.37, 0.05, 0.1), fatMat);
    fat.position.set(0, 0.13, 0.08);
    m.add(fat);
    m.rotation.y = (Math.random() - 0.5) * 0.5; // 1 こずつ少し向きが違って見える
    m.visible = false;
    m.popT = -1;
    // 回 49: 「ぽん」の飛翔。柵の門 (南の隙間) から 弧を描いて 台へ 出る
    m.slot = new THREE.Vector3();
    m.arcFrom = new THREE.Vector3(MEAT_TABLE.x, 0.45, PEN.z1 - 0.15);
    scene.add(m);
    meatItems.push(m);
  }
}
// 出口の肉の上限: 基本 6。2 番目・3 番目の柵 (pen:2 / pen:3) が建つと +3 ずつ
// (動物が増えるので、肉が溢れずにたまるようにする)
function meatCapNow() {
  let cap = CFG.meatCap;
  for (const p of expandPads) {
    if (p.done && (p.what === 'pen:2' || p.what === 'pen:3')) cap += 3;
  }
  return cap;
}
// 台の肉を現在の上限のかたちにならべる (6 こ = 3×2 のまま。9 こ = 3×3。12 こ = 4×3)
let meatLayoutCap = -1;
function layoutMeatItems() {
  const cap = meatCapNow();
  if (cap === meatLayoutCap) return;
  meatLayoutCap = cap;
  const cols = cap <= 9 ? 3 : 4;
  const rows = Math.ceil(cap / cols);
  for (let i = 0; i < meatItems.length; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const xoff = cols === 3 ? -0.6 + col * 0.6 : -0.66 + col * 0.44;
    const zoff = rows <= 2 ? -0.26 + row * 0.52 : -0.36 + row * 0.36;
    meatItems[i].slot.set(MEAT_TABLE.x + xoff, 0.2, MEAT_TABLE.z + zoff);
    meatItems[i].position.copy(meatItems[i].slot);
  }
}
function updateMeatItems() {
  layoutMeatItems();
  for (let i = 0; i < meatItems.length; i++) {
    const m = meatItems[i];
    const on = i < state.penOut;
    if (on && !m.visible) { m.visible = true; m.popT = 0; }
    else if (!on) { m.visible = false; m.popT = -1; m.scale.setScalar(1); m.position.copy(m.slot); }
  }
}

// ---------- 動物 (丸っこくて愛らしい「もふもふ」。柵の中を歩き・草を食べ・ときどき跳ねる) ----------
// 体の部位は全部 InstancedMesh (部位 1 つ = draw call 1。耳は 1 匹 2 こ・足は 1 匹 4 こ)。
// 苦しむ表現・血は無い。動物は減らない。
const animalsArr = [];
const ANIMAL_MAX = 12;
const animalColors = [0xf7f0e0, 0xd9b183, 0xc5ccd1, 0xe8c9b0];
const animalBodyInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.34, 10, 8), mat(0xffffff, { map: fluffTex }), ANIMAL_MAX);
const animalHeadInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.19, 9, 7), mat(0xffffff, { map: fluffTex }), ANIMAL_MAX);
const animalEarInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.07, 6, 5), mat(0xffffff), ANIMAL_MAX * 2);
const animalMuzzleInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.095, 6, 5), mat(0xffffff), ANIMAL_MAX);
const animalLegInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.055, 0.065, 0.2, 6), mat(0xffffff), ANIMAL_MAX * 4);
const animalTailInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.08, 6, 5), mat(0xffffff, { map: fluffTex }), ANIMAL_MAX);
// 回 49: まえがね (頭の房)・せなかの斑 (各自的な暗い模様)・ほっぺ (小さいピンク)
const animalTuftInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.085, 6, 5), mat(0xffffff, { map: fluffTex }), ANIMAL_MAX);
const animalPatchInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.17, 7, 5), mat(0xffffff, { map: fluffTex }), ANIMAL_MAX);
const animalCheekInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.05, 5, 4), mat(0xf7a8b8), ANIMAL_MAX * 2);
const animalInsts = [animalBodyInst, animalHeadInst, animalEarInst, animalMuzzleInst, animalLegInst, animalTailInst,
  animalTuftInst, animalPatchInst, animalCheekInst];
// 体の色から暗い斑の色をつくる (種を固定。Math.random を使わない)
function darkerHex(hex, k) {
  const r = Math.floor(((hex >> 16) & 255) * k);
  const g = Math.floor(((hex >> 8) & 255) * k);
  const b = Math.floor((hex & 255) * k);
  return (r << 16) | (g << 8) | b;
}
for (const im of animalInsts) {
  im.castShadow = true;
  im.count = 0;
  scene.add(im);
}
// くちばねと足は固定的な色 (全 instance に 1 回だけ)
{
  const muzzleC = new THREE.Color(0xfdeedd);
  const legC = new THREE.Color(0x8a6a4a);
  for (let i = 0; i < ANIMAL_MAX; i++) {
    animalMuzzleInst.setColorAt(i, muzzleC);
    for (let j = 0; j < 4; j++) animalLegInst.setColorAt(i * 4 + j, legC);
  }
  if (animalMuzzleInst.instanceColor) animalMuzzleInst.instanceColor.needsUpdate = true;
  if (animalLegInst.instanceColor) animalLegInst.instanceColor.needsUpdate = true;
}
const animalDummy = new THREE.Object3D();
// 草を食べるときに口元から飛ぶ小さな草くず (飾り。state に影響しない)
const grassChipMat = mat(0x74c94e);
// 2 つ目の柵の動物 (広げる物 pen:2 が建つと増える。新しい色)
const pen2AnimalColors = [0xf0b0c8, 0x9fd9e8, 0xf0d9a0];
// 3 つ目の柵の動物 (広げる物 pen:3 が建つと増える。もっと新しい色)
const pen3AnimalColors = [0xcab8f2, 0xa9e3cf, 0xf6c9a4];
function spawnAnimal(x, z, pen, color) {
  if (animalsArr.length >= ANIMAL_MAX) return;
  const i = animalsArr.length;
  animalsArr.push({
    x, z,
    dir: Math.random() * Math.PI * 2,
    speed: 0.7 + Math.random() * 0.5,
    phase: Math.random() * 6,      // 跳ねる・かむ位相
    legPhase: Math.random() * 6,   // 歩く足の振り子
    turnT: Math.random() * 2,
    mode: 'walk',                  // walk (歩く) / graze (草を食べる) / hop (はねる)
    modeT: 1 + Math.random() * 3,
    chipT: 0.3,                    // 草を食べるときの草くずの間隔
    pen: pen || PEN,
  });
  const colHex = color !== undefined && color !== null ? color : animalColors[i % animalColors.length];
  const c = new THREE.Color(colHex);
  animalBodyInst.setColorAt(i, c);
  animalHeadInst.setColorAt(i, c);
  animalEarInst.setColorAt(i * 2, c);
  animalEarInst.setColorAt(i * 2 + 1, c);
  animalTailInst.setColorAt(i, c);
  animalTuftInst.setColorAt(i, c);
  animalPatchInst.setColorAt(i, new THREE.Color(darkerHex(colHex, 0.68)));
  if (animalBodyInst.instanceColor) animalBodyInst.instanceColor.needsUpdate = true;
  if (animalHeadInst.instanceColor) animalHeadInst.instanceColor.needsUpdate = true;
  if (animalEarInst.instanceColor) animalEarInst.instanceColor.needsUpdate = true;
  if (animalTailInst.instanceColor) animalTailInst.instanceColor.needsUpdate = true;
  if (animalTuftInst.instanceColor) animalTuftInst.instanceColor.needsUpdate = true;
  if (animalPatchInst.instanceColor) animalPatchInst.instanceColor.needsUpdate = true;
}
function spawnAnimals(n) {
  const pen2Done = expandPads.some((p) => p.what === 'pen:2' && p.done);
  const pen3Done = expandPads.some((p) => p.what === 'pen:3' && p.done);
  for (let i = 0; i < n; i++) {
    if (pen2Done && i >= CFG.animalsPerHut && i < CFG.animalsPerHut * 2) {
      // 2 つ目の柵の動物
      const j = i - CFG.animalsPerHut;
      spawnAnimal(PEN2.cx + (Math.random() - 0.5) * 3, PEN2.cz + (Math.random() - 0.5) * 3,
        PEN2, pen2AnimalColors[j % pen2AnimalColors.length]);
    } else if (pen3Done && i >= CFG.animalsPerHut * 2) {
      // 3 つ目の柵の動物
      const j = i - CFG.animalsPerHut * 2;
      spawnAnimal(PEN3.cx + (Math.random() - 0.5) * 3, PEN3.cz + (Math.random() - 0.5) * 3,
        PEN3, pen3AnimalColors[j % pen3AnimalColors.length]);
    } else {
      spawnAnimal(HUT.x + (Math.random() - 0.5) * 2.4, HUT.z + 1.6 + Math.random() * 2);
    }
  }
  state.animals = animalsArr.length;
}
// pen:2 が建った瞬間に 3 匹を追加する (遊んでいる最中)
function spawnPen2Animals() {
  for (let j = 0; j < 3; j++) {
    spawnAnimal(PEN2.cx + (Math.random() - 0.5) * 3, PEN2.cz + (Math.random() - 0.5) * 3,
      PEN2, pen2AnimalColors[j % pen2AnimalColors.length]);
  }
  state.animals = animalsArr.length;
}
// pen:3 が建った瞬間に 3 匹を追加する (遊んでいる最中)
function spawnPen3Animals() {
  for (let j = 0; j < 3; j++) {
    spawnAnimal(PEN3.cx + (Math.random() - 0.5) * 3, PEN3.cz + (Math.random() - 0.5) * 3,
      PEN3, pen3AnimalColors[j % pen3AnimalColors.length]);
  }
  state.animals = animalsArr.length;
}

// ---------- 主人公 トト ----------
const player = new THREE.Group();
const playerParts = {};
{
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 12), mat(0xf7e8c9, { map: fluffTex }));
  body.position.y = 0.52;
  body.scale.set(1, 1.08, 0.95);
  body.castShadow = true;
  player.add(body);
  playerParts.body = body;

  const hatTop = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.42, 12), mat(0x2f9e44));
  hatTop.position.y = 1.12;
  hatTop.castShadow = true;
  player.add(hatTop);
  const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.06, 14), mat(0x2f9e44));
  hatBrim.position.y = 0.94;
  player.add(hatBrim);
  playerParts.hat = hatTop;

  const eyeGeo = new THREE.SphereGeometry(0.05, 6, 6);
  const eyeMat = mat(0x33261a);
  const e1 = new THREE.Mesh(eyeGeo, eyeMat); e1.position.set(-0.14, 0.62, 0.36);
  const e2 = new THREE.Mesh(eyeGeo, eyeMat); e2.position.set(0.14, 0.62, 0.36);
  player.add(e1, e2);

  // 小さな斧 (右手)
  const axe = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.55, 6), mat(0x8a5a30, { map: woodTex }));
  handle.position.y = 0.27;
  axe.add(handle);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.06), mat(0xb9c0c9, { metalness: 0.3, roughness: 0.5 }));
  head.position.set(0.06, 0.52, 0);
  axe.add(head);
  axe.position.set(0.42, 0.42, 0.1);
  axe.rotation.z = -0.5;
  player.add(axe);
  playerParts.axe = axe;
  playerParts.axeHead = head;
  playerParts.axeHeadMat = head.material;
  // 鋭いおの (拡張) の刃とにぎり (買った moment に見える)
  playerParts.axeHeadSharpMat = mat(0xe3ebf2, { metalness: 0.45, roughness: 0.35 });
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.14, 6), mat(0xe2574d, { map: clothTex }));
  grip.position.y = 0.12;
  grip.visible = false;
  axe.add(grip);
  playerParts.axeGrip = grip;

  // 足 (歩くと交互に出る。止まるとしまる)
  const footGeo = new THREE.SphereGeometry(0.11, 8, 6);
  const footMat = mat(0x6b4a2f);
  const foot1 = new THREE.Mesh(footGeo, footMat);
  foot1.position.set(-0.16, 0.1, 0);
  foot1.scale.set(1, 0.72, 1.3);
  foot1.castShadow = true;
  player.add(foot1);
  const foot2 = new THREE.Mesh(footGeo, footMat);
  foot2.position.set(0.16, 0.1, 0);
  foot2.scale.set(1, 0.72, 1.3);
  foot2.castShadow = true;
  player.add(foot2);
  playerParts.foot1 = foot1;
  playerParts.foot2 = foot2;
  playerParts.footMat = footMat;
  // 速いブーツ (拡張): 足の色が代わる + ふちのカラー (足のこどもなので歩くと一緒に動く)
  playerParts.footBootMat = mat(0x8a4b2f);
  const cuffGeo = new THREE.CylinderGeometry(0.115, 0.125, 0.11, 8);
  const cuffMat = mat(0xd9b98a);
  const cuff1 = new THREE.Mesh(cuffGeo, cuffMat);
  cuff1.position.set(0, 0.15, 0);
  cuff1.scale.set(1, 1.39, 0.77); // 足の scale (1, 0.72, 1.3) を打ち消す
  cuff1.visible = false;
  foot1.add(cuff1);
  const cuff2 = new THREE.Mesh(cuffGeo, cuffMat);
  cuff2.position.set(0, 0.15, 0);
  cuff2.scale.set(1, 1.39, 0.77);
  cuff2.visible = false;
  foot2.add(cuff2);
  playerParts.bootCuff1 = cuff1;
  playerParts.bootCuff2 = cuff2;

  // マフラー (首のまわり。しっぽは歩くと少し遅れて揺れる)
  const scarf = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.31, 0.12, 12), mat(0xe2574d, { map: clothTex }));
  scarf.position.y = 0.86;
  scarf.castShadow = true;
  player.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.3, 0.05), mat(0xe2574d, { map: clothTex }));
  scarfTail.position.set(0.36, 0.66, -0.1);
  scarfTail.rotation.z = 0.45;
  player.add(scarfTail);
  playerParts.scarfTail = scarfTail;

  // 背なかごの ひも (胸の 上から 斜めに 1 本。かごと 体を つなぐ しるし)
  const strap = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.68, 0.045), mat(0xe2574d, { map: clothTex }));
  strap.position.set(0.03, 0.62, 0.3);
  strap.rotation.set(-0.18, 0, 0.55);
  strap.castShadow = true;
  player.add(strap);
  playerParts.strap = strap;

  // 背なかご (荷物をのせる。木材 1 段目や肉・おさらが入る)
  const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.3, 10), mat(0xb98a55, { map: woodTex }));
  basket.position.set(0, 0.6, -0.44);
  basket.rotation.x = 0.12;
  basket.castShadow = true;
  player.add(basket);
  const basketRim = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.31, 0.07, 10), mat(0x9c6b3c, { map: woodTex }));
  basketRim.position.set(0, 0.75, -0.46);
  basketRim.rotation.x = 0.12;
  player.add(basketRim);
  playerParts.basket = basket;
  playerParts.basketRim = basketRim;

  // 背中の木材 (背なかごから 15 本まで。1 本ずつ積み上がる)
  // 側面は 木目、切り口は 年輪 (material の配列: 側面・上の面・下の面)
  const backLogs = [];
  const logGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.62, 7);
  const logMat = mat(0xa0713f, { map: woodTex });
  const logEndMat = mat(0xffffff, { map: logEndTexture() });
  const logMats = [logMat, logEndMat, logEndMat];
  for (let i = 0; i < CFG.carryMax + CFG.carryBonus; i++) {
    const log = new THREE.Mesh(logGeo, logMats);
    log.rotation.z = Math.PI / 2;
    log.castShadow = true;
    log.visible = false;
    player.add(log);
    backLogs.push(log);
  }
  playerParts.backLogs = backLogs;

  // 背中の肉 (6 こまで。1 こずつ積み上がる。丸い かたちと 2 色の 濃淡)
  const backMeat = [];
  const meatGeo = new THREE.SphereGeometry(0.115, 8, 6);
  const meatMat = mat(0xf2a0a0);
  const meatMat2 = mat(0xec8f8f);
  for (let i = 0; i < 6; i++) {
    const m = new THREE.Mesh(meatGeo, i % 2 === 0 ? meatMat : meatMat2);
    m.scale.set(1, 0.72, 0.88); // つぶれた 肉の かたち
    m.bs = { x: 1, y: 0.72, z: 0.88 }; // ぽん の 大きさの 基準
    m.castShadow = true;
    m.visible = false;
    player.add(m);
    backMeat.push(m);
  }
  playerParts.backMeat = backMeat;

  // 背中の料理 (おさら 8 枚まで。1 枚ずつ積み上がる)
  const backDish = [];
  const plateGeo = new THREE.CylinderGeometry(0.14, 0.11, 0.05, 10);
  const plateMat = mat(0xfff6dd);
  const foodGeo = new THREE.SphereGeometry(0.09, 8, 6);
  // おかずに 3 色の 濃淡 (1 枚ごとに 代わる。おさらは 同じ形で)
  const foodMats = [mat(0xe8a25f), mat(0xd9704f), mat(0xa8bf62)];
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Group();
    const plate = new THREE.Mesh(plateGeo, plateMat);
    plate.castShadow = true;
    m.add(plate);
    const food = new THREE.Mesh(foodGeo, foodMats[i % 3]);
    food.position.y = 0.07;
    food.scale.set(1, 0.7, 1);
    m.add(food);
    m.visible = false;
    player.add(m);
    backDish.push(m);
  }
  playerParts.backDish = backDish;
}
player.position.set(0, 0, 6);
scene.add(player);

// 背中の荷物を 1 つずつ積み上げる (かご → 木材 → 肉 → 料理 の 1 山)。
// 増えた物は少し大きくなってから戻る「ぽん」。歩くと上の物ほど
// 遅れて揺れる (揺れはなめらかに追いつくので、主人公より少し遅れて動く)。
function updateBackCargo(dt, moving, bounce) {
  const logs = playerParts.backLogs;
  const meats = playerParts.backMeat;
  const dishes = playerParts.backDish;
  const woodN = Math.min(state.carry.wood, logs.length);
  const meatN = Math.min(state.carry.meat, meats.length);
  const dishN = Math.min(state.carry.dish, dishes.length);
  const woodLayers = Math.ceil(woodN / 5);
  // 積み上がり方: 木材の上から肉、肉の上から料理 (空の時はかごの上)
  const meatBase = woodN > 0 ? 0.58 + woodLayers * 0.16 : 0.68;
  const meatRows = Math.ceil(meatN / 3);
  const dishBase = meatBase + meatRows * 0.15 + 0.04;
  const ease = Math.min(1, dt * 9); // 揺れの遅れ
  let gi = 0;
  let lastSw = 0;

  // 1 つの物の「ぽん」と揺れと位置 (m.bs が 基本の 大きさ。肉は つぶれた形)
  const settle = (m, layer, x, y) => {
    const bs = m.bs || { x: 1, y: 1, z: 1 };
    if (m.popT >= 0) {
      m.popT += dt;
      if (m.popT > 0.28) { m.popT = -1; m.scale.set(bs.x, bs.y, bs.z); }
      else {
        const k = m.popT / 0.28;
        const s = Math.max(0.01, k < 0.7 ? (k / 0.7) * 1.18 : 1.18 - ((k - 0.7) / 0.3) * 0.18);
        m.scale.set(bs.x * s, bs.y * s, bs.z * s);
      }
    }
    const target = moving ? Math.sin(walkPhase - gi * 0.45) * 0.04 * (1 + layer * 0.7) : 0;
    m.sw = (m.sw || 0) + (target - (m.sw || 0)) * ease;
    m.position.set(x + m.sw, y + bounce * 0.5, -0.44);
    m.rotation.y = m.sw * 1.8;
    m.rotation.z = -m.sw * 1.1; // ふりこ みたいに 傾いて揺れる
    lastSw = m.sw;
    gi++;
  };

  for (let i = 0; i < logs.length; i++) {
    const m = logs[i];
    const on = i < woodN;
    if (on && !m.visible) m.popT = 0; // 1 本増えた
    m.visible = on;
    if (!on) { m.scale.set(m.bs ? m.bs.x : 1, m.bs ? m.bs.y : 1, m.bs ? m.bs.z : 1); m.sw = 0; continue; }
    const row = i % 5, layer = Math.floor(i / 5);
    settle(m, layer, (row - 2) * 0.16, 0.55 + layer * 0.17);
  }
  for (let i = 0; i < meats.length; i++) {
    const m = meats[i];
    const on = i < meatN;
    if (on && !m.visible) m.popT = 0; // 1 こ増えた
    m.visible = on;
    if (!on) { m.scale.set(m.bs ? m.bs.x : 1, m.bs ? m.bs.y : 1, m.bs ? m.bs.z : 1); m.sw = 0; continue; }
    const col = i % 3, row = Math.floor(i / 3);
    settle(m, row, (col - 1) * 0.19, meatBase + row * 0.16);
  }
  for (let i = 0; i < dishes.length; i++) {
    const m = dishes[i];
    const on = i < dishN;
    if (on && !m.visible) m.popT = 0; // 1 枚増えた
    m.visible = on;
    if (!on) { m.scale.set(m.bs ? m.bs.x : 1, m.bs ? m.bs.y : 1, m.bs ? m.bs.z : 1); m.sw = 0; continue; }
    const col = i % 3, row = Math.floor(i / 3);
    settle(m, row, (col - 1) * 0.19, dishBase + row * 0.15);
  }
  // かごも 荷物の 揺れに 合わせて 少し 傾く (下なので 小さく)
  const tilt = -(lastSw || 0) * 0.8;
  playerParts.basket.rotation.z = tilt;
  playerParts.basketRim.rotation.z = tilt;
}

// ---------- 状態 ----------
const state = {
  phase: 'title', // title | play | paused
  time: 0,
  player: { x: 0, z: 6 },
  carry: { wood: 0, meat: 0, dish: 0 },
  carryMax: CFG.carryMax,
  wood: 0,
  money: 0,
  animals: 0,
  penOut: 0,      // 柵の出口にたまっている肉
  meatTimer: 0,   // 肉が出までのため
  kitchenIn: 0,   // 加工場に置かれている肉
  kitchenOut: 0,  // 加工場でできて置かれている料理
  cookT: 0,       // 料理が进行的ため (いる間だけ進みます)
  shelf: 0,       // 店の棚に置かれている料理
  shopT: 0,       // 売るまで进行的ため (いる間だけ進みます)
  customerT: 0,   // 客が来てからのため
  totals: { wood: 0, meat: 0, dish: 0, sold: 0, earned: 0 },
  workers: { lumber: 0, rancher: 0, cook: 0, seller: 0 },
};

// 広げる物と拡張で上がる数 (建つまで CFG の値。建つと上がり、はじめからで戻る)
let cookTimeNow = CFG.cookTime;
let shelfCapNow = CFG.shelfCap;
let customerEveryNow = CFG.customerSpawnEvery;
let queueCapNow = CFG.queueMax;
let regrowNow = CFG.treeRegrow;
let priceBonusNow = 0;
let walkSpeedNow = CFG.walkSpeed;
let chopMulNow = 1;      // 鋭いおの (拡張) を買った時 0.68 になる (切る秒数の掛け算)

// 建てる場所・雇う場所・広げる場所 (まだ開いていない物も open:false で持つ)
const pads = {
  fence: { id: 'pad:fence', what: 'fence', group: 'core', x: FENCE_PAD.x, z: FENCE_PAD.z, r: CFG.padR, open: true, needWood: CFG.fenceNeedWood, haveWood: 0, needMoney: 0, haveMoney: 0, done: false, count: 0 },
  hut: { id: 'pad:hut', what: 'hut', group: 'core', x: 10, z: -3, r: CFG.padR, open: false, needWood: CFG.hutNeedWood, haveWood: 0, needMoney: 0, haveMoney: 0, done: false, count: 0 },
  kitchen: { id: 'pad:kitchen', what: 'kitchen', group: 'core', x: -2, z: 9, r: CFG.padR, open: false, needWood: 16, haveWood: 0, needMoney: 0, haveMoney: 0, done: false, count: 0 },
  shop: { id: 'pad:shop', what: 'shop', group: 'core', x: 5, z: 12, r: CFG.padR, open: false, needWood: 18, haveWood: 0, needMoney: 0, haveMoney: 0, done: false, count: 0 },
};
const hirePads = ['lumber', 'rancher', 'cook', 'seller'].map((what, i) => ({
  id: 'pad:hire:' + what, what: 'hire:' + what, group: 'hire',
  x: -12.5 + (i % 2) * 1.2, z: -2 - i * 3 + (i % 2) * 0.8,
  r: CFG.padR, open: false, needWood: 0, haveWood: 0, needMoney: CFG.hirePrices[0], haveMoney: 0, done: false, count: 0,
  armed: true, // 印から離れると、また雇える
}));
// 広げる物 9 つ (店が建ったあと、順番に開く。木材と お金の両方が要る。
// 値段はだんだん上がる並びで、30 分では 4〜6 個・全部は 45 分より後
// (回 44: 値段を上げた。雇った人の 入金が 速すぎるので 広げの 値段で 釣り合った))
const expandPads = [
  ['land:2', 18, -8, 30, 240],
  ['pen:2', 20, 4, 35, 360],
  ['kitchen:2', -16, 6, 45, 650],
  ['shop:2', 14, 12, 45, 650],
  ['land:3', -4, -16, 40, 330],
  ['watermill', 22, -2, 70, 950],
  ['flowerpath', -18, -8, 30, 550],
  ['pen:3', -22, 13, 65, 1450],
  ['dish:2', 0, 18, 35, 1400],
].map(([what, x, z, costWood, costMoney]) => ({
  id: 'pad:expand:' + what, what, group: 'expand',
  x, z, r: CFG.padR, open: false, needWood: costWood, haveWood: 0, needMoney: costMoney, haveMoney: 0, done: false, count: 0,
  costWood, costMoney, // はじめからの値段 (はじめからで使う)
  _planted: false, _groups: null, // 森の土地に植えた木 (はじめからで消す)
}));
const pen2Pad = expandPads.find((p) => p.what === 'pen:2');
const pen3Pad = expandPads.find((p) => p.what === 'pen:3');
const upgradePads = [
  { id: 'pad:up:carry', what: 'carry:2', group: 'upgrade', x: -10, z: 3, r: CFG.padR, open: true, needWood: 0, haveWood: 0, needMoney: 50, haveMoney: 0, done: false, count: 0, armed: true },
  { id: 'pad:up:boots', what: 'boots', group: 'upgrade', x: 4, z: -4, r: CFG.padR, open: true, needWood: 0, haveWood: 0, needMoney: 40, haveMoney: 0, done: false, count: 0, armed: true },
  { id: 'pad:up:axe', what: 'axe:2', group: 'upgrade', x: -13, z: 7, r: CFG.padR, open: true, needWood: 0, haveWood: 0, needMoney: 60, haveMoney: 0, done: false, count: 0, armed: true },
];
// 拡張の立て札の絵 (かご・ブーツ・おの)。印ははじめから見える (買った moment には隠れる)
const drawCarryIcon = (gg) => {
  gg.fillStyle = '#b98a55'; // かごの本体 (台形)
  gg.beginPath();
  gg.moveTo(34, 44); gg.lineTo(94, 44); gg.lineTo(86, 78); gg.lineTo(42, 78);
  gg.closePath(); gg.fill();
  gg.fillStyle = '#9c6b3c'; // ふち
  gg.fillRect(30, 36, 68, 10);
  gg.strokeStyle = '#8a5a30'; // 取っ手
  gg.lineWidth = 6;
  gg.beginPath(); gg.arc(64, 36, 22, Math.PI, 0); gg.stroke();
  gg.strokeStyle = '#7a5230'; // 編み目の線
  gg.lineWidth = 3;
  gg.beginPath();
  gg.moveTo(40, 56); gg.lineTo(88, 56);
  gg.moveTo(42, 66); gg.lineTo(86, 66);
  gg.stroke();
};
const drawBootsIcon = (gg) => {
  gg.fillStyle = '#8a4b2f'; // ブー ツ 2 足 (L 型)
  for (const bx of [30, 68]) {
    gg.fillRect(bx, 26, 18, 34); // すね
    gg.fillRect(bx, 52, 30, 14); // つま先
  }
  gg.fillStyle = '#d9b98a'; // ふちのかかと
  gg.fillRect(28, 22, 22, 8);
  gg.fillRect(66, 22, 22, 8);
};
const drawAxeIcon = (gg) => {
  gg.save();
  gg.translate(64, 50); gg.rotate(-0.5);
  gg.fillStyle = '#8a5a30'; // 柄 (斜め)
  gg.fillRect(-5, -30, 10, 62);
  gg.fillStyle = '#e3ebf2'; // 刃 (鋭いおの)
  gg.beginPath();
  gg.moveTo(3, -30); gg.lineTo(30, -22); gg.lineTo(30, -2); gg.lineTo(3, -8);
  gg.closePath(); gg.fill();
  gg.restore();
  gg.fillStyle = '#e2574d'; // にぎりの赤いテープ
  gg.fillRect(52, 66, 14, 8);
};
const upgradeMarks = upgradePads.map((p, i) =>
  makePadMark(p.x, p.z, [drawCarryIcon, drawBootsIcon, drawAxeIcon][i] || drawLandIcon));
// 拡張の見た目: かごが大きくなる・ブーツは色が代わってふちが出る・おは大きくなってにぎりが出る
// (買った moment・続きから・はじめから のたびに呼ぶ。見た目だけで state は変えない)
function applyUpgradeLooks() {
  const carryDone = upgradePads.some((p) => p.what === 'carry:2' && p.done);
  const bootsDone = upgradePads.some((p) => p.what === 'boots' && p.done);
  const axeDone = upgradePads.some((p) => p.what === 'axe:2' && p.done);
  const bs = carryDone ? 1.26 : 1;
  playerParts.basket.scale.set(bs, carryDone ? 1.16 : 1, bs);
  playerParts.basketRim.scale.set(bs, 1, bs);
  playerParts.foot1.material = bootsDone ? playerParts.footBootMat : playerParts.footMat;
  playerParts.foot2.material = bootsDone ? playerParts.footBootMat : playerParts.footMat;
  playerParts.bootCuff1.visible = bootsDone;
  playerParts.bootCuff2.visible = bootsDone;
  playerParts.axe.scale.setScalar(axeDone ? 1.16 : 1);
  playerParts.axeHead.material = axeDone ? playerParts.axeHeadSharpMat : playerParts.axeHeadMat;
  playerParts.axeGrip.visible = axeDone;
}
// 木が 建てる・雇う・広げる場所や 家・置き場と重なっていたら 外へずらす
// (点は 印の上へ歩くので、木が印を塞ぐと 手が詰まる。乱数のずれでも 重ならないように)
function moveTreeTo(t, nx, nz) {
  t.x = nx; t.z = nz;
  t.group.position.set(nx, 0, nz);
  t.stump.position.set(nx, 0, nz);
  t.sprout.position.set(nx, 0, nz);
}
{
  const keepOut = [
    ...Object.values(pads), ...hirePads, ...expandPads, ...upgradePads,
    { x: DEPOT.x, z: DEPOT.z, r: 2.0 },
    { x: WINDMILL.x, z: WINDMILL.z, r: 1.4 },
  ];
  for (const t of trees) {
    for (const sp of keepOut) {
      const need = sp.r + 0.9;
      const ox = t.x - sp.x, oz = t.z - sp.z;
      const d = Math.hypot(ox, oz);
      if (d < need) {
        const a = d > 0.001 ? Math.atan2(oz, ox) : Math.random() * Math.PI * 2;
        moveTreeTo(t, sp.x + Math.cos(a) * need, sp.z + Math.sin(a) * need);
      }
    }
    // 家 (箱から押し出す)
    {
      const ox = t.x - houseBox.x, oz = t.z - houseBox.z;
      if (Math.abs(ox) < houseBox.hw + 1.0 && Math.abs(oz) < houseBox.hh + 1.0) {
        const px = houseBox.hw + 1.0 - Math.abs(ox);
        const pz = houseBox.hh + 1.0 - Math.abs(oz);
        if (px < pz) moveTreeTo(t, houseBox.x + Math.sign(ox || 1) * (houseBox.hw + 1.0), t.z);
        else moveTreeTo(t, t.x, houseBox.z + Math.sign(oz || 1) * (houseBox.hh + 1.0));
      }
    }
  }
}
// 広げる物の印 (開くまで見えない。建つと消える)
const expandMarks = expandPads.map((p) => {
  const m = makePadMark(p.x, p.z, expandIconFor[p.what] || drawLandIcon);
  m.visible = false; // 店が建ったあと、順番に開く
  return m;
});
// 印は core の柵・拡張・雇うの各場所に後で添える (今回は柵のみ表示)

// ---------- 雇う場所 (最初の 1 つが売れたら開く) ----------
const drawHireIcon = (gg) => {
  gg.fillStyle = '#8a5a30'; // 人
  gg.beginPath(); gg.arc(58, 32, 13, 0, Math.PI * 2); gg.fill();
  gg.fillRect(44, 47, 28, 32);
  gg.fillStyle = '#ffd166'; // お金
  gg.beginPath(); gg.arc(95, 62, 12, 0, Math.PI * 2); gg.fill();
  gg.fillStyle = '#c9962f';
  gg.beginPath(); gg.arc(95, 62, 5, 0, Math.PI * 2); gg.fill();
};
const hireMarks = hirePads.map((p) => {
  const g = makePadMark(p.x, p.z, drawHireIcon);
  g.visible = false; // 売れるまで見えない
  return g;
});

// ---------- 広がる村 (I22) ----------
// 土の道 (曲がりくねった丸斑の連なり)・草の色むら・切り株・石・灯・旗・
// 花の群れ・畑。全部見た目だけ (state に影響しない)。
// 広げる物が建つと、その物の道・灯・旗・花・畑が現れる (refreshVillageDecor)。
function roadTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  g.fillStyle = '#c9a06a';
  g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 130; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    g.fillStyle = Math.random() < 0.5
      ? `rgba(160, 120, 74, ${0.10 + Math.random() * 0.16})`
      : `rgba(222, 192, 142, ${0.08 + Math.random() * 0.12})`;
    g.beginPath();
    g.ellipse(x, y, 2 + Math.random() * 7, 2 + Math.random() * 5, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  // 道の小石と 暗い点 (土の道にもぶちを出す)
  for (let i = 0; i < 34; i++) {
    const x = Math.random() * 128, y = Math.random() * 128;
    const r = 1 + Math.random() * 2;
    g.fillStyle = `rgba(140, 116, 92, ${0.22 + Math.random() * 0.18})`;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(235, 220, 195, 0.3)';
    g.beginPath();
    g.ellipse(x - r * 0.25, y - r * 0.3, r * 0.45, r * 0.35, 0, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 44; i++) {
    g.fillStyle = `rgba(120, 88, 56, ${0.10 + Math.random() * 0.12})`;
    g.beginPath();
    g.arc(Math.random() * 128, Math.random() * 128, 0.7 + Math.random() * 1.2, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// 草の色むら用のやわらかい丸 (ふちが transparent)
function softCircleTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = typeof g.createRadialGradient === 'function'
    ? g.createRadialGradient(64, 64, 8, 64, 64, 62)
    : null;
  if (grad && typeof grad.addColorStop === 'function') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    grad.addColorStop(0.6, 'rgba(255, 255, 255, 0.45)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
  } else {
    g.fillStyle = 'rgba(255, 255, 255, 0.5)'; // 試しの環境 (gradient が無い時)
  }
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// この場所が 家・柵・建てる場所から離れているか (風景の置き場)
function villageSpotFree(x, z, margin = 1.0) {
  if (Math.abs(x - houseBox.x) < houseBox.hw + margin && Math.abs(z - houseBox.z) < houseBox.hh + margin) return false;
  const near = (px, pz, r) => Math.hypot(x - px, z - pz) < r + margin;
  if (near(DEPOT.x, DEPOT.z, 1.8)) return false;
  if (near(WINDMILL.x, WINDMILL.z, 0.9)) return false;
  if (near(HUT.x, HUT.z, 2.0)) return false;
  if (near(KITCHEN.x, KITCHEN.z, 2.0)) return false;
  if (near(KITCHEN_TABLE.x, KITCHEN_TABLE.z, 1.2)) return false;
  if (near(SHOP.x, SHOP.z, 2.2)) return false;
  if (near(SHOP_SHELF.x, SHOP_SHELF.z, 1.2)) return false;
  if (near(SHOP_SHELF2.x, SHOP_SHELF2.z, 1.2)) return false;
  if (near(MEAT_TABLE.x, MEAT_TABLE.z, 1.2)) return false;
  for (const p of [pads.fence, pads.hut, pads.kitchen, pads.shop]) if (near(p.x, p.z, 1.5)) return false;
  for (const p of hirePads) if (near(p.x, p.z, 1.1)) return false;
  for (const p of expandPads) if (near(p.x, p.z, 1.7)) return false;
  for (const p of upgradePads) if (near(p.x, p.z, 1.1)) return false;
  const inBox = (B) => x > B.x0 - margin && x < B.x1 + margin && z > B.z0 - margin && z < B.z1 + margin;
  if (inBox(PEN) || inBox(PEN2) || inBox(PEN3)) return false;
  return true;
}

// --- 土の道: 丸い土の斑をおし overlap させた曲がり道 (1 つの InstancedMesh) ---
const ROAD_MAX = 220;
const roadInst = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 10),
  mat(0xffffff, { map: roadTexture() }),
  ROAD_MAX);
roadInst.receiveShadow = true;
scene.add(roadInst);
const roadRuns = [];
const addRoad = (what, pts, w) => roadRuns.push({ what, pts, w });
// はじめからの道 (家 → 置き場 → 中心 → 柵の出口 / 加工場 / 店 / 客が来る道)
addRoad(null, [[-7, -8.2], [-7, -6.4], [-7, -4.8], [-5.6, -3.6], [-3.4, -2.8], [-1.2, -1.6], [0.2, -0.4]], 2.6);
addRoad(null, [[0.2, -0.4], [1.0, 2.5], [2.2, 5.0], [4.0, 6.8], [6.5, 7.2], [9.0, 7.0], [9.9, 6.7]], 2.3);
addRoad(null, [[0.2, -0.4], [0.6, 2.2], [0.9, 4.8], [-0.4, 7.0], [-1.8, 8.6]], 2.2);
addRoad(null, [[-1.8, 8.6], [0.6, 10.0], [2.8, 11.0], [4.6, 11.8]], 2.2);
addRoad(null, [[4.6, 11.8], [4.6, 13.4], [3.9, 14.8], [3.0, 16.2]], 2.4);
addRoad(null, [[5.0, 13.2]], 4.6); // 店の前の広場
addRoad(null, [[3.4, 13.8]], 3.0);
addRoad(null, [[6.4, 12.9]], 2.8);
// 広げる物が建つと現れる道
addRoad('land:2', [[1.0, -3.5], [4.0, -7.8], [8.0, -8.8], [12.5, -9.0], [16.0, -8.4]], 2.2);
addRoad('pen:2', [[16.5, 8.5], [19.0, 9.0], [21.0, 8.4]], 2.0);
addRoad('kitchen:2', [[-6.0, 7.6], [-9.5, 7.0], [-13.0, 6.4], [-15.2, 6.1]], 2.0);
addRoad('shop:2', [[8.0, 12.6], [10.5, 12.4], [12.6, 12.2]], 2.0);
addRoad('land:3', [[-3.0, -5.6], [-3.6, -8.5], [-4.0, -11.5], [-4.2, -14.0]], 2.2);
addRoad('watermill', [[13.5, -7.2], [17.0, -6.6], [19.5, -5.0], [21.2, -3.6]], 2.0);
addRoad('flowerpath', [[-6.5, -3.4], [-10.0, -4.8], [-13.5, -6.2], [-16.2, -7.3]], 2.0);
addRoad('pen:3', [[-8.0, 11.0], [-13.0, 13.0], [-16.5, 15.5], [-17.5, 18.0], [-20.0, 18.2], [-22.0, 17.6]], 2.0);
addRoad('dish:2', [[4.2, 14.6], [2.6, 15.8], [1.3, 16.7]], 2.0);
const roadItems = [];
for (const run of roadRuns) {
  const pts = run.pts;
  if (pts.length === 1) {
    roadItems.push({ what: run.what, x: pts[0][0], z: pts[0][1], rx: run.w * 0.55, ry: run.w * 0.45, rot: Math.random() * Math.PI });
    continue;
  }
  for (let i = 0; i < pts.length - 1; i++) {
    const ax = pts[i][0], az = pts[i][1];
    const dx = pts[i + 1][0] - ax, dz = pts[i + 1][1] - az;
    const len = Math.hypot(dx, dz);
    const ux = dx / len, uz = dz / len;
    for (let d = 0; d <= len; d += 0.68 + Math.random() * 0.22) {
      const jit = (Math.random() - 0.5) * run.w * 0.28;
      const r = run.w * 0.5 * (0.82 + Math.random() * 0.3);
      roadItems.push({
        what: run.what,
        x: ax + ux * d - uz * jit,
        z: az + uz * d + ux * jit,
        rx: r * (1.05 + Math.random() * 0.25),
        ry: r * (0.78 + Math.random() * 0.2),
        rot: Math.atan2(uz, ux) + (Math.random() - 0.5) * 0.7,
      });
    }
  }
}

// --- 草の色むら (やわらかい丸を_ground よりわずかに上へ) ---
const PATCH_MAX = 48;
const patchInst = new THREE.InstancedMesh(
  new THREE.CircleGeometry(1, 12),
  new THREE.MeshStandardMaterial({ map: softCircleTexture(), transparent: true, depthWrite: false, roughness: 1 }),
  PATCH_MAX);
scene.add(patchInst);
{
  const vd = new THREE.Object3D();
  const patchColors = [0x8fce6a, 0x6fae4d, 0x9cc25e, 0x77b95a, 0x8ac765, 0x679f47];
  let n = 0, guard = 0;
  while (n < PATCH_MAX && guard++ < 600) {
    const a = Math.random() * Math.PI * 2;
    const r = 3 + Math.random() * 19;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (Math.abs(x - houseBox.x) < houseBox.hw + 1 && Math.abs(z - houseBox.z) < houseBox.hh + 1) continue;
    const s = 1.8 + Math.random() * 3.6;
    vd.position.set(x, 0.012, z);
    vd.rotation.set(-Math.PI / 2, 0, Math.random() * Math.PI);
    vd.scale.set(s * (0.8 + Math.random() * 0.5), s, 1);
    vd.updateMatrix();
    patchInst.setMatrixAt(n, vd.matrix);
    patchInst.setColorAt(n, new THREE.Color(patchColors[(Math.random() * patchColors.length) | 0]));
    n++;
  }
  patchInst.count = n;
  patchInst.instanceMatrix.needsUpdate = true;
  if (patchInst.instanceColor) patchInst.instanceColor.needsUpdate = true;
}

// --- 石 (forest のふちがたまり・ばらまき) ---
const STONE_MAX = 48;
const stoneInst = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.3, 0), mat(0xffffff), STONE_MAX);
stoneInst.castShadow = true;
scene.add(stoneInst);
{
  const vd = new THREE.Object3D();
  const stoneColors = [0x9aa0a3, 0xb3b6ae, 0x8b9094, 0xa8a49a];
  const spots = [];
  let guard = 0, clusters = 0;
  while (clusters < 7 && guard++ < 400) {
    const a = Math.random() * Math.PI * 2;
    const r = 10 + Math.random() * 11;
    const cx = Math.cos(a) * r, cz = Math.sin(a) * r;
    if (!villageSpotFree(cx, cz, 1.5)) continue;
    clusters++;
    const n = 4 + ((Math.random() * 3) | 0);
    for (let i = 0; i < n; i++) {
      const px = cx + (Math.random() - 0.5) * 2.6, pz = cz + (Math.random() - 0.5) * 2.6;
      if (villageSpotFree(px, pz, 1.0)) spots.push([px, pz]);
    }
  }
  guard = 0;
  while (spots.length < STONE_MAX && guard++ < 400) {
    const a = Math.random() * Math.PI * 2;
    const r = 8 + Math.random() * 14;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!villageSpotFree(x, z, 1.0)) continue;
    spots.push([x, z]);
  }
  let n = 0;
  for (const [x, z] of spots) {
    if (n >= STONE_MAX) break;
    const s = 0.45 + Math.random() * 1.0;
    const ys = 0.55 + Math.random() * 0.3;
    vd.position.set(x, 0.3 * s * ys * 0.75, z);
    vd.rotation.set(Math.random() * 0.6, Math.random() * Math.PI * 2, Math.random() * 0.6);
    vd.scale.set(s, s * ys, s);
    vd.updateMatrix();
    stoneInst.setMatrixAt(n, vd.matrix);
    stoneInst.setColorAt(n, new THREE.Color(stoneColors[(Math.random() * stoneColors.length) | 0]));
    n++;
  }
  stoneInst.count = n;
  stoneInst.instanceMatrix.needsUpdate = true;
  if (stoneInst.instanceColor) stoneInst.instanceColor.needsUpdate = true;
}

// --- 切り株 (きった木のあとと同じ形を 数こ ばらまく) ---
const STUMP_MAX = 10;
const decoStumpInst = new THREE.InstancedMesh(stumpGeo, stumpMat, STUMP_MAX);
const decoStumpTopInst = new THREE.InstancedMesh(stumpTopGeo, stumpTopMat, STUMP_MAX);
decoStumpInst.castShadow = true;
scene.add(decoStumpInst, decoStumpTopInst);
{
  const vd = new THREE.Object3D();
  let n = 0, guard = 0;
  while (n < STUMP_MAX && guard++ < 400) {
    const a = Math.random() * Math.PI * 2;
    const r = 9 + Math.random() * 13;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (!villageSpotFree(x, z, 1.2)) continue;
    const s = 0.8 + Math.random() * 0.45;
    vd.position.set(x, 0.175 * s, z);
    vd.rotation.set(0, Math.random() * Math.PI * 2, 0);
    vd.scale.setScalar(s);
    vd.updateMatrix();
    decoStumpInst.setMatrixAt(n, vd.matrix);
    vd.position.set(x, 0.365 * s, z);
    vd.updateMatrix();
    decoStumpTopInst.setMatrixAt(n, vd.matrix);
    n++;
  }
  decoStumpInst.count = n;
  decoStumpTopInst.count = n;
  decoStumpInst.instanceMatrix.needsUpdate = true;
  decoStumpTopInst.instanceMatrix.needsUpdate = true;
}

// --- 灯・旗・花の群れ (広げる物ごとに 手できめた場所へ増える) ---
const LANTERN_MAX = 20;
const lanternPostInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.05, 0.07, 1.1, 6), mat(0x7a4f28), LANTERN_MAX);
const lanternGlowInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.16, 8, 6),
  new THREE.MeshStandardMaterial({ color: 0xffe6a8, emissive: 0xffb347, emissiveIntensity: 0.8, roughness: 0.6 }),
  LANTERN_MAX);
lanternPostInst.castShadow = true;
scene.add(lanternPostInst, lanternGlowInst);
const FLAG_MAX = 20;
const flagPoleInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6), mat(0x8a5a30, { map: woodTex }), FLAG_MAX);
const flagClothInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.5, 0.32, 0.03), mat(0xffffff, { map: clothTex }), FLAG_MAX);
flagPoleInst.castShadow = true;
scene.add(flagPoleInst, flagClothInst);
const flagColors = [0xe2704d, 0x2f9e44, 0xffd166, 0x5b8fb0, 0xd95f7e, 0xc9b458, 0x6fc2b0, 0xb08fd9];
const DECOFLOWER_MAX = 56;
const decoFlowerInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.085, 6, 5), mat(0xffffff), DECOFLOWER_MAX);
scene.add(decoFlowerInst);
const decoFlowerColors = [0xff8fa3, 0xffd166, 0xfffef0, 0xc0a5f0, 0xf2a65a];
// 広げる物のそれぞれに 灯・旗・花の群れ (fx/fz は花の群れの中心)
const VILLAGE_DECO = {
  'land:2':     { lanterns: [[16.6, -6.6]], flags: [[19.6, -9.6, 0.6]], flowers: 5, fx: 18, fz: -8 },
  'pen:2':      { lanterns: [[18.6, 9.3]], flags: [[17.3, 0.4, 2.2], [24.6, 0.4, 4.0], [21.0, 7.6, 5.5]], flowers: 4, fx: 20, fz: 4 },
  'kitchen:2':  { lanterns: [[-14.6, 4.8]], flags: [[-17.2, 7.2, 1.2]], flowers: 4, fx: -16, fz: 6 },
  'shop:2':     { lanterns: [[12.6, 11.0], [15.4, 12.9]], flags: [[13.2, 13.2, 3.0]], flowers: 4, fx: 14, fz: 12 },
  'land:3':     { lanterns: [[-5.6, -14.6]], flags: [[-2.6, -17.2, 2.0]], flowers: 5, fx: -4, fz: -16 },
  'watermill':  { lanterns: [[20.9, -3.6]], flags: [[20.8, -0.8, 4.5]], flowers: 3, fx: 22, fz: -2 },
  'flowerpath': { lanterns: [[-15.8, -6.9], [-19.6, -9.2]], flags: [[-16.8, -9.2, 0.8]], flowers: 7, fx: -18, fz: -8 },
  'pen:3':      { lanterns: [[-17.0, 10.6]], flags: [[-25.6, 9.4, 1.5], [-18.4, 9.4, 3.5], [-22.0, 16.6, 5.0]], flowers: 4, fx: -22, fz: 13 },
  'dish:2':     { lanterns: [[-1.2, 16.8], [1.4, 17.4]], flags: [[0.2, 18.6, 2.6]], flowers: 5, fx: 0, fz: 18 },
};
// 花の位置は 読み込み時に 1 回 決める (refresh のたびに揺れないように)
for (const what of Object.keys(VILLAGE_DECO)) {
  const d = VILLAGE_DECO[what];
  d.flowerPts = [];
  for (let i = 0; i < d.flowers; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 1.2 + Math.random() * 2.6;
    d.flowerPts.push({
      x: d.fx + Math.cos(a) * r,
      z: d.fz + Math.sin(a) * r,
      s: 0.8 + Math.random() * 0.6,
      c: (Math.random() * decoFlowerColors.length) | 0,
    });
  }
}
const BASE_LANTERNS = [[-5.1, -5.8], [-8.9, -3.2]]; // 家と置き場のそば (はじめから)

// --- 畑 (森の土地 land:2 / land:3 が建つと 土の畑と 苗が並ぶ) ---
function makeField(x, z, rot) {
  const g = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 3.6), dirtMat);
  soil.rotation.x = -Math.PI / 2;
  soil.position.y = 0.02;
  soil.receiveShadow = true;
  g.add(soil);
  const cropInst = new THREE.InstancedMesh(new THREE.ConeGeometry(0.14, 0.3, 5), mat(0xffffff), 36);
  const vd = new THREE.Object3D();
  const cropColors = [0x5fae4a, 0x6fbf55, 0x8fce6a, 0xf0d98e];
  let n = 0;
  for (let row = 0; row < 4; row++) {
    for (let i = 0; i < 9; i++) {
      const cx = -2.2 + i * 0.55 + (Math.random() - 0.5) * 0.18;
      const cz = -1.2 + row * 0.8 + (Math.random() - 0.5) * 0.18;
      const s = 0.8 + Math.random() * 0.5;
      vd.position.set(cx, 0.15 * s, cz);
      vd.rotation.set(0, Math.random() * Math.PI, 0);
      vd.scale.setScalar(s);
      vd.updateMatrix();
      cropInst.setMatrixAt(n, vd.matrix);
      cropInst.setColorAt(n, new THREE.Color(cropColors[(Math.random() * cropColors.length) | 0]));
      n++;
    }
  }
  cropInst.count = n;
  cropInst.instanceMatrix.needsUpdate = true;
  if (cropInst.instanceColor) cropInst.instanceColor.needsUpdate = true;
  g.add(cropInst);
  g.position.set(x, 0, z);
  g.rotation.y = rot;
  g.visible = false;
  scene.add(g);
  return g;
}
const field1 = makeField(17.5, -12.2, 0.25);   // land:2 の畑
const field2 = makeField(-7.5, -15.5, -0.25);  // land:3 の畑

// 広げる物の done から 村の風景を決める (何度も呼んで同じ結果。見た目だけ)
const vdDummy = new THREE.Object3D();
function refreshVillageDecor() {
  const done = {};
  for (const p of expandPads) if (p.done) done[p.what] = true;
  // 道 (建っていない広げる物の道は 大きさ 0 で隠す)
  let n = 0;
  for (const it of roadItems) {
    const on = !it.what || done[it.what];
    vdDummy.position.set(it.x, 0.02, it.z);
    vdDummy.rotation.set(-Math.PI / 2, 0, it.rot);
    vdDummy.scale.set(on ? it.rx : 0, on ? it.ry : 0, 1);
    vdDummy.updateMatrix();
    roadInst.setMatrixAt(n, vdDummy.matrix);
    n++;
  }
  roadInst.count = n;
  roadInst.instanceMatrix.needsUpdate = true;
  // 灯
  let ln = 0;
  const putLantern = (x, z) => {
    if (ln >= LANTERN_MAX) return;
    vdDummy.rotation.set(0, 0, 0);
    vdDummy.scale.setScalar(1);
    vdDummy.position.set(x, 0.55, z);
    vdDummy.updateMatrix();
    lanternPostInst.setMatrixAt(ln, vdDummy.matrix);
    vdDummy.position.set(x, 1.18, z);
    vdDummy.updateMatrix();
    lanternGlowInst.setMatrixAt(ln, vdDummy.matrix);
    ln++;
  };
  for (const [x, z] of BASE_LANTERNS) putLantern(x, z);
  for (const p of expandPads) {
    const d = VILLAGE_DECO[p.what];
    if (!d || !done[p.what]) continue;
    for (const [x, z] of d.lanterns) putLantern(x, z);
  }
  lanternPostInst.count = ln;
  lanternGlowInst.count = ln;
  lanternPostInst.instanceMatrix.needsUpdate = true;
  lanternGlowInst.instanceMatrix.needsUpdate = true;
  // 旗
  let fn = 0;
  const putFlag = (x, z, a) => {
    if (fn >= FLAG_MAX) return;
    vdDummy.scale.setScalar(1);
    vdDummy.rotation.set(0, 0, 0);
    vdDummy.position.set(x, 0.75, z);
    vdDummy.updateMatrix();
    flagPoleInst.setMatrixAt(fn, vdDummy.matrix);
    vdDummy.position.set(x + Math.cos(a) * 0.27, 1.28, z - Math.sin(a) * 0.27);
    vdDummy.rotation.set(0, -a, 0);
    vdDummy.updateMatrix();
    flagClothInst.setMatrixAt(fn, vdDummy.matrix);
    flagClothInst.setColorAt(fn, new THREE.Color(flagColors[fn % flagColors.length]));
    fn++;
  };
  for (const p of expandPads) {
    const d = VILLAGE_DECO[p.what];
    if (!d || !done[p.what]) continue;
    for (const [x, z, a] of d.flags) putFlag(x, z, a);
  }
  flagPoleInst.count = fn;
  flagClothInst.count = fn;
  flagPoleInst.visible = fn > 0;
  flagClothInst.visible = fn > 0;
  flagPoleInst.instanceMatrix.needsUpdate = true;
  flagClothInst.instanceMatrix.needsUpdate = true;
  if (flagClothInst.instanceColor) flagClothInst.instanceColor.needsUpdate = true;
  // 花の群れ
  let dn = 0;
  for (const p of expandPads) {
    const d = VILLAGE_DECO[p.what];
    if (!d || !done[p.what]) continue;
    for (const f of d.flowerPts) {
      if (dn >= DECOFLOWER_MAX) break;
      vdDummy.position.set(f.x, 0.1, f.z);
      vdDummy.rotation.set(0, 0, 0);
      vdDummy.scale.setScalar(f.s);
      vdDummy.updateMatrix();
      decoFlowerInst.setMatrixAt(dn, vdDummy.matrix);
      decoFlowerInst.setColorAt(dn, new THREE.Color(decoFlowerColors[f.c]));
      dn++;
    }
  }
  decoFlowerInst.count = dn;
  decoFlowerInst.visible = dn > 0;
  decoFlowerInst.instanceMatrix.needsUpdate = true;
  if (decoFlowerInst.instanceColor) decoFlowerInst.instanceColor.needsUpdate = true;
  // 畑
  field1.visible = !!done['land:2'];
  field2.visible = !!done['land:3'];
}
refreshVillageDecor(); // 読み込み時: はじめからの道と 灯・草・石・切り株 だけ

// ---------- 建てる場所の表示 (HTML・印のすぐそば・主人公に重ねない) ----------
// core 4 つと広げる物 8 つの印のそばに「木材 n/要る数・お金 n/要る数」を小さく出す
const padLabelList = [];
if (padLabelsEl) {
  const mkLabel = (p) => {
    const el = document.createElement('div');
    el.className = 'padlabel';
    el.style.display = 'none';
    padLabelsEl.appendChild(el);
    padLabelList.push({ el, p });
  };
  for (const p of [pads.fence, pads.hut, pads.kitchen, pads.shop]) mkLabel(p);
  for (const p of hirePads) mkLabel(p); // 雇う場所も 要る数と今の数の 小さな表示を (RULES)
  for (const p of expandPads) mkLabel(p);
  for (const p of upgradePads) mkLabel(p);
}
const _labelV = new THREE.Vector3();
const _playerV = new THREE.Vector3();
function updatePadLabels() {
  if (!padLabelsEl) return;
  if (state.phase !== 'play') {
    padLabelsEl.classList.add('hidden');
    return;
  }
  padLabelsEl.classList.remove('hidden');
  const W = window.innerWidth || 800, H = window.innerHeight || 450;
  // 主人公の画面の位置 (重ねを避けるため)
  _playerV.set(state.player.x, 1.0, state.player.z);
  if (typeof _playerV.project === 'function') _playerV.project(camera);
  const px = (_playerV.x * 0.5 + 0.5) * W;
  const py = (-_playerV.y * 0.5 + 0.5) * H;
  for (const L of padLabelList) {
    const p = L.p;
    if (!p.open || p.done) { L.el.style.display = 'none'; continue; }
    const txt = (p.needWood > 0 ? '木材 ' + Math.min(p.haveWood, p.needWood) + '/' + p.needWood : '') +
      (p.needMoney > 0 ? (p.needWood > 0 ? '・' : '') + 'お金 ' + Math.min(p.haveMoney, p.needMoney) + '/' + p.needMoney : '');
    if (L.el.textContent !== txt) L.el.textContent = txt;
    // 進捗バー (CSS の --p): 要る木材とお金の 埋まった割合の平均
    let prog = 0, pn = 0;
    if (p.needWood > 0) { prog += Math.min(1, p.haveWood / p.needWood); pn++; }
    if (p.needMoney > 0) { prog += Math.min(1, p.haveMoney / p.needMoney); pn++; }
    const pv = pn > 0 ? (prog / pn).toFixed(2) : '0';
    if (L.lastP !== pv) {
      L.lastP = pv;
      if (L.el.style.setProperty) L.el.style.setProperty('--p', pv);
      else L.el.style['--p'] = pv; // node の 試しの stub 用
    }
    // 印の立て札のそば (印の右上) に投影する
    _labelV.set(p.x + 1.7, 1.6, p.z - 1.7);
    if (typeof _labelV.project !== 'function') { L.el.style.display = 'none'; continue; }
    _labelV.project(camera);
    if (_labelV.z > 1) { L.el.style.display = 'none'; continue; } // カメラの後ろ
    let sx = (_labelV.x * 0.5 + 0.5) * W;
    let sy = (-_labelV.y * 0.5 + 0.5) * H;
    if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) { L.el.style.display = 'none'; continue; }
    // 主人公に重ねない: 近かったら主人公から遠ざける方向へ押す
    let ox = sx - px, oy = sy - py;
    const d = Math.hypot(ox, oy);
    if (d < 84) {
      if (d < 0.001) { ox = 0; oy = -1; }
      else { ox /= d; oy /= d; }
      sx = px + ox * 84;
      sy = py + oy * 84;
    }
    // 画面の中に収める
    sx = Math.max(50, Math.min(W - 50, sx));
    sy = Math.max(16, Math.min(H - 16, sy));
    L.el.style.display = '';
    L.el.style.left = sx.toFixed(0) + 'px';
    L.el.style.top = sy.toFixed(0) + 'px';
  }
}

// ---------- ねらいのガイド (I26: 次にすることを 1 つだけ示す) ----------
// 小さな 3D の矢印 (上下にゆっくり揺れる) と 短い HTML の字。
// 順番: 次の建てる場所 → たまった肉 → できた料理 → 待っている客 → 雇う → 広げる → 木材をおろす。
// 字は主人公と客に重ねない (近い時は 遠ざける方向へ押す)。見た目だけで state は変えない。
const guideEl = document.getElementById('guide-label');
const guideArrow = new THREE.Mesh(
  new THREE.ConeGeometry(0.26, 0.5, 10),
  new THREE.MeshBasicMaterial({ color: 0xffd95e })); // 光るYELLOWの小さな矢印
guideArrow.rotation.x = Math.PI; // 下を向かせる
guideArrow.visible = false;
const guideHalo = new THREE.Mesh(
  new THREE.CircleGeometry(0.6, 20),
  new THREE.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.32, depthWrite: false }));
guideHalo.rotation.x = -Math.PI / 2;
guideHalo.renderOrder = 2;
guideHalo.visible = false;
scene.add(guideArrow);
scene.add(guideHalo);
let guideT = 0;
const GUIDE_PAD_NAMES = { fence: '柵', hut: '小屋', kitchen: '加工場', shop: '店' };
function computeGuide() {
  // 1) 次の建てる場所 (core は 柵→小屋→加工場→店 の順に開く)
  for (const key of ['fence', 'hut', 'kitchen', 'shop']) {
    const p = pads[key];
    if (p.open && !p.done) return { x: p.x, z: p.z, text: '次は ' + GUIDE_PAD_NAMES[key] + 'を建てる' };
  }
  const carryTotal = state.carry.wood + state.carry.meat + state.carry.dish;
  // 2) 柵の出口にたまった肉
  if (pads.fence.done && state.penOut > 0 && carryTotal < state.carryMax) {
    return { x: PEN_EXIT.x, z: PEN_EXIT.z, text: '肉 ×' + state.penOut };
  }
  // 3) 加工場でできて置かれている料理
  if (pads.kitchen.done && state.kitchenOut > 0 && carryTotal < state.carryMax) {
    return { x: pads.kitchen.x, z: pads.kitchen.z, text: '料理 ×' + state.kitchenOut };
  }
  // 4) 店で待っている客
  if (pads.shop.done) {
    let q = 0;
    for (const c of customersArr) if (c.mode !== 'leave') q++;
    if (q > 0) return { x: pads.shop.x, z: pads.shop.z, text: '客 ×' + q };
  }
  // 5) 払える雇う場所
  for (const p of hirePads) {
    if (p.open && !p.done && state.money >= p.needMoney) return { x: p.x, z: p.z, text: '人を雇う' };
  }
  // 6) 払える広げる場所
  for (const p of expandPads) {
    if (p.open && !p.done && state.wood >= p.needWood && state.money >= p.needMoney) {
      return { x: p.x, z: p.z, text: '広げる' };
    }
  }
  // 7) 背中に木材がある時は 置き場へ
  if (state.carry.wood > 0) return { x: DEPOT.x, z: DEPOT.z, text: '木材を おろす' };
  return null;
}
const _guideV = new THREE.Vector3();
const _guideObs = [];
function updateGuide(dt) {
  guideT += dt;
  const g = state.phase === 'play' ? computeGuide() : null;
  if (!g) {
    guideArrow.visible = false;
    guideHalo.visible = false;
    if (guideEl) guideEl.style.display = 'none';
    return;
  }
  // 矢印と光る輪 (主人公が既に行っている所なら隠す。ゆっくり揺れるだけ・明滅ではない)
  const bob = Math.sin(guideT * 2.2) * 0.14;
  const nearPlayer = Math.hypot(state.player.x - g.x, state.player.z - g.z) < 1.3;
  guideArrow.visible = !nearPlayer;
  guideArrow.position.set(g.x, 2.05 + bob, g.z);
  guideHalo.visible = !nearPlayer;
  guideHalo.position.set(g.x, 0.06, g.z);
  // 字 (小さく短く。主人公と客に重ねない)
  if (!guideEl) return;
  if (typeof _guideV.project !== 'function') { guideEl.style.display = 'none'; return; }
  _guideV.set(g.x, 2.9, g.z);
  _guideV.project(camera);
  if (_guideV.z > 1) { guideEl.style.display = 'none'; return; } // カメラの後ろ
  const W = window.innerWidth || 800, H = window.innerHeight || 450;
  let sx = (_guideV.x * 0.5 + 0.5) * W;
  let sy = (-_guideV.y * 0.5 + 0.5) * H;
  if (sx < -60 || sx > W + 60 || sy < -60 || sy > H + 60) { guideEl.style.display = 'none'; return; }
  // 障害物: 主人公 + 客。近かったら 遠ざける方向へ 2 回押す (建てる場所の表示と同じ 84px)
  _guideObs.length = 0;
  _guideObs.push([state.player.x, state.player.z]);
  for (const c of customersArr) _guideObs.push([c.x, c.z]);
  const R = 84;
  for (let pass = 0; pass < 2; pass++) {
    for (const [ox, oz] of _guideObs) {
      _guideV.set(ox, 1.0, oz);
      _guideV.project(camera);
      if (_guideV.z > 1) continue;
      const cx = (_guideV.x * 0.5 + 0.5) * W;
      const cy = (-_guideV.y * 0.5 + 0.5) * H;
      let dx = sx - cx, dy = sy - cy;
      const d = Math.hypot(dx, dy);
      if (d < R) {
        if (d < 0.001) { dx = 0; dy = -1; }
        else { dx /= d; dy /= d; }
        sx = cx + dx * R;
        sy = cy + dy * R;
      }
    }
  }
  // 画面の中に収める
  sx = Math.max(56, Math.min(W - 56, sx));
  sy = Math.max(16, Math.min(H - 16, sy));
  if (guideEl.textContent !== g.text) guideEl.textContent = g.text;
  guideEl.style.display = '';
  guideEl.style.left = sx.toFixed(0) + 'px';
  guideEl.style.top = sy.toFixed(0) + 'px';
}

// ---------- 雇った人 (歩いてそれぞれの仕事をする) ----------
// lumber: 木を切って置き場へ / rancher: 出口の肉を集めて加工場へ /
// cook: 加工場で料理にして店の棚へ / seller: 店で売る
const workersArr = [];
const WORKER_MAX = 12; // 4 種 × 3 人
const workerColors = { lumber: 0xc9722f, rancher: 0x4f86b0, cook: 0xf0d98e, seller: 0xd95f7e };
const workerHatColors = { lumber: 0x8a4a1f, rancher: 0x2f5f80, cook: 0xa89f8d, seller: 0x9e3f58 };
const workerLegColors = { lumber: 0x6e421f, rancher: 0x2e4f66, cook: 0x8f8672, seller: 0x8a3349 };
const workerCargoColors = { lumber: 0xa0713f, rancher: 0xf2a0a0, cook: 0xfff6dd, seller: 0xffd166 };
const workerColObj = {};
for (const k of Object.keys(workerColors)) {
  workerColObj[k] = {
    body: new THREE.Color(workerColors[k]),
    hat: new THREE.Color(workerHatColors[k]),
    leg: new THREE.Color(workerLegColors[k]),
    cargo: new THREE.Color(workerCargoColors[k]),
  };
}
const workerBodyInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.34, 11, 8), mat(0xffffff, { map: clothTex }), WORKER_MAX); // 動物の体 (10,8) と区別できる分割数に
const workerHeadInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.15, 8, 7), mat(0xf7e8c9), WORKER_MAX);
const workerHatInst = new THREE.InstancedMesh(
  new THREE.ConeGeometry(0.24, 0.3, 10), mat(0xffffff, { map: clothTex }), WORKER_MAX);
const workerCargoInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.3, 0.24, 0.26), mat(0xffffff), WORKER_MAX);
// 足 (1 人 2 こ。歩くと交互に出る。主人公の足 (0.11) と大きさが違う)
const workerLegsInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.09, 0.16, 0.12), mat(0xffffff), WORKER_MAX * 2);
// 道具: 柄 (切る人・世話の人・加工する人が共用) + 仕事ごとの頭
const workerToolHandleInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.028, 0.028, 0.42, 6), mat(0x8a5a33, { map: woodTex }), WORKER_MAX);
const workerAxeInst = new THREE.InstancedMesh(
  new THREE.BoxGeometry(0.17, 0.11, 0.05), mat(0xb9c0c8), WORKER_MAX); // 切る人: おの
const workerForkInst = new THREE.InstancedMesh(
  new THREE.ConeGeometry(0.07, 0.24, 6), mat(0xc8cdd4), WORKER_MAX);   // 世話の人: 熊手
const workerLadleInst = new THREE.InstancedMesh(
  new THREE.SphereGeometry(0.08, 8, 6), mat(0xd9dee3), WORKER_MAX);    // 加工する人: お玉
const workerTrayInst = new THREE.InstancedMesh(
  new THREE.CylinderGeometry(0.15, 0.15, 0.035, 10), mat(0xffd166), WORKER_MAX); // 売る人: 盆
workerBodyInst.castShadow = true;
const workerInsts = [workerBodyInst, workerHeadInst, workerHatInst, workerCargoInst,
  workerLegsInst, workerToolHandleInst, workerAxeInst, workerForkInst,
  workerLadleInst, workerTrayInst];
for (const m of workerInsts) {
  m.count = 0;
  m.visible = false; // 雇う前は何も描かない (draw call を積まない)
  scene.add(m);
}
const workerDummy = new THREE.Object3D();
workerDummy.rotation.order = 'YXZ'; // 先に振向いて、それから前かがみ (向きにかがまる)

function spawnWorker(type, x, z) {
  if (workersArr.length >= WORKER_MAX) return;
  workersArr.push({
    type, x, z,
    dir: Math.random() * Math.PI * 2,
    speed: CFG.workerSpeed,
    phase: Math.random() * 6,
    carry: 0,        // lumber: 木材 / rancher: 肉 / cook: 料理
    target: null,    // lumber の切り対象の木
    chopT: 0,
    acc: 0,          // 降ろす・積む・置くためのため
    stuckT: 0, wanderT: 0, wanderDir: 0,
    moving: false,
    working: null,   // 立ち止まって働いている時: chop/unload/gather/place/pickup/sell
    workT: 0,        // 働いている時間の累計 (動きの位相用)
    popT: 0,         // 雇われた瞬間の「ぽん」
  });
}

// 家と木を押し出して滑らせる (主人公と同じ。建物に引っかからない)
function pushOutWorker(w) {
  for (const t of trees) {
    if (t.state === 'stump' || t.state === 'sprout') continue;
    const ox = w.x - t.x, oz = w.z - t.z;
    const d = Math.hypot(ox, oz);
    const min = CFG.treeHitR + 0.3;
    if (d < min && d > 0.0001) {
      w.x = t.x + (ox / d) * min;
      w.z = t.z + (oz / d) * min;
    }
  }
  {
    const ox = w.x - houseBox.x, oz = w.z - houseBox.z;
    const px = houseBox.hw + 0.3 - Math.abs(ox);
    const pz = houseBox.hh + 0.3 - Math.abs(oz);
    if (px > 0 && pz > 0) {
      if (px < pz) w.x = houseBox.x + Math.sign(ox || 1) * (houseBox.hw + 0.3);
      else w.z = houseBox.z + Math.sign(oz || 1) * (houseBox.hh + 0.3);
    }
  }
  const d0 = Math.hypot(w.x, w.z);
  if (d0 > 44) { w.x *= 44 / d0; w.z *= 44 / d0; }
}

// (tx,tz) へ歩く。着いたら true。詰まったら横へそれて抜ける。
function workerStep(w, tx, tz, dt, arriveR = 0.3) {
  const dx = tx - w.x, dz = tz - w.z;
  const d = Math.hypot(dx, dz);
  if (d <= arriveR) { w.moving = false; return true; }
  let vx = dx / d, vz = dz / d;
  if (w.wanderT > 0) {
    w.wanderT -= dt;
    vx += Math.cos(w.wanderDir) * 0.9;
    vz += Math.sin(w.wanderDir) * 0.9;
    const inv = 1 / Math.hypot(vx, vz);
    vx *= inv; vz *= inv;
  }
  const px = w.x, pz = w.z;
  w.x += vx * w.speed * dt;
  w.z += vz * w.speed * dt;
  pushOutWorker(w);
  const moved = Math.hypot(w.x - px, w.z - pz);
  if (moved < w.speed * dt * 0.35) {
    w.stuckT += dt;
    if (w.stuckT > 0.3) {
      w.stuckT = 0;
      w.wanderT = 0.55;
      w.wanderDir = Math.atan2(dz, dx) + (Math.random() < 0.5 ? 1.25 : -1.25);
    }
  } else {
    w.stuckT = 0;
  }
  w.dir = Math.atan2(vx, vz);
  w.moving = true;
  return false;
}

function workerAccumulate(w, rate, dt) {
  w.acc += rate * dt;
  const n = Math.floor(w.acc);
  w.acc -= n;
  return n;
}

function updateLumberWorker(w, dt) {
  const cap = CFG.workerCarryMax;
  // 切り対象を探す (主人公が切っている木と、他の人が予約した木は取らない)
  if (!w.target || w.target.state !== 'grown' || w.target.workerBusy) {
    if (w.target && w.target.state === 'grown') w.target.workerBusy = false;
    w.target = null;
    let best = null, bestD = Infinity;
    for (const t of trees) {
      if (t.state !== 'grown' || t.workerBusy) continue;
      const d = Math.hypot(t.x - w.x, t.z - w.z);
      if (d < bestD) { bestD = d; best = t; }
    }
    if (best) { best.workerBusy = true; w.target = best; }
  }
  if (w.carry >= cap || !w.target) {
    // 置き場へ運ぶ (木が無い時は置き場のそばで待つ)
    const arrived = workerStep(w, DEPOT.x, DEPOT.z, dt, CFG.depotR * 0.7);
    if (arrived && w.carry > 0) {
      w.working = 'unload'; // 立ち止まって降ろす
      let n = workerAccumulate(w, CFG.workerUnloadRate, dt);
      n = Math.min(n, w.carry);
      if (n > 0) {
        w.carry -= n;
        state.wood += n; // 村の木材になる (totals.wood は切る時に数えているので here では増やさない)
        SFX.unload();
        updatePile();
      }
    }
    return;
  }
  const t = w.target;
  const reach = 1.05 * t.s + 0.9;
  const d = Math.hypot(t.x - w.x, t.z - w.z);
  if (d > reach) {
    workerStep(w, t.x, t.z, dt, reach);
    w.chopT = 0;
    return;
  }
  // 切る (おのを振る・木が揺れる・木くずが飛ぶ)
  w.moving = false;
  w.working = 'chop'; // 立ち止まって切る
  w.chopT += dt;
  t.group.rotation.z = Math.sin(state.time * 30) * 0.04;
  t.group.rotation.x = Math.cos(state.time * 26) * 0.03;
  if (Math.random() < dt * 8) spawnChips(t.x, 0.8 + Math.random(), t.z);
  // おのが当たる音 (雇った人が切る時も小さく)
  if (Math.random() < dt * 1.6) SFX.chop();
  if (w.chopT >= CFG.workerChopTime) {
    w.chopT = 0;
    const gain = Math.min(CFG.treeYield, cap - w.carry);
    if (gain > 0) {
      w.carry += gain;
      state.totals.wood += gain;
    }
    t.state = 'falling';
    t.t = 0;
    t.workerBusy = false;
    w.target = null;
    SFX.fall();
    spawnChips(t.x, 1.4, t.z);
  }
}

function updateRancherWorker(w, dt) {
  const cap = CFG.workerCarryMax;
  if (w.carry > 0) {
    // 肉を加工場へ運ぶ (台がいっぱいの時はそばで待つ)
    const k = pads.kitchen;
    const arrived = workerStep(w, k.x, k.z, dt, CFG.padR * 0.8);
    if (arrived && state.kitchenIn < CFG.kitchenInCap) {
      w.working = 'place'; // 立ち止まって肉を置く
      let n = workerAccumulate(w, CFG.meatDepositRate, dt);
      n = Math.min(n, w.carry, CFG.kitchenInCap - state.kitchenIn);
      if (n > 0) { w.carry -= n; state.kitchenIn += n; SFX.unload(); }
    }
    return;
  }
  if (state.penOut > 0) {
    // 柵の出口の肉を集める
    const arrived = workerStep(w, PEN_EXIT.x, PEN_EXIT.z, dt, 1.2);
    if (arrived) {
      w.working = 'gather'; // 立ち止まって肉を集める
      let n = workerAccumulate(w, CFG.meatPickupRate, dt);
      n = Math.min(n, state.penOut, cap - w.carry);
      if (n > 0) {
        state.penOut -= n;
        w.carry += n;
        state.totals.meat += n;
        SFX.load();
        updateMeatItems();
      }
    }
    return;
  }
  // 何もない時: 出口のそばで待つ
  workerStep(w, PEN_EXIT.x + 1.6, PEN_EXIT.z + 1.2, dt, 0.5);
}

function updateCookWorker(w, dt) {
  const k = pads.kitchen;
  const sp = pads.shop;
  if (w.carry > 0) {
    // できた料理を店の棚へ運ぶ
    const arrived = workerStep(w, sp.x, sp.z, dt, CFG.padR * 0.8);
    if (arrived && state.shelf < shelfCapNow) {
      w.working = 'place'; // 立ち止まって棚へ置く
      let n = workerAccumulate(w, CFG.shelfDepositRate, dt);
      n = Math.min(n, w.carry, shelfCapNow - state.shelf);
      if (n > 0) { w.carry -= n; state.shelf += n; SFX.unload(); updateShelfItems(); }
    }
    return;
  }
  // 加工場に立って料理にする。肉がなくなったか、台に料理がたまったら受け取りにいく
  const arrived = workerStep(w, k.x, k.z, dt, CFG.padR * 0.7);
  if (arrived && state.kitchenOut > 0 &&
      (state.kitchenIn === 0 || state.kitchenOut >= 3) && w.carry < 6) {
    w.working = 'pickup'; // かまどの前で立ち止まって受け取る
    let n = workerAccumulate(w, CFG.dishPickupRate, dt);
    n = Math.min(n, state.kitchenOut, 6 - w.carry);
    if (n > 0) {
      state.kitchenOut -= n;
      w.carry += n;
      SFX.load();
      updateDishItems();
    }
  }
}

function updateSellerWorker(w, dt) {
  // 店のそばで売る (売る計算は店の Logic が行う)
  const arrived = workerStep(w, pads.shop.x, pads.shop.z, dt, CFG.padR * 0.6);
  if (arrived) w.working = 'sell'; // 店の台の前で立ち止まって売る
}

function workerAt(type, x, z) {
  for (const w of workersArr) {
    if (w.type !== type) continue;
    if (Math.hypot(w.x - x, w.z - z) < CFG.padR) return true;
  }
  return false;
}

function updateWorkers(dt) {
  let handleN = 0;
  const toolN = { lumber: 0, rancher: 0, cook: 0, seller: 0 };
  for (let i = 0; i < workersArr.length; i++) {
    const w = workersArr[i];
    w.working = null;
    if (w.type === 'lumber') updateLumberWorker(w, dt);
    else if (w.type === 'rancher') updateRancherWorker(w, dt);
    else if (w.type === 'cook') updateCookWorker(w, dt);
    else if (w.type === 'seller') updateSellerWorker(w, dt);
    w.phase += dt * (w.moving ? 9 : 2);
    if (w.working) w.workT += dt; else w.workT = 0;
    if (w.popT >= 0) { w.popT += dt; if (w.popT > 0.45) w.popT = -1; }
    // --- 描画: 仕事ごとに色・帽子・道具・足が違う。立ち止まって働く時は体と道具が動く ---
    const col = workerColObj[w.type];
    const fx = Math.sin(w.dir), fz = Math.cos(w.dir); // 前
    const rx = Math.cos(w.dir), rz = -fx;             // 右
    const hop = w.moving ? Math.abs(Math.sin(w.phase)) * 0.1 : 0;
    const pop = w.popT >= 0 && w.popT < 0.3
      ? 1 + Math.sin((w.popT / 0.3) * Math.PI) * 0.25 : 1;
    // 前かがみ b・道具の角度 a・盆の持ち上げ lift・出し fwd・かき混ぜ stir
    let b = 0, a = 0.45, lift = 0, fwd = 0, stirX = 0, stirZ = 0;
    const wt = w.workT;
    if (w.working === 'chop') {          // おのを振る (0.55 秒に 1 回)
      b = 0.2 + Math.sin(wt * 11.4 - 0.5) * 0.16;
      a = -0.9 + Math.sin(wt * 11.4) * 1.15;
    } else if (w.working === 'unload' || w.working === 'place') { // かがめて置く
      b = 0.5 + Math.sin(wt * 5) * 0.08;
      a = 0.55 + Math.sin(wt * 5) * 0.12;
    } else if (w.working === 'gather') { // かがめて集める (熊手をつつく)
      b = 0.45 + Math.sin(wt * 6) * 0.1;
      a = 2.35 + Math.sin(wt * 6) * 0.45;
    } else if (w.working === 'pickup') { // かまどの前でかき混ぜて受け取る
      b = 0.32 + Math.sin(wt * 5) * 0.06;
      a = 0.55 + Math.sin(wt * 7) * 0.25;
      stirX = Math.sin(wt * 7) * 0.1;
      stirZ = Math.cos(wt * 7) * 0.07;
    } else if (w.working === 'sell') {   // 盆を持ち上げて差し出す
      b = 0.1 + Math.sin(wt * 3) * 0.05;
      lift = (Math.sin(wt * 3) * 0.5 + 0.5) * 0.16;
      fwd = lift * 1.4;
    }
    const sb = Math.sin(b), cb = Math.cos(b);
    // 体 (前かがみになると少し前へ・下がる)
    const bodyX = w.x + fx * 0.1 * b;
    const bodyZ = w.z + fz * 0.1 * b;
    const bodyY = (0.42 + hop) * pop - b * 0.07;
    workerDummy.position.set(bodyX, bodyY, bodyZ);
    workerDummy.rotation.set(b, w.dir, 0);
    workerDummy.scale.set(pop, 1.05 * pop, 0.95 * pop);
    workerDummy.updateMatrix();
    workerBodyInst.setMatrixAt(i, workerDummy.matrix);
    workerBodyInst.setColorAt(i, col.body);
    // 頭と帽子 (前かがみにつれて前へ下がる)
    const upx = fx * sb, upz = fz * sb;
    const headX = bodyX + upx * 0.44, headY = bodyY + cb * 0.44, headZ = bodyZ + upz * 0.44;
    workerDummy.position.set(headX, headY, headZ);
    workerDummy.rotation.set(0, w.dir, 0);
    workerDummy.scale.setScalar(pop);
    workerDummy.updateMatrix();
    workerHeadInst.setMatrixAt(i, workerDummy.matrix);
    workerDummy.position.set(headX + upx * 0.22, headY + cb * 0.22, headZ + upz * 0.22);
    workerDummy.updateMatrix();
    workerHatInst.setMatrixAt(i, workerDummy.matrix);
    workerHatInst.setColorAt(i, col.hat);
    // 足 (歩くと交互に出る。止まるとしまる)
    const swing = w.moving ? Math.sin(w.phase) : 0;
    for (let s = 0; s < 2; s++) {
      const sgn = s === 0 ? 1 : -1;
      const off = swing * 0.15 * sgn;
      workerDummy.position.set(
        w.x + rx * 0.15 * sgn + fx * off,
        0.09 + Math.max(0, swing * sgn) * 0.05,
        w.z + rz * 0.15 * sgn + fz * off);
      workerDummy.rotation.set(0, w.dir, 0);
      workerDummy.scale.set(pop, 0.8 * pop, pop);
      workerDummy.updateMatrix();
      workerLegsInst.setMatrixAt(i * 2 + s, workerDummy.matrix);
      workerLegsInst.setColorAt(i * 2 + s, col.leg);
    }
    // 道具 (仕事ごとに形が違う。売る人は盆だけ持つ)
    if (w.type !== 'seller') {
      const handX = bodyX + upx * 0.26 + rx * 0.27 + stirX;
      const handY = bodyY + cb * 0.26 + 0.02;
      const handZ = bodyZ + upz * 0.26 + rz * 0.27 + stirZ;
      const dvx = fx * Math.sin(a), dvy = Math.cos(a), dvz = fz * Math.sin(a);
      workerDummy.position.set(handX + dvx * 0.21, handY + dvy * 0.21, handZ + dvz * 0.21);
      workerDummy.rotation.set(a, w.dir, 0);
      workerDummy.scale.setScalar(pop);
      workerDummy.updateMatrix();
      workerToolHandleInst.setMatrixAt(handleN, workerDummy.matrix);
      workerDummy.position.set(handX + dvx * 0.44, handY + dvy * 0.44, handZ + dvz * 0.44);
      workerDummy.updateMatrix();
      if (w.type === 'lumber') workerAxeInst.setMatrixAt(toolN.lumber++, workerDummy.matrix);
      else if (w.type === 'rancher') workerForkInst.setMatrixAt(toolN.rancher++, workerDummy.matrix);
      else workerLadleInst.setMatrixAt(toolN.cook++, workerDummy.matrix);
      handleN++;
    } else {
      // 売る人: 盆を前に持つ (売るときに持ち上げて差し出す)
      workerDummy.position.set(
        bodyX + fx * (0.32 + fwd * 0.25),
        bodyY + 0.4 + lift,
        bodyZ + fz * (0.32 + fwd * 0.25));
      workerDummy.rotation.set(0.15, w.dir, 0);
      workerDummy.scale.setScalar(pop);
      workerDummy.updateMatrix();
      workerTrayInst.setMatrixAt(toolN.seller++, workerDummy.matrix);
    }
    // 背中の荷物 (運んでいる時だけ。持ち数が多いと大きく見える)
    if (w.carry > 0) {
      const cs = pop * (0.7 + 0.3 * Math.min(1, w.carry / CFG.workerCarryMax));
      workerDummy.position.set(w.x - fx * 0.34, 0.62 + hop - b * 0.1, w.z - fz * 0.34);
      workerDummy.rotation.set(0, w.dir, 0);
      workerDummy.scale.setScalar(cs);
      workerDummy.updateMatrix();
      workerCargoInst.setMatrixAt(i, workerDummy.matrix);
      workerCargoInst.setColorAt(i, col.cargo);
    } else {
      workerDummy.scale.setScalar(0.001); // 見えないようにする
      workerDummy.position.set(w.x, 0.62, w.z);
      workerDummy.updateMatrix();
      workerCargoInst.setMatrixAt(i, workerDummy.matrix);
    }
  }
  const n = workersArr.length;
  workerBodyInst.count = n;
  workerHeadInst.count = n;
  workerHatInst.count = n;
  workerCargoInst.count = n;
  workerLegsInst.count = n * 2;
  workerToolHandleInst.count = handleN;
  workerAxeInst.count = toolN.lumber;
  workerForkInst.count = toolN.rancher;
  workerLadleInst.count = toolN.cook;
  workerTrayInst.count = toolN.seller;
  const vis = n > 0;
  workerBodyInst.visible = vis;
  workerHeadInst.visible = vis;
  workerHatInst.visible = vis;
  workerCargoInst.visible = vis;
  workerLegsInst.visible = vis;
  workerToolHandleInst.visible = handleN > 0;
  workerAxeInst.visible = toolN.lumber > 0;
  workerForkInst.visible = toolN.rancher > 0;
  workerLadleInst.visible = toolN.cook > 0;
  workerTrayInst.visible = toolN.seller > 0;
  if (vis) {
    for (const m of workerInsts) {
      if (m.visible) m.instanceMatrix.needsUpdate = true;
    }
    if (workerBodyInst.instanceColor) workerBodyInst.instanceColor.needsUpdate = true;
    if (workerHatInst.instanceColor) workerHatInst.instanceColor.needsUpdate = true;
    if (workerLegsInst.instanceColor) workerLegsInst.instanceColor.needsUpdate = true;
    if (workerCargoInst.instanceColor) workerCargoInst.instanceColor.needsUpdate = true;
  }
}

// ---------- 保存 (localStorage) ----------
// 進み具合 (お金・木材・累計・建った物・雇った人・動物・場所の進み) を保存する。
// 実時間で 5 秒ごとと、建った時・雇った時に保存する。
// 開き直して Enter で続きから。タイトルの「はじめから」で保存を消して新しく始める。
// 閉じていた間の分は足さない (time は保存された値からつづかる)。
const SAVE_KEY = 'komorebi-mura-save-v1';
const SAVE_VERSION = 1;

function getStore() {
  try {
    if (typeof localStorage !== 'undefined' && localStorage) return localStorage;
  } catch { /* 保存できない環境では黙ってつづける */ }
  return null;
}

function padSaveData(p) {
  return { open: p.open, haveWood: p.haveWood, needMoney: p.needMoney, haveMoney: p.haveMoney, done: p.done, count: p.count };
}

function saveGame() {
  const st = getStore();
  if (!st) return;
  try {
    const data = {
      v: SAVE_VERSION,
      time: state.time,
      player: { x: state.player.x, z: state.player.z },
      carry: { wood: state.carry.wood, meat: state.carry.meat, dish: state.carry.dish },
      carryMax: state.carryMax,
      wood: state.wood,
      money: state.money,
      animals: state.animals,
      penOut: state.penOut,
      kitchenIn: state.kitchenIn,
      kitchenOut: state.kitchenOut,
      shelf: state.shelf,
      totals: { ...state.totals },
      workers: { ...state.workers },
      pads: {
        core: [pads.fence, pads.hut, pads.kitchen, pads.shop].map(padSaveData),
        hire: hirePads.map(padSaveData),
        expand: expandPads.map(padSaveData),
        upgrade: upgradePads.map(padSaveData),
      },
    };
    st.setItem(SAVE_KEY, JSON.stringify(data));
  } catch { /* 保存できない環境では黙ってつづける */ }
}

function loadSaveData() {
  const st = getStore();
  if (!st) return null;
  try {
    const raw = st.getItem(SAVE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    // 壊れた保存 (配列や文字列など) や 別の版の保存は 無視して 新しく始める
    if (!d || typeof d !== 'object' || Array.isArray(d) || d.v !== SAVE_VERSION) return null;
    return d;
  } catch { return null; }
}

function clearSave() {
  const st = getStore();
  if (!st) return;
  try { st.removeItem(SAVE_KEY); } catch { /* だめでも新しく始められる */ }
}

// 保存データを state に 当てて、見た目も rebuildFromSave で復元する
function applySave(d) {
  const num = (v, dflt) => (typeof v === 'number' && isFinite(v) ? v : dflt);
  // 壊れた保存でも 負の値に ならないように 0 以上にはさむ (回 42)
  const pos = (v, dflt) => Math.max(0, num(v, dflt));
  state.time = pos(d.time, 0);
  state.player.x = num(d.player && d.player.x, 0);
  state.player.z = num(d.player && d.player.z, 6);
  state.carryMax = Math.max(1, num(d.carryMax, CFG.carryMax));
  state.carry.wood = Math.min(state.carryMax, pos(d.carry && d.carry.wood, 0));
  state.carry.meat = Math.min(state.carryMax, pos(d.carry && d.carry.meat, 0));
  state.carry.dish = Math.min(state.carryMax, pos(d.carry && d.carry.dish, 0));
  state.wood = pos(d.wood, 0);
  state.money = pos(d.money, 0);
  state.animals = pos(d.animals, 0);
  state.penOut = pos(d.penOut, 0);
  state.kitchenIn = pos(d.kitchenIn, 0);
  state.kitchenOut = pos(d.kitchenOut, 0);
  state.shelf = pos(d.shelf, 0);
  state.meatTimer = 0; // ためは 0 から (閉じていた間の分は足さない)
  state.cookT = 0;
  state.shopT = 0;
  state.customerT = 0;
  if (d.totals) {
    for (const k of ['wood', 'meat', 'dish', 'sold', 'earned']) {
      state.totals[k] = pos(d.totals[k], 0);
    }
  }
  if (d.workers) {
    for (const k of ['lumber', 'rancher', 'cook', 'seller']) {
      state.workers[k] = Math.min(CFG.workerMax, pos(d.workers[k], 0));
    }
  }
  const applyPads = (list, saved) => {
    if (!Array.isArray(saved)) return;
    list.forEach((p, i) => {
      const s = saved[i];
      if (!s || typeof s !== 'object') return;
      p.open = !!s.open;
      p.haveWood = pos(s.haveWood, 0);
      p.needMoney = pos(s.needMoney, p.needMoney);
      p.haveMoney = pos(s.haveMoney, 0);
      p.done = !!s.done;
      p.count = Math.min(CFG.workerMax, pos(s.count, 0));
    });
  };
  if (d.pads) {
    applyPads([pads.fence, pads.hut, pads.kitchen, pads.shop], d.pads.core);
    applyPads(hirePads, d.pads.hire);
    applyPads(expandPads, d.pads.expand);
    applyPads(upgradePads, d.pads.upgrade);
  }
  rebuildFromSave();
}

// 保存から復元したあとの見た目 (建つ・開く・雇った人・動物・山と台の物)
function rebuildFromSave() {
  fencePadMark.visible = !pads.fence.done;
  fenceGroup.visible = pads.fence.done;
  hutPadMark.visible = pads.hut.open && !pads.hut.done;
  hutGroup.visible = pads.hut.done;
  kitchenPadMark.visible = pads.kitchen.open && !pads.kitchen.done;
  kitchenGroup.visible = pads.kitchen.done;
  kitchenTable.visible = pads.kitchen.done;
  shopPadMark.visible = pads.shop.open && !pads.shop.done;
  shopGroup.visible = pads.shop.done;
  shopShelfTable.visible = pads.shop.done;
  hirePads.forEach((p, i) => { hireMarks[i].visible = p.open && !p.done; });
  // 保険: 店が建っているのに 広げる物が 1 つも 開いていない 保存 (古い版や 壊れた物) は、
  // 未建の 一番最初の物を 開く (「店之后 順番に開く」約束を 続きからでも 守る)
  if (pads.shop.done && !expandPads.some((p) => p.open && !p.done)) {
    const first = expandPads.find((p) => !p.done);
    if (first) first.open = true;
  }
  // 広げる物の印と 見た目・数 (建っている物は現れ、森に木も植わる)
  expandPads.forEach((p, i) => { expandMarks[i].visible = p.open && !p.done; });
  upgradePads.forEach((p, i) => { if (upgradeMarks[i]) upgradeMarks[i].visible = p.open && !p.done; });
  refreshExpansion();
  applyUpgradeLooks(); // 拡張の見た目 (かご・ブーツ・おの) も 続きから 復元する
  // 動物と雇った人 (雇う場所のそばから歩き出す)
  animalsArr.length = 0;
  if (state.animals > 0) spawnAnimals(state.animals);
  workersArr.length = 0;
  hirePads.forEach((p) => {
    const job = p.what.slice(5); // 'hire:lumber' -> 'lumber'
    for (let n = 0; n < state.workers[job]; n++) spawnWorker(job, p.x, p.z);
  });
  updatePile();
  updateMeatItems();
  updateDishItems();
  updateShelfItems();
}

// 「はじめから」: state を新しくして見た目も戻す (保存は呼び出し側で消す)
function resetToNewGame() {
  state.time = 0;
  state.player.x = 0;
  state.player.z = 6;
  state.carry.wood = 0;
  state.carry.meat = 0;
  state.carry.dish = 0;
  state.carryMax = CFG.carryMax;
  state.wood = 0;
  state.money = 0;
  state.animals = 0;
  state.penOut = 0;
  state.meatTimer = 0;
  state.kitchenIn = 0;
  state.kitchenOut = 0;
  state.cookT = 0;
  state.shelf = 0;
  state.shopT = 0;
  state.customerT = 0;
  state.totals = { wood: 0, meat: 0, dish: 0, sold: 0, earned: 0 };
  state.workers = { lumber: 0, rancher: 0, cook: 0, seller: 0 };
  const initPad = (p, open, needWood, needMoney) => {
    p.open = open;
    p.haveWood = 0;
    p.needWood = needWood;
    p.needMoney = needMoney;
    p.haveMoney = 0;
    p.done = false;
    p.count = 0;
  };
  initPad(pads.fence, true, CFG.fenceNeedWood, 0);
  initPad(pads.hut, false, CFG.hutNeedWood, 0);
  initPad(pads.kitchen, false, 16, 0);
  initPad(pads.shop, false, 18, 0);
  hirePads.forEach((p) => { initPad(p, false, 0, CFG.hirePrices[0]); p.armed = true; });
  expandPads.forEach((p) => { initPad(p, false, p.costWood, p.costMoney); p._planted = false; p._groups = null; });
  initPad(upgradePads[0], true, 0, 50);
  initPad(upgradePads[1], true, 0, 40);
  initPad(upgradePads[2], true, 0, 60);
  // 見た目
  workersArr.length = 0;
  animalsArr.length = 0;
  customersArr.length = 0;
  for (const c of chips) scene.remove(c.m);
  chips.length = 0;
  for (const f of flights) scene.remove(f.m);
  flights.length = 0;
  for (const c of coins) scene.remove(c.m);
  coins.length = 0;
  clearDusts();
  clearSmoke(); // けむりは はじめから ないところから
  kitchenCookingNow = false;
  chopTarget = null;
  chopCombo = 0;
  chopComboT = 999;
  unloadBurst = 0;
  unloadBurstT = 99;
  fencePadMark.visible = true;
  fenceGroup.visible = false;
  hutPadMark.visible = false;
  hutGroup.visible = false;
  kitchenPadMark.visible = false;
  kitchenGroup.visible = false;
  kitchenTable.visible = false;
  shopPadMark.visible = false;
  shopGroup.visible = false;
  shopShelfTable.visible = false;
  hireMarks.forEach((m) => { m.visible = false; });
  expandMarks.forEach((m) => { m.visible = false; });
  upgradeMarks.forEach((m) => { m.visible = true; }); // 拡張の印ははじめから見える
  refreshExpansion(); // 森に植えた木を抜き、広げる物の見た目と数を戻す
  applyUpgradeLooks(); // かご・ブーツ・おののはじめの状態にもどす
  moveVel.x = 0;
  moveVel.z = 0;
  fenceStuckT = 0;
  fenceAssist.active = false;
  drag.active = false;
  drag.id = -1;
  drag.x = 0;
  drag.z = 0;
  // 木を全部生え直す
  for (const t of trees) {
    t.state = 'grown';
    t.t = 0;
    t.regrowT = 0;
    t.pulse = 0;
    t._leaved = false;
    t.group.visible = true;
    t.group.rotation.set(0, 0, 0);
    t.group.position.y = 0;
    t.group.scale.set(1, 1, 1);
    t.stump.visible = false;
    t.sprout.visible = false;
    t.sprout.rotation.z = 0;
  }
  updatePile();
  updateMeatItems();
  updateDishItems();
  updateShelfItems();
}

// タイトルの字 (保存があれば「つづきから」と「はじめから」を出す)
function refreshTitle() {
  const has = !!loadSaveData();
  if (titleStartEl) {
    titleStartEl.textContent = has ? 'つづきから' : 'はじめる';
  }
  if (titleFreshEl) {
    if (has) titleFreshEl.classList.remove('hidden');
    else titleFreshEl.classList.add('hidden');
  }
}

// ---------- 入力 ----------
const keys = new Set();
// ドラッグ (マウスや指: 押した所から動かした向きへ、なめらかに動く)
const drag = { active: false, id: -1, sx: 0, sy: 0, x: 0, z: 0 };
const DRAG_DEAD = 12; // この px 以内は動かない (指のすきま)
const DRAG_FULL = 55; // ここまで動かすと全速 (アナログ)
const KEYMAP = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
  ArrowRight: 'right', KeyD: 'right',
};
window.addEventListener('keydown', (e) => {
  SFX.resume(); // ブラウザの決まり (ユーザーの操作で音を開く)
  const k = KEYMAP[e.code];
  if (k) { keys.add(k); e.preventDefault(); }
  if (e.code === 'Enter' || e.code === 'NumpadEnter') {
    if (state.phase === 'title') startGame();
    else if (state.phase === 'paused') resumeGame();
    e.preventDefault();
  }
  if (e.code === 'KeyF' && state.phase === 'title') {
    startFresh();
    e.preventDefault();
  }
  if (e.code === 'KeyM') {
    // 音の消し方 (いつでも)
    SFX.init();
    SFX.toggleMute();
    updateSoundChip();
    updatePauseSoundLabel();
    e.preventDefault();
  }
  if (e.code === 'Escape') {
    if (state.phase === 'play') pauseGame();
    else if (state.phase === 'paused') resumeGame();
  }
});
window.addEventListener('keyup', (e) => {
  const k = KEYMAP[e.code];
  if (k) keys.delete(k);
});
window.addEventListener('pointerdown', (e) => {
  SFX.init();
  SFX.resume();
  if (state.phase === 'title') startGame();
  // ドラッグの開始 (押した所を覚える)
  drag.active = true;
  drag.id = typeof e.pointerId === 'number' ? e.pointerId : -1;
  drag.sx = typeof e.clientX === 'number' ? e.clientX : 0;
  drag.sy = typeof e.clientY === 'number' ? e.clientY : 0;
  drag.x = 0;
  drag.z = 0;
});
window.addEventListener('pointermove', (e) => {
  if (!drag.active) return;
  if (drag.id !== -1 && typeof e.pointerId === 'number' && e.pointerId !== drag.id) return;
  if (typeof e.clientX !== 'number' || typeof e.clientY !== 'number') return;
  const ddx = e.clientX - drag.sx, ddy = e.clientY - drag.sy;
  const d = Math.hypot(ddx, ddy);
  if (d < DRAG_DEAD) { drag.x = 0; drag.z = 0; return; }
  const m = Math.min(1, (d - DRAG_DEAD) / (DRAG_FULL - DRAG_DEAD));
  drag.x = (ddx / d) * m;
  drag.z = (ddy / d) * m; // 画面右 = +x。画面下 = 手前 (+z)
});
function endDrag(e) {
  if (!drag.active) return;
  if (e && typeof e.pointerId === 'number' && drag.id !== -1 && e.pointerId !== drag.id) return;
  drag.active = false;
  drag.id = -1;
  drag.x = 0;
  drag.z = 0;
}
window.addEventListener('pointerup', endDrag);
window.addEventListener('pointercancel', endDrag);
if (titleFreshEl) {
  // 「はじめから」: 保存を消して新しく始める (window のクリックは受け取らない)
  titleFreshEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (state.phase === 'title') startFresh();
  });
}
if (titleStartEl) {
  // 「つづきから / はじめる」ボタン (Enter でも同じ動作)
  titleStartEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    SFX.init();
    SFX.resume();
    if (state.phase === 'title') startGame();
  });
}
if (pauseResumeEl) {
  // 「つづける」ボタン (Esc / Enter でも同じ動作)
  pauseResumeEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    SFX.init();
    SFX.resume();
    resumeGame();
  });
}
if (pauseSoundEl) {
  // 「おと ON/OFF」ボタン (M キーと同じ動作)
  pauseSoundEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    SFX.init();
    SFX.resume();
    SFX.toggleMute();
    updateSoundChip();
    updatePauseSoundLabel();
  });
}
if (pauseToTitleEl) {
  // 「タイトルへ」ボタン (保存してから タイトルにもどる)
  pauseToTitleEl.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    goTitle();
  });
}
// 閉じる前に 1 度保存 (5 秒ごとの保存のすきまをうめる)
window.addEventListener('pagehide', () => {
  if (state.phase !== 'title') saveGame();
});
// タブが 隠れたときも 保存 (スマホでは pagehide が 来ないことがある・回 42)
window.addEventListener('visibilitychange', () => {
  if (state.phase !== 'title' && typeof document !== 'undefined' && document.hidden) saveGame();
});

function startGame() {
  SFX.init();
  SFX.resume();
  const d = loadSaveData();
  if (d) applySave(d); // 保存があれば続きから (閉じていた間の分は足さない)
  leaveTitleScene();
  state.phase = 'play';
  titleEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
}

// ---------- 一時停止 (I30: Esc で 止まる・つづける・タイトルへ) ----------
// 止まると step() が呼ばれないので、時間・客・雇った人・動物・たまる物が 全部止まる。
// 見た目 (演出) も 止まる (updateAmbientLife は タイトルと play のコマでのみ動く)。
function updatePauseSoundLabel() {
  if (!pauseSoundEl) return;
  pauseSoundEl.textContent = SFX.isMuted() ? 'おと OFF (M で ON)' : 'おと ON (M で OFF)';
}
function pauseGame() {
  if (state.phase !== 'play') return;
  state.phase = 'paused';
  saveGame(); // 止まった所から つづきから 始められるように (回 42)
  keys.clear(); // 押しているキーを 忘れる (つづけた時に ずれで 歩き出さない)
  drag.active = false; drag.x = 0; drag.z = 0;
  updatePauseSoundLabel();
  if (pausedEl) pausedEl.classList.remove('hidden');
}
function resumeGame() {
  if (state.phase !== 'paused') return;
  state.phase = 'play';
  if (pausedEl) pausedEl.classList.add('hidden');
}
function goTitle() {
  if (state.phase !== 'paused') return;
  saveGame(); // タイトルへ 戻る前に 保存 («つづきから» が ここから 続く)
  state.phase = 'title';
  if (pausedEl) pausedEl.classList.add('hidden');
  if (hudEl) hudEl.classList.add('hidden');
  if (titleEl) titleEl.classList.remove('hidden');
  refreshTitle();
  spawnTitleCritters(); // タイトルの後ろで 村が うごきなおす
  keys.clear();
  drag.active = false; drag.x = 0; drag.z = 0;
}

function startFresh() {
  SFX.init();
  SFX.resume();
  clearSave();
  resetToNewGame();
  leaveTitleScene();
  state.phase = 'play';
  titleEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
}

// タイトルの演出 (小動物・木の揺れ) を片付けてから遊ぶ
// (けむりは そのまま つづる。遊ぶ画面でも 家の煙突から立ちのぼる)
function leaveTitleScene() {
  clearTitleCritters();
  resetTreeSway();
}

// ---------- 演出 (particle / 飛ぶ物) ----------
const chips = [];   // 木くず
const flights = []; // 飛んでいく木材 (飾り)
// 倒れる演出の 乱数 (自分の種。Math.random の stream を ずらさない — seeded test のため)
const fallRnd = (() => { let s = 987654321; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); })();
const chipGeo = new THREE.BoxGeometry(0.07, 0.07, 0.07);
const chipMat = mat(0xd9b98a);
const flyGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.4, 6);
const flyMat = mat(0xa0713f, { map: woodTex });
// 飛ぶ荷物の形と色 (木材・肉・料理)。降ろす・積む時 1 つずつ弧を描いて飛ぶ
const flyGeoMeat = new THREE.BoxGeometry(0.18, 0.1, 0.14);
const flyMatMeat = mat(0xf2a0a0);
const flyGeoDish = new THREE.CylinderGeometry(0.13, 0.1, 0.05, 10);
const flyMatDish = mat(0xfff6dd);
const flightKinds = {
  wood: { geo: flyGeo, mat: flyMat, spin: 8 },
  meat: { geo: flyGeoMeat, mat: flyMatMeat, spin: 6 },
  dish: { geo: flyGeoDish, mat: flyMatDish, spin: 5 },
};

function spawnChips(x, y, z, count = 3, m = chipMat, spread = 3, up = 2.5, rnd = Math.random) {
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(chipGeo, m);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    chips.push({
      m: mesh,
      vx: (rnd() - 0.5) * spread,
      vy: up * 0.8 + rnd() * up,
      vz: (rnd() - 0.5) * spread,
      life: 0.55,
    });
  }
}

function spawnFlight(from, to, kind = 'wood', delay = 0) {
  const k = flightKinds[kind] || flightKinds.wood;
  const m = new THREE.Mesh(k.geo, k.mat);
  m.castShadow = true;
  m.position.copy(from);
  m.visible = delay <= 0; // 遅らせた物は 飛ぶ まで 隠す (1 つずつ 順番に飛ぶ)
  scene.add(m);
  flights.push({ m, from: from.clone(), to: to.clone(), t: -delay, dur: 0.45, spin: k.spin });
}

// 主人公の 背中の 点 (荷物は ここから 飛び出し、ここへ 着く)
function backPoint(y = 0.9, back = 0.5) {
  const th = player.rotation.y;
  return new THREE.Vector3(
    state.player.x - Math.sin(th) * back,
    y,
    state.player.z - Math.cos(th) * back
  );
}

// 売れた時のお金 (コインが主人公へ飛ぶ。飾り。お金は売れた瞬間に増える)
const coins = [];
const coinGeo = new THREE.CylinderGeometry(0.13, 0.13, 0.05, 10);
const coinMat = mat(0xffd166, { metalness: 0.35, roughness: 0.45, emissive: 0x664400 });
function spawnCoinFlight(from, to, delay = 0) {
  const m = new THREE.Mesh(coinGeo, coinMat);
  m.position.copy(from);
  m.scale.setScalar(0.5); // 小さいコインがだんだん大きくなって飛ぶ
  m.visible = delay <= 0; // 遅らせた物は 飛ぶ まで 隠す (1 つずつ 順番に飛ぶ)
  scene.add(m);
  coins.push({ m, from: from.clone(), to: to.clone(), t: -delay, dur: 0.55 });
}
function spawnCoin(from) {
  spawnCoinFlight(from, new THREE.Vector3(state.player.x, 0.9, state.player.z));
}

// 建つ瞬間の小さな土けむり (飾り。上がって広がるのにようよう薄くなる)
const dusts = [];
const dustGeo = new THREE.SphereGeometry(0.16, 8, 6);
function spawnDust(x, z, count = 6, spread = 1.4, rnd = Math.random) {
  for (let i = 0; i < count; i++) {
    const m = new THREE.Mesh(dustGeo, new THREE.MeshBasicMaterial({
      color: 0xcbb490, transparent: true, opacity: 0.7, depthWrite: false,
    }));
    const a = rnd() * Math.PI * 2;
    const r = rnd() * spread;
    m.position.set(x + Math.cos(a) * r, 0.1 + rnd() * 0.25, z + Math.sin(a) * r);
    m.scale.setScalar(0.55 + rnd() * 0.6);
    scene.add(m);
    // 外へ 広がる 流れ (真ん中から ぽわーん、と 広がる)
    dusts.push({
      m, t: 0, life: 0.65 + rnd() * 0.35, vy: 0.8 + rnd() * 0.7, s0: 0.55 + rnd() * 0.6,
      vx: Math.cos(a) * (0.55 + rnd() * 0.75), vz: Math.sin(a) * (0.55 + rnd() * 0.75),
    });
  }
}
function clearDusts() {
  for (const d of dusts) { scene.remove(d.m); d.m.material.dispose(); }
  dusts.length = 0;
}

function updateEffects(dt) {
  for (let i = chips.length - 1; i >= 0; i--) {
    const c = chips[i];
    c.life -= dt;
    if (c.life <= 0) { scene.remove(c.m); chips.splice(i, 1); continue; }
    c.vy -= 9.8 * dt;
    c.m.position.x += c.vx * dt;
    c.m.position.y += c.vy * dt;
    c.m.position.z += c.vz * dt;
    if (c.m.position.y < 0.04) { c.m.position.y = 0.04; c.vy = 0; c.vx *= 0.8; c.vz *= 0.8; }
    c.m.rotation.x += dt * 6;
    c.m.rotation.y += dt * 5;
  }
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i];
    f.t += dt;
    if (f.t < 0) continue; // まだ 飛ぶ 時間 (1 つずつ 順番に)
    f.m.visible = true;
    const k = Math.min(f.t / f.dur, 1);
    f.m.position.lerpVectors(f.from, f.to, k);
    f.m.position.y += Math.sin(Math.PI * k) * 1.4;
    f.m.rotation.x += dt * (f.spin || 8);
    if (k >= 1) { scene.remove(f.m); flights.splice(i, 1); }
  }
  for (let i = coins.length - 1; i >= 0; i--) {
    const c = coins[i];
    c.t += dt;
    if (c.t < 0) continue; // まだ 飛ぶ 時間 (1 つずつ 順番に)
    c.m.visible = true;
    const k = Math.min(c.t / c.dur, 1);
    c.m.position.lerpVectors(c.from, c.to, k);
    c.m.position.y += Math.sin(Math.PI * k) * 1.6;
    c.m.rotation.x += dt * 10;
    c.m.rotation.y += dt * 12;
    c.m.scale.setScalar(Math.min(1, 0.5 + k * 2.5));
    if (k >= 1) { scene.remove(c.m); coins.splice(i, 1); }
  }
  for (let i = dusts.length - 1; i >= 0; i--) {
    const d = dusts[i];
    d.t += dt;
    const k = d.t / d.life;
    if (k >= 1) { scene.remove(d.m); d.m.material.dispose(); dusts.splice(i, 1); continue; }
    d.m.position.y += d.vy * dt;
    d.m.position.x += d.vx * dt; // 外へ 広がる
    d.m.position.z += d.vz * dt;
    const slow = Math.exp(-2.0 * dt); // 流れは しだいに おさまる
    d.vx *= slow; d.vz *= slow;
    d.m.scale.setScalar(d.s0 * (1 + k * 1.7)); // 広がる
    d.m.material.opacity = 0.7 * (1 - k);      // ようよう薄くなる
  }
}

// ---------- bench 用の歩いている物 (InstancedMesh でまとめる) ----------
const critters = [];
const CRITTER_MAX = 260;
const critterColors = [0xf2a65a, 0x8fbf6f, 0x7fb2d9, 0xd98fa8, 0xc9b458];
let critterInst = null;
const critterDummy = new THREE.Object3D();
function spawnCritter() {
  if (critters.length >= CRITTER_MAX) return;
  const a = Math.random() * Math.PI * 2;
  const r = 4 + Math.random() * 12;
  const i = critters.length;
  critters.push({
    x: Math.cos(a) * r, z: Math.sin(a) * r, y: 0,
    dir: Math.random() * Math.PI * 2,
    speed: 1.2 + Math.random() * 0.8,
    phase: Math.random() * 6,
    turnT: 0,
  });
  if (!critterInst) {
    // 客の体 (0.3,10,8) と区別できる大きさに (bench の飾り物)
    const geo = new THREE.SphereGeometry(0.29, 9, 7);
    critterInst = new THREE.InstancedMesh(geo, mat(0xffffff), CRITTER_MAX);
    critterInst.castShadow = true;
    critterInst.count = 0;
    scene.add(critterInst);
  }
  critterInst.setColorAt(i, new THREE.Color(critterColors[i % critterColors.length]));
  if (critterInst.instanceColor) critterInst.instanceColor.needsUpdate = true;
}

// ---------- step: 全部の計算 ----------
let walkPhase = 0;
let playerFacing = 0;
const moveVel = { x: 0, z: 0 }; // 主人公の速さ (なめらかな加速と止まり)
const fenceAssist = { active: false, until: 0 }; // 柵に長くはさんだ時の通り抜け
let fenceStuckT = 0;
let unloadAcc = 0;
let feedAcc = 0;
let expandFeedAcc = 0;   // 広げる場所への 木材の供給 (こま/秒)
let expandMoneyAcc = 0;  // 広げる場所への お金の供給 (こま/秒)
let meatPickAcc = 0;
let meatDropAcc = 0;
let dishPickAcc = 0;
// 加工場が 今 料理になっているか (見た目だけ: 煙突のけむり・台の湯気・ジャーの音)
let kitchenCookingNow = false;
let shelfDropAcc = 0;
let chopTarget = null;
let chopPrevP = 0;      // おのの振り cycle の前の位相 (当たる瞬間の検出用)
// 気持ちよさ: 続けて切るとすこし速くなる (窓以内に木をたおすと コンボ +1)
let chopCombo = 0;
let chopComboT = 999;   // 最後の伐採からの秒数
// 気持ちよさ: まとめて降ろすと音が上がる (窓内の降ろし数)
let unloadBurst = 0;
let unloadBurstT = 99;
const CHOP_SWING = 0.5; // おを 1 回振る秒数 (chopTime 1.0 でおのが 2 回当たる)
const pops = []; // 建つ瞬間の「ぽん」 (下から弾む)
let camDistScale = 1;

// ---------- 広げる物: 木を植える・木を消す・数と見た目 ----------
// 森の土地 (land:2 / land:3) に植える木のずれ (建てる場所のまわり)
const LAND_OFFSETS = {
  'land:2': [[-2.8, 2.2], [2.6, -2.4], [2.8, 2.8], [-2.4, -2.6]],
  'land:3': [[-2.6, -2.4], [2.4, -2.8], [-3.0, 2.2], [2.8, 2.4]],
};
function plantLandTrees(p) {
  if (p._planted) return;
  p._planted = true;
  p._groups = [];
  const offs = LAND_OFFSETS[p.what] || [];
  for (const [dx, dz] of offs) {
    const t = placeTree(p.x + dx + (Math.random() - 0.5), p.z + dz + (Math.random() - 0.5));
    t.planted = true;
    t.landOf = p.what;
    p._groups.push(t.group);
  }
}
function removeLandTrees(p) {
  if (!p._planted) return;
  p._planted = false;
  for (const t of trees.slice()) {
    if (t.planted && t.landOf === p.what) removeTree(t);
  }
  p._groups = null;
}
// 柵のなかの木を消す (動物が歩く場所をあける)
function clearTreesInBox(B) {
  const m = 1.2;
  for (const t of trees.slice()) {
    if (t.x > B.x0 - m && t.x < B.x1 + m && t.z > B.z0 - m && t.z < B.z1 + m) {
      removeTree(t);
    }
  }
}
function clearPen2Trees() { clearTreesInBox(PEN2); }
function clearPen3Trees() { clearTreesInBox(PEN3); }
// 広げる物と拡張の 「数と見た目」 を pad の done から決める (何度も呼んで同じ結果)
function refreshExpansion() {
  const isDone = (what) => expandPads.some((p) => p.what === what && p.done);
  const doneCount = expandPads.filter((p) => p.done).length;
  // 水車が建つと 加工がさらに速くなる (大きなかまどと重なる)
  cookTimeNow = (isDone('kitchen:2') ? CFG.cookTime2 : CFG.cookTime) *
    (isDone('watermill') ? CFG.millCookFactor : 1);
  shelfCapNow = isDone('shop:2') ? CFG.shelfCap2 : CFG.shelfCap;
  // 花畑の道が建つと 客が増える (間隔が狭くなって 列も 2 人増える)
  customerEveryNow = (isDone('shop:2') ? CFG.customerEvery2 : CFG.customerSpawnEvery) *
    (isDone('flowerpath') ? CFG.flowerEvery2 : 1);
  queueCapNow = CFG.queueMax + (isDone('flowerpath') ? CFG.flowerQueueBonus : 0);
  regrowNow = isDone('watermill') ? CFG.regrow2 : CFG.treeRegrow;
  // 広げるほど値段が上がる (建つたびに +1。新しい料理でさらに +2)
  priceBonusNow = doneCount * CFG.pricePerExpand + (isDone('dish:2') ? CFG.priceBonus2 : 0);
  walkSpeedNow = upgradePads.some((p) => p.what === 'boots' && p.done) ? CFG.bootsSpeed : CFG.walkSpeed;
  chopMulNow = upgradePads.some((p) => p.what === 'axe:2' && p.done) ? CFG.axeChopMul : 1;
  fence2Group.visible = isDone('pen:2');
  fence3Group.visible = isDone('pen:3');
  stoveGroup.visible = isDone('kitchen:2');
  shelf2Table.visible = isDone('shop:2');
  millGroup.visible = isDone('watermill');
  millPond.visible = isDone('watermill');
  flowerPathGroup.visible = isDone('flowerpath');
  updatePlateColors();
  // 森の土地: 建っていれば植え、建っていなければ消す (はじめからのため)
  for (const what of ['land:2', 'land:3']) {
    const p = expandPads.find((q) => q.what === what);
    if (p.done && !p._planted) plantLandTrees(p);
    else if (!p.done && p._planted) removeLandTrees(p);
  }
  if (isDone('pen:2')) clearPen2Trees();
  if (isDone('pen:3')) clearPen3Trees();
  refreshVillageDecor(); // 村の風景 (道・灯・旗・花・畑)
}
// 広げる物が建つ瞬間に 「ぽん」と弾む物
function expansionPopGroup(p) {
  if (p.what === 'pen:2') return fence2Group;
  if (p.what === 'pen:3') return fence3Group;
  if (p.what === 'kitchen:2') return stoveGroup;
  if (p.what === 'shop:2') return shelf2Table;
  if (p.what === 'watermill') return millGroup;
  if (p.what === 'flowerpath') return flowerPathGroup;
  if (p.what === 'dish:2') return shopGroup;
  return null; // 森の土地は木そのものを弾ませる (completePad で処理)
}

// 建つ瞬間の 足回りの土けむり (四つ角に 小さい ひとくず)
function footprintDust(p, r = 1.1) {
  spawnDust(p.x - r, p.z - r, 2, 0.4);
  spawnDust(p.x + r, p.z - r, 2, 0.4);
  spawnDust(p.x - r, p.z + r, 2, 0.4);
  spawnDust(p.x + r, p.z + r, 2, 0.4);
}

// 建てる場所が完成したとき (見た目とあわせて開く物を変える)
function completePad(p) {
  p.done = true;
  p.count = 1;
  SFX.build(); // 建つ「ぽん」の音
  spawnDust(p.x, p.z, 8, 1.7); // 建つ瞬間の小さな土けむり
  if (p === pads.fence) {
    // 柵は区画の四つ角にも けむりをたてる
    spawnDust(PEN.x0, PEN.z0, 3, 0.8);
    spawnDust(PEN.x1, PEN.z0, 3, 0.8);
    spawnDust(PEN.x0, PEN.z1, 3, 0.8);
    spawnDust(PEN.x1, PEN.z1, 3, 0.8);
    fencePadMark.visible = false;
    fenceGroup.visible = true;
    pops.push({ g: fenceGroup, t: 0 }); // 柵は 縦のみ (子のが 広い範囲に あるので)
    pads.hut.open = true; // 柵ができたら動物の小屋の建てる場所を開く
    hutPadMark.visible = true;
  } else if (p === pads.hut) {
    hutPadMark.visible = false;
    hutGroup.visible = true;
    pops.push({ g: hutGroup, t: 0, xz: true });
    footprintDust(p); // 足回りの四つ角にも 土けむり
    spawnAnimals(CFG.animalsPerHut);
    pads.kitchen.open = true; // 小屋ができたら加工場の建てる場所を開く
    kitchenPadMark.visible = true;
  } else if (p === pads.kitchen) {
    kitchenPadMark.visible = false;
    kitchenGroup.visible = true;
    kitchenTable.visible = true;
    pops.push({ g: kitchenGroup, t: 0, xz: true });
    footprintDust(p);
    pads.shop.open = true; // 加工場ができたら店の建てる場所を開く
    shopPadMark.visible = true;
  } else if (p === pads.shop) {
    shopPadMark.visible = false;
    shopGroup.visible = true;
    shopShelfTable.visible = true;
    pops.push({ g: shopGroup, t: 0, xz: true });
    footprintDust(p);
    // 店ができたら、広げる物を 1 つ目に開く (あとは順番に)
    if (expandPads.length > 0) {
      expandPads[0].open = true;
      if (expandMarks[0]) expandMarks[0].visible = true;
    }
  } else if (p.group === 'expand') {
    const idx = expandPads.indexOf(p);
    if (idx >= 0 && expandMarks[idx]) expandMarks[idx].visible = false;
    if (p.what === 'pen:2') spawnPen2Animals(); // 新しい動物 3 匹
    if (p.what === 'pen:3') spawnPen3Animals(); // もっと新しい動物 3 匹
    if (p.what === 'pen:2' || p.what === 'pen:3') updateMeatItems(); // 肉の上限 +3 と 台の再レイアウト
    refreshExpansion(); // 見た目と数を更新 (森に木を植えるなど)
    // 森の土地は植えた木を 1 本ずつ弾ませる
    if (p.what === 'land:2' || p.what === 'land:3') {
      for (const g of p._groups || []) pops.push({ g, t: 0, xz: true }); // 木は 足元に原点
    } else {
      const g = expansionPopGroup(p);
      // 柵 (fence2/3) は 縦のみ。ほかは 足元に原点なので 縦つぶれも 付く
      if (g) pops.push({ g, t: 0, xz: g !== fence2Group && g !== fence3Group });
    }
    // 次の広げる物を開く
    const next = expandPads[idx + 1];
    if (next && !next.done) {
      next.open = true;
      const ni = idx + 1;
      if (expandMarks[ni]) expandMarks[ni].visible = true;
    }
  }
  refreshVillageDecor(); // 村の風景 (広げる物ごとの 道・灯・旗・花・畑)
  saveGame(); // 建った時に保存
}

function step(dt) {
  if (state.phase !== 'play') return;
  state.time += dt;

  // --- 音楽 (実時間の時計で鳴らす。村が広がると楽器が増える) ---
  // level = 建っている core の建物 + 広げる物の数 (見た目と同じ決まりで state は変えない)
  {
    let mLevel = 0;
    for (const p of Object.values(pads)) if (p.done) mLevel++;
    for (const p of expandPads) if (p.done) mLevel++;
    MUSIC.update(mLevel);
  }

  // --- 歩く (なめらかな加速と止まり。矢印/WASD か ドラッグ) ---
  const startX = state.player.x, startZ = state.player.z;
  let inX = 0, inZ = 0;
  if (drag.active && (drag.x !== 0 || drag.z !== 0)) {
    inX = drag.x; inZ = drag.z; // 押した所からの向き (アナログ)
  } else {
    if (keys.has('right')) inX += 1;
    if (keys.has('left')) inX -= 1;
    if (keys.has('down')) inZ += 1;
    if (keys.has('up')) inZ -= 1;
  }
  const inLen = Math.hypot(inX, inZ);
  const speed = walkSpeedNow * (state.carry.wood > 0 ? 0.92 : 1);
  let tvx = 0, tvz = 0;
  if (inLen > 0.001) {
    const m = Math.min(1, inLen);
    tvx = (inX / inLen) * speed * m;
    tvz = (inZ / inLen) * speed * m;
  }
  // 速さは目标になめらかに追いつく (押している間だけ加速。離すとしずかに止まる)
  const kk = (tvx !== 0 || tvz !== 0) ? CFG.moveAccel : CFG.moveDecel;
  const kf = 1 - Math.exp(-kk * dt);
  moveVel.x += (tvx - moveVel.x) * kf;
  moveVel.z += (tvz - moveVel.z) * kf;
  if (tvx === 0 && tvz === 0 && Math.hypot(moveVel.x, moveVel.z) < 0.05) {
    moveVel.x = 0; moveVel.z = 0;
  }
  state.player.x += moveVel.x * dt;
  state.player.z += moveVel.z * dt;
  const speedMag = Math.hypot(moveVel.x, moveVel.z);
  const moving = speedMag > 0.3;
  if (moving) {
    walkPhase += dt * speedMag * 2.2;
    const target = Math.atan2(moveVel.x, moveVel.z);
    let d = target - playerFacing;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    playerFacing += d * Math.min(1, dt * 12);
  } else {
    walkPhase += dt * 1.5; // のどかな呼吸
  }

  // 木との当たり (押し出して滑らせる)
  for (const t of trees) {
    if (t.state === 'stump' || t.state === 'sprout') continue;
    const ox = state.player.x - t.x, oz = state.player.z - t.z;
    const d = Math.hypot(ox, oz);
    const min = CFG.treeHitR + 0.35;
    if (d < min && d > 0.0001) {
      state.player.x = t.x + (ox / d) * min;
      state.player.z = t.z + (oz / d) * min;
    }
  }
  // 家の当たり (箱から押し出し)
  {
    const ox = state.player.x - houseBox.x, oz = state.player.z - houseBox.z;
    const px = houseBox.hw + 0.35 - Math.abs(ox);
    const pz = houseBox.hh + 0.35 - Math.abs(oz);
    if (px > 0 && pz > 0) {
      if (px < pz) state.player.x = houseBox.x + Math.sign(ox || 1) * (houseBox.hw + 0.35);
      else state.player.z = houseBox.z + Math.sign(oz || 1) * (houseBox.hh + 0.35);
    }
  }
  // 風車の柱の当たり (押し出して滑らせる)
  {
    const ox = state.player.x - WINDMILL.x, oz = state.player.z - WINDMILL.z;
    const d = Math.hypot(ox, oz);
    const min = 0.55;
    if (d < min && d > 0.0001) {
      state.player.x = WINDMILL.x + (ox / d) * min;
      state.player.z = WINDMILL.z + (oz / d) * min;
    }
  }
  // 柵の当たり (建った後。押し出して滑らせる。長くはさんで動けなくなったら
  // しばらく通り抜けて、引っかかって止まらない)
  if (fenceAssist.active && state.time >= fenceAssist.until && !playerNearFence()) {
    fenceAssist.active = false;
    fenceStuckT = 0;
  }
  let fenceHit = false;
  if (!fenceAssist.active) {
    if (pads.fence.done) for (const s of FENCE_SEGS) fenceHit = pushOutFence(s) || fenceHit;
    if (pen2Pad.done) for (const s of FENCE2_SEGS) fenceHit = pushOutFence(s) || fenceHit;
    if (pen3Pad.done) for (const s of FENCE3_SEGS) fenceHit = pushOutFence(s) || fenceHit;
  }
  {
    const netMoved = Math.hypot(state.player.x - startX, state.player.z - startZ);
    if (fenceHit && speedMag > 0.8 && netMoved < speedMag * dt * 0.35) {
      fenceStuckT += dt; // 柵に押し当ててほとんど動いていない
      if (fenceStuckT > 1.6) {
        fenceAssist.active = true;
        fenceAssist.until = state.time + 2.0;
        fenceStuckT = 0;
      }
    } else if (!fenceHit) {
      fenceStuckT = Math.max(0, fenceStuckT - dt * 2);
    }
  }
  // 空き地の外に出ない
  {
    const d = Math.hypot(state.player.x, state.player.z);
    if (d > 46) {
      state.player.x *= 46 / d;
      state.player.z *= 46 / d;
    }
  }

  player.position.set(state.player.x, 0, state.player.z);
  player.rotation.y = playerFacing;
  // はずみ
  const bounce = moving ? Math.abs(Math.sin(walkPhase)) * 0.12 : Math.sin(walkPhase) * 0.02;
  playerParts.body.position.y = 0.52 + bounce;
  // はずむと 体が つぶれて びよーん (スクワッシュ&ストレッチ。歩くと 一目で 分かる)
  const sq = bounce / 0.12;
  playerParts.body.scale.set(1 - sq * 0.07, 1.08 * (1 + sq * 0.16), 0.95 * (1 - sq * 0.04));
  playerParts.hat.position.y = 1.12 + bounce * 1.2;
  // 帽子は 歩くと 少し 傾いて 揺れる (止まると しまる)
  playerParts.hat.rotation.z = moving ? Math.sin(walkPhase * 0.5) * 0.07 : 0;
  playerParts.hat.rotation.x = moving ? 0.05 : 0;
  // 足 (歩くと交互に出る。止まるとしまる)
  const footSwing = moving ? Math.sin(walkPhase) * 0.16 : 0;
  playerParts.foot1.position.z = footSwing;
  playerParts.foot2.position.z = -footSwing;
  playerParts.foot1.position.y = 0.1 + Math.max(0, footSwing) * 0.4;
  playerParts.foot2.position.y = 0.1 + Math.max(0, -footSwing) * 0.4;
  // マフラーのしっぽ (少し遅れて揺れる)
  playerParts.scarfTail.rotation.x = moving
    ? Math.sin(walkPhase - 0.7) * 0.4
    : Math.sin(walkPhase) * 0.08;

  // 背中の荷物 (木材→肉→料理の 1 山。1 つずつ積み上がり、歩くと少し遅れて揺れる)
  updateBackCargo(dt, moving, bounce);

  // --- 木を切る ---
  let nearest = null, nearestD = Infinity;
  for (const t of trees) {
    if (t.state !== 'grown' || t.workerBusy) continue; // 雇った人が予約した木は取らない
    const d = Math.hypot(state.player.x - t.x, state.player.z - t.z);
    if (d < nearestD) { nearestD = d; nearest = t; }
  }
  const inReach = nearest && nearestD < 1.05 * nearest.s + 1.5;
  const carryTotal = () => state.carry.wood + state.carry.meat + state.carry.dish;
  const carryFull = carryTotal() >= state.carryMax;

  // コンボのしずまる (しばらく切らないと もどる)
  chopComboT += dt;
  if (chopComboT > CFG.chopComboWindow) chopCombo = 0;

  // 切り対象の解除 (離れた・いっぱいです)
  if (chopTarget) {
    const d = Math.hypot(state.player.x - chopTarget.x, state.player.z - chopTarget.z);
    const valid = chopTarget.state === 'chopping' && d < 1.05 * chopTarget.s + 1.5 && !carryFull;
    if (!valid) {
      chopTarget.state = 'grown';
      chopTarget.t = 0;
      chopTarget.shake = 0;
      chopTarget.pulse = 0;
      chopTarget.group.rotation.set(0, 0, 0);
      chopTarget.group.scale.set(1, 1, 1);
      chopTarget = null;
      chopPrevP = 0;
    }
  }
  if (!chopTarget && nearest && inReach && !carryFull) {
    chopTarget = nearest;
    chopTarget.state = 'chopping';
    chopTarget.t = 0;
    chopTarget.shake = 0;
    chopPrevP = 0;
  }
  if (chopTarget) {
    chopTarget.t += dt;
    // おのを振る (かざげる → したりで振る → もどす。1 サイクル 0.5 秒。鋭いおでは同じ速さで振れる)
    const swing = CHOP_SWING * chopMulNow;
    const p = (chopTarget.t % swing) / swing;
    let ax;
    if (p < 0.45) {
      const u = p / 0.45; // かざげる (はじめは速く、上がるとおそく)
      ax = 0.15 + (-2.0 - 0.15) * (1 - (1 - u) * (1 - u));
    } else if (p < 0.62) {
      const u = (p - 0.45) / 0.17; // したりで振る (だんだん速く)
      ax = -2.0 + (1.2 + 2.0) * u * u;
    } else {
      const u = (p - 0.62) / 0.38; // もどす
      const e = 1 - (1 - u) * (1 - u);
      ax = 1.2 + (0.15 - 1.2) * e;
    }
    playerParts.axe.rotation.x = ax;
    // おのが当たる瞬間: 木ががたっと揺れて、木くずと葉が飛ぶ
    if (chopPrevP < 0.62 && p >= 0.62) {
      SFX.chop();
      chopTarget.shake = 1;
      chopTarget.pulse = 1; // おのが当たった びよん (幹が つぶれて もどる)
      const hx = chopTarget.x + (state.player.x - chopTarget.x) * 0.25;
      const hz = chopTarget.z + (state.player.z - chopTarget.z) * 0.25;
      spawnChips(hx, 0.8 + Math.random() * 0.4, hz, 4, chipMat, 3.4);
      spawnChips(hx, 1.3 + Math.random() * 0.5, hz, 2, chopTarget.golden ? goldLeafMats[0] : chopTarget.leafMat, 2.6);
    }
    chopPrevP = p;
    // 揺れ (いつもは小さく、おのが当たると大きくなってしずまる)
    chopTarget.shake = Math.max(0, chopTarget.shake - dt * 2.5);
    const amp = 0.02 + chopTarget.shake * 0.075;
    chopTarget.group.rotation.z = Math.sin(state.time * 34) * amp;
    chopTarget.group.rotation.x = Math.cos(state.time * 29) * amp * 0.6;
    // 当たった瞬間の つぶれ (縦に びよーん。しだいに もどす)
    chopTarget.pulse = Math.max(0, chopTarget.pulse - dt * 3.5);
    const pu = chopTarget.pulse;
    chopTarget.group.scale.set(1 + pu * 0.05, 1 - pu * 0.08, 1 + pu * 0.05);
    // 続けて切ていると すこし速くなる (コンボ 5 段までで 20% 速い。鋭いおではだいたい 3 割速い)
    const effChop = CFG.chopTime * chopMulNow * (1 - Math.min(chopCombo, CFG.chopComboMax) * CFG.chopComboStep);
    if (chopTarget.t >= effChop) {
      // 切れた! (背中の合計数を超えないように。金色の木は 木材が多い)
      const yieldN = chopTarget.golden ? CFG.goldenYield : CFG.treeYield;
      const gain = Math.min(yieldN, state.carryMax - carryTotal());
      if (gain > 0) {
        state.carry.wood += gain;
        state.totals.wood += gain;
      }
      const fell = chopTarget;
      fell.state = 'falling';
      fell.t = 0;
      fell.shake = 0;
      fell.pulse = 0;
      fell._leaved = false;
      fell.group.scale.set(1, 1, 1);
      // コンボ +1 (窓以内に前の木を切っていれば 続く)
      chopCombo = chopComboT <= CFG.chopComboWindow ? chopCombo + 1 : 1;
      chopComboT = 0;
      SFX.fall();
      chopTarget = null;
      chopPrevP = 0;
      spawnChips(fell.x, 1.4, fell.z, 5, chipMat, 4);
      spawnChips(fell.x, 1.9, fell.z, 4, fell.golden ? goldLeafMats[0] : fell.leafMat, 3.4);
    }
  } else {
    playerParts.axe.rotation.x *= Math.max(0, 1 - dt * 8);
  }

  // 木の状態変化
  for (const t of trees) {
    if (t.state === 'falling') {
      t.t += dt;
      const T1 = 0.12, T2 = 0.55; // ぎいっ (逆側に 傾く) → 倒れる
      // 倒れる途中に 葉が 少し舞う (1 度だけ)。乱数は fallRnd (Math.random の stream を ずらさない)
      if (!t._leaved && t.t >= 0.3) {
        t._leaved = true;
        spawnChips(t.x, 1.6, t.z, 3, t.golden ? goldLeafMats[0] : t.leafMat, 2.2, 2.5, fallRnd);
      }
      if (t.t <= T1) {
        // ぎいっ: 倒れる向きと slightly 反対側に 傾いて から 溜める
        const w = t.t / T1;
        const lean = -0.09 * Math.sin(w * Math.PI * 0.5);
        t.group.rotation.x = Math.sin(t.fallDir) * lean;
        t.group.rotation.z = Math.cos(t.fallDir) * lean;
      } else {
        const u = Math.min((t.t - T1) / (T2 - T1), 1);
        const k = u * u; // 落ちはじめはゆっくり、しだいに速く (重力っぽく)
        const lean = -0.09 * Math.max(0, 1 - u * 3); // ぎいっ の 傾きから まっすぐにもどる
        t.group.rotation.x = Math.sin(t.fallDir) * (lean + k * Math.PI / 2);
        t.group.rotation.z = Math.cos(t.fallDir) * (lean + k * Math.PI / 2);
        t.group.position.y = -k * 0.3;
      }
      if (t.t >= T2) {
        t.group.visible = false;
        t.stump.visible = true;
        t.stump.scale.setScalar(t.stumpBase * 1.22); // 切り株が「ぽん」と出る
        t.state = 'stump';
        t.regrowT = regrowNow;
        spawnDust(t.x, t.z, 5, 1.2, fallRnd); // 地面に 当たる 土けむり
        spawnChips(t.x, 0.3, t.z, 3, chipMat, 2.4, 2.5, fallRnd);
      }
    } else if (t.state === 'stump') {
      t.stump.scale.setScalar(Math.max(t.stumpBase, t.stump.scale.x - dt * 1.1));
      t.regrowT -= dt;
      if (t.regrowT <= 0) {
        t.stump.visible = false;
        t.sprout.visible = true;
        t.sprout.scale.setScalar(0.01);
        t.state = 'sprout';
        t.t = 0;
      }
    } else if (t.state === 'sprout') {
      t.t += dt;
      const k = Math.min(t.t / CFG.sproutTime, 1);
      // 芽が伸びてから少し大きくなって戻る («ぽん»)
      const sc = k < 0.8 ? 0.01 + (k / 0.8) * 1.25 : 1.26 - ((k - 0.8) / 0.2) * 0.26;
      t.sprout.scale.setScalar(sc);
      t.sprout.rotation.z = Math.sin(t.t * 9) * 0.06 * (1 - k); // 伸びる間 に slightly 揺れる
      if (k >= 1) {
        t.sprout.visible = false;
        t.sprout.rotation.z = 0;
        t.group.visible = true;
        t.group.rotation.set(0, 0, 0);
        t.group.position.y = 0;
        t.group.scale.set(1, 1, 1);
        t.state = 'grown';
        t._leaved = false;
        // 生え直しのとき たまに 金色の木になる (木材が多い)
        setGolden(t, Math.random() < CFG.goldenChance);
      }
    } else if (t.state === 'grown' && t !== chopTarget && !t.workerBusy) {
      // 風ゆれ (とても小さい。切っている木と 雇った人の予約の木は 各自の揺れ)
      t.group.rotation.z = Math.sin(state.time * 0.8 + t.seed) * 0.013;
      t.group.rotation.x = Math.sin(state.time * 0.63 + t.seed * 1.7) * 0.009;
    }
  }

  // --- 木材置き場: 近づくと降ろす ---
  {
    unloadBurstT += dt;
    if (unloadBurstT > 0.9) unloadBurst = 0; // まとめて降ろす 窓
    const d = Math.hypot(state.player.x - DEPOT.x, state.player.z - DEPOT.z);
    if (d < CFG.depotR && state.carry.wood > 0) {
      unloadAcc += CFG.unloadRate * dt;
      let n = Math.floor(unloadAcc);
      unloadAcc -= n;
      n = Math.min(n, state.carry.wood);
      if (n > 0) {
        state.carry.wood -= n;
        state.wood += n;
        // まとめて降ろすほど 音が上がる ( いっぱいのときどっしり)
        unloadBurst += n;
        unloadBurstT = 0;
        SFX.unload(Math.min(1, Math.max(0, (unloadBurst - 3) / 6)));
        updatePile();
        // 背中の 木材が 1 本ずつ 順番に 置き場へ飛ぶ (少し 間を 置いて)
        for (let i = 0; i < Math.min(n, 4); i++) {
          spawnFlight(
            backPoint(0.95, 0.55),
            new THREE.Vector3(DEPOT.x + (Math.random() - 0.5), 0.5, DEPOT.z + (Math.random() - 0.5)),
            'wood',
            i * 0.09
          );
        }
      }
    } else {
      unloadAcc = 0;
    }
  }

  // --- 建てる場所: 站上ると村の木材が入る (柵・小屋・加工場・店) ---
  {
    let fed = false;
    for (const p of [pads.fence, pads.hut, pads.kitchen, pads.shop]) {
      if (p.done || !p.open) continue;
      const d = Math.hypot(state.player.x - p.x, state.player.z - p.z);
      // 村に木材があるうちは供給をつづける (.haveWood と比べない: 別々の数)
      if (d < p.r && state.wood > 0) {
        fed = true;
        feedAcc += CFG.feedRate * dt;
        let n = Math.floor(feedAcc);
        feedAcc -= n;
        n = Math.min(n, state.wood);
        if (n > 0) {
          state.wood -= n;
          p.haveWood += n;
          updatePile();
          for (let i = 0; i < Math.min(n, 3); i++) {
            spawnFlight(
              new THREE.Vector3(DEPOT.x, 0.8, DEPOT.z),
              new THREE.Vector3(p.x + (Math.random() - 0.5), 0.3, p.z + (Math.random() - 0.5)),
              'wood', i * 0.08 // 1 つずつ 順番に 弧を描いて飛ぶ
            );
          }
        }
      }
      if (p.haveWood >= p.needWood) completePad(p);
    }
    if (!fed) feedAcc = 0;
  }
  // --- 広げる場所: 站上ると村の木材と お金が入る (木材と お金の両方が集まると建つ) ---
  {
    let fedW = false, fedM = false;
    for (const p of expandPads) {
      if (p.done || !p.open) continue;
      const d = Math.hypot(state.player.x - p.x, state.player.z - p.z);
      if (d >= p.r) continue;
      // 木材 (置き場から飛んでくる)
      if (p.haveWood < p.needWood && state.wood > 0) {
        fedW = true;
        expandFeedAcc += CFG.feedRate * dt;
        let n = Math.floor(expandFeedAcc);
        expandFeedAcc -= n;
        n = Math.min(n, state.wood, p.needWood - p.haveWood);
        if (n > 0) {
          state.wood -= n;
          p.haveWood += n;
          updatePile();
          for (let i = 0; i < Math.min(n, 3); i++) {
            spawnFlight(
              new THREE.Vector3(DEPOT.x, 0.8, DEPOT.z),
              new THREE.Vector3(p.x + (Math.random() - 0.5), 0.3, p.z + (Math.random() - 0.5)),
              'wood', i * 0.08 // 1 つずつ 順番に 弧を描いて飛ぶ
            );
          }
        }
      }
      // お金 (主人公のこましが建てる場所へ飛ぶ)
      if (p.haveMoney < p.needMoney && state.money > 0) {
        fedM = true;
        expandMoneyAcc += CFG.expandMoneyRate * dt;
        let n = Math.floor(expandMoneyAcc);
        expandMoneyAcc -= n;
        n = Math.min(n, state.money, p.needMoney - p.haveMoney);
        if (n > 0) {
          state.money -= n;
          p.haveMoney += n;
          for (let i = 0; i < Math.min(n, 2); i++) {
            spawnCoinFlight(
              new THREE.Vector3(state.player.x, 1.0, state.player.z),
              new THREE.Vector3(p.x + (Math.random() - 0.5), 0.3, p.z + (Math.random() - 0.5)),
              i * 0.09 // 1 つずつ 順番に 弧を描いて飛ぶ
            );
          }
        }
      }
      if (p.haveWood >= p.needWood && p.haveMoney >= p.needMoney) completePad(p);
    }
    if (!fedW) expandFeedAcc = 0;
    if (!fedM) expandMoneyAcc = 0;
  }
  // --- 拡張 (大きな背なかご・速いブーツ・鋭いおの): 站上ると お金を払って買う ---
  upgradePads.forEach((p, upIdx) => {
    if (p.done) return;
    p.haveMoney = Math.min(state.money, p.needMoney);
    const d = Math.hypot(state.player.x - p.x, state.player.z - p.z);
    if (d < p.r) {
      if (p.armed && state.money >= p.needMoney) {
        state.money -= p.needMoney;
        p.haveMoney = p.needMoney;
        p.done = true;
        p.count = 1;
        p.armed = false;
        SFX.coin(); // 拡張を買った (コイン)
        if (p.what === 'carry:2') state.carryMax += CFG.carryBonus;
        else if (p.what === 'boots') walkSpeedNow = CFG.bootsSpeed;
        else if (p.what === 'axe:2') chopMulNow = CFG.axeChopMul;
        if (upgradeMarks[upIdx]) upgradeMarks[upIdx].visible = false; // 買ったと 印は隠れる
        applyUpgradeLooks(); // かご・ブーツ・おのの見た目も少し変わる
        pops.push({ g: player, t: 0, xz: true }); // 買った瞬間は主人公も「ぽん」
        saveGame();
      }
    } else {
      p.armed = true; // 印から離れると、また買える
    }
  });
  // 水車が建ったら回す
  if (millGroup.visible && millWheel) millWheel.rotation.z += dt * 1.2;
  // 建つ瞬間の「ぽん」 (少し沈んでから 下から 弾む。少し大きくなって から戻る)
  // pp.xz が ある物は 足元に原点 (縦つぶれの時に x/z も 逆につぶれる)
  for (let i = pops.length - 1; i >= 0; i--) {
    const pp = pops[i];
    pp.t += dt;
    const k = Math.min(pp.t / 0.55, 1);
    let s;
    if (k < 0.16) s = 1 - 0.09 * (k / 0.16);                  // 少し沈む (予備動作)
    else if (k < 0.52) s = 0.91 + 0.26 * ((k - 0.16) / 0.36); // ぽん (1.17 まで)
    else s = 1.17 - 0.17 * ((k - 0.52) / 0.48);               // なめらかに 1 へ
    const sxz = pp.xz ? 1 - (s - 1) * 0.45 : 1;
    pp.g.scale.set(sxz, Math.max(0.01, s), sxz);
    if (k >= 1) { pp.g.scale.set(1, 1, 1); pops.splice(i, 1); }
  }

  // --- 柵の出口: 動物の数に応じて肉が「ぽん」と出る (上限あり) ---
  if (state.animals > 0) {
    state.meatTimer += dt * state.animals / CFG.meatPerAnimal;
    if (state.meatTimer >= 1) {
      state.meatTimer = 0;
      if (state.penOut < meatCapNow()) {
        state.penOut++;
        SFX.pop(); // 品物が出る「ぽん」
        updateMeatItems();
        // 肉が出ると、いちばん近い動物が ぽん、と 1 回跳ねる (飾り。血や苦しさは無い)
        let best = -1, bestD = 1e9;
        for (let i = 0; i < animalsArr.length; i++) {
          const a = animalsArr[i];
          const d2 = (a.x - PEN_EXIT.x) * (a.x - PEN_EXIT.x) + (a.z - PEN_EXIT.z) * (a.z - PEN_EXIT.z);
          if (d2 < bestD) { bestD = d2; best = i; }
        }
        if (best >= 0) {
          const a = animalsArr[best];
          if (a.mode !== 'hop') { a.mode = 'hop'; a.modeT = 0.85; a.phase = 0; }
        }
      }
    }
  }
  // 出口に近づくと肉を背中に積む
  {
    const d = Math.hypot(state.player.x - PEN_EXIT.x, state.player.z - PEN_EXIT.z);
    if (pads.fence.done && d < 1.5 && state.penOut > 0 && carryTotal() < state.carryMax) {
      meatPickAcc += CFG.meatPickupRate * dt;
      let n = Math.floor(meatPickAcc);
      meatPickAcc -= n;
      n = Math.min(n, state.penOut, state.carryMax - carryTotal());
      if (n > 0) {
        state.penOut -= n;
        state.carry.meat += n;
        state.totals.meat += n;
        SFX.load();
        updateMeatItems();
        // 台の肉が 1 こずつ 主人公の 背中へ 順番に 飛ぶ
        for (let i = 0; i < n; i++) {
          spawnFlight(
            new THREE.Vector3(MEAT_TABLE.x + (Math.random() - 0.5) * 0.8, 0.35, MEAT_TABLE.z + (Math.random() - 0.5) * 0.4),
            backPoint(0.9, 0.5),
            'meat',
            i * 0.08
          );
        }
      }
    } else {
      meatPickAcc = 0;
    }
  }
  // 台の肉の「ぽん」 (出てきたときだけ。柵の門から 弧を描いて 台に ぽん、と 着く)
  for (const m of meatItems) {
    if (!m.visible || m.popT < 0) continue;
    m.popT += dt;
    if (m.popT < 0.3) {
      // 門から 台へ 弧を描いて飛ぶ (小さく 出て 大きくなる)
      const k = m.popT / 0.3;
      m.position.lerpVectors(m.arcFrom, m.slot, k);
      m.position.y += Math.sin(k * Math.PI) * 0.5;
      m.scale.setScalar(0.55 + 0.45 * k);
    } else {
      // 台に 着いて ぽん、と 弾む
      m.position.copy(m.slot);
      const k = Math.min((m.popT - 0.3) / 0.3, 1);
      const s = k < 0.6 ? 1 + 0.16 * (k / 0.6) : 1.16 - 0.16 * ((k - 0.6) / 0.4);
      m.scale.setScalar(s);
      if (k >= 1) { m.scale.setScalar(1); m.popT = -1; }
    }
  }

  // --- 加工場: 近づくと肉を置く。いる間だけ料理になり、できた料理を積む ---
  {
    const k = pads.kitchen;
    const d = Math.hypot(state.player.x - k.x, state.player.z - k.z);
    const here = k.done && d < CFG.padR;
    // 背中の肉を置く (肉があるときだけ。料理は肉がなくなった時から積む)
    if (here && state.carry.meat > 0 && state.kitchenIn < CFG.kitchenInCap) {
      meatDropAcc += CFG.meatDepositRate * dt;
      let n = Math.floor(meatDropAcc);
      meatDropAcc -= n;
      n = Math.min(n, state.carry.meat, CFG.kitchenInCap - state.kitchenIn);
      if (n > 0) {
        state.carry.meat -= n;
        state.kitchenIn += n;
        SFX.unload();
        // 背中の肉が 1 こずつ 順番に 加工場の台へ飛ぶ
        for (let i = 0; i < n; i++) {
          spawnFlight(
            backPoint(0.95, 0.55),
            new THREE.Vector3(KITCHEN_TABLE.x + (Math.random() - 0.5) * 0.8, 0.3, KITCHEN_TABLE.z + (Math.random() - 0.5) * 0.4),
            'meat',
            i * 0.09
          );
        }
      }
    } else {
      meatDropAcc = 0;
    }
    // だれか (主人公か、加工場に立っている雇った加工する人) がいる間だけ、肉が 1 つずつ料理になる
    const cookPresent = here || workerAt('cook', k.x, k.z);
    const cooking = cookPresent && state.kitchenIn > 0 && state.kitchenOut < CFG.kitchenOutCap;
    kitchenCookingNow = cooking; // 煙突のけむり・台の湯気・ジャーの音を「たいている間」に つなぐ
    if (cooking) {
      state.cookT += dt;
      SFX.sizzle(); // gate が 0.75 秒に 1 度ほどに しずめる (早送り中は ほぼ鳴らない)
      if (state.cookT >= cookTimeNow) {
        state.cookT = 0;
        state.kitchenIn--;
        state.kitchenOut++;
        state.totals.dish++;
        SFX.pop(); // 料理ができる「ぽん」
        updateDishItems();
      }
    } else if (!cookPresent) {
      state.cookT = 0; // 誰もいない間は進まない
    }
    // できた料理を背中に積む (肉がない時・または 台に肉がはいらない時。
    // 台がいっぱいで肉が置けないまま詰まらないように)
    if (here && state.kitchenOut > 0 &&
        (state.carry.meat === 0 || state.kitchenIn >= CFG.kitchenInCap) &&
        carryTotal() < state.carryMax) {
      dishPickAcc += CFG.dishPickupRate * dt;
      let n = Math.floor(dishPickAcc);
      dishPickAcc -= n;
      n = Math.min(n, state.kitchenOut, state.carryMax - carryTotal());
      if (n > 0) {
        state.kitchenOut -= n;
        state.carry.dish += n;
        SFX.load();
        updateDishItems();
        // 台の料理が 1 枚ずつ 主人公の 背中へ 順番に 飛ぶ
        for (let i = 0; i < n; i++) {
          spawnFlight(
            new THREE.Vector3(KITCHEN_TABLE.x + (Math.random() - 0.5) * 0.8, 0.3, KITCHEN_TABLE.z + (Math.random() - 0.5) * 0.4),
            backPoint(0.9, 0.5),
            'dish',
            i * 0.08
          );
        }
      }
    } else {
      dishPickAcc = 0;
    }
  }
  // 台の料理の「ぽん」 (できたときだけ弾む)
  for (const m of dishItems) {
    if (!m.visible || m.popT < 0) continue;
    m.popT += dt;
    const k = Math.min(m.popT / 0.35, 1);
    const s = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
    m.scale.setScalar(Math.max(0.01, s));
    if (k >= 1) { m.scale.setScalar(1); m.popT = -1; }
  }

  // --- 店: 近づくと背中の料理を棚に置く。客が歩いて来て列を作る。
  //     だれか (主人公か、雇った売る人) がいる間だけ 1 つずつ売れ、コインが飛ぶ ---
  {
    const sp = pads.shop;
    const d = Math.hypot(state.player.x - sp.x, state.player.z - sp.z);
    const here = sp.done && d < CFG.padR;
    let queueN = 0;
    for (const c of customersArr) if (c.mode !== 'leave') queueN++;
    // 背中の料理を棚に置く (棚が空いている時だけ)
    if (here && state.carry.dish > 0 && state.shelf < shelfCapNow) {
      shelfDropAcc += CFG.shelfDepositRate * dt;
      let n = Math.floor(shelfDropAcc);
      shelfDropAcc -= n;
      n = Math.min(n, state.carry.dish, shelfCapNow - state.shelf);
      if (n > 0) {
        state.carry.dish -= n;
        state.shelf += n;
        SFX.unload();
        updateShelfItems();
        // 背中の料理が 1 枚ずつ 順番に 店の棚へ飛ぶ
        for (let i = 0; i < n; i++) {
          spawnFlight(
            backPoint(0.95, 0.55),
            new THREE.Vector3(SHOP_SHELF.x + (Math.random() - 0.5) * 0.8, 0.35, SHOP_SHELF.z + (Math.random() - 0.5) * 0.4),
            'dish',
            i * 0.09
          );
        }
      }
    } else {
      shelfDropAcc = 0;
    }
    // 客が来る: 棚に料理があると、道を歩いて来て列を作る (列に上限)
    if (sp.done && state.shelf > 0 && queueN < queueCapNow && customersArr.length < CFG.customerMax) {
      state.customerT += dt;
      if (state.customerT >= customerEveryNow) {
        state.customerT = 0;
        spawnCustomer();
      }
    } else if (!sp.done || state.shelf === 0) {
      state.customerT = 0;
    }
    // 売る: だれか (主人公か、店にいる雇った売る人) がいる間だけ、列の先頭の客に 1 つずつ
    const sellerHere = here || workerAt('seller', sp.x, sp.z);
    if (sellerHere && state.shelf > 0 && queueN > 0) {
      state.shopT += dt;
      if (state.shopT >= CFG.sellTime) {
        // 列の先頭 (並んでいる客で、番地の小さい人) を探す
        let buyer = null;
        for (const c of customersArr) {
          if (c.mode !== 'queue') continue;
          if (!buyer || c.slot < buyer.slot) buyer = c;
        }
        if (buyer) {
          state.shopT = 0;
          // 大口の客は まとめ買い ( want 枚 まで 同時に買う。値段は 1 枚ずつ)
          const wantN = buyer.big ? Math.min(buyer.want, state.shelf) : 1;
          let earned = 0;
          for (let i = 0; i < wantN; i++) {
            earned += priceBonusNow + CFG.dishPriceMin +
              Math.floor(Math.random() * (CFG.dishPriceMax - CFG.dishPriceMin + 1));
          }
          state.shelf -= wantN;
          updateShelfItems();
          // 棚の おさらが 1 枚ずつ 客のもとへ飛ぶ (飾り。 state に影響しない)
          for (let i = 0; i < wantN; i++) {
            spawnFlight(
              new THREE.Vector3(SHOP_SHELF.x + (Math.random() - 0.5) * 0.8, 0.35, SHOP_SHELF.z + (Math.random() - 0.5) * 0.4),
              new THREE.Vector3(buyer.x + (Math.random() - 0.5) * 0.3, 0.55, buyer.z + (Math.random() - 0.5) * 0.3),
              'dish'
            );
          }
          buyer.mode = 'leave'; // 嬉しそうに帰る (まずその場で 2 回跳ねる)
          buyer.happyT = 0;
          state.money += earned;
          state.totals.sold += wantN;
          state.totals.earned += earned;
          SFX.coin(); // 売れる (コイン)
          spawnCoin(new THREE.Vector3(sp.x, 1.3, sp.z + 1.6));
          if (wantN > 1) spawnCoin(new THREE.Vector3(sp.x + 0.5, 1.45, sp.z + 1.5));
        } else {
          state.shopT = CFG.sellTime; // 客が並んでくるのを待つ
        }
      }
    } else if (!sellerHere) {
      state.shopT = 0; // 誰もいない間は進まない
    }
  }
  // 棚の料理の「ぽん」 (置いたときだけ弾む)
  for (const m of shelfItems) {
    if (!m.visible || m.popT < 0) continue;
    m.popT += dt;
    const k = Math.min(m.popT / 0.35, 1);
    const s = k < 0.7 ? (k / 0.7) * 1.15 : 1.15 - ((k - 0.7) / 0.3) * 0.15;
    m.scale.setScalar(Math.max(0.01, s));
    if (k >= 1) { m.scale.setScalar(1); m.popT = -1; }
  }

  // --- 客: 歩いて来て・列に並んで・帰る ---
  updateCustomers(dt);

  // --- 雇う: 最初の 1 つが売れたら 4 つの雇う場所が開く。
  //     站上ってお金を払うと、その人が歩いて仕事をする ---
  for (let i = 0; i < hirePads.length; i++) {
    const p = hirePads[i];
    if (state.totals.sold > 0 && !p.open && !p.done) {
      p.open = true;
      hireMarks[i].visible = true;
    }
    if (!p.open || p.done) continue;
    p.haveMoney = Math.min(state.money, p.needMoney);
    const d = Math.hypot(state.player.x - p.x, state.player.z - p.z);
    if (d < p.r) {
      if (p.armed && state.money >= p.needMoney && p.count < CFG.workerMax) {
        const job = p.what.slice(5); // 'hire:lumber' -> 'lumber'
        state.money -= p.needMoney;
        state.workers[job]++;
        p.count++;
        spawnWorker(job, p.x, p.z);
        spawnDust(p.x, p.z, 10, 1.6); // 雇った瞬間の小さな土けむり (見た目だけ)
        SFX.hire(); // 雇う
        p.armed = false; // 印から離れると、また雇える
        if (p.count >= CFG.workerMax) {
          p.done = true;
          p.open = false;
          hireMarks[i].visible = false;
        } else {
          p.needMoney = CFG.hirePrices[p.count]; // 2 人目・3 人目は高い
        }
        saveGame(); // 雇った時に保存
      }
    } else {
      p.armed = true;
    }
  }

  // --- 雇った人: 歩いてそれぞれの仕事をする ---
  updateWorkers(dt);

  // --- 動物: 柵の中を歩く・草を食べる・ときどき跳ねる (動物は減らない) ---
  for (let i = 0; i < animalsArr.length; i++) {
    const a = animalsArr[i];
    const B = a.pen || PEN;
    // 次の行動を選ぶ (歩く / 草を食べる / はねる)
    a.modeT -= dt;
    if (a.modeT <= 0) {
      const r = Math.random();
      if (r < 0.38) { a.mode = 'graze'; a.modeT = 2 + Math.random() * 2.5; a.chipT = 0.25; }
      else if (r < 0.58) { a.mode = 'hop'; a.modeT = 0.85; a.phase = 0; }
      else { a.mode = 'walk'; a.modeT = 2 + Math.random() * 3; }
    }
    const fx = Math.sin(a.dir), fz = Math.cos(a.dir);
    const rx = Math.cos(a.dir), rz = -Math.sin(a.dir); // 右側
    let hopY = 0;
    if (a.mode === 'walk') {
      a.turnT -= dt;
      if (a.turnT <= 0) { a.dir += (Math.random() - 0.5) * 2; a.turnT = 1.5 + Math.random() * 2.5; }
      a.x += fx * a.speed * dt;
      a.z += fz * a.speed * dt;
      a.legPhase += dt * a.speed * 9;
      hopY = Math.abs(Math.sin(a.legPhase)) * 0.02; // 歩くとわずかに上下
    } else if (a.mode === 'hop') {
      a.x += fx * a.speed * 0.7 * dt;
      a.z += fz * a.speed * 0.7 * dt;
      a.phase += dt * 12;
      hopY = Math.abs(Math.sin(a.phase)) * 0.16; // 4 本足で ぽん、ぽん 跳ねる
      a.legPhase += dt * 6;
    } else {
      // graze: 止まって頭を下げて草を食べる。かむたびに小さな草くずが飛ぶ
      a.phase += dt * 7;
      a.chipT -= dt;
      if (a.chipT <= 0) {
        a.chipT = 0.4 + Math.random() * 0.3;
        spawnChips(a.x + fx * 0.5, 0.12, a.z + fz * 0.5, 1, grassChipMat, 0.9, 0.9);
      }
    }
    if (a.mode === 'walk') a.phase += dt * 7; // はねる時は上の 12/秒 で進める
    // 柵の中にいるようにはね返す (x 壁は x 速度・z 壁は z 速度を反転)
    if (a.x < B.x0 + 0.8) { a.x = B.x0 + 0.8; a.dir = -a.dir; }
    if (a.x > B.x1 - 0.8) { a.x = B.x1 - 0.8; a.dir = -a.dir; }
    if (a.z < B.z0 + 0.8) { a.z = B.z0 + 0.8; a.dir = Math.PI - a.dir; }
    if (a.z > B.z1 - 0.8) { a.z = B.z1 - 0.8; a.dir = Math.PI - a.dir; }

    const bodyY = 0.36 + hopY;
    const graze = a.mode === 'graze';
    const chew = graze ? Math.abs(Math.sin(a.phase)) * 0.035 : 0; // かむ上下
    // 体 (丸くて少し横に広い。はねる時は スクワッシュ&ストレッチ)
    let bsy = 0.88, bsxz = 1;
    if (a.mode === 'hop') {
      bsy = 0.88 * (1 + 0.1 * Math.sin(a.phase)); // 上がる時に びよーん・着く時に つぶれる
      bsxz = 1 - 0.5 * (bsy - 0.88);
    }
    animalDummy.position.set(a.x, bodyY, a.z);
    animalDummy.rotation.set(0, a.dir, 0);
    animalDummy.scale.set(bsxz, bsy, 1.18 * bsxz);
    animalDummy.updateMatrix();
    animalBodyInst.setMatrixAt(i, animalDummy.matrix);
    // せなかの斑 (各自的な 暗い ぶつぶ。おしり側に 載る)
    animalDummy.position.set(a.x - fx * 0.08, bodyY + 0.25, a.z - fz * 0.08);
    animalDummy.rotation.set(0, a.dir, 0);
    animalDummy.scale.set(0.95, 0.5, 1.15);
    animalDummy.updateMatrix();
    animalPatchInst.setMatrixAt(i, animalDummy.matrix);
    // 頭 (草を食べるときは下を向いて下がる)
    const headF = graze ? 0.42 : 0.3;
    const headU = graze ? 0.02 + chew : 0.22 + (a.mode === 'hop' ? 0.03 : 0);
    const hx = a.x + fx * headF, hz = a.z + fz * headF;
    const hy = bodyY + headU;
    animalDummy.position.set(hx, hy, hz);
    animalDummy.rotation.set(graze ? 0.55 : 0, a.dir, 0);
    animalDummy.scale.setScalar(1);
    animalDummy.updateMatrix();
    animalHeadInst.setMatrixAt(i, animalDummy.matrix);
    // 耳 2 こ (偶数の子は 垂れた耳・奇数の子は 短いぴんぴん耳。食べる時は少し前に寄る)
    const perky = (i % 2) === 1;
    for (let s = -1; s <= 1; s += 2) {
      animalDummy.position.set(
        hx + rx * s * 0.13 + fx * (graze ? 0.06 : 0),
        hy + (graze ? 0.02 : perky ? 0.16 : 0.13),
        hz + rz * s * 0.13 + fz * (graze ? 0.06 : 0));
      animalDummy.rotation.set(0, a.dir, s * (perky ? 0.12 : 0.35));
      animalDummy.scale.set(perky ? 0.8 : 0.7, perky ? 0.95 : 1.2, 0.7);
      animalDummy.updateMatrix();
      animalEarInst.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), animalDummy.matrix);
    }
    // まえがね (頭のふさ。 slightly 揺れる。食べる時は 前に寄る)
    animalDummy.position.set(
      hx + fx * (graze ? 0.1 : 0.02),
      hy + (graze ? 0.1 : 0.19),
      hz + fz * (graze ? 0.1 : 0.02));
    animalDummy.rotation.set(0, a.dir, Math.sin(a.phase * 0.8) * 0.18);
    animalDummy.scale.set(0.9, 1.3, 0.9);
    animalDummy.updateMatrix();
    animalTuftInst.setMatrixAt(i, animalDummy.matrix);
    // ほっぺ 2 こ (小さいピンク。食べる時は ふっくら)
    for (let s = -1; s <= 1; s += 2) {
      animalDummy.position.set(
        hx + rx * s * 0.115 + fx * 0.1,
        hy - 0.05,
        hz + rz * s * 0.115 + fz * 0.1);
      animalDummy.rotation.set(0, a.dir, 0);
      animalDummy.scale.set(1, graze ? 0.9 : 0.75, 0.6);
      animalDummy.updateMatrix();
      animalCheekInst.setMatrixAt(i * 2 + (s > 0 ? 1 : 0), animalDummy.matrix);
    }
    // くちばね (食べる時はかむ)
    animalDummy.position.set(hx + fx * 0.15, hy - 0.03 + (graze ? chew * 0.5 : 0), hz + fz * 0.15);
    animalDummy.rotation.set(0, a.dir, 0);
    animalDummy.scale.set(1, 0.8, 0.9);
    animalDummy.updateMatrix();
    animalMuzzleInst.setMatrixAt(i, animalDummy.matrix);
    // しっぽ (小さな丸。歩く・はねる時は横に ふりこ。食べる時は ゆっくり)
    const wag = Math.sin((graze ? a.phase * 0.5 : a.legPhase) * 1.4) * 0.06;
    animalDummy.position.set(a.x - fx * 0.36 + rx * wag, bodyY + 0.1, a.z - fz * 0.36 + rz * wag);
    animalDummy.rotation.set(0, a.dir, 0);
    animalDummy.scale.setScalar(1.1);
    animalDummy.updateMatrix();
    animalTailInst.setMatrixAt(i, animalDummy.matrix);
    // 足 4 本 (歩く時は対角に揺れる。はねる時は体と一緒に上がる。止まった時はしまる)
    for (let j = 0; j < 4; j++) {
      const lf = j < 2 ? 0.15 : -0.15;        // 前 / 後ろ
      const lr = j % 2 === 0 ? -0.14 : 0.14; // 左 / 右
      const swing = graze ? 0 : Math.sin(a.legPhase + ((j === 0 || j === 3) ? 0 : Math.PI)) * 0.06;
      animalDummy.position.set(
        a.x + fx * (lf + swing) + rx * lr,
        0.1 + hopY,
        a.z + fz * (lf + swing) + rz * lr);
      animalDummy.rotation.set(0, a.dir, 0);
      animalDummy.scale.setScalar(1);
      animalDummy.updateMatrix();
      animalLegInst.setMatrixAt(i * 4 + j, animalDummy.matrix);
    }
  }
  if (animalsArr.length > 0 || animalBodyInst.count > 0) {
    for (const im of animalInsts) im.instanceMatrix.needsUpdate = true;
    animalBodyInst.count = animalsArr.length;
    animalHeadInst.count = animalsArr.length;
    animalEarInst.count = animalsArr.length * 2;
    animalMuzzleInst.count = animalsArr.length;
    animalLegInst.count = animalsArr.length * 4;
    animalTailInst.count = animalsArr.length;
    animalTuftInst.count = animalsArr.length;
    animalPatchInst.count = animalsArr.length;
    animalCheekInst.count = animalsArr.length * 2;
  }
  // 動物が居ない時は描画しない (draw call を積まない)
  for (const im of animalInsts) im.visible = animalsArr.length > 0;

  // --- 演出・benches ---
  updateEffects(dt);
  updateCritters(dt);
  updateAmbientLife(dt); // 村のうごき (けむり・雲の影・蝶・鳥・風車。見た目だけ)

  // カメラは step でも少し追従 (早送り中は描かないのでそのまま)
  updateCamera(dt, moving);
}

// 歩いている物 (bench の飾り・タイトルの小動物) を 1 コマ進めて描く
function updateCritters(dt) {
  for (let i = 0; i < critters.length; i++) {
    const c = critters[i];
    c.turnT -= dt;
    if (c.turnT <= 0) { c.dir += (Math.random() - 0.5) * 2; c.turnT = 1 + Math.random() * 2; }
    c.x += Math.sin(c.dir) * c.speed * dt;
    c.z += Math.cos(c.dir) * c.speed * dt;
    const d = Math.hypot(c.x, c.z);
    if (d > 20) { c.dir = Math.atan2(-c.x, -c.z); }
    c.phase += dt * 8;
    c.y = Math.abs(Math.sin(c.phase)) * 0.08;
    critterDummy.position.set(c.x, c.y + 0.34, c.z);
    critterDummy.rotation.y = c.dir;
    critterDummy.scale.set(1, 1.15, 0.95);
    critterDummy.updateMatrix();
    critterInst.setMatrixAt(i, critterDummy.matrix);
  }
  if (critterInst) {
    critterInst.count = critters.length;
    critterInst.instanceMatrix.needsUpdate = true;
  }
}

// ---------- タイトルの村のうごき (見た目だけ。state は変えない) ----------
let titleT = 0;
// 木が風にしだいに揺れる (タイトル中だけ。始めるとまっすぐにもどす)
function updateTitleSway() {
  for (const t of trees) {
    if (t.state !== 'grown') continue;
    t.group.rotation.z = Math.sin(titleT * 0.9 + t.seed) * 0.016;
    t.group.rotation.x = Math.sin(titleT * 0.7 + t.seed * 1.7) * 0.012;
  }
}
function resetTreeSway() {
  for (const t of trees) t.group.rotation.set(0, 0, 0);
}
// ---------- 村のうごき (見た目だけ。state は変えない) ----------
// けむり・雲の影・蝶・鳥・風車のひらぎ・木的风ゆれ。
// 遊ぶ時は step(dt) から、タイトルの時は frame() から updateAmbientLife(dt) を呼ぶ。
// 乱数は ambRnd (自分の種) を使う。Math.random の stream を ずらさないため
// (seed 付きの node の試しの木や客の配置が 変わらないように)。
let ambientT = 0;
let ambSeed = 20261218;
const ambRnd = () => ((ambSeed = (ambSeed * 1664525 + 1013904223) >>> 0) / 4294967296);

// --- 煙突のけむり (家は いつも。加工場と 大きなかまどは 建ったら かつ
//     料理になっている間だけ —「はたらいている」の しるし。上がって広がるのに ようよう薄くなる。
//     料理になっている間だけ、台の上にも 小さい湯気が 立つ) ---
const smokes = [];
const smokeGeo = new THREE.SphereGeometry(0.15, 7, 6);
let houseSmokeT = 0.4, kitchenSmokeT = 0.8, stoveSmokeT = 1.2, tableSteamT = 0.4;
const expandDone = (what) => expandPads.some((p) => p.what === what && p.done);
function spawnSmoke(x, y, z, small) {
  if (smokes.length > 14) return; // 同時に立つ数の上限制
  const m = new THREE.Mesh(smokeGeo, mat(0xf2efe8, { transparent: true, opacity: small ? 0.5 : 0.7 }));
  m.position.set(x, y, z);
  scene.add(m);
  smokes.push({
    m, t: 0,
    life: small ? 0.8 + ambRnd() * 0.3 : 1.7 + ambRnd() * 0.6,
    vx: small ? 0.03 + ambRnd() * 0.05 : 0.1 + ambRnd() * 0.12,
    s0: small ? 0.2 + ambRnd() * 0.12 : 0.6 + ambRnd() * 0.4,
  });
}
function updateSmoke(dt) {
  houseSmokeT -= dt;
  if (houseSmokeT <= 0) { spawnSmoke(-5.8, 3.8, -9.8); houseSmokeT = 0.75 + ambRnd() * 0.4; }
  if (pads.kitchen.done && kitchenCookingNow) {
    kitchenSmokeT -= dt;
    if (kitchenSmokeT <= 0) { spawnSmoke(KITCHEN.x + 0.85, 3.1, KITCHEN.z - 0.5); kitchenSmokeT = 0.8 + ambRnd() * 0.4; }
    // 台の上の 小さい湯気 (料理になっている間だけ)
    tableSteamT -= dt;
    if (tableSteamT <= 0) {
      spawnSmoke(KITCHEN_TABLE.x + (ambRnd() - 0.5) * 0.6, 0.45, KITCHEN_TABLE.z + (ambRnd() - 0.5) * 0.3, true);
      tableSteamT = 0.45 + ambRnd() * 0.3;
    }
  }
  if (expandDone('kitchen:2') && kitchenCookingNow) {
    stoveSmokeT -= dt;
    if (stoveSmokeT <= 0) { spawnSmoke(-3.75, 2.0, 9.95); stoveSmokeT = 1.0 + ambRnd() * 0.5; }
  }
  for (let i = smokes.length - 1; i >= 0; i--) {
    const s = smokes[i];
    s.t += dt;
    const k = s.t / s.life;
    if (k >= 1) { scene.remove(s.m); s.m.material.dispose(); smokes.splice(i, 1); continue; }
    s.m.position.y += dt * 0.5;
    s.m.position.x += dt * s.vx;
    s.m.scale.setScalar(s.s0 * (0.6 + k * 1.6));
    s.m.material.opacity = 0.65 * (1 - k);
  }
}
function clearSmoke() {
  for (const s of smokes) { scene.remove(s.m); s.m.material.dispose(); }
  smokes.length = 0;
}

// --- 雲の影 (地面の上を ゆっくり 流れる やわらかい 暗い 斑。1 つの InstancedMesh) ---
const clouds = [];
let cloudInst = null;
{
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const grad = typeof g.createRadialGradient === 'function'
    ? g.createRadialGradient(64, 64, 10, 64, 64, 62)
    : null;
  if (grad && typeof grad.addColorStop === 'function') {
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.9)');
    grad.addColorStop(0.55, 'rgba(255, 255, 255, 0.5)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = grad;
  } else {
    g.fillStyle = 'rgba(255, 255, 255, 0.5)'; // 試しの環境 (gradient が無い時)
  }
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  cloudInst = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(2, 2),
    mat(0x3d4d66, { map: tex, transparent: true, opacity: 0.16, depthWrite: false }),
    7);
  cloudInst.renderOrder = 2;
  cloudInst.frustumCulled = false;
  scene.add(cloudInst);
  for (let i = 0; i < 7; i++) {
    clouds.push({
      x: -42 + ambRnd() * 84, z: -30 + ambRnd() * 60,
      s: 3 + ambRnd() * 2.75, // scale (PlaneGeometry 2×2 に対して)
      vx: 0.3 + ambRnd() * 0.22, vz: (ambRnd() - 0.5) * 0.1,
    });
  }
}
const cloudDummy = new THREE.Object3D();
function updateClouds(dt) {
  for (let i = 0; i < clouds.length; i++) {
    const cl = clouds[i];
    cl.x += cl.vx * dt;
    cl.z += cl.vz * dt;
    if (cl.x > 44) { cl.x = -44; cl.z = -30 + ambRnd() * 60; } // 反対側から また来る
    cloudDummy.position.set(cl.x, 0.05, cl.z);
    cloudDummy.rotation.set(-Math.PI / 2, 0, 0);
    cloudDummy.scale.set(cl.s, cl.s, 1);
    cloudDummy.updateMatrix();
    cloudInst.setMatrixAt(i, cloudDummy.matrix);
  }
  cloudInst.instanceMatrix.needsUpdate = true;
}

// --- 蝶 (草地を ひとりでに さまよい。はばたきの instanced 2 枚 + 小さい体) ---
const butterflies = [];
let bfWingR = null, bfWingL = null, bfBody = null;
const BF_N = 7;
const bfColors = [0xffd166, 0xfff6e8, 0xff9d6f, 0xa5d8ff, 0xf0a5c0, 0xffe08a, 0xc0a5f0];
{
  const wingGeoR = new THREE.PlaneGeometry(0.16, 0.12);
  wingGeoR.rotateX(-Math.PI / 2);  // horizontal (XZ のめん)
  wingGeoR.translate(0.085, 0, 0); // からだのくびから 外へ
  const wingGeoL = new THREE.PlaneGeometry(0.16, 0.12);
  wingGeoL.rotateX(-Math.PI / 2);
  wingGeoL.translate(-0.085, 0, 0);
  const wingMat = mat(0xffffff, { side: THREE.DoubleSide, roughness: 0.8 });
  bfWingR = new THREE.InstancedMesh(wingGeoR, wingMat, BF_N);
  bfWingL = new THREE.InstancedMesh(wingGeoL, wingMat, BF_N);
  bfBody = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 5), mat(0x4a4038), BF_N);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < BF_N; i++) {
    butterflies.push({
      x: -12 + ambRnd() * 24, z: -12 + ambRnd() * 24,
      dir: ambRnd() * Math.PI * 2, turnT: 1 + ambRnd() * 2,
      speed: 0.5 + ambRnd() * 0.45,
      phase: ambRnd() * Math.PI * 2, bob: ambRnd() * Math.PI * 2,
    });
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    bfBody.setMatrixAt(i, dummy.matrix);
    bfWingR.setColorAt(i, new THREE.Color(bfColors[i % bfColors.length]));
    bfWingL.setColorAt(i, new THREE.Color(bfColors[i % bfColors.length]));
  }
  if (bfWingR.instanceColor) bfWingR.instanceColor.needsUpdate = true;
  if (bfWingL.instanceColor) bfWingL.instanceColor.needsUpdate = true;
  bfWingR.instanceMatrix.needsUpdate = true;
  bfWingL.instanceMatrix.needsUpdate = true;
  scene.add(bfWingR, bfWingL, bfBody);
}
const bfDummy = new THREE.Object3D();
bfDummy.rotation.order = 'YXZ'; // まず はばたき (local z)、それから むき (y)
function updateButterflies(dt) {
  for (let i = 0; i < butterflies.length; i++) {
    const b = butterflies[i];
    b.turnT -= dt;
    if (b.turnT <= 0) { b.dir += (ambRnd() - 0.5) * 2.4; b.turnT = 0.8 + ambRnd() * 2.2; }
    b.x += Math.sin(b.dir) * b.speed * dt;
    b.z += Math.cos(b.dir) * b.speed * dt;
    const d = Math.hypot(b.x, b.z);
    if (d > 16) { b.dir = Math.atan2(-b.x, -b.z); } // 村の外には 出ない
    b.phase += dt * 13;
    b.bob += dt;
    const y = 0.55 + Math.sin(b.bob * 1.3) * 0.18 + Math.sin(b.phase * 0.5) * 0.05;
    const flap = Math.sin(b.phase) * 0.75;
    bfDummy.position.set(b.x, y, b.z);
    bfDummy.scale.setScalar(1);
    bfDummy.rotation.set(0, b.dir, flap);
    bfDummy.updateMatrix();
    bfWingR.setMatrixAt(i, bfDummy.matrix);
    bfDummy.rotation.set(0, b.dir, -flap);
    bfDummy.updateMatrix();
    bfWingL.setMatrixAt(i, bfDummy.matrix);
    bfDummy.rotation.set(0, b.dir, 0);
    bfDummy.scale.set(1, 1, 1.7);
    bfDummy.updateMatrix();
    bfBody.setMatrixAt(i, bfDummy.matrix);
  }
  bfWingR.instanceMatrix.needsUpdate = true;
  bfWingL.instanceMatrix.needsUpdate = true;
  bfBody.instanceMatrix.needsUpdate = true;
}

// --- 鳥 (空を ゆっくり 一周。体 instanced 1 + はばたき instanced 2) ---
const birds = [];
let birdBody = null, birdWingR = null, birdWingL = null;
const BIRD_N = 4;
const birdColors = [0x51606f, 0xeff1ee, 0x77593c, 0x8b98a5];
{
  const wingGeoR = new THREE.PlaneGeometry(0.34, 0.16);
  wingGeoR.rotateX(-Math.PI / 2);
  wingGeoR.translate(0.18, 0, 0);
  const wingGeoL = new THREE.PlaneGeometry(0.34, 0.16);
  wingGeoL.rotateX(-Math.PI / 2);
  wingGeoL.translate(-0.18, 0, 0);
  const wingMat = mat(0xffffff, { side: THREE.DoubleSide, roughness: 0.85 });
  birdBody = new THREE.InstancedMesh(new THREE.SphereGeometry(0.13, 7, 6), mat(0xffffff), BIRD_N);
  birdWingR = new THREE.InstancedMesh(wingGeoR, wingMat, BIRD_N);
  birdWingL = new THREE.InstancedMesh(wingGeoL, wingMat, BIRD_N);
  for (let i = 0; i < BIRD_N; i++) {
    birds.push({
      a: ambRnd() * Math.PI * 2,
      r: 11 + ambRnd() * 8,
      alt: 8.5 + ambRnd() * 3.5,
      w: (0.16 + ambRnd() * 0.16) * (i % 2 === 0 ? 1 : -1),
      phase: ambRnd() * Math.PI * 2,
    });
    birdBody.setColorAt(i, new THREE.Color(birdColors[i % birdColors.length]));
    birdWingR.setColorAt(i, new THREE.Color(birdColors[i % birdColors.length]));
    birdWingL.setColorAt(i, new THREE.Color(birdColors[i % birdColors.length]));
  }
  if (birdBody.instanceColor) birdBody.instanceColor.needsUpdate = true;
  if (birdWingR.instanceColor) birdWingR.instanceColor.needsUpdate = true;
  if (birdWingL.instanceColor) birdWingL.instanceColor.needsUpdate = true;
  scene.add(birdBody, birdWingR, birdWingL);
}
const birdDummy = new THREE.Object3D();
birdDummy.rotation.order = 'YXZ';
function updateBirds(dt) {
  for (let i = 0; i < birds.length; i++) {
    const b = birds[i];
    b.a += b.w * dt;
    const x = Math.cos(b.a) * b.r;
    const z = Math.sin(b.a) * b.r;
    const y = b.alt + Math.sin(ambientT * 0.7 + b.phase) * 0.5;
    const vx = -Math.sin(b.a) * b.w, vz = Math.cos(b.a) * b.w; // 円上の速度の向き
    const heading = Math.atan2(vx, vz);
    const flap = Math.sin(ambientT * 6 + b.phase) * 0.55;
    birdDummy.position.set(x, y, z);
    birdDummy.scale.set(0.85, 0.75, 1.7);
    birdDummy.rotation.set(0, heading, 0);
    birdDummy.updateMatrix();
    birdBody.setMatrixAt(i, birdDummy.matrix);
    birdDummy.scale.setScalar(1);
    birdDummy.rotation.set(0, heading, flap);
    birdDummy.updateMatrix();
    birdWingR.setMatrixAt(i, birdDummy.matrix);
    birdDummy.rotation.set(0, heading, -flap);
    birdDummy.updateMatrix();
    birdWingL.setMatrixAt(i, birdDummy.matrix);
  }
  birdBody.instanceMatrix.needsUpdate = true;
  birdWingR.instanceMatrix.needsUpdate = true;
  birdWingL.instanceMatrix.needsUpdate = true;
}

// 村のうごきを 1 コマ進める (見た目だけ。state は変えない)
function updateAmbientLife(dt) {
  ambientT += dt;
  if (windmillBlades) windmillBlades.rotation.z += dt * 0.85; // 風車は いつも回っている
  updateSmoke(dt);
  updateClouds(dt);
  updateButterflies(dt);
  updateBirds(dt);
}
// タイトルの小動物 (はじまると消える。bench の critter と同じ物)
function spawnTitleCritters(n = 9) {
  for (let i = 0; i < n; i++) spawnCritter();
}
function clearTitleCritters() {
  critters.length = 0;
  if (critterInst) critterInst.count = 0;
}

// ---------- カメラ ----------
// 主人公をなめらかに追う (位置も見ている点もしずかに追いつく。毎コマの確保はしない)
const camTarget = new THREE.Vector3();
const camLook = new THREE.Vector3(0, 1, 0);
const _camOff = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _camLookGoal = new THREE.Vector3();
function updateCamera(dt, moving) {
  if (state.phase === 'title') return;
  camTarget.set(state.player.x, 0, state.player.z);
  _camOff.set(0, 13 * camDistScale, 9.5 * camDistScale);
  _camGoal.copy(camTarget).add(_camOff);
  camera.position.lerp(_camGoal, 1 - Math.exp(-7 * dt));
  _camLookGoal.set(state.player.x, 1, state.player.z);
  camLook.lerp(_camLookGoal, 1 - Math.exp(-10 * dt));
  camera.lookAt(camLook);
}

let titleAngle = 0.6;
function updateTitleCamera(dt) {
  titleAngle += dt * 0.12;
  const r = 26;
  camera.position.set(Math.cos(titleAngle) * r, 15, Math.sin(titleAngle) * r);
  camera.lookAt(0, 1, 0);
}

// ---------- HUD ----------
function updateHud() {
  moneyEl.textContent = 'お金 ' + state.money;
  woodEl.textContent = '村木材 ' + state.wood;
  const total = state.carry.wood + state.carry.meat + state.carry.dish;
  carryEl.textContent = '背中 ' + total + ' / ' + state.carryMax +
    (state.carry.meat > 0 ? '・肉 ' + state.carry.meat : '') +
    (state.carry.dish > 0 ? '・料理 ' + state.carry.dish : '');
  updateHudCover();
}

// 主人公・客・雇った人が HUD (画面の端) の上に重なった時は、
// HUD をようりょうなくして重ねない (見た目だけ。state は変えない)。
// 建物は除く (建物は static で、隠すと常にもうろうになるため)。
function updateHudCover() {
  if (!hudEl || typeof hudEl.getBoundingClientRect !== 'function') return;
  const r = hudEl.getBoundingClientRect();
  const W = window.innerWidth || 800, H = window.innerHeight || 450;
  let covered = false;
  const check = (wx, wz) => {
    _playerV.set(wx, 1.0, wz);
    if (typeof _playerV.project !== 'function') return;
    _playerV.project(camera);
    if (_playerV.z > 1) return; // カメラの後ろ
    const sx = (_playerV.x * 0.5 + 0.5) * W;
    const sy = (-_playerV.y * 0.5 + 0.5) * H;
    if (sx >= r.left - 14 && sx <= r.right + 14 && sy >= r.top - 14 && sy <= r.bottom + 14) covered = true;
  };
  check(state.player.x, state.player.z);
  for (const c of customersArr) check(c.x, c.z);
  for (const w of workersArr) check(w.x, w.z);
  hudEl.style.opacity = covered ? '0.15' : '1';
}

// ---------- 点検の口 ----------
function getState() {
  const px = state.player.x, pz = state.player.z;
  const near = trees
    .filter((t) => t.state === 'grown')
    .sort((a, b) =>
      (Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)))
    .slice(0, 12)
    .map((t) => ({ id: t.id, x: t.x, z: t.z, r: 0.45, ready: true, golden: !!t.golden }));

  const spots = [
    // RULES: spots は全部 { id, kind, x, z, r, open }。置き場は最初から開いている。
    { id: 'depot', kind: 'depot', x: DEPOT.x, z: DEPOT.z, r: CFG.depotR, open: true },
    { id: 'pen', kind: 'pen', x: PEN_EXIT.x, z: PEN_EXIT.z, r: 1.5, open: pads.fence.done, animals: state.animals, out: state.penOut },
    { id: 'kitchen', kind: 'kitchen', x: pads.kitchen.x, z: pads.kitchen.z, r: CFG.padR,
      open: pads.kitchen.done, in: state.kitchenIn, out: state.kitchenOut,
      worker: Math.hypot(state.player.x - pads.kitchen.x, state.player.z - pads.kitchen.z) < CFG.padR ||
        workerAt('cook', pads.kitchen.x, pads.kitchen.z) },
    { id: 'shop', kind: 'shop', x: pads.shop.x, z: pads.shop.z, r: CFG.padR,
      open: pads.shop.done, shelf: state.shelf,
      queue: customersArr.filter((c) => c.mode !== 'leave').length,
      worker: pads.shop.done && (
        Math.hypot(state.player.x - pads.shop.x, state.player.z - pads.shop.z) < CFG.padR ||
        workerAt('seller', pads.shop.x, pads.shop.z)) },
  ];
  const padCopy = (p) => ({
    id: p.id, kind: 'pad', what: p.what, group: p.group, x: p.x, z: p.z, r: p.r, open: p.open,
    needWood: p.needWood, haveWood: p.haveWood, needMoney: p.needMoney, haveMoney: p.haveMoney,
    done: p.done, count: p.count,
  });
  spots.push(padCopy(pads.fence), padCopy(pads.hut), padCopy(pads.kitchen), padCopy(pads.shop));
  for (const p of hirePads) spots.push(padCopy(p));
  for (const p of expandPads) spots.push(padCopy(p));
  for (const p of upgradePads) spots.push(padCopy(p));

  // 今動いている物: 主人公 (キーを押している間) + 客 + 動物 + 雇った人 + 飛ぶ物とお金
  const movingCount =
    (keys.size > 0 ? 1 : 0) + critters.length + animalsArr.length + customersArr.length +
    flights.length + chips.length + coins.length +
    workersArr.reduce((n, w) => n + (w.moving ? 1 : 0), 0);

  return {
    phase: state.phase,
    time: state.time,
    player: { x: state.player.x, z: state.player.z },
    carry: { wood: state.carry.wood, meat: state.carry.meat, dish: state.carry.dish },
    carryMax: state.carryMax,
    wood: state.wood,
    money: state.money,
    animals: state.animals,
    totals: { ...state.totals },
    workers: { ...state.workers },
    trees: near,
    spots,
    combo: chopCombo, // 続けて切っている数 (気持ちよさ。点検の手は使わない)
    customers: customersArr.slice(0, CFG.customerMax).map((c) => ({ x: c.x, z: c.z, big: !!c.big })),
    moving: movingCount,
  };
}

function advance(sec) {
  const n = Math.round(sec * 30);
  const t0 = state.time;
  for (let i = 0; i < n; i++) step(1 / 30);
  // 足し算の丸めズレを直して、ちょうど sec 進んだことにする
  // (一時停止中は step が 何も しないので、time も 進めない)
  if (state.phase === 'play') state.time = t0 + sec;
}

function bench(n) {
  while (critters.length < n) spawnCritter();
  camDistScale = 1.8; //  camera を引いて写るように
}

window.__game = { renderer, scene, camera, getState, debug: { advance, bench } };

// ---------- 接地の影の更新 (毎フレーム。見た目だけ) ----------
function updateContactShadows() {
  csCount = 0;
  // 木 (切り株・芽の時は足元に影を付けない)
  for (const t of trees) {
    if (t.state === 'grown' || t.state === 'chopping' || t.state === 'falling') {
      csAdd(t.x, t.z, 1.05 * t.s, { off: 0.3 });
    }
  }
  // 主人公 (歩いても影は地面に付いたまま。ずらしは定数なのでちらつかない)
  csAdd(state.player.x, state.player.z, 0.5, { off: 0.22 });
  // 動物 (はねても影は地面のまま)
  for (const a of animalsArr) csAdd(a.x, a.z, 0.46, { off: 0.2 });
  // 客
  for (const c of customersArr) csAdd(c.x, c.z, 0.4, { off: 0.2 });
  // 雇った人
  for (const w of workersArr) csAdd(w.x, w.z, 0.44, { off: 0.2 });
  // 建物 (建っている時だけ。平面の楕円を影の向きへずらして浮きを見せない)
  csAdd(-7, -9, 2.3, { off: 0.5, sx: 1.3, sz: 1.1 });            // 家
  csAdd(DEPOT.x, DEPOT.z, 1.7, { off: 0.4, sx: 1.25, sz: 1.0 }); // 木材置き場
  csAdd(WINDMILL.x, WINDMILL.z, 0.8, { off: 0.35 });             // 風車
  if (pads.hut.done) csAdd(HUT.x, HUT.z, 1.9, { off: 0.45, sx: 1.2, sz: 1.1 });
  if (pads.kitchen.done) csAdd(KITCHEN.x, KITCHEN.z, 2.0, { off: 0.45, sx: 1.15, sz: 1.1 });
  if (pads.shop.done) csAdd(SHOP.x, SHOP.z, 2.2, { off: 0.45, sx: 1.2, sz: 1.05 });
  // 柵の支柱 (建っている時だけ。支柱は 細いので 小さい接地の影で 浮きを見せない。I10 2周目)
  if (pads.fence.done) for (const [x, z] of FENCE1_POSTS) csAdd(x, z, 0.26, { off: 0.18 });
  if (expandPads.some((p) => p.what === 'pen:2' && p.done)) for (const [x, z] of FENCE2_POSTS) csAdd(x, z, 0.26, { off: 0.18 });
  if (expandPads.some((p) => p.what === 'pen:3' && p.done)) for (const [x, z] of FENCE3_POSTS) csAdd(x, z, 0.26, { off: 0.18 });
  // 大きなかまど (kitchen:2) と 2 つ目の棚 (shop:2) も 接地の影を付ける
  if (expandPads.some((p) => p.what === 'kitchen:2' && p.done)) csAdd(-4.3, 10.3, 1.05, { off: 0.4, sx: 1.15, sz: 0.95 });
  if (expandPads.some((p) => p.what === 'shop:2' && p.done)) csAdd(SHOP_SHELF2.x, SHOP_SHELF2.z, 0.8, { off: 0.3, sx: 1.3, sz: 0.85 });
  // 小動物 (タイトルと bench の飾り。村の影を夺わないよう最後に並べる)
  for (const c of critters) csAdd(c.x, c.z, 0.3, { off: 0.2 });
  contactInst.count = csCount;
  if (csCount > 0) contactInst.instanceMatrix.needsUpdate = true;
}

// ---------- 実行ループ ----------
let last = performance.now();
let saveT = 0; // 実時間 5 秒ごとの保存のためのため
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (state.phase === 'title') {
    titleT += dt;
    updateTitleCamera(dt);
    updateCritters(dt);
    updateTitleSway();
    updateAmbientLife(dt); // けむり・雲の影・蝶・鳥・風車 (見た目だけ)
  } else if (state.phase === 'play') {
    step(dt);
    updateHud();
    saveT += dt;
    if (saveT >= 5) { saveT = 0; saveGame(); } // 実時間で 5 秒ごと
  }
  updateContactShadows();
  updatePadLabels();
  updateGuide(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}
refreshTitle();
spawnTitleCritters(); // タイトルの後ろで村がうごいているように
requestAnimationFrame(frame);