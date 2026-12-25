// 糸車峠のツムギ - main.js (回1: 土台)
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FXAAPass } from 'three/addons/postprocessing/FXAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// ---------- 色 (NOTES.md の5色) ----------
const COL = {
  sunset: 0xff8c42,   // 夕烧き橙
  indigo: 0x2e2a5c,   // 藍州
  gold:   0xffd166,   // 金糸
  asagi:  0xf2e5cf,   // 麻の白
  moegi:  0x7a8450,   // 萌黄茶
};

// ---------- 基本 ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xd98a5f, 28, 120); // 中景 (小屋・糸車) に少しだけ霞

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 400);
camera.position.set(4, 2.6, 15);

// ---------- 後処理: Render → Bloom(光る物だけ) → Output → ヴィネット → FXAA ----------
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.55, 0.5, 0.85);
composer.addPass(bloom);
composer.addPass(new OutputPass());
// 夕方のヴィネット: 四隅をわずかに落とす (OutputPass の後の sRGB 空間で乗算)。
// 視線を画面の中心へ集め、端の白っぽさを抑える。corner で 0.84 だけ。
const gradePass = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uVig: { value: 0.16 } },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tDiffuse; uniform float uVig;
    varying vec2 vUv;
    void main() {
      vec4 c = texture2D(tDiffuse, vUv);
      vec2 d = vUv - 0.5;
      c.rgb *= 1.0 - uVig * dot(d, d) * 2.0;
      gl_FragColor = c;
    }`,
});
composer.addPass(gradePass);
const fxaa = new FXAAPass();
fxaa.setSize(window.innerWidth, window.innerHeight);
composer.addPass(fxaa);

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  composer.setSize(window.innerWidth, window.innerHeight);
  fxaa.setSize(window.innerWidth, window.innerHeight);
});

// ---------- WebAudio: 効果音と曲 (回20・I17) ----------
// 外の音源は使わない (RULES)。すべて合成。最初のユーザー操作でアンロックし、
// 音響バス (SFX/曲) → コンプレッサー → マスター で大きさを揃える。
// 失敗してもゲームを壊さないよう、すべて try/catch と state チェックを通す。
const AudioFX = (() => {
  let ctx = null, sfxBus = null, musicBus = null, noiseBuf = null;
  let musicTimer = null, musicWanted = false, musicMuted = false, nextT = 0, seqStep = 0;
  const lastPlay = {};

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18; comp.knee.value = 22; comp.ratio.value = 5;
      comp.attack.value = 0.004; comp.release.value = 0.16;
      const master = ctx.createGain(); master.gain.value = 0.5;
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9;
      musicBus = ctx.createGain(); musicBus.gain.value = 0.0;
      sfxBus.connect(comp); musicBus.connect(comp);
      comp.connect(master); master.connect(ctx.destination);
      noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const d = noiseBuf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { ctx = null; }
    return ctx;
  }
  function ready() { return ctx && ctx.state === 'running'; }
  // 効果音の共通がけ: 未アンロック/停止中は無音。例外は飲み込む (console を汚さない)。
  function guard(name, minGap, fn) {
    return (...a) => {
      try {
        if (!ready()) return;
        const now = ctx.currentTime;
        if (lastPlay[name] !== undefined && now - lastPlay[name] < minGap) return;
        lastPlay[name] = now;
        fn(now, ...a);
      } catch (e) {}
    };
  }

  // --- 合成の道具 ---
  function tone(type, f0, f1, t, dur, gain, attack = 0.01) {
    const o = ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(Math.max(1, f0), t);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t); o.stop(t + dur + 0.05);
  }
  function noiseHit(t, dur, gain, fType, f0, f1, q = 1) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = fType; f.Q.value = q;
    f.frequency.setValueAtTime(Math.max(20, f0), t);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(sfxBus);
    s.start(t); s.stop(t + dur + 0.05);
  }
  // 鐘/琴のような澄んだ音 (取る・クリアに使う)
  function bell(freq, t, gain, dur = 0.4) {
    const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2.76; // 玻璃感のある倍音
    const g = ctx.createGain(), g2 = ctx.createGain();
    g2.gain.value = 0.18;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g2.gain.setValueAtTime(0.0001, t);
    g2.gain.exponentialRampToValueAtTime(gain * 0.5, t + 0.008);
    g2.gain.exponentialRampToValueAtTime(0.0001, t + dur * 0.5);
    o.connect(g); o2.connect(g2); g2.connect(g); g.connect(sfxBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }

  // --- 効果音 (ART.md の項目: 跳ぶ・鞭・当たる・取る・やられる・ボス・クリア) ---
  const jump = guard('jump', 0.05, (t) => {
    tone('sine', 300, 540, t, 0.14, 0.4);
    noiseHit(t, 0.07, 0.1, 'highpass', 1800, 3200);
  });
  const jump2 = guard('jump2', 0.05, (t) => {
    tone('sine', 420, 780, t, 0.16, 0.4);
    // 凧の布がはたたく: 短い風音のゆらぎ
    noiseHit(t + 0.02, 0.2, 0.14, 'bandpass', 900, 1600, 2);
  });
  const whip = guard('whip', 0.05, (t, strong) => {
    // 糸が空を裂る: 帯域ノイズが下から上へ抜ける
    noiseHit(t, strong ? 0.24 : 0.16, strong ? 0.5 : 0.38, 'bandpass', strong ? 500 : 700, strong ? 3200 : 2600, 3);
    if (strong) tone('triangle', 220, 110, t, 0.2, 0.25);
  });
  const hit = guard('hit', 0.04, (t) => {
    // 当たる: 低いドスン + 乾いたclick (複数同時に当たっても重ならない)
    tone('sine', 190, 65, t, 0.13, 0.6);
    noiseHit(t, 0.05, 0.22, 'highpass', 2500, 4000);
  });
  const pickup = guard('pickup', 0.05, (t) => {
    // 取る: 金の糸巻き — 琴の2音 (A5 → D5 の上へ)
    bell(880.0, t, 0.32, 0.3);
    bell(1174.66, t + 0.09, 0.3, 0.35);
  });
  const hurt = guard('hurt', 0.1, (t) => {
    // やられる: 糸が切れるような低い擦れ + ドスン
    tone('sawtooth', 210, 95, t, 0.24, 0.3);
    tone('sine', 150, 60, t, 0.18, 0.5);
    noiseHit(t, 0.12, 0.18, 'lowpass', 900, 300);
  });
  const fall = guard('fall', 0.2, (t) => {
    tone('sine', 620, 170, t, 0.5, 0.22, 0.02);
  });
  const bossStart = guard('bossStart', 0.5, (t) => {
    // ボス開始: 機の低いうなり + 不協和の霞
    tone('sine', 95, 42, t, 0.9, 0.7, 0.02);
    tone('sawtooth', 110, 108, t + 0.05, 0.7, 0.12, 0.05);
    tone('sawtooth', 116.5, 114, t + 0.05, 0.7, 0.12, 0.05);
    noiseHit(t, 0.6, 0.2, 'lowpass', 500, 150);
  });
  const bossPhase = guard('bossPhase', 0.3, (t) => {
    // 段の変わり目: 梁が軋む低音 + 締まる糸の上行ぎ
    tone('sine', 80, 48, t, 0.6, 0.6, 0.02);
    noiseHit(t, 0.45, 0.25, 'bandpass', 260, 900, 4);
    tone('triangle', 220, 330, t + 0.1, 0.35, 0.2);
  });
  const bossDown = guard('bossDown', 0.5, (t) => {
    // ボス撃破: 機がほどける (糸のざわざわが下へ沈む)
    noiseHit(t, 1.0, 0.4, 'bandpass', 2400, 180, 2);
    tone('sine', 120, 40, t + 0.15, 0.9, 0.5, 0.03);
  });
  const clear = guard('clear', 0.5, (t) => {
    // クリア: 頂の風 — 琴の上行き (A4 D5 E5 A5) + 低い余韻
    const seq = [440.0, 587.33, 659.26, 880.0];
    seq.forEach((f, i) => bell(f, t + i * 0.13, 0.34, 0.55));
    tone('sine', 220, 220, t, 0.9, 0.16, 0.05);
  });
  const over = guard('over', 0.5, (t) => {
    // 負け: 糸がほどけて遠ざかる (下行き3音)
    bell(659.26, t, 0.26, 0.5);
    bell(466.16, t + 0.28, 0.24, 0.55);
    bell(293.66, t + 0.58, 0.26, 0.8);
  });

  // --- 曲: 「峠の糸」 (オリジナルの短い曲。都節音階の8小節ループ) ---
  // 既存の曲に似せないため、メロディは自分で書いた (miyako-bushi: A Bb D E F)。
  const BPM = 96, STEP = 60 / BPM / 2; // 8分音符 ≈ 0.3125秒
  const F = { A3: 220.0, Bb3: 233.08, D4: 293.66, E4: 329.63, F4: 349.23, A4: 440.0, Bb4: 466.16, D5: 587.33, E5: 659.26, F5: 698.46, A5: 880.0 };
  const BASS = { A2: 110.0, Bb2: 116.54, F2: 87.31, E2: 82.41 };
  const MELODY = [
    // 小節1        2          3          4
    F.A4, null, F.D5, null, F.E5, null, F.F5, null,
    F.E5, null, F.D5, null, F.A4, null, null, null,
    // 5〜8
    F.Bb4, null, F.D5, null, F.F5, null, F.A5, null,
    F.F5, null, F.E5, null, F.D5, null, null, null,
    F.A5, null, F.F5, null, F.E5, null, F.D5, null,
    F.E5, null, F.F5, null, F.E5, null, F.D5, null,
    F.F5, null, F.E5, null, F.D5, null, F.E5, null,
    F.D5, null, F.A4, null, null, null, null, null,
  ];
  const BASSLINE = [BASS.A2, BASS.A2, BASS.Bb2, BASS.Bb2, BASS.A2, BASS.F2, BASS.E2, BASS.A2];

  function pluck(freq, t, gain, dur) {
    // 琴はじき: 三角波+倍音、低域が閉じる包絡
    const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = freq;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = freq * 2;
    const g2 = ctx.createGain(); g2.gain.value = 0.22;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 1.2;
    f.frequency.setValueAtTime(freq * 6, t);
    f.frequency.exponentialRampToValueAtTime(Math.max(240, freq * 1.6), t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(f); o2.connect(g2); g2.connect(f); f.connect(g); g.connect(musicBus);
    o.start(t); o2.start(t); o.stop(t + dur + 0.05); o2.stop(t + dur + 0.05);
  }
  function tick(t, gain) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 6000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    s.connect(f); f.connect(g); g.connect(musicBus);
    s.start(t); s.stop(t + 0.1);
  }
  function thump(t, gain) {
    const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(300, t);
    f.frequency.exponentialRampToValueAtTime(90, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
    s.connect(f); f.connect(g); g.connect(musicBus);
    s.start(t); s.stop(t + 0.3);
  }

  function playStep(step, t) {
    const m = MELODY[step];
    if (m !== null && m !== undefined) pluck(m, t, 0.5, 0.34);
    if (step % 8 === 0) {
      const b = BASSLINE[(step / 8) % 8];
      pluck(b, t, 0.42, 0.5);
      thump(t, 0.3);
    }
    if (step % 2 === 0) tick(t, step % 8 === 4 ? 0.09 : 0.055);
  }
  function schedule() {
    try {
      if (!ctx) return;
      if (ctx.state !== 'running') { nextT = ctx.currentTime + 0.05; return; }
      if (!musicTimer) return;
      while (nextT < ctx.currentTime + 0.18) {
        playStep(seqStep, nextT);
        seqStep = (seqStep + 1) % 64;
        nextT += STEP;
      }
    } catch (e) {}
  }
  function music(on) {
    musicWanted = on;
    if (!on) musicMuted = true; // 負け/クリア後は、次の startGame まで曲を戻さない
    try {
      if (!ctx) return;
      const t = ctx.currentTime;
      musicBus.gain.cancelScheduledValues(t);
      musicBus.gain.setValueAtTime(Math.max(0.0001, musicBus.gain.value), t);
      musicBus.gain.linearRampToValueAtTime(on ? 0.3 : 0.0001, t + (on ? 1.2 : 0.6));
      if (on && !musicTimer) {
        seqStep = 0; nextT = t + 0.1;
        musicTimer = setInterval(schedule, 40);
      } else if (!on && musicTimer) {
        clearInterval(musicTimer); musicTimer = null;
      }
    } catch (e) {}
  }
  // 最初のユーザー操作でアンロックし、曲を流し始める (RULES: Enter/クリックで始める)
  function unlock() {
    if (musicMuted) return;
    if (ensure() && ctx && ctx.state === 'running' && !musicTimer && !musicWanted) music(true);
  }
  window.addEventListener('keydown', unlock);
  window.addEventListener('pointerdown', unlock);

  return { unlock, jump, jump2, whip, hit, pickup, hurt, fall, bossStart, bossPhase, bossDown, clear, over, music: (on) => { if (on) musicMuted = false; music(on); } };
})();

// ---------- canvas テクスチャの道具 ----------
function canvasTexture(w, h, draw, repeatX = 1, repeatY = 1) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 4;
  return t;
}

// 糸巻き模様 (ツムギの頭)
const threadTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#f2e5cf'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 60; i++) {
    g.strokeStyle = i % 3 ? 'rgba(190,160,120,0.5)' : 'rgba(255,250,235,0.8)';
    g.lineWidth = 1.5 + Math.random() * 2;
    g.beginPath();
    const y0 = Math.random() * h;
    g.moveTo(0, y0);
    for (let x = 0; x <= w; x += 16) g.lineTo(x, y0 + Math.sin(x * 0.05 + i) * 8 + (Math.random() - 0.5) * 4);
    g.stroke();
  }
});

// 木の板
const woodTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#7a5236'; g.fillRect(0, 0, w, h);
  const plank = 42;
  for (let y = 0; y < h; y += plank) {
    const shade = 0.85 + Math.random() * 0.3;
    g.fillStyle = `rgb(${Math.round(122 * shade)},${Math.round(82 * shade)},${Math.round(54 * shade)})`;
    g.fillRect(0, y, w, plank - 3);
    g.fillStyle = 'rgba(40,22,12,0.9)'; g.fillRect(0, y + plank - 3, w, 3);
    for (let i = 0; i < 7; i++) {
      g.strokeStyle = 'rgba(60,35,18,0.35)'; g.lineWidth = 1;
      g.beginPath();
      const yy = y + 6 + Math.random() * (plank - 12);
      g.moveTo(0, yy);
      for (let x = 0; x <= w; x += 24) g.lineTo(x, yy + Math.sin(x * 0.08 + i * 2) * 2.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(30,20,12,0.8)';
    g.beginPath(); g.arc(14, y + plank / 2, 2.4, 0, 7); g.fill();
    g.beginPath(); g.arc(w - 14, y + plank / 2, 2.4, 0, 7); g.fill();
  }
}, 2, 1);

// 草 (足場の上)
const grassTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#7a8450'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 900; i++) {
    const x = Math.random() * w, y = Math.random() * h;
    const l = 3 + Math.random() * 6;
    g.strokeStyle = `rgba(${90 + Math.random() * 60},${100 + Math.random() * 60},${50 + Math.random() * 30},0.7)`;
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 3, y - l); g.stroke();
  }
}, 4, 2);

// 石
const stoneTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#6b5d55'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 26; i++) {
    const x = Math.random() * w, y = Math.random() * h, r = 14 + Math.random() * 26;
    const s = 0.8 + Math.random() * 0.4;
    g.fillStyle = `rgb(${Math.round(107 * s)},${Math.round(93 * s)},${Math.round(85 * s)})`;
    g.beginPath();
    for (let a = 0; a < 6.3; a += 1.05) {
      const rr = r * (0.75 + Math.random() * 0.4);
      g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
    }
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(35,28,24,0.55)'; g.lineWidth = 2; g.stroke();
  }
}, 3, 1);

// 布 (織り目: 経と緯の平織り + 麻の太い筋) — 回21: ツムギの服・旗・屋根・幕に使う
const weaveTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#efe3cc'; g.fillRect(0, 0, w, h);
  const cell = 8;
  for (let y = 0; y < h; y += cell) {
    for (let x = 0; x < w; x += cell) {
      const over = ((x / cell + y / cell) & 1) === 0; // 平織り: 経が上 / 緯が上 を市松に
      const s = (over ? 1.0 : 0.8) * (0.92 + Math.random() * 0.16);
      g.fillStyle = `rgb(${Math.round(239 * s)},${Math.round(227 * s)},${Math.round(204 * s)})`;
      g.fillRect(x, y, cell - 1, cell - 1);
    }
  }
  // 太い緯糸 (すこし隆起した麻の筋) と明るい糸の光
  for (let i = 0; i < 26; i++) {
    const y = Math.random() * h;
    g.strokeStyle = i % 2 ? 'rgba(160,130,95,0.35)' : 'rgba(255,250,238,0.5)';
    g.lineWidth = 1 + Math.random() * 2;
    g.beginPath(); g.moveTo(0, y);
    for (let x = 0; x <= w; x += 32) g.lineTo(x, y + (Math.random() - 0.5) * 3);
    g.stroke();
  }
}, 2, 2);

// 糸の束 (skein: 同じ方向に撚られた何本もの糸) — 回21: お団子・毛玉・蜘蛛の塊に使う
const skeinTex = canvasTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#e6d9bf'; g.fillRect(0, 0, w, h);
  const slant = 0.55; // 斜めの撚り方向 (x 方向への傾き)
  for (let i = -h; i < w + h; i += 6) {
    const s = 0.72 + Math.random() * 0.5;
    g.strokeStyle = `rgba(${Math.round(206 * s)},${Math.round(186 * s)},${Math.round(148 * s)},0.9)`;
    g.lineWidth = 3 + Math.random() * 2.5;
    g.beginPath();
    g.moveTo(i, -4);
    g.lineTo(i + h * slant, h + 4);
    g.stroke();
  }
  // 明るい糸のハイライト (撚りの山)
  for (let i = 0; i < 30; i++) {
    const x0 = Math.random() * (w + h) - h;
    g.strokeStyle = 'rgba(255,250,235,0.55)';
    g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(x0, -4); g.lineTo(x0 + h * slant, h + 4); g.stroke();
  }
}, 2, 2);

// 材質ごとの roughness / metalness (回21の決まり):
//   木 0.85/0.05・石 0.95/0・布 0.95/0・糸 0.7/0・金 0.35/0.6
// (金だけが金属的: 灯りの糸車・帯・杼持ちの光沢で素材の違读出きる)

// ---------- 空・太陽・ parallax ----------
const skyGroup = new THREE.Group(); // カメラと同じ x に追う => 無限の遠さ
scene.add(skyGroup);

const skyTex = canvasTexture(64, 512, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, '#3b2f63');
  grad.addColorStop(0.42, '#8a4a6e');
  grad.addColorStop(0.68, '#d96a4e');
  grad.addColorStop(0.85, '#ff9e54');
  grad.addColorStop(1.0, '#ffc46e');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});
const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, fog: false, depthWrite: false });
const skyPlane = new THREE.Mesh(new THREE.PlaneGeometry(420, 150), skyMat);
skyPlane.position.set(0, 30, -95);
skyGroup.add(skyPlane);

// 太陽 (bloom がかかる)
const sunMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.7, 0.7), fog: false });
const sun = new THREE.Mesh(new THREE.CircleGeometry(7.5, 40), sunMat);
sun.position.set(34, 16, -90);
skyGroup.add(sun);
const sunHalo = new THREE.Mesh(new THREE.CircleGeometry(13, 40),
  new THREE.MeshBasicMaterial({ color: 0xff8c42, transparent: true, opacity: 0.35, fog: false, depthWrite: false }));
sunHalo.position.set(34, 16, -91);
skyGroup.add(sunHalo);

// 雲
const cloudTex = canvasTexture(256, 128, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  for (let i = 0; i < 14; i++) {
    const x = 30 + Math.random() * (w - 60), y = 40 + Math.random() * 50, r = 14 + Math.random() * 26;
    const grad = g.createRadialGradient(x, y, 2, x, y, r);
    grad.addColorStop(0, 'rgba(255,214,170,0.85)');
    grad.addColorStop(1, 'rgba(255,180,120,0)');
    g.fillStyle = grad;
    g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
});
const clouds = [];
for (let i = 0; i < 7; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(30 + Math.random() * 24, 10 + Math.random() * 6),
    new THREE.MeshBasicMaterial({ map: cloudTex, transparent: true, fog: false, depthWrite: false, opacity: 0.9 }));
  m.position.set(-60 + i * 26 + Math.random() * 10, 22 + Math.random() * 16, -80);
  m.userData.drift = 0.2 + Math.random() * 0.4;
  skyGroup.add(m);
  clouds.push(m);
}

// 山のシルエット 3層 (parallax)
function mountainLayer(color, z, factor, seed, hMin, hMax) {
  const tex = canvasTexture(1024, 256, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(0, h);
    let rnd = seed;
    const rand = () => (rnd = (rnd * 16807) % 2147483647) / 2147483647;
    let x = 0;
    g.lineTo(0, h - hMin - rand() * (hMax - hMin));
    while (x < w) {
      const nx = x + 60 + rand() * 120;
      const peak = h - hMin - rand() * (hMax - hMin);
      const mid = (x + nx) / 2;
      g.quadraticCurveTo(mid, peak - 30 * rand(), nx, h - hMin * 0.5 - rand() * (hMax - hMin) * 0.5);
      x = nx;
    }
    g.lineTo(w, h);
    g.closePath();
    g.fill();
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.repeat.x = 3;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(600, 150),
    new THREE.MeshBasicMaterial({ map: tex, transparent: true, fog: false, depthWrite: false }));
  m.position.set(0, 22, z);
  m.userData.factor = factor;
  scene.add(m);
  return m;
}
const mFar = mountainLayer('#6e4a68', -70, 0.92, 12345, 60, 110);
const mMid = mountainLayer('#4a3a63', -52, 0.8, 6789, 45, 90);
const mNear = mountainLayer('#3d4442', -34, 0.6, 2468, 30, 66);

// 谷の底 (穴が深い事を見せる)
const valley = new THREE.Mesh(new THREE.PlaneGeometry(600, 40),
  new THREE.MeshBasicMaterial({ color: 0x1c1836, fog: true }));
valley.rotation.x = -Math.PI / 2;
valley.position.set(0, -14, -6);
scene.add(valley);

// ---------- 明かり ----------
const hemi = new THREE.HemisphereLight(0xffb27a, 0x4a3b6b, 0.85);
scene.add(hemi);
const sunLight = new THREE.DirectionalLight(0xff9e5e, 2.4);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(2048, 2048);
sunLight.shadow.camera.left = -26;
sunLight.shadow.camera.right = 26;
sunLight.shadow.camera.top = 22;
sunLight.shadow.camera.bottom = -14;
sunLight.shadow.camera.near = 1;
sunLight.shadow.camera.far = 120;
sunLight.shadow.bias = -0.0015;
scene.add(sunLight);
scene.add(sunLight.target);
const fill = new THREE.DirectionalLight(0x8a7ad0, 0.5); // 藍の補光 (奥)
fill.position.set(-15, 10, -20);
scene.add(fill);
// 夕日の backlight (リム): 空の太陽と同じ右奥から、輪郭を橙に光らせる (影は付けない)
const rimLight = new THREE.DirectionalLight(0xff8c42, 1.1);
rimLight.position.set(18, 9, -16);
scene.add(rimLight);
scene.add(rimLight.target);

// 夕明かりの粉塵 (光に浮かぶ小さな粒子・additive でほのかに)
const MOTES_N = 110;
const moteGeo = new THREE.BufferGeometry();
const motePos = new Float32Array(MOTES_N * 3);
const moteVel = [];
for (let i = 0; i < MOTES_N; i++) {
  motePos[i * 3] = (Math.random() - 0.5) * 60;
  motePos[i * 3 + 1] = 0.2 + Math.random() * 8.6;
  motePos[i * 3 + 2] = -6 + Math.random() * 12;
  moteVel.push({ vx: 0.25 + Math.random() * 0.5, vy: (Math.random() - 0.35) * 0.12, ph: Math.random() * 6.28 });
}
moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const moteMat = new THREE.PointsMaterial({
  color: 0xffc46e, size: 0.09, transparent: true, opacity: 0.5,
  blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
});
const motes = new THREE.Points(moteGeo, moteMat);
motes.frustumCulled = false;
scene.add(motes);
function updateMotes(dt, t) {
  const p = moteGeo.attributes.position;
  for (let i = 0; i < MOTES_N; i++) {
    let x = p.getX(i) + moteVel[i].vx * dt;
    const rel = x - camX;
    if (rel > 30) x -= 60; else if (rel < -30) x += 60;
    let y = p.getY(i) + moteVel[i].vy * dt + Math.sin(t * 0.8 + moteVel[i].ph) * 0.0025;
    if (y > 9) y = 0.2; else if (y < 0.1) y = 8.8;
    p.setXYZ(i, x, y, p.getZ(i));
  }
  p.needsUpdate = true;
}

// ---------- ステージ (足場と穴) ----------
// {x: 左端, w: 幅, y: 上の高さ} — 村の坂道: 0 から少し上ってまた下がる (2〜3分で通れる長さ)
const PLATFORMS = [
  { x: -8,    w: 48.5, y: 0 },  // 村の坂道のはじまり: 穴なしの広い村の通り (最初の穴は 40.5)
  { x: 44,    w: 12, y: 1.4 },  // 坂道: 少し上る
  { x: 59.5,  w: 13, y: 2.6 },
  { x: 76,    w: 11, y: 2.6 },
  { x: 90.5,  w: 14, y: 1.6 },  // 下り坂
  { x: 108,   w: 10, y: 1.6 },
  { x: 121.5, w: 12, y: 0.6 },
  { x: 137,   w: 14, y: 0 },    // ゴールの草地
];
const STAGE1_END = 151; // ステージ1の右端

// 現在のステージの足場リスト (loadStage で差し替える)。物理はすべてこれを見る。
let platforms = PLATFORMS;

const worldGroup = new THREE.Group();
scene.add(worldGroup);

const grassMat = new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.95, metalness: 0 });
const woodSideMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.85, metalness: 0.05 });
const stoneSideMat = new THREE.MeshStandardMaterial({ map: stoneTex, roughness: 0.95, metalness: 0 });

// 回25 (I22): 同じ形 (十二面体) の石を InstancedMesh にまとめる道具。
// 単位十二面体 × スケールで従来の DodecahedronGeometry(s) と同じ形。影は落とさない
// (回25の課題: 影を落とす物を絞る — 小さな石の影は影パスの draw call を増やすだけ)。
const _rkM = new THREE.Matrix4(), _rkQ = new THREE.Quaternion(), _rkE = new THREE.Euler(), _rkP = new THREE.Vector3(), _rkS = new THREE.Vector3();
function rockInstanced(list, group) {
  const im = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), stoneSideMat, list.length);
  im.frustumCulled = false;
  list.forEach((r, i) => {
    _rkP.set(r.x, r.y, r.z);
    _rkE.set(r.rx, r.ry, r.rz);
    _rkQ.setFromEuler(_rkE);
    _rkS.setScalar(r.s);
    _rkM.compose(_rkP, _rkQ, _rkS);
    im.setMatrixAt(i, _rkM);
  });
  group.add(im);
  return im;
}

const s1Rocks = [];
for (let i = 0; i < PLATFORMS.length; i++) {
  const p = PLATFORMS[i];
  const side = i % 2 ? stoneSideMat : woodSideMat;
  const h = 4.5 + p.y; // 高い足場ほど深くまで (浮いた板に見せない)
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, h, 7), side);
  body.position.set(p.x + p.w / 2, p.y - h / 2, 0);
  body.receiveShadow = true;
  body.castShadow = true;
  worldGroup.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.3, 0.35, 7.3), grassMat);
  top.position.set(p.x + p.w / 2, p.y - 0.17, 0);
  top.receiveShadow = true;
  worldGroup.add(top);
  // 穴の縁に石を置く (危ない所の合図)。足場がくっ付いている縁は合図にならないので省く
  for (const edgeX of [p.x + 0.35, p.x + p.w - 0.35]) {
    const isLeft = edgeX < p.x + p.w / 2;
    const joined = PLATFORMS.some((q, j) => j !== i &&
      (isLeft ? Math.abs((q.x + q.w) - p.x) < 0.6 : Math.abs(q.x - (p.x + p.w)) < 0.6));
    if (joined) continue;
    s1Rocks.push({ x: edgeX, y: p.y + 0.18, z: 2.6, s: 0.42, rx: Math.random(), ry: Math.random() * 3, rz: Math.random() });
  }
}
rockInstanced(s1Rocks, worldGroup); // 回25: 縁の石は InstancedMesh 1個 (影なし)

// ---------- 中景の物: 灯りの柱 (手前・足場の端) ----------
const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5a3d28, map: woodTex, roughness: 0.9, metalness: 0.05 });
const s3Rocks = []; // 回25: 縁の石と石積みの変数集め (足場ループより前に宣言)
const windowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.4, 0.5) }); // 灯り (bloom)

// ---------- 視差の背景: 手前の層 (小屋と糸車の村) — InstancedMesh ----------
// 村は1枚の視差層 (BG_FACTOR)。うしろの山 (0.6〜0.92) より速く、世界 (1.0) より遅い。
// 同じ形は InstancedMesh にまとめる (小屋=胴/屋根/窓、木=幹/葉2、糸車=柱/rim/hub/spokes)。
const bgVillage = new THREE.Group();
scene.add(bgVillage);
const BG_FACTOR = 0.68; // 手前の山 (0.6) より速い見かけ・世界よりゆっくり
const BG_Z = -16;

// 材料 (手前より少し暗く霞ませて奥行きを出す)
const bgWoodMat = new THREE.MeshStandardMaterial({ color: 0x4a3220, map: woodTex, roughness: 0.95, metalness: 0.05 });
const bgRoofMat = new THREE.MeshStandardMaterial({ color: 0x2f2947, map: weaveTex, roughness: 0.95, metalness: 0 });
const bgLeafMat = new THREE.MeshStandardMaterial({ color: 0x59653f, roughness: 0.95 });
const bgHubMat = new THREE.MeshStandardMaterial({ color: COL.gold, emissive: COL.gold, emissiveIntensity: 1.6, roughness: 0.4 });

// 種付き乱数 (毎回同じ村)
let bgSeed = 987654321;
const bgRand = () => (bgSeed = (bgSeed * 16807) % 2147483647) / 2147483647;

// 配置データ (x は村層のローカル座標)
const bgHuts = [], bgTrees = [], bgWheels = [];
for (const cx of [-18, 15, 48, 78]) {            // 小屋は4かたまりに集める
  const n = 3 + Math.floor(bgRand() * 2);
  for (let i = 0; i < n; i++) {
    bgHuts.push({ x: cx + (bgRand() - 0.5) * 15, z: BG_Z - bgRand() * 4, s: 0.95 + bgRand() * 0.5 });
  }
}
for (let i = 0; i < 14; i++) {                    // 木をまばらに
  bgTrees.push({ x: -28 + bgRand() * 118, z: BG_Z - 1 - bgRand() * 5, s: 0.8 + bgRand() * 0.7 });
}
for (const wx of [-6, 30, 66]) {                  // 糸車は目立つ所へ (少し手前)
  bgWheels.push({ x: wx, z: BG_Z + 1.5, s: 1.05 + bgRand() * 0.3 });
}

// インスタンス化の道具
const _bgM = new THREE.Matrix4();
const _bgQ = new THREE.Quaternion();
const _bgE = new THREE.Euler();
const _bgP = new THREE.Vector3();
const _bgS = new THREE.Vector3();
const IDQ = new THREE.Quaternion();
function bgInstanced(geo, mat, count) {
  const im = new THREE.InstancedMesh(geo, mat, count);
  im.frustumCulled = false; // インスタンスが広く散るので丸ごとカリングしない
  bgVillage.add(im);
  return im;
}
function bgSet(im, i, x, y, z, s, q) {
  _bgP.set(x, y, z); _bgS.set(s, s, s);
  _bgM.compose(_bgP, q || IDQ, _bgS);
  im.setMatrixAt(i, _bgM);
}

// 小屋: 胴 + 屋根 + 窓 (灯り)
const roofQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 4, 0));
const hutBodyIM = bgInstanced(new THREE.BoxGeometry(3.4, 2.4, 2.6), bgWoodMat, bgHuts.length);
const hutRoofIM = bgInstanced(new THREE.ConeGeometry(2.9, 1.6, 4), bgRoofMat, bgHuts.length);
const hutWinIM = bgInstanced(new THREE.PlaneGeometry(0.8, 0.7), windowMat, bgHuts.length);
bgHuts.forEach((h, i) => {
  bgSet(hutBodyIM, i, h.x, 1.2 * h.s, h.z, h.s);
  bgSet(hutRoofIM, i, h.x, 3.15 * h.s, h.z, h.s, roofQ);
  bgSet(hutWinIM, i, h.x + 0.4 * h.s, 1.25 * h.s, h.z + 1.31 * h.s, h.s);
});

// 木: 幹 + もみの葉2段
const trunkIM = bgInstanced(new THREE.CylinderGeometry(0.12, 0.16, 1.2, 6), bgWoodMat, bgTrees.length);
const leaf1IM = bgInstanced(new THREE.ConeGeometry(1.0, 1.7, 7), bgLeafMat, bgTrees.length);
const leaf2IM = bgInstanced(new THREE.ConeGeometry(0.7, 1.4, 7), bgLeafMat, bgTrees.length);
bgTrees.forEach((t, i) => {
  bgSet(trunkIM, i, t.x, 0.6 * t.s, t.z, t.s);
  bgSet(leaf1IM, i, t.x, 1.7 * t.s, t.z, t.s);
  bgSet(leaf2IM, i, t.x, 2.7 * t.s, t.z, t.s);
});

// 糸車: 柱 + rim + hub (静止・対称) + spokes (回転)
const SPOKES = 6;
const postIM = bgInstanced(new THREE.CylinderGeometry(0.14, 0.2, 3.4, 8), bgWoodMat, bgWheels.length);
const rimIM = bgInstanced(new THREE.TorusGeometry(1.5, 0.1, 8, 32), bgWoodMat, bgWheels.length);
const hubIM = bgInstanced(new THREE.SphereGeometry(0.22, 12, 10), bgHubMat, bgWheels.length);
const spokeIM = bgInstanced(new THREE.CylinderGeometry(0.05, 0.05, 2.9, 6), bgWoodMat, bgWheels.length * SPOKES);
spokeIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
bgWheels.forEach((w, i) => {
  bgSet(postIM, i, w.x, 1.7 * w.s, w.z, w.s);
  bgSet(rimIM, i, w.x, 3.2 * w.s, w.z, w.s);
  bgSet(hubIM, i, w.x, 3.2 * w.s, w.z, w.s);
});
let bgSpin = 0;
function updateBgWheels() {
  let idx = 0;
  for (const w of bgWheels) {
    for (let k = 0; k < SPOKES; k++) {
      _bgE.set(0, 0, bgSpin + (k / SPOKES) * Math.PI);
      _bgQ.setFromEuler(_bgE);
      bgSet(spokeIM, idx++, w.x, 3.2 * w.s, w.z, w.s, _bgQ);
    }
  }
  spokeIM.instanceMatrix.needsUpdate = true;
}
updateBgWheels(); // 初期の行列を埋める

// 灯りの柱 (足場の端)
const lampMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.7, 0.6) });
function lampPost(x, gy = 0, group = worldGroup) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.1, 1.7, 6), darkWoodMat);
  post.position.y = 0.85;
  // 回25: 影は絞る (細い柱の影は読みにくく、影パスの draw call だけ増える)
  g.add(post);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), lampMat);
  bulb.position.y = 1.8;
  g.add(bulb);
  g.position.set(x, gy, 2.9);
  group.add(g);
}
lampPost(-7.4, 0); lampPost(11.4, 0);
lampPost(15.6, 0); lampPost(26.4, 0);
lampPost(44.8, 1.4); lampPost(55.2, 1.4);
lampPost(60.2, 2.6); lampPost(76.8, 2.6);
lampPost(91.2, 1.6); lampPost(108.8, 1.6);
lampPost(122.2, 0.6); lampPost(137.8, 0); lampPost(150.2, 0);

// ---------- 区切りの糸車 (通ると灯って、そこが戻り所になる) と ゴール ----------
const cpWheelMat = new THREE.MeshStandardMaterial({ color: 0x4a3220, map: woodTex, roughness: 0.9, metalness: 0.05 });
const cpDarkHubMat = new THREE.MeshStandardMaterial({ color: 0x3a3350, roughness: 0.6 });
const cpFlagMat = new THREE.MeshStandardMaterial({ color: COL.indigo, map: weaveTex, roughness: 0.95, metalness: 0, side: THREE.DoubleSide });

function makeCpWheel(x, gy, group = worldGroup) {
  const g = new THREE.Group();
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 1.5, 6), cpWheelMat);
  post.position.y = 0.75;
  // 回25: 影は絞る (小さな物の影パス draw call を減らす)
  g.add(post);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 24), cpWheelMat);
  rim.position.y = 1.55;
  g.add(rim);
  const spokes = new THREE.Group();
  const spokeGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.02, 5);
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Mesh(spokeGeo, cpWheelMat);
    s.rotation.z = (k / 6) * Math.PI;
    spokes.add(s);
  }
  spokes.position.y = 1.55;
  g.add(spokes);
  const hub = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), cpDarkHubMat); // 灯らすまで暗い
  hub.position.y = 1.55;
  g.add(hub);
  // 藍の旗 (通った所だと分かる)
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.3, 5), cpWheelMat);
  pole.position.set(-0.55, 1.15, 0);
  g.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 0.3), cpFlagMat);
  flag.position.set(-0.55 + 0.29, 2.05, 0);
  g.add(flag);
  g.position.set(x, gy, -1.8);
  group.add(g);
  return { x, gy, active: false, spokes, hub, flag };
}

const S1_CHECKPOINTS = [
  makeCpWheel(46.5, 1.4),   // 坂道のはじまり
  makeCpWheel(92.5, 1.6),   // 中腹
  makeCpWheel(123.5, 0.6),  // ゴールの手前
];
let checkpoints = S1_CHECKPOINTS; // loadStage でステージごとに差し替える

function updateCheckpoints(dt, t) {
  for (const cp of checkpoints) {
    if (cp.active) {
      cp.spokes.rotation.z -= dt * 0.9; // 灯ったら回り続ける
      cp.flag.rotation.y = Math.sin(t * 3 + cp.x) * 0.25;
      continue;
    }
    // 通れば灯る: 縦の窓は「足場より少し上まで + 跳び越える高さまで」広く取る。
    // 凧の布で高く跳んで通過しても灯りが消えない (旧窓 ±1.8 は 2段跳びの頂点 y≈gy+3.9 を取りこぼしていた)。
    // 落ちながら (足場より十分下) は灯らない — 穴に落ちた地点の直感は保つ。
    if (game.phase === 'play' && Math.abs(player.pos.x - cp.x) < 1.3 &&
        player.pos.y > cp.gy - 1.2 && player.pos.y < cp.gy + 4.5) {
      cp.active = true;
      cp.hub.material = lampMat; // 灯り (bloom にかかる)
      CHECKPOINT.set(cp.x, cp.gy + 0.5, 0); // ここからやり直し
      burst(new THREE.Vector3(cp.x, cp.gy + 1.55, -1.8), 12, goldBitMat, 3, 2);
      fxOrb(new THREE.Vector3(cp.x, cp.gy + 1.55, -1.8), 1.2);
      fxFlash(new THREE.Vector3(cp.x, cp.gy + 1.55, -1.8), 24, 0.35);
    }
  }
}

// ゴール: 灯りの糸車がかかっている門 (常に回っている)
const GOAL_X = 146.5;
let goalX = GOAL_X; // loadStage でステージごとに差し替える
let goalSpokes;
{
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.4, 8);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, cpWheelMat);
    post.position.set(s * 1.9, 1.7, 0);
    post.castShadow = true;
    g.add(post);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lampMat);
    lantern.position.set(s * 1.9, 3.5, 0);
    g.add(lantern);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.22, 0.3), cpWheelMat);
  beam.position.y = 3.15;
  g.add(beam);
  // 布 (麻の白+藍の縁+金の菱形): ゴールの合図
  const bannerTex = canvasTexture(128, 64, (gg, w, h) => {
    gg.fillStyle = '#f2e5cf'; gg.fillRect(0, 0, w, h);
    gg.strokeStyle = '#2e2a5c'; gg.lineWidth = 8; gg.strokeRect(4, 4, w - 8, h - 8);
    gg.strokeStyle = '#ffd166'; gg.lineWidth = 4;
    gg.beginPath();
    gg.moveTo(w / 2, 12); gg.lineTo(w / 2 + 16, h / 2); gg.lineTo(w / 2, h - 12); gg.lineTo(w / 2 - 16, h / 2);
    gg.closePath(); gg.stroke();
  });
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.85),
    new THREE.MeshStandardMaterial({ map: bannerTex, side: THREE.DoubleSide, roughness: 0.85 }));
  banner.position.y = 2.6;
  g.add(banner);
  // 大きな灯りの糸車
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.07, 8, 28), cpWheelMat);
  rim.position.y = 1.55;
  g.add(rim);
  goalSpokes = new THREE.Group();
  const gsGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.8, 5);
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Mesh(gsGeo, cpWheelMat);
    s.rotation.z = (k / 6) * Math.PI;
    goalSpokes.add(s);
  }
  goalSpokes.position.y = 1.55;
  g.add(goalSpokes);
  const gHub = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lampMat);
  gHub.position.y = 1.55;
  g.add(gHub);
  g.position.set(GOAL_X + 1.6, 0, -0.5);
  worldGroup.add(g);
}

// ---------- ステージ2: 吊り橋の谷 ----------
// ステージ1と景色も仕掛けも違う: 石の岩場・揺れる吊り橋2本・落ちる板・
// 風で押される所・からまり蜘蛛の多い所。背景は村の代わりに崖と提灯の灯りの層。
const stage2Group = new THREE.Group();
stage2Group.visible = false;
scene.add(stage2Group);

const rockTopMat = new THREE.MeshStandardMaterial({ map: stoneTex, color: 0xcfc6b4, roughness: 0.95, metalness: 0 });

const S2_PLATFORMS = [
  { x: -8,   w: 32,   y: 0 },    // A: 出発の岩場 (-8..24)
  { x: 52,   w: 12,   y: 0 },    // B: 橋1の向こう (52..64)
  { x: 75.2, w: 10.8, y: 0.8 },  // C: 落ちる板の上 (75.2..86)
  { x: 112,  w: 10,   y: 0.4 },  // D: 橋2の向こう (112..122)
  { x: 124.5, w: 15.5, y: 0 },   // E: ゴールの岩場 (124.5..140・Dとは開き 2.5)
];
const S2_GOAL_X = 134;

for (const p of S2_PLATFORMS) {
  const h = 4.5 + p.y;
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, h, 7), stoneSideMat);
  body.position.set(p.x + p.w / 2, p.y - h / 2, 0);
  body.receiveShadow = true;
  body.castShadow = true;
  stage2Group.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.3, 0.35, 7.3), rockTopMat);
  top.position.set(p.x + p.w / 2, p.y - 0.17, 0);
  top.receiveShadow = true;
  stage2Group.add(top);
}

// 開いた縁の石 (崖の縁の合図)。橋と繋がる縁は柱と灯りが合図なので省く。
// 回25: 石積みも同じ形 (単位十二面体×スケール) なので InstancedMesh 1個にまとめる (影なし)。
const s2Rocks = [];
for (const rx of [-7.6, 121.6, 124.9, 139.6]) {
  s2Rocks.push({ x: rx, y: 0.18, z: 2.6, s: 0.42, rx: Math.random(), ry: Math.random() * 3, rz: Math.random() });
}
// 出発の石積み (景色)
{
  let sy = 0;
  for (const s of [0.5, 0.38, 0.26]) {
    s2Rocks.push({ x: 6.5, y: sy + s * 0.7, z: 1.8, s, rx: Math.random(), ry: Math.random() * 3, rz: Math.random() });
    sy += s * 1.1;
  }
}
rockInstanced(s2Rocks, stage2Group);

// --- 吊り橋: 揺れる床 (たわみ+時間の振動)・手すり糸・灯りの柱 ---
const bridges = [];
function deckY(b, x, t) {
  const u = THREE.MathUtils.clamp((x - b.x0) / (b.x1 - b.x0), 0, 1);
  const env = Math.sin(Math.PI * u); // 端は動かない・中央よく動く
  return b.y - b.sag * env + b.amp * Math.sin(t * 2.1 + u * 5.2) * env;
}
function makeBridge(x0, x1, y, sag, amp, fragileIdx) {
  const span = x1 - x0;
  const n = Math.round(span / 1.4);
  const pw = span / n;
  const b = { x0, x1, y, n, pw, sag, amp, planks: [] };
  for (let i = 0; i < n; i++) {
    b.planks.push({ fragile: fragileIdx.includes(i), state: 'ok', t: 0, vy: 0, yOff: 0, rot: 0 });
  }
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(pw * 0.9, 0.12, 4.6), woodSideMat, n);
  im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  im.frustumCulled = false;
  im.castShadow = true;
  stage2Group.add(im);
  b.im = im;
  b.ropes = [];
  for (const z of [-2.4, 2.4]) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array((n + 2) * 3), 3));
    const line = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0x9a7a52 }));
    line.frustumCulled = false;
    stage2Group.add(line);
    b.ropes.push(line);
  }
  const postGeo = new THREE.CylinderGeometry(0.12, 0.16, 2.6, 7);
  for (const px of [x0 - 0.25, x1 + 0.25]) {
    for (const z of [-2.4, 2.4]) {
      const post = new THREE.Mesh(postGeo, darkWoodMat);
      post.position.set(px, y + 0.9, z);
      post.castShadow = true;
      stage2Group.add(post);
    }
    const lan = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), lampMat);
    lan.position.set(px, y + 2.35, 2.4);
    stage2Group.add(lan);
  }
  bridges.push(b);
  return b;
}
makeBridge(24, 52, 0, 0.55, 0.10, []);        // 橋1: 揺れ+向かい風
makeBridge(86, 112, 0.8, 0.65, 0.14, [8, 9]); // 橋2: もっと揺れる+落ちる板2枚+oscする風

// 床の高さと当たり (落ちた/落ちている板は通さない)。吊り橋はステージ2だけ。
function bridgeAt(x) {
  if (game.stage !== 2) return null;
  for (const b of bridges) {
    if (x < b.x0 || x > b.x1) continue;
    const i = Math.min(b.n - 1, Math.max(0, Math.floor((x - b.x0) / b.pw)));
    const pl = b.planks[i];
    return (pl.state === 'ok' || pl.state === 'shake') ? { b, i, y: deckY(b, x, gTime) } : null;
  }
  return null;
}

// --- 落ちる板 (単独の板6枚の渡り場: 踏む→震う→落ちる→4秒後に復帰) ---
const fragilePlats = [];
{
  const w = 11.2 / 6;
  for (let i = 0; i < 6; i++) {
    const x = 64 + i * w;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w * 0.94, 0.16, 4.4), woodSideMat);
    mesh.position.set(x + w / 2, -0.08, 0);
    mesh.castShadow = true;
    stage2Group.add(mesh);
    const p = { x, w, y: 0, fragile: true, state: 'ok', t: 0, vy: 0, fallen: false, mesh, y0: -0.08 };
    S2_PLATFORMS.push(p);
    fragilePlats.push(p);
  }
}
function updateFragile(dt) {
  for (const p of fragilePlats) {
    if (p.state === 'ok') continue;
    const m = p.mesh;
    if (p.state === 'shake') {
      p.t -= dt;
      m.position.x = p.x + p.w / 2 + (Math.random() - 0.5) * 0.07;
      m.position.y = p.y0 + (Math.random() - 0.5) * 0.04;
      m.rotation.z = (Math.random() - 0.5) * 0.09;
      if (p.t <= 0) { p.state = 'fall'; p.vy = -0.5; p.fallen = true; }
    } else if (p.state === 'fall') {
      p.vy -= 22 * dt;
      m.position.y += p.vy * dt;
      m.rotation.z += dt * 1.8;
      if (m.position.y < -13) { p.state = 'gone'; p.t = 4; m.visible = false; }
    } else if (p.state === 'gone') {
      p.t -= dt;
      if (p.t <= 0) {
        p.state = 'ok'; p.fallen = false;
        m.visible = true; m.rotation.z = 0;
        m.position.set(p.x + p.w / 2, p.y0, 0);
      }
    }
  }
}

// --- 風で押される所 (範囲内で vel ではなく pos を押す: 読みやすい) ---
const S2_WINDS = [
  { x0: 26.5, x1: 50,    dir: -1, strength: 5.0, speed: 1.1,  phase: 0.0, osc: false }, // 橋1: 向かい風
  { x0: 89,   x1: 110.5, dir: 0,  strength: 5.5, speed: 0.75, phase: 2.1, osc: true },  // 橋2: 行き来する風
];
let winds = [];
// 風の速さ: osc (行き来) / gust (突風の合と余白 — ステージ3) / 通常 (向かい風など)
function windVxOf(wz, t) {
  if (wz.osc) return wz.strength * Math.sin(t * wz.speed + wz.phase);
  if (wz.gust) return wz.dir * wz.strength * Math.max(0, Math.sin(t * wz.speed + wz.phase));
  return wz.dir * wz.strength * (0.55 + 0.45 * Math.sin(t * wz.speed + wz.phase));
}
function windVxAt(x, t) {
  for (const wz of winds) {
    if (x > wz.x0 && x < wz.x1) return windVxOf(wz, t);
  }
  return 0;
}

// 風の筋 (LineSegments 1本/所: draw call を増やさない)
const windStreaks = [];
for (const wz of S2_WINDS) {
  const N = 16;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xf2e5cf, transparent: true, opacity: 0.3 });
  const ls = new THREE.LineSegments(geo, mat);
  ls.frustumCulled = false;
  stage2Group.add(ls);
  const parts = [];
  for (let i = 0; i < N; i++) {
    parts.push({ x: wz.x0 + Math.random() * (wz.x1 - wz.x0), y: 0.3 + Math.random() * 3.2, z: -2 + Math.random() * 4.5, len: 0.5 + Math.random() * 0.9 });
  }
  windStreaks.push({ wz, ls, parts, mat });
}
function updateWindStreaks(dt, t) {
  for (const ws of windStreaks) {
    const wv = windVxOf(ws.wz, t); // 自分のゾーンの設定で直接計算 (非表示の他ステージの筋も安全)
    const mag = Math.min(1, Math.abs(wv) / ws.wz.strength);
    ws.mat.opacity = 0.08 + 0.3 * mag;
    const dir = wv >= 0 ? 1 : -1;
    const arr = ws.ls.geometry.attributes.position;
    for (let i = 0; i < ws.parts.length; i++) {
      const p = ws.parts[i];
      p.x += (wv * 2.4 + dir * 0.8) * dt;
      if (p.x > ws.wz.x1) p.x = ws.wz.x0;
      else if (p.x < ws.wz.x0) p.x = ws.wz.x1;
      const yy = p.y + Math.sin(t * 2 + i) * 0.05;
      arr.setXYZ(i * 2, p.x, yy, p.z);
      arr.setXYZ(i * 2 + 1, p.x - dir * p.len * (0.4 + mag), yy, p.z);
    }
    arr.needsUpdate = true;
  }
}

// 吊り橋の板と手すり糸を毎フレーム更新 (揺れ・落ちる板のアニメ)
const _bm = new THREE.Matrix4();
const _bq = new THREE.Quaternion();
const _be = new THREE.Euler();
const _bp = new THREE.Vector3();
const _bs = new THREE.Vector3();
function updateBridges(dt, t) {
  for (const b of bridges) {
    for (let i = 0; i < b.n; i++) {
      const pl = b.planks[i];
      const px = b.x0 + (i + 0.5) * b.pw;
      let py = deckY(b, px, t);
      let rot = Math.atan2(deckY(b, px + 0.4, t) - deckY(b, px - 0.4, t), 0.8);
      let jx = 0, jy = 0;
      if (pl.state === 'shake') {
        pl.t -= dt;
        jx = (Math.random() - 0.5) * 0.06;
        jy = (Math.random() - 0.5) * 0.05;
        rot += (Math.random() - 0.5) * 0.08;
        if (pl.t <= 0) { pl.state = 'fall'; pl.vy = -0.5; }
      } else if (pl.state === 'fall') {
        pl.vy -= 22 * dt;
        pl.yOff += pl.vy * dt;
        pl.rot += dt * 1.6;
        py += pl.yOff;
        rot += pl.rot;
        if (pl.yOff < -13) { pl.state = 'gone'; pl.t = 4; }
      } else if (pl.state === 'gone') {
        pl.t -= dt;
        if (pl.t <= 0) { pl.state = 'ok'; pl.yOff = 0; pl.rot = 0; }
      }
      const s = pl.state === 'gone' ? 0 : 1;
      _bp.set(px + jx, py + jy, 0);
      _bs.set(s, s, s);
      _be.set(0, 0, rot);
      _bq.setFromEuler(_be);
      _bm.compose(_bp, _bq, _bs);
      b.im.setMatrixAt(i, _bm);
    }
    b.im.instanceMatrix.needsUpdate = true;
    // 手すり糸 (端の柱の上から板をたどって向こうの柱へ)
    for (let r = 0; r < 2; r++) {
      const z = r ? 2.4 : -2.4;
      const arr = b.ropes[r].geometry.attributes.position;
      arr.setXYZ(0, b.x0 - 0.25, b.y + 1.7, z);
      for (let i = 0; i < b.n; i++) {
        const px = b.x0 + (i + 0.5) * b.pw;
        arr.setXYZ(i + 1, px, deckY(b, px, t) + 0.95, z);
      }
      arr.setXYZ(b.n + 1, b.x1 + 0.25, b.y + 1.7, z);
      arr.needsUpdate = true;
    }
  }
}

// ステージ2の仕掛けを初期状態へ (やり直し用)
function resetStage2() {
  for (const b of bridges) {
    for (const pl of b.planks) { pl.state = 'ok'; pl.t = 0; pl.vy = 0; pl.yOff = 0; pl.rot = 0; }
  }
  for (const p of fragilePlats) {
    p.state = 'ok'; p.t = 0; p.vy = 0; p.fallen = false;
    p.mesh.visible = true;
    p.mesh.rotation.z = 0;
    p.mesh.position.set(p.x + p.w / 2, p.y0, 0);
  }
}

// 灯りの柱・区切りの糸車・ゴール (ステージ2)
lampPost(-6.5, 0, stage2Group); lampPost(21, 0, stage2Group);
lampPost(53.5, 0, stage2Group); lampPost(62.5, 0, stage2Group);
lampPost(77, 0.8, stage2Group); lampPost(84.5, 0.8, stage2Group);
lampPost(113.5, 0.4, stage2Group); lampPost(126, 0, stage2Group); lampPost(138.5, 0, stage2Group);

const S2_CHECKPOINTS = [
  makeCpWheel(20, 0, stage2Group),   // 橋1の手前
  makeCpWheel(57, 0, stage2Group),   // 橋1の向こう
  makeCpWheel(78, 0.8, stage2Group), // 落ちる板の上
  makeCpWheel(116, 0.4, stage2Group),// 橋2の向こう
];

let s2GoalSpokes = null;
{
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.15, 0.2, 3.2, 8);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, stoneSideMat);
    post.position.set(s * 1.8, 1.6, 0);
    post.castShadow = true;
    g.add(post);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), lampMat);
    lantern.position.set(s * 1.8, 3.35, 0);
    g.add(lantern);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.4, 0.24, 0.34), stoneSideMat);
  beam.position.y = 3.0;
  g.add(beam);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.75),
    new THREE.MeshStandardMaterial({ color: COL.indigo, map: weaveTex, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }));
  banner.position.y = 2.5;
  g.add(banner);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.07, 8, 28), cpWheelMat);
  rim.position.y = 1.5;
  g.add(rim);
  s2GoalSpokes = new THREE.Group();
  const gsGeo = new THREE.CylinderGeometry(0.04, 0.04, 1.6, 5);
  for (let k = 0; k < 6; k++) {
    const s = new THREE.Mesh(gsGeo, cpWheelMat);
    s.rotation.z = (k / 6) * Math.PI;
    s2GoalSpokes.add(s);
  }
  s2GoalSpokes.position.y = 1.5;
  g.add(s2GoalSpokes);
  const gHub = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lampMat);
  gHub.position.y = 1.5;
  g.add(gHub);
  g.position.set(S2_GOAL_X + 1.5, 0, -0.5);
  stage2Group.add(g);
}

// --- 背景の層: 崖の壁と提灯の灯り (村の代わりに差し替える・视差は村と同じ) ---
const bgCliffs = new THREE.Group();
bgCliffs.visible = false;
scene.add(bgCliffs);
let s2bgSeed = 555444333;
const s2bgRand = () => (s2bgSeed = (s2bgSeed * 16807) % 2147483647) / 2147483647;

const cliffMatA = new THREE.MeshStandardMaterial({ color: 0x3a3450, roughness: 1 });
const cliffMatB = new THREE.MeshStandardMaterial({ color: 0x4a3f60, roughness: 1 });
function cliffRow(mat, count, zMin, zMax) {
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, count);
  im.frustumCulled = false;
  for (let i = 0; i < count; i++) {
    const w = 6 + s2bgRand() * 9, h = 10 + s2bgRand() * 12, d = 3 + s2bgRand() * 3;
    _bgP.set(-40 + s2bgRand() * 200, h / 2 - 7 - s2bgRand() * 3, zMin + s2bgRand() * (zMax - zMin));
    _bgS.set(w, h, d);
    _bgQ.setFromEuler(_bgE.set(0, (s2bgRand() - 0.5) * 0.5, 0));
    _bgM.compose(_bgP, _bgQ, _bgS);
    im.setMatrixAt(i, _bgM);
  }
  bgCliffs.add(im);
}
cliffRow(cliffMatA, 9, -30, -25); // 奥の崖
cliffRow(cliffMatB, 8, -22, -18); // 手よりの崖

// 谷の提灯の灯り (bloom にかかる) と小さな帽子
const cliffLanIM = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 8, 6), windowMat, 18);
const cliffCapIM = new THREE.InstancedMesh(new THREE.BoxGeometry(0.24, 0.08, 0.24), bgRoofMat, 18);
cliffLanIM.frustumCulled = false;
cliffCapIM.frustumCulled = false;
for (let i = 0; i < 18; i++) {
  const x = -30 + s2bgRand() * 180, y = 0.5 + s2bgRand() * 6.5, z = -17 - s2bgRand() * 4;
  const s = 0.7 + s2bgRand() * 0.5;
  _bgP.set(x, y, z); _bgS.set(s, s, s); _bgM.compose(_bgP, IDQ, _bgS);
  cliffLanIM.setMatrixAt(i, _bgM);
  _bgP.set(x, y + 0.2 * s, z); _bgM.compose(_bgP, IDQ, _bgS);
  cliffCapIM.setMatrixAt(i, _bgM);
}
bgCliffs.add(cliffLanIM);
bgCliffs.add(cliffCapIM);

// 遠くの吊り橋のシルエット (2)
{
  const farBridgeMat = new THREE.MeshStandardMaterial({ color: 0x2f2947, roughness: 1 });
  for (const [bx, by, bz, rot] of [[26, 1.2, -23, 0.05], [104, 2.2, -26, -0.04]]) {
    const deck = new THREE.Mesh(new THREE.BoxGeometry(16, 0.14, 0.6), farBridgeMat);
    deck.position.set(bx, by, bz);
    deck.rotation.z = rot;
    bgCliffs.add(deck);
    for (const s of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 3.4, 6), farBridgeMat);
      post.position.set(bx + s * 7.6, by + 1.2, bz);
      bgCliffs.add(post);
    }
  }
}

// 霞の帯 (ゆっくり流れる)
const mistTex = canvasTexture(128, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  const grad = g.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, 'rgba(230,180,140,0)');
  grad.addColorStop(0.5, 'rgba(230,180,140,0.55)');
  grad.addColorStop(1, 'rgba(230,180,140,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, w, h);
});
const mistBands = [];
for (let i = 0; i < 4; i++) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(70, 6 + Math.random() * 3),
    new THREE.MeshBasicMaterial({ map: mistTex, transparent: true, opacity: 0.2, depthWrite: false, fog: false }));
  m.position.set(-30 + i * 45, 1.5 + Math.random() * 5, -20 - Math.random() * 6);
  m.userData.drift = 0.3 + Math.random() * 0.4;
  bgCliffs.add(m);
  mistBands.push(m);
}

// ---------- ツムギ ----------
const asagiMat = new THREE.MeshStandardMaterial({ map: threadTex, roughness: 0.7, metalness: 0 }); // 糸 (頭の糸巻き)
const indigoMat = new THREE.MeshStandardMaterial({ color: COL.indigo, map: weaveTex, roughness: 0.95, metalness: 0 }); // 藍の布 (筒服・頭巾・スカーフ)
const bunMat = new THREE.MeshStandardMaterial({ color: COL.indigo, map: skeinTex, roughness: 0.7, metalness: 0 }); // 藍の糸束 (お団子)
const goldMat = new THREE.MeshStandardMaterial({ color: COL.gold, emissive: COL.gold, emissiveIntensity: 1.2, roughness: 0.35, metalness: 0.6 });
const skinMat = new THREE.MeshStandardMaterial({ color: 0xf7d9b8, roughness: 0.7 });

const playerGroup = new THREE.Group();
playerGroup.name = 'tsumugi'; // 点検で見える場所を確かめる用
scene.add(playerGroup);

const P = {}; // 部品
{
  // 脚 (腰のピボット)
  P.legL = new THREE.Group(); P.legR = new THREE.Group();
  const footMat = darkWoodMat.clone(); // 脚だけ共有材料だと点滅が世界に及ぶので複製
  for (const [leg, sx] of [[P.legL, -1], [P.legR, 1]]) {
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.045, 0.55, 6), indigoMat);
    thigh.position.y = -0.27;
    thigh.castShadow = true;
    leg.add(thigh);
    const foot = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.2, 6), footMat); // 編み針の先の形
    foot.position.set(0.03, -0.5, 0);
    foot.rotation.z = Math.PI; // 先を下へ
    leg.add(foot);
    leg.position.set(sx * 0.11, 0.58, sx * 0.09);
    playerGroup.add(leg);
  }
  // 体 (杼型の藍の筒服)
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.34, 0.62, 10), indigoMat);
  body.position.y = 0.92;
  body.castShadow = true;
  playerGroup.add(body);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.045, 8, 20), goldMat);
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.72;
  playerGroup.add(sash);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 6, 14), indigoMat); // 襟
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.24;
  playerGroup.add(collar);
  const chestShuttle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.015, 0.3, 5), goldMat); // 胸の杼の意匠
  chestShuttle.position.set(0.24, 0.98, 0);
  chestShuttle.rotation.z = -0.2;
  playerGroup.add(chestShuttle);
  const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), goldMat); // 帯の結び
  sashKnot.position.set(0.28, 0.72, 0.12);
  playerGroup.add(sashKnot);
  // 頭 (糸巻きの玉 + 藍の頭巾) — 部品としてまとめて動かす
  P.head = new THREE.Group();
  P.head.position.y = 1.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 16), asagiMat);
  head.castShadow = true;
  P.head.add(head);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(0.335, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), indigoMat);
  hood.rotation.z = 0.38; // 後ろへ流して顔の側 (+x) を開放に
  hood.castShadow = true;
  P.head.add(hood);
  const hoodBand = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.028, 6, 18), goldMat); // 頭巾の金の縁
  hoodBand.rotation.x = Math.PI / 2;
  hoodBand.position.y = 0.08;
  P.head.add(hoodBand);
  const bun = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), bunMat); // 藍の糸束のお団子 (skein の模様)
  bun.position.set(-0.26, 0.1, 0);
  P.head.add(bun);
  const bunTie = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.02, 5, 10), goldMat);
  bunTie.position.set(-0.2, 0.06, 0);
  bunTie.rotation.y = Math.PI / 2;
  P.head.add(bunTie);
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x241a2e });
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), eyeMat);
    eye.position.set(0.24, 0.02, s * 0.11);
    P.head.add(eye);
  }
  playerGroup.add(P.head);
  // 首の藍のスカーフ (走ると後ろへたなびく)
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.05, 6, 14), indigoMat);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 1.27;
  playerGroup.add(scarf);
  P.scarfTail = new THREE.Group();
  const scarfTailMesh = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.09, 0.02), indigoMat);
  scarfTailMesh.position.x = -0.17;
  P.scarfTail.add(scarfTailMesh);
  P.scarfTail.position.set(-0.14, 1.27, -0.05);
  playerGroup.add(P.scarfTail);
  // 腕 (後ろ腕・前腕=鞭を持つ)
  P.armB = new THREE.Group();
  const armBm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 6), indigoMat);
  armBm.position.y = -0.2;
  P.armB.add(armBm);
  const handB = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), asagiMat); // 手の玉
  handB.position.y = -0.42;
  P.armB.add(handB);
  P.armB.position.set(-0.05, 1.14, -0.2);
  playerGroup.add(P.armB);

  P.armF = new THREE.Group();
  const armFm = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.04, 0.42, 6), indigoMat);
  armFm.position.y = -0.2;
  armFm.castShadow = true;
  P.armF.add(armFm);
  const handF = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), asagiMat); // 杼を持つ手
  handF.position.y = -0.42;
  P.armF.add(handF);
  const spindle = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 8), goldMat); // 杼持ち
  spindle.position.set(0.02, -0.45, 0);
  spindle.rotation.z = Math.PI;
  P.armF.add(spindle);
  P.armF.position.set(0.08, 1.14, 0.2);
  playerGroup.add(P.armF);

  // 糸の鞭 (腕の先に付け、振る)
  P.whip = new THREE.Group();
  const whipMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.8, 2.0, 0.7) }); // 光る糸
  // 弧を描く金の糸 (まっすぐな棒ではなく、鞭がたわむ形)
  const whipCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.3, 0.8, 0),
    new THREE.Vector3(0.12, 1.5, 0));
  const whipLine = new THREE.Mesh(new THREE.TubeGeometry(whipCurve, 10, 0.022, 5, false), whipMat);
  P.whip.add(whipLine);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), whipMat);
  tip.position.set(0.12, 1.5, 0);
  P.whip.add(tip);
  P.whipTip = tip; // 軌跡リボンが鞭の先を追う (回14: 参照を確実に保持)
  P.whip.position.set(0.02, -0.5, 0);
  P.whip.rotation.z = 0.4;
  P.armF.add(P.whip);

  // 凧の布 (菱形・背中で畳む)
  const kiteShape = new THREE.Shape();
  kiteShape.moveTo(0, 0.55); kiteShape.lineTo(0.42, 0);
  kiteShape.lineTo(0, -0.55); kiteShape.lineTo(-0.42, 0);
  kiteShape.closePath();
  const kiteTex = canvasTexture(128, 128, (g, w, h) => {
    g.fillStyle = '#f2e5cf'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#2e2a5c'; g.lineWidth = 7;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.beginPath(); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(0, h / 2); g.lineTo(w, h / 2);
    g.lineWidth = 4; g.stroke();
  });
  const kiteMat = new THREE.MeshStandardMaterial({ map: kiteTex, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  const kite = new THREE.Mesh(new THREE.ShapeGeometry(kiteShape), kiteMat);
  kite.castShadow = true;
  P.kite = new THREE.Group();
  P.kite.add(kite);
  const ribMat = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.9 }); // 竹ひごの骨
  const ribV = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.1, 4), ribMat);
  ribV.position.z = 0.02;
  P.kite.add(ribV);
  const ribH = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.84, 4), ribMat);
  ribH.rotation.z = Math.PI / 2;
  ribH.position.z = 0.02;
  P.kite.add(ribH);
  // 凧の尾ひも (開いている間ひらひら)
  P.kiteTail = new THREE.Group();
  for (const s of [-1, 1]) {
    const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.55, 0.012), kiteMat);
    ribbon.position.set(s * 0.09, -0.3, 0);
    P.kiteTail.add(ribbon);
  }
  P.kiteTail.position.set(0, -0.55, 0);
  P.kite.add(P.kiteTail);
  P.kite.position.set(-0.3, 1.05, 0);
  P.kite.scale.setScalar(0.18); // 畳んだ状態
  playerGroup.add(P.kite);
}

// 被当たり点滅用:ツムギの材料を集めて半透明にできる.prepare
const playerMats = [];
playerGroup.traverse((o) => {
  if (o.isMesh && o.material && !playerMats.includes(o.material)) {
    o.material.transparent = true;
    playerMats.push(o.material);
  }
});

// ---------- 敵: 糸くずの毛玉 ----------
const fuzzMat = new THREE.MeshStandardMaterial({ color: 0x8a7a92, map: skeinTex, roughness: 0.95, metalness: 0 }); // 絡まった糸くず
const fuzzEyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.7, 0.4) });
function makeFuzz() {
  const geo = new THREE.IcosahedronGeometry(0.55, 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    v.multiplyScalar(0.85 + Math.random() * 0.35);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  const g = new THREE.Group();
  const ball = new THREE.Mesh(geo, fuzzMat);
  ball.castShadow = true;
  g.add(ball);
  // 毛の線
  const hairGeo = new THREE.BufferGeometry();
  const pts = [];
  for (let i = 0; i < 40; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(2 * Math.random() - 1);
    const d = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a));
    pts.push(d.x * 0.5, d.y * 0.5, d.z * 0.5, d.x * 0.85, d.y * 0.85, d.z * 0.85);
  }
  hairGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  g.add(new THREE.LineSegments(hairGeo, new THREE.LineBasicMaterial({ color: 0x6e5f78 })));
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), fuzzEyeMat);
    eye.position.set(0.42, 0.12, s * 0.16);
    g.add(eye);
  }
  return g;
}

// --- はぐれ杼: 木製の杼が後ろに糸を引いて一直線に飛んでくる ---
function makeShuttle() {
  const g = new THREE.Group();
  const shuttleWood = new THREE.MeshStandardMaterial({ color: 0x9a6b42, map: woodTex, roughness: 0.8, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.62, 6), shuttleWood);
  body.rotation.z = Math.PI / 2;
  body.castShadow = true;
  g.add(body);
  for (const s of [1, -1]) {
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.34, 6), shuttleWood);
    tip.position.x = s * 0.46;
    tip.rotation.z = s > 0 ? -Math.PI / 2 : Math.PI / 2; // 先を外へ
    g.add(tip);
  }
  const wind = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.04, 6, 14), goldMat); // 巻いた金の糸
  wind.rotation.y = Math.PI / 2;
  g.add(wind);
  const trailGeo = new THREE.BufferGeometry().setFromPoints([ // 後ろへ引かれる糸の線
    new THREE.Vector3(-0.2, 0, 0),
    new THREE.Vector3(-1.0, 0.14, 0.05),
    new THREE.Vector3(-1.9, -0.06, -0.04),
    new THREE.Vector3(-2.8, 0.1, 0),
  ]);
  g.add(new THREE.Line(trailGeo, new THREE.LineBasicMaterial({ color: COL.gold, transparent: true, opacity: 0.85 })));
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.04, 6, 6), fuzzEyeMat);
  eye.position.set(0.26, 0.06, 0.07);
  g.add(eye);
  return g;
}

// --- からまり蜘蛛: 絡まった糸の塊。脚は糸の線6本。天井から糸で下りてくる ---
// 蜘蛛の吊り糸のアルファ勾配: canvas の上端 (uv v=1 = 円柱の上端) が透明。
// 上から 35% を 0 へ溶かして、糸が空に溶けて見えるようにする。
const threadFadeTex = canvasTexture(8, 64, (g, w, h) => {
  const grad = g.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, 'rgba(255,255,255,0)');
  grad.addColorStop(0.35, 'rgba(255,255,255,1)');
  grad.addColorStop(1, 'rgba(255,255,255,1)');
  g.fillStyle = grad; g.fillRect(0, 0, w, h);
});

function makeSpider() {
  const g = new THREE.Group();
  const spiderMat = new THREE.MeshStandardMaterial({ color: 0x574f6e, map: skeinTex, roughness: 0.95, metalness: 0 }); // 絡まった糸の塊
  const geo = new THREE.IcosahedronGeometry(0.32, 1);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const v = new THREE.Vector3().fromBufferAttribute(pos, i);
    v.multiplyScalar(0.85 + Math.random() * 0.3);
    pos.setXYZ(i, v.x, v.y * 0.85, v.z); // やや平らな塊
  }
  geo.computeVertexNormals();
  const body = new THREE.Mesh(geo, spiderMat);
  body.castShadow = true;
  g.add(body);
  // 絡まった糸の模様 (斜めに巻いた輪2つ)
  const wrapMat = new THREE.MeshBasicMaterial({ color: 0x8d84a8 });
  for (const rz of [0.5, -0.7]) {
    const wrap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.016, 4, 16), wrapMat);
    wrap.rotation.set(Math.PI / 2 + rz, rz, 0);
    g.add(wrap);
  }
  // 脚: 糸の線6本 (細い円柱・上端を軸に外へ下がる)
  const legGeo = new THREE.CylinderGeometry(0.013, 0.007, 0.6, 4);
  legGeo.translate(0, -0.3, 0);
  const legs = [];
  for (let i = 0; i < 6; i++) {
    const side = i < 3 ? 1 : -1;
    const a = 0.5 + (i % 3) * 0.42;
    const leg = new THREE.Mesh(legGeo, spiderMat);
    leg.position.set(side * 0.18, 0.05, (i % 3 - 1) * 0.12);
    leg.rotation.z = side * a;
    leg.userData.baseZ = leg.rotation.z;
    g.add(leg);
    legs.push(leg);
  }
  g.userData.legs = legs;
  for (const s of [1, -1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), fuzzEyeMat);
    eye.position.set(0.24, -0.12, s * 0.1);
    g.add(eye);
  }
  // 吊り糸 (上端を軸に上へ伸びる・scale.y で長さを替える)
  // 上端はアルファ勾配で溶かす: 空に天井がないので、糸の先が宙に浮いた一本の線
  // にならないようにする (点検 play.png で太陽の光輪を貫く線として見えた物)
  const threadGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4);
  threadGeo.translate(0, 0.5, 0);
  const thread = new THREE.Mesh(threadGeo, new THREE.MeshBasicMaterial({
    color: 0xcfc4de, map: threadFadeTex, transparent: true, depthWrite: false,
  }));
  thread.position.y = 0.25;
  g.add(thread);
  g.userData.thread = thread;
  return g;
}

// --- 風見の鴉の人形: 折り紙のような黒い鴉。空を回って急降下する ---
function makeCrow() {
  const g = new THREE.Group();
  const paperMat = new THREE.MeshStandardMaterial({ color: 0x262038, roughness: 0.9, flatShading: true, side: THREE.DoubleSide });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.85, 4), paperMat);
  body.rotation.z = -Math.PI / 2; // 嘴を +x へ
  body.castShadow = true;
  g.add(body);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 4), goldMat);
  beak.position.x = 0.55;
  beak.rotation.z = -Math.PI / 2;
  g.add(beak);
  const tailShape = new THREE.Shape(); // 尾 (菱形の紙)
  tailShape.moveTo(0, 0.12); tailShape.lineTo(-0.42, 0.05); tailShape.lineTo(-0.5, 0);
  tailShape.lineTo(-0.42, -0.05); tailShape.lineTo(0, -0.12);
  tailShape.closePath();
  const tail = new THREE.Mesh(new THREE.ShapeGeometry(tailShape), paperMat);
  tail.position.x = -0.35;
  g.add(tail);
  const wingShape = new THREE.Shape(); // 翼 (折り紙の三角形)
  wingShape.moveTo(0.18, 0); wingShape.lineTo(-0.3, 0.08); wingShape.lineTo(-0.05, 0.62);
  wingShape.closePath();
  const wingGeo = new THREE.ShapeGeometry(wingShape);
  const wings = [];
  for (const s of [1, -1]) {
    const wg = new THREE.Group();
    wg.add(new THREE.Mesh(wingGeo, paperMat));
    wg.position.set(0, 0.08, s * 0.12);
    g.add(wg);
    wings.push(wg);
  }
  g.userData.wings = wings;
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 6, 6), fuzzEyeMat);
  eye.position.set(0.22, 0.08, 0.1);
  g.add(eye);
  return g;
}

// 敵配置 (ステージ別。gy は足場/橋の上の高さ)
// ステージ1の波: 村の通り (易しい) → 最初の開き+蜘蛛 (難しい) → 区切りの丘 (休む)
//   → 2番目の開き (難しい: 杼が跳びの高さで突進) → 登り (鴉) → 高歩道 (休む)
//   → 下り (易しい) → 高原 (難しい: 蜘蛛) → ゴール手前 (鴉) → ゴールの草地 (最後: 杼)
const S1_ENEMIES = [
  { type: 'fuzz', x: 9.5 },             // 易しい: 村の通りの毛玉1体 (鞭の練習)
  { type: 'fuzz', x: 20 },              // 易しい: 2番目 (まだやさしい)
  { type: 'shuttle', x: 36 },           // 難しい前奏: 村の終わりの杼 (休んでいれば安全・近づくと突進)
  { type: 'spider', x: 42.25 },         // 難しい: 最初の開きの上 (糸巻き 42.25 が真下 = 餌)
  // 休む: 区切りの丘 (44..56・cp 46.5) — 敵なし。糸巻き 48 は安全なご褒美
  { type: 'shuttle', x: 58.6, gy: 1.4 }, // 難しい: 2番目の開きの上 (跳びの高さ y2.4 で突進・糸巻き 57.75 が餌)
  { type: 'crow', x: 63, gy: 2.6 },     // 難しい: 登りの上の鴉 (急降下)
  { type: 'fuzz', x: 69, gy: 2.6 },     // 易しい: 登りの終わりの毛玉1体
  // 休む: 高歩道 (76..87) — 敵なし。糸巻き 74.25/88.75 は開きの上の跳び取り (危ない所の報奨)
  { type: 'fuzz', x: 97, gy: 1.6 },     // 易しい: 下りの毛玉1体 (cp 92.5 の近く)
  { type: 'spider', x: 113, gy: 1.6 },  // 難しい: 2番目の高原の蜘蛛 (糸巻き 112 がすぐ隣 = 餌)
  { type: 'crow', x: 127, gy: 0.6 },    // 難しい: ゴール手前の鴉
  { type: 'shuttle', x: 143 },          // 最後: ゴールの草地の杼 (糸巻き 142 がすぐ隣)
];
// ステージ2の波: 出発の岩場 (易しい) → 橋1の向かい風 (難しい) → 岩場B (休む)
//   → 落ちる板の渡り場 (難しい: 鴉が渡りながら狙う) → 岩場C (休む: 毛玉1体)
//   → 橋2のoscする風 (難しい) → 岩場D (休む) → 最後の開き (難しい: 鴉)
const S2_ENEMIES = [
  { type: 'fuzz', x: 12 },              // 易しい: 出発の岩場の毛玉1体
  { type: 'shuttle', x: 17 },           // 易しい: 区切りの手前の杼 (休んでいれば安全)
  { type: 'spider', x: 33 },            // 難しい: 橋1の上の蜘蛛 (向かい風・糸巻き 31/38 が近くて餌)
  { type: 'spider', x: 45 },            // 難しい: 2番目の蜘蛛 (糸巻き 45 が真下 = 餌)
  // 休む: 岩場B (52..64・cp 57) — 敵なし。糸巻き 57 は安全なご褒美 (旧配置の鴉 57 はここにいて休めなかった)
  { type: 'crow', x: 69 },              // 難しい: 落ちる板の渡り場の上 (板が崩れる間に急降下)
  { type: 'fuzz', x: 80, gy: 0.8 },     // 休む→易しい: 岩場Cの毛玉1体 (cp 78)
  { type: 'spider', x: 93, gy: 0.8 },   // 難しい: 橋2の上の蜘蛛 (oscする風・糸巻き 92 が近く)
  { type: 'spider', x: 101, gy: 0.8 },  // 難しい: 2番目の蜘蛛 (糸巻き 99 がちょうど間にある)
  { type: 'shuttle', x: 108, gy: 0.8 }, // 難しい: 橋2の終わりの杼 (糸巻き 106 がすぐ隣)
  // 休む: 岩場D (112..122・cp 116) — 敵なし。糸巻き 117 は安全なご褒美
  { type: 'crow', x: 123.5, gy: 0.4 },  // 最後: 最後の開きの上の鴉 (跳び越える間に狙う・糸巻き 123.2 が餌)
];
const enemies = [];
function spawnEnemies(stage) {
  for (const e of enemies) { if (e.mesh.parent) e.mesh.parent.remove(e.mesh); }
  enemies.length = 0;
  const eg = stage === 2 ? stage2Group : (stage === 3 ? stage3Group : worldGroup);
  const plan = stage === 2 ? S2_ENEMIES : (stage === 3 ? S3_ENEMIES : S1_ENEMIES);
  for (const it of plan) {
    let mesh, e;
    const gy = it.gy || 0;
    if (it.type === 'fuzz') {
      mesh = makeFuzz();
      mesh.position.set(it.x, gy + 0.55, 0);
      // 居る足場の端から転げ落ちない範囲
      const plat = platforms.find((p) => !p.fragile && !p.mover && it.x >= p.x && it.x <= p.x + p.w);
      e = { mesh, x: it.x, gy,
            minX: plat ? plat.x + 0.4 : it.x - 2,
            maxX: plat ? plat.x + plat.w - 0.4 : it.x + 2,
            wobble: Math.random() * 6, shootCd: 2.5 + Math.random() * 2, telegraph: 0 };
    } else if (it.type === 'shuttle') {
      mesh = makeShuttle();
      mesh.position.set(it.x, gy + 1.15, 0);
      e = { mesh, x: it.x, gy, homeX: it.x, state: 'hover', stateT: 0, cd: 1.2 + Math.random(), dir: 1, ph: Math.random() * 6 };
    } else if (it.type === 'spider') {
      mesh = makeSpider();
      mesh.position.set(it.x, gy + 3.15, 0);
      e = { mesh, x: it.x, gy, state: 'hang', stateT: 0, ph: Math.random() * 6 };
    } else {
      mesh = makeCrow();
      mesh.position.set(it.x, gy + 3.7, 0);
      e = { mesh, x: it.x, gy, homeX: it.x, state: 'circle', stateT: 0, cd: 2.0 + Math.random(), ang: Math.random() * 6.28, v: new THREE.Vector3(), ph: Math.random() * 6 };
    }
    e.type = it.type;
    e.alive = true;
    eg.add(mesh);
    enemies.push(e);
  }
}

// ===FX_BEGIN=== (回14: 粒・光・軌跡・糸巻き — test/sim14.mjs がこの範囲を node で実行する)
// ---------- 粒子 (土ぼこり・糸のほどけ・火花・光の玉) ----------
// 粒はすべて 1 つの THREE.Points (draw call 1) にまとめる。粒ごとの色・大きさ・透明度は
// attribute (aColor/aSize/aAlpha) で渡す。光る粒は色を 1 を超える HDR にして bloom の
// 閾値 0.85 に掛ける (回11の監査どおり: 光る物だけが光る)。合成は通常 (暗い破片も描ける)。
const dustMat = new THREE.MeshBasicMaterial({ color: 0xd9c4a0, transparent: true, opacity: 0.8 });
const threadBitMat = new THREE.MeshBasicMaterial({ color: 0xb9a8c4, transparent: true, opacity: 0.9 });
const woodBitMat = new THREE.MeshBasicMaterial({ color: 0x9a6b42, transparent: true, opacity: 0.9 });   // 杼の破片
const crowBitMat = new THREE.MeshBasicMaterial({ color: 0x3a3350, transparent: true, opacity: 0.9 });    // 鴉の紙の破片
const goldBitMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.7), transparent: true, opacity: 0.95 });

const FX_N = 700;
const fxGeo = new THREE.BufferGeometry();
const fxPos = new Float32Array(FX_N * 3);
const fxCol = new Float32Array(FX_N * 3);
const fxSize = new Float32Array(FX_N);
const fxAlpha = new Float32Array(FX_N);
fxGeo.setAttribute('position', new THREE.BufferAttribute(fxPos, 3));
fxGeo.setAttribute('aColor', new THREE.BufferAttribute(fxCol, 3));
fxGeo.setAttribute('aSize', new THREE.BufferAttribute(fxSize, 1));
fxGeo.setAttribute('aAlpha', new THREE.BufferAttribute(fxAlpha, 1));
const fxVel = new Float32Array(FX_N * 3);
const fxLife = new Float32Array(FX_N);
const fxMaxLife = new Float32Array(FX_N);
const fxGrav = new Float32Array(FX_N);
const fxDrag = new Float32Array(FX_N);
const fxSize0 = new Float32Array(FX_N);
const fxSize1 = new Float32Array(FX_N);
const fxA0 = new Float32Array(FX_N);
let fxCursor = 0;
const fxMat = new THREE.ShaderMaterial({
  uniforms: { uScale: { value: 600 } },
  vertexShader: `
    attribute float aSize;
    attribute float aAlpha;
    attribute vec3 aColor;
    uniform float uScale;
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vColor = aColor;
      vAlpha = aAlpha;
      vec4 mv = modelViewMatrix * vec4(position, 1.0);
      gl_PointSize = aSize * uScale / max(1.0, -mv.z);
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: `
    varying vec3 vColor;
    varying float vAlpha;
    void main() {
      vec2 uv = gl_PointCoord - 0.5;
      float d = length(uv);
      // smoothstep は edge0 < edge1 だけが規格保証 (headless ドライバでの未定義動作を避ける)
      float a = (1.0 - smoothstep(0.12, 0.5, d)) * vAlpha;
      if (a < 0.01) discard;
      gl_FragColor = vec4(vColor, a);
    }`,
  transparent: true,
  depthWrite: false,
});
const fxPoints = new THREE.Points(fxGeo, fxMat);
fxPoints.frustumCulled = false;
scene.add(fxPoints);

