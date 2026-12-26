// 当たり光の門 (029c): 同じ敵が続けて当たっても、光るのを 1 秒に 4 回までに抑える。
// view 側だけの道具 (sim は触らない)。かぎは敵の object (敵が無くなれば WeakMap が
// 自動的に片付ける)。now は view の時間 (秒)。
const last = new WeakMap();

// 今回 光るべきか true を返し、その時刻を記録する。前の光から 0.25 秒 (1/4 秒)
// 経っていなければ false (光らせない)。
export function hitFlash(e, now) {
  const t = last.get(e);
  if (t != null && now - t < 0.25) return false;
  last.set(e, now);
  return true;
}