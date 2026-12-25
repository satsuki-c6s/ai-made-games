// タイトル画面の行進 (I26): 走り手 24 人が スタートまわりを くるくると 巡る。
// 純粋な 運動学 だけ — 物理も コースの 当たりも 状態機械も 触らない。
// (gamstate.js の phase は 'title' のまま・startGame されたとき startRound が
// 全員を スタートグリッドに 配置し直すので 行進の 痕跡は 残らない)
//
// 円の 置き所: スタート道 (x ±5・z 4〜-10) の 中に 収め、
//   最初の 回る棒 (0,-16・扫引 半径 2.6) / チェックポイント (z=-12) /
//   スタート門 (z=2・柱 x±4.7) から 十分 離す。
//   tools/test-parade.mjs が この 安全圏を 機械検証する。
export const PARADE = {
  cx: 0,                 // 円の中心 x
  cz: -5.0,              // 円の中心 z
  speed: 2.3,            // 走る速さ (m/s)。本走 (5.3〜7.3) より のんびり
  rings: [3.1, 3.85, 4.6],  // 3 車線 (半径)。24 人を id%3 で 分ける
};

// id → 姿勢 { x, z, yaw, vx, vz }。t は 秒 (clock.elapsedTime を 渡す)。
// yaw の 規約: 前向き = (sin yaw, cos yaw) (main.js の 走りと同じ)。
export function paradePose(id, t) {
  const ring = id % 3;
  const r = PARADE.rings[ring];
  const dir = ring === 1 ? -1 : 1;      // 真ん中の 車線だけ 逆向き
  const w = (PARADE.speed / r) * dir;  // 角速度 (速さは 車線で 揃える)
  const a = id * 2.3999632 + t * w;    // 黄金角で ずらす (一直線に 並ばない)
  const ca = Math.cos(a), sa = Math.sin(a);
  const x = PARADE.cx + ca * r;
  const z = PARADE.cz + sa * r;
  // 進行方向 = 円周の 接線 = dir * (-sin a, cos a)
  const vx = dir * -sa * PARADE.speed;
  const vz = dir * ca * PARADE.speed;
  const yaw = Math.atan2(vx, vz);
  return { x, z, yaw, vx, vz };
}

// I26 2周目: 行進の ときどき 跳び — 描きだけの 運動学。
// 走り手 ごとに 周期と 位相が 違うので 24 人が 一斉に 跳ぶ ことは ない。
// 水平な 運動学 (paradePose) は 変えない — 「速さが 一定・yaw が 接線向き」の
// 不変条件 (test-parade) は そのまま 保たれる。y/vy だけを 返す。
//   放物線: y(u) = h * 4u(1-u)  (u = 0..1・最高点 = h)
//   縦速度: vy = h * 4(1-2u) / dur  (上昇 → 下降・着地で 0 には ならないが
//   runner の 見た目は velY で 姿勢を 決めるので 十分)
export const PARADE_HOP = { dur: 0.66, height: 0.85 };

export function paradeHop(id, t) {
  const period = 5.3 + (id % 7) * 0.9;        // 5.3〜10.7 s (id で ばらつく)
  const phase = (id * 1.73) % period;
  const local = (t + phase) % period;
  const { dur, height } = PARADE_HOP;
  if (local >= dur) return { y: 0, vy: 0, air: false };
  const u = local / dur;
  const y = height * 4 * u * (1 - u);
  const vy = height * 4 * (1 - 2 * u) / dur;
  return { y, vy, air: true };
}