// 開始・入力・コマ送りのループ・画面の切り替え。計算は sim.js、描きは view.js。
import { createSim, DT, TOOL_NAMES } from './sim.js';
import { createView } from './view.js';
import { createAudio } from './audio.js';
import { renderCards } from './cards.js';
import { updateHud } from './hud.js';
import { renderEndStats, slamStamp } from './screens.js';
import { hordePressure, hordeDir, stepInterval, stepIntensity, STEP_MIN } from './footsteps.js';

// URL: ?seed=7 / ?t=240&tools=neji3,spana2 / &hp=1
function readParams() {
  const q = new URLSearchParams(location.search);
  const seed = parseInt(q.get('seed') || '1', 10) || 1;
  const time = Math.max(0, parseFloat(q.get('t') || '0') || 0);
  const hp = q.get('hp') != null ? Math.max(1, parseInt(q.get('hp'), 10) || 1) : null;
  const tools = {};
  if (q.get('tools')) {
    for (const part of q.get('tools').split(',')) {
      const m = /^([a-z]+)(\d)$/.exec(part.trim());
      if (m && TOOL_NAMES.includes(m[1])) tools[m[1]] = parseInt(m[2], 10);
    }
  }
  return { seed, time, hp, tools };
}

const params = readParams();
const canvas = document.getElementById('game');
const view = createView(canvas);
const audio = createAudio();

let screen = 'title';       // 'title' | 'play' | 'choice' | 'win' | 'lose' | 'paused'
let sim = null;
let choiceAt = 0;           // 3 択が出てから 0.3 秒は受けない
let acc = 0;
let lastStep = 0;           // 群れの足音を鳴らした時刻 (秒。A13)
const DIRV = { x: 0, z: 0 }; // 足音をパンする向き (A13 5 周目。使い回し)

const $ = (id) => document.getElementById(id);
const screens = { title: $('screen-title'), choice: $('screen-choice'), win: $('screen-win'), lose: $('screen-lose'), paused: $('screen-paused') };
const hud = $('hud');

function setScreen(name) {
  screen = name;
  // 始めの画面だけカメラの姿勢を別にする (A15)。遊びのカメラは RULES 1 のとおり。
  view.setCamMode(name === 'title' ? 'title' : 'play');
  for (const k of Object.keys(screens)) screens[k].classList.toggle('hidden', k !== name);
  hud.classList.toggle('hidden', !(name === 'play' || name === 'choice' || name === 'paused'));
  if (name === 'choice') showCards();
  // 終わり (勝ち・負け): 点・倒した数・時間・工具ごとの倒した数を数え上げで (A12)。
  if (name === 'lose') {
    $('lose-line').textContent = loseLine();
    renderEndStats($('lose-stats'), sim);
    slamStamp($('lose-stamp'));
  }
  if (name === 'win') { renderEndStats($('win-stats'), sim, { bonus: true }); slamStamp($('win-stamp')); }
}

// 始めの画面の後ろ (A12): 動く庭とロボットたち。种つきのデモ sim を
// 裏で進めて描くだけ。getState() の sim は RULES 11 どおり null のまま。
// 体力は很大なので倒れず、ねじ飛ばしだけでロボットを倒し続ける。
// 3 択が出たら 1 番目を選び、勝ち・負けになったら別の种で作り直す。
let demo = null;
let demoSeed = params.seed + 1000;
let demoAcc = 0;
function newDemo() {
  demo = createSim(demoSeed++, { time: 0, hp: 100000, maxHp: 100000 });
  demoAcc = 0;
}
newDemo();
// A05 2 周目: 始めの画面で開いても camera が 'play' のままだった (setScreen を
// 一度も呼ばなかった為)。始めの画面の姿勢 (A15) をその場で立てる。
setScreen('title');

// A12 5 周目: 題の字を 1 文字ずつ .tch に分ける (css の打ち出した鉄の字)。
// 回転と上下のずれは文字の番地から決める (決定的・毎回同じ形)。
function stampTitle() {
  const h1 = document.querySelector('#title-plate h1');
  const txt = h1.textContent;
  h1.textContent = '';
  for (let i = 0; i < txt.length; i++) {
    const s = document.createElement('span');
    s.className = 'tch';
    s.textContent = txt[i];
    const rot = (((i * 37) % 5) - 2) * 0.4;   // -0.8〜0.8 度
    const dy = (((i * 53) % 3) - 1);          // -1〜1 px
    s.style.transform = 'rotate(' + rot + 'deg) translateY(' + dy + 'px)';
    h1.appendChild(s);
  }
}
stampTitle();

