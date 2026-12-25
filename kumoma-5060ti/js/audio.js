// 雲間の灯台 - 音 (WebAudio で作る効果音。外部の音源・ファイルは使わない)
// ART「音」の項目: 撃つ (塔ごとに違う)・当たる・倒す (敵ごとに違う)・置く・強くする・売る・
// 命が減る・波の始め・ボスが来た・勝ち・負け。最初のクリックか Enter で initAudio() が呼ばれる。
//
// 音の大きさをそろえる方法:
//   (1) 全ての音を master gain (0.5) → DynamicsCompressor (閾値 -16dB・比率 5) に通す。
//       同時に鳴っても上限でおさえられる (クリップしない)。
//   (2) 音ごとに peak を決める時「よく鳴る物は小さく・イベントは大きく」の基準を持つ
//       (撃つ音 0.07〜0.42・倒す音 0.05〜0.4・UI 0.06〜0.26・波/ボス/勝敗 0.12〜0.4)。
//   (3) 同じ音が詰まりすぎないよう、音ごとの最小間隔 (gate) と同時声数の上限 (voices) を持つ。
//       倒す音は群れが同時に倒れても 1 音にまとめられる (gate 60ms 程度)。
//
// I29 2周目 (前回の周 = 回 30 より一段良く):
//   (A) 位置音: 撃つ・当たる・倒すは出来事の場所 (pos) から鳴る。
//       setListener() で渡したカメラの位置と右方向から、左右のパン (StereoPanner)
//       と距離による減衰 (遠い所ほど小さい) を voices ごとの gain で掛ける。
//       UI の音 (置く・強くする・売る・波・勝敗など) は中央のまま (出来事の場所と無関係)。
//   (B) 残響: 位置音だけを短い残響 (Convolver + その場で作る 1 秒の減衰ノイズの IR)
//       に少し送る。「雲の海の上の空間」の気配だけを出す (音楽と UI は残響なし)。
//   (C) 塔の段ごとの撃つ音: Lv2/Lv3 は少し高く重たくなる (塔の育ちが音で読める)。
//   (D) 小さいスライム (scale 0.55) の倒す音は高い (大きい物と小さい物の差が音で読める)。
//   (E) M キーで音の消し/戻し (toggleMute)。master gain を 0.03 秒かけて動かす (カタカタ鳴らない)。
//
// I29 3周目 (前回の周 = 2周目 より一段良く):
//   (F) 環境音の bed: 高い所の風 (bandpass ノイズ + 遅い LFO の呼吸) と
//       滝の水音 (低いゴロゴロ + 高いはじけ)。滝の音量はカメラと最も近い滝の距離で
//       setListener から毎フレーム駆動 (95 を超えると消える・横ズレでパン)。
//       continuous な音なので声数の上限 (MAX_VOICES) には数えない (音楽と同じ)。
//       どちらも master を通る (M で消せる) し、peak は 0.02〜0.11 と很小声
//       (効果音 0.05〜0.42 の下にあるので出来事がかすまない)。
//   (G) 距離のこもりの音: 位置音 (撃つ・当たる・倒す) にローパスを掛ける。
//       16 より手前は透明 (15000Hz)・遠いほど cutoff が下がる (遠くの爆発がこもる)。
//       残響の送りもこもり後の信号から取る (遠くの残響も暗くなる)。
// AudioContext が作れない環境 (音なしのブラウザなど) では ctx = null のままになり、
// 全ての sfx は何もしない (例外を出さないので console のエラーも増えない)。
// StereoPanner / Convolver が無い環境でも、位置音は中央・無残響で従来通り鳴る (ガード付き)。

let ctx = null;
let master = null;
let noiseBuf = null;
let spaceIn = null;  // 残響の送り口 (位置音だけが送る)。作れない時は null。
let voices = 0; // 鳴っている声 (ノード) の数
const MAX_VOICES = 28;
const MASTER_LEVEL = 0.5; // master gain の既定 (音ごとの peak と合わせてそろえる)
let muted = false; // M キーでの消し/戻し
const gate = Object.create(null); // 音ごとの最小間隔 (ctx.currentTime で測る)
let falls = null;   // 滝の位置 (I29 3周目)。舞台を作った時に main.js から setFalls で渡す。
let ambWater = null; // 滝の環境音 { gain, pan } (作れない時は null)
let ambWind = null;  // 高い所の風の環境音 { gain }
let waterCur = 0;    // 滝の音量の現在値 (目標へ毎フレームなめらかに寄せる)

