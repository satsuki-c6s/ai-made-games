// 出来事の絵の表 (084): id → 絵の file。出来事の絵はこれから 7 つに増える。
//   buildEventViews(scene) → { id: 絵の物, … } (createView が 1 回呼ぶ)。
//   syncEventViews(V, sim, now, kick) — js/view.js の sync が毎コマ呼ぶ。
// 各 file は build…(scene) と sync…(物, sim, now, kick) を返す (view の作法と同じ)。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import { buildRain, syncRain } from './rain.js';   // 084: 部品の雨 (S.drops2)
import { buildKin, syncKin } from './kin.js';       // 084a: 金のゴツ (e.gold)
import { buildRoller, syncRoller } from './roller.js'; // 086: 地ならし機 (S.roller)
import { buildFence, syncFence } from './fence.js';   // 086a: 電気の柵 (S.fence)
import { buildMaigo, syncMaigo } from './maigo.js';   // 088: 迷子のロボ (S.maigo)
import { buildHousou, syncHousou } from './housou.js'; // 088a: 場内放送 (S.event)
import { buildTorokko, syncTorokko } from './torokko.js'; // 088b: 暴走トロッコ (S.torokko)

export const EVENT_VIEWS = {
  rain: { build: buildRain, sync: syncRain },
  kin: { build: buildKin, sync: syncKin },
  roller: { build: buildRoller, sync: syncRoller },
  fence: { build: buildFence, sync: syncFence },
  maigo: { build: buildMaigo, sync: syncMaigo },
  housou: { build: buildHousou, sync: syncHousou },
  torokko: { build: buildTorokko, sync: syncTorokko },
};

export function buildEventViews(scene) {
  const V = {};
  for (const id in EVENT_VIEWS) V[id] = EVENT_VIEWS[id].build(scene);
  return V;
}

export function syncEventViews(V, sim, now, kick) {
  for (const id in EVENT_VIEWS) EVENT_VIEWS[id].sync(V[id], sim, now, kick);
}
