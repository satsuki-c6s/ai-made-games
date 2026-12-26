// 押し出しポンプ (036): 最初のアイテム。取った場所を中心に水の輪が 0.45 秒で
// 半径 0 → 9 へ広がり、輪が届いた敵を中心に外へ 7 メートル押す (大物は 0.7)。
// 大波の pushT とまざらない様に、別の項目 e.jetT / e.jetX / e.jetZ を使う。
// 押している間 (jetT > 0) は敵は自分では動かない (walk.js・don.js・last.js が見る)。
// 乱数は使わない (同じ種なら毎回同じ)。
import { sfx } from '../data.js';
import { KINDS } from '../kinds/index.js';

const RING_T = 0.45;      // 輪が 0 → 9 へ広がる秒
const RING_MAX = 9;       // 輪の最大の半径
const JET_T = 0.5;        // 押す力の続き (秒)
const JET_V = 28;         // 普通の敵の速さ (合わせて 7 メートル: 28 × 0.5 ÷ 2)
const JET_V_BOSS = 2.8;   // 大物 (合わせて 0.7 メートル)
const FX_T = 0.9;         // S.pumpFx (絵のため) の残り秒

export default {
  id: 'pump', name: '押し出しポンプ', note: 'まわりのロボを、外へ押し流す',
  dur: 0.7,
  take(ctx, fx) {
    const S = ctx.S;
    fx.x = S.player.x; fx.z = S.player.z;   // 取った場所を中心に
    if (ctx.pumpN == null) ctx.pumpN = 0;
    fx.pid = ++ctx.pumpN;                   // このポンプの番地 (同じ敵を 2 回押さない)
    S.pumpFx = { x: fx.x, z: fx.z, t: 0, r: 0 };
    sfx(S, 'pump');
  },
  tick(ctx, fx, dt) {
    const S = ctx.S;
    // 輪が届いた所にいる敵を押す (このポンプで 1 回だけ)。
    const ring = RING_MAX * Math.min(1, fx.t / RING_T);
    for (let i = 0; i < S.enemies.length; i++) {
      const e = S.enemies[i];
      if (e.jetPid === fx.pid) continue;
      if (e.under) continue;   // 058: 地中の敵 (e.under) はおされない
      const ddx = e.x - fx.x, ddz = e.z - fx.z;
      const d = Math.hypot(ddx, ddz);
      if (d > ring) continue;               // 輪はまだ届いていない
      // 中心から外へ。ちょうど中心の時は東へ (乱数は使わない)。
      let ux = 1, uz = 0;
      if (d > 1e-6) { ux = ddx / d; uz = ddz / d; }
      const sp = KINDS[e.kind].boss ? JET_V_BOSS : JET_V;
      e.jetT = JET_T;
      e.jetX = ux * sp; e.jetZ = uz * sp;
      e.jetPid = fx.pid;
    }
  },
};

// 毎刻み (itemTick から呼ぶ): 押されている敵の動きと S.pumpFx (絵のため)。
// 押す力は大波と同じ考え: 速さ × (jetT / 0.5) × dt で始めは速く 0.5 秒で止まる。
export function jetTick(ctx, dt) {
  const { S, stage } = ctx;
  for (let i = 0; i < S.enemies.length; i++) {
    const e = S.enemies[i];
    if (e.jetT > 0) {
      e.x += e.jetX * (e.jetT / JET_T) * dt;
      // 040: 行進の敵の z は行進の動きだけ (jet の z 分と stage.edge は効かせない)。
      if (!e.march) e.z += e.jetZ * (e.jetT / JET_T) * dt;
      e.jetT -= dt;
      if (!e.march) stage.edge(ctx, e, e.r, true);   // 港では海へ出られる (落ちるのは port.tick)
    }
  }
  const p = S.pumpFx;
  if (p) {
    p.t += dt;
    p.r = RING_MAX * Math.min(1, p.t / RING_T);
    if (p.t > FX_T) S.pumpFx = null;
  }
}
