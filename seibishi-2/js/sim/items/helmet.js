// 鉄かぶと (050): 取った時に S.guard = 3 (重ねない)。
// 体力が減るはずの時 (触れた・爆発・いかり) に guardHit が呼ばれる。
// S.guard > 0 なら体力は減らない: S.guard -= 1、0.8 秒は何も当たらない
// (S.inv と同じ考え)、まわり 2.5 メートルの普通の敵を外へ 2.5 メートル押す
// (pump と同じ jet の項目: 10 × 0.5 ÷ 2 = 2.5)。sfx 'clang'。
// 呼ぶ所: js/sim/kills.js (contact)・js/sim/blast.js (爆発)・js/sim/kinds/ikari.js (いかり)。
import { sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';

const PUSH_R = 2.5;   // 押す輪の半径 (メートル)
const JET_T = 0.5;    // pump.js と同じ
const JET_V = 10;     // 合わせて 2.5 メートル (10 × 0.5 ÷ 2)

// 当たった所から呼ぶ。防いだら true (体力は減らさない)。guard が無ければ false。
export function guardHit(ctx) {
  const S = ctx.S;
  if (!(S.guard > 0)) return false;
  S.guard -= 1;
  S.inv = Math.max(S.inv, 0.8);   // 0.8 秒は何も当たらない (S.inv と同じ考え)
  const es = S.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (KINDS[e.kind].boss) continue;   // 普通の敵だけ
    const dx = e.x - S.player.x, dz = e.z - S.player.z;
    const d = Math.hypot(dx, dz);
    if (d > PUSH_R) continue;
    // 中心から外へ。ちょうど中心の時は東へ (乱数は使わない)。
    let ux = 1, uz = 0;
    if (d > 1e-6) { ux = dx / d; uz = dz / d; }
    e.jetT = JET_T;
    e.jetX = ux * JET_V; e.jetZ = uz * JET_V;
  }
  sfx(S, 'clang');
  return true;
}

export default {
  id: 'helmet', name: '鉄かぶと', note: '次の 3 回、当たっても平気', dur: 0,
  take(ctx, fx) { ctx.S.guard = 3; },   // 重ねない
};