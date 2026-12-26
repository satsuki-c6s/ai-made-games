// 084a: 金のゴツが直った時の大きな字 «金のゴツ 直った! +500»。
// S.event が kin で perfect になった時 1 回だけ、まん中に金の字を 1.5 秒出す
//   (bigtext の showBig('kin', …)。強さの表は js/bigtext.js)。
// js/textframe.js が毎コマ update(sim) を呼ぶ。遊びの計算 (js/sim/) は変えない。
import { bigOutline } from './bigtext.js';

const TEXT = '金のゴツ 直った! +500';
const DUR = 1.5;   // 金の帯の秒数

export function createKinText({ big }) {
  let done = false;   // 今の出来事では既に出したか

  function update(sim) {
    const ev = sim.event;
    if (ev == null || ev.id !== 'kin') { done = false; return; }
    if (done || !ev.perfect) return;
    done = true;
    big.showBig('kin', TEXT, DUR, {
      top: '26%',
      fontSize: '46px',
      color: '#ffc21a',
      textShadow: bigOutline(8, 3, '#5a3c00'),
      pop: { dur: 0.15, scale: 0.25 },
      fade: 0.3,
    });
  }

  function reset() { done = false; }

  return { update, reset };
}