function loseLine() {
  const lines = [
    'ねじに踏まれて、あっけなく転んだ。',
    'ロボットに床磨きを頼まれた。',
    '工具の箱が、いちばん最初にやられた。',
  ];
  return lines[(sim ? sim.kills : 0) % lines.length];
}

function startGame(fresh) {
  // もう一度は、すぐ 0:00 から始まる (RULES 8)。URL の ?t= は最初の开始にだけ使う。
  sim = createSim(params.seed, { time: fresh ? 0 : params.time, tools: params.tools, hp: params.hp });
  acc = 0;
  setScreen('play');
}

// 3 択の荷札 (A09)。選んでいる札は .sel で大きくなる (← → で動かす)。
let cursor = 0;
function markSel() {
  const row = $('cards');
  Array.prototype.forEach.call(row.children, (el, i) =>
    el.classList.toggle('sel', i === cursor));
}
function showCards() {
  renderCards($('cards'), sim);
  cursor = 0;
  markSel();
  choiceAt = performance.now();
}

function pick(i) {
  if (screen !== 'choice' || !sim || !sim.choices) return;
  if (performance.now() - choiceAt < 300) return;   // 0.3 秒は受けない
  sim.choose(i);
  if (sim.phase === 'play') setScreen('play');
}

// 入力: 動くのは矢印か WASD。離すとその場ですぐ止まる。
const keys = new Set();
// A14: 毎コマ新品の [dx,dz] を返すと 60 個/秒 になる。使い回しの DIR に入れる。
const DIR = [0, 0];
function inputDir() {
  let dx = 0, dz = 0;
  if (keys.has('ArrowLeft') || keys.has('a')) dx -= 1;
  if (keys.has('ArrowRight') || keys.has('d')) dx += 1;
  if (keys.has('ArrowUp') || keys.has('w')) dz -= 1;   // 上 = 奥 (z が減る)
  if (keys.has('ArrowDown') || keys.has('s')) dz += 1;
  if (touchDir.active) { dx += touchDir.x; dz += touchDir.z; }
  DIR[0] = dx; DIR[1] = dz;
  return DIR;
}

window.addEventListener('keydown', (ev) => {
  const k = ev.key;
  audio.unlock();   // 最初のキーの後に鳴り始める (RULES 10)
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) ev.preventDefault();
  if (k === 'Enter') {
    if (screen === 'title') startGame(false);
    else if (screen === 'lose' || screen === 'win') startGame(true);
    else if (screen === 'choice') pick(cursor);
    return;
  }
  if (screen === 'choice' && (k === 'ArrowLeft' || k === 'ArrowRight' ||
      k === 'a' || k === 'd')) {
    cursor = (cursor + (k === 'ArrowLeft' || k === 'a' ? 2 : 1)) % 3;
    markSel();
    return;
  }
  if (k === 'Escape') {
    if (screen === 'play') setScreen('paused');
    else if (screen === 'paused') setScreen('play');
    return;
  }
  if (k === 'm' || k === 'M') { audio.toggle(); updateSound(); return; }   // 音の切り替え
  if (screen === 'choice' && ['1', '2', '3'].includes(k)) { pick(parseInt(k, 10) - 1); return; }
  keys.add(k.length === 1 ? k.toLowerCase() : k);
});
window.addEventListener('keyup', (ev) => {
  keys.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
});
// クリックでも鳴り始める (最初のキーかクリックの後)。
window.addEventListener('pointerdown', () => audio.unlock());

// 音の表示 (M で消せる)。
function updateSound() {
  $('hud-sound').textContent = audio.isMuted() ? '音: 消音 (M)' : '音: 入 (M)';
}
updateSound();

// 指: 触れた所からの向き。
const touchDir = { active: false, x: 0, z: 0, ox: 0, oy: 0 };
canvas.addEventListener('touchstart', (ev) => {
  const t = ev.changedTouches[0];
  touchDir.active = true; touchDir.ox = t.clientX; touchDir.oy = t.clientY;
  touchDir.x = 0; touchDir.z = 0;
  ev.preventDefault();
}, { passive: false });
canvas.addEventListener('touchmove', (ev) => {
  const t = ev.changedTouches[0];
  const dx = t.clientX - touchDir.ox, dy = t.clientY - touchDir.oy;
  const d = Math.hypot(dx, dy);
  if (d > 24) { touchDir.x = dx / d; touchDir.z = dy / d; }
  ev.preventDefault();
}, { passive: false });
canvas.addEventListener('touchend', () => { touchDir.active = false; touchDir.x = 0; touchDir.z = 0; });

