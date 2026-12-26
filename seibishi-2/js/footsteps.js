// 群れの足音の計算 (A13)。純粋な関数だけ (sim にも DOM にも触れない)。
// main.js が「いつ・どの強さで鳴らすか」ここに決めて聞く。
// 近くの敵の数から、足音の間隔と強さを作る。
import { isBoss } from './sim/kinds/roles.js';   // 043b: 大物の見分けは 1 か所から

export const STEP_MIN = 6;     // この数以上の敵が近い時に鳴り始める

// 主人公から 12 以内の普通の敵の数 (大物 2 種は数えない)。
export function hordePressure(sim) {
  const px = sim.player.x, pz = sim.player.z;
  let n = 0;
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。順は従来と同じ。
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (isBoss(e.kind)) continue;
    const dx = e.x - px, dz = e.z - pz;
    if (dx * dx + dz * dz <= 144) n++;
  }
  return n;
}

// 12 以内の一番近い敵の向き (主人公からのずれ)。足音をそちらへパンする為
// (A13 5 周目)。居なければ null。out に書き込んで返す (毎コマ新品を作らない)。
export function hordeDir(sim, out) {
  const px = sim.player.x, pz = sim.player.z;
  let best = Infinity, bx = 0, bz = 0;
  const es = sim.enemies;
  for (let i = 0; i < es.length; i++) {
    const e = es[i];
    if (isBoss(e.kind)) continue;
    const dx = e.x - px, dz = e.z - pz;
    const d2 = dx * dx + dz * dz;
    if (d2 > 144 || d2 >= best) continue;
    best = d2; bx = dx; bz = dz;
  }
  if (best === Infinity) return null;
  out.x = bx; out.z = bz;
  return out;
}

// 足音の間隔 (秒)。多いほど速く (0.5 → 0.16 で下限)。
export function stepInterval(n) {
  return Math.max(0.16, 0.5 - (n - STEP_MIN) * 0.011);
}

// 足音の強さ (0〜1)。4 体以下は 0、40 体で 1。
export function stepIntensity(n) {
  return Math.min(1, Math.max(0, (n - 4) / 36));
}
