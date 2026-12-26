// 022: 始めの 10 秒の案内。createGuide(root) → { update(S, screen, dt, toScreen), reset() }。
// 097: js/guide.js から名前を替えた (js/guide.js は 097 の案内の字の取りまとめになった)。
// main.js から毎コマ呼ぶ。遊びの計算 (js/sim) は 1 字も変えない。
// 表示は DOM と CSS だけ。床の点は view の toScreen(x, y, z) で画面の場所に変える。
//   1) 主人公の下 (画面で 34px。023 で 56px 上げた) に十字のキーの絵 +「動くだけ。攻撃は自動」。
//      押したキーは橙に光る。合わせて 1.2 秒動いたら 0.4 秒で消える。
//   2) 次に一番近い地面のねじへ、足もとから床の上に黄色い矢印 +「ねじを集めて強くなる」。
//      矢印は 1 秒に 2 回、前後に 0.2 メートル動く。ねじが無い時は出さない。
//   3) ねじを 3 つ取るか、始まってから 12 秒たら全部消えて、その回は 2 度と出ない。
//   4) 最後まで見た人は (localStorage 'horde2-guide') 次からは 1 だけを 3 秒出す。

const LS_KEY = 'horde2-guide';
const MOVE_DONE = 1.2;   // 合わせてこの秒数動いたらキーの絵を消す
const FADE = 0.4;        // 消える間の秒
const SHORT_T = 3;       // 最後まで見た人はキーの絵をこの秒数だけ出す
const END_T = 12;        // 始まってからこの秒数がたったら全部消す
const END_EXP = 3;       // 集めたねじがこの数になったら全部消す
const ARROW_AMP = 0.2;   // 矢印の前後の動き (メートル。1 秒に 2 回)

