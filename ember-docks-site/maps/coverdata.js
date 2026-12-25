// maps/coverdata.js — 遮蔽物の一覧 (cover) を colliders から 1 回だけ 作る
//   回 18 (N12): ボットが "撃たれた時と リロードの時に 走る 遮蔽物" を
//   マップの データ (world.cover) から 読む。colliders を 毎フレーム 絞り直す
//   のではなく、マップが 返す 一覧を ボットが 読む (単一の事実 = 回 2 の教訓)。
//
//   純粋モジュール (three を import しない — Box3 の min/max を 直接 読む):
//   colliders (THREE.Box3 の配列) から 遮蔽物になる物だけを 抜き出す。
//   抜き出しの 決まりは bots.js の _findCover が 以前 colliders に 直接把
//   けていた 条件と 同じ (別計算に しない):
//     - 細い物 (x と z の 両方が 0.5 m 未満) は 遮蔽に ならない → 除外
//     - 高すぎる物 (中心の高さが 3 m 超 = 2 階通路 など) は 地面の 陰に
//       ならない → 除外
//   残りを { x, z, w, d, h, cy } (中心の x/z と 幅・奥行き・高さ・中心の
//   高さ) の 配列に する。値は colliders の 同じ Box3 から 直接 計算する。
export function coverFromColliders(colliders){
  const out = [];
  for (const box of colliders){
    const w = box.max.x - box.min.x;
    const d = box.max.z - box.min.z;
    if (w < 0.5 && d < 0.5) continue; // 細い柱は遮蔽にならない
    const cy = (box.max.y + box.min.y) / 2;
    if (cy > 3) continue;             // 高すぎる物は地面の陰にならない
    out.push({
      x: (box.max.x + box.min.x) / 2,
      z: (box.max.z + box.min.z) / 2,
      w, d,
      h: box.max.y - box.min.y,
      cy,
    });
  }
  return out;
}
