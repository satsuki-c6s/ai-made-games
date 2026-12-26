// ゲームパッド (094a): 左の棒と十字ボタンで動き、A/B/左右/Start で選ぶ。
// キーと同じ働きを input.js の callback で届ける。遊びの計算 (js/sim/) は変えない。
// パッドが無い時は何もしない (dir() は [0,0] を返すだけ)。
const DEAD = 0.2;           // 棒の遊び
const BTN = { A: 0, B: 1, START: 9, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export function createPad(opts) {
  const { getScreen, startGame, pickCurrent, setScreen, stagePick, moveCursor } = opts;
  const DIR = [0, 0];       // 使い回し (input.js の DIR と同じ流儀)
  let prev = {};            // 前のコマのボタン (離れた瞬間の検出)
  let toastShown = false;

  function readPad() {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    const pads = navigator.getGamepads();
    return (pads && pads[0]) || null;
  }
  function down(gp, i) { return !!(gp.buttons[i] && gp.buttons[i].pressed); }
  function hit(gp, i) { return down(gp, i) && !prev[i]; }

  // 動く向き: 棒 (遊び 0.2) + 十字ボタン。上 = 奥 (z が減る)。キーと同じ向き。
  function dir() {
    DIR[0] = 0; DIR[1] = 0;
    const gp = readPad();
    if (!gp) return DIR;
    const ax = gp.axes[0] || 0, az = gp.axes[1] || 0;
    if (Math.hypot(ax, az) >= DEAD) { DIR[0] = ax; DIR[1] = az; }
    if (down(gp, BTN.LEFT)) DIR[0] -= 1;
    if (down(gp, BTN.RIGHT)) DIR[0] += 1;
    if (down(gp, BTN.UP)) DIR[1] -= 1;
    if (down(gp, BTN.DOWN)) DIR[1] += 1;
    return DIR;
  }

  // つながった時の案内: 「パッドで 遊べます」を 2 秒 (字の決まり: 18px より大きい・ふち付き)。
  function showPadToast() {
    if (toastShown || typeof document === 'undefined') return;
    toastShown = true;
    const el = document.createElement('div');
    el.textContent = 'パッドで 遊べます';
    el.style.cssText = 'position:fixed;top:64px;left:50%;transform:translateX(-50%);' +
      'font-size:22px;font-weight:bold;color:#222;background:#fff8d8;' +
      'border:3px solid #333;border-radius:10px;padding:8px 18px;z-index:99;';
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 2000);
  }

  // 1 回ぶん確かめて、押されたボタンだけ動く (毎フレーム poll から呼ぶ)。
  function poll() {
    const gp = readPad();
    if (!gp) { prev = {}; return; }
    showPadToast();
    const screen = getScreen();
    if (hit(gp, BTN.A)) {          // A = 決める・はじめる
      if (screen === 'title') startGame(false);
      else if (screen === 'choice') pickCurrent();
      else if (screen === 'lose' || screen === 'win') startGame(true);
    }
    if (hit(gp, BTN.B)) {          // B = 戻る
      if (screen === 'paused') setScreen('play');
      else if (screen === 'lose' || screen === 'win') setScreen('title');
    }
    if (hit(gp, BTN.LEFT)) {       // 左右 = 札を選ぶ
      if (screen === 'title') stagePick.move(-1);
      else if (screen === 'choice') moveCursor(-1);
    }
    if (hit(gp, BTN.RIGHT)) {
      if (screen === 'title') stagePick.move(1);
      else if (screen === 'choice') moveCursor(1);
    }
    if (hit(gp, BTN.START)) {      // Start = 止める (もう一度押すと もどる)
      if (screen === 'play') setScreen('paused');
      else if (screen === 'paused') setScreen('play');
    }
    prev = {};
    for (const k in BTN) prev[BTN[k]] = down(gp, BTN[k]);
  }

  // 毎フレーム確かめる (main.js には足さない。ここで自分で回す)。
  const timer = setInterval(poll, 16);
  if (typeof window !== 'undefined') {
    window.addEventListener('gamepadconnected', showPadToast);
  }

  return { dir, poll, stop: () => clearInterval(timer) };
}