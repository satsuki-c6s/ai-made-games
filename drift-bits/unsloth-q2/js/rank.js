// 風車谷ドリフト杯 - 順位の計算 (I11・回 45 で独立させた純粋な関数)。
//
// 順位は毎コマ、コースを進んだ量 (周の数・区切りの地点・次の区切りまでの
// 距離 = progress) で決める。
//   - ゴール済み (finished) は finishTime が早い順。
//   - 未ゴールは progress (m) が大きい順。
//   - 同点はスタート順 (_grid) で割る。sort の安定性に頼らず、
//     毎コマの順位が常に同じになる (表示のゆらげ防止)。
//
// 逆走と近道は progress 側の (kart.js の cpCount) で排除済みなので、
// ここでは「並べる」ことだけに集中する。

// 順位を並べた一覧を返す (先頭 = 1 位)。
export function rankKarts(karts) {
  const grid = k => (Number.isFinite(k._grid) ? k._grid : 0);
  const fin = karts.filter(k => k.finished)
    .sort((a, b) => (a.finishTime - b.finishTime)
      || (b.progress - a.progress)
      || (grid(a) - grid(b)));
  const unf = karts.filter(k => !k.finished)
    .sort((a, b) => (b.progress - a.progress) || (grid(a) - grid(b)));
  return [...fin, ...unf];
}

// 1 位からの差 (ms)。finishTime が無い/leader が無ければ 0。
export function gapMs(k, leaderMs) {
  if (!k.finished || !Number.isFinite(leaderMs)) return 0;
  return Math.max(0, k.finishTime - leaderMs);
}

// 未ゴールのカートの「ゴールしそうな時刻」の推定 (ms)。
// 残り距離 (3 周分 - progress) を、今の速さとこれからの平均速さの
// 大きい方で割る。平均速さは progress / 経過時間 から出す。
// 下限 6 m/s (ほぼ止まっていても「たぶん進む」と推定する)。
// 表示では「≈」を付けるので、正確な時間ではないことが伝わる。
export function estimateFinishMs(k, raceTimeMs, trackLength) {
  if (!Number.isFinite(trackLength) || trackLength <= 0) return 0;
  const remain = Math.max(0, 3 * trackLength - (Number.isFinite(k.progress) ? k.progress : 0));
  const tSec = Math.max(0.001, (Number.isFinite(raceTimeMs) ? raceTimeMs : 0) / 1000);
  const avg = Math.max(0, (Number.isFinite(k.progress) ? k.progress : 0) / tSec);
  const v = Math.max(Number.isFinite(k.speed) ? k.speed : 0, avg, 6);
  return (Number.isFinite(raceTimeMs) ? raceTimeMs : 0) + (remain / v) * 1000;
}