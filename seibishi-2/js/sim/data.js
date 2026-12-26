// 表と形 (RULES 4・5・6・7 の数値) と、小さい道具。純粋なデータだけ。

export const FIELD = 31;          // x も z も -31〜31。端に柵。
export const DT = 1 / 60;         // 1 刻みは 1/60 秒に固定。

export const PLAYER = { r: 0.45, speed: 5, maxHp: 100 };

// RULES 4 の敵の表は js/sim/kinds/ に 1 種 1 file 分けた (003)。KINDS は kinds/index.js。
// RULES 5 の時間の表。[時刻, コロ, ハネ, ゴツ, ドン, 普通の敵の体力の倍率]。30 秒ごと。
export const SEGMENTS = [
  [0, 1.2, 0, 0, 0, 1],
  [30, 2.4, 0, 0, 0, 1],
  [60, 3.6, 0.8, 0.15, 0, 1.2],
  [90, 4.8, 1.1, 0.25, 0, 1.4],
  [120, 6, 1.4, 0.35, 0, 1.6],
  [150, 7, 1.8, 0.4, 0.15, 1.8],
  [180, 8.5, 2.2, 0.5, 0.3, 1.9],
  [210, 11, 2.8, 0.6, 0.4, 2],
  [240, 13, 3.4, 0.8, 0.5, 2.2],
  [270, 15, 5, 1, 0.6, 2.4],
];

// RULES 7: 次のレベルに要るねじ。無い物は 700。
export const NEEDS = [5, 10, 18, 32, 50, 75, 105, 140, 175, 215, 255, 300, 345, 390, 440, 490, 540, 590, 640, 700];

// RULES 6 の工具の表 (TOOLS・TOOL_NAMES) と 1 回目までの待ち (first) は
// js/sim/tools/ に 1 工具 1 file 分けた (004)。tools/index.js が TOOLS と TOOL_NAMES を出す。

export const BOX_TIMES = [60, 120, 180, 240];   // 修理箱が出る時刻

// 種つきの乱数。sim の乱数はこれだけ。
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);

// 音の目印 (RULES 10)。sim は「何が起きたか」だけを並べる。鳴らすのは main.js の WebAudio。
// 並ばないで溜め込まないため 64 まで(超えたら古い物から消す)。純粋なデータ。
// x・z は出来事の場所 (無い物は真ん中から鳴る)。乱数は消費しない (同じ種なら毎回同じ)。
const SFX_MAX = 64;
export function sfx(S, k, n = 0, x, z) {
  S.sfx.push({ k, n, x, z });
  if (S.sfx.length > SFX_MAX) S.sfx.splice(0, S.sfx.length - SFX_MAX);
}

export function segmentAt(t, waves = SEGMENTS) {
  let seg = waves[waves.length - 1];
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < waves.length; i++) if (t >= waves[i][0]) seg = waves[i];
  return seg;
}