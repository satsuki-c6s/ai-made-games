// 大物の攻撃が主人公に当たった時の、ただ 1 つの入り口 (073a)。
// 減ったら true。無敵の間・フォークリフトの間・鉄かぶとで防いだ時は false。
import { guardHit } from './items/helmet.js';
import { sfx } from './data.js';

export function hurtPlayer(ctx, dmg) {
  const S = ctx.S;
  if (S.inv > 0 || S.ride) return false;
  if (guardHit(ctx)) return false;
  S.hp -= dmg;
  S.inv = 0.7;
  sfx(S, 'hurt');
  return true;
}
