// 094b: 止めた画面 (js/pause.js)。遊びの中で P か Esc を押すと止まる。
//   後ろの遊びが見えるまま、うすい幕 #5f8ea6 を 30%。まん中に板
//   (はば 420・高さ 360・紙 #dcc894・ふち 4px #2a2230)。上に «ひとやすみ»
//   (44px の太字・#2a2230)。
//   ボタンは 3 つを縦に (はば 300・高さ 56・あき 12):
//   «つづける (P)» (#ff8a1f に白)・«設定 (O)»・«場所を選ぶ (Esc)»
//   (この 2 つは #cdb67d に #2a2230)。上下のキーで選び、Enter で決める。
//   選んでいる物はふち 4px #ff5a1f。
//   «つづける» はすぐ動き出さない: まん中に 3・2・1 を 0.5 秒ずつ出してから動く。
//   «場所を選ぶ» は始めの画面へもどる。«設定» は js/settingsui.js の板を開く
//   (丸い «設定» ボタンはこの画面では出さない — 板の中にある為)。
//   窓から離れた時 (visibilitychange で見えなくなった時・blur) は、遊びの間だけ
//   自分で止まる。遊びの計算 (js/sim/) は変えない。
const BOARD_W = 420, BOARD_H = 360;   // 画面 1280 × 720 の時の大きさ
const BTN_W = 300, BTN_H = 56, BTN_GAP = 12;
const COUNT_STEP = 500;               // 3・2・1 の間 (ミリ秒)
const ITEMS = [
  { id: 'resume', label: 'つづける (P)', bg: '#ff8a1f', fg: '#ffffff' },
  { id: 'settings', label: '設定 (O)', bg: '#cdb67d', fg: '#2a2230' },
  { id: 'stage', label: '場所を選ぶ (Esc)', bg: '#cdb67d', fg: '#2a2230' },
];
const FONT = '"Hiragino Kaku Gothic ProN","Yu Gothic","Noto Sans JP",sans-serif';