export function createGuide(root) {
  // --- 表示の物 (root に 1 回だけ足す) ---
  const box = document.createElement('div');
  box.id = 'guide';
  box.className = 'hidden';

  const keys = document.createElement('div');
  keys.id = 'guide-keys';
  const grid = document.createElement('div');
  grid.id = 'guide-kgrid';
  const keyEls = {};
  function mkKey(dir, sym, cls) {
    const el = document.createElement('div');
    el.className = 'gkey ' + cls;
    el.textContent = sym;
    keyEls[dir] = el;
    grid.appendChild(el);
  }
  mkKey('up', '↑', 'g-up');
  mkKey('left', '←', 'g-left');
  mkKey('right', '→', 'g-right');
  mkKey('down', '↓', 'g-down');
  keys.appendChild(grid);
  const moveLine = document.createElement('div');
  moveLine.id = 'guide-move';
  moveLine.textContent = '動くだけ。攻撃は自動';
  keys.appendChild(moveLine);
  box.appendChild(keys);

  // 床の矢印 (右向きの SVG。角度は rotate で合わせる)。長さは 90px まで。
  const arrow = document.createElement('div');
  arrow.id = 'guide-arrow';
  arrow.innerHTML =
    '<svg width="90" height="46" viewBox="0 0 90 46" aria-hidden="true">' +
    '<path d="M6 16 H50 V6 L84 23 L50 40 V30 H6 Z" fill="#ffd02e" ' +
    'stroke="#26221c" stroke-width="5" stroke-linejoin="round"/></svg>';
  box.appendChild(arrow);

  const screwText = document.createElement('div');
  screwText.id = 'guide-screwtext';
  screwText.textContent = 'ねじを集めて強くなる';
  box.appendChild(screwText);

  root.appendChild(box);

  // --- 押したキーの光 (← ↑ → ↓ と WASD) ---
  const KEYMAP = {
    ArrowLeft: 'left', a: 'left',
    ArrowRight: 'right', d: 'right',
    ArrowUp: 'up', w: 'up',
    ArrowDown: 'down', s: 'down',
  };
  function onKey(down) {
    return (ev) => {
      const k = ev.key.length === 1 ? ev.key.toLowerCase() : ev.key;
      const d = KEYMAP[k];
      if (!d || !keyEls[d]) return;
      keyEls[d].classList.toggle('lit', down);
    };
  }
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));

  // --- 状態 ---
  let seen = false;   // 最後まで見た人か (localStorage が使えなければ毎回出す)
  try { seen = localStorage.getItem(LS_KEY) === '1'; } catch (e) { seen = false; }

  let short = seen;   // この回、1 だけを 3 秒だけ出すか
  let phase = 'keys'; // 'keys' | 'fading' | 'screw' | 'done'
  let t = 0;          // 遊びが始まってからの秒 (play の screen の時だけ進む)
  let moveT = 0;      // 合わせた動きの秒
  let fadeT = 0;      // 消える間の残り秒
  let exp0 = 0;       // 回の始まりの集めたねじの数
  let initExp = false;
  let lastX = 0, lastZ = 0, hasLast = false;

  function markSeen() {
    seen = true;
    try { localStorage.setItem(LS_KEY, '1'); } catch (e) { /* 使えなければ毎回 */ }
  }
  function hideAll() {
    box.classList.add('hidden');
    keys.style.display = '';
    keys.classList.remove('fade');
    arrow.classList.remove('on');
    screwText.classList.remove('on');
  }

  function reset() {
    short = seen;
    phase = 'keys';
    t = 0; moveT = 0; fadeT = 0;
    initExp = false;
    hasLast = false;
    hideAll();
  }

  function startFade() {
    phase = 'fading';
    fadeT = FADE;
    keys.classList.add('fade');
  }

  // 一番近い地面のねじ (吸いついている物は除く)。無ければ null。
  function nearestScrew(S) {
    let best = null, bd = Infinity;
    const px = S.player.x, pz = S.player.z;
    for (let i = 0; i < S.screws.length; i++) {
      const sc = S.screws[i];
      if (sc.fly) continue;
      const dx = sc.x - px, dz = sc.z - pz;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = sc; }
    }
    return best;
  }

  function update(S, screen, dt, toScreen) {
    if (!S || screen !== 'play' || phase === 'done') {
      box.classList.add('hidden');
      return;
    }
    box.classList.remove('hidden');
    t += dt;
    if (!initExp) { exp0 = S.exp; initExp = true; }

    // 動いたか (計算は変えない。前のコマとの場所の差だけ見る)
    if (hasLast &&
        (Math.abs(S.player.x - lastX) > 1e-4 || Math.abs(S.player.z - lastZ) > 1e-4)) {
      moveT += dt;
    }
    lastX = S.player.x; lastZ = S.player.z; hasLast = true;

    if (typeof toScreen !== 'function') return;
    const p = toScreen(S.player.x, 0, S.player.z);

    // 終わり: ねじを 3 つ取るか、始まってから 12 秒たら全部消して、その回は出さない。
    if ((S.exp - exp0) >= END_EXP || t >= END_T) {
      phase = 'done';
      markSeen();
      hideAll();
      return;
    }

    if (phase === 'keys') {
      keys.style.left = p.x + 'px';
      // 023: 矢印の絵と字のかたまりを 56px 上へ (90 → 34)。
      // 下の「Lv 1」の字と重ならない。
      keys.style.top = (p.y + 34) + 'px';
      if (moveT >= MOVE_DONE || (short && t >= SHORT_T)) startFade();
      return;
    }

    if (phase === 'fading') {
      fadeT -= dt;
      if (fadeT <= 0) {
        keys.style.display = 'none';
        if (short) { phase = 'done'; hideAll(); return; }
        phase = 'screw';
      }
      return;
    }

    // phase === 'screw': ねじの矢印と字。
    const sc = nearestScrew(S);
    if (!sc) {
      arrow.classList.remove('on');
      screwText.classList.remove('on');
      return;
    }
    // 主人公の足もとから、ねじの方向へ。1 秒に 2 回、前後に 0.2 メートル。
    const dist = Math.max(0.001, Math.hypot(sc.x - S.player.x, sc.z - S.player.z));
    const ux = (sc.x - S.player.x) / dist, uz = (sc.z - S.player.z) / dist;
    const off = ARROW_AMP * Math.sin(4 * Math.PI * t);
    const a = toScreen(S.player.x + ux * (0.7 + off), 0.02, S.player.z + uz * (0.7 + off));
    const b = toScreen(sc.x, 0.02, sc.z);
    const ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    arrow.style.left = a.x + 'px';
    arrow.style.top = a.y + 'px';
    arrow.style.transform = 'translate(-50%, -50%) rotate(' + ang.toFixed(1) + 'deg)';
    arrow.classList.add('on');
    screwText.style.left = p.x + 'px';
    screwText.style.top = (p.y - 90) + 'px';
    screwText.classList.add('on');
  }

  return { update, reset };
}