// 景色の回収帯 (world.js と scenery.js が共用 — 回 132 で 2 か所の実装を 1 つに)。
// 帯 = 群れの後ろ BEHIND から奥へ BAND の長さ。群れの後ろ BEHIND を通った物は
// 帯の奥端 (霧の外) へ送り返され、進むとまた手前から現れる (ART「舞台」)。
export const BAND = 320;       // 回収帯の長さ (霧の far 290 より長い)
export const BEHIND = 24;      // 群れの後ろこの距離を通ったら回収する

// 大きさ sMin 〜 sMin+sSpan の spot つくり。
//   newSpot(xMin, xMax, zNear)      — 面の始めの帯用 (新しい object)
//   recycleSpot(xMin, xMax, squadZ) — 回収用: 1 つの object を使い回す
//                                      (毎コマの新しい物の確保を無くす・I15)
export function createBand(sMin, sSpan) {
  function newSpot(xMin, xMax, zNear) {
    const side = Math.random() < 0.5 ? -1 : 1;
    return {
      x: side * (xMin + Math.random() * (xMax - xMin)),
      z: zNear - Math.random() * BAND,
      s: sMin + Math.random() * sSpan,
      rot: Math.random() * 3.14,
    };
  }
  // 回収されるときは帯の奥端 (霧の外) に置く: 目立ちずらさず、すぐまた回収されない
  const _spot = { x: 0, z: 0, s: 1, rot: 0 };
  function recycleSpot(xMin, xMax, squadZ) {
    const side = Math.random() < 0.5 ? -1 : 1;
    _spot.x = side * (xMin + Math.random() * (xMax - xMin));
    _spot.z = squadZ + BEHIND - BAND + Math.random() * 24;
    _spot.s = sMin + Math.random() * sSpan;
    _spot.rot = Math.random() * 3.14;
    return _spot;
  }
  return { newSpot, recycleSpot };
}