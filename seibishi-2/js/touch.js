// 094d: 指の棒 (js/touch.js)。遊びの中で指で画面を押すと、丸い棒が出て、
// 動かした向きが動く向きになる。マウスとキーの動きは変えない (input.js が使う)。
// 2 本目の指は見ない。札やボタン (canvas の上の DOM) を押した時は棒を出さない。
// 遊びの計算 (js/sim/) は変えない。点検は test/touch-test.mjs。
const OUTER_R = 60;   // 外の丸の半径 (px)。ふちより外はいっぱいの速さ
const INNER_R = 26;   // 中の丸の半径 (px)
const DEAD = 8;       // まん中からこれより近い時は止まる

export function createTouch(opts) {
  const { canvas, getScreen } = opts;
  const DIR = [0, 0];       // 使い回し (input.js の DIR と同じ流儀)
  let id = null;            // 追いかける 1 番目の指の identifier (null = 押してない)
  let ox = 0, oy = 0;       // 棒のまん中 (指が最初に押した所)
  let outer = null, inner = null;   // 棒の DOM (一度作ったら使い回し)
  let hint = null;          // 「横にすると 見やすいよ」の札
  let hintShown = false;    // 1 回だけ出す

  // 3: 指の時は画面が動いたり大きくなったりしない。
  if (typeof document !== 'undefined' && document.body) {
    document.body.style.touchAction = 'none';
    document.body.style.userSelect = 'none';
    document.body.style.webkitUserSelect = 'none';
  }

  // 丸い棒: 外の丸 半径 60・中の丸 半径 26・白・45%。
  function showStick(x, y) {
    if (typeof document === 'undefined') return;
    if (!outer) {
      outer = document.createElement('div');
      outer.style.cssText = 'position:fixed;width:120px;height:120px;border-radius:50%;' +
        'background:#fff;opacity:0.45;pointer-events:none;z-index:50;';
      inner = document.createElement('div');
      inner.style.cssText = 'position:fixed;width:52px;height:52px;border-radius:50%;' +
        'background:#fff;opacity:0.45;pointer-events:none;z-index:51;';
      document.body.appendChild(outer);
      document.body.appendChild(inner);
    }
    outer.style.left = (x - OUTER_R) + 'px';
    outer.style.top = (y - OUTER_R) + 'px';
    inner.style.left = (x - INNER_R) + 'px';
    inner.style.top = (y - INNER_R) + 'px';
    outer.style.display = 'block';
    inner.style.display = 'block';
  }
  // 中の丸は指について動く (外の丸のふちより外には出さない)。
  function moveStick(x, y) {
    if (!inner) return;
    let dx = x - ox, dy = y - oy;
    const d = Math.hypot(dx, dy);
    const lim = OUTER_R - INNER_R;
    if (d > lim && d > 0) { dx = dx / d * lim; dy = dy / d * lim; }
    inner.style.left = (ox + dx - INNER_R) + 'px';
    inner.style.top = (oy + dy - INNER_R) + 'px';
  }
  function hideStick() {
    if (!outer) return;
    outer.style.display = 'none';
    inner.style.display = 'none';
  }

  // 4: 縦に長い画面の時は、上に小さく 3 秒 (1 回だけ)。
  function maybeHint() {
    if (hintShown || typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.innerHeight <= window.innerWidth) return;   // 横なら出さない
    hintShown = true;
    hint = document.createElement('div');
    hint.textContent = '横にすると 見やすいよ';
    hint.style.cssText = 'position:fixed;top:12px;left:50%;transform:translateX(-50%);' +
      'font-size:18px;font-weight:bold;color:#26221c;background:#fff8d8;' +
      'border:3px solid #333;border-radius:10px;padding:6px 14px;' +
      'z-index:99;pointer-events:none;';
    document.body.appendChild(hint);
    setTimeout(() => { if (hint) { hint.remove(); hint = null; } }, 3000);
  }

  // 2: 札やボタンは canvas の上の DOM なので、触れてもここには来ない。
  function onDown(ev) {
    if (getScreen() !== 'play') return;   // 遊びの間だけ
    if (id !== null) return;              // 2 本目の指は見ない
    const t = ev.changedTouches[0];
    if (!t) return;
    id = t.identifier;
    ox = t.clientX; oy = t.clientY;
    DIR[0] = 0; DIR[1] = 0;
    showStick(ox, oy);
    maybeHint();
    ev.preventDefault();
  }
  function onMove(ev) {
    if (id === null) return;
    for (let i = 0; i < ev.changedTouches.length; i++) {
      const t = ev.changedTouches[i];
      if (t.identifier !== id) continue;
      const dx = t.clientX - ox, dy = t.clientY - oy;
      const d = Math.hypot(dx, dy);
      if (d <= DEAD) { DIR[0] = 0; DIR[1] = 0; }          // まん中は止まる
      else {
        const m = Math.min(d / OUTER_R, 1);               // ふちより外はいっぱい
        DIR[0] = dx / d * m;
        DIR[1] = dy / d * m;                              // 下 = 手前 (キーの s と同じ向き)
      }
      moveStick(t.clientX, t.clientY);
    }
    ev.preventDefault();
  }
  function onUp(ev) {
    for (let i = 0; i < ev.changedTouches.length; i++) {
      if (ev.changedTouches[i].identifier === id) {
        id = null;
        DIR[0] = 0; DIR[1] = 0;
        hideStick();
      }
    }
  }

  canvas.addEventListener('touchstart', onDown, { passive: false });
  canvas.addEventListener('touchmove', onMove, { passive: false });
  canvas.addEventListener('touchend', onUp);
  canvas.addEventListener('touchcancel', onUp);

  return { dir: () => DIR };
}