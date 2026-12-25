// ドンの動き (RULES 4): 主人公まで 6 より近いと 0.7 秒止まってふるえ
// (足もとに向きの赤い線は描画側)、止まった時に主人公がいた向きへ
// 1 秒に 9 で 0.6 秒突っこむ。その後 1.2 秒は突っこまない。
// 乱数は使わない (同じ種なら毎回同じ結果)。磁石の遅くするは歩きにだけ効く。
import { KINDS, FIELD, clamp } from './data.js';

export function donTick(S, e, dt) {
  const K = KINDS.don;
  const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
  const d = Math.hypot(ddx, ddz) || 1;
  if (e.st === 'walk') {
    if (e.donCd > 0) e.donCd = Math.max(0, e.donCd - dt);
    const sp = K.speed * (1 - (e.slowFrac || 0));
    e.x += (ddx / d) * sp * dt;
    e.z += (ddz / d) * sp * dt;
    e.x = clamp(e.x, -(FIELD - e.r), FIELD - e.r);
    e.z = clamp(e.z, -(FIELD - e.r), FIELD - e.r);
    if (d < 6 && !(e.donCd > 0)) {   // 初回は donCd が無い (> 0 でない)
      e.st = 'tell'; e.stT = 0.7;
      e.vx = ddx / d; e.vz = ddz / d;   // 止まった時に主人公がいた向きへ (ここで固定)
    }
  } else if (e.st === 'tell') {
    e.stT -= dt;                        // 0.7 秒止まってふるえる (絵は view 側)
    if (e.stT <= 0) { e.st = 'dash'; e.stT = 0.6; }
  } else {                              // dash: 1 秒に 9 で 0.6 秒
    e.stT -= dt;
    e.x += e.vx * 9 * dt;
    e.z += e.vz * 9 * dt;
    e.x = clamp(e.x, -(FIELD - e.r), FIELD - e.r);
    e.z = clamp(e.z, -(FIELD - e.r), FIELD - e.r);
    if (e.stT <= 0) { e.st = 'walk'; e.donCd = 1.2; }
  }
}
