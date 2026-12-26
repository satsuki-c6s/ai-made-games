// 091a: 始めの画面の一番下 («これまでに直したロボ» の字と、金色の棒)。
// 091c: 字は 22px・太字・濃いふち。棒ははば 440px・高さ 16px・濃いふち・金色で増える。
// 札の下の説明と記録は 1 行 (js/stagepick.js)。ここは 2 段 (字と棒) で、
// 下のはしは画面の上から 706px まで (css/screens.css の間隔で決まる)。
// 右のはしは 10,000 (TOTAL_GOAL)。まだ 0 の時も、棒と字を出す。
// 数は js/save.js から (遊びが終わるたびに recordRun される)。
import { loadSave, onSaveChange, fmtNum, TOTAL_GOAL } from './save.js';

const OUTLINE = 'text-shadow:' +
  '-2px -2px 0 #2a2230, 2px -2px 0 #2a2230, -2px 2px 0 #2a2230, 2px 2px 0 #2a2230,' +
  ' 0 -2px 0 #2a2230, 0 2px 0 #2a2230, -2px 0 0 #2a2230, 2px 0 0 #2a2230;';

// createTitleSum(box) → { refresh }。box (#title-box) の最後に足す。
export function createTitleSum(box) {
  const wrap = document.createElement('div');
  wrap.id = 'title-sum';
  wrap.style.cssText = 'margin-top:4px;display:flex;flex-direction:column;align-items:flex-start;gap:6px;';

  const label = document.createElement('div');
  label.style.cssText = 'font-size:22px;line-height:28px;font-weight:800;color:#ffffff;' + OUTLINE;

  const bar = document.createElement('div');
  bar.style.cssText = 'box-sizing:border-box;width:440px;max-width:92vw;height:16px;' +
    'background:#fff6df;border:4px solid #2a2230;border-radius:10px;overflow:hidden;';
  const fill = document.createElement('div');
  fill.style.cssText = 'height:100%;width:0%;background:linear-gradient(#ffd02e,#ff8a1f);' +
    'border-radius:6px 0 0 6px;transition:width 0.3s ease-out;';
  bar.appendChild(fill);
  wrap.appendChild(label);
  wrap.appendChild(bar);
  box.appendChild(wrap);

  function refresh() {
    const d = loadSave();
    // 091b: 10,000 体を超えたら «これまでに直したロボ 12,345・金色の作業服»。
    if (d.total >= TOTAL_GOAL) {
      label.textContent = 'これまでに直したロボ ' + fmtNum(d.total) + '・金色の作業服';
      fill.style.width = '100%';
      return;
    }
    label.textContent = 'これまでに直したロボ ' + fmtNum(d.total) + ' / ' + fmtNum(TOTAL_GOAL);
    const pct = Math.max(0, Math.min(100, (d.total / TOTAL_GOAL) * 100));
    fill.style.width = pct + '%';
  }

  onSaveChange(refresh);   // 遊びが終わるたびに (js/save.js が呼ぶ)
  refresh();
  return { refresh };
}