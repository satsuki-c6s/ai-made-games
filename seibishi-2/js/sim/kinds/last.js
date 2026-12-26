// 大かまど (RULES 4): 歩く → 5 秒ごと (体力が半分を切ったら 3.5 秒ごと) に
// 1 秒止まって赤い線を出し (tell で向きを固定)、1 秒に 11 で 0.8 秒突っこむ (dash)。
// 別に、出てから 8 秒ごとにコロを 10 体呼ぶ (ctx.summons に足す。
// 出し方は core.js の敵のループの後で spawnEnemy がやる)。
// 大物: 押されない・磁石で遅くならない・置き直さない (boss: true)。
// 003 で js/sim/boss.js の lastTick から移した。計算の順と中身は変えない。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は従来と同じ)。
import { KINDS } from './index.js';

export default {
  id: 'last', name: '大かまど',
  hp: 5000, r: 2.3, speed: 2.6, dmg: 25, screws: 0, points: 5000,
  boss: true,
  move(ctx, e, dt) {
    const S = ctx.S;
    const K = KINDS.last;
    // 出てから 8 秒ごとにコロを 10 体呼ぶ (RULES 4)。
    e.sumT -= dt;
    if (e.sumT <= 0) { e.sumT = 8; ctx.summons += 10; }
    // 031: 港の波に押されている間 (pushT > 0) は歩かない (波が運ぶ。呼びは続く)。庭は影響なし。
    // 036: 押し出しポンプに押されている間 (jetT > 0) も歩かない (0.7 メートルだけ)。
    if (e.pushT > 0 || e.jetT > 0) return;
    const ddx = S.player.x - e.x, ddz = S.player.z - e.z;
    const d = Math.hypot(ddx, ddz) || 1;
    if (e.st === 'walk') {
      e.bossT -= dt;
      e.x += (ddx / d) * K.speed * dt;
      e.z += (ddz / d) * K.speed * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      if (e.bossT <= 0) {
        e.st = 'tell'; e.stT = 1;
        e.vx = ddx / d; e.vz = ddz / d;   // 止まった時の向きへ突っこむ (tell 始めに固定)
      }
    } else if (e.st === 'tell') {
      e.stT -= dt;                        // 1 秒止まって赤い線を出す
      if (e.stT <= 0) { e.st = 'dash'; e.stT = 0.8; }
    } else {                              // dash: 1 秒に 11 で 0.8 秒
      e.stT -= dt;
      e.x += e.vx * 11 * dt;
      e.z += e.vz * 11 * dt;
      ctx.stage.edge(ctx, e, e.r, true);
      if (e.stT <= 0) {
        e.st = 'walk';
        e.bossT = e.hp < e.max / 2 ? 3.5 : 5;   // 体力が半分を切ったら 3.5 秒ごと
      }
    }
  },
};
