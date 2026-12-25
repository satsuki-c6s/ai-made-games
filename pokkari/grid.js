// grid.js — 近い物だけ調べる格子 (回24・pure module)
// 物の x/z は面の中で動かない (落下中も o.x/o.z は元の位置のまま) ので、
// 格子は「増やした時」と「消した時」だけ直せばよい。
// three.js を import しない (node のテストでもそのまま跑れる)。
//
// 使いかた:
//   const grid = createGrid(8);            // 8m 方目の格子
//   grid.rebuild(objects);                // 面の作り直し・リセット時
//   grid.add(o); grid.remove(o);          // bench の追加・消えた物の時
//   const near = grid.query(x, z, r, []); // (x±r, z±r) にかかっている物を集める

export function createGrid(cellSize) {
  const cell = cellSize > 0 ? cellSize : 8;
  const buckets = new Map(); // key -> [object, ...]

  function keyOf(ix, iz) {
    // 町の範囲 (±45m) では ix/iz は -6〜6 前後。衝突しない整数キー。
    return (ix + 512) * 1024 + (iz + 512);
  }
  function cellXZ(o) {
    return [Math.floor(o.x / cell), Math.floor(o.z / cell)];
  }
  function insert(o) {
    const [ix, iz] = cellXZ(o);
    const k = keyOf(ix, iz);
    let b = buckets.get(k);
    if (!b) { b = []; buckets.set(k, b); }
    b.push(o);
  }

  return {
    cell,
    add(o) { insert(o); },
    remove(o) {
      const [ix, iz] = cellXZ(o);
      const b = buckets.get(keyOf(ix, iz));
      if (!b) return;
      const i = b.indexOf(o);
      if (i >= 0) b.splice(i, 1);
      if (b.length === 0) buckets.delete(keyOf(ix, iz));
    },
    clear() { buckets.clear(); },
    // 面の作り直し・リセット時 (state が 'gone' の物は入れない)
    rebuild(list) {
      buckets.clear();
      for (const o of list) {
        if (o.state !== 'gone') insert(o);
      }
    },
    // (x-r, z-r) 〜 (x+r, z+r) にかかっている格子の物を out に集める。
    // out は呼び出し側の配列を再利用してよい (中身を空にしてから埋める)。
    query(x, z, r, out) {
      out.length = 0;
      const x0 = Math.floor((x - r) / cell), x1 = Math.floor((x + r) / cell);
      const z0 = Math.floor((z - r) / cell), z1 = Math.floor((z + r) / cell);
      for (let ix = x0; ix <= x1; ix++) {
        for (let iz = z0; iz <= z1; iz++) {
          const b = buckets.get(keyOf(ix, iz));
          if (b) {
            for (let i = 0; i < b.length; i++) out.push(b[i]);
          }
        }
      }
      return out;
    },
  };
}