// 093a: 目標がかなった時の札 (js/goaltoast.js)。画面の右下から、金のふちの
// 小さな札 (はば 300・高さ 64) が 0.3 秒ですべって出る。勲章の絵 (歯車の形の
// 金のメダル) と «目標たっせい! …»。2.5 秒で引っこむ。同時に 2 つの時は縦に並べる。
// 音は js/audio-goal.js の「てれれれーん」(小さい)。DOM の物だけ。
// 遊びの計算 (js/sim/) は変えない。かなった id は js/goals.js の goalNews() が出す。
import { GOALS } from './goals.js';
import { playGoalSfx } from './audio-goal.js';

const W = 300, H = 64;          // 札のはばと高さ (px)
const T_IN = 0.3, HOLD = 2.5, T_OUT = 0.3;   // すべって出る・待つ・引っこむ (秒)
const OFF = W + 24;             // 画面の外のずれ (px)

// 歯車の形の金のメダル (44px)。canvas が無い所 (node の点検など) では null。
function medalIcon() {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') return null;
  const cv = document.createElement('canvas');
  if (!cv || typeof cv.getContext !== 'function') return null;
  cv.width = 44; cv.height = 44;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  const cx = 22, cy = 22, R = 14, teeth = 8;
  // 歯 (8 本)。まず濃いふちの土台を少し太く、その上に金。
  for (let pass = 0; pass < 2; pass++) {
    ctx.fillStyle = pass === 0 ? '#2a2230' : '#f0a92a';
    const grow = pass === 0 ? 3 : 0;
    for (let i = 0; i < teeth; i++) {
      const a = (i / teeth) * Math.PI * 2;
      ctx.save();
      ctx.translate(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
      ctx.rotate(a);
      ctx.fillRect(-5 - grow, -6 - grow, 10 + grow * 2, 12 + grow * 2);
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, R + grow, 0, Math.PI * 2);
    ctx.fill();
  }
  // 中の明るい面と、真ん中の穴。
  ctx.beginPath(); ctx.arc(cx, cy, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#ffdf6e'; ctx.fill();
  ctx.strokeStyle = '#2a2230'; ctx.lineWidth = 2; ctx.stroke();
  ctx.beginPath(); ctx.arc(cx, cy, 3, 0, Math.PI * 2);
  ctx.fillStyle = '#2a2230'; ctx.fill();
  return typeof cv.toDataURL === 'function' ? cv.toDataURL() : null;
}

function mkDiv(cls, styles) {
  const el = document.createElement('div');
  if (cls) el.className = cls;
  if (styles && el.style) el.style.cssText = styles;
  return el;
}

// createGoalToast(body) → { note(ids), update(dtReal), reset() }
export function createGoalToast(body) {
  let box = null;
  if (body && typeof body.appendChild === 'function') {
    box = mkDiv('gt-box',
      'position:fixed; right:16px; bottom:16px; z-index:35; pointer-events:none; ' +
      'display:flex; flex-direction:column; gap:8px; align-items:flex-end;');
    body.appendChild(box);
  }
  const items = [];   // { el, t }
  const icon = medalIcon();

  function makeToast(label) {
    const el = mkDiv('gt-toast',
      'width:' + W + 'px; height:' + H + 'px; box-sizing:border-box; ' +
      'display:flex; align-items:center; gap:8px; padding:0 10px; ' +
      'background:#fff3c4; border:3px solid #f0a92a; border-radius:12px; ' +
      'box-shadow:0 3px 0 rgba(38,34,28,0.3); transform:translateX(' + OFF + 'px);');
    if (icon && typeof document.createElement === 'function') {
      const img = document.createElement('img');
      img.src = icon; img.width = 44; img.height = 44;
      img.alt = '';
      if (img.style) { img.style.flex = 'none'; img.style.display = 'block'; }
      el.appendChild(img);
    }
    const col = mkDiv(null, 'display:flex; flex-direction:column; gap:2px; min-width:0;');
    const l1 = mkDiv(null,
      'font-size:18px; font-weight:800; color:#6b3d00; white-space:nowrap; ' +
      'text-shadow:-1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff;');
    l1.textContent = '目標たっせい!';
    const l2 = mkDiv(null,
      'font-size:18px; font-weight:800; color:#2a2230; white-space:nowrap; ' +
      'text-shadow:-1px -1px 0 #fff, 1px -1px 0 #fff, -1px 1px 0 #fff, 1px 1px 0 #fff;');
    l2.textContent = label;
    col.appendChild(l1); col.appendChild(l2);
    el.appendChild(col);
    return el;
  }

  // 新しくかなった id の列 (js/goals.js の goalNews())。1 回に 1 つの「てれれれーん」。
  function note(ids) {
    if (!box || !ids || ids.length === 0) return;
    let first = true;
    for (const id of ids) {
      const g = GOALS.find((x) => x.id === id);
      if (!g) continue;
      const el = makeToast(g.label);
      box.appendChild(el);
      items.push({ el, t: 0 });
      if (first) { playGoalSfx(); first = false; }
    }
  }

  function update(dtReal) {
    for (let i = items.length - 1; i >= 0; i--) {
      const it = items[i];
      it.t += dtReal;
      let x = 0;
      if (it.t < T_IN) {
        const p = it.t / T_IN;             // すべって出る (ease-out)
        x = Math.pow(1 - p, 3) * OFF;
      } else if (it.t > T_IN + HOLD) {
        const p = Math.min(1, (it.t - T_IN - HOLD) / T_OUT);
        x = p * p * OFF;                   // 引っこむ (ease-in)
      }
      if (it.t >= T_IN + HOLD + T_OUT) {
        if (it.el && it.el.parentNode && typeof it.el.parentNode.removeChild === 'function') {
          it.el.parentNode.removeChild(it.el);
        }
        items.splice(i, 1);
        continue;
      }
      if (it.el && it.el.style) it.el.style.transform = 'translateX(' + x.toFixed(1) + 'px)';
    }
  }

  function reset() {
    for (const it of items) {
      if (it.el && it.el.parentNode && typeof it.el.parentNode.removeChild === 'function') {
        it.el.parentNode.removeChild(it.el);
      }
    }
    items.length = 0;
  }

  return { note, update, reset };
}