// カメラの位置と右方向 (水平)。frame() から毎フレーム setListener で渡す。
// list.rx/rz は xz 平面の右向きベクトル (パンの左右の基準)。
const list = { x: 0, y: 0, z: 0, rx: 1, rz: 0 };
export function setListener(px, py, pz, rx, rz) {
  list.x = px; list.y = py; list.z = pz;
  const l = Math.hypot(rx, rz) || 1;
  list.rx = rx / l; list.rz = rz / l;
  updateAmbient(); // 滝の環境音の音量とパン (I29 3周目)
}

// 滝の位置 (world.falls: [{ax, az, topY, botY}])。舞台を作った時に呼ぶ。
// null / 空なら滝なし (環境音は 0 へ寄る)。stage の作り替えでも呼べばよい。
export function setFalls(list_) {
  falls = (list_ && list_.length)
    ? list_.map(f => ({ x: f.ax, z: f.az, y: (f.topY + f.botY) / 2 }))
    : null;
}

// 滝の音量: カメラと最も近い滝の距離で決める (setListener から毎フレーム呼ばれる)。
// 目標へなめらかに寄せる (クリックしない・每フレームの node 生成はない)。
// 95 を超えると 0 へ。パンは最も近い滝の横ズレ (list の右方向への成分) で決める。
function updateAmbient() {
  if (!ctx || !ambWater) return;
  let target = 0;
  let bx = 0, bz = 0, bd = 1;
  if (falls && falls.length) {
    let best = 1e9;
    for (const f of falls) {
      const dx = f.x - list.x, dz = f.z - list.z;
      const d2 = dx * dx + dz * dz;
      if (d2 < best) { best = d2; bx = dx; bz = dz; }
    }
    const d = Math.sqrt(best);
    bd = Math.max(1, d);
    target = 0.11 * Math.max(0, 1 - d / 95); // peak 0.11 (効果音より很小声)
  }
  waterCur += (target - waterCur) * 0.06; // ~0.3 秒の平滑 (環境音なのでフレーム依存でよい)
  ambWater.gain.gain.value = waterCur;
  if (ambWater.pan) {
    const lat = bx * list.rx + bz * list.rz;
    ambWater.pan.pan.value = Math.max(-0.6, Math.min(0.6, lat / (bd + 12)));
  }
}

// 環境音の bed (I29 3周目): 風 + 滝。どちらも loop するノイズ源を 1 度だけ作る。
// track() しない (continuous な音は声数の上限に入れない — 音楽と同じ決まり)。
// master を通る (M で消せる)。作れない環境では null のまま (遊びはいつも通り)。
function buildAmbient() {
  try {
    // 風: 430Hz 前後の細い連続音。LFO (0.06Hz) が音量をゆっくり呼吸させる。
    const wSrc = ctx.createBufferSource();
    wSrc.buffer = noiseBuf; wSrc.loop = true;
    const wF = ctx.createBiquadFilter();
    wF.type = 'bandpass'; wF.frequency.value = 430; wF.Q.value = 0.5;
    const wG = ctx.createGain(); wG.gain.value = 0.02;
    wSrc.connect(wF); wF.connect(wG); wG.connect(master);
    const lfo = ctx.createOscillator();
    lfo.type = 'sine'; lfo.frequency.value = 0.06;
    const lfoG = ctx.createGain(); lfoG.gain.value = 0.009;
    lfo.connect(lfoG); lfoG.connect(wG.gain); // 音量パラメータの変調
    wSrc.start(); lfo.start();
    ambWind = { gain: wG };
    // 滝: 低いゴロゴロ (lowpass 420) + 高いはじけ (bandpass 1500) を混ぜる。
    // mix の音量は updateAmbient が距離で駆動する (初期 0)。
    const mix = ctx.createGain(); mix.gain.value = 0;
    const rSrc = ctx.createBufferSource();
    rSrc.buffer = noiseBuf; rSrc.loop = true;
    const rF = ctx.createBiquadFilter();
    rF.type = 'lowpass'; rF.frequency.value = 420;
    const rG = ctx.createGain(); rG.gain.value = 0.75;
    rSrc.connect(rF); rF.connect(rG); rG.connect(mix);
    const hSrc = ctx.createBufferSource();
    hSrc.buffer = noiseBuf; hSrc.loop = true;
    const hF = ctx.createBiquadFilter();
    hF.type = 'bandpass'; hF.frequency.value = 1500; hF.Q.value = 0.7;
    const hG = ctx.createGain(); hG.gain.value = 0.3;
    hSrc.connect(hF); hF.connect(hG); hG.connect(mix);
    let pan = null;
    if (ctx.createStereoPanner) {
      pan = ctx.createStereoPanner();
      mix.connect(pan); pan.connect(master);
    } else {
      mix.connect(master); // パナーが無い環境では中央で鳴る
    }
    ambWater = { gain: mix, pan };
    rSrc.start(); hSrc.start();
  } catch (e) {
    ambWind = null; ambWater = null; // 環境音が作れなくても遊びは続ける
  }
}

