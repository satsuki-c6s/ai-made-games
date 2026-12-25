// 音 (RULES 10)。全部 WebAudio で合成する。外の file は使わない。
// 最初のキーかクリックの後に鳴り始める (unlock)。M で消せる (toggle。フェードで止める)。
// 同時に鳴る数の上限: 「カン」(当たる) は 6 つまで (RULES 10)。全部で 20 声まで。
//   20 声がいっぱいの時、大事な音 (和音・ドン・ズン・警報・ガラガラ) は
//   一番古い「カン」を追い出して鳴らせる (カンの 6 つまでと 20 声は崩さない)。
// sim の S.sfx の目印 { k, n, x, z } を main.js が渡して鳴らす。
//   x・z が主人公からのずれの量 (main.js が計算) の時、左右にパンする (A02 3 周目)。
// 庭の広がり: 合成した残響 (雑音の減衰インパルスの Convolver) をうすく掛ける。
// 5 周目 (この回):
//   - 距離減衰: 遠い出来事はうすく (出来事の bus の gain。pan と同じ x・z から)。
//   - ダッキング: 大事な音 (ズン/警報/ガラガラ/和音/ドン) の直後の小さい音
//     (カン/ガシャ/チリ/足音) を稍々下げる (0.55 秒の窓)。
//   - 五声音階: ガシャとチリの上がりは全音の階段 (線形より音楽的に)。
//   - 大音の残響送: 大事な音は長く暗い 2 番目の残響を返す (M のフェードもここ)。
//   - 片付け: 期限切れの panner/bus/send を明示的に disconnect する (GC 任せにしない)。
//   上限 (カン 6・全部で 20 声) と sim の目印の形 { k, n, x, z } は不変。
export function createAudio() {
  let ctx = null;
  let master = null;
  let noiseBuf = null;
  let muted = false;
  let convBig = null;      // 大音の残響 (長い暗い IR。5 周目)
  let wetBig = null;       // 上の音量 (master を通らないので M のフェードもここ)
  let lastBig = -9;        // 大事な音が鳴った時刻 (ダッキングの基準)

  const ends = [];        // 鳴っている声 { t, kind }
  const killTimes = [];   // 直近 1 秒の倒した時刻 (ガシャを高くする)
  const screwTimes = [];  // 直近 1.2 秒のねじの時刻 (チリを高くする)
  const free = [];        // 期限切れのノード { t, nodes } (play で disconnect)
  const MAXV = 20;        // 全部で simultaneous の上限
  const MAXKAN = 6;       // 「カン」 simultaneous の上限 (RULES 10)
  const VOL = 0.4;        // マスターの音量
  const WETBIG = 0.5;     // 大音の残響の送り (M で 0 へ)
  const DUCK = 0.55;      // ダッキングの量 (小さい音を稍々下げる)
  const DUCKT = 0.55;     // ダッキングの窓 (秒)
  // 大事な音 (追い出しの側)。hit は一番古いカンから追い出される側。
  const PRIO = { hit: 0, kill: 1, screw: 1, horde: 1, level: 2, hurt: 2, zun: 2, alarm: 2, garagara: 2 };
  // 大音 = 残響を送る物 (値は送る量)。SMALL は大事な音の直後に稍々下がる側。
  const BIGSEND = { level: 0.22, hurt: 0.3, zun: 0.5, alarm: 0.35, garagara: 0.5 };
  const SMALL = { hit: 1, kill: 1, screw: 1, horde: 1 };
  // 五声音階 (半音)。続けて倒る/取るほど高く (線形より音楽的に。5 周目)。
  const PENTA = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];

  function prune(now) {
    for (let i = ends.length - 1; i >= 0; i--) if (ends[i].t <= now) ends.splice(i, 1);
    // 期限切れのノードを明示的に切り離す (F46 の「GC 任せをやめて片付ける」)。
    for (let i = free.length - 1; i >= 0; i--) {
      if (free[i].t <= now) {
        const ns = free[i].nodes;
        for (let j = 0; j < ns.length; j++) { try { ns[j].disconnect(); } catch (e) { /* Already gone */ } }
        free.splice(i, 1);
      }
    }
  }

  // 最初のキーかクリックの後に作る (ブラウザの自動再生の決まり)。
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = VOL;
    // 大群で何声も重なっても割れない様に、 compressor を 1 本挟む。
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -18;
    comp.knee.value = 20;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.15;
    master.connect(comp);
    comp.connect(ctx.destination);
    // 庭の広がり (A02 3 周目): 雑音の減衰で合成した残響をうすく掛ける。
    // 外の file は使わない。master の後なので M のフェードは両方に効く。
    if (ctx.createConvolver) {
      const irLen = Math.floor(ctx.sampleRate * 0.55);
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 2.8) * (i < 40 ? i / 40 : 1);
        }
      }
      const conv = ctx.createConvolver();
      conv.buffer = ir;
      const wet = ctx.createGain();
      wet.gain.value = 0.16;
      master.connect(conv);
      conv.connect(wet);
      wet.connect(comp);
    }
    // 大音の残響 (5 周目): より長くて暗い IR (減衰が急・頭のみフェードイン)。
    // 大事な音だけが送る。master の後ではないので M のフェードは wetBig 側で。
    if (ctx.createConvolver) {
      const irLen = Math.floor(ctx.sampleRate * 1.5);
      const ir = ctx.createBuffer(2, irLen, ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = ir.getChannelData(ch);
        for (let i = 0; i < irLen; i++) {
          const t = i / irLen;
          d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, 3.4) * (i < 60 ? i / 60 : 1);
        }
      }
      convBig = ctx.createConvolver();
      convBig.buffer = ir;
      wetBig = ctx.createGain();
      wetBig.gain.value = WETBIG;
      convBig.connect(wetBig);
      wetBig.connect(comp);
    }
    // 1 秒の白い雑音を作り回す (ガシャ・ズン・ガラガラ用)。
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    if (ctx.state === 'suspended') ctx.resume();
  }

  // 鳴らしてよい声か。kind='hit' の時だけ「カン」6 つまでの制限を見る。
  function takeVoice(kind, dur) {
    const now = ctx.currentTime;
    prune(now);
    if (kind === 'hit') {
      let hits = 0;
      for (const e of ends) if (e.kind === 'hit') hits++;
      if (hits >= MAXKAN) return false;
    }
    if (ends.length >= MAXV) {
      if ((PRIO[kind] || 0) < 2) return false;
      // 大事な音: 一番古い「カン」を追い出す。カンが無ければ一番古い声を追い出す。
      let idx = -1;
      for (let i = 0; i < ends.length; i++) if (ends[i].kind === 'hit') { idx = i; break; }
      if (idx < 0) idx = 0;
      ends.splice(idx, 1);
    }
    ends.push({ t: now + dur, kind });
    return true;
  }

  // 出来事 1 つごとの bus (5 周目): 距離減衰とダッキングを gain に乗せ、
  // パンと大音の残響の送りを繋ぐ。期限切れは prune で disconnect する。
  function mkBus(kind, dur, dx, dz) {
    const now = ctx.currentTime;
    let att = 1;
    if (Number.isFinite(dx) && Number.isFinite(dz)) {
      // 距離減衰: 22 離れていたらほぼいちばんうすい。大事都合で 0.45 まで。
      const dist = Math.sqrt(dx * dx + dz * dz);
      att = Math.min(1, Math.max(0.45, 1.15 - dist / 22));
    }
    if (SMALL[kind] && now - lastBig < DUCKT) att *= DUCK;
    const bus = ctx.createGain();
    bus.gain.value = att;
    const nodes = [bus];
    let out = bus;
    // パン: 14 離れていたら左右ほぼいっぱいです。StereoPanner が無い環境は真ん中のまま。
    if (ctx.createStereoPanner && Number.isFinite(dx) && Number.isFinite(dz)) {
      const pan = Math.max(-0.85, Math.min(0.85, dx / 14));
      if (Math.abs(pan) > 0.02) {
        out = ctx.createStereoPanner();
        out.pan.value = pan;
        nodes.push(out);
      }
    }
    out.connect(master);
    if (convBig && BIGSEND[kind]) {
      const send = ctx.createGain();
      send.gain.value = BIGSEND[kind];
      bus.connect(send);
      send.connect(convBig);
      nodes.push(send);
    }
    free.push({ t: now + dur + 0.3, nodes });
    return bus;
  }

  // Oscillator 1 本。f0 から f1 へ周波数を動かす。lpf があれば低域を丸める。
  // 立ち上がりを 8ms 付けて、パチッと鳴らない様に。out があればそこへ繋ぐ (パン用)。
  function tone(type, f0, f1, t0, dur, gain, lpf, out) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.008, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    if (lpf) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lpf;
      o.connect(f); f.connect(g);
    } else {
      o.connect(g);
    }
    g.connect(out || master);
    o.start(t0); o.stop(t0 + dur + 0.02);
  }

  // 雑音断片。filterType のフィルターを通す (f0 から f1 へ動かす)。out があればそこへ。
  function noise(t0, dur, gain, filterType, f0, f1, out) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = filterType;
    f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.006, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(out || master);
    src.start(t0); src.stop(t0 + dur + 0.02);
  }

  // 目印 1 つを鳴らす。k は sim の sfx と同じ名前の物。
  // dx・dz は主人公からのずれ (world 単位)。有れば左右にパンし、遠ければうすくする。
  function play(k, n, dx, dz) {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    prune(now);
    // 大事な音を鳴らした時刻を覚えておく (ダッキングの基準。5 周目)。
    if (BIGSEND[k]) lastBig = now;
    if (k === 'hit') {
      // 小さい「カン」。金属の倍音 1 本を重ねる (同時に 6 つまで)。
      if (!takeVoice('hit', 0.06)) return;
      const out = mkBus('hit', 0.06, dx, dz);
      const f = 1150 + Math.random() * 850;
      tone('square', f, f * 0.62, now, 0.05, 0.075, 4200, out);
      tone('triangle', f * 2.6, f * 1.7, now, 0.055, 0.04, 0, out);
      noise(now, 0.03, 0.05, 'bandpass', 2800 + Math.random() * 1600, 1600, out);
    } else if (k === 'kill') {
      // 「ガシャ」。1 秒に続けて倒すほど少しずつ高く (五声音階。5 周目)。
      // まとめて倒すほど太い。
      for (let i = 0; i < Math.max(1, n || 1); i++) killTimes.push(now);
      while (killTimes.length && killTimes[0] < now - 1) killTimes.shift();
      const step = PENTA[Math.min(killTimes.length - 1, PENTA.length - 1)];
      const mul = Math.pow(2, step / 12);
      const vol = 1 + Math.min(n || 1, 10) * 0.04;
      if (!takeVoice('kill', 0.2)) return;
      const out = mkBus('kill', 0.2, dx, dz);
      noise(now, 0.13, 0.15 * vol, 'lowpass', 2700 * mul, 420, out);
      tone('square', 300 * mul, 110 * mul, now, 0.1, 0.085 * vol, 3200, out);
      // 金属のかけら 2 個 (高い方が「ロボが壊れた」感が出る)。
      for (let i = 0; i < 2; i++) {
        const f = (650 + Math.random() * 900) * mul;
        tone('triangle', f, f * 0.7, now + 0.01 + Math.random() * 0.05, 0.05, 0.04, 0, out);
      }
    } else if (k === 'screw') {
      // 短い「チリ」。2 歩の上昇。続くと少しずつ高く (五声音階。5 周目)。
      while (screwTimes.length && screwTimes[0] < now - 1.2) screwTimes.shift();
      screwTimes.push(now);
      const step = PENTA[Math.min(screwTimes.length - 1, PENTA.length - 3)];
      const mul = Math.pow(2, step / 12);
      if (!takeVoice('screw', 0.14)) return;
      const out = mkBus('screw', 0.14, dx, dz);
      const f = 1500 * mul;
      tone('sine', f, f * 1.22, now, 0.05, 0.1, 0, out);
      tone('sine', f * 1.5, f * 1.95, now + 0.045, 0.07, 0.085, 0, out);
    } else if (k === 'level') {
      // 和音 0.4 秒。低い根 + 3 和音 + 高いoct を少しずつずらして鳴らす。
      if (!takeVoice('level', 0.55)) return;
      const out = mkBus('level', 0.55, dx, dz);
      const notes = [261.63, 523.25, 659.25, 783.99, 1046.5];
      for (let i = 0; i < notes.length; i++) {
        tone('triangle', notes[i], notes[i], now + i * 0.025, 0.4, i === 0 ? 0.06 : 0.085, 0, out);
      }
    } else if (k === 'hurt') {
      // 低い「ドン」。体の重さ + 床の打撃。
      if (!takeVoice('hurt', 0.45)) return;
      const out = mkBus('hurt', 0.45, dx, dz);
      tone('sine', 115, 36, now, 0.32, 0.5, 0, out);
      tone('square', 75, 42, now, 0.12, 0.1, 300, out);
      noise(now, 0.14, 0.2, 'lowpass', 650, 100, out);
    } else if (k === 'zun') {
      // 重い「ズン」。鉄骨が落ちる: 低い重さ + 鉄の鈍い鳴り。
      if (!takeVoice('zun', 0.7)) return;
      const out = mkBus('zun', 0.7, dx, dz);
      tone('sine', 82, 25, now, 0.55, 0.6, 0, out);
      noise(now, 0.35, 0.3, 'lowpass', 420, 70, out);
      tone('triangle', 215, 95, now + 0.015, 0.28, 0.1, 1200, out);
      noise(now, 0.14, 0.1, 'bandpass', 950, 520, out);
    } else if (k === 'alarm') {
      // 低い警報 2 回。1 回の間に 2 音で上がり下がり (サイレン)。
      if (!takeVoice('alarm', 1.05)) return;
      const out = mkBus('alarm', 1.05, dx, dz);
      for (let i = 0; i < 2; i++) {
        const t0 = now + i * 0.5;
        tone('sawtooth', 140, 200, t0, 0.2, 0.14, 900, out);
        tone('sawtooth', 200, 140, t0 + 0.21, 0.2, 0.14, 900, out);
      }
    } else if (k === 'horde') {
      // 群れの足音の低い音 (A13)。n (0〜1) で強さ。間隔は main.js が決める。
      // 5 周目: 多いほど増える低いサブの重なりと、地面をずるずる引く音。
      // 「群れが押しよせる」低さ が 体数 で読める。
      if (!takeVoice('horde', 0.24)) return;
      const out = mkBus('horde', 0.24, dx, dz);
      const g = 0.06 + 0.18 * Math.min(1, Math.max(0, n || 0));
      tone('sine', 56 + Math.random() * 12, 30, now, 0.16, g, 0, out);
      noise(now, 0.1, g * 0.6, 'lowpass', 260, 90, out);
      if ((n || 0) > 0.35) {
        tone('sine', 40 + Math.random() * 6, 22, now, 0.22, g * 0.8 * n, 0, out);
      }
      noise(now + 0.02, 0.12, g * 0.35, 'lowpass', 190, 70, out);
    } else if (k === 'garagara') {
      // 長い「ガラガラ」。低い転がる音 2 層 + 金属のかけら 10 個。
      if (!takeVoice('garagara', 1.5)) return;
      const out = mkBus('garagara', 1.5, dx, dz);
      noise(now, 1.2, 0.32, 'lowpass', 1500, 90, out);
      noise(now + 0.08, 0.95, 0.2, 'lowpass', 520, 55, out);
      tone('sine', 62, 27, now, 0.85, 0.3, 0, out);
      for (let i = 0; i < 10; i++) {
        const t0 = now + 0.05 + Math.random() * 0.95;
        tone('square', 160 + Math.random() * 440, 80, t0, 0.05 + Math.random() * 0.04, 0.08, 2500, out);
      }
    }
  }

  // M で消せる。鳴っている音も 0.06 秒でしずかにする (ハードカットしない)。
  // 大音の残響 (wetBig) も master の後なので、ここでのフェードが両方に効る (5 周目)。
  function toggle() {
    muted = !muted;
    if (ctx && master) {
      const now = ctx.currentTime;
      master.gain.cancelScheduledValues(now);
      master.gain.setValueAtTime(master.gain.value, now);
      master.gain.linearRampToValueAtTime(muted ? 0 : VOL, now + 0.06);
      if (wetBig) {
        wetBig.gain.cancelScheduledValues(now);
        wetBig.gain.setValueAtTime(wetBig.gain.value, now);
        wetBig.gain.linearRampToValueAtTime(muted ? 0 : WETBIG, now + 0.06);
      }
    }
    return muted;
  }

  return {
    unlock,
    play,
    toggle,
    isMuted: () => muted,
  };
}