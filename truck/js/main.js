/* 画面の番 (canvas・字・音)。遊びの中身は js/sim.js にある。 */
import { createSim, KINDS } from './sim.js';
import { drawKind } from './kinds.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 1280, H = 720;

/* 種: index.html?seed=7 があればそれ、無ければ毎回ちがう種 */
const params = new URLSearchParams(location.search);
const seed = params.has('seed') ? Number(params.get('seed')) : (Math.random() * 1e9) | 0;

let screen = 'title';   // 'title' | 'play' | 'paused' | 'win' | 'lose'
let sim = null;
let muted = false;
let last = 0, acc = 0;
let wantRot = false, wantDrop = false;   // 回す・落とすのキー (1 回だけ効く)
let departAnim = 0, lastPhase = '';      // 出発の演出の秒
let holdBeep = -1;
const prevStopped = new Set();
let prevFlags = 0;
let shakeT = 0, safeT = 0;               // 重い音の画面の揺れ・セーフ! の表示
let prevFall = 0, prevPlaced = 0, prevHang = false;
const prevCreak = new Set();             // ぐらつき (きしむ音) は家具ごとに 1 回

const hudEls = {};
for (const k of ['stage', 'score', 'retries', 'flags', 'next']) {
  hudEls[k] = document.querySelector(`[data-hud="${k}"]`);
}
const titleEl = document.getElementById('title');
const loseEl = document.getElementById('lose');
const winEl = document.getElementById('win');
const winScoreEl = document.getElementById('winScore');

/* --- 音 (WebAudio でその場で作る。§8 の基本) --- */
let ac = null;
function beep(freq, dur, type = 'sine', vol = 0.15) {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, ac.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(); o.stop(ac.currentTime + dur);
  } catch (e) { /* 音が鳴らなくても遊ぶ */ }
}
/* がしゃん (落ちた音): 短いノイズ + 低い音 */
function noise(dur, vol) {
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext || window.webkitAudioContext)();
    const n = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate);
    const d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const src = ac.createBufferSource(); src.buffer = n;
    const g = ac.createGain(); g.gain.value = vol;
    src.connect(g); g.connect(ac.destination);
    src.start();
  } catch (e) { /* 音が鳴らなくても遊ぶ */ }
}
function snd(kind) {
  switch (kind) {
    case 'drop': beep(320, 0.12, 'sawtooth', 0.05); break;
    case 'light': beep(520, 0.08, 'triangle', 0.12); break;
    case 'mid': beep(200, 0.16, 'square', 0.07); break;
    case 'heavy': beep(85, 0.28, 'sine', 0.25); break;
    case 'flag': beep(880, 0.06, 'triangle', 0.1); break;
    case 'count': beep(660, 0.09, 'square', 0.08); break;
    case 'fall': noise(0.35, 0.12); beep(95, 0.25, 'sawtooth', 0.06); break;
    case 'kacha': beep(1250, 0.05, 'square', 0.04); beep(1870, 0.04, 'square', 0.02); break;
    case 'hyu': beep(620, 0.18, 'sine', 0.04); break;
    case 'creeak': beep(150, 0.25, 'sawtooth', 0.035); break;
    case 'pon': beep(440, 0.16, 'triangle', 0.12); break;
    case 'horn':
      beep(415, 0.32, 'square', 0.1);
      setTimeout(() => beep(415, 0.32, 'square', 0.1), 420);
      break;
    case 'engine': beep(65, 1.4, 'sawtooth', 0.06); break;
    case 'fanfare':
      [523, 659, 784, 1046].forEach((f, i) =>
        setTimeout(() => beep(f, 0.28, 'triangle', 0.12), i * 190));
      break;
  }
}

