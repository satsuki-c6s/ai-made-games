// 主人公へまっすぐ歩く計算 (コロ・ハネ・ゴツ・つかみクレーンが使う)。
// 磁石の輪の中の敵は遅くなる (前の刻みの e.slowFrac。大物は 0 のまま)。
// 003 で core.js の敵のループから分けた。計算の順と中身は変えない。
// 005: 場の外へ出ない計算は ctx.stage.edge がする (庭は従来と同じ)。
import { KINDS } from './index.js';
import { target } from '../crowd.js';   // 062: 回りこみの向かう場所

export function walk(ctx, e, dt) {
  // 031: 港の波に押されている間 (pushT > 0) は自分で歩かない (波が運ぶ)。
  // 036: 押し出しポンプに押されている間 (jetT > 0) も同じ。
  // 庭は pushT・jetT を付けないので、庭の計算は 1 字も変わらない。
  if (e.st !== 'walk' || e.pushT > 0 || e.jetT > 0) return;
  const S = ctx.S;
  const K = KINDS[e.kind];
  // 062: 場所ごとに target があれば (部品倉庫) 棚の回りこみの向かう場所へ。
  // ハネは棚の上を飛ぶ為、主人公へまっすぐ来る (従来どおり)。
  const t = ctx.stage.target && e.kind !== 'hane' ? target(ctx, e) : S.player;
  const ddx = t.x - e.x, ddz = t.z - e.z;
  const d = Math.hypot(ddx, ddz) || 1;
  // 磁石の輪の中の敵は遅くなる(前の刻みの e.slowFrac。大物は 0 のまま)。
  const sp = K.speed * (1 - (e.slowFrac || 0));
  e.x += (ddx / d) * sp * dt;
  e.z += (ddz / d) * sp * dt;
  ctx.stage.edge(ctx, e, e.r, true);
}
