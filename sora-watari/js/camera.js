// camera.js — I19: カメラの幾何ヘルパ (純関数・headless でテスト可能)
//
// main.js の updateCamera から使う「点が床に埋まるか」「視点を短くできるか」だけを
// ここに置く。THREE を import しないので node でそのまま検証できる。

// 道の床の厚み (course.js の ROAD_H と同じ値)。
// 床は topY から ROAD_H 下まで続く板なので、カメラの当たりも同じ範囲を見る。
export const ROAD_H = 0.7;

// 点 (x,y,z) が course の床の板 (margin m だけ広めた箱) の内側か。
// 落ちている床 (tile.state = fall/gone) は 当たりなし
// (topY = -999 なので 自動的に 外れるが、state でも 明示的に 除く)。
export function camBlocked(course, x, y, z, m = 0.35) {
  for (const p of course.platforms) {
    if (p.tile && (p.tile.state === 'fall' || p.tile.state === 'gone')) continue;
    if (x < p.x0 - m || x > p.x1 + m) continue;
    if (z < p.z0 - m || z > p.z1 + m) continue;
    if (y < p.topY - ROAD_H - m || y > p.topY + m) continue;
    return true;
  }
  return false;
}

// 見ている点 (head: 走り手の 頭) から desired (カメラの 欲しい位置) への
// 線分上で、「床に埋まらない 一番 desired に 近い 点」の 割合 f (0..1) を返す。
// f=1 なら desired のまま。埋まるなら 手前へ 詰める (壁や床に 埋まらない)。
// desired 側から head 側へ steps 回 調べ、最初に見つかった 安全な f を返す。
// 全部 埋まる 稀な 場合は 下限 minF を返す。
export function camSafeFraction(course, hx, hy, hz, cx, cy, cz, steps = 14, minF = 0.22) {
  for (let i = steps; i >= 1; i--) {
    const f = i / steps;
    const x = hx + (cx - hx) * f;
    const y = hy + (cy - hy) * f;
    const z = hz + (cz - hz) * f;
    if (!camBlocked(course, x, y, z)) return f;
  }
  return minF;
}

// I19 2周目: a → b の 経路上で、「a 側から 見て 床に 埋まる 手前まで」の
// 割合 f (0..1) を返す。経路が 全部 安全なら 1。
// 使う所: カメラの lerp の 係数を clamp して、速い 移動や はね返しで
// カメラが 床の 中を 通らないように する (camSafeFraction は 終点側の
// 検査なので、補間 の 途中の 通り抜けは これで 止める)。
export function camPathFraction(course, ax, ay, az, bx, by, bz, steps = 10) {
  let lastSafe = 0;
  for (let i = 1; i <= steps; i++) {
    const f = i / steps;
    const x = ax + (bx - ax) * f;
    const y = ay + (by - ay) * f;
    const z = az + (bz - az) * f;
    if (camBlocked(course, x, y, z)) return lastSafe;
    lastSafe = f;
  }
  return 1;
}

// 回 102 (★★): 門の柱などの 縦の 筒 — カメラが 入って はいけない 物。
//   course.js の addGate が camBlockers に 登録する ({x, z, r, y0, y1})。
//   camBlocked / camSafeFraction / camPathFraction は 床 (platforms) しか
//   見ていないので、ゴール門の 柱を 周回する カメラが 筒の 中に 入って
//   画面が 柱の 面だけで 埋まる ことが あった (優勝の 場面で 茶色の面と
//   文字だけ になる 問題)。筒の 外へ 押し出す 純関数を ここに 置く。

// 点 (x,y,z) を 筒 (y0..y1 の 間) の 外へ 水平に 押し出す。margin だけ
// 手前で 止める。筒の 中に いない なら 変えない。軸の 真上など 退化した
// 向き (+z 側) は 常に 同じ 側へ 押し出す (決定的に)。
export function camPushOutCyl(blockers, x, y, z, margin = 0.3) {
  let ox = x, oz = z;
  for (const b of blockers) {
    if (y < b.y0 - margin || y > b.y1 + margin) continue;
    const dx = ox - b.x, dz = oz - b.z;
    const d = Math.hypot(dx, dz);
    const need = b.r + margin;
    if (d >= need) continue;
    if (d < 1e-4) { ox = b.x; oz = b.z + need; continue; }
    ox = b.x + (dx / d) * need;
    oz = b.z + (dz / d) * need;
  }
  return [ox, y, oz];
}

// 中心 (cx,cz) の 半径 R の 円周 (高さ y) が 全部の 筒から margin 以上
// 離れて いるか。円周と 軸の 距離は |R - d| (d = 中心から 軸まで) なので
// 筒ごとに 1 回の 引き算で 済む。
export function camCircleClear(blockers, cx, cz, R, y, margin = 0.35) {
  for (const b of blockers) {
    if (y < b.y0 - margin || y > b.y1 + margin) continue;
    const d = Math.hypot(cx - b.x, cz - b.z);
    if (Math.abs(R - d) < b.r + margin) return false;
  }
  return true;
}

// 周回半径の 候補 (大きい順) から、筒に 触れない 最初の 半径を 選ぶ。
// どの 候補も 触れる 時は 一番 小さい (内側 = 柱の 間を 通る) を 返す。
export function pickCamOrbitRadius(blockers, cx, cz, y, candidates, margin = 0.35) {
  for (const R of candidates) {
    if (camCircleClear(blockers, cx, cz, R, y, margin)) return R;
  }
  return candidates[candidates.length - 1];
}

// I19 2周目: はじかれた時の ゆれ の サンプル (純関数・決定的)。
// 白い ノイズ の 代わりに 何枚かの サイン波を 重ねて、なめらかに 震える。
// amp=0 なら [0,0,0]。|dx|,|dy| ≤ amp・|roll| ≤ 0.35*amp を 保証する。
// t: 秒・amp: 振幅 (呼び出し側が shakeT に 比例して 減衰させる)・
// seed: はじかれた ごとに 替える 乱数 (震れの 形を 毎回 変える)。
export function shakeSample(t, amp, seed = 0) {
  if (amp <= 0) return [0, 0, 0];
  const a = t * 47 + seed * 13.7;
  const dx = (Math.sin(a) * 0.6 + Math.sin(a * 2.31 + 1.7) * 0.4) * amp;
  const dy = (Math.sin(a * 1.13 + 2.9) * 0.6 + Math.sin(a * 2.71 + 0.6) * 0.4) * amp;
  const roll = Math.sin(a * 0.87 + 4.2) * amp * 0.35;
  return [dx, dy, roll];
}