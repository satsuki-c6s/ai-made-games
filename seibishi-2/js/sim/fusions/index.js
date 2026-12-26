// 工具の合体 (089): FUSIONS (id → 表)。1 形 = { id, name, needs, tick }。
// fusionTick(ctx, dt) は S.fusions にある物の tick だけを呼ぶ。
// S.fusions が無ければすぐ戻る (合体を取るまでは計算は 1 字も変わらない)。
// 工具を動かした後に 1 回呼ぶ (js/sim/core.js)。
// 新しい形は file を 1 つ足って、この表に足す (089b: koujitai 済み)。
import TATSUMAKI from './tatsumaki.js';
import KAMINARI from './kaminari.js';
import KOUJITAI from './koujitai.js';

export const FUSIONS = { tatsumaki: TATSUMAKI, kaminari: KAMINARI, koujitai: KOUJITAI };

export function fusionTick(ctx, dt) {
  const f = ctx.S.fusions;
  if (!f) return;
  for (const id in f) {
    if (!f[id]) continue;
    const F = FUSIONS[id];
    if (F) F.tick(ctx, dt);
  }
}