export function toggleMute() {
  muted = !muted;
  if (master && ctx) {
    try {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(muted ? 0 : MASTER_LEVEL, t, 0.03); // クリックしないように少しだけなめらかに
    } catch (e) { /* 音が鳴れなくても遊びは続ける */ }
  }
  return muted;
}

// 最初のクリックか Enter から呼ぶ (RULES/ART)。何度呼んでも安全 (2 回目以降は resume だけ)。
export function initAudio() {
  try {
    if (ctx) {
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return;
    }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : MASTER_LEVEL; // 全体の音量 (M で消してあるなら 0 から始める)
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.knee.value = 24;
    comp.ratio.value = 5;
    comp.attack.value = 0.004;
    comp.release.value = 0.18;
    master.connect(comp);
    comp.connect(ctx.destination);
    // 白ノイズ 1 秒 (爆破・石・雲の粒などの材料)。再生ごとに別の所から読む。
    const n = Math.floor(ctx.sampleRate);
    noiseBuf = ctx.createBuffer(1, n, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
    // 残響 (I29 2周目): 位置音だけを短い IR で少し湿らせる。Convolver が無い環境では作らない。
    if (ctx.createConvolver) {
      const conv = ctx.createConvolver();
      conv.buffer = makeIR(ctx);
      const wet = ctx.createGain();
      wet.gain.value = 0.3; // 湿る量 (気配程度。音の厚みを消さない)
      spaceIn = ctx.createGain();
      spaceIn.gain.value = 1;
      spaceIn.connect(conv); conv.connect(wet); wet.connect(master);
    }
    // 環境音の bed (I29 3周目): 風 + 滝。initAudio の 1 回だけ作られる (ctx ガードの内側)。
    buildAmbient();
  } catch (e) {
    ctx = null; // 音が作れなくても遊びは続ける
  }
}

// 残響の impulse response: 1 秒の減衰ノイズ (one-pole のローパスで暗くした尾)。
// 「石と雲の間の広い空間」の気配だけを作る (既存の音源の IR は使わない)。
function makeIR(c) {
  const dur = 1.0;
  const n = Math.max(1, Math.floor(c.sampleRate * dur));
  const buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    for (let i = 0; i < n; i++) {
      const v = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2.6);
      last += 0.3 * (v - last);
      d[i] = last * 0.8;
    }
  }
  return buf;
}

function ready() {
  if (!ctx) return false;
  if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
  return true;
}

// 音楽モジュール (music.js) 用: 音が使える時だけ { ctx, master } を返す。
// 作れていない時 (ctx = null) は null なので、music 側は何もしない (console のエラーも増えない)。
// ambWater / ambWind はテストと後の回 (環境音の調整) のための口。
export function getAudio() {
  return ctx ? { ctx, master, ambWater, ambWind } : null;
}