function fxSpawn(x, y, z, vx, vy, vz, col, size0, size1, life, grav, drag, a0 = 1) {
  const i = fxCursor;
  fxCursor = (fxCursor + 1) % FX_N; // 满杯なら一番古い粒を追い出す
  const i3 = i * 3;
  fxPos[i3] = x; fxPos[i3 + 1] = y; fxPos[i3 + 2] = z;
  fxVel[i3] = vx; fxVel[i3 + 1] = vy; fxVel[i3 + 2] = vz;
  fxCol[i3] = col.r; fxCol[i3 + 1] = col.g; fxCol[i3 + 2] = col.b;
  fxSize0[i] = size0; fxSize1[i] = size1; fxSize[i] = size0;
  fxAlpha[i] = a0;
  fxLife[i] = life; fxMaxLife[i] = life;
  fxGrav[i] = grav; fxDrag[i] = drag; fxA0[i] = a0;
}

// 色のキャッシュ (hex は THREE.Color が linear ワークスペースへ変換する)
const fxDustCol = new THREE.Color(0xd9c4a0);
const fxThreadCol = new THREE.Color(0xb9a8c4);
const fxWoodCol = new THREE.Color(0x9a6b42);
const fxCrowCol = new THREE.Color(0x3a3350);
const fxSpiderCol = new THREE.Color(0xcab8e0);
const fxGoldCol = new THREE.Color(2.2, 1.7, 0.7);          // HDR (bloom にかかる)
const fxOrbCol = new THREE.Color(2.6, 1.9, 0.8);           // HDR
const fxShuttleThreadCol = new THREE.Color(1.7, 1.3, 0.55); // 杼の金の糸 (HDR)

