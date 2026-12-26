// はね飛ばしの大きな字 (053b): 0.5 秒の間に 5 体より多くはね飛ばしたら、
//   まん中に «はね飛ばし N!» を出す (js/bigtext.js の showBig を通す。強さ 1・水色)。
//   S.liftHits (js/sim/items/lift.js が 1 ずつ増やす) と S.time だけ読む。
//   遊びの計算 (js/sim/) は変えない。字の形はまとめての字 (js/combo.js) と同じ。
import { bigOutline } from './bigtext.js';

const WIN = 0.5;    // 数える間 (秒)
const MORE = 5;     // この数より多くはね飛ばしたら字を出す
const DUR = 1.1;    // 字が出ている秒 (まとめての字と同じ)

export function createLiftFlyText({ big }) {
  let lastHits = -1;   // 前に見た S.liftHits
  let lastT = -1;      // 前に見た S.time
  const times = [];    // 0.5 秒の間の当てた時刻 (S.time)

  function reset() { lastHits = -1; lastT = -1; times.length = 0; }

  // 大物の体力の棒が出ている間は上から 30% (まとめての字と同じ)。
  function topOf() {
    const bossEl = (typeof document !== 'undefined' &&
      typeof document.getElementById === 'function')
      ? document.getElementById('hud-boss') : null;
    return (bossEl && !bossEl.classList.contains('hidden')) ? '30%' : '24%';
  }

  function update(S, screen) {
    if (S == null || screen !== 'play' || S.phase !== 'play') { reset(); return; }
    const hits = S.liftHits || 0;
    const t = S.time || 0;
    if (lastHits < 0) { lastHits = hits; lastT = t; return; }
    // 画面がかくれていた時 (0.3 秒より多い飛び) は数え直す (まとめてと同じ考え)。
    if (t - lastT > 0.3) { times.length = 0; lastHits = hits; }
    lastT = t;
    const d = hits - lastHits;
    lastHits = hits;
    if (d <= 0) return;
    for (let i = 0; i < d; i++) times.push(t);
    while (times.length > 0 && t - times[0] > WIN) times.shift();
    if (times.length <= MORE || big == null) return;
    big.showBig('liftfly', 'はね飛ばし ' + times.length + '!', DUR, {
      top: topOf(),
      fontSize: '58px',
      color: '#7ec8ff',   // 水色
      textShadow: bigOutline(16, 6, '#2a2230') + ',' + bigOutline(16, 9, '#ffffff'),
      fade: 0.25,
      dy: -20,
    });
  }

  return { update, reset };
}