/* --- 画面の切りかえ --- */
function begin(o) {
  sim = createSim({ seed, ...(o || {}) });
  screen = 'play';
  titleEl.style.display = 'none';
  loseEl.style.display = 'none';
  winEl.style.display = 'none';
  prevStopped.clear(); prevFlags = 0; holdBeep = -1;
  departAnim = 0; lastPhase = '';
  shakeT = 0; safeT = 0;
  prevFall = 0; prevPlaced = 0; prevHang = false;
  prevCreak.clear();
  muted = false;                        // もう一度では、音は戻す (点検で見る)
  beep(660, 0.08, 'triangle');
}
function showTitle() {
  sim = null;
  screen = 'title';
  titleEl.style.display = '';
}

window.__game = {
  getState() { return { screen, sim, muted }; },
  begin,
  KINDS,
};

/* --- キー (§2) --- */
const keys = { left: false, right: false };
addEventListener('keydown', (e) => {
  const k = e.key;
  if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(k)) e.preventDefault();
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = true;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = true;
  if (!e.repeat && (k === 'ArrowUp' || k === 'w' || k === 'W' || k === 'x' || k === 'X')) wantRot = true;
  if (!e.repeat && (k === 'ArrowDown' || k === 's' || k === 'S' || k === ' ')) wantDrop = true;
  if (k === 'Enter') {
    if (screen === 'title' || screen === 'lose' || screen === 'win') begin({ seed });
  }
  if (k === 'Escape') {
    if (screen === 'play') screen = 'paused';
    else if (screen === 'paused') screen = 'play';
  }
  if (k === 'm' || k === 'M') muted = !muted;
});
addEventListener('keyup', (e) => {
  const k = e.key;
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') keys.left = false;
  if (k === 'ArrowRight' || k === 'd' || k === 'D') keys.right = false;
});
document.querySelector('[data-btn="start"]').addEventListener('click', () => begin({ seed }));
for (const b of document.querySelectorAll('[data-btn="retry"]')) {
  b.addEventListener('click', () => begin({ seed }));
}

