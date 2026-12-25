// 雲間の灯台 — 土台 (第1回)
// 舞台・塔1種・ゼンマイの歩き手・波・タイトル・__game 点検の口

import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- 色 (NOTES.md の 5 色 + 明暗) ----------
const C = {
  orange: 0xF08A4B, // 夕焼け橙
  peach:  0xF6C9A0, // 桃
  blue:   0x5E7FB5, // 夜明けの青
  green:  0x7BA05B, // 島の緑
  rock:   0x8D7A66, // 岩茶
  rockDark: 0x6B5D52,
  brass:  0xC8A97E, // 岩茶を明るくした真鍮
  brassDark: 0x9A7F58,
};

// ---------- 共有の読み取り専用ベクトル (第48回: 重複を統合) ----------
// 上方向の軸・前方向の軸・右方向の軸。あちこちで new していた同じベクトル (旧 _upAxis/_upY0/_upY/_yAxis/_bUp
// と 旧 _zUnit/_zAxis) を 1 つに まとめた。誰も書き換えない (読み取り専用) ので 共有して 安全。
const _UP_Y = new THREE.Vector3(0, 1, 0);
const _Z_AXIS = new THREE.Vector3(0, 0, 1);
const _X_AXIS = new THREE.Vector3(1, 0, 0); // 第64回: ゴーレムの上体の前傾 (ローカル X = 右) のために

// ---------- 音 (WebAudio・第31回) ----------
// 音は全部 WebAudio でその場合成 (外部の音源は使わない・既存の音に似せない)。
// 本体: 音ごとのゲイン → マスター音量 → コンプレッサー → 出力。
// コンプレッサー + 峰の値を揃えるので音ごとの大きさがそろって聞こえる (音の大きさをそろえる)。
// 同時に鳴る音が多い時 (塔が多発・敵が次々倒れる) は「カテゴリごとのクールダウン +
// 同時発声数上限」で間引いて、雑音にならないようにする。
// 音は最初のクリックか Enter で始める (window の pointerdown / keydown から unlock を呼ぶ)。
const Snd = (() => {
  let ctx = null, master = null, noiseBuf = null, musicGain = null;
  let cam = null; // 音の位置 (ステレオパン・距離減衰) に使うカメラ (ゲーム側が作った後に setCam)
  const voiceEnds = []; // 各声の終わりの wall 秒 (同時発声数上限のため)
  const lastAt = Object.create(null); // カテゴリ別の前回再生時刻 (クールダウンのため)
  const MASTER_VOL = 0.5;  // マスター音量 (全音の大きさをそろえる基準)
  const MUSIC_VOL = 0.10;  // 音楽の音量 (効果音より小さくする・第40回)
  const VOICE_CAP = 26;    // 同時発声数上限 (超えた音は黙って捨てる)

  function unlock() {
    if (!ctx) {
      try {
        const AC = (typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext))
          || (typeof globalThis !== 'undefined' && globalThis.AudioContext)
          || null;
        if (!AC) return;
        ctx = new AC();
        const comp = ctx.createDynamicsCompressor();
        // コンプレッサーのパラメータは有的ならセット (一部のスタブは部分実装でも落ちない)
        if (comp.threshold) comp.threshold.value = -20;
        if (comp.knee) comp.knee.value = 24;
        if (comp.ratio) comp.ratio.value = 5;
        if (comp.attack) comp.attack.value = 0.004;
        if (comp.release) comp.release.value = 0.16;
        master = ctx.createGain();
        master.gain.value = MASTER_VOL;
        master.connect(comp);
        // 音楽は自分のゲイン経由でコンプレッサーへ (効果音より小さく・第40回)
        musicGain = ctx.createGain();
        musicGain.gain.value = MUSIC_VOL;
        musicGain.connect(comp);
        comp.connect(ctx.destination);
        // 1 秒のノイズバッファを共有 (当たる・爆ぜる・崩れる・はじけるの材料)
        const sr = ctx.sampleRate || 44100;
        noiseBuf = ctx.createBuffer(1, sr, sr);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch (e) { ctx = null; master = null; noiseBuf = null; musicGain = null; }
    }
    if (ctx && ctx.state === 'suspended' && ctx.resume) { try { ctx.resume(); } catch (e) {} }
  }

  const now = () => performance.now() / 1000;
  function gapOk(cat, gap) {
    const t = now();
    if (lastAt[cat] !== undefined && t - lastAt[cat] < gap) return false;
    lastAt[cat] = t;
    return true;
  }
  function takeVoice(dur) {
    const t = now();
    while (voiceEnds.length && voiceEnds[0] <= t) voiceEnds.shift();
    if (voiceEnds.length >= VOICE_CAP) return false;
    voiceEnds.push(t + dur + 0.05);
    return true;
  }
  // パラメータヘルパー: ランプがあれば使い、無ければ値を直接入れる (部分スタブでも動く)
  function setAt(p, v, t) { if (!p) return; if (p.setValueAtTime) p.setValueAtTime(v, t); else p.value = v; }
  function rampAt(p, v, t) { if (!p) return; if (p.linearRampToValueAtTime) p.linearRampToValueAtTime(v, t); }

  // --- 音の位置 (第79回・2周目): 画面の左/右にパンし、カメラから遠い音は少し小さく ---
  // pos (世界座標の {x,y,z}) を画面に写して 左右の 位置 (pan) と 距離 (vol) を 作る。
  // カメラの背面や pos の無い音 (UI の音など) は 真ん中。パンの 幅は 0.65 まで
  // (両耳に 完全には 寄せない・音楽と 効果音の 大きさを そろえる 基準を 壊さない)。
  // 距離減衰は 0.55 が 床 (島の どの 場所でも 音が 消えすぎない)。
  // 第124回 (I29・3周目): 遠い音を 曇らせる (lowpass の カット周波数 cut) —
  // 近い音は 明るく (9000 Hz 以上なら フィルタを 載せない)、遠いほど 曇る (床 1400 Hz)。
  // 霧が 遠くを 空の色に 溶かすの と 同じ 約束で、「島の 向こうで 何が 起きてるか」が
  // 耳でも 読める (第79回の 空間の 続き)。遊ぶ距離 (55) では 4600 Hz ほどの
  // やわらかい 曇りだけ (声の 芯は 残る)。
  const _spv = new THREE.Vector3();
  function setCam(c) { cam = c; }
  function spat(pos) {
    if (!pos || !cam || !cam.position) return null;
    _spv.set(pos.x, pos.y, pos.z);
    const dist = Math.max(1, cam.position.distanceTo(_spv));
    _spv.project(cam);
    let pan = 0;
    if (_spv.z <= 1 && _spv.z >= -1) pan = Math.max(-1, Math.min(1, _spv.x)) * 0.65;
    const vol = Math.max(0.55, Math.min(1, 30 / dist));
    const cut = Math.max(1400, Math.min(9000, 270000 / dist));
    return { pan, vol, cut };
  }
  // 声の 出力先: 遠い音は 先に lowpass で 曇らせてから、パンがあれば StereoPanner 経由
  // (無い環境は 真ん中のまま・第79回と同じ「有的なら 良くなる」)
  function connectOut(g, sp) {
    let head = g;
    if (sp && sp.cut < 8000 && ctx.createBiquadFilter) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      setAt(lp.frequency, sp.cut, ctx.currentTime);
      head.connect(lp);
      head = lp;
    }
    if (sp && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      setAt(p.pan, sp.pan, ctx.currentTime);
      head.connect(p);
      p.connect(master);
    } else {
      head.connect(master);
    }
  }

  function tone(o) {
    if (!ctx || !master) return;
    const dur = o.dur || 0.1;
    const delay = o.delay || 0;
    if (!takeVoice(dur + delay)) return;
    const sp = o.pos ? spat(o.pos) : null;
    const vv = (o.v == null ? 0.15 : o.v) * (sp ? sp.vol : 1);
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    osc.type = o.wave || 'sine';
    setAt(osc.frequency, o.f, t0);
    if (o.f2) rampAt(osc.frequency, o.f2, t0 + dur);
    const g = ctx.createGain();
    setAt(g.gain, 0.0001, t0);
    rampAt(g.gain, vv, t0 + (o.a == null ? 0.006 : o.a));
    rampAt(g.gain, 0.0001, t0 + dur);
    let head = osc;
    if (o.ff) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      setAt(f.frequency, o.ff, t0);
      if (f.Q) f.Q.value = o.q == null ? 1 : o.q;
      osc.connect(f);
      head = f;
    }
    head.connect(g);
    connectOut(g, sp);
    if (osc.start) osc.start(t0);
    if (osc.stop) osc.stop(t0 + dur + 0.03);
  }
  function noise(o) {
    if (!ctx || !master || !noiseBuf) return;
    const dur = o.dur || 0.1;
    const delay = o.delay || 0;
    if (!takeVoice(dur + delay)) return;
    const sp = o.pos ? spat(o.pos) : null;
    const vv = (o.v == null ? 0.12 : o.v) * (sp ? sp.vol : 1);
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter || 'bandpass';
    setAt(f.frequency, o.ff || 1200, t0);
    if (o.ff2) rampAt(f.frequency, o.ff2, t0 + dur);
    if (f.Q) f.Q.value = o.q == null ? 1 : o.q;
    const g = ctx.createGain();
    setAt(g.gain, 0.0001, t0);
    rampAt(g.gain, vv, t0 + (o.a == null ? 0.006 : o.a));
    rampAt(g.gain, 0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    connectOut(g, sp);
    if (src.start) src.start(t0);
    if (src.stop) src.stop(t0 + dur + 0.03);
  }
  // --- 音楽の声 (第40回): musicGain 経由 (効果音より小さい)。クールダウンと
  // 発声数上限はつけない (音楽は Mus が先回りしてスケジュールするため)。
  // o.t は ctx 開始からの秒 (絶対時刻)。無ければ今。
  function mTone(o) {
    if (!ctx || !musicGain) return;
    const dur = o.dur || 0.2;
    const t0 = o.t == null ? ctx.currentTime : o.t;
    const osc = ctx.createOscillator();
    osc.type = o.wave || 'sine';
    setAt(osc.frequency, o.f, t0);
    if (o.f2) rampAt(osc.frequency, o.f2, t0 + dur);
    const g = ctx.createGain();
    setAt(g.gain, 0.0001, t0);
    rampAt(g.gain, o.v == null ? 0.3 : o.v, t0 + (o.a == null ? 0.02 : o.a));
    rampAt(g.gain, 0.0001, t0 + dur);
    let head = osc;
    if (o.ff) {
      const f = ctx.createBiquadFilter();
      f.type = o.filter || 'lowpass';
      setAt(f.frequency, o.ff, t0);
      if (f.Q) f.Q.value = o.q == null ? 1 : o.q;
      osc.connect(f);
      head = f;
    }
    head.connect(g);
    g.connect(musicGain);
    if (osc.start) osc.start(t0);
    if (osc.stop) osc.stop(t0 + dur + 0.05);
  }
  function mNoise(o) {
    if (!ctx || !musicGain || !noiseBuf) return;
    const dur = o.dur || 0.05;
    const t0 = o.t == null ? ctx.currentTime : o.t;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.filter || 'highpass';
    setAt(f.frequency, o.ff || 6000, t0);
    if (f.Q) f.Q.value = o.q == null ? 1 : o.q;
    const g = ctx.createGain();
    setAt(g.gain, 0.0001, t0);
    rampAt(g.gain, o.v == null ? 0.06 : o.v, t0 + (o.a == null ? 0.005 : o.a));
    rampAt(g.gain, 0.0001, t0 + dur);
    src.connect(f);
    f.connect(g);
    g.connect(musicGain);
    if (src.start) src.start(t0);
    if (src.stop) src.stop(t0 + dur + 0.05);
  }

  const jit = (v) => v * (0.94 + Math.random() * 0.12); // ピッチを少しだけずらす (機械的な反復防止)

  // --- 音そのもの (全部オリジナルの合成) ---
  // 塔の撃つ音: 塔ごとに違う (pos は塔の位置 — 第79回: 塔の方向から聞こえる)。
  // 第124回 (I29・3周目): 音も 塔の段とともに 育つ (level) — 「強くした」が
  // 目だけでなく 耳でも 読める。Lv2/3 の 上乗せはうすい声 (v ≤ 0.07) で
  // 「音の大きさをそろえる」の 峰の 範囲 (0.05〜0.22) のまま。
  function shot(type, pos, level) {
    if (!gapOk('shot' + type, 0.05)) return;
    const lv = Math.max(1, Math.min(3, level || 1));
    if (type === 1) {
      // ツバメ塔: 短く尖い「ぴょん」(三角波の下降 + 小さな弾け)
      tone({ wave: 'triangle', f: jit(1500), f2: 620, dur: 0.07, v: 0.13, pos });
      noise({ filter: 'highpass', ff: 3200, dur: 0.04, v: 0.05, pos });
      // 第124回: Lv2 で 上に乗る 五度、Lv3 で 明るい 二重の 鈴 (首が 伸びた 分 声も 伸びる)
      if (lv >= 2) tone({ wave: 'triangle', f: jit(2250), f2: 930, dur: 0.05, v: 0.05, delay: 0.01, pos });
      if (lv >= 3) tone({ wave: 'sine', f: jit(3000), dur: 0.06, v: 0.05, delay: 0.03, pos });
    } else if (type === 2) {
      // 爆ぜる塔: 鐘を叩く (塔の鐘そのまま・sine 2 重 + 金属の縁)
      tone({ wave: 'sine', f: jit(318), dur: 0.42, v: 0.16, a: 0.004, pos });
      tone({ wave: 'sine', f: jit(479), dur: 0.3, v: 0.07 + 0.02 * (lv - 1), a: 0.004, pos });
      noise({ filter: 'bandpass', ff: 2400, q: 2, dur: 0.06, v: 0.06, pos });
      // 第124回: Lv3 で 鐘の 低い 遠吠え (鐘が 育って 声が 太る)
      if (lv >= 3) tone({ wave: 'sine', f: jit(159), dur: 0.5, v: 0.06, a: 0.01, pos });
    } else if (type === 3) {
      // 霜の塔: 冷たい shimmer (高い sine の下降 + 氷の粒)
      tone({ wave: 'sine', f: jit(2200), f2: 1300, dur: 0.16, v: 0.10, pos });
      noise({ filter: 'highpass', ff: 5200, dur: 0.14, v: 0.05, pos });
      // 第124回: Lv2 で もうひとつの 結晶の 声、Lv3 で 高い 頂の 鈴 (結晶が 増える のと 同数)
      if (lv >= 2) tone({ wave: 'sine', f: jit(2970), f2: 1760, dur: 0.13, v: 0.05, delay: 0.02, pos });
      if (lv >= 3) tone({ wave: 'triangle', f: jit(3960), dur: 0.1, v: 0.04, delay: 0.05, pos });
    } else {
      // 雷の塔: 電気の zap (のこぎりの素早い下降 + はじけるノイズ)
      tone({ wave: 'sawtooth', f: jit(950), f2: 170, dur: 0.12, v: 0.12, filter: 'lowpass', ff: 2600, pos });
      noise({ filter: 'highpass', ff: 2800, dur: 0.1, v: 0.09, pos });
      // 第124回: Lv2 で はじける 尾部の 电阻、Lv3 で 低い 副の zap (放電が 太くなる)
      if (lv >= 2) noise({ filter: 'bandpass', ff: jit(4200), q: 3, dur: 0.07, v: 0.05, delay: 0.05, pos });
      if (lv >= 3) tone({ wave: 'sawtooth', f: jit(240), f2: 90, dur: 0.1, v: 0.05, filter: 'lowpass', ff: 700, delay: 0.02, pos });
    }
  }
  // 爆ぜる塔の 殻の 着弾 (第148回・I08・4周目): 着弾に 声の 無い のを 埋める —
  // 撃つ時の 鐘の 一撃と 一般的な 当たる音の あいだに、弧の 払い出し (爆ぜ) に
  // だけの 声。低い boom + からだ + 遅れて 立つ 破裂 (3 声・gapOk で
  // 重なる 爆ぜの 雑音防止)。位置は 着弾所 (第79回の 空間の 言葉)。
  function blast(pos) {
    if (!gapOk('blast', 0.09)) return;
    tone({ wave: 'sine', f: jit(150), f2: 46, dur: 0.42, v: 0.15, a: 0.006, pos });
    noise({ filter: 'lowpass', ff: 520, dur: 0.26, v: 0.10, pos });
    noise({ filter: 'bandpass', ff: jit(1700), q: 1.1, dur: 0.12, v: 0.05, delay: 0.05, pos });
  }
  function hit(kind, pos) {
    // 当たる: 敵ごとに違う (第124回・3周目) — 倒す音 (第31回) が 種ごとに 違うの
    // と 並べて、「今 何が 当たったか」が 耳でも 読める。クールダウンは 共通の
    // 'hit' のまま (多発しても 雑音にならない 第31回の 約束は そのまま)。
    if (!gapOk('hit', 0.05)) return;
    if (kind === 'golem') {
      // ゴーレム: 石の kontakt (低い bandpass の から + 小さな低い「コツ」)
      noise({ filter: 'bandpass', ff: jit(760), q: 1.6, dur: 0.05, v: 0.10, pos });
      tone({ wave: 'sine', f: jit(180), f2: 120, dur: 0.05, v: 0.07, pos });
    } else if (kind === 'slime' || kind === 'slimeS') {
      // スライム: ふわっと した 着弾 (低通のノイズ + 小さなやわらかい 下降)
      noise({ filter: 'lowpass', ff: jit(620), dur: 0.07, v: 0.08, pos });
      tone({ wave: 'sine', f: jit(kind === 'slimeS' ? 520 : 360), f2: 240, dur: 0.06, v: 0.05, pos });
    } else if (kind === 'bird') {
      // 鳥: 軽い 羽音 (高通のノイズの sweep +  very smallな 三角波)
      noise({ filter: 'highpass', ff: jit(3600), ff2: 5200, dur: 0.05, v: 0.07, pos });
      tone({ wave: 'triangle', f: jit(1400), f2: 1750, dur: 0.04, v: 0.04, pos });
    } else if (kind === 'boss') {
      // ボス: 重い 打撃 (低い低通のノイズ + 低い ずっ)
      noise({ filter: 'lowpass', ff: jit(500), dur: 0.09, v: 0.12, pos });
      tone({ wave: 'sine', f: jit(120), f2: 80, dur: 0.08, v: 0.09, pos });
    } else if (kind === 'heavy') {
      // 大きい歩き手: 重い 金属の tick (低い bandpass + 小さな低い 角波)
      noise({ filter: 'bandpass', ff: jit(1300), q: 1.5, dur: 0.05, v: 0.10, pos });
      tone({ wave: 'square', f: jit(320), f2: 210, dur: 0.04, v: 0.05, filter: 'lowpass', ff: 1200, pos });
    } else {
      // 歩き手: 金属の tick (従来どおりの bandpass ~1900 + 小さな「チリン」の 角波)
      noise({ filter: 'bandpass', ff: jit(1900), q: 1.4, dur: 0.05, v: 0.09, pos });
      tone({ wave: 'square', f: jit(880), f2: 660, dur: 0.035, v: 0.04, filter: 'lowpass', ff: 2400, pos });
    }
  }
  function kill(kind, pos) {
    // 倒す: 敵ごとに違う (倒れた所の方向から)
    if (!gapOk('kill' + kind, 0.05)) return;
    if (kind === 'boss') {
      // ボス: 大きな崩れ (長い低い崩れ + 皮下の落ち)
      noise({ filter: 'lowpass', ff: 900, ff2: 120, dur: 0.8, v: 0.22, a: 0.01, pos });
      tone({ wave: 'sine', f: 110, f2: 40, dur: 0.7, v: 0.2, a: 0.01, pos });
    } else if (kind === 'golem') {
      // ゴーレム: 石が割れる (重い低域のノイズ + ずっ)
      noise({ filter: 'lowpass', ff: 600, ff2: 180, dur: 0.3, v: 0.16, pos });
      tone({ wave: 'sine', f: jit(95), f2: 48, dur: 0.24, v: 0.16, pos });
    } else if (kind === 'bird') {
      // 鳥: 羽ばたいて落ちる (ノイズの sweep + 短い下降の 2 音)
      noise({ filter: 'bandpass', ff: 2600, ff2: 900, q: 1.2, dur: 0.18, v: 0.10, pos });
      tone({ wave: 'triangle', f: 1150, f2: 700, dur: 0.12, v: 0.08, pos });
    } else if (kind === 'slimeS') {
      // 小さなスライム: 軽い・高い (ちいさな雲の粒がはじける) — 大きいスライムと 区別される (第79回)
      noise({ filter: 'lowpass', ff: 1150, ff2: 430, dur: 0.15, v: 0.08, pos });
      tone({ wave: 'sine', f: jit(430), f2: 210, dur: 0.11, v: 0.06, pos });
    } else if (kind === 'slime') {
      // スライム: ふわっと雲が散る (低通のノイズ + 小さな落ち)
      noise({ filter: 'lowpass', ff: 750, ff2: 260, dur: 0.24, v: 0.12, pos });
      tone({ wave: 'sine', f: jit(300), f2: 130, dur: 0.18, v: 0.09, pos });
    } else if (kind === 'heavy') {
      // 大きい歩き手: 重い金属の崩れ
      tone({ wave: 'square', f: jit(150), f2: 62, dur: 0.18, v: 0.13, filter: 'lowpass', ff: 900, pos });
      noise({ filter: 'lowpass', ff: 800, dur: 0.12, v: 0.10, pos });
    } else {
      // 歩き手: ゼンマイの崩れ (短い金属音 + 歯車のからから)
      tone({ wave: 'square', f: jit(230), f2: 95, dur: 0.11, v: 0.11, filter: 'lowpass', ff: 1400, pos });
      noise({ filter: 'bandpass', ff: 3000, q: 2, dur: 0.07, v: 0.07, pos });
    }
  }
  function place(pos) {
    // 置く: ずっ + 真鍮の輪 (置き場の方向から)
    tone({ wave: 'sine', f: 165, f2: 72, dur: 0.13, v: 0.18, pos });
    tone({ wave: 'triangle', f: 624, dur: 0.26, v: 0.08, delay: 0.03, pos });
    noise({ filter: 'lowpass', ff: 500, dur: 0.08, v: 0.09, pos });
  }
  function upgrade(pos) {
    // 強くする: 上がり方の 3 音の chime (塔の方向から)
    tone({ wave: 'triangle', f: 523, dur: 0.14, v: 0.11, pos });
    tone({ wave: 'triangle', f: 659, dur: 0.14, v: 0.11, delay: 0.09, pos });
    tone({ wave: 'triangle', f: 880, dur: 0.22, v: 0.12, delay: 0.18, pos });
  }
  function sell(pos) {
    // 売る: 下がる 2 音 (軽く・塔の方向から)
    tone({ wave: 'triangle', f: 880, dur: 0.09, v: 0.10, pos });
    tone({ wave: 'triangle', f: 587, dur: 0.14, v: 0.10, delay: 0.08, pos });
  }
  function lifeLost(pos) {
    // 命が減る: 低い警報 (わずかにずれた 2 音・0.08 秒のなめらかな立ち上がり・灯台の方向から)
    tone({ wave: 'sawtooth', f: 174, dur: 0.5, v: 0.11, a: 0.08, filter: 'lowpass', ff: 700, pos });
    tone({ wave: 'sawtooth', f: 185, dur: 0.5, v: 0.09, a: 0.08, filter: 'lowpass', ff: 700, pos });
    noise({ filter: 'lowpass', ff: 300, dur: 0.4, v: 0.08, a: 0.05, pos });
  }
  function deny() {
    // できない時 (お金が足りない等・第53回): 短く乾いた低い 2 音。
    // 命を失う警報 (lifeLost) や置く音 (place) とかぶらない高さ。
    if (!gapOk('deny', 0.12)) return;
    tone({ wave: 'square', f: jit(196), dur: 0.06, v: 0.08, filter: 'lowpass', ff: 900 });
    tone({ wave: 'square', f: jit(147), dur: 0.08, v: 0.08, delay: 0.07, filter: 'lowpass', ff: 800 });
  }
  function waveStart(pos) {
    // 波の始め: 角の呼び (5 度の上がり・門の方向から)
    tone({ wave: 'triangle', f: 392, dur: 0.22, v: 0.13, a: 0.02, pos });
    tone({ wave: 'triangle', f: 587, dur: 0.3, v: 0.13, a: 0.02, delay: 0.16, pos });
  }
  function stageClear(pos) {
    // ステージ くりあげ (第124回・3周目): 暖かい 上がり方の 4 音 — 「この ステージを
    // 越えた」という 大きな 出来事に 音が 無かった のを 埋める (第79回の 教訓:
    // 光の 大きな 出来事には 音が 付く)。最後の 勝ち (victory) とは 違う 声
    // (ここは D 系の 暖色・victory は 明るい 長調の アルペジオ)。
    const seq = [587, 740, 880, 1175];
    for (let i = 0; i < seq.length; i++) {
      tone({ wave: 'triangle', f: seq[i], dur: i === 3 ? 0.45 : 0.15, v: 0.11, delay: i * 0.12, pos });
    }
    tone({ wave: 'sine', f: 293, dur: 0.55, v: 0.07, a: 0.02, pos }); // 低い 暖かの 土台
  }
  function bonus(pos) {
    // 早く呼ぶ ボーナス (第124回・3周目): 短い 明るい コインの 2 音 — 波の 角
    // (waveStart) の うしろ 0.16 秒から。「早く呼んだ → お金が 戻った」が
    // 耳でも 読める (表示は toast と お金の 光の 印が 既にある)。
    tone({ wave: 'sine', f: jit(1319), dur: 0.09, v: 0.07, delay: 0.16, pos });
    tone({ wave: 'sine', f: jit(1760), dur: 0.12, v: 0.07, delay: 0.24, pos });
  }
  function bossIncoming(pos) {
    // ボスが来た: 深い rumble + 不協和 (116/123 のわずかなずらし・門の方向から)
    tone({ wave: 'sawtooth', f: 58, f2: 41, dur: 1.2, v: 0.16, a: 0.15, filter: 'lowpass', ff: 240, pos });
    tone({ wave: 'sawtooth', f: 116, dur: 1.0, v: 0.06, a: 0.2, filter: 'lowpass', ff: 400, delay: 0.1, pos });
    tone({ wave: 'sawtooth', f: 123, dur: 1.0, v: 0.06, a: 0.2, filter: 'lowpass', ff: 400, delay: 0.1, pos });
    noise({ filter: 'lowpass', ff: 200, ff2: 90, dur: 1.2, v: 0.12, a: 0.2, pos });
  }
  function bossForm(pos) {
    // ボスの型かえ (第79回): 外殻がはじける (低い割れ + 水晶の高い shimmer)。
    // 型かえの 光の場面 (回 44) に 音が なかった のを 埋める。ボスが来た (bossIncoming)
    // と 混ざらない ように 高い 側から 始まる。
    noise({ filter: 'lowpass', ff: 700, ff2: 150, dur: 0.5, v: 0.17, a: 0.01, pos });
    tone({ wave: 'sine', f: 82, f2: 55, dur: 0.5, v: 0.14, a: 0.01, pos });
    tone({ wave: 'triangle', f: jit(1568), f2: 2093, dur: 0.35, v: 0.07, a: 0.05, delay: 0.12, pos });
    tone({ wave: 'triangle', f: jit(2093), dur: 0.3, v: 0.05, a: 0.05, delay: 0.2, pos });
  }
  function victory(pos) {
    // 勝ち: 明るい上がり方のアルペジオ (灯台の方向から)
    const seq = [523, 659, 784, 1047];
    for (let i = 0; i < seq.length; i++) {
      tone({ wave: 'triangle', f: seq[i], dur: i === 3 ? 0.5 : 0.16, v: 0.12, delay: i * 0.13, pos });
    }
  }
  function defeat(pos) {
    // 負け: ゆっくり下がる 3 音 + 低い rumble (灯台の方向から)
    tone({ wave: 'sine', f: 330, f2: 311, dur: 0.4, v: 0.12, a: 0.03, pos });
    tone({ wave: 'sine', f: 262, f2: 247, dur: 0.4, v: 0.12, a: 0.03, delay: 0.3, pos });
    tone({ wave: 'sine', f: 196, f2: 147, dur: 0.8, v: 0.13, a: 0.05, delay: 0.6, pos });
    noise({ filter: 'lowpass', ff: 220, dur: 1.2, v: 0.08, a: 0.2, pos });
  }

  return { unlock, setCam, shot, hit, blast, kill, place, upgrade, sell, lifeLost, deny, waveStart, stageClear, bonus, bossIncoming, bossForm, victory, defeat,
    // 音楽の内部 (Mus から使う・第40回): ctx と音楽ゲインと声の材料
    music: { ctx: () => ctx, gain: () => musicGain, tone: mTone, noise: mNoise, vol: MUSIC_VOL } };
})();

// ---------- 音楽 (WebAudio・第40回) ----------
// WebAudio で作る短い曲の繰り返し (外部の音源は使わない・既存の曲に似せない)。
// 曲は 5 つ: タイトル / ステージ 1 (夜明け) / ステージ 2 (昼の終わり) /
// ステージ 3 (夕焼けから宵) / ボス。全部 musicGain 経由で、効果音より小さく。
// 曲は五音音階とオスティナートの短いパターンの繰り返し (どの既存の曲でもなく、
// その場で合成する)。ゲームのループから Mus.tick() が 0.45 秒先まで音符を
// スケジュールする (setInterval は使わない・タブを隠して戻った時でもかまけない)。
// 第132回 (I38 3周目): 曲が 遊びに 寄り添う — heat (波の 熱)。build では 静かな
// 同じ曲、wave になると ステージの曲に うすい 脈動の層 (低い鼓動 + 裏の tick)が
// 乗る。heat が 0→1 に 上がった時、曲は 一度 深い 息を 吸う (うすい ノイズの
// swell)。層は musicGain のまま (効果音より小さい 決まりは そのまま)。
const Mus = (() => {
  const mf = (m) => 440 * Math.pow(2, (m - 69) / 12); // MIDI → Hz

  // --- タイトルの曲「雲間の灯台」: 静か・D 五音音階・鈴と低いドローン ---
  // 第87回 (I38 2周目): 静かなハープのアルペジオ (小節ごとに 2 音・うすく) を 足して
  // 動きを 出し、奇数ループでは 低い D3 の 鈴が 一度 鳴る (曲の 回りが 一目で 分かる)。
  const TITLE_ARP = [[69, 74], [66, 71], [69, 78], [71, 69]];
  const TITLE_MEL = [
    [0, 69, 4], [4, 66, 2], [6, 64, 2], [8, 62, 6], [14, 64, 2],
    [16, 66, 4], [20, 69, 2], [22, 71, 2], [24, 69, 8],
    [32, 74, 4], [36, 71, 2], [38, 69, 2], [40, 66, 6], [46, 64, 2],
    [48, 62, 4], [52, 64, 2], [54, 66, 2], [56, 69, 8],
  ];
  const TITLE_DRONE = [[0, 38, 16], [16, 45, 16], [32, 38, 16], [48, 45, 16]];
  const TITLE_SPARK = [[12, 81], [28, 86], [44, 81], [60, 74]];

  // --- ステージ 1 (夜明け): G 五音音階・流れるアルペジオ ---
  const S1_ARP_A = [67, 71, 74, 76, 74, 71, 67, 71, 74, 76, 79, 76, 74, 71, 69, 67];
  const S1_ARP_B = [69, 71, 74, 76, 79, 76, 74, 71, 76, 74, 71, 69, 67, 69, 71, 74];
  const S1_BASS = [43, 50, 45, 50]; // 小節ごとの低い音 (G D A D)

  // --- ステージ 2 (昼の終わり): D 五音音階・もっと明るく動く ---
  const S2_MEL = [
    [0, 74, 2], [2, 76, 2], [4, 78, 2], [6, 76, 2], [8, 74, 2], [10, 71, 2], [12, 69, 4],
    [16, 66, 2], [18, 69, 2], [20, 71, 2], [22, 74, 2], [24, 76, 3], [27, 74, 1], [28, 71, 4],
    [32, 74, 2], [34, 76, 2], [36, 78, 2], [38, 81, 2], [40, 78, 2], [42, 76, 2], [44, 74, 4],
    [48, 71, 2], [50, 74, 2], [52, 76, 2], [54, 74, 2], [56, 71, 2], [58, 69, 2], [60, 66, 4],
  ];
  const S2_BASS = [38, 45, 47, 45];

  // --- ステージ 3 (夕焼けから宵): B 五音音階・低いドローンと疎らな旋律 ---
  const S3_MEL = [
    [0, 71, 6], [6, 69, 2], [8, 66, 4], [12, 64, 4],
    [16, 62, 6], [22, 64, 2], [24, 66, 8],
    [32, 69, 4], [36, 66, 4], [40, 64, 4], [44, 62, 4],
    [48, 59, 8], [56, 62, 4], [60, 64, 4],
  ];
  const S3_DRONE = [[0, 35, 32], [32, 42, 32]];

  // --- ボスの曲: E のオスティナート + 不協和のスタブ (E+Bb) ・緊張 ---
  const BOSS_OST = [40, 40, 43, 40, 46, 40, 43, 45];

  const TRACKS = {
    title: {
      bpm: 60, bars: 8,
      play(s, t, M, loop) {
        const sd = 30 / 60; // 8分音符の長さ
        const bar = (s / 8) | 0, inBar = s % 8;
        for (const [st, m, len] of TITLE_MEL) if (st === s) M.tone({ wave: 'sine', f: mf(m), t, dur: len * sd * 0.95, v: 0.34, a: 0.03, ff: 2400 });
        for (const [st, m, len] of TITLE_DRONE) if (st === s) M.tone({ wave: 'sine', f: mf(m), t, dur: len * sd * 0.9, v: 0.2, a: 0.4 });
        for (const [st, m] of TITLE_SPARK) if (st === s) M.tone({ wave: 'sine', f: mf(m), t, dur: 1.6, v: 0.09, a: 0.01 });
        // 第87回: うすいハープのアルペジオ (旋律よりずっと小さく・動いている感じ)
        if (inBar === 2) M.tone({ wave: 'sine', f: mf(TITLE_ARP[bar % 4][0]), t, dur: 1.1, v: 0.09, a: 0.02, ff: 2200 });
        if (inBar === 6) M.tone({ wave: 'sine', f: mf(TITLE_ARP[bar % 4][1]), t, dur: 1.1, v: 0.08, a: 0.02, ff: 2200 });
        // 第87回: 奇数ループの 頭に 低い D3 の 鈴 (曲が 一周したことが 分かる)
        if (loop % 2 === 1 && s === 0) M.tone({ wave: 'sine', f: mf(50), t, dur: 2.4, v: 0.1, a: 0.05 });
      },
    },
    stage1: {
      bpm: 96, bars: 8,
      play(s, t, M, loop, heat) {
        const bar = (s / 8) | 0, inBar = s % 8;
        const arp = (bar % 4 < 2) ? S1_ARP_A : S1_ARP_B;
        M.tone({ wave: 'triangle', f: mf(arp[s % 16]), t, dur: 0.26, v: 0.26, a: 0.012, ff: 3000 });
        if (inBar === 0) M.tone({ wave: 'sine', f: mf(S1_BASS[bar % 4]), t, dur: 0.9, v: 0.3, a: 0.02 });
        if (inBar === 4) M.tone({ wave: 'sine', f: mf(S1_BASS[bar % 4] + 7), t, dur: 0.7, v: 0.2, a: 0.02 });
        // 第87回: 小節の 頭に うすい パッド (基音+五度・遅い立ち上がり) — 夜明けの 暖かさ
        if (inBar === 0) {
          const b = S1_BASS[bar % 4];
          M.tone({ wave: 'sine', f: mf(b + 12), t, dur: 2.2, v: 0.07, a: 0.5 });
          M.tone({ wave: 'sine', f: mf(b + 19), t, dur: 2.2, v: 0.05, a: 0.6 });
        }
        // 第87回: 奇数ループでは アルペジオの 高いオクターブが まばらに 鳴る
        if (loop % 2 === 1 && (inBar === 0 || inBar === 4)) M.tone({ wave: 'sine', f: mf(arp[s % 16] + 12), t, dur: 0.22, v: 0.06, a: 0.012, ff: 4200 });
        // 第132回 (I38 3周目): 波の 脈動の層 — 拍 1・3 に うすい 鼓動 (70→35 Hz)、
        // 裏拍 (2・6) に 小さな tick。build (heat 0) では 層が 無い — 同じ曲が
        // 準備の 間だけ 静かになる (曲の 切りかえでは ない・層の 出方だけ)。
        if (heat >= 1) {
          if (inBar % 4 === 0) M.tone({ wave: 'sine', f: 70, f2: 35, t, dur: 0.12, v: 0.1, a: 0.004 });
          if (inBar % 4 === 2) M.noise({ filter: 'bandpass', ff: 2400, q: 2, dur: 0.03, v: 0.03, t });
        }
      },
    },
    stage2: {
      bpm: 108, bars: 8,
      play(s, t, M, loop, heat) {
        const sd = 30 / 108;
        const bar = (s / 8) | 0, inBar = s % 8;
        for (const [st, m, len] of S2_MEL) if (st === s % 64) M.tone({ wave: 'triangle', f: mf(m), t, dur: len * sd * 0.92, v: 0.28, a: 0.012, ff: 3400 });
        if (inBar === 0) M.tone({ wave: 'sine', f: mf(S2_BASS[bar % 4]), t, dur: 0.5, v: 0.3, a: 0.02 });
        if (inBar === 4) M.tone({ wave: 'sine', f: mf(S2_BASS[bar % 4]), t, dur: 0.4, v: 0.22, a: 0.02 });
        if (inBar % 2 === 1) M.noise({ filter: 'highpass', ff: 7000, dur: 0.03, v: 0.05, t }); // 軽いハット
        // 第87回: 小節の 頭に うすい パッド (基音+五度) — 昼の 厚み
        if (inBar === 0) {
          const b = S2_BASS[bar % 4];
          M.tone({ wave: 'sine', f: mf(b + 12), t, dur: 1.9, v: 0.06, a: 0.45 });
          M.tone({ wave: 'sine', f: mf(b + 19), t, dur: 1.9, v: 0.045, a: 0.55 });
        }
        // 第87回: 奇数ループでは 小節の 最後の 8分に 低い 基音の 取りこぼし (次の 小節へ 進む)
        if (loop % 2 === 1 && inBar === 7) M.tone({ wave: 'sine', f: mf(S2_BASS[bar % 4] + 12), t, dur: 0.22, v: 0.12, a: 0.01 });
        // 第132回: 波の 脈動の層 — 拍 1・3 に 低い 鼓動 + 裏拍の アクセント tick
        // (ハットは 常に あるので、tick は はっとした 高い 帯で 区別する)
        if (heat >= 1) {
          if (inBar % 4 === 0) M.tone({ wave: 'sine', f: 70, f2: 35, t, dur: 0.12, v: 0.1, a: 0.004 });
          if (inBar % 4 === 2) M.noise({ filter: 'bandpass', ff: 3200, q: 2.5, dur: 0.03, v: 0.04, t });
        }
      },
    },
    stage3: {
      bpm: 84, bars: 8,
      play(s, t, M, loop, heat) {
        const sd = 30 / 84;
        for (const [st, m, len] of S3_MEL) if (st === s) M.tone({ wave: 'sine', f: mf(m), t, dur: len * sd * 0.95, v: 0.3, a: 0.05, ff: 1800 });
        for (const [st, m, len] of S3_DRONE) if (st === s) M.tone({ wave: 'sine', f: mf(m), t, dur: len * sd * 0.92, v: 0.22, a: 0.6 });
        if (s === 28 || s === 60) M.tone({ wave: 'sine', f: mf(81), t, dur: 1.4, v: 0.08, a: 0.01 }); // 遠い鈴
        // 第87回: ドローンの 頭に 同じ 声の低い 音 (B2 / F#3・宵の 厚み)
        if (s === 0) M.tone({ wave: 'sine', f: mf(47), t, dur: 5.5, v: 0.08, a: 0.8 });
        if (s === 32) M.tone({ wave: 'sine', f: mf(54), t, dur: 5.5, v: 0.07, a: 0.8 });
        // 第87回: 奇数ループでは もうひとつ 遠い 鈴 (D6)
        if (loop % 2 === 1 && s === 20) M.tone({ wave: 'sine', f: mf(86), t, dur: 1.8, v: 0.07, a: 0.01 });
        // 第132回: 波の 脈動の層 — 宵の 緊張。拍 1・3 に 深い 遅い 鼓動
        // (84 bpm では 1.4 秒に 一度) + とても うすい 高い tick (星の かすか)。
        if (heat >= 1) {
          const inBar = s % 8;
          if (inBar % 4 === 0) M.tone({ wave: 'sine', f: 70, f2: 35, t, dur: 0.14, v: 0.11, a: 0.004 });
          if (inBar % 4 === 2) M.noise({ filter: 'highpass', ff: 6500, dur: 0.05, v: 0.025, t });
        }
      },
    },
    boss: {
      bpm: 140, bars: 4,
      play(s, t, M, loop) {
        const sd = 30 / 140;
        const inBar = s % 8;
        M.tone({ wave: 'sawtooth', f: mf(BOSS_OST[inBar]), t, dur: sd * 0.8, v: 0.3, a: 0.008, ff: 800 });
        if (inBar % 2 === 0) M.tone({ wave: 'sine', f: 100, f2: 42, t, dur: 0.12, v: 0.4, a: 0.004 }); // 重い鼓動
        if (inBar % 2 === 1) M.noise({ filter: 'highpass', ff: 7000, dur: 0.03, v: 0.06, t });
        if (s === 14 || s === 30) M.tone({ wave: 'sawtooth', f: mf(52), t, dur: sd * 1.6, v: 0.2, a: 0.01, ff: 600 });
        if (s === 28) { // 不協和のスタブ (E + Bb: ボスの緊張)
          M.tone({ wave: 'triangle', f: mf(64), t, dur: 0.35, v: 0.22, a: 0.01 });
          M.tone({ wave: 'triangle', f: mf(70), t, dur: 0.35, v: 0.18, a: 0.01 });
        }
        // 第87回: 奇数ループでは 高いオスティナートの アクセント + もうひとつの
        // 不協和のスタブ + ループの 境目へ 向かう ノイズの riser (緊張が 積もる)
        if (loop % 2 === 1) {
          if (inBar % 4 === 2) M.tone({ wave: 'sawtooth', f: mf(BOSS_OST[inBar] + 12), t, dur: sd * 0.6, v: 0.1, a: 0.008, ff: 1200 });
          if (s === 12) {
            M.tone({ wave: 'triangle', f: mf(64), t, dur: 0.3, v: 0.14, a: 0.01 });
            M.tone({ wave: 'triangle', f: mf(70), t, dur: 0.3, v: 0.11, a: 0.01 });
          }
          if (s === 24) M.noise({ filter: 'bandpass', ff: 700, ff2: 5200, dur: 1.5, v: 0.05, a: 0.9, t });
        }
      },
    },
  };

  let cur = null;      // 再生中の曲名 (null = 無音)
  let started = false; // スケジュールの初期済みか
  let step = 0;        // 曲の何ステップ目か
  let nextT = 0;       // 次のステップの ctx 時刻
  // 第132回 (I38 3周目): heat — 曲が 波に 寄り添うか。0 = 静か (build/intro/
  // stageClear/title・boss は 独自の緊張を持つ) / 1 = wave (脈動の層が 乗る)。
  // lift = heat が 0→1 に 上がった時、一度だけ 鳴る うすい 息 (swell)。
  let heat = 0;
  let lift = false;

  // phase から再生する曲を選ぶ (タイトル / ボス / ステージ 1-3 / 結果の画面は無音)
  function wantFor(phase, stage) {
    if (phase === 'title') return 'title';
    if (phase === 'boss') return 'boss';
    if (phase === 'victory' || phase === 'gameOver') return null;
    if (phase === 'paused') return cur; // 一時停止の間の曲はそのまま
    return 'stage' + Math.max(1, Math.min(3, stage || 1));
  }

  function setTrack(name) {
    if (name === cur) return;
    cur = name; step = 0; started = false;
    lift = false; // 曲の 切りかえで 飲み込まれた 息を 運ばない (第132回)
    const M = Snd.music;
    const ctx = M.ctx();
    const g = M.gain();
    if (!ctx || !g) return; // まだ音が始まっていない: unlock 後の最初の tick で始める
    // 前の曲を うすく (0.25 秒)、新しい曲を うすく 入る (0.5 秒) — 切りかえを 目立たせない
    try {
      const t = ctx.currentTime;
      if (g.gain.cancelScheduledValues) g.gain.cancelScheduledValues(t);
      if (g.gain.setValueAtTime) {
        g.gain.setValueAtTime(g.gain.value, t);
        g.gain.linearRampToValueAtTime(0.0001, t + 0.25);
        g.gain.setValueAtTime(0.0001, t + 0.26);
        g.gain.linearRampToValueAtTime(M.vol, t + 0.8);
      } else {
        g.gain.value = M.vol;
      }
    } catch (e) { /* だめでも そのまま 鳴らす */ }
    nextT = ctx.currentTime + 0.3;
  }

  // 第132回: heat は phase から — wave だけ 1、一時停止は 前のまま、他は 0。
  // 0→1 の 上がりで swell を 一度 立てる (tick が consume する)。
  function sync(phase, stage) {
    const h = (phase === 'wave') ? 1 : (phase === 'paused' ? heat : 0);
    if (h === 1 && heat === 0) lift = true;
    heat = h;
    setTrack(wantFor(phase, stage));
  }

  // ゲームのループから 毎フレーム 呼ぶ: 0.45 秒先までの 音符を スケジュールする
  function tick() {
    const M = Snd.music;
    const ctx = M.ctx();
    if (!ctx || !cur) return;
    // 第132回: heat の 上がりに 一度だけ、うすい 息 (曲が 波の 前で 深く 吸う)。
    // 波の 角 (waveStart) とは 違う 声 — 低い 帯の 広がり (ff 300→1800・0.9 秒)。
    if (lift) {
      lift = false;
      M.noise({ filter: 'bandpass', ff: 300, ff2: 1800, dur: 0.9, v: 0.04, a: 0.55, t: ctx.currentTime + 0.06 });
    }
    if (!started) {
      started = true;
      if (nextT < ctx.currentTime) { nextT = ctx.currentTime + 0.08; step = 0; }
    } else if (nextT < ctx.currentTime - 0.5) {
      // タブを 隠して 戻った 時など: 過去の 時刻を 追かけ せず 曲の 最初から
      nextT = ctx.currentTime + 0.1; step = 0;
    }
    const tr = TRACKS[cur];
    const stepDur = 30 / tr.bpm; // 8分音符
    const total = tr.bars * 8;
    let guard = 0;
    while (nextT < ctx.currentTime + 0.45 && guard++ < 48) {
      // 第87回: 曲の 回り (loop) を 渡す — 奇数ループで 小さな 変化が 立つ
      // 第132回: 熱 (heat) も 渡す — wave の 間だけ 脈動の層が 乗る
      tr.play(step % total, nextT, M, Math.floor(step / total), heat);
      nextT += stepDur;
      step++;
    }
  }

  return { sync, tick };
})();

// 最初のクリックか Enter で音を始める (ART: 音)。unlock は何度呼んでも安全。
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pointerdown', () => Snd.unlock());
  window.addEventListener('keydown', () => Snd.unlock());
}

// ---------- renderer / scene / camera ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
// 第50回: three r187 では PCFSoftShadowMap が 無くなった (_warn して PCF に 落ちる_)。
// PCFShadowMap を 直接 指定し、shadow.radius で 柔らかい影を 得る (警告も 消える)。
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
// 第46回 (見栄えの仕上げ 3): 霧を 少し 遠くへ (90〜300)。雲の海の 中景 (100〜250)
// が 霧色に 溶けて 空白の 平らな 面に なる のを 防ぐ。地平 (420 の 円盤の ふち)
// は 従来どおり 完全に 霧に 溶けるので 空との 継ぎ目は 見えない。
scene.fog = new THREE.Fog(0xD8B48E, 90, 300);

const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 800);
Snd.setCam(camera); // 音の位置 (第79回): 效果音を 画面の 左右に 回す

// 金属の映り込み
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;

// ---------- 空 (グラデーションの球・ステージごとに光の時間帯を変える) ----------
// 第36回 (I34): ステージごとの光の時間帯。
//   0: ステージ 1 夜明け (青と金) — 上の空は夜明けの青・地平は金の光
//   1: ステージ 2 昼の終わり (金と白い雲) — 明るい金の光・白い雲のすじ
//   2: ステージ 3 夕焼けから宵 (橙と紫) — 地平は夕焼け橙・上は紫・宵の星少し
// 各パレットは 空 (stops)・霧 (fog)・半球光 (hemiSky/hemiGround)・太陽の光 (sun)・
// 太陽の面とはく (sunDisk/glowTint)・雲の海 (sea*/mid*/top*/low*/seaEmissive)・
// 空に描く 太陽の光 (glow) を持つ。
// 照明の強さ (hemi 0.85 / sun 2.4) はどの時間帯でもそのまま (明るさの下限を守る)。
// 第84回 (I34 2周目): 「時間帯」を 空の 雲の 形で 読む 段を 足した。
//   bandAlpha — 地平の 暖かい 帯の 強さ (夜明けと 宵は 強く・昼の終わりは うすく)
//   cloudLit/cloudCool/cloudShade — 雲の 2 色 (当たる光・冷たい 光・影)。
//     1 本の すじ = 影の 楕円 + 光の 楕円 の 2 枚 (雲が 光を 受ける)
//   cloudAlpha/cloudWide/cloudThin — すじの 濃さ・幅・厚さ (時間帯ごとの 雲の 性格)
//   cloudY0/cloudY1 — すじが 載る 高さの 帯 (朝は 高い・宵は 地平のそば)
//   cloudLitBelow — 宵は 太陽が 低いので 光る 縁が 雲の 下 (夜明け・昼は 上)
//   sunScale/glowScale/haloScale — 太陽の 面とはくの 大きさ (宵は 大きな 沈む 太陽)
//   haloBase/glintBase — 外輪と 光の 筋の 呼吸の 基準 (点検の 範囲内に 収める)
//   rimIntensity — 縁の 光の 強さ (hemi/sun の 決まりには 触れない)
// 第128回 (I34 3周目): 光の 「向き」と 「深さ」も 時間帯に 従う。
//   sunDir — 太陽の 向き (高度・方位)。夜明けは 低い 太陽 (長い 影)・昼の終わりは
//     高い 太陽・宵は 地平のそばの 沈む 太陽。applySky が sunDir に 写して
//     太陽の 面・はく・平行光・縁の 光・光の 筋・空の 模様を 一緒に 置きなおす
//     (影の 向きと 長さで 「時間帯」が 遊ぶ画面でも 読めるように)。
//   fogNear/fogFar — 霧の 深さ。夜明けと 昼の終わりは 澄んだ 空気・宵は 深まる 霞
//     (遠景の 島が いっそう 溶ける = 「宵が 近い」が 遠景から 読める)。
const SKY_PALETTES = [
  { stops: [[0, '#33517F'], [0.30, '#4E6FA5'], [0.48, '#7C7FA8'], [0.60, '#C9A98E'], [0.72, '#F6C9A0'], [0.86, '#F0B45C'], [1.0, '#E89A4B']],
    stars: 0, warm: 0.55, fog: 0xD8B48E, rim: 0x9DB8E8,
    hemiSky: 0x8FA6CC, hemiGround: 0xE8A860, sun: 0xFFE0A8,
    sunDisk: 0xFFE9B8, glowTint: 0xFFE0B0,
    seaBase: '#C7A689', seaPuffLight: '#FFE9C8', seaPuffDark: '#8A93B8',
    seaShadow: '#707CA6', // 第142回: 雲の海に 流す 影 (夜明けの青の 暗い 変奏)
    midLight: '#FFE9C8', midDark: '#9A8AA8',
    topLight: '#FFF0D8', topDark: '#C89A70',
    lowLight: '#FFE9C8', lowDark: '#8A93B8',
    seaEmissive: 0xE8A860, glow: '#FFD9A0',
    bandAlpha: 0.34, cloudLit: '#FFE9C8', cloudCool: '#C9D6EC', cloudShade: '#7E8CB0',
    cloudAlpha: 0.95, cloudWide: 1.05, cloudThin: 0.85, cloudY0: 0.28, cloudY1: 0.80, cloudLitBelow: false,
    sunScale: 1.0, glowScale: 170, haloScale: 360, haloBase: 0.32, glintBase: 0.09, rimIntensity: 0.85,
    // 第147回 (I07・4周目): ブルームも 時間帯に 従う — 夜明けは 基準 (強さ 1.0・半径 0.9)。
    bloomStrength: 1.0, bloomRadius: 0.9,
    sunDir: [0.787941, 0.35752, 0.501326], fogNear: 90, fogFar: 300 },
  { stops: [[0, '#5E7FB5'], [0.30, '#8FA6C4'], [0.50, '#C8C2B0'], [0.64, '#F0D8A8'], [0.78, '#F6C988'], [0.90, '#F0B468'], [1.0, '#E8A850']],
    stars: 0, warm: 0.4, fog: 0xE8C89A, rim: 0xC4D6EA,
    hemiSky: 0xFFF0D8, hemiGround: 0xE8B070, sun: 0xFFECC8,
    sunDisk: 0xFFF0D0, glowTint: 0xFFF0D8,
    seaBase: '#E3C69E', seaPuffLight: '#FFF6E4', seaPuffDark: '#D8B488',
    seaShadow: '#A89078', // 第142回: 昼の終わり — 暖かい 灰の 影 (岩茶の 暗い 変奏)
    midLight: '#FFF8EA', midDark: '#E0C098',
    topLight: '#FFFBF0', topDark: '#E8CCA4',
    lowLight: '#FFF6E4', lowDark: '#D8B488',
    seaEmissive: 0xF0C080, glow: '#FFEFC8',
    bandAlpha: 0.20, cloudLit: '#FFFDF2', cloudCool: '#F2E4C8', cloudShade: '#CDBA98',
    cloudAlpha: 1.10, cloudWide: 1.10, cloudThin: 1.15, cloudY0: 0.30, cloudY1: 0.86, cloudLitBelow: false,
    sunScale: 0.85, glowScale: 150, haloScale: 315, haloBase: 0.26, glintBase: 0.10, rimIntensity: 0.68,
    // 第147回: 昼の終わり — 明るい 場面なので haloを しめる (光が 霞に 溶けて 広がらない)。
    bloomStrength: 0.88, bloomRadius: 0.82,
    sunDir: [0.607253, 0.694147, 0.386525], fogNear: 90, fogFar: 320 },
  { stops: [[0, '#2E2A52'], [0.28, '#4A3A6E'], [0.46, '#7A4E82'], [0.60, '#B06A78'], [0.74, '#E88A58'], [0.88, '#F08A4B'], [1.0, '#E8703C']],
    stars: 60, warm: 0.6, fog: 0xA87890, rim: 0xC89AE0,
    hemiSky: 0xB08AB8, hemiGround: 0xE8824B, sun: 0xFFB878,
    sunDisk: 0xFFC080, glowTint: 0xFFC890,
    seaBase: '#D89878', seaPuffLight: '#FFD8B0', seaPuffDark: '#8A6488',
    seaShadow: '#6A4E7E', // 第142回: 宵 — 紫の 影 (夜明けの青の 暗い 変奏・第3回の 言葉)
    midLight: '#FFE0C0', midDark: '#9A6E90',
    topLight: '#FFE8D0', topDark: '#B07888',
    lowLight: '#FFD8B0', lowDark: '#8A6488',
    seaEmissive: 0xE8703C, glow: '#FF9E5E',
    bandAlpha: 0.46, cloudLit: '#F0955A', cloudCool: '#C87890', cloudShade: '#54406E',
    cloudAlpha: 1.20, cloudWide: 1.25, cloudThin: 0.95, cloudY0: 0.36, cloudY1: 0.88, cloudLitBelow: true,
    sunScale: 1.5, glowScale: 215, haloScale: 435, haloBase: 0.44, glintBase: 0.12, rimIntensity: 0.95,
    // 第147回: 宵 — 暗い 空なので 灯台と 灯が 真正の 灯台の 光として 開く (一段 強くて 広い halo)。
    bloomStrength: 1.25, bloomRadius: 1.05,
    sunDir: [0.81859, 0.241584, 0.521103], fogNear: 70, fogFar: 240 },
];
// 太陽の向き (空の模様・太陽の面・平行光・縁の光が 共有する)。第50回: 空の模様に
// 太陽の光を 描くので 空より先に 定める。
// 第128回: 表が 唯一の 答え — 初期値は pal0 (夜明けの 低い 太陽)、applySky が
// ステージの 切りかえで 表から 写す (placeSunDecor が 置きのなおしを 一手に 担う)。
const sunDir = new THREE.Vector3().fromArray(SKY_PALETTES[0].sunDir).normalize();
// 第50回 (空と光・2周目): 空の模様を 512×1024 に 上げ、太陽のまわりの
// 暖かい光 (地平の帯 + 太陽の位置の 輪) を 描く。球の UV は
// u = atan2(z, −x) / 2π・canvas y = acos(y) / π × H (flipY 想定) なので、
// 光は 太陽の面 (sunDir) の 真後ろに 載る。ふちを 超える光は 回り込みの
// 写しを 描いて 継ぎ目を 消す (雲の海と同じ 決まり)。
function hexToRgba(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}
function makeSkyTexture(paletteIdx) {
  const pal = SKY_PALETTES[paletteIdx] || SKY_PALETTES[0];
  const W = 512, H = 1024;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const grad = g.createLinearGradient(0, 0, 0, H);
  for (const [stop, color] of pal.stops) grad.addColorStop(stop, color);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, H);
  // 太陽の 位置 (canvas 座標・u/v は 上の 決まりどおり)
  const sx = (((Math.atan2(sunDir.z, -sunDir.x) / (Math.PI * 2)) % 1) + 1) % 1 * W;
  const sy = Math.acos(Math.min(1, Math.max(-1, sunDir.y))) / Math.PI * H;
  // 地平の 暖かい 帯 (地平 y = H/2 で いちばん 暖かく・上へ 消える)
  // 第84回: 帯の 強さは ステージごとに (夜明けと 宵は 強く・昼の終わりは うすく)
  const band = g.createLinearGradient(0, H * 0.30, 0, H * 0.50);
  band.addColorStop(0, hexToRgba(pal.glow, 0));
  band.addColorStop(1, hexToRgba(pal.glow, pal.bandAlpha));
  g.fillStyle = band;
  g.fillRect(0, H * 0.30, W, H * 0.20);
  // 第96回 (I02 3周目): 地平の 霧の 帯。雲の海 (半径 420 の 円盤) は ふちが 霧に
  // 完全に 溶ける (霧色) のに、空の 地平は 元々 パレットの 地平の 色なので
  // 継ぎ目が 残っていた。地平 (y = H/2) の すぐ 上に 霧色の 帯を 1 本
  // (地平で いちばん 濃く・上へ 消す) 置いて 海と 空を 同じ 霧に 溶かす。
  const fogHex = '#' + pal.fog.toString(16).padStart(6, '0');
  const haze = g.createLinearGradient(0, H * 0.40, 0, H * 0.50);
  haze.addColorStop(0, hexToRgba(fogHex, 0));
  haze.addColorStop(1, hexToRgba(fogHex, 0.85));
  g.fillStyle = haze;
  g.fillRect(0, H * 0.40, W, H * 0.10);
  // 太陽のまわりの 輪 (ふちを 超えると 回り込みも 描く)
  const gr = W * 0.52;
  const glowAt = (x) => {
    const rg = g.createRadialGradient(x, sy, 0, x, sy, gr);
    rg.addColorStop(0, hexToRgba(pal.glow, 0.42));
    rg.addColorStop(0.45, hexToRgba(pal.glow, 0.16));
    rg.addColorStop(1, hexToRgba(pal.glow, 0));
    g.fillStyle = rg;
    g.fillRect(x - gr, sy - gr, gr * 2, gr * 2);
  };
  glowAt(sx);
  if (sx < gr) glowAt(sx + W); // 継ぎ目の 回り込み
  if (sx > W - gr) glowAt(sx - W);
  // 第142回 (I02・4周目): 太陽と 反対側の 冷たい 向こう光。空は 太陽の 側の
  // 暖かい 光しか 持たなかったため、反対側が 一色に 読めていた。反対側に
  // うすい 冷たい 向こう光 (cloudCool の 暗い 変奏) を 置いて 空に 深さを
  // 与える — 縁の 光 (第41回)の 言葉の 空の 版。
  const ar = W * 0.42;
  const ax = (sx + W / 2) % W;
  const coolAt = (x) => {
    const rg = g.createRadialGradient(x, sy, 0, x, sy, ar);
    rg.addColorStop(0, hexToRgba(pal.cloudCool, 0.14));
    rg.addColorStop(0.5, hexToRgba(pal.cloudCool, 0.05));
    rg.addColorStop(1, hexToRgba(pal.cloudCool, 0));
    g.fillStyle = rg;
    g.fillRect(x - ar, sy - ar, ar * 2, ar * 2);
  };
  coolAt(ax);
  if (ax < ar) coolAt(ax + W); // 継ぎ目の 回り込み
  if (ax > W - ar) coolAt(ax - W);
  // 星 (上の空だけ・ステージ 3 の宵に少し)
  if (pal.stars > 0) {
    for (let i = 0; i < pal.stars; i++) {
      const x = Math.random() * W;
      const y = Math.random() * H * 0.4; // 上の 40% だけ
      const s = Math.random() < 0.15 ? 2.4 : 1.4;
      g.globalAlpha = 0.35 + Math.random() * 0.55;
      g.fillStyle = Math.random() < 0.8 ? '#FFF4E0' : '#D8E4FF';
      g.fillRect(x, y, s, s);
    }
    g.globalAlpha = 1;
  }
  // 第84回 (I34 2周目): 雲のすじを 2 色に した — 「時間帯」を 雲の 形で 読む。
  // 1 本の すじ = 影の 楕円 1 + 光の 楕円 1 (計 70 本・楕円は 140 個)。太陽が 上なら
  // 光は 上・影は 下 (夜明けと 昼の終わり)・太陽が 低ければ 光る 縁は 下 (宵)。
  // すじの 濃さ・幅・厚さ・高さの 帯は パレットごとに (雲の 性格が 時間帯で 変わる)。
  // 太陽のそばは 明るく (boost は 従来どおり)。
  const streak = (x, y, w, ry, col, a) => {
    g.globalAlpha = a;
    g.fillStyle = col;
    g.beginPath();
    g.ellipse(x, y, w, ry, 0, 0, Math.PI * 2);
    g.fill();
  };
  for (let i = 0; i < 70; i++) {
    const litCol = Math.random() < pal.warm ? pal.cloudLit : pal.cloudCool;
    const x = Math.random() * W;
    let dx = Math.abs(x - sx); dx = Math.min(dx, W - dx); // 継ぎ目をまたぐ 距離
    const boost = 0.6 * Math.exp(-(dx * dx) / (0.30 * W * 0.30 * W));
    const a = (0.08 + Math.random() * 0.10) * pal.cloudAlpha * (1 + boost);
    const y = H * (pal.cloudY0 + Math.random() * (pal.cloudY1 - pal.cloudY0));
    const w = (24 + Math.random() * 90) * (W / 256) * pal.cloudWide;
    const ry = (2.5 + Math.random() * 5) * (H / 512) * pal.cloudThin;
    if (pal.cloudLitBelow) {
      // 宵: 上の 縁が 紫の 影・下の 縁が 橙に 光る (太陽は 地平のそば)
      streak(x, y - ry * 0.7, w, ry, pal.cloudShade, a * 0.9);
      streak(x, y + ry * 0.55, w * 0.92, ry * 0.72, litCol, a);
    } else {
      // 夜明けと 昼の終わり: 光は 上・影は 下 (太陽は 上から)
      streak(x, y + ry * 0.8, w * 0.96, ry * 0.8, pal.cloudShade, a * 0.8);
      streak(x, y - ry * 0.3, w, ry, litCol, a);
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(400, 32, 24),
  new THREE.MeshBasicMaterial({ map: makeSkyTexture(0), side: THREE.BackSide, fog: false })
);
scene.add(sky);
let skyTexIdx = 0;
// ステージごとに 空・霧・光・雲の海の色を差し替える (照明の強さはそのまま・明るさの下限を守る)
function applySky(stage) {
  const idx = stage >= 3 ? 2 : Math.max(0, stage - 1);
  if (idx === skyTexIdx) return;
  skyTexIdx = idx;
  const pal = SKY_PALETTES[idx];
  // 第128回 (I34 3周目): 太陽の 高度も ステージごとに — 光の 向き (影)が 時間帯に 従う。
  // 太陽の 面・はく・平行光・縁の 光・光の 筋を 一緒に 置きなおしてから 空の 模様を
  // 描く (空の 光の 輪が 太陽の 位置に 従う)。
  sunDir.fromArray(pal.sunDir).normalize();
  placeSunDecor();
  const old = sky.material.map;
  sky.material.map = makeSkyTexture(idx);
  if (old) old.dispose();
  sky.material.needsUpdate = true;
  scene.fog.color.set(pal.fog);
  // 第128回: 霧の 深さも ステージごとに (宵は 深まる 霞・昼の終わりは 澄む)
  scene.fog.near = pal.fogNear;
  scene.fog.far = pal.fogFar;
  // 第147回: ブルームの 強さと 半径も 時間帯に 従う (閾値 1.0 は 共通のまま)。
  bloom.strength = pal.bloomStrength;
  bloom.radius = pal.bloomRadius;
  rimLight.color.set(pal.rim);
  hemi.color.set(pal.hemiSky);
  hemi.groundColor.set(pal.hemiGround);
  sunLight.color.set(pal.sun);
  sun.material.color.set(pal.sunDisk);
  sunGlow.material.color.set(pal.glowTint);
  seaMat.map = SEA_SETS[idx].sea;
  seaMat.emissive.set(pal.seaEmissive);
  seaMat.needsUpdate = true;
  // 第142回: 影の 層も ステージごとの 影の 色 (表が 唯一の 答え)
  seaShadowMat.map = SEA_SETS[idx].shadow;
  seaShadowMat.needsUpdate = true;
  // 第96回: 流れる 雲の カードも ステージごとの 光を 受ける
  driftMat.map = SEA_SETS[idx].drift;
  driftMat.needsUpdate = true;
  // 第138回: 雲の 天端も ステージごとの 光を 受ける (表が 唯一の 答え)
  applySeaPuffPalette(idx);
  const midMat = seaLayerMid.children[0].material;
  const topMat = seaLayerTop.children[0].material;
  midMat.map = SEA_SETS[idx].mid;
  topMat.map = SEA_SETS[idx].top;
  midMat.emissive.set(pal.seaEmissive);
  topMat.emissive.set(pal.seaEmissive);
  midMat.needsUpdate = true;
  topMat.needsUpdate = true;
  const lowMat = seaLayerLow.children[0].material;
  lowMat.map = SEA_SETS[idx].low;
  lowMat.emissive.set(pal.seaEmissive);
  lowMat.needsUpdate = true;
  sunHalo.material.color.set(pal.glowTint);
  sunStar.material.color.set(pal.glowTint); // 第123回: 点の 星も 太陽色に
  seaGlint.material.color.set(pal.glowTint); // 第78回: 光の筋も ステージごとの 太陽色に
  // 第84回: 太陽の 大きさ・外輪・縁の 光も ステージごとに (宵は 大きな 沈む 太陽と
  // 強い 外輪・昼の終わりは 小さな 明るい 太陽)。呼吸の 基準も 差し替える
  // (updateWorld が seaGlintBase / sunHaloBase を 使う)。
  sun.scale.setScalar(pal.sunScale);
  sunGlow.scale.set(pal.glowScale, pal.glowScale, 1);
  sunHalo.scale.set(pal.haloScale, pal.haloScale, 1);
  sunHaloBase = pal.haloBase;
  seaGlintBase = pal.glintBase;
  rimLight.intensity = pal.rimIntensity;
}

// 第128回 (I34 3周目): 太陽の 向きを 共有する 物を 一手に 置きなおす (applySky が
// ステージの 切りかえで 呼ぶ)。起動時の 初期配置 (pal0・夜明け)も 同じ 規則。
function placeSunDecor() {
  sun.position.copy(sunDir).multiplyScalar(340);
  sunGlow.position.copy(sunDir).multiplyScalar(330);
  sunHalo.position.copy(sunDir).multiplyScalar(335);
  sunStar.position.copy(sunDir).multiplyScalar(332);
  sunLight.position.copy(sunDir).multiplyScalar(90);
  rimLight.position.set(-sunDir.x * 70, 45, -sunDir.z * 70);
  // 光の 筋: 長い 軸を 水平な 太陽の 向きへ (初期化の 節と 同じ 規則)
  const hl = Math.hypot(sunDir.x, sunDir.z) || 1;
  const sx = sunDir.x / hl, sz = sunDir.z / hl;
  seaGlint.rotation.order = 'YXZ';
  seaGlint.rotation.x = -Math.PI / 2; // 水平に 伏せる (上を 向く)
  seaGlint.rotation.y = Math.atan2(-sz, sx); // 長い 軸 (local +x) を 太陽の 向きへ
  seaGlint.position.set(sx * 135, -19.3, sz * 135); // 遊び場のそばから 地平へ
  seaGlintBasePos = { x: sx * 135, z: sz * 135, sx, sz };
}

// 太陽 (遠景の光る面)
const sun = new THREE.Mesh(
  new THREE.SphereGeometry(14, 16, 16),
  new THREE.MeshBasicMaterial({ color: 0xFFE9B8, fog: false })
);
sun.position.copy(sunDir).multiplyScalar(340);
scene.add(sun);

// 太陽のまわりの光のはく (加算合成の sprite・夕焼けの輪)
function makeGlowTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grad.addColorStop(0.0, 'rgba(255,232,196,0.85)');
  grad.addColorStop(0.22, 'rgba(255,200,150,0.42)');
  grad.addColorStop(0.55, 'rgba(246,160,110,0.14)');
  grad.addColorStop(1.0, 'rgba(246,160,110,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeGlowTexture(), blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false, color: 0xFFE0B0,
}));
sunGlow.position.copy(sunDir).multiplyScalar(330);
sunGlow.scale.set(170, 170, 1);
scene.add(sunGlow);

// 第50回: もっと 広く うすい 外の はく (夕焼けの 外輪・draw call +1)
const sunHalo = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeGlowTexture(), blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false, color: 0xFFE0B0, opacity: 0.32,
}));
sunHalo.position.copy(sunDir).multiplyScalar(335);
sunHalo.scale.set(360, 360, 1);
scene.add(sunHalo);

// 第123回 (I28・3周目): 太陽のまわりの 四つの 点の 星 — 加算合成の sprite。
// 太陽が 「丸い 面」で なく 「光る 点」に 読めるように (ゆっくり 回り・うすく 呼吸)。
// draw call +1。色は applySky で ステージごとに 差し替える。
function makeStarTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  g.translate(128, 128);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.rotate(i * Math.PI / 2);
    const grad = g.createLinearGradient(0, 0, 124, 0);
    grad.addColorStop(0, 'rgba(255,236,200,0.5)');
    grad.addColorStop(0.35, 'rgba(255,214,160,0.16)');
    grad.addColorStop(1, 'rgba(246,160,110,0)');
    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(0, -7);
    g.lineTo(124, -1.2);
    g.lineTo(124, 1.2);
    g.lineTo(0, 7);
    g.closePath();
    g.fill();
    g.restore();
  }
  const rad = g.createRadialGradient(0, 0, 0, 0, 0, 34);
  rad.addColorStop(0, 'rgba(255,240,210,0.55)');
  rad.addColorStop(1, 'rgba(255,240,210,0)');
  g.fillStyle = rad;
  g.beginPath(); g.arc(0, 0, 34, 0, Math.PI * 2); g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const sunStar = new THREE.Sprite(new THREE.SpriteMaterial({
  map: makeStarTexture(), blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, fog: false, color: 0xFFE0B0, opacity: 0.12,
}));
sunStar.position.copy(sunDir).multiplyScalar(332);
sunStar.scale.set(150, 150, 1);
scene.add(sunStar);

// 第78回 (2周目): 雲の海に 太陽が 映る 光の筋 —
// 太陽の 方角に 沿って 雲の海の上に 伏せた 加算合成の 面。雲の海が 「光を 受ける」
// が 面で 読める。透明度は 0.10 ± 0.03 の ごく ゆっくりな 呼吸 (点滅の 決まり・
// 周期 約 70 秒)。draw call +1。色は applySky で ステージごとに 差し替える。
// 第84回: 呼吸の 基準値は パレットごとに (applySky が 差し替える・初期値は pal0)。
// 点検の 範囲 (seaGlint 0.05〜0.15) に 収める。
let seaGlintBase = 0.09;
let sunHaloBase = 0.32;
let seaGlintBasePos = null; // 第123回: 光の筋の 座る 場所 (太陽の 向きに 沿って すべる)
const seaGlint = new THREE.Mesh(
  new THREE.PlaneGeometry(260, 60),
  new THREE.MeshBasicMaterial({
    map: makeGlowTexture(), blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, fog: false,
    color: 0xFFE0B0, opacity: 0.09,
  })
);
{
  // 水平な 太陽の 向き (xz 面) を 求める
  const hl = Math.hypot(sunDir.x, sunDir.z) || 1;
  const sx = sunDir.x / hl, sz = sunDir.z / hl;
  seaGlint.rotation.order = 'YXZ';
  seaGlint.rotation.x = -Math.PI / 2; // 水平に 伏せる (上を 向く)
  seaGlint.rotation.y = Math.atan2(-sz, sx); // 長い 軸 (local +x) を 太陽の 向きへ
  seaGlint.position.set(sx * 135, -19.3, sz * 135); // 遊び場のそばから 地平へ
  seaGlintBasePos = { x: sx * 135, z: sz * 135, sx, sz };
}
scene.add(seaGlint);

// ---------- 雲の海 ----------
// 第46回 (見栄えの仕上げ 3): 雲の海を「積雲の海」に 作り直した。
// 前は うすい 粒を 900 個 散らしただけで、点検の 写真では 平らな ベージュの
// 空白に しかなかった。今度は (1) 大きな うねり (海面の 深さ) (2) 積雲の
// 房 (暗い 下面 → 胴 → 明るい 上面・太陽は 上から) (3) ふちの 粒は 端で
// 回り込んで 描く (repeat 6×6 の 継ぎ目が 見えない) の 3 層。
// 面は 2 枚の まま (draw call 不変)・模様は canvas のみ (ART 遵守)。
function seaBlob(g, x, y, rx, ry, rot) {
  // 端を 超える 粒は 反対側にも 描いて タイルの 継ぎ目を 消す
  const m = Math.max(rx, ry) + 2;
  const xs = [x];
  if (x < m) xs.push(x + 512); else if (x > 512 - m) xs.push(x - 512);
  const ys = [y];
  if (y < m) ys.push(y + 512); else if (y > 512 - m) ys.push(y - 512);
  for (const px of xs) for (const py of ys) {
    g.beginPath();
    g.ellipse(px, py, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  }
}
function makeCloudSeaTexture(base, puffLight, puffDark) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = base;
  g.fillRect(0, 0, 512, 512);
  // 第96回 (I02 3周目): 大きな うねり — 海面の 大規模な 構造。遊ぶカメラの
  // 距離では 中規模の 房 (14〜44 px) が 小さすぎたので、海が うすい 一面の
  // 牛乳に 読めていた。超大型の うねり 8 枚 (半径 150〜240) で 大きな 雲の
  // 塊の うねり を 海に 与える (房の 下・すべての 模様の 地)。
  for (let i = 0; i < 8; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 150 + Math.random() * 90;
    g.globalAlpha = 0.05 + Math.random() * 0.05;
    g.fillStyle = Math.random() < 0.5 ? puffLight : puffDark;
    seaBlob(g, x, y, r, r * 0.45, Math.random() * Math.PI);
  }
  // 大きな うねり (海面の 深さ。第88回: コントラストを 上げて 海が 一色に ならないように)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 70 + Math.random() * 130;
    g.globalAlpha = 0.08 + Math.random() * 0.08;
    g.fillStyle = Math.random() < 0.5 ? puffLight : puffDark;
    seaBlob(g, x, y, r, r * 0.5, Math.random() * Math.PI);
  }
  // 第88回: もっと 大きな 冷たい 影 (海の 深さ。島が 背景から 浮いて 見える)
  for (let i = 0; i < 14; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 90 + Math.random() * 110;
    g.globalAlpha = 0.05 + Math.random() * 0.05;
    g.fillStyle = puffDark;
    seaBlob(g, x, y, r, r * 0.45, Math.random() * Math.PI);
  }
  // 第133回 (I39・3周目): 中規模の うねりの 二遍目 — 点検の 写真では 海が
  // いまだに クリームの 一色に 読めていた (霧が 洗う 前に 構造を 残す ため)。
  // 冷たい 影の 上限 (props_test: alpha ≤ 0.17) の 中で 12 枚 足す。
  for (let i = 0; i < 12; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 55 + Math.random() * 90;
    g.globalAlpha = 0.09 + Math.random() * 0.07;
    g.fillStyle = Math.random() < 0.5 ? puffLight : puffDark;
    seaBlob(g, x, y, r, r * 0.5, Math.random() * Math.PI);
  }
  // 積雲の 房: 暗い 下面 → 胴 → 明るい 上面 (130 房)
  // 第96回: 房を 一回り 大きく・下面と 上面の コントラストを 少し 上げる
  // (遊ぶカメラで 房が 読める 大きさへ。sea_test の 下限は すべて 超えたまま)
  for (let i = 0; i < 130; i++) {
    const cx = Math.random() * 512, cy = Math.random() * 512;
    const s = 16 + Math.random() * 34;
    const rot = (Math.random() - 0.5) * 0.6;
    const n = 5 + Math.floor(Math.random() * 4);
    // 暗い 下面 (雲の 影。第88回: 少し 濃く・第96回: もう一段)
    g.fillStyle = puffDark;
    g.globalAlpha = 0.20 + Math.random() * 0.14;
    for (let k = 0; k < n; k++) {
      seaBlob(g, cx + (Math.random() - 0.5) * s * 2.4, cy + s * 0.22 + (Math.random() - 0.5) * s * 0.5,
        s * (0.5 + Math.random() * 0.5), s * (0.22 + Math.random() * 0.16), rot);
    }
    // 胴 (地色と 明るい色の あいだ。第133回: 少し 明るく — 房の 光が 読めるように)
    g.fillStyle = puffLight;
    g.globalAlpha = 0.15 + Math.random() * 0.10;
    for (let k = 0; k < n; k++) {
      seaBlob(g, cx + (Math.random() - 0.5) * s * 2.0, cy + (Math.random() - 0.5) * s * 0.5,
        s * (0.45 + Math.random() * 0.5), s * (0.26 + Math.random() * 0.2), rot);
    }
    // 明るい 上面 (太陽を 受ける 天端。第96回: 少し 明るく・第133回: もう一段)
    g.fillStyle = puffLight;
    g.globalAlpha = 0.28 + Math.random() * 0.18;
    for (let k = 0; k < n; k++) {
      seaBlob(g, cx + (Math.random() - 0.5) * s * 1.6, cy - s * 0.18 + (Math.random() - 0.5) * s * 0.35,
        s * (0.3 + Math.random() * 0.4), s * (0.16 + Math.random() * 0.14), rot);
    }
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 第142回: 異方性 — 遊ぶカメラは 海を 斜めから 見る (模様の repeat 6×6 が
  // 斜めの 角度で ぼやけて 一色に 読めていた)。模様 (第80回)には 付けられて
  // いたが 雲の海には なかった。
  tex.anisotropy = seaAniso();
  return tex;
}
// 第142回 (I02・4周目): 雲の海の 模様の 異方性 (seaAniso)。renderer の 対応する
// だけ 上げる (スタブでは 1)。海・層・カード・影の 模様で 共有する。
function seaAniso() {
  return Math.max(1, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
    ? renderer.capabilities.getMaxAnisotropy() : 1);
}
// 第142回 (I02・4周目): 雲の海の 影の 層 — 海に 動く 光と 影を 与える。
// 雲の海は 「光」(emissive + 受光側) しか 持たなかったため、点検の 距離では
// クリームの 一面上に 読めていた。大きな 冷たい 影を 流す 面を 1 枚 (draw call
// +1) — 島が 海に 影を 落とす (第88回)のと 同じ 言葉で、今度は 雲そのものが
// 影を 落とす。色は ステージごとに 5 色の 暗い 変奏 (pal の seaShadow)。
// 影の 粒は 第88回の 冷たい 影 (alpha ≤ 0.17 の 決まり) より もう うすく
// (≤ 0.11) — 影の 層は 模様で なく 動きと 深さの ため。
function makeCloudShadowTexture(darkCol) {
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 512;
  const g = cv.getContext('2d');
  g.fillStyle = darkCol;
  // 大きな うねり (海の 深さの 規模)
  for (let i = 0; i < 10; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 130 + Math.random() * 100;
    g.globalAlpha = 0.05 + Math.random() * 0.05;
    seaBlob(g, x, y, r, r * 0.45, Math.random() * Math.PI);
  }
  // 中规模の 影 (うねりの あいだ)
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * 512, y = Math.random() * 512;
    const r = 60 + Math.random() * 70;
    g.globalAlpha = 0.05 + Math.random() * 0.06;
    seaBlob(g, x, y, r, r * 0.5, Math.random() * Math.PI);
  }
  g.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = seaAniso();
  return tex;
}
// 雲の海も ステージごとの 光を 受けて 内側から やわらかく 光る (emissive を 少し)
const seaMat = new THREE.MeshStandardMaterial({
  roughness: 1, metalness: 0,
  emissive: 0xE8A860, emissiveIntensity: 0.10,
});
const cloudSea = new THREE.Mesh(new THREE.CircleGeometry(420, 48), seaMat);
cloudSea.rotation.x = -Math.PI / 2;
cloudSea.position.y = -20;
// 第88回: 島が 雲の海に 影を 落とす (影の 受け手)。浮かぶ 島が 海に "乗って" 見える。
cloudSea.receiveShadow = true;
scene.add(cloudSea);

// 柔らかい雲の面 (ふちを溶かした半透明の層・光を受ける・ゆっくり動く)
// 第46回: 粒を 散らす だけでなく「房」にする (暗い 下面 + 明るい 上面・
// 受光側と 影側)。alphaを やや 上げて 層が 見えるように。
function makeCloudLayerTexture(puffLight, puffDark, count, rMin, rMax, alphaScale) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 512;
  const g = cv.getContext('2d');
  for (let i = 0; i < count; i++) {
    const cx = Math.random() * 512, cy = Math.random() * 512;
    const s = rMin + Math.random() * (rMax - rMin);
    const rot = (Math.random() - 0.5) * 0.7;
    const n = 3 + Math.floor(Math.random() * 3);
    // 影側 (下面)
    g.fillStyle = puffDark;
    g.globalAlpha = (0.08 + Math.random() * 0.10) * alphaScale;
    for (let k = 0; k < n; k++) {
      seaBlob(g, cx + (Math.random() - 0.5) * s * 2.0, cy + s * 0.18 + (Math.random() - 0.5) * s * 0.4,
        s * (0.5 + Math.random() * 0.5), s * (0.24 + Math.random() * 0.16), rot);
    }
    // 受光側 (上面)
    g.fillStyle = puffLight;
    g.globalAlpha = (0.10 + Math.random() * 0.12) * alphaScale;
    for (let k = 0; k < n; k++) {
      seaBlob(g, cx + (Math.random() - 0.5) * s * 1.7, cy - s * 0.14 + (Math.random() - 0.5) * s * 0.3,
        s * (0.4 + Math.random() * 0.45), s * (0.2 + Math.random() * 0.16), rot);
    }
  }
  // ふちをうすめて空と霧に溶かす (ふちまで やや 遠くから 溶かして 層を 見せる)
  g.globalAlpha = 1;
  const fade = g.createRadialGradient(256, 256, 110, 256, 256, 256);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.78, 'rgba(0,0,0,0.55)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = seaAniso(); // 第142回: 斜めの 角度で 模様の 構造を 残す
  return tex;
}
// 第96回 (I02 3周目): 流れる 雲の カードの 模様 — 房の 集まり 1 集まりを
// 256×256 に 描き、ふちを 霧へ 溶かす (addCloudLayer の 層と 違い 1 枚 = 1 枚の 雲)。
// 色は ステージごとの 光 (midLight / midDark) を 使う (applySky で 差し替える)。
function makeCloudDriftTexture(lightCol, darkCol) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 256;
  const g = cv.getContext('2d');
  const cx = 128, cy = 128;
  for (let k = 0; k < 6; k++) {
    const ox = (Math.random() - 0.5) * 90;
    const oy = (Math.random() - 0.5) * 40;
    const rx = 34 + Math.random() * 40;
    const ry = rx * (0.4 + Math.random() * 0.2);
    // 暗い 下面 (雲の 影)
    g.globalAlpha = 0.30 + Math.random() * 0.16;
    g.fillStyle = darkCol;
    g.beginPath();
    g.ellipse(cx + ox, cy + oy + 10, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    // 明るい 上面 (太陽を 受ける 天端)
    g.globalAlpha = 0.34 + Math.random() * 0.18;
    g.fillStyle = lightCol;
    g.beginPath();
    g.ellipse(cx + ox * 0.8, cy + oy - 6, rx * 0.85, ry * 0.8, 0, 0, Math.PI * 2);
    g.fill();
  }
  // ふちをうすめて 霧に 溶かす (層の 模様と 同じ 言葉)
  g.globalAlpha = 1;
  const fade = g.createRadialGradient(128, 128, 40, 128, 128, 128);
  fade.addColorStop(0, 'rgba(0,0,0,1)');
  fade.addColorStop(0.72, 'rgba(0,0,0,0.6)');
  fade.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = fade;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = seaAniso(); // 第142回: 斜めの 角度で 模様の 構造を 残す
  return tex;
}
function addCloudLayer(radius, y, tex, emissiveIntensity) {
  const mat = new THREE.MeshStandardMaterial({
    map: tex, transparent: true, depthWrite: false,
    roughness: 1, metalness: 0,
    emissive: 0xE8A860, emissiveIntensity,
  });
  const grp = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), mat);
  m.rotation.x = -Math.PI / 2;
  grp.add(m);
  grp.position.y = y;
  scene.add(grp);
  return grp;
}
// ステージごとの雲の海の色 (3 パレットぶん 先に作っておいて applySky で差し替える)
// 第50回: 低く 漂う 霧の 層を 1 枚 足した (土台と 中景の あいだ・
// 島の ふちの すぐ 下で 流れる・draw call +1)。光を受ける (emissive)。
const SEA_SETS = SKY_PALETTES.map((p) => ({
  sea: makeCloudSeaTexture(p.seaBase, p.seaPuffLight, p.seaPuffDark),
  shadow: makeCloudShadowTexture(p.seaShadow), // 第142回: 流れる 影の 層
  low: makeCloudLayerTexture(p.lowLight, p.lowDark, 420, 24, 70, 0.9),
  mid: makeCloudLayerTexture(p.midLight, p.midDark, 560, 16, 52, 1.0),
  top: makeCloudLayerTexture(p.topLight, p.topDark, 300, 20, 60, 0.8),
  drift: makeCloudDriftTexture(p.midLight, p.midDark),
}));
seaMat.map = SEA_SETS[0].sea;
const seaLayerLow = addCloudLayer(400, -17, SEA_SETS[0].low, 0.08);
const seaLayerMid = addCloudLayer(340, -14, SEA_SETS[0].mid, 0.10);
const seaLayerTop = addCloudLayer(250, -10, SEA_SETS[0].top, 0.14);

// 第142回 (I02・4周目): 雲の海の 影の 層 — 土台 (−20)と 低い 霧の 層 (−17)の
// あいだ。遊びの 面より 必ず 下。MeshBasicMaterial (影は 光を 受けない) +
// 霧 (地平へ 溶ける)。模様は updateWorld で 土台と 違う 向きへ ごく ゆっくり
// ずらす (光と 影の 視差 — 海が 「流れる」が 動きで 読める)。
const seaShadowMat = new THREE.MeshBasicMaterial({
  map: SEA_SETS[0].shadow, transparent: true, depthWrite: false,
});
const seaShadow = new THREE.Mesh(new THREE.CircleGeometry(420, 48), seaShadowMat);
seaShadow.rotation.x = -Math.PI / 2;
seaShadow.position.y = -19.2;
scene.add(seaShadow);

// ---------- 明かり ----------
const hemi = new THREE.HemisphereLight(0x8FA6CC, 0xE8A860, 0.85);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xFFE0A8, 2.4);
sunLight.position.copy(sunDir).multiplyScalar(90);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -55; sunLight.shadow.camera.right = 55;
sunLight.shadow.camera.top = 55; sunLight.shadow.camera.bottom = -55;
sunLight.shadow.camera.near = 10; sunLight.shadow.camera.far = 220;
sunLight.shadow.bias = -0.0006;
sunLight.shadow.radius = 5; // 第50回: 柔らかい影 (PCF の radius は 有効)
// 第50回: normalBias で 影の ざらつき (acne) を 除く (柔らかい影を 保ったまま)
sunLight.shadow.normalBias = 0.02;
scene.add(sunLight);
scene.add(sunLight.target);
sunLight.target.position.set(0, 0, 0);
// 縁の光 (第41回): 太陽と逆向きからの冷たい光 (影は付けない・ draw call 不変)。
// 暖かい背景 (雲の海と地平) から 島・塔・敵の輪郭を 引きはがす。
// 色は ステージごとに SKY_PALETTES の rim (夜明けの青 / 昼の終わり / 宵の紫)。
const rimLight = new THREE.DirectionalLight(0x9DB8E8, 0.85); // 第133回: pal0 と 同じ 初期値 (第88回の 0.72 から 少し 強めて 島を 背景から 引きはがす)
rimLight.position.set(-sunDir.x * 70, 45, -sunDir.z * 70);
scene.add(rimLight);

// ---------- canvas 模様 (草・土・岩の層・木の板・石の道・真鍮・帆布) ----------
// 第33回 (I31): 模様を全部 canvas で描く (外部の画像は使わない)。
// 色は 5 色の組みとその明暗の変奏だけを使う。材質ごとに roughness と metalness を変える
// (草 0.95/0・土 1/0・岩 0.9/0.05・木 0.8/0・石の道 0.95/0・真鍮 0.35/0.85・帆布 0.95/0)。
// 金属の映り込みは scene.environment (RoomEnvironment + PMREM・上の「金属の映り込み」)。
function makePatternTexture(draw, size, repeatX, repeatY) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeatX) tex.repeat.set(repeatX, repeatY || repeatX);
  tex.colorSpace = THREE.SRGBColorSpace;
  // 第80回 (I31 2周目): 斜めから見る地面の模様を 鮮明に (hardware が 対応するだけ)
  tex.anisotropy = Math.max(1, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
    ? renderer.capabilities.getMaxAnisotropy() : 1);
  return tex;
}

// 第80回 (I31 2周目): 起伏 (bumpMap) — 同じ 模様を 高さとして 別の canvas に 描く。
// 色は 載せない (NoColorSpace のまま)・repeat は 色と同じに する。
// 草の葉・岩の層の境・敷石の目地・木目・織り目・研ぎのすじが 光で 読める。
// draw call は 増えない (材质の 一部として 載る)。
function makeBumpTexture(draw, size, repeatX, repeatY) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d'), size);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  if (repeatX) tex.repeat.set(repeatX, repeatY || repeatX);
  tex.anisotropy = Math.max(1, (renderer.capabilities && renderer.capabilities.getMaxAnisotropy)
    ? renderer.capabilities.getMaxAnisotropy() : 1);
  return tex;
}

// 草 (島の上面): 明暗のうねり + 短い草の葉 + ときどき桃の小さな花
const grassTex = makePatternTexture((g, S) => {
  g.fillStyle = '#6E9450'; // 第41回: 地平の暖かい霧から 島を 引きはがすため 少し深い緑
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) { // 明暗の大きなうねり (第41回: コントラストを上げる)
    g.globalAlpha = 0.10 + Math.random() * 0.14;
    g.fillStyle = Math.random() < 0.5 ? '#8FB56E' : '#69904E';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 10 + Math.random() * 26, 6 + Math.random() * 16,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  const blades = ['#8FB56E', '#69904E', '#A3BE77', '#5F8446', '#93B871'];
  g.lineWidth = 1;
  for (let i = 0; i < 2200; i++) { // 草の葉 (縦の短い線)
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.strokeStyle = blades[(Math.random() * blades.length) | 0];
    const x = Math.random() * S, y = Math.random() * S;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 1.6, y - (2.5 + Math.random() * 3.5));
    g.stroke();
  }
  for (let i = 0; i < 14; i++) { // 第88回:  darkerな斑 (上面の陰影。遠くからでも 草に 斑が 読める)
    g.globalAlpha = 0.08 + Math.random() * 0.08;
    g.fillStyle = Math.random() < 0.5 ? '#5F8446' : '#557A3E';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 18 + Math.random() * 34, 10 + Math.random() * 20,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 26; i++) { // 小さな花 (桃の明暗の変奏)
    g.globalAlpha = 0.75;
    g.fillStyle = Math.random() < 0.5 ? '#F6C9A0' : '#E8D9A0';
    g.fillRect(Math.random() * S, Math.random() * S, 1.6, 1.6);
  }
  for (let i = 0; i < 6; i++) { // 第88回: 花の 塊 (ひとつに 5〜8 の桃。遠くから 色で 読める)
    const cx = Math.random() * S, cy = Math.random() * S;
    const n = 5 + ((Math.random() * 4) | 0);
    for (let k = 0; k < n; k++) {
      g.globalAlpha = 0.8;
      g.fillStyle = Math.random() < 0.5 ? '#F6C9A0' : '#E8D9A0';
      g.fillRect(cx + (Math.random() - 0.5) * 14, cy + (Math.random() - 0.5) * 10, 1.8, 1.8);
    }
  }
  g.globalAlpha = 1;
}, 256, 2, 2);
// 草の 起伏: 葉は 隆起・うねりは やわらかい 高低 (第80回)
const grassBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#7d7d7d';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 60; i++) { // 明暗の大きなうねり (やわらかい 高低)
    g.globalAlpha = 0.05 + Math.random() * 0.06;
    g.fillStyle = Math.random() < 0.5 ? '#9a9a9a' : '#666666';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 10 + Math.random() * 26, 6 + Math.random() * 16,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.lineWidth = 1;
  for (let i = 0; i < 2200; i++) { // 草の葉 (隆起と くぼみの 交互)
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.strokeStyle = Math.random() < 0.5 ? '#b8b8b8' : '#5f5f5f';
    const x = Math.random() * S, y = Math.random() * S;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + (Math.random() - 0.5) * 1.6, y - (2.5 + Math.random() * 3.5));
    g.stroke();
  }
  for (let i = 0; i < 26; i++) { // 小さな花 (少し 隆起)
    g.globalAlpha = 0.8;
    g.fillStyle = '#c8c8c8';
    g.fillRect(Math.random() * S, Math.random() * S, 1.6, 1.6);
  }
  g.globalAlpha = 1;
}, 256, 2, 2);

// 土 (草と岩のあいだの帯): 横の層 + 小石
const dirtTex = makePatternTexture((g, S) => {
  g.fillStyle = '#7A685A';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8 + Math.random() * 10) { // 土の層
    g.globalAlpha = 0.10 + Math.random() * 0.10;
    g.fillStyle = Math.random() < 0.5 ? '#6B5D52' : '#8D7A66';
    g.fillRect(0, y, S, 4 + Math.random() * 8);
  }
  for (let i = 0; i < 160; i++) { // 小石
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.fillStyle = ['#6B5D52', '#8D7A66', '#5C5048', '#9E8B76'][(Math.random() * 4) | 0];
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 2.2, 0.6 + Math.random() * 1.6,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}, 128, 3, 1);
// 土の 起伏: 層は うすい 高低・小石は 隆起 (第80回)
const dirtBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8 + Math.random() * 10) { // 土の層
    g.globalAlpha = 0.10 + Math.random() * 0.10;
    g.fillStyle = Math.random() < 0.5 ? '#6a6a6a' : '#969696';
    g.fillRect(0, y, S, 4 + Math.random() * 8);
  }
  for (let i = 0; i < 160; i++) { // 小石 (隆起)
    g.globalAlpha = 0.5 + Math.random() * 0.5;
    g.fillStyle = '#a8a8a8';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 0.8 + Math.random() * 2.2, 0.6 + Math.random() * 1.6,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}, 128, 3, 1);

// 岩 (島の底の層・塔と灯台の石): うねる境界の層 + ひび + 粒子
const rockTex = makePatternTexture((g, S) => {
  g.fillStyle = '#7E6B57'; // 第41回: 島の底を 雲の海から 暗く 引きはがす
  g.fillRect(0, 0, S, S);
  const tones = ['#8D7A66', '#6B5D52', '#7E6B57', '#5C5048', '#877460'];
  let y = 0, ti = 0;
  while (y < S) { // 層 (上のふちがうねる)
    const h = 14 + Math.random() * 30;
    g.fillStyle = tones[ti++ % tones.length];
    g.globalAlpha = 0.55 + Math.random() * 0.30;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= S; x += 16) {
      g.lineTo(x, y + Math.sin(x * 0.05 + ti * 2.1) * 3 + (Math.random() - 0.5) * 2);
    }
    g.lineTo(S, y + h);
    g.lineTo(0, y + h);
    g.closePath();
    g.fill();
    y += h;
  }
  g.globalAlpha = 0.5; // ひび (とがった暗い線)
  g.strokeStyle = '#5C5048';
  for (let i = 0; i < 10; i++) {
    g.lineWidth = 0.8 + Math.random() * 1.2;
    let x = Math.random() * S, cy = Math.random() * S;
    g.beginPath();
    g.moveTo(x, cy);
    const steps = 5 + ((Math.random() * 6) | 0);
    for (let s = 0; s < steps; s++) {
      x += (Math.random() - 0.5) * 30;
      cy += 6 + Math.random() * 18;
      g.lineTo(x, cy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 900; i++) { // 細かい粒子
    g.fillStyle = Math.random() < 0.5 ? 'rgba(92,80,72,0.35)' : 'rgba(158,139,118,0.35)';
    g.fillRect(Math.random() * S, Math.random() * S, 1.4, 1.4);
  }
}, 256, 1, 1);
// 岩の 起伏: 層ごとの 高低 + 層の境の くぼみ + ひび (第80回)
const rockBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  const tones = ['#8c8c8c', '#747474', '#808080', '#686868', '#878787'];
  let y = 0, ti = 0;
  while (y < S) { // 層 (上のふちがうねる・層ごとに 高低が 違う)
    const h = 14 + Math.random() * 30;
    g.fillStyle = tones[ti++ % tones.length];
    g.globalAlpha = 0.55 + Math.random() * 0.30;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= S; x += 16) {
      g.lineTo(x, y + Math.sin(x * 0.05 + ti * 2.1) * 3 + (Math.random() - 0.5) * 2);
    }
    g.lineTo(S, y + h);
    g.lineTo(0, y + h);
    g.closePath();
    g.fill();
    // 層の境 (くぼんだ 暗い 線)
    g.globalAlpha = 0.45;
    g.strokeStyle = '#4a4a4a';
    g.lineWidth = 1.2;
    g.beginPath();
    for (let x = 0; x <= S; x += 16) {
      const yy = y + Math.sin(x * 0.05 + ti * 2.1) * 3 + (Math.random() - 0.5) * 2;
      if (x === 0) g.moveTo(x, yy); else g.lineTo(x, yy);
    }
    g.stroke();
    y += h;
  }
  g.globalAlpha = 0.5; // ひび (くぼんだ 暗い 線)
  g.strokeStyle = '#3f3f3f';
  for (let i = 0; i < 10; i++) {
    g.lineWidth = 0.8 + Math.random() * 1.2;
    let x = Math.random() * S, cy = Math.random() * S;
    g.beginPath();
    g.moveTo(x, cy);
    const steps = 5 + ((Math.random() * 6) | 0);
    for (let s = 0; s < steps; s++) {
      x += (Math.random() - 0.5) * 30;
      cy += 6 + Math.random() * 18;
      g.lineTo(x, cy);
    }
    g.stroke();
  }
  g.globalAlpha = 1;
  for (let i = 0; i < 900; i++) { // 細かい粒子 (うすい 粒々)
    g.fillStyle = Math.random() < 0.5 ? 'rgba(60,60,60,0.30)' : 'rgba(170,170,170,0.30)';
    g.fillRect(Math.random() * S, Math.random() * S, 1.4, 1.4);
  }
}, 256, 1, 1);

// 石の道 (敷石): 暗い目地 + 明暗の石 + 摩耗の粒子
const pathTex = makePatternTexture((g, S) => {
  g.fillStyle = '#5C5048'; // 目地 (暗い)
  g.fillRect(0, 0, S, S);
  const tones = ['#6B5D52', '#7C6D60', '#645850', '#75665A'];
  const rows = 4;
  for (let ry = 0; ry < rows; ry++) { // 敷石 (行ごとにずれた石)
    const y0 = (ry / rows) * S + 1.5;
    const hh = S / rows - 3;
    let x = Math.random() * 20;
    while (x < S) {
      const w = 22 + Math.random() * 30;
      g.fillStyle = tones[(Math.random() * tones.length) | 0];
      g.fillRect(x + 1.5, y0, Math.min(w, S - x) - 3, hh);
      x += w;
    }
  }
  for (let i = 0; i < 500; i++) { // 摩耗と粒子
    g.globalAlpha = 0.25 + Math.random() * 0.30;
    g.fillStyle = Math.random() < 0.5 ? '#8D7A66' : '#514640';
    g.fillRect(Math.random() * S, Math.random() * S, 1.2, 1.2);
  }
  g.globalAlpha = 1;
}, 128, 1, 2);
// 石の道の 起伏: 目地は くぼむ・石ごとに 高低が 違う (第80回)
const pathBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#3c3c3c'; // 目地 (くぼんだ 暗い)
  g.fillRect(0, 0, S, S);
  const rows = 4;
  for (let ry = 0; ry < rows; ry++) { // 敷石 (行ごとにずれた石)
    const y0 = (ry / rows) * S + 1.5;
    const hh = S / rows - 3;
    let x = Math.random() * 20;
    while (x < S) {
      const w = 22 + Math.random() * 30;
      const v = 110 + ((Math.random() * 60) | 0); // 石ごとの 高さの ばらつき
      g.fillStyle = 'rgb(' + v + ',' + v + ',' + v + ')';
      g.fillRect(x + 1.5, y0, Math.min(w, S - x) - 3, hh);
      x += w;
    }
  }
  for (let i = 0; i < 500; i++) { // 摩耗と粒子 (うすい 粒々)
    g.globalAlpha = 0.2 + Math.random() * 0.25;
    g.fillStyle = Math.random() < 0.5 ? '#a0a0a0' : '#505050';
    g.fillRect(Math.random() * S, Math.random() * S, 1.2, 1.2);
  }
  g.globalAlpha = 1;
}, 128, 1, 2);

// 木の板 (橋の板と塔の支え棒): 縦の木目 + 節 + 板のふちの暗い縁
const woodTex = makePatternTexture((g, S) => {
  g.fillStyle = '#9A7F58';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { // 木目 (板の長さに沿う縦の線)
    g.globalAlpha = 0.10 + Math.random() * 0.16;
    g.strokeStyle = Math.random() < 0.5 ? '#7A6244' : '#B29468';
    g.lineWidth = 0.7 + Math.random() * 1.4;
    const x = Math.random() * S;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= S; y += 16) g.lineTo(x + Math.sin(y * 0.09 + i) * 1.8, y);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) { // 節 (同心の楕円)
    const x = 20 + Math.random() * (S - 40), y = 20 + Math.random() * (S - 40);
    for (let r = 6; r >= 1.5; r -= 1.6) {
      g.globalAlpha = 0.5;
      g.strokeStyle = r % 3 < 1.5 ? '#6B543A' : '#8A6F4C';
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(x, y, r, r * 1.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  for (let i = 0; i < 24; i++) { // 風化のうすい斑
    g.globalAlpha = 0.06 + Math.random() * 0.08;
    g.fillStyle = '#C4AC82';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 4 + Math.random() * 12, 2 + Math.random() * 5,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  const edge = g.createLinearGradient(0, 0, S, 0); // 板のふち (u の両端を暗く)
  edge.addColorStop(0, 'rgba(70,54,36,0.55)');
  edge.addColorStop(0.08, 'rgba(70,54,36,0)');
  edge.addColorStop(0.92, 'rgba(70,54,36,0)');
  edge.addColorStop(1, 'rgba(70,54,36,0.55)');
  g.fillStyle = edge;
  g.fillRect(0, 0, S, S);
}, 128, 1, 1);
// 木の板の 起伏: 木目は 細かい 溝・節は くぼみ・板のふちは 溝 (第80回)
const woodBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 90; i++) { // 木目 (板の長さに沿う 縦の 溝)
    g.globalAlpha = 0.12 + Math.random() * 0.15;
    g.strokeStyle = Math.random() < 0.5 ? '#5e5e5e' : '#9e9e9e';
    g.lineWidth = 0.7 + Math.random() * 1.4;
    const x = Math.random() * S;
    g.beginPath();
    g.moveTo(x, 0);
    for (let y = 0; y <= S; y += 16) g.lineTo(x + Math.sin(y * 0.09 + i) * 1.8, y);
    g.stroke();
  }
  for (let k = 0; k < 2; k++) { // 節 (くぼんだ 同心の 楕円)
    const x = 20 + Math.random() * (S - 40), y = 20 + Math.random() * (S - 40);
    for (let r = 6; r >= 1.5; r -= 1.6) {
      g.globalAlpha = 0.5;
      g.strokeStyle = r % 3 < 1.5 ? '#4f4f4f' : '#6f6f6f';
      g.lineWidth = 1;
      g.beginPath();
      g.ellipse(x, y, r, r * 1.5, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
  const edge = g.createLinearGradient(0, 0, S, 0); // 板のふち (くぼんだ 溝)
  edge.addColorStop(0, 'rgba(40,40,40,0.8)');
  edge.addColorStop(0.08, 'rgba(40,40,40,0)');
  edge.addColorStop(0.92, 'rgba(40,40,40,0)');
  edge.addColorStop(1, 'rgba(40,40,40,0.8)');
  g.fillStyle = edge;
  g.fillRect(0, 0, S, S);
}, 128, 1, 1);

// 真鍮 (塔の金属・灯台の帯): 金属の地色はそのままに、よこ研ぎのすじと古い斑だけ
const brassTex = makePatternTexture((g, S) => {
  g.fillStyle = '#FFFFFF';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { // よこ研ぎのすじ
    g.globalAlpha = 0.05 + Math.random() * 0.10;
    g.strokeStyle = Math.random() < 0.5 ? '#FFFFFF' : '#B8A88C';
    g.lineWidth = 0.6 + Math.random();
    const y = Math.random() * S, x0 = Math.random() * S;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x0 + 20 + Math.random() * 90, y + (Math.random() - 0.5) * 1.5);
    g.stroke();
  }
  for (let i = 0; i < 30; i++) { // 古い斑 (暗い金属の変奏)
    g.globalAlpha = 0.05 + Math.random() * 0.08;
    g.fillStyle = '#8F7C60';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 2 + Math.random() * 6, 1 + Math.random() * 3,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}, 128, 1, 1);
// 真鍮の 起伏: よこ研ぎの すじは 細かい 溝・古い斑は うすく くぼむ (第80回)
const brassBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 260; i++) { // よこ研ぎのすじ (うすい 溝)
    g.globalAlpha = 0.06 + Math.random() * 0.10;
    g.strokeStyle = Math.random() < 0.5 ? '#a8a8a8' : '#585858';
    g.lineWidth = 0.6 + Math.random();
    const y = Math.random() * S, x0 = Math.random() * S;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x0 + 20 + Math.random() * 90, y + (Math.random() - 0.5) * 1.5);
    g.stroke();
  }
  for (let i = 0; i < 30; i++) { // 古い斑 (うすく くぼむ)
    g.globalAlpha = 0.10 + Math.random() * 0.10;
    g.fillStyle = '#5a5a5a';
    g.beginPath();
    g.ellipse(Math.random() * S, Math.random() * S, 2 + Math.random() * 6, 1 + Math.random() * 3,
      Math.random() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
}, 128, 1, 1);

// 第80回 (I31 2周目): bumpScale は 材質ごとに 合わせる (岩の層と 敷石の目地が 強く・
// 真鍮の 研ぎは うすく)。roughness/metalness は 従来どおり (材质ごとに 違う 決まりは 不変)。
// 第133回: vertexColors — 上面の ふちの 陰影と 房の 縦の 傾きを 頂点色で 持つ
const matGrass = new THREE.MeshStandardMaterial({ map: grassTex, bumpMap: grassBump, bumpScale: 0.25, roughness: 0.95, metalness: 0, flatShading: true, vertexColors: true });
const matRock = new THREE.MeshStandardMaterial({ map: rockTex, bumpMap: rockBump, bumpScale: 0.5, roughness: 0.9, metalness: 0.05, flatShading: true });
const matPath = new THREE.MeshStandardMaterial({ map: pathTex, bumpMap: pathBump, bumpScale: 0.45, roughness: 0.95, metalness: 0 });
const matWood = new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.3, roughness: 0.8, metalness: 0 });
const matBrass = new THREE.MeshStandardMaterial({ color: C.brass, map: brassTex, bumpMap: brassBump, bumpScale: 0.12, roughness: 0.35, metalness: 0.85 });
const matBrassDark = new THREE.MeshStandardMaterial({ color: C.brassDark, map: brassTex, bumpMap: brassBump, bumpScale: 0.12, roughness: 0.45, metalness: 0.8 });
const matGlowPeach = new THREE.MeshStandardMaterial({ color: 0xFFD9B0, emissive: 0xF6C9A0, emissiveIntensity: 2.2, roughness: 0.4 });
const matLampGlow = matGlowPeach.clone(); // 道の灯 (門とは別にゆっくり明滅)
const matDirt = new THREE.MeshStandardMaterial({ map: dirtTex, bumpMap: dirtBump, bumpScale: 0.2, roughness: 1, metalness: 0, flatShading: true });
const matCloudPuff = new THREE.MeshStandardMaterial({ color: 0xFFE9D6, roughness: 1, metalness: 0, emissive: 0xF6C9A0, emissiveIntensity: 0.12 });

// 帆布 (塔の幕・旂・天蓋用。ART: 島の素材 = 石・木・真鍮・水晶・帆布)
// 織り目 (横糸と縦糸の交差) と縫い目の点
const canvasTex = makePatternTexture((g, S) => {
  g.fillStyle = '#F2DCC0';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8) { // 横糸
    g.globalAlpha = 0.5;
    g.fillStyle = '#E2B98E';
    g.fillRect(0, y, S, 3);
  }
  for (let x = 0; x < S; x += 8) { // 縦糸 (交差で織りの感じ)
    g.globalAlpha = 0.35;
    g.fillStyle = '#EBCBA4';
    g.fillRect(x, 0, 3, S);
  }
  g.globalAlpha = 0.25; // 糸のあいだの暗いすじ
  g.fillStyle = '#C89B72';
  for (let y = 4; y < S; y += 8) g.fillRect(0, y, S, 1);
  for (let x = 4; x < S; x += 8) g.fillRect(x, 0, 1, S);
  g.globalAlpha = 0.8;
  g.fillStyle = '#D9A87C';
  for (let i = 0; i < 60; i++) { // 縫いの点
    g.fillRect(((Math.random() * 16) | 0) * 8 + 2, ((Math.random() * 16) | 0) * 8 + 2, 2, 2);
  }
  g.globalAlpha = 1;
}, 128, 1, 1);
// 帆布の 起伏: 横糸は 隆起・縦糸の あいだは くぼみ・糸のあいだの すじは 溝 (第80回)
const canvasBump = makeBumpTexture((g, S) => {
  g.fillStyle = '#808080';
  g.fillRect(0, 0, S, S);
  for (let y = 0; y < S; y += 8) { // 横糸 (隆起)
    g.globalAlpha = 0.5;
    g.fillStyle = '#a0a0a0';
    g.fillRect(0, y, S, 3);
  }
  for (let x = 0; x < S; x += 8) { // 縦糸 (交差の 下を 通る 影)
    g.globalAlpha = 0.35;
    g.fillStyle = '#606060';
    g.fillRect(x, 0, 3, S);
  }
  g.globalAlpha = 0.4; // 糸のあいだの 暗いすじ (溝)
  g.fillStyle = '#4a4a4a';
  for (let y = 4; y < S; y += 8) g.fillRect(0, y, S, 1);
  for (let x = 4; x < S; x += 8) g.fillRect(x, 0, 1, S);
  g.globalAlpha = 1;
}, 128, 1, 1);
const matCanvas = new THREE.MeshStandardMaterial({ map: canvasTex, bumpMap: canvasBump, bumpScale: 0.3, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
// 霜の結晶の小さな留め金 (雷の塔の段 2 の部品。ブルームの閾値 1.0 を超えない)
const matIceStud = new THREE.MeshStandardMaterial({ color: 0xDCEBF7, emissive: 0x9FC4E4, emissiveIntensity: 0.9, roughness: 0.3, metalness: 0.1, flatShading: true });

// 道のふちの石 (第41回): 敷石より 明るい  trimming。道の輪郭を 草から 読みやすくする。
// (map を 明るい色で 掛けるのではなく 乗算が 2 を超える色で 敷石より 明るくする)
const matPathEdge = matPath.clone();
matPathEdge.color.setRGB(2.25, 2.05, 1.7); // 第88回: ふちの trimmingを 少し 明るく (道の 輪郭を 遠くからも)

// 光のたまり (第41回): 地面に ぬける 暖かい 光の 面 (灯・置き場・門・灯台の足もと)。
// 加算合成ではなく 半透明の 通常合成 (霧に 溶けて 遠景で 浮かない)。depthWrite は Off。
function makePoolTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,216,164,0.62)');
  grad.addColorStop(0.45, 'rgba(255,196,140,0.30)');
  grad.addColorStop(1.0, 'rgba(255,186,128,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const matPool = new THREE.MeshBasicMaterial({
  map: makePoolTexture(), transparent: true, opacity: 0.62, // 第88回: 光の たまりを 少し 濃く
  depthWrite: false, side: THREE.DoubleSide,
});
const poolGeo = new THREE.CircleGeometry(1, 22);

// はく (第101回・見た目 I07・3周目): 灯・塔の先の光を 遊ぶ カメラの 距離でも
// 点の 光として 読ませる 加算合成の はく。縦の 十字の面 2 枚 (水平から どの 向きから
// 見ても 面が 1 枚は 正面を 向く)。模様は 白い 放射 (色は 材質の colorで 変える)。
// 加算なので 明るい 雲の海の上では 目立たず、島や 道の 上でだけ 光が 立つ。
// 核の 輝度は 閾値 1.0 を 超えて 自分の ものとして ブルームに 載る。
function makeHaloTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.6, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const matHalo = new THREE.MeshBasicMaterial({
  map: makeHaloTexture(), transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false, // 霧に 溶かすと 遠景で 霞むので 点の 光のまま
});
matHalo.color.setRGB(1.8, 1.45, 1.05); // 桃橙の はく (輝度 ~1.50 で 閾値を 超える)
// 塔の 種ごとの はく (霜は 通常 閾値の下 — 撃つ 時だけ 光る 決まりを はくでも 守る)
const matHaloTint = [matHalo];
{
  const tints = [
    null,
    [1.75, 1.35, 1.0],  // 種 1 ツバメ: 桃橙
    [1.9, 1.05, 0.55],  // 種 2 爆ぜる: 濃い橙
    [0.72, 0.92, 1.35], // 種 3 霜: うす青 (輝度 ~0.91 で 光らない)
    [1.25, 1.55, 1.95], // 種 4 雷: 電光の 青白
  ];
  for (let t = 1; t <= 4; t++) {
    const m = matHalo.clone();
    m.color.setRGB(tints[t][0], tints[t][1], tints[t][2]);
    matHaloTint[t] = m;
  }
}
// 縦の 十字の面 (2 枚の Plane を 直角に 交差)。サイズごとに cache (pushPartは コピーして 使う)
const _haloCrossCache = new Map();
function haloCrossGeo(s) {
  let g = _haloCrossCache.get(s);
  if (!g) {
    const a = new THREE.PlaneGeometry(s, s);
    const b = new THREE.PlaneGeometry(s, s);
    b.rotateY(Math.PI / 2);
    g = mergeGeometries([a, b]);
    _haloCrossCache.set(s, g);
  }
  return g;
}
const TOWER_HALO_SIZE = [0, 0.7, 0.8, 0.7, 0.75]; // 塔の 頭の先の はく の 大きさ (種ごと)

// 光る輪の 光の 帯の 模様 (第106回・I12): 段ごとの「光が 育つ」を 遊ぶ 距離 (dist 55)
// で 読めるように — thin な torus (tube 0.028) は 1 px 未満の 線で 消えていた
// (第100回・第105回の「細い 線は 遊ぶ 距離で 見えない」と 同じ 言葉)。
// 輪は 平らな 輪帯 (RingGeometry) に して、模様の 放射の 位置を 輪帯の
// inner/outer の 比 (0.66〜1.0) に 合わせる — 中心は 0 へ・帯の 峰は 0.82・
// 外ふちも 0 へ (第103回の 滝の 横 alpha マスクと 同じ 言葉: ふちを 溶かす)。
// RingGeometry の UV は 平面写像 (vertex / outerRadius) なので canvas の
// 放射グラデーションが そのまま 輪帯に 載る。
function makeGlowBandTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.62, 'rgba(255,255,255,0)');
  grad.addColorStop(0.74, 'rgba(255,255,255,0.5)');
  grad.addColorStop(0.82, 'rgba(255,255,255,1)');
  grad.addColorStop(0.9, 'rgba(255,255,255,0.5)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const glowBandTex = makeGlowBandTexture();
const GLOW_BAND_INNER = 0.66; // 輪帯の inner/outer の 比 (模様と 同じ 言葉で 固定)

// ---------- 形の道具 (ゆがめとマージ) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// 角度の滑らかな半径倍率 (同じ角度なら同じ値 → 継ぎ目に割れが入らない)
function radialNoise(rng, amp) {
  const p1 = rng() * Math.PI * 2, p2 = rng() * Math.PI * 2, p3 = rng() * Math.PI * 2;
  return (th) => 1
    + amp * 0.5 * Math.sin(2 * th + p1)
    + amp * 0.32 * Math.sin(3 * th + p2)
    + amp * 0.18 * Math.sin(5 * th + p3);
}
function jitterRadial(geo, f, yFn) {
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const th = Math.atan2(z, x);
    let nx = x, nz = z;
    if (r > 1e-6) {
      const m = f(th);
      nx = x * m; nz = z * m;
    }
    const ny = y + (yFn ? yFn(y, th, r) : 0);
    pos.setXYZ(i, nx, ny, nz);
  }
  pos.needsUpdate = true;
}
// 静的な形は材質ごとにまとめて描く (draw call を抑える)
const mergedParts = { grass: [], dirt: [], rock: [], wood: [], stone: [], brass: [], glow: [], edge: [], cloth: [], pool: [], halo: [] };
function pushPart(kind, geo, mat4, parts) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (mat4) g.applyMatrix4(mat4);
  (parts || mergedParts)[kind].push(g);
}
const _pm = new THREE.Matrix4();
const _pq = new THREE.Quaternion();
const _pe = new THREE.Euler();
function partMatrix(x, y, z, rx, ry, rz, sx, sy, sz) {
  _pe.set(rx || 0, ry || 0, rz || 0);
  _pq.setFromEuler(_pe);
  _pm.compose(
    new THREE.Vector3(x, y, z), _pq,
    new THREE.Vector3(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz)
  );
  return _pm.clone();
}
// 第133回 (I39・3周目): 草の 上面の 陰影 — 頂点色。点は 上面を 中心から ふちへ
// 向かって 暗く する (ふちの 陰影)。島が 明るい 雲の海から 浮いて 見えるように
// 上面の 平らさを 壊す 最初の 一段。matGrass が vertexColors を 持つので
// 草の パーツは すべて color 属性を 要る (mergeGeometries は 属性の 揃いを 見る)。
function shadeGrassRadial(geo, r) {
  const pos = geo.attributes.position;
  const n = pos.count;
  const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const d = Math.hypot(pos.getX(i), pos.getZ(i)) / r;
    const t = Math.min(1, Math.max(0, (d - 0.45) / 0.55));
    const s = 1 - 0.26 * t * t * (3 - 2 * t); // smoothstep: 中心 1 → ふち 0.74
    col[i * 3] = s; col[i * 3 + 1] = s; col[i * 3 + 2] = s * 0.985;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
// 草の房と 盛土: 縦の 傾き (根が 暗い・先が 明るい)。上面の 陰影と 同じ 言葉の
// 小さい版 (草の 一房が 光を 受ける 感じ)。
function shadeGrassVert(geo) {
  geo.computeBoundingBox();
  const bb = geo.boundingBox;
  const pos = geo.attributes.position;
  const n = pos.count;
  const col = new Float32Array(n * 3);
  const h = Math.max(1e-6, bb.max.y - bb.min.y);
  for (let i = 0; i < n; i++) {
    const t = (pos.getY(i) - bb.min.y) / h;
    const s = 0.82 + 0.24 * t;
    col[i * 3] = s; col[i * 3 + 1] = s; col[i * 3 + 2] = s;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
function buildMerged(partSets, group) {
  const defs = [
    ['grass', matGrass, true, true],
    ['dirt', matDirt, true, true],
    ['rock', matRock, true, true],
    ['wood', matWood, true, true],
    ['stone', matPath, true, true],
    ['brass', matBrassDark, true, false],
    ['glow', matLampGlow, false, false],
    ['edge', matPathEdge, true, true],
    ['cloth', matCanvas, true, false],
    ['pool', matPool, false, false],
    ['halo', matHalo, false, false],
  ];
  for (const [kind, mat, cast, recv] of defs) {
    const parts = partSets[kind];
    if (!parts || !parts.length) continue;
    const geo = mergeGeometries(parts);
    if (!geo) continue;
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = recv;
    group.add(m);
  }
}

// ---------- 島 (上面: 草と土と石の道 / 底: 細って消える重ね岩) ----------
function makeIsland(x, y, z, r, seed, parts) {
  const rng = mulberry32(seed);
  // 草の上面 (ふちが丸い多角形・ゆるくうねる)
  // 第98回: ふちのいびつさを強く (amp 0.16 → 0.23・10 → 12 分割)。
  // 上面に ゆるい 起伏を 足す — 下へ だけ 振って 道の 床 (0.62) を 突き出さない
  const fTop = radialNoise(rng, 0.23);
  const top = new THREE.CylinderGeometry(r, r * 0.95, 1.0, 12, 1);
  jitterRadial(top, fTop, (yy, th, rr) =>
    yy > 0.2 ? (0.07 * Math.sin(th * 3 + seed) + 0.035 * Math.sin(th * 5 + seed * 2)
      - 0.08 * (0.5 + 0.5 * Math.sin(th * 2 + seed * 1.7))) * (rr / r) : 0);
  pushPart('grass', shadeGrassRadial(top, r), partMatrix(x, y, z), parts);
  // 上面の土の斑 (第52回: 草のほかに土を出す。ゆがめた低い dome で草に埋まる)
  // 第144回 (I04・4周目): 斑 2 → 3 — 上面が 緑一色に 読めていた のを 崩す
  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (0.25 + rng() * 0.45);
    const pr = r * (0.18 + rng() * 0.14);
    const pg = new THREE.SphereGeometry(pr, 9, 6);
    pg.scale(1, 0.08, 1); // 低い土の斑。上面は 0.614 まで (道の床 0.62 を突き出さない)
    jitterRadial(pg, radialNoise(rng, 0.22));
    pushPart('dirt', pg, partMatrix(
      x + Math.cos(a) * rr, y + 0.46, z + Math.sin(a) * rr,
      0, rng() * Math.PI, 0), parts);
  }
  // 土の帯 (草と岩のあいだ。第52回: ふちから外へ広げて草の縁が土の崖を被さる形に)
  // 第98回: 崖の 下端を 角度ごとに 侵食させて 土の崖を 均一な 輪に しない
  const dirt = new THREE.CylinderGeometry(r * 0.99, r * 0.80, 1.1, 12, 1);
  jitterRadial(dirt, radialNoise(rng, 0.18), (yy, th) =>
    yy < 0 ? -(0.10 + r * 0.02) * (0.5 + 0.5 * Math.sin(th * 3 + seed * 2)) : 0);
  pushPart('dirt', dirt, partMatrix(x, y - 0.75, z), parts);
  // 岩の底 (ゆがめた層を重ねて下へ細る・雲の海へ消える)
  // 第52回: 層 5 → 6・ゆがめを強く・層ごとに横へずらして「積みすぎ」の傾きを出す
  // 第98回: 層 6 → 8・もっと 深く 細く・層ごとに 傾けて 積みすぎを 強める
  const layers = [
    [0.86, 0.70, 0.50], [0.70, 0.54, 0.46], [0.54, 0.42, 0.42], [0.42, 0.30, 0.40],
    [0.30, 0.20, 0.36], [0.20, 0.12, 0.32], [0.12, 0.06, 0.28], [0.06, 0.015, 0.24],
  ];
  let cy = y - 1.15;
  let ox = 0, oz = 0;
  for (let li = 0; li < layers.length; li++) {
    const [rt, rb, hh] = layers[li];
    const h = r * hh;
    const g = new THREE.CylinderGeometry(r * rt, r * rb, h, 8, 1);
    jitterRadial(g, radialNoise(rng, 0.42), (yy, th, rr) =>
      yy > 0 ? 0.16 * r * Math.sin(th * 4 + seed + li) * (rr / r) : 0);
    ox += (rng() - 0.5) * r * 0.14;
    oz += (rng() - 0.5) * r * 0.14;
    pushPart('rock', g, partMatrix(
      x + ox, cy - h / 2, z + oz,
      (rng() - 0.5) * 0.10, rng() * Math.PI, (rng() - 0.5) * 0.10), parts);
    cy -= h * 0.86;
  }
  // 第98回: 底から 垂れる 鍾乳のような 尖り (下向きの 錐 3 本)
  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (0.22 + rng() * 0.3);
    const depth = y - 1.6 - r * (0.9 + rng() * 0.7);
    const h = r * (0.45 + rng() * 0.3);
    const sp = new THREE.ConeGeometry(r * 0.09, h, 6);
    sp.rotateX(Math.PI); // 先を 下へ
    pushPart('rock', sp, partMatrix(
      x + Math.cos(a) * rr, depth, z + Math.sin(a) * rr,
      (rng() - 0.5) * 0.2, rng() * 3, (rng() - 0.5) * 0.2), parts);
  }
  // 底の側面にぶら下がる岩塊 (第52回: 3 → 5・第98回: 5 → 6・伸び方を変えて一個ずつ変える)
  for (let i = 0; i < 6; i++) {
    const a = rng() * Math.PI * 2;
    const s = r * (0.14 + rng() * 0.14);
    const rr = r * (0.45 + rng() * 0.28);
    const b = new THREE.DodecahedronGeometry(s, 0);
    b.scale(1 + rng() * 0.8, 0.7 + rng() * 0.6, 1 + rng() * 0.8);
    pushPart('rock', b, partMatrix(
      x + Math.cos(a) * rr, y - 1.2 - rng() * r * 1.2, z + Math.sin(a) * rr,
      rng() * 3, rng() * 3, rng() * 3), parts);
  }
  // はばみ (第52回: 底の middle から斜めに突き出す細長い岩・第98回: 2 → 3)
  for (let i = 0; i < 3; i++) {
    const a = rng() * Math.PI * 2;
    const s = r * 0.16;
    const b = new THREE.DodecahedronGeometry(s, 0);
    b.scale(2.2 + rng(), 0.55, 0.55 + rng() * 0.4);
    const depth = y - 1.6 - rng() * r * 0.9;
    const rr = r * 0.55;
    pushPart('rock', b, partMatrix(
      x + Math.cos(a) * rr, depth, z + Math.sin(a) * rr,
      0, -a, -(0.25 + rng() * 0.35)), parts);
  }
  // 浮く破片岩 (第52回: 底から剥がれた小さな岩が下に浮く・第98回: 3 → 4)
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const s = r * (0.10 + rng() * 0.10);
    const depth = y - r * (2.35 + rng() * 0.45);
    const rr = r * (0.3 + rng() * 0.5);
    const b = new THREE.DodecahedronGeometry(s, 0);
    pushPart('rock', b, partMatrix(
      x + Math.cos(a) * rr, depth, z + Math.sin(a) * rr,
      rng() * 3, rng() * 3, rng() * 3), parts);
  }
  // 上面的な石ころ
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (0.35 + Math.random() * 0.5);
    const s = 0.25 + Math.random() * 0.5;
    const st = new THREE.DodecahedronGeometry(s, 0);
    pushPart('rock', st, partMatrix(
      x + Math.cos(a) * rr, y + 0.5 + s * 0.4, z + Math.sin(a) * rr,
      rng() * 3, rng() * 3, rng() * 3), parts);
  }
  // 第144回 (I04・4周目): 底に 「根」と 「歯」 — 重ね岩の 円錐は 横から 見ると
  // いまだに なめらかな 円錐だった。根柱 2 本 (細くなる 6 角柱・少し 傾けて
  // 雲の海へ 突き出す) + ふちの歯 4 本 (草の縁の 下の 下向きの 小さな錐) +
  // 岩の 棚 1 枚 (底の middle から 斜めに 突き出す 平らな 岩) で シルエットに
  // 縦の 構造と 割れた ふちを 足す。全部 rock 材质 (merge される・draw call +0)。
  for (let i = 0; i < 2; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (0.16 + rng() * 0.3);
    const h = r * (1.3 + rng() * 0.7);
    const g = new THREE.CylinderGeometry(r * 0.10, r * 0.026, h, 6, 1);
    jitterRadial(g, radialNoise(rng, 0.3));
    pushPart('rock', g, partMatrix(
      x + Math.cos(a) * rr, y - 1.3 - h / 2, z + Math.sin(a) * rr,
      (rng() - 0.5) * 0.24, rng() * 3, (rng() - 0.5) * 0.24), parts);
  }
  for (let i = 0; i < 4; i++) {
    const a = rng() * Math.PI * 2;
    const rr = r * (0.6 + rng() * 0.2);
    const h = r * (0.24 + rng() * 0.22);
    const g = new THREE.ConeGeometry(r * 0.06 + rng() * r * 0.05, h, 6);
    g.rotateX(Math.PI); // 先を 下へ
    pushPart('rock', g, partMatrix(
      x + Math.cos(a) * rr, y - 1.05 - h / 2, z + Math.sin(a) * rr,
      (rng() - 0.5) * 0.3, rng() * 3, (rng() - 0.5) * 0.3), parts);
  }
  {
    const a = rng() * Math.PI * 2;
    const s = r * 0.3;
    const g = new THREE.DodecahedronGeometry(s, 0);
    g.scale(1.5, 0.4, 1.0);
    pushPart('rock', g, partMatrix(
      x + Math.cos(a) * r * 0.6, y - 1.5 - r * 0.35, z + Math.sin(a) * r * 0.6,
      (rng() - 0.5) * 0.3, -a, (rng() - 0.5) * 0.3), parts);
  }
}

// ワールドのグループ: ステージ 1 の地図 = worldAGrp・ステージ 2 の地図 = worldCGrp・
// ステージ 3 の地図 = worldBGrp。
// ステージ切りかえで visible を切りかえる (回 26・回 71 でステージ 2 の地図を追加)。
// 門と灯台はこのあと位置を差し替えるので共通。
const worldAGrp = new THREE.Group();
scene.add(worldAGrp);
const worldCGrp = new THREE.Group(); // 回 71: ステージ 2 の地図 (道が 2 本に分かれる)
worldCGrp.visible = false;
scene.add(worldCGrp);
const worldBGrp = new THREE.Group();
worldBGrp.visible = false;
scene.add(worldBGrp);

const islands = [
  { x: -30, y: 0, z: 6, r: 5.5 },   // 雲の門の島
  { x: -10, y: 1, z: -4, r: 6 },
  { x: 8, y: 2, z: 4, r: 5.5 },
  { x: 26, y: 3, z: -2, r: 6.5 },   // 灯台の島
];
const ISLAND_SEEDS = [11, 22, 33, 44];
for (let i = 0; i < islands.length; i++) {
  const it = islands[i];
  makeIsland(it.x, it.y, it.z, it.r, ISLAND_SEEDS[i]);
}

// 遠景の島 (霧に溶ける・ステージ共通なので scene 直下)
// 第30回: 5 → 7 島にして、半数 (偶数番) に滝を落とす (下の遠景の滝の節で面を作る)
const partsFar = { grass: [], dirt: [], rock: [], wood: [], stone: [], brass: [], glow: [], edge: [], cloth: [], pool: [], halo: [] };
const farIslands = []; // { x, y, z, r, wf } — 滝の面と点検のテストが読む
for (let i = 0; i < 7; i++) {
  const a = (i / 7) * Math.PI * 2 + 0.7;
  const d = 120 + Math.random() * 80;
  const r = 6 + Math.random() * 10;
  const y = -6 + Math.random() * 18;
  const fx = Math.cos(a) * d, fz = Math.sin(a) * d;
  const t = new THREE.CylinderGeometry(r, r * 0.85, 1.4, 7);
  jitterRadial(t, radialNoise(mulberry32(i * 7 + 1), 0.15));
  pushPart('grass', shadeGrassRadial(t, r), partMatrix(fx, y, fz), partsFar);
  const b = new THREE.CylinderGeometry(r * 0.85, r * 0.1, r * 1.6, 7);
  jitterRadial(b, radialNoise(mulberry32(i * 7 + 2), 0.30));
  pushPart('rock', b, partMatrix(fx, y - 0.7 - r * 0.8, fz), partsFar);
  farIslands.push({ x: fx, y, z: fz, r, wf: i % 2 === 0 });
}

// 第78回 (2周目): 遠景の島に シルエット の 差を 足す — 岩の 尖塔 / 草の 盛土 / 立石 / 散石。
// 遠景の島は 平らな 円盤 だけだと 遊ぶ画面から 「平な 円」に 読めて いた。
// 縦の 部品を 足すと 遠景が 「島」に 読める。全部 partsFar に merge される
// (buildMerged・draw call 不変・三角形だけ 増える — 数個なので 軽 い)。
{
  const rng = mulberry32(31337);
  for (let i = 0; i < farIslands.length; i++) {
    const fi = farIslands[i];
    const kind = i % 3;
    if (kind === 0) {
      // 岩の 尖塔: 細くなる 6 角柱を 2 段 重ねる (少し 傾けて 「育った 岩」に)
      const h1 = fi.r * (1.1 + rng() * 0.7);
      const h2 = fi.r * (0.7 + rng() * 0.5);
      const ox = (rng() - 0.5) * fi.r * 0.5, oz = (rng() - 0.5) * fi.r * 0.5;
      const tilt = (rng() - 0.5) * 0.16;
      const c1 = new THREE.CylinderGeometry(fi.r * 0.16, fi.r * 0.3, h1, 6);
      jitterRadial(c1, radialNoise(mulberry32(i * 31 + 3), 0.22));
      pushPart('rock', c1, partMatrix(fi.x + ox, fi.y + 0.7 + h1 / 2, fi.z + oz, tilt * 0.6, rng() * 3, tilt), partsFar);
      const c2 = new THREE.CylinderGeometry(fi.r * 0.05, fi.r * 0.14, h2, 6);
      jitterRadial(c2, radialNoise(mulberry32(i * 31 + 4), 0.22));
      pushPart('rock', c2, partMatrix(
        fi.x + ox + tilt * h1 * 0.5, fi.y + 0.7 + h1 + h2 / 2 - 0.1, fi.z + oz + tilt * h1 * 0.3,
        tilt, rng() * 3, tilt * 0.7), partsFar);
    } else if (kind === 1) {
      // 草の 盛土 2 + 立石 1 (円盤の 上に 小さな 縦の 部品)
      for (let k = 0; k < 2; k++) {
        const g = new THREE.SphereGeometry(fi.r * (0.22 + rng() * 0.14), 7, 5);
        g.scale(1, 0.55, 1);
        pushPart('grass', shadeGrassVert(g), partMatrix(
          fi.x + (rng() - 0.5) * fi.r * 1.1, fi.y + 0.75, fi.z + (rng() - 0.5) * fi.r * 1.1), partsFar);
      }
      const st = new THREE.CylinderGeometry(fi.r * 0.07, fi.r * 0.1, fi.r * 0.5, 5);
      jitterRadial(st, radialNoise(mulberry32(i * 31 + 5), 0.2));
      pushPart('rock', st, partMatrix(
        fi.x + (rng() - 0.5) * fi.r, fi.y + 0.7 + fi.r * 0.25, fi.z + (rng() - 0.5) * fi.r,
        0, rng() * 3, (rng() - 0.5) * 0.2), partsFar);
    } else {
      // 散石 3 (尖塔より 小さい — 円盤の 平らさを 壊すだけ)
      for (let k = 0; k < 3; k++) {
        const g = new THREE.DodecahedronGeometry(fi.r * (0.1 + rng() * 0.1), 0);
        pushPart('rock', g, partMatrix(
          fi.x + (rng() - 0.5) * fi.r * 1.2, fi.y + 0.75, fi.z + (rng() - 0.5) * fi.r * 1.2,
          rng() * 3, rng() * 3, rng() * 3), partsFar);
      }
    }
  }
}

// 第123回 (I28・3周目): 遠くに別の浮かぶ島 — 滝つきの「ともなう島」。
// 他の遠景の島は 乱数の位置で 霧に 溶けるが、ひとつだけは titles の 初手の 構図
// (回り始める 方の 地平・方位 ~3.9 rad) に 固定で 置き・他より 大きい (r 12.5)。
// 遊ぶカメラは 下を 向くので 地平は 写らない — 遠景の 島は タイトルの 回りや
// 勝ちの 回り・自由に 動かした カメラで 読む (雲の柱は 遊ぶ画面の 上游びに 残す)。
// シルエットも 自作: 二段の 尖塔 + 草の 盛土 + 立石 + 島の下の 浮く破片。
// 体は partsFar に、滝の面は farWfMesh に merge される (draw call +0)。
{
  const r = 12.5, y = 4;
  const d = 150;
  let a = 3.95;
  // 乱数の 遠景の島と 重ならないように (近ければ 角度を ずらして 見直す)
  for (let tries = 0; tries < 8; tries++) {
    const cx = Math.cos(a) * d, cz = Math.sin(a) * d;
    let ok = true;
    for (const fi of farIslands) {
      if (Math.hypot(cx - fi.x, cz - fi.z) < fi.r + r + 8) { ok = false; break; }
    }
    if (ok) break;
    a += 0.26;
  }
  const fx = Math.cos(a) * d, fz = Math.sin(a) * d;
  const rng = mulberry32(424242);
  const t = new THREE.CylinderGeometry(r, r * 0.85, 1.5, 8);
  jitterRadial(t, radialNoise(mulberry32(9101), 0.14));
  pushPart('grass', shadeGrassRadial(t, r), partMatrix(fx, y, fz), partsFar);
  const b = new THREE.CylinderGeometry(r * 0.85, r * 0.08, r * 1.7, 8);
  jitterRadial(b, radialNoise(mulberry32(9102), 0.28));
  pushPart('rock', b, partMatrix(fx, y - 0.75 - r * 0.85, fz), partsFar);
  // 二段の 尖塔 (他の 遠景の島より 背が高い — ともなう島の 「背」)
  const h1 = r * 1.2, h2 = r * 0.8;
  const ox = (rng() - 0.5) * r * 0.4, oz = (rng() - 0.5) * r * 0.4;
  const tilt = 0.1;
  const c1 = new THREE.CylinderGeometry(r * 0.15, r * 0.28, h1, 6);
  jitterRadial(c1, radialNoise(mulberry32(9103), 0.2));
  pushPart('rock', c1, partMatrix(fx + ox, y + 0.75 + h1 / 2, fz + oz, tilt * 0.6, rng() * 3, tilt), partsFar);
  const c2 = new THREE.CylinderGeometry(r * 0.04, r * 0.12, h2, 6);
  jitterRadial(c2, radialNoise(mulberry32(9104), 0.2));
  pushPart('rock', c2, partMatrix(
    fx + ox + tilt * h1 * 0.5, y + 0.75 + h1 + h2 / 2 - 0.1, fz + oz + tilt * h1 * 0.3,
    tilt, rng() * 3, tilt * 0.7), partsFar);
  // 草の 盛土 2 + 立石 1
  for (let k = 0; k < 2; k++) {
    const g = new THREE.SphereGeometry(r * (0.2 + rng() * 0.12), 7, 5);
    g.scale(1, 0.55, 1);
    pushPart('grass', shadeGrassVert(g), partMatrix(
      fx + (rng() - 0.5) * r * 1.1, y + 0.8, fz + (rng() - 0.5) * r * 1.1), partsFar);
  }
  const st = new THREE.CylinderGeometry(r * 0.06, r * 0.09, r * 0.55, 5);
  jitterRadial(st, radialNoise(mulberry32(9105), 0.18));
  pushPart('rock', st, partMatrix(
    fx + (rng() - 0.5) * r, y + 0.75 + r * 0.27, fz + (rng() - 0.5) * r,
    0, rng() * 3, (rng() - 0.5) * 0.2), partsFar);
  // 島の下の 浮く破片 2 (主の島の 浮く破片と 同じ言葉)
  for (let k = 0; k < 2; k++) {
    const g = new THREE.DodecahedronGeometry(r * (0.1 + rng() * 0.08), 0);
    pushPart('rock', g, partMatrix(
      fx + (rng() - 0.3) * r * 1.2, y - r * (0.9 + k * 0.45), fz + (rng() - 0.5) * r * 1.2,
      rng() * 3, rng() * 3, rng() * 3), partsFar);
  }
  farIslands.push({ x: fx, y, z: fz, r, wf: true, companion: true });
}

// 雲の粒 (島の下と門のまわり)
const puffs = [];
function addPuffCluster(x, y, z, s, group) {
  const grp = new THREE.Group();
  const n = 4 + Math.floor(Math.random() * 3);
  const parts = [];
  for (let i = 0; i < n; i++) {
    const g = new THREE.SphereGeometry(0.8 + Math.random() * 1.2, 10, 8);
    g.translate((Math.random() - 0.5) * 4 * s, (Math.random() - 0.5) * 1.2 * s, (Math.random() - 0.5) * 3 * s);
    parts.push(g);
  }
  grp.add(new THREE.Mesh(mergeGeometries(parts), matCloudPuff));
  grp.position.set(x, y, z);
  (group || scene).add(grp);
  puffs.push({ grp, baseY: y, ph: Math.random() * Math.PI * 2 });
}
addPuffCluster(-30, -3, 6, 1.4, worldAGrp);
addPuffCluster(-10, -2, -4, 1.6, worldAGrp);
addPuffCluster(8, -1, 4, 1.4, worldAGrp);
addPuffCluster(26, 0, -2, 1.7, worldAGrp);
addPuffCluster(-20, -8, 20, 2.2, worldAGrp);
addPuffCluster(15, -9, -18, 2.4, worldAGrp);

// ---------- 滝 (島のふちから雲の海へ落ちる水・下で霧になる) ----------
// 流れは「流れる模様」: 縦のすじの模様を上下にスクロールする。
// 下のおわりは霧の sprite が隠す (模様はしずくが途切れて見えないよう上下でつなぐ)。
// 第92回: 滝の霧は 冷たい 白 (水 の 霧)。以前は 太陽のはくと 同じ 暖色の にじみ
// だったが、雲の海 (クリーム色) と 同色で 足もとの 霧が 見えない ため 差し替えた。
const mistCoolTex = (() => {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0.0, 'rgba(240,248,252,0.85)');
  grad.addColorStop(0.35, 'rgba(224,238,246,0.42)');
  grad.addColorStop(0.7, 'rgba(206,226,240,0.14)');
  grad.addColorStop(1.0, 'rgba(206,226,240,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
})();
// 第124回 (I30 重さ): 滝の霧は マップごとに 1 つの Points で描く。
// 以前は 滝ごと 12 粒の sprite (マップ A で 48 draw call) だったが、
// 粒ごとの 大きさ (aSize) と 透過 (aAlpha) を attribute に して 1 draw に まとめる。
// 動き・透明度の 曲線は sprite 版と そのまま 同じ。点の サイズは sprite の
// 世界サイズに 合わせる: gl_PointSize = aSize * uScale / 距離,
// uScale =描画バッファ高さ / 2 / tan(fov/2) (updateWorld で 毎フレーム 更新)。
// 色の 道も 組み込み材料と 同じ言葉: sRGB 模様 (GPU デコード) → 
// tonemapping → colorspace → fog (fog は 出力色空間で mix — sprite と 同じ順序)。
const mistMat = new THREE.ShaderMaterial({
  uniforms: THREE.UniformsUtils.merge([
    THREE.UniformsLib.fog,
    {
      uTex: { value: null },
      uColor: { value: new THREE.Color(0xE8F2F8) },
      uScale: { value: 600 },
    },
  ]),
  vertexShader: `
    attribute float aSize;
    attribute float aAlpha;
    uniform float uScale;
    varying float vAlpha;
    #include <fog_pars_vertex>
    void main() {
      vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = min(aSize * uScale / max(0.1, -mvPosition.z), 512.0);
      vAlpha = aAlpha;
      #include <fog_vertex>
    }`,
  fragmentShader: `
    uniform sampler2D uTex;
    uniform vec3 uColor;
    varying float vAlpha;
    #include <fog_pars_fragment>
    void main() {
      vec4 t = texture2D(uTex, gl_PointCoord);
      float a = t.a * vAlpha;
      if (a < 0.004) discard;
      gl_FragColor = vec4(uColor * t.rgb, a);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }`,
  transparent: true,
  depthWrite: false,
  fog: true,
});
mistMat.uniforms.uTex.value = mistCoolTex;
function makeWaterfallTexture(seed) {
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 256;
  const g = cv.getContext('2d');
  const rng = mulberry32(seed);
  // うすい青の地 (夜明けの青の明るい変奏)。第92回: 雲の海 (明るい クリーム色) の
  // 前で 滝が 読めるように 地を やや 濃く・alpha を 上げる。
  g.fillStyle = 'rgba(178,201,224,0.42)';
  g.fillRect(0, 0, 128, 256);
  // 第103回: 真ん中の 明るい 芯 — 落ちる 水は 中央が 一番 厚い。横の 白色の
  // グラデーション (中心 alpha 0.30) を 地の 上に 載せて 太さの 芯を 作る。
  const core = g.createLinearGradient(0, 0, 128, 0);
  core.addColorStop(0.0, 'rgba(255,255,255,0)');
  core.addColorStop(0.32, 'rgba(255,255,255,0.10)');
  core.addColorStop(0.5, 'rgba(255,255,255,0.30)');
  core.addColorStop(0.68, 'rgba(255,255,255,0.10)');
  core.addColorStop(1.0, 'rgba(255,255,255,0)');
  g.fillStyle = core;
  g.fillRect(0, 0, 128, 256);
  // 縦の水的すじ (白とうす青。上下のふちでつなげて描いてタイルを途切れさせない)
  for (let i = 0; i < 110; i++) {
    // 第103回: 前半の すじは 中心に 寄せて 明るく — 芯の 上に 重ねて 「厚い 水柱」に。
    let x = rng() * 128;
    let a = 0.12 + rng() * 0.26;
    if (i < 42) {
      x = 64 + (rng() - 0.5) * 46;
      a = 0.20 + rng() * 0.30;
    }
    const rx = 0.8 + rng() * 2.6;
    const ry = 14 + rng() * 40;
    const y0 = rng() * 256;
    // 第92回: すじを 3 色に — 白 / うす青 / 夜明けの青の 暗い すじ。
    // 暗い すじが 明るい 地と 対比して 「水が 落ちる 縦の 流れ」が 読める。
    const pick = rng();
    g.fillStyle = pick < 0.42
      ? `rgba(255,255,255,${a.toFixed(3)})`
      : pick < 0.78
        ? `rgba(216,231,244,${(a * 0.85).toFixed(3)})`
        : `rgba(126,156,190,${(a * 0.6).toFixed(3)})`;
    for (const dy of [-256, 0, 256]) {
      g.beginPath();
      g.ellipse(x, y0 + dy, rx, ry, 0, 0, Math.PI * 2);
      g.fill();
    }
  }
  // 第103回: 側を ふわっと 消す — 面の 長方形の ふちが 見えて 「青い 垂れ幕」に
  // 読めていた のを 直す。横の alpha マスク (destination-in) で 両側を 0 へ。
  // 縦には 一様なので上下の タイルの 継ぎ目には 影響しない。
  const mask = g.createLinearGradient(0, 0, 128, 0);
  mask.addColorStop(0.0, 'rgba(0,0,0,0)');
  mask.addColorStop(0.14, 'rgba(0,0,0,0.30)');
  mask.addColorStop(0.30, 'rgba(0,0,0,1)');
  mask.addColorStop(0.70, 'rgba(0,0,0,1)');
  mask.addColorStop(0.86, 'rgba(0,0,0,0.30)');
  mask.addColorStop(1.0, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = mask;
  g.fillRect(0, 0, 128, 256);
  g.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 3);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const waterfalls = [];
const waterfallsB = []; // ステージ 3 の滝 (updateWorld は両方を動かす)
function addWaterfall(island, angle, width, seed, group, list) {
  const tex = makeWaterfallTexture(seed);
  const mat = new THREE.MeshBasicMaterial({
    map: tex, transparent: true, opacity: 0.94,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const topY = island.y + 0.5; // 草の上面と同じ高さ (ふちからあふれるように)
  const botY = -13.6; // 雲の層 (-14/-10) の少し上。おわりは霧が隠す
  const h = topY - botY;
  const geo = new THREE.PlaneGeometry(width, h, 1, 14);
  // 落ちるにつれて細くなり、外へ slightly 開く (落下のカーブ)
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const t = (h / 2 - y) / h; // 上 0 → 下 1
    // 第103回: しぼり 0.22 → 0.30 — 落ちるほど 細く (速さを 上げて 細くなる 本物の 滝)
    pos.setX(i, x * (1 - 0.30 * t));
    pos.setZ(i, 1.15 * t * t); // ローカルの +z が島の外側
  }
  pos.needsUpdate = true;
  const mesh = new THREE.Mesh(geo, mat);
  const dx = Math.cos(angle), dz = Math.sin(angle);
  mesh.position.set(
    island.x + dx * island.r * 0.95, topY - h / 2,
    island.z + dz * island.r * 0.95);
  mesh.rotation.y = Math.atan2(dx, dz); // 面の向きを島のふちの外へ
  (group || scene).add(mesh);
  // 第57回: もう 1 枚 — 細い すじ の 層 を 少し 外へ ずらし て 速く 流す。
  // 2 層が 違う 速さで 流れる ので 水に 奥行きが 出る (1 層の flat な 模様より 一段良い)。
  const tex2 = makeWaterfallTexture(seed + 7);
  tex2.repeat.set(1, 4); // すじを 細かく (速い 層は 細かいすじが 似合う)
  const mat2 = new THREE.MeshBasicMaterial({
    map: tex2, transparent: true, opacity: 0.56,
    depthWrite: false, side: THREE.DoubleSide,
  });
  const geo2 = new THREE.PlaneGeometry(width * 0.62, h, 1, 14);
  const pos2 = geo2.attributes.position;
  for (let i = 0; i < pos2.count; i++) {
    const x = pos2.getX(i), y = pos2.getY(i);
    const t2 = (h / 2 - y) / h;
    pos2.setX(i, x * (1 - 0.30 * t2)); // 第103回: 1 層めと 同じ しぼり方
    pos2.setZ(i, 1.15 * t2 * t2 + 0.16); // main の  curve の すぐ 外 (交差しない)
  }
  pos2.needsUpdate = true;
  const mesh2 = new THREE.Mesh(geo2, mat2);
  mesh2.position.copy(mesh.position);
  mesh2.rotation.y = mesh.rotation.y;
  (group || scene).add(mesh2);
  // 下の霧 (数を決めて使い回す sprite。ゆっくり立ちのぼって消える)
  // 第92回: 7 → 9 粒・冷たい 白・粒を 大きく — 足もとが 「水が 海に 抜ける 霧の
  // 池」に 集まる (暖色の 粒は 雲の海と 同色で 見えない ため)。
  const mists = [];
  // 第103回: 9 → 12 粒 — 足もとの 霧の 池を 厚く。
  // 第124回 (I30 重さ): sprite を やめて データのみに — 粒は マップごとの
  // Points で 描く (makeMistPoints)。48 draw call → 1。曲線は 変わらない。
  // 第149回 (I09・4周目): 12 → 16 粒 — 池を **立ちのぼる 霧の 柱** に 上げる
  // (resetMist / updateWorld の 上昇 2.4 → 5.6・外へ 広がる drift)。粒の 数は
  // 重さを 見て 決める: 点検の bench fps 60・draw call 208/300・三角形 362585 に
  // 対し、霧は Points なので draw call +0・CPU も 10 滝 × 4 粒の 追加だけ。
  for (let i = 0; i < MIST_PER_WF; i++) {
    const m = { ph: i / MIST_PER_WF, speed: 0.10 + Math.random() * 0.05, ox: 0, oz: 0, baseY: 0, base: 0, ax: 0, az: 0 };
    resetMist(m, botY);
    mists.push(m);
  }
  // 第92回: 上の lip の 泡 — 水が ふちから あふれる 所 の 横たわる 楕円。
  // 地図ごとに 1 つの mesh へ merge する (draw call +1/地図)。草のふちと 滝の面
  // の 継ぎ目が 「あふれて 落ちる」で 読める。
  const lip = new THREE.CircleGeometry(width * 0.62, 12);
  lip.scale(1, 0.55, 1);
  lip.rotateX(-Math.PI / 2);
  lip.rotateY(Math.atan2(-dx, -dz)); // 長軸を ふちの 接線へ
  lip.translate(
    island.x + dx * island.r * 0.95, topY + 0.04,
    island.z + dz * island.r * 0.95);
  (list || waterfalls).push({
    tex, tex2, ph: seed * 0.1, mists, foamGeo: lip, dx, dz,
    cx: island.x, cz: island.z, r: island.r, botY, topY, h, width,
  });
}
function resetMist(m, botY) {
  m.ox = (Math.random() - 0.5) * 2.4;
  m.oz = (Math.random() - 0.5) * 2.4;
  m.baseY = botY + 0.2 + Math.random() * 2.0;
  m.base = 3.4 + Math.random() * 2.8; // 第103回: 池の 粒を 少し 大きく
  // 第149回: 外へ 広がる 向き (霧の 柱が 立ちのぼって 膨らむ 方向)。updateWorld で
  // 滝の 外側 (wf.dx/dz) と 混ぜて 使う — 島から 遠ざかる 側へ 寄る。
  const a = Math.random() * Math.PI * 2;
  m.ax = Math.cos(a);
  m.az = Math.sin(a);
}
// 第124回 (I30 重さ): 霧を マップごとに 1 つの Points へ (sprite 48 枚の 置き換え)。
// 粒の position/aSize/aAlpha を 毎フレーム updateWorld が 書く (飞沫 spray と 同じ 型)。
// 第149回 (I09・4周目): 12 → 16 — 霧の 柱を 高く 厚く する ための 追加
// (重さは 点検の bench で 確認: fps 60・draw call 208/300・Points は draw call +0)。
const MIST_PER_WF = 16;
function makeMistPoints(list, group) {
  if (!list.length) return null;
  const n = list.length * MIST_PER_WF;
  const pos = new Float32Array(n * 3);
  const siz = new Float32Array(n);
  const alp = new Float32Array(n);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1).setUsage(THREE.DynamicDrawUsage));
  geo.setAttribute('aAlpha', new THREE.BufferAttribute(alp, 1).setUsage(THREE.DynamicDrawUsage));
  const points = new THREE.Points(geo, mistMat);
  points.name = 'wfMist';
  points.frustumCulled = false; // 粒は ワールド座標。bounding sphere は 更新しない
  group.add(points);
  for (let wi = 0; wi < list.length; wi++) {
    list[wi].mist = { points, geo, pos, siz, alp, base: wi * MIST_PER_WF };
  }
  return { list, geo, points, pos, siz, alp };
}
// 第92回: lip の 泡を 地図ごとに 1 mesh へ (draw call +1/地図)。
const foamMat = new THREE.MeshBasicMaterial({
  map: mistCoolTex, transparent: true, opacity: 0.5,
  depthWrite: false, side: THREE.DoubleSide,
});
function buildFoamMesh(list, group) {
  const parts = [];
  for (const wf of list) if (wf.foamGeo) parts.push(wf.foamGeo);
  if (!parts.length) return null;
  const mesh = new THREE.Mesh(mergeGeometries(parts), foamMat);
  mesh.name = 'wfFoam';
  mesh.renderOrder = 3;
  group.add(mesh);
  return mesh;
}
// 灯台の島と他の 3 つの島に置く (角度は道と橋から離れる所)
addWaterfall(islands[0], -1.9, 2.0, 101, worldAGrp, waterfalls); // 雲の門の島 (道の反対側)
addWaterfall(islands[1], -1.57, 2.2, 202, worldAGrp, waterfalls); // 中の島 (南のふち)
addWaterfall(islands[2], 1.3, 2.0, 303, worldAGrp, waterfalls);  // 中の島 2 (北のふち)
addWaterfall(islands[3], 1.2, 2.5, 404, worldAGrp, waterfalls); // 灯台の島 (いちばん太い)
buildFoamMesh(waterfalls, worldAGrp);
const mistA = makeMistPoints(waterfalls, worldAGrp); // 第124回: 霧は マップごとに 1 Points

// ---------- 遠景の島の滝 (第30回) ----------
// 遠景の島にもふちから滝が雲の海へ落ちる。遠いので下のおわりは霧が隠す (霧の sprite は置かない)。
// 滝は全部で 1 枚の流れる模様を共有し、面をまとめて 1 つの mesh にする (draw call +1)。
const farWfTex = makeWaterfallTexture(999);
const farWfMat = new THREE.MeshBasicMaterial({
  map: farWfTex, transparent: true, opacity: 0.8,
  depthWrite: false, side: THREE.DoubleSide,
});
const farWfParts = [];
for (const fi of farIslands) {
  if (!fi.wf) continue;
  const topY = fi.y + 0.5; // 草の上面と同じ高さ (ふちからあふれるように)
  const botY = -14.5; // 雲の層 (-14/-10) の少し下。おわりは霧と距離が隠す
  const h = topY - botY;
  const w = fi.r * 0.34;
  const g = new THREE.PlaneGeometry(w, h, 1, 6);
  // 落ちるにつれて細くなる (本の滝と同じ言葉)
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i);
    const k = (h / 2 - y) / h; // 上 0 → 下 1
    pos.setX(i, x * (1 - 0.25 * k));
  }
  pos.needsUpdate = true;
  // 面の向きを遊び場 (原点) のほうへ — 遊ぶ画面から滝の面が見えるように
  const dl = Math.hypot(fi.x, fi.z) || 1;
  const ux = -fi.x / dl, uz = -fi.z / dl;
  farWfParts.push(g.applyMatrix4(partMatrix(
    fi.x + ux * fi.r * 0.82, topY - h / 2, fi.z + uz * fi.r * 0.82,
    0, Math.atan2(ux, uz), 0)));
}
const farWfMesh = new THREE.Mesh(mergeGeometries(farWfParts), farWfMat);
scene.add(farWfMesh);

// ---------- 雲の柱 (第30回・第78回: 6 → 8 本) ----------
// 雲の海から立ちのぼる高い雲の柱。飾り (敵ではない)。各柱はつぶした雲の粒を
// 5〜7 個まとめただけの 1 mesh (draw call +1)。ゆっくりゆらぎながら回る。
// 第78回: 6 → 8 本 (重さの 目安 draw call 300 に対し 余裕を 見て +2)。
const cloudColumns = [];
function addCloudColumn(x, z, seed, topY) {
  const rng = mulberry32(seed);
  const parts = [];
  const n = 5 + Math.floor(rng() * 3); // 5〜7 粒
  const y0 = -19.5; // 雲の海 (土台 -20) の中から始まる
  for (let i = 0; i < n; i++) {
    const k = i / (n - 1);
    const y = y0 + (topY - y0) * k;
    const r = (2.6 + rng() * 1.4) * (1 - 0.35 * k); // 上へ slightly 細くなる
    const g = new THREE.SphereGeometry(r, 9, 7);
    g.scale(1, 0.6, 1); // つぶして雲の粒のかたち
    g.translate((rng() - 0.5) * 1.8, y, (rng() - 0.5) * 1.8);
    parts.push(g);
  }
  const mesh = new THREE.Mesh(mergeGeometries(parts), matCloudPuff);
  mesh.position.set(x, 0, z);
  scene.add(mesh);
  cloudColumns.push({ mesh, ph: rng() * Math.PI * 2 });
}
{
  // 遊び場 (原点周辺) を避けて半径 58〜110 に 8 本。角度は均等に散らす
  const rng = mulberry32(777);
  // 第123回: 9 本めを 遊ぶカメラの 方角の 廊下 (方位 ~5.9) に — 遊ぶ画面の
  // 画の上游びに 雲の柱が 一本 入る (遠景の 島は タイトルの 眺めで 地平の 語りを 読む)
  const spots = [[0.35, 58], [1.15, 74], [2.05, 62], [2.9, 92], [3.85, 70], [4.9, 105], [5.55, 84], [6.0, 110], [5.9, 132]];
  for (const [a, d] of spots) {
    addCloudColumn(Math.cos(a) * d, Math.sin(a) * d, 800 + Math.floor(rng() * 1000), 2 + rng() * 10);
  }
}

// ---------- 鳥の群れ (第30回・第78回: 2 群れ + V 字型) ----------
// 空をゆっくり横切る飾りの群れ (敵ではない — enemies にも enemyKinds にも入らない)。
// 翼 2 枚の InstancedMesh 2 つ (draw call +2)。暗い岩茶のシルエットで霧に溶ける。
// ゼンマイの鳥 (桃橙の機械の敵) と色・高さ・形で区別される (群れは空の高く、暗く、小さい)。
// 第78回 (2周目): (1) 群れを 2 つに — 手前の 群れ (元の 周回) と 遠くの高い 群れ
// (逆向き・少し 速い)。インスタンス数を 14 → 22 に するだけで InstancedMesh の
// ペアは 同じなので draw call は 不変。(2) 形を ランダムな 集まり から **V 字型**に —
// 先頭の 1 羽 + 左右交互に 後れを 並べる。「群れが 飛んでいる」が 形で 読める。
const FLOCKS = [
  { R: 72, h: 22, angVel: 0.016, a0: 0.6, n: 14 },  // 手前・ゆっくり (一周 約 6.5 分)
  { R: 96, h: 30, angVel: -0.012, a0: 3.6, n: 8 },  // 遠く・高い・逆向き (第78回)
  { R: 50, h: 16, angVel: 0.021, a0: 5.5, n: 9 },   // 近く・低い・遊ぶ前の 廊下を横切る (第123回)
];
const FLOCK_N = FLOCKS.reduce((s, f) => s + f.n, 0); // 22
const flockBirds = [];
{
  const rng = mulberry32(4242);
  for (let f = 0; f < FLOCKS.length; f++) {
    const n = FLOCKS[f].n;
    for (let k = 0; k < n; k++) {
      // V 字型の 席: 先頭 (k=0) は 真ん前。あとは 左右交互に 1 歩ずつ 後れる
      let along = 0, side = 0;
      if (k > 0) {
        const arm = (k % 2 === 0) ? 1 : -1;
        const step = Math.ceil(k / 2);
        along = -step * 1.7;
        side = arm * step * 1.15;
      }
      flockBirds.push({
        flock: f,
        along: along + (rng() - 0.5) * 0.9, // 進行方向 (V の 後ろ)
        side: side + (rng() - 0.5) * 0.7,   // 進行方向に垂直 (V の 開き)
        up: (rng() - 0.5) * 1.6,
        ph: rng() * Math.PI * 2,
        flapSp: 2.2 + rng() * 1.1, // 羽ばたきの速さ (ゆっくり)
        s: 0.75 + rng() * 0.5,
      });
    }
  }
}
function makeWingGeo(sign) {
  // 片翼: 根の弦 (z 方向) と後方へそった翼先 (±x 方向) の 2 三角形
  const s = sign;
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([
    0, 0, 0.18,   0, 0, -0.12,   1.32 * s, 0, -0.22,
    0, 0, 0.18,   1.32 * s, 0, -0.22,   1.18 * s, 0, 0.06,
  ]);
  g.setAttribute('position', new THREE.BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
const matBird = new THREE.MeshBasicMaterial({ color: 0x5C5048, side: THREE.DoubleSide });
const wingRIM = new THREE.InstancedMesh(makeWingGeo(1), matBird, FLOCK_N);
const wingLIM = new THREE.InstancedMesh(makeWingGeo(-1), matBird, FLOCK_N);
wingRIM.frustumCulled = false;
wingLIM.frustumCulled = false;
scene.add(wingRIM);
scene.add(wingLIM);
// 第123回 (I28・3周目): 小さい からだ — 翼だけだと 横から 「二枚の 欠片」に 読めて
// いた。つぶした 八面体ひとつ (draw call +1・三角形は 羽より 少ない)。
const decoBirdBodyGeo = new THREE.OctahedronGeometry(0.17, 0);
decoBirdBodyGeo.scale(1, 0.75, 2.4);
const decoBirdBodyIM = new THREE.InstancedMesh(decoBirdBodyGeo, matBird, FLOCK_N);
decoBirdBodyIM.frustumCulled = false;
scene.add(decoBirdBodyIM);
const _birdDummy = new THREE.Object3D();
const _qYaw = new THREE.Quaternion();
const _qRoll = new THREE.Quaternion();
const _fwdAxis = new THREE.Vector3(0, 0, 1);
function updateFlock(t) {
  let idx = 0;
  for (let f = 0; f < FLOCKS.length; f++) {
    const fs = FLOCKS[f];
    const a = fs.a0 + t * fs.angVel;
    const cx = Math.cos(a) * fs.R;
    const cz = Math.sin(a) * fs.R;
    const cy = fs.h + Math.sin(t * 0.07 + f * 2.1) * 2.0; // 群れ全体がゆっくり上下する
    // 進行方向 = 円の接線 (angVel の 符号に 従う — 2 番目の群れは 逆向き)
    const sgn = Math.sign(fs.angVel);
    const tx = -Math.sin(a) * sgn, tz = Math.cos(a) * sgn;
    _qYaw.setFromAxisAngle(_UP_Y, Math.atan2(tx, tz));
    // 第123回: V 字型が ごく ゆっくり 開いたり しまったり (群れが 「呼吸する」)
    const breathe = 1 + Math.sin(t * 0.13 + f * 2.4) * 0.07;
    for (let k = 0; k < fs.n; k++) {
      const b = flockBirds[idx];
      const px = cx + (tx * b.along + tz * b.side) * breathe;
      const pz = cz + (tz * b.along - tx * b.side) * breathe;
      const py = cy + b.up + Math.sin(t * 0.5 + b.ph) * 0.5; // 一羽ごとにゆっくり上下
      const flap = Math.sin(t * b.flapSp + b.ph) * 0.55; // 羽ばたき (左右対称)
      _birdDummy.position.set(px, py, pz);
      _birdDummy.scale.setScalar(b.s);
      _qRoll.setFromAxisAngle(_fwdAxis, flap);
      _birdDummy.quaternion.copy(_qYaw).multiply(_qRoll);
      _birdDummy.updateMatrix();
      wingRIM.setMatrixAt(idx, _birdDummy.matrix);
      _qRoll.setFromAxisAngle(_fwdAxis, -flap);
      _birdDummy.quaternion.copy(_qYaw).multiply(_qRoll);
      _birdDummy.updateMatrix();
      wingLIM.setMatrixAt(idx, _birdDummy.matrix);
      // からだ: 羽と 一緒に 回るだけ (よじりは 付けない — 横からでも 鳥に 読める)
      _birdDummy.quaternion.copy(_qYaw);
      _birdDummy.updateMatrix();
      decoBirdBodyIM.setMatrixAt(idx, _birdDummy.matrix);
      idx++;
    }
  }
  wingRIM.instanceMatrix.needsUpdate = true;
  wingLIM.instanceMatrix.needsUpdate = true;
  decoBirdBodyIM.instanceMatrix.needsUpdate = true;
}

// ---------- 道 (点の並び) ----------
const WAYPOINTS = [
  new THREE.Vector3(-34.5, 0.62, 10.5), // 雲の門の入口 (島のふち)
  new THREE.Vector3(-31.5, 0.62, 7.5),
  new THREE.Vector3(-28.0, 0.62, 4.5),
  new THREE.Vector3(-22.0, 1.0, 1.5),   // 橋 A→B
  new THREE.Vector3(-16.0, 1.35, -1.5),
  new THREE.Vector3(-12.0, 1.62, -3.8),
  new THREE.Vector3(-8.0, 1.62, -2.0),
  new THREE.Vector3(-3.0, 2.0, 0.0),    // 橋 B→C
  new THREE.Vector3(2.0, 2.4, 2.0),
  new THREE.Vector3(6.0, 2.62, 3.6),
  new THREE.Vector3(10.0, 2.62, 2.4),
  new THREE.Vector3(15.0, 2.95, 1.0),   // 橋 C→D
  new THREE.Vector3(20.5, 3.3, -0.6),
  new THREE.Vector3(24.0, 3.62, -1.6),
  new THREE.Vector3(26.5, 3.62, -2.6),  // 灯台の下
];
const BRIDGE_SEGS = new Set([3, 7, 11]); // WAYPOINTS[i]→[i+1] が橋の区画

// ルート: 敵が歩く点の並び (回 26 で汎用化)。ステージ 1/2 = 地上の道 ROUTE_A、
// ステージ 3 = 長い道 ROUTE_B + 鳥の空の道 2 本 (AERIAL_B)。
function makeRoute(waypoints, bridgeSegs, aerial) {
  const segLengths = [];
  let total = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const L = waypoints[i].distanceTo(waypoints[i + 1]);
    segLengths.push(L);
    total += L;
  }
  const cum = [0];
  for (let i = 0; i < segLengths.length; i++) cum.push(cum[i] + segLengths[i]);
  return {
    waypoints, bridgeSegs: bridgeSegs || new Set(), segLengths, cum, total,
    aerial: !!aerial,
    pathPos(d, out) {
      d = Math.max(0, Math.min(total, d));
      let i = 0;
      while (i < segLengths.length - 1 && cum[i + 1] < d) i++;
      const t = (d - cum[i]) / segLengths[i];
      return out.lerpVectors(waypoints[i], waypoints[i + 1], t);
    },
    pathDir(d, out) {
      d = Math.max(0, Math.min(total - 0.001, d));
      let i = 0;
      while (i < segLengths.length - 1 && cum[i + 1] < d) i++;
      return out.subVectors(waypoints[i + 1], waypoints[i]).normalize();
    },
    segIndexAt(d) {
      d = Math.max(0, Math.min(total - 0.001, d));
      let i = 0;
      while (i < segLengths.length - 1 && cum[i + 1] < d) i++;
      return i;
    },
  };
}

const ROUTE_A = makeRoute(WAYPOINTS, BRIDGE_SEGS, false);

// ステージ 3 の地図 (回 26・回 119 で 作り直し): 島 8 個・長い道 (橋 7 か所)・鳥の空の道 2 本。
// 回 119: 道は 「北へ 登って  hairpin で 振り返る」 蛇行 — 門の島 (南西) から 北西へ 3 つの島を
// 通って 北の島 (hairpin) へ、そこから 南東へ 戻って 南の島・灯台の島 へ。前の 地図は 斜めの
// ジグザグ だったのが、これは 「登って 振り返る 長い 道」 — 長さは 旧 139 → 146。
// 置き場 16 (島ごとに 2・全部 島の上で 道から ≥1.3)・空の道 2 本は 違う 高さ (下 7〜9・上 10〜12)
// で 蛇行に 沿う (鳥の 2 本の ルートが 高さと 形で 区別できる)。
const WAYPOINTS_B = [
  new THREE.Vector3(-71.5, 0.62, 26.7), // 雲の門の入口 (島のふち)
  new THREE.Vector3(-67.6, 0.62, 23.4),
  new THREE.Vector3(-63.7, 0.62, 20.2),
  new THREE.Vector3(-57.9, 1.00, 16.3),  // 橋 1
  new THREE.Vector3(-53.3, 1.62, 14.3),
  new THREE.Vector3(-49.4, 1.62, 12.3),
  new THREE.Vector3(-46.1, 1.62, 9.8),
  new THREE.Vector3(-40.3, 2.00, 5.2),   // 橋 2
  new THREE.Vector3(-36.4, 2.62, 2.6),
  new THREE.Vector3(-33.1, 2.62, 0.0),
  new THREE.Vector3(-29.9, 2.62, -2.3),
  new THREE.Vector3(-24.1, 3.00, -5.9),  // 橋 3
  new THREE.Vector3(-20.2, 3.62, -7.8),
  new THREE.Vector3(-16.9, 3.62, -10.4),
  new THREE.Vector3(-14.0, 3.62, -13.0),
  new THREE.Vector3(-7.2, 4.00, -14.3),  // 橋 4
  new THREE.Vector3(-3.3, 4.62, -15.0),
  new THREE.Vector3(0.7, 4.62, -16.3),   // hairpin (北の島で道が 振り返る)
  new THREE.Vector3(3.9, 4.62, -14.3),
  new THREE.Vector3(8.5, 4.95, -11.1),   // 橋 5
  new THREE.Vector3(11.1, 5.12, -7.2),
  new THREE.Vector3(13.7, 5.12, -4.5),
  new THREE.Vector3(15.6, 5.12, -1.3),
  new THREE.Vector3(17.6, 5.45, 3.3),    // 橋 6
  new THREE.Vector3(19.5, 5.62, 6.5),
  new THREE.Vector3(21.4, 5.62, 10.4),
  new THREE.Vector3(22.8, 5.62, 13.7),
  new THREE.Vector3(28.6, 5.95, 15.0),   // 橋 7
  new THREE.Vector3(37.1, 6.12, 14.0),
  new THREE.Vector3(41.0, 6.12, 13.0),
  new THREE.Vector3(44.9, 6.12, 12.3),   // 灯台の下
];
const BRIDGE_SEGS_B = new Set([2, 3, 6, 7, 10, 11, 14, 15, 18, 19, 22, 23, 26, 27]);
const ROUTE_B = makeRoute(WAYPOINTS_B, BRIDGE_SEGS_B, false);

// 置き場の位置 (第52回: 道の灯が 置き場と 塔の足もとに 立たない よう buildPathParts より 上に 置く)
const SLOT_POS = [
  [-29.0, 0.55, 9.0],
  [-26.5, 0.55, 2.2],
  [-13.5, 1.55, -6.5],
  [-6.5, 1.55, -4.6],
  [4.6, 2.55, 5.2],
  [9.8, 2.55, 0.4],
  [12.5, 2.55, 2.0],
  [23.2, 3.55, -4.8],
];
// ステージ 3 の置き場 (回 119: 16 個 — 島 8 に 2 つずつ。全部 島の上 (中心から r−0.8 以内)
// で 道の中心から ≥1.3・灯台の足もと ≥4)
const SLOT_POS_B = [
  [-69.5, 0.55, 19.5], [-63.7, 0.55, 24.7],  // 門の島
  [-51.4, 1.55, 9.1], [-45.5, 1.55, 15.0],   // 島の 2
  [-35.8, 2.55, -3.3], [-29.3, 2.55, 2.0],   // 島の 3
  [-20.2, 3.55, -13.7], [-13.7, 3.55, -7.8], // 島の 4 (北西)
  [-3.3, 4.55, -18.2], [3.3, 4.55, -12.3],   // 島の 5 (北・hairpin)
  [12.3, 5.05, -3.9], [16.3, 5.05, -3.3],    // 島の 6 (戻り)
  [18.2, 5.55, 8.5], [24.1, 5.55, 11.7],     // 島の 7 (南)
  [39.0, 6.05, 16.3], [40.6, 6.05, 7.5],     // 灯台の島
];

// 鳥の空の道 2 本 (高い所を浮く真鍮の輪が道を示す。鳥は輪の上を slightly 上に飛ぶ)
// 回 119: 2 本は 蛇行の道に 沿いながら 高さと 形で 分かれる — 下のは 道に 密 about 7.2〜9.2
// (島の上を すれ違う 感じ)・上のは もっと 北へ 振った 弧 about 10.5〜12.2 (空の 回り道)。
const AERIAL_B = [
  makeRoute([
    new THREE.Vector3(-70.2, 7.2, 24.7),
    new THREE.Vector3(-58.5, 7.6, 16.9),
    new THREE.Vector3(-44.2, 8.0, 7.8),
    new THREE.Vector3(-31.2, 8.4, -2.6),
    new THREE.Vector3(-16.9, 8.8, -11.7),
    new THREE.Vector3(-1.3, 9.0, -16.9),
    new THREE.Vector3(10.4, 9.2, -7.8),
    new THREE.Vector3(18.2, 9.0, 5.2),
    new THREE.Vector3(28.6, 8.6, 11.7),
    new THREE.Vector3(40.3, 8.0, 13.0),
  ], null, true),
  makeRoute([
    new THREE.Vector3(-67.6, 10.5, 27.3),
    new THREE.Vector3(-53.3, 11.0, 19.5),
    new THREE.Vector3(-37.7, 11.5, 7.8),
    new THREE.Vector3(-20.8, 12.0, -5.2),
    new THREE.Vector3(-2.6, 12.2, -13.0),
    new THREE.Vector3(11.7, 12.0, -3.9),
    new THREE.Vector3(20.8, 11.5, 9.1),
    new THREE.Vector3(33.8, 11.0, 15.6),
    new THREE.Vector3(46.8, 10.5, 13.0),
  ], null, true),
];

// 現在のルート (applyMap がステージ切りかえで差し替える)
let ROUTE = ROUTE_A;
let aerialRoutes = null; // ステージ 3 だけ空の道 2 本
let groundRoutes = null; // 回 71: ステージ 2 だけ 分かれ道の 2 本 (null なら ROUTE 1 本)
let mapKind = 'A';       // 今の地図 (camHome/camBounds が読みる)
let pathTotal = ROUTE.total;

function pathPos(d, out) { return ROUTE.pathPos(d, out); }
function pathDir(d, out) { return ROUTE.pathDir(d, out); }
function segIndexAt(d) { return ROUTE.segIndexAt(d); }

// 道の中心の サンプル点 (第41回: 小物や 灯を 道から 離して 置くための 判定)
function routeSamples(route, step) {
  const out = [];
  const p = new THREE.Vector3();
  for (let d = 0; d <= route.total; d += step) { route.pathPos(d, p); out.push(p.clone()); }
  return out;
}
const samplesA = routeSamples(ROUTE_A, 1.5);
const samplesB = routeSamples(ROUTE_B, 1.5);

// 道の描画 (石の道 + 橋は板と手すり・橋の足もとに石の橋台)
// 形は材質ごとに後でマージする (draw call を抑える)
function buildPathParts(route, parts, seed, slotList, stoneSegs) {
  const segRng = mulberry32(seed);
  // 第144回 (I04・4周目): 石の橋の区画 (灯台の島へ 続く 橋 を 3 地図とも 石に)
  const stoneSet = stoneSegs || new Set();
  // 灯の置き場よけ (第52回: 灯を 置き場の台や 塔の足もとに 立たせない。ひとつ側が 詰まったら もう ひとつ側)
  const nearSlot = (x, z, rad) => {
    if (!slotList) return false;
    for (const [sx, , sz] of slotList) {
      const dx = x - sx, dz = z - sz;
      if (dx * dx + dz * dz < rad * rad) return true;
    }
    return false;
  };
  const { waypoints, bridgeSegs, segLengths, total } = route;
  for (let i = 0; i < waypoints.length - 1; i++) {
  const a = waypoints[i], b = waypoints[i + 1];
  const L = segLengths[i];
  const mid = new THREE.Vector3().addVectors(a, b).multiplyScalar(0.5);
  const dir = new THREE.Vector3().subVectors(b, a).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(_Z_AXIS, dir);
  const M = new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1));
  const isBridge = bridgeSegs.has(i);
  const isStoneBridge = isBridge && stoneSet.has(i);
  const width = isBridge ? 2.0 : 1.7;
  // 通路の床
  const deck = new THREE.BoxGeometry(width, 0.14, L + 0.3);
  deck.translate(0, -0.07, 0);
  pushPart(isBridge && !isStoneBridge ? 'wood' : 'stone', deck, M, parts);
  if (isBridge) {
   if (isStoneBridge) {
    // 第144回: 石の橋 — 石の 床 + 低い 石の 塀 (かさぎ + 柱) + 下の 石の 弧。
    // 木の橋と 材质で 分けて 「灯台の 方へ 続く 大道」を 示す。
    for (const side of [-1, 1]) {
      const wall = new THREE.BoxGeometry(0.18, 0.4, L);
      wall.translate(side * (width / 2 + 0.02), 0.2, 0);
      pushPart('stone', wall, M, parts);
      const cap = new THREE.BoxGeometry(0.28, 0.09, L + 0.1);
      cap.translate(side * (width / 2 + 0.02), 0.44, 0);
      pushPart('stone', cap, M, parts);
      for (const e of [-1, 1]) {
        const pil = new THREE.BoxGeometry(0.26, 0.56, 0.26);
        pil.translate(side * (width / 2 + 0.02), 0.28, e * (L / 2 - 0.13));
        pushPart('stone', pil, M, parts);
      }
    }
    const archN = 8;
    const archD = Math.min(0.9, L * 0.14);
    for (let k = 0; k < archN; k++) {
      const t = (k + 0.5) / archN;
      const pz = -L / 2 + t * L;
      const py = -0.36 - archD * (1 - Math.sin(Math.PI * t));
      const seg = new THREE.BoxGeometry(0.26, 0.22, (L / archN) * 1.3);
      seg.rotateX(Math.atan(archD * Math.PI * Math.cos(Math.PI * t) / L));
      seg.translate(0, py, pz);
      pushPart('stone', seg, M, parts);
    }
   } else {
    // 板のすじ (1 枚ずつゆるく傾けて手作業の感じに)
    const planks = Math.floor(L / 0.9);
    for (let k = 0; k < planks; k++) {
      const pz = -L / 2 + (k + 0.5) * (L / planks);
      const pl = new THREE.BoxGeometry(width + 0.15, 0.05, 0.55);
      pl.rotateY((segRng() - 0.5) * 0.07);
      pl.translate((segRng() - 0.5) * 0.06, 0.02, pz);
      pushPart('wood', pl, M, parts);
    }
    // 手すり (第98回: 上の rail の ほかに 低い rail を 足して 手すりを 二重に)
    for (const side of [-1, 1]) {
      const rail = new THREE.BoxGeometry(0.09, 0.1, L);
      rail.translate(side * (width / 2 + 0.02), 0.55, 0);
      pushPart('brass', rail, M, parts);
      const rail2 = new THREE.BoxGeometry(0.07, 0.08, L * 0.98);
      rail2.translate(side * (width / 2 + 0.02), 0.3, 0);
      pushPart('brass', rail2, M, parts);
      const posts = Math.max(2, Math.floor(L / 2.2));
      for (let k = 0; k <= posts; k++) {
        const pz = -L / 2 + (k / posts) * L;
        const post = new THREE.BoxGeometry(0.08, 0.6, 0.08);
        post.translate(side * (width / 2 + 0.02), 0.28, pz);
        pushPart('brass', post, M, parts);
      }
    }
    // 橋の 下の 構造 (第98回): 通し梁 2 本 + 横brace — 橋を 横から 見ても
    // 「板を 置いた だけの 床」では なく 「かかった 橋」に 読める
    for (const side of [-1, 1]) {
      const stringer = new THREE.BoxGeometry(0.14, 0.18, L);
      stringer.translate(side * (width / 2 - 0.18), -0.2, 0);
      pushPart('wood', stringer, M, parts);
    }
    const braces = Math.max(2, Math.floor(L / 2.4));
    for (let k = 0; k <= braces; k++) {
      const pz = -L / 2 + (k / braces) * L;
      const cb = new THREE.BoxGeometry(width + 0.24, 0.1, 0.14);
      cb.translate(0, -0.22, pz);
      pushPart('wood', cb, M, parts);
    }
    // 第144回 (I04・4周目): 木の橋の 下へ 弧の 通し梁 — 前は 床と 梁と brace
    // だけの 「板を 置いた 床」で、横から 見ると 渡り物に 読めて いなかった。
    // 弧は 真ん中で 床に 近く ぐちで 深くなる (橋台の 方へ 踏み込む)。
    const archN = 7;
    const archD = Math.min(0.5, L * 0.08);
    for (let k = 0; k < archN; k++) {
      const t = (k + 0.5) / archN;
      const pz = -L / 2 + t * L;
      const py = -0.34 - archD * (1 - Math.sin(Math.PI * t));
      const seg = new THREE.BoxGeometry(0.2, 0.16, (L / archN) * 1.25);
      seg.rotateX(Math.atan(archD * Math.PI * Math.cos(Math.PI * t) / L));
      seg.translate(0, py, pz);
      pushPart('wood', seg, M, parts);
    }
   }
    // 橋台 (両ふたの島のふちに乗る石の块)
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const end of [a, b]) {
      for (const side of [-1, 1]) {
        const s = 0.42 + segRng() * 0.2;
        const blk = new THREE.DodecahedronGeometry(s, 0);
        blk.scale(1.3, 0.8, 1.0);
        blk.rotateY(segRng() * Math.PI);
        blk.translate(
          end.x + perp.x * side * (width / 2 + 0.35), end.y - 0.22,
          end.z + perp.z * side * (width / 2 + 0.35));
        pushPart('rock', blk, null, parts);
      }
    }
    // 橋ぐちの灯 (第52回: 橋の上にも小さな灯を置く。道の両ふちの灯が 橋で 途切れ ないように)
    for (let e = 0; e < 2; e++) {
      const end = e === 0 ? a : b;
      const first = e === 0 ? 1 : -1;
      for (const s of [first, -first]) {
        const lx = end.x + perp.x * s * (width / 2 + 0.42);
        const lz = end.z + perp.z * s * (width / 2 + 0.42);
        if (nearSlot(lx, lz, 1.3)) continue;
        const post = new THREE.CylinderGeometry(0.05, 0.07, 0.7, 5);
        post.translate(lx, end.y + 0.35, lz);
        pushPart('brass', post, null, parts);
        const orb = new THREE.SphereGeometry(0.12, 8, 8);
        orb.translate(lx, end.y + 0.78, lz);
        pushPart('glow', orb, null, parts);
        // 第101回: はく (遊ぶ 距離でも 灯が 点の 光として 読める)
        pushPart('halo', haloCrossGeo(0.8), partMatrix(lx, end.y + 0.78, lz, 0, 0, 0, 1, 1, 1), parts);
        // 第98回: 灯の 上へ 小さな  Brass の 帽子 (灯が 灯として 読める)
        const cap = new THREE.ConeGeometry(0.15, 0.11, 6);
        cap.translate(lx, end.y + 0.93, lz);
        pushPart('brass', cap, null, parts);
        pushPart('pool', poolGeo, partMatrix(lx, end.y + 0.05, lz, -Math.PI / 2, 0, 0, 0.8, 0.8, 1), parts);
        break;
      }
    }
  } else {
    // ふちの石 (第41回: 明るい trimming で 道の輪郭を はっきり)
    for (const side of [-1, 1]) {
      const edge = new THREE.BoxGeometry(0.22, 0.1, L + 0.2);
      edge.translate(side * (width / 2 + 0.05), 0.0, 0);
      pushPart('edge', edge, M, parts);
    }
    // 草の上を通る石の歩石 (道のふちが不規則になる)
    const slabs = Math.max(2, Math.floor(L / 2.2));
    for (let k = 0; k < slabs; k++) {
      const pz = -L / 2 + ((k + 0.5) / slabs) * L;
      const sr = 0.85 + segRng() * 0.35;
      const slab = new THREE.CylinderGeometry(sr, sr * 1.05, 0.07, 6);
      slab.rotateY(segRng() * Math.PI);
      slab.translate((segRng() - 0.5) * 0.3, 0.0, pz);
      pushPart('stone', slab, M, parts);
    }
  }
}

// 道の両ふちの石と小さな灯 (敵の通る道が一目で分かるように)
  {
  const p = new THREE.Vector3();
  const dir = new THREE.Vector3();
  // 両ふちの石 (橋の上は飛ばす)
  for (let d = 2; d < total - 2; d += 3.1) {
    if (bridgeSegs.has(route.segIndexAt(d))) continue;
    route.pathPos(d, p);
    route.pathDir(d, dir);
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      if (segRng() < 0.22) continue;
      const off = 1.12 + segRng() * 0.3;
      const sz = 0.1 + segRng() * 0.16;
      const g = new THREE.DodecahedronGeometry(sz, 0);
      g.scale(1, 0.65, 1);
      g.rotateY(segRng() * Math.PI);
      g.translate(p.x + perp.x * s * off, p.y + 0.05, p.z + perp.z * s * off);
      pushPart('stone', g, null, parts);
    }
  }
  // 外側の 2 列め (第52回: まばらに はみ出した 小さな石で ふちの 草と 道の あいだを ならす)
  for (let d = 4.6; d < total - 3; d += 4.6) {
    if (bridgeSegs.has(route.segIndexAt(d))) continue;
    route.pathPos(d, p);
    route.pathDir(d, dir);
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      if (segRng() < 0.45) continue;
      const off = 1.5 + segRng() * 0.25;
      const sz = 0.07 + segRng() * 0.1;
      const g = new THREE.DodecahedronGeometry(sz, 0);
      g.scale(1, 0.6, 1);
      g.rotateY(segRng() * Math.PI);
      g.translate(p.x + perp.x * s * off, p.y + 0.03, p.z + perp.z * s * off);
      pushPart('stone', g, null, parts);
    }
  }
  // 路縁の 石列 (第98回): 道の ふちに 沿う 小さい 石で 道の 輪郭を 一筆に 描く
  for (let d = 1.6; d < total - 1.6; d += 2.0) {
    if (bridgeSegs.has(route.segIndexAt(d))) continue;
    route.pathPos(d, p);
    route.pathDir(d, dir);
    const perp = new THREE.Vector3(-dir.z, 0, dir.x);
    for (const s of [-1, 1]) {
      if (segRng() < 0.12) continue;
      const off = 0.95 + segRng() * 0.13;
      const sz = 0.09 + segRng() * 0.09;
      const g = new THREE.DodecahedronGeometry(sz, 0);
      g.scale(1.25, 0.6, 1.0);
      g.rotateY(segRng() * Math.PI);
      const cx = p.x + perp.x * s * off, cz = p.z + perp.z * s * off;
      if (nearSlot(cx, cz, 1.5)) continue;
      g.translate(cx, p.y + 0.04, cz);
      pushPart('stone', g, null, parts);
    }
  }
  // 曲がり石の 積石 (第144回・I04・4周目): 急な 曲がりで 曲がりの 外側に
  // 石を 3 つ 積む。上から 見ると 道の 曲がりが 床の 色だけで しか 読めなかった
  // のを、積石が 「ここで 曲がる」を 一目で 示す。光は 出さない (道の 灯が
  // 唯一の 光のまま・置き場と 重ならない)。
  for (let i = 1; i < waypoints.length - 1; i++) {
    if (bridgeSegs.has(i - 1) || bridgeSegs.has(i)) continue;
    const d0 = new THREE.Vector3().subVectors(waypoints[i], waypoints[i - 1]).setY(0).normalize();
    const d1 = new THREE.Vector3().subVectors(waypoints[i + 1], waypoints[i]).setY(0).normalize();
    const dot = d0.x * d1.x + d0.z * d1.z;
    if (dot > Math.cos(0.45)) continue; // 曲がり 0.45 ラジアン 未満は 曲がりではない
    const p = waypoints[i];
    // 曲がりの 外側 = d0 - d1 の 向き (内側へ 曲がる 向きと 逆向き)。
    // 蛇行の 地図では 外側か 内側が 別の 道の区画に 載ることがある —
    // 隣の 2 区画を 除いた 全 区画から 1.15 以上 離れて いる 所だけに 置く
    // (第144回)。置き場も 避ける (外側が 詰まったら 内側へ)。
    const segDist = (x, z) => {
      let best = 1e9;
      for (let j = 0; j < waypoints.length - 1; j++) {
        if (j === i - 1 || j === i) continue;
        const a = waypoints[j], b = waypoints[j + 1];
        const ex = b.x - a.x, ez = b.z - a.z;
        const t = Math.max(0, Math.min(1, ((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez)));
        best = Math.min(best, Math.hypot(x - (a.x + ex * t), z - (a.z + ez * t)));
      }
      return best;
    };
    const ox = d0.x - d1.x, oz = d0.z - d1.z;
    const ol = Math.hypot(ox, oz) || 1;
    let cx = p.x + (ox / ol) * 1.55, cz = p.z + (oz / ol) * 1.55;
    let ok = !nearSlot(cx, cz, 1.7) && segDist(cx, cz) >= 1.15;
    if (!ok) {
      cx = p.x - (ox / ol) * 1.55; cz = p.z - (oz / ol) * 1.55;
      ok = !nearSlot(cx, cz, 1.7) && segDist(cx, cz) >= 1.15;
    }
    if (!ok) continue;
    let cy = p.y + 0.02;
    for (let s = 0; s < 3; s++) {
      const sz = 0.3 - s * 0.08;
      const g = new THREE.DodecahedronGeometry(sz, 0);
      g.scale(1.15, 0.7, 1.15);
      g.rotateY(segRng() * Math.PI);
      g.translate(cx + (segRng() - 0.5) * 0.1, cy + sz * 0.5, cz + (segRng() - 0.5) * 0.1);
      pushPart('stone', g, null, parts);
      cy += sz * 0.85;
    }
  }
  // 小さな灯 (光る面・点の光は増やさない・左右交互に)
  let sideSign = 1;
  for (let d = 5; d < total - 6; d += 7.0) {
    if (bridgeSegs.has(route.segIndexAt(d))) { sideSign *= -1; continue; }
    route.pathPos(d, p);
    route.pathDir(d, dir);
    const perp = new THREE.Vector3(-dir.z, 0, dir.x).multiplyScalar(1.35 * sideSign);
    sideSign *= -1;
    // 置き場が ひとつ側に いたら もう ひとつ側へ (第52回)
    if (nearSlot(p.x + perp.x, p.z + perp.z, 1.3)) perp.multiplyScalar(-1);
    if (nearSlot(p.x + perp.x, p.z + perp.z, 1.3)) continue;
    const post = new THREE.CylinderGeometry(0.05, 0.07, 0.75, 5);
    post.translate(p.x + perp.x, p.y + 0.37, p.z + perp.z);
    pushPart('brass', post, null, parts);
    const orb = new THREE.SphereGeometry(0.13, 8, 8);
    orb.translate(p.x + perp.x, p.y + 0.8, p.z + perp.z);
    pushPart('glow', orb, null, parts);
    // 第101回: はく (道の 灯が 遊ぶ 距離でも 点の 光として 読める)
    pushPart('halo', haloCrossGeo(0.85), partMatrix(p.x + perp.x, p.y + 0.8, p.z + perp.z, 0, 0, 0, 1, 1, 1), parts);
    // 第98回: 灯の 上へ 小さな  Brass の 帽子 (道の 灯が 灯として 読める)
    const cap = new THREE.ConeGeometry(0.16, 0.12, 6);
    cap.translate(p.x + perp.x, p.y + 0.95, p.z + perp.z);
    pushPart('brass', cap, null, parts);
    // 光のたまり (第41回): 灯の足もとに 暖かい 光を ぬける
    pushPart('pool', poolGeo, partMatrix(p.x + perp.x, p.y + 0.05, p.z + perp.z, -Math.PI / 2, 0, 0, 0.9, 0.9, 1), parts);
  }
}
}
// ステージ 1/2 の道 (worldA の静的パーツにまとめる)
buildPathParts(ROUTE_A, mergedParts, 7, SLOT_POS, new Set([11])); // 第144回: 灯台の島への 橋は 石の橋

// 空の道の輪 (ステージ 3: 鳥のルートに浮く真鍮の輪 + 光る点)
function buildAerialRingParts(routes, parts) {
  const p = new THREE.Vector3();
  const dir = new THREE.Vector3();
  for (const route of routes) {
    let k = 0;
    for (let d = 3; d < route.total - 3; d += 4.5, k++) {
      route.pathPos(d, p);
      route.pathDir(d, dir);
      const ring = new THREE.TorusGeometry(0.85, 0.06, 6, 16);
      const q = new THREE.Quaternion().setFromUnitVectors(_Z_AXIS, dir);
      const M = new THREE.Matrix4().compose(
        new THREE.Vector3(p.x, p.y + (k % 2 ? 0.35 : -0.15), p.z), q, new THREE.Vector3(1, 1, 1));
      pushPart('brass', ring, M, parts);
      if (k % 3 === 1) {
        const orb = new THREE.SphereGeometry(0.14, 8, 8);
        orb.translate(p.x, p.y + (k % 2 ? 0.35 : -0.15), p.z);
        pushPart('glow', orb, null, parts);
        // 第101回: はく (空の 道の 光る点も 遠くから 読める)
        pushPart('halo', haloCrossGeo(0.9), partMatrix(p.x, p.y + (k % 2 ? 0.35 : -0.15), p.z, 0, 0, 0, 1, 1, 1), parts);
      }
    }
  }
}

// ---------- 雲の門 ----------
const gate = new THREE.Group();
let gatePrepRing = null; // 準備の輪 (第97回・build の間だけ 見える)
{
  const arch = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.42, 8, 20, Math.PI), matRock);
  arch.castShadow = true;
  const glow = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.12, 6, 20, Math.PI), matGlowPeach);
  gate.add(arch, glow);
  // 足元の雲
  for (const side of [-1, 1]) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(0.9, 10, 8), matCloudPuff);
    c.position.set(side * 2.3, -0.4, 0);
    gate.add(c);
  }
  // 光のたまり (第41回): 門の足もとに 暖かい 光を ぬける
  const gatePool = new THREE.Mesh(new THREE.CircleGeometry(2.6, 24), matPool);
  gatePool.rotation.x = -Math.PI / 2;
  gatePool.position.y = 0.06;
  gate.add(gatePool);
  // 準備の輪 (第97回): 準備の時間のあいだ 門の足もとに 桃色の 光の輪が 在って、
  //   残り秒が 減るほど 門へ しぼむ (5 秒以下では HUD と 同じ 1.1 Hz に やわらかく 脈動)。
  //   波を 呼ぶと 輪は 外へ 広がって 消える (0.7 秒の 包絡)。build の 間だけ 見える
  //   (draw call は 見える間 +1・波の 最中と bench では 隠れて 不変)。
  gatePrepRing = new THREE.Mesh(
    new THREE.RingGeometry(2.95, 3.2, 48),
    new THREE.MeshBasicMaterial({
      color: 0xF6C9A0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
    }));
  gatePrepRing.rotation.x = -Math.PI / 2;
  gatePrepRing.position.y = 0.12;
  gatePrepRing.visible = false;
  gate.add(gatePrepRing);
  scene.add(gate);
}
// 門は道の入口に置く (ステージ切りかえで差し替え)
function placeGate(route) {
  const p = route.waypoints[0];
  const dir = route.pathDir(0.01, new THREE.Vector3());
  gate.position.set(p.x, p.y + 0.1, p.z);
  gate.lookAt(p.x + dir.x, p.y + 0.1, p.z + dir.z);
}
placeGate(ROUTE_A);

// ---------- 空の灯台 ----------
const lighthouse = new THREE.Group();
const lighthouseCrystals = [];
const lighthouseGlowMats = []; // 毎フレームの明るさを駆動する光る面・光る帯 (userData.baseGlow を持つ)
let beamPivot, searchPivot, lhRim = null;
let lighthouseLamp = null; // 灯台の点の光 (攻められた時だけ揺らす)
let lhBeamMat, lhSearchMat, lhColumnMat, lhRimMat;
let lhHaloMat = null; // 第70回: 顶上の はく (どの島からでも 灯が 読める)
let lhSeaPoolMat = null; // 第117回 (I22): 探光の 池が 海面で 光る 面 (筋が 雲の海を 照らす)
const lhSeaPools = [];
const LH_SEA_Y = -9.6; // 池の 高さ — 雲の海の 一番上 の 層 (−10)の すぐ上
const lhSearchArms = []; // 第70回: 探光の 腕 (ゆっくり 上下に 揺れる・2本は 逆向きの 位相)
const LH_HURT_DUR = 2.6; // 命が減った後の「光が弱まる + 赤いふち」の時間 (秒)
// 第70回: 攻められた時の 色寄り (光の筋・はく・点の光が 暖色から 赤へ 寄る — ふちの赤と ひとつの言葉)
const LH_WARM = new THREE.Color(0xFFD9A8);
const LH_LAMP_WARM = new THREE.Color(0xF6C9A0);
const LH_RED = new THREE.Color(0xE0452F);
// 先がうしなえる光の円錐 (頂点色で灯台から遠ざかるほど黒 = 加算合成でうしなえる)
function fadeConeGeo(radius, height, radial, hseg, topBright) {
  const g = new THREE.ConeGeometry(radius, height, radial, hseg, true);
  const pos = g.attributes.position;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const t = (pos.getY(i) + height / 2) / height; // 0 = 底 (遠い先)・1 = 頂点 (灯台側)
    const b = topBright ? Math.pow(t, 1.6) : Math.pow(1 - t, 1.4);
    col[i * 3] = b; col[i * 3 + 1] = b * 0.86; col[i * 3 + 2] = b * 0.66;
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}
{
  // 石の台座 (2 段) + 真鍮のふち
  const base = new THREE.Mesh(new THREE.CylinderGeometry(2.7, 3.2, 0.7, 8), matRock);
  base.position.y = 0.35;
  base.castShadow = true; base.receiveShadow = true;
  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.7, 0.5, 8), matRock);
  step2.position.y = 0.95;
  step2.castShadow = true;
  const trim = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.09, 6, 20), matBrass);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 1.2;
  // 細くなる石の柱 + 真鍮の帯 + 光る帯
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.65, 6.2, 8), matRock);
  col.position.y = 4.3;
  col.castShadow = true;
  const band1 = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.13, 6, 16), matBrass);
  band1.rotation.x = Math.PI / 2;
  band1.position.y = 3.3;
  const band2 = new THREE.Mesh(new THREE.TorusGeometry(1.08, 0.11, 6, 16), matBrass);
  band2.rotation.x = Math.PI / 2;
  band2.position.y = 5.4;
  const glowBandMat = new THREE.MeshStandardMaterial({ color: 0xFFE3C4, emissive: 0xF6C9A0, emissiveIntensity: 1.8, roughness: 0.4 });
  glowBandMat.userData.baseGlow = 1.8;
  lighthouseGlowMats.push(glowBandMat);
  // 第70回: 光る帯 + 屋根の檐の輪を merge (同じ材质・同じ描画のままで 灯籠の部屋に 檐が 乗る)
  const gb1 = new THREE.TorusGeometry(1.0, 0.06, 6, 18); gb1.rotateX(Math.PI / 2); gb1.translate(0, 6.5, 0);
  const gb2 = new THREE.TorusGeometry(1.42, 0.05, 6, 20); gb2.rotateX(Math.PI / 2); gb2.translate(0, 8.66, 0);
  const glowBand = new THREE.Mesh(mergeGeometries([gb1, gb2]), glowBandMat);
  // 4 本の石の支え棒 (台座が柱を支える・merge して 1 つの描画)
  const buttParts = [];
  const _ba = new THREE.Vector3();
  const _bb = new THREE.Vector3();
  const _bd = new THREE.Vector3();
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    _ba.set(Math.cos(a) * 1.95, 1.0, Math.sin(a) * 1.95);
    _bb.set(Math.cos(a) * 1.15, 3.9, Math.sin(a) * 1.15);
    _bd.copy(_bb).sub(_ba);
    const len = _bd.length();
    const g = new THREE.CylinderGeometry(0.14, 0.24, len, 5);
    const q = new THREE.Quaternion().setFromUnitVectors(_UP_Y, _bd.normalize());
    const m4 = new THREE.Matrix4().compose(
      _ba.clone().add(_bb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m4);
    buttParts.push(g);
  }
  const butts = new THREE.Mesh(mergeGeometries(buttParts), matRock);
  butts.castShadow = true;
  // 見張りデッキ (真鍮の床 + 手すり。手すりは柱と輪を merge)
  const deck = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.3, 0.16, 8), matBrassDark);
  deck.position.y = 7.45;
  deck.castShadow = true;
  const railParts = [];
  const rail = new THREE.TorusGeometry(1.42, 0.045, 6, 18);
  rail.rotateX(Math.PI / 2); rail.translate(0, 8.0, 0);
  railParts.push(rail);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const p = new THREE.CylinderGeometry(0.035, 0.05, 0.55, 5);
    p.translate(Math.cos(a) * 1.42, 7.75, Math.sin(a) * 1.42);
    railParts.push(p);
  }
  // 第70回: 石の柱に 真鍮の肋 6 本 (柱が「支えられた」影になる — 肋は 手すりと同じ 真鍮なので merge)
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    _ba.set(Math.cos(a) * 1.58, 1.25, Math.sin(a) * 1.58);
    _bb.set(Math.cos(a) * 0.84, 7.3, Math.sin(a) * 0.84);
    _bd.copy(_bb).sub(_ba);
    const len = _bd.length();
    const g = new THREE.CylinderGeometry(0.045, 0.075, len, 4);
    const q = new THREE.Quaternion().setFromUnitVectors(_UP_Y, _bd.normalize());
    const m4 = new THREE.Matrix4().compose(
      _ba.clone().add(_bb).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m4);
    railParts.push(g);
  }
  const railing = new THREE.Mesh(mergeGeometries(railParts), matBrass);
  railing.castShadow = true;
  // 灯籠の部屋: 真鍮の柱 6 本 + 面のごとに 1 枚の光る面 (発光する板)
  const postParts = [];
  const panelParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const p = new THREE.CylinderGeometry(0.06, 0.08, 1.15, 5);
    p.translate(Math.cos(a) * 1.05, 8.1, Math.sin(a) * 1.05);
    postParts.push(p);
    const fa = a + Math.PI / 6;
    const q = new THREE.BoxGeometry(0.92, 0.95, 0.05);
    q.rotateY(Math.PI / 2 - fa);
    q.translate(Math.cos(fa) * 0.95, 8.1, Math.sin(fa) * 0.95);
    panelParts.push(q);
  }
  // 第117回 (I22): 石の柱の 点る 窓 — どの 角度からでも 「光の 入った 塔」で 読める。
  //   灯籠の部屋と 同じ 材质なので panels の mesh に merge (draw call +0)
  for (let i = 0; i < 3; i++) {
    const wy = 2.5 + i * 1.7;
    const wr = 1.65 - 0.8 * ((wy - 1.2) / 6.2);
    for (let k = 0; k < 3; k++) {
      const wa = (k / 3) * Math.PI * 2 + i * 0.5 + 0.35;
      const q = new THREE.BoxGeometry(0.34, 0.5, 0.06);
      q.rotateY(Math.PI / 2 - wa);
      q.translate(Math.cos(wa) * (wr * 0.99), wy, Math.sin(wa) * (wr * 0.99));
      panelParts.push(q);
    }
  }
  const posts = new THREE.Mesh(mergeGeometries(postParts), matBrass);
  // 第55回: baseGlow 1.5→1.7 で 線形輝度 ~1.08 (閾値 1.0 を 超える) に。
  // 灯籠の部屋の 光る面 6 枚がブルームに 載って「灯台の lamp が 光る」が 目に見える。
  // (呼吸の 正弦の 谷では 一瞬 閾値を 下回るが、0.27 Hz の ゆるい 脈動として 見える。)
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xFFE9D2, emissive: 0xF6C9A0, emissiveIntensity: 1.7, roughness: 0.5, side: THREE.DoubleSide });
  panelMat.userData.baseGlow = 1.7;
  lighthouseGlowMats.push(panelMat);
  const panels = new THREE.Mesh(mergeGeometries(panelParts), panelMat);
  // 屋根 (6 角の錐) + 頂の針 + 光る頂石
  const roof = new THREE.Mesh(new THREE.ConeGeometry(1.35, 1.05, 6), matBrassDark);
  roof.position.y = 9.15;
  roof.castShadow = true;
  const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.1, 0.5, 5), matBrass);
  spire.position.y = 9.85;
  const finialMat = new THREE.MeshStandardMaterial({ color: 0xFFE9D2, emissive: 0xF6C9A0, emissiveIntensity: 2.0, roughness: 0.3 });
  finialMat.userData.baseGlow = 2.0;
  lighthouseGlowMats.push(finialMat);
  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), finialMat);
  finial.position.y = 10.2;
  // 水晶の房 (発光)
  const crystalMat = new THREE.MeshStandardMaterial({
    color: 0xFFE3C4, emissive: 0xF6C9A0, emissiveIntensity: 2.6, roughness: 0.25, metalness: 0.1,
  });
  const big = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), crystalMat);
  big.position.y = 10.6;
  big.scale.y = 1.6;
  lighthouseCrystals.push(big);
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.4, 0), crystalMat);
    s.position.set(Math.cos(a) * 0.62, 9.7, Math.sin(a) * 0.62);
    s.scale.y = 1.5;
    lighthouseCrystals.push(s);
  }
  // 第117回 (I22): 顶上の 水晶の 槍 — 房の 上へ 背の ば 伸びる 剪定 (どの島からでも 灯台の 背が 読める)
  const spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), crystalMat);
  spireCrystal.position.y = 12.3;
  spireCrystal.scale.y = 3.4;
  lighthouseCrystals.push(spireCrystal);
  // 第70回: 柱の 水晶の脈 (灯台が「水晶で育った」物を 柱の 中から 見せる — 房と同じ材质で 一緒に 脈動)
  const veinParts = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.5;
    const vy = 2.0 + i * 0.85;
    const vr = 1.65 - ((vy - 1.2) / 6.2) * 0.8;
    const g = new THREE.OctahedronGeometry(0.16 + (i % 3) * 0.06, 0);
    g.scale(1, 1.8, 1);
    g.rotateY(a);
    g.translate(Math.cos(a) * (vr * 0.92), vy, Math.sin(a) * (vr * 0.92));
    veinParts.push(g);
  }
  const veins = new THREE.Mesh(mergeGeometries(veinParts), crystalMat);
  lighthouse.add(veins);
  // 回る光: 横の光の筋 2 本 (灯台から遠ざかるほどうしなえる)
  beamPivot = new THREE.Group();
  beamPivot.position.y = 10.6;
  lhBeamMat = new THREE.MeshBasicMaterial({
    color: 0xFFD9A8, transparent: true, opacity: 0.4, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  for (const s of [1, -1]) {
    const beam = new THREE.Mesh(fadeConeGeo(1.7, 26, 12, 6, true), lhBeamMat);
    beam.rotation.z = s * Math.PI / 2;
    beam.position.x = s * 14;
    beamPivot.add(beam);
  }
  // 下りる探光: 雲の海へ向けて回す光の筋 (雲の海を照らす) + 当たる所のやわらかい光
  searchPivot = new THREE.Group();
  searchPivot.position.y = 10.6;
  const arm = new THREE.Group();
  arm.rotation.z = -0.7; // 光の筋を下へ向ける
  lhSearchMat = new THREE.MeshBasicMaterial({
    color: 0xFFD9A8, transparent: true, opacity: 0.34, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const searchGeo = fadeConeGeo(3.2, 56, 12, 6, true);
  const search = new THREE.Mesh(searchGeo, lhSearchMat);
  search.rotation.z = Math.PI / 2;
  search.position.x = 28;
  arm.add(search);
  lhSearchArms.push(arm);
  // 第117回 (I22): 池の sprite (腕の x=52・世界 y ≈ −23)は 雲の海の 土台 (−20)
  //   の 下で 見えなかった。海面に 座る 光の 面は updateWorld で 筋と 一緒に 置く
  searchPivot.add(arm);
  // 第70回: 向かい側の 探光 2 本目 (雲の海が 交互に 照らされる — 面は 共有geometryで 描画は +1)
  const arm2Outer = new THREE.Group();
  arm2Outer.rotation.y = Math.PI;
  const arm2 = new THREE.Group();
  arm2.rotation.z = -0.7;
  arm2Outer.add(arm2);
  const search2 = new THREE.Mesh(searchGeo, lhSearchMat);
  search2.rotation.z = Math.PI / 2;
  search2.position.x = 28;
  arm2.add(search2);
  lhSearchArms.push(arm2);
  searchPivot.add(arm2Outer);
  // 縦の光の柱 (どの島からでも灯台の位置が分かる目印)
  lhColumnMat = new THREE.MeshBasicMaterial({
    color: 0xFFD9A8, transparent: true, opacity: 0.22, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  // 第117回 (I22): 光の柱を 高く (頂 ~35) — どの島からでも 灯台の 位置が 読める
  const column = new THREE.Mesh(fadeConeGeo(1.0, 26, 10, 1, false), lhColumnMat);
  column.position.y = 21.6;
  // 命が減ると光る赤いふち (普段は invisible。攻められた時だけやわらかく脈動)
  const rimParts = [];
  const r1 = new THREE.TorusGeometry(1.5, 0.07, 6, 20); r1.rotateX(Math.PI / 2); r1.translate(0, 7.5, 0);
  const r2 = new THREE.TorusGeometry(1.15, 0.06, 6, 18); r2.rotateX(Math.PI / 2); r2.translate(0, 9.0, 0);
  const r3 = new THREE.TorusGeometry(0.95, 0.05, 6, 16); r3.rotateX(Math.PI / 2); r3.translate(0, 10.6, 0);
  // 第117回 (I22): 台座の ふちにも 赤い 輪 — 遠い島からでも 「攻められた」が 読める
  const r4 = new THREE.TorusGeometry(2.45, 0.08, 6, 22); r4.rotateX(Math.PI / 2); r4.translate(0, 1.35, 0);
  rimParts.push(r1, r2, r3, r4);
  lhRimMat = new THREE.MeshBasicMaterial({
    color: 0xE0452F, transparent: true, opacity: 0,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  lhRim = new THREE.Mesh(mergeGeometries(rimParts), lhRimMat);
  lhRim.visible = false;
  const lampLight = new THREE.PointLight(0xF6C9A0, 30, 26, 1.8);
  lampLight.position.y = 10.6;
  lighthouseLamp = lampLight;
  // 第70回: 顶上の はく (sprite・どの角度からでも 灯が 点の光として 読める — どの島からでも)
  lhHaloMat = new THREE.SpriteMaterial({
    map: makeGlowTexture(), color: 0xFFD9A8, blending: THREE.AdditiveBlending,
    depthWrite: false, transparent: true, opacity: 0.3, fog: false,
  });
  const halo = new THREE.Sprite(lhHaloMat);
  halo.position.y = 10.6;
  halo.scale.set(9, 9, 1);
  lighthouse.add(halo);
  lighthouse.add(base, step2, trim, col, band1, band2, glowBand, butts, deck, railing,
    posts, panels, roof, spire, finial, big, beamPivot, searchPivot, column, lhRim, lampLight);
  for (const c of lighthouseCrystals) if (c !== big) lighthouse.add(c);
  // 光のたまり (第41回): 灯台の足もとに 大きな 暖かい 光を ぬける
  const lhPool = new THREE.Mesh(new THREE.CircleGeometry(4.6, 28), matPool);
  lhPool.rotation.x = -Math.PI / 2;
  lhPool.position.y = 0.05;
  lighthouse.add(lhPool);
  scene.add(lighthouse);
  // 第117回 (I22): 探光の 池 — 海面に 座る horizontal の 光の 面 2 枚。
  //   updateWorld で 筋の 海との 交わりに 追う (筋が 走って 海を 照らす・池が ともに 動く)
  lhSeaPoolMat = new THREE.MeshBasicMaterial({
    map: makeGlowTexture(), color: 0xFFD9A8, transparent: true, opacity: 0.28,
    blending: THREE.AdditiveBlending, depthWrite: false, fog: false,
  });
  for (let i = 0; i < 2; i++) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(1, 24), lhSeaPoolMat);
    disc.rotation.x = -Math.PI / 2;
    disc.scale.set(13, 13, 1);
    disc.position.y = LH_SEA_Y; // 最初の 1 フレームの 初期値 (そのあと updateWorld で 追う)
    scene.add(disc);
    lhSeaPools.push(disc);
  }
}
// 灯台は道の終わりに置く (ステージ切りかえで差し替え)
function placeLighthouse(route) {
  const p = route.waypoints[route.waypoints.length - 1];
  lighthouse.position.set(p.x + 1.5, p.y - 0.1, p.z - 1.5);
}
placeLighthouse(ROUTE_A);

// 勝ちの光 (第38回・I38): 灯台の顶上から 大きく広がる光。
// 光の粒 (sprite) 1 + 広がる輪 2 つ。普段は invisible (draw call に影響しない)。
// 点滅の決まり: 0.8 秒かけて上がり・ゆっくり戻す (画面全体の急な点滅ではない)。
let victoryFx = null; // { t } — victory() で 立てる
const victoryFxGrp = new THREE.Group();
victoryFxGrp.position.y = 10.6;
victoryFxGrp.visible = false;
const victoryGlowMat = new THREE.SpriteMaterial({
  map: makeGlowTexture(), color: 0xFFD9A8, blending: THREE.AdditiveBlending,
  depthWrite: false, transparent: true, opacity: 0, fog: false,
});
const victoryGlow = new THREE.Sprite(victoryGlowMat);
victoryGlow.scale.set(6, 6, 1);
victoryFxGrp.add(victoryGlow);
const victoryRings = [];
// 第86回: 輪を 3 つに — 3つ目 は もっと 大きく ゆっくり (雲の海 まで 走る)。収束は 7 秒の 中 (1.8 + 5.0 = 6.8)。
const victoryRingDefs = [
  { delay: 0, dur: 4.2, maxR: 46, peak: 0.4 },
  { delay: 0.9, dur: 4.2, maxR: 46, peak: 0.4 },
  { delay: 1.8, dur: 5.0, maxR: 66, peak: 0.3 },
];
for (const def of victoryRingDefs) {
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.88, 1.0, 48),
    new THREE.MeshBasicMaterial({
      color: 0xF6C9A0, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
      side: THREE.DoubleSide, fog: false,
    }));
  ring.rotation.x = -Math.PI / 2;
  ring.userData.def = def;
  victoryFxGrp.add(ring);
  victoryRings.push(ring);
}
lighthouse.add(victoryFxGrp);
// 雲の海を 走る 光の輪 (第91回・I42): 海の高さの 大きい 水平の輪 — 灯台から 半径 150 まで
//   6 秒かけて 走り抜ける。光が 「雲の海に 届く」が 画の 下まで 読める (加算合成・見えていない時 draw call 0)。
const victorySeaMat = new THREE.MeshBasicMaterial({
  color: 0xF08A4B, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false,
  side: THREE.DoubleSide, fog: false,
});
const victorySeaRing = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 72), victorySeaMat);
victorySeaRing.rotation.x = -Math.PI / 2;
victorySeaRing.visible = false;
scene.add(victorySeaRing);
// 残響の輪 (第136回・I42 3周目): 1.1 秒遅れて 第二个の 小さく うすい 桃の 輪 —
//   海の光が 「一本の 線」で なく 「波」として 読める (見えていない時 draw call 0)。
const victorySeaMat2 = new THREE.MeshBasicMaterial({
  color: 0xF6C9A0, transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false,
  side: THREE.DoubleSide, fog: false,
});
const victorySeaRing2 = new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 72), victorySeaMat2);
victorySeaRing2.rotation.x = -Math.PI / 2;
victorySeaRing2.visible = false;
scene.add(victorySeaRing2);
function hideVictoryFx() {
  victoryFx = null;
  victoryFxGrp.visible = false;
  victoryGlowMat.opacity = 0;
  for (const r of victoryRings) r.material.opacity = 0;
  victorySeaRing.visible = false; // 雲の海の輪も 片付ける (第91回)
  victorySeaMat.opacity = 0;
  victorySeaRing2.visible = false; // 残響の輪も 片付ける (第136回)
  victorySeaMat2.opacity = 0;
}

// ---------- 置き場 ----------
const slots = [];
const slotPadGeo = new THREE.CylinderGeometry(0.95, 1.1, 0.22, 8);
const slotRingGeo = new THREE.RingGeometry(0.62, 0.8, 24);
function makeSlotRing(x, y, z, group) {
  const ring = new THREE.Mesh(slotRingGeo, new THREE.MeshBasicMaterial({
    color: 0xF6C9A0, transparent: true, opacity: 0.3, side: THREE.DoubleSide, depthWrite: false,
  }));
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(x, y + 0.13, z);
  group.add(ring);
  return ring;
}
function buildSlotPads(list, parts, samples) {
  for (let i = 0; i < list.length; i++) {
    const [x, y, z] = list[i];
    // 第133回 (I39・3周目): 台の 上面を ふちの trimming と 同じ 明るい 石に —
    // 暗い 敷石の ままだと 置き場が 草の なかに 「穴」に 読めて いた。
    pushPart('edge', slotPadGeo.clone(), partMatrix(x, y, z), parts);
    // 真鍮のふち (第41回): 草のなかに 埋もれない よう 台の輪郭を  metal で 示す
    const rim = new THREE.TorusGeometry(1.02, 0.055, 6, 24);
    rim.rotateX(Math.PI / 2);
    pushPart('brass', rim, partMatrix(x, y + 0.1, z), parts);
    // 小さな灯 (第41回): 置き場を 示す 印 + 光のたまり。
    // 向きは 道の中心から 離す側 (道の上に 灯を 立たせない)
    let a = i * 2.4 + 0.7;
    if (samples) {
      let bd = Infinity, bx = x, bz = z;
      for (const s of samples) {
        const dx = s.x - x, dz = s.z - z;
        const d = dx * dx + dz * dz;
        if (d < bd) { bd = d; bx = s.x; bz = s.z; }
      }
      a = Math.atan2(z - bz, x - bx);
    }
    const lx = x + Math.cos(a) * 1.35, lz = z + Math.sin(a) * 1.35;
    const post = new THREE.CylinderGeometry(0.05, 0.07, 0.8, 5);
    pushPart('brass', post, partMatrix(lx, y + 0.35, lz), parts);
    const orb = new THREE.SphereGeometry(0.12, 8, 8);
    pushPart('glow', orb, partMatrix(lx, y + 0.8, lz), parts);
    pushPart('pool', poolGeo, partMatrix(x, y + 0.13, z, -Math.PI / 2, 0, 0, 1.7, 1.7, 1), parts);
  }
}
// 置き場の輪はマップごとに作り直す (applyMap がリストと輪の配列で差し替える)
function buildSlots(list, rings) {
  slots.length = 0;
  for (let i = 0; i < list.length; i++) {
    const [x, y, z] = list[i];
    slots.push({ pos: new THREE.Vector3(x, y + 0.11, z), ring: rings[i], tower: null });
  }
}
buildSlotPads(SLOT_POS, mergedParts, samplesA);
const slotRingsA = SLOT_POS.map(([x, y, z]) => makeSlotRing(x, y, z, worldAGrp));
buildSlots(SLOT_POS, slotRingsA);

// 第108回 (I13 3周目): 選びの輪と範囲の輪のふち — ふちの溶ける放射の帯の模様。
// 範囲の輪のふちは RingGeometry(0.985, 1.0) の 毛細線 (幅 0.015) で、dist 55 では
// 1 px 未満で「届く範囲」が 絵から 読めていなかった (第100回・第105回・第106回の
// 「細い 線は 遊ぶ 距離で 見えない」と 同じ 言葉)。選びの輪も 両ふちの 硬い 平らな 輪。
// どちらも 放射グラデーションの 帯にする (第106回の glowBandTex と 第103回の 滝の
// マスクの 言葉): 範囲の輪のふち内側は 溶けて 峰 0.985 (真の範囲の位置) で 一番
// 明るく・外ふちは 0 へ (ふち = 傷の半径の 読み方を 保つ)・選びの輪は 帯の 真ん中
// (0.89) を 峰に 両側 対称。RingGeometry の UV は 平面写像 (vertex / outerRadius)
// なので 模様の 放射の 位置が そのまま 輪帯に 載る (第106回に vendored three の
// ソースで 確かめた)。三角形と draw call は 不変 (輪ごとの mesh は 1 本のまま)。
function makeRadialBandTexture(stops) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  for (const [p, a] of stops) grad.addColorStop(p, `rgba(255,255,255,${a})`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const selBandTex = makeRadialBandTexture([[0, 0], [0.75, 0], [0.89, 1], [1, 0]]);
const rangeBandTex = makeRadialBandTexture([[0, 0], [0.79, 0], [0.88, 0.3], [0.95, 0.85], [0.985, 1], [1, 0]]);

// 選んだ置き場を示す光る輪 (加算合成の HDR・ブルームに載る・選んでいる所だけ従う)
const selGlow = new THREE.Mesh(
  new THREE.RingGeometry(0.8, 1.02, 36),
  new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false, map: selBandTex,
  })
);
selGlow.material.color.setRGB(1.7, 1.15, 0.7); // 桃橙の HDR (閾値 1.0 を超えてやわらかく光る)
selGlow.rotation.x = -Math.PI / 2;
selGlow.visible = false;
scene.add(selGlow);

// 選んだ置き場に塔がある時、その届く範囲の輪を地面に出す (範囲は level で変わる)
const rangeRingMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false, map: rangeBandTex,
});
rangeRingMat.color.setRGB(1.5, 1.05, 0.65);
const rangeFillMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0.05, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
rangeFillMat.color.setRGB(1.2, 0.9, 0.6);
const rangeRing = new THREE.Group();
// 第108回: 毛細線のふち → 幅のある 光の 帯 (inner 0.80 → 帯の幅 0.20 × 範囲
// ≈ 1.4 ワールド単位 → dist 55 で 約 20 px の 帯)。峰 0.985 で ふちが 真の範囲を 指す。
const rangeEdge = new THREE.Mesh(new THREE.RingGeometry(0.8, 1.0, 72), rangeRingMat);
rangeEdge.rotation.x = -Math.PI / 2;
const rangeFill = new THREE.Mesh(new THREE.CircleGeometry(0.995, 48), rangeFillMat);
rangeFill.rotation.x = -Math.PI / 2;
rangeRing.add(rangeEdge, rangeFill);
rangeRing.visible = false;
scene.add(rangeRing);

// ねらいの印 (第89回・I40 2周目): 選んだ塔が 今狙っている敵の 所に 付く小さい輪。
// 狙い方 (T) を 切りかえた時、印が 別の敵へ 移えるので「どの狙い方か」が
// 数字ではなく 動きで 読める。加算合成の 桃橙 (選びの輪と同じ言葉・HDR で
// やわらかく光る)。塔の 計算 (pickTarget・撃つ間隔・傷) は 変えない — 見せるだけ。
const aimMarkMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
aimMarkMat.color.setRGB(1.5, 1.02, 0.62); // 桃橙の HDR (閾値 1.0 を超えて やわらかく光る)
const aimMark = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.64, 28), aimMarkMat);
aimMark.rotation.x = -Math.PI / 2;
aimMark.visible = false;
scene.add(aimMark);
let aimMarkFade = 0;   // 見え (0..1 へ 滑らかに 寄る)
let aimMarkTgt = null; // 今 印が 付いている敵

// 第134回 (I40・3周目): ねらいの印を 狙い方ごとに 変える — 「なぜ この敵か」が
// 板の数字ではなく 世界で 読めるように。
//   first: 桃橙の輪 (第89回のまま)
//   strong: hotter な 金の輪 + 輪の内の ひし の核 (「一番強い核」)
//   near: 冷たい 青の輪 + 輪から 外へ 広がる ping の輪 (「近い」の 測距)
// 色は 5色の組み (桃橙・夕焼け橙・夜明けの青) の HDR 変奏で、どの mode でも
// ブルームの閾値 1.0 を超えて やわらかく光る。核と ping の輪は それぞれの
// mode の時だけ 見える (隠れている間 draw call +0・見える時も +1 のみ)。
// 切りかえの時は 色が 即切りかえで なく なめらかに 寄る (表示は全部滑らか)。
const AIM_MARK_COLORS = {
  first: new THREE.Color().setRGB(1.5, 1.02, 0.62),  // 桃橙 (従来どおり)
  strong: new THREE.Color().setRGB(1.8, 1.3, 0.58), // hotter な 金 (夕焼け橙を 明るく)
  near: new THREE.Color().setRGB(0.7, 1.02, 1.6),   // 夜明けの青を 明るくした 冷たい 色
};
const aimMarkCol = AIM_MARK_COLORS.first.clone(); // 印の 今の色 (mode の色へ 滑らかに 寄る)
const aimMarkCoreMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
aimMarkCoreMat.color.copy(AIM_MARK_COLORS.first);
const aimMarkCore = new THREE.Mesh(new THREE.CircleGeometry(0.2, 4), aimMarkCoreMat);
aimMarkCore.rotation.x = -Math.PI / 2;
aimMarkCore.visible = false;
scene.add(aimMarkCore);
const aimMarkPingMat = new THREE.MeshBasicMaterial({
  transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
aimMarkPingMat.color.copy(AIM_MARK_COLORS.first);
const aimMarkPing = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.7, 28), aimMarkPingMat);
aimMarkPing.rotation.x = -Math.PI / 2;
aimMarkPing.visible = false;
scene.add(aimMarkPing);
let aimMarkMode = 'first'; // 印が 今 示している 狙い方 (塔の無い時は 前の mode を 保つ)

// 第61回 (置き場の選び方と売る・2周目): 選びかえの動きと なめらかな 範囲の輪。
// 選び方が 動いた時 (Tab / クリック) に 光る輪が 少しはねて 立つ (0.34 秒の
// easeOutBack・第60回の 育つ 輪の scale-in と 同じ 言葉)。範囲の輪は 瞬間移動
// せず 目標の半径へ 滑らかに 寄るので、「今どこを選んでいるか」と「この塔の
// 届く範囲」が 動きとして 読める。遊びの計算 (塔・お金・売る戻り)は 変えない。
let selPopT = -10;     // 選び方が 替わった elapsed の時刻
let lastSelSlot = -2;  // 前の帧の selectedSlot (-2 = 未初期化)
let rangeCur = 0;      // 範囲の輪の 今の半径 (目標へ 滑らかに 寄る)
let rangeFade = 0;     // 範囲の輪の 見え (0..1へ 滑らかに 寄る)

// ---------- ステージ 3 の地図 (回 26・回 119 で 作り直し): 島 8 個・長い道・空の道 2 本・置き場 16 ----------
const partsB = { grass: [], dirt: [], rock: [], wood: [], stone: [], brass: [], glow: [], edge: [], cloth: [], pool: [], halo: [] };
const ISLANDS_B = [
  { x: -67.6, y: 0, z: 23.4, r: 6.5 },   // 雲の門の島 (南西)
  { x: -49.4, y: 1, z: 13.0, r: 6.5 },
  { x: -33.8, y: 2, z: 0.0, r: 7.2 },
  { x: -18.2, y: 3, z: -10.4, r: 6.5 },  // 北西
  { x: 0.0, y: 4, z: -15.6, r: 6.5 },    // 北 — hairpin の島
  { x: 13.0, y: 4.5, z: -5.2, r: 6.5 },  // 戻り (南東)
  { x: 20.8, y: 5, z: 10.4, r: 7.2 },    // 南
  { x: 44.2, y: 5.5, z: 13.0, r: 8.5 },  // 灯台の島 (南東)
];
const ISLAND_SEEDS_B = [51, 62, 73, 84, 95, 106, 117, 128];
for (let i = 0; i < ISLANDS_B.length; i++) {
  const it = ISLANDS_B[i];
  makeIsland(it.x, it.y, it.z, it.r, ISLAND_SEEDS_B[i], partsB);
}
buildPathParts(ROUTE_B, partsB, 17, SLOT_POS_B, new Set([26, 27])); // 第144回: 灯台の島への 橋は 石の橋
buildAerialRingParts(AERIAL_B, partsB);
buildSlotPads(SLOT_POS_B, partsB, samplesB);
// 滝 3 と雲の粒 (worldB に)
addWaterfall(ISLANDS_B[1], -1.9, 2.1, 505, worldBGrp, waterfallsB);
addWaterfall(ISLANDS_B[3], 1.4, 2.3, 606, worldBGrp, waterfallsB);
addWaterfall(ISLANDS_B[6], -2.4, 2.5, 707, worldBGrp, waterfallsB);
buildFoamMesh(waterfallsB, worldBGrp);
const mistB = makeMistPoints(waterfallsB, worldBGrp); // 第124回: 霧は マップごとに 1 Points
addPuffCluster(-49.4, -3, 13.0, 1.5, worldBGrp);
addPuffCluster(-18.2, -2, -10.4, 1.7, worldBGrp);
addPuffCluster(20.8, -1, 10.4, 1.5, worldBGrp);
addPuffCluster(13.0, -8, -5.2, 2.3, worldBGrp);
const slotRingsB = SLOT_POS_B.map(([x, y, z]) => makeSlotRing(x, y, z, worldBGrp));

// ---------- ステージ 2 の地図 (回 71・回 118 で 作り直し): 島 7 個・道が途中で 2 本に分かれる・鳥の空の道 1 本・置き場 14 ----------
// 並びはマップ A でも 前のマップ C でも 違う 円弧: 門の島 (南西) → 分かれの島 →
// 北は 長い 回り道 (北の島 A → 北の島 B の 2 つを 通る)・南は 短い 近道 (南の島 1 つ)
// → 合わせの島 → 灯台の島 (東)。前の C は 左右対称の 直線 + 飾りの島 だったのが、
// この C は 非対称の 弧 — 「どっちに 分かれるか」が 本当の 選択になる。
// 敵は 分かれの島で 北か南を  randomly 選ぶ (groundRoutes)。鳥は 上の空の道 1 本を 通る。
const partsC = { grass: [], dirt: [], rock: [], wood: [], stone: [], brass: [], glow: [], edge: [], cloth: [], pool: [], halo: [] };
const ISLANDS_C = [
  { x: -33, y: 0, z: 4, r: 5.5 },    // 雲の門の島 (南西)
  { x: -18, y: 1, z: 0, r: 5.5 },    // 分かれの島 (ここで道が 2 本に分かれる)
  { x: -7, y: 2, z: -10, r: 4.5 },   // 北の島 A (回り道の 1 つ目)
  { x: 6, y: 2.5, z: -13, r: 4.5 },  // 北の島 B (回り道の 2 つ目)
  { x: -5, y: 1.5, z: 7, r: 5 },     // 南の島 (近道)
  { x: 14, y: 3, z: -1, r: 5.5 },    // 合わせの島 (ここで道が  again 合う)
  { x: 28, y: 3.5, z: 0, r: 6.5 },   // 灯台の島 (東)
];
const ISLAND_SEEDS_C = [121, 132, 143, 154, 165, 176, 187];
for (let i = 0; i < ISLANDS_C.length; i++) {
  const it = ISLANDS_C[i];
  makeIsland(it.x, it.y, it.z, it.r, ISLAND_SEEDS_C[i], partsC);
}

// ---------- 第96回 (I02 3周目): 流れる 雲の カード ----------
// 雲の海は 土台 + 水平の 層 3 枚 だったため、遊ぶカメラ (下を 向く) では
// 「牛乳の 一面上に 島が 浮く」に 読めていた。海と 島 の あいだに 柔らかい
// 雲の カード (InstancedMesh・draw call +1) を 流す — ゆっくり 回り + ゆるく
// 上下に、光を 受ける (standard 材質 + emissive)。カードは 遊びの 面より
// 必ず 下 (y −16.5〜−6.5) に 置き、3 地図の 島の ふとりの 外を 避けるので
// 道と 敵を 隠さない (ART: 粒は 道と 敵を 隠さない量)。
const DRIFT_N = 42;
const driftDefs = [];
{
  const rng = mulberry32(960124);
  const avoid = [...islands, ...ISLANDS_B, ...ISLANDS_C];
  let guard = 0;
  while (driftDefs.length < DRIFT_N && guard++ < 6000) {
    const a = rng() * Math.PI * 2;
    const rad = 46 + rng() * 296;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    let ok = true;
    for (const it of avoid) {
      const dx = x - it.x, dz = z - it.z;
      if (dx * dx + dz * dz < (it.r + 7) * (it.r + 7)) { ok = false; break; }
    }
    if (!ok) continue;
    driftDefs.push({
      a, rad, x, z,
      y: -16.5 + rng() * 10, // −16.5〜−6.5 (雲の海と 島の 底の あいだ)
      w: 26 + rng() * 38,
      rot0: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.03,
      om: (rng() < 0.5 ? -1 : 1) * (0.004 + rng() * 0.007), // 1 周 15〜26 分 の ごく ゆっくり
      ph: rng() * Math.PI * 2,
    });
  }
}
const driftGeo = new THREE.PlaneGeometry(1, 1);
driftGeo.rotateX(-Math.PI / 2); // 水平に 伏せる (上を 向く・太陽を 受ける)
const driftMat = new THREE.MeshStandardMaterial({
  map: SEA_SETS[0].drift, transparent: true, depthWrite: false,
  roughness: 1, metalness: 0,
  emissive: 0xE8A860, emissiveIntensity: 0.10,
  side: THREE.DoubleSide,
});
const cloudDrift = new THREE.InstancedMesh(driftGeo, driftMat, DRIFT_N);
cloudDrift.count = driftDefs.length;
cloudDrift.frustumCulled = false;
cloudDrift.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
scene.add(cloudDrift);
const _driftM = new THREE.Matrix4();
const _driftQ = new THREE.Quaternion();
const _driftE = new THREE.Euler();
const _driftP = new THREE.Vector3();
const _driftS = new THREE.Vector3();
// 第142回: 影の 層の 流れ (updateWorld から 呼ぶ)。土台の 流れ (0.004/0.002)
// と 違う 向き・違う 速さ — 海に 動く 光と 影の 視差が できる。
function updateSeaShadow(t) {
  seaShadowMat.map.offset.x = t * 0.0026;
  seaShadowMat.map.offset.y = -t * 0.0014;
}
function updateCloudDrift(t) {
  for (let i = 0; i < driftDefs.length; i++) {
    const d = driftDefs[i];
    const a = d.a + t * d.om;
    const x = Math.cos(a) * d.rad, z = Math.sin(a) * d.rad;
    const y = d.y + Math.sin(t * 0.05 + d.ph) * 0.7; // ゆるく 上下に (層と 同じ 言葉)
    _driftE.set(0, d.rot0 + t * d.spin, 0);
    _driftQ.setFromEuler(_driftE);
    _driftP.set(x, y, z);
    _driftS.set(d.w, 1, d.w);
    _driftM.compose(_driftP, _driftQ, _driftS);
    cloudDrift.setMatrixAt(i, _driftM);
  }
  cloudDrift.instanceMatrix.needsUpdate = true;
}
updateCloudDrift(0);

// ---------- 第138回 (I44・3周目): 雲の海の 雲の 天端 (instanced の 低ポリ 房) ----------
// 海は 土台 + 水平の 層 3 枚の 模様 だったため、第96回の カードや 第133回の
// うねりの 二遍目を 足しても 点検の 距離では 「クリームの 一面上に 島が 浮く」
// に 読めていた — 模様は 形を 読ませない。だから 海に 本当の 形を 与える:
// 海面から 持ち上がる 雲の 天端 (InstancedMesh・draw call +1)。縦に 潰した
// 低ポリの 二十面体 + flatShading (島の 岩の 底や ゴーレムと 同じ 言葉) で、
// 面が 太陽を 受けて 「上から 光る 雲」が 形で 読める。房の 集まりを いくつか
// 出生地に 寄せて 置き、海から 育つ 積雲の 列に する。
// 高さは 遊びの 面より 必ず 下 (中心 −13.2〜−10.4・天端 ≤ −6.8) で、3 地図の
// 島の ふとりの 外 (+8) を 避ける — 道と 敵を 隠さない (ART: 粒は 道と 敵を
// 隠さない量)。霧は 距離で 洗うので、手の 届く 所の 房だけが 構造を 残す。
const SEA_PUFF_N = 96;
const seaPuffDefs = [];
{
  const rng = mulberry32(1380044);
  const avoid = [...islands, ...ISLANDS_B, ...ISLANDS_C];
  // 房の 集まり (出生地) を 先に 決めて、その 回りに 1 集まり ずつ 散らす。
  // 遊び場の 回り (50〜120) に 10 集まり・遠景の 帯 (120〜240) に 6 —
  // 遊ぶカメラの 枠の 回りに 構造が 残り、地平へ 行くほど 霧に 溶ける。
  const homes = [];
  const pushHome = (rad) => {
    const a = rng() * Math.PI * 2;
    const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
    for (const it of avoid) {
      const dx = x - it.x, dz = z - it.z;
      if (dx * dx + dz * dz < (it.r + 8) * (it.r + 8)) return false;
    }
    homes.push({ x, z });
    return true;
  };
  let guard = 0;
  while (homes.length < 10 && guard++ < 4000) pushHome(50 + rng() * 70);
  guard = 0;
  while (homes.length < 16 && guard++ < 4000) pushHome(120 + rng() * 120);
  let hi = 0;
  guard = 0;
  while (seaPuffDefs.length < SEA_PUFF_N && guard++ < 8000) {
    const home = homes[hi % homes.length];
    hi++;
    const a = rng() * Math.PI * 2;
    const rad = 6 + rng() * 26; // 集まりの 中 (出生地の 回りに 散る)
    const x = home.x + Math.cos(a) * rad, z = home.z + Math.sin(a) * rad;
    let ok = true;
    for (const it of avoid) {
      const dx = x - it.x, dz = z - it.z;
      if (dx * dx + dz * dz < (it.r + 8) * (it.r + 8)) { ok = false; break; }
    }
    // 海から 遠すぎない (地平の 霧の 帯の 手前まで)
    if (Math.hypot(x, z) > 250) ok = false;
    if (!ok) continue;
    seaPuffDefs.push({
      a: Math.atan2(z, x), rad: Math.hypot(x, z), x, z,
      y: -13.2 + rng() * 2.8, // −13.2〜−10.4 (一番上 の 層 −10 の すぐ下)
      s: 2.4 + rng() * 3.6,   // 天端の 背 (潰した 球の 半径)
      rot0: rng() * Math.PI * 2,
      spin: (rng() - 0.5) * 0.04,
      om: (rng() < 0.5 ? -1 : 1) * (0.003 + rng() * 0.005), // 1 周 20〜35 分 の ごく ゆっくり
      ph: rng() * Math.PI * 2,
      tint: 0.82 + rng() * 0.18, //  instanceごとの 明暗 (太陽を 受ける 天端の 差)
    });
  }
}
const seaPuffGeo = new THREE.IcosahedronGeometry(1, 1);
seaPuffGeo.scale(1, 0.52, 1); // 縦に 潰す (雲の 天端の 断面)
{
  // 頂点を 少し 揺らす (島の 岩の 底と 同じ 言葉)。非Indexed geometry なので
  // 同じ 位置の 重複頂点は 同じ 揺らしか に しないと 面が 割れる — 位置の
  // ハッシュで 決める (共有の 形は instance の 回転で 隠す)。
  const pos = seaPuffGeo.attributes.position;
  const hash = (x, y, z) => {
    const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719) * 43758.5453;
    return s - Math.floor(s);
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const k = 0.86 + hash(x, y, z) * 0.28;
    pos.setXYZ(i, x * k, y * k, z * k);
  }
  seaPuffGeo.computeVertexNormals();
}
const seaPuffMat = new THREE.MeshStandardMaterial({
  color: 0xF6E3C8, roughness: 1, metalness: 0,
  flatShading: true,
  emissive: 0xE8A860, emissiveIntensity: 0.06, // ブルームの 閾値の 下 (光らない雲)
});
const seaPuffs = new THREE.InstancedMesh(seaPuffGeo, seaPuffMat, seaPuffDefs.length);
seaPuffs.count = seaPuffDefs.length;
seaPuffs.frustumCulled = false;
seaPuffs.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
{
  const c = new THREE.Color();
  for (let i = 0; i < seaPuffDefs.length; i++) {
    c.setScalar(seaPuffDefs[i].tint);
    seaPuffs.setColorAt(i, c);
  }
  if (seaPuffs.instanceColor) seaPuffs.instanceColor.needsUpdate = true;
}
scene.add(seaPuffs);
// ステージごとの 光を 受ける (applySky と 起動時の 初期値が 共有する 規則)
function applySeaPuffPalette(idx) {
  const p = SKY_PALETTES[idx];
  // 地色は seaPuffLight を seaBase へ 42% 寄せて 抑える — 太陽を 正面に 受ける
  // 面が 白く 飛ばない ため (ART: 235 以上の 画素は 10% 未満)。房の 明暗は
  // instanceColor の tint と flat shading の 面で 出す。
  seaPuffMat.color.set(p.seaPuffLight).lerp(new THREE.Color(p.seaBase), 0.42);
  seaPuffMat.emissive.set(p.seaEmissive);
}
applySeaPuffPalette(0);
const _puffM = new THREE.Matrix4();
const _puffQ = new THREE.Quaternion();
const _puffE = new THREE.Euler();
const _puffP = new THREE.Vector3();
const _puffS = new THREE.Vector3();
function updateSeaPuffs(t) {
  for (let i = 0; i < seaPuffDefs.length; i++) {
    const d = seaPuffDefs[i];
    const a = d.a + t * d.om;
    const x = Math.cos(a) * d.rad, z = Math.sin(a) * d.rad;
    const y = d.y + Math.sin(t * 0.04 + d.ph) * 0.6; // ゆるく 上下に (層と 同じ 言葉)
    _puffE.set(0, d.rot0 + t * d.spin, 0);
    _puffQ.setFromEuler(_puffE);
    _puffP.set(x, y, z);
    _puffS.setScalar(d.s);
    _puffM.compose(_puffP, _puffQ, _puffS);
    seaPuffs.setMatrixAt(i, _puffM);
  }
  seaPuffs.instanceMatrix.needsUpdate = true;
}
updateSeaPuffs(0);
// 道は 4 つの区画で 作る: 共通の前言 (門→分かれ)・北の枝・南の枝・共通の後語 (合わせ→灯台)。
// 敵の経路 ROUTE_C1/C2 は これらを 繋いだ物 (前言と後語を 共有するので 門と灯台は 両経路で 同じ)。
const V3C = (x, y, z) => new THREE.Vector3(x, y, z);
const WP_C_PREFIX = [
  V3C(-37.2, 0.62, 5.2),  // 雲の門の入口 (島のふち)
  V3C(-34.6, 0.62, 3.8),
  V3C(-31.8, 0.62, 2.4),
  V3C(-29.0, 0.62, 1.4),
  V3C(-26.0, 0.95, 0.7),  // 橋: 門の島 → 分かれの島 (高低差は 橋のあいだで 上げる)
  V3C(-23.2, 1.45, 0.2),  // 橋: 島のふちに 上がる
  V3C(-20.5, 1.62, 0.1),  // 分かれの島のふち
  V3C(-17.0, 1.62, 0),
  V3C(-13.8, 1.62, 0),    // 分かれ点
];
const WP_C_NORTH = [
  V3C(-13.8, 1.62, 0),     // 分かれ点
  V3C(-11.5, 1.95, -3.5),  // 橋: 分かれの島 → 北の島 A
  V3C(-9.5, 2.35, -7.0),   // 橋: 島のふちに 上がる
  V3C(-7.0, 2.62, -9.0),   // 北の島 A (y = 島 + 0.62)
  V3C(-4.5, 2.62, -11.0),
  V3C(-1.5, 2.95, -12.0),  // 橋: 北の島 A → 北の島 B
  V3C(2.0, 3.12, -12.8),   // 橋: 島のふちに 上がる
  V3C(5.0, 3.12, -13.5),   // 北の島 B
  V3C(8.0, 3.12, -12.5),
  V3C(11.0, 3.5, -9.0),    // 橋: 北の島 B → 合わせの島
  V3C(13.5, 3.62, -4.5),   // 橋: 島のふちに 上がる
  V3C(15.0, 3.62, -1.5),   // 合わせの島
  V3C(16.0, 3.62, 0),      // 合わせ点
];
const WP_C_SOUTH = [
  V3C(-13.8, 1.62, 0),     // 分かれ点
  V3C(-11.0, 1.95, 3.0),   // 橋: 分かれの島 → 南の島
  V3C(-8.5, 2.12, 5.8),    // 橋: 島のふちに 上がる
  V3C(-5.5, 2.12, 7.0),    // 南の島 (y = 島 + 0.62)
  V3C(-2.5, 2.12, 7.5),
  V3C(0.5, 2.45, 6.0),     // 橋: 南の島 → 合わせの島 (真ん中の 谷を 越える 長い橋)
  V3C(4.5, 2.95, 4.0),
  V3C(8.5, 3.35, 2.0),
  V3C(11.5, 3.62, 0.5),    // 橋: 島のふちに 上がる
  V3C(14.0, 3.62, -0.5),   // 合わせの島
  V3C(16.0, 3.62, 0),      // 合わせ点
];
const WP_C_SUFFIX = [
  V3C(16.0, 3.62, 0),    // 合わせ点
  V3C(19.5, 3.90, 0),    // 橋: 合わせの島 → 灯台の島
  V3C(22.5, 4.12, 0),    // 橋: 島のふちに 上がる
  V3C(25.0, 4.12, 0),
  V3C(27.5, 4.12, 0),    // 灯台のまえ
];
const BR_C_PREFIX = new Set([3, 4]);     // 橋の区画 (前言: 門の島→分かれの島)
const BR_C_NORTH = new Set([0, 1, 4, 5, 8, 9]); // 北の枝の橋 (分かれ→A・A→B・B→合わせ)
const BR_C_SOUTH = new Set([0, 1, 5, 6, 7, 8]); // 南の枝の橋 (分かれ→南・南→合わせ)
const BR_C_SUFFIX = new Set([0, 1]);    // 後語の橋 (合わせ→灯台の島)
const routeCPrefix = makeRoute(WP_C_PREFIX, BR_C_PREFIX, false);
const routeCNorth = makeRoute(WP_C_NORTH, BR_C_NORTH, false);
const routeCSouth = makeRoute(WP_C_SOUTH, BR_C_SOUTH, false);
const routeCSuffix = makeRoute(WP_C_SUFFIX, BR_C_SUFFIX, false);
// 敵の経路: 前言 + 枝 + 後語 (北 1 / 南 2)。橋の区画は 繋いだあとの 番号に 直す。
function joinRoutesC(...parts) {
  const wp = [];
  for (let i = 0; i < parts.length; i++) {
    const r = parts[i];
    if (i === 0) wp.push(...r.waypoints);
    else wp.push(...r.waypoints.slice(1)); // 目の点是 前の区画の終わりと 同じなので 1つ 省く
  }
  const bridges = new Set();
  let off = 0;
  for (let i = 0; i < parts.length; i++) {
    const r = parts[i];
    // 各区画が 繋いだ道に 寄越す 区画の数 = 点の数 - 1。
    // (前の区画との 繋ぎ目の 区画は この区画の 最初の区画と 同じなので 数え直しはしない)
    const n = r.waypoints.length - 1;
    for (const b of r.bridgeSegs) bridges.add(off + b);
    off += n;
  }
  return makeRoute(wp, bridges, false);
}
const ROUTE_C1 = joinRoutesC(routeCPrefix, routeCNorth, routeCSuffix); // 北の道
const ROUTE_C2 = joinRoutesC(routeCPrefix, routeCSouth, routeCSuffix); // 南の道
// 鳥の空の道 1 本 (回 71・回 118 で 真ん中へ): 門の島の上から 2 本の枝のあいだの
// 谷 (北の島 A と 南の島 の 間)を 越えて 灯台の島へ。高い (y 6.5〜7.6) ので
// 地上の道と 交差せず、分かれの島の上を 通って 分かれ道を 見下ろす。
const AERIAL_C = [
  makeRoute([
    new THREE.Vector3(-36.0, 6.6, 4.5),
    new THREE.Vector3(-27.0, 7.0, 2.5),
    new THREE.Vector3(-18.0, 7.4, 0.0),
    new THREE.Vector3(-8.0, 7.6, -1.5),
    new THREE.Vector3(2.0, 7.6, -0.5),
    new THREE.Vector3(12.0, 7.2, -0.5),
    new THREE.Vector3(21.0, 6.8, 0.0),
    new THREE.Vector3(29.0, 6.5, 0.0),
  ], null, true),
];
// 置き場 14 (回 118): 門 2・分かれ 2・北の島 A 2・北の島 B 2・南 2・合わせ 2・灯台 2。
// y は 島の上面 (島.y + 0.5) から 0.05 だけ 上 (マップ A/B と 同じ做法)。
// 全部 道のどちらか一方から 1.2 以上 離して あり (island_test が 検査)。
const SLOT_POS_C = [
  [-35.5, 0.55, 2.2],   // 門の島 (道の外側)
  [-30.5, 0.55, 4.6],   // 門の島 (道の内側)
  [-19.5, 1.55, 2.8],   // 分かれの島 (南側)
  [-15.0, 1.55, -2.8],  // 分かれの島 (北側)
  [-9.5, 2.55, -11.5],  // 北の島 A (西ふち)
  [-4.5, 2.55, -7.5],   // 北の島 A (東)
  [3.0, 3.05, -15.0],   // 北の島 B (外ふち)
  [9.0, 3.05, -14.5],   // 北の島 B (東)
  [-7.5, 2.05, 4.5],    // 南の島 (西)
  [-2.5, 2.05, 9.5],    // 南の島 (外ふち)
  [11.5, 3.55, -3.0],   // 合わせの島 (北)
  [17.0, 3.55, -3.0],   // 合わせの島 (南東)
  [25.5, 4.05, 2.5],    // 灯台の島 (南)
  [30.5, 4.05, 2.0],    // 灯台の島 (東)
];
const samplesC1 = routeSamples(ROUTE_C1, 1.5);
const samplesC2 = routeSamples(ROUTE_C2, 1.5);
// 道の描画: 4 つの区画を 別々に 描く (前言・後語は 両経路で 共有なので 2回 描かない)。
// 分かれ点と 合わせ点には 石の広場を 置いて 継ぎ目を 隠す。
buildPathParts(routeCPrefix, partsC, 21, SLOT_POS_C);
buildPathParts(routeCNorth, partsC, 22, SLOT_POS_C);
buildPathParts(routeCSouth, partsC, 23, SLOT_POS_C);
buildPathParts(routeCSuffix, partsC, 24, SLOT_POS_C, new Set([0, 1])); // 第144回: 灯台の島への 橋は 石の橋
function addForkPlaza(x, y, z, parts) {
  const disc = new THREE.CylinderGeometry(2.0, 2.25, 0.16, 12);
  pushPart('stone', disc, partMatrix(x, y - 0.10, z), parts); // 上面は 道の床とほぼ同じ高さ
  const rim = new THREE.TorusGeometry(2.05, 0.055, 6, 24);
  rim.rotateX(Math.PI / 2);
  pushPart('brass', rim, partMatrix(x, y + 0.02, z), parts);
}
addForkPlaza(-13.8, 1.62, 0, partsC); // 分かれ点
addForkPlaza(16.0, 3.62, 0, partsC);  // 合わせ点
buildAerialRingParts(AERIAL_C, partsC);
buildSlotPads(SLOT_POS_C, partsC, samplesC1.concat(samplesC2));
// 滝 3 と雲の粒 (worldC に)。角度は 道と橋から 離れる所 (南側 = カメラ側)。
const waterfallsC = [];
addWaterfall(ISLANDS_C[1], 2.35, 2.1, 808, worldCGrp, waterfallsC);  // 分かれの島 (南西のふち)
addWaterfall(ISLANDS_C[3], 1.57, 2.1, 909, worldCGrp, waterfallsC);  // 北の島 B (南のふち)
addWaterfall(ISLANDS_C[6], 1.57, 1.7, 1010, worldCGrp, waterfallsC); // 灯台の島 (南のふち)
buildFoamMesh(waterfallsC, worldCGrp);
const mistC = makeMistPoints(waterfallsC, worldCGrp); // 第124回: 霧は マップごとに 1 Points
addPuffCluster(-33, -3, 4, 1.4, worldCGrp);
addPuffCluster(-18, -2, 0, 1.6, worldCGrp);
addPuffCluster(-7, -3, -10, 1.3, worldCGrp);
addPuffCluster(6, -3, -13, 1.3, worldCGrp);
addPuffCluster(-5, -2, 7, 1.4, worldCGrp);
addPuffCluster(14, -1, -1, 1.5, worldCGrp);
addPuffCluster(28, 0, 0, 1.7, worldCGrp);
const slotRingsC = SLOT_POS_C.map(([x, y, z]) => makeSlotRing(x, y, z, worldCGrp));
// updateWorld は 3 つの地図の滝を動かす (init 中に全部集める)
const allWaterfalls = waterfalls.concat(waterfallsB, waterfallsC);

// ---------- 小物 (第41回: 旂・灯・草の房・岩・光のたまり) ----------
// 平らに見える 上面に 陰影と 小物 を 足して 読みやすく する。全部 材質ごとの
// merge に 入るので draw call は 増やさない (cloth と pool だけ 材質ごとに 1 枚)。
function addFlagParts(x, y, z, parts, rng) {
  const h = 1.5 + rng() * 0.4;
  const pole = new THREE.CylinderGeometry(0.04, 0.06, h, 5);
  pushPart('wood', pole, partMatrix(x, y + h / 2, z), parts);
  const flag = new THREE.PlaneGeometry(0.85, 0.5);
  flag.translate(0.42, 0, 0); // 柱の 左のふちから 垂れる
  pushPart('cloth', flag, partMatrix(x, y + h - 0.32, z, 0, rng() * Math.PI * 2, 0.06), parts);
}
function addTuftParts(x, y, z, parts, rng) {
  for (let k = 0; k < 3; k++) {
    const g = new THREE.ConeGeometry(0.05 + rng() * 0.04, 0.3 + rng() * 0.25, 4);
    g.translate((rng() - 0.5) * 0.16, 0.15, (rng() - 0.5) * 0.16);
    g.rotateZ((rng() - 0.5) * 0.5);
    pushPart('grass', shadeGrassVert(g), partMatrix(x, y, z), parts);
  }
}
function addBoulderParts(x, y, z, parts, rng, s) {
  const g = new THREE.DodecahedronGeometry(s, 0);
  g.scale(1 + rng() * 0.4, 0.6 + rng() * 0.3, 1 + rng() * 0.4);
  pushPart('rock', g, partMatrix(x, y + s * 0.3, z, rng() * 3, rng() * 3, rng() * 3), parts);
}
function nearSamples(samples, x, z, r) {
  const r2 = r * r;
  for (const s of samples) {
    const dx = s.x - x, dz = s.z - z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}
function nearSlots(list, x, z, r) {
  const r2 = r * r;
  for (const [sx, , sz] of list) {
    const dx = sx - x, dz = sz - z;
    if (dx * dx + dz * dz < r2) return true;
  }
  return false;
}
// 島の上面に 小物を 散らす (道と 置き場から 離した所に だけ)
function scatterIslandProps(isl, parts, samples, slotList, seed) {
  const rng = mulberry32(seed);
  const topY = isl.y + 0.5;
  const placed = []; // 第88回: 置いた小物の位置 (重ならないように)
  const clearOf = (x, z, r) => {
    for (const p of placed) {
      const dx = p[0] - x, dz = p[1] - z;
      if (dx * dx + dz * dz < r * r) return false;
    }
    return true;
  };
  for (let k = 0; k < 40; k++) { // 草の房 (第88回: 26 → 34・第133回: 34 → 40)
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * isl.r * 0.8;
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    if (nearSamples(samples, x, z, 1.8)) continue;
    if (nearSlots(slotList, x, z, 1.9)) continue;
    addTuftParts(x, topY, z, parts, rng);
  }
  for (let k = 0; k < 2; k++) { // 草の 盛土 (第88回: 低い dome で 上面の 平らさを 壊す)
    // 道のふちと 置き場を 避ける (道から 3.0 以上・盛土の半径は 1.2 までなので
    // 道のふちより 高く 出ない)。ひとつの 場所が 詰まったら 別の 場所を 試す。
    let done = false;
    for (let t = 0; t < 4 && !done; t++) {
      const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * isl.r * 0.62;
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      if (nearSamples(samples, x, z, 3.0)) continue;
      if (nearSlots(slotList, x, z, 2.6)) continue;
      if (!clearOf(x, z, 2.2)) continue;
      const pr = 0.8 + rng() * 0.4;
      const g = new THREE.SphereGeometry(pr, 9, 6);
      g.scale(1, 0.34, 1);
      jitterRadial(g, radialNoise(rng, 0.10));
      pushPart('grass', shadeGrassVert(g), partMatrix(x, topY - 0.12, z, 0, rng() * Math.PI, 0), parts);
      placed.push([x, z]);
      done = true;
    }
  }
  {
    // 第133回 (I39・3周目): 立石 — 平らな 上面に 立つ 細い 縦の 岩。
    // 房や 積石は 遊ぶ 距離 (dist 55) では 小さすぎた。背 約 1.4 の 縦の 石が
    // 上面で 一番 小さい 「小物」として 読める 背。道のふちと 置き場を 避ける。
    for (let t = 0; t < 10; t++) {
      const a = rng() * Math.PI * 2, rr = isl.r * (0.3 + rng() * 0.4);
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      if (nearSamples(samples, x, z, 2.0)) continue;
      if (nearSlots(slotList, x, z, 1.8)) continue;
      if (!clearOf(x, z, 1.6)) continue;
      const h = 1.2 + rng() * 0.5;
      const g = new THREE.CylinderGeometry(0.16 + rng() * 0.08, 0.3 + rng() * 0.1, h, 6);
      jitterRadial(g, radialNoise(rng, 0.25));
      pushPart('rock', g, partMatrix(
        x, topY + h / 2 - 0.12, z, (rng() - 0.5) * 0.16, rng() * 3, (rng() - 0.5) * 0.16), parts);
      placed.push([x, z, 'menhir']);
      break;
    }
    // 詰まった 島 (置き場が 多い 小さい 島) の ための 二遍 — 離れさを 少し 詰める
    // (立石の 足は 半径 0.3 しか ない。道のふち 1.37・置き場のふちより 開く)
    if (!placed.some((p) => p[2] === 'menhir')) {
      for (let t = 0; t < 10; t++) {
        const a = rng() * Math.PI * 2, rr = isl.r * (0.3 + rng() * 0.42);
        const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
        if (nearSamples(samples, x, z, 1.6)) continue;
        if (nearSlots(slotList, x, z, 1.5)) continue;
        if (!clearOf(x, z, 1.2)) continue;
        const h = 1.2 + rng() * 0.5;
        const g = new THREE.CylinderGeometry(0.16 + rng() * 0.08, 0.3 + rng() * 0.1, h, 6);
        jitterRadial(g, radialNoise(rng, 0.25));
        pushPart('rock', g, partMatrix(
          x, topY + h / 2 - 0.12, z, (rng() - 0.5) * 0.16, rng() * 3, (rng() - 0.5) * 0.16), parts);
        placed.push([x, z, 'menhir']);
        break;
      }
    }
  }
  {
    // 石の 積石 (第88回: 3 個 重ねた 縦の 小物。平らな 上面に 縦の 目印を)
    for (let t = 0; t < 3; t++) {
      const a = rng() * Math.PI * 2, rr = isl.r * (0.3 + rng() * 0.4);
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      if (nearSamples(samples, x, z, 2.2)) continue;
      if (nearSlots(slotList, x, z, 1.9)) continue;
      if (!clearOf(x, z, 1.8)) continue;
      let cy = topY;
      for (let s = 0; s < 3; s++) {
        const sz = 0.34 - s * 0.09;
        const g = new THREE.DodecahedronGeometry(sz, 0);
        g.scale(1.15, 0.7, 1.15);
        pushPart('rock', g, partMatrix(
          x + (rng() - 0.5) * 0.1, cy + sz * 0.5, z + (rng() - 0.5) * 0.1,
          rng() * 3, rng() * 3, rng() * 3), parts);
        cy += sz * 0.85;
      }
      placed.push([x, z]);
      break;
    }
  }
  {
    // 島の 灯 (第88回: 草の 上に 立つ 灯と 光の たまり。道の 灯や 置き場の 灯と
    // 同じ 言葉で 上面に 光の 点 を 足す)
    for (let t = 0; t < 3; t++) {
      const a = rng() * Math.PI * 2, rr = isl.r * (0.4 + rng() * 0.35);
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      if (nearSamples(samples, x, z, 1.9)) continue;
      if (nearSlots(slotList, x, z, 1.7)) continue;
      if (!clearOf(x, z, 1.8)) continue;
      const post = new THREE.CylinderGeometry(0.05, 0.07, 0.9, 5);
      pushPart('brass', post, partMatrix(x, topY + 0.45, z), parts);
      const orb = new THREE.SphereGeometry(0.13, 8, 8);
      pushPart('glow', orb, partMatrix(x, topY + 0.95, z), parts);
      pushPart('pool', poolGeo, partMatrix(x, topY + 0.03, z, -Math.PI / 2, 0, 0, 1.15, 1.15, 1), parts);
      placed.push([x, z]);
      break;
    }
  }
  for (let k = 0; k < 3; k++) { // 岩
    const a = rng() * Math.PI * 2, rr = isl.r * (0.5 + rng() * 0.35);
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    if (nearSamples(samples, x, z, 1.6)) continue;
    if (nearSlots(slotList, x, z, 1.8)) continue;
    addBoulderParts(x, topY, z, parts, rng, 0.3 + rng() * 0.45);
  }
  {
    // 第144回 (I04・4周目): 岩の 露頭 — 大きい 岩 2〜3 個の 塊を 半分 埋めて
    // 置く。上面は 遊ぶ 距離では 小物 ひとつずつの 緑の 平面に 読めて いた。
    // 灰色の 塊が その 平らさを 壊す (道のふちと 置き場と 重ならない)。
    let done = false;
    for (let t = 0; t < 6 && !done; t++) {
      const a = rng() * Math.PI * 2, rr = isl.r * (0.35 + rng() * 0.4);
      const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
      if (nearSamples(samples, x, z, 2.4)) continue;
      if (nearSlots(slotList, x, z, 2.2)) continue;
      if (!clearOf(x, z, 2.0)) continue;
      const n = 2 + Math.floor(rng() * 2);
      for (let k = 0; k < n; k++) {
        const s = 0.45 + rng() * 0.4;
        const g = new THREE.DodecahedronGeometry(s, 0);
        g.scale(1 + rng() * 0.6, 0.6 + rng() * 0.5, 1 + rng() * 0.6);
        pushPart('rock', g, partMatrix(
          x + (rng() - 0.5) * 1.2, topY - s * 0.25, z + (rng() - 0.5) * 1.2,
          rng() * 3, rng() * 3, rng() * 3), parts);
      }
      placed.push([x, z]);
      done = true;
    }
  }
  for (let k = 0; k < 3; k++) { // 旂 (ふちの 3 本。第133回: 2 → 3 — 平らな 上面に 縦の 布)
    const a = rng() * Math.PI * 2, rr = isl.r * 0.78;
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    if (nearSamples(samples, x, z, 1.6)) continue;
    addFlagParts(x, topY, z, parts, rng);
  }
  for (let k = 0; k < 4; k++) { // ふちの岩 (第52回: 草の縁に半分うずめた岩で輪郭を割る)
    const a = rng() * Math.PI * 2, rr = isl.r * (0.84 + rng() * 0.11);
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    if (nearSamples(samples, x, z, 1.5)) continue;
    if (nearSlots(slotList, x, z, 1.6)) continue;
    const s = 0.25 + rng() * 0.3;
    const g = new THREE.DodecahedronGeometry(s, 0);
    g.scale(1.2, 0.65, 1.2);
    pushPart('rock', g, partMatrix(
      x, topY - 0.08, z, rng() * 3, rng() * 3, rng() * 3), parts);
  }
}
islands.forEach((it, i) => scatterIslandProps(it, mergedParts, samplesA, SLOT_POS, 900 + i * 13));
ISLANDS_B.forEach((it, i) => scatterIslandProps(it, partsB, samplesB, SLOT_POS_B, 950 + i * 13));
// マップ C (回 71): 小物は 2 本の道の どちらからでも 離して 置く (samples を 合わせて 渡す)
const samplesC = samplesC1.concat(samplesC2);
ISLANDS_C.forEach((it, i) => scatterIslandProps(it, partsC, samplesC, SLOT_POS_C, 970 + i * 13));

// 静的な形を材質ごとにまとめて描く (マップ A/B/C と遠景)
buildMerged(mergedParts, worldAGrp);
buildMerged(partsC, worldCGrp);
buildMerged(partsB, worldBGrp);
buildMerged(partsFar, scene);

// ---------- 手応えの数字 (第38回: ひとつの表にまとめた) ----------
// お金・塔の値段・敵の体力と速さと取り分は全部ここ。調整は tools/balance_sim.mjs
// で測ってからこの表变的てる (波の表 STAGES と命 20 はこの表の外・データ側)。
const BALANCE = {
  startMoney: 150, // 始めのお金 (RULES)
  // 塔の値段 (強化の値段は upgradeCost = 値段 × 0.9 / × 1.5)
  towerCost: { 1: 40, 2: 70, 3: 55, 4: 85 },
  // 準備の時間の長さ (秒)。第67回: HUD の 準備の bar の 分母も ここから 読む
  prepTime: 20,
  // 波の取り分 (波を抜けると増えるお金)
  waveBonus: (w) => 25 + w * 5,
  // 早く呼ぶボーナス (第51回): 準備の時間のうち 早く波を呼ぶほど 残りの秒が お金に 戻る。
  // 1.5 金/秒 (20 秒で 最大 30 金・塔 1 番安い物のおよそ 3/4)。ボスの波には 無い。
  earlyCall: (t) => Math.floor(Math.max(0, t) * 1.5),
  // 敵の体力 (wave = 今の波番号)。ステージが上がるごとに掛け算で硬くする
  // (stageMul[stage-1]: ステージ 1 は 1.0・2 は 1.35・3 は 1.8 くらい)。
  //これがないと ステージ 3 の 波 8 が ステージ 1 の 波 8 と 同じ 体力で、
  // 後のステージでも 手ごたえが 薄れる。速さは 据え置きなので 段ごとの 苦しさは 体力で 出す。
  stageMul: [1.0, 1.35, 1.8],
  hp: {
    walker: (w) => 26 + w * 6,
    heavyMul: 3.2, // 大きい歩き手 = 歩き手 × これ
    bird: (w) => 12 + w * 3,
    slime: (w) => 30 + w * 6,
    slimeSmall: (w) => 8 + w * 2,
    golem: (w) => 95 + w * 21,
    boss: 3200, // STAGES の boss.hp があればそちらが優先
  },
  // 敵の速さ ([遅い, 速い] のあいだで引く。スライムは跳ね中の平均)
  speed: {
    walker: [2.2, 2.7],
    heavyMul: 0.55, // 大きい歩き手 = 歩き手 × これ
    bird: [3.7, 4.3],
    slime: [2.0, 2.2],
    slimeSmall: [2.8, 3.2],
    golem: [0.85, 1.05],
    boss: 0.55,
    bossForm2: 0.85,
  },
  // 取り分 (倒した時のお金)
  reward: {
    walker: (w) => 8 + w,
    heavyMul: 3, // 大きい歩き手 = 歩き手 × これ
    bird: (w) => 5 + w,
    slime: (w) => 9 + w,
    slimeSmall: (w) => 3 + Math.floor(w / 2),
    golem: (w) => 26 + w * 3,
    boss: 300,
  },
};
const BALANCE_TOWER_DEFS = BALANCE.towerCost;

// ---------- 塔 ----------
// 塔の定義: 種 1 = 速く撃つ (安い・連射・単体) / 種 2 = 爆ぜる (高い・ゆっくり・当たった所の周りへ範囲傷・地上だけ)
// 種 3 = 霜の塔 (伤は小さい・当たった敵の足を半分の速さにする・霜の印が付く)
// 種 4 = 雷の塔 (弾ではなく即時の連鎖・当たった敵から jumpDist 内の敵へ次々に跳ねる・硬い敵に強い)
const TOWER_DEFS = {
  1: { name: 'ツバメ塔', cost: BALANCE_TOWER_DEFS[1], range: 8.5, rate: 0.28, dmg: 9 },
  2: { name: '爆ぜる塔', cost: BALANCE_TOWER_DEFS[2], range: 7.5, rate: 1.15, dmg: 16, splash: 2.4, groundOnly: true },
  3: { name: '霜の塔', cost: BALANCE_TOWER_DEFS[3], range: 7.0, rate: 0.8, dmg: 3, frost: true, slowDur: 1.6 },
  4: { name: '雷の塔', cost: BALANCE_TOWER_DEFS[4], range: 7.5, rate: 0.95, dmg: 11, chain: 3, jumpDist: 3.2, hardBonus: 2.2 },
};
const SLOW_FACTOR = 0.5; // 遅くする塔の足の速さ (半分の速さ・離れても slowDur 秒は戻るまで続く)
const towers = [];

// 塔の段ごとの値 (第13回): level 2 で範囲 +15%・傷 +50%・撃つ間隔 ×0.85、
// level 3 で範囲 +30%・傷 2 倍・撃つ間隔 ×0.7 (速さが上がる)。連鎖・爆発・霜も少し伸びる。
function towerStats(def, level) {
  const k = level - 1;
  return {
    range: def.range * (1 + 0.15 * k),
    dmg: def.dmg * (1 + 0.5 * k),
    rate: def.rate * (1 - 0.15 * k),
    splash: def.splash ? def.splash * (1 + 0.12 * k) : 0,
    groundOnly: def.groundOnly,
    frost: def.frost,
    slowDur: def.slowDur ? def.slowDur * (1 + 0.25 * k) : 0,
    chain: def.chain ? def.chain + k : 0,
    jumpDist: def.jumpDist ? def.jumpDist * (1 + 0.1 * k) : 0,
    hardBonus: def.hardBonus || 0,
  };
}
// 強くする値段 (段ごとに上がる): level 2 = 塔の値段の 9 割・level 3 = 1 割半
function upgradeCost(def, level) {
  return Math.round(def.cost * (level === 1 ? 0.9 : 1.5));
}
// 売る時に戻るお金 (かかった額の半分ほど: 塔の値段 + 強化代)
function sellRefund(tw) {
  return Math.floor(tw.invested * 0.5);
}

// 斜めの支え棒 (木の部材 2 点を結ぶ。島の素材「木」で塔を支える)
const _strutA = new THREE.Vector3();
const _strutB = new THREE.Vector3();
const _strutD = new THREE.Vector3();
// 支え棒は何本でも 1 つの geometry に merge する (第32回・重さ)。
// 棒 1 本 1 Mesh だと draw call と影を落とす物が増えるので、塔ごとに 1 つにまとめる (形は変えない)。
const _strutM = new THREE.Matrix4();
const _strutQ = new THREE.Quaternion();
const _strutP = new THREE.Vector3();
const _strutS = new THREE.Vector3(1, 1, 1);
function mergedStrutGeo(list, r) {
  const geos = [];
  for (const [x0, y0, z0, x1, y1, z1] of list) {
    _strutA.set(x0, y0, z0);
    _strutB.set(x1, y1, z1);
    const len = _strutA.distanceTo(_strutB);
    const g = new THREE.CylinderGeometry(r, r * 1.25, len, 5);
    _strutP.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    _strutD.copy(_strutB).sub(_strutA).normalize();
    _strutQ.setFromUnitVectors(_UP_Y, _strutD);
    _strutM.compose(_strutP, _strutQ, _strutS);
    g.applyMatrix4(_strutM);
    geos.push(g);
  }
  return mergeGeometries(geos);
}
function strutMesh(list, r, mat, cast) {
  const m = new THREE.Mesh(mergedStrutGeo(list, r), mat);
  m.castShadow = !!cast;
  return m;
}
// 帆布の旂 (短い柱 + 後ろへたれ気味に広がる三角の幕。風に揺れる)
function makePennant(h) {
  const grp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, h, 5), matBrassDark);
  pole.position.y = h / 2;
  const w = h * 0.62;
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
    0, 0, 0,  0, -w * 0.5, 0,  0, -w * 0.18, -w,
  ]), 3));
  fg.computeVertexNormals();
  const flag = new THREE.Mesh(fg, matCanvas);
  flag.position.y = h - 0.04;
  grp.add(pole, flag);
  return { grp, flag };
}

function buildTowerMesh(type) {
  const grp = new THREE.Group();
  // 石のドラム基壇 (第66回: 上に石の首根を積む + 鼓のまわりに真鍮のリベット 8 個。
  // 同じ材質の部品は geometry に merge して draw call を増やさない)。
  {
    const drum = new THREE.CylinderGeometry(0.55, 0.72, 0.7, 8);
    drum.translate(0, 0.35, 0);
    const collar = new THREE.CylinderGeometry(0.5, 0.58, 0.16, 8);
    collar.translate(0, 0.76, 0);
    const base = new THREE.Mesh(mergeGeometries([drum, collar]), matRock);
    base.castShadow = true;
    grp.add(base);
    const ringParts = [];
    const tor = new THREE.TorusGeometry(0.56, 0.07, 6, 16);
    tor.rotateX(Math.PI / 2);
    tor.translate(0, 0.72, 0);
    ringParts.push(tor);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const riv = new THREE.SphereGeometry(0.042, 5, 4);
      riv.translate(Math.cos(a) * 0.585, 0.52, Math.sin(a) * 0.585);
      ringParts.push(riv);
    }
    const ring = new THREE.Mesh(mergeGeometries(ringParts), matBrass);
    grp.add(ring);
  }
  // 木の支え棒 4 本 (島の素材「木」で石のドラムを支える。4 種の塔すべてに同じ決まり)
  // 4 本を 1 つの mesh に merge (第32回・重さ): 形は従来と同じで draw call と影を落とす物が減る。
  {
    const list = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      list.push([Math.cos(a) * 0.9, 0.02, Math.sin(a) * 0.9, Math.cos(a) * 0.6, 0.52, Math.sin(a) * 0.6]);
    }
    grp.add(strutMesh(list, 0.05, matWood, true));
  }
  // 頭の先の灯は常に閾値 1.0 を超えて光る (撃つ時は反動でさらに光る)
  const tipMat = new THREE.MeshStandardMaterial({ color: 0xFFE3C4, emissive: 0xF08A4B, emissiveIntensity: 3.0, roughness: 0.4 });
  if (type === 2) {
    // 爆ぜる塔: 枠に吊るした石の鐘 (NOTES の決まり)。撃つと鐘が後ろへ揺れる。
    const head = new THREE.Group();
    head.position.y = 0.95;
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.075, 0.8, 5), matBrassDark);
      post.position.set(s * 0.42, 0.4, 0);
      post.castShadow = true;
      head.add(post);
    }
    // 横木 + 吊り金具 2 個 (merge)。真ん中は帆布の巻き (島の素材)
    {
      const parts = [];
      const barG = new THREE.CylinderGeometry(0.05, 0.05, 1.04, 6);
      barG.rotateZ(Math.PI / 2);
      barG.translate(0, 0.8, 0);
      parts.push(barG);
      for (const s of [-1, 1]) {
        const link = new THREE.TorusGeometry(0.045, 0.014, 5, 10);
        link.translate(s * 0.14, 0.76, 0);
        parts.push(link);
      }
      const bar = new THREE.Mesh(mergeGeometries(parts), matBrass);
      head.add(bar);
      const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.26, 8), matCanvas);
      wrap.rotation.z = Math.PI / 2;
      wrap.position.y = 0.8;
      head.add(wrap);
    }
    const bellPivot = new THREE.Group();
    bellPivot.position.y = 0.76;
    const bellMat = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.3, metalness: 0.9, side: THREE.DoubleSide });
    const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.33, 0.38, 10, 1, true), bellMat);
    skirt.position.y = -0.24;
    skirt.castShadow = true;
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), bellMat);
    dome.position.y = -0.06;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.035, 6, 14), bellMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.43;
    // 鐘の口の内の核 (常に閾値 1.0 を超えて光る・撃つ時はさらに光る)
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), tipMat);
    tip.position.y = -0.34;
    bellPivot.add(skirt, dome, rim, tip);
    // 鐘の舌 (第66回: ドームの内から吊るした真鍮の棒。撃つ時は鐘と逆向きに揺れる)
    const clapper = new THREE.Group();
    {
      const rod = new THREE.CylinderGeometry(0.02, 0.012, 0.18, 5);
      rod.translate(0, -0.15, 0);
      clapper.add(new THREE.Mesh(rod, matBrassDark));
    }
    clapper.position.y = -0.06;
    bellPivot.add(clapper);
    head.add(bellPivot);
    // 木の足支え 2 本ずつ (台まで届く長い支え。木が真鍮の柱と基壇を支える)
    // 4 本を 1 つの mesh に merge (第32回・重さ)。
    {
      const list = [];
      for (const s of [-1, 1]) {
        for (const z of [0.18, -0.18]) {
          list.push([s * 0.8, -0.9, z, s * 0.44, 0.2, 0]);
        }
      }
      head.add(strutMesh(list, 0.04, matWood, true));
    }
    // 帆布の天蓋 (鐘の上に差した布の屋根。遠くから「幕を差した塔」で分かる)
    const canopy = new THREE.Mesh(new THREE.ConeGeometry(0.72, 0.3, 4), matCanvas);
    canopy.rotation.y = Math.PI / 4;
    canopy.position.y = 1.02;
    canopy.castShadow = true;
    head.add(canopy);
    // 天蓋の頂の 水晶の 冠 (第113回: 島の素材「水晶」。幕を差した塔の 頂印)。
    // 段 3 で 天蓋が 二重に なると 頂が 上がるので、冠も その上へ 乗る (applyLevelVisuals)
    const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), matIceStud);
    finial.scale.y = 1.6;
    finial.position.y = 1.2;
    head.add(finial);
    // 帆布の 垂れ飾り 2 枚 (第113回: 天蓋の 向かいの 隅から 吊るした 布。
    // 撃つ時に 広げて 揺れる — 「幕を差した塔」が 風を 受けて 読める。2 面 1 mesh)
    const streamers = new THREE.Mesh((() => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([
        0.5, 0.92, 0.5, 0.58, 0.86, 0.5, 0.52, 0.66, 0.5,
        -0.5, 0.92, -0.5, -0.42, 0.86, -0.5, -0.48, 0.66, -0.5,
      ]), 3));
      g.computeVertexNormals();
      return g;
    })(), matCanvas);
    head.add(streamers);
    grp.add(head);
    return { grp, head, tipMat, bellPivot, tip, mallet: null, clapper, canopy, streamers, finial };
  }
  if (type === 3) {
    // 霜の塔: 霜の結晶が刺さった台 (NOTES の決まり)。うす青の結晶房がゆっくり光る。
    const head = new THREE.Group();
    head.position.y = 0.95;
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0xDCEBF7, emissive: 0x9FC4E4, emissiveIntensity: 1.8,
      roughness: 0.3, metalness: 0.1, flatShading: true,
    });
    // 真ん中の結晶 (細長い八面体)
    const big = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), crystalMat);
    big.scale.y = 2.0;
    big.position.y = 0.2;
    big.castShadow = true;
    head.add(big);
    // まわりの小さな結晶 3 本 (外へ傾けて刺さった感じ)
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.5;
      const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.13, 0), crystalMat);
      s.scale.y = 1.7;
      s.position.set(Math.cos(a) * 0.24, 0.04, Math.sin(a) * 0.24);
      s.rotation.z = Math.cos(a) * 0.4;
      s.rotation.x = -Math.sin(a) * 0.4;
      head.add(s);
    }
    // 結晶を止める真鍮の首根 (種の印)
    const collar = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 14), matBrass);
    collar.rotation.x = Math.PI / 2;
    collar.position.y = -0.14;
    head.add(collar);
    // 真鍮の鉤 3 本 + 照準の腕 (第66回: 真ん中の結晶を抱え + レンズへ向かう短い腕。1 つの mesh に merge)
    {
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        const claw = new THREE.ConeGeometry(0.032, 0.15, 4);
        claw.rotateZ(-0.5);
        claw.rotateY(-a);
        claw.translate(Math.cos(a) * 0.17, 0.02, Math.sin(a) * 0.17);
        parts.push(claw);
      }
      const arm = new THREE.CylinderGeometry(0.025, 0.025, 0.22, 5);
      arm.rotateX(Math.PI / 2);
      arm.translate(0, 0.02, 0.2);
      parts.push(arm);
      const claws = new THREE.Mesh(mergeGeometries(parts), matBrass);
      claws.castShadow = true;
      head.add(claws);
    }
    // 水晶の欠片 2 個 (房の根に育った小さな結晶。1 つの mesh に merge)。
    // 第113回: parts を 取って おく — 段 3 で 冠の 結晶を この mesh に merge する
    // (mesh を 増やさずに 「結晶が 育つ」)
    const shardParts = [];
    {
      for (const [sx, sz] of [[0.3, 0.18], [-0.26, -0.2]]) {
        const sh = new THREE.OctahedronGeometry(0.06, 0);
        sh.scale(1, 1.8, 1);
        sh.translate(sx, -0.06, sz);
        shardParts.push(sh);
      }
      head.add(new THREE.Mesh(mergeGeometries(shardParts), crystalMat));
    }
    const shardMesh = head.children[head.children.length - 1];
    // 首根に巻いた帆布の帯 (島の素材「帆布」)
    {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.042, 5, 12), matCanvas);
      band.rotation.x = Math.PI / 2;
      band.position.y = -0.14;
      head.add(band);
    }
    // 木の杭 3 本 (結晶房を支える。真鍮の首根で結ばれる)。3 本を 1 つの mesh に merge (第32回・重さ)。
    {
      const list = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5;
        list.push([Math.cos(a) * 0.56, -0.34, Math.sin(a) * 0.56, Math.cos(a) * 0.2, 0.22, Math.sin(a) * 0.2]);
      }
      head.add(strutMesh(list, 0.04, matWood, true));
    }
    // 集光のレンズ (真鍮の輪 + 小さな水晶。狙う向きを向く部品)
    const lens = new THREE.Group();
    lens.position.set(0, 0.02, 0.36);
    const lensRing = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 6, 14), matBrass);
    const lensGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), crystalMat);
    lensGem.scale.y = 1.4;
    lens.add(lensRing, lensGem);
    head.add(lens);
    // 帆布の旂 (後ろの杭に差す)
    const penn = makePennant(0.5);
    penn.grp.position.set(0, 0.1, -0.34);
    head.add(penn.grp);
    grp.add(head);
    // tipBase: 霜の結晶は通常やわらかく (輝度 ~1.0 でブルームには載らない)、撃つ時だけ光る
    return { grp, head, tipMat: crystalMat, bellPivot: null, tipBase: 1.8, flag: penn.flag, lens, lensGem, bigCrystal: big, shardMesh, shardParts };
  }
  if (type === 4) {
    // 雷の塔: つちんとした柱に跳ねる輪 (NOTES の決まり)。輪は浮かんでゆっくり回り、撃つ時に広がる。
    const head = new THREE.Group();
    head.position.y = 0.95;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.3, 0.85, 6), matRock);
    pillar.position.y = 0.28;
    pillar.castShadow = true;
    head.add(pillar);
    // 柱のてっぺんの真鍮の首根 + 柱に巻く真鍮の帯 2 本 (1 つの mesh に merge)
    {
      const parts = [];
      const collarG = new THREE.TorusGeometry(0.19, 0.05, 6, 12);
      collarG.rotateX(Math.PI / 2);
      collarG.translate(0, 0.66, 0);
      parts.push(collarG);
      for (const [by, br] of [[0.18, 0.245], [0.42, 0.205]]) {
        const band = new THREE.TorusGeometry(br, 0.022, 4, 10);
        band.rotateX(Math.PI / 2);
        band.translate(0, by, 0);
        parts.push(band);
      }
      // 放電の角 2 本 (第113回: 首根から 浮かぶ輪へ 伸びる 真鍮の角。
      // 「輪が 柱に 缚られている」では なく 「輪が 柱から 電を 集める」が 読める。
      // 同材質なので merge — draw call は 増やさない)
      for (const s of [-1, 1]) {
        const horn = new THREE.ConeGeometry(0.035, 0.16, 4);
        horn.rotateZ(s * -0.45);
        horn.translate(s * 0.16, 0.78, 0);
        parts.push(horn);
      }
      head.add(new THREE.Mesh(mergeGeometries(parts), matBrass));
    }
    // 跳ねる輪: 浮かぶ真鍮の輪 + 電光の核 (閾値 1.0 を超えて常時光る・輝度 ~1.6)
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0xEAF2FF, emissive: 0xAFC8FF, emissiveIntensity: 2.0, roughness: 0.3, metalness: 0.2,
    });
    const ringGrp = new THREE.Group();
    ringGrp.position.y = 0.98;
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 18), matBrass);
    halo.rotation.x = Math.PI / 2 - 0.35; // 少し傾けて輪の开口が見えるように
    halo.castShadow = true;
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), coreMat);
    ringGrp.add(halo, core);
    head.add(ringGrp);
    // 木の支え棒 3 本 (台まで届いて石の柱を支える。ART: 島の素材)。3 本を 1 つの mesh に merge (第32回・重さ)。
    {
      const list = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.4;
        list.push([Math.cos(a) * 0.9, -0.93, Math.sin(a) * 0.9, Math.cos(a) * 0.2, 0.18, Math.sin(a) * 0.2]);
      }
      head.add(strutMesh(list, 0.045, matWood, true));
    }
    // 帆布の絶縁コイル (柱に巻いた布の輪 2 段)
    for (const [cy, cr] of [[0.1, 0.26], [0.32, 0.22]]) {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(cr, 0.05, 6, 14), matCanvas);
      coil.rotation.x = Math.PI / 2;
      coil.position.y = cy;
      head.add(coil);
    }
    // 水晶の絶縁留め 3 個 (第66回: 柱に差した小さな水晶。1 つの mesh に merge)
    {
      const parts = [];
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.9;
        const st = new THREE.OctahedronGeometry(0.05, 0);
        st.scale(1, 1.5, 1);
        st.translate(Math.cos(a) * 0.2, 0.52, Math.sin(a) * 0.2);
        parts.push(st);
      }
      head.add(new THREE.Mesh(mergeGeometries(parts), matIceStud));
    }
    // 真鍮の矢 (狙う向きを向く部品。首根の上から前へ差す。
    // 第66回: pivots グループにして 狙う向きへ傾く (pitch) + 撃つ時に少し後へ反る)
    const arrowPivot = new THREE.Group();
    arrowPivot.position.set(0, 0.66, 0);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 5), matBrass);
    arrow.rotation.x = Math.PI / 2;
    arrow.position.set(0, 0, 0.3);
    arrowPivot.add(arrow);
    head.add(arrowPivot);
    grp.add(head);
    return { grp, head, tipMat: coreMat, bellPivot: null, ringGrp, core, halo, tipBase: 2.0, arrowPivot };
  }
  // 種 1 ツバメ塔 (第66回: 管のassemblyが 軸に沿って反る + 狙う向きへ 傾く)
  const head = new THREE.Group();
  head.position.y = 0.95;
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 0.35, 6), matBrassDark);
  neck.position.y = -0.1;
  // 管の assembly (管 + 頭の先の灯)を 1 つのグループに: 撃つ時に 管の軸に沿って反り、
  // 狙う向きへ 上下に 傾ける (pitch 追跡は updateTowers)。
  const barrelGrp = new THREE.Group();
  barrelGrp.position.set(0, 0.08, 0);
  // 管 + 口の輪 (第113回): 同材質なので 1 つの mesh に merge — 輪は 管と 一緒に 反る。
  // 遊ぶ距離で 管の 先に 輪の 影が 差して 「口」が 読める。
  {
    const barrelG = new THREE.CylinderGeometry(0.08, 0.13, 0.62, 6);
    barrelG.rotateX(Math.PI / 2);
    barrelG.translate(0, 0, 0.3);
    const muzzleRing = new THREE.TorusGeometry(0.1, 0.02, 4, 8);
    muzzleRing.translate(0, 0, 0.5);
    const barrel = new THREE.Mesh(mergeGeometries([barrelG, muzzleRing]), matBrass);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), tipMat);
    tip.position.set(0, 0, 0.62);
    barrelGrp.add(barrel, tip);
  }
  head.add(neck, barrelGrp);
  // 肩の板金 2 枚 (外へ傾いた 暗い真鍮の板 — 首の肩のシルエット。1 つの mesh に merge)
  {
    const parts = [];
    for (const s of [-1, 1]) {
      const p = new THREE.BoxGeometry(0.05, 0.18, 0.24);
      p.rotateZ(s * 0.35);
      p.translate(s * 0.23, 0.04, 0);
      parts.push(p);
    }
    const yoke = new THREE.Mesh(mergeGeometries(parts), matBrassDark);
    yoke.castShadow = true;
    head.add(yoke);
  }
  // 首に巻いた 帆布 (島の素材「帆布」)
  {
    const wrap = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.3, 0.1, 8), matCanvas);
    wrap.position.y = -0.14;
    head.add(wrap);
  }
  // 燕の尾 (2 枚の羽根板)。第113回: 撃つ時に 開く — 参照を fins に 取って おく
  // (updateTowers で recoil に 従って 外へ 開く。段 3 では 羽根が 育って 大きい)
  const fins = [];
  for (const s of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.2, 0.5), matBrass);
    fin.position.set(s * 0.16, 0.12, -0.22);
    fin.rotation.y = s * 0.35;
    fin.rotation.x = -0.25;
    head.add(fin);
    fins.push({ mesh: fin, side: s, ry: s * 0.35 });
  }
  // 首の上の 水晶の 冠 (第113回: 島の素材「水晶」を 1 つ 乗せる。
  // 管の 後ろ・旂の 手前 の 空いた所に 座る。頭の向きに 従って 狙いを 導く)
  {
    const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), matIceStud);
    crest.scale.y = 1.5;
    crest.position.set(0, 0.14, -0.06);
    head.add(crest);
  }
  // 首の側の真鍮の歯車 (機械の部品。ゆっくり回る)
  const gearWrap = new THREE.Group();
  gearWrap.position.set(0.27, -0.05, 0);
  gearWrap.rotation.z = Math.PI / 2;
  const gear = new THREE.Mesh(gearGeo(0.15, 8, 0.05), matBrassDark);
  gearWrap.add(gear);
  head.add(gearWrap);
  // 頭の後ろの帆布の旂 (風にはためく。狙う向きについていく)
  const penn = makePennant(0.55);
  penn.grp.position.set(0, 0.16, -0.4);
  head.add(penn.grp);
  grp.add(head);
  return { grp, head, tipMat, bellPivot: null, flag: penn.flag, barrelGrp, fins, spinParts: [{ obj: gear, speed: 1.6 }] };
}

function placeTower(slotIdx, type) {
  type = type || 1;
  const def = TOWER_DEFS[type];
  const slot = slots[slotIdx];
  if (!slot || slot.tower || !def) return false;
  if (S.money < def.cost) {
    denyNotice(`お金が足りない (${def.name} ${def.cost} 金)`);
    return false;
  }
  S.money -= def.cost;
  const built = buildTowerMesh(type);
  built.grp.position.copy(slot.pos);
  scene.add(built.grp);
  // 第101回: 頭の先の光の はく (縦の 十字の面・加算合成)。種の色で 差し替え、
  // 段ごとに 育つ (applyLevelVisuals)。売る時は grpごと 外れる。
  const haloHost = built.tip || built.core || built.head;
  const tipHalo = new THREE.Mesh(haloCrossGeo(TOWER_HALO_SIZE[type]), matHaloTint[type]);
  if (!built.tip && !built.core) tipHalo.position.set(0, 0.25, 0); // 霜の塔: 結晶の 房の 中心
  haloHost.add(tipHalo);
  slot.tower = {
    slot: slotIdx, type, level: 1, def,
    stats: towerStats(def, 1),
    invested: def.cost, // 売るときの目安 (塔の値段 + 強化に使った値段)
    aimMode: 'first', // 狙い方 (第42回: T で 先頭/一番強い/一番近い に 切りかえる)
    cooldown: 0, recoil: 0, glowRings: [], tipHalo, tipHaloScale: 1,
    growT: 0, // 強くした時の「育つ」動作の残り秒 (第60回)
    stunT: 0, // ボスの閃光で止まる残り秒 (回 27)
    ...built,
  };
  towers.push(slot.tower);
  Snd.place(slot.pos); // 置く音 (第31回・第79回: 置き場の方向から)
  return true;
}

// ---------- 強くする (U・第13回): 段ごとに範囲・強さ・撃つ速さが上がる ----------
// 見た目は「基壇に真鍮の帯 + 光る輪」が段ごとに増え、段 3 では種の部品も育つ。
// 強くした時は光の柱と輪の効果を出す (ART: 強くした時)。
function applyLevelVisuals(tw) {
  const lvl = tw.level;
  // 基壇に真鍮の帯を足す (段ごとに 1 本ずつ。基壇の半径に合わせて巻く)
  const by = 0.16 + lvl * 0.16;
  const bandR = 0.72 - by * 0.243 + 0.03;
  // 第106回: 帯の 太さ 0.045 → 0.062 — 基壇の 帯も 遊ぶ 距離で 1 本の 輪の 線として 読める太さに
  const band = new THREE.Mesh(new THREE.TorusGeometry(bandR, 0.062, 6, 16), matBrass);
  band.rotation.x = Math.PI / 2;
  band.position.y = by;
  band.castShadow = true;
  tw.grp.add(band);
  // 光る輪 (加算合成の 光の 帯。段ごとに 1 本ずつ。段 3 の 2 本目は逆向きに傾ける)
  // 第106回: thin な torus から 平らな 輪帯 (RingGeometry + 帯の 模様) へ —
  // tube 0.028 の torus は 遊ぶ 距離で 1 px 未満で 消えていた。帯の 幅 (outer × 0.34)
  // は 段ごとに 育つ (外半径 0.96 → 1.06)。三角形は torus(6,26)=312 → 輪帯(48)=96 へ 減る。
  const ringMat = new THREE.MeshBasicMaterial({
    map: glowBandTex,
    transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  // HDR (段 3 は一段明るく)。ブルームの閾値 1.0 を超えてやわらかく光る
  ringMat.color.setRGB(lvl >= 3 ? 2.0 : 1.5, lvl >= 3 ? 1.25 : 1.0, lvl >= 3 ? 0.7 : 0.55);
  const tilt = tw.glowRings.length > 0 ? Math.PI / 2 + 0.3 : Math.PI / 2 - 0.22;
  const ringOuter = 0.86 + lvl * 0.1;
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringOuter * GLOW_BAND_INNER, ringOuter, 48), ringMat);
  ring.rotation.x = tilt;
  const baseY = 0.9 + lvl * 0.25;
  ring.position.y = baseY;
  tw.grp.add(ring);
  // 第60回: 新しい輪は 即表示で なく 0.45 秒かけて 広がりながら 立つ (育つ 動き)。
  // birth は elapsed の 時刻。updateTowers の 輪の ループで scale-in する。
  tw.glowRings.push({ mesh: ring, baseY, tilt, baseOpacity: 0.5, birth: elapsed });
  // 種の部品が少し育つ (段 2: 段 1→2→3 で形が育つ)
  if (lvl === 2) {
    if (tw.type === 1) {
      // 管に真鍮の輪 + 逆向きの小さな歯車 1 枚
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.115, 0.03, 6, 12), matBrass);
      collar.position.set(0, 0.08, 0.44);
      tw.head.add(collar);
      const gearWrap = new THREE.Group();
      gearWrap.position.set(-0.27, -0.05, 0);
      gearWrap.rotation.z = -Math.PI / 2;
      const gear = new THREE.Mesh(gearGeo(0.12, 7, 0.05), matBrassDark);
      gearWrap.add(gear);
      tw.head.add(gearWrap);
      tw.spinParts.push({ obj: gear, speed: -2.0 });
    } else if (tw.type === 2) {
      // 木槌 (撃つ時に鐘を叩く。鐘と逆向きに揺れる)
      const hook = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.22, 5), matBrass);
      hook.rotation.x = Math.PI / 2;
      hook.position.set(0, 0.8, -0.11);
      tw.head.add(hook);
      const mallet = new THREE.Group();
      mallet.position.set(0, 0.8, -0.2);
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.34, 5), matWood);
      handle.position.y = -0.17;
      const mhead = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.16, 6), matWood);
      mhead.rotation.z = Math.PI / 2;
      mhead.position.y = -0.34;
      mallet.add(handle, mhead);
      tw.head.add(mallet);
      tw.mallet = mallet;
    } else if (tw.type === 3) {
      // 真ん中の結晶に真鍮の輪が巻かれる
      const collar = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.035, 6, 12), matBrass);
      collar.rotation.x = Math.PI / 2;
      collar.position.y = 0.3;
      tw.head.add(collar);
    } else if (tw.type === 4) {
      // 浮く輪に水晶の留め金 3 つ
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const stud = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), matIceStud);
        stud.position.set(Math.cos(a) * 0.32, Math.sin(a) * 0.32, 0);
        tw.halo.add(stud);
      }
    }
  }
  // 種の部品が育つ (段 3 だけ)
  if (lvl >= 3) {
    if (tw.type === 1) {
      // 首と尾が伸びる (NOTES の決まり): 管の延長と尾羽 1 枚追加
      const ext = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.07, 0.4, 6), matBrass);
      ext.rotation.x = Math.PI / 2;
      ext.position.set(0, 0.08, 0.88); // 頭の先の灯 (z 0.62) のすぐ先から伸びて灯を隠さない
      tw.head.add(ext);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.55), matBrass);
      fin.position.set(0, 0.2, -0.3);
      fin.rotation.x = -0.35;
      tw.head.add(fin);
      // 第113回: 燕の尾の 羽根も 育つ (三角形を 増やさずに 「尾が 育った」を 読める)
      for (const f of tw.fins || []) f.mesh.scale.set(1.15, 1.3, 1.12);
    } else if (tw.type === 2) {
      // 鐘が育つ: 胴にもうひとつ輪 + 核が大きくなる
      const rim2 = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.03, 6, 12), matBrass);
      rim2.rotation.x = Math.PI / 2;
      rim2.position.y = -0.3;
      tw.bellPivot.add(rim2);
      tw.tip.scale.setScalar(1.45);
      // 第113回: 天蓋が 二重に なる (上の 布の 屋根を 1 枚 重ねる。
      // geometry を merge し直すので mesh は 増えない)
      if (tw.canopy) {
        const cone2 = new THREE.ConeGeometry(0.42, 0.24, 4);
        cone2.rotateY(Math.PI / 4);
        cone2.translate(0, 0.27, 0);
        tw.canopy.geometry = mergeGeometries([tw.canopy.geometry, cone2]);
        // 冠は 二重の 天蓋の 頂へ (埋もれないように 上がる)
        if (tw.finial) tw.finial.position.y = 1.44;
      }
    } else if (tw.type === 3) {
      // 結晶が育つ: まわりに小さな結晶 3 本をさらに外へ
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 1.1;
        const s = new THREE.Mesh(new THREE.OctahedronGeometry(0.1, 0), tw.tipMat);
        s.scale.y = 1.8;
        s.position.set(Math.cos(a) * 0.4, 0.12, Math.sin(a) * 0.4);
        s.rotation.z = Math.cos(a) * 0.5;
        s.rotation.x = -Math.sin(a) * 0.5;
        tw.head.add(s);
      }
      // 第113回: 真ん中の結晶が 背が 伸びて 頂に 冠の結晶が 生える。
      // 冠は 欠片の mesh に merge (mesh を 増やさずに 育つ)
      if (tw.bigCrystal) tw.bigCrystal.scale.y = 2.35;
      if (tw.shardMesh && tw.shardParts) {
        const crown = new THREE.OctahedronGeometry(0.07, 0);
        crown.scale(1, 1.8, 1);
        crown.translate(0, 0.74, 0);
        tw.shardMesh.geometry = mergeGeometries([...tw.shardParts, crown]);
      }
    } else if (tw.type === 4) {
      // 輪が育つ: 逆向きの 2 本目の輪 + 電光の核が大きくなる
      const halo2 = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 18), matBrass);
      halo2.rotation.x = Math.PI / 2 + 0.4;
      tw.ringGrp.add(halo2);
      tw.core.scale.setScalar(1.35);
      // 第113回: 真鍮の矢も 育つ (scale のみ — 三角形は 増やさない)
      if (tw.arrowPivot) tw.arrowPivot.scale.setScalar(1.3);
    }
  }
  // 頭の先の光を一段強く (tipBase を上げる)
  tw.tipBase = (tw.tipBase || 3.0) + 0.6;
  // 第101回: 頭の先の はく も 一段ごとに 育つ (光の 輪と 同じ 言葉)。
  // 第113回: scale を その場で  setC せず 基準値 (tipHaloScale) を 持つ —
  // updateTowers が 撃つ時の 反動で はくを 脈動させる (遊ぶ距離で 「撃った」が 読める)
  tw.tipHaloScale = [1, 1.3, 1.6][lvl - 1];
  // 第113回: はく の scale は updateTowers が 毎フレーム 脈動させるが、
  // 更新の 前に 見ても 基準の 大きさになるように ここでも  setC する
  if (tw.tipHalo) tw.tipHalo.scale.setScalar(tw.tipHaloScale);
}

function upgradeTower(slotIdx) {
  const slot = slots[slotIdx];
  const tw = slot && slot.tower;
  if (!tw) { showToast('この置き場には塔がない'); return; }
  if (tw.level >= 3) { showToast(`${tw.def.name} はもう最大段 (Lv3)`); return; }
  const cost = upgradeCost(tw.def, tw.level);
  if (S.money < cost) {
    denyNotice(`お金が足りない (${tw.def.name} Lv${tw.level + 1} ${cost} 金)`);
    return;
  }
  S.money -= cost;
  tw.level++;
  tw.invested += cost;
  tw.stats = towerStats(tw.def, tw.level);
  applyLevelVisuals(tw);
  // 光の柱と輪 (ART: 強くした時の効果)
  const p = tw.grp.position;
  spawnUpgradePillar(p.x, p.y, p.z);
  spawnBlastRing(p.x, p.y + 0.15, p.z, 2.2);
  // 第60回: 「育つ」動作と 立ちのぼる 光の 粒 — 塔が その場で 一段 背が 伸びる。
  tw.growT = 0.55; // 頭が  slightly 膨らんで もどる (updateTowers で 動かす)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const r0 = 0.55 + Math.random() * 0.25;
    // 塔の まわりを  spiral に 巡って 上へ 立ちのぼる (drag で ゆっくり、grav は 少し上向き)
    addParticle(
      p.x + Math.cos(a) * r0, p.y + 0.15 + Math.random() * 0.4, p.z + Math.sin(a) * r0,
      Math.cos(a + Math.PI / 2) * 0.9 + Math.cos(a) * 0.25,
      1.5 + Math.random() * 1.1,
      Math.sin(a + Math.PI / 2) * 0.9 + Math.sin(a) * 0.25,
      0.55 + Math.random() * 0.3, 1.5, 1.05, 0.65, -0.4, 1.1);
  }
  Snd.upgrade(tw.grp.position); // 強くする音 (第31回・第79回: 塔の方向から)
  showToast(`${tw.def.name} が Lv${tw.level} に強くなった`);
}

// ---------- 売る (X・第14回): かかった額の半分ほど戻して塔を取り外す ----------
function sellTower(slotIdx) {
  const slot = slots[slotIdx];
  const tw = slot && slot.tower;
  if (!tw) { showToast('この置き場には塔がない'); return; }
  const refund = sellRefund(tw);
  const p = tw.grp.position;
  scene.remove(tw.grp);
  const ti = towers.indexOf(tw);
  if (ti >= 0) towers.splice(ti, 1);
  slot.tower = null;
  S.money += refund;
  // お金が増えた → 小さな光の印 (戻った額の数字つき) と HUD の暖色の光 (第28回・第53回)
  spawnMoneyMark(p.x, p.y + 1.1, p.z, '+' + refund, refund);
  flashMoney();
  Snd.sell(p); // 売る音 (第31回・第79回: 塔の方向から)
  // 真鍮の欠片が散る (粒プールからの小さい効果・道や敵は隠さない)
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.0 + Math.random() * 1.5;
    addParticle(p.x, p.y + 0.4 + Math.random() * 0.7, p.z,
      Math.cos(a) * sp, 1.5 + Math.random() * 1.3, Math.sin(a) * sp,
      0.35 + Math.random() * 0.2, 0.85, 0.68, 0.45, 6.0, 1.2);
  }
  showToast(`${tw.def.name} を売った (+${refund} 金)`);
}

// ---------- 敵 (ゼンマイの歩き手・InstancedMesh) ----------
const MAX_ENEMIES = 200;
const enemies = []; // { d, hp, maxHp, speed, ph, alive }

// ---------- 敵の部品ヘルパー (第18回: 歯車・ばね・板金・リベット・雲の粒・割れた石) ----------
// geometry に頂点色を塗る (材质色 × 頂点色 × instanceColor で掛かる)。
// mergeGeometries は属性が揃っていないとまとめられないので、まとめてから塗る物と
// 先に塗る物を混在させない (このヘルパーは全部の部品に塗ってから merge する)。
function paintGeo(g, hex) {
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
// 傾きで塗る (下暗い → 上明るい。雲の粒と岩の立体感)
function paintGradientGeo(g, bottomHex, topHex, y0, y1) {
  const cb = new THREE.Color(bottomHex), ct = new THREE.Color(topHex);
  const pos = g.attributes.position;
  const n = pos.count;
  const arr = new Float32Array(n * 3);
  const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const k = Math.min(1, Math.max(0, (pos.getY(i) - y0) / (y1 - y0)));
    c.copy(cb).lerp(ct, k);
    arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}
// 決定的な頂点ジッター (同じ位置の頂点は同じオフセット → 面にひびが入らない)。
// 割れた石 (ゴーレム) の不規則な岩がために使う。
function jitterGeo(g, amt) {
  const pos = g.attributes.position;
  const h = (x, y, z) => {
    const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
    return n - Math.floor(n);
  };
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    const kx = Math.round(x * 500), ky = Math.round(y * 500), kz = Math.round(z * 500);
    pos.setXYZ(i,
      x + (h(kx, ky, kz) - 0.5) * amt,
      y + (h(ky, kz, kx) - 0.5) * amt,
      z + (h(kz, kx, ky) - 0.5) * amt);
  }
  pos.needsUpdate = true;
  return g;
}
// 歯車 (円盤 + 歯 +  hubs)。円盤は xz の面 (軸 y)。塗色はマージ後に外から行う
function gearGeo(r, teeth, th) {
  const parts = [new THREE.CylinderGeometry(r, r, th, Math.max(10, teeth))];
  for (let i = 0; i < teeth; i++) {
    const tooth = new THREE.BoxGeometry(r * 0.3, th, r * 0.26);
    tooth.translate(0, 0, r * 1.04);
    tooth.rotateY((i / teeth) * Math.PI * 2);
    parts.push(tooth);
  }
  parts.push(new THREE.CylinderGeometry(r * 0.32, r * 0.32, th * 1.7, 6));
  return mergeGeometries(parts);
}
// ねじばね (らせん管)。ART: ゼンマイの生き物は歯車・ばね・板金・リベットで組む
function springGeo(len, r, coils, tubeR) {
  class Helix extends THREE.Curve {
    getPoint(t, target = new THREE.Vector3()) {
      const a = t * coils * Math.PI * 2;
      return target.set(Math.cos(a) * r, t * len, Math.sin(a) * r);
    }
  }
  return new THREE.TubeGeometry(new Helix(), Math.max(12, coils * 8), tubeR, 4, false);
}

const enemyBodyGeo = (() => {
  const parts = [];
  const body = new THREE.CylinderGeometry(0.26, 0.38, 0.5, 6);
  parts.push(paintGeo(body, 0xFFFFFF)); // 板金の胴 (真鍮のまま)
  const knob = new THREE.SphereGeometry(0.2, 8, 6);
  knob.translate(0, 0.32, 0);
  parts.push(paintGeo(knob, 0xE9DDC9)); // こぶし (少し明るい板金)
  const plate = new THREE.BoxGeometry(0.5, 0.08, 0.42);
  plate.translate(0, 0.05, 0);
  parts.push(paintGeo(plate, 0xCFC0A6)); // 板金の板 (少し暗い)
  // 胸の歯車 (前 +z 向き・軸 z)。遠くから「歯車をつけた機械の胴」で分かる
  const chestGear = gearGeo(0.15, 8, 0.05);
  chestGear.rotateX(Math.PI / 2);
  chestGear.translate(0, 0.02, 0.32);
  parts.push(paintGeo(chestGear, 0xB9A184));
  // 側面の小さな歯車 (軸 x)
  const sideGear = gearGeo(0.09, 6, 0.04);
  sideGear.rotateZ(Math.PI / 2);
  sideGear.translate(0.3, 0.14, 0);
  parts.push(paintGeo(sideGear, 0xB9A184));
  // 背中のねじばね (ゼンマイの鍵の下)
  const spring = springGeo(0.4, 0.07, 3, 0.022);
  spring.translate(0, -0.16, -0.3);
  parts.push(paintGeo(spring, 0x8F7C60)); // 暗い金属のばね
  // リベット (板の四つの角)
  for (const [rx, rz] of [[0.2, 0.16], [-0.2, 0.16], [0.2, -0.16], [-0.2, -0.16]]) {
    const riv = new THREE.BoxGeometry(0.05, 0.04, 0.05);
    riv.translate(rx, 0.1, rz);
    parts.push(paintGeo(riv, 0x77685A)); // 暗いリベット
  }
  // --- 第65回: シルエットを一段強く (遠くから「機械の歩き手」で読める部品) ---
  // 肩の板金 (両肩の傾いた板。外側が下がり 肩の影ができる)
  for (const s of [1, -1]) {
    const sh = new THREE.BoxGeometry(0.24, 0.05, 0.3);
    sh.rotateZ(-0.45 * s);
    sh.translate(s * 0.3, 0.26, 0);
    parts.push(paintGeo(sh, 0xCFC0A6)); // 少し暗い板金 (胴より暗く)
  }
  // 胴の下の暗い帯 (板金の継ぎ目。六角の胴と面の向きを合わせる)
  const band = new THREE.CylinderGeometry(0.335, 0.345, 0.05, 6);
  band.translate(0, -0.12, 0);
  parts.push(paintGeo(band, 0x8F7C60));
  // 胸の歯車とかみ合う小さなピニオン (歯車が「回る機械」だと分かる)
  const pinion = gearGeo(0.06, 6, 0.045);
  pinion.rotateX(Math.PI / 2);
  pinion.translate(0.19, 0.1, 0.33);
  parts.push(paintGeo(pinion, 0x9A7F58));
  // こぶしのまわりのリベット 4 つ (drum の上面的)
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i / 4) * Math.PI * 2;
    const riv = new THREE.BoxGeometry(0.045, 0.04, 0.045);
    riv.translate(Math.cos(a) * 0.19, 0.26, Math.sin(a) * 0.19);
    parts.push(paintGeo(riv, 0x77685A));
  }
  // 背中の排気管 2 本 (外へ傾いた短い管。機械の呼吸)
  for (const s of [1, -1]) {
    const pipe = new THREE.CylinderGeometry(0.035, 0.045, 0.16, 6);
    pipe.rotateZ(-0.4 * s);
    pipe.translate(s * 0.13, 0.32, -0.2);
    parts.push(paintGeo(pipe, 0x6B5D52)); // 暗い金属
  }
  // --- 第112回: 背中の flywheel (大きな歯車を 背中に 立てる) ---
  // 鍵が 背中の上、flywheel が 背中に — 後ろの シルエットで 「ゼンマイの機械」で
  // 読める。歯は 外へ向く (軸 z の 縦の 円盤) ので 横から 見ても 歯が 見える。
  // 肩の 板金より 高く 出る。群れの中で 遠くからでも 「歩き手」が 分かる。
  const flywheel = gearGeo(0.13, 7, 0.05);
  flywheel.rotateX(Math.PI / 2);
  flywheel.translate(0, 0.4, -0.37);
  parts.push(paintGeo(flywheel, 0x8F7C60)); // 暗い金属 (ばねの色)
  return mergeGeometries(parts);
})();
const enemyKeyGeo = (() => {
  const ring = new THREE.TorusGeometry(0.16, 0.045, 6, 14);
  const bar1 = new THREE.BoxGeometry(0.05, 0.44, 0.05);
  const bar2 = new THREE.BoxGeometry(0.32, 0.05, 0.05);
  return mergeGeometries([ring, bar1, bar2]);
})();
// 第65回: 足に 足の板 (つま先が少し出た 板金)。歩きの シルエットが 機械の足として 読める
const enemyLegGeo = (() => {
  const shin = new THREE.BoxGeometry(0.1, 0.34, 0.14);
  const foot = new THREE.BoxGeometry(0.14, 0.07, 0.2);
  foot.translate(0, -0.135, 0.03); // つま先が少し前へ (底は 地面に ピタリ)
  return mergeGeometries([shin, foot]);
})();

// 第41回: 金属度 を slightly 下げる (映り込みの 環境が 弱い 時に 敵が 黒く 沈む のを 防ぐ)
const matEnemyBody = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.5, metalness: 0.62, flatShading: true, vertexColors: true });
const matEnemyKey = new THREE.MeshStandardMaterial({ color: C.brassDark, roughness: 0.5, metalness: 0.75 });
const matEnemyLeg = new THREE.MeshStandardMaterial({ color: 0x6B5D52, roughness: 0.7, metalness: 0.4 });

const bodyIM = new THREE.InstancedMesh(enemyBodyGeo, matEnemyBody, MAX_ENEMIES);
const keyIM = new THREE.InstancedMesh(enemyKeyGeo, matEnemyKey, MAX_ENEMIES);
const legIM = new THREE.InstancedMesh(enemyLegGeo, matEnemyLeg, MAX_ENEMIES * 2);
bodyIM.castShadow = true;
bodyIM.count = 0; keyIM.count = 0; legIM.count = 0;
bodyIM.frustumCulled = false; keyIM.frustumCulled = false; legIM.frustumCulled = false;
scene.add(bodyIM, keyIM, legIM);

// ---------- ゼンマイの鳥 (第15回: 空を飛ぶ・速い・体力は少ない・羽ばたく) ----------
// 道の上の高い所 (flyY) を通る。flying なので爆ぜる塔 (groundOnly) は撃てない。
// 形: 横に寝かした板金の胴 + こぶし + 尾の板 + 背中のゼンマイの鍵 + 羽ばたく翼 2 枚。
// 第62回 (2周目): 羽ばたと滑走の周期 (BIRD_FLAP_CYCLE) + 曲がりでのバンク (updateEnemyInstances の鳥の分岐)。
const BIRD_FLAP_CYCLE = 2.6; // 羽ばたみ 1.56 秒 + 滑走 1.04 秒の周期 (秒)
const birdBodyGeo = (() => {
  const parts = [];
  const fus = new THREE.CylinderGeometry(0.13, 0.19, 0.52, 6);
  fus.rotateX(Math.PI / 2); // 進む向き (z) に寝かせる
  parts.push(paintGeo(fus, 0xFFFFFF));
  const knob = new THREE.SphereGeometry(0.11, 8, 6);
  knob.translate(0, 0.11, 0.12);
  parts.push(paintGeo(knob, 0xE9DDC9));
  // 尾 (第65回: 1 枚の板やめ に 3 枚の 扇 — 真ん中 + 左右に開いた 2 枚。
  // 遠くから「尾を開いた 機械の鳥」の シルエットで 読める)
  const tailPlate = (w, ry) => {
    const g = new THREE.BoxGeometry(w, 0.028, 0.32);
    g.translate(0, 0, -0.16); // 根を 原点に (回転の 中心)
    g.rotateY(ry);
    g.translate(0, 0.05, -0.22);
    return g;
  };
  parts.push(paintGeo(tailPlate(0.1, 0), 0xCFC0A6)); // 真ん中の板
  parts.push(paintGeo(tailPlate(0.08, 0.3), 0xB9A184));  // 左の板 (少し暗い板金)
  parts.push(paintGeo(tailPlate(0.08, -0.3), 0xB9A184)); // 右の板
  // 尾の 上の 小さな 鰭 (縦の板。鳥の シルエットに 高さの 目印)
  const fin = new THREE.BoxGeometry(0.03, 0.14, 0.16);
  fin.translate(0, 0.13, -0.3);
  parts.push(paintGeo(fin, 0x9A7F58));
  // 首の前の 小さな 板金 (くちばしの 代わりに「守られた前」の 板。顔は 付けない)
  const neck = new THREE.BoxGeometry(0.14, 0.03, 0.12);
  neck.rotateX(0.5);
  neck.translate(0, 0.15, 0.2);
  parts.push(paintGeo(neck, 0xCFC0A6));
  const keyRing = new THREE.TorusGeometry(0.08, 0.026, 5, 10);
  keyRing.translate(0, 0.17, -0.08);
  parts.push(paintGeo(keyRing, 0x9A7F58)); // ゼンマイの鍵 (暗い真鍮)
  const keyBar = new THREE.BoxGeometry(0.04, 0.2, 0.04);
  keyBar.translate(0, 0.26, -0.08);
  parts.push(paintGeo(keyBar, 0x9A7F58));
  // 胸の小さな歯車 (前 +z 向き)。歩き手より小さな歯車で「鳥」だと分かる
  const gear = gearGeo(0.075, 6, 0.03);
  gear.rotateX(Math.PI / 2);
  gear.translate(0, 0.02, 0.2);
  parts.push(paintGeo(gear, 0xB9A184));
  // 胴の上のリベット 2 つ + 側面の リベット 2 つ (第65回: 板金の 継ぎ目を 濃く)
  for (const rz of [0.05, -0.12]) {
    const riv = new THREE.BoxGeometry(0.04, 0.03, 0.04);
    riv.translate(0, 0.15, rz);
    parts.push(paintGeo(riv, 0x77685A));
  }
  for (const rx of [0.13, -0.13]) {
    const riv = new THREE.BoxGeometry(0.035, 0.03, 0.035);
    riv.translate(rx, 0.04, -0.05);
    parts.push(paintGeo(riv, 0x77685A));
  }
  // --- 第112回: 尾の歯車 (尾の鰭に 立つ 小さな歯車) ---
  // 歩き手は 胸の歯車、鳥は 尾の歯車 — 歯車の 居場所で 「鳥」と「歩き手」が
  // 遠くからでも 分かる。歯は 外へ向く (軸 z の 縦の 円盤)。
  const tailGear = gearGeo(0.06, 5, 0.03);
  tailGear.rotateX(Math.PI / 2);
  tailGear.translate(0, 0.15, -0.36);
  parts.push(paintGeo(tailGear, 0x8F7C60)); // 暗い金属
  return mergeGeometries(parts);
})();
const birdWingGeo = (() => {
  // 内羽 + 外羽の 2 枚の板 (肩から +x に伸びる。右翼は回転で鏡にする)
  const parts = [];
  const inner = new THREE.BoxGeometry(0.34, 0.03, 0.26);
  inner.translate(0.17, 0, 0);
  parts.push(paintGeo(inner, 0xFFFFFF));
  const outer = new THREE.BoxGeometry(0.3, 0.025, 0.17);
  outer.translate(0.46, 0, -0.03);
  parts.push(paintGeo(outer, 0xD8C6A8)); // 外羽は少し暗い板金
  // 第65回: 第3の 羽 (外羽の 後ろに 細い 板。重ねた 羽根の シルエット)
  const tip = new THREE.BoxGeometry(0.2, 0.02, 0.12);
  tip.translate(0.6, -0.004, -0.1);
  parts.push(paintGeo(tip, 0xB9A184));
  const riv = new THREE.BoxGeometry(0.04, 0.03, 0.04);
  riv.translate(0.1, 0.02, 0);
  parts.push(paintGeo(riv, 0x77685A)); // 肩のリベット
  const riv2 = new THREE.BoxGeometry(0.035, 0.028, 0.035);
  riv2.translate(0.34, 0.018, 0.02);
  parts.push(paintGeo(riv2, 0x77685A)); // 外羽の 付け根の リベット (第65回)
  return mergeGeometries(parts);
})();
const matBirdBody = new THREE.MeshStandardMaterial({ color: 0xD9BC90, roughness: 0.4, metalness: 0.65, flatShading: true, vertexColors: true });
const matBirdWing = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.5, metalness: 0.62, flatShading: true, vertexColors: true });
const birdBodyIM = new THREE.InstancedMesh(birdBodyGeo, matBirdBody, MAX_ENEMIES);
const birdWingIM = new THREE.InstancedMesh(birdWingGeo, matBirdWing, MAX_ENEMIES * 2);
birdBodyIM.castShadow = true;
// 第109回: 翼にも影を落とす — 胴だけの影では「何かが 道の 上を 飛んでいる」が
// 形まで 読めない (遊ぶ 距離 dist 55 でも 影の 広がりが 翼の 羽ばたきを 写す)。
// 影の パスに 足す 三角形は 翼ごとの 板だけ (100 羽で 数千・fps の 重さには ならない)。
birdWingIM.castShadow = true;
birdBodyIM.count = 0; birdWingIM.count = 0;
birdBodyIM.visible = false; birdWingIM.visible = false; // 鳥が居ない時は描かない (draw call を増やさない)
birdBodyIM.frustumCulled = false; birdWingIM.frustumCulled = false;
scene.add(birdBodyIM, birdWingIM);

// ---------- 雲のスライム (第16回: 跳ねて進む・倒すと小さなスライム 2 つに分かれる) ----------
// 形: 雲の粒の集まり (大きい粒 1 とまわりの粒 5)。顔は付けない (ART の決まり)。
// 動き: 跳ねる (空気の区間で前へ飛び、着地の区間ではほぼ止まって つぶれて 戻る)。
const slimeGeo = (() => {
  const parts = [];
  const main = new THREE.SphereGeometry(0.42, 9, 7);
  main.translate(0, 0.42, 0);
  parts.push(main);
  // まわりの雲の粒 (中心の粒とめり込むように置く。第18回で 2 つ増やして粒の集まりを濃くした)
  const puffs = [
    [0.34, 0.3, 0.1, 0.26],
    [-0.3, 0.26, -0.14, 0.24],
    [0.08, 0.62, -0.22, 0.22],
    [-0.12, 0.2, 0.32, 0.22],
    [0.16, 0.18, -0.34, 0.2],
    [0.3, 0.52, 0.16, 0.17],
    [-0.26, 0.5, 0.2, 0.15],
  ];
  for (const [x, y, z, r] of puffs) {
    const s = new THREE.SphereGeometry(r, 7, 5);
    s.translate(x, y, z);
    parts.push(s);
  }
  // 上に取り残された小さな雲の粒 (浮いている感じ。ART: 雲の粒の集まり)
  const sat1 = new THREE.SphereGeometry(0.09, 5, 4);
  sat1.translate(0.14, 0.86, 0.06);
  parts.push(sat1);
  const sat2 = new THREE.SphereGeometry(0.07, 5, 4);
  sat2.translate(-0.2, 0.78, -0.1);
  parts.push(sat2);
  // --- 第65回: 粒の集まりを一段 濃く (遠くから「雲の粒」で読める シルエット) ---
  // 底の 広い粒 (地面に 座る 雲の 土台。.flatに 潰した 粒)
  const bottom = new THREE.SphereGeometry(0.3, 7, 5);
  bottom.scale(1.35, 0.55, 1.35);
  bottom.translate(0, 0.16, 0.05);
  parts.push(bottom);
  // 上の粒 (もこもこした 頂) と 横の粒 (集まりを 不規則に)
  const top = new THREE.SphereGeometry(0.24, 7, 5);
  top.translate(-0.05, 0.66, 0.12);
  parts.push(top);
  const side = new THREE.SphereGeometry(0.19, 6, 5);
  side.translate(-0.34, 0.42, 0.24);
  parts.push(side);
  // 浮く 水滴の粒 2 つ (もっと 高い所。雲から 零れた 粒の 感じ)
  const drop1 = new THREE.SphereGeometry(0.06, 5, 4);
  drop1.translate(0.3, 0.98, -0.05);
  parts.push(drop1);
  const drop2 = new THREE.SphereGeometry(0.05, 5, 4);
  drop2.translate(-0.32, 0.92, 0.18);
  parts.push(drop2);
  // --- 第112回: 後ろへ 引く 雲の しっぽ (小さな粒 3 つが 後ろへ 散る) ---
  // 跳ねると しっぽの粒が 後ろへ 引く — シルエットが 「滑って 進む 雲」で 読める。
  // 粒は 小さい (道と 他の敵を 隠さない)。下暗い→上明るい の 傾きに 従う (しっぽは 暗い)。
  const wisp1 = new THREE.SphereGeometry(0.1, 5, 4);
  wisp1.translate(-0.05, 0.1, -0.62);
  parts.push(wisp1);
  const wisp2 = new THREE.SphereGeometry(0.07, 5, 4);
  wisp2.translate(0.12, 0.07, -0.74);
  parts.push(wisp2);
  const wisp3 = new THREE.SphereGeometry(0.05, 5, 4);
  wisp3.translate(-0.02, 0.05, -0.84);
  parts.push(wisp3);
  // 傾きで塗る: 下の粒 slightly 暗く → 上の粒明るい (雲の粒の立体感)
  return paintGradientGeo(mergeGeometries(parts), 0xE0CFBE, 0xFFFFFF, 0.0, 0.9);
})();
// 雲色: うすい桃白。やわらかく光るがブルームの閾値 1.0 を超えない (光らない雲)
const matSlime = new THREE.MeshStandardMaterial({
  color: 0xF3E3D3, roughness: 0.85, metalness: 0.0, flatShading: true,
  emissive: 0xF6C9A0, emissiveIntensity: 0.12, vertexColors: true,
});
const slimeIM = new THREE.InstancedMesh(slimeGeo, matSlime, MAX_ENEMIES);
slimeIM.castShadow = true;
slimeIM.count = 0;
slimeIM.visible = false; // スライムが居ない時は描かない (draw call を増やさない)
slimeIM.frustumCulled = false;
scene.add(slimeIM);

// ---------- 石のゴーレム (第17回: 遅い・硬い・体力が多い・重く歩く・頭の上に体力の帯) ----------
// 形: 積石 (NOTES の決まり) — 低ポリの岩を積み上げた体。顔は付けない (ART の決まり)。
// 硬さ: 速く撃つ塔 (ツバメ塔の素の弾) の傷を半分にする。雷の塔は hard として hardBonus がかる。
// 動き: 重く歩く (第64回: 歩幅は 距離駆動 — K = 1 単位あたりの ラジアン数。
//   歩幅 A = π/(2K) に 合わせると 支持区間 (足が地面に 付く 半分) で 足の 後ろ向きな速さが
//   からだの 前向きな速さと ちょうど 打ち消しあい、足が 滑らない。のろい拍ではなく
//   実際の速さに 合わせて 拍が 動く (霜で 歩も ゆっくりになる・一時停止では 凍る)。
const GOLEM_GAIT_K = 4.4;
const GOLEM_STRIDE = Math.PI / (2 * GOLEM_GAIT_K); // ≈ 0.357 (滑らない 歩幅・ワールド単位)
const golemBodyGeo = (() => {
  // 岩 (第18回: 頂点を不規則に揺らして「割れた石」のシルエットにした)
  const rocks = [];
  const rock = (r, x, y, z, rx, ry) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.rotateX(rx); g.rotateY(ry);
    g.translate(x, y, z);
    jitterGeo(g, r * 0.16); // 割れた岩の凹凸 (同じ位置の頂点は同じ量だけ動くので面は割れない)
    rocks.push(g);
  };
  rock(0.58, 0, 0.78, 0, 0.3, 0.2);        // 腰の石 (いちばん大きい)
  rock(0.44, 0.05, 1.35, 0.06, 0.8, 1.1); // 腹の石
  rock(0.40, -0.04, 1.82, -0.02, 0.4, 2.0); // 胸の石
  rock(0.27, 0, 2.22, 0.14, 0.2, 0.6);    // 頭の石 (顔なし)
  rock(0.20, 0.52, 1.72, 0, 1.2, 0.4);    // 右の肩の石
  rock(0.20, -0.52, 1.72, 0.04, 0.6, 1.6); // 左の肩の石
  // 第65回: 背の石 + 肘の石 2 つ (積石の シルエットを 厚く — 遠くから「石の塊」で読める)
  rock(0.22, 0, 1.5, -0.32, 0.9, 0.5);
  rock(0.15, 0.6, 1.2, 0.14, 0.4, 1.8);
  rock(0.15, -0.58, 1.16, -0.1, 1.0, 0.2);
  // 割れた石の 欠片 (岩の 境から はみ出す 小さな 破片。グラデーションの 前に 足す)
  const chip = (r, x, y, z) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    g.translate(x, y, z);
    jitterGeo(g, r * 0.3); // 破片はもっと 不規則に
    rocks.push(g);
  };
  chip(0.09, 0.34, 2.05, 0.2);   // 胸の石の 上かけら
  chip(0.08, -0.4, 1.05, 0.3);   // 腰の こぼれかたまり
  chip(0.07, 0.16, 2.42, -0.05); // 頭の 上かけら
  // --- 第112回: 頭の 石の 冠 (とがった 破片 2 つ) + 背の 欠片 2 つ ---
  // 冠は 頭が 遠くからでも 読める (ゴーレムは 敵のうちで 「背の高い 硬い 奴」)。
  // 背の 欠片は 背の石から はみ出す (後ろの シルエットが 割れた石で 読める)。
  chip(0.11, -0.05, 2.52, 0.1);
  chip(0.08, 0.16, 2.48, -0.02);
  chip(0.09, -0.1, 1.72, -0.48);
  chip(0.07, 0.18, 1.56, -0.46);
  // 肩の 石の板 (肩の石に 重ねた 平らな 破片。積石の 層が 厚く 読める)
  const slab = (x, y, z, ry) => {
    // 岩は non-indexed なので、板も non-indexed にしてから merge する
    const g = jitterGeo(new THREE.BoxGeometry(0.34, 0.09, 0.4).toNonIndexed(), 0.03);
    g.rotateY(ry);
    g.translate(x, y, z);
    rocks.push(g);
  };
  slab(0.5, 1.96, 0.02, 0.2);
  slab(-0.5, 1.96, 0.04, -0.25);
  const rg = mergeGeometries(rocks);
  paintGradientGeo(rg, 0xCFC4B4, 0xFFFFFF, 0.2, 2.4); // 下暗い → 上明るい (積石の立体感)
  // ひび (石の表面に埋め込む暗い薄い板)。割れた石のシルエット
  const cracks = [];
  const crack = (w, h, x, y, z, rz, ry) => {
    const g = new THREE.BoxGeometry(w, h, 0.09);
    g.rotateZ(rz); g.rotateY(ry);
    g.translate(x, y, z);
    cracks.push(g);
  };
  crack(0.07, 0.5, 0.06, 1.86, 0.3, 0.5, 0.2);     // 胸の斜めのひび
  crack(0.06, 0.62, -0.18, 0.82, 0.48, -0.35, 0.1); // 腰のひび
  crack(0.05, 0.34, 0.3, 1.38, 0.3, 0.9, -0.3);   // 腹のひび
  // 第65回: ひびを 2 本 増やす (左胸と 右の腰。割れた石の 目を 濃く)
  crack(0.06, 0.44, -0.3, 1.78, 0.22, -0.7, 0.4);
  crack(0.05, 0.3, 0.42, 0.9, 0.3, 0.4, -0.5);
  // 第112回: ひびを 2 本 さらに (頭と 右の肩。冠の下の 頭と 肩の板の下の 肩)
  crack(0.055, 0.36, -0.02, 2.28, 0.32, 0.45, 0.1);
  crack(0.05, 0.3, 0.44, 1.62, 0.24, -0.55, 0.35);
  // 岩は non-indexed なので、ひびも non-indexed にしてから merge する
  // (mergeGeometries は indexed と non-indexed を混ぜられない)
  const cg = mergeGeometries(cracks).toNonIndexed();
  paintGeo(cg, 0x4A4038); // 暗いひび (岩よりかなり暗い色)
  return mergeGeometries([rg, cg]);
})();
// 第65回: 足に 足の石 (底が広い 破片の 石。重く 立つ シルエット。底は 地面に ピタリ)
const golemLegGeo = (() => {
  const shin = jitterGeo(new THREE.BoxGeometry(0.28, 0.5, 0.34), 0.04);
  shin.translate(0, 0.05, 0);
  const foot = jitterGeo(new THREE.BoxGeometry(0.38, 0.14, 0.46), 0.04);
  foot.translate(0, -0.23, 0.04);
  // 第112回: 膝の石 (膝の 小さな 破片。足も 「積石」で 読める)
  const knee = jitterGeo(new THREE.BoxGeometry(0.2, 0.14, 0.26), 0.03);
  knee.translate(0, 0.16, 0.05);
  return paintGeo(mergeGeometries([shin, foot, knee]), 0xF0EAE0);
})();
// 岩茶 (5色のうち) の石。機械の敵 (真鍮色) と遠くからでも色で分かる
const matGolem = new THREE.MeshStandardMaterial({ color: 0x9C8A74, roughness: 0.95, metalness: 0.02, flatShading: true, vertexColors: true });
const matGolemLeg = new THREE.MeshStandardMaterial({ color: 0x7A6A58, roughness: 0.95, metalness: 0.02, flatShading: true, vertexColors: true });
const golemIM = new THREE.InstancedMesh(golemBodyGeo, matGolem, MAX_ENEMIES);
const golemLegIM = new THREE.InstancedMesh(golemLegGeo, matGolemLeg, MAX_ENEMIES * 2);
golemIM.castShadow = true;
golemIM.count = 0; golemLegIM.count = 0;
golemIM.visible = false; golemLegIM.visible = false; // ゴーレムが居ない時は描かない (draw call を増やさない)
golemIM.frustumCulled = false; golemLegIM.frustumCulled = false;
scene.add(golemIM, golemLegIM);

// ゴーレムの頭の上にのせる体力の帯 (数を決めて使い回す)。背景 + 充てん面の 2 面が常にカメラを向く。
// 充てん面は左端を基準に scale.x = 体力の割合。色は夕焼け橙 (ブルームの閾値 1.0 を超えない = 光らない)
const golemBars = [];
{
  const bgGeo = new THREE.PlaneGeometry(1.2, 0.17);
  const fillGeo = new THREE.PlaneGeometry(1.1, 0.09);
  fillGeo.translate(0.55, 0, 0); // 左端を基準にする (scale.x で右へ伸びる)
  const bgMat = new THREE.MeshBasicMaterial({ color: 0x2A211A, transparent: true, opacity: 0.62, depthWrite: false, fog: false });
  const fillMat = new THREE.MeshBasicMaterial({ color: 0xF08A4B, transparent: true, opacity: 0.95, depthWrite: false, fog: false });
  for (let i = 0; i < 24; i++) {
    const grp = new THREE.Group();
    const bg = new THREE.Mesh(bgGeo, bgMat);
    const fill = new THREE.Mesh(fillGeo, fillMat);
    fill.position.x = -0.55;
    fill.position.z = 0.002;
    grp.add(bg, fill);
    grp.visible = false;
    scene.add(grp);
    golemBars.push({ grp, fill });
  }
}

// ---------- ボス: 雲と石の塊 (ステージ 3・最後の波・回 26) ----------
// 型 1「雲と石」: 積まれた岩と雲の粒の塊に、真鍮の歯車輪が 2 つ回る。中の水晶の核はかすかに見える。
//   小さな敵を召喚する (6.5 秒ごと 2 体)。
// 型 2 (体力が半分未満)「めざめた塊」: 外殻がはじけ落ち (隠れる)、水晶の核が露出する
//   (明るさが 0.5 秒かけて上がる・ブルームに載る)。速くなり、召喚が増える (4.5 秒ごと 3 体)。
//   さらに**閃光** (回 27): 3 秒おきにまわりの塔を 2.5 秒止める (輪が広がって塔の光が暗くなる)。
const BOSS_STUN_DUR = 2.5; // 閃光で塔が止まる秒数
const BOSS_STUN_RADIUS = 9; // 閃光の届く半径 (塔の範囲より広い)
const BOSS_GAIT_K = 2.6; // 歩容の拍 (第73回): 歩いた距離 1 単位あたりの ラジアン数。
//   足音の間隔 = π / (速さ × K) — 型 1 (0.55) で ≈2.2 秒・型 2 (0.85) で ≈1.4 秒 (めざめて 足が 速い)。
const bossGrp = new THREE.Group();
const bossShellGrp = new THREE.Group();
const bossCoreGrp = new THREE.Group();
let bossGear1 = null, bossGear2 = null, bossCoreMat = null;
let bossRemnantGrp = null; // はじけた外殻の残骸 (型 2 のあいだだけ見える。第120回)
let boss = null; // ボスの状態 (spawnBoss で作る。居ない時は null)
let bossCoreRamp = 0; // 型 2 の核の光の包絡 (0→1・0.5 秒)
{
  // 外殻: 積まれた岩 (ゆがめた正二十面体を 1 つの mesh にまとめる)
  const rocks = [];
  const addRock = (r, x, y, z, rx, ry) => {
    const g = new THREE.IcosahedronGeometry(r, 0);
    jitterGeo(g, r * 0.16);
    g.rotateX(rx); g.rotateY(ry); g.translate(x, y, z);
    rocks.push(g);
  };
  addRock(1.05, 0, 1.0, 0, 0.3, 0.2);
  addRock(0.8, 0.5, 1.8, 0.1, 0.8, 1.1);
  addRock(0.75, -0.45, 2.2, -0.15, 0.4, 2.0);
  addRock(0.6, 0.1, 2.75, 0.2, 0.2, 0.6);
  addRock(0.55, -0.7, 1.15, 0.4, 1.2, 0.4);
  addRock(0.55, 0.75, 0.95, -0.35, 0.6, 1.6);
  const rg = mergeGeometries(rocks);
  paintGradientGeo(rg, 0xCFC4B4, 0xFFFFFF, 0.2, 3.0);
  const matBossRock = new THREE.MeshStandardMaterial({
    color: 0x9C8A74, roughness: 0.95, metalness: 0.02, flatShading: true, vertexColors: true,
  });
  const rockMesh = new THREE.Mesh(rg, matBossRock);
  rockMesh.castShadow = true;
  bossShellGrp.add(rockMesh);
  // 雲の粒 (岩のあいだ・やわらかく光る雲の色)
  const matBossCloud = new THREE.MeshStandardMaterial({
    color: 0xF3E3D3, roughness: 0.9, metalness: 0, flatShading: true,
    emissive: 0xF6C9A0, emissiveIntensity: 0.14,
  });
  const puffs = [];
  for (const [px, py, pz, pr] of [
    [0.9, 0.6, 0.5, 0.55], [-0.8, 0.9, -0.4, 0.5], [0.3, 1.6, -0.7, 0.45],
    [-0.4, 2.0, 0.6, 0.4], [0.7, 2.4, 0.3, 0.35], [-0.2, 0.4, 0.9, 0.45],
    [0.2, 2.9, -0.2, 0.3],
  ]) {
    const g = new THREE.SphereGeometry(pr, 9, 7);
    g.translate(px, py, pz);
    puffs.push(g);
  }
  const cloudMesh = new THREE.Mesh(mergeGeometries(puffs), matBossCloud);
  cloudMesh.castShadow = true;
  bossShellGrp.add(cloudMesh);
  // 真鍮の歯車輪 2 つ (塊のまわりに回る・型 1 ではゆっくり回る)
  const gearParts = [new THREE.TorusGeometry(1.7, 0.09, 6, 24)];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const tg = new THREE.BoxGeometry(0.16, 0.16, 0.16);
    tg.translate(Math.cos(a) * 1.7, Math.sin(a) * 1.7, 0);
    gearParts.push(tg);
  }
  const gearFull = mergeGeometries(gearParts);
  bossGear1 = new THREE.Mesh(gearFull, matBrassDark);
  bossGear1.rotation.x = Math.PI / 2.4;
  bossGear1.position.y = 1.5;
  bossGear2 = new THREE.Mesh(gearFull, matBrassDark);
  bossGear2.rotation.x = Math.PI / 1.8;
  bossGear2.rotation.y = 0.6;
  bossGear2.position.y = 1.9;
  bossShellGrp.add(bossGear1, bossGear2);
  bossGrp.add(bossShellGrp);
  // 水晶の核 (型 2 で露出する・明るい光がブルームに載る)
  bossCoreMat = new THREE.MeshStandardMaterial({
    color: 0xFFD9A8, roughness: 0.35, metalness: 0.1, flatShading: true,
    emissive: 0xFFB36B, emissiveIntensity: 0.4,
  });
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), bossCoreMat);
  core.scale.y = 1.5;
  core.position.y = 1.5;
  bossCoreGrp.add(core);
  for (const [cx, cy, cz, cs] of [[0.7, 1.0, 0.3, 0.3], [-0.6, 1.9, -0.2, 0.25], [0.1, 2.5, 0.4, 0.2]]) {
    const c2 = new THREE.Mesh(new THREE.OctahedronGeometry(cs, 0), bossCoreMat);
    c2.position.set(cx, cy, cz);
    bossCoreGrp.add(c2);
  }
  // 核を支える真鍮の輪 2 つ
  const r1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.06, 6, 20), matBrassDark);
  r1.rotation.x = Math.PI / 2;
  r1.position.y = 1.5;
  const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.05, 6, 18), matBrassDark);
  r2.rotation.y = Math.PI / 3;
  r2.position.y = 1.5;
  bossCoreGrp.add(r1, r2);
  bossCoreGrp.visible = false;
  bossGrp.add(bossCoreGrp);
  // はじけた外殻の残骸 (第120回): 型かえのあと 台座のまわりに 暗い岩の欠片の輪を残す —
  //   型 2 では 殻が 完全に 無くなって 核だけが 浮いていたので、「外殻がはじけた」が
  //   「敵の  skin が 替わった」に 読めて いた。欠片は 外へ 傾けて 「はじけて 散った」形に。
  //   型 2 のあいだだけ 見える (draw call は ボス中に +1・それ以外は 0)。三角形 +120 (欠片 6 × 20)。
  bossRemnantGrp = new THREE.Group();
  {
    const shards = [];
    const addShard = (r, x, y, z, rx, ry, rz) => {
      const g = new THREE.IcosahedronGeometry(r, 0);
      jitterGeo(g, r * 0.24);
      g.rotateX(rx); g.rotateY(ry); g.rotateZ(rz);
      g.translate(x, y, z);
      shards.push(g);
    };
    // 台座のまわりに 6 片 (外へ 傾けて・核の 足もとより 低い)
    addShard(0.52, 1.05, 0.26, 0.42, 0.35, 0.4, 0.85);
    addShard(0.44, -0.95, 0.22, 0.62, -0.3, 1.2, -0.7);
    addShard(0.5, -0.35, 0.24, -1.0, 0.55, 2.1, 0.3);
    addShard(0.4, 0.85, 0.2, -0.72, -0.45, 0.7, 0.6);
    addShard(0.34, 0.1, 0.18, 1.12, 0.7, 1.6, -0.4);
    addShard(0.3, -1.05, 0.16, -0.35, -0.6, 2.6, 0.5);
    const rg2 = mergeGeometries(shards);
    paintGradientGeo(rg2, 0x8D7A66, 0xFFFFFF, 0.0, 1.4); // 外殻より 暗い 岩茶 (はじけた 石の 色)
    const matRemnant = new THREE.MeshStandardMaterial({
      color: 0x6E6152, roughness: 0.95, metalness: 0.02, flatShading: true, vertexColors: true,
    });
    const remnantMesh = new THREE.Mesh(rg2, matRemnant);
    remnantMesh.castShadow = true;
    bossRemnantGrp.add(remnantMesh);
  }
  bossRemnantGrp.visible = false;
  bossGrp.add(bossRemnantGrp);
  bossGrp.scale.setScalar(1.5);
  bossGrp.visible = false;
  scene.add(bossGrp);
}

// ボスを呼ぶ (callWave のボスの枝から。敵の配列に入れると塔の狙いも効く)
function spawnBoss() {
  const def = stageDef().boss || { hp: BALANCE.hp.boss };
  S.kindsSeen.add('boss');
  boss = {
    d: 0, hp: def.hp, maxHp: def.hp,
    speed: BALANCE.speed.boss, // 遅い (重い塊)
    ph: Math.random() * Math.PI * 2,
    alive: true, hitFlash: 0, slowT: 0, frostPop: 0,
    arcFlash: 0, arcFlashMax: 0, // 雷の帯 (第151回。ボスは updateBoss が 別の mesh で 描くので 見えないが 字段は 揃える)
    shoveT: 0, shoveX: 0, shoveZ: 0, // ひるみ (第148回): 塊は 重いので 押されない (massK 0)
    flying: false, flyY: 0,
    heavy: false, slime: false, small: false, golem: false,
    hard: true, // 雷の hardBonus がかる
    hopDur: 1, hopH: 0, hopT: 0,
    scale: 1.5, leakDamage: 0, reward: BALANCE.reward.boss,
    route: ROUTE,
    form: 1, summonT: 4,
    pulseT: 0, // 型 2 の閃光までの秒 (型かえ時に 3 へセットする)
    gsK: null, // 足音のカウント (第73回。updateBoss の 最初のフレームで 遅延初期化)
    boss: true,
  };
  enemies.push(boss);
  bossCoreRamp = 0;
  bossShellGrp.visible = true;
  bossCoreGrp.visible = false;
  bossRemnantGrp.visible = false; // 前の 戦闘の 残骸は 持たない (第120回)
  bossCoreMat.emissiveIntensity = 0.4;
  bossGrp.visible = true;
  showToast('雲と石の塊が 雲の海から 降りてくる');
  showBanner('雲と石の塊', '現れた', 2400, { boss: true }); // ボスが来た表示 (第34回・第126回: 押印の变奏)
  Snd.bossIncoming(gate.position); // ボスが来た音 (第31回・第79回: 門の方向から)
  // 登場の場面 (回 44): 門の光があふれ、雲の粒が舞い上がり、カメラが ボスへ 寄る。
  // 第91回 (I42): あふれは 「二連の 盛り」(0.95 秒後にもうひとつ) + 門の足もとに 衝撃波の輪
  triggerGateSurge(true);
  const gp = gate.position;
  fireShockRing(gp.x, gp.y + 0.15, gp.z, 7, 0.45);
  // 縦の光の柱 (第136回): 門から 空へ — 「大きなものが 降りてくる」が 縦に 読める
  //   (包絡 0.4/2.2 秒 — 点滅の 決まり遵守。見えていない時 draw call 0)。
  fireScenePillar(gp.x, gp.y, gp.z, { r: 2.3, h: 20, peak: 0.5, rise: 0.4, fall: 2.2, color: [1.9, 1.4, 0.95] });
  for (let i = 0; i < 20; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 2.6;
    addParticle(gp.x, gp.y + 1.2 + Math.random() * 1.6, gp.z,
      Math.cos(a) * sp, 0.6 + Math.random() * 1.4, Math.sin(a) * sp,
      0.9 + Math.random() * 0.6, 0.98, 0.90, 0.82, 0.8, 1.4);
  }
  startBossCam(); // カメラが ボスに 寄る (回 44)
}

// 塊が 一歩を 踏みしめた時 (第73回): 塊の足元から 雲と石の ちり。大きい塊の 重さが 動きで 読める。
// 色は ブルームの 閾値 1.0 を 超えない (光らない ちり)。石のちりは 重力強めで 落ち・雲のちりは 弱めて ふわふわ。
// 粒は 使い回しの プールから。足音 1 回 3〜5 粒・寿命 ≤0.5 秒 = 召喚された 敵との 戦闘の 粒と 食い合わない量。
function spawnBossStepDust(e) {
  enemyWorldPos(e, _v);
  const n = 3 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 0.6 + Math.random() * 0.8; // 塊の足元 (スケール 1.5 × 底の半径 ~1)
    const cloud = Math.random() < 0.45;
    const sp = 0.3 + Math.random() * 0.5;
    addParticle(_v.x + Math.cos(a) * r, _v.y + 0.05, _v.z + Math.sin(a) * r,
      Math.cos(a) * sp, 0.25 + Math.random() * 0.3, Math.sin(a) * sp,
      0.32 + Math.random() * 0.16,
      cloud ? 0.95 : 0.55, cloud ? 0.88 : 0.5, cloud ? 0.8 : 0.44,
      cloud ? 1.0 : 1.9, cloud ? 1.6 : 2.0);
  }
}

// 召喚の 出来事 (第120回): 門の足もとに 小さな光の輪 (衝撃波の池の使い回し) と
// 雲の粒 7 つ (光らない・寿命 ≤0.8 秒)。召喚 1 回あたり draw call +0〜1・三角形 +0。
function spawnSummonPuff() {
  const gp = gate.position;
  fireShockRing(gp.x, gp.y + 0.12, gp.z, 2.6, 0.26);
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.5 + Math.random() * 1.0;
    addParticle(gp.x + Math.cos(a) * 0.5, gp.y + 0.5 + Math.random() * 1.0, gp.z + Math.sin(a) * 0.5,
      Math.cos(a) * sp, 0.5 + Math.random() * 0.8, Math.sin(a) * sp,
      0.5 + Math.random() * 0.3, 0.95, 0.88, 0.8, 0.7, 1.6);
  }
}

// ボスの死: 雲と石が big に崩れる (粒は使い回すプールから)
function spawnBossDeath(x, y, z) {
  spawnBlastEffect(x, y, z, 5.5);
  spawnDeathBurst(x, y, z, true);
  for (let i = 0; i < 26; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 2 + Math.random() * 4;
    addParticle(x, y + Math.random() * 1.5, z,
      Math.cos(a) * sp, 1.5 + Math.random() * 3, Math.sin(a) * sp,
      0.7 + Math.random() * 0.5, 0.95, 0.85, 0.7, -3, 1.2);
  }
}

// ボスの更新 (移動は updateEnemies が e.d で行う。ここは召喚・型かえ・mesh の追従)
function updateBoss(dt, t) {
  if (!boss) return;
  if (!boss.alive) { bossGrp.visible = false; return; }
  bossGrp.visible = true;
  // 召喚: 小さな敵を道の始まりに何体か出す (型 2 では増える)
  if (S.phase === 'boss') {
    boss.summonT -= dt;
    if (boss.summonT <= 0) {
      boss.summonT = boss.form === 1 ? 6.5 : 4.5;
      const n = boss.form === 1 ? 2 : 3;
      for (let i = 0; i < n; i++) {
        const r = Math.random();
        if (r < 0.55) spawnEnemy(0);
        else if (r < 0.8) spawnEnemy(0, false, true);
        else spawnEnemy(0, false, false, true);
      }
      // 召喚の 出来事 (第120回): 門の 足もとに 小さな 光の 輪と 雲の 粒 —
      //   召喚された 敵は 門に instant に 現れる だけで、「塊が 仲間を 呼んだ」が
      //   絵から 読めて いなかった (第110回の splitPop と 同じ 言葉)。輪は 衝撃波の
      //   池を 使い回す (draw call は 場面の間 +1・普段は 0)。
      spawnSummonPuff();
    }
  }
  // 型かえ (体力が半分未満): 外殻がはじけ、核が露出 (光は 0.5 秒かけて上がる)
  if (boss.form === 1 && boss.hp <= boss.maxHp * 0.5) {
    boss.form = 2;
    boss.speed = BALANCE.speed.bossForm2;
    boss.pulseT = 3; // めざめてから 3 秒後に最初の閃光
    bossShellGrp.visible = false;
    bossCoreGrp.visible = true;
    bossRemnantGrp.visible = true; // はじけた外殻の 残骸が 台座に 残る (第120回)
    bossCoreRamp = 0;
    enemyWorldPos(boss, _v);
    spawnBlastEffect(_v.x, _v.y + 1.6, _v.z, 4.5);
    // はじけた外殻の岩の欠片 (第73回): 石の欠片が 散って 落ちる + 雲の粒が 舞い上がる (粒は使い回すプールから)
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.6 + Math.random() * 2.8;
      addParticle(_v.x, _v.y + 1.2 + Math.random() * 1.6, _v.z,
        Math.cos(a) * sp, 1.2 + Math.random() * 2.2, Math.sin(a) * sp,
        0.65 + Math.random() * 0.3, 0.62, 0.55, 0.5, 2.3, 0.9);
    }
    for (let i = 0; i < 6; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 1.6;
      addParticle(_v.x, _v.y + 1.0 + Math.random() * 1.8, _v.z,
        Math.cos(a) * sp, 0.5 + Math.random() * 1.0, Math.sin(a) * sp,
        0.7 + Math.random() * 0.3, 0.95, 0.88, 0.8, 0.7, 1.6);
    }
    // 型かえの場面 (回 44): もっと大きな閃光と衝撃波 (包絡は 0.3 秒以上)
    triggerBossFlash(_v.x, _v.y + 2.0, _v.z, 85);
    spawnBossShock(_v.x, _v.y + 0.15, _v.z, 8);
    // 縦の光の柱 (第136回): 核が 現れる 瞬間に hotter な 柱 — 「めざめた」が 遠くからでも 読める
    fireScenePillar(_v.x, _v.y, _v.z, { r: 2.7, h: 16, peak: 0.6, rise: 0.35, fall: 1.8, color: [2.1, 1.25, 0.7] });
    showToast('雲と石の塊 — 外殻がはじけ、水晶の核が 現れた');
    Snd.bossForm(_v); // 型かえの音 (第79回): 外殻がはじける (塊の方向から)
  }
  // 経路に従う (重く歩いたりのろろろ)
  enemyWorldPos(boss, _v);
  boss.route.pathDir(boss.d, _v2);
  bossGrp.position.set(_v.x, _v.y, _v.z);
  bossGrp.rotation.y = Math.atan2(_v2.x, _v2.z);
  // 重い足音 (第73回・2周目): 歩容を 歩いた距離 (boss.d) で 駆動する —
  //   拍が 実際の速さに 従う (霜では 歩も ゆっくり・一時停止では 凍る — d は updateEnemies でしか 進まない)。
  //   旧版は 時間打ち (2.2 ラジアン/秒) で、塊の 速さと 足元の ズレが 合わなかった。
  //   塊は 歩の 合間で 浮き・足音で 沈む (地面より 下に 沈めない) + 足音で 前傾 + 進む軸のまわりの 揺れ。
  //   足音の 時に 塊の足元から 雲と石の ちりが 立つ (重さが 動きで 読める)。
  const stepPh = boss.d * BOSS_GAIT_K + boss.ph;
  const strike = 0.5 + 0.5 * Math.cos(2 * stepPh); // 足音の 瞬間 1・歩の 真ん中 0
  bossShellGrp.position.y = 0.09 * (1 - strike);
  bossShellGrp.rotation.z = Math.sin(stepPh) * 0.055;
  bossShellGrp.rotation.x = 0.03 + 0.035 * strike;
  // 足音の ちり: stepPh が π の 倍数を 跨いだ時だけ (初回は 数えない)
  const kNow = Math.floor(stepPh / Math.PI);
  if (boss.gsK == null) boss.gsK = kNow;
  else if (kNow !== boss.gsK) { boss.gsK = kNow; spawnBossStepDust(boss); }
  bossGear1.rotation.z += dt * (boss.form === 1 ? 0.8 : 0.2);
  bossGear2.rotation.z -= dt * (boss.form === 1 ? 0.6 : 0.15);
  if (boss.form === 2) {
    bossCoreRamp = Math.min(1, bossCoreRamp + dt / 0.5);
    const pulse = 1 + 0.12 * Math.sin(t * 6.5);
    bossCoreMat.emissiveIntensity = (0.4 + 2.0 * bossCoreRamp) * pulse;
    bossCoreGrp.rotation.y += dt * 0.9;
    bossCoreGrp.position.y = Math.sin(t * 3.1) * 0.1;
    // 閃光 (回 27): 9 秒ごとにまわりの塔を止める。橙の輪が広がり、範囲内の塔の光が 0.3 秒かけて暗くなる
    //   (点滅の決まり: 大きく急変させない)。塔は止まる間 撃てない (updateTowers の stunT)。
    boss.pulseT -= dt;
    if (boss.pulseT <= 0) {
      boss.pulseT = 9;
      enemyWorldPos(boss, _v);
      spawnBlastRing(_v.x, _v.y + 0.4, _v.z, BOSS_STUN_RADIUS);
      // 技の場面 (回 44): 閃光の点の光 (0.35 秒の包絡) + 広がる衝撃波の輪 + 雲のちり
      triggerBossFlash(_v.x, _v.y + 2.0, _v.z, 60);
      spawnBossShock(_v.x, _v.y + 0.15, _v.z, BOSS_STUN_RADIUS + 2.5);
      // 縦の光の柱 (第136回): 閃光が 縦にも 読める — 遠くの島からでも 「技が 出た」が 分かる
      fireScenePillar(_v.x, _v.y, _v.z, { r: 2.0, h: 12, peak: 0.42, rise: 0.35, fall: 1.45, color: [2.0, 1.3, 0.75] });
      let hit = 0;
      for (const tw of towers) {
        if (tw.grp.position.distanceToSquared(_v) <= BOSS_STUN_RADIUS * BOSS_STUN_RADIUS) {
          tw.stunT = BOSS_STUN_DUR;
          hit++;
        }
      }
      showToast(hit > 0 ? 'めざめた塊の閃光 — 塔が しばらく止まる' : 'めざめた塊の閃光が 広がった');
    }
  }
}

// ---------- 大きな場面の効果 (回 44: ボスの登場・ボスの技・最後の波・勝ち) ----------
// 光の変化は全部 0.3 秒以上の包絡で大きく変える (点滅の決まり: 1 秒に 3 回より多く大きく変えない)。

// 門の光のあふれ (ボスの登場・最後の波): matGlowPeach は門の光専用なので 変えて安全。
// 0.4 秒かけて上がり・2.0 秒かけて下がる (updateWorld の門の光の行から呼ぶ)。
let gateSurgeAt = -10, gateSurge2At = -10; // トリガーした elapsed (-10 = 発火していない)
let gatePrepBurstAt = -10; // 準備の輪が 外へ 広がった elapsed (第97回・-10 = 発火していない)
// 第91回 (I42): ボスの登場は 「二連の あふれ」 — 0.95 秒後にもうひとつ 盛りが 立つ (包絡は ともに 0.4/2.0 秒)
function triggerGateSurge(double = false) {
  gateSurgeAt = elapsed;
  gateSurge2At = double ? elapsed + 0.95 : -10;
}
// 最後の波の群れ (第91回): ゴーレム波の 湧きが 続いている間、門が 「煮立つ」
//   持続の 暖色光。0.8 秒かけて 立ち 1.2 秒かけて 引く + 0.2 Hz の ゆっくりな 呼吸 (点滅の 決まり遵守)。
let gateSwarm = 0;

// ボスの技の閃光: 点の光 1 個 (使い回し) + 広がる衝撃波の輪 + 雲のちり。
// 閃光は 0.35 秒かけて上がり・1.45 秒かけて下がる (点滅の決まり遵守)。
const bossFlashLight = new THREE.PointLight(0xFFB36B, 0, 42, 1.9);
bossFlashLight.visible = false;
scene.add(bossFlashLight);
let bossFlashAt = -10, bossFlashPeak = 0;
function triggerBossFlash(x, y, z, peak) {
  bossFlashLight.position.set(x, y, z);
  bossFlashLight.visible = true;
  bossFlashAt = elapsed;
  bossFlashPeak = peak;
}
// 第91回 (I42): 衝撃波の輪を 3 輪の プールに — 型かえの閃光と 技の閃光が 重なっても
//   切り替わらない。見えていない輪は描画されない (draw call は 場面の間 不変)。
const bossShockGeo = new THREE.RingGeometry(0.82, 1, 48);
const bossShockRings = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
    depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  m.color.setRGB(1.7, 1.15, 0.68); // 暖かい HDR (輪のふちがブルームに載る)
  const ring = new THREE.Mesh(bossShockGeo, m);
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  scene.add(ring);
  bossShockRings.push(ring);
}
const bossShockRing = bossShockRings[0]; // 池の最初の輪 (点検の口との互換)
const bossShockMat = bossShockRing.material;
const shockEchoes = []; // { at, x, y, z, r, peak } — 発火待ちの 残響の輪 (第91回)
const SHOCK_COL_WARM = [1.7, 1.15, 0.68]; // 既定の暖色 HDR (第91回から)
const SHOCK_COL_HOT = [2.05, 0.92, 0.55]; // 重い着弾の hotter な変奏 (赤寄り — 命 3 の出来事)
function fireShockRing(x, y, z, radius, peak, at, col) {
  let ring = null;
  for (const r of bossShockRings) if (!r.visible) { ring = r; break; }
  if (!ring) ring = bossShockRings[0]; // 全部 使用中なら 最初の輪を 取りかえす (残響が 譲る)
  ring.position.set(x, y, z);
  // 第145回: 色を 呼び出しごとに 選べる (無い時は 既定の暖色へ 戻す — 池を 使い回すので
  // 前の呼び出しの 色が 残らないように 毎回 セットする)
  const c = col || SHOCK_COL_WARM;
  ring.material.color.setRGB(c[0], c[1], c[2]);
  ring.visible = true;
  ring.userData.at = at != null ? at : elapsed;
  ring.userData.r = radius;
  ring.userData.peak = peak;
  ring.scale.set(1, 1, 1);
}
// 第145回 (I05・4周目): 敵が 灯台に 着いた 瞬間の 衝撃 — 「着いた」が 灯台の 足もとで
// 出来事に なる。前は 灯台の光が 弱まり 命の表示が 赤く 光るだけで、着いた 所には
// 何も 残らなかった。衝撃波の輪の 池を 使い回す (包絡は 既存どおり 0.3 秒以上
// = 点滅の 決まり遵守)。大きい敵 (命 3) と ボスは もっと 大きく hotter な 輪 +
// 残響の 輪 (二連の 拍)。ちりは 粒プールから (道と 敵を 隠さない量)。
function spawnLeakDust(x, y, z, n, r, g, b) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.4 + Math.random() * 2.2;
    addParticle(x + Math.cos(a) * 0.5, y + 0.15, z + Math.sin(a) * 0.5,
      Math.cos(a) * sp, 0.7 + Math.random() * 1.1, Math.sin(a) * sp,
      0.5 + Math.random() * 0.35, r, g, b, 1.3, 1.7);
  }
}
function spawnLeakImpact(heavy, boss) {
  const lp = lighthouse.position;
  const y = lp.y + 0.15; // 地面のすぐ上 (門の 準備の輪 と 同じ 高さの 言葉)
  if (boss) {
    fireShockRing(lp.x, y, lp.z, 7.5, 0.5, null, SHOCK_COL_HOT);
    shockEchoes.push({ at: elapsed + 0.35, x: lp.x, y, z: lp.z, r: 4.6, peak: 0.3 });
    spawnLeakDust(lp.x, y, lp.z, 20, 1.25, 0.72, 0.46);
  } else if (heavy) {
    fireShockRing(lp.x, y, lp.z, 5.2, 0.42, null, SHOCK_COL_HOT);
    shockEchoes.push({ at: elapsed + 0.35, x: lp.x, y, z: lp.z, r: 3.2, peak: 0.26 });
    spawnLeakDust(lp.x, y, lp.z, 14, 1.2, 0.78, 0.5);
  } else {
    fireShockRing(lp.x, y, lp.z, 3.1, 0.3);
    spawnLeakDust(lp.x, y, lp.z, 8, 1.05, 0.82, 0.58);
  }
}

function spawnBossShock(x, y, z, radius) {
  fireShockRing(x, y, z, radius, 0.5);
  // 残響 (第91回): 0.35 秒後にもうひとつ 小さい・うすい 輪 — 衝撃波が 「二連の 拍」で 読める
  shockEchoes.push({ at: elapsed + 0.35, x, y, z, r: radius * 0.62, peak: 0.28 });
  // 地面に雲のちりが舞い上がる (雲色の粒・重力弱め・drag 強め)
  for (let i = 0; i < 14; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 2.2 + Math.random() * 3.0;
    addParticle(x + Math.cos(a) * 0.6, y + 0.2, z + Math.sin(a) * 0.6,
      Math.cos(a) * sp, 0.8 + Math.random() * 1.2, Math.sin(a) * sp,
      0.6 + Math.random() * 0.4, 0.95, 0.88, 0.80, 1.2, 1.8);
  }
}
// 場面の光の柱 (第136回・I42 3周目): 大きな場面の 縦の光 — ボスの登場 (門から空へ)・型かえ・
//   閃光・ボスの死。灯台の光の柱 と 同じ 言葉 (頂へ 行くほど 消える 頂点色 + 加算合成)。
//   包絡は 全部 0.3 秒以上 (点滅の決まり遵守)。普段は invisible (draw call 0)・場面の間だけ 見える。
const scenePillarGeo = fadeConeGeo(1, 1, 12, 6, false);
const scenePillars = [];
for (let i = 0; i < 3; i++) {
  const m = new THREE.MeshBasicMaterial({
    transparent: true, opacity: 0, vertexColors: true,
    blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false,
  });
  const mesh = new THREE.Mesh(scenePillarGeo, m);
  mesh.visible = false;
  scene.add(mesh);
  scenePillars.push(mesh);
}
// 柱を 1本 立てる (y = 地面の 高さ。柱は そから 上へ 立つ)。o: { r, h, peak, rise, fall, color }
function fireScenePillar(x, y, z, o) {
  let mesh = null;
  for (const p of scenePillars) if (!p.visible) { mesh = p; break; }
  if (!mesh) mesh = scenePillars[0]; // 全部 使用中なら 最初の柱を 取りかえす (残響が 譲る)
  mesh.position.set(x, y + o.h / 2, z);
  mesh.rotation.y = Math.random() * Math.PI;
  mesh.material.color.setRGB(o.color[0], o.color[1], o.color[2]);
  mesh.material.opacity = 0;
  mesh.visible = true;
  mesh.userData.at = elapsed;
  mesh.userData.r = o.r;
  mesh.userData.h = o.h;
  mesh.userData.rise = o.rise;
  mesh.userData.fall = o.fall;
  mesh.userData.peak = o.peak;
  mesh.userData.rot0 = mesh.rotation.y;
}

// 毎フレームの包絡 (updateWorld から呼ぶ)。門の光のあふれの値を返す。
function updateSceneFx(t) {
  // 門の光のあふれ: 0.4 秒で上がり・2.0 秒で下がる (第91回: ボスの登場は 2 連 — 盛りが 2 回)
  const gs = t - gateSurgeAt;
  let gsEnv = 0;
  if (gs >= 0 && gs < 2.4) gsEnv = gs < 0.4 ? gs / 0.4 : Math.max(0, 1 - (gs - 0.4) / 2.0);
  const gs2 = t - gateSurge2At;
  if (gs2 >= 0 && gs2 < 2.4) gsEnv += gs2 < 0.4 ? gs2 / 0.4 : Math.max(0, 1 - (gs2 - 0.4) / 2.0);
  // 閃光の点の光: 0.35 秒で上がり・1.45 秒で下がる
  if (bossFlashLight.visible) {
    const bf = t - bossFlashAt;
    const env = bf < 0.35 ? bf / 0.35 : Math.max(0, 1 - (bf - 0.35) / 1.45);
    bossFlashLight.intensity = bossFlashPeak * env;
    if (env <= 0) { bossFlashLight.visible = false; bossFlashLight.intensity = 0; }
  }
  // 残響の輪の発火 (第91回): 時刻が来たら 池から 輪を 1 つ 立てる (ちりや 次の残響は 無し)
  for (let i = shockEchoes.length - 1; i >= 0; i--) {
    if (t >= shockEchoes[i].at) {
      const e = shockEchoes.splice(i, 1)[0];
      fireShockRing(e.x, e.y, e.z, e.r, e.peak, t);
    }
  }
  // 場面の光の柱 (第136回): 立ち上がって・ゆっくり 減衰する。あいだ  slowly 回りながら 広がる
  //   (包絡は 全部 0.3 秒以上 — 点滅の 決まり遵守)。収束したら 隠す (draw call 0 に 戻る)。
  for (const p of scenePillars) {
    if (!p.visible) continue;
    const u = p.userData;
    const pt = t - u.at;
    const total = u.rise + u.fall;
    if (pt < 0) { p.material.opacity = 0; continue; }
    if (pt >= total) { p.visible = false; p.material.opacity = 0; continue; }
    const env = pt < u.rise ? pt / u.rise : Math.pow(1 - (pt - u.rise) / u.fall, 2);
    p.material.opacity = u.peak * env;
    const gk = pt / total;
    const s = 1 + gk * 0.3;
    p.scale.set(u.r * s, u.h * (1 + gk * 0.1), u.r * s);
    p.rotation.y = u.rot0 + t * 0.3;
  }
  // 準備の輪 (第97回): build の 間、門の足もとで 残り秒と ともに しぼむ。
  //   波を 呼んだ 瞬間は 外へ 広がって 0.7 秒で 消える (包絡は 0.3 秒以上 の 決まり遵守)。
  //   build で 無い時は 隠す (波の 最中・ボス・結果の 画面では draw call を 足さない)。
  {
    const bs = t - gatePrepBurstAt;
    if (bs >= 0 && bs < 0.7) {
      gatePrepRing.visible = true;
      const k = bs / 0.7;
      const s = 1 + 1.7 * k;
      gatePrepRing.scale.set(s, s, 1);
      gatePrepRing.material.opacity = 0.55 * (1 - k) * (1 - k);
    } else if (S.phase === 'build') {
      gatePrepRing.visible = true;
      const k = Math.max(0, Math.min(1, S.buildTimer / BALANCE.prepTime)); // 1 = 始めたて・0 = 残り無し
      const s = 0.55 + 0.45 * k; // 残り秒が 減るほど 門へ しぼむ
      gatePrepRing.scale.set(s, s, 1);
      let op = 0.22 + 0.20 * (1 - k); // 残り時間が 少ないほど 濃く
      if (S.buildTimer <= 5) op += 0.12 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.1)); // HUD の warn と 同じ 1.1 Hz
      gatePrepRing.material.opacity = op;
    } else if (gatePrepRing.visible) {
      gatePrepRing.visible = false;
      gatePrepRing.material.opacity = 0;
    }
  }
  // 衝撃波の輪 (プール): 1.2 秒かけて半径へ広がり、0.3 秒かけて上がる (うすく なめらかに消える)
  for (const ring of bossShockRings) {
    if (!ring.visible) continue;
    const sec = t - ring.userData.at;
    const k = sec / 1.2;
    if (k >= 1) { ring.visible = false; ring.material.opacity = 0; }
    else if (k >= 0) {
      const r = 1 + k * ring.userData.r;
      ring.scale.set(r, r, 1);
      ring.material.opacity = ring.userData.peak * Math.min(1, sec / 0.3) * (1 - k) * (1 - k);
    }
  }
  return gsEnv;
}

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _v = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _sv = new THREE.Vector3(1, 1, 1);
const _colWhite = new THREE.Color(1, 1, 1);
const _colHeavy = new THREE.Color(0.86, 0.70, 0.55); // 大きい歩き手は深い真鍮色
const _colBird = new THREE.Color(1.12, 0.98, 0.78);  // 鳥は明るい桃橙の真鍮色 (歩き手と区別される)
const _colSlime = new THREE.Color(1.06, 0.99, 0.94); // スライムはうすい桃白の雲色 (機械の敵と区別される)
const _colHit = new THREE.Color();
const _colHot = new THREE.Color(2.25, 1.65, 1.05);  // 当たった時の熱い光 (1 を超えてブルームに載せる・第54回にもう少し明るく)
const _colArc = new THREE.Color(1.5, 1.78, 2.6);   // 雷に当たった時の電気の帯 (第151回・筋の光の青白と同じ家族・1 を超えてブルームに載る)
const _colFrost = new THREE.Color(0.68, 0.84, 1.12); // 遅くなった敵の霜の印 (うす青・青を少し超えて冷たく見える)

// 敵の今いる世界の位置 (道の上 + 鳥は高い所を飛ぶ)。狙いや粒の位置はすべてここから読む
// ひるみ (第148回・I08・4周目): 爆ぜに 吹き飛ぶ 地上の敵の 物理的な 反応。
// 爆ぜる塔の 傷は 「範囲」なのに、当たった 敵は 従来 傷を 黙って 受けるだけ
// (hitFlashの 染まりだけ) で、遊ぶ 距離 (dist 55) では 「爆ぜに 当たった」が
// 出来事として 読めていなかった。ARTの 動きの 項目にある ひるみを 爆ぜの 反応に。
// 爆ぜの 中心から 遠ざかる 横方向へ 押して 放物線の 包絡で にもどす (真ん中で 峰・
// 両端で 0 = なめらかな 立ち上がり/下がり・点滅の 決まりには 触れない)。
// 見かけの だけ: 傷の 半径と 経路の 進みは e.route.pathPosの まま (splashの ループと
// updateEnemiesは この オフセットを 読まない) ので 遊びの 計算は 不変。
const SHOVE_DUR = 0.34; // 秒 (ひるみの 長さ)
function enemyWorldPos(e, out) {
  (e.route || ROUTE).pathPos(e.d, out);
  if (e.flying) out.y += e.flyY;
  if (e.shoveT > 0) {
    const u = 1 - e.shoveT / SHOVE_DUR; // 0 → 1
    const env = u * (1 - u) * 4; // 放物線: 真ん中で 峰・両端で 0
    out.x += e.shoveX * env;
    out.z += e.shoveZ * env;
  }
  return out;
}

// 敵の 音の 名前 (第124回・3周目): 当たる音 (hit) と 倒す音 (kill) で 共有する —
// 両方とも「何が 起きたか」を 種ごとに 耳で 読めるように (倒す音は 第31回から
// 種ごとに 違うのので、当たる音も 続けた)。順は boss > golem > slime (大小) > bird > heavy > walker。
function enemySoundKind(e) {
  return e.boss ? 'boss' : e.golem ? 'golem' : e.slime ? (e.small ? 'slimeS' : 'slime') : e.flying ? 'bird' : e.heavy ? 'heavy' : 'walker';
}

// 敵ごとの取り分 (倒した時のお金) と 灯台に着いた時の命の減り方
// heavy = 大きい歩き手 (波 3 以降に少しだけ混ざる): 大きくて遅い・体力が多い・命を 3 減らす
// bird = ゼンマイの鳥 (ステージ 1 の後半の波から混ざる): 速い・体力は少ない・空を飛ぶ (爆ぜる塔は撃てない)
// slime = 雲のスライム (ステージ 1 の波 3 以降に混ざる): 跳ねて進む・倒すと小さなスライム 2 つに分かれる
// golem = 石のゴーレム (ステージ 1 の波 6〜7 に少し・最後の波に 1 体): 遅い・硬い (速く撃つ塔の傷を減らす)・
//   体力が多い・重く歩く・頭の上に体力の帯・命を 3 減らす
// small = 小さなスライム (分裂でのみ生まれる): 大きくない・速い・これ以上は分れない
function spawnEnemy(d = 0, heavy = false, bird = false, slime = false, small = false, golem = false, route = null) {
  if (enemies.length >= MAX_ENEMIES) return false;
  const wave = Math.max(1, S.wave);
  S.kindsSeen.add(golem ? 'golem' : slime ? 'slime' : bird ? 'bird' : 'walker');
  // 経路 (回 26・回 71): 鳥は 空の道がある地図なら 空の道から 1 つを選ぶ。
  // 他は 現在の地上の道。ステージ 2 は 分かれ道 (groundRoutes) なので 北か南を randomly に 選ぶ。
  const r = route || (bird && aerialRoutes
    ? aerialRoutes[(Math.random() * aerialRoutes.length) | 0]
    : groundRoutes
      ? groundRoutes[(Math.random() * groundRoutes.length) | 0]
      : ROUTE);
  const rnd = (ab) => ab[0] + Math.random() * (ab[1] - ab[0]); // [遅い, 速い] から引く
  // 第86回 (I36): stageMul を 実際に 掛ける — 表には 「ステージが上がるごとに 掛け算で 硬くする」
  // と 書いてあったけれど 掛ける所に 繋がっていなくて、ステージ 2/3 が ステージ 1 と 同じ 体力で 出ていた。
  // ボスは ここを 通らない (spawnBoss は STAGES の boss.hp を そのまま使う) ので ボスには 効かない。
  const sm = BALANCE.stageMul[Math.min(S.stage, BALANCE.stageMul.length) - 1] || 1;
  const hp = Math.round((golem
    ? BALANCE.hp.golem(wave) // 体力が多い (歩き手の約 4 倍)
    : slime
      ? (small ? BALANCE.hp.slimeSmall(wave) : BALANCE.hp.slime(wave)) // 大きいのは歩き手より少し硬い
      : bird
        ? BALANCE.hp.bird(wave) // 歩き手の約半分 (速いので即倒しにはしない)
        : BALANCE.hp.walker(wave) * (heavy ? BALANCE.hp.heavyMul : 1)) * sm);
  const hopDur = slime ? (small ? 0.55 : 0.8) : 1; // 跳ねの周期 (秒)
  enemies.push({
    d, hp, maxHp: hp,
    speed: golem
      ? rnd(BALANCE.speed.golem) // 遅い (歩き手の約 1/3)
      : slime
        ? (small ? rnd(BALANCE.speed.slimeSmall) : rnd(BALANCE.speed.slime)) // 跳ね中の平均の速さ
        : bird
          ? rnd(BALANCE.speed.bird) // 歩き手の約 1.6 倍の速さ
          : rnd(BALANCE.speed.walker) * (heavy ? BALANCE.speed.heavyMul : 1),
    ph: Math.random() * Math.PI * 2,
    alive: true,
    hitFlash: 0, // 当たった直後は少し光る (秒)
    arcFlash: 0, arcFlashMax: 0, // 雷に当たった時の電気の帯 (第151回・秒・硬い敵は 長い)
    shoveT: 0, shoveX: 0, shoveZ: 0, // ひるみ (第148回): 爆ぜに 吹き飛ぶ 押し出し (見かけの だけ)
    slowT: 0, // 霜の塔で遅くなった残り時間 (秒)。0 の時は通常的速度
    frostPop: 0, // 霜の結晶が からだに 生える 立ち上がり (秒)。第104回
    flying: bird, // 空の敵は爆ぜる塔の届かない
    flyY: bird ? (r.aerial ? 0.9 + Math.random() * 0.5 : 2.3 + Math.random() * 0.6) : 0, // 道の上の高い所を飛ぶ高さ (空の道の上は輪のすぐ上)
    route: r, // 歩く経路 (ステージ 3 は地上の道か空の道 2 本のどれか)
    flapPh: Math.random() * Math.PI * 2, // 羽ばたきの位相 (鳥ごとの拍をずらす)
    heavy,
    slime, small, // 雲のスライム (small は分裂でのみ。これ以上は分れない)
    golem, // 石のゴーレム (積石・重く歩く)
    hard: golem, // 雷の塔の hardBonus がかる (cur.heavy || cur.hard を見る)
    gsK: null, // 歩容の 足音 カウント (第64回。updateEnemyInstances の 最初のフレームで 遅延初期化)
    hopDur,
    hopH: slime ? (small ? 0.5 : 0.75) : 0, // 跳ねの高さ
    hopT: Math.random() * hopDur, // 跳ねの位相 (スライムごとに拍をずらす)
    hopAir: false, // 空気の区間にいるか (着地の 粒を 区間が変わった時だけ 出すため)
    splitPop: 0, // 分裂で生まれたての小さなスライムの 育つ 立ち上がり (秒)。0 = 分裂での出生ではない (第110回)
    scale: golem ? 1.35 : (heavy ? 1.6 : (small ? 0.55 : (bird ? 0.9 + Math.random() * 0.2 : 1))), // 鳥は少しだけ規模が変わる (群れにばらつき)
    leakDamage: golem ? 3 : 1, // 灯台に着いた時の命の減り方 (ゴーレムは 3)
    reward: golem
      ? BALANCE.reward.golem(wave) // 体力に見合った取り分
      : slime
        ? (small ? BALANCE.reward.slimeSmall(wave) : BALANCE.reward.slime(wave))
        : bird ? BALANCE.reward.bird(wave) : BALANCE.reward.walker(wave) * (heavy ? BALANCE.reward.heavyMul : 1),
  });
  return true;
}

// 大きいスライムが倒れた時の分裂の予約 (updateEnemies の回し終わりで処理する。
// 弾や雷のループの途中だと「生まれたての小さなスライムが同じ経路で再び傷を受ける」ので遅らせる)
const pendingSlimeSplits = [];
// 第110回: 分裂で生まれたての小さなスライムが 小さな雲から 育つ 立ち上がり (秒)。
// 「倒すと 2 つに分かれる」の 署名は、従来は 2 体とも 全サイズで instant に 現れて
// 出来事として 読めていなかった (群れの中で「湧いた」に 読めた)。育ちと 足元の 雲の
// ぱふで 「ここで 2 つに 分かれた」を 動きで 語る (遊びの計算は 不変)。
const SLIME_SPLIT_POP = 0.28;

function updateEnemyInstances(t) {
  let n = 0;
  let bn = 0; // 鳥の取り分 (birdBodyIM / birdWingIM の index)
  let sn = 0; // スライムの取り分 (slimeIM の index)
  let gn = 0; // ゴーレムの取り分 (golemIM / golemLegIM の index)
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.boss) continue; // ボスは別の mesh (updateBoss が動かす)
    enemyWorldPos(e, _v);
    e.route.pathDir(e.d, _v2);
    const yaw = Math.atan2(_v2.x, _v2.z);
    let tint = e.slime ? _colSlime : (e.flying ? _colBird : (e.heavy ? _colHeavy : _colWhite));
    if (e.arcFlash > 0) {
      // 雷に当たった時の電気の帯 (第151回・I11): からだが 筋の光の青白に 染まる —
      // 「雷に 当たった」が 筋ではなく からだの側で 読める。硬い敵は 帯が 長い
      // (arcFlashMax 0.45) — 「雷が 硬いのに 噛み込んだ」の 残り光。減衰は smoothstep (hitFlash と 同じ 約束)
      const ak = Math.min(1, e.arcFlash / (e.arcFlashMax || 0.28));
      tint = _colHit.copy(tint).lerp(_colArc, ak * ak * (3 - 2 * ak));
    } else if (e.hitFlash > 0) {
      // 当たった直後は熱い色で少し光る (instanceColor だけで描く)
      // 減衰は smoothstep (第54回: 線形よりやわらかい包絡。光ってすっと引く)
      const hk = Math.min(1, e.hitFlash / 0.22);
      tint = _colHit.copy(tint).lerp(_colHot, hk * hk * (3 - 2 * hk));
    } else if (e.slowT > 0) {
      // 遅くなった敵には霜の印 (うす青に染まる。メッシュは増やさず draw call も不変)
      tint = _colHit.copy(tint).lerp(_colFrost, 0.62);
    }
    _sv.setScalar(e.scale);
    if (e.flying) {
      // 鳥 (第62回・2周目): 羽ばたと滑走の周期 + 曲がりでのバンク。
      // 羽ばたき区間: 従来の拍 (11 ラジアン/秒・振幅 0.85) で翼が上下する。
      // 滑走区間: 翼は少し持ち上げた角度で保たれ、からだはゆっくり浮く —
      // 群れが「羽ばたいて、滑って、また羽ばたく」として読める (一定の震えではない)。
      // 包絡は 0.25 秒の smoothstep (急な on/off がない・点滅の決まりと同じ言葉)。
      // バンク: 経路の向きを前後 ±1.1 単位で中央差分し、進む軸のまわりに傾ける
      // (場所なめらかなので毎フレームの状態は要らない。端では 0 に収束する)。
      const u = (t / BIRD_FLAP_CYCLE + e.flapPh / (Math.PI * 2)) % 1;
      const w = 0.25 / BIRD_FLAP_CYCLE; // 包絡の立ち上がり/下がり (0.25 秒)
      let env;
      if (u < w) env = u / w;
      else if (u < 0.6 - w) env = 1;
      else if (u < 0.6) env = (0.6 - u) / w;
      else env = 0;
      env = env * env * (3 - 2 * env); // smoothstep
      const hold = 0.2 + 0.08 * Math.sin(e.flapPh * 1.7); // 滑走の保ち角 (鳥ごとに少し違う)
      // 第109回: 拍の 位相を わずかに ねじめる — 下ろし (力の  stroke) を 速く、
      // 上げ (戻し) を ゆっくり。純粋な sin 波では 遊ぶ 距離 (dist 55) で 羽ばたきが
      // 「一定の 震え」に 読めて いた。ねじりによって 一周期が 「一押し・一戻し」の
      // 非対称な 動きになり、飛ぶことが 動きで 読める。
      const th = t * 11 + e.flapPh;
      const thw = th + 0.3 * Math.sin(2 * th);
      const flap = Math.sin(thw) * 0.85;
      const wing = hold + env * (flap - hold); // 滑走では hold に収束・羽ばたきでは flap へ戻る
      const bob = env * (Math.sin(thw - 0.9) * 0.1)
                + (1 - env) * (Math.sin(t * 2.0 + e.flapPh) * 0.05); // 滑走はゆっくり浮く
      // 第109回: 羽の よじり (twist) と  stroke に 同期した 上体の 少しの 前傾 (pitch)。
      // 翼は 転がすだけの 平らな 板なので、遊ぶ 距離では 下ろしと 上げの 見せ面が
      // 変わらず、羽ばたきが 震えに 読めて いた。よじりで 下ろしは 面を 見せ (光を
      // 受ける)、上げは よじって 縁を 空気へ (シルエットが 細い) — 一周期に 「明るく
      // 一回到す」が 入って 飛ぶことが 動きで 読める。よじりは 上げに だけ 半波
      // (cos の 正の 側)、前傾は ±0.05 ラジアン — どちらも 滑走 (env = 0) では
      // 0 に 収束するので 滑走は きれいなまま。
      const stroke = Math.cos(thw); // > 0 = 上げ (戻し)・< 0 = 下ろし (力)
      const twist = env * (0.5 + 0.5 * stroke) * 0.6;
      const pitch = env * stroke * 0.05;
      // バンク (dyaw > 0 = 左の曲がり = 左翼を下げる bank 負。ART の「飛ぶ (羽ばたく)」の読み上げ)
      e.route.pathDir(e.d - 1.1, _v3);
      const yawA = Math.atan2(_v3.x, _v3.z);
      e.route.pathDir(e.d + 1.1, _v3);
      const yawB = Math.atan2(_v3.x, _v3.z);
      let dyaw = yawB - yawA;
      if (dyaw > Math.PI) dyaw -= Math.PI * 2;
      if (dyaw < -Math.PI) dyaw += Math.PI * 2;
      let bank = -dyaw * 2.0;
      if (bank > 0.45) bank = 0.45;
      if (bank < -0.45) bank = -0.45;
      _q.setFromAxisAngle(_UP_Y, yaw);
      _q2.setFromAxisAngle(_X_AXIS, pitch); // 第109回: stroke に 同期した 少しの 前傾 (ローカル X = 右)
      _q.multiply(_q2);
      _q2.setFromAxisAngle(_Z_AXIS, bank);
      _q.multiply(_q2);
      _m.compose(_v2.set(_v.x, _v.y + bob, _v.z), _q, _sv);
      birdBodyIM.setMatrixAt(bn, _m);
      birdBodyIM.setColorAt(bn, tint);
      // 翼 2 枚 (肩の少し上。からだのバンクを共有し、左右は逆向きに回して
      // 両方の翼先が同時に上がる。バンクの時は内側の翼先が下になる)
      const wingY = _v.y + bob + 0.06;
      for (let wi = 0; wi < 2; wi++) {
        const left = wi === 0;
        _q.setFromAxisAngle(_UP_Y, yaw);
        _q2.setFromAxisAngle(_Z_AXIS, bank + (left ? wing : -wing));
        _q.multiply(_q2);
        // 第109回: よじり — 翼の 自身の軸 (ローカル X = 翼先) のまわりに 回す。
        // 左翼は 正の角度で 前縁が 下がる (よじって 縁を 空気へ)。右翼は 鏡なので
        // 符号を 逆にして 世界で 左右対称の よじりに する。
        _q.multiply(_q2.setFromAxisAngle(_X_AXIS, left ? twist : -twist));
        if (!left) {
          _q2.setFromAxisAngle(_UP_Y, Math.PI); // 右翼は鏡 (翼先が -x を向く)
          _q.multiply(_q2);
        }
        _m.compose(_v2.set(_v.x, wingY, _v.z), _q, _sv);
        birdWingIM.setMatrixAt(bn * 2 + wi, _m);
        birdWingIM.setColorAt(bn * 2 + wi, tint);
      }
      bn++;
      continue;
    }
    if (e.slime) {
      // 跳ね: 空気の区間は放物線で上がりながら伸び、着地の区間は つぶれて 戻る
      // (hopT は updateEnemies でしか進まない = 一時停止では凍る。動きと同じ決まり)
      // 第63回: つぶれと伸びを 周期の 全体で 連続な曲線にした — 旧版は 着地の瞬間 (u=0.55)
      // に sy 1.1→0.8 / sxz 0.95→1.16 と 跳ね替えが あり、着地が パチンと 読まれた。
      //   空気 (u<0.55): 離陸と着地で 伸び (1.12)、頂上で  relax (0.98) + 進む向きへ 前傾
      //   地面 (u>=0.55): 着地の 衝撃 つぶれ (0.76) → 戻りの わずかな 張り (1.05) → 離陸の 準備 伸び (1.12)
      //   地面の 終端 = 空気の 始点 なので 周期の 境目で 角度も scaleも 続いている
      const u = (e.hopT % e.hopDur) / e.hopDur;
      let y = 0, sy, pitch = 0;
      if (u < 0.55) {
        const k = u / 0.55;
        y = e.hopH * 4 * k * (1 - k);
        sy = 1.12 - 0.14 * Math.sin(Math.PI * k);
        pitch = 0.16 * Math.sin(Math.PI * k); // 頂上で いちばん 前に 傾く (端では 0 に 収束)
      } else {
        const g = (u - 0.55) / 0.45;
        const ss = (t) => t * t * (3 - 2 * t); // smoothstep (急な 変化を 無くす)
        if (g < 0.22) sy = 1.12 - 0.36 * ss(g / 0.22);        // 衝撃 つぶれ
        else if (g < 0.62) sy = 0.76 + 0.29 * ss((g - 0.22) / 0.4); // 戻り (わずかに 張る)
        else sy = 1.05 + 0.07 * ss((g - 0.62) / 0.38);        // 離陸の 準備 (伸び)
      }
      const sxz = 1 - (sy - 1) * 0.75; // 体積に 近い 感じ: 縦に 伸びたら 横は しめる
      // 第110回: 分裂で生まれたては 18% から 育つ (smoothstep・終端は ちょうど 1 = 育ち尽きた瞬間に 跳ね替えがない)
      let pop = 1;
      if (e.splitPop > 0) {
        const q = 1 - e.splitPop / SLIME_SPLIT_POP;
        pop = 0.18 + 0.82 * (q * q * (3 - 2 * q));
      }
      _q.setFromAxisAngle(_UP_Y, yaw);
      if (pitch > 0) {
        // 進む軸の 右まわりに 傾ける (正の角度で 上体が 進む向きへ 倒れる)
        _q2.setFromAxisAngle(_v3.set(Math.cos(yaw), 0, -Math.sin(yaw)), pitch);
        _q.premultiply(_q2);
      }
      _sv.set(sxz * e.scale * pop, sy * e.scale * pop, sxz * e.scale * pop);
      _m.compose(_v2.set(_v.x, _v.y + y, _v.z), _q, _sv);
      slimeIM.setMatrixAt(sn, _m);
      slimeIM.setColorAt(sn, tint);
      sn++;
      continue;
    }
    if (e.golem) {
      // 重く歩く (第64回・2周目): 歩容を 歩いた距離 (e.d) で 駆動する —
      //   拍が 実際の速さに 従う (速いゴーレムは 多く 歩く。霜では 歩も ゆっくり。一時停止では 凍る —
      //   e.d は updateEnemies でしか 進まない)。旧版は 時間打ち (2.6 ラジアン/秒) で、
      //   足の 速さと からだの 速さが ずれて いた。
      //   足場: 支持区間 (半分) は 足を まっすぐ 後ろへ (地面で 滑らない・歩幅は GOLEM_STRIDE)、
      //   振り区間は smoothstep で 持ち上げて 前へ 戻す (真ん中で 一番 高く・両端で 0)。
      //   第111回: 沈みと 潰れを 深く — 「重く歩く」が dist 55 で 読める 振幅へ。
      //   からだ: 足音ごとに なめらかに 沈む (cos 2×拍・折れ目なし) + 少し 前傾 + 進む軸のまわりの揺れ。
      //   足音の 時に 足下へ 小さい 石の ちり (既存の 粒プール・光らない)。
      const stepPh = e.d * GOLEM_GAIT_K + e.ph;
      const strike = 0.5 + 0.5 * Math.cos(2 * stepPh); // 足音の 瞬間 1・歩の 真ん中 0
      // 第111回: 沈みを 深く (−0.085 → −0.14) + 着地の 潰れを 足した —
      //   dist 55 では 旧版の 沈みが 約 2 px しか なく、重く歩きが 「滑って いる」に
      //   読めて いた。足音の 瞬間に からだが 縦に 少し つぶれる (strike² の 包絡 =
      //   なめらか・e.d 駆動なので 一時停止では 凍る・霜では 歩も ゆっくり)。
      const bob = -0.14 * strike; // 足音で 沈む (重さのある 上下・なめらかな 包絡)
      const roll = Math.sin(stepPh) * 0.045; // 進む軸のまわりの 揺れ
      const pitch = 0.04 + 0.025 * strike; // 少し 前傾 (沈む時に 余計に 傾く = 重さが 座る)
      const sq = strike * strike; // 潰れは 足音の 瞬間に 寄せる (strike² も なめらか)
      const fx = _v2.x, fz = _v2.z; // 進む向き (pathDir)
      _q.setFromAxisAngle(_UP_Y, yaw);
      _q2.setFromAxisAngle(_Z_AXIS, roll); // ローカル Z = 進む向き
      _q.multiply(_q2);
      _q2.setFromAxisAngle(_X_AXIS, pitch); // ローカル X = 右向き (正の角度で 上体が 進む向きへ)
      _q.multiply(_q2);
      _sv.set(e.scale * (1 + 0.03 * sq), e.scale * (1 - 0.06 * sq), e.scale * (1 + 0.03 * sq));
      _m.compose(_v2.set(_v.x, _v.y + bob * e.scale, _v.z), _q, _sv);
      golemIM.setMatrixAt(gn, _m);
      _sv.setScalar(e.scale); // 足は 普通の 大きさで 描く (からだの 潰れを 足へ 引き継がない)
      golemIM.setColorAt(gn, tint);
      // 足 2 本 (支持と振りの 交互。支持の 足は 地面に 付いて 滑らない)
      const rx = Math.cos(yaw), rz = -Math.sin(yaw); // 右向き
      const stride = GOLEM_STRIDE / e.scale; // 歩幅は ワールド単位 (行列では e.scale を 掛けるので 割って 戻す)
      const TAU = Math.PI * 2;
      for (let li = 0; li < 2; li++) {
        const side = li === 0 ? -1 : 1;
        let p = (stepPh + (li === 0 ? 0 : Math.PI)) % TAU;
        if (p < 0) p += TAU;
        let fwd, lift;
        if (p < Math.PI) {
          // 支持: 足は 地面に 付いたまま まっすぐ 後ろへ (相対速度 = からだの 逆)
          fwd = stride * (1 - 2 * (p / Math.PI));
          lift = 0;
        } else {
          // 振り: smoothstep で 前へ 戻る (真ん中で 持ち上がり・着地と 踏み込みの 瞬間は 0)
          const k = (p - Math.PI) / Math.PI;
          const ss = k * k * (3 - 2 * k);
          fwd = -stride + 2 * stride * ss;
          lift = Math.sin(Math.PI * k) * 0.21; // 第111回: 0.16 → 0.21 (振り上げが 遊ぶ距離で 読める 高さへ)
        }
        _q.setFromAxisAngle(_UP_Y, yaw);
        _m.compose(_v2.set(
          _v.x + rx * side * 0.3 * e.scale + fx * fwd * e.scale,
          _v.y + (0.3 + lift) * e.scale,
          _v.z + rz * side * 0.3 * e.scale + fz * fwd * e.scale), _q, _sv);
        golemLegIM.setMatrixAt(gn * 2 + li, _m);
        golemLegIM.setColorAt(gn * 2 + li, tint);
      }
      // 足音の 石の ちり: 支持/振り の 境目 (stepPh が π の 倍数を 超えた) を 跨いだ時だけ。
      // 偶数 k = 左足 (足 0)・奇数 k = 右足 (足 1) が 着く
      const kNow = Math.floor(stepPh / Math.PI);
      if (e.gsK == null) e.gsK = kNow;
      else if (kNow !== e.gsK) {
        e.gsK = kNow;
        spawnGolemStepDust(e, yaw, kNow % 2 === 0 ? -1 : 1);
      }
      gn++;
      continue;
    }
    const bob = Math.sin(t * (e.heavy ? 5 : 9) + e.ph) * 0.05 * (e.heavy ? 1.4 : 1);
    // 胴
    _q.setFromAxisAngle(_UP_Y, yaw);
    _m.compose(_v.clone().setY(_v.y + 0.52 + bob), _q, _sv);
    bodyIM.setMatrixAt(n, _m);
    bodyIM.setColorAt(n, tint);
    // ゼンマイの鍵 (背中・回す)
    _v2.multiplyScalar(-1); // 後ろ向き
    const keyPos = _v.clone();
    keyPos.addScaledVector(_v2, 0.34);
    keyPos.y += 0.55 + bob;
    _q.setFromUnitVectors(_Z_AXIS, _v2.clone().normalize());
    _q2.setFromAxisAngle(_Z_AXIS, t * (e.heavy ? 6 : 10) + e.ph);
    _q.multiply(_q2);
    _m.compose(keyPos, _q, _sv);
    keyIM.setMatrixAt(n, _m);
    keyIM.setColorAt(n, tint);
    // 足 2 本 (交互に前へ)
    const step = Math.sin(t * (e.heavy ? 5 : 9) + e.ph);
    for (let li = 0; li < 2; li++) {
      const side = li === 0 ? -1 : 1;
      const fwd = (li === 0 ? step : -step) * 0.16;
      _v.clone();
      const foot = _v.clone();
      foot.x += Math.cos(yaw) * side * 0.16 + _v2.x * -fwd;
      foot.z += -Math.sin(yaw) * side * 0.16 + _v2.z * -fwd;
      foot.y = _v.y + 0.17 * e.scale; // 大きい敵は足が床に沈まないように
      _q.setFromAxisAngle(_UP_Y, yaw);
      _m.compose(foot, _q, _sv);
      legIM.setMatrixAt(n * 2 + li, _m);
      legIM.setColorAt(n * 2 + li, tint);
    }
    n++;
  }
  bodyIM.count = n; keyIM.count = n; legIM.count = n * 2;
  birdBodyIM.count = bn; birdWingIM.count = bn * 2;
  birdBodyIM.visible = bn > 0; birdWingIM.visible = bn > 0;
  slimeIM.count = sn;
  slimeIM.visible = sn > 0;
  golemIM.count = gn; golemLegIM.count = gn * 2;
  golemIM.visible = gn > 0; golemLegIM.visible = gn > 0;
  bodyIM.instanceMatrix.needsUpdate = true;
  keyIM.instanceMatrix.needsUpdate = true;
  legIM.instanceMatrix.needsUpdate = true;
  birdBodyIM.instanceMatrix.needsUpdate = true;
  birdWingIM.instanceMatrix.needsUpdate = true;
  slimeIM.instanceMatrix.needsUpdate = true;
  golemIM.instanceMatrix.needsUpdate = true;
  golemLegIM.instanceMatrix.needsUpdate = true;
  if (bodyIM.instanceColor) bodyIM.instanceColor.needsUpdate = true;
  if (keyIM.instanceColor) keyIM.instanceColor.needsUpdate = true;
  if (legIM.instanceColor) legIM.instanceColor.needsUpdate = true;
  if (birdBodyIM.instanceColor) birdBodyIM.instanceColor.needsUpdate = true;
  if (birdWingIM.instanceColor) birdWingIM.instanceColor.needsUpdate = true;
  if (slimeIM.instanceColor) slimeIM.instanceColor.needsUpdate = true;
  if (golemIM.instanceColor) golemIM.instanceColor.needsUpdate = true;
  if (golemLegIM.instanceColor) golemLegIM.instanceColor.needsUpdate = true;
  // ゴーレムの頭の上に体力の帯 (からだに従走・always カメラを向く)。帯のないゴーレムは隠す
  let bi = 0;
  for (const e of enemies) {
    if (!e.alive || !e.golem) continue;
    if (bi >= golemBars.length) break; // 帯よりゴーレムが多い時は余った帯は隠したまま
    const bar = golemBars[bi++];
    enemyWorldPos(e, _v);
    bar.grp.position.set(_v.x, _v.y + 2.62 * e.scale, _v.z);
    bar.grp.quaternion.copy(camera.quaternion);
    bar.fill.scale.x = Math.max(0.001, e.hp / e.maxHp);
    bar.grp.visible = true;
  }
  for (; bi < golemBars.length; bi++) golemBars[bi].grp.visible = false;
}

// ---------- 粒 (muzzle・軌跡・火花で数を決めて使い回す) ----------
const MAX_PARTICLES = 360;
const particles = [];
let particleCursor = 0;
const particlePos = new Float32Array(MAX_PARTICLES * 3);
const particleCol = new Float32Array(MAX_PARTICLES * 3);
const particleGeo = new THREE.BufferGeometry();
particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3));
particleGeo.setAttribute('color', new THREE.BufferAttribute(particleCol, 3));
particleGeo.setDrawRange(0, 0);
function makeSparkTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 64;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,0.55)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
// 口の光 (muzzle) 用の はく (第100回): 丸い にじみ だけでなく 4 本の とがを
// 加えて 「パッ」と 立つ 闪光の 形に する。にじみは 残すので 遠くからでも 点の 光として
// 読め、とがは 間近で 「撃った」が 一瞬で 読める。
function makeMuzzleTexture() {
  const cv = document.createElement('canvas');
  cv.width = cv.height = 128;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  // 4 本の とが (対角に 置いて 十字ではなく × の 閃きにする)
  g.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(64, 64);
    g.rotate(Math.PI / 4 + i * Math.PI / 2);
    const sg = g.createLinearGradient(0, 0, 62, 0);
    sg.addColorStop(0, 'rgba(255,255,255,0.9)');
    sg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = sg;
    g.beginPath();
    g.moveTo(0, -6);
    g.lineTo(62, 0);
    g.lineTo(0, 6);
    g.closePath();
    g.fill();
    g.restore();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const particleMat = new THREE.PointsMaterial({
  size: 0.22, map: makeSparkTexture(), vertexColors: true,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  sizeAttenuation: true, fog: false,
});
const particlePoints = new THREE.Points(particleGeo, particleMat);
particlePoints.frustumCulled = false;
scene.add(particlePoints);

// 粒を 1 個放つ (満杯の時は一番古い粒を上書きして使い回す)
function addParticle(x, y, z, vx, vy, vz, life, r, g, b, grav, drag) {
  const p = { x, y, z, vx, vy, vz, life, maxLife: life, r, g, b, grav: grav || 0, drag: drag || 0 };
  if (particles.length < MAX_PARTICLES) {
    particles.push(p);
  } else {
    particles[particleCursor % particles.length] = p;
    particleCursor = (particleCursor + 1) % particles.length;
  }
}

function updateParticles(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.life -= dt;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    p.vy -= p.grav * dt;
    if (p.drag > 0) {
      const k = Math.max(0, 1 - p.drag * dt);
      p.vx *= k; p.vy *= k; p.vz *= k;
    }
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  let n = 0;
  for (let i = 0; i < particles.length; i++) {
    const p = particles[i];
    const k = p.life / p.maxLife;
    const kk = k * k; // 短く光ってゆっくり消える
    particlePos[n * 3] = p.x; particlePos[n * 3 + 1] = p.y; particlePos[n * 3 + 2] = p.z;
    particleCol[n * 3] = p.r * kk; particleCol[n * 3 + 1] = p.g * kk; particleCol[n * 3 + 2] = p.b * kk;
    n++;
  }
  particleGeo.setDrawRange(0, n);
  particleGeo.attributes.position.needsUpdate = true;
  particleGeo.attributes.color.needsUpdate = true;
}

// ---------- 滝の飛沫 (第57回) ----------
// 滝の面は「流れる模様」だったが、それだけだと 水が 平面を 流している だけに見える。
// 落ちる 粒 (飛沫) を 足して 「水が 落ちている」を 読みやすく する。
// 粒は 上の ふちから 生まれて 面の 落下 curve に 沿って 落ち、速さを 上げて
// 下の 方へ 行くほど 外へ 開き、下で かに けて 霧になる (霧の sprite が 引き継ぐ)。
// 粒の数は 重さを 見て 決める: 点検の fps 60 / draw call 183 に 対し 1 滝 28 粒でも
// 余裕が ある (Points は draw call +1/地図・三角形 +0)。戦闘の 粒プール (360) とは
// 別に する (滝の 粒は 常時 流れる ので プールを 食い 合わない)。
// 第92回: 28 → 34。第103回: 34 → 48 — 重さを 見て 決める: 点検の fps 59.9・
// draw call 220 (目安 300)・bench 59.9 に 対し 粒は Points 1 object/地図 で
// draw call +0・三角形 +0、CPU も 10 滝 × 48 = 480 粒の 更新だけ。余裕が ある。
const SPRAY_PER_WF = 48;
const sprayMat = new THREE.PointsMaterial({
  size: 0.5, map: makeSparkTexture(), vertexColors: true,
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  sizeAttenuation: true, fog: false,
});
function makeSpray(list, group) {
  if (!list.length) return null;
  const n = list.length * SPRAY_PER_WF;
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const parts = [];
  for (let wi = 0; wi < list.length; wi++) {
    for (let i = 0; i < SPRAY_PER_WF; i++) {
      parts.push({
        wi,
        ph: Math.random(), // 0 = ふち・1 = 霧になる 所
        speed: 0.38 + Math.random() * 0.3,
        ox: Math.random() - 0.5, // 面の 幅の うち の 位置
        oz: (Math.random() - 0.5) * 0.5,
        drift: 0.3 + Math.random() * 0.55, // 下で 外へ 開く 量
      });
    }
  }
  const points = new THREE.Points(geo, sprayMat);
  points.frustumCulled = false;
  group.add(points);
  return { list, geo, points, parts, pos, col };
}
const sprayA = makeSpray(waterfalls, worldAGrp);
const sprayB = makeSpray(waterfallsB, worldBGrp);
const sprayC = makeSpray(waterfallsC, worldCGrp); // 回 71: マップ C の滝の飛沫
function updateSpray(sys, t, dt) {
  if (!sys) return;
  const { list, parts, pos, col, geo } = sys;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    p.ph += dt * p.speed;
    if (p.ph >= 1) {
      p.ph -= 1;
      p.ox = Math.random() - 0.5;
      p.oz = (Math.random() - 0.5) * 0.5;
      p.drift = 0.3 + Math.random() * 0.55;
    }
    const wf = list[p.wi];
    const k = p.ph;
    const fall = Math.pow(k, 1.35); // 落下は 速さを 上げて (自由落下の 感じ)
    const y = wf.topY - fall * wf.h;
    const wAt = wf.width * (1 - 0.30 * fall); // 面と 同じ しぼり方 (第103回: 0.30)
    const lat = p.ox * wAt + Math.sin(t * 1.3 + i * 1.7) * 0.07; // ゆらぎ
    const out = 1.15 * fall * fall + p.drift * k * k * 1.7; // 面の curve + 下で 開く
    const bx = wf.cx + wf.dx * wf.r * 0.95;
    const bz = wf.cz + wf.dz * wf.r * 0.95;
    pos[i * 3] = bx + wf.dz * lat + wf.dx * out;
    pos[i * 3 + 1] = y;
    pos[i * 3 + 2] = bz - wf.dx * lat + wf.dz * out;
    // 明るさ: 上では はっきり、下へ 行くほど に けて 霧に なる。
    // 加算合成の 頂点色で 薄く する (戦闘の 粒と 同じ 言葉)。ピーク ~0.5 で
    // ブルームの 閾値 (1.0) を 超えない — 飛沫は 光らず 水として 見える。
    let a = Math.min(1, k / 0.1);
    if (k > 0.55) a *= Math.max(0, 1 - (k - 0.55) / 0.45);
    const c = 0.5 * a;
    col[i * 3] = c * 0.8; col[i * 3 + 1] = c * 0.9; col[i * 3 + 2] = c;
  }
  geo.setDrawRange(0, parts.length);
  geo.attributes.position.needsUpdate = true;
  geo.attributes.color.needsUpdate = true;
}

// 当たった所の火花 (敵が光るのは hitFlash・倒した時は真鍮の粒が散る)
// col で色を変えられる (第54回: 霜の弾は青白・爆ぜる弾は濃い橙。既定は桃橙)
// dirが 与えられたら 火花を **進む向き側の 半面へ 寄せる** (第146回): 前は 四方に
// 均等な 爆発で 「当たった」の 向きが 読めなかった。弾が 突き進む向きへ 火花が
// 舞い上がると 当たりが 出来事として 読める。数と プールは 従来どおり (7粒)。
function spawnHitSparks(x, y, z, col, dir) {
  const c = col || null;
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.5 + Math.random() * 2.5;
    let vx = Math.cos(a) * sp;
    let vy = 1.5 + Math.random() * 2.5;
    let vz = Math.sin(a) * sp;
    if (dir) {
      vx += dir.x * 1.7;
      vy += dir.y * 0.6 + 0.3;
      vz += dir.z * 1.7;
    }
    addParticle(x, y, z, vx, vy, vz,
      0.22 + Math.random() * 0.18,
      c ? c[0] : 1.3, c ? c[1] : 0.9, c ? c[2] : 0.55, 7, 1.2);
  }
}

// ---------- 弾の軌跡の帯 (第54回: 光る帯 / 第100回: カメラ向けの 帯の面) ----------
// 弾が進んだ 1 フレームの道を 1 区画 として残す。寿命 0.26 秒で
// 色を落として消える。粒 (sparkle) とは別に帯をつなぐので、弾の道が 1 本の筋で
// 読める。区画は数を決めて使い回す (満杯の時は一番古い区画を上書き)。
// 第54回は 1 本の線 (LineSegments) だったが、線は 画面の 1 px しか 太く なれず
// 遊ぶ カメラの 距離では ほぼ 見えなかった。第100回: 区画を **カメラが 向く 四角い
// 面** (2 三角形) に して 幅を持たせる — 遠くからでも 「光る 帯」として 読める。
// 面は 毎フレーム カメラの 向きから 横方向を 作り直す ( billboard )。
// draw call は +1 (区画が無い時は visible = false で +0)。三角形は 区画ごとに +2
// (上限 1024 区画 = +2048・drawRange で 見える分だけ)。
const MAX_TRAIL_SEGS = 1024;
const trailPos = new Float32Array(MAX_TRAIL_SEGS * 6 * 3);
const trailCol = new Float32Array(MAX_TRAIL_SEGS * 6 * 3);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPos, 3));
trailGeo.setAttribute('color', new THREE.BufferAttribute(trailCol, 3));
trailGeo.setDrawRange(0, 0);
const trailMat = new THREE.MeshBasicMaterial({
  vertexColors: true, transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, fog: false, side: THREE.DoubleSide,
});
const trailLines = new THREE.Mesh(trailGeo, trailMat);
trailLines.frustumCulled = false;
trailLines.visible = false;
scene.add(trailLines);
const trailSegs = []; // { ax..bz, life, maxLife, r, g, b, w }
let trailCursor = 0;
// 弾の種ごとの軌跡の帯の色 (線形輝度・種 1/2 はブルームの閾値を少し超えて光る・
// 種 3 (霜) は閾値のすぐ下で冷たい光)。粒の軌跡 (TRAIL_PCOL) と対応している。
const TRAIL_SEGCOL = {
  normal: [1.35, 0.95, 0.58],
  blast: [1.5, 0.8, 0.4],
  frost: [0.62, 0.9, 1.3],
};
// 帯の 幅 (ワールド単位・第100回)。種ごとに 太さで 弾の 重さを変える:
// 爆ぜるは 太い・霜は 細い。速く撃つ塔の 連射でも 道が 白く 潰れない 幅。
const TRAIL_SEGW = {
  normal: 0.11,
  blast: 0.17,
  frost: 0.09,
};
function addTrailSeg(ax, ay, az, bx, by, bz, col, life, w) {
  let s;
  if (trailSegs.length < MAX_TRAIL_SEGS) {
    s = {};
    trailSegs.push(s);
  } else {
    s = trailSegs[trailCursor % trailSegs.length];
    trailCursor = (trailCursor + 1) % trailSegs.length;
  }
  s.ax = ax; s.ay = ay; s.az = az;
  s.bx = bx; s.by = by; s.bz = bz;
  s.life = s.maxLife = life;
  s.r = col[0]; s.g = col[1]; s.b = col[2];
  s.w = w || 0.11;
}
// 帯の 面を 毎フレーム 書き直す (billboard)。横方向 = 区画の 向き × カメラの 向き。
// 両者が ほぼ 並みの時 (弾が カメラの ほうへ 飛ぶ) は 横 0 が cross 0 になるので
// カメラの 右方向に 落とす (面が 潰れて 消えないように)。
const _trA = new THREE.Vector3(), _trB = new THREE.Vector3(), _trS = new THREE.Vector3();
function updateTrails(dt) {
  let v = 0;
  for (let i = trailSegs.length - 1; i >= 0; i--) {
    const s = trailSegs[i];
    s.life -= dt;
    if (s.life <= 0) { trailSegs.splice(i, 1); continue; }
  }
  const ce = camera.matrixWorld.elements; // カメラの 右方向 (x 列)
  for (const s of trailSegs) {
    const k = s.life / s.maxLife;
    const kk = k * (0.35 + 0.65 * k); // 短く光ってゆっくり消える (粒と同じ言葉)
    _trA.set(s.bx - s.ax, s.by - s.ay, s.bz - s.az);
    _trB.set(camera.position.x - s.ax, camera.position.y - s.ay, camera.position.z - s.az);
    _trS.crossVectors(_trA, _trB);
    let sl = _trS.length();
    if (sl < 1e-6) { _trS.set(ce[0], ce[1], ce[2]); sl = _trS.length() || 1; }
    // 幅は 尽きるほど 細く (帯が 尾を 引いて 消える)
    const w = s.w * (0.45 + 0.55 * k) * 0.5;
    _trS.multiplyScalar(w / sl);
    const sx = _trS.x, sy = _trS.y, sz = _trS.z;
    // 2 三角形 (a−, a+, b+ / a−, b+, b−) を 6 頂点で 書く
    let o = v * 3;
    trailPos[o] = s.ax - sx; trailPos[o + 1] = s.ay - sy; trailPos[o + 2] = s.az - sz;
    trailPos[o + 3] = s.ax + sx; trailPos[o + 4] = s.ay + sy; trailPos[o + 5] = s.az + sz;
    trailPos[o + 6] = s.bx + sx; trailPos[o + 7] = s.by + sy; trailPos[o + 8] = s.bz + sz;
    trailPos[o + 9] = s.ax - sx; trailPos[o + 10] = s.ay - sy; trailPos[o + 11] = s.az - sz;
    trailPos[o + 12] = s.bx + sx; trailPos[o + 13] = s.by + sy; trailPos[o + 14] = s.bz + sz;
    trailPos[o + 15] = s.bx - sx; trailPos[o + 16] = s.by - sy; trailPos[o + 17] = s.bz - sz;
    const cr = s.r * kk, cg = s.g * kk, cb = s.b * kk;
    for (let q = 0; q < 6; q++) {
      trailCol[(v + q) * 3] = cr; trailCol[(v + q) * 3 + 1] = cg; trailCol[(v + q) * 3 + 2] = cb;
    }
    v += 6;
  }
  trailGeo.setDrawRange(0, v);
  trailLines.visible = v > 0;
  trailGeo.attributes.position.needsUpdate = true;
  trailGeo.attributes.color.needsUpdate = true;
}
function spawnDeathBurst(x, y, z, big) {
  const n = big ? 14 : 9;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * (big ? 3.2 : 2.2);
    addParticle(x, y, z,
      Math.cos(a) * sp, 1.8 + Math.random() * 2.6, Math.sin(a) * sp,
      0.35 + Math.random() * 0.25, 1.1, 0.85, 0.55, 9, 0.8);
  }
}
// ゴーレムが倒れた時: 石が割れて落ちる (ART: 倒した時・ゴーレムは石が割れて落ちる)。
// 岩茶の粒・重力強め (9) = 重く落ちて砕ける。ブルームの閾値 1.0 を超えない岩の色。
function spawnGolemDeath(x, y, z) {
  const n = 16;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.0 + Math.random() * 2.4;
    addParticle(x, y + Math.random() * 1.0, z,
      Math.cos(a) * sp, 1.2 + Math.random() * 2.2, Math.sin(a) * sp,
      0.5 + Math.random() * 0.3, 0.60, 0.52, 0.44, 9, 0.5);
  }
}

// スライムが着地した時: 足下に うすい 雲の ちり (第63回)。跳ねの 衝撃が 動きで 読める。
// 色は ブルームの 閾値 1.0 を 超えない (光らない 雲の ちり)。粒は 使い回しの プールから。
function spawnSlimeLandingDust(e) {
  enemyWorldPos(e, _v);
  const n = e.small ? 2 : 3;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.35 + Math.random() * 0.5;
    addParticle(_v.x + Math.cos(a) * 0.18, _v.y + 0.05, _v.z + Math.sin(a) * 0.18,
      Math.cos(a) * sp, 0.25 + Math.random() * 0.35, Math.sin(a) * sp,
      0.3 + Math.random() * 0.15, 0.62, 0.56, 0.52, 0.5, 2.4);
  }
}

// ゴーレムが足を着いた時: 足下に 小さい 石の ちり (第64回)。足音の 重さが 動きで 読める。
// 色は ブルームの 閾値 1.0 を 超えない (光らない 石の ちり)。重力は 強め (石の ちりは 落ちる)。
// 粒は 使い回しの プールから。足音 1 回 2〜3 粒・寿命 ≤0.45 秒 = 群れが いても 戦闘の 粒と 食い合わない量。
function spawnGolemStepDust(e, yaw, side) {
  enemyWorldPos(e, _v);
  const rx = Math.cos(yaw), rz = -Math.sin(yaw); // 右向き
  const fx = Math.sin(yaw), fz = Math.cos(yaw); // 進む向き
  // 着いた 足は 進む向きへ GOLEM_STRIDE だけ 出た 所 (支持の 始まり = 足が 一番 前の 位置・ワールド単位)
  const px = _v.x + rx * side * 0.3 * e.scale + fx * GOLEM_STRIDE;
  const pz = _v.z + rz * side * 0.3 * e.scale + fz * GOLEM_STRIDE;
  const n = 3 + (Math.random() < 0.5 ? 1 : 0); // 第111回: 2〜3 → 3〜4 粒 (足音の ちりが 重さの 手繰り)
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.25 + Math.random() * 0.35;
    addParticle(px + (Math.random() - 0.5) * 0.15, _v.y + 0.04, pz + (Math.random() - 0.5) * 0.15,
      Math.cos(a) * sp, 0.2 + Math.random() * 0.25, Math.sin(a) * sp,
      0.3 + Math.random() * 0.15, 0.55, 0.5, 0.44, 1.8, 2.0);
  }
}

// 速く撃つ塔の 弾が ゴーレムに 当たった時: 石から 欠片が はねる (第111回)。
//   「硬い」は 状態なので 見えない — 当たる 瞬間を 石らしく して 「石に 当たった」を 読む。
//   (傷の 半分は 遊びの 計算の まま。ここは 見せる 層だけ。)
// 色は ブルームの 閾値 1.0 を 超えない (光らない 石の 欠片)。重力は 強め (石は 落ちる)。
// 粒は 使い回しの プールから (draw call +0・3〜4 粒)。
function spawnStoneClink(x, y, z) {
  const n = 3 + (Math.random() < 0.5 ? 1 : 0);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.7 + Math.random() * 0.9;
    addParticle(x, y, z,
      Math.cos(a) * sp, 0.5 + Math.random() * 0.7, Math.sin(a) * sp,
      0.24 + Math.random() * 0.14, 0.56, 0.5, 0.44, 2.6, 1.4);
  }
}

// 分裂の瞬間 (第110回): 小さなスライム それぞれの 出生地に 小さい 雲の ぱふ。
// splitPopの 育ちと 一緒に 「ここで 2 つに 分かれた」を 語る (大きいのは 従来どおり 雲の粒に 散る)。
// 粒は 使い回しの プールから (draw call +0)。色は ブルームの 閾値 1.0 を 超えない (光らない雲)。
function spawnSplitPuff(x, y, z) {
  const n = 3;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.3 + Math.random() * 0.4;
    addParticle(x + Math.cos(a) * 0.12, y + 0.1, z + Math.sin(a) * 0.12,
      Math.cos(a) * sp, 0.22 + Math.random() * 0.3, Math.sin(a) * sp,
      0.4 + Math.random() * 0.15, 0.42, 0.6, 0.55, 0.4, 2.2);
  }
}

// スライムが倒れた時: 雲の粒になって散る (ART: 倒した時・スライムは雲の粒)。
// 真鍮の粒よりうすく・重力が弱く・drag が強い = ふわふわと散って止まる
// 第74回: 散る粒のほかに、ゆっくり 立ちのぼって 溶ける 雲の粒を いくつか 足した。
// 散る粒は「はじけた」、立ちのぼる粒は「雲が 空に 溶けた」— 死に方が 二層に 読める。
// 立ちのぼる粒は 重力が うすく 上向き (grav 負)・drag 強め・寿命 長め・粒プールから。
// 第121回 (I26): 散り方を 渦に — 放射のほかに 接線方向の 成分を 足す (倒れた 1 回で
// 向きの 決定的な 渦・雲が かき出される ように)。粒は 一点から ではなく からだの
// 附近 (半径 0.12)から 散る — 渦が 角度運動として 読め・試しでも 検査できる。
// 大きいのは 立ちのぼる粒が 1 つ 増える (3→4・雲が もう少し 残る)。
function spawnSlimeDeath(x, y, z, small) {
  const sgn = Math.random() < 0.5 ? -1 : 1; // 渦の向き (倒すごとに どちらでも)
  const n = small ? 6 : 10;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.8 + Math.random() * (small ? 1.4 : 2.2);
    const tx = -Math.sin(a) * sgn, tz = Math.cos(a) * sgn; // 接線 (渦)
    addParticle(x + Math.cos(a) * 0.12, y, z + Math.sin(a) * 0.12,
      Math.cos(a) * sp + tx * sp * 0.45, 0.8 + Math.random() * 1.6, Math.sin(a) * sp + tz * sp * 0.45,
      0.4 + Math.random() * 0.3, 0.95, 0.88, 0.82, 2.5, 1.6);
  }
  const nw = small ? 2 : 4; // 第121回: 大きいのは 1 つ 多く
  for (let i = 0; i < nw; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.25 + Math.random() * 0.5;
    const tx = -Math.sin(a) * sgn, tz = Math.cos(a) * sgn;
    addParticle(x + Math.cos(a) * 0.15, y + 0.1, z + Math.sin(a) * 0.15,
      Math.cos(a) * sp + tx * sp * 0.6, 0.5 + Math.random() * 0.45, Math.sin(a) * sp + tz * sp * 0.6,
      0.8 + Math.random() * 0.35, 0.97, 0.92, 0.86, -0.12, 1.9);
  }
}

// ---------- 散る部品 (第28回: 倒れた時、歯車・ばね・羽根・石の欠片が散る) ----------
// 4 種の InstancedMesh (種ごとに 20 個) を使い回す。動いている部品が無い時は
// visible = false なので draw call は +0。部品は小さい・短い寿命・最後はしぼんで
// 消える (道と敵を隠さない量・ART: 粒は数を決めて使い回す)。
const DEBRIS_CAP = 20;
const debris = [];
const matDebrisBrass = new THREE.MeshStandardMaterial({ color: C.brass, roughness: 0.45, metalness: 0.8, flatShading: true });
const matDebrisSpring = new THREE.MeshStandardMaterial({ color: 0x8F7C60, roughness: 0.5, metalness: 0.75, flatShading: true });
const matDebrisFeather = new THREE.MeshStandardMaterial({ color: 0xF6C9A0, roughness: 0.9, metalness: 0.05, flatShading: true });
const matDebrisStone = new THREE.MeshStandardMaterial({ color: 0x8D7A66, roughness: 0.95, metalness: 0.05, flatShading: true });
const debrisGearGeo = gearGeo(0.13, 7, 0.045);
const debrisSpringGeo = springGeo(0.3, 0.06, 3, 0.02);
const debrisFeatherGeo = new THREE.SphereGeometry(0.09, 6, 4);
debrisFeatherGeo.scale(0.5, 0.12, 1.7); // 平らに伸ばした羽根の形 (桃の板金の羽)
const debrisStoneGeo = jitterGeo(new THREE.DodecahedronGeometry(0.12, 0), 0.05); // 割れた石の不規則な形
// 部品が 着地する時の ちりの色 (第74回)。ブルームの閾値 1.0 を 超えない
// (光らない ちり = 着地の 重さだけが 動きで 読める)。粒プールから 使い回す。
const DEBRIS_DUST_STONE = [0.55, 0.5, 0.44]; // 岩茶の ちり
const DEBRIS_DUST_BRASS = [0.62, 0.52, 0.38]; // 真鍮の ちり
function makeDebrisIM(geo, mat) {
  const im = new THREE.InstancedMesh(geo, mat, DEBRIS_CAP);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.visible = false;
  im.frustumCulled = false;
  scene.add(im);
  return im;
}
const debrisGearIM = makeDebrisIM(debrisGearGeo, matDebrisBrass);
const debrisSpringIM = makeDebrisIM(debrisSpringGeo, matDebrisSpring);
const debrisFeatherIM = makeDebrisIM(debrisFeatherGeo, matDebrisFeather);
const debrisStoneIM = makeDebrisIM(debrisStoneGeo, matDebrisStone);
const debrisIMs = [debrisGearIM, debrisSpringIM, debrisFeatherIM, debrisStoneIM];

// 部品を 1 個放つ (同じ種が満杯の時は一番古い部品を上書きして使い回す)
function addDebris(im, x, y, z, o) {
  let n = 0;
  for (const p of debris) if (p.im === im) n++;
  if (n >= DEBRIS_CAP) {
    const idx = debris.findIndex((p) => p.im === im);
    if (idx >= 0) debris.splice(idx, 1);
  }
  debris.push({
    im, x, y, z,
    vx: o.vx, vy: o.vy, vz: o.vz,
    rx: Math.random() * 6.28, ry: Math.random() * 6.28, rz: Math.random() * 6.28,
    ax: (Math.random() - 0.5) * o.spin, ay: (Math.random() - 0.5) * o.spin, az: (Math.random() - 0.5) * o.spin,
    grav: o.grav, drag: o.drag, sway: o.sway || 0, ph: Math.random() * 6.28,
    life: o.life, maxLife: o.life, s: o.s || 1,
    // 第74回: 地面 (倒れた所の 道の 高さ)。ground が 無い 部品は 従来どおり
    // 宙で 消える。bounce = 反発 (歯車は 跳ねる・石は ずっしり・羽根は 着いて 止まる)。
    ground: o.ground != null ? o.ground : null,
    bounce: o.bounce || 0,
    r0: o.r0 || 0.05, // 着地した時の 部品の 底からの 高さ (だいたい 半径)
    dust: o.dust || null,
    dusted: false,
    resting: false,
    // 第121回 (I26): ばねは 着地して つぶれる (sq)・歯車は 滑っているあいだ 回り続ける
    // (roll)・羽根は 落ちるあいだ ひらひら 回す (flut/flf/flutK)
    spring: !!o.spring,
    roll: !!o.roll,
    flut: o.flut || 0,
    flf: o.flf || 0,
    sq: 0,
    flutK: 0,
  });
}

// 部品が 着地する時の ちり (第74回): 当たる 瞬間の 小さい ちり (光らない・粒プール)。
// 「部品が 地面に 当たった」が 動きで 読める。「着地の 重さ」は 部品の 反発と
// ちりの数で 語る (石は ずっしり・歯車は ぱちん・羽根は 出さない)。
function spawnDebrisDust(x, y, z, col, n) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.3 + Math.random() * 0.55;
    addParticle(x, y + 0.02, z,
      Math.cos(a) * sp, 0.22 + Math.random() * 0.3, Math.sin(a) * sp,
      0.26 + Math.random() * 0.14, col[0], col[1], col[2], 1.8, 2.2);
  }
}

// ゼンマイの敵 (歩き手・大きい歩き手): 歯車とばねが散る (ART: 倒した時)
// 第74回: ground を 渡すと 部品が 倒れた所の 地面に 着地する — 歯車は ぱちん 跳ねて
// 転がり、ばねは いちばん 高く 跳ねる (バネの 反発)。着地の 時に 真鍮の ちり。
// 第121回 (I26): 「機械の 死に方」を 一段 — 歯車は 宙で 速く 回って (spin 9→12)
// 着地後は 滑っているあいだ 回り続ける (roll・回るまま 止まる)・ばねは 着地の
// 衝撃で つぶれる (spring・縦に つぶれて 横へ 広がる・sq が 静かに 戻る)。
function spawnClockworkDebris(x, y, z, big, ground) {
  const nG = big ? 3 : 2, nS = big ? 2 : 1;
  for (let i = 0; i < nG; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.3 + Math.random() * 1.7;
    addDebris(debrisGearIM, x, y + Math.random() * 0.3, z, {
      vx: Math.cos(a) * sp, vy: 1.2 + Math.random() * 1.1, vz: Math.sin(a) * sp,
      spin: 12, grav: 9, drag: 0.35, life: 1.5 + Math.random() * 0.4, s: 0.8 + Math.random() * 0.5,
      ground, bounce: 0.42, r0: 0.05, dust: DEBRIS_DUST_BRASS, roll: true,
    });
  }
  for (let i = 0; i < nS; i++) {
    const a = Math.random() * Math.PI * 2, sp = 1.0 + Math.random() * 1.5;
    addDebris(debrisSpringIM, x, y + Math.random() * 0.3, z, {
      vx: Math.cos(a) * sp, vy: 1.1 + Math.random() * 1.0, vz: Math.sin(a) * sp,
      spin: 7, grav: 9, drag: 0.35, life: 1.5 + Math.random() * 0.4, s: 0.9 + Math.random() * 0.4,
      ground, bounce: 0.55, r0: 0.06, dust: DEBRIS_DUST_BRASS, spring: true,
    });
  }
}
// 鳥: 羽根と歯車が落ちる (羽根はふわふわと揺れながら下へ。ART: 倒した時)
// 第74回: ground を 渡すと 羽根は 地面に 着いて 止まり、歯車は ぱちん 跳ねる。
// 鳥は 高い所を 飛ぶので 羽根の 寿命を のばした (落ちる 間 地面まで 届く)。
// 第95回 (I01・3周目): 寿命の 下限を 着地より 確実に 長く した — 羽根は
// ふわふわ (grav 2.0・drag 0.75) なので 一番上 (flyY 2.9) の鳥では 着地まで
// 最大 2.98 秒、歯車は 2 回 跳ねて 最大 1.92 秒 かかる。前の 寿命
// (羽根 2.5〜 / 歯車 1.4〜) では 運が 悪いと 寿命が 先に 尽きて 宙で 消えて
// いた (debris_landing_test が 時々 落ちた のも これ)。物理は 変えない
// (揺れながら 落ちる 動きは そのまま) で 寿命だけ のばした。
// 第121回 (I26): 羽根は 落ちるあいだ ひらひら 回す (flut・着地すると 静かに 止まる)
// — 「羽が 舞って 落ちる」が 揺れだけでなく 回りで 読める。歯車は 2 つ (小さい
// ひとつ 追加) — 「歯車が 落ちる」が 複数として 読める。
function spawnBirdDebris(x, y, z, ground) {
  for (let i = 0; i < 3; i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.7 + Math.random() * 1.2;
    addDebris(debrisFeatherIM, x, y + Math.random() * 0.25, z, {
      vx: Math.cos(a) * sp, vy: 0.4 + Math.random() * 0.9, vz: Math.sin(a) * sp,
      spin: 3.5, grav: 2.0, drag: 0.75, sway: 2.4, life: 3.3 + Math.random() * 0.4, s: 0.9 + Math.random() * 0.4,
      ground, bounce: 0, r0: 0.03, flut: 0.55 + Math.random() * 0.25, flf: 8 + Math.random() * 3,
    });
  }
  const a = Math.random() * Math.PI * 2, sp = 1.0 + Math.random() * 1.2;
  addDebris(debrisGearIM, x, y + 0.1, z, {
    vx: Math.cos(a) * sp, vy: 1.0 + Math.random() * 1.0, vz: Math.sin(a) * sp,
    spin: 9, grav: 9, drag: 0.35, life: 2.2 + Math.random() * 0.4, s: 0.7 + Math.random() * 0.4,
    ground, bounce: 0.4, r0: 0.05, dust: DEBRIS_DUST_BRASS,
  });
  // 第121回: 小さい歯車がもうひとつ (別の向きへ・はっきり 小さい)
  const a2 = a + 1.6 + Math.random() * 1.4, sp2 = 0.8 + Math.random() * 1.0;
  addDebris(debrisGearIM, x, y + 0.05, z, {
    vx: Math.cos(a2) * sp2, vy: 0.8 + Math.random() * 0.8, vz: Math.sin(a2) * sp2,
    spin: 10, grav: 9, drag: 0.35, life: 2.0 + Math.random() * 0.4, s: 0.45 + Math.random() * 0.15,
    ground, bounce: 0.38, r0: 0.04, dust: DEBRIS_DUST_BRASS,
  });
}
// ゴーレム: 石が割れて落ちる (粒 stronger の重力。ART: 倒した時)
// 第74回: ground を 渡すと 石の欠片が 地面に 当たって ずっしり 止まる
// (反発は 小さい = 重さ)。着地の 時に 岩茶の ちり が 立つ。
// 第121回 (I26): 「割れて」を 一段 — 欠片の 大きさに 差を つける (大きい 2 個は
// ずっしり・小さい 3 個は さらさら) + 倒れた 瞬間に 足もとへ 石の ちりの 輪が
// 1 周 広がる (光らない・粒プール = draw call +0) — 「重く 砕けた」が 足もとから 読める。
function spawnGolemDebris(x, y, z, ground) {
  for (let i = 0; i < 5; i++) {
    const bigChunk = i < 2; // 第121回: 大きい欠片 2 + 小さい欠片 3
    const a = Math.random() * Math.PI * 2, sp = 0.9 + Math.random() * 1.8;
    addDebris(debrisStoneIM, x, y + Math.random() * 0.8, z, {
      vx: Math.cos(a) * sp, vy: 0.8 + Math.random() * 1.2, vz: Math.sin(a) * sp,
      spin: 7, grav: 10, drag: 0.3,
      life: (bigChunk ? 1.7 : 1.5) + Math.random() * 0.4,
      s: bigChunk ? 1.25 + Math.random() * 0.4 : 0.6 + Math.random() * 0.4,
      ground, bounce: bigChunk ? 0.15 : 0.22, r0: bigChunk ? 0.1 : 0.06, dust: DEBRIS_DUST_STONE,
    });
  }
  // 第121回: 足もとへ ちりの 輪 (倒れた 衝撃が 地面を 伝う)。ground が 無い時は 出さない。
  if (ground != null) {
    const n = 8;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.4;
      const sp = 1.5 + Math.random() * 1.3;
      addParticle(x + Math.cos(a) * 0.2, ground + 0.06, z + Math.sin(a) * 0.2,
        Math.cos(a) * sp, 0.35 + Math.random() * 0.4, Math.sin(a) * sp,
        0.32 + Math.random() * 0.18, 0.55, 0.5, 0.44, 1.8, 2.4);
    }
  }
}

const _eu = new THREE.Euler();
function updateDebris(dt) {
  for (let i = debris.length - 1; i >= 0; i--) {
    const p = debris[i];
    p.life -= dt;
    if (p.life <= 0) { debris.splice(i, 1); continue; }
    if (p.resting) {
      // 第74回: 着地した 後は 滑って 止まり 回るのも 止まる (部品の 重さが 動きで 読める)
      // 第121回: 歯車 (roll)は 滑っているあいだ 回り続ける — 回り方は 滑りより
      // ゆっくり 止まる («転がって 止まる» が 動きで 読める)
      const k = Math.max(0, 1 - 6 * dt);
      p.vx *= k; p.vz *= k;
      const ka = p.roll ? Math.max(0, 1 - 3.0 * dt) : k;
      p.ax *= ka; p.ay *= ka; p.az *= ka;
      p.x += p.vx * dt; p.z += p.vz * dt;
    } else {
      p.vy -= p.grav * dt;
      if (p.drag > 0) {
        const k = Math.max(0, 1 - p.drag * dt);
        p.vx *= k; p.vy *= k; p.vz *= k;
      }
      if (p.sway > 0) {
        // 羽根は横に揺られながら下へ (ふわふわ)
        p.vx += Math.sin(p.life * 6 + p.ph) * p.sway * dt;
        p.vz += Math.cos(p.life * 5 + p.ph) * p.sway * dt;
      }
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      // 着地 (第74回): 部品は 倒れた所の 地面に 当たって 跳ねるか ずっしり 止まる。
      // 跳ねるのは 最大 2 回 (bounces) — 寿命尽きる前に 必ず 止まる。
      // 反復が 大きい時だけ 跳ねる (歯車・ばね)、小さい時は 止まる (石・羽根)。
      // ground が 無い 部品は 従来どおり 宙で 消える (試しの 互換)。
      if (p.ground != null && p.vy < 0 && p.y <= p.ground + p.r0) {
        p.y = p.ground + p.r0;
        const impact = -p.vy;
        p.bounces = (p.bounces || 0) + 1;
        if (p.bounce > 0 && impact > 1.2 && p.bounces <= 2) {
          p.vy = impact * p.bounce;
          p.vx *= 0.55; p.vz *= 0.55;
          p.ax *= 0.65; p.ay *= 0.65; p.az *= 0.65;
          if (p.spring) p.sq = Math.min(0.55, impact * 0.11); // 第121回: 着地の 衝撃で つぶれる
          if (!p.dusted) { p.dusted = true; if (p.dust) spawnDebrisDust(p.x, p.y, p.z, p.dust, 2); }
        } else {
          p.resting = true;
          p.vy = 0;
          if (p.spring) p.sq = Math.max(p.sq, Math.min(0.4, impact * 0.08)); // 第121回: 止まる 衝撃でも 少し
          if (!p.dusted && impact > 0.9) { p.dusted = true; if (p.dust) spawnDebrisDust(p.x, p.y, p.z, p.dust, 1); }
        }
      }
    }
    p.rx += p.ax * dt; p.ry += p.ay * dt; p.rz += p.az * dt;
    // 第121回: ばねの つぶれが 静かに 戻る / 羽根の ひらひらの 包絡 (着地すると 止まる)
    if (p.sq > 0) p.sq *= Math.max(0, 1 - 7 * dt);
    if (p.flut > 0) p.flutK += ((p.resting ? 0 : 1) - p.flutK) * Math.min(1, 6 * dt);
  }
  for (const im of debrisIMs) im.count = 0;
  for (const p of debris) {
    const k = Math.min(1, (p.life / p.maxLife) / 0.3); // 最後の 30% でしぼんで消える
    // 第121回: 羽根は 落ちるあいだ ひらひら 回す (包絡つき) / ばねは つぶれている
    // 間 縦に つぶれて 横へ 広がる (sq)
    let ry = p.ry;
    if (p.flut > 0) ry += Math.sin(p.life * p.flf + p.ph) * p.flut * p.flutK;
    _eu.set(p.rx, ry, p.rz);
    _q.setFromEuler(_eu);
    let bx = p.s * k, by = bx, bz = bx;
    if (p.spring && p.sq > 0.002) {
      by = bx * (1 - 0.5 * p.sq);
      bx *= 1 + 0.32 * p.sq;
      bz *= 1 + 0.32 * p.sq;
    }
    _m.compose(_v.set(p.x, p.y, p.z), _q, _sv.set(bx, by, bz));
    p.im.setMatrixAt(p.im.count, _m);
    p.im.count++;
  }
  for (const im of debrisIMs) {
    im.visible = im.count > 0;
    if (im.visible) im.instanceMatrix.needsUpdate = true;
  }
}

// ---------- お金の光の印 (第28回: お金が増える時に小さな光の印) ----------
// お金を得た所に立つ、加算合成の小さな sprite (+ の光の印)。0.9 秒かけて
// ゆっくり上がりながら消える (0.15 秒で上がり 0.35 秒で下がるなめらかな包絡)。
// 8 個使い回す。光は小さく、道と敵を隠さない。
// 第53回: 印に「+N」の数字を 出す (敵ごとの取り分の 違いが 画面上で 読める)。
// 数字は ラベルごとに canvas を 作って キャッシュ (取り分の 種類は 有限なので 増え続けない)。
const moneyTexCache = new Map();
function makeMoneyMarkTexture(label) {
  const key = String(label == null ? '+' : label);
  const hit = moneyTexCache.get(key);
  if (hit) return hit;
  const cv = document.createElement('canvas');
  cv.width = cv.height = 96;
  const g = cv.getContext('2d');
  const grad = g.createRadialGradient(48, 48, 0, 48, 48, 42);
  grad.addColorStop(0, 'rgba(255,235,200,0.9)');
  grad.addColorStop(0.45, 'rgba(255,190,120,0.4)');
  grad.addColorStop(1, 'rgba(255,170,100,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 96, 96);
  // "+N" の数字 (長いラベルは 小さな字で おさめる)
  const fs = key.length >= 4 ? 32 : 46;
  g.font = `700 ${fs}px "Hiragino Kaku Gothic ProN", "Yu Gothic", sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.shadowColor = 'rgba(120, 60, 20, 0.85)';
  g.shadowBlur = 6;
  g.fillStyle = 'rgba(255,244,220,0.98)';
  g.fillText(key, 48, 50);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  moneyTexCache.set(key, tex);
  return tex;
}
const moneyMarks = [];
{
  const tex = makeMoneyMarkTexture('+');
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex, transparent: true, opacity: 0, depthWrite: false,
      blending: THREE.AdditiveBlending, fog: false,
    });
    mat.color.setRGB(1.5, 1.05, 0.6); // 暖色の HDR (面積が小さいのでブルームは控えめ)
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    sp.scale.setScalar(1.05);
    scene.add(sp);
    moneyMarks.push({ sp, life: 0, maxLife: 0.9, y0: 0, base: 1.05 });
  }
}
let moneyMarkCursor = 0;
// 第74回: reward (取り分) を 渡すと 印が 少し 大きく 明るくなる (大きい敵や
// 波の 取り分の 重さが 光の 印まで 読める)。reward が 無い時は 従来どおり。
function spawnMoneyMark(x, y, z, label, reward) {
  const it = moneyMarks[moneyMarkCursor % moneyMarks.length];
  moneyMarkCursor++;
  it.sp.position.set(x, y, z);
  it.y0 = y;
  it.life = it.maxLife = 0.9;
  it.base = 1.05 + Math.min(0.5, (reward || 0) / 140);
  const lift = Math.min(0.25, (reward || 0) / 240);
  it.sp.material.color.setRGB(1.5 + lift, 1.05 + lift * 0.6, 0.6);
  const tex = makeMoneyMarkTexture(label);
  if (it.sp.material.map !== tex) {
    it.sp.material.map = tex;
    it.sp.material.needsUpdate = true;
  }
  it.sp.material.opacity = 0;
  it.sp.visible = true;
}
function updateMoneyMarks(dt) {
  for (const it of moneyMarks) {
    if (!it.sp.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.sp.visible = false; it.sp.material.opacity = 0; continue; }
    const k = 1 - it.life / it.maxLife; // 0 → 1
    const env = Math.min(1, k / 0.15, (1 - k) / 0.35); // なめらかに上がってなめらかに下がる
    it.sp.position.y = it.y0 + 0.85 * (1 - (1 - k) * (1 - k)); // 減速しながら上がる
    it.sp.material.opacity = 0.8 * env;
    // 第121回 (I26): 現れた 瞬間に 小さな パッ (pop) — 0.16 秒で 収まる 大きさの
    // はね (印が 「光はじけた」ように 立つ)。うしろの 伸び (0.3k) は そのまま。
    const pop = Math.max(0, 1 - k / 0.16);
    it.sp.scale.setScalar(it.base + 0.3 * k + it.base * 0.4 * pop * pop);
  }
}

// 敵に傷を 1 つ与える (単体と範囲傷の両方から使う。倒した時のお金と散る粒もここ)
function damageEnemy(e, dmg) {
  if (!e.alive) return;
  e.hp -= dmg;
  e.hitFlash = 0.22; // 第100回: 0.16 → 0.22 秒 (遠くの カメラでも 光が 読める長さに)
  Snd.hit(enemySoundKind(e), enemyWorldPos(e, _v3)); // 当たる音 (第31回・クールダウン付きなので多発しても雑音にならない・第79回: 当たった所の方向から・第124回: 敵ごとに違う)
  if (e.hp <= 0) {
    e.alive = false;
    S.kills++;
    // 第131回 (I37・3周目): 倒した 敵を 種ごとに 数える (結果の画面の 内訳バー用。
    // 表示の 数字だけで 遊びの計算は 不変)。小さなスライムは slime に  まとめる。
    const _bk = enemySoundKind(e);
    const _bkey = _bk === 'slimeS' ? 'slime' : _bk;
    S.killsByKind[_bkey] = (S.killsByKind[_bkey] || 0) + 1;
    S.money += e.reward; // 敵ごとの取り分 (大きい敵は 3 倍)
    enemyWorldPos(e, _v);
    // お金が増えた → 小さな光の印 (取り分の数字つき) と HUD の暖色の光 (第28回・第53回)
    // 第74回: 取り分が 大きいほど 印が 少し 大きく 明るく (ゴーレムやボスの 取り분이 読める)
    spawnMoneyMark(_v.x, _v.y + 0.9 * (e.scale || 1), _v.z, '+' + e.reward, e.reward);
    flashMoney();
    // 倒す音: 敵ごとに違う (第31回)
    Snd.kill(enemySoundKind(e), _v); // 第31回: 敵ごとに違う・第79回: 倒れた所の方向から・第124回: 名前は enemySoundKind に 共同
    if (e.boss) {
      // ボス: 雲と石が big に崩れる (ART: 死に方は種ごとに違う)
      spawnBossDeath(_v.x, _v.y + 1.6, _v.z);
      // 死の場面 (第136回): 閃光 + 衝撃波の輪 + 縦の光の柱 — 「崩れ」が 出来事として 読める
      //   (包絡は 全部 0.3 秒以上。勝ちのカメラの  Blend と 重なるが 光の 言葉は 従来どおり)
      triggerBossFlash(_v.x, _v.y + 2.0, _v.z, 70);
      spawnBossShock(_v.x, _v.y + 0.15, _v.z, 10);
      fireScenePillar(_v.x, _v.y, _v.z, { r: 3.2, h: 22, peak: 0.65, rise: 0.5, fall: 2.6, color: [2.1, 1.3, 0.75] });
      victory();
      return;
    }
    if (e.slime) {
      // スライムは雲の粒になって散る。大きいのは小さなスライム 2 つに分かれる (予約は updateEnemies で処理)
      spawnSlimeDeath(_v.x, _v.y + 0.4 * e.scale, _v.z, e.small);
      if (!e.small) pendingSlimeSplits.push({ d: e.d, route: e.route });
    } else if (e.golem) {
      // ゴーレムは石が割れて落ちる (ART の決まり・粒おより重い石の欠片も散る)
      // 第74回: 地面の 高さ (道の y) を 渡して 欠片が 着地する
      spawnGolemDeath(_v.x, _v.y + 0.8 * e.scale, _v.z);
      spawnGolemDebris(_v.x, _v.y + 0.8 * e.scale, _v.z, _v.y);
    } else if (e.flying) {
      // 鳥: 羽根と歯車が落ちる (第28回)。地面は 飛んでいる 高さから 飛高を 引いた 所
      spawnBirdDebris(_v.x, _v.y + 0.1, _v.z, _v.y - (e.flyY || 0));
      spawnDeathBurst(_v.x, _v.y + 0.15, _v.z, false);
    } else {
      // ゼンマイの歩き手: 歯車とばねが散る (第28回)。第74回: 地面に 着地する
      spawnClockworkDebris(_v.x, _v.y + 0.4, _v.z, e.heavy, _v.y);
      spawnDeathBurst(_v.x, _v.y + 0.5, _v.z, e.heavy);
    }
  }
}

// ---------- 爆ぜる輪 (爆ぜる塔の爆ぜ: 広がる輪と煙・数を決めて使い回す) ----------
const blastRings = [];
{
  const geo = new THREE.RingGeometry(0.7, 1.0, 36);
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    // HDR の橙 (線形輝度 ~1.3): 輪のふちだけがブルームに載る
    mat.color.setRGB(2.1, 1.15, 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    blastRings.push({ mesh, life: 0, maxLife: 0.38, radius: 1 });
  }
}
let blastRingCursor = 0;
function spawnBlastRing(x, y, z, radius) {
  const it = blastRings[blastRingCursor % blastRings.length];
  blastRingCursor++;
  it.mesh.position.set(x, y, z);
  it.mesh.visible = true;
  it.life = it.maxLife = 0.38;
  it.radius = radius;
  it.mesh.scale.setScalar(radius * 0.25);
  it.mesh.material.opacity = 0.95;
}
function updateBlastRings(dt) {
  for (const it of blastRings) {
    if (!it.mesh.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.mesh.visible = false; continue; }
    const k = it.life / it.maxLife; // 1 → 0
    // 輪は当たった所の範囲へ広がりながらゆっくり消える (0.38 秒)。
    // 第56回: 広がり方の 終端を 傷の半径どおりに (1.1r だったのを 1.0r へ)。
    // 輪の ふちが ちょうど 「傷が 及ぶ 範囲」を 指すので、読んだ 人が
    // 「輪の 内側なら 危ない」を そのまま 遊びに 使える。
    it.mesh.scale.setScalar(it.radius * (0.25 + 0.75 * (1 - k)));
    it.mesh.material.opacity = 0.95 * k;
  }
}
// 爆ぜた所の 残り熱 (第56回・2周目): 輪が 通った 後の 地上に 暖色の 光の 円が
// しばらく 残る。輪は 「一瞬の 衝撃波」、残り熱は 「その 後の 熱」 — 二層に
// して 爆ぜを ひとつの 出来事として 読ませる。池は 4 個 (使い回し・draw call は
// 見える間だけ +1〜2)。加算合成の 線形輝度 ~0.78 なので ブルームの 閾値を
// 超えず、画面が 霞まない (光る 輪の ふちだけが 光る のは 変えない)。
const blastScorches = [];
{
  const geo = new THREE.CircleGeometry(1, 28);
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    mat.color.setRGB(1.35, 0.52, 0.2); // 濃い橙の HDR (岩茶を 明るくした 真鍮より 橙寄り)
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    blastScorches.push({ mesh, life: 0, maxLife: 0.85, radius: 1 });
  }
}
let blastScorchCursor = 0;
function spawnBlastScorch(x, y, z, radius) {
  const it = blastScorches[blastScorchCursor % blastScorches.length];
  blastScorchCursor++;
  it.mesh.position.set(x, y - 0.06, z); // 輪の すこし 下 (重ならない)
  it.mesh.visible = true;
  it.life = it.maxLife = 0.85;
  it.radius = radius;
  it.mesh.scale.setScalar(radius * 0.35);
  it.mesh.material.opacity = 0.5;
}
function updateBlastScorches(dt) {
  for (const it of blastScorches) {
    if (!it.mesh.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.mesh.visible = false; continue; }
    const k = it.life / it.maxLife; // 1 → 0
    // 残り熱は ゆっくり 広がって 後から すっと 消える (0.85 秒・点滅の 決まりより
    // はるかに ゆっくりなので 画面全体の 点滅には 触れない)
    it.mesh.scale.setScalar(it.radius * (0.35 + 0.45 * (1 - k)));
    it.mesh.material.opacity = 0.5 * k * k;
  }
}
// 爆ぜの 闪光 (第102回・3周目): 当たった所の 縦の 十字の はく (第101回の 模様)。
// 爆ぜる輪は 地面に 伏せた 輪なので、遊ぶ カメラの 距離 (dist 55) では うすい
// 楕円に つぶれて しまい 「爆ぜた」が 読みにくい。十字の はくは どの 向きからでも
// 正面を 向くので、爆ぜが 明るい 出来事として 立つ。濃い橙の HDR (輝度 ~1.35 で
// ブルームの 閾値を 超える) — 爆ぜだけが 光る。包絡は 0.3 秒 かけて 上がり、
// 残りから ゆっくり 戻す (点滅の 決まり)。池は 6 個 (使い回し・draw call は
// 見える間だけ)。
const blastFlashes = [];
{
  const geo = haloCrossGeo(1);
  for (let i = 0; i < 6; i++) {
    const mat = matHaloTint[2].clone(); // 種 2 の 濃い橙 (閾値を 超える)
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    blastFlashes.push({ mesh, life: 0, maxLife: 0.55, base: 1 });
  }
}
let blastFlashCursor = 0;
function spawnBlastFlash(x, y, z, radius) {
  const it = blastFlashes[blastFlashCursor % blastFlashes.length];
  blastFlashCursor++;
  it.mesh.position.set(x, y + 0.35, z); // 当たった所のすこし上 (火の玉の 中心)
  it.mesh.visible = true;
  it.life = it.maxLife = 0.55;
  it.base = radius * 0.85;
  it.mesh.scale.setScalar(it.base * 0.55);
  it.mesh.material.opacity = 0;
}
function updateBlastFlashes(dt) {
  for (const it of blastFlashes) {
    if (!it.mesh.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.mesh.visible = false; continue; }
    const e = 1 - it.life / it.maxLife; // 0 → 1
    // 0.3 秒 かけて 上がり (smoothstep)、残り 45% から ゆっくり 下がる
    const up = Math.min(1, (e * it.maxLife) / 0.3);
    const rise = up * up * (3 - 2 * up);
    const dn = Math.min(1, Math.max(0, (e - 0.55) / 0.45));
    const fall = 1 - dn * dn * (3 - 2 * dn);
    it.mesh.material.opacity = 0.85 * rise * fall;
    it.mesh.scale.setScalar(it.base * (0.55 + 0.75 * e));
  }
}
// 爆ぜた所の煙 (粒のプールから。加算合成のうすい暖灰色なのでブルームには載らない)
// 第56回: 9 粒 → 12 粒。3 粒ずつ 遅く 長生きな 「残り煙」を 混ぜて、爆ぜの 後にも
// 雲が ひとかたまり 残る 感じに する (速い 粒は 立ちのぼって すぐ 消える)。
function spawnBlastSmoke(x, y, z, radius) {
  // 第148回: 煙と 火の粉を 爆ぜの 半径に 合わせる — 段 3 の 塔 (r 2.98) や
  // ボスの 爆ぜ (r 4.5〜5.5) が 段 1 と 同じ 大きさの 煙を 出していた。
  // 粒の 数と 広がり方と 立ちのぼる 高さの 3 つを radius から
  // (粒は 大きさの 引数が 無いので — 色は 従来どおり・r 2.4 = 従来の 12 粒)。
  const r = radius || 2.4;
  const n = 12 + Math.round(Math.max(0, r - 2.4) * 2);
  const upK = 0.85 + r * 0.06;
  const spreadK = 0.75 + r * 0.1;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.4 + Math.random() * 1.1) * spreadK;
    const slow = i % 3 === 0;
    addParticle(x, y + 0.1, z,
      Math.cos(a) * sp,
      ((slow ? 0.45 : 0.7) + Math.random() * (slow ? 0.4 : 0.9)) * upK,
      Math.sin(a) * sp,
      slow ? 0.95 + Math.random() * 0.4 : 0.55 + Math.random() * 0.35,
      0.34, 0.30, 0.27, -0.4, slow ? 1.1 : 1.6);
  }
}
// 爆ぜた所の火の粉 (第56回・2周目): 上へ 弧を 書いてから 落ちる 明るい 橙の 粒。
// 煙は 上へ・火花は 四方へ散るが、火の粉は **落ちる** — 縦の 動きが 一つ 増える
// だけで 爆ぜに 重みと 熱が 出る。粒は 使い回しの プールから (draw call +0)。
function spawnBlastEmbers(x, y, z, radius) {
  // 第148回: 火の粉も 半径とともに (数と 弧の 広がり・r 2.4 = 従来の 8 粒)
  const r = radius || 2.4;
  const n = 8 + Math.round(Math.max(0, r - 2.4) * 1.5);
  const spreadK = 0.8 + r * 0.08;
  const upK = 0.85 + r * 0.06;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = (0.9 + Math.random() * 1.7) * spreadK;
    addParticle(x, y + 0.05, z,
      Math.cos(a) * sp, (1.7 + Math.random() * 1.7) * upK, Math.sin(a) * sp,
      0.5 + Math.random() * 0.35, 1.7, 0.8, 0.3, 5.2, 0.9);
  }
}

// ---------- 強くした時の光の柱 (ART: 光の柱と輪・数を決めて使い回す) ----------
// 塔の上に立つ桃橙の加算合成の円錐。0.7 秒かけて伸びながら上へ広がり、ゆっくり消える
// (局所的な変化なので画面全体の点滅の決まりには触れない)。
const upgradePillars = [];
{
  const geo = new THREE.CylinderGeometry(0.5, 0.72, 3.2, 12, 1, true);
  for (let i = 0; i < 4; i++) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    mat.color.setRGB(1.9, 1.4, 0.85); // 桃橙の HDR (ブルームに載る)
    const mesh = new THREE.Mesh(geo, mat);
    mesh.visible = false;
    scene.add(mesh);
    upgradePillars.push({ mesh, life: 0, maxLife: 0.7 });
  }
}
let pillarCursor = 0;
function spawnUpgradePillar(x, y, z) {
  const it = upgradePillars[pillarCursor % upgradePillars.length];
  pillarCursor++;
  it.mesh.position.set(x, y + 1.7, z);
  it.mesh.visible = true;
  it.life = it.maxLife = 0.7;
  it.mesh.scale.set(0.7, 0.6, 0.7);
  it.mesh.material.opacity = 0.85;
}
function updateUpgradePillars(dt) {
  for (const it of upgradePillars) {
    if (!it.mesh.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.mesh.visible = false; continue; }
    const k = it.life / it.maxLife; // 1 → 0
    // 柱は伸びながら上へ少し動いてゆっくり消える (0.7 秒)
    it.mesh.scale.set(0.7 + (1 - k) * 0.5, 0.6 + (1 - k) * 0.8, 0.7 + (1 - k) * 0.5);
    it.mesh.position.y += dt * 1.2;
    it.mesh.rotation.y += dt * 2;
    it.mesh.material.opacity = 0.85 * k;
  }
}
// 爆ぜ 1 回の効果 (輪 + 残り熱 + 煙 + 火の粉 + 短い闪光 + 火花)
// 第56回: 輪の 終端を 傷の半径に 合わせ、残り熱と 火の粉を 足した。
function spawnBlastEffect(x, y, z, radius) {
  spawnBlastRing(x, y - 0.25, z, radius);
  spawnBlastScorch(x, y - 0.25, z, radius);
  spawnBlastFlash(x, y, z, radius);
  spawnBlastSmoke(x, y, z, radius);
  spawnBlastEmbers(x, y, z, radius);
  fireMuzzleFlash(x, y, z, 2.4);
  spawnHitSparks(x, y, z, [1.4, 0.75, 0.4]); // 爆ぜる火花は濃い橙 (第54回)
}

// ---------- 雷の筋 (雷の塔: 跳ねる光の筋・数を決めて使い回す) ----------
// 1 本の筋 = 7 点のジグザグ (6 区画)。全部で 1 本の LineSegments にまとめて描く (draw call +1)。
// 色は電光の青白 (包絡の峰でも 線形輝度 ~1.4 でブルームに載る — 第59回の包絡のあわせて直す)。
// 第59回: 寿命 0.22 → 0.34 秒 + なめらかな包絡 (0.08 秒の立ち上がり → 滑らかに減衰・
// 急な on/off を 無くす — 点滅の決まり「雷の光は 0.3 秒以上かけて明るくし、ゆっくり戻す」に 従う)。
// 第59回: 筋は 当たった敵を 追う (敵が 動いても 筋が 跟着する・死んだら 最後の位置に 残る)。
const MAX_BOLTS = 32;
const BOLT_PTS = 7;
const BOLT_LIFE = 0.34;
// 第105回 (I11 3周目): 筋を 1px の 線 (LineSegments) から **カメラ向けの 帯 (リボン)** に —
// 遊ぶ カメラの 距離 (dist 55 ほど) では 1px の 線は ほぼ 見えず、「跳ねる 光の 筋」が
// 絵から 消えて いた。幅のある 帯 (真ん中が 明るく 核・ふちが 柔らかく 溶ける) に して
// 遊ぶ 距離でも 筋が 読めるように。ジグザグの 中心線・包絡・敵の 追従は 従来どおり
// (点滅の 決まりは 変えない)。三角形は 帯 1 本 12 (池 32 で 最大 384)・draw call は 1 のまま。
const BOLT_W = 0.34; // 帯の 幅 (ワールド単位) — 遊ぶ 距離で 数 px + ブルームの  halo
function makeArcRibbonTexture() {
  // 横 (帯の 幅方向) のみ の 模様: 真ん中の 明るい 核 + 青白く 溶ける ふち + 両端を 0 へ
  // (第103回の 滝の 横 alpha マスクと 同じ 言葉 — 面の ふちが 見えない)
  const cv = document.createElement('canvas');
  cv.width = 64; cv.height = 8;
  const g = cv.getContext('2d');
  for (let x = 0; x < 64; x++) {
    const t = (x + 0.5) / 64;
    const e = Math.abs(2 * t - 1); // 0 = 中心・1 = ふち
    const core = Math.pow(1 - e, 10);
    const halo = Math.pow(1 - e, 2.2) * 0.45;
    const a = Math.min(1, core * 0.9 + halo);
    const r = Math.round(255 - 105 * e), gg = Math.round(255 - 65 * e), b = 255;
    g.fillStyle = `rgba(${r},${gg},${b},${a.toFixed(3)})`;
    g.fillRect(x, 0, 1, 8);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const boltPos = new Float32Array(MAX_BOLTS * BOLT_PTS * 2 * 3);
const boltCol = new Float32Array(MAX_BOLTS * BOLT_PTS * 2 * 3);
const boltUv = new Float32Array(MAX_BOLTS * BOLT_PTS * 2 * 2);
const boltGeo = new THREE.BufferGeometry();
boltGeo.setAttribute('position', new THREE.BufferAttribute(boltPos, 3));
boltGeo.setAttribute('color', new THREE.BufferAttribute(boltCol, 3));
boltGeo.setAttribute('uv', new THREE.BufferAttribute(boltUv, 2));
{
  // uv は 固定 (帯の 幅方向 v = 0/1・長さまた u = t) と index (quad の 列) は 最初に 一度だけ
  let o = 0, u = 0;
  const idx = new Uint16Array(MAX_BOLTS * (BOLT_PTS - 1) * 6);
  for (let b = 0; b < MAX_BOLTS; b++) {
    const base = b * BOLT_PTS * 2;
    for (let i = 0; i < BOLT_PTS; i++) {
      const t = i / (BOLT_PTS - 1);
      boltUv[u++] = t; boltUv[u++] = 0;
      boltUv[u++] = t; boltUv[u++] = 1;
    }
    for (let i = 0; i < BOLT_PTS - 1; i++) {
      const a = base + i * 2;
      idx[o++] = a; idx[o++] = a + 1; idx[o++] = a + 2;
      idx[o++] = a + 1; idx[o++] = a + 3; idx[o++] = a + 2;
    }
  }
  boltGeo.setIndex(new THREE.BufferAttribute(idx, 1));
}
boltGeo.setDrawRange(0, 0);
const boltMat = new THREE.MeshBasicMaterial({
  map: makeArcRibbonTexture(), vertexColors: true, transparent: true,
  blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
});
const boltRibbon = new THREE.Mesh(boltGeo, boltMat);
boltRibbon.frustumCulled = false;
scene.add(boltRibbon);
const bolts = []; // { ax..bz, life, maxLife, amp, ae, be }
function spawnBolt(ax, ay, az, bx, by, bz, ae, be) {
  let b;
  if (bolts.length < MAX_BOLTS) {
    b = {};
    bolts.push(b);
  } else {
    b = bolts.shift(); // 満杯の時は一番古い筋を使い回す
    bolts.push(b);
  }
  b.ax = ax; b.ay = ay; b.az = az;
  b.bx = bx; b.by = by; b.bz = bz;
  b.life = b.maxLife = BOLT_LIFE;
  b.amp = 0.16 + Math.hypot(bx - ax, by - ay, bz - az) * 0.05;
  b.ae = ae || null; // 始まりの敵 (追う・null なら 塔の頭の 固定点)
  b.be = be || null; // 終わりの敵 (追う)
}

// ---------- 段階的な 光の 効果 (第59回: 「次々に 跳ねる」が 動きで 読める) ----------
// 傷は 即時 (遊びの 計算は 変えていない)。光の筋・火花・闪光だけ 跳ねごとに 0.06 秒 遅らせて
// 順に 立たせ、跳ねが 移動として 見えるように する。resetGame で 片付ける。
const CHAIN_HOP_DELAY = 0.06;
const fxQueue = []; // { t, fn }
function afterFx(t, fn) { fxQueue.push({ t, fn }); }
function updateFxQueue(dt) {
  for (let i = fxQueue.length - 1; i >= 0; i--) {
    const it = fxQueue[i];
    it.t -= dt;
    if (it.t <= 0) { fxQueue.splice(i, 1); it.fn(); }
  }
}
const _ba = new THREE.Vector3();
const _bb = new THREE.Vector3();
const _bd = new THREE.Vector3();
const _bu = new THREE.Vector3();
const _bw = new THREE.Vector3();
const _bt1 = new THREE.Vector3();
const _bt2 = new THREE.Vector3();
const _bv = new THREE.Vector3();
const _bs = new THREE.Vector3();
const _boltPts = [];
for (let i = 0; i < BOLT_PTS; i++) _boltPts.push(new THREE.Vector3());
function updateBolts(dt) {
  for (let i = bolts.length - 1; i >= 0; i--) {
    bolts[i].life -= dt;
    if (bolts[i].life <= 0) bolts.splice(i, 1);
  }
  let vi = 0; // 頂点の 番地 (1 点 2 頂点)
  for (const b of bolts) {
    // 第59回: 端の敵を追う (生きている間だけ。死んだら 最後の位置に 残る)
    if (b.be && b.be.alive) {
      enemyWorldPos(b.be, _bt1);
      b.bx = _bt1.x; b.bz = _bt1.z;
      b.by = _bt1.y + (b.be.flying ? 0.1 : 0.55 * b.be.scale);
    }
    if (b.ae && b.ae.alive) {
      enemyWorldPos(b.ae, _bt2);
      b.ax = _bt2.x; b.az = _bt2.z;
      b.ay = _bt2.y + (b.ae.flying ? 0.1 : 0.55 * b.ae.scale);
    }
    const k = b.life / b.maxLife; // 1 → 0
    // 第59回: なめらかな包絡 — 0.08 秒 立ち上がってから 滑らかに 減衰する (急な on/off を 無い)。
    // ジグザグの位置は毎フレーム変えてはじける感じを出す (小さい範囲だけ・包絡に 合わせて 弱める)
    const rise = Math.min(1, (b.maxLife - b.life) / 0.08);
    const env = rise * k * k;
    const flick = 0.85 + 0.15 * k;
    _ba.set(b.ax, b.ay, b.az);
    _bb.set(b.bx, b.by, b.bz);
    _bd.subVectors(_bb, _ba);
    _bu.crossVectors(_bd, _UP_Y);
    if (_bu.lengthSq() < 1e-6) _bu.set(1, 0, 0);
    _bu.normalize();
    _bw.crossVectors(_bd, _bu).normalize();
    // 中心線 (ジグザグ) を 先に 作ってから 各点で カメラ向けの 幅を 開ける (第105回)
    _boltPts[0].copy(_ba);
    for (let i = 1; i < BOLT_PTS; i++) {
      const t = i / (BOLT_PTS - 1);
      const s = Math.sin(Math.PI * t) * b.amp * (0.35 + 0.65 * env); // 端はつなぎ目、真ん中ほど大きく揺れる
      _boltPts[i].set(
        _ba.x + _bd.x * t + (_bu.x * (Math.random() - 0.5) + _bw.x * (Math.random() - 0.5)) * 2 * s,
        _ba.y + _bd.y * t + (_bu.y * (Math.random() - 0.5) + _bw.y * (Math.random() - 0.5)) * 2 * s,
        _ba.z + _bd.z * t + (_bu.z * (Math.random() - 0.5) + _bw.z * (Math.random() - 0.5)) * 2 * s);
    }
    // 包絡の峰 (env ≈ 0.585) にかけても 線形輝度 ~1.4 (ブルームの閾値 1.0 を超える) を保つ
    const r = 2.15 * env * flick, g = 2.5 * env * flick, bl = 3.95 * env * flick;
    for (let i = 0; i < BOLT_PTS; i++) {
      const t = i / (BOLT_PTS - 1);
      const p = _boltPts[i];
      // 帯の 幅の 向き = 筋の 向き × 視点の 向き (カメラに 向けた 面)。端は つまんで 真ん中ほど 開く
      _bv.subVectors(camera.position, p);
      _bs.crossVectors(_bd, _bv);
      if (_bs.lengthSq() < 1e-6) _bs.set(1, 0, 0);
      _bs.normalize();
      const w = BOLT_W * 0.5 * (0.3 + 0.7 * Math.sin(Math.PI * t));
      const o = vi * 3;
      boltPos[o] = p.x - _bs.x * w; boltPos[o + 1] = p.y - _bs.y * w; boltPos[o + 2] = p.z - _bs.z * w;
      boltPos[o + 3] = p.x + _bs.x * w; boltPos[o + 4] = p.y + _bs.y * w; boltPos[o + 5] = p.z + _bs.z * w;
      boltCol[o] = r; boltCol[o + 1] = g; boltCol[o + 2] = bl;
      boltCol[o + 3] = r; boltCol[o + 4] = g; boltCol[o + 5] = bl;
      vi += 2;
    }
  }
  boltGeo.setDrawRange(0, bolts.length * (BOLT_PTS - 1) * 6);
  boltGeo.attributes.position.needsUpdate = true;
  boltGeo.attributes.color.needsUpdate = true;
}
// ---------- 跳ね点の 電光の 光ノード (第59回: 跳ねるたびに 光の点が 立つ・池 8) ----------
// 筋は 「線」、ノードは 「点」 — 二層で 跳ねが 読みやすくなる。0.3 秒の包絡 (0.06 秒 立ち上がり)。
// ピークの線形輝度は ~0.55 (ブルームの閾値 1.0 の下 — 筋が主役で、ノードは やわらかい点)。
const ARC_NODE_LIFE = 0.3;
const arcNodes = [];
{
  const tex = makeGlowTexture(); // 太陽のはくと同じにじみ (色は 青白に 変える)
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex, blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    scene.add(s);
    arcNodes.push({ sprite: s, life: 0, maxLife: ARC_NODE_LIFE, base: 0.8 });
  }
}
let arcNodeCursor = 0;
function spawnArcNode(x, y, z, scale) {
  const it = arcNodes[arcNodeCursor % arcNodes.length];
  arcNodeCursor = (arcNodeCursor + 1) % arcNodes.length;
  it.sprite.position.set(x, y, z);
  it.sprite.visible = true;
  it.life = it.maxLife = ARC_NODE_LIFE;
  it.base = (0.7 + Math.random() * 0.25) * (scale || 1); // 第105回: 硬い敵には 大きな ノード
  it.sprite.scale.setScalar(it.base);
  it.sprite.material.color.setRGB(0.72, 0.88, 1.12); // 電光の青白 (筋と同じ 言葉)
  it.sprite.material.opacity = 0;
}
function updateArcNodes(dt) {
  for (const it of arcNodes) {
    if (!it.sprite.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.sprite.visible = false; continue; }
    const rise = Math.min(1, (it.maxLife - it.life) / 0.06);
    const k = it.life / it.maxLife;
    it.sprite.material.opacity = rise * k * k; // なめらかな包絡 (点滅の決まり)
    it.sprite.scale.setScalar(it.base * (0.8 + 0.5 * (1 - k))); // 消えるときに 少し広がる
  }
}

// 雷が当たった所の電光の火花 (粒のプールから。青白なので橙の火花と区別できる)
function spawnArcSparks(x, y, z) {
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1.2 + Math.random() * 2.0;
    addParticle(x, y, z,
      Math.cos(a) * sp, 1.2 + Math.random() * 2.0, Math.sin(a) * sp,
      0.16 + Math.random() * 0.14, 0.85, 1.0, 1.5, 6, 1.5);
  }
}

// ---------- 口の光 (muzzle・短く光る sprite・数を決めて使い回す) ----------
// 第100回: とが付きの はく 模様 + 少し 大きく + 0.1 秒 slightly 長くとって
// 遊ぶ カメラの 距離でも 「撃った」が 読めるように。当所の 闪光も 同じ プールを
// 使う (spawnImpactGlow) — 粒と 同じ 「数を決めて 使い回す」 決まり。
const muzzlePool = [];
{
  const tex = makeMuzzleTexture(); // とが付きの はく (桃色のにじみの 代わり)
  for (let i = 0; i < 12; i++) {
    const mat = new THREE.SpriteMaterial({
      map: tex, blending: THREE.AdditiveBlending,
      depthWrite: false, transparent: true, fog: false,
    });
    const s = new THREE.Sprite(mat);
    s.visible = false;
    scene.add(s);
    muzzlePool.push({ sprite: s, life: 0, maxLife: 0.1, base: 0.6 });
  }
}
let muzzleCursor = 0;
// 第146回 (I06・4周目): 口の光の とがを **画面の 撃つ向きに 揃える**。
// 前は 毎回 まかなげきな 向きだった ので 「どこへ 撃ったか」が 光に 乗らなかった。
// とがは 45° + i×90° の × 形で 镜像に対して 対称なので、符号の 規約が 逆でも
// 線の上には 落ちる — 求めるのは 角度の 正確さでは なく 「闪光が 撃った 方向に
// 立つ」という 読み方。 dirが 無い時は 従来どおり まかない。
const _mq = new THREE.Quaternion();
const _md = new THREE.Vector3();
function muzzleScreenRot(dir) {
  if (!dir) return Math.random() * Math.PI;
  _mq.copy(camera.quaternion).conjugate(); // world → view (view の x右 y上 が 画面の 向き)
  _md.copy(dir).applyQuaternion(_mq);
  // 模様の とがは 45° から — ひとつの とがを 撃つ向きに 合わせる
  return Math.atan2(_md.y, _md.x) - Math.PI / 4 + (Math.random() - 0.5) * 0.16;
}
function fireMuzzleFlash(x, y, z, scale, tint, dir) {
  const it = muzzlePool[muzzleCursor % muzzlePool.length];
  muzzleCursor = (muzzleCursor + 1) % muzzlePool.length;
  it.sprite.position.set(x, y, z);
  it.sprite.visible = true;
  it.life = it.maxLife = 0.1 + Math.random() * 0.04;
  it.base = (0.78 + Math.random() * 0.34) * (scale || 1);
  it.sprite.scale.setScalar(it.base);
  it.sprite.material.opacity = 1;
  it.sprite.material.rotation = muzzleScreenRot(dir); // とがの 向きを 撃つ向きに (第146回)
  // 塔の種ごとの色 (第54回): 霜は冷たい青・爆ぜるは濃い橙。既定 (桃色) はそのまま
  if (tint) it.sprite.material.color.setRGB(tint[0], tint[1], tint[2]);
  else it.sprite.material.color.setRGB(1, 1, 1);
}
function updateMuzzleFlashes(dt) {
  for (const it of muzzlePool) {
    if (!it.sprite.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.sprite.visible = false; continue; }
    const k = it.life / it.maxLife; // 1 → 0
    it.sprite.material.opacity = k * k * (3 - 2 * k); // smoothstep (点滅の 決まりと同じ言葉)
    it.sprite.scale.setScalar(it.base * (0.7 + 0.7 * (1 - k)));
  }
}
// 当たった所の 短い 闪光 (第100回): 火花 (粒) と 合わせて 「当たった」が
// 一目で 読めるように。muzzle プールを 使い回す (draw call は 見える間だけ)。
function spawnImpactGlow(x, y, z, col, scale, dir) {
  fireMuzzleFlash(x, y, z, scale || 0.62, col, dir);
}

// ---------- 弾 ----------
const bullets = [];
const bulletGeo = new THREE.SphereGeometry(0.09, 6, 6);
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xFFD9A8 });
// 弾を HDR に (線形輝度 ~1.9)。ブルームの閾値 1.0 を超えて光る弾の芯になる。
bulletMat.color.setRGB(2.6, 1.75, 0.95);
// 爆ぜる弾 (種 2): 大きくて橙寄り。芯の線形輝度 ~1.6 で同様にブルームに載る。
const blastBulletGeo = new THREE.SphereGeometry(0.15, 8, 6);
const blastBulletMat = new THREE.MeshBasicMaterial();
blastBulletMat.color.setRGB(2.5, 1.35, 0.7);
// 霜の弾 (種 3): 小さな結晶の形。芯の線形輝度 ~1.54 で青く冷たいブルーム。
// 第147回: 1.25 → 1.54 — 閾値 1.0 を かすかに 超えるだけだと 遊ぶ 距離で
// 冷たい 光が 読めなかった (他の 2 種の 弾は 1.6〜1.9 で 乗っていた)。青の hue は そのまま。
const frostBulletGeo = new THREE.OctahedronGeometry(0.11, 0);
const frostBulletMat = new THREE.MeshBasicMaterial();
frostBulletMat.color.setRGB(1.15, 1.6, 2.05);
// 弾は InstancedMesh で描く (第32回・重さ): 発射のたびに Mesh を作って scene に足ると
// draw call と確保が増えるので、種ごとに IM を 1 つ置いて使い回す。
// 弾は回らない・縮まない (位置だけ) なので行列は並進だけで足りる。
const bulletIM = new THREE.InstancedMesh(bulletGeo, bulletMat, 96);
const blastBulletIM = new THREE.InstancedMesh(blastBulletGeo, blastBulletMat, 48);
const frostBulletIM = new THREE.InstancedMesh(frostBulletGeo, frostBulletMat, 48);
for (const im of [bulletIM, blastBulletIM, frostBulletIM]) {
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.count = 0;
  im.visible = false;
  im.frustumCulled = false; // 行列は毎フレーム書くので包围は計算しない
  im.castShadow = false; // 弾は影を落とさない (重さの決まり: 影を落とす物を絞る)
  scene.add(im);
}
const bulletFree = []; // 弾オブジェクトの使い回し (発射のたびに作らない)
// 弾の種ごとの色 (第54回): 軌跡の粒 (sparkle) と口の光で種 1・2・3 を色で分ける。
// kind は発射の時に弾オブジェクトに覚えさせる (更新のたびに IM を調べない)
const TRAIL_PCOL = {
  normal: [0.9, 0.62, 0.38],   // 桃橙 (従来どおり)
  blast: [1.05, 0.55, 0.28],  // 濃い橙
  frost: [0.5, 0.7, 0.98],    // うす青
};
const MUZZLE_TINT = {
  normal: null,               // 桃色のにじみのまま
  blast: [1.4, 0.85, 0.5],
  frost: [0.75, 0.95, 1.35],
};
// 雷の塔の 口の光 (第146回): この塔の 「口」は 浮かぶ輪の 真ん中。電光の 青白
// (跳ねる光の筋と 同じ 言葉) で 輪が 「撃った」を 輪の 位置から 語る。
const ARC_TINT = [0.82, 1.02, 1.5];
// IMごとの「今飞んでいる弾の数」 (発射と除去で数える)。writeBulletInstances は毎フレーム
// count を書き直すので、発射時の満杯判定ははこの数で行う (count は前フレームの値になるため)。
const bulletIMActive = new Map([[bulletIM, 0], [blastBulletIM, 0], [frostBulletIM, 0]]);

// 打ちかけの弾を片付けて IM と数えを 0 に戻す (resetGame / endWave / gameOver / victory から呼ぶ)
function clearBullets() {
  for (const b of bullets) bulletFree.push(b);
  bullets.length = 0;
  bulletIMActive.set(bulletIM, 0);
  bulletIMActive.set(blastBulletIM, 0);
  bulletIMActive.set(frostBulletIM, 0);
  bulletIM.count = 0; bulletIM.visible = false;
  blastBulletIM.count = 0; blastBulletIM.visible = false;
  frostBulletIM.count = 0; frostBulletIM.visible = false;
  // 軌跡の帯も片付ける (弾が無くなったのに筋だけが宙に残らないように・第54回)
  trailSegs.length = 0;
  trailCursor = 0;
  trailGeo.setDrawRange(0, 0);
  trailLines.visible = false;
}

function fireBullet(tower, target) {
  const st = tower.stats; // 段ごとの値 (level で強さが上がる)
  const isBlast = st.splash > 0;
  const isFrost = !!st.frost;
  const im = isBlast ? blastBulletIM : isFrost ? frostBulletIM : bulletIM;
  if (bulletIMActive.get(im) >= im.instanceMatrix.count) return; // プール満杯ならこの発射は省く (通常では起きない数)
  bulletIMActive.set(im, bulletIMActive.get(im) + 1);
  Snd.shot(tower.type || 1, tower.grp.position, tower.level); // 塔ごとに違う撃つ音 (第31回・第79回: 塔の方向から・第124回: 段とともに育つ)
  const b = bulletFree.pop() || { pos: new THREE.Vector3(), im: null, target: null, speed: 0, dmg: 0, splash: 0, slowDur: 0, life: 0, trailT: 0, kind: 'normal', px: 0, py: 0, pz: 0 };
  b.im = im;
  b.kind = isBlast ? 'blast' : isFrost ? 'frost' : 'normal';
  b.target = target;
  b.speed = isBlast ? 20 : isFrost ? 22 : 26;
  b.dmg = st.dmg;
  b.splash = st.splash;
  b.slowDur = st.slowDur;
  b.life = 2.0;
  b.trailT = 0;
  // 爆ぜる弾の 放物弧 (第102回・3周目): 他の 塔の 直線の 軌跡と 違って
  // 殻が 弧を 書いて 落ちる。弧の 高さは initial の 距離に 従う (遠い 的に
  // 投げるほど 高い 弧)。軌跡の 帯が 弧を そのまま 描くので 「殻」が 読める。
  if (isBlast) {
    enemyWorldPos(target, _vArc);
    _vArc.y += 0.5; // 胴の 中心 (当たりと 同じ めざし方)
    b.arcStart = Math.max(1, b.pos.distanceTo(_vArc));
    b.arcH = Math.min(2.2, Math.max(0.7, b.arcStart * 0.22));
  } else {
    b.arcStart = 0;
    b.arcH = 0;
  }
  b.lift = 0;
  // 口の方向 (頭の向き) と出し口 (共有の临时変数を使う・発射のたびに確保しない)
  _v.copy(tower.grp.position);
  _v.y += isBlast ? 1.3 : 1.03; // 爆ぜる塔は鐘の口から出す
  _v2.set(Math.sin(tower.head.rotation.y), 0, Math.cos(tower.head.rotation.y));
  b.pos.copy(_v).addScaledVector(_v2, 0.7);
  b.px = b.pos.x; b.py = b.pos.y; b.pz = b.pos.z; // 軌跡の帯の始まり (発射の口)
  // 口の光 (短く光る・種ごとに色と大きさ) と口の火花
  const mx = _v.x + _v2.x * 0.78, my = _v.y + 0.06, mz = _v.z + _v2.z * 0.78;
  // 第146回: とがを 撃つ向きに 揃える + 段ごとに 少し 大きく (強い塔の 撃つ光が
  // 弱い塔と 同じ 大きさでは 「強くなった」が 光に 乗らなかった)
  const lvlScale = 1 + ((tower.level || 1) - 1) * 0.12;
  fireMuzzleFlash(mx, my, mz, (isBlast ? 1.35 : isFrost ? 1.1 : 1) * lvlScale, MUZZLE_TINT[b.kind], _v2);
  const pc0 = TRAIL_PCOL[b.kind];
  for (let i = 0; i < 3; i++) {
    addParticle(mx, my, mz,
      _v2.x * (2 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      (Math.random() - 0.2) * 1.2,
      _v2.z * (2 + Math.random() * 2) + (Math.random() - 0.5) * 1.5,
      0.1 + Math.random() * 0.08, pc0[0], pc0[1], pc0[2], 0, 2);
  }
  // 第150回 (I10・4周目): 霜の塔の 息 — 結晶から ゆっくり 長生きな 冷気の 霧が 漂う。
  // 上の 速い 火花 (0.1 秒で 消える)は 弾の 軌跡の 添え物で、これは 口の ところに
  // 残って 漂う — 弾が 飛んだ あとも 「この塔は 冷たい」が 塔の側で 語られる。
  // 粒は プールから (draw call +0)。色は 霜の 粒の 家族 (閾値 1.0 の 下 = 光らない 霧)。
  if (isFrost) {
    for (let i = 0; i < 3; i++) {
      addParticle(mx + (Math.random() - 0.5) * 0.12, my + 0.04 + Math.random() * 0.08, mz + (Math.random() - 0.5) * 0.12,
        _v2.x * (0.4 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.35,
        0.12 + Math.random() * 0.22,
        _v2.z * (0.4 + Math.random() * 0.5) + (Math.random() - 0.5) * 0.35,
        0.5 + Math.random() * 0.3, 0.4, 0.54, 0.8, -0.12, 2.4);
    }
  }
  bullets.push(b);
}

// ---------- 雷の連鎖 (種 4: 弾ではなく即時・当たった敵から次々に跳ねる) ----------
// 1 発目の傷は def.dmg、跳ねるごとに 0.75 倍。硬い敵 (heavy・石のゴーレム) には hardBonus 倍。
// 跳ね先用は def.chain 体まで (1 + chain 体が対象)。jumpDist 以内にあたっていない敵がいないところで止まる。
// 第59回: 傷は 即時のまま (遊びの 計算は 変えていない)。光の 効果だけ 跳ねごとに 0.06 秒 遅らせて
// 順に 立たせ、「次々に 跳ねる」が 動きで 読めるように した。筋は 当たった 敵を 追う。
const _vq = new THREE.Vector3();
const _vArc = new THREE.Vector3(); // 爆ぜる弾の弧の initial 距離を 測る 临时変数 (第102回)
const _vMz = new THREE.Vector3(); // 口の光・火花の 向き (第146回)
function fireChainLightning(tower, first) {
  Snd.shot(4, tower.grp.position, tower.level); // 雷の塔の撃つ音 (第31回・第79回: 塔の方向から・第124回: 段とともに育つ)
  const st = tower.stats; // 段ごとの値 (chain は段ごとに +1)
  const hit = [first];
  let cur = first;
  // 筋の始まりは塔の頭の跳ねる輪の真ん中 (柱の上・group の中心なので回転の影響を受けない)
  let fx = tower.grp.position.x, fy = tower.grp.position.y + 1.93, fz = tower.grp.position.z;
  let fe = null; // 始まりの敵の参照 (追う用・null なら 塔の頭の 固定点)
  let dmg = st.dmg;
  // 第146回: 雷の塔にも 口の光を — 輪の 真ん中から 最初の ねらいの 方へ 立つ
  enemyWorldPos(first, _vMz);
  _vMz.x -= fx; _vMz.y -= fy; _vMz.z -= fz;
  if (_vMz.lengthSq() < 1e-8) _vMz.set(0, 1, 0); else _vMz.normalize();
  fireMuzzleFlash(fx, fy, fz, 1.05 + ((tower.level || 1) - 1) * 0.12, ARC_TINT, _vMz);
  for (let j = 0; j <= st.chain; j++) {
    const hardMul = (cur.heavy || cur.hard) ? st.hardBonus : 1;
    damageEnemy(cur, Math.max(1, Math.round(dmg * hardMul))); // 傷は 即時
    // 第151回 (I11・4周目): 雷の傷は 熱い光ではなく 電気で 語る — 一般的な hitFlash は 抑えて
    // 電気の帯 (arcFlash) を 筋の 到达の 時に 立てる (光が 筋と 一緒に 届く。「次々に 跳ねる」が 妨げられない)
    cur.hitFlash = 0;
    enemyWorldPos(cur, _v);
    const cx = _v.x, cy = _v.y + (cur.flying ? 0.1 : 0.55 * cur.scale), cz = _v.z;
    // 光の 効果は 跳ねごとに 遅らせる (tgt が 倒れていたら 倒れた 位置へ 出す)
    const tgt = cur;
    const ax = fx, ay = fy, az = fz;
    const aeJ = fe;
    afterFx(j * CHAIN_HOP_DELAY, () => {
      let px = cx, py = cy, pz = cz;
      if (tgt.alive) {
        enemyWorldPos(tgt, _vq);
        px = _vq.x; py = _vq.y + (tgt.flying ? 0.1 : 0.55 * tgt.scale); pz = _vq.z;
      }
      spawnBolt(ax, ay, az, px, py, pz, aeJ, tgt);
      // 第151回: 電気の帯 — からだが 青白に 染まる (硬い敵は 長い帯。「雷が 硬いのに 噛み込んだ」が からだの側で 読める)
      if (tgt.alive) { tgt.arcFlash = tgt.arcFlashMax = hardMul > 1 ? 0.45 : 0.28; }
      // 第146回: 当所の 闪光も 筋の 向きに 揃えて 電光の 青白に (筋と 同じ 言葉)
      _vMz.set(px - ax, py - ay, pz - az);
      if (_vMz.lengthSq() < 1e-8) _vMz.set(0, 1, 0); else _vMz.normalize();
      fireMuzzleFlash(px, py, pz, 1.1, ARC_TINT, _vMz); // 当たった所の短い闪光
      spawnArcSparks(px, py, pz);
      spawnArcNode(px, py, pz); // 跳ね点の 電光の 光ノード (第59回)
      if (hardMul > 1) {
        // 第105回: 硬い敵 (ゴーレム・重い歩き手) — 「雷が 噛み込んだ」を 大きな 闪光 +
        // 大きな 光ノード + 火花がもうひとつで 読む (hardBonus の 倍傷が からだで 伝わる)
        fireMuzzleFlash(px, py, pz, 1.75, ARC_TINT, _vMz);
        spawnArcNode(px, py, pz, 1.6);
        spawnArcSparks(px, py, pz);
      }
    });
    // 次: 跳ねる距離の中で一番近い、まだ当たっていない敵
    let next = null;
    let bestD2 = st.jumpDist * st.jumpDist;
    for (const e of enemies) {
      if (!e.alive || hit.indexOf(e) >= 0) continue;
      e.route.pathPos(e.d, _v2);
      const dx = _v2.x - cx, dz = _v2.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 <= bestD2) { bestD2 = d2; next = e; }
    }
    if (!next) break;
    dmg *= 0.75;
    hit.push(next);
    cur = next;
    fe = tgt; fx = cx; fy = cy; fz = cz;
  }
}

// 霜の弾が当たった所の霜の霧 (粒のプールから。うす青・ブルームには載らない)
function spawnFrostPuff(x, y, z) {
  for (let i = 0; i < 5; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.4 + Math.random() * 0.9;
    addParticle(x, y + 0.15, z,
      Math.cos(a) * sp, 0.5 + Math.random() * 0.7, Math.sin(a) * sp,
      0.4 + Math.random() * 0.25, 0.45, 0.62, 0.85, -0.3, 1.8);
  }
}

// 第150回 (I10・4周目): 霜が溶けて戻る瞬間 — 小さな冷気の吹雪。
// 霜の印は尽きる直前 0.35 秒から 溶けていた (色が薄まり・結晶がしぼむ) が、
// 尽きた瞬間は 無音だった — 敵は 何も ないことに して 普通の速さに 戻った。
// これからは 「最後の 霜が 溶けて 足が 戻る」が 出来事として 読める。
// 粒は 戦闘の プールから 使い回す (draw call +0)。遊びの計算 (slowT・SLOW_FACTOR) は 不変。
const _vThaw = new THREE.Vector3();
function spawnThawPuff(e) {
  enemyWorldPos(e, _vThaw);
  const py = _vThaw.y + (e.flying ? 0.15 : 0.12);
  for (let i = 0; i < 6; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.45 + Math.random() * 0.65;
    addParticle(_vThaw.x + Math.cos(a) * 0.16, py + Math.random() * 0.12, _vThaw.z + Math.sin(a) * 0.16,
      Math.cos(a) * sp, 0.22 + Math.random() * 0.3, Math.sin(a) * sp,
      0.45 + Math.random() * 0.25, 0.42, 0.56, 0.82, -0.22, 1.7);
  }
}

// ---------- 霜の輪と 霜の印 (第58回・遅くする塔 I10・2周目) ----------
// ART の 「遅くする塔は 霜や霧の輪」を 二層で 満たす。
// (1) 霜の輪: 弾が 当たった所に 冷たい 空気の 輪が 広がる (0.5 秒・半径 ~1)。
//     爆ぜる輪が 「傷の 範囲」(終端 1.0r) を 指すの に対し、霜の輪は 「冷気の 一吹け」
//     — 小さく・ゆっくり・光らない (線形輝度 ~0.66 で 閾値 1.0 の 下)。池は 8 個。
// (2) 霜の印: 遅くなった 敵の 足下に うす青の 霜の輪が 付いて 歩く (1 つの
//     InstancedMesh・draw call +1)。輪は ゆっくり 「呼吸」する (スケールだけ・
//     明るさは 変えない — 点滅の 決まりに 触れない)。slowT が 尽きる 直前
//     (0.35 秒) から 色が 薄まって 消える (霜が 溶ける)。池は 64: 霜の塔は
//     撃つ間隔 0.8 秒・slowDur 1.6 秒なので 何基でも 同時には この 数は はるかに 下。
const frostRings = [];
{
  const geo = new THREE.RingGeometry(0.7, 1.0, 30);
  for (let i = 0; i < 8; i++) {
    const mat = new THREE.MeshBasicMaterial({
      transparent: true, opacity: 0, blending: THREE.AdditiveBlending,
      depthWrite: false, side: THREE.DoubleSide, fog: false,
    });
    mat.color.setRGB(0.45, 0.68, 1.05); // 冷たい青 (輝度 ~0.66・ブルームに 載らない)
    const mesh = new THREE.Mesh(geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.visible = false;
    scene.add(mesh);
    frostRings.push({ mesh, life: 0, maxLife: 0.5, radius: 1 });
  }
}
let frostRingCursor = 0;
function spawnFrostRing(x, y, z, radius) {
  const it = frostRings[frostRingCursor % frostRings.length];
  frostRingCursor++;
  it.mesh.position.set(x, y, z);
  it.mesh.visible = true;
  it.life = it.maxLife = 0.5;
  it.radius = radius;
  it.mesh.scale.setScalar(radius * 0.2);
  it.mesh.material.opacity = 0.6;
}
function updateFrostRings(dt) {
  for (const it of frostRings) {
    if (!it.mesh.visible) continue;
    it.life -= dt;
    if (it.life <= 0) { it.mesh.visible = false; continue; }
    const k = it.life / it.maxLife; // 1 → 0
    // 輪は ゆっくり 広がって すっと 消える (0.5 秒 — 爆ぜる輪の 0.38 秒より
    // ゆっくり。冷たい空気は 漂って 引く)。点滅の 決まりより はるかに ゆっくり。
    it.mesh.scale.setScalar(it.radius * (0.2 + 0.8 * (1 - k)));
    it.mesh.material.opacity = 0.6 * k;
  }
}

const FROST_MARK_COL = [0.40, 0.62, 0.95]; // 霜の印の 色 (線形輝度 ~0.60・閾値の下)
// 第104回 (I10・3周目): 霜の印を 「うすい 輪」から 「霜の 星の 型」に —
// canvas に 描いた 6 本の腕と 横枝の 霜の星 (ふちを destination-in で 0 へ) を
// 寝かした 面に 載せる。輪は 遊ぶ 距離 (dist 55) で 「丸い 印」に しかなかったが、
// 腕と 横枝が あれば 「霜」が 形で 読める。三角形は 輪 44 → 面 2 に 減る。
function makeFrostMarkTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  const cx = 64, cy = 64;
  g.lineCap = 'round';
  g.strokeStyle = 'rgba(255,255,255,0.92)';
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const dx = Math.cos(a), dy = Math.sin(a);
    g.lineWidth = 3.4;
    g.beginPath();
    g.moveTo(cx + dx * 7, cy + dy * 7);
    g.lineTo(cx + dx * 55, cy + dy * 55);
    g.stroke();
    // 横枝 2 対 (霜の星の 腕から 斜めに 伸びる 小枝)
    g.lineWidth = 2.2;
    for (const [t, bl] of [[0.42, 15], [0.68, 10]]) {
      const px = cx + dx * 55 * t, py = cy + dy * 55 * t;
      for (const s of [1, -1]) {
        const ba = a + s * 0.72;
        g.beginPath();
        g.moveTo(px, py);
        g.lineTo(px + Math.cos(ba) * bl, py + Math.sin(ba) * bl);
        g.stroke();
      }
    }
    // 腕の 先 の 小さな ひし (結晶の 先)
    g.lineWidth = 2.0;
    g.beginPath();
    g.moveTo(cx + dx * 55, cy + dy * 55);
    g.lineTo(cx + dx * 61 + dy * 3.4, cy + dy * 55 - dx * 3.4);
    g.lineTo(cx + dx * 66, cy + dy * 55 - dx * 0);
    g.lineTo(cx + dx * 61 - dy * 3.4, cy + dy * 55 + dx * 3.4);
    g.closePath();
    g.stroke();
  }
  // 内側の 輪 + 真ん中の 点 (霜の核)
  g.lineWidth = 2.0;
  g.beginPath(); g.arc(cx, cy, 21, 0, Math.PI * 2); g.stroke();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.arc(cx, cy, 4.5, 0, Math.PI * 2); g.fill();
  // 横の alpha マスク (第103回の 滝と 同じ 言葉): ふちを 0 へ 溶かす
  g.globalCompositeOperation = 'destination-in';
  const rg = g.createRadialGradient(cx, cy, 18, cx, cy, 63);
  rg.addColorStop(0, 'rgba(0,0,0,1)');
  rg.addColorStop(0.72, 'rgba(0,0,0,0.85)');
  rg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
const frostMarkGeo = new THREE.PlaneGeometry(1.16, 1.16);
frostMarkGeo.rotateX(-Math.PI / 2); //  horizontal に 寝かせる (足元の 霜の 型)
const frostMarkMat = new THREE.MeshBasicMaterial({
  map: makeFrostMarkTexture(),
  transparent: true, blending: THREE.AdditiveBlending,
  depthWrite: false, side: THREE.DoubleSide, fog: false,
});
frostMarkMat.color.setRGB(1, 1, 1); // 色は instanceColor が 持つ (フェードの ため)
const frostMarkIM = new THREE.InstancedMesh(frostMarkGeo, frostMarkMat, 64);
frostMarkIM.count = 0;
frostMarkIM.visible = false;
frostMarkIM.frustumCulled = false;
scene.add(frostMarkIM);
const _colFrostMark = new THREE.Color();

// 第104回 (I10・3周目): 遅くなった敵の からだに 育つ 霜の 結晶 —
// 足元の 型と 染まりだけだと 遊ぶ 距離で 「遅くなった」が 読みにくかった。
// からだに 2 欠片の 小さな 結晶が 生えて (0.25 秒の 立ち上がり) 尽きる 直前に
// しぼんで 消える (霜が 溶ける)。1 つの InstancedMesh (draw call +1・
// 三角形 96×8)。光は 閾値 1.0 の 下 (emissive ~0.24・ブルームに 載らない)。
const FROST_SHARD_POOL = 96;
const frostShardGeo = new THREE.OctahedronGeometry(0.085, 0);
const frostShardMat = new THREE.MeshStandardMaterial({
  color: 0x9FC4DE, emissive: 0x6E96B8, emissiveIntensity: 0.5,
  roughness: 0.35, metalness: 0.05, flatShading: true,
});
const frostShardIM = new THREE.InstancedMesh(frostShardGeo, frostShardMat, FROST_SHARD_POOL);
frostShardIM.count = 0;
frostShardIM.visible = false;
frostShardIM.frustumCulled = false;
scene.add(frostShardIM);
// からだの offsets [x, y(地面), z, 傾き, y(飛ぶ)] (scale を 掛ける)
const FROST_SHARD_OFF = [[0.17, 0.5, 0.1, 0.7, 0.2], [-0.15, 0.32, -0.12, 2.1, 0.02]];

// 遅くなった敵の 霜の印を 毎フレーム 書き直す (updateEnemyInstances の 後ろで 呼ぶ)。
// ボスは 別の mesh (updateBoss) なので 印は 付けない (染まりも 付かないのと 同じ)。
function updateFrostMarks(t) {
  let n = 0;
  let sn2 = 0; // からだの 結晶の 取り分 (frostShardIM の index)
  for (const e of enemies) {
    if (!e.alive || e.boss || e.slowT <= 0) continue;
    if (n >= 64) break; // 池の 上限 (超えることは ないが 念の ため)
    enemyWorldPos(e, _v);
    // 呼吸: スケールだけ (±5%・~0.4 Hz・敵ごとに 位相を ずらす)。明るさは 変えない。
    const br = 1 + 0.05 * Math.sin(t * 2.6 + e.ph);
    const fade = e.slowT < 0.35 ? e.slowT / 0.35 : 1; // 尽きる 直前: 霜が 溶ける
    _sv.setScalar(e.scale * br * (0.85 + 0.15 * fade));
    // 第104回: 霜の星は ゆっくり 回る (0.4 rad/秒・敵ごとに 位相を ずらす)。
    // 回すのは スケールと ともに 「霜が 育って いる」動きの 一部 (明るさは 変えない)。
    _q.setFromAxisAngle(_UP_Y, t * 0.4 + e.ph * 1.7);
    _m.compose(_v2.set(_v.x, _v.y + (e.flying ? 0 : 0.07), _v.z), _q, _sv);
    frostMarkIM.setMatrixAt(n, _m);
    _colFrostMark.setRGB(FROST_MARK_COL[0] * fade, FROST_MARK_COL[1] * fade, FROST_MARK_COL[2] * fade);
    frostMarkIM.setColorAt(n, _colFrostMark);
    n++;
    // からだの 結晶 2 欠片: 0.25 秒の 立ち上がり (frostPop) + 尽きる 直前に しぼむ
    const pop = e.frostPop > 0 ? 1 - e.frostPop / 0.25 : 1;
    const pe = pop * pop * (3 - 2 * pop);
    const ss = e.scale * pe * fade;
    if (ss > 0.02 && sn2 + 2 <= FROST_SHARD_POOL) {
      for (const [ox, oy, oz, tilt, fy] of FROST_SHARD_OFF) {
        _sv.set(ss, ss * 1.7, ss);
        _q.setFromAxisAngle(_UP_Y, e.ph * 3.1 + tilt);
        _m.compose(_v2.set(
          _v.x + ox * e.scale,
          _v.y + (e.flying ? fy : oy) * e.scale,
          _v.z + oz * e.scale), _q, _sv);
        frostShardIM.setMatrixAt(sn2, _m);
        sn2++;
      }
    }
  }
  frostMarkIM.count = n;
  frostMarkIM.visible = n > 0;
  if (n > 0) {
    frostMarkIM.instanceMatrix.needsUpdate = true;
    if (frostMarkIM.instanceColor) frostMarkIM.instanceColor.needsUpdate = true;
  }
  frostShardIM.count = sn2;
  frostShardIM.visible = sn2 > 0;
  if (sn2 > 0) frostShardIM.instanceMatrix.needsUpdate = true;
}

// 弾を配列から外してプールへ返す (第32回の使い回し)。
// 配列が途中で片付けられている場合 (ボスを弾で倒して victory → clearBullets が
// 回し終わりに呼ばれる) は、二重に戻さず 数えも 引かない。
function releaseBullet(b) {
  const k = bullets.indexOf(b);
  if (k < 0) return; // もう配列にない (clearBullets 済み)
  bullets.splice(k, 1);
  bulletFree.push(b);
  bulletIMActive.set(b.im, Math.max(0, bulletIMActive.get(b.im) - 1));
}

function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i];
    if (!b) continue; // 配列が途中で片付けられた時 (ボス撃破など) は 読む物を飛ばす
    b.life -= dt;
    // 軌跡: 進んだ道を光る帯 (LineSegments のプール) で残す (第54回)
    // (発射の 1 フレーム目は 移動前と同じ場所なので 長さが 無い区画は 出さない)
    // 帯と粒は 弧を 含んだ 見かけの 高さ (第102回): 殻が 弧を 書いて 落ちるのを
    // 軌跡が そのまま 描く。当たりは base の 位置の まま (遊びの 計算は 不変)。
    const by = b.pos.y + (b.lift || 0);
    const tdx = b.pos.x - b.px, tdy = by - b.py, tdz = b.pos.z - b.pz;
    if (tdx * tdx + tdy * tdy + tdz * tdz > 1e-8) {
      addTrailSeg(b.px, b.py, b.pz, b.pos.x, by, b.pos.z, TRAIL_SEGCOL[b.kind] || TRAIL_SEGCOL.normal, 0.26, TRAIL_SEGW[b.kind] || 0.11);
    }
    b.px = b.pos.x; b.py = by; b.pz = b.pos.z;
    // 軌跡の粒 (sparkle・進んだ所に光る粒を残す・粒は使い回すプールから)
    b.trailT -= dt;
    if (b.trailT <= 0) {
      b.trailT = 0.03;
      const pc = TRAIL_PCOL[b.kind] || TRAIL_PCOL.normal;
      addParticle(b.pos.x, by, b.pos.z,
        (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4 + 0.2, (Math.random() - 0.5) * 0.4,
        0.2 + Math.random() * 0.1, pc[0], pc[1], pc[2], 0, 1.5);
    }
    const tp = b.target && b.target.alive ? enemyWorldPos(b.target, _v) : null;
    if (tp) {
      _v2.subVectors(tp, b.pos);
      _v2.y += b.target.flying ? 0.05 : 0.5; // 胴の中心をめざす (鳥は飛んでいる高さの中心)
      const dist = _v2.length();
      // 弧 (爆ぜる弾・第102回): 発射では q=1・当たるでは q=0 — 弧は 上がって
      // 的に 落ちる。qは 距離から (段ごとの 射程でも 弧の 形が 保たれる)。
      if (b.arcH) {
        const q = Math.min(1, Math.max(0, (dist - 0.55) / Math.max(0.001, b.arcStart - 0.55)));
        b.lift = Math.sin(Math.PI * q) * b.arcH;
      }
      if (dist < 0.55) {
        // 当たる (火花が散って、当たった敵が少し光る)
        if (b.splash > 0) {
          // 爆ぜる: 当たった所の周りの地上の敵へまとめて傷 + 爆ぜる輪と煙
          const px = b.pos.x, py = b.pos.y, pz = b.pos.z;
          spawnBlastEffect(px, py, pz, b.splash);
          const r2 = b.splash * b.splash;
          for (const e of enemies) {
            if (!e.alive || e.flying) continue;
            e.route.pathPos(e.d, _v);
            const dx = _v.x - px, dz = _v.z - pz;
            const d2 = dx * dx + dz * dz;
            if (d2 > r2) continue;
            damageEnemy(e, b.dmg);
            // ひるみ (第148回): 爆ぜに 吹き飛ぶ — 中心から 遠ざかる 横方向へ 押す。
            // 重い敵ほど 少なく (塊は 押されない・ゴーレムは ほとんど 動かない)・
            // 爆ぜの 中心に 近いほど 強い。見かけの だけ (傷の 半径は pathPosの まま)。
            const massK = e.boss ? 0 : e.golem ? 0.3 : e.heavy ? 0.55 : e.slime ? 0.8 : 1;
            if (massK > 0) {
              const d = Math.sqrt(d2);
              let ux, uz;
              if (d < 1e-4) { const a = Math.random() * Math.PI * 2; ux = Math.cos(a); uz = Math.sin(a); }
              else { ux = dx / d; uz = dz / d; }
              const mag = 0.34 * (0.45 + 0.55 * (1 - d / b.splash)) * massK;
              e.shoveT = SHOVE_DUR;
              e.shoveX = ux * mag;
              e.shoveZ = uz * mag;
            }
          }
          // 爆ぜの 音 (第148回): 殻の 着弾に 声の 無い のを 埋める (鐘の 一撃 → 弧 → 爆ぜ)
          Snd.blast({ x: px, y: py, z: pz });
        } else {
          // ゴーレムは硬い: 速く撃つ塔 (素の弾) の傷を半分にする。爆ぜる・霜は影響しない。
          // (この枝は splash = 0 なので golemPlain は 素の弾の 当たりだけ)
          const golemPlain = b.target.golem && !(b.slowDur > 0);
          // 霜の弾の火花は青白 (爆ぜる弾は濃い橙・ART: 当たった時の火花を種で分ける)
          // 第111回: ゴーレムに 当たる 素の弾は 石色の 火花 + 小さい 灰色の 闪光 + 跳ねる 欠片
          // 第146回: 火花と 闪光を 弾の 進む向きに 寄せる (四方均等の 爆止めでなく
          // 「突き当たった」が 向きで 読めるように)
          _vMz.copy(_v2).normalize();
          spawnHitSparks(b.pos.x, b.pos.y, b.pos.z,
            golemPlain ? [1.05, 0.95, 0.82] : (b.slowDur > 0 ? [0.75, 0.95, 1.4] : null), _vMz);
          // 当所の 短い 闪光 (第100回): 火花と 合わせて 色が 種ごとに 読める。
          // ゴーレムの 闪光は 小さく・灰色 (輝度 ~0.87 = 閾値の下 → 石は 光らない)
          spawnImpactGlow(b.pos.x, b.pos.y, b.pos.z,
            golemPlain ? [0.95, 0.86, 0.72] : (b.slowDur > 0 ? [0.75, 0.95, 1.4] : [1.35, 0.92, 0.55]),
            golemPlain ? 0.45 : 0.62, _vMz);
          if (golemPlain) spawnStoneClink(b.pos.x, b.pos.y, b.pos.z);
          let dmg = b.dmg;
          if (golemPlain) {
            dmg = Math.max(1, Math.round(dmg * 0.5));
          }
          damageEnemy(b.target, dmg);
          if (b.slowDur > 0 && b.target.alive) {
            // 霜の弾: 傷は小さいが足を遅くする (半分の速さ・slowDur 秒)
            b.target.slowT = Math.max(b.target.slowT, b.slowDur);
            b.target.frostPop = 0.25; // からだの 結晶の 立ち上がり (第104回)
            spawnFrostPuff(b.pos.x, b.pos.y, b.pos.z);
            // 霜の輪 (第58回): 当たった所に 冷たい空気の 輪が 広がる (ART: 遅くする塔は 霜や霧の輪)。
            // 地上の敵は 足元に・飛んでいる敵は からだの 高さに。
            enemyWorldPos(b.target, _v);
            spawnFrostRing(_v.x, _v.y + (b.target.flying ? 0 : 0.08), _v.z, 1.05);
          }
        }
        releaseBullet(b);
        continue;
      }
      _v2.normalize();
      b.pos.addScaledVector(_v2, b.speed * dt);
    } else {
      // 狙いが 居ない 弾 (倒れた 敵の ほうへ 飛んでいた) は 宙に 浮かせず
      // 0.3 秒で 片付ける — 「飛んでいる 弾の 数」(projectiles) が 実際には
      // 当たらなくなる 弾で 膨らまないように (第100回)
      b.pos.y += b.speed * dt * 0.2;
      if (b.life > 0.3) b.life = 0.3;
    }
    if (b.life <= 0) {
      releaseBullet(b);
    }
  }
  writeBulletInstances();
}

// 弾の位置を InstancedMesh に書く (第32回・重さ): 種ごとに 1 つの draw call。
// 飛んでいる弾が 1 発も無い時は visible = false なので draw call は +0。
function writeBulletInstances() {
  let n0 = 0, n1 = 0, n2 = 0;
  for (const b of bullets) {
    let im, idx;
    if (b.im === blastBulletIM) { im = b.im; idx = n1++; }
    else if (b.im === frostBulletIM) { im = b.im; idx = n2++; }
    else { im = bulletIM; idx = n0++; }
    _m.makeTranslation(b.pos.x, b.pos.y + (b.lift || 0), b.pos.z); // 弧を 含んだ 見かけの 高さ (第102回)
    im.setMatrixAt(idx, _m);
  }
  // count は「実際に書いた数」と「発射側の数え」の小さい方 (通常は同じ)
  bulletIM.count = Math.min(n0, bulletIMActive.get(bulletIM)); bulletIM.visible = bulletIM.count > 0;
  blastBulletIM.count = Math.min(n1, bulletIMActive.get(blastBulletIM)); blastBulletIM.visible = blastBulletIM.count > 0;
  frostBulletIM.count = Math.min(n2, bulletIMActive.get(frostBulletIM)); frostBulletIM.visible = frostBulletIM.count > 0;
}

// ---------- 塔の更新 ----------
// 塔の狙い方 (第42回・I40): T キーで 選んだ塔ごとに 切りかえる。
//   first: 先頭 (灯台にもっと近い敵。従来どおりの既定)
//   strong: 一番強い (今の体力が一番多い敵。同数の時は先頭)
//   near: 一番近い (塔にもっと近い敵。同距離の時は先頭)
const AIM_MODES = ['first', 'strong', 'near'];
const AIM_NAMES = { first: '先頭', strong: '一番強い', near: '一番近い' };
// 第134回 (I40・3周目): 板の 狙い方の行に mode の 説明と 印の 色を 足す。
// AIM_DESCS は「T を 押すと 何が 変わるか」を 初手で 読めるようにし、
// AIM_UI_COLORS は ねらいの印の 色と 同じ 色で HUD と 世界を つなぐ (表示は全部滑らか・
//点滅の決まりは 触っていない)。遊びの計算は 不変。
const AIM_DESCS = {
  first: '灯台にもっと近い敵を ねらう',
  strong: '今の体力が 一番多い敵を ねらう',
  near: '塔にもっと近い敵を ねらう',
};
const AIM_UI_COLORS = { first: '#F6C9A0', strong: '#FFCE7A', near: '#9DBBE8' };

// 狙いを 1 匹選ぶ (updateTowers から呼ぶ)。範囲は st.range、爆ぜる塔 (groundOnly) は
// どの狙い方でも空の敵を 撃てない。aimMode が 無い塔は first として扱う。
function pickTarget(tw, st) {
  let best = null;
  let bestScore = -Infinity;
  for (const e of enemies) {
    if (!e.alive) continue;
    if (st.groundOnly && e.flying) continue;
    enemyWorldPos(e, _v);
    const distSq = _v.distanceToSquared(tw.grp.position);
    if (distSq > st.range * st.range) continue;
    let score;
    if (tw.aimMode === 'strong') score = e.hp * 1e6 + e.d; // 体力が主・同数は先頭
    else if (tw.aimMode === 'near') score = 1e9 - distSq; // 塔に近い順・同距離は先頭
    else score = e.d; // 先頭 (灯台に近い順)
    if (!best || score > bestScore) { best = e; bestScore = score; }
  }
  return best;
}

// 選んだ置き場の塔の狙い方を 1 つ回す (T キー・第42回)。塔が無い時は 何もしない。
function toggleAimMode() {
  if (!isPlayPhase() || S.selectedSlot < 0) return;
  const sel = slots[S.selectedSlot];
  if (!sel || !sel.tower) return;
  const cur = AIM_MODES.indexOf(sel.tower.aimMode || 'first');
  sel.tower.aimMode = AIM_MODES[(cur + 1) % AIM_MODES.length];
  // 第134回: 選びの輪を一度 はねさせる (第61回の pop を 使い回し) —
  // 「塔が 切りかえを 受け取った」が toast だけで なく 動きでも 読める。
  selPopT = elapsed;
  showToast(`狙い方: ${AIM_NAMES[sel.tower.aimMode]} (T で 切りかえ)`);
}

function updateTowers(dt) {
  for (const tw of towers) {
    tw.cooldown -= dt;
    // 強くした時の「育つ」動作 (第60回): 頭が slightly 膨らんで もどる (0.55 秒・sin の 片波)。
    // 撃つ時の 反動 (recoil) とは 別の 動きで、「一段 強くなった」が 塔の からだで 読める。
    if (tw.growT > 0) {
      tw.growT = Math.max(0, tw.growT - dt);
      const gk = 1 - tw.growT / 0.55; // 0 → 1
      tw.head.scale.setScalar(1 + 0.13 * Math.sin(Math.PI * gk));
    }
    // 閃光で止まっている間 (stunT) は撃てない。光は 0.3 秒の包絡で暗くなる (点滅の決まり)
    if (tw.stunT > 0) tw.stunT = Math.max(0, tw.stunT - dt);
    const senv = tw.stunT > 0
      ? Math.min(1, (BOSS_STUN_DUR - tw.stunT) / 0.3, tw.stunT / 0.3)
      : 0;
    const st = tw.stats; // 段ごとの値 (範囲・傷・撃つ間隔は level で上がる)
    // 範囲内で狙い方に従って 1 匹を選ぶ (第42回: 先頭/一番強い/一番近い。既定は先頭)
    const best = tw.stunT > 0 ? null : pickTarget(tw, st);
    tw.curTarget = best; // ねらいの印 (第89回) が 今狙っている敵を 追う (見せるだけ・計算は 不変)
    if (best) {
      enemyWorldPos(best, _v);
      const ang = Math.atan2(_v.x - tw.grp.position.x, _v.z - tw.grp.position.z);
      let da = ang - tw.head.rotation.y;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      tw.head.rotation.y += da * Math.min(1, dt * 10);
      // 第66回: 狙う向きへ回る部品 — 上下 (pitch) も なめらかに 追う。
      // 管 (種1) / レンズ (種3) / 真鍮の矢 (種4) が 敵の 高さへ 傾く。
      const dxz = Math.hypot(_v.x - tw.grp.position.x, _v.z - tw.grp.position.z);
      let pt = Math.atan2(_v.y - (tw.grp.position.y + 1.05), Math.max(0.5, dxz));
      pt = Math.max(-0.5, Math.min(0.7, pt));
      tw.aimPitch = (tw.aimPitch || 0) + (pt - (tw.aimPitch || 0)) * Math.min(1, dt * 6);
      if (tw.cooldown <= 0 && Math.abs(da) < 0.5) {
        tw.cooldown = st.rate;
        tw.recoil = 1;
        if (st.chain) fireChainLightning(tw, best);
        else fireBullet(tw, best);
      }
    }
    // 反動と口の光 (爆ぜる塔は鐘が後ろへ揺れる・木槌は逆向きに鐘を叩く)
    tw.recoil = Math.max(0, tw.recoil - dt * 6);
    const ap = tw.aimPitch || 0;
    if (tw.bellPivot) {
      tw.bellPivot.rotation.x = tw.recoil * 0.5;
      if (tw.clapper) tw.clapper.rotation.x = -tw.recoil * 0.45; // 鐘の舌は鐘と逆向きに揺れる
    } else if (tw.barrelGrp) {
      // ツバメ塔: 管が 軸に沿って反る + 狙う向きへ傾く (頭自身は 動かない)
      tw.barrelGrp.position.z = -tw.recoil * 0.16;
      tw.barrelGrp.rotation.x = -ap * 0.7;
    } else {
      tw.head.position.z = -tw.recoil * 0.12;
      tw.head.rotation.x = -tw.recoil * 0.09; // 撃つ時に口が上へ反る
    }
    if (tw.lens) {
      // 霜の塔: レンズが 狙う向きへ傾く + 撃つ時に少し後へ反る
      tw.lens.rotation.x = -ap * 0.7;
      tw.lens.position.z = 0.36 - tw.recoil * 0.06;
    }
    if (tw.arrowPivot) {
      // 雷の塔: 真鍮の矢が 狙う向きへ傾く + 撃つ時に少し後へ反る
      tw.arrowPivot.rotation.x = -ap * 0.8;
      tw.arrowPivot.position.z = -tw.recoil * 0.08;
    }
    if (tw.mallet) tw.mallet.rotation.x = -tw.recoil * 0.7;
    // 第113回: 燕の尾が 撃つ時に 開く (羽根が 外へ 開いて 「燕が 飛ぶ」一瞬)
    if (tw.fins) {
      for (const f of tw.fins) f.mesh.rotation.y = f.ry + f.side * tw.recoil * 0.5;
    }
    // 第113回: 天蓋の 垂れ飾りが 風に 揺れ、撃つ時に 広げる
    if (tw.streamers) {
      tw.streamers.rotation.y = Math.sin(elapsed * 3.4 + tw.slot * 1.1) * 0.1 + tw.recoil * 0.35;
    }
    // 第113回: 霜の レンズの 水晶が 常に ゆっくり 回り、撃つ時は 速く 回って 光を 集める
    if (tw.lensGem) tw.lensGem.rotation.y += dt * (0.6 + tw.recoil * 6);
    // 帆布の旂: 風にはためく (撃つ時ははためきが広がる)
    if (tw.flag) {
      tw.flag.rotation.y = Math.sin(elapsed * 3.1 + tw.slot * 1.3) * 0.28 + tw.recoil * 0.4;
    }
    // 回る部品 (ツバメ塔の歯車)。第113回: 撃つ時に 歯車が 速く 回って 「機械が 噛み込んだ」
    if (tw.spinParts) {
      for (const sp of tw.spinParts) sp.obj.rotation.y += dt * sp.speed * (1 + tw.recoil * 2.5);
    }
    if (tw.ringGrp) {
      // 跳ねる輪: 浮かんでゆっくり回り、撃つ時に少し高く広がって光る
      tw.ringGrp.rotation.y += dt * 1.8;
      tw.ringGrp.position.y = 0.98 + Math.sin(elapsed * 2.6 + tw.slot * 1.7) * 0.06 + tw.recoil * 0.08;
      tw.ringGrp.scale.setScalar(1 + tw.recoil * 0.25);
    }
    // 光る輪 (強くした時に増える): やさしく上下に揺れて、傾きと透明度がゆっくり動く
    for (let gi = 0; gi < tw.glowRings.length; gi++) {
      const gr = tw.glowRings[gi];
      gr.mesh.position.y = gr.baseY + Math.sin(elapsed * 1.8 + gi * 2.1 + tw.slot) * 0.07;
      gr.mesh.rotation.x = gr.tilt + Math.sin(elapsed * 1.3 + gi * 1.4) * 0.12;
      gr.mesh.material.opacity = gr.baseOpacity * (0.75 + 0.25 * Math.sin(elapsed * 2.4 + gi * 1.7 + tw.slot)) * (1 - 0.7 * senv);
      // 第60回: 強くした時に 増えた 輪は 0.45 秒かけて 0.2 → 1 へ 広がる (easeOutBack・少しはねる)。
      // 「輪が 一つ 増えた」が 即表示で なく 育つ 動きとして 読める。
      if (gr.birth !== undefined) {
        const age = elapsed - gr.birth;
        if (age >= 0.45) {
          gr.birth = undefined;
          gr.mesh.scale.setScalar(1);
        } else {
          const bk = Math.max(0, age) / 0.45;
          const c1 = 1.70158, c3 = c1 + 1;
          const ease = 1 + c3 * Math.pow(bk - 1, 3) + c1 * Math.pow(bk - 1, 2); // 0 → 1 (はねる)
          gr.mesh.scale.setScalar(0.2 + 0.8 * ease);
        }
      }
    }
    // 頭の先の光: 閃光で止まっている間は暗くなる (0.3 秒の包絡を senv で通す)
    tw.tipMat.emissiveIntensity = ((tw.tipBase || 3.0) + tw.recoil * 3.5) * (1 - 0.8 * senv);
    // 第113回: 頭の先の はく も 撃つ時に 脈動する (遊ぶ距離で 「撃った」が 光で 読める)
    if (tw.tipHalo) tw.tipHalo.scale.setScalar((tw.tipHaloScale || 1) * (1 + tw.recoil * 0.3));
  }
}

// ---------- 波の表 (データ) ----------
// 各ステージの波は waves 配列の 1 項目。湧きの構成は確率ではなくこの表から引く (第22回)。
//   count: その波に湧く敵の総数
//   mix:   湧きの組み [['walker', 重み], ...] (重み付きで抽選)
//   golem: 波の途中で 1 回だけ出てくる大きなゴーレムの数 (無い波は湧かない)
//   gap:   湧く間隔 (秒)。第69回: リズムも表の一部 — 無い波は古い式 (0.65 − 波×0.04・下限 0.3 秒)
// 種: walker (歩き手) / heavy (大きい歩き手) / bird (ゼンマイの鳥) / slime (雲のスライム) / golem (石のゴーレム)
// ステージ 1: 前半 (波 1〜4) は歩き手 (+ 波 3 から大きい歩き手)、後半 (波 5〜7) に鳥とスライム、
// 最後の波 (波 8) に大きなゴーレム 1 体 (RULES の決まり)。
// 第69回: ステージ 1 の gap は「前半は 余白・後半は しめり」の弧 — 波 1 の 0.70 秒から
// 波 8 の 0.34 秒へ 単調に 詰める (密度は 上がることだけ)。古い式より 序盤は ~0.1 秒
// ゆっくり・終盤は ほぼ同じなので 苦しさの 弧は 崩れない (balance_sim で 確かめた)。
// ステージ 2: 同じ島々 (道の分岐と空の道は今後の回) ・ 10 波・ステージ 1 より密で硬い組み。
const STAGES = [
  {
    name: 'ステージ 1',
    time: '夜明け',
    // 第116回 (I21・3周目): 各波に 短い名前 (beat) を 足した — 8 波の 弧が
    // 「数の 表」でなく 「物語」として 読める (banner と 予告と stageClear の 予告から 使う)。
    // 前半は 歩き手の 弧 (先駆 → 行進 → 重列 → 鉄波)、後半に 鳥と スライム
    // (鳥の群れ → 雲の潮 → 空と雲)、最後の 波に 大きなゴーレム (大石)。
    waves: [
      { count: 10, beat: '先駆', mix: [['walker', 1]], gap: 0.70 },
      { count: 14, beat: '行進', mix: [['walker', 1]], gap: 0.64 },
      { count: 18, beat: '重列', mix: [['walker', 0.86], ['heavy', 0.14]], gap: 0.58 },
      { count: 22, beat: '鉄波', mix: [['walker', 0.86], ['heavy', 0.14]], gap: 0.53 },
      { count: 26, beat: '鳥の群れ', mix: [['walker', 0.55], ['bird', 0.25], ['slime', 0.2]], gap: 0.48 },
      { count: 30, beat: '雲の潮', mix: [['walker', 0.5], ['bird', 0.25], ['slime', 0.25]], gap: 0.44 },
      { count: 34, beat: '空と雲', mix: [['walker', 0.45], ['bird', 0.3], ['slime', 0.25]], gap: 0.39 },
      { count: 38, beat: '大石', mix: [['walker', 0.5], ['bird', 0.25], ['slime', 0.25]], gap: 0.34, golem: 1 },
    ],
  },
  {
    name: 'ステージ 2',
    time: '昼の終わり',
    blurb: '道が 2本に分かれる — 北は 長い 回り道・南は 短い 近道。空の道も 1本。', // 回 118: intro の 説明文
    waves: [
      // 回 118: ゴーレムと スライムを 増やした (ゴーレム 6→10・スライムの 割合も 上げ気味)。
      // gap は 表に 書く (前の C だけ フォールバック だった — ステージ 1/3 と 同じ做法)。
      { count: 14, beat: '前触れ', mix: [['walker', 0.7], ['bird', 0.3]], gap: 0.68 },
      { count: 18, beat: '混成', mix: [['walker', 0.5], ['bird', 0.2], ['slime', 0.3]], gap: 0.62 },
      { count: 20, beat: '雲の波', mix: [['walker', 0.4], ['slime', 0.4], ['bird', 0.2]], gap: 0.56 },
      { count: 24, beat: '石の先触れ', mix: [['walker', 0.35], ['heavy', 0.15], ['slime', 0.4], ['bird', 0.1]], gap: 0.51, golem: 2 },
      { count: 28, beat: '群れ', mix: [['walker', 0.3], ['bird', 0.2], ['slime', 0.5]], gap: 0.46 },
      { count: 32, beat: '厚い列', mix: [['walker', 0.28], ['heavy', 0.15], ['bird', 0.18], ['slime', 0.39]], gap: 0.42, golem: 2 },
      { count: 36, beat: '雲の潮', mix: [['walker', 0.28], ['bird', 0.22], ['slime', 0.5]], gap: 0.38 },
      { count: 40, beat: '鉄の波', mix: [['walker', 0.28], ['heavy', 0.15], ['bird', 0.18], ['slime', 0.39]], gap: 0.35, golem: 2 },
      { count: 44, beat: '雲的大波', mix: [['walker', 0.22], ['bird', 0.23], ['slime', 0.55]], gap: 0.32 },
      { count: 48, beat: '石の壁', mix: [['walker', 0.28], ['heavy', 0.1], ['bird', 0.18], ['slime', 0.44]], gap: 0.30, golem: 4 },
    ],
  },
  {
    name: 'ステージ 3',
    time: '夕焼けから宵',
    blurb: '北へ 登って 振り返る 長い道と 鳥の空の道 2本 — 10 波のあと、雲と石の塊が 現れる。', // 回 119: intro の 説明文 (hairpin の道)
    // 回 72: 最後のステージ の gap の弧 — 長い道 (当時の 橋 6 か所・置き場 13) に 合わせて
    // 「長い 深呼吸」: 波 1 は 0.74 (序盤に 余白・塔を 長い道の 届く所に 並べる時間)
    // から 単調に 詰め、波 10 は 0.30 (古い式の 下限どおり・終盤の 密度は 据え置き)。
    waves: [
      { count: 18, beat: '遠征', mix: [['walker', 0.55], ['bird', 0.25], ['slime', 0.2]], gap: 0.74 },
      { count: 22, beat: '空の偵察', mix: [['walker', 0.5], ['bird', 0.3], ['slime', 0.2]], gap: 0.68 },
      { count: 26, beat: '厚い列', mix: [['walker', 0.45], ['heavy', 0.15], ['bird', 0.25], ['slime', 0.15]], gap: 0.62 },
      { count: 30, beat: '鉄の波', mix: [['walker', 0.4], ['heavy', 0.15], ['bird', 0.25], ['slime', 0.2]], gap: 0.57 },
      { count: 34, beat: '鳥の群れ', mix: [['walker', 0.35], ['heavy', 0.15], ['bird', 0.3], ['slime', 0.2]], gap: 0.52 },
      { count: 38, beat: '雲の潮', mix: [['walker', 0.35], ['heavy', 0.2], ['bird', 0.25], ['slime', 0.2]], gap: 0.47 },
      { count: 42, beat: '大群', mix: [['walker', 0.3], ['heavy', 0.2], ['bird', 0.3], ['slime', 0.2]], gap: 0.43 },
      { count: 46, beat: '石の前哨', mix: [['walker', 0.3], ['heavy', 0.2], ['bird', 0.25], ['slime', 0.25]], gap: 0.39, golem: 2 },
      { count: 50, beat: '総攻撃', mix: [['walker', 0.3], ['heavy', 0.15], ['bird', 0.3], ['slime', 0.25]], gap: 0.34 },
      { count: 56, beat: '最後の大波', mix: [['walker', 0.3], ['heavy', 0.2], ['bird', 0.25], ['slime', 0.25]], gap: 0.30, golem: 3 },
    ],
    boss: { hp: 3200 }, // 10 波のあと: ボスの波 (雲と石の塊)
  },
];
// HUD の次の波の予告 (第35回): 種ごとの短い名前・空を飛ぶか・小さな印 (SVG)。
// 印は敵のシルエットと色 (真鍮の歩き手 / 深い真鍮の大きい歩き手 / 明るい桃橙の鳥 /
// うすい桃白の雲の粒 / 岩茶の積石) を 5 色の組みのまま小さく写したもの。
const KIND_SHORT = { walker: '歩き手', heavy: '大きい歩き手', bird: '鳥', slime: 'スライム', golem: 'ゴーレム' };
const KIND_AIR = { bird: true }; // 空を飛ぶ種 (予告ではっきり知らせる)
// 第82回 (I33 2周目): 予告の 内訳バー の 色 — 印 (KIND_ICONS) の 塗りと同じ 5色の組み。
// ばの 色と 印の 色が 一致するので、バーと chip を 同一の言語として 読める。
const KIND_BAR = { walker: '#C8A97E', heavy: '#A98B62', bird: '#E8C79A', slime: '#F3E3D3', golem: '#8D7A66' };
// 第127回 (I33・3周目): まだ 見ていない 敵の 一行の 案内 (KIND_NEW_HINT に 無い種は
// 行を 出さない — 鳥は 空の警告 (wp-fly) が、ゴーレムは 石の知らせ (wp-golem) が
// すでに 同じ 約束を 持っている)。S.kindsSeen (湧いた 時に 入る 種) から 作る —
// 表と 生の状態の 両方から 読める「この波に 新しさ」表示。
const KIND_NEW_HINT = {
  heavy: '遅い・硬い — 雷の塔の 一撃が 効く',
  slime: '倒すと 小さいのが 2 つに 割れる',
};
const KIND_ICONS = {
  walker: `<svg class="wp-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><line x1="3.4" y1="10.5" x2="7.2" y2="10.5" stroke="#8A7358" stroke-width="1.5"/><circle cx="3" cy="10.5" r="1.7" fill="none" stroke="#8A7358" stroke-width="1.3"/><rect x="8.2" y="16.5" width="2.5" height="4.6" fill="#6B5D52"/><rect x="13.3" y="16.5" width="2.5" height="4.6" fill="#6B5D52"/><polygon points="7.4,10.5 9.4,6.8 14.6,6.8 16.6,10.5 14.6,14.2 9.4,14.2" fill="#C8A97E"/><circle cx="12" cy="5.6" r="1.5" fill="#C8A97E"/><circle cx="10.6" cy="10.5" r="0.7" fill="#77685A"/><circle cx="13.4" cy="10.5" r="0.7" fill="#77685A"/></svg>`,
  heavy: `<svg class="wp-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><line x1="3.2" y1="10.5" x2="7" y2="10.5" stroke="#7A6349" stroke-width="1.8"/><circle cx="2.8" cy="10.5" r="1.9" fill="none" stroke="#7A6349" stroke-width="1.5"/><rect x="7.6" y="16" width="3.2" height="5.2" fill="#5C5048"/><rect x="13.2" y="16" width="3.2" height="5.2" fill="#5C5048"/><polygon points="6.8,10.5 9,6.4 15,6.4 17.2,10.5 15,14.6 9,14.6" fill="#A98B62"/><rect x="9" y="9.6" width="6" height="1.8" fill="#7A6349"/><circle cx="12" cy="5.2" r="1.6" fill="#A98B62"/></svg>`,
  bird: `<svg class="wp-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><polygon points="11,10.8 2.5,6.2 9.8,13.2" fill="#C8A97E"/><polygon points="13,10.8 21.5,6.2 14.2,13.2" fill="#C8A97E"/><polygon points="8.6,10.6 10.4,8 14.6,8 16.4,10.6 14.6,13.2 10.4,13.2" fill="#E8C79A"/><polygon points="7.2,11.4 4,12.6 7.4,13.6" fill="#D8C6A8"/><circle cx="12.5" cy="6.9" r="1.1" fill="#E8C79A"/><circle cx="12.5" cy="10.6" r="0.6" fill="#77685A"/></svg>`,
  slime: `<svg class="wp-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="7.8" cy="13.8" r="4.2" fill="#E0CFBE"/><circle cx="16" cy="14" r="4" fill="#E0CFBE"/><circle cx="12" cy="11" r="5.4" fill="#F3E3D3"/><circle cx="12" cy="16.2" r="4.6" fill="#F3E3D3"/><circle cx="15.6" cy="6.4" r="1.3" fill="#F3E3D3"/><circle cx="8.4" cy="7.4" r="1" fill="#E0CFBE"/></svg>`,
  golem: `<svg class="wp-icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><polygon points="5.5,21.5 7.5,15.5 16.5,15.5 18.5,21.5" fill="#8D7A66"/><polygon points="7.8,15.5 9.2,10 15.2,10 16.4,15.5" fill="#9C8A74"/><polygon points="9.8,10 10.6,5.8 14.2,5.8 14.8,10" fill="#A79680"/><line x1="11.5" y1="11" x2="13.5" y2="14.5" stroke="#4A4038" stroke-width="0.9"/><line x1="9" y1="17" x2="10.5" y2="20.5" stroke="#4A4038" stroke-width="0.9"/></svg>`,
};
// 第99回 (I05 3周目): 波の 思い取り分 — chip と 同じ 数 × 敵ごとの 取り分。
// 湧きは重み付き抽選なので 数は「およそ」(≈) で chip と 同じ 丸め。スライムは
// 倒すと 分裂する 小さいスライム 2 つの 取り分まで 含めて 見積もる。表 (STAGES)
// と BALANCE.reward が 唯一の答え (計算は 触っていない・表示の 数字だけ)。
function waveIncomeEstimate(wd, nw) {
  let total = 0;
  for (const [, w] of wd.mix) total += w;
  let sum = 0;
  for (const [k, w] of wd.mix) {
    const n = Math.max(1, Math.round(wd.count * w / total));
    let r;
    if (k === 'heavy') r = BALANCE.reward.walker(nw) * BALANCE.reward.heavyMul;
    else if (k === 'bird') r = BALANCE.reward.bird(nw);
    else if (k === 'slime') r = BALANCE.reward.slime(nw) + 2 * BALANCE.reward.slimeSmall(nw);
    else r = BALANCE.reward.walker(nw);
    sum += n * r;
  }
  if (wd.golem) sum += wd.golem * BALANCE.reward.golem(nw);
  return sum;
}
// 次の波の予告の HTML (第35回): 種ごとの印と およその数。
// 湧きは重み付き抽選なので 数は「およそ」(≈)。表に golem のある波は 正確な数 (×)。
// 空を飛ぶ種 (鳥) が混ざる時は、はっきりした警告の行を出す (空の敵が来る時ははっきり知らせる)。
function wavePreviewHTML(nw, wd) {
  let total = 0;
  for (const [, w] of wd.mix) total += w;
  const chips = [];
  const segs = []; // 第82回: 内訳バー の 区画 (chip と 同じ数・同じ色・同じ並び)
  let air = false;
  let birdN = 0; // 第127回: 空の警告の 行に 鳥の およその数 を 出す
  let sum = 0;
  // 第127回 (I33・3周目): 「まだ 見ていない 敵」の 印と 一行 — S.kindsSeen に
  // 無い種は chip に 「初」の 印が 付き、KIND_NEW_HINT の ある種は 案内の 行が 足わる。
  // 「どの敵が 来るか」に 「どこに 新しさか」が 乗る (表示だけ・遊びの計算は 不変)。
  const firstBadge = (k) => (S.kindsSeen.has(k) ? '' : '<span class="wp-first">初</span>');
  const newLines = [];
  for (const [k, w] of wd.mix) {
    if (KIND_AIR[k]) air = true;
    const n = Math.max(1, Math.round(wd.count * w / total));
    sum += n;
    if (k === 'bird') birdN = n;
    chips.push(`<span class="wp-chip${KIND_AIR[k] ? ' air' : ''}">${KIND_ICONS[k]}${KIND_SHORT[k]} <b>≈${n}</b>${firstBadge(k)}</span>`);
    segs.push([k, n]);
    if (!S.kindsSeen.has(k) && KIND_NEW_HINT[k]) {
      newLines.push(`<div class="wp-new">まだ 見ていない 敵 — ${KIND_SHORT[k]}<span class="wp-new-sub">${KIND_NEW_HINT[k]}</span></div>`);
    }
  }
  if (wd.golem) {
    sum += wd.golem;
    chips.push(`<span class="wp-chip">${KIND_ICONS.golem}石のゴーレム <b>×${wd.golem}</b>${firstBadge('golem')}</span>`);
    segs.push(['golem', wd.golem]);
  }
  // 第82回 (I33 2周目): 内訳バー — chip の数を 幅にした 積み上げバー。
  // 「この波は どちら向きの 波か」が 数を読む前に 一目で 読める (表から直接作る)。
  const bar = segs.map(([k, n]) =>
    `<i style="width:${(100 * n / sum).toFixed(2)}%;background:${KIND_BAR[k]}" title="${KIND_SHORT[k]} ${n}"></i>`).join('');
  // 第127回: 空の警告に 鳥の およその数を 乗せる — 「何が 来るのか」が 警告の 行でも 読める。
  const fly = air
    ? `<div class="wp-fly">空を飛ぶ 敵が 来る<span class="wp-fly-sub">鳥 ≈${birdN} — 爆ぜる塔は 空を 撃てない</span></div>`
    : '';
  // 第82回: ゴーレムの はっきりした 知らせ (空の警告と同じ 約束)。命を 3 減らす 事を 覚えておく。
  const gm = wd.golem
    ? `<div class="wp-golem">大きなゴーレムが いる ×${wd.golem}<span class="wp-golem-sub">灯台に 着くと 命を 3 減らす — 遅い・硬い</span></div>`
    : '';
  // 早く呼ぶボーナス (第51回): 今の準備の時間から 实时で 戻るお金を 出す。
  // 第82回: 数字だけ (#wp-bonusnum) を updateWaveBonus が 別々に 更新する —
  // ここには プレースホルダだけ を 置く (ボーナスで HTMLが 組み立て直されると
  // 空の警告の 脈動が 毎秒 中断されて いた)。HTMLの キャッシュが 波ごとに 1回 になる。
  // 第99回 (I05 3周目): 思い取り分の 一行 — 「この波を 倒し切ると いくら戻るのか」が
  // 早く呼ぶボーナス (wp-bonus) と 並んで 一目で 読める (準備の 時間の間にお金の 計画が 立つ)。
  // 波の 取り分は 波の 終わりに 加わる 事を sub に 書く (数字は 表と BALANCE から直接)。
  const income = waveIncomeEstimate(wd, nw);
  // 第116回 (I21・3周目): 見出しに 波の 名前 (beat) を 足す — 「次の波 5 — 鳥の群れ ・ 26 体」。
  const headBeat = wd.beat ? `${wd.beat} ・ ` : '';
  // 第127回 (I33・3周目): 前の波と の 比べ — 「次の波は 大きくなるのか」が 見出しで 読める。
  // 数は 表 (STAGES) の count そのもの (ゴーレムも 表の 数に 入っている)。前の波が
  // 無い 波 (波 1) では 出さない。同じ 数でも 「same」と 書いて 比べたことを 示す。
  const prevWd = nw > 1 ? stageDef().waves[nw - 2] : null;
  let deltaHTML = '';
  if (prevWd) {
    const d = wd.count - prevWd.count;
    if (d > 0) deltaHTML = `<span class="wp-delta up">▲ +${d}</span>`;
    else if (d < 0) deltaHTML = `<span class="wp-delta down">▼ ${d}</span>`;
    else deltaHTML = '<span class="wp-delta same">same</span>';
  }
  return `<div class="wp-head">次の波 ${nw} — ${headBeat}${wd.count} 体${deltaHTML}<span class="wp-hint">［N / Space］で 早く呼ぶ</span></div>`
    + `<div class="wp-chips">${chips.join('')}</div>`
    + `<div class="wp-bar" aria-hidden="true">${bar}</div>`
    + newLines.join('')
    + `<div class="wp-bonus">早く呼ぶと <b id="wp-bonusnum">+0</b> 金<span class="wp-bonus-sub">残りの 準備の 時間が 長いほど 多い</span></div>`
    + `<div class="wp-income">倒し切ると ≈<b>+${income}</b> 金<span class="wp-income-sub">波の 取り分 +${BALANCE.waveBonus(nw)} 金は 波の 終わりに 加わる</span></div>${fly}${gm}`;
}
// 第82回: ボーナスの数字だけを 实时に 更新する (パネルの HTMLは 変えない = 脈動が 途切れない)。
function updateWaveBonus() {
  const el = document.getElementById('wp-bonusnum');
  if (!el) return;
  const s = '+' + BALANCE.earlyCall(S.buildTimer);
  if (el.textContent !== s) el.textContent = s;
}
function stageDef() { return STAGES[Math.min(S.stage, STAGES.length) - 1]; }
function applyStage() { S.wavesInStage = stageDef().waves.length; }
// 表の 1 波の組みから種を 1 つ引く (重み付き抽選)
function pickWaveKind(mix) {
  let total = 0;
  for (const [, w] of mix) total += w;
  let r = Math.random() * total;
  for (const [k, w] of mix) { r -= w; if (r <= 0) return k; }
  return mix[mix.length - 1][0];
}
// 種を spawnEnemy の引数に変えて出す (満杯なら false)
function spawnWaveKind(kind) {
  switch (kind) {
    case 'heavy': return spawnEnemy(0, true, false, false, false, false);
    case 'bird': return spawnEnemy(0, false, true, false, false, false);
    case 'slime': return spawnEnemy(0, false, false, true, false, false);
    case 'golem': return spawnEnemy(0, false, false, false, false, true);
    default: return spawnEnemy(0, false, false, false, false, false);
  }
}

// ---------- ゲーム状態 ----------
const S = {
  phase: 'title',
  prevPhase: null,
  stage: 1,
  wave: 0,
  wavesInStage: 8,
  lives: 20,
  livesMax: 20,
  money: 150,
  kills: 0,
  leaked: 0,
  killsByKind: {}, // 第131回 (I37・3周目): 種ごとの 倒した数 (結果の 内訳バー用)
  speed: 1,
  timeSec: 0,
  buildTimer: 0,
  introTimer: 0,
  spawnLeft: 0,
  spawnTimer: 0,
  waveTotal: 0,
  golemLeft: 0, // 表に golem のある波: 波の途中でまだ出していない大きなゴーレムの数
  bossPending: false, // ステージ 3: 10 波終えでボスの波を呼ぶ準備ができた
  invincible: false,
  selectedSlot: -1,
  pendingType: 0, // 塔の板でマウスで選んだ塔の種 (0 = 何も選ばれていない・第21回)
  kindsSeen: new Set(),
};
let lighthouseHit = 0; // 灯台が攻められた後の揺れ残り時間 (秒)

function resetGame() {
  for (const tw of towers) scene.remove(tw.grp);
  towers.length = 0;
  for (const s of slots) s.tower = null;
  for (const e of enemies) e.alive = false;
  enemies.length = 0;
  clearBullets();
  particles.length = 0;
  particleCursor = 0;
  particleGeo.setDrawRange(0, 0);
  for (const it of muzzlePool) { it.sprite.visible = false; it.life = 0; }
  for (const it of blastRings) { it.mesh.visible = false; it.life = 0; }
  for (const it of blastScorches) { it.mesh.visible = false; it.life = 0; }
  for (const it of blastFlashes) { it.mesh.visible = false; it.life = 0; }
  for (const it of frostRings) { it.mesh.visible = false; it.life = 0; }
  frostMarkIM.count = 0; frostMarkIM.visible = false; // 霜の印も片付ける (第58回)
  frostShardIM.count = 0; frostShardIM.visible = false; // からだの 結晶も片付ける (第104回)
  for (const it of upgradePillars) { it.mesh.visible = false; it.life = 0; }
  // 散る部品とお金の光の印をリセット (第28回)
  debris.length = 0;
  for (const im of debrisIMs) { im.count = 0; im.visible = false; }
  for (const it of moneyMarks) { it.sp.visible = false; it.life = 0; it.sp.material.opacity = 0; }
  bolts.length = 0;
  boltGeo.setDrawRange(0, 0);
  fxQueue.length = 0; // 段階的な 光の 効果も 片付ける (第59回)
  for (const it of arcNodes) { it.sprite.visible = false; it.life = 0; }
  pendingSlimeSplits.length = 0;
  S.stage = 1; S.wave = 0; S.lives = S.livesMax; S.money = BALANCE.startMoney;
  S.kills = 0; S.leaked = 0; S.speed = 1; S.timeSec = 0;
  S.killsByKind = {}; // 第131回: 内訳も さいしょから
  S.spawnLeft = 0; S.waveTotal = 0; S.selectedSlot = -1; S.pendingType = 0;
  S.golemLeft = 0;
  S.bossPending = false;
  S.stage = 1; applyStage();
  S.invincible = false; S.prevPhase = null;
  S.kindsSeen.clear();
  lighthouseHit = 0;
  hideVictoryFx(); // 勝ちの光も片付ける (第38回)
  camReturn = null; // タイトルへの戻りの blend もリセット (第38回)
  // 大きな場面の効果も片付ける (回 44)
  bossCam = null;
  victoryCam = null;
  gateSurgeAt = -10;
  gateSurge2At = -10;
  gatePrepBurstAt = -10;
  gatePrepRing.visible = false;
  gatePrepRing.material.opacity = 0;
  gateSwarm = 0;
  bossFlashAt = -10;
  bossFlashLight.visible = false;
  bossFlashLight.intensity = 0;
  shockEchoes.length = 0; // 発火待ちの 残響も 片付ける (第91回)
  for (const r of bossShockRings) { r.visible = false; r.material.opacity = 0; }
  for (const p of scenePillars) { p.visible = false; p.material.opacity = 0; } // 場面の光の柱も (第136回)
  // ボスと地図を初期の状態に戻す (回 26)
  boss = null;
  bossGrp.visible = false;
  $('bossbar').classList.add('hidden');
  applyMap(0); // ステージ 1/2 の地図・空・置き場に戻す
  clearTimeout(toastTimeout);
  $('toast').classList.remove('show');
  clearTimeout(bannerTimer);
  $('banner').classList.remove('show');
  // 第126回: ボスの 变奏と 進みの 印も 片付ける (次の 表示の 形で 残らない)
  $('banner').classList.remove('boss');
  const pipsEl = $('banner-pips');
  pipsEl.innerHTML = '';
  pipsEl.classList.add('hidden');
  // stageClear の 次ステージの 予告も 片付ける (第116回)
  const clearNextEl = document.getElementById('clear-next');
  if (clearNextEl) clearNextEl.classList.add('hidden');
  // 「-N」の浮動表示も 片付ける (第53回)
  $('lives-float').classList.remove('show');
  $('lives-float').textContent = '';
  // 命の 低い ビネットも 片付ける (第99回)
  $('danger-vignette').classList.remove('on');
}

function startGame() {
  setHowto(false); // あそびかた panel は 閉じてから始める (第43回)
  if (S.phase === 'title') {
    // タイトルのカメラ位置と 見方を 保存して blend する (第37回)
    camExit = { pos: camera.position.clone(), target: titleCamPose(titleOrbitT).target.clone(), t: 0 };
  } else if (S.phase === 'stageClear') {
    // 最後のステージの終わりからの やり直し (回 47): 今の位置から 全体が見える位置へ 滑らかにもどす
    // 第139回: arc (nextStage と 同じ 言葉)
    camExit = { pos: camera.position.clone(), target: cam.target.clone(), t: 0, dur: 1.4, arc: true };
  }
  resetGame();
  applyCamHome(); // カメラは マップ A の 全体が見える位置に 戻す (回 47)
  S.phase = 'intro';
  S.introTimer = Infinity; // Enter かクリックで始める (第34回: 自動では進まない)
  showOverlay('ov-intro');
  fillIntro(); // 第81回: 名前・波の数・敵の名簿を ひとつの 経路から (startGame と nextStage で 共有)
}

// ステージの始めの表示 (intro) を 埋める (第81回: startGame と nextStage で 共有)。
// 第81回: 波の表から このステージに 来る敵の およその 合計を 名簿として 出す
// (予告パネルの 印と同じ SVG と 種ごとの 短い名前を 使い回す)。塔を 置く 前の 段取りが 目から 読める。
function fillIntro() {
  document.getElementById('intro-name').textContent = stageDef().name;
  document.getElementById('intro-time').textContent = stageDef().time || '';
  document.getElementById('intro-waves').textContent = `波 ${S.wavesInStage}` + (stageDef().boss ? ' + ボス' : '');
  // 第126回 (I32・3周目): 波の弧の 一行 — 各波の 名前 (beat) を 順に。
  // 波の表の「物語」が 始める前に 読める (banner と 予告の 名前の データと 同じ STAGES から)。
  const arc = document.getElementById('intro-arc');
  if (arc) {
    const beats = stageDef().waves.map((w) => w.beat).filter(Boolean);
    if (beats.length) {
      arc.innerHTML = '<span class="arc-lb">波の弧</span>' +
        beats.map((b) => `<span class="arc-b">${b}</span>`).join('<span class="arc-a">→</span>');
      arc.classList.remove('hidden');
    } else {
      arc.classList.add('hidden');
    }
  }
  const sub = document.getElementById('intro-sub');
  if (sub) sub.textContent = stageDef().blurb || '';
  setHTML('intro-roster', stageRosterHTML());
}

// このステージの 敵の 名簿 (第81回): 各波の mix から およその数を 合計する。
// 湧きは重み付き抽選なので 数は「およそ」(≈)。表に golem のある波は 正確な数 (×)。
// 印と 名前は 次の波の予告 (wavePreviewHTML) と 同じ物を使い回す (見た目を 揃える)。
function stageRosterHTML(def = stageDef()) {
  const totals = {};
  for (const wd of def.waves) {
    let total = 0;
    for (const [, w] of wd.mix) total += w;
    for (const [k, w] of wd.mix) {
      totals[k] = (totals[k] || 0) + Math.max(1, Math.round(wd.count * w / total));
    }
    if (wd.golem) totals.golem = (totals.golem || 0) + wd.golem; // golem は mixに 無く 正確な数
  }
  const order = ['walker', 'heavy', 'bird', 'slime', 'golem'];
  const chips = [];
  for (const k of order) {
    const n = totals[k];
    if (!n) continue;
    const exact = k === 'golem';
    chips.push(`<span class="wp-chip${KIND_AIR[k] ? ' air' : ''}">${KIND_ICONS[k]}${KIND_SHORT[k]} <b>${exact ? '×' : '≈'}${n}</b></span>`);
  }
  return chips.join('');
}

// ステージの終わり → Enter / クリックで次のステージへ (塔・お金・命はそのまま引き継ぐ)。
// 最後のステージの時は最初からやり直す。
function nextStage() {
  S.stage++;
  S.wave = 0;
  applyStage();
  S.spawnLeft = 0; S.waveTotal = 0; S.golemLeft = 0;
  S.bossPending = false;
  applyMap(S.stage); // ステージ 3 なら地図・空・置き場を差し替える (塔は撤去して半額返金)
  // ステージが替わったら (回 47): 今の位置から 新しい地図の 全体が見える位置へ 滑らかにもどす。
  // 動きのキーや ホイールは blend の 途中で すぐ 寄りを 取れる (camExit の 仕様のまま)。
  // 第139回: arc — 戻りあいだに カメラが 少し 浮いて 「全体を 見おろす」が 一筆で 読める。
  camExit = { pos: camera.position.clone(), target: cam.target.clone(), t: 0, dur: 1.4, arc: true };
  applyCamHome();
  S.phase = 'intro';
  S.introTimer = Infinity; // Enter かクリックで始める (第34回)
  showOverlay('ov-intro');
  fillIntro(); // 第81回: intro の 埋め方は startGame と 共有 (名簿も 新ステージの 表から)
}
function advanceFromClear() {
  if (S.stage < STAGES.length) nextStage();
  else startGame();
}

// ステージごとの地図の切りかえ (回 26・回 71)。stage 1 = 地図 A・stage 2 = 地図 C・3 以降 = 地図 B。
// 地図 C では: 島 7 個・分かれ道 2 本・鳥の空の道 1 本・置き場 14・空の色は ステージ 2 のまま。
// 地図 B では: 長い道・空の道 2 本・置き場 16・空の色が変わる。
// 塔は新しい地図に載せられないので撤去して半額返金する (売ると同じ取り分)。
function applyMap(stage) {
  const mapC = stage === 2;
  const mapB = stage >= 3;
  worldAGrp.visible = !mapC && !mapB;
  worldCGrp.visible = mapC;
  worldBGrp.visible = mapB;
  mapKind = mapC ? 'C' : mapB ? 'B' : 'A';
  ROUTE = mapC ? ROUTE_C1 : mapB ? ROUTE_B : ROUTE_A;
  pathTotal = ROUTE.total;
  aerialRoutes = mapB ? AERIAL_B : mapC ? AERIAL_C : null;
  groundRoutes = mapC ? [ROUTE_C1, ROUTE_C2] : null;
  // 塔の撤去と半額返金 (売り場と同じ取り分)
  for (const tw of towers) {
    scene.remove(tw.grp);
    S.money += sellRefund(tw);
  }
  towers.length = 0;
  const slotList = mapC ? SLOT_POS_C : mapB ? SLOT_POS_B : SLOT_POS;
  const slotRings = mapC ? slotRingsC : mapB ? slotRingsB : slotRingsA;
  buildSlots(slotList, slotRings);
  placeGate(ROUTE);
  placeLighthouse(ROUTE);
  applySky(stage);
  S.selectedSlot = -1;
  S.pendingType = 0;
  updateSelectionVisuals();
}

function startBuild() {
  S.phase = 'build';
  S.buildTimer = BALANCE.prepTime;
  hideAllOverlays();
  showPlayUI(true);
}

function callWave() {
  if (S.phase !== 'build') return;
  // ステージ 3: 10 波終えたら N/Space でボスの波 (RULES: 10 波のあとボス)
  if (S.bossPending) {
    S.bossPending = false;
    S.phase = 'boss';
    spawnBoss();
    return;
  }
  // 早く呼ぶボーナス (第51回): 準備の時間の残りを 早く呼んだぶんだけ お金にする。
  // 時間が 尽きて 自動で 呼ばれた時は 残りが 0 なので ボーナスは 無い。
  const earlyBonus = BALANCE.earlyCall(S.buildTimer);
  if (earlyBonus > 0) {
    S.money += earlyBonus;
    showToast(`早く呼んだ ボーナス +${earlyBonus} 金`);
    spawnMoneyMark(lighthouse.position.x, lighthouse.position.y + 3.2, lighthouse.position.z, '+' + earlyBonus, earlyBonus);
    flashMoney();
    Snd.bonus(lighthouse.position); // 早く呼ぶボーナスの音 (第124回: 角のうしろから コインの 2 音)
  }
  S.wave++;
  gatePrepBurstAt = elapsed; // 準備の輪を 外へ 広がらせる (第97回)
  const wd = stageDef().waves[S.wave - 1];
  S.waveTotal = wd.count;
  S.spawnLeft = wd.count;
  S.spawnTimer = 0;
  S.golemLeft = wd.golem || 0; // 表に golem のある波だけ途中で大きなゴーレムを出す
  S.phase = 'wave';
  Snd.waveStart(gate.position); // 波の始めの音 (第31回・第79回: 門の方向から)
  // 波の始めの大きい表示 (第34回)。第81回: 下に 一行を 足した — 涌く数と、この波の 持ち物
  // (空を飛ぶ敵が 混じるか・大きなゴーレムが いるか)。表 (STAGES) から直接作る。
  // 第116回 (I21・3周目): 波の 名前 (beat) を 一番前に — 「波 5 / 8」の下に
  // 「鳥の群れ ・ 26 体 ・ 空を飛ぶ 敵が 来る」と 弧の 名前が 先にある。
  const bannerSub = [];
  if (wd.beat) bannerSub.push(wd.beat);
  bannerSub.push(`${wd.count} 体`);
  if (wd.mix.some(([k]) => KIND_AIR[k])) bannerSub.push('空を飛ぶ 敵が 来る');
  if (wd.golem) bannerSub.push('大きなゴーレムが いる');
  showBanner(`波 ${S.wave} / ${S.wavesInStage}`, bannerSub.join(' ・ '), 1900,
    { pips: { total: S.wavesInStage, current: S.wave } }); // 第126回: 進みの 印の 一行
  if (wd.golem) {
    // 最後の波の群れ (回 44): 門の光があふれ、大きなゴーレムが来ることを 告げる
    triggerGateSurge();
    showToast('最後の波 — 大きなゴーレムが 現れる');
  }
}

function endWave() {
  // 打ちかけの弾と雷の筋は片付けておく (stageClear で宙に凍って残るのを防ぐ)
  clearBullets();
  bolts.length = 0;
  boltGeo.setDrawRange(0, 0);
  fxQueue.length = 0; // 遅らせ中の 光の 効果も 片付ける (第59回)
  const waveBonus = BALANCE.waveBonus(S.wave);
  S.money += waveBonus;
  // 灯台にお金の光の印 (波の取り分・第28回。第53回: 額を 数字で 出す)
  spawnMoneyMark(lighthouse.position.x, lighthouse.position.y + 3.2, lighthouse.position.z, '+' + waveBonus, waveBonus);
  flashMoney();
  // ステージ 3: 最後の波を終えたらボスの波へ (準備時間を入れてから N/Space で呼ぶ)
  if (stageDef().boss && S.wave >= S.wavesInStage && !S.bossPending) {
    S.bossPending = true;
    startBuild();
    showToast('ボスが来る — N か Space で 呼ぶ');
    return;
  }
  if (S.wave >= S.wavesInStage) {
    S.phase = 'stageClear';
    showOverlay('ov-clear');
    Snd.stageClear(lighthouse.position); // ステージ くりあげの音 (第124回: 大きな出来事に 音が なかった のを 埋める)
    // 第81回: 見出しに ステージの 名前を 出す (「ステージ 1 くりあ!」)。
    // stats の 書き方は 従来どおり (残った命・倒した数)。
    document.getElementById('clear-title').textContent = `${stageDef().name} くりあ!`;
    document.getElementById('clear-stats').textContent =
      `残った命 ${S.lives} ／ 倒した数 ${S.kills} ／ 時間 ${fmtTime(S.timeSec)}`;
    // 第81回: 何ステージ くりあげたか の 一行 (最後のステージなら 全部 くりあげた)。
    document.getElementById('clear-stage').textContent =
      S.stage < STAGES.length ? `ステージ ${S.stage} ／ ${STAGES.length} くりあげた` : `すべての ステージ (${STAGES.length}) を くりあげた`;
    // 第116回 (I21・3周目): 次ステージの 予告 — Enter で 何が 待っているのか
    // (名前・時間帯・波の数・敵の 名簿) が 一目で 読める。intro の 名簿と
    // 同じ chip を 使い回す (stageRosterHTML は def を 取る)。最後のステージでは 出さない。
    const nextEl = document.getElementById('clear-next');
    if (S.stage < STAGES.length) {
      const nd = STAGES[S.stage]; // 次のステージの定義 (S.stage は 1-based の 今)
      document.getElementById('clear-next-label').textContent =
        `次 — ${nd.name} ・ ${nd.time || ''} ・ 波 ${nd.waves.length}` + (nd.boss ? ' + ボス' : '');
      setHTML('clear-next-roster', stageRosterHTML(nd));
      nextEl.classList.remove('hidden');
    } else {
      nextEl.classList.add('hidden');
    }
    // 次のステージがある時は「つづく」、最後のステージの時は「やり直し」
    document.getElementById('clear-hint').textContent =
      S.stage < STAGES.length ? 'Enter かクリックで つづく' : 'Enter かクリックで さいしょから';
    showPlayUI(false);
    $('danger-vignette').classList.remove('on'); // 結果の表示のうしろで 脈動しないように (第99回)
  } else {
    startBuild();
    // 第143回 (I03・4周目): 波の くりあげの 拍 — 波の 始めの 表示 («波 N / M»)
    // に 対応する 波の 終わりの 表示を 足す。波の 輪 (build → wave → build)
    // の 継ぎ目に 「この波は 終わった」が 出来事に なる。beat 名は 波の 正体を
    // 繰り返し、下の 一行は 次の 段階 (準備) へ 導く。進みの 印は くりあげた
    // 波まで 塗り (done)、次の 波が 光る (now = 近づいてくる 波)。はって いる
    // 時間は 1.5 秒 (波の 始めの 1.9 秒より 短く — 主役は 準備の 時間)。
    // すぐ N を 押せば 次の 波の 始めの 表示が 引き継ぐ (showBannerの 切りかえ)
    // 。stageClear / ボス待ち では 出さない (結果の 表示や「ボスが来る」の
    // toast が 主役の ため)。表示の だけ — 遊びの 計算は 不変。
    const wd = stageDef().waves[S.wave - 1];
    const clearSub = (wd && wd.beat ? wd.beat + ' ・ ' : '') + '次の 準備へ';
    showBanner(`波 ${S.wave} くりあげ`, clearSub, 1500,
      { pips: { total: S.wavesInStage, current: S.wave + 1 } });
    // 波の取り分を 数字で 知らせる (第53回)。stageClear / ボス待ち では 出さない
    // (結果の表示や「ボスが来る」の toast と かぶるため)
    showToast(`波の取り分 +${waveBonus} 金`);
  }
}

// 結果の時間表示 (第38回): 60 秒未満は「N 秒」、以上は「M 分 N 秒」
function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return s >= 60 ? `${Math.floor(s / 60)} 分 ${s % 60} 秒` : `${s} 秒`;
}
// 結果の画面 (勝ち・負け とも同じ 5 項目): 倒した数・漏らした数・残りの命・かかった時間・置いた塔の数
// 第86回 (2周目): 一行の 地の文字やめ に、印つきの 5 cell の 板に した (DOM/CSS だけ・新しい mesh は 無い)。
// 印は 灯台の言語 (真鍮の歯車・灯台と 通った 矢印・灯台の 炎・時計・塔の シルエット) — 5色の組み のみ。
const RES_ICONS = {
  kills: '<svg viewBox="0 0 24 24" aria-hidden="true"><g fill="#C8A97E"><rect x="10.8" y="1.6" width="2.4" height="4.2" rx="1"/><rect x="10.8" y="18.2" width="2.4" height="4.2" rx="1"/><rect x="1.6" y="10.8" width="4.2" height="2.4" rx="1"/><rect x="18.2" y="10.8" width="4.2" height="2.4" rx="1"/><circle cx="12" cy="12" r="5.4"/></g><circle cx="12" cy="12" r="2.1" fill="#8D7A66"/></svg>',
  leaks: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="9.2,21 14.8,21 13.8,10.4 10.2,10.4" fill="#8D7A66"/><rect x="9.4" y="8" width="5.2" height="2.6" rx="1" fill="#C8A97E"/><circle cx="12" cy="5.8" r="2.2" fill="#F08A4B"/><path d="M2.5 15.5 H 8" stroke="#F08A4B" stroke-width="1.7" stroke-dasharray="2.2 2" stroke-linecap="round"/><path d="M7.4 13.2 L 9.8 15.5 L 7.4 17.8" fill="none" stroke="#F08A4B" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  lives: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6 C 15.2 6.8, 17.2 9.4, 17.2 13.2 A 5.2 5.2 0 0 1 6.8 13.2 C 6.8 9.4, 8.8 6.8, 12 2.6 Z" fill="#F08A4B"/><path d="M12 9.2 C 13.7 11.3, 14.6 12.5, 14.6 14.2 A 2.6 2.6 0 0 1 9.4 14.2 C 9.4 12.5, 10.3 11.3, 12 9.2 Z" fill="#F6C9A0"/></svg>',
  time: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.4" fill="none" stroke="#C8A97E" stroke-width="2"/><path d="M12 7.2 V 12 L 15.6 14.2" fill="none" stroke="#F6C9A0" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="12" r="1.2" fill="#F08A4B"/></svg>',
  towers: '<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="7.8,21 16.2,21 15,12.6 9,12.6" fill="#8D7A66"/><rect x="8.2" y="10" width="7.6" height="2.7" rx="1.1" fill="#C8A97E"/><circle cx="12" cy="7.4" r="2.7" fill="#C8A97E"/><rect x="11.2" y="2.2" width="1.6" height="3" rx="0.8" fill="#F08A4B"/></svg>',
};
function resultStatsHTML() {
  const cells = [
    ['kills', '倒した数', String(S.kills)],
    ['leaks', '漏らした数', String(S.leaked)],
    ['lives', '残った命', String(S.lives)],
    ['time', 'かかった時間', fmtTime(S.timeSec)],
    ['towers', '置いた塔', `${towers.length} 本`],
  ];
  return cells.map(([k, label, value], i) =>
    `<div class="res-cell" style="animation-delay:${(i * 0.08).toFixed(2)}s">${RES_ICONS[k]}<span class="res-lb">${label}</span><span class="res-v">${value}</span></div>`
  ).join('');
}
// 結果の ひとこと (第86回): その 遊びの 事実から 1 行 — 勝ち は 命と 通した 数から、
// 負け は 何波まで 光が 続いたか から (表の 数そのものなので 嘘を つかない)。
// 第131回 (I37・3周目): 倒した 敵の 内訳 — 種ごとの 倒した数を 幅にした 積み上げバー
// + 印つき の 凡例。波の 予告の 内訳バー (第82回) と 同じ 言語を 使い回す
// (KIND_BAR の 色 + KIND_ICONS の 印・5色の組み)。倒した 数が 無い時は '' (隠す)。
// ボスは 5色の組みの 夕焼け橙 (#F08A4B) と 雲と石の 印を 足した。
const RES_BREAK_ORDER = ['walker', 'heavy', 'bird', 'slime', 'golem', 'boss'];
const RES_BREAK_COLOR = Object.assign({ boss: '#F08A4B' }, KIND_BAR);
const RES_BREAK_NAME = Object.assign({ boss: '雲と石の塊' }, KIND_SHORT);
const RES_BREAK_ICON = Object.assign({
  boss: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8.2" cy="8.6" r="4.6" fill="#F3E3D3"/><circle cx="15.4" cy="7.8" r="3.6" fill="#E0CFBE"/><polygon points="4.8,21 8.4,12.4 15.6,12.4 19.2,21" fill="#8D7A66"/><polygon points="9.2,12.4 11.2,7.8 14.6,9.6 15.6,12.4" fill="#9C8A74"/><circle cx="12" cy="16.8" r="1.6" fill="#F08A4B"/></svg>',
}, KIND_ICONS);
function resultBreakdownHTML() {
  const rows = RES_BREAK_ORDER.filter((k) => (S.killsByKind[k] || 0) > 0);
  if (!rows.length) return '';
  const total = rows.reduce((a, k) => a + S.killsByKind[k], 0);
  const segs = rows.map((k) =>
    `<i style="width:${(S.killsByKind[k] / total * 100).toFixed(2)}%;background:${RES_BREAK_COLOR[k]}"></i>`).join('');
  const legend = rows.map((k) =>
    `<span class="rb-item">${RES_BREAK_ICON[k]}${RES_BREAK_NAME[k]} <b>${S.killsByKind[k]}</b></span>`).join('');
  return `<div class="rb-lb">倒した 敵の 内訳</div><div class="rb-bar">${segs}</div><div class="rb-legend">${legend}</div>`;
}
function resultEpitaph(win) {
  if (win) {
    if (S.lives >= S.livesMax) return '命を ひとつも 失わずに、光を 守り切った。';
    if (S.leaked === 0) return '敵を ひと体も 灯台に 着けずに、光は 消えなかった。';
    return 'いくつかの 敵を 通したが、灯台の光は 最後まで 続いた。';
  }
  if (S.wave > 0) return `光は ステージ ${S.stage} の 波 ${S.wave} ／ ${S.wavesInStage} まで 続いた。`;
  return 'はじまりの 光も、まだ 守りきれなかった。';
}

function gameOver() {
  if (S.phase === 'gameOver') return;
  S.phase = 'gameOver';
  clearBullets();
  bolts.length = 0;
  boltGeo.setDrawRange(0, 0);
  fxQueue.length = 0;
  $('bossbar').classList.add('hidden'); // ボスの帯は隠す (ボス中に命が減っても)
  $('danger-vignette').classList.remove('on'); // 命が尽きた — 危険状態の ビネットも 片付ける (第99回)
  showOverlay('ov-over');
  document.getElementById('over-stats').innerHTML = resultStatsHTML();
  // 第131回: 倒した 敵の 内訳 (種ごとの 数)。倒した 数が 無ければ 隠す。
  const _ob = $('over-break');
  _ob.innerHTML = resultBreakdownHTML();
  _ob.classList.toggle('hidden', !_ob.innerHTML);
  $('over-epitaph').textContent = resultEpitaph(false);
  showPlayUI(false);
  Snd.defeat(lighthouse.position); // 負けの音 (第31回・第79回: 灯台の方向から)
}

// ボスを倒した (ステージ 3 の終わり・回 26)
function victory() {
  if (S.phase === 'victory') return;
  S.phase = 'victory';
  clearBullets();
  bolts.length = 0;
  boltGeo.setDrawRange(0, 0);
  fxQueue.length = 0;
  $('bossbar').classList.add('hidden');
  $('danger-vignette').classList.remove('on'); // 結果の画面は やわらかく 明るいまま (第99回)
  showOverlay('ov-win');
  document.getElementById('win-stats').innerHTML = resultStatsHTML();
  // 第131回: 勝ちの 画面にも 内訳 (通した 遊びの 事実が そのまま 乗る)
  const _wb = $('win-break');
  _wb.innerHTML = resultBreakdownHTML();
  _wb.classList.toggle('hidden', !_wb.innerHTML);
  $('win-epitaph').textContent = resultEpitaph(true);
  showPlayUI(false);
  victoryFx = { t: 0 }; // 勝ちの光: 灯台の光が 大きく広がる (第38回)
  victoryFxGrp.visible = true; // 次のフレームを 待たずに 出す
  // 勝ちのカメラ (回 44): 灯台へ ゆっくり寄って 回り込む (今の位置から blend)
  bossCam = null; // ボスに寄っていたら 勝ちのカメラに 切り替わる
  const _vl = lighthouse.position;
  // 雲の海の 光の輪 (第91回): 灯台の真下から 走り始める (海の高さ y −12)
  victorySeaRing.position.set(_vl.x, -12, _vl.z);
  victorySeaRing.visible = true;
  victorySeaRing2.position.set(_vl.x, -12, _vl.z); // 残響の輪も 同じ 所から (第136回)
  victoryCam = {
    t: 0,
    ang: Math.atan2(camera.position.x - _vl.x, camera.position.z - _vl.z),
    from: camera.position.clone(),
    fromTarget: cam.target.clone(),
  };
  Snd.victory(lighthouse.position); // 勝ちの音 (第31回・第79回: 灯台の方向から)
}

// 結果の画面から タイトルへ戻る (第38回): やり直しは タイトルから 始める。
// カメラは 今の位置から タイトルの回り pose へ 1.2 秒かけて 滑らかにもどす (切りかえではない)。
function backToTitle() {
  resetGame();
  S.phase = 'title';
  showOverlay('ov-title');
  showPlayUI(false);
  camExit = null;
  victoryCam = null; // 勝ちのカメラは 消す (camReturn が 引き継ぐ・回 44)
  camReturn = { pos: camera.position.clone(), target: cam.target.clone(), t: 0 };
}

// ---------- 敵の更新 ----------
function updateEnemies(dt) {
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.hitFlash > 0) e.hitFlash -= dt;
    if (e.arcFlash > 0) e.arcFlash -= dt; // 電気の帯 (第151回)
    if (e.shoveT > 0) e.shoveT -= dt; // ひるみの 残り時間 (第148回)
    if (e.slowT > 0) {
      e.slowT -= dt;
      if (e.frostPop > 0) e.frostPop -= dt; // 結晶の 立ち上がり (第104回)
      // 霜の粒が静かに立ちのぼる (遅くなった印の霧。粒は使い回すプールから)
      if (Math.random() < dt * 1.4) {
        enemyWorldPos(e, _v);
        addParticle(_v.x + (Math.random() - 0.5) * 0.3, _v.y + (e.flying ? 0.25 : 0.75 * e.scale), _v.z + (Math.random() - 0.5) * 0.3,
          (Math.random() - 0.5) * 0.25, 0.3 + Math.random() * 0.3, (Math.random() - 0.5) * 0.25,
          0.45 + Math.random() * 0.2, 0.4, 0.56, 0.8, -0.2, 1.0);
      }
      // 第150回: 尽きた瞬間に 「霜が溶けて戻る」の 一吹け (出来事として 読む)
      if (e.slowT <= 0) spawnThawPuff(e);
    }
    // スライムは跳ねて進む: 空気の区間 (周期的な 55%) は速く飛び、着地の区間はほぼ止まる。
    // hopT も霜で遅くされている間はゆっくり進む (跳ねの動きと足の速さがずれない)
    let hopMul = 1;
    if (e.slime) {
      if (e.splitPop > 0) e.splitPop = Math.max(0, e.splitPop - dt); // 出生の 育ちは 霜に 左右されない (状態ではなく 出来事)
      e.hopT += dt * (e.slowT > 0 ? SLOW_FACTOR : 1);
      const u = (e.hopT % e.hopDur) / e.hopDur;
      hopMul = u < 0.55 ? 1.8 : 0.06;
      // 第63回: 着地 (空気 → 地面) の 瞬間に 足下へ 雲の ちり — 跳ねの 「づしん」が 動きで 読める
      const air = u < 0.55;
      if (e.hopAir && !air) spawnSlimeLandingDust(e);
      e.hopAir = air;
    }
    // 遅くされている間は半分の速さ (霜の塔の弾が当たってから slowDur 秒)
    e.d += e.speed * (e.slowT > 0 ? SLOW_FACTOR : 1) * hopMul * dt;
    if (e.d >= e.route.total) {
      if (e.boss) {
        // ボスが灯台に着いたら命はすべて失う (RULES)。デバッグの無敵中は最初から歩き直す
        if (S.invincible) { e.d = 0; continue; }
        e.alive = false;
        S.leaked++;
        S.lives = 0;
        lighthouseHit = LH_HURT_DUR;
        spawnLeakImpact(false, true); // 第145回: 塊が 着いた 瞬間の 大きな 衝撃
        flashLives();
        Snd.lifeLost(lighthouse.position); // 命が減る音 (第31回・第79回: 灯台の方向から)
        gameOver();
        return;
      }
      // 灯台に着いた敵は消える (命は e.leakDamage 分減る: ふつう 1・大きい敵 3)
      e.alive = false;
      S.leaked++;
      // 第145回: 着いた 所の 衝撃 (輪と ちり)。無敵の 間も 着いた事実は 起きるので
      // 灯台の 足もとでは 見る (命の 減る 知らせは 下の !S.invincible の まま)。
      spawnLeakImpact(e.leakDamage >= 3, false);
      if (!S.invincible) {
        S.lives = Math.max(0, S.lives - e.leakDamage);
        lighthouseHit = LH_HURT_DUR; // 灯台の光が弱まり赤いふちが脈動する
        flashLives();        // 命の表示が赤く光る
        floatLives(e.leakDamage); // 「-N」を 浮かせて 減り方を 見せる (第53回)
        Snd.lifeLost(lighthouse.position); // 命が減る音 (第31回・第79回: 灯台の方向から)
        if (S.lives <= 0) { gameOver(); return; }
      }
    }
  }
  // 死んだ敵と届いた敵を除去
  for (let i = enemies.length - 1; i >= 0; i--) {
    if (!enemies[i].alive) enemies.splice(i, 1);
  }
  // 大きいスライムの分裂 (回し終わりで処理 = 弾や雷のループの途中に配列を変えない)。
  // 生まれたての小さなスライムは道から少しずれた所に 2 つ (左右に散って見える)
  if (pendingSlimeSplits.length > 0) {
    for (const sp of pendingSlimeSplits) {
      for (let i = 0; i < 2; i++) {
        const off = i === 0 ? -0.45 : 0.45;
        const d = Math.max(0, Math.min(sp.route.total - 0.5, sp.d + off));
        if (!spawnEnemy(d, false, false, true, true, false, sp.route)) break;
        // 第110回: 生まれたては 小さな雲から 育つ (splitPop) + 足元に 雲の ぱふ (「ここで 生まれた」の 印)
        const kid = enemies[enemies.length - 1];
        kid.splitPop = SLIME_SPLIT_POP;
        enemyWorldPos(kid, _v);
        spawnSplitPuff(_v.x, _v.y, _v.z);
      }
    }
    pendingSlimeSplits.length = 0;
  }
}

// ---------- 波の更新 ----------
function updateWaveFlow(dt) {
  if (S.phase === 'intro') {
    S.introTimer -= dt;
    if (S.introTimer <= 0) startBuild();
  } else if (S.phase === 'build') {
    S.buildTimer -= dt;
    if (S.buildTimer <= 0) callWave();
  } else if (S.phase === 'wave') {
    const wd = stageDef().waves[S.wave - 1];
    // 表に golem のある波 (最後の波など): 大きなゴーレムを波の途中で出す (RULES の決まり)。
    // 湧きの残りが半分になった時に出す (満杯の時は次のフレームで再試行)
    if (S.golemLeft > 0 && S.spawnLeft > 0 && S.spawnLeft <= Math.ceil(S.waveTotal / 2)) {
      if (spawnEnemy(0, false, false, false, false, true)) {
        S.golemLeft--;
        // 門での重い足音 (回 44): 小さい輪と雲のちり (粒は使い回すプールから)
        // 第91回 (I42): 門の あふれも もう ひとつ — 「大きなものが 出る」と 門が 告げる
        triggerGateSurge();
        const gp = gate.position;
        spawnBlastRing(gp.x, gp.y + 0.2, gp.z, 2.8);
        for (let i = 0; i < 8; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = 1.0 + Math.random() * 1.8;
          addParticle(gp.x, gp.y + 0.3, gp.z,
            Math.cos(a) * sp, 0.5 + Math.random() * 0.9, Math.sin(a) * sp,
            0.5 + Math.random() * 0.3, 0.92, 0.86, 0.78, 1.0, 1.6);
        }
      }
    }
    if (S.spawnLeft > 0) {
      S.spawnTimer -= dt;
      if (S.spawnTimer <= 0) {
        // 湧けた時だけ数える (満杯の時は敵が消えるまで待って再試行)。
        // 種は波の表 (STAGES) の組みから重み付きで引く
        if (spawnWaveKind(pickWaveKind(wd.mix))) {
          S.spawnLeft--;
          // 湧く間隔: 表の gap があれば そのまま (第69回: リズムも表の一部)。
          // 無い波は 古い式 (波ごとに少し詰めて密度を上げる・0.65 → 最大で 0.3 秒)。
          S.spawnTimer = wd.gap != null ? wd.gap : Math.max(0.3, 0.65 - S.wave * 0.04);
        } else {
          S.spawnTimer = 0.5;
        }
      }
    } else if (enemies.length === 0) {
      // 全部倒したか全部が灯台に着いた
      endWave();
    }
  }
}

// ---------- カメラ ----------
const cam = { target: new THREE.Vector3(-2, 2, 0), yaw: -0.7, dist: 55, pitch: 0.85,
  // 第93回 (I45): 動きに 慣性を 足す — distTarget は ホイールの 行き先 (distが 追う・即切りかえではない)。
  // vel / yawVel は 今の 速さ (キーを 離すと なめらかに 減速する)。
  distTarget: 55, vel: new THREE.Vector3(), yawVel: 0 };
const _camFwd = new THREE.Vector3(), _camRight = new THREE.Vector3(), _camWant = new THREE.Vector3();
// カメラの住まい (回 47): 地図ごとに「全体が見える位置」。
// ステージが替わると 今の位置から这里へ 滑らかにもどる (camExit の blend で実現)。
// A = ステージ 1/2 の地図 (島 4・道 61) / B = ステージ 3 の地図 (島 7・道 92・もっと引く)。
const CAM_HOME_A = { tx: -2, ty: 2, tz: 0, yaw: -0.7, dist: 55, pitch: 0.85 };
const CAM_HOME_C = { tx: -2, ty: 2, tz: -2, yaw: -0.7, dist: 62, pitch: 0.85 }; // 回 118: 真ん中を z −2 へ (弧の中心)
const CAM_HOME_B = { tx: -13, ty: 3, tz: 5, yaw: -0.7, dist: 80, pitch: 0.85 }; // 回 119: 蛇行の真ん中を 見る (北の hairpin から 灯台まで 入る)
function camHome() { return mapKind === 'B' ? CAM_HOME_B : mapKind === 'C' ? CAM_HOME_C : CAM_HOME_A; }
function applyCamHome() {
  const h = camHome();
  cam.target.set(h.tx, h.ty, h.tz);
  cam.yaw = h.yaw; cam.dist = h.dist; cam.pitch = h.pitch;
  // 第93回: 慣性は 住まいと 一緒に リセット (前の地図の 速さが 持ち越されない)
  cam.distTarget = h.dist;
  cam.vel.set(0, 0, 0); cam.yawVel = 0;
}
// 第139回 (I45・3周目): [H] 全体表示へ also — ステージが替わると 自動的に 起こる
// 「住まいへの戻り」を、プレイヤーが いつでも 呼べるようにした (迷ったら H)。
// camExit の blend (1.2 秒 + 少し 浮く arc) を そのまま 使い回す — 動きのキーや
// ホイールは blendの途中で すぐ 寄りを 取れる (camExit の 仕様のまま)。
// bossCam の あいだ は 動かない (動きのキーが ボスカメラの エスケープはな ので)。
function recenterCam() {
  if (bossCam) return;
  camExit = { pos: camera.position.clone(), target: cam.target.clone(), t: 0, dur: 1.2, arc: true };
  applyCamHome();
  showToast('視点を 全体表示に 戻した');
}
// 動きの範囲 (回 47): 地図ごとの箱。道の点と島のふちから 余白 6 で作る
// (硬い数字ではなく データから)。Stage が替わると 範囲も 地図のぶん差し替わる。
// routes は 1本でも 2本でも (回 71: マップ C は 分かれ道 2 本)。
function camBoundsFor(routes, isl) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (const route of [].concat(routes)) {
    for (const w of route.waypoints) {
      if (w.x < minX) minX = w.x; if (w.x > maxX) maxX = w.x;
      if (w.z < minZ) minZ = w.z; if (w.z > maxZ) maxZ = w.z;
    }
  }
  for (const it of isl) {
    if (it.x - it.r < minX) minX = it.x - it.r;
    if (it.x + it.r > maxX) maxX = it.x + it.r;
    if (it.z - it.r < minZ) minZ = it.z - it.r;
    if (it.z + it.r > maxZ) maxZ = it.z + it.r;
  }
  return { minX: minX - 6, maxX: maxX + 6, minZ: minZ - 6, maxZ: maxZ + 6 };
}
const CAM_BOUNDS_A = camBoundsFor(ROUTE_A, islands);
const CAM_BOUNDS_C = camBoundsFor([ROUTE_C1, ROUTE_C2], ISLANDS_C); // 回 71: 2 本の道と 7 個の島
const CAM_BOUNDS_B = camBoundsFor(ROUTE_B, ISLANDS_B);
function camBounds() { return mapKind === 'B' ? CAM_BOUNDS_B : mapKind === 'C' ? CAM_BOUNDS_C : CAM_BOUNDS_A; }
// タイトル画面 (第37回・第85回 一段): 島々の真ん中を囲んでカメラがゆっくり回る。
// 灯台は 島々の端に 立つので、灯台だけを 囲むと 島々が 画面の端に 寄って
// しまう (第84回 までの 構図)。第85回: 灯台と 地図の真ん中の 中間点を 囲み、
// 島々全部と 灯台と 雲の海が ひとつの 画に 収まるように。半径と 高さは
// ゆっくり 呼吸させて (周期 約 100 秒と 約 63 秒) 構図を 固定しない。
// 始めると 0.9 秒かけて 遊びのカメラへ 滑らかにもどす (切りかえではなく blend)。
// 第129回 (I35・3周目): 回りを 一段 寄せて (半径 span×0.55+13・高さ +16) 島々と 灯台を
// 画の 中で 大きく 見せる。さらに **初手の 開き** を 足した — タイトルに 最初に 乗った時
// カメラは もっと 高くと おいた 位置から 6 秒かけて 回りへ ゆるく 入る (3D の 景色そのものが
// 題字の 幕開け)。結果の画面から 戻った 時は camReturnが 引き継ぐので 開きは 再生しない。
let titleOrbitT = 0;
let titleIntroT = 0; // 第129回: 開きの 進み (0→1・6 秒)
let camExit = null;
let camReturn = null; // 結果の画面から タイトルへの戻りの blend (第38回)
const camExitLook = new THREE.Vector3();
function titleCamPose(t, lift) {
  const lp = lighthouse.position;
  const b = camBounds(); // 今の地図の範囲 (結果の画面から戻った タイトルも 今の地図に 従う)
  const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
  const tx = (lp.x + cx) / 2, tz = (lp.z + cz) / 2;
  const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
  const ang = 0.9 + t * 0.05 + (lift ? lift.a : 0); // 1 周 約 126 秒 (ゆっくり)
  const rad = span * 0.55 + 13 + Math.sin(t * 0.063 + 1.7) * 2.6 + (lift ? lift.r : 0); // 半径の 呼吸
  const hy = lp.y + 16 + Math.sin(t * 0.10) * 2.2 + (lift ? lift.h : 0); // 高さの 呼吸
  return {
    pos: new THREE.Vector3(tx + Math.sin(ang) * rad, hy, tz + Math.cos(ang) * rad),
    target: new THREE.Vector3(tx, lp.y + 3, tz),
  };
}
// ボスに寄るカメラ (回 44): ボスが出ると 1.8 秒かけて ボスの横の近い位置へ寄る。
// 約 2.8 秒 ボスに寄りながら続け、それから 1.4 秒かけて 遊びのカメラへ もどす。
// 動きのキー (WASD/矢印/Q E) や ホイールで すぐ キャンセルできる (切りかえではない)。
let bossCam = null;
const _bcPos = new THREE.Vector3(), _bcTgt = new THREE.Vector3(),
      _bcDir = new THREE.Vector3(), _bcSide = new THREE.Vector3();
function bossCamPose() {
  enemyWorldPos(boss, _bcTgt);
  _bcTgt.y += 2.4;
  boss.route.pathDir(boss.d, _bcDir);
  _bcSide.set(_bcDir.z, 0, -_bcDir.x);
  if (_bcSide.lengthSq() < 1e-6) _bcSide.set(1, 0, 0);
  _bcSide.normalize();
  // 道の横から slightly 後ろ looks at: 塊と道の両方が 写る構図
  _bcPos.copy(_bcTgt).addScaledVector(_bcSide, 15).addScaledVector(_bcDir, -5);
  _bcPos.y += 7.5;
}
function startBossCam() {
  if (!boss) return;
  bossCam = { mode: 'in', t: 0, orbit: 0, from: camera.position.clone(), fromTarget: cam.target.clone() };
}
function cancelBossCam() {
  if (bossCam && bossCam.mode !== 'out') {
    bossCam.mode = 'out';
    bossCam.t = 0;
    bossCam.from.copy(camera.position);
    bossCam.fromTarget.copy(camExitLook);
  }
}
function updateBossCam(dt, playPos) {
  bossCam.t += dt;
  if (bossCam.mode === 'in') {
    const k0 = Math.min(1, bossCam.t / 1.8);
    const k = k0 * k0 * (3 - 2 * k0); // smoothstep
    bossCamPose();
    camera.position.lerpVectors(bossCam.from, _bcPos, k);
    camExitLook.lerpVectors(bossCam.fromTarget, _bcTgt, k);
    camera.lookAt(camExitLook);
    if (k0 >= 1) { bossCam.mode = 'hold'; bossCam.t = 0; }
  } else if (bossCam.mode === 'hold') {
    // ボスの動きを なめらかに 追う (寄ったまま 進む塊を 見送る)
    // 第91回 (I42): hold の間、塊のまわりを ゆっくり 回り込む (0.10 rad/秒) — 映画的な ドリフト
    bossCam.orbit += dt * 0.1;
    bossCamPose();
    if (bossCam.orbit > 1e-4) {
      const odx = _bcPos.x - _bcTgt.x, odz = _bcPos.z - _bcTgt.z;
      const oca = Math.cos(bossCam.orbit), osa = Math.sin(bossCam.orbit);
      _bcPos.x = _bcTgt.x + odx * oca - odz * osa;
      _bcPos.z = _bcTgt.z + odx * osa + odz * oca;
    }
    // 第136回: hold の間、カメラが ごく ゆっくり 沈む (映画的な 「座り込み」・最大 0.9)
    _bcPos.y -= Math.min(0.9, bossCam.t * 0.32);
    const f = 1 - Math.exp(-2.5 * dt);
    camera.position.lerp(_bcPos, f);
    camExitLook.lerp(_bcTgt, f);
    camera.lookAt(camExitLook);
    if (bossCam.t >= 2.8) cancelBossCam();
  } else {
    const k0 = Math.min(1, bossCam.t / 1.4);
    const k = k0 * k0 * (3 - 2 * k0);
    camera.position.lerpVectors(bossCam.from, playPos, k);
    camExitLook.lerpVectors(bossCam.fromTarget, cam.target, k);
    camera.lookAt(camExitLook);
    if (k0 >= 1) bossCam = null;
  }
}
// 勝ちのカメラ (回 44): 灯台へ ゆっくり寄って ゆっくり 回り込む (2.5 秒の blend のあと 周回)。
// backToTitle / resetGame で 消す (camReturn が 引き継ぐ)。
let victoryCam = null;
const _vcPos = new THREE.Vector3(), _vcTgt = new THREE.Vector3();
function updateVictoryCam(dt) {
  const lp = lighthouse.position;
  victoryCam.t += dt;
  victoryCam.ang += dt * 0.05; // ゆっくり 回り込む
  // 第91回 (I42): 10 秒かけて ゆっくり 沈み込み 内巻きに (高さ 9.5→6.3・半径 30→26) —
  //   カメラが 灯台に 「寄ってゆく」 余韻が 回り込みの 中に ある
  const dk = Math.min(1, victoryCam.t / 10);
  const vr = 30 - dk * 4;
  _vcTgt.set(lp.x, lp.y + 5.5, lp.z);
  _vcPos.set(lp.x + Math.sin(victoryCam.ang) * vr, lp.y + 9.5 - dk * 3.2, lp.z + Math.cos(victoryCam.ang) * vr);
  const k0 = Math.min(1, victoryCam.t / 2.5);
  const k = k0 * k0 * (3 - 2 * k0);
  camera.position.lerpVectors(victoryCam.from, _vcPos, k);
  camExitLook.lerpVectors(victoryCam.fromTarget, _vcTgt, k);
  camera.lookAt(camExitLook);
}
function updateCamera(dt) {
  if (S.phase === 'title') {
    titleOrbitT += dt;
    const pose = titleCamPose(titleOrbitT);
    if (camReturn) {
      // 結果の画面から戻り (第38回): 今の位置から 回り pose へ smoothstep (1.2 秒)
      camReturn.t = Math.min(1, camReturn.t + dt / 1.2);
      const k = camReturn.t * camReturn.t * (3 - 2 * camReturn.t);
      camera.position.lerpVectors(camReturn.pos, pose.pos, k);
      camExitLook.lerpVectors(camReturn.target, pose.target, k);
      camera.lookAt(camExitLook);
      // 第129回: 開きは 再生しない (camReturnが 戻りを 語るあいだに 開きの pose へ 飛ばない)
      if (camReturn.t >= 1) { camReturn = null; titleIntroT = 1; }
    } else {
      // 第129回: 初手は 高くと おいた 位置から 回りへ ゆるく 入る (6 秒の smoothstep)
      titleIntroT = Math.min(1, titleIntroT + dt / 6);
      const k = titleIntroT * titleIntroT * (3 - 2 * titleIntroT);
      if (k < 1) {
        const open = titleCamPose(titleOrbitT, { r: 46, h: 26, a: 0.55 });
        camera.position.lerpVectors(open.pos, pose.pos, k);
        camExitLook.lerpVectors(open.target, pose.target, k);
      } else {
        camera.position.copy(pose.pos);
        camExitLook.copy(pose.target);
      }
      camera.lookAt(camExitLook);
    }
    return;
  }
  // 第93回 (I45): カメラに 慣性を — 動き・回り・寄りが 全部 なめらかに 決まる。
  //   動き: キーの ねらう 速度へ vel を ease (押した時 一段 立ち上がり・離すと なめらかに 減速)。
  //     速さは 距離に 従う (0.4 × dist — 既定の 55 では 22/秒で 前は 速さのまま・
  //     寄っていれば 細かく・離れていれば 大きく 動くので 画面上の 速さが ほぼ 一定)。
  //     斜めは 速くならない (方向を 正規化)。
  //   回り: Q/E の 角速度も ease in/out (1.6 rad/秒 が 上限)。
  //   寄り: ホイールは distTargetに 書き、distが 追う (ホイールの 瞬間的な ガクツを ならす)。
  //   範囲: はさみ込みは 従来どおり 硬い (回 47 の 範囲は データから)。ただし 壁に 押す
  //     速さ (vel の 壁の側 成分)を 0に する — 壁に 寄り続けると 震わせない。
  const spBase = 0.4 * cam.dist;
  const fwd = _camFwd.set(-Math.sin(cam.yaw), 0, -Math.cos(cam.yaw));
  const right = _camRight.set(-fwd.z, 0, fwd.x);
  let ix = 0, iz = 0;
  if (keys.has('KeyW') || keys.has('ArrowUp')) iz += 1;
  if (keys.has('KeyS') || keys.has('ArrowDown')) iz -= 1;
  if (keys.has('KeyA') || keys.has('ArrowLeft')) ix -= 1;
  if (keys.has('KeyD') || keys.has('ArrowRight')) ix += 1;
  if (ix !== 0 || iz !== 0) {
    const inv = spBase / Math.hypot(ix, iz); // 斜めでも 速さは 同じ
    _camWant.copy(fwd).multiplyScalar(iz * inv).addScaledVector(right, ix * inv);
  } else {
    _camWant.set(0, 0, 0);
  }
  cam.vel.lerp(_camWant, 1 - Math.exp(-6 * dt));
  cam.target.addScaledVector(cam.vel, dt);
  let yawWant = 0;
  if (keys.has('KeyQ')) yawWant += 1.6;
  if (keys.has('KeyE')) yawWant -= 1.6;
  cam.yawVel += (yawWant - cam.yawVel) * (1 - Math.exp(-8 * dt));
  cam.yaw += cam.yawVel * dt;
  cam.dist += (cam.distTarget - cam.dist) * (1 - Math.exp(-10 * dt));
  const bnd = camBounds(); // 動きの範囲は 今の地図のぶん (回 47)
  if (cam.target.x < bnd.minX) { cam.target.x = bnd.minX; if (cam.vel.x < 0) cam.vel.x = 0; }
  else if (cam.target.x > bnd.maxX) { cam.target.x = bnd.maxX; if (cam.vel.x > 0) cam.vel.x = 0; }
  if (cam.target.z < bnd.minZ) { cam.target.z = bnd.minZ; if (cam.vel.z < 0) cam.vel.z = 0; }
  else if (cam.target.z > bnd.maxZ) { cam.target.z = bnd.maxZ; if (cam.vel.z > 0) cam.vel.z = 0; }
  const cp = Math.cos(cam.pitch), spp = Math.sin(cam.pitch);
  const playPos = new THREE.Vector3(
    cam.target.x + Math.sin(cam.yaw) * cp * cam.dist,
    cam.target.y + spp * cam.dist,
    cam.target.z + Math.cos(cam.yaw) * cp * cam.dist
  );
  // 勝ちのカメラと ボスに寄るカメラ (回 44): 遊びのカメラより 先に 書く
  if (S.phase === 'victory' && victoryCam) { updateVictoryCam(dt); return; }
  if (bossCam) {
    // ボスで無い phase になったら (負けなど) すぐ 遊びのカメラへ もどす
    if (S.phase !== 'boss' && bossCam.mode !== 'out') cancelBossCam();
    updateBossCam(dt, playPos);
    return;
  }
  if (camExit) {
    // タイトルからの blend (第37回): 保存した pose から 遊びの pose へ smoothstep
    camExit.t = Math.min(1, camExit.t + dt / (camExit.dur || 0.9)); // 住まいへの戻りは 1.4 秒 (回 47)
    const k = camExit.t * camExit.t * (3 - 2 * camExit.t);
    camera.position.lerpVectors(camExit.pos, playPos, k);
    // 第139回 (I45・3周目): 滑走の とき 少し 浮く — 戻りあいだに カメラが
    // 上へ 持ち上がって 「全体を 見おろす」が 一筆で 読める (直線の blend では
    // 無感情だった)。sin(k π) は 両端で 0 なので 着地点は 不変。
    // arc: true の blend (住まいへの戻り・第139回) だけ が 浮く (タイトル exit は 降下なので 従来どおり)。
    if (camExit.arc) {
      const hd = Math.hypot(playPos.x - camExit.pos.x, playPos.z - camExit.pos.z);
      camera.position.y += Math.sin(k * Math.PI) * Math.min(6, hd * 0.15);
    }
    camExitLook.lerpVectors(camExit.target, cam.target, k);
    camera.lookAt(camExitLook);
    if (camExit.t >= 1) camExit = null;
    return;
  }
  camera.position.copy(playPos);
  camera.lookAt(cam.target);
}

// ---------- 入力 ----------
const keys = new Set();
// あそびかた panel (タイトルから開く・第43回)。開いている間、Enter / Esc /
// canvas のクリックでは 閉じるだけにして、ゲームは 始めない。
// 第90回: 開きと閉じを 0.45 秒の 遷移に (表示は全部滑らか の 決まり)。
// 開く時は hidden を 外して reflow を 挟んでから .show を 足す (遷移が 走るように)。
// 閉じる時は .show を 外して 480ms 後に hidden (overlay と 同じ 言葉)。
let howtoOpen = false;
let howtoHideTimer = null;
function setHowto(open) {
  howtoOpen = open;
  const el = $('howto');
  if (open) {
    if (howtoHideTimer) { clearTimeout(howtoHideTimer); howtoHideTimer = null; }
    el.classList.remove('hidden');
    void el.offsetWidth; // reflow を 強制して 遷移を 走らせる (flashMoney と 同じ)
    // 第135回: 開くたび 上から 読み直す + panel が 画面より 背の高い時だけ
    // 底の ▼ の 案内を 出す (scrollHeight は reflow の 後で 測れる)
    el.scrollTop = 0;
    el.classList.remove('end');
    el.classList.toggle('scrolls', el.scrollHeight > el.clientHeight + 4);
    el.classList.add('show');
  } else {
    el.classList.remove('show');
    if (howtoHideTimer) clearTimeout(howtoHideTimer);
    howtoHideTimer = setTimeout(() => { el.classList.add('hidden'); howtoHideTimer = null; }, 480);
  }
}
window.addEventListener('keydown', (ev) => {
  if (ev.code === 'Tab') {
    ev.preventDefault();
    // キーの繰り返しは無視 (Tab を押し続けると置き場が回り続けて 選べなくなる・第49回)
    if (!ev.repeat && isPlayPhase()) {
      // 置き場を順に選ぶ (塔のある置き場も含めて 1 個ずつ従う・第14回)
      cycleSlot(ev.shiftKey ? -1 : 1);
    }
    return;
  }
  if (ev.code === 'Space') ev.preventDefault();
  // 第141回: Enter の既定動作も 抑える — タイトルの ボタン (あそびかた・とじる) は
  // クリックで focus を 受ける。Enter を preventDefault しないと、下の handler で
  // パネルを 閉じた あとも ブラウザの 既定の click が 同じボタンを 再び "押して"しまい
  // パネルが 開き直し、Enter が "何もしない" ように 見えた。repeat の 前に
  // (Tab と Space と 同じ場所で) 押さえるので 押し続けでも 再活性しない。
  if (ev.code === 'Enter') ev.preventDefault();
  // キーの繰り返しは無視 (F で速さが切り替わり続けたり 1〜4 で置き直したり しない・第49回)。
  // preventDefault は上で 済ませているので ページのスクロールも 止まったまま。カメラの動きは
  // keys の Set を毎フレーム読むので 繰り返しと 無関係。
  if (ev.repeat) return;
  keys.add(ev.code);
  // ボスに寄っている時に 動きのキーを 押したら すぐ 遊びのカメラへ もどす (回 44)
  if (bossCam && (ev.code === 'KeyW' || ev.code === 'KeyA' || ev.code === 'KeyS' || ev.code === 'KeyD' ||
      ev.code === 'KeyQ' || ev.code === 'KeyE' || ev.code.indexOf('Arrow') === 0)) cancelBossCam();

  if (ev.code === 'Enter') {
    if (S.phase === 'title') {
      if (howtoOpen) { setHowto(false); return; } // あそびかたを開いたら 先に閉じる (第43回)
      startGame();
    }
    else if (S.phase === 'intro') { S.introTimer = 0; startBuild(); }
    else if (S.phase === 'stageClear') advanceFromClear();
    else if (S.phase === 'gameOver') backToTitle(); // 結果の画面 → タイトルへ (第38回)
    else if (S.phase === 'victory') backToTitle();
    return;
  }
  if (ev.code === 'Escape') {
    if (howtoOpen) { setHowto(false); return; } // あそびかたを開いたら 閉じる (第43回)
    if (S.phase === 'paused') {
      S.phase = S.prevPhase || 'build';
      S.prevPhase = null;
      showOverlay(null);
      showPlayUI(true);
    } else if (isPlayPhase()) {
      S.prevPhase = S.phase;
      // 一時停止の表示に今の状態を書く (第29回・第75回で 状態の 板に した)
      $('pause-stats').textContent =
        `命 ${S.lives} ／ お金 ${S.money} ／ 速さ ${S.speed}×`;
      // 第122回: 状態の板に「波がどこまで」と「どれだけ遊んだか」も書く —
      // 一時停止のあいだ にこり何体・準備の残り秒・時間が 一目で 読める
      // (数字は HUD の #hud-next・#hud-prep と 同じ 指し先)。
      const was = S.prevPhase;
      // 第145回: 漏らした数 も 状態の 板に (灯台に 着いた 数が 遊びの 途中で 読める)
      let info = `ステージ ${S.stage} ／ 波 ${was === 'boss' ? 'ボス' : `${S.wave} / ${S.wavesInStage}`} ／ 倒した ${S.kills} ／ 漏らした ${S.leaked} ／ 塔 ${towers.length}`;
      if (was === 'wave') info += ` ／ のこり ${S.spawnLeft + enemies.length} 体`;
      if (was === 'build') info += ` ／ 準備の残り ${Math.max(0, Math.ceil(S.buildTimer))} 秒`;
      info += ` ／ 時間 ${fmtTime(S.timeSec)}`;
      $('pause-info').textContent = info;
      // 第122回: 鍵の案内を 止まったフェーズに 合わせる ([N]は 準備の時間だけで 呼べる)
      $('pause-keys').textContent = was === 'build'
        ? '［F］速さ ［Tab］置き場 ［U］強くする ［X］売る ［T］狙い方 ［H］全体表示 ［N］次の波を呼ぶ'
        : '［F］速さ ［Tab］置き場 ［U］強くする ［X］売る ［T］狙い方 ［H］全体表示 — 波の最中も 塔は 置ける・強められる';
      S.phase = 'paused';
      showOverlay('ov-pause');
      showPlayUI(false);
    }
    return;
  }
  if (S.phase === 'paused') return;
  if (ev.code === 'KeyF' && isPlayPhase()) {
    S.speed = S.speed === 1 ? 2 : 1;
    // 第75回: 速さののりかえを 読めるように — toast と 速さ表示の
    // 短い暖色の脈動 (0.6 秒の包絡・点滅の決まり遵守)
    showToast(S.speed === 2 ? '2× 速さ' : '1× 速さ');
    const spEl = $('hud-speed');
    spEl.classList.remove('pulse');
    void spEl.offsetWidth; // 再スタートできるように一旦外す (flashMoney と同じ)
    spEl.classList.add('pulse');
  }
  if ((ev.code === 'KeyN' || ev.code === 'Space') && S.phase === 'build') {
    callWave();
  }
  const towerKey = { Digit1: 1, Digit2: 2, Digit3: 3, Digit4: 4 }[ev.code];
  if (towerKey && isPlayPhase() && S.selectedSlot >= 0) {
    placeTower(S.selectedSlot, towerKey);
  }
  if (ev.code === 'KeyU' && isPlayPhase() && S.selectedSlot >= 0) {
    upgradeTower(S.selectedSlot);
  }
  if (ev.code === 'KeyT') {
    toggleAimMode(); // 選んだ置き場の塔の狙い方 (第42回)
  }
  if (ev.code === 'KeyH' && isPlayPhase()) {
    recenterCam(); // 第139回: カメラを 全体表示へ 滑らかにもどす (bossCamの あいだは 動かない)
  }
  if (ev.code === 'KeyX' && isPlayPhase() && S.selectedSlot >= 0) {
    sellTower(S.selectedSlot);
  }
});
window.addEventListener('keyup', (ev) => keys.delete(ev.code));
window.addEventListener('wheel', (ev) => {
  // 第93回 (I45): ホイールは distTargetに 書く (距離 18〜90 は 従来どおり)。
  // distは updateCameraが なめらかに 追う — 寄りが ガクツではなく スムーズに。
  cam.distTarget = Math.max(18, Math.min(90, cam.distTarget + ev.deltaY * 0.03));
  cancelBossCam(); // ホイールで 寄っている時は すぐ キャンセル (回 44)
}, { passive: true });

// マウス: タイトル/終了画面はクリックで進む。遊びでは置き場をクリックで選択。
const raycaster = new THREE.Raycaster();
const mouseNdc = new THREE.Vector2();
renderer.domElement.addEventListener('pointerdown', onCanvasPointerDown);
function onCanvasPointerDown(ev) {
  if (S.phase === 'title' || S.phase === 'gameOver' || S.phase === 'stageClear' || S.phase === 'intro' || S.phase === 'victory') {
    if (S.phase === 'title' && howtoOpen) { setHowto(false); return; } // あそびかたを開いたら 閉じるだけ (第43回)
    if (S.phase === 'intro') { S.introTimer = 0; startBuild(); }
    else if (S.phase === 'stageClear') advanceFromClear();
    else if (S.phase === 'gameOver' || S.phase === 'victory') backToTitle(); // 結果の画面 → タイトルへ (第38回)
    else startGame();
    return;
  }
  if (!isPlayPhase()) return;
  mouseNdc.set((ev.clientX / window.innerWidth) * 2 - 1, -(ev.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(mouseNdc, camera);
  const pads = slots.map((s, i) => {
    // 塔の上まで含めてクリックで選べるように、台の少し上を中心にした大きい球で受ける
    const m = new THREE.Mesh(new THREE.SphereGeometry(1.6, 6, 6), new THREE.MeshBasicMaterial());
    m.position.set(s.pos.x, s.pos.y + 0.5, s.pos.z);
    // 第61回: scene に入れないので matrixWorld を 自分で 更新する (しない と
    // 球が 原点に 置かれたまま レイ判定されて クリックが 効かなかった)
    m.updateMatrixWorld();
    return { i, m };
  });
  const hits = raycaster.intersectObjects(pads.map((p) => p.m), false);
  if (hits.length > 0) {
    const hitMesh = hits[0].object;
    const found = pads.find((p) => p.m === hitMesh);
    if (found) selectOrPlaceSlot(found.i);
  } else if (S.selectedSlot >= 0) {
    // 第61回: 空の地面をクリックすると 選びが 外れる (selectedSlot は -1 へ 戻る)。
    // 選び取りそこねた時の 戻り道が 出来る (遊びの計算は 変えない)。
    S.selectedSlot = -1;
  }
}

// 置き場を 1 個ずつ 順に選ぶ (Tab / Shift+Tab・第14回)。塔のある置き場も含めて
// 従う。選び方の 動き (光る輪の pop) は updateSelectionVisuals が selectedSlot の
// 変化から 自分で 見るので、ここでは 番号を 回すだけ。
function cycleSlot(dir) {
  S.selectedSlot = (S.selectedSlot + dir + slots.length) % slots.length;
}

// 置き場のクリック (第21回): 塔の板で種を選んでいる時は、空の置き場をクリックすると
// その場に置く。そうでなければ従来どおり選ぶ。
function selectOrPlaceSlot(i) {
  if (S.pendingType > 0 && !slots[i].tower) {
    const t = S.pendingType;
    S.selectedSlot = i;
    placeTower(i, t); // お金が足りなければ toast が出て据え置かれる
    S.pendingType = 0;
  } else {
    S.selectedSlot = i;
  }
}

function isPlayPhase() {
  return S.phase === 'build' || S.phase === 'wave' || S.phase === 'boss';
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const overlays = ['ov-title', 'ov-intro', 'ov-clear', 'ov-over', 'ov-pause', 'ov-win'];
// overlay は 0.45 秒で うすく出て うすく消える (第34回)。display は切りかえのあとで変える。
const overlayTimers = new Map();
function showOverlay(id) {
  for (const o of overlays) {
    const el = $(o);
    const t = overlayTimers.get(o);
    if (t) { clearTimeout(t); overlayTimers.delete(o); }
    if (o === id) {
      el.classList.remove('hidden');
      void el.offsetWidth; // 再スタートできるように一旦反映させる (opacity 0 → 1 の遷移)
      el.classList.add('show');
    } else {
      el.classList.remove('show');
      if (!el.classList.contains('hidden')) {
        // うすく消えてから display: none へ (遷中に同じ overlay を again 出したら上の clearTimeout が取り消す)
        overlayTimers.set(o, setTimeout(() => {
          el.classList.add('hidden');
          overlayTimers.delete(o);
        }, 480));
      }
    }
  }
}
function hideAllOverlays() { showOverlay(null); }
function showPlayUI(on) {
  for (const id of ['hud', 'towerbar', 'slotinfo', 'nextwave']) {
    $(id).classList.toggle('hidden', !on);
  }
}

// 知らせ (お金が足りない等): 1.8 秒表示で消える
let toastTimeout = 0;
function showToast(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => el.classList.remove('show'), 1800);
}

// 波の始め・ボスが来た の大きい表示 (第34回): うすく出て (0.5 秒)、はって、うすく消える。
// 新しい表示が来たら前のものは即切りかえ (タイマーは一つだけ持つ)。
let bannerTimer = 0;
function showBanner(main, sub, holdMs, opts = {}) {
  const el = $('banner');
  $('banner-main').textContent = main;
  $('banner-sub').textContent = sub || '';
  // 第126回 (I32・3周目): 波の 進みの 印 — 「波 N / M」の 位置を ひし の 一行で
  // (過ぎた波は 塗り・今の波は 橙に 光る・まだは 薄く)。ボスの 表示には 無い。
  const pips = $('banner-pips');
  if (opts.pips) {
    let html = '';
    for (let i = 1; i <= opts.pips.total; i++) {
      html += `<i class="pip${i < opts.pips.current ? ' done' : i === opts.pips.current ? ' now' : ''}"></i>`;
    }
    pips.innerHTML = html;
    pips.classList.remove('hidden');
  } else {
    pips.innerHTML = '';
    pips.classList.add('hidden');
  }
  // ボスが来た 表示は 变奏 (わずかに 大きな 大きさから 収まる 押印・色も 暖色に 寄る)。
  // 遷移は #banner の 0.5 秒のままで 滑らか (表示は全部滑らか の 決まり)。
  el.classList.toggle('boss', !!opts.boss);
  el.classList.add('show');
  clearTimeout(bannerTimer);
  bannerTimer = setTimeout(() => el.classList.remove('show'), holdMs);
}

// お金が増えた時、お金表示を短く暖色に光らせる (画面全体の点滅ではない・第28回)
function flashMoney() {
  const el = $('hud-money');
  el.classList.remove('gain');
  void el.offsetWidth; // 再スタートできるように一旦外す
  el.classList.add('gain');
}

// 命が減った時、命の表示を短く赤く光らせる (画面全体の点滅ではない)
function flashLives() {
  const el = $('hud-lives');
  el.classList.remove('flash');
  void el.offsetWidth; // 再スタートできるように一旦外す
  el.classList.add('flash');
}

// できない時 (お金が足りない等) の知らせ (第53回): toast + 短い低い 2 音 +
// お金表示の赤い脈動。toast だけでは 見落としやすいので 音と光も 足す。
function denyNotice(msg) {
  showToast(msg);
  Snd.deny();
  const el = $('hud-money');
  el.classList.remove('deny');
  void el.offsetWidth; // 再スタートできるように一旦外す
  el.classList.add('deny');
}

// 命が減った時、命の表示のそばに「-N」を 一瞬 浮かせて 減り方を 見せる (第53回)
function floatLives(n) {
  const el = $('lives-float');
  el.textContent = `-${n}`;
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
}

// innerHTML を「変わった時だけ」セットする (updateHUD は毎フレーム呼ばれる)
const _htmlCache = new Map();
function setHTML(id, html) {
  if (_htmlCache.get(id) === html) return;
  _htmlCache.set(id, html);
  $(id).innerHTML = html;
}

// 塔の板 (第21回): マウスで塔の種を選ぶ。
// - 空の置き場が選ばれていて金が足りれば、クリックした瞬間にその場に置く。
// - そうでなければその種を「かかえる」(もう一度クリックで外す)。かかえている時は
//   空の置き場をクリックするとそこに置ける (範囲の輪と案内も出る)。
function onTowerCardClick(type) {
  if (!isPlayPhase()) return;
  const def = TOWER_DEFS[type];
  if (S.money < def.cost) {
    denyNotice(`お金が足りない (${def.name} ${def.cost} 金)`);
    return;
  }
  if (S.selectedSlot >= 0 && !slots[S.selectedSlot].tower) {
    if (placeTower(S.selectedSlot, type)) { S.pendingType = 0; return; }
  }
  S.pendingType = S.pendingType === type ? 0 : type;
}
for (let t = 1; t <= 4; t++) {
  $('tc' + t).addEventListener('click', () => onTowerCardClick(t));
}

// 塔の板の 暗さの 前-state (第115回): null = まだ 見ていない (最初の updateHUD では
// 脈動を 出さない — タイトルから 始めた瞬間に 4 枚とも 脈動するのを 防ぐ)
const _tcardPrevDim = [null, null, null, null, null];
function updateHUD() {
  if (!isPlayPhase() && S.phase !== 'paused') return;
  $('hud-lives').textContent = S.lives;
  $('hud-lives').classList.toggle('warn', S.lives <= 5);
  // 第67回 (HUD I19・2周目): 命のしたbar (命/命の上限) — のこりが 一目で 読める
  $('hud-livesfill').style.width = `${Math.max(0, Math.min(1, S.lives / S.livesMax)) * 100}%`;
  $('hud-livesfill').classList.toggle('warn', S.lives <= 5);
  // 第99回 (I05 3周目): 命の 低い 危険状態 — 命が 5 以下 (warn と 同じ 閾値) のあいだ
  // 画面の ふちに うすい 赤の ビネットが やわらかく 脈動する (中心は 透明・2.4 秒の
  // ゆっくりな 呼吸 = 点滅の 決まり遵守)。命が 戻らない 減り一方の 数なので、
  // 「あと N 体で 灯台が 落ちる」が HUD の 数字より 先に 体で 分かる。
  $('danger-vignette').classList.toggle('on', S.lives > 0 && S.lives <= 5);
  // 第114回 (I19・3周目): 命が 低いあいだ 命の chip の ふちと 光も 赤く —
  // 数字の warn・bar の warn・画面の ふちの ビネットと 同じ 約束を chip にも 载せる
  $('hud-lives-stat').classList.toggle('danger', S.lives > 0 && S.lives <= 5);
  $('hud-money').textContent = S.money;
  $('hud-wave').textContent = S.phase === 'boss' ? 'ボス' : `${S.wave} / ${S.wavesInStage}`;
  // 第67回: 波のしたbar (波/波の数) — ステージの 進み方が 一目で 読める
  $('hud-wavefill').style.width = `${Math.max(0, Math.min(1, S.wave / S.wavesInStage)) * 100}%`;
  // 第114回: ステージを 「N / 3」に — 全部で 何ステージか が 一目で 読める (STAGES が 答え)
  $('hud-stage').textContent = `${S.stage} / ${STAGES.length}`;
  $('hud-speed').textContent = `${S.speed}×`;
  // 第67回: 2倍速の時は 速さの数字を 橙く 光らせる (状態が 一目で 読める)
  $('hud-speed').classList.toggle('fast', S.speed === 2);
  $('hud-pauser').classList.toggle('hidden', S.phase !== 'paused');
  // 準備の時間の残り (build の間だけ・5 秒以下で warn)
  if (S.phase === 'build') {
    $('hud-prepstat').classList.remove('hidden');
    const t = Math.ceil(S.buildTimer);
    $('hud-prep').textContent = `${t} 秒`;
    $('hud-prep').classList.toggle('warn', t <= 5);
    // 第67回: 準備の時間のしたbar (残り秒/BALANCE.prepTime が しぼむ) —
    // 「早く呼ぶと +N 金」の 残り時間が 数字だけで なく 長さでも 読める
    $('hud-prepfill').style.width = `${Math.max(0, Math.min(1, S.buildTimer / BALANCE.prepTime)) * 100}%`;
    $('hud-prepfill').classList.toggle('warn', t <= 5);
  } else {
    $('hud-prepstat').classList.add('hidden');
  }
  // 選んだ置き場と塔の情報 (種類・段・強くする値段・売る値段)
  const sel = S.selectedSlot >= 0 ? slots[S.selectedSlot] : null;
  $('hud-slot').textContent = S.selectedSlot >= 0 ? `${S.selectedSlot + 1} / ${slots.length}` : '-';
  $('si-empty').classList.toggle('hidden', !!sel);
  $('si-plantower').classList.toggle('hidden', !sel || !!sel.tower);
  $('si-tower').classList.toggle('hidden', !sel || !sel.tower);
  // 塔の板で種を選んでいる時の案内 (第21回)
  const pt = S.pendingType;
  if (sel && !sel.tower) {
    setHTML('si-plantower', pt
      ? `<b style="color:#FFE3BD">${TOWER_DEFS[pt].name}</b> をかかえた<br><span class="si-dim">この置き場をクリックで置く (${TOWER_DEFS[pt].cost} 金)</span>`
      : '空の置き場<br><span class="si-dim">［1］［2］［3］［4］で塔を置く</span>');
  }
  setHTML('si-empty', pt
    ? `［${TOWER_DEFS[pt].name}］をかかえた<br><span class="si-dim">空の置き場をクリックで置く</span>`
    : 'Tab / クリックで選ぶ');
  if (sel && sel.tower) {
    const tw = sel.tower;
    $('si-name').textContent = tw.def.name;
    $('si-level').textContent = `${tw.level}`;
    // 第67回: 塔の icon (種類が 一目で 読める・塔の板の icon と 同じ 絵) と
    // 段の pip (段が 一目で 読める・3本 灯る)
    for (let t = 1; t <= 4; t++) $('si-ic' + t).classList.toggle('hidden', tw.type !== t);
    for (let l = 1; l <= 3; l++) $('si-pip' + l).classList.toggle('on', tw.level >= l);
    // 第114回 (I19・3周目): 塔の 今の 数値 (傷・範囲・毎秒の 撃つ数) を 出す。
    // rate は 撃つ間隔 (秒) なので 回/秒 は 1/rate。数字は towerStats から 直接 (計算は 変えない)。
    const st = tw.stats;
    const fmt1 = (v) => (Math.round(v * 10) / 10).toFixed(1);
    setHTML('si-stats', `傷 <b>${fmt1(st.dmg)}</b> ・ 範囲 <b>${fmt1(st.range)}</b> ・ <b>${fmt1(1 / st.rate)}</b> 回/秒`);
    // 狙い方 (第42回): 今の mode と 切りかえの鍵。
    // 第134回 (I40・3周目): mode ごとに 印の 色と 説明を 足す —
    // 「T を 押すと 何が 変わるか」が 板の中で 初手で 読める。
    const aimMode = tw.aimMode || 'first';
    setHTML('si-aim', `狙い方 <b style="color:${AIM_UI_COLORS[aimMode]}">${AIM_NAMES[aimMode]}</b> <span class="si-dim">［T］で 切りかえ</span><br><span class="si-dim">${AIM_DESCS[aimMode]}</span>`);
    if (tw.level >= 3) {
      $('si-up').textContent = '段 3 (最大段)';
      $('si-up').classList.add('dimline');
    } else {
      const uc = upgradeCost(tw.def, tw.level);
      // 第60回: 強くした時の 伸びを その場で 見せる (段ごとの 範囲・傷・撃つ速さと 種の 部品)。
      // 「U を 押す価値」が 置き場の 板の中で 読める (数字は towerStats から 直接)。
      const nx = towerStats(tw.def, tw.level + 1);
      const rp = Math.round((nx.range / tw.stats.range - 1) * 100);
      const dp = Math.round((nx.dmg / tw.stats.dmg - 1) * 100);
      const fp = Math.round((tw.stats.rate / nx.rate - 1) * 100); // 撃つ速さの 伸び (間隔では ない)
      let extra = '';
      if (nx.chain) extra += ` ・連鎖 +${nx.chain - tw.stats.chain}`;
      if (nx.splash) extra += ` ・爆ぜ +${Math.round((nx.splash / tw.stats.splash - 1) * 100)}%`;
      if (nx.slowDur) extra += ` ・霜 +${Math.round((nx.slowDur / tw.stats.slowDur - 1) * 100)}%`;
      setHTML('si-up', `［U］で強くする ${uc} 金<br><span class="si-dim">範囲 +${rp}% ・傷 +${dp}% ・速さ +${fp}%${extra}</span>`);
      $('si-up').classList.toggle('dimline', S.money < uc);
    }
    $('si-sell').textContent = `［X］で売る ${sellRefund(tw)} 金`;
  }
  // 塔の板: 買えない時は暗く。マウスで選んだ種は橙の輪郭で光らせる (第21回)
  if (S.pendingType > 0 && S.money < TOWER_DEFS[S.pendingType].cost) S.pendingType = 0;
  // 第115回 (塔の板 I20・3周目): 暗いカードの 底に 「あとどれくらいで 置けるか」の
  // 帯 (お金/値段・第114回の HUD chip と 同じ 言葉) と、お金が 値段を 越えた瞬間の
  // 短く 暖色な 脈動 (0.6 秒の 一度きり)。「暗い + あと N 金」だけだと 「どれだけ
  // 足りないか」が 数の 読み取りで しか なく、帯の 長さで 一目で 読めるように。
  // 帯は お金が 足りないあいだだけ (買えれば 消えて カードは きれいなまま)。
  // 脈動は 暗い→買える の 切りかえだけ (最初から 買える カードや 買えなく なった
  // カードでは 出ない・点滅の 決まり遵守)。遊びの計算 (値段・お金・置き方) は 不変。
  for (let t = 1; t <= 4; t++) {
    const cost = TOWER_DEFS[t].cost;
    const dim = S.money < cost;
    $('tc' + t).classList.toggle('dim', dim);
    const bar = $('tb' + t);
    if (dim) {
      bar.classList.remove('hidden');
      $('tb' + t + 'f').style.width = `${Math.max(0, Math.min(1, S.money / cost)) * 100}%`;
    } else if (!bar.classList.contains('hidden')) {
      bar.classList.add('hidden');
    }
    const prev = _tcardPrevDim[t];
    if (prev === true && !dim) {
      const el = $('tc' + t);
      el.classList.remove('afford');
      void el.offsetWidth; // 再スタートできるように一旦反映させる (第34回の overlay と 同じ 言葉)
      el.classList.add('afford');
    }
    _tcardPrevDim[t] = dim;
  }
  $('tc1').classList.toggle('sel', S.pendingType === 1);
  $('tc2').classList.toggle('sel', S.pendingType === 2);
  $('tc3').classList.toggle('sel', S.pendingType === 3);
  $('tc4').classList.toggle('sel', S.pendingType === 4);
  // 第68回 (塔の板 I20・2周目): 暗いカードに 足りない額 を出す —
  // 「暗い」だけでなく「あと N 金で置ける」が 一目で 読める (お金が 増えれば
  // 实时に 消える)。暗くする 条件と pendingType の 解除は 従来どおり (計算は 変えない)。
  for (let t = 1; t <= 4; t++) {
    const need = TOWER_DEFS[t].cost - S.money;
    const es = $('ts' + t);
    if (need > 0) {
      const s = `あと ${need} 金`;
      if (es.textContent !== s) es.textContent = s;
      es.classList.remove('hidden');
    } else if (!es.classList.contains('hidden')) {
      es.classList.add('hidden');
    }
  }
  // 次の波の予告 (build) / 波の残り (wave) / ボスの波 (boss)
  if (S.phase === 'build' && !S.bossPending) {
    // 準備の時間: 次の波の敵の印と およその数を 波の表 (STAGES) から直接作る
    // (第22回: 表が唯一の答え・第35回: 印と数と 空の警告)
    $('hud-next').classList.remove('warn');
    $('hud-next').textContent = '';
    setHTML('wave-preview', wavePreviewHTML(S.wave + 1, stageDef().waves[S.wave]));
    updateWaveBonus(); // 第82回: ボーナスの数字だけ 实时に (HTMLは 変えない)
    $('wave-preview').classList.remove('hidden');
  } else {
    $('wave-preview').classList.add('hidden');
    if (S.phase === 'build' && S.bossPending) {
      // ステージ 3: 10 波終え。N/Space でボスを呼ぶ
      $('hud-next').classList.add('warn');
      $('hud-next').textContent = 'ボスの波 — 雲と石の塊 （N / Space で 呼ぶ）';
    } else if (S.phase === 'wave') {
      $('hud-next').classList.remove('warn');
      // 第143回 (I03・4周目): 波の 名前 (beat) も 出す — 進行中の 戦いに 名前と
      // 正体を 与える (波の 始めの banner と 予告の 見出しの 波の 言葉と 同じ)。
      // 「波 3 進行中 — 鳥の群れ — のこり 12 体」。beat の 無い 波は 従来どおり。
      const wd = stageDef().waves[S.wave - 1];
      const beat = wd && wd.beat ? ` — ${wd.beat} —` : ' —';
      $('hud-next').textContent = `波 ${S.wave} 進行中${beat} のこり ${S.spawnLeft + enemies.length} 体`;
    } else if (S.phase === 'boss') {
      $('hud-next').classList.remove('warn');
      $('hud-next').textContent = '雲と石の塊を たおせ';
    } else {
      $('hud-next').classList.remove('warn');
      $('hud-next').textContent = '-';
    }
  }
  // ボスの体力の帯 (画面上部・RULES: ボスの体力は画面上部の帯)
  const showBossBar = S.phase === 'boss' && boss && boss.alive;
  $('bossbar').classList.toggle('hidden', !showBossBar);
  if (showBossBar) {
    $('bossbar-fill').style.width = `${Math.max(0, 100 * boss.hp / boss.maxHp).toFixed(1)}%`;
    // 型 2 では 帯の 色が hotter になる (めざめた塊が 一目で 分かる・ふちの 赤の 変奏)
    $('bossbar-track').classList.toggle('form2', boss.form === 2);
    setHTML('bossbar-name', boss.form === 1 ? '雲と石の塊' : '雲と石の塊 — めざめた塊');
  }
}

// 置き場の輪の更新
function updateSlotRings(t) {
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i];
    const selected = i === S.selectedSlot;
    // 塔の板で種を選んでいる時は、置ける空の置き場の輪を少し明るく (第21回)
    const placeable = S.pendingType > 0 && !s.tower;
    s.ring.material.opacity = selected ? 0.95 : (s.tower ? 0.12 : (placeable ? 0.55 : 0.3));
    const sc = selected ? 1.15 + Math.sin(t * 5) * 0.08 : 1;
    s.ring.scale.set(sc, sc, 1);
  }
}

// 選んだ置き場の光る輪と、塔の届く範囲の輪 (第14回・第61回: 選びかえの動き)
function updateSelectionVisuals(t = elapsed, raw = 0.016) {
  const show = isPlayPhase() && S.selectedSlot >= 0;
  const sel = show ? slots[S.selectedSlot] : null;
  // 第61回: 選び方が 替わったら 光る輪の pop を やり直す。場所が 跳んだ時は
  // 範囲の輪も 小さく 広げ始める (地面を 滑って 移動しない)。
  if (S.selectedSlot !== lastSelSlot) {
    lastSelSlot = S.selectedSlot;
    selPopT = t;
    if (sel) {
      const tr0 = sel.tower ? sel.tower.stats.range
        : (S.pendingType > 0 ? TOWER_DEFS[S.pendingType].range : 0);
      if (tr0 > 0) rangeCur = tr0 * 0.55;
    }
  }
  if (!sel) {
    selGlow.visible = false;
  } else {
    selGlow.visible = true;
    selGlow.position.set(sel.pos.x, sel.pos.y + 0.05, sel.pos.z);
    // pop の包絡: 0 → 1 を 0.34 秒で (easeOutBack・少しはねる) × 既存の呼吸。
    // 「今ここに いる」が 即表示で なく 立つ 動きとして 読める (点滅の決まりは
    // 0.34 秒の 一度きりの 変化なので 触っていない)。
    const popAge = Math.max(0, t - selPopT);
    let popK = 1;
    if (popAge < 0.34) {
      const bk = popAge / 0.34;
      const c1 = 1.70158, c3 = c1 + 1;
      popK = Math.max(0, 1 + c3 * Math.pow(bk - 1, 3) + c1 * Math.pow(bk - 1, 2));
    }
    const sc = popK * (1 + Math.sin(t * 3.2) * 0.06);
    selGlow.scale.set(sc, sc, 1);
    selGlow.material.opacity = (0.6 + Math.sin(t * 3.2) * 0.18) * Math.min(1, popAge / 0.2);
  }
  // 範囲の輪: 目標の半径は 塔の stats.range か かかえている種の範囲 (第21回)。
  // 半径と 見えを 滑らかに 寄せる (第61回) — 置く/売る/選びかえで 輪が
  // 瞬間移動 せず「広がる」「縮んで 消える」。強くすると 滑らかに 伸びる。
  const tr = sel
    ? (sel.tower ? sel.tower.stats.range : (S.pendingType > 0 ? TOWER_DEFS[S.pendingType].range : 0))
    : 0;
  if (tr > 0) {
    if (rangeCur <= 0.01) rangeCur = tr * 0.55; // 小さく 広げ始める (置く/選ぶ)
    rangeCur += (tr - rangeCur) * Math.min(1, raw * 9);
    rangeFade += (1 - rangeFade) * Math.min(1, raw * 6);
  } else {
    rangeFade += (0 - rangeFade) * Math.min(1, raw * 6);
  }
  if (rangeFade < 0.02 || rangeCur <= 0.01) {
    rangeRing.visible = false;
    return;
  }
  rangeRing.visible = true;
  // 縮んで 消えている間 (tr が 0) は 古い 所のまま 消える (新しい 置き場へ 跳ばない)
  if (tr > 0) rangeRing.position.set(sel.pos.x, sel.pos.y + 0.03, sel.pos.z);
  rangeRing.scale.set(rangeCur, 1, rangeCur);
  rangeRingMat.opacity = (0.42 + Math.sin(t * 2.2) * 0.1) * rangeFade;
  rangeFillMat.opacity = (0.05 + Math.sin(t * 2.2) * 0.015) * rangeFade; // 第108回: 面の うちを わずかに 厚く (帯と 合わせて 範囲が 一続きの 光に 読める)
}

// ねらいの印 (第89回・I40 2周目): 選んだ置き場の塔が 今狙っている敵
// (tw.curTarget・updateTowers が 毎フレーム 書く) に 印を 付ける。
// 敵が 替わったら その所へ snap して 0 から やさしく 立ち上がり (約 0.25 秒)、
// 狙いを 失ったら 約 0.2 秒で 引く (点滅の決まりは 0.3 秒以上の やわらかい変化)。
// 塔の 計算 (pickTarget・撃つ間隔・傷・groundOnly) は 1 個も 変えない — 見せるだけ。
// 第134回 (I40・3周目): 印の 色と 形が 狙い方に 従う — first は 桃橙の輪、
// strong は hotter な 金 + ひし の核、near は 冷たい 青 + 外へ 広がる ping の輪。
// 色は mode を 替えた時 に なめらかに 寄る (即切りかえで ない)。
function updateAimMark(t, raw) {
  let tgt = null;
  let mode = null;
  if (isPlayPhase() && S.selectedSlot >= 0) {
    const sel = slots[S.selectedSlot];
    if (sel && sel.tower) {
      mode = sel.tower.aimMode || 'first';
      if (sel.tower.curTarget && sel.tower.curTarget.alive) tgt = sel.tower.curTarget;
    }
  }
  if (mode) aimMarkMode = mode; // 塔の 無い時は 前の mode の 色のまま (印は 引けている)
  // 色: mode の色へ 滑らかに 寄る (約 0.3 秒で ほぼ 着く)
  aimMarkCol.lerp(AIM_MARK_COLORS[aimMarkMode], Math.min(1, raw * 7));
  aimMarkMat.color.copy(aimMarkCol);
  aimMarkCoreMat.color.copy(aimMarkCol);
  aimMarkPingMat.color.copy(aimMarkCol);
  if (tgt !== aimMarkTgt) {
    aimMarkTgt = tgt;
    if (tgt) aimMarkFade = 0; // 新しい敵: 立ち上がりから (位置は 次の行で snap する)
  }
  if (tgt) {
    aimMarkFade = Math.min(1, aimMarkFade + raw * 4);
    enemyWorldPos(tgt, _v);
    aimMark.position.set(_v.x, _v.y + 0.06, _v.z);
    // 敵の 規模に 合わせて 輪の 大きさを 合わせる (ボスは 大きな輪)
    const base = tgt.boss ? 2.3 : 0.7 + (tgt.scale || 1) * 0.5;
    const sc = base * (1 + Math.sin(t * 3.6) * 0.05);
    aimMark.scale.set(sc, sc, 1);
    // 核と ping の輪も 印に 跟着する (位置と 大きさ)
    aimMarkCore.position.copy(aimMark.position);
    aimMarkCore.scale.set(sc, sc, 1);
    const pingK = sc * (1 + ((t * 0.8) % 1) * 0.62); // 約 1.25 秒ごとに 外へ 広がる
    aimMarkPing.position.copy(aimMark.position);
    aimMarkPing.scale.set(pingK, pingK, 1);
  } else {
    aimMarkFade = Math.max(0, aimMarkFade - raw * 5);
  }
  const show = aimMarkFade > 0.02;
  aimMarkMat.opacity = aimMarkFade * (0.5 + Math.sin(t * 3.6) * 0.12);
  aimMark.visible = show;
  // 核 (strong の時だけ): 輪と 同じ  breathe で 「核が 在る」が 一目で 読める
  aimMarkCoreMat.opacity = aimMarkFade * (0.5 + Math.sin(t * 3.6) * 0.1);
  aimMarkCore.visible = show && aimMarkMode === 'strong';
  // ping の輪 (near の時だけ): 輪のふちから 外へ 広がりながら 消える (測距の sonar)
  const pa = 1 - ((t * 0.8) % 1);
  aimMarkPingMat.opacity = aimMarkFade * pa * pa * 0.42;
  aimMarkPing.visible = show && aimMarkMode === 'near';
}

// ---------- 後ろの世界 (タイトルでも動く) ----------
function updateWorld(t, dt) {
  // 雲の海を流す (土台は模様をずらし、柔らかい層はゆっくり回す)
  seaMat.map.offset.x = t * 0.004;
  seaMat.map.offset.y = t * 0.002;
  // 第142回: 影の 層は 土台と 違う 向きへ ごく ゆっくり (光と 影の 視差)
  updateSeaShadow(t);
  seaLayerLow.rotation.y = t * 0.003; // 第50回: 低い霧の層も ゆっくり 流れる
  seaLayerMid.rotation.y = t * 0.006;
  seaLayerTop.rotation.y = -t * 0.011;
  // 第50回: 層を ゆるく 上下に 動かす (雲の海が 呼吸する)
  seaLayerMid.position.y = -14 + Math.sin(t * 0.07) * 0.5;
  seaLayerTop.position.y = -10 + Math.sin(t * 0.05 + 1.7) * 0.4;
  updateCloudDrift(t); // 第96回: 流れる 雲の カード (海と 島の あいだ)
  updateSeaPuffs(t); // 第138回: 雲の海から 持ち上がる 雲の 天端 (海に 形を 与える)
  // 第78回: 雲の海面上的な 光の 筋と 太陽の 外輪が ごく ゆっくり 呼吸する
  // (点滅の 決まり: 大きく 急変させない — 周期 約 70〜90 秒の うすい 揺れ)
  seaGlint.material.opacity = seaGlintBase + 0.03 * Math.sin(t * 0.09 + 1.3);
  sunHalo.material.opacity = sunHaloBase * (1 + 0.12 * Math.sin(t * 0.07 + 0.4));
  // 第123回: 光の筋が 太陽の 向きに 沿って ごく ゆっくり すべる —
  // 雲の海面上的な 映りが 「動く」 (呼吸と 一緒に 海が 光を 受けなおす)
  if (seaGlintBasePos) {
    const gk = Math.sin(t * 0.045) * 12;
    seaGlint.position.x = seaGlintBasePos.x + seaGlintBasePos.sx * gk;
    seaGlint.position.z = seaGlintBasePos.z + seaGlintBasePos.sz * gk;
  }
  // 第123回: 点の 星は ごく ゆっくり 回って うすく 呼吸 (範囲 0.06〜0.14)
  sunStar.material.rotation = t * 0.011;
  sunStar.material.opacity = 0.10 + 0.04 * Math.sin(t * 0.06 + 2.2);
  // 雲の粒がゆらぐ
  for (const p of puffs) {
    p.grp.position.y = p.baseY + Math.sin(t * 0.5 + p.ph) * 0.6;
    p.grp.rotation.y = t * 0.02 + p.ph;
  }
  // 滝: 模様を上下に流し、下の霧を立ちのぼらせる (タイトルでも動く・マップ A/B 両方)
  // 第124回: 霧の Points の 画素サイズ換算 (sprite の 世界サイズと 同じ 見え方)
  mistMat.uniforms.uScale.value =
    renderer.domElement.height * 0.5 / Math.tan(camera.fov * Math.PI / 360);
  for (const wf of allWaterfalls) {
    wf.tex.offset.y = t * 0.42;
    wf.tex.offset.x = Math.sin(t * 0.5 + wf.ph) * 0.02;
    // 第57回: 2 層めは 速く (違う 速さで 流れる 2 枚が 奥行きを作る)
    wf.tex2.offset.y = t * 0.68;
    wf.tex2.offset.x = Math.sin(t * 0.37 + wf.ph + 2.1) * 0.03;
    // 第124回 (I30): 霧は Points の attribute に 書く (曲線は sprite 版と 同じ)
    const ms = wf.mist;
    if (ms) {
      for (let i = 0; i < wf.mists.length; i++) {
        const m = wf.mists[i];
        m.ph += dt * m.speed;
        if (m.ph >= 1) { m.ph -= 1; resetMist(m, wf.botY); }
        const k = m.ph;
        const idx = ms.base + i;
        // 第149回 (I09・4周目): 池 → **霧の 柱**。上昇 2.4 → 5.6 (雲の 層 −10/−14 と
        // 島底の あいだまで 立ちのぼり 「水が 霧に なる」が 縦に 読める) + 粒が
        // 育ちながら 外へ 広がる (drift = 滝の 外側 + ランダム向き・k² で 上に 行くほど)
        // + 大きさの 伸び 1.05 → 1.7 (立ちのぼって 溶ける 霧)。alpha の 頂は
        // 0.46 → 0.42 — 柱が 高く 厚くなった ぶん 粒ごとに うすく (白く 固まらない)。
        const spread = k * k * 1.15;
        ms.pos[idx * 3] = wf.cx + wf.dx * wf.r * 0.98 + m.ox + Math.sin(t * 0.4 + m.ph * 6) * 0.3
          + (wf.dx * 0.9 + m.ax * 0.7) * spread;
        ms.pos[idx * 3 + 1] = m.baseY + k * 5.6;
        ms.pos[idx * 3 + 2] = wf.cz + wf.dz * wf.r * 0.98 + m.oz
          + (wf.dz * 0.9 + m.az * 0.7) * spread;
        ms.siz[idx] = m.base * (0.5 + k * 1.7);
        // 第92回: 0.30 → 0.42 (冷たい 白の 霧を 雲の海から 引きはがす)。
        // 第103回: 0.42 → 0.46 (粒が 12 に なって 池が 厚いので 少しだけ 濃く)
        // 第149回: 0.46 → 0.42 (柱に なって 粒が 多いので 頂を うすく)
        ms.alp[idx] = Math.sin(k * Math.PI) * 0.42;
      }
      ms.geo.attributes.position.needsUpdate = true;
      ms.geo.attributes.aSize.needsUpdate = true;
      ms.geo.attributes.aAlpha.needsUpdate = true;
    }
  }
  // 滝の飛沫 (第57回): 落ちる粒が 下で 霧になる (マップごとの Points・見えない地図は 描かれない)
  updateSpray(sprayA, t, dt);
  updateSpray(sprayB, t, dt);
  updateSpray(sprayC, t, dt);
  // 遠景の島の滝: 共有の模様を上下に流す (第30回・霧の sprite は無いので模様だけ)
  farWfTex.offset.y = t * 0.30;
  // 雲の柱: ゆっくりゆらぎながら回る (第30回)
  // 第123回: 上下の ゆらぎを ゆっくり 大きく + 呼吸 (柱が 海から 「育って」 膨らむ)
  for (const c of cloudColumns) {
    c.mesh.position.y = Math.sin(t * 0.15 + c.ph) * 0.9;
    c.mesh.rotation.y = t * 0.012 + c.ph;
    const br = 1 + Math.sin(t * 0.11 + c.ph * 1.7) * 0.045;
    c.mesh.scale.set(br, 1 + Math.sin(t * 0.09 + c.ph) * 0.03, br);
  }
  // 鳥の群れ: 空をゆっくり横切る (第30回・飾り)
  updateFlock(t);
  // 灯台: 回る光 (横の筋 + 雲の海へ下りる探光)・光る面・命が減ると光が弱まり赤いふちが脈動
  beamPivot.rotation.y = t * 0.5;
  searchPivot.rotation.y = 1.2 - t * 0.32;
  // 第70回: 探光の 腕が ゆっくり 上下に 揺れる (雲の海上的な 光の ためりが 流れ、筋が「走って」照らす)
  for (let i = 0; i < lhSearchArms.length; i++) {
    lhSearchArms[i].rotation.z = -0.7 + Math.sin(t * 0.21 + i * Math.PI) * 0.1;
  }
  lighthouseHit = Math.max(0, lighthouseHit - dt);
  // 攻められた後の包絡: 0.3 秒かけて上がり・0.6 秒かけて下がる (点滅の決まり: 大きく急変させない)
  let lhEnv = 0;
  if (lighthouseHit > 0) {
    const el = LH_HURT_DUR - lighthouseHit;
    lhEnv = Math.min(1, el / 0.3, lighthouseHit / 0.6);
  }
  // 勝ちの光 (第38回): 灯台の光が 大きく広がる。
  // 包絡は 0.8 秒かけて上がり・ゆっくり下がる (点滅の決まり: 0.3 秒以上の包絡・画面全体の急変ではない)。
  // 結果の画面 (phase victory) では やわらかく明るいまま保つ (0.35 の床)。
  let vEnv = 0;
  if (S.phase === 'victory') vEnv = 0.35;
  if (victoryFx) {
    victoryFx.t += dt;
    const vt = victoryFx.t;
    const swell = Math.min(1, vt / 0.8) * Math.max(0, 1 - Math.max(0, vt - 2.0) / 4.0);
    vEnv += swell;
    victoryFxGrp.visible = true;
    // 広がる光の粒 (顶上から 雲の海へ 大きく広がり うすくなる)
    const gk = Math.min(1, vt / 5.0);
    const gs = 6 + gk * 100;
    victoryGlow.scale.set(gs, gs, 1);
    victoryGlowMat.opacity = 0.45 * Math.min(1, vt / 0.8) * Math.max(0, 1 - gk);
    // 広がる輪 3 つ (0.9 秒ずつ ずらして 雲の海へ 輪が走る。3つ目 は 大きく ゆっくり)
    for (let i = 0; i < victoryRings.length; i++) {
      const def = victoryRings[i].userData.def;
      const rt = vt - def.delay;
      const ring = victoryRings[i];
      if (rt <= 0) { ring.material.opacity = 0; continue; }
      const rk = Math.min(1, rt / def.dur);
      const rr = 2 + rk * def.maxR;
      ring.scale.set(rr, rr, 1);
      ring.material.opacity = def.peak * Math.min(1, rt / 0.5) * (1 - rk) * (1 - rk);
    }
    // 雲の海の 光の輪 (第91回): 0.6 秒遅れて 始まり、6.0 秒かけて 半径 150 まで 走って 収束
    //   (包絡は 0.6 秒の 立ち上がり + (1−sk)² の 減衰 — 点滅の 決まり遵守)
    const st = vt - 0.6;
    if (st > 0 && st < 6.0) {
      victorySeaRing.visible = true;
      const sk = st / 6.0;
      const sr = 4 + sk * 146;
      victorySeaRing.scale.set(sr, sr, 1);
      victorySeaMat.opacity = 0.26 * Math.min(1, st / 0.6) * (1 - sk) * (1 - sk);
    } else if (victorySeaRing.visible) {
      victorySeaRing.visible = false;
      victorySeaMat.opacity = 0;
    }
    // 残響の輪 (第136回): 1.7 秒遅れて 始まり、5.0 秒かけて 半径 ~100 まで (小さく うすい —
    //   第一个より 常に うすい まま 引く)
    const st2 = vt - 1.7;
    if (st2 > 0 && st2 < 5.0) {
      victorySeaRing2.visible = true;
      const sk2 = st2 / 5.0;
      const sr2 = 4 + sk2 * 96;
      victorySeaRing2.scale.set(sr2, sr2, 1);
      victorySeaMat2.opacity = 0.15 * Math.min(1, st2 / 0.6) * (1 - sk2) * (1 - sk2);
    } else if (victorySeaRing2.visible) {
      victorySeaRing2.visible = false;
      victorySeaMat2.opacity = 0;
    }
    if (vt >= 7.0) hideVictoryFx(); // 収束したら 隠す (結果の画面では vEnv の 床だけ残る)
    // 立ちのぼる光の粒 (回 44): 最初の 5 秒だけ、灯台の顶上から 暖かい光が 雲の海へ 立ちのぼる
    if (vt < 5.0 && Math.random() < dt * 16) {
      const lp = lighthouse.position;
      const a = Math.random() * Math.PI * 2;
      const r = Math.random() * 1.5;
      addParticle(lp.x + Math.cos(a) * r, lp.y + 9.6 + Math.random() * 1.4, lp.z + Math.sin(a) * r,
        Math.cos(a) * 0.35, 2.0 + Math.random() * 2.4, Math.sin(a) * 0.35,
        1.5 + Math.random() * 1.3, 1.25, 0.95, 0.68, 0.5, 0.35);
    }
  }
  const pulse = 2.5 + Math.sin(t * 1.4) * 0.5;
  for (const c of lighthouseCrystals) c.material.emissiveIntensity = pulse * (1 - 0.55 * lhEnv) * (1 + 0.7 * vEnv);
  for (const m of lighthouseGlowMats) {
    m.emissiveIntensity = m.userData.baseGlow * (1 - 0.5 * lhEnv) * (1 + 0.12 * Math.sin(t * 1.7 + m.userData.baseGlow)) * (1 + 0.5 * vEnv);
  }
  if (lhBeamMat) lhBeamMat.opacity = 0.4 * (1 - 0.6 * lhEnv) * (0.88 + 0.12 * Math.sin(t * 0.9)) * (1 + 1.1 * vEnv);
  if (lhSearchMat) lhSearchMat.opacity = 0.34 * (1 - 0.6 * lhEnv) * (1 + 0.8 * vEnv);
  if (lhColumnMat) lhColumnMat.opacity = 0.22 * (1 - 0.7 * lhEnv) * (1 + 1.2 * vEnv);
  if (lighthouseLamp) lighthouseLamp.intensity = 30 * (1 - 0.65 * lhEnv) * (1 + 0.08 * Math.sin(t * 1.4)) * (1 + 0.9 * vEnv);
  if (lhRim) {
    const on = lhEnv > 0.01;
    lhRim.visible = on;
    // 赤いふち: 1.1 Hz のなめらかな脈動 (1 秒に 3 回よりゆっくり・画面全体の点滅ではない)
    if (on) lhRimMat.opacity = lhEnv * (0.16 + 0.34 * (0.5 + 0.5 * Math.sin(t * Math.PI * 2 * 1.1)));
  }
  // 第70回: 攻められた時、光の筋・はく・点の光が 暖色から 赤へ 寄る (光が弱まり ふちが 赤く光る、を 色でも 同じ言葉で)
  // 包絡は lhEnv のまま (0.3 秒の上がり・0.6 秒の下がり・点滅の決まり遵守)
  if (lhBeamMat) lhBeamMat.color.copy(LH_WARM).lerp(LH_RED, 0.65 * lhEnv);
  if (lhSearchMat) lhSearchMat.color.copy(LH_WARM).lerp(LH_RED, 0.65 * lhEnv);
  if (lhColumnMat) lhColumnMat.color.copy(LH_WARM).lerp(LH_RED, 0.65 * lhEnv);
  if (lighthouseLamp) lighthouseLamp.color.copy(LH_LAMP_WARM).lerp(LH_RED, 0.6 * lhEnv);
  if (lhHaloMat) {
    // はく: 通常は ゆるく 呼吸 (0.26〜0.32)・攻められたら 弱まり 赤く・勝ちでは 大きく 開く
    lhHaloMat.opacity = (0.26 + 0.06 * Math.sin(t * 1.4)) * (1 - 0.55 * lhEnv) * (1 + 0.9 * vEnv);
    lhHaloMat.color.copy(LH_WARM).lerp(LH_RED, 0.7 * lhEnv);
  }
  // 第117回 (I22): 探光の 池が 海面で 光る — 池は 筋の 海との 交わりに 追う。
  //   腕の 向き (searchPivot の y 回り + 腕の z 回り) から 交わり まで の 長さを 出し、
  //   海面 (LH_SEA_Y) に 座る horizontal の 面に 置く (雲の海を 照らす 光の 溜まり)。
  const lhOriginY = lighthouse.position.y + 10.6;
  for (let i = 0; i < lhSeaPools.length; i++) {
    const ry = searchPivot.rotation.y + (i === 1 ? Math.PI : 0);
    const rz = lhSearchArms[i].rotation.z;
    const sy = Math.sin(rz); // 下向き (負)
    const s = (LH_SEA_Y - lhOriginY) / sy;
    const cx = Math.cos(rz) * s;
    lhSeaPools[i].position.set(
      lighthouse.position.x + cx * Math.cos(ry),
      LH_SEA_Y,
      lighthouse.position.z - cx * Math.sin(ry));
  }
  if (lhSeaPoolMat) {
    // 池も 光の 言葉を 従う: 攻められたら 弱まり 赤く・勝ちでは 開く・通常は ゆるく 呼吸
    lhSeaPoolMat.opacity = 0.28 * (1 - 0.6 * lhEnv) * (1 + 0.8 * vEnv) * (0.9 + 0.1 * Math.sin(t * 0.8));
    lhSeaPoolMat.color.copy(LH_WARM).lerp(LH_RED, 0.65 * lhEnv);
  }
  // 門の光 (ボスの登場・最後の波であふれる — 回 44。包絡は 0.4 秒以上)
  const gsEnv = updateSceneFx(t);
  // 最後の波の群れ (第91回): ゴーレム波の 湧きが 続いている間、門が 「煮立つ」
  //   (0.8 秒の 立ち上がり・1.2 秒の 下がり・0.2 Hz の 呼吸 — 点滅の 決まり遵守)
  const wdef = S.wave >= 1 && S.wave <= stageDef().waves.length ? stageDef().waves[S.wave - 1] : null;
  const swarmOn = S.phase === 'wave' && wdef && wdef.golem && (S.spawnLeft > 0 || S.golemLeft > 0);
  gateSwarm = Math.max(0, Math.min(1, gateSwarm + (swarmOn ? dt / 0.8 : -dt / 1.2)));
  gate.children[1].material.emissiveIntensity = 2.0 + Math.sin(t * 2.2) * 0.4 + gsEnv * 2.8 + gateSwarm * (0.85 + 0.35 * Math.sin(t * 1.25));
  // 門が 煮立っている間、暖色の 火の粉が ゆっくり 立ちのぼる (第136回) — 「門が まだ 出している」が
  //   動きでも 伝わる。色は ブルームの 閾値 1.0 を 超えない (光らない 火の粉)。粒は 使い回しの プールから。
  if (gateSwarm > 0.25 && Math.random() < dt * 7 * gateSwarm) {
    const gp = gate.position;
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * 1.1;
    addParticle(gp.x + Math.cos(a) * r, gp.y + 0.3 + Math.random() * 0.9, gp.z + Math.sin(a) * r,
      Math.cos(a) * 0.22, 0.9 + Math.random() * 1.1, Math.sin(a) * 0.22,
      1.1 + Math.random() * 0.6, 0.95, 0.76, 0.56, 0.12, 0.5);
  }
  // 道の灯もゆっくり明滅 (ブルームでちいさく光る)
  matLampGlow.emissiveIntensity = 2.3 + Math.sin(t * 1.7) * 0.4;
}

// ---------- 点検の口 ----------
function enemiesOnScreenCount() {
  let n = 0;
  for (const e of enemies) {
    if (!e.alive) continue;
    enemyWorldPos(e, _v);
    _v.project(camera);
    if (_v.x >= -1 && _v.x <= 1 && _v.y >= -1 && _v.y <= 1 && _v.z < 1) n++;
  }
  return n;
}

window.__game = {
  renderer, scene, camera,
  getState() {
    return {
      phase: S.phase,
      stage: S.stage,
      wave: S.wave,
      wavesInStage: S.wavesInStage,
      lives: S.lives,
      livesMax: S.livesMax,
      money: S.money,
      towers: towers.map((tw) => ({ slot: tw.slot, type: tw.type, level: tw.level, aim: tw.aimMode || 'first' })),
      towerCount: towers.length,
      slotCount: slots.length,
      selectedSlot: S.selectedSlot,
      enemiesAlive: enemies.filter((e) => e.alive).length,
      enemiesOnScreen: enemiesOnScreenCount(),
      enemyKinds: [...S.kindsSeen],
      kills: S.kills,
      leaked: S.leaked,
      projectiles: bullets.length,
      bossHp: boss ? boss.hp : null,
      bossHpMax: boss ? boss.maxHp : null,
      bossForm: boss ? boss.form : 0,
      bossPending: S.bossPending,
      speed: S.speed,
      timeSec: S.timeSec,
    };
  },
  debug: {
    invincible(on) { S.invincible = !!on; },
    bench(n) {
      if (!isPlayPhase()) return;
      const alive = enemies.filter((e) => e.alive).length;
      const need = Math.max(0, n - alive);
      for (let i = 0; i < need; i++) {
        spawnEnemy(Math.random() * pathTotal * 0.85);
      }
    },
  },
};

// ---------- 後処理 ----------
// 第55回 (I07・2周目): composer に 4x MSAA の RT を 渡して 縁を ならした。
// 第56回: 点検 (headless・ソフトウェア描画) の fps が 44.3 (bench 44.9) に 落ちて
// 重さの 目安 (敵 100 体で 55 fps 以上) を 割った。原因は MSAA の 4 倍の
// 解像と 解決 (ソフトウェア描画では 画面全体が 4 倍の 帯域を 使う)。samples 2
// でも 55 を 割る 見込みなので **MSAA は 外す** (縁は FXAA が 仕上げます)。
// HalfFloat の RT は 残す (ブルームが HDR の 値を 読むため)。点検の fps が
// 60 に 戻って 余裕が 見えた回に samples 2 を 検討する 場所として 覚えておく。
const composerRT = new THREE.WebGLRenderTarget(
  Math.max(1, Math.floor(window.innerWidth * renderer.getPixelRatio())),
  Math.max(1, Math.floor(window.innerHeight * renderer.getPixelRatio())),
  { type: THREE.HalfFloatType },
);
const composer = new EffectComposer(renderer, composerRT);
composer.setSize(window.innerWidth, window.innerHeight); // _width/_height を CSS 像素に 揃える
composer.addPass(new RenderPass(scene, camera));
// 閾値 1.0 = 1 を超える HDR の発光体 (水晶・灯・弾・口の光) だけが光る。
// 雲の海や空 (線形値 ~0.8) は光らず、画面が霞まない。
// 第55回: 強さ 0.85→1.0・半径 0.55→0.8 で halo を 広くて やわらかく。
// 灯台・道の灯・塔の先の光・弾の 光が 一目で分かる。白飛びには 余裕が ある
// (点検の 235 以上の画素 0.35% < 10%・明るさの平均 195 ≧ 40)。
// 第101回: 半径 0.8→0.9 で haloを もう一段 広くて やわらかく (強さと 閾値は そのまま —
// 光る物だけが 光る 決まりと 白飛びの 余裕を 壊さない)。灯や 塔の先の はく (第101回)
// と 合わせて 遊ぶ 距離でも 光が 読める。
// 第147回 (I07・4周目): 強さと 半径を SKY_PALETTES の 表から 読む (表が 唯一の 答え)。
// 初期値は pal0 (夜明け) と 同じで、applySky が ステージの 切りかえで 差し替える —
// 宵は 一段 強くて 広い halo (暗い 空で 灯が 灯台の 光として 開く)、昼の終わりし
// め (明るい 場面で 光が 霞に 溶けない)。閾値 1.0 は 全 ステージ 共通 (光る物だけ
// が 光る)。AA は FXAA のまま — SMAA は 第56回の MSAA と 同じ Software 描画での
// 帯域の 穴に 落ちる 恐れが あるため 点検の fps を 壊さない 方へ 倒した。
const bloom = new UnrealBloomPass(
  new THREE.Vector2(window.innerWidth, window.innerHeight),
  SKY_PALETTES[0].bloomStrength, SKY_PALETTES[0].bloomRadius, 1.0,
);
composer.addPass(bloom);
composer.addPass(new OutputPass());
const fxaa = new FXAAPass();
composer.addPass(fxaa);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
});

// ---------- メインループ ----------
const clock = new THREE.Clock();
let elapsed = 0;

// 1 ステップ分のシミュレーション (2倍速でも同じ間隔 h で呼ぶ。frame から stepSim を使う)
function stepSim(h, elapsed) {
  updateWaveFlow(h);
  updateEnemies(h);
  updateBoss(h, elapsed);
  updateTowers(h);
  updateBullets(h);
  updateMuzzleFlashes(h);
  updateBlastRings(h);
  updateBlastScorches(h);
  updateBlastFlashes(h);
  updateFrostRings(h);
  updateUpgradePillars(h);
  updateFxQueue(h);
  updateBolts(h);
  updateArcNodes(h);
  updateTrails(h);
  updateParticles(h);
  updateDebris(h);
  updateMoneyMarks(h);
}

function frame() {
  requestAnimationFrame(frame);
  const raw = Math.min(clock.getDelta(), 0.05);
  const playing = isPlayPhase();
  const dt = (playing || S.phase === 'intro') ? raw * S.speed : 0;
  if (playing) S.timeSec += raw * S.speed;
  elapsed += raw;

  updateCamera(raw);
  updateWorld(elapsed, raw);

  if (dt > 0) {
    // 2倍速でも 1 ステップを 0.05 秒以内に分けて進める (第29回):
    // 1 ステップの移動量が 1 倍のときと同じなので、弾の当たりが抜けないし
    // 敵の進み方も 1 倍と変わらない (道からはずれない・当たり抜けが起きない)。
    const steps = Math.max(1, Math.ceil(dt / 0.05));
    const h = dt / steps;
    for (let k = 0; k < steps; k++) stepSim(h, elapsed);
  }
  updateEnemyInstances(elapsed);
  updateFrostMarks(elapsed); // 遅くなった敵の 霜の印 (第58回)
  updateSlotRings(elapsed);
  updateSelectionVisuals(elapsed, raw);
  updateAimMark(elapsed, raw); // ねらいの印 (第89回)
  updateHUD();
  Mus.sync(S.phase, S.stage); // 音楽は phase に 従う (第40回)
  Mus.tick();                 // 音楽の 音符を 先回りして スケジュール

  composer.render();
}

showOverlay('ov-title');
// タイトルの「あそびかた」入り口 (第37回・第43回で 中身と閉じ方を 充実)。
// ボタンはクリックを受けてもゲームは始めない (パネルは pointer-events: auto なので、
// ここをクリックしても canvas へ届かない)。Enter / Esc / パネルほかのクリックで 閉じる。
// 第141回: クリックの あとも focus を 手放す — ボタンに focus が 残ると
// 後の キー (Enter/Space) が 既定の click 再活性に なり得る (keydown 側の
// preventDefault と 合わせて 二重の 保険)。Tab は 全局で preventDefault されるので
// キーボードでは 元々 ボタンに 行けない — focus は マウスクリックの 時だけ 来る。
$('howto-btn').addEventListener('click', (ev) => { ev.currentTarget.blur(); setHowto(!howtoOpen); });
// 第90回: panel の 中の「とじる」ボタン (Enter / Esc と 同じ 閉じ方)
$('howto-close').addEventListener('click', (ev) => { ev.currentTarget.blur(); setHowto(false); });
// パネルの中で ホイールを回しても カメラが 寄らないように  HERE で 止める
// (カメラの wheel リスナーは window にある)。
$('howto').addEventListener('wheel', (ev) => ev.stopPropagation(), { passive: true });
// 第135回: 底まで 読んだら ▼ の 案内を 隠す (sticky の 帯は end で うすくなる)
$('howto').addEventListener('scroll', () => {
  const el = $('howto');
  el.classList.toggle('end', el.scrollTop + el.clientHeight >= el.scrollHeight - 6);
}, { passive: true });
frame();