// createPauseUi(body, { getScreen, setScreen }) → { open(), close(), isOpen(), getCount() }。
// DOM だけ。毎コマの仕事はない (3・2・1 は setTimeout)。
export function createPauseUi(body, opts) {
  if (typeof document === 'undefined' || !body || !opts) {
    return { open() {}, close() {}, isOpen: () => false, getCount: () => null };
  }
  const { getScreen, setScreen } = opts;

  // --- 幕 (うすい #5f8ea6 の 30%。後ろの遊びが見える) ---
  const overlay = document.createElement('div');
  overlay.style.cssText =
    'position:fixed;inset:0;z-index:90;background:rgba(95,142,166,0.30);' +
    'display:none;align-items:center;justify-content:center;';
  body.appendChild(overlay);

  // --- 板 (はば 420・高さ 360・紙 #dcc894・ふち 4px #2a2230) ---
  const board = document.createElement('div');
  board.style.cssText =
    'width:' + BOARD_W + 'px;height:' + BOARD_H + 'px;box-sizing:border-box;background:#dcc894;' +
    'border:4px solid #2a2230;border-radius:14px;padding:18px 0 0;display:flex;flex-direction:column;' +
    'align-items:center;gap:18px;font-family:' + FONT + ';';
  const title = document.createElement('div');
  title.textContent = 'ひとやすみ';
  title.style.cssText =
    'font-size:44px;font-weight:800;color:#2a2230;text-shadow:0 0 4px #fff,0 1px 0 #fff;';
  board.appendChild(title);

  // --- ボタン 3 つ (縦に。選んでいる物はふち 4px #ff5a1f) ---
  const btnEls = [];
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-direction:column;align-items:center;gap:' + BTN_GAP + 'px;';
  for (let i = 0; i < ITEMS.length; i++) {
    const it = ITEMS[i];
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = it.label;
    b.style.cssText =
      'width:' + BTN_W + 'px;height:' + BTN_H + 'px;box-sizing:border-box;border-radius:10px;' +
      'background:' + it.bg + ';color:' + it.fg + ';cursor:pointer;font-family:' + FONT + ';' +
      'font-size:22px;font-weight:800;padding:0;text-shadow:0 1px 0 ' + (it.id === 'resume' ? '#00000033' : '#ffffff55') + ';';
    b.addEventListener('click', () => { sel = i; render(); activate(i); });
    box.appendChild(b);
    btnEls.push(b);
  }
  board.appendChild(box);
  overlay.appendChild(board);

  // --- 3・2・1 のまん中の大きな字 (つづけるを選んだ時だけ出る) ---
  const countEl = document.createElement('div');
  countEl.style.cssText =
    'position:fixed;inset:0;z-index:91;display:none;align-items:center;justify-content:center;' +
    'font-family:' + FONT + ';font-size:140px;font-weight:800;color:#2a2230;' +
    'text-shadow:0 0 6px #fff,0 0 6px #fff,0 2px 0 #fff;pointer-events:none;';
  body.appendChild(countEl);

  // 画面 1280 × 720 の時はきっかりの大きさ。小さい画面では同じ比で縮める。
  function fit() {
    const w = (typeof window !== 'undefined' && window.innerWidth) || 1280;
    const h = (typeof window !== 'undefined' && window.innerHeight) || 720;
    const s = Math.min(w / 1280, h / 720);
    board.style.transform = 'scale(' + s + ')';
    countEl.style.fontSize = Math.round(140 * s) + 'px';
  }
  if (typeof window !== 'undefined') window.addEventListener('resize', fit);
  fit();

  let openFlag = false;
  let sel = 0;
  let counting = false;
  let countVal = null;
  const timers = [];

  function render() {
    for (let i = 0; i < btnEls.length; i++) {
      btnEls[i].style.border = (i === sel && !counting)
        ? '4px solid #ff5a1f' : '4px solid transparent';
    }
  }

  function clearTimers() {
    for (const t of timers) clearTimeout(t);
    timers.length = 0;
  }

  function showCount(n) {
    countVal = n;
    countEl.textContent = String(n);
    countEl.style.display = 'flex';
  }

  function open() {
    if (openFlag) return;
    openFlag = true;
    counting = false;
    countVal = null;
    countEl.style.display = 'none';
    board.style.display = 'flex';
    sel = 0;
    render();
    overlay.style.display = 'flex';
  }

  function close() {
    clearTimers();
    openFlag = false;
    counting = false;
    countVal = null;
    countEl.style.display = 'none';
    board.style.display = 'flex';
    overlay.style.display = 'none';
  }

  // --- 決める ---
  function startCountdown() {
    // すぐ動き出さない: 3・2・1 を 0.5 秒ずつ。間も遊びの時間は進まない
    // (screen は 'paused' のままなので js/main.js の step は止まったまま)。
    counting = true;
    render();
    board.style.display = 'none';
    showCount(3);
    timers.push(setTimeout(() => showCount(2), COUNT_STEP));
    timers.push(setTimeout(() => showCount(1), COUNT_STEP * 2));
    timers.push(setTimeout(() => {
      clearTimers();
      counting = false;
      close();
      setScreen('play');
    }, COUNT_STEP * 3));
  }

  function activate(i) {
    if (!openFlag || counting) return;
    const it = ITEMS[i];
    if (it.id === 'resume') { startCountdown(); return; }
    if (it.id === 'settings') {
      // js/settingsui.js の «O» を押したのと同じ (止めた画面でも板が開く)。
      if (typeof KeyboardEvent !== 'undefined') {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'o' }));
      }
      return;
    }
    if (it.id === 'stage') { close(); setScreen('title'); }
  }

  // --- キー: 止めた画面では、上下で選び・Enter で決める (P と Esc も同じはたらき) ---
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', (ev) => {
      if (!openFlag) return;
      const k = ev.key;
      if (counting) { ev.stopImmediatePropagation(); return; }   // 3・2・1 の間は受けない
      if (k === 'ArrowUp') { sel = (sel + ITEMS.length - 1) % ITEMS.length; render(); }
      else if (k === 'ArrowDown') { sel = (sel + 1) % ITEMS.length; render(); }
      else if (k === 'Enter') { ev.stopImmediatePropagation(); activate(sel); return; }
      else if (k === 'p' || k === 'P') { ev.stopImmediatePropagation(); activate(0); return; }
      else if (k === 'Escape') { ev.stopImmediatePropagation(); activate(2); return; }
      else return;
      ev.stopImmediatePropagation();
      ev.preventDefault();
    });
  }

  // --- 窓から離れた時: 遊びの間だけ、自分で止まる ---
  function autoPause() {
    if (getScreen() === 'play') setScreen('paused');
  }
  if (typeof document !== 'undefined' && document.addEventListener) {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) autoPause();
    });
  }
  if (typeof window !== 'undefined') window.addEventListener('blur', autoPause);

  // --- 画面の切り替え (js/main.js の setScreen) を画面の class で見る ---
  if (typeof MutationObserver !== 'undefined') {
    const el = document.getElementById && document.getElementById('screen-paused');
    if (el) {
      const mo = new MutationObserver(() => {
        if (el.classList.contains('hidden')) close(); else open();
      });
      mo.observe(el, { attributes: true, attributeFilter: ['class'] });
    }
  }

  return { open, close, isOpen: () => openFlag, getCount: () => countVal };
}