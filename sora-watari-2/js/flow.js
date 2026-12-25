// ソラワタリ — 落ちた時と チェックポイントの 流れ (I24)
//
// ここには 純粋な 論理 だけ を 置く: three も DOM も WebAudio も 触らない。
//   → node の test-fallflow.mjs が stub 付きで 検証できる
//     (js/gamstate.js を 切り出した のと同じ 流儀)。
// 副作用 (音・表示・粒) は ctx.hooks 経由で 外 (main.js) が 鳴らす。
//
// ctx: { fx, killY, cloudY, hooks: { onPlayerFall, onPlayerRespawn, onPlayerCheckpoint } }
// course: js/course.js の Course ({ spawn, checkpoints, routes, ... })
// runner: main.js の runners[i] (pos/vel は {x,y,z,set} を もの)

// 落ちた時の流れ: 奈落の底 (killY) を 下回ったら —
//   1. 落ちた所 (雲の海) に しぶき (fx は ctx 経由・ボットも 同じ)
//   2. プレイヤーなら hook (音・表示・カウントは main.js が 鳴らす)
//   3. 最後の チェックポイント (なければ スタート) に 戻して 起き上がり から 再スタート
//   4. ジャンプ/棒の ロールと waypoint を やり直し (ループ防止・I15/I16)
export function checkFall(r, course, ctx) {
  if (r.pos.y > ctx.killY) return false;
  ctx.fx.splash(r.pos.x, ctx.cloudY + 0.5, r.pos.z);
  // I24 3周目: 戻り地点 (cp) を hook に 渡す — 表示が 「どこから
  // もういちどか」を 言えるように (main.js の おとした… 表示)。
  const cp = r.lastCP || course.spawn;
  if (r.isPlayer) ctx.hooks.onPlayerFall(cp);
  r.pos.set(cp.x, cp.y + 0.1, cp.z);
  r.vel.set(0, 0, 0);
  r.state = 'getup';
  r.stateT = 0.5;
  r.stateDur = 0.5;   // I17
  r.onGround = false;
  r.diving = false;
  r.hitCd = 1.0;
  r._lastGap = -1;   // ジャンプの失敗ロールやり直し (ループ防止)
  r._barSeen.length = 0;   // I16: 棒の跳びロールもやり直し
  r._waitT = 0;      // I39: 待機の時間 (patience) もやり直し
  reselectWaypoint(r, course);
  if (r.isPlayer) ctx.hooks.onPlayerRespawn(cp);
  return true;
}

// チェックポイントを 通ったか 調べる。順に しか 進まない (skip できない)。
// 通ったら hook (表示と音は main.js が 鳴らす)。1 フレームで 複数 通っても
// hook は 1 回 (passed に 数 を 渡す)。戻り値は 通った数 (0 なら 何も 起きていない)。
export function checkCheckpoint(r, course, ctx) {
  let passed = 0;
  for (let i = r.cpIndex + 1; i < course.checkpoints.length; i++) {
    const cp = course.checkpoints[i];
    if (r.pos.z <= cp.z && Math.abs(r.pos.x - cp.x) < 8) {
      r.cpIndex = i;
      r.lastCP = cp;
      passed++;
    } else break;
  }
  if (passed > 0 && r.isPlayer) ctx.hooks.onPlayerCheckpoint(r.lastCP, passed);
  return passed;
}

// I15: リスポーン後、現在のルートの「チェックポイントより先 (進行方向)」の
// waypoint から wpIdx を 選び直す。古い wpIdx のままだと 遥か先の waypointまで
// 直線を歩き、コース外れや 落ちる床の 縁を 歩み落ち する ループが できる
// (第 4 回から 既知の 現象)。高さの違う 区間 (昇り段の 上など) を 避けるため
// cp.y に 近い waypoint だけを 選ぶ。
// (I24: main.js から 移しただけ — 論理は 変えない)
export function reselectWaypoint(r, course) {
  const route = course.routes[r.routeIdx % course.routes.length];
  const cp = r.lastCP || course.spawn;
  let best = 0, bestD = Infinity;
  for (let i = 0; i < route.length; i++) {
    const wp = route[i];
    if (wp.z > cp.z + 1.0) continue;            // チェックポイントより手前は 無視
    if (Math.abs(wp.y - cp.y) > 2.5) continue;  // 高さの違う 区間は 無視
    const d = Math.hypot(wp.x - r.pos.x, wp.z - r.pos.z);
    if (d < bestD) { bestD = d; best = i; }
  }
  r.wpIdx = best;
}