// burst は旧シグネチャを保つ (呼び出し側は変えない)。material で見た目を選ぶ。
function burstStyle(mat) {
  if (mat === dustMat) return { col: fxDustCol, s0: 0.16, s1: 0.34, l0: 0.6, l1: 1.0, g: -1.0, d: 2.2, a: 0.5 };
  if (mat === threadBitMat) return { col: fxThreadCol, s0: 0.08, s1: 0.05, l0: 0.45, l1: 0.75, g: -7, d: 0.8, a: 0.9 };
  if (mat === woodBitMat) return { col: fxWoodCol, s0: 0.08, s1: 0.05, l0: 0.45, l1: 0.75, g: -7, d: 0.8, a: 0.9 };
  if (mat === crowBitMat) return { col: fxCrowCol, s0: 0.08, s1: 0.05, l0: 0.45, l1: 0.75, g: -7, d: 0.8, a: 0.9 };
  if (mat === goldBitMat) return { col: fxGoldCol, s0: 0.09, s1: 0.03, l0: 0.35, l1: 0.6, g: -3, d: 1.2, a: 1 };
  return { col: fxDustCol, s0: 0.1, s1: 0.06, l0: 0.4, l1: 0.6, g: -6, d: 1, a: 0.8 };
}
function burst(pos, n, mat, speed, up = 2) {
  const st = burstStyle(mat);
  for (let i = 0; i < n; i++) {
    fxSpawn(
      pos.x + (Math.random() - 0.5) * 0.2, pos.y + (Math.random() - 0.5) * 0.2, pos.z + (Math.random() - 0.5) * 0.1,
      (Math.random() - 0.5) * speed, Math.random() * up + 0.5, (Math.random() - 0.5) * speed * 0.5,
      st.col, st.s0, st.s1, st.l0 + Math.random() * (st.l1 - st.l0), st.g, st.d, st.a);
  }
}

