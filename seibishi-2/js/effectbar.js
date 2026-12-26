// 効いているアイテムの札 (051d): 左上の工具の列のすぐ下 (工具の数に合わせて下がる)。
// 1 つ 44px の丸 (itemIcon(id, 44))、横に 8px あけて並べる。
// 丸のまわりに太さ 5px の白い輪。残りの秒 / dur の割合だけ、時計の針と同じ向き
// (まわりから時計まわりに) に減る — conic-gradient で描く。
// 残り 2 秒は輪だけが 1 秒に 2 回ゆっくり明るさを変える (css の ef-pulse)。
// 鉄かぶと (S.guard > 0) は輪は減らず、右下に小さな数 (残りの回数)。
// 金のねじ (051k) は札を出さない — 0.6 秒と短い為。
// 毎コマ DOM を作り直さない。中身が変わった時だけ書く。
// 遊びの計算 (js/sim/) は変えない。
import { itemIcon } from './itemicon.js';

const SIZE = 44;                 // 丸の大きさ
const RING = 5;                  // 輪の太さ
const BOX = SIZE + RING * 2;     // 1 つの札の大きさ (54px)
const QSTEPS = 200;              // 輪の割合の書き込みきめ (0.5% ごと)

// 残り 2 秒の輪の明滅 (1 秒に 2 回・ゆっくり)。createEffectBar で 1 回だけ入れる。
const STYLE =
  '@keyframes ef-pulse { 0%, 100% { filter: brightness(1); }' +
  ' 50% { filter: brightness(1.75); } }' +
  '.ef-ring-pulse { animation: ef-pulse 0.5s ease-in-out infinite; }';

// root (document.body など) と toolBox (左上の工具の一覧 #hud-tools) を取る。
// root が無い時は null を返す (node の点検と同じ流儀)。
export function createEffectBar(root, toolBox) {
  if (root == null || typeof root.appendChild !== 'function') return null;
  const style = document.createElement('style');
  style.textContent = STYLE;
  root.appendChild(style);
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:15px;top:60px;display:flex;' +
    'flex-direction:row;gap:8px;pointer-events:none;';
  root.appendChild(box);

  const slots = [];
  let toolSig = -1;

  // 札 1 つ分の要素 (使う時だけ作り、使い回す)。
  function makeSlot() {
    const el = document.createElement('div');
    el.style.cssText = 'position:relative;width:' + BOX + 'px;height:' + BOX + 'px;';
    const ring = document.createElement('div');   // 太さ 5px の輪 (conic-gradient)
    ring.style.cssText = 'position:absolute;left:0;top:0;width:' + BOX + 'px;height:' +
      BOX + 'px;border-radius:50%;background:#ffffff;';
    const icon = document.createElement('div');   // 44px の丸い絵
    icon.style.cssText = 'position:absolute;left:' + RING + 'px;top:' + RING + 'px;' +
      'width:' + SIZE + 'px;height:' + SIZE + 'px;border-radius:50%;' +
      'background-size:' + SIZE + 'px ' + SIZE + 'px;';
    const num = document.createElement('div');    // 鉄かぶとの右下の数
    // 094c: 字の大きさ (CSS の変数 --txt-scale。左上の数字を 1.2 倍まで)。
    num.style.cssText = 'position:absolute;right:-3px;bottom:-3px;font-size:calc(18px * var(--txt-scale));' +
      'font-weight:800;color:#ffffff;display:none;' +
      'text-shadow:-2px -2px 0 #2a2230, 2px -2px 0 #2a2230, ' +
      '-2px 2px 0 #2a2230, 2px 2px 0 #2a2230;';
    el.appendChild(ring);
    el.appendChild(icon);
    el.appendChild(num);
    box.appendChild(el);
    const s = { el, ring, icon, num, id: null, q: -1, pulse: false, guard: false, n: -1 };
    slots.push(s);
    return s;
  }

  // 工具の列のすぐ下へ (工具の数や大きさが変わった時だけ measuring する)。
  function placeBox(owned) {
    if (owned === toolSig) return;
    toolSig = owned;
    if (toolBox != null && Number.isFinite(toolBox.offsetHeight) && toolBox.offsetHeight > 0) {
      box.style.left = toolBox.offsetLeft + 'px';
      box.style.top = (toolBox.offsetTop + toolBox.offsetHeight + 8) + 'px';
    }
  }

  // 毎コマ: S.effects と S.guard を読んで、変わった札だけ書き直す。
  function update(S) {
    const tools = S.tools || {};
    let owned = 0;
    for (const k in tools) if (tools[k] > 0) owned++;
    placeBox(owned);

    const all = S.effects || [];
    const guard = S.guard || 0;
    // 金のねじ (goldscrew) は札に出さない (051k)。出す物の数だけ数える。
    let nfx = 0;
    for (let i = 0; i < all.length; i++) if (all[i].id !== 'goldscrew') nfx++;
    const want = nfx + (guard > 0 ? 1 : 0);
    while (slots.length < want) makeSlot();

    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      if (i >= want) {
        if (s.el.style.display !== 'none') s.el.style.display = 'none';
        continue;
      }
      if (s.el.style.display !== '') s.el.style.display = '';
      if (i < nfx) {
        // i 番目の goldscrew 以外の効いている物を探す (順はそのまま)。
        let e = null, k = i;
        for (let m = 0; m < all.length; m++) {
          if (all[m].id === 'goldscrew') continue;
          if (k === 0) { e = all[m]; break; }
          k--;
        }
        if (s.guard) { s.guard = false; s.num.style.display = 'none'; }
        if (s.id !== e.id) {
          s.id = e.id;
          s.icon.style.backgroundImage = 'url(' + itemIcon(e.id, SIZE) + ')';
          s.q = -1;
        }
        const dur = e.dur > 0 ? e.dur : 1;
        const frac = Math.max(0, Math.min(1, (dur - e.t) / dur));
        const q = Math.round(frac * QSTEPS);
        if (q !== s.q) {   // 割合が変わった時だけ輪を書く
          s.q = q;
          const deg = ((1 - q / QSTEPS) * 360).toFixed(1);
          s.ring.style.background = 'conic-gradient(from 0deg, rgba(255,255,255,0) ' +
            deg + 'deg, #ffffff ' + deg + 'deg 360deg)';
        }
        const rem = dur - e.t;
        const pulse = rem > 0 && rem <= 2;
        if (pulse !== s.pulse) {
          s.pulse = pulse;
          s.ring.classList.toggle('ef-ring-pulse', pulse);
        }
      } else {
        // 鉄かぶと: 輪は減らない (白いまま)・右下に残りの回数。
        if (!s.guard || s.id !== 'helmet') {
          s.guard = true; s.id = 'helmet';
          s.icon.style.backgroundImage = 'url(' + itemIcon('helmet', SIZE) + ')';
          s.ring.style.background = '#ffffff';
          s.q = -1; s.pulse = false;
          s.ring.classList.remove('ef-ring-pulse');
        }
        if (s.n !== guard) {
          s.n = guard;
          s.num.textContent = String(guard);
          s.num.style.display = 'block';
        }
      }
    }
  }

  return { update, box };
}