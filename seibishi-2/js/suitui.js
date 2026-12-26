// 091b: 作業服の切り替えの所 (G キーと、始めの画面の主人公をおす)。
//   10,000 体 (TOTAL_GOAL) に届く前は、「あと N 体で、金色の作業服」を 2 秒出す。
//   色そのものは js/view/suit.js が決める。遊びの計算 (js/sim/) は変えない。
import { loadSave, TOTAL_GOAL, fmtNum } from './save.js';
import { toggleGoldSuit, canUseGold } from './view/suit.js';

let toast = null;
let toastT = 0;

// 画面下の小さな札を 2 秒出す (同じ札を使い回す)。
function showToast(msg) {
  if (typeof document === 'undefined' || !document.body) return;
  if (!toast) {
    toast = document.createElement('div');
    toast.style.cssText = 'position:fixed;left:50%;bottom:14vh;transform:translateX(-50%);' +
      'padding:10px 26px;background:#fff6df;border:4px solid #2a2230;border-radius:12px;' +
      'font-size:24px;font-weight:800;color:#2a2230;z-index:90;pointer-events:none;' +
      'white-space:nowrap;transition:opacity 0.3s;opacity:0;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toastT);
  toastT = setTimeout(() => { if (toast) toast.style.opacity = '0'; }, 2000);
}

// 試す: 届いていれば色を替えて true、まだなら札を出して false。
export function tryToggleSuit() {
  const d = loadSave();
  if (!canUseGold(d.total)) {
    showToast('あと ' + fmtNum(TOTAL_GOAL - d.total) + ' 体で、金色の作業服');
    return false;
  }
  toggleGoldSuit();
  return true;
}