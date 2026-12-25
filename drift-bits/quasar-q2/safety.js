// safety.js - ゲームループの安全ネット (回 35・I01)
//
// 回 10 の教訓: frame() の中で 1 回の例外が requestAnimationFrame の再スケジュールを
// 止め、画面全体が no-frames (fps 0・三角形 0) になった。その時 updateHud だけ
// try/catch していたが、world/kart/fx/描画のどこで例外が出ても同じ崩れ方をする。
//
// このモジュールは「 subsystem ごとに例外を捕まえ・警告は回数制限付きで出し・
// ループは止めない」を純粋関数として提供する。main.js の frame() がこれを使い、
// 計算 (simulation) と描画 (rendering) を別々に守る。どちらが壊れても
// rAF は再スケジュールされ、canvas は描き続けられる。

// makeLoopGuard(): 1 つの guard 関数を作る。
//   guard(label, fn) — fn() を try/catch で実行。
//     成功 → true・例外 → console.warn (label 付き) し false。
//   警告は maxLogs 回まで (同じ例外が毎コマ出ても console を埋めない)。
//   fn が throw しないこと自体は保証しないが、guard を通す限り例外は外に出ない。
export function makeLoopGuard(maxLogs = 5) {
  const max = Math.max(0, Math.floor(Number.isFinite(maxLogs) ? maxLogs : 5));
  let logged = 0;
  return function run(label, fn) {
    try {
      fn();
      return true;
    } catch (err) {
      if (logged < max) {
        logged += 1;
        console.warn(`[${label}] 失敗 (ゲームは続く):`, err);
      }
      return false;
    }
  };
}