// 光の玉 (当たった時・糸巻き取得・区切り灯し): 膨れてサッと消える (HDR → bloom)
function fxOrb(pos, scale = 1) {
  fxSpawn(pos.x, pos.y, pos.z, 0, 0.4, 0, fxOrbCol, 0.14 * scale, 0.6 * scale, 0.3, 0, 0, 1);
}

// 光の flash (PointLight 2個プール・指数減衰で消える)。ツムギと足場と敵に一瞬差し当たる。
const fxFlashes = [];
for (let i = 0; i < 2; i++) {
  const L = new THREE.PointLight(0xffc46e, 0, 10, 2);
  scene.add(L);
  fxFlashes.push({ L, t: 0, dur: 1, peak: 0 });
}
function fxFlash(pos, peak = 26, dur = 0.32) {
  let f = fxFlashes[0];
  for (const c of fxFlashes) if (c.t < f.t) f = c; // いちばん早く消える物を再利用
  f.L.position.set(pos.x, pos.y, pos.z + 0.5);
  f.peak = peak; f.dur = dur; f.t = dur;
}

// 倒した敵の糸がほどける: 細い糸くずが外へ舞い、重力弱・抵抗大でゆっくりほどけて落ちる
function fxUnravel(pos, type) {
  const col = type === 'shuttle' ? fxShuttleThreadCol
    : (type === 'spider' ? fxSpiderCol : (type === 'crow' ? fxCrowCol : fxThreadCol));
  for (let i = 0; i < 18; i++) {
    const a = Math.random() * Math.PI * 2, sp = 0.6 + Math.random() * 1.6;
    fxSpawn(pos.x, pos.y, pos.z,
      Math.cos(a) * sp, Math.random() * 1.4 + 0.3, Math.sin(a) * sp * 0.4,
      col, 0.06, 0.035, 1.1 + Math.random() * 0.7, -2.5, 3.2, 0.85);
  }
}

function updateParticles(dt) {
  // gl_PointSize のピクセル換算: 画面高さ / (2・tan(fov/2)) / 距離
  fxMat.uniforms.uScale.value = renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
  for (let i = 0; i < FX_N; i++) {
    if (fxLife[i] <= 0) { fxAlpha[i] = 0; continue; }
    fxLife[i] -= dt;
    if (fxLife[i] <= 0) { fxAlpha[i] = 0; continue; }
    const i3 = i * 3;
    fxVel[i3 + 1] += fxGrav[i] * dt;
    const dr = Math.max(0, 1 - fxDrag[i] * dt);
    fxVel[i3] *= dr; fxVel[i3 + 1] *= dr; fxVel[i3 + 2] *= dr;
    fxPos[i3] += fxVel[i3] * dt; fxPos[i3 + 1] += fxVel[i3 + 1] * dt; fxPos[i3 + 2] += fxVel[i3 + 2] * dt;
    const k = 1 - fxLife[i] / fxMaxLife[i]; // 0→1 (寿命の進み)
    fxSize[i] = fxSize0[i] + (fxSize1[i] - fxSize0[i]) * k;
    // 寿命の後半45%でサッと透明へ
    fxAlpha[i] = fxA0[i] * Math.min(1, fxLife[i] / (0.45 * fxMaxLife[i]));
  }
  fxGeo.attributes.position.needsUpdate = true;
  fxGeo.attributes.aColor.needsUpdate = true;
  fxGeo.attributes.aSize.needsUpdate = true;
  fxGeo.attributes.aAlpha.needsUpdate = true;
  // flash の減衰
  for (const f of fxFlashes) {
    if (f.t > 0) {
      f.t -= dt;
      f.L.intensity = f.t > 0 ? f.peak * Math.exp(-5 * (1 - f.t / f.dur)) * (f.t / f.dur) : 0;
    } else {
      f.L.intensity = 0;
    }
  }
}

// ---------- 鞭の軌跡 (残像リボン・1メッシュ・加算の金の光) ----------
// 回13の事故 (undefined の .x を読む) を防ぐため:
//  (a) 履歴は最初から TRAIL_N 個のオブジェクトで埋める (未定義の slot が作れない)
//  (b) P.whipTip が無ければ何もしない
//  (c) 得られた座標が有限でなければそのフレームはスキップ
const TRAIL_N = 16;
const trailPts = [];
for (let i = 0; i < TRAIL_N; i++) trailPts.push({ x: 0, y: 0, z: 0 });
let trailOn = false;
let trailFade = 0;
const trailPosArr = new Float32Array(TRAIL_N * 2 * 3);
const trailGeo = new THREE.BufferGeometry();
trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPosArr, 3));
{
  const idx = [];
  for (let i = 0; i < TRAIL_N - 1; i++) {
    const a = i * 2;
    idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
  trailGeo.setIndex(idx);
}
const trailMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(2.0, 1.5, 0.55), transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const trailMesh = new THREE.Mesh(trailGeo, trailMat);
trailMesh.frustumCulled = false;
trailMesh.visible = false;
scene.add(trailMesh);
const _tipV = new THREE.Vector3();

function updateWhipTrail(dt, swinging) {
  if (!P.whipTip) return; // 部品が無ければ何もしない (回13の事故の再発防止)
  P.whipTip.getWorldPosition(_tipV);
  if (!Number.isFinite(_tipV.x) || !Number.isFinite(_tipV.y) || !Number.isFinite(_tipV.z)) return;
  if (swinging) {
    if (!trailOn) {
      // 振り始めは現在の鞭の先で履歴を埋める (古い位置からリボンが伸びるのを防ぐ)
      for (const p of trailPts) { p.x = _tipV.x; p.y = _tipV.y; p.z = _tipV.z; }
      trailOn = true;
      trailFade = 1;
    }
    for (let i = TRAIL_N - 1; i > 0; i--) {
      trailPts[i].x = trailPts[i - 1].x;
      trailPts[i].y = trailPts[i - 1].y;
      trailPts[i].z = trailPts[i - 1].z;
    }
    trailPts[0].x = _tipV.x; trailPts[0].y = _tipV.y; trailPts[0].z = _tipV.z;
    trailMat.opacity = 0.8;
    trailMesh.visible = true;
  } else {
    if (trailOn) { trailOn = false; trailFade = 1; }
    if (trailFade > 0) {
      trailFade -= dt / 0.2; // 振り終えたら 0.2秒でサッと收まる
      trailMat.opacity = 0.8 * Math.max(0, trailFade);
      if (trailFade <= 0) trailMesh.visible = false;
    }
  }
  if (!trailMesh.visible) return;
  // リボンの頂点を作り直す: 先ほど (head) 太く、しっぽへ向かって細くなる
  for (let i = 0; i < TRAIL_N; i++) {
    const p = trailPts[i];
    const o = trailPts[Math.max(0, i - 1)];
    const q = trailPts[Math.min(TRAIL_N - 1, i + 1)];
    const dx = q.x - o.x, dy = q.y - o.y;
    const len = Math.hypot(dx, dy);
    let px = 0, py = 1;
    if (len > 1e-5) { px = -dy / len; py = dx / len; } // 退化した向きでは横へ広げる
    const w = 0.012 + 0.095 * (1 - i / (TRAIL_N - 1));
    const a = i * 6;
    trailPosArr[a] = p.x + px * w; trailPosArr[a + 1] = p.y + py * w; trailPosArr[a + 2] = p.z;
    trailPosArr[a + 3] = p.x - px * w; trailPosArr[a + 4] = p.y - py * w; trailPosArr[a + 5] = p.z;
  }
  trailGeo.attributes.position.needsUpdate = true;
}

// ---------- 光る金の糸巻き (集め物・bloom) ----------
const spoolGeo = new THREE.LatheGeometry([
  new THREE.Vector2(0.045, -0.17),
  new THREE.Vector2(0.17, -0.17),
  new THREE.Vector2(0.17, -0.125),
  new THREE.Vector2(0.095, -0.10),
  new THREE.Vector2(0.095, 0.10),
  new THREE.Vector2(0.17, 0.125),
  new THREE.Vector2(0.17, 0.17),
  new THREE.Vector2(0.045, 0.17),
], 14);
// emissive の輝度 ≈0.95 > bloom 閾値 0.85 → 糸巻きだけが光る (回11の監査の方針)
const spoolMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xffd166, emissiveIntensity: 1.4, roughness: 0.3, metalness: 0.5 });

// [x, y] — 足場の上 + 開きの上 (跳び取りの報奨)。stage1 は最初の4つは開始から5秒以内にある。
const S1_SPOOLS = [
  [6, 0.8], [14, 0.8], [24, 0.8], [33, 0.8],
  [42.25, 1.5],             // 最初の穴の上 (蜘蛛の真下 = 危ない所取り)
  [48, 2.2], [57.75, 2.8], [64, 3.4], [74.25, 3.8], [80, 3.4],
  [88.75, 3.4], [95, 2.4], [106.25, 2.8], [112, 2.4],
  [119.75, 2.3],           // 開き 118..121.5 の上 (跳び取り。鴉 127 が近い)
  [135.25, 1.8], [142, 0.8],
];
const S2_SPOOLS = [
  [4, 0.8], [12, 0.8],
  [31, 1.0], [38, 1.0], [45, 1.0],    // 橋1の上
  [57, 0.8], [69.5, 1.0], [80, 1.6],
  [92, 1.7], [99, 1.7], [106, 1.7],   // 橋2の上 (蜘蛛 93/101・杼 108 の間で危ない所取り)
  [117, 1.2],
  [123.2, 1.5],            // 最後の開き 122..124.5 の上 (跳び取り。鴉 123.5 が狙にくる)
  [130, 0.8],
];
// [x, y] — ステージ3 (峠の頂・動く足場の上にも置かる: 乗ったご褒美)。回25でここへ移した:
// InstancedMesh 構築時に全リストが要るため (データは変えていない)。
const S3_SPOOLS = [
  [4, 2.8], [9, 2.8],
  [20, 3.2], [25, 3.2],
  [30.2, 3.6], [37.5, 3.8], [45, 4.0],
  [55, 4.0], [60, 4.0],
  [64.75, 3.6],           // 開き 63..66.5 の上 (跳び取り)
  [70, 3.4], [75, 3.4],
  [85, 3.6], [89.5, 3.6],
  [95.5, 3.9], [102.5, 4.1], [110, 3.9],
  [119, 3.8], [125, 3.8],
  [129.5, 3.9],           // 開き 128..131 の上 (跳び取り。Gの休む所から最後の跳び)
  [135, 3.8],             // 杼 136.5 の手前 (ボスの手前の餌)
];

