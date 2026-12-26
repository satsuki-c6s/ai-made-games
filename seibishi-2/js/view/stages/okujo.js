// 発電所の屋上 (068 → 068a): 絵だけ (計算は js/sim/stages/okujo.js。ほかの場所は変えない)。
// 雲より高い、さわやかな朝。青い空と、朝の空のような水色の床。明るい。
// (068a: 床は水色 2 色・台は #f4f9 で床と重ならない・雲は白いもこもこ・
//  空の下の方を濃い青にして白い雲を目立たせた。)
// 床 (roof.js: 板の床 + 白い台 + 低い手すり) と
// 外 (clouds.js: 雲の海 + 小さな町 + 山 + 煙突 + 風車 + 気球)。
// 069: 送風口と風 (fans.js: 送風口 9 つ・風の柱・飛ぶロボと落下傘)。
// 毎コマ新しい物を作らない。
import { buildRoof } from './roof.js';
import { buildClouds, syncClouds } from './clouds.js';
import { buildFans, syncFans } from './fans.js';

function build(group) {
  const roof = buildRoof(group);      // 床・台・手すり (roof.js)
  const clouds = buildClouds(group);  // 雲の海と外 (clouds.js)
  const fans = buildFans(group);      // 送風口と風 (fans.js。飛ぶロボは fanslift.js)
  return { roof, clouds, fans };
}

function sync(T, sim, now) {
  syncClouds(T.clouds, sim, now);   // 雲・風車・気球
  syncFans(T.fans, sim, now);       // 送風口・風・飛ぶロボ (069)
}

export default {
  id: 'okujo',
  // 空と光の数の表: 雲より高い、さわやかな朝。とても明るい。
  look: {
    sky: [                          // dome の絵: [色, 場所] × 4 (天頂 → 中 → 下 → 地平)
      ['#4aa8ea', 0],              // 天頂
      ['#a4daf8', 0.46],           // 中
      ['#7cc4f2', 0.62],           // 下 (0.5 より下はもう少し濃い青。白い雲を目立たせる)
      ['#56aeea', 1],              // 地平
    ],
    background: 0xa4daf8,          // dome が隠す。色は中と同じ。
    fog: { color: 0xe6f4fb, near: 100, far: 260 },
    late: {                        // 4 分後: 少しだけ暖色へ (量は控えめ)。
      sky: 0xffdfae,
      fog: 0xffe9c8,
      cloud: 0xfff0da,
      amount: { bg: 0.2, dome: 0.25, fog: 0.15, cloud: 0.2 },
    },
    hemi: { sky: 0xffffff, ground: 0xcfe3ee, power: 1.6 },
    sun: { color: 0xfff4d8, power: 2.2, from: [12, 22, 12] },
    clouds: true,
  },
  build,
  sync,
};