// 同じ音を詰めすぎない: 音ごとに最小間隔 (gap 秒) と同時声数の上限を持つ。
// always = 大きなイベント (ボス・勝敗) は声数の上限を無視して鳴らす。
function canPlay(name, gap, always = false) {
  if (!ready()) return false;
  const t = ctx.currentTime;
  if (gate[name] !== undefined && t - gate[name] < gap) return false;
  if (!always && voices >= MAX_VOICES) return false;
  gate[name] = t;
  return true;
}

// 鳴っている声の数を追跡 (onended で減らす)。
function track(node) {
  voices++;
  node.onended = () => { voices = Math.max(0, voices - 1); };
}

// エンベロープ: a 秒で peak まで立ち上がり、dur 秒で 0 へ戻る。
// (指数関数では 0 にできないので 0.0001 まで下げる)
function env(param, t0, a, peak, dur) {
  param.setValueAtTime(0.0001, t0);
  param.linearRampToValueAtTime(peak, t0 + a);
  param.exponentialRampToValueAtTime(0.0001, t0 + dur);
}

// オシレーターの音 1 つ (type: sine/triangle/square/sawtooth・f0→f1 へ周波数変化)
// dest: 繋ぎ先 (既定 master)。位置音は voices ごとの gain → panner を通してここに来る。
function tone(type, f0, f1, t0, dur, peak, attack = 0.005, dest = master) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
  const g = ctx.createGain();
  env(g.gain, t0, attack, peak, dur);
  o.connect(g); g.connect(dest);
  o.start(t0); o.stop(t0 + dur + 0.02);
  track(o);
}

// ノイズの音 (filter: lowpass/highpass/bandpass・周波数 f0→f1・Q は bandpass で効く)
function noise(t0, dur, peak, filterType, f0, f1, q = 1, attack = 0.004, dest = master) {
  const s = ctx.createBufferSource();
  s.buffer = noiseBuf;
  s.loop = true;
  const f = ctx.createBiquadFilter();
  f.type = filterType;
  f.frequency.setValueAtTime(f0, t0);
  if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t0 + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  env(g.gain, t0, attack, peak, dur);
  s.connect(f); f.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 0.5); s.stop(t0 + dur + 0.02);
  track(s);
}

// 小さなランダム変化 (±k) — 同じ音を毎回少し変えて単調さ防ぐ
const rnd = (v, k = 0.06) => v * (1 + (Math.random() * 2 - 1) * k);

// 鳴らす (gate と声数の検査 → 合成 → 例外は飲み込む: 音が鳴れなくても遊びは続ける)
// pos ({x,y,z}) を渡すと位置音になる: カメラ (setListener) からの方向でパンし、
// 距離で小さくなる (16 より手前は等しい大きさ・36 ごとに半分)。少し残響にも送る。
function play(name, gap, fn, always = false, pos = null) {
  if (!canPlay(name, gap, always)) return;
  let dest = master;
  if (pos && ctx.createStereoPanner) {
    try {
      const dx = pos.x - list.x, dy = pos.y - list.y, dz = pos.z - list.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const att = Math.max(0.18, 1 / (1 + Math.max(0, d - 16) / 36)); // 距離減衰 (遠い程小さい)
      const lat = dx * list.rx + dz * list.rz; // 右方向への横ズレ
      const pan = Math.max(-0.7, Math.min(0.7, lat / (d + 10)));
      const g = ctx.createGain();
      g.gain.value = att;
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      // 距離のこもり (I29 3周目): 遠いほどローパスの cutoff が下がる。
      // 16 より手前は透明 (15000Hz)・52 で ~3300Hz・88 で ~1900Hz (下限 500)。
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = Math.max(500, 15000 / (1 + Math.max(0, d - 16) / 10));
      lp.Q.value = 0.4;
      g.connect(p); p.connect(lp); lp.connect(master);
      if (spaceIn) {
        const s = ctx.createGain();
        s.gain.value = 0.5 * att; // 残響の送り (乾の半分以下・こもり後の信号から)
        lp.connect(s); s.connect(spaceIn);
      }
      dest = g;
    } catch (e) { dest = master; } // パナーが作れなくても中央で鳴る
  }
  try { fn(ctx.currentTime, dest); } catch (e) { /* 無音で続行 */ }
}

