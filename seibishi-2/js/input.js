// 入力: キー・クリック・指の操作 (main.js から分けた。1 file 400 行の決まり)。
// DOM の出来事と音の切り替えだけ。遊びの計算 (js/sim/) は変えない。
import { tryToggleSuit } from './suitui.js';   // 091b: G キーで作業服の色 (js/view/suit.js)
import { createPad } from './pad.js';          // 094a: ゲームパッド ( js/pad.js)
import { createPauseUi } from './pause.js';    // 094b: 止めた画面 (js/pause.js)
import { createTouch } from './touch.js';      // 094d: 指の棒 (js/touch.js)
export function createInput(opts) {
  const { audio, ensureMusic, getScreen, setScreen, startGame, pick, stagePick,
    canvas, getMusic, getPortAmb } = opts;
  const $ = (id) => document.getElementById(id);

  // 094b: 止めた画面 (P か Esc)。js/pause.js が自分ではたらく (キーも受け取る)。
  const pauseUi = createPauseUi(document.body, { getScreen, setScreen });

  // 入力: 動くのは矢印か WASD。離すとその場ですぐ止まる。
  const keys = new Set();
  // A14: 毎コマ新品の [dx,dz] を返すと 60 個/秒 になる。使い回しの DIR に入れる。
  const DIR = [0, 0];
  // 094d: 指の棒は js/touch.js (丸い棒が出て、動かした向きが動く向き)。
  const touch = createTouch({ canvas, getScreen });
  function inputDir() {
    let dx = 0, dz = 0;
    if (keys.has('ArrowLeft') || keys.has('a')) dx -= 1;
    if (keys.has('ArrowRight') || keys.has('d')) dx += 1;
    if (keys.has('ArrowUp') || keys.has('w')) dz -= 1;   // 上 = 奥 (z が減る)
    if (keys.has('ArrowDown') || keys.has('s')) dz += 1;
    const [tx, tz] = touch.dir();
    dx += tx; dz += tz;
    const [px, pz] = pad.dir();   // 094a: パッドはキーと合わせて足す (大きく動かした方が勝つ)
    dx += px; dz += pz;
    DIR[0] = dx; DIR[1] = dz;
    return DIR;
  }

  // 3 択の札の選び札 (A09)。選んでいる札は .sel で大きくなる (← → で動かす)。
  let cursor = 0;
  function markSel() {
    const row = $('cards');
    Array.prototype.forEach.call(row.children, (el, i) =>
      el.classList.toggle('sel', i === cursor));
  }
  function resetSelection() { cursor = 0; markSel(); }
  function moveCursor(d) { cursor = (cursor + d + 3) % 3; markSel(); }

  // 094a: ゲームパッド。キーと同じはたらきを callback で届ける ( js/pad.js)。
  const pad = createPad({
    getScreen,
    startGame,
    pickCurrent: () => pick(cursor),
    setScreen,
    stagePick,
    moveCursor,
  });

  // 音の表示 (M で消せる)。始めの画面の右下にも同じ表示がある (021)。
  function updateSound() {
    const t = audio.isMuted() ? '音: 消音 (M)' : '音: 入 (M)';
    $('hud-sound').textContent = t;
    $('title-sound').textContent = t;
  }

  window.addEventListener('keydown', (ev) => {
    const k = ev.key;
    const screen = getScreen();
    audio.unlock();   // 最初のキーの後に鳴り始める (RULES 10)
    ensureMusic();    // 曲も unlock の後に作る (018)
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(k)) ev.preventDefault();
    if (k === 'Enter') {
      if (screen === 'title') startGame(false);
      else if (screen === 'lose' || screen === 'win') startGame(true);
      else if (screen === 'choice') pick(cursor);
      return;
    }
    // 035a: 始めの画面では、左右 (A・D) で札を動かし、1・2 で選ぶ。
    if (screen === 'title') {
      if (k === 'ArrowLeft' || k === 'a' || k === 'A') { stagePick.move(-1); return; }
      if (k === 'ArrowRight' || k === 'd' || k === 'D') { stagePick.move(1); return; }
      if (k === '1' || k === '2') { stagePick.selectIndex(parseInt(k, 10) - 1); return; }
    }
    if (screen === 'choice' && (k === 'ArrowLeft' || k === 'ArrowRight' ||
        k === 'a' || k === 'd')) {
      moveCursor(k === 'ArrowLeft' || k === 'a' ? -1 : 1);
      return;
    }
    // 091b: G キーで作業服の色 (始めの画面と遊びの中)。金色は 10,000 体で使える。
    if (k === 'g' || k === 'G') {
      if (screen === 'title' || screen === 'play') tryToggleSuit();
      return;
    }
    // 094b: P でも遊びの中は止まる。止めた画面の P・Esc・Enter は js/pause.js が受ける。
    if (k === 'p' || k === 'P') {
      if (screen === 'play') setScreen('paused');
      return;
    }
    if (k === 'Escape') {
      if (screen === 'play') setScreen('paused');
      else if (screen === 'lose' || screen === 'win') setScreen('title');   // 035a: 場所を選ぶ
      return;
    }
    if (k === 'm' || k === 'M') {   // 音の切り替え
      audio.toggle();
      const music = getMusic(), portAmb = getPortAmb();
      if (music) music.setMuted(audio.isMuted());
      if (portAmb) portAmb.setMuted(audio.isMuted());
      updateSound();
      return;
    }
    if (screen === 'choice' && ['1', '2', '3'].includes(k)) { pick(parseInt(k, 10) - 1); return; }
    keys.add(k.length === 1 ? k.toLowerCase() : k);
  });
  window.addEventListener('keyup', (ev) => {
    keys.delete(ev.key.length === 1 ? ev.key.toLowerCase() : ev.key);
  });
  // クリックでも鳴り始める (最初のキーかクリックの後)。
  window.addEventListener('pointerdown', () => { audio.unlock(); ensureMusic(); });

  // 押せる物は HTML で置く。
  document.querySelector('[data-btn="start"]').addEventListener('click', () => startGame(false));
  document.querySelectorAll('[data-btn="retry"]').forEach((b) =>
    b.addEventListener('click', () => startGame(true)));
  // 035a: 終わり (勝ち・負け) の「場所を選ぶ」で始めの画面へもどる。
  document.querySelectorAll('[data-btn="stagetitle"]').forEach((b) =>
    b.addEventListener('click', () => setScreen('title')));
  $('cards').addEventListener('click', (ev) => {
    const card = ev.target.closest('[data-card]');
    if (card) pick(parseInt(card.dataset.card, 10));
  });
  // 触れた札も選んでいる札にする (大きくなる)。
  $('cards').addEventListener('pointerover', (ev) => {
    const tag = ev.target.closest('[data-card]');
    if (tag) { cursor = parseInt(tag.dataset.card, 10); markSel(); }
  });

  return { inputDir, resetSelection, updateSound };
}
