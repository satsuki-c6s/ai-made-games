// 表と形 (RULES 4・5・6・7 の数値) と、小さい道具。純粋なデータだけ。

export const FIELD = 31;          // x も z も -31〜31。端に柵。
export const DT = 1 / 60;         // 1 刻みは 1/60 秒に固定。

export const PLAYER = { r: 0.45, speed: 5, maxHp: 100 };

// RULES 4 の敵の表。
export const KINDS = {
  koro: { hp: 10, r: 0.45, speed: 2.2, dmg: 5, screws: 1, points: 10 },
  hane: { hp: 8, r: 0.4, speed: 3.6, dmg: 5, screws: 1, points: 15 },
  gotsu: { hp: 70, r: 0.8, speed: 2, dmg: 10, screws: 4, points: 50 },
  don: { hp: 45, r: 0.6, speed: 2.5, dmg: 12, screws: 3, points: 40 },
  mid: { hp: 900, r: 1.6, speed: 2.6, dmg: 20, screws: 30, points: 1000 },
  last: { hp: 5000, r: 2.3, speed: 2.6, dmg: 25, screws: 0, points: 5000 },
};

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

// RULES 6 の工具の表。磁石と鉄骨は後の回だが、形は全部置いておく。
export const TOOLS = {
  neji: { range: 11, speed: 16, r: 0.25, life: 0.9, dmg: [10, 12, 12, 14, 16], gap: [0.55, 0.5, 0.5, 0.45, 0.42], count: [1, 1, 2, 2, 3], hits: [1, 2, 2, 3, 3], push: 0.25 },
  spana: { spin: 200, r: 0.6, count: [2, 3, 4, 5, 6], ring: [2.2, 2.4, 2.6, 2.9, 3.2], dmg: [12, 14, 18, 24, 32], push: 0.5 },
  den: { range: 9, jump: 4, dmg: [15, 20, 25, 32, 40], gap: [1.5, 1.4, 1.3, 1.1, 0.9], hits: [4, 6, 8, 10, 13], push: 0 },
  drone: { dmg: [20, 28, 34, 46, 60], gap: [2, 1.8, 1.7, 1.5, 1.3], len: [9, 9, 10, 11, 12], width: [1.2, 1.4, 1.6, 1.8, 2], beams: [1, 1, 2, 2, 3], push: 0.2 },
  jisyaku: { ring: [3, 3.8, 4.6, 5.4, 6.4], slow: [0.15, 0.2, 0.25, 0.3, 0.35], dmg: [3, 5, 8, 12, 18], push: 0 },
  tekkotsu: { range: 10, dmg: [40, 50, 62, 78, 95], gap: [2.8, 2.6, 2.4, 2.2, 2], count: [1, 2, 2, 3, 4], cr: [2, 2, 2.3, 2.4, 2.6], push: 0.6 },
};
export const TOOL_NAMES = ['neji', 'spana', 'den', 'drone', 'jisyaku', 'tekkotsu'];

export const BOX_TIMES = [60, 120, 180, 240];   // 修理箱が出る時刻
// 始まってから 1 回目までの待ち (RULES 6)。スパナは回すだけなので無い。
export const FIRST_SHOT = { neji: 0.3, den: 1, drone: 1, jisyaku: 1, tekkotsu: 1.5 };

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

export function segmentAt(t) {
  let seg = SEGMENTS[SEGMENTS.length - 1];
  // A14 4 周目: 索引ループ (毎コマ新品のイテレータを作らない)。
  for (let i = 0; i < SEGMENTS.length; i++) if (t >= SEGMENTS[i][0]) seg = SEGMENTS[i];
  return seg;
}