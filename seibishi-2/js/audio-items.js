// アイテムの音 (037): js/audio.js から分けた file (1 file 400 行の決まり)。
// WebAudio の合成だけ。
//   item  … アイテムを取った時。明るい 3 つの音 (ド・ミ・ソ、0.07 秒ずつ)
//   pump  … 押し出しポンプ。「ばしゃーん」(低い音 0.1 秒 + 水の雑音 0.6 秒)
//   crate … 箱が降り始めた時の小さな「ぴゅー」(高い sine の上がり)
//   battery … 予備電池 (051e)。「ウィーン」(sawtooth 120→480Hz) の後に「パチッ」
//   batteryend … 予備電池の効き終わり。低い「ウィーン」が下がる (480→160Hz)
//   magcan … 吸い寄せ缶 (051f)。「ひゅううん」(sine 300→900Hz・少しふるえ)
//   goldscrew … 金のねじ (051f)。ソ・シ・レ・高いソの 4 音 (triangle)
//   bell … 非常ベル (051g)。「ジリリリ」square 1200 と 1500Hz を 0.04 秒ずつ
//     かわるがわる・0.6 秒・大きさ 0.07・lowpass 4000
//   helmet … 鉄かぶと (051h)。取った時「カン」(sine 1320Hz・0.15 秒・大きさ 0.10)
//   clang … 鉄かぶと (051h)。防いだ時「カーン」(sine 880 と 1320Hz・余韻 0.5 秒・
//     大きさ 0.14)。sim の guardHit が sfx 'clang' を出す (js/sim/items/helmet.js)
//   lift … フォークリフト (052 → 053b)。取った時「ぶるんっ」(sawtooth 70→110Hz・
//     0.4 秒・lowpass 500) の後、乗っている間は低い走る音 (triangle 55Hz + 110Hz・
//     大きさ 0.05・速さで少し上下)。走る音は liftride / liftrideoff で止めもする
//   bonk … フォークリフト (052 → 053b)。はね飛ばしの「ぽこっ」(sine 320→180Hz・
//     0.08 秒 + 短いかねの音)。当たるたびに少しずつ高く (0.7 秒とぎれたら最初にもどす)
//   liftend … フォークリフト (052 → 053b)。終わり「ピッ、ピッ」(900Hz を 2 回・
//     バックの音)。走る音も止める
// api は audio.js の play の中から渡す ({ ctx, noiseBuf, tone, noise, mkBus, takeVoice })。

// 乗っている間の走る音 (053b)。1 回だけ作り、liftend / liftrideoff で止める。
let rideLoop = null;

function rideStart(api, now) {
  rideStop(api, now, 0.05);
  const bus = api.mkBus('liftride', 9.5);   // 8 秒 + 余白 (期限切れは prune が外す)
  const g = api.ctx.createGain();
  g.gain.setValueAtTime(0.0001, now);
  g.gain.linearRampToValueAtTime(0.05, now + 0.35);
  g.connect(bus);
  const o1 = api.ctx.createOscillator();
  o1.type = 'triangle';
  o1.frequency.value = 55;
  const o2 = api.ctx.createOscillator();
  o2.type = 'triangle';
  o2.frequency.value = 110;
  const g2 = api.ctx.createGain();
  g2.gain.value = 0.5;
  o1.connect(g);
  o2.connect(g2);
  g2.connect(g);
  o1.start(now + 0.3);
  o2.start(now + 0.3);
  rideLoop = { o1, o2, g };
}

function rideStop(api, now, fade) {
  if (rideLoop == null) return;
  const L = rideLoop;
  rideLoop = null;
  try {
    L.g.gain.cancelScheduledValues(now);
    L.g.gain.setValueAtTime(Math.max(0.0001, L.g.gain.value), now);
    L.g.gain.linearRampToValueAtTime(0.0001, now + fade);
    L.o1.stop(now + fade + 0.02);
    L.o2.stop(now + fade + 0.02);
  } catch (e) { /* 止まった後の呼び出しは無視 */ }
}

