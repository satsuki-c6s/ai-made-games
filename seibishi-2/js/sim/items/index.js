// アイテムの表 (005): 1 アイテム 1 表の項。ITEMS (id → 表) と itemTick・dropItem。
// 1 つのアイテムの形: { id, name, note, dur, take(ctx, fx), tick(ctx, fx, dt), end(ctx, fx) }
// S.items = 地面のアイテム { id, x, z, t } / S.effects = 効いている物 { id, t, dur }
// 箱に触れたら take を呼び、dur があれば S.effects に入れて毎刻み tick、終わりに end。
// 場の items が null の時は何もしない。乱数は使わない (乱数列をズラさない)。
// 036: アイテムの箱 (crates.js) と最初のアイテム「押し出しポンプ」(pump.js)。
// 050: 予備電池・吸い寄せ缶・金のねじ・非常ベル・鉄かぶと を足した。
// 052: フォークリフト (lift.js) を足した。
import PUMP from './pump.js';
import BATTERY from './battery.js';
import MAGCAN from './magcan.js';
import GOLDSREW from './goldscrew.js';
import BELL from './bell.js';
import HELMET from './helmet.js';
import LIFT from './lift.js';
import { crateTick } from './crates.js';

export const ITEMS = {
  pump: PUMP, battery: BATTERY, magcan: MAGCAN,
  goldscrew: GOLDSREW, bell: BELL, helmet: HELMET,
  lift: LIFT,
};

// 地面にアイテムを落とす。場の items 表が null の時は落とさない。
export function dropItem(ctx, id, x, z) {
  if (!ctx.stage.items) return;
  ctx.S.items.push({ id, x, z, t: 0 });
}

export function itemTick(ctx, dt) {
  const { S } = ctx;
  if (!ctx.stage.items) return;
  crateTick(ctx, dt);   // 036: 箱が降りる決まり・取り方・ポンプの動き (items 表のある場所だけ)。
  // 地面のアイテム: 主人公の半径 + 0.5 の所へ触れたら取る (修理箱と同じ距離)。
  for (let i = S.items.length - 1; i >= 0; i--) {
    const it = S.items[i];
    it.t += dt;
    const d = Math.hypot(it.x - S.player.x, it.z - S.player.z);
    if (d > S.player.r + 0.5) continue;
    S.items.splice(i, 1);
    const def = ITEMS[it.id];
    if (!def) continue;
    const fx = { id: it.id, t: 0, dur: def.dur || 0 };
    if (def.take) def.take(ctx, fx);
    if (fx.dur > 0) S.effects.push(fx);   // dur があれば毎刻み tick する
  }
  // 効いている物: t を進めて tick。dur を過ぎたら end して消す。
  for (let i = S.effects.length - 1; i >= 0; i--) {
    const fx = S.effects[i];
    fx.t += dt;
    const def = ITEMS[fx.id];
    if (def && def.tick) def.tick(ctx, fx, dt);
    if (fx.dur > 0 && fx.t >= fx.dur) {
      S.effects.splice(i, 1);
      if (def && def.end) def.end(ctx, fx);
    }
  }
}
