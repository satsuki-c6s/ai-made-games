// 効果音 (WebAudio) — すべてここで合成する (RULES: 音は WebAudio で作る・ファイルなし)。
// 最初の Enter かクリックで unlock() が AudioContext を始める。M で toggleMute()。
// BGM (js/music.js の曲) も同じ ctx を使う: 効果音より小さい量のノードを、
// 毎コマの look-ahead で先へ予約する (bgmTick)。three 依存なし — node でテストできる。
import { SONGS, FIELD_VARIANTS, midiToFreq } from './music.js';

export function createSound(opts = {}) {
  const clock = opts.clock || (() => performance.now() / 1000);
  const makeCtx = opts.ctxFactory || (() => {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    return AC ? new AC() : null;
  });

  let ctx = null;
  let master = null;
  let bgmGain = null;      // BGM だけを通す gain (効果音より小さい量をここで決める)
  let noiseBuf = null;
  let muted = false;
  let duckUntil = 0;    // BGM を下げる期限 (大ボスのうなり。clock() と比べる)
  let bgmEchoIn = null;     // 旋律のエコーの入口 (回 93・3 周目)
  let bgmEchoDelay = null;  // エコーの遅延 (曲ごとに 8 分音符 1 歩へ合わせる)
  let stepN = 0;        // 足音の交替 (左足/右足で高さを変える)
  let killN = 0;        // 倒す音の交替 (種の弾け / からの実の擦れ)
  const lastAt = Object.create(null);   // 種類ごとの throttle (毎コマの確保なし)
  const bgm = { playing: false, mode: 'field', variant: 0, step: 0, nextT: 0, loopN: 0 };   // 曲の予約の状態 (loopN = 何周か・A/B の返しに使う)

  // 最初の Enter かクリックで始める。AudioContext が無い/作れない環境では false。
  // 例外はここで止める (unlock を呼ぶ「始める操作」を壊さないため)。
  function unlock() {
    try {
      if (!ctx) {
        ctx = makeCtx();
        if (!ctx) return false;
        master = ctx.createGain();
        master.gain.value = 0.5;
        // 重なっても割れないようやわらかい圧縮を 1 つだけ
        if (ctx.createDynamicsCompressor) {
          const comp = ctx.createDynamicsCompressor();
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
        // BGM の帯 (効果音より小さい)。M で 0 にして予約済みの音も止める。
        bgmGain = ctx.createGain();
        bgmGain.gain.value = 0.5;
        bgmGain.connect(master);
        // 旋律のエコー (回 93・3 周目): ディレイ 1 つ + 還り + 湿り。旋律だけが
        // ここを通って奥行きが出る。量は小さい (湿り 0.32) ので効果音より小さいまま。
        if (ctx.createDelay) {
          bgmEchoIn = ctx.createGain();
          bgmEchoDelay = ctx.createDelay(0.6);
          bgmEchoDelay.delayTime.value = 0.22;
          const fb = ctx.createGain();
          fb.gain.value = 0.28;
          const wet = ctx.createGain();
          wet.gain.value = 0.32;
          bgmEchoIn.connect(bgmEchoDelay);
          bgmEchoDelay.connect(fb);
          fb.connect(bgmEchoDelay);
          bgmEchoDelay.connect(wet);
          wet.connect(bgmGain);
        }
        // 共用のノイズ (足音・倒す)。1 度作って使い回す。
        const len = Math.max(1, Math.floor(ctx.sampleRate * 0.5));
        noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
      if (ctx.state === 'suspended' && ctx.resume) ctx.resume();
      return true;
    } catch (_) {
      ctx = null;
      return false;
    }
  }

  function setMuted(v) { muted = !!v; }
  function toggleMute() { muted = !muted; return muted; }
  function isMuted() { return muted; }

  function ready() { return !!ctx && !muted; }

  // 種類ごとの throttle: 一斉に重なる音 (撃つ・倒す) をまとめる
  function throttled(name, minGap) {
    const t = clock();
    const prev = lastAt[name];
    if (prev !== undefined && t - prev < minGap) return false;
    lastAt[name] = t;
    return true;
  }

  //  stereo の回り方: pan があれば StereoPanner を 1 枚噛ませ、無い環境は master へ直行
  function out(pan) {
    if (!pan || !ctx.createStereoPanner) return master;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(master);
    return p;
  }
  // 位置 (x) からpan (-0.7〜0.7)。道の幅 ±6 と群れの広がりぶんを 9 で割る
  function panOf(x) {
    return Math.max(-0.7, Math.min(0.7, (x || 0) / 9));
  }

  // 距離による量 (3 周目): 巨人や敵は道の奥から涌ぶので、遠い時の足音・倒す音は
  // 小さい量へ。距離が無い (0/undef) は満量 — 前の周の呼び出しと同じ量になる。
  function distVol(dist) {
    if (!dist || dist <= 0) return 1;
    return Math.max(0.18, Math.min(1, 1.2 - dist / 55));
  }

  // 1 回の音: 周波数の glide + 包絡 (WebAudio のノードは使い回さないのが普通)
  function tone(o) {
    const t0 = ctx.currentTime + (o.at || 0);
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.f0, t0);
    if (o.f1 && o.f1 !== o.f0) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, o.f1), t0 + o.dur);
    }
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), t0 + (o.attack || 0.008));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    osc.connect(g);
    g.connect(out(o.pan));
    osc.start(t0);
    osc.stop(t0 + o.dur + 0.03);
  }

  // 1 回のノイズ: フィルタ + 包絡 (足音・倒す・うなり)
  function noise(o) {
    const t0 = ctx.currentTime + (o.at || 0);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'lowpass';
    f.frequency.value = o.freq || 400;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, o.vol), t0 + (o.attack || 0.005));
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + o.dur);
    src.connect(f);
    f.connect(g);
    g.connect(out(o.pan));
    src.start(t0, Math.random() * 0.25);
    src.stop(t0 + o.dur + 0.03);
  }

  // BGM を一時的に下げる (大ボスのうなり)。bgmTick は duckUntil の間 gain を上書きしない
  function duckBgm(sec) {
    if (!ctx || !bgmGain || muted) return;
    duckUntil = clock() + sec;
    const t = ctx.currentTime;
    const g = bgmGain.gain;
    if (g.cancelScheduledValues) g.cancelScheduledValues(t);
    g.setValueAtTime(g.value, t);
    if (g.linearRampToValueAtTime) {
      g.linearRampToValueAtTime(0.22, t + 0.12);
      g.linearRampToValueAtTime(0.5, t + sec);
    }
  }

  // 撃つ: 小さく、数をまとめる (main は volley ごとに 1 回呼ぶ)。重ならないよう throttle。
  // volley の数 (n) を受け、大きい volley の時だけ低い「身体」の層を 1 足す —
  // 人数が増えて一斉射撃になると音の厚みで伝わる (まとめ音のまま)。
  function shot(n) {
    if (!ready() || !throttled('shot', 0.09)) return;
    // 群れ全体を 1 つのまとめ音のまま保つため、ごく少しだけ左右に散らす
    tone({ f0: 560 + Math.random() * 120, f1: 250, type: 'triangle', dur: 0.07, vol: 0.045,
      pan: (Math.random() - 0.5) * 0.5 });
    if ((n || 1) >= 4) {
      tone({ f0: 210, f1: 105, type: 'triangle', dur: 0.09, vol: 0.03,
        pan: (Math.random() - 0.5) * 0.3 });
    }
  }

  // 門で増える: 上がる音 (明るい弾み)。増えた大きさ (amount) で音の数が変わる —
  // +10 は 4 音、×30 級 (200 以上) は 6 音、1000 以上はさらに上のきらめきを 1 足す。
  // ×30 級 (huge) は BGM を短く下げる (4 周目): 見せ場が混ざらない量
  function gateUp(side, amount) {
    if (!ready()) return;
    const pan = side === 'left' ? -0.45 : side === 'right' ? 0.45 : 0;
    const big = amount >= 200;
    const huge = amount >= 1000;
    const notes = big ? [392, 523, 659, 784, 988, 1175] : [392, 523, 659, 784];
    const last = notes.length - 1;
    for (let i = 0; i < notes.length; i++) {
      tone({ f0: notes[i], type: 'triangle', dur: i === last ? (huge ? 0.34 : 0.22) : 0.09,
        vol: huge ? 0.13 : 0.11, at: i * 0.055, pan });
    }
    if (huge) tone({ f0: 1568, type: 'sine', dur: 0.4, vol: 0.07, at: 0.33, pan });
    if (huge) duckBgm(0.9);   // ×30 の瞬間だけ曲をひっこめる (4 周目)
  }

  // 門で減る: 下がる音 (しずむ)。通った側へ回る
  function gateDown(side) {
    if (!ready()) return;
    const pan = side === 'left' ? -0.45 : side === 'right' ? 0.45 : 0;
    tone({ f0: 420, f1: 140, type: 'sine', dur: 0.38, vol: 0.13, pan });
    tone({ f0: 210, f1: 90, type: 'triangle', dur: 0.3, vol: 0.07, at: 0.02, pan });
  }

  // 倒す: 很小的 (throttle 付き)。倒れた位置 (x) へ回り、距離 (dist) ぶん小さい量へ。
  // 2 種を一直に交替して「種の弾け」と「からの実の擦れ」が行進の間に混ざる。
  function kill(x, dist) {
    if (!ready() || !throttled('kill', 0.07)) return;
    const v = distVol(dist);
    const pan = panOf(x) + (Math.random() - 0.5) * 0.1;
    killN++;
    if (killN % 2) {
      noise({ freq: 900, dur: 0.06, vol: 0.05 * v, pan });
      tone({ f0: 190 + Math.random() * 40, f1: 70, type: 'square', dur: 0.055, vol: 0.035 * v, pan });
    } else {
      noise({ type: 'bandpass', freq: 1600, dur: 0.07, vol: 0.045 * v, pan });
      tone({ f0: 330 + Math.random() * 60, f1: 120, type: 'triangle', dur: 0.06, vol: 0.03 * v, pan });
    }
  }

  // 巨人の足音: 重い低いドスン (giants.js が足の着地で呼ぶ)。位置 (x) へ回り、
  // 高さを一直に交替して「左足/右足」の歩みにする
  function step(x, dist) {
    if (!ready() || !throttled('step', 0.18)) return;
    const v = distVol(dist);
    stepN++;
    tone({ f0: 84 + (stepN % 2) * 8, f1: 40, type: 'sine', dur: 0.16, vol: 0.2 * v, pan: panOf(x) });
    noise({ freq: 200, dur: 0.1, vol: 0.08 * v, pan: panOf(x) });
  }

  // 大ボス: 低いうなり (出現時)
  function bossRoar() {
    if (!ready()) return;
    tone({ f0: 68, f1: 44, type: 'sawtooth', dur: 1.0, vol: 0.15, attack: 0.12 });
    tone({ f0: 102, f1: 62, type: 'sawtooth', dur: 0.85, vol: 0.08, at: 0.06, attack: 0.15 });
    noise({ freq: 260, dur: 0.7, vol: 0.05, attack: 0.2 });
    duckBgm(1.2);   // うなりの間だけ BGM を下げる (曲は止めない)
  }

  // 大ボスの踏みつけ (4 周目): ためた後の着地の瞬間 (boss.js の ctx.onStomp)。
  // 重いドスン + 地面の rumble。位置 (x) へ回り、距離 (dist) ぶん小さい量へ。
  // BGM を短く下げる — 技の着地が混ざらない量 (曲は止めない)
  function bossStomp(x, dist) {
    if (!ready()) return;
    const v = distVol(dist);
    const pan = panOf(x);
    tone({ f0: 70, f1: 34, type: 'sine', dur: 0.3, vol: 0.24 * v, pan });
    tone({ f0: 120, f1: 55, type: 'triangle', dur: 0.18, vol: 0.1 * v, at: 0.01, pan });
    noise({ freq: 300, dur: 0.35, vol: 0.1 * v, attack: 0.01, pan });
    duckBgm(0.6);
  }

  // 大ボスの崩れ (4 周目): 崩れ始めの瞬間 (ctx.onDown) に 1 回。
  // 低いうなりが下って行く — そのあとの粒 (onBoom) の崩れを支える量
  function bossDown() {
    if (!ready()) return;
    tone({ f0: 96, f1: 30, type: 'sawtooth', dur: 1.4, vol: 0.12, attack: 0.05 });
    tone({ f0: 60, f1: 26, type: 'sine', dur: 1.6, vol: 0.14, at: 0.1 });
    noise({ freq: 220, dur: 1.2, vol: 0.06, attack: 0.08 });
    duckBgm(1.6);
  }

  // 勝ち: 短い明るい曲
  function win() {
    if (!ready()) return;
    const notes = [523, 659, 784, 1047];
    for (let i = 0; i < notes.length; i++) {
      tone({ f0: notes[i], type: 'triangle', dur: i === 3 ? 0.5 : 0.14, vol: 0.13, at: i * 0.14 });
    }
    tone({ f0: 262, type: 'sine', dur: 0.7, vol: 0.08, at: 0.42 });
    // 最後の音の下に C の和音の bed (3 周目): 勝ちが「着地」する量
    for (const f of [523, 659, 784]) {
      tone({ f0: f, type: 'sine', dur: 0.6, vol: 0.04, at: 0.42 });
    }
  }

  // 負け: 下がる音
  function lose() {
    if (!ready()) return;
    const notes = [392, 330, 262, 196];
    for (let i = 0; i < notes.length; i++) {
      tone({ f0: notes[i], type: 'sine', dur: i === 3 ? 0.5 : 0.24, vol: 0.12, at: i * 0.2 });
    }
    // 低い drone が沈む (3 周目): 負けが「しずんで」終わる量
    tone({ f0: 131, f1: 98, type: 'sine', dur: 1.1, vol: 0.05, at: 0.3 });
  }

  // --- BGM (js/music.js の曲の繰り返し)。look-ahead 予約で毎コマの確保なし ---

  // 1 回の曲の音: 包絡は効果音と同じ形だが bgmGain へ (量が小さい)。
  // echo (旋律だけ) はエコーの入口にも繋ぐ (回 93)
  function bgmTone(type, f, t, dur, vol, echo) {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = f;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(bgmGain);
    if (echo && bgmEchoIn) g.connect(bgmEchoIn);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  // 1 回の帽子 (ハイパスの小さい噪音)。accent (2) は少し強くて長い
  function bgmHat(t, vol, accent) {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 6000;
    const g = ctx.createGain();
    const v = vol * (accent ? 1.6 : 1);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, t + (accent ? 0.07 : 0.05));
    src.connect(f);
    f.connect(g);
    g.connect(bgmGain);
    src.start(t, Math.random() * 0.25);
    src.stop(t + 0.1);
  }

  // 1 回の和音の bed: ノートごとに少しずらした三角波 2 本を 1 つの低域
  // フィルタへ (やわらかい pad)。field は明るいbed、boss は低いうなり。
  // 量は 1 ノートにつき padVol (3 ノートでも効果音より小さい合計)。
  // shift (4 周目): 面のvariationの半音分だけ上げてから鳴らす (和声はそのまま)
  function bgmPad(notes, t, dur, vol, shift) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 850;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.09);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    f.connect(g);
    g.connect(bgmGain);
    for (const m of notes) {
      const fr = midiToFreq(m + (shift || 0));
      for (const det of [-1, 1]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = fr * (1 + det * 0.0035);   // ±0.35% のゆらぎ
        osc.connect(f);
        osc.start(t);
        osc.stop(t + dur + 0.05);
      }
    }
  }

  // 行進の太鼓 (回 125・4 周目): 群れが増える (fullness が大きい) と小節 1・3 拍に
  // 低いドンが乗る — 「人数が多いだけ曲が厚くなる」。量は効果音より小さい
  function bgmDrum(t, vol, accent) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(accent ? 105 : 92, t);
    osc.frequency.exponentialRampToValueAtTime(50, t + 0.09);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
    osc.connect(g);
    g.connect(bgmGain);
    osc.start(t);
    osc.stop(t + 0.13);
  }

  // 1 ステップ分 (旋律 + 低音 + 帽子 + 和音) を予約する。pad は 1 小節 (8 ステップ) 鳴る。
  // hot (回 93・3 周目): 大ボスが激しくなったら boss.hot の旋律と帽子に替える
  // (低音と和音はそのまま — 骨格は同じで表面だけが変わる)。
  // shift (回 117・4 周目): field の面のvariationの半音分 (boss は 0)。
  // resp (回 125): 2 周目なら field の返し句 (melB) の旋律に替える (骨格はそのまま)。
  // fullness (回 125): 群れの厚み (人数/1500)。大きい時だけ行進の太鼓が乗る。
  function bgmSchedule(mode, step, t, stepDur, hot, shift, resp, fullness) {
    const s = SONGS[mode];
    const h = hot && s.hot;
    const mel = h ? h.mel : (resp && s.melB ? s.melB : s.mel);
    const hat = h ? h.hat : s.hat;
    const sh = shift || 0;
    const m = mel[step];
    if (m) bgmTone(s.melType, midiToFreq(m + sh), t, s.melDur, s.melVol, true);
    const b = s.bass[step];
    if (b) bgmTone(s.bassType, midiToFreq(b + sh), t, s.bassDur, s.bassVol);
    if (hat[step]) bgmHat(t, s.hatVol, hat[step] === 2);
    if (s.pad && s.pad[step]) bgmPad(s.pad[step], t, stepDur * 8, s.padVol, sh);
    // 行進の太鼓: field だけで、小節の 1・3 拍 (ステップ 0 と 4) に
    if (mode === 'field' && fullness >= 0.2 && (step % 8 === 0 || step % 8 === 4)) {
      const accent = step % 8 === 0;
      bgmDrum(t, (accent ? 0.045 : 0.032) * fullness, accent);
    }
  }

  // 毎コマ呼ぶ (main.js の frame)。phase から曲を選ぶ:
  //   title/intro/run = field・boss = boss・それ以外 (paused/店/勝ち負け) = 止まる。
  // intensity (回 93): 大ボスが激しい (体力半分以下) を渡すと boss の曲が hot に変わる。
  // stage (回 117・4 周目): field の曲の面のvariation (調と速さ)。1 めは元の曲。
  // fullness (回 125・4 周目): 群れの厚み (0〜1)。field で大きい時だけ行進の太鼓が乗る。
  // 予約は 0.2 秒先まで (tab が隠れて経った時は now へ合わせ直す)。
  function bgmTick(phase, intensity, stage, fullness) {
    if (!ctx) return;
    const mode = phase === 'boss' ? 'boss'
      : (phase === 'title' || phase === 'intro' || phase === 'run') ? 'field'
      : null;
    // duck の間 (duckUntil まで) は gain を上書きしない (なめらかな下げ・戻しを守る)。
    // ただし曲の面を離したら (mode が null) は ramp を切って即 0 (負けの曲に混ざらない)
    if (bgmGain) {
      const g = bgmGain.gain;
      if (!mode || muted) {
        if (duckUntil && clock() < duckUntil && g.cancelScheduledValues) {
          g.cancelScheduledValues(ctx.currentTime);
          duckUntil = 0;
        }
        g.value = 0;
      } else if (clock() >= duckUntil) {
        g.value = 0.5;
      }
    }
    if (!mode || muted) { bgm.playing = false; return; }
    const song = SONGS[mode];
    const hot = mode === 'boss' && !!intensity && !!song.hot;
    // 面のvariation (回 117): field は面ごとに調と速さが変わる。boss は全面同じ。
    const varIdx = mode === 'field'
      ? Math.max(0, Math.min(FIELD_VARIANTS.length - 1, (stage || 1) - 1)) : 0;
    const v = FIELD_VARIANTS[varIdx];
    if (!bgm.playing || bgm.mode !== mode || bgm.variant !== varIdx) {
      bgm.playing = true;
      bgm.mode = mode;
      bgm.variant = varIdx;
      bgm.step = 0;
      bgm.loopN = 0;   // 曲の頭は常に A の旋律から (返しは 2 周目から)
      bgm.nextT = ctx.currentTime + 0.08;
      // エコーの長さを曲の 8 分音符 1 歩に (回 93)。field は面の速さも込む (回 117)。
      // 面のvariationが変わった時 (次の面) もここを通って曲が頭から始まる。
      if (bgmEchoDelay) bgmEchoDelay.delayTime.value = 30 / (song.bpm * v.bpmMul);
    }
    const bpm = song.bpm * (hot && song.hot.bpmMul ? song.hot.bpmMul : 1) * v.bpmMul;
    const stepDur = 30 / bpm;
    if (bgm.nextT < ctx.currentTime - 0.3) bgm.nextT = ctx.currentTime + 0.05;
    let guard = 0;
    while (bgm.nextT < ctx.currentTime + 0.2 && guard++ < 64) {
      // 返し (回 125): 偶数周 = A の旋律・奇数周 = B の返し句 (field の melB)
      bgmSchedule(mode, bgm.step, bgm.nextT, stepDur, hot, v.shift,
        bgm.loopN % 2 === 1, fullness || 0);
      bgm.step = (bgm.step + 1) % song.mel.length;
      if (bgm.step === 0) bgm.loopN++;
      bgm.nextT += stepDur;
    }
  }

  // 店で買う: コインの「チャリン」
  function buy() {
    if (!ready()) return;
    tone({ f0: 988, type: 'square', dur: 0.06, vol: 0.05 });
    tone({ f0: 1319, type: 'square', dur: 0.16, vol: 0.05, at: 0.07 });
    tone({ f0: 1568, type: 'square', dur: 0.22, vol: 0.045, at: 0.14 });   // 一段上のチャリン
  }

  // 面の終わり (4 周目): 短い明るいジングル。勝ちの曲 (win) とは違う物 —
  // 店の画面では曲が止まるので、この音だけが面を越えた合図になる
  function clear() {
    if (!ready()) return;
    const notes = [659, 784, 988, 1319];
    for (let i = 0; i < notes.length; i++) {
      tone({ f0: notes[i], type: 'triangle', dur: i === 3 ? 0.4 : 0.12, vol: 0.11, at: i * 0.11 });
    }
    tone({ f0: 330, type: 'sine', dur: 0.5, vol: 0.06, at: 0.33 });
  }

  return { unlock, setMuted, toggleMute, isMuted, shot, gateUp, gateDown, kill, step,
    bossRoar, bossStomp, bossDown, win, lose, buy, clear, bgmTick };
}