const spoolItems = [];
for (const [x, y] of S1_SPOOLS) spoolItems.push({ x, y, stage: 1, taken: false, shown: false, ph: Math.random() * 6.28, spin: Math.random() * 6.28 });
for (const [x, y] of S2_SPOOLS) spoolItems.push({ x, y, stage: 2, taken: false, shown: false, ph: Math.random() * 6.28, spin: Math.random() * 6.28 });
for (const [x, y] of S3_SPOOLS) spoolItems.push({ x, y, stage: 3, taken: false, shown: false, ph: Math.random() * 6.28, spin: Math.random() * 6.28 });

// 回25 (I22): 同じ形を InstancedMesh 1個にまとめた (メッシュ52個 → draw call 1)。
// 行列は毎フレーム組み直す (回転+ゆらぐ)。未取得で現在のステージの物だけ scale 1、
// それ以外 (未取得/他のステージ/タイトルで非表示) は scale 0 で隠す。
const spoolIM = new THREE.InstancedMesh(spoolGeo, spoolMat, spoolItems.length);
spoolIM.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
spoolIM.frustumCulled = false; // インスタンスはステージ全体に散るので丸ごとカリングしない
scene.add(spoolIM);
const _spM = new THREE.Matrix4();
const _spQ = new THREE.Quaternion();
const _spE = new THREE.Euler();
const _spP = new THREE.Vector3();
const _spS = new THREE.Vector3();
function spoolSet(i, x, y, spin, scale) {
  _spP.set(x, y, 0);
  _spE.set(0, spin, 0);
  _spQ.setFromEuler(_spE);
  _spS.setScalar(scale);
  _spM.compose(_spP, _spQ, _spS);
  spoolIM.setMatrixAt(i, _spM);
}
for (let i = 0; i < spoolItems.length; i++) spoolSet(i, spoolItems[i].x, spoolItems[i].y, 0, 0); // 初期は全部隠れ (旧 mesh の visible=false と同じ)
spoolIM.instanceMatrix.needsUpdate = true;

function resetSpools(n) {
  for (const s of spoolItems) {
    s.taken = false;
    s.shown = s.stage === n;
  }
}
function updateSpools(dt, t) {
  for (let i = 0; i < spoolItems.length; i++) {
    const s = spoolItems[i];
    if (!s.shown || s.stage !== game.stage || s.taken) {
      spoolSet(i, s.x, s.y, s.spin, 0);
      continue;
    }
    s.spin += dt * 2.2; // 縦の軸まわりに回りながらゆらぐ
    const yy = s.y + Math.sin(t * 2 + s.ph) * 0.08;
    spoolSet(i, s.x, yy, s.spin, 1);
    if (game.phase !== 'play') continue;
    const dx = s.x - player.pos.x, dy = yy - (player.pos.y + 0.7);
    if (dx * dx + dy * dy < 0.81) {
      s.taken = true;
      spoolSet(i, s.x, yy, s.spin, 0);
      game.spools++;
      AudioFX.pickup();
      updateHUD();
      _spP.set(s.x, yy, 0);
      burst(_spP.clone(), 12, goldBitMat, 3, 2); // 金の火花
      fxOrb(_spP, 1);                            // 光の玉
      fxFlash(_spP, 22, 0.3);                    // flash
    }
  }
  spoolIM.instanceMatrix.needsUpdate = true;
}
// ===FX_END===

// 糸の鞭の当たる範囲 (振っている間だけほのかに現れる金の弧)
const whipArcMat = new THREE.MeshBasicMaterial({
  color: new THREE.Color(2.2, 1.6, 0.6), transparent: true, opacity: 0,
  blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
});
const whipArc = new THREE.Mesh(new THREE.RingGeometry(0.86, 1.0, 30, 1, -0.5, 1.0), whipArcMat);
whipArc.visible = false;
scene.add(whipArc);

// ---------- 敵の糸の弾 (毛玉が吐く・滑り中有効で通り抜ける) ----------
const projectiles = [];
const shotGeo = new THREE.SphereGeometry(0.13, 8, 6);
const shotMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.9, 0.75, 1.1) });
function spawnShot(x, y, vx, vy, gy = 0) {
  if (projectiles.length >= 4) return;
  const m = new THREE.Mesh(shotGeo, shotMat);
  m.position.set(x, y, 0);
  scene.add(m);
  projectiles.push({ m, v: new THREE.Vector3(vx, vy, 0), life: 3, gy });
}
function clearProjectiles() {
  for (const p of projectiles) scene.remove(p.m);
  projectiles.length = 0;
}
function updateProjectiles(dt) {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];
    p.life -= dt;
    p.m.position.addScaledVector(p.v, dt);
    p.m.rotation.z += dt * 8;
    let dead = p.life <= 0 || p.m.position.y < p.gy + 0.05 || Math.abs(p.m.position.x - player.pos.x) > 26;
    // 滑りの間 (player.slideT > 0) は弾を抜けられる: 当たり判定を入れない
    if (!dead && (game.phase === 'play' || game.phase === 'boss') && player.inv <= 0 && player.slideT <= 0) {
      const dx = p.m.position.x - player.pos.x, dy = p.m.position.y - (player.pos.y + 0.7);
      if (dx * dx + dy * dy < 0.42) { damage(p.m.position.x); dead = true; }
    }
    if (dead) {
      burst(p.m.position.clone(), 4, threadBitMat, 2.5, 1.5);
      scene.remove(p.m);
      projectiles.splice(i, 1);
    }
  }
}

// ---------- ゲーム状態 ----------
const game = {
  phase: 'title', // title | play | gameOver
  stage: 1,
  hp: 5, maxHp: 5,
  spools: 0,
  defeated: 0,
  falls: 0,
  bossHp: 0,
};

const player = {
  pos: new THREE.Vector3(2, 0, 0),
  vel: new THREE.Vector3(),
  onGround: true,
  jumps: 0,
  facing: 1,
  inv: 0,
  attackT: 0,
  attackDur: 0.28,
  attackHit: false,
  attackStrong: false, // 3连目の强攻か
  comboN: 0,        // 鞭の连续数 (1..3)
  comboT: 0,        // 连续できる残时间 (秒)
  whipBufferT: 0,   // 振る途中の J 押しを次の一撃へ回す犹予
  slideT: 0,        // 滑りの残时间 (秒)
  slideCd: 0,       // 滑りの待ち时间 (秒)
  dustT: 0,         // 滑りの土ぼこりの间隔
  kiteOpen: 0,      // 0=畳み 1=開く
  runPhase: 0,
  jumpBufferT: 0,   // 着地の少し前に押した跳びの猶予 (秒)
  jumpCut: false,   // 押す長さで高さを変える: 離した時のカット済みか
  stretchT: 0,      // 跳んだ直後の伸び
  landT: 0,         // 着地のつぶれ
  hurtT: 0,         // やられた後の反動 (秒)
  standB: null,     // 立っている吊り橋 (揺れる床に跟着するため)
  standP: null,     // 立っている動く足場 (一緒に運ばれるため)
};

const SLIDE_T = 0.38;  // 滑りの時間
const SLIDE_CD = 1.0;  // 滑りから次への待ち (ART: 1秒待つ)

const CHECKPOINT = new THREE.Vector3(2, 0.5, 0); // 最後の区切り (灯りの糸車で変わる)
let gTime = 0; // 経過時間 (bridgeAt などから使う)
let shakeT = 0;
let shakeSeed = 0, prevShakeT = 0; // 揺れの位相 (shakeT が増えた瞬間に選び直す → 揺れている間は滑らか)
let camX = 4, camY = 2.6, camZ = 15;
let camLead = 2.2, camYLead = 0; // 先読み (進む向きと速さで伸ばす・なめらかに)

// ---------- 入力 ----------
const keys = {};
let jumpQueued = false, whipQueued = false, slideQueued = false;
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (!keys[k]) {
    if (k === ' ' || k === 'w' || k === 'arrowup') jumpQueued = true;
    if (k === 'j') whipQueued = true;
    if (k === 'k') slideQueued = true;
    if (k === 'enter') tryStart();
  }
  keys[k] = true;
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
window.addEventListener('pointerdown', () => tryStart());

function tryStart() {
  if (game.phase === 'title' || game.phase === 'gameOver' || game.phase === 'stageClear' || game.phase === 'victory') startGame();
}

// ---------- UI ----------
const hudEl = document.getElementById('hud');
const titleEl = document.getElementById('title');
const goEl = document.getElementById('gameover');
const ballsEl = document.getElementById('balls');
const spoolNum = document.getElementById('spoolNum');
const defeatNum = document.getElementById('defeatNum');
const goStats = document.getElementById('goStats');
const clearEl = document.getElementById('clear');
const clearStats = document.getElementById('clearStats');
const bannerEl = document.getElementById('banner');
const bannerStage = document.getElementById('bannerStage');
const bannerName = document.getElementById('bannerName');
const bannerSub = document.getElementById('bannerSub');
const stageNameEl = document.getElementById('stageName');
const clearTitleEl = document.getElementById('clearTitle');
const clearNoteEl = document.getElementById('clearNote');

// 成績パネルの行 (負け・クリア共用)
function statRow(k, v) {
  return `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span></div>`;
}
const bossBarEl = document.getElementById('bossBar');
const bossFillEl = document.getElementById('bossFill');
for (let i = 0; i < game.maxHp; i++) {
  const d = document.createElement('div');
  d.className = 'ball';
  ballsEl.appendChild(d);
}
function updateHUD() {
  const balls = ballsEl.children;
  for (let i = 0; i < balls.length; i++) balls[i].classList.toggle('empty', i >= game.hp);
  spoolNum.textContent = `×${game.spools}`;
  defeatNum.textContent = String(game.defeated);
}

// ステージの始まりと終わりの大きな表示 (画面の真ん中に一時的に)
let clearPanelTimer = 0;
function showBanner(stageText, nameText, subText, fast) {
  bannerStage.textContent = stageText;
  bannerName.textContent = nameText;
  bannerSub.textContent = subText;
  bannerEl.classList.remove('show', 'fast');
  void bannerEl.offsetWidth; // アニメーションをやり直す
  if (fast) bannerEl.classList.add('fast');
  bannerEl.classList.add('show');
}

// ステージの読み込み: 景色・足場・敵・区切り・ゴールを差し替えて play へ
function loadStage(n) {
  game.phase = 'play';
  game.stage = n;
  const s2 = n === 2, s3 = n === 3;
  worldGroup.visible = !s2 && !s3;
  stage2Group.visible = s2;
  stage3Group.visible = s3;
  bgVillage.visible = !s2 && !s3;
  bgCliffs.visible = s2 || s3;
  platforms = s3 ? S3_PLATFORMS : (s2 ? S2_PLATFORMS : PLATFORMS);
  winds = s3 ? S3_WINDS : (s2 ? S2_WINDS : []);
  checkpoints = s3 ? S3_CHECKPOINTS : (s2 ? S2_CHECKPOINTS : S1_CHECKPOINTS);
  goalX = s3 ? S3_GOAL_X : (s2 ? S2_GOAL_X : GOAL_X);
  // 谷は少し霞を濃くして奥行きを出す (ステージ1では戻す)。頂は空気が澄んで見える
  scene.fog.color.set(s2 ? 0xc97f58 : 0xd98a5f);
  scene.fog.near = s3 ? 30 : (s2 ? 26 : 28);
  scene.fog.far = s3 ? 130 : (s2 ? 110 : 120);
  for (const cp of checkpoints) {
    cp.active = false;
    cp.hub.material = cpDarkHubMat;
  }
  resetStage2();
  resetStage3(); // 動く足場とボスを初期位置へ
  resetSpools(n); // 糸巻きを復活 (ステージ違いの誤取得防止もここ)
  const startY = platforms[0] ? platforms[0].y : 0; // 出発足場の高さでスポーン (ステージ3は y 2.0)
  CHECKPOINT.set(2, startY + 0.5, 0); // 区切りの糸車は取り消し (最初から)
  player.pos.copy(CHECKPOINT);
  player.vel.set(0, 0, 0);
  player.facing = 1;
  player.inv = 0;
  player.attackT = 0;
  player.attackStrong = false;
  player.comboN = 0;
  player.comboT = 0;
  player.whipBufferT = 0;
  player.slideT = 0;
  player.slideCd = 0;
  player.dustT = 0;
  player.kiteOpen = 0;
  player.jumpBufferT = 0;
  player.jumpCut = false;
  player.stretchT = 0;
  player.landT = 0;
  player.hurtT = 0;
  player.standB = null;
  player.standP = null;
  whipArc.visible = false;
  clearProjectiles();
  game.bossHp = 0;
  bossBarEl.classList.add('hidden');
  spawnEnemies(n);
  stageNameEl.textContent = s3 ? 'ステージ3 ・ 峠の頂' : (s2 ? 'ステージ2 ・ 吊り橋の谷' : 'ステージ1 ・ 村の坂道');
  showBanner(s3 ? 'ステージ 3' : (s2 ? 'ステージ 2' : 'ステージ 1'),
    s3 ? '峠の頂' : (s2 ? '吊り橋の谷' : '村の坂道'),
    s3 ? '強い風と動く足場 — 頂の上へ、のぼろう' : (s2 ? '揺れる吊り橋と風の谷を、峠へ向かって越えよう' : '村の坂道を、峠へ向かって走ろう'));
}

function startGame() {
  game.phase = 'play';
  AudioFX.music(true);
  game.hp = game.maxHp;
  game.spools = 0;
  game.defeated = 0;
  game.falls = 0;
  clearTimeout(clearPanelTimer);
  loadStage(1);
  playerGroup.visible = true; // タイトルでは非表示の眺めから、ツムギを再び表示
  titleEl.classList.add('hidden');
  goEl.classList.add('hidden');
  clearEl.classList.add('hidden');
  hudEl.classList.remove('hidden');
  updateHUD();
}

function gameOver() {
  game.phase = 'gameOver';
  AudioFX.over();
  AudioFX.music(false);
  clearTimeout(clearPanelTimer);
  goStats.innerHTML =
    statRow('倒した数', game.defeated) +
    statRow('金の糸巻き', game.spools) +
    statRow('落ちた数', game.falls) +
    statRow('たどり着いた所', `ステージ${game.stage}`);
  goEl.classList.remove('hidden');
  hudEl.classList.add('hidden');
  bossBarEl.classList.add('hidden');
}

// ステージのゴール: ステージ1なら次 (吊り橋の谷) へ、ステージ2なら次 (峠の頂) へ。
// ステージ3にはゴール門がない (頂のボス部屋が終点 — bossHp で決着)。
function stageClear() {
  game.phase = 'stageClear';
  AudioFX.clear();
  clearTimeout(clearPanelTimer);
  if (game.stage === 1) {
    showBanner('ステージクリア', '村の坂道、越えた!', '次へ: 吊り橋の谷', true);
    clearPanelTimer = setTimeout(() => {
      if (game.phase !== 'stageClear') return;
      loadStage(2);
    }, 1900);
    return;
  }
  if (game.stage === 2) {
    showBanner('ステージクリア', '吊り橋の谷、越えた!', '次へ: 峠の頂', true);
    clearPanelTimer = setTimeout(() => {
      if (game.phase !== 'stageClear') return;
      loadStage(3);
    }, 1900);
    return;
  }
  // ステージ3のゴールは通常ボス戦 (victory) で決着するが、もしここに来たら頂の表示にする
  clearTitleEl.textContent = '峠の頂、越えた!';
  clearNoteEl.textContent = '';
  showBanner('ステージクリア', '峠の頂、越えた!', `倒した数 ${game.defeated} ・ のこり糸玉 ${game.hp}`, true);
  clearPanelTimer = setTimeout(() => {
    if (game.phase !== 'stageClear') return;
    clearStats.innerHTML =
      statRow('倒した数', game.defeated) +
      statRow('のこり糸玉', game.hp) +
      statRow('金の糸巻き', game.spools) +
      statRow('落ちた数', game.falls);
    clearEl.classList.remove('hidden');
    hudEl.classList.add('hidden');
  }, 1500);
  burst(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 20, goldBitMat, 5, 3);
  fxOrb(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 1.6);
  fxFlash(player.pos.clone().add(new THREE.Vector3(0, 1, 0)), 30, 0.4);
}

function damage(fromX) {
  if (player.inv > 0 || (game.phase !== 'play' && game.phase !== 'boss')) return;
  game.hp--;
  AudioFX.hurt();
  player.inv = 1.2;
  player.hurtT = 0.35; // 反動の動き
  shakeT = 0.3;
  player.vel.x = (player.pos.x < fromX ? -1 : 1) * 6;
  player.vel.y = 5.5;
  burst(player.pos.clone().add(new THREE.Vector3(0, 0.8, 0)), 8, dustMat, 4, 3);
  updateHUD();
  if (game.hp <= 0) gameOver();
}

function fall() {
  game.falls++;
  AudioFX.fall();
  game.hp--;
  updateHUD();
  if (game.hp <= 0) { gameOver(); return; }
  player.pos.copy(CHECKPOINT);
  // 戻った地点の合図: 灯りの糸車の前で金の糸がほどけて光る (どこから戻ったか即座に読める)
  burst(CHECKPOINT.clone(), 14, goldBitMat, 3, 2);
  fxOrb(CHECKPOINT.clone(), 1.3);
  player.vel.set(0, 0, 0);
  player.inv = 1.5;
  player.slideT = 0;
  player.hurtT = 0;
  player.standB = null;
  player.standP = null;
  shakeT = 0.25;
  clearProjectiles(); // 戻ったら弾は消す (理不尽な被りをなくす)
}

// ---------- 更新 ----------
const GRAV = -30, MOVE = 7, JUMP_V = 11.5, DJUMP_V = 10;

function platformAt(x) {
  for (const p of platforms) {
    if (p.fallen) continue; // 落ちた板は通さない
    if (x >= p.x - 0.15 && x <= p.x + p.w + 0.15) return p;
  }
  return null;
}

