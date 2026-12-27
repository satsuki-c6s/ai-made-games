// 音を作る所。ドア・足音・戸をたたく音・エンジン・車内放送の始めの音の 5 つ。
// いつ鳴らすかは game.js が決める。
window.BusSound = (function () {
  'use strict';

  const VOLUME = 0.6;        // 全体の大きさ
  const ENGINE_VOLUME = 0.06;
  const ENGINE_SMOOTH = 0.35; // エンジンの音が変わる、ゆるやかさ (秒)
  const CHIME_VOLUME = 0.13;
  const CHIME = [[0, 659], [0.55, 523]];  // 「ポン・ポン」の、鳴る時刻 (秒) と高さ
  const KNOCK_VOLUME = 0.15;
  const KNOCK = [0.18, 0.52];             // 「とん、とん」の、鳴る時刻 (秒)

  let ctx = null;
  let broken = false;        // 音が使えないブラウザー
  let muted = false;
  let master = null;
  let noise = null;
  let engineGain = null;
  let engineLow = null;
  let engineHigh = null;
  let engineNow = -1;
  let missed = null;         // 音の準備が終わる前に頼まれた、最後の 1 つ

  function makeNoise() {
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.5), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  function build() {
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
    noise = makeNoise();

    // エンジン。低い音を 2 つ重ね、高い所をけずって丸い音にする。
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineLow = ctx.createOscillator();
    engineLow.type = 'sawtooth';
    engineLow.frequency.value = 48;
    engineHigh = ctx.createOscillator();
    engineHigh.type = 'triangle';
    engineHigh.frequency.value = 96.5;
    engineLow.connect(filter);
    engineHigh.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(master);
    engineLow.start();
    engineHigh.start();
  }

  function applyVolume(seconds) {
    if (!ctx) return;
    master.gain.setTargetAtTime(muted ? 0 : VOLUME, ctx.currentTime, seconds);
  }

  // 止まっている音を、また動かす。まだ 1 度も押していなければ何もしない。
  function wake() {
    if (!ctx || ctx.state === 'running' || document.hidden) return;
    const promise = ctx.resume();
    if (promise && promise.catch) promise.catch(() => {});
  }

  // 最初に押した時に呼ぶ。2 度目からは、止まっていれば動かすだけ。
  function start() {
    if (broken) return;
    if (!ctx) {
      const Context = window.AudioContext || window.webkitAudioContext;
      if (!Context) {
        broken = true;
        return;
      }
      try {
        ctx = new Context();
        build();
      } catch (e) {
        // 音が作れなくても、ゲームはそのまま遊べる
        broken = true;
        ctx = null;
        return;
      }
      ctx.onstatechange = () => {
        if (ctx.state !== 'running' || !missed) return;
        const play = missed;
        missed = null;
        play(ctx.currentTime + 0.01);
      };
      applyVolume(0.15);
    }
    wake();
  }

  function play(sound) {
    if (!ctx) return;
    if (ctx.state === 'running') sound(ctx.currentTime + 0.01);
    else missed = sound;
  }

  // 空気の音を 1 つ鳴らす。ふわっと始まり、ふわっと消える。
  function puff(at, o) {
    const source = ctx.createBufferSource();
    source.buffer = noise;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = o.type;
    filter.Q.value = o.q;
    filter.frequency.setValueAtTime(o.from, at);
    filter.frequency.linearRampToValueAtTime(o.to, at + o.attack + o.release);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(o.volume, at + o.attack);
    gain.gain.setTargetAtTime(0, at + o.attack, o.release / 4);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(at, Math.random());
    source.stop(at + o.attack + o.release * 1.6);
  }

  // kind: 'open' = 開く、'close' = 閉まる、'catch' = 閉まりかけて止まる
  function door(kind) {
    play((at) => {
      const opening = kind === 'open';
      puff(at, {
        type: 'bandpass',
        q: 0.8,
        from: opening ? 1300 : 750,
        to: opening ? 700 : 1200,
        attack: 0.09,
        release: kind === 'catch' ? 0.25 : 0.45,
        volume: 0.28
      });
      if (kind === 'close') {
        puff(at + 0.56, {
          type: 'lowpass', q: 0.5, from: 200, to: 120, attack: 0.02, release: 0.18, volume: 0.9
        });
      }
    });
  }

  // near: 近さ (0 = 遠い、1 = 戸口)
  function step(near) {
    play((at) => {
      puff(at, {
        type: 'lowpass',
        q: 0.6,
        from: 300 + 180 * near,
        to: 200,
        attack: 0.014,
        release: 0.13,
        volume: 0.22 + 0.6 * near
      });
    });
  }

  // 外から木の戸を、小さく「とん、とん」とたたく
  function knock() {
    play((at) => {
      KNOCK.forEach((wait) => {
        const from = at + wait;
        // 指が当たる、かわいた音
        puff(from, {
          type: 'bandpass', q: 1.6, from: 460, to: 320, attack: 0.006, release: 0.07, volume: 0.28
        });
        // 戸の板がひびく、丸い音
        const wood = ctx.createOscillator();
        wood.type = 'sine';
        wood.frequency.setValueAtTime(205, from);
        wood.frequency.linearRampToValueAtTime(155, from + 0.12);
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, from);
        gain.gain.linearRampToValueAtTime(KNOCK_VOLUME, from + 0.008);
        gain.gain.setTargetAtTime(0, from + 0.008, 0.04);
        wood.connect(gain);
        gain.connect(master);
        wood.start(from);
        wood.stop(from + 0.32);
      });
    });
  }

  // 車内放送の始めの、やわらかい「ポン・ポン」
  function chime() {
    play((at) => {
      CHIME.forEach(([wait, pitch]) => {
        const from = at + wait;
        const tone = ctx.createOscillator();
        tone.type = 'sine';
        tone.frequency.value = pitch;
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0, from);
        gain.gain.linearRampToValueAtTime(CHIME_VOLUME, from + 0.03);
        gain.gain.setTargetAtTime(0, from + 0.03, 0.22);
        tone.connect(gain);
        gain.connect(master);
        tone.start(from);
        tone.stop(from + 1.6);
      });
    });
  }

  // level: 0 = 止まっている、1 = 一番速い
  function engine(level) {
    if (!ctx || level === engineNow) return;
    if (level !== 0 && Math.abs(level - engineNow) < 0.01) return;
    engineNow = level;
    const now = ctx.currentTime;
    const pitch = 48 + 26 * level;
    engineGain.gain.setTargetAtTime(ENGINE_VOLUME * level, now, ENGINE_SMOOTH);
    engineLow.frequency.setTargetAtTime(pitch, now, ENGINE_SMOOTH);
    engineHigh.frequency.setTargetAtTime(pitch * 2.01, now, ENGINE_SMOOTH);
  }

  // 消したら true、鳴るようにしたら false を返す
  function toggleMute() {
    muted = !muted;
    applyVolume(0.03);
    return muted;
  }

  // 画面がかくれている間は、ゲームと同じように音も止める
  document.addEventListener('visibilitychange', () => {
    if (!ctx) return;
    if (document.hidden) {
      const promise = ctx.suspend();
      if (promise && promise.catch) promise.catch(() => {});
    } else {
      wake();
    }
  });

  return { start, wake, door, step, knock, chime, engine, toggleMute };
})();