export const sfx = {
  // ---- 撃つ (塔ごとに違う・段ごとに少し変わる・位置音) ----
  // 連針塔: 短い「キッ」(速く撃つ塔なので小さい)。Lv2/Lv3 は少し高く、Lv3 で明るい倍音 1 つ。
  shootNeedle(pos, level = 1) {
    play('shootNeedle', 0.045, (t, dest) => {
      const k = 1 + 0.07 * (level - 1);
      tone('triangle', rnd(1900 * k), 700 * k, t, 0.055, 0.14, 0.005, dest);
      noise(t, 0.025, 0.07, 'highpass', 3200 * k, 3200, 1, 0.004, dest);
      if (level >= 3) tone('triangle', rnd(2600 * k), 1500 * k, t, 0.04, 0.05, 0.004, dest);
    }, false, pos);
  },
  // 爆破塔: 低い「ドン」。Lv2/Lv3 は少し低く重たくなる (尾が伸びる)。
  shootCannon(pos, level = 1) {
    play('shootCannon', 0.08, (t, dest) => {
      const k = 1 - 0.06 * (level - 1);
      tone('sine', rnd(150 * k), 45 * k, t, 0.22 + 0.03 * (level - 1), 0.42, 0.005, dest);
      noise(t, 0.18, 0.22, 'lowpass', 900 * k, 180, 1, 0.004, dest);
      if (level >= 2) noise(t + 0.02, 0.12, 0.1, 'bandpass', 500, 220, 1.2, 0.01, dest);
    }, false, pos);
  },
  // 霜塔: 冷たい「シャー」(霜の輪を放つ音)。Lv2/Lv3 は高いきしみが足される。
  shootFrost(pos, level = 1) {
    play('shootFrost', 0.12, (t, dest) => {
      const k = 1 + 0.05 * (level - 1);
      noise(t, 0.3, 0.12, 'bandpass', 2600 * k, 900 * k, 1.4, 0.004, dest);
      tone('sine', 1250 * k, 1750 * k, t, 0.24, 0.045, 0.02, dest);
      if (level >= 3) tone('sine', 2100 * k, 2600 * k, t + 0.05, 0.2, 0.03, 0.02, dest);
    }, false, pos);
  },
  // 雷導塔: 「バチッ」(はじける電気)。Lv2 以上ではじける音が 1 つ増える。
  shootChain(pos, level = 1) {
    play('shootChain', 0.09, (t, dest) => {
      const k = 1 + 0.06 * (level - 1);
      noise(t, 0.1, 0.16, 'highpass', 3400 * k, 2200, 1, 0.004, dest);
      tone('sawtooth', rnd(880 * k), 170, t, 0.11, 0.1, 0.005, dest);
      if (level >= 2) noise(t + 0.04, 0.07, 0.08, 'highpass', 4200, 3000, 1, 0.003, dest);
    }, false, pos);
  },

  // ---- 当たる (位置音) ----
  // 小さな「カッ」。scale > 1 で bigger (砲弾の着弾など)。群れでも gate で 1 音にまとまる。
  hit(scale = 1, pos = null) {
    play('hit', 0.05, (t, dest) => {
      noise(t, 0.035, 0.09 * scale, 'highpass', 2400, 1800, 1, 0.004, dest);
      if (scale > 1) tone('sine', 220, 90, t, 0.12, 0.08 + 0.12 * (scale - 1), 0.005, dest);
    }, false, pos);
  },

  // ---- 倒す (敵ごとに違う・位置音) ----
  // ゼンマイの歩き手: 歯車が散る金属音 (外れた 3 部品が短く鳴って止まる)。big は低い。
  killWalker(big = false, pos = null) {
    play('killWalker', 0.06, (t, dest) => {
      const k = big ? 0.6 : 1;
      tone('square', rnd(520 * k), 480 * k, t, 0.1, 0.09, 0.005, dest);
      tone('square', rnd(790 * k), 700 * k, t + 0.012, 0.09, 0.07, 0.005, dest);
      tone('square', rnd(1180 * k), 980 * k, t + 0.02, 0.08, 0.05, 0.005, dest);
      noise(t, 0.06, 0.12, 'bandpass', 1900, 1200, 2, 0.004, dest);
    }, false, pos);
  },
  // ゼンマイの鳥: 軽めのティン (高い 2 部品 + 短い風切り)
  killBird(pos = null) {
    play('killBird', 0.06, (t, dest) => {
      tone('square', rnd(950), 820, t, 0.08, 0.07, 0.005, dest);
      tone('square', rnd(1420), 1180, t + 0.015, 0.07, 0.05, 0.005, dest);
      noise(t, 0.05, 0.08, 'highpass', 4200, 3000, 1, 0.004, dest);
    }, false, pos);
  },
  // 雲のスライム: 雲の粒がほぐれる柔らかな「ぷわ」(立ち上がりのない音)。
  // scale が小さい (分かれた小さいスライム) ほど高くなる (大きい物と小さい物の差が音で読める)。
  killSlime(scale = 1, pos = null) {
    play('killSlime', 0.06, (t, dest) => {
      const k = 1 + (1 - Math.min(1.2, scale)) * 0.5;
      noise(t, 0.26, 0.16, 'lowpass', 750 * k, 240 * k, 0.8, 0.02, dest);
      tone('sine', rnd(300 * k), 120 * k, t, 0.2, 0.08, 0.02, dest);
    }, false, pos);
  },
  // 石のゴーレム: 石が割れて崩れる (低い擦れ + 重なり合う 3 つのドスン)
  killGolem(pos = null) {
    play('killGolem', 0.08, (t, dest) => {
      noise(t, 0.4, 0.24, 'lowpass', 520, 110, 0.9, 0.01, dest);
      tone('sine', rnd(95), 48, t, 0.16, 0.3, 0.005, dest);
      tone('sine', rnd(80), 42, t + 0.07, 0.16, 0.24, 0.005, dest);
      tone('sine', rnd(70), 38, t + 0.15, 0.2, 0.2, 0.005, dest);
    }, false, pos);
  },
  // ボス: 大きい爆発 (長い低音 + 重なるドスン + はじける断片)
  killBoss(pos = null) {
    play('killBoss', 0.2, (t, dest) => {
      noise(t, 0.9, 0.4, 'lowpass', 1400, 70, 0.8, 0.01, dest);
      tone('sine', 130, 28, t, 0.8, 0.4, 0.01, dest);
      tone('sine', 90, 35, t + 0.12, 0.6, 0.3, 0.005, dest);
      noise(t + 0.1, 0.3, 0.2, 'bandpass', 900, 300, 1.2, 0.004, dest);
    }, false, pos);
  },

  // ---- 塔の操作 ----
  // 置く: 石の台に座る「トッ」
  place() {
    play('place', 0.05, (t) => {
      noise(t, 0.05, 0.18, 'lowpass', 1300, 500);
      tone('sine', rnd(230), 105, t, 0.13, 0.26);
    });
  },
  // 強くする: 3 音が階段のように上がる
  upgrade() {
    play('upgrade', 0.05, (t) => {
      tone('triangle', 523, 523, t, 0.1, 0.13);
      tone('triangle', 659, 659, t + 0.07, 0.1, 0.13);
      tone('triangle', 784, 784, t + 0.14, 0.22, 0.15);
    });
  },
  // 売る: 2 音が下がり + 小さな金貨の音
  sell() {
    play('sell', 0.05, (t) => {
      tone('triangle', 700, 700, t, 0.09, 0.11);
      tone('triangle', 500, 500, t + 0.08, 0.14, 0.11);
      tone('sine', 1568, 1568, t + 0.02, 0.12, 0.06);
    });
  },
  // 狙い方の切替 (T): 歯車が掛かるような小さな機械音 2 音 (UI の大きさ)
  aimSwitch() {
    play('aimSwitch', 0.05, (t) => {
      tone('square', rnd(620), 620, t, 0.045, 0.07);
      tone('square', rnd(930), 930, t + 0.05, 0.06, 0.07);
      noise(t, 0.03, 0.04, 'highpass', 2600, 2000);
    });
  },

  // ---- 出来事 ----
  // 命が減る: 灯台が攻められた — ざらつく 2 音 (半音のぶつかり) が下へ沈む
  lifeLost() {
    play('lifeLost', 0.18, (t) => {
      tone('sawtooth', 233, 220, t, 0.34, 0.12, 0.01);
      tone('sawtooth', 220, 208, t, 0.34, 0.12, 0.01);
      tone('sine', 420, 190, t + 0.02, 0.3, 0.1);
    });
  },
  // 準備のカウントダウン (I03 3周目): 残り 5 秒から 1 秒ごとの小さな音。最後の 1 秒は高く明るく。
  // gate は 0.08 秒 (1 秒に 1 回なので重ならない)。很小な音なので群れの中でも読める。
  tick(hi = false) {
    play('tick', 0.08, (t) => {
      tone('sine', hi ? 1568 : 1046, hi ? 1568 : 1046, t, 0.05, hi ? 0.085 : 0.055, 0.004);
      noise(t, 0.025, hi ? 0.05 : 0.03, 'highpass', 3200, 2600, 1, 0.003);
    });
  },
  // 波の始め: 門から群れが出る — 短 2 音の呼び
  waveStart() {
    play('waveStart', 0.1, (t) => {
      tone('sawtooth', 233, 233, t, 0.12, 0.14, 0.01);
      tone('sawtooth', 311, 311, t + 0.13, 0.26, 0.16, 0.01);
      noise(t, 0.1, 0.05, 'lowpass', 800, 400);
    });
  },
  // ボスが来た: 低い drones がうなり、床が鳴る (声数の上限を無視して鳴らす)
  bossIncoming() {
    play('boss', 0.3, (t) => {
      tone('sawtooth', 55, 55, t, 1.2, 0.22, 0.12);
      tone('sawtooth', 82.5, 82.5, t, 1.2, 0.16, 0.15);
      tone('sine', 110, 55, t + 0.1, 1.0, 0.18, 0.1);
      noise(t, 1.0, 0.18, 'lowpass', 160, 90, 0.8, 0.1);
    }, true);
  },
  // ボスの突進 (回 72): 低いドスン + 短い上昇音 (声数の上限を無視して鳴らす)
  bossCharge() {
    play('bossCharge', 0.26, (t) => {
      tone('sawtooth', 65, 42, t, 0.7, 0.2, 0.08);
      tone('sine', 92, 55, t + 0.05, 0.55, 0.16, 0.06);
      noise(t, 0.55, 0.15, 'lowpass', 240, 110, 0.8, 0.08);
    }, true);
  },
  // ボスの锅炉過圧 (回 118): 蒸気が爆ぜる — 低いドスン + 高い hiss の尾を 2 段
  // (突進のドスンと区別できる高さのノイズ。声数の上限を無視して鳴らす)
  bossSurge() {
    play('bossSurge', 0.3, (t) => {
      tone('sawtooth', 58, 36, t, 0.8, 0.2, 0.09);
      noise(t, 0.75, 0.17, 'highpass', 850, 480, 0.9, 0.05);  // 蒸気の hiss (長い尾)
      noise(t + 0.07, 0.5, 0.1, 'bandpass', 2400, 1300, 1.2, 0.05); // 上のがすれる音
    }, true);
  },
  // 勝ち: 明るい 4 音の階段 + 高い輝き
  victory() {
    play('victory', 0.3, (t) => {
      tone('triangle', 523, 523, t, 0.16, 0.15);
      tone('triangle', 659, 659, t + 0.13, 0.16, 0.15);
      tone('triangle', 784, 784, t + 0.26, 0.16, 0.15);
      tone('triangle', 1047, 1047, t + 0.39, 0.5, 0.17);
      tone('sine', 2093, 2093, t + 0.39, 0.4, 0.05, 0.02);
    }, true);
  },
  // 負け: 低く沈む 4 音
  defeat() {
    play('defeat', 0.3, (t) => {
      tone('triangle', 330, 330, t, 0.26, 0.15);
      tone('triangle', 262, 262, t + 0.22, 0.26, 0.15);
      tone('triangle', 220, 220, t + 0.44, 0.26, 0.14);
      tone('triangle', 165, 165, t + 0.66, 0.6, 0.15);
      tone('sine', 110, 82, t + 0.66, 0.7, 0.12, 0.05);
    }, true);
  },
};