function updatePlayer(dt, t) {
  const left = keys['a'] || keys['arrowleft'];
  const right = keys['d'] || keys['arrowright'];
  let ax = (right ? 1 : 0) - (left ? 1 : 0);
  const acting = game.phase === 'play' || game.phase === 'boss'; // ボス戦中でも動ける・振れる
  if (!acting) ax = 0;
  if (ax !== 0 && player.slideT <= 0) player.facing = ax; // 滑り中は向きを固定 (逆向きに入っても後方滑りしない)

  // 滑り (K): 前へ素早く飛び、着地後は少し待つ (slideCd)。滑りの間、敵と糸の弾を抜けられる。
  if (slideQueued && acting && player.onGround && player.slideT <= 0 && player.slideCd <= 0 && player.attackT <= 0) {
    player.slideT = SLIDE_T;
    player.slideCd = SLIDE_CD;
    player.vel.y = 0;
    player.vel.x = player.facing * 13;
    player.stretchT = 0;
    burst(player.pos.clone(), 8, dustMat, 3.5, 1.2);
  }
  slideQueued = false;
  if (player.slideCd > 0) player.slideCd -= dt;

  const sliding = player.slideT > 0;
  if (sliding) {
    // 滑り中: 素早い前へ → しだいに減速 (通常移動のスムージングは使わない)
    player.slideT -= dt;
    const k = Math.max(0, player.slideT / SLIDE_T);
    player.vel.x = player.facing * (4.5 + 8.5 * k);
    player.dustT -= dt;
    if (player.dustT <= 0) {
      player.dustT = 0.07;
      burst(player.pos.clone(), 2, dustMat, 1.5, 0.8);
    }
  } else {
    // 水平 (なめらかに: 走り出しはふんわり、止まりは反応よく but 急停止しない)
    const targetVx = ax * MOVE;
    let rate;
    if (ax === 0) rate = 13;                              // 入力はなし → なめらかに減速
    else if (player.vel.x * ax < 0) rate = 16;            // 逆向きの入力 → しっかりブレーキ
    else rate = 8.5;                                      // 走り出し → 滑らかに加速
    player.vel.x += (targetVx - player.vel.x) * Math.min(1, dt * rate);
  }

  // ジャンプ (押す長さで高さ・着地の少し前の入力は猶予として受け付ける)
  const jumpHeld = !!(keys[' '] || keys['w'] || keys['arrowup']);
  if (jumpQueued && acting) {
    if (player.slideT > 0) player.slideT = 0; // 跳びで滑りを切り上げられる
    if (player.onGround) {
      doJump(JUMP_V);
    } else if (player.jumps < 2) {
      doDoubleJump();
    } else {
      player.jumpBufferT = 0.14; // もう跳べない空中での押し → 着地時に受け付ける
    }
  }
  jumpQueued = false;
  if (player.jumpBufferT > 0) player.jumpBufferT -= dt;

  // 短的な押し = 低い跳び: 上昇中に離したら1回だけカット
  if (!player.onGround && !jumpHeld && !player.jumpCut && player.vel.y > 2.5) {
    player.vel.y *= 0.5;
    player.jumpCut = true;
  }

  // 重力 (2段目の後は凧の布が受けてゆっくり落ちる)
  player.vel.y += GRAV * dt;
  const gliding = !player.onGround && player.jumps >= 2 && player.vel.y < 0 && player.kiteOpen > 0.35;
  if (gliding && player.vel.y < -2.2) {
    player.vel.y += (-2.2 - player.vel.y) * Math.min(1, dt * 10); // -2.2 へなめらかに
  }

  const prevX = player.pos.x, prevY = player.pos.y;
  player.pos.addScaledVector(player.vel, dt);

  // 高い足場の側面は通り抜けない (跳びのぼる。足より上にある間は壁になる)
  for (const p of platforms) {
    if (p.fragile || p.mover) continue; // 薄い板と動く足場は壁にしない
    if (player.pos.y >= p.y - 0.25) continue;
    const L = p.x - 0.3, R = p.x + p.w + 0.3;
    if (player.pos.x > L && player.pos.x < R) {
      if (prevX <= L && player.vel.x > 0) { player.pos.x = L; player.vel.x = 0; }
      else if (prevX >= R && player.vel.x < 0) { player.pos.x = R; player.vel.x = 0; }
    }
  }

  // 風 (ステージ2): 範囲内で押し風が pos を送る (向かい風/oscする風)
  const windVx = windVxAt(player.pos.x, gTime);
  if (windVx !== 0 && acting) player.pos.x += windVx * dt;

  // 着地 (足場と吊り橋の上。上に面があり、今コマは上から来ている時)
  const wasGround = player.onGround;
  player.onGround = false;
  if (player.vel.y <= 0 && player.standB) {
    // 吊り橋の上: 揺れる床に跟着する (板が落ちたら抜けて落ちる)
    const bp = bridgeAt(player.pos.x);
    if (bp) {
      player.pos.y = bp.y;
      player.vel.y = 0;
      player.onGround = true;
      player.jumps = 0;
      player.jumpCut = false;
      const pl = bp.b.planks[bp.i];
      if (pl.fragile && pl.state === 'ok') { pl.state = 'shake'; pl.t = 0.4; }
      if (!wasGround) {
        player.landT = 0.12;
        burst(player.pos.clone(), 6, dustMat, 3, 1.5);
      }
      if (player.jumpBufferT > 0 && acting) {
        player.jumpBufferT = 0;
        doJump(JUMP_V);
      }
    } else {
      player.standB = null;
      // 橋の端と continuous な足場: 高さがほぼ同じなら乗り上げる (揺れで床が
      // 足場よりわずかに低い所でも、谷へ抜けない)
      const gp = platformAt(player.pos.x);
      if (gp && player.pos.y >= gp.y - 0.35 && player.pos.y <= gp.y + 0.2) {
        player.pos.y = gp.y;
        player.vel.y = 0;
        player.onGround = true;
        player.jumps = 0;
        player.jumpCut = false;
        if (gp.fragile && gp.state === 'ok') { gp.state = 'shake'; gp.t = 0.45; }
      }
    }
  } else if (player.vel.y <= 0) {
    const gp = platformAt(player.pos.x);
    const bp = gp ? null : bridgeAt(player.pos.x);
    const gpY = gp ? gp.y : (bp ? bp.y : null);
    const landTol = (gp && gp.mover) ? 0.3 : 0.001; // 動く足場は宽しめ (上がってくる床に取りこぼし防止)
    if (gpY !== null && prevY >= gpY - landTol && player.pos.y <= gpY) {
      player.pos.y = gpY;
      player.vel.y = 0;
      player.onGround = true;
      player.jumps = 0;
      player.jumpCut = false;
      player.standB = bp ? bp.b : null;
      player.standP = (gp && gp.mover) ? gp : null; // 動く足場に乗ったら記録 (一緒に運ばれる)
      if (gp && gp.fragile && gp.state === 'ok') { gp.state = 'shake'; gp.t = 0.45; }
      if (!wasGround) {
        player.landT = 0.12;
        burst(player.pos.clone(), 6, dustMat, 3, 1.5);
      }
      // バッファ: 着地の少し前に押した跳びをその場で受け付ける
      if (player.jumpBufferT > 0 && acting) {
        player.jumpBufferT = 0;
        doJump(JUMP_V);
      }
    }
  }
  if (!player.onGround) { player.standB = null; player.standP = null; }
  if (!player.onGround && player.slideT > 0) player.slideT = 0; // 足場から落ちたら滑りは終わり (待ちは slideCd が続ける)

  // 穴に落ちる (ボス戦中も守る: 万一戦場の外へ落ちても無限落下にならず、区切りからやり直しになる)
  if (player.pos.y < -9 && (game.phase === 'play' || game.phase === 'boss')) fall();

  // 糸の鞭 (J): 前へ伸びて戻る。3回続けて振ると3回目が強い (範囲が広く、全部当たる)。
  if (whipQueued && acting && player.slideT <= 0) {
    if (player.attackT <= 0) startSwing();
    else player.whipBufferT = 0.4; // 振りながらの押し → 次の一撃へ回す
  }
  whipQueued = false;
  if (player.comboT > 0) player.comboT -= dt;
  if (player.whipBufferT > 0) {
    player.whipBufferT -= dt;
    if (player.attackT <= 0 && player.slideT <= 0) { startSwing(); player.whipBufferT = 0; }
  }
  if (player.attackT > 0) {
    player.attackT -= dt;
    const prog = 1 - Math.max(0, player.attackT) / player.attackDur;
    const ext = Math.sin(Math.min(1, prog) * Math.PI); // 伸びて戻る
    // 前へ水平に振り、糸を延ばして戻す
    P.whip.rotation.z = THREE.MathUtils.lerp(1.7, -1.3, Math.min(1, prog * 1.8));
    P.whip.scale.set(1, 0.25 + ext * (player.attackStrong ? 1.5 : 1.05), 1);
    P.armF.rotation.z = THREE.MathUtils.lerp(-1.9, 0.35, Math.min(1, prog * 1.6));
    // 当たる範囲 (ほのかに金の弧で見せる。3回目は大きく明るい)
    const reach = player.attackStrong ? 3.6 : 2.6;
    if (prog > 0.15 && prog < 0.85) {
      whipArc.visible = true;
      whipArc.position.set(player.pos.x + player.facing * 0.3, player.pos.y + 0.7, 0.35);
      whipArc.rotation.y = player.facing > 0 ? 0 : Math.PI;
      whipArc.scale.setScalar(reach * (0.8 + 0.2 * Math.sin(prog * Math.PI)));
      whipArcMat.opacity = Math.sin(prog * Math.PI) * (player.attackStrong ? 0.85 : 0.4);
    } else {
      whipArc.visible = false;
    }
    if (prog > 0.25 && prog < 0.8) {
      const vRange = player.attackStrong ? 1.9 : 1.5;
      for (const e of enemies) {
        if (!e.alive) continue;
        if (!player.attackStrong && player.attackHit) break; // 通常の一撃は1体だけ
        const dx = (e.x - player.pos.x) * player.facing;
        if (dx > -0.4 && dx < reach && Math.abs(e.mesh.position.y - (player.pos.y + 0.7)) < vRange) {
          e.alive = false;
          player.attackHit = true;
          game.defeated++;
          AudioFX.hit();
          // 敵の種ごとに違う破片 (糸くず・木の破片・紙の破片)
          const bitMat = e.type === 'crow' ? crowBitMat : (e.type === 'shuttle' ? woodBitMat : threadBitMat);
          burst(e.mesh.position.clone(), player.attackStrong ? 20 : 12, bitMat, player.attackStrong ? 7 : 5, 3.5);
          fxUnravel(e.mesh.position, e.type); // 糸がほどける (種別ごとの色の糸くず)
          fxOrb(e.mesh.position, player.attackStrong ? 1.5 : 1); // 当たった光
          fxFlash(e.mesh.position, player.attackStrong ? 40 : 26);
          if (e.mesh.parent) e.mesh.parent.remove(e.mesh); // どのステージのグループでも消える
          updateHUD();
          shakeT = Math.max(shakeT, player.attackStrong ? 0.22 : 0.12);
        }
      }
      // ボス (乱れ機) も鞭で打てる: 本体の中心をめがけて
      if (game.phase === 'boss' && boss && !boss.defeated && !player.attackHit) {
        const bdx = (boss.x - player.pos.x) * player.facing;
        const bdy = (BOSS_FLOOR_Y + 2.0) - (player.pos.y + 0.7);
        if (bdx > -0.8 && bdx < reach + 1.3 && Math.abs(bdy) < vRange + 1.1) {
          player.attackHit = true;
          hitBoss(player.attackStrong ? 2 : 1);
        }
      }
    }
    if (player.attackT <= 0) {
      P.whip.rotation.z = 0.4;
      P.whip.scale.set(1, 1, 1);
      P.armF.rotation.z = 0;
      whipArc.visible = false;
      if (player.attackStrong) player.comboN = 0; // 3回目は連続のリセット
    }
  }

  // 凧の布
  const kiteTarget = (!player.onGround && player.jumps >= 2) ? 1 : (player.onGround ? 0.18 : player.kiteOpen);
  player.kiteOpen += (kiteTarget - player.kiteOpen) * Math.min(1, dt * 8);
  P.kite.scale.setScalar(Math.max(0.18, player.kiteOpen));
  P.kite.rotation.z = Math.sin(t * 9) * 0.25 * player.kiteOpen;

  // 無敵の点滅 (完全に隠さず半透明でちかちか・主人公は常に見える)
  if (player.inv > 0) player.inv -= dt;
  const blinkO = player.inv > 0 ? (Math.floor(player.inv * 12) % 2 === 0 ? 1 : 0.35) : 1;
  for (const m of playerMats) m.opacity = blinkO;

  // モーション (部品を動かす: 走る・跳ぶ・鞭・滑り・やられる)
  const speed = Math.abs(player.vel.x);
  player.runPhase += dt * (4 + speed * 1.6);
  const swing = player.onGround ? Math.sin(player.runPhase) * Math.min(1, speed / 4) : 0;
  const moveK = Math.min(1, speed / 4);
  let hurtK = 0;
  if (player.hurtT > 0) { hurtK = player.hurtT / 0.35; player.hurtT -= dt; }

  // 脚 (走りは交互・跳びは畳む・滑りは後ろへ流す)
  P.legL.rotation.z = swing * 0.8;
  P.legR.rotation.z = -swing * 0.8;
  if (!player.onGround && player.slideT <= 0) { P.legL.rotation.z = 0.5; P.legR.rotation.z = -0.3; }
  if (player.slideT > 0) { P.legL.rotation.z = -0.9; P.legR.rotation.z = -0.6; }

  // 腕 (鞭を振っていない間だけ: 走る/跳ぶ/滑る/やられる)
  if (player.attackT <= 0) {
    if (player.slideT > 0) { P.armF.rotation.z = 0.9; P.armB.rotation.z = 1.1; }        // 滑り: 腕を後ろへ流す
    else if (hurtK > 0) { P.armF.rotation.z = -1.1; P.armB.rotation.z = 1.2; }          // やられる: 腕がはねる
    else if (!player.onGround) { P.armF.rotation.z = -0.5; P.armB.rotation.z = 0.7; }   // 跳び: 腕を広げる
    else { P.armF.rotation.z = swing * 0.45; P.armB.rotation.z = -swing * 0.6; }        // 走り: 腕も交互に振れる
  } else {
    P.armB.rotation.z = 0.5;
  }

  // 頭 (走って小刻みに揺れる・やられると後ろへ反る・滑りは前を見る)
  P.head.position.y = 1.5 + Math.abs(Math.sin(player.runPhase)) * 0.03 * moveK;
  if (hurtK > 0) P.head.rotation.z = 0.35 * hurtK;
  else if (player.slideT > 0) P.head.rotation.z = -0.3;
  else P.head.rotation.z = Math.sin(player.runPhase * 2) * 0.05 * moveK;

  // スカーフの尾ひも (速さでたなびく)・凧の尾ひも (開いている間ひらひら)
  P.scarfTail.rotation.z = -0.15 - moveK * 0.5 + Math.sin(player.runPhase * 1.7) * 0.18 * moveK;
  P.kiteTail.rotation.z = Math.sin(t * 10) * 0.3 * player.kiteOpen;

  const bob = (player.onGround && player.slideT <= 0) ? Math.abs(Math.sin(player.runPhase)) * 0.06 * Math.min(1, speed / 4) : 0;

  playerGroup.position.set(player.pos.x, player.pos.y + bob, player.pos.z);
  playerGroup.rotation.y = player.facing > 0 ? 0 : Math.PI;
  // 走りは少し前傾 (左向き反転でも前傾になるよう facing を掛ける)
  // 滑空中は少し後ろに傾く (凧に引かれる感じ)・滑りは低く前へ流れる・鞭は前に傾く・やられると後ろへ反る
  playerGroup.rotation.z = -player.vel.x * 0.012 * player.facing + (gliding ? 0.1 : 0) - (player.slideT > 0 ? 0.28 : 0)
    + (player.attackT > 0 ? -0.1 : 0) + 0.45 * hurtK + (-windVx) * 0.018 * player.facing; // 風にたわむ

  // つぶれとのばし (跳び=縦に伸びる・着地=つぶれる)
  let scaleY = 1, scaleX = 1;
  if (player.stretchT > 0) { player.stretchT -= dt; scaleY = 1.12; scaleX = 0.92; }
  else if (player.landT > 0) { player.landT -= dt; scaleY = 0.86; scaleX = 1.1; }
  if (player.slideT > 0) { scaleY = 0.62; scaleX = 1.12; } // 滑りは低くつぶれて前へ
  playerGroup.scale.set(scaleX, scaleY, scaleX);

  // 鞭の軌跡 (playerGroup の変換が決まった後のため、ここで1回だけ更新する)
  updateWhipTrail(dt, player.attackT > 0);
}

// 鞭の一撃的开始 (連続数と強さを決める)
function startSwing() {
  player.comboN = (player.comboT > 0 && player.comboN > 0 && player.comboN < 3) ? player.comboN + 1 : 1;
  player.attackStrong = player.comboN === 3;
  AudioFX.whip(player.attackStrong);
  player.attackDur = player.attackStrong ? 0.36 : 0.28;
  player.attackT = player.attackDur;
  player.attackHit = false;
  player.comboT = player.attackDur + 0.55; // この秒数の間なら次の一撃へ_Chain_できる
  if (player.comboN === 2) {
    // 3回目が強くなる合い図: 杼持ちで金の小さな火花
    burst(player.pos.clone().add(new THREE.Vector3(player.facing * 0.35, 1.05, 0.25)), 5, goldBitMat, 2, 1);
  }
}

function doJump(v) {
  AudioFX.jump();
  player.vel.y = v;
  player.jumps = 1;
  player.onGround = false;
  player.standB = null; // 吊り橋から跳び立つ
  player.standP = null; // 動く足場から跳び立つ
  player.jumpCut = false;
  player.stretchT = 0.14;
  burst(player.pos.clone(), 5, dustMat, 2.5, 1.5);
}

function doDoubleJump() {
  AudioFX.jump2();
  player.vel.y = DJUMP_V;
  player.jumps = 2;
  player.standB = null;
  player.standP = null;
  player.jumpCut = false;
  player.kiteOpen = 1;   // 凧の布がパッと開く
  player.stretchT = 0.14;
  burst(player.pos.clone().add(new THREE.Vector3(0, 0.9, 0)), 6, dustMat, 2, 1);
}

// --- 糸くずの毛玉: 転がって来る。時々糸の弾を吐く。鞭でいつでも倒せる ---
function updateFuzz(e, dt, t) {
  const dx = player.pos.x - e.x;
  const dist = Math.abs(dx);
  if (dist < 13 && game.phase === 'play') {
    const dir = Math.sign(dx);
    const nx = e.x + dir * 2.1 * dt;
    if (nx > e.minX && nx < e.maxX) { // 足場の端から転げ落ちない
      e.x = nx;
      e.mesh.rotation.z -= dir * (2.1 / 0.55) * dt;
    }
  }
  // 糸の弾 (遠くからゆっくり吐く。直前にぎゅっと縮む合い図あり)
  if (game.phase === 'play') {
    if (e.telegraph > 0) {
      e.telegraph -= dt;
      const s = 1 - 0.22 * Math.sin((1 - Math.max(0, e.telegraph) / 0.4) * Math.PI);
      e.mesh.scale.set(1 + (1 - s) * 0.6, s, 1);
      if (e.telegraph <= 0) {
        e.mesh.scale.set(1, 1, 1);
        const dir = Math.sign(player.pos.x - e.x) || 1;
        const vy = THREE.MathUtils.clamp((player.pos.y + 0.7 - (e.gy + 0.75)) * 1.2, -1.5, 1.5);
        spawnShot(e.x + dir * 0.5, e.gy + 0.75, dir * 6, vy, e.gy);
        e.shootCd = 3.2 + Math.random() * 1.6;
      }
    } else {
      e.shootCd -= dt;
      const d = Math.abs(player.pos.x - e.x);
      if (e.shootCd <= 0 && d > 4.5 && d < 11 && Math.abs(player.pos.y + 0.7 - (e.gy + 0.75)) < 2.2) {
        e.telegraph = 0.4;
      }
    }
  }
  e.wobble += dt * 3;
  e.mesh.position.set(e.x, e.gy + 0.55 + Math.sin(e.wobble) * 0.05, 0);
}

// --- はぐれ杼: 居場所で漂い → 震う合い図 → 一直線に急突進 → 居場所へ戻る。
//     速さが危なさが命。胸の高さを飛ぶので鞭は届くが、タイミングが要る ---
function updateShuttle(e, dt, t) {
  const m = e.mesh;
  if (e.state === 'hover') {
    m.position.y += ((e.gy + 1.15 + Math.sin(t * 2.1 + e.ph) * 0.12) - m.position.y) * Math.min(1, dt * 4);
    m.position.x += (e.homeX - m.position.x) * Math.min(1, dt * 1.2);
    e.cd -= dt;
    const d = player.pos.x - m.position.x;
    if (game.phase === 'play' && e.cd <= 0 && Math.abs(d) > 2.5 && Math.abs(d) < 11) {
      e.state = 'tele'; e.stateT = 0.45;
    }
  } else if (e.state === 'tele') {
    e.stateT -= dt;
    m.position.x += (Math.random() - 0.5) * 0.05; // 震え合い図
    m.rotation.z = Math.sin(t * 42) * 0.14;
    if (e.stateT <= 0) {
      e.state = 'dash';
      e.dir = Math.sign(player.pos.x - m.position.x) || 1;
      burst(m.position.clone(), 4, goldBitMat, 2, 0.6); // 突進の合図 (金の小火花)
    }
  } else if (e.state === 'dash') {
    m.position.x += e.dir * 12 * dt;
    m.position.y += ((e.gy + 1.0) - m.position.y) * Math.min(1, dt * 3);
    m.rotation.z *= 0.8;
    if (Math.abs(m.position.x - player.pos.x) > 13) e.state = 'back';
  } else { // back: 居場所へもどる (休んでいる間だけ安全に近寄れる)
    const dx = e.homeX - m.position.x, dy = (e.gy + 1.15) - m.position.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.35) { e.state = 'hover'; e.cd = 1.5 + Math.random(); m.rotation.z = 0; }
    else { m.position.x += (dx / d) * 5.5 * dt; m.position.y += (dy / d) * 5.5 * dt; }
  }
  // 向き (糸は後ろへ引かれる): 進行方向へ滑らかに反転する
  const moving = e.state === 'dash' ? e.dir
    : (e.state === 'back' ? (Math.sign(e.homeX - m.position.x) || 1) : 0);
  if (moving !== 0) {
    const targetYaw = moving > 0 ? 0 : Math.PI;
    let dyaw = targetYaw - m.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    m.rotation.y += dyaw * Math.min(1, dt * 8);
  }
  e.x = m.position.x;
}

// --- からまり蜘蛛: 天井から糸で下り、漂う。ツムギが真下に来ると素早く下りて寄ってくる。
//     吊っている間 (高い) は鞭が届かない。下りてきた時だけ倒せる ---
function updateSpider(e, dt, t) {
  const m = e.mesh;
  const hangY = e.gy + 3.15;
  if (e.state === 'hang') {
    m.position.y = hangY + Math.sin(t * 1.6 + e.ph) * 0.12;
    m.position.x += Math.sin(t * 0.8 + e.ph) * 0.12 * dt;
    const dx = player.pos.x - m.position.x;
    if (game.phase === 'play' && Math.abs(dx) < 3.4 && player.pos.y < e.gy + 1.2) e.state = 'drop';
  } else if (e.state === 'drop') {
    const dx = player.pos.x - m.position.x;
    m.position.x += THREE.MathUtils.clamp(dx, -1.2, 1.2) * 2.0 * dt; // 狙って寄せる
    m.position.y -= 7.5 * dt;
    if (m.position.y <= e.gy + 0.8) { m.position.y = e.gy + 0.8; e.state = 'lunge'; e.stateT = 1.1; }
  } else if (e.state === 'lunge') {
    e.stateT -= dt;
    const dx = player.pos.x - m.position.x;
    m.position.x += THREE.MathUtils.clamp(dx, -1, 1) * 1.2 * dt; // 低いまま小刻みに寄せる
    m.position.y = e.gy + 0.8 + Math.sin(t * 9) * 0.05;
    if (e.stateT <= 0) e.state = 'climb';
  } else { // climb: 糸をたどって上へもどる (もどっている間も低いので鞭が届く)
    m.position.y += 1.7 * dt;
    if (m.position.y >= hangY) { m.position.y = hangY; e.state = 'hang'; }
  }
  // 脚のゆらぎ (下りが速い時は激しく)
  const legs = m.userData.legs;
  const amp = e.state === 'drop' ? 0.25 : 0.1;
  const spd = e.state === 'drop' ? 14 : 3;
  for (let i = 0; i < legs.length; i++) {
    legs[i].rotation.z = legs[i].userData.baseZ + Math.sin(t * spd + i * 1.7 + e.ph) * amp;
  }
  // 吊り糸を伸ばす/縮める (天井は足場の上から 7.4 とする)
  m.userData.thread.scale.y = Math.max(0.3, (e.gy + 7.4) - (m.position.y + 0.25));
  e.x = m.position.x;
}

// --- 風見の鴉の人形: 空を回って漂い、ツムギを見下ろすと急降下する。
//     回っている間 (高い) は鞭が届かない。急降下の間だけ倒せる ---
function updateCrow(e, dt, t) {
  const m = e.mesh;
  const ax = e.homeX, ay = e.gy + 3.7;
  const idt = 1 / Math.max(dt, 1e-4); // 向き計算の割り算ガード
  let vx = 0, vy = 0;
  if (e.state === 'circle') {
    const px = m.position.x, py = m.position.y;
    e.ang += dt * 2.0;
    m.position.x = ax + Math.cos(e.ang) * 2.6;
    m.position.y = ay + Math.sin(e.ang) * 0.8;
    vx = (m.position.x - px) * idt; vy = (m.position.y - py) * idt;
    e.cd -= dt;
    if (game.phase === 'play' && e.cd <= 0 && Math.abs(player.pos.x - m.position.x) < 9) {
      e.state = 'dive';
      const dx = player.pos.x - m.position.x;
      const dy = (player.pos.y + 0.6) - m.position.y;
      const d = Math.hypot(dx, dy) || 1;
      e.v.set(dx / d * 13, dy / d * 13, 0);
      burst(m.position.clone(), 5, crowBitMat, 2.5, 1); // 急降下 の合図 (紙の破片)
    }
  } else if (e.state === 'dive') {
    const px = m.position.x, py = m.position.y;
    m.position.addScaledVector(e.v, dt);
    vx = (m.position.x - px) * idt; vy = (m.position.y - py) * idt;
    if (m.position.y <= e.gy + 0.45) { m.position.y = e.gy + 0.45; e.state = 'rise'; }
  } else { // rise: 回る空へもどる
    const px = m.position.x, py = m.position.y;
    const dx = ax - m.position.x, dy = ay - m.position.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.4) {
      e.state = 'circle';
      e.cd = 2.4 + Math.random() * 1.4;
      e.ang = Math.atan2((m.position.y - ay) / 0.8, (m.position.x - ax) / 2.6);
    } else {
      m.position.x += (dx / d) * 7 * dt;
      m.position.y += (dy / d) * 7 * dt;
    }
    vx = (m.position.x - px) * idt; vy = (m.position.y - py) * idt;
  }
  // 向き (滑らかに反転) と傾き・羽ばたき
  if (vx !== 0 || vy !== 0) {
    const targetYaw = vx >= 0 ? 0 : Math.PI;
    let dyaw = targetYaw - m.rotation.y;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    m.rotation.y += dyaw * Math.min(1, dt * 6);
    m.rotation.z = THREE.MathUtils.clamp(Math.atan2(vy, Math.max(0.5, Math.abs(vx))), -1.0, 1.0);
  }
  const flapAmp = e.state === 'dive' ? 0.7 : 0.35;
  const flapSpd = e.state === 'dive' ? 16 : 6;
  const flap = Math.sin(t * flapSpd + e.ph) * flapAmp;
  const wings = m.userData.wings;
  wings[0].rotation.x = flap;
  wings[1].rotation.x = -flap;
  e.x = m.position.x;
}

function updateEnemies(dt, t) {
  for (const e of enemies) {
    if (!e.alive) continue;
    if (e.type === 'fuzz') updateFuzz(e, dt, t);
    else if (e.type === 'shuttle') updateShuttle(e, dt, t);
    else if (e.type === 'spider') updateSpider(e, dt, t);
    else updateCrow(e, dt, t);
    // 触れる (滑りの間は敵を抜けられる)。高い所の敵は距離で自動的に外れる
    if (game.phase === 'play' && player.inv <= 0 && player.slideT <= 0) {
      const ddx = e.mesh.position.x - player.pos.x, ddy = e.mesh.position.y - (player.pos.y + 0.7);
      if (ddx * ddx + ddy * ddy < 1.0) damage(e.mesh.position.x);
    }
  }
}

function updateCamera(dt) {
  if (game.phase === 'title') {
    // タイトル: カメラがステージ 1 の上をゆっくり流れる (村→最初の穴のそばまで、往復)
    const drift = 6 + 34 * (0.5 - 0.5 * Math.cos(gTime * 0.08));
    camX += (drift - camX) * Math.min(1, dt * 1.5);
    camY += (3.1 - camY) * Math.min(1, dt * 1.5);
    camZ += (16 - camZ) * Math.min(1, dt * 1.5);
    camera.position.set(camX, camY, camZ);
    camera.lookAt(camX, camY - 0.5, 0);
    skyGroup.position.x = camX;
    bgVillage.position.x = camX * BG_FACTOR;
    mFar.position.x = camX * mFar.userData.factor;
    mMid.position.x = camX * mMid.userData.factor;
    mNear.position.x = camX * mNear.userData.factor;
    sunLight.position.set(camX + 24, 26, 18);
    sunLight.target.position.set(camX, 0, 0);
    rimLight.position.set(camX + 18, 9, -16);
    rimLight.target.position.set(camX, 1, 0);
    return;
  }
  const bossMode = game.phase === 'boss';
  // 先読み: 進む向きと速さに比例して画面の先を見せる (向き反転は camLead のスムージングで飛ばない)
  const speedK = Math.min(1, Math.abs(player.vel.x) / 13);
  const leadT = bossMode ? 0 : player.facing * (2.0 + speedK * 2.3);
  camLead += (leadT - camLead) * Math.min(1, dt * 3);
  // 縦の先読み: 落下中は少し下、上昇中は少し上を覗く (控えめ)
  const ylT = THREE.MathUtils.clamp(player.vel.y * 0.05, -0.45, 0.4);
  camYLead += (ylT - camYLead) * Math.min(1, dt * 3);

  let tx, tz, ty;
  if (bossMode) {
    // ボス戦: 引いて部屋全体を見せる (ART)。焦点はツムギと乱れ機の中間 → 両方が画面に入る。
    const mid = (player.pos.x + BOSS_X) * 0.5;
    tx = THREE.MathUtils.clamp(mid, 144.5, 149.5);
    tz = 18.5;
    ty = 3.0 + Math.max(0, player.pos.y) * 0.4;
  } else {
    tx = player.pos.x + camLead;
    tz = 15;
    ty = 2.4 + Math.max(0, player.pos.y) * 0.55 + camYLead;
  }
  camX += (tx - camX) * Math.min(1, dt * 5);
  camY += (ty - camY) * Math.min(1, dt * 4);
  camZ += (tz - camZ) * Math.min(1, dt * 3);
  // 揺れ:shakeT が増えた瞬間に位相を選び、その間 sin で滑らかに振動 (毎コマ乱数はノイズに見える)。
  // 周波数は 2.7〜3.7 Hz (60fps で 1 周期 ≈16〜22 コマ采样 → エイリアスせず滑かに揺れる)。
  // k*k で早期に減衰 (強い当たりほど長く大的きい揺れは呼び出し側の shakeT の値で決まる)。
  if (shakeT > prevShakeT + 0.01) shakeSeed = Math.random() * 100;
  prevShakeT = shakeT;
  let sx = 0, sy = 0, sr = 0;
  if (shakeT > 0) {
    shakeT -= dt;
    const k = Math.max(0, shakeT);
    sx = Math.sin(gTime * 23 + shakeSeed) * k * k * 0.9;
    sy = Math.sin(gTime * 19 + shakeSeed * 1.7) * k * k * 0.7;
    sr = Math.sin(gTime * 17 + shakeSeed * 2.3) * k * k * 0.014;
  }
  camera.position.set(camX + sx, camY + sy, camZ);
  camera.lookAt(camX + sx, camY - 0.4 + sy, 0);
  camera.rotation.z += sr; // 少し回転も揺らして「ガタッ」という衝撃にする (並進だけでは弱い)

  // 空・太陽・雲はカメラに追う (無限の遠さ)
  skyGroup.position.x = camX;
  // parallax の村 (手前の層) と山・ステージ2の崖の層
  bgVillage.position.x = camX * BG_FACTOR;
  bgCliffs.position.x = camX * BG_FACTOR;
  mFar.position.x = camX * mFar.userData.factor;
  mMid.position.x = camX * mMid.userData.factor;
  mNear.position.x = camX * mNear.userData.factor;
  // 影の光も追う
  sunLight.position.set(camX + 24, 26, 18);
  sunLight.target.position.set(camX, 0, 0);
  rimLight.position.set(camX + 18, 9, -16);
  rimLight.target.position.set(camX, 1, 0);
}

