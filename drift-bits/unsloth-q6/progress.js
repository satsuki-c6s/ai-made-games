// progress.js — 順位のための区切り地点と周のカウント (回 12)
// 順位は「周の数・通った区切り地点・次の区切りまでの距離」で毎コマ決める。
// s = 道の連続座標 (区切り 1 本 = 1 単位)。スタート線の手前が 0 より少し小さい値。
//   s = 周数 × 区切り本数 + 通った区切り + 次の区切りまでの割合
// s は道の標本 (idx) からのみ作る。逆走すれば s は戻り (周には数えない)、
// 道上を横切っても s は進まない (近道は周に数えない)。
export const CHECKPOINT_COUNT = 24; // 区切り地点の数 (16 以上)

export function createProgressSystem({ N, laps, trackLen, count = CHECKPOINT_COUNT }) {
  const CP = count;
  // 区切り地点の標本番号 (スタート線 = 0 番)
  const cpIdx = [];
  for (let j = 0; j < CP; j++) cpIdx.push(Math.round((j * N) / CP) % N);
  const zoneLen = trackLen / CP; // 区切り 1 本あたっての道の長さ (m・目安)

  // スタート配置 (ゴールラインの少し後ろ) から数え直す
  function resetKart(k, back = 0.006) {
    k.s = -back * CP; // 連続座標 (区切り単位)
    k.cpPassed = -1;  // 通った区切り本数 (floor(s)。スタート前なので -1)
    k.cp = CP - 1;    // 直近の通った区切りの番号 (0..CP-1)
    k.cpFrac = 0;     // 直近の区切りから次の区切りまでの割合 (0..1)
    k.lap = 1;
    k.finished = false;
    k.finishTime = 0;
  }

  // 毎コマ: 道の標本番号から s を連続的に追わせる
  function update(k, idx) {
    const zone = (idx * CP) / N; // 今いる区切り帯 [0, CP)
    let d = zone - (((k.s % CP) + CP) % CP);
    if (d > CP / 2) d -= CP;
    if (d < -CP / 2) d += CP;
    k.s += d;
    k.cpPassed = Math.floor(k.s);
    k.cp = ((k.cpPassed % CP) + CP) % CP;
    k.cpFrac = k.s - k.cpPassed;
    k.lap = Math.max(1, Math.min(laps, Math.floor(k.s / CP) + 1));
    return k;
  }

  // 3 周目のゴール (s が laps × CP を超えた) で順位を決める
  function markFinish(k, raceTime) {
    if (!k.finished && k.s >= laps * CP) {
      k.finished = true;
      k.finishTime = raceTime;
    }
    return k.finished;
  }

  // 次の区切り地点までの道の長さ (m)
  function distanceToNext(k) {
    return (1 - k.cpFrac) * zoneLen;
  }

  // 周数で表した進んだ量 (周単位。HUD やデバッグ用)
  function progressOf(k) {
    return k.s / CP;
  }

  // 順位: ゴール済みは時間の順、ゴール前 s の大きい順 (毎コマ)
  function rankKarts(karts) {
    return [...karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.s - a.s;
    });
  }

  return { count: CP, cpIdx, zoneLen, resetKart, update, markFinish, distanceToNext, progressOf, rankKarts };
}