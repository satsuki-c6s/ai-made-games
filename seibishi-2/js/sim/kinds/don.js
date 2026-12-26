// ドン (RULES 4): 主人公まで 6 より近いと 0.7 秒止まってふるえ
// (足もとに向きの赤い線は描画側)、止まった時に主人公がいた向きへ
// 1 秒に 9 で 0.6 秒突っこむ。その後 1.2 秒は突っこまない。
// 乱数は使わない (同じ種なら毎回同じ結果)。磁石の遅くするは歩きにだけ効く。
// 003 で js/sim/enemies.js の donTick から移した。計算の順と中身は変えない。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は従来と同じ)。
import { KINDS } from './index.js';
import { target } from '../crowd.js';   // 062: 回りこみの向かう場所

export default {
  id: 'don', name: 'ドン',
  hp: 45, r: 0.6, speed: 2.5, dmg: 12, screws: 3, points: 40,
  boss: false,
  move(ctx, e, dt) {
    // 031: 港の波に押されている間 (pushT > 0) は動かない (波が運ぶ)。庭は影響なし。
    // 036: 押し出しポンプに押されている間 (jetT > 0) も動かない。
    if (e.pushT > 0 || e.jetT > 0) return;
    const S = ctx.S;
    const K = KINDS.don;
    const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    if (e.st === 'walk') {
      if (e.donCd > 0) e.donCd = Math.max(0, e.donCd - dt);
      const sp = K.speed * (1 - (e.slowFrac || 0));
      // 062: 場所ごとに target があれば (部品倉庫) 棚の回りこみの向かう場所へ歩く。
      // 止まってふるえる間 (d < 6) と突っこむ向きは、主人公との間どおり (従来どおり)。
      const t = ctx.stage.target ? target(ctx, e) : S.player;
      const wdx = t.x - e.x, wdz = t.z - e.z;
      const wd = Math.hypot(wdx, wdz) || 1;
      e.x += (wdx / wd) * sp * dt;
      e.z += (wdz / wd) * sp * dt;
      ctx.stage.edge(ctx, e, e.r, true);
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
      ctx.stage.edge(ctx, e, e.r, true);
      if (e.stT <= 0) { e.st = 'walk'; e.donCd = 1.2; }
    }
  },
};