// 押せる物は HTML で置く。
document.querySelector('[data-btn="start"]').addEventListener('click', () => startGame(false));
document.querySelectorAll('[data-btn="retry"]').forEach((b) =>
  b.addEventListener('click', () => startGame(true)));
document.querySelector('[data-btn="resume"]').addEventListener('click', () => setScreen('play'));
$('cards').addEventListener('click', (ev) => {
  const card = ev.target.closest('[data-card]');
  if (card) pick(parseInt(card.dataset.card, 10));
});
// 触れた札も選んでいる札にする (大きくなる)。
$('cards').addEventListener('pointerover', (ev) => {
  const tag = ev.target.closest('[data-card]');
  if (tag) { cursor = parseInt(tag.dataset.card, 10); markSel(); }
});


// ループ: sim を 1/60 秒刻みで進めて (1 コマで 5 刻みまで)、描くだけ。
let prev = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dtReal = Math.min(0.1, (now - prev) / 1000);
  prev = now;

  if (screen === 'play' && sim && sim.phase === 'play') {
    acc += dtReal;
    let steps = 0;
    const [dx, dz] = inputDir();
    while (acc >= DT && steps < 5) {
      sim.step(dx, dz);
      acc -= DT;
      steps++;
      if (sim.phase !== 'play') break;
    }
    if (sim.phase === 'choice') setScreen('choice');
    else if (sim.phase === 'lose') setScreen('lose');
    else if (sim.phase === 'win') setScreen('win');
  }

  // 音の目印を鳴らす (RULES 10)。sim は純粋なので、鳴らすのはここだけ。
  // 目印の x・z (出来事の場所) を主人公からのずれにして渡す (左右のパン。A02 3 周目)。
  if (sim && sim.sfx && sim.sfx.length > 0) {
    // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
    const evs = sim.sfx;
    for (let i = 0; i < evs.length; i++) {
      const ev = evs[i];
      audio.play(ev.k, ev.n,
        ev.x != null ? ev.x - sim.player.x : undefined,
        ev.z != null ? ev.z - sim.player.z : undefined);
    }
    evs.length = 0;
  }

  // 群れの足音 (A13): 近い敵が多いほど速く・強く低い音が鳴る。
  // 鳴らす間隔は js/footsteps.js の純粋な計算。デモ (始めの画面) では鳴らさない。
  if (screen === 'play' && sim && sim.phase === 'play') {
    const t = now / 1000;
    const c = hordePressure(sim);
    // A13 5 周目: 間隔に少しゆらぎ (機械的でない歩み) と、近い群れの方へのパン。
    if (c >= STEP_MIN && t - lastStep >= stepInterval(c) * (0.88 + 0.24 * Math.random())) {
      lastStep = t;
      const dir = hordeDir(sim, DIRV);
      audio.play('horde', stepIntensity(c),
        dir ? dir.x : undefined, dir ? dir.z : undefined);
    }
  }

  if (screen === 'title' && demo) {
    // 始めの画面: デモを 1/60 秒刻みで進めて描く (音は鳴らさない)。
    demoAcc += dtReal;
    let steps = 0;
    while (demoAcc >= DT && steps < 5) {
      if (demo.phase === 'choice') demo.choose(0);
      // A12 2 周目: デモの主人公は「3 秒歩いて 2 秒止まる」を向きの変わった前で繰り返す。
      // 動き回ると敵 (主人公より遅い) がつかえなくて倒れる数が減る為。
      else if (demo.phase === 'play') {
        const c = Math.floor(demo.time / 5), ph = demo.time % 5;
        if (ph < 3) { const g = c * 2.399; demo.step(Math.sin(g), Math.cos(g)); }
        else demo.step(0, 0);
      }
      else { newDemo(); break; }
      demoAcc -= DT;
      steps++;
    }
    if (demo.sfx.length > 0) demo.sfx.length = 0;
    view.sync(demo, now / 1000);
  } else if (sim) {
    view.sync(sim, now / 1000);
    updateHud(sim);
  }
  view.render();
}
requestAnimationFrame(frame);

// RULES 11: window.__game = { renderer, scene, camera, getState }。
window.__game = {
  renderer: view.renderer,
  scene: view.scene,
  camera: view.camera,
  getState: () => ({ screen, sim }),
};