// ぽこっの高さ (当たるたびに少しずつ高く。0.7 秒とぎれたら最初にもどす)。
let bonkN = 0, bonkT = -9;

export function playItems(api, k, now, dx, dz) {
  if (k === 'item') {
    if (!api.takeVoice('item', 0.3)) return;
    const out = api.mkBus('item', 0.3, dx, dz);
    const notes = [523.25, 659.25, 783.99];
    for (let i = 0; i < 3; i++) {
      api.tone('triangle', notes[i], notes[i], now + i * 0.07, 0.09, 0.15, 0, out);
      api.tone('sine', notes[i] * 2, notes[i] * 2, now + i * 0.07, 0.06, 0.05, 0, out);
    }
  } else if (k === 'pump') {
    if (!api.takeVoice('pump', 0.75)) return;
    const out = api.mkBus('pump', 0.75, dx, dz);
    api.tone('sine', 170, 52, now, 0.1, 0.42, 0, out);
    api.noise(now + 0.02, 0.6, 0.3, 'bandpass', 2600, 480, out);
    api.noise(now + 0.06, 0.5, 0.16, 'lowpass', 900, 180, out);
  } else if (k === 'crate') {
    if (!api.takeVoice('crate', 0.22)) return;
    const out = api.mkBus('crate', 0.22, dx, dz);
    api.tone('sine', 680, 1500, now, 0.17, 0.07, 0, out);
  } else if (k === 'battery') {
    // 051e: 「ウィーン」(sawtooth 120 → 480Hz・0.35 秒・lowpass 1500)
    //   の後に「パチッ」(雑音 0.05 秒・highpass 2500)。
    if (!api.takeVoice('battery', 0.5)) return;
    const out = api.mkBus('battery', 0.5, dx, dz);
    api.tone('sawtooth', 120, 480, now, 0.35, 0.10, 1500, out);
    api.noise(now + 0.35, 0.05, 0.12, 'highpass', 2500, 0, out);
  } else if (k === 'batteryend') {
    // 051e: 効き終わり。「ウィーン」が下がる (480 → 160Hz・0.25 秒)。
    if (!api.takeVoice('batteryend', 0.3)) return;
    const out = api.mkBus('batteryend', 0.3, dx, dz);
    api.tone('sawtooth', 480, 160, now, 0.25, 0.05, 0, out);
  } else if (k === 'magcan') {
    // 051f: 「ひゅううん」。sine 300 → 900Hz・0.5 秒・大きさ 0.10・少しふるえ (6Hz)。
    if (!api.takeVoice('magcan', 0.6)) return;
    const out = api.mkBus('magcan', 0.6, dx, dz);
    const o = api.ctx.createOscillator();
    const g = api.ctx.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(300, now);
    o.frequency.exponentialRampToValueAtTime(900, now + 0.5);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.10, now + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    const lfo = api.ctx.createOscillator();   // 6Hz のふるえ (周波数を ±18Hz)
    const lg = api.ctx.createGain();
    lfo.type = 'sine';
    lfo.frequency.value = 6;
    lg.gain.value = 18;
    lfo.connect(lg);
    lg.connect(o.frequency);
    o.connect(g);
    g.connect(out);
    o.start(now); o.stop(now + 0.55);
    lfo.start(now); lfo.stop(now + 0.55);
  } else if (k === 'goldscrew') {
    // 051f: ソ・シ・レ・高いソ (784・988・1175・1568Hz) を 0.07 秒ずつ・
    //   大きさ 0.12。最後の音だけ 0.4 秒の余韻。
    if (!api.takeVoice('goldscrew', 0.75)) return;
    const out = api.mkBus('goldscrew', 0.75, dx, dz);
    const notes = [784, 988, 1175, 1568];
    for (let i = 0; i < 4; i++) {
      const last = i === 3;
      api.tone('triangle', notes[i], notes[i], now + i * 0.07, last ? 0.4 : 0.07, 0.12, 0, out);
    }
  } else if (k === 'bell') {
    // 051g: 「ジリリリ」。square 1200 と 1500Hz を 0.04 秒ずつかわるがわる・
    //   全部で 0.6 秒 (15 回)・大きさ 0.07・lowpass 4000。
    if (!api.takeVoice('bell', 0.7)) return;
    const out = api.mkBus('bell', 0.7, dx, dz);
    for (let i = 0; i < 15; i++) {
      const f = i % 2 === 0 ? 1200 : 1500;
      api.tone('square', f, f, now + i * 0.04, 0.04, 0.07, 4000, out);
    }
  } else if (k === 'helmet') {
    // 051h: 鉄かぶとを取った時。「カン」(sine 1320Hz・0.15 秒・大きさ 0.10)。
    if (!api.takeVoice('helmet', 0.2)) return;
    const out = api.mkBus('helmet', 0.2, dx, dz);
    api.tone('sine', 1320, 1320, now, 0.15, 0.10, 0, out);
  } else if (k === 'clang') {
    // 051h: 防いだ時。「カーン」(sine 880 と 1320Hz・余韻 0.5 秒・大きさ 0.14)。
    if (!api.takeVoice('clang', 0.6)) return;
    const out = api.mkBus('clang', 0.6, dx, dz);
    api.tone('sine', 880, 880, now, 0.5, 0.14, 0, out);
    api.tone('sine', 1320, 1320, now, 0.5, 0.14, 0, out);
  } else if (k === 'lift') {
    // 053b: 取った時「ぶるんっ」(sawtooth 70 → 110Hz・0.4 秒・lowpass 500)。
    //   の後に乗っている間の低い走る音を始める (liftride で速さで上下)。
    if (!api.takeVoice('lift', 0.5)) return;
    const out = api.mkBus('lift', 0.5, dx, dz);
    api.tone('sawtooth', 70, 110, now, 0.4, 0.12, 500, out);
    rideStart(api, now);
  } else if (k === 'liftride') {
    // 053b: 走っている間の走る音の上下 (n = 速さの割合 0〜1)。毎コマ呼ばれる。
    if (rideLoop != null) {
      const t = api.ctx.currentTime;
      const f = 55 * (1 + 0.08 * Math.min(1, Math.max(0, n || 0)));
      rideLoop.o1.frequency.linearRampToValueAtTime(f, t + 0.12);
      rideLoop.o2.frequency.linearRampToValueAtTime(f * 2, t + 0.12);
    }
  } else if (k === 'liftrideoff') {
    // 053b: 走る音を止める (終わりや S の切り替え。 liftend でも呼ばれるが無害)。
    rideStop(api, now, 0.1);
  } else if (k === 'bonk') {
    // 053b: はね飛ばし「ぽこっ」(sine 320 → 180Hz・0.08 秒 + 短いかねの音)。
    //   当たるたびに少しずつ高く (1 回につき +4.5%。0.7 秒とぎれたら最初にもどす)。
    if (now - bonkT > 0.7) bonkN = 0;
    bonkT = now;
    bonkN = Math.min(bonkN + 1, 12);
    const mul = 1 + bonkN * 0.045;
    if (!api.takeVoice('bonk', 0.15)) return;
    const out = api.mkBus('bonk', 0.15, dx, dz);
    api.tone('sine', 320 * mul, 180 * mul, now, 0.08, 0.16, 0, out);
    api.tone('sine', 1450 * mul, 1200 * mul, now + 0.01, 0.05, 0.05, 0, out);
  } else if (k === 'liftend') {
    // 053b: 終わり「ピッ、ピッ」(バックの音。900Hz を 2 回) + 走る音を止める。
    rideStop(api, now, 0.08);
    if (!api.takeVoice('liftend', 0.4)) return;
    const out = api.mkBus('liftend', 0.4, dx, dz);
    api.tone('sine', 900, 900, now, 0.07, 0.06, 0, out);
    api.tone('sine', 900, 900, now + 0.16, 0.07, 0.06, 0, out);
  }
}