// rows.js — 物の列の配置の共通機械 (回65: 気持ちよさ 2 周目)
// 回30 の town.js の ROWS (面1 だけ) を、面 2〜5 の builder にも広げる。
// 配置の logic は town.js と同じ:
//   - 小物を ROW_SPACING 1.25m 間隔で 1 列に並べる。始めの穴 (holeR 1.0) の
//     落下範囲の直径 1.2m より広いので、穴が列に沿って動くと高々 1 個ずつ
//     順に落ちる (続けて落とすと倍率が上がる — 回30 の comboMult と噛み合う)。
//   - 列のメンバーは「意図的に隣接」なので互いを邪魔とは数えない
//     (placed の 0.4m の余りは固定の配置だけを against する)。
//   - 固定の配置に邪魔された時だけその slot をスキップする。
//   - 列は散らし (scatter) の前に置くので、散らしは列を避けて配置される。
//     散らしの数は列の分だけ減らす (小物の合計 size は変わらない —
//     育つ量の境は test/growth・面ごとの test が守る)。
// pure module (import 無し・DOM を触らない) — node で試せる。
export const ROW_SPACING = 1.25;

// rows: [{ kind, n, x0, z0, dx, dz, rotY? }] の配列
//   dx/dz は単位方向 (1/0 または 0/1)。間隔の掛数は ROW_SPACING。
// ctx: { placed (配置済みの { x, z, r } の配列・spawn が push する),
//        kindSize(kind) → size, spawn(kind, x, z, rotY) → 物 (または undefined),
//        maxAbs (既定 41), rowIdBase (既定 0 — 列の id の起点) }
// 返り値: { placedCount (並んだ個数), slots (placed のうち列の index) }
// 回99: spawn が 物 を 返したら o.rowId / o.rowIndex を 付ける
// (列の 連鎖 — main.js の chainStep が 使う)。spawn が 何も 返さない
// builderでも 動きは 変わらない (tag しないだけ)。
export function placeRows(rows, ctx) {
  const placed = ctx.placed;
  const maxAbs = ctx.maxAbs === undefined ? 41 : ctx.maxAbs;
  const slots = [];
  const rowIdBase = ctx.rowIdBase || 0;
  let placedCount = 0;
  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
    const size = ctx.kindSize(row.kind);
    for (let i = 0; i < row.n; i++) {
      const x = row.x0 + row.dx * ROW_SPACING * i;
      const z = row.z0 + row.dz * ROW_SPACING * i;
      if (Math.abs(x) > maxAbs || Math.abs(z) > maxAbs) continue;
      let ok = true;
      for (let p = 0; p < placed.length; p++) {
        if (slots.includes(p)) continue; // 列の物は隣接していい
        const q = placed[p];
        if (Math.hypot(q.x - x, q.z - z) < q.r + size + 0.4) { ok = false; break; }
      }
      if (!ok) continue; // 固定の配置に邪魔された時だけスキップ
      const o = ctx.spawn(row.kind, x, z, row.rotY);
      if (o) { o.rowId = rowIdBase + ri; o.rowIndex = i; } // 回99: 列の 仲間
      slots.push(placed.length - 1);
      placedCount++;
    }
  }
  return { placedCount, slots };
}