// ---------- ステージ3: 峠の頂 ----------
// 雲の上の峠の頂: 強い突風 (合と余待って越える)、動く足場 (乗って越える)、
// 鴉の人形が多い所。最後にボス部屋 — 「乱れ機」が待っている。
// 注意: このブロックの最上位コードは、参照するすべての変数宣言より後になければならない
// (回15の TDZ 事故: 宣言より前で const を使った行が挿入され、モジュール全体が死んだ)。
const stage3Group = new THREE.Group();
stage3Group.visible = false;
scene.add(stage3Group);

const S3_PLATFORMS = [
  { x: -8,   w: 20,   y: 2.0 },  // A: 出発の岩場 (-8..12)
  { x: 15.5, w: 11.5, y: 2.4 },  // B (15.5..27)
  { x: 51,   w: 12,   y: 3.2 },  // D: 最初の動く足場群の上 (51..63)
  { x: 66.5, w: 11.5, y: 2.6 },  // E (66.5..78)
  { x: 82,   w: 10,   y: 2.8 },  // F (82..92)
  { x: 116,  w: 12,   y: 3.0 },  // G: 2番目の動く足場群の上 (116..128)
  { x: 131,  w: 28,   y: 3.0 },  // H: ボス部屋の高原 (131..159)
];
const S3_GOAL_X = 1e9; // ステージ3にゴール門はない — ボス部屋が終点
const BOSS_TRIGGER_X = 139.5; // 石門をくぐるとボス戦の始まり
const BOSS_X = 150;
const BOSS_FLOOR_Y = 3.0;
const BOSS_MAX_HP = 9;

for (const p of S3_PLATFORMS) {
  const h = 4.5 + p.y;
  const body = new THREE.Mesh(new THREE.BoxGeometry(p.w, h, 7), stoneSideMat);
  body.position.set(p.x + p.w / 2, p.y - h / 2, 0);
  body.receiveShadow = true;
  body.castShadow = true;
  stage3Group.add(body);
  const top = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.3, 0.35, 7.3), rockTopMat);
  top.position.set(p.x + p.w / 2, p.y - 0.17, 0);
  top.receiveShadow = true;
  stage3Group.add(top);
  // 開いた縁の石 (危ない所の合図) — 回25: 変数を集めてループ後に InstancedMesh 1個へ
  for (const edgeX of [p.x + 0.35, p.x + p.w - 0.35]) {
    s3Rocks.push({ x: edgeX, y: p.y + 0.18, z: 2.6, s: 0.42, rx: Math.random(), ry: Math.random() * 3, rz: Math.random() });
  }
}

// --- 動く足場: 広い隙間を乗って越える (レールで動きの範囲を見せる) ---
const S3_MOVER_DEFS = [
  { ox: 30.2,  oy: 2.6, w: 3.0, axis: 'x', range: 1.8, speed: 0.8,  phase: 0.0 },
  { ox: 37.5,  oy: 2.8, w: 3.0, axis: 'y', range: 1.4, speed: 0.9,  phase: 1.2 },
  { ox: 45.0,  oy: 3.0, w: 3.0, axis: 'x', range: 2.0, speed: 1.0,  phase: 2.1 },
  { ox: 95.5,  oy: 2.9, w: 3.0, axis: 'y', range: 1.5, speed: 0.85, phase: 0.6 },
  { ox: 102.5, oy: 3.1, w: 3.0, axis: 'x', range: 2.2, speed: 1.0,  phase: 3.0 },
  { ox: 110.0, oy: 2.9, w: 3.0, axis: 'y', range: 1.3, speed: 0.75, phase: 2.0 },
];
const movers3 = [];
const moverRailMat = new THREE.LineBasicMaterial({ color: 0x9a7a52, transparent: true, opacity: 0.5 });
for (const d of S3_MOVER_DEFS) {
  const p = { x: d.ox, y: d.oy, w: d.w, mover: true, ox: d.ox, oy: d.oy,
              axis: d.axis, range: d.range, speed: d.speed, phase: d.phase, dx: 0, dy: 0, mesh: null };
  const g = new THREE.Group();
  const plank = new THREE.Mesh(new THREE.BoxGeometry(d.w, 0.26, 4.6), woodSideMat);
  plank.castShadow = true;
  plank.receiveShadow = true;
  g.add(plank);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(d.w + 0.14, 0.1, 4.74), darkWoodMat);
  trim.position.y = -0.17;
  g.add(trim);
  const lan = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), lampMat);
  lan.position.set(-d.w / 2 + 0.12, 0.26, 2.1);
  g.add(lan);
  g.position.set(p.x + p.w / 2, p.y - 0.13, 0);
  stage3Group.add(g);
  p.mesh = g;
  // レール: 動きの範囲を見せる (読みやすくするため)
  const rGeo = new THREE.BufferGeometry();
  if (d.axis === 'x') {
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [d.ox - d.range, d.oy - 0.34, -2.3, d.ox + d.range + d.w, d.oy - 0.34, -2.3], 3));
  } else {
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(
      [d.ox + d.w / 2, d.oy - d.range - 0.34, -2.3, d.ox + d.w / 2, d.oy + d.range + 0.3, -2.3], 3));
  }
  const rail = new THREE.Line(rGeo, moverRailMat);
  rail.frustumCulled = false;
  stage3Group.add(rail);
  movers3.push(p);
  S3_PLATFORMS.push(p); // 物理は platformAt で動く足場も見る
}

// --- 風: 頂は強い。突風は「合」と「余白」で、余白に jumping する (読みやすく) ---
const S3_WINDS = [
  { x0: 27,    x1: 50.5, dir: -1, strength: 6.5, speed: 1.15, phase: 0.4, gust: true }, // 1番目の動く足場群: 強い向かい風の突風
  { x0: 92,    x1: 115,  dir: 0,  strength: 6.0, speed: 0.9,  phase: 1.7, osc: true },  // 2番目の動く足場群: 行き来する風
  { x0: 127.5, x1: 133,  dir: -1, strength: 4.5, speed: 1.5,  phase: 0.9, gust: true },  // 頂への最後の一歩
  { x0: 139.5, x1: 158,  dir: -1, strength: 2.2, speed: 1.6,  phase: 0.3, gust: true },  // ボス部屋: 風が舞う
];
// 風の筋 (ステージ2と同じ作り。windStreaks に積んで updateWindStreaks が更新する)
for (const wz of S3_WINDS) {
  const N = 16;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3));
  const mat = new THREE.LineBasicMaterial({ color: 0xf2e5cf, transparent: true, opacity: 0.3 });
  const ls = new THREE.LineSegments(geo, mat);
  ls.frustumCulled = false;
  stage3Group.add(ls);
  const parts = [];
  for (let i = 0; i < N; i++) {
    parts.push({ x: wz.x0 + Math.random() * (wz.x1 - wz.x0), y: 0.3 + Math.random() * 3.2, z: -2 + Math.random() * 4.5, len: 0.5 + Math.random() * 0.9 });
  }
  windStreaks.push({ wz, ls, parts, mat });
}

// --- 金糸巻き: S3_SPOOLS は回25で FX 節 (spoolItems の構築处) へ移した — データは不変 ---

// --- 敵: 頂の波 — 動く足場群+強風が難しい所で、そこに鴉が留まる。
//     区切りの岩場 (B/D/G) は休む所。鴉は難しい所 (動く足場群とF) に5羽。ボスの石門の手前が最後の関 ---
const S3_ENEMIES = [
  { type: 'fuzz', x: 8, gy: 2.0 },      // 易しい: 出発の岩場の毛玉1体
  // 休む: 岩場B (15.5..27・cp 17.5) — 敵なし。糸巻き 20/25 は安全 (旧配置の鴉 20 はここにいて休めなかった)
  { type: 'crow', x: 33, gy: 2.8 },     // 難しい: 1番目の動く足場群の上の鴉 (向かい風の突風)
  { type: 'crow', x: 44, gy: 3.0 },     // 難しい: 2番目の鴉 (動く足場の上)
  { type: 'spider', x: 57, gy: 3.2 },   // 休む→易しい: 岩場Dに吊る蜘蛛 (cp 53) — 吊っている間はおとなしい
  { type: 'fuzz', x: 70, gy: 2.6 },     // 易しい: Eの毛玉1体 (旧配置の鴉 71 から変更)
  { type: 'shuttle', x: 75, gy: 2.6 },  // 難しい: Eの終わりの杼 (糸巻き 75 がすぐ上 = 餌)
  { type: 'crow', x: 87, gy: 2.8 },     // 難しい: Fの鴉+毛玉の組み合わせ
  { type: 'fuzz', x: 89, gy: 2.8 },
  { type: 'crow', x: 99, gy: 3.0 },     // 難しい: 2番目の動く足場群の上の鴉 (oscする風)
  { type: 'crow', x: 106, gy: 3.0 },
  // 休む: 岩場G (116..128・cp 118) — 敵なし。糸巻き 119/125 は安全 (旧配置はここに3体いて休めなかった)
  { type: 'shuttle', x: 136.5, gy: 3.0 }, // 最後: ボスの石門 (139.5) の手前の杼 (糸巻き 135 が餌・区切り 133.5 から離してある)
];

const S3_CHECKPOINTS = [
  makeCpWheel(17.5, 2.4, stage3Group),  // B の上
  makeCpWheel(53, 3.2, stage3Group),    // D の上 (1番目の動く足場群の先)
  makeCpWheel(118, 3.0, stage3Group),   // G の上 (2番目の動く足場群の先)
  makeCpWheel(133.5, 3.0, stage3Group), // ボス部屋の前
];

lampPost(-6.5, 2.0, stage3Group); lampPost(10.8, 2.0, stage3Group);
lampPost(25.8, 2.4, stage3Group);
lampPost(52, 3.2, stage3Group); lampPost(61.8, 3.2, stage3Group);
lampPost(77, 2.6, stage3Group); lampPost(91, 2.8, stage3Group);
lampPost(117, 3.0, stage3Group); lampPost(127, 3.0, stage3Group);
lampPost(133, 3.0, stage3Group); lampPost(137.5, 3.0, stage3Group);

// 石積み (景色) — 回25: ここでも InstancedMesh 1個へ
for (const [cx, cgy] of [[132.5, 3.0], [144.5, 3.0]]) {
  let sy = cgy;
  for (const s of [0.5, 0.38, 0.26]) {
    s3Rocks.push({ x: cx, y: sy + s * 0.7, z: 1.8, s, rx: Math.random(), ry: Math.random() * 3, rz: Math.random() });
    sy += s * 1.1;
  }
}
rockInstanced(s3Rocks, stage3Group);

// ボス部屋の入口の石門
{
  const g = new THREE.Group();
  const postGeo = new THREE.CylinderGeometry(0.16, 0.22, 3.4, 8);
  for (const s of [-1, 1]) {
    const post = new THREE.Mesh(postGeo, stoneSideMat);
    post.position.set(s * 1.7, 1.7, 0);
    post.castShadow = true;
    g.add(post);
    const lantern = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), lampMat);
    lantern.position.set(s * 1.7, 3.5, 0);
    g.add(lantern);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.24, 0.34), stoneSideMat);
  beam.position.y = 3.2;
  g.add(beam);
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.7),
    new THREE.MeshStandardMaterial({ color: COL.indigo, map: weaveTex, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 }));
  banner.position.y = 2.7;
  g.add(banner);
  g.position.set(BOSS_TRIGGER_X - 0.6, BOSS_FLOOR_Y, -0.5);
  stage3Group.add(g);
}

// ボス部屋の右端の糸の壁 (絡まった糸が道を塞ぐ — 引き返せない)
{
  let seed = 424242;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const pts = [], gpts = [];
  for (let i = 0; i < 16; i++) {
    const x = 157.0 + rnd() * 0.6, z = -1.6 + rnd() * 3.2;
    const arr = i % 4 === 0 ? gpts : pts;
    arr.push(x, BOSS_FLOOR_Y, z, x + (rnd() - 0.5) * 0.4, 7.8, z);
  }
  const mk = (arr, color, op) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: op });
    const ls = new THREE.LineSegments(geo, m);
    ls.frustumCulled = false;
    stage3Group.add(ls);
  };
  mk(pts, 0x8d84a8, 0.55);
  mk(gpts, new THREE.Color(1.8, 1.4, 0.6), 0.8);
}

// --- ボス: 乱れ機 — 絡まった糸に破損した大きな機 ---
const boss = {
  x: BOSS_X, y: BOSS_FLOOR_Y,
  hp: BOSS_MAX_HP, phase: 1,
  state: 'idle', stateT: 1.2, hitT: 0,
  defeated: false, defeatT: 0,
  group: null, armL: null, armR: null, wheel: null,
  goldNetMat: null, eyes: [],
  wave: { active: false, x: 0, speed: 0, mesh: null },
  // 糸の網 (phase 3): 印を付けた場に光る網が落ちてくる。金の環 (mark) が前触れ。
  net: { phase: 'idle', x: 0, hitDone: false, mesh: null, mat: null, mark: null, markMat: null },
};
{
  const g = new THREE.Group();
  let seed = 987654321;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  // --- 枠: 壊れた大きな機織り機の骨組み (柱2 + 笠木 + 経梁 + 出しっ柱) ---
  const pillarGeo = new THREE.CylinderGeometry(0.2, 0.3, 5.2, 8);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(pillarGeo, darkWoodMat);
    p.position.set(s * 1.9, 2.6, 0);
    p.rotation.z = s * 0.05; // 内側に傾いて立っている (まだ崩れない)
    p.castShadow = true;
    g.add(p);
    // 柱の上端に巻かれた金の糸 (継ぎ目の飾り)
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.235, 0.235, 0.1, 10), goldMat);
    band.position.set(s * 1.9, 4.72, 0);
    band.rotation.z = s * 0.05;
    g.add(band);
    // 出しっ柱 (柱の足元の斜めの支え)
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.085, 1.7, 6), darkWoodMat);
    brace.position.set(s * 2.5, 0.72, 0);
    brace.rotation.z = -s * 0.62;
    brace.castShadow = true;
    g.add(brace);
  }
  // 笠木 (いちばん上の太い梁) と、その下の細い梁
  const beam = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.3, 0.44), woodSideMat);
  beam.position.set(0, 5.05, 0);
  beam.rotation.z = 0.05;
  beam.castShadow = true;
  g.add(beam);
  const beam2 = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.15, 0.22), darkWoodMat);
  beam2.position.set(0, 4.66, 0);
  beam2.rotation.z = 0.03;
  g.add(beam2);

  // --- 途中で折れた渡し梁: 左半分は柱に付いたまま、右半分は裂け目から垂れる ---
  //     (applyBossPhase で段が進むほど垂れさが強くなる)
  const beamL = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.22, 0.3), woodSideMat);
  beamL.position.set(-0.95, 4.1, 0);
  beamL.castShadow = true;
  g.add(beamL);
  const snap = new THREE.Group();
  snap.position.set(-0.1, 4.1, 0);
  const beamR = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.22, 0.3), woodSideMat);
  beamR.position.set(0.9, 0, 0);
  beamR.castShadow = true;
  snap.add(beamR);
  // 裂け目の尖った端 (折れた面の木くず)。右のは裂け目ごと垂れる
  const jagGeo = new THREE.ConeGeometry(0.09, 0.26, 5);
  const jag1 = new THREE.Mesh(jagGeo, darkWoodMat);
  jag1.position.set(-0.06, 4.1, 0.05);
  jag1.rotation.z = -Math.PI / 2;
  g.add(jag1);
  const jag2 = new THREE.Mesh(jagGeo, darkWoodMat);
  jag2.position.set(0.05, -0.02, -0.05);
  jag2.rotation.z = Math.PI / 2;
  snap.add(jag2);
  g.add(snap);
  boss.snapPivot = snap;

  // --- 経梁 (下の丸太) と、その上に巻かれた半分織りの布巻き ---
  const warpBeam = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.9, 8), darkWoodMat);
  warpBeam.rotation.z = Math.PI / 2;
  warpBeam.position.set(0, 0.55, 0.05);
  warpBeam.castShadow = true;
  g.add(warpBeam);
  const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 1.3, 10),
    new THREE.MeshStandardMaterial({ map: threadTex, roughness: 0.9 }));
  roll.rotation.z = Math.PI / 2;
  roll.position.set(-0.55, 0.79, 0.05);
  g.add(roll);

  // --- 経糸: 経梁から笠木へ張られた縦の糸12本。段が進むと切れて減る ---
  //     (drawRange で頂点を隠す: 列はseedで混ざっているので、減り方がランダムに見える)
  const warpPts = [];
  const order = [];
  for (let i = 0; i < 12; i++) order.push(i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    const tmp = order[i]; order[i] = order[j]; order[j] = tmp;
  }
  for (const i of order) {
    const x = -1.55 + (3.1 * i) / 11;
    const z = (rnd() - 0.5) * 0.3;
    warpPts.push(x, 0.62, z, x + (rnd() - 0.5) * 0.12, 4.5, z);
  }
  const warpGeo = new THREE.BufferGeometry();
  warpGeo.setAttribute('position', new THREE.Float32BufferAttribute(warpPts, 3));
  const warpMat = new THREE.LineBasicMaterial({ color: 0xcfc2a6, transparent: true, opacity: 0.5 });
  const warpLines = new THREE.LineSegments(warpGeo, warpMat);
  warpLines.frustumCulled = false;
  g.add(warpLines);
  boss.warpGeo = warpGeo;

  // --- 切れて垂れた糸の断片 (phase 2 から見せる) ---
  const cutGroup = new THREE.Group();
  const cpts = [], cgpts = [];
  for (let i = 0; i < 10; i++) {
    const x = -1.5 + rnd() * 3.0;
    const len = 0.6 + rnd() * 1.2;
    const arr = i % 4 === 0 ? cgpts : cpts;
    arr.push(x, 4.5, (rnd() - 0.5) * 0.3, x + (rnd() - 0.5) * 0.8, 4.5 - len, (rnd() - 0.5) * 0.3);
  }
  const mkCut = (arr, color, op) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const ls = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color, transparent: true, opacity: op }));
    ls.frustumCulled = false;
    cutGroup.add(ls);
  };
  mkCut(cpts, 0x8d84a8, 0.5);
  mkCut(cgpts, new THREE.Color(1.6, 1.2, 0.5), 0.5);
  cutGroup.visible = false;
  g.add(cutGroup);
  boss.cutGroup = cutGroup;

  // --- 絡まった糸 (灰色 + 金の糸何本か) — 「乱れ」の正体 ---
  const pts = [], gpts = [];
  for (let i = 0; i < 30; i++) {
    const arr = i % 5 === 0 ? gpts : pts;
    arr.push(-1.7 + rnd() * 0.5, 0.5 + rnd() * 3.7, (rnd() - 0.5) * 0.9,
             1.2 + rnd() * 0.5, 0.5 + rnd() * 3.7, (rnd() - 0.5) * 0.9);
  }
  const mkLines = (arr, color, op) => {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: op });
    const ls = new THREE.LineSegments(geo, m);
    ls.frustumCulled = false;
    g.add(ls);
    return m;
  };
  mkLines(pts, 0x8d84a8, 0.55);
  boss.goldNetMat = mkLines(gpts, new THREE.Color(1.8, 1.4, 0.6), 0.55);

  // --- 口金: 経糸の間に吊られた横木。段が進むと片方の糸が切れ、斜めに垂れる ---
  const heddle = new THREE.Group();
  heddle.position.set(0, 4.5, 0.14);
  const cordGeo = new THREE.CylinderGeometry(0.018, 0.018, 1.2, 4);
  for (const s of [-1, 1]) {
    const cord = new THREE.Mesh(cordGeo, darkWoodMat);
    cord.position.set(s * 1.05, -0.6, 0);
    heddle.add(cord);
  }
  const hbar = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.12, 0.12), woodSideMat);
  hbar.position.y = -1.24;
  heddle.add(hbar);
  g.add(heddle);
  boss.heddle = heddle;

  // --- 裂けた布: 渡し梁から吊る麻の白の布切れ3枚 (段ごとに破れて減る) ---
  const clothTex = canvasTexture(64, 128, (g2, w, h) => {
    g2.clearRect(0, 0, w, h);
    g2.fillStyle = '#f2e5cf';
    g2.beginPath();
    g2.moveTo(0, 0);
    g2.lineTo(w, 0);
    g2.lineTo(w, h * 0.6);
    let up = true;
    for (let x = w; x >= 0; x -= 8) {
      g2.lineTo(x, h * (up ? 0.6 + rnd() * 0.12 : 0.62 + rnd() * 0.34));
      up = !up;
    }
    g2.closePath();
    g2.fill();
    g2.globalCompositeOperation = 'source-atop'; // 織り目は布の上だけに (透明部に線を描かない)
    g2.strokeStyle = 'rgba(150,120,90,0.45)';
    g2.lineWidth = 1;
    for (let y = 3; y < h; y += 7) { g2.beginPath(); g2.moveTo(0, y); g2.lineTo(w, y); g2.stroke(); }
    for (let x = 3; x < w; x += 9) { g2.beginPath(); g2.moveTo(x, 0); g2.lineTo(x, h); g2.stroke(); }
    g2.globalCompositeOperation = 'source-over';
  });
  const clothMat = new THREE.MeshStandardMaterial({ map: clothTex, transparent: true, alphaTest: 0.35, side: THREE.DoubleSide, roughness: 0.95, metalness: 0 });
  const clothGeo = new THREE.PlaneGeometry(0.55, 1.2);
  const cloths = [];
  for (const [cx, cz, cr] of [[-1.15, 0.2, 0.05], [-0.35, 0.18, -0.04], [0.55, 0.21, 0.03]]) {
    const c = new THREE.Mesh(clothGeo, clothMat);
    c.position.set(cx, 3.5, cz);
    c.rotation.z = cr;
    g.add(c);
    cloths.push(c);
  }
  boss.cloths = cloths;

  // --- 破損した車 (spoke が1本当たっていない)。枠の右、柱の手前に置く ---
  const wheel = new THREE.Group();
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.08, 8, 26), cpWheelMat);
  wheel.add(rim);
  for (let k = 0; k < 5; k++) {
    const broken = k === 2;
    const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, broken ? 0.8 : 1.62, 5), cpWheelMat);
    const a = (k / 5) * Math.PI;
    sp.rotation.z = a;
    if (broken) sp.position.set(-Math.sin(a) * 0.4, -Math.cos(a) * 0.4, 0);
    wheel.add(sp);
  }
  wheel.position.set(1.25, 2.05, 0.2);
  wheel.rotation.x = 0.12;
  g.add(wheel);
  boss.wheel = wheel;

  // --- 顔: 藍の織り込みの板と、その上の斜めに光る目2つ ---
  //     (ツムギの墨の点や敵の朱の点と違う: 藍のくぼみ (torus) の中の slits の光)
  const headPanel = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 0.16),
    new THREE.MeshStandardMaterial({ color: COL.indigo, map: weaveTex, roughness: 0.85, metalness: 0 })); // 藍の織り込みの板
  headPanel.position.set(-0.15, 3.0, 0.34);
  headPanel.rotation.z = -0.03;
  g.add(headPanel);
  const knot = new THREE.Mesh(new THREE.OctahedronGeometry(0.06), goldMat);
  knot.position.set(-0.15, 2.98, 0.45);
  g.add(knot);
  const bossEyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.55, 0.25) });
  const socketMat = new THREE.MeshStandardMaterial({ color: COL.indigo, roughness: 0.8 });
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    const socket = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.04, 6, 14), socketMat);
    eye.add(socket);
    const slit = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), bossEyeMat);
    slit.scale.set(1.45, 0.5, 0.45);
    slit.rotation.z = s * 0.42; // 内側が下がる怒った角度
    slit.position.z = 0.03;
    eye.add(slit);
    eye.position.set(-0.15 + s * 0.42, 3.02, 0.44);
    g.add(eye);
    boss.eyes.push(eye);
  }
  boss.eyeMat = bossEyeMat;

  // --- 杼の腕2本 (左の腕が薙ぐ。右の腕は垂れてゆらめく) ---
  //     手は先の尖った「船の杼」の形: 体の楕円 + 両端の尖り + 中心の金の糸巻き
  const makeArm = (sx) => {
    const pivot = new THREE.Group();
    pivot.position.set(sx * 1.7, 4.15, 0.1);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.085, 2.3, 6), darkWoodMat);
    arm.position.y = -1.15;
    pivot.add(arm);
    const sh = new THREE.Group();
    sh.position.y = -2.45;
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), woodSideMat);
    body.scale.set(2.5, 0.72, 0.95);
    sh.add(body);
    for (const t of [-1, 1]) {
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.24, 6), darkWoodMat);
      tip.position.x = t * 0.44;
      tip.rotation.z = -t * Math.PI / 2;
      sh.add(tip);
    }
    const wind = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.16, 8), goldMat);
    wind.rotation.x = Math.PI / 2;
    sh.add(wind);
    pivot.add(sh);
    pivot.userData.shuttle = sh;
    g.add(pivot);
    return pivot;
  };
  boss.armL = makeArm(-1);
  boss.armR = makeArm(1);
  boss.shuttleR = boss.armR.userData.shuttle;

  g.position.set(BOSS_X, BOSS_FLOOR_Y, -0.5);
  stage3Group.add(g);
  boss.group = g;
  applyBossPhase(1);

  // 糸の波 (地面を滑って寄ってくる — 跳び越そう!)
  const wGeo = new THREE.BufferGeometry();
  wGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(6), 3));
  const wMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.0, 1.5, 0.55), transparent: true, opacity: 0.95 });
  const waveLine = new THREE.Line(wGeo, wMat);
  waveLine.visible = false;
  waveLine.frustumCulled = false;
  stage3Group.add(waveLine);
  boss.wave.mesh = waveLine;
  // 糸の網: 金の糸で編んだ格子 (縦横+斜め)。落ちて着地する (phase 3)。
  const NW = 3.0, NH = 2.2, NV = 6, NHZ = 5;
  const npts = [];
  for (let i = 0; i <= NV; i++) { const x = -NW / 2 + (NW * i) / NV; npts.push(x, 0, 0, x, NH, 0); }
  for (let j = 0; j <= NHZ; j++) { const y = (NH * j) / NHZ; npts.push(-NW / 2, y, 0, NW / 2, y, 0); }
  npts.push(-NW / 2, 0, 0, NW / 2, NH, 0, NW / 2, 0, 0, -NW / 2, NH, 0); // 斜めの糸2本 (網らしく)
  const nGeo = new THREE.BufferGeometry();
  nGeo.setAttribute('position', new THREE.Float32BufferAttribute(npts, 3));
  const nMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.0, 1.5, 0.55), transparent: true, opacity: 0.95 });
  const netMesh = new THREE.LineSegments(nGeo, nMat);
  netMesh.frustumCulled = false;
  netMesh.visible = false;
  stage3Group.add(netMesh);
  boss.net.mesh = netMesh;
  boss.net.mat = nMat;
  // 着地前の印 (前触れ): 床に光る金の環 + 交差する糸。脈打つ。
  const markG = new THREE.Group();
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6), transparent: true, opacity: 0.8, side: THREE.DoubleSide });
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.15, 1.5, 30), ringMat);
  ring.rotation.x = -Math.PI / 2;
  markG.add(ring);
  const mpts = [-1.5, 0.02, 0, 1.5, 0.02, 0, 0, 0.02, -1.5, 0, 0.02, 1.5];
  const mGeo = new THREE.BufferGeometry();
  mGeo.setAttribute('position', new THREE.Float32BufferAttribute(mpts, 3));
  const mMat = new THREE.LineBasicMaterial({ color: new THREE.Color(2.2, 1.7, 0.6), transparent: true, opacity: 0.9 });
  markG.add(new THREE.LineSegments(mGeo, mMat));
  markG.position.set(BOSS_X, BOSS_FLOOR_Y + 0.06, 0.3);
  markG.visible = false;
  stage3Group.add(markG);
  boss.net.mark = markG;
  boss.net.markMat = ringMat;
}