/* --- 描画 (昼の住宅街とトラック)。家具の絵は js/kinds.js の drawKind --- */
function drawHouse(x, w, top, wall, roof) {
  const bottom = 560;
  ctx.fillStyle = wall;
  ctx.fillRect(x, top + 44, w, bottom - top - 44);
  ctx.fillStyle = roof;
  ctx.beginPath();
  ctx.moveTo(x - 16, top + 44);
  ctx.lineTo(x + w / 2, top);
  ctx.lineTo(x + w + 16, top + 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#33424f';
  ctx.fillRect(x + w * 0.16, top + 70, w * 0.2, 42);
  ctx.fillRect(x + w * 0.64, top + 70, w * 0.2, 42);
  ctx.fillStyle = '#7a4a30';
  ctx.fillRect(x + w * 0.42, bottom - 64, w * 0.16, 64);
}
function drawTree(x) {
  ctx.fillStyle = '#6b4a2e';
  ctx.fillRect(x - 5, 500, 10, 60);
  ctx.fillStyle = '#4e8a4a';
  ctx.beginPath(); ctx.arc(x, 468, 34, 0, Math.PI * 2); ctx.fill();
}
const STAGE_NAMES = ['軽トラ', '2 トン', '2 トン (段)', '4 トン (かたむき)', '4 トン (ゆれ)'];
const TILT = 0.0349;  // 荷台が後ろへ 2 度 (§4 面 4)

function drawTruck(bw, bx, feat = 'none', off = 0) {
  /* 運転台 (前の左。軽トラの cab) */
  ctx.fillStyle = '#3f5a78';
  ctx.fillRect(bx - 128, 472, 120, 176);
  ctx.fillStyle = '#bfe4f2';
  ctx.fillRect(bx - 112, 486, 88, 52);
  ctx.fillStyle = '#2f4256';
  ctx.fillRect(bx - 128, 636, 120, 12);
  /* 荷台 (面の幅 §4 で。上の面は y = 560)。
     くせは荷台の絵の中だけ: かたむき 2 度・ゆれは上下 off・段は真ん中に高さ 16 幅 80 */
  ctx.save();
  ctx.translate(bx + bw / 2, 600 + off);
  if (feat === 'tilt') ctx.rotate(TILT);
  ctx.fillStyle = '#4a6b8a';
  ctx.fillRect(-bw / 2, -40, bw, 88);
  ctx.fillStyle = '#2f4256';
  ctx.fillRect(-bw / 2, -54, 14, 14);           // 左のふち (高さ 14)
  ctx.fillRect(bw / 2 - 14, -54, 14, 14);       // 右のふち
  if (feat === 'step') {
    ctx.fillStyle = '#3a5570';
    ctx.fillRect(-40, -56, 80, 16);             // 真ん中の段 (高さ 16・幅 80)
  }
  ctx.restore();
  /* 車輪 */
  const wheels = [bx - 70, bx + bw * 0.22, bx + bw * 0.78];
  ctx.fillStyle = '#26333f';
  for (const wx of wheels) {
    ctx.beginPath(); ctx.arc(wx, 652, 26, 0, Math.PI * 2); ctx.fill();
  }
  ctx.fillStyle = '#8b98a5';
  for (const wx of wheels) {
    ctx.beginPath(); ctx.arc(wx, 652, 10, 0, Math.PI * 2); ctx.fill();
  }
}
function drawScene() {
  /* 重い音を置いた時の画面の揺れ (2px・0.15 秒) */
  ctx.save();
  if (shakeT > 0) ctx.translate((Math.random() - 0.5) * 4, (Math.random() - 0.5) * 4);
  /* 空 (平均の明るさ 110〜190 の昼) */
  const sky = ctx.createLinearGradient(0, 0, 0, 560);
  sky.addColorStop(0, '#7fbcdc');
  sky.addColorStop(1, '#c0dcee');
  ctx.fillStyle = sky;
  ctx.fillRect(-4, -8, W + 8, 568);
  /* 昼の住宅街: 家と木 */
  drawHouse(40, 240, 250, '#c8a888', '#9a4a42');
  drawHouse(430, 260, 220, '#d4b898', '#6a4a7a');
  drawHouse(880, 250, 255, '#ccb090', '#40688a');
  drawTree(360); drawTree(780); drawTree(1230);
  /* 歩道と道 */
  ctx.fillStyle = '#9aa0a6';
  ctx.fillRect(-4, 560, W + 8, 80);
  ctx.fillStyle = '#7a7f85';
  ctx.fillRect(-4, 640, W + 8, 84);
  ctx.strokeStyle = '#e8e4d8';
  ctx.setLineDash([30, 24]);
  ctx.beginPath(); ctx.moveTo(0, 680); ctx.lineTo(W, 680); ctx.stroke();
  ctx.setLineDash([]);
  if (!sim) return;
  /* トラック (出発では走り去る 2.5 秒の演出) */
  ctx.save();
  const bw = sim.bed.w;
  let bx = (W - bw) / 2;
  if (sim.phase === 'depart') bx -= (departAnim / 2.5) * 1700;
  /* くせ: ゆれ (§4 面 5) は sim と同じ式で上下に動かす (5 秒ごと 0.6 秒・3 回/秒・2px) */
  let off = 0;
  if (sim.bed.feat === 'shake') {
    const st = sim.time % 5;
    if (st < 0.6) off = 2 * Math.sin(Math.PI * 6 * st);
  }
  drawTruck(bw, bx, sim.bed.feat, off);
  /* 5 本の旗の竿 (区切りの真ん中。竿は線の高さの所。荷台と together にゆれる) */
  const ly = 560 - sim.bed.line;
  for (let i = 0; i < 5; i++) {
    const fx = bx + bw * (i + 0.5) / 5;
    ctx.strokeStyle = '#33475c';
    ctx.beginPath(); ctx.moveTo(fx, ly + off); ctx.lineTo(fx, ly - 26 + off); ctx.stroke();
    ctx.fillStyle = sim.flags[i] ? '#e8542f' : '#8b98a5';
    ctx.beginPath();
    ctx.moveTo(fx, ly - 26 + off); ctx.lineTo(fx + 18, ly - 20 + off); ctx.lineTo(fx, ly - 14 + off);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  /* 積み上げの線 (点線。横いっぱいの画面の点) */
  ctx.strokeStyle = '#33475c';
  ctx.setLineDash([8, 10]);
  ctx.beginPath(); ctx.moveTo(0, ly); ctx.lineTo(W, ly); ctx.stroke();
  ctx.setLineDash([]);
  /* 落とした家具 (形ごとの絵) */
  for (const p of sim.pieces) drawKind(ctx, p.kind, p.x, p.y, p.a);
  /* つり下げ中の家具: フックと、真下から荷台までの薄い縦の点線 (§1) */
  if (sim.hang) {
    const h = sim.hang;
    ctx.strokeStyle = 'rgba(51,71,92,0.5)';
    ctx.setLineDash([4, 8]);
    ctx.beginPath(); ctx.moveTo(h.x, 108); ctx.lineTo(h.x, 560); ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = '#2f4256';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(h.x, 0); ctx.lineTo(h.x, 38); ctx.stroke();
    ctx.beginPath(); ctx.arc(h.x, 46, 8, 0.3, Math.PI * 1.6); ctx.stroke();
    drawKind(ctx, h.kind, h.x, 80, h.rot * Math.PI / 2);
  }
  /* 出発の数え (§5): 3・2・1 を大きく */
  if (sim.phase === 'play' && sim.hold > 0 && sim.hold < 3) {
    const n = Math.ceil(3 - sim.hold);
    ctx.font = 'bold 96px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f2f6f9';
    ctx.strokeText(String(n), 640, 320);
    ctx.fillStyle = '#e8542f';
    ctx.fillText(String(n), 640, 320);
    ctx.textAlign = 'left';
  }
  /* intro: 面の情報 (トラックの名前・線の高さ・要る旗の数 §9)。字は下の帯にだけ */
  if (sim.phase === 'intro') {
    const txt = `面 ${sim.stage + 1}: ${STAGE_NAMES[sim.stage]} ・ 線 ${sim.bed.line}px ・ 旗 ${sim.bed.need} 本`;
    ctx.font = 'bold 26px sans-serif';
    const tw = ctx.measureText(txt).width + 36;
    ctx.fillStyle = 'rgba(34,48,60,0.92)';
    ctx.fillRect(640 - tw / 2, 654, tw, 42);
    ctx.fillStyle = '#f2f6f9';
    ctx.textAlign = 'center';
    ctx.fillText(txt, 640, 683);
    ctx.textAlign = 'left';
  }
  /* 次の家具の絵 (下の帯の右下。§1) */
  if (sim.next != null) drawKind(ctx, sim.next, 1010, 680, 0, 0.42);
  /* セーフ! (ぐらっとして止まった時。§6)。字は積む所の真ん中に大きい字 */
  if (safeT > 0) {
    ctx.globalAlpha = Math.min(1, safeT * 2);
    ctx.font = 'bold 64px sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#f2f6f9';
    ctx.strokeText('セーフ!', 640, 250);
    ctx.fillStyle = '#2e9e4f';
    ctx.fillText('セーフ!', 640, 250);
    ctx.textAlign = 'left';
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawTitle() {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, '#7fbcdc');
  sky.addColorStop(1, '#c0dcee');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#7a7f85';
  ctx.fillRect(0, 640, W, 80);
  /* トラックの絵 (題の飾り) */
  ctx.fillStyle = '#4a6b8a';
  ctx.fillRect(440, 460, 400, 110);
  ctx.fillStyle = '#2f4256';
  ctx.fillRect(440, 446, 14, 14);
  ctx.fillRect(826, 446, 14, 14);
  ctx.fillStyle = '#33475c';
  ctx.beginPath(); ctx.arc(520, 585, 26, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(760, 585, 26, 0, Math.PI * 2); ctx.fill();
}

function updateHud() {
  if (!sim) return;
  hudEls.stage.textContent = `面 ${sim.stage + 1}`;
  hudEls.score.textContent = `点 ${sim.score}`;
  const r = Math.max(0, Math.min(3, sim.retries | 0));
  hudEls.retries.textContent = 'やり直し ' + '◯'.repeat(r) + '・'.repeat(3 - r);
  const up = sim.flags.filter(Boolean).length;
  hudEls.flags.textContent = `旗 あと ${Math.max(0, sim.bed.need - up)} 本`;
  hudEls.next.textContent = `次の家具: ${sim.next + 1} 番`;
}

/* 止まった・旗・数えの音を、前より増えた時に鳴らす */
function events() {
  /* ぐらつき (§8): 回る速さが 0.04 を超えたその時に、1 回だけきしむ音 */
  for (const p of sim.pieces) {
    if (!p.stopped && p.maxAv > 0.04 && !prevCreak.has(p.id)) {
      prevCreak.add(p.id);
      snd('creeak');
    }
  }
  /* 止まった: 重さの数 (density × 1000) で 3 段の音。重い音は画面が 2px 揺れる */
  for (const p of sim.pieces) {
    if (p.stopped && !prevStopped.has(p.id)) {
      prevStopped.add(p.id);
      const wt = (p.mass * 1000) / (p.w * p.h);
      snd(wt < 0.6 ? 'light' : wt < 1.1 ? 'mid' : 'heavy');
      if (wt >= 1.1) shakeT = 0.15;     // どすん: 画面が 2px 揺れる 0.15 秒
      if (p.maxAv > 0.04) { safeT = 1.0; snd('pon'); }  // ぐらっとして止まった: セーフ!
    }
  }
  if (sim.count.placed > prevPlaced) { snd('hyu'); prevPlaced = sim.count.placed; }
  if (!!sim.hang !== prevHang) { if (sim.hang) snd('kacha'); prevHang = !!sim.hang; }
  const up = sim.flags.filter(Boolean).length;
  if (up > prevFlags) snd('flag');
  prevFlags = up;
  const n = sim.hold > 0 && sim.hold < 3 ? Math.ceil(3 - sim.hold) : -1;
  if (n !== holdBeep) { if (n > 0) snd('count'); holdBeep = n; }
  if (sim.count.fall > prevFall) snd('fall');
  prevFall = sim.count.fall;
}

function showEnd() {
  loseEl.style.display = sim.phase === 'lose' ? '' : 'none';
  winEl.style.display = sim.phase === 'win' ? '' : 'none';
  if (winScoreEl) winScoreEl.textContent =
    `点 ${sim.score}・運んだ家具 ${sim.count.placed} 個`;
}

/* --- 1 本ループ (1/60 秒ずつ。1 コマで 5 刻みまで。経った時間で進める) --- */
function frame(now) {
  requestAnimationFrame(frame);
  if (!last) last = now;
  const dt = Math.min(0.1, (now - last) / 1000);
  acc += dt;
  last = now;
  let steps = 0;
  while (acc >= 1 / 60 && steps < 5) {
    acc -= 1 / 60;
    steps++;
    if (screen === 'play' && sim) {
      const move = keys.left ? -1 : keys.right ? 1 : 0;
      sim.step({ move, rot: wantRot, drop: wantDrop });
      wantRot = false; wantDrop = false;
      events();
      if (sim.phase !== lastPhase) {
        if (sim.phase === 'depart') { departAnim = 0; snd('horn'); snd('engine'); }
        if (sim.phase === 'win') snd('fanfare');
        lastPhase = sim.phase;
      }
      if (sim.phase === 'win') { screen = 'win'; showEnd(); }
      if (sim.phase === 'lose') { screen = 'lose'; showEnd(); }
    }
  }
  if (sim && sim.phase === 'depart') departAnim += dt;
  shakeT = Math.max(0, shakeT - dt);
  safeT = Math.max(0, safeT - dt);
  if (screen === 'title') drawTitle();
  else drawScene();
  updateHud();
}
requestAnimationFrame(frame);