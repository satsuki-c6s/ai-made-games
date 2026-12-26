// 084: 部品の雨の大きな字。S.event が rain で 'on' になった時 1 回だけ、
//   まん中に «部品の雨» を bigtext の showBig('rain', …) で出す (強さ 3)。
//   js/textframe.js が毎コマ update(sim) を呼ぶ。遊びの計算 (js/sim/) は変えない。
import { bigOutline } from './bigtext.js';

const TEXT = '部品の雨';
const DUR = 1.6;

export function createRainText({ big }) {
  let shown = false;   // 今の出来事では既に出したか

  function update(sim) {
    const ev = sim.event;
    if (ev == null || ev.id !== 'rain') { shown = false; return; }
    if (shown || ev.phase !== 'on') return;
    shown = true;
    big.showBig('rain', TEXT, DUR, {
      top: '26%',
      fontSize: '54px',
      color: '#6fd0f0',
      textShadow: bigOutline(8, 3, '#2a2230'),
      pop: { dur: 0.15, scale: 0.25 },
      fade: 0.25,
    });
  }

  function reset() { shown = false; }

  return { update, reset };
}
