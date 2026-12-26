// 港の岸壁 (032・033・034): 海と岸の景色と、空と光の数の表。
// build(group, kinds) … 岸の床 (quay.js) と 海 (sea.js) と 港の物 (portprops.js / portmove.js)
//   を渡された THREE.Group に入れて作り、動かすのに要る物を T で返す。
//   034: 大波と海に落ちたロボ (portwave.js)。kinds は敵の絵の表 (落ちたロボの束を使う)。
// sync(T, sim, now) … 海 (sea.js の syncSea) と 動く物 (portmove.js の syncPortMove)
//   と 大波 (portwave2.js の syncPortWave)。
//   毎コマ新しい物を作らない。
// 遊びの計算 (js/sim/stages/port.js) は変えない。
import { buildQuay } from './quay.js';
import { buildSea, syncSea } from './sea.js';
import { buildPortProps } from './portprops.js';
import { buildPortMove, syncPortMove } from './portmove.js';
import { buildPortWave } from './portwave.js';
import { syncPortWave } from './portwave2.js';

function build(group, kinds) {
  const quay = buildQuay(group);       // 床・ふち・壁・杭・タイヤ (032)
  const sea = buildSea(group);         // 海 (ShaderMaterial 1 枚)
  const props = buildPortProps(group); // コンテナの壁・クレーン・灯台など (033)
  const move = buildPortMove(group);   // 船・漁船・かもめなど (033)
  const wave = buildPortWave(group, kinds);   // 大波と落ちたロボ (034)
  return { quay, sea, props, move, wave };
}

function sync(T, sim, now) {
  syncSea(T.sea, sim, now);
  syncPortMove(T.move, sim, now);
  syncPortWave(T.wave, sim, now);
}

export default {
  id: 'port',
  // 空と光の数の表 (夕方の始めの、明るい金色)。
  look: {
    sky: [                          // dome の絵: [色, 場所] × 4 (天頂 → 中 → 下 → 地平)
      ['#5aa6e0', 0],              // 天頂
      ['#9fd3ee', 0.5],            // 中
      ['#ffe6b8', 0.82],           // 下
      ['#ffcf86', 1],              // 地平
    ],
    background: 0x9fd3ee,          // dome が隠す。色は中と同じ。
    fog: { color: 0xffe3bd, near: 90, far: 230 },
    late: {                        // 4 分後: 少しだけ、だいだいに寄せる。
      sky: 0xffab66,               // 量は今の庭の半分の強さ (sky.js が掛ける)。
      fog: 0xffd9a3,
      cloud: 0xffdcb0,
      amount: { bg: 0.28, dome: 0.36, fog: 0.2, cloud: 0.22 },
    },
    hemi: { sky: 0xfff0dc, ground: 0xe0b98c, power: 1.5 },
    sun: { color: 0xffdba0, power: 2.2, from: [-15, 21, 13] },
    clouds: true,
  },
  build,
  sync,
};