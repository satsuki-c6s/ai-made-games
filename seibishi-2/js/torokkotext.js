// 088b: 暴走トロッコの大きな字。S.event が torokko で 'on' になった時 1 回だけ、
//   まん中に «暴走トロッコ!» を bigtext の showBig('torokko', …) で出す (強さ 3)。
//   js/textframe.js が毎コマ update(sim) を呼ぶ。遊びの計算 (js/sim/) は変えない。
import { bigOutline } from './bigtext.js';

const TEXT = '暴走トロッコ!';
const DUR = 1.6;

export function createTorokkoText({ big }) {
  let shown = false;   // 今の出来事では既に出したか

  function update(sim) {
    const ev = sim.event;
    if (ev == null || ev.id !== 'torokko') { shown = false; return; }
    if (shown || ev.phase !== 'on') return;
    shown = true;
    big.showBig('torokko', TEXT, DUR, {
      top: '26%',
      fontSize: '54px',
      color: '#ff8a7a',
      textShadow: bigOutline(8, 3, '#2a2230'),
      pop: { dur: 0.15, scale: 0.25 },
      fade: 0.25,
    });
  }

  function reset() { shown = false; }

  return { update, reset };
}