// 段ごとの壊れ方 (見た目だけ。当たり・状態機械・腕の振り幅は変えない)
// phase 1: 立ったまま (梁は付いてる・経糸は全部ある・目は眠い)
// phase 2: 梁が折れて垂れる・経糸が3本切れる・断片が見える・布が1枚飛ぶ・目が亮る
// phase 3: 梁はほぼ垂直に垂れる・経糸は4本だけ・口金が落ちかかり・布が1枚・杼が斜め・目が最大
function applyBossPhase(ph) {
  const B = boss;
  // 折れた渡し梁の右半分: 段が進むほど垂れる
  B.snapPivot.rotation.z = ph >= 3 ? -1.45 : (ph >= 2 ? -0.7 : 0);
  // 経糸: 頂点を減らして「切れて減る」を見せる (24頂点 = 12本)
  B.warpGeo.setDrawRange(0, ph >= 3 ? 8 : (ph >= 2 ? 16 : 24));
  // 垂れた断片
  B.cutGroup.visible = ph >= 2;
  // 布: 破れて減る
  B.cloths[2].visible = ph < 2;
  B.cloths[1].visible = ph < 3;
  // 口金: 片方の糸が切れ、斜めに垂れて落ちかかり
  B.heddle.rotation.z = ph >= 3 ? 1.1 : (ph >= 2 ? 0.28 : 0);
  B.heddle.position.set(ph >= 3 ? 0.4 : 0, ph >= 3 ? 4.35 : 4.5, 0.14);
  // 右腕の杼: 崩れたように斜めに垂れる
  B.shuttleR.rotation.z = ph >= 3 ? 0.85 : 0;
  // 目の光: 段ごとに亮くなる。phase 1 (輝度≈0.73) は bloom 閾値 0.85 を超えない = 光らない
  if (ph >= 3) B.eyeMat.color.setRGB(2.8, 0.95, 0.35);
  else if (ph >= 2) B.eyeMat.color.setRGB(2.1, 0.7, 0.3);
  else B.eyeMat.color.setRGB(1.5, 0.55, 0.25);
}

// 動く足場の更新 (フレームの先頭で呼ぶ: プレイヤーは一緒に運ばれる)
function updateMovers(t) {
  for (const p of movers3) {
    const off = Math.sin(t * p.speed + p.phase) * p.range;
    const nx = p.axis === 'x' ? p.ox + off : p.ox;
    const ny = p.axis === 'y' ? p.oy + off : p.oy;
    p.dx = nx - p.x;
    p.dy = ny - p.y;
    p.x = nx;
    p.y = ny;
    p.mesh.position.set(p.x + p.w / 2, p.y - 0.13, 0);
    // 乗車: プレイヤーを足場と一緒に運ぶ
    if (player.onGround && player.standP === p) {
      player.pos.x += p.dx;
      player.pos.y = p.y;
      player.vel.y = 0;
    }
  }
}
function resetStage3() {
  for (const p of movers3) {
    p.x = p.ox; p.y = p.oy; p.dx = 0; p.dy = 0;
    p.mesh.position.set(p.x + p.w / 2, p.y - 0.13, 0);
  }
  resetBoss();
}
function resetBoss() {
  const B = boss;
  B.hp = BOSS_MAX_HP;
  B.phase = 1;
  B.state = 'idle';
  B.stateT = 1.2;
  B.hitT = 0;
  B.defeated = false;
  B.defeatT = 0;
  B.wave.active = false;
  B.wave.mesh.visible = false;
  B.net.phase = 'idle';
  B.net.hitDone = false;
  B.net.mesh.visible = false;
  B.net.mark.visible = false;
  B.group.rotation.z = 0;
  B.group.position.set(B.x, BOSS_FLOOR_Y, -0.5);
  B.armL.rotation.z = 0;
  B.armR.rotation.z = 0;
  B.goldNetMat.opacity = 0.55;
  applyBossPhase(1); // 壊れ方は段1に戻る (見た目)
  game.bossHp = 0;
}
function updateBossBar() {
  bossFillEl.style.width = `${Math.max(0, Math.min(1, game.bossHp / BOSS_MAX_HP)) * 100}%`;
}
function startBoss() {
  game.phase = 'boss';
  AudioFX.bossStart();
  game.bossHp = boss.hp;
  applyBossPhase(boss.phase); // 見た目と phase を一致させる (念のため)
  boss.state = 'idle';
  boss.stateT = 1.4;
  bossBarEl.classList.remove('hidden');
  updateBossBar();
  stageNameEl.textContent = 'ボス ・ 乱れ機';
  showBanner('ボス', '乱れ機', '峠の頂、絡まった機が道を塞む', true);
  fxFlash(new THREE.Vector3(boss.x, BOSS_FLOOR_Y + 2.5, 0), 30, 0.5);
  shakeT = 0.4;
}
function hitBoss(n) {
  const B = boss;
  if (B.defeated || game.phase !== 'boss') return;
  AudioFX.hit();
  B.hp -= n;
  game.bossHp = Math.max(0, B.hp);
  updateBossBar();
  const hp = new THREE.Vector3(B.x - 1.0, BOSS_FLOOR_Y + 2.2, 0);
  burst(hp, 14, goldBitMat, 5, 3);
  fxUnravel(hp, 'shuttle');
  fxOrb(hp, 1.4);
  fxFlash(hp, 34, 0.35);
  shakeT = Math.max(shakeT, 0.2);
  B.hitT = 0.25;
  if (B.hp <= 0) { bossDefeated(); return; }
  const ph = B.hp > 6 ? 1 : (B.hp > 3 ? 2 : 3);
  if (ph !== B.phase) {
    B.phase = ph;
    AudioFX.bossPhase(); // 段の変わり目の音
    applyBossPhase(ph); // 段ごとに壊れた見た目へ (見た目だけ)
    B.state = 'idle';
    B.stateT = 0.9;
    shakeT = 0.35;
    burst(hp, 18, threadBitMat, 5, 3);
    fxFlash(hp, 40, 0.4);
    showBanner('乱れ機', ph === 2 ? '糸が締まる' : '糸が乱れる',
      ph === 2 ? '糸を吐き始める' : '頂で糸の網が落ちてくる', true);
  }
}
function bossDefeated() {
  const B = boss;
  AudioFX.bossDown();
  B.defeated = true;
  B.defeatT = 0;
  B.hp = 0;
  game.bossHp = 0;
  updateBossBar();
  clearProjectiles();
  B.wave.active = false;
  B.wave.mesh.visible = false;
  B.net.phase = 'idle';
  B.net.mesh.visible = false;
  B.net.mark.visible = false;
  const hp = new THREE.Vector3(B.x, BOSS_FLOOR_Y + 2.2, 0);
  burst(hp, 26, goldBitMat, 7, 4);
  fxUnravel(hp, 'shuttle');
  fxOrb(hp, 2.0);
  fxFlash(hp, 46, 0.6);
  shakeT = 0.5;
}
function victory() {
  game.phase = 'victory';
  AudioFX.clear();
  AudioFX.music(false);
  bossBarEl.classList.add('hidden');
  clearTitleEl.textContent = '峠の頂、越えた!';
  clearNoteEl.textContent = '頂の糸の風が、これからは自由に抜ける。ツムギの旅は、またここから。';
  showBanner('ステージクリア', '乱れ機、下した!', '糸の風が、頂を自由に抜ける', true);
  const pp = player.pos.clone().add(new THREE.Vector3(0, 1, 0));
  burst(pp, 24, goldBitMat, 5, 3);
  fxOrb(pp, 1.8);
  fxFlash(pp, 34, 0.5);
  clearPanelTimer = setTimeout(() => {
    if (game.phase !== 'victory') return;
    clearStats.innerHTML =
      statRow('倒した数', game.defeated) +
      statRow('のこり糸玉', game.hp) +
      statRow('金の糸巻き', game.spools) +
      statRow('落ちた数', game.falls);
    clearEl.classList.remove('hidden');
    hudEl.classList.add('hidden');
  }, 1600);
}
function updateBoss(dt, t) {
  const B = boss;
  // 敗北アニメ: 傾いて沈む (糸がほどける)
  if (B.defeated) {
    B.defeatT += dt;
    const k = Math.min(1, B.defeatT / 1.3);
    B.group.rotation.z = 0.55 * k;
    B.group.position.y = BOSS_FLOOR_Y - 0.7 * k * k;
    B.snapPivot.rotation.z = -1.5; // 折れた梁は完全に垂れる
    B.eyeMat.color.setRGB(0.55, 0.22, 0.1); // 目が消えていく
    if (B.wave.active) { B.wave.active = false; B.wave.mesh.visible = false; }
    if (B.defeatT > 1.5 && game.phase === 'boss') victory();
    return;
  }
  // ゆらめき・車の回転・被打った時の小刻み
  B.group.position.y = BOSS_FLOOR_Y + Math.sin(t * 1.3) * 0.06;
  B.wheel.rotation.z -= dt * (0.5 + B.phase * 0.3);
  if (B.hitT > 0) {
    B.hitT -= dt;
    B.group.position.x = B.x + (Math.random() - 0.5) * 0.12;
  } else {
    B.group.position.x = B.x;
  }
  // 目: phase が上がると亮く、糸を吐く前にぱたぱた
  const eyeS = 1 + B.phase * 0.25 + (B.state === 'shootTel' ? Math.sin(t * 30) * 0.3 : 0);
  for (const e of B.eyes) e.scale.setScalar(Math.max(0.5, eyeS));
  // 糸の波: 地面を滑って寄ってくる (跳び越すと避けられる)
  if (B.wave.active) {
    B.wave.x -= B.wave.speed * dt;
    B.wave.mesh.visible = true;
    const arr = B.wave.mesh.geometry.attributes.position;
    arr.setXYZ(0, B.x - 0.6, BOSS_FLOOR_Y + 0.12, 0.2);
    arr.setXYZ(1, B.wave.x, BOSS_FLOOR_Y + 0.12 + Math.sin(t * 40) * 0.05, 0.2);
    arr.needsUpdate = true;
    if (game.phase === 'boss' && player.inv <= 0 && player.slideT <= 0 &&
        Math.abs(player.pos.x - B.wave.x) < 0.9 && player.pos.y < BOSS_FLOOR_Y + 0.75) {
      damage(B.wave.x);
    }
    if (B.wave.x < B.x - 10.5 || B.wave.x < BOSS_TRIGGER_X + 0.2) {
      B.wave.active = false;
      B.wave.mesh.visible = false;
    }
  }
  if (game.phase !== 'boss') return;
  // 状態機械: idle → (薙ぎ | 糸を吐く | 網を落とす) → idle … phase が上がると速くなる
  B.stateT -= dt;
  if (B.state === 'idle') {
    B.armL.rotation.z += (0 - B.armL.rotation.z) * Math.min(1, dt * 6);
    B.armR.rotation.z += (Math.sin(t * 1.7) * 0.12 - B.armR.rotation.z) * Math.min(1, dt * 4);
    if (B.stateT <= 0) {
      const r = Math.random();
      if (B.phase >= 3 && r < 0.34) {
        // 糸の網: まず場に印を付けてから網を落とす (phase 3 の切り札)
        B.state = 'netTel';
        B.stateT = 0.9;
        B.net.phase = 'tel';
        B.net.hitDone = false;
        B.net.x = THREE.MathUtils.clamp(player.pos.x + player.vel.x * 0.25, 141.5, 155.0);
        B.net.mark.visible = true;
        B.net.mark.position.x = B.net.x;
        B.net.mark.scale.set(0.8, 1, 0.8);
        burst(new THREE.Vector3(B.x - 1.7, BOSS_FLOOR_Y + 4.2, 0.2), 8, goldBitMat, 2.5, 1.5);
      } else if (B.phase >= 3 && r < 0.66) {
        B.state = 'shootTel';
        B.stateT = 0.55;
      } else if (B.phase >= 2 && r < 0.5) {
        B.state = 'shootTel';
        B.stateT = 0.55;
      } else {
        B.state = 'swingTel';
        B.stateT = Math.max(0.32, 0.55 - B.phase * 0.07);
        // 合い図: 持ち上げた腕の先に金の火花
        burst(new THREE.Vector3(B.x - 1.7 + 1.5, BOSS_FLOOR_Y + 4.7, 0.2), 6, goldBitMat, 2, 1);
      }
    }
  } else if (B.state === 'swingTel') {
    B.armL.rotation.z += (1.35 - B.armL.rotation.z) * Math.min(1, dt * 10);
    if (B.stateT <= 0) {
      B.state = 'swing';
      B.stateT = 0.26;
      B.wave.active = true;
      B.wave.x = B.x - 1.0;
      B.wave.speed = 8 + B.phase * 1.6;
    }
  } else if (B.state === 'swing') {
    B.armL.rotation.z += (-1.9 - B.armL.rotation.z) * Math.min(1, dt * 18);
    if (B.stateT <= 0) {
      B.state = 'idle';
      B.stateT = Math.max(0.55, 1.5 - B.phase * 0.28) + Math.random() * 0.5;
    }
  } else if (B.state === 'shootTel') {
    B.goldNetMat.opacity = 0.55 + (0.55 - Math.max(0, B.stateT)) * 0.9; // 吐く直前に亮る
    if (B.stateT <= 0) {
      B.state = 'shoot';
      B.stateT = 0.3;
      const n = B.phase >= 3 ? 3 : 2;
      for (let k = 0; k < n; k++) {
        spawnShot(B.x - 1.7, BOSS_FLOOR_Y + 2.4, -(5.5 + Math.random() * 2.5),
                  1.2 + Math.random() * 2.6 - k * 1.5, BOSS_FLOOR_Y);
      }
      burst(new THREE.Vector3(B.x - 1.7, BOSS_FLOOR_Y + 2.4, 0), 8, threadBitMat, 3, 1);
    }
  } else if (B.state === 'shoot') {
    B.goldNetMat.opacity += (0.4 - B.goldNetMat.opacity) * Math.min(1, dt * 5);
    if (B.stateT <= 0) {
      B.state = 'idle';
      B.stateT = Math.max(0.5, 1.3 - B.phase * 0.25) + Math.random() * 0.5;
    }
  } else if (B.state === 'netTel') {
    // 前触れ: 金の環が脈打つ・両腕が上げて編む・体の金の糸が亮る
    const k = 1 - Math.max(0, B.stateT) / 0.9; // 0→1
    B.net.markMat.opacity = 0.45 + 0.45 * Math.abs(Math.sin(t * 13));
    const s = 0.8 + 0.3 * k;
    B.net.mark.scale.set(s, 1, s);
    B.armL.rotation.z += (2.5 - B.armL.rotation.z) * Math.min(1, dt * 8);
    B.armR.rotation.z += (-2.5 - B.armR.rotation.z) * Math.min(1, dt * 8);
    B.goldNetMat.opacity = 0.55 + k * 0.7;
    if (B.stateT <= 0) {
      B.state = 'netFall';
      B.stateT = 0.34;
      B.net.phase = 'fall';
      B.net.mesh.visible = true;
      B.net.mesh.position.set(B.net.x, BOSS_FLOOR_Y + 8, 0.2);
      B.net.mark.visible = false;
    }
  } else if (B.state === 'netFall') {
    // 網が落ちてくる (加速)。下端が床に着く。
    const k = 1 - Math.max(0, B.stateT) / 0.34; // 0→1
    B.net.mesh.position.y = (BOSS_FLOOR_Y + 8) - 8 * k * k;
    if (B.stateT <= 0) {
      B.state = 'netLand';
      B.stateT = 0.5;
      B.net.phase = 'land';
      B.net.mesh.position.y = BOSS_FLOOR_Y;
      burst(new THREE.Vector3(B.net.x, BOSS_FLOOR_Y + 0.3, 0.2), 12, goldBitMat, 4, 2);
      fxFlash(new THREE.Vector3(B.net.x, BOSS_FLOOR_Y + 0.5, 0), 24, 0.3);
      shakeT = Math.max(shakeT, 0.18);
    }
  } else if (B.state === 'netLand') {
    // 網が着地: 短い間だけ捕まる (滑りは抜けられる・印の外/高く跳べば安全)
    if (B.stateT > 0.3 && !B.net.hitDone && player.inv <= 0 && player.slideT <= 0 &&
        Math.abs(player.pos.x - B.net.x) < 1.6 && player.pos.y < BOSS_FLOOR_Y + 2.0) {
      B.net.hitDone = true;
      damage(B.net.x);
    }
    const k = Math.max(0, B.stateT) / 0.5;
    B.net.mat.opacity = 0.95 * k;
    if (B.stateT <= 0) {
      B.net.mesh.visible = false;
      B.net.phase = 'idle';
      fxUnravel(new THREE.Vector3(B.net.x, BOSS_FLOOR_Y + 0.6, 0.2), 'shuttle');
      B.state = 'idle';
      B.stateT = Math.max(0.5, 1.3 - B.phase * 0.25) + Math.random() * 0.5;
    }
  }
  // 本体に触れる
  if (player.inv <= 0 && player.slideT <= 0 && Math.abs(player.pos.x - B.x) < 2.1 && player.pos.y < BOSS_FLOOR_Y + 2.2) {
    damage(B.x);
  }
  // ボス部屋: 絡まった糸が右端を塞ぐ (引き返せない)
  if (player.pos.x > 156.2) {
    player.pos.x = 156.2;
    if (player.vel.x > 0) player.vel.x = 0;
  }
}

// ---------- 初期化 ----------
spawnEnemies(1);
playerGroup.position.copy(player.pos);
playerGroup.visible = false; // タイトルはステージ1の眺め (カメラが流れる)。startGame で表示
updateHUD();

// ---------- メインループ ----------
const clock = new THREE.Clock();
let elapsed = 0;

function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.033);
  elapsed += dt;

  gTime = elapsed;

  if (stage3Group.visible) updateMovers(elapsed); // 動く足場は先に動かす (プレイヤーは一緒に運ばれる)
  updatePlayer(dt, elapsed);
  updateEnemies(dt, elapsed);
  updateProjectiles(dt);
  updateParticles(dt);
  updateSpools(dt, elapsed);
  updateCheckpoints(dt, elapsed);
  if (game.stage === 3 && game.phase === 'play' && player.pos.x > BOSS_TRIGGER_X) startBoss();
  if (game.phase === 'boss') updateBoss(dt, elapsed);
  if (stage3Group.visible) updateWindStreaks(dt, elapsed);
  if (stage2Group.visible) {
    updateBridges(dt, elapsed);
    updateFragile(dt);
    updateWindStreaks(dt, elapsed);
    for (const m of mistBands) {
      m.position.x += m.userData.drift * dt;
      if (m.position.x > 90) m.position.x = -90;
    }
  }
  updateCamera(dt);
  updateMotes(dt, elapsed);

  // 糸車の回転 (instanced spokes)・雲の流れ・ゴールの糸車
  bgSpin += dt * 0.6;
  updateBgWheels();
  goalSpokes.rotation.z -= dt * 0.5;
  if (s2GoalSpokes) s2GoalSpokes.rotation.z -= dt * 0.5;
  if (game.phase === 'play' && player.pos.x > goalX) stageClear();
  for (const c of clouds) {
    c.position.x += c.userData.drift * dt;
    if (c.position.x > 110) c.position.x = -110;
  }

  composer.render();
}
frame();

// ---------- 点検用の口 ----------
window.__game = {
  renderer, scene, camera,
  getState() {
    return {
      phase: game.phase,
      stage: game.stage,
      hp: game.hp,
      maxHp: game.maxHp,
      spools: game.spools,
      defeated: game.defeated,
      enemiesAlive: enemies.filter((e) => e.alive).length,
      bossHp: game.bossHp,
      playerPos: { x: player.pos.x, y: player.pos.y, z: player.pos.z },
      falls: game.falls,
    };
  },
  // デバッグ/点検ポート: 直接ステージへ飛べる (回16)
  loadStage,
  debug: {
    get platforms() { return platforms; },
    get winds() { return winds; },
    get game() { return game; },
    get player() { return player; },
    get boss() { return boss; },
    get enemies() { return enemies; },
    hitBoss, // ボスに直接damageを入れる (回17の点検/テスト用)
  },
};