// フォークリフト (052): 8 秒乗って、ロボをはね飛ばして走る (この続編の目玉)。
// 乗っている間 (S.ride = { t: 残りの秒, x, z: 今の進む向き・長さ 1}):
//   ・速さは 1.6 倍 (1 秒に 8 メートル)。止まる入力の時も、最後の向きへ半分の速さで
//     進み続ける。向きは 1 秒に 5 ラジアンまでしか変わらない (動きは core.js の step)。
//   ・何に当たっても体力は減らない (触れた・爆発・いかりは S.ride を見る)。
//     大波にも押されない (stages/port.js)。
// はね飛ばす: e.r + 1.35 の中の普通の敵に 150 の強さで当て、0.75 秒間 9.5 メートル/秒で
//   飛ぶ (e.flyT/flyD/flyX/flyZ。動きは core.js の敵ループ。着地時に stage.edge)。
//   S.liftHits を 1 増やす (港の init が 0 にする)・sfx 'bonk' (1 秒に 10 回まで)。
//   大物には 0.5 秒に 1 回、150。押さない。
// 終わり: S.ride = null。0.8 秒は何も当たらない (S.inv)。まわり 2.5 メートルの
//   普通の敵を外へ 2.5 メートル押す (pump と同じ jet の項目: 10 × 0.5 ÷ 2)。
//   sfx 'liftend'。取った時は sfx 'lift'。
// 乱数は使わない (同じ種なら毎回同じ)。
import { sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';

const HIT_R = 1.35;    // はね飛ばしの届き (敵の端から)
const DMG = 150;       // 当てる強さ
const FLY_T = 0.75;    // 飛んでいる秒
const FLY_V = 9.5;     // 飛ぶ速さ (1 秒に 9.5 メートル)
const TURN = 35 * Math.PI / 180;   // 敵がいる側へまわす角度
const BOSS_CD = 0.5;   // 大物に当てる間隔 (秒)
const BONK_MAX = 10;   // 'bonk' の音は 1 秒に 10 回まで
const END_R = 2.5;     // 終わりにおす輪の半径
const JET_T = 0.5;     // pump.js と同じ
const JET_V = 10;      // 合わせて 2.5 メートル (10 × 0.5 ÷ 2)

export default {
  id: 'lift', name: 'フォークリフト', note: '8 秒、ロボをはね飛ばして走る',
  dur: 8,
  take(ctx, fx) {
    const S = ctx.S;
    S.ride = { t: fx.dur, x: S.face.x, z: S.face.z };
    sfx(S, 'lift');
  },
  tick(ctx, fx, dt) {
    const S = ctx.S;
    // 2 台重ねた時は、先に終わった台が S.ride を null にしても、
    // のこっている台の tick が作り直す (向きは今のかたちどおり)。
    const ride = S.ride || (S.ride = { t: 0, x: S.face.x, z: S.face.z });
    ride.t = Math.max(0, fx.dur - fx.t);
    if (fx.bonkT == null) { fx.bonkT = 0; fx.bonkN = 0; fx.bossCd = 0; }
    fx.bonkT += dt;
    if (fx.bonkT >= 1) { fx.bonkT -= 1; fx.bonkN = 0; }
    if (fx.bossCd > 0) fx.bossCd -= dt;
    const px = S.player.x, pz = S.player.z;
    const es = S.enemies;
    let bossHit = false;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      // 058: 地中の敵 (e.under) ははね飛ばさない。
      if (e.under) continue;
      const ddx = e.x - px, ddz = e.z - pz;
      const d = Math.hypot(ddx, ddz);
      if (d >= e.r + HIT_R) continue;
      if (KINDS[e.kind].boss) {
        // 大物: 0.5 秒に 1 回、150。押さない。
        if (fx.bossCd <= 0) { e.hp -= DMG; bossHit = true; }
        continue;
      }
      if (e.flyT > 0) continue;   // とんでいる敵は、また当てない
      // はね飛ばす: 150 の強さで当て、進む向きを敵がいる側へ 35 度まわした
      // 向きで 0.75 秒間 9.5 メートル/秒で飛ぶ。
      e.hp -= DMG;
      e.jetT = 0; e.pushT = 0;    // はね飛ばしは、ポンプと大波のおす力より優先
      e.flyT = FLY_T; e.flyD = FLY_T;
      let edx = ddx, edz = ddz;
      if (d > 1e-6) { edx /= d; edz /= d; }
      const side = ride.x * edz - ride.z * edx >= 0 ? 1 : -1;
      const c = Math.cos(side * TURN), s = Math.sin(side * TURN);
      e.flyX = (ride.x * c - ride.z * s) * FLY_V;
      e.flyZ = (ride.x * s + ride.z * c) * FLY_V;
      S.liftHits = (S.liftHits ?? 0) + 1;
      if (fx.bonkN < BONK_MAX) { sfx(S, 'bonk'); fx.bonkN++; }
    }
    if (bossHit) fx.bossCd = BOSS_CD;
  },
  end(ctx, fx) {
    const S = ctx.S;
    S.ride = null;
    S.inv = Math.max(S.inv, 0.8);   // 0.8 秒は何も当たらない (S.inv と同じ考え)
    // まわり 2.5 メートルの普通の敵を外へ 2.5 メートル押す (pump と同じ jet の項目)。
    const es = S.enemies;
    for (let i = 0; i < es.length; i++) {
      const e = es[i];
      if (KINDS[e.kind].boss) continue;   // 普通の敵だけ
      if (e.flyT > 0) continue;           // とび中の敵はおさない
      if (e.under) continue;              // 058: 地中の敵はおさない
      const dx = e.x - S.player.x, dz = e.z - S.player.z;
      const d = Math.hypot(dx, dz);
      if (d > END_R) continue;
      // 中心から外へ。ちょうど中心の時は東へ (乱数は使わない)。
      let ux = 1, uz = 0;
      if (d > 1e-6) { ux = dx / d; uz = dz / d; }
      e.jetT = JET_T;
      e.jetX = ux * JET_V; e.jetZ = uz * JET_V;
    }
    sfx(S, 'liftend');
  },
};