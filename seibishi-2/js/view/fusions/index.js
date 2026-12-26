// 合体工具の絵の表 (090): id → 絵の file。S.fusions にある物だけを動かす。
//   buildFusionViews(scene) → { id: 絵の物, … } (createView が 1 回呼ぶ)。
//   syncFusionViews(V, sim, now, kick) — js/view.js の sync が毎コマ呼ぶ。
// 竜巻 (tatsumaki) の絵は 090a で足した。雷スパナ (kaminari) は 090b で足した。
// 空の工事隊 (koujitai) の絵は 090c で足した (S.beams2 の絵。計算は変えない)。
// 各 file は build…(scene) と sync…(物, sim, now, kick) を返す (view の作法と同じ)。
// 遊びの計算 (js/sim/) は変えない。絵だけ。
import TATSUMAKI from './tatsumaki.js';   // 090a: ねじの竜巻の絵
import KAMINARI from './kaminari.js';     // 090b: 雷スパナの絵
import KOUJITAI from './koujitai.js';     // 090c: 空の工事隊の絵

export const FUSION_VIEWS = { tatsumaki: TATSUMAKI, kaminari: KAMINARI, koujitai: KOUJITAI };

export function buildFusionViews(scene) {
  const V = {};
  for (const id in FUSION_VIEWS) V[id] = FUSION_VIEWS[id].build(scene);
  return V;
}

export function syncFusionViews(V, sim, now, kick) {
  // 090b: 表の物を毎コマ呼ぶ (合体が無いかどうかも絵の側が見る)。
  //   雷スパナは スパナの色を黄に戻す為、合体が取れた後の 1 コマ目にも呼ばれないと
  //   困る。竜巻 (tatsumaki) の sync は twisters が無ければ自分で隠す (従来どおり)。
  for (const id in FUSION_VIEWS) {
    const v = FUSION_VIEWS[id];
    if (v && V[id]) v.sync(V[id], sim, now, kick